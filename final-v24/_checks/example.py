"""Build only the initial, public example. Use the actual DOM formatter and calculation engine."""
from html import escape
import re
from browser import EXAMPLE_MONTH, FIELDS, session, visit, snapshot, month


def replace_once(pattern, replacement, text):
    result, count = re.subn(pattern, replacement, text)
    if count != 1:
        raise ValueError(f'Expected one {pattern}, found {count}')
    return result


def generate(html, date=EXAMPLE_MONTH):
    date = month(date)
    with session() as (browser, origin):
        page = visit(browser, origin, date=date)
        values = snapshot(page)
        months = 'январе феврале марте апреле мае июне июле августе сентябре октябре ноябре декабре'.split()
        stamp = f'{months[int(date[5:])-1]} {date[:4]} года'
        assert values['hNum'] == values['termNum'] and all(values.values())
        assert page.locator('#monthly').input_value()=='5000' and page.locator('#reinvest').is_checked()
        assert page.locator('#age').input_value()=='35' and not page.failures
        widths = page.locator('.m-composition i').evaluate_all('els=>els.map(e=>e.style.width)')
        assert len(widths)==4 and all(re.fullmatch(r'[\d.]+%',w) for w in widths)
    for key in FIELDS:
        html = replace_once(r'(\bid="'+key+r'">)[^<]*', lambda m:m[1]+escape(values[key]), html)
    for kind,width in zip(['you','gov','tax','fund'],widths):
        html = replace_once(r'<i class="m-c-'+kind+r'"(?: style="[^"]*")?></i>',
                            f'<i class="m-c-{kind}" style="width:{width}"></i>',html)
    for key in ('exampleMonth', 'heroExampleMonth'):
        html = replace_once(r'<time id="'+key+r'" datetime="[^"]*">[^<]*</time>',
                            f'<time id="{key}" datetime="{date}">{stamp}</time>',html)
    return html
