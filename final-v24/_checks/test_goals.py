"""Offline checks for all 33 JS goals. No visit or event is sent to Yandex."""
import shutil

import test_exports as t

# Identifiers and permitted parameter keys from the verified RU / COM goal list.
GOALS = {
    'cta_contract': 'pos',
    'hero_calc_used': 'how',
    'calc_detail_open': 'pos',
    'calc_used': '',
    'calc_result_view': '',
    'plan_pdf': 'pos layout',
    'remind_calendar': 'pos cal',
    'call': 'pos',
    'site_link': 'pos',
    'go_block_view': '',
    'trust_block_view': '',
    'faq_open': 'q',
    'footnote_open': 'note',
    'calc_view': 'layout',
    'calc_mode_change': 'mode',
    'calc_custom_open': '',
    'calc_custom_set': '',
    'calc_amount_change': 'method',
    'calc_term_change': '',
    'calc_params_changed': '',
    'calc_personal_result': 'mode layout',
    'calc_edit_return': '',
    'calc_recalculate': 'mode layout',
    'chart_interact': '',
    'plan_pdf_start': 'pos layout',
    'plan_pdf_error': 'pos stage',
    'plan_pdf_cancel': 'pos layout',
    'plan_restore': 'medium',
    'plan_link_invalid': '',
    'remind_start': 'pos',
    'remind_cancel': 'pos',
    'remind_error': 'pos',
    'cta_view': 'pos',
}
seen = set()


def events(p, name=None):
    rows = p.evaluate('ym.a.filter(a=>a[1]==="reachGoal").map(a=>[a[0],a[2],a[3]])')
    for counter, goal, params in rows:
        assert counter == t.COUNTER and goal in GOALS, (counter, goal)
        assert sorted(params) == sorted(GOALS[goal].split()), (goal, params)
        assert all(isinstance(v, str) and '#calc/' not in v for v in params.values()), params
        seen.add(goal)
    assert not p.errors, p.errors
    return [args for _, goal, args in rows if goal == name]


def show(p, selector, ms=1250):
    p.locator(selector).first.evaluate("e=>e.scrollIntoView({block:'center',behavior:'instant'})")
    p.wait_for_timeout(ms)


def desktop(b):
    p = t.open_page(b)
    p.evaluate("""() => document.addEventListener('click', e=>{
        if(e.target.closest('a[data-goal]')) e.preventDefault();
    }, true)""")
    show(p, '#heroCta')
    for selector in ['#hPresets [data-v="10000"]', '[data-goal=calc_detail_open]',
                     '[data-goal=site_link]', '[data-goal=call]', '#heroCta']:
        p.locator(selector).first.click()
    show(p, '#modeSeg', 250)
    assert not events(p, 'calc_view')
    show(p, '#heroCta', 150)
    show(p, '#modeSeg')
    assert events(p, 'calc_view') == [{'layout': 'wide'}]
    p.locator('#modeSeg [data-mode=monthly]').click()
    p.locator('#goalSeg [data-v=custom]').click()
    for value in ('', '1000000', '1', '100000'):
        p.locator('#goalNum').fill(value)
        p.locator('#goalNum').press('Enter')
    assert events(p, 'calc_custom_open') == [{}]
    for goal in ['calc_custom_set', 'calc_mode_change', 'calc_params_changed', 'calc_personal_result']:
        assert not events(p, goal), goal
    p.locator('#goalNum').fill('1260000')
    p.locator('#goalNum').press('Enter')
    assert events(p, 'calc_custom_set') == [{}]
    show(p, '.m-stats')
    assert events(p, 'calc_personal_result') == [dict(mode='monthly', layout='wide')]
    for _ in range(2):
        p.locator('#presetSeg [data-v="3000"]').click()
    p.locator('#monthly').press('ArrowRight')
    p.locator('#monthlyNum').fill('7000')
    p.locator('#monthlyNum').press('Enter')
    assert events(p, 'calc_amount_change') == [dict(method=k) for k in ('preset', 'slider', 'own')]
    for _ in range(2):
        p.locator('#modeSeg [data-mode=term]').click()
    p.locator('#years').press('ArrowRight')
    show(p, '.m-stats')
    assert events(p, 'calc_mode_change') == [dict(mode='term')]
    assert events(p, 'calc_term_change') == [{}]
    assert events(p, 'calc_params_changed') == [{}]
    assert events(p, 'calc_recalculate')[-1] == dict(mode='term', layout='wide')
    assert len(events(p, 'calc_personal_result')) == 1
    assert len(events(p, 'calc_view')) == 1
    for _ in range(2):
        p.locator('#chart').click()
    assert events(p, 'chart_interact') == [{}]
    for pos in ('calc', 'steps', 'go'):
        show(p, f'[data-goal=cta_contract][data-pos={pos}]')
    assert sorted(x['pos'] for x in events(p, 'cta_view')) == ['calc', 'go', 'hero', 'steps']
    show(p, '#trust', 200)
    p.locator('details.gf-faq:not(#legal) summary').first.click()
    p.locator('a.note-ref:visible').first.click()
    p.wait_for_timeout(300)
    # A dismissal, followed by a successful download. The latter must not fire cancel.
    remind = p.locator('[data-remind][data-pos=go]')
    remind.click()
    p.keyboard.press('Escape')
    p.wait_for_timeout(1600)
    remind.click()
    t.download(p, '.pds-cal-ics')
    pdf = t.download(p, '[data-pdf][data-pos=calc]')
    t.check_pdf(pdf, False, '')
    p.wait_for_timeout(100)
    assert events(p, 'remind_start') == [dict(pos='go')] * 2
    assert events(p, 'remind_cancel') == [dict(pos='go')]
    assert events(p, 'remind_calendar') == [dict(pos='go', cal='ics')]
    assert events(p, 'plan_pdf_start') == events(p, 'plan_pdf') == [dict(pos='calc', layout='a4')]
    assert not events(p, 'plan_pdf_cancel') and not events(p, 'plan_pdf_error')
    assert not events(p, 'remind_error')
    with t.fitz.open(stream=pdf, filetype='pdf') as doc:
        url = doc[-1].get_links()[1]['uri']
    p.close()
    print('OK desktop, inputs, impressions, exports')
    return url


def phone(b):
    p = t.open_page(b, mobile=True)
    show(p, '#modeSeg')
    assert events(p, 'calc_view') == [dict(layout='stacked')]
    p.locator('#sexSeg [data-sex=m]').click()
    p.wait_for_timeout(1100)
    assert events(p, 'calc_params_changed') == [{}] and not events(p, 'calc_personal_result')
    for i in range(3):
        if i == 2:
            p.locator('#age').press('ArrowRight')
        p.locator('#calcGo').click()
        p.wait_for_timeout(1300)
        assert events(p, 'calc_personal_result') == [dict(mode='monthly', layout='stacked')]
        assert len(events(p, 'calc_recalculate')) == int(i == 2)
        if i < 2:
            p.locator('#calcBack').click()
    assert events(p, 'calc_edit_return') == [{}, {}]
    p.locator('#chart').tap()
    assert events(p, 'chart_interact') == [{}]
    p.evaluate("""() => {
        Object.defineProperty(navigator,'canShare',{value:()=>true});
        Object.defineProperty(navigator,'share',{value:async()=>{
            throw new DOMException('cancel', 'AbortError');
        }});
    }""")
    p.locator('[data-pdf][data-pos=go]').dblclick()
    t.expect(p.locator('[data-pdf][data-pos=go]')).not_to_have_attribute('aria-busy', 'true', timeout=30000)
    assert events(p, 'plan_pdf_start') == events(p, 'plan_pdf_cancel') == [dict(pos='go', layout='phone')]
    assert not events(p,'plan_pdf') and not events(p,'plan_pdf_error') and not p.downloads
    p.close()
    print('OK mobile, changed result, back, repeated view, native share cancellation')


def links(b, url):
    for medium in ('qr', 'link', 'unknown'):
        address = url.replace('medium=qr', 'medium=' + medium) if medium != 'unknown' else url.split('?')[0]
        p = t.open_page(b, plan_url=address, mobile=medium == 'link')
        assert events(p, 'plan_restore') == [dict(medium=medium)]
        assert '#calc/' not in p.evaluate('window.testUrl')
        assert not any(events(p, g) for g in ['calc_params_changed', 'calc_custom_open', 'calc_mode_change'])
        p.reload()
        assert not events(p, 'plan_restore') and not events(p, 'plan_link_invalid')
        p.close()
    p = t.open_page(b, plan_url=t.SITE + '#calc')
    assert not events(p, 'plan_link_invalid')
    p.goto(t.SITE + '#calc/invalid')
    p.wait_for_url(t.SITE + '#calc')
    assert events(p, 'plan_link_invalid') == [{}] and not events(p, 'plan_restore')
    p.close()
    print('OK PDF return links, reload and invalid fragment')


def errors(b):
    for file, kind in [('goal.webp', 'pdf'), ('reminders.js', 'remind')]:
        p = t.open_page(b, changed=file)
        p.locator(f'[data-{kind}][data-pos=go]').click()
        t.expect(p.locator('#toastT')).to_contain_text('проверить')
        goal = 'plan_pdf' if kind == 'pdf' else kind
        assert len(events(p, goal + '_start')) == 1
        args = dict(pos='go', stage='load') if kind == 'pdf' else dict(pos='go')
        assert events(p, goal + '_error') == [args]
        assert not events(p, goal + '_cancel') and not p.downloads
        assert not events(p, 'plan_pdf') and not events(p, 'remind_calendar')
        p.close()
    print('OK failed exports counted separately')


def scope(b):
    # The same files on another host or another path must not load a tracker.
    for site in ('https://preview.example.org/', t.SITE + 'copy/'):
        p = b.new_page()
        other = []

        def serve(route):
            url = route.request.url
            if not url.startswith(site):
                other.append(url)
                return route.abort()
            return route.fulfill(path=t.ROOT / (url[len(site):] or 'index.html'))

        p.route('**/*', serve)
        p.goto(site)
        assert not other and p.evaluate('typeof ym') == 'undefined'
        assert p.evaluate("typeof PdsPlanGoals === 'object' && !!document.querySelector('#calc')")
        p.close()
    print('OK isolated domain and path')


def run():
    with t.sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which('chromium'))
        url = desktop(browser)
        phone(browser)
        links(browser, url)
        errors(browser)
        scope(browser)
        browser.close()
    assert seen == set(GOALS), set(GOALS) - seen
    print(f'OK {t.SITE} {t.COUNTER} all {len(seen)} goals and parameter keys')


if __name__ == '__main__':
    run()
