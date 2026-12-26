  /* ---------- Health (Settings > Health), one page since 1.89.1: one answer at the top, To Fix (only when something is wrong), Your Site,
     Space with Clean Up, and Your Server. Overview, Server Check and Cleanup were three tabs; #check, #cleanup and #files still open their part.
     What is to fix comes from the server (health_needs), so the menu's label and this page always say the same. ---------- */
  var CLEAN = [
    ['versions', 'Earlier Versions', function (k) { return 'The undo history of Links, Info, Cards, Tasks and Home. The newest ' + k + ' of each page stay.'; }, 'old undo history', 'pages'],
    ['photos', 'Unused Start Page Photos', function () { return 'Downloaded photos that nothing uses any more. Your own uploads are never touched.'; }, 'photos nothing uses', 'pictures'],
    ['sessions', 'Old Logins', function () { return 'Browsers whose login ran out long ago. Anyone logged in now stays logged in.'; }, 'ended logins', 'core'],
    ['logs', 'Error Logs', function () { return 'The error_log files your host wrote in the site folder. Emptied, not deleted.'; }, 'error logs', 'code']];
  var SPACE = [['files', 'Files', '#0ea5e9'], ['pictures', 'Pictures', '#a855f7'], ['pages', 'Pages and Versions', '#22c55e'], ['core', 'Settings and Logins', '#64748b'], ['code', 'The Site Itself', '#f97316']];
  /* one fact about the site (its title is plain text, already escaped): its row says how it is, and the whole row (or its arrow) opens the details under it */
  function factRow(key, o) {
    return rowCard({ id: 'ix-hr-' + key, cls: 'ix-hfact', k: o.k, ic: o.ic, title: o.title, desc: o.desc,
      act: (o.btn || '') + (o.val ? '<span class="ix-hval ' + (o.cls || '') + '">' + o.val + '</span>' : '') +
        '<button type="button" class="ix-hx" data-hx="' + key + '" aria-expanded="false" aria-label="Details: ' + o.title + '">' + svg('M6 9l6 6 6-6') + '</button>', body: o.body, hide: true });
  }
  function bindFacts(p, open) {
    p.querySelectorAll('[data-hx]').forEach(function (bt) {
      var row = bt.closest('.ix-rc'), x = row.querySelector('.ix-rc-x');
      var set = function (on) { x.hidden = !on; bt.setAttribute('aria-expanded', String(on)); open[bt.dataset.hx] = on; };
      set(!!open[bt.dataset.hx]);
      row.onclick = function (e) { if (e.target.closest('[data-hx]') || !e.target.closest('.ix-rc-x,button,a,input,label')) set(x.hidden); };
      row.onkeydown = function (e) { if (e.key !== 'Escape' || x.hidden) return; e.preventDefault(); e.stopPropagation(); set(false); bt.focus(); };
    });
  }
  function hRow(name, val, note, bar) { return '<div class="ix-hrow"><span>' + name + '</span>' + (bar === undefined ? '<span></span>' : '<span class="ix-hbar"><i style="width:' + bar + '%"></i></span>') + '<b>' + val + '</b><small>' + (note || '') + '</small></div>'; }
  function pHealth(p) {
    var open = {}, jump = { check: 'server', cleanup: 'clean' }[TABSEL.health] || TABSEL.health || ''; TABSEL.health = null;
    if (jump) open[jump] = true;
    p.innerHTML = spinRow('Checking your site…');
    var load = function () {
      return Promise.all([api('files_scan').catch(function () { return { ok: false, error: 'Can\'t reach the server.' }; }), api('health')]).then(function (r) {
        if (!p.isConnected) return;
        if (!r[1].ok) { p.innerHTML = '<p class="ix-err">' + esc(r[1].error || 'Could not load.') + '</p>'; return; }
        draw(r[1], r[0]);
      }).catch(function () { p.innerHTML = '<p class="ix-err">Can\'t reach the server.</p>'; });
    };
    /* the connection tests ask other websites, so they run only from here */
    var again = function () {
      var b = p.querySelector('#ix-hagain'); if (b) { b.disabled = true; b.textContent = 'Checking…'; }
      return api('diag', {}).then(function (j) { if (!j || !j.ok) toast((j && j.error) || 'The connections could not be tested.', true); }, function () { toast("Can't reach the server.", true); }).then(load);
    };
    var draw = function (h, f) {
      var now = Date.now() / 1000, bk = h.backup, up = h.update || {}, checks = h.checks, bad = checks.filter(function (c) { return !c.ok; }), known = f.ok && !f.noList, extra = known ? f.extra.filter(function (e) { return e.tag !== 'Error log'; }) : [], elogs = known ? f.extra.length - extra.length : 0, odd = known ? extra.length + f.changed.length + f.missing.length : 0;
      var needs = h.needs.filter(function (k) { return k !== 'files'; }); if (odd) needs.push('files');   // the files were compared just now: that answer counts
      if (OV) { OV.needs = needs; decorateNav(); }
      var errLines = h.logs.reduce(function (n, l) { return n + l.lines.length; }, 0), openLogs = h.logs.filter(function (l) { return l.public === true; }), clearable = h.logs.filter(function (l) { return l.clear && l.size; });
      var logBody = h.logs.map(function (l) {
        return (l.public === true ? '<div class="ix-status"><span>!</span><span><b>' + esc(l.file) + ' can be opened by anyone on the internet.</b> Error logs can show file paths. Add this to the <code>.htaccess</code> in your site\'s main folder: <code>&lt;FilesMatch "^error_log(\\.[0-9]+)?$"&gt; Require all denied &lt;/FilesMatch&gt;</code></span></div>' : '') +
          '<div class="ix-log"><div class="ix-row" style="justify-content:space-between"><b>' + esc(l.file) + '</b><span class="ix-mu">' + size(l.size) + ', ' + esc(when(l.at)) + '</span>' + (l.clear && l.size ? '<button type="button" class="ix-btn" data-clr="' + esc(l.file) + '">Clear</button>' : '') + '</div><pre>' + (l.lines.length ? esc(l.lines.slice(-40).join('\n')) : '(empty)') + '</pre></div>'; }).join('');
      /* ---- To Fix: one row for each thing, with the button that helps; what only the host can do comes with a message to send them ---- */
      var hostBtn = function (ask) { return '<button type="button" class="ix-btn" data-host="' + esc('Hello,\n\nCould you please ' + ask + '?\n\nMy site: ' + (h.site || location.origin) + '\n\nThank you.') + '">Copy Message for Host</button>'; };
      var fix = function (key, ic, title, desc, act, body) { return rowCard({ id: 'ix-hf-' + key.replace(':', '-'), cls: 'ix-hfix warn', ic: ic, title: title, desc: desc, act: act, body: body, hide: true }); };
      var FIX = {
        https: function (k) {
          var line = "define('HUB_TRUSTED_PROXY', '" + h.proxy + "');";
          if (h.proxy) return fix(k, ICON.lock, 'Your Proxy Is Not Listed', 'You are on HTTPS, but the site can\'t tell.', '<button type="button" class="ix-btn pri" data-xo="https" data-xc="Close">Show Me How</button>',
            '<p class="ix-note">A proxy at <b>' + esc(h.proxy) + '</b> sends visitors here over HTTPS. Until you list its address, passkeys don\'t work, links in messages start with http, and all visitors count as one at login.</p><ol class="ix-hsteps"><li><b>Docker</b>: set the variable <code>HUB_TRUSTED_PROXY</code> to <code>' + esc(h.proxy) + '</code> and start the container again. On Unraid the field is called <b>Trusted proxy</b>.</li><li><b>Anywhere else</b>: put this line in <code>web/hub/core/config.php</code> (make the file if it isn\'t there), below a first line <code>&lt;?php</code>: <code>' + esc(line) + '</code></li><li>Come back here and press <b>Check Again</b>.</li></ol><p class="ix-note">List it only if it is your own proxy.</p>');
          return fix(k, ICON.lock, 'Your Site Is Not on HTTPS', 'What you type and see can be read on the way.', '<button type="button" class="ix-btn pri" data-xo="https" data-xc="Close">Show Me How</button>',
          '<ol class="ix-hsteps"><li>In your hosting panel, find <b>SSL</b> or <b>Let\'s Encrypt</b> and turn it on for your site. It is free with most hosts. In cPanel it is called <b>SSL/TLS Status</b>.</li><li>Open your site with <b>https://</b> in front and log in there.</li><li>Come back here and press <b>Check Again</b>.</li></ol>' +
          '<div class="ix-row">' + hostBtn('turn on HTTPS (a free SSL certificate) for my site and send visitors from http to https') + '</div><p class="ix-note">Only at home, on your own network? Then this matters less, but Files, locked data, passkeys and phone notifications need HTTPS. Without a domain, Tailscale gives your site a private https address (the Install page on the website has the steps). With a domain, use a reverse proxy such as Caddy or Nginx Proxy Manager.</p>'); },
        schedule: function (k) { return fix(k, ICON.clock, h.cron ? 'The Schedule Stopped ' + esc(titleAgo(now - h.cron)) : 'The Schedule Is Not Set Up', 'Reminders and automatic backups wait for it.', '<button type="button" class="ix-btn pri" data-go="notifications/schedule">Show the Command</button>'); },
        errors: function (k) {
          var at = Math.max.apply(null, h.logs.map(function (l) { return l.lines.length || l.public === true ? l.at : 0; }));
          return fix(k, ICON.warn, errLines ? plural(errLines, 'PHP Error Line') : 'An Error Log Is Public', (openLogs.length ? 'Anyone on the internet can open ' + plural(openLogs.length, 'log') + '. ' : '') + 'The newest is from ' + esc(ago(at)) + '.',
            '<button type="button" class="ix-btn" data-xo="errors" data-xc="Close">Read Them</button>' + (clearable.length ? '<button type="button" class="ix-btn" data-fixlogs>Clear</button>' : ''), logBody); },
        backup: function (k) { return fix(k, ICON.box, bk.last ? 'A Backup Is Due' : 'No Backup Yet', bk.last ? 'Your last full one was ' + esc(ago(bk.last)) + '.' : 'Download one, so you can always go back.', '<button type="button" class="ix-btn pri" data-go="backup">Back Up Now</button>'); },
        files: function (k) { return fix(k, ICON.file, plural(odd, 'File Does Not Match', 'Files Do Not Match'), [extra.length ? extra.length + ' extra' : '', f.changed.length ? f.changed.length + ' changed by hand' : '', f.missing.length ? f.missing.length + ' missing' : ''].filter(Boolean).join(', ') + ', compared with version ' + esc(f.version) + '.',
          '<button type="button" class="ix-btn pri" data-xo="files" data-xc="Close">Review</button>', '<div class="ix-fls"></div>'); },
        leftovers: function (k) { return fix(k, ICON.upload, plural(h.leftovers.length, 'Leftover') + ' From an Earlier Update', 'Old parts the update could not remove or replace.', '<button type="button" class="ix-btn pri" data-xo="left" data-xc="Close">Show Them</button>',
          '<ul class="ix-ul">' + h.leftovers.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>'); }
      };
      var fixes = needs.map(function (k) {
        if (Object.prototype.hasOwnProperty.call(FIX, k)) return FIX[k](k);
        var c = bad.filter(function (x) { return 'check:' + x.id === k; })[0]; return c ? fix(k, /^reach/.test(c.id) ? ICON.globe : /^write/.test(c.id) ? ICON.file : ICON.server, esc(c.bad || c.name), esc(c.note), c.host ? hostBtn(c.host) : '') : '';
      }).filter(Boolean), n = fixes.length, has = function (k) { return needs.indexOf(k) >= 0; };
      /* ---- the answer ---- */
      var total = checks.length + 5 + (h.uses ? 1 : 0), pct = Math.round(100 * Math.max(0, total - n) / total);
      var hero = '<div class="ix-bksafe' + (n ? ' due' : '') + '" id="ix-hsafe"><span class="ix-bkring" style="--p:' + pct + '%"><i>' + (n ? '<b>' + n + '</b><small>to fix</small>' : svg(ICON.check)) + '</i></span>' +
        '<div class="ix-bksafe-t"><b>' + (n ? plural(n, 'Thing') + ' to Fix' : 'Everything Is Fine') + '</b><span>' + (n ? 'Your site works. ' + (n === 1 ? 'This is' : 'These are') + ' worth a minute.' : 'Backups, errors, HTTPS, your files and your server.') + ' ' + total + ' checks' + (n ? '' : ', all passed') + '.</span></div>' +
        '<div class="ix-bksafe-a"><button type="button" class="ix-btn" id="ix-hagain">Check Again</button></div></div>';
      /* ---- Your Site ---- */
      var rows = (h.speed || {}).rows || [], slow = rows.filter(function (x) { return x.ms > 150 || x.bytes > 1500000; }), ms = rows.reduce(function (a, x) { return a + x.ms; }, 0);
      var site = factRow('version', { k: '#14b8a6', ic: ICON.upload, title: 'Version', desc: has('leftovers') ? 'An earlier update left something behind.' : 'Every page uses it, and nothing old is left behind.', val: up.newer ? esc(up.version) + ' Is Out' : esc(h.version), cls: up.newer ? 'warn' : '',
          body: (up.newer ? '<div class="ix-status"><span>!</span><span><b>Version ' + esc(up.version) + ' is available.</b> ' + esc(up.notes || '') + (up.link ? ' <a href="' + esc(up.link) + '" target="_blank" rel="noopener">Get It</a>' : '') + '</span></div>' : '') +
            '<p>New versions are in <button type="button" class="ix-linkbtn" style="padding:0" data-go="updates">Updates</button>. If you publish your own copy, give the address of a JSON file with <code>{"version": "1.18.0", "notes": "…", "url": "…"}</code> and this page tells you when a newer one is out.</p>' +
            '<form class="ix-row" id="ix-upf"><input type="text" id="ix-upurl" placeholder="https://…/version.json (optional)" aria-label="Update address (optional)" value="' + esc(up.url || '') + '" style="flex:1;min-width:200px"><button class="ix-btn">Save and Check</button></form>' +
            (up.err ? '<p class="ix-err">' + esc(up.err) + '</p>' : up.at ? '<p class="ix-note">Checked ' + esc(ago(up.at)) + '.</p>' : '') }) +
        factRow('backups', { k: '#f97316', ic: ICON.box, title: 'Backups', desc: (bk.encrypted ? 'Locked with your passphrase. ' : 'Not locked. ') + (bk.tgEvery ? 'Telegram sends one every ' + (bk.tgEvery === 1 ? 'day' : bk.tgEvery + ' days') + '.' : bk.every ? 'You are reminded every ' + plural(bk.every, 'day') + '.' : 'No reminder is on.'),
          val: bk.last ? esc(titleAgo(now - bk.last)) : 'Never', cls: has('backup') ? 'warn' : bk.last ? 'good' : '',
          body: hRow('Last Full Backup', bk.last ? esc(when(bk.last)) : 'Never', bk.every ? 'reminder every ' + plural(bk.every, 'day') : 'no reminder') + hRow('Telegram Backups', bk.telegram ? esc(when(bk.telegram)) : 'None Sent', bk.tgEvery ? 'every ' + plural(bk.tgEvery, 'day') : 'off') +
            (Object.keys(h.versions).filter(function (k) { return h.versions[k].count; }).map(function (k) { var v = h.versions[k]; return hRow('Earlier Versions: ' + (NAMES[k] || k), v.count, esc(size(v.bytes))); }).join('') || hRow('Earlier Versions', 'None', 'made as you edit')) +
            '<div class="ix-row" style="margin-top:12px"><button type="button" class="ix-btn" id="ix-vbk">Test a Restore</button><span class="ix-note" style="margin:0">Makes a backup, opens it again and checks it, without changing anything.</span></div><div id="ix-vres"></div>' }) +
        (has('schedule') ? '' : factRow('schedule', { k: '#3b82f6', ic: ICON.clock, title: 'Schedule', desc: h.uses ? 'Last ran ' + esc(ago(h.cron)) + '. Sends reminders and backups.' : 'Nothing needs it. Notifications and Cloud Backup do.', val: h.uses ? 'Running' : 'Not Needed', cls: h.uses ? 'good' : '',
          body: hRow('Last Run', h.cron ? esc(when(h.cron)) : 'Never') + hRow('Telegram Messages', h.bot.ready && h.bot.on ? 'On' : 'Off', h.reminders ? 'last looked ' + esc(ago(h.reminders)) : '') + '<div class="ix-row" style="margin-top:12px"><button type="button" class="ix-btn" data-go="notifications">Open Notifications</button></div>' })) +
        factRow('speed', { k: '#22c55e', ic: ICON.pulse, title: 'Speed', desc: slow.length ? slow.map(function (x) { return esc(x.name); }).join(', ') + (slow.length === 1 ? ' is' : ' are') + ' slow to read.' : 'Your saved data reads quickly.', val: ms < 1 ? 'Under 1 ms' : Math.round(ms) + ' ms', cls: slow.length ? 'warn' : 'good',
          body: rows.map(function (x) { return hRow(esc(x.name), x.bytes ? x.ms + ' ms' : '—', x.bytes ? esc(size(x.bytes)) : 'no data yet'); }).join('') + hRow('This Check Took', h.speed.request_ms + ' ms', 'on the server') +
            hRow('PHP Code Cache (OPcache)', h.speed.opcache ? 'On' : 'Off', h.speed.opcache ? 'pages start faster' : 'ask your host to turn it on') + '<p class="ix-note">Slow page? Fast data here means the wait is your connection or host.</p>' }) +
        (has('errors') ? '' : factRow('errors', { k: '#f43f5e', ic: ICON.warn, title: 'PHP Errors', desc: 'Nothing in your host\'s error logs.', val: 'None', cls: 'good', body: logBody || '<p>No error_log files were found. That is good news.</p>' }));
      /* ---- Space: what fills the site in one bar, and what can go ---- */
      var items = h.clean.items, can = 0, cans = [], take = {};
      CLEAN.forEach(function (c) { var i = items[c[0]]; can += i.bytes; take[c[4]] = (take[c[4]] || 0) + i.bytes; if (i.count) cans.push(c); });
      var parts = SPACE.map(function (g) { return [g[1], g[2], Math.max(0, h.sizes.reduce(function (a, x) { return a + (x.group === g[0] ? x.bytes : 0); }, 0) - (take[g[0]] || 0))]; }).filter(function (x) { return x[2] > 0; });
      var maxB = Math.max.apply(null, h.sizes.map(function (x) { return x.bytes; }).concat([1])), all = Math.max(1, parts.reduce(function (a, x) { return a + x[2]; }, can));
      var cap = function (t) { return t.charAt(0).toUpperCase() + t.slice(1); };
      var space = '<div class="ix-hsp"><div class="ix-hsp-t"><b>' + esc(size(h.total)) + '</b><span>used by your site</span>' + (can ? '<em>' + esc(size(can)) + ' can go</em>' : '') + '</div>' +
          '<div class="ix-hsp-b" role="img" aria-label="' + esc(parts.map(function (x) { return x[0] + ' ' + size(x[2]); }).join(', ')) + '">' + parts.map(function (x) { return '<i style="background:' + x[1] + ';flex-grow:' + (x[2] / all * 100).toFixed(2) + '"></i>'; }).join('') + (can ? '<i class="go" style="flex-grow:' + (can / all * 100).toFixed(2) + '"></i>' : '') + '</div>' +
          '<div class="ix-hsp-l">' + parts.map(function (x) { return '<span><i style="background:' + x[1] + '"></i>' + x[0] + ' <b>' + esc(size(x[2])) + '</b></span>'; }).join('') + (can ? '<span><i class="go"></i>Can Go <b>' + esc(size(can)) + '</b></span>' : '') + '</div></div>' +
        factRow('clean', { k: cans.length ? '#f59e0b' : '#22c55e', ic: cans.length ? ICON.layers : ICON.check, title: cans.length ? 'Clean Up ' + esc(size(can)) : 'Nothing to Clean Up',
          desc: cans.length ? esc(cap(cans.map(function (c) { return c[3]; }).join(', '))) + '. Nothing you made.' : 'The site is tidy.', btn: cans.length ? '<button type="button" class="ix-btn" id="ix-clall">Clean</button>' : '',
          body: CLEAN.map(function (c) { var i = items[c[0]]; return '<div class="ix-hcl" id="ix-cl-' + c[0] + '"><span><b>' + c[1] + '</b><small>' + c[2](h.clean.keep) + '</small></span><em>' + (i.count ? esc(size(i.bytes)) + '<small>' + plural(i.count, 'file') + '</small>' : 'Nothing') + '</em>' +
            (i.count ? '<button type="button" class="ix-btn" data-cl="' + c[0] + '">' + (c[0] === 'logs' ? 'Empty' : 'Clean') + '</button>' : '') + '</div>'; }).join('') }) +
        factRow('space', { k: '#0ea5e9', ic: ICON.grid, title: 'What Takes the Space', desc: 'Every part of your site, with its size.', val: plural(h.sizes.reduce(function (a, x) { return a + x.files; }, 0), 'File'),
          body: h.sizes.filter(function (x) { return x.bytes; }).sort(function (a, b) { return b.bytes - a.bytes; }).map(function (x) { return hRow(esc(x.name), esc(size(x.bytes)), plural(x.files, 'file'), Math.max(1, x.bytes / maxB * 100)); }).join('') +
            (h.sizes.some(function (x) { return !x.bytes; }) ? '<p class="ix-note">Empty: ' + h.sizes.filter(function (x) { return !x.bytes; }).map(function (x) { return esc(x.name); }).join(', ') + '.</p>' : '') });
      /* ---- Your Server ---- */
      var pn = h.phpNotice, ext = Object.keys(h.ext), noExt = ext.filter(function (e) { return !h.ext[e]; }), okN = checks.length - bad.length;
      var server = factRow('server', { k: '#22c55e', ic: ICON.check, title: bad.length ? okN + ' of ' + checks.length + ' Checks Passed' : checks.length + ' Checks Passed', desc: h.reachAt ? 'Folders, PHP and connections. Connections tested ' + esc(ago(h.reachAt)) + '.' : 'Folders and PHP. Press Check Again to test connections too.',
          val: bad.length ? bad.length + ' to Fix' : 'All Good', cls: bad.length ? 'warn' : 'good',
          body: '<div class="ix-checks">' + bad.concat(checks.filter(function (c) { return c.ok; })).map(function (c) { return checkRow(c.ok ? '' : 'warn', c.ok ? '✓' : '!', esc(c.name), esc(c.note)); }).join('') + '</div>' +
            (h.reachAt ? '' : '<p class="ix-note">Whether your server can reach Google, DuckDuckGo and GitHub is tested only when you press <b>Check Again</b>, because it contacts them.</p>') }) +
        factRow('php', { k: '#a855f7', ic: ICON.server, title: 'PHP ' + esc(h.php), desc: 'Uploads up to ' + esc(h.limits.upload) + '. ' + (String(h.limits.memory) === '-1' ? 'No memory limit.' : esc(h.limits.memory) + ' of memory for each page.'), val: !pn ? 'Supported' : pn.level === 'warn' ? 'Too Old' : 'Ends Soon', cls: pn ? 'warn' : 'good',
          body: (pn ? '<div class="ix-status"><span>!</span><span>' + esc(pn.text) + '</span></div>' : '') + hRow('Web Server', esc(h.server || 'Unknown')) + hRow('Largest Request', esc(h.limits.post)) + hRow('Time Limit', h.limits.time ? h.limits.time + ' s' : 'None') + hRow('Time Zone', esc(String(h.tz || '').replace(/_/g, ' '))) +
            '<div class="ix-exts">' + ext.map(function (e) { return '<span class="' + (h.ext[e] ? 'on' : 'off') + '">' + (h.ext[e] ? '✓ ' : '✗ ') + esc(e) + '</span>'; }).join('') + '</div>' + (noExt.length ? '<p class="ix-note">Not loaded: ' + noExt.map(esc).join(', ') + '. The checks above say what that changes.</p>' : '') }) +
        (odd ? '' : factRow('files', { k: '#64748b', ic: ICON.file, title: 'Files on Your Server', desc: !f.ok ? esc(f.error || 'Could not check.') : f.noList ? 'This copy has no file list yet.' : 'All ' + f.matched + ' files belong to version ' + esc(f.version) + '.' + (elogs ? ' ' + plural(elogs, 'error log') + ' besides.' : ''), val: !f.ok || f.noList ? 'Not Checked' : 'All in Place', cls: !f.ok || f.noList ? '' : 'good', body: '<div class="ix-fls"></div>' }));
      var sect = function (t) { return '<div class="ix-sect">' + t + '</div>'; }, box = function (x) { return '<div class="ix-autob ix-secb">' + x + '</div>'; };
      p.innerHTML = hero + (n ? sect('To Fix') + box(fixes.join('')) : '') + sect('Your Site') + box(site) + sect('Space') + box(space) + sect('Your Server') + box(server);
      var fl = p.querySelector('.ix-fls'); if (fl) drawFiles(fl, f, load);
      bindFacts(p, open); bindRows(p, open);
      wire(clearable, cans);
      if (jump) { var jt = p.querySelector('#ix-hr-' + jump) || p.querySelector('#ix-hf-' + jump); jump = ''; if (jt) setTimeout(function () { jt.scrollIntoView({ block: 'start' }); }, 30); }
    };
    var wire = function (clearable, cans) {
      p.querySelector('#ix-hagain').onclick = again;
      p.querySelectorAll('[data-go]').forEach(function (b) { b.onclick = function () { go(b.dataset.go); }; });
      p.querySelectorAll('[data-host]').forEach(function (b) { b.onclick = function () { copyText(b.dataset.host, function (ok) { toast(ok ? 'Message copied. Send it to your host.' : 'Could not copy the message.', !ok); }); }; });
      /* one after another, then the page is read again */
      var each = function (list, one, btn, done) {
        btn.disabled = true;
        list.reduce(function (pr, x) { return pr.then(function () { return one(x).then(function (j) { if (!j.ok) throw new Error(j.error || 'That did not work.'); return j; }); }); }, Promise.resolve()).then(done, function (e) { toast(e && e.message && !/fetch|network/i.test(e.message) ? e.message : "Can't reach the server.", true); }).then(load);
      };
      var fx = p.querySelector('[data-fixlogs]'); if (fx) fx.onclick = function () { each(clearable, function (l) { return api('health_log_clear', { file: l.file }); }, fx, function () { toast('Error logs cleared.'); }); };
      p.querySelectorAll('[data-clr]').forEach(function (b) { b.onclick = function () { each([b.dataset.clr], function (x) { return api('health_log_clear', { file: x }); }, b, function () { toast('Log cleared.'); }); }; });
      var clean = function (kinds, b) {
        var c = 0, by = 0;
        each(kinds, function (k) { return api('cleanup_run', { kind: k }).then(function (r) { if (r.ok) { c += r.count; by += r.bytes; } return r; }); }, b, function () { toast('Cleaned ' + plural(c, 'file') + ' (' + size(by) + ').'); });
      };
      p.querySelectorAll('[data-cl]').forEach(function (b) { b.onclick = function () { clean([b.dataset.cl], b); }; });
      var ca = p.querySelector('#ix-clall'); if (ca) ca.onclick = function () { clean(cans.map(function (c) { return c[0]; }), ca); };
      var vb = p.querySelector('#ix-vbk');
      vb.onclick = function () {
        var box = p.querySelector('#ix-vres'); vb.disabled = true; box.innerHTML = spinRow('Testing…');
        api('health_verify', {}).then(function (j) {
          vb.disabled = false;
          if (!j.checks) { box.innerHTML = '<p class="ix-err">' + esc(j.error || 'The test could not run.') + '</p>'; return; }
          var wrong = j.checks.some(function (c) { return !c.ok; });
          box.innerHTML = '<div class="ix-status"><span class="' + (wrong ? '">!' : 'ix-ok">✓') + '</span><span><b>' + (wrong ? 'Something did not check out.' : 'Your backups work.') + '</b></span></div>' +
            '<ul class="ix-ul">' + j.checks.map(function (c) { return '<li>' + (c.ok ? '✓ ' : '✗ ') + esc(c.name) + (c.note ? ' <small>(' + esc(c.note) + ')</small>' : '') + '</li>'; }).join('') + '</ul>';
        }).catch(function () { vb.disabled = false; box.innerHTML = '<p class="ix-err">The test could not run.</p>'; });
      };
      p.querySelector('#ix-upf').onsubmit = function (e) { e.preventDefault(); api('health_update', { url: p.querySelector('#ix-upurl').value }).then(function (j) { if (j.ok) load(); else toast(j.error || 'That address could not be saved.', true); }, function () { toast("Can't reach the server.", true); }); };
    };
    load();
  }
