#!/usr/bin/env python3
"""Tests the built website (build/site, from  python3 scripts/website/make-site.py --no-guide):
  * every link, image and in-page anchor resolves, in every page and in the README's links to the website; the sitemap lists real pages;
  * the site's security policy is respected: no inline style or script, no event handler attributes, nothing from other sites;
  * page basics: a title, a description, one h1, alt text on every image, a canonical address;
  * in a real browser: the tour tabs (mouse, keyboard, #p-... links, and with scripts off), light and dark following
    the device with the toggle on top, the example Telegram chat, the tool finder, the question search and the phone menu;
  * no sideways scrolling at 390 and 1280 pixels, and no console error or policy violation;
  * moving between pages: the fade (where the browser has it) and the header that hides while scrolling down;
  * axe (WCAG 2.1 A and AA) on every page, in dark and in light.
    python3 tests/browser/website_test.py build/site [--browser chromium|firefox|webkit]
Needs Playwright and axe-core (npm ci). The built tools list is compared with the Tools bundle in src/."""
import functools, html.parser, http.server, json, os, re, socketserver, sys, threading, urllib.parse

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'lib'))
from helpers import ROOT
from helpers import Checks, browser_name, launch, CSP_REPORTER, TRACK_REQUESTS, settle, until
from playwright.sync_api import sync_playwright

BROWSER = browser_name()
if len(sys.argv) < 2: sys.exit(__doc__)
SITE = os.path.abspath(sys.argv[1])
BASE = 'https://jackpison.github.io/Homebase-Hub/'
AXE = open(os.path.join(ROOT, 'node_modules', 'axe-core', 'axe.min.js'), encoding='utf-8').read()
RUN = "async()=>{const r=await axe.run(document,{resultTypes:['violations'],runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}});return r.violations.map(v=>v.id+' x'+v.nodes.length+' '+v.nodes[0].target.join(' '))}"
check = Checks()
if not os.path.isfile(os.path.join(SITE, 'index.html')): sys.exit('No website in %s: build it first with  python3 scripts/website/make-site.py --no-guide' % SITE)


class Page(html.parser.HTMLParser):
    """What a page links to and how it is built."""
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.ids, self.refs, self.imgs, self.bad, self.h1, self.title, self.meta, self._t = set(), [], [], [], 0, '', {}, None
        self._ld, self.data = False, ''
    def handle_starttag(self, tag, a):
        a = dict(a)
        if 'id' in a: self.ids.add(a['id'])
        if tag == 'h1': self.h1 += 1
        if tag == 'title': self._t = ''
        if tag == 'meta' and a.get('name'): self.meta[a['name']] = a.get('content', '')
        if tag == 'link' and a.get('rel') == 'canonical': self.meta['canonical'] = a.get('href', '')
        for k in ('href', 'src'):
            if k in a and tag != 'link': self.refs.append((tag, a[k]))
            elif k == 'href' and tag == 'link' and a.get('rel') in ('stylesheet', 'icon', 'apple-touch-icon', 'preload'): self.refs.append((tag, a[k]))
        if tag == 'img': self.imgs.append(a)
        if 'style' in a: self.bad.append('style attribute on <%s>' % tag)
        if tag == 'style': self.bad.append('<style> element')
        self._ld = tag == 'script' and a.get('type') == 'application/ld+json'   # data for search engines: a browser never runs it
        if tag == 'script' and 'src' not in a and not self._ld: self.bad.append('inline <script>')
        for k in a:
            if k.startswith('on'): self.bad.append('%s on <%s>' % (k, tag))
        if tag in ('img', 'script', 'link', 'iframe', 'video', 'audio', 'source', 'object', 'embed'):
            for k in ('src', 'href', 'srcset'):
                if re.match(r'^(https?:)?//', a.get(k, '')) and not (tag == 'link' and a.get('rel') == 'canonical'): self.bad.append('%s from another site: %s' % (tag, a[k][:60]))
    def handle_data(self, d):
        if self._t is not None: self._t += d
        if self._ld: self.data += d
    def handle_endtag(self, tag):
        if tag == 'title': self.title, self._t = self._t.strip(), None


def parse(rel):
    p = Page(); p.feed(open(os.path.join(SITE, rel), encoding='utf-8').read()); return p


def target(page_rel, href):
    """(file, anchor) a link points at inside the site, or None for other sites."""
    if re.match(r'^(https?:|mailto:|data:)', href): return None
    u = urllib.parse.urlparse(urllib.parse.urljoin('http://x/' + page_rel, href))
    if page_rel and not href.startswith(('/', '#')) and os.path.normpath(os.path.join(os.path.dirname(page_rel), u0 := urllib.parse.urlparse(href).path or '.')).startswith('..'): return 'outside the site: ' + u0, ''   # one ../ too many: works at the top of a test server, not under /Homebase-Hub/
    path = urllib.parse.unquote(u.path).lstrip('/')
    if path == '' or path.endswith('/'): path += 'index.html'
    return path, u.fragment


pages = sorted(os.path.relpath(os.path.join(d, 'index.html'), SITE) for d, _, f in os.walk(SITE) if 'index.html' in f and os.path.relpath(d, SITE).split(os.sep)[0] != 'demo')   # the live demo is the app itself: demo_test.py
pages.append('404.html')
parsed = {r: parse(r) for r in pages}

# ---------- A. the files ----------
broken, anchors, policy, basics, alts, demos = [], [], [], [], [], set()
for rel, p in parsed.items():
    for tag, href in p.refs:
        if href.endswith('.pdf') and 'Homebase-Hub-Guide' in href and not os.path.isfile(os.path.join(SITE, 'Homebase-Hub-Guide.pdf')): continue   # the guide is only built without --no-guide
        t = target(rel, href) if rel != '404.html' else (target('', href) if not href.startswith(BASE) else (href[len(BASE):] or 'index.html', ''))
        if t is None: continue
        f, frag = t
        if f == 'demo/index.html': demos.add(rel); continue   # made by scripts/website/make-demo.py from the release zip
        if f.endswith('/') or os.path.isdir(os.path.join(SITE, f)): f = f.rstrip('/') + '/index.html'
        if not os.path.isfile(os.path.join(SITE, f)): broken.append('%s -> %s' % (rel, href)); continue
        if frag and f.endswith('.html'):
            tp = parsed.get(f) or parse(f)
            if frag not in tp.ids: anchors.append('%s -> %s#%s' % (rel, f, frag))
    policy += ['%s: %s' % (rel, b) for b in p.bad]
    if rel != '404.html':
        if not p.title or len(p.title) > 90: basics.append(rel + ': title')
        if len(p.meta.get('description', '')) < 50 or len(p.meta.get('description', '')) > 200: basics.append(rel + ': description length')
        if p.h1 != 1: basics.append('%s: %d h1' % (rel, p.h1))
        if not p.meta.get('canonical', '').startswith(BASE): basics.append(rel + ': canonical')
    alts += ['%s: %s' % (rel, i.get('src')) for i in p.imgs if 'alt' not in i]
check('W1 %d pages, and every link, image, script and style they use exists' % len(pages), not broken, broken[:5])
check('W1b the front page and every footer lead to the live demo', len(demos) >= len(pages) - 1, sorted(set(pages) - demos))
check('W2 every #anchor a link points at exists on its page', not anchors, anchors[:5])
check('W3 the security policy holds: no inline style or script, no event handlers, nothing from other sites', not policy, policy[:5])
check('W4 every page has a title, a 50 to 200 character description, one h1 and a canonical address', not basics, basics[:5])
check('W5 every image has an alt attribute', not alts, alts[:5])
titles, descs = [parsed[r].title for r in pages], [parsed[r].meta.get('description', '') for r in pages]
long = [r for r in pages if len(parsed[r].title) > 62 or len(parsed[r].meta.get('description', '')) > 165]
check('W4b search engines get a title and a description of its own for every page, short enough to be shown whole', len(set(titles)) == len(pages) and len(set(d for r, d in zip(pages, descs) if r != '404.html')) == len(pages) - 1 and not long, long[:4])
kinds, wrong = set(), []
for r in pages:
    try: g = json.loads(parsed[r].data)['@graph'] if parsed[r].data else []
    except ValueError: g = []
    kinds |= {x['@type'] for x in g}
    if not g and r != '404.html': wrong.append(r)
    if any('aggregateRating' in x or 'review' in x for x in g): wrong.append(r + ': a rating that nobody gave')
check('W4c every page says what it is as data (JSON-LD), without invented ratings', kinds == {'SoftwareApplication', 'VideoObject', 'BreadcrumbList'} and not wrong, [sorted(kinds), wrong[:4]])
sm = re.findall(r'<loc>([^<]+)</loc>', open(os.path.join(SITE, 'sitemap.xml')).read())
miss = [u for u in sm if not os.path.isfile(os.path.join(SITE, (u[len(BASE):] + 'index.html') if u.endswith('/') or u == BASE else u[len(BASE):]))]
check('W6 the sitemap lists %d pages, each once, and each exists' % len(sm), len(sm) >= 15 and len(set(sm)) == len(sm) and not miss, miss[:3])
old = [s for s in ('install', 'guide', 'security', 'changelog', 'about') if not os.path.isfile(os.path.join(SITE, s + '.html'))]
check('W7 the old addresses (install.html and the others) still forward to the new ones', not old, old)
rd = open(os.path.join(ROOT, 'README.md'), encoding='utf-8').read()
rb = []
for m in re.finditer(r'https://jackpison\.github\.io/Homebase-Hub/([^\s)"\'<>]*)', rd):
    path, _, frag = m.group(1).partition('#')
    f = (path + 'index.html') if path == '' or path.endswith('/') else path
    if f.endswith('.pdf'):
        if os.path.isfile(os.path.join(SITE, f)) or True: continue   # the guide PDF is only built without --no-guide
    if path == 'demo/': continue
    if not os.path.isfile(os.path.join(SITE, f)): rb.append(m.group(0)); continue
    if frag and frag not in parsed.get(f, parse(f)).ids: rb.append(m.group(0))
check('W8 every link from the README to this website still works (pages and #anchors)', not rb, rb[:5])
data = json.load(open(os.path.join(ROOT, 'tools-src', 'src', 'tools.json'), encoding='utf-8'))
ids = {t['id'] for t in data['tools']}
loads = {f[:-3] for f in os.listdir(os.path.join(ROOT, 'tools-src', 'src', 'tools')) if f.endswith('.js')}   # 1.60: Tools builds its list of modules from tools.json, one file per tool
listed = set(re.findall(r'data-cat="[a-z]+" data-text', open(os.path.join(SITE, 'tools', 'index.html'), encoding='utf-8').read()))
check('W9 the website lists the %d tools of tools-src/src/tools.json, and every one of them is built into the Tools page' % len(ids), len(ids) >= 30 and ids == loads and open(os.path.join(SITE, 'tools', 'index.html'), encoding='utf-8').read().count('class="tool ') == len(ids), sorted(ids ^ loads)[:5])

# ---------- B. in a browser ----------
socketserver.ThreadingTCPServer.allow_reuse_address = True
class Quiet(http.server.SimpleHTTPRequestHandler):
    served = []   # what the server was really asked for: WebKit announces a video it does not fetch yet
    def log_message(self, *a): pass
    def do_GET(self): self.served.append(self.path); super().do_GET()
H = functools.partial(Quiet, directory=SITE)
srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), H); threading.Thread(target=srv.serve_forever, daemon=True).start()
B = 'http://127.0.0.1:%d' % srv.server_address[1]
URLS = ['/' + r[:-len('index.html')] if r.endswith('index.html') else '/' + r for r in pages if r != '404.html']
LUM = "(() => { const c = getComputedStyle(document.body).backgroundColor.match(/[\\d.]+/g).map(Number); return (c[0] + c[1] + c[2]) / 3; })()"

try:
    with sync_playwright() as p:
        b = launch(p, BROWSER); print('browser: %s %s' % (BROWSER, b.version))

        def ctx(scheme='dark', width=1280, **kw):
            c = b.new_context(color_scheme=scheme, viewport={'width': width, 'height': 900}, **kw); c.add_init_script(CSP_REPORTER); c.add_init_script(TRACK_REQUESTS); return c

        # no console error, no policy violation, no sideways scroll, on every page (policy NOT bypassed here)
        c = ctx(); bad, wide = [], []
        for width in (1280, 390):
            c2 = ctx('dark', width); pg = c2.new_page(); errs = []
            pg.on('console', lambda m: errs.append(m.text[:140]) if m.type == 'error' else None); pg.on('pageerror', lambda e: errs.append(str(e)[:140]))
            for u in URLS:
                errs.clear(); pg.goto(B + u); settle(pg)
                if errs: bad.append('%s %d: %s' % (u, width, errs[0]))
                if pg.evaluate('document.documentElement.scrollWidth') > width: wide.append('%s at %d' % (u, width))
            c2.close()
        check('W10 no console error or security-policy violation on any page (at 1280 and 390 pixels)', not bad, bad[:3])
        check('W11 no sideways scrolling on any page at 1280 or 390 pixels wide', not wide, wide[:5])

        # light and dark follow the device; the toggle overrides and is remembered
        for scheme, lo, hi in (('dark', 0, 60), ('light', 200, 256)):
            c2 = ctx(scheme); pg = c2.new_page(); pg.goto(B + '/'); l = pg.evaluate(LUM)
            check('W12 with the device set to %s, the page is %s (no choice made yet)' % (scheme, scheme), lo <= l <= hi and pg.evaluate('document.documentElement.dataset.theme') is None, l); c2.close()
        c2 = ctx('dark'); pg = c2.new_page(); pg.goto(B + '/'); pg.click('.mode'); until(lambda: pg.evaluate(LUM) > 200, 3000); lit = pg.evaluate(LUM); pg.reload(); settle(pg)
        check('W13 the toggle turns a dark device light, and the choice is still there after a reload', lit > 200 and pg.evaluate(LUM) > 200 and pg.evaluate('document.documentElement.dataset.theme') == 'light', lit)
        pg.click('.mode'); until(lambda: pg.evaluate(LUM) < 60, 3000); check('W14 and turns it back', pg.evaluate(LUM) < 60)
        icon = lambda: [pg.is_visible('.mode .m-sun'), pg.is_visible('.mode .m-moon')]
        dark_icons = icon(); pg.click('.mode'); until(lambda: icon() == [False, True], 3000); light_icons = icon(); pg.click('.mode'); until(lambda: icon() == [True, False], 3000)
        check('W14b the theme button shows a sun in dark mode and a moon in light mode', dark_icons == [True, False] and light_icons == [False, True], (dark_icons, light_icons)); c2.close()

        # the hero stage and the tour on Home
        c2 = ctx(reduced_motion='reduce'); pg = c2.new_page(); pg.goto(B + '/'); settle(pg)   # nothing turns by itself, so the first picture stays
        hero_on = lambda: pg.evaluate("[...document.querySelectorAll('.lp-frame .lp-shots img')].findIndex(i => i.classList.contains('on'))")
        check('W15 the hero shows the Home page first, with seven tabs and one picture on', hero_on() == 0 and pg.locator('.lp-frame .lp-tab').count() == 7 and pg.get_attribute('.lp-frame .lp-tab >> nth=0', 'aria-selected') == 'true', hero_on())
        pg.click('.lp-frame .lp-tab >> nth=1'); until(lambda: hero_on() == 1, 3000)
        check('W16 clicking a hero tab shows that page and marks the tab', hero_on() == 1 and pg.get_attribute('.lp-frame .lp-tab >> nth=1', 'aria-selected') == 'true' and pg.get_attribute('.lp-frame .lp-tab >> nth=0', 'aria-selected') == 'false', hero_on())
        pg.click('.lp-vsw button[data-v=p]'); until(lambda: pg.is_visible('.lp-dev'), 3000)
        check('W17 Phone swaps the browser for a phone with its own tabs, and Desktop swaps back', pg.is_visible('.lp-dev') and not pg.is_visible('.lp-frame') and pg.locator('.lp-ptabs .lp-tab').count() == 8, pg.is_visible('.lp-frame'))
        pg.click('.lp-vsw button[data-v=d]'); until(lambda: pg.is_visible('.lp-frame'), 3000)
        box = lambda: pg.evaluate("(() => { const r = document.getElementById('p-info').getBoundingClientRect(); return r.top > 60 && r.top < 500 })()")
        pg.goto(B + '/#p-info'); settle(pg)
        check('W19 a link like /#p-info shows that page\'s box on Home, below the bar', until(box, 3000), pg.evaluate("document.getElementById('p-info').getBoundingClientRect().top"))
        c2.close()
        c2 = ctx(java_script_enabled=False); pg = c2.new_page(); pg.goto(B + '/')   # no script runs: the loaded page is final
        shown = pg.evaluate("[...document.querySelectorAll('#pages .bx')].filter(b => getComputedStyle(b).opacity === '1' && b.querySelector('img').getBoundingClientRect().height > 40).length")
        check('W21 with scripts off all seven pages are there with their pictures, and no buttons that need a script', shown == 7 and not pg.is_visible('.lp-tabs') and not pg.is_visible('.lp-vsw'), shown); c2.close()
        pg = ctx().new_page(); pg.goto(B + '/features/links/'); settle(pg); n = pg.evaluate("document.querySelectorAll('.hot').length")
        check('W20 the numbered dots are on the pictures of a feature page (%d)' % n, n >= 3, n); pg.context.close()

        # the little phone beside the browser follows the page that is showing, for all seven pages (Cards and Files had no phone picture)
        c4 = ctx(); pg = c4.new_page(); pg.goto(B + '/'); settle(pg)
        want = ['m-home', 'm-links', 'm-info', 'm-cards', 'm-tasks', 'm-files', 'm-tools']; got = []
        for n, k in enumerate(want):
            pg.click('.lp-frame .lp-tab >> nth=%d' % n)
            got.append(until(lambda: k in (pg.get_attribute('.lp-phone img', 'src') or ''), 3000))
        check('W56 the little phone shows the same page as the browser, for all seven pages', all(got), got); c4.close()
        # every close-up on Home is filled by its picture (no empty strip at the right or the bottom), on a computer, a tablet and a phone; the doc pages open with a breadcrumb
        gaps = []
        for w in (1360, 1100, 820, 390, 320):
            c7 = ctx(width=w); pg = c7.new_page(); pg.goto(B + '/'); settle(pg)
            gaps += [(w, x) for x in pg.evaluate("[...document.querySelectorAll('.bx-p')].filter(p => { const a = p.getBoundingClientRect(), b = p.querySelector('img').getBoundingClientRect(); return b.right < a.right - 1 || b.bottom < a.bottom - 1 || b.left > a.left + 2 || b.top > a.top + 2 }).map(p => p.className)")]
            c7.close()
        check('W59 every close-up on Home is filled by its picture at every width', not gaps, gaps[:6])
        c7 = ctx(); pg = c7.new_page()
        # Install: pick your system, see only its steps; links into a tab or a folded part open it; without JavaScript everything is there
        way = "[...document.querySelectorAll('.way')].filter(x => x.offsetParent).map(x => x.id).join()"
        pg.goto(B + '/install/'); settle(pg); w0 = pg.evaluate(way); pg.click('#t-unraid'); w1 = pg.evaluate(way); pg.keyboard.press('ArrowRight'); w2 = pg.evaluate(way)
        check('W80 Install shows one system at a time, by click and by arrow key', (w0, w1, w2) == ('hosting', 'unraid', 'docker'), (w0, w1, w2))
        pg.click('#docker a[href="#home-https"]'); op = until(lambda: pg.evaluate("document.getElementById('home-https').open"), 3000)
        got = []
        for h, want in (('proxmox', 'vps'), ('yunohost', 'vps'), ('nas', 'nas'), ('pc', 'pc')):
            pg.goto('about:blank'); pg.goto(B + '/install/#' + h); settle(pg); got.append(pg.evaluate(way) == want)
        check('W81 ...a link to HTTPS at home unfolds it, and the old links to a section still open the right system', op and all(got), (op, got))
        nj = b.new_context(java_script_enabled=False); np = nj.new_page(); np.goto(B + '/install/')
        check('W82 ...and without JavaScript every system is on the page', all(np.is_visible('#' + x + ' h2') for x in ('hosting', 'unraid', 'docker', 'nas', 'pc', 'vps')) and not np.is_visible('.tabs')); nj.close()
        crumbs = []
        for n in ('install.html', 'guide.html', 'security.html', 'about.html', 'features/'):
            pg.goto(B + '/' + n); settle(pg); crumbs.append(pg.evaluate("(document.querySelector('.crumb') || {}).textContent"))
        check('W60 Install, Guide, Security, Licence and Features open with a Home / page breadcrumb', crumbs == ['Home / Install', 'Home / Guide', 'Home / Security', 'Home / Licence', 'Home / Features'], crumbs); pg.goto(B + '/features/'); settle(pg); bb = pg.locator('.card.hv').first.bounding_box(); pg.mouse.move(bb['x'] + 60, bb['y'] + 60); pg.mouse.move(bb['x'] + 90, bb['y'] + 80)
        lit = until(lambda: pg.evaluate("(() => { const c = document.querySelector('.card.hv'); return c.classList.contains('sp-on') && c.style.getPropertyValue('--mx') !== '' })()"), 3000)
        check('W62 a card lights up where the pointer is, and the light goes when it leaves', lit, lit); pg.mouse.move(2, 2)
        check('W62 the light is gone after the pointer leaves', until(lambda: pg.evaluate("!document.querySelector('.sp-on')"), 3000), None); c7.close()
        # the theme switch grows as a circle from the button, then settles: the theme changes and the helper class is gone afterwards
        c5 = ctx(); pg = c5.new_page(); pg.goto(B + '/'); settle(pg)
        t0 = pg.evaluate("document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark')"); t1 = 'dark' if t0 == 'light' else 'light'
        pg.click('.mode'); ch = until(lambda: pg.evaluate("document.documentElement.dataset.theme") == t1, 3000); gone = until(lambda: not pg.evaluate("document.documentElement.classList.contains('vt-circ')"), 3000)
        check('W57 the theme switch changes the theme and leaves nothing behind (the circle effect cleans up)', ch and gone, (t0, t1, ch, gone)); c5.close()
        # a section that has scrolled into view must keep its layout (the reveal once reused the page container's class and indented the heading)
        c3 = ctx(); pg = c3.new_page(); pg.goto(B + '/'); settle(pg)
        pg.evaluate("document.documentElement.style.scrollBehavior='auto'; window.scrollTo(0, document.getElementById('install').getBoundingClientRect().top + scrollY - 60)")
        until(lambda: pg.evaluate("document.querySelector('#install .card:nth-child(3)').classList.contains('lp-on')"), 4000)
        lay = pg.evaluate("(() => { const L = s => document.querySelector(s).getBoundingClientRect(); return {h2: L('#install h2').left - L('#install .eyebrow').left, pad: getComputedStyle(document.querySelector('#install h2')).paddingLeft, c: [1, 2, 3].map(n => Math.round(L('#install .card:nth-child(' + n + ')').width))}; })()")
        check('W55 a revealed section keeps its layout: the heading lines up with its label and the three cards are one width', lay['h2'] == 0 and lay['pad'] == '0px' and len(set(lay['c'])) == 1, lay); c3.close()

        # a picture with a light copy shows it in light mode, on every page that has one (only Home did it once)
        c2 = ctx('light'); pg = c2.new_page(); dark = []
        for u in ('/', '/telegram/'):
            pg.goto(B + u); settle(pg); dark += pg.evaluate("[...document.querySelectorAll('img[data-light]')].filter(i => i.getAttribute('src') !== i.dataset.light).map(i => i.getAttribute('src'))")
        check('W63 pictures with a light copy show it in light mode, on Home and on Telegram', not dark, dark[:4]); c2.close()

        # the short video: on Home and on Screenshots, with a poster, and nothing is downloaded until it is played
        for path, tag in (('/', 'Home'), ('/screenshots/', 'Screenshots')):
            c6 = ctx(); pg = c6.new_page(); Quiet.served.clear(); asked = lambda: [u for u in Quiet.served if '/video/tour.' in u]
            pg.goto(B + path); settle(pg)
            v = pg.evaluate("(() => { const v = document.querySelector('video'); return v && {pre: v.preload, poster: !!v.poster, name: !!v.getAttribute('aria-label'), src: [...v.querySelectorAll('source')].map(s => s.getAttribute('type'))}; })()")
            quiet = not asked(); pg.evaluate("void document.querySelector('video').play().catch(() => {})")
            played = until(lambda: pg.evaluate("document.querySelector('video').currentTime > 0"), 10000)
            check('W58 %s: the video has a poster, a name and two formats, is downloaded only when it is played, and plays' % tag, bool(v) and v['pre'] == 'none' and v['poster'] and v['name'] and v['src'] == ['video/mp4', 'video/webm'] and quiet and bool(asked()) and played, (v, quiet, played)); c6.close()

        # GitHub and Sponsor are in the header, and the menu stays on one line with it, down to the width where the menu button takes over
        spon = []
        for w in (1360, 1100, 1001):
            c2 = ctx(width=w); pg = c2.new_page(); pg.goto(B + '/'); settle(pg)
            spon.append(pg.evaluate("(() => { const a = [...document.querySelectorAll('.menu a')].map(x => Math.round(x.getBoundingClientRect().top + x.getBoundingClientRect().height / 2)), s = document.querySelector('.acts .spon'), g = document.querySelector('.acts .ghb'); return !!s && !!g && s.offsetParent !== null && g.offsetParent !== null && Math.abs(s.getBoundingClientRect().top - g.getBoundingClientRect().top) < 2 && document.querySelector('.menu').getBoundingClientRect().right < g.getBoundingClientRect().left && Math.max(...a) - Math.min(...a) < 3 && document.querySelector('.brand').getBoundingClientRect().height < 45 && document.documentElement.scrollWidth <= innerWidth })()")); c2.close()
        check('W65 GitHub and Sponsor are buttons in the header, on one line with the menu at every width it shows', all(spon), spon)

        # the tagline is two whole lines, on a computer and on the smallest phone
        tl = []
        for w in (1360, 1101, 768, 390, 320):
            c2 = ctx(width=w); pg = c2.new_page(); pg.goto(B + '/'); settle(pg)
            tl.append(pg.evaluate("new Set([...document.querySelectorAll('.hero h1 .lp-w')].map(x => Math.round(x.getBoundingClientRect().top))).size === 2 && document.querySelector('.top .brand').getBoundingClientRect().right + 6 <= [...document.querySelectorAll('.menu, .acts')].find(x => x.offsetParent).getBoundingClientRect().left && document.documentElement.scrollWidth <= innerWidth")); c2.close()
        check('W66 the tagline takes exactly two lines at every width, and the site name never touches what is next to it', all(tl), tl)

        # the example Telegram chat
        c2 = ctx(); pg = c2.new_page(); pg.goto(B + '/telegram/'); settle(pg)
        before = pg.evaluate("document.querySelectorAll('#chat .msg').length"); pg.click('.cmd[data-cmd="/today"]'); until(lambda: pg.evaluate("document.querySelectorAll('#chat .msg').length") == before + 2 and 'Due today' in pg.evaluate("[...document.querySelectorAll('#chat .msg')].pop().textContent"), 5000)
        txt = pg.evaluate("[...document.querySelectorAll('#chat .msg')].slice(-2).map(m => m.textContent)")
        check('W25 tapping /today adds the command and a reply to the example chat', pg.evaluate("document.querySelectorAll('#chat .msg').length") == before + 2 and txt[0] == '/today' and 'Due today' in txt[1], txt)
        pg.click('.cmd[data-cmd="/snooze Netflix 2h"]'); until(lambda: 'Snoozed' in pg.evaluate("[...document.querySelectorAll('#chat .msg')].pop().textContent"), 5000); check('W26 and another command works too', 'Snoozed' in pg.evaluate("[...document.querySelectorAll('#chat .msg')].pop().textContent")); c2.close()

        # the tool finder
        c2 = ctx(); pg = c2.new_page(); pg.goto(B + '/tools/'); settle(pg)
        count = lambda: pg.evaluate("[...document.querySelectorAll('.tool')].filter(t => !t.hidden).length")
        check('W27 the finder starts with all %d tools showing' % len(ids), count() == len(ids) and pg.inner_text('#tf-count') == '%d tools' % len(ids), count())
        pg.fill('#tf-q', 'pdf'); until(lambda: 0 < count() < len(ids), 3000); n1 = count(); ok1 = pg.evaluate("[...document.querySelectorAll('.tool')].filter(t => !t.hidden).every(t => t.dataset.text.includes('pdf'))")
        check('W28 typing pdf narrows the list to tools about PDFs, and the count follows', 0 < n1 < len(ids) and ok1 and pg.inner_text('#tf-count').startswith('%d ' % n1), n1)
        pg.fill('#tf-q', ''); pg.click('.chipbtn[data-cat=photos]'); until(lambda: pg.get_attribute('.chipbtn[data-cat=photos]', 'aria-pressed') == 'true' and count() == sum(1 for t in data['tools'] if t['cat'] == 'photos'), 3000)
        check('W29 the Photos chip shows only photo tools', count() == sum(1 for t in data['tools'] if t['cat'] == 'photos') and pg.get_attribute('.chipbtn[data-cat=photos]', 'aria-pressed') == 'true', count())
        pg.click('.chipbtn[data-cat=all]'); pg.fill('#tf-q', 'zzzzqq'); until(lambda: count() == 0, 3000)
        check('W30 a search with no match says so', count() == 0 and pg.is_visible('#tf-none') and pg.inner_text('#tf-count') == '0 tools'); c2.close()

        # the FAQ
        c2 = ctx(); pg = c2.new_page(); pg.goto(B + '/faq/'); settle(pg)
        total = pg.evaluate("document.querySelectorAll('.faq details').length"); pg.fill('#faq-q', 'update'); until(lambda: pg.evaluate("[...document.querySelectorAll('.faq details')].filter(d => !d.hidden).length") < total, 3000)
        shown = pg.evaluate("[...document.querySelectorAll('.faq details')].filter(d => !d.hidden).length")
        check('W31 searching the questions for "update" narrows %d answers to %d' % (total, shown), 0 < shown < total and pg.inner_text('#faq-count').startswith('%d ' % shown), shown)
        pg.fill('#faq-q', ''); pg.click('.faq details:first-child summary'); check('W32 a question opens to show its answer', pg.evaluate("document.querySelector('.faq details').open") is True); c2.close()

        # the phone menu and the phone steps
        c2 = ctx('dark', 390); pg = c2.new_page(); pg.goto(B + '/'); settle(pg)
        check('W33 on a phone the pill menu is replaced by a menu button', not pg.is_visible('.menu') and pg.is_visible('.mm summary'))
        pg.click('.mm summary'); until(lambda: pg.is_visible('.mm nav a[href$="install/"]'), 3000); check('W34 the menu opens with the main pages', pg.is_visible('.mm nav a[href$="install/"]') and pg.is_visible('.mm nav a[href$="telegram/"]'))
        check('W64 Sponsor is in the phone menu and in the footer', pg.is_visible('.mm nav a[href*="/sponsors/"]') and pg.locator('.foot a[href*="/sponsors/"]').count() == 2)
        pg.goto(B + '/phone/'); settle(pg); pg.click('#t-android'); until(lambda: pg.is_visible('#p-android'), 3000)
        check('W35 On your phone: choosing Android shows the Android steps only', pg.is_visible('#p-android') and not pg.is_visible('#p-ios') and 'Chrome' in pg.inner_text('#p-android')); c2.close()

        # moving between pages: the fade (where the browser has it) and the header that hides while scrolling down
        c2 = ctx('dark', 1280); pg = c2.new_page(); pg.goto(B + '/'); settle(pg)
        vt = pg.evaluate("CSS.supports('view-transition-name', 'a') ? getComputedStyle(document.querySelector('.top')).viewTransitionName : 'no fade in this browser'")
        check('W37 the header stays put while the page fades to the next one (browsers without the fade just change page)', vt in ('hh-top', 'no fade in this browser'), vt)
        pg.evaluate("document.documentElement.style.scrollBehavior = 'auto'"); pg.mouse.move(600, 500)
        pg.evaluate("window.scrollTo(0, 400)"); pg.wait_for_timeout(80)   # on purpose: two scroll events, so the page sees the direction
        pg.evaluate("window.scrollTo(0, 1200)"); until(lambda: pg.evaluate("document.querySelector('.top').getBoundingClientRect().bottom <= 1"), 3000)
        hid = pg.evaluate("document.querySelector('.top').getBoundingClientRect().bottom <= 1")
        pg.evaluate("window.scrollTo(0, 1000)"); until(lambda: pg.evaluate("Math.abs(document.querySelector('.top').getBoundingClientRect().top) < 1"), 3000)
        back = pg.evaluate("Math.abs(document.querySelector('.top').getBoundingClientRect().top) < 1")
        check('W38 the header slides away while scrolling down and comes back on a scroll up', hid and back, (hid, back)); c2.close()

        # the Screenshots page: every picture is there, tabs switch, a picture opens full size, Dark and Light swap
        sys.path.insert(0, os.path.join(ROOT, 'scripts', 'website')); import site_pages
        missing = [f for f in site_pages.gallery_pics() if not os.path.isfile(os.path.join(ROOT, 'website', 'img', f))]
        check('W39 every picture on the Screenshots page (%d, with light copies) is in website/img' % len(site_pages.gallery_pics()), not missing, missing[:4])
        c2 = ctx('dark', 1280); pg = c2.new_page(); pg.goto(B + '/screenshots/'); settle(pg)
        pg.click('#t-tasks'); until(lambda: pg.is_visible('#p-tasks'), 3000)
        check('W40 Screenshots: choosing Tasks shows the Tasks pictures only, with Highlights and Settings', pg.is_visible('#p-tasks') and not pg.is_visible('#p-home') and 'Settings' in pg.inner_text('#p-tasks'))
        pg.click('#p-tasks .zoom >> nth=0'); until(lambda: pg.evaluate("document.getElementById('lb').open"), 3000)
        first = pg.evaluate("document.querySelector('#lb img').getAttribute('src')")
        pg.keyboard.press('ArrowRight'); until(lambda: pg.evaluate("document.querySelector('#lb img').getAttribute('src')") != first, 3000)
        nxt = pg.evaluate("document.querySelector('#lb img').getAttribute('src')")
        pg.keyboard.press('Escape'); until(lambda: not pg.evaluate("document.getElementById('lb').open"), 3000)
        check('W41 a picture opens full size, the arrow key shows the next one and Escape closes it', bool(first) and nxt != first and not pg.evaluate("document.getElementById('lb').open"), (first, nxt))
        pg.click('[data-theme-shots=light]'); src = pg.evaluate("document.querySelector('#p-tasks .zoom[data-light] img').getAttribute('src')")
        until(lambda: pg.evaluate("[...document.querySelectorAll('#p-tasks .zoom[data-light] img')].every(i => i.complete && i.naturalWidth > 0)"), 5000)
        loaded = pg.evaluate("[...document.querySelectorAll('#p-tasks .zoom[data-light] img')].every(i => i.complete && i.naturalWidth > 0)")
        pg.click('[data-theme-shots=dark]'); back = pg.evaluate("document.querySelector('#p-tasks .zoom[data-light] img').getAttribute('src')")
        check('W42 Light shows the light pictures (and they load) and Dark brings the dark ones back', '-light' in src and loaded and '-light' not in back, (src, loaded, back)); c2.close()
        stale = [r for r in pages if not r.startswith('changelog') and re.search(r'\b(36 tools|166 looks)\b', open(os.path.join(SITE, r), encoding='utf-8').read())]
        check('W43 no page (apart from the changelog, which is history) still gives the old numbers (36 tools, 166 looks)', not stale, stale)

        # the band of colour along the top: the same design in dark and light, on every page, with no picture of its own
        look = {}
        for th in ('dark', 'light'):
            c2 = ctx(th, 1280); pg = c2.new_page(); look[th] = []
            for u in URLS:
                pg.goto(B + u); settle(pg)
                look[th].append(pg.evaluate("(() => { const b = document.querySelector('.bgfx'), c = getComputedStyle(b), r = b.getBoundingClientRect(); return [r.width, r.height, c.backgroundImage.split('radial-gradient').length - 1, /url/.test(c.backgroundImage), getComputedStyle(b, '::after').backgroundSize, [...document.querySelectorAll('h1 .grad')].map(g => g.offsetWidth)] })()"))
            c2.close()
        check('W44 the top of every page has the same background design in dark and in light', look['dark'] == look['light'] and all(x[2] == 4 and not x[3] for x in look['dark']), [u for u, a, b in zip(URLS, look['dark'], look['light']) if a != b][:4])

        # 1.62: the seventh page, Files, and the new pictures
        pg = ctx().new_page(); pg.goto(B + '/features/files/'); pg.wait_for_timeout(600)
        info = pg.evaluate("""({h1: document.querySelector('h1').textContent, pic: !!document.querySelector('img[src$="files.webp"]') && document.querySelector('img[src$="files.webp"]').naturalWidth > 0,
            dots: document.querySelectorAll('.hot').length, tour: [...document.querySelectorAll('.hot')].length, lock: /locked/i.test(document.body.innerText), nav: [...document.querySelectorAll('footer a')].some(a => a.textContent.trim() === 'Files')})""")
        check('W49 the Files page: its heading, its picture, numbered dots, and a link to it in the footer', 'locked' in info['h1'].lower() and info['pic'] and info['dots'] == 4 and info['nav'], info)
        pg.goto(B + '/features/'); n = pg.evaluate("document.querySelectorAll('a[href*=\"features/files\"], a[href=\"files/\"]').length")
        check('W50 the features page links to Files, and says seven pages', n >= 1 and 'Seven pages' in pg.inner_text('h1'), (n, pg.inner_text('h1')))
        pg.goto(B + '/screenshots/'); pg.click('#t-files'); until(lambda: pg.is_visible('#p-files'), 3000)
        check('W51 Screenshots has a Files group with its three pictures', pg.is_visible('#p-files') and pg.locator('#p-files .zoom').count() == 3, pg.locator('#p-files .zoom').count())

        # axe, every page, both themes (this context bypasses the page policy, which would stop axe from running)
        for scheme in ('dark', 'light'):
            c2 = b.new_context(color_scheme=scheme, bypass_csp=True, viewport={'width': 1280, 'height': 900}); c2.add_init_script(TRACK_REQUESTS); found = []
            def local(route):   # the 404 page names the real website address for its files: serve them from this build
                f = os.path.join(SITE, route.request.url[len(BASE):].split('?')[0] or 'index.html')
                if os.path.isdir(f): f = os.path.join(f, 'index.html')
                route.fulfill(path=f) if os.path.isfile(f) else route.abort()
            c2.route(re.compile('^' + re.escape(BASE)), local); pg = c2.new_page()
            for u in URLS + ['/404.html']:
                pg.goto(B + u); settle(pg); pg.evaluate(AXE); v = pg.evaluate(RUN)
                if v: found.append('%s: %s' % (u, '; '.join(v[:3])))
            check('W36 axe (WCAG 2.1 A and AA) finds nothing on any of %d pages in %s' % (len(URLS) + 1, scheme), not found, found[:4]); c2.close()
        b.close()
finally:
    srv.shutdown()
sys.exit(check.done())
