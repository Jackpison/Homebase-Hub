#!/usr/bin/env python3
"""The Settings windows and screens of 1.61.0 in a real browser: choices as buttons (and the keyboard on them), switches, one window
frame with a close X, "Hide From Visitors" on every page (a visitor of a private Home gets a log-in screen and nothing else; Cards, Tasks and Files
show it locked on), the shorter Colors tab, the four Backup tabs (Files off by default, one big Download Backup), and Export Bookmarks
(the standard bookmark file, made in the browser, with and without private tabs, and read back by Links' own importer).
    python3 tests/browser/settings_ui_test.py build/site-update-X.Y.Z.zip [--browser chromium|firefox|webkit]   (port 8981)"""
import json, os, subprocess, sys, tempfile, urllib.request
sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'lib'))
from helpers import SEED, page_errors, settle
from helpers import Site, Checks, stop_all, browser_login, wait_js, browser_name, launch, until, CSP_REPORTER
from playwright.sync_api import sync_playwright

if len(sys.argv) < 2: sys.exit(__doc__)
BROWSER = browser_name(); ZIP = sys.argv[1]; check = Checks()
TMP = tempfile.mkdtemp(prefix='hub-settings-ui-')


def visitor(url, headers=False):
    """What a person who is not logged in is sent (no cookies)."""
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'visitor/1.0'}), timeout=30) as r: return (r.status, r.read().decode('utf-8', 'replace')) + ((dict(r.headers),) if headers else ())
    except urllib.error.HTTPError as e: return (e.code, e.read().decode('utf-8', 'replace')) + ((dict(e.headers),) if headers else ())


try:
    s = Site(ZIP, 8981)
    subprocess.run(['php', SEED, s.dir], capture_output=True)
    s.php("""hub_write_guarded(hub_dir('links') . '/bookmarks.php', ['settings' => new stdClass, 'tabs' => [
        ['id' => 't1', 'title' => 'Daily', 'categories' => [['id' => 'c1', 'title' => 'News & Mail', 'col' => 0, 'links' => [
            ['id' => 'l1', 'title' => 'Public "Daily" Link', 'url' => 'https://example.com/daily?a=1&b=2'], ['id' => 'l1b', 'title' => 'Mail', 'url' => 'https://mail.example.com/']]]]],
        ['id' => 't2', 'title' => 'Secret', 'private' => true, 'categories' => [['id' => 'c2', 'title' => 'Money', 'col' => 0, 'links' => [['id' => 'l2', 'title' => 'Hidden Bank Login', 'url' => 'https://bank.example.com/login']]]]]]]);""")

    with sync_playwright() as p:
        b = launch(p, BROWSER); print('browser: %s %s' % (BROWSER, b.version))
        ctx = b.new_context(viewport={'width': 1280, 'height': 900}, accept_downloads=True); ctx.add_init_script(CSP_REPORTER)
        pg = ctx.new_page(); errs = []; page_errors(pg, errs)
        why = browser_login(pg, s.base); check('U0 logged in', not why, why)

        # ---- choices as buttons, switches, one window frame ----
        pg.goto(s.base + '/web/links/'); wait_js(pg, "document.querySelectorAll('.tab').length > 1", 20000)
        pg.evaluate("document.getElementById('settingsBtn').click()"); pg.wait_for_selector('#setDlg[open]')
        seg = pg.evaluate("(() => { const s = document.getElementById('sEditBar'), g = s.nextElementSibling; return [s.offsetWidth, g.className, g.getAttribute('role'), [...g.children].map(b => b.textContent + ':' + b.getAttribute('aria-checked'))]; })()")
        check('U1 Edit Bar is a row of two buttons (the select is hidden but still the truth)', seg[0] == 0 and seg[1] == 'ix-sgc' and seg[2] == 'radiogroup' and seg[3] == ['Icons Only:true', 'Icons and Text:false'], seg)
        pg.click('#sEditBar + .ix-sgc [data-v=text]')
        check('U2 clicking a button picks it', pg.evaluate("document.getElementById('sEditBar').value") == 'text' and pg.get_attribute('#sEditBar + .ix-sgc [data-v=text]', 'aria-checked') == 'true')
        pg.focus('#sEditBar + .ix-sgc [data-v=text]'); pg.keyboard.press('ArrowLeft')
        check('U3 the arrow keys move the choice', pg.evaluate("document.getElementById('sEditBar').value") == 'icons')
        sw = pg.evaluate("(() => { const c = document.getElementById('sPrivate'), r = c.getBoundingClientRect(); return [c.type, c.classList.contains('ix-sw'), c.offsetWidth, c.offsetHeight, r.width > 0]; })()")
        check('U4 Hide From Visitors is an on/off switch over a real checkbox', sw == ['checkbox', True, 52, 26, True], sw)
        frame = pg.evaluate("(() => { const d = document.getElementById('setDlg'); return [!!d.querySelector('.ix-sh .ix-sx'), getComputedStyle(d.querySelector('.ix-sb')).overflowY, [...d.querySelectorAll('.ix-sf button')].map(x => x.textContent.trim()), d.querySelector('.ix-sh h3,.ix-sh h2').textContent]; })()")
        check('U5 the Settings window has its title and a close X on top, a scrolling body, and Cancel / Save Settings in the footer', frame == [True, 'auto', ['Cancel', 'Save Settings'], 'Links Settings'], frame)
        pg.click('#setDlg .ix-sx'); until(lambda: not pg.evaluate("document.getElementById('setDlg').open"), 5000)
        check('U6 the X closes it', not pg.evaluate("document.getElementById('setDlg').open"))
        check('U6b ...and nothing was saved by closing it (Edit Bar still Icons Only)', not (pg.evaluate("HUB.state().editBar || {}") or {}).get('links'))

        # ---- Export Bookmarks ----
        pg.evaluate("document.querySelector('#importBmBtn').click()"); pg.wait_for_selector('#impDlg[open]', timeout=10000)
        check('U6c Export Bookmarks is in the Import and Export window, not in Links Settings', pg.is_visible('#impExport') and not pg.evaluate("!!document.getElementById('sBmExport')"))
        with pg.expect_download() as dl: pg.click('#impExport')
        f1 = os.path.join(TMP, 'plain.html'); dl.value.save_as(f1); t1 = open(f1, encoding='utf-8').read()
        check('U7 Export Bookmarks gives a standard bookmark file: public tabs only, as folders, with the text safely escaped',
              t1.startswith('<!DOCTYPE NETSCAPE-Bookmark-file-1>') and '<H3 ADD_DATE' in t1 and 'Daily' in t1 and 'News &amp; Mail' in t1 and 'Public &quot;Daily&quot; Link' in t1 and 'a=1&amp;b=2' in t1
              and 'Hidden Bank' not in t1 and 'bank.example.com' not in t1 and dl.value.suggested_filename.endswith('.html'), t1[:400])
        pg.check('#impExPriv')
        with pg.expect_download() as dl: pg.click('#impExport')
        f2 = os.path.join(TMP, 'all.html'); dl.value.save_as(f2); t2 = open(f2, encoding='utf-8').read()
        check('U8 with Include Private Tabs on, the private tab is in the file too', 'Hidden Bank Login' in t2 and 'https://bank.example.com/login' in t2 and 'Secret' in t2)
        # read back by the importer in the same window
        pg.set_input_files('#impFile', f2); wait_js(pg, "document.querySelector('#impPrev').textContent || document.querySelector('#impErr').textContent", 10000)
        pv = pg.inner_text('#impPrev')
        check('U9 Links\' own importer reads the file back: 3 links, the folders as tabs and categories', 'Found: 3 links' in pv and 'Daily' in pv and 'Money' in pv, pv)
        # (1.69.0) Preview -> Where -> Import; (1.69.1) each step is waited for (CI clicked on while the step was still sliding in)
        pg.click('#impDlg .ix-st-next'); wait_js(pg, "!document.querySelector('#impWhere').closest('.ix-st-pane').hidden", 5000)
        pg.fill('#impName', 'Round Trip')
        if not pg.query_selector('#impGo'): pg.click('#impDlg .ix-st-next'); pg.wait_for_selector('#impGo')
        pg.click('#impGo'); wait_js(pg, "!document.querySelector('#impDone').hidden || document.querySelector('#impErr').textContent", 20000)
        d = s.req(s.base + '/web/links/api.php?action=get').get('data', {})
        rt = ([t for t in d.get('tabs', []) if t.get('title') == 'Round Trip'] or [{'categories': []}])[0]
        if not rt['categories']: print('    import said:', pg.evaluate("[document.querySelector('#impErr').textContent, (document.querySelector('#impDone') || {}).textContent]"))
        got = sorted((l['title'], l['url']) for c in rt['categories'] for l in c['links'])
        want = sorted([('Public "Daily" Link', 'https://example.com/daily?a=1&b=2'), ('Mail', 'https://mail.example.com/'), ('Hidden Bank Login', 'https://bank.example.com/login')])
        check('U10 the import holds the same titles and addresses that went out (the importer reads every link)', set(want) <= set(got), (got, want))

        s.php("""hub_write_guarded(hub_dir('links') . '/bookmarks.php', ['settings' => new stdClass, 'tabs' => array_values(array_filter(hub_jread(hub_dir('links') . '/bookmarks.php')['tabs'], fn($t) => $t['title'] !== 'Round Trip'))]);""")   # the imported copy goes again
        # ---- Hide From Visitors ----
        pg.goto(s.base + '/web/home/'); wait_js(pg, "!!(window.HUB && HUB.isAdmin()) && !!document.getElementById('editBtn')", 20000); pg.evaluate("document.getElementById('editBtn').click()"); pg.wait_for_selector('#ix-ebar:not([hidden])', timeout=15000)
        code, html = visitor(s.base + '/web/home/')
        check('U11 Home starts public: a visitor sees the page', code == 200 and 'window.PUB' in html and 'This Page Is Private' not in html)
        pg.evaluate("document.querySelector('[data-open=settingsSheet]').click()"); pg.wait_for_selector('#settingsSheet[open]')
        check('U12 Home Settings has an Hide From Visitors switch, and calls the title "Page Title" (1.86.7: the shared switch of every Settings window)', pg.evaluate("document.getElementById('sPrivate').classList.contains('ix-sw')") and 'Page Title' in pg.inner_text('#settingsSheet'))
        pg.check('#sPrivate'); pg.click('#saveSettings'); until(lambda: not pg.evaluate("document.getElementById('settingsSheet').open"), 10000)
        until(lambda: 'This Page Is Private' in visitor(s.base + '/web/home/')[1], 10000)   # (1.64.5) the window closes first and the server catches up
        code, html = visitor(s.base + '/web/home/')
        check('U13 with Hide From Visitors on, a visitor is sent a log-in screen and nothing of the page (no photos, no data)', code == 200 and 'This Page Is Private' in html and 'window.PUB' not in html and 'id="bg"' not in html and 'welcome' not in html.lower().replace('welcome-', ''), html[:300])
        pg.reload(); wait_js(pg, "!!(window.HUB && HUB.isAdmin()) && !!document.getElementById('stage')", 20000); pg.evaluate("document.getElementById('editBtn').click()"); pg.wait_for_selector('#ix-ebar:not([hidden])', timeout=15000)
        check('U14 ...and you, logged in, still see your page', pg.evaluate("!!document.getElementById('stage')") and 'This Page Is Private' not in pg.content())
        pg.evaluate("document.querySelector('[data-open=settingsSheet]').click()"); pg.wait_for_selector('#settingsSheet[open]')
        check('U15 Hide From Visitors shows as on when you open Home Settings again', pg.is_checked('#sPrivate'))
        pg.uncheck('#sPrivate'); pg.click('#saveSettings'); until(lambda: not pg.evaluate("document.getElementById('settingsSheet').open"), 10000)
        until(lambda: 'window.PUB' in visitor(s.base + '/web/home/')[1], 10000)
        check('U16 turning it off opens the page to visitors again', 'window.PUB' in visitor(s.base + '/web/home/')[1])
        pg.goto(s.base + '/web/cards/'); pg.wait_for_selector('#tdlg', state='attached'); pg.evaluate("document.getElementById('tdlg').showModal()")
        c = pg.evaluate("(() => { const e = document.getElementById('tonlyme'); return [e.className, e.textContent, !!e.closest('#tdlg.ix-pset')]; })()")
        # (1.86.5) Cards Settings is drawn from one shared description: the page holds an empty dialog, the shared builder fills it
        src = pg.evaluate("fetch(location.pathname).then(r => r.text()).then(t => /<dialog id=\"tdlg\"[^>]*><\\/dialog>/.test(t))")
        cw = pg.evaluate("[[...document.querySelectorAll('#tdlg h2,#tdlg h3')].map(h => h.textContent), document.querySelectorAll('#tdlg .ix-grp').length, ['ttl','tcur','sTour','tonlyme','tcols','tsizes','teditbar','tcancel','tsave'].every(i => document.getElementById(i) && document.getElementById(i).closest('#tdlg')), document.querySelectorAll('#tdlg .ix-rt').length, document.querySelector('label[for=ttl]') !== null]")
        check('U17c (1.86.5) Cards Settings comes from the shared builder: empty in the page, then General, Privacy and Look, every field in place', src and cw[0][1:] == ['General', 'Privacy', 'Look'] and cw[1] == 3 and cw[2] and cw[3] == 7 and cw[4], (src, cw))
        pg.fill('#ttl', 'My Cards Spec'); pg.click('#tsave')
        until(lambda: not pg.evaluate("document.getElementById('tdlg').open"), 5000)
        wait_js(pg, "document.getElementById('sync').textContent.indexOf('Saved to your server') === 0", 8000)
        pg.reload(); wait_js(pg, "document.title.indexOf('My Cards Spec') === 0", 8000)
        check('U17d (1.86.5) ...and its Save still saves the page title', pg.evaluate("document.title").startswith('My Cards Spec'), pg.evaluate("document.title"))
        # (1.86.6) every page's Settings window comes from the one builder: the page itself holds only an empty dialog (Files draws its own window from the builder's parts)
        empty = {}
        for app, did in (('links', 'setDlg'), ('info', 'setdlg'), ('cards', 'tdlg'), ('tasks', 'sdlg')):
            empty[app] = pg.evaluate("([a, d]) => fetch('/web/' + a + '/').then(r => r.text()).then(t => new RegExp('<dialog id=\"' + d + '\"[^>]*></dialog>').test(t))", [app, did])
        empty['home'] = pg.evaluate("fetch('/').then(r => r.text()).then(t => /<dialog class=\"sheet ix-sdlg ix-pset\" id=\"settingsSheet\"><\\/dialog>/.test(t))")
        check('U17g (1.86.6) Links, Info, Cards and Tasks hold only an empty Settings dialog; the shared builder draws all four (1.86.7: Home too)', all(empty.values()), empty)
        # (1.86.14) the row draws its own <b> round the whole title: only a <b> holding the injected P would be one a page made
        bad = pg.evaluate("""(() => { const n = HUB.settingsParts([{ name: '<b>P</b>', rows: [{ title: '<img src=x onerror=window.__xss=1>', desc: '"><script>window.__xss=2</script>', id: 'q" onclick="window.__xss=3', sw: 1 },
            { title: 'L', id: 'z', opts: [['"><img src=x onerror=window.__xss=4>', '<i>t</i>']] }] }]), box = document.createElement('div'); n.forEach(x => box.appendChild(x)); document.body.appendChild(box);
            const r = [box.querySelectorAll('img,script,i').length + [...box.querySelectorAll('b')].filter(x => x.textContent === 'P').length, box.querySelector('h3').textContent, box.querySelector('input').id, box.querySelector('option').value]; box.remove(); return r; })()""")
        check('U17h (1.86.6) the shared builder writes every word and name as text: nothing a page passes in can become a tag or run', bad == [0, '<b>P</b>', 'q" onclick="window.__xss=3', '"><img src=x onerror=window.__xss=4>'] and not pg.evaluate("window.__xss"), bad)
        # (1.86.14) one row: the windows' rows and the Settings page's come from the same function, so they have the same parts
        win = pg.evaluate("""(() => { const box = document.createElement('div'); HUB.settingsParts([{ name: 'P', rows: [{ title: 'T', desc: 'D', id: 'q1', sw: 1 }] }]).forEach(x => box.appendChild(x));
            const r = box.querySelector('.ix-rc'); return r ? [r.className, [...r.children].map(c => c.className.split(' ')[0]), r.querySelector('.ix-rc-t b').textContent, r.querySelector('label.ix-rc-t').htmlFor] : null; })()""")
        src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'src', 'web', 'hub', 'core', 'assets', 'admin', '80-building-blocks-and-save.js')).read()
        check('U17k (1.86.14) a window row is the Settings page row in its compact size (one function draws both; Settings has no row builder of its own)',
              win == ['ix-rc ix-rcw', ['ix-rc-i', 'ix-rc-t', 'ix-rc-a'], 'T', 'q1'] and 'function rowCard' not in src, win)
        # (1.86.15) a row a page writes by hand in a window becomes the same row; its words stay text, its ids and the focused control are kept
        hand = pg.evaluate("""(() => { const d = document.createElement('dialog'), r = document.createElement('div'); r.className = 'ix-srow';
            r.innerHTML = '<span id="hs"></span><button id="hb">Go</button>'; r.firstChild.textContent = '<img src=x onerror=window.__xss=5>';
            const sm = document.createElement('small'); sm.id = 'hsm'; sm.textContent = 'line'; r.firstChild.appendChild(sm);
            d.appendChild(r); document.body.appendChild(d); d.show(); document.getElementById('hb').focus(); return new Promise(ok => setTimeout(() => {
            const o = [r.className, d.querySelectorAll('img').length, (r.querySelector('.ix-rc-t>b') || {}).textContent, !!r.querySelector('.ix-rc-t>#hsm'), !!r.querySelector('.ix-rc-a>#hb'), document.activeElement && document.activeElement.id]; d.remove(); ok(o); }, 50)); })()""")
        check('U17l (1.86.15) a row a page writes by hand in a window becomes the one row: words stay text, its line and button are kept and keep focus',
              hand == ['ix-rc ix-rcw', 0, '<img src=x onerror=window.__xss=5>', True, True, 'hb'] and not pg.evaluate("window.__xss"), hand)
        left = {}
        dup = {}
        for app in ('home', 'links', 'info', 'cards', 'tasks', 'files'):
            pg.goto(s.base + ('/' if app == 'home' else '/web/' + app + '/')); wait_js(pg, "document.readyState === 'complete' && !!window.HUB", 10000)
            if app == 'files': pg.evaluate("document.querySelector('[data-hub-main]').click()"); wait_js(pg, "!!document.querySelector('dialog[open] #dttl')", 8000)
            dup[app] = pg.evaluate("(() => { const c = {}; document.querySelectorAll('[id]').forEach(e => c[e.id] = (c[e.id] || 0) + 1); return Object.keys(c).filter(k => c[k] > 1); })()")
            left[app] = pg.evaluate("[...document.querySelectorAll('dialog .ix-srow')].map(r => (r.closest('dialog').id || '?') + ': ' + r.textContent.trim().slice(0, 30))")
        check('U17m (1.86.15) no window on any page keeps a hand-written row: every one is the one row', not any(left.values()), left)
        check('U17i (1.86.6) every page with its Settings window drawn has no two elements with the same id (the shared rows use the page\'s own names)', not any(dup.values()), dup)
        pg.goto(s.base + '/web/tasks/'); pg.wait_for_selector('#sdlg', state='attached'); pg.evaluate("document.getElementById('sdlg').showModal()")
        t = pg.evaluate("(() => { const e = document.getElementById('s-onlyme'); return [e.className, e.textContent, !!e.closest('#sdlg.ix-pset')]; })()")
        check('U17 (1.84.14) Cards and Tasks show Hide From Visitors as Always On, a label, not a greyed switch (they are only ever for you)', c == ['ix-always', 'Always On', True] and t == ['ix-always', 'Always On', True], (c, t))
        # (1.84.14) one Settings window on every page: same width and footer buttons, General then Privacy then Look, no hint popping up on open
        pg.keyboard.press('Escape')
        win = {}
        for name, url in (('links', '/web/links/'), ('info', '/web/info/'), ('cards', '/web/cards/'), ('tasks', '/web/tasks/'), ('files', '/web/files/')):
            pg.goto(s.base + url); wait_js(pg, "!!document.querySelector('[data-hub-main]') && !!window.HUB", 20000); pg.mouse.move(2, 2)
            pg.evaluate("document.querySelector('[data-hub-main]').click()"); wait_js(pg, "!!document.querySelector('dialog.ix-pset[open] .ix-grp')", 15000)
            until(lambda: pg.evaluate("document.activeElement && document.activeElement.tagName === 'INPUT'"), 3000)
            win[name] = pg.evaluate("""(() => { const d = document.querySelector('dialog.ix-pset[open]'), b = d.querySelector(':is(.ix-sf,.df) [data-ix-save]'), t = d.querySelector('#ix-ebtip');
              const heads = [...d.querySelectorAll('h3,h4')].filter(h => !h.closest('.ix-sh,.dh,.sh')).map(h => h.textContent.trim().toLowerCase()).slice(0, 3);
              return [d.offsetWidth, b.offsetHeight, getComputedStyle(b).fontSize, heads.join('|'), !(t && t.offsetParent), document.activeElement.closest('.ix-srow,.ix-rcw').textContent.includes('Page Title')]; })()""")
            pg.keyboard.press('Escape')
        same = len({tuple(v[:3]) for v in win.values()}) == 1
        # (1.85.0) a hint still follows the focus when you move it with Tab, so keyboard users keep them
        pg.goto(s.base + '/web/links/'); wait_js(pg, "!!document.querySelector('[data-hub-main]') && !!window.HUB", 20000); pg.mouse.move(2, 2)
        pg.evaluate("document.querySelector('[data-hub-main]').click()"); wait_js(pg, "!!document.querySelector('dialog.ix-pset[open] .ix-grp')", 15000)
        tabbed = False
        for _ in range(12):
            pg.keyboard.press('Tab')
            if pg.evaluate("(() => { const t = document.querySelector('#ix-ebtip'); return !!(t && t.offsetParent && t.textContent.trim()); })()"):
                tabbed = True; break
        check('U17t a hint shows when you move through a Settings window with Tab', tabbed)
        # (1.86.19) one box colour: a window box and a Settings page box both read --ix-box-bg and --ix-box-line, so changing them once changes both
        PROBE = "(sel) => { const e = document.querySelector(sel); if (!e) return null; const c = getComputedStyle(e); return [c.backgroundColor, c.borderTopColor]; }"
        pg.evaluate("document.querySelector('dialog.ix-pset[open]').style.cssText += ';--ix-box-bg:rgb(1, 2, 3);--ix-box-line:rgb(4, 5, 6)'")
        win_box = pg.evaluate(PROBE, 'dialog.ix-pset[open] .ix-grp')
        pg.keyboard.press('Escape')
        pg.goto(s.base + '/web/settings/#security'); wait_js(pg, "!!document.querySelector('#ix-page .ix-secb .ix-rc')", 20000)
        pg.evaluate("document.documentElement.style.cssText += ';--ix-box-bg:rgb(1, 2, 3);--ix-box-line:rgb(4, 5, 6)'")
        page_box = [pg.evaluate(PROBE, '#ix-page ' + c) for c in ('.ix-autob', '.ix-checks, .ix-cl, .ix-tabg, .ix-autob')]
        check('U17u one box colour: a window box and a Settings page box both follow --ix-box-bg and --ix-box-line', win_box == ['rgb(1, 2, 3)', 'rgb(4, 5, 6)'] and all(v == ['rgb(1, 2, 3)', 'rgb(4, 5, 6)'] for v in page_box), [win_box, page_box])
        # (1.86.19) keyboard only: the forms that open in place close with Escape and give the focus back; a choice keeps the focus when it redraws
        pg.evaluate("document.documentElement.style.cssText = ''")
        pg.focus('#ix-cpo'); pg.keyboard.press('Enter'); wait_js(pg, "document.activeElement && document.activeElement.id === 'ix-cur'", 5000)
        pg.keyboard.press('Escape')
        k1 = pg.evaluate("(() => { const b = document.getElementById('ix-cpo'), x = b.closest('.ix-rc').querySelector('.ix-rc-x'); return [document.activeElement === b, x.hidden, b.getAttribute('aria-expanded')]; })()")
        check('U17ka Escape closes Change Password and puts the focus back on its button', k1 == [True, True, 'false'], k1)
        show = pg.evaluate("(() => { const b = [...document.querySelectorAll('#ix-page [data-xo]')].find(b => /Locked Out/.test(b.getAttribute('aria-label') || '')); return b ? b.getAttribute('aria-label') : null; })()")
        check('U17kb a button that only says Show also says its row, for screen readers ("Show: Locked Out?")', show == 'Show: Locked Out?', show)
        pg.focus('#ix-page [data-seg=ss] [data-v=off]'); pg.keyboard.press('ArrowRight')
        k2a = pg.evaluate("document.activeElement.dataset.v")
        pg.keyboard.press('Enter'); wait_js(pg, "!!document.getElementById('ix-ssx')", 5000)
        k2b = pg.evaluate("[document.activeElement.isConnected, document.activeElement.dataset.v]")
        pg.focus('#ix-ssx'); pg.keyboard.press('Escape'); wait_js(pg, "!document.getElementById('ix-ssx')", 5000)
        k2c = pg.evaluate("document.activeElement.closest && !!document.activeElement.closest('[data-seg=ss]') && document.activeElement.getAttribute('aria-pressed')")
        check('U17kc Second Step: Right moves to the next choice, Enter keeps the focus on it as the part redraws, Escape cancels and goes back to the choice', k2a == 'app' and k2b == [True, 'app'] and k2c == 'true', [k2a, k2b, k2c])
        pg.focus('#ix-q'); wait_js(pg, "!document.getElementById('ix-sres').hidden", 5000)
        pg.evaluate("document.querySelector('#ix-sres button, #ix-sres select, #ix-sres a').focus()"); pg.keyboard.press('Escape')
        k3 = pg.evaluate("[document.getElementById('ix-sres').hidden, document.activeElement.id]")
        check('U17kd Escape inside the open search panel closes it and puts you back in the search box', k3 == [True, 'ix-q'], k3)
        dup = pg.evaluate("(() => { const n = {}; document.querySelectorAll('[id]').forEach(e => { n[e.id] = (n[e.id] || 0) + 1; }); return Object.keys(n).filter(k => n[k] > 1); })()")
        check('U17ke no two elements on the Settings page share an id (the Settings search and the site search both used ix-sres)', not dup, dup)
        # (1.86.19, issue #28) a logo upload the host refuses says why in one short line: a firewall (403) or a size limit (413) sends a page, not a message
        PNG = bytes.fromhex('89504e470d0a1a0a0000000d4948445200000001000000010806000000'+'1f15c4890000000d49444154789c6360f80f0000010101'+'00189dd1f10000000049454e44ae426082')
        said = {}
        for st in (406, 413):
            pg.goto(s.base + '/web/settings/#general'); wait_js(pg, "!!document.getElementById('ix-lf2')", 20000)
            pg.route('**/api.php?action=logo', (lambda code: lambda r: r.fulfill(status=code, content_type='text/html', body='<html><body><h1>Not Acceptable</h1>' + 'x' * 400 + '</body></html>'))(st))
            pg.evaluate("(() => { const t = document.getElementById('ix-toast'); if (t) t.remove(); })()")
            pg.set_input_files('#ix-lf2', {'name': 'logo.png', 'mimeType': 'image/png', 'buffer': PNG})
            until(lambda: pg.evaluate("!!document.querySelector('#ix-toast') && /logo was not changed/.test(document.querySelector('#ix-toast').textContent)"), 8000)
            said[st] = pg.evaluate("(document.querySelector('#ix-toast') || {}).textContent || ''")
            pg.unroute('**/api.php?action=logo')
        check('U17kf a refused logo upload says why in one short line (406: the host blocked it; 413: larger than the host accepts)',
              'Your host blocked it' in said.get(406, '') and 'larger than this host accepts' in said.get(413, '') and all(len(v) < 260 and 'Not Acceptable' not in v for v in said.values()), said)
        # (1.90.3) the file with the Settings windows does not arrive: one short message, and no script error beside it
        lc = b.new_context(viewport={'width': 1280, 'height': 900}, storage_state=ctx.storage_state()); lp = lc.new_page()   # its own context: Firefox keeps a script it has run in memory
        lost = []; page_errors(lp, lost); lp.route('**/shell-admin.js*', lambda r: r.abort()); lp.goto(s.base + '/web/settings/')
        told = until(lambda: lp.evaluate("/load Settings/.test((document.getElementById('ix-toast') || {}).textContent || '')"), 10000); settle(lp); lc.close()
        check('U17kh Settings that cannot load says so, without a script error', bool(told) and not lost, (told, lost))
        # (1.86.20) every page's save says the same plain reason when a host answers with its own page instead of the site (one helper in the shell)
        HOSTPAGE = '<html><body><h1>Server Error</h1>' + 'x' * 300 + '</body></html>'
        def refused(url, code, run, read, timeout=10000, prep=None):
            pg.goto(s.base + url); wait_js(pg, "!!window.HUB && !!HUB.failWhy", 20000); pg.wait_for_load_state('networkidle')
            if prep: prep()
            pg.route('**/api.php*', lambda r: r.fulfill(status=code, content_type='text/html', body=HOSTPAGE) if r.request.method == 'POST' else r.continue_())
            pg.evaluate(run); until(lambda: len(pg.evaluate(read) or '') > 0, timeout); out = pg.evaluate(read) or ''
            pg.unroute('**/api.php*'); return out
        pages = {
            'tasks': refused('/web/tasks/', 500, "save()", "/Health/.test(document.getElementById('status').textContent) ? document.getElementById('status').textContent : ''"),
            'cards': refused('/web/cards/', 406, "persist()", "/host blocked/.test(document.getElementById('sync').textContent) ? document.getElementById('sync').textContent : ''"),
            'info': refused('/web/info/', 413, "saveColors()", "document.getElementById('kmsg').textContent"),
            'home': refused('/web/home/', 500, "document.querySelector('[data-open=settingsSheet]').click(); document.getElementById('saveSettings').click()",
                            "[...document.querySelectorAll('.ix-nm')].map(t => t.textContent).find(t => /Health/.test(t)) || ''",
                            prep=lambda: (wait_js(pg, "!!(window.HUB && HUB.isAdmin()) && !!document.getElementById('editBtn')", 20000), pg.evaluate("document.getElementById('editBtn').click()"), pg.wait_for_selector('#ix-ebar:not([hidden])', timeout=15000))),
        }
        check('U17kg Tasks, Cards, Info and Home say the same plain reason when a host answers a save with its own page (500, 406, 413, 500), not "Couldn\'t reach the server" or the page itself',
              'Settings > Health' in pages['tasks'] and 'host blocked' in pages['cards'] and 'larger than this host accepts' in pages['info'] and 'Settings > Health' in pages['home']
              and all("reach" not in v and 'Server Error' not in v and len(v) < 220 for v in pages.values()), pages)
        pg.goto(s.base + '/web/links/'); wait_js(pg, "!!document.querySelector('[data-hub-main]') && !!window.HUB", 20000); pg.mouse.move(2, 2)
        pg.evaluate("document.querySelector('[data-hub-main]').click()"); wait_js(pg, "!!document.querySelector('dialog.ix-pset[open] .ix-grp')", 15000)
        pg.keyboard.press('Escape')
        check('U17w one Settings window on every page: the same width and buttons, General, Privacy, Look first, the Page Title ready to type in, and no hint over it', same and all(v[3] == 'general|privacy|look' and v[4] and v[5] for v in win.values()), win)
        pg.goto(s.base + '/web/tasks/'); wait_js(pg, "!!(window.HUB && HUB.isAdmin()) && typeof loaded !== 'undefined' && loaded", 20000); pg.evaluate("document.getElementById('psets').click()"); wait_js(pg, "document.getElementById('sdlg').open", 10000)
        pg.fill('#s-title', 'My Bills'); pg.click('#sdlg [data-ix-save]')
        ok_t = until(lambda: pg.evaluate("document.title") == 'My Bills', 5000)
        saved = until(lambda: pg.evaluate("fetch('api.php', { cache: 'no-store' }).then(r => r.json()).then(j => j.settings && j.settings.title)") == 'My Bills', 10000)
        pg.reload(); wait_js(pg, "!!(window.HUB && HUB.isAdmin()) && typeof loaded !== 'undefined' && loaded", 20000)
        check('U17x Tasks has a Page Title: the tab is named at once and after a reload', ok_t and saved and until(lambda: pg.evaluate("document.title") == 'My Bills', 8000), (ok_t, saved, pg.evaluate("[document.title, SET.title, document.getElementById('sdlg').open]")))
        pg.evaluate("document.getElementById('psets').click()"); wait_js(pg, "document.getElementById('sdlg').open", 10000); pg.fill('#s-title', ''); pg.click('#sdlg [data-ix-save]')
        until(lambda: pg.evaluate("document.title") == 'Tasks', 5000)

        # ---- the calendar link ----
        pg.goto(s.base + '/web/tasks/'); wait_js(pg, "!!(window.HUB && HUB.isAdmin()) && !!document.getElementById('psets')", 20000)
        def way(app=''):   # Tasks Settings, Connect a Calendar, Show My Tasks Elsewhere
            pg.evaluate("document.getElementById('psets').click()"); pg.click('#s-calopen'); pg.wait_for_selector('#cdlg[open]'); pg.click('#cdlg [data-way=out]')
            if app: pg.click('#cdlg [data-app=%s]' % app)
        way(); pg.wait_for_selector('#cdlg [data-w=mk]')
        check('U17b the calendar link is off by default (no link shown)', pg.query_selector('#cw-url') is None and visitor(s.base + '/web/tasks/calendar.php?k=' + '0' * 32)[0] == 404)
        pg.click('#cdlg [data-w=mk]'); pg.wait_for_selector('#cw-url')
        link = pg.input_value('#cw-url'); code, body, hd = visitor(link, True)
        check('U17c Make My Link shows a link that a calendar app can read: text/calendar, with no login', code == 200 and body.startswith('BEGIN:VCALENDAR') and hd.get('Content-Type', '').startswith('text/calendar'), (code, hd.get('Content-Type')))
        href = {}
        for app in ('google', 'apple', 'outlook'): pg.click('#cdlg [data-app=%s]' % app); href[app] = pg.get_attribute('#cdlg .cwgo', 'href')
        check('U17c2 the Google, Apple and Outlook buttons hold the same link in the form each one asks for', href['google'].startswith('https://calendar.google.com/calendar/r?cid=webcal') and href['apple'].startswith('webcal://') and 'calendar.php?k=' in href['apple'] and href['outlook'].startswith('https://outlook.live.com/calendar/0/addfromweb?url=http'), href)
        check('U17d a wrong key and a missing key are the same plain 404', visitor(link[:-1] + ('0' if link[-1] != '0' else '1'))[0] == 404 and visitor(s.base + '/web/tasks/calendar.php')[0] == 404)
        pg.once('dialog', lambda d: d.accept()); pg.click('#cdlg [data-w=renew]'); until(lambda: pg.input_value('#cw-url') != link, 10000)
        link2 = pg.input_value('#cw-url')
        check('U17e Make a New Link ends the old link at once', link2 != link and visitor(link)[0] == 404 and visitor(link2)[0] == 200)
        pg.once('dialog', lambda d: d.accept()); pg.click('#cdlg [data-w=off]'); pg.wait_for_selector('#cdlg [data-w=mk]')
        check('U17f turning it off ends the link and hides it', visitor(link2)[0] == 404 and pg.query_selector('#cw-url') is None)
        pg.click('#cdlg [data-close]')

        # ---- the save note ----
        pg.goto(s.base + '/web/tasks/'); wait_js(pg, "!!(window.HUB && HUB.isAdmin())", 20000)
        pg.evaluate("HUB.fetch('/web/tasks/api.php', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{\"action\":\"cal_set\",\"on\":false}' }).then(() => 0)")
        pg.wait_for_selector('#ix-savepill.on.saved', timeout=8000)
        check('U17g a save shows "Saved" at the bottom left', pg.inner_text('#ix-savepill') == 'Saved')
        pg.evaluate("HUB.fetch('/web/tasks/api.php', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }).then(() => 0)")
        pg.wait_for_selector('#ix-savepill.on.failed', timeout=8000)
        check('U17h a save that fails says "Not saved"', 'Not saved' in pg.inner_text('#ix-savepill'))

        # ---- Colors: shorter ----
        pg.goto(s.base + '/web/settings/#colors'); wait_js(pg, "!!document.querySelector('#ix-pgc')", 20000)
        col = pg.evaluate("(() => { const d = document.getElementById('ix-pgc'); return [!!d.checkVisibility(), [...document.querySelectorAll('.ix-cr')].filter(e => e.checkVisibility()).length, document.body.innerText.includes('Same Look on Every Page'), !document.querySelector('[data-sa]') && document.querySelectorAll('.ix-apk [data-c]').length === 10]; })()")
        pg.click('#ix-pc [data-cedit=pg]'); wait_js(pg, "document.getElementById('ix-pgc').checkVisibility()", 5000)
        col.append(pg.evaluate("[...document.querySelectorAll('.ix-cr')].filter(e => e.checkVisibility()).length"))
        check('U18 (1.87.0) Style shows Accent Color (the ten-color picker, 1.70.0); the color rows wait behind Edit; Choose Pages opens the per-page colors (Start Page: one Accent row)', col == [False, 0, False, True, 1], col)
        pg.click('#ix-pgc [data-seg=pgsel] button[data-v=info]')
        n19 = pg.evaluate("[document.querySelectorAll('#ix-pgc .ix-cr').length, !!document.querySelector('#ix-pgc [data-pg=info]'), !!document.querySelector('#ix-pgc [data-ap=info]')]")
        pg.fill('#ix-pgc [data-pg=info] + .ix-hex', '#223344')
        pg.dispatch_event('#ix-pgc [data-pg=info] + .ix-hex', 'change')
        check('U19 Different Colors per Page: pick a page, set its own background and accent; a dot marks it', n19 == [2, True, True] and pg.evaluate("!!document.querySelector('#ix-pgc [data-v=info] .ix-pgdot')"), n19)

        # ---- (1.89.0) Backup & Restore is one page: am I safe, where copies go, go back in time, bring in and take out, start over ----
        pg.goto(s.base + '/web/settings/#backup'); wait_js(pg, "!!document.querySelector('#ix-exp') && !!document.querySelector('#ix-vl .ix-tln')", 20000)
        parts = pg.evaluate("[document.querySelectorAll('#ix-pane .ix-subt').length, [...document.querySelectorAll('#ix-pc .ix-sect')].map(e => e.firstChild.textContent.trim()), !!document.querySelector('.ix-bksafe #ix-exp'), !!document.querySelector('.ix-bksafe .ix-bkring'), [...document.querySelectorAll('.ix-bkws .ix-bkw .ix-rc-t b, .ix-bkws .ix-bkw b')].map(e => e.textContent).filter((x, i, a) => a.indexOf(x) === i).slice(0, 3)]")
        check('U20 (1.89.0) Backup & Restore is one page: the answer at the top with Back Up Now, then Where Copies Go (your device, Telegram, the cloud), Go Back in Time, Bring In and Take Out, and no tabs',
              parts[0] == 0 and parts[1][:3] == ['Where Copies Go', 'Go Back in Time', 'Bring In and Take Out'] and parts[2:4] == [True, True] and parts[4] == ['Your Device', 'Telegram', 'Cloud'], parts)
        big = pg.evaluate("(() => { const b = document.getElementById('ix-exp'); return [b.offsetHeight >= 34, document.getElementById('ix-choose').offsetParent !== null, [...document.querySelectorAll('[data-grp]')].map(x => x.dataset.grp), document.querySelectorAll('[data-part]:checked').length > 0]; })()")
        check('U21 one Back Up Now button, and Choose Pages is folded with Pages and Site switches', big[0] and big[1] is False and big[2][:2] == ['pages', 'site'], big)
        pg.click('#ix-chbtn')
        check('U22 the Pages and Site switches are on, Files (when offered) is off', pg.is_checked('[data-grp=pages]') and pg.is_checked('[data-grp=site]') and not pg.evaluate("!!document.querySelector('[data-grp=files]:checked')"))
        pg.uncheck('[data-grp=site]')
        check('U23 turning Site off clears Settings and Telegram', not pg.evaluate("[...document.querySelectorAll('[data-part=settings],[data-part=telegram]')].some(c => c.checked)") and pg.evaluate("document.querySelector('[data-part=links]').checked"))
        pg.check('[data-grp=site]')
        with pg.expect_download() as dl: pg.click('#ix-exp')
        fb = os.path.join(TMP, 'backup.json'); dl.value.save_as(fb); bk = json.load(open(fb))
        check('U24 Back Up Now saves a full backup without Files', bk.get('format') == 'site-backup' and {'links', 'info', 'cards', 'tasks', 'settings'} <= set(bk.get('parts', {})) and 'files' not in bk.get('parts', {}), list(bk.get('parts', {})))
        wait_js(pg, "/Backed Up/.test(document.querySelector('.ix-bksafe').innerText)", 10000)
        check('U24b ...and the top of the page then says the site is backed up', 'days left' in pg.inner_text('.ix-bkring'), pg.inner_text('.ix-bksafe'))
        pg.goto(s.base + '/web/settings/#backup/export-data'); wait_js(pg, "!!document.querySelector('[data-export=links]')", 20000)
        check('U25 the old address of the Export tab still opens Bring In and Take Out', until(lambda: pg.evaluate("(() => { const r = document.getElementById('ix-bp-files').getBoundingClientRect(); return r.top >= 0 && r.top < innerHeight; })()"), 8000))
        with pg.expect_download() as dl: pg.click('[data-export=links][data-fmt=html]')
        fh = os.path.join(TMP, 'settings.html'); dl.value.save_as(fh); th = open(fh, encoding='utf-8').read()
        check('U26 Bookmark File saves the bookmark file (public tabs only until Include private tabs is on)', 'Public &quot;Daily&quot; Link' in th and 'Hidden Bank' not in th, th[:1200])
        pg.check('#ix-bmpriv')
        with pg.expect_download() as dl: pg.click('[data-export=links][data-fmt=html]')
        fh2 = os.path.join(TMP, 'settings2.html'); dl.value.save_as(fh2)
        check('U27 ...and with Include private tabs on, the private tab is there too', 'Hidden Bank Login' in open(fh2, encoding='utf-8').read())
        # one place for any file: a backup opens the restore choices, and Cancel puts everything back
        pg.set_input_files('#ix-imfile', fb); wait_js(pg, "!!document.querySelector('#ix-impx [data-r=links]')", 10000)
        rs = pg.evaluate("[document.getElementById('ix-rst').offsetParent !== null, document.getElementById('ix-rsok').textContent]"); pg.click('#ix-rsno')
        check('U28 (1.89.0) a backup dropped in the one place for files is recognised: it shows what is inside with Restore, and Cancel closes it', rs == [True, 'Restore'] and until(lambda: not pg.evaluate("!!document.getElementById('ix-rst') && document.getElementById('ix-rst').offsetParent !== null"), 5000), rs)
        # Test a Backup: every part is opened as a restore would, nothing is changed; a damaged part is named
        rev = lambda: json.dumps([s.req(s.base + '/web/links/api.php?action=get'), s.req(s.base + '/web/tasks/api.php')], sort_keys=True)
        was = rev(); pg.set_input_files('#ix-bktf', fb); wait_js(pg, "!!document.querySelector('#ix-tstr .ix-chkrow')", 15000)
        tr = pg.evaluate("[...document.querySelectorAll('#ix-tstr .ix-chkrow')].map(r => [r.classList.contains('warn'), r.innerText])")
        check('U28c Test a Backup says the backup works, with what is in each part, and offers no Restore', 'This Backup Works' in tr[0][1] and len(tr) == 1 + len([k for k in bk['parts'] if k != 'sitevault']) and not any(w for w, _ in tr)
              and any('Links' in t and 'links' in t for _, t in tr) and not pg.is_visible('#ix-rsok') and 'Files' in pg.inner_text('#ix-tstr .ix-note'), tr)
        hurt = json.loads(json.dumps(bk)); hurt['parts']['links']['data'] = {'x': 1}; fbad = os.path.join(TMP, 'hurt.json'); json.dump(hurt, open(fbad, 'w'))
        pg.set_input_files('#ix-imfile', fbad); wait_js(pg, "document.getElementById('ix-rstst') && document.getElementById('ix-rstst').offsetParent !== null", 10000)
        pg.click('#ix-rstst'); wait_js(pg, "!!document.querySelector('#ix-tstr .ix-chkrow')", 15000); bt = pg.inner_text('#ix-tstr')
        check('U28d ...Test First, before a restore, names the damaged part, and neither test changed the site', '1 Part Has a Problem' in bt and 'damaged' in bt and rev() == was, bt)
        pg.click('#ix-rsno')
        odd = os.path.join(TMP, 'odd.json'); open(odd, 'w').write('{"hello": 1}')
        pg.set_input_files('#ix-imfile', odd); said = until(lambda: pg.evaluate("(document.getElementById('ix-imres').innerText + (document.querySelector('.ix-toast,.toast,[role=status],[role=alert]') || {innerText: ''}).innerText).trim().length > 10"), 8000)
        check('U28b a file that is neither a backup nor a known export says so and changes nothing', said and pg.evaluate("!document.querySelector('#ix-impx [data-r]')"), pg.inner_text('#ix-imres'))
        # ---- keyboard shortcuts ----
        pg.goto(s.base + '/web/links/'); wait_js(pg, "!!(window.HUB && HUB.isAdmin()) && document.querySelectorAll('.tab').length > 1", 20000)
        pg.keyboard.press('?'); pg.wait_for_selector('#ix-dlg.open')
        kt = pg.inner_text('#ix-dlg')
        check('U30 ? lists the shortcuts: search, going to each page with G, and this page\'s own (Links: 1 to 9)', 'Keyboard Shortcuts' in kt and 'Show this list' in kt and 'Settings' in kt and 'Open that tab' in kt and pg.evaluate("document.querySelectorAll('#ix-dlg .ix-krow').length") >= 10, kt)
        pg.keyboard.press('g'); pg.keyboard.press('i'); pg.wait_for_timeout(400)
        check('U31 with a window open, G then I does nothing', '/web/links/' in pg.url)
        pg.keyboard.press('Escape'); until(lambda: not pg.evaluate("document.getElementById('ix-dlg').classList.contains('open')"), 4000)
        pg.focus('#ix-q'); pg.keyboard.type('gi'); pg.wait_for_timeout(400)
        check('U32 typing in a field never counts as a shortcut', '/web/links/' in pg.url and pg.input_value('#ix-q') == 'gi')
        pg.fill('#ix-q', ''); pg.evaluate("document.activeElement.blur()")
        pg.keyboard.press('g'); pg.wait_for_selector('#ix-chord')
        check('U33 G shows where each letter goes', 'Info' in pg.inner_text('#ix-chord') and 'Tasks' in pg.inner_text('#ix-chord'))
        pg.keyboard.press('i'); pg.wait_for_url('**/web/info/', timeout=10000)
        check('U34 G then I opens Info', '/web/info/' in pg.url)
        wait_js(pg, "!!(window.HUB && HUB.isAdmin()) && !!document.querySelector('[data-hub=toggle]')", 20000)
        pg.keyboard.press('e'); pg.wait_for_selector('#ix-ebar:not([hidden])', timeout=10000)
        check('U35 E starts editing the page (the edit bar comes up)', pg.is_visible('#ix-ebar'))
        pg.goto(s.base + '/web/tasks/'); wait_js(pg, "!!(window.HUB && HUB.isAdmin())", 20000); pg.wait_for_timeout(600)
        pg.keyboard.press('g'); pg.keyboard.press('f'); pg.wait_for_url('**/web/files/', timeout=10000)
        check('U36 on Tasks, G then F goes to Files (it does not search the tasks)', '/web/files/' in pg.url)
        pg.goto(s.base + '/web/tasks/'); wait_js(pg, "!!(window.HUB && HUB.isAdmin())", 20000); pg.wait_for_timeout(600)
        pg.keyboard.press('n'); pg.wait_for_selector('#edlg[open], dialog[open]', timeout=5000)
        check('U37 the page\'s own keys still work (Tasks: N opens a new task)', pg.evaluate("!!document.querySelector('dialog[open]')"))
        # ---- (1.86.20) the pages by keyboard alone: Tab, Enter, type, Enter, Escape, and where you are after each ----
        import re as _re
        FOC = "(() => { const e = document.activeElement; return !e || e === document.body ? 'BODY' : (e.getAttribute('aria-label') || e.textContent || e.value || '').trim().replace(/\\s+/g, ' ').slice(0, 60); })()"
        def tab_to(rx, n=150):
            for _ in range(n):
                pg.keyboard.press('Tab'); f = pg.evaluate(FOC)
                if _re.search(rx, f): return f
                if f == 'BODY': pg.evaluate("getSelection().collapse(document.body, 0)")   # past the last button: on from the top (Playwright's Firefox has no toolbar to pass through, and starts anywhere)
            return None
        def gear_edit():
            pg.mouse.move(1, 1); tab_to(r'^Edit and Settings'); pg.keyboard.press('Enter'); until(lambda: not _re.match(r'^Edit and Settings', pg.evaluate(FOC) or ''), 5000); pg.keyboard.press('Enter')
            until(lambda: pg.evaluate("!!document.querySelector('#ix-ebar:not([hidden])') && !!document.activeElement.closest('#ix-ebar')"), 8000); return pg.evaluate(FOC)
        pg.goto(s.base + '/web/info/'); wait_js(pg, "!!(window.HUB && HUB.isAdmin()) && document.querySelectorAll('.box').length > 0", 20000); pg.wait_for_load_state('networkidle')
        on_bar = gear_edit()
        bell = tab_to(r'^Alerts'); pg.keyboard.press('Enter'); pg.wait_for_selector('#ix-nlist'); pg.keyboard.press('Escape'); until(lambda: pg.evaluate("!document.getElementById('ix-nlist')"), 5000)
        k_bell = [bell is not None, pg.evaluate("!document.getElementById('ix-nlist')"), pg.evaluate("document.activeElement.id")]
        tab_to(r'^Search the Whole Site'); opened = pg.evaluate("!document.getElementById('ix-sres').hidden")
        tab_to(r'^Edit and Settings'); closed = pg.evaluate("document.getElementById('ix-sres').hidden")
        box = tab_to(r'^Edit (?!This|tab|and)'); pg.keyboard.press('Enter'); wait_js(pg, "document.activeElement.tagName === 'TEXTAREA'", 5000)
        pg.keyboard.press('Escape'); until(lambda: pg.evaluate("[...document.querySelectorAll('.box .form')].every(f => f.hidden)"), 5000); esc_closed = [pg.evaluate("[...document.querySelectorAll('.box .form')].every(f => f.hidden)"), pg.evaluate(FOC)]
        pg.keyboard.press('Enter'); wait_js(pg, "document.activeElement.tagName === 'TEXTAREA'", 5000); pg.keyboard.press('End'); pg.keyboard.type(' kb')
        pg.keyboard.press('Escape'); until(lambda: pg.evaluate("/Press Save/.test([...document.querySelectorAll('.box .msg')].map(m => m.textContent).join(' '))"), 5000); kept = [pg.evaluate("[...document.querySelectorAll('.box .form')].some(f => !f.hidden)"), pg.evaluate("[...document.querySelectorAll('.box .msg')].map(m => m.textContent).join(' ')")]
        tab_to(r'^Save$', 20); pg.keyboard.press('Enter'); until(lambda: pg.evaluate(FOC) == box, 8000)
        check('U38 by keyboard: Edit This Page from the gear lands on the edit bar; Escape closes the alerts back onto the bell; Tab out of the search closes its panel',
              on_bar not in ('BODY', None) and 'Import and Export' in on_bar and k_bell == [True, True, 'ix-bell'] and opened and closed, (on_bar, k_bell, opened, closed))
        check('U39 Info by keyboard: the box buttons name their box; Escape closes an unchanged editor back onto its Edit button; with changes it asks to Save or Cancel; after Save you are on Edit again',
              box and box.startswith('Edit ') and len(box) > 5 and esc_closed == [True, box] and kept[0] and 'Press Save' in kept[1] and pg.evaluate(FOC) == box, (box, esc_closed, kept, pg.evaluate(FOC)))
        s.php("""$f = hub_dir('links') . '/bookmarks.php'; $d = hub_jread($f) ?: ['settings' => new stdClass, 'tabs' => []]; $d['tabs'][0]['categories'][] = ['id' => 'kbcat', 'title' => 'Keyboard', 'col' => 0, 'links' => []]; hub_write_guarded($f, $d);""")
        pg.goto(s.base + '/web/links/'); wait_js(pg, "!!(window.HUB && HUB.isAdmin()) && document.querySelectorAll('.tab').length", 20000); pg.wait_for_load_state('networkidle')
        gear_edit(); add = tab_to(r'^Add Link to Keyboard$'); pg.keyboard.press('Enter'); wait_js(pg, "document.activeElement.id === 'lUrl'", 5000)
        pg.keyboard.type('https://example.org/kb'); pg.keyboard.press('Enter'); until(lambda: pg.evaluate("!document.getElementById('linkDlg').open"), 5000); until(lambda: pg.evaluate(FOC) == 'Add Link to Keyboard', 8000)
        k_link = [add, pg.evaluate(FOC), pg.evaluate("[...document.querySelectorAll('.links li a')].some(a => a.href === 'https://example.org/kb')")]
        # ---- (1.89.3) Links: boxes, one + and one … on each category, a link moved with Alt and the arrows, the line under the open tab ----
        CAT = "document.querySelector('section.cat[data-id=kbcat]')"
        rows = lambda: pg.evaluate("[...%s.querySelectorAll('.row .t')].map(x => x.textContent)" % CAT)
        items = lambda: pg.evaluate("[...document.querySelectorAll('#ix-pop button')].map(x => x.innerText.trim())")
        pg.click('section.cat[data-id=kbcat] .addl'); pg.wait_for_selector('#linkDlg[open]'); pg.fill('#lUrl', 'https://example.org/two'); pg.fill('#lTitle', 'Second'); pg.click('#linkSave'); until(lambda: len(rows()) == 2, 8000)
        r0 = rows(); pg.evaluate("%s.querySelector('a.main').focus()" % CAT); pg.keyboard.press('Alt+ArrowDown'); until(lambda: rows() == r0[::-1], 5000); moved = [rows() == r0[::-1], pg.evaluate("(document.activeElement.querySelector('.t') || document.activeElement).textContent") == r0[0]]
        check('U41 (1.89.3) Links while editing: Alt and the down arrow move the link you are on, and you stay on it', r0[1] == 'Second' and moved == [True, True], (r0, rows(), moved))
        pg.evaluate("%s.querySelector('.cat-head .more').focus()" % CAT); pg.keyboard.press('Enter'); pg.wait_for_selector('#ix-pop'); m1 = items(); pg.keyboard.press('ArrowDown'); f1 = pg.evaluate("document.activeElement.innerText.trim()")
        pg.keyboard.press('Escape'); back1 = [pg.evaluate("!document.getElementById('ix-pop')"), pg.evaluate(FOC)]
        look = pg.evaluate("(() => { const c = %s, s = getComputedStyle(c); return [parseFloat(s.borderRadius), s.borderTopWidth, c.querySelectorAll('.cat-head .ib').length, !!document.querySelector('.cat-add'), [...document.querySelectorAll('#ix-pop path')].every(p => /^M/.test(p.getAttribute('d')))]; })()" % CAT)
        check('U42 (1.89.3) a category is a box with one + and one …; its menu has Rename, Color, Move, Add Divider and Delete, the arrow keys move in it, and Escape puts you back on the …',
              m1 == ['Rename', 'Color…', 'Move…', 'Add Divider', 'Delete'] and f1 == 'Color…' and back1 == [True, 'More for Keyboard'] and look == [18, '1px', 2, False, True], (m1, f1, back1, look))
        pg.evaluate("%s.querySelector('.cat-head .more').focus()" % CAT); pg.keyboard.press('Enter'); pg.wait_for_selector('#ix-pop')
        pg.evaluate("(() => { const b = %s.querySelector('.cat-head .more'), n = b.cloneNode(true); window.__more = [n, b]; b.replaceWith(n); })()" % CAT); pg.keyboard.press('Escape')
        redrawn = pg.evaluate(FOC); check('U51 (1.89.4) when the page redraws while a menu is open (a save that just finished), closing the menu still puts you on its button', redrawn == 'More for Keyboard', redrawn)
        pg.evaluate("window.__more[0].replaceWith(window.__more[1])")
        pg.click('section.cat[data-id=kbcat] .cat-head .more'); still = pg.evaluate("!!%s" % CAT)
        pg.click('#ix-pop .danger'); until(lambda: pg.evaluate("!%s" % CAT), 5000); gone = pg.evaluate("!%s" % CAT)
        pg.wait_for_selector('#ix-toast.on .ix-tact'); pg.click('#ix-toast .ix-tact'); until(lambda: pg.evaluate("!!%s" % CAT), 5000)
        check('U43 (1.89.3) deleting a category from its menu is one press, and Undo brings it back', still and gone and pg.evaluate("!!%s" % CAT) and len(rows()) == 2, (still, gone))
        line = pg.evaluate("(() => { const t = document.querySelector('.tab.active'), r = t.getBoundingClientRect(), b = document.getElementById('tabs').getBoundingClientRect(); return [getComputedStyle(t).boxShadow.includes('inset'), r.bottom <= b.bottom + .5 && r.top >= b.top - .5]; })()")
        check('U44 (1.89.19) the open tab on Links has an outline of its own, and the tab row does not cut it off', line == [True, True], line)
        size = pg.viewport_size; pg.set_viewport_size({'width': 1280, 'height': 800})
        fits = pg.evaluate("(() => { const r = document.documentElement, was = r.className, h = %s.querySelector('h2'), t = h.textContent; h.textContent = 'Social Media'; const o = ['', 'lk-panels', 'lk-classic'].flatMap(k => { r.classList.remove('lk-panels', 'lk-classic'); if (k) r.classList.add(k); return ['', '.3em'].map(w => { h.style.letterSpacing = w; return h.scrollWidth <= h.clientWidth && h.scrollHeight <= h.clientHeight + 1; }); }); r.className = was; h.style.letterSpacing = ''; h.textContent = t; return o; })()" % CAT); pg.set_viewport_size(size)
        check('U47 (1.89.4) while editing on a 1280 px screen, "Social Media" is never cut off beside + and …, in every Page Style and with a wide font (Panels cut it to "SOCIAL …")', fits == [True] * 6, fits)
        pg.set_viewport_size({'width': 1536, 'height': 729})
        WIN = "(() => { const d = document.querySelector('dialog[open]'), b = d.querySelector('.ix-sb'); return [d.id, d.offsetWidth, b.scrollTop]; })()"
        INNER = "(() => { const r = document.documentElement, o = []; for (const f of ['1', '2', '3', '4']) { r.setAttribute('data-ix-fld', f); for (const i of document.querySelectorAll('dialog[open] :is(.swatch,.ix-uf) input:not([type=color])')) { const c = getComputedStyle(i); if (parseFloat(c.borderTopWidth) || parseFloat(c.borderBottomWidth)) o.push(f + ' ' + (i.id || i.dataset.k)); } } r.removeAttribute('data-ix-fld'); return o; })()"
        wins, boxed = [], []
        for opener in ('#colorsBtn', '#textBtn', '#importBmBtn', '.addl'):
            pg.evaluate("document.querySelector('%s').click()" % opener); pg.wait_for_selector('dialog[open] .ix-sb'); wins.append(pg.evaluate(WIN)); boxed += pg.evaluate(INNER)
            pg.keyboard.press('Escape'); until(lambda: not pg.evaluate("!!document.querySelector('dialog[open]')"), 5000)
        check('U48 (1.89.4) Colors, Text Sizes, Import and Add Link are as wide as the Settings windows (600 px) and open at their top', len(wins) == 4 and all(w[1] == 600 and w[2] == 0 for w in wins), wins)
        check('U49 (1.89.4) a field inside its own frame (a color code, the address of a link) has no second box, with every Fields choice', boxed == [], boxed)
        tc = b.new_context(viewport={'width': 390, 'height': 844}, has_touch=True, is_mobile=True); tp = tc.new_page(); browser_login(tp, s.base); tp.goto(s.base + '/web/links/'); wait_js(tp, "!!(window.HUB && HUB.isAdmin()) && %s" % CAT, 20000)
        tp.evaluate("document.querySelector('[data-hub=toggle]').click()"); wait_js(tp, "document.body.classList.contains('editing') && !!%s.querySelector('.row .more')" % CAT, 10000)
        shown = tp.evaluate("[...%s.querySelector('.row').querySelectorAll('.ib')].filter(x => x.offsetParent).map(x => x.className)" % CAT); tp.evaluate("%s.scrollIntoView({ block: 'center', behavior: 'instant' })" % CAT); tp.tap('section.cat[data-id=kbcat] .row .more'); tp.wait_for_selector('#ix-pop')
        tm = tp.evaluate("[...document.querySelectorAll('#ix-pop button')].map(x => x.innerText.trim())"); tp.tap('#ix-pop button:has-text("Move Down")'); until(lambda: tp.evaluate("[...%s.querySelectorAll('.row .t')].map(x => x.textContent)" % CAT) == r0, 5000)
        after = tp.evaluate("[[...%s.querySelectorAll('.row .t')].map(x => x.textContent), [...document.querySelectorAll('#ix-pop button')].map(x => x.innerText.trim())]" % CAT)
        check('U45 (1.89.3) on a phone a link has one …, with Edit, the moves and Delete; after a move the menu is open again on the same link', len(shown) == 1 and 'more' in shown[0] and tm == ['Edit', 'Move Down', 'Delete'] and after == [r0, ['Move Up']], (shown, tm, after)); tc.close()
        s.php("""$f = hub_dir('links') . '/bookmarks.php'; $d = hub_jread($f); foreach ($d['tabs'] as &$t) $t['categories'] = array_values(array_filter($t['categories'], fn($c) => $c['id'] !== 'kbcat')); hub_write_guarded($f, $d);""")
        check('U40 Links by keyboard: Add Link, type the address, Enter: the link is added and you are back on Add Link (it fell to the page before)', k_link == ['Add Link to Keyboard', 'Add Link to Keyboard', True], k_link)
        pg.goto(s.base + '/web/info/'); wait_js(pg, "!!(window.HUB && HUB.isAdmin()) && document.querySelectorAll('.box .meta:not([hidden])').length > 0", 20000)
        was = pg.viewport_size; pg.set_viewport_size({'width': 1536, 'height': 600}); pg.evaluate("document.querySelector('[data-hub=toggle]').click()"); wait_js(pg, "!!document.querySelector('.box [data-r=cfg]') && document.querySelector('.box [data-r=cfg]').offsetParent !== null", 10000)
        pg.evaluate("document.querySelector('.box [data-r=cfg]').click()"); pg.wait_for_selector('#bxdlg[open]'); bw = pg.evaluate("(() => { const d = document.querySelector('#bxdlg'), b = d.querySelector('.ix-sb'); return [d.offsetWidth, b.scrollTop, b.scrollHeight > b.clientHeight]; })()")
        pg.keyboard.press('Escape'); until(lambda: not pg.evaluate("document.querySelector('#bxdlg').open"), 5000); pg.evaluate("document.querySelector('[data-hub=toggle]').click()"); pg.set_viewport_size(was)
        check('U50 (1.89.4) Box Settings on Info is 600 px wide and opens at its top (it opened scrolled to the end)', bw == [600, 0, True], bw)
        pg.evaluate("window.__cp = null; Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: t => { window.__cp = t; return Promise.resolve(); } } })")
        BOX = "[...document.querySelectorAll('.box')].find(b => b.offsetParent && b.querySelector('.info').innerText.trim() && !b.querySelector('.meta').hidden)"
        pg.evaluate("%s.querySelector('[data-r=copy]').click()" % BOX); until(lambda: pg.evaluate("window.__cp") is not None, 5000)
        ic = pg.evaluate("(() => { const b = %s, c = b.querySelector('[data-r=copy]'), v = x => getComputedStyle(c.querySelector(x)).display !== 'none'; return [c.innerText.trim(), c.classList.contains('ok'), v('.cd'), v('.cp'), c.getAttribute('aria-label'), !!window.__cp]; })()" % BOX)
        t0 = pg.evaluate("%s.querySelector('.meta').textContent" % BOX); pg.evaluate("%s.querySelector('.meta').click()" % BOX); t1 = pg.evaluate("%s.querySelector('.meta').textContent" % BOX); pg.evaluate("%s.querySelector('.meta').click()" % BOX); t2 = pg.evaluate("%s.querySelector('.meta').textContent" % BOX)
        check('U46 (1.89.3) Info: Copy is an icon that turns into a check, and a press on the time shows the whole date, another the short time', ic == ['', True, True, False, 'Copied', True] and t0 == t2 and t1 != t0 and len(t1) > 8, (ic, t0, t1, t2))
        check('U29 no page error', not errs, errs)
        b.close()
finally:
    stop_all()
sys.exit(check.done())
