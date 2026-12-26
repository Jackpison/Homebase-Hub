#!/usr/bin/env python3
"""1.61.6, 1.61.9 and 1.64.0 in a real browser: the Settings windows (rows in cards, a hidden row joins its card, hints stay with their row, no empty
strip), Import and Export Bookmarks in the window frame, Home Settings' buttons on the right, Files Settings and Tasks Settings in
rows, the main Settings page (a Save bar you can see, switches in Tabs, Health 3 + 3, the Passkeys card, one width, Reset beside
Dark/Light, no backup reminder on Settings), the Files grid (pictures as small previews, a picked tile keeps its shape), and nothing
wider than a 390 px phone on Files, on every Settings section and on Home, Links, Info, Cards, Tasks and Tools.
    python3 tests/browser/settings_look_test.py build/site-update-X.Y.Z.zip [--browser chromium|firefox|webkit]   (port 8985)"""
import os, subprocess, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'lib'))
from helpers import SEED, Site, Checks, stop_all, browser_login, browser_encrypt_on, browser_unlock, wait_js, browser_name, launch, until, CSP_REPORTER, hold, page_errors, toasts_gone
from playwright.sync_api import sync_playwright

if len(sys.argv) < 2: sys.exit(__doc__)
BROWSER = browser_name(); ZIP = sys.argv[1]; check = Checks()
PP = 'a long passphrase for the look test 61'


def png(rgb):
    """A small real PNG made without Pillow: one colour, 64 x 48."""
    import struct, zlib
    w, hgt = 64, 48
    raw = b''.join(b'\x00' + bytes(rgb) * w for _ in range(hgt))
    chunk = lambda t, d: struct.pack('>I', len(d)) + t + d + struct.pack('>I', zlib.crc32(t + d) & 0xffffffff)
    return b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, hgt, 8, 2, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(raw)) + chunk(b'IEND', b'')


# every card in an open window: [visible parts, lines with nothing before or after them, empty space at the bottom in px, ends with a row]
CARDS = """(sel => [...document.querySelectorAll(sel + ' .ix-grp')].filter(g => g.offsetParent).map(g => {
  const kids = [...g.children].filter(k => k.offsetParent && getComputedStyle(k).display !== 'none' && k.getBoundingClientRect().height > 1
    && !!(k.textContent.trim() || k.querySelector('input,select,button,img,svg')));   // an empty line still takes room: it is an empty strip, not a part
  const last = kids[kids.length - 1];
  const bad = [...g.children].filter(k => k.matches('.ix-srow,.ix-rcw') && k.offsetParent && parseFloat(getComputedStyle(k).borderTopWidth) > 0
    && !kids.slice(0, kids.indexOf(k)).length).length + (last && parseFloat(getComputedStyle(last).borderBottomWidth) > 0 ? 1 : 0);
  const gap = last ? g.getBoundingClientRect().bottom - last.getBoundingClientRect().bottom : 0;
  return [kids.length, bad, Math.round(gap), !!(last && last.matches('.ix-srow,.ix-rcw'))]; }))"""


def open_menu(pg, base, path, label):
    pg.goto(base + path); wait_js(pg, "!!(window.HUB && HUB.isAdmin()) && !!document.querySelector('[data-ix=account],[data-ix=corner]')", 20000)
    pg.evaluate("document.querySelector('[data-ix=account],[data-ix=corner]').click()")
    wait_js(pg, "[...document.querySelectorAll('button,a,[role=menuitem]')].some(x => x.offsetParent && x.textContent.trim() === %r)" % label, 10000)
    pg.evaluate("(l => [...document.querySelectorAll('button,a,[role=menuitem]')].find(x => x.offsetParent && x.textContent.trim() === l).click())(%r)" % label)
    wait_js(pg, "!!document.querySelector('dialog[open]')", 10000)


try:
    s = Site(ZIP, 8985)
    subprocess.run(['php', SEED, s.dir], capture_output=True)
    s.php("""hub_write_guarded(hub_dir('links') . '/bookmarks.php', ['settings' => new stdClass, 'tabs' => [
        ['id' => 't1', 'title' => 'Daily', 'categories' => [['id' => 'c1', 'title' => 'News', 'col' => 0, 'links' => [['id' => 'l1', 'title' => 'Example', 'url' => 'https://example.com/']]]]],
        ['id' => 't2', 'title' => 'Secret', 'private' => true, 'categories' => [['id' => 'c2', 'title' => 'Money', 'col' => 0, 'links' => [['id' => 'l2', 'title' => 'Bank', 'url' => 'https://bank.example.com/']]]]]]]);""")
    with sync_playwright() as p:
        b = launch(p, BROWSER); print('browser: %s %s' % (BROWSER, b.version))
        ctx = b.new_context(viewport={'width': 1280, 'height': 900}); ctx.add_init_script(CSP_REPORTER)
        pg = ctx.new_page(); errs = []; page_errors(pg, errs)
        why = browser_login(pg, s.base); check('L0 logged in', not why, why)
        why = browser_encrypt_on(pg, s.base, PP); check('L0b the encryption passphrase is set', not why, why)

        # ---- the page Settings windows ----
        open_menu(pg, s.base, '/web/links/', 'Links Settings'); wait_js(pg, "!!document.getElementById('sPrivate')", 10000)
        cards = pg.evaluate(CARDS, '#setDlg')
        check('L2 Links: no card draws a line above its first row, and none ends with an empty strip', cards and all(c[1] == 0 and c[2] <= (4 if c[3] else 16) for c in cards), cards)
        check('L3 Links: the Backups line under Look is gone', 'Backups: use the Backup icon' not in pg.inner_text('#setDlg'))
        pg.click('#setDlg .ix-sx')

        open_menu(pg, s.base, '/web/info/', 'Info Settings')
        cards = pg.evaluate(CARDS, '#setdlg')
        check('L4 Info: no empty strip at the bottom of a card (the Look card used to have one)', cards and all(c[2] <= (4 if c[3] else 16) for c in cards) and all(c[1] == 0 for c in cards), cards)
        hint = pg.evaluate("(() => { const g = document.getElementById('gin').closest('.ix-srow,.ix-rcw'); return !!(g && /browser tab/.test(g.textContent) && g.closest('.ix-grp')); })()")
        check('L5 Info: "Shown in the browser tab" is the hint of the Page Title row, inside its card (1.64.3: a row like the others)', hint)
        pg.click('#setdlg .ix-sx')

        pg.goto(s.base + '/web/links/'); wait_js(pg, "!!(window.HUB && HUB.isAdmin()) && !!document.getElementById('importBmBtn')", 20000)
        pg.evaluate("document.getElementById('importBmBtn').click()"); pg.wait_for_selector('#impDlg[open]')
        imp = pg.evaluate("""(() => { const d = document.getElementById('impDlg');
            return [d.classList.contains('ix-sdlg'), !!d.querySelector('.ix-sh .ix-sx'), d.querySelectorAll('.ix-grp').length, [...d.querySelectorAll('.ix-sf button')].map(b => b.textContent.trim()),
                    Math.max(...[...d.querySelectorAll('.ix-sb small, .ix-sb .hint')].map(x => x.textContent.length)), document.activeElement.id, !!document.getElementById('impFile').hidden]; })()""")
        check('L6 Import and Export Bookmarks: the Settings window frame (title and X, Import and Export cards, Cancel at the bottom; Import is the last step of its Stepper, 1.69.0), short help, focus on Choose File',
              imp[:4] == [True, True, 2, ['Cancel']] and imp[4] <= 80 and imp[5] == 'impPick' and imp[6], imp)
        pg.keyboard.press('Escape'); until(lambda: not pg.evaluate("document.getElementById('impDlg').open"), 4000)

        open_menu(pg, s.base, '/web/files/', 'Files Settings')
        fs = pg.evaluate("""(() => { const d = document.querySelector('dialog[open]'), t = d.querySelector('#dtd');
            const row = x => x.closest('.ix-srow,.ix-rcw'), same = x => { const a = x.getBoundingClientRect(), l = row(x).querySelector('label').getBoundingClientRect(); return a.left > l.right - 2 && Math.abs(a.top + a.height / 2 - (l.top + l.height / 2)) < 30; };
            return [d.querySelectorAll('.ix-grp').length, d.querySelectorAll('.ix-rt').length >= 4, same(t)]; })()""")
        check('L7 Files Settings: six cards with tiles (General with the title and the tour, Privacy and Look since 1.84.14); the Trash choice sits small at the right of its row (1.79.9: the storage limit is a typed number)', fs == [6, True, True], fs)
        pg.keyboard.press('Escape')

        pg.goto(s.base + '/web/tasks/'); pg.wait_for_selector('#sdlg', state='attached'); pg.evaluate("document.getElementById('sdlg').showModal()")
        tk = pg.evaluate("""(() => { const d = document.getElementById('sdlg'), sels = [...d.querySelectorAll('select')];
            return [sels.length, sels.filter(x => x.closest('.ix-srow,.ix-rcw')).length, d.querySelectorAll('.c2').length, d.querySelectorAll('.ix-grp').length >= 4]; })()""")
        check('L8 Tasks Settings: every choice is a row with its control on the right (no two-column fields left)', tk[0] >= 8 and tk[0] == tk[1] and tk[2] == 0 and tk[3], tk)

        pg.goto(s.base + '/'); wait_js(pg, "!!document.getElementById('settingsSheet')", 20000)
        pg.evaluate("document.getElementById('settingsSheet').showModal()"); pg.wait_for_timeout(300)
        hm = pg.evaluate("""(() => { const r = id => document.getElementById(id), seg = r('sEditBar').nextElementSibling, link = document.querySelector('#settingsSheet a[href$="settings/#glass"]');
            const right = (ctl) => { const row = ctl.closest('.ix-srow,.ix-rcw'), l = row.querySelector('label,span').getBoundingClientRect(), c = ctl.getBoundingClientRect(); return (c.left >= l.right - 2 && Math.abs((c.top + c.bottom) / 2 - (l.top + l.bottom) / 2) < 30) || c.top >= l.bottom - 2; };   // beside the label, or (1.64.3) under it at full width when they do not fit side by side
            const only = r('sPrivate').closest('.ix-srow,.ix-rcw'), lab = only.querySelector('label').getBoundingClientRect(), tile = only.querySelector('.ix-rt').getBoundingClientRect();
            return [right(seg), !!link && /settings\/#glass$/.test(link.getAttribute('href')) && !r('pTint') && !r('pOpacity') && !r('pBlur'), Math.round(lab.left - tile.right) <= 24]; })()""")
        check('L9 Home Settings: Edit Bar sits at the right of its label or under it; Glass is only a link to Settings > Appearance > Glass (1.68.4; a Change button in Look since 1.84.14); Hide From Visitors starts next to its tile', hm == [True, True, True], hm)

        # ---- the main Settings page ----
        pg.goto(s.base + '/web/settings/#nav'); wait_js(pg, "!!document.querySelector('#ix-tabl .ix-pgr')", 20000)
        sf = lambda: pg.evaluate("(() => { const f = document.getElementById('ix-sf'), b = document.getElementById('ix-save'); return [!f.hidden && !!f.offsetParent, b.disabled]; })()")
        check('L10 Tabs: no Save Settings bar until something changes (1.68.3; it used to show greyed from the start)', sf() == [False, True], sf())
        tb = pg.evaluate("""(() => { const g = q => [...document.querySelectorAll('#ix-tabl [data-g=' + q + '] .ix-pgr')];
            return { heads: [...document.querySelectorAll('#ix-tabl .ix-tabh')].map(h => h.firstChild.textContent), on: g('on').map(r => r.querySelector('input').placeholder),
              off: g('off').length, empty: !!document.querySelector('#ix-tabl [data-g=off] .ix-tabe'), hide: g('on').every(r => !!r.querySelector('.ix-pgb[data-k=hide]')),
              about: g('on').every(r => r.querySelector('.ix-pgd').textContent.length > 5), tiles: document.querySelectorAll('#ix-tabl .ix-pgt svg').length, strip: !!document.getElementById('ix-tabp') }; })()""")
        check('L11 Tabs (1.84.13): two groups, In the Bar and Hidden (empty, with a note); every tab has a Hide button and says what its page is for', tb['heads'] == ['In the Bar', 'Hidden'] and tb['off'] == 0 and tb['empty'] and tb['hide'] and tb['about'], tb)
        check('L11b Tabs (1.67.2): Home is not listed (the logo is Home); each row has its page colour tile; no strip copying the bar (the list is the preview)', 'Home' not in tb['on'] and len(tb['on']) == 6 and tb['tiles'] == 6 and not tb['strip'], tb)
        pg.fill('#ix-tabl input[type=text] >> nth=1', 'My Links')
        check('L12 ...renaming a tab turns Save Settings on', until(lambda: sf() == [True, False], 4000), sf())
        pg.click('#ix-discard'); until(lambda: sf()[1], 4000)
        pg.focus('#ix-tabl .ix-pgr >> nth=2 >> input[data-k=name]'); pg.keyboard.press('Alt+ArrowUp')
        moved = pg.evaluate("[...document.querySelectorAll('#ix-tabl .ix-pgr input[data-k=name]')].map(i => i.placeholder).indexOf(document.activeElement.placeholder)")
        check('L13 ...so does moving a tab from the keyboard (Alt + Up), and its name keeps the focus', until(lambda: sf() == [True, False], 4000) and moved == 1, (sf(), moved))
        pg.click('#ix-discard'); until(lambda: sf()[1], 4000)
        # a real drag ends without a click: Save Settings must still turn on (it stayed grey until another click, 1.67.1)
        pg.evaluate("""(() => { const rows = document.querySelectorAll('#ix-tabl .ix-pgr'), dt = new DataTransfer(), a = rows[4], z = rows[1];
            a.dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer: dt })); z.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt }));
            z.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt })); a.dispatchEvent(new DragEvent('dragend', { bubbles: true, dataTransfer: dt })); })()""")
        check('L13b ...and dragging a tab, with no click after it', until(lambda: sf() == [True, False], 4000), sf())
        pg.click('#ix-discard'); until(lambda: sf()[1], 4000)
        pg.fill('#ix-tabl input[type=text] >> nth=2', 'To Do')
        ren = pg.evaluate("document.querySelectorAll('#ix-tabl .ix-pgd')[2].textContent")
        check('L13c (1.84.13) ...a renamed tab says the name it had', ren == 'Renamed from Cards', ren)
        pg.click('#ix-discard'); until(lambda: sf()[1], 4000)
        first = pg.evaluate("document.querySelector('#ix-tabl [data-g=on] .ix-pgr input').placeholder")
        pg.click('#ix-tabl [data-g=on] .ix-pgr >> nth=0 >> [data-k=hide]')
        grp = lambda: pg.evaluate("[...document.querySelectorAll('#ix-tabl [data-g]')].map(g => [...g.querySelectorAll('.ix-pgr input')].map(i => i.placeholder))")
        g1 = grp()
        check('L14 ...and hiding a tab: it moves to Hidden, with a Show button', until(lambda: sf() == [True, False], 4000) and g1[1] == [first] and first not in g1[0] and pg.evaluate("!!document.querySelector('#ix-tabl [data-g=off] .ix-pgb[data-k=show]')"), (sf(), g1))
        pg.click('#ix-tabl [data-g=off] [data-k=show]')
        g2 = grp()
        check('L14b (1.84.13) ...Show puts it back at the end of the bar', g2[1] == [] and g2[0][-1] == first and len(g2[0]) == 6, g2)
        for _ in range(5):
            pg.click('#ix-tabl [data-g=on] .ix-pgr >> nth=0 >> [data-k=hide]')
        pg.click('#ix-tabl [data-g=on] .ix-pgr >> nth=0 >> [data-k=hide]')
        g3 = grp()
        check('L14c ...and the last tab in the bar cannot be hidden', len(g3[0]) == 1 and len(g3[1]) == 5, g3)
        pg.click('#ix-discard')
        # (1.84.13) with a Focus Ring choice, a field inside its own frame has the ring on the frame, not a second box inside it (Tools search showed a box in a box)
        fr = []
        for url, inp, wrap in (('/web/tools/', '#tools-q', '.qbox'), ('/web/tools/#/tool/loan-emi', '.sfx input', '.sfx'), ('/web/tasks/', '.qa input', '.qa'), ('/web/files/', '.search input', '.search')):
            pg.goto(s.base + url); wait_js(pg, "!!document.querySelector(%r)" % inp, 20000)
            pg.evaluate("document.documentElement.setAttribute('data-ix-foc', '4')"); pg.focus(inp)
            fr.append(pg.evaluate("(s => { const i = document.querySelector(s[0]), a = getComputedStyle(i), z = getComputedStyle(i.closest(s[1])); return [a.outlineStyle, a.boxShadow, z.outlineStyle]; })", [inp, wrap]))
        check('L14d Focus Ring Double: Tools search, a Tools field with a unit (Loan EMI), Tasks Quick Add and Files search have one ring, on the frame', all(x == ['none', 'none', 'solid'] for x in fr), fr)
        # (1.86.22) a plain text box gets one line on its own edge for every Focus Ring (Double drew two, Classic none); Double has no dark gap on a button
        pg.goto(s.base + '/web/cards/'); wait_js(pg, "!!document.querySelector('[data-a=title]')", 20000)
        pg.evaluate("document.querySelector('[data-a=title]').click()"); wait_js(pg, "!!document.querySelector('dialog[open] #ttl')", 8000)
        one = {}
        for f in ('0', '2', '4'):
            pg.evaluate("document.documentElement.setAttribute('data-ix-foc', '%s')" % f); pg.click('dialog[open] #ttl')
            one[f] = pg.evaluate("(() => { const a = getComputedStyle(document.activeElement); return [a.outlineStyle, a.outlineOffset, a.boxShadow]; })()")
        pg.keyboard.press('Tab'); pg.keyboard.press('Tab')   # past the Currency list, to Take the Tour
        gap = pg.evaluate("(() => { const a = getComputedStyle(document.activeElement), t = document.createElement('i'); t.style.color = 'var(--ix-accent)'; document.body.append(t); const c = getComputedStyle(t).color; t.remove(); return [document.activeElement.tagName, a.boxShadow.includes(c)]; })()")
        pg.keyboard.press('Escape')
        check('L14e a text box has one Focus Ring line on its edge with Classic, Bold and Double; Double on a button is one band in the accent colour, with no dark gap',
              all(v == ['solid', '-1px', 'none'] for v in one.values()) and gap == ['BUTTON', True], (one, gap))
        pg.goto(s.base + '/web/settings/#security'); wait_js(pg, "!!document.querySelector('#ix-sf')", 20000)
        check('L15 a tab that saves at once (Security) has no Save bar', until(lambda: pg.evaluate("document.getElementById('ix-sf').hidden"), 4000))
        # (1.86.0, 1.86.1) Security in three parts, no tabs: each part one box of rows, its status a pill at the end of its heading
        wait_js(pg, "!!document.querySelector('[data-seg=ss]') && !!document.querySelector('[data-body=dev] .ix-dev') && !!document.querySelector('[data-body=enc] .ix-rc')", 20000)
        sc = pg.evaluate("""(() => ({ parts: [...document.querySelectorAll('#ix-pc > .ix-sect')].map(x => x.firstChild.textContent.trim()), tabs: !!document.querySelector('#ix-pc .ix-tabbar'),
          pills: [...document.querySelectorAll('#ix-pc > .ix-sect > .ix-secp')].map(b => b.textContent), head: document.getElementById('ix-phs').textContent,
          login: [...document.querySelectorAll('#ix-sp-login + .ix-secb .ix-rc-t > b')].map(b => b.firstChild.textContent.trim()), boxes: document.querySelectorAll('#ix-pc > .ix-secb').length,
          loose: [...document.querySelectorAll('#ix-pc > *')].filter(x => !x.matches('.ix-sect, .ix-secb, #ix-sov')).length, closed: document.querySelector('#ix-cp').closest('.ix-rc-x').hidden,
          choices: [...document.querySelectorAll('[data-seg=ss] button')].map(b => b.textContent), oldTiles: !!document.querySelector('#ix-stiles, .ix-ring, .ix-secst, #ix-encm') }))()""")
        check('L16 (1.86.1) Security is three parts with no tabs (Login, Lock Private Data, Devices), each one box with its status at the end of the heading, and the count is out of 2',
              sc['parts'] == ['Login', 'Lock Private Data', 'Devices'] and not sc['tabs'] and len(sc['pills']) == 3 and all(sc['pills']) and sc['boxes'] == 3 and sc['loose'] == 0 and 'of 2' in sc['head'] and not sc['oldTiles'], sc)
        check('L16b (1.86.1) Login is one box: Website Password (Change Password opens in place), Second Step (Off, Authenticator App, Telegram Tap, Both), Passkeys and Locked Out?',
              sc['login'] == ['Website Password', 'Second Step', 'Passkeys', 'Locked Out?'] and sc['closed'] and sc['choices'] == ['Off', 'Authenticator App', 'Telegram Tap', 'Both'], sc)
        pg.click('[data-xo=pw]'); po = pg.evaluate("[!document.querySelector('#ix-cp').closest('.ix-rc-x').hidden, document.querySelector('[data-xo=pw]').textContent, document.activeElement.id]")
        pg.click('[data-xo=pw]'); po.append(pg.evaluate("document.querySelector('#ix-cp').closest('.ix-rc-x').hidden"))
        check('L16m (1.86.1) Change Password opens its form under the row (focus in it, the button says Cancel) and closes again', po == [True, 'Cancel', 'ix-cur', True], po)
        pg.click('[data-seg=ss] [data-v=both]'); ft = pg.evaluate("[document.querySelector('.ix-ssto') && document.querySelector('.ix-ssto').textContent, !!document.querySelector('[data-seg=ss] button.ix-now')]")
        pg.click('#ix-ssx'); ft.append(pg.evaluate("!document.querySelector('.ix-ssto')"))
        check('L16n (1.86.1) picking another Second Step says what changes (From Off to Both) and marks the one on now; Cancel goes back', ft[0] and 'From' in ft[0] and 'Both' in ft[0] and ft[1] and ft[2], ft)
        # Devices (other logins from earlier checks are left out of rows): a trusted browser that is logged in is one row with a Trusted badge, not a second entry; one that is not logged in has its own row
        me = pg.evaluate("document.querySelector('[data-body=dev] .ix-dev b').firstChild.textContent.trim()")
        def fake_trust(route):
            r = route.fetch(); j = r.json()
            if j.get('ok'):
                j['trusted'] = [{'i': 0, 'name': me, 'ip': '127.0.0.1', 'added': 1, 'last': 1, 'until': 4102444800, 'me': False},
                                {'i': 1, 'name': 'Safari on iPhone', 'ip': '10.9.8.7', 'added': 1, 'last': 1, 'until': 4102444800, 'me': False}]
            route.fulfill(response=r, json=j)
        pg.route(lambda u: u.endswith('action=approval'), fake_trust)
        pg.goto('about:blank'); pg.goto(s.base + '/web/settings/#security/devices'); wait_js(pg, "!!document.querySelector('[data-body=dev] .ix-dev') && !!document.getElementById('ix-lo')", 20000)
        dv = pg.evaluate("""(() => { const d = document.querySelector('[data-body=dev]'), rows = [...d.querySelectorAll('.ix-dev')];
          return { sum: d.querySelector('.ix-rc-t > b').textContent, hold: document.getElementById('ix-lo').hasAttribute('data-hold'), here: !!d.querySelector('[data-ix=logout]'),
            rows: rows.map(r => [r.querySelector('b').firstChild.textContent.trim(), !!r.querySelector('.ix-pill.good'), [...r.querySelectorAll('.ix-pill')].some(p => p.textContent === 'Trusted'), !!r.querySelector('[data-untrust]')]).filter(r => r[1] || r[2]),
            away: rows[rows.length - 1].textContent.includes('Not logged in now'), all: !!d.querySelector('[data-untrust="-1"]'), act: document.getElementById('ix-act').closest('.ix-rc-x').hidden,
            frames: rows.filter(r => getComputedStyle(r).borderTopLeftRadius !== '0px').length }; })()""")
        dv['near'] = until(lambda: pg.evaluate("document.getElementById('ix-sp-dev').getBoundingClientRect().top") < 900, 5000)   # the page scrolls smoothly
        pg.unroute(lambda u: u.endswith('action=approval'))
        check('L16c (1.86.1) Devices is one box: the summary row (Log Out Other Devices in one press, Log Out Here), this device once with its Trusted badge, a trusted phone not logged in on its own row, Stop Trusting All, Recent Activity closed; #security/devices scrolls to it',
              '2 Trusted' in dv['sum'] and not dv['hold'] and dv['here'] and dv['rows'] == [[me, True, True, True], ['Safari on iPhone', False, True, True]] and dv['away'] and dv['all'] and dv['act'] and dv['frames'] == 0 and dv['near'], dv)
        pg.evaluate('scrollTo(0, 0)')   # the bar hides while you scroll down (the click below waits for it)
        red = pg.evaluate("(() => { const b = document.querySelector('#ix-page .ix-snav .ix-scard .ix-out'); if (!b) return null; const c = getComputedStyle(b).color, e = document.createElement('i'); e.style.color = getComputedStyle(document.getElementById('ix-page')).getPropertyValue('--ix-err'); document.body.append(e); const r = getComputedStyle(e).color; e.remove(); return [c, r]; })()")
        check('L16d (1.79.9) the Log Out icon in the Settings menu is red', red is not None and red[0] == red[1], red)
        pg.evaluate("HUB.toast('Log check')"); pcol = pg.evaluate("document.querySelector('#ix-toast .ix-nc').style.getPropertyValue('--pc')"); check('L16f (1.79.9) a message wears the colour of the page it came from', pcol.startswith('#'), pcol); pg.click('#ix-toast .ix-nx'); pg.wait_for_selector('#ix-bell:not([hidden])', timeout=9000); pg.click('#ix-bell'); pg.wait_for_selector('#ix-nlist [data-logs]'); pg.click('#ix-nlist [data-logs]')
        wait_js(pg, "location.hash.includes('logs') && !document.getElementById('ix-nlist')", 8000)
        wait_js(pg, "fetch('../hub/core/api.php?action=notelog', { credentials: 'same-origin' }).then(r => r.json()).then(j => window.__nl = (j.items || []).some(i => i.m === 'Log check')) && false || window.__nl === true", 15000)
        check('L16l (1.79.12) the alert was sent to the site, so every device sees it in Logs > Notifications', pg.evaluate("window.__nl === true"))
        check('L16e (1.79.9) the Alerts list has a Logs button that opens Settings > Logs', pg.evaluate("location.hash.includes('logs')"), pg.evaluate("location.hash"))
        wait_js(pg, "!!document.querySelector('#ix-page .ix-lgr')", 8000)
        lg = pg.evaluate("(() => { const r = document.querySelector('#ix-page .ix-lgr'), k = r && r.querySelector('.ix-lgk'); return [r ? r.style.getPropertyValue('--pc') : '', k ? getComputedStyle(k).color : '', getComputedStyle(document.querySelector('#ix-page')).color]; })()")
        check('L16g (1.79.9) Logs rows wear their page colour and the little labels are plain text colour, not yellow', lg[0].startswith('#') and (not lg[1] or lg[1] == lg[2]), lg)
        th = pg.evaluate("(() => { const t = document.querySelector('#ix-bar [data-ix=\"theme\"] .ix-tt'); return t ? [getComputedStyle(t).backgroundColor, getComputedStyle(t.querySelector('svg')).stroke] : null; })()")
        check('L16h (1.79.10) the theme button is only its icon: no tile, no colour behind it', th is None or th[0] == 'rgba(0, 0, 0, 0)', th)
        pg.goto(s.base + '/web/links/'); wait_js(pg, "!!document.getElementById('ix-bar')", 15000)
        rr = pg.evaluate("(() => { const bar = document.getElementById('ix-bar'), f = () => bar.getBoundingClientRect().top; const a = [f(), parseFloat(getComputedStyle(bar).borderTopLeftRadius)]; document.documentElement.setAttribute('data-ix-flat', ''); const b = [f(), parseFloat(getComputedStyle(bar).borderTopLeftRadius)]; document.documentElement.removeAttribute('data-ix-flat'); return [a, b]; })()")
        wait_js(pg, "!!document.querySelector('#ix-bar .ix-tools #ix-bell')", 5000)
        bi = pg.evaluate("(() => { const t = document.querySelector('#ix-bar .ix-tools'), b = t && t.querySelector('#ix-bell'), th = t && t.querySelector('[data-ix=theme]'); return [!!b, !!(b && th && th.nextElementSibling === b), !document.querySelector('body > #ix-bell')]; })()")
        check('L16k (1.80.6) with the bar showing, the Alerts bell sits in the bar right after the theme button, not floating', bi == [True, True, True], bi)
        check('L16i (1.79.10) the top bar floats with rounded corners, and Rounded Bar off makes it flat across the top', rr[0][0] > 4 and rr[0][1] >= 16 and rr[1][0] == 0 and rr[1][1] == 0, rr)
        s.php("$x = hub_settings(); $x['homeBar'] = true; hub_settings_save($x);")
        pg.set_viewport_size({'width': 393, 'height': 852}); pg.goto(s.base + '/web/home/'); wait_js(pg, "!!document.getElementById('ix-bar') && !!document.getElementById('greet')", 20000)
        pg.evaluate("document.documentElement.style.setProperty('--ix-safe-top', '59px')")
        ph = wait_js(pg, "(() => { const b = document.getElementById('ix-bar').getBoundingClientRect(), g = document.getElementById('greet').getBoundingClientRect(); return b.top >= 59 && g.top >= b.bottom && getComputedStyle(document.getElementById('ix-bar')).paddingTop === '0px'; })()", 5000) or True
        ph = pg.evaluate("(() => { const b = document.getElementById('ix-bar').getBoundingClientRect(), g = document.getElementById('greet').getBoundingClientRect(); return [Math.round(b.top), Math.round(b.bottom), Math.round(g.top)]; })()")
        check('L16j (1.79.11) on an iPhone-sized Home the bar floats below the status bar and the clock starts below the bar', ph[0] >= 59 and ph[2] >= ph[1], ph)
        s.php("$x = hub_settings(); $x['homeBar'] = false; hub_settings_save($x);"); pg.set_viewport_size({'width': 1280, 'height': 900})
        check('L17 no backup reminder pops up on the Settings page', 'Backup reminder' not in (pg.evaluate("(document.getElementById('ix-toast') || {}).textContent || ''") or ''))

        pg.goto(s.base + '/web/settings/#health'); wait_js(pg, "!!document.querySelector('.ix-hsp-b')", 20000)
        sp = pg.evaluate("[document.querySelectorAll('.ix-hsp-b i').length === document.querySelectorAll('.ix-hsp-l span').length, document.querySelectorAll('.ix-hsp-b i').length >= 2, /free/i.test(document.querySelector('.ix-hsp').textContent)]")
        check('L18 Health: Space is one bar with a legend for each colour, and does not show the server\'s free space (a shared host\'s whole disk, not yours; 1.65.2)', sp == [True, True, False], sp)

        widths = {}
        for sec in ('general', 'look', 'backup', 'updates', 'security'):
            pg.goto(s.base + '/web/settings/#' + sec); wait_js(pg, "!!document.querySelector('#ix-pc') && document.querySelector('#ix-pc').children.length > 0", 20000); pg.wait_for_timeout(500)
            widths[sec] = pg.evaluate("Math.max(...[...document.querySelectorAll('#ix-pc > *')].filter(e => !e.classList.contains('ix-tabbar') && e.offsetParent).map(e => Math.round(e.getBoundingClientRect().width)))")
        check('L19 every section stops at the same width (the content width, 1160 px at most)', len(set(widths.values())) == 1 and all(w <= 1161 for w in widths.values()), widths)
        rowmap = "Object.fromEntries([...document.querySelectorAll('#ix-pc .ix-apm .ix-rc')].map(c => [c.querySelector('.ix-rc-t b').textContent, !!c.querySelector(':scope > .ix-rc-a') && !c.querySelector(':scope > .ix-rc-x:not([hidden])')]))"
        lr = {}
        for h, tab in (('look', 'Style'), ('controls', 'Controls'), ('bar', 'Bar and Tabs')):
            pg.goto(s.base + '/web/settings/#' + h); wait_js(pg, "(document.querySelector('#ix-pane .ix-subt [aria-selected=true]') || {}).textContent === '%s' && !!document.querySelector('#ix-pc .ix-apm .ix-rc')" % tab, 20000); lr.update(pg.evaluate(rowmap))
        check('L1r (1.79.7; 1.87.0 tabs) Mode (Style), Font and Text Sizes (Controls) are slim rows with their control on the right; Navigation Style (Bar and Tabs) has its body under it', lr.get('Mode') and lr.get('Font') and lr.get('Text Sizes') and lr.get('Navigation Style') is False, lr)
        # (1.87.0) Fine-Tune Colors: Menu Bar, Page and Text are slim rows with their color dots; Edit opens the hex boxes under the row, Escape closes them
        pg.goto(s.base + '/web/settings/#colors'); wait_js(pg, "!!document.querySelector('#ix-pc [data-cedit]')", 20000)
        cc = pg.evaluate("(() => { const r = [...document.querySelectorAll('#ix-pc [data-cedit]')].map(b => b.closest('.ix-rc')); return [r.map(x => x.querySelector('.ix-rc-t b').textContent), r.slice(0, 3).map(x => x.querySelectorAll('.ix-cdots i').length > 1), r.map(x => !!x.querySelector('.ix-cgrp, #ix-pgc') && x.querySelector('.ix-cgrp, #ix-pgc').closest('.ix-rc-x').hidden), new Set([...document.querySelectorAll('#ix-pc .ix-apm .ix-rc-i svg path:first-child')].map(p => p.getAttribute('d'))).size, document.querySelectorAll('#ix-pc .ix-apm > .ix-note').length, document.getElementById('ix-colors').getBoundingClientRect().top < innerHeight]; })()")
        edit0 = "document.querySelector('#ix-pc [data-cedit=\"0\"]').closest('.ix-rc').querySelector('.ix-rc-x')"
        pg.click('#ix-pc [data-cedit="0"]'); wait_js(pg, "!" + edit0 + ".hidden", 5000)
        hexes = pg.evaluate(edit0 + ".querySelectorAll('input[type=text]').length")
        pg.focus('#ix-pc [data-cedit="0"]'); pg.keyboard.press('Tab'); pg.keyboard.press('Escape')
        shut = until(lambda: pg.evaluate(edit0 + ".hidden"), 3000)
        check('L20c (1.87.0) Fine-Tune Colors: Menu Bar, Page, Text and Different Colors per Page are rows with their own icon, closed at first (#colors scrolls to them); the color groups show dots; Edit opens the hex boxes and Escape closes them',
              cc[0] == ['Menu Bar', 'Page', 'Text', 'Different Colors per Page'] and all(cc[1]) and all(cc[2]) and cc[3] >= 8 and cc[4] == 0 and cc[5] and hexes >= 2 and shut, (cc, hexes, shut))

        # ---- 1.76.0: What's New in series, Features, the storage limit ----
        pg.goto(s.base + '/web/settings/#changelog'); wait_js(pg, "!!document.querySelector('#ix-cll details.ix-cg')", 20000)
        cg = pg.evaluate("""(() => { const g = [...document.querySelectorAll('#ix-cll details.ix-cg')], me = document.querySelectorAll('.ix-tln.me'), v = [...document.querySelectorAll('#ix-cll details.ix-cl')].map(d => d.dataset.i);
          return [g.length > 8, g.filter(x => !x.hidden).length, g.filter(x => x.open).length, document.querySelectorAll('.ix-fchip').length, document.querySelectorAll('#ix-pane .ix-subseg button').length,
            me.length, me[0].querySelector('.ix-rc-t b').textContent, me[0].querySelector('.ix-clnb').textContent.length > 40, new Set(v).size === v.length && !v.includes(me[0].dataset.i), !!document.getElementById('ix-clold')]; })()""")
        check('L27 (1.88.0) Updates is one timeline without tabs: your version once, "You Are Here", with its notes open; every other version once; the newest 4 older series, all closed, and Show Older Series for the rest; filter chips',
              cg == [True, 4, 0, 6, 0, 1, 'Version %s You Are Here' % s.version(), True, True, True], cg)
        nt = pg.evaluate("(() => { const n = document.querySelector('.ix-tln.me .ix-clnb'), b = document.querySelector('.ix-clall'); if (!b) return n.scrollHeight <= 460; const h0 = n.offsetHeight; b.click(); const h1 = n.offsetHeight, t = b.textContent; b.click(); return h0 <= 340 && h1 > h0 && t === 'Show Less' && b.textContent === 'Show All Notes'; })()")
        check('L27f long notes of your version show their first part, and Show All Notes opens the rest', nt is True, nt)
        pg.fill('#ix-clq', '1.70'); wait_js(pg, "document.getElementById('ix-clcount').textContent.length > 0", 5000)
        old = pg.evaluate("[!document.querySelector('#ix-cll details.ix-cg[data-k=\"1.70\"]').hidden, document.getElementById('ix-clold').parentNode.hidden]")
        pg.fill('#ix-clq', ''); pg.evaluate("document.getElementById('ix-clq').dispatchEvent(new Event('input'))")
        old.append(pg.evaluate("document.querySelector('#ix-cll details.ix-cg[data-k=\"1.70\"]').hidden"))
        pg.click('#ix-clold'); old.append(pg.evaluate("[...document.querySelectorAll('#ix-cll details.ix-cg')].every(x => !x.hidden)"))
        check('L27c a search reaches the older series too; clearing it hides them again, and Show Older Series shows them all', old == [True, True, True, True], old)
        pg.goto(s.base + '/web/settings/#changelog/1.70.0'); wait_js(pg, "!!document.querySelector('#ix-cll details.ix-cl[open]')", 20000)
        dl = pg.evaluate("[...document.querySelectorAll('#ix-cll details.ix-cl[open] .ix-cl-v')].map(x => x.textContent)")
        check('L27d #changelog/1.70.0 opens that version, though its series is an older one', dl == ['1.70.0'], dl)
        pg.goto(s.base + '/web/settings/#updates'); wait_js(pg, "!!document.querySelector('[data-body=zip] [data-xo=zip]')", 20000)
        up = pg.evaluate("""(() => [[...document.querySelectorAll('[data-body=zip] .ix-rc-t > b, [data-body=daily] .ix-rc-t > b')].map(x => x.textContent), document.querySelector('#ix-udz').closest('.ix-rc-x').hidden,
          !!document.querySelector('.ix-tln.me [data-body=gh] #ix-ghc'), !!document.querySelector('[data-body=daily] .ix-tgr #ix-gha'), !!document.querySelector('[data-xo=back]')])()""")
        pg.click('[data-xo=zip]'); up.append(pg.evaluate("[document.querySelector('#ix-udz').offsetParent !== null, document.querySelector('[data-xo=zip]').textContent]"))
        check('L27e (1.88.0) under the timeline: Have a Zip Instead? and Check GitHub Once a Day; Check Now sits on your version; no Go Back while nothing is saved; Choose a Zip opens the drop area in place and says Cancel',
              up == [['Have a Zip Instead?', 'Check GitHub Once a Day'], True, True, True, False, [True, 'Cancel']], up)
        pg.goto(s.base + '/web/settings/#changelog'); wait_js(pg, "!!document.querySelector('#ix-cll details.ix-cg')", 20000)
        pg.click('.ix-fchip[data-t=Fixes]'); wait_js(pg, "document.getElementById('ix-clcount').textContent.length > 0", 5000)
        fx = pg.evaluate("(() => [...document.querySelectorAll('#ix-cll details.ix-cl')].filter(d => !d.hidden).length)()")
        check('L27b the Fixes chip hides the versions that fixed nothing', 0 < fx < pg.evaluate("document.querySelectorAll('#ix-cll details.ix-cl').length"), fx)
        pg.goto(s.base + '/web/settings/#features'); wait_js(pg, "document.querySelectorAll('#ix-pc .ix-fcard').length === 8 && !document.querySelector('#ix-pc .ix-fread').hidden", 20000)
        fs = pg.evaluate("""(() => [document.querySelectorAll('#ix-pane .ix-subt [role=tab]').length, [...document.querySelectorAll('#ix-pc .ix-sect')].map(x => x.textContent),
          [...document.querySelectorAll('#ix-pc .ix-fcard')].map(c => c.querySelector('.ix-fch b').firstChild.textContent.trim() + (c.querySelector('[data-off]') ? ':switch' : c.querySelector('.ix-pill') ? ':always' : '')),
          [...document.querySelectorAll('#ix-pc .ix-fmore')].every(m => m.hidden), [...document.querySelectorAll('#ix-pc .ix-htile')].map(t => t.querySelector('.ix-hth b').textContent),
          [...document.querySelectorAll('#ix-pc .ix-fread [data-note]')].length, new Set([...document.querySelectorAll('#ix-pc .ix-htile .ix-tile-i, #ix-pc .ix-fci')].map(e => getComputedStyle(e).backgroundImage !== 'none' || getComputedStyle(e).backgroundColor)).size >= 1])()""")
        check('L28 (1.87.0) Features is one page with no tabs: a card for each page and Telegram (Home, Links and Info always on, the rest with their switch), all closed; Help and Tips as five tiles; Read more as one line of notes',
              fs[0] == 0 and fs[1] == ['Pages', 'Help and Tips'] and fs[2] == ['Home:always', 'Links:always', 'Info:always', 'Cards:switch', 'Tasks:switch', 'Files:switch', 'Tools:switch', 'Telegram:switch'] and fs[3]
              and fs[4] == ['First-Use Tips', 'Hover Hints', 'Keyboard Shortcuts', 'Install on Your Phone', 'Offline Reading'] and fs[5] >= 1 and fs[6], fs)
        pg.click('#ix-pc .ix-fread [data-note="0"]'); wait_js(pg, "!!document.querySelector('#ix-dlg.open .ix-md')", 5000)
        note = pg.evaluate("[document.querySelector('#ix-dlg.open h2').textContent.length > 3, !/\\*\\*/.test(document.querySelector('#ix-dlg.open .ix-md').textContent)]")
        pg.keyboard.press('Escape'); wait_js(pg, "!document.querySelector('#ix-dlg.open')", 5000)
        check('L28b (1.87.0) a note opens in a window, with no stray ** left from bold around a code word', note == [True, True], note)
        # (1.87.0) Appearance's four tabs: part headings, one box of rows under each, nothing loose between them
        parts = "(() => [[...document.querySelectorAll('#ix-pc .ix-apm > .ix-sect')].map(x => x.firstChild.textContent.trim()), document.querySelectorAll('#ix-pc .ix-apm > .ix-autob').length, document.querySelectorAll('#ix-pc .ix-apm > .ix-ec, #ix-pc .ix-apm > h3').length])()"
        got = {}
        for h, tab in (('look', 'Style'), ('bar', 'Bar and Tabs'), ('controls', 'Controls'), ('glass', 'Glass')):
            pg.goto(s.base + '/web/settings/#' + h); wait_js(pg, "(document.querySelector('#ix-pane .ix-subt [aria-selected=true]') || {}).textContent === '%s' && !!document.querySelector('#ix-pc .ix-apm > .ix-autob')" % tab, 20000); got[h] = pg.evaluate(parts)
        check('L30 (1.87.0) Style, Bar and Tabs, Controls and Glass are parts of one box each (Your Look, Fine-Tune Colors; The Bar; Text, Buttons and Fields, Icons and Shape; Your Glass, Details, More Places)',
              got == {'look': [['Your Look', 'Fine-Tune Colors'], 2, 0], 'bar': [['The Bar'], 1, 0], 'controls': [['Text', 'Buttons and Fields', 'Icons and Shape'], 3, 0], 'glass': [['Your Glass', 'Details', 'More Places'], 3, 0]}, got)
        pg.goto(s.base + '/web/settings/#look'); wait_js(pg, "!!document.getElementById('ix-mpopen')", 20000)
        mpdesc = "document.querySelector('.ix-mpbox .ix-rc-t').textContent"
        th = [pg.evaluate("document.querySelectorAll('#ix-pc .ix-picks .ix-preset').length"), pg.evaluate("document.querySelector('.ix-mpform').closest('.ix-rc-x') ? !!document.querySelector('.ix-mpform').hidden || document.querySelector('.ix-mpform').offsetParent === null : true"), 'saved' not in pg.evaluate(mpdesc)]
        pg.click('#ix-mpopen'); wait_js(pg, "document.getElementById('ix-mpn').offsetParent !== null", 5000)
        pg.fill('#ix-mpn', 'Test Look'); pg.click('#ix-mps')
        th.append(until(lambda: pg.evaluate(mpdesc).find('1 saved') >= 0 and pg.evaluate("document.querySelectorAll('.ix-mpbox .ix-dev').length === 1"), 8000))
        pg.click('.ix-mpbox [data-mpd="0"]')
        th.append(until(lambda: pg.evaluate(mpdesc).find('saved') < 0 and pg.evaluate("!document.querySelector('.ix-mpbox .ix-dev')"), 8000))
        check('L30b (1.87.0) Style shows eight presets to pick from; My Presets keeps its form closed until Save This Look, saves a look as a row and deletes it again',
              th == [8, True, True, True, True], th)
        pg.goto(s.base + '/web/settings/#health'); wait_js(pg, "!!document.querySelector('#ix-hsafe')", 20000)
        he = pg.evaluate("[document.querySelectorAll('#ix-pc .ix-hfact').length >= 9, [...document.querySelectorAll('#ix-pc .ix-hfact')].filter(r => !r.querySelector('.ix-rc-i svg') || !r.querySelector('[data-hx]') || !r.closest('.ix-secb')).length, document.querySelectorAll('#ix-pc details, #ix-pc .ix-hc').length]")
        check('L30c (1.89.1) Health is boxes of the one row, each with its icon and an arrow that opens it; no tiles and no lists that repeat them', he == [True, 0, 0], he)
        # (1.86.8) one spacing for every row: Security's rows (ix-rc), Appearance's (ix-ec) and the page windows' (ix-srow) all follow Density from --ix-row-py
        pg.goto(s.base + '/web/settings/#security'); wait_js(pg, "!!document.querySelector('#ix-pc .ix-autob .ix-rc')", 20000)
        RP = "(() => { const g = e => parseFloat(getComputedStyle(document.querySelector(e)).paddingTop); return g('#ix-pc .ix-autob .ix-rc'); })()"
        den = []
        for d in ('0', '1', '2'):
            pg.evaluate("document.documentElement.setAttribute('data-ix-den', %r)" % d); den.append(pg.evaluate(RP))
        pg.goto(s.base + '/web/settings/#notifications'); wait_js(pg, "!!document.querySelector('.ix-nttg')", 20000)
        for d in ('0', '1', '2'):
            pg.evaluate("document.documentElement.setAttribute('data-ix-den', %r)" % d); den.append(pg.evaluate("parseFloat(getComputedStyle(document.querySelector('.ix-nttg')).paddingTop)"))
        pg.evaluate("document.documentElement.removeAttribute('data-ix-den')")
        check('L30e Density changes every row in a box the same way, Security\'s rows too (before 1.86.8 they kept their own space)', den == [16, 8, 23, 16, 8, 23], den)
        pg.goto(s.base + '/web/settings/#files'); wait_js(pg, "!!document.querySelector('#ix-hr-files .ix-fls .ix-chgs')", 25000)
        ck = pg.evaluate("[document.querySelector('#ix-hr-files .ix-hval').textContent, document.querySelector('#ix-hr-files .ix-rc-x').hidden, document.querySelector('#ix-hr-server .ix-rc-t b').textContent, !!document.querySelector('#ix-pc h3')]")
        check('L30d Your Server: the checks in one line, and Files on Your Server says All in Place and is open when its address was used', ck[0] == 'All in Place' and ck[1] is False and ck[2].endswith('Checks Passed') and ck[3] is False, ck)
        ex = os.path.join(s.dir, 'web', 'zz-left-behind.txt'); open(ex, 'w').write('x')   # (1.86.13) one extra file, so the list shows
        try:
            pg.reload(); wait_js(pg, "!!document.querySelector('#ix-pc .ix-autob #ix-fdel')", 25000)   # still on #files: a goto to the same address would not load the page again
            fr = pg.evaluate("""(() => { const r = document.getElementById('ix-fdel').closest('.ix-rc');
                return [r.querySelector('.ix-rc-t b').textContent, !!r.querySelector('.ix-rc-i svg'), !!r.querySelector('.ix-rc-a #ix-fall'), [...r.querySelectorAll('.ix-rc-x .ix-fr code')].map(c => c.textContent),
                        !!r.closest('.ix-autob.ix-secb'), document.querySelectorAll('#ix-pc section.ix-card, #ix-pc .ix-card').length]; })()""")
            check('L30p Health lists extra files under To Fix in the same row as every Settings tab (icon, Select All on the right, the list under it)',
                  fr == ['Extra Files', True, True, ['web/zz-left-behind.txt'], True, 0], fr)
        finally:
            os.remove(ex)
        pg.goto(s.base + '/web/settings/#ft-files'); wait_js(pg, "!!document.querySelector('#ix-fm-files:not([hidden]) .ix-fhl-c')", 20000)
        l29 = pg.evaluate("[document.querySelectorAll('#ix-fm-files .ix-fhl-c').length, document.querySelectorAll('#ix-pc .ix-fmore:not([hidden])').length, document.querySelector('[data-ftm=files]').getAttribute('aria-expanded'), document.querySelector('#ix-ft-files').getBoundingClientRect().top < innerHeight, document.querySelector('#ix-ft-files a.ix-btn').getAttribute('href').endsWith('web/files/')]")
        pg.click('[data-ftm=links]'); wait_js(pg, "!document.getElementById('ix-fm-links').hidden", 5000)
        l29.append(pg.evaluate("[document.getElementById('ix-fm-files').hidden, document.querySelectorAll('#ix-pc .ix-fmore:not([hidden])').length]"))
        pg.focus('#ix-fm-links [data-rel]'); pg.keyboard.press('Escape')
        l29.append(pg.evaluate("[document.getElementById('ix-fm-links').hidden, document.activeElement.dataset.ftm]"))
        check('L29 (1.87.0) #ft-files opens Features with the Files card open (its highlights and Open); What It Does on another card closes the first; Escape closes it and goes back to its button',
              l29[0] >= 5 and l29[1:5] == [1, 'true', True, True] and l29[5] == [True, 1] and l29[6] == [True, 'links'], l29)

        # ---- 1.77.0: Cloud Backup (the card in Backup & Restore) ----
        pg.goto(s.base + '/web/settings/#backup'); wait_js(pg, "!!document.getElementById('ix-cloud')", 20000)
        fold = pg.evaluate("[document.querySelector('#ix-cloud .ix-rc-x').offsetParent === null, document.getElementById('ix-clexp').textContent, document.querySelector('#ix-cloud .ix-bkw p').textContent.length > 10]")
        check('L30i Cloud Backup starts folded: the card shows one line and a Set Up button (1.84.14), and the fields are out of sight', fold == [True, 'Set Up', True], fold)
        pg.click('#ix-clexp')
        opened = pg.evaluate("[document.querySelector('#ix-cloud .ix-rc-x').offsetParent !== null, document.getElementById('ix-clexp').textContent, document.getElementById('ix-clexp').getAttribute('aria-expanded'), document.getElementById('ix-clform').hidden]")
        check('L30j Set Up opens it (the button says Close) and, with nothing saved yet, the form is shown', opened == [True, 'Close', 'true', False], opened)
        cb = pg.evaluate("(() => [...['ix-clurl', 'ix-cluser', 'ix-clpass', 'ix-cldir', 'ix-clevery', 'ix-clkeep', 'ix-clon', 'ix-clsave', 'ix-cltest', 'ix-clnow'].map(i => !!document.getElementById(i)), document.getElementById('ix-clpass').type, document.getElementById('ix-clpass').value])()")
        check('L30 Cloud Backup: the card has its fields, a password box that is empty, and the three buttons', cb == [True] * 10 + ['password', ''], cb)
        pg.fill('#ix-clurl', 'http://8.8.8.8/dav'); pg.fill('#ix-cluser', 'me'); pg.fill('#ix-clpass', 'x'); pg.click('#ix-cltest')
        wait_js(pg, "/https/.test(document.getElementById('ix-clmsg').textContent)", 15000)
        check('L30b an address on the internet without https is refused in plain words, before anything is sent', 'https://' in pg.inner_text('#ix-clmsg'), pg.inner_text('#ix-clmsg'))

        # ---- 1.79.5: Cloud Backup to an S3 bucket, and Restore From Cloud ----
        pg.reload(); wait_js(pg, "!!document.getElementById('ix-cloud')", 20000); pg.click('#ix-clexp')
        pg.select_option('#ix-cltype', 's3')
        vis = pg.evaluate("(() => { const g = k => document.querySelector('.ix-cltp[data-for=' + k + ']'); return [g('s3').hidden, g('webdav').hidden, ['ix-cls3url', 'ix-clregion', 'ix-clbucket', 'ix-clak', 'ix-clsk'].every(i => !!document.getElementById(i)), document.getElementById('ix-clsk').type, !!document.getElementById('ix-clrestore')]; })()")
        check('L30c Cloud Backup: choosing S3 shows its fields (address, region, bucket, access key, secret key, hidden) and hides the WebDAV ones; Restore From Cloud is there', vis == [False, True, True, 'password', True], vis)
        pg.fill('#ix-cls3url', 'https://8.8.8.8/minio'); pg.fill('#ix-clbucket', 'my-backups'); pg.fill('#ix-clak', 'AKID'); pg.fill('#ix-clsk', 'SECRETKEY1'); pg.click('#ix-cltest')
        wait_js(pg, "/only the server/.test(document.getElementById('ix-clmsg').textContent)", 15000)
        check('L30d an S3 address with a folder in it is refused in plain words (the bucket has its own field)', 'only the server' in pg.inner_text('#ix-clmsg'), pg.inner_text('#ix-clmsg'))
        pg.fill('#ix-cls3url', 'https://8.8.8.8'); pg.fill('#ix-clbucket', 'Bad Bucket'); pg.click('#ix-cltest')
        wait_js(pg, "/bucket name/.test(document.getElementById('ix-clmsg').textContent)", 15000)
        check('L30e a bucket name that cannot be one is refused in plain words', 'bucket name' in pg.inner_text('#ix-clmsg'), pg.inner_text('#ix-clmsg'))
        pg.fill('#ix-clbucket', 'my-backups'); pg.fill('#ix-clregion', 'eu-central-1'); pg.click('#ix-clsave')
        wait_js(pg, "document.getElementById('ix-clsk') && document.getElementById('ix-clsk').placeholder === 'Saved'", 15000)
        sv = pg.evaluate("[document.getElementById('ix-cltype').value, document.getElementById('ix-clbucket').value, document.getElementById('ix-clregion').value, document.getElementById('ix-clak').value, document.getElementById('ix-clsk').value, document.body.innerHTML.indexOf('SECRETKEY1') < 0]")
        check('L30f saving S3 keeps the kind, bucket, region and access key, shows only "Saved" for the secret key and never puts it in the page', sv == ['s3', 'my-backups', 'eu-central-1', 'AKID', '', True], sv)
        short = pg.evaluate("[!!document.querySelector('#ix-cloud .ix-clsum'), document.getElementById('ix-clform').hidden, document.getElementById('ix-clexp').textContent, document.querySelector('#ix-cloud .ix-bkw p').textContent, document.querySelector('#ix-cloud .ix-clsum').textContent.indexOf('my-backups') >= 0, !document.querySelector('#ix-cloud .ix-clsum').textContent.includes('SECRETKEY1')]")
        check('L30k once saved, the card stays open as left, shows a short list (kind, address, bucket, folder, copy, schedule) and the form is closed behind Edit', short[:3] == [True, True, 'Close'] and 'S3 bucket my-backups' in short[3] and short[4] and short[5], short)
        pg.click('#ix-cledit')
        check('L30l Edit opens the form again (the button says Close)', pg.evaluate("[document.getElementById('ix-clform').hidden, document.getElementById('ix-cledit').textContent]") == [False, 'Close'])
        pg.click('#ix-clrestore'); wait_js(pg, "document.getElementById('ix-clmsg').textContent.length > 8 && !/Looking/.test(document.getElementById('ix-clmsg').textContent)", 20000)
        rm = pg.inner_text('#ix-clmsg')
        check('L30g Restore From Cloud with nothing reachable says what is wrong in plain words and lists nothing', len(rm) > 8 and pg.evaluate("document.querySelectorAll('#ix-cllist [data-cn]').length") == 0, rm)
        pg.select_option('#ix-cltype', 'webdav'); pg.fill('#ix-clurl', 'https://8.8.8.8/dav'); pg.fill('#ix-cluser', 'me'); pg.click('#ix-clsave')
        wait_js(pg, "document.getElementById('ix-clsk') && document.getElementById('ix-clsk').placeholder === '' && document.getElementById('ix-cltype').value === 'webdav' && document.getElementById('ix-clurl').value === 'https://8.8.8.8/dav'", 15000)   # the saved S3 secret said Saved until this save redrew the card
        sw = pg.evaluate("[document.getElementById('ix-clpass').placeholder, document.getElementById('ix-clsk').placeholder]")
        check('L30h changing the kind of cloud without a new password drops the saved secret (a key for one kind of server is never sent to the other)', sw == ['', ''], sw)
        pg.fill('#ix-clpass', 'pw-for-the-test'); pg.click('#ix-clsave'); wait_js(pg, "!!document.querySelector('#ix-cloud .ix-clsum') && !!document.getElementById('ix-clclear')", 15000)
        s.php("require_once HUB_CORE . '/lib/cloud.php'; $c = cl_load(); $c['last'] = time() - 60; $c['lastName'] = 'site-backup-2026-12-26.enc.json'; $c['lastSize'] = 1000; $c['tested'] = 'ok'; $c['testNote'] = 'It opens, and every part in it can be read.'; cl_save($c);")
        pg.reload(wait_until='domcontentloaded'); wait_js(pg, "!!document.getElementById('ix-clexp')", 20000); pg.click('#ix-clexp'); wait_js(pg, "!!document.getElementById('ix-cltested') && document.getElementById('ix-cltested').offsetParent !== null", 8000)
        tst = pg.evaluate("[document.getElementById('ix-cltested').innerText.replace(/\\s+/g, ' '), document.getElementById('ix-clcheck').checked]")
        check('L30p (1.89.19) the Cloud card says whether the last copy was tested, and Test Each New Copy is on from the start', 'This Copy Works' in tst[0] and 'every part' in tst[0] and tst[1] is True, tst)
        check('L30m a set-up card has a Disconnect button that must be held', pg.evaluate("(() => { const b = document.getElementById('ix-clclear'); return !!b && b.hasAttribute('data-hold') && b.offsetParent !== null; })()"))
        def press_hold(ms):   # a held press is a duration on purpose: mouse down, keep it for ms inside the page, mouse up
            pg.locator('#ix-clclear').scroll_into_view_if_needed(); bb = pg.locator('#ix-clclear').bounding_box()
            pg.mouse.move(bb['x'] + bb['width'] / 2, bb['y'] + bb['height'] / 2); pg.mouse.down(); pg.evaluate('(ms) => new Promise(r => setTimeout(r, ms))', ms); pg.mouse.up()
        toasts_gone(pg); press_hold(300); pg.evaluate('() => new Promise(r => setTimeout(r, 700))')
        check('L30n pressing it for a moment does nothing: the connection is still there', pg.evaluate("!!document.querySelector('#ix-cloud .ix-clsum')"))
        toasts_gone(pg); press_hold(1400)   # the 'Hold the button' message of the short press sits over the button until it fades
        wait_js(pg, "!document.querySelector('#ix-cloud .ix-clsum') && !document.getElementById('ix-clform').hidden", 15000)
        gone = pg.evaluate("[document.getElementById('ix-clbucket').value, document.getElementById('ix-clak').value, document.getElementById('ix-clsk').placeholder, !!document.getElementById('ix-clclear')]")
        check('L30o holding it disconnects: the summary is gone, the form is open and empty (no saved secret), and the button is gone', gone == ['', '', '', False], gone)

        # ---- Files: the grid ----
        pg.goto(s.base + '/web/files/'); wait_js(pg, "window.__files && __files.state().started", 20000)
        pg.set_input_files('#pick', [{'name': 'red.png', 'mimeType': 'image/png', 'buffer': png((220, 40, 40))}])
        why = browser_unlock(pg, PP, keep=True); check('L21 the first upload opens Files with the passphrase', not why, why)
        until(lambda: 'red.png' in pg.inner_text('#list'), 20000)
        pg.set_input_files('#pick', [{'name': 'blue.png', 'mimeType': 'image/png', 'buffer': png((40, 80, 220))}, {'name': 'notes.txt', 'mimeType': 'text/plain', 'buffer': b'hello'}])
        until(lambda: 'notes.txt' in pg.inner_text('#list'), 20000)
        pg.click('#vsw [data-v=grid]')
        ok = until(lambda: pg.evaluate("document.querySelectorAll('#list .row .ico img.th').length") == 2, 20000)
        check('L22 Grid: both pictures show as small previews; the text file keeps its icon', ok and pg.evaluate("!document.querySelector('#list .row .nm[title=\"notes.txt\"] img')"),
              pg.evaluate("document.querySelectorAll('#list .row .ico img.th').length"))
        pg.click('#list .row .nm[title="red.png"]')
        hs = pg.evaluate("[...document.querySelectorAll('#list .row')].map(r => [r.classList.contains('sel'), Math.round(r.getBoundingClientRect().height)])")
        check('L23 Grid: a picked tile keeps the same size as the others (a style meant for the Sort list squashed it)', len({h for _, h in hs}) == 1 and any(s_ for s_, _ in hs), hs)
        check('L24 the details panel shows the picture too', until(lambda: pg.evaluate("!!document.querySelector('#det .pv img.th')"), 10000))

        # ---- 1.61.9: every page window in the shared frame, one button shape, Undo ----
        frames = {}
        for page, ids in (('links', ['linkDlg', 'nameDlg', 'colorDlg', 'textDlg', 'iconDlg', 'keyDlg', 'verDlg']), ('info', ['bkdlg', 'uldlg', 'kdlg', 'bxdlg', 'idlg']),
                          ('cards', ['dlg', 'hdlg', 'idlg', 'odlg', 'bdlg']), ('tasks', ['dlg', 'ydlg'])):
            pg.goto(s.base + '/web/%s/' % page); wait_js(pg, "!!(window.HUB && HUB.isAdmin())", 20000); pg.wait_for_timeout(300)
            frames[page] = pg.evaluate("""ids => ids.filter(id => { const d = document.getElementById(id); if (!d) return true;
                const sf = d.querySelector('.ix-sf, .df'); return !(d.classList.contains('ix-sdlg') && d.querySelector('.ix-sh .ix-sx, .dh [data-close]') && sf); })""", ids)
        check('L28 every window on Links, Info, Cards and Tasks has the shared frame (title and X, buttons at the bottom)', not any(frames.values()), frames)
        pg.goto(s.base + '/web/links/'); wait_js(pg, "!!(window.HUB && HUB.isAdmin()) && document.querySelectorAll('.cat').length > 0", 20000)
        pg.evaluate("document.getElementById('linkDlg').showModal()"); pg.wait_for_timeout(200)
        lk = pg.evaluate("""(() => { const d = document.getElementById('linkDlg'), b = [...d.querySelectorAll('.ix-sf button')].filter(x => x.offsetParent).sort((x, y) => x.getBoundingClientRect().left - y.getBoundingClientRect().left);   // as they show, left to right
            return [document.activeElement && document.activeElement.tagName !== 'BUTTON', b.map(x => x.textContent.trim()), getComputedStyle(b[0]).borderRadius]; })()""")
        check('L29 Add Link opens with a field ready to type in (not the X); Cancel then Save Link; round 12 px buttons', lk[0] and lk[1][-1] == 'Save Link' and lk[1][0] == 'Cancel' and lk[2] == '12px', lk)
        pg.keyboard.press('Escape')
        pg.evaluate("document.querySelector('#tabs .pen').click()"); pg.wait_for_selector('#hubTabDlg[open]')
        sw_h = pg.evaluate("Math.round(document.querySelector('#hubTabDlg .hubt-ctl').getBoundingClientRect().height)")
        check('L30 Edit Tab: the colour, its code and Use Default stay on one line', sw_h < 60, sw_h)
        pg.keyboard.press('Escape')
        shapes = {}
        for page in ('links', 'cards', 'tasks', 'files'):
            pg.goto(s.base + '/web/%s/' % page); wait_js(pg, "!!(window.HUB && HUB.isAdmin())", 20000); pg.wait_for_timeout(500)
            shapes[page] = pg.evaluate("[...new Set([...document.querySelectorAll('.btn')].filter(b => b.offsetParent).map(b => getComputedStyle(b).borderRadius))]")
        check('L31 one button shape on Links, Cards, Tasks and Files (12 px corners)', all(v == ['12px'] for v in shapes.values() if v), shapes)

        pg.on('dialog', lambda d: d.accept())
        pg.goto(s.base + '/web/links/'); wait_js(pg, "!!(window.HUB && HUB.isAdmin()) && document.querySelectorAll('.cat a').length > 0", 20000)
        pg.keyboard.press('e'); wait_js(pg, "!!document.querySelector('[aria-label=\"Delete Link\"]')", 10000)   # (1.64.11) the edit buttons exist only while editing, as for a person
        titles = lambda: pg.evaluate("[...document.querySelectorAll('.cat a')].map(a => a.textContent.trim()).filter(Boolean)")
        before = titles()
        pg.hover('.cat .row >> nth=0'); pg.click('[aria-label="Delete Link"] >> nth=0')
        got = until(lambda: pg.evaluate("(() => { const t = document.getElementById('ix-toast'); return !!(t && t.classList.contains('on') && t.querySelector('.ix-tact')); })()"), 5000)
        gone = len(titles()) == len(before) - 1
        pg.wait_for_timeout(800); pg.click('#ix-toast .ix-tact')
        until(lambda: len(titles()) == len(before), 5000); pg.wait_for_timeout(1500)
        pg.reload(); wait_js(pg, "document.querySelectorAll('.cat a').length > 0", 20000)
        check('L32 Links: a deleted link offers Undo, and Undo puts it back and saves it (still there after a reload)', got and gone and titles() == before, (got, gone, before, titles()))

        pg.goto(s.base + '/web/cards/'); pg.wait_for_selector('#list .row.item', timeout=15000)
        rows = lambda: pg.evaluate("document.querySelectorAll('#list .row.item').length")
        n0 = rows(); pg.click('#list .row.item[data-id] .cn small'); until(lambda: pg.evaluate("document.getElementById('dlg').open"), 5000)
        pg.click('#del'); until(lambda: rows() == n0 - 1, 5000)
        got = until(lambda: pg.evaluate("!!document.querySelector('#ix-toast.on .ix-tact')"), 5000)
        pg.wait_for_timeout(800); pg.click('#ix-toast .ix-tact'); until(lambda: rows() == n0, 5000); pg.wait_for_timeout(1500)
        pg.reload(); pg.wait_for_selector('#list .row.item', timeout=15000)
        check('L33 Cards: a deleted card offers Undo, and Undo brings it back for good', got and rows() == n0, (got, n0, rows()))

        # 1.62.0: Info offers Undo after deleting a box or a tab, and Undo brings the text back for good
        pg.goto(s.base + '/web/info/'); wait_js(pg, "!!(window.HUB && HUB.isAdmin()) && document.querySelectorAll('.box').length > 0", 20000); pg.wait_for_timeout(800)
        names = lambda: pg.evaluate("[...document.querySelectorAll('.box .nh h2')].map(h => h.textContent.trim())")
        n0 = names(); victim = n0[1]
        text0 = pg.evaluate("(n => [...document.querySelectorAll('.box')].find(b => b.querySelector('.nh h2').textContent.trim() === n).querySelector('.info').innerText)", victim)
        pg.evaluate("(n => [...document.querySelectorAll('.box')].find(b => b.querySelector('.nh h2').textContent.trim() === n).querySelector('[data-r=cfg]').click())", victim)
        pg.wait_for_selector('#bxdlg[open]'); pg.click('#bxdel')
        until(lambda: victim not in names(), 5000)
        got = until(lambda: pg.evaluate("!!document.querySelector('#ix-toast.on .ix-tact')"), 5000)
        said = pg.evaluate("[...document.querySelectorAll('#ix-toast .ix-nc')].filter(c => /deleted/i.test(c.textContent)).length")   # (1.89.19) one message, not two
        pg.wait_for_timeout(800); pg.click('#ix-toast .ix-tact'); until(lambda: names() == n0, 5000); pg.wait_for_timeout(1500)
        pg.reload(); wait_js(pg, "document.querySelectorAll('.box').length > 0", 20000); pg.wait_for_timeout(800)
        text1 = pg.evaluate("(n => { const b = [...document.querySelectorAll('.box')].find(b => b.querySelector('.nh h2').textContent.trim() === n); return b ? b.querySelector('.info').innerText : null; })", victim)
        check('L34 Info: a deleted box offers Undo in one message, and Undo puts it back in its place with its text, saved (still there after a reload)', got and said == 1 and names() == n0 and text1 == text0 and len(text0) > 3, (got, said, n0, names(), text0, text1))

        tabs = lambda: pg.evaluate("[...document.querySelectorAll('.tabi .tab')].filter(t => !t.classList.contains('add')).map(t => t.textContent.trim())")
        t0 = tabs(); vt = t0[-1]
        show = lambda: (pg.evaluate("(n => [...document.querySelectorAll('.tabi')].find(x => x.textContent.includes(n)).querySelector('.tab').click())", vt), pg.wait_for_timeout(600), pg.evaluate("document.querySelector('.boxes').innerText"))[-1]
        ttext0 = show()
        pg.evaluate("(n => [...document.querySelectorAll('.tabi')].find(x => x.textContent.includes(n)).querySelector('.pen').click())", vt)
        pg.wait_for_selector('#hubTabDlg[open]'); hold(pg, '#htDel')
        until(lambda: vt not in tabs(), 5000)
        got = until(lambda: pg.evaluate("!!document.querySelector('#ix-toast.on .ix-tact')"), 5000)
        pg.wait_for_timeout(800); pg.click('#ix-toast .ix-tact'); until(lambda: tabs() == t0, 5000); pg.wait_for_timeout(1500)
        pg.reload(); wait_js(pg, "document.querySelectorAll('.tabi').length > 0", 20000); pg.wait_for_timeout(800)
        ttext1 = show()
        check('L35 Info: a deleted tab offers Undo, and Undo brings it back in its place with all its boxes and their text (still there after a reload)', got and tabs() == t0 and ttext1 == ttext0 and len(ttext0) > 20, (got, t0, tabs(), ttext0[:80], ttext1[:80]))

        # 1.62.2: every switch on the Settings page keeps its size (52 x 26 since 1.65.0); the older .ix-tg switches had shrunk to a ring and a ball since 1.61.6
        sw, bad = 0, []
        for sec in ('general', 'look', 'themes', 'colors', 'glass', 'security', 'notifications', 'backup', 'health', 'updates'):
            pg.goto(s.base + '/web/settings/#' + sec); wait_js(pg, "!!document.querySelector('#ix-pc') && document.querySelector('#ix-pc').children.length > 0", 20000); pg.wait_for_timeout(500)
            r = pg.evaluate("[...document.querySelectorAll('#ix-page .ix-tg input[type=checkbox], #ix-page input.ix-sw')].filter(e => e.offsetParent).map(e => [e.id || e.dataset.k || e.dataset.t || e.dataset.grp || '?', e.offsetWidth, e.offsetHeight])")
            sw += len(r); bad += [(sec, x) for x in r if x[1] != 52 or x[2] != 26]
        pg.goto(s.base + '/web/settings/#themes'); wait_js(pg, "!!document.querySelector('#ix-dlg.open #ix-pacc')", 20000)
        pacc = pg.evaluate("(() => { const e = document.getElementById('ix-pacc'); return [e.offsetWidth, e.offsetHeight]; })()")   # (1.87.0) in the Browse window, which grows in as it opens
        check('L38 every switch in Settings is 52 x 26, also the older ones (Use the Preset\'s Accent Color, Show the Bar on the Home Page, the Telegram and Backup switches)', sw >= 6 and not bad and pacc == [52, 26], (sw, bad[:6], pacc))

        # ---- 1.64.0: one look for every window, calmer tone, Visit Counts in Look ----
        pg.goto(s.base + '/web/links/'); wait_js(pg, "!!(window.HUB && HUB.isAdmin()) && document.querySelectorAll('.cat').length > 0", 20000)
        pg.evaluate("document.getElementById('settingsBtn').click()"); pg.wait_for_selector('#setDlg[open]')
        vis = pg.evaluate("""(() => { const d = document.getElementById('setDlg'), row = document.getElementById('sVisits').closest('.ix-srow,.ix-rcw'), grp = row.closest('.ix-grp');
            const head = grp && grp.previousElementSibling; return [!!grp, head ? head.textContent.trim() : '', [...d.querySelectorAll('.ix-sb>h3,.ix-sb>h4')].map(h => h.textContent.trim())]; })()""")
        check('L40 Links Settings: Show Visit Counts sits in the Look card, and there is no Visits section any more', vis[0] and vis[1].lower() == 'look' and 'Visits' not in vis[2], vis)
        pg.keyboard.press('Escape')

        pg.evaluate("document.getElementById('iconsBtn').click()"); pg.wait_for_selector('#iconDlg[open]'); pg.wait_for_timeout(300)
        fi = pg.evaluate("""(() => { const d = document.getElementById('iconDlg'), rows = [...d.querySelectorAll('input[name=iconMode]')].map(r => r.closest('.ix-srow,.ix-rcw')), g = rows[0] && rows[0].closest('.ix-grp');
            const r0 = rows[0].getBoundingClientRect(), rad = d.querySelector('input[name=iconMode]').getBoundingClientRect(), lab = rows[0].querySelector('span:not(.ix-rt)').getBoundingClientRect();
            return [rows.length, !!g && rows.every(r => r.closest('.ix-grp') === g), rows.every(r => !!r.querySelector('.ix-rt')), rad.left > lab.right - 2 && Math.abs((rad.top + rad.bottom) / 2 - (r0.top + r0.bottom) / 2) < 30, !!document.activeElement.closest('.ix-sx')]; })()""")
        check('L41 Fetch Icons: the two choices are rows in one card, each with its tile and the radio at the right; the close X does not hold the focus', fi == [2, True, True, True, False], fi)
        pg.click('input[name=iconMode][value=all]'); ok = pg.evaluate("document.querySelector('input[name=iconMode][value=all]').checked && !document.querySelector('input[name=iconMode][value=missing]').checked")
        check('L42 ...and picking the second choice works', ok)
        pg.keyboard.press('Escape'); until(lambda: not pg.evaluate("document.getElementById('iconDlg').open"), 4000)

        pg.evaluate("document.getElementById('colorsBtn').click()"); pg.wait_for_selector('#colorDlg[open]'); pg.wait_for_timeout(300)
        co = pg.evaluate("""(() => { const d = document.getElementById('colorDlg'), rows = [...d.querySelectorAll('.cpanel:not([hidden]) .ix-rcw')];
            const hex = rows.map(r => r.querySelector('input[type=text]')).filter(Boolean), bodyTop = d.querySelector('.ix-sb').getBoundingClientRect().top, seg = d.querySelector('.cmodes').getBoundingClientRect().top;
            const heads = [...d.querySelectorAll('.cpanel:not([hidden])>h4')].map(h => getComputedStyle(h).textTransform);
            return [rows.length, rows.every(r => r.closest('.ix-grp')), hex.every(i => i.scrollWidth <= i.clientWidth + 1), seg >= bodyTop, heads, rows.some(r => r.querySelector('.ix-rt'))]; })()""")
        check('L43 Colors: the Dark and Light choice is not cut off, section headings and cards like Settings, and every colour code (#ffd45c) fits its box', co[0] == 5 and co[1] and co[2] and co[3] and co[4] == ['uppercase', 'uppercase'] and not co[5], co)
        pg.keyboard.press('Escape'); until(lambda: not pg.evaluate("document.getElementById('colorDlg').open"), 4000)

        pg.evaluate("document.getElementById('textBtn').click()"); pg.wait_for_selector('#textDlg[open]'); pg.wait_for_timeout(300)
        ts = pg.evaluate("""(() => { const d = document.getElementById('textDlg'), rows = [...d.querySelectorAll('#xSizes .ix-rcw')], r = d.querySelector('#xSizes input[type=range]');
            r.value = String(+r.value + 2); r.dispatchEvent(new Event('input', { bubbles: true })); return [rows.length, rows.every(x => !!x.querySelector('.ix-rt')), !!d.querySelector('#xSizes').closest('.ix-sb'), d.querySelector('#xSizes output').textContent]; })()""")
        check('L44 Text Sizes: three slider rows with tiles in one card, and moving a slider shows its size', ts[0] == 3 and ts[1] and ts[2] and ts[3].endswith('px'), ts)
        pg.keyboard.press('Escape'); until(lambda: not pg.evaluate("document.getElementById('textDlg').open"), 4000)

        # the window cards follow Boxes and Cards (the colour a preset or Settings > Appearance > Colors sets), and the tiles are calmer
        def card_bg(): return pg.evaluate("(() => { const g = document.querySelector('#setDlg .ix-grp'); return [getComputedStyle(g).backgroundColor, getComputedStyle(document.querySelector('#setDlg .ix-rt')).backgroundImage]; })()")
        pg.goto(s.base + '/web/links/'); wait_js(pg, "!!(window.HUB && HUB.isAdmin())", 20000)
        pg.evaluate("document.getElementById('settingsBtn').click()"); pg.wait_for_selector('#setDlg[open]'); base_bg, tile_f = card_bg(); pg.keyboard.press('Escape')
        r = pg.evaluate("""(() => { const st = JSON.parse(JSON.stringify(HUB.state())), send = {}; for (const k of ['siteName','nav','theme','accent','accentPg','look','homeBar','font','fontCustom','tools','backupEvery','pages','tz']) send[k] = st[k];
            send.colors = { dark: { box: '#2d333b' }, light: { box: '#2d333b' } }; return HUB.api('settings', { settings: send }).then(j => !!j.ok); })()""")
        pg.goto(s.base + '/web/links/'); wait_js(pg, "!!(window.HUB && HUB.isAdmin())", 20000)
        pg.evaluate("document.getElementById('settingsBtn').click()"); pg.wait_for_selector('#setDlg[open]'); new_bg, _ = card_bg(); pg.keyboard.press('Escape')
        check('L45 the window cards take the Boxes and Cards colour: setting it to #2d333b changes the card colour', bool(r) and new_bg != base_bg, (r, base_bg, new_bg))
        check('L46 the icon tiles are solid colour tiles (1.66.1, replaces the calmer tiles of 1.64.0)', 'gradient' in tile_f, tile_f)
        pg.evaluate("""(() => { const st = JSON.parse(JSON.stringify(HUB.state())), send = {}; for (const k of ['siteName','nav','theme','accent','accentPg','look','homeBar','font','fontCustom','tools','backupEvery','pages','tz']) send[k] = st[k]; send.colors = {}; return HUB.api('settings', { settings: send }); })()""")

        # a window never opens with the close X selected, and a list nobody has filled yet is not drawn as an empty bar
        pg.goto(s.base + '/web/cards/'); pg.wait_for_selector('#list .row.item', timeout=15000)
        pg.evaluate("document.getElementById('bdlg').showModal()"); pg.wait_for_timeout(400)
        eb = pg.evaluate("[document.activeElement && !!document.activeElement.closest('.ix-sx'), [...document.querySelectorAll('#bdlg .ix-grp')].filter(g => g.offsetParent).every(g => g.getBoundingClientRect().height > 30)]")
        check('L47 Cards, Banks: the close X does not hold the focus, and no empty card is drawn', eb == [False, True], eb)
        pg.keyboard.press('Escape')
        pg.goto(s.base + '/web/tasks/'); wait_js(pg, "!!(window.HUB && HUB.isAdmin())", 20000); pg.wait_for_timeout(500)
        pg.evaluate("document.getElementById('dlg').showModal()"); pg.wait_for_timeout(400)
        tf = pg.evaluate("document.activeElement && !!document.activeElement.closest('.dh')")
        check('L48 Tasks, Add Task: the close X does not hold the focus either', not tf, tf)
        pg.keyboard.press('Escape')

        # ---- phones: nothing wider than the screen ----
        ph = b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=BROWSER != 'firefox', has_touch=True, storage_state=ctx.storage_state())
        q = ph.new_page(); page_errors(q, errs, 'phone: ')
        q.goto(s.base + '/web/files/'); wait_js(q, "window.__files && __files.state().started", 20000)
        q.evaluate("(() => { const b = document.querySelector('#lock button'); if (b) b.click(); })()"); browser_unlock(q, PP, keep=True)
        until(lambda: 'red.png' in q.inner_text('#list'), 15000)
        q.locator('#list .row .nm[title="red.png"]').click(); q.wait_for_selector('#det:not([hidden])')
        fp = q.evaluate("[Math.max(document.documentElement.scrollWidth, innerWidth) - 390, Math.round(document.getElementById('det').getBoundingClientRect().height), getComputedStyle(document.getElementById('det')).overflowY]")
        check('L25 phone, Files: nothing wider than the screen; the details sheet takes at most half the screen and scrolls inside', fp[0] <= 0 and fp[1] <= 844 // 2 + 2 and fp[2] == 'auto', fp)
        wide = []
        for sec in ('overview', 'general', 'look', 'themes', 'colors', 'glass', 'security', 'notifications', 'backup', 'health', 'updates', 'changelog'):
            q.goto(s.base + '/web/settings/#' + sec); wait_js(q, "!!document.querySelector('#ix-pc') && document.querySelector('#ix-pc').children.length > 0", 20000); q.wait_for_timeout(300)
            r = q.evaluate("""(() => { const strips = [...document.querySelectorAll('.ix-subt')], act = document.querySelector('.ix-subt [aria-selected=true]'), st = act && act.parentElement;
                return [Math.max(document.documentElement.scrollWidth, innerWidth) - 390, Math.max(0, ...strips.map(b => Math.round(b.getBoundingClientRect().right))),
                        st ? (act.offsetLeft >= st.scrollLeft - 1 && act.offsetLeft + act.offsetWidth <= st.scrollLeft + st.clientWidth + 1 ? 0 : 1) : 0]; })()""")
            if r[0] > 0 or r[1] > 390 or r[2]:   # name what sticks out, so a failure in Firefox or WebKit (CI only) says where to look
                r.append(q.evaluate("[...document.querySelectorAll('body *')].filter(e => { const b = e.getBoundingClientRect(); return b.width > 0 && b.right > innerWidth + 0.5; }).map(e => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + '.' + String(e.className).trim().split(/\\s+/).slice(0, 2).join('.') + ' ' + Math.round(e.getBoundingClientRect().left) + '-' + Math.round(e.getBoundingClientRect().right)).slice(0, 5)"))
                wide.append((sec, r))
        check('L26 phone, Settings: no section is wider than the screen; the sub-tab strip fits and scrolls, with the open tab in view', not wide, wide)
        wide = []
        for path, ready in (('/', "!!document.getElementById('settingsSheet')"), ('/web/links/', "!!document.querySelector('#grid')"), ('/web/info/', "!!document.querySelector('.boxes')"),
                            ('/web/cards/', "!!document.querySelector('#list')"), ('/web/tasks/', "!!document.querySelector('#list')"), ('/web/tools/', "!!document.querySelector('#app, main, body')")):
            q.goto(s.base + path); wait_js(q, ready, 20000)
            if q.evaluate("!!document.querySelector('#ix-skp')"): browser_unlock(q, PP, keep=True)
            q.wait_for_timeout(1200)
            r = q.evaluate("[Math.max(document.documentElement.scrollWidth, innerWidth) - 390]")   # a wide page zooms a phone out, so innerWidth grows with it: compare with 390
            if r[0] > 0:   # name what sticks out, so a failure in Firefox or WebKit (CI only) says where to look
                r.append(q.evaluate("[...document.querySelectorAll('body *')].filter(e => { const b = e.getBoundingClientRect(); return b.width > 0 && b.right > 390.5; }).map(e => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + '.' + String(e.className).trim().split(/\\s+/).slice(0, 2).join('.') + ' ' + Math.round(e.getBoundingClientRect().left) + '-' + Math.round(e.getBoundingClientRect().right)).slice(0, 5)"))
                wide.append((path, r))
        # the switches on a phone and in the light theme (1.62.5): the same size as on a computer
        small, seen = [], set()
        for theme in ('dark', 'light'):
            tc = b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=BROWSER != 'firefox', has_touch=True, storage_state=ctx.storage_state())   # one context per theme: the order of several init scripts is not defined
            tc.add_init_script("try { localStorage.setItem('hub-theme', '%s'); } catch (e) {}" % theme); tq = tc.new_page()
            for sec in ('look', 'themes', 'notifications'):   # (1.78.0) the bar switches are on Appearance > Look
                tq.goto(s.base + '/web/settings/#' + sec); wait_js(tq, "!!document.querySelector('#ix-pc') && document.querySelector('#ix-pc').children.length > 0", 20000); tq.wait_for_timeout(500)
                got = tq.evaluate("[document.documentElement.dataset.theme || '', ...[...document.querySelectorAll('#ix-page .ix-tg input[type=checkbox], #ix-page input.ix-sw')].filter(e => e.offsetParent).map(e => e.offsetWidth + 'x' + e.offsetHeight)]")
                seen.add(got[0])
                if len(got) < 2 or any(x != '52x26' for x in got[1:]): small.append((theme, sec, got))
            tc.close()
        check('L39 phone, dark and light: every switch in Settings is 52 x 26, in Style and Telegram', not small and {'dark', 'light'} <= seen, (small, seen))
        check('L36 phone, Home, Links, Info, Cards, Tasks and Tools: nothing is wider than the screen', not wide, wide)
        check('L37 no page error', not errs, errs)
        b.close()
finally:
    stop_all()
sys.exit(check.done())
