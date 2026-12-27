  /* ---------- Logs (Settings > Logs): what the site told you, who logged in, and what went wrong ---------- */
  /* (1.78.0) what the site records, in plain words: [label, style, mark, security?]. The detail (e.x) is what was changed, never a value. */
  var LOGEV = { login: [tr('Logged In'), '', '✓', 1], failed: [tr('Wrong Password'), 'warn', '!', 1], locked: [tr('Logins Paused After Too Many Wrong Tries'), 'warn', '!', 1], password: [tr('Password Changed'), '', '✓', 1],
    logoutall: [tr('Other Devices Logged Out'), '', '✓', 1], twostep_on: [tr('Two-Step Login Turned On'), '', '✓', 1], twostep_off: [tr('Two-Step Login Turned Off'), 'warn', '!', 1],
    recovery: [tr('New Recovery Codes Made'), '', '✓', 1], restore: [tr('Backup Restored'), 'warn', '!', 1], passkey: [tr('Passkey'), '', '✓', 1], session_revoke: [tr('Device Logged Out'), '', '✓', 1], approval: [tr('Telegram Login Approval'), '', '✓', 1],
    encryption: [tr('Encryption'), '', '✓', 1], activity_cleared: [tr('Activity Cleared'), 'warn', '!', 1], settings: [tr('Settings Saved'), '', '✓'], logo: [tr('Logo'), '', '✓'], backup: [tr('Backup'), '', '✓'], version_restore: [tr('Earlier Version Restored'), 'warn', '!'],
    update: [tr('Site Updated'), '', '✓'], features: [tr('Features'), '', '✓'], cleanup: [tr('Cleanup'), '', '✓'], update_back: [tr('Went Back to the Saved Version'), 'warn', '!'], files_delete: [tr('Files Deleted'), 'warn', '!'], files: [tr('Files'), '', '✓'], reset: [tr('Site Erased'), 'warn', '!'], telegram: ['Telegram', '', '✓'], push: [tr('Notifications'), '', '✓'] };
  var LOGSEC = {}; Object.keys(LOGEV).forEach(function (k) { if (LOGEV[k][3]) LOGSEC[k] = 1; });
  var LOGKEY = { siteName: tr('site name'), nav: tr('navigation'), theme: tr('theme'), accent: tr('accent color'), accentPg: tr('page accents'), look: tr('look'), homeBar: tr('bar on Home'), glass: tr('glass'), glassFx: tr('glass settings'), ui: tr('buttons, effects and sliders'), barRound: tr('bar corners'), barHide: tr('hide bar'), font: tr('font'), fontCustom: tr('font'), colors: tr('colors'), pages: tr('tabs'), tz: tr('time zone'), sizes: tr('text sizes'), lang: tr('language') };
  /* one line of the activity list: what happened (with what it was about), then who, from where and when */
  function actRow(e) {
    var m = LOGEV[e.ev] || [e.ev, '', '•'], x = String(e.x || ''), label = m[0];
    if (e.ev === 'failed') label = x === 'code' ? tr('Wrong Two-Step Code') : x === 'passkey' ? tr('Passkey Not Accepted') : tr('Wrong Password');
    else if (e.ev === 'passkey') label = x === 'removed' ? tr('Passkey Removed') : tr('Passkey Added');
    else if (e.ev === 'settings') label += ': ' + x.split(', ').map(function (k) { return LOGKEY[k] || k; }).filter(function (k, i, a) { return a.indexOf(k) === i; }).join(', ');
    else if (x && e.ev !== 'login') label += ': ' + sumTr(x);   // what it was about: the parts restored, "3 files", "passphrase set"
    var k = m[1] === 'warn' ? ['#f59e0b', ICON.warn] : ACTKIND[e.ev] || ['#64748b', ICON.log];
    return '<div class="ix-chkrow ix-acr' + (m[1] ? ' ' + m[1] : '') + '"><i class="ix-acr-i ix-ic" style="--tc:' + k[0] + '" aria-hidden="true">' + svg(k[1]) + '</i><div><b>' + esc(label) + '</b><small>' +
      esc(e.who || '') + ' · ' + esc(e.ip || '') + (e.cc ? ' (' + esc(e.cc) + ')' : '') + '</small></div><time class="ix-acr-t" title="' + esc(new Date(e.t * 1000).toLocaleString(K.loc)) + '">' + esc(ago(e.t)) + '</time></div>';
  }
  /* (1.87.1) each kind of activity has its colour and icon: logins blue, keys and passkeys green, backups orange, updates teal, settings purple, files sky */
  var ACTKIND = {};
  [[['login', 'logoutall', 'session_revoke', 'approval'], '#3b82f6', ICON.user], [['password', 'twostep_on', 'twostep_off', 'recovery', 'passkey'], '#22c55e', ICON.key], [['encryption'], '#14b8a6', ICON.lock],
   [['backup', 'restore', 'version_restore'], '#f97316', ICON.box], [['update', 'update_back'], '#14b8a6', ICON.up], [['settings', 'logo', 'features', 'cleanup', 'telegram', 'push'], '#8b5cf6', ICON.sliders],
   [['files', 'files_delete'], '#0ea5e9', ICON.file], [['reset', 'activity_cleared'], '#ef4444', ICON.reset]].forEach(function (g) { g[0].forEach(function (ev) { ACTKIND[ev] = [g[1], g[2]]; }); });
  /* (1.87.1) a row of counts at the top of a Logs tab; a count with a filter is a button that applies it */
  function lgSum(items) {
    return '<div class="ix-lgsum">' + items.map(function (it) {
      var tag = it.f ? 'button type="button" data-lgs="' + it.f + '"' + (it.on ? ' aria-pressed="true"' : ' aria-pressed="false"') : 'div';
      return '<' + tag + ' class="ix-lgst"><span class="ix-lgst-i ix-ic" style="--tc:' + it.c + '" aria-hidden="true">' + svg(it.ic) + '</span><span><b>' + it.n + '</b><small>' + it.t + '</small></span></' + tag.split(' ')[0] + '>';
    }).join('') + '</div>';
  }
  var LOGDAY = function (ts) { var d = new Date(ts), t = new Date(), y = new Date(Date.now() - 864e5); return d.toDateString() === t.toDateString() ? tr('Today') : d.toDateString() === y.toDateString() ? tr('Yesterday') : d.toLocaleDateString(K.loc, { weekday: 'long', day: 'numeric', month: 'long' }); };
  /* (1.80.6) 100 lines to a page. (1.80.8) First, Previous, a page number box, Next and Last. */
  var LOGPAGE = 100;
  function lgPages(total) { return Math.max(1, Math.ceil(total / LOGPAGE)); }
  function lgPager(total, pg) {
    var pages = lgPages(total);
    return pages < 2 ? '' : '<div class="ix-row ix-lgpg"><span class="ix-lgpb"><button type="button" class="ix-btn" data-pg="first"' + (pg <= 0 ? ' disabled' : '') + '>' + tr('First') + '</button><button type="button" class="ix-btn" data-pg="-1"' + (pg <= 0 ? ' disabled' : '') + '>' + tr('Previous') + '</button></span>' +
      '<span class="ix-note ix-lgpn" style="margin:0">' + tr('Page {box} of {total}', { box: '<input type="number" id="ix-lgpn" min="1" max="' + pages + '" value="' + (pg + 1) + '" aria-label="' + tr('Page number') + '">', total: pages }) + '</span>' +
      '<span class="ix-lgpb"><button type="button" class="ix-btn" data-pg="1"' + (pg >= pages - 1 ? ' disabled' : '') + '>' + tr('Next') + '</button><button type="button" class="ix-btn" data-pg="last"' + (pg >= pages - 1 ? ' disabled' : '') + '>' + tr('Last') + '</button></span></div>';
  }
  function lgPagerOn(p, f, total, redraw) {
    var last = lgPages(total) - 1, go = function (n) { redraw(Math.max(0, Math.min(last, n))); };
    [].forEach.call(p.querySelectorAll('.ix-lgpg [data-pg]'), function (b) { b.onclick = function () { var d = b.dataset.pg; go(d === 'first' ? 0 : d === 'last' ? last : f.pg + +d); }; });
    var n = p.querySelector('#ix-lgpn'); if (n) n.onchange = function () { go((parseInt(n.value, 10) || 1) - 1); };
  }
  /* (1.80.8) search, time range and kind, kept while the list is drawn again; and Export for what is shown */
  var LGKINDS = { logins: ['login', 'failed', 'locked', 'password', 'logoutall', 'twostep_on', 'twostep_off', 'recovery', 'passkey', 'session_revoke', 'approval'], backups: ['backup', 'restore', 'version_restore'], updates: ['update', 'update_back'], settings: ['settings', 'logo', 'features', 'cleanup', 'encryption', 'telegram', 'push', 'files', 'files_delete', 'reset', 'activity_cleared'] };
  var LGRANGE = [['0', tr('Any Time')], ['1', tr('Last 24 Hours')], ['7', tr('Last 7 Days')], ['30', tr('Last 30 Days')]];
  /* (1.80.10) two lines: search, time and kind on the first; the count and 30-day note on the left of the second, Export and the Clear buttons on its right (no menu) */
  function lgBar(f, withKind, lead, actions, chips) {
    var sel = function (id, label, opts, cur) { return '<select id="' + id + '" aria-label="' + label + '">' + opts.map(function (o) { return '<option value="' + o[0] + '"' + (String(cur) === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select>'; };
    return '<div class="ix-row ix-lgbar ix-lgf">' + lead + '<input type="search" id="ix-lgq" placeholder="' + tr('Search') + '" aria-label="' + tr('Search') + '" autocomplete="off" value="' + esc(f.q) + '">' + sel('ix-lgd', tr('When'), LGRANGE, f.days) +
      (withKind ? sel('ix-lgk', tr('Kind'), [['all', tr('All Kinds')], ['logins', tr('Logins')], ['backups', tr('Backups')], ['updates', tr('Updates')], ['settings', tr('Settings')]], f.kind) : '') + '</div>' +
      '<div class="ix-row ix-lgact"><div class="ix-lgchips">' + chips.map(function (c) { return '<i>' + c + '</i>'; }).join('') + '<i>' + tr('Last 30 days kept') + '</i></div><div class="ix-lgbtns">' + actions + '</div></div>';
  }
  function lgBind(p, f, redraw, doExport) {
    var q = p.querySelector('#ix-lgq'), d = p.querySelector('#ix-lgd'), k = p.querySelector('#ix-lgk'), x = p.querySelector('#ix-lgex');
    if (f.fq && q) { f.fq = 0; q.focus(); q.setSelectionRange(q.value.length, q.value.length); }
    if (q) q.oninput = function () { f.q = q.value; f.pg = 0; f.fq = 1; redraw(); };
    if (d) d.onchange = function () { f.days = d.value; f.pg = 0; redraw(); };
    if (k) k.onchange = function () { f.kind = k.value; f.pg = 0; redraw(); };
    if (x) x.onclick = doExport;
  }
  function lgCsv(name, head, rows) {
    var cell = function (v) { v = String(v == null ? '' : v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    var text = [head].concat(rows).map(function (r) { return r.map(cell).join(','); }).join('\n') + '\n';
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + text], { type: 'text/csv;charset=utf-8' })); a.download = name + '.csv';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
    toast('Exported ' + rows.length + (rows.length === 1 ? ' line.' : ' lines.'));
  }
  var lgStamp = function () { return new Date().toISOString().slice(0, 10); };
  function pLogNotes(p) {
    lsSet('hub-logs-seen', String(Date.now())); if (OV) decorateNav();   // (1.87.3) opening Notifications clears the Logs label
    var all = K.noteLog().slice().reverse(), only = false, f = { q: '', days: '0', kind: 'all', pg: 0, fq: 0 };
    K.noteLogSync().then(function (l) { if (p.isConnected) { all = l.slice().reverse(); draw(); } });   // (1.79.12) the lines of every device
    K.langFor(['links', 'info', 'cards', 'tasks', 'files', 'home'], function () { if (p.isConnected) draw(); });   // the messages of the other pages, in your language
    var shown = function () {
      var q = f.q.trim().toLowerCase(), since = +f.days ? Date.now() - +f.days * 864e5 : 0;
      return all.filter(function (n) { return (!only || n.b) && (!since || n.ts >= since) && (!q || [n.m, trm(n.m), n.d, n.p, n.s, n.w, n.dev].join(' ').toLowerCase().indexOf(q) >= 0); });
    };
    var draw = function () {
      var full = shown(), day = '', perDay = {};
      full.forEach(function (n) { var d = LOGDAY(n.ts); perDay[d] = (perDay[d] || 0) + 1; });   // (1.80.8) how many each day has, in its heading
      f.pg = Math.min(f.pg, lgPages(full.length) - 1);
      var list = full.slice(f.pg * LOGPAGE, (f.pg + 1) * LOGPAGE);
      var today = LOGDAY(Date.now()), devs = {}, bad = 0;
      all.forEach(function (n) { if (n.dev) devs[n.dev] = 1; if (n.b) bad++; });
      p.innerHTML = tabHead(ICON.bell, tr('Notifications'), tr('Every message the site showed you, from every device you log in from, newest first. The last 30 days are kept.')) +
        lgSum([{ n: all.filter(function (n) { return LOGDAY(n.ts) === today; }).length, t: tr('Today'), ic: ICON.bell, c: '#3b82f6' }, { n: bad, t: bad === 1 ? tr('Problem') : tr('Problems'), ic: ICON.warn, c: bad ? '#ef4444' : '#22c55e', f: 'bad', on: only },
          { n: Object.keys(devs).length || 1, t: Object.keys(devs).length === 1 || !Object.keys(devs).length ? tr('Device') : tr('Devices'), ic: ICON.device, c: '#8b5cf6' }, { n: all.length, t: tr('In 30 Days'), ic: ICON.clock, c: '#64748b' }]) +
        lgBar(f, false, '<div class="ix-seg" role="tablist" aria-label="' + tr('Show') + '"><button type="button" role="tab" data-f="all" aria-selected="' + !only + '">' + tr('All') + '</button><button type="button" role="tab" data-f="bad" aria-selected="' + only + '">' + tr('Problems') + '</button></div>',
          '<button type="button" class="ix-btn" id="ix-lgex">' + tr('Export') + '</button>' +
          '<select id="ix-lgage" aria-label="' + tr('Clear older messages') + '"' + (all.length ? '' : ' disabled') + '><option value="">' + tr('Clear Older Than…') + '</option><option value="1">' + tr('1 Day') + '</option><option value="7">' + tr('7 Days') + '</option><option value="14">' + tr('14 Days') + '</option></select>' +
          '<button type="button" class="ix-btn" id="ix-lgclr"' + (all.length ? '' : ' disabled') + '>' + tr('Clear') + '</button>', [tr('{n} message|{n} messages', { n: full.length })]) +
        (list.length ? '<div class="ix-lg">' + list.map(function (n) {
          var d = LOGDAY(n.ts), head = d !== day ? '<div class="ix-sect">' + esc(d) + ' · ' + perDay[d] + '</div>' : ''; day = d;
          return head + '<div class="ix-lgr" style="--pc:' + K.noteColor(n) + '">' + K.noteTile(n) + '<div class="ix-lgt"><b></b><i class="ix-lgd"></i></div><div class="ix-lgm"><small>' + esc(K.noteP(n.p || n.s || '')) + (n.w ? ' · ' + esc(tr(n.w)) : '') + (n.dev ? ' · ' + esc(n.dev) : '')
          + '</small><small>' + esc(new Date(n.ts).toLocaleString(K.loc, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', second: '2-digit' })) + '</small></div><span class="ix-lgk' + (n.b ? ' bad' : '') + '">' + esc(K.noteLabel(n)) + '</span></div>'; }).join('') + '</div>'
          : '<div class="ix-empty"><b>' + (only ? tr('No Problems') : all.length ? tr('No Matches') : tr('Nothing Yet')) + '</b><p>' + (only ? tr('Nothing has gone wrong on this device.') : all.length ? tr('Try a different search or time.') : tr('Messages appear here as the site shows them.')) + '</p></div>') + lgPager(full.length, f.pg);
      [].forEach.call(p.querySelectorAll('.ix-lgr .ix-lgt b'), function (b, i) { b.textContent = trm(list[i].m); });
      [].forEach.call(p.querySelectorAll('.ix-lgr .ix-lgd'), function (d, i) { if (list[i].d) d.textContent = trm(list[i].d); else d.remove(); });
      p.querySelectorAll('[data-f]').forEach(function (b) { b.onclick = function () { only = b.dataset.f === 'bad'; f.pg = 0; draw(); }; });
      var sb = p.querySelector('[data-lgs="bad"]'); if (sb) sb.onclick = function () { only = !only; f.pg = 0; draw(); };
      lgBind(p, f, draw, function () { lgCsv('notifications-' + lgStamp(), [tr('Time'), tr('Message'), tr('Detail'), tr('Where'), tr('Device')], full.map(function (n) { return [new Date(n.ts).toISOString(), n.m, n.d || '', n.p || n.s || '', n.dev || '']; })); });
      lgPagerOn(p, f, full.length, function (n) { f.pg = n; draw(); p.scrollIntoView({ block: 'start' }); });
      var c = p.querySelector('#ix-lgclr'); if (c) c.onclick = function () { K.noteLogClear(); all = []; draw(); };   // for every device
      var ag = p.querySelector('#ix-lgage'); if (ag) ag.onchange = function () {   // (1.80.8) only the older ones
        if (!ag.value) return; var cut = Date.now() - +ag.value * 864e5, before = all.length;
        K.noteLogClear(cut); all = all.filter(function (n) { return n.ts >= cut; }); toast(before - all.length + (before - all.length === 1 ? ' older message cleared.' : ' older messages cleared.')); draw();
      };
    };
    draw();
  }
  function pLogSign(p) {
    p.innerHTML = spinRow(tr('Reading the activity…'));
    api('activity').then(function (j) {
      if (!j || !j.ok) { p.innerHTML = '<p class="ix-err">' + esc(trm((j && j.error) || 'Could not load.')) + '</p>'; return; }
      var f = { q: '', days: '0', kind: 'all', pg: 0, fq: 0 };
      var shown = function () {
        var q = f.q.trim().toLowerCase(), since = +f.days ? Date.now() / 1000 - +f.days * 86400 : 0, kinds = LGKINDS[f.kind];
        return j.events.filter(function (e) { return (!since || e.t >= since) && (!kinds || kinds.indexOf(e.ev) >= 0) && (!q || [(LOGEV[e.ev] || [e.ev])[0], e.ev, e.x, e.who, e.ip, e.cc].join(' ').toLowerCase().indexOf(q) >= 0); });
      };
      var show = function () {
      var full = shown(); f.pg = Math.min(f.pg, lgPages(full.length) - 1);
      var day = '', perDay = {}, page = full.slice(f.pg * LOGPAGE, (f.pg + 1) * LOGPAGE);
      full.forEach(function (e) { var d = LOGDAY(e.t * 1000); perDay[d] = (perDay[d] || 0) + 1; });
      var rows = page.map(function (e) { var d = LOGDAY(e.t * 1000), head = d !== day ? (day ? '</div>' : '') + '<div class="ix-sect">' + esc(d) + ' · ' + perDay[d] + '</div><div class="ix-checks ix-acl">' : ''; day = d; return head + actRow(e); });
      var cnt = function (list) { return j.events.filter(function (e) { return list.indexOf(e.ev) >= 0; }).length; };
      var sum = lgSum([{ n: cnt(['login']), t: tr('Logins'), ic: ICON.user, c: '#3b82f6', f: 'logins', on: f.kind === 'logins' }, { n: cnt(['failed', 'locked']), t: tr('Wrong Tries'), ic: ICON.warn, c: cnt(['failed', 'locked']) ? '#f59e0b' : '#22c55e', f: 'logins', on: false },
        { n: cnt(LGKINDS.backups), t: tr('Backups'), ic: ICON.box, c: '#f97316', f: 'backups', on: f.kind === 'backups' }, { n: cnt(LGKINDS.settings), t: tr('Changes'), ic: ICON.sliders, c: '#8b5cf6', f: 'settings', on: f.kind === 'settings' }]);
      p.innerHTML = tabHead(ICON.out, tr('Activity'), tr('What was done on your site and who logged in: backups, updates, restores, settings saved, passkeys, encryption and every login. The last 30 days are kept, 100 lines to a page. Who is logged in right now is under Security › Devices.')) +
        sum + lgBar(f, true, '', '<button type="button" class="ix-btn" id="ix-lgex">' + tr('Export') + '</button><button type="button" class="ix-btn" id="ix-actgo"' + (j.events.length ? '' : ' disabled') + '>' + tr('Clear') + '</button>', [tr('{n} line|{n} lines', { n: full.length }), tr('100 per page')]) +
        '<form class="ix-row" id="ix-actclr" autocomplete="off"><input type="password" id="ix-actpw" placeholder="' + tr('Website Password') + '" autocomplete="current-password" aria-label="' + tr('Website Password') + '" hidden style="max-width:240px"></form><p class="ix-err" id="ix-acterr"></p>' +
        (rows.length ? rows.join('') + '</div>' : '<div class="ix-empty"><b>' + (j.events.length ? tr('No Matches') : tr('No Activity Yet')) + '</b><p>' + (j.events.length ? tr('Try a different search, kind or time.') : tr('Logins, backups, updates and changes to settings appear here.')) + '</p></div>') + lgPager(full.length, f.pg);
      var pw = p.querySelector('#ix-actpw'), go = p.querySelector('#ix-actgo'), er = p.querySelector('#ix-acterr');
      go.onclick = function () {   // first press asks for the password; the second clears. One line stays: that it was cleared.
        if (pw.hidden) { pw.hidden = false; pw.focus(); go.textContent = tr('Clear Activity'); return; }
        if (!pw.value) { er.textContent = tr('Type your website password.'); return; }
        go.disabled = true; er.textContent = '';
        api('activity_clear', { password: pw.value }).then(function (r) {
          if (!r.ok) { er.textContent = trm(r.error || 'Could not clear.'); go.disabled = false; return; }
          toast('Activity cleared.'); pLogSign(p);
        }, function () { er.textContent = tr("Can't reach the server."); go.disabled = false; });
      };
      p.querySelector('#ix-actclr').onsubmit = function (e) { e.preventDefault(); go.click(); };
      lgBind(p, f, show, function () { lgCsv('activity-' + lgStamp(), [tr('Time'), tr('What'), tr('Detail'), tr('Browser'), tr('Address'), tr('Country')], full.map(function (e) { return [new Date(e.t * 1000).toISOString(), (LOGEV[e.ev] || [e.ev])[0], e.x || '', e.who || '', e.ip || '', e.cc || '']; })); });
      lgPagerOn(p, f, full.length, function (n) { f.pg = n; show(); });
      [].forEach.call(p.querySelectorAll('[data-lgs]'), function (b) { b.onclick = function () { f.kind = f.kind === b.dataset.lgs ? 'all' : b.dataset.lgs; f.pg = 0; show(); }; });
      };
      show();
    }, function () { p.innerHTML = '<p class="ix-err">' + tr('Can\'t reach the server.') + '</p>'; });
  }
  /* (1.80.8) the same error again and again becomes one line that says how many times ("seen 40 times"), with the time of the latest */
  function lgGroup(lines) {
    var by = {}, order = [];
    lines.forEach(function (ln) {
      var m = /^(\[[^\]]*\]\s*)?(.*)$/.exec(ln), key = m[2];
      if (!by[key]) { by[key] = { n: 0, last: '' }; order.push(key); }
      by[key].n++; by[key].last = m[1] || '';
    });
    return order.slice(-40).map(function (k) { var g = by[k]; return g.last + k + (g.n > 1 ? '   (' + tr('seen {n} time|seen {n} times', { n: g.n }) + ')' : ''); });
  }
  function pLogErr(p) {
    p.innerHTML = spinRow(tr('Looking for PHP error logs…'));
    api('health').then(function (h) {
      if (!h || !h.ok) { p.innerHTML = '<p class="ix-err">' + esc(trm((h && h.error) || 'Could not load.')) + '</p>'; return; }
      var lines = 0, kinds = 0; h.logs.forEach(function (l) { lines += l.lines.length; kinds += lgGroup(l.lines).length; });
      p.innerHTML = tabHead(ICON.warn, tr('PHP Errors'), tr('From your host\'s error_log files, newest last. The same error again and again shows once, with how many times. Clearing them is under Health.')) +
        lgSum([{ n: h.logs.length, t: h.logs.length === 1 ? tr('Log File') : tr('Log Files'), ic: ICON.file, c: '#64748b' }, { n: lines, t: lines === 1 ? tr('Line') : tr('Lines'), ic: ICON.log, c: lines ? '#ef4444' : '#22c55e' }, { n: kinds, t: kinds === 1 ? tr('Different Error') : tr('Different Errors'), ic: ICON.warn, c: kinds ? '#f59e0b' : '#22c55e' }]) +
        (h.logs.length ? h.logs.map(function (l) { return '<div class="ix-log"><div class="ix-logh"><span class="ix-ic" style="--tc:#ef4444" aria-hidden="true">' + svg(ICON.file) + '</span><b>' + esc(l.file) + '</b><small>' + tr('{n} line|{n} lines', { n: l.lines.length }) + '</small></div><pre>' + esc(lgGroup(l.lines).join('\n')) + '</pre></div>'; }).join('') +
            '<div class="ix-row"><button type="button" class="ix-btn" data-go="health/errors">' + svg(ICON.reset) + tr('Clear Them in Health') + '</button></div>'
          : '<div class="ix-empty ix-lgok"><span class="ix-ic" style="--tc:#22c55e" aria-hidden="true">' + svg(ICON.check) + '</span><b>' + tr('No Errors Logged') + '</b><p>' + tr('Nothing has gone wrong that your server wrote down.') + '</p></div>');
      [].forEach.call(p.querySelectorAll('[data-go]'), function (b) { b.onclick = function () { go(b.dataset.go); }; });
    }, function () { p.innerHTML = '<p class="ix-err">' + tr('Can\'t reach the server.') + '</p>'; });
  }
