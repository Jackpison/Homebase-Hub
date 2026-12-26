#!/usr/bin/env python3
"""The touches of 1.65.0 and 1.65.1, each on a real page: the on/off switches (white track, metal knob) everywhere, the theme button in the bar,
the tooltip on icon-only buttons, the button hover, the loader, one press with Undo for deleting, and Hold for the few that need it (also by keyboard),
swipe in Tasks (touch), the count-up numbers in Cards, and the Presets screen with Surprise Me (a new readable mix each time).
1.65.1: the logged-out Settings card, the login window, search results at full width, Keyboard Shortcuts in search and in Settings > General,
the What's New light, Erase Everything, the hover glow and the edit bar. 1.67.0: the bar's colour tiles, line, search border and tray.
    python3 tests/browser/polish_test.py build/site-update-X.Y.Z.zip [--browser chromium|firefox|webkit]   (port 8979)"""
import json, os, re, subprocess, sys, time
from urllib.parse import urlparse
sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'lib'))
from helpers import hold, SEED, Site, Checks, stop_all, browser_login, wait_js, browser_name, launch, until, browser_encrypt_on, page_errors
from playwright.sync_api import sync_playwright

if len(sys.argv) < 2: sys.exit(__doc__)
BROWSER = browser_name(); ZIP = sys.argv[1]; check = Checks()
CONTRAST = """(([a, b]) => { const L = h => { const v = [1, 3, 5].map(i => { const x = parseInt(h.substr(i, 2), 16) / 255; return x <= .03928 ? x / 12.92 : Math.pow((x + .055) / 1.055, 2.4); }); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; };
  const x = L(a), y = L(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); })"""

try:
    s = Site(ZIP, 8979)
    subprocess.run(['php', SEED, s.dir], capture_output=True)
    hdr = {'Content-Type': 'application/json', 'X-Hub-CSRF': s.csrf, 'X-Requested-With': 'bookmarks'}
    data = {'tabs': [{'id': 'main', 'title': 'Bookmarks', 'categories': [{'id': 'c0', 'title': 'Reading', 'col': 0, 'links': [{'title': 'Wikipedia', 'url': 'https://wikipedia.example.com'}, {'title': 'Keep Me', 'url': 'https://keep.example.com'}]}]}]}
    s.req(s.base + '/web/links/api.php?action=save', json.dumps({'data': data}).encode(), 'POST', hdr)
    with sync_playwright() as p:
        b = launch(p, BROWSER); print('browser: %s %s' % (BROWSER, b.version))
        ctx = b.new_context(viewport={'width': 1280, 'height': 860}, color_scheme='dark'); pg = ctx.new_page()
        errs = []; page_errors(pg, errs)
        # ---- (1.65.1) logged out: the Settings card and the login window ----
        pg.goto(s.base + '/web/settings/'); wait_js(pg, "!!document.querySelector('.ix-gcard')", 20000)
        gate = pg.evaluate("(() => { const b = document.getElementById('ix-glg'), t = document.createElement('i'); t.style.background = 'var(--ix-accent)'; document.body.appendChild(t); const acc = getComputedStyle(t).backgroundColor; t.remove(); return [!!document.querySelector('.ix-gcard .ix-llogo'), getComputedStyle(b).backgroundColor === acc, b.offsetHeight >= 44, getComputedStyle(document.querySelector('.ix-gate')).backgroundImage.includes('radial-gradient')]; })()")
        check('P17 logged out, Settings shows a card with the logo and a full-width accent Log In button on a dot grid (not the grey browser button)', gate == [True, True, True, True], gate)
        pg.click('#ix-glg'); pg.wait_for_selector('#ix-pw')
        lw = pg.evaluate("(() => { const d = document.getElementById('ix-dlg'), st = getComputedStyle(d); return [st.backgroundImage.includes('radial-gradient'), (st.backdropFilter || st.webkitBackdropFilter || '').includes('blur'), !!document.getElementById('ix-eye'), document.querySelectorAll('#ix-lg').length]; })()")
        check('P18 the login window: the page blurs behind a faint dot grid, the password can be shown, one Log In button', lw == [True, True, True, 1], lw)
        pg.keyboard.press('Escape')
        why = browser_login(pg, s.base); check('P0 logged in', not why, why)

        # ---- switches and the theme switch ----
        pg.goto(s.base + '/web/links/'); wait_js(pg, "document.querySelectorAll('.cat').length > 0", 20000)
        pg.evaluate("document.getElementById('settingsBtn').click()"); pg.wait_for_selector('#setDlg[open]')
        sw = pg.evaluate("(() => { const c = document.querySelector('#setDlg input.ix-sw'), r = {width: c.offsetWidth, height: c.offsetHeight}, st = getComputedStyle(c), k = getComputedStyle(c, '::after'); return [c.type, Math.round(r.width), Math.round(r.height), k.backgroundColor, k.boxShadow !== 'none']; })()")
        check('P1 the on/off switch is a real checkbox, 52 x 26, a recessed track and a white pill with a shadow (1.77.2)', sw[:3] == ['checkbox', 52, 26] and sw[3] == 'rgb(255, 255, 255)' and sw[4], sw)
        rt = pg.evaluate("(() => { const t = document.querySelector('#setDlg .ix-rt'), st = getComputedStyle(t); return [st.backgroundImage.includes('gradient'), getComputedStyle(t.querySelector('svg')).stroke]; })()")
        check('P38 the rows of a page Settings window have solid colour tiles with a white icon, like the Settings menu (1.66.1)', rt == [True, 'rgb(255, 255, 255)'], rt)
        pg.keyboard.press('Escape')
        t0 = pg.evaluate("document.documentElement.dataset.theme")
        ts = pg.evaluate("(() => { const b = document.querySelector('#ix-bar [data-ix=theme]'); return [b.getAttribute('role'), !!b.querySelector('.ix-tsl'), !!b.querySelector('svg path')]; })()")
        check('P2 the bar\'s theme button is the sun/moon icon button again, not the 1.65.0 day/night switch (1.65.1)', ts == [None, False, True], ts)
        pg.click('#ix-bar [data-ix=theme]')
        wait_js(pg, "document.documentElement.dataset.theme !== %r" % t0, 5000)
        check('P3 clicking it switches the theme', pg.evaluate("document.documentElement.dataset.theme") != t0)
        pg.click('#ix-bar [data-ix=theme]'); wait_js(pg, "document.documentElement.dataset.theme === %r" % t0, 5000)

        # ---- tooltip, button hover, loader ----
        pg.hover('#ix-bar [data-ix=theme]')
        wait_js(pg, "!!document.getElementById('ix-ebtip')", 3000); pg.wait_for_timeout(600)
        tip = pg.evaluate("(() => { const t = document.getElementById('ix-ebtip'), st = getComputedStyle(t); return [t.textContent, st.opacity, st.borderTopWidth !== '0px' || st.borderBottomWidth !== '0px', !document.querySelector('#ix-bar [data-ix=theme]').hasAttribute('title')]; })()")
        check('P4 an icon-only bar button shows the dark-glass tooltip with an accent line (and no second browser tooltip)', tip[0].startswith('Switch to') and float(tip[1]) > .9 and tip[2] and tip[3], tip)
        pg.mouse.move(5, 500)
        sweep = pg.evaluate("(() => { const b = document.createElement('button'); b.className = 'btn primary'; b.textContent = 'Test'; document.body.appendChild(b); const a = getComputedStyle(b, '::before'), o = getComputedStyle(b, '::after'); const r = [a.content, a.transform !== 'none', o.content]; b.remove(); return r; })()")
        check('P5 main buttons carry the left-to-right fill sweep (waiting off to the left until hovered, 1.80.6), and the old diagonal fill is gone', sweep[0] in ('""', "''") and sweep[1] and sweep[2] == 'none', sweep)

        # ---- deleting: one press with Undo (1.89.19), and Hold for the few that can't be taken back easily ----
        pg.keyboard.press('e'); wait_js(pg, "document.body.classList.contains('editing') && !!document.querySelector('.row .ib.del')", 10000)
        rows = lambda: pg.evaluate("document.querySelectorAll('.cat .row').length"); n0 = rows()
        drop = lambda: (pg.hover('.cat .row >> nth=0'), pg.click('.cat .row .ib.del >> nth=0'))
        drop(); one = until(lambda: rows() == n0 - 1, 5000); wait_js(pg, "!!document.querySelector('#ix-toast.on .ix-tact')", 5000); pg.click('#ix-toast .ix-tact')
        check('P6 (1.89.19) one press deletes a link, and Undo brings it back', one and until(lambda: rows() == n0, 5000), (n0, rows()))
        held = """(() => { const b = document.createElement('button'); b.id = 'hx'; b.textContent = 'Hold Me'; b.setAttribute('data-hold', ''); b.style.cssText = 'position:fixed;left:200px;top:400px;width:160px;height:50px;z-index:99999';
          window.__h = 0; b.onclick = () => { window.__h++; }; document.body.appendChild(b); })()"""
        pg.evaluate(held); pg.click('#hx'); short = pg.evaluate('window.__h')
        check('P7 a short press on a button that must be held does nothing and says to hold it', short == 0 and until(lambda: 'Hold the button' in pg.evaluate("(document.getElementById('ix-toast') || {}).textContent || ''"), 5000), short)
        hold(pg, '#hx'); check('P8 holding it does it, once', pg.evaluate('window.__h') == 1, pg.evaluate('window.__h'))
        pg.focus('#hx'); pg.keyboard.down('Enter'); key = until(lambda: pg.evaluate('window.__h') == 2, 4000); pg.keyboard.up('Enter')
        check('P9 holding Enter works the same (keyboard)', key and pg.evaluate('window.__h') == 2); pg.evaluate("document.getElementById('hx').remove()")
        few = pg.evaluate("[...document.querySelectorAll('[data-hold]')].map(x => x.id)"); check('P9b (1.89.19) on Links only Delete Tab must be held', all(x == 'htDel' for x in few), few)
        for _ in range(2): n = rows(); drop(); until(lambda n=n: rows() == n - 1, 5000)
        bar = pg.evaluate("[...document.querySelectorAll('#ix-ebar .ix-eb:not(.ix-ebdone)')].map(x => x.dataset.c)")
        pg.hover('#ix-ebar .ix-eb >> nth=0'); wait_js(pg, "!!document.querySelector('#ix-ebtip.eb')", 3000)
        check('P25 the edit bar: round buttons coloured by what they do, and a light name bubble above on hover (1.65.1)', bar and all(c in ('accent', 'red', 'green', 'blue', 'violet') for c in bar), bar)
        tick = pg.evaluate("(() => { const d = document.querySelector('#ix-ebar .ix-ebdone'); return [getComputedStyle(d).color, getComputedStyle(d).backgroundColor]; })()")
        check('P27 the edit bar\'s Done tick is dark on its light circle, not white on white (1.65.2)', sum(int(x) for x in re.findall(r'\d+', tick[0])[:3]) < 150 and tick[1] != tick[0], tick)
        pg.mouse.move(5, 5)
        pg.keyboard.press('Escape')

        # ---- count-up (Cards) ----
        cp = ctx.new_page(); cp.add_init_script("window.__seen = []; new MutationObserver(m => { const b = document.querySelector('#stats .stat b'); if (b) { if (!window.__t0) window.__t0 = performance.now(); window.__seen.push(b.textContent); } }).observe(document, {subtree: true, childList: true, characterData: true})")
        # (1.86.17) wait for the roll (600 ms) to end instead of a fixed pause: on a busy computer it was still rolling, or drew few frames
        cp.goto(s.base + '/web/cards/'); wait_js(cp, "document.querySelectorAll('#stats .stat').length === 4", 20000)
        wait_js(cp, "window.__t0 && performance.now() - window.__t0 > 800 && window.__seen[window.__seen.length - 1] === document.querySelector('#stats .stat b').textContent", 15000)
        seen = cp.evaluate("window.__seen"); final = cp.evaluate("[...document.querySelectorAll('#stats .stat b')].map(b => b.textContent)")
        num = lambda t: float(re.sub(r'[^0-9.]', '', t) or 0)
        check('P10 Cards: the box numbers roll up when the page opens and end on the real values', len(set(seen)) >= 2 and num(seen[0]) < num(final[0]) and final[0] == seen[-1] and final[2].startswith('₹'), (seen[:6], final))
        cp.close()

        # ---- swipe in Tasks (touch) ----
        tctx = b.new_context(viewport={'width': 390, 'height': 800}, has_touch=True, is_mobile=BROWSER != 'firefox', color_scheme='dark', storage_state=ctx.storage_state())
        tp = tctx.new_page(); page_errors(tp, errs)
        tp.goto(s.base + '/web/tasks/'); wait_js(tp, "!!(window.HUB && HUB.isAdmin()) && !!document.getElementById('qadd')", 20000)
        tp.click('#addp'); tp.fill('#qadd', 'Swipe me monthly 20 Nov'); tp.press('#qadd', 'Enter'); wait_js(tp, "[...document.querySelectorAll('.row[data-id]')].some(r => /Swipe me/.test(r.textContent))", 8000); tp.wait_for_timeout(500)
        def swipe(dx):
            return tp.evaluate("""dx => new Promise(res => {
              const row = [...document.querySelectorAll('.row[data-id]')].find(r => /Swipe me/.test(r.textContent)), r = row.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
              const ev = (type, cx) => row.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 7, pointerType: 'touch', clientX: cx, clientY: y, isPrimary: true }));
              ev('pointerdown', x); let i = 0; const step = () => { i++; ev('pointermove', x + dx * i / 8); if (i < 8) requestAnimationFrame(step); else { ev('pointerup', x + dx); setTimeout(res, 700); } }; requestAnimationFrame(step); })""", dx)
        due0 = tp.evaluate("[...document.querySelectorAll('.row[data-id]')].find(r => /Swipe me/.test(r.textContent)).textContent")
        swipe(-40)
        check('P11 Tasks: a short swipe springs back and changes nothing', tp.evaluate("[...document.querySelectorAll('.row[data-id]')].find(r => /Swipe me/.test(r.textContent)).textContent") == due0)
        swipe(-260); tp.wait_for_timeout(500)
        after = tp.evaluate("[...document.querySelectorAll('.row[data-id]')].find(r => /Swipe me/.test(r.textContent)).textContent")
        check('P12 Tasks: swiping a repeating task far to the left marks it done (it moves to its next date)', after != due0 and 'Undo' in tp.evaluate("document.body.innerText"), (due0[:60], after[:60]))
        tctx.close()

        # ---- (1.65.1) search: full-width results, and Keyboard Shortcuts from "?" ----
        pg.goto(s.base + '/web/info/'); wait_js(pg, "!!document.getElementById('ix-q')", 20000)
        ph = pg.evaluate("document.getElementById('ix-q').placeholder")
        pg.fill('#ix-q', 'mail'); wait_js(pg, "!!document.querySelector('#ix-sres .ix-r')", 8000)
        w = pg.evaluate("(() => { const t = document.querySelector('#ix-sres .ix-r .ix-rx'); return [t.getBoundingClientRect().width, t.querySelector('b').scrollWidth <= t.querySelector('b').clientWidth + 1]; })()")
        check('P19 search results use the row\'s width (the Tools row was squeezed into a 34 px tile and cut off)', w[0] > 60 and w[1], w)   # 1.84.4: the text column is as wide as its words (a short first result is under 150 px), never a 34 px tile
        pg.fill('#ix-q', '?'); wait_js(pg, "[...document.querySelectorAll('#ix-sres .ix-r b')].some(b => b.textContent === 'Keyboard Shortcuts')", 8000)
        # (1.87.2) Enter only once the box itself has Keyboard Shortcuts chosen, and a slow machine gets 15 s; a miss says what the page showed
        sel_ok = until(lambda: pg.evaluate("(() => { const a = document.querySelector('#ix-sres [aria-selected=true] b'); return document.activeElement.id === 'ix-q' && !!a && a.textContent === 'Keyboard Shortcuts'; })()"), 8000)
        first = pg.evaluate("document.querySelector('#ix-sres .ix-r b').textContent")   # (1.87.3) read once it is chosen: before that the Quick Actions list may still be showing
        pg.keyboard.press('Enter'); kopen = until(lambda: pg.evaluate("!!document.querySelector('#ix-dlg.open .ix-keys')"), 15000)
        kstate = None if kopen else pg.evaluate("[document.activeElement && document.activeElement.id, document.getElementById('ix-q').value, document.getElementById('ix-sres').hidden, !!document.querySelector('#ix-dlg'), location.hash]")
        check('P20 (1.79.7) the search box just says "Search"; typing ? shows Keyboard Shortcuts first and Enter opens the list', ph == 'Search' and first == 'Keyboard Shortcuts' and sel_ok and kopen, (ph, first, sel_ok, kopen, kstate))
        if not kopen: pg.evaluate("document.getElementById('ix-q').blur()"); pg.evaluate("HUB && HUB.showKeys && HUB.showKeys()")
        pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
        pg.click('#ix-bell'); pg.click('#ix-nlist [data-keys]'); wait_js(pg, "!!document.querySelector('#ix-dlg.open .ix-keys')", 5000)
        check('P20b (1.79.12) the Alerts list has a Shortcuts button that opens the keyboard shortcuts, and there is no floating ? button', pg.evaluate("!document.getElementById('ix-keysf') && !document.getElementById('ix-nlist')"))
        pg.keyboard.press('Escape'); wait_js(pg, "!document.querySelector('#ix-dlg.open')", 5000)

        # ---- (1.65.1) Settings > Start Here (General before 1.70.0): Keyboard Shortcuts; closing that window and changing section still works ----
        pg.goto(s.base + '/web/settings/#features'); wait_js(pg, "!!document.getElementById('ix-keysb')", 20000)
        pg.click('#ix-keysb'); wait_js(pg, "!!document.querySelector('#ix-dlg.open .ix-keys')", 5000)
        pg.keyboard.press('Escape'); pg.evaluate("location.hash = 'backup'")
        until(lambda: pg.evaluate("!!document.getElementById('ix-exp')"), 8000)
        check('P21 Settings > Features has View Shortcuts; right after its window closes, another section still opens (it stayed on Start Here)', pg.evaluate("!!document.getElementById('ix-exp')"))

        # ---- (1.65.1) Erase Everything ----
        pg.wait_for_timeout(800); pg.click('#ix-pc [data-xo=reset]'); pg.click('#ix-rsst .ix-st-next'); pg.click('#ix-rsst .ix-st-next'); pg.wait_for_selector('#ix-rsgo', state='visible'); pg.mouse.move(5, 5); pg.wait_for_timeout(500)   # (1.69.0) a Stepper: two steps before the button (the mouse leaves the spot of Continue)
        er0 = pg.evaluate("(() => { const b = document.getElementById('ix-rsgo'); return [getComputedStyle(b.querySelector('.ix-et')).color, b.querySelector('.ix-ei').offsetWidth < b.offsetWidth / 2]; })()")
        pg.hover('#ix-rsgo'); pg.wait_for_timeout(450)
        er1 = pg.evaluate("(() => { const b = document.getElementById('ix-rsgo'); return [b.querySelector('.ix-ei').offsetWidth >= b.offsetWidth - 2, getComputedStyle(b.querySelector('.ix-et')).color]; })()")
        check('P22 Erase Everything: white words and an X; on hover the X fills the button and the words fade', er0 == ['rgb(255, 255, 255)', True] and er1 == [True, 'rgba(0, 0, 0, 0)'], (er0, er1))
        pg.mouse.move(5, 5)

        # ---- (1.65.1) hover glow ----
        pg.goto(s.base + '/web/cards/'); wait_js(pg, "!!document.getElementById('fmore')", 20000); pg.wait_for_timeout(600)
        g0 = pg.evaluate("getComputedStyle(document.getElementById('fmore')).boxShadow"); pg.hover('#fmore'); pg.wait_for_timeout(450)
        g1 = pg.evaluate("getComputedStyle(document.getElementById('fmore')).boxShadow")
        check('P23 a button that showed no change on hover (Cards: More Filters) now glows softly', g1 != g0 and g1 != 'none', (g0, g1))
        pg.mouse.move(5, 5)


        # ---- (1.65.3) the Accent Color picker (Appearance > Colors since 1.70.0) ----
        pg.goto(s.base + '/web/settings/#colors'); wait_js(pg, "document.querySelectorAll('.ix-apk [data-c]').length === 10", 20000); pg.wait_for_timeout(400)
        n = pg.evaluate("document.querySelectorAll('.ix-apk [data-c]').length")
        SC = "[...document.querySelectorAll('.ix-apk [data-c]')].map(b => { const m = getComputedStyle(b).transform; return m === 'none' ? 1 : Math.round(parseFloat(m.split('(')[1]) * 100) / 100; })"
        for _ in range(3):   # a busy browser can miss the first move of the mouse: point again
            pg.hover('.ix-apk [data-c="#3b82f6"]')
            if until(lambda: pg.evaluate(SC)[4:9] == [1.15, 1.3, 1.5, 1.3, 1.15] and float(pg.evaluate("getComputedStyle(document.querySelector('.ix-apk [data-c=\"#3b82f6\"]'), '::before').opacity")) > .9, 3000): break
            pg.mouse.move(5, 5)
        sc = pg.evaluate(SC)
        bub = pg.evaluate("getComputedStyle(document.querySelector('.ix-apk [data-c=\"#3b82f6\"]'), '::before').opacity")
        check('P28 Accent Color: ten squares; the one under the mouse grows 1.5x, its neighbours 1.3x and 1.15x, and its code shows in a bubble', n == 10 and sc[6] == 1.5 and sc[5] == 1.3 and sc[7] == 1.3 and sc[4] == 1.15 and sc[8] == 1.15 and sc[0] == 1 and float(bub) > .9, (n, sc, bub))
        pg.click('.ix-apk [data-c="#3b82f6"]'); pg.mouse.move(5, 5); pg.wait_for_timeout(300)
        ch = pg.evaluate("(() => { const b = document.querySelector('.ix-apk [data-c=\"#3b82f6\"]'); return [b.getAttribute('aria-pressed'), b.getAttribute('aria-label'), document.getElementById('ix-acch').value, getComputedStyle(document.documentElement).getPropertyValue('--ix-accent').trim().toLowerCase()]; })()")
        check('P29 a click chooses it: marked chosen (for screen readers too), the hex box follows and the site previews the colour', ch == ['true', 'Accent color #3b82f6, chosen', '#3b82f6', '#3b82f6'], ch)
        pg.focus('.ix-apk [data-c="#3b82f6"]'); pg.keyboard.press('ArrowRight'); pg.keyboard.press('Enter'); pg.wait_for_timeout(200)
        kb = pg.evaluate("[document.activeElement.dataset.c, document.getElementById('ix-acch').value, [...document.querySelectorAll('.ix-apk [data-c]')].filter(b => b.tabIndex === 0).length]")
        check('P30 the arrow keys move along the row (one Tab stop) and Enter chooses', kb == ['#0ea5e9', '#0ea5e9', 1], kb)
        pg.click('#ix-discard') if pg.query_selector('#ix-discard:not([disabled])') else None

        # ---- (1.66.0) the Settings menu: colour tiles with icons, a highlight that glides to the chosen section in its colour ----
        pg.goto(s.base + '/web/settings/#security'); wait_js(pg, "!!document.querySelector('.ix-snav [data-sec=security][aria-current=page]')", 20000); pg.wait_for_timeout(700)
        until(lambda: pg.evaluate("(() => { const n = document.querySelector('.ix-snav'), on = n.querySelector('[aria-current=page]'), hl = n.querySelector('.ix-shl'); return !!hl && Math.round(hl.getBoundingClientRect().top) === Math.round(on.getBoundingClientRect().top); })()"), 4000)   # the highlight glides there (slower in WebKit)
        mn = pg.evaluate("(() => { const nav = document.querySelector('.ix-snav'), on = nav.querySelector('[aria-current=page]'), hl = nav.querySelector('.ix-shl'); return [nav.querySelectorAll('[data-sec] .ix-sti svg path, [data-sec] .ix-sti svg rect').length > 15, Math.round(hl.getBoundingClientRect().top) === Math.round(on.getBoundingClientRect().top), getComputedStyle(nav).getPropertyValue('--hc').trim(), [...nav.querySelectorAll('.ix-sgl')].map(e => e.textContent), !!nav.querySelector('.ix-scard .ix-out[data-ix=logout]')]; })()")
        check('P31 Settings menu: every section has a colour tile with its icon; the highlight sits on the chosen one in its colour; Your Site, Keep Safe, Messages, Upkeep; Log Out in the site card', mn == [True, True, '#22c55e', ['Your Site', 'Keep Safe', 'Messages', 'Upkeep'], True], mn)
        pg.click('.ix-snav [data-sec=health]'); pg.wait_for_timeout(700)
        hc = pg.evaluate("(() => { const nav = document.querySelector('.ix-snav'), on = nav.querySelector('[aria-current=page]'), hl = nav.querySelector('.ix-shl'); return [on.dataset.sec, Math.round(hl.getBoundingClientRect().top) === Math.round(on.getBoundingClientRect().top), getComputedStyle(nav).getPropertyValue('--hc').trim()]; })()")
        check('P32 choosing another section moves the highlight there and takes its colour', hc == ['health', True, '#f43f5e'], hc)
        pg.click('.ix-snav [data-sec=security]'); wait_js(pg, "!!document.querySelector('#ix-pane .ix-rc-i')", 15000)
        lay = pg.evaluate("(() => { const n = document.querySelector('.ix-snav'), t = document.querySelector('#ix-pane .ix-ph h2'); return [getComputedStyle(n).position, Math.abs(n.getBoundingClientRect().top - t.getBoundingClientRect().top) < 12, getComputedStyle(document.querySelector('.ix-snh')).display, getComputedStyle(document.querySelector('#ix-pane .ix-ec-i, #ix-pane .ix-secb .ix-rc-i, #ix-pane .ix-th-i, #ix-pane .ix-tile-i, #ix-pane .ix-hero-i')).backgroundImage.includes('gradient')]; })()")
        check('P37 the menu stays in place while scrolling and starts level with the page title, without a small "Settings" label; the page tiles are solid colour (1.66.1)', lay == ['sticky', True, 'none', True], lay)

        # ---- (1.66.0) Telegram Setup, Updates (a step bar that is not clickable) ----
        pg.goto(s.base + '/web/settings/#telegram/setup'); wait_js(pg, "!!document.querySelector('#nt-tok')", 20000)
        t0 = pg.evaluate("[[...document.querySelectorAll('.ix-nttg .ix-srow-t')].map(e => e.firstChild.textContent.trim()), document.querySelectorAll('.ix-sbar, .ix-sbnav').length, document.querySelectorAll('.ix-nttg .ix-srow .ix-pill').length, document.querySelectorAll('.ix-nttg:has(.ix-srow)').length]")
        check('P34 the Setup of Telegram opens in its row: two numbered steps, Create Your Bot and Connect Your Chat, each with its state, no step bar and no Back / Next (1.89.0)', t0 == [['Create Your Bot', 'Connect Your Chat'], 0, 2, 1], t0)
        pg.goto(s.base + '/web/settings/#updates'); wait_js(pg, "!!document.querySelector('.ix-sbar.locked')", 20000)
        u0 = pg.evaluate("[document.querySelectorAll('.ix-sbar.locked .ix-sbi').length, document.querySelectorAll('.ix-sbar.locked button').length, document.querySelector('.ix-sbar.locked .ix-sbi.now b').textContent]")
        check('P35 Updates: the same bar shows where an update is, with no clickable steps', u0 == [4, 0, 'Upload the Zip'], u0)

        # ---- Presets and Surprise Me ----
        pg.goto(s.base + '/web/settings/#themes'); wait_js(pg, "document.querySelectorAll('#ix-dlg.open #ix-pgrid .ix-preset').length > 0", 20000)
        cards = pg.evaluate("[...document.querySelectorAll('#ix-pgrid .ix-preset')].slice(0, 3).map(c => [!!c.querySelector('.ix-pv i em'), c.querySelectorAll('.ix-pv b').length, !!c.querySelector('.ix-pn'), !!c.querySelector('.ix-pgl')])")
        check('P13 Presets: each card is a small page (bar, two boxes) with its name and group', cards and all(c == [True, 2, True, True] for c in cards), cards)
        pg.keyboard.press('Escape'); wait_js(pg, "!document.querySelector('#ix-dlg.open') && !!document.getElementById('ix-sura')", 5000)
        # (1.87.0) Surprise Me puts a new named mix on the whole site at once; the Preset row says so and offers Save to My Presets; Save Settings keeps it
        names, ok = [], True
        for i in range(5):
            pg.click('#ix-sura'); wait_js(pg, "!!document.querySelector('#ix-pc .ix-mixr span')", 5000)
            names.append(pg.evaluate("document.querySelector('#ix-pc .ix-mixr span').textContent.split(' is a mix')[0]"))
            col = pg.evaluate("(() => { const c = getComputedStyle(document.documentElement), rgb = v => { const d = document.createElement('i'); d.style.color = v; document.body.append(d); const r = getComputedStyle(d).color; d.remove(); return '#' + r.match(/\\d+/g).slice(0, 3).map(n => (+n).toString(16).padStart(2, '0')).join(''); }; return [rgb(c.getPropertyValue('--ix-s1')), rgb(c.getPropertyValue('--ix-tx')), rgb(c.getPropertyValue('--ix-mu'))]; })()")
            ok = ok and pg.evaluate(CONTRAST, [col[1], col[0]]) >= 7 and pg.evaluate(CONTRAST, [col[2], col[0]]) >= 4.5
        check('P14 (1.87.0) Surprise Me puts a new named mix on the site each time, every one easy to read (text 7:1, muted 4.5:1 on the boxes)', len(set(names)) >= 3 and ok, (names, ok))
        check('P15 (1.87.0) the mix waits for Save Settings, and the Preset row offers Save to My Presets', pg.evaluate("!!document.getElementById('ix-surs') && !!document.querySelector('#ix-sf') && !document.querySelector('#ix-sf').hidden"))
        pg.click('#ix-discard') if pg.query_selector('#ix-discard:not([disabled])') else None
        # ---- (1.67.0) the bar: page colour tiles, a glowing line under the current page, the search border, the tray of tiles ----
        pg.goto(s.base + '/web/info/'); wait_js(pg, "!!document.querySelector('#ix-bar .ix-pline')", 20000)
        pg.evaluate("document.documentElement.dataset.theme = 'dark'"); pg.wait_for_timeout(500)
        pt = pg.evaluate("(() => { const a = [...document.querySelectorAll('#ix-bar .ix-links a[data-page]')]; return [a.length, a.every(x => !!x.querySelector('.ix-pt svg')), new Set(a.map(x => getComputedStyle(x).getPropertyValue('--c').trim())).size, getComputedStyle(document.querySelector('#ix-bar .ix-links a[aria-current=page] .ix-pt svg')).stroke]; })()")
        check('P39 every page in the bar has its own colour tile with a white icon (1.67.0; Home left out since 1.67.1: the logo leads there)', pt == [6, True, 6, 'rgb(255, 255, 255)'], pt)
        ln = pg.evaluate("(() => { const l = document.querySelector('#ix-bar .ix-pline'), c = document.querySelector('#ix-bar .ix-links a[aria-current=page]'), st = getComputedStyle(c); return [getComputedStyle(l).display, st.backgroundColor.startsWith('rgba(') || st.backgroundColor.startsWith('color('), st.boxShadow.includes('inset')]; })()")
        check('P40 the current page is a tinted pill in its own colour with a thin ring, and no line under it (the dock look, now in the top bar too, 1.74.1)', ln == ['none', True, True], ln)
        pg.evaluate("document.documentElement.dataset.theme = 'dark'"); pg.wait_for_timeout(300)
        sb = pg.evaluate("(() => { const b = document.getElementById('ix-sbox'); return [!!b.querySelector('.ix-sring'), !!b.querySelector('.ix-sglow'), !!b.querySelector('.ix-spk'), getComputedStyle(b.querySelector('.ix-fbtn'), '::before').content]; })()")
        check('P41 the search is a plain field: no shining border, glow or spark, and no turning light on its filter button (shine removed in 1.74.1)', sb[:3] == [False, False, False] and sb[3] in ('none', 'normal'), sb)
        tr = pg.evaluate("(() => { const t = document.querySelector('#ix-bar .ix-tools'), st = getComputedStyle(t); return [t.querySelectorAll('.ix-tt').length >= 3, [...t.querySelectorAll('.ix-tt')].every(x => getComputedStyle(x).backgroundImage === 'none' && getComputedStyle(x).boxShadow === 'none'), parseFloat(st.borderTopLeftRadius) >= 10, new Set([...t.querySelectorAll('.ix-tt svg')].map(v => getComputedStyle(v).stroke)).size === t.querySelectorAll('.ix-tt').length && !!t.querySelector('#ix-bell .ix-tt') && getComputedStyle(document.querySelector('#ix-bar .ix-links .ix-pt')).backgroundImage !== 'none', document.documentElement.scrollWidth <= innerWidth]; })()")
        check('P42 (1.89.4) the right side is one rounded tray of icons, each in its own color with no tile, the bell too; the page tabs keep their tiles, and the page never scrolls sideways', tr == [True, True, True, True, True], tr)
        pg.set_viewport_size({'width': 390, 'height': 800}); pg.wait_for_timeout(500)
        ph = pg.evaluate("[document.documentElement.scrollWidth <= innerWidth, document.querySelectorAll('#ix-bar .ix-tools .ix-tt').length > 0]")
        check('P43 on a phone the bar still fits, the icons stay (1.67.0)', ph == [True, True], ph)
        pg.set_viewport_size({'width': 1280, 'height': 860}); pg.wait_for_timeout(300)
        # ---- (1.67.1) Home: the logo and name lead there, so the top bar leaves it out; on the start page the logo is the current page ----
        hm = pg.evaluate("(() => { const b = document.querySelector('#ix-bar .ix-brand'); return [!document.querySelector('#ix-bar .ix-links a[data-page=home]'), !!b && b.getAttribute('href') !== null, b && b.querySelector('.ix-bname').textContent.length > 0]; })()")
        check('P44 the top bar has no Home link; the logo and site name link to the start page (1.67.1)', hm == [True, True, True], hm)
        s.php("hub_settings_update(function ($x) { $x['homeBar'] = true; return $x; });")   # the start page shows the bar only when asked
        pg.goto(s.base + '/'); wait_js(pg, "!!document.querySelector('#ix-bar .ix-brand')", 20000)
        check('P44b ...and on the start page the logo is marked as the current page', pg.evaluate("document.querySelector('#ix-bar .ix-brand').getAttribute('aria-current')") == 'page')
        s.php("hub_settings_update(function ($x) { $x['homeBar'] = false; return $x; });")
        # ---- (1.67.1) Settings fetches its script and styles once (a prefetch used to fetch them a second time) ----
        sp = b.new_context(viewport={'width': 1280, 'height': 860}).new_page(); browser_login(sp, s.base)
        sp.goto(s.base + '/web/settings/#overview'); wait_js(sp, "!!document.querySelector('#ix-pc, #ix-page')", 20000); sp.wait_for_timeout(2500)
        got = sp.evaluate("['shell-admin.js', 'shell-settings.css'].map(f => performance.getEntriesByType('resource').filter(r => r.name.includes(f)).length)")
        check('P45 the Settings page loads shell-admin.js and shell-settings.css once each (1.67.1)', got == [1, 1], got)
        sp.context.close()
        # ---- (1.67.1) a dropdown added later, or filled later, still becomes buttons (the watcher now looks only at what was added) ----
        sg = pg.evaluate("""async () => { const d = document.createElement('div'); d.innerHTML = '<label for=zz1>A</label><select id=zz1 data-ix-seg><option value=a>A</option><option value=b>B</option></select>';
            document.body.append(d); const s2 = document.createElement('select'); s2.setAttribute('data-ix-seg', ''); d.append(s2);
            await new Promise(r => setTimeout(r, 50)); s2.innerHTML = '<option value=x>X</option><option value=y>Y</option>'; await new Promise(r => setTimeout(r, 50));
            const r = [!!d.querySelector('#zz1 + .ix-sgc'), !!(s2.nextElementSibling && s2.nextElementSibling.classList.contains('ix-sgc')), s2.nextElementSibling ? s2.nextElementSibling.children.length : 0]; d.remove(); return r; }""")
        check('P46 a two-choice dropdown added later becomes buttons, also one whose choices are filled in later (1.67.1)', sg == [True, True, 2], sg)
        # ---- (1.67.1) the dock: every page shows its tile, the dock fits on a phone, and it steps aside while editing ----
        s.php("hub_settings_update(function ($x) { $x['nav'] = 'dock'; return $x; });")
        dk = {}
        for w, hgt in ((1440, 900), (390, 800)):
            dp = b.new_context(viewport={'width': w, 'height': hgt}).new_page(); browser_login(dp, s.base)
            dp.goto(s.base + '/web/links/'); wait_js(dp, "!!document.querySelector('#ix-bar .ix-pill') && !!(window.HUB && HUB.isAdmin())", 20000); dp.wait_for_timeout(600)
            dk[w] = dp.evaluate("""(() => { const a = [...document.querySelectorAll('#ix-bar .ix-links a')], pill = document.querySelector('#ix-bar .ix-pill').getBoundingClientRect(), fab = document.querySelector('#ix-bar .ix-fab');
                const fr = fab && fab.offsetParent ? fab.getBoundingClientRect() : null;
                return [a.length, a.every(x => x.querySelector('.ix-pt').getBoundingClientRect().width > 20), a.every(x => { const r = x.getBoundingClientRect(); return r.right <= pill.right + 1 && (!fr || r.right <= fr.left); }), document.documentElement.scrollWidth <= innerWidth]; })()""")
            if w == 1440:
                vis = "getComputedStyle(document.getElementById('ix-bar')).visibility"
                dp.evaluate("document.querySelector('[data-hub=toggle]').click()"); wait_js(dp, "document.body.classList.contains('editing')", 10000)
                until(lambda: dp.evaluate(vis) == 'hidden', 3000); hid = dp.evaluate(vis)   # it hides once it has slid away (0.26 s; slower on a busy machine)
                dp.evaluate("document.querySelector('[data-hub=toggle]').click()"); wait_js(dp, "!document.body.classList.contains('editing')", 10000)
                until(lambda: dp.evaluate(vis) == 'visible', 3000); back = dp.evaluate(vis)
            dp.context.close()
        s.php("hub_settings_update(function ($x) { $x['nav'] = 'top'; return $x; });")
        check('P47 dock: all 7 pages show their colour tile (they were hidden), inside the pill, on a computer and a phone, nothing scrolls sideways (1.67.1)', dk[1440] == [7, True, True, True] and dk[390] == [7, True, True, True], dk)
        check('P48 dock: it steps aside while a page is in edit mode and comes back on Done (1.67.1)', hid == 'hidden' and back == 'visible', (hid, back))
        # ---- (1.68.0) Bar Glass: off by default; Settings > Appearance turns it on; the top bar and the dock's pill become glass ----
        kind = 'glass-surface--svg' if BROWSER == 'chromium' else 'glass-surface--fallback'   # Safari and Firefox get the frosted glass
        GL = """(() => { const e = document.querySelector('.glass-surface'), f = document.querySelector('#ix-glass-f feImage'), c = e && getComputedStyle(e);
            return { el: e ? (e.id || e.className.split(' ')[0]) : null, cls: e ? e.className : '', bf: c ? c.backdropFilter : '', gb: c ? c.getPropertyValue('--gb').trim() : '',
              map: f && e ? [f.getAttribute('href').slice(0, 18), f.getAttribute('width') === '100%' && f.getAttribute('height') === '100%', f.getAttribute('href').includes('width%3D%22' + Math.round(e.offsetWidth) + '%22')] : null,
              js: [...document.scripts].filter(x => /glass\.js/.test(x.src)).length, attr: document.documentElement.hasAttribute('data-ix-glass') }; })()"""
        gp = b.new_context(viewport={'width': 1440, 'height': 900}).new_page(); page_errors(gp, errs); browser_login(gp, s.base)
        gp.goto(s.base + '/web/links/'); wait_js(gp, "!!document.querySelector('#ix-bar .ix-links') && !!(window.HUB && HUB.isAdmin())", 20000); gp.wait_for_timeout(500)
        g0 = gp.evaluate(GL)
        check('P49 Bar Glass is off by default: no glass and glass.js is not even loaded (1.68.0)', g0['el'] is None and g0['js'] == 0 and not g0['attr'], g0)
        gp.goto(s.base + '/web/settings/#glass'); wait_js(gp, "!!document.getElementById('ix-glass2')", 20000)   # (1.70.0) the switch is on the Glass tab only
        gp.click('#ix-glass2'); wait_js(gp, "!!document.querySelector('#ix-bar.glass-surface')", 8000)
        pv = gp.evaluate(GL)
        gp.click('#ix-save'); until(lambda: s.php("echo json_encode(hub_settings()['glass']);").strip() == 'true', 8000)
        saved = s.php("echo json_encode(hub_settings()['glass']);").strip()
        gp.goto(s.base + '/web/links/'); wait_js(gp, "!!document.querySelector('#ix-bar.glass-surface')", 20000); gp.wait_for_timeout(400)
        g1 = gp.evaluate(GL)
        check('P50 the Bar Glass switch in Settings > Appearance shows it at once and saves it; the top bar is glass on the next page, with one glass.js (1.68.0)',
              pv['el'] == 'ix-bar' and saved == 'true' and g1['el'] == 'ix-bar' and kind in g1['cls'] and g1['js'] == 1 and g1['attr'], (pv, saved, g1))
        if BROWSER == 'chromium':
            check('P51 Chromium: plain glass by default, with no SVG filter, so nothing is read (and mirrored) from outside the bar (1.68.3)',
                  'url(' not in g1['bf'] and 'saturate(' in g1['bf'], g1)
        check('P52 the default glass is Soft: a little frost (3 px) on every page (1.68.3)', g1['gb'] == '3px', g1['gb'])
        s.php("hub_settings_update(function ($x) { $x['homeBar'] = true; return $x; });")
        gp.goto(s.base + '/'); wait_js(gp, "!!document.querySelector('#ix-bar.glass-surface')", 20000)
        hb = gp.evaluate(GL)['gb']
        s.php("hub_settings_update(function ($x) { $x['nav'] = 'dock'; return $x; });")
        gp.goto(s.base + '/web/info/'); wait_js(gp, "!!document.querySelector('#ix-bar .ix-pill.glass-surface')", 20000); gp.wait_for_timeout(400)
        gp.evaluate("document.documentElement.classList.add('ix-scrolling')"); gp.wait_for_timeout(400)
        scr = gp.evaluate("[getComputedStyle(document.getElementById('ix-bar')).opacity, getComputedStyle(document.getElementById('ix-bar')).transform !== 'none']")
        gp.evaluate("document.documentElement.classList.remove('ix-scrolling')"); gp.wait_for_timeout(400)
        check('P57 while scrolling the dock shrinks but does not fade (a faded dock turned its glass and blur clear) (1.68.1)', scr == ['1', True], scr)
        dk = gp.evaluate("""(() => { const p = document.querySelector('#ix-bar .ix-pill'); return [p.classList.contains('glass-surface'), Math.round(p.getBoundingClientRect().height),
            getComputedStyle(document.getElementById('ix-bar')).viewTransitionName, getComputedStyle(p).viewTransitionName, document.documentElement.scrollWidth <= innerWidth]; })()""")
        check('P53 the dock\'s pill is glass and a little taller; the page-change name sits on the pill, so its glass and blur reach the page under it (1.68.0)',
              hb == '3px' and dk[0] and dk[1] >= 60 and dk[2] == 'none' and dk[3] in ('ix-bar', None) and dk[4], (hb, dk))
        if BROWSER == 'chromium':
            rp = b.new_context(viewport={'width': 1440, 'height': 900}).new_page(); browser_login(rp, s.base)
            rp.context.new_cdp_session(rp).send('Emulation.setEmulatedMedia', {'features': [{'name': 'prefers-reduced-transparency', 'value': 'reduce'}]})
            rp.goto(s.base + '/web/links/'); wait_js(rp, "!!document.querySelector('#ix-bar .ix-pill')", 20000)
            until(lambda: rp.evaluate("!!document.querySelector('.glass-surface')"), 5000)
            rt = rp.evaluate("[matchMedia('(prefers-reduced-transparency: reduce)').matches, !!document.querySelector('#ix-bar .ix-pill.glass-surface')]")
            rp.context.close()
            check('P56 the glass shows also when the system asks for less transparency (Windows with Transparency effects off); the switch decides (1.68.1)', rt == [True, True], rt)
        s.php("hub_settings_update(function ($x) { $x['nav'] = 'side'; return $x; });")
        gp.goto(s.base + '/web/info/'); wait_js(gp, "!!document.querySelector('#ix-bar .ix-links')", 20000); gp.wait_for_timeout(600)
        sd = gp.evaluate(GL)['el']
        check('P54 the sidebar stays as it is with Bar Glass on (1.68.0)', sd is None, sd)
        s.php("hub_settings_update(function ($x) { $x['nav'] = 'top'; $x['homeBar'] = false; return $x; });")
        gp.goto(s.base + '/web/settings/#glass'); wait_js(gp, "!!document.getElementById('ix-glass2') && !!document.querySelector('#ix-bar.glass-surface')", 20000)
        gp.click('#ix-glass2'); wait_js(gp, "!document.querySelector('.glass-surface')", 8000)
        off = gp.evaluate(GL)
        check('P55 switching Bar Glass off takes the glass away at once (1.68.0)', off['el'] is None and not off['attr'], off)
        s.php("hub_settings_update(function ($x) { $x['glass'] = false; return $x; });")
        gp.context.close()
        # ---- (1.68.2) Appearance > Glass tab; no line over the current page in the dock; Hide the Bar While Scrolling ----
        s.php("hub_settings_update(function ($x) { $x['glass'] = true; $x['nav'] = 'top'; return $x; });")
        tp = b.new_context(viewport={'width': 1440, 'height': 900}).new_page(); page_errors(tp, errs); browser_login(tp, s.base)
        tp.goto(s.base + '/web/settings/#glass'); wait_js(tp, "!!document.getElementById('ix-gx-bend') && !!document.querySelector('#ix-bar.glass-surface')", 20000); tp.wait_for_timeout(300)
        GX = """[getComputedStyle(document.getElementById('ix-bar')).backdropFilter, (document.querySelector('#ix-glass-f feDisplacementMap') || {getAttribute: () => ''}).getAttribute('scale'),
            document.documentElement.style.getPropertyValue('--ix-gb'), !!document.querySelector('#ix-sf:not([hidden])')]"""
        cr = BROWSER == 'chromium'   # Safari and Firefox (WebKit here) show the frosted glass: no SVG filter, only frost, tint and saturation
        t0 = tp.evaluate(GX)
        tp.click('[data-seg=gpick] [data-v=frosted]'); until(lambda: tp.evaluate(GX)[2:] == ['14px', True], 3000); t1 = tp.evaluate(GX)   # the bar is shown just after the click (a 0 ms timer)
        tp.click('[data-seg=gpick] [data-v=liquid]'); until(lambda: tp.evaluate(GX)[2] == '3px', 3000); tp.wait_for_timeout(200); t2 = tp.evaluate(GX)
        tp.evaluate("(() => { const r = document.getElementById('ix-gx-bend'); r.value = 90; r.dispatchEvent(new Event('input', {bubbles: true})); })()"); tp.wait_for_timeout(200); t3 = tp.evaluate(GX)
        tp.click('#ix-save'); until(lambda: '"bend":90' in s.php("echo json_encode(hub_settings()['glassFx']);"), 8000)
        kept = s.php("echo json_encode(hub_settings()['glassFx']);").strip()
        tp.goto(s.base + '/web/links/'); wait_js(tp, "!!document.querySelector('#ix-bar.glass-surface')", 20000); tp.wait_for_timeout(500); t4 = tp.evaluate(GX)
        ok = t0[3] is False and t1[2] == '14px' and t1[3] is True and json.loads(kept) == {'bend': 90, 'fringe': 10} and t4[:3] == t3[:3]
        if cr: ok = ok and 'url(' not in t0[0] and 'blur(14px)' in t1[0] and 'url(' not in t2[0]   # (1.68.4) Only Over Photos: Liquid bends on the start page only (P62)
        check('P58 the Glass tab: no Save bar until a change; Frosted and Liquid change the real bar at once, the slider too; Save keeps them for every page (1.68.3, 1.68.4)', ok, (t0, t1, t2, t3, kept, t4))
        tp.goto(s.base + '/web/settings/#glass'); wait_js(tp, "!!document.getElementById('ix-gxr')", 20000)
        tp.click('#ix-gxr'); tp.click('#ix-save'); until(lambda: s.php("echo json_encode(hub_settings()['glassFx']);").strip() in ('[]', '{}'), 8000)
        check('P58b Reset to Default goes back to the built-in glass (nothing kept) (1.68.2)', s.php("echo json_encode(hub_settings()['glassFx']);").strip() in ('[]', '{}'))
        s.php("hub_settings_update(function ($x) { $x['glass'] = false; $x['nav'] = 'dock'; return $x; });")
        tp.goto(s.base + '/web/links/'); wait_js(tp, "!!document.querySelector('#ix-bar .ix-pill')", 20000); tp.wait_for_timeout(300)
        dl = tp.evaluate("getComputedStyle(document.querySelector('#ix-bar .ix-pline')).display")
        s.php("hub_settings_update(function ($x) { $x['nav'] = 'top'; return $x; });")
        tp.goto(s.base + '/web/links/'); wait_js(tp, "!!document.querySelector('#ix-bar .ix-pline')", 20000); tp.wait_for_timeout(300)
        tl = tp.evaluate("getComputedStyle(document.querySelector('#ix-bar .ix-pline')).display")
        s.php("hub_settings_update(function ($x) { $x['nav'] = 'side'; return $x; });")
        tp.goto(s.base + '/web/links/'); wait_js(tp, "!!document.querySelector('#ix-bar .ix-pline')", 20000); tp.wait_for_timeout(300)
        sl = tp.evaluate("[getComputedStyle(document.querySelector('#ix-bar .ix-pline')).display, getComputedStyle(document.querySelector('#ix-bar .ix-links a[aria-current=page]')).boxShadow.includes('inset')]")
        s.php("hub_settings_update(function ($x) { $x['nav'] = 'top'; return $x; });")
        check('P59 no line under the current page in the dock, the top bar or the sidebar: all three tint the page instead (1.74.1)', dl == 'none' and tl == 'none' and sl == ['none', True], (dl, tl, sl))
        # (1.73.3) iPhone app: behind the clock a solid strip sat next to the glass bar (two shades). With Bar Glass on, the glass covers the clock while the bar shows
        STRIP = "getComputedStyle(document.documentElement, '::before').opacity"
        plain = tp.evaluate(STRIP)
        s.php("hub_settings_update(function ($x) { $x['glass'] = true; $x['nav'] = 'top'; return $x; });")
        tp.goto(s.base + '/web/links/'); wait_js(tp, "!!document.querySelector('#ix-bar.glass-surface')", 20000)
        shown = tp.evaluate(STRIP); tp.evaluate("document.documentElement.classList.add('ix-hide')"); hidden = tp.evaluate(STRIP)
        s.php("hub_settings_update(function ($x) { $x['glass'] = false; return $x; });")
        check('P59b Bar Glass on: no solid strip behind the clock while the bar shows (one glass), the strip is back when the bar slides away; glass off: the strip stays (1.73.3)',
              (plain, shown, hidden) == ('1', '0', '1'), (plain, shown, hidden))
        HID = """async () => { document.documentElement.style.scrollBehavior = 'auto'; document.body.style.minHeight = '4000px'; scrollTo(0, 0); await new Promise(r => setTimeout(r, 150));
            for (let i = 1; i <= 8; i++) { scrollTo(0, i * 60); await new Promise(r => setTimeout(r, 40)); } await new Promise(r => setTimeout(r, 300));
            const h = document.documentElement.classList.contains('ix-hide'); scrollTo(0, 0); return h; }"""
        hid_on = tp.evaluate(HID)
        s.php("hub_settings_update(function ($x) { $x['barHide'] = false; return $x; });")
        tp.goto(s.base + '/web/links/'); wait_js(tp, "document.documentElement.hasAttribute('data-ix-nohide') && !!document.getElementById('ix-bar')", 20000); tp.wait_for_timeout(300)
        hid_off = tp.evaluate(HID)
        s.php("hub_settings_update(function ($x) { $x['barHide'] = true; return $x; });")
        tp.goto(s.base + '/web/settings/#nav'); wait_js(tp, "!!document.getElementById('ix-bh')", 20000)
        sw = tp.evaluate("document.getElementById('ix-bh').checked")
        tp.evaluate("localStorage.setItem('hub-barhide', '0')"); tp.goto(s.base + '/web/links/'); wait_js(tp, "document.documentElement.hasAttribute('data-ix-nohide') && !!document.getElementById('ix-bar')", 20000)
        mine = tp.evaluate("document.documentElement.hasAttribute('data-ix-nohide')"); tp.evaluate("localStorage.removeItem('hub-barhide')")
        check('P60b (1.79.12) Hide the Bar While Scrolling is a choice of the device: this device switched it off while the site says on', mine)
        check('P60 Hide the Bar While Scrolling: on, the top bar slides away as you scroll down; off, it stays; the switch is in Appearance > Bar (1.68.2; Look before 1.70.0)', hid_on is True and hid_off is False and sw is True, (hid_on, hid_off, sw))
        tp.context.close()
        # ---- (1.68.4) one glass for the whole site: the Home widgets, Liquid only over photos, Where, Tone / Rim / Saturation ----
        s.php("hub_settings_update(function ($x) { $x['glass'] = true; $x['nav'] = 'top'; $x['homeBar'] = true; $x['glassFx'] = ['frost' => 14, 'tint' => 35, 'sat' => 120]; return $x; });")
        op = b.new_context(viewport={'width': 1440, 'height': 900}).new_page(); page_errors(op, errs); browser_login(op, s.base)
        WG = "(() => { const c = document.querySelector('.wchip, .wcard, .chip, .lg'); if (!c) return null; const st = getComputedStyle(c); return [st.backdropFilter || st.webkitBackdropFilter || '', st.backgroundColor]; })()"
        op.goto(s.base + '/'); until(lambda: op.evaluate(WG) is not None, 15000); op.wait_for_timeout(600); w1 = op.evaluate(WG)
        gs = op.evaluate("document.documentElement.style.getPropertyValue('--ix-gs')")
        s.php("hub_settings_update(function ($x) { $x['glassFx'] = ['solid' => 1]; return $x; });")
        op.goto(s.base + '/'); until(lambda: op.evaluate(WG) is not None, 15000); op.wait_for_timeout(600); w2 = op.evaluate(WG)
        check('P61 the Home widgets use the one glass: Frosted gives them 14 px frost and the saturation (1.68.3 had lost it), Solid takes the see-through away (1.68.4)',
              'blur(14px)' in w1[0] and gs == '1.2' and w2[0] in ('none', '') , (w1, gs, w2))
        if BROWSER == 'chromium':
            s.php("hub_settings_update(function ($x) { $x['glassFx'] = ['bend' => 60, 'fringe' => 10]; return $x; });")
            op.goto(s.base + '/'); until(lambda: op.evaluate(WG) is not None, 15000); until(lambda: 'url(' in (op.evaluate(WG) or [''])[0], 8000); lh = op.evaluate(WG)
            op.goto(s.base + '/web/links/'); wait_js(op, "!!document.querySelector('#ix-bar.glass-surface')", 20000); op.wait_for_timeout(600)
            ll = op.evaluate("[getComputedStyle(document.getElementById('ix-bar')).backdropFilter, document.documentElement.style.getPropertyValue('--ix-gf')]")
            check('P62 Liquid with Only Over Photos (the default): it bends on the start page (the widgets read the Liquid filter) but not on a page of text (1.68.4)',
                  'url(' in lh[0] and 'url(' not in ll[0] and ll[1] == 'blur(0px)', (lh, ll))
        POP = "(() => { const e = document.getElementById('ix-pop'); return e ? getComputedStyle(e).backdropFilter || getComputedStyle(e).webkitBackdropFilter || 'none' : null; })()"
        pops = []
        for on in (0, 1):
            s.php("hub_settings_update(function ($x) { $x['glassFx'] = ['wpop' => %d]; return $x; });" % on)
            op.goto(s.base + '/web/links/'); wait_js(op, "!!document.querySelector('#ix-bar [data-ix=account]') && !!(window.HUB && HUB.isAdmin())", 20000)
            op.click('#ix-bar [data-ix=account]'); until(lambda: op.evaluate(POP) is not None, 5000); op.wait_for_timeout(300); pops.append(op.evaluate(POP)); op.keyboard.press('Escape')
        check('P63 Where > Menus and Pop-ups: off, the Edit menu is as before; on, it is glass (at least 14 px frost so it stays readable) (1.68.4)', pops[0] in ('none', '') and 'blur(14px)' in pops[1], pops)
        s.php("hub_settings_update(function ($x) { $x['glassFx'] = []; return $x; });")
        op.goto(s.base + '/web/settings/#glass'); wait_js(op, "!!document.getElementById('ix-gx-rim') && !!document.querySelector('.ix-gpv')", 20000)
        op.click('[data-seg=gtone] [data-v="1"]')
        op.evaluate("(() => { const r = document.getElementById('ix-gx-rim'); r.value = 80; r.dispatchEvent(new Event('input', {bubbles: true})); })()"); op.wait_for_timeout(300)
        tv = op.evaluate("[document.documentElement.style.getPropertyValue('--ix-gtc'), document.documentElement.style.getPropertyValue('--ix-grim'), getComputedStyle(document.querySelector('.ix-gpvw')).backgroundColor]")
        op.click('#ix-save'); until(lambda: '"rim":80' in s.php("echo json_encode(hub_settings()['glassFx']);"), 8000)
        kept2 = s.php("echo json_encode(hub_settings()['glassFx']);").strip()
        check('P64 the Glass tab: Tone Light and Rim Light change the glass and the live preview at once, Save keeps them (1.68.4)',
              tv[0] == '#f4f4f1' and tv[1] == '0.8' and json.loads(kept2) == {'tone': 1, 'rim': 80} and ('0.956' in tv[2] or tv[2].startswith('rgba(244')), (tv, kept2))
        s.php("hub_settings_update(function ($x) { $x['glassFx'] = []; $x['glass'] = false; $x['homeBar'] = false; return $x; });")
        op.context.close()
        # ---- (1.82.1) first-use tips: one note per visit, remembered on the device, Skip Tips turns them off, Features brings them back ----
        tc = b.new_context(viewport={'width': 1440, 'height': 900}); tc.add_init_script("Object.defineProperty(navigator, 'webdriver', { get: () => false })")
        tpg = tc.new_page(); page_errors(tpg, errs); browser_login(tpg, s.base)
        tpg.goto(s.base + '/web/links/'); wait_js(tpg, "document.querySelectorAll('.cat').length > 0", 20000)
        tpg.evaluate("localStorage.removeItem('ix-tips')"); tpg.reload()
        t1 = until(lambda: tpg.evaluate("(document.getElementById('ix-ftip') || {}).textContent || ''"), 9000)
        tpg.evaluate("document.querySelector('#ix-ftip [data-ix-tip=ok]').click()")
        gone = until(lambda: tpg.evaluate("!document.getElementById('ix-ftip')"), 3000); seen1 = tpg.evaluate("localStorage.getItem('ix-tips')")
        tpg.reload(); t2 = until(lambda: tpg.evaluate("(document.getElementById('ix-ftip') || {}).textContent || ''"), 9000)
        tpg.evaluate("document.querySelector('#ix-ftip [data-ix-tip=off]').click()"); off_s = tpg.evaluate("localStorage.getItem('ix-tips')")
        tpg.reload(); until(lambda: tpg.evaluate('performance.now()') > 4500, 8000, 250); none = tpg.evaluate("!document.getElementById('ix-ftip')")
        tpg.evaluate("window.__ixShell.tips.reset()"); tpg.reload(); t3 = until(lambda: tpg.evaluate("(document.getElementById('ix-ftip') || {}).textContent || ''"), 9000)
        arrow = tpg.evaluate("(() => { const e = document.getElementById('ix-ftip'); return e ? [/below|above/.test(e.className), getComputedStyle(e, '::after').content, e.style.getPropertyValue('--ix-ax')] : null; })()")
        tip_l = tpg.evaluate("(document.querySelector('#ix-ftip .ftl') || {}).textContent || ''")
        # ---- (1.82.5) hover hints: a sentence in the tooltip bubble with a pointer, drawn inside an open dialog; Features turns them off ----
        tpg.evaluate("localStorage.removeItem('ix-hints')"); tpg.reload(); wait_js(tpg, "document.querySelectorAll('.cat').length > 0", 20000)
        tpg.evaluate("document.getElementById('settingsBtn').click()"); tpg.wait_for_selector('#setDlg[open]')
        until(lambda: tpg.evaluate("!!document.querySelector(':is(.ix-srow,.ix-rcw)[data-hint]')"), 4000)
        for _try in range(3):   # the dialog moves focus to its first field as it opens, which clears a hint: point again if so
            tpg.mouse.move(5, 5); tpg.hover(':is(.ix-srow,.ix-rcw):has(#sVisits) label')
            hint = until(lambda: tpg.evaluate("(() => { const t = document.getElementById('ix-ebtip'); return t && t.className.includes('hint') && t.closest('dialog') ? [t.textContent, getComputedStyle(t, '::after').content, t.getBoundingClientRect().width <= 281] : null; })()"), 1500)
            if hint: break
        card_h = tpg.evaluate("(() => { const t = document.getElementById('ix-ebtip'); return t ? [!!t.querySelector('b.hh'), (t.querySelector('.hf') || {}).textContent || '', t.querySelector('.hp') ? t.querySelector('.hp').textContent : ''] : null; })()")
        warn_h = None
        for _try in range(3):
            tpg.mouse.move(5, 5); tpg.hover(':is(.ix-srow,.ix-rcw):has(#sWebIcons) label')
            warn_h = until(lambda: tpg.evaluate("(() => { const t = document.getElementById('ix-ebtip'); return t && t.classList.contains('k-warn') ? [(t.querySelector('.hl') || {}).textContent, (t.querySelector('.hf') || {}).textContent || ''] : null; })()"), 1500)
            if warn_h: break
        dbg_h = tpg.evaluate("(() => { const t = document.getElementById('ix-ebtip'); const r = document.querySelector(':is(.ix-srow,.ix-rcw):has(#sVisits)'); return [t ? [t.className, t.parentNode.tagName] : null, r ? r.hasAttribute('data-hint') : 'no row', document.querySelectorAll('[data-hint]').length]; })()")
        tpg.evaluate("localStorage.setItem('ix-hints', JSON.stringify({off: 1}))"); tpg.mouse.move(5, 5); tpg.hover(':is(.ix-srow,.ix-rcw):has(#sHost) label')
        until(lambda: tpg.evaluate('performance.now()') > 0, 500, 100)
        gone_h = until(lambda: tpg.evaluate("!document.getElementById('ix-ebtip')"), 2000)
        tc.close()
        check('P85 (1.82.5) a hover hint shows a sentence in a bubble with a pointer inside the open dialog, and Hover Hints off stops it; a first-use tip has a pointer too',
              bool(hint) and 'counts' in hint[0].lower() and hint[1] != 'none' and hint[2] and gone_h and bool(arrow) and arrow[0] and arrow[1] != 'none', (hint, gone_h, arrow, dbg_h))
        check('P88 (1.82.9) a hover hint is a small card: the setting name in bold, the sentence, and (for a switch) what it is now; a caution hint says Heads Up and has its own edge; a first-use tip wears the same card with a Quick Tip label',
              bool(card_h) and card_h[0] and card_h[1] in ('On now', 'Off now') and 'counts' in card_h[2].lower() and bool(warn_h) and warn_h[0] == 'Heads up' and warn_h[1] in ('On now', 'Off now') and tip_l == 'Quick Tip', (card_h, warn_h, tip_l))
        # ---- (1.82.6) six more Home widgets: Most Used Links, Focus Timer, Habit Streaks, Search, Year Progress, Converter ----
        mc = b.new_context(viewport={'width': 1440, 'height': 900}); mc.add_init_script("try{sessionStorage.setItem('hl-welcomed','1');localStorage.setItem('ix-seen-ver','9.9.9');localStorage.setItem('ix-tips',JSON.stringify({off:1}))}catch(e){}")
        mp = mc.new_page(); page_errors(mp, errs); browser_login(mp, s.base)
        mp.goto(s.base + '/web/home/'); wait_js(mp, "!!document.getElementById('wDock') && !!document.querySelector('#ix-ebar, #editBtn, .corner')", 20000)
        mp.evaluate("document.getElementById('editBtn') && document.getElementById('editBtn').click()")
        mp.click('#ix-ebar [data-tip="Widgets"]'); mp.wait_for_selector('#widgetsSheet[open]', timeout=5000)
        folds = mp.evaluate("[...document.querySelectorAll('.wfold')].map(d => d.open)")   # the three long parts start folded
        ids = ['most', 'focus', 'habits', 'search', 'year', 'convert']
        for i in ids: mp.check('#wList [data-wl=%s]' % i)
        mp.click('#saveWidgets'); until(lambda: not mp.evaluate("document.getElementById('widgetsSheet').open"), 10000)
        mp.click('#ix-ebar [data-ix-done]'); until(lambda: mp.evaluate("document.querySelectorAll('#wDock [data-w]').length") >= 11, 10000)
        have = mp.evaluate("[...document.querySelectorAll('#wDock [data-w]')].map(x => x.dataset.w)")
        # Year Progress: a percentage and three bars
        mp.click('#wDock [data-w=year]'); mp.wait_for_selector('#wBody .wbar', timeout=5000)
        yr = mp.evaluate("[document.querySelectorAll('#wBody .wbar').length, /^\\d+%$/.test(document.querySelector('#wBody .wbarr b').textContent)]")
        # Converter: 1 km is 0.62137 miles, 100 C is 212 F, a change of group picks new units
        mp.click('#wDock [data-w=convert]'); mp.wait_for_selector('#wCvVal', timeout=5000)
        mp.fill('#wCvVal', '10'); c1 = mp.inner_text('#wCvOut')
        mp.select_option('#wCvCat', 'Temperature'); mp.fill('#wCvVal', '100'); mp.select_option('#wCvFrom', 'c'); mp.select_option('#wCvTo', 'f'); c2 = mp.inner_text('#wCvOut')
        # Habit Streaks: add two habits, tick one, the card says 1 of 2, and it is still there after a reload
        mp.click('#wDock [data-w=habits]'); mp.wait_for_selector('#wHab', timeout=5000)
        mp.fill('#wHab', 'Read'); mp.keyboard.press('Enter'); until(lambda: mp.evaluate("document.querySelectorAll('.whab').length") == 1, 3000)
        mp.fill('#wHab', 'Walk'); mp.keyboard.press('Enter'); until(lambda: mp.evaluate("document.querySelectorAll('.whab').length") == 2, 3000)
        mp.click('[data-hab]:first-of-type >> nth=0'); until(lambda: mp.evaluate("document.querySelectorAll('.wtick[aria-pressed=true]').length") == 1, 3000)
        h1 = mp.evaluate("[document.querySelector('.whab .wr-t').textContent, document.getElementById('wHab') ? document.getElementById('wHab').value : 'gone']")
        mp.reload(wait_until='domcontentloaded'); until(lambda: mp.evaluate("document.querySelectorAll('#wDock [data-w]').length") >= 11, 10000)
        mp.click('#wDock [data-w=habits]'); mp.wait_for_selector('.whab', timeout=5000)
        h2 = mp.evaluate("[document.querySelectorAll('.whab').length, document.querySelectorAll('.wtick[aria-pressed=true]').length]")
        # Focus Timer: starts, counts down, pauses; the choice of length is kept
        mp.click('#wDock [data-w=focus]'); mp.wait_for_selector('#wFocusT', timeout=5000)
        f0 = mp.inner_text('#wFocusT'); mp.click('#wFocusGo'); until(lambda: mp.inner_text('#wFocusT') != f0, 4000)
        f1 = mp.inner_text('#wFocusT'); mp.click('#wFocusGo'); f2 = mp.inner_text('#wFocusGo'); st = mp.evaluate("JSON.parse(localStorage.getItem('hub-focus')).end")
        mp.click('[data-fmode=short]'); f3 = mp.inner_text('#wFocusT')
        # Search: nothing is sent until Enter; Enter opens a new tab on the chosen site
        mp.click('#wDock [data-w=search]'); mp.wait_for_selector('#wSq', timeout=5000)
        asked = []; mp.context.on('request', lambda r: asked.append(r.url) if urlparse(r.url).hostname == 'duckduckgo.com' else None)
        mp.fill('#wSq', 'homebase hub'); quiet = not asked
        with mp.context.expect_page(timeout=20000) as np2:
            mp.keyboard.press('Enter')
        until(lambda: np2.value.url not in ('', 'about:blank'), 10000)   # WebKit reports an empty address until the new tab has started loading
        # (1.86.14) on a busy WebKit the address can stay empty longer still: then the new tab's own request to the search engine is the proof
        srch = np2.value.url if np2.value.url not in ('', 'about:blank') else next((u for u in asked if 'q=homebase' in u), ''); np2.value.close()
        # Most Used Links: the links with visits, never an invented one
        mp.click('#wDock [data-w=most]'); mp.wait_for_selector('#wBody .wlist, #wBody .wmsg', timeout=8000)
        mu = mp.evaluate("document.querySelector('#wBody').textContent.trim().length > 0")
        mc.close()
        check('P86 (1.82.6) six more Home widgets work: Year Progress shows percentages and bars; Converter turns 10 km into miles and 100 C into 212 F; Habit Streaks keeps habits and ticks after a reload; Focus Timer counts down, pauses and switches length; Search sends nothing until Enter and then opens the search in a new tab; Most Used Links opens',
              folds == [False, False, False] and all(i in have for i in ids) and yr == [3, True] and c1.startswith('6.2137') and c2.startswith('212') and h1[0] == '1 day' and h1[1] == '' and h2 == [2, 1]
              and f0 == '25:00' and f1 != f0 and f2 == 'Start' and st == 0 and f3 == '05:00' and quiet and urlparse(srch).hostname == 'duckduckgo.com' and any('q=homebase' in u for u in asked) and mu, (folds, have, yr, c1, c2, h1, h2, f0, f1, f2, st, f3, quiet, srch, asked, mu))
        check('P84 (1.82.1) a first-use tip shows once per visit, Got It remembers it (the next visit shows the next tip), Skip Tips stops them, and Show All Tips Again brings them back',
              bool(t1) and gone and '"seen":["' in seen1 and bool(t2) and t2 != t1 and '"off":1' in off_s and none and t3 == t1, (t1, gone, seen1, t2, off_s, none, t3))
        # ---- (1.68.5) Where > Settings Windows: the page shows through a glass window (a light layer behind it, 55% of its own colour) ----
        s.php("hub_settings_update(function ($x) { $x['glassFx'] = ['wwin' => 1, 'frost' => 0, 'tint' => 10]; return $x; });")
        wp = b.new_context(viewport={'width': 1440, 'height': 900}).new_page(); page_errors(wp, errs); browser_login(wp, s.base)
        wp.goto(s.base + '/web/links/'); wait_js(wp, "document.querySelectorAll('.cat').length > 0 && document.documentElement.hasAttribute('data-ix-gwin')", 20000)
        wp.evaluate("document.getElementById('settingsBtn').click()"); wp.wait_for_selector('#setDlg[open]'); wp.wait_for_timeout(400)
        WIN = """(() => { const d = document.getElementById('setDlg'), a = c => { const m = c.match(/[\\d.]+/g) || []; return m.length > 3 ? +m[3] : 1; };
            const st = getComputedStyle(d); return [a(st.backgroundColor), (st.backdropFilter || st.webkitBackdropFilter || ''), a(getComputedStyle(d, '::backdrop').backgroundColor)]; })()"""
        wg = wp.evaluate(WIN); wp.keyboard.press('Escape')
        s.php("hub_settings_update(function ($x) { $x['glassFx'] = []; return $x; });")
        wp.goto(s.base + '/web/links/'); wait_js(wp, "document.querySelectorAll('.cat').length > 0", 20000)
        wp.evaluate("document.getElementById('settingsBtn').click()"); wp.wait_for_selector('#setDlg[open]'); wp.wait_for_timeout(400)
        wn = wp.evaluate(WIN); wp.context.close()
        check('P65 Where > Settings Windows: the window is see-through glass (1.87.3: 78% of its own colour, 36 px frost) over a light layer, so the page shows through; off, windows are as before (1.68.5)',
              0.7 < wg[0] < 0.85 and 'blur(36px)' in wg[1] and wg[2] <= 0.2 and wn[0] > 0.95 and wn[2] >= 0.4, (wg, wn))
        # ---- (1.69.0) the Stepper (React Bits' Stepper, shell.js): Restore, Start Over, the passphrase, New Site Setup and the Home Tour ----
        sp = b.new_context(viewport={'width': 1280, 'height': 900}).new_page(); page_errors(sp, errs); browser_login(sp, s.base)
        sp.goto(s.base + '/web/settings/#backup/restore'); wait_js(sp, "!!document.querySelector('#ix-imfile')", 20000)
        bk = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'stepper-links.json')
        open(bk, 'w').write(json.dumps({'format': 'bookmarks-backup', 'version': 2, 'data': {'settings': {}, 'tabs': [{'id': 'rs1', 'title': 'From Backup', 'categories': [{'id': 'rc1', 'title': 'Saved', 'col': 0, 'links': [{'title': 'Restored Site', 'url': 'https://restored.example.com'}]}]}]}}))
        sp.set_input_files('#ix-imfile', bk); wait_js(sp, "!!document.querySelector('#ix-impx [data-r=links]') && document.getElementById('ix-rsok').offsetParent !== null", 10000)
        before = 'From Backup' in json.dumps(s.req(s.base + '/web/links/api.php?action=get'))
        sp.click('#ix-rsok'); until(lambda: 'From Backup' in json.dumps(s.req(s.base + '/web/links/api.php?action=get')), 15000)
        os.remove(bk)
        check('P66 Restore: choosing a backup file only shows what is inside; Restore brings it back (1.89.0)', not before and 'From Backup' in json.dumps(s.req(s.base + '/web/links/api.php?action=get')), before)
        sp.wait_for_timeout(1500)   # the page reloads after a restore
        sp.goto(s.base + '/web/settings/#backup/start-over'); wait_js(sp, "!!document.querySelector('#ix-rsst .ix-st-track')", 20000)
        so = [sp.evaluate("[document.querySelectorAll('#ix-rsst .ix-st-seg').length, !!document.getElementById('ix-rsgo'), document.querySelector('#ix-rsst .ix-st-seg[data-n=\"3\"]').disabled]")]
        sp.click('#ix-rsst .ix-st-next'); sp.wait_for_timeout(300)
        so.append(sp.evaluate("[!!document.querySelector('#ix-rsst .ix-st-seg[data-n=\"1\"] .ix-st-badge svg'), document.querySelector('#ix-rsst .ix-st-seg[data-n=\"2\"]').getAttribute('aria-current')]"))
        sp.click('#ix-rsst .ix-st-next'); sp.wait_for_selector('#ix-rsgo'); sp.fill('#ix-rsc', 'erase'); sp.click('#ix-rsgo'); sp.wait_for_timeout(300)
        so.append(sp.inner_text('#ix-rse'))
        # (1.75.0) messages: cards in the bottom right corner, the same message once, a bell for what went away unseen, a list behind it
        pg.goto(s.base + '/web/settings/'); wait_js(pg, "!!window.HUB && !!HUB.toast && !!document.querySelector('.ix-subt')", 20000)
        pg.evaluate("HUB.toast('First note'); HUB.toast('Second note', true); HUB.toast('First note')")
        pg.wait_for_timeout(400)
        nc = pg.evaluate("(() => { const t = document.getElementById('ix-toast'), r = t.getBoundingClientRect(); return [t.querySelectorAll('.ix-nc').length, Math.round(innerWidth - r.right), Math.round(innerHeight - r.bottom), !!t.querySelector('.ix-nc.bad')]; })()")
        check('P70 messages are cards in the bottom right corner, and the same message twice is one card', nc[0] == 2 and nc[1] <= 24 and nc[2] <= 24 and nc[3], nc)
        pg.click('#ix-toast .ix-nc >> nth=0 >> .ix-nx'); pg.click('#ix-toast .ix-nc >> nth=0 >> .ix-nx')
        wait_js(pg, "!document.querySelector('#ix-toast .ix-nc')", 12000)
        pg.mouse.move(5, 5)   # a card that appears under a resting pointer is held (hover keeps it), so the pointer goes away first
        pg.evaluate("HUB.toast('Quiet note')"); wait_js(pg, "!document.querySelector('#ix-toast .ix-nc')", 9000)
        wait_js(pg, "!!document.querySelector('#ix-bell') && !document.querySelector('#ix-bell').hidden", 5000)
        pg.click('#ix-bell'); pg.wait_for_selector('#ix-nlist .ix-nc')
        lst = pg.evaluate("[...document.querySelectorAll('#ix-nlist .ix-nm')].map(e => e.textContent)")
        al = pg.evaluate("(() => { const l = document.getElementById('ix-nlist'), a = l.querySelector('.ix-nla'), q = [...l.querySelectorAll('.ix-nc small')].map(e => e.textContent), n = l.querySelector('.ix-nc.new'); return { chips: [...a.querySelectorAll('button:not([hidden])')].map(b => !!b.querySelector('svg') && b.textContent.trim()), where: q, edge: n ? getComputedStyle(n).boxShadow : 'none' }; })()")
        check('P71a1 (1.84.5) Alerts: Clear, Logs and Shortcuts are chips with an icon under the title; a message says "Links", not "Links > Links"; a new message has no coloured edge',
              al['chips'] == ['Clear', 'Logs', 'Shortcuts'] and not any(re.match(r'^(.+) › \1 ·', w, re.I) for w in al['where']) and al['edge'] == 'none', al)
        pg.evaluate("for (let i = 0; i < 35; i++) HUB.toast('Fill ' + i)"); pg.evaluate("document.getElementById('ix-bell').click()"); pg.keyboard.press('Escape'); pg.mouse.click(5, 300)
        pg.evaluate("HUB.toast('After a full history')"); pg.wait_for_selector('#ix-bell b', timeout=3000)
        check('P71a2 (1.80.6) the bell still shows its dot when the message history is already full (30 kept)', pg.evaluate("!!document.querySelector('#ix-bell b')"))
        # (1.80.6) Info says what it did: saving its settings shows a message that names what changed
        pg.goto(s.base + '/web/info/'); wait_js(pg, "!!document.getElementById('ix-q')", 20000)
        pg.evaluate("openSettings(); document.getElementById('gin').value = 'Info Notes Check'; document.getElementById('setsave').click()")
        got = until(lambda: pg.evaluate("[...document.querySelectorAll('#ix-toast .ix-nc, #ix-toast')].some(e => e.textContent.includes('Info settings saved: Page Title'))"), 8000)
        check('P71e (1.80.6) saving Info settings shows an alert that names Page Title', got)
        tg = pg.evaluate("getComputedStyle(document.querySelector('#tabs')).columnGap")
        pg.goto(s.base + '/web/links/'); wait_js(pg, "!!document.querySelector('#tabs .tab')", 20000)
        tg2 = pg.evaluate("getComputedStyle(document.querySelector('#tabs')).columnGap")
        check('P71f (1.80.7) the tab names in Links and Info sit 24 px apart (was 20 in 1.80.8)', tg == '24px' and tg2 == '24px', [tg, tg2])
        pg.goto(s.base + '/web/cards/'); wait_js(pg, "!!document.getElementById('fav')", 20000)
        dl = pg.evaluate("(() => { document.documentElement.setAttribute('data-theme', 'light'); const d = document.createElement('i'); d.className = 'dot'; document.body.appendChild(d); const a = getComputedStyle(d).getPropertyValue('--tl').trim(); document.documentElement.setAttribute('data-theme', 'dark'); const b = getComputedStyle(d).getPropertyValue('--tl').trim(); d.remove(); return [a, b]; })()")
        check('P71g (1.80.7) in light mode the Cards holder dots are as bright as in dark mode (52% light, not the 26% text shade)', dl[0] == '52%' and dl[1] != '52%', dl)
        pg.goto(s.base + '/web/links/'); wait_js(pg, "!!document.querySelector('#tabs .tab') && !!document.getElementById('ix-bell')", 20000)
        pg.evaluate("HUB.toast('Ring check')")
        ring = until(lambda: pg.evaluate("getComputedStyle(document.querySelector('#ix-bell svg')).animationName") == 'ix-ring', 3000)
        check('P72b (1.80.7) the bell rings when a new message arrives', ring)
        bk = pg.evaluate("(() => { const b = document.querySelector('.ix-ib.ix-bk'); return !!b; })()")
        if bk:
            pg.hover('.ix-ib.ix-bk'); drop = until(lambda: pg.evaluate("getComputedStyle(document.querySelector('.ix-ib.ix-bk svg')).animationName") == 'ix-drop', 3000)
            check('P72c (1.80.7) the arrow on the Backup button drops in when pointed at', drop)
        pg.evaluate("HUB.toast('Dot check')"); pg.wait_for_selector('#ix-bell b', timeout=3000)
        pg.evaluate("document.querySelector('#ix-toast .ix-nx').click()"); wait_js(pg, "!document.querySelector('#ix-toast .ix-nc')", 12000)
        check('P71a (1.80.5) a new message puts a dot on the bell at once, and closing the message does not take the dot away', pg.evaluate("!!document.querySelector('#ix-bell b') && !document.querySelector('#ix-bell').classList.contains('ix-quiet')"))
        pg.goto(s.base + '/web/links/'); wait_js(pg, "!!document.getElementById('colorsBtn')", 20000)
        pg.evaluate("document.getElementById('colorsBtn').click()"); wait_js(pg, "document.getElementById('colorDlg').open", 5000)
        rows = pg.evaluate("[...document.querySelectorAll('#darkColors4 .ix-rcw')].map(r => [Math.round(r.getBoundingClientRect().height), getComputedStyle(r).display])")
        check('P71c (1.80.6) the Colors window lists its category colours in tidy rows (the alert tile style no longer reaches them)', len(rows) == 4 and all(r[0] < 70 and r[1] == 'flex' for r in rows), rows)
        pg.mouse.move(2, 2); pg.hover('#colorDlg .actions .btn:not(.primary):not(.left)')
        sw = until(lambda: pg.evaluate("(() => { const b = document.querySelector('#colorDlg .actions .btn:not(.primary):not(.left)'), m = /matrix\\(1, 0, 0, 1, (-?[0-9.]+), 0\\)/.exec(getComputedStyle(b, '::before').transform); return !!m && +m[1] > -2 && getComputedStyle(b, '::after').content === 'none'; })()"), 8000)
        check('P71d (1.80.6) a window button fills in from the left on hover, and the old diagonal fill from the lower right is gone', sw)
        pg.keyboard.press('Escape'); pg.goto(s.base + '/web/info/'); wait_js(pg, "!!document.getElementById('ix-q')", 20000)
        check('P71 a message that went away unseen is kept behind the bell, newest first', lst[0] == 'Quiet note' and 'Second note' in lst and 'First note' in lst, lst)
        pg.mouse.click(5, 300); wait_js(pg, "!document.getElementById('ix-nlist')", 5000)
        gone = pg.evaluate("!document.getElementById('ix-nlist') && !!document.getElementById('ix-bell')")
        pg.click('#ix-bell'); pg.wait_for_selector('#ix-nlist .ix-nc')
        check('P71b (1.79.9) a press anywhere outside the messages list puts it back to the bell (the bell itself still toggles it), and the list has an Open Logs button', gone and pg.evaluate("!!document.getElementById('ix-nlist') && !!document.querySelector('#ix-nlist [data-logs]')"), gone)
        s.php("require_once HUB_CORE . '/lib/notify.php'; nt_update(function (&$d) { $d['token'] = $d['chat'] = ''; });")
        pg.click('#ix-nlist [data-clear]')
        check('P72 Clear empties the list; the bell stays on the page (quiet, no number) so messages can be read again later (1.77.2)', pg.evaluate("!document.getElementById('ix-nlist') && !!document.getElementById('ix-bell') && !document.getElementById('ix-bell').hidden && !document.querySelector('#ix-bell b')"))
        check('P67 Start Over is a Stepper: three steps, a step ahead cannot be clicked, a done step shows a tick, Erase Everything only on the last step and it asks for ERASE (1.69.0)',
              so[0] == [3, False, True] and so[1] == [True, 'step'] and 'Type ERASE' in so[2], so)
        why = browser_encrypt_on(sp, s.base, 'stepper passphrase 1')
        sp.wait_for_selector('#ix-ermk', state='visible'); sp.click('#ix-ermk')   # (1.69.0) the recovery key is made on a click (slow work)
        rc = until(lambda: sp.evaluate("(document.getElementById('ix-rcode') || {}).value || ''"), 30000)
        rk = sp.evaluate("[(document.getElementById('ix-rcode') || {}).value || '', !document.getElementById('ix-rcode').closest('.ix-st-pane').hidden]")
        check('P68 the first passphrase is a Stepper: it is set on step 2; step 3 makes the recovery key on a click and shows it (1.69.0)', not why and rk[0] and rk[1], (why, rk))
        # ---- (1.69.1) the link field (Uiverse itchy-dodo-49, shell.js linkField): a label in front, the field, a copy icon (COPY, then COPIED) ----
        CLIP = "(() => { window.__cp = null; const w = t => { window.__cp = t; return Promise.resolve(); }; try { navigator.clipboard.writeText = w; } catch (e) {} if (!navigator.clipboard || navigator.clipboard.writeText !== w) Object.defineProperty(navigator, 'clipboard', { value: { writeText: w }, configurable: true }); })()"
        rf = sp.evaluate("(() => { const i = document.getElementById('ix-rcode'), f = i.closest('.ix-uf'); return [f.querySelector('.ix-uf-px').textContent, i.readOnly, !!f.querySelector('#ix-ercopy.ix-uf-cp')]; })()")
        sp.evaluate(CLIP); sp.click('#ix-ercopy'); sp.wait_for_timeout(150)
        rf += sp.evaluate("[window.__cp === document.getElementById('ix-rcode').value, document.querySelector('#ix-ercopy .ix-uf-tip').textContent, document.getElementById('ix-ercopy').classList.contains('done')]")
        check('P70 the recovery key sits in the link field: "Key" in front, read-only, and its copy icon copies the key and says COPIED (1.69.1)', rf == ['Key', True, True, True, 'COPIED', True], rf)
        sp.goto(s.base + '/web/settings/#notifications/schedule'); wait_js(sp, "!!document.getElementById('nt-url')", 20000); sp.evaluate(CLIP)
        sp.wait_for_selector('#nt-url', state='visible')   # its address opens the lines
        tg = sp.evaluate("['nt-cmd', 'nt-url'].map(id => { const i = document.getElementById(id); return [i.closest('.ix-uf').querySelector('.ix-uf-px').textContent, i.value]; })")
        sp.locator('#nt-url').locator('xpath=..').locator('.ix-uf-cp').click(); sp.wait_for_timeout(150); cp = sp.evaluate('window.__cp') or ''
        check('P71 Notifications > Schedule: the two cron lines are link fields ("Cron", "curl"); the key in the address shows as dots, and Copy gives the whole curl line with the real key (1.69.1)',
              tg[0][0] == 'Cron' and 'cron.php' in tg[0][1] and tg[1][0] == 'curl' and 'key=•••••' in tg[1][1] and cp.startswith('curl -s "http') and 'key=' in cp and '•' not in cp and cp.endswith('"'), (tg, len(cp)))
        draw = sp.evaluate("(() => { const b = document.querySelector('#nt-url').parentElement.querySelector('.ix-uf-cp'); const s = b.querySelector('svg'); return [b.classList.contains('done'), s.classList.contains('ix-draw'), getComputedStyle(s.querySelector('path')).animationName]; })()")
        check('P72a (1.80.7) after Copy the icon becomes a check that draws itself (and goes back to the copy icon later)', draw[0] and draw[1] and draw[2] == 'ix-draw', draw)
        s.php("require_once HUB_CORE . '/lib/notify.php'; nt_update(function (&$d) { $d['token'] = '1:x'; $d['chat'] = '42'; });")   # what only the bot does shows once it is connected
        sp.goto('about:blank'); sp.goto(s.base + '/web/settings/#notifications/ask'); sp.wait_for_selector('.ix-cmdc', state='visible'); sp.evaluate(CLIP)
        sp.click('.ix-cmdc >> nth=4'); wait_js(sp, "window.__cp !== null && !!document.querySelector('.ix-cmdc.ok')", 5000)
        cm = sp.evaluate("[window.__cp, document.querySelectorAll('.ix-cmdc.ok').length, document.querySelectorAll('button.ix-cmdc').length, [...document.querySelectorAll('.ix-cmds h4')].map(e => e.textContent), [...document.querySelectorAll('.ix-cmdc small')].every(e => e.textContent.length > 8)]")
        check('P71b Notifications > What You Can Ask: the 8 commands are buttons in two groups, each says what it does, and a click copies it and shows a check (1.89.0)', cm == ['/add Netflix 649 monthly 5 Nov', 1, 8, ['See What Is Coming', 'Get Things Done'], True], cm)
        sp.goto(s.base + '/web/links/'); wait_js(sp, "document.querySelectorAll('.cat').length > 0", 20000); sp.evaluate(CLIP)
        sp.evaluate("document.querySelector('[data-hub=toggle]').click()"); sp.wait_for_selector('body.editing', timeout=10000)
        sp.evaluate("document.querySelector('.cat .ctrl .ib[aria-label=\\'Edit Link\\']').click()"); sp.wait_for_selector('#linkDlg[open]')   # its buttons show on hover
        lk = [sp.evaluate("[document.querySelector('#linkDlg .ix-uf-px').textContent, document.getElementById('lUrl').value]")]
        sp.fill('#lUrl', 'http://Plain.example.com/a'); lk.append(sp.evaluate("[document.querySelector('#linkDlg .ix-uf-px').textContent, document.getElementById('lUrl').value]"))
        sp.click('#linkDlg .ix-uf-px'); sp.click('#linkDlg .ix-uf-cp'); sp.wait_for_timeout(150)
        lk.append(sp.evaluate("[document.querySelector('#linkDlg .ix-uf-px').textContent, window.__cp, document.querySelector('#linkDlg .ix-uf-tip').textContent]"))
        sp.fill('#lUrl', 'mailto:me@example.com'); lk.append(sp.evaluate("getComputedStyle(document.querySelector('#linkDlg .ix-uf-px')).display"))
        sp.fill('#lUrl', 'https://Plain.example.com/a'); sp.fill('#lTitle', 'Plain'); sp.click('#linkSave')
        saved = until(lambda: [l.get('url') for t in s.req(s.base + '/web/links/api.php?action=get').get('data', {}).get('tabs', []) for c in t.get('categories', []) for l in c.get('links', []) if l.get('title') == 'Plain'], 10000)
        check('P73 Links > Edit Link: the Address field has https:// in front (a tap gives http://), a typed http:// moves into it, another scheme hides it, Copy gives the whole address, and Save keeps the whole address (1.69.1)',
              lk[0][0] == 'https://' and lk[0][1] and not lk[0][1].startswith('http') and lk[1] == ['http://', 'Plain.example.com/a'] and lk[2] == ['https://', 'https://Plain.example.com/a', 'COPIED'] and lk[3] == 'none' and saved == ['https://Plain.example.com/a'], (lk, saved))
        sp.evaluate("document.querySelector('.cat .ctrl .ib[aria-label=\\'Edit Link\\']').click()"); sp.wait_for_selector('#linkDlg[open]')
        sp.evaluate("document.getElementById('lOptExtra').open = true")
        xs = sp.evaluate("(() => { const t = document.getElementById('lExtra'), c = getComputedStyle(t); return [c.borderRadius, c.paddingLeft, parseFloat(c.minHeight) >= 90, t.getAttribute('placeholder').split('\\n').length, document.querySelector('#lOptExtra .hint').textContent.includes('label | URL')]; })()")
        check('P74 (1.80.9) the Extra Links box looks like the other fields (rounded, padded, taller) and shows two example lines', xs[0] == '12px' and xs[1] == '13px' and xs[2] and xs[3] == 2 and xs[4], xs)
        sp.route('**/icons/t.png', lambda r: r.fulfill(status=200, content_type='image/png', body=__import__('base64').b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==')))
        sp.evaluate("document.getElementById('lOptIcon').open = true"); sp.fill('#lUrl', 'https://github.com/a/b'); sp.fill('#lIcon', 'icons/t.png'); sp.dispatch_event('#lIcon', 'change')
        gi = sp.evaluate("(() => { const a = document.querySelector('#lIconPrev img'); document.documentElement.setAttribute('data-theme', 'dark'); return a ? [a.className, getComputedStyle(a).filter] : null; })()")
        sp.fill('#lUrl', 'https://example.com/'); sp.dispatch_event('#lIcon', 'change')
        until(lambda: sp.evaluate("(document.querySelector('#lIconPrev img') || {}).className === ''"), 3000)
        gn = sp.evaluate("(() => { const a = document.querySelector('#lIconPrev img'); return a ? a.className : null; })()")
        check('P75 (1.80.9) a GitHub link icon turns white on the dark theme and other icons are left alone', bool(gi) and gi[0] == 'inv' and 'invert' in gi[1] and gn == '', [gi, gn])
        sp.keyboard.press('Escape')
        # ---- (1.81.0) Links: Page Style, the address on hover, dark logos made visible, Most Used ----
        pg.goto(s.base + '/web/links/'); wait_js(pg, "document.querySelectorAll('.cat').length > 0", 20000)
        prev = pg.evaluate("fetch('/web/links/api.php?action=get', { credentials: 'same-origin' }).then(r => r.json()).then(j => j.data)")
        mine = {"tabs": [{"id": "main", "title": "Bookmarks", "categories": [{"id": "c0", "title": "Reading", "col": 0, "links": [{"title": "Wikipedia", "url": "https://wikipedia.example.com", "icon": "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyNCAyNCI+PHJlY3QgeD0iMyIgeT0iMyIgd2lkdGg9IjE4IiBoZWlnaHQ9IjE4IiByeD0iNCIgZmlsbD0iIzExMTExMSIvPjwvc3ZnPg=="}, {"title": "Keep Me", "url": "https://keep.example.com", "icon": "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyNCAyNCI+PHJlY3QgeD0iMyIgeT0iMyIgd2lkdGg9IjE4IiBoZWlnaHQ9IjE4IiByeD0iNCIgZmlsbD0iI2U1NDg0ZCIvPjwvc3ZnPg=="}, {"title": "Third", "url": "https://third.example.com"}]}]}]}
        s.req(s.base + '/web/links/api.php?action=save', json.dumps({'data': mine}).encode(), 'POST', hdr)
        pg.goto(s.base + '/web/links/'); wait_js(pg, "document.querySelectorAll('.row img').length > 1", 20000)
        pg.evaluate("document.getElementById('settingsBtn').click()"); pg.wait_for_selector('#setDlg[open]')
        ctl = pg.evaluate("['sStyle', 'sHost', 'sMost'].map(i => !!document.getElementById(i)).concat([!document.getElementById('sFixLogos'), document.documentElement.className.includes('lk-'), document.getElementById('sStyle').value])")
        check('P77 (1.81.0) Links Settings has Page Style (Refined at first), Show Site Address On Hover and Show Most Used; no switch for dark logos (always on)', ctl == [True, True, True, True, False, 'refined'], ctl)
        pg.select_option('#sStyle', 'panels'); pr = pg.evaluate("document.documentElement.classList.contains('lk-panels')")
        pg.select_option('#sStyle', 'classic'); cl = pg.evaluate("document.documentElement.classList.contains('lk-classic') && !document.documentElement.classList.contains('lk-panels')")
        pg.uncheck('#sHost'); nh = pg.evaluate("document.documentElement.classList.contains('lk-nohost')")
        check('P78 (1.81.0) the page shows the chosen style and the hover address switch at once, before saving', pr and cl and nh, [pr, cl, nh])
        pg.select_option('#sStyle', 'panels'); pg.check('#sHost')
        pg.evaluate("document.getElementById('setSave') ? document.getElementById('setSave').click() : [...document.querySelectorAll('#setDlg button')].find(b => /Save/.test(b.textContent)).click()")
        until(lambda: not pg.evaluate("document.getElementById('setDlg').open"), 4000)
        kept = pg.evaluate("[JSON.parse(localStorage.getItem('bm-look') || '{}').cls, document.documentElement.classList.contains('lk-panels'), !!document.querySelector('.row>a.main[data-host]'), getComputedStyle(document.querySelector('.cat'), '::before').height]")
        check('P79 (1.81.0) Panels is kept for the next visit (before the page paints), rows carry their site address, and a panel has its accent line', kept[0] == ['lk-panels'] and kept[1] and kept[2] and kept[3] == '3px', kept)
        # (1.82.8) a row with extra link buttons shows its address under the link (not on top of the first chip); a plain row keeps it beside the link
        hov = pg.evaluate("""(() => { const rows = [...document.querySelectorAll('.row')].filter(r => r.querySelector(':scope > a.main[data-host]'));
          const plain = rows.find(r => !r.querySelector(':scope > a.extra')) || rows[0], withx = rows[1] || rows[0], clone = withx.cloneNode(true);
          if (!clone.querySelector(':scope > a.extra')) { const x = document.createElement('a'); x.className = 'extra'; x.textContent = 'Github'; clone.querySelector(':scope > a.main').after(x); }
          withx.parentNode.insertBefore(clone, withx);
          const pos = r => { const cs = getComputedStyle(r.querySelector(':scope > a.main'), '::after'); return [parseFloat(cs.left), parseFloat(cs.top), cs.zIndex]; };
          const a = pos(plain), b = pos(clone); clone.remove(); return [a, b]; })()""")
        check('P87 (1.82.8) Links, hover address: on a row with extra link buttons it sits under the link (left 2px, above the next row), on a plain row it stays beside the link', hov[0][0] > 20 and hov[1][0] <= 3 and hov[1][1] > 10 and hov[1][2] == '6', hov)
        pg.evaluate("document.documentElement.setAttribute('data-theme', 'dark')")
        pg.evaluate("document.querySelectorAll('.row img')[1].src = 'data:image/svg+xml;base64,' + btoa('<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 24 24\"><rect x=\"3\" y=\"3\" width=\"18\" height=\"18\" rx=\"4\" fill=\"#fafafa\"/></svg>')")
        until(lambda: pg.evaluate("document.querySelectorAll('.row img')[1].className") == 'ainvl' and pg.evaluate("document.querySelectorAll('.row img')[0].className") == 'ainv', 6000)   # the second logo itself, not just any logo: WebKit loads the new picture a moment later
        dk = pg.evaluate("(() => { const im = [...document.querySelectorAll('.row img')]; return [im[0].className, getComputedStyle(im[0]).filter.includes('invert'), im[1].className]; })()")
        check('P80 (1.81.0) on the dark theme an all-black logo turns white; a white one gets the light-theme mark instead', dk[0] == 'ainv' and dk[1] and dk[2] == 'ainvl', dk)
        pg.evaluate("document.documentElement.setAttribute('data-theme', 'light')")
        until(lambda: pg.evaluate("getComputedStyle(document.querySelectorAll('.row img')[1]).filter.includes('brightness')"), 4000)
        lt = pg.evaluate("(() => { const im = [...document.querySelectorAll('.row img')]; return [im[1].className, getComputedStyle(im[1]).filter.includes('brightness')]; })()")
        check('P81 (1.81.0) on the light theme an all-white logo turns black', lt[0] == 'ainvl' and lt[1], lt)
        cc = pg.evaluate("(() => { document.documentElement.setAttribute('data-theme', 'dark'); const i = document.querySelectorAll('.row img')[1]; i.src = 'data:image/svg+xml;base64,' + btoa('<svg xmlns=\\\"http://www.w3.org/2000/svg\\\" viewBox=\\\"0 0 24 24\\\"><rect width=\\\"24\\\" height=\\\"24\\\" fill=\\\"#e5484d\\\"/></svg>'); return 1; })()")
        until(lambda: pg.evaluate("document.querySelectorAll('.row img')[1].className") == '', 3000)
        pg.evaluate("document.querySelectorAll('.row img')[1].src = 'data:image/svg+xml;base64,' + btoa(\"<svg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 24 24\'><rect width=\\'24\\' height=\\'24\\' fill=\\'#111111\\'/><rect x=\\'8\\' y=\\'8\\' width=\\'8\\' height=\\'8\\' fill=\\'#ffffff\\'/></svg>\")")
        until(lambda: pg.evaluate("document.querySelectorAll('.row img')[1].className") == 'ainvb', 3000)
        tl = pg.evaluate("(() => { const i = document.querySelectorAll('.row img')[1], c = getComputedStyle(i); return [i.className, c.filter, c.boxShadow !== 'none']; })()")
        check('P81c (1.81.0) a dark square logo with a light glyph is not turned white (that would wipe the glyph); it gets a light edge', tl[0] == 'ainvb' and tl[1] == 'none' and tl[2], tl)
        pg.evaluate("document.querySelectorAll('.row img')[1].src = 'data:image/svg+xml;base64,' + btoa(\"<svg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 24 24\'><rect width=\\'24\\' height=\\'24\\' fill=\\'#e5484d\\'/></svg>\")")
        until(lambda: pg.evaluate("document.querySelectorAll('.row img')[1].className") == '', 3000)
        check('P81b (1.81.0) a coloured logo is left alone', pg.evaluate("document.querySelectorAll('.row img')[1].className") == '', cc)
        pg.evaluate("document.documentElement.setAttribute('data-theme', 'dark')")
        nm = pg.evaluate("document.querySelectorAll('.most').length")
        us = pg.evaluate("""(async () => { const u = [...new Set([...document.querySelectorAll('.row>a.main[data-u]')].map(a => a.dataset.u))].slice(0, 3); let k = 0;
          for (const x of u) for (let i = 0; i < 1; i++) { const r = await fetch('/web/links/api.php?action=visit', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'bookmarks' }, body: JSON.stringify({ url: x }) }).then(r => r.json()); if (r.counted) k++; } return k; })()""")
        pg.reload(); wait_js(pg, "document.querySelectorAll('.row').length > 0", 20000)
        mu = pg.evaluate("(() => { const m = document.querySelector('.most'); return m ? [m.querySelectorAll('a').length, !!m.querySelector('.vc'), m.nextElementSibling.className] : null; })()")
        check('P82 (1.81.0) Most Used shows above the page once links have been opened, and is not shown before', nm == 0 and us >= 2 and bool(mu) and mu[0] >= 2 and mu[1] and mu[2] == 'board', [nm, us, mu])
        # (1.82.3) Most Used shows even when Show Visit Counts hides the numbers
        pg.evaluate("document.getElementById('settingsBtn').click()"); pg.wait_for_selector('#setDlg[open]')
        pg.uncheck('#sVisits'); pg.evaluate("[...document.querySelectorAll('#setDlg button')].find(b => /Save/.test(b.textContent)).click()")
        until(lambda: not pg.evaluate("document.getElementById('setDlg').open"), 4000)
        mu2 = until(lambda: pg.evaluate("(() => { const m = document.querySelector('.most'); return m ? [m.querySelectorAll('a').length, !!m.querySelector('.vc'), document.querySelectorAll('.vc').length] : null; })()"), 4000)
        pg.evaluate("document.getElementById('settingsBtn').click()"); pg.wait_for_selector('#setDlg[open]')
        pg.check('#sVisits'); pg.evaluate("[...document.querySelectorAll('#setDlg button')].find(b => /Save/.test(b.textContent)).click()")
        until(lambda: not pg.evaluate("document.getElementById('setDlg').open"), 4000)
        check('P82b (1.82.3) Most Used still shows when Show Visit Counts is off, with no numbers on the page', bool(mu2) and mu2[0] >= 2 and mu2[1] is False and mu2[2] == 0, mu2)
        # (1.89.4) How Many to Show: 6 unless chosen, 5 to 10
        s.php("""$f = hub_dir('links') . '/bookmarks.php'; $d = hub_jread($f); $l = []; for ($i = 1; $i <= 12; $i++) $l[] = ['title' => 'Many ' . $i, 'url' => 'https://many' . $i . '.example/'];
          $d['tabs'][0]['categories'][] = ['id' => 'manycat', 'title' => 'Many', 'color' => '', 'col' => 0, 'links' => $l]; hub_write_guarded($f, $d);""")
        pg.reload(); wait_js(pg, "document.querySelectorAll('.row').length > 12", 20000)
        many = pg.evaluate("""(async () => { const u = [...new Set([...document.querySelectorAll('.row>a.main[data-u]')].map(a => a.dataset.u))].filter(u => u.includes('many'));
          for (const x of u) await fetch('/web/links/api.php?action=visit', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'bookmarks' }, body: JSON.stringify({ url: x }) }); return u.length; })()""")
        pg.reload(); wait_js(pg, "document.querySelectorAll('.row').length > 0 && !!document.querySelector('.most')", 20000)
        cnt = [pg.evaluate("document.querySelectorAll('.most a').length")]
        for n in ('10', '5'):
            pg.evaluate("document.getElementById('settingsBtn').click()"); pg.wait_for_selector('#setDlg[open]')
            pg.select_option('#sMostN', n); pg.evaluate("[...document.querySelectorAll('#setDlg button')].find(b => /Save/.test(b.textContent)).click()")
            until(lambda: not pg.evaluate("document.getElementById('setDlg').open"), 4000); cnt.append(pg.evaluate("document.querySelectorAll('.most a').length"))
        pg.reload(); wait_js(pg, "!!document.querySelector('.most')", 20000)
        pg.evaluate("document.getElementById('settingsBtn').click()"); pg.wait_for_selector('#setDlg[open]'); cnt += [pg.input_value('#sMostN'), pg.evaluate("document.querySelectorAll('.most a').length")]
        pg.uncheck('#sMost'); hid = pg.evaluate("document.getElementById('sMostN').offsetParent === null"); pg.check('#sMost'); pg.keyboard.press('Escape')
        until(lambda: not pg.evaluate("document.getElementById('setDlg').open"), 4000)
        check('P83b (1.89.4) Most Used shows 6 links, or the 5 to 10 chosen in Links Settings (kept after a reload); the number is hidden while Show Most Used is off', cnt == [min(many, 6), min(many, 10), 5, '5', 5] and many > 6 and hid, [many, cnt, hid])
        pg.evaluate("document.getElementById('settingsBtn').click()"); pg.wait_for_selector('#setDlg[open]')
        pg.uncheck('#sMost'); pg.evaluate("[...document.querySelectorAll('#setDlg button')].find(b => /Save/.test(b.textContent)).click()")
        until(lambda: not pg.evaluate("document.getElementById('setDlg').open"), 4000)
        off = pg.evaluate("[document.querySelectorAll('.most').length, (JSON.parse(JSON.stringify(window.__x || {})), 1)]")
        check('P83 (1.81.0) Show Most Used off takes the strip away', off[0] == 0, off)
        # put things back for the checks below
        pg.evaluate("document.getElementById('settingsBtn').click()"); pg.wait_for_selector('#setDlg[open]')
        pg.check('#sMost'); pg.select_option('#sStyle', 'refined'); pg.evaluate("[...document.querySelectorAll('#setDlg button')].find(b => /Save/.test(b.textContent)).click()")
        until(lambda: not pg.evaluate("document.getElementById('setDlg').open"), 4000)
        s.req(s.base + '/web/links/api.php?action=save', json.dumps({'data': prev}).encode(), 'POST', hdr)
        pg.goto(s.base + '/web/links/'); wait_js(pg, "document.querySelectorAll('.cat').length > 0", 20000)
        bl = pg.evaluate("(() => { const i = document.querySelector('#ix-bell svg'); return i ? [!document.querySelector('#ix-bell img'), Math.round(i.getBoundingClientRect().width)] : null; })()")
        check('P76 (1.82.4) the bar bell is the line bell like the other bar icons (an svg, no picture)', bool(bl) and bl[0] and 16 <= bl[1] <= 28, bl)
        gp = pg.evaluate("(() => { const r = e => e.getBoundingClientRect(), t = r(document.querySelector('#ix-bar [data-ix=theme]')), b = r(document.getElementById('ix-bell')), n = document.getElementById('ix-bell').nextElementSibling, x = r(n); const ic = r(document.querySelector('#ix-bell svg')); return [Math.round(b.left - t.right), Math.round(x.left - b.right), Math.round(b.width), Math.round(t.width)]; })()")
        check('P78 (1.80.10) the bell button is as wide as the theme button and sits the same distance from it and from the next button', abs(gp[0] - gp[1]) <= 1 and gp[2] == gp[3], gp)
        pg.evaluate("HUB.toast('Dot size')"); pg.wait_for_selector('#ix-bell b', timeout=3000)
        dot = pg.evaluate("getComputedStyle(document.querySelector('#ix-bell b')).width")
        check('P77 (1.80.9) the alerts dot is 7 px', dot == '7px', dot)
        # ---- (1.72.0) phone details: a read-only key wraps instead of being cut off; copying without the clipboard API; the two-step key ----
        sp.set_viewport_size({'width': 320, 'height': 760})
        sp.goto(s.base + '/web/settings/#security/encryption'); wait_js(sp, "!!(window.HUB && HUB.linkField)", 20000)
        kw = sp.evaluate("""(() => { const h = document.createElement('div'); h.style.width = '234px'; h.innerHTML = HUB.linkField({ id: 'tkey', value: 'GKTN-M7EC-GTX5-3QAB-ZZ9K', prefix: 'Key', readonly: true, cls: 'ix-uf-key', wrap: true, copyId: 'tkcp' });
            document.body.appendChild(h); const t = document.getElementById('tkey');
            return [t.tagName, t.readOnly, t.value, t.scrollWidth <= t.clientWidth + 1, t.scrollHeight <= t.clientHeight + 2, t.clientHeight > 50]; })()""")
        check('P74 a read-only key (recovery key, two-step key) wraps onto a second line on a 320 px phone: nothing is cut off (1.72.0)',
              kw == ['TEXTAREA', True, 'GKTN-M7EC-GTX5-3QAB-ZZ9K', True, True, True], kw)
        sp.evaluate("Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true }); window.__ex = []; document.execCommand = c => { window.__ex.push(c); return window.__exok; }; window.__exok = true")
        sp.click('#tkcp'); sp.wait_for_timeout(150)
        c1 = sp.evaluate("[window.__ex.join(','), document.getElementById('tkcp').classList.contains('done'), document.querySelector('#tkcp .ix-uf-tip').textContent]")
        sp.evaluate("window.__exok = false; window.__ex = []; document.getElementById('tkcp').classList.remove('done')"); sp.click('#tkcp'); sp.wait_for_timeout(250)
        c2 = sp.evaluate("[window.__ex.join(','), document.getElementById('tkcp').classList.contains('done'), document.activeElement && document.activeElement.id, (document.getElementById('ix-toast') || {}).textContent || '']")
        check('P75 no clipboard API (plain http): the older copy command copies and says COPIED; when that fails too the key is selected and a note says how to copy (1.72.0)',
              c1 == ['copy', True, 'COPIED'] and c2[0] == 'copy' and not c2[1] and c2[2] == 'tkey' and 'Ctrl+C' in c2[3], (c1, c2))
        sp.goto(s.base + '/web/settings/#security/two-step-login'); wait_js(sp, "!!document.querySelector('[data-seg=ss] [data-v=app]')", 20000); sp.click('[data-seg=ss] [data-v=app]'); sp.click('#ix-on')   # (1.86.0) from the Second Step choice
        wait_js(sp, "!!document.querySelector('#ix-qr') && !!document.querySelector('.ix-uf-key textarea')", 15000)
        ts = sp.evaluate("(() => { const t = document.querySelector('.ix-uf-key textarea'), c = t.closest('.ix-uf').querySelector('.ix-uf-cp'); return [t.readOnly, /^[A-Z2-7]{16,}$/.test(c.dataset.copy || ''), t.value.replace(/ /g, '') === c.dataset.copy, t.scrollWidth <= t.clientWidth + 1, t.scrollHeight <= t.clientHeight + 2]; })()")
        check('P76 Two-Step Login on a 320 px phone: the key field shows the whole key (spaced) and Copy gives it without spaces (1.72.0)', ts == [True, True, True, True, True], ts)
        sp.context.close()
        ns = Site(ZIP, 8974, setup=False)
        try:
            np_ = b.new_context(viewport={'width': 1280, 'height': 860}).new_page(); page_errors(np_, errs)
            # (1.86.19) before the password exists: Home's gear says Set Up Your Site, and Settings offers that instead of a Log In with nothing to log in with
            np_.goto(ns.base + '/'); wait_js(np_, "!!document.querySelector('[data-ix=corner][data-setup=true]') && !!document.querySelector('#ix-dlg.open #ix-setf')", 20000)
            by_itself = np_.evaluate("[document.querySelectorAll('#ix-setf input').length, document.getElementById('ix-sn').value.length > 0]"); np_.click('#ix-setf [data-ix=close]')
            f1 = np_.evaluate("(() => { const b = document.querySelector('[data-ix=corner]'); return [b.textContent.trim(), b.getAttribute('aria-label')]; })()")
            np_.goto(ns.base + '/web/settings/'); wait_js(np_, "!!document.getElementById('ix-glg')", 20000)
            f2 = np_.evaluate("[document.querySelector('.ix-gcard h1').textContent, document.getElementById('ix-glg').textContent.trim()]")
            check('P69a a site with no password yet: Home\'s gear and the Settings page both say Set Up Your Site (1.86.19)', f1 == ['Set Up Your Site', 'Set Up Your Site'] and f2 == ['Set Up Your Site', 'Set Up Your Site'], (f1, f2))
            np_.goto(ns.base + '/web/links/'); wait_js(np_, "!!(window.HUB && HUB.login)", 20000)
            later = np_.evaluate("!document.querySelector('#ix-dlg.open')")
            np_.evaluate("() => { HUB.login(); }"); np_.wait_for_selector('#ix-setf #ix-pw', timeout=20000)   # a new site: Log In opens the setup
            np_.fill('#ix-pw', 'short'); np_.click('#ix-lg'); s2 = np_.inner_text('#ix-le')
            np_.click('#ix-eye'); seen = np_.get_attribute('#ix-pw', 'type')
            np_.fill('#ix-pw', 'a good long password'); np_.fill('#ix-sn', 'Simple Site'); np_.keyboard.press('Enter')
            until(lambda: ns.get('state').get('setup') is False, 15000); np_.wait_for_load_state(); np_.wait_for_timeout(1500)
            inside = until(lambda: np_.evaluate("!!(window.HUB && HUB.isAdmin && HUB.isAdmin())"), 15000)
            due = np_.evaluate("localStorage.getItem('hl-tour-due')")
            made = ns.php("$s = hub_settings(); echo json_encode([$s['siteMade'], $s['backupLast']]);"); bk = np_.evaluate("(() => { const b = document.querySelector('#ix-bar [data-ix=backup]'); return b ? b.classList.contains('due') : null; })()")
            made = json.loads(made or '[0, -1]')
            check('P69b a site made a moment ago is not told a backup is due: it counts from the day the site was made (1.86.19)', made[1] == 0 and abs(made[0] - time.time()) < 120 and bk is False, (made, bk))
            np_.goto(ns.base + '/web/home/'); wait_js(np_, "!!document.querySelector('#hlTour .ix-st-dots')", 15000)
            t1 = np_.evaluate("[document.querySelectorAll('#hlTour .ix-st-dots button').length, !!document.querySelector('.hl-spot')]")
            np_.click('#hlTour .ix-st-skip'); np_.wait_for_timeout(300)
            t2 = np_.evaluate("[!!document.getElementById('hlTour'), localStorage.getItem('hl-tour'), localStorage.getItem('hl-tour-due'), !!document.querySelector('.hl-spot')]")
            check('P69 a new site asks for a password and a name in one window that opens by itself (Later keeps it closed in this tab; a short password is refused; the eye shows it; Enter goes on; you are logged in), and the first Home visit after it shows the Home Tour (four cards, the part lit up; Skip ends it for good) (1.89.9)',
                  by_itself == [2, True] and later and '8 characters' in s2 and seen == 'text' and inside and ns.get('state').get('siteName') == 'Simple Site' and due == '1' and t1 == [4, True] and t2 == [False, '1', None, False], (by_itself, later, s2, seen, inside, due, t1, t2))
            np_.context.close()
        finally:
            ns.p.terminate()
        check('P36 no page error', not errs, errs)
        b.close()
finally:
    stop_all()
sys.exit(check.done())
