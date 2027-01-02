#!/usr/bin/env python3
"""The languages (1.90.0): Settings > General > Language, then the bar, the menu, the search, the login and Home in that language; what people typed is never
translated; the file is fetched once; plural forms; "Same as the Browser"; English asks for nothing; every language fits a small phone.
    python3 tests/browser/languages_test.py build/site-update-X.Y.Z.zip [--browser chromium|firefox|webkit]   (port 8951)"""
import json, os, re, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'lib'))
from helpers import Site, Checks, stop_all, browser_login, wait_js, browser_name, launch, until, browser_encrypt_on, browser_unlock, page_errors, settle, visit
from playwright.sync_api import sync_playwright

if len(sys.argv) < 2: sys.exit(__doc__)
BROWSER = browser_name(); ZIP = sys.argv[1]; check = Checks()
NAV = "[...document.querySelectorAll('#ix-bar .ix-links a')].map(a => a.textContent.trim())"
READY = "!!(window.HUB && HUB.lang === '%s') && !!document.querySelector('#ix-bar .ix-links a')"
HERE = "!!(window.HUB && HUB.lang === '%s') && !!document.querySelector('#wCards .wcard')"   # Home has no bar
WIDGETS = r"""require 'web/home/lib.php'; $x = load_site(); $w = $x['widgets']; $w['style'] = 'glance'; foreach ($w['list'] as &$i) $i['on'] = true; unset($i);
$w['countdown'] = ['name' => 'Home', 'date' => date('Y-m-d', time() + 86400 * %d)]; $x['widgets'] = $w; write_json(SITE_FILE, clean_site($x));"""


def go(pg, base, path, lang):
    visit(pg, base + path); wait_js(pg, HERE % lang if '/home/' in path else READY % lang, 15000); settle(pg)


try:
    s = Site(ZIP, 8951)
    data = {'settings': {}, 'tabs': [{'id': 't1', 'title': 'Settings', 'categories': [{'id': 'c1', 'title': 'Files', 'col': 0, 'links': [{'title': 'Home', 'url': 'https://a.example/'}]}]}]}   # names somebody typed that are also words of the interface
    r = s.req(s.base + '/web/links/api.php?action=save', json.dumps({'data': data}).encode(), 'POST', {'Content-Type': 'application/json', 'X-Requested-With': 'bookmarks', 'X-Hub-CSRF': s.csrf})
    if not r.get('ok'): sys.exit('could not save the links: %s' % r)
    s.php(WIDGETS % 5)
    with sync_playwright() as p:
        b = launch(p, BROWSER); ctx = b.new_context(viewport={'width': 1440, 'height': 900}, locale='en-GB'); pg = ctx.new_page(); errs = []; page_errors(pg, errs)
        asked = []; pg.on('request', lambda q: asked.append(q.url) if '/assets/lang/' in q.url else None)
        browser_login(pg, s.base); go(pg, s.base, '/web/links/', 'en')
        en = pg.evaluate(NAV)
        check('G1 a new site is in English and fetches no language file', en[:2] == ['Links', 'Info'] and not asked and pg.evaluate("localStorage.getItem('hub-lang')") is None, (en, asked))

        # ---- choosing it ----
        visit(pg, s.base + '/web/settings/#general'); wait_js(pg, "!!document.querySelector('#ix-lang')", 20000)
        opts = pg.evaluate("[...document.querySelectorAll('#ix-lang option')].map(o => [o.value, o.textContent])")
        check('G2 Settings lists English, Same as the Browser and 27 languages by their own names', len(opts) == 29 and opts[0][1] == 'English' and opts[1] == ['auto', 'Same as the Browser'] and ['sv', 'Svenska'] in opts and ['de', 'Deutsch'] in opts and ['ja', '日本語'] in opts, opts)
        pg.select_option('#ix-lang', 'sv'); wait_js(pg, "!document.getElementById('ix-sf').hidden && !document.getElementById('ix-save').disabled", 5000)
        pg.click('#ix-save'); wait_js(pg, READY % 'sv', 15000)
        sv = until(lambda: (lambda n: n if 'Länkar' in n else None)(pg.evaluate(NAV)), 10000)
        check('G3 saving it draws the bar in that language straight away', bool(sv) and 'Uppgifter' in sv and s.get('state').get('lang') == 'sv', sv)

        # ---- the bar, the menu, the search ----
        go(pg, s.base, '/web/links/', 'sv')
        typed = pg.evaluate("[document.querySelector('#tabs .tab span').textContent, document.querySelector('.cat .cat-title, .cat h2, .cat h3').textContent.trim().slice(0, 5), document.querySelector('.row .t').textContent, document.querySelector('#ix-bar .ix-brand, #ix-bar .ix-logo').textContent.trim()]")
        check('G4 names somebody typed stay as they are, even when they are words of the interface', typed[0].startswith('Settings') and typed[1] == 'Files' and typed[2] == 'Home', typed)
        check('G5 the bar has one language file, Settings and Links their own; each came once, then from this browser', sorted(u.split('/assets/lang/')[1].split('?')[0] for u in asked) == ['links/sv.js', 'settings/sv.js', 'sv.js'], asked)
        pg.reload(); wait_js(pg, READY % 'sv', 15000); settle(pg); check('G5b a reload asks for none of them again', len(asked) == 3, asked)

        # ---- Links: the page, its windows, its messages; the names somebody typed stay ----
        text = lambda sel: pg.evaluate("s => [...document.querySelectorAll(s)].map(e => e.innerText).join(' | ')", sel)
        pg.keyboard.press('e'); until(lambda: 'Lägg till kategori' in pg.evaluate("document.body.innerText"), 8000); body = pg.evaluate("document.body.innerText")
        check('L1 Links while editing', 'Lägg till kategori' in body and 'Add Category' not in body and 'Files' in body, body[:700])
        pg.hover('#grid .row'); pg.click('#grid .row button[aria-label="Redigera länk"]'); wait_js(pg, "document.getElementById('linkDlg').open", 5000); w = text('#linkDlg')
        check('L2 the window of a link', all(x in w for x in ('Adress', 'Namn', 'Extra länkar', 'Spara länk')) and 'Save Link' not in w, w)
        pg.locator('#linkDlg input').nth(1).fill('Save Link'); pg.click('#linkDlg .actions .primary')
        said = until(lambda: (lambda t: t if 'Länken har sparats' in t else None)(pg.evaluate("document.body.innerText")), 8000) or ''
        check('L3 the message is translated, the name in it is not', 'Länken har sparats: Save Link' in said, said[-400:])
        pg.click('#tabs .pen'); w = until(lambda: (lambda t: t if 'Spara flik' in t else None)(text('dialog[open], .ix-dlg.open')), 6000) or ''
        check('L4 the window of a tab', all(x in w for x in ('Redigera flik', 'Privat flik', 'Krypterad flik', 'Spara flik')) and 'Save Tab' not in w, w)
        pg.keyboard.press('Escape'); pg.keyboard.press('Escape'); go(pg, s.base, '/web/info/', 'sv')
        # ---- Info: the same ----
        pg.click('#editBtn'); pg.locator('[data-r="edit"]').first.click(); wait_js(pg, "!!document.querySelector('.box .form textarea') && !!document.querySelector('.box .form textarea').offsetParent", 5000); body = pg.evaluate("document.body.innerText")
        check('I1 Info while editing', all(x in body for x in ('Ny flik', '+ Lägg till ruta', 'Avbryt', 'Spara')) and 'Add Box' not in body and 'Save' not in body, body[:900])
        tips = pg.evaluate("[...document.querySelectorAll('.box .tools button')].filter(e => e.offsetParent).map(e => e.title || e.getAttribute('aria-label'))")
        check('I2 the formatting buttons, with their keys', 'Fet (Ctrl+B)' in tips and not [x for x in tips if x.startswith('Bold')], tips)
        pg.locator('.box .form textarea').first.fill('Save and Cancel'); pg.locator('.box .form [data-r="save"]').first.click()
        said = until(lambda: (lambda t: t if 'Rutan har sparats' in t else None)(pg.evaluate("document.body.innerText")), 8000) or ''
        check('I3 saving a box says so in Swedish and leaves the note alone', bool(said) and 'Save and Cancel' in said, said[-500:])
        pg.locator('[data-r="cfg"]').first.click(); w = until(lambda: (lambda t: t if 'Bredd' in t else None)(text('#bxdlg')), 6000) or text('#bxdlg')
        check('I4 the window of a box', all(x in w for x in ('Bredd', 'Höjd', 'Fäst högst upp', 'Ta bort ruta')) and not re.search('Width|Height|Pin|Delete', w), w)
        check('I5 the page says which language it is in', pg.evaluate("document.documentElement.lang") == 'sv')
        pg.keyboard.press('Escape'); go(pg, s.base, '/web/cards/', 'sv')
        # ---- Cards: an empty page, a new card, its row and the filters ----
        first = until(lambda: (lambda t: t if 'Inga kort än' in t else None)(pg.evaluate("document.body.innerText")), 8000) or ''
        check('C1 the empty Cards page', 'Lägg till ditt första kort' in first and 'No cards yet' not in first, first[:600])
        pg.click('text=Lägg till ditt första kort'); wait_js(pg, "document.getElementById('hdlg').open", 5000); w = text('#hdlg')
        check('C1b a new page asks for the people first', 'Lägg till innehavare' in w and 'Inga innehavare än' in w and 'Add Holder' not in w, w)
        pg.fill('#hname', 'Holder One'); pg.click('#hok'); wait_js(pg, "!document.getElementById('hdlg').open", 5000)
        pg.click('text=Lägg till ditt första kort'); wait_js(pg, "document.getElementById('dlg').open", 5000); w = text('#dlg')
        check('C2 the window of a card', all(x in w for x in ('Kortnamn', 'Innehavare', 'Årsavgift', 'Giltigt till')) and not re.search('Card Name|Annual|Expiry|Save', w), w)
        pg.fill('#bank', 'Any Bank'); pg.fill('#name', 'Save Limit'); pg.click('#saveBtn'); said = until(lambda: (lambda t: t if 'Kortet har lagts till' in t else None)(pg.evaluate("document.body.innerText")), 8000) or ''
        check('C3 a new card says so in Swedish and keeps its own name', 'Any Bank' in said and 'Save Limit' in said and 'Total gräns' in said, said[:700])
        pg.keyboard.press('Escape')

        # ---- Tasks: an empty page, a new task, its repeat, the views and the settings ----
        go(pg, s.base, '/web/tasks/', 'sv'); first = until(lambda: (lambda t: t if 'Inga uppgifter ännu' in t else None)(pg.evaluate("document.body.innerText")), 8000) or ''
        check('T1 the empty Tasks page', 'Lägg till din första uppgift' in first and 'No Tasks Yet' not in first and 'Analys' in first, first[:600])
        pg.click('text=Lägg till din första uppgift'); wait_js(pg, "document.getElementById('dlg').open", 5000)
        w = text('#dlg') + ' | ' + pg.evaluate("[...document.querySelectorAll('#dlg option')].map(o => o.textContent).join(' | ')")   # Firefox and WebKit leave the choices of a list out of innerText
        check('T2 the window of a task', all(x in w for x in ('Lägg till uppgift', 'Förfallodatum', 'Upprepas inte', 'Spara uppgift')) and not re.search('Due Date|Save|Repeat|Every|Remind', w), w)
        pg.fill('#e-name', 'Save Task'); pg.fill('#e-due', '2030-01-14'); pg.fill('#e-price', '250'); pg.click('#e-save'); said = until(lambda: (lambda t: t if '2030' in t and 'Save Task' in t else None)(pg.evaluate("document.querySelector('#list').innerText")), 8000) or ''
        check('T3 the new task keeps its name; the month and the weekday are Swedish', 'Save Task' in said and re.search('januari 2030', said, re.I) and 'jan. 2030' in said.lower(), said)
        reps = pg.evaluate("[{unit: 'month', n: 1, on: 'nth', nth: 2, dow: 1}, {unit: 'week', n: 2, wd: [1, 3]}, {unit: 'day', n: 3}, {unit: 'month', n: 1, on: 'last'}].map(r => repLabel(r))")
        check('T4 how a task repeats is said in Swedish', 'måndag' in reps[0] and '3' in reps[2] and not re.search('Every|Monthly|Mon |Last', ' '.join(reps)), reps)
        views = {k: (pg.click('#stats [data-view="%s"]' % k), text('main, #app'))[1] for k in ('cal', 'an', 'done')}
        check('T5 the calendar, the analytics and what is completed', all(x in views['cal'] for x in ('Största dagen', 'Månad', 'Vecka')) and 'Inget slutfört ännu' in views['done'] and not re.search('Biggest|This Month|Paid|Nothing|Month\\b', ' '.join(views.values())), views)
        day = pg.evaluate("tr('the next is {date}.', { date: '30. Dez.' }) + tr(' {date}. {name}…', { date: '4 May', name: 'a.' })")
        check('T6 a date that ends with a full stop gets no second one', day == 'the next is 30. Dez. 4 May. a.…', day)
        go(pg, s.base, '/web/tasks/', 'sv'); pg.click('#psets') if pg.evaluate("!!document.getElementById('psets').offsetParent") else pg.evaluate("document.getElementById('psets').click()"); wait_js(pg, "document.getElementById('sdlg').open", 5000); w = text('#sdlg')
        check('T7 Tasks Settings, without the row for how dates are written (the language says it)', 'Inställningar för Uppgifter' in w and 'Veckorad' in w and '16 Oct 2026' not in w and not re.search('Week Strip|Save|Follow\\b|Calendar', w), w)
        pg.keyboard.press('Escape')
        pg.evaluate("localStorage.setItem('tasks-view4', JSON.stringify({ view: 'cal', calV: 'week' }))"); go(pg, s.base, '/web/tasks/', 'sv'); pg.set_viewport_size({'width': 390, 'height': 844})
        tall = until(lambda: (lambda h: h if len(h) == 7 and min(h) > 60 else None)(pg.evaluate("[...document.querySelectorAll('.wcol')].map(e => e.clientHeight)")), 4000)
        check('T8 the week on a phone: the chosen day is as tall as the others', bool(tall), pg.evaluate("[...document.querySelectorAll('.wcol')].map(e => e.className + ' ' + e.clientHeight)"))
        pg.set_viewport_size({'width': 1440, 'height': 900})
        # ---- Files: an empty page, a file, its menu, a message, the words with another meaning elsewhere, the smallest phone ----
        PP = 'a long test passphrase 42'; why = browser_encrypt_on(pg, s.base, PP); go(pg, s.base, '/web/files/', 'sv')
        first = until(lambda: (lambda t: t if 'Ladda upp din första fil' in t else None)(pg.evaluate("document.body.innerText")), 8000) or pg.evaluate("document.body.innerText")
        check('F1 the empty Files page', not why and 'Ladda upp din första fil' in first and 'Mina filer' in first and not re.search('My Files|Trash|This folder|Upload Your', first), (why, first[:600]))
        pg.set_input_files('#pick', {'name': 'Move to Trash.txt', 'mimeType': 'text/plain', 'buffer': b'Save'}); why = browser_unlock(pg, PP, keep=True)
        got = until(lambda: pg.evaluate("!!document.querySelector('#list .row .nm[title=\"Move to Trash.txt\"]')"), 20000)
        check('F2 an uploaded file keeps its own name, even when it is words of the interface', not why and got, why)
        pg.click('#list .row .more'); w = text('.pm'); check('F3 the menu of a file', 'Byt namn' in w and 'Flytta till papperskorgen' in w and not re.search('Rename|Share|Download|Keep on', w), w)
        pg.evaluate("[...document.querySelectorAll('.pm button')].find(b => b.textContent === 'Stjärna' || b.textContent === HUB.tr('Star')).click()")
        until(lambda: pg.evaluate("!!document.querySelector('#list .stm')"), 8000); pg.click('#setbtn'); wait_js(pg, "document.getElementById('dlg').open", 5000); w = text('#dlg')
        check('F4 Files Settings', 'Lagringsgräns' in w and 'Inställningar för Filer' in w and not re.search('Storage|Save|Trash|Link|Tour', w), w)
        pg.keyboard.press('Escape'); s.post('settings', {'settings': {'lang': 'ko'}}); go(pg, s.base, '/web/files/', 'ko')
        two = pg.evaluate("[document.getElementById('newb').textContent.trim(), HUB.tr('New'), HUB.tr('New##files'), HUB.tr('Nothing##files')]")
        check('F5 "New" is one word in English and two in Korean: the button to make something, and new notifications', two[0] == two[2] == '새로 만들기' and two[1] == '새 알림' and two[3] == 'Nothing', two)
        s.post('settings', {'settings': {'lang': 'ru'}}); pg.set_viewport_size({'width': 320, 'height': 640}); go(pg, s.base, '/web/files/', 'ru'); wait_js(pg, "!!document.querySelector('#list .row .more')", 9000)
        out = lambda: pg.evaluate("[...document.querySelectorAll('.top > *, #dlg[open] *, .pm, .pm *')].filter(e => { const r = e.getBoundingClientRect(); return e.offsetParent && r.width && (r.right > 321 || r.left < -1); }).map(e => e.className + ' ' + e.textContent.slice(0, 40))")
        rows = pg.evaluate("[...document.querySelectorAll('.top > *')].filter(e => e.offsetParent).map(e => Math.round(e.getBoundingClientRect().top))"); o1 = out()
        pg.evaluate("document.querySelector('#list .row .more').click()"); o2 = out(); box = pg.evaluate("(r => [r.top, innerHeight - r.bottom])(document.querySelector('.pm').getBoundingClientRect())"); pg.keyboard.press('Escape')
        pg.evaluate("document.getElementById('stbtn').click()"); wait_js(pg, "document.getElementById('dlg').open", 5000); o3 = out(); pg.keyboard.press('Escape')
        check('F6 Russian, with its long words, on a 320 px phone: the buttons take two rows, and the menu and Storage stay on the screen', len({round(r / 20) for r in rows}) == 2 and not (o1 + o2 + o3) and min(box) >= 0, (rows, o1, o2, o3, box))
        s.post('settings', {'settings': {'lang': 'sv'}}); pg.set_viewport_size({'width': 1440, 'height': 900})
        go(pg, s.base, '/web/links/', 'sv')
        pg.click('#ix-bar [data-ix="account"]'); menu = until(lambda: (lambda t: t if 'Logga ut' in t else None)(pg.evaluate("document.body.innerText")), 5000) or ''
        check('G6 the gear menu', 'Redigera sidan' in menu and 'Logga ut' in menu and 'Log Out' not in menu, menu)
        pg.keyboard.press('Escape'); pg.keyboard.press('/'); wait_js(pg, "document.activeElement && document.activeElement.placeholder === 'Sök'", 5000)
        pg.keyboard.type('save link'); hit = until(lambda: pg.evaluate("(t => /Save Link/.test(t) && t)([...document.querySelectorAll('.ix-panel')].map(e => e.innerText).join(' '))"), 10000)
        pg.keyboard.press('Control+a'); pg.keyboard.type('zzqq'); none = until(lambda: 'Sök i Verktyg efter ”zzqq”' in pg.evaluate("document.body.innerText"), 10000)
        check('G7 the search finds your own words and offers Tools in that language', bool(hit) and bool(none), (hit, none))
        pg.keyboard.press('Escape')

        # ---- Home ----
        go(pg, s.base, '/web/home/', 'sv'); home = until(lambda: (lambda t: t if 'Månadskalender' in t and '5 dagar' in t else None)(pg.evaluate("document.body.innerText")), 10000) or pg.evaluate("document.body.innerText")
        check('G8 Home: the greeting, the date and the widgets', re.search('God (morgon|eftermiddag|kväll|natt)', home) and re.search('(måndag|tisdag|onsdag|torsdag|fredag|lördag|söndag) ', home) and '5 dagar' in home and 'Kladdblock' in home and 'Fokustimer' in home, home)
        check('G8b the name of your countdown is yours', re.search(r'^Home$', home, re.M), home)
        check('G8c the page says which language it is in', pg.evaluate("document.documentElement.lang") == 'sv')

        # ---- Home's windows: Widgets, Background, a theme you named, the question before something is deleted ----
        def sheet(q, button, sid):
            q.evaluate("document.body.classList.contains('editing') || document.getElementById('editBtn').click()"); wait_js(q, "document.body.classList.contains('editing')", 8000)
            q.evaluate("b => document.querySelector('[data-hub=item][data-open=\"' + b + '\"]').click()", button); wait_js(q, "!!document.querySelector('#%s[open]')" % sid, 8000)
            return q.evaluate("i => document.getElementById(i).innerText", sid)
        s.php("require 'web/home/lib.php'; $x = load_site(); $x['bg']['themes'] = [['id' => 'aaaaaaaa', 'name' => 'Online', 'items' => ['design:balatro']]]; $x['bg']['custom'] = [['id' => 'cust1', 'name' => 'Hills', 'kind' => 'image', 'url' => 'https://photos.example/{random}.jpg']]; write_json(SITE_FILE, clean_site($x));")
        s.post('settings', {'settings': {'lang': 'de'}}); go(pg, s.base, '/web/home/', 'de')
        w = sheet(pg, 'widgetsSheet', 'widgetsSheet')
        check('H1 the Widgets window: its groups, names and buttons', all(x in w.lower() for x in ('zeit', 'deine sachen', 'weltuhr', 'widgets speichern')) and not re.search(r'Your Stuff|World Clock|Save Widgets', w, re.I), w[:900])
        check('H1b the arrows say what they move', pg.evaluate("!!document.querySelector('#wList [aria-label*=\"Weltuhr\"]')"))
        go(pg, s.base, '/web/home/', 'de'); g = sheet(pg, 'bgSheet', 'bgSheet')
        check('H2 the Background window and its tabs', 'Hintergrund speichern' in g and pg.evaluate("[...document.querySelectorAll('.bgtabs button')].map(b => b.textContent.trim())") == ['Allgemein', 'Animiert', 'Quellen', 'Uploads'], g[:700])
        check('H3 the name of your own theme is yours, the built-in one is translated', pg.evaluate("[...document.querySelectorAll('.theme')].filter(t => /aaaaaaaa/.test(t.outerHTML)).map(t => t.querySelector('.theme-nm').textContent.trim())") == ['Online'] and 'Animationen' in g, (pg.evaluate("[...document.querySelectorAll('.theme')].map(t => t.dataset.theme + '=' + t.innerText)"), g[:700]))
        pg.evaluate("document.querySelector('[data-cedit]').click()"); wait_js(pg, "!!document.querySelector('#customSheet[open]')", 5000)
        pg.evaluate("document.getElementById('cDelete').click()"); wait_js(pg, "!!document.querySelector('#confirmSheet[open]')", 5000)
        ask = pg.evaluate("document.getElementById('confirmSheet').innerText")
        check('H4 the question before something is deleted', not re.search('Delete|removed|Cancel', ask) and 'Löschen' in ask and '„Delete“'.replace('Delete', 'Hills') in ask, ask)

        # ---- the kept copy is used only when it is text and <b> ----
        go(pg, s.base, '/web/links/', 'de')
        pg.evaluate("(() => { const k = JSON.parse(localStorage.getItem('hub-lang')); k.d['Settings'] = '<img src=x onerror=window.bad=1>'; localStorage.setItem('hub-lang', JSON.stringify(k)); })()")
        go(pg, s.base, '/web/links/', 'de')
        check('G8d a changed copy in the browser with other HTML in it is thrown away and fetched again', pg.evaluate("HUB.tr('Settings')") == 'Einstellungen' and not pg.evaluate("!!window.bad || /<img/.test(localStorage.getItem('hub-lang'))"), pg.evaluate("HUB.tr('Settings')"))

        # ---- numbers: Polish has three forms ----
        s.post('settings', {'settings': {'lang': 'pl'}}); go(pg, s.base, '/web/links/', 'pl')
        forms = pg.evaluate("[1, 2, 5, 22, 25].map(n => HUB.tr('{n} task|{n} tasks', { n }))")
        check('G9 numbers use the forms of the language', forms == ['1 zadanie', '2 zadania', '5 zadań', '22 zadania', '25 zadań'], forms)
        check('G9b a text without a translation stays in English', pg.evaluate("HUB.tr('Something new, {name}', { name: 'x' })") == 'Something new, x')

        # ---- a visitor ----
        v = b.new_context(viewport={'width': 390, 'height': 800}, locale='de-CH'); q = v.new_page(); page_errors(q, errs)
        visit(q, s.base + '/web/tasks/'); wait_js(q, "/prywatna/.test((document.querySelector('#ix-private') || {}).textContent || '')", 15000)
        check('G10 a visitor gets the private page and the login in the language of the site', q.evaluate("document.querySelector('#ix-private h1').textContent") == 'Zadania', q.evaluate("document.querySelector('#ix-private').textContent"))
        q.click('#ix-private button'); wait_js(q, "!!document.querySelector('#ix-pw')", 8000); q.fill('#ix-pw', 'wrong password'); q.keyboard.press('Enter')
        wrong = until(lambda: (lambda t: t if 'Błędne hasło' in t else None)(q.evaluate("document.body.innerText")), 10000)
        check('G11 a wrong password is explained in that language, with the tries left', bool(wrong) and re.search(r'Zosta(ła|ły|ło) \d+ pr', wrong), wrong or q.evaluate("document.body.innerText"))
        s.post('settings', {'settings': {'lang': 'auto'}}); go(q, s.base, '/web/links/', 'de')
        check('G12 Same as the Browser: a visitor with a German browser gets German', 'Aufgaben' in q.evaluate(NAV), q.evaluate(NAV)); v.close()
        go(pg, s.base, '/web/links/', 'en'); check('G12b and yours, in English, stays English', pg.evaluate(NAV)[:2] == ['Links', 'Info'] and pg.evaluate("localStorage.getItem('hub-lang')") is None, pg.evaluate(NAV))

        # ---- the Text Sizes window of Info (it comes with Settings, but opens on the page) ----
        s.post('settings', {'settings': {'lang': 'de'}}); go(pg, s.base, '/web/info/', 'de')
        pg.evaluate("(b => { b.dataset.hubAction = 'sizes'; document.body.append(b); b.click(); b.remove(); })(document.createElement('button'))"); wait_js(pg, "!!document.querySelector('#ix-dlg.open #ix-tzs')", 15000)
        z = pg.evaluate("document.querySelector('#ix-dlg').innerText")
        check('H6 the Text Sizes window', all(x in z for x in ('Textgrößen', 'Feldtitel', 'Größen speichern', 'Abbrechen')) and not re.search('Text Sizes|Box Text|Reset|Cancel', z), z)

        # ---- Settings: every section, a saved change, a message made from pieces, what stays in English, the longest words on the smallest phone ----
        s.post('settings', {'settings': {'lang': 'de'}}); s.php("@mkdir(HUB_DATA . '/core', 0755, true); file_put_contents(HUB_ROOT . '/old-copy.bak', 'x');")
        SECTS = {'general': 'Name der Website', 'appearance': 'Aussehen', 'features': 'Funktionen', 'security': 'Sicherheit', 'backup': 'Sichern & Wiederherstellen', 'notifications': 'Benachrichtigungen', 'logs': 'Protokolle', 'updates': 'Alle Versionen', 'health': 'Zustand'}
        ENGLISH = r'\b(Save|Turn (On|Off)|Choose|Your site|What You Get|Show|Never|Backup Now|Check (Now|Again)|Set Up|Last|Your Site|Password|Nothing|Open|Every)\b'
        def settings(q, sec, lang):
            q.goto('about:blank'); visit(q, s.base + '/web/settings/#' + sec); wait_js(q, "!!(window.HUB && HUB.lang === '%s') && !!document.querySelector('main .ix-sect, main .ix-rc, main .ix-lgsum')" % lang, 20000); settle(q)
        odd = []
        for sec, word in SECTS.items():
            settings(pg, sec, 'de'); w = pg.evaluate("[...document.querySelectorAll('.ix-snav, main')].map(e => { const c = e.cloneNode(true); c.querySelectorAll('.ix-tl, .ix-cl, .ix-cg, .ix-lgm, code, pre, svg').forEach(x => x.remove()); return c.textContent; }).join(' ')").replace('Keep Only the Last Version', '').replace('Any Bank Save Limit', '').replace('Save Link', '').replace('Save Task', '')   # what Backblaze calls it; names somebody typed
            left_ = re.findall(r'.{0,30}' + ENGLISH + r'.{0,30}', w)
            if (word not in w and sec != 'updates') or left_: odd.append((sec, word in w, re.search(r'.{0,40}' + ENGLISH + r'.{0,40}', w).group(0) if left_ else ''))
        check('S1 every section of Settings is in German; the notes of the versions stay as they were written', not odd, odd)
        settings(pg, 'general', 'de'); pg.fill('#ix-name', 'Never Open'); wait_js(pg, "!document.getElementById('ix-sf').hidden", 5000); bar = pg.evaluate("document.getElementById('ix-sf').innerText"); pg.click('#ix-save')
        kept = until(lambda: s.get('state').get('siteName') == 'Never Open', 10000)
        check('S2 the bar that saves, and a site name made of words of the interface', kept and 'peichern' in bar and 'Save' not in bar and pg.evaluate("document.getElementById('ix-name').value") == 'Never Open', bar)
        said = pg.evaluate("""['Saved a.hub and removed 5 older copies. Tested: it opens, and every part in it can be read.', '3 files are not part of this version of the site. 1 file was changed by hand.', 'Links has changed on another device. Close Settings and try again.',
            'Tab saved: Dr. Who. The End'].map(HUB.trm)""")
        check('S3 a message of several sentences, each with its own name and number', said[0] == 'a.hub gespeichert und 5 ältere Kopien entfernt. Getestet: Sie öffnet sich, und jeder Teil darin ist lesbar.' and '3 Dateien' in said[1] and '1 Datei ' in said[1] and said[2].startswith('Links wurde')
              and said[3].endswith(': Dr. Who. The End') and not said[3].startswith('Tab saved'), said)

        settings(pg, 'logs', 'de'); log = until(lambda: (lambda t: t if 'Any Bank' in t and 'Card added' not in t else None)(pg.evaluate("[...document.querySelectorAll('main .ix-lgt')].map(e => e.textContent).join(' | ')")), 8000)
        check('S4 Logs says the messages of every page in German, with the names in them as they were typed', bool(log) and 'Save Link' in log and not re.search('Task (added|saved)|Moved to|Link saved', log), re.findall(r'(?:Task (?:added|saved)|Moved to|Link saved).{0,60}', log) if log else pg.evaluate("document.querySelector('main').innerText")[:500])
        go(pg, s.base, '/web/info/', 'de'); pg.click('#ix-bell'); bell = until(lambda: (lambda t: t if t and 'Any Bank' in t and 'Card added' not in t else None)(text('#ix-nlist .ix-nm')), 8000)
        check('S5 and so does the bell, on any page', bool(bell), text('#ix-nlist')); pg.keyboard.press('Escape')

        # ---- every language on a small phone: nothing wider than the screen, every button of the phone menu inside it ----
        s.post('settings', {'settings': {'lang': 'en'}})   # a browser that is new here loads the page once more after the login when the site has another language
        ph = b.new_context(viewport={'width': 320, 'height': 640}); m = ph.new_page(); page_errors(m, errs); browser_login(m, s.base); wide = []; left = []; off = []
        for code in [o[0] for o in opts if o[0] not in ('en', 'auto')]:
            s.post('settings', {'settings': {'lang': code}}); go(m, s.base, '/web/info/', code)
            m.click('#ix-bar [data-ix="menu"]'); wait_js(m, "document.querySelector('#ix-drawer') && document.querySelector('#ix-drawer').classList.contains('open')", 5000)
            out = until(lambda: m.evaluate("(d => { const r = d.querySelector('nav, .ix-pn, .ix-drw') || d; const w = Math.min(320, r.getBoundingClientRect().right); if (r.getBoundingClientRect().left < 0) return null; return [[...d.querySelectorAll('button, a')].filter(e => e.offsetParent && e.getBoundingClientRect().right > w + 1).length, document.documentElement.scrollWidth > 320 ? 1 : 0]; })(document.querySelector('#ix-drawer'))"), 5000)
            if out != [0, 0]: wide.append((code, out))
            if m.evaluate("HUB.tr('Settings')") == 'Settings' or m.evaluate("HUB.tr('Search')") == 'Search': left.append(code)
            go(m, s.base, '/web/tasks/', code)   # the seven days: a word may not run into the next day
            day = m.evaluate("document.querySelectorAll('.wkd small').length !== 7 ? ['no week'] : [...document.querySelectorAll('.wkd small')].filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent)")
            if day: off.append((code, 'week', day))
            for sec in ('security', 'notifications', 'features') if code in ('el', 'ru', 'fi', 'de', 'ja') else ():   # the longest words, and one language without spaces
                settings(m, sec, code)
                cut = m.evaluate("[...document.querySelectorAll('main button, main b, main small, main .ix-pill')].filter(e => e.offsetParent && (e.getBoundingClientRect().right > 321 || e.clientWidth && getComputedStyle(e).display !== 'inline' && getComputedStyle(e).overflowX === 'visible' && e.scrollWidth > e.clientWidth + 2)).map(e => e.innerText.slice(0, 40))")
                if cut: off.append((code, sec, cut))
            visit(m, s.base + '/web/home/'); wait_js(m, "!!(window.HUB && HUB.lang === '%s') && !!document.querySelector('[data-hub=item][data-open=bgSheet]')" % code, 15000); sheet(m, 'bgSheet', 'bgSheet')
            for t in ('main', 'animated', 'sources', 'uploads'):
                m.evaluate("t => document.getElementById('bgt-' + t).click()", t)
                cut = m.evaluate("[...document.querySelectorAll('#bgSheet button, #bgSheet .switch')].filter(e => e.offsetParent && (e.getBoundingClientRect().right > 320 || e.getBoundingClientRect().left < 0 || e.tagName === 'BUTTON' && e.scrollWidth > e.clientWidth + 2)).map(e => (e.innerText || e.id || e.dataset.src || '').trim()).slice(0, 5)")
                if cut: off.append((code, t, cut))
        check('G13 all 27 languages: the phone menu fits a 320 px screen', not wide, wide)
        check('H5 all 27 languages at 320 px: every button of the Background window is whole, the seven days in Tasks stay in their own columns, and nothing in Settings is cut', not off, off[:8])
        check('G13b and each one is really loaded', not left, left)
        ph.close()
        check('G14 no errors on the page', not errs, errs[:5])
        b.close()
finally:
    stop_all()
sys.exit(check.done())
