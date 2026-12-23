"""Run on loopback only. No preview code is written to index.html."""
from pathlib import Path
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from urllib.parse import urlparse
import re
from build import ROOT,sri

def preview(before=False):
    folder=ROOT.parent/'v25' if before else ROOT
    s=(folder/'index.html').read_text()
    a=s.index('  var COUNTER_URL') if before else s.index('  const COUNTER_URL')
    b=s.index('\n  })();',a)
    block=s[a:b]
    block=block.replace('window.MILLION_COUNTER_URL || ""','""').replace('    if (!COUNTER_URL || !window.fetch) return;','')
    block=block[:block.index('    ["scroll", "pointerdown"')]
    s=s[:a]+block+'''
    if (!["127.0.0.1","localhost","preview.invalid"].includes(location.hostname)) return;
    window.replay = (n=21,m=7500,minutes=2) => {
      showTotal(n);
      showPop({m,t:Date.now()-minutes*60000});
    };
    window.addEventListener("keydown",event=>{
      if (event.key.toLowerCase()==="r" && !event.target.closest("input")) window.replay();
    });
    window.addEventListener("load",()=>document.fonts.ready.then(()=>window.replay()));
    doc.querySelector(".__gf-cookies-notification button")?.addEventListener("click",()=>setTimeout(()=>window.replay(),100));''' + s[b:]
    hashes=' '.join("'"+sri(x.encode())+"'" for x in re.findall(r'<script>(.*?)</script>',s,re.S))
    return re.sub(r"(?<=https://yastatic.net )'sha384-[^\"]+",hashes,s)

class Local(SimpleHTTPRequestHandler):
    def do_GET(self):
        path=urlparse(self.path).path
        if path=='/':
            self.send_response(302);self.send_header('Location','/after/');self.end_headers();return
        if not path.startswith(('/after/','/before/')):return self.send_error(404)
        before=path.startswith('/before/')
        self.directory=str(ROOT.parent/'v25' if before else ROOT)
        self.path='/'+self.path.split('/',2)[2]
        if urlparse(self.path).path!='/':return super().do_GET()
        self.send_response(200)
        self.send_header('Content-Type','text/html; charset=utf-8')
        self.send_header('Cache-Control','no-store')
        self.end_headers()
        self.wfile.write(preview(before).encode())
if __name__=='__main__':
    print('http://127.0.0.1:8626/after/ or /before/ — R to replay')
    ThreadingHTTPServer(('127.0.0.1',8626),Local).serve_forever()
