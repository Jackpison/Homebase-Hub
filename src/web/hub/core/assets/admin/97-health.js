  /* ---------- Health (Settings > Health): Overview, Server Check ---------- */
  /* (1.77.1) the six boxes (the Domains one became PHP in 1.78.0): a coloured tile with an icon, a status dot, the number big, and a line under it */
  var HC_ICON = { 'Last Login': [ICON.out, '#3b82f6'], 'Security': [ICON.shield || ICON.lock, '#22c55e'], 'Version': [ICON.upload, '#14b8a6'], 'Schedule': [ICON.clock, '#3b82f6'], 'Last Backup': [ICON.box, '#f97316'], 'PHP': [ICON.server, '#a855f7'], 'Disk Used': [ICON.grid, '#0ea5e9'], 'PHP Errors': [ICON.warn, '#f43f5e'] };
  function hCard(label, val, sub, cls, go) {
    var ic = HC_ICON[label] || [ICON.pulse, '#888'];
    return '<' + (go ? 'button type="button" data-go="' + go + '"' : 'div') + ' class="ix-hc ' + (cls || '') + '"><span class="ix-hc-i" style="background:' + ic[1] + '">' + svg(ic[0]) + '</span>' +
      '<span class="ix-hc-t"><small>' + label + '</small><b>' + val + '</b><span>' + sub + '</span></span><i class="ix-hc-d" aria-hidden="true"></i></' + (go ? 'button' : 'div') + '>';
  }
  /* Settings > Health: Overview, Server Check */
  function health(sub) { go(sub || 'health'); }
  function pHealth(p) {
    p.innerHTML = '<div class="ix-row"><span class="ix-spin" aria-hidden="true"><i></i><i></i><i></i></span><span>Checking…</span></div>';
    api('health').then(function (h) {
      if (!h.ok) { p.innerHTML = '<p class="ix-err">' + esc(h.error || 'Could not load.') + '</p>'; return; }
      var cronAgo = h.cron ? (Date.now() / 1000 - h.cron) : null, cronOk = cronAgo !== null && cronAgo < 1800;
      var errLines = h.logs.reduce(function (n, l) { return n + l.lines.length; }, 0);
      var maxB = Math.max.apply(null, h.sizes.map(function (x) { return x.bytes; }).concat([1]));
      var up = h.update || {};
      var slowRows = ((h.speed || {}).rows || []).filter(function (x) { return x.ms > 150 || x.bytes > 1500000; });
      var openLogs = h.logs.filter(function (l) { return l.public === true; });
      /* (1.80.8) "Needs a Look": each warning says what the button will do; nothing changes until it is pressed (Clear Logs asks for a hold) */
      var clearable = h.logs.filter(function (l) { return l.clear && l.size; });
      var fixes = [];
      if (errLines || openLogs.length) fixes.push(['warn', errLines + ' PHP error line' + (errLines === 1 ? '' : 's') + (openLogs.length ? ', and a log can be read by anyone' : ''), clearable.length ? 'Clears ' + clearable.length + ' error log file' + (clearable.length > 1 ? 's' : '') + ' (hold the button).' : 'Open the lists below to read them.', clearable.length ? '<button type="button" data-hold class="ix-btn pri" data-fixlogs="1">Clear Logs</button>' : '']);
      if (!h.backup.last || (h.backup.every && (Date.now() / 1000 - h.backup.last) / 86400 >= h.backup.every)) fixes.push(['warn', h.backup.last ? 'A backup is due' : 'No backup yet', 'Opens Backup & Restore so you can download one.', '<button type="button" class="ix-btn pri" data-go="backup">Back Up Now</button>']);
      if (h.cron && !cronOk) fixes.push(['warn', 'The schedule stopped', 'Opens Telegram, where the cron job is set up. Nothing changes yet.', '<button type="button" class="ix-btn pri" data-go="telegram">Open Telegram</button>']);
      if (h.leftovers.length) fixes.push(['warn', h.leftovers.length + ' leftover' + (h.leftovers.length > 1 ? 's' : '') + ' from an earlier update', 'Opens Cleanup, which lists what can go.', '<button type="button" class="ix-btn pri" data-go="cleanup">Open Cleanup</button>']);
      /* (1.86.3) three parts like Security: Needs a Look (one box of rows), At a Glance (the six tiles) and Details (one box of the five lists) */
      var fixHtml = '<div class="ix-sect">Needs a Look<span class="ix-secp ix-pill ' + (fixes.length ? 'warn">' + fixes.length + ' to Do' : 'good">All Fine') + '</span></div><div class="ix-autob ix-secb">' +
        (fixes.length ? fixes.map(function (x) { return rowCard({ cls: 'ix-hfix warn', ic: ICON.warn, title: esc(x[1]), desc: esc(x[2]), act: x[3] }); }).join('')
          : rowCard({ cls: 'ix-hfix good', ic: ICON.check, title: 'Nothing Needs a Look', desc: 'Backups, schedule, errors and updates are all fine.' })) + '</div>' +
        '<div class="ix-sect">At a Glance</div>';
      var accI = function (ic, c) { return '<span class="ix-rc-i ix-acci" style="--sc:' + c + '" aria-hidden="true">' + svg(ic) + '</span>'; };
      p.innerHTML = fixHtml + '<div class="ix-hcards six">' +
          hCard('Version', esc(h.version), up.newer ? '<a href="' + esc(up.link || '#') + '" target="_blank" rel="noopener">' + esc(up.version) + ' is available</a>' : (h.leftovers.length ? h.leftovers.length + ' update problem' + (h.leftovers.length > 1 ? 's' : '') : 'Files match'), up.newer || h.leftovers.length ? 'warn' : 'good') +
          hCard('Schedule', cronOk ? 'Running' : h.cron ? 'Stopped' : 'Not Set Up', h.cron ? 'Last run ' + esc(ago(h.cron)) : 'Add the cron job (Settings › Telegram)', cronOk ? 'good' : 'warn', 'telegram') +
          hCard('Last Backup', h.backup.last ? esc(ago(h.backup.last)) : 'Never', (h.backup.encrypted ? '🔒 Encrypted' : 'Not Encrypted') + (h.backup.tgEvery ? ', Telegram on' : ''), !h.backup.last || (h.backup.every && (Date.now() / 1000 - h.backup.last) / 86400 >= h.backup.every) ? 'warn' : 'good', 'backup') +
          hCard('PHP', esc(h.php), esc(h.server), '', 'check') +
          hCard('Disk Used', esc(size(h.total)), 'Your pages, pictures, icons and backups', '') +   /* (1.65.2) no "free on the server": on shared hosting that is the whole disk, not what you may use */
          hCard('PHP Errors', errLines ? errLines + ' lines' : 'None', openLogs.length ? 'A log is publicly readable' : h.logs.length ? h.logs.length + ' log file' + (h.logs.length > 1 ? 's' : '') : 'No error_log files', errLines || openLogs.length ? 'warn' : 'good') +
        '</div><div class="ix-sect">Details</div><div class="ix-autob ix-secb ix-accbox">' +
        '<details class="ix-acc"' + (h.leftovers.length || up.newer ? ' open' : '') + '><summary>' + accI(ICON.upload, '#14b8a6') + '<span>Updates</span><small>Version ' + esc(h.version) + (up.newer ? ', ' + esc(up.version) + ' available' : '') + '</small></summary><div class="ix-accb">' +
          (h.leftovers.length ? '<p><b>Left from an earlier update:</b></p><ul class="ix-ul">' + h.leftovers.map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>' : '<div class="ix-status"><span class="ix-ok">✓</span><span>Every page uses this version, and nothing old is left behind.</span></div>') +
          (up.newer ? '<div class="ix-status"><span>!</span><span><b>Version ' + esc(up.version) + ' is available.</b> ' + esc(up.notes || '') + (up.link ? ' <a href="' + esc(up.link) + '" target="_blank" rel="noopener">Get It</a>' : '') + '</span></div>' : '') +
          '<p>Updates come as zip files. If you publish your copy somewhere, an update address (a JSON file with <code>{"version": "1.18.0", "notes": "…", "url": "…"}</code>) lets this page tell you when a newer version is out.</p>' +
          '<form class="ix-row" id="ix-upf"><input type="text" id="ix-upurl" placeholder="https://…/version.json (optional)" value="' + esc(up.url || '') + '" style="flex:1;min-width:220px"><button class="ix-btn">Save and Check</button></form>' +
          (up.err ? '<p class="ix-err">' + esc(up.err) + '</p>' : up.at ? '<p class="ix-note">Checked ' + esc(ago(up.at)) + '.</p>' : '') + '</div></details>' +
        '<details class="ix-acc"><summary>' + accI(ICON.grid, '#0ea5e9') + '<span>Disk Use</span><small>' + esc(size(h.total)) + ' in total</small></summary><div class="ix-accb">' +
          h.sizes.map(function (x) { return '<div class="ix-hrow"><span>' + esc(x.name) + '</span><span class="ix-hbar"><i style="width:' + Math.max(1, x.bytes / maxB * 100) + '%"></i></span><b>' + esc(size(x.bytes)) + '</b><small>' + x.files + ' files</small></div>'; }).join('') + '</div></details>' +
        '<details class="ix-acc"' + (slowRows.length ? ' open' : '') + '><summary>' + accI(ICON.pulse, '#22c55e') + '<span>Speed</span><small>' + (slowRows.length ? slowRows.length + ' slow to read' : 'Saved Data Reads Quickly') + '</small></summary><div class="ix-accb">' +
          (h.speed.rows || []).map(function (x) { return '<div class="ix-hrow"><span>' + esc(x.name) + '</span><span></span><b>' + (x.bytes ? x.ms + ' ms' : '—') + '</b><small>' + (x.bytes ? esc(size(x.bytes)) : 'no data yet') + '</small></div>'; }).join('') +
          '<div class="ix-hrow"><span>This check took</span><span></span><b>' + h.speed.request_ms + ' ms</b><small>on the server</small></div>' +
          '<div class="ix-hrow"><span>PHP Code Cache (OPcache)</span><span></span><b>' + (h.speed.opcache ? 'On' : 'Off') + '</b><small>' + (h.speed.opcache ? 'pages start faster' : 'ask your host to turn it on: it makes every page start faster') + '</small></div>' +
          '<p class="ix-note">Slow page? Fast data here means the wait is your connection or host.</p></div></details>' +
        '<details class="ix-acc"><summary>' + accI(ICON.box, '#f97316') + '<span>Backups</span><small>Last full backup ' + (h.backup.last ? esc(when(h.backup.last)) : 'never') + '</small></summary><div class="ix-accb">' +
          '<div class="ix-hrow"><span>Last Full Backup</span><span></span><b>' + (h.backup.last ? esc(when(h.backup.last)) : 'Never') + '</b><small>' + (h.backup.every ? 'reminder every ' + h.backup.every + ' days' : 'no reminder') + '</small></div>' +
          '<div class="ix-hrow"><span>Telegram Backups</span><span></span><b>' + (h.backup.telegram ? esc(when(h.backup.telegram)) : 'None Sent') + '</b><small>' + (h.backup.tgEvery ? 'every ' + h.backup.tgEvery + ' days' : 'off') + '</small></div>' +
          '<div class="ix-hrow"><span>Encryption</span><span></span><b>' + (h.backup.encrypted ? '🔒 On' : 'Off') + '</b><small>Backup › Encryption</small></div>' +
          Object.keys(h.versions).map(function (k) { var v = h.versions[k]; return '<div class="ix-hrow"><span>Earlier versions: ' + (NAMES[k] || k) + '</span><span></span><b>' + v.count + '</b><small>' + esc(size(v.bytes)) + '</small></div>'; }).join('') +
          '<div class="ix-row" style="margin-top:10px"><button type="button" class="ix-btn" id="ix-vbk">Test a Restore</button><span class="ix-note" style="margin:0">Makes a backup, opens it again and checks it, without changing anything.</span></div><div id="ix-vres"></div></div></details>' +
        '<details class="ix-acc"' + (errLines || openLogs.length ? ' open' : '') + '><summary>' + accI(ICON.warn, '#f43f5e') + '<span>PHP Errors</span><small>' + (openLogs.length ? 'A log is publicly readable' : errLines ? 'From your host\'s error_log files, newest last' : 'No Errors Logged') + '</small></summary><div class="ix-accb">' +
          (h.logs.length ? h.logs.map(function (l) {
            return (l.public === true ? '<div class="ix-status"><span>!</span><span><b>' + esc(l.file) + ' can be opened by anyone on the internet.</b> Error logs can show file paths. Add this to the <code>.htaccess</code> in your site\'s main folder: <code>&lt;FilesMatch "^error_log(\\.[0-9]+)?$"&gt; Require all denied &lt;/FilesMatch&gt;</code></span></div>' : '') + '<div class="ix-log"><div class="ix-row" style="justify-content:space-between"><b>' + esc(l.file) + '</b><span class="ix-note" style="margin:0">' + esc(size(l.size)) + ', changed ' + esc(ago(l.at)) + '</span>' +
              (l.clear && l.size ? '<button type="button" data-hold class="ix-btn" data-clr="' + esc(l.file) + '">Clear</button>' : '') + '</div><pre>' + (l.lines.length ? esc(l.lines.slice(-40).join('\n')) : '(empty)') + '</pre></div>'; }).join('')
            : '<p>No error_log files were found. That is good news.</p>') + '</div></details></div>' +
        '<p class="ix-note">PHP version, limits and extensions, and whether your hosting can reach other websites: <button type="button" class="ix-linkbtn" style="padding:0" data-go="check">Server Check</button>.</p>';
      if (window.HUB && HUB.countUp) HUB.countUp([].filter.call(p.querySelectorAll('.ix-hcards .ix-hc b'), function (b) { return /^(Disk Used|PHP Errors)$/.test(b.parentNode.querySelector('small').textContent); }));   // (1.65.0) these numbers roll up; the version never does
      var fl = p.querySelector('[data-fixlogs]'); if (fl) fl.onclick = function () {
        fl.disabled = true;
        clearable.reduce(function (pr, l) { return pr.then(function () { return api('health_log_clear', { file: l.file }); }); }, Promise.resolve()).then(function () { toast('Error logs cleared.'); pHealth(p); }, function () { fl.disabled = false; toast("Can't reach the server.", true); });
      };
      p.querySelectorAll('[data-clr]').forEach(function (b) { b.onclick = function () {
        api('health_log_clear', { file: b.dataset.clr }).then(function (j) { if (j.ok) { toast('Log cleared.'); pHealth(p); } else toast(j.error); });
      }; });
      var vb = p.querySelector('#ix-vbk');
      if (vb) vb.onclick = function () {
        var box = p.querySelector('#ix-vres'); vb.disabled = true; box.innerHTML = '<div class="ix-row"><span class="ix-spin" aria-hidden="true"><i></i><i></i><i></i></span><span>Testing…</span></div>';
        api('health_verify', {}).then(function (j) {
          vb.disabled = false;
          if (!j.ok) { box.innerHTML = '<p class="ix-err">' + esc(j.error || 'The test could not run.') + '</p>'; return; }
          box.innerHTML = '<div class="ix-status"><span class="' + (j.ok && !j.checks.some(function (c) { return !c.ok; }) ? 'ix-ok">✓' : '">!') + '</span><span><b>' + (j.checks.some(function (c) { return !c.ok; }) ? 'Something did not check out.' : 'Your backups work.') + '</b></span></div>' +
            '<ul class="ix-ul">' + j.checks.map(function (c) { return '<li>' + (c.ok ? '✓ ' : '✗ ') + esc(c.name) + (c.note ? ' <small>(' + esc(c.note) + ')</small>' : '') + '</li>'; }).join('') + '</ul>';
        }).catch(function () { vb.disabled = false; box.innerHTML = '<p class="ix-err">The test could not run.</p>'; });
      };
      p.querySelectorAll('[data-go]').forEach(function (b) { b.onclick = function () {
        var g = b.dataset.go;
        go(g);
      }; });
      p.querySelector('#ix-upf').onsubmit = function (e) { e.preventDefault(); api('health_update', { url: p.querySelector('#ix-upurl').value }).then(function (j) { if (j.ok) pHealth(p); }); };
    });
  }
  /* ---------- Health > Cleanup (1.79.0): what the site has piled up, each kind with its size and its own Hold-to-Clean button ---------- */
  var CLEAN = [
    ['versions', 'Earlier Versions', ICON.clock, '#f97316', function (k) { return 'The undo history of Links, Info, Cards, Tasks and Home. The newest ' + k + ' of each page stay.'; }],
    ['photos', 'Unused Start Page Photos', ICON.image, '#0ea5e9', function () { return 'Downloaded background photos that nothing uses any more. Your own uploads are never touched.'; }],
    ['sessions', 'Old Logins', ICON.key, '#a855f7', function () { return 'Login files of browsers whose login ran out long ago. Anyone logged in now stays logged in.'; }],
    ['logs', 'Error Logs', ICON.warn, '#ef4444', function () { return 'The error_log files your host wrote inside the site folder. They are emptied, not deleted.'; }]];
  function pCleanup(p) {
    p.innerHTML = spinRow('Looking for things to clean…');
    var draw = function (j) {
      var total = 0, n = 0;
      CLEAN.forEach(function (c) { var i = j.items[c[0]] || { count: 0, bytes: 0 }; total += i.bytes; n += i.count; });
      p.innerHTML = '<div class="ix-sect">Cleanup<span class="ix-secp ix-pill ' + (n ? 'warn">' + esc(size(total)) + ' to Clean' : 'good">Tidy') + '</span></div>' +
        '<p class="ix-sectd">' + (n ? size(total) + ' in ' + n + (n === 1 ? ' file' : ' files') + ' can go. Nothing you made is touched: pages, files, icons and settings stay as they are.' : 'Nothing to clean. The site is tidy.') + '</p>' +
        '<div class="ix-rcl">' + CLEAN.map(function (c) {
          var i = j.items[c[0]] || { count: 0, bytes: 0 };
          return rowCard({ id: 'ix-cl-' + c[0], ic: c[2], color: c[3], title: c[1], desc: c[4](j.keep) + ' <b>' + (i.count ? size(i.bytes) + ', ' + i.count + (i.count === 1 ? ' file' : ' files') : 'Nothing to clean') + '</b>',
            act: '<button type="button" class="ix-btn danger" data-hold data-cl="' + c[0] + '"' + (i.count ? '' : ' disabled') + '>' + (c[0] === 'logs' ? 'Hold to Empty' : 'Hold to Clean') + '</button>' });
        }).join('') + '</div>';
      p.querySelectorAll('[data-cl]').forEach(function (b) {
        b.onclick = function () {
          b.disabled = true;
          api('cleanup_run', { kind: b.dataset.cl }).then(function (r) {
            if (!r.ok) { toast(r.error || 'Could not clean.', true); b.disabled = false; return; }
            toast('Cleaned ' + r.count + (r.count === 1 ? ' file' : ' files') + ' (' + size(r.bytes) + ').'); draw(r);
          }, function () { toast("Can't reach the server.", true); b.disabled = false; });
        };
      });
    };
    api('cleanup').then(function (j) { if (!j || !j.ok) { p.innerHTML = '<p class="ix-err">' + esc((j && j.error) || 'Could not load.') + '</p>'; return; } draw(j); }, function () { p.innerHTML = '<p class="ix-err">Can\'t reach the server.</p>'; });
  }
