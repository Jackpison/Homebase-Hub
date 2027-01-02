#!/usr/bin/env python3
"""Instant pages and Offline Reading (1.72.0).
  * Instant pages: Links, Info, Cards and Tasks show this tab's last data at once while the fresh data loads (html.ix-stale; the pencil
    waits), then the fresh data; Log Out clears the copy.
  * Offline Reading: off by default (no service worker); the switch in Settings > Overview > Start Here registers one for the whole site;
    without a connection the pages open from the copy, read-only, with a note; back online they load fresh; Log Out deletes the copy;
    switching it off removes the worker and the copy.
  * Faster Pages (1.89.12): in a browser that can't prepare pages itself, the owner's browser keeps the empty page layouts and shows them
    at once: no data in them, new ones after an update, gone after Log Out, and side by side with Offline Reading.
    python3 tests/browser/offline_test.py build/site-update-X.Y.Z.zip [--browser chromium|firefox|webkit]   (port 8984)"""
import json, os, subprocess, sys, time
sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'lib'))
from helpers import SEED, Site, Checks, stop_all, browser_login, wait_js, browser_name, launch, until, page_errors
from playwright.sync_api import sync_playwright

if len(sys.argv) < 2: sys.exit(__doc__)
BROWSER = browser_name(); ZIP = sys.argv[1]; check = Checks()
STATE = """(() => ({ url: location.href, title: document.title, ready: document.readyState, online: navigator.onLine,
  sw: !!(navigator.serviceWorker && navigator.serviceWorker.controller), cls: document.documentElement.className, cols: document.querySelectorAll('#grid .col').length,
  note: !!document.getElementById('ix-offl'), log: JSON.parse(sessionStorage.getItem('navlog') || '[]'), grid: ((document.getElementById('grid') || {}).textContent || '').slice(0, 160), body: (document.body ? document.body.innerText : '').slice(0, 200) }))()"""
SNAPS = "Object.keys(sessionStorage).filter(k => k.startsWith('hub-snap-')).sort()"
try:
    s = Site(ZIP, 8984)
    subprocess.run(['php', SEED, s.dir], capture_output=True)
    with sync_playwright() as p:
        b = launch(p, BROWSER, worker=True); print('browser: %s %s' % (BROWSER, b.version))
        ctx = b.new_context(viewport={'width': 1280, 'height': 900}); errs = []
        # a log of how each page was reached and, for a page change a script started, where in the script (for F7, see STATE)
        ctx.add_init_script("""(() => { try { const add = (x) => { const l = JSON.parse(sessionStorage.getItem('navlog') || '[]'); l.push(x); sessionStorage.setItem('navlog', JSON.stringify(l.slice(-12))); };
          const n = performance.getEntriesByType('navigation')[0]; add('load ' + location.pathname + ' ' + (n ? n.type : '?') + (document.prerendering ? ' prerender' : ''));
          if (window.navigation) navigation.addEventListener('navigate', (e) => add('go ' + e.navigationType + ' ' + new URL(e.destination.url).pathname + ' from ' + location.pathname + ' ' + String(new Error().stack || '').split('\\n').slice(1, 4).join(' | ')));
        } catch (e) {} })()""")
        pg = ctx.new_page()
        page_errors(pg, errs)
        why = browser_login(pg, s.base); check('F0 logged in', not why, why)

        # two tasks to see (the demo data has none): added through the page, as a person would
        pg.goto(s.base + '/web/tasks/'); wait_js(pg, "typeof T !== 'undefined' && typeof save === 'function' && !document.documentElement.classList.contains('ix-stale') && performance.getEntriesByType('resource').some(r => /tasks\\/api\\.php$/.test(r.name) && r.responseEnd > 0)", 20000)
        pg.wait_for_load_state('networkidle')   # the first (empty) list has arrived: later it would replace the two tasks
        pg.evaluate("T.push({ id: 'offtask01', name: 'Pay the rent', due: '2026-11-05', repeat: { n: 1, unit: 'month' }, status: 'open' }, { id: 'offtask02', name: 'Water the plants', due: '2026-11-04', repeat: { n: 1, unit: 'week' }, status: 'open' }); save()")
        until(lambda: '/web/tasks/' in pg.url and pg.evaluate("document.getElementById('status').textContent.indexOf('Saving') < 0 && REV > 0") and len(s.get('tasks').get('tasks', [])) == 2, 10000)
        # ---- instant pages ----
        for app, ready in (('links', "!!document.querySelector('#grid .col')"), ('info', "document.querySelectorAll('.box').length > 0"),
                           ('cards', "document.querySelectorAll('#list .row').length > 0"), ('tasks', "typeof T !== 'undefined' && T.length > 0")):
            pg.goto(s.base + '/web/%s/' % app); wait_js(pg, ready + " && !document.documentElement.classList.contains('ix-stale')", 20000)
        kept = pg.evaluate(SNAPS)
        check('F1 each page keeps its last data in this tab after loading (Links, Info, Cards, Tasks)', kept == ['hub-snap-cards', 'hub-snap-info', 'hub-snap-links', 'hub-snap-tasks'], kept)
        # the fresh data takes 2.5 seconds: the page's own fetch waits (a pause in the test itself would hold up every request)
        ctx.add_init_script("""(() => { const f = window.fetch; window.fetch = function (u, o) { const s = new URL(String(u && u.url || u), location.href).href, p = window.__slowAt || sessionStorage.getItem('slowAt');
          const hit = p && s.split('?')[0].endsWith(p.split('?')[0]) && (p.indexOf('?') < 0 ? s.indexOf('?') < 0 : s.indexOf(p.split('?')[1]) >= 0);
          return hit ? new Promise(r => setTimeout(r, 2500)).then(() => f.call(this, u, o)) : f.call(this, u, o); }; })()""")
        pg.evaluate("sessionStorage.setItem('slowAt', 'web/tasks/api.php')")
        slow = {'n': 1}
        t0 = time.time(); pg.goto(s.base + '/web/tasks/', wait_until='domcontentloaded')
        wait_js(pg, "typeof T !== 'undefined' && T.length > 0 && !!document.querySelector('#main .wk, #list .row')", 2000, fresh=False)
        early = [round(time.time() - t0, 2), pg.evaluate("document.documentElement.classList.contains('ix-stale')")]
        wait_js(pg, "!document.documentElement.classList.contains('ix-stale')", 10000)
        check('F2 Tasks: the list shows at once from the last copy while the fresh one takes 2.5 s (the page is marked as waiting), then the fresh list',
              early[0] < 2.2 and early[1] and slow['n'] >= 1, early)
        pg.evaluate("sessionStorage.setItem('slowAt', 'web/links/api.php?action=get')")
        pg.goto(s.base + '/web/links/', wait_until='domcontentloaded'); wait_js(pg, "!!document.querySelector('#grid .col') && document.documentElement.classList.contains('ix-stale')", 3000, fresh=False)
        pg.evaluate("document.querySelector('[data-hub=toggle]').click()"); pg.wait_for_timeout(200)
        waiting = [pg.evaluate("document.body.classList.contains('editing')"), pg.evaluate("((document.getElementById('ix-toast') || {}).textContent || '')")]
        wait_js(pg, "!document.documentElement.classList.contains('ix-stale')", 10000); pg.evaluate("sessionStorage.removeItem('slowAt')")
        check('F3 Links: while the old copy is on screen the pencil waits ("Loading the latest version first…"); editing works once the fresh data is in',
              waiting[0] is False and 'Loading the latest' in waiting[1], waiting)

        # ---- Offline Reading ----
        sw0 = pg.evaluate("navigator.serviceWorker.getRegistrations().then(r => r.filter(x => /action=sw/.test((x.active || x.installing || x.waiting || {}).scriptURL || '')).length)")
        pg.goto(s.base + '/web/settings/#features'); wait_js(pg, "!!document.getElementById('ix-offsw')", 20000)
        sw_off = pg.evaluate("[document.getElementById('ix-offsw').checked, document.getElementById('ix-offst').textContent]")
        check('F4 Offline Reading is off by default: no service worker for it; Start Here has its switch, off', sw0 == 0 and sw_off == [False, 'Off'], (sw0, sw_off))
        pg.click('#ix-offsw')
        wait_js(pg, "navigator.serviceWorker.getRegistrations().then(r => r.some(x => x.active && /action=sw$/.test(x.active.scriptURL)))", 15000)
        scope = pg.evaluate("navigator.serviceWorker.getRegistrations().then(r => r.filter(x => x.active && /action=sw$/.test(x.active.scriptURL)).map(x => x.scope))")
        check('F5 switched on, a service worker looks after the whole site (its scope is the site\'s folder)', scope == [s.base + '/'], scope)
        try: kept = wait_js(pg, "caches.open('hub-offline').then(c => c.keys()).then(k => k.some(r => new URL(r.url).pathname === '/web/settings/') && k.some(r => /\\/shell\\.js\\?v=/.test(r.url)))", 15000)
        except TimeoutError: kept = False
        check('F5b the page where it was switched on (it loaded before the worker) is kept too, with its files', kept is not False)
        for app, ready in (('links', "!!document.querySelector('#grid .col')"), ('tasks', "typeof T !== 'undefined' && T.length > 0"),
                           ('info', "document.querySelectorAll('.box').length > 0")):
            pg.goto(s.base + '/web/%s/' % app); wait_js(pg, ready + " && !!navigator.serviceWorker.controller", 20000); pg.wait_for_timeout(600)
        n = pg.evaluate("caches.open('hub-offline').then(c => c.keys()).then(k => k.map(r => new URL(r.url).pathname + new URL(r.url).search))")
        check('F6 the pages, their files and their data are kept on this device (no time stamps in the keys)',
              any('/web/tasks/api.php' in k for k in n) and any(k.endswith('/web/links/api.php?action=get') for k in n) and any('shell.js?v=' in k for k in n), n[:12])
        ctx.set_offline(True)
        pg.goto(s.base + '/web/tasks/', wait_until='domcontentloaded'); wait_js(pg, "typeof T !== 'undefined' && T.length > 0", 15000)
        wait_js(pg, "document.documentElement.classList.contains('ix-offline') && !!document.getElementById('ix-offl')", 8000)
        off = pg.evaluate("[document.getElementById('ix-offl').textContent, T.length]")
        pg.goto(s.base + '/web/links/', wait_until='domcontentloaded')
        try: wait_js(pg, "!!document.querySelector('#grid .col') && document.documentElement.classList.contains('ix-offline')", 15000)
        except TimeoutError:   # say what the page looked like, so a CI failure can be understood
            raise SystemExit('F7 Links offline did not open: ' + json.dumps(pg.evaluate(STATE)))
        pg.evaluate("document.querySelector('[data-hub=toggle]').click()"); pg.wait_for_timeout(200)
        ro = [pg.evaluate("document.body.classList.contains('editing')"), pg.evaluate("((document.getElementById('ix-toast') || {}).textContent || '')")]
        check('F7 no connection: Tasks and Links open from the copy with an "Offline" note, and editing waits for the connection',
              'Offline' in off[0] and off[1] > 0 and ro[0] is False and 'offline' in ro[1], (off, ro))
        pg.evaluate("window.__beforeOnline = 1"); ctx.set_offline(False)
        # back online the page loads itself again: wait for that new page, or the next goto collides with it
        wait_js(pg, "!window.__beforeOnline && document.readyState === 'complete' && !document.documentElement.classList.contains('ix-offline') && !document.getElementById('ix-offl')", 15000)
        check('F8 back online the note goes and the page loads fresh', True)
        # 1.73.2: a flicker (offline, online, offline within a moment) must not reload the page; one steady "online" still does, after a short wait
        pg.evaluate("window.__flick = 1; for (const e of ['offline', 'online', 'offline']) window.dispatchEvent(new Event(e))")
        pg.evaluate("new Promise(r => setTimeout(r, 2300))")   # shows that nothing happens: longer than the page's wait before it reloads
        flick = pg.evaluate("[window.__flick, document.documentElement.classList.contains('ix-offline')]")
        check('F8b offline, online, offline in a flash: the page does not reload and keeps its offline note', flick == [1, True], flick)
        pg.evaluate("window.dispatchEvent(new Event('online'))")
        soon = pg.evaluate("window.__flick")
        wait_js(pg, "!window.__flick && document.readyState === 'complete' && !document.documentElement.classList.contains('ix-offline')", 15000)
        check('F8c a steady "online" reloads the page, but not at the same instant', soon == 1)
        pg.goto(s.base + '/web/settings/#overview'); wait_js(pg, "!!(window.HUB && HUB.logout && HUB.isAdmin())", 20000)
        pg.evaluate("window.HUB.logout()"); pg.wait_for_load_state('load'); pg.wait_for_timeout(1500)
        after = pg.evaluate("caches.open('hub-offline').then(c => c.match(location.origin + '/web/tasks/api.php')).then(r => r ? r.json() : null).then(j => [j ? !!j.auth : null, " + SNAPS + "])")
        check('F9 Log Out deletes the kept copy (what is kept afterwards is only what a visitor sees) and the instant-page copies', after[0] in (None, False) and after[1] == [], after)
        browser_login(pg, s.base)
        pg.goto(s.base + '/web/settings/#features'); wait_js(pg, "!!document.getElementById('ix-offsw') && document.getElementById('ix-offsw').checked", 20000)
        pg.click('#ix-offsw'); pg.wait_for_timeout(1500)
        gone = pg.evaluate("Promise.all([navigator.serviceWorker.getRegistrations().then(r => r.filter(x => /action=sw/.test((x.active || x.installing || x.waiting || {}).scriptURL || '')).length), caches.has('hub-offline')])")
        check('F10 switching it off removes the service worker and deletes the copy', gone == [0, False], gone)
        # ---- Faster Pages: a browser without document.prerendering, as Safari and Firefox are ----
        fx = b.new_context(viewport={'width': 1280, 'height': 900}); fx.add_init_script("delete Document.prototype.prerendering"); fp = fx.new_page(); page_errors(fp, errs)
        WORKERS = "navigator.serviceWorker.getRegistrations().then(r => r.map(x => ((x.active || x.installing || x.waiting || {}).scriptURL || '')).filter(u => /action=sw/.test(u)).map(u => u.split('?')[1]))"
        KEPT = "caches.open('hub-pages').then(c => c.keys()).then(k => k.map(r => new URL(r.url).pathname + new URL(r.url).search).sort())"
        MINE = "(document.querySelector('script[data-app]').src.match(/v=([^&]+)/) || [])[1]"
        fp.goto(s.base + '/web/links/'); wait_js(fp, "!!(window.HUB && HUB.state().v)", 20000)
        check('G1 a visitor gets no worker', fp.evaluate(WORKERS) == [], fp.evaluate(WORKERS))
        browser_login(fp, s.base); fp.goto(s.base + '/web/links/')
        wait_js(fp, KEPT + ".then(k => ['cards', 'files', 'info', 'links', 'settings', 'tasks'].every(p => k.includes('/web/' + p + '/')))", 25000)
        k = fp.evaluate(KEPT)
        check('G2 once logged in, the layouts of the six pages and their files are kept, and nothing else: no data, no Home', fp.evaluate(WORKERS) == ['action=sw&fast=1'] and all(x in ['/web/%s/' % p for p in ('cards', 'files', 'info', 'links', 'settings', 'tasks')] or '?v=' in x for x in k)
              and not any('api.php' in x for x in k) and not fp.evaluate("caches.has('hub-offline')"), (fp.evaluate(WORKERS), [x for x in k if '?v=' not in x]))
        fp.goto(s.base + '/web/tasks/'); wait_js(fp, "typeof T !== 'undefined' && T.length > 0 && !document.documentElement.classList.contains('ix-stale')", 20000)
        nav = fp.evaluate("(() => { const n = performance.getEntriesByType('navigation')[0]; return [n.workerStart > 0, n.transferSize]; })()")
        check('G3 a page opens from its kept layout, with fresh data', nav == [True, 0], nav)
        # the site is updated while layouts of the old version are kept: the page notices by itself, once
        old = fp.evaluate(MINE); swap = lambda a, z: [open(f, 'w', encoding='utf-8').write(t.replace(a, z)) for f in (s.dir + '/web/links/index.html', s.dir + '/web/hub/core/lib/boot.php') for t in [open(f, encoding='utf-8').read()]]
        says = lambda v: wait_js(fp, "fetch('/web/hub/core/api.php?action=state', { cache: 'no-store' }).then(r => r.json()).then(j => j.v === '%s')" % v, 15000)   # PHP's own cache notices the changed file after two seconds
        swap(old, '9.9.9'); says('9.9.9'); fp.evaluate("sessionStorage.setItem('loads', '0')")
        fp.add_init_script("sessionStorage.setItem('loads', String(+sessionStorage.getItem('loads') + 1))")
        fp.goto(s.base + '/web/links/'); wait_js(fp, MINE + " === '9.9.9' && !!document.querySelector('#grid .col')", 20000)
        check('G4 after an update the old layout goes by itself: the page loads the new version, with one reload', fp.evaluate("sessionStorage.getItem('loads')") == '2', fp.evaluate("sessionStorage.getItem('loads')"))
        swap('9.9.9', old); says(old); fp.goto(s.base + '/web/links/'); wait_js(fp, MINE + " === '%s' && !!document.querySelector('#grid .col')" % old, 20000)
        check('G5 and after Go Back the earlier version comes back', True)
        os.rename(s.dir + '/web/info/index.html', s.dir + '/web/info/away.html')
        fp.evaluate("caches.open('hub-pages').then(async c => c.put(location.origin + '/web/info/', (await c.match(location.origin + '/web/links/')).clone()))")
        fp.goto(s.base + '/web/info/', wait_until='commit')
        try: gone = wait_js(fp, "!document.querySelector('script[data-app]') && document.readyState === 'complete'", 15000) is not False
        except TimeoutError: gone = False
        os.rename(s.dir + '/web/info/away.html', s.dir + '/web/info/index.html')
        check('G6 a page the server no longer gives is not shown from the kept layout', gone)
        fp.goto(s.base + '/web/links/'); wait_js(fp, "!!document.querySelector('#grid .col')", 20000)
        wait_js(fp, KEPT + ".then(k => k.includes('/web/tasks/'))", 25000)   # after Go Back the layouts are fetched again, once the page has settled
        fx.set_offline(True); fp.goto(s.base + '/web/tasks/', wait_until='domcontentloaded'); wait_js(fp, "!!document.getElementById('ix-offl')", 10000); fx.set_offline(False)
        check('G7 without a connection the layout opens and says so', True)
        wait_js(fp, "!document.getElementById('ix-offl') && document.readyState === 'complete' && !!(window.HUB && HUB.isAdmin())", 20000)
        # together with Offline Reading
        fp.goto(s.base + '/web/settings/#features'); wait_js(fp, "!!document.getElementById('ix-offsw')", 20000); fp.click('#ix-offsw')
        def takes_over(q):   # Chromium under a test may hold the new worker back while a page is open (Safari's engine swaps in half a second): leaving the page lets it in
            wait_js(fp, "navigator.serviceWorker.getRegistrations().then(r => r.some(x => [x.active, x.waiting, x.installing].some(w => w && w.scriptURL.endsWith('?%s'))))" % q, 15000)
            for _ in range(20):
                if until(lambda: fp.evaluate(WORKERS) == [q], 1000): return True
                fp.goto('about:blank'); fp.goto(s.base + '/web/settings/#features'); wait_js(fp, "!!document.getElementById('ix-offsw')", 20000)
            return False
        on = takes_over('action=sw&fast=1&keep=1')
        fp.goto(s.base + '/web/tasks/'); wait_js(fp, "caches.open('hub-offline').then(c => c.match(location.origin + '/web/tasks/api.php')).then(r => !!r)", 20000)
        both = fp.evaluate("performance.getEntriesByType('navigation')[0].transferSize")
        fp.goto(s.base + '/web/settings/#features'); wait_js(fp, "!!document.getElementById('ix-offsw') && document.getElementById('ix-offsw').checked", 20000); fp.click('#ix-offsw')
        off = takes_over('action=sw&fast=1')
        check('G8 with Offline Reading on both work (one worker); switching it off deletes its copy and keeps Faster Pages', on and off and both == 0 and not fp.evaluate("caches.has('hub-offline')"), (on, off, both))
        fp.evaluate("window.HUB.logout()"); wait_js(fp, "!!(window.HUB && HUB.state().admin === false)", 20000)
        wait_js(fp, "Promise.all([" + WORKERS + ", caches.has('hub-pages')]).then(x => !x[0].length && !x[1])", 15000)
        check('G9 Log Out removes the worker and the layouts', True)
        fx.close()
        check('F11 no page error', not [e for e in errs if 'Failed to fetch' not in e], errs)
        b.close()
finally:
    stop_all()
sys.exit(check.done())
