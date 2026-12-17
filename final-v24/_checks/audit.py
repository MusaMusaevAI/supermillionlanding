"""Compare decoded HTTP bodies and headers with the release manifest. No JS or analytics."""
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
import csv
import hashlib
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import io
import mimetypes
from pathlib import Path
import re
import subprocess
import tempfile
import threading
import zipfile

ROOT = Path(__file__).resolve().parents[1]
WORK = ROOT / '.work'
SITE = 'https://million.gazfond-pn.ru/'
REV = 'a608dc0d40991f8108dca2f58a2e6a1bc5071a55'


def sha(data):
    return hashlib.sha256(data).hexdigest()


def manifest(blob):
    items = {}
    for line in blob.decode().splitlines():
        digest, name = line.split('  ', 1)
        assert re.fullmatch('[a-f0-9]{64}', digest) and name not in items
        assert '..' not in name and re.fullmatch(r'[\w./-]+', name) and not name.startswith('/')
        items[name] = digest
    return items


def original():
    def get(path):
        return subprocess.check_output(['git', 'show', REV + ':' + path], cwd=ROOT)
    def verified(dir):
        checksum = manifest(get(dir + '/SHA256SUMS'))
        name = dir + '.zip'
        raw = get(dir + '/' + name)
        assert sha(raw) == checksum[name]
        print(name, sha(raw))
        return zipfile.ZipFile(io.BytesIO(raw))
    with verified('final-v23-server') as server, verified('final-v23') as src:
        items = manifest(server.read('site.sha256'))
        assert {k[7:] for k in server.namelist() if k.startswith('public/')} == set(items)
        for key, digest in items.items():
            body = server.read('public/' + key)
            assert sha(body) == digest and body == src.read('final-v23/'+key) == (ROOT.parent/'final-v23'/key).read_bytes(), key
        print(len(items), 'matched across source, source ZIP, server ZIP and manifest')
        return items


@contextmanager
def local(folder, csp=None):
    class Handler(SimpleHTTPRequestHandler):
        def __init__(self,*args,**kwargs):
            super().__init__(*args,directory=str(folder),**kwargs)
        def log_message(self,*args): pass
        def list_directory(self,path): return self.send_error(404)
        def end_headers(self):
            if csp and self.path.split('?')[0] in ('/','/index.html'):
                self.send_header('Content-Security-Policy', csp)
                self.send_header('X-Content-Type-Options', 'nosniff')
            super().end_headers()
    with ThreadingHTTPServer(('127.0.0.1',0),Handler) as server:
        thread = threading.Thread(target=server.serve_forever,daemon=True)
        thread.start()
        try:
            yield f'http://127.0.0.1:{server.server_port}/'
        finally:
            server.shutdown()
            thread.join()


def http_report(origin, items, dest):
    WORK.mkdir(exist_ok=True)
    names = list(dict.fromkeys(['index.html', *sorted(items), 'robots.txt', 'sitemap.xml',
                               'llms.txt', 'llms-full.txt', 'missing-v24-check.txt']))
    def fetch(name):
        suffix = '' if name=='index.html' else name
        url = origin + suffix
        with tempfile.TemporaryDirectory(dir=WORK) as tmp:
            out = Path(tmp)/'body'
            args = ['curl','--silent','--show-error','--compressed','--max-time','15','--max-redirs','4',
                    '-L','-D',str(out.with_suffix('.headers')),'-o',str(out),
                    '-w','%{http_code}\t%{url_effective}\t%{content_type}\t%{num_redirects}',url]
            if origin == SITE:
                args[1:1]=['--proto','=https']
            res = subprocess.run(args,capture_output=True,text=True)
            status,end,mime,redirs = res.stdout.split('\t')
            body = out.read_bytes() if out.exists() else b''
            exp = items.get(name,'')
            actual = '' if res.returncode else sha(body)
            headers = out.with_suffix('.headers').read_text(errors='replace').strip().split('\n\n')[-1]
            x = ' | '.join(re.findall('^x-robots-tag: *(.*)', headers,re.I|re.M)) if actual else ''
            meta = ' | '.join(re.findall(r"""<meta\b[^>]*\bname\s*=\s*["']?(?:robots|yandex|googlebot)\b[^>]*>""",body.decode(errors='replace'),re.I)) if name=='index.html' else ''
            kind = mime.split(';')[0]
            accepted = {'.js': {'text/javascript','application/javascript'}, '.xml': {'text/xml','application/xml'},
                        '.woff2':{'font/woff2','application/font-woff2'}}
            mime_ok = kind in accepted.get(Path(name).suffix, {mimetypes.guess_type(name)[0]})
            state = ('unavailable' if res.returncode else 'missing' if status in ('404','410') else
                     'blocked' if status in ('401','403','429') else 'http_error' if status!='200' else
                     'service' if not exp else 'mismatch' if exp!=actual else 'mime' if not mime_ok else
                     'redirect' if redirs!='0' else 'robots' if 'noindex' in (x+meta).lower() else 'match')
            return [('/'+suffix), state, status, end, mime, redirs, x, meta, exp, actual, res.stderr.strip()]
    with ThreadPoolExecutor(max_workers=3) as pool:
        rows = list(pool.map(fetch,names))
    with dest.open('w',encoding='utf-8',newline='') as f:
        csv.writer(f,lineterminator='\n').writerows([['path','result','http','final_url','mime','redirects','x_robots_tag','meta_robots','expected_sha256','body_sha256','transport_error'],*rows])
    print(dest.name, {k:sum(r[1]==k for r in rows) for k in sorted({r[1] for r in rows})})
    if any(row[1]!='match' for row in rows if row[8]):
        raise SystemExit('Not all expected HTTP responses could be verified. See '+str(dest))
    if origin!=SITE:
        assert all(r[1]=='missing' for r in rows if not r[8])


if __name__ == '__main__':
    import argparse
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('target', choices=['baseline','local','production'])
    target = parser.parse_args().target
    WORK.mkdir(exist_ok=True)
    if target=='baseline':
        http_report(SITE, original(), WORK/'baseline.csv')
    else:
        folder = ROOT/'release'
        items = manifest((folder/'site.sha256').read_bytes())
        if target=='local':
            with local(folder/'public') as url:
                http_report(url, items, WORK/'local.csv')
        else:
            http_report(SITE, items, WORK/'production.csv')
