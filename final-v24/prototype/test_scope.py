"""Check the evidence table against real anchors and exclude unapproved content."""
import csv
from datetime import date
import re
from urllib.parse import urlsplit
from zipfile import ZipFile

from preview import ROOT, PUBLIC, manifest, sha
from audit import SITE


def check():
    source=(PUBLIC/'index.html').read_text()
    with (ROOT/'reports/demand/hypotheses.csv').open(encoding='utf-8-sig', newline='') as stream:
        header,*rows=csv.reader(stream)
    assert 8<=len(rows)<=12 and len({row[0] for row in rows})==len(rows)
    assert all(v in ' '.join(header[5:8]) for v in ('Вордстат','Вебмастер','Search Console'))
    for row in rows:
        assert len(row)==len(header)==14 and all(s.strip() for s in row)
        assert row[2]=='Россия' and (date.fromisoformat(row[4])-date.fromisoformat(row[3])).days==27
        assert row[5:8]==['нет данных']*3 and row[-1]=='гипотеза'
        assert row[9].split('#')[0]==SITE and not urlsplit(row[9]).query
        anchor=urlsplit(row[9]).fragment
        assert not anchor or source.count(f'id="{anchor}"')==1,anchor
    assert len({r[12] for r in rows})<len(rows)
    assert len((ROOT/'reports/questions.csv').read_text().splitlines())==21
    archive=PUBLIC.parent/'final-v24-server.zip'
    assert sha(archive.read_bytes())==(PUBLIC.parent/'SHA256SUMS').read_text().split()[0]
    with ZipFile(archive) as site:
        items=manifest(site.read('site.sha256'))
        assert {k[7:] for k in site.namelist() if k.startswith('public/')}==set(items)
        assert {k for k in items if k.endswith('.html')}=={'index.html'}
        assert not any(re.search('compare[.]|prototype|metodika|hypotheses|llms',k) for k in site.namelist())
        assert site.read('public/index.html').decode()==source
        assert site.read('public/sitemap.xml').decode().count('<loc>')==1
        assert all(term not in source for term in ('/metodika/','id="comparison"','compare.js'))
    print('OK · evidence gaps labelled, links checked, first release isolated')


if __name__=='__main__':
    check()
