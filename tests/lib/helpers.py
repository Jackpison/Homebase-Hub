"""Shared helpers for the tests that run a real site with PHP's built-in server (update_test.py, core_test.py,
update_attack_test.py, import_test.py, app_test.py). Nothing here is part of the update zip.

  site = Site(zip_path, port)          unzips into /tmp/site<port>, starts PHP, sets the site up, logs in
  site.get('state'), site.post('backup', {...})   API calls as the logged-in browser (cookies, User-Agent, CSRF token)
  other = site.client('another-browser/1.0')      a second browser on the same site, not logged in
  site.chunks(zip_path, name)          uploads a zip in 1 MB pieces, then update_check
  stop_all()                           ends every PHP server these helpers started
"""
import glob, hashlib, http.cookiejar, json, os, re, shutil, subprocess, sys, time, traceback, urllib.error, urllib.request, zipfile

UA = 'ghtest/1.0'
PW = 'correct horse battery staple'
HERE = os.path.dirname(os.path.abspath(__file__))   # tests/lib: these helpers, prepend.php, seed_demo.php
TESTS = os.path.dirname(HERE)
ROOT = os.path.dirname(TESTS)                        # the repository
FIX = os.path.join(TESTS, 'fixtures')                # files the tests open: PDFs, pictures, bookmark exports
SEED = os.path.join(HERE, 'seed_demo.php')           # invented demo data for Info and Cards
PREPEND = os.path.join(HERE, 'prepend.php')
_procs = []


def zip_core(p):
    """Where a release keeps its engine: web/hub/core from 1.50, web/core-data before."""
    return 'web/hub/core' if 'web/hub/core/manifest.json' in zipfile.ZipFile(p).namelist() else 'web/core-data'


def dir_core(d):
    """The same for an installed site."""
    return 'web/hub/core' if os.path.isfile(os.path.join(d, 'web/hub/core/manifest.json')) else 'web/core-data'


def zip_version(p):
    return re.search(r"define\('HUB', '([^']+)'\)", zipfile.ZipFile(p).read(zip_core(p) + '/lib/boot.php').decode()).group(1)


def sha(p): return hashlib.sha256(open(p, 'rb').read()).hexdigest()


def mutate_zip(src, dst, version=None, minphp=None):
    """A copy of a release zip with another version and/or minPhp, its file list kept consistent."""
    zin = zipfile.ZipFile(src); items = {i.filename: zin.read(i.filename) for i in zin.infolist()}
    core = zip_core(src)
    man = json.loads(items[core + '/manifest.json'])
    def put(n, data): items[n] = data; man['files'][n] = hashlib.sha256(data).hexdigest()
    if version:
        put(core + '/lib/boot.php', re.sub(r"define\('HUB', '[^']+'\)", "define('HUB', '%s')" % version, items[core + '/lib/boot.php'].decode()).encode())
        man['version'] = version
        for ch in ('web/hub/docs/CHANGELOG.md', 'web/docs/CHANGELOG.md'):
            if ch in items:
                x = items[ch].decode(); i = x.index('\n## '); put(ch, (x[:i] + '\n## %s\n\n### Test build\n\nTest build.\n\n---\n' % version + x[i:]).encode())
    if minphp: man['minPhp'] = minphp
    items[core + '/manifest.json'] = json.dumps(man).encode()
    with zipfile.ZipFile(dst, 'w', zipfile.ZIP_DEFLATED) as z:
        for n, d in items.items(): z.writestr(n, d)
    return dst


class Checks:
    """PASS/FAIL lines and a total, the same output every test script prints."""
    def __init__(self): self.res = []
    def __call__(self, name, cond, extra=''):
        self.res.append(bool(cond))
        print(('PASS ' if cond else 'FAIL ') + name + (('  -> ' + str(extra)[:300]) if (extra and not cond) else ''), flush=True)
        return bool(cond)
    def done(self):
        print('\n%d/%d passed' % (sum(self.res), len(self.res)))
        return 0 if self.res and all(self.res) else 1


class Client:
    """One browser: its own cookies, User-Agent and CSRF token."""
    def __init__(self, base, api, ua=UA):
        self.base, self.api, self.ua, self.csrf = base, api, ua, ''
        self.cj = http.cookiejar.CookieJar()
        self.op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(self.cj))
        self.last_status = 0

    def raw(self, url, data=None, method=None, hdr=None, timeout=300):
        """(status, headers, body bytes) without JSON decoding."""
        h = {'User-Agent': self.ua}; h.update(hdr or {})
        rq = urllib.request.Request(url, data=data, headers=h, method=method)
        try:
            r = self.op.open(rq, timeout=timeout); return r.status, dict(r.headers), r.read()
        except urllib.error.HTTPError as e:
            return e.code, dict(e.headers), e.read()

    def req(self, url, data=None, method=None, hdr=None):
        st, hd, b = self.raw(url, data, method, hdr)
        self.last_status = st
        try: j = json.loads(b or b'{}')
        except Exception: j = {'error': b[:300].decode('latin1'), '_notjson': True}
        if not isinstance(j, dict): j = {'_value': j}
        if st >= 400: j['_status'] = st
        return j

    def get(self, a, qs=''): return self.req(self.api + '?action=' + a + qs)

    def post(self, a, b=None, qs='', csrf=True):
        h = {'Content-Type': 'application/json'}
        if csrf: h['X-Hub-CSRF'] = self.csrf
        return self.req(self.api + '?action=' + a + qs, data=json.dumps(b if b is not None else {}).encode(), method='POST', hdr=h)

    def login(self, pw=PW):
        """Logs in (no two-step). Returns the reply; keeps the CSRF token."""
        self.get('state')
        r = self.post('login', {'password': pw}, csrf=False)
        if r.get('ok') and r.get('csrf'): self.csrf = r['csrf']
        elif r.get('ok'): self.csrf = self.get('state').get('csrf', '')
        return r


class Site(Client):
    """A site installed from a zip and served by PHP's built-in server. The constructor sets it up with PW and logs in.
    sub='hub' installs it in a sub-folder (/hub/)."""
    def __init__(self, zp, port, sub='', setup=True, prepend=True, home_theme=None):
        self.port = port
        self.root = '/tmp/site%d' % port
        shutil.rmtree(self.root, ignore_errors=True); os.makedirs(self.root)
        self.dir = os.path.join(self.root, sub) if sub else self.root
        os.makedirs(self.dir, exist_ok=True)
        zipfile.ZipFile(zp).extractall(self.dir)
        env = dict(os.environ, PHP_CLI_SERVER_WORKERS='6')   # one worker deadlocks the updater's self-check
        cmd = ['php'] + (['-d', 'auto_prepend_file=' + PREPEND] if prepend else []) + ['-S', '127.0.0.1:%d' % port, '-t', self.root]
        self.p = subprocess.Popen(cmd, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        _procs.append(self.p)
        self.host = 'http://127.0.0.1:%d' % port
        base = self.host + ('/' + sub if sub else '')
        self.site_base = base
        super().__init__(base, None)
        for _ in range(50):
            try: urllib.request.urlopen(self.host + '/', timeout=2); break
            except urllib.error.HTTPError: break
            except Exception: time.sleep(0.1)
        if setup: self.setup()
        # home_theme='designs' starts the site on the Animated Designs (designs_test); a new site starts on the Starter photos
        if setup and home_theme: self.php("require '%s/web/home/lib.php'; $s = load_site(); $s['bg']['theme'] = '%s'; write_json(SITE_FILE, clean_site($s));" % (self.dir, home_theme))

    def setup(self, pw=PW):
        self.get('state')
        old = self.dir + '/site-data/core/SETUP-CODE.php'   # a release before 1.89.9 (the update tests start from one) wants the code it wrote here
        code = re.search(r'\b[A-Z0-9]{4}-[A-Z0-9]{4}\b', open(old).read()).group(0) if os.path.isfile(old) else ''
        r = self.post('setup', dict({'code': code} if code else {}, password=pw)); assert r.get('ok'), r
        self.csrf = r.get('csrf') or self.get('state').get('csrf', ''); assert self.csrf, r
        return r

    # the engine's address follows the layout the site has now (an update or Go Back can change it)
    @property
    def core(self): return dir_core(self.dir)
    @property
    def api(self): return self.site_base + '/' + self.core + '/api.php'
    @api.setter
    def api(self, v): pass

    def client(self, ua='other-browser/2.0'): return Client(self.base, self.api, ua)

    def php(self, code):
        """Runs PHP inside this site (boot.php loaded) and returns stdout."""
        prog = "chdir(%r); require %r; %s" % (self.dir, self.dir + '/' + self.core + '/lib/boot.php', code)
        return subprocess.run(['php', '-r', prog], capture_output=True, text=True).stdout

    def chunks(self, zp, name, raw=None):
        raw = open(zp, 'rb').read() if raw is None else raw
        n = max(1, -(-len(raw) // 1048576)); id = os.urandom(8).hex()
        for i in range(n):
            r = self.req(self.api + '?action=update_chunk&id=%s&i=%d&n=%d' % (id, i, n), data=raw[i*1048576:(i+1)*1048576], method='POST', hdr={'Content-Type': 'application/octet-stream', 'X-Hub-CSRF': self.csrf})
            if not r.get('ok'): return r
        return self.post('update_check', {'name': name})

    def version(self): return open(self.dir + '/' + self.core + '/lib/boot.php').read().split("define('HUB', '")[1].split("'")[0]
    def clean(self):
        sc = self.get('files_scan'); return (len(sc.get('changed', [])), len(sc.get('missing', [])), len(sc.get('extra', [])), sc.get('matched'))
    def incoming(self): return [os.path.basename(f) for f in glob.glob(self.dir + '/site-data/updates/incoming*')]
    def stop(self):
        try: self.p.terminate(); self.p.wait(5)
        except Exception: pass


def stop_all():
    for p in _procs:
        try: p.terminate()
        except Exception: pass


# ---------- browsers (Playwright) ----------
BROWSERS = ('chromium', 'firefox', 'webkit')


def browser_name(argv=None):
    """Takes --browser chromium|firefox|webkit (default chromium) out of sys.argv and returns it."""
    argv = sys.argv if argv is None else argv
    name = 'chromium'
    if '--browser' in argv:
        i = argv.index('--browser')
        if i + 1 >= len(argv) or argv[i + 1] not in BROWSERS: raise SystemExit('--browser needs one of: ' + ', '.join(BROWSERS))
        name = argv[i + 1]; del argv[i:i + 2]
    return name


def launch(p, name, ua='', tz='', worker=False):
    """Starts that browser. --no-sandbox is a Chromium switch (needed in containers); the others do not take it.
    ua: the made-up browser name the test's contexts use. Firefox sends its real name with a keepalive request all the same, and the
    site, which ties a login to one browser, then logs it out: so there the whole browser gets that name.
    tz: the time zone for the whole browser: a context's own time zone does not reach a service worker in Firefox.
    worker: this test is about the site's service worker, so it runs in every browser (see below)."""
    more = {}
    if name == 'firefox' and ua: more['firefox_user_prefs'] = {'general.useragent.override': ua}
    if name == 'firefox' and tz: more['env'] = dict(os.environ, TZ=tz)
    b = getattr(p, name).launch(args=['--no-sandbox'] if name == 'chromium' else [], **more)
    if name == 'webkit' and not worker:
        # Once the site's service worker runs, WebKit no longer shows Playwright the requests of the page, so a made-up answer never
        # arrives. So the worker stays off there, except in the tests that are about it.
        new = b.new_context; b.new_context = lambda **k: new(**{'service_workers': 'block', **k})
    return b


# Every engine fires this event when its security policy refuses something; the message wording differs per engine.
CSP_REPORTER = "document.addEventListener('securitypolicyviolation', function (e) { console.error('Refused to load (security policy): ' + e.violatedDirective + ' ' + e.blockedURI); });"


def browser_login(pg, base, pw=PW, timeout=15000):
    """Logs in through the site's own login dialog, the way a person does (works the same in every engine).
    Returns '' when logged in, else what the dialog said."""
    pg.goto(base + '/web/links/', wait_until='domcontentloaded')
    wait_js(pg, "!!(window.HUB && HUB.login)", timeout)
    if pg.evaluate("HUB.isAdmin && HUB.isAdmin()"): return ''
    pg.evaluate("void HUB.login()")
    pg.wait_for_selector('#ix-pw', timeout=timeout)
    pg.fill('#ix-pw', pw); pg.click('#ix-lg')
    end = time.time() + timeout / 1000; said = ''
    while time.time() < end:   # the page may reload after logging in, so look again until it says so
        try:
            if pg.evaluate("!!(window.HUB && HUB.isAdmin && HUB.isAdmin())"): return ''
            said = pg.evaluate("(document.querySelector('#ix-le') || {}).textContent || ''") or said
        except Exception: pass
        pg.wait_for_timeout(250)
    return said or 'not logged in'


def browser_encrypt_on(pg, base, passphrase, pw=PW, timeout=40000):
    """Sets the encryption passphrase through Settings > Security > Encryption, the way a person does. Returns '' when it is set."""
    pg.goto(base + '/web/settings/#security/encryption')
    wait_js(pg, "!!document.querySelector('#ix-en1')", 20000)
    # (1.69.0) a Stepper: Passphrase -> Confirm It's You (this sets it) -> Recovery Key
    pg.fill('#ix-en1', passphrase); pg.fill('#ix-en2', passphrase); pg.check('#ix-eack'); pg.click('#ix-encst .ix-st-next')
    wait_js(pg, "!!document.querySelector('#ix-epw') && !document.querySelector('#ix-epw').closest('.ix-st-pane').hidden", 10000)
    pg.fill('#ix-epw', pw); pg.click('#ix-encst .ix-st-next')
    end = time.time() + timeout / 1000
    while time.time() < end:
        try:
            if pg.evaluate("fetch('/web/hub/core/api.php?action=sv_get', {credentials: 'same-origin'}).then(r => r.json()).then(j => !!(j.pp && j.vault))"): return ''
        except Exception: pass
        pg.wait_for_timeout(300)
    return 'the passphrase was not set'


def browser_unlock(pg, passphrase, keep=False, timeout=15000):
    """Types the passphrase into the unlock dialog HubSite opened (a page asked for the site key). Returns '' when it opened."""
    pg.wait_for_selector('#ix-skp', timeout=timeout)
    pg.fill('#ix-skp', passphrase)
    if keep: pg.check('#ix-skk')
    pg.click('#ix-skg')
    end = time.time() + timeout / 1000
    while time.time() < end:
        if not pg.evaluate("!!document.querySelector('#ix-skp') && document.querySelector('#ix-dlg').classList.contains('open')"): return ''
        said = pg.evaluate("(document.querySelector('#ix-ske') || {}).textContent || ''")
        if said: return said
        pg.wait_for_timeout(150)
    return 'the dialog did not close'


# Counts the page's own requests in flight (fetch and XMLHttpRequest). Add it with context.add_init_script(TRACK_REQUESTS)
# before the pages load; settle() then knows when the data has arrived.
TRACK_REQUESTS = """(() => { if (window.__inflightOn) return; window.__inflightOn = true; let n = 0;
  const f = window.fetch; window.fetch = function () { n++; return f.apply(this, arguments).finally(() => { n--; }); };
  const send = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.send = function () { n++; this.addEventListener('loadend', () => { n--; }); return send.apply(this, arguments); };
  Object.defineProperty(window, '__inflight', { get: () => n }); })()"""
SETTLED = ("document.readyState === 'complete' && (window.__inflight || 0) === 0 && document.fonts.status === 'loaded' && "
           "document.getAnimations().every(a => a.playState !== 'running' || !isFinite(a.effect.getTiming().iterations) || a.effect.getTiming().duration > 4000)")


def _vain(what, ms):
    """(1.89.5) Says so when a wait ran out of time. The test may still pass (the wait was for something that no longer exists), but it
    sat there for nothing: a renamed class cost one test a minute per run. run_parallel.py lists these lines under the results."""
    if ms < 4000: return
    here = [f for f in traceback.extract_stack() if os.path.basename(f.filename).endswith('_test.py')]
    print('NOTE %s waited %g s in vain%s' % (what, ms / 1000, ' (%s line %d)' % (os.path.basename(here[-1].filename), here[-1].lineno) if here else ''), flush=True)


WATCH_DOM = """(() => { if (!window.__mutObs) { window.__lastMut = performance.now();
  window.__mutObs = new MutationObserver(() => { window.__lastMut = performance.now(); });
  window.__mutObs.observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true }); }
  window.__mark = performance.now(); })()"""


def after(pg, action, quiet=250, timeout=15000):
    """Does action() and waits until the page has reacted (something on it changed) and then stayed still for `quiet` ms.
    For steps with no single result to wait for, such as a tool reading the file it was given. Returns False on timeout."""
    pg.evaluate(WATCH_DOM); action()
    return bool(until(lambda: pg.evaluate("window.__lastMut > window.__mark && performance.now() - window.__lastMut >= %d" % quiet), timeout, 50))


def settle(pg, timeout=10000):
    """Waits until the page has settled: loaded, no request of its own in flight (needs TRACK_REQUESTS), fonts loaded, and no
    fade or slide still running (endless spinners do not count, nor does anything over 4 s: that is a progress bar). True twice in a row, 150 ms apart. Returns False on timeout."""
    end = time.time() + timeout / 1000; last = False
    while time.time() < end:
        try: ok = bool(pg.evaluate(SETTLED))
        except Exception: ok = False
        if ok and last: return True
        last = ok; time.sleep(0.15)
    _vain('settle', timeout)
    return False


_CANCELLED = re.compile(r'(?:https?:)?//?(?:127\.0\.0\.1|localhost)(?::\d+)?/\S* due to access control checks')


def cancelled_by_navigation(msg):
    """True for WebKit's report of a request to the test site itself that a page change cut off ("<address> due to access control
    checks"). The site never asks another server for anything (AGENTS.md), so for its own address that message only means a cancelled
    request. Any other error, and this message for any other address, still counts."""
    return bool(_CANCELLED.search(str(msg)))


def harmless(msg):
    """The two browser notices that are not page errors: a request cancelled by a page change (above), and WebKit's "ResizeObserver
    loop completed with undelivered notifications" (a notice that a resize was handled on the next frame)."""
    return cancelled_by_navigation(msg) or 'ResizeObserver loop' in str(msg)


def page_errors(pg, sink, prefix=''):
    """Collects the page's script errors into sink (a list), leaving out only the harmless() notices."""
    pg.on('pageerror', lambda e: None if harmless(e) else sink.append(prefix + str(e)[:200]))
    return sink


def until(fn, timeout=10000, step=100):
    """Calls fn() until it returns something true (returned) or the time is up (returns the last result). For waits whose
    result a check reads next: a fixed pause either wastes time or is too short on a slow machine; this is neither."""
    end = time.time() + timeout / 1000; r = None
    while True:
        try: r = fn()
        except Exception: r = None
        if r: return r
        if time.time() > end: _vain('until', timeout); return r
        time.sleep(step / 1000)


STALE = "document.documentElement.classList.contains('ix-stale')"


def visit(pg, url):
    """Opens a page. Playwright's WebKit now and then leaves a complete answer of the server unread when many pages open right after
    each other (seen in the connection itself), and waits for ever: there, and only there, the page is asked for a second time."""
    if pg.context.browser.browser_type.name != 'webkit': return pg.goto(url)
    try: return pg.goto(url, timeout=12000)
    except Exception as e:
        if 'Timeout' not in str(e): raise
        print('note: WebKit did not read the answer of %s, asked again' % url, flush=True); return pg.goto(url)


def wait_js(pg, expr, timeout=15000, step=200, fresh=True):
    """Waits until a JavaScript expression is true in the page. Playwright's wait_for_function with a string runs eval
    inside the page, which the site's security policy refuses; evaluate is not affected. Survives a page reload.
    fresh (1.72.0): also waits while the page still shows its last copy from this tab (instant pages, html.ix-stale), so a test
    reads what the server has now, not what the page showed before a reload. fresh=False only for a test of that state itself."""
    end = time.time() + timeout / 1000
    while True:
        try:
            if pg.evaluate(expr) and (not fresh or not pg.evaluate(STALE)): return True
        except Exception:
            pass
        if time.time() > end: raise TimeoutError('waited %d ms for: %s' % (timeout, expr))
        pg.wait_for_timeout(step)


def toasts_gone(pg, timeout=20000):
    """(1.80.11) Waits until no message is showing in the corner. A message sits over the bottom right (where Files' Transfers box and the Settings
    buttons can be), takes the click that was meant for the button below it, and stops fading while the pointer is on it. So the pointer
    is moved off first, and the test goes on only once the corner is empty."""
    pg.mouse.move(2, 2)
    wait_js(pg, "!document.querySelector('#ix-toast .ix-nc')", timeout)


def hold(pg, selector, ms=1150, hover=None):
    """(1.65.0) Holds a Hold-to-Delete button down with the mouse until it has done its work (it needs 0.9 s; a busy browser is late, so
    1.89.5 lets go only when the button says it is finished). hover: something to point at first, for buttons that only show on hover. Falls back to the keyboard (focus, hold Enter) when the button has no box on the screen."""
    if hover: pg.hover(hover); pg.wait_for_timeout(150)
    loc = pg.locator(selector).first
    held = lambda: pg.evaluate("!!document.querySelector('.ix-holding')")
    try: loc.scroll_into_view_if_needed(timeout=3000)
    except Exception: pass
    bb = loc.bounding_box()
    if bb and bb['width'] > 0:
        for _ in range(3):   # a row that was still opening moves the button away from under the mouse: measure it again
            pg.mouse.move(bb['x'] + bb['width'] / 2, bb['y'] + bb['height'] / 2); pg.mouse.down()
            if until(held, 600, 50): break
            pg.mouse.up(); bb = loc.bounding_box() or bb
        else: pg.mouse.down()
        pg.wait_for_timeout(ms); until(lambda: not held(), 3900, 50); pg.mouse.up()
    else:
        loc.focus(); pg.keyboard.down('Enter'); pg.wait_for_timeout(ms); pg.keyboard.up('Enter')
