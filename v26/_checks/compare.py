"""Create a private offline contact sheet from screenshots of the real page."""
from pathlib import Path
from base64 import b64encode
import sys
out=Path(sys.argv[1])
html="""<!doctype html><html lang="ru"><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><title>Миллион · Локальная проверка v26</title>
<style>body{font:16px/1.45 system-ui;color:#1c2037;margin:auto;padding:20px;background:#f4f5ff;max-width:1480px}h1{font-size:clamp(24px,3vw,36px);margin:0}strong{color:#0051ff}section{display:grid;grid-template-columns:1fr 1fr;gap:16px;margin:auto}figure{margin:0}figcaption{font-weight:600;margin:10px 0}img{width:100%;border-radius:14px}section:first-of-type{max-width:808px}@media(max-width:630px){section{display:block}}</style>
<h1>Миллион · Два элемента в hero</h1><p>Вымышленные данные для локальной проверки. <strong>На сайте оба элемента скрыты.</strong> Сравните строку под лицензией и подпись во всплывающем уведомлении.</p>"""
for w,name in [(390,'Телефон'),(1440,'Компьютер')]:
    html+=f'<h2>{name} · {w} px</h2><section>'
    for tag,title in [('before','До · v25'),('after','После · v26')]:
        image=b64encode((out/f'{tag}{w}.png').read_bytes()).decode()
        html+=f'<figure><figcaption>{title}</figcaption><img alt="{title}" src="data:image/png;base64,{image}"></figure>'
    html+='</section>'
(out/'review.html').write_text(html+'</html>')
