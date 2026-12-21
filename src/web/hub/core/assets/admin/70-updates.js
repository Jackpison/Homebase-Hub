  /* ---------- Updates ---------- */
  function rnd16() { var a = new Uint8Array(8); crypto.getRandomValues(a); return [].map.call(a, function (b) { return ('0' + b.toString(16)).slice(-2); }).join(''); }
  function pUpdate(p) {
    p.innerHTML = '<p class="ix-ld">Looking at what this server allows…</p>';
    api('update_status').then(function (st) {
      if (!st.ok) { p.innerHTML = '<p class="ix-err">' + esc(st.error || 'Could not load.') + '</p>'; return; }
      drawUpdate(p, st, null);
    }, function () { p.innerHTML = '<p class="ix-err">Can\'t reach the server.</p>'; });
  }

  /* (1.86.2) Updates in the Security pattern: three parts (Version, Update From a Zip, Go Back), each one box of rows; status at the end of each heading */
  function uHead(id, t, pill, cls) { return '<div class="ix-sect" id="ix-up-' + id + '">' + t + (pill ? '<span class="ix-secp ix-pill ' + (cls || '') + '">' + pill + '</span>' : '') + '</div>'; }
  function ghCard(st) {
    var g = st.gh || {}, l = g.latest, newer = !!(g.newer && l), more = '';
    /* (1.86.2) the project's page is a button with the GitHub mark (drawn here, nothing fetched); it says where it goes and what is there */
    var proj = /^[\w.-]+\/[\w.-]+$/.test(g.repo || '') ? '<a class="ix-btn ix-ghb" href="https://github.com/' + esc(g.repo) + (newer ? '/releases/latest' : '') + '" target="_blank" rel="noopener" title="' + (newer ? 'Read the full release notes on GitHub' : 'The project\'s page on GitHub: source code, releases and issues') + '">' +
      '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"/></svg>' + (newer ? 'Release Notes' : 'View on GitHub') + '</a>' : '';
    var when = g.at ? 'Last checked ' + esc(ago(g.at)) : 'Not checked yet';
    if (!g.curl) more += '<div class="ix-status"><span>!</span><span>This server\'s PHP has no curl, so it cannot reach GitHub. You can still update by uploading a zip below.</span></div>';
    if (newer && !g.phpOk) more += '<div class="ix-status"><span>!</span><span>Version ' + esc(l.version) + ' needs PHP ' + esc(l.minPhp) + ' or newer; this server has ' + esc(st.php) + '.</span></div>';
    if (newer && g.phpOk) more += '<p class="ix-note">Nothing on your site changes yet. The download is checked against the SHA-256 GitHub lists, then goes through the same checks as an uploaded zip. You review the changes and type your website password to apply it.</p>';
    if (g.err) more += '<p class="ix-err">Couldn\'t check: ' + esc(g.err) + '</p>';
    more += '<p class="ix-err" id="ix-ghe"></p>';
    var check = '<button type="button" class="ix-btn" id="ix-ghc"' + (g.curl ? '' : ' disabled') + '>Check Now</button>';
    return uHead('gh', 'Version', newer ? 'Version ' + esc(l.version) + ' Is Out' : l ? 'Up to Date' : 'Not Checked', newer ? 'warn' : l ? 'good' : '') +
      '<div class="ix-autob ix-secb ix-upb" data-body="gh">' +
      rowCard({ cls: newer ? 'ix-upnew' : 'ix-upv', ic: newer ? ICON.sparkle : ICON.upload, title: newer ? 'Version ' + esc(l.version) + ' Is Available' : 'Version ' + esc(st.version),
        desc: newer ? (l.published ? 'Published ' + esc(l.published.slice(0, 10)) + '. ' : '') + esc(l.notes || '') + ' You have ' + esc(st.version) + '.'
          : (l ? 'Installed, and the newest version. ' : 'Installed. ') + when + '.',
        act: (newer && g.phpOk ? '<button type="button" class="ix-btn pri" id="ix-ghi">Download and Check Version ' + esc(l.version) + '</button>' : '') + check + proj,
        body: more }) +
      rowCard({ cls: 'ix-quiet', ic: ICON.clock, title: 'Check GitHub Once a Day', desc: (g.auto ? 'On: the site asks GitHub once a day whether a new version is out. ' : 'Off: GitHub is asked only when you press Check Now. ') + 'Nothing ever installs by itself.' + (newer ? ' ' + when + '.' : ''),
        act: '<label class="ix-tg ix-tgr"><input type="checkbox" id="ix-gha" aria-label="Check GitHub Once a Day"' + (g.auto ? ' checked' : '') + '></label>' }) +
      '</div>';
  }
  function ghWire(p, st) {
    var e = function (m) { var x = p.querySelector('#ix-ghe'); if (x) x.textContent = m || ''; };
    var c = p.querySelector('#ix-ghc'), a = p.querySelector('#ix-gha'), i = p.querySelector('#ix-ghi');
    if (c) c.onclick = function () { c.disabled = true; c.textContent = 'Checking…'; api('gh_check', {}).then(function (j) { if (j && j.repo) st.gh = j; drawUpdate(p, st, null); }, function () { c.disabled = false; c.textContent = 'Check Now'; e('Can\'t reach the server.'); }); };
    if (a) a.onchange = function () { api('gh_auto', { on: a.checked }).then(function (j) { if (j && j.repo) st.gh = j; }); };
    if (i) i.onclick = function () {
      i.disabled = true; i.textContent = 'Downloading and Checking…'; e('');
      api('gh_install', {}).then(function (j) {
        if (!j.ok) { i.disabled = false; i.textContent = 'Download and Check Version ' + st.gh.latest.version; e(j.error || 'The download did not work.'); return; }
        drawUpdate(p, st, j);
      }, function () { i.disabled = false; i.textContent = 'Download and Check Version ' + st.gh.latest.version; e('Lost the connection while downloading. Nothing was changed.'); });
    };
    if (st.gh && st.gh.auto && st.gh.due && st.gh.curl && !st.ghTried) { st.ghTried = true; api('gh_check', { auto: true }).then(function (j) { if (j && j.repo) { st.gh = j; drawUpdate(p, st, null); } }); }
  }
  function drawUpdate(p, st, chk) {
    var staged = (chk && chk.staged) || st.staged, plan = (chk && chk.plan) || st.plan, last = st.last, prev = st.previous;
    var problems = [];
    if (!st.canInflate) problems.push('This server cannot unpack zip files (PHP\'s zlib is missing). Ask your host to turn it on.');
    if (st.unwritable && st.unwritable.length) problems.push('The site is not allowed to change files in <code>' + st.unwritable.map(esc).join('</code>, <code>') + '</code>. Ask your host to allow it, or update with the File Manager.');
    if (!st.hasManifest) problems.push('This copy of the site has no file list yet, so it cannot tell which files are its own. Update once with the File Manager; after that the site can update itself.');
    var steps = ['Upload the Zip', 'Check it', 'Review the Changes', 'Apply'], at = staged ? 3 : 1;
    var stepsHtml = stepBar(steps, at - 1, { locked: true, done: steps.map(function (t, i) { return i + 1 < at; }) });   // (1.66.0) the shared step bar
    var changes = function (k, label) { var l = (plan && plan[k]) || []; return '<div class="ix-chg ' + k + '"><b>' + l.length + '</b><small>' + label + '</small></div>'; };
    var review = '';
    if (staged) {
      var rows = []; [['updated', 'Updated'], ['new', 'New'], ['removed', 'Removed']].forEach(function (k) { ((plan && plan[k[0]]) || []).slice(0, 60).forEach(function (f) { rows.push('<div class="ix-chr ' + k[0] + '"><span>' + k[1] + '</span><code>' + esc(f) + '</code></div>'); }); });
      review = '<div class="ix-zipcard"><div><b>' + esc(staged.name) + '</b> <span class="ix-mu">· ' + size(staged.size) + ' · version ' + esc(staged.version) + '</span>' +
          '<div class="ix-fp">Fingerprint (SHA-256): <code>' + esc(staged.sha256) + '</code></div></div><button type="button" class="ix-btn" id="ix-uchg">Choose Another</button></div>' +
        (chk && chk.checks ? '<h4>Checked before anything changes</h4><div class="ix-checks">' + chk.checks.map(function (k) { return '<div><span class="' + (k.ok ? 'ix-ok' : 'ix-bad') + '">' + (k.ok ? '✓' : '✗') + '</span><span><b>' + esc(k.title) + '</b> <small>' + esc(k.note) + '</small></span></div>'; }).join('') + '</div>'
          : '<p class="ix-note">This update passed every check when you uploaded it.</p>') +
        (chk && chk.relation === 'same' ? '<p class="ix-note"><b>This is the same version you have.</b> Applying it repairs your files.</p>' : '') +
        ((chk && chk.notes) || st.notes ? '<h4>What Is in This Update</h4><div class="ix-md ix-newbody">' + mdBlocks((chk && chk.notes) || st.notes) + '</div>' : '') +
        '<h4>What Will Change</h4><div class="ix-chgs">' + changes('updated', 'files updated') + changes('new', 'new files') + changes('removed', 'old files removed') + '<div class="ix-chg zero"><b>0</b><small>of your data touched</small></div></div>' +
        (rows.length ? '<details class="ix-more"><summary>Show the Files</summary><div class="ix-chl">' + rows.join('') + '</div></details>' : '') +
        '<p class="ix-note">Never touched: <b>site-data</b> (all your data), <b>web/hub/media</b> (your pictures and logo), <b>web/hub/core/config.php</b> and the Tools settings made from your settings.' + (chk && chk.noOldList ? ' This copy had no file list, so no old files can be removed this time.' : '') + '</p>' +
        '<div class="ix-apl"><label for="ix-upw">Website Password</label><div class="ix-row"><input type="password" id="ix-upw" autocomplete="current-password" placeholder="Needed to change the site\'s code" style="max-width:340px"><button type="button" class="ix-btn pri" id="ix-uap">Apply Update</button><button type="button" class="ix-btn" id="ix-ucn">Cancel</button></div></div>' +
        '<label class="ix-tg"><span>Go Back by Itself<small>Returns to the old version if the site stops answering.</small></span><input type="checkbox" id="ix-uauto"' + (st.autoUndo ? ' checked' : '') + '></label>' +
        '<p class="ix-err" id="ix-ue"></p>';
    } else {
      review = '<label class="ix-dropz" id="ix-udz"><input type="file" id="ix-ufile" accept=".zip,application/zip"><b>Drop the Update Zip Here</b><span>or click to choose it</span></label>' +
        '<p class="ix-note">After the check you see its fingerprint (SHA-256), which you can compare with the one you were given. Nothing changes until you apply it.</p><div class="ix-upm" id="ix-upm"></div>';
    }
    var ov = st.openU || (st.openU = {});
    p.innerHTML =
      (problems.length ? '<div class="ix-upprob">' + problems.map(function (m) { return '<div class="ix-status"><span>!</span><span>' + m + '</span></div>'; }).join('') + '</div>' : '') +
      (staged ? '' : ghCard(st)) +
      uHead('zip', 'Update From a Zip', staged ? 'Ready to Apply' : last ? (last.how === 'back' ? 'Went Back ' : 'Updated ') + esc(ago(last.at)) : '', staged ? 'warn' : '') +
      '<div class="ix-autob ix-secb ix-upb" data-body="zip">' + rowCard({ cls: 'ix-upzip', ic: ICON.box,
        title: staged ? 'Ready: Version ' + esc(staged.version) : 'Upload an Update Zip',
        desc: staged ? 'Checked. Review what changes below, then type your website password to apply it.' : 'For a zip you downloaded yourself. Only use one from a source you trust: it replaces the site\'s own code.',
        act: staged ? '' : '<button type="button" class="ix-btn" data-xo="zip">Choose a Zip</button>', body: stepsHtml + review, hide: !staged }) + '</div>' +
      uHead('back', 'Go Back', prev ? 'Version ' + esc(prev.version) + ' Saved' : 'Nothing Saved Yet', '') +
      '<div class="ix-autob ix-secb ix-upb" data-body="back">' + rowCard({ cls: 'ix-upback', ic: ICON.back,
        title: prev ? 'Go Back to Version ' + esc(prev.version) : 'Nothing Saved Yet',
        desc: prev ? 'Saved ' + esc(ago(prev.at)) + ' (' + size(prev.bytes) + '), before the last update. Going back does not change your data.' : 'The first update saves the version you have now, so you can come back to it in one press.',
        act: prev ? '<button type="button" class="ix-btn" data-xo="back">Go Back</button>' : '', hide: true,
        body: prev ? '<div class="ix-apl"><label for="ix-bpw">Website Password</label><div class="ix-row"><input type="password" id="ix-bpw" autocomplete="current-password" style="max-width:340px"><button type="button" data-hold class="ix-btn" id="ix-ubk">Go Back to ' + esc(prev.version) + '</button></div></div><p class="ix-err" id="ix-be"></p>' : '' }) + '</div>';
    bindRows(p, ov);
    if (!staged) ghWire(p, st);
    var dz = p.querySelector('#ix-udz');
    if (dz) {
      var up = function (file) {
        var box = p.querySelector('#ix-upm'), piece = st.chunk || 1048576, n = Math.max(1, Math.ceil(file.size / piece)), id = rnd16(), i = 0;
        box.className = 'ix-upm';
        if (!/\.zip$/i.test(file.name)) { box.className = 'ix-err ix-upm'; box.textContent = 'Choose the site update zip (a file ending in .zip).'; return; }
        (function next() {
          if (i >= n) { box.textContent = 'Checking the update…'; return api('update_check', { name: file.name }).then(function (j) { if (!j.ok) { box.className = 'ix-err ix-upm'; box.textContent = j.error || 'The check failed.'; return; } drawUpdate(p, st, j); }); }
          box.textContent = 'Uploading… ' + Math.round(100 * i / n) + '%';
          return fetch(CORE + 'api.php?action=update_chunk&id=' + id + '&i=' + i + '&n=' + n, { method: 'POST', credentials: 'same-origin', headers: { 'X-Hub-CSRF': S.csrf, 'Content-Type': 'application/octet-stream' }, body: file.slice(i * piece, (i + 1) * piece) })
            .then(function (r) { return r.json(); }).then(function (j) { if (!j.ok) throw new Error(j.error || 'The upload failed.'); i++; return next(); });
        })().catch(function (e) { box.className = 'ix-err ix-upm'; box.textContent = e.message || 'The upload failed.'; });
      };
      p.querySelector('#ix-ufile').onchange = function (e) { if (e.target.files[0]) up(e.target.files[0]); };
      ['dragenter', 'dragover'].forEach(function (ev) { dz.addEventListener(ev, function (e) { e.preventDefault(); dz.classList.add('over'); }); });
      ['dragleave', 'drop'].forEach(function (ev) { dz.addEventListener(ev, function (e) { e.preventDefault(); dz.classList.remove('over'); }); });
      dz.addEventListener('drop', function (e) { if (e.dataTransfer.files[0]) up(e.dataTransfer.files[0]); });
    }
    var cancel = function () { api('update_cancel', {}).then(function () { pUpdate(p); }); };
    var ch = p.querySelector('#ix-uchg'); if (ch) ch.onclick = cancel;
    var cn = p.querySelector('#ix-ucn'); if (cn) cn.onclick = cancel;
    var au = p.querySelector('#ix-uauto'); if (au) au.onchange = function () { api('update_autoundo', { on: au.checked }); };
    var run = function (btn, back, pwEl, errEl, label) {
      var pw = pwEl.value; if (!pw) { errEl.className = 'ix-err'; errEl.textContent = 'Type your website password first.'; return; }
      btn.disabled = true; errEl.className = 'ix-note'; errEl.textContent = label + ' This takes a few seconds. Keep this page open.';
      api('update_apply', { password: pw, back: back }).then(function (j) {
        if (j.ok) { errEl.className = 'ix-note ix-ok'; errEl.textContent = '✓ Now on version ' + j.version + (j.selfCheck === 'ok' ? '. The site looked at itself afterwards and answered.' : '.') + (j.removed && j.removed.length ? ' ' + j.removed.length + ' old file' + (j.removed.length > 1 ? 's were' : ' was') + ' removed.' : '') + ' Reloading…'; try { sessionStorage.removeItem('ix-ov'); } catch (e) {} setTimeout(function () { location.reload(); }, 2500); return; }
        btn.disabled = false; errEl.className = 'ix-err'; errEl.textContent = j.error || 'The update did not go through.';
      }, function () { btn.disabled = false; errEl.className = 'ix-err'; errEl.textContent = 'Lost the connection while updating. Wait a minute, reload, and look at the version shown in Overview.'; });
    };
    var ap = p.querySelector('#ix-uap'); if (ap) ap.onclick = function () { run(ap, false, p.querySelector('#ix-upw'), p.querySelector('#ix-ue'), 'Applying the update…'); };
    var bk = p.querySelector('#ix-ubk'); if (bk) bk.onclick = function () { run(bk, true, p.querySelector('#ix-bpw'), p.querySelector('#ix-be'), 'Going back…'); };
  }
  function pFiles(p) {
    p.innerHTML = '<p class="ix-ld">Comparing your server with this version\'s file list…</p>';
    api('files_scan').then(function (j) {
      if (!j.ok) { p.innerHTML = '<p class="ix-err">' + esc(j.error || 'Could not check.') + '</p>'; return; }
      if (j.noList) { p.innerHTML = '<div class="ix-status"><span>!</span><span><b>This copy of the site has no file list yet.</b> Update once with the File Manager (or with the Update tab on a site that has one); after that this tab can show you which files do not belong.</span></div>'; return; }
      var ex = j.extra || [], odd = ex.length + j.changed.length + j.missing.length, pill = document.getElementById('ix-fnbp');
      if (pill) { pill.className = 'ix-secp ix-pill ' + (odd ? 'warn' : 'good'); pill.textContent = odd ? odd + ' to Look At' : 'All in Place'; }   // (1.86.3) the part heading on Server Check says it at a glance
      var stat = function (n, label, cls) { return '<div class="ix-chg ' + cls + '"><b>' + n + '</b><small>' + label + '</small></div>'; };
      var list = ex.map(function (e, i) {
        return '<label class="ix-fr"><input type="checkbox" data-i="' + i + '" checked><span class="ix-frp"><code>' + esc(e.path) + '</code><small>' + esc(e.why) + '</small></span><span class="ix-pill ' + (e.tone || '') + '">' + esc(e.tag) + '</span><span class="ix-mu ix-frs">' + size(e.size) + '</span></label>'; }).join('');
      p.innerHTML =
        '<div class="ix-chgs">' + stat(j.matched, 'files match version ' + esc(j.version), 'new') + stat(j.changed.length, 'changed by hand', j.changed.length ? 'updated' : 'zero') + stat(j.missing.length, 'missing', j.missing.length ? 'removed' : 'zero') + stat(ex.length, 'not part of this version', ex.length ? 'updated' : 'zero') + '</div>' +
        (ex.length ? '' : '<div class="ix-status"><span class="ix-ok">✓</span><span><b>Nothing on your server is out of place.</b> Every file there belongs to version ' + esc(j.version) + '.</span></div>') +
        (ex.length || j.changed.length || j.missing.length ? '<div class="ix-autob ix-secb">' +   // (1.86.13) the same rows as every other Settings tab
          (ex.length ? rowCard({ ic: ICON.file, title: 'Extra Files', desc: 'Not part of any version of the site. You see the list first and nothing goes until you confirm with your password.',
            act: '<span class="ix-mu"><a href="#" id="ix-fall">Select All</a> · <a href="#" id="ix-fnone">None</a></span>',
            body: '<div class="ix-frl">' + list + '</div><div class="ix-apl"><label for="ix-fpw">Website Password</label><div class="ix-row"><input type="password" id="ix-fpw" autocomplete="current-password" style="max-width:340px"><button type="button" data-hold class="ix-btn danger" id="ix-fdel">Delete Selected</button></div></div><p class="ix-err" id="ix-fe"></p>' }) : '') +
          (j.changed.length ? rowCard({ ic: ICON.edit, title: 'Changed by Hand', desc: 'These differ from what version ' + esc(j.version) + ' ships. If you did not change them yourself, apply the same version again from the Update tab to put them back.',
            body: '<div class="ix-frl">' + j.changed.map(function (c) { return '<div class="ix-fr"><span class="ix-frp"><code>' + esc(c.path) + '</code></span><span class="ix-mu ix-frs">' + size(c.size) + '</span></div>'; }).join('') + '</div>' }) : '') +
          (j.missing.length ? rowCard({ ic: ICON.search, title: 'Missing', desc: 'These belong to this version but are not on your server. Apply the same version again from the Update tab to bring them back.',
            body: '<div class="ix-frl">' + j.missing.map(function (m) { return '<div class="ix-fr"><span class="ix-frp"><code>' + esc(m) + '</code></span></div>'; }).join('') + '</div>' }) : '') +
          '</div>' : '') +
        (j.other && j.other.length ? '<p class="ix-note">Other items in your site folder (not part of this site, never listed for deletion or touched): ' + j.other.map(function (o) { return '<code>' + esc(o) + '</code>'; }).join(' ') + '</p>' : '') +
        '<p class="ix-note">Never listed or touched: <b>site-data</b>, <b>web/hub/media</b> (your pictures and logo), <b>web/hub/core/config.php</b>. Checked just now in ' + j.ms + ' ms. <a href="#" id="ix-fagain">Check Again</a></p>';
      var again = p.querySelector('#ix-fagain'); if (again) again.onclick = function (e) { e.preventDefault(); pFiles(p); };
      var all = p.querySelector('#ix-fall'); if (all) { all.onclick = function (e) { e.preventDefault(); p.querySelectorAll('.ix-fr input').forEach(function (c) { c.checked = true; }); }; p.querySelector('#ix-fnone').onclick = function (e) { e.preventDefault(); p.querySelectorAll('.ix-fr input').forEach(function (c) { c.checked = false; }); }; }
      var del = p.querySelector('#ix-fdel');
      if (del) del.onclick = function () {
        var er = p.querySelector('#ix-fe'), pick = [].map.call(p.querySelectorAll('.ix-fr input:checked'), function (c) { return ex[+c.dataset.i].path; });
        if (!pick.length) { er.className = 'ix-err'; er.textContent = 'Tick at least one file.'; return; }
        var pw = p.querySelector('#ix-fpw').value; if (!pw) { er.className = 'ix-err'; er.textContent = 'Type your website password.'; return; }
        del.disabled = true; er.className = 'ix-note'; er.textContent = 'Deleting…';
        api('files_delete', { paths: pick, password: pw }).then(function (r) {
          if (!r.ok) { del.disabled = false; del.dataset.armed = ''; del.textContent = 'Delete Selected'; er.className = 'ix-err'; er.textContent = r.error || 'Nothing was deleted.'; return; }
          toast(r.deleted.length + ' file' + (r.deleted.length === 1 ? '' : 's') + ' deleted.' + (r.skipped.length ? ' ' + r.skipped.length + ' could not be.' : '')); pFiles(p);
        }, function () { del.disabled = false; er.className = 'ix-err'; er.textContent = 'Lost the connection. Nothing was deleted.'; });
      };
    }, function () { p.innerHTML = '<p class="ix-err">Can\'t reach the server.</p>'; });
  }

