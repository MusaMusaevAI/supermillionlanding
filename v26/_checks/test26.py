"""Only intercepted browser traffic. No requests to the fund or Yandex."""
from pathlib import Path
import sys,re,shutil,tempfile
from urllib.parse import urlparse,unquote
from datetime import datetime,timezone
from email.utils import format_datetime
from build import ROOT,build
sys.path.insert(0,str(ROOT.parent/'final-v24/_checks'))
import test_exports as t
RU=t.SITE
COM='https://million.gazfond-pn.com/v26/'
STAGE='https://preview.invalid/private/'
QR='#calc/k12000/e2/s1/a35/g2000000/f10000/r1/m0/y5/d202609?utm_source=plan_pdf&utm_medium=qr&utm_campaign=pds_million_v23'
DATE='2026-12-15T07:41:58Z'
def start(browser,site=RU,m=False,zone='Europe/Moscow',root=ROOT,when=DATE,hash='',width=None,html=None,motion=False):
    p=browser.new_page(viewport={'width':width or (390 if m else 1280),'height':844},is_mobile=m,has_touch=m,
        locale='ru-RU',timezone_id=zone,reduced_motion='no-preference' if motion else 'reduce',service_workers='block')
    p.set_default_timeout(7000)
    p.errors=[];p.urls=[];p.tags=[];p.when=when;p.age='0';p.bad='';p.html=html
    p.clock.install(time='2032-11-03T16:20:00Z')
    p.on('pageerror',lambda e:p.errors.append(str(e)))
    def serve(r):
        u=r.request.url
        p.urls.append(u)
        if u.startswith('https://mc.yandex.ru/metrika/tag.js?id='):
            p.tags.append(int(u.split('=')[-1]))
            return r.fulfill(content_type='application/javascript',body='window.testUrl=location.href')
        if not u.startswith(site):
            p.errors.append(u)
            return r.abort()
        rel=unquote(urlparse(u).path[len(urlparse(site).path):]) or 'index.html'
        if rel=='clock.txt':
            assert '?r=' in u
            if not p.when:return r.abort()
            stamp=format_datetime(datetime.fromisoformat(p.when.replace('Z','+00:00')),usegmt=True) if p.when!='invalid' else 'invalid'
            return r.fulfill(body=(root/'clock.txt').read_bytes(),headers={'Date':stamp,'Age':p.age,'Cache-Control':'no-store','Last-Modified':'Sun, 10 Oct 2010 10:10:10 GMT'})
        if rel=='index.html' and p.html:return r.fulfill(content_type='text/html',body=p.html)
        file=(root/rel).resolve()
        if not file.is_file() or root not in file.parents:
            p.errors.append(rel);return r.abort()
        if p.bad and rel.endswith(p.bad):return r.fulfill(body=file.read_bytes()+b' ',content_type='application/javascript')
        return r.fulfill(path=file)
    p.route('**/*',serve)
    p.add_init_script("window.MILLION_COUNTER_URL='/fake'")
    p.goto(site+hash)
    settle(p)
    return p
def settle(p):
    p.wait_for_timeout(160)
    assert not p.errors,p.errors
    p.evaluate('document.fonts.ready')
def consent(p):
    p.locator('.__gf-cookies-notification button').click()
    settle(p)
def tick(p,date):
    p.when=date
    p.evaluate("window.dispatchEvent(new Event('focus'))")
    settle(p)
def events(p):
    p.locator('[data-remind]:visible').last.click()
    data=t.calendar_data(p,p.viewport_size['width']<768)
    ev=t.Calendar.from_ical(data).walk('VEVENT')
    assert len(ev)==3 and all(e.walk('VALARM') and str(e['URL']).startswith(RU) for e in ev)
    return [e.decoded('dtstart').strftime('%Y-%m-%d %H:%M') for e in ev]
def pdf(p,m):
    data=t.download(p,'[data-pdf]:visible')
    pages=t.check_pdf(data,m,'')
    with t.fitz.open(stream=data,filetype='pdf') as doc:
        link=doc[-1].get_links()[-1]['uri']
    return link,pages
def check(b,m):
    site=COM if m else RU
    ident=115110424 if m else 115110419
    p=start(b,site,m,'America/Los_Angeles' if m else 'Europe/Moscow',hash='?proof=1&demo=1#go')
    assert p.tags==[ident] and p.is_visible(".__gf-cookies-notification") and not p.is_visible('[data-proof]') and not p.is_visible('.m-pop')
    assert p.is_visible('#seasonText') and p.inner_text('[data-year]')=='2026'
    consent(p)
    assert p.tags==[ident] and p.evaluate("ym.a.filter(a=>a[1]==='init'&&a[2].webvisor&&a[2].clickmap&&a[2].trackLinks&&a[2].accurateTrackBounce).length")==1
    assert set(p.locator('.ym-record-keys').evaluate_all('els=>els.map(e=>e.id)')) == {'hOwn','monthlyNum','goalNum'}
    for id in ('hOwn','hMonthly','monthlyNum','monthly','goalNum','firstSeg','termNum','goFirst','goSummary'):
        assert p.locator('#'+id).evaluate("e=>!e.closest('.ym-hide-content,.ym-disable-keys')")
    for id in ('age','ageOut','sexSeg','incomeSeg','paySub'):
        assert p.locator('#'+id).evaluate("e=>!!e.closest('.ym-hide-content')")
    assert p.locator('#age.ym-disable-keys').count()==1
    assert '7 500' in p.inner_text('#goSummary')
    assert p.locator('#goBtn').get_attribute('href')==t.CONTRACT.replace('medium=pdf','medium=go')
    if not m:
        p.click('#hPresets [data-v="10000"]');settle(p)
        assert '10 000' in p.inner_text('#goSummary')
    for i,value in enumerate([3000,10000]):
        if i and m:p.click('#calcBack')
        p.click('#presetSeg [data-v="'+str(value)+'"]')
        if m:p.click('#calcGo')
        p.locator('.m-stats').evaluate("el=>el.scrollIntoView({block:'center'})")
        p.wait_for_timeout(1300)
    goals=p.evaluate("ym.a.filter(a=>a[1]==='reachGoal').map(a=>a[2])")
    assert goals.count('calc_personal_result')==goals.count('calc_recalculate')==1,goals
    assert not p.evaluate("JSON.stringify(ym.a).includes('10000')")
    if m:p.click('#calcBack')
    p.click('[data-mode=term]')
    if m:p.click('#calcGo')
    settle(p)
    assert '9 700' in p.inner_text('#goMonthly')
    times=events(p)
    assert times==['2026-12-%s 19:30'%d for d in ((15,17,21) if m else (15,18,22))],times
    link,pages=pdf(p,m)
    assert '9 700 ₽' in pages[0] and '1 005 283 ₽' in pages[1] and '15 декабря 2026' in pages[-1] and '/d202612?' in link
    assert not any(re.search(r'/stats|/event|stats.json|/fake',u) for u in p.urls)
    p.goto(site+QR);settle(p)
    assert p.tags==[ident,ident] and p.evaluate("!location.hash.includes('k12000')&&!testUrl.includes('k12000')&&!JSON.stringify(ym.a).includes('12000')")
    assert '12 000' in p.inner_text('#goMonthly') and not p.is_visible('.__gf-cookies-notification')
    tick(p,'2026-12-31T21:00:01Z')
    assert p.inner_text('[data-year]')=='2027' and not p.is_visible('#seasonText')
    link,pages=pdf(p,m)
    assert '/d202609?' in link and '1 января 2027' in pages[-1],link
    assert not p.errors,p.errors
    p.close()
    p=start(b,site,m,when=None);consent(p)
    assert not p.is_visible('#seasonText') and p.locator('#recommendation2026').is_hidden()
    if m:p.click('#calcGo')
    assert len(events(p))==3
    link,_=pdf(p,m)
    assert '/d203211?' in link
    p.age='120';tick(p,DATE)
    assert p.inner_text('[data-year]')=='2032'
    p.age='0';tick(p,'invalid');assert not p.is_visible('#seasonText')
    tick(p,DATE);assert p.locator('#recommendation2026').get_attribute('hidden') is None
    tick(p,'2026-12-24T21:00:01Z');assert p.locator('#recommendation2026').get_attribute('hidden') is not None
    tick(p,'2026-12-31T20:59:59Z');p.when='2026-12-31T21:00:02Z';p.wait_for_timeout(1400)
    assert p.inner_text('[data-year]')=='2027'
    assert not p.is_visible('#seasonText')
    assert p.inner_text('#termNum') in p.inner_text('#goTerm')
    p.close()
    print('OK',site,'mobile' if m else 'desktop',times,flush=True)
def cache(b):
    with tempfile.TemporaryDirectory() as d:
        root=Path(d)/'site'
        shutil.copytree(ROOT,root)
        p=start(b,STAGE,root=root);consent(p)
        assert not p.tags
        old=p.evaluate("document.querySelector('script[src]').src")
        for name in ['media/pdf/plan-pdf.js','reminders.js','kit/gazfond.css']:
            with (root/'_src'/name).open('a') as f:f.write('\n/* next release */\n')
        prefix=build(root)
        q=start(b,STAGE,root=root);consent(q)
        assert prefix not in old and prefix in q.evaluate("document.querySelector('script[src]').src")
        for tab in [p,q]:
            link,_=pdf(tab,False)
            assert '/k7500/' in link
            assert all((prefix in u)==(tab==q) for u in tab.urls if '/releases/' in u)
            assert not tab.errors
            tab.close()
        p=start(b,STAGE,root=root);consent(p)
        p.bad='plan-pdf.js'
        p.click('[data-pdf]:visible');p.wait_for_timeout(1200)
        assert 'Не удалось' in ' '.join(p.inner_text('#toastT').split()),p.inner_text('#toastT')
        p.close()
    print('OK immutable releases and SRI')
if __name__=='__main__':
    with t.sync_playwright() as pw:
        b=pw.chromium.launch(executable_path='/usr/bin/chromium')
        for m in (False,True):check(b,m)
        cache(b)
