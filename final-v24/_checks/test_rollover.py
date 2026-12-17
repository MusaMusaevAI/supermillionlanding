"""Exercise a single frozen delivery via HTTP. No generator, date overrides in HTML or external requests."""
import csv
from datetime import datetime, timedelta
from fractions import Fraction
from functools import lru_cache
import json
from pathlib import Path
import re
import tempfile
import time
import traceback
from zipfile import ZipFile
from zoneinfo import ZoneInfo

from audit import ROOT, WORK, manifest, sha
from release import production_html
from browser import EXAMPLE_MONTH, MOSCOW, session, snapshot
from playwright.sync_api import expect
from test_exports import Calendar, SITE, calendar_data, check_pdf, download, fitz
from test_scenarios import forecast, MONTHS, OF_MONTH, IN_MONTH, rub

RELEASE = ROOT/'release'
ZIP = RELEASE/'final-v24-server.zip'
OUT = ROOT/'review'
CONTROL = {
    '2026-12': (91,455000,182500,55250,310744,1003494,'июнь 2034'),
    '2027-01': (91,455000,210000,54600,310694,1030294,'июль 2034'),
    '2027-02': (90,450000,207500,53950,303008,1014458,'июль 2034'),
}
FIELDS = ('payments','own','support','tax','income','total','goal','payout','monthly')
norm = lambda s: ' '.join(s.split())
number = lambda s: int(re.sub(r'\D','',s))


@lru_cache(None)
def expected(start, mode):
    """Independent rational calculation and minimal payment search, not the site's JS."""
    year, m = map(int,start.split('-'))
    def flow(k):
        return forecast(m, 0, k, .5, True, 180)
    monthly = 5000
    if mode=='term':
        monthly = next(k for k in range(500,50001,100) if list(flow(k))[59][0] >= 1000000)
    if mode=='edited':
        monthly = 5500
    n, row = next((i,row) for i,row in enumerate(flow(monthly),1) if row[0]>=1000000)
    y, offset = divmod(m+n-2,12)
    total, own, support, tax, inc = [int(x+Fraction(1,2)) for x in row]
    result = n,own,support,tax,inc,total,f'{MONTHS[offset]} {year+y}'
    if mode=='monthly' and start in CONTROL:
        assert result==CONTROL[start],result
    return dict(zip(FIELDS,(*result,f'{MONTHS[m-1]} {year+15}',monthly)))


def lock(folder):
    archive = sha(ZIP.read_bytes())
    assert manifest((RELEASE/'SHA256SUMS').read_bytes()) == {ZIP.name:archive}
    raw = (folder/'site.sha256').read_bytes()
    assert raw==(RELEASE/'site.sha256').read_bytes()
    items = manifest(raw)
    for public in (folder/'public', RELEASE/'public'):
        actual = {f.relative_to(public).as_posix():sha(f.read_bytes()) for f in public.rglob('*') if f.is_file()}
        assert actual==items
    for name, digest in items.items():
        data = (ROOT/name).read_bytes()
        if name == 'index.html':
            data = production_html(data)
        assert sha(data) == digest, name
    assert items['media/og-million-v24.jpg']=='2dbd9e4a80ee4479443fae72765f8f9455484073e8cb09a4f382809c53b77e33'
    return dict(zip_sha256=archive,manifest_sha256=sha(raw),files=items)


def open_page(browser, origin, when, width, js, slow, fragment='', timer=False):
    p=browser.new_page(viewport=dict(width=width,height=844 if width==390 else 900),locale='ru-RU',
                       timezone_id=when.tzinfo.key,java_script_enabled=js, reduced_motion='reduce',
                       has_touch=width==390,is_mobile=width==390,service_workers='block')
    p.set_default_timeout(10000)
    p.errors=[]
    p.on('pageerror',lambda e:p.errors.append(str(e)))
    p.on('console',lambda e:p.errors.append(e.text) if e.type=='error' else None)
    p.on('response',lambda r:p.errors.append(str(r.status)) if r.status>=400 else None)
    def route(r):
        if not r.request.url.startswith(origin):
            p.errors.append('external request')
            return r.abort()
        if slow and r.request.url.endswith(('gazfond.css','export-guard.js')):
            time.sleep(.35)
        r.continue_()
    p.context.route('**/*',route)
    if timer:
        p.clock.install(time=when-timedelta(minutes=2))
        p.clock.pause_at(when)
    else:
        p.clock.set_fixed_time(when)
    if js and slow:
        p.add_init_script("""window.framesChecked=0; window.flashes=0;
        requestAnimationFrame(function probe(){
          const el=document.querySelector('#bdTotal');
          if (el && document.documentElement.classList.contains('calc-pending')){
            framesChecked++;
            if ([el,document.querySelector('#hNum'),...document.querySelectorAll('.example')]
                .some(n=>n.getClientRects().length && getComputedStyle(n).visibility==='visible')) flashes++;
          }
          if (document.readyState==='loading') requestAnimationFrame(probe);
        });""")
    p.goto(origin+fragment)
    p.evaluate('document.fonts.ready')
    assert p.evaluate('Date.now()')==int(when.timestamp()*1000)
    if js:
        assert p.evaluate('typeof ym==="undefined" && !location.hash.includes("calc/")')
        p.locator('.__gf-cookies-notification button').click()
    return p


def check_state(p, when, start, mode, js, log):
    current=when.strftime('%Y-%m')
    values={k:norm(v) for k,v in snapshot(p).items()}
    want=expected(start,mode)
    log.update(expected=want,screen=values)
    parts=[number(values[key]) for key in ('bContrib','bCofin','bDed','bInc','bdTotal')]
    payment=number(values['termNum']) if mode=='term' else (number(p.locator('#monthlyNum').input_value()) if js else 5000)
    got=dict(zip(FIELDS,(parts[0]//payment,*parts,values['termSub'].split()[-2]+' '+values['termSub'].split()[-1],
                         values['paySub'].split(', ')[-1],payment)))
    log['actual']=got
    assert got==want,(got,want)
    assert got['own']%payment==0 and number(values['bAdd'])==got['total']-got['own']
    assert got['payout'].endswith(values['payNum'])
    if mode=='monthly':
        assert values['hNum']==values['termNum']=='7,5'
    assert p.evaluate('document.documentElement.scrollWidth <= innerWidth')
    if not js:
        extracted = p.evaluate('''() => {
            const copy=document.body.cloneNode(true);
            copy.querySelectorAll('script,style,noscript').forEach(n=>n.remove());
            return ['#hcalc','#calc'].map(sel=>copy.querySelector(sel).textContent);
        }''')
        for area,field in zip(extracted,['hNum','bdTotal']):
            text=norm(area)
            assert text.index('Пример расчёта при первом взносе в декабре 2026 года') < text.index(values[field])
            assert 'до 25 декабря 2026' not in text
        log['without_noscript']=True
        for selector in ('#hcalc .example','#calc .example'):
            text=norm(p.locator(selector).text_content())
            assert 'Пример расчёта при первом взносе в декабре 2026 года' in text
            assert all(s in text for s in ['1 000 000 ₽','35 лет','100 000 ₽','5 000 ₽','НДФЛ'])
        assert p.locator('#exampleMonth').is_visible() and p.locator('#pResult').is_visible()
        assert p.locator('#heroExampleMonth').is_visible()==p.locator('#hNum').is_visible()
        assert not p.locator('#recommendation2026').text_content()
        assert not p.locator('button:visible,input:visible').count()
        return
    assert not p.locator('.example:visible').count()
    assert p.locator('#planOrigin').is_visible()==(current!=start)
    if current!=start:
        assert 'декабрь 2026' in norm(p.locator('#planOrigin').text_content())
    year=str(when.year)
    assert p.locator('[data-year], .yr').all_text_contents()==[year]*3
    rec=p.locator('#recommendation2026')
    active=when.year==2026 and (when.month,when.day)<(12,25)
    assert rec.evaluate('el=>!el.hidden')==active and ('25 декабря 2026' in norm(rec.text_content()))==active
    winter=when.month>=11
    title=norm(p.locator('#seasonTitle').text_content())
    assert title==('Взнос до конца года' if winter else 'Первый взнос')
    assert ('декабря' in p.locator('#seasonText').text_content())==winter
    assert p.locator('#seasonImage').get_attribute('src').endswith('hourglass.webp' if winter else 'safe.webp')
    log.update(year=year,recommendation=active,season=title)
    # Scrub the actual plotted point at the first crossing of the goal.
    tip=p.evaluate("""() => {
      const c=document.querySelector('#chart'), s=document.querySelector('#chartSvg');
      const marker=s.querySelector('circle[r="7"]'), r=s.getBoundingClientRect();
      c.dispatchEvent(new PointerEvent('pointerdown',{clientX:r.left+Number(marker.getAttribute('cx'))*r.width/s.viewBox.baseVal.width}));
      const text=document.querySelector('#tip').textContent;
      c.dispatchEvent(new PointerEvent('pointerleave',{pointerType:'mouse'}));
      return text;
    }""")
    log['tooltip']=norm(tip)
    assert got['goal'] in norm(tip) and rub(got['total']) in norm(tip),tip
    assert not p.errors,p.errors


def check_document(p,when,start,width,log):
    raw=download(p,'[data-pdf][data-pos=go]')
    pages=check_pdf(raw,width==390,'')
    with fitz.open(stream=raw,filetype='pdf') as doc:
        uri=doc[-1].get_links()[1]['uri']
    want=log['expected']
    stamp=f'{when.day} {OF_MONTH[when.month-1]} {when.year}'
    assert f"Дата расчёта {stamp}" in pages[-1] and all(stamp not in page for page in pages[:-1])
    assert f"/d{start.replace('-','')}?" in uri
    assert f"#calc/k{want['monthly']}/" in uri
    assert all(rub(want['total']) in page for page in pages[:4])
    assert all(rub(want[k]) in pages[1] for k in ('own','support','tax','income'))
    assert f"{want['payments']} платеж" in pages[1].replace('платёж','платеж'),pages[1][:160]
    assert all(want['goal'] in pages[i].lower() for i in [0,2,3])
    mo,year=want['payout'].split()
    assert f'{IN_MONTH[MONTHS.index(mo)]} {year}' in pages[3]
    log['pdf']=dict(sha256=sha(raw),pages=len(pages),issued=stamp,start=start,
                    return_type='link' if width==390 else 'QR decoded',total=want['total'])
    return uri[len(SITE):]


def check_ics(p,when,log):
    p.locator('[data-remind][data-pos=go]').click()
    events=Calendar.from_ical(calendar_data(p,log['width']==390)).walk('VEVENT')
    dates=[e.decoded('dtstart') for e in events]
    d=when.replace(hour=19,minute=30,second=0,microsecond=0,tzinfo=None)
    sat=(d+timedelta(days=(5-d.weekday())%7)).replace(hour=12,minute=0)
    assert dates==[d,sat if d<sat<d+timedelta(days=3) else d+timedelta(days=3),d+timedelta(days=7)]
    assert [str(e['URL']) for e in events]==[SITE+s for s in ('#calc','#go','#go')]
    assert all(log['actual']['goal'] in norm(str(e['DESCRIPTION'])) and e.walk('VALARM') for e in events)
    log['calendar']=[d.isoformat() for d in dates]


def matrix():
    for m in CONTROL:
        for w in (390,1440):
            for slow in (False,True):
                for mode in ('monthly','term','static'):
                    yield 'fresh',m+'-15T12:00:00',w,mode,slow
    for night in ('2026-12-24','2026-12-31','2027-01-31'):
        for w in (390,1440):
            yield 'midnight',night+'T23:59:59',w,'monthly',False
            yield 'wake',night+'T23:59:59',w,'edited',False
    for m in ('2027-01','2027-02'):
        for w in (390,1440):
            for kind in ('restore','invalid'):
                yield kind,m+'-15T12:00:00',w,'monthly',False
    for w in (390,1440):
        yield 'linked-midnight','2026-12-31T23:59:59',w,'monthly',False
        for kind in ('Moscow','New_York'):
            yield kind,'2027-02-01T00:00:01',w,'monthly',False


def run_case(b,origin,links,case,log):
    kind,stamp,width,mode,slow=case
    when=datetime.fromisoformat(stamp).replace(tzinfo=MOSCOW)
    if kind=='New_York':
        when=when.astimezone(ZoneInfo('America/New_York'))
    js=mode!='static'
    timer=kind in ('midnight','linked-midnight')
    linked=kind in ('restore','linked-midnight')
    start=EXAMPLE_MONTH if not js or linked else when.strftime('%Y-%m')
    log.update(zone=when.tzinfo.key,device=when.isoformat(),width=width,js=js,scenario=kind,
               mode=mode,slow=slow,source=('HTML' if not js else ('QR' if width==1440 else 'PDF') if linked else 'device'),
               start=start,expected=expected(start,mode))
    bad='#calc/k8500/e3/s2/a49/g2000000/f10000/r0/m0/y7/d202613'
    fragment=links[width] if linked else bad if kind=='invalid' else ''
    p=open_page(b,origin,when,width,js,slow,fragment,timer)
    if js and slow:
        log['pending_frames'],log['flash_frames']=p.evaluate('[framesChecked,flashes]')
        assert log['pending_frames'] and not log['flash_frames']
    if mode=='term':
        p.locator('[data-mode=term]').click()
        expect(p.locator('#bdTotal')).to_have_text(rub(expected(start,mode)['total']))
    if mode=='edited':
        p.locator('#monthlyNum').fill('5500')
        p.locator('#monthlyNum').blur()
        expect(p.locator('#bdTotal')).to_have_text(rub(expected(start,mode)['total']))
    if js and width==390 and not linked:
        p.locator('#calcGo').click()
    if timer or kind=='wake':
        before={}
        check_state(p,when,start,mode,js,before)
        log['before']=before
        when+=timedelta(seconds=2)
        if timer:
            p.clock.fast_forward(2000)
        else:
            p.clock.set_fixed_time(when)
            p.evaluate('document.dispatchEvent(new Event("visibilitychange"))')
        assert p.evaluate('Date.now()')==int(when.timestamp()*1000)
        if not linked:
            start=when.strftime('%Y-%m')
        log.update(start=start,device=when.isoformat(),before_device=stamp)
        assert p.locator('#tip').is_hidden()
    check_state(p,when,start,mode,js,log)
    if timer:
        p.clock.resume()
    if kind=='invalid':
        for code in (None,bad.replace('202613','202612'),bad):
            if code:
                p.evaluate('code=>location.hash=code',code)
                p.wait_for_url(origin+'#calc')
            if code and code.endswith('202612'):
                assert p.locator('#age').input_value()=='49' and p.locator('#planOrigin').is_visible()
            else:
                assert not p.evaluate('history.state?.pdsPlan')
                assert p.locator('#age').input_value()=='35' and p.locator('#reinvest').is_checked()
                assert p.locator('#sexSeg [aria-pressed=true]').get_attribute('data-sex')=='f'
                assert p.locator('#incomeSeg [aria-pressed=true]').get_attribute('data-k') in ('0.5','.5')
                assert p.locator('#years').input_value()=='5'
                assert 'повреждена' in p.locator('#toastT').text_content()
                check_state(p,when,start,mode,js,log)
        p.reload()
        check_state(p,when,start,mode,js,log)
        log['invalid_reset']=True
    if js:
        code=check_document(p,when,start,width,log)
        if kind=='fresh' and not slow and mode=='monthly' and start==EXAMPLE_MONTH:
            links[width]=code
        if timer or kind=='wake':
            check_ics(p,when,log)
        if kind=='restore':
            assert code==links[width]
            p.reload()
            check_state(p,when,start,mode,js,log)
            p.locator('#planOrigin button').click()
            assert not p.evaluate('history.state?.pdsPlan')
            reset={}
            log['reset']=reset
            current=when.strftime('%Y-%m')
            check_state(p,when,current,mode,js,reset)
            check_document(p,when,current,width,reset)
            p.reload()
            check_state(p,when,current,mode,js,reset)
    assert not p.errors,p.errors


def main():
    WORK.mkdir(exist_ok=True)
    OUT.mkdir(exist_ok=True)
    evidence=OUT/'evidence'
    evidence.mkdir(exist_ok=True)
    cases=list(matrix())
    assert len(cases)==62
    rows=[]
    links={}
    summary={'started':datetime.now(MOSCOW).isoformat(),'expected':len(cases),'passed':0,'skipped':len(cases)}
    def write():
        summary.update(failed=len(rows)-summary['passed'],skipped=len(cases)-len(rows))
        (OUT/'archive-check.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2)+'\n')
    write()
    with tempfile.TemporaryDirectory(dir=WORK) as tmp:
        folder=Path(tmp)
        summary['zip_before']=sha(ZIP.read_bytes())
        with ZipFile(ZIP) as z:
            assert len(z.namelist())==len(set(z.namelist())) and z.testzip() is None
            z.extractall(folder)
        summary['before']=lock(folder)
        assert summary['zip_before']==summary['before']['zip_sha256']
        with session(folder/'public',True) as (browser,origin):
            summary['chromium']=browser.version
            for i,case in enumerate(cases,1):
                filename=f'evidence/{i:02d}.json'
                log={'id':i,'checked_at':datetime.now(MOSCOW).isoformat(),'zip_sha256':summary['zip_before'],
                     'evidence':filename,'verdict':'FAIL'}
                try:
                    run_case(browser,origin,links,case,log)
                    log['verdict']='PASS'
                    summary['passed']+=1
                except Exception:
                    log['error']=traceback.format_exc(limit=3)[-1300:]
                    print(log['error'],flush=True)
                finally:
                    for context in browser.contexts:
                        context.close()
                (OUT/filename).write_text(json.dumps(log,indent=2,ensure_ascii=False)+'\n')
                print(i,case,log['verdict'],flush=True)
                row={k:log.get(k,'') for k in ('id','checked_at','device','zone','width','js','slow','scenario','mode','source','start')}
                for k in FIELDS:
                    for group in ('expected','actual'):
                        row[group+'_'+k]=log.get(group,{}).get(k,'')
                row.update(pdf=log.get('pdf',{}).get('issued',''),verdict=log['verdict'],evidence=filename,zip_sha256=summary['zip_before'])
                rows.append(row)
                write()
        summary['after']=lock(folder)
        summary['unchanged']=summary['before']==summary['after']
        summary['finished']=datetime.now(MOSCOW).isoformat()
        write()
    with (OUT/'month-rollover.csv').open('w',encoding='utf-8-sig',newline='') as f:
        writer=csv.DictWriter(f,fieldnames=rows[0],lineterminator='\n')
        writer.writeheader()
        writer.writerows(rows)
    assert summary['unchanged'] and summary['passed']==len(cases), (summary['failed'],summary['skipped'])
    print('PASS',len(cases),'unchanged archive',summary['zip_before'])


if __name__=='__main__':
    main()
