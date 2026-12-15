"""Return to a PDF plan, change it and export again without reusing its QR code."""
import re
import shutil

import fitz
from playwright.sync_api import expect, sync_playwright

from test_exports import SITE, UTM, open_page, download, check_pdf


def save(page, mobile):
    data = download(page, '[data-pdf]:visible')
    check_pdf(data, mobile, '')
    with fitz.open(stream=data, filetype='pdf') as doc:
        return doc[-1].get_links()[1]['uri']


def repeated_export(browser):
    page = open_page(browser)
    page.locator('#age').fill('48')
    page.locator('#monthlyNum').fill('5500')
    page.locator('#monthlyNum').blur()
    url = save(page, False)
    assert url == SITE + '#calc/k5500/e2/s1/a48/g1000000/f0/r1/m0/y5/d202612?' + UTM.format('qr')
    page.locator('#monthlyNum').fill('5600')
    page.locator('#monthlyNum').blur()
    expect(page.locator('[data-pdf]:visible').last).not_to_have_attribute('aria-busy', 'true')
    assert save(page, False) == url.replace('k5500', 'k5600')
    assert not page.errors, page.errors
    page.close()
    return url


def restore_and_refresh(browser, url):
    page = open_page(browser, mobile=True, plan_url=url, test_id=True, date='2027-06-15')
    for width, height in [(390, 844), (320, 640), (768, 1024)]:
        if width != 390:
            page.set_viewport_size(dict(width=width, height=height))
            page.reload()
        page.wait_for_function("""() => {
          const y = document.getElementById('calcH').getBoundingClientRect().top;
          return y >= 0 && y < 150;
        }""")
        expect(page.locator('#bdTotal')).to_have_text(re.compile(r'1\s011\s931\s₽'))
        expect(page.locator('#termSub')).to_contain_text(re.compile(r'декабрь\s2033'))
        expect(page.locator('#planOrigin')).to_contain_text(re.compile(r'декабрь\s2026'))
        assert page.evaluate('window.testUrl') == SITE + '?' + UTM.format('qr') + '#calc'
    assert save(page, True) == url.replace('medium=qr', 'medium=link')
    page.locator('#planOrigin button').click()
    expect(page.locator('#planOrigin')).to_be_hidden()
    expect(page.locator('#bdTotal')).to_have_text(re.compile(r'1\s000\s290\s₽'))
    expect(page.locator('[data-pdf]:visible').last).not_to_have_attribute('aria-busy', 'true')
    assert save(page, True) == url.replace('medium=qr', 'medium=link').replace('d202612', 'd202706')
    assert not page.errors, page.errors
    page.close()


def invalid_links(browser, url):
    page = open_page(browser, plan_url=url.replace('k5500', 'k5501'), test_id=True)
    for old, new in [('e2', 'e4'), ('s1', 's3'), ('a48', 'a71'), ('g1000000', 'g99999999'),
                     ('f0', 'f1'), ('r1', 'r9'), ('m0', 'm2'), ('y5', 'y1'), ('d202612', 'd202613'),
                     ('k5500', 'k5500/k5000'), ('utm_source=plan_pdf', 'redirect=https://example.org')]:
        page.goto(url.replace(old, new))
        page.wait_for_url(SITE + '#calc')
        assert page.locator('#monthlyNum').input_value().replace(' ', '') == '5000₽'
        assert page.locator('#age').input_value() == '35'
        assert not page.evaluate('history.state?.pdsPlan')
    assert not page.errors, page.errors
    page.close()


if __name__ == '__main__':
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which('chromium'))
        link = repeated_export(browser)
        print('OK two different PDFs on the same page')
        restore_and_refresh(browser, link)
        print('OK later return, reload, new PDF and recalculation from current month')
        invalid_links(browser, link)
        print('OK invalid links ignored')
        browser.close()
