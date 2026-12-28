  /* Settings > Notifications (1.89.13; Phone Notifications and Telegram were two pages): where they go (your devices, turned on where you hold
     them, and your own Telegram bot), what you get (each kind once, a switch for each place), what only the bot can do, and the schedule
     both need. Everything saves straight away. */
  function hourLabel(h) { return K.loc ? new Intl.DateTimeFormat(K.loc, { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' }).format(new Date(Date.UTC(2026, 0, 1, h))) : (h % 12 || 12) + ':00 ' + (h < 12 ? 'AM' : 'PM'); }
  function hourSel(id, hour, label) {
    return '<select id="' + id + '" class="ix-sel" aria-label="' + label + '">' + Array.apply(null, Array(24)).map(function (x, h) { return '<option value="' + h + '"' + (hour === h ? ' selected' : '') + '>' + esc(tr('At {time}', { time: hourLabel(h) })) + '</option>'; }).join('') + '</select>';
  }
  function schedRunning(n) { return !!(n.cronLast && n.now - n.cronLast < 1800); }
  function schedWarn(n) {
    return (n.cronLast ? tr('<b>The schedule has stopped.</b> It last ran {when}, so nothing goes out on time.', { when: esc(ago(n.cronLast)) }) : tr('<b>No schedule yet.</b> Messages only go out while one of your pages is open.')) +
      ' <button type="button" class="ix-linkbtn" data-go="sch">' + tr('Show the Command') + '</button>';
  }
  function schedBox(n) {
    return '<p>' + tr('In your hosting panel (cPanel › Cron Jobs), add this to run <b>every 5 minutes</b>:') + '</p>' +
      linkField({ id: 'nt-cmd', value: n.cronCmd, prefix: tr('Cron'), readonly: true, label: tr('Cron job command'), cls: 'ix-uf-gap' }) +   // (1.69.1) the link field
      '<p>' + tr('If your host only accepts a web address, use this one instead and keep it private:') + '</p>' +
      // the key in the address shows as dots; Copy gives the whole line
      linkField({ id: 'nt-url', value: n.cronUrl, show: String(n.cronUrl).replace(/([?&]key=)[^&]+/, '$1•••••'), prefix: 'curl', readonly: true,
        copyText: 'curl -s "' + n.cronUrl + '"', label: tr('Cron job web address'), cls: 'ix-uf-gap' });
  }
  function pushReg() {   // the worker that shows them (web/hub/share-sw.js), once it is running
    return navigator.serviceWorker.register(K.ROOT + 'web/hub/share-sw.js', { scope: K.ROOT + 'web/hub/' }).then(function (r) {
      var w = r.active || r.waiting || r.installing; if (!w || w.state === 'activated') return r;
      return new Promise(function (res) { w.addEventListener('statechange', function () { if (w.state === 'activated') res(r); }); });
    });
  }
  /* asks the browser's push service for an address made for this site's key, and gives it to the site. again: it was on before (after a new login) */
  function pushOn(key, again) {
    var raw = Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), function (c) { return c.charCodeAt(0); });
    return pushReg().then(function (r) {
      return r.pushManager.getSubscription().then(function (s) {
        var k = s && s.options && s.options.applicationServerKey, same = k && String(new Uint8Array(k)) === String(raw);
        return !s || same ? s : s.unsubscribe().then(function () { return null; });
      }).then(function (s) { return s || r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: raw }); });
    }).then(function (s) { return api('push_on', { sub: s.toJSON(), again: !!again }); }).then(function (j) { if (j.ok) K.push().id(j.id); return j; });
  }
  function pushOff() {
    var push = K.push(), id = push.id(); push.id(null);
    return pushReg().then(function (r) { return r.pushManager.getSubscription(); }).then(function (s) { return s && s.unsubscribe(); }).catch(function () {}).then(function () { return api('push_off', { id: id }); });
  }
  function pNotify(p) {
    p.innerHTML = spinRow();
    var push = K.push(), n, u, chats = null, jump = TABSEL.notifications || ''; delete TABSEL.notifications;
    var opened = { setup: jump === 'setup' || undefined, sch: jump === 'schedule', ask: jump === 'ask' };
    var apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);   // an iPad says it is a Mac
    var BK_TXT = { 1: tr('Every day'), 3: tr('Every 3 days'), 7: tr('Every week'), 14: tr('Every 2 weeks'), 30: tr('Every month') };
    var CMDS = [[tr('See What Is Coming'), [['/today', tr('Overdue and today, with Done buttons')], ['/week', tr('The next 7 days')], ['/next', tr('The next 10 tasks')], ['/status', tr('A quick check of the site')]]],
      [tr('Get Things Done'), [['/add Netflix 649 monthly 5 Nov', tr('A new task. Price, repeat, date and time are optional')], ['/done Netflix', tr('Mark a task done')], ['/snooze Netflix 2h', tr('Pause its reminders')], ['/backup', tr('Send a backup file now')]]]];
    var btn = function (id, t, x) { return '<button type="button" class="ix-btn' + (x === 'pri' ? ' pri' : '') + '" id="' + id + '">' + t + '</button>'; };
    var xbtn = function (o, t, c, x) { return '<button type="button" class="ix-btn' + (x || '') + '" id="nt-x-' + o + '" data-xo="' + o + '" data-xc="' + c + '">' + t + '</button>'; };
    var pill = function (t, k) { return ' <span class="ix-pill ' + (k || '') + '">' + t + '</span>'; };
    var isMine = function (d) { return d.id === push.id(); };
    /* what this device can do now: [title, text, button, what is under it] */
    function here() {
      var others = u.devices.filter(function (d) { return !isMine(d); }).length;
      if (u.devices.some(isMine)) return [tr('Your Devices'), others ? tr('This device and {n} other get them, also when the site is closed.|This device and {n} others get them, also when the site is closed.', { n: others }) : tr('This device gets them, also when the site is closed.'), btn('pu-test', tr('Send a Test'))];
      if (u.note) return [tr('Not in the Demo'), esc(trm(u.note)), ''];   // website/demo/sw.js adds the note
      if (!u.can) return [tr('Your Server Can’t Send Them Yet'), tr('PHP needs the curl and openssl extensions. Ask your host to turn them on.'), btn('pu-health', tr('Open Health'))];
      if (!window.isSecureContext) return [tr('Your Site Needs HTTPS First'), tr('Browsers only allow notifications on a secure address.'), btn('pu-health', tr('Open Health'))];
      if (!push.can() && apple) return [tr('Add the Site to Your Home Screen First'), tr('An iPhone or iPad only shows notifications from sites on its home screen.'), '',
        '<ol class="ix-pusteps"><li>' + tr('In Safari, press <b>Share</b>, then <b>Add to Home Screen</b>.') + '</li><li>' + tr('Open the site from its new icon and log in.') + '</li><li>' + tr('Come back to this page there and press <b>Turn On</b>.') + '</li></ol><p class="ix-note">' + tr('This needs iOS 16.4 or newer.') + '</p>'];
      if (!push.can()) return [tr('This Browser Can’t Show Notifications'), tr('Try Chrome, Edge, Firefox or Safari.'), ''];
      if (Notification.permission === 'denied') return [tr('Notifications Are Blocked Here'), tr('Allow them for this site in your browser’s or phone’s settings, then reload this page.'), ''];
      return [tr('Get Notifications on This Device'), tr('Straight from your site. No other app needed.'), btn('pu-on', tr('Turn On'), 'pri')];
    }
    function deviceList() {
      return '<div class="ix-ntd">' + u.devices.map(function (d) {
        var me = isMine(d);
        return '<div><span><b>' + esc(d.name) + '</b><small>' + (me ? tr('This device.') + ' ' : '') + esc(tr('Added {when}.', { when: ago(d.added) })) + ' ' + (d.last ? esc(tr('Last notification {when}.', { when: ago(d.last) })) : tr('Nothing sent yet.')) + '</small></span>' +
          (me ? btn('pu-off', tr('Turn Off')) : '<button type="button" class="ix-btn" data-rm="' + esc(d.id) + '" aria-label="' + esc(tr('Remove {name}', { name: d.name })) + '">' + tr('Remove') + '</button>') + '</div>';
      }).join('') + '</div>';
    }
    function setup() {
      var d1 = !!n.hasToken, d2 = !!n.chat;
      // (1.78.1) each step has its number, what to do and its state on the left, the fields and buttons on the right
      var step = function (num, done, open, title, desc, body) {
        return '<div class="ix-srow' + (done ? ' done' : '') + '"><div class="ix-srow-h"><span class="ix-srow-n">' + (done ? '✓' : num) + '</span><div><div class="ix-srow-t">' + title + pill(done ? tr('Done') : open ? tr('Next') : tr('Waiting'), done ? 'good' : open ? 'warn' : '') + '</div><div class="ix-srow-d">' + desc + '</div></div></div><div class="ix-srow-b">' + body + '</div></div>';
      };
      return step(1, d1, !d1, tr('Create Your Bot'), d1 ? esc(n.tokenHint ? tr('Token saved ({hint}). Paste a new one to replace it.', { hint: n.tokenHint }) : tr('Token saved. Paste a new one to replace it.')) :
          tr('In Telegram, open {bot}, send {command} and answer its questions. It gives you a <b>token</b>, a long line of letters and numbers. Paste it here.', { bot: '<b>@BotFather</b>', command: '<code>/newbot</code>' }),
          '<div class="ix-fact ix-fbot"><div class="ix-fd ix-fdw"><label for="nt-tok">' + tr('Bot Token') + '</label><input type="password" id="nt-tok" autocomplete="off" spellcheck="false" placeholder="' + esc(n.tokenHint || '123456789:AAE…') + '"></div>' +
            '<button type="button" class="ix-btn' + (d1 ? '' : ' pri') + '" id="nt-st">' + (d1 ? tr('Replace Token') : tr('Save Token')) + '</button>' + (d1 ? '<button type="button" data-hold class="ix-btn" id="nt-rm">' + tr('Remove') + '</button>' : '') + '</div>' +
            '<p class="ix-note">' + tr('It stays on your server and is only used to talk to Telegram.') + '</p>') +
        step(2, d2, d1, tr('Connect Your Chat'), d2 ? tr('Connected to {name}. To use another chat, send {command} from it and look again.', { name: '<b>' + esc(n.chatName || n.chat) + '</b>', command: '<code>/start</code>' }) :
          tr('Open your new bot in Telegram, send it {command}, then press <b>Find My Chat</b>.', { command: '<code>/start</code>' }),
          '<div class="ix-row"><button type="button" class="ix-btn' + (d1 && !d2 ? ' pri' : '') + '" id="nt-find"' + (d1 ? '' : ' disabled') + '>' + tr('Find My Chat') + '</button></div>' +
            (chats && chats.length > 1 ? '<div class="ix-row" style="margin-top:10px">' + chats.map(function (c) { return '<button type="button" class="ix-btn" data-chat="' + esc(c.id) + '" data-name="' + esc(c.name) + '">' + esc(tr('Use {name}', { name: c.name || c.id })) + '</button>'; }).join('') + '</div>' : ''));
    }
    /* only what is wrong gets a line of its own */
    function wrongs(used, running, tg) {
      var rows = [], hi = n.hookInfo || {}, line = function (t) { rows.push(checkRow('warn', '!', '', t)); };
      if (used && !running) line(schedWarn(n));
      if (u.devices.length && u.lastError) line('<b>' + tr('Last problem on your devices:') + '</b> ' + esc(trm(u.lastError)));
      if (tg && n.lastError) line('<b>' + tr('Last problem in Telegram:') + '</b> ' + esc(trm(n.lastError)));
      if (tg && n.bkEvery && n.bkError) line('<b>' + tr('The last backup to Telegram failed:') + '</b> ' + esc(trm(n.bkError)));
      if (tg && n.hook && hi.error) line('<b>' + tr('Instant replies have a problem:') + '</b> ' + esc(hi.error) + (hi.errorAt ? ' (' + esc(ago(hi.errorAt)) + ')' : ''));
      return rows.length ? '<div class="ix-checks">' + rows.join('') + '</div>' : '';
    }
    function draw(err) {
      var h = here(), dev = u.devices.length > 0, off = (S.off || []).indexOf('telegram') >= 0, tg = !off && !!(n.hasToken && n.chat), running = schedRunning(n);
      if (opened.setup === undefined && n.hasToken && !n.chat) opened.setup = true;   // half way: the next step is in view
      var had = document.activeElement, keep = had && p.contains(had) ? (had.dataset.k ? '[data-k="' + had.dataset.k + '"]' : had.dataset.u ? '[data-u="' + had.dataset.u + '"]' : had.id ? '#' + had.id : '') : '';   // the page is drawn again after each save: the keyboard stays where it was
      var head = function (id, t) { return '<div class="ix-sect" id="ix-nt-' + id + '">' + t + '</div>'; };
      var sw = function (at, k, label, on, can) { return '<input type="checkbox" class="ix-sw" data-' + at + '="' + k + '" aria-label="' + label + '"' + (on && can ? ' checked' : '') + (can ? '' : ' disabled') + '>'; };
      var kind = function (k, ic, c, title, desc) {
        return '<div class="ix-ntr"><div class="ix-ntt"><i style="--c:' + c + '" aria-hidden="true">' + svg(ic) + '</i><b>' + title + '</b><small>' + desc + '</small></div><span>' + sw('u', k, tr('{name} on Your Devices', { name: title }), u[k], dev) + '</span>' +
          (off ? '' : '<span class="tg">' + sw('k', k, tr('{name} in Telegram', { name: title }), n[k], tg) + '</span>') + '</div>';
      };
      var col = function (c, ic, t) { return '<span aria-hidden="true"><i style="--c:' + c + '">' + svg(ic) + '</i>' + t + '</span>'; };
      p.innerHTML = '<div class="ix-ntf">' + head('where', tr('Where They Go')) + '<div class="ix-autob ix-secb">' +
          rowCard({ cls: 'ix-ntme', ic: ICON.device, k: '#8b5cf6', title: h[0] + (dev ? pill(u.devices.length, 'good') : ''), desc: h[1], act: h[2] + (dev && !h[3] ? xbtn('dev', tr('Devices'), tr('Close')) : ''), body: (h[3] || '') + (dev ? deviceList() : ''), hide: !h[3] }) +
          (off ? rowCard({ cls: 'ix-nttg', ic: ICON.send, k: SEC_TILE.telegram[0], title: 'Telegram' + pill(tr('Off')), desc: tr('Turned off in Features, so the bot sends and answers nothing.'), act: btn('nt-feat', tr('Open Features')) }) :
            rowCard({ cls: 'ix-nttg', ic: ICON.send, k: SEC_TILE.telegram[0], title: tg ? 'Telegram' + (n.on ? pill(tr('On'), 'good') : pill(tr('Paused'), 'warn')) : n.hasToken ? tr('One More Step: Connect Your Chat') : 'Telegram',
              desc: tg ? (n.on ? esc(tr('Sends to {name}.', { name: n.chatName || n.chat })) + ' ' + (n.lastSent ? esc(tr('Last message {when}.', { when: ago(n.lastSent) })) : tr('Nothing sent yet.')) : tr('Paused: the bot still answers you, but sends nothing by itself.')) : tr('Your own bot. It can answer you and send backups too. It takes about two minutes.'),
              act: (tg ? btn('nt-test', tr('Send a Test')) + xbtn('setup', tr('Setup'), tr('Close')) + sw('k', 'on', tr('Telegram Messages'), n.on, true) : xbtn('setup', tr('Set Up'), tr('Close'), dev ? '' : ' pri')), body: setup(), hide: true })) + '</div>' +
        (err ? '<p class="ix-err" role="alert">' + esc(trm(err)) + '</p>' : '') + wrongs(dev || (tg && n.on), running, tg) +
        '<div class="ix-autob ix-ntm' + (off ? ' one' : '') + (tg && !n.on ? ' paused' : '') + '" id="ix-nt-what"><div class="ix-ntr ix-nth"><h3>' + tr('What You Get') + '</h3>' + col('#8b5cf6', ICON.device, tr('Devices')) + (off ? '' : col(SEC_TILE.telegram[0], ICON.send, 'Telegram')) + '</div>' +
          '<div class="ix-ntg"><h4>' + tr('Every Day') + '</h4>' + hourSel('nt-hour', u.hour, tr('When the daily notifications go out')) + '<small>' + esc(tr('{zone} time', { zone: String(n.tz).replace(/_/g, ' ') })) + '</small></div>' +
          kind('tasks', ICON.check, '#f43f5e', tr('Daily Digest'), tr('What is overdue, due today and coming up.')) +
          kind('backup', ICON.archive, '#f97316', tr('Backup Reminder'), tr('When a backup is due, or Cloud Backup fails.')) +
          kind('secsum', ICON.shield, '#22c55e', tr('Security Summary'), tr('Only after a day with wrong passwords.')) +
          '<div class="ix-ntg"><h4>' + tr('Straight Away') + '</h4></div>' +
          kind('timed', ICON.clock, '#8b5cf6', tr('Due Now'), tr('When the time of a task comes.')) +
          kind('login', ICON.key || ICON.lock, '#eab308', tr('Login Alerts'), tr('Logins, password changes and restores.')) + '</div>' +
        (tg ? head('ask', tr('Only in Telegram')) + '<div class="ix-autob ix-secb">' +
          rowCard({ ic: ICON.bolt, k: '#14b8a6', title: tr('Instant Replies'), desc: n.hook ? tr('Your bot answers within a second, and Approve logs you in at once.') : tr('Off. Your bot still answers, but within a few minutes.') + (S.https ? '' : ' ' + tr('Turning this on needs your site on https.')),
            act: '<input type="checkbox" class="ix-sw" id="nt-hook" aria-label="' + tr('Instant Replies') + '"' + (n.hook ? ' checked' : '') + '>' }) +
          rowCard({ ic: ICON.check, k: '#f43f5e', title: tr('Digest Now'), desc: tr('Today’s tasks in your chat, without waiting for the hour.'), act: btn('nt-today', tr('Send It Now')) }) +
          rowCard({ ic: ICON.down, k: '#6366f1', title: tr('Backup File'), desc: n.bkEvery ? tr(n.encReady ? '{often}: the whole site as one file, locked.' : '{often}: the whole site as one file. Not locked: set a passphrase in Security.', { often: BK_TXT[n.bkEvery] || tr('On') }) + (n.bkLast ? ' ' + esc(tr('Last one {when}.', { when: ago(n.bkLast) })) : '') : tr('Off. It can send the whole site as one file.'), act: btn('nt-bk', tr('Change')) }) +
          rowCard({ cls: 'ix-ntask', ic: ICON.log, k: '#64748b', title: tr('What You Can Ask'), desc: tr('{list} and {n} more command.|{list} and {n} more commands.', { list: '/today, /week, /add', n: CMDS[0][1].length + CMDS[1][1].length - 3 }), act: xbtn('ask', tr('Show'), tr('Hide')), hide: true,
            body: '<div class="ix-cmds">' + CMDS.map(function (g) {
              return '<div><h4>' + g[0] + '</h4>' + g[1].map(function (c) {
                return '<button type="button" class="ix-cmdc" data-cmd="' + esc(c[0]) + '" aria-label="' + esc(tr('Copy {name}', { name: c[0] })) + ': ' + esc(c[1]) + '"><span><code>' + esc(c[0]) + '</code><small>' + esc(c[1]) + '</small></span>' + svg(ICON.copy) + '</button>'; }).join('') + '</div>'; }).join('') + '</div>' +
              '<div class="ix-cmdn"><p>' + tr('Type {key} in your chat and Telegram lists these for you. Press one here to copy it. Only your own chat is answered.', { key: '<code>/</code>' }) + '</p>' +
              (n.hook ? '<details class="ix-how"><summary>' + tr('Behind Cloudflare?') + '</summary><p>' + tr('If replies stop, add a WAF rule that skips {path}.', { path: '<code>/web/hub/core/telegram.php</code>' }) + '</p></details>' : '') + '</div>' }) + '</div>' : '') +
        head('how', tr('How It Works')) + '<div class="ix-autob ix-secb">' +
          rowCard({ ic: ICON.clock, k: '#3b82f6', title: tr('Schedule') + (running ? pill(tr('Running'), 'good') : n.cronLast ? pill(tr('Stopped'), 'warn') : pill(tr('Not Set Up'), 'warn')),
            desc: (n.cronLast ? esc(tr('Last ran {when}.', { when: ago(n.cronLast) })) + ' ' : '') + tr('A small job on your host sends everything on time.'), act: xbtn('sch', tr('Show the Command'), tr('Hide the Command')),
            body: schedBox(n) + (tg ? '<div class="ix-row">' + btn('nt-now', tr('Check Now')) + '<span class="ix-note">' + tr('Sends what is due in Telegram right now.') + '</span></div>' : ''), hide: true }) +
          rowCard({ ic: ICON.lock, k: '#22c55e', title: tr('Private'), desc: tr('On your devices, each one is encrypted: Apple, Google, Mozilla and Microsoft pass it on but can’t read it. Logging out stops them on that device. Telegram can read what your bot sends.') }) + '</div></div>';
      bindRows(p, opened);
      if (keep) { var kf = p.querySelector(keep); if (kf) kf.focus({ preventScroll: true }); }
      if (jump) { var jt = p.querySelector({ schedule: '#nt-x-sch', ask: '#ix-nt-ask', what: '#ix-nt-what' }[jump] || '#none'); if (jt) jt.scrollIntoView({ block: jump === 'schedule' ? 'center' : 'start' }); jump = ''; }
      bind();
    }
    /* the answer is the new state of one of the two; an error is said, and the page shows what is saved */
    function call(action, body, b, wait) {
      if (b) b.disabled = true;
      return api(action, body || {}, null, wait).then(function (j) {
        if (b) b.disabled = false;
        var was = u.devices.length + ' ' + n.on + n.chat;
        if (j && j.devices) u = j; else if (j && j.cronCmd) { n = j; u.hour = j.hour; }
        if (was !== u.devices.length + ' ' + n.on + n.chat) ovFresh();
        if (!j || !j.ok) { var e = (j && j.error) || 'Something went wrong.'; draw(e); toast(e, true); return null; }
        return j;
      }, function () {   // no answer in time (a slow host, or the connection dropped): the action may still have worked
        if (b) b.disabled = false;
        draw(); toast('The site did not answer. Check your connection, and look whether it arrived before you try again.', true); return null;
      });
    }
    function bind() {
      var on = function (sel, fn) { var b = p.querySelector(sel); if (b) b.onclick = function () { fn(b); }; };
      var say = function (j, t) { if (j) { draw(); toast(t); } return j; };
      on('#pu-health', function () { go('health/' + (u.can ? 'https' : 'server')); });
      on('#nt-feat', function () { go('features'); });
      on('#nt-bk', function () { go('backup'); });
      p.querySelectorAll('[data-go=sch]').forEach(function (x) { x.onclick = function () { var o = p.querySelector('#nt-x-sch'); if (o.getAttribute('aria-expanded') !== 'true') o.click(); o.scrollIntoView({ block: 'center', behavior: 'smooth' }); o.focus({ preventScroll: true }); }; });
      // your devices
      on('#pu-on', function (b) {
        b.disabled = true;
        Promise.resolve(Notification.requestPermission()).then(function (r) {
          if (r !== 'granted') { draw(); if (r !== 'denied') toast('Nothing changed. Press Turn On again and choose Allow.'); return; }
          return pushOn(u.key).then(function (j) { if (!j.ok) { draw(); toast(j.error || 'Something went wrong.', true); return; } u = j; draw(); ovFresh(); toast('This device gets notifications now.'); });
        }).catch(function () { draw(); toast('This browser could not set up notifications. In Brave, first turn on “Use Google services for push messaging” in its settings.', true); });
      });
      on('#pu-off', function (b) { b.disabled = true; pushOff().then(function (j) { if (j.ok) { u = j; ovFresh(); toast('Notifications are off on this device.'); } draw(); }, function () { draw(); toast('The site did not answer. Try again.', true); }); });
      on('#pu-test', function (b) { call('push_test', { id: push.id() }, b).then(function (j) { say(j, 'Test sent. It shows in a few seconds.'); }); });
      p.querySelectorAll('[data-rm]').forEach(function (b) { b.onclick = function () { call('push_off', { id: b.dataset.rm }, b).then(function (j) { say(j, 'Device removed.'); }); }; });
      // what you get
      p.querySelectorAll('[data-u]').forEach(function (c) { c.onchange = function () { var o = {}; o[c.dataset.u] = c.checked; call('push_save', o).then(function (j) { say(j, 'Saved.'); }); }; });
      p.querySelectorAll('[data-k]').forEach(function (c) { c.onchange = function () { var o = {}; o[c.dataset.k] = c.checked; call('notify_save', o).then(function (j) { say(j, c.dataset.k !== 'on' ? 'Saved.' : n.on ? 'Telegram messages are on.' : 'Telegram messages are paused.'); }); }; });
      p.querySelector('#nt-hour').onchange = function (e) { call('notify_save', { hour: +e.target.value }).then(function (j) { say(j, 'Daily notifications at ' + hourLabel(u.hour) + '.'); }); };
      // Telegram
      var tok = p.querySelector('#nt-tok');
      on('#nt-st', function (b) { if (!tok.value.trim()) { tok.focus(); return; } call('notify_save', { token: tok.value.trim() }, b).then(function (j) { chats = null; opened.setup = true; say(j, 'Token saved. Now send /start to your bot and press Find My Chat.'); }); });
      on('#nt-rm', function (b) { call('notify_save', { clearToken: true }, b).then(function (j) { say(j, 'Bot removed. Telegram gets nothing now.'); }); });
      on('#nt-find', function (b) {
        call('notify_find', {}, b).then(function (j) {
          if (!j) return;
          chats = j.chats || []; var none = ('No messages found. Open your bot in Telegram, send /start, then try again.');
          draw(chats.length ? '' : none); toast(!chats.length ? none : chats.length === 1 ? 'Found your chat. Send a Test shows that it works.' : 'Several chats wrote to the bot. Pick yours.', !chats.length);
        });
      });
      p.querySelectorAll('[data-chat]').forEach(function (b) { b.onclick = function () {
        call('notify_save', { chat: b.dataset.chat }, b).then(function (j) { if (j) call('notify_test', { chatName: b.dataset.name }).then(function (k) { chats = null; say(k, 'Chat saved and a test message sent.'); }); });
      }; });
      on('#nt-test', function (b) { call('notify_test', {}, b).then(function (j) { say(j, 'Test message sent. Check Telegram.'); }); });
      on('#nt-now', function (b) { call('notify_run', {}, b).then(function (j) { say(j, (j && j.note) || 'Done.'); }); });
      on('#nt-today', function (b) { b.textContent = tr('Sending…'); call('notify_today', {}, b, { timeout: 30000 }).then(function (j) { b.textContent = tr('Send It Now'); if (j) toast('Sent. Check Telegram.'); }); });
      var hk = p.querySelector('#nt-hook');
      if (hk) hk.onchange = function () { call('tg_hook', { on: hk.checked }, hk).then(function (j) { say(j, n.hook ? 'Instant replies are on. Send /help to your bot to try it.' : 'Instant replies are off; the site checks every few minutes.'); }); };
      // press a command to copy it
      p.querySelectorAll('[data-cmd]').forEach(function (b) { b.onclick = function () {
        var t = b.dataset.cmd, sv = b.querySelector('path'), ok = function () { b.classList.add('ok'); sv.setAttribute('d', ICON.check); toast('Copied ' + t); clearTimeout(b.__t); b.__t = setTimeout(function () { b.classList.remove('ok'); sv.setAttribute('d', ICON.copy); }, 1600); };
        copyText(t, function (done) { if (done) ok(); else toast('Could not copy. Select the command and press Ctrl+C.', true); });
      }; });
    }
    Promise.all([api('notify'), api('push')]).then(function (r) {
      var bad = r.filter(function (x) { return !x || !x.ok; })[0];
      if (bad || !r[0] || !r[1]) { p.innerHTML = '<p class="ix-err">' + esc(trm((bad && bad.error) || 'Could not load.')) + '</p>'; return; }
      n = r[0]; u = r[1];
      if (push.id() && u.mine !== push.id() && u.key && push.can() && Notification.permission === 'granted') return pushOn(u.key, true).then(function (j) { if (j.ok) u = j; draw(); }, function () { draw(); });   // it was on here before the last login
      draw();
    }, function () { p.innerHTML = '<p class="ix-err">' + tr('Could not load. Check your connection.') + '</p>'; });
  }
