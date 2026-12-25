"""Run from a checkout. The archive contains only files for the site root."""
import base64, re, shutil, hashlib, zipfile
from pathlib import Path
delivery=Path(__file__).resolve().parent
out=delivery.parent
src=out.parent/'v26'
ru='https://million.gazfond-pn.ru/'
html=(src/'index.html').read_text()
title='Как накопить миллион рублей с ПДС — калькулятор ГАЗФОНД пенсионные накопления'
html,n=re.subn(r'<title>[^<]*</title>',f'<title>{title}</title>',html)
assert n==1

original,=set(re.findall('releases/[a-f0-9]{20}/',html))
assets={p.relative_to(src/original).as_posix():p.read_bytes()
        for p in sorted((src/original).rglob('*')) if p.is_file()}
old='pds_million_v23'
campaign='pds_million'
assert html.count('utm_campaign='+old)==4
html=html.replace('utm_campaign='+old,'utm_campaign='+campaign)
assert assets['export-guard.js'].count(old.encode())==1
assets['export-guard.js']=assets['export-guard.js'].replace(old.encode(),campaign.encode())
# Normalize only the two exact tag sets accepted in previously issued PDFs.
links=assets['plan-links.js'].decode()
assert links.count('const [code, query]')==1
links=links.replace('const [code, query]', 'const [code, incoming]').replace('    const plan = (!query', """    // Старые PDF принимаем только с точным набором меток. В отчёт идёт текущая кампания.
    const legacy = ["qr", "link"].find(medium => incoming === tags(medium) + "_v23");
    const query = legacy ? tags(legacy) : incoming;
    const plan = (!query""")
assert 'const query = legacy' in links
assets['plan-links.js']=links.encode()
fingerprint=hashlib.sha256()
for name,data in assets.items():
    fingerprint.update(name.encode()+bytes([0])+hashlib.sha256(data).digest())
prefix='releases/'+fingerprint.hexdigest()[:20]+'/'
html=html.replace(original,prefix)
for name in ['export-guard.js','plan-links.js']:
    sri='sha384-'+base64.b64encode(hashlib.sha384(assets[name]).digest()).decode()
    key='src="'+prefix+name+'" integrity="'
    html,n=re.subn(re.escape(key)+r'sha384-[^"]+',key+sri,html)
    assert n==1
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
for relative,data in assets.items():
    name=prefix+relative
    dest=out/name
    dest.parent.mkdir(exist_ok=True,parents=True)
    if dest.exists(): assert data==dest.read_bytes(), name
    else: dest.write_bytes(data)
    files.append(name)
archive=delivery/'million-v26-ru.zip'
with zipfile.ZipFile(archive,'w') as z:
    for name in files:
        data=(out/name).read_bytes()
        assert b'million.gazfond-pn.com' not in data and b'115110424' not in data, name
        assert old.encode() not in data, name
        info=zipfile.ZipInfo(name)
        info.external_attr=0o100644 << 16
        z.writestr(info,data,compress_type=zipfile.ZIP_DEFLATED)
with zipfile.ZipFile(archive) as z:
    assert z.testzip() is None
    assert all(z.read(n)==(out/n).read_bytes() for n in files)
checksum=hashlib.sha256(archive.read_bytes()).hexdigest()
(delivery/'SHA256SUMS').write_text(checksum+'  '+archive.name+'\n')
print(len(files),prefix,checksum)
