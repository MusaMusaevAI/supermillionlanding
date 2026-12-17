"""Create the first release inside final-v24 only. Check it again in an empty directory."""
import argparse
from pathlib import Path
import re
import tempfile
import zipfile

from audit import sha, manifest, WORK, SITE
from browser import EXAMPLE_MONTH
from build import ROOT, build, update

PREVIEW = 'https://million.gazfond-pn.com/final-v24/'
SERVER = ROOT / 'release'
ARCHIVE = 'final-v24-server.zip'
ENTRY = {'index.html','export-guard.js','plan-links.js','plan-goals.js','reminders.js','reminders.css','sitemap.xml'}
ASSETS = {'img','kit','media'}
STATIC = {'.png','.jpg','.webp','.svg','.woff2','.txt','.js','.css','.json'}


def sums(files):
    return ''.join(f'{sha(data)}  {name}\n' for name,data in sorted(files.items())).encode()


def production_html(data):
    """Only social preview URLs differ between GitHub Pages and the server."""
    html = data.decode('utf-8')
    for key, path in [('property="og:url"', ''), ('property="og:image"', 'media/og-million-v24.jpg'),
                      ('name="twitter:image"', 'media/og-million-v24.jpg')]:
        tag = f'<meta {key} content="{PREVIEW}{path}">'
        if html.count(tag) != 1 or html.count(f'<meta {key} ') != 1:
            raise ValueError(f'Unexpected sharing metadata: {key}')
        html = html.replace(tag, f'<meta {key} content="{SITE}{path}">')
    return html.encode('utf-8')


def package():
    public = {key:(ROOT/key).read_bytes() for key in ENTRY}
    public['index.html'] = production_html(public['index.html'])
    for directory in ASSETS:
        for path in (ROOT/directory).rglob('*'):
            if path.is_symlink() or not path.resolve().is_relative_to(ROOT):
                raise ValueError(f'Unexpected symlink: {path}')
            if path.is_dir():
                continue
            if path.suffix not in STATIC or any(p.startswith('.') for p in path.relative_to(ROOT).parts):
                raise ValueError(f'Unexpected asset: {path}')
            public[path.relative_to(ROOT).as_posix()] = path.read_bytes()
    for name,data in public.items():
        if re.search(rb'gazfond-pn[.]com\b|million[.]gazfond-pn[.]ru/(?:v\d+|final-)',data,re.I):
            raise ValueError(f'Wrong environment in {name}')
    if b'const page = "https://million.gazfond-pn.ru/";' not in public['export-guard.js']:
        raise ValueError('Check production URL')
    html = public['index.html'].decode()
    if html.count('<meta name="metrika-id" content="115110419" data-site="https://million.gazfond-pn.ru/">')!=1:
        raise ValueError('Unexpected counter configuration')
    policy = re.search(r'<meta http-equiv="Content-Security-Policy" content="([^"]+)">',html)[1]
    headers = (
        '# Optional reference for the HTML response only. Check existing policies and inheritance.\n'
        f'add_header Content-Security-Policy "{policy}; frame-ancestors \'none\'" always;\n'
        'add_header X-Content-Type-Options nosniff always;\n'
        'add_header Referrer-Policy strict-origin-when-cross-origin always;\n'
        'add_header X-Frame-Options DENY always;\n'
    ).encode()
    guide = (ROOT/'_checks/00-README.txt').read_text(encoding='utf-8-sig')
    guide = guide.replace('{MONTH}',EXAMPLE_MONTH).replace('{COUNT}',str(len(public)))
    files = {'public/'+key:data for key,data in public.items()}
    files.update({'00-README.txt':guide.replace('\n','\r\n').encode('utf-8-sig'),
                  'nginx-headers.conf.example':headers, 'site.sha256':sums(public),
                  'robots.txt.example':(ROOT/'_checks/robots.txt.example').read_bytes()})
    return files


def release(check):
    if ROOT.name!='final-v24' or SERVER.is_symlink():
        raise ValueError('Expected final-v24/release')
    build(True)
    files=package()
    for name,data in files.items():
        path=SERVER/name
        if not path.resolve().is_relative_to(SERVER):
            raise ValueError(f'Invalid path: {name}')
        if not check:
            path.parent.mkdir(parents=True,exist_ok=True)
        update(path,data,check)
    public = SERVER/'public'
    actual={p.relative_to(SERVER).as_posix() for p in public.rglob('*') if p.is_file()}
    if actual!={k for k in files if k.startswith('public/')}:
        raise ValueError('Unexpected file in public/')
    path=SERVER/ARCHIVE
    if not check:
        with zipfile.ZipFile(path,'w') as bundle:
            for name,data in sorted(files.items()):
                entry=zipfile.ZipInfo(name,(1980,1,1,0,0,0))
                entry.create_system=3
                entry.external_attr=0o100644 << 16
                bundle.writestr(entry,data,compress_type=zipfile.ZIP_DEFLATED,compresslevel=9)
    update(SERVER/'SHA256SUMS',sums({ARCHIVE:path.read_bytes()}),check)
    update(SERVER/'README.md',(ROOT/'_checks/deploy.md').read_bytes(),check)
    expected = set(files) | {ARCHIVE, 'SHA256SUMS', 'README.md'}
    actual_files = {p.relative_to(SERVER).as_posix() for p in SERVER.rglob('*') if p.is_file()}
    if expected != actual_files or any(p.is_symlink() for p in SERVER.rglob('*')):
        raise ValueError(f'Unexpected delivery contents: {expected ^ actual_files}')
    WORK.mkdir(exist_ok=True)
    with zipfile.ZipFile(path) as bundle, tempfile.TemporaryDirectory(dir=WORK) as tmp:
        if sorted(bundle.namelist())!=sorted(files) or bundle.testzip() is not None:
            raise ValueError('Unexpected ZIP contents')
        bundle.extractall(tmp)
        for key,data in files.items():
            if (Path(tmp)/key).read_bytes()!=data:
                raise ValueError(f'Mismatch in archive: {key}')
        for name,digest in manifest((Path(tmp)/'site.sha256').read_bytes()).items():
            if sha((Path(tmp)/'public'/name).read_bytes())!=digest:
                raise ValueError(name)
    print(f'{len(actual)} public files verified, {ARCHIVE}: {sha(path.read_bytes())}')


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check',action='store_true')
    args=parser.parse_args()
    release(args.check)
