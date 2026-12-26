#!/usr/bin/env python3
"""The Links page (1.89.19): its three Page Styles, folding, the color of each category, the row of categories on a phone, the page's own search and Edit,
and dragging that never sticks (a release the page did not see, leaving the window, a finger).
    python3 tests/browser/links_look_test.py build/site-update-X.Y.Z.zip [--browser chromium|firefox|webkit]   (port 8941)"""
import json, os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'lib'))
from helpers import Site, Checks, stop_all, browser_login, wait_js, browser_name, launch, until, page_errors
from playwright.sync_api import sync_playwright

if len(sys.argv) < 2: sys.exit(__doc__)
BROWSER = browser_name(); ZIP = sys.argv[1]; check = Checks()
RED = "data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCAyNCAyNCI+PHBhdGggZmlsbD0iI2U1NDg0ZCIgZD0iTTYgNmgxMnYxMkg2eiIvPjwvc3ZnPg=="   # a red square on nothing
CATS = [('ca', 'Mail', 0), ('cb', 'Money', 0), ('cc', 'Social', 1), ('cd', 'Reading', 2), ('ce', 'Travel', 3)]
ROWS = "[...document.querySelectorAll('.board .row .t')].map(e => e.textContent)"
IN = "[...document.querySelectorAll('section.cat[data-id=%s] .row .t')].map(e => e.textContent)"
STUCK = "[document.querySelectorAll('.ghost').length, document.body.classList.contains('dragging'), document.querySelectorAll('.placeholder').length]"
FREE = [0, False, 0]
STYLE = "k => { const c = document.documentElement.classList; c.remove('lk-classic', 'lk-panels'); if (k !== 'refined') c.add('lk-' + k); }"


def opened(pg, base):
    pg.goto(base + '/web/links/'); wait_js(pg, "!!(window.HUB && HUB.isAdmin()) && document.querySelectorAll('.board .row').length >= 20", 20000)


def grab(pg, sel, nth=0, dx=30, dy=40):
    r = pg.locator(sel).nth(nth).bounding_box(); x, y = r['x'] + r['width'] / 2, r['y'] + r['height'] / 2
    pg.mouse.move(x, y); pg.mouse.down(); pg.mouse.move(x + dx, y + dy, steps=5); return x, y


try:
    s = Site(ZIP, 8941)
    cats = [{'id': i, 'title': t, 'col': c, 'links': [{'title': '%s %d' % (t, n), 'url': 'https://%s%d.example/' % (i, n)} for n in range(1, 6)]} for i, t, c in CATS]
    cats[0]['links'][0]['icon'] = RED
    data = {'settings': {'mostN': 10}, 'tabs': [{'id': 't1', 'title': 'Daily', 'categories': cats}, {'id': 't2', 'title': 'Work', 'ribbon': '#4aa3ff', 'categories': []}]}
    r = s.req(s.base + '/web/links/api.php?action=save', json.dumps({'data': data}).encode(), 'POST', {'Content-Type': 'application/json', 'X-Requested-With': 'bookmarks', 'X-Hub-CSRF': s.csrf})
    if not r.get('ok'): sys.exit('could not save the links: %s' % r)
    for i in ('ca', 'cb'):
        for n in range(1, 6): s.req(s.base + '/web/links/api.php?action=visit', json.dumps({'url': 'https://%s%d.example/' % (i, n)}).encode(), 'POST', {'Content-Type': 'application/json', 'X-Requested-With': 'bookmarks', 'X-Hub-CSRF': s.csrf})
    with sync_playwright() as p:
        b = launch(p, BROWSER); ctx = b.new_context(viewport={'width': 1440, 'height': 800}); pg = ctx.new_page(); errs = []; page_errors(pg, errs); browser_login(pg, s.base); opened(pg, s.base)

        # ---- the header ----
        head = pg.evaluate("[[...document.querySelectorAll('#tabs .tab')].map(t => t.textContent), getComputedStyle(document.querySelector('.tab span')).textTransform, document.getElementById('q').offsetParent !== null, document.getElementById('editBtn').offsetParent !== null]")
        check('L1 a tab shows how many links it has, in normal letters; search and Edit are on the page', head == [['Daily25', 'Work0'], 'none', True, True], head)
        pg.fill('#q', 'mail 3'); until(lambda: pg.evaluate(ROWS) == ['Mail 3'], 5000); found = [pg.evaluate(ROWS), pg.text_content('.cat .count'), pg.locator('button.fold').count()]
        pg.keyboard.press('Escape'); until(lambda: len(pg.evaluate(ROWS)) == 25, 5000)
        check('L2 the page search leaves only what matches, with the number found; Escape brings everything back', found == [['Mail 3'], '1', 0] and len(pg.evaluate(ROWS)) == 25, found)

        # ---- the three styles ----
        look = {}
        for k in ('classic', 'refined', 'panels'):
            pg.evaluate(STYLE, k); until(lambda: pg.evaluate("getComputedStyle(document.querySelectorAll('.row > a.main')[1], '::after').opacity") == ('0' if k == 'classic' else '1'), 3000)
            look[k] = pg.evaluate("""(() => { const c = document.querySelector('.cat'), a = document.querySelectorAll('.row > a.main')[1], i = a.querySelector('.ico'), cs = getComputedStyle, z = cs(a, '::after');
              return { box: parseFloat(cs(c).borderRadius), icon: i.offsetWidth, list: cs(c.querySelector('.links')).display, host: z.content.includes('ca2.example'), seen: z.opacity, wide: document.documentElement.scrollWidth <= innerWidth }; })()""")
        check('L3 Classic: no boxes, small icons, the address waits for the pointer', look['classic'] == {'box': 0, 'icon': 18, 'list': 'block', 'host': True, 'seen': '0', 'wide': True}, look['classic'])
        check('L4 Refined: cards with icon tiles and the address in sight', look['refined'] == {'box': 18, 'icon': 36, 'list': 'block', 'host': True, 'seen': '1', 'wide': True}, look['refined'])
        check('L5 Panels: app icons side by side, names only', look['panels'] == {'box': 24, 'icon': 56, 'list': 'grid', 'host': False, 'seen': '1', 'wide': True}, look['panels'])
        until(lambda: pg.evaluate("document.querySelector('.row .ico').classList.contains('mono')"), 5000)
        tile = pg.evaluate("(() => { const i = document.querySelector('.row .ico'), c = getComputedStyle(i); return [getComputedStyle(i).getPropertyValue('--b').trim() || i.style.getPropertyValue('--b'), c.backgroundImage.startsWith('linear-gradient'), getComputedStyle(i.firstChild).filter]; })()")
        check('L6 Panels: a logo in one color becomes white on a tile of that color', tile[0].replace(' ', '') == 'rgb(229,72,77)' and tile[1] and 'invert' in tile[2], tile)

        # ---- the tabs' colors and Most Used (1.89.20) ----
        tab = pg.evaluate("[...document.querySelectorAll('#tabs .tab')].map(t => { const c = getComputedStyle(t.querySelector('svg')).color.match(/[\\d.]+/g).slice(0, 3).map(Number); return [Math.max(...c) - Math.min(...c) > (c.some(x => x > 1) ? 40 : .15), getComputedStyle(t).backgroundColor]; })")
        check('L25 every tab shows its color, and the open one is filled with it', [t[0] for t in tab] == [True, True] and tab[0][1] != tab[1][1], tab)
        rows = {}
        for w in (1536, 1100):
            pg.set_viewport_size({'width': w, 'height': 800})
            for k in ('refined', 'panels'):
                pg.evaluate(STYLE, k); rows[k, w] = pg.evaluate("(() => { const m = {}; const a = [...document.querySelectorAll('.most a')].map(x => x.getBoundingClientRect()); a.forEach(x => { m[Math.round(x.top)] = (m[Math.round(x.top)] || 0) + 1; }); return [Object.values(m), Math.max(...a.map(x => x.width)) - Math.min(...a.map(x => x.width)) < 1]; })()")
        check('L26 Most Used: ten links are one even row, or two of five on a narrower screen', all(v == [[10] if w == 1536 else [5, 5], True] for (k, w), v in rows.items()), rows)
        pg.set_viewport_size({'width': 1440, 'height': 800}); pg.evaluate(STYLE, 'classic')
        check('L27 Classic: Most Used has no lines above or below it', pg.evaluate("(() => { const c = getComputedStyle(document.querySelector('.most')); return c.borderTopWidth + c.borderBottomWidth; })()") == '0px0px')

        # ---- colors and folding ----
        cols = lambda: pg.evaluate("Object.fromEntries([...document.querySelectorAll('.cat')].map(c => [c.dataset.id, getComputedStyle(c.querySelector('.ct')).color]))")
        pg.evaluate(STYLE, 'refined'); c0 = cols(); check('L7 every category has a color of its own', len(set(c0.values())) == 5, c0)
        pg.click('section.cat[data-id=ca] .fold'); shut = pg.evaluate("[document.querySelector('section.cat[data-id=ca] .links').offsetParent === null, document.querySelector('section.cat[data-id=ca] .fold').getAttribute('aria-expanded'), localStorage.getItem('lk-shut')]")
        pg.reload(); wait_js(pg, "document.querySelectorAll('.cat').length === 5", 20000); kept = pg.evaluate("[document.querySelectorAll('.cat.shut').length, document.querySelectorAll('.cat:not(.shut)').length]")
        check('L8 pressing a name folds the category away, and this browser remembers it (its id, never its name)', shut == [True, 'false', '["ca"]'] and kept == [1, 4], (shut, kept))
        pg.click('#editBtn'); wait_js(pg, "document.body.classList.contains('editing') && document.getElementById('editBtn').textContent === 'Done'", 5000)
        pg.click('section.cat[data-id=ca] .addl'); pg.wait_for_selector('#linkDlg[open]'); op = pg.evaluate("document.querySelectorAll('.cat.shut').length"); pg.keyboard.press('Escape'); until(lambda: not pg.evaluate("document.getElementById('linkDlg').open"), 5000)
        check('L9 adding a link to a folded category opens it', op == 0, op)
        pg.click('section.cat[data-id=cb] .cat-head .more'); pg.click('#ix-pop button:has-text("Color…")'); pg.click('#ix-pop button:has-text("Pink")'); until(lambda: cols()['cb'] != c0['cb'], 5000); c1 = cols()
        pg.wait_for_load_state('networkidle'); saved = s.req(s.base + '/web/links/api.php?action=get')['data']['tabs'][0]['categories']
        check('L10 Color in the menu gives one category its own color, and it is saved', c1 == {**c0, 'cb': c1['cb']} and c0['cb'] != c1['cb'] and [c.get('color') for c in saved] == [None, '#ec4899', None, None, None], (c0, c1))
        pg.evaluate("[...document.querySelectorAll('section.cat .cat-head .more')][0].click()"); pg.click('#ix-pop button:has-text("Move…")'); pg.click('#ix-pop button:has-text("Column on the Right")'); until(lambda: pg.evaluate("document.querySelector('section.cat[data-id=ca]').parentElement.dataset.col") == '1', 5000); pg.keyboard.press('Escape')
        check('L11 moving a category does not change its color', cols() == c1, cols())

        # ---- dragging never sticks ----
        n = len(pg.evaluate(ROWS)); grab(pg, 'section.cat[data-id=cc] a.main'); held = pg.evaluate(STUCK)
        pg.evaluate("addEventListener('pointerup', e => e.stopImmediatePropagation(), { capture: true, once: true })"); pg.mouse.up(); pg.mouse.move(700, 300); lost = pg.evaluate(STUCK); pg.wait_for_load_state('networkidle')
        check('L12 a release the page never saw: the next move lets the link go', held == [1, True, 1] and lost == FREE and len(pg.evaluate(ROWS)) == n, (held, lost))
        was = pg.evaluate(ROWS); grab(pg, 'section.cat[data-id=cc] a.main', 1); pg.evaluate("dispatchEvent(new Event('blur'))"); left = pg.evaluate(STUCK); pg.mouse.up()
        check('L13 leaving the window in the middle of a drag puts the link back where it was', left == FREE and pg.evaluate(ROWS) == was, left)
        grab(pg, 'section.cat[data-id=cd] a.main', 2); pg.keyboard.press('Escape'); esc = pg.evaluate(STUCK); pg.mouse.up()
        check('L14 Escape puts it back too: no dashed box stays, no link is missing', esc == FREE and pg.evaluate(ROWS) == was, esc)
        o = pg.evaluate(IN % 'cd'); r2 = pg.locator('section.cat[data-id=cd] .row').nth(3).bounding_box(); grab(pg, 'section.cat[data-id=cd] a.main'); pg.mouse.move(r2['x'] + 60, r2['y'] + r2['height'] - 4, steps=6); pg.mouse.up(); until(lambda: pg.evaluate(IN % 'cd') != o, 5000)
        check('L15 a link dropped further down is there, and nothing is left behind', pg.evaluate(IN % 'cd') == o[1:4] + o[:1] + o[4:] and pg.evaluate(STUCK) == FREE, (o, pg.evaluate(IN % 'cd')))
        grab(pg, 'section.cat[data-id=cd] .fold', 0, 10, 14); mid = pg.evaluate(STUCK); pg.mouse.up(); pg.wait_for_load_state('networkidle')
        check('L16 a category is dragged by its name, and that does not fold it', mid[0] == 1 and pg.evaluate(STUCK) == FREE and pg.locator('.cat.shut').count() == 0, mid)
        pg.evaluate(STYLE, 'panels'); o = pg.evaluate(IN % 'ce'); r3 = pg.locator('section.cat[data-id=ce] .row').nth(1).bounding_box(); grab(pg, 'section.cat[data-id=ce] a.main .t'); pg.mouse.move(r3['x'] + r3['width'] - 6, r3['y'] + 40, steps=8); pg.mouse.up(); until(lambda: pg.evaluate(IN % 'ce') != o, 5000)
        check('L17 Panels: an icon goes to the place beside the one it is dropped on', pg.evaluate(IN % 'ce') == [o[1], o[0]] + o[2:] and pg.evaluate(STUCK) == FREE, (o, pg.evaluate(IN % 'ce')))
        check('L18 no page error on a computer', not errs, errs); ctx.close()

        # ---- a phone ----
        ctx = b.new_context(viewport={'width': 390, 'height': 700}, has_touch=True, is_mobile=BROWSER != 'firefox'); pg = ctx.new_page(); errs = []; page_errors(pg, errs); browser_login(pg, s.base); opened(pg, s.base)
        names = pg.evaluate("[...document.querySelectorAll('.jump button')].map(x => x.textContent)"); pg.locator('.jump button', has_text='Reading').tap()
        at = lambda: pg.evaluate("(() => { const j = document.querySelector('.jump').getBoundingClientRect(), c = document.querySelector('section.cat[data-id=cd]').getBoundingClientRect(), bar = document.getElementById('ix-bar').getBoundingClientRect(); return [scrollY > 200, Math.abs(c.top - j.bottom) < 24, j.top >= 0 && j.top < 90]; })()")
        until(lambda: at() == [True] * 3, 5000); check('L19 phone: the row of categories stays at the top and goes to the one you press', sorted(names) == sorted(t for _, t, _ in CATS) and at() == [True] * 3, (names, at()))
        if BROWSER == 'chromium':   # real touches need Chromium's own tools
            pg.evaluate("document.getElementById('editBtn').click()"); wait_js(pg, "document.querySelectorAll('.lgrip').length > 20", 5000); g = pg.locator('section.cat[data-id=cd] .lgrip').first; g.evaluate("e => e.scrollIntoView({ block: 'center', behavior: 'instant' })")
            r = g.bounding_box(); x, y = r['x'] + 8, r['y'] + 15; cd = ctx.new_cdp_session(pg); o = pg.evaluate(IN % 'cd')
            touch = lambda kind, yy=0: cd.send('Input.dispatchTouchEvent', {'type': kind, 'touchPoints': [] if kind == 'touchEnd' else [{'x': x, 'y': yy}]})
            touch('touchStart', y); [touch('touchMove', y + i * 15) for i in range(1, 7)]; mid = pg.evaluate(STUCK); touch('touchEnd'); until(lambda: pg.evaluate(IN % 'cd') != o, 5000)
            check('L20 phone: a link follows the finger by its dots and stays where the finger leaves it', mid == [1, True, 1] and pg.evaluate(STUCK) == FREE and pg.evaluate(IN % 'cd') != o and sorted(pg.evaluate(IN % 'cd')) == sorted(o), (mid, pg.evaluate(STUCK), o, pg.evaluate(IN % 'cd')))
        wide = []
        for w in (390, 320):
            pg.set_viewport_size({'width': w, 'height': 700})
            for k in ('classic', 'refined', 'panels'): pg.evaluate(STYLE, k); wide.append(pg.evaluate("document.documentElement.scrollWidth <= innerWidth"))
        check('L21 phone: no style is wider than the screen, at 390 and 320 px', all(wide), wide); check('L22 no page error on a phone', not errs, errs); ctx.close()

        # ---- a visitor ----
        ctx = b.new_context(viewport={'width': 1200, 'height': 700}); pg = ctx.new_page(); pg.goto(s.base + '/web/links/'); wait_js(pg, "document.querySelectorAll('.board .row').length >= 20", 20000)
        check('L23 a visitor has the search but no Edit button', pg.is_visible('#q') and not pg.is_visible('#editBtn'))
        raw = {'tabs': [{'title': t, 'categories': [{'title': c, 'links': [{'title': c, 'url': 'https://%s.example/' % c}]} for c in cs]} for t, cs in (('A', 'xyw'), ('B', 'z'))]}
        s.req(s.base + '/web/links/api.php?action=save', data=json.dumps({'data': raw}).encode(), method='POST', hdr={'Content-Type': 'application/json', 'X-Requested-With': 'bookmarks', 'X-Hub-CSRF': s.csrf})
        seen = []
        for _ in range(2):
            pg.goto(s.base + '/web/links/'); wait_js(pg, "document.querySelectorAll('.board .row').length === 3", 20000)
            seen.append(pg.evaluate("[...document.querySelectorAll('section.cat')].map(c => [c.dataset.id, c.style.getPropertyValue('--cat')])"))
        check('L24 (1.89.19) links brought in without ids keep the same ones on every load, so colors and folding stay', seen[0] == seen[1] and len({x[0] for x in seen[0]}) == 3, seen); ctx.close(); b.close()
finally: stop_all()
sys.exit(check.done())
