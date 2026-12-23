"""Rebuild v21 integrity hashes and the standalone widget package from reviewed sources."""
import argparse
import base64
import hashlib
import json
from pathlib import Path
import re
import zipfile

ROOT = Path(__file__).resolve().parents[1]
WIDGETS = ROOT / 'modules'
PLAN = WIDGETS / 'plan-calc'
HERO = WIDGETS / 'hero-calc'


def digest(data):
    return 'sha384-' + base64.b64encode(hashlib.sha384(data).digest()).decode('ascii')


def update(path, data, check):
    if path.exists() and path.read_bytes() == data:
        return
    if check:
        raise SystemExit(f'Integrity mismatch: {path.relative_to(ROOT)}')
    path.write_bytes(data)


def page(folder, check):
    path = folder / 'index.html'
    html = path.read_text(encoding='utf-8')
    for src in ['export-guard.js', 'reminders.js', 'kit/gazfond.css']:
        if not (folder / src).exists():
            continue
        pattern = r'(<(?:script src|link rel="stylesheet" href)="' + re.escape(src) + r'")(?: integrity="[^"]*")?'
        sri = digest((folder / src).read_bytes())
        html, n = re.subn(pattern, rf'\1 integrity="{sri}"', html)
        if n != 1:
            raise SystemExit(f'Expected one reference to {src} in {path}')
    scripts = re.findall(r'<script>(.*?)</script>', html, re.S)
    if len(scripts) != 3:
        raise SystemExit(f'Check inline scripts in {path}')
    hashes = ' '.join("'" + digest(script.encode()) + "'" for script in scripts)
    policy = ("base-uri 'none'; object-src 'none'; form-action 'none'; script-src-attr 'none'; "
              "script-src 'self' https://mc.yandex.ru https://mc.yandex.com https://yastatic.net " + hashes)
    html = re.sub(r'^<meta http-equiv="Content-Security-Policy" [^>]+>\n', '', html, flags=re.M)
    html = html.replace('<meta charset="utf-8">', '<meta charset="utf-8">\n'
                        f'<meta http-equiv="Content-Security-Policy" content="{policy}">')
    update(path, html.encode(), check)


def package(archive, files, check):
    if not check:
        with zipfile.ZipFile(archive, 'w') as bundle:
            for name, f in files.items():
                entry = zipfile.ZipInfo(name)
                entry.external_attr = 0o100644 << 16
                bundle.writestr(entry, f.read_bytes(), compress_type=zipfile.ZIP_DEFLATED, compresslevel=9)
    with zipfile.ZipFile(archive) as bundle:
        if sorted(bundle.namelist()) != sorted(files) or any(
                bundle.read(key) != f.read_bytes() for key, f in files.items()):
            raise SystemExit(f'Package mismatch: {archive.name}')


def build(check):
    for src in sorted((ROOT / 'media/pdf').rglob('*')):
        if src.is_file():
            update(PLAN / src.relative_to(ROOT), src.read_bytes(), check)
    assets = sorted((ROOT / 'media/pdf').rglob('*'))
    assets.append(ROOT / 'kit/assets/logo/gf-logo-blue.png')
    hashes = {p.relative_to(ROOT).as_posix(): digest(p.read_bytes()) for p in assets
              if p.suffix in ('.js', '.webp', '.png', '.json')}
    hashes['img/gf-logo-blue.png'] = digest((PLAN / 'img/gf-logo-blue.png').read_bytes())
    guard = ROOT / 'export-guard.js'
    data = guard.read_text(encoding='utf-8')
    manifest = json.dumps(hashes, indent=2).replace('\n', '\n  ')
    data, n = re.subn(r'const integrity = Object.freeze\(\{.*?\}\);',
                      f'const integrity = Object.freeze({manifest});', data, flags=re.S)
    if n != 1:
        raise SystemExit('Missing integrity manifest')
    update(guard, data.encode(), check)
    for folder in (ROOT, HERO, PLAN):
        for name in ['export-guard.js', 'reminders.js']:
            update(folder / name, (ROOT / name).read_bytes(), check)
        page(folder, check)
    files = {f.relative_to(WIDGETS).as_posix(): f for f in sorted(WIDGETS.rglob('*')) if f.is_file()}
    package(ROOT / 'kalkulyatory-moduli.zip', files, check)
    print('v21 OK: integrity hashes, pages, widget copies and ZIP')


def bundle(directory):
    """Keep deployment verification data and server configuration outside the public directory."""
    directory.mkdir(parents=True, exist_ok=True)
    public = ('index.html', 'export-guard.js', 'reminders.js', 'img', 'kit', 'media')
    files = {}
    for path in sorted(ROOT.rglob('*')):
        relative = path.relative_to(ROOT)
        if relative.parts[0] in public and path.is_file():
            if path.is_symlink() or not path.resolve().is_relative_to(ROOT):
                raise SystemExit(f'Unexpected symlink: {path}')
            files[relative.as_posix()] = path
    package(directory / 'v21-site.zip', files, False)
    hashes = [f'{hashlib.sha256(path.read_bytes()).hexdigest()}  {name}\n' for name, path in files.items()]
    (directory / 'v21.sha256').write_text(''.join(hashes), encoding='utf-8')
    html = files['index.html'].read_text(encoding='utf-8')
    policy = re.search(r'<meta http-equiv="Content-Security-Policy" content="([^"]+)">', html).group(1)
    headers = [
        'add_header Content-Security-Policy "' + policy + "; frame-ancestors 'none'\" always;",
        'add_header X-Content-Type-Options nosniff always;',
        'add_header Referrer-Policy strict-origin-when-cross-origin always;',
        'add_header X-Frame-Options DENY always;',
    ]
    (directory / 'v21-headers.conf').write_text('\n'.join(headers) + '\n', encoding='utf-8')
    print(f'Created {directory} ({len(files)} public files)')


if __name__ == '__main__':
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument('--check', action='store_true', help='Verify without modifying files')
    args.add_argument('--bundle', type=Path, help='Verify and package the standalone landing page')
    options = args.parse_args()
    build(options.check or options.bundle is not None)
    if options.bundle:
        bundle(options.bundle)
