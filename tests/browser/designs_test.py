#!/usr/bin/env python3
"""Animated designs on Home (1.74.0): the React Bits backgrounds, run without React.
  * a new site shows one as its background, with the credit; no security-policy refusal and no page error
  * every design draws something when it starts; the WebGPU one (Aero Shards) on Home itself, in a browser that draws WebGPU by software
  * a computer whose graphics cannot run WebGPU gets the next background, never an empty page
  * Background > Animated Designs: Preview shows a design without saving; switching a design off and your options are kept by Save Background
  * a phone is never given the computers-only designs (their files are not even requested); Reduce Motion keeps to the designs that can stand still
    python3 tests/browser/designs_test.py build/site-update-X.Y.Z.zip [--full]     (Chromium only: it needs WebGL; port 8992)
Every push runs the quick version (4 designs drawn, short phone and Reduce Motion loops: software-drawn designs are slow in CI); the monthly
The Monthly browser tests run --full (all 15 drawn, longer loops)."""
import json, os, subprocess, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'lib'))
from helpers import SEED, Site, Checks, stop_all, browser_login, wait_js, browser_name, until, page_errors, CSP_REPORTER
from playwright.sync_api import sync_playwright

if len(sys.argv) < 2: sys.exit(__doc__)
if browser_name() != 'chromium': print('designs_test: WebGL here needs Chromium; nothing to check in this browser'); sys.exit(0)
ZIP = sys.argv[1]; check = Checks(); FULL = '--full' in sys.argv
QUICK = {'iridescence', 'orb', 'balatro', 'crystalized-ball'}   # one that draws with plain WebGL, two shaders, one with the ogl library
ARGS = ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
GPU_ARGS = ['--no-sandbox', '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--enable-features=Vulkan', '--use-vulkan=swiftshader', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
# a WebGPU canvas can be read only while its frame is being drawn
CANVAS_COLORS = """() => new Promise(ok => requestAnimationFrame(() => { const c = document.querySelector('#bg > .design .aero-shards-canvas'); if (!c || !c.width) return ok(0);
  const k = document.createElement('canvas'); k.width = 200; k.height = 125; const x = k.getContext('2d'); x.drawImage(c, 0, 0, 200, 125); const d = x.getImageData(0, 0, 200, 125).data, s = new Set();
  for (let i = 0; i < d.length; i += 4) s.add(d[i] + ',' + d[i + 1] + ',' + d[i + 2]); ok(s.size); }))"""
COLORS = """async (b64) => { const bin = atob(b64), a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i);
  const bm = await createImageBitmap(new Blob([a], { type: 'image/png' })), c = document.createElement('canvas'); c.width = 40; c.height = 25;
  const x = c.getContext('2d'); x.drawImage(bm, 0, 0, 40, 25); const d = x.getImageData(0, 0, 40, 25).data, s = new Set();
  for (let i = 0; i < d.length; i += 4) s.add(d[i] + ',' + d[i + 1] + ',' + d[i + 2]); return s.size; }"""
try:
    s = Site(ZIP, 8992, home_theme='designs')   # a new site starts on Starter; this one is switched to the Animated Designs
    subprocess.run(['php', SEED, s.dir], capture_output=True)
    reg = json.load(open(os.path.join(s.dir, 'web/home/designs/designs.json')))
    site_bg = lambda: json.loads(s.php("require '%s/web/home/lib.php'; echo json_encode(load_site()['bg']);" % s.dir))
    with sync_playwright() as p:
        b = p.chromium.launch(args=ARGS); print('browser: chromium', b.version)
        ctx = b.new_context(viewport={'width': 1280, 'height': 800}); ctx.add_init_script(CSP_REPORTER)
        failed = []; ctx.on('response', lambda r: failed.append('%d %s' % (r.status, r.url)) if '/designs/' in r.url and r.status >= 400 else None)
        errs = []; pg = ctx.new_page(); page_errors(pg, errs)
        pg.on('console', lambda m: errs.append(m.text[:200]) if m.type == 'error' and 'security policy' in m.text else None)
        pg.goto(s.base + '/web/home/', wait_until='commit', timeout=90000)
        try: wait_js(pg, "!!document.querySelector('#bg > .design canvas')", 20000)
        except Exception: pass
        st = pg.evaluate("[PUB.bg.theme, (PUB.bg.own || []).length, document.querySelectorAll('#bg > .design canvas').length, document.getElementById('creditText').textContent]")
        check('H1 with the Animated Designs chosen, one is drawn behind the page, with its credit, and nothing is refused', st[0] == 'designs' and st[1] == 16 and st[2] >= 1 and st[3] == 'From React Bits' and not errs, (st, errs))

        pg.goto('about:blank')   # its animation stops, so the next page has the processor to itself
        # every design draws: its files are loaded by hand in a blank page of the site (the same address, so the same security policy)
        pg2 = ctx.new_page(); pg2.set_viewport_size({'width': 800, 'height': 500}); errs2 = []; page_errors(pg2, errs2)
        pg2.on('console', lambda m: errs2.append(m.text[:200]) if m.type == 'error' and 'security policy' in m.text else None)
        def drawn(page):
            """The most colours seen on screen, waiting until there are more than 12 (a design draws a moment after it starts)."""
            seen = [0]
            def look():
                seen[0] = page.evaluate(COLORS, __import__('base64').b64encode(page.screenshot(timeout=90000)).decode()); return seen[0] >= 12
            until(look, 25000, 300); return seen[0]
        weak = {}
        for i in sorted(reg):
            if reg[i]['gpu'] or (not FULL and i not in QUICK): continue
            pg2.goto(s.base + '/web/home/designs/manifest.json')
            pg2.evaluate("() => { document.body.innerHTML = ''; const c = document.createElement('div'); c.id = 'c'; Object.assign(c.style, { position: 'fixed', inset: '0', background: '#000' }); document.body.appendChild(c); }")
            if os.path.isfile(os.path.join(s.dir, 'web/home/designs', i + '.css')): pg2.add_style_tag(url=s.base + '/web/home/designs/%s.css' % i)
            pg2.add_script_tag(url=s.base + '/web/home/designs/%s.js' % i)
            ok = pg2.evaluate("(d) => { try { window.__r = HubDesigns[d[0]].start(document.getElementById('c'), d[1]); return true; } catch (e) { return String(e); } }", [i, reg[i]['defaults']])
            n = drawn(pg2) if ok is True else 0
            canv = pg2.evaluate("document.querySelectorAll('#c canvas').length")
            pg2.evaluate("window.__r && window.__r.destroy()"); gone = pg2.evaluate("document.querySelectorAll('#c canvas').length")
            if ok is not True or n < 12 or not canv or gone: weak[i] = (ok, n, canv, gone)
        check('H2 each design starts, draws something (more than 12 colours on screen), and takes its canvas away when it stops (%d designs)' % len([i for i in reg if not reg[i]['gpu'] and (FULL or i in QUICK)]), not weak and not errs2, (weak, errs2))
        pg2.close()

        # the Background sheet: Preview does not save; switching off and options are kept by Save Background
        before = site_bg(); why = browser_login(pg, s.base); pg.goto(s.base + '/web/home/', wait_until='commit', timeout=90000); wait_js(pg, "!!document.querySelector('[data-hub=toggle]')", 20000)
        pg.evaluate("document.querySelector('[data-hub=toggle]').click()"); wait_js(pg, "document.body.classList.contains('editing')", 15000)
        pg.evaluate("document.querySelector('[data-open=bgSheet]').click()"); wait_js(pg, "document.querySelectorAll('#designRows .dz').length === 16", 15000)
        rows = pg.evaluate("[...document.querySelectorAll('#designRows .dz')].map(r => [r.dataset.id, r.querySelector('.dz-sw') ? getComputedStyle(r.querySelector('.dz-sw')).backgroundImage.slice(0, 15) : ''])")
        check('H3 Background lists the 16 designs, each with a colour swatch (the swatches are not blocked) and the Animated Designs theme card is In Use', len(rows) == 16 and all(r[1].startswith('linear-gradient') for r in rows) and pg.evaluate("!!document.querySelector('.theme.on[data-theme=designs]')"), rows[:2])
        th = pg.evaluate("""(() => { const c = [...document.querySelectorAll('#themeRows .theme-chips .theme')], big = document.querySelector('#themeRows .theme-big');
          return [c.length, c.filter(x => x.getAttribute('aria-pressed') === 'true').length, big ? big.dataset.themeNow : '', big ? Math.round(big.getBoundingClientRect().height) : 0, !document.querySelector('#themeRows .theme .btn')]; })()""")
        pg.evaluate("document.querySelector('#themeRows .theme[data-theme=online]').click()")
        th2 = pg.evaluate("[document.querySelector('#themeRows .theme-big').dataset.themeNow, document.querySelector('#themeRows .theme.on').dataset.theme, document.querySelectorAll('#themeRows .theme.on').length]")
        check('H3b Background > Main shows one big preview and a row of theme chips: the one in use is marked, and clicking Online Photos moves the preview and the mark to it', th[0] >= 5 and th[1] == 1 and th[2] == 'designs' and th[3] >= 120 and th[4] and th2 == ['online', 'online', 1], [th, th2])
        pg.evaluate("document.querySelector('[data-bgt=sources]').click()")
        wait_js(pg, "!!document.querySelector('#keyRows .g-row .ix-rt')", 5000)   # the tile is added on the next frame
        ky = pg.evaluate("""(() => { const r = document.querySelector('#keyRows .g-row'), i = r.querySelector('input'), b = r.querySelector('[data-keyshow]'), w = Math.round(i.getBoundingClientRect().width), t0 = i.type; b.click();
          const t1 = i.type, l1 = b.textContent; b.click(); return [!!r.querySelector('.ix-rt'), t0, t1, l1, i.type, w > 250]; })()""")
        check('H3c API Keys: each row has its icon tile, the key is hidden until Show is pressed, Hide hides it again, and the field is wider than 250px', ky == [True, 'password', 'text', 'Hide', 'password', True], ky)
        pg.evaluate("document.querySelector('[data-bgt=main]').click()")
        pg.evaluate("document.querySelector('#themeRows .theme[data-theme=designs]').click()")
        tabs = pg.evaluate("""(() => { const vis = id => !document.getElementById('bgp-' + id).hidden, out = [];
          out.push(['main', vis('main'), vis('animated'), !!document.querySelector('#bgp-main #themeRows'), !!document.querySelector('#bgp-main #bgDim'), !!document.querySelector('#themeRows [data-theme=mix]')]);
          for (const id of ['animated', 'sources', 'uploads']) { document.querySelector('[data-bgt=' + id + ']').click(); out.push([id, vis(id), vis('main'), document.querySelector('[data-bgt=' + id + ']').getAttribute('aria-selected')]); }
          out.push([!!document.querySelector('#bgp-animated #designRows'), !!document.querySelector('#bgp-sources #sourceRows'), !!document.querySelector('#bgp-sources #customRows'), !!document.querySelector('#bgp-uploads #drop')]);
          document.querySelector('[data-bgt=main]').click(); return out; })()""")
        check('H11 Background has four tabs: Main (theme with Mix Everything, and the look), Animated, Sources, Uploads; each shows only its own part', tabs[0] == ['main', True, False, True, True, True] and tabs[1] == ['animated', True, False, 'true'] and tabs[2] == ['sources', True, False, 'true'] and tabs[3] == ['uploads', True, False, 'true'] and tabs[4] == [True, True, True, True], tabs)
        pg.evaluate("document.querySelector('#designRows [data-id=galaxy] [data-z=preview]').click()")
        shown = until(lambda: pg.evaluate("!!document.querySelector('#bg > .design.on') && document.querySelector('#creditText').textContent === 'From React Bits'"), 15000)
        check('H4 Preview shows that design at once and saves nothing', shown and site_bg() == before, (shown,))
        pg.evaluate("document.querySelector('#designRows [data-id=orb] [data-z=on]').click()")
        pg.evaluate("document.querySelector('#designRows [data-id=orb] [data-z=opts]').click()"); wait_js(pg, "document.getElementById('designSheet').open", 5000)
        pg.evaluate("(() => { const i = document.querySelector('#designOpts input[data-i=\"0\"]'); i.value = '#112233'; i.dispatchEvent(new Event('input', { bubbles: true })); })()")
        pg.evaluate("document.getElementById('designForm').requestSubmit()")
        pg.evaluate("document.getElementById('saveBg').click()")
        saved = until(lambda: (site_bg().get('designs') or {}).get('orb', {}).get('on') is False, 10000)
        d = site_bg().get('designs') or {}
        check('H5 Save Background keeps a design switched off and your colour (only the options the design lists)', saved and d['orb']['opts'].get('colors', [None])[0] == '#112233' and len(d['orb']['opts']['colors']) == 3, d)
        pg.goto('about:blank')   # the design on screen stops, so the next load has the processor to itself
        pg.goto(s.base + '/web/home/', wait_until='commit', timeout=90000); wait_js(pg, "!!window.PUB", 60000)
        own = pg.evaluate("(PUB.bg.own || []).map(i => i.url)")
        check('H6 the saved choice reaches the page: Orb is out of the rotation, the other 15 are in', 'design:orb' not in own and len(own) == 15, own)

        # (1.83.3) Remove a design, Restore All, and switch the Animated tab off
        def open_bg():
            wait_js(pg, "!!document.querySelector('[data-hub=toggle]')", 30000)
            if not pg.evaluate("document.body.classList.contains('editing')"): pg.evaluate("document.querySelector('[data-hub=toggle]').click()"); wait_js(pg, "document.body.classList.contains('editing')", 15000)
            pg.evaluate("document.querySelector('[data-open=bgSheet]').click()"); wait_js(pg, "document.getElementById('bgSheet').open && document.querySelectorAll('#designRows .dz').length >= 15", 30000)
        def save_bg():
            pg.evaluate("document.getElementById('saveBg').click()"); until(lambda: not pg.evaluate("document.getElementById('bgSheet').open"), 10000)
        pg.goto(s.base + '/web/home/', wait_until='commit', timeout=90000)
        open_bg()
        pg.evaluate("document.querySelector('#bgSheet [data-bgt=animated]').click()")
        pg.evaluate("document.querySelector('#designRows [data-id=galaxy] [data-z=rm]').click()")
        shown = pg.evaluate("[document.querySelectorAll('#designRows .dz').length, !!document.querySelector('#designRows .dz-gone'), !document.querySelector('#designRows [data-id=galaxy]')]")
        save_bg()
        gone = until(lambda: (site_bg().get('designs') or {}).get('galaxy', {}).get('removed') is True and (site_bg().get('designs') or {}).get('galaxy', {}).get('on') is False, 10000)
        open_bg(); pg.evaluate("document.querySelector('#bgSheet [data-bgt=animated]').click()")
        still_gone = pg.evaluate("!document.querySelector('#designRows [data-id=galaxy]') && !!document.querySelector('#designRows [data-z=restore]')")
        pg.evaluate("document.querySelector('#designRows [data-z=restore]').click()"); back_in = pg.evaluate("!!document.querySelector('#designRows [data-id=galaxy]')")
        save_bg()
        restored = until(lambda: 'removed' not in ((site_bg().get('designs') or {}).get('galaxy') or {}) and (site_bg().get('designs') or {}).get('galaxy', {}).get('on') is True, 10000)
        open_bg()
        pg.evaluate("document.querySelector('#bgTabSwitches [data-tab=animated]').click()")
        hid = pg.evaluate("[document.querySelector('#bgSheet [data-bgt=animated]').hidden, !document.querySelector('#bgSheet [data-bgt=sources]').hidden]")
        save_bg()
        tabs_off = until(lambda: site_bg().get('tabsOff') == ['animated'], 10000)
        pg.goto('about:blank'); pg.goto(s.base + '/web/home/', wait_until='commit', timeout=90000); wait_js(pg, "!!window.PUB", 60000)
        none_in = pg.evaluate("(PUB.bg.own || []).filter(i => String(i.url).startsWith('design:')).length") == 0
        open_bg(); pg.evaluate("document.querySelector('#bgTabSwitches [data-tab=animated]').click()"); pg.evaluate("document.querySelector('#themeRows .theme[data-theme=designs]').click()"); save_bg()   # back on for the tests after this one
        until(lambda: not site_bg().get('tabsOff'), 10000)
        check('H5b (1.83.3) a design can be removed (it leaves the list, shows "1 removed", is kept out of the rotation) and Restore All brings it back; the Animated tab can be switched off in Main > Tabs: its tab goes and no design is in the rotation',
              shown == [15, True, True] and gone and still_gone and back_in and restored and hid == [True, True] and tabs_off and none_in, (shown, gone, still_gone, back_in, restored, hid, tabs_off, none_in))

        # a phone: no computers-only design is ever requested
        ph = b.new_context(**p.devices['Pixel 7']); ph.add_init_script(CSP_REPORTER); asked = []
        pp = ph.new_page(); pp.on('request', lambda r: asked.append(r.url) if '/designs/' in r.url else None); perr = []; page_errors(pp, perr)
        pp.goto(s.base + '/web/home/', wait_until='commit', timeout=90000)
        wait_js(pp, "!!document.getElementById('nextBg') && !!window.PUB", 60000)
        have = pp.evaluate("(PUB.bg.own || []).map(i => i.url)")
        for _ in range(14 if FULL else 8):
            pp.evaluate("document.getElementById('nextBg').click()"); until(lambda: not pp.evaluate("document.getElementById('nextBg').classList.contains('spin')"), 15000)
        heavy = [i for i in reg if reg[i]['desktop']]
        check('H7 on a phone the computers-only designs (Hyperspeed, Aero Shards) are on the list but never asked for; the others are', all('design:' + i in have for i in heavy) and not [u for u in asked if any('/%s.' % i in u for i in heavy)] and len([u for u in asked if u.endswith('.js') or '.js?' in u]) >= 2, (asked[:6], perr))
        ph.close()

        # Reduce Motion: only the designs that can stand still
        rm = b.new_context(viewport={'width': 1280, 'height': 800}, reduced_motion='reduce'); asked2 = []
        rp = rm.new_page(); rp.on('request', lambda r: asked2.append(r.url) if '/designs/' in r.url and '.js' in r.url else None)
        rp.goto(s.base + '/web/home/', wait_until='commit', timeout=90000)
        wait_js(rp, "!!document.getElementById('nextBg') && !!window.PUB", 60000)
        for _ in range(12 if FULL else 6):
            rp.evaluate("document.getElementById('nextBg').click()"); until(lambda: not rp.evaluate("document.getElementById('nextBg').classList.contains('spin')"), 15000)
        moving = [i for i in reg if not reg[i]['still']]
        check('H8 with Reduce Motion only the designs that can stand still are fetched', asked2 and not [u for u in asked2 if any('/%s.js' % i in u for i in moving)], asked2)
        check('H9 no file of a design was missing or refused (a design without styles still has a stylesheet)', not failed, failed[:4])
        # H10 (1.74.1): with a design on screen the menus can be clicked. The design used to be handed a copy of every press, and the page's
        # click-away handler took it for a click outside, so the corner menu closed as it was pressed and no page could be opened.
        nv = ctx.new_page(); nv.goto(s.base + '/web/home/', wait_until='commit', timeout=90000)
        wait_js(nv, "!!document.querySelector('#bg > .design canvas') && !!document.querySelector('[data-ix=corner]')", 60000)
        nv.click('[data-ix=corner]', timeout=60000); nv.wait_for_selector('#ix-pop', timeout=30000)
        nv.click('#ix-pop >> text=Links', timeout=60000, no_wait_after=True)   # the next line waits for the address; the click itself must not wait for the whole Links page to load behind a running design
        try: nv.wait_for_url('**/web/links/**', timeout=90000, wait_until='commit'); moved = True
        except Exception: moved = False
        check('H10 with a design on screen the corner menu stays open when pressed and takes you to another page', moved, nv.url)
        nv.close()
        rm.close()

        def only(*ids):
            """These designs alone are in the rotation."""
            s.php("require '%s/web/home/lib.php'; $s = load_site(); $s['bg']['theme'] = 'designs'; $s['bg']['designs'] = []; foreach (array_keys(designs_registry()) as $i) $s['bg']['designs'][$i] = ['on' => in_array($i, %s, true)]; write_json(SITE_FILE, clean_site($s));" % (s.dir, json.dumps(ids)))
        # H13: the browser has WebGPU, the computer's graphics do not (no adapter): the design says so and Home goes on to another background
        only('aero-shards', 'orb')
        # the next background is loaded late (2.5 s) here, as on a slow computer: Aero Shards is picked while Orb is on screen, fails, and must not come back with that late load
        SLOW = "window.requestIdleCallback = (f) => setTimeout(() => { f(); window.__late++; }, 2500); window.__late = 0; window.__asked = 0; Object.defineProperty(Navigator.prototype, 'gpu', { configurable: true, get: () => ({ requestAdapter: async () => { window.__asked++; return null; }, getPreferredCanvasFormat: () => 'bgra8unorm' }) });"
        AERO = "!!document.querySelector('#bg > .design .aero-shards')"; ORB = "!!document.querySelector('#bg > .design.on canvas') && !(%s)" % AERO
        press = lambda: (np.evaluate("document.getElementById('nextBg').click()"), until(lambda: not np.evaluate("document.getElementById('nextBg').classList.contains('spin')"), 15000))
        for _ in range(16):   # the server picks the first one by chance: a new visitor until it is Orb
            na = b.new_context(viewport={'width': 1280, 'height': 800}); np = na.new_page(); np.add_init_script(SLOW)
            np.goto(s.base + '/web/home/', wait_until='commit', timeout=90000); wait_js(np, "!!window.PUB && !!document.querySelector('#bg > .design')", 60000)
            if np.evaluate("PUB.first.url") == 'design:orb': break
            na.close()
        press()
        tried = until(lambda: np.evaluate("window.__asked") > 0, 15000); other = until(lambda: np.evaluate(ORB), 30000)
        late = until(lambda: np.evaluate('window.__late') > 0, 15000)   # the late load has had its turn
        asked = np.evaluate("window.__asked"); press(); press(); again = np.evaluate("window.__asked") - asked; still = until(lambda: np.evaluate(ORB), 15000)
        check('H13 when the graphics of a computer cannot run WebGPU, Aero Shards gives way to the next background and is not tried again', tried and other and late and still and not again, (tried, other, late, still, again))
        na.close(); b.close()

        # H12: Aero Shards needs WebGPU, which the browser above does not have; this one draws it by software
        only('aero-shards')
        b = p.chromium.launch(args=GPU_ARGS); gc = b.new_context(viewport={'width': 800, 'height': 720}); gc.add_init_script(CSP_REPORTER); gerr = []
        gp = gc.new_page(); page_errors(gp, gerr); gp.on('console', lambda m: gerr.append(m.text[:200]) if m.type == 'error' else None)
        gp.goto(s.base + '/web/home/', wait_until='commit', timeout=90000); wait_js(gp, "!!window.PUB", 60000)
        gpu = gp.evaluate("async () => !!(navigator.gpu && await navigator.gpu.requestAdapter())")
        most = [0]
        def shards():
            most[0] = max(most[0], gp.evaluate(CANVAS_COLORS)); return most[0] >= 100
        until(shards, 45000, 300)
        if os.environ.get('SHOT'): gp.screenshot(path=os.environ['SHOT'], timeout=90000)
        check('H12 Aero Shards draws on Home (more than 100 colours on its own canvas), without an error', gpu and most[0] >= 100 and not gerr, (gpu, most[0], gerr[:4]))
        b.close()
finally:
    stop_all()
sys.exit(check.done())
