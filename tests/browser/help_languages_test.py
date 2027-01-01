#!/usr/bin/env python3
"""The help and the page of a shared file in the languages (1.90.0): every page tour and the Home tour, a hover hint, a Quick Tip, and the share page in the
visitor's own browser language; the long words on a 320 px phone; their file is read only when the first one opens.
    python3 tests/browser/help_languages_test.py build/site-update-X.Y.Z.zip [--browser chromium|firefox|webkit]   (port 8958)"""
import json, os, re, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'lib'))
from helpers import Site, Checks, stop_all, browser_login, wait_js, browser_name, launch, until, page_errors, settle, browser_encrypt_on, browser_unlock
from playwright.sync_api import sync_playwright

if len(sys.argv) < 2: sys.exit(__doc__)
BROWSER = browser_name(); check = Checks()
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SHOTS = os.environ.get('HELP_SHOTS')   # a folder: pictures of what is checked
PAGES = ['links', 'info', 'cards', 'tasks', 'files', 'tools', 'home']
WIDE = "document.documentElement.scrollWidth > innerWidth + 1"
CUT = """s => [...document.querySelectorAll(s)].filter(e => e.offsetParent && (e.scrollWidth > e.clientWidth + 1 || e.getBoundingClientRect().right > innerWidth + 1 || e.getBoundingClientRect().left < -1)).map(e => e.textContent.slice(0, 60))"""
WORDS = """s => [...document.querySelectorAll(s + ' h3, ' + s + ' p, ' + s + ' button')].filter(e => e.offsetParent).map(e => e.textContent.trim()).filter(t => /[A-Za-z]{3}/.test(t))"""


def lines(code):
    t = open(os.path.join(ROOT, 'src/web/hub/core/assets/lang/share', code + '.js'), encoding='utf-8').read(); return json.loads(t[t.index('{'):t.rindex('}') + 1])
def shot(pg, name):
    if SHOTS: settle(pg); pg.screenshot(path=os.path.join(SHOTS, name + '.png'))
def open_page(pg, base, page, code):
    pg.goto('about:blank'); pg.goto('%s/web/%s/' % (base, page)); wait_js(pg, "!!(window.HUB && HUB.lang === '%s' && HUB.stepper) && document.readyState === 'complete'" % code, 20000)
def tour(pg, page, code):
    """Opens the tour of the page and presses through it: every step's words, and what is cut off or outside the screen."""
    box = '#hlTour' if page == 'home' else '#ix-tour'; said, cut = [], []
    pg.evaluate("h => { if (h) { document.getElementById('sTour').click(); return; } const b = document.createElement('button'); b.setAttribute('data-hub-tour', ''); document.body.append(b); b.click(); b.remove(); }", page == 'home')
    wait_js(pg, "!!document.querySelector('%s .ix-st-next')" % box, 8000); name = pg.get_attribute(box, 'aria-label')
    for n in range(4):
        wait_js(pg, "document.querySelector('%s [aria-current=step]').dataset.n === '%d'" % (box, n + 1), 5000)
        pane = until(lambda: (lambda w: w if len(w) >= 4 else None)(pg.evaluate(WORDS.replace('/[A-Za-z]{3}/.test(t)', 't'), box)), 4000) or []
        said += pane; cut += pg.evaluate(CUT, box + ' h3, ' + box + ' p, ' + box + ' button') + (['page'] if pg.evaluate(WIDE) else [])
        if n == 1: shot(pg, 'tour-%s-%s-%d' % (page, code, pg.viewport_size['width']))
        pg.click(box + ' .ix-st-next')
    wait_js(pg, "!document.querySelector('%s')" % box, 5000)
    return [name] + said, cut


try:
    s = Site(sys.argv[1], 8958)
    with sync_playwright() as p:
        b = launch(p, BROWSER); ctx = b.new_context(viewport={'width': 1280, 'height': 800}, locale='en-GB'); pg = ctx.new_page(); errs = []; page_errors(pg, errs)
        asked = []; pg.on('request', lambda q: asked.append(q.url) if '/assets/lang/help/' in q.url else None)
        browser_login(pg, s.base); en = {}
        for page in PAGES: open_page(pg, s.base, page, 'en'); en[page] = tour(pg, page, 'en')[0]
        check('H1 English: all %d tours have four steps with a title and a sentence, and fetch no language' % len(PAGES), all(len(v) >= 17 for v in en.values()) and not asked, ({k: len(v) for k, v in en.items()}, asked))
        for code in ('de', 'ja'):
            s.post('settings', {'settings': {'lang': code}}); left, cut = {}, {}; asked.clear()
            open_page(pg, s.base, 'links', code); early = list(asked)
            for page in PAGES:
                open_page(pg, s.base, page, code); said, c = tour(pg, page, code)
                same = [t for t in said if t in en[page] and t not in ('Widgets', 'Start')]
                if same: left[page] = same
                if c: cut[page] = c
            check('H2 %s: no tour has an English title, sentence or button left' % code, not left, left)
            check('H3 %s: the file of the tours is read when the first one opens, once' % code, not early and len(asked) == 1, (early, asked))
            check('H4 %s: nothing in a tour is cut off' % code, not cut, cut)
        small = {}; pg.set_viewport_size({'width': 320, 'height': 640})
        for code in ('de', 'ru', 'el', 'fi'):
            s.post('settings', {'settings': {'lang': code}})
            for page in ('home', 'links', 'tasks', 'tools'):
                open_page(pg, s.base, page, code); c = tour(pg, page, code)[1]
                if c: small[code + ' ' + page] = c
        check('H5 German, Russian, Greek and Finnish on a 320 px phone: the tours fit', not small, small)
        pg.set_viewport_size({'width': 1280, 'height': 800})

        # ---- a hover hint with what it is now, and a Quick Tip ----
        s.post('settings', {'settings': {'lang': 'de'}}); open_page(pg, s.base, 'home', 'de')
        pg.evaluate("document.getElementById('settingsSheet').showModal()"); pg.locator('#sPrivate').scroll_into_view_if_needed(); pg.hover('[data-hint-state]:has(#sPrivate)')
        hint = until(lambda: (lambda t: t if t and 'Jetzt' in t else None)(pg.evaluate("(document.getElementById('ix-ebtip') || {}).innerText || ''")), 6000)
        check('H6 a hover hint is in German, with whether it is on now', bool(hint) and 'On now' not in hint and 'Off now' not in hint and 'When on' not in hint, pg.evaluate("(document.getElementById('ix-ebtip') || {}).innerText || ''")); shot(pg, 'hint-de')
        tips = b.new_context(viewport={'width': 390, 'height': 800}, locale='de-DE', storage_state=ctx.storage_state()); tips.add_init_script("Object.defineProperty(navigator, 'webdriver', { get: () => false })"); tp = tips.new_page(); page_errors(tp, errs)   # a robot gets no tips
        open_page(tp, s.base, 'links', 'de'); wait_js(tp, "!!document.getElementById('ix-ftip')", 15000); tip = tp.inner_text('#ix-ftip')
        check('H7 a Quick Tip is in German and fits a phone', 'Verstanden' in tip and not re.search(r'Quick Tip|Got It|Skip Tips|Press ', tip) and not tp.evaluate(CUT, '#ix-ftip, #ix-ftip *'), (tip, tp.evaluate(CUT, '#ix-ftip, #ix-ftip *'))); shot(tp, 'tip-de'); tips.close()

        # ---- the page of a shared file: the language of the visitor's browser, whatever the site is in ----
        s.post('settings', {'settings': {'lang': 'en'}}); why = browser_encrypt_on(pg, s.base, 'a long enough phrase'); check('H7b encryption is on, so a file can be stored', not why, why)
        open_page(pg, s.base, 'files', 'en')
        pg.set_input_files('#pick', {'name': 'plan.txt', 'mimeType': 'text/plain', 'buffer': b'Hello from the sender'}); browser_unlock(pg, 'a long enough phrase', keep=True); more = pg.locator('#list .row', has=pg.locator('.nm[title="plan.txt"]')).locator('.more')
        more.wait_for(timeout=15000); until(lambda: pg.evaluate("!document.querySelector('.uph .ubtn') || (document.querySelector('.uph .ubtn').click(), true)"), 3000)
        more.click(); pg.locator('.pm button', has_text='Share Link').first.click(); pg.wait_for_selector('#dform button:has-text("Make a New Link")')
        pg.fill('#dpw', 'open sesame'); pg.select_option('#dlim', '5'); pg.click('#dform button:has-text("Make a New Link")'); pg.wait_for_selector('#dform .lk'); link = pg.locator('#dform .linkbox input').first.input_value()

        def visit(locale, width=390):
            v = b.new_context(viewport={'width': width, 'height': 760}, locale=locale, color_scheme='dark' if width == 390 else 'light'); q = v.new_page(); page_errors(q, errs); q.goto(link); q.wait_for_selector('#pwf:not([hidden])', timeout=20000); return v, q
        got = {}
        for loc, code in (('de-DE', 'de'), ('pt-PT', 'pt-BR'), ('zh-TW', 'zh-Hant'), ('zh-CN', 'zh-Hans'), ('nn-NO', 'nb'), ('sw-KE', None), ('en-US', None)):
            v, q = visit(loc); L = lines(code) if code else {}
            got[loc] = (q.inner_text('#name') == L.get('This File Has a Password', 'This File Has a Password'), q.inner_text('#pwf button') == L.get('Open File', 'Open File'), q.inner_text('.foot') == L.get(q.inner_text('.foot'), q.inner_text('.foot')) and (not code or 'This file was' not in q.inner_text('.foot')), q.evaluate('document.documentElement.lang') == (code or 'en')); v.close()
        check('H8 a shared file opens in the language of the visitor\'s browser; an unknown language gets English', all(all(x) for x in got.values()), got)
        L = lines('de'); v, q = visit('de-DE', 320); shot(q, 'share-pw-de'); wide = [q.evaluate(WIDE)]
        q.fill('#pw', 'wrong'); q.click('#pwf button'); bad = until(lambda: q.inner_text('#err') == L['That password is not right.'], 20000)
        q.fill('#pw', 'open sesame'); q.click('#pwf button'); wait_js(q, "document.getElementById('name').textContent === 'plan.txt'", 30000); info = q.inner_text('#info'); wide.append(q.evaluate(WIDE)); shot(q, 'share-de')
        check('H9 the wrong password, the downloads left, the end date and the button are in German, also on a 320 px phone', bool(bad) and L['Downloads left: {n}'].replace('{n}', '5') in info and not re.search(r'left:|ends', info) and q.inner_text('#dl').startswith(L['Download']) and not any(wide) and not q.is_visible('#pwf'), (q.inner_text('#err'), info, q.inner_text('#dl'), wide))
        q.goto('about:blank'); q.goto(link.split('t=')[0] + 't=' + 'A' * 32 + '#x'); ended = until(lambda: q.inner_text('#name') == L['This link does not work'], 15000)
        check('H10 a link that does not work says so in German, and shows no password box', bool(ended) and q.inner_text('#err') in L.values() and not q.is_visible('#pwf'), (q.inner_text('#name'), q.inner_text('#err'))); shot(q, 'share-bad-de'); v.close()
        check('H11 no errors on the pages', not errs, errs[:5])
        b.close()
finally:
    stop_all()
sys.exit(check.done())
