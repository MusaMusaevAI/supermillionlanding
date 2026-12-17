"""Package a local review without placing any test files in the release."""
import csv
import json
import re
from urllib.parse import urlparse
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

from audit import ROOT, sha, manifest

REVIEW=ROOT/'review'
ARCHIVE=REVIEW/'final-v24-preview.zip'


def main():
    report=json.loads((REVIEW/'archive-check.json').read_text())
    rows=list(csv.DictReader((REVIEW/'month-rollover.csv').open(encoding='utf-8-sig')))
    server=ROOT/'release/final-v24-server.zip'
    digest=sha(server.read_bytes())
    assert report['before']==report['after'] and report['before']['zip_sha256']==digest
    assert report['passed']==report['expected']==len(rows)==62 and not report['skipped'] and not report['failed']
    for row in rows:
        proof=json.loads((REVIEW/row['evidence']).read_text())
        assert row['verdict']==proof['verdict']=='PASS' and row['zip_sha256']==proof['zip_sha256']==digest
        assert proof['actual']==proof['expected']
    assert manifest((server.parent/'site.sha256').read_bytes())==report['after']['files']
    for name,value in report['after']['files'].items():
        assert sha((server.parent/'public'/name).read_bytes())==value
    for doc in ('REVIEW.html','TEST-REPORT.md'):
        assert digest in (REVIEW/doc).read_text()
    include=[ROOT/'README.md',ROOT/'reports/acceptance/README.md',ROOT/'reports/acceptance/local.csv',
             ROOT/'reports/acceptance/unpacked.csv',ROOT/'reports/acceptance/metrics.json']
    for folder in (REVIEW,ROOT/'release/public'):
        include.extend(p for p in folder.rglob('*') if p.is_file() and p!=ARCHIVE)
    items={p.relative_to(ROOT).as_posix():p.read_bytes() for p in include}
    base='https://github.com/MusaMusaevAI/supermillionlanding/blob/codex/final-v24-rollover/final-v24/'
    for name in ('README.md','reports/acceptance/README.md','review/TEST-REPORT.md','review/CHANGELOG.md'):
        def resolve(m):
            if urlparse(m[1]).scheme:
                return m[0]
            key=((ROOT/name).parent/m[1]).resolve().relative_to(ROOT).as_posix()
            return m[0] if key in items else ']('+base+key+')'
        items[name]=re.sub(r'\]\(([^)]+)\)',resolve,items[name].decode()).encode()
    items['00-START.txt']=('Локальный просмотр final-v24\n\n'
        'Откройте review/REVIEW.html в браузере после полной распаковки архива.\n'
        'Сценарии и суммы находятся в review/month-rollover.csv. Доказательства лежат в review/evidence/.\n'
        'Для проверки самой страницы запустите в распакованном каталоге\n'
        'python3 -m http.server 8080 --bind 127.0.0.1 --directory release/public\n'
        'Откройте http://127.0.0.1:8080/ . Ссылки на оформление ведут во внешний сервис фонда.\n'
        'Для выкладки предназначен отдельный final-v24-server.zip.\n'
        'Полный репозиторий с тестами и инструкциями доступен в ветке codex/final-v24-rollover.\n').encode('utf-8-sig')
    for doc in ('REVIEW.html','SEO-AUDIT.html'):
        for link in re.findall(r'href="([^"]+)"',(REVIEW/doc).read_text()):
            parsed=urlparse(link)
            target=(REVIEW/(parsed.path or doc)).resolve().relative_to(ROOT).as_posix()
            assert target in items,link
            if parsed.fragment:
                assert f'id="{parsed.fragment}"' in items[target].decode(),link
    with ZipFile(ARCHIVE,'w') as bundle:
        for name,data in sorted(items.items()):
            entry=ZipInfo(name)
            entry.create_system=3
            entry.external_attr=0o100644 << 16
            bundle.writestr(entry,data,compress_type=ZIP_DEFLATED,compresslevel=9)
    with ZipFile(ARCHIVE) as bundle:
        assert bundle.testzip() is None
        assert all(bundle.read(name)==data for name,data in items.items())
    print('Preview verified',len(items),'files',sha(ARCHIVE.read_bytes()))


if __name__=='__main__':
    main()
