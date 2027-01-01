#!/usr/bin/env python3
"""The site search everywhere (1.72.0): Settings items, Cards, Home's Scratch Pad, Files' names (once Files opened them in this tab),
what a page has unlocked (its own memory, never stored), a small typo, groups with counts, and recent searches.
    python3 tests/browser/search_test.py build/site-update-X.Y.Z.zip [--browser chromium|firefox|webkit]   (port 8988)"""
import os, subprocess, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'lib'))
from helpers import SEED, Site, Checks, stop_all, browser_login, wait_js, browser_name, launch, page_errors, until
from playwright.sync_api import sync_playwright

if len(sys.argv) < 2: sys.exit(__doc__)
BROWSER = browser_name(); ZIP = sys.argv[1]; check = Checks()
GROUPS = "[...document.querySelectorAll('#ix-sres .ix-rh')].map(h => h.childNodes[0].textContent.trim() + (h.querySelector('.ix-rc') ? '=' + h.querySelector('.ix-rc').textContent : ''))"
TITLES = "[...document.querySelectorAll('#ix-sres a.ix-r b')].map(b => b.textContent)"
try:
    s = Site(ZIP, 8988)
    subprocess.run(['php', SEED, s.dir], capture_output=True)
    s.php("require '%s/web/home/lib.php'; pad_write(\"Shopping list\\nCall the plumber about the boiler\\nBuy batteries\");" % s.dir)
    with sync_playwright() as p:
        b = launch(p, BROWSER); print('browser: %s %s' % (BROWSER, b.version))
        ctx = b.new_context(viewport={'width': 1360, 'height': 900}); pg = ctx.new_page(); errs = []
        page_errors(pg, errs)
        why = browser_login(pg, s.base); check('Q0 logged in', not why, why)
        pg.goto(s.base + '/web/links/'); wait_js(pg, "!!document.getElementById('ix-q') && !!(window.HUB && HUB.isAdmin())", 20000)
        def find(q, wait="!!document.querySelector('#ix-sres a.ix-r')"):
            pg.fill('#ix-q', ''); pg.fill('#ix-q', q); wait_js(pg, wait, 10000); pg.wait_for_timeout(150)
            return pg.evaluate(GROUPS), pg.evaluate(TITLES)

        g, t = find('passphrase', "[...document.querySelectorAll('#ix-sres .ix-rh')].some(h => /Settings/.test(h.textContent))")
        href = pg.evaluate("[...document.querySelectorAll('#ix-sres a.ix-r')].filter(a => a.querySelector('b').textContent === 'Lock Private Data').map(a => new URL(a.href).hash)")
        check('Q1 Settings items are found: "passphrase" lists Lock Private Data (1.86.0), opening Settings › Security › Encryption; the group shows its count',
              'Lock Private Data' in t and href == ['#security/encryption'] and any(x.startswith('Settings=') for x in g), (g, t, href))
        g, t = find('pasphrase', "[...document.querySelectorAll('#ix-sres a.ix-r b')].some(b => b.textContent === 'Lock Private Data')")
        check('Q2 a small typo still finds it ("pasphrase")', 'Lock Private Data' in t, t)
        bank = pg.evaluate("fetch('../cards/api.php', { cache: 'no-store' }).then(r => r.json()).then(j => (j.cards || [])[0] ? j.cards[0].bank : '')")
        g, t = find(bank, "[...document.querySelectorAll('#ix-sres .ix-rh')].some(h => /Cards/.test(h.textContent))")
        chref = pg.evaluate("(() => { const h = [...document.querySelectorAll('#ix-sres .ix-rh')].find(x => /Cards/.test(x.textContent)); const a = h && h.nextElementSibling; return a ? new URL(a.href).pathname + new URL(a.href).hash.slice(0, 3) : ''; })()")
        check('Q3 Cards are found by bank or card name, and the result opens Cards with that search', bool(bank) and any(x.startswith('Cards') for x in g) and chref == '/web/cards/#q=', (bank, g, chref))
        g, t = find('plumber', "[...document.querySelectorAll('#ix-sres .ix-rh')].some(h => /Scratch Pad/.test(h.textContent))")
        check('Q4 Home\'s Scratch Pad is found, line by line', 'Call the plumber about the boiler' in t, (g, t))
        pg.evaluate("sessionStorage.setItem('hub-find-files', JSON.stringify([{ n: 'Tax return 2025.pdf', d: 'Papers' }]))"); pg.evaluate("location.reload()")
        wait_js(pg, "!!document.getElementById('ix-q') && !!(window.HUB && HUB.isAdmin())", 20000)
        g, t = find('tax return', "[...document.querySelectorAll('#ix-sres .ix-rh')].some(h => /Files/.test(h.textContent))")
        check('Q5 Files are found by name once Files has opened them in this tab (only the names are kept, in this tab only)', 'Tax return 2025.pdf' in t, (g, t))
        pg.evaluate("HUB.findHook(() => [{ title: 'Garage code', text: 'the door code is 4711', where: 'Locked tab', href: '#' }])")
        g, t = find('door code', "[...document.querySelectorAll('#ix-sres .ix-rh')].some(h => /Unlocked on This Page/.test(h.textContent))")
        check('Q6 what the page has unlocked is found while you are on it ("Unlocked on This Page")', 'Garage code' in t, (g, t))
        pg.evaluate("[...document.querySelectorAll('#ix-sres a.ix-r')].find(a => a.querySelector('b').textContent === 'Garage code').click()"); pg.wait_for_timeout(300)
        pg.fill('#ix-q', ''); pg.evaluate("document.getElementById('ix-q').blur()"); pg.wait_for_timeout(600); pg.focus('#ix-q')
        wait_js(pg, "!!document.querySelector('#ix-sres a[data-recent]')", 5000)
        rec = pg.evaluate("[...document.querySelectorAll('#ix-sres a[data-recent]')].map(a => a.dataset.recent)")
        pg.click('#ix-sres a[data-recent]'); wait_js(pg, "document.getElementById('ix-q').value === 'door code'", 3000)
        pg.fill('#ix-q', ''); pg.evaluate("document.getElementById('ix-q').blur()"); pg.wait_for_timeout(600); pg.focus('#ix-q')
        wait_js(pg, "!!document.querySelector('#ix-sres [data-recent-clear]')", 5000); pg.click('#ix-sres [data-recent-clear]'); pg.wait_for_timeout(200)
        left = pg.evaluate("localStorage.getItem('hub-srecent')")
        check('Q7 recent searches show in the empty box (on this device), a click searches again, Clear forgets them', rec[:1] == ['door code'] and left is None, (rec, left))
        # ---- (1.90.3) the search box is used before the page knows that you are logged in (a slow server) ----
        ep = ctx.new_page(); held = []; ep.route('**/core/api.php?action=state', lambda r: held.append(r)); ep.goto(s.base + '/web/links/', wait_until='commit')
        wait_js(ep, "!!document.getElementById('ix-q') && !!(window.HUB && HUB.isAdmin)", 10000); ep.evaluate("document.getElementById('ix-q').focus()"); ep.fill('#ix-q', 'passphrase'); until(lambda: held, 5000); early = ep.evaluate("!!HUB.isAdmin()")
        ep.unroute('**/core/api.php?action=state')   # this also lets the held request go on
        late = until(lambda: ep.evaluate("[...document.querySelectorAll('#ix-sres .ix-rh')].some(h => /Settings/.test(h.textContent))"), 8000); ep.close()
        check('Q7b typing before the page knows you are logged in still finds Settings, once it does', not early and bool(late), (early, late))
        # ---- (1.72.0) for screen readers: the search box, a step change, the copy; and the keys that do what a swipe does ----
        find('passphrase', "[...document.querySelectorAll('#ix-sres .ix-rh')].some(h => /Settings/.test(h.textContent))"); pg.wait_for_timeout(300)
        sr = pg.evaluate("(() => { const q = document.getElementById('ix-q'), a = document.getElementById(q.getAttribute('aria-activedescendant') || 'x'); return [q.getAttribute('role'), q.getAttribute('aria-expanded'), q.getAttribute('aria-controls'), !!a && a.getAttribute('aria-selected'), (document.getElementById('ix-live') || {}).textContent || '']; })()")
        check('Q9 the search box is a combobox: it says it is open, which list it controls and which result is chosen; how many results is read out',
              sr[0] == 'combobox' and sr[1] == 'true' and sr[2] == 'ix-sres' and sr[3] == 'true' and sr[4].endswith('results'), sr)
        pg.fill('#ix-q', ''); pg.keyboard.press('Escape'); pg.evaluate("document.activeElement && document.activeElement.blur()")
        st = pg.evaluate("""(() => { const h = document.createElement('div'); document.body.appendChild(h);
            HUB.stepper(h, { steps: [{ title: 'Name It', html: '<p>First</p>' }, { title: 'Pick a Colour', html: '<label>Colour <input id="sxin"></label>' }] });
            const p = h.querySelector('.ix-st-pane'); h.querySelector('.ix-st-next').click();
            return [p.getAttribute('role'), p.getAttribute('aria-label'), document.activeElement && document.activeElement.id]; })()""")
        pg.wait_for_timeout(200); live = pg.evaluate("(document.getElementById('ix-live') || {}).textContent || ''")
        check('Q10 a stepper step is a labelled group ("Step 1 of 2: Name It"); Continue moves the focus into the next step and says "Step 2 of 2: Pick a Colour"',
              st == ['group', 'Step 1 of 2: Name It', 'sxin'] and live == 'Step 2 of 2: Pick a Colour', (st, live))
        pg.goto(s.base + '/web/links/'); wait_js(pg, "!!(window.__hubSwipe && HUB.isAdmin())", 20000); pg.evaluate("document.activeElement && document.activeElement.blur()")
        with pg.expect_navigation(timeout=10000): pg.keyboard.press(']')
        nxt = pg.url
        with pg.expect_navigation(timeout=10000): pg.keyboard.press('[')
        check('Q11 the keys ] and [ open the page after and before (what a swipe does on a phone)', '/web/info/' in nxt and '/web/links/' in pg.url, (nxt, pg.url))
        # ---- (1.83.0) Quick Actions: Ctrl+K also finds what you can do ----
        pg.goto(s.base + '/web/links/'); wait_js(pg, "!!document.getElementById('ix-q') && !!(window.HUB && HUB.isAdmin())", 20000)
        pg.evaluate("document.activeElement && document.activeElement.blur()"); pg.keyboard.press('Control+k')
        wait_js(pg, "!!document.querySelector('#ix-sres a[data-act]')", 6000)
        empty = pg.evaluate("[...document.querySelectorAll('#ix-sres a[data-act] b')].map(b => b.textContent)")
        kbd = pg.evaluate("document.querySelector('#ix-sbox kbd').textContent")
        pg.fill('#ix-q', 'info'); wait_js(pg, "[...document.querySelectorAll('#ix-sres a[data-act] b')].some(b => b.textContent === 'Go to Info')", 6000)
        typed = pg.evaluate("[...document.querySelectorAll('#ix-sres a[data-act]')].map(a => [a.querySelector('b').textContent, a.getAttribute('href')])")
        pg.fill('#ix-q', 'mode'); wait_js(pg, "[...document.querySelectorAll('#ix-sres a[data-act] b')].some(b => /Mode$/.test(b.textContent))", 6000)
        t0 = pg.evaluate("document.documentElement.getAttribute('data-theme')")
        pg.evaluate("[...document.querySelectorAll('#ix-sres a[data-act]')].find(a => /Mode$/.test(a.querySelector('b').textContent)).click()")
        wait_js(pg, "document.documentElement.getAttribute('data-theme') !== %r" % t0, 5000)
        check('Q12 (1.83.0) Ctrl+K opens the search with Quick Actions (switch mode, edit, settings, shortcuts); the box shows the keys (Ctrl and K as two caps, 1.87.1); typing finds "Go to Info"; Switch to Dark or Light Mode switches it',
              any(x.startswith('Switch to') for x in empty) and 'Open Settings' in empty and kbd in ('CtrlK', '\u2318K') and ['Go to Info', '/web/info/'] in [[a, h.replace(s.base, '')] for a, h in typed], (empty, kbd, typed))
        # ---- (1.89.4) the rebuilt panel: a tile for every row, two columns of actions, the arrow keys follow what you see, one tab at a time ----
        PANEL = "document.getElementById('ix-sres')"
        saved = pg.evaluate("""async () => {
          const csrf = (await (await fetch('/web/hub/core/api.php?action=state')).json()).csrf, data = (await (await fetch('/web/links/api.php?action=get')).json()).data;
          data.tabs = [['Daily', 'Example Mail', 'https://mail.example.com/'], ['Work', 'Example Wiki', 'https://wiki.example.org/']].map(([t, l, u], i) => ({ id: 'srch' + i, title: t, categories: [{ id: 'srchc' + i, title: 'Sites', links: [{ id: 'srchl' + i, title: l, url: u }] }] }));
          return (await (await fetch('/web/links/api.php?action=save', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Hub-CSRF': csrf, 'X-Requested-With': 'bookmarks' }, body: JSON.stringify({ data }) })).json()).ok; }""")
        check('Q13a two small tabs of links are saved for the checks below', saved is True, saved)
        pg.evaluate("localStorage.setItem('hub-srecent', JSON.stringify(['door code', 'plumber']))"); pg.goto(s.base + '/web/links/')
        wait_js(pg, "!!document.getElementById('ix-q') && !!(window.HUB && HUB.isAdmin())", 20000); pg.focus('#ix-q'); wait_js(pg, "!!document.querySelector('#ix-sres .ix-qg a')", 8000)
        SEL = "(() => { const a = document.querySelector('#ix-sres [aria-selected=true]'), q = [...document.querySelectorAll('#ix-sres .ix-qg a')]; return !a ? '' : a.dataset.recent || q.indexOf(a); })()"
        walk = []
        for k in ('ArrowDown', 'ArrowDown', 'ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'ArrowUp'):
            pg.keyboard.press(k); walk.append(pg.evaluate(SEL))
        check('Q13 (1.89.4) with nothing typed, the arrow keys go through the recent searches and the two columns of Quick Actions as you see them', walk == ['door code', 0, 1, 3, 2, 0, 'door code'], walk)
        lined = until(lambda: pg.evaluate("Math.abs(document.getElementById('ix-q').getBoundingClientRect().left - " + PANEL + ".getBoundingClientRect().left) < 2"), 4000)
        check('Q14 (1.89.4) the panel sits right under the search box, also after the box has grown', bool(lined), pg.evaluate("[document.getElementById('ix-q').getBoundingClientRect().left, " + PANEL + ".getBoundingClientRect().left]"))
        tiles = pg.evaluate("[...document.querySelectorAll('#ix-sres .ix-qg a')].every(a => a.querySelector('.ix-rt svg path'))")
        pg.fill('#ix-q', 'mail'); wait_js(pg, "!!document.querySelector('#ix-sres .ix-rx mark')", 8000)
        check('Q15 (1.89.4) every action and every result has its own icon tile or picture, no plain dots', tiles and pg.evaluate("[...document.querySelectorAll('#ix-sres a.ix-r')].every(a => a.querySelector(':scope > .ix-rt, :scope > img'))"), pg.inner_text('#ix-sres')[:200])
        whole = pg.evaluate("[!document.querySelector('#ix-sres .ix-ftabs')]")[0]
        pg.fill('#ix-q', 'info: mail'); wait_js(pg, "!!document.querySelector('#ix-sres .ix-ftabs')", 5000)   # drawn for what was typed, so the press below does not fall into the redraw
        pg.click('#ix-sres [data-sf=scope][data-v=links]'); wait_js(pg, "document.getElementById('ix-q').value === 'mail' && !!document.querySelector('#ix-sres .ix-ftabs') && !!document.querySelector('#ix-sres a.ix-r')", 5000)
        n = pg.evaluate("[document.getElementById('ix-q').value, [...document.querySelectorAll('#ix-sres .ix-ftabs button')].map(b => b.textContent), document.querySelectorAll('#ix-sres a.ix-r').length]")
        other = pg.evaluate("(() => { const w = [...document.querySelectorAll('#ix-sres a.ix-r .ix-rx > span')].map(x => x.textContent.split(' · ').pop().split(' › ')[0]); const b = [...document.querySelectorAll('#ix-sres .ix-ftabs button')].slice(1).find(x => !w.includes(x.textContent)); b.click(); return b.textContent; })()")
        wait_js(pg, "!!document.querySelector('#ix-sres .ix-none')", 5000); none = pg.inner_text('#ix-sres .ix-none')
        pg.click('#ix-sres .ix-none button'); wait_js(pg, "!document.querySelector('#ix-sres .ix-ftabs') && !!document.querySelector('#ix-sres .ix-rx mark')", 5000)
        kept = pg.evaluate("JSON.parse(localStorage.getItem('hub-sfilter'))")
        check('Q16 (1.89.4) Links shows its tabs to pick one, a press wins over a typed "info:", a tab without a match says so and Search Everything brings all back',
              whole and n[0] == 'mail' and n[1][0] == 'All Tabs' and len(n[1]) > 2 and n[2] > 0 and 'No matches in Links' in none and kept == {'scope': 'all', 'tab': ''}, (whole, n, other, none, kept))
        pg.set_viewport_size({'width': 1280, 'height': 430}); fits = until(lambda: pg.evaluate("(() => { const p = " + PANEL + ", r = p.getBoundingClientRect(); return !p.hidden && r.bottom <= innerHeight; })()"), 4000)
        check('Q17 (1.89.4) the panel is never taller than what you can see (on a phone the keyboard covers the rest)', bool(fits), pg.evaluate(PANEL + ".getBoundingClientRect().bottom"))
        check('Q8 no page error', not errs, errs)
        b.close()
finally:
    stop_all()
sys.exit(check.done())
