"""Separate the GitHub Pages demo from the first approved set of server files."""
import re

EXTERNAL_LOGO = '''        <img class="m-header-logo-white" src="kit/assets/logo/gf-logo-white.svg" alt="" width="117" height="76">
        <img class="m-header-logo-blue" src="kit/assets/logo/gf-logo-blue.png" alt="" width="703" height="452">
'''
BLOCK = re.compile(r'^<!-- demo:(\w+) -->\n.*?^<!-- /demo -->\n', re.S | re.M)


def release_html(html):
    """Project the common page back to its server version without the demo-only blocks."""
    def original(match):
        return EXTERNAL_LOGO if match[1] == 'logo' else ''
    result = BLOCK.sub(original, html)
    if result.count(EXTERNAL_LOGO) != 1 or any(token in result for token in
            ('<!-- demo:', '<!-- /demo', 'id="comparison"', 'metodika/', 'prototype/compare.')):
        raise ValueError('Check the demo boundaries before packaging')
    return result


def demo_html(source, logo, comparison, css, js):
    html = release_html(source)
    def place(marker, name, content, replace=False):
        nonlocal html
        if html.count(marker) != 1:
            raise ValueError('Expected one insertion point for ' + name)
        block = f'<!-- demo:{name} -->\n{content.rstrip()}\n<!-- /demo -->\n'
        html = html.replace(marker, block if replace else block + marker)
    # The brand asset contains paths only, with a rectangular viewBox clip.
    # An inline mark does not need a separate request or an id-based clip reference.
    paths = re.findall(r'<path [^>]+/>', logo)
    if not paths or len(paths) != logo.count('<path '):
        raise ValueError('Check logo geometry')
    mark = '\n'.join(paths).replace('fill="white"', 'fill="currentColor"')
    place(EXTERNAL_LOGO, 'logo',
          '        <svg class="demo-logo" viewBox="0 0 117 76" width="117" height="76" '
          'aria-hidden="true" focusable="false" preserveAspectRatio="xMinYMid meet">\n' +
          mark + '\n        </svg>', replace=True)
    place('</head>', 'style', f'<link rel="stylesheet" href="prototype/compare.css" integrity="{css}">')
    place('  <section class="gf-section gf-container" id="go"', 'comparison', comparison)
    place('      <div class="v21-footnotes">', 'method',
          '      <a class="method-link" href="metodika/">Методика расчёта</a>')
    place('</body>', 'script', f'<script src="prototype/compare.js" integrity="{js}"></script>')
    if release_html(html) != release_html(source):
        raise ValueError('Demo changed the base page')
    return html
