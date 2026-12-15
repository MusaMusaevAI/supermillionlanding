"""Cross-check exported plans and screen totals against exact rational cash flows."""
import argparse
import re
import shutil
from fractions import Fraction
from math import floor

import fitz
from test_exports import SITE, UTM, check_pdf, download, open_page, sync_playwright

# Start month, sex, age, monthly amount, target, initial deposit, support rate,
# reinvest tax refund, requested years (0 means the user specified the amount).
CASES = [
    (12, 'f', 48, 5_500, 1_000_000, 0, .5, True, 0),
    (1, 'm', 54, 5_000, 1_000_000, 50_000, 1, True, 0),
    (4, 'f', 54, 500, 1_000_000, 0, .25, True, 0),
    (7, 'm', 60, 2_500, 1_000_000, 100_000, .25, True, 0),
    (9, 'f', 70, 500_000, 100_000, 100_000, 1, False, 0),
    (3, 'm', 18, 500, 50_000_000, 0, .25, False, 0),
    (5, 'f', 50, 2_000, 500_000, 10_000, 1, True, 0),
    (6, 'm', 56, 13_500, 2_000_000, 10_000, .5, True, 0),
    (10, 'm', 35, 0, 50_000_000, 100_000, .25, True, 2),
    (12, 'f', 18, 0, 100_000, 100_000, 1, True, 15),
    (11, 'm', 55, 0, 2_500_000, 50_000, .25, True, 8),
    (2, 'f', 49, 0, 1_000_000, 0, .5, False, 5),
    (8, 'm', 50, 0, 1_000_000, 10_000, 1, True, 10),
    (12, 'm', 45, 0, 2_000_000, 0, 1, True, 15),
    (3, 'f', 47, 0, 500_000, 100_000, .25, True, 7),
    (4, 'm', 59, 0, 50_000_000, 0, .5, True, 15),
]
MONTHS = 'январь февраль март апрель май июнь июль август сентябрь октябрь ноябрь декабрь'.split()
IN_MONTH = 'январе феврале марте апреле мае июне июле августе сентябре октябре ноябре декабре'.split()
OF_MONTH = 'января февраля марта апреля мая июня июля августа сентября октября ноября декабря'.split()


def forecast(month, first, monthly, rate, reinvest, count=480):
    # Reconstruct each balance from cumulative amounts. March makes last year's
    # income interest-bearing. It is already part of the total before that.
    support = refund = capitalized = earnings = 0
    annual_income = {}
    for i in range(count):
        year, offset = divmod(month - 1 + i, 12)
        own = first + monthly * (i + 1)
        if year:
            base = first + monthly * (13 - month) if year == 1 else monthly * 12
            if offset == 2:
                capitalized += annual_income[year - 1]
            if offset == 3 and reinvest:
                refund += Fraction(13, 100) * min(base, 400_000)
            if offset == 6 and year <= 10 and base >= 2_000:
                support += min(36_000, Fraction(rate) * base)
        principal = own + support + refund
        income = Fraction(principal + capitalized, 120)
        annual_income[year] = annual_income.get(year, 0) + income
        earnings += income
        yield principal + earnings, own, support, refund, earnings


def rub(amount):
    return f'{floor(amount + Fraction(1, 2)):,} ₽'.replace(',', ' ')


def verify(case, pages, screen):
    month, sex, age, monthly, target, first, rate, tax, years = case
    payout = max(0, min(((55 if sex == 'f' else 60) - age) * 12, 180))
    reinvest = tax and payout >= 60
    if years:
        monthly = int(re.sub(r'\D', '', screen['monthlyNum']))
    history = list(forecast(month, first, monthly, rate, reinvest))
    hit = next((i for i, row in enumerate(history, 1) if row[0] >= target), None)
    count = hit or len(history)
    balance, *parts = history[count - 1]
    year, offset = divmod(month + count - 2, 12)
    date = f'{MONTHS[offset]} {2026 + year}'
    stamp = f'15 {OF_MONTH[month - 1]} 2026'
    assert all(stamp not in text for text in pages[:-1])
    assert pages[-1].startswith(f'Дата расчёта {stamp} ')
    assert all(rub(balance) in text for text in pages[:4])
    if hit:
        assert all(date in pages[i].lower() for i in (0, 2, 3))
        assert f'{IN_MONTH[offset]} {2026 + year}' in pages[1]
        mark = 'Первый миллион' if target == 1_000_000 else 'Цель достигнута'
        assert f'{2026 + year} {mark} · {MONTHS[offset]} {rub(balance)}' in pages[3]
    else:
        assert all('не достигнута' in pages[i] for i in (0, 2))
        assert 'Цель достигнута' not in pages[3]
    end = max(count, payout or 180)
    assert rub(history[end - 1][0]) in pages[3]
    assert rub(balance) in (screen.get('bdTotal') or screen['bdHead'])
    for amount, field in zip(parts, ('bContrib', 'bCofin', 'bDed', 'bInc')):
        assert rub(amount) in pages[1] and rub(amount) == screen[field]
    assert all(rub(monthly + first) in pages[i] for i in (2, 5))
    assert ('возврат НДФЛ по ставке' in pages[5]) == reinvest
    if years:
        message = screen.get('needOut') or screen['termSub']
        if not hit or hit > years * 12:
            assert monthly == 500_000 and 'не достигается' in message
            assert 'позже выбранного срока' in pages[0]
        elif first >= target:
            assert 'уже покрывает цель' in message and 'уже покрывает цель' in pages[0]
        else:
            assert ('раньше выбранного срока' in pages[0]) == (hit < years * 12)
            if monthly > 500:
                cheaper = forecast(month, first, monthly - 100, rate, reinvest, years * 12)
                assert all(row[0] < target for row in cheaper)


def verify_link(browser, case, pdf, screen, mobile):
    month, sex, age, _, target, first, rate, tax, years = case
    monthly = int(re.sub(r'\D', '', screen['monthlyNum']))
    medium = 'link' if mobile else 'qr'
    with fitz.open(stream=pdf, filetype='pdf') as doc:
        url = doc[-1].get_links()[1]['uri']
    income = [1, .5, .25].index(rate) + 1
    assert url == (f'{SITE}#calc/k{monthly}/e{income}/s{1 if sex == "f" else 2}/a{age}/g{target}/f{first}'
                   f'/r{int(tax)}/m{int(bool(years))}/y{years or 5}/d2026{month:02d}?{UTM.format(medium)}')
    # Fresh browser context, the other layout, and a different calendar year.
    new = open_page(browser, plan_url=url, mobile=not mobile, date='2027-01-15', test_id=True)
    try:
        assert new.url == SITE + '?' + UTM.format(medium) + '#calc'
        assert new.evaluate('window.testUrl') == new.url
        assert new.locator('#pResult').is_visible() and new.locator('#planOrigin').is_visible()
        assert new.locator('#pParams').is_visible() == mobile
        assert 0 <= new.locator('#calcH').bounding_box()['y'] < 230
        assert int(new.locator('#age').input_value()) == age
        assert int(new.locator('#years').input_value()) == (years or 5)
        assert new.locator('#reinvest').is_checked() == tax
        assert int(re.sub(r'\D', '', new.locator('#monthlyNum').input_value())) == monthly
        for group, name, value in [('sexSeg', 'sex', sex), ('firstSeg', 'v', first),
                                   ('incomeSeg', 'k', rate), ('modeSeg', 'mode', 'term' if years else 'monthly')]:
            assert new.locator(f'#{group} [aria-pressed=true]').get_attribute('data-' + name) == str(value)
        goal = new.locator('#goalSeg [aria-pressed=true]').get_attribute('data-v')
        assert int(new.locator('#goalNum').input_value() if goal == 'custom' else goal) == target
        assert ' '.join(new.locator('#bdTotal').text_content().split()) in (screen.get('bdTotal') or screen['bdHead'])
        for key in ('bContrib', 'bCofin', 'bDed', 'bInc'):
            assert ' '.join(new.locator('#' + key).text_content().split()) == screen[key]
        assert not new.errors, new.errors
    finally:
        new.close()


def run(browser, module, case, mobile):
    date = f'2026-{case[0]:02d}-15'
    # Keep a tab open overnight, including across New Year, without pageshow.
    opened = {CASES[0]: '2026-12-14', CASES[1]: '2025-12-31'}.get(case, date)
    page = open_page(browser, module, mobile, date=opened)
    try:
        page.evaluate("""([month, sex, age, monthly, target, first, rate, tax, years]) => {
          const field = id => document.getElementById(id);
          const choose = (id, name, value) => field(id).querySelector('[data-' + name + '="' + value + '"]').click();
          const set = (id, value) => {
            const input = field(id);
            input.value = value;
            for (const event of ['input', 'change']) input.dispatchEvent(new Event(event, { bubbles: true }));
            input.blur();
          };
          choose('sexSeg', 'sex', sex);
          set('age', age);
          choose('incomeSeg', 'k', rate);
          choose('firstSeg', 'v', first);
          if (field('reinvest').checked !== tax) field('reinvest').click();
          const custom = ![500000, 1000000, 2000000].includes(target);
          choose('goalSeg', 'v', custom ? 'custom' : target);
          if (custom) set('goalNum', target);
          if (years) {
            choose('modeSeg', 'mode', 'term');
            set('years', years);
          } else set('monthlyNum', monthly);
        }""", case)
        if mobile:
            page.locator('#calcGo').click()
        if opened != date:
            page.clock.set_fixed_time(date + 'T10:41:58+03:00')
        pdf = download(page, '[data-pdf]:visible')
        pages = check_pdf(pdf, mobile, module)
        fields = page.evaluate("""() => Object.fromEntries(
          ['bdTotal','bdHead','termSub','needOut','monthlyNum','bContrib','bCofin','bDed','bInc']
            .map(id => document.getElementById(id)).filter(Boolean)
            .map(el => [el.id, el.value || el.textContent]))""")
        screen = {key: ' '.join(value.split()) for key, value in fields.items()}
        verify(case, pages, screen)
        verify_link(browser, case, pdf, screen, mobile)
        assert not page.errors, page.errors
    finally:
        page.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--variant', choices=['landing', 'plan'])
    variant = parser.parse_args().variant
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which('chromium'))
        for name in ([variant] if variant else ['landing', 'plan']):
            for case in CASES:
                for mobile in (False, True):
                    print(name, 'mobile' if mobile else 'desktop', case, flush=True)
                    run(browser, 'plan' if name == 'plan' else '', case, mobile)
            print('OK', name, len(CASES) * 2)
        browser.close()
