#!/usr/bin/env python3
"""Hostile input through the real API (no browser): every action of every api.php gets odd bodies (wrong types, huge strings,
broken JSON, deep nesting, addresses that point inside the server) as a visitor and as the owner. None may crash (5xx other than a
plain refusal), print a PHP message, or open private data to a visitor. Then many writes at once must all land.   python3 tests/server/fuzz_test.py build/site-update-X.Y.Z.zip
Needs PHP 8.3+ with curl, zip, mbstring and openssl. Runs one site on port 8790 (about 1 minute)."""
import glob, json, os, re, sys, threading
from concurrent.futures import ThreadPoolExecutor

sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'lib'))
from helpers import Checks, Client, Site, stop_all

if len(sys.argv) < 2: sys.exit(__doc__)
check = Checks()
SRC = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__)))), 'src', 'web')
# actions that end the owner's session or need the password: the fuzz would only lock itself out
SKIP = {'logout', 'logoutall', 'reset_all', 'password', 'update_apply', 'files_delete', 'activity_clear', 'cleanup_run', 'session_revoke'}
# a plain refusal is allowed to be 5xx only when it says so in the one error shape (a blocked address answers 502 with ok:false)
BODIES = [
    {}, {'a': 1}, [], [[]], 'x', None, 0, -1, 1e308, True, {'id': []}, {'id': {'a': 1}}, {'id': '../../etc/passwd'}, {'name': 'A' * 100000},
    {'name': '\x00\x01‮<script>alert(1)</script>'}, {'items': 'x'}, {'items': [None, 1, 'x', [], {}]}, {'tabs': {'a': 1}}, {'tasks': 'x'},
    {'text': 'x' * 70000}, {'url': 'http://127.0.0.1/'}, {'url': 'file:///etc/passwd'}, {'url': 'gopher://x'}, {'url': 'http://[::1]/'},
    {'url': 'http://169.254.169.254/latest/meta-data/'}, {'rev': 'x', 'tasks': [], 'log': 'x'}, {'rev': -5, 'tasks': [{'id': 1}]},
    {'data': 'data:text/html;base64,PHNjcmlwdD4='}, {'kind': '__proto__', 'op': 'add'}, {'password': ['x']}, {'password': {'a': 1}},
    {'code': [1]}, {'on': 'yes', 'renew': []},
]
RAW = [b'', b'{', b'\xff\xfe', b'null', b'[' * 5000 + b']' * 5000, b'{"a":' * 3000]
bad, public, count, lock = [], [], [0], threading.Lock()


def actions(path):
    """Every action name a page's api.php mentions (the core's has a file per subject, lib/api-*.php): its cases, its documented calls and its comparisons."""
    t = '\n'.join(open(f).read() for f in [path] + sorted(glob.glob(os.path.dirname(path) + '/lib/api-*.php')))
    names = set(re.findall(r"case '([a-z_0-9]+)'", t)) | set(re.findall(r'action: "([a-z_0-9]+)"', t))
    names |= set(re.findall(r"action=([a-z_0-9]+)", t)) | set(re.findall(r"\$action === '([a-z_0-9]+)'", t))
    return sorted(names - SKIP)


def hit(cl, url, body, method, who):
    """One request; records a crash, a PHP message, or (for a visitor) an answer that is not a refusal."""
    h = {'Content-Type': 'application/json'}
    if cl.csrf: h['X-Hub-CSRF'] = cl.csrf
    data = None if method == 'GET' else (body if isinstance(body, bytes) else json.dumps(body).encode())
    try: st, _, raw = cl.raw(url, data, method, h, timeout=60)
    except Exception as e:
        with lock: bad.append((who, url, 'no answer: ' + repr(e)[:80]))
        return None, ''
    txt = raw.decode('utf8', 'replace')
    ref = '"ok":false' in txt.replace(' ', '')
    with lock:
        count[0] += 1
        if st >= 500 and not (ref and st == 502): bad.append((who, url, st, txt[:120]))
        if re.search(r'(Warning:|Notice:|Deprecated:|Fatal error|Parse error|Uncaught|Stack trace| on line \d+)', txt): bad.append((who, url, 'PHP message', txt[:160]))
    return st, txt


s = Site(sys.argv[1], 8790)
try:
    apis = {os.path.relpath(f, SRC): actions(f) for f in glob.glob(SRC + '/*/api.php') + [SRC + '/hub/core/api.php']}
    visitor = Client(s.base, s.api, 'visitor/1.0')
    jobs = []
    for rel, acts in apis.items():
        for a in acts:
            url = s.site_base + '/web/' + rel + '?action=' + a
            jobs.append((visitor, url, {}, 'GET', 'visitor')); jobs.append((visitor, url, {}, 'POST', 'visitor'))
            jobs.append((s, url, {}, 'GET', 'owner'))
            jobs += [(s, url, b, 'POST', 'owner') for b in BODIES + RAW]
    with ThreadPoolExecutor(6) as ex: results = list(ex.map(lambda j: (j, hit(*j)), jobs))
    for (cl, url, _, method, who), (st, txt) in results:
        # a visitor may get a public answer (the state, a public page's own data); a changing request must be refused. (A GET ignores the action and gives the page's public data, so only POST is judged.)
        if who == 'visitor' and method == 'POST' and st == 200 and '"private":true' not in txt.replace(' ', '') and '"ok":false' not in txt.replace(' ', '') and '"error"' not in txt:
            public.append(url.split('/web/')[1])
    check('F1 %d odd requests as owner and visitor: no crash, no PHP message' % count[0], not bad, bad[:3])
    check('F2 the owner is still logged in after the fuzz and the site still answers', s.get('state').get('ok', True) is not False)
    # the only public answers are the ones that are meant to be (nothing that saves, deletes or reads private data)
    risky = [p for p in public if re.search(r'(save|delete|put_|share_|mkdir|move|rename|trash|purge|cal_set|sub_|upload|backup|restore|export|cloud|update_|gh_|notify|activity|health|cleanup|logs|clear|remove)', p)]
    check('F3 a visitor gets no answer from an action that saves, deletes, backs up or reads private data', not risky, risky[:6])

    # many writes at once: each one lands (the save counter ends at the number of writes)
    N = 40
    done = []
    def add(i):
        r = s.req(s.site_base + '/web/tasks/api.php', data=json.dumps({'action': 'quick_add', 'text': 'stress task %d' % i}).encode(), method='POST',
                  hdr={'Content-Type': 'application/json', 'X-Hub-CSRF': s.csrf})
        done.append(bool(r.get('ok')))
    ths = [threading.Thread(target=add, args=(i,)) for i in range(N)]
    for t in ths: t.start()
    for t in ths: t.join()
    after = s.req(s.site_base + '/web/tasks/api.php')
    check('F4 %d tasks added at the same moment: every one is saved, none lost' % N, len(done) == N and all(done) and len(after.get('tasks', [])) == N and after.get('rev') == N, (sum(done), len(after.get('tasks', [])), after.get('rev')))
    ths = [threading.Thread(target=lambda i=i: s.req(s.api + '?action=settings', data=json.dumps({'settings': {'siteName': 'Name%d' % i}}).encode(), method='POST',
                                                     hdr={'Content-Type': 'application/json', 'X-Hub-CSRF': s.csrf})) for i in range(30)]
    for t in ths: t.start()
    for t in ths: t.join()
    broken = []
    for f in glob.glob(s.dir + '/site-data/**/*.json', recursive=True):
        try: json.loads(open(f, errors='replace').read())
        except ValueError as e: broken.append((os.path.basename(f), str(e)[:60]))
    check('F5 thirty settings saved at once: the site name is one of them and no data file is damaged', s.get('state').get('siteName', '').startswith('Name') and not broken, broken)
finally:
    stop_all()
sys.exit(check.done())
