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
        check('CM7 no script error on the way', not errs, errs[:3])
        b.close()
finally: s.stop()
sys.exit(check.done())
