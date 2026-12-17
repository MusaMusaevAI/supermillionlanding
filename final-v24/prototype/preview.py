"""Assemble an isolated site on top of the verified release. No writes to release/."""
from html import escape
from pathlib import Path
import re
import shutil
import sys
from string import Template

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / '_checks'))
from audit import ROOT, WORK, manifest, sha
from browser import session, visit, snapshot
from build import digest
from test_static import engine, number

PUBLIC = ROOT / 'release/public'
AMOUNTS = (2000, 3000, 5000, 10000, 15000)
LABELS = {'bContrib': 'Свои взносы', 'bCofin': 'Господдержка', 'bDed': 'Возврат НДФЛ', 'bInc': 'Расчётный доход'}


def examples(date):
    with session(PUBLIC) as (browser, origin):
        page = visit(browser, origin, date=date)
        page.locator('.__gf-cookies-notification button').click()
        assert page.locator('#age').input_value() == '35' and page.locator('#reinvest').is_checked()
        for match in ('#incomeSeg [data-k="0.5"]', '#firstSeg [data-v="0"]', '#sexSeg [data-sex="f"]',
                      '#goalSeg [data-v="1000000"]', '#modeSeg [data-mode="monthly"]'):
            assert page.locator(match).get_attribute('aria-pressed') == 'true'
        rows = {}
        for payment in AMOUNTS:
            page.locator(f'#hPresets [data-v="{payment}"]').click()
            page.evaluate('() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))))')
            fields = snapshot(page)
            model = engine(page, payment, date)
            if model:
                assert fields['termNum'] == fields['hNum']
                assert model['value'] == number(fields['bdTotal'])
                assert model['own'] == number(fields['bContrib'])
                assert model['support'] == number(fields['bCofin'])
                assert model['tax'] == number(fields['bDed'])
            else:
                assert fields['termNum'] == '40+'
            assert sum(number(fields[k]) for k in LABELS) == number(fields['bdTotal'])
            fields.update(
                monthly=page.locator('#monthlyNum').input_value(),
                term=(fields['termNum'] + '\u00a0' + fields['termUnit']) if model else 'Не достигнута за 40 лет',
                months=str(model['months']) if model else '',
                targetDate=fields['termSub'].split(': ')[-1] if model else 'конец 40-го года',
                payDate=fields['paySub'].split(', ')[-1])
            rows[payment] = {k: escape(v) for k,v in fields.items()}
        assert not page.failures, page.failures
        return rows


def row(payment, values):
    parts = ''.join(f'<div><dt>{label}</dt><dd>{values[key]}</dd></div>' for key,label in LABELS.items())
    return f"""    <tbody data-payment="{payment}">
      <tr class="compare-main">
        <th scope="row" data-label="monthly">{values['monthly']}<span aria-hidden="true"> в месяц</span></th>
        <td data-label="term"><span aria-hidden="true">До цели</span>{values['term']}</td>
        <td data-label="own"><span aria-hidden="true">Свои взносы</span>{values['bContrib']}</td>
        <td data-label="total"><span aria-hidden="true">На счёте</span>{values['bdTotal']}</td>
      </tr>
      <tr><td class="compare-more" colspan="4">
        <details>
          <summary aria-label="Состав суммы при взносе {values['monthly']}, {values['targetDate']}">Состав суммы · {values['targetDate']}</summary>
          <dl class="compare-list">{parts}</dl>
          <div class="compare-action" hidden>
            <p id="change-{payment}">Калькулятор переключится на «Знаю взнос» и заменит вашу цель на 1 млн ₽, а взнос — на {values['monthly']} в месяц. Остальные настройки сохранятся.</p>
            <button type="button" class="gf-btn gf-btn--primary" data-monthly="{payment}" aria-describedby="change-{payment}">Рассчитать для себя</button>
          </div>
        </details>
      </td></tr>
    </tbody>"""


def render():
    html = (PUBLIC / 'index.html').read_text()
    date, stamp = re.search(r'<time id="exampleMonth" datetime="([^"]*)">([^<]+)</time>',html).groups()
    rows = examples(date)
    sample = rows[5000]
    assert sample['months'], 'Review methodology before using a new baseline'
    horizon = (' Для строк, где цель не достигнута за 40 лет, приведены суммы на конец 40-го года.'
               if any(not v['months'] for v in rows.values()) else '')
    args = dict(sample, date=date, stamp=stamp, horizon=horizon,
                rows='\n'.join(row(payment, values) for payment,values in rows.items()),
                kit=digest((PUBLIC/'kit/gazfond.css').read_bytes()),
                css=digest((HERE/'compare.css').read_bytes()))
    def fill(name):
        return Template((HERE/name).read_text()).substitute(args)
    return {'comparison.html':fill('comparison.tmpl'), 'metodika/index.html':fill('method.tmpl')}


def overlay(folder):
    assert WORK.resolve().parent == ROOT and folder.resolve().is_relative_to(WORK.resolve())
    files = manifest((PUBLIC.parent/'site.sha256').read_bytes())
    for name,expected in files.items():
        data = (PUBLIC/name).read_bytes()
        assert sha(data)==expected, name
        if name != 'sitemap.xml':
            (folder/name).parent.mkdir(exist_ok=True, parents=True)
            (folder/name).write_bytes(data)
    for name in ('compare.css','compare.js','metodika/index.html'):
        (folder/name).parent.mkdir(exist_ok=True, parents=True)
        shutil.copyfile(HERE/name,folder/name)
    html = (folder/'index.html').read_text()
    def insert(marker, before):
        nonlocal html
        assert html.count(marker)==1, marker
        html = html.replace(marker, before + marker)
    html, count = re.subn(r'<meta name="metrika-id" content="\d+"',
        '<meta name="robots" content="noindex,nofollow">\n<meta name="metrika-id" content="0"', html)
    assert count==1
    insert('</head>',f'<link rel="stylesheet" href="/compare.css" integrity="{digest((HERE/"compare.css").read_bytes())}">\n')
    insert('  <section class="gf-section gf-container" id="go"', (HERE/'comparison.html').read_text())
    insert('      <div class="v21-footnotes">', '      <a class="method-link" href="/metodika/">Как работает калькулятор</a>\n')
    insert('</body>', f'<script src="/compare.js" integrity="{digest((HERE/"compare.js").read_bytes())}"></script>\n')
    (folder/'index.html').write_text(html)


if __name__ == '__main__':
    for name,content in render().items():
        if '--check' in sys.argv:
            assert (HERE/name).read_text()==content, name
        else:
            (HERE/name).write_text(content)
    if '--check' not in sys.argv:
        overlay(WORK/'preview')
    print('OK · examples and methodology', flush=True)
