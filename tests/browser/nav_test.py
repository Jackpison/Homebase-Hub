#!/usr/bin/env python3
"""The bar in all three styles (Top Bar, Sidebar, Bottom Dock), on a computer and on a phone, in a real browser.
  python3 tests/browser/nav_test.py build/site-update-X.Y.Z.zip [--browser firefox|webkit] [--shots DIR]
Checks: the pages are listed and the current one is marked, nothing scrolls sideways, Backup and the gear (Settings)
are on screen, the top bar hides while scrolling down and comes back, the phone panel and sheet open and close,
the dock never covers the end of a page, the red Backup icon, and that reduced motion turns the movement off.
--shots DIR also saves a screenshot of each style and size there.
Needs PHP 8.3+ and Playwright. Nothing leaves this computer: every request to another site is blocked."""
import json, os, re, subprocess, sys, tempfile, time, urllib.request, http.cookiejar, zipfile
from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'lib'))
from helpers import SEED, page_errors
from helpers import browser_name, launch, browser_login, wait_js, CSP_REPORTER, TRACK_REQUESTS, settle, until
BROWSER = browser_name()
SHOTS = None
if '--shots' in sys.argv:
    i = sys.argv.index('--shots'); SHOTS = sys.argv[i + 1]; del sys.argv[i:i + 2]; os.makedirs(SHOTS, exist_ok=True)
if len(sys.argv) < 2: sys.exit(__doc__)
ZIP = sys.argv[1]; PORT = 8231; B = 'http://127.0.0.1:%d' % PORT; UA = 'NavTest/1.0'; PW = 'correct horse battery staple'
D = tempfile.mkdtemp(); zipfile.ZipFile(ZIP).extractall(D)
php = subprocess.Popen(['php', '-S', '127.0.0.1:%d' % PORT, '-t', D], env=dict(os.environ, PHP_CLI_SERVER_WORKERS='4'), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)
res = []
def check(name, ok, extra=''):
    res.append(bool(ok)); print(('PASS ' if ok else 'FAIL ') + name + ('' if ok or not extra else '  -> ' + str(extra)[:300]), flush=True)

cj = http.cookiejar.CookieJar(); op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cj)); CSRF = ['']
def call(a, b=None):
    h = {'User-Agent': UA, 'Content-Type': 'application/json'}
    if CSRF[0]: h['X-Hub-CSRF'] = CSRF[0]
    rq = urllib.request.Request(B + '/web/hub/core/api.php?action=' + a, data=json.dumps(b).encode() if b is not None else None, headers=h, method='POST' if b is not None else 'GET')
    j = json.loads(op.open(rq).read())
    if isinstance(j, dict) and j.get('csrf'): CSRF[0] = j['csrf']
    return j
def set_nav(nav, **more):
    s = {'nav': nav}; s.update(more)
    return call('settings', {'settings': s}).get('ok')

DESK = {'viewport': {'width': 1280, 'height': 800}}
PHONE = {'viewport': {'width': 390, 'height': 844}, 'has_touch': True}
if BROWSER != 'firefox': PHONE['is_mobile'] = True

def open_page(ctx, path='/web/links/'):
    pg = ctx.new_page(); errs = []
    page_errors(pg, errs)
    pg.goto(B + path, wait_until='domcontentloaded')
    wait_js(pg, "!!document.querySelector('#ix-bar .ix-links a') && !!(window.HUB && HUB.isAdmin && HUB.isAdmin())")
    settle(pg)
    return pg, errs

def rect(pg, sel):
    return pg.evaluate("(s => { var e = document.querySelector(s); if (!e) return null; var r = e.getBoundingClientRect(); return {x: r.left, y: r.top, w: r.width, h: r.height, b: r.bottom, r: r.right}; })", sel)

def visible(pg, sel):
    return pg.evaluate("(s => { var e = document.querySelector(s); if (!e) return false; var r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; })", sel)

def backup_and_gear(pg, label, where):
    """Backup (green) and the gear (Settings) are there and on screen, wherever this style keeps them."""
    vw = pg.evaluate('innerWidth'); vh = pg.evaluate('innerHeight'); ok = []
    for k in ('backup', 'account'):
        r = rect(pg, '%s [data-ix="%s"]' % (where, k))
        ok.append(bool(r) and r['w'] > 0 and r['x'] >= 0 and r['y'] >= 0 and r['r'] <= vw and r['b'] <= vh)
    check('%s: Backup and the gear (Settings) are there, on screen' % label, all(ok), ok)

try:
    call('state')
    code = re.search(r'([A-Z0-9]{4}(?:-[A-Z0-9]{4})+|[A-Z0-9]{8,})', open(D + '/site-data/core/SETUP-CODE.php').read().replace('<?php', '')).group(1)
    check('N0 a new site can be set up', call('setup', {'code': code, 'password': PW}).get('ok'))
    st0 = call('state')
    check('N0b a new site starts with the Default look (accent #ffd45c, softer black)', st0.get('accent') == '#ffd45c' and (st0.get('colors') or {}).get('dark', {}).get('bg') == '#101010', (st0.get('accent'), (st0.get('colors') or {}).get('dark')))
    subprocess.run(['php', SEED, D], capture_output=True)
    ver = re.search(r"define\('HUB', '([^']+)'\)", open(D + '/web/hub/core/lib/boot.php').read()).group(1)
    with sync_playwright() as p:
        b = launch(p, BROWSER); print('browser: %s %s' % (BROWSER, b.version))
        def block(r):
            u = r.request.url
            return r.continue_() if u.startswith(B) or u.startswith(('data:', 'blob:')) else r.abort()
        base = b.new_context(user_agent=UA, **DESK); base.route('**/*', block)
        lp = base.new_page(); why = browser_login(lp, B, PW)
        check('N1 the browser logs in', why == '', why)
        state = base.storage_state(); base.close()
        # the API client uses the browser's login too, so it can change settings
        for c in state['cookies']:
            cj.set_cookie(http.cookiejar.Cookie(0, c['name'], c['value'], None, False, '127.0.0.1', False, False, '/', True, False, None, False, None, None, {}))
        CSRF[0] = call('state').get('csrf', '')

        def ctx_for(size, **kw):
            c = b.new_context(user_agent=UA, storage_state=state, **dict(size, **kw)); c.route('**/*', block)
            c.add_init_script("try{localStorage.setItem('ix-seen-ver','%s')}catch(e){}" % ver)
            c.add_init_script(CSP_REPORTER)
            c.add_init_script(TRACK_REQUESTS)
            return c

        for nav in ('top', 'side', 'dock'):
            check('N2 %s: the style is saved' % nav, set_nav(nav, homeBar=True))
            for size_name, size in (('computer', DESK), ('phone', PHONE)):
                L = '%s, %s' % (nav, size_name)
                ctx = ctx_for(size); pg, errs = open_page(ctx)
                wait_js(pg, "document.documentElement.getAttribute('data-ix-nav') === '%s'" % nav)
                pg.evaluate("document.querySelectorAll('.ix-links').length")
                n_links = pg.evaluate("document.querySelectorAll('#ix-bar .ix-links a').length")
                cur = pg.evaluate("(document.querySelector('#ix-bar .ix-links a[aria-current=page]') || {}).dataset")
                check('%s: the bar lists the pages (without Home where the logo leads there; with it in the dock, which has no logo) and marks Links as the current one' % L, n_links == (7 if nav == 'dock' else 6) and cur and cur.get('page') == 'links', (n_links, cur))
                sw = pg.evaluate("document.documentElement.scrollWidth - innerWidth")
                check('%s: nothing scrolls sideways' % L, sw <= 1, sw)
                if SHOTS: pg.screenshot(path=os.path.join(SHOTS, '%s-%s.png' % (nav, size_name)))
                phone = size_name == 'phone'
                # Backup and the gear: in the bar, or (phone sidebar, phone dock) inside the panel or sheet
                if nav == 'side' and phone:
                    check('%s: only the floating button shows; it opens the sidebar as a panel' % L, visible(pg, '#ix-bar .ix-fab') and not visible(pg, '#ix-bar .ix-links'))
                    pg.click('#ix-bar .ix-fab'); until(lambda: pg.evaluate("!!document.querySelector('#ix-drawer.open')"), 3000); settle(pg)
                    check('%s: the panel lists the pages and has search and Edit' % L,
                          pg.evaluate("document.querySelectorAll('#ix-drawer.open nav > a:not(.ix-brand)').length") == 6 and visible(pg, '#ix-drawer .ix-psearch') and visible(pg, '#ix-drawer [data-ix=edit]'))
                    if SHOTS: pg.screenshot(path=os.path.join(SHOTS, '%s-%s-panel.png' % (nav, size_name)))
                    backup_and_gear(pg, L, '#ix-drawer.open')
                    pg.keyboard.press('Escape'); settle(pg)   # the panel slides away
                    check('%s: Escape closes the panel and gives focus back to the button' % L,
                          not visible(pg, '#ix-drawer.open nav') and pg.evaluate("document.activeElement && document.activeElement.classList.contains('ix-fab')"))
                elif nav == 'dock' and phone:
                    bar = rect(pg, '#ix-bar')
                    check('%s: one row (the pill and its round button), under 70 px tall' % L, bar and bar['h'] < 70 and visible(pg, '#ix-bar .ix-fab'), bar)
                    lbl = pg.evaluate("[...document.querySelectorAll('#ix-bar .ix-links a span:not(.ix-pt)')].filter(s => s.getBoundingClientRect().width > 0).map(s => s.textContent)")
                    cur_t = pg.evaluate("(a => a ? [a.getAttribute('data-tip'), !document.querySelector('#ix-bar .ix-pline').hidden] : null)(document.querySelector('#ix-bar .ix-links a[aria-current=page]'))")
                    check('%s: tiles only (1.67.1: all 7 pages fit beside the round button); the current page keeps its name as a tooltip and its line' % L, lbl == [] and cur_t == ['Links', True], (lbl, cur_t))
                    pg.click('#ix-bar .ix-fab'); until(lambda: pg.evaluate("!!document.querySelector('#ix-sheet.open')"), 3000); settle(pg)
                    tiles = pg.evaluate("[...document.querySelectorAll('#ix-sheet.open .ix-stile span')].map(s => s.textContent)")
                    check('%s: the sheet has search, Edit, the theme, Backup, Settings and Log Out' % L, visible(pg, '#ix-sheet .ix-psearch') and tiles == ['Edit', 'Light Mode', 'Backup', 'Settings', 'Log Out'], tiles)
                    if SHOTS: pg.screenshot(path=os.path.join(SHOTS, '%s-%s-sheet.png' % (nav, size_name)))
                    pg.keyboard.press('Escape'); settle(pg)   # the panel slides away
                    check('%s: Escape closes the sheet' % L, not visible(pg, '#ix-sheet.open .ix-shp'))
                else:
                    backup_and_gear(pg, L, '#ix-bar')
                if nav == 'top' and phone:
                    pg.click('#ix-bar .ix-menu'); until(lambda: pg.evaluate("!!document.querySelector('#ix-drawer.open')"), 3000); settle(pg)
                    check('%s: the menu button opens the page list (Home is the logo at its top, 1.67.1)' % L, pg.evaluate("document.querySelectorAll('#ix-drawer.open nav > a:not(.ix-brand)').length") == 6 and pg.evaluate("!!document.querySelector('#ix-drawer.open nav > a.ix-brand')"))
                    pg.keyboard.press('Escape'); settle(pg)   # the panel slides away
                if not phone or nav == 'dock':
                    vtn = pg.evaluate("(e => e && getComputedStyle(e).viewTransitionName)(document.querySelector('#ix-bar .ix-pline'))")
                    check('%s: the line under the current page carries the name it glides with (ix-line)' % L, vtn in ('ix-line', None), vtn)
                if nav == 'top' and not phone:
                    sun = pg.evaluate("(document.querySelector('#ix-bar [data-ix=theme] path') || {getAttribute: () => ''}).getAttribute('d').startsWith('M12 7.5')")
                    pg.click('#ix-bar [data-ix=theme]'); until(lambda: pg.evaluate("(document.querySelector('#ix-bar [data-ix=theme] path') || {getAttribute: () => ''}).getAttribute('d').startsWith('M20.99')"), 3000); settle(pg)
                    moon = pg.evaluate("(document.querySelector('#ix-bar [data-ix=theme] path') || {getAttribute: () => ''}).getAttribute('d').startsWith('M20.99')")
                    pg.click('#ix-bar [data-ix=theme]'); until(lambda: pg.evaluate("(document.querySelector('#ix-bar [data-ix=theme] path') || {getAttribute: () => ''}).getAttribute('d').startsWith('M12 7.5')"), 3000); settle(pg)
                    check('%s: the theme button shows a sun in dark mode and a moon in light mode' % L, sun and moon, (sun, moon))
                if nav == 'side' and not phone:
                    w = rect(pg, '#ix-bar')['w']
                    check('%s: the rail is 80 px wide' % L, abs(w - 80) < 1, w)
                    pg.click('#ix-bar [data-ix=account]'); until(lambda: pg.evaluate("!!document.querySelector('#ix-pop')"), 3000); settle(pg)
                    pop, bar = rect(pg, '#ix-pop'), rect(pg, '#ix-bar')
                    check('%s: the Edit menu opens beside the rail' % L, pop and pop['x'] >= bar['r'], (pop, bar))
                    pg.keyboard.press('Escape')
                if nav == 'dock' and not phone:
                    lbl = pg.evaluate("[...document.querySelectorAll('#ix-bar .ix-links a span:not(.ix-pt)')].filter(s => s.getBoundingClientRect().width > 0).map(s => s.textContent)")
                    check('%s: only the current page shows its name in the pill' % L, lbl == ['Links'], lbl)
                if nav == 'dock':
                    pad = pg.evaluate("parseFloat(getComputedStyle(document.body).paddingBottom)"); bar = rect(pg, '#ix-bar'); vh = pg.evaluate('innerHeight')
                    check('%s: the page keeps room at its end, so the pill never covers the last item' % L, pad >= vh - bar['y'], (pad, vh - bar['y']))
                if nav == 'top':
                    pg.evaluate("document.documentElement.style.scrollBehavior = 'auto'; document.body.style.minHeight = '4000px'")
                    pg.mouse.move(600, 400)
                    # scroll down in small steps, like a real scroll: a busy browser (WebKit in CI) can merge two quick jumps into one
                    # scroll event, and the page then never sees the direction
                    for y in range(150, 1000, 150):   # 150 ... 900, as far down as before (the next step scrolls up to 700)
                        pg.evaluate("y => window.scrollTo(0, y)", y); pg.wait_for_timeout(60)
                    until(lambda: pg.evaluate("document.documentElement.classList.contains('ix-hide')"), 3000); settle(pg)
                    hid = pg.evaluate("document.documentElement.classList.contains('ix-hide')"); r = rect(pg, '#ix-bar')
                    check('%s: scrolling down slides the bar away' % L, hid and r['b'] <= 1, (hid, r))
                    tv = pg.evaluate("[getComputedStyle(document.body).getPropertyValue('--ix-top-now').trim(), getComputedStyle(document.documentElement).getPropertyValue('--ix-top').trim()]")
                    check('%s: hiding the bar does not change a setting of the whole page (1.71.0: no page-wide restyle; --ix-top-now stays the bar\'s height)' % L, tv[0] != '' and tv[0] == tv[1], tv)
                    pg.evaluate("window.scrollTo(0, 700)"); until(lambda: not pg.evaluate("document.documentElement.classList.contains('ix-hide')"), 3000); settle(pg)
                    r = rect(pg, '#ix-bar')
                    check('%s: scrolling up brings it back' % L, not pg.evaluate("document.documentElement.classList.contains('ix-hide')") and 0 <= r['y'] <= 9, r)
                    if not phone:
                        pg.evaluate("window.scrollTo(0, 1500)"); until(lambda: pg.evaluate("document.documentElement.classList.contains('ix-hide')"), 3000); settle(pg)
                        pg.keyboard.press('/'); until(lambda: not pg.evaluate("document.documentElement.classList.contains('ix-hide')") and pg.evaluate("document.activeElement && document.activeElement.id === 'ix-q'"), 3000); settle(pg)
                        check('%s: pressing / shows the bar and puts the cursor in search' % L,
                              not pg.evaluate("document.documentElement.classList.contains('ix-hide')") and pg.evaluate("document.activeElement && document.activeElement.id === 'ix-q'"))
                if nav in ('side', 'dock') and not phone:
                    pg.evaluate("document.documentElement.style.scrollBehavior = 'auto'; document.body.style.minHeight = '4000px'; window.scrollTo(0, 900)"); pg.wait_for_timeout(400)   # on purpose: checks the bar does NOT hide, so give it the time hiding takes
                    check('%s: this style never hides' % L, visible(pg, '#ix-bar .ix-links') and not pg.evaluate("document.documentElement.classList.contains('ix-hide')"))
                check('%s: no page errors' % L, not errs, errs)
                if SHOTS:   # the pages with layouts of their own, for a look by eye
                    for name, path in (('home', '/'), ('tools', '/web/tools/'), ('settings', '/web/settings/#general')):
                        q = ctx.new_page(); q.goto(B + path, wait_until='domcontentloaded'); settle(q)
                        q.screenshot(path=os.path.join(SHOTS, '%s-%s-%s.png' % (nav, size_name, name))); q.close()
                ctx.close()

        # the Backup icon is red while a backup is due, and green again for a day after it is clicked
        # (a new site counts as backed up today, so the browser's clock is moved 3 days on)
        set_nav('top', backupEvery=1)
        ctx = ctx_for(DESK); ctx.add_init_script("(function(){var n=Date.now;Date.now=function(){return n()+3*86400000;};})()"); pg, errs = open_page(ctx)
        due = pg.evaluate("(() => { const b = document.querySelector('#ix-bar [data-ix=backup]'); if (!b || !b.classList.contains('due')) return null; const c = document.createElement('canvas').getContext('2d'); c.fillStyle = getComputedStyle(b.querySelector('svg')).stroke; c.fillRect(0, 0, 1, 1); return [...c.getImageData(0, 0, 1, 1).data].slice(0, 3); })()")   # the color the icon is drawn in
        check('N3 the Backup icon is red while a backup is due', bool(due) and due[0] > 180 and max(due[1:]) < 130, due)
        pg.click('#ix-bar [data-ix=backup]')
        wait_js(pg, "location.pathname.indexOf('/web/settings/') >= 0 && !!document.querySelector('#ix-bar')")
        until(lambda: '#backup' in pg.url and not pg.evaluate("!!document.querySelector('#ix-bar [data-ix=backup].due')"), 5000); settle(pg)
        check('N4 Backup opens Settings > Backup, and the icon is green again', '#backup' in pg.url and not pg.evaluate("!!document.querySelector('#ix-bar [data-ix=backup].due')"), pg.url)
        pg.click('#ix-bar [data-ix=account]'); settle(pg)
        check('N5 the gear opens the Settings page', '/web/settings/' in pg.url, pg.url)
        ctx.close()
        set_nav('top', backupEvery=7)

        # reduced motion: the bar still hides, without sliding
        ctx = ctx_for(DESK, reduced_motion='reduce'); pg, errs = open_page(ctx)
        dur = pg.evaluate("parseFloat(getComputedStyle(document.querySelector('#ix-bar')).transitionDuration)")
        check('N6 with reduced motion the bar does not slide', dur < 0.01, dur)
        ctx.close()
        # a view transition cut short is not a page error; any other rejection still is (1.61.10)
        ctx = ctx_for(DESK); pg, errs = open_page(ctx)
        pg.evaluate("void Promise.reject(new DOMException('Transition was aborted because of invalid state. Page already revealed', 'InvalidStateError'))"); pg.wait_for_timeout(400)
        quiet = list(errs)
        pg.evaluate("void Promise.reject(new Error('a real problem'))"); pg.wait_for_timeout(400)
        check('N7 an aborted page glide is not a page error, but another unhandled rejection still is', not quiet and any('a real problem' in e for e in errs), (quiet, errs))
        # HUB.undo is the one Undo message for Links, Cards and Files (1.61.10): the text, one Undo button, and the action runs once
        ctx = ctx_for(DESK); pg, errs = open_page(ctx)
        pg.evaluate("(() => { window.__undone = 0; HUB.undo('Thing deleted.', () => { window.__undone++; }); })()")
        pg.wait_for_selector('#ix-toast.on .ix-tact', timeout=5000)
        shown = pg.evaluate("[document.getElementById('ix-toast').innerText, document.querySelectorAll('#ix-toast .ix-tact').length, document.querySelector('#ix-toast .ix-tact').textContent.trim()]")
        pg.wait_for_timeout(700); pg.click('#ix-toast .ix-tact'); pg.wait_for_timeout(300)
        check('N8 HUB.undo shows the message with one Undo button, and Undo runs the action once', 'Thing deleted.' in shown[0] and shown[1] == 1 and shown[2] == 'Undo' and pg.evaluate('window.__undone') == 1, shown)
        ctx.close()
        b.close()
finally:
    php.terminate()
print('\n%d/%d passed' % (sum(res), len(res)))
sys.exit(0 if res and all(res) else 1)
