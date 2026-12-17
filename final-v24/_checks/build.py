"""Refresh v24 PDF assets, module copies and integrity hashes."""
import argparse
import base64
import hashlib
import json
from pathlib import Path
import re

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
    for src in ['export-guard.js', 'reminders.js', 'reminders.css', 'plan-links.js', 'plan-goals.js', 'kit/gazfond.css']:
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


def build(check, date=None):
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
    update(PLAN / 'plan-links.js', (ROOT / 'plan-links.js').read_bytes(), check)
    for folder in (ROOT, HERO, PLAN):
        for name in ['export-guard.js', 'reminders.js', 'reminders.css']:
            update(folder / name, (ROOT / name).read_bytes(), check)
        page(folder, check)
    from example import generate
    entry = ROOT / 'index.html'
    update(entry,generate(entry.read_text(encoding='utf-8'),date).encode(),check)
    print('v24 OK: integrity hashes, pages and widget copies')


if __name__ == '__main__':
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument('--check', action='store_true', help='Verify without modifying files')
    args.add_argument('--month', help='Reference month YYYY-MM (default: current Moscow month)')
    opts = args.parse_args()
    build(opts.check, opts.month)
