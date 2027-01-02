#!/usr/bin/env python3
"""The live demo on the website (scripts/website/make-demo.py, website/demo): the app from the zip, run in the browser by a service worker.
  * it starts, from its front page and from an address inside it, and shows how far it is;
  * every page opens with the example data and without an error; nothing is asked from another site;
  * a change is kept over a new page and over a restart of the service worker; Start Over brings the example back;
  * logging out and in works with the password it shows; what needs a real server says so; a private window gets a clear message;
  * the Demo button works with the keyboard, fits a phone, and covers nothing at the end of a long page.
    python3 tests/browser/demo_test.py build/site-update-X.Y.Z.zip [--browser chromium|firefox|webkit]
Needs Playwright, and the network for `npm ci` in website/demo when its packages are not there yet."""
import functools, http.server, json, os, shutil, subprocess, sys, tempfile, threading

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'lib'))
from helpers import ROOT, Checks, browser_name, launch, page_errors, until, wait_js, zip_version
from playwright.sync_api import sync_playwright

BROWSER = browser_name()
if len(sys.argv) < 2: sys.exit(__doc__)
check, tmp = Checks(), tempfile.mkdtemp(prefix='hub-demo-')
SITE = os.path.join(tmp, 'Homebase-Hub'); os.makedirs(SITE)
for d in ('brand', 'fonts'): shutil.copytree(os.path.join(ROOT, 'website', d), os.path.join(SITE, d))
subprocess.run([sys.executable, os.path.join(ROOT, 'scripts', 'website', 'make-demo.py'), sys.argv[1], SITE], check=True)


class Quiet(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, '.js': 'text/javascript', '.wasm': 'application/wasm', '.webp': 'image/webp'}
    def log_message(self, *a): pass


srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=tmp)); threading.Thread(target=srv.serve_forever, daemon=True).start()
B = 'http://127.0.0.1:%d/Homebase-Hub/demo/' % srv.server_address[1]
API = "async ([a, b]) => { const s = await (await fetch('%sweb/hub/core/api.php?action=state')).json(); const r = await fetch('%sweb/hub/core/api.php?action=' + a, { method: b ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', 'X-Hub-CSRF': s.csrf || '' }, body: b ? JSON.stringify(b) : undefined }); return { code: r.status, body: await r.json() }; }" % (B, B)
PAGES = [('', '#wChips, .clock'), ('web/links/', '#grid a'), ('web/info/', '.box'), ('web/cards/', 'text=Everyday Rewards'), ('web/tasks/', 'text=Back up photos'), ('web/files/', 'text=No files yet'), ('web/tools/', '#root a'), ('web/settings/#general', '#ix-page')]


def started(pg, ms=60000): pg.wait_for_selector('#hh-demo', timeout=ms)


try:
    with sync_playwright() as p:
        b = launch(p, BROWSER, tz='Asia/Tokyo', worker=True); c = b.new_context(viewport={'width': 1360, 'height': 820}, timezone_id='Asia/Tokyo'); pg = c.new_page(); errs, out = [], []
        c.on('request', lambda r: out.append(r.url) if not r.url.startswith((B.split('/Home')[0], 'data:', 'blob:', 'about:')) else None)
        steps = []; pg.expose_function('saw', lambda t: steps.append(t))
        pg.add_init_script("addEventListener('DOMContentLoaded', () => { const s = document.getElementById('step'); if (s) new MutationObserver(() => saw(s.textContent)).observe(s, { childList: true }); })")
        pg.goto(B); started(pg)
        check('DM1 the front page starts the demo by itself, and says what it is doing', any('Downloading' in s for s in steps) and any('example data' in s for s in steps), steps[-6:])
        st = pg.evaluate(API, ['state', None])['body']
        check('DM2 it is this version, logged in, with the visitor\'s own time zone', st['v'] == zip_version(sys.argv[1]) and st['admin'] is True and st['tz'] == 'Asia/Tokyo', {k: st.get(k) for k in ('v', 'admin', 'tz')})
        page_errors(pg, errs); bad = []
        for u, sel in PAGES:
            pg.goto(B + u); started(pg)
            try: pg.locator(sel).first.wait_for(state='visible', timeout=15000)
            except Exception: bad.append(u or 'home')
        # the app asks for its own service workers, which the demo leaves out on purpose
        errs = [e for e in errs if 'fetching the script' not in e and 'ServiceWorker' not in e and 'speculation' not in e.lower() and '404' not in e]
        check('DM3 all %d pages open with the example data, without an error' % len(PAGES), not bad and not errs, (bad, errs[:4]))
        h = pg.evaluate(API, ['health', None]); check('DM4 Health opens (PHP here has no GLOB_BRACE, as on Alpine Linux)', h['code'] == 200 and h['body'].get('ok'), str(h)[:300])
        pic = pg.evaluate("async u => { const r = await fetch(u); return [r.status, r.headers.get('content-type')]; }", B + 'web/hub/media/links/icons/github.png')
        check('DM5 the icons of the links come from the visitor\'s copy', pic == [200, 'image/png'], pic)

        pg.goto(B + 'web/tasks/'); started(pg); pg.locator('#qadd').wait_for(timeout=15000)
        pg.fill('#qadd', 'Try the demo tomorrow'); pg.press('#qadd', 'Enter'); pg.locator('#list').get_by_text('Try the demo', exact=False).first.wait_for(timeout=15000)
        TASKS = "async () => (await (await fetch('%sweb/tasks/api.php')).text()).includes('Try the demo')" % B
        kept = until(lambda: pg.evaluate(TASKS), 10000)
        if BROWSER == 'chromium':   # stop the service worker, as the browser does after half a minute without work
            cdp = c.new_cdp_session(pg); cdp.send('ServiceWorker.enable'); cdp.send('ServiceWorker.stopAllWorkers')
        pg.goto(B + 'web/tasks/'); started(pg); again = pg.evaluate(TASKS)
        check('DM6 a new task is kept, also after the service worker was stopped', kept and again, (kept, again))

        r = [pg.evaluate(API, [a, {}])['body'] for a in ('notify_test', 'cloud_test', 'gh_check')]
        check('DM7 what needs a real server says so', all(not x['ok'] and 'real server' in x['error'] for x in r), r)
        pg.goto(B + 'web/settings/#notifications'); started(pg); wait_js(pg, "!!document.querySelector('.ix-ntme')", 30000)
        push = pg.evaluate("[document.querySelector('.ix-ntme .ix-rc-t').textContent, !!document.querySelector('#pu-on')]")
        check('DM7b Notifications shows its page, says it needs a real server, and asks for no permission', 'Not in the Demo' in push[0] and 'real server' in push[0] and push[1] is False, push)

        pg.goto(B + 'web/links/'); started(pg); pg.evaluate(API, ['logout', {}]); pg.reload(); started(pg)
        off = pg.evaluate(API, ['state', None])['body']['admin']; pg.click('.hh-pill'); word = pg.inner_text('#hh-pop code'); pg.keyboard.press('Escape')
        shut = pg.locator('#hh-pop').is_hidden() and pg.evaluate("document.activeElement.className") == 'hh-pill'
        back = pg.evaluate(API, ['login', {'password': word}])['body']; now = pg.evaluate(API, ['state', None])['body']['admin']
        check('DM8 Log Out works, and the password the Demo button shows logs in again', off is False and back.get('ok') and now is True, (off, back, now))
        check('DM9 Escape closes the Demo box and returns to its button', shut)

        pg.goto(B + 'web/tasks/'); started(pg); pg.locator('#side').wait_for(timeout=15000)
        low = until(lambda: pg.evaluate("(() => { const s = document.getElementById('side'); s.scrollTop = 1e6; return Math.max(...[...s.querySelectorAll('button,a')].filter(e => e.offsetParent).map(e => e.getBoundingClientRect().bottom)) <= document.querySelector('.hh-pill').getBoundingClientRect().top; })()"), 8000)
        check('DM9b the side list of Tasks can be scrolled clear of the Demo button', low)

        pg.click('.hh-pill'); pg.click('.hh-over'); pg.wait_for_url(B, timeout=30000); started(pg)
        check('DM10 Start Over brings the example data back', not pg.evaluate(TASKS) and pg.evaluate(API, ['state', None])['body']['admin'] is True)
        check('DM11 nothing was asked from another website', not out, out[:3])
        c.close()

        c = b.new_context(viewport={'width': 390, 'height': 844}, has_touch=True); pg = c.new_page()
        pg.goto(B + 'web/links/'); started(pg); pg.locator('#grid a').first.wait_for(timeout=15000)
        check('DM12 a shared link to a page inside the demo starts it and opens that page', pg.url == B + 'web/links/', pg.url)
        pg.click('.hh-pill'); box = pg.locator('#hh-pop').bounding_box(); wide = pg.evaluate('document.documentElement.scrollWidth')
        check('DM13 on a phone the box fits the screen', box['x'] >= 0 and box['x'] + box['width'] <= 390 and box['y'] >= 0 and wide <= 390, (box, wide)); pg.keyboard.press('Escape')
        wait_js(pg, "document.body.classList.contains('hh-room')")
        c.close()

        c = b.new_context(); pg = c.new_page(); pg.add_init_script("Object.defineProperty(window, 'indexedDB', { value: undefined })"); pg.goto(B); pg.wait_for_selector('#fail:not([hidden])', timeout=10000)
        check('DM14 a browser that cannot run it gets a clear message and the screenshots', 'can’t run the demo' in pg.inner_text('#fail') and pg.locator('#fail a').get_attribute('href').endswith('screenshots/'))
        b.close()
    left = [f for d, _, fs in os.walk(os.path.join(SITE, 'demo')) for f in fs if f.endswith('.php') or f == '.htaccess' or f in ('share-sw.js', 'offline-sw.js')]
    pack = json.load(open(os.path.join(SITE, 'demo', 'site.json'), encoding='utf-8'))
    check('DM15 no PHP file and none of the app\'s own service workers is published as a file, and the pack holds no data folder', not left and not [n for n in pack['text'] if 'site-data' in n], left[:3])
finally:
    srv.shutdown(); shutil.rmtree(tmp, ignore_errors=True)
sys.exit(check.done())
