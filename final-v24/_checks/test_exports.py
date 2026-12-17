"""Offline browser checks for v24. All requests are intercepted, including the configured analytics ID."""
import mimetypes
import re
import shutil
from pathlib import Path
from urllib.parse import urlparse

import fitz
import zxingcpp
from icalendar import Calendar
from PIL import Image
from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
# The browser never contacts this domain. serve() maps all requests to the local build.
SITE = 'https://million.gazfond-pn.ru/'
COUNTER = 115110419
UTM = 'utm_source=plan_pdf&utm_medium={}&utm_campaign=pds_million_v23'
CONTRACT = 'https://contract-pds.gazfond-pn.ru/?u=nakopimillion&utm_source=landing_million&utm_medium=pdf&utm_campaign=pds_million_v23'


def open_page(browser, module='', mobile=False, changed=None, date='2026-12-15', plan_url=None):
    page = browser.new_page(viewport={'width': 390 if mobile else 1280, 'height': 844},
                            is_mobile=mobile, has_touch=mobile, reduced_motion='reduce',
                            timezone_id='Europe/Moscow', locale='ru-RU')
    page.set_default_timeout(30000)
    page.clock.set_fixed_time(date + 'T10:41:58+03:00')
    page.errors, page.downloads, page.tags = [], [], []
    page.on('pageerror', lambda error: page.errors.append(str(error)))
    page.on('download', lambda item: page.downloads.append(item))

    def serve(route):
        url = route.request.url
        if url == f'https://mc.yandex.ru/metrika/tag.js?id={COUNTER}':
            page.tags.append(url)
            return route.fulfill(content_type='application/javascript', body='window.testUrl = location.href;')
        if not url.startswith(SITE):
            page.errors.append('Unexpected request ' + url)
            return route.abort()
        rel = urlparse(url).path[len(urlparse(SITE).path):]
        path = (ROOT / rel).resolve()
        if path.is_dir():
            path = path / 'index.html'
        assert ROOT in path.parents
        if changed and path.name == changed:
            return route.fulfill(content_type=mimetypes.guess_type(path)[0], body=path.read_bytes() + b' ')
        return route.fulfill(path=path)

    page.route('**/*', serve)
    page.goto(plan_url or SITE + (f'modules/{module}-calc/' if module else ''))
    if not module:
        assert len(page.tags) == 1, page.tags
        assert page.evaluate("""id => {
            const init = ym.a.filter(a => a[1] === "init");
            return init.length === 1 && init[0][0] === id &&
                ["webvisor","clickmap","trackLinks","accurateTrackBounce"].every(k => init[0][2][k] === true);
        }""", COUNTER)
        page.locator('.__gf-cookies-notification button').click()
        assert len(page.tags)==1 and page.evaluate('ym.a.filter(a=>a[1]==="init").length===1')
        assert page.evaluate('!JSON.stringify(ym.a).includes("#calc/") && !window.testUrl.includes("#calc/")')
        assert page.locator('#hcalc.ym-hide-content,#calc.ym-hide-content').count()==2
        assert page.locator('.m-estimate, a[href="#legal"].gf-caption').count() == 0
        assert page.locator('#legal .plan-note').count() == 6
        ratios = page.locator('.m-ratio span')
        assert ratios.all_text_contents() == [f'1 ₽ : {d} ₽' for d in (1, 2, 4)]
        assert ratios.evaluate_all('items => items.every(el => el.scrollWidth <= el.clientWidth)')
    assert page.locator('#legal').count() == 1
    assert not page.errors, page.errors
    return page


def download(page, selector):
    with page.expect_download(timeout=35000) as info:
        page.locator(selector).last.click()
    return info.value.path().read_bytes()


def calendar_data(page, mobile):
    if not mobile:
        return download(page, '.pds-cal-ics')
    # Capture the single native handoff before the OS handles the calendar.
    expect(page.locator('.pds-cal-ics, .pds-cal-providers')).to_have_count(0)
    page.evaluate("""() => {
        window.previousOpen = window.open;
        window.calendarCalls = [];
        window.open = (...args) => window.calendarCalls.push(args);
    }""")
    try:
        page.locator('.pds-cal-device').click()
        [(url, target, features)] = page.evaluate('calendarCalls')
        assert url.startswith('blob:') and target == '_blank' and features == 'noopener,noreferrer'
        mime, blob = page.evaluate("""async () => {
            const r = await fetch(calendarCalls[0][0]);
            return [r.headers.get("content-type"), await r.text()];
        }""")
        assert mime.split(';')[0] == 'text/calendar'
        return blob.encode('utf-8')
    finally:
        page.evaluate('() => {window.open = previousOpen; delete window.previousOpen; delete window.calendarCalls}')


def check_pdf(data, mobile, module):
    with fitz.open(stream=data, filetype='pdf') as doc:
        assert len(doc) == 6
        assert not doc.is_repaired
        assert all('NaN' not in p.get_text() and 'undefined' not in p.get_text() for p in doc)
        pages = [' '.join(page.get_text().split()) for page in doc]
        for page in doc:
            assert (page.rect.width < page.rect.height) == mobile
            spans = [span for block in page.get_text('dict', flags=0)['blocks']
                     for line in block['lines'] for span in line['spans'] if span['text'].strip()]
            for i, span in enumerate(spans):
                assert not span['text'].strip().startswith(':')
                box = fitz.Rect(span['bbox'])
                assert box.x0 > 12 and box.x1 < page.rect.width - 12 and box.y1 < page.rect.height - 12, span
                for other in spans[:i]:
                    clash = box & fitz.Rect(other['bbox'])
                    assert clash.width < 1 or clash.height < 3, (page.number, other['text'], span['text'])
        for removed in ('Другие суммы', 'каждый ваш рубль', 'Частые вопросы', 'План на одной странице',
                        'Дорожная карта', 'Личный план', 'Начните в этом году', '×'):
            assert all(removed not in page for page in pages)
        disclaimer = 'Расчёт предварительный, доход не гарантирован'
        assert [i for i, text in enumerate(pages) if disclaimer in text] == [5]
        assert 'Что сделать и что получить' in pages[2]
        assert all(text in pages[4] for text in ('Единовременно', '10 %', 'Правопреемство', '2,8 млн ₽'))
        assert 'Начните сейчас' in pages[-1]
        assert [i for i, text in enumerate(pages) if 'Дата расчёта' in text] == [5]
        for number, text in enumerate(pages, 1):
            assert f'{number} / 6' in text
            if number < 6:
                assert text.startswith(f'{number} / 6 ')
        assert '8 800 700-85-85' in ' '.join(doc[-1].get_text().split())
        links = [link['uri'] for p in doc for link in p.get_links()]
        assert len(links) == 2 and links[0] == CONTRACT, links
        assert links[1].startswith(SITE + '#calc/k') and links[1].endswith('?' + UTM.format('link' if mobile else 'qr')), links
        if not mobile:
            pixels = doc[-1].get_pixmap(matrix=fitz.Matrix(3, 3), colorspace=fitz.csGRAY)
            result = zxingcpp.read_barcode(Image.frombytes('L', (pixels.width, pixels.height), pixels.samples))
            assert result and result.text == links[1], result
        return pages


def success(browser, module='', mobile=False):
    page = open_page(browser, module, mobile)
    if not module:
        page.locator('[data-mode=term]').click()
        if mobile:
            page.locator('#calcGo').click()
        expect(page.locator("#termNum")).to_have_text(re.compile(r"9\s*700"))
        assert re.sub(r'\D', '', page.locator('#bdTotal').text_content()) == '1005283'
    if module == 'hero':
        assert page.locator('[data-plan-link]').get_attribute('href') == SITE + '#calc'
        assert page.locator('[data-legal-link]').get_attribute('href') == SITE + '#legal'
    button = page.locator('[data-goal=cta_contract]').first
    expected = button.get_attribute('href')
    assert expected.startswith('https://contract-pds.gazfond-pn.ru/?u=nakopimillion&')
    assert expected.endswith('&utm_campaign=pds_million_v23')
    button.evaluate("a=>a.setAttribute('href', '#changed')")
    assert button.get_attribute('href') == expected
    page.locator('[data-remind]').first.evaluate('b=>b.click()')
    page.wait_for_timeout(100)
    assert not page.downloads
    menu = page.locator('.pds-calendar')
    expect(menu).to_be_hidden()
    page.locator('[data-remind]:visible').last.click()
    expect(menu).to_be_visible()
    data = calendar_data(page, mobile)
    expect(menu).to_be_hidden()
    assert all(len(line) <= 75 for line in data.split(b'\r\n'))
    events = Calendar.from_ical(data).walk('VEVENT')
    assert [str(e['URL']) for e in events] == [SITE + x for x in ('#calc', '#go', '#go')]
    assert [e.decoded('dtstart').strftime('%d %H:%M') for e in events] == ['15 19:30','18 19:30','22 19:30']
    assert all([str(a['ACTION']) for a in e.walk('VALARM')] == ['DISPLAY'] for e in events)
    if module != 'hero':
        pages = check_pdf(download(page, '[data-pdf]:visible'), mobile, module)
        if not module:
            assert '9 700 ₽' in pages[0] and '1 005 283 ₽' in pages[1]
    if page.tags:
        assert page.evaluate('ym.a.some(a=>a[2]==="plan_pdf") && !ym.a.some(a=>a[3]?.monthly)')
    assert not page.errors, page.errors
    print('OK', module or 'landing', 'mobile' if mobile else 'desktop')
    page.close()


def example(browser, mobile, initial):
    """Regression fixtures from December 2026. Compare both dates, not just the final projection."""
    page = open_page(browser, mobile=mobile)
    if initial:
        page.locator('#presetSeg [data-v="10000"]').click()
        page.locator('#firstSeg [data-v="10000"]').click()
        month, count, components = 'Август 2031', '57 платежей', (580000, 154000, 65000, 203509)
        first, gov, tax, balance = 20000, 10000, 2600, 5336059
    else:
        month, count, components = 'Июнь 2034', '91 платёж', (455000, 182500, 55250, 310744)
        first, gov, tax, balance = 5000, 2500, 650, 2905314

    def money(amount):
        return f'{amount:,} ₽'.replace(',', ' ')

    if mobile:
        page.locator('#calcGo').click()
    total = money(sum(components))
    expect(page.locator('#bdTotal')).to_have_text(total)
    pages = check_pdf(download(page, '[data-pdf]:visible'), mobile, '')
    assert '1 ₽ : 2 ₽' in pages[1]
    assert month in pages[0] and count in pages[1]
    assert all(total in text for text in pages[:4])
    assert all(money(x) in pages[1] for x in components)
    assert all(money(x) in pages[2] for x in (first, gov, tax))
    assert 'Первый миллион' in pages[3] and 'в декабре 2041' in pages[3] and 'ноября 2041' in pages[3]
    assert [i for i, s in enumerate(pages) if money(balance) in s] == [3]
    assert not page.errors, page.errors
    print('OK', month, total, 'mobile' if mobile else 'desktop')
    page.close()


def december_goal(browser, mobile=False, module=''):
    """85 payments from December 2026. Eligibility starts about 84 months after signing."""
    page = open_page(browser, module, mobile)
    page.locator('#monthlyNum').fill('5500')
    page.locator('#monthlyNum').blur()
    page.locator('#age').fill('48')
    if mobile:
        page.locator('#calcGo').click()
    total = '1 011 931 ₽'
    if module:
        expect(page.locator('#resNoteT')).to_contain_text(total)
        expect(page.locator('#bdHead')).to_contain_text(total)
    else:
        expect(page.locator('#bdTotal')).to_have_text(total)
    pages = check_pdf(download(page, '[data-pdf]:visible'), mobile, module)
    assert all(total in s and '2033' in s for s in pages[:4])
    assert '998 720' not in ' '.join(pages) and 'Цель ожидается позже' not in pages[3]
    assert 'Декабрь 2033' in pages[0] and '85 платежей' in pages[0]
    assert 'декабре 2033' in pages[1] and '85 платежей по 5 500 ₽' in pages[1]
    assert all(x in pages[1] for x in ('467 500 ₽', '200 750 ₽', '52 195 ₽', '291 486 ₽', '544 431 ₽', '1 280 ₽', '11 931 ₽'))
    assert all(x in pages[2] for x in ('84 платежа', '2 750 ₽', '715 ₽', 'январе 2042', '1 001 000 ₽'))
    assert '2033 Первый миллион · декабрь ' + total in pages[3]
    assert all('Декабрь 2033 — ' + total in s for s in pages[2:4])
    assert 'с 55 лет' in pages[3] and '48 лет' in pages[5]
    assert not page.errors, page.errors
    print('OK 85 payments', module or 'landing', 'mobile' if mobile else 'desktop')
    page.close()


def edge(browser, *, mobile, age, goal, monthly, expected, date='2026-12-15', initial=0, tier='0.5'):
    page = open_page(browser, mobile=mobile, date=date)
    page.locator('#goalSeg [data-v=custom]').click()
    page.locator('#goalNum').fill(str(goal))
    page.locator('#monthlyNum').fill(str(monthly))
    page.locator('#monthlyNum').blur()
    page.locator('#age').fill(str(age))
    page.locator(f'#firstSeg [data-v="{initial}"]').click()
    page.locator(f'#incomeSeg [data-k="{tier}"]').click()
    if mobile:
        page.locator('#calcGo').click()
    pages = check_pdf(download(page, '[data-pdf]:visible'), mobile, '')
    if tier in ('1', '0.25'):
        assert ('1 ₽ : 1 ₽' if tier == '1' else '1 ₽ : 4 ₽') in pages[1]
    assert expected in ' '.join(pages), pages[0]
    if goal == 1000000:
        assert 'Первый миллион' in pages[3]
        assert all(expected in text for text in pages[:4])
    else:
        assert 'Первый миллион' not in pages[3]
    assert not page.errors, page.errors
    print('OK', expected, goal, date)
    page.close()


def reject_changed(browser, asset):
    page = open_page(browser, changed=asset)
    kind = 'remind' if asset == 'reminders.js' else 'pdf'
    page.locator(f'[data-{kind}]:visible').last.click()
    expect(page.locator("#toastT")).to_contain_text("проверить")
    assert not page.downloads and not page.errors, page.errors
    print('Rejected changed', asset)
    page.close()


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which('chromium'))
        success(browser)
        success(browser, mobile=True)
        success(browser, 'plan')
        success(browser, 'hero')
        december_goal(browser, module='plan')
        for mobile in (False, True):
            december_goal(browser, mobile)
            for initial in (False, True):
                example(browser, mobile, initial)
        edge(browser, mobile=True, age=35, goal=50000000, monthly=500, tier='0.25',
             expected='За 40 лет цель не достигнута')
        edge(browser, mobile=True, age=55, goal=100000, monthly=500000, initial=100000,
             expected='уже можете обратиться', date='2027-01-01')
        edge(browser, mobile=False, age=54, goal=2000000, monthly=15000, tier='1',
             expected='Цель достигнута')
        edge(browser, mobile=True, age=54, goal=1000000, monthly=500, tier='0.25',
             expected='1 007 651 ₽')
        edge(browser, mobile=True, age=48, goal=1000000, monthly=5600, expected='1 003 473 ₽')
        edge(browser, mobile=False, age=48, goal=1000000, monthly=5400, expected='1 006 549 ₽')
        edge(browser, mobile=True, age=35, goal=50000000, monthly=500000, initial=100000,
             expected='Цель достигнута', date='2026-09-10')
        for asset in ('qrcode.min.js', 'plan-links.js', 'goal.webp', 'font-inter-500.js', 'jspdf.umd.min.js', 'plan-pdf.js', 'reminders.js', 'export-guard.js'):
            reject_changed(browser, asset)
        browser.close()
