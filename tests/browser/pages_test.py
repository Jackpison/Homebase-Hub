#!/usr/bin/env python3
"""Every page and every Settings section in a real browser, with demo data: no page error, no broken request, and the Cards Excel export opens.
Home's own widgets, clock and backgrounds are in home_test.py.
  python3 tests/browser/pages_test.py build/site-update-X.Y.Z.zip
Needs PHP 8.3+ and Playwright with Chromium (or --browser firefox|webkit); openpyxl is used to read the Excel file when it is installed.
Nothing leaves this computer: every request to another site is blocked."""
import io, json, os, re, subprocess, sys, urllib.parse, zipfile

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'lib'))
from helpers import ROOT, page_errors, browser_login, CSP_REPORTER, TRACK_REQUESTS, settle, until, wait_js
from page_site import UA, PW, page_site


def host_of(body):
    """The host of the "url" in a visit request's JSON body ('' if there is none): compared exactly, never as a piece of text."""
    try: return urllib.parse.urlsplit(json.loads(body or '{}').get('url', '')).hostname or ''
    except (ValueError, AttributeError): return ''


with page_site(__doc__, 8195) as k:
    BROWSER, B, D, b, check, cookies, ver, handle = k.BROWSER, k.B, k.D, k.b, k.check, k.cookies, k.ver, k.handle
    CSP, call = k.CSP, k.call
    panes = re.findall(r"\['([a-z]+)', tr\('[A-Z][^']*'\), ICON", open(D + '/web/hub/docs/src/hub/core/shell-admin.src.js', encoding='utf-8').read())
    ctx = b.new_context(user_agent=UA, accept_downloads=True, viewport={'width': 1280, 'height': 860})
    ctx.add_init_script("try{localStorage.setItem('ix-seen-ver','%s')}catch(e){}" % ver)
    ctx.add_init_script(CSP_REPORTER)
    ctx.add_init_script(TRACK_REQUESTS)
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
    # (1.90.3) Info: two small crashes the strict type check pointed at
    pg.goto(B + '/web/info/', wait_until='domcontentloaded'); until(lambda: pg.evaluate("document.querySelectorAll('.box').length > 0"), 10000); settle(pg); errs.clear()
    slash = pg.evaluate("""(() => { Object.defineProperty(document, 'activeElement', { configurable: true, get: () => null });
      document.dispatchEvent(new KeyboardEvent('keydown', { key: '/', bubbles: true })); delete document.activeElement; return document.activeElement.type || document.activeElement.tagName; })()""")
    gone = pg.evaluate("(async () => { const was = server; let said = ''; server = false; try { await saveBoxList({ id: 'no-such-tab', boxes: [] }, [], x => { said = x; }, null); } catch (e) { said = 'crash: ' + e.message; } server = was; return said; })()")
    check('P8b Info: "/" opens a search also when nothing has the focus, and saving the boxes of a tab that is gone says so', slash in ('search', 'text') and gone == "The tabs weren't changed." and not errs, (slash, gone, errs[:2]))
    # (1.90.4) Info: the page threw itself up and slid back on Enter, on a paste and on deleting, because the box collapsed for a moment to be measured.
    # Every frame is looked at for a move away and back (a page that got shorter may end higher): with the box sized by the browser, and measured by the page (browsers without field-sizing).
    JUMP = """async () => { const frame = () => new Promise(requestAnimationFrame), b = TABS.flatMap(t => t.boxes).find(x => x.el && x.el.info.offsetParent);
      const text = Array.from({ length: 60 }, (_, i) => 'Line ' + i).join('\\n'); openEditor(b, text, 'Jump'); const ta = b.el.ta, out = {};
      for (const [name, from, put] of [['enter', 0, '\\n'], ['paste', 0, 'pasted\\n'.repeat(3)], ['delete', 120, '']]) {
        ta.setSelectionRange(ta.value.length - from, ta.value.length); const r = ta.getBoundingClientRect(); scrollTo({ top: scrollY + r.bottom - innerHeight / 2, behavior: 'instant' }); await frame(); await frame();
        const y = scrollY, tall = ta.offsetHeight, seen = [y]; if (put) document.execCommand('insertText', false, put); else document.execCommand('delete');
        for (let n = 0; n < 40; n++) { await frame(); seen.push(scrollY); }
        const away = Math.max(Math.min(y, scrollY) - Math.min(...seen), Math.max(...seen) - Math.max(y, scrollY)); out[name] = [Math.round(away), Math.sign(ta.offsetHeight - tall), ta.scrollHeight <= ta.clientHeight + 1]; }
      closeEditor(b); return [typeof FITS === 'undefined' ? null : FITS, out]; }"""
    jump = []
    for old in (False, True):
        jc = b.new_context(user_agent=UA, viewport={'width': 1280, 'height': 860}); jc.add_cookies(cookies); jc.route('**/*', handle)
        if old: jc.add_init_script("{ const s = CSS.supports.bind(CSS); CSS.supports = (...a) => !String(a[0]).includes('field-sizing') && s(...a); addEventListener('DOMContentLoaded', () => { const c = new CSSStyleSheet(); c.replaceSync('textarea{field-sizing:fixed!important}'); document.adoptedStyleSheets = [c]; }); }")
        jp = jc.new_page(); jp.goto(B + '/web/info/'); wait_js(jp, "document.querySelectorAll('.box').length > 0", 20000); jump.append(jp.evaluate(JUMP)); jc.close()
    check('P8c (1.90.4) Info: the page never jumps away and back on Enter, on a paste or on deleting in a long box, and the box still fits its text', jump[1][0] is False
          and all(r == {'enter': [0, 1, True], 'paste': [0, 1, True], 'delete': [0, -1, True]} for _, r in jump), jump)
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
    # (1.89.2) the Information box is gone; text somebody still has in it is offered to copy and is deleted with Undo
    none = pg.evaluate("[document.getElementById('oldnote').hidden, document.body.innerText.includes('Information'), document.getElementById('sync').offsetHeight]")
    pg.evaluate("NOTES = 'my old words'; persist()"); wait_js(pg, "document.getElementById('sync').textContent.indexOf('Saved') === 0", 10000)
    pg.reload(wait_until='domcontentloaded'); pg.wait_for_selector('#list .row.item', timeout=15000); wait_js(pg, "!document.getElementById('oldnote').hidden", 5000)
    kept = pg.evaluate("[!document.getElementById('oldnote').hidden, NOTES]")
    pg.click('#ondel'); wait_js(pg, "document.getElementById('oldnote').hidden", 5000); wait_js(pg, "!!document.querySelector('#ix-toast.on .ix-tact')", 5000); gone = pg.evaluate("NOTES")
    pg.evaluate("document.querySelector('#ix-toast .ix-tact').click()"); wait_js(pg, "!document.getElementById('oldnote').hidden", 5000); back = pg.evaluate("NOTES")
    pg.evaluate("NOTES = ''; document.getElementById('oldnote').hidden = true; persist()"); wait_js(pg, "document.getElementById('sync').textContent.indexOf('Saved') === 0", 10000)
    check('P15c (1.89.2) Cards has no Information box and no "Saved to your server" line; text left in the old box is offered to copy, one press deletes it, and Undo brings it back',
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
    check('P61 Cards Settings looks like Links and Info: General (Page Title, Currency), Privacy (Hide From Visitors, Always On since 1.84.14), then Look with Column Order, Text Sizes and Edit Bar (buttons)',
          cs == [['General', 'Privacy', 'Look'], [['Page Title', 'INPUT'], ['Currency', 'SELECT'], ['Cards Tour', 'BUTTON'], ['Hide From Visitors', 'SPAN'], ['Column Order', 'BUTTON'], ['Text Sizes', 'BUTTON'], ['Edit Bar', 'DIV']]], cs)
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
        sel = lambda: gp.evaluate("(document.querySelector('#tabs [role=tab][aria-selected=true] span') || {}).textContent || ''")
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
        # (1.89.7) a link's address may hold the marks for highlight and strike (share links often end in ==), and marks may stand around a link
        ln = gp.evaluate("""() => ['https://a.com/?s=ab==', 'https://a.com/?q==b==c', 'https://a.com/~~b~~', '==https://a.com/x==', '~~https://a.com/x~~', '**https://a.com/x**', 'see "https://a.com/x".'].map(t => {
            const d = document.createElement('template'); d.innerHTML = rich(t); const a = d.content.querySelector('a'), m = d.content.querySelector('mark, s, b');
            return [a.getAttribute('href'), a.textContent, m ? m.tagName : '', d.content.textContent === t.replace(/^(==|~~|[*]{2})(.*)\\1$/, '$2')]; })""")
        L = 'https://a.com/x'
        check('P97 (1.89.7) Info: a link keeps its whole address, == and ~~ included, and can be highlighted, struck through or bold',
              ln == [[u, u, '', True] for u in ('https://a.com/?s=ab==', 'https://a.com/?q==b==c', 'https://a.com/~~b~~')] + [[L, L, k, True] for k in ('MARK', 'S', 'B', '')], ln)
        bad = gp.evaluate("""() => { const W = ['<img src=x onerror=1>', '"', "'", '<', '>', '&', '==', '~~', '**', '*', '`', '```', '\\n', '[red]', '[/red]', '[x](https://a.b/', '](', ')', 'https://a.com/', 'javascript:1', '" onclick=1 ', ' ', '\\u0000', '0', ':', '- [ ] ', '# ', '> ', '1. ', '='],
            OK = { DIV: 'class style data-ln', PRE: '', BUTTON: 'type class', B: 'class style', I: '', S: '', MARK: 'class', CODE: '', A: 'href target rel', SPAN: 'class role aria-checked', HR: '', BR: '' }, end = performance.now() + 1500; let x = 7, n = 0;
            const rnd = k => (x = Math.imul(x, 48271) >>> 0, x % k);   // the same notes every run
            while (performance.now() < end) { n++; let s = ''; for (let k = 1 + rnd(12); k--;) s += W[rnd(W.length)];
              const d = document.createElement('template'); d.innerHTML = rich(s);
              for (const e of d.content.querySelectorAll('*:not(svg, svg *)')) if (!(e.tagName in OK) || [...e.attributes].some(t => !OK[e.tagName].split(' ').includes(t.name)) || (e.tagName === 'A' && !/^https?:/.test(e.getAttribute('href')))) return s; }
            return n > 500 ? '' : 'only ' + n + ' notes tried'; }""")
        check('P98 (1.89.7) Info: whatever is typed into a note, only the tags of its own formatting come out, with their own attributes (thousands of hostile notes)', bad == '', bad)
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
        desk = [dp.evaluate("(document.querySelector('#tabs [role=tab][aria-selected=true] span') || {}).textContent || ''").strip(), '/web/links/' in dp.url]; dctx.close()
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
    check('P31 ...turned on, the browser asks the favicon service for those icons, and nothing else', len(set(lout)) == 2 and all(urllib.parse.urlsplit(u).hostname == 'www.google.com' and urllib.parse.urlsplit(u).path.startswith('/s2/favicons') for u in lout), lout)   # WebKit asks again for a picture that was refused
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
        np_.goto(B + '/web/settings/#' + t, wait_until='domcontentloaded'); until(lambda: np_.evaluate("!!document.querySelector('#ix-page .ix-rc')"), 15000)
        narrow['settings-' + t] = np_.evaluate(NARROW)
    check('P92 (1.86.20) at 320 px no page scrolls sideways; in every page Settings window and Links Colors no row is squeezed beside its buttons and no footer button is cut',
          len(narrow) == 10 and not any(narrow.values()), narrow)
    nc.close()
k.finish()
