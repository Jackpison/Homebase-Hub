#!/usr/bin/env python3
"""The whole site at a plain http address, the way most people open it on a home server (http://tower.local on Unraid, CasaOS, a NAS). Browsers
treat 127.0.0.1 as secure and leave some rules out there, so the other tests cannot see what breaks: until 1.89.16 Tools stayed empty, because its
security policy asked for its own files over https. A small server in front adds each
page's policy from its own .htaccess, as Apache sends it.
    python3 tests/browser/plain_http_test.py build/site-update-X.Y.Z.zip   (ports 8994 and 8996)"""
import http.client, http.server, os, re, sys, threading
sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'lib'))
from helpers import Site, Checks, browser_login, browser_name, page_errors, until, wait_js
from playwright.sync_api import sync_playwright

if len(sys.argv) < 2: sys.exit(__doc__)
check = Checks()
if browser_name() != 'chromium':
    print('skipped: only Chromium can be told that a made-up name is this computer'); sys.exit(0)

READY = {'tools': "document.querySelectorAll('a[href*=\"#/tool/\"]').length > 20", 'files': "!!document.getElementById('newb')", 'settings': "!!document.querySelector('#ix-page')"}
s = Site(sys.argv[1], 8994); B = 'http://tower.local:8996'
try:
    policy = {}
    for app in ('links', 'info', 'cards', 'tasks', 'files', 'tools', 'settings'):
        f = os.path.join(s.dir, 'web', app, '.htaccess'); t = open(f, encoding='utf-8').read() if os.path.isfile(f) else ''
        m = re.search(r'^\s*Header (?:always )?set Content-Security-Policy "([^"]+)"', t, re.M)
        if m: policy['/web/%s/' % app] = m.group(1)

    class Front(http.server.BaseHTTPRequestHandler):
        """Stands in front of PHP's test server and adds each page's policy, as Apache does (the test server ignores .htaccess)."""
        protocol_version = 'HTTP/1.1'

        def do_GET(self):
            c = http.client.HTTPConnection('127.0.0.1', 8994, timeout=30); size = int(self.headers.get('Content-Length') or 0)
            c.request(self.command, self.path, self.rfile.read(size) if size else None, dict(self.headers)); r = c.getresponse(); body = r.read()
            self.send_response(r.status)
            for k, v in r.getheaders():
                if k.lower() not in ('connection', 'transfer-encoding', 'content-length', 'content-security-policy', 'date', 'server'): self.send_header(k, v)
            rule = next((v for k, v in policy.items() if self.path.split('?')[0].startswith(k)), '')
            if rule: self.send_header('Content-Security-Policy', rule)
            self.send_header('Content-Length', str(len(body))); self.end_headers(); self.wfile.write(body); c.close()
        do_POST = do_GET

        def log_message(self, *a): pass
    front = http.server.ThreadingHTTPServer(('127.0.0.1', 8996), Front); front.daemon_threads = True; threading.Thread(target=front.serve_forever, daemon=True).start()
    with sync_playwright() as p:
        b = p.chromium.launch(args=['--no-sandbox', '--host-resolver-rules=MAP tower.local 127.0.0.1'])
        ctx = b.new_context(viewport={'width': 1300, 'height': 850}); pg = ctx.new_page(); why = browser_login(pg, B)
        check('PH1 logging in works at a plain http address, which the browser does not count as secure', why == '' and pg.evaluate('isSecureContext') is False, why)
        bad = []
        ctx.on('requestfailed', lambda r: bad.append('failed: %s %s' % (r.url[-60:], r.failure))); page_errors(pg, bad)
        for app in ('tools', 'links', 'info', 'cards', 'tasks', 'files', 'settings', 'home'):
            bad.clear(); there = True
            try:
                pg.goto(B + ('/' if app == 'home' else '/web/%s/' % app), wait_until='domcontentloaded'); wait_js(pg, "!!(window.HUB && HUB.isAdmin()) && document.readyState === 'complete' && (" + READY.get(app, 'true') + ')', 12000)
            except Exception as e: there = str(e)[:120]
            left = [x for x in bad if 'ERR_ABORTED' not in x]   # (the page before, left while it was still asking)
            check('PH2 %s opens at a plain http address, with every file it asks for' % app, there is True and not left, (there, left[:3]))
        pg.goto(B + '/web/files/'); wait_js(pg, "!!document.getElementById('none') && !document.getElementById('none').hidden", 10000); t = pg.evaluate("document.getElementById('none').innerText")
        check('PH4 Files says at once that it needs https there, and offers no upload that cannot work', 'needs an https address' in t and 'Upload' not in t, t[:200])
        pg.goto(B + '/web/tools/#/tool/qr-generator'); wait_js(pg, "!!document.querySelector('main textarea, main input')", 10000)
        check('PH3 a tool opens there too', pg.evaluate("!!document.querySelector('main textarea, main input')"))

        # copying: a page has no clipboard there, so an older way does it (the text is pasted into a box to see what arrived)
        def pasted():
            pp = ctx.new_page(); pp.goto(B + '/web/tools/#/tool/json-formatter'); wait_js(pp, "!!document.querySelector('main textarea')", 10000)
            pp.click('main textarea'); pp.keyboard.press('Control+V'); t = pp.evaluate("document.querySelector('main textarea').value"); pp.close(); return t
        pg.goto(B + '/web/tools/#/tool/number-to-words'); wait_js(pg, "!!document.querySelector('main input')", 10000); pg.fill('main input', '42')
        pg.get_by_role('button', name='Copy', exact=True).click(); pg.wait_for_selector('.toast'); said = pg.evaluate("document.querySelector('.toast').textContent"); t = pasted()
        check('PH5 Copy in a tool copies there', said == 'Copied' and 'forty' in t.lower(), (said, t[:80]))
        pg.goto(B + '/web/tasks/'); wait_js(pg, "!!(window.HUB && HUB.isAdmin()) && document.readyState === 'complete'", 15000)
        pg.evaluate("document.getElementById('sdlg').showModal()"); ok = pg.evaluate("HUB.copy('from an open window')"); t = pasted()
        check('PH6 copying from inside an open window works too', ok is True and t == 'from an open window', (ok, t[:80]))
        pg.goto(B + '/web/tools/#/tool/recorder'); wait_js(pg, "/https address/.test(document.querySelector('main').innerText)", 10000)
        check('PH7 the recorder says it needs https, and offers no button that cannot work', pg.get_by_role('button', name='Start Recording').count() == 0)
        pg.goto(B + '/web/settings/#security'); wait_js(pg, "!!document.querySelector('.ix-encs')", 15000); t = pg.evaluate("document.querySelector('.ix-encs').innerText")
        check('PH9 Lock Private Data says it needs https before anything is typed', 'needs an https address' in t and pg.locator('[data-xo=enc]').count() == 0, t[:250])
        # a change made before the page has heard from the server
        pg.goto('about:blank'); held = []; go = []
        pg.route('**/api.php?action=state', lambda route: route.continue_() if go else held.append(route))
        pg.goto(B + '/web/cards/', wait_until='domcontentloaded'); wait_js(pg, '!!(window.HUB && HUB.fetch)', 10000); until(lambda: held or pg.evaluate('0'), 10000)
        early = pg.evaluate("""() => { const e = HUB.state().admin === undefined; window.__st = null;
          HUB.fetch('/web/cards/api.php', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ cards: [], people: ['Early'], notes: '', banks: {}, settings: {} }) }).then(r => { window.__st = r.status; });
          return e; }""")
        go.append(1); [r.continue_() for r in held]
        wait_js(pg, 'window.__st !== null', 15000); st = pg.evaluate('window.__st')
        check('PH8 a change made before the login state arrived waits for it, instead of being refused', early is True and held and st == 200, (early, len(held), st))
        b.close()
finally: s.stop()
sys.exit(check.done())
