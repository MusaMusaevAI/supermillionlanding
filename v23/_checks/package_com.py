"""Build the separate test site using the same packaging rules as the production site."""
import argparse
import sys

from build import ROOT, build, update

sys.path.append(str(ROOT.parent / 'final-v23' / '_checks'))
from release import ASSETS, ENTRY, STATIC, archive, server_package

SITE = 'https://million.gazfond-pn.com/v23/'
OUT = ROOT / '_release'


def release_test(check):
    build(True)
    public = {key: (ROOT / key).read_bytes() for key in ENTRY}
    for folder in ASSETS:
        for path in (ROOT / folder).rglob('*'):
            rel = path.relative_to(ROOT)
            if path.is_symlink() or not path.resolve().is_relative_to(ROOT):
                raise SystemExit(f'Unexpected symlink: {rel}')
            if not path.is_file() or any(p.startswith('.') for p in rel.parts):
                continue
            if path.suffix not in STATIC:
                raise SystemExit(f'Unexpected public asset: {rel}')
            public[rel.as_posix()] = path.read_bytes()
    if f'const preview = "{SITE}";'.encode() not in public['export-guard.js']:
        raise SystemExit('Unexpected return URL')
    guide = (ROOT / '_checks/deploy.md').read_bytes()
    package = server_package(public, guide, SITE, 115110424)
    archive(OUT, package, check, 'v23-com-server')
    update(OUT / 'README.md', guide, check)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--check', action='store_true')
    release_test(parser.parse_args().check)
