from proof import preview, ROOT
from test26 import start,STAGE,consent,settle,t
from pathlib import Path
import sys
out=Path(sys.argv[1]);out.mkdir(exist_ok=True,parents=True)
with t.sync_playwright() as pw:
 b=pw.chromium.launch(executable_path='/usr/bin/chromium')
 for w in [1440,390,320,768]:
  for before in (True,False):
   if before and w not in (1440,390):continue
   folder=ROOT.parent/'v25' if before else ROOT
   p=start(b,STAGE,w<768,root=folder,width=w,html=preview(before),motion=True)
   if not before:assert not p.is_visible('.m-pop')
   consent(p)
   p.wait_for_timeout(500)
   print(w,before,p.inner_text('[data-proof]'),p.is_visible('.m-pop'),p.locator('[data-proof]').bounding_box(),flush=True)
   p.screenshot(path=out/f'{"before" if before else "after"}{w}.png')
   if before:p.close();continue
   assert p.is_visible('.m-pop'),w
   for n,noun,verb in [(1,'человек','рассчитал'),(2,'человека','рассчитали'),(5,'человек','рассчитали'),(11,'человек','рассчитали'),(21,'человек','рассчитал'),(22,'человека','рассчитали'),(25,'человек','рассчитали'),(101,'человек','рассчитал'),(111,'человек','рассчитали')]:
    p.evaluate('n=>replay(n)',n)
    assert ' '.join(p.inner_text('[data-proof]').split())==f'{n} {noun} уже {verb} свой план'
   for mins,amount,word in [(1,500,'минуту'),(2,7500,'2 минуты'),(5,10000,'5 минут'),(21,500000,'21 минуту')]:
    p.evaluate('a=>replay(21,...a)',[amount,mins])
    label=' '.join(p.inner_text('.m-pop').split())
    assert label.endswith('· '+word+' назад'),label
    assert p.is_visible('.m-pop') and p.evaluate('Array.from(document.querySelectorAll(".m-pop, .m-pop *, [data-proof]")).every(el=>el.scrollWidth<=el.clientWidth+1)'),w
   p.locator('#calc').evaluate('el=>el.scrollIntoView({behavior:"instant"})')
   settle(p)
   p.evaluate('replay()')
   assert not p.is_visible('.m-pop')
   assert not p.tags and not p.errors
   p.close()
