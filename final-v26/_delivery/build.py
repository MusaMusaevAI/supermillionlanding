"""Run from a checkout. The archive contains only files for the site root."""
import re, shutil, hashlib, zipfile
from pathlib import Path
delivery=Path(__file__).resolve().parent
out=delivery.parent
src=out.parent/'v26'
ru='https://million.gazfond-pn.ru/'
html=(src/'index.html').read_text()
prefix,=set(re.findall('releases/[a-f0-9]{20}/',html))
image=prefix+'media/og-million-v24.jpg'
html=re.sub(r'^<meta name="metrika-id" content="115110424".*?\n','',html,flags=re.M)
html=html.replace('https://million.gazfond-pn.com/final-v24/media/og-million-v24.jpg',ru+image)
html=html.replace('https://million.gazfond-pn.com/final-v24/',ru)
assert html.count('<meta name="metrika-id"')==1 and '115110419' in html and html.count(ru+image)==2
(out/'index.html').write_text(html)
(out/'robots.txt').write_text('User-agent: *\nAllow: /\nSitemap: '+ru+'sitemap.xml\n')
for name in ['sitemap.xml','clock.txt']:
    shutil.copyfile(src/name,out/name)
files=['index.html','robots.txt','sitemap.xml','clock.txt']
for path in sorted((src/prefix).rglob('*')):
    if not path.is_file(): continue
    name=path.relative_to(src).as_posix()
    dest=out/name
    dest.parent.mkdir(exist_ok=True,parents=True)
    if dest.exists(): assert path.read_bytes()==dest.read_bytes(), name
    else: shutil.copyfile(path,dest)
    files.append(name)
archive=delivery/'million-v26-ru.zip'
with zipfile.ZipFile(archive,'w') as z:
    for name in files:
        data=(out/name).read_bytes()
        assert b'million.gazfond-pn.com' not in data and b'115110424' not in data, name
        info=zipfile.ZipInfo(name)
        info.external_attr=0o100644 << 16
        z.writestr(info,data,compress_type=zipfile.ZIP_DEFLATED)
with zipfile.ZipFile(archive) as z:
    assert z.testzip() is None
    assert all(z.read(n)==(out/n).read_bytes() for n in files)
checksum=hashlib.sha256(archive.read_bytes()).hexdigest()
(delivery/'SHA256SUMS').write_text(checksum+'  '+archive.name+'\n')
print(len(files),prefix,checksum)
