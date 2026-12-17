"""Match CTA geometry to 7eb3c7a. Check rendered CSS, keyboard and pointer states."""
import json
import re
from browser import ROOT, WORK, session, visit

DEST=ROOT/'review'
WIDTHS=(320,390,1024,1139,1140,1440)
ORANGE=[255,125,74]
DARK=[48,48,48]


def luminance(rgb):
    parts=[c/255 for c in rgb]
    linear=[c/12.92 if c<=0.04045 else ((c+.055)/1.055)**2.4 for c in parts]
    return sum(k*c for k,c in zip([.2126,.7152,.0722],linear))


def measure(p,name,selector,phase,width):
    button=p.locator(selector)
    button.scroll_into_view_if_needed()
    data={}
    for state in ('normal','hover','focus'):
        p.mouse.move(1,1)
        if state=='hover':
            button.hover()
        if state=='focus':
            p.keyboard.press('Tab')
            button.focus()
        p.wait_for_timeout(200)
        r=button.evaluate("""b=>{
          const s=getComputedStyle(b), r=b.getBoundingClientRect(), box=b.parentElement.getBoundingClientRect();
          return {color:s.color,background:s.backgroundColor,geometry:[r.x,r.y-box.y,r.width,r.height],
             hover:b.matches(':hover'),focus:b.matches(':focus-visible'),outline:s.outlineStyle,
             size:s.fontSize,weight:s.fontWeight,goal:b.dataset.goal || b.id,pos:b.dataset.pos,href:b.getAttribute('href')};
        }""")
        fg,bg=([int(i) for i in re.findall(r'\d+',r[k])] for k in ('color','background'))
        a,b=sorted([luminance(fg),luminance(bg)])
        r['ratio']=round((b+.05)/(a+.05),3)
        if state!='normal':
            assert r[state],(width,name,r)
        if phase=='after':
            assert bg==ORANGE and fg==DARK and r['weight']=='500' and r['ratio']>=4.5,(width,name,r)
            assert state!='focus' or r['outline']!='none'
        if state=='normal' and width in (390,1440) and name in ('show','contract'):
            button.screenshot(path=DEST/phase/f'{width}-{name}.png')
        data[state]=r
        button.evaluate('e=>e.blur()')
    return data


def run(folder,phase):
    (DEST/phase).mkdir(exist_ok=True,parents=True)
    records={}
    with session(folder,phase=='after') as (browser,origin):
        for w in WIDTHS:
            p=visit(browser,origin,w)
            p.locator('.__gf-cookies-notification button').click()
            assert p.evaluate('document.documentElement.scrollWidth <= innerWidth')
            assert p.locator('.m-header-logo-white').evaluate('el=>el.complete && el.naturalWidth>0')
            p.evaluate("""document.addEventListener('click',e=>{
              const a=e.target.closest('a[data-goal="cta_contract"]');
              if(a){ e.preventDefault(); window.ctaHit=a.dataset.pos; }
            },true)""")
            def record(name,selector):
                records[f'{w}-{name}']=measure(p,name,selector,phase,w)
            record('hero','[data-goal=calc_detail_open][data-pos=hero]')
            assert p.locator('#calcGo').is_visible()==(w<1140)
            if w<1140:
                record('show','#calcGo')
                p.locator('#calcGo').click()
            cta='#pResult [data-goal=cta_contract]'
            assert p.locator(cta).is_visible()
            record('contract',cta)
            p.locator(cta).click()
            assert p.evaluate('window.ctaHit')=='calc'
            record('go','#goBtn')
            p.locator('#goBtn').click()
            assert p.evaluate('window.ctaHit')=='go'
            assert not p.failures,p.failures
            p.close()
            print(phase,w,'OK',flush=True)
    return records


if __name__=='__main__':
    before=run(WORK/'review-base','before')
    after=run(ROOT/'release/public','after')
    (DEST/'buttons.json').write_text(json.dumps(dict(before=before,after=after),indent=2,ensure_ascii=False)+'\n')
    assert set(before)==set(after) and len(after)==22
    for name in before:
        for state,r in before[name].items():
            s=after[name][state]
            for k in ('size','href','pos','goal'):
                assert r.get(k)==s.get(k),(name,state,k)
            assert all(abs(a-b)<=1 for a,b in zip(r['geometry'],s['geometry'])),(name,state,r,s)
    print('OK',len(after)*3,'states, ratio',s['ratio'])
