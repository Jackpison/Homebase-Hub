"""One site with demo data in one browser, for the tests that walk through the pages (pages_test.py and home_test.py; one file until 1.89.5).

  with page_site(__doc__, port) as k:      reads the zip and --browser from the command line, unzips, starts PHP, sets the site up, adds the
      k.b.new_context(...)                 demo data and starts the browser; ends all of it afterwards
  k.check(name, ok, extra)                 one PASS or FAIL line; k.finish() prints the total and ends the program
  k.handle                                 for context.route('**/*', k.handle): sends each page with the security policy Apache would send,
                                           and stops every request to another site
Nothing leaves this computer."""
import contextlib, http.cookiejar, json, os, re, shutil, subprocess, sys, tempfile, time, types, urllib.request, zipfile
from playwright.sync_api import sync_playwright
from helpers import SEED, browser_name, launch

UA = 'PagesTest/1.0'
PW = 'correct horse battery staple'


@contextlib.contextmanager
def page_site(doc, port):
    if len(sys.argv) < 2: sys.exit(doc)
    BROWSER = browser_name(); B = 'http://127.0.0.1:%d' % port; D = tempfile.mkdtemp(); res = []
    zipfile.ZipFile(sys.argv[1]).extractall(D)

    def check(name, ok, extra=''):
        res.append(bool(ok)); print(('PASS ' if ok else 'FAIL ') + name + ('' if ok or not extra else '  -> ' + str(extra)[:300]), flush=True)

    def finish():
        print('\n%d/%d passed' % (sum(res), len(res)))
        sys.exit(0 if res and all(res) else 1)

    cj = http.cookiejar.CookieJar(); op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cj))

    def call(a, b=None):
        rq = urllib.request.Request(B + '/web/hub/core/api.php?action=' + a, data=json.dumps(b).encode() if b is not None else None, headers={'User-Agent': UA, 'Content-Type': 'application/json'}, method='POST' if b is not None else 'GET')
        return json.loads(op.open(rq).read())

    php = subprocess.Popen(['php', '-S', '127.0.0.1:%d' % port, '-t', D], env=dict(os.environ, PHP_CLI_SERVER_WORKERS='6'), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        time.sleep(1); call('state')
        code = re.search(r'([A-Z0-9]{4}(?:-[A-Z0-9]{4})+|[A-Z0-9]{8,})', open(D + '/site-data/core/SETUP-CODE.php').read().replace('<?php', '')).group(1)
        check('P1 a new site can be set up', call('setup', {'code': code, 'password': PW}).get('ok'))
        subprocess.run(['php', SEED, D], capture_output=True)
        ver = re.search(r"define\('HUB', '([^']+)'\)", open(D + '/web/hub/core/lib/boot.php').read()).group(1)
        cookies = [{'name': c.name, 'value': c.value, 'url': B + '/'} for c in cj]
        # PHP's test server ignores .htaccess, so each page gets the security policy Apache would send, read from its own .htaccess
        CSP = {}
        for app in ('links', 'info', 'cards', 'tasks', 'tools', 'settings'):
            m = re.search(r'Header (?:always )?set Content-Security-Policy "([^"]+)"', open(D + '/web/%s/.htaccess' % app).read()) if os.path.isfile(D + '/web/%s/.htaccess' % app) else None
            if m: CSP['/web/%s/' % app] = m.group(1)
        def handle(r):
            u = r.request.url
            if not (u.startswith(B) or u.startswith(('data:', 'blob:'))): return r.abort()
            path = u[len(B):].split('#')[0].split('?')[0]
            # WebKit fails the requests of a page that Playwright fetched and handed over (seen in CI: P6 failed, P7 passed),
            # so there each page keeps only its own <meta> policy; Chromium, Firefox and the Apache job check the headers.
            if BROWSER != 'webkit' and r.request.resource_type == 'document' and path in CSP:
                resp = r.fetch(); h = dict(resp.headers); h['content-security-policy'] = CSP[path]; return r.fulfill(response=resp, headers=h)
            r.continue_()
        with sync_playwright() as p:
            b = launch(p, BROWSER); print('browser: %s %s' % (BROWSER, b.version))
            yield types.SimpleNamespace(BROWSER=BROWSER, B=B, D=D, b=b, call=call, check=check, finish=finish, cookies=cookies, ver=ver, CSP=CSP, handle=handle)
            b.close()
    finally:
        php.terminate(); shutil.rmtree(D, ignore_errors=True)
