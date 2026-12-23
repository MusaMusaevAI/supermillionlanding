"""Offline browser checks for v21. All requests are intercepted, including the test analytics ID."""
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
LOCAL = 'http://127.0.0.1:3000/v21/'
SITE = 'https://million.gazfond-pn.com/v21/'
QR = SITE + '?utm_source=plan_pdf&utm_medium=qr&utm_campaign=pds_million_v12'
CONTRACT = 'https://contract-pds.gazfond-pn.ru/?u=nakopimillion&utm_source=landing_million&utm_medium=pdf&utm_campaign='


def open_page(browser, module='', mobile=False, changed=None, test_id=False):
    page = browser.new_page(viewport={'width': 390 if mobile else 1280, 'height': 844},
                            is_mobile=mobile, has_touch=mobile, reduced_motion='reduce',
                            timezone_id='Europe/Moscow', locale='ru-RU')
    page.set_default_timeout(10000)
    page.clock.set_fixed_time('2026-12-15T10:41:58+03:00')
    page.errors, page.downloads, page.tags = [], [], []
    page.on('pageerror', lambda error: page.errors.append(str(error)))
    page.on('download', lambda item: page.downloads.append(item))

    def serve(route):
        url = route.request.url
        if test_id and url == 'https://mc.yandex.ru/metrika/tag.js?id=987654321':
            page.tags.append(url)
            return route.fulfill(content_type='application/javascript', body='/* offline */')
        if not url.startswith(LOCAL):
            page.errors.append('Unexpected request ' + url)
            return route.abort()
        rel = urlparse(url).path[len('/v21/'):]
        path = (ROOT / rel).resolve()
        if path.is_dir():
            path = path / 'index.html'
        assert ROOT in path.parents
        if changed and path.name == changed:
            return route.fulfill(content_type=mimetypes.guess_type(path)[0], body=path.read_bytes() + b' ')
        if test_id and path.name == 'index.html':
            html = path.read_text().replace('name="metrika-id" content="0"', 'name="metrika-id" content="987654321"')
            return route.fulfill(body=html, content_type='text/html; charset=utf-8')
        return route.fulfill(path=path)

    page.route('**/*', serve)
    page.goto(LOCAL + (f'modules/{module}-calc/' if module else ''))
    if not module:
        if test_id:
            assert page.evaluate('!!(window.ym && window.ym.a)')
            assert len(page.tags) == 1
            assert page.evaluate('ym.a.filter(a=>a[1]==="init" && a[2].webvisor).length') == 1
        else:
            assert page.evaluate('typeof ym') == 'undefined'
        page.locator('.__gf-cookies-notification button').click()
        assert page.locator('.m-estimate, a[href="#legal"].gf-caption').count() == 0
        assert page.locator('#legal .plan-note').count() == 6
    assert page.locator('#legal').count() == 1
    assert not page.errors, page.errors
    return page


def download(page, selector):
    with page.expect_download(timeout=17000) as info:
        page.locator(selector).last.click()
    return info.value.path().read_bytes()


def check_pdf(data, mobile, module):
    with fitz.open(stream=data, filetype='pdf') as doc:
        assert len(doc) == (8 if mobile else 7)
        assert not doc.is_repaired
        assert all('NaN' not in p.get_text() and 'undefined' not in p.get_text() for p in doc)
        assert '8 800 700-85-85' in ' '.join(doc[-1].get_text().split())
        links = [link['uri'] for p in doc for link in p.get_links()]
        assert links == [CONTRACT + ('pds_million_v12' if module else 'pds_million_v14'), QR], links
        if not mobile:
            pixels = doc[-1].get_pixmap(matrix=fitz.Matrix(3, 3), colorspace=fitz.csGRAY)
            result = zxingcpp.read_barcode(Image.frombytes('L', (pixels.width, pixels.height), pixels.samples))
            assert result and result.text == QR, result


def success(browser, module='', mobile=False):
    page = open_page(browser, module, mobile, test_id=not module and not mobile)
    if not module:
        page.locator('[data-mode=term]').click()
        if mobile:
            page.locator('#calcGo').click()
        expect(page.locator("#termNum")).to_have_text(re.compile(r"9\s*700"))
        assert re.sub(r'\D', '', page.locator('#bdTotal').text_content()) == '1005283'
    button = page.locator('[data-goal=cta_contract]').first
    expected = button.get_attribute('href')
    assert expected.startswith('https://contract-pds.gazfond-pn.ru/?u=nakopimillion&')
    button.evaluate("a=>a.setAttribute('href', '#changed')")
    assert button.get_attribute('href') == expected
    page.locator('[data-remind]').first.evaluate('b=>b.click()')
    page.wait_for_timeout(100)
    assert not page.downloads
    data = download(page, '[data-remind]:visible')
    assert all(len(line) <= 75 for line in data.split(b'\r\n'))
    events = Calendar.from_ical(data).walk('VEVENT')
    assert [str(e['URL']) for e in events] == [SITE + x for x in ('#calc', '#go', '#go')]
    assert [e.decoded('dtstart').strftime('%d %H:%M') for e in events] == ['15 19:30','18 19:30','22 19:30']
    assert all([str(a['ACTION']) for a in e.walk('VALARM')] == ['DISPLAY'] for e in events)
    if module != 'hero':
        check_pdf(download(page, '[data-pdf]:visible'), mobile, module)
    if page.tags:
        assert page.evaluate('ym.a.some(a=>a[2]==="plan_pdf") && !ym.a.some(a=>a[3]?.monthly)')
    assert not page.errors, page.errors
    print('OK', module or 'landing', 'mobile' if mobile else 'desktop')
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
        for asset in ('qr.json', 'goal.webp', 'font-inter-500.js', 'jspdf.umd.min.js', 'plan-pdf.js', 'reminders.js', 'export-guard.js'):
            reject_changed(browser, asset)
        browser.close()
