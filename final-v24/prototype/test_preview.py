"""Offline checks for the stage 3 overlay. No analytics, form submissions or live traffic."""
import re
from io import BytesIO
from PIL import Image
import tempfile
from pathlib import Path
from preview import overlay, WORK, PUBLIC, AMOUNTS, LABELS, visit, session, snapshot, engine, number
from test_exports import check_pdf, download


def enter(page, selector):
    element = page.locator(selector)
    element.focus()
    page.keyboard.press('Enter')
    assert element.evaluate('el=>el.parentElement.open')


def fits(page, parent, selector):
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    parts = page.locator(parent).locator(selector)
    assert parts.count()
    assert parts.evaluate_all('els=>els.every(e=>e.scrollWidth<=e.clientWidth+1)'), parts.evaluate_all(
        'els=>els.filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>[e.className,e.scrollWidth,e.clientWidth])')


def apply(page, amount):
    btn=page.locator(f'[data-monthly="{amount}"]')
    btn.focus()
    page.keyboard.press('Enter')
    page.wait_for_function('() => document.activeElement.id === "pResult"')
    assert page.locator('#pResult').is_visible()
    assert page.locator('#modeSeg [data-mode=monthly]').get_attribute('aria-pressed') == 'true'
    assert page.locator('#goalSeg [data-v="1000000"]').get_attribute('aria-pressed') == 'true'
    assert int(page.locator('#monthly').input_value()) == amount
    assert not page.failures, page.failures


def test(browser,origin,date,width,js):
    mobile = width < 768
    p=visit(browser,origin,width,date,js)
    assert p.locator('#calc + #comparison + #go').count() == 1
    assert p.evaluate("typeof ym === 'undefined'")
    assert p.locator('#comparison .compare-links a[href="metodika/"]').is_visible()
    assert p.locator('.demo-logo path').count()==10
    assert p.locator('a.gf-header__logo img').count()==0
    if js:
        p.locator('.__gf-cookies-notification button').click()
    assert p.locator('#comparison time').get_attribute('datetime') == date
    assert p.locator('#comparison tbody').count()==5
    assert p.locator('#comparison details[open]').count()==0
    assert p.locator('#comparison tbody dd').count()==20
    enter(p, '#comparison > details > summary')
    for amount in AMOUNTS:
        selector = f'tbody[data-payment="{amount}"]'
        row = p.locator(selector)
        enter(p,selector+' summary')
        assert row.locator('button').is_visible()==js
        assert row.locator('dl').is_visible()
        assert number(row.locator('th').inner_text())==amount
        assert sum(number(v) for v in row.locator('dd').all_text_contents()) == number(row.locator('[data-label="total"]').text_content())
        fits(p, '#comparison', 'table, tbody th, td, summary, dd, dt, button:visible')
        if js:
            model = engine(p,amount,date)
            apply(p,amount)
            vals=snapshot(p)
            assert number(vals['bdTotal'])==model['value']==number(row.locator('[data-label="total"]').text_content())
            assert number(vals['bContrib'])==model['own']==number(row.locator('[data-label="own"]').text_content())
            assert row.locator('dd').all_text_contents()==[vals[k] for k in LABELS]
            assert ' '.join(row.locator('[data-label="term"]').inner_text().split()).endswith(vals['termNum']+' '+vals['termUnit'])
            assert vals['termSub'].split(': ')[1] in row.locator('summary').inner_text()
            if amount==5000 and width!=320:
                pdf = check_pdf(download(p,'#pResult [data-pdf]'), mobile, '')
                assert ' '.join(vals['bdTotal'].split()) in pdf[1]
        if amount!=5000:
            row.locator('summary').press('Enter')
    assert p.locator('#go a[data-goal="cta_contract"]').first.is_visible()
    assert not p.failures, p.failures
    if js:
        p.locator('[data-payment="5000"]').evaluate("el=>el.scrollIntoView({block:'center'})")
        p.wait_for_timeout(250)
        p.screenshot(path=WORK/f'comparison-{width}.png')
        # Stress layout in a disposable DOM only. Never change saved example data.
        p.locator('[data-label="total"], .compare-list dd').evaluate_all(
            "els=>els.forEach(el=>{el.dataset.was=el.textContent;el.textContent='123 456 789 ₽'})")
        fits(p, '#comparison', 'tbody td, dd')
        p.locator('[data-was]').evaluate_all('els=>els.forEach(el=>{el.textContent=el.dataset.was;delete el.dataset.was})')
        if mobile:
            p.locator('#calcBack').click()
            p.wait_for_function('() => document.querySelector("#modeSeg").contains(document.activeElement)')
        p.locator('#modeSeg [data-mode=term]').click()
        p.locator('#goalSeg [data-v=custom]').click()
        p.locator('#goalNum').fill('2300000')
        p.locator('#sexSeg [data-sex=m]').click()
        p.locator('#firstSeg [data-v="50000"]').click()
        p.locator('#incomeSeg [data-k="0.25"]').click()
        p.locator('#age').press('ArrowRight')
        p.locator('#reinvest').press('Space')
        p.wait_for_function("() => document.querySelector('#resLabel').textContent.replace(/\\D/g,'') === '2300000'")
        apply(p,5000)
        for match in ('#sexSeg [data-sex=m]','#firstSeg [data-v="50000"]','#incomeSeg [data-k="0.25"]'):
            assert p.locator(match).get_attribute('aria-pressed')=='true'
        assert p.locator('#age').input_value()=='36' and not p.locator('#reinvest').is_checked()
        expected = p.evaluate("""startMonth=>{
            const res=CALC.simulate({first:50000,monthly:5000,k:0.25,reinvest:false,startMonth,target:1000000});
            return Math.round(res.hist[res.goalMonths-1].value);
        }""",int(date[-2:])-1)
        assert number(snapshot(p)['bdTotal'])==expected
    enter(p,'#legal > summary')
    assert p.locator('#legal a[href="metodika/"]').is_visible()
    assert not p.failures, p.failures
    p.locator('#comparison a[href="metodika/"]').click()
    p.wait_for_url(origin+'metodika/')
    p.evaluate('document.fonts.ready')
    assert p.locator('time').get_attribute('datetime')==date
    fits(p,'main','p, h1, h2, dl, dd, a.gf-btn')
    nums=[int(v) for v in re.findall(r'\d+',re.sub(r'\s','',p.locator('#equation').inner_text()))]
    assert len(nums)==5 and sum(nums[:4])==nums[4]==number(p.locator('#total').inner_text())
    if js:
        p.screenshot(path=WORK/f'method-{width}.png')
    p.locator('.gf-btn[href="../#calc"]').click()
    p.wait_for_url(origin+'#calc')
    assert p.locator('#calc').is_visible()
    assert not p.failures, p.failures
    p.close()
    print('OK · table and method',width,'JS',js,flush=True)


def motion(browser,origin,date):
    for width in (390,1440):
        page=visit(browser,origin,width,date)
        page.emulate_media(reduced_motion='no-preference')
        page.locator('.__gf-cookies-notification button').click()
        page.locator('#comparison > details > summary').click()
        page.wait_for_timeout(800)
        page.locator('tbody[data-payment="3000"] summary').click()
        page.locator('[data-monthly="3000"]').click()
        page.wait_for_function('() => document.activeElement.id === "pResult"')
        page.wait_for_timeout(1400)
        box=page.locator('#termNum').bounding_box()
        assert 0<=box['y']<700 and 0<=box['x']<width, box
        assert page.evaluate('document.activeElement.id')=='pResult' and not page.failures, page.failures
        page.close()
        print('OK · motion and pointer',width,flush=True)


def header(browser,origin,date):
    for width in (320,390,768,1024,1440,1920):
        p=visit(browser,origin,width,date)
        p.locator('.__gf-cookies-notification button').click()
        p.mouse.move(width-10,250)
        logo=p.locator('a.gf-header__logo')
        for scrolled in (False,True):
            if scrolled:
                p.evaluate("window.scrollTo(0,innerHeight)")
                p.wait_for_selector('#siteHeader.is-scrolled')
            box=logo.bounding_box()
            assert box['x']>=0 and 0<=box['y']<105 and box['width']>=65
            img=Image.open(BytesIO(logo.screenshot())).convert('RGB')
            ink=(0,112,186) if scrolled else (255,255,255)
            assert img.getcolors(100000) and dict((c,n) for n,c in img.getcolors(100000)).get(ink,0)>img.width*img.height*.03, (width,scrolled)
        p.goto(origin+'#comparison')
        p.wait_for_selector('#comparison > details[open] .compare-main')
        fits(p,'#comparison','table, tbody th, td, summary')
        assert p.locator('#comparison').bounding_box()['y'] < 200
        assert p.evaluate("[...document.images].every(i=>!i.complete||i.naturalWidth>0)")
        assert not p.failures, p.failures
        p.close()
        print('OK · inline logo, sticky header, direct link',width,flush=True)


if __name__=='__main__':
    date=re.search('id="exampleMonth" datetime="([^"]+)"',(PUBLIC/'index.html').read_text())[1]
    WORK.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=WORK) as tmp:
        overlay(Path(tmp)/'final-v24')
        with session(Path(tmp)) as (browser,origin):
            origin += 'final-v24/'
            for width in (320,390,1440):
                for js in (False,True):
                    test(browser,origin,date,width,js)
            motion(browser,origin,date)
            header(browser,origin,date)
