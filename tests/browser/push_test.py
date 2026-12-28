#!/usr/bin/env python3
"""Notifications on your devices (1.89.10), from the switch to the notification on the screen, in Chromium. A small local server stands in for the
browser's push service (port 8126, allowed by tests/lib/prepend.php) and a stand-in for the browser's own subscribe() points at it. What the
site sends there is decrypted like a browser does and handed to the site's real service worker, which shows a real notification.
    python3 tests/browser/push_test.py build/site-update-X.Y.Z.zip   (port 8993)"""
import base64, http.server, json, os, subprocess, sys, threading
sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'lib'))
from helpers import Site, Checks, page_errors, stop_all, browser_login, wait_js, browser_name, until, CSP_REPORTER
from playwright.sync_api import sync_playwright

if len(sys.argv) < 2: sys.exit(__doc__)
ZIP = sys.argv[1]; check = Checks()
if browser_name() != 'chromium':
    print('skipped: notifications are tested in Chromium'); sys.exit(0)

got = []; answer = [201]


class Push(http.server.BaseHTTPRequestHandler):
    def do_POST(self):
        got.append((self.path, dict(self.headers), self.rfile.read(int(self.headers.get('Content-Length') or 0))))
        self.send_response(answer[0]); self.send_header('Content-Length', '0'); self.end_headers()

    def log_message(self, *a): pass


srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8126), Push); threading.Thread(target=srv.serve_forever, daemon=True).start()


def php(code, *args):
    r = subprocess.run(['php', '-r', code, '--', *args], capture_output=True, text=True); assert r.returncode == 0, r.stderr
    return r.stdout


# this browser's keys, and how it opens a notification (RFC 8291), written apart from the site's own code
KEYS = json.loads(php('''$k = openssl_pkey_new(["curve_name" => "prime256v1", "private_key_type" => OPENSSL_KEYTYPE_EC]); openssl_pkey_export($k, $pem); $e = openssl_pkey_get_details($k)["ec"];
  $b = fn($x) => rtrim(strtr(base64_encode($x), "+/", "-_"), "="); echo json_encode(["pem" => $pem, "p256dh" => $b("\\x04" . str_pad($e["x"], 32, "\\0", STR_PAD_LEFT) . str_pad($e["y"], 32, "\\0", STR_PAD_LEFT)), "auth" => $b(random_bytes(16))]);'''))
OPEN = '''[$x, $pem, $pub, $auth, $body] = $argv; $u = fn($s) => base64_decode(strtr($s, "-_", "+/")); $d = base64_decode($body); $from = substr($d, 21, 65);
  $key = "-----BEGIN PUBLIC KEY-----\\n" . chunk_split(base64_encode(hex2bin("3059301306072a8648ce3d020106082a8648ce3d030107034200") . $from), 64, "\\n") . "-----END PUBLIC KEY-----\\n";
  $i = hash_hkdf("sha256", openssl_pkey_derive($key, $pem), 32, "WebPush: info\\0" . $u($pub) . $from, $u($auth)); $s = substr($d, 0, 16);
  echo rtrim(openssl_decrypt(substr($d, 86, -16), "aes-128-gcm", hash_hkdf("sha256", $i, 16, "Content-Encoding: aes128gcm\\0", $s), OPENSSL_RAW_DATA, hash_hkdf("sha256", $i, 12, "Content-Encoding: nonce\\0", $s), substr($d, -16)), "\\x02");'''
def opened(body): return php(OPEN, KEYS['pem'], KEYS['p256dh'], KEYS['auth'], base64.b64encode(body).decode())


# the browser's own part, as far as the machine of a test can not do it: an address from a push service
SUB = """(() => { if (!window.PushManager) return; const P = PushManager.prototype, K = %s;
  const make = (key) => ({ options: { applicationServerKey: key }, toJSON: () => ({ endpoint: 'http://127.0.0.1:8126/dev/' + localStorage.testSub, keys: K }), unsubscribe: () => { localStorage.removeItem('testSub'); return Promise.resolve(true); } });
  P.getSubscription = () => Promise.resolve(localStorage.testSub ? make(Uint8Array.from(JSON.parse(localStorage.testKey)).buffer) : null);
  P.subscribe = (o) => { localStorage.testSub = 'n' + Date.now(); localStorage.testKey = JSON.stringify([...o.applicationServerKey]); return Promise.resolve(make(o.applicationServerKey.buffer)); }; })();""" % json.dumps({'p256dh': KEYS['p256dh'], 'auth': KEYS['auth']})
TITLE = "document.querySelector('.ix-ntme .ix-rc-t b').firstChild.textContent.trim()"
SHOWN = "async () => { const r = (await navigator.serviceWorker.getRegistrations()).find(x => x.scope.endsWith('/web/hub/')); return (await r.getNotifications()).map(n => ({ t: n.title, b: n.body, g: n.tag, u: n.data.u, a: n.actions.map(x => x.title) })); }"
# asking for the list while one is still on its way to the screen makes Chromium drop that one: count in the worker what has been shown, then ask once
COUNT = "() => { if (self.__n === undefined) { self.__n = 0; const P = ServiceWorkerRegistration.prototype, f = P.showNotification; P.showNotification = function (...a) { return f.apply(this, a).then((x) => { self.__n++; return x; }); }; } return self.__n; }"
PRESS = """async ([tag, action]) => { const n = (await self.registration.getNotifications()).find(x => x.tag === tag); const e = new NotificationEvent('notificationclick', { notification: n, action }); let p = Promise.resolve();
  e.waitUntil = (x) => { p = x; }; self.dispatchEvent(e); await p.catch(() => {}); return (await self.registration.getNotifications()).length; }"""

try:
    s = Site(ZIP, 8993)
    def devices(): return s.get('push')['devices']
    def cron(): return subprocess.run(['php', '-d', 'auto_prepend_file=' + os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'lib', 'prepend.php'), s.dir + '/web/hub/core/cron.php'], capture_output=True, text=True).stdout
    with sync_playwright() as p:
        b = p.chromium.launch(channel='chromium', args=['--no-sandbox']); print('browser: chromium %s' % b.version)   # the full browser: the small one tests start by default refuses every notification
        ctx = b.new_context(viewport={'width': 1280, 'height': 900}); ctx.grant_permissions(['notifications'], origin=s.base); ctx.add_init_script(CSP_REPORTER); ctx.add_init_script(SUB)
        pg = ctx.new_page(); errs = []; page_errors(pg, errs); browser_login(pg, s.base)
        cdp = ctx.new_cdp_session(pg); reg = []
        cdp.on('ServiceWorker.workerRegistrationUpdated', lambda e: reg.extend(x['registrationId'] for x in e['registrations'] if x['scopeURL'].endswith('/web/hub/'))); cdp.send('ServiceWorker.enable')

        def page(part='notifications'): pg.goto('about:blank'); pg.goto(s.base + '/web/settings/#' + part); wait_js(pg, "!!document.querySelector('.ix-ntme')", 20000)
        def worker(): return next(w for w in ctx.service_workers if 'share-sw.js' in w.url)
        def shown(n): until(lambda: worker().evaluate(COUNT) >= n, 8000); return pg.evaluate(SHOWN)
        def arrive():   # what the site sent, on to the browser, as its push service would
            path, _, body = got.pop(0); m = opened(body); worker().evaluate(COUNT); cdp.send('ServiceWorker.deliverPushMessage', {'origin': s.base, 'registrationId': reg[-1], 'data': m}); return path, json.loads(m)

        page()
        off = [pg.evaluate(TITLE), pg.evaluate("[...document.querySelectorAll('.ix-ntm [data-u]')].every(c => c.disabled && !c.checked)"), devices(), len(got)]
        check('PN1 before it is turned on: one Turn On button, nothing can be switched, nothing is sent', off == ['Get Notifications on This Device', True, [], 0], off)

        pg.click('#pu-on'); wait_js(pg, "!!document.querySelector('#pu-test')", 15000)
        on = [pg.evaluate(TITLE), len(devices()), pg.evaluate("[...document.querySelectorAll('.ix-ntm [data-u]')].map(c => c.checked)")]
        check('PN2 Turn On adds this device; everything but the Security Summary is on', on == ['Your Devices', 1, [True, True, False, True, True]], on)
        check('PN3 the label in the menu follows at once', until(lambda: pg.evaluate("document.querySelector('.ix-snav [data-pill=notifications]').textContent") == 'Not Sending', 8000), pg.evaluate("document.querySelector('.ix-snav [data-pill=notifications]').textContent"))

        pg.click('#pu-test'); until(lambda: got, 10000)
        path, m = arrive(); n = shown(1)
        check('PN4 Send a Test arrives encrypted, and this site\'s own worker shows it', m['t'] == 'Notifications Work' and n and n[0]['t'] == 'Notifications Work' and n[0]['u'].endswith('/web/settings/#notifications'), (m, n))

        # a task whose time has come, sent by the schedule
        s.php("require_once HUB_WEB . '/tasks/lib.php'; tasks_modify(function (&$d) { $d['tasks'][] = ['id' => 'aaaaaa01', 'name' => 'Pay <b>hosting</b> & more', 'due' => date('Y-m-d'), 'time' => '00:00', 'status' => 'active']; $d['tasks'][] = ['id' => 'bbbbbb02', 'name' => 'Call Mum', 'due' => date('Y-m-d'), 'time' => '00:00', 'status' => 'active']; return true; });")
        s.post('push_save', {'backup': False}); s.post('notify_save', {'hour': 0}); out = cron(); sent = len(got)
        while got: arrive()
        n = {x['g']: x for x in shown(4)}
        one = n.get('task-aaaaaa01', {})
        check('PN5 the schedule sends the digest and each task that is due now; a task has Done and Tomorrow, and its name is plain text', sent == 3 and len(n) == 4 and 'Devices: Sent 3.' in out and one.get('t') == 'Pay <b>hosting</b> & more' and one.get('a') == ['Done', 'Tomorrow'] and n['digest']['a'] == [], (out, n))
        cron(); check('PN6 nothing is sent twice', not got, len(got))

        sw = worker()
        left = sw.evaluate(PRESS, ['task-aaaaaa01', 'done'])
        task = json.loads(s.php("require_once HUB_WEB . '/tasks/lib.php'; echo json_encode(array_column(hub_jread(tasks_file())['tasks'] ?? [], 'status', 'id'));") or '{}')
        check('PN7 Done on the notification marks the task, without opening the site', left == 3 and task.get('aaaaaa01') not in (None, 'active') and task.get('bbbbbb02') == 'active' and pg.url.endswith('#notifications'), (left, task, pg.url))
        sw.evaluate(PRESS, ['task-bbbbbb02', 'tomorrow']); snz = s.php("require_once HUB_CORE . '/lib/notify.php'; echo date('Y-m-d', nt_load()['snooze']['bbbbbb02']['until'] ?? 0) === date('Y-m-d', strtotime('tomorrow')) ? 'yes' : 'no';")
        check('PN8 Tomorrow holds its reminders until tomorrow (the same snooze as Telegram\'s)', snz == 'yes', snz)
        sw.evaluate(PRESS, ['digest', ''])
        try: pg.wait_for_url('**/web/tasks/', timeout=8000)
        except Exception: pass
        check('PN9 pressing a notification takes the open window to its page', pg.url.endswith('/web/tasks/'), pg.url)

        # the buttons' address is for this site and this login only
        ev = "async ([a, h]) => (await fetch('/web/hub/core/api.php?action=' + a, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{\"do\":\"done\",\"id\":\"bbbbbb02\",\"due\":\"2026-01-01\"}' })).status"
        anon = b.new_context(); ap = anon.new_page(); ap.goto(s.base + '/web/links/'); st = [ap.evaluate(ev, [a, 0]) for a in ('push_act', 'push_on', 'push_test', 'push_save', 'push_off')]; view = ap.evaluate("fetch('/web/hub/core/api.php?action=push').then(r => r.status)"); anon.close()
        check('PN10 without a login every part of it answers 401', st == [401] * 5 and view == 401, (st, view))

        # settings, other devices, and a device that is gone
        page(); pg.click('[data-u=secsum]'); until(lambda: s.get('push')['secsum'], 8000); pg.select_option('#nt-hour', '7'); ok = until(lambda: s.get('push')['hour'] == 7, 8000)
        check('PN11 a switch and the hour save straight away (one hour for the devices and Telegram), and the keyboard stays on the control',
              ok and s.get('notify')['hour'] == 7 and s.get('push')['secsum'] is True and until(lambda: pg.evaluate("document.activeElement.dataset.u") == 'secsum', 5000), (s.get('push')['secsum'], s.get('push')['hour'], pg.evaluate("document.activeElement.outerHTML.slice(0, 80)")))
        s.php("define('HUB_TEST_PUBLIC', ['127.0.0.1:8126']); require_once HUB_CORE . '/lib/push.php'; pu_add(['endpoint' => 'http://127.0.0.1:8126/other', 'keys' => %s], 'Mozilla/5.0 (Linux; Android 15) Chrome/140.0 Mobile Safari/537.36', 'other-login-0000');" % ("json_decode('%s', true)" % json.dumps({'p256dh': KEYS['p256dh'], 'auth': KEYS['auth']})))
        page(); pg.click('#nt-x-dev'); two = pg.evaluate("[...document.querySelectorAll('[data-rm]')].map(x => x.getAttribute('aria-label'))"); both = len(devices()) == 2
        pg.click('[data-rm]'); gone = until(lambda: len(devices()) == 1, 6000)
        check('PN12 another device is listed by name; Remove is one press (1.89.19), and takes only that one', two == ['Remove Chrome on Android'] and both and gone and pg.evaluate(TITLE) == 'Your Devices', (two, both, gone))
        answer[0] = 503; pg.click('#pu-test'); said = until(lambda: pg.evaluate("[...document.querySelectorAll('.ix-toast,#ix-toast')].map(t => t.textContent).join(' ')").find('503') >= 0, 8000)
        check('PN13 a push service that refuses is said in words, and the device stays', said and len(devices()) == 1, devices())
        # (1.90.0) what the site sends is in its language, the buttons on it too; "Same as the Browser" keeps the language of the browser it was chosen in
        answer[0] = 201; got.clear(); before = worker().evaluate(COUNT); s.post('settings', {'settings': {'lang': 'de'}})
        s.php("require_once HUB_WEB . '/tasks/lib.php'; tasks_modify(function (&$d) { $d['tasks'][] = ['id' => 'cccccc03', 'name' => 'Zahnarzt', 'due' => date('Y-m-d'), 'time' => '00:00', 'status' => 'active']; return true; });"); s.post('notify_save', {'hour': 0}); cron(); sent = len(got)
        while got: arrive()
        de = {x['g']: x for x in shown(before + sent)}.get('task-cccccc03', {})
        pg.set_extra_http_headers({'Accept-Language': 'fr-CA,fr;q=0.9,en;q=0.5'}); pg.goto('about:blank'); pg.goto(s.base + '/web/settings/#general'); wait_js(pg, "!!document.querySelector('#ix-lang')", 20000)
        pg.select_option('#ix-lang', 'auto'); wait_js(pg, "!document.getElementById('ix-save').disabled", 5000); pg.click('#ix-save'); until(lambda: json.loads(s.php("echo json_encode(hub_settings()['langMsg']);")) == 'fr', 8000); pg.set_extra_http_headers({})
        s.post('push_test', {'id': devices()[0]['id']}); fr = until(lambda: got, 8000) and json.loads(opened(got.pop(0)[2]))
        check('PN21 notifications and their buttons are in the language of the site, or of the browser that chose Same as the Browser', de.get('a') == ['Fertig', 'Morgen'] and de.get('b', '').startswith('Jetzt fällig, 00:00') and fr and fr['t'] == 'Les notifications fonctionnent', (de, fr))
        s.post('settings', {'settings': {'lang': 'en'}}); page()
        answer[0] = 410; pg.click('#pu-test'); back = until(lambda: pg.evaluate(TITLE) == 'Get Notifications on This Device', 8000); answer[0] = 201
        check('PN14 a device the push service no longer knows is removed, and the page offers Turn On again', back and devices() == [], devices())
        pg.click('#pu-on'); wait_js(pg, "!!document.querySelector('#pu-test')", 15000); got.clear()

        # logging out and in
        s.post('push_save', {'login': False})
        pg.evaluate("fetch('/web/hub/core/api.php?action=logout', { method: 'POST', body: '{}' })"); out1 = until(lambda: devices() == [], 8000)
        browser_login(pg, s.base); again = until(lambda: len(devices()) == 1, 12000)
        check('PN15 Log Out stops them on this device; logging in again brings them back without asking', out1 and again, (out1, devices()))
        # a login that ran out, then a new one: the device moves to the new login, so logging that one out stops it
        ctx.clear_cookies(); keep = len(devices()); browser_login(pg, s.base); moved = until(lambda: pg.evaluate("fetch('/web/hub/core/api.php?action=push').then(r => r.json()).then(j => j.devices.length === 1 && j.mine === j.devices[0].id)"), 12000)
        check('PN20 a login that ran out keeps its notifications, and the next login takes them over', keep == 1 and moved, (keep, devices()))
        page(); pg.click('#nt-x-dev'); pg.click('#pu-off'); check('PN16 Turn Off removes this device and it stays off', until(lambda: devices() == [], 8000) and until(lambda: pg.evaluate(TITLE) == 'Get Notifications on This Device', 8000), devices())
        pg.evaluate("sessionStorage.clear()"); pg.goto(s.base + '/web/links/'); wait_js(pg, "!!(window.HUB && HUB.isAdmin && HUB.isAdmin())", 15000)
        check('PN17 ...also after the next page: this browser no longer remembers it was on', not pg.evaluate("localStorage.getItem('hub-push')") and devices() == [], devices())

        # a phone: an iPhone's browser first needs the site on the home screen
        ph = b.new_context(viewport={'width': 320, 'height': 700}, user_agent='Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1')
        ph.add_init_script('delete window.PushManager;'); q = ph.new_page(); page_errors(q, errs); browser_login(q, s.base); q.goto(s.base + '/web/settings/#push/schedule'); wait_js(q, "!!document.querySelector('.ix-pusteps')", 20000)
        i = [q.evaluate(TITLE), q.evaluate("document.querySelectorAll('.ix-pusteps li').length"), q.evaluate("!!document.querySelector('#pu-on')"), q.evaluate("document.querySelector('#nt-cmd').offsetParent !== null"), q.evaluate("document.documentElement.scrollWidth <= innerWidth")]
        check('PN18 on an iPhone in Safari: the three steps instead of a button; #push/schedule opens the command; nothing wider than a 320 px screen', i == ['Add the Site to Your Home Screen First', 3, False, True, True], i)
        ph.close()
        check('PN19 no errors on the way', not errs, errs[:4])
        b.close()
    s.stop()
finally:
    srv.shutdown(); stop_all()
sys.exit(check.done())
