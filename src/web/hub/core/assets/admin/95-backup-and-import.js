  /* --- Backup --- */
  var NAMES = { links: 'Links', info: 'Info', cards: 'Cards', tasks: 'Tasks', files: 'Files', home: 'Home', settings: 'Settings', telegram: 'Telegram and Notifications', tools: 'Tools Presets' };
  function size(n) { return n >= 1073741824 ? (n / 1073741824).toFixed(1) + ' GB' : n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; }   // (1.61.6) GB from 1 GB up
  function openBackup() { go('backup'); }
  /* "3 days ago", "2 hours ago", "just now" */
  function ago(t) {
    var d = Date.now() / 1000 - t;
    if (d < 90) return 'just now';
    if (d < 5400) return Math.round(d / 60) + ' minutes ago';
    if (d < 129600) return Math.round(d / 3600) + ' hours ago';
    var n = Math.round(d / 86400); return n === 1 ? '1 day ago' : n + ' days ago';
  }
  /* Export Data: the page's data is read through the API; the CSV or JSON file is made here in the browser */
  function csvCell(v) { v = String(v == null ? '' : v); return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
  function scalars(o) {
    var r = {}; Object.keys(o || {}).forEach(function (k) {
      var v = o[k];
      if (v === null || v === undefined) r[k] = '';
      else if (Array.isArray(v)) { if (v.every(function (x) { return typeof x !== 'object'; })) r[k] = v.join('; '); }
      else if (typeof v !== 'object') r[k] = typeof v === 'string' && v.length > 2000 ? '' : v;   // pictures stored inside a record are not spreadsheet material
    }); return r;
  }
  function exportRows(app, data) {
    var rows = [], locked = 0;
    if (app === 'links') (data.tabs || []).forEach(function (t) {
      if (typeof t.enc === 'string') { locked++; return; }
      (t.categories || []).forEach(function (c) { (c.links || []).forEach(function (l) { if (!l.divider) rows.push(Object.assign({ tab: t.title || '', category: c.title || c.name || '' }, scalars(l))); }); });
    });
    else if (app === 'cards') (data.cards || []).forEach(function (c) { rows.push(scalars(c)); });
    else (data.tasks || []).forEach(function (t) { var r = scalars(t); if (t.repeat) { r.repeat_every = t.repeat.n; r.repeat_unit = t.repeat.unit; } rows.push(r); });
    return { rows: rows, locked: locked };
  }
  function download(name, mime, text, bom) {
    var a = document.createElement('a'), u = URL.createObjectURL(new Blob([bom ? '\ufeff' : '', text], { type: mime }));
    a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 4000);
  }
  /* ---------- (1.72.0) the Import Center (Backup & Restore › Bring In and Take Out) ----------
     importer.js reads the file here in the browser; the list shows what was found (all ticked, past calendar events not); Add hands what
     is ticked to the page it goes to (sessionStorage "hub-import", read once by HUB.importTake), which adds it with its own save and
     offers Undo. Info gets one new tab of at most 12 boxes, Links one new tab with a category per folder or tag. */
  var impP = null;
  function importer() {
    if (window.HubImport) return Promise.resolve(window.HubImport);
    return impP || (impP = new Promise(function (ok, fail) {
      var me = document.querySelector('script[src*="shell.js"]'), ver = me ? ((/\?v=[^&#]+/.exec(me.src) || [''])[0]) : '';
      var sc = document.createElement('script'); sc.src = ASSETS + 'importer.js' + ver;
      sc.onload = function () { if (window.HubImport) ok(window.HubImport); else { impP = null; fail(); } }; sc.onerror = function () { impP = null; fail(); };
      document.head.appendChild(sc);
    }));
  }
  var IMP_PAGE = { tasks: ['Tasks', 'web/tasks/', 'tasks'], info: ['Info', 'web/info/', 'notes'], links: ['Links', 'web/links/', 'links'], cards: ['Cards', 'web/cards/', 'cards'] };
  var IMP_FIELD = { bank: 'Bank', name: 'Card Name', network: 'Network', variant: 'Variant', kind: 'Credit or Debit', type: 'Fee Type', limit: 'Limit', fee: 'Annual Fee', expiry: 'Expiry', owner: 'Holder', remark: 'Remark' };
  /* notes into the boxes of one tab: a box per note when there are 12 or fewer; else a box per folder or label (the notes in it under headings) */
  function packBoxes(notes) {
    if (notes.length <= 12) return notes.map(function (n) { return { title: n.title, notes: n.notes }; });
    var groups = [], by = {};
    notes.forEach(function (n) { var g = n.group || 'Notes'; if (!by[g]) { by[g] = []; groups.push(g); } by[g].push(n); });
    groups.sort(function (a, b) { return by[b].length - by[a].length; });
    if (groups.length > 12) { var rest = [].concat.apply([], groups.slice(11).map(function (g) { return by[g]; })); groups = groups.slice(0, 11).concat(['More']); by.More = rest; }
    if (groups.length === 1) {   // one big group: share it out over 12 boxes, in order
      var per = Math.ceil(notes.length / 12); groups = []; by = {};
      for (var i = 0; i < notes.length; i += per) { var nm = 'Notes ' + (i + 1) + '–' + Math.min(notes.length, i + per); groups.push(nm); by[nm] = notes.slice(i, i + per); }
    }
    return groups.map(function (g) { return { title: g.slice(0, 80), notes: by[g].map(function (n) { return '### ' + n.title + (n.notes ? '\n\n' + n.notes : ''); }).join('\n\n---\n\n') }; });
  }
  function bindImport(p) {
    var inp = p.querySelector('#ix-imfile'), drop = p.querySelector('#ix-imdrop'), res = p.querySelector('#ix-imres'); if (!inp) return;
    var cur = null, on = [];
    var take = function (files) {
      if (!files || !files.length) return;
      var one = files.length === 1 ? files[0] : null, rs = p.querySelector('#ix-rst'); rs.hidden = true; rs.innerHTML = '';
      if (one && /\.gz$/i.test(one.name)) { p.__pickFile(one); return; }
      if (one && /\.json$/i.test(one.name)) {   // a backup, or a note out of Google Keep: what is inside says which
        one.text().then(function (t) { var j = null; try { j = JSON.parse(t); } catch (e) {} if (j && (j.format === 'site-backup-encrypted' || Object.keys(backupParts(j)).length)) p.__pickFile(one); else read(files); }, function () { read(files); });
        return;
      }
      read(files);
    };
    var read = function (files) {
      res.innerHTML = spinRow('Reading ' + esc(files.length === 1 ? files[0].name : files.length + ' files') + '…'); res.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      importer().then(function (H) { return H.read(files); }).then(function (r) { cur = r; on = r.items ? r.items.map(function (x) { return !x.past; }) : []; draw(); },
        function () { res.innerHTML = '<p class="ix-err">The importer could not load. Reload the page and try again.</p>'; });
    };
    inp.onchange = function () { var fl = [].slice.call(inp.files || []); inp.value = ''; take(fl); };   // a copy: clearing the box empties its list
    drop.addEventListener('dragover', function (e) { e.preventDefault(); drop.classList.add('over'); });
    drop.addEventListener('dragleave', function () { drop.classList.remove('over'); });
    drop.addEventListener('drop', function (e) { e.preventDefault(); drop.classList.remove('over'); take([].slice.call((e.dataTransfer && e.dataTransfer.files) || [])); });
    var line = function (r, x) {
      if (r.to === 'tasks') return [x.name, [x.due + (x.time ? ' ' + x.time : ''), x.repeat && x.repeat.unit !== 'none' ? 'repeats' : '', x.past ? 'already past' : ''].filter(Boolean).join(' · ')];
      if (r.to === 'info') return [x.title, (x.group && x.group !== 'Notes' ? x.group + ' · ' : '') + (x.notes || '').replace(/\s+/g, ' ').slice(0, 90)];
      if (r.to === 'links') return [x.title, x.group + ' · ' + x.url];
      return [[x.bank, x.name].filter(Boolean).join(' '), [x.network, x.owner, x.expiry].filter(Boolean).join(' · ')];
    };
    function draw() {
      var r = cur; if (!r) return;
      if (r.error) { res.innerHTML = '<p class="ix-err">' + esc(r.error) + '</p>'; return; }
      if (!r.items.length) { res.innerHTML = '<p class="ix-err">Nothing to import was found in this file.</p>'; return; }
      var pg = IMP_PAGE[r.to], shown = r.items.slice(0, 500);
      var map = r.to === 'cards' ? '<div class="ix-immap">' + window.HubImport.FIELDS.map(function (f) {
        return '<label>' + IMP_FIELD[f] + '<select data-f="' + f + '"><option value="">(none)</option>' + r.head.map(function (h) { return '<option' + (r.map[f] === h ? ' selected' : '') + '>' + esc(h) + '</option>'; }).join('') + '</select></label>'; }).join('') + '</div>' : '';
      res.innerHTML = '<div class="ix-status"><span class="ix-ok">✓</span><span><b>' + esc(r.label) + '</b>: ' + r.items.length + ' ' + pg[2] + ' found. They go to <b>' + pg[0] + '</b>' +
          (r.to === 'info' ? ', as a new tab' : r.to === 'links' ? ', as a new tab with a category per folder or tag' : '') + '. What is already there is not added twice.</span></div>' + map +
        '<div class="ix-imtools"><button type="button" class="ix-linkbtn" data-imall="1">Tick All</button><button type="button" class="ix-linkbtn" data-imall="0">Untick All</button><span class="ix-mu" id="ix-imn"></span></div>' +
        '<div class="ix-imlist">' + shown.map(function (x, i) { var l = line(r, x); return '<label class="ix-imrow"><input type="checkbox" data-i="' + i + '"' + (on[i] ? ' checked' : '') + '><span><b>' + esc(l[0] || '(no name)') + '</b><small>' + esc(l[1] || '') + '</small></span></label>'; }).join('') +
          (r.items.length > 500 ? '<p class="ix-note">The first 500 are listed; the other ' + (r.items.length - 500) + ' are added too.</p>' : '') + '</div>' +
        '<p class="ix-err" id="ix-imerr"></p><div class="ix-row"><button type="button" class="ix-btn pri" id="ix-imgo">' + svg(ICON.upload) + 'Add to ' + pg[0] + '</button></div>';
      var count = function () { var n = on.filter(Boolean).length + Math.max(0, r.items.length - 500); res.querySelector('#ix-imn').textContent = n + ' of ' + r.items.length + ' ticked'; };
      count();
      res.querySelectorAll('[data-i]').forEach(function (c) { c.onchange = function () { on[+c.dataset.i] = c.checked; count(); }; });
      res.querySelectorAll('[data-imall]').forEach(function (b) { b.onclick = function () { var v = b.dataset.imall === '1'; on = on.map(function () { return v; }); res.querySelectorAll('[data-i]').forEach(function (c) { c.checked = v; }); count(); }; });
      res.querySelectorAll('[data-f]').forEach(function (sel) { sel.onchange = function () {   // Cards: another column for this field, and the list is read again
        r.map[sel.dataset.f] = sel.value; r.items = window.HubImport.cards(r.csv, r.map); on = r.items.map(function () { return true; }); draw(); }; });
      res.querySelector('#ix-imgo').onclick = function () {
        var pick = r.items.filter(function (x, i) { return i >= 500 || on[i]; });
        if (!pick.length) { res.querySelector('#ix-imerr').textContent = 'Tick at least one.'; return; }
        var out = { to: r.to, src: r.label };
        if (r.to === 'info') { out.tab = ('From ' + r.label).slice(0, 40); out.boxes = packBoxes(pick); }
        else if (r.to === 'links') {
          var cats = [], by = {}; pick.forEach(function (l) { var g = l.group || 'Links'; if (!by[g]) { by[g] = { title: g, links: [] }; cats.push(by[g]); } by[g].links.push({ title: l.title, url: l.url }); });
          out.tab = ('From ' + r.label).slice(0, 40); out.cats = cats;
        } else out.items = pick;
        var raw = JSON.stringify(out);
        if (raw.length > 1800000) { res.querySelector('#ix-imerr').textContent = 'That is too much for one go (' + Math.round(raw.length / 1e6 * 10) / 10 + ' MB of text). Untick some and add the rest after.'; return; }
        try { sessionStorage.setItem('hub-import', raw); } catch (e) { res.querySelector('#ix-imerr').textContent = 'This browser could not hold that much. Untick some and add the rest after.'; return; }
        location.href = ROOT + pg[1] + '#hub-import';
      };
    }
  }
  function bindExport(p) {
    if (p.__xb) return; p.__xb = true;
    p.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-export]'); if (!b) return;
      var app = b.dataset.export, fmt = b.dataset.fmt, st = document.getElementById('ix-xs'); b.disabled = true; if (st) st.textContent = 'Reading your ' + app + '…';
      api('export&app=' + app).then(function (j) {
        if (!(app === 'cards' && j && j.ok && j.data && typeof j.data.enc === 'string')) return j;
        if (st) st.textContent = 'Opening your locked cards…';   // locked in the browser (1.61.0): opened here with your passphrase, never on the server
        return window.HubSite.openJson(j.data.enc).then(function (d) { j.data = d; return j; }, function (e) { return { ok: false, error: e && e.code === 'cancel' ? 'Not exported: Cards are locked and need your passphrase.' : 'Your cards could not be unlocked, so nothing was exported.' }; });
      }).then(function (j) {
        b.disabled = false;
        if (!j || !j.ok) { if (st) st.textContent = (j && j.error) || 'Could not read the data.'; return; }
        var day = new Date().toISOString().slice(0, 10), r = exportRows(app, j.data);
        if (fmt === 'html') {   // (1.61.0) the bookmark file other browsers import, made here
          var pv = document.getElementById('ix-bmpriv'), all = j.data.tabs || [], lk = all.filter(function (t) { return typeof t.enc === 'string'; }).length;
          var pick = all.filter(function (t) { return typeof t.enc !== 'string' && (pv && pv.checked || !t.private); });
          var cnt = pick.reduce(function (a, t) { return a + (t.categories || []).reduce(function (b, c) { return b + (c.links || []).filter(function (l) { return !l.divider; }).length; }, 0); }, 0);
          if (!cnt) { if (st) st.textContent = 'There is nothing to export yet' + (lk ? ' (encrypted tabs stay locked).' : '.'); return; }
          download('bookmarks-' + day + '.html', 'text/html', window.HUB.bookmarksHtml(pick, (j.data.settings && j.data.settings.title) || 'Bookmarks'));
          if (st) st.textContent = 'Saved bookmarks-' + day + '.html with ' + cnt + (cnt === 1 ? ' bookmark.' : ' bookmarks.') + (lk ? ' ' + lk + (lk === 1 ? ' encrypted tab was' : ' encrypted tabs were') + ' left out.' : ''); return;
        }
        if (fmt === 'json') { download(app + '-' + day + '.json', 'application/json', JSON.stringify(j.data, null, 2)); if (st) st.textContent = 'Saved ' + app + '-' + day + '.json.'; return; }
        var cols = []; r.rows.forEach(function (x) { Object.keys(x).forEach(function (k) { if (cols.indexOf(k) < 0) cols.push(k); }); });
        if (!r.rows.length) { if (st) st.textContent = 'There is nothing to export yet' + (r.locked ? ' (only encrypted tabs, which stay locked).' : '.'); return; }
        download(app + '-' + day + '.csv', 'text/csv', [cols.map(csvCell).join(',')].concat(r.rows.map(function (x) { return cols.map(function (k) { return csvCell(x[k]); }).join(','); })).join('\r\n'), true);
        if (st) st.textContent = 'Saved ' + app + '-' + day + '.csv with ' + r.rows.length + (r.rows.length === 1 ? ' row.' : ' rows.') + (r.locked ? ' ' + r.locked + (r.locked === 1 ? ' encrypted tab was' : ' encrypted tabs were') + ' left out.' : '');
      }, function () { b.disabled = false; if (st) st.textContent = 'Can\'t reach the server.'; });
    });
  }
  /* ---------- Cloud Backup (1.77.0): an encrypted copy sent to a WebDAV folder (Nextcloud, ownCloud, a NAS, a Storage Box) or (1.79.5) to an S3 bucket; Restore From Cloud brings one back ---------- */
  var clOpen = false;   // (1.79.6) the Cloud Backup card starts folded; Expand opens it, and it stays as you left it after a save
  /* (1.89.0) one place copies go to: a tile, its name and state, one line, and its own controls */
  function placeCard(ic, k, title, pill, cls, desc, act) {
    return '<div class="ix-bkw"><div class="ix-bkw-h"><span class="ix-rc-i" style="--sc:' + k + '">' + svg(ic) + '</span><b>' + title + '</b><span class="ix-pill ' + cls + '">' + pill + '</span></div><p>' + desc + '</p><div class="ix-bkw-a">' + act + '</div></div>';
  }
  function cloudCard(c, enc) {
    if (!c || !c.ok) return '';
    var every = [[1, 'Daily'], [3, 'Every 3 Days'], [7, 'Weekly']], keeps = [7, 14, 30, 60, 90], s3 = c.type === 's3';
    var set = !!(c.url && c.user && c.hasPass), evLabel = (every.filter(function (e) { return e[0] === c.every; })[0] || every[0])[1], host = String(c.url || '').replace(/^https?:\/\//, '').replace(/\/+$/, '');
    // folded: one line says where it goes and how often; opened and set up: the same facts as a short list with Edit; not set up yet: the form itself
    var line = set ? (s3 ? 'S3 bucket ' + (c.bucket || host) : 'WebDAV ' + host) + ', keeps ' + c.keep + '. ' + (c.last ? 'Last copy ' + ago(c.last) + (c.tested === 'ok' ? ', tested' : '') + '.' : 'No copy sent yet.')
      : 'A locked copy in a WebDAV folder or an S3 bucket, sent by itself.';
    var kv = function (k, v) { return '<dt>' + k + '</dt><dd>' + esc(v) + '</dd>'; };
    var sum = set ? '<dl class="ix-clsum">' + kv('Send To', s3 ? 'S3 Bucket' : 'WebDAV') + kv('Address', host) + (s3 ? kv('Bucket', (c.bucket || '') + (c.region ? ' (' + c.region + ')' : '')) : '') + kv('Folder', c.dir || '') + kv('Copy', evLabel + ', keep ' + c.keep + ' copies') + kv('Schedule', c.on ? 'On' : 'Off') + '</dl>' : '';
    var status = c.error ? '<p class="ix-note"><span class="ix-err">Last problem: ' + esc(c.error) + '</span></p>'
      : c.last ? '<p class="ix-note">Last copy: ' + esc(when(c.last)) + ' · ' + esc(c.lastName) + ' (' + Math.max(1, Math.round(c.lastSize / 1024)) + ' KB).' + (c.note ? ' ' + esc(c.note) : '') + '</p>' +
        (c.testNote ? '<div class="ix-checks" id="ix-cltested">' + checkRow(c.tested === 'ok' ? 'ok' : 'warn', c.tested === 'ok' ? '✓' : '!', c.tested === 'ok' ? 'This Copy Works' : c.tested === 'part' ? 'This Copy Has a Problem' : 'Not Tested', esc(c.testNote)) + '</div>' : '') : '<p class="ix-note">No copy sent yet.</p>';
    return '<div id="ix-cloud"' + (clOpen ? ' class="open"' : '') + '>' + placeCard(ICON.cloud, '#6366f1', 'Cloud', set ? (c.error ? 'Last Try Failed' : c.tested === 'part' ? 'Has a Problem' : c.on ? evLabel : 'Schedule Off') : 'Off', set ? (c.error || c.tested === 'part' ? 'warn' : c.on ? 'good' : '') : '', esc(line),
        '<button type="button" class="ix-btn' + (set ? '' : ' pri') + '" id="ix-clexp" aria-expanded="' + (clOpen ? 'true' : 'false') + '" aria-controls="ix-clbody">' + (clOpen ? 'Close' : set ? 'Details' : 'Set Up') + '</button>') +
      '<div class="ix-rc-x ix-clbody" id="ix-clbody">' +
      '<p class="ix-note">An encrypted copy of the whole site, sent to a WebDAV folder (Nextcloud, ownCloud, Synology, a Storage Box) or to an S3 bucket (Amazon S3, Cloudflare R2, Backblaze B2, Wasabi, MinIO). ' +
      'It is always locked with your ' + (enc.mode === 'login' ? 'website password' : 'encryption passphrase') + ', and the password or keys for the cloud stay on your server.' +
      (c.encReady ? '' : ' <b>Set an encryption passphrase first</b> (Settings › Security): without one, nothing is sent.') + '</p>' + sum +
      '<div id="ix-clform"' + (set ? ' hidden' : '') + '>' +
      '<div class="ix-row"><label class="ix-lab" for="ix-cltype">Send To</label><select id="ix-cltype" aria-label="Kind of cloud"><option value="webdav"' + (s3 ? '' : ' selected') + '>WebDAV (Nextcloud, a NAS)</option><option value="s3"' + (s3 ? ' selected' : '') + '>S3 Bucket (Amazon, R2, B2, MinIO)</option></select></div>' +
      '<div class="ix-fdgrid"><div class="ix-cltp" data-for="webdav"' + (s3 ? ' hidden' : '') + '>' +
        ecField('ix-clurl', 'WebDAV Address', 'url', 'off', 'Like https://cloud.example.com/remote.php/dav/files/you/. On your own network, http:// works too.', '', ' value="' + esc(s3 ? '' : c.url) + '" spellcheck="false" placeholder="https://"') +
        ecField('ix-cluser', 'User Name', 'text', 'off', '', '', ' value="' + esc(s3 ? '' : c.user) + '" spellcheck="false"') +
        ecField('ix-clpass', 'Password', 'password', 'new-password', c.hasPass && !s3 ? 'A password is saved. Type a new one only to change it.' : 'For Nextcloud, make an app password in its security settings.', '', ' placeholder="' + (c.hasPass && !s3 ? 'Saved' : '') + '"') + '</div>' +
        '<div class="ix-cltp" data-for="s3"' + (s3 ? '' : ' hidden') + '>' +
        ecField('ix-cls3url', 'S3 Address', 'url', 'off', 'The server only, like https://s3.eu-central-1.amazonaws.com or https://ACCOUNT.r2.cloudflarestorage.com. On your own network, http:// works too.', '', ' value="' + esc(s3 ? c.url : '') + '" spellcheck="false" placeholder="https://"') +
        ecField('ix-clregion', 'Region', 'text', 'off', 'Like eu-central-1. Cloudflare R2 uses auto.', '', ' value="' + esc(c.region || 'us-east-1') + '" spellcheck="false"') +
        ecField('ix-clbucket', 'Bucket', 'text', 'off', 'The bucket must already exist. Lower-case letters, numbers, dots and hyphens. Backblaze B2 keeps older versions of deleted files unless the bucket\'s Lifecycle Settings say Keep Only the Last Version.', '', ' value="' + esc(c.bucket || '') + '" spellcheck="false"') +
        ecField('ix-clak', 'Access Key ID', 'text', 'off', '', '', ' value="' + esc(s3 ? c.user : '') + '" spellcheck="false"') +
        ecField('ix-clsk', 'Secret Access Key', 'password', 'new-password', c.hasPass && s3 ? 'A secret key is saved. Type a new one only to change it.' : 'Make a key that may only use this bucket.', '', ' placeholder="' + (c.hasPass && s3 ? 'Saved' : '') + '"') + '</div>' +
        ecField('ix-cldir', 'Folder', 'text', 'off', 'Made for you inside that address (inside the bucket for S3).', '', ' value="' + esc(c.dir) + '" spellcheck="false"') + '</div>' +
      '<div class="ix-row"><label class="ix-lab" for="ix-clevery">Copy</label><select id="ix-clevery" aria-label="How often">' + every.map(function (e) { return '<option value="' + e[0] + '"' + (c.every === e[0] ? ' selected' : '') + '>' + e[1] + '</option>'; }).join('') + '</select>' +
        '<span class="ix-clk"><label class="ix-lab" for="ix-clkeep">Keep</label><select id="ix-clkeep" aria-label="How many copies to keep">' + keeps.map(function (k) { return '<option value="' + k + '"' + (c.keep === k ? ' selected' : '') + '>' + k + ' copies</option>'; }).join('') + '</select></span></div>' +
      '<label class="ix-tg"><span>Send Copies on a Schedule<small>One try a day. Older copies this feature made are removed after a new one arrives; nothing else in the folder is touched.</small></span><input type="checkbox" id="ix-clon"' + (c.on ? ' checked' : '') + '></label>' +
      '<label class="ix-tg"><span>Test Each New Copy<small>Fetches the copy back, checks that it is the file that was sent, and opens it. It downloads as much as was sent.</small></span><input type="checkbox" id="ix-clcheck"' + (c.check ? ' checked' : '') + '></label>' +
      '<div class="ix-row"><button type="button" class="ix-btn pri" id="ix-clsave">Save</button></div></div>' +
      status +
      '<div class="ix-row">' + (set ? '<button type="button" class="ix-btn" id="ix-cledit" aria-expanded="false">Edit</button>' : '') + '<button type="button" class="ix-btn" id="ix-cltest">Test Connection</button><button type="button" class="ix-btn" id="ix-clnow">' + svg(ICON.box) + 'Back Up Now</button><button type="button" class="ix-btn" id="ix-clrestore">Restore From Cloud</button>' + (set ? '<button type="button" data-hold class="ix-btn danger" id="ix-clclear" title="Hold to disconnect">Hold to Disconnect</button>' : '') + '</div>' +
      '<p class="ix-note" id="ix-clmsg" aria-live="polite"></p><div id="ix-cllist"></div></div></div>';
  }
  function wireCloud(p, c) {
    var box = p.querySelector('#ix-cloud'); if (!box) return;
    var q = function (id) { return box.querySelector(id); }, msg = function (t, bad) { var m = q('#ix-clmsg'); m.textContent = t; m.className = 'ix-note' + (bad ? ' ix-err' : ''); };
    var isS3 = function () { return q('#ix-cltype').value === 's3'; };
    var body = function () {
      var s3 = isS3();
      return { type: s3 ? 's3' : 'webdav', url: (s3 ? q('#ix-cls3url') : q('#ix-clurl')).value.trim(), user: (s3 ? q('#ix-clak') : q('#ix-cluser')).value.trim(), pass: (s3 ? q('#ix-clsk') : q('#ix-clpass')).value,
        region: q('#ix-clregion').value.trim(), bucket: q('#ix-clbucket').value.trim(), dir: q('#ix-cldir').value.trim(), every: +q('#ix-clevery').value, keep: +q('#ix-clkeep').value, on: q('#ix-clon').checked, check: q('#ix-clcheck').checked };
    };
    var ex = q('#ix-clexp'), ed = q('#ix-cledit');
    ex.onclick = function () { clOpen = !box.classList.contains('open'); box.classList.toggle('open', clOpen); ex.setAttribute('aria-expanded', clOpen ? 'true' : 'false'); ex.textContent = clOpen ? 'Close' : (c.url && c.user && c.hasPass) ? 'Details' : 'Set Up'; };
    if (ed) ed.onclick = function () { var f = q('#ix-clform'), on = f.hidden; f.hidden = !on; ed.setAttribute('aria-expanded', on ? 'true' : 'false'); ed.textContent = on ? 'Close' : 'Edit'; };
    var busy = function (b, t, on) { b.disabled = on; if (on) { b.dataset.t = b.textContent; b.textContent = t; } else if (b.dataset.t) b.textContent = b.dataset.t; };
    q('#ix-cltype').onchange = function () {
      var s3 = isS3();
      box.querySelectorAll('.ix-cltp').forEach(function (g) { g.hidden = g.dataset.for !== (s3 ? 's3' : 'webdav'); });
      q('#ix-cllist').innerHTML = ''; msg('');
    };
    q('#ix-clsave').onclick = function () {
      var b = this; busy(b, 'Saving…', true);
      api('cloud_save', body()).then(function (r) { busy(b, '', false); if (r.ok) { toast('Cloud Backup saved.'); pBackup(p); } else msg(saveFail(r, 'Could not save.'), true); });
    };
    q('#ix-cltest').onclick = function () {
      var b = this; busy(b, 'Testing…', true); msg('Connecting…');
      api('cloud_test', body(), 'POST', { timeout: 60000 }).then(function (r) { busy(b, '', false); msg(r.ok ? r.message : (r.error || r.message || 'It did not work.'), !r.ok); });
    };
    q('#ix-clnow').onclick = function () {
      var b = this; busy(b, 'Backing up…', true); msg('Making the copy and sending it. A big site can take a minute.');
      api('cloud_save', body()).then(function (s) {
        if (!s.ok) { busy(b, '', false); msg(saveFail(s, 'Could not save.'), true); return; }
        return api('cloud_run', {}, 'POST', { timeout: 600000 }).then(function (r) { busy(b, '', false); if (r.ok) { toast(r.message); pBackup(p); } else msg(r.message && !r.error ? r.message : saveFail(r, 'It did not work.'), true); });
      });
    };
    /* Restore From Cloud (1.79.5): lists the copies in the saved folder or bucket; a pick is fetched (still encrypted) and handed to the Restore steps below,
       which ask for the passphrase and open it in this browser, like a file you chose yourself. It uses the saved settings: Save first after a change. */
    var clr = q('#ix-clclear');   // (1.79.6) held, not pressed: drops the saved address, keys and schedule; the copies already in the cloud stay
    if (clr) clr.onclick = function () { api('cloud_clear', {}).then(function (r) { if (r.ok) { toast(r.message); pBackup(p); } else msg(r.error || 'Could not disconnect.', true); }); };
    q('#ix-clrestore').onclick = function () {
      var b = this, out = q('#ix-cllist'); busy(b, 'Looking…', true); msg('Looking in the cloud for copies…'); out.innerHTML = '';
      api('cloud_list', null, 'GET', { timeout: 60000 }).then(function (r) {
        busy(b, '', false);
        if (!r.ok) { msg(saveFail(r, 'It did not work.'), true); return; }
        if (!r.copies.length) { msg('No copies of this kind are in that folder yet.'); return; }
        msg(r.copies.length + (r.copies.length === 1 ? ' copy' : ' copies') + ' found, newest first. Pick the one to restore.');
        out.innerHTML = r.copies.map(function (k) {
          return '<div class="ix-ver"><span class="ix-tag">' + esc(k.date) + '</span><span>' + esc(k.name) + ' <small>' + (k.size ? Math.max(1, Math.round(k.size / 1024)) + ' KB' : '') + (c.tested === 'ok' && k.name === c.lastName ? ', tested' : '') + '</small></span>' +
            '<button type="button" class="ix-btn" data-cn="' + esc(k.name) + '" data-ct="1" aria-label="Test ' + esc(k.name) + '">Test</button><button type="button" class="ix-btn" data-cn="' + esc(k.name) + '">Use This Copy</button></div>'; }).join('');
        out.querySelectorAll('[data-cn]').forEach(function (u) {
          u.onclick = function () {
            var n = u.dataset.cn; busy(u, 'Fetching…', true);
            fetch(CORE + 'api.php?action=cloud_fetch&name=' + encodeURIComponent(n), { credentials: 'same-origin', cache: 'no-store', headers: S.csrf ? { 'X-Hub-CSRF': S.csrf } : {} }).then(function (res) {
              if (!res.ok) return res.json().catch(function () { return {}; }).then(function (j) { j._status = res.status; throw new Error(saveFail(j, 'The copy could not be fetched.')); });
              return res.blob();
            }).then(function (blob) {
              busy(u, '', false);
              if (!p.__pickFile) throw new Error('The restore steps are not ready. Reload the page and try again.');
              p.__pickFile(new File([blob], n, { type: 'application/json' }), !!u.dataset.ct);
              toast('Copy fetched. Enter your passphrase to open it.');
            }).catch(function (e) { busy(u, '', false); msg(e.message || 'The copy could not be fetched.', true); });
          };
        });
      });
    };
  }
  var bkOpen = {}, VPAGE = { links: ICON.bookmark, info: ICON.file, cards: ICON.card, tasks: ICON.check, home: ICON.home };
  function pBackup(p) {
    bindExport(p);
    var want = TABSEL.backup, jump = { restore: 'ix-bp-time', 'export': 'ix-bp-files', 'import': 'ix-bp-files', 'start-over': 'ix-reset' }[want] || ''; delete TABSEL.backup;   // an old tab address opens its part once
    bkOpen.reset = want === 'start-over';
    p.innerHTML = spinRow();
    Promise.all([api('backup_overview'), api('notify').catch(function () { return {}; }), api('bkkey').catch(function () { return {}; }), api('cloud_get').catch(function () { return {}; })]).then(function (r) {
      var j = r[0], n = r[1] || {}, enc = r[2] || {}, cl = r[3] || {};
      if (!j.ok) { p.innerHTML = '<p class="ix-err">' + esc(j.error) + '</p>'; return; }
      var parts = j.parts, last = +S.backupLast || 0, every = +S.backupEvery || 0;
      var due = every > 0 && (Date.now() / 1000 - Math.max(+S.backupFrom || 0, last)) / 86400 >= every;   // (1.86.19) a new site counts from the day it was made
      var tgOn = !!(n.ok && n.hasToken && n.chat), lockedBy = enc.mode === 'login' ? 'website password' : 'passphrase';
      var from = Math.max(+S.backupFrom || 0, last), left = every ? Math.max(0, Math.ceil(every - (Date.now() / 1000 - from) / 86400)) : 0;
      var TGE = { 1: 'Daily', 3: 'Every 3 Days', 7: 'Weekly', 14: 'Every 2 Weeks', 30: 'Monthly' };
      var ring = every && last ? '<b>' + left + '</b><small>' + (left === 1 ? 'day left' : 'days left') + '</small>' : svg(last ? ICON.check : ICON.archive);
      var pct = !last ? 0 : every ? Math.round(100 * left / every) : 100;
      var opt = function (v, t, cur) { return '<option value="' + v + '"' + (cur === v ? ' selected' : '') + '>' + t + '</option>'; };
      var csv = function (app, ic, name) {
        return rowCard({ ic: ic, k: K.pageColor(app), title: name, desc: esc((parts[app] || {}).summary || ''), act: '<button type="button" class="ix-btn" data-export="' + app + '" data-fmt="csv" aria-label="Download ' + name + ' as CSV">CSV</button><button type="button" class="ix-btn" data-export="' + app + '" data-fmt="json" aria-label="Download ' + name + ' as JSON">JSON</button>' }); };
      p.innerHTML =
        /* (1.89.0) one page: are you safe, where copies go, what you can go back to, one place for every file, and Start Over at the end */
        '<div class="ix-bksafe' + (due || !last ? ' due' : '') + '"><span class="ix-bkring" style="--p:' + pct + '%"><i>' + ring + '</i></span>' +
          '<div class="ix-bksafe-t"><b>' + (due ? 'A Backup Is Due' : last ? 'Your Site Is Backed Up' : 'No Backup Yet') + '</b><span>' +
            (last ? 'Last full backup <span title="' + esc(when(last)) + '">' + esc(ago(last)) + '</span>. ' : 'One file brings back your pages and settings, on this server or any other. ') +
            (enc.set ? 'Backups are locked with your ' + lockedBy + '. ' : 'Backups are <b>not locked</b>. ') + '<a href="#" id="ix-encgo2">' + (enc.set ? 'Change' : 'Set a Passphrase') + '</a></span></div>' +
          '<div class="ix-bksafe-a"><button type="button" class="ix-btn" id="ix-chbtn" aria-expanded="false" aria-controls="ix-choose">Choose Pages</button>' +
          '<button type="button" class="ix-btn" id="ix-bktest">Test a Backup</button><input type="file" id="ix-bktf" accept=".json,.gz,application/json,application/gzip" aria-label="Backup file to test" hidden>' +
          '<button type="button" class="ix-btn pri" id="ix-exp">' + svg(ICON.down) + 'Back Up Now</button></div></div>' +
        '<div class="ix-autob" id="ix-choose" hidden><div class="ix-bkh"><b>What Goes In</b><span class="ix-mu" id="ix-bksum"></span></div>' +
          [['pages', 'Pages', 'Links, Info, Cards, Tasks, Home and Tools presets.'], ['site', 'Site', 'Your settings, Telegram and what your notifications send.']].concat(parts.files ? [['files', 'Files', 'The files you keep on the Files page. Can be big, so it is off unless you want it.']] : []).map(function (g) {
            return '<label class="ix-tg"><span>' + g[1] + '<small>' + g[2] + '</small></span><input type="checkbox" data-grp="' + g[0] + '"></label>'; }).join('') +
          '<details class="ix-more ix-onebyone"><summary>Pick One by One</summary>' +
          '<div class="ix-bkh"><b>Pages and Parts</b><span class="ix-mu"><a href="#" id="ix-bkall">All</a> · <a href="#" id="ix-bknone">None</a></span></div>' +
          '<div class="ix-bkgrid">' + Object.keys(NAMES).map(function (k) {
            var pt = parts[k] || {}, tabs = pt.tabs && pt.tabs.length ? pt.tabs : null;
            return '<div class="ix-bkp"><label class="ix-bkl"><input type="checkbox" data-part="' + k + '" data-size="' + (+pt.size || 0) + '"' + (k === 'files' ? '' : ' checked') + '><span class="ix-bkn"><b>' + NAMES[k] + '</b><small title="' + esc(pt.summary || '') + '">' + esc(pt.summary || '') + '</small></span>' + (pt.size ? '<em>' + size(pt.size) + '</em>' : '') + '</label>' +
              (tabs ? '<button type="button" class="ix-linkbtn" data-tabsbtn="' + k + '">Choose tabs (' + tabs.length + ')</button><div class="ix-tabs" data-tabs="' + k + '" hidden>' + tabs.map(function (t) {
                return '<label><input type="checkbox" value="' + esc(t.id) + '" checked>' + esc(t.name || 'Tab') + (t.enc ? ' 🔒' : t.private ? ' (private)' : '') + '</label>'; }).join('') + '</div>' : '') + '</div>';
          }).join('') + '</div></details><p class="ix-note">Moving the site? You can also copy its whole folder: your data is in <code>site-data</code>.</p></div>' +

        '<div class="ix-sect" id="ix-bp-where">Where Copies Go</div><div class="ix-bkws">' +
          '<div id="ix-remind">' + placeCard(ICON.desktop, '#f97316', 'Your Device', last ? shortAgo(Date.now() / 1000 - last) : 'Never', due || !last ? 'warn' : 'good', 'You download the file and keep it. ' + (every ? 'The bell and the bar say when it is time.' : 'There is no reminder.'),
            '<select id="ix-every" class="ix-sel" aria-label="Remind me to back up">' + [0, 1, 3, 7, 14, 30].map(function (d) { return opt(d, d ? 'Remind Me: ' + (d > 1 ? d + ' Days' : 'Daily') : 'No Reminder', every); }).join('') + '</select>') + '</div>' +
          '<div id="ix-tgbk">' + placeCard(ICON.send, '#0ea5e9', 'Telegram', !tgOn ? 'Set Up' : n.bkError ? 'Last One Failed' : TGE[n.bkEvery] || 'Off', !tgOn ? '' : n.bkError ? 'warn' : n.bkEvery ? 'good' : '',
            !tgOn ? 'The whole site as one file, sent to your chat by itself. Connect a bot first.' : (n.bkEvery ? 'Sent to your chat by itself. ' : 'One file, sent to your chat. ') + (n.bkLast ? 'Last one <span title="' + esc(when(n.bkLast)) + '">' + esc(ago(n.bkLast)) + '</span>. ' : '') +
              (enc.set ? '' : 'Not locked: anyone in your Telegram could open it. ') + (n.bkError ? '<span class="ix-err">' + esc(n.bkError) + '</span>' : ''),
            tgOn ? '<select id="ix-nbk" class="ix-sel" aria-label="Send backups to Telegram">' + [0, 1, 3, 7, 14, 30].map(function (d) { return opt(d, d ? TGE[d] : 'Off', +n.bkEvery || 0); }).join('') + '</select><button type="button" class="ix-btn" id="ix-tgbknow">Send Now</button>'
              : '<button type="button" class="ix-btn pri" id="ix-tgsetup">Set Up</button>') + '</div>' +
          cloudCard(cl, enc) + '</div>' +

        '<div class="ix-sect" id="ix-bp-time">Go Back in Time' + (j.versions.length ? '<select id="ix-vf" class="ix-sel" aria-label="Show versions of">' + opt('all', 'All Pages', 'all') + Object.keys(VPAGE).map(function (k) {
            var c = j.versions.filter(function (v) { return v.app === k; }).length; return c ? opt(k, NAMES[k] + ' (' + c + ')', '') : ''; }).join('') + '</select>' : '') + '</div>' +
          '<p class="ix-sectd">Each page keeps its earlier versions by itself while you edit, up to 40. Restoring one keeps a copy of what is there now.</p><div class="ix-tl ix-bktl" id="ix-vl"></div>' +

        '<div class="ix-sect" id="ix-bp-files">Bring In and Take Out</div><div class="ix-bkio">' +
          '<label class="ix-dropz" id="ix-imdrop"><input type="file" id="ix-imfile" multiple accept=".json,.gz,.ics,.csv,.zip,.md,.markdown,.txt,.html,.htm,application/json,application/gzip">' +
            '<span class="ix-ico" style="--sc:#f59e0b">' + svg(ICON.upload) + '</span><b>Drop Any File Here</b><span>or click to choose. A backup, or an export from another app: it is recognised by itself, and you see everything before it is added.</span>' +
            '<span class="ix-fmts">' + ['Backup', 'Bookmarks', 'Google Keep', 'Notion', 'Todoist', 'Raindrop', 'Pocket', 'Calendar', 'Notes', 'Cards (CSV)'].map(function (x) { return '<i>' + x + '</i>'; }).join('') + '</span></label>' +
          '<div class="ix-autob ix-secb">' + csv('links', ICON.bookmark, 'Links') + csv('cards', ICON.card, 'Cards') + csv('tasks', ICON.check, 'Tasks') +
            rowCard({ ic: ICON.globe, k: '#64748b', title: 'Bookmark File', desc: 'For Chrome, Edge, Firefox or Safari. <label class="ix-bmp"><input type="checkbox" id="ix-bmpriv"> Include private tabs</label>',
              act: '<button type="button" class="ix-btn" data-export="links" data-fmt="html" aria-label="Download your bookmarks as HTML">HTML</button>' }) + '</div></div>' +
          '<div class="ix-bkres" id="ix-imres" aria-live="polite"></div><div class="ix-autob ix-bkres" id="ix-rst" hidden></div>' +
          '<p class="ix-note" id="ix-xs" aria-live="polite">CSV, JSON and HTML files hold your data as plain text, so keep them somewhere safe. Encrypted tabs stay locked and are left out.</p>' +

        '<div class="ix-autob ix-secb ix-bkover" id="ix-reset">' + rowCard({ cls: 'danger', ic: ICON.warn, k: '#ef4444', title: 'Start Over', desc: 'Erase everything and begin again, like a new site. Three steps, and a backup comes first.',
          act: '<button type="button" class="ix-btn danger" data-xo="reset">Start Over</button>', body: '<div id="ix-rsst"></div>', hide: true }) + '</div>';
      bindRows(p, bkOpen);
      wireCloud(p, cl);
      bindImport(p);
      var chb = p.querySelector('#ix-chbtn'), chd = p.querySelector('#ix-choose');
      var choose = function (on) { chd.hidden = !on; chb.setAttribute('aria-expanded', String(on)); chb.textContent = on ? 'Done' : 'Choose Pages'; };
      chb.onclick = function () { choose(chd.hidden); };
      var tgb = p.querySelector('#ix-tgbk');
      if (!tgOn) tgb.querySelector('#ix-tgsetup').onclick = function () { go('notifications/setup'); };
      else {
        tgb.querySelector('#ix-nbk').onchange = function () {
          var v = this.value;
          api('notify_save', { bkEvery: +v }).then(function (r2) {
            if (!r2 || !r2.ok) { toast((r2 && r2.error) || 'Could not save.'); pBackup(p); return; }
            toast(r2.bkEvery ? 'Backups will be sent ' + ({ 1: 'every day', 3: 'every 3 days', 7: 'every week', 14: 'every 2 weeks', 30: 'every month' }[r2.bkEvery] || 'regularly') + '.' : 'Backups to Telegram are off.'); pBackup(p);
          }, function () { toast("Can't reach the server."); });
        };
        tgb.querySelector('#ix-tgbknow').onclick = function () {
          var b = this; b.disabled = true; b.textContent = 'Sending…';
          api('notify_backup', {}, null, { timeout: 240000 }).then(function (r2) {
            b.disabled = false; b.textContent = 'Send Now';
            if (!r2 || !r2.ok) { toast((r2 && r2.error) || 'Something went wrong.'); return; }
            S.backupLast = r2.backupLast || S.backupLast; remember(S); redraw(); toast('Backup sent. Check Telegram.'); pBackup(p);
          }, function () { b.disabled = false; b.textContent = 'Send Now'; toast('The site did not answer in time. A backup can still arrive in Telegram: look there before you try again.'); });
        };
      }
      /* (1.69.0) Start Over is a Stepper: What Gets Erased -> Back Up First -> Type ERASE. The last button keeps the Erase Everything look (#ix-rsgo). */
      stepper(p.querySelector('#ix-rsst'), { kind: 'numbers', linear: true, danger: true, lastId: 'ix-rsgo', lastClass: 'ix-erase',
        lastHtml: '<span class="ix-et">Erase Everything</span><span class="ix-ei" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M24 20.188l-8.315-8.209 8.2-8.282-3.697-3.697-8.212 8.318-8.31-8.203-3.666 3.666 8.321 8.24-8.206 8.313 3.666 3.666 8.237-8.318 8.285 8.203z"/></svg></span>',
        steps: [
          { title: 'What Gets Erased', html: '<p><b>This erases:</b> every page\'s data and earlier versions (Links, Info, Cards, Tasks, Start page), your pictures, icons and logo, the site settings and colors, Telegram, notifications, the encryption passphrase and Telegram login approval.</p>' +
              '<p><b>This keeps:</b> your password and two-step login, so you can log in again. Encrypted tabs cannot be opened afterwards unless you restore a backup and set the same passphrase.</p>' },
          { title: 'Back Up First', html: '<p>Everything comes back by dropping a backup file on this page. <b>Download a full backup first</b>; it holds what is ticked under Choose Pages.</p>' +
              '<div class="ix-row"><button type="button" class="ix-btn pri" id="ix-rsbk">' + svg(ICON.down) + 'Download a Backup</button></div>' },
          { title: 'Confirm', html: '<label class="ix-fl2">Type ERASE<input type="text" id="ix-rsc" autocomplete="off" spellcheck="false"></label>' +
              '<label class="ix-fl2">Website Password<input type="password" id="ix-rsp" autocomplete="current-password"></label><p class="ix-err" id="ix-rse"></p>',
            next: function (q, c) {
              var er = p.querySelector('#ix-rse');
              if (p.querySelector('#ix-rsc').value.trim() !== 'ERASE') { er.textContent = 'Type ERASE (in capitals) to confirm.'; return false; }
              if (!p.querySelector('#ix-rsp').value) { er.textContent = 'Type your website password.'; return false; }
              if (!confirm('Erase all data and settings now? This cannot be undone except by importing a backup file.')) return false;
              er.textContent = 'Erasing…';
              return api('reset_all', { confirm: 'ERASE', password: p.querySelector('#ix-rsp').value }).then(function (j) {
                if (!j.ok) { er.textContent = saveFail(j, 'Nothing was erased.'); return false; }
                try { localStorage.clear(); sessionStorage.clear(); } catch (e) {}   // this browser's copies too (theme, cached pages, kept keys)
                window.HubVault.devDropAll();
                er.textContent = '';
                setTimeout(function () { location.reload(); }, 1200);
                return true;
              }, function () { er.textContent = "Can't reach the server. Nothing was erased."; return false; });
            } }],
        done: '<div class="ix-st-fin"><span class="ix-st-big"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7"/></svg></span><h3>Everything is erased</h3><p>Reloading…</p></div>' });
      p.querySelector('#ix-rsbk').onclick = function () { var x = p.querySelector('#ix-exp'); if (x) x.click(); };
      p.querySelectorAll('[data-tabsbtn]').forEach(function (b) { b.onclick = function () { var t = p.querySelector('[data-tabs="' + b.dataset.tabsbtn + '"]'); t.hidden = !t.hidden; }; });
      // tab choices follow their part's checkbox
      p.querySelectorAll('[data-part]').forEach(function (c) { c.onchange = function () { var t = p.querySelector('[data-tabs="' + c.dataset.part + '"]'), b = p.querySelector('[data-tabsbtn="' + c.dataset.part + '"]'); if (b) b.hidden = !c.checked; if (t && !c.checked) t.hidden = true; }; });
      var bkSum = function () {
        var cs = [].slice.call(p.querySelectorAll('[data-part]')), on = cs.filter(function (c) { return c.checked; }), bytes = on.reduce(function (a, c) { return a + (+c.dataset.size || 0); }, 0), el = p.querySelector('#ix-bksum');
        if (el) el.textContent = on.length + ' of ' + cs.length + ' selected' + (bytes ? ' · about ' + size(bytes) : '');
      };
      var GRP = { pages: ['links', 'info', 'cards', 'tasks', 'home', 'tools'], site: ['settings', 'telegram'], files: ['files'] };
      var syncGrp = function () { p.querySelectorAll('[data-grp]').forEach(function (g) { var cs = GRP[g.dataset.grp].map(function (k) { return p.querySelector('[data-part="' + k + '"]'); }).filter(Boolean); g.checked = cs.length > 0 && cs.every(function (c) { return c.checked; }); }); };
      p.querySelectorAll('[data-grp]').forEach(function (g) { g.onchange = function () { var on = g.checked; GRP[g.dataset.grp].forEach(function (k) { var c = p.querySelector('[data-part="' + k + '"]'); if (c) { c.checked = on; c.dispatchEvent(new Event('change')); } }); }; });
      p.querySelectorAll('[data-part]').forEach(function (c) { c.addEventListener('change', function () { bkSum(); syncGrp(); }); }); bkSum(); syncGrp();
      // (1.84.14) Back Up This Page (a page's Import and Export window): only that page is ticked, and the choice is open to see
      var only = ''; try { only = sessionStorage.getItem('ix-bkonly') || ''; sessionStorage.removeItem('ix-bkonly'); } catch (e) {}
      if (only && p.querySelector('[data-part="' + only + '"]')) {
        p.querySelectorAll('[data-part]').forEach(function (c) { var w = c.dataset.part === only; if (c.checked !== w) { c.checked = w; c.dispatchEvent(new Event('change')); } });
        choose(true); var obo = p.querySelector('.ix-onebyone'); if (obo) obo.open = true;
        toast('Only ' + NAMES[only] + ' is picked. Press Back Up Now.');
      }
      [['ix-bkall', true], ['ix-bknone', false]].forEach(function (x) { var a = p.querySelector('#' + x[0]); if (a) a.onclick = function (e) { e.preventDefault(); p.querySelectorAll('[data-part]').forEach(function (c) { c.checked = x[1]; c.dispatchEvent(new Event('change')); }); }; });
      p.querySelector('#ix-exp').onclick = function () {
        var q = [], extra = '';
        p.querySelectorAll('[data-part]').forEach(function (c) {
          if (!c.checked) return; q.push(c.dataset.part);
          var t = p.querySelector('[data-tabs="' + c.dataset.part + '"]');
          if (t) { var all = t.querySelectorAll('input'), on = t.querySelectorAll('input:checked');
            if (!on.length) { q.pop(); return; }
            if (on.length < all.length) extra += '&' + c.dataset.part + '_tabs=' + encodeURIComponent([].map.call(on, function (x) { return x.value; }).join(',')); }
        });
        if (!q.length) { toast('Pick at least one part.'); return; }
        // downloaded with the security token in a header (not in the address), then saved from memory
        var btn = this; btn.disabled = true;
        if (enc.set) extra += '&enc=1';   // (1.61.0) a backup is always locked once there is a passphrase
        fetch(CORE + 'api.php?action=backup&parts=' + q.join(',') + extra, { credentials: 'same-origin', headers: { 'X-Hub-CSRF': S.csrf } }).then(function (r) {
          if (!r.ok) return r.json().catch(function () { return {}; }).then(function (j) { j._status = r.status; throw new Error(saveFail(j, 'Backup failed.')); });
          var name = (/filename="([^"]+)"/.exec(r.headers.get('Content-Disposition') || '') || [])[1] || 'backup.json';
          return r.blob().then(function (blob) {
            var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
            document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
            if (q.length >= Object.keys(NAMES).filter(function (k) { return k !== 'files'; }).length && !/_tabs=/.test(extra) && Object.keys(NAMES).every(function (k) { return k === 'files' || q.indexOf(k) >= 0; })) { S.backupLast = Date.now() / 1000; remember(S); redraw(); pBackup(p); }
            toast('Backup downloaded.');
          });
        }).catch(function (e) { toast(e.message || 'Backup failed.'); }).finally(function () { btn.disabled = false; });
      };
      var tf = p.querySelector('#ix-bktf');
      p.querySelector('#ix-bktest').onclick = function () { tf.click(); };
      tf.onchange = function () { var f = tf.files[0]; tf.value = ''; if (f) p.__pickFile(f, true); };
      p.querySelector('#ix-encgo2').onclick = function (e) { e.preventDefault(); go('security'); };
      p.querySelector('#ix-every').onchange = function (e) {
        S.backupEvery = +e.target.value;
        api('settings', { settings: { backupEvery: S.backupEvery } }).then(function () { remember(S); redraw(); toast('Reminder saved.'); pBackup(p); });
      };
      /* (1.89.0) a backup file, from the drop zone or from the cloud: importFile() lists what is in it (or asks for the passphrase of a
         locked one first), and Restore shows once there is something to restore */
      p.__pickFile = function (f, test) {
        var bx = p.querySelector('#ix-rst'); p.querySelector('#ix-imres').innerHTML = '';
        bx.hidden = false;
        bx.innerHTML = '<div class="ix-bkh"><b>' + (test ? 'Test a Backup' : 'Restore From a Backup') + '</b><span class="ix-mu">' + esc(f.name) + '</span></div><div id="ix-impx"></div><div id="ix-tstr" aria-live="polite"></div>' +
          '<div class="ix-row"><button type="button" class="ix-btn pri" id="ix-rsok" hidden>Restore</button><button type="button" class="ix-btn" id="ix-rstst" hidden>Test First</button><button type="button" class="ix-btn" id="ix-rsno">' + (test ? 'Close' : 'Cancel') + '</button></div>';
        var q = bx.querySelector('#ix-impx'), okb = bx.querySelector('#ix-rsok'), tsb = bx.querySelector('#ix-rstst');
        var run = function () { tsb.disabled = true; return testBackup(q.__file, bx.querySelector('#ix-tstr')).then(function () { tsb.disabled = false; bx.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }); };
        q.__ready = function () { if (test) { q.innerHTML = ''; run(); } else { okb.hidden = tsb.hidden = false; } };
        tsb.onclick = run;
        bx.querySelector('#ix-rsno').onclick = function () { bx.hidden = true; bx.innerHTML = ''; p.querySelector(test ? '#ix-bktest' : '#ix-imfile').focus(); };
        okb.onclick = function () {
          var go2 = q.__restore(); if (!go2) return;
          okb.disabled = true; okb.textContent = 'Restoring…';
          go2.then(function (ok) { if (!ok) { okb.disabled = false; okb.textContent = 'Restore'; } });
        };
        importFile(f, q); bx.scrollIntoView({ behavior: 'smooth', block: 'center' });
      };
      /* the timeline: earlier versions of every page, and your last full backup among them; five first, then twenty more at a time */
      var vl = p.querySelector('#ix-vl'), vf = p.querySelector('#ix-vf'), filt = 'all', shown = 5;
      var node = function (cls, o) { return '<div class="ix-tln' + cls + '"><div class="ix-autob ix-secb">' + rowCard(o) + '</div></div>'; };
      function drawVersions() {
        var all = j.versions.filter(function (v) { return filt === 'all' || v.app === filt; }).sort(function (a, b) { return b.time - a.time; }), list = all.slice(0, shown);
        var full = node(' me', { ic: ICON.archive, k: '#22c55e', title: last ? 'Full Backup, ' + esc(ago(last)) : 'Full Backup', desc: last ? 'Everything. The file is on your device.' : 'Everything, from a backup file you kept.', act: '<button type="button" class="ix-btn" id="ix-vfile">Choose the File</button>' });
        var out = list.map(function (v) {
          return [v.time, node('', { ic: VPAGE[v.app], k: K.pageColor(v.app), title: NAMES[v.app] + ', ' + esc(ago(v.time)), desc: esc(when(v.time)) + ', ' + size(v.size),
            act: '<button type="button" data-hold class="ix-btn" data-app="' + v.app + '" data-id="' + esc(v.id) + '" aria-label="Restore ' + NAMES[v.app] + ' from ' + esc(when(v.time)) + '">Restore</button>' })]; });
        if (filt === 'all') { var at = out.length; if (last) while (at > 0 && out[at - 1][0] < last) at--; out.splice(at, 0, [last, full]); }
        vl.innerHTML = out.map(function (x) { return x[1]; }).join('') + (all.length > shown ? '<div class="ix-row"><button type="button" class="ix-btn" id="ix-vmore">Show ' + Math.min(20, all.length - shown) + ' More</button></div>' : '');
        vl.querySelectorAll('[data-id]').forEach(function (b) { b.onclick = function () {
          api('version_restore', { app: b.dataset.app, id: b.dataset.id }).then(function (k) {
            if (!k.ok) { toast(k.error); return; } toast(NAMES[b.dataset.app] + ' restored. Reloading…'); setTimeout(function () { location.reload(); }, 900); });
        }; });
        var more = vl.querySelector('#ix-vmore'), fb = vl.querySelector('#ix-vfile');
        if (more) more.onclick = function () { shown += 20; drawVersions(); };
        if (fb) fb.onclick = function () { p.querySelector('#ix-imfile').click(); };
      }
      drawVersions();
      if (vf) vf.onchange = function () { filt = vf.value; shown = 5; drawVersions(); };
      if (jump) { var jt = p.querySelector('#' + jump); jump = ''; if (jt) jt.scrollIntoView({ block: 'start' }); }
    });
  }
  /* An encrypted backup: the passphrase is asked here and used only in this browser (PBKDF2-SHA256 -> AES-256-GCM, then gzip). */
  function b64bytes(s) { var b = atob(s), u = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }
  function decryptBackup(j, pass) {
    var enc = new TextEncoder();
    return crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveKey']).then(function (base) {
      return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: b64bytes(j.salt), iterations: j.iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
    }).then(function (key) {
      return crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64bytes(j.iv), tagLength: 128 }, key, b64bytes(j.data));
    }).then(function (gz) {
      return new Response(new Blob([gz]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
    });
  }
  function askPassphrase(j, file, box) {
    if (!window.crypto || !crypto.subtle || !window.DecompressionStream) { box.innerHTML = '<p class="ix-err">This browser can\'t open encrypted backups. Use a current Chrome, Edge, Firefox or Safari, on https.</p>'; return; }
    box.innerHTML = '<form class="ix-encask" id="ix-encf"><p style="margin-top:10px"><b>🔒 Encrypted backup</b>' + (j.site ? ' of ' + esc(j.site) : '') + (j.created ? ', ' + esc(new Date(j.created).toLocaleString()) : '') + '.</p>' +
      '<label for="ix-encp">' + (j.pw === 'login' ? 'Website Password' : 'Encryption Passphrase (or Website Password)') + '</label><div class="ix-row"><input type="password" id="ix-encp" autocomplete="' + (j.pw === 'login' ? 'current-password' : 'off') + '" style="flex:1"><button class="ix-btn pri" id="ix-encgo">Unlock</button></div>' +
      '<p class="ix-note">Used only in this browser.</p><p class="ix-err" id="ix-ence"></p></form>';
    var f = box.querySelector('#ix-encf'); box.querySelector('#ix-encp').focus();
    f.onsubmit = function (e) {
      e.preventDefault();
      var b = box.querySelector('#ix-encgo'); b.disabled = true; b.textContent = 'Unlocking…';
      decryptBackup(j, box.querySelector('#ix-encp').value).then(function (text) {
        importFile(new File([text], file.name.replace(/(\.enc)?\.json$/i, '.json'), { type: 'application/json' }), box);
      }, function () { b.disabled = false; b.textContent = 'Unlock'; box.querySelector('#ix-ence').textContent = 'That doesn\'t open this file (or the file was changed).'; });
    };
  }
  /* what a readable backup file holds, by page; {} when it is not one of ours */
  function backupParts(j) {
    if (!j || typeof j !== 'object') return {};
    if (j.format === 'site-backup') return j.parts || {};
    if (j.format === 'bookmarks-backup') return { links: j };
    if (j.tabs && j.page && j.tabs[0] && j.tabs[0].boxes) return { info: j };
    if (Array.isArray(j.cards)) return { cards: j };
    if (j.format === 'tasks-export' && Array.isArray(j.tasks)) return { tasks: j };
    return {};
  }
  /* Test a Backup (1.89.18): the server opens every part the way a restore would and says what is in it; nothing is changed */
  function testBackup(j, out) {
    out.innerHTML = spinRow('Testing every part…');
    return api('backup_test', { backup: j }, 'POST', { timeout: 120000 }).then(function (r) {
      if (!r.ok) { out.innerHTML = '<p class="ix-err">' + esc(saveFail(r, 'The test did not run.')) + '</p>'; return; }
      var bad = r.result.filter(function (x) { return !x.ok; }).length, have = r.result.map(function (x) { return x.part; });
      var left = Object.keys(NAMES).filter(function (k) { return have.indexOf(k) < 0; }).map(function (k) { return NAMES[k]; });
      out.innerHTML = '<div class="ix-checks">' + checkRow(bad ? 'warn' : 'ok', bad ? '!' : '✓', bad ? plural(bad, 'Part Has', 'Parts Have') + ' a Problem' : 'This Backup Works', (j.created ? 'Made ' + esc(new Date(j.created).toLocaleString()) + '. ' : '') + 'Nothing on your site was changed.') +
        r.result.map(function (x) {
          var now = r.now[x.part] || '', cnt = x.ok && /^\d/.test(x.text) && /^\d/.test(now) && x.part !== 'files' && x.text.indexOf(now) !== 0;
          return checkRow(x.ok ? 'ok' : 'warn', x.ok ? '✓' : '!', NAMES[x.part], esc(x.text) + (/\.$/.test(x.text) ? '' : '.') + (cnt ? ' Your site has ' + esc(now) + ' now.' : '')); }).join('') + '</div>' +
        (left.length ? '<p class="ix-note">Not in this file: ' + left.join(', ') + '.</p>' : '');
    }, function () { out.innerHTML = '<p class="ix-err">The server did not answer. The file may be too large for it.</p>'; });
  }
  function importFile(file, box) {
    if (!file) return;
    // .json.gz (big backups sent to Telegram): unpacked in the browser first
    if (/\.gz$/i.test(file.name)) {
      if (!window.DecompressionStream) { box.innerHTML = '<p class="ix-err">This browser can\'t open .gz files. Use a current Chrome, Edge, Firefox or Safari.</p>'; return; }
      new Response(file.stream().pipeThrough(new DecompressionStream('gzip'))).blob().then(function (b) { importFile(new File([b], file.name.replace(/\.gz$/i, '')), box); },
        function () { box.innerHTML = '<p class="ix-err">This .gz file could not be unpacked.</p>'; });
      return;
    }
    var r = new FileReader();
    r.onload = function () {
      var j; try { j = JSON.parse(r.result); } catch (e) { box.innerHTML = '<p class="ix-err">This isn\'t a backup file (not valid JSON).</p>'; return; }
      if (j.format === 'site-backup-encrypted') return askPassphrase(j, file, box);
      var parts = backupParts(j);
      var keys = Object.keys(parts).filter(function (k) { return NAMES[k]; });
      if (!keys.length) { box.innerHTML = '<p class="ix-err">This file isn\'t a site, Links, Info, Cards or Tasks backup.</p>'; return; }
      var tabbed = keys.some(function (k) { return k === 'links' || k === 'info'; });
      box.innerHTML = '<p style="margin-top:10px">Found in this file' + (j.created ? ' (' + esc(new Date(j.created).toLocaleString()) + ')' : '') + ':</p>' +
        keys.map(function (k) { return '<div class="ix-part"><label><input type="checkbox" data-r="' + k + '" checked> <b>' + NAMES[k] + '</b></label></div>'; }).join('') +
        (tabbed ? '<p>For Links and Info:</p>' + seg('mode', [['replace', 'Replace Everything'], ['merge', 'Add or Update These Tabs Only']], 'replace') : '') +
        '<p class="ix-note">What is there now is kept as an earlier version first.</p><p class="ix-err" id="ix-re"></p>';
      var mode = 'replace';
      if (tabbed) bindSeg(box, function (k, v) { mode = v; });
      // run by the Restore button; true when it went through (then the page reloads)
      box.__restore = function () {
        var pick = {}; box.querySelectorAll('[data-r]:checked').forEach(function (c) { pick[c.dataset.r] = true; });
        box.querySelector('#ix-re').textContent = '';
        if (!Object.keys(pick).length) { box.querySelector('#ix-re').textContent = 'Pick at least one part.'; return false; }
        return api('restore', { backup: j, pick: pick, mode: mode }).then(function (k) {
          if (!k.ok) { box.querySelector('#ix-re').textContent = saveFail(k, 'Restore failed.'); return false; }
          toast('Restored: ' + k.restored.join(', ') + '. Reloading…'); setTimeout(function () { location.reload(); }, 1100); return true;
        }, function () { box.querySelector('#ix-re').textContent = 'The file may be too large for this server.'; return false; });
      };
      box.__file = j;
      if (box.__ready) box.__ready();
    };
    r.readAsText(file);
  }


