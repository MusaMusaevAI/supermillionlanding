from test26 import *
with t.sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/chromium')
    for site in [COM,RU,STAGE,'https://million.gazfond-pn.com/v25/','https://million.gazfond-pn.ru/test/']:
        p=start(b,site,hash=QR)
        assert not p.tags and p.evaluate('!window.ym&&!window.dataLayer')
        assert 'k12000' not in p.url and not any('12000' in u for u in p.urls)
        consent(p)
        p.evaluate("document.dispatchEvent(new Event('pds-cookie-accepted'))")
        if site in (COM,RU):
            assert p.tags==[115110424 if site==COM else 115110419]
            assert p.evaluate('ym.a.filter(x=>x[2]==="plan_restore").length===1&&!JSON.stringify(ym.a).includes("12000")')
        else:assert not p.tags
        print('OK',site,p.tags)
        p.close()
