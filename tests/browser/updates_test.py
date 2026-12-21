#!/usr/bin/env python3
"""Settings > Updates in a real browser (1.86.17), against a local stand-in for GitHub: Check Now finds a newer version, the
GitHub button turns into Release Notes, Download and Check stages it, the website password applies it, Go Back returns, and a
zip chosen with Choose a Zip goes through the same review and applies too.
    python3 tests/browser/updates_test.py build/site-update-X.Y.Z.zip [--browser chromium|firefox|webkit]   (port 8991, stand-in 8124)"""
import hashlib, http.server, json, os, socketserver, sys, tempfile, threading
sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'lib'))
from helpers import PW, Site, Checks, stop_all, browser_login, wait_js, browser_name, launch, hold, page_errors, mutate_zip, zip_version
from playwright.sync_api import sync_playwright

if len(sys.argv) < 2: sys.exit(__doc__)
BROWSER = browser_name(); ZIP = sys.argv[1]; check = Checks()
CURV = zip_version(ZIP); _p = CURV.split('.'); NEXTV = '%s.%s.%d' % (_p[0], _p[1], int(_p[2]) + 1)
NEW = mutate_zip(ZIP, os.path.join(tempfile.mkdtemp(), 'site-update-%s.zip' % NEXTV), version=NEXTV)
BODY = open(NEW, 'rb').read()
ROUTES = {
    '/latest.json': json.dumps({'version': NEXTV, 'zip': 'http://127.0.0.1:8124/v%s/site-update-%s.zip' % (NEXTV, NEXTV), 'sha256': hashlib.sha256(BODY).hexdigest(),
                                'size': len(BODY), 'minPhp': '8.1', 'notes': 'A test release.', 'published': '2026-12-20T09:00:00Z'}).encode(),
    '/v%s/site-update-%s.zip' % (NEXTV, NEXTV): BODY,
}


class H(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        b = ROUTES.get(self.path)
        if b is None: self.send_response(404); self.end_headers(); return
        self.send_response(200); self.send_header('Content-Length', str(len(b))); self.end_headers(); self.wfile.write(b)


class TS(socketserver.ThreadingMixIn, http.server.HTTPServer): daemon_threads = True; allow_reuse_address = True


srv = TS(('127.0.0.1', 8124), H); threading.Thread(target=srv.serve_forever, daemon=True).start()
try:
    s = Site(ZIP, 8991)
    with sync_playwright() as p:
        b = launch(p, BROWSER); print('browser: %s %s' % (BROWSER, b.version))
        ctx = b.new_context(viewport={'width': 1360, 'height': 900}); pg = ctx.new_page(); errs = []
        page_errors(pg, errs)
        why = browser_login(pg, s.base); check('U0 logged in', not why, why)

        def updates(ready):
            pg.goto(s.base + '/web/settings/#updates'); wait_js(pg, ready, 20000)

        def still_in():   # an update keeps the login; the new page's code may take a moment to say so, so log in only if it does not
            pg.goto(s.base + '/web/links/', wait_until='domcontentloaded')
            try: wait_js(pg, "!!(window.HUB && HUB.isAdmin && HUB.isAdmin())", 8000)
            except TimeoutError: return browser_login(pg, s.base)
            return ''
        updates("!!document.querySelector('#ix-ghc')")
        before = pg.evaluate("[document.querySelector('.ix-tln.me .ix-ghb').textContent.trim(), !!document.querySelector('.ix-tln.new'), document.querySelector('[data-pill=updates]').textContent]")
        pg.click('#ix-ghc'); wait_js(pg, "!!document.querySelector('#ix-ghi')", 20000)
        gh = pg.evaluate("(() => { const n = document.querySelector('.ix-tln.new'), a = n.querySelector('.ix-ghb'); return [n === document.querySelector('.ix-tln'), n.querySelector('.ix-rc-t b').textContent, a.textContent.trim(), new URL(a.href).pathname, a.target, a.rel,"
                         " document.querySelector('#ix-ghi').textContent, /A test release\\./.test(n.textContent), document.querySelector('[data-pill=updates]').textContent]; })()")
        check('U1 (1.88.0) Check Now finds the newer version: it stands on top of the timeline with its notes, Release Notes (the latest release, in a new tab) and Update Now; the menu says New Version at once',
              before[0] == 'View on GitHub' and not before[1] and gh[:3] == [True, 'Version %s New Version' % NEXTV, 'Release Notes'] and gh[3].endswith('/releases/latest') and gh[4] == '_blank'
              and 'noopener' in gh[5] and gh[6] == 'Update Now' and gh[7] and gh[8] == 'New Version', (before, gh))

        pg.click('#ix-ghi'); wait_js(pg, "!!document.querySelector('#ix-upw')", 60000)
        staged = pg.evaluate("[document.querySelector('[data-body=zip] .ix-rc-t b').textContent, !document.querySelector('#ix-ghc'), document.querySelector('.ix-zipcard').textContent]")
        staged[2] = 'version ' + NEXTV in staged[2] and 'SHA-256' in staged[2]
        check('U2 Download and Check stages the download for review: "Version %s Ready to Apply", its fingerprint shown, and nothing applied yet' % NEXTV,
              staged == ['Version %s Ready to Apply' % NEXTV, True, True] and s.version() == CURV, (staged, s.version()))
        pg.click('#ix-uap'); wait_js(pg, "/Type your website password/.test(document.getElementById('ix-ue').textContent)", 5000)
        pg.fill('#ix-upw', PW); pg.click('#ix-uap'); wait_js(pg, "/Now on version/.test(document.getElementById('ix-ue').textContent)", 90000)
        check('U3 Apply Update asks for the website password first, then installs the new version', s.version() == NEXTV, (s.version(), pg.evaluate("document.getElementById('ix-ue').textContent")))

        still_in()
        updates("!!document.querySelector('[data-xo=back]')")
        bk = pg.evaluate("[...document.querySelectorAll('.ix-tln')].slice(0, 3).map(n => n.classList.contains('saved') ? n.querySelector('.ix-cl-v').textContent + n.querySelector('.ix-pill').textContent : '')")
        pg.click('[data-xo=back]'); pg.fill('#ix-bpw', PW); hold(pg, '#ix-ubk')
        wait_js(pg, "/Now on version/.test(document.getElementById('ix-be').textContent)", 90000)
        check('U4 Go Back says which version is saved and returns to it with the website password', CURV + 'Saved' in bk and s.version() == CURV, (bk, s.version()))

        still_in()
        updates("!!document.querySelector('[data-xo=zip]')")
        pg.click('[data-xo=zip]'); pg.set_input_files('#ix-ufile', NEW); wait_js(pg, "!!document.querySelector('#ix-upw')", 60000)
        up = pg.evaluate("document.querySelector('[data-body=zip] .ix-rc-t b').textContent")
        pg.fill('#ix-upw', PW); pg.click('#ix-uap'); wait_js(pg, "/Now on version/.test(document.getElementById('ix-ue').textContent)", 90000)
        check('U5 Choose a Zip uploads a zip, shows it for review and applies it with the website password', up == 'Version %s Ready to Apply' % NEXTV and s.version() == NEXTV, (up, s.version()))
        bad = [e for e in errs if 'Failed to load resource' not in e]
        check('U6 no page errors', not bad, bad)
        b.close()
finally:
    srv.shutdown(); stop_all()
sys.exit(check.done())
