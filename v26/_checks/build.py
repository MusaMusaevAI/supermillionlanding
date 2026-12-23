"""Run before uploading. Never overwrite a published asset tree."""
from pathlib import Path
import base64, hashlib, re, shutil, subprocess
ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / '_src'

def sri(data):
    return 'sha384-' + base64.b64encode(hashlib.sha384(data).digest()).decode()

def build(root=ROOT):
    src = root / '_src'
    guard = src / 'export-guard.js'
    def entry(m):
        name = m[1]
        path = src / ('kit/assets/logo/gf-logo-blue.png' if name == 'img/gf-logo-blue.png' else name)
        return f'"{name}": "{sri(path.read_bytes())}"'
    guard.write_text(re.sub(r'"([^"]+)": "sha384-[^"]+"',entry,guard.read_text()))
    page = src / 'index.html'
    html = page.read_text()
    def integrity(m):
        return m[1] + sri((src/m[2]).read_bytes()) + '"'
    html,n = re.subn(r'((?:href|src)="([^"]+)" integrity=")sha384-[^"]+"',integrity,html)
    assert n == 6
    scripts = re.findall(r'<script>(.*?)</script>',html,re.S)
    assert len(scripts) == 4
    hashes = ' '.join("'"+sri(s.encode())+"'" for s in scripts)
    html,n = re.subn(r"(?<=https://yastatic.net )'sha384-[^\"]+",hashes,html)
    assert n == 1
    page.write_text(html)
    for mode in ('--write','--check'):
        subprocess.run(['node',src/'kit/sync.mjs',mode],check=True)
    items = {p.relative_to(src):p for p in sorted(src.rglob('*')) if p.is_file()
             and p != page and p.suffix not in ('.md','.mjs')}
    fingerprint = hashlib.sha256()
    for name,path in items.items():
        fingerprint.update(str(name).encode()+b'\0'+hashlib.sha256(path.read_bytes()).digest())
    prefix = 'releases/'+fingerprint.hexdigest()[:20]+'/'
    for name,path in items.items():
        dest = root / prefix / name
        if dest.exists():
            if dest.read_bytes()!=path.read_bytes(): raise ValueError(dest)
        else:
            dest.parent.mkdir(parents=True,exist_ok=True)
            shutil.copyfile(path,dest)
    def version(m):
        assert Path(m[2]) in items,m[2]
        return m[1]+prefix+m[2]+'"'
    result = re.sub(r'((?:href|src)=")((?:kit/|img/|media/)[^"]+|[\w-]+\.(?:js|css))"',version,html)
    (root/'index.html').write_text(result)
    print(prefix)
    return prefix
if __name__=='__main__': build()
