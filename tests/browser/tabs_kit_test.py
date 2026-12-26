#!/usr/bin/env python3
"""The tabs of Links and Info share one code base (1.63.0, hub/core/assets/tabs.js): drag to reorder (no arrow buttons), the Edit Tab window in the
Settings look, and a tab icon chosen from 16 (saved on the tab, kept by both servers, dropped when it is not one of them).
    python3 tests/browser/tabs_kit_test.py build/site-update-X.Y.Z.zip [--browser chromium|firefox|webkit]   (port 8986)"""
import json, os, subprocess, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'lib'))
from helpers import SEED, page_errors
from helpers import Site, Checks, stop_all, browser_login, wait_js, browser_name, launch, until, settle, TRACK_REQUESTS
from playwright.sync_api import sync_playwright

if len(sys.argv) < 2: sys.exit(__doc__)
BROWSER = browser_name(); ZIP = sys.argv[1]; check = Checks()


HEAD = """(() => { const q = s => document.querySelector(s), cs = (e, ks) => { const c = getComputedStyle(e); return ks.map(k => c[k]); }, on = q('#tabs .tab[aria-selected=true]'), off = q('#tabs .tab[aria-selected=false]');
  const box = ['height', 'fontSize', 'fontWeight', 'borderRadius', 'textTransform', 'paddingLeft'];
  return [cs(on, box), cs(off, box), cs(on.querySelector('svg'), ['width', 'height']), cs(on.querySelector('small'), ['fontSize']), cs(q('#q'), ['height', 'width', 'fontSize', 'borderRadius']), cs(q('#editBtn'), ['height', 'borderRadius', 'fontWeight']), q('#q').offsetParent !== null, q('#editBtn').offsetParent !== null, getComputedStyle(on).boxShadow.includes('inset'), getComputedStyle(off).boxShadow]; })()"""


def links_tabs(s):
    doc = json.loads(open(s.dir + '/site-data/links/bookmarks.php').read().split('\n', 1)[1])
    return doc['tabs']


def info_tabs(s):
    doc = json.loads(open(s.dir + '/site-data/info/info.php').read().split('\n', 1)[1])
    return doc['tabs']


try:
    s = Site(ZIP, 8986)
    subprocess.run(['php', SEED, s.dir], capture_output=True)
    s.php("""hub_write_guarded(hub_dir('links') . '/bookmarks.php', ['settings' => new stdClass, 'tabs' => [
        ['id' => 'ta', 'title' => 'Alpha', 'categories' => [['id' => 'c1', 'title' => 'One', 'col' => 0, 'links' => [['id' => 'l1', 'title' => 'First', 'url' => 'https://example.com/1']]]]],
        ['id' => 'tb', 'title' => 'Beta', 'categories' => [['id' => 'c2', 'title' => 'Two', 'col' => 0, 'links' => []]]],
        ['id' => 'tc', 'title' => 'Gamma', 'categories' => [['id' => 'c3', 'title' => 'Three', 'col' => 0, 'links' => []]]]]]);""")

    with sync_playwright() as p:
        b = launch(p, BROWSER); print('browser: %s %s' % (BROWSER, b.version))
        ctx = b.new_context(viewport={'width': 1280, 'height': 900}); ctx.add_init_script(TRACK_REQUESTS)
        pg = ctx.new_page(); errs = []; page_errors(pg, errs)
        why = browser_login(pg, s.base); check('K0 logged in', not why, why)

        def edit_on():
            pg.evaluate("document.querySelector('[data-hub=toggle]').click()"); pg.wait_for_selector('body.editing', timeout=10000)

        def order(sel):
            return pg.evaluate("sel => [...document.querySelectorAll(sel)].map(x => x.textContent.trim())", sel)

        def drag(sel_from, i_from, i_to):
            """Mouse drag of one tab onto the place of another. It starts once the page is still: a save answer that arrives during
            the drag redraws the tabs, and the drag would be lost (K6 failed so once in CI under load). Returns what was under the mouse."""
            settle(pg)
            boxes = pg.evaluate("sel => [...document.querySelectorAll(sel)].map(x => { const r = x.getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; })", sel_from)
            a, z = boxes[i_from], boxes[i_to]
            under = pg.evaluate("([x, y]) => { const e = document.elementFromPoint(x, y); return e ? e.tagName + (e.id ? '#' + e.id : '') + '.' + String(e.className && e.className.baseVal !== undefined ? e.className.baseVal : e.className).trim().replace(/ +/g, '.') : 'nothing'; }", [a[0] + a[2] / 3, a[1] + a[3] / 2])
            pg.mouse.move(a[0] + a[2] / 3, a[1] + a[3] / 2); pg.mouse.down()
            pg.mouse.move(a[0] + a[2] / 3 + 12, a[1] + a[3] / 2, steps=4)
            pg.mouse.move(z[0] + z[2] * 0.75, z[1] + z[3] / 2, steps=14)
            pg.mouse.up()
            pg.wait_for_timeout(300)
            return under

        # ---------------- Links ----------------
        pg.goto(s.base + '/web/links/'); wait_js(pg, "document.querySelectorAll('#tabs .tab').length >= 3", 20000)
        links_head = pg.evaluate(HEAD)
        edit_on()
        check('K1 Links: every tab has its pencil, and the arrow buttons are gone', pg.evaluate("document.querySelectorAll('#tabs .tabi .pen').length") == 3
              and pg.evaluate("document.querySelectorAll('#tabs .tab-ctrl, #tabs [aria-label*=\"Move tab\"]').length") == 0)
        pg.evaluate("document.querySelectorAll('#tabs .pen')[0].click()"); pg.wait_for_selector('#hubTabDlg[open]')
        d = pg.evaluate("""(() => { const d = document.getElementById('hubTabDlg'); return { x: !!d.querySelector('.ix-sh .ix-sx'), grp: d.querySelectorAll('.ix-grp').length,
            sw: d.querySelectorAll('input.ix-sw').length, icons: d.querySelectorAll('.hubt-ico').length, lay: !d.querySelector('#htLayBlock').hidden, hc: !d.querySelector('#htHcRow').hidden,
            title: d.querySelector('.ix-sh h3').textContent, del: !d.querySelector('#htDel').hidden }; })()""")
        check('K2 Links: Edit Tab is a Settings-look window (title and X, cards, two switches), with 16 icons and Default; no layout or headline colour', d['x'] and d['grp'] >= 2 and d['sw'] == 2 and d['icons'] == 17 and not d['lay'] and not d['hc'] and d['title'] == 'Edit Tab' and d['del'], d)
        col = pg.evaluate("[document.getElementById('htIcoBtn').getAttribute('aria-expanded'), document.getElementById('htIcons').hidden, getComputedStyle(document.getElementById('htIcons')).display, document.getElementById('htIcoCur').textContent.trim()]")
        check('K2b the Icon row is folded: the 16 icons are hidden when the window opens, and the row says which icon is in use', col == ['false', True, 'none', 'Default'], col)
        pg.click('#htIcoBtn'); opened = pg.evaluate("[document.getElementById('htIcoBtn').getAttribute('aria-expanded'), !document.getElementById('htIcons').hidden, document.querySelector('.hubt-ico[data-i=\"star\"]').offsetParent !== null]")
        pg.click('.hubt-ico[data-i="star"]')
        check('K2c ...pressing the row opens the icons, and choosing one is shown in the row (Star)', opened == ['true', True, True] and pg.evaluate("document.getElementById('htIcoCur').textContent.trim()") == 'Star', opened)
        check('K3 ...the chosen icon is marked', pg.evaluate("document.querySelector('.hubt-ico[data-i=\"star\"]').getAttribute('aria-checked')") == 'true')
        pg.click('#htSave'); until(lambda: links_tabs(s)[0].get('icon') == 'star', 10000)
        check('K4 saving keeps the icon on the tab (on the server) and the tab draws it', links_tabs(s)[0].get('icon') == 'star' and pg.evaluate("!!document.querySelector('#tabs .tabi:first-child svg.ti')"), links_tabs(s)[0])
        pg.evaluate("document.querySelectorAll('#tabs .pen')[0].click()"); pg.wait_for_selector('#hubTabDlg[open]'); pg.click('#htIcoBtn'); pg.click('#htIcoDef'); pg.click('#htSave')
        until(lambda: 'icon' not in links_tabs(s)[0], 10000)
        check('K5 Default takes the icon away again, and the tab goes back to its ribbon', 'icon' not in links_tabs(s)[0] and pg.evaluate("!document.querySelector('#tabs .tabi:first-child svg.ti')"))

        until(lambda: not pg.evaluate("document.getElementById('hubTabDlg').open"), 10000)
        n0 = order('#tabs .tabi .tab')
        under = drag('#tabs .tabi', 0, 2)
        until(lambda: [t['title'] for t in links_tabs(s)] != ['Alpha', 'Beta', 'Gamma'], 10000)
        got = [t['title'] for t in links_tabs(s)]
        check('K6 Links: dragging the first tab to the end moves it, and the new order is saved', got == ['Beta', 'Gamma', 'Alpha'], (n0, got, order('#tabs .tabi .tab'), 'under the mouse: ' + under))
        pg.focus('#tabs .tabi:first-child .tab'); pg.keyboard.press('Alt+ArrowRight')
        until(lambda: [t['title'] for t in links_tabs(s)][0] == 'Gamma', 10000)
        check('K7 Links: from the keyboard, Alt + Right moves the focused tab one place', [t['title'] for t in links_tabs(s)] == ['Gamma', 'Beta', 'Alpha'], [t['title'] for t in links_tabs(s)])
        pg.click('#tabs .tabi:nth-child(2) .tab'); until(lambda: pg.evaluate("document.querySelector('#tabs .tabi:nth-child(2) .tab').classList.contains('active')"), 5000)
        check('K8 a plain click on a tab (not a drag) still opens it', pg.evaluate("document.querySelector('#tabs .tabi:nth-child(2) .tab').classList.contains('active')"))

        # ---------------- Info ----------------
        pg.goto(s.base + '/web/info/'); wait_js(pg, "document.querySelectorAll('#tabs .tab:not(.add)').length >= 2", 20000)
        info_head = pg.evaluate(HEAD); counts = pg.evaluate("[...document.querySelectorAll('#tabs .tab small')].map(x => +x.textContent)")
        check('K9b (1.89.19) Links and Info draw the same header: tabs, search and Edit', info_head == links_head and info_head[6:9] == [True, True, True], (links_head, info_head))
        check('K9c each Info tab shows how many boxes it has', counts == [len(t['boxes']) for t in info_tabs(s)], counts)
        pg.fill('#q', 'e'); pg.wait_for_selector('#sres .sr'); wide = pg.viewport_size; pg.set_viewport_size({'width': 390, 'height': 800}); r = pg.evaluate("(() => { const r = document.getElementById('sres').getBoundingClientRect(); return [r.left >= 0, r.right <= innerWidth, document.documentElement.scrollWidth <= innerWidth]; })()")
        check('K9d phone: the results of the page search stay on the screen', r == [True] * 3, r); pg.set_viewport_size(wide); pg.fill('#q', ''); pg.keyboard.press('Escape')
        edit_on()
        names0 = order('#tabs .tabi .tab')
        pg.evaluate("document.querySelectorAll('#tabs .pen')[0].click()"); pg.wait_for_selector('#hubTabDlg[open]')
        d = pg.evaluate("""(() => { const d = document.getElementById('hubTabDlg'); return { x: !!d.querySelector('.ix-sh .ix-sx'), icons: d.querySelectorAll('.hubt-ico').length, lay: !d.querySelector('#htLayBlock').hidden,
            hc: !d.querySelector('#htHcRow').hidden, move: /Move (Left|Right)/.test(d.textContent), title: d.querySelector('.ix-sh h3').textContent }; })()""")
        check('K9 Info: the same window, with Layout and no Box Headline Color (1.79.3: it is set in each box), the same 16 icons, and no Move Left / Move Right', d['x'] and d['icons'] == 17 and d['lay'] and not d['hc'] and not d['move'] and d['title'] == 'Edit Tab', d)
        check('K10 ...a tab with no icon chosen is marked Default and draws the document icon', pg.evaluate("document.querySelector('#htIcoDef').getAttribute('aria-checked')") == 'true' and pg.evaluate("!!document.querySelector('#tabs .tabi:first-child svg.ti')"))
        pg.click('#htIcoBtn'); pg.click('.hubt-ico[data-i="globe"]'); pg.click('#htSave')
        until(lambda: info_tabs(s)[0].get('icon') == 'globe', 10000)
        check('K11 Info: the chosen icon is saved on the tab and drawn', info_tabs(s)[0].get('icon') == 'globe' and pg.evaluate("document.querySelector('#tabs .tabi:first-child svg.ti path').getAttribute('d')") != '', info_tabs(s)[0])
        until(lambda: not pg.evaluate("document.getElementById('hubTabDlg').open"), 10000)   # the window closes once the save is answered
        ids0 = [t['id'] for t in info_tabs(s)]
        drag('#tabs .tabi', 0, 1)
        until(lambda: [t['id'] for t in info_tabs(s)] != ids0, 10000)
        ids1 = [t['id'] for t in info_tabs(s)]
        check('K12 Info: dragging a tab moves it, and the order is saved with its icon kept', ids1[:2] == [ids0[1], ids0[0]] and [t for t in info_tabs(s) if t['id'] == ids0[0]][0].get('icon') == 'globe', (ids0, ids1))
        pg.focus('#tabs .tabi:first-child .tab'); pg.keyboard.press('Alt+ArrowRight')
        until(lambda: [t['id'] for t in info_tabs(s)] == ids0 or [t['id'] for t in info_tabs(s)][0] != ids1[0], 10000)
        check('K13 Info: Alt + Right moves the focused tab one place too', [t['id'] for t in info_tabs(s)][0] != ids1[0], [t['id'] for t in info_tabs(s)])

        # ---------------- both servers drop an icon that is not one of the 16 ----------------
        def call_info(body):
            return s.req(s.site_base + '/web/info/api.php', data=json.dumps(body).encode(), method='POST', hdr={'Content-Type': 'application/json', 'X-Hub-CSRF': s.csrf})
        cur = s.req(s.site_base + '/web/info/api.php?ih=1')
        lst = [{'id': t['id'], 'name': t['name'], 'color': t['color'], 'icon': ('<script>' if k == 0 else 'rocket' if k == 1 else t.get('icon', ''))} for k, t in enumerate(cur['tabs'])]
        r = call_info({'action': 'save_tabs', 'tabs': lst, 'rev': cur['rev']})
        got = [t.get('icon', '') for t in r['data']['tabs']] if r.get('ok') else r
        check('K14 Info: an icon that is not one of the 16 (markup, an unknown name) is dropped by the server', r.get('ok') and got[0] == '' and got[1] == '', got)
        r2 = call_info({'action': 'save_tabs', 'tabs': [{'id': t['id'], 'name': t['name']} for t in r['data']['tabs']], 'rev': r['data']['rev']})
        check('K15 ...and a request that does not send an icon keeps the one the tab has', r2.get('ok') and [t.get('icon', '') for t in r2['data']['tabs']] == got, r2)
        lk = s.req(s.site_base + '/web/links/api.php?action=get')
        data = lk['data']; data['tabs'][0]['icon'] = 'rocket'; data['tabs'][1]['icon'] = 'heart'
        r3 = s.req(s.site_base + '/web/links/api.php?action=save', data=json.dumps({'data': data, 'rev': lk.get('rev')}).encode(), method='POST', hdr={'Content-Type': 'application/json', 'X-Hub-CSRF': s.csrf, 'X-Requested-With': 'bookmarks'})
        ic = [t.get('icon') for t in links_tabs(s)]
        check('K16 Links: a save keeps only a known icon on each tab', ic[0] is None and ic[1] == 'heart', (ic, r3))
        # (1.79.3) the headline color is set in each box: Box Settings > Headline Color; it is saved on the box and drawn on its title only
        pg.goto(s.base + '/web/info/'); wait_js(pg, "document.querySelectorAll('#tabs .tab:not(.add)').length >= 2", 20000); edit_on()
        pg.evaluate("[...document.querySelectorAll('.box')].find(b => b.offsetParent).querySelector('[data-r=cfg]').click()"); pg.wait_for_selector('#bxdlg[open]')
        bx = pg.evaluate("[[...document.querySelectorAll('#bxdlg .ix-sb > h3')].map(h => h.textContent), document.querySelectorAll('#bxdlg .ix-sb > .ix-grp').length, document.querySelectorAll('#bxdlg .ix-grp .ix-rt').length, (() => { const d = document.querySelector('#bxdlg .ix-sb').getBoundingClientRect(); return [...document.querySelectorAll('#bxdlg button')].every(b => !b.offsetParent || b.getBoundingClientRect().right <= d.right + 1); })()]")
        check('K17b (1.86.4) Box Settings is three parts of rows with their icons (Size, Look, Reminder and Place), and no button runs past the window', bx == [['Size', 'Look', 'Reminder and Place'], 3, 6, True], bx)
        pg.click('#bxsw .swc[data-c="#3b82f6"]')
        check('K18 Box Settings has a Headline Color: the usual colors, and Use Default once one is picked', pg.get_attribute('#bxsw .swc[data-c="#3b82f6"]', 'aria-pressed') == 'true' and pg.is_enabled('#bxhcdef'))
        pg.click('#bxform button[type=submit]'); until(lambda: not pg.evaluate("document.getElementById('bxdlg').open"), 10000)
        saved = [b.get('hc') for t in info_tabs(s) for b in t['boxes']]
        drawn = pg.evaluate("[...document.querySelectorAll('.box')].filter(b => b.offsetParent).map(b => getComputedStyle(b.querySelector('.nh h2')).color)")
        check('K19 the color is saved on that box only, and its title is drawn in it', saved.count('#3b82f6') == 1 and 'rgb(59, 130, 246)' in drawn and drawn.count('rgb(59, 130, 246)') == 1, (saved, drawn))
        pg.evaluate("[...document.querySelectorAll('.box')].find(b => b.offsetParent).querySelector('[data-r=cfg]').click()"); pg.wait_for_selector('#bxdlg[open]')
        pg.click('#bxhcdef'); pg.click('#bxform button[type=submit]'); until(lambda: not pg.evaluate("document.getElementById('bxdlg').open"), 10000)
        until(lambda: [b.get('hc') for t in info_tabs(s) for b in t['boxes']].count('#3b82f6') == 0, 10000)
        check('K20 Use Default puts the box back to the normal text color', [b.get('hc') for t in info_tabs(s) for b in t['boxes']].count('#3b82f6') == 0)
        # (1.79.3) Edit Tab shows the color once (the square beside the name; Use Default only while one is set), and Info tabs have the grey divider like Links
        pg.evaluate("document.querySelector('#tabs .tab:not(.add)').closest('.tabi').querySelector('.pen').click()"); pg.wait_for_selector('#hubTabDlg[open]')
        d21 = pg.evaluate("({sw: document.querySelectorAll('#hubTabDlg .hubt-swc').length, look: [...document.querySelectorAll('#hubTabDlg h4')].some(h => h.textContent === 'Look'), def: !document.getElementById('htColorDef').offsetParent})")
        check('K21 Edit Tab has no second row of colors and no Look heading, and Use Default is hidden while the color is the default', d21['sw'] == 0 and not d21['look'] and d21['def'], d21)
        pg.evaluate("var c = document.getElementById('htColor'); c.value = '#3b82f6'; c.dispatchEvent(new Event('input', {bubbles: true}))")
        check('K22 ...and Use Default shows beside the color once one is set', pg.evaluate("!!document.getElementById('htColorDef').offsetParent"))
        pg.keyboard.press('Escape'); until(lambda: not pg.evaluate("document.getElementById('hubTabDlg').open"), 5000)
        # (1.82.6) pin a box and give it a reminder in Box Settings; a pinned box leads its tab, a due reminder shows as a chip and in Home's Today; Recently Edited First sorts
        pg.evaluate("document.querySelectorAll('#tabs .tab:not(.add)')[0].click()")
        until(lambda: pg.evaluate("document.querySelectorAll('.boxes:not([hidden]) .box').length") >= 2, 5000)
        pg.evaluate("[...document.querySelectorAll('.boxes:not([hidden]) .box')][1].querySelector('[data-r=cfg]').click()"); pg.wait_for_selector('#bxdlg[open]')
        pg.check('#bxpin'); pg.fill('#bxrem', '2020-01-02'); pg.click('#bxform button[type=submit]'); until(lambda: not pg.evaluate("document.getElementById('bxdlg').open"), 10000)
        until(lambda: any(b.get('pin') for t in info_tabs(s) for b in t['boxes']), 10000)
        sv = [(b.get('pin'), b.get('rem')) for t in info_tabs(s) for b in t['boxes'] if b.get('pin')]
        ord_ = pg.evaluate("(() => { const b = [...document.querySelectorAll('.boxes:not([hidden]) .box')]; return [b[1].style.order, b[0].style.order, [...b[1].querySelectorAll('.chip')].map(c => c.textContent + ':' + c.className)]; })()")
        pg.evaluate("document.getElementById('sortBtn').click()"); sortd = pg.evaluate("[document.getElementById('sortBtn').getAttribute('aria-pressed'), localStorage.getItem('ix-info-sort')]"); pg.evaluate("document.getElementById('sortBtn').click()")
        check('K25 (1.82.6) Info: Box Settings pins a box (it leads its tab and says Pinned) and sets a reminder (saved on the server, an old date shows as Overdue); Sort turns on and off',
              sv == [(True, '2020-01-02')] and ord_[0] == '0' and ord_[1] == '1' and any(c.startswith('Pinned') for c in ord_[2]) and any('Overdue' in c and 'due' in c for c in ord_[2]) and sortd == ['true', 'recent'], (sv, ord_, sortd))
        pg.goto(s.base + '/web/home/'); wait_js(pg, "!!document.querySelector('#wDock [data-w=today], #wCards [data-w=today]')", 20000)
        pg.click('#wDock [data-w=today], #wCards [data-w=today]'); until(lambda: 'Reminders From Info' in pg.evaluate("document.getElementById('wBody').textContent"), 8000)
        check('K26 (1.82.6) Home: a box whose reminder date has come shows in Today under Reminders From Info', 'Reminders From Info' in pg.evaluate("document.getElementById('wBody').textContent"))
        pg.goto(s.base + '/web/info/'); wait_js(pg, "document.querySelectorAll('#tabs .tab:not(.add)').length >= 2", 20000); edit_on()
        # (1.79.3) Links at its limit of 20 tabs: New Tab stays on the bar and says why
        lk = s.req(s.site_base + '/web/links/api.php?action=get'); data = lk['data']
        while len(data['tabs']) < 20: data['tabs'].append({'id': 'zz%06d' % len(data['tabs']), 'title': 'Extra %d' % len(data['tabs']), 'categories': []})
        s.req(s.site_base + '/web/links/api.php?action=save', data=json.dumps({'data': data, 'rev': lk.get('rev')}).encode(), method='POST', hdr={'Content-Type': 'application/json', 'X-Hub-CSRF': s.csrf, 'X-Requested-With': 'bookmarks'})
        pg.goto(s.base + '/web/links/'); wait_js(pg, "document.querySelectorAll('#tabs .tab:not(.add)').length >= 6", 20000); edit_on()
        check('K24 Links with 20 tabs still shows New Tab, and pressing it says the limit', pg.evaluate("!!document.querySelector('#tabs .tab.add')") and (pg.click('#tabs .tab.add') or True) and until(lambda: 'up to 20 tabs' in pg.inner_text('body'), 5000))
        check('K17 no page errors', not errs, errs)
        b.close()
finally:
    stop_all()
sys.exit(check.done())
