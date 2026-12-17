"""Exercise the unpacked distribution with its HTML response policy on loopback."""
import re
import tempfile
import zipfile
from pathlib import Path
from audit import WORK, http_report, local, manifest, sha
from browser import EXAMPLE_MONTH, MOSCOW
from datetime import datetime
from release import release, SERVER, ARCHIVE
from test_static import check


def run():
    print('Acceptance run', datetime.now(MOSCOW).isoformat(), 'static example', EXAMPLE_MONTH)
    release(True)
    with zipfile.ZipFile(SERVER/ARCHIVE) as bundle, tempfile.TemporaryDirectory(dir=WORK) as tmp:
        bundle.extractall(tmp)
        folder=Path(tmp)/'public'
        items=manifest((folder.parent/'site.sha256').read_bytes())
        assert all(sha((folder/path).read_bytes())==digest for path,digest in items.items())
        assert not any(set(path.split('/')) & {'release','prototype','reports','counter','modules','_checks','metodika'}
                       for path in items)
        assert not (set(items)&{'robots.txt','llms.txt','llms-full.txt'})
        assert (folder.parent/'robots.txt.example').read_text().splitlines()==[
            'User-agent: *','Allow: /','','Sitemap: https://million.gazfond-pn.ru/sitemap.xml']
        html=(folder/'index.html').read_text()
        assert 'unsafe-inline' not in html and 'unsafe-eval' not in html
        assert EXAMPLE_MONTH in (folder.parent/'00-README.txt').read_text()
        for src in re.findall(r'(?:src|href)="([^"]+\.(?:js|css))"',html):
            assert (folder/src).is_file()
        with local(folder) as origin:
            http_report(origin,items,WORK/'unpacked.csv')
        check(folder,EXAMPLE_MONTH,True,True)


if __name__=='__main__':
    run()
