from proof import Local,ThreadingHTTPServer
from test26 import t
from threading import Thread

with ThreadingHTTPServer(('127.0.0.1',0),Local) as server,t.sync_playwright() as pw:
    Thread(target=server.serve_forever,daemon=True).start()
    b=pw.chromium.launch(executable_path='/usr/bin/chromium')
    base='http://127.0.0.1:'+str(server.server_port)
    p=b.new_page(viewport={'width':390,'height':844},is_mobile=True,has_touch=True)
    p.route('**/*',lambda r:r.continue_() if r.request.url.startswith(base+'/') else r.abort())
    p.goto(base+'/after/')
    p.locator('.__gf-cookies-notification button').click()
    p.wait_for_timeout(600)
    assert p.is_visible('.m-pop')
    assert p.evaluate('document.querySelector(".m-pop").getAnimations()[0].effect.getTiming().duration')==5200
    p.wait_for_timeout(4900)
    assert not p.is_visible('.m-pop')
    p.keyboard.press('r')
    assert p.is_visible('.m-pop') and p.evaluate('typeof window.ym==="undefined"&&!window.dataLayer')
    p.goto(base+'/before/')
    p.locator('.m-pop').wait_for(state='visible')
    print('OK before / after, 5200 ms, R')
    server.shutdown()
