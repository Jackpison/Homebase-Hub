  /* The daily hour and the schedule's command: the same on Telegram and Phone Notifications */
  function hourLabel(h) { return (h % 12 || 12) + ':00 ' + (h < 12 ? 'AM' : 'PM'); }
  function hourSel(id, hour, label) {
    return '<select id="' + id + '" class="ix-sel" aria-label="' + label + '">' + Array.apply(null, Array(24)).map(function (x, h) { return '<option value="' + h + '"' + (hour === h ? ' selected' : '') + '>At ' + hourLabel(h) + '</option>'; }).join('') + '</select>';
  }
  function schedRunning(n) { return !!(n.cronLast && n.now - n.cronLast < 1800); }
  function schedWarn(n) {
    return (n.cronLast ? '<b>The schedule has stopped.</b> It last ran ' + esc(ago(n.cronLast)) + ', so nothing goes out on time.' : '<b>No schedule yet.</b> Messages only go out while one of your pages is open.') +
      ' <button type="button" class="ix-linkbtn" data-go="sch">Show the Command</button>';
  }
  function schedBox(n) {
    return '<p>In your hosting panel (cPanel › Cron Jobs), add this to run <b>every 5 minutes</b>:</p>' +
      linkField({ id: 'nt-cmd', value: n.cronCmd, prefix: 'Cron', readonly: true, label: 'Cron job command', cls: 'ix-uf-gap' }) +   // (1.69.1) the link field
      '<p>If your host only accepts a web address, use this one instead and keep it private:</p>' +
      // the key in the address shows as dots; Copy gives the whole line
      linkField({ id: 'nt-url', value: n.cronUrl, show: String(n.cronUrl).replace(/([?&]key=)[^&]+/, '$1•••••'), prefix: 'curl', readonly: true,
        copyText: 'curl -s "' + n.cronUrl + '"', label: 'Cron job web address', cls: 'ix-uf-gap' });
  }
  /* Settings > Telegram: task and backup reminders through your own Telegram bot. Saved straight away (not with Save settings). */
  function pRemind(p) {
    p.innerHTML = spinRow();
    var BK_TXT = { 1: 'Every day', 3: 'Every 3 days', 7: 'Every week', 14: 'Every 2 weeks', 30: 'Every month' };
    var CMDS = [['See What Is Coming', [['/today', 'Overdue and today, with Done buttons'], ['/week', 'The next 7 days'], ['/next', 'The next 10 tasks'], ['/status', 'A quick check of the site']]],
      ['Get Things Done', [['/add Netflix 649 monthly 5 Nov', 'A new task. Price, repeat, date and time are optional'], ['/done Netflix', 'Mark a task done'], ['/snooze Netflix 2h', 'Pause its reminders'], ['/backup', 'Send a backup file now']]]];
    var opened = {}, jump = { setup: 'setup', messages: 'day', schedule: 'setup', 'instant-replies': 'ask' }[TABSEL.telegram] || ''; delete TABSEL.telegram;   // an old tab address opens its part once
    if (jump === 'setup') opened.setup = true;
    /* (1.89.0) one page: is the bot working (and its setup), then what it sends, grouped by when it arrives. Only what is wrong gets a line of its own. */
    function wrongs(n, running) {
      var rows = [], hi = n.hookInfo || {}, line = function (t) { rows.push(checkRow('warn', '!', '', t)); };
      if (!running) line(schedWarn(n));
      if (n.lastError) line('<b>Last problem:</b> ' + esc(n.lastError));
      if (n.bkEvery && n.bkError) line('<b>The last backup to Telegram failed:</b> ' + esc(n.bkError));
      if (n.hook && hi.error) line('<b>Instant replies have a problem:</b> ' + esc(hi.error) + (hi.errorAt ? ' (' + esc(ago(hi.errorAt)) + ')' : ''));
      return rows.length ? '<div class="ix-checks">' + rows.join('') + '</div>' : '';
    }
    function setup(n, chats, ready, running) {
      var d1 = !!n.hasToken, d2 = !!n.chat;
      var pill = function (done, open, t) { return '<span class="ix-pill ' + (done ? 'good' : open ? 'warn' : '') + '">' + (done ? t || 'Done' : open ? 'Next' : 'Waiting') + '</span>'; };
      // (1.78.1) each step has its number, what to do and its state on the left, the fields and buttons on the right
      var step = function (num, done, title, state, desc, body) {
        return '<div class="ix-srow' + (done ? ' done' : '') + '"><div class="ix-srow-h"><span class="ix-srow-n">' + (done ? '✓' : num) + '</span><div><div class="ix-srow-t">' + title + state + '</div><div class="ix-srow-d">' + desc + '</div></div></div><div class="ix-srow-b">' + body + '</div></div>';
      };
      return step(1, d1, 'Create Your Bot', pill(d1, !d1), d1 ? 'Token saved (' + esc(n.tokenHint || 'hidden') + '). Paste a new one to replace it.' :
          'In Telegram, open <b>@BotFather</b>, send <code>/newbot</code> and answer its questions. It gives you a <b>token</b>, a long line of letters and numbers. Paste it here.',
          '<div class="ix-fact ix-fbot"><div class="ix-fd ix-fdw"><label for="nt-tok">Bot Token</label><input type="password" id="nt-tok" autocomplete="off" spellcheck="false" placeholder="' + esc(n.tokenHint || '123456789:AAE…') + '"></div>' +
            '<button type="button" class="ix-btn' + (d1 ? '' : ' pri') + '" id="nt-st">' + (d1 ? 'Replace Token' : 'Save Token') + '</button>' + (d1 ? '<button type="button" data-hold class="ix-btn" id="nt-rm">Remove</button>' : '') + '</div>' +
            '<p class="ix-note">It stays on your server and is only used to talk to Telegram.</p>') +
        step(2, d2, 'Connect Your Chat', pill(d2, d1), d2 ? 'Connected to <b>' + esc(n.chatName || n.chat) + '</b>. To use another chat, send <code>/start</code> from it and look again.' :
          'Open your new bot in Telegram, send it <code>/start</code>, then press <b>Find My Chat</b>.',
          '<div class="ix-row"><button type="button" class="ix-btn' + (d1 && !d2 ? ' pri' : '') + '" id="nt-find"' + (d1 ? '' : ' disabled') + '>Find My Chat</button></div>' +
            (chats && chats.length > 1 ? '<div class="ix-row" style="margin-top:10px">' + chats.map(function (c) { return '<button type="button" class="ix-btn" data-chat="' + esc(c.id) + '" data-name="' + esc(c.name) + '">Use ' + esc(c.name || c.id) + '</button>'; }).join('') + '</div>' : '')) +
        step(3, running, 'Keep It on Schedule', pill(running, ready, 'Running'), 'Messages go out on time only if your host runs a small job every 5 minutes (a cron job).' + (n.lastRun ? ' Last checked ' + esc(when(n.lastRun)) + '.' : ''),
          '<div class="ix-row"><button type="button" class="ix-btn" id="nt-schb" aria-expanded="false" aria-controls="nt-sch">Show the Command</button>' + (ready ? '<button type="button" class="ix-btn" id="nt-now">Check Now</button>' : '') + '</div>' +
            '<div id="nt-sch" hidden>' + schedBox(n) + '</div>');
    }
    function draw(n, chats, msg, err) {
      var ready = !!(n.hasToken && n.chat), running = schedRunning(n);
      if (msg) toast(msg, err);
      var had = document.activeElement, keep = had && p.contains(had) ? (had.dataset.k ? '[data-k="' + had.dataset.k + '"]' : had.id ? '#' + had.id : '') : '';   // the page is drawn again after each save: the keyboard stays where it was
      var sw = function (k, label, on) { return '<input type="checkbox" class="ix-sw" data-k="' + k + '" aria-label="' + label + '"' + (on && ready ? ' checked' : '') + (ready ? '' : ' disabled') + '>'; };
      var row = function (k, ic, c, title, desc, on, extra) { return rowCard({ ic: ic, k: c, title: title, desc: desc, act: (extra || '') + sw(k, title, on) }); };
      var head = function (id, t, x) { return '<div class="ix-sect" id="ix-tp-' + id + '">' + t + (x || '') + '</div>'; };
      var title = !ready ? (n.hasToken ? 'One More Step: Connect Your Chat' : 'Connect Your Telegram Bot') : !n.on ? 'Messages Are Paused' : running ? 'Your Bot Is Working' : 'Your Bot Is Connected';
      var state = !ready ? '' : '<span class="ix-pill ' + (!n.on ? '">Paused' : running ? 'good">Running' : 'warn">Not Sending') + '</span>';
      var tz = esc(String(n.tz).replace(/_/g, ' '));
      p.innerHTML = '<div class="ix-autob ix-secb" data-tg="bot">' +
          rowCard({ cls: 'ix-tgcon', ic: ICON.send, k: '#0ea5e9', title: title + ' ' + state,
            desc: ready ? 'Sends to ' + esc(n.chatName || n.chat) + '. ' + (n.lastSent ? 'Last message ' + esc(ago(n.lastSent)) + '.' : 'Nothing sent yet.') : 'Reminders, login alerts and backups, sent to your phone by your own bot. It takes about two minutes.',
            act: ready ? '<button type="button" class="ix-btn" id="nt-test">Send a Test</button><button type="button" class="ix-btn" data-xo="setup" data-xc="Close Setup">Setup</button>' : '',
            body: setup(n, chats, ready, running), hide: ready }) +
          (ready ? row('on', ICON.bell, '#64748b', 'Messages', 'Turns everything below on or off at once.', n.on) : '') + '</div>' +
        (msg && err ? '<p class="ix-err">' + esc(msg) + '</p>' : '') + (ready ? wrongs(n, running) : '') +
        '<div class="ix-tgmsg' + (ready && n.on ? '' : ' off') + '">' + head('day', 'Every Day', hourSel('nt-hour', n.hour, 'When the daily message goes out')) +
        '<div class="ix-autob ix-secb">' +
          row('tasks', ICON.check, '#f43f5e', 'Daily Digest', 'What is overdue, due today and coming up. The hour is in ' + tz + ' time.', n.tasks, '<button type="button" class="ix-btn" id="nt-today"' + (ready ? '' : ' disabled') + '>Send It Now</button>') +
          row('backup', ICON.archive, '#f97316', 'Backup Reminder', 'Only on days when a backup is due.', n.backup) +
          row('secsum', ICON.shield, '#22c55e', 'Security Summary', 'Only after a day with wrong passwords: how many, and from which addresses.', n.secsum) +
          rowCard({ ic: ICON.down, k: '#6366f1', title: 'Backup File', desc: n.bkEvery ? (BK_TXT[n.bkEvery] || 'On') + ', the whole site as one file' + (n.encReady ? ', locked.' : '. Not locked: set a passphrase in Security.') + (n.bkLast ? ' Last one ' + esc(ago(n.bkLast)) + '.' : '') : 'The whole site as one file. Off.',
            act: '<button type="button" class="ix-btn" data-go="bk">Change</button>' }) + '</div>' +
        head('now', 'Straight Away') + '<div class="ix-autob ix-secb">' +
          row('timed', ICON.clock, '#8b5cf6', 'Due Now', 'When the time of a task comes, with Done, Skip and Snooze under it.', n.timed) +
          row('login', ICON.key || ICON.lock, '#eab308', 'Login Alerts', 'Logins, paused logins, password and two-step changes, and restores.', n.login) + '</div></div>' +
        head('ask', 'You Can Also Ask') + '<div class="ix-autob ix-secb">' +
          rowCard({ ic: ICON.bolt, k: '#14b8a6', title: 'Instant Replies', desc: !n.hasToken ? 'Your bot answers what you write to it. Set it up first.' : n.hook ? 'On. Your bot answers within a second, and Approve in Telegram logs you in at once.' :
              'Off. Your bot still answers, but within a few minutes.' + (S.https ? '' : ' Turning this on needs your site on https.'),
            act: '<input type="checkbox" class="ix-sw" id="nt-hook" aria-label="Instant Replies"' + (n.hook ? ' checked' : '') + (n.hasToken ? '' : ' disabled') + '>' }) +
          '<div class="ix-cmds">' + CMDS.map(function (g) {
            return '<div><h4>' + g[0] + '</h4>' + g[1].map(function (c) {
              return '<button type="button" class="ix-cmdc" data-cmd="' + esc(c[0]) + '" aria-label="Copy ' + esc(c[0]) + ': ' + esc(c[1]) + '"><span><code>' + esc(c[0]) + '</code><small>' + esc(c[1]) + '</small></span>' + svg(ICON.copy) + '</button>'; }).join('') + '</div>'; }).join('') + '</div>' +
          '<div class="ix-cmdn"><p>Type <code>/</code> in your chat and Telegram lists these for you. Press one here to copy it. Only your own chat is answered.</p>' +
            (n.hook ? '<details class="ix-how"><summary>Behind Cloudflare?</summary><p>If replies stop, add a WAF rule that skips <code>/web/hub/core/telegram.php</code>.</p></details>' : '') + '</div></div>';
      bindRows(p, opened);
      if (keep) { var kf = p.querySelector(keep); if (kf) kf.focus({ preventScroll: true }); }
      if (jump) { var jt = jump === 'setup' ? null : p.querySelector('#ix-tp-' + jump); jump = ''; if (jt) jt.scrollIntoView({ block: 'start' }); }
      var showCmd = function (on) { var x = p.querySelector('#nt-sch'), b = p.querySelector('#nt-schb'); x.hidden = !on; b.setAttribute('aria-expanded', String(on)); b.textContent = on ? 'Hide the Command' : 'Show the Command'; };
      p.querySelector('#nt-schb').onclick = function () { showCmd(p.querySelector('#nt-sch').hidden); };
      p.querySelectorAll('[data-go]').forEach(function (x) { x.onclick = function () {
        if (x.dataset.go === 'bk') { go('backup'); return; }
        var o = p.querySelector('[data-xo=setup]'); if (o && o.getAttribute('aria-expanded') !== 'true') o.click();
        showCmd(true); p.querySelector('#nt-schb').scrollIntoView({ block: 'center', behavior: 'smooth' }); p.querySelector('#nt-schb').focus({ preventScroll: true });
      }; });
      // click a command to copy it
      p.querySelectorAll('[data-cmd]').forEach(function (b) { b.onclick = function () {
        var t = b.dataset.cmd;
        var sv = b.querySelector('path'), ok = function () { b.classList.add('ok'); sv.setAttribute('d', ICON.check); toast('Copied ' + t); clearTimeout(b.__t); b.__t = setTimeout(function () { b.classList.remove('ok'); sv.setAttribute('d', ICON.copy); }, 1600); };
        copyText(t, function (done) { if (done) ok(); else toast('Could not copy. Select the command and press Ctrl+C.', true); });
      }; });
      var call = function (action, body, btn, wait) {
        if (btn) btn.disabled = true;
        return api(action, body || {}, null, wait).then(function (j) {
          if (btn) btn.disabled = false;
          if (!j || !j.ok) { draw(j && j.cronCmd ? j : n, chats, (j && j.error) || 'Something went wrong.', true); return null; }
          return j;
        }, function () {   // no answer in time (a slow host, or the connection dropped): free the button, and say the action may still have worked
          if (btn) btn.disabled = false;
          draw(n, chats, 'The site did not answer in time. A backup can still arrive in Telegram: look there before you try again.', true); return null;
        });
      };
      var tok = p.querySelector('#nt-tok');
      p.querySelector('#nt-st').onclick = function () {
        if (!tok.value.trim()) { tok.focus(); return; }
        call('notify_save', { token: tok.value.trim() }, this).then(function (j) { if (j) draw(j, null, 'Token saved. Now send /start to your bot and press Find My Chat.'); });
      };
      var rm = p.querySelector('#nt-rm');
      if (rm) rm.onclick = function () {
        call('notify_save', { clearToken: true }, rm).then(function (j) { if (j) draw(j, null, 'Bot removed. Reminders are off.'); });
      };
      p.querySelector('#nt-find').onclick = function () {
        call('notify_find', {}, this).then(function (j) {
          if (!j) return;
          var c = j.chats || [];
          draw(j, c, !c.length ? 'No messages found. Open your bot in Telegram, send /start, then try again.' : c.length === 1 ? 'Found your chat. Send a Test shows that it works.' : 'Several chats wrote to the bot. Pick yours.', !c.length);
        });
      };
      p.querySelectorAll('[data-chat]').forEach(function (b) { b.onclick = function () {
        call('notify_save', { chat: b.dataset.chat }, b).then(function (j) { if (j) { j.chatName = j.chatName || b.dataset.name; call('notify_test', { chatName: b.dataset.name }).then(function (k) { draw(k || j, null, k ? 'Chat saved and a test message sent.' : ''); }); } });
      }; });
      var tb = p.querySelector('#nt-test'), nb = p.querySelector('#nt-now');
      if (tb) tb.onclick = function () { call('notify_test', {}, this).then(function (j) { if (j) draw(j, null, 'Test message sent. Check Telegram.'); }); };
      if (nb) nb.onclick = function () { call('notify_run', {}, this).then(function (j) { if (j) draw(j, null, j.note || 'Done.', !j.ok); }); };
      p.querySelectorAll('[data-k]').forEach(function (c) { c.onchange = function () {
        var o = {}; o[c.dataset.k] = c.checked;
        call('notify_save', o).then(function (j) { if (j) { n = j; draw(j, null); toast(c.dataset.k === 'on' ? (j.on ? 'Messages are on.' : 'Messages are paused.') : 'Saved.'); } });
      }; });
      p.querySelector('#nt-hook').onchange = function (e) {
        var c = e.target; c.disabled = true;
        api('tg_hook', { on: c.checked }).then(function (j) { c.disabled = false; if (!j.ok) { c.checked = !c.checked; toast(j.error || 'Telegram refused.'); return; } draw(j, null, j.hook ? 'Instant replies are on. Send /help to your bot to try it.' : 'Instant replies are off; the site checks every few minutes.'); });
      };
      p.querySelector('#nt-today').onclick = function () {
        var b = this; b.textContent = 'Sending…';
        call('notify_today', {}, b, { timeout: 30000 }).then(function (j) { b.textContent = 'Send It Now'; if (j) toast('Sent. Check Telegram.'); });
      };
      p.querySelector('#nt-hour').onchange = function (e) { call('notify_save', { hour: +e.target.value }).then(function (j) { if (j) { n = j; draw(j, null); toast('Daily messages at ' + hourLabel(j.hour) + '.'); } }); };
    }
    api('notify').then(function (n) { if (!n || !n.ok) { p.innerHTML = '<p class="ix-err">' + esc((n && n.error) || 'Could not load.') + '</p>'; return; } draw(n); });
  }
