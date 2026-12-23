"""Verify analytics before dismissing the notice, and on return. All traffic intercepted."""
from test26 import COM, RU, STAGE, QR, start, consent, settle, t

with t.sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/chromium')
    for site in [COM,RU,STAGE,'https://million.gazfond-pn.com/v25/','https://million.gazfond-pn.ru/test/']:
        p=start(b,site,hash=QR)
        expected={COM:[115110424],RU:[115110419]}.get(site,[])
        assert p.tags==expected and p.is_visible('.__gf-cookies-notification')
        assert 'k12000' not in p.url and not any('12000' in u for u in p.urls)
        if expected:
            assert p.evaluate('ym.a.filter(x=>x[2]==="plan_restore").length===1&&!JSON.stringify(ym.a).includes("12000")&&!testUrl.includes("12000")')
            assert p.evaluate('ym.a.filter(x=>x[1]==="init"&&x[2].webvisor).length===1')
        else:
            assert p.evaluate('!window.ym&&!window.dataLayer')
        consent(p)
        assert p.tags==expected and not p.is_visible('.__gf-cookies-notification')
        if expected:
            assert p.evaluate('ym.a.filter(x=>x[1]==="init").length===1')
        p.reload()
        settle(p)
        assert p.tags==expected*2 and not p.is_visible('.__gf-cookies-notification')
        print('OK',site,p.tags)
        p.close()
