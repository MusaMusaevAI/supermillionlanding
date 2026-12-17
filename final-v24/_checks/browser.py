"""Isolated browser shared by the snapshot builder, audit and acceptance tests."""
import json
import re
import shutil
from contextlib import contextmanager
from datetime import datetime
from pathlib import Path
from statistics import median
from zoneinfo import ZoneInfo
from playwright.sync_api import sync_playwright
from audit import local, ROOT, WORK

FIELDS = 'hNum hUnit hPlus resLabel termNum termUnit termSub payNum payUnit paySub bdHead bdTotal bContrib bCofin bDed bInc bAdd'.split()
MOSCOW = ZoneInfo('Europe/Moscow')


EXAMPLE_MONTH = '2026-12'


def month(value):
    # Explicit simulated clock, never a build-time default.
    return datetime.strptime(value+'-01','%Y-%m-%d').strftime('%Y-%m')


@contextmanager
def session(folder=ROOT, headers=False):
    policy = None
    if headers:
        config = (folder.parent/'nginx-headers.conf.example').read_text()
        policy = re.search('Content-Security-Policy "([^"]+)"',config)[1]
    with local(folder,policy) as origin, sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which('chromium'))
        try:
            yield browser, origin
        finally:
            browser.close()


def visit(browser, origin, width=1440, date=EXAMPLE_MONTH, js=True, path='', metrics=False):
    page = browser.new_page(viewport={'width':width,'height':844 if width<768 else 900},
        timezone_id='Europe/Moscow', locale='ru-RU', java_script_enabled=js,
        reduced_motion='reduce', service_workers='block', is_mobile=width<768,has_touch=width<768)
    page.set_default_timeout(7000)
    page.failures = []
    page.on('pageerror', lambda e: page.failures.append(str(e)))
    page.on('console', lambda e: page.failures.append(e.text) if e.type=='error' else None)
    page.on('response', lambda r: page.failures.append(r.url) if r.status>=400 else None)
    def allow(route):
        if route.request.url.startswith(origin):
            return route.continue_()
        page.failures.append('External request blocked: '+route.request.url.split('?')[0])
        return route.abort()
    page.context.route('**/*',allow)
    if js:
        # Freeze only civil time. Playwright's clock replaces the resource timing API.
        page.add_init_script("""{
          const Native = Date, now = Native.parse('%s-15T12:00:00+03:00');
          window.Date = class extends Native {
            constructor(...args){ super(...(args.length ? args : [now])) }
            static now(){ return now }
          };
        }""" % month(date))
    if metrics:
        page.add_init_script("""window.measure={lcp:null, cls:0};
        new PerformanceObserver(es=>{for(const e of es.getEntries()) measure.lcp=e.startTime})
          .observe({type:'largest-contentful-paint',buffered:true});
        new PerformanceObserver(es=>{for(const e of es.getEntries()) if(!e.hadRecentInput) measure.cls+=e.value})
          .observe({type:'layout-shift',buffered:true});""")
    page.goto(origin+path)
    page.evaluate('document.fonts.ready')
    if js and not path.startswith('metodika/'):
        assert page.evaluate('typeof ym==="undefined" && typeof CALC==="object"')
    assert not page.failures,page.failures
    return page


def snapshot(p):
    return p.evaluate('keys=>Object.fromEntries(keys.map(k=>[k,document.getElementById(k).textContent]))',FIELDS)


def capture(folder,dest,headers=False):
    dest.mkdir(exist_ok=True,parents=True)
    stats={}
    with session(folder,headers) as (browser,origin):
        for width in [390,1440]:
            data={'chromium':browser.version,'runs':[]}
            stats[width]=data
            for i in range(3):
                p=visit(browser,origin,width,metrics=True)
                p.wait_for_timeout(1200)
                hit=p.evaluate("""() => {
                  const res=performance.getEntriesByType('resource');
                  return {...measure, resources:res.length, decoded_bytes:[...res, ...performance.getEntriesByType('navigation')].reduce((n,r)=>n+r.decodedBodySize,0),
                     fonts:res.filter(r=>r.name.endsWith('.woff2')).map(r=>new URL(r.name).pathname).sort()}
                }""")
                assert hit['lcp'] is not None and hit['fonts'] and hit['decoded_bytes'],hit
                data['runs'].append(hit)
                if i==0:
                    data['rendered']=snapshot(p)
                    data['default']=p.evaluate("""()=>({monthly:document.querySelector('#hOwn').value,
                    age:document.querySelector('#age')?.value, active:[...document.querySelectorAll('#pParams [aria-pressed=true]')].map(e=>e.innerText)})""")
                    p.screenshot(path=dest/f'{width}-first.png')
                    p.locator('.__gf-cookies-notification button').click()
                    if width<768:
                        p.locator('#calcGo').click()
                    p.locator('#pResult').scroll_into_view_if_needed()
                    p.wait_for_timeout(220)
                    p.locator('#pResult').screenshot(path=dest/f'{width}-result.png')
                assert not p.failures,p.failures
                p.close()
            for k in ['lcp','cls']:
                data[k+'_median']=median(r[k] for r in data['runs'])
            print(width,data['lcp_median'],data['cls_median'])
            p=visit(browser,origin,width,js=False)
            data['raw']=snapshot(p)
            p.screenshot(path=dest/f'{width}-nojs.png',full_page=True)
            p.close()
    (dest/'metrics.json').write_text(json.dumps(stats,ensure_ascii=False,indent=2)+'\n')


if __name__=='__main__':
    import sys
    baseline=sys.argv[1:] == ['baseline']
    capture(ROOT.parent/'final-v23' if baseline else ROOT/'release/public',
            WORK/('before' if baseline else 'after'),not baseline)
