from test26 import *
with t.sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/chromium')
    for mobile in [False,True]:
        p=start(b,STAGE,mobile,zone=None,when='2026-11-30T21:01:00Z')
        consent(p)
        assert p.evaluate("document.querySelector('[data-proof]').offsetHeight===0 && !document.querySelector('.m-pop')")
        if mobile:p.click('#calcGo')
        session=p.context.new_cdp_session(p)
        session.send('Emulation.setTimezoneOverride',{'timezoneId':'Europe/Moscow'})
        before=events(p)
        p.wait_for_timeout(1550)
        session.send('Emulation.setTimezoneOverride',{'timezoneId':'Asia/Tokyo'})
        tick(p,'2026-11-30T21:01:10Z')
        assert p.evaluate('Intl.DateTimeFormat().resolvedOptions().timeZone')=='Asia/Tokyo'
        assert before==events(p)
        tick(p,'2026-10-12T11:00:00Z')
        assert p.is_hidden('#seasonText')
        assert not p.tags and not p.errors
        print('OK timezone change, stale timestamp, no proof gap',mobile,before,flush=True)
        p.close()
