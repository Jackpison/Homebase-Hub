#!/usr/bin/env python3
"""Cards: the page's currency (1.89.16; it was rupees only), and what the page is for: a list of cards, never their numbers.
    python3 tests/browser/cards_money_test.py build/site-update-X.Y.Z.zip   (port 8995)"""
import io, json, os, sys, zipfile
sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'lib'))
from helpers import Site, Checks, browser_login, browser_name, launch, until, wait_js, page_errors
from playwright.sync_api import sync_playwright

if len(sys.argv) < 2: sys.exit(__doc__)
check = Checks(); s = Site(sys.argv[1], 8995); URL = s.base + '/web/cards/'; errs = []
OPEN = "!!(window.HUB && HUB.isAdmin()) && document.readyState === 'complete' && !!document.querySelector('#list').textContent.trim()"
CARD = {'owner': 'Me', 'bank': 'First Bank', 'name': 'Everyday', 'network': 'Visa', 'variant': '', 'limit': 125000, 'type': 'Paid', 'kind': 'Credit', 'fee': 95, 'expiry': '03/2033', 'remark': '', 'id': 0}


def saved(): return s.req(URL + 'api.php')


try:
    with sync_playwright() as p:
        b = launch(p, browser_name())

        def page(locale):
            pg = b.new_context(viewport={'width': 1300, 'height': 850}, locale=locale, accept_downloads=True).new_page(); page_errors(pg, errs); browser_login(pg, s.base)
            pg.goto(URL); wait_js(pg, OPEN, 20000); return pg
        look = "[document.getElementById('list').innerText, document.querySelector('label .cur').textContent, document.getElementById('tcur').options.length]"
        us, de, none = page('en-US'), page('de-DE'), page('en')
        a, c, d = us.evaluate(look), de.evaluate(look), none.evaluate(look)
        check('CM1 an empty Cards page says what it is for, and starts with the currency of the browser\'s country (dollars, euros; dollars when it names none)',
              'Never the card number, CVV or PIN' in a[0] and [a[1], c[1], d[1]] == ['($)', '(\u20ac)', '($)'] and a[2] > 20, (a, c, d))
        hint = us.evaluate("document.querySelector('#dlg .hint').textContent"); boxes = us.evaluate("[...document.querySelectorAll('#dlg input, #dlg select')].map(e => e.id).join(' ')")
        check('CM2 the card window has no place for a number, CVV or PIN, and says so', 'Never save a card number' in hint and not any(w in boxes.lower() for w in ('number', 'cvv', 'pin')), (hint, boxes))
        us.evaluate("document.getElementById('dlg').showModal()"); high = us.evaluate("[...document.querySelectorAll('#dlg label > span')].map(e => e.getBoundingClientRect().height)"); us.evaluate("document.getElementById('dlg').close()")
        check('CM2b the symbol stays on one line with its label', len(high) == 2 and max(high) < 30, high)
        # cards from before the choice: rupees, as they were
        s.req(URL + 'api.php', json.dumps({'cards': [CARD], 'people': ['Me'], 'notes': '', 'banks': {}, 'settings': {}}).encode(), 'POST', {'Content-Type': 'application/json', 'X-Hub-CSRF': s.csrf})
        us.reload(); wait_js(us, OPEN + " && /First Bank/.test(document.body.innerText)", 15000); t = us.evaluate("document.body.innerText")
        check('CM3 cards saved before the choice stay in rupees, also in an American browser', '\u20b91,25,000' in t and '$' not in t, t[:200])
        us.evaluate("[...document.querySelectorAll('[data-hub=item]')].find(e => e.getAttribute('data-hub-label') === 'Cards Settings').click()"); us.wait_for_selector('#tdlg[open]')
        was = us.evaluate("document.getElementById('tcur').value"); us.select_option('#tcur', 'EUR'); us.click('#tsave')
        until(lambda: (saved().get('settings') or {}).get('currency') == 'EUR', 8000); t = us.evaluate("document.body.innerText")
        check('CM4 Cards Settings > Currency changes every amount at once and is saved; the amounts stay', was == 'INR' and '\u20ac125,000' in t and '\u20ac95/yr' in t and '\u20b9' not in t and saved()['cards'][0]['limit'] == 125000, (was, t[:200]))
        us.reload(); wait_js(us, OPEN + " && /First Bank/.test(document.body.innerText)", 15000); check('CM5 ...and it is still there after a reload', '\u20ac125,000' in us.evaluate("document.body.innerText"))
        with us.expect_download() as dl: us.evaluate("document.querySelector('[data-a=xlsx]').click()")
        x = zipfile.ZipFile(io.BytesIO(open(dl.value.path(), 'rb').read())).read('xl/styles.xml').decode()
        check('CM6 the Excel file uses the same currency', '\u20ac' in x and '\u20b9' not in x, x[:300])
        # (1.90.0) two windows: the older one can not overwrite what the newer one saved
        two = us.context.new_page(); two.goto(URL); wait_js(two, OPEN + " && /First Bank/.test(document.body.innerText)", 15000)
        us.evaluate("D[0].remark = 'from the first window'; persist()"); until(lambda: saved()['cards'][0].get('remark') == 'from the first window', 8000)
        two.evaluate("D[0].limit = 5; persist()"); wait_js(two, "D[0].remark === 'from the first window'", 8000)
        c1 = saved()['cards'][0]; told = two.evaluate("/changed in another window/.test(document.body.innerText)")
        check('CM8 a change from an older window is refused, and that window shows the newest cards and says so', c1['remark'] == 'from the first window' and c1['limit'] == 125000 and told, (c1, told))
        two.evaluate("D[0].limit = 7; persist(); setTimeout(() => { D[0].fee = 8; persist() }, 350)"); until(lambda: saved()['cards'][0].get('fee') == 8, 8000); wait_js(two, "/^Saved/.test(document.getElementById('sync').textContent.trim())", 5000)
        c1 = saved()['cards'][0]; check('CM9 ...the change made again is saved, and two quick saves in one window never clash', c1['limit'] == 7 and c1['fee'] == 8 , c1)
        again = {k: v for k, v in saved().items()}; rev = again.pop('rev'); hd = {'Content-Type': 'application/json', 'X-Hub-CSRF': s.csrf}
        r1 = s.req(URL + 'api.php', json.dumps({**again, 'rev': 'old'}).encode(), 'POST', hd); check('CM10 the same save sent twice (its answer got lost) is not a clash', r1 == {'ok': True, 'rev': rev}, r1)
        check('CM7 no script error on the way', not errs, errs[:3])
        b.close()
finally: s.stop()
sys.exit(check.done())
