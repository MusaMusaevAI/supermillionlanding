"""Offline responsive controls and calendar handoff checks. Never contact an external calendar."""
from datetime import datetime, timedelta, timezone
import shutil
from urllib.parse import parse_qs, urlparse

from test_exports import Calendar, SITE, calendar_data, expect, open_page, sync_playwright


def controls(browser, module):
    page = open_page(browser, module, mobile=True)
    page.emulate_media(reduced_motion='no-preference')
    page.reload()
    page.evaluate('document.fonts.ready')
    for width in [320, 350, 360, 375, 390, 400, 414, 430, 480, 520, 767, 768, 1024, 1139, 1140, 1280]:
        page.set_viewport_size(dict(width=width, height=900))
        issues = page.evaluate("""() => ['modeSeg','goalSeg','presetSeg','firstSeg','incomeSeg','sexSeg'].filter(id => {
            const row = document.getElementById(id);
            const buttons = [...row.querySelectorAll('button')];
            const gap = row.getBoundingClientRect().right - buttons.at(-1).getBoundingClientRect().right;
            return row.scrollWidth > row.clientWidth || gap < 0 || gap > 5 ||
                   buttons.some(b => b.scrollWidth > b.clientWidth + 1);
        })""")
        assert not issues, (module, width, issues)
    page.set_viewport_size(dict(width=375, height=800))
    page.locator('#modeSeg [data-mode=term]').click()
    page.locator('#sexSeg [data-sex=m]').click()
    page.get_by_role('button', name='Ввести сумму').click()
    expect(page.locator('#goalNum')).to_be_visible()
    page.locator('#goalNum').fill('1260000')
    page.locator('#goalNum').blur()
    if not module:
        page.wait_for_function("""() => ['modeSeg', 'goalSeg', 'sexSeg'].every(id => {
            const row = document.getElementById(id);
            const thumb = row.querySelector('.m-thumb').getBoundingClientRect();
            const btn = row.querySelector('[aria-pressed=true]').getBoundingClientRect();
            return Math.abs(btn.x - thumb.x) < 1 && Math.abs(btn.width - thumb.width) < 1;
        })""")
    page.locator('#goalSeg [data-v="1000000"]').click()
    expect(page.locator('#goalNum')).to_be_hidden()
    assert not page.errors, page.errors
    page.close()
    print('OK', module or 'landing', 'button groups at 16 widths and custom amount')


def calendars(browser, platform):
    mobile = platform != 'desktop'
    page = open_page(browser, mobile=mobile)
    if mobile:
        page.add_init_script('Object.defineProperty(navigator, "userAgent", {value:"' + platform + '"})')
        page.reload()
        # After 19:30 on Thursday. The second reminder should be on Saturday at noon.
        page.clock.set_fixed_time('2026-12-17T20:01:00+03:00')
        starts = ['18 19:30', '19 12:00', '24 19:30']
    else:
        starts = ['15 19:30', '18 19:30', '22 19:30']
    page.evaluate('() => {window.calCalls = []; window.open = (...args) => window.calCalls.push(args)}')
    page.locator('[data-remind]:visible').last.click()
    menu = page.locator('.pds-calendar')
    expect(menu).to_be_visible()
    assert all(' '.join(t.split()) == 'Напомнить о взносе' for t in page.locator('[data-remind]').all_text_contents())
    for w, h in [(320, 568), (568, 320), (740, 360), (390, 844)] if mobile else [(1280, 720)]:
        page.set_viewport_size(dict(width=w, height=h))
        assert menu.evaluate("""e => {
            const b = e.getBoundingClientRect();
            return b.top >= 0 && b.bottom <= innerHeight && e.scrollWidth <= e.clientWidth &&
                   e.scrollHeight <= e.clientHeight;
        }"""), (w, h)
    times = menu.locator('time').evaluate_all("els => els.map(e=>e.dateTime)")
    rows = menu.locator('.pds-cal-events button')
    device = menu.locator('.pds-cal-device')
    if mobile:
        expect(menu).to_have_attribute('data-view', 'device')
        expect(device).to_be_visible()
        expect(rows).to_have_count(0)
        expect(menu.locator('.pds-cal-events time')).to_have_count(3)
        expect(menu.locator('h2')).to_have_text('Напоминания о взносе')
        expect(menu.get_by_role('button')).to_have_count(2)  # close and system calendar
        assert device.evaluate("""b => {
            const s = getComputedStyle(b), ref = getComputedStyle(document.querySelector('#calcGo'));
            return b.getBoundingClientRect().top > document.querySelector('.pds-cal-events').getBoundingClientRect().bottom &&
                   s.backgroundColor === 'rgb(255, 125, 74)' &&
                   ['color','fontSize','fontWeight','height','backgroundColor','borderRadius'].every(k => s[k] === ref[k]);
        }""")
        device.evaluate('b=>b.click()')
    else:
        expect(device).to_be_hidden()
        expect(menu.locator('.pds-cal-providers button').first).to_have_attribute('aria-pressed', 'true')
        rows.first.evaluate('b=>b.click()')
        menu.locator('.pds-cal-ics').evaluate('b=>b.click()')
    assert not page.downloads and not page.evaluate('calCalls.length'), (page.downloads, page.evaluate('calCalls'))
    if not mobile:
        for provider in ['Google Календарь', 'Outlook']:
            menu.get_by_role('button', name=provider).click()
            expect(rows).to_have_count(3)
            for i in range(3):
                rows.nth(i).click()
    events = Calendar.from_ical(calendar_data(page, mobile)).walk('VEVENT')
    assert [e.decoded('dtstart').strftime('%d %H:%M') for e in events] == starts
    assert [str(e['URL']) for e in events] == [SITE + x for x in ('#calc', '#go', '#go')]
    assert len({str(e['UID']) for e in events}) == 3
    for i, event in enumerate(events):
        [alarm] = event.walk('VALARM')
        assert str(alarm['ACTION']) == 'DISPLAY' and alarm.decoded('TRIGGER') == timedelta(0)
        start = event.decoded('dtstart').replace(tzinfo=timezone(timedelta(hours=3)))
        assert datetime.fromisoformat(times[i].replace('Z', '+00:00')) == start
    if mobile:
        assert not page.downloads
        expect(page.locator('#toast')).to_be_hidden()
        assert page.evaluate('ym.a.filter(a=>a[2]==="remind_calendar").map(a=>a[3].cal)') == [
            'apple' if platform == 'iPhone' else 'ics']
    calls = page.evaluate('calCalls')
    assert len(calls) == (0 if mobile else 6)
    for n, (link, target, features) in enumerate(calls):
        assert target == '_blank' and features == 'noopener,noreferrer'
        i = n % 3
        event = events[i]
        start, end = [event.decoded(key).replace(tzinfo=timezone(timedelta(hours=3))).astimezone(timezone.utc)
                      for key in ('dtstart', 'dtend')]
        assert datetime.fromisoformat(times[i].replace('Z', '+00:00')) == start
        assert end - start == timedelta(minutes=30)
        url = urlparse(link)
        args = parse_qs(url.query)
        assert url.scheme == 'https'
        if n < 3:
            assert url.netloc == 'calendar.google.com' and url.path == '/calendar/render'
            assert args['action'] == ['TEMPLATE']
            assert args['dates'] == [start.strftime('%Y%m%dT%H%M%SZ') + end.strftime('/%Y%m%dT%H%M%SZ')]
            title, details = args['text'], args['details']
        else:
            assert url.netloc == 'outlook.live.com' and url.path == '/calendar/0/deeplink/compose'
            assert args['rru'] == ['addevent']
            for field, stamp in [('startdt', start), ('enddt', end)]:
                assert datetime.fromisoformat(args[field][0].replace('Z', '+00:00')) == stamp
            title, details = args['subject'], args['body']
        assert title == [str(event['SUMMARY'])]
        assert details == [str(event['DESCRIPTION']).split('\n\n')[0] + '\n\n' + SITE + ('#go' if i else '#calc')]
        assert '₽' not in str(args) and '#calc/' not in str(args)
    expect(menu).to_be_hidden()
    assert not page.errors, page.errors
    page.close()
    print('OK calendar handoff', platform, starts)


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which('chromium'))
        for platform in ['iPhone', 'Android', 'desktop']:
            calendars(browser, platform)
        for module in ['', 'plan']:
            controls(browser, module)
        browser.close()
