#!/usr/bin/env python3
"""Script-like text stays text (Chromium): the same hostile strings (an <img onerror>, a <svg onload>, a javascript: address, a closing
</script>) are saved as a task, a Links bookmark, an Info note and the site name. Every page that shows them is opened as the owner:
nothing may run (no dialog, no window flag), no link may point at javascript:, data: or vbscript:, and the security policy may refuse
nothing.   python3 tests/browser/inert_test.py build/site-update-X.Y.Z.zip   (port 8791)"""
import json, os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'lib'))
from helpers import Checks, CSP_REPORTER, Site, browser_login, browser_name, launch, page_errors, stop_all, wait_js
from playwright.sync_api import sync_playwright

if len(sys.argv) < 2: sys.exit(__doc__)
check = Checks()
if browser_name() != 'chromium':
    print('skipped: tested in Chromium'); sys.exit(0)
PAY = ['<img src=x onerror=window.__pwn=1>', '"><svg onload=window.__pwn=2>', 'javascript:window.__pwn=4', 'data:text/html,<script>parent.__pwn=5</script>',
       '</script><script>window.__pwn=6</script>', '<a href="javascript:window.__pwn=7">x</a>', '<iframe srcdoc="<script>parent.__pwn=8</script>">']
KEEP = ('id', 'rev', 'enc', 'vault', 'layout', 'color', 'hc', 'icon', 'due', 'time', 'unit', 'mode', 'cur')   # fields the server checks: left as they are
n = [0]


def hostile(v):
    """The same shape with every free text replaced by one of the strings above."""
    if isinstance(v, dict): return {k: (x if k in KEEP else hostile(x)) for k, x in v.items()}
    if isinstance(v, list): return [hostile(x) for x in v]
    if isinstance(v, str):
        n[0] += 1
        return PAY[n[0] % len(PAY)] + ' ' + v[:20]
    return v


try:
    s = Site(sys.argv[1], 8791)
    H = {'Content-Type': 'application/json', 'X-Hub-CSRF': s.csrf, 'X-Requested-With': 'bookmarks'}

    def post(path, body): return s.req(s.site_base + '/web/' + path, data=json.dumps(body).encode(), method='POST', hdr=H)

    links = s.req(s.site_base + '/web/links/api.php?action=get')
    saved = [post('links/api.php?action=save', {'data': hostile(links['data'])}).get('ok')]
    info = s.req(s.site_base + '/web/info/api.php')
    saved.append(post('info/api.php', {'action': 'save_tabs', 'tabs': hostile(info['tabs']), 'rev': info['rev']}).get('ok'))
    saved.append(post('info/api.php', {'action': 'save_page', 'title': PAY[0], 'icon': ''}).get('ok'))
    for p in PAY: saved.append(post('tasks/api.php', {'action': 'quick_add', 'text': p}).get('ok'))
    tasks = s.req(s.site_base + '/web/tasks/api.php')
    saved.append(post('tasks/api.php', {'action': 'save', 'rev': tasks['rev'], 'log': {}, 'settings': tasks.get('settings', {}),
                                        'tasks': [dict(t, notes=PAY[i % len(PAY)], cat=PAY[1], url=PAY[2]) for i, t in enumerate(tasks['tasks'])]}).get('ok'))
    saved.append(s.req(s.api + '?action=settings', data=json.dumps({'settings': {'siteName': PAY[0]}}).encode(), method='POST', hdr=H).get('ok'))
    check('I0 the hostile strings were saved in tasks, Links, Info and the site name', all(saved), saved)

    with sync_playwright() as p:
        b = launch(p, 'chromium')
        ctx = b.new_context(viewport={'width': 1280, 'height': 900}); ctx.add_init_script(CSP_REPORTER)
        ctx.add_init_script("try { localStorage.setItem('ix-seen-ver', '9.9.9'); localStorage.setItem('ix-tips', JSON.stringify({off: 1})); } catch (e) {}")
        pg = ctx.new_page(); errs = []; page_errors(pg, errs)
        dialogs = []
        pg.on('dialog', lambda d: (dialogs.append(d.message), d.dismiss()))
        pg.on('console', lambda m: errs.append(m.text[:160]) if 'security policy' in m.text.lower() else None)
        why = browser_login(pg, s.base); check('I1 logged in', not why, why)
        for path in ('/', '/web/links/', '/web/info/', '/web/tasks/', '/web/settings/#general', '/web/settings/#logs', '/web/settings/#health'):
            pg.goto(s.host + path, wait_until='domcontentloaded')
            wait_js(pg, "!!(window.HUB && HUB.isAdmin)", 15000)
            pg.wait_for_load_state('networkidle')   # the page draws its data after the load: wait until it has stopped asking
            flag = pg.evaluate('window.__pwn')
            live = pg.evaluate("[...document.querySelectorAll('a[href],area[href],form[action],iframe[src],iframe[srcdoc]')].filter(a => /^\\s*(javascript|data|vbscript):/i.test(a.getAttribute('href') || a.getAttribute('action') || a.getAttribute('src') || '') || a.hasAttribute('srcdoc')).length")
            check('I2 %s: nothing ran and no link or frame is live' % path, flag is None and live == 0 and not dialogs, (flag, live, dialogs))
        check('I3 no security-policy refusal and no script error on any page', not errs, errs[:3])
        b.close()
finally:
    stop_all()
sys.exit(check.done())
