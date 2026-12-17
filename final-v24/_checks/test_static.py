"""Acceptance on loopback. Compare the raw document, clean JS render, CALC and release metadata."""
import argparse
import json
import re
import shutil
import tempfile
from pathlib import Path
from xml.etree import ElementTree as ET
from PIL import Image
from audit import ROOT, WORK, SITE
from browser import session, visit, snapshot, EXAMPLE_MONTH
from example import generate
from release import PREVIEW


def number(text):
    return int(re.sub(r'\D','',text))


def engine(page, payment, date):
    return page.evaluate("""([monthly,startMonth])=>{
        const sim=CALC.simulate({first:0,monthly,k:0.5,reinvest:true,startMonth,target:1000000});
        const m=sim.goalMonths;
        if(!m) return null;
        const h=sim.hist[m-1];
        return {months:m, value:Math.round(h.value), own:h.contrib, support:h.cofin, tax:h.dedRe};
    }""",[payment,int(date[5:])-1])


def inspect_head(p,seo,share_base):
    for selector, key in [('link[rel=canonical]','href'),('meta[property="og:url"]','content')]:
        tag = p.locator('head '+selector)
        assert tag.count()==1 and tag.get_attribute(key)==(SITE if key=='href' else share_base)
    assert p.locator('title').count()==p.locator('meta[name=description]').count()==1
    assert not p.locator('meta[name=robots]').count()
    assert p.locator('#faq details').count()==9 and p.locator('#faq #legal').count()==0
    assert p.locator('#legal .plan-note').count()==6
    for faq in p.locator('#faq details').all():
        for selector in ('summary','.gf-faq__a'):
            assert faq.locator(selector).text_content().strip()
    assert p.locator('main').count()==p.locator('h1').count()==p.locator('footer').count()==1
    assert p.evaluate("""[...document.querySelectorAll('a[href^="#"]')].every(a=>document.getElementById(a.hash.slice(1)))""")
    links=p.locator('a[href^="https://contract-pds."]').evaluate_all("aa=>aa.map(a=>a.href)")
    assert links and all('utm_campaign=pds_million_v23' in s for s in links)
    assert p.locator('a#heroCta').is_visible()
    if not seo:
        return
    alt = 'ГАЗФОНД пенсионные накопления. Программа долгосрочных сбережений. Цель 1 000 000. Быстрее в ПДС. С поддержкой государства'
    for name,value in [('og:image:type','image/jpeg'),('og:image',share_base+'media/og-million-v24.jpg'),('og:image:width','1200'),('og:image:height','630'),
                       ('twitter:card','summary_large_image'),('og:image:alt',alt),
                       ('twitter:image',share_base+'media/og-million-v24.jpg'),('twitter:image:alt',alt)]:
        elem=p.locator(f'meta[property="{name}"],meta[name="{name}"]')
        assert elem.count()==1 and elem.get_attribute('content')
        if value: assert elem.get_attribute('content')==value
    data=json.loads(p.locator('script[type="application/ld+json"]').text_content())
    assert data['@context']=='https://schema.org' and len(data['@graph'])==3
    entities={e['@type']:e for e in data['@graph']}
    org,site,web=[entities[t] for t in ['Organization','WebSite','WebPage']]
    assert len({e['@id'] for e in entities.values() if e['@id'].startswith('https://')})==3
    assert site['url']==web['url']==SITE and web['isPartOf']['@id']==site['@id']
    assert web['publisher']['@id']==site['publisher']['@id']==org['@id']
    assert web['inLanguage']==site['inLanguage']=='ru-RU' and web['name']==p.title()
    assert org['name'] in p.locator('footer').text_content()
    assert org['url']==p.locator('a.gf-header__logo').get_attribute('href')
    assert number(org['telephone'])==number(p.locator('.gf-footer__phone').text_content())


def check(folder,date,seo=False,headers=False,share_base=SITE):
    with session(folder,headers) as (browser,origin):
        for width in [390,1440]:
            path='?utm_source=acceptance&utm_campaign=pds_million_v23#calc' if width==390 else ''
            raw=visit(browser,origin,width,date,False,path)
            p=visit(browser,origin,width,date,True,path)
            for page in [raw,p]:
                assert page.url==origin+path
                inspect_head(page,seo,share_base)
                assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
            assert raw.locator('#exampleMonth').get_attribute('datetime')==date
            assert raw.locator('#exampleMonth').is_visible()
            assert raw.locator('#pResult').is_visible() and raw.locator('#pResult').bounding_box()['x']>=0
            assert not raw.locator('button:visible,input:visible').count()
            assert 'JavaScript' in raw.locator('#calc .example').inner_text()
            a=snapshot(raw)
            b=snapshot(p)
            assert all(a.values()) and a==b, (a,b)
            assert a['hNum']==a['termNum'] and a['hUnit']==a['termUnit']
            model=engine(p,5000,date)
            for key,field in [('value','bdTotal'),('own','bContrib'),('support','bCofin'),('tax','bDed')]:
                assert model[key]==number(a[field])
            assert sum(number(a[k]) for k in ['bContrib','bCofin','bDed','bInc'])==number(a['bdTotal'])
            assert number(a['bAdd'])+model['own']==model['value']
            if date in ('2026-12','2027-01'):
                assert p.locator('#recommendation2026').get_attribute('hidden') is None if date=='2026-12' else p.locator('#recommendation2026').is_hidden()
                assert ('конца' in p.locator('#seasonTitle').text_content())==(date=='2026-12')
                assert a['payNum']==str(int(date[:4])+15)
            for page in [raw,p]:
                if page==p:
                    page.locator('.__gf-cookies-notification button').click()
                    assert 'cookies_notification_hidden=Y' in page.evaluate('document.cookie')
                for target in ['#faq details:first-of-type','#legal']:
                    el=page.locator(target).first
                    el.locator('summary').focus()
                    page.keyboard.press('Enter')
                    assert el.get_attribute('open') is not None
                assert all(note.is_visible() for note in page.locator('#legal .plan-note').all())
                assert not page.failures,page.failures
            if width==1440:
                for payment in (2000,3000,5000,10000,15000):
                    p.locator(f'#hPresets [data-v="{payment}"]').click()
                    expected=engine(p,payment,date)
                    p.wait_for_function("v=>Number(document.querySelector('#bdTotal').textContent.replace(/[^0-9]/g,''))===v",arg=expected['value'])
                    a=snapshot(p)
                    assert a['termNum']==a['hNum'] and number(a['bContrib'])==expected['own']
                p.reload()
                assert not p.locator('.__gf-cookies-notification').count() and p.url==origin
            assert not p.failures,p.failures
            raw.close()
            p.close()
        if seo:
            ns='{http://www.sitemaps.org/schemas/sitemap/0.9}'
            tree=ET.parse(folder/'sitemap.xml').getroot()
            assert tree.tag==ns+'urlset' and len(tree)==len(tree[0])==1
            assert tree[0].tag==ns+'url' and tree[0][0].tag==ns+'loc' and tree[0][0].text==SITE
            from hashlib import sha256
            jpg = folder/'media/og-million-v24.jpg'
            assert sha256(jpg.read_bytes()).hexdigest()=='2dbd9e4a80ee4479443fae72765f8f9455484073e8cb09a4f382809c53b77e33'
            with Image.open(jpg) as image:
                assert image.size==(1200,630) and image.format=='JPEG'
                image.verify()
    print('OK',folder.name,date,'raw + JS, engine, anchors, presets, keyboard, cookies, UTM, metadata',flush=True)


def dates(seo):
    WORK.mkdir(exist_ok=True)
    for date in [EXAMPLE_MONTH,'2027-01']:
        with tempfile.TemporaryDirectory(dir=WORK) as tmp:
            d=Path(tmp)
            for name in ['kit','img','media']:
                shutil.copytree(ROOT/name,d/name)
            for pattern in ['*.css','*.js','sitemap.xml']:
                for f in ROOT.glob(pattern):
                    shutil.copy(f,d)
            html=generate((ROOT/'index.html').read_text(),date)
            (d/'index.html').write_text(html,encoding='utf-8')
            check(d,date,seo,share_base=PREVIEW)


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--p0',action='store_true')
    args=parser.parse_args()
    check(ROOT,EXAMPLE_MONTH,not args.p0,share_base=PREVIEW)
    dates(not args.p0)
