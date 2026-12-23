  /* Settings > Phone Notifications (1.89.10): the site's own notifications, without Telegram. This device first (each one is turned on
     where you hold it), then the other devices, then what is sent. Saved straight away. */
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
  function pPush(p) {
    p.innerHTML = spinRow();
    var push = K.push(), opened = {}, jump = TABSEL.push || ''; delete TABSEL.push;
    if (jump === 'schedule') opened.sch = true;
    var apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);   // an iPad says it is a Mac
    /* what this device can do now: [title, text, button, what opens under it, pill] */
    function here(n) {
      var btn = function (id, t, pri) { return '<button type="button" class="ix-btn' + (pri ? ' pri' : '') + '" id="' + id + '">' + t + '</button>'; };
      if (n.devices.some(function (d) { return d.id === push.id(); })) return ['This Device Gets Notifications', 'Reminders and alerts show here, also when the site is closed.', btn('pu-test', 'Send a Test') + btn('pu-off', 'Turn Off'), '', 'good">On'];
      if (n.note) return ['Not in the Demo', esc(n.note), ''];   // website/demo/sw.js adds the note
      if (!n.can) return ['Your Server Can’t Send Them Yet', 'PHP needs the curl and openssl extensions. Ask your host to turn them on.', btn('pu-health', 'Open Health')];
      if (!window.isSecureContext) return ['Your Site Needs HTTPS First', 'Browsers only allow notifications on a secure address.', btn('pu-health', 'Open Health')];
      if (!push.can() && apple) return ['Add the Site to Your Home Screen First', 'An iPhone or iPad only shows notifications from sites on its home screen.', '',
        '<ol class="ix-pusteps"><li>In Safari, press <b>Share</b>, then <b>Add to Home Screen</b>.</li><li>Open the site from its new icon and log in.</li><li>Come back to this page there and press <b>Turn On</b>.</li></ol><p class="ix-note">This needs iOS 16.4 or newer.</p>'];
      if (!push.can()) return ['This Browser Can’t Show Notifications', 'Try Chrome, Edge, Firefox or Safari.', ''];
      if (Notification.permission === 'denied') return ['Notifications Are Blocked Here', 'Allow them for this site in your browser’s or phone’s settings, then reload this page.', ''];
      return ['Get Notifications on This Device', 'Due tasks and alerts, straight from your site. No other app needed.', btn('pu-on', 'Turn On', true)];
    }
    function draw(n) {
      var h = here(n), ready = n.devices.length > 0, running = schedRunning(n), others = n.devices.filter(function (d) { return d.id !== push.id(); });
      var had = document.activeElement, keep = had && p.contains(had) ? (had.dataset.k ? '[data-k="' + had.dataset.k + '"]' : had.id ? '#' + had.id : '') : '';   // drawn again after each save: the keyboard stays where it was
      var row = function (k, ic, c, title, desc) {
        return rowCard({ ic: ic, k: c, title: title, desc: desc, act: '<input type="checkbox" class="ix-sw" data-k="' + k + '" aria-label="' + title + '"' + (n[k] && ready ? ' checked' : '') + (ready ? '' : ' disabled') + '>' });
      };
      var head = function (t, x) { return '<div class="ix-sect">' + t + (x || '') + '</div>'; };
      var warns = ready && (!running || n.lastError) ? '<div class="ix-checks">' + (running ? '' : checkRow('warn', '!', '', schedWarn(n))) + (n.lastError ? checkRow('warn', '!', '', '<b>Last problem:</b> ' + esc(n.lastError)) : '') + '</div>' : '';
      p.innerHTML = '<div class="ix-autob ix-secb">' + rowCard({ cls: 'ix-tgcon', ic: ICON.bell, k: SEC_TILE.push[0], title: h[0] + (h[4] ? ' <span class="ix-pill ' + h[4] + '</span>' : ''), desc: h[1], act: h[2], body: h[3] || '' }) + '</div>' + warns +
        (others.length ? head(others.length === n.devices.length ? 'Your Devices' : 'Other Devices') + '<div class="ix-autob ix-secb">' + others.map(function (d) {
          return rowCard({ ic: /Android|iPhone|iPad/.test(d.name) ? ICON.device : ICON.desktop, k: '#64748b', title: esc(d.name), desc: 'Added ' + esc(ago(d.added)) + '. ' + (d.last ? 'Last notification ' + esc(ago(d.last)) + '.' : 'Nothing sent yet.'),
            act: '<button type="button" data-hold class="ix-btn" data-rm="' + esc(d.id) + '" aria-label="Remove ' + esc(d.name) + '">Remove</button>' });
        }).join('') + '</div>' : '') +
        '<div class="ix-tgmsg' + (ready ? '' : ' off') + '">' + head('Every Day', hourSel('pu-hour', n.hour, 'When the daily notifications go out')) + '<div class="ix-autob ix-secb">' +
          row('tasks', ICON.check, '#f43f5e', 'Daily Digest', 'What is overdue, due today and coming up. The hour is in ' + esc(String(n.tz).replace(/_/g, ' ')) + ' time.') +
          row('backup', ICON.archive, '#f97316', 'Backup Reminder', 'Only on days when a backup is due.') +
          row('secsum', ICON.shield, '#22c55e', 'Security Summary', 'Only after a day with wrong passwords.') + '</div>' +
        head('Straight Away') + '<div class="ix-autob ix-secb">' +
          row('timed', ICON.clock, '#8b5cf6', 'Due Now', 'When the time of a task comes. On Android and computers with Done and Tomorrow buttons.') +
          row('login', ICON.key || ICON.lock, '#eab308', 'Login Alerts', 'Logins, paused logins, password and two-step changes, and restores.') + '</div></div>' +
        head('How It Works') + '<div class="ix-autob ix-secb">' +
          rowCard({ cls: 'ix-pusch', ic: ICON.clock, k: '#3b82f6', title: 'Schedule' + (running ? ' <span class="ix-pill good">Running</span>' : ''), desc: 'Your host runs a small job every 5 minutes, so they arrive on time. Telegram uses the same one.',
            act: '<button type="button" class="ix-btn" data-xo="sch" data-xc="Hide the Command" id="pu-sch">Show the Command</button>', body: schedBox(n), hide: true }) +
          rowCard({ ic: ICON.lock, k: '#22c55e', title: 'Private', desc: 'Each one is encrypted for one device before it leaves your server. It travels through that browser’s own service (Apple, Google, Mozilla or Microsoft), which can’t read it. Logging out stops them on that device.' }) + '</div>';
      bindRows(p, opened);
      if (keep) { var kf = p.querySelector(keep); if (kf) kf.focus({ preventScroll: true }); }
      if (jump) { jump = ''; p.querySelector('#pu-sch').scrollIntoView({ block: 'center' }); }
      p.querySelectorAll('[data-go=sch]').forEach(function (x) { x.onclick = function () { var o = p.querySelector('#pu-sch'); if (o.getAttribute('aria-expanded') !== 'true') o.click(); o.scrollIntoView({ block: 'center', behavior: 'smooth' }); o.focus({ preventScroll: true }); }; });
      var on = function (id, fn) { var b = p.querySelector(id); if (b) b.onclick = function () { fn(b); }; };
      var call = function (action, body, b) {   // the answer is the page's new state; an error is said and leaves the page as it was
        if (b) b.disabled = true;
        return api(action, body).then(function (j) { if (b) b.disabled = false; if (j.devices) { var was = n.devices.length; n = j; draw(j); if (was !== j.devices.length) ovFresh(); } if (!j.ok) toast(j.error || 'Something went wrong.', true); return j; },
          function () { if (b) b.disabled = false; toast('The site did not answer. Check your connection and try again.', true); return { ok: false }; });
      };
      on('#pu-health', function () { go('health/' + (n.can ? 'https' : 'server')); });
      on('#pu-on', function (b) {
        b.disabled = true;
        Promise.resolve(Notification.requestPermission()).then(function (r) {
          if (r !== 'granted') { draw(n); if (r !== 'denied') toast('Nothing changed. Press Turn On again and choose Allow.'); return; }
          return pushOn(n.key).then(function (j) { if (!j.ok) { draw(n); toast(j.error || 'Something went wrong.', true); return; } n = j; draw(j); ovFresh(); toast('This device gets notifications now.'); });
        }).catch(function () { draw(n); toast('This browser could not set up notifications. In Brave, first turn on “Use Google services for push messaging” in its settings.', true); });
      });
      on('#pu-off', function (b) { b.disabled = true; pushOff().then(function (j) { if (j.ok) { n = j; ovFresh(); toast('Notifications are off on this device.'); } draw(n); }, function () { draw(n); toast('The site did not answer. Try again.', true); }); });
      on('#pu-test', function (b) { call('push_test', { id: push.id() }, b).then(function (j) { if (j.ok) toast('Test sent. It shows in a few seconds.'); }); });
      p.querySelectorAll('[data-rm]').forEach(function (b) { b.onclick = function () { call('push_off', { id: b.dataset.rm }, b).then(function (j) { if (j.ok) toast('Device removed.'); }); }; });
      p.querySelectorAll('[data-k]').forEach(function (c) { c.onchange = function () { var o = {}; o[c.dataset.k] = c.checked; call('push_save', o).then(function (j) { if (j.ok) toast('Saved.'); }); }; });
      p.querySelector('#pu-hour').onchange = function (e) { call('push_save', { hour: +e.target.value }).then(function (j) { if (j.ok) toast('Daily notifications at ' + hourLabel(j.hour) + '.'); }); };
    }
    api('push').then(function (n) { if (!n || !n.ok) { p.innerHTML = '<p class="ix-err">' + esc((n && n.error) || 'Could not load.') + '</p>'; return; }
      if (push.id() && n.mine !== push.id() && n.key && push.can() && Notification.permission === 'granted') return pushOn(n.key, true).then(function (j) { draw(j.ok ? j : n); }, function () { draw(n); });   // it was on here before the last login
      draw(n);
    });
  }
