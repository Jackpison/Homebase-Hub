#!/usr/bin/env python3
"""Tools in the languages (1.90.0): the first page, Organise, Settings and every tool, compared with English to find a text that stayed behind; the long words of
German, Russian and Greek on a 320 px phone; search in both languages; a tool that works and says so; Home's list of recent tools.
    python3 tests/browser/tools_languages_test.py build/site-update-X.Y.Z.zip [--browser chromium|firefox|webkit]   (port 8957)"""
import json, os, re, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'lib'))
from helpers import Site, Checks, stop_all, browser_login, wait_js, browser_name, launch, until, page_errors
from playwright.sync_api import sync_playwright

if len(sys.argv) < 2: sys.exit(__doc__)
BROWSER = browser_name(); check = Checks()
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
IDS = [t['id'] for t in json.load(open(os.path.join(ROOT, 'tools-src/src/tools.json'), encoding='utf-8'))['tools']]
PLACES = ['', 'organise', 'settings'] + ['tool/' + i for i in IDS]
TEXTS = """() => { const o = new Set(), w = document.createTreeWalker(document.getElementById('root'), NodeFilter.SHOW_TEXT); let n;
  while ((n = w.nextNode())) if (!n.parentElement.closest('script, style, svg, textarea, .md, select[aria-label*=ont]')) o.add(n.data.trim());
  document.querySelectorAll('#root [placeholder], #root [title], #root [aria-label], #root [alt]').forEach(e => ['placeholder', 'title', 'aria-label', 'alt'].forEach(a => o.add((e.getAttribute(a) || '').trim())));
  return [...o].filter(t => /[a-z]{3}/.test(t)); }"""
OUT = """() => document.documentElement.scrollWidth > innerWidth + 1 ? [document.documentElement.scrollWidth, [...document.querySelectorAll('#root *')].filter(e => e.offsetParent && e.getBoundingClientRect().right > innerWidth + 1).slice(0, 3).map(e => e.className + ' ' + e.textContent.slice(0, 30))] : null"""
# the same in English and in the other language on purpose: names, units, examples and sample data
SAME = re.compile(r"https?://|example\.com|Base64|JSON|GSTIN|^Page 1( of 9)?$|Rupees|\b(Tokyo|London|New.York|Kolkata)\b|^(Asha|Ravi|Pune|Delhi, NCR|city|amount|name|null|Excel \(\.xlsx\))$|^[0-9a-f]{40,}$|Arial|Impact|Georgia|Courier|Comic|Verdana|Times|^(Word|PDF|Wi-Fi|Markdown)")
GERMAN = {'Layout', 'Layout (21)', 'Text', 'Warm', 'Sepia', 'Position', 'Logo', 'Normal', 'Gold', 'Letter', 'US Letter (216 × 279 mm)', 'Story (1080 × 1920)', 'Optional', 'Link', 'Website', '€ Euro', 'Yard', 'Original', 'Standard', 'System', 'Code', 'International (Million)'}   # German words that are spelled the same


def lang(pg, base, code):
    s.post('settings', {'settings': {'lang': code}}); pg.goto('about:blank'); pg.goto(base + '/web/tools/')
    wait_js(pg, "!!(window.HUB && HUB.lang === '%s') && !!document.querySelector('.boxes .bx')" % code, 20000)


def each(pg, fn):
    """Every place in turn, by the address after #, so the page itself loads once."""
    out = {}
    for x in PLACES:
        pg.evaluate("x => { document.getElementById('root').querySelectorAll('h1').forEach(e => e.dataset.old = 1); location.hash = '#/' + x; }", x)
        wait_js(pg, "location.hash === %s && !!document.querySelector('#root h1:not([data-old])') && !document.querySelector('#root .tbody[aria-busy]')" % json.dumps('#/' + x), 15000) if x else wait_js(pg, "!!document.querySelector('.boxes .bx')", 15000)
        out[x] = fn()
    return out


try:
    s = Site(sys.argv[1], 8957)
    with sync_playwright() as p:
        b = launch(p, BROWSER); ctx = b.new_context(viewport={'width': 1280, 'height': 800}, locale='en-GB'); pg = ctx.new_page(); errs = []; page_errors(pg, errs)
        browser_login(pg, s.base); lang(pg, s.base, 'en'); en = each(pg, lambda: set(pg.evaluate(TEXTS)))
        check('TL1 English: every place has its texts', len(en) == len(IDS) + 3 and min(len(v) for v in en.values()) > 5, {k: len(v) for k, v in en.items() if len(v) < 6})
        for code in ('de', 'ja'):
            lang(pg, s.base, code); now = each(pg, lambda: set(pg.evaluate(TEXTS)))
            left = {k: sorted(t for t in v & en[k] if not SAME.search(t) and not (code == 'de' and t in GERMAN)) for k, v in now.items()}
            left = {k: v for k, v in left.items() if v}
            check('TL2 %s: the first page, Organise, Settings and all %d tools have no English text left' % (code, len(IDS)), not left, left)
        lang(pg, s.base, 'de'); pg.fill('#tools-q', 'einheiten'); hit = until(lambda: '#/tool/unit-converter' in pg.evaluate("[...document.querySelectorAll('#root .results a')].map(a => a.getAttribute('href'))"), 6000)
        pg.fill('#tools-q', 'unit converter'); eng = until(lambda: '#/tool/unit-converter' in pg.evaluate("[...document.querySelectorAll('#root .results a')].map(a => a.getAttribute('href'))"), 6000)
        check('TL3 the search finds a tool by its German and by its English name', bool(hit) and bool(eng), (hit, eng))
        pg.goto('about:blank'); pg.goto(s.base + '/web/tools/#/tool/json-formatter'); wait_js(pg, "!!document.querySelector('#root textarea')", 15000)
        pg.fill('#root textarea', '{"a": 1,}'); pg.click('#root button.pri'); said = until(lambda: (lambda t: t if 'Komma' in t else None)(pg.inner_text('#root')), 6000)
        check('TL4 an error of a tool is explained in German', bool(said) and 'comma' not in said, pg.inner_text('#root')[-400:])
        s.php("require 'web/home/lib.php'; $x = load_site(); $w = $x['widgets']; $w['style'] = 'glance'; foreach ($w['list'] as &$i) $i['on'] = true; unset($i); $x['widgets'] = $w; write_json(SITE_FILE, clean_site($x));")
        pg.goto(s.base + '/web/home/'); wait_js(pg, "!!document.querySelector('#wCards .wcard')", 15000)
        mine = until(lambda: (lambda t: t if 'JSON-Formatierer' in t else None)(pg.evaluate("document.body.innerText")), 8000)
        check('TL4b Recent Tools on Home names the tool in German', bool(mine) and 'JSON Formatter' not in mine, pg.evaluate("document.body.innerText")[-500:])
        pg.set_viewport_size({'width': 320, 'height': 700}); wide = {}
        for code in ('de', 'ru', 'el'):
            lang(pg, s.base, code); wide.update({(code, k): v for k, v in each(pg, lambda: pg.evaluate(OUT)).items() if v})
        check('TL5 German, Russian and Greek on a 320 px phone: no tool is wider than the screen', not wide, wide)
        nav = pg.evaluate("[...document.querySelectorAll('.tnav .ni')].filter(e => e.offsetParent && e.scrollWidth > e.clientWidth + 1).map(e => e.textContent)")
        check('TL6 the sections on a phone are whole, Settings too', not nav, nav)
        check('TL7 no errors on the page', not errs, errs[:5])
        b.close()
finally:
    stop_all()
sys.exit(check.done())
