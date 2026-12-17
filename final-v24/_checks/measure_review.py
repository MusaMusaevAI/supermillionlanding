"""Local measurements and real browser screenshots, separate from the server kit."""
import argparse
import json
import os
from pathlib import Path
import re
import shutil
import subprocess
from tempfile import TemporaryDirectory
from zipfile import ZipFile

from audit import local, manifest, sha, ROOT, WORK
from browser import capture

REVIEW=ROOT/'review'


def lighthouse(folder):
    policy=re.search('Content-Security-Policy "([^"]+)"',(folder.parent/'nginx-headers.conf.example').read_text())[1]
    result={}
    with local(folder,policy) as origin:
        for device in ('mobile','desktop'):
            args=['lighthouse',origin,'--quiet','--output=html','--output=json',
                  f'--output-path={WORK}/lighthouse-{device}',
                  '--chrome-flags=--headless --no-sandbox --disable-dev-shm-usage --disable-background-networking',
                  '--blocked-url-patterns=https://mc.yandex.ru/*,https://mc.yandex.com/*,https://yastatic.net/*']
            if device=='desktop':
                args.append('--preset=desktop')
            subprocess.run(args,cwd=ROOT,env={**os.environ,'CHROME_PATH':shutil.which('chromium')},check=True,timeout=180)
            page=WORK/f'lighthouse-{device}.report.html'
            data=json.loads(page.with_suffix('.json').read_text())
            assert not data.get('runtimeError')
            assert all(e['url'].startswith((origin,'data:','blob:')) for e in data['audits']['network-requests']['details']['items'])
            (REVIEW/f'lighthouse-{device}.html').write_text(re.sub(r'(?m)^[ \t]+$','',page.read_text()))
            result[device]=dict(version=data['lighthouseVersion'],date=data['fetchTime'],
                scores={k:round(v['score']*100) for k,v in data['categories'].items()},
                findings=[k for k,v in data['audits'].items() if v.get('score')==0],
                warnings=data['runWarnings'])
            print(device,result[device]['scores'],flush=True)
    (REVIEW/'lighthouse.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--lighthouse',action='store_true',help='Lighthouse CLI must be available on PATH')
    args=parser.parse_args()
    archive=ROOT/'release/final-v24-server.zip'
    assert sha(archive.read_bytes())==manifest((ROOT/'release/SHA256SUMS').read_bytes())[archive.name]
    with TemporaryDirectory(dir=WORK) as tmp, ZipFile(archive) as kit:
        kit.extractall(tmp)
        folder=Path(tmp)/'public'
        if args.lighthouse:
            lighthouse(folder)
        else:
            capture(WORK/'review-base',REVIEW/'before')
            capture(folder,REVIEW/'after',True)
            for path in (REVIEW/'after').glob('*'):
                if path.name=='metrics.json' or path.stem.endswith(('-result','-nojs','-first')):
                    shutil.copyfile(path,ROOT/'reports/acceptance'/path.name)


if __name__=='__main__':
    main()
