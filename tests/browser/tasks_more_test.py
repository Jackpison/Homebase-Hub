#!/usr/bin/env python3
"""Tasks in 1.72.0: more ways to repeat (chosen weekdays, the last day of the month) in the Add Task window, tasks typed in plain
words (the same list the server reads: tests/fixtures/quick_add.json), and connected calendars (fetched by the server from their address, shown
read-only in the Calendar and the day panel, the address never shown in full).
A small local server stands in for a calendar on the internet (port 8125, allowed by tests/lib/prepend.php only).
    python3 tests/browser/tasks_more_test.py build/site-update-X.Y.Z.zip [--browser chromium|firefox|webkit]   (port 8989)"""
import json, datetime, http.server, os, sys, threading, zoneinfo
sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'lib'))
from helpers import Site, Checks, stop_all, browser_login, wait_js, browser_name, launch, until, page_errors
from playwright.sync_api import sync_playwright

if len(sys.argv) < 2: sys.exit(__doc__)
BROWSER = browser_name(); ZIP = sys.argv[1]; check = Checks()
FIX = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'fixtures', 'calendar', 'family.ics')
TODAY = datetime.datetime.now(zoneinfo.ZoneInfo('Asia/Kolkata')).strftime('%Y%m%d')   # the site's default time zone


class Cal(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        body = open(FIX).read().replace('@TODAY@', TODAY).replace('\n', '\r\n').encode()
        self.send_response(200 if self.path == '/family.ics' else 404); self.send_header('Content-Type', 'text/calendar'); self.end_headers()
        if self.path == '/family.ics': self.wfile.write(body)
    def log_message(self, *a): pass


srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8125), Cal); threading.Thread(target=srv.serve_forever, daemon=True).start()
try:
    s = Site(ZIP, 8989)
    with sync_playwright() as p:
        b = launch(p, BROWSER); print('browser: %s %s' % (BROWSER, b.version))
        ctx = b.new_context(viewport={'width': 1360, 'height': 900}); pg = ctx.new_page(); errs = []
        page_errors(pg, errs)
        why = browser_login(pg, s.base); check('R0 logged in', not why, why)
        pg.goto(s.base + '/web/tasks/'); wait_js(pg, "typeof T !== 'undefined' && typeof openEditor === 'function'", 20000)

        # ---- repeats ----
        pg.click('#add'); wait_js(pg, "document.getElementById('dlg').open", 5000)
        pg.fill('#e-name', 'Gym'); pg.fill('#e-due', '2026-11-02')
        pg.select_option('#e-rep', 'custom'); pg.select_option('#e-unit', 'week')
        rows = pg.evaluate("[document.getElementById('e-wdrow').hidden, document.getElementById('e-onrow').hidden]")
        fit = pg.evaluate("(() => { const p = document.getElementById('e-n').parentElement.getBoundingClientRect(), u = document.getElementById('e-unit').getBoundingClientRect(); return u.right <= p.right + 1 && u.width > 60; })()")
        check('R1a Custom: the number and the Days/Weeks/Months choice sit side by side inside the window (the choice was pushed out)', fit)
        for v in ('1', '3', '5'): pg.check('#e-wd input[value="%s"]' % v)
        prev = pg.evaluate("document.getElementById('e-next').textContent")
        pg.click('#dlg .df button[type=submit]'); until(lambda: pg.evaluate("T.some(t => t.name === 'Gym')"), 5000)
        g = pg.evaluate("T.find(t => t.name === 'Gym').repeat")
        check('R1 Custom, weekly: the day toggles show (not the monthly choice), Mon, Wed and Fri are kept, and the next dates follow them',
              rows == [False, True] and g.get('wd') == [1, 3, 5] and prev.count(',') >= 3, (rows, g, prev))
        pg.click('#add'); wait_js(pg, "document.getElementById('dlg').open", 5000)
        pg.fill('#e-name', 'Rent'); pg.fill('#e-due', '2026-11-30'); pg.select_option('#e-rep', 'mlast')
        pg.click('#dlg .df button[type=submit]'); until(lambda: pg.evaluate("T.some(t => t.name === 'Rent')"), 5000)
        until(lambda: pg.evaluate("document.getElementById('status').textContent.indexOf('Saving') < 0"), 8000); pg.wait_for_timeout(500)
        saved = pg.evaluate("fetch('api.php', { cache: 'no-store' }).then(r => r.json()).then(j => j.tasks.filter(t => t.name === 'Gym' || t.name === 'Rent').map(t => [t.name, t.repeat]))")
        labels = pg.evaluate("[repLabel(T.find(t => t.name === 'Gym').repeat), repLabel(T.find(t => t.name === 'Rent').repeat)]")
        check('R2 the server keeps both rules, and they read "Every Mon, Wed and Fri" and "Monthly on the Last Day"',
              sorted(saved) == [['Gym', {'n': 1, 'unit': 'week', 'wd': [1, 3, 5]}], ['Rent', {'n': 1, 'unit': 'month', 'on': 'last'}]] and labels == ['Every Mon, Wed and Fri', 'Monthly on the Last Day'], (saved, labels))
        nd = pg.evaluate("[nextDate('2026-11-06', { n: 1, unit: 'week', wd: [1, 3, 5] }), nextDate('2027-01-31', { n: 1, unit: 'month', on: 'last' }, 31), nextDate('2026-11-10', { n: 1, unit: 'month', on: 'nth', nth: 2, dow: 2 })]")
        check('R3 the page works out the next dates like the server (Fri -> Mon; 31 Jan -> 28 Feb; 2nd Tuesday -> 8 Dec)', nd == ['2026-11-09', '2027-02-28', '2026-12-08'], nd)

        # ---- a task typed in plain words ----
        f = json.load(open(os.path.join(os.path.dirname(os.path.dirname(FIX)), 'quick_add.json')))
        got = pg.evaluate("f => f.cases.map(c => { const p = parseQuick(c.text, '', f.now); return { name: p.name, due: p.due, time: p.time, repeat: p.repeat, price: p.price, cur: p.cur }; })", f)
        off = [(c['text'], {k: (g[k], c[k]) for k in g if g[k] != c[k]}) for c, g in zip(f['cases'], got) if any(g[k] != c[k] for k in g)]
        check('Q1 the page reads %d typed tasks the way the server does (9.30pm, noon, every Friday, 5/12, a price)' % len(got), len(got) > 80 and not off, off[:4])
        pg.fill('#qadd', 'This needs to be done at 9.30pm'); wait_js(pg, "document.getElementById('qsee').textContent.includes('9:30')", 5000)
        see = pg.inner_text('#qsee'); pg.keyboard.press('Enter'); until(lambda: pg.evaluate("T.some(t => t.name === 'This needs to be done')"), 5000)
        t = pg.evaluate("T.find(t => t.name === 'This needs to be done')")
        check('Q2 what was understood shows under the box while typing, and the task keeps its time', 'This needs to be done' in see and t['time'] == '21:30' and bool(t['due']) and pg.is_hidden('#qsee'), (see, t))

        # ---- saving, while other things change the list ----
        idle = lambda: until(lambda: pg.evaluate("!saving && !saveT && !again && ver === savedVer"), 8000)
        api = lambda body: pg.evaluate("b => fetch('api.php', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Hub-CSRF': HUB.csrf ? HUB.csrf() : '' }, body: JSON.stringify(b) }).then(r => r.json())", body)
        names = lambda: pg.evaluate("fetch('api.php', { cache: 'no-store' }).then(r => r.json()).then(j => j.tasks.map(t => t.name))")
        idle(); pg.fill('#qadd', 'Buy stamps tomorrow'); pg.keyboard.press('Enter'); idle()
        pg.click('.snack button'); idle()
        check('S1 Undo after the save has come back takes the new task away (it did nothing)', not pg.evaluate("T.some(t => t.name === 'Buy stamps')") and 'Buy stamps' not in names(), names())
        pg.evaluate("(() => { const t = T.find(t => t.name === 'Gym'); touch(); openEditor(t); })()"); idle()   # the answer of a save arrives while the window is open
        pg.fill('#e-name', 'Gym with Sam'); pg.click('#dlg .df button[type=submit]'); idle()
        check('S2 a task edited while a save was on its way keeps the edit (it was lost)', 'Gym with Sam' in names(), names())
        srv_add = s.req(s.base + '/web/tasks/api.php', data=json.dumps({'action': 'quick_add', 'text': 'From the phone'}).encode(), method='POST', hdr={'Content-Type': 'application/json', 'X-Hub-CSRF': s.csrf})
        pg.fill('#qadd', 'From this page'); pg.keyboard.press('Enter'); idle(); n = names()
        check('S3 a task added somewhere else meanwhile (Telegram, Home) and one added here are both kept, without "make your change again"', srv_add.get('ok') and 'From the phone' in n and 'From this page' in n and pg.evaluate("T.some(t => t.name === 'From the phone')"), (srv_add, n))
        rid = pg.evaluate("T.find(t => t.name === 'Rent').id"); s.php("require '%s/web/tasks/lib.php'; tasks_modify(function (&$d) { foreach ($d['tasks'] as &$t) if ($t['name'] === 'Rent') $t['price'] = 900; return true; });" % s.dir)
        pg.evaluate("(() => { const t = T.find(t => t.name === 'Rent'); t.notes = 'mine'; touch(); })()"); idle(); r = pg.evaluate("id => { const t = T.find(t => t.id === id); return [t.price, t.notes]; }", rid)
        check('S4 the same task changed in both places: the one saved first stays, and the page says so', r == [900, ''] and 'another window' in pg.inner_text('body'), r)
        pg.evaluate("(() => { T.find(t => t.name === 'Rent').price = null; touch(); })()"); idle()
        s.php("require '%s/web/tasks/lib.php'; tasks_add_text('While you were away');" % s.dir)
        pg.evaluate("fresh = 0; document.dispatchEvent(new Event('visibilitychange'))")
        check('S5 back on the page, what changed meanwhile is there without a reload', until(lambda: pg.evaluate("T.some(t => t.name === 'While you were away')"), 8000))
        pg.evaluate("setView('view', 'cal')"); pg.fill('#agq', 'half a tho'); pg.evaluate("render()")
        check('S6 the box of the day panel keeps what is being typed when the page redraws', pg.evaluate("[document.getElementById('agq').value, document.activeElement.id]") == ['half a tho', 'agq'])
        with pg.expect_download() as dl: pg.evaluate("document.getElementById('xics').click()")
        ics = open(dl.value.path(), encoding='utf-8').read()
        check('S7 the calendar file keeps chosen weekdays and says the time zone (Mon, Wed and Fri became every week)', 'BYDAY=MO,WE,FR' in ics and 'TZID=Asia/Kolkata' in ics, ics[:400])

        # ---- other calendars ----
        pg.evaluate("V.view = 'cal'; V.calV = 'month'; render()"); pg.click('.calside .caln'); pg.wait_for_selector('#cdlg[open]')
        pg.click('#cdlg [data-w=add]'); none = pg.inner_text('#cdlg .err')
        pg.fill('#cdlg [data-f=url]', 'ftp://example.com/x.ics'); pg.click('#cdlg [data-w=add]'); until(lambda: 'https://' in pg.inner_text('#cdlg .err'), 8000)
        bad = pg.evaluate("SUBS.cals.length")
        pg.fill('#cdlg [data-f=url]', 'http://127.0.0.1:8125/none.ics'); pg.click('#cdlg [data-w=add]'); until(lambda: '404' in pg.inner_text('#cdlg .err'), 8000)
        lost = (pg.evaluate("SUBS.cals.length"), pg.inner_text('#cdlg .err'), pg.input_value('#cdlg [data-f=url]'))
        check('R4 no address, one that is not a calendar\'s and one that answers 404 are refused with the reason, and what was typed stays', 'first' in none and bad == 0 and lost[0] == 0 and '404' in lost[1] and 'none.ics' in lost[2], (none, bad, lost))
        pg.fill('#cdlg [data-f=url]', 'http://127.0.0.1:8125/family.ics'); pg.fill('#cdlg [data-f=name]', 'Family'); pg.click('#cdlg [data-col="#f472b6"]'); pg.click('#cdlg [data-w=add]')
        until(lambda: pg.evaluate("SUBS.cals.length === 1 && !document.getElementById('cdlg').open"), 15000)
        c = pg.evaluate("SUBS.cals[0]")
        check('R4b a calendar address is fetched and kept with its name and color; only a shortened address comes back', c['name'] == 'Family' and c['color'] == '#f472b6' and c['n'] == 4 and '…' in c['show'] and 'url' not in c, c)
        cal = pg.evaluate("[[...document.querySelectorAll('#vcal .cd.today .evp')].map(e => e.textContent), [...document.querySelectorAll('#agenda .evr b')].map(e => e.textContent)]")
        check('R5 today in the Calendar shows the calendar\'s events, and the day panel lists them "From Your Calendars"', any('School play' in x for x in cal[0]) and sorted(cal[1]) == ['Piano lesson', 'School play'], cal)
        tick = '.calside [data-cal="%s"]' % c['id']; pg.click(tick); hid = pg.evaluate("document.querySelectorAll('#vcal .evp').length"); pg.click('.calside [data-cal=me]')
        mine = pg.evaluate("document.querySelectorAll('#vcal .cd .pl').length"); pg.reload(); wait_js(pg, "typeof loaded !== 'undefined' && loaded && SUBS.cals.length === 1 && !!document.querySelector('.calside [data-cal=me]')", 20000)
        kept = pg.evaluate("[...document.querySelectorAll('.calside [data-cal]')].map(b => b.getAttribute('aria-pressed'))")
        pg.click('.calside [data-cal=me]'); pg.click(tick)
        check('R5b a tick hides one calendar or my own tasks, this browser remembers it, and a second press brings it back', hid == 0 and mine == 0 and kept == ['false', 'false'] and pg.evaluate("document.querySelectorAll('#vcal .evp').length") > 0, (hid, mine, kept))
        n = pg.evaluate("T.length"); pg.click('#agenda .evr:has-text("School play")'); pg.wait_for_selector('#vdlg.s-ev[open]'); card = pg.inner_text('#vdlg')
        pg.click('#vdlg [data-c=evtask]'); wait_js(pg, "document.getElementById('dlg').open", 5000); nm = pg.input_value('#e-name'); pg.keyboard.press('Escape'); until(lambda: not pg.evaluate("document.getElementById('dlg').open"), 5000)
        check('R5c an event opens its own card (calendar, time, date), and Add as a Task fills the task window with it', 'Family' in card and 'All Day' in card and nm == 'School play' and pg.evaluate("T.length") == n, (card, nm))
        # ---- (1.72.0) Home: Upcoming Bills, Recent Links, Recent Files, Server Status, and Today with the calendar's events ----
        pg.keyboard.press('Escape')
        pg.evaluate("T.push({ id: 'billtest01', name: 'Electricity', due: todayS(), repeat: { n: 1, unit: 'month' }, price: 1200, cur: 'INR', status: 'active' }); save()")
        until(lambda: pg.evaluate("document.getElementById('status').textContent.indexOf('Saving') < 0"), 8000); pg.wait_for_timeout(400)
        s.php("require '%s/web/home/lib.php'; $x = load_site(); $x['widgets']['style'] = 'glance'; foreach ($x['widgets']['list'] as &$w) $w['on'] = in_array($w['id'], ['today', 'bills', 'recent', 'files', 'status'], true); unset($w); write_json(SITE_FILE, $x);" % s.dir)
        pg.goto(s.base + '/web/links/'); wait_js(pg, "!!(window.HUB && HUB.isAdmin())", 20000)
        pg.evaluate("(() => { const d = document.createElement('div'); d.className = 'links'; d.innerHTML = '<a data-u=\"https://example.com/garden\" href=\"#\">Garden Centre</a>'; document.body.appendChild(d); d.querySelector('a').addEventListener('click', e => e.preventDefault()); d.querySelector('a').click(); })()")
        pg.evaluate("sessionStorage.setItem('hub-find-files', JSON.stringify([{ n: 'Lease.pdf', d: '', t: Date.now() - 3600e3 }, { n: 'Photo.jpg', d: 'Holiday', t: Date.now() }]))")
        pg.goto(s.base + '/web/home/'); wait_js(pg, "document.querySelectorAll('#wCards .wcard').length === 5 && ![...document.querySelectorAll('#wCards .wcard')].some(c => c.textContent.includes('…'))", 20000)
        cards = pg.evaluate("Object.fromEntries([...document.querySelectorAll('#wCards .wcard')].map(c => [c.dataset.w, c.textContent.replace(/\\s+/g, ' ').trim()]))")
        check('W1 Upcoming Bills shows what is left to pay this month (the priced task, in rupees)', '1,200' in cards.get('bills', ''), cards.get('bills'))
        check('W2 Recent Links lists the link just opened in Links (kept on this device)', 'Garden Centre' in cards.get('recent', ''), cards.get('recent'))
        check('W3 Recent Files lists the newest file names first, once Files has opened them in this tab', cards.get('files', '').find('Photo.jpg') >= 0 and cards.get('files', '').find('Photo.jpg') < cards.get('files', '').find('Lease.pdf'), cards.get('files'))
        check('W4 Server Status says how the site stands (the same overview as Settings)', any(w in cards.get('status', '') for w in ('All good', 'thing')), cards.get('status'))
        pg.evaluate("document.querySelector('#wCards .wcard[data-w=today]').click()"); wait_js(pg, "!!document.querySelector('.wev')", 8000)
        evs = pg.evaluate("[...document.querySelectorAll('.wev .wr-n')].map(e => e.textContent)")
        check('W5 Today lists today\'s events from the calendar you follow (read-only)', 'School play' in evs and 'Piano lesson' in evs, evs)
        pg.goto(s.base + '/web/tasks/'); wait_js(pg, "typeof T !== 'undefined' && typeof openEditor === 'function'", 20000)
        pg.evaluate("setView('view', 'cal')"); wait_js(pg, "!!document.querySelector('.calside .calr:nth-of-type(2) [data-caledit], .calside [data-caledit]')", 8000)
        pg.click('.calside [data-caledit="%s"]' % c['id']); pg.wait_for_selector('#cdlg[open]'); pg.fill('#cdlg [data-f=name]', 'Home and School'); pg.click('#cdlg [data-w=save]')
        until(lambda: pg.evaluate("SUBS.cals[0].name === 'Home and School' && !document.getElementById('cdlg').open"), 10000)
        check('R5d a connected calendar can get another name, and its events stay', pg.evaluate("SUBS.cals[0].name === 'Home and School' && SUBS.cals[0].n === 4"))
        pg.click('.calside [data-caledit="%s"]' % c['id']); pg.wait_for_selector('#cdlg[open]')
        pg.once('dialog', lambda d: d.accept()); pg.click('#cdlg [data-w=del]'); gone = until(lambda: pg.evaluate("SUBS.cals.length === 0 && SUBS.events.length === 0 && !document.getElementById('cdlg').open"), 8000)
        check('R6 Disconnect removes the calendar and its events', gone)
        pg.evaluate("setView('view', 'list'); setView('f', 'all')")
        # (1.84.10) a long list: the date formatter is cached and rows off the screen are not drawn until they are near; the text is unchanged
        st = s.req(s.base + '/web/tasks/api.php'); H = {'Content-Type': 'application/json', 'X-Hub-CSRF': s.csrf}
        many = [{'id': 'm%04d' % i, 'name': 'Long list %d' % i, 'due': '2026-12-%02d' % (1 + i % 28), 'repeat': {'n': 1, 'unit': 'none'}} for i in range(300)]
        sv = s.req(s.base + '/web/tasks/api.php', data=json.dumps({'action': 'save', 'rev': st['rev'], 'tasks': many, 'log': {}, 'settings': st.get('settings', {})}).encode(), method='POST', hdr=H)
        pg.goto(s.base + '/web/tasks/'); wait_js(pg, "typeof T !== 'undefined' && document.querySelectorAll('#list .row').length >= 300", 20000)
        same = pg.evaluate("""(() => { const shapes = [undefined, {day: 'numeric', month: 'short'}, {weekday: 'long', day: 'numeric', month: 'long'}, {weekday: 'short', day: 'numeric', month: 'short'}];
          return ['2026-12-05', '2027-02-28', '2026-01-01'].every(d => shapes.every(o => fmtD(d, o) === parse(d).toLocaleDateString(LOC(), o || {day: 'numeric', month: 'short', year: 'numeric'}))); })()""")
        cv = pg.evaluate("getComputedStyle(document.querySelector('#list .row')).contentVisibility")
        check('R8 300 tasks: the list draws every row, rows off the screen are skipped until near (content-visibility), and the date text is the same as before', sv.get('ok') and same and cv == 'auto', (sv.get('ok'), same, cv))
        # (1.89.19) a task added just before the page was left got lost: saving waited a third of a second
        st = s.req(s.base + '/web/tasks/api.php')
        s.req(s.base + '/web/tasks/api.php', data=json.dumps({'action': 'save', 'rev': st['rev'], 'tasks': [], 'log': {}, 'settings': st.get('settings', {})}).encode(), method='POST', hdr=H)
        kept = {}
        for name, sent in (('at once', False), ('with the save on its way', True)):
            pg.goto(s.base + '/web/tasks/'); wait_js(pg, "typeof T !== 'undefined' && loaded && T.length < 5", 20000)
            pg.fill('#qadd', 'Left ' + name)
            if sent:
                with pg.expect_request(lambda r: r.method == 'POST' and 'tasks/api.php' in r.url): pg.press('#qadd', 'Enter')
            else: pg.press('#qadd', 'Enter')
            pg.goto(s.base + '/web/links/')
            kept[name] = bool(until(lambda: 'Left ' + name in json.dumps(s.req(s.base + '/web/tasks/api.php')), 8000))
        check('R9 (1.89.19) a task added just before the page is left is kept', all(kept.values()), kept)
        check('R7 no page error', not errs, errs)
        b.close()
finally:
    srv.shutdown(); stop_all()
sys.exit(check.done())
