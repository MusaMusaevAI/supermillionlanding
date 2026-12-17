"""Exercise production-only guards with a local stub, including a failed history.replaceState."""
from pathlib import Path
from urllib.parse import urlparse
import shutil
from playwright.sync_api import sync_playwright
from test_exports import COUNTER, SITE, UTM, open_page

ROOT = Path(__file__).resolve().parents[1]
CODE = '#calc/k8500/e3/s2/a49/g2000000/f10000/r0/m0/y7/d202612'


def check(browser):
    import test_exports
    test_exports.ROOT=ROOT/'release/public'
    for suffix in ('','index.html',CODE+'?'+UTM.format('qr')):
        page=open_page(browser,plan_url=SITE+suffix)
        assert page.locator('#hcalc input:not(.ym-disable-keys),#calc input:not(.ym-disable-keys)').count()==0
        assert page.evaluate('document.cookie.includes("cookies_notification_hidden=Y")')
        if suffix.startswith('#'):
            assert page.evaluate('window.testUrl')==SITE+'?'+UTM.format('qr')+'#calc'
            assert '8500' not in page.evaluate('JSON.stringify(ym.a)')
        page.reload()
        assert not page.locator('.__gf-cookies-notification:visible').count()
        assert len(page.tags)==2 and page.evaluate('ym.a.filter(a=>a[1]==="init").length===1')
        page.close()
    print('OK init before click, one per document, cookie, masked fields and cleaned fragment',COUNTER)

    p=browser.new_page(locale='ru-RU')
    outside=[]
    def serve(r):
        if not r.request.url.startswith(SITE):
            outside.append(urlparse(r.request.url).netloc)
            return r.abort()
        path=urlparse(r.request.url).path.strip('/') or 'index.html'
        r.fulfill(path=test_exports.ROOT/path)
    p.context.route('**/*',serve)
    p.add_init_script('history.replaceState=()=>{throw new Error("blocked")}')
    p.goto(SITE+CODE)
    assert p.evaluate('location.hash')==CODE
    p.locator('.__gf-cookies-notification button').click()
    assert p.evaluate('typeof ym==="undefined"') and not outside
    assert p.locator('#age').input_value()=='49'
    print('OK uncleaned #calc/ suppressed, no requests')
    p.close()

    for width in (320,390,1024,1139,1140,1440):
        p=open_page(browser,mobile=width<=390)
        p.set_viewport_size(dict(width=width,height=900))
        if width<1140:
            p.locator('#calcGo').click()
        p.evaluate("""document.addEventListener("click", e=>e.preventDefault(),true)""")
        p.locator('#pResult [data-goal=cta_contract]').click()
        assert p.evaluate('ym.a.filter(a=>a[2]==="cta_contract" && a[3].pos==="calc").length===1')
        assert len(p.tags)==1 and not p.errors
        p.close()
    print('OK CTA calc goal exactly once at 6 widths')


if __name__=='__main__':
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=shutil.which('chromium'))
        check(browser)
        browser.close()
