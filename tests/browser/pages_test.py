#!/usr/bin/env python3
"""Every page and every Settings section in a real browser, with demo data: no page error, no broken request, and the Cards Excel export opens.
  python3 tests/browser/pages_test.py build/site-update-X.Y.Z.zip
Needs PHP 8.3+ and Playwright with Chromium (or --browser firefox|webkit); openpyxl is used to read the Excel file when it is installed.
Nothing leaves this computer: every request to another site is blocked."""
import io, json, os, re, shutil, subprocess, sys, tempfile, time, urllib.parse, urllib.request, http.cookiejar, zipfile
from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'lib'))
from helpers import ROOT, SEED, hold, page_errors
from helpers import browser_name, launch, browser_login, CSP_REPORTER, TRACK_REQUESTS, settle, until, wait_js


def host_of(body):
    """The host of the "url" in a visit request's JSON body ('' if there is none): compared exactly, never as a piece of text."""
    try: return urllib.parse.urlsplit(json.loads(body or '{}').get('url', '')).hostname or ''
    except (ValueError, AttributeError): return ''
BROWSER = browser_name()
if len(sys.argv) < 2: sys.exit(__doc__)
ZIP = sys.argv[1]; PORT = 8195; B = 'http://127.0.0.1:%d' % PORT; UA = 'PagesTest/1.0'; PW = 'correct horse battery staple'
D = tempfile.mkdtemp(); zipfile.ZipFile(ZIP).extractall(D)
php = subprocess.Popen(['php', '-S', '127.0.0.1:%d' % PORT, '-t', D], env=dict(os.environ, PHP_CLI_SERVER_WORKERS='6'), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1)
res = []
def check(name, ok, extra=''):
    res.append(bool(ok)); print(('PASS ' if ok else 'FAIL ') + name + ('' if ok or not extra else '  -> ' + str(extra)[:300]))

cj = http.cookiejar.CookieJar(); op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cj))
def grab(pp, host, h):
    """(1.86.17) a resize handle shows only on hover once the page allows moving: hover its card, wait until the handle itself is
    what a click at its middle would hit (a busy computer is slow to get there), then give its box"""
    pp.locator(host).hover()
    wait_js(pp, "(() => { const e = document.querySelector('%s'); if (!e) return false; const r = e.getBoundingClientRect(); if (!r.width) return false;"
                " const x = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return !!x && (x === e || e.contains(x)) && getComputedStyle(e).opacity > 0.5; })()" % h, 8000)
    return pp.locator(h).bounding_box()


def call(a, b=None):
    rq = urllib.request.Request(B + '/web/hub/core/api.php?action=' + a, data=json.dumps(b).encode() if b is not None else None, headers={'User-Agent': UA, 'Content-Type': 'application/json'}, method='POST' if b is not None else 'GET')
    return json.loads(op.open(rq).read())
try:
    call('state')
    code = re.search(r'([A-Z0-9]{4}(?:-[A-Z0-9]{4})+|[A-Z0-9]{8,})', open(D + '/site-data/core/SETUP-CODE.php').read().replace('<?php', '')).group(1)
    check('P1 a new site can be set up', call('setup', {'code': code, 'password': PW}).get('ok'))
    subprocess.run(['php', SEED, D], capture_output=True)
    ver = re.search(r"define\('HUB', '([^']+)'\)", open(D + '/web/hub/core/lib/boot.php').read()).group(1)
    cookies = [{'name': c.name, 'value': c.value, 'url': B + '/'} for c in cj]
    panes = re.findall(r"\['([a-z]+)', '[A-Z][^']*', ICON", open(D + '/web/hub/docs/src/hub/core/shell-admin.src.js', encoding='utf-8').read())
    with sync_playwright() as p:
        b = launch(p, BROWSER); print('browser: %s %s' % (BROWSER, b.version))
        ctx = b.new_context(user_agent=UA, accept_downloads=True, viewport={'width': 1280, 'height': 860})
        ctx.add_init_script("try{localStorage.setItem('ix-seen-ver','%s')}catch(e){}" % ver)
        ctx.add_init_script(CSP_REPORTER)
        ctx.add_init_script(TRACK_REQUESTS)
        # PHP's test server ignores .htaccess, so each page gets the security policy Apache would send, read from its own .htaccess
        CSP = {}
        for app in ('links', 'info', 'cards', 'tasks', 'tools', 'settings'):
            m = re.search(r'Header (?:always )?set Content-Security-Policy "([^"]+)"', open(D + '/web/%s/.htaccess' % app).read()) if os.path.isfile(D + '/web/%s/.htaccess' % app) else None
            if m: CSP['/web/%s/' % app] = m.group(1)
        def handle(r):
            u = r.request.url
            if not (u.startswith(B) or u.startswith(('data:', 'blob:'))): return r.abort()
            path = u[len(B):].split('#')[0].split('?')[0]
            # WebKit fails the requests of a page that Playwright fetched and handed over (seen in CI: P6 failed, P7 passed),
            # so there each page keeps only its own <meta> policy; Chromium, Firefox and the Apache job check the headers.
            if BROWSER != 'webkit' and r.request.resource_type == 'document' and path in CSP:
                resp = r.fetch(); h = dict(resp.headers); h['content-security-policy'] = CSP[path]; return r.fulfill(response=resp, headers=h)
            r.continue_()
        ctx.route('**/*', handle)
        pg = ctx.new_page(); errs = []; bad = []
        why = browser_login(pg, B, PW)
        check('P0 the browser logs in through the login dialog', why == '', why)
        page_errors(pg, errs)   # leaves out WebKit's report of a request cut off by a page change (helpers.cancelled_by_navigation)
        refused = []; tools_main = set()
        pg.on('console', lambda m: refused.append(m.text[:160]) if m.type in ('error', 'warning') and ('Content Security Policy' in m.text or 'Content-Security-Policy' in m.text or 'Refused to' in m.text or 'React error' in m.text) else None)
        pg.on('request', lambda r: tools_main.add(r.url.replace(B, '')) if '/tools/assets/app-' in r.url and r.url.split('?')[0].endswith('.js') else None)
        pg.on('response', lambda r: bad.append((r.status, r.url.replace(B, ''))) if r.url.startswith(B) and r.status >= 400 else None)
        problems = []; noicon = []
        for name, url in [('Home', '/'), ('Links', '/web/links/'), ('Info', '/web/info/'), ('Cards', '/web/cards/'), ('Tasks', '/web/tasks/'), ('Tools', '/web/tools/'), ('Tools: a tool', '/web/tools/#/tool/image-resize')] + [('Settings ' + s, '/web/settings/#' + s) for s in panes]:
            errs.clear(); bad.clear()
            pg.goto(B + url, wait_until='domcontentloaded'); settle(pg)   # every request of the page has answered
            if errs or bad: problems.append((name, errs[:1], bad[:2]))
            ic = pg.evaluate("(document.querySelector('link[rel~=icon]') || {}).href || ''")
            if not ic.endswith(('/brand/favicon-64.png', '/brand/logo-192.png')) and '/media/' not in ic: noicon.append((name, ic[:60]))
        check('P2 every page and all %d Settings sections load with no page error and no broken request' % len(panes), len(panes) >= 8 and not problems, problems)
        check('P9 every page, Tools included, shows the site logo as its tab icon', not noicon, noicon)
        check('P4 with the real security policies, nothing is refused and React reports no error', len(CSP) >= 5 and not refused, (len(CSP), refused[:3]))
        check('P5 Tools loads its main file once', len(tools_main) == 1, sorted(tools_main))
        pg.goto(B + '/web/cards/'); until(lambda: pg.evaluate("!!(window.HUB && HUB.isAdmin && HUB.isAdmin())"), 10000)
        admin = pg.evaluate("!!(window.HUB && HUB.isAdmin && HUB.isAdmin())")
        diag = '' if admin else (
            [(c['name'], c['domain'], c['path'], c.get('sameSite'), c.get('secure'), c.get('expires')) for c in ctx.cookies()],
            pg.evaluate("fetch('../hub/core/api.php?action=state', {credentials: 'same-origin'}).then(r => r.json()).then(j => ({admin: j.admin}), e => String(e))"))
        check('P6 the browser is logged in (the login cookie was accepted)', admin, diag)
        # P7: the same, in a context without the test's request routing (the routing hands each page to the browser with its
        # security policy added). If P7 passes where P6 fails, the difference is in the routing, not in the site.
        c7 = b.new_context(user_agent=UA, viewport={'width': 1280, 'height': 860}); c7.add_init_script(TRACK_REQUESTS); p7 = c7.new_page()
        why7 = browser_login(p7, B, PW); p7.goto(B + '/web/cards/'); until(lambda: p7.evaluate("!!(window.HUB && HUB.isAdmin && HUB.isAdmin())"), 10000)
        check('P7 logged in on a second page without the test routing', p7.evaluate("!!(window.HUB && HUB.isAdmin && HUB.isAdmin())"), why7)
        c7.close()
        # P8: Text Sizes now opens from each page's own settings dialog, and is no longer its own item in the pencil menu
        p8 = []
        for app, dlg, btn, done in (('links', 'setDlg', 'sTextBtn', "document.getElementById('textDlg').open"),
                                    ('info', 'setdlg', 'setsizes', "!!document.querySelector('#ix-dlg.open #ix-tzs')"),
                                    ('cards', 'tdlg', 'tsizes', "!!document.querySelector('#ix-dlg.open #ix-tzs')")):
            pg.goto(B + '/web/%s/' % app, wait_until='domcontentloaded'); until(lambda: pg.evaluate("document.querySelectorAll('[data-hub=item]').length > 0"), 10000); settle(pg)
            item = pg.evaluate("document.querySelectorAll('[data-hub=item][data-hub-label=\"Text Sizes\"]').length")
            pg.evaluate("document.getElementById('%s').showModal(); document.getElementById('%s').click()" % (dlg, btn))
            until(lambda: pg.evaluate(done) and not pg.evaluate("document.getElementById('%s').open" % dlg), 5000)
            ok = pg.evaluate(done) and not pg.evaluate("document.getElementById('%s').open" % dlg)
            if item or not ok: p8.append((app, item, ok))
        check('P8 Text Sizes opens from the Settings dialog of Links, Info and Cards (and is not a separate pencil-menu item)', not p8, p8)
        data = b''
        try:
            with pg.expect_download(timeout=20000) as dl: pg.evaluate("document.querySelector('[data-a=xlsx]').click()")
            data = open(dl.value.path(), 'rb').read()
        except Exception as e:
            check('P3 Cards exports a file (no download came)', False, str(e)[:120])
        try:
            import openpyxl
            if not data: raise ValueError('no file')
            wb = openpyxl.load_workbook(io.BytesIO(data)); ws = wb['Cards']; hdr = [c.value for c in ws[1]]
            ok = 'Limit' in hdr and isinstance(ws.cell(2, hdr.index('Limit') + 1).value, (int, float)) and '₹' in ws.cell(2, hdr.index('Limit') + 1).number_format
            detail = (wb.sheetnames, hdr[:5])
        except ValueError:
            ok = False; detail = 'no file'
        except ImportError:
            z = zipfile.ZipFile(io.BytesIO(data)); ok = 'xl/worksheets/sheet1.xml' in z.namelist(); detail = z.namelist()
        check('P3 Cards exports a real Excel file with numbers and the money format', data[:2] == b'PK' and ok, detail)
        # P10-P16: the 1.48.5 Cards page (Table or By Holder sections, four total boxes, holder chips) and the tidied pencil menus
        def items(app):
            pg.goto(B + '/web/%s/' % app, wait_until='domcontentloaded'); until(lambda: pg.evaluate("document.querySelectorAll('[data-hub=item]').length > 0"), 10000); settle(pg)
            return pg.evaluate("[...document.querySelectorAll('[data-hub=item]')].map((e, i) => [+(e.dataset.hubOrder || 0), i, e.dataset.hubLabel]).sort((x, y) => x[0] - y[0] || x[1] - y[1]).map(x => x[2])")
        want = {'links': ['Colors', 'Fetch Icons', 'Import and Export', 'Links Settings'], 'info': ['PDF or Text', 'Info Settings'],
                'tasks': ['Add Task', 'Spreadsheet (CSV)', 'Calendar File (.ics)', 'PDF', 'Tasks Settings'],
                'cards': ['Add Card', 'Holders', 'Banks', 'PDF', 'Excel (.xlsx)', 'Cards Settings']}
        got = {k: items(k) for k in want}
        check('P10 the pencil menus: Links (Colors, Fetch Icons, Import Bookmarks, Links Settings), Info, Tasks and Cards name their own settings', got == want, got)
        pg.goto(B + '/web/cards/', wait_until='domcontentloaded'); pg.evaluate("localStorage.removeItem('cards-view'); localStorage.removeItem('cards-fold')")
        pg.reload(wait_until='domcontentloaded'); pg.wait_for_selector('#list .row.item', timeout=15000)
        grp = lambda: pg.evaluate("[...document.querySelectorAll('#list .grp .gn')].map(e => e.textContent)")
        rows = lambda: pg.evaluate("document.querySelectorAll('#list .row.item').length")
        stat = lambda: pg.evaluate("[...document.querySelectorAll('#stats .stat')].map(e => e.querySelector('b').textContent + '=' + e.querySelector('small').textContent)")
        pg.wait_for_timeout(800)   # (1.65.0) the box numbers roll up for 0.6 s when the page opens
        first = (len(grp()), rows(), pg.evaluate("getComputedStyle(document.querySelector('#list .row.item .co')).display"), stat())
        check('P11 Cards opens as the Table (every card, with a Holder column) under one slim summary (cards, total limit, charges a year, what expires soon); the first chip is All, with its number',
              first[:3] == (0, 9, 'block') and first[3][:3] == ['9 Cards=7 credit, 2 debit', '₹16,90,000=Total limit', '₹8,499 a Year=4 with a fee, 5 free'] and first[3][3].startswith('1 Expiring Soon=Fuel Saver, ') and pg.evaluate("document.querySelector('#fchips [data-h=All]').textContent") == 'All9'
              and pg.evaluate("document.querySelector('#fview [aria-pressed=true]').textContent") == 'Table', first)
        pg.click('#fview [data-v=holder]'); until(lambda: len(grp()) > 0, 5000)
        check('P12 By Holder: one section per holder with its totals, and the choice is kept',
              grp() == ['Alex', 'Sam', 'Jordan'] and rows() == 9 and pg.evaluate("document.querySelector('#list .grp .gh').textContent.includes('4 cards')") and pg.evaluate("localStorage.getItem('cards-view')") == 'holder', grp())
        pg.click('#list .gh[data-fold="Jordan"]'); until(lambda: rows() < 9, 5000); folded = rows()
        pg.reload(wait_until='domcontentloaded'); pg.wait_for_selector('#list .row.item', timeout=15000)
        check('P13 a holder section folds, and stays folded (and By Holder stays on) after a reload', folded == 7 and rows() == 7 and len(grp()) == 3, (folded, rows()))
        pg.click('#list .gh[data-fold="Jordan"]'); pg.click('#fview [data-v=list]'); until(lambda: not grp() and rows() == 9, 5000)
        pg.click('#fchips [data-h="Sam"]'); until(lambda: rows() < 9, 5000)
        sam = (rows(), stat()[0], pg.evaluate("!document.getElementById('fclear').hidden"))
        pg.click('#fclear'); until(lambda: rows() == 9, 5000)
        check('P16 a holder chip filters to that holder (the summary follows), and Clear brings every card back', sam == (3, '3 Cards=2 credit, 1 debit', True) and rows() == 9, sam)
        pg.click('#list .row.item[data-id] .cn small'); until(lambda: pg.evaluate("document.getElementById('dlg').open"), 5000)
        opened = pg.evaluate("document.getElementById('dlg').open"); pg.evaluate("document.getElementById('dlg').close()")
        pg.evaluate("document.getElementById('tdlg').showModal()"); pg.click('#tcols'); until(lambda: pg.evaluate("document.getElementById('odlg').open && document.querySelectorAll('#olist .orow').length > 0"), 5000)
        cols = pg.evaluate("document.getElementById('odlg').open && document.querySelectorAll('#olist .orow').length"); pg.evaluate("document.getElementById('odlg').close()")
        check('P14 clicking a card row opens Edit Card, and Cards Settings opens Column Order', opened and cols == 11, (opened, cols))
        # (1.89.2) the row opens by keyboard too, each bank keeps one colour, and Wallet draws the same cards
        kb = pg.evaluate("(() => { document.querySelector('#list .rowedit').focus(); document.activeElement.click(); const o = document.getElementById('dlg').open; document.getElementById('dlg').close(); return o; })()")
        faces = pg.evaluate("(() => { const m = {}; for (const r of document.querySelectorAll('#list .row.item')) { const b = r.querySelector('small').textContent.split(' · ')[0], c = r.querySelector('.pic').style.getPropertyValue('--b'); (m[b] = m[b] || new Set()).add(c); } const v = Object.values(m); return [v.length, v.every(s => s.size === 1), new Set(v.map(s => [...s][0])).size]; })()")
        pg.click('#fview [data-v=wallet]'); until(lambda: pg.evaluate("document.querySelectorAll('#list .wcard').length") == 9, 5000)
        wal = pg.evaluate("[document.querySelectorAll('#list .row').length, localStorage.getItem('cards-view'), document.querySelector('.wcard').innerText.replace(/\\s+/g, ' ')]")
        pg.fill('#fq', 'Fuel'); until(lambda: pg.evaluate("document.querySelectorAll('#list .wcard').length") == 1, 5000); wf = pg.evaluate("[...document.querySelectorAll('#list .wcard .wn')].map(e => e.textContent)"); pg.click('#fclear')
        until(lambda: pg.evaluate("document.querySelectorAll('#list .wcard').length") == 9, 5000); pg.click('#list .wcard'); until(lambda: pg.evaluate("document.getElementById('dlg').open"), 5000)
        wo = pg.evaluate("document.getElementById('dlg').open"); pg.evaluate("document.getElementById('dlg').close()")
        check('P15b (1.89.2) Cards: the row button opens the card, a bank has one colour of its own, and Wallet draws every card (search works, a press opens it, the choice is kept)',
              kb and faces[1] and faces[0] == faces[2] and wal[0] == 0 and wal[1] == 'wallet' and 'Everyday Rewards' in wal[2] and '2,50,000' in wal[2] and wf == ['Fuel Saver'] and wo, (kb, faces, wal, wf, wo))
        pg.click('#fview [data-v=list]'); until(lambda: rows() == 9, 5000)
        # (1.89.2) the Information box is gone; text somebody still has in it is offered to copy and is deleted only by a hold, with Undo
        none = pg.evaluate("[document.getElementById('oldnote').hidden, document.body.innerText.includes('Information'), document.getElementById('sync').offsetHeight]")
        pg.evaluate("NOTES = 'my old words'; persist()"); wait_js(pg, "document.getElementById('sync').textContent.indexOf('Saved') === 0", 10000)
        pg.reload(wait_until='domcontentloaded'); pg.wait_for_selector('#list .row.item', timeout=15000); wait_js(pg, "!document.getElementById('oldnote').hidden", 5000)
        pg.click('#ondel'); settle(pg); kept = pg.evaluate("[!document.getElementById('oldnote').hidden, NOTES]")
        hold(pg, '#ondel'); wait_js(pg, "document.getElementById('oldnote').hidden", 5000); wait_js(pg, "!!document.querySelector('#ix-toast.on .ix-tact')", 5000); gone = pg.evaluate("NOTES")
        pg.evaluate("document.querySelector('#ix-toast .ix-tact').click()"); wait_js(pg, "!document.getElementById('oldnote').hidden", 5000); back = pg.evaluate("NOTES")
        pg.evaluate("NOTES = ''; document.getElementById('oldnote').hidden = true; persist()"); wait_js(pg, "document.getElementById('sync').textContent.indexOf('Saved') === 0", 10000)
        check('P15c (1.89.2) Cards has no Information box and no "Saved to your server" line; text left in the old box is offered to copy, a short press does not delete it, a hold does, and Undo brings it back',
              none == [True, False, 0] and kept == [True, 'my old words'] and gone == '' and back == 'my old words', (none, kept, gone, back))
        pctx = b.new_context(user_agent=UA, viewport={'width': 390, 'height': 844}); pctx.add_cookies(cookies); pctx.add_init_script("try{localStorage.setItem('ix-seen-ver','%s')}catch(e){}" % ver)
        pctx.route('**/*', handle); pp = pctx.new_page(); pp.goto(B + '/web/cards/', wait_until='domcontentloaded'); pp.wait_for_selector('#list .row.item', timeout=15000)
        ph = pp.evaluate("({sw: document.documentElement.scrollWidth - innerWidth, head: getComputedStyle(document.querySelector('#list .row.head')).display, tall: Math.max(...[...document.querySelectorAll('#list .row.item')].map(r => r.getBoundingClientRect().height))})")
        check('P15 Cards on a phone: nothing scrolls sideways, no column headings, and each card takes two short lines', ph['sw'] <= 1 and ph['head'] == 'none' and ph['tall'] < 80, ph)
        pp.click('#fmore'); wait_js(pp, "!document.getElementById('fx').hidden", 5000); fs = pp.evaluate("[document.getElementById('sortSel').offsetHeight > 0, document.documentElement.scrollWidth <= innerWidth]")
        pp.click('#fview [data-v=wallet]'); pp.wait_for_selector('.wcard', timeout=5000); fs.append(pp.evaluate("document.documentElement.scrollWidth <= innerWidth"))
        check('P15d (1.89.2) Cards on a phone: Sort is inside Filters, and neither Filters nor Wallet is wider than the screen', fs == [True, True, True], fs)
        # (1.89.2) Tasks: a list's number is the number of tasks it opens with; one add box, whose words go into the full form; search and add are buttons on a phone
        pp.goto(B + '/web/tasks/', wait_until='domcontentloaded'); wait_js(pp, "!!(window.HUB && HUB.isAdmin()) && !!document.querySelector('#stats [data-s=all]')", 20000); settle(pp)
        pp.evaluate("""(async () => { const d = n => { const x = new Date(todayS() + 'T12:00:00Z'); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
            for (const [n, k] of [['Late one', -3], ['Now one', 0], ['Soon one', 3], ['Far one', 45]]) { document.getElementById('qadd').value = n + ' ' + d(k); document.getElementById('qaf').requestSubmit(); } })()""")
        wait_js(pp, "document.querySelectorAll('#list .row').length >= 4", 10000); settle(pp)
        nums = pp.evaluate("['today', 'late', 'week', 'month', 'paused', 'all'].map(k => { const b = document.querySelector('#stats [data-s=' + k + ']'), n = +b.querySelector('.n').textContent; b.click(); return [k, n, document.querySelectorAll('#list .row').length]; })")
        boxed = pp.evaluate("[...document.querySelectorAll('#list .row')].every(r => r.closest('.tbx')) && document.querySelectorAll('#list .gh').length === document.querySelectorAll('#list .tbx').length")
        hid = pp.evaluate("[document.getElementById('q').offsetHeight, document.getElementById('qadd').offsetHeight]")
        pp.click('#sbtn'); s1 = pp.evaluate("document.activeElement.id"); pp.click('#sbtn'); pp.click('#addp'); s2 = pp.evaluate("document.activeElement.id")
        pp.fill('#qadd', 'Water bill 300 monthly'); pp.click('#add'); wait_js(pp, "document.getElementById('dlg').open", 5000)
        form = pp.evaluate("[...document.querySelectorAll('#dlg input')].map(i => i.value).filter(v => v === 'Water bill' || v === '300')"); pp.keyboard.press('Escape')
        check('P15e (1.89.2) Tasks: every list shows the number of tasks it opens with, and each group is one box', nums[-1][1] >= 4 and all(a == c for _, a, c in nums) and boxed, (nums, boxed))
        check('P15f (1.89.2) Tasks on a phone: search and the add box open from their buttons, and More Options carries the typed words into the full form', hid == [0, 0] and (s1, s2) == ('q', 'qadd') and sorted(form) == ['300', 'Water bill'], (hid, s1, s2, form))
        pctx.close()
        # P17: Home no longer has a Welcome Text (removed in 1.74.0): nothing fades in, the clock is there at once, and Home Settings has no such field
        wctx = b.new_context(user_agent=UA, viewport={'width': 1280, 'height': 800}); wctx.add_cookies(cookies); wctx.route('**/*', handle)
        wp = wctx.new_page(); wp.goto(B + '/', wait_until='domcontentloaded'); wp.wait_for_selector('.stage', state='attached', timeout=10000)
        w1 = wp.evaluate("[!!document.getElementById('welcome'), !!document.getElementById('sWelcome'), document.documentElement.classList.contains('hl-welcome'), getComputedStyle(document.querySelector('.stage')).opacity, window.PUB.welcome === undefined]")
        check('P17 Home has no Welcome Text: no words fade in, the clock shows at once, and Home Settings has no such field', w1 == [False, False, False, '1', True], w1)
        until(lambda: wp.evaluate("!!document.querySelector('#bg .on')"), 15000)   # the background fades in a moment after the page starts (slower in WebKit)
        bgnow = wp.evaluate("(() => { const n = document.querySelector('#bg .on'); return n ? (n.currentSrc || n.src) : '' })()")
        check('P18 a new site shows the Starter theme (its own pictures, nothing downloaded from other sites)', '/web/home/starter/' in bgnow and not wp.evaluate("window.PUB.bg.photos.length") and wp.evaluate("window.PUB.bg.theme") == 'starter', bgnow)
        check('P19 Home names its own settings Home Settings (pencil menu and window), and has the theme editor and Import', wp.evaluate("!!document.querySelector('[data-hub=item][data-hub-label=\"Home Settings\"]') && document.querySelector('#settingsSheet h2').textContent === 'Home Settings' && !!document.getElementById('themeSheet') && !!document.getElementById('themeFile')"))
        wctx.close()
        # P20-P28: Home's widgets (1.51). Logged in: the Glass Dock, Quick Add, Done, Settings > Widgets, the Scratch Pad, Recent Tools,
        # the calendar. A visitor gets the clock only, and none of the widgets' data. Home never asks another site for anything.
        hctx = b.new_context(user_agent=UA, viewport={'width': 1280, 'height': 800}); hctx.add_cookies(cookies); hctx.route('**/*', handle)
        hctx.add_init_script("try{sessionStorage.setItem('hl-welcomed','1');localStorage.setItem('tools.v3',JSON.stringify({recent:['pdf-merge','qr-generator','gone-tool']}))}catch(e){}")
        hctx.add_init_script(TRACK_REQUESTS)
        outside = []; herr = []
        hctx.on('request', lambda r: outside.append(r.url) if not r.url.startswith((B, 'data:', 'blob:')) else None)
        hp = hctx.new_page(); page_errors(hp, herr)
        hp.goto(B + '/web/home/', wait_until='domcontentloaded'); until(lambda: hp.evaluate("document.querySelectorAll('#wDock .wdb').length > 0"), 10000); settle(hp)
        dock = hp.evaluate("[...document.querySelectorAll('#wDock .wdb')].map(b => b.dataset.w)")
        check('P20 logged in, Home shows the clock and the Glass Dock with the six widgets that are on at first (Scratch Pad, World Clock and Weather are off)',
              dock == ['today', 'countdown', 'note', 'tools', 'calendar', 'quote'] and hp.evaluate("!document.getElementById('clock').hidden && /\\d/.test(document.getElementById('time').textContent) && !document.getElementById('wDock').hidden && document.getElementById('wCards').hidden"), dock)
        glass = hp.evaluate("[...document.querySelectorAll('.corner button')].filter(b => getComputedStyle(b).display !== 'none').map(b => { const c = getComputedStyle(b); return [b.getAttribute('aria-label') || b.textContent, c.backgroundImage.includes('gradient') && (c.backdropFilter || c.webkitBackdropFilter || 'none') !== 'none'] })")
        check('P20b the corner buttons, the site menu (gear) included, are glass like the widgets (not a plain white button)', len(glass) >= 2 and all(g[1] for g in glass) and any(g[0] == 'Menu' for g in glass), glass)
        t1 = hp.evaluate("document.getElementById('time').textContent"); until(lambda: hp.evaluate("document.getElementById('time').textContent") != t1, 4000); t2 = hp.evaluate("document.getElementById('time').textContent")
        check('P20d (1.79.9) the Home clock shows seconds and ticks', len(t1.split(':')) == 3 and t1 != t2, (t1, t2))
        hp.click('.corner button[aria-label="Menu"]'); hp.wait_for_selector('#ix-pop', timeout=5000)
        hs = hp.evaluate("(() => { const b = [...document.querySelectorAll('#ix-pop button')].find(x => /Home Settings/.test(x.textContent)); return b ? [b.querySelector('svg').style.color, !!b.querySelector('svg path[d^=\"M3 10\"]')] : null; })()")
        check('P20c (1.79.9) Home Settings in the start page menu wears the Home colour and icon, like every other page', bool(hs) and hs[0] != '' and hs[1], hs)
        hp.keyboard.press('Escape'); hp.evaluate("document.getElementById('ix-pop') && document.getElementById('ix-pop').remove()")
        hp.click('#wDock [data-w=today]'); hp.wait_for_selector('#wQa', timeout=5000)
        hp.fill('#wQa', 'Pay the gardener today'); hp.press('#wQa', 'Enter')
        rows = lambda: hp.evaluate("[...document.querySelectorAll('#wBody .wrow .wr-n')].map(e => e.textContent)")
        until(lambda: 'Pay the gardener' in rows(), 10000); settle(hp)
        tasks = lambda: hp.evaluate("fetch('../tasks/api.php', {credentials: 'same-origin'}).then(r => r.json()).then(j => j.tasks.map(t => [t.name, t.status]))")
        check('P21 Quick Add in Today adds the task (read like Telegram\'s /add) and it shows in the list', ['Pay the gardener', 'active'] in tasks() and hp.evaluate("document.getElementById('wQa').value") == '', rows())
        # (1.86.17) the Today list can be redrawn by a save reply just as WebKit clicks: wait for a still row, and try the click again if it was swapped
        for _ in range(3):
            settle(hp); wait_js(hp, "(() => { const r = [...document.querySelectorAll('#wBody .wrow')].find(x => /Pay the gardener/.test(x.textContent)); const i = r && r.querySelector('input'); if (!i) return false; const b = i.getBoundingClientRect(), e = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2); return !!e && (e === i || r.contains(e)); })()", 8000, fresh=False)
            try: hp.click('#wBody .wrow:has-text("Pay the gardener") input', timeout=4000); break
            except Exception: pass
        until(lambda: 'Pay the gardener' not in rows(), 10000); settle(hp)
        check('P22 ticking it in Today marks it done in Tasks', ['Pay the gardener', 'done'] in tasks(), tasks())
        hp.click('#wDock [data-w=calendar]'); hp.wait_for_selector('#wBody .wcal', timeout=5000)
        cal = hp.evaluate("(() => { const tz = (window.HUB && HUB.state && HUB.state().tz) || 'Asia/Kolkata', p = new Intl.DateTimeFormat('en-CA', { timeZone: tz }).format(new Date()).split('-').map(Number), n = new Date(p[0], p[1], 0).getDate();   /* the widget counts in the site's time zone, which is already in the next month for hours of the last day */ return [document.querySelectorAll('#wBody .wcal-d').length === n, document.querySelectorAll('#wBody .wcal-d.now').length] })()")
        hp.click('#wBody [data-cal=\"1\"]'); nxt = hp.evaluate("document.querySelectorAll('#wBody .wcal-d.now').length")
        check('P23 Month Calendar shows every day of the month with today marked, and moves to the next month', cal == [True, 1] and nxt == 0, (cal, nxt))
        hp.click('#wDock [data-w=tools]'); hp.wait_for_selector('#wBody .wtools a, #wBody .wmsg', timeout=5000); settle(hp)
        tl = hp.evaluate("[...document.querySelectorAll('#wBody .wtools a')].map(a => [a.textContent, a.getAttribute('href')])")
        check('P24 Recent Tools lists the tools used in this browser by name (a tool that no longer exists is left out), each opening in Tools',
              tl == [['Merge PDF', '../tools/#/tool/pdf-merge'], ['QR Code Generator', '../tools/#/tool/qr-generator']], tl)
        hp.keyboard.press('Escape'); until(lambda: hp.evaluate("document.getElementById('wPanel').hidden"), 3000)
        # Settings > Widgets: Glance and Expand, the Scratch Pad on, a countdown and a pinned note from Info
        hp.evaluate("document.getElementById('editBtn').click()"); hp.wait_for_selector('#ix-ebar:not([hidden])', timeout=10000)
        pill = hp.evaluate("[...document.querySelectorAll('#ix-ebar .ix-eb')].map(b => b.getAttribute('aria-label'))")
        menu = hp.evaluate("[...document.querySelectorAll('[data-hub=item][data-hub-main]')].map(e => e.dataset.hubLabel)")
        check('P36 editing shows the shared edit bar: Background, Widgets, Import and Export, Home Settings and Done (no Log Out); the menu offers only Home Settings for this page',
              pill == ['Background', 'Widgets', 'Import and Export', 'Home Settings', 'Done'] and menu == ['Home Settings'] and not hp.evaluate("!!document.getElementById('logoutBtn')"), (pill, menu))
        hp.click('#ix-ebar [data-tip="Home Settings"]'); hp.wait_for_selector('#settingsSheet[open]', timeout=5000)
        hs = hp.evaluate("[!!document.querySelector('#settingsSheet #sHomeBar'), document.querySelector('#settingsSheet').textContent.includes('Show the Bar on the Home Page'), !document.querySelector('#settingsSheet #wStyle')]")
        check('P37 Home Settings has Show the Bar on the Home Page, and the widgets are no longer in it', hs == [True, True, True], hs)
        hp.evaluate("document.getElementById('settingsSheet').close()")
        hp.click('#ix-ebar [data-tip="Widgets"]'); hp.wait_for_selector('#widgetsSheet[open]', timeout=5000); hp.evaluate("document.querySelectorAll('.wfold').forEach(d => d.open = true)")
        until(lambda: hp.evaluate("document.querySelectorAll('#wNote optgroup').length > 0"), 10000)
        hp.click('#wStyle [data-v=glance]'); hp.check('#wList [data-wl=pad]')
        # (1.83.3) Card Look shows a live preview that follows the choices, and the quick color dots set the accent
        pv0 = hp.evaluate("(() => { const c = document.querySelector('#wPv .wcard'); return !!c && getComputedStyle(c).display !== 'none' && c.getBoundingClientRect().width > 60; })()")
        hp.evaluate("document.querySelector('#wCorner [data-v=square]').click(); document.querySelector('#wTint [data-v=light]').click(); document.querySelector('.wpick[data-for=wAccent] .ix-apk [data-c=\"#f472b6\"]').click()")
        pv1 = until(lambda: hp.evaluate("(() => { const c = getComputedStyle(document.querySelector('#wPv .wcard')); return document.body.dataset.wcorner === 'square' && document.body.dataset.wtint === 'light' && parseFloat(c.borderTopLeftRadius) < 8 && document.getElementById('wAccent').value === '#f472b6'; })()"), 4000)
        hp.evaluate("document.querySelector('#wCorner [data-v=round]').click(); document.querySelector('#wTint [data-v=glass]').click(); document.getElementById('wAccentReset').click()")
        check('P41i (1.83.3) the Card Look preview shows cards that follow the style and corners you pick (a square light card is less round), and a color from the picker sets the accent', pv0 and pv1, (pv0, pv1))
        hp.fill('#wCdName', 'Lakeside Weekend'); hp.fill('#wCdDate', hp.evaluate("(() => { const tz = (window.HUB && HUB.state && HUB.state().tz) || 'Asia/Kolkata'; const d = new Date(new Intl.DateTimeFormat('en-CA', { timeZone:tz }).format(new Date()) + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + 12); return d.toISOString().slice(0, 10); })()"))   # 12 days from today in the site's time zone (not this computer's)
        note = hp.evaluate("(() => { const o = document.querySelector('#wNote optgroup option'); document.getElementById('wNote').value = o.value; return o.textContent })()")
        enc = hp.evaluate("[...document.querySelectorAll('#wNote optgroup')].map(g => g.label)")
        hp.click('#wList [data-wmove=\"5\"][data-by=\"-1\"]')   # Scratch Pad one up
        hp.check('#wList [data-wl=worldclock]'); hp.check('#wList [data-wl=weather]')
        # (1.84.3) the list is in four groups, a widget's own settings show only while it is on, the open fold is remembered, and Show Grid and Handles draws the grid
        wg = hp.evaluate("[[...document.querySelectorAll('#wList .wl-gh')].map(h => h.textContent), [...document.querySelectorAll('#wDetails [data-wf]')].filter(r => !r.hidden).map(r => r.dataset.wf)]")
        hp.uncheck('#wList [data-wl=countdown]'); off1 = hp.evaluate("document.querySelector('#wDetails [data-wf=countdown]').hidden && getComputedStyle(document.querySelector('#wDetails [data-wf=countdown]')).display === 'none'"); hp.check('#wList [data-wl=countdown]')
        wb = hp.evaluate("[document.querySelectorAll('#widgetsSheet .wfolds > details.wfold').length, document.querySelectorAll('#widgetsSheet details.wfold').length]")
        check('P25c (1.86.4) Widgets: Widget Details, Layout and Card Look are one box under More Choices', wb == [3, 3], wb)
        # (1.86.17) every row of the Widgets window has its own icon: no grey placeholder, no padlock on the clock rows; the widget list rows have one too, with the switch on the right, and clicking the name still switches the widget
        GREY, LOCK = 'M4 7h10M18 7h2', 'M5 11h14v10H5z'
        wt = hp.evaluate("[...document.querySelectorAll('#widgetsSheet .g-row, #bgSheet .g-row')].map(r => { const p = r.querySelector(':scope > .ix-rt path'); return [r.textContent.trim().slice(0, 24), p ? p.getAttribute('d').slice(0, 14) : 'NONE']; })")
        bad = [t for t in wt if t[1] in ('NONE', GREY) or ('lock' in t[0].lower() and t[1] == LOCK)]
        wr = hp.evaluate("(() => { const r = document.querySelector('#wList .wl-row'); return [...r.children].map(e => e.classList[0] || e.tagName.toLowerCase()); })()")
        was = hp.evaluate("document.querySelector('#wList [data-wl=pad]').checked")
        lab = hp.locator('#wList label[for=wl-pad]')
        if lab.count(): lab.click(); now = hp.evaluate("document.querySelector('#wList [data-wl=pad]').checked"); lab.click()
        else: now = was
        check('P25e (1.86.17) Widgets and Background: every row has its own icon (no grey placeholder, no padlock on Show the Clock, Clock Position or World Clock); a widget row is icon, name, arrows, switch; its name switches it',
              len(wt) > 30 and not bad and wr == ['ix-rt', 'g-label', 'wl-mv', 'switch'] and now != was, (len(wt), bad, wr, was, now))
        hp.click('#widgetsSheet .wfold:nth-of-type(2) > summary'); f1 = hp.evaluate("localStorage.getItem('hl-wfold')"); hp.click('#widgetsSheet .wfold:nth-of-type(2) > summary'); f2 = hp.evaluate("localStorage.getItem('hl-wfold')")
        hp.check('#wGrid'); g1 = hp.evaluate("(() => { const b = document.body, e = b.classList.contains('editing'); b.classList.remove('editing'); const r = b.classList.contains('wshowh') && getComputedStyle(b, '::before').backgroundImage.includes('gradient'); if (e) b.classList.add('editing'); return r; })()");  hp.uncheck('#wGrid'); g2 = hp.evaluate("!document.body.classList.contains('wshowh') && getComputedStyle(document.body, '::before').content === 'none'")
        check('P25b (1.84.3) Widgets: the list is in Time, Your Stuff, Tools and Site; a widget\'s own settings hide while it is off; the fold you leave open is remembered; Show Grid and Handles draws the grid',
              wg[0] == ['Time', 'Your Stuff', 'Tools', 'Site'] and wg[1] == ['countdown', 'note', 'worldclock', 'weather'] and off1 and f1 == '' and f2 == '1' and g1 and g2, (wg, off1, f1, f2, g1, g2))
        hp.fill('[data-zt=\"0\"]', 'Mars/Nowhere'); hp.click('#saveWidgets'); until(lambda: 'not a time zone' in hp.evaluate("document.getElementById('ix-toast').textContent"), 5000)
        badzone = hp.evaluate("[document.getElementById('widgetsSheet').open, document.getElementById('ix-toast').textContent]")
        hp.fill('[data-zt=\"0\"]', 'Asia/Tokyo'); hp.fill('[data-zn=\"0\"]', 'Aunt Mei'); hp.fill('#wTown', 'Bengaluru')
        # a forecast already saved on the server, so the test asks Open-Meteo nothing (the server side is tested in home_widgets_test.php)
        subprocess.run(['php', '-r', "require '%s/web/home/lib.php'; write_json(weather_file(), ['key' => 'bengaluru|c', 'town' => 'bengaluru', 'place' => ['name' => 'Bengaluru, Karnataka', 'lat' => 12.97, 'lon' => 77.59], 'saved' => time(), 'data' => ['temp' => 27, 'text' => 'Partly cloudy', 'pic' => 'partly', 'day' => true, 'days' => [['date' => date('Y-m-d'), 'max' => 29, 'min' => 19, 'text' => 'Rain', 'pic' => 'rain']], 'place' => 'Bengaluru, Karnataka', 'unit' => '°C', 'saved' => time()]]);" % D], check=True)
        hp.click('#saveWidgets'); until(lambda: not hp.evaluate("document.getElementById('widgetsSheet').open"), 10000)
        hp.click('#ix-ebar [data-ix-done]'); until(lambda: hp.evaluate("document.querySelectorAll('#wCards .wcard').length") == 9, 10000); settle(hp)
        cards = hp.evaluate("[...document.querySelectorAll('#wCards .wcard')].map(c => [c.dataset.w, c.querySelector('.wc-h span').textContent])")
        check('P25 Settings > Widgets switches to Glance and Expand, turns the Scratch Pad on, moves it, and sets the countdown and the note (no encrypted tab offered)',
              [c[0] for c in cards] == ['today', 'countdown', 'pad', 'note', 'tools', 'calendar', 'quote', 'worldclock', 'weather'] and cards[1][1] == 'Lakeside Weekend' and cards[3][1] == note and hp.evaluate("document.getElementById('wDock').hidden")
              and 'Trip Notes' in enc, (cards, note, enc))
        hp.click('#wCards [data-w=countdown]'); hp.wait_for_selector('#wBody .wcount', timeout=5000)
        check('P26 the countdown opens to the days left', hp.evaluate("document.querySelector('#wBody .wcount b').textContent") == '12', hp.evaluate("document.getElementById('wBody').textContent"))
        live1 = hp.evaluate("document.querySelector('#wBody .wcl').textContent")
        ticked = until(lambda: hp.evaluate("document.querySelector('#wBody .wcl').textContent") != live1, 4000)
        import re as _re
        check('P26b the countdown also counts down live in days, hours, minutes and seconds, and the seconds tick (1.79.0)', bool(_re.fullmatch(r'\d+d \d\dh \d\dm \d\ds', live1)) and ticked and hp.evaluate("document.querySelector('#wBody .wcl').getAttribute('aria-hidden')") == 'true', live1)
        hp.click('#wCards [data-w=pad]'); hp.wait_for_selector('#wPad', timeout=5000)
        hp.fill('#wPad', 'Buy a spare key'); until(lambda: hp.evaluate("document.getElementById('wPadState').textContent") == 'Saved', 10000)
        hp.reload(wait_until='domcontentloaded'); until(lambda: hp.evaluate("document.querySelectorAll('#wCards .wcard').length") == 6, 10000); settle(hp)
        hp.click('#wCards [data-w=pad]'); hp.wait_for_selector('#wPad', timeout=5000)
        check('P27 the Scratch Pad saves by itself and keeps the text after a reload', hp.evaluate("document.getElementById('wPad').value") == 'Buy a spare key')
        check('P32 World Clock: a name that is not a time zone is refused (Settings stays open), a real one shows with its name and time',
              badzone[0] and 'not a time zone' in badzone[1] and hp.evaluate("(() => { const c = document.querySelector('#wCards [data-w=worldclock]'); return c.querySelector('.wc-h span').textContent === 'Aunt Mei' && /\\d:\\d\\d/.test(c.textContent) })()"), badzone)
        hp.click('#wCards [data-w=weather]'); hp.wait_for_selector('#wBody .wwnow', timeout=5000)
        check('P33 Weather, once turned on with a town, shows the forecast your server saved (27°C, Bengaluru) and credits Open-Meteo',
              hp.evaluate("document.querySelector('#wBody .wwnow b').textContent") == '27°C' and 'Bengaluru, Karnataka' in hp.evaluate("document.getElementById('wBody').textContent") and hp.evaluate("!!document.querySelector('#wBody a[href=\"https://open-meteo.com/\"]')"))
        hp.click('#wCards [data-w=quote]'); hp.wait_for_selector('#wQuoteNext', timeout=5000)
        q1 = hp.evaluate("document.querySelector('#wBody blockquote').textContent"); hp.click('#wQuoteNext'); q2 = hp.evaluate("document.querySelector('#wBody blockquote').textContent")
        check('P34 Quote of the Day shows a quote, and Another Quote shows a different one', len(q1) > 5 and q2 != q1 and hp.evaluate("document.activeElement.id") == 'wQuoteNext', (q1, q2))
        hp.evaluate("document.getElementById('editBtn').click()"); hp.wait_for_selector('#ix-ebar:not([hidden])', timeout=10000)
        hp.click('#ix-ebar [data-tip="Widgets"]'); hp.wait_for_selector('#widgetsSheet[open]', timeout=5000); hp.evaluate("document.querySelectorAll('.wfold').forEach(d => d.open = true)")
        hp.uncheck('#wShow'); hp.click('#saveWidgets'); until(lambda: not hp.evaluate("document.getElementById('widgetsSheet').open"), 10000)
        hp.click('#ix-ebar [data-ix-done]'); settle(hp)
        off = hp.evaluate("[document.querySelectorAll('#wCards .wcard, #wDock .wdb').length, document.body.classList.contains('has-widgets'), !document.getElementById('clock').hidden]")
        check('P38 Widgets > Show Widgets off hides every widget (the clock stays)', off == [0, False, True], off)
        hp.evaluate("document.getElementById('editBtn').click()"); hp.wait_for_selector('#ix-ebar:not([hidden])', timeout=10000)
        hp.click('#ix-ebar [data-tip="Widgets"]'); hp.wait_for_selector('#widgetsSheet[open]', timeout=5000); hp.evaluate("document.querySelectorAll('.wfold').forEach(d => d.open = true)"); hp.check('#wShow'); hp.click('#saveWidgets')
        until(lambda: not hp.evaluate("document.getElementById('widgetsSheet').open"), 10000); hp.click('#ix-ebar [data-ix-done]')
        def home_bar(on):
            hp.evaluate("document.getElementById('editBtn').click()"); hp.wait_for_selector('#ix-ebar:not([hidden])', timeout=10000)
            hp.click('#ix-ebar [data-tip="Home Settings"]'); hp.wait_for_selector('#settingsSheet[open]', timeout=5000)
            (hp.check if on else hp.uncheck)('#sHomeBar')
            with hp.expect_navigation(timeout=15000): hp.click('#saveSettings')   # the bar comes or goes with a reload
            until(lambda: hp.evaluate("!!(window.HUB && HUB.state && 'homeBar' in HUB.state())"), 10000); settle(hp)
            return hp.evaluate("[document.documentElement.hasAttribute('data-ix-bar'), HUB.state().homeBar, (r => r.left > innerWidth / 2 && r.bottom > innerHeight / 2 && r.right <= innerWidth)(document.querySelector('.corner').getBoundingClientRect())]")
        bar_on = home_bar(True); bar_off = home_bar(False)
        check('P39 Home Settings > Show the Bar on the Home Page turns the bar on and off (the same setting as in Settings)', bar_on == [True, True, True] and bar_off[:2] == [False, False], (bar_on, bar_off))
        check('P39b (1.80.0) with the bar shown the credit and the refresh button sit at the bottom right, where they were before the bell moved into the bar', bar_on[2], bar_on)
        dt = hp.evaluate("(() => { const d = document.getElementById('date'), t = document.getElementById('time'), r = document.querySelector('.clock').getBoundingClientRect(); return [d && d.textContent, parseFloat(getComputedStyle(t).fontSize), (r.top + r.bottom) / 2 / innerHeight]; })()")
        check('P39c (1.80.3) the Home date reads like "November 15th 2026, Sunday", the clock is a quarter smaller, and the block sits in the middle of the screen', re.match(r'^[A-Z][a-z]+ \d{1,2}(st|nd|rd|th) \d{4}, [A-Z][a-z]+day$', dt[0] or '') and dt[1] <= 75.5 and 0.3 < dt[2] < 0.55, dt)
        hctx.close()
        # P39c: Home opened from a copy of the page that came without the widgets (the phone app) still shows them once the site knows you are logged in
        sc = b.new_context(user_agent=UA, viewport={'width': 1280, 'height': 800}); sc.add_cookies(cookies)
        sc.add_init_script("try{sessionStorage.setItem('hl-welcomed','1')}catch(e){}")
        def no_widgets(route):
            resp = route.fetch(); route.fulfill(response=resp, body=re.sub(r'(window\.PUB = .*?);</script>', r'\1;window.PUB.widgets=null;</script>', resp.text(), count=1, flags=re.S))
        sc.route(re.compile(r'/web/home/(index\.php)?(\?.*)?$'), no_widgets)
        sp = sc.new_page(); sp.goto(B + '/web/home/', wait_until='domcontentloaded')
        got = until(lambda: sp.evaluate("document.querySelectorAll('#wDock [data-w], #wCards [data-w]').length") > 0, 12000)
        check('P39c (1.79.11) Home opened from a copy of the page without the widgets still brings them in when you are logged in', got, sp.evaluate("document.body.className"))
        sc.close()
        # P39d (1.79.12): Show Widgets is a choice of each device: a phone starts with none (the clock stays), and one switch on that phone brings them
        pc2 = b.new_context(user_agent=UA, viewport={'width': 390, 'height': 800}); pc2.add_cookies(cookies); pc2.add_init_script("try{sessionStorage.setItem('hl-welcomed','1')}catch(e){}")
        pp2 = pc2.new_page(); pp2.goto(B + '/web/home/', wait_until='domcontentloaded'); until(lambda: pp2.evaluate("!!document.getElementById('time') && document.getElementById('time').textContent.length > 3"), 10000); settle(pp2)
        none = pp2.evaluate("[document.querySelectorAll('#wDock [data-w], #wCards [data-w]').length, document.body.classList.contains('has-widgets')]")
        pp2.evaluate("localStorage.setItem('hl-wshow', '1')"); pp2.reload(wait_until='domcontentloaded')
        shown = until(lambda: pp2.evaluate("document.querySelectorAll('#wDock [data-w], #wCards [data-w]').length") > 0, 12000)
        check('P39d (1.79.12) Show Widgets is per device: a phone starts with no widgets, and its own switch brings them', none == [0, False] and shown, (none, shown))
        pc2.close()
        # P41: an open widget never sits on top of the cards (Glance and Expand, nine cards in two rows) or the dock, and the clock
        # steps aside when there is no room for both (seen on the owner's screen: the panel lay over the cards, unreadable)
        def placed(style, w, h, wid):
            subprocess.run(['php', '-r', "require '%s/web/home/lib.php'; $s = load_site(); $s['widgets']['style'] = '%s'; write_json(SITE_FILE, clean_site($s));" % (D, style)], check=True)
            pc = b.new_context(user_agent=UA, viewport={'width': w, 'height': h}); pc.add_cookies(cookies); pc.route('**/*', handle); pc.add_init_script(TRACK_REQUESTS)
            pc.add_init_script("try{sessionStorage.setItem('hl-welcomed','1');localStorage.setItem('hl-wshow','1');localStorage.setItem('ix-seen-ver','%s')}catch(e){}" % ver); pp = pc.new_page(); pp.goto(B + '/web/home/', wait_until='domcontentloaded')
            sel = '#wCards' if style == 'glance' else '#wDock'
            until(lambda: pp.evaluate("document.querySelectorAll('%s [data-w]').length") == 9, 10000); settle(pp)
            out = []
            for x in wid:
                pp.click('%s [data-w=%s]' % (sel, x)); pp.wait_for_selector('#wPanel:not([hidden])', timeout=5000); settle(pp)
                out.append(pp.evaluate("(() => { const p = document.getElementById('wPanel').getBoundingClientRect(), a = document.querySelector('%s').getBoundingClientRect(), c = document.getElementById('clock'); "
                                       "return (p.bottom <= a.top + 1 ? 1 : 0) + (p.top >= 0 ? 1 : 0) + (getComputedStyle(c).visibility === 'hidden' || c.getBoundingClientRect().bottom <= p.top + 8 ? 1 : 0) })()" % sel))
                pp.click('#wClose')
            pc.close(); return out
        g = placed('glance', 1280, 800, ['quote', 'weather', 'today']); d = placed('dock', 1280, 700, ['weather', 'today'])
        check('P41 an open widget sits above the cards or the dock (never on them), stays on screen, and the clock makes way when there is no room', g == [3, 3, 3] and d == [3, 3], (g, d))
        # P41b (1.82.1): the page grid. Compact Glance cards stay below the clock; any card can be dragged to a place of its own, and so can the clock; the
        # look (card style, corners, accent) shows; Reset Layout and the arrow keys; the E key works with Caps Lock on
        def place_cfg(patch):
            php = "require '%s/web/home/lib.php'; $s = load_site(); $s['widgets'] = clean_widgets(array_replace_recursive($s['widgets'], json_decode('%s', true))); write_json(SITE_FILE, $s);" % (D, json.dumps(patch))
            subprocess.run(['php', '-r', php], check=True)
            pc = b.new_context(user_agent=UA, viewport={'width': 1440, 'height': 800}); pc.add_cookies(cookies); pc.route('**/*', handle); pc.add_init_script(TRACK_REQUESTS)
            pc.add_init_script("try{sessionStorage.setItem('hl-welcomed','1');localStorage.setItem('hl-wshow','1')}catch(e){}"); pp = pc.new_page(); pp.goto(B + '/web/home/', wait_until='domcontentloaded')
            until(lambda: pp.evaluate("document.querySelectorAll('.wcard').length") > 3, 10000); settle(pp); return pc, pp
        base = {'style': 'glance', 'clockPos': 'center', 'cardsPos': 'bottom', 'pos': {'clock': None, 'cards': {}}, 'look': {'tint': 'glass', 'corner': 'round', 'accent': ''}}
        pc, pp = place_cfg(base)
        bot = pp.evaluate("(() => { const k = [...document.querySelectorAll('#wCards .wcard')].map(e => e.getBoundingClientRect()), c = document.getElementById('date').getBoundingClientRect(); return [Math.max(...k.map(r => r.height)) <= 92, Math.min(...k.map(r => r.top)) > c.bottom + 4]; })()")
        cb = pp.locator('.wcard[data-w=today]').bounding_box(); pp.mouse.move(cb['x'] + 40, cb['y'] + 30); pp.mouse.down(); pp.mouse.move(300, 200, steps=6)
        grid_on = until(lambda: pp.evaluate("!!document.getElementById('mvGrid') && !document.getElementById('mvGrid').hidden"), 3000)   # WebKit shows the grid a frame after the move
        pp.mouse.up(); card_free = until(lambda: pp.evaluate("!!document.querySelector('#wFree .wcard[data-w=today]')"), 8000)
        card_saved = subprocess.run(['php', '-r', "require '%s/web/home/lib.php'; echo json_encode(load_site()['widgets']['pos']['cards']);" % D], capture_output=True, text=True).stdout
        panel_closed = pp.evaluate("document.getElementById('wPanel').hidden")
        pp.mouse.move(720, 380); until(lambda: pp.evaluate("getComputedStyle(document.querySelector('#clock .pgrip')).opacity") == '1', 3000)
        gb = pp.locator('#clock .pgrip').bounding_box(); pp.mouse.move(gb['x'] + 10, gb['y'] + 10); pp.mouse.down(); pp.mouse.move(1150, 180, steps=6); pp.mouse.up()
        clock_free = until(lambda: pp.evaluate("document.body.classList.contains('clock-free')"), 8000)
        clock_saved = subprocess.run(['php', '-r', "require '%s/web/home/lib.php'; echo json_encode(load_site()['widgets']['pos']['clock']);" % D], capture_output=True, text=True).stdout
        pp.locator('#clock .pgrip').focus(); pp.keyboard.press('Alt+ArrowLeft'); stepped = until(lambda: pp.evaluate("document.body.style.getPropertyValue('--cx')") == str(json.loads(clock_saved)['x'] - 1), 8000)   # one cell left of where the drag put it
        pc.close()
        # (1.82.1) resize: a free card and the clock grow and shrink by their handle (within limits) and by Alt and Plus or Minus; the sizes are saved; the bell sits in the top-right buttons
        pc, pp = place_cfg({'pos': {'clock': {'x': 12, 'y': 6}, 'cards': {'today': {'x': 2, 'y': 3}}}, 'clockScale': 1})
        w0 = pp.locator('#wFree .wfc').bounding_box()['width']
        hb = grab(pp, '#wFree .wfc', '#wFree .wrs'); pp.mouse.move(hb['x'] + 8, hb['y'] + 8); pp.mouse.down(); pp.mouse.move(hb['x'] + 150, hb['y'] + 60, steps=5); pp.mouse.up()
        card_big = until(lambda: pp.evaluate("document.querySelector('#wFree .wfc').getBoundingClientRect().width") > w0 + 40, 8000)
        saved_pos = lambda: (pp.evaluate('0'), subprocess.run(['php', '-r', "require '%s/web/home/lib.php'; echo json_encode(load_site()['widgets']['pos']);" % D], capture_output=True, text=True).stdout)[1]   # (the evaluate lets the page's own requests through)
        card_saved_s = until(lambda: '"s":1.' in saved_pos() or '"s":2' in saved_pos(), 8000)
        pp.locator('#wFree .wcard').focus(); [pp.keyboard.press('Alt+-') for _ in range(22)]
        card_min = until(lambda: pp.evaluate("getComputedStyle(document.querySelector('#wFree .wfc')).getPropertyValue('--ws')") in ('0.7', '0.7000000000000001'), 20000)
        cr = grab(pp, '#clock', '#clock .crs'); pp.mouse.move(cr['x'] + 8, cr['y'] + 8); pp.mouse.down(); pp.mouse.move(cr['x'] + 160, cr['y'] + 90, steps=5); pp.mouse.up()
        clock_s = until(lambda: float(json.loads(saved_pos())['clockScale']) > 1.2, 8000)
        bell = pp.evaluate("(() => { const b = document.getElementById('ix-bell'); return !!b && !!b.closest('.corner') && b.nextElementSibling === document.getElementById('editBtn') && b.previousElementSibling === document.getElementById('nextBg') && !!b.querySelector('svg') && !b.querySelector('img'); })()")
        # (1.82.5) the bell is first made floating (shell.js runs before the corner is in the page) and must move into the corner when the page has loaded, with no new alert
        pp.evaluate("document.body.appendChild(document.getElementById('ix-bell')); document.getElementById('ix-bell').classList.remove('ix-bc')")
        bell_float = pp.evaluate("document.getElementById('ix-bell').parentNode === document.body")
        pp.evaluate("document.querySelectorAll('#ix-toast').forEach(e => e.remove()); dispatchEvent(new Event('load'))")   # (a toast on screen keeps the bell hidden, so none is left)
        bell_back = until(lambda: pp.evaluate("!!document.getElementById('ix-bell').closest('.corner')"), 3000)
        final_pos = saved_pos(); pc.close()
        check('P41g (1.82.5) a bell that starts floating at the bottom right moves into the top-right corner once the page has loaded', bell_float and bell_back, (bell_float, bell_back))
        check('P41c (1.82.1) a free card and the clock resize by their handle and by Alt with Plus or Minus (the smallest card is 0.7), the size is saved, and the bell sits between Different Background and Edit',
              card_big and card_saved_s and card_min and clock_s and bell, (card_big, card_saved_s, final_pos, card_min, clock_s, bell))
        # (1.82.3) a card dropped on another goes to the nearest free cell; a move offers Undo; M starts Move mode on the keyboard (arrows move, Enter puts down)
        pc, pp = place_cfg({'pos': {'clock': {'x': 12, 'y': 3}, 'cards': {'today': {'x': 2, 'y': 3}, 'calendar': {'x': 12, 'y': 10}}}, 'clockScale': 1})
        cal0 = json.loads(saved_pos())['cards']['calendar']
        cb = pp.locator('#wFree .wcard[data-w=calendar]').bounding_box(); tb = pp.locator('#wFree .wcard[data-w=today]').bounding_box()
        pp.mouse.move(cb['x'] + 30, cb['y'] + 20); pp.mouse.down(); pp.mouse.move(tb['x'] + 40, tb['y'] + 25, steps=8); pp.mouse.up()
        moved = until(lambda: json.loads(saved_pos())['cards']['calendar'] != cal0, 8000)
        no_overlap = until(lambda: pp.evaluate("(() => { const a = document.querySelector('#wFree .wcard[data-w=calendar]').getBoundingClientRect(), b = document.querySelector('#wFree .wcard[data-w=today]').getBoundingClientRect(); return !(a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top); })()"), 8000)
        undo_btn = until(lambda: pp.evaluate("[...document.querySelectorAll('#ix-toast button')].some(b => /Undo/.test(b.textContent))"), 8000)
        pp.evaluate("[...document.querySelectorAll('#ix-toast button')].find(b => /Undo/.test(b.textContent)).click()")
        undone = until(lambda: json.loads(saved_pos())['cards']['calendar'] == cal0, 8000)
        pp.locator('#wFree .wcard[data-w=today]').focus(); pp.keyboard.press('m'); pp.keyboard.press('ArrowDown')
        kb_moved = until(lambda: json.loads(saved_pos())['cards']['today']['y'] == 4, 8000)
        pp.locator('#wFree .wcard[data-w=today]').focus(); pp.keyboard.press('Enter'); pp.keyboard.press('ArrowDown'); pp.evaluate('0')
        kb_off = json.loads(saved_pos())['cards']['today']['y'] == 4
        pc.close()
        check('P41d (1.82.3) a card dropped on another goes to the nearest free cell, the move offers Undo and Undo puts it back, and M starts Move mode (arrows move, Enter puts it down)',
              moved and no_overlap and undo_btn and undone and kb_moved and kb_off, (moved, no_overlap, undo_btn, undone, kb_moved, kb_off))
        # (1.82.4) a card dropped in free space lands exactly on the cell the dashed box showed (the card in your hand is not an obstacle)
        # (1.86.17) the clock sits low and to the right here: WebKit's wider font made a clock at (12, 3) reach the target cell, and the card was rightly moved off it
        pc, pp = place_cfg({'pos': {'clock': {'x': 18, 'y': 13}, 'cards': {'today': {'x': 2, 'y': 3}, 'calendar': {'x': 12, 'y': 10}}}, 'clockScale': 1})
        cb = pp.locator('#wFree .wcard[data-w=calendar]').bounding_box()
        pp.mouse.move(cb['x'] + 30, cb['y'] + 20); pp.mouse.down(); pp.mouse.move(8 * 60 + 30, 6 * 50 + 20, steps=8); pp.mouse.up()
        dropped = until(lambda: json.loads(saved_pos())['cards']['calendar'] == {'x': 8, 'y': 6}, 8000)
        landed = json.loads(saved_pos())['cards'].get('calendar'); pc.close()
        check('P41f (1.82.4) a card dropped in free space lands on the cell it was dropped on, not somewhere above it', dropped, (landed, cb))
        # (1.83.3) Back to the Row: the button on a free card, Undo, a drop on the row band (with the place in the row), and Backspace in Move mode
        pc, pp = place_cfg({'pos': {'clock': {'x': 12, 'y': 3}, 'cards': {'today': {'x': 2, 'y': 3}, 'calendar': {'x': 12, 'y': 10}}}, 'clockScale': 1})
        def order():
            return json.loads(subprocess.run(['php', '-r', "require '%s/web/home/lib.php'; echo json_encode(array_column(load_site()['widgets']['list'], 'id'));" % D], capture_output=True, text=True).stdout)
        order0 = order()
        pp.hover('#wFree .wfc')   # with a mouse the button shows when the widget is pointed at (a touch screen always shows it)
        mark = bool(until(lambda: pp.evaluate("(() => { const b = document.querySelector('#wFree .wfc .wbk'); return !!b && getComputedStyle(b).display !== 'none' && Number(getComputedStyle(b).opacity) > 0.4; })()"), 3000))
        pp.evaluate("document.querySelector('#wFree .wfc:has(.wcard[data-w=today]) .wbk').click()")
        back = until(lambda: 'today' not in json.loads(saved_pos())['cards'] and pp.evaluate("!!document.querySelector('#wCards .wcard[data-w=today]')"), 8000)
        long_undo = until(lambda: pp.evaluate("[...document.querySelectorAll('#ix-toast .ix-nc')].some(c => /Back in the row/.test(c.textContent) && c.querySelector('.ix-tact'))"), 8000)
        pp.evaluate("[...document.querySelectorAll('#ix-toast button')].find(b => /Undo/.test(b.textContent)).click()")
        undone = until(lambda: 'today' in json.loads(saved_pos())['cards'] and pp.evaluate("!!document.querySelector('#wFree .wcard[data-w=today]')"), 8000)
        cb = pp.locator('#wFree .wcard[data-w=calendar]').bounding_box(); rb = pp.evaluate("(() => { const r = document.getElementById('wCards').getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; })()")
        pp.mouse.move(cb['x'] + 30, cb['y'] + 20); pp.mouse.down(); pp.mouse.move(rb[0] + 4, rb[1] + rb[3] / 2, steps=8)
        band_on = until(lambda: pp.evaluate("!!document.querySelector('#mvRow.hot') && !document.querySelector('#mvRow .mi').hidden"), 3000)
        pp.mouse.up()
        in_row = until(lambda: 'calendar' not in json.loads(saved_pos())['cards'] and order().index('calendar') + 1 == order().index('countdown'), 8000)   # dropped at the start of the row: right before the first card in it
        pp.locator('#wFree .wcard[data-w=today]').focus(); pp.keyboard.press('m'); pp.keyboard.press('Backspace')
        kb_back = until(lambda: 'today' not in json.loads(saved_pos())['cards'], 8000)
        pc.close()
        check('P41h (1.83.3) a free card has a Back to Row button, the move offers a longer Undo, a drop on the row band puts it in the row at that place, and Backspace in Move mode does the same',
              mark and back and long_undo and undone and band_on and in_row and kb_back, (mark, back, long_undo, undone, band_on, in_row, kb_back, order0))
        # (1.82.3) saved layouts, a color for one card, guide lines while dragging
        pc, pp = place_cfg({'pos': {'clock': {'x': 12, 'y': 3}, 'cards': {'today': {'x': 2, 'y': 3}, 'calendar': {'x': 2, 'y': 10}}}, 'look': {'cardAccent': {'quote': '#ff0000'}}, 'layouts': []})
        acc = pp.evaluate("(document.querySelector('.wcard[data-w=quote]') || {style:{}}).style.cssText")
        cb = pp.locator('#wFree .wcard[data-w=calendar]').bounding_box(); pp.mouse.move(cb['x'] + 30, cb['y'] + 20); pp.mouse.down(); pp.mouse.move(cb['x'] + 30, cb['y'] - 60, steps=6)
        guide = until(lambda: pp.evaluate("!!document.querySelector('#mvGrid .gl')"), 4000)
        pp.keyboard.press('Escape'); pp.mouse.up()
        pp.keyboard.press('Escape'); until(lambda: pp.evaluate("!!window.HUB && HUB.isAdmin() && !document.body.classList.contains('moving')"), 8000)
        for _try in range(3):   # the click is repeated if the page was still busy with the drag
            pp.evaluate("document.getElementById('editBtn').click()")
            if until(lambda: pp.evaluate("!!document.querySelector('#ix-ebar:not([hidden])')"), 4000): break
        pp.wait_for_selector('#ix-ebar [data-tip="Widgets"]', timeout=15000); pp.click('#ix-ebar [data-tip="Widgets"]'); pp.wait_for_selector('#widgetsSheet[open]', timeout=5000); pp.evaluate("document.querySelectorAll('.wfold').forEach(d => d.open = true)")
        pp.fill('#wLayName', 'Work'); pp.click('#wLaySave'); listed = pp.evaluate("document.getElementById('wLayList').textContent.includes('Work')")
        pp.click('#saveWidgets'); until(lambda: not pp.evaluate("document.getElementById('widgetsSheet').open"), 10000)
        lay = until(lambda: 'Work' in subprocess.run(['php', '-r', "require '%s/web/home/lib.php'; echo json_encode(load_site()['widgets']['layouts']);" % D], capture_output=True, text=True).stdout, 8000)
        pc.close()
        check('P41e (1.82.3) a card can have its own color, guide lines show while dragging, and a layout is saved by name and listed',
              '--wacc' in acc and '#ff0000' in acc and guide and listed and lay, (acc, guide, listed, lay))
        pc, pp = place_cfg({'pos': {'clock': None, 'cards': {}}, 'look': {'tint': 'solid', 'corner': 'square', 'accent': '#7cc7ff'}})
        lk = pp.evaluate("(() => { const c = getComputedStyle(document.querySelector('.wcard')); return [document.body.dataset.wtint, document.body.dataset.wcorner, c.borderTopLeftRadius, c.backdropFilter, getComputedStyle(document.body).getPropertyValue('--wacc').trim()]; })()")
        pc.close()
        pc, pp = place_cfg(base)
        pp.keyboard.press('Shift+E'); capped = until(lambda: pp.evaluate("document.body.classList.contains('editing')"), 8000)
        pc.close()
        check('P41b (1.82.1) compact Glance cards stay below the clock; any card and the clock can be dragged onto the page grid (the grid shows) and the place is saved; Alt and an arrow key step it; Card Style, Corners and Accent show; the E key works with Caps Lock on',
              all(bot) and grid_on and card_free and '"today"' in card_saved and panel_closed and clock_free and clock_saved.strip() != 'null' and stepped
              and lk[:3] == ['solid', 'square', '5px'] and lk[3] == 'none' and lk[4] == '#7cc7ff' and capped, (bot, grid_on, card_free, card_saved, panel_closed, clock_free, clock_saved, stepped, lk, capped))
        # P40: the glass. (1.68.4) one glass for the whole site, set in Settings > Appearance > Glass (Home Settings > Glass is only a link now).
        # The computer's "reduce transparency" (Windows: Transparency effects off) does not turn it into a dark block.
        def glass(fx=None, reduce=False):
            subprocess.run(['php', '-r', "chdir('%s'); require '%s/web/hub/core/lib/boot.php'; hub_settings_update(function ($x) { $x['glassFx'] = json_decode('%s', true); return $x; });" % (D, D, json.dumps(fx or {}))], check=True)
            gc = b.new_context(user_agent=UA, viewport={'width': 1280, 'height': 800}); gc.add_cookies(cookies); gc.route('**/*', handle); gc.add_init_script(TRACK_REQUESTS)
            gc.add_init_script("try{sessionStorage.setItem('hl-welcomed','1');localStorage.setItem('hl-wshow','1')}catch(e){}"); gp = gc.new_page()
            if reduce: gc.new_cdp_session(gp).send('Emulation.setEmulatedMedia', {'features': [{'name': 'prefers-reduced-transparency', 'value': 'reduce'}]}) if BROWSER == 'chromium' else None
            gp.goto(B + '/web/home/', wait_until='domcontentloaded'); until(lambda: gp.evaluate("document.querySelectorAll('.wcard, .wdb').length > 0"), 10000); settle(gp)
            el = '.wcard' if gp.evaluate("!!document.querySelector('.wcard')") else '#wDock'
            r = gp.evaluate("(() => { const c = getComputedStyle(document.querySelector('%s')); const m = c.backgroundColor.match(/[\\d.]+/g).map(Number); return [Math.round(m[0] <= 1 && /color\\(/.test(c.backgroundColor) ? m[0] * 255 : m[0]), m.length > 3 ? m[3] : 1, (c.backdropFilter || c.webkitBackdropFilter || 'none') !== 'none'] })()" % el)
            gc.close(); return r
        soft_reduce = glass({}, reduce=True); light = glass({'tone': 1, 'tint': 30}); solid = glass({'solid': 1}); glass({})
        check('P40 one glass (1.68.4): the Home widgets follow Settings > Appearance > Glass: Soft stays see-through and blurred even when the computer asks to reduce transparency; Tone Light is a light see-through tint; Solid is not see-through',
              soft_reduce[1] < 0.5 and soft_reduce[2] and light[0] > 200 and light[1] < 0.5 and light[2] and solid[1] > 0.85 and not solid[2], (soft_reduce, light, solid))
        # P48: Settings opens on General without loading the changelog (1.77.2: What's New left with the Overview)
        wctx = b.new_context(user_agent=UA, viewport={'width': 1280, 'height': 860}); wctx.add_cookies(cookies); wctx.route('**/*', handle); wctx.add_init_script(TRACK_REQUESTS)
        wsz = []; wp = wctx.new_page(); wp.on('requestfinished', lambda r: wsz.append((r.url, len(r.response().body() or b''))) if 'action=changelog' in r.url else None)
        wp.goto(B + '/web/settings/', wait_until='domcontentloaded'); until(lambda: wp.evaluate("!!document.querySelector('#ix-name')"), 15000, 200); wp.wait_for_timeout(500)
        wn = wp.evaluate("(document.querySelector('#ix-pane .ix-ph h2') || {}).textContent || ''")
        wctx.close()
        check("P48 Settings opens on General and does not load the changelog until Updates is opened",
              wn == 'General' and not wsz, (wn, [(u[-40:], n) for u, n in wsz]))
        # P49: the shared encryption of encrypted tabs (shell.js HubVault, 1.53.2; before, Links, Info and Settings each had a copy).
        # It opens what the old copies made (tests/fixtures/vault-vectors.json), and what it makes opens with plain WebCrypto
        # written here, apart from the site's code: so the stored format did not change.
        vec = json.load(open(os.path.join(ROOT, 'tests', 'fixtures', 'vault-vectors.json'), encoding='utf-8'))
        xctx = b.new_context(user_agent=UA); xctx.route('**/*', handle); xp = xctx.new_page()
        xp.goto(B + '/web/links/', wait_until='domcontentloaded'); until(lambda: xp.evaluate("!!window.HubVault"), 10000)
        vr = xp.evaluate("""async (x) => {
          const V = HubVault, te = new TextEncoder(), td = new TextDecoder(), same = (a, b) => !!a && a.length === b.length && a.every((n, i) => n === b[i]);
          const ub = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
          const kek = async (pass, salt, iter) => crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: iter, hash: 'SHA-256' },
            await crypto.subtle.importKey('raw', te.encode(pass), 'PBKDF2', false, ['deriveKey']), { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
          const gcm = async (key, b) => new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.subarray(0, 12) }, key, b.subarray(12)));
          const r = {}, raw = Uint8Array.from(x.raw);
          r.pass = same(await V.unwrap(x.vault, x.pass), raw);
          r.rec = same(await V.unwrap(x.vault, ' ' + x.rec.toUpperCase().replace(/-/g, ' ') + ' '), raw);   // typed with spaces and capitals
          r.wrong = (await V.unwrap(x.vault, 'not it')) === null && (await V.unwrap({ salt: 'AA==', iter: 1, wrap: '!!' }, 'x')) === null;
          const k = await V.useKey(raw), kd = await V.useKey(raw, true);
          r.open = (await V.unseal(k, x.sealed)) === x.plain && (await V.openDeep(kd, x.sealed)) === x.plain;
          r.deep = (await V.openDeep(k, await V.seal(k, await V.seal(k, x.plain)))) === x.plain && (await V.openDeep(k, 'plain')) === 'plain';
          r.bad = await V.unseal(await V.useKey(new Uint8Array(32)), x.sealed).then(() => false, () => true);
          r.readOnly = await V.seal(kd, 'x').then(() => false, () => true);
          const w = await V.wrap(raw, 'New pass 9', true);
          r.wrapShape = w.v === 1 && w.iter === 600000 && w.login === true && ub(w.salt).length === 16 && !('login' in await V.wrap(raw, 'p', false));
          r.wrapIndep = same(await gcm(await kek('New pass 9', ub(w.salt), w.iter), ub(w.wrap)), raw);
          const s = await V.seal(k, x.plain), raw2 = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);
          r.sealIndep = s.startsWith('enc1:') && s !== await V.seal(k, x.plain) && td.decode(await gcm(raw2, ub(s.slice(5)))) === x.plain;
          await V.devSave('p49', raw); const back = await V.devLoad('p49'); await V.devForget('p49');
          r.device = same(back, raw) && (await V.devLoad('p49')) === null;
          return r;
        }""", vec)
        xctx.close()
        check('P49 the shared encryption opens tabs made before 1.53.2 (passphrase, recovery key typed loosely, text encrypted twice), refuses a wrong key, and what it makes opens with plain WebCrypto',
              vr and all(vr.values()), vr)
        # P50-P54: the edit bar (1.53.5). The pencil menu has only Edit This Page and the page's Settings; while editing, the page's
        # tools sit in one shared pill at the bottom (Home's look), each page's Settings picks Icons Only or Icons and Text, and
        # Settings has no pencil at all.
        ectx = b.new_context(user_agent=UA, viewport={'width': 1280, 'height': 800}); ectx.add_cookies(cookies); ectx.route('**/*', handle); ectx.add_init_script(TRACK_REQUESTS)
        ep = ectx.new_page(); eerr = []; page_errors(ep, eerr)
        def emenu(app):
            ep.goto(B + '/web/%s/' % app, wait_until='domcontentloaded'); until(lambda: ep.evaluate("!!(window.HUB && HUB.state().admin) && document.readyState === 'complete'"), 15000); settle(ep)
            ep.click('#ix-bar [data-ix=account]'); until(lambda: ep.evaluate("!!document.querySelector('#ix-pop')"), 3000)
            return ep.evaluate("[...document.querySelectorAll('#ix-pop .ix-pl')].map(x => x.textContent)")
        def ebar(): return ep.evaluate("(() => { const e = document.getElementById('ix-ebar'); return e && !e.hidden ? [...e.querySelectorAll('.ix-eb')].map(b => b.getAttribute('aria-label')) : null })()")
        want = {'links': ['Colors', 'Fetch Icons', 'Import and Export', 'Links Settings', 'Done'], 'info': ['Import and Export', 'Info Settings', 'Done'],
                'cards': ['Add Card', 'Holders', 'Banks', 'Import and Export', 'Cards Settings', 'Done'], 'tasks': ['Add Task', 'Import and Export', 'Tasks Settings', 'Done']}
        menus, bars, old, done = {}, {}, {}, {}
        for app in want:
            menus[app] = emenu(app)
            ep.click('#ix-pop button'); until(lambda: ebar() is not None, 5000)
            bars[app] = ebar()
            old[app] = ep.evaluate("[...document.querySelectorAll('[data-hub-ebar]')].every(e => getComputedStyle(e).display === 'none')")
            ep.click('#ix-ebar [data-ix-done]'); until(lambda: ebar() is None, 5000)
            done[app] = not ep.evaluate("document.body.classList.contains('editing')")
        check('P50 the gear menu offers Edit This Page, the page\'s own Settings, Site Settings and Log Out (Links, Info, Cards, Tasks)',
              all(menus[a] == ['Edit This Page', a.title() + ' Settings', 'Site Settings', 'Log Out'] for a in want), menus)
        check('P51 Edit This Page shows the shared edit bar with the page\'s tools, its Settings and Done, the old bar is hidden, and Done ends editing (also on Cards and Tasks, which have no edit mode of their own)',
              bars == want and all(old.values()) and all(done.values()), (bars, old, done))
        # the bar's buttons do what the old ones did
        emenu('links'); ep.click('#ix-pop button'); until(lambda: ebar() is not None, 5000)
        ep.hover('#ix-ebar [data-tip="Colors"]'); until(lambda: ep.evaluate("!!document.getElementById('ix-ebtip')"), 3000)
        tipname = ep.evaluate("document.getElementById('ix-ebtip').textContent")
        ep.click('#ix-ebar [data-tip="Colors"]'); until(lambda: ep.evaluate("document.getElementById('colorDlg').open"), 5000)
        ep.evaluate("document.getElementById('colorDlg').close()")
        ep.click('#ix-ebar [data-tip="Links Settings"]'); until(lambda: ep.evaluate("document.getElementById('setDlg').open"), 5000)
        before = ep.evaluate("document.getElementById('sEditBar').value")
        ep.click('#sEditBar + .ix-sgc [data-v=text]'); ep.click('#setDlg button[value=cancel]'); until(lambda: not ep.evaluate("document.getElementById('setDlg').open"), 5000)
        cancelled = ep.evaluate("[document.getElementById('ix-ebar').className, (HUB.state().editBar || {}).links || '']")
        ep.click('#ix-ebar [data-tip="Links Settings"]'); until(lambda: ep.evaluate("document.getElementById('setDlg').open"), 5000)
        reopened = ep.evaluate("document.getElementById('sEditBar').value")
        ep.click('#sEditBar + .ix-sgc [data-v=text]'); ep.click('#setSave'); until(lambda: ep.evaluate("document.getElementById('ix-ebar').classList.contains('ix-ebar-text')"), 8000)
        labels = ep.evaluate("[...document.querySelectorAll('#ix-ebar .ix-ebl')].filter(l => l.offsetWidth > 0).map(l => l.textContent)")
        check('P52 Icons Only (the default) shows a button\'s name when you point at it; Links Settings > Edit Bar > Icons and Text writes the names on the bar once saved (Cancel keeps it as it was)',
              tipname == 'Colors' and before == 'icons' and cancelled == ['', ''] and reopened == 'icons' and labels == ['Colors', 'Fetch Icons', 'Import and Export', 'Links Settings'], (tipname, before, cancelled, reopened, labels))
        ep.click('#ix-ebar [data-ix-done]')
        emenu('links'); ep.click('#ix-pop button'); until(lambda: ebar() is not None, 5000)
        kept = ep.evaluate("document.getElementById('ix-ebar').classList.contains('ix-ebar-text')"); ep.click('#ix-ebar [data-ix-done]')
        emenu('tasks'); ep.click('#ix-pop button'); until(lambda: ebar() is not None, 5000)
        other = ep.evaluate("document.getElementById('ix-ebar').className"); ep.click('#ix-ebar [data-ix-done]')
        emenu('cards'); ep.click('#ix-pop button'); until(lambda: ebar() is not None, 5000)
        ep.click('#ix-ebar [data-tip="Import and Export"]'); until(lambda: ep.evaluate("!!document.querySelector('#ix-io[open]')"), 3000)
        exp = ep.evaluate("[...document.querySelectorAll('#ix-io [data-io=x]')].map(b => b.closest('.ix-rcw').querySelector('.ix-rc-t>b').textContent)")
        ioparts = ep.evaluate("[...document.querySelectorAll('#ix-io .ix-sb h4')].map(h => h.textContent)")
        with ep.expect_download(timeout=15000) as dl:
            ep.click('#ix-io [data-io=x][data-i="1"]')
        xname = dl.value.suggested_filename
        ioclosed = ep.evaluate("!document.querySelector('#ix-io[open]')")
        ep.click('#ix-ebar [data-tip="Import and Export"]'); until(lambda: ep.evaluate("!!document.querySelector('#ix-io[open]')"), 3000)
        ep.click('#ix-io [data-io=bk]'); ep.wait_for_url('**/web/settings/**', timeout=15000); until(lambda: ep.evaluate("!!document.getElementById('ix-bksum') && !!document.querySelector('[data-part]')"), 15000)
        only = ep.evaluate("[[...document.querySelectorAll('[data-part]')].filter(c => c.checked).map(c => c.dataset.part), document.getElementById('ix-choose').offsetParent !== null]")
        check('P53b (1.84.14) Cards\' Import and Export window: Import, Export and Back Up; Excel downloads; Back Up Cards opens Backup & Restore with only Cards ticked',
              ioparts == ['Import', 'Export', 'Back Up'] and xname.endswith('.xlsx') and ioclosed and only == [['cards'], True], (ioparts, xname, ioclosed, only))
        ep.goto(B + '/web/cards/', wait_until='domcontentloaded'); until(lambda: ep.evaluate("!!(window.HUB && HUB.state().admin) && document.readyState === 'complete'"), 15000)
        ep.goto(B + '/web/settings/', wait_until='domcontentloaded'); until(lambda: ep.evaluate("!!(window.HUB && HUB.state().admin)"), 15000); settle(ep)
        nopen = ep.evaluate("!document.querySelector('[data-ix=edit]')")
        check('P53 the choice is kept on the server (Links still shows names after a reload) and is per page (Tasks keeps icons); Cards\' Import and Export lists its two exports; Settings has no pencil',
              kept and other == '' and exp == ['PDF', 'Excel (.xlsx)'] and nopen, (kept, other, exp, nopen))
        ectx.close()
        mctx2 = b.new_context(user_agent=UA, viewport={'width': 390, 'height': 780}); mctx2.add_cookies(cookies); mctx2.route('**/*', handle); mctx2.add_init_script(TRACK_REQUESTS)
        mp2 = mctx2.new_page(); mp2.goto(B + '/web/links/', wait_until='domcontentloaded'); until(lambda: mp2.evaluate("!!(window.HUB && HUB.state().admin) && document.readyState === 'complete'"), 15000); settle(mp2)
        mp2.evaluate("document.querySelector('[data-hub=toggle]').click()"); until(lambda: mp2.evaluate("!!document.getElementById('ix-ebar') && !document.getElementById('ix-ebar').hidden"), 5000); settle(mp2)
        ph = mp2.evaluate("(() => { const e = document.getElementById('ix-ebar'), r = e.getBoundingClientRect(); return [r.left >= 0 && r.right <= innerWidth, [...e.querySelectorAll('.ix-ebl')].every(l => l.offsetWidth === 0), e.querySelectorAll('.ix-eb').length] })()")
        mctx2.close()
        check('P54 on a phone the edit bar fits the screen and shows icons only (even with Icons and Text chosen), with no page error', ph == [True, True, 5] and not eerr, (ph, eerr))
        # P55-P58 (1.53.6): no login box for someone logged in who presses the pencil at once; the two-item menu has no line;
        # Cards' one Holders window; the tidied Settings windows of Links, Info and Tasks
        rctx2 = b.new_context(user_agent=UA, viewport={'width': 1280, 'height': 800}); rctx2.add_cookies(cookies); rctx2.route('**/*', handle)
        rctx2.add_init_script("(() => { const f = window.fetch; window.fetch = function (u, o) { if (String(u).includes('action=state')) return new Promise(r => setTimeout(r, 2500)).then(() => f(u, o)); return f(u, o) } })()")
        rp2 = rctx2.new_page(); rp2.goto(B + '/web/info/', wait_until='domcontentloaded'); rp2.wait_for_selector('#ix-bar [data-ix=account]', timeout=10000)
        early = rp2.evaluate("HUB.state().admin === undefined"); rp2.click('#ix-bar [data-ix=account]')
        until(lambda: rp2.evaluate("!!document.querySelector('#ix-pop') || !!document.querySelector('#ix-dlg.open')"), 8000)
        race = rp2.evaluate("[!!document.querySelector('#ix-dlg.open'), [...document.querySelectorAll('#ix-pop .ix-pl')].map(x => x.textContent)]"); rctx2.close()
        check('P55 logged in, pressing the gear the moment it appears (the server answers slowly) opens the menu, no login box', race == [False, ['Edit This Page', 'Info Settings', 'Site Settings', 'Log Out']], (early, race))
        hctx = b.new_context(user_agent=UA, viewport={'width': 1280, 'height': 860}); hctx.add_cookies(cookies); hctx.route('**/*', handle); hp2 = hctx.new_page(); herr2 = []; page_errors(hp2, herr2)
        hp2.goto(B + '/web/cards/', wait_until='domcontentloaded'); until(lambda: hp2.evaluate("!!(window.HUB && HUB.state().admin) && document.readyState === 'complete'"), 15000); settle(hp2)
        hp2.click('#ix-bar [data-ix=account]'); until(lambda: hp2.evaluate("!!document.querySelector('#ix-pop')"), 3000)
        lines = hp2.evaluate("document.querySelectorAll('#ix-pop hr').length")
        check('P56 the gear menu (Edit This Page, Cards Settings, then a line, Site Settings and Log Out) has exactly one dividing line', lines == 1, lines)
        hp2.click('#ix-pop button'); until(lambda: hp2.evaluate("!!document.getElementById('ix-ebar') && !document.getElementById('ix-ebar').hidden"), 5000)
        hrows = lambda: hp2.evaluate("[...document.querySelectorAll('#hlist .hrow')].map(r => [r.querySelector('input').value, r.querySelector('.hn').textContent, r.querySelector('.hdel').disabled])")
        hp2.click('#ix-ebar [data-tip="Holders"]'); until(lambda: hp2.evaluate("document.getElementById('hdlg').open"), 5000)
        first = hrows()
        hp2.fill('#hname', 'Riya'); hp2.click('#hadd'); hp2.click('#hcancel'); until(lambda: not hp2.evaluate("document.getElementById('hdlg').open"), 5000)
        hp2.click('#ix-ebar [data-tip="Holders"]'); until(lambda: hp2.evaluate("document.getElementById('hdlg').open"), 5000)
        cancelled = [r[0] for r in hrows()]
        who = first[0][0]
        hp2.fill('#hlist input[data-hi="0"]', who + ' K'); hp2.fill('#hname', 'Riya'); hp2.keyboard.press('Enter'); hp2.fill('#hname', 'riya'); hp2.click('#hadd')
        dupmsg = hp2.evaluate("document.getElementById('hmsg').textContent")
        hp2.click('#hok'); until(lambda: not hp2.evaluate("document.getElementById('hdlg').open"), 5000); settle(hp2)
        hp2.click('#ix-ebar [data-tip="Holders"]'); until(lambda: hp2.evaluate("document.getElementById('hdlg').open"), 5000)
        after = hrows()
        hp2.click('#hlist .hrow:last-child .hdel'); hp2.fill('#hlist input[data-hi="0"]', who); hp2.click('#hok'); until(lambda: not hp2.evaluate("document.getElementById('hdlg').open"), 5000); settle(hp2)
        hp2.click('#ix-ebar [data-tip="Holders"]'); until(lambda: hp2.evaluate("document.getElementById('hdlg').open"), 5000)
        back = [r[0] for r in hrows()]; hp2.click('#hcancel')
        check('P57 Cards: one Holders window lists every holder with their cards (a holder with cards cannot be deleted); renaming moves the cards with it, Add Holder adds one (not twice), Delete removes an empty one, Cancel keeps everything as it was',
              all(r[1].endswith('cards') or r[1] == '1 card' for r in first) and any(r[2] for r in first) and cancelled == [r[0] for r in first]
              and after[0][0] == who + ' K' and after[0][1] == first[0][1] and after[-1] == ['Riya', '0 cards', False] and 'already' in dupmsg
              and back == [r[0] for r in first] and not herr2, (first, cancelled, after, dupmsg, back, herr2))
        def sdlg(app, dlg):
            hp2.goto(B + '/web/%s/' % app, wait_until='domcontentloaded'); until(lambda: hp2.evaluate("!!(window.HUB && HUB.state().admin) && document.readyState === 'complete'"), 15000); settle(hp2)
            hp2.click('#ix-bar [data-ix=account]'); until(lambda: hp2.evaluate("!!document.querySelector('#ix-pop')"), 3000); hp2.click('#ix-pop button:nth-child(2)')
            until(lambda: hp2.evaluate("document.getElementById('%s').open" % dlg), 8000); settle(hp2)
            return hp2.evaluate("""(() => { const d = document.getElementById('%s');
              return [[...d.querySelectorAll('h3, h4')].map(h => h.textContent.trim()), [...d.querySelectorAll('.ix-srow,.ix-rcw')].map(r => [[...r.children].find(c => !c.classList.contains('ix-rt')).firstChild.textContent.trim(), (r.querySelector(':scope>.ix-rc-a') || r).lastElementChild.tagName, (r.querySelector(':scope>.ix-rc-a') || r).lastElementChild.textContent.trim().slice(0, 12), r.getBoundingClientRect().width > 0 ? Math.round((r.querySelector(':scope>.ix-rc-a') || r).lastElementChild.getBoundingClientRect().width) : 0]),
              !!d.querySelector('.ix-sx,.dh [data-close]'), [...d.querySelectorAll('.ix-sf button, .df button')].map(b => b.textContent.trim()), (d.querySelector('.ix-sb,.db') || {}).scrollHeight > 0 && getComputedStyle(d.querySelector('.ix-sb,.db')).overflowY] })()""" % dlg)
        ls_, is_ = sdlg('links', 'setDlg'), sdlg('info', 'setdlg')
        ts_ = sdlg('tasks', 'sdlg'); tl = hp2.evaluate("[...document.querySelectorAll('#sdlg .ix-sb>h3')].map(h => h.textContent.trim()); ")
        lookhas = hp2.evaluate("(() => { const h = [...document.querySelectorAll('#sdlg .ix-sb>h3')].find(x => x.textContent.trim() === 'Look'); let n = h.nextElementSibling; return !!n.querySelector('#s-editbar') && !!n.querySelector('#s-week') })()")
        hctx.close()
        rows_ok = lambda r: ['Text Sizes', 'Edit Bar'] == [x[0] for x in r[1] if x[0] in ('Text Sizes', 'Edit Bar')] and [x[1] for x in r[1] if x[0] == 'Text Sizes'] == ['BUTTON'] and [x[1] for x in r[1] if x[0] == 'Edit Bar'] == ['DIV'] and [x[2] for x in r[1] if x[0] == 'Text Sizes'][0] == 'Change' and [x[3] for x in r[1] if x[0] == 'Text Sizes'][0] < 200
        frame_ok = lambda r: r[2] is True and r[3][-2:] == ['Cancel', 'Save Settings'] and r[4] in ('auto', 'scroll')
        check('P58 Links and Info Settings: a Look section with Text Sizes (a small Change button) and Edit Bar as a row of buttons; each has Hide From Visitors; Tasks Settings: General, Privacy and Look first (1.84.14), then When the Page Opens and the calendars, with Edit Bar in Look; every Settings window has a close X, a scrolling body and Cancel / Save Settings',
              rows_ok(ls_) and rows_ok(is_) and 'Look' in ls_[0] and 'Look' in is_[0] and any(x[0] == 'Hide From Visitors' for x in ls_[1]) and any(x[0] == 'Hide From Visitors' for x in is_[1])
              and tl == ['General', 'Privacy', 'Look', 'When the Page Opens', 'Calendars'] and lookhas and frame_ok(ls_) and frame_ok(is_) and frame_ok(ts_), (ls_, is_, ts_, tl, lookhas))
        # P60-P62 (1.53.8): the login window; Cards Settings like Links and Info; the Banks window and its own icon
        lctx2 = b.new_context(user_agent=UA, viewport={'width': 1280, 'height': 800}); lctx2.route('**/*', handle)
        lp2 = lctx2.new_page(); lp2.goto(B + '/web/links/', wait_until='domcontentloaded'); until(lambda: lp2.evaluate("!!(window.HUB && HUB.state().admin === false)"), 15000)
        lp2.evaluate("setTimeout(() => HUB.login(), 0); 0"); lp2.wait_for_selector('#ix-dlg.open #ix-pw', timeout=5000)
        lw = lp2.evaluate("""(() => { const d = document.getElementById('ix-dlg'); return [!!d.querySelector('.ix-llogo'), d.querySelector('h2').textContent, !/Welcome!/.test(d.textContent),
          !document.getElementById('ix-ltrust').checked, document.getElementById('ix-lg').offsetWidth >= document.getElementById('ix-pw').offsetWidth - 2] })()""")
        lp2.fill('#ix-pw', 'not the password'); lp2.click('#ix-eye'); shownpw = lp2.evaluate("[document.getElementById('ix-pw').type, document.getElementById('ix-eye').getAttribute('aria-pressed')]")
        lp2.click('#ix-eye'); hiddenpw = lp2.evaluate("document.getElementById('ix-pw').type")
        lp2.click('#ix-lg'); until(lambda: lp2.evaluate("document.getElementById('ix-le').textContent.length > 0"), 8000)
        lerr = lp2.evaluate("(() => { const e = document.getElementById('ix-le'), f = document.getElementById('ix-pw'); return [e.textContent, e.getBoundingClientRect().top > f.getBoundingClientRect().bottom, e.getBoundingClientRect().top < document.getElementById('ix-lg').getBoundingClientRect().top] })()")
        lctx2.close()
        check('P60 the login window shows the site logo and "Log In to <site name>", a password you can show and hide, a wide Log In button, a wrong password\'s message right under the field, and Trust This Browser not ticked',
              lw[0] and lw[1].startswith('Log In to ') and lw[2] and lw[3] and lw[4] and shownpw == ['text', 'true'] and hiddenpw == 'password' and lerr[0] and lerr[1] and lerr[2], (lw, shownpw, hiddenpw, lerr))
        cctx = b.new_context(user_agent=UA, viewport={'width': 1280, 'height': 860}); cctx.add_cookies(cookies); cctx.route('**/*', handle); cp = cctx.new_page(); cerr = []; page_errors(cp, cerr)
        cp.goto(B + '/web/cards/', wait_until='domcontentloaded'); cp.wait_for_selector('#list .row.item', timeout=15000); settle(cp)
        cp.click('#ix-bar [data-ix=account]'); until(lambda: cp.evaluate("!!document.querySelector('#ix-pop')"), 3000); cp.click('#ix-pop button'); until(lambda: cp.evaluate("!!document.getElementById('ix-ebar') && !document.getElementById('ix-ebar').hidden"), 5000)
        icons = cp.evaluate("[...document.querySelectorAll('#ix-ebar .ix-eb')].map(b => [b.getAttribute('aria-label'), b.querySelector('path').getAttribute('d')])")
        idict = dict(icons)
        cp.click('#ix-ebar [data-tip="Cards Settings"]'); until(lambda: cp.evaluate("document.getElementById('tdlg').open"), 5000)
        cs = cp.evaluate("[[...document.querySelectorAll('#tdlg h3')].map(h => h.textContent), [...document.querySelectorAll('#tdlg .ix-srow,#tdlg .ix-rcw')].map(r => [[...r.children].find(c => !c.classList.contains('ix-rt')).firstChild.textContent.trim(), (r.querySelector(':scope>.ix-rc-a') || r).lastElementChild.tagName])]")
        cp.evaluate("document.getElementById('tdlg').close()")
        banks_of = lambda: cp.evaluate("[...new Set([...document.querySelectorAll('#list .row.item')].map(r => r.textContent))].join('|')")
        cp.click('#ix-ebar [data-tip="Banks"]'); until(lambda: cp.evaluate("document.getElementById('bdlg').open"), 5000)
        brows = cp.evaluate("[...document.querySelectorAll('#blist .brow')].map(r => [r.querySelector('[data-bf=name]').value, r.querySelector('.hn').textContent])")
        cp.fill('#blist .brow:first-child [data-bf=name]', 'Lakeside Bank'); cp.click('#bcancel'); until(lambda: not cp.evaluate("document.getElementById('bdlg').open"), 5000)
        kept = 'Lakeside Bank' not in banks_of()
        cp.click('#ix-ebar [data-tip="Banks"]'); until(lambda: cp.evaluate("document.getElementById('bdlg').open"), 5000)
        old = brows[0][0]
        cp.fill('#blist .brow:first-child [data-bf=name]', 'Lakeside Bank'); cp.fill('#blist .brow:first-child [data-bf=url]', 'not a link'); cp.click('#bsave'); until(lambda: cp.evaluate("document.getElementById('bmsg').textContent.trim().length > 0"), 5000)
        badlink = cp.evaluate("[document.getElementById('bdlg').open, document.getElementById('bmsg').textContent]")
        cp.fill('#blist .brow:first-child [data-bf=url]', 'https://lakeside.example/'); cp.click('#bsave'); until(lambda: not cp.evaluate("document.getElementById('bdlg').open"), 5000); settle(cp)
        renamed = banks_of(); link = cp.evaluate("[...document.querySelectorAll('#list a[href]')].some(a => a.href === 'https://lakeside.example/')")
        cp.click('#ix-ebar [data-tip="Banks"]'); until(lambda: cp.evaluate("document.getElementById('bdlg').open"), 5000)
        cp.fill('#blist .brow:first-child [data-bf=name]', old); cp.fill('#blist .brow:first-child [data-bf=url]', ''); cp.click('#bsave'); until(lambda: not cp.evaluate("document.getElementById('bdlg').open"), 5000)
        cp.click('#ix-ebar [data-tip="Holders"]'); until(lambda: cp.evaluate("document.getElementById('hdlg').open"), 5000); cp.focus('#hlist input')
        ring = cp.evaluate("(() => { const s = getComputedStyle(document.querySelector('#hlist input')); return [s.outlineStyle, s.borderColor, parseFloat(s.outlineOffset) || 0] })()"); cp.click('#hcancel')
        cctx.close()
        check('P61 Cards Settings looks like Links and Info: General (Page Title), Privacy (Hide From Visitors, Always On since 1.84.14), then Look with Column Order, Text Sizes and Edit Bar (buttons)',
              cs == [['General', 'Privacy', 'Look'], [['Page Title', 'INPUT'], ['Cards Tour', 'BUTTON'], ['Hide From Visitors', 'SPAN'], ['Column Order', 'BUTTON'], ['Text Sizes', 'BUTTON'], ['Edit Bar', 'DIV']]], cs)
        check('P62 Cards: Banks has its own icon (not Add Card\'s) and one window like Holders: every bank with its cards, a rename moves the cards, a link is kept, a wrong link is refused, Cancel changes nothing; a holder\'s name box gets one line on its own edge, never a ring cut off by the list',
              idict.get('Banks') and idict.get('Banks') != idict.get('Add Card') and brows and all(x[1].endswith('card') or x[1].endswith('cards') for x in brows) and kept
              and badlink[0] and 'https://' in badlink[1] and 'Lakeside Bank' in renamed and old not in renamed and link and (ring[0] == 'none' or ring[2] <= 0) and not cerr, (icons, brows, kept, badlink, link, ring, cerr))
        # P63-P65 (1.59, 1.59.1): swipe gestures on a phone. Real fingers cannot be driven here, so the test sends the same touch events
        # a finger sends (Chromium; Firefox and WebKit have no Touch constructor on the desktop, so they skip these three).
        if BROWSER == 'chromium':
            subprocess.run(['php', '-r', "require '%s/web/hub/core/lib/boot.php'; hub_write_guarded(hub_dir('links') . '/bookmarks.php', ['settings' => [], 'tabs' => ["
                            "['id' => 'one', 'title' => 'One', 'categories' => [['id' => 'c1', 'title' => 'News', 'col' => 0, 'links' => [['title' => 'Example', 'url' => 'https://example.org/']]]]], "
                            "['id' => 'two', 'title' => 'Two', 'categories' => [['id' => 'c2', 'title' => 'Work', 'col' => 0, 'links' => [['title' => 'Docs', 'url' => 'https://example.net/']]]]]]]);" % D], check=True)
            SWIPE = """([x0, y0, x1, y1]) => { const el = document.elementFromPoint(x0, y0) || document.body, mk = (x, y) => new Touch({ identifier: 1, target: el, clientX: x, clientY: y });
              el.dispatchEvent(new TouchEvent('touchstart', { bubbles: true, touches: [mk(x0, y0)], changedTouches: [mk(x0, y0)] }));
              el.dispatchEvent(new TouchEvent('touchmove', { bubbles: true, touches: [mk(x1, y1)], changedTouches: [mk(x1, y1)] }));
              el.dispatchEvent(new TouchEvent('touchend', { bubbles: true, touches: [], changedTouches: [mk(x1, y1)] })); return el.tagName }"""
            gctx = b.new_context(user_agent=UA, viewport={'width': 390, 'height': 780}, has_touch=True, is_mobile=True); gctx.add_cookies(cookies); gctx.route('**/*', handle)
            gctx.add_init_script("try{sessionStorage.setItem('hl-welcomed','1');localStorage.setItem('hl-wshow','1')}catch(e){}")
            gp = gctx.new_page(); gerr = []; page_errors(gp, gerr)
            ready = lambda: until(lambda: gp.evaluate("!!(window.HUB && HUB.state().admin) && document.readyState === 'complete'"), 15000)
            gp.goto(B + '/web/links/', wait_until='domcontentloaded'); ready(); gp.wait_for_selector('#tabs [role=tab]', timeout=10000); settle(gp)
            sel = lambda: gp.evaluate("(document.querySelector('#tabs [role=tab][aria-selected=true]') || {}).textContent || ''")
            first = sel()
            gp.evaluate("document.querySelector('[data-hub=toggle]').click()"); until(lambda: gp.evaluate("document.body.classList.contains('editing')"), 5000)
            gp.evaluate(SWIPE, [330, 500, 120, 510]); gp.wait_for_timeout(500); while_edit = [sel(), '/web/links/' in gp.url]
            gp.evaluate("document.querySelector('#ix-ebar [data-ix-done]').click()"); until(lambda: gp.evaluate("!document.querySelector('#ix-ebar') || document.querySelector('#ix-ebar').hidden"), 5000)
            with gp.expect_navigation(timeout=10000): gp.evaluate(SWIPE, [330, 500, 120, 510])   # Links has two tabs: the swipe still goes to the next page (1.59.1)
            on_info = '/web/info/' in gp.url; ready(); settle(gp)
            note_used = gp.evaluate("(() => { try { return sessionStorage.getItem('ix-swd'); } catch (e) { return 'x'; } })()") is None
            check('P63 on a phone, swiping left on Links goes straight to the next page (Info), not to its next tab (1.59.1); nothing happens while editing',
                  first.strip().endswith('One') and while_edit[0].strip().endswith('One') and while_edit[1] and on_info, (first, while_edit, on_info))
            order = gp.evaluate("window.__hubSwipe.pages()")
            gp.evaluate("(() => { const t = [...document.querySelectorAll('#tabs [role=tab]')].pop(); if (t) t.click() })()"); until(lambda: gp.evaluate("(() => { const t = [...document.querySelectorAll('#tabs [role=tab]')].pop(); return !t || t.getAttribute('aria-selected') === 'true'; })()"), 5000)   # on Info's last tab, not its first
            with gp.expect_navigation(timeout=10000): gp.evaluate(SWIPE, [60, 520, 330, 515])
            back_links = '/web/links/' in gp.url
            check('P64 swiping right goes to the previous page in the bar\'s order (Info to Links), whichever tab is open; the order leaves Tools and Settings out',
                  back_links and order == ['home', 'links', 'info', 'cards', 'tasks', 'files'], (back_links, order))
            # (1.71.0) the page follows the finger: a drag moves the page (not the bar); let go slowly short of a third, it springs back
            TOUCH = """([kind, x, y]) => { const el = window.__tel || (window.__tel = document.elementFromPoint(195, 520) || document.body), t = new Touch({ identifier: 1, target: el, clientX: x, clientY: y });
              el.dispatchEvent(new TouchEvent(kind, { bubbles: true, touches: kind === 'touchend' ? [] : [t], changedTouches: [t] })); }"""
            LAYER = "(() => { const m = [...document.body.children].find(e => !e.matches('#ix-bar,#ix-ebar,script,style,link,template,dialog') && e.getBoundingClientRect().height > 100); return [m ? m.style.transform : '?', (document.getElementById('ix-bar') || {style: {}}).style.transform, document.documentElement.classList.contains('ix-swiping')]; })()"
            gp.evaluate(TOUCH, ['touchstart', 300, 520]); gp.evaluate(TOUCH, ['touchmove', 285, 521]); gp.evaluate(TOUCH, ['touchmove', 230, 522])
            until(lambda: gp.evaluate(LAYER)[0] == 'translate3d(-70px, 0px, 0px)', 3000)   # the page follows on the next frame: wait for the last move, not the first (a busy CI runner drew only -15 px once)
            mid = gp.evaluate(LAYER)
            gp.wait_for_timeout(450); gp.evaluate(TOUCH, ['touchend', 230, 522]); gp.wait_for_timeout(400)
            after = gp.evaluate(LAYER); stay = '/web/links/' in gp.url
            check('P63b (1.71.0) a sideways drag moves the page with the finger (the bar stays); let go slowly short of a third and it springs back, on the same page; the slide-in note was used up by the new page',
                  mid[0] == 'translate3d(-70px, 0px, 0px)' and not mid[1] and mid[2] and after == ['', '', False] and stay and note_used, (mid, after, stay, note_used))
            # (1.84.5) the tab strip is never a page swipe, and a slanted or short sideways move on the page does not turn it
            strip_blocked = gp.evaluate("window.__hubSwipe.blocked(document.querySelector('#tabs [role=tab]'))")
            tb = gp.evaluate("(() => { const r = document.querySelector('#tabs [role=tab]').getBoundingClientRect(); return [Math.round(r.x + r.width / 2), Math.round(r.y + r.height / 2)]; })()")
            gp.evaluate(SWIPE, [tb[0] + 90, tb[1], tb[0] - 150, tb[1] + 4]); on_strip = not until(lambda: '/web/links/' not in gp.url, 700)
            gp.evaluate(SWIPE, [330, 500, 190, 590]); slant = not until(lambda: '/web/links/' not in gp.url, 700)
            gp.evaluate(SWIPE, [330, 500, 250, 505]); short = not until(lambda: '/web/links/' not in gp.url, 700)
            strip_oy = gp.evaluate("getComputedStyle(document.querySelector('#tabs')).overflowY")
            check('P63d (1.84.5, 1.84.6) a swipe on the tab strip, a slanted one and a short one do not leave the page; the strip scrolls sideways only (no up and down bounce on an iPhone)', strip_blocked and on_strip and slant and short and strip_oy == 'hidden', (strip_blocked, on_strip, slant, short, strip_oy))
            gp.evaluate("document.getElementById('ix-bell').click()"); gp.wait_for_selector('#ix-nlist .ix-nla', timeout=5000)
            keys_shown = gp.evaluate("[getComputedStyle(document.querySelector('#ix-nlist [data-keys]')).display, getComputedStyle(document.querySelector('#ix-nlist [data-logs]')).display]")
            gp.evaluate("document.getElementById('ix-bell').click()")
            check('P63e (1.84.5) on a phone the Alerts list has no Shortcuts chip (no keyboard) but still has Logs', keys_shown[0] == 'none' and keys_shown[1] != 'none', keys_shown)
            # (1.84.6) Cards and Info keep the iPhone status-bar room on the html element; with the top bar it must not be added a second time (an inline 59 px stands in for env(safe-area-inset-top), which a desktop browser reads as 0)
            gp.goto(B + '/web/info/', wait_until='domcontentloaded'); ready(); gp.wait_for_selector('.wrap', timeout=10000)
            until(lambda: gp.evaluate("document.documentElement.hasAttribute('data-ix-bar')"), 5000)
            gp.evaluate("document.documentElement.style.paddingTop = '59px'")
            top_pad = gp.evaluate("getComputedStyle(document.documentElement).paddingTop")
            gp.evaluate("document.documentElement.setAttribute('data-ix-nav', 'side')"); side_pad = gp.evaluate("getComputedStyle(document.documentElement).paddingTop")
            check('P63f (1.84.6) with the top bar, Info and Cards do not add the status-bar room twice (html padding 0); with another bar position it stays', top_pad == '0px' and side_pad == '59px', (top_pad, side_pad))
            # (1.86.17) Info: a box shows a short time ("Today, 8:41 PM") with the full date as its hint, and in edit mode the Add Box tile comes after every box (it came right after the first)
            gp.evaluate("document.documentElement.removeAttribute('data-ix-nav')"); gp.reload(wait_until='domcontentloaded'); ready(); wait_js(gp, "document.querySelectorAll('.tabpanel:not([hidden]) .box, .panel:not([hidden]) .box').length > 1 || document.querySelectorAll('.box').length > 1", 15000)
            mt = gp.evaluate("[...document.querySelectorAll('.box .nh .meta')].filter(m => m.textContent).map(m => [m.textContent, m.title]).slice(0, 3)")
            gp.evaluate("document.querySelector('[data-hub=toggle]').click()"); wait_js(gp, "document.body.classList.contains('editing') && !!document.querySelector('.addbox') && [...document.querySelectorAll('.addbox')].some(x => x.offsetParent)", 10000)
            ab = gp.evaluate("(() => { const a = [...document.querySelectorAll('.addbox')].find(x => x.offsetParent), p = a.parentElement, at = a.getBoundingClientRect().top; const bs = [...p.querySelectorAll(':scope > .box')], o = +getComputedStyle(a).order; return bs.length > 1 && bs.every(b => +getComputedStyle(b).order < o && b.getBoundingClientRect().top < at) || [o, at, bs.map(b => getComputedStyle(b).order + '@' + Math.round(b.getBoundingClientRect().top))]; })()")
            gp.evaluate("document.querySelector('[data-hub=toggle]').click()")
            check('P63g (1.86.17) Info: a box shows a short time with the full date as its hint; editing, Add Box comes after every box',
                  mt and all(not t.startswith('Updated') and len(t) <= 22 and h.startswith('Updated ') for t, h in mt) and ab is True, (mt, ab))
            # (1.86.17) (1.88.0) Files on a phone: the places, search with New, then List, Grid and Sort; storage after the files; Cards' search box has its search icon
            gp.goto(B + '/web/files/', wait_until='domcontentloaded'); ready(); wait_js(gp, "!!(window.__files && __files.state().started)", 20000)
            fr = gp.evaluate("(() => { const t = s => Math.round(document.querySelector(s).getBoundingClientRect().top), h = s => Math.round(document.querySelector(s).getBoundingClientRect().height); return [t('#newb') + h('#newb') / 2 - t('.top .search') - h('.top .search') / 2, t('#sort') - t('#vsw'), Math.min(0, t('.top .search') - t('#tabs') - h('#tabs')), document.documentElement.scrollWidth <= innerWidth && t('.stcard') > t('#drop')]; })()")
            gp.goto(B + '/web/cards/', wait_until='domcontentloaded'); ready(); gp.wait_for_selector('#fq', timeout=10000)
            cq = gp.evaluate("getComputedStyle(document.getElementById('fq')).backgroundImage.includes('svg')")
            check('P63h (1.86.17) (1.88.0) Files on a phone: three short rows at the top (the places, search with New, the view with Sort), the storage card after the files, nothing wider than the screen; Cards search has its icon',
                  all(abs(x) <= 6 for x in fr[:3]) and fr[3] and cq, (fr, cq))
            gp.goto(B + '/web/home/', wait_until='domcontentloaded'); ready(); gp.wait_for_selector('#nextBg', timeout=10000); settle(gp)
            # (1.71.0) on a phone the next background waits 3 seconds after the page is ready
            BGS = "new Set(performance.getEntriesByType('resource').filter(r => /\\/(starter|photos)\\/[^?]+\\.(jpe?g|webp|png|avif)/i.test(r.name)).map(r => r.name.split('?')[0])).size"
            # measured from the page's own load event: when did the last background start loading?
            AFTER = "(() => { const n = performance.getEntriesByType('navigation')[0], r = performance.getEntriesByType('resource').filter(x => /\\/(starter|photos)\\/[^?]+\\.(jpe?g|webp|png|avif)/i.test(x.name)); return r.length ? Math.round(Math.max(...r.map(x => x.startTime)) - n.loadEventEnd) : null; })()"
            until(lambda: gp.evaluate(BGS) >= 2, 10000); wait = gp.evaluate(AFTER)
            check('P63c (1.71.0) Home on a phone: the next background starts loading about 3 seconds after the page is ready (0.6 s on a computer)', wait is not None and wait >= 2500, wait)
            gp.evaluate("window.__pulled = 0; document.getElementById('nextBg').addEventListener('click', () => window.__pulled++)")
            gp.evaluate(SWIPE, [195, 200, 200, 420]); gp.wait_for_timeout(300); pulled = gp.evaluate("window.__pulled")
            gp.evaluate(SWIPE, [195, 200, 200, 240]); gp.wait_for_timeout(300); small = gp.evaluate("window.__pulled")
            overs = gp.evaluate("document.documentElement.style.overscrollBehaviorY")
            # (1.84.7) on a touch screen the clock's grip and resize handle are out of sight until Show Grid and Handles is on
            GR = "(() => { const g = document.querySelector('.clock .pgrip'), r = document.querySelector('.clock .crs'); if (!g || !r) return null; const a = getComputedStyle(g), b = getComputedStyle(r); return [a.opacity, a.pointerEvents, b.opacity, b.pointerEvents]; })()"
            grip_hidden = gp.evaluate(GR)
            # (1.89.4) through the real switch: Home sets the class again from the saved choice each time it draws its cards, so a class added by hand could vanish
            SHOW = "on => { const c = document.getElementById('wGrid'); c.checked = on; c.dispatchEvent(new Event('change')); }"
            gp.evaluate(SHOW, True); until(lambda: (lambda g: bool(g) and float(g[0]) > .5 and g[1] == 'auto' and g[3] == 'auto')(gp.evaluate(GR)), 5000); grip_shown = gp.evaluate(GR); gp.evaluate(SHOW, False)
            check('P65b (1.84.7) on a phone the clock\'s drag grip and resize handle are hidden and cannot be touched; Show Grid and Handles brings them back', grip_hidden == ['0', 'none', '0', 'none'] and grip_shown is not None and float(grip_shown[0]) > .5 and grip_shown[1] == 'auto' and grip_shown[3] == 'auto', (grip_hidden, grip_shown))
            gctx.close()
            dctx = b.new_context(user_agent=UA, viewport={'width': 1280, 'height': 800}); dctx.add_cookies(cookies); dctx.route('**/*', handle); dp = dctx.new_page()
            dp.goto(B + '/web/links/', wait_until='domcontentloaded'); until(lambda: dp.evaluate("document.readyState === 'complete'"), 15000); dp.wait_for_selector('#tabs [role=tab]', timeout=10000); settle(dp)
            dp.evaluate(SWIPE, [900, 500, 300, 510]); dp.wait_for_timeout(400)
            desk = [dp.evaluate("(document.querySelector('#tabs [role=tab][aria-selected=true]') || {}).textContent || ''").strip(), '/web/links/' in dp.url]; dctx.close()
            check('P65 Home: pulling down from the top asks for the next background (a short pull does not, and the browser\'s own pull-to-reload is off there); a computer with a mouse has no swipes; no page error',
                  pulled == 1 and small == 1 and overs == 'none' and desk[0].endswith('One') and desk[1] and not gerr, (pulled, small, overs, desk, gerr))
        # P66 (1.59.1): on an iPhone app the status bar (clock, battery) sits over the page. Chromium can pretend to have one
        # (a 59 px notch); the bar's buttons must sit below it and stay reachable, and a strip covers it while the bar is slid away.
        if BROWSER == 'chromium':
            nctx = b.new_context(user_agent=UA, viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True); nctx.add_cookies(cookies); nctx.route('**/*', handle)
            np_ = nctx.new_page(); nctx.new_cdp_session(np_).send('Emulation.setSafeAreaInsetsOverride', {'insets': {'top': 59, 'topMax': 59, 'bottom': 34, 'bottomMax': 34, 'left': 0, 'right': 0}})
            notch = {}
            for app in ('settings', 'links', 'tasks'):
                np_.goto(B + '/web/%s/' % app, wait_until='domcontentloaded'); until(lambda: np_.evaluate("!!document.getElementById('ix-bar') && document.readyState === 'complete'"), 15000); settle(np_)
                notch[app] = np_.evaluate("""(() => { const b = document.getElementById('ix-bar'), btn = [...b.querySelectorAll('button, a')].filter(e => e.offsetParent !== null);
                  const tops = btn.map(e => e.getBoundingClientRect().top); document.documentElement.classList.add('ix-hide');
                  const strip = getComputedStyle(document.documentElement, '::before').height; document.documentElement.classList.remove('ix-hide');
                  return [Math.round(Math.min(...tops)), btn.length, Math.round(parseFloat(getComputedStyle(document.body).paddingTop)), strip] })()""")
            np_.click('#ix-bar [data-ix="menu"], #ix-bar .ix-menu'); until(lambda: np_.evaluate("!!document.querySelector('#ix-drawer.open, #ix-sheet.open')"), 5000)
            menu_ok = np_.evaluate("!!document.querySelector('#ix-drawer.open a[href], #ix-sheet.open button')"); nctx.close()
            check('P66 iPhone app: the bar\'s buttons sit below the status bar (the clock), the page starts below the bar, the menu opens to the other pages, and a strip stays behind the clock while the bar is slid away (1.59.1)',
                  all(v[0] >= 59 and v[1] >= 3 and v[2] >= 59 + 52 and v[3] == '59px' for v in notch.values()) and menu_ok, (notch, menu_ok))
        # P47: Home's refresh button (1.53). The next background is ready, so a press swaps at once; three quick presses on a slow
        # network give one change (it never starts over); when nothing arrives it gives up within about 20 s and the button works again.
        rctx = b.new_context(user_agent=UA, viewport={'width': 1280, 'height': 800}); rctx.route('**/*', handle); rctx.add_init_script(TRACK_REQUESTS)
        rctx.add_init_script("try{sessionStorage.setItem('hl-welcomed','1')}catch(e){}")
        net = {'delay': 0, 'hang': False}
        def bg_route(r):
            if r.request.resource_type in ('image', 'media') and '/hub/media/' not in r.request.url and ('starter' in r.request.url or '/photos/' in r.request.url or '/uploads/' in r.request.url):
                if net['hang']: return   # never answered
                if net['delay']: time.sleep(net['delay'])
            r.fallback()
        rp = rctx.new_page(); rp.route('**/*', bg_route)
        rp.goto(B + '/web/home/', wait_until='domcontentloaded')
        cur = lambda: rp.evaluate("(() => { const n = document.querySelector('#bg > .on'); return n ? (n.currentSrc || n.src || n.poster || '') : '' })()")
        until(cur, 15000); rp.wait_for_timeout(2500)   # the next one is fetched about 0.6 s after the first appears
        first = cur(); t0 = time.time(); rp.click('#nextBg'); until(lambda: cur() != first, 5000); quick = time.time() - t0
        rp.wait_for_timeout(300)
        net['delay'] = 2.5; second = cur(); t0 = time.time()
        rp.evaluate("document.getElementById('nextBg').click()")
        changes = []; rp.wait_for_timeout(150)
        dimmed = rp.evaluate("document.getElementById('bg').classList.contains('wait') || document.querySelector('#bg > .on') !== null && getComputedStyle(document.querySelector('#bg > .on')).filter !== 'none'") or cur() != second   # (or it swapped at once: that one was ready)
        rp.evaluate("document.getElementById('nextBg').click(); document.getElementById('nextBg').click()")
        end = time.time() + 9
        while time.time() < end:
            c = cur()
            if c != second and (not changes or changes[-1] != c): changes.append(c)
            if changes and time.time() - t0 > 6: break
            rp.wait_for_timeout(100)
        slow = time.time() - t0
        net['delay'] = 0; net['hang'] = True
        rp.wait_for_timeout(1500); rp.evaluate("document.getElementById('nextBg').click()")   # uses up the one that was ready...
        until(lambda: not rp.evaluate("document.getElementById('nextBg').classList.contains('spin')"), 20000, 250); rp.wait_for_timeout(1500)   # ...and the next one's download hangs
        rp.evaluate("document.getElementById('nextBg').click()"); t0 = time.time()
        freed = until(lambda: not rp.evaluate("document.getElementById('bg').classList.contains('wait') || document.getElementById('nextBg').classList.contains('spin')"), 25000, 250)
        gave_up = time.time() - t0
        net['hang'] = False; rctx.close()
        check('P47 Home refresh: a ready background swaps at once; on a slow network the picture dims (or swaps) at once and three quick presses never stack up; when nothing arrives the button frees itself within about 20 s',
              first and quick < 1.2 and 1 <= len(changes) <= 2 and dimmed and freed and gave_up < 22 and cur is not None, (first[-30:], round(quick, 2), [c[-25:] for c in changes], round(slow, 1), dimmed, freed, round(gave_up, 1)))
        # P35: a phone, logged in, all nine widgets in the Glass Dock: every dock button fits on the screen, and an open widget
        # does not sit on top of the chips (on a short screen they make way)
        subprocess.run(['php', '-r', "require '%s/web/home/lib.php'; $s = load_site(); $s['widgets']['style'] = 'dock'; write_json(SITE_FILE, clean_site($s));" % D], check=True)
        mctx = b.new_context(user_agent=UA, viewport={'width': 390, 'height': 700}); mctx.add_cookies(cookies); mctx.route('**/*', handle); mctx.add_init_script(TRACK_REQUESTS)
        mctx.add_init_script("try{sessionStorage.setItem('hl-welcomed','1');localStorage.setItem('hl-wshow','1')}catch(e){}")
        mp = mctx.new_page(); mp.goto(B + '/web/home/', wait_until='domcontentloaded'); until(lambda: mp.evaluate("document.querySelectorAll('#wDock .wdb').length") == 9, 10000); settle(mp)
        fit = mp.evaluate("(() => { const d = document.getElementById('wDock'); return [d.scrollWidth <= d.clientWidth + 1, [...d.children].every(b => { const r = b.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth }) ] })()")
        mp.click('#wDock [data-w=today]'); mp.wait_for_selector('#wQa', timeout=5000)
        chips = mp.evaluate("getComputedStyle(document.getElementById('wChips')).visibility")
        check('P35 on a phone all nine dock buttons fit on the screen, and an open widget does not cover the chips (they make way)', fit == [True, True] and chips == 'hidden', (fit, chips))
        mctx.close()
        # a visitor: the clock, no widgets, and nothing private in the page or asked of the server
        vctx = b.new_context(user_agent=UA, viewport={'width': 390, 'height': 844}); vctx.route('**/*', handle); vctx.add_init_script(TRACK_REQUESTS)
        vctx.add_init_script("try{sessionStorage.setItem('hl-welcomed','1');localStorage.setItem('hl-wshow','1')}catch(e){}")
        vreq = []; vctx.on('request', lambda r: vreq.append(r.url.replace(B, '')))
        vctx.on('request', lambda r: outside.append(r.url) if not r.url.startswith((B, 'data:', 'blob:')) else None)
        vp = vctx.new_page(); page_errors(vp, herr); vp.goto(B + '/web/home/', wait_until='domcontentloaded'); settle(vp)
        html = vp.content()
        v = vp.evaluate("[window.PUB.widgets, !document.getElementById('clock').hidden, document.body.classList.contains('has-widgets'), document.documentElement.scrollWidth - innerWidth]")
        asked = [u for u in vreq if any(k in u for k in ('/tasks/api.php', '/info/api.php', 'action=pad', 'tools-list.json'))]
        check('P28 a visitor (on a phone) sees the clock and no widgets: no widget settings in the page, no Tasks, Info or Scratch Pad request, nothing scrolls sideways',
              v[0] is None and v[1] and not v[2] and v[3] <= 1 and 'Lakeside Weekend' not in html and not asked, (v, asked))
        check('P29 Home asks no other site for anything (logged in or not), with no page error', not outside and not herr, (outside[:3], herr[:2]))
        vctx.close()
        # P30-P31: Links Settings > Icons from Google (1.51). Off at first: a link with no icon saved on the server shows its letter,
        # and the browser asks Google nothing (also not for an old saved service address). On: the browser asks the service.
        def links_data(web):
            code = ("require '%s/web/hub/core/lib/boot.php'; hub_write_guarded(hub_dir('links') . '/bookmarks.php', ['settings' => %s, 'tabs' => [['id' => 'daily', 'title' => 'Daily', "
                    "'categories' => [['id' => 'c1', 'title' => 'News', 'col' => 0, 'links' => [['title' => 'Example', 'url' => 'https://example.org/'], "
                    "['title' => 'Old Icon', 'url' => 'https://example.net/', 'icon' => 'https://www.google.com/s2/favicons?domain=example.net&sz=64']]]]]]]);") % (D, "['webIcons' => true]" if web else '[]')
            subprocess.run(['php', '-r', code], check=True)
        lctx = b.new_context(user_agent=UA, viewport={'width': 1280, 'height': 800}); lctx.route('**/*', handle); lctx.add_init_script(TRACK_REQUESTS)
        lout = []; lctx.on('request', lambda r: lout.append(r.url) if not r.url.startswith((B, 'data:', 'blob:')) else None)
        lp = lctx.new_page(); links_data(False); lp.goto(B + '/web/links/', wait_until='domcontentloaded'); lp.wait_for_selector('.ico', timeout=10000); settle(lp)
        off = (lp.evaluate("[...document.querySelectorAll('.ico')].map(e => e.textContent + (e.querySelector('img') ? '+img' : ''))"), list(lout))
        check('P30 Links: Icons from Google is off at first, so links without a saved icon show their letter and the browser asks Google nothing', off[0] == ['E', 'O'] and not off[1], off)
        links_data(True); lout.clear(); lp.reload(wait_until='domcontentloaded'); lp.wait_for_selector('.ico', timeout=10000); settle(lp)
        check('P31 ...turned on, the browser asks the favicon service for those icons', len([u for u in lout if urllib.parse.urlsplit(u).hostname == 'www.google.com' and urllib.parse.urlsplit(u).path.startswith('/s2/favicons')]) == 2, lout)
        lctx.close()
        # P46: visit counts (1.53). A visitor's click counts; only the logged-in owner sees the number; Show Visit Counts off
        # hides it and the clicks still count; an encrypted tab's links are never sent.
        links_data(False)
        vctx2 = b.new_context(user_agent='Visitor/2.0', viewport={'width': 1280, 'height': 800}); vctx2.route('**/*', handle); vctx2.add_init_script(TRACK_REQUESTS)
        vp2 = vctx2.new_page(); vp2.goto(B + '/web/links/', wait_until='domcontentloaded'); vp2.wait_for_selector('a.main[data-u]', timeout=10000); settle(vp2)
        sent = []; vp2.on('request', lambda r: sent.append(r.post_data or '') if 'action=visit' in r.url else None)
        vp2.evaluate("document.querySelector('a.main[data-u]').addEventListener('click', e => e.preventDefault(), { once: true })")   # stay on the page
        vp2.click('a.main[data-u]'); until(lambda: sent, 5000); vp2.wait_for_timeout(300)
        vis_badge = vp2.evaluate("document.querySelectorAll('.vc').length")
        vctx2.close()
        octx = b.new_context(user_agent=UA, viewport={'width': 1280, 'height': 800}); octx.add_cookies(cookies); octx.route('**/*', handle); octx.add_init_script(TRACK_REQUESTS)
        op2 = octx.new_page(); op2.goto(B + '/web/links/', wait_until='domcontentloaded'); op2.wait_for_selector('a.main[data-u]', timeout=10000); settle(op2)
        shown = op2.evaluate("[...document.querySelectorAll('a.main')].map(a => (a.closest('.row').querySelector('.vc') || {}).textContent || '')")
        vpos = op2.evaluate("[...document.querySelectorAll('.row .vc')].map(v => { const r = v.closest('.row').getBoundingClientRect(), b = v.getBoundingClientRect(); return [v.parentElement.classList.contains('row'), !v.closest('a'), Math.round(r.right - b.right)] })")
        subprocess.run(['php', '-r', "require '%s/web/hub/core/lib/boot.php'; $f = hub_dir('links') . '/bookmarks.php'; $d = hub_read_guarded($f); $d['settings']['visitCounts'] = false; hub_write_guarded($f, $d);" % D], check=True)
        op2.reload(wait_until='domcontentloaded'); op2.wait_for_selector('a.main[data-u]', timeout=10000); settle(op2)
        op2.evaluate("document.querySelector('a.main[data-u]').addEventListener('click', e => e.preventDefault(), { once: true })")
        with op2.expect_response(lambda r: 'action=visit' in r.url, timeout=5000) as rv: op2.click('a.main[data-u]')
        after_off = rv.value.json()
        hidden = op2.evaluate("document.querySelectorAll('.vc').length")
        octx.close()
        check('P59 a visit count sits at the end of its row (not inside the link, beside the name), lined up with the others (1.53.8)',
              vpos and all(x[0] and x[1] and 0 <= x[2] <= 16 for x in vpos), vpos)
        check('P46 Links visit counts: a visitor\'s click counts (no number shown to them); you see it; Show Visit Counts off hides the numbers and your clicks still count',
              any(host_of(x) == 'example.org' for x in sent) and vis_badge == 0 and shown[:1] == ['1'] and after_off.get('counted') is True and after_off.get('count') == 2 and hidden == 0, (sent[:1], vis_badge, shown, after_off, hidden))
        # ---- (1.84.4) Take the Tour in each page's Settings, and the Tour Quick Action in Ctrl+K (Tools has no Settings window)
        tc = b.new_context(user_agent=UA, viewport={'width': 1280, 'height': 800}); tc.add_cookies(cookies); tc.route('**/*', handle)
        tc.add_init_script("try{localStorage.setItem('ix-seen-ver','%s');localStorage.setItem('ix-tips',JSON.stringify({off:1}))}catch(e){}" % ver)
        tp = tc.new_page(); tours = {}
        for name, ready, opener in (('links', '.cat', "document.getElementById('settingsBtn').click()"), ('info', '#panels', "document.querySelector('[data-e=settings]').click()"),
                                    ('cards', '#list .row.item', "document.querySelector('[data-a=title]').click()"), ('tasks', '#list', "document.getElementById('psets').click()"), ('files', '#list', "document.getElementById('psets').click()")):
            tp.goto(B + '/web/%s/' % name, wait_until='domcontentloaded'); until(lambda: tp.evaluate("!!document.querySelector('%s')" % ready), 15000)
            tp.evaluate(opener); until(lambda: tp.evaluate("!!document.querySelector('[data-hub-tour]')"), 8000)
            tp.evaluate("document.querySelector('[data-hub-tour]').click()"); until(lambda: tp.evaluate("!!document.getElementById('ix-tour')"), 6000)
            dots = tp.evaluate("document.querySelectorAll('#ix-tour .ix-st-dots button').length"); lit = until(lambda: tp.evaluate("!!document.querySelector('.ix-spot')"), 3000)
            shut = tp.evaluate("![...document.querySelectorAll('dialog')].some(d => d.open)")
            for _ in range(8):
                if not tp.evaluate("!!document.getElementById('ix-tour')"): break
                tp.evaluate("(() => { const b = document.querySelectorAll('#ix-tour .ix-st-foot button'); b[b.length - 1].click() })()"); tp.evaluate('0')
            tours[name] = (dots, bool(lit), shut, until(lambda: not tp.evaluate("!!document.getElementById('ix-tour') || !!document.querySelector('.ix-spot')"), 3000) is not None)
        tp.goto(B + '/web/tools/', wait_until='domcontentloaded'); until(lambda: tp.evaluate("!!document.getElementById('tools-q')"), 20000)
        # on Tools Ctrl+K belongs to the page's own search, so the bar's search box is used
        tp.click('#ix-bar .ix-search input'); tp.keyboard.type('tour'); until(lambda: tp.evaluate("!!document.querySelector('.ix-act[data-act=tour]')"), 5000)
        tp.evaluate("document.querySelector('.ix-act[data-act=tour]').click()"); tools_tour = until(lambda: tp.evaluate("!!document.getElementById('ix-tour')"), 6000)
        check('P91 (1.84.4) Links, Info, Cards, Tasks and Files Settings each have Take the Tour: the window closes, a four-step tour lights up the page and it closes at the end; Tools has the tour in Ctrl+K',
              all(v[0] == 4 and v[1] and v[2] and v[3] for v in tours.values()) and len(tours) == 5 and bool(tools_tour), (tours, tools_tour))
        tc.close()
        # ---- (1.86.20) the narrowest phones (320 px): no page scrolls sideways, and in each Settings window (and Links' Colors)
        # a row's words keep a readable width (its buttons go under them) and no footer button is cut off
        nc = b.new_context(user_agent=UA, viewport={'width': 320, 'height': 640}, has_touch=True, is_mobile=True); nc.add_cookies(cookies); nc.route('**/*', handle)
        nc.add_init_script("try{localStorage.setItem('ix-seen-ver','%s');localStorage.setItem('ix-tips',JSON.stringify({off:1}))}catch(e){}" % ver)
        np_ = nc.new_page(); narrow = {}
        NARROW = """(() => { const W = document.documentElement.clientWidth, d = [...document.querySelectorAll('dialog')].find(x => x.open);
          const bad = [];
          if (document.scrollingElement.scrollWidth > W + 1) bad.push('page scrolls sideways');
          if (d) { const r = d.getBoundingClientRect(); if (r.left < -1 || r.right > W + 1) bad.push('window wider than the screen');
            const sb = d.querySelector('.ix-sb'); if (sb && sb.scrollWidth > sb.clientWidth + 1) bad.push('window scrolls sideways');
            for (const t of d.querySelectorAll('.ix-rc-t')) { const q = t.getBoundingClientRect(); if (q.width && q.width < 120 && t.textContent.trim().length > 12) bad.push('narrow ' + Math.round(q.width) + ' ' + t.textContent.trim().slice(0, 20)); }
            for (const x of d.querySelectorAll(':is(.ix-sf,.df,.act,.actions) :is(button,.btn)')) { const q = x.getBoundingClientRect(); if (q.width && (x.scrollWidth > x.clientWidth + 2 || q.left < r.left - 1 || q.right > r.right + 1)) bad.push('cut ' + x.textContent.trim()); } }
          return bad; })()"""
        for name, ready, opener in (('links', '.cat', "document.getElementById('settingsBtn').click()"), ('links-colors', '.cat', "document.getElementById('colorsBtn').click()"),
                                    ('info', '#panels', "document.querySelector('[data-e=settings]').click()"), ('cards', '#list .row.item', "document.querySelector('[data-a=title]').click()"),
                                    ('tasks', '#list', "document.getElementById('psets').click()"), ('files', '#list', "document.getElementById('psets').click()")):
            np_.goto(B + '/web/%s/' % name.split('-')[0], wait_until='domcontentloaded'); until(lambda: np_.evaluate("!!document.querySelector('%s')" % ready), 15000)
            page = np_.evaluate(NARROW)
            np_.evaluate(opener); until(lambda: np_.evaluate("[...document.querySelectorAll('dialog')].some(d => d.open)"), 8000); settle(np_)
            narrow[name] = page + np_.evaluate(NARROW)
        for t in ('general', 'security', 'health', 'updates'):
            np_.goto(B + '/web/settings/#' + t, wait_until='domcontentloaded'); until(lambda: np_.evaluate("!!document.querySelector('#ix-page .ix-rcw')"), 15000)
            narrow['settings-' + t] = np_.evaluate(NARROW)
        check('P92 (1.86.20) at 320 px no page scrolls sideways; in every page Settings window and Links Colors no row is squeezed beside its buttons and no footer button is cut',
              len(narrow) == 10 and not any(narrow.values()), narrow)
        nc.close()
        b.close()
finally:
    php.terminate(); shutil.rmtree(D, ignore_errors=True)
print('\n%d/%d passed' % (sum(res), len(res)))
sys.exit(0 if all(res) else 1)
