#!/usr/bin/env python3
"""Small things in Settings and Home, in a real browser:
  * Backup & Restore > Send Backups to Telegram > Send Backup Now (Telegram > Backups before 1.70.0): the button waits as long as the server may take (4 minutes, not 30 seconds), and never stays stuck on
    "Sending…": when the answer does not come it frees itself and says the backup may still arrive in Telegram
  * Settings > Updates has a link to the project on GitHub
  * Home takes uploads of up to 128 MB
  * the first request after an update removes the old Tools config.json
  * the Settings menu and its groups, every address opening the right section and tab, Appearance with all 143 presets,
    a chosen font surviving a later save, the Security and Telegram cards, and the site search without field checkboxes
    python3 tests/browser/settings_test.py build/site-update-X.Y.Z.zip [--browser chromium|firefox|webkit]   (port 8970)"""
import os, sys, glob, re, json, time, base64, hmac, hashlib, struct
sys.path.insert(0, os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'lib'))
from helpers import PW, Site, Checks, stop_all, browser_login, wait_js, browser_name, launch, until, page_errors
from playwright.sync_api import sync_playwright

if len(sys.argv) < 2: sys.exit(__doc__)
BROWSER = browser_name(); ZIP = sys.argv[1]; check = Checks()

def totp(secret, step):
    key = base64.b32decode(secret + '=' * (-len(secret) % 8), casefold=True)
    h = hmac.new(key, struct.pack('>Q', step), hashlib.sha1).digest(); o = h[19] & 15
    return '%06d' % ((struct.unpack('>I', h[o:o + 4])[0] & 0x7FFFFFFF) % 1000000)

try:
    s = Site(ZIP, 8970)
    r = s.post('notify_save', {'token': '123456789:AAEabcdefghijklmnopqrstuvwxyz0123456', 'chat': '424242'})
    check('S0 setup: a bot token and chat are saved, so the backup button is ready', r.get('ok') is not False and r.get('hasToken'), r)

    # the first request after an update removes the old Tools config.json
    cfg = os.path.join(s.dir, 'web', 'tools', 'config.json'); open(cfg, 'w').write('{"brand":{}}')
    for m in glob.glob(os.path.join(s.dir, 'site-data', 'core', 'after-update-*.done')): os.remove(m)
    s.get('state')
    check('S1 the first request after an update removes the old Tools config.json (and the site stays up)', not os.path.exists(cfg) and s.get('state').get('csrf') is not None)

    # Home: uploads up to 128 MB
    lim = s.get('state')  # make sure we are logged in as the owner
    h = s.raw(s.host + '/web/home/api.php?action=admin') if hasattr(s, 'raw') else None
    cf = open(os.path.join(s.dir, 'web', 'home', 'config.php')).read()
    check('S2 Home takes uploads of up to 128 MB (the setting, and what the page tells you)', re.search(r'const MAX_UPLOAD_MB = 128;', cf) is not None)

    with sync_playwright() as p:
        b = launch(p, BROWSER); print('browser: %s %s' % (BROWSER, b.version))
        ctx = b.new_context(viewport={'width': 1280, 'height': 1000}); ctx.add_init_script("""window.__waits = []; const st = window.setTimeout;
            window.setTimeout = function (f, d, ...a) { if (d >= 100000) window.__waits.push(d); return st.call(window, f, d, ...a); };""")
        pg = ctx.new_page(); errs = []; page_errors(pg, errs)
        why = browser_login(pg, s.base); check('S3 logged in', not why, why)

        pg.goto(s.base + '/web/settings/#updates'); wait_js(pg, "!!document.querySelector('[data-body=gh] a[href^=\"https://github.com/\"]')", 20000)
        a = pg.locator('[data-body=gh] a[href^="https://github.com/"]').first
        check('S4 Settings > Updates > Update From GitHub links to the project on GitHub (in a new tab, safely)', a.get_attribute('href') == 'https://github.com/Jackpison/Homebase-Hub' and a.get_attribute('target') == '_blank' and 'noopener' in a.get_attribute('rel'), a.get_attribute('href'))

        h2x = "(document.querySelector('#ix-pane .ix-ph h2') || {}).textContent"
        def open_backups():
            pg.goto(s.base + '/web/settings/#backup'); wait_js(pg, "!!document.querySelector('#ix-tgbk #ix-tgbknow')", 20000)
        # a quick answer: the button waits for the long time, then goes back to normal and says it was sent
        view = {k: v for k, v in s.post('notify_save', {}).items() if not k.startswith('_')}   # what the real answer carries: the whole Telegram state
        body = json.dumps({**view, 'ok': True, 'note': 'Backup sent. Check Telegram.', 'backupLast': 1893456000})
        pg.route('**/api.php?action=notify_backup*', lambda route: route.fulfill(status=200, content_type='application/json', body=body))
        open_backups(); pg.click('#ix-tgbknow')
        until(lambda: 240000 in (pg.evaluate('window.__waits') or []) and pg.evaluate("(() => { const b = document.querySelector('#ix-tgbknow'); return !!b && !b.disabled && b.textContent === 'Send Now'; })()"), 5000)   # the answer has been handled: S5 and S6 read it
        waits = pg.evaluate('window.__waits')
        check('S5 Send Backup Now waits up to 4 minutes for the site (the usual 30 seconds is too short for a big backup)', 240000 in waits, waits)
        check('S6 ...and when it is done the button is back to "Send Now" and ready', pg.evaluate("(() => { const b = document.querySelector('#ix-tgbknow'); return !!b && !b.disabled && b.textContent === 'Send Now'; })()"))
        # no answer at all (the connection drops): the button must not stay stuck
        pg.unroute('**/api.php?action=notify_backup*'); pg.route('**/api.php?action=notify_backup*', lambda route: route.abort('connectionreset'))
        open_backups(); pg.click('#ix-tgbknow'); wait_js(pg, "((document.getElementById('ix-toast') || {}).textContent || '').includes('did not answer in time')", 20000)   # the helper retries a dropped connection twice first
        state = pg.evaluate("(() => { const b = document.querySelector('#ix-tgbknow'); return [!!b, b && !b.disabled, b && b.textContent, (document.getElementById('ix-toast') || {}).textContent.includes('look there before you try again')]; })()")
        check('S7 with no answer, the button is free again, and a message says the backup may still arrive in Telegram', state == [True, True, 'Send Now', True], state)
        # (1.89.13) Phone Notifications and Telegram are one page: where they go, one list of what you get with a switch for each place, what only the bot does, the schedule
        pg.goto(s.base + '/web/settings/#notifications'); wait_js(pg, "!!document.querySelector('#nt-hour')", 20000)
        tp = pg.evaluate("""(() => { const has = q => !!document.querySelector(q), keys = a => [...document.querySelectorAll('.ix-ntr [data-' + a + ']')].map(c => c.dataset[a]);
            return [has('#ix-pane .ix-subt'), [...document.querySelectorAll('#ix-pc .ix-sect, .ix-ntm h3, .ix-ntm h4')].map(e => e.textContent), keys('u'), keys('k'), document.querySelectorAll('#nt-hour, #pu-hour').length,
              ['.ix-nttg #nt-test', '.ix-nttg input[data-k=on]', '#nt-today', '#nt-hook', '#nt-bk', '#nt-x-ask', '#nt-x-sch'].every(has), document.querySelector('.ix-nttg .ix-rc-x').hidden]; })()""")
        kinds = ['tasks', 'backup', 'secsum', 'timed', 'login']
        check('S7c (1.89.13) Notifications is one page: Where They Go, What You Get (each kind once, with a switch for the devices and one for Telegram, one hour), Only in Telegram, How It Works; the bot is there with its pause switch, and its setup is folded',
              tp == [False, ['Where They Go', 'What You Get', 'Every Day', 'Straight Away', 'Only in Telegram', 'How It Works'], kinds, kinds, 1, True, True], tp)
        was = s.get('notify').get('secsum'); pg.click('[data-k=secsum]'); until(lambda: s.get('notify').get('secsum') != was, 8000)
        wait_js(pg, "document.activeElement && document.activeElement.dataset.k === 'secsum' && document.querySelector('[data-k=secsum]').checked === %s" % ('false' if was else 'true'), 8000)
        check('S7d a switch saves at once, and the keyboard stays on it after the page is drawn again', s.get('notify').get('secsum') != was)
        pg.click('[data-xo=setup]'); up = pg.evaluate("[!document.querySelector('.ix-nttg .ix-rc-x').hidden, document.querySelectorAll('.ix-nttg .ix-srow').length, document.querySelector('[data-xo=setup]').textContent]")
        pg.keyboard.press('Escape'); up.append(pg.evaluate("[document.querySelector('.ix-nttg .ix-rc-x').hidden, document.activeElement.dataset.xo]"))
        check('S7e Setup opens in place with its two steps, and Escape closes it and goes back to its button', up == [True, 2, 'Close', [True, 'setup']], up)
        pg.click('#nt-bk'); wait_js(pg, "!!document.querySelector('#ix-tgbk')", 10000)
        check('S7b its Backup File row opens Backup & Restore', pg.evaluate(h2x) == 'Backup & Restore', pg.evaluate(h2x))
        # (1.86.0) Security > Second Step: one choice; the app is set up from it and turned off again with the website password
        pg.goto(s.base + '/web/settings/#security'); wait_js(pg, "!!document.querySelector('[data-seg=ss] [aria-pressed=true]')", 20000)
        ss0 = pg.evaluate("document.querySelector('[data-seg=ss] [aria-pressed=true]').dataset.v")
        pg.click('[data-seg=ss] [data-v=tg]'); wait_js(pg, "!!document.querySelector('#ix-ssp #ix-ssf')", 5000)   # the bot is set up (S0): one press with the password
        tg_msg = pg.inner_text('#ix-ssp'); pg.click('#ix-ssx'); wait_js(pg, "document.querySelector('[data-seg=ss] [aria-pressed=true]').dataset.v === 'off'", 5000)
        pg.click('[data-seg=ss] [data-v=app]'); pg.click('#ix-on'); wait_js(pg, "!!document.querySelector('#ix-2fa .ix-uf-key .ix-uf-cp')", 10000)
        sec = pg.evaluate("document.querySelector('#ix-2fa .ix-uf-key .ix-uf-cp').dataset.copy")
        pg.fill('#ix-tc', totp(sec, int(time.time()) // 30)); pg.click('#ix-en'); wait_js(pg, "!!document.querySelector('#ix-2fa .ix-codes')", 10000)
        pg.click('#ix-ssdone'); wait_js(pg, "document.querySelector('[data-seg=ss] [aria-pressed=true]').dataset.v === 'app'", 10000)
        wait_js(pg, "document.querySelector('[data-sp=login]').textContent.includes('Authenticator') && !!document.querySelector('#ix-ssp #ix-rc')", 8000)   # the panel redraws after the status: wait for both (a slow runner read it in between)
        on = [pg.evaluate("document.querySelector('[data-sp=login]').textContent"), s.get('state').get('twoStep'), pg.evaluate("!!document.querySelector('#ix-ssp #ix-rc')")]
        pg.click('[data-seg=ss] [data-v=off]'); pg.fill('#ix-ssw', 'not the password'); pg.click('#ix-ssf button.danger'); until(lambda: pg.evaluate("!!document.querySelector('#ix-toast.on')"), 5000)
        kept = s.get('state').get('twoStep')
        wait_js(pg, "document.querySelector('[data-seg=ss] [aria-pressed=true]').dataset.v === 'app' && !!document.querySelector('#ix-ssp #ix-rc')", 5000); pg.click('[data-seg=ss] [data-v=off]'); pg.fill('#ix-ssw', PW); pg.click('#ix-ssf button.danger')
        until(lambda: not s.get('state').get('twoStep'), 10000)
        off = [s.get('state').get('twoStep'), until(lambda: pg.evaluate("document.querySelector('[data-seg=ss] [aria-pressed=true]').dataset.v === 'off'"), 5000)]
        check('S19 (1.86.0) Second Step: Telegram Tap asks only for the website password to turn the tap on; Authenticator App is set up from the choice (scan, code, recovery codes) and shows as on; a wrong password keeps it; Off with the password turns it off',
              ss0 == 'off' and 'turns on the Telegram tap' in tg_msg and on == ['Second Step: Authenticator App', True, True] and kept is True and off == [False, True], (ss0, tg_msg, on, kept, off))
        # the Settings menu of 1.48.5: Web Setting, Data Setting, System Setting (Health first); 1.70.0: the Changelog is part of Updates
        pg.goto(s.base + '/web/settings/#overview'); wait_js(pg, "document.querySelectorAll('#ix-page .ix-snav [data-sec]').length > 0", 20000)
        menu = pg.evaluate("[...document.querySelectorAll('#ix-page .ix-snav [data-sec] span')].map(e => e.textContent)")
        groups = pg.evaluate("[...document.querySelectorAll('#ix-page .ix-snav .ix-sgl')].map(e => e.textContent)")
        check('S9 (1.87.3) the Settings menu: Your Site (General, Appearance, Features), Keep Safe (Security, Backup & Restore), Messages (Notifications, Logs), Upkeep (Updates, Health)',
              menu == ['General', 'Appearance', 'Features', 'Security', 'Backup & Restore', 'Notifications', 'Logs', 'Updates', 'Health'] and groups == ['Your Site', 'Keep Safe', 'Messages', 'Upkeep'], (menu, groups))
        wait_js(pg, "!!document.querySelector('[data-pill=features]').textContent", 15000)
        pills = pg.evaluate("Object.fromEntries([...document.querySelectorAll('#ix-page .ix-snav [data-pill]')].map(e => [e.dataset.pill, e.textContent]))")
        import re as _re
        ok = (pills['general'] == '' and pills['features'] == '7 of 7 On'
              and (pills['logs'] == '' or bool(_re.fullmatch(r'\d+ Problems?', pills['logs'])))
              and (pills['health'] == 'All Fine' or bool(_re.fullmatch(r'\d+ to Fix', pills['health']))))
        words = [w for v in pills.values() for w in v.split() if w[:1].isalpha() and w not in ('of', 'to', 'at', 'h', 'min', 'ago', 'day', 'days')]
        check('S9b (1.87.3) menu labels: Features "7 of 7 On", General none, Health from To Fix, Backup "… ago", all Title Case', ok and all(w[0].isupper() for w in words)
              and (pills['backup'] in ('Never', 'Just Now') or pills['backup'].endswith(' ago')), pills)
        pg.evaluate("localStorage.setItem('hub-logs-seen', '0'); localStorage.setItem('hub-notelog', JSON.stringify([{id:'s9a',m:'Could not save.',b:true,ts:Date.now()},{id:'s9b',m:'Saved.',b:false,ts:Date.now()},{id:'s9c',m:'Upload refused.',b:true,ts:Date.now()}]))")
        pg.reload(); wait_js(pg, "!!document.querySelector('[data-pill=features]').textContent", 20000)
        lg = [pg.inner_text('[data-pill=logs]')]
        pg.click('.ix-snav [data-sec=logs]'); wait_js(pg, "document.querySelector('[data-pill=logs]').textContent === ''", 8000)
        pg.reload(); wait_js(pg, "!!document.querySelector('[data-pill=features]').textContent", 20000); lg.append(pg.inner_text('[data-pill=logs]'))
        check('S9c (1.87.3) Logs shows the problems since your last visit ("2 Problems"), and nothing once Logs was opened', lg == ['2 Problems', ''], lg)
        def at(h, expr):
            pg.goto(s.base + '/web/settings/' + h)
            try: wait_js(pg, expr, 10000); return True
            except Exception: return False
        tabs = "[...document.querySelectorAll('#ix-pane .ix-subt [role=tab]')].map(e => e.textContent).join('|')"
        sel = "(document.querySelector('#ix-pane .ix-subt [aria-selected=true]') || {}).textContent"
        h2 = "(document.querySelector('#ix-pane .ix-ph h2') || {}).textContent"
        sub = "[...document.querySelectorAll('#ix-pane .ix-subseg [aria-selected=true]')].map(e => e.textContent).join('')"
        places = [('#look', 'Appearance', 'Style'), ('#themes', 'Appearance', 'Style'),
                  ('#colors', 'Appearance', 'Style'), ('#glass', 'Appearance', 'Glass'), ('#nav', 'Appearance', 'Bar and Tabs'), ('#pages', 'Appearance', 'Bar and Tabs'), ('#controls', 'Appearance', 'Controls'), ('#logs', 'Logs', 'Notifications')]
        bad = [h for h, t, u in places if not at(h, h2 + " === %s && %s === %s" % (json.dumps(t), sel, json.dumps(u)))]
        check('S10 every address opens its section and tab (#pages and #nav open Appearance > Bar and Tabs, #themes and #colors open Style (1.87.0), #setup General)', not bad, bad)
        # (1.89.1) Health is one page: Server Check, Cleanup and the files list are parts of it, and an address opens its part (the details showing)
        hp = [h for h, e in (('#check', 'server'), ('#cleanup', 'clean'), ('#files', 'files'), ('#health/backups', 'backups'), ('#domains', ''))
              if not (at(h, h2 + " === 'Health' && !!document.querySelector('#ix-hsafe')") and (not e or until(lambda: pg.evaluate("(() => { const r = document.querySelector('#ix-hr-%s'); return !r.querySelector('.ix-rc-x').hidden && r.querySelector('[data-hx]').getAttribute('aria-expanded') === 'true' && r.getBoundingClientRect().top < innerHeight; })()" % e), 8000)))]
        check('S10p (1.89.1) Health has no tabs, and #check, #cleanup, #files and #domains open it with the right part showing', not hp and pg.evaluate("document.querySelectorAll('#ix-pane .ix-subt').length") == 0, hp)
        ss = []
        for q_, want in (('changelog', 'updates'), ('https', 'health/https'), ('clean up', 'health/clean')):   # (1.89.1) "changelog" used to stop the search with an error
            pg.fill('#ix-ss', q_); pg.press('#ix-ss', 'Enter'); ss.append(until(lambda: pg.evaluate('location.hash').startswith('#' + want.split('/')[0]) and pg.evaluate(h2) == {'updates': 'Updates'}.get(want, 'Health'), 8000))
        lost = pg.evaluate("window.__ixShell.impl.searchIndex().filter(x => !/ › /.test(x[3])).map(x => x[0])")
        check('S10q (1.89.1) Search Settings opens Changelog, HTTPS and Clean Up, and every setting it knows leads to a section that exists', all(ss) and not lost, (ss, lost))
        # (1.89.0) Notifications (1.89.13, for Phone Notifications and Telegram) and Backup & Restore are one page each: the old addresses open them at the part that holds it now
        op = [h for h, t, e in (('#telegram/backups', 'Backup & Restore', '#ix-tgbk'), ('#telegram/messages', 'Notifications', '#ix-nt-what'), ('#telegram/instant-replies', 'Notifications', '#ix-nt-ask'), ('#telegram/setup', 'Notifications', '#nt-tok'), ('#push/schedule', 'Notifications', '#nt-cmd'), ('#push', 'Notifications', '#ix-nt-where'), ('#backup/restore', 'Backup & Restore', '#ix-bp-time'),
              ('#backup/import', 'Backup & Restore', '#ix-bp-files'), ('#backup/export', 'Backup & Restore', '#ix-bp-files'), ('#backup/start-over', 'Backup & Restore', '#ix-rsst'))
              if not (at(h, h2 + " === %s && !!document.querySelector('%s')" % (json.dumps(t), e)) and until(lambda: pg.evaluate("(() => { const r = document.querySelector('%s').getBoundingClientRect(); return r.height > 0 && r.top < innerHeight; })()" % e), 8000))]
        check('S10i (1.89.0) Notifications and Backup & Restore have no tabs, and their old addresses open the right part', not op and pg.evaluate("document.querySelectorAll('#ix-pane .ix-subt').length") == 0, op)
        # (1.86.0) no tabs: the old addresses open Security and scroll to the part that holds them now
        sp = [(h, part) for h, part in (('#security/login-approval', 'login'), ('#security/telegram-login-approval', 'login'), ('#security/passkeys', 'login'), ('#security/encryption', 'data'), ('#security/data-protection', 'data'), ('#security/trusted-browsers', 'dev'))]
        bad_s = [h for h, part in sp if not (at(h, h2 + " === 'Security' && !!document.querySelector('#ix-sp-%s')" % part) and until(lambda: pg.evaluate("document.getElementById('ix-sp-%s').getBoundingClientRect().top < innerHeight" % part), 8000))]
        check('S10h (1.86.0) Security has no tabs, and the old addresses (Sign-In, Telegram Login Approval, Passkeys, Encryption, Trusted Browsers) open it at the part that holds them', not bad_s and not pg.evaluate("!!document.querySelector('#ix-pc .ix-tabbar')"), bad_s)
        odd = [h for h in ('#constructor', '#__proto__', '#hasOwnProperty', '#toString/x') if not at(h, h2 + " === 'General'")]
        check('S10d an address that is a built-in JavaScript name (#constructor, #__proto__ ...) opens General, not a broken page (2026-11)', not odd, odd)
        up = [h for h in ('#updates', '#changelog', '#system', '#updates/1.70.0') if not at(h, h2 + " === 'Updates' && !!document.querySelector('.ix-tl .ix-tln.me')")]
        check('S10b (1.88.0) Updates is one page: #updates, #changelog and #system all open it, with no tabs', not up and pg.evaluate("document.querySelectorAll('#ix-pane .ix-subt').length") == 0, up)
        ok = at('#general', "!!document.querySelector('#ix-name')")
        gen = pg.evaluate("[[...document.querySelectorAll('#ix-pc .ix-rc-t b')].map(e => e.textContent), document.querySelectorAll('#ix-pane .ix-subt').length]")
        check('S10c (1.87.1) General holds Site Name, Site Logo, Time Zone and Language (1.90.0), then At a Glance and Shortcuts, and no tabs: Start Here was removed in 1.78.0', ok and gen == [['Site Name', 'Site Logo', 'Time Zone', 'Language'], 0] and at('#setup', h2 + " === 'General'"), gen)
        wait_js(pg, "document.querySelectorAll('#ix-gl .ix-hcards > *').length === 4", 8000)   # the tiles fill in after the pane opens
        gl_line = pg.evaluate("(() => { const b = document.querySelector('#ix-gl'); return b ? [getComputedStyle(b.parentElement).borderTopWidth, document.querySelectorAll('#ix-gl .ix-hcards > *').length] : null; })()")
        lines = pg.evaluate("[...document.querySelectorAll('#ix-pc .ix-rc-x, #ix-pc .ix-ec.ix-auto .ix-ec-b')].map(b => getComputedStyle(b).borderTopWidth)")   # (1.86.9) General is rows now
        check('S10l (1.84.7, 1.84.8) General > Overview shows its four status tiles, and no Settings card has a line between its title and its content', gl_line is not None and gl_line[0] == '0px' and gl_line[1] == 4 and lines and all(x == '0px' for x in lines), (gl_line, lines))
        rows = pg.evaluate("[...document.querySelectorAll('#ix-pc .ix-rc')].map(c => [c.querySelector('.ix-rc-t b').textContent, !!c.querySelector(':scope > .ix-rc-a') && !c.querySelector(':scope > .ix-rc-x')])")
        check('S10i (1.79.7) Site Name and Site Logo are slim rows with the field at the right; Time Zone also shows the time there now (1.87.1)', rows == [['Site Name', True], ['Site Logo', True], ['Time Zone', False], ['Language', True]], rows)
        gq = pg.evaluate("[[...document.querySelectorAll('#ix-pc > .ix-gng > .ix-sect')].map(x => x.textContent), [...document.querySelectorAll('#ix-pc .ix-gnq b')].map(x => x.textContent), /\\d:\\d\\d/.test((document.querySelector('#ix-gnct') || {}).textContent || '')]")
        check('S10t (1.87.1) General: Your Site, At a Glance and Shortcuts parts; four shortcuts; the Time Zone row shows the time at the site', gq[0] == ['Your Site', 'At a Glance', 'Shortcuts'] and gq[1] == ['Back Up', 'Updates', 'Change Password', 'Features'] and gq[2], gq)
        pg.click('#ix-pc .ix-gnq[data-go="updates"]'); gup = until(lambda: pg.evaluate("location.hash.indexOf('updates') >= 0"), 5000)
        check('S10u (1.87.1) a General shortcut opens its page (Updates)', gup, pg.evaluate("location.hash"))
        at('#general', "!!document.querySelector('#ix-name')")
        tzw = pg.evaluate("(() => { const s = document.querySelector('#ix-tz'); return [s.scrollWidth, s.clientWidth, getComputedStyle(s).fontSize]; })()")
        check('S10j (1.80.6) the Time Zone drop-down shows "India Standard Time, IST (UTC+5:30)" whole, not cut off', tzw[0] <= tzw[1] + 1 and tzw[2] == '14px', tzw)
        tzn = until(lambda: pg.evaluate("document.querySelectorAll('#ix-tz option').length > 300 && [...document.querySelectorAll('#ix-tz option')].some(o => o.value === 'Europe/London')"), 15000)   # the list fills in steps: wait for the last zone too
        tzo = pg.evaluate("(() => { const s = document.querySelector('#ix-tz'), o = [...s.options]; return [s.value, o[0].textContent, o.filter(x => x.value === 'Europe/London').length, o.length === new Set(o.map(x => x.value)).size]; })()")
        check('S10k (1.82.7) the Time Zone list opens with the saved zone and then fills in the rest of the zones (each once), keeping the saved choice', bool(tzn) and tzo[0] == 'Asia/Kolkata' and 'India Standard Time' in tzo[1] and tzo[2] == 1 and tzo[3], tzo)
        until(lambda: pg.evaluate("document.querySelectorAll('#ix-gl .ix-hc').length === 4"), 8000)
        gl = pg.evaluate("[[...document.querySelectorAll('#ix-gl .ix-hc small')].map(e => e.textContent), !!document.querySelector('#ix-gl .ix-sect')]")
        check('S10m (1.80.8) General has the Overview: Last Backup, Last Login, Security and Version, then Needs You', gl[0] == ['Last Backup', 'Last Login', 'Security', 'Version'] and gl[1], gl)
        nd = pg.evaluate("[[...document.querySelectorAll('#ix-gl .ix-fix')].map(e => e.textContent), document.querySelector('[data-pill=health]').textContent]")
        check('S10v (1.89.1) General never says nothing needs you while Health has something to fix', (nd[1] == 'All Fine') == any('Nothing needs you' in x for x in nd[0]) and nd[1] != 'All Fine' and any('Health has' in x for x in nd[0]), nd)
        asked = []; pg.on('request', lambda r: asked.append(r.url) if 'action=diag' in r.url else None)
        ok = at('#health', "!!document.querySelector('#ix-hsafe')")
        HF = "[document.querySelector('.ix-snav [data-pill=health]').textContent, document.querySelector('#ix-hsafe .ix-bksafe-t b').textContent, document.querySelectorAll('#ix-pc .ix-hfix').length, [...document.querySelectorAll('#ix-pc > .ix-sect')].map(x => x.textContent), !!document.querySelector('#ix-hf-https')]"
        hf = pg.evaluate(HF); n_ = hf[2]
        check('S10n (1.89.1) Health answers first: the ring, the menu label and the To Fix list agree, and a site without HTTPS has it on that list',
              ok and n_ >= 1 and hf[0] == '%d to Fix' % n_ and hf[1] == ('1 Thing to Fix' if n_ == 1 else '%d Things to Fix' % n_) and hf[3] == ['To Fix', 'Your Site', 'Space', 'Your Server'] and hf[4], hf)
        pg.set_extra_http_headers({'X-Forwarded-Proto': 'https'}); pg.reload(); wait_js(pg, "!!document.querySelector('#ix-hf-https')", 20000); pg.click('#ix-hf-https [data-xo]')
        px = pg.inner_text('#ix-hf-https'); pg.set_extra_http_headers({}); pg.reload(); wait_js(pg, "!!document.querySelector('#ix-hf-https')", 20000)
        check('S10p (1.89.19) behind an HTTPS proxy that is not listed, Health says so and gives its address and the line to add', 'Your Proxy Is Not Listed' in px and "define('HUB_TRUSTED_PROXY', '127.0.0.1');" in px, px)
        pg.click('#ix-hf-https [data-xo]'); pg.wait_for_selector('#ix-hf-https [data-host]')
        cp = pg.evaluate("[document.querySelector('#ix-hf-https [data-host]').dataset.host, document.querySelectorAll('#ix-hf-https .ix-hsteps li').length]")
        pg.click('#ix-hr-speed .ix-rc-t'); op_ = pg.evaluate("!document.querySelector('#ix-hr-speed .ix-rc-x').hidden")
        pg.focus('#ix-hr-speed [data-hx]'); pg.keyboard.press('Escape'); op_ = [op_, pg.evaluate("[document.querySelector('#ix-hr-speed .ix-rc-x').hidden, document.activeElement.dataset.hx]")]
        check('S10r (1.89.1) Show Me How gives the steps and a message for the host; pressing a row opens its details and Escape closes them, back on its arrow', cp[0].startswith('Hello,') and s.base in cp[0] and cp[1] == 3 and op_ == [True, [True, 'speed']], (cp, op_))
        quiet = not asked and 'Press Check Again' in pg.inner_text('#ix-hr-server .ix-rc-t')
        pg.click('#ix-hagain'); tested = until(lambda: 'Connections tested' in (pg.evaluate("(document.querySelector('#ix-hr-server .ix-rc-t') || {}).textContent") or ''), 45000)
        check('S10t (1.89.1) opening Health asks no other website; Check Again tests the connections and remembers when', quiet and tested and len(asked) == 1 and pg.evaluate("document.querySelectorAll('#ix-hr-server .ix-chkrow').length") == 18, (quiet, tested, len(asked)))
        s.php("@unlink(hub_jpath(hub_dir('core') . '/check-reach.json'));")
        os.makedirs(os.path.join(s.dir, 'web', 'links'), exist_ok=True)
        open(os.path.join(s.dir, 'web', 'links', 'error_log'), 'w').write('\n'.join(['[16-Nov-2026 10:0%d:00 UTC] PHP Warning:  Undefined variable $x in /a.php on line 5' % (i % 10) for i in range(12)] + ['[16-Nov-2026 10:30:00 UTC] PHP Notice:  once in /b.php on line 9']) + '\n')
        ok = at('#logerr', "!!document.querySelector('#ix-pc .ix-log pre')")
        eg = pg.evaluate("(document.querySelector('#ix-pc .ix-log pre') || {}).textContent")
        check('S10o (1.80.8) PHP Errors: 12 of the same error show as one line "seen 12 times", and a one-off stays as it is', ok and 'seen 12 times' in eg and eg.count('Undefined variable') == 1 and 'PHP Notice:  once' in eg and '(seen 1 times)' not in eg, eg)
        s.php("hub_act('backup', 'downloaded: links'); hub_act('settings', 'theme, accent'); hub_act('update', '1.77.5 to 1.78.0');")
        ok = at('#logsign', "document.querySelectorAll('#ix-pc .ix-chkrow').length >= 3")
        rows = pg.evaluate("[...document.querySelectorAll('#ix-pc .ix-chkrow b')].map(b => b.textContent)")
        check('S10e Logs > Activity (1.78.0, was Sign-Ins) lists what was done, with what it was about', ok and 'Backup: downloaded: links' in rows and 'Settings Saved: theme, accent color' in rows and 'Site Updated: 1.77.5 to 1.78.0' in rows and at('#logs', tabs + " === 'Notifications|Activity|PHP Errors'"), rows)
        at('#logsign', "!!document.querySelector('#ix-pc .ix-acl')")
        lg = pg.evaluate("[[...document.querySelectorAll('#ix-pc .ix-lgsum .ix-lgst b')].length, [...document.querySelectorAll('#ix-pc .ix-acl')].length, [...document.querySelectorAll('#ix-pc .ix-sect')].map(x => x.textContent).find(t => t.startsWith('Today')) || '', [...document.querySelectorAll('#ix-pc .ix-acr-i')].map(i => getComputedStyle(i).backgroundImage.startsWith('linear-gradient')), new Set([...document.querySelectorAll('#ix-pc .ix-acr-i')].map(i => i.style.getPropertyValue('--tc'))).size]")
        check('S10v (1.87.1) Logs > Activity: four counts at the top, rows grouped by day under a "Today" heading, each with its own solid colour tile by kind', lg[0] == 4 and lg[1] >= 1 and lg[2].startswith('Today') and len(lg[3]) >= 3 and all(lg[3]) and lg[4] >= 3, lg)
        # (1.89.19) moved, renamed, saved, added and deleted each look different, and the icon says what it was about; the name after the colon never counts
        at('#logs', "!!document.querySelector('#ix-pc .ix-lgr')")
        pg.evaluate("['Link moved: Backup of Mine', 'Category renamed: Cars', 'Tab saved: Trips', 'Link saved: Shop', 'Link deleted: Old'].forEach(m => HUB.toast(m))")
        at('#logsign', "!!document.querySelector('#ix-pc .ix-acl')"); at('#logs', "[...document.querySelectorAll('#ix-pc .ix-lgr')].some(r => r.innerText.includes('Backup of Mine'))")
        look = pg.evaluate("['Backup of Mine', 'Cars', 'Trips', 'Shop', 'Old'].map(n => { const r = [...document.querySelectorAll('#ix-pc .ix-lgr')].find(x => x.innerText.includes(': ' + n)); return r ? [r.querySelector('.ix-lgk').textContent.trim(), r.querySelector('.ix-ntl path').getAttribute('d'), getComputedStyle(r.querySelector('.ix-ntl')).backgroundImage] : null; })")
        check('S10w (1.89.19) Logs tells moved, renamed, saved and deleted apart by label, color and icon, and a saved link from a saved tab by icon', all(look) and [x[0] for x in look] == ['Moved', 'Renamed', 'Saved', 'Saved', 'Deleted']
              and len({look[i][1] for i in (0, 1, 2, 3)}) == 4 and look[3][1] == look[4][1] and len({look[i][2] for i in (0, 1, 2, 4)}) == 4, look)
        # (1.79.3) Notifications keep more: the kind, where it happened, the detail and the full date with seconds
        pg.evaluate("HUB.toast('Link deleted: Router page', false, false, null, 'It was in the Home category')")
        at('#logs', "!!document.querySelector('#ix-pc .ix-lgr .ix-lgk')"); pg.reload(wait_until='domcontentloaded')
        ok = at('#logs', "[...document.querySelectorAll('#ix-pc .ix-lgr')].some(r => r.innerText.includes('Router page'))")
        row1 = pg.evaluate("([...document.querySelectorAll('#ix-pc .ix-lgr')].find(r => r.innerText.includes('Router page')) || {innerText: ''}).innerText")
        check('S10f Logs > Notifications shows what kind it was, where, the detail and the full date with seconds', ok and 'Link deleted: Router page' in row1 and 'Deleted' in row1 and 'It was in the Home category' in row1 and re.search(r'20\d\d.*\d:\d\d:\d\d', row1.replace('\n', ' ')) is not None, row1)
        nt = pg.evaluate("[...document.querySelectorAll('#ix-pc .ix-lgr .ix-ntl')].slice(0, 3).map(t => [getComputedStyle(t).backgroundImage.includes('linear-gradient'), getComputedStyle(t.querySelector('svg')).stroke])")
        check('S10w (1.87.1) a message tile in Logs is a solid colour tile with a white icon, like the rest of the site', len(nt) >= 1 and all(x[0] and x[1] == 'rgb(255, 255, 255)' for x in nt), nt)
        # (1.80.6) 100 lines to a page in Logs > Notifications; 250 seeded lines make three pages
        pg.evaluate("localStorage.setItem('hub-notelog', JSON.stringify(Array.from({length: 250}, (_, i) => ({id: 'pgs' + String(i).padStart(5, '0'), m: 'Seed ' + i, b: false, k: '', s: '', p: '', w: '', d: '', ts: Date.now() - i * 1000}))))")
        pg.reload(wait_until='domcontentloaded')
        ok = at('#logs', "document.querySelectorAll('#ix-pc .ix-lgr').length === 100 && !!document.querySelector('#ix-pc .ix-lgpg')")
        lab1 = pg.evaluate("(() => { const n = document.querySelector('#ix-pc .ix-lgpg .ix-lgpn'); const i = n && n.querySelector('input'); return i ? 'Page ' + i.value + ' of ' + i.max : ''; })()")
        pg.click('#ix-pc .ix-lgpg [data-pg="1"]')
        until(lambda: pg.evaluate("(document.querySelector('#ix-pc #ix-lgpn') || {}).value") == '2', 5000)
        n2 = pg.evaluate("document.querySelectorAll('#ix-pc .ix-lgr').length")
        check('S10g (1.80.6) Logs > Notifications shows 100 to a page, with Previous, Next and "Page 2 of 3"', ok and n2 == 100 and re.match(r'Page 1 of \d+$', (lab1 or '')) is not None, [lab1, n2])
        lw = pg.evaluate("(() => { const r = document.querySelector('#ix-pc .ix-lgr'), w = q => r.querySelector(q).getBoundingClientRect(); return [Math.round(w('.ix-lgt').width), Math.round(w('.ix-lgm').width), w('.ix-lgt').right <= w('.ix-lgm').left && w('.ix-lgm').right <= w('.ix-lgk').left] })()")
        check('S10q (1.89.15) Logs: a message gets most of the line, not a narrow column, and nothing overlaps', lw[0] > lw[1] * 1.8 and lw[2], lw)
        pg.fill('#ix-lgq', 'Seed 17'); until(lambda: pg.evaluate("document.querySelectorAll('#ix-pc .ix-lgr').length") <= 11, 5000)
        sr = pg.evaluate("[document.querySelectorAll('#ix-pc .ix-lgr').length, [...document.querySelectorAll('#ix-pc .ix-lgr .ix-lgt b')].every(b => b.textContent.includes('Seed 17')), document.activeElement && document.activeElement.id]")
        check('S10p (1.80.8) the search box narrows Notifications as you type and keeps the cursor in it', 0 < sr[0] <= 11 and sr[1] and sr[2] == 'ix-lgq', sr)
        bar = pg.evaluate("(() => { const r = q => document.querySelector(q).getBoundingClientRect(); return [r('#ix-pc .ix-lgbar .ix-seg').top, r('#ix-lgq').top, r('#ix-lgd').top, r('#ix-lgex').top, r('#ix-lgclr').top, r('#ix-lgage').top, r('.ix-lgchips').top, document.querySelector('#ix-lgmb') === null]; })()")
        check('S10s (1.80.10) Notifications has two lines: All/Problems, Search and time on the first; the chips, Export, Clear Older Than and Clear on the second, no menu', max(bar[:3]) - min(bar[:3]) < 8 and max(bar[3:7]) - min(bar[3:7]) < 12 and bar[3] > bar[0] + 20 and bar[7], bar)
        with pg.expect_download() as dl:
            pg.click('#ix-lgex')
        check('S10q (1.80.8) Export downloads what is shown as a .csv file', dl.value.suggested_filename.startswith('notifications-') and dl.value.suggested_filename.endswith('.csv'), dl.value.suggested_filename)
        pg.fill('#ix-lgq', '')
        pg.evaluate("localStorage.setItem('hub-notelog', JSON.stringify([{id: 'old00001', m: 'Old one A', b: false, k: '', s: '', p: '', w: '', d: '', ts: Date.now() - 3 * 86400000}, {id: 'old00002', m: 'Old one B', b: false, k: '', s: '', p: '', w: '', d: '', ts: Date.now() - 4 * 86400000}, {id: 'new00001', m: 'New one C', b: false, k: '', s: '', p: '', w: '', d: '', ts: Date.now() - 1000}]))")
        pg.reload(wait_until='domcontentloaded'); at('#logs', "document.querySelectorAll('#ix-pc .ix-lgr').length > 0")
        pg.select_option('#ix-lgage', '1')
        until(lambda: pg.evaluate("![...document.querySelectorAll('#ix-pc .ix-lgr .ix-lgt b')].some(b => b.textContent.startsWith('Old one'))"), 5000)
        ca = pg.evaluate("[...document.querySelectorAll('#ix-pc .ix-lgr .ix-lgt b')].map(b => b.textContent)")
        check('S10r (1.80.8) Clear Older Than 1 Day removes the older messages and keeps the newer one', 'New one C' in ca and not any(x.startswith('Old one') for x in ca), ca)
        order = pg.evaluate("[...document.querySelectorAll('#ix-bar .ix-tools > *')].map(e => e.id === 'ix-bell' ? 'bell' : (e.dataset.ix || e.id))")
        check('S10k (1.80.6) the bar order is theme, alerts, backup, settings', 'theme' in order and 'bell' in order and order.index('bell') == order.index('theme') + 1 and (('backup' not in order) or order.index('backup') > order.index('bell')), order)
        # (1.79.0) Clear needs the website password; a wrong one clears nothing, the right one leaves a single "Activity Cleared" line
        at('#logsign', "!!document.querySelector('#ix-actgo') && !document.querySelector('#ix-actgo').disabled")
        pg.click('#ix-actgo'); pg.fill('#ix-actpw', 'not my password'); pg.click('#ix-actgo')
        wrong = until(lambda: pg.evaluate("document.querySelector('#ix-acterr').textContent !== ''"), 8000) and pg.evaluate("document.querySelectorAll('#ix-pc .ix-chkrow').length") >= 3
        pg.fill('#ix-actpw', PW); pg.click('#ix-actgo')
        gone = until(lambda: pg.evaluate("document.querySelectorAll('#ix-pc .ix-chkrow').length === 1 && document.querySelector('#ix-pc .ix-chkrow b').textContent.startsWith('Activity Cleared')"), 12000)
        check('S10f Logs > Activity > Clear asks for the website password, a wrong one clears nothing, the right one leaves one "Activity Cleared" line (1.79.0)', wrong and gone, (wrong, gone))
        ok = at('#nav', tabs + " === 'Style|Bar and Tabs|Controls|Glass' && !!document.querySelector('#ix-pc #ix-tabl .ix-pgr') && !!document.querySelector('#ix-pc .ix-navpick')")
        cards = pg.evaluate("[...document.querySelectorAll('#ix-pc .ix-apm .ix-rc-t b')].map(e => e.textContent)")
        check('S11 (1.87.0) Appearance has four tabs (Style, Bar and Tabs, Controls, Glass); Bar and Tabs holds Navigation Style with the two bar switches and the Tabs list',
              ok and cards == ['Navigation Style', 'Tabs'] and pg.evaluate("!!document.querySelector('#ix-hb') && !!document.querySelector('#ix-bh')"), (pg.evaluate(tabs), cards))
        at('#controls', "!!document.querySelector('#ix-pc select[data-ui=btn]')")
        def setui(k, v): pg.select_option('#ix-pc select[data-ui=%s]' % k, v)   # (1.84.8) the Look choices are lists
        # (1.83.3) Buttons, Effects and Sliders: five choices each; a choice shows on the page at once, the first choice is the built-in look
        five = pg.evaluate("['btn', 'fx', 'rng'].map(k => document.querySelectorAll('#ix-pc select[data-ui=' + k + '] option').length)")
        for seg_, val in (('btn', '2'), ('fx', '4'), ('rng', '1')): setui(seg_, val)
        shown = pg.evaluate("[document.documentElement.dataset.ixBtn, document.documentElement.dataset.ixFx, document.documentElement.dataset.ixRng]")
        pill = pg.evaluate("getComputedStyle(document.querySelector('#ix-pc .ix-apvs .ix-btn')).borderTopLeftRadius")
        for seg_ in ('btn', 'fx', 'rng'): setui(seg_, '0')
        back0 = pg.evaluate("[document.documentElement.dataset.ixBtn, document.documentElement.dataset.ixFx, document.documentElement.dataset.ixRng]")
        check('S11u (1.83.3) Look has Buttons, Effects and Sliders with five choices each; a choice shows at once (Pill makes round buttons) and the first choice removes it', five == [5, 5, 5] and shown == ['2', '4', '1'] and pill.startswith('999') and back0 == [None, None, None], (five, shown, pill, back0))
        # (1.87.0) the Live Preview sits beside the choices on Style, Bar and Tabs and Controls (Glass has its photo); it shows the bar, a card with buttons and a switch,
        # a field and a list, chips with icons and a slider; it can't be clicked into; its Dark and Light switch shows the other mode on the whole page for now
        lp = []
        for h in ('#look', '#bar', '#controls'):
            at(h, "!!document.querySelector('#ix-pc .ix-apv .ix-apvs')")
            lp.append(pg.evaluate("(() => { const v = document.querySelector('#ix-pc .ix-apv'), u = v.querySelector('.ix-apvs'), r = v.getBoundingClientRect(), m = document.querySelector('#ix-pc .ix-apm').getBoundingClientRect(); return [u.querySelectorAll('.ix-apvb span').length, u.querySelectorAll('.ix-btn').length, !!u.querySelector('input.ix-sw'), !!u.querySelector('input[type=text]') && !!u.querySelector('select'), u.querySelectorAll('.fbtn').length, !!u.querySelector('input[type=range]'), u.inert, getComputedStyle(v).position, r.left > m.right - 2]; })()"))
        at('#controls', "!!document.querySelector('#ix-pc .ix-apv [data-seg=pvmode]')")
        pg.click('#ix-pc .ix-apv [data-seg=pvmode] [data-v=light]')
        lightpv = until(lambda: pg.evaluate("document.documentElement.dataset.theme === 'light' && !!document.querySelector('#ix-pc select[data-ui=btn]')"), 5000)
        pg.click('#ix-pc .ix-apv [data-seg=pvmode] [data-v=dark]'); until(lambda: pg.evaluate("document.documentElement.dataset.theme === 'dark'"), 5000)
        check('S11v (1.87.0) the Live Preview is beside the choices on Style, Bar and Tabs and Controls (sticky, on the right): the bar, two buttons and a switch, a field and a list, chips and a slider, none of it clickable; its Light switch shows light mode at once',
              all(x == [4, 3, True, True, 2, True, True, 'sticky', True] for x in lp) and lightpv, (lp, lightpv))
        # (1.84.5) Focus Ring, Switches, Fields, Corners, Spacing and Motion: each shows at once on the page, the first choice removes it
        sixc = pg.evaluate("['foc', 'sw', 'fld', 'cor', 'den', 'mot'].map(k => document.querySelectorAll('#ix-pc select[data-ui=' + k + '] option').length)")
        for seg_, val in (('foc', '3'), ('sw', '1'), ('fld', '3'), ('cor', '1'), ('den', '2'), ('mot', '1')): setui(seg_, val)
        html_ = "[...['ixFoc', 'ixSw', 'ixFld', 'ixCor', 'ixDen', 'ixMot'].map(k => document.documentElement.dataset[k])]"
        shown2 = pg.evaluate(html_)
        until(lambda: pg.evaluate("getComputedStyle(document.querySelector('#ix-pc .ix-eg-rows .ix-tg')).paddingBottom") == '17px', 3000)   # a row's spacing eases in
        look = pg.evaluate("(() => { const u = document.querySelector('#ix-pc .ix-apvs'), sw = document.querySelector('#ix-pc .ix-eg input.ix-sw'), f = u.querySelector('input[type=text]'), bx = document.querySelector('#ix-pc .ix-eg-box'), t = getComputedStyle(document.querySelector('#ix-pc .ix-eg-rows .ix-tg')); return [sw.getBoundingClientRect().width, getComputedStyle(f).borderBottomWidth, getComputedStyle(f).borderTopWidth, getComputedStyle(bx).borderTopLeftRadius, t.paddingBottom, getComputedStyle(document.querySelector('#ix-pc .ix-btn')).transitionDuration]; })()")
        for seg_ in ('foc', 'sw', 'fld', 'cor', 'den', 'mot'): setui(seg_, '0')
        back1 = pg.evaluate(html_)
        check('S11x (1.84.5) Look: Focus Ring, Switches, Fields, Corners, Spacing and Motion have 5, 5, 5, 4, 3 and 2 choices; each shows at once (a small switch is 40 px, an underline field has only a bottom line, Sharp corners, Roomy rows, reduced motion) and the first choice removes it',
              sixc == [5, 5, 5, 4, 3, 2] and shown2 == ['3', '1', '3', '1', '2', '1'] and look[0] == 40 and look[1] == '2px' and look[2] == '0px' and look[3] == '1.8px' and look[4] == '17px' and look[5].startswith('1e-05') and back1 == [None] * 6, (sixc, shown2, look, back1))
        # (1.84.9) every Look row has a small live sample in the middle (on a screen wide enough for it); a sample shows the current choice and the Motion dot stops with Always Reduce
        eg = pg.evaluate("[...document.querySelectorAll('#ix-pc select[data-ui]')].map(s => { const e = s.closest('.ix-tg').querySelector('.ix-eg'); return !!e && e.children.length > 0 && getComputedStyle(e).display !== 'none'; })")
        setui('mot', '1'); dot0 = pg.evaluate("getComputedStyle(document.querySelector('#ix-pc .ix-eg-dot')).animationIterationCount"); setui('mot', '0')
        check('S11y (1.84.9) Look: each of the twelve rows (three for Icons since 1.84.14) has a live sample between its name and its list; the Motion sample stops moving with Always Reduce', len(eg) == 12 and all(eg) and dot0 == '1', (eg, dot0))
        # (1.84.14) Look > Icons: Tile (5), Shape (3) and Line (3); a choice shows at once on every icon tile (the Settings menu, the bar, the sample), the first choice removes it
        ic3 = pg.evaluate("['ico', 'ics', 'icw'].map(k => document.querySelectorAll('#ix-pc select[data-ui=' + k + '] option').length)")
        tilebg = "(() => { const t = document.querySelector('#ix-page .ix-snav .ix-sti'), b = document.querySelector('#ix-bar .ix-pt'), e = document.querySelector('#ix-pc .ix-eg-ic .ix-rt'); return [getComputedStyle(t).backgroundImage !== 'none', getComputedStyle(b).backgroundImage !== 'none', getComputedStyle(e).backgroundImage !== 'none', getComputedStyle(t).borderTopLeftRadius, getComputedStyle(e.querySelector('svg')).strokeWidth]; })()"
        before = pg.evaluate(tilebg)
        setui('ico', '2'); setui('ics', '1'); setui('icw', '2')
        shown3 = pg.evaluate("[document.documentElement.dataset.ixIco, document.documentElement.dataset.ixIcs, document.documentElement.dataset.ixIcw]")
        after = pg.evaluate(tilebg)
        outline = pg.evaluate("getComputedStyle(document.querySelector('#ix-page .ix-snav .ix-sti')).boxShadow")
        for seg_ in ('ico', 'ics', 'icw'): setui(seg_, '0')
        back3 = pg.evaluate("[document.documentElement.dataset.ixIco, document.documentElement.dataset.ixIcs, document.documentElement.dataset.ixIcw]")
        again = pg.evaluate(tilebg)
        check('S11z (1.84.14) Look > Icons: Tile, Shape and Line (9, 3 and 3 choices: iPhone and Android since a later 1.84.14 change, Glass and Neon since 1.87.1); Outline, Circle and Bold show at once on the Settings menu, the bar and the sample (no colour fill, round, a thicker line) and Color, Rounded and Classic bring the built-in look back',
              ic3 == [9, 3, 3] and before[:3] == [True, True, True] and shown3 == ['2', '1', '2'] and after[:3] == [False, False, False] and after[3] == '50%' and after[4] == '2.7px' and 'inset' in outline and back3 == [None] * 3 and again == before, (ic3, before, shown3, after, outline, back3, again))
        # (1.87.2) Tile lists nine looks (Glass and Neon are new; the cards of 1.87.1 went back to a list)
        tl = pg.evaluate("[...document.querySelectorAll('#ix-pc select[data-ui=ico] option')].map(o => o.textContent).join(',')")
        setui('ico', '8'); neon = pg.evaluate("[document.documentElement.dataset.ixIco, getComputedStyle(document.querySelector('#ix-bar .ix-pt')).boxShadow.includes('inset')]"); setui('ico', '0')
        check('S11p (1.87.1, 1.87.2) Icons > Tile is a list of nine looks; Neon shows at once as a glowing ring on the bar icons', tl == 'Color,Soft,Outline,One Color,No Tile,iPhone,Android,Glass,Neon' and neon == ['8', True], (tl, neon))
        setui('ico', '1'); soft = pg.evaluate("(() => { const c = document.createElement('canvas').getContext('2d'); c.fillStyle = getComputedStyle(document.querySelector('#ix-pc .ix-rc .ix-rc-i')).backgroundColor; c.fillRect(0, 0, 1, 1); return [...c.getImageData(0, 0, 1, 1).data]; })()"); setui('ico', '0')
        check('S11q (1.87.1) Tile Soft: a Settings row tile is a tint of its own colour (Font is blue), not grey', soft[3] > 0 and max(soft[:3]) - min(soft[:3]) > 60, soft)
        # (1.84.15) the 1.84.14 bug: a Look choice showed no Save Settings and was never saved (Settings' own list lacked the Icons choices).
        # Every one of the twelve now shows Save; a saved one reaches Links and is still there after a reload of Settings.
        keys = pg.evaluate("[...document.querySelectorAll('#ix-pc select[data-ui]')].map(s => s.dataset.ui)")
        nosave = []
        for k in keys:
            setui(k, '1')
            if not pg.evaluate("!document.getElementById('ix-sf').hidden && !document.getElementById('ix-save').disabled"): nosave.append(k)
            setui(k, '0')
        setui('icw', '2'); setui('ico', '5')
        pg.click('#ix-save'); until(lambda: ((s.get('state').get('ui') or {}).get('icw')) == 2, 8000)
        lp_ = ctx.new_page(); lp_.goto(s.base + '/web/links/', wait_until='domcontentloaded'); wait_js(lp_, "document.readyState === 'complete'", 15000)
        onlinks = lp_.evaluate("[document.documentElement.dataset.ixIcw, document.documentElement.dataset.ixIco]"); lp_.close()
        at('#controls', "!!document.querySelector('#ix-pc select[data-ui=icw]')"); pg.reload(); wait_js(pg, "!!document.querySelector('#ix-pc select[data-ui=icw]')", 15000)
        kept = pg.evaluate("[document.querySelector('#ix-pc select[data-ui=icw]').value, document.querySelector('#ix-pc select[data-ui=ico]').value]")
        s.post('settings', {'settings': {'ui': {}}})
        check('S11w (1.84.15) every Look choice (all twelve) shows Save Settings when changed; a saved Line Bold and Tile iPhone reach Links and are kept after a reload',
              len(keys) == 12 and nosave == [] and onlinks == ['2', '5'] and kept == ['2', '5'], (keys, nosave, onlinks, kept))
        ok = at('#look', "!!document.querySelector('#ix-pc #ix-colors')")
        style = pg.evaluate("[[...document.querySelectorAll('#ix-pc .ix-apm > .ix-sect')].map(x => x.firstChild.textContent.trim()), [...document.querySelectorAll('#ix-pc .ix-apm .ix-rc-t b')].map(e => e.textContent)]")
        at('#controls', "!!document.querySelector('#ix-font')")
        ctl = pg.evaluate("[[...document.querySelectorAll('#ix-pc .ix-apm > .ix-sect')].map(x => x.firstChild.textContent.trim()), [...document.querySelectorAll('#ix-pc .ix-apm .ix-rc-t b')].map(e => e.textContent), !document.querySelector('#ix-glass, #ix-pc .ix-apk, #ix-pc .ix-navpick')]")
        check('S13 (1.87.0) Style holds Your Look (Mode, Accent Color, Preset, My Presets) and Fine-Tune Colors (Menu Bar, Page, Text, Different Colors per Page, Start Over); Controls holds Text, Buttons and Fields, Icons and Shape, and nothing from the other tabs',
              ok and style == [['Your Look', 'Fine-Tune Colors'], ['Mode', 'Accent Color', 'Preset', 'My Presets', 'Menu Bar', 'Page', 'Text', 'Different Colors per Page', 'Start Over']]
              and ctl == [['Text', 'Buttons and Fields', 'Icons and Shape'], ['Font', 'Text Sizes', 'Buttons and Controls', 'Icons', 'Shape, Spacing and Motion'], True], (style, ctl))
        pg.click('#ix-pc [data-ts="cards"]'); wait_js(pg, "!!document.querySelector('#ix-dlg.open #ix-tzs')", 5000)
        tsz = pg.evaluate("[document.querySelector('#ix-dlg.open h2').textContent, document.querySelectorAll('#ix-dlg.open input[type=range]').length, !!document.querySelector('#ix-dlg.open .ix-tss-cards')]")
        pg.evaluate("(() => { const r = document.querySelector('#ix-dlg.open input[type=range]'); r.value = r.max; r.dispatchEvent(new Event('input')); })()")
        rk = pg.evaluate("document.querySelector('#ix-dlg.open input[type=range]').dataset.k"); rmax = pg.evaluate("+document.querySelector('#ix-dlg.open input[type=range]').max")
        pg.click('#ix-tzs'); until(lambda: ((s.get('state').get('sizes') or {}).get('cards') or {}).get(rk) == rmax, 5000)
        check('S13b Look > Cards Text Sizes opens the Cards sizes (title, sliders, sample) and saves them for Cards', tsz[0] == 'Cards: Text Sizes' and tsz[1] >= 2 and tsz[2] and ((s.get('state').get('sizes') or {}).get('cards') or {}).get(rk) == rmax, (tsz, s.get('state').get('sizes')))
        wait_js(pg, "!document.querySelector('#ix-dlg.open')", 5000)   # the window has closed before the next section opens
        s.post('settings', {'settings': {'sizes': {}}})
        at('#colors', "!!document.querySelector('#ix-pc .ix-apk')")
        check('S14 Colors holds Accent Color: 10 colors (the 1.65.3 picker) and your own, and no second Accent row', pg.evaluate("document.querySelectorAll('#ix-pc .ix-sw [data-c]').length") == 10 and pg.evaluate("!!document.querySelector('#ix-acc') && !document.querySelector('[data-sa]')"))
        ok = at('#glass', "!!document.querySelector('#ix-glass2')")
        check('S14b the glass on/off switch is on the Glass tab (Glass on the Bar)', ok)
        ok = at('#features', "!!document.querySelector('#ix-pc .ix-help #ix-inst') && !!document.querySelector('#ix-pc .ix-help #ix-keysb')")
        check('S14e Features ends with Install on Your Phone and Keyboard Shortcuts (1.77.2)', ok)
        ok = at('#features', "document.querySelectorAll('#ix-pc .ix-fcard').length === 8")
        opn = pg.evaluate("[...document.querySelectorAll('#ix-pc .ix-fcard a.ix-btn')].map(a => a.getAttribute('href').replace(/^.*web\\//, ''))")
        check('S14f every page card on Features has an Open link to its page (1.77.3; cards since 1.87.0)', ok and opn == ['home/', 'links/', 'info/', 'cards/', 'tasks/', 'files/', 'tools/'], opn)
        stale = pg.evaluate("[document.querySelector('#ix-pc').textContent.includes('Suggested for You'), document.querySelectorAll('#ix-pc .ix-fcard .ix-cl-tag').length]")
        check('S14g (1.87.3) Features no longer describes Files\' Suggested for You (gone since 1.79.1), and no page card says New', stale == [False, 0], stale)
        pg.click('#ix-pc [data-ftm="files"]'); pg.wait_for_selector('#ix-fm-files .ix-frel [data-rel]')
        rel = pg.evaluate("[...document.querySelectorAll('#ix-fm-files .ix-frel [data-rel]')].map(b => b.dataset.rel)")
        pg.click('#ix-fm-files .ix-frel [data-rel="security/encryption"]')
        wait_js(pg, h2 + " === 'Security'", 8000)
        check('S14g What It Does lists a page\'s related settings and a button opens them (Files: Encryption in Security)', rel == ['security/encryption', 'backup/overview'] and pg.evaluate(h2) == 'Security' and until(lambda: pg.evaluate("document.getElementById('ix-sp-data').getBoundingClientRect().top < innerHeight"), 8000), (rel, pg.evaluate(h2)))   # (1.86.0) at Lock Private Data
        ok = at('#check', "document.querySelectorAll('#ix-hr-server .ix-checks .ix-chkrow').length >= 14 && !!document.querySelector('#ix-pc .ix-fls .ix-chgs, #ix-pc .ix-fls .ix-status')")
        check('S14d Health lists the server checks and compares the files on the server', ok)
        # (1.79.0) Health > Clean Up: earlier versions beyond the newest three can be cleaned with a held button; the page's own data stays
        s.php("$d = hub_data_root() . '/info/versions'; @mkdir($d, 0755, true); for ($i = 1; $i <= 6; $i++) { $f = \"$d/cu$i.php\"; file_put_contents($f, '<?php // x'); touch($f, time() - (7 - $i) * 100); }")
        ok = at('#cleanup', "!!document.querySelector('#ix-cl-versions [data-cl]:not([disabled])')")
        kinds = pg.evaluate("[...document.querySelectorAll('#ix-pc .ix-hcl span > b')].map(e => e.textContent)")
        pg.click('#ix-cl-versions [data-cl]')
        done = until(lambda: pg.evaluate("!document.querySelector('#ix-cl-versions [data-cl]') && /Nothing$/.test(document.querySelector('#ix-cl-versions').textContent)"), 12000)
        left = s.php("echo count(glob(hub_data_root() . '/info/versions/cu*.php'));").strip()
        check('S14e Health > Clean Up lists four kinds; Clean on Earlier Versions removes all but the newest three (1.79.0)', ok and kinds == ['Earlier Versions', 'Unused Start Page Photos', 'Old Logins', 'Error Logs'] and done and left == '3', (ok, kinds, done, left))
        # (1.79.0) Features: turning Cards and Telegram off is for real (the page says so, its api refuses, Telegram leaves Notifications); on again brings it back
        ok = at('#features', "!!document.querySelector('[data-off=cards]') && document.querySelectorAll('[data-off]').length === 5")
        pg.evaluate("document.querySelector('[data-off=cards]').click()"); pg.evaluate("document.querySelector('[data-off=telegram]').click()")
        saved = until(lambda: s.php("echo json_encode(hub_settings()['off']);").strip() == '["telegram","cards"]', 10000)
        at('#notifications', "!!document.querySelector('.ix-nttg')")   # (1.89.13) the page stays for the devices; Telegram's own part goes
        tg_gone = pg.evaluate("[document.querySelectorAll('.ix-ntm [data-k]').length, document.querySelectorAll('.ix-ntm [data-u]').length, !!document.querySelector('#nt-feat'), !!document.querySelector('#ix-nt-ask')]") == [0, 5, True, False]
        pg.goto(s.base + '/web/cards/'); notice = until(lambda: pg.evaluate("!!document.querySelector('#ix-offp') && document.querySelector('#ix-offp h1').textContent === 'Cards is turned off'"), 10000)
        api_off = pg.evaluate("fetch('/web/cards/api.php?action=load').then(r => r.status)")
        s.php("hub_settings_update(function ($x) { $x['off'] = []; return $x; });")
        pg.goto(s.base + '/web/cards/'); back = until(lambda: pg.evaluate("!document.querySelector('#ix-offp') && !!document.querySelector('#list')"), 10000)
        check('S14f Settings > Features switches turn Cards and Telegram off for real, and on again brings them back (1.79.0)', ok and saved and tg_gone and notice and api_off == 403 and back, (ok, saved, tg_gone, notice, api_off, back))
        # (1.86.17) two switches flipped quickly: the first save is held back (a slow server), so without one save at a time the second
        # reached the server first and the older list won (Telegram came back on); now both stay off, on the server and on screen
        ok = at('#features', "document.querySelectorAll('[data-off]').length === 5")
        pg.evaluate("""(() => { const f = window.fetch; let n = 0; window.__offDone = 0; window.fetch = function (u, o) { const off = String(u).includes('features_off');
            const go = () => f.call(this, u, o).then(r => { if (off) window.__offDone++; return r; });
            return off && n++ === 0 ? new Promise(r => setTimeout(r, 1500)).then(go) : go(); }; })()""")
        pg.evaluate("document.querySelector('[data-off=cards]').click()"); pg.evaluate("document.querySelector('[data-off=telegram]').click()")
        done = until(lambda: pg.evaluate("window.__offDone >= 2"), 15000)
        both = s.php("echo json_encode(hub_settings()['off']);").strip()
        screen = until(lambda: pg.evaluate("[document.querySelector('[data-off=cards]').checked, document.querySelector('[data-off=telegram]').checked]") == [False, False], 5000)
        s.php("hub_settings_update(function ($x) { $x['off'] = []; return $x; });")
        check('S14h (1.86.17) two Features switches flipped quickly while the server is slow both stay off (one save at a time; the older list never wins)',
              ok and done and both == '["telegram","cards"]' and screen, (ok, done, both, screen))
        # (1.87.0) Browse All opens every preset for the mode the preview shows; Light in the preview opens the light list
        at('#themes', "document.querySelectorAll('#ix-dlg.open #ix-pgrid .ix-preset').length > 0")
        n = pg.evaluate("document.querySelectorAll('#ix-dlg.open #ix-pgrid .ix-preset').length"); t1 = pg.inner_text('#ix-dlg.open h2')
        pg.keyboard.press('Escape'); wait_js(pg, "!document.querySelector('#ix-dlg.open')", 5000)
        pg.click('#ix-pc .ix-apv [data-seg=pvmode] [data-v=light]'); wait_js(pg, "document.documentElement.dataset.theme === 'light' && !!document.getElementById('ix-pbrowse')", 5000)
        pg.click('#ix-pbrowse'); wait_js(pg, "document.querySelectorAll('#ix-dlg.open #ix-pgrid .ix-preset').length > 0", 5000)
        n += pg.evaluate("document.querySelectorAll('#ix-dlg.open #ix-pgrid .ix-preset').length"); t2 = pg.inner_text('#ix-dlg.open h2')
        pg.keyboard.press('Escape'); wait_js(pg, "!document.querySelector('#ix-dlg.open')", 5000)
        pg.click('#ix-pc .ix-apv [data-seg=pvmode] [data-v=dark]'); wait_js(pg, "document.documentElement.dataset.theme === 'dark'", 5000)
        check('S15 Browse All has all 155 presets (dark and light together; 1.59 removed near-duplicates and added vivid ones; 1.64 added Soft Dark and Soft Warm; 1.75 added six Spotlight looks in dark and light; 1.87.0: in a window, for the mode the preview shows)',
              n == 155 and t1 == 'Presets for Dark Mode' and t2 == 'Presets for Light Mode', (n, t1, t2))
        # a font chosen in Controls survives a later save made after changing only the accent
        at('#controls', "!!document.querySelector('#ix-font')")
        pg.select_option('#ix-font', 'georgia'); pg.click('#ix-save'); until(lambda: s.get('state').get('font') == 'georgia', 5000)
        at('#colors', "!!document.querySelector('#ix-pc .ix-apk')")
        pg.click('#ix-pc .ix-sw [data-c="#0ea5e9"]'); pg.click('#ix-save'); until(lambda: s.get('state').get('accent') == '#0ea5e9', 5000)
        st = s.get('state')
        check('S16 a later save keeps the font chosen earlier', st.get('font') == 'georgia' and st.get('accent') == '#0ea5e9', (st.get('font'), st.get('accent')))
        s.post('settings', {'settings': {'font': 'default', 'accent': '#ffc21a'}})
        # the site search: where to look, and one tab; no field checkboxes or "Whole Words Only"
        pg.goto(s.base + '/web/links/'); wait_js(pg, "!!document.querySelector('#ix-q')", 15000)
        pg.click('#ix-sbox .ix-fbtn'); wait_js(pg, "!!document.querySelector('#ix-sres .ix-fs')", 10000)
        txt = pg.inner_text('#ix-sres')
        check('S17 the search panel keeps "search in" and has no field checkboxes or Whole Words Only', 'Everything' in txt and 'Whole Words' not in txt and not pg.evaluate("!!document.querySelector('#ix-sres input[type=checkbox]')"), txt[:200])
        check('S8 no page error', not errs, errs)
        b.close()
finally:
    stop_all()
sys.exit(check.done())
