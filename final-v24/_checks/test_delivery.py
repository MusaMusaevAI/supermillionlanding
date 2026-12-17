"""Negative acceptance tests on a disposable copy. The signed-off files are read-only."""
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
from zipfile import ZipFile

from audit import ROOT, WORK, sha
from release import ARCHIVE, ENTRY, ASSETS


def main():
    WORK.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=WORK) as tmp:
        target=Path(tmp)/'final-v24'
        target.mkdir()
        for name in ENTRY:
            shutil.copyfile(ROOT/name,target/name)
        for name in ASSETS | {'_checks','modules','release'}:
            shutil.copytree(ROOT/name,target/name)
        server=target/'release'

        def verify(label,reason=''):
            result=subprocess.run([sys.executable,'-B','_checks/release.py','--check'],cwd=target,
                                  text=True,capture_output=True,timeout=90)
            if reason:
                assert result.returncode and reason in result.stderr,(label,result.stdout,result.stderr)
                print('Rejected',label,flush=True)
            else:
                assert result.returncode==0,(result.stdout,result.stderr)
                print('OK',label,flush=True)

        verify('identical copy')
        for path in ('public/index.html','public/kit/gazfond.css','00-README.txt','site.sha256','SHA256SUMS',ARCHIVE):
            original=(server/path).read_bytes()
            (server/path).write_bytes(original+b' ')
            verify(path,'Integrity mismatch')
            (server/path).write_bytes(original)
        (server/'unexpected.txt').write_bytes(b'x')
        verify('unexpected file','Unexpected delivery contents')
        (server/'unexpected.txt').rename(target/'moved.txt')
        with ZipFile(ROOT/'release'/ARCHIVE) as src, ZipFile(server/ARCHIVE,'w') as dst:
            for name in src.namelist():
                dst.writestr(name,src.read(name)+(b' ' if name=='public/index.html' else b''))
        (server/'SHA256SUMS').write_text(sha((server/ARCHIVE).read_bytes())+'  '+ARCHIVE+'\n')
        verify('altered HTML with matching ZIP checksum','Mismatch in archive: public/index.html')


if __name__=='__main__':
    main()
