"""Package the final source tree and an identical, static production site. Python 3.10+."""
import argparse
import hashlib
from pathlib import Path
import re
import time
import zipfile

from build import ROOT, build, update

SERVER = ROOT.with_name('final-v23-server')
ENTRY = {'index.html', 'export-guard.js', 'plan-links.js', 'plan-goals.js', 'reminders.js', 'reminders.css'}
ASSETS = {'img', 'kit', 'media'}
EXTRA = {'modules', 'counter', '_checks'}
STATIC = {'.png', '.jpg', '.webp', '.svg', '.woff2', '.txt', '.js', '.css', '.json'}


def sums(files):
    return ''.join(f'{hashlib.sha256(data).hexdigest()}  {name}\n'
                   for name, data in sorted(files.items())).encode()


def archive(folder, files, check, name=None):
    path = folder / ((name or folder.name) + '.zip')
    if not check:
        folder.mkdir(exist_ok=True)
        stamp = time.localtime()[:6]
        with zipfile.ZipFile(path, 'w') as bundle:
            for name, data in sorted(files.items()):
                entry = zipfile.ZipInfo(name, stamp)
                entry.create_system = 3
                entry.external_attr = 0o100644 << 16
                bundle.writestr(entry, data, compress_type=zipfile.ZIP_DEFLATED, compresslevel=9)
    with zipfile.ZipFile(path) as bundle:
        if sorted(bundle.namelist()) != sorted(files):
            raise SystemExit(f'Unexpected file list in {path.name}')
        for name, data in files.items():
            if bundle.read(name) != data:
                raise SystemExit(f'Mismatch in {path.name}: {name}')
    update(folder / 'SHA256SUMS', sums({path.name: path.read_bytes()}), check)
    print(f'{path.name}: {len(files)} verified files')


def server_package(public, guide, site, counter):
    config = f'<meta name="metrika-id" content="{counter}" data-site="{site}">'
    if not ENTRY.issubset(public) or public['index.html'].count(config.encode()) != 1:
        raise SystemExit('Missing public files or unexpected counter configuration')
    html = public['index.html'].decode()
    policy = re.search(r'<meta http-equiv="Content-Security-Policy" content="([^"]+)">', html).group(1)
    headers = (
        '# Optional reference for the HTML response only. Check existing policies and inheritance.\n'
        f'add_header Content-Security-Policy "{policy}; frame-ancestors \'none\'" always;\n'
        'add_header X-Content-Type-Options nosniff always;\n'
        'add_header Referrer-Policy strict-origin-when-cross-origin always;\n'
        'add_header X-Frame-Options DENY always;\n'
    ).encode()
    package = {f'public/{key}': data for key, data in public.items()}
    package.update({'00-README.txt': guide, 'site.sha256': sums(public),
                    'nginx-headers.conf.example': headers})
    return package


def release(check):
    build(True)
    source, public = {}, {}
    for item in sorted(ROOT.rglob('*')):
        relative = item.relative_to(ROOT)
        name, first = relative.as_posix(), relative.parts[0]
        if first not in ENTRY | ASSETS | EXTRA | {'README.md'}:
            continue
        if item.is_symlink() or not item.resolve().is_relative_to(ROOT):
            raise SystemExit(f'Unexpected symlink: {name}')
        if not item.is_file() or '__pycache__' in relative.parts or any(p.startswith('.') for p in relative.parts):
            continue
        if first in ASSETS and item.suffix not in STATIC:
            raise SystemExit(f'Unexpected public asset: {name}')
        data = item.read_bytes()
        if re.search(rb'gazfond-pn[.]com\b|million[.]gazfond-pn[.]ru/(?:v\d+|final-)', data, re.I):
            raise SystemExit(f'Test domain or versioned return link in {name}')
        source[f'{ROOT.name}/{name}'] = data
        if first in ENTRY | ASSETS:
            public[name] = data
    if not ENTRY.issubset(public) or b'const page = "https://million.gazfond-pn.ru/";' not in public['export-guard.js']:
        raise SystemExit('Check the production entry points and domain')
    # Keep one plain-text guide, with Windows-friendly encoding in the IT kit.
    text = (ROOT / '_checks/00-README.txt').read_text(encoding='utf-8-sig')
    guide = text.replace('\n', '\r\n').encode('utf-8-sig')
    package = server_package(public, guide, 'https://million.gazfond-pn.ru/', 115110419)
    archive(ROOT, source, check)
    archive(SERVER, package, check)
    update(SERVER / '00-README.txt', guide, check)
    update(SERVER / 'README.md', (ROOT / '_checks/deploy.md').read_bytes(), check)
    print(f'{len(public)} public files identical to source')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true', help='Verify both archives without changing files')
    release(parser.parse_args().check)
