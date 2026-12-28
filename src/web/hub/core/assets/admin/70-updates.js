  /* ---------- Updates ---------- */
  function rnd16() { var a = new Uint8Array(8); crypto.getRandomValues(a); return [].map.call(a, function (b) { return ('0' + b.toString(16)).slice(-2); }).join(''); }
  function pUpdate(p) {
    p.innerHTML = '<p class="ix-ld">' + tr('Looking at what this server allows…') + '</p>';
    // the changelog only adds the notes: without it the page still updates and goes back
    Promise.all([api('update_status'), clLoad().catch(function () { return null; })]).then(function (r) {
      var st = r[0]; st.cl = r[1];
      if (!st.ok) { p.innerHTML = '<p class="ix-err">' + esc(trm(st.error || 'Could not load.')) + '</p>'; return; }
      drawUpdate(p, st, null);
    }, function () { p.innerHTML = '<p class="ix-err">' + tr('Can\'t reach the server.') + '</p>'; });
  }

  /* (1.88.0) Updates is one timeline: a new version on top with its button, yours ("You Are Here") with its notes, then the older ones; Go Back sits on
     the version that is saved. Each version is one box with the shared row; the zip and the daily check are two quiet rows under it. */
  function upBox(id, rows) { return '<div class="ix-autob ix-secb ix-upb" data-body="' + id + '">' + rows + '</div>'; }
  function upPill(t, cls) { return ' <span class="ix-pill ' + cls + '">' + t + '</span>'; }
  function ghLink(g, newer) {
    /* (1.86.2) the project's page is a button with the GitHub mark (drawn here, nothing fetched); it says where it goes and what is there */
    return /^[\w.-]+\/[\w.-]+$/.test(g.repo || '') ? '<a class="ix-btn ix-ghb" href="https://github.com/' + esc(g.repo) + (newer ? '/releases/latest' : '') + '" target="_blank" rel="noopener" title="' + (newer ? tr('Read the full release notes on GitHub') : tr('The project\'s page on GitHub: source code, releases and issues')) + '">' +
      '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"/></svg>' + (newer ? tr('Release Notes') : tr('View on GitHub')) + '</a>' : '';
  }
  /* the one line a new version brings with it ("A; B; C") as a short list */
  function upPoints(t) {
    var a = String(t || '').split(/;\s+/).filter(Boolean); if (!a.length) return '';
    return '<div class="ix-md ix-clnb"><ul>' + a.map(function (x) { return '<li>' + mdInline(x.charAt(0).toUpperCase() + x.slice(1).replace(/\.$/, '') + '.') + '</li>'; }).join('') + '</ul></div>';
  }
  function upNew(st) {
    var g = st.gh || {}, l = g.latest; if (!(g.newer && l)) return '';
    return '<div class="ix-tln new">' + upBox('new', rowCard({ plain: true, title: esc(tr('Version {version}', { version: l.version })) + upPill(tr('New Version'), 'warn'),
      desc: (l.published ? esc(tr('Published {date}.', { date: clDate(l.published.slice(0, 10)) })) + ' ' : '') + tr('You review it before it installs.'),
      act: ghLink(g, true) + (g.phpOk ? '<button type="button" class="ix-btn pri" id="ix-ghi">' + svg(ICON.upload) + tr('Update Now') + '</button>' : ''),
      body: upPoints(l.notes) + (g.phpOk ? '' : '<div class="ix-status"><span>!</span><span>' + esc(tr('Version {version} needs PHP {need} or newer; this server has {have}.', { version: l.version, need: l.minPhp, have: st.php })) + '</span></div>') + '<p class="ix-err" id="ix-ghie"></p>' })) + '</div>';
  }
  function upMe(st, now, i) {
    var g = st.gh || {}, newer = !!(g.newer && g.latest), last = st.last;
    return '<div class="ix-tln me"' + (now ? ' data-i="' + i + '"' : '') + '>' + upBox('gh', rowCard({ plain: true, title: esc(tr('Version {version}', { version: st.version })) + upPill(tr('You Are Here'), 'good'),
      desc: last ? esc(tr(last.how === 'back' ? 'You went back to it {when}.' : 'Installed {when}.', { when: ago(last.at) })) : '',
      act: st.staged ? '' : '<span class="ix-upwhen">' + (g.at ? esc(tr('Checked {when}', { when: ago(g.at) })) : tr('Not checked yet')) + '</span>' + (newer ? '' : ghLink(g, false)) + '<button type="button" class="ix-btn" id="ix-ghc"' + (g.curl ? '' : ' disabled') + '>' + tr('Check Now') + '</button>',
      body: (g.curl ? '' : '<div class="ix-status"><span>!</span><span>' + tr('This server\'s PHP has no curl, so it cannot reach GitHub. You can still update with a zip, below.') + '</span></div>') +
        '<p class="ix-err" id="ix-ghe">' + (g.err ? tr('Couldn\'t check') + ': ' + esc(trm(g.err)) : '') + '</p>' + (now ? '<div class="ix-md ix-clnb">' + mdBlocks(now.body) + '</div>' : '') })) + '</div>';
  }
  /* the version Go Back returns to: one line like the others, with its own button; the arrow opens its notes */
  function upBack(prev, e, i) {
    return '<div class="ix-tln saved">' + upBox('back', rowCard({ plain: true, title: '<span class="ix-cl-v">' + esc(prev.version) + '</span><span class="ix-cl-d">' + (e ? mdInline(e.summary || e.label || '') : '') + '</span>',
      act: upPill(tr('Saved'), 'warn') + '<button type="button" class="ix-btn" data-xo="back">' + tr('Go Back') + '</button>' + (e ? '<button type="button" class="ix-upar" aria-expanded="false" aria-label="' + esc(tr('What Changed in {version}', { version: prev.version })) + '"></button>' : ''), hide: true,
      body: '<p class="ix-note">' + esc(tr('Saved {when} ({size}), before the last update. Going back does not change your data.', { when: ago(prev.at), size: size(prev.bytes) })) + '</p><div class="ix-apl"><label for="ix-bpw">' + tr('Website Password') + '</label><div class="ix-row"><input type="password" id="ix-bpw" autocomplete="current-password" style="max-width:340px"><button type="button" class="ix-btn" id="ix-ubk">' + esc(tr('Go Back to {version}', { version: prev.version })) + '</button></div></div><p class="ix-err" id="ix-be"></p>' }) +
      (e ? '<details class="ix-cl ix-clin" data-i="' + i + '"><summary>' + esc(tr('What Changed in {version}', { version: prev.version })) + '</summary><div class="ix-cl-b ix-md"></div></details>' : '')) + '</div>';
  }
  function upDaily(g) {
    return rowCard({ cls: 'ix-updaily', ic: ICON.clock, title: tr('Check GitHub Once a Day'), desc: tr(g.auto ? 'On: the site asks GitHub once a day whether a new version is out.' : 'Off: GitHub is asked only when you press Check Now.') + ' ' + tr('Nothing ever installs by itself.'),
      act: '<label class="ix-tg ix-tgr"><input type="checkbox" id="ix-gha" aria-label="' + tr('Check GitHub Once a Day') + '"' + (g.auto ? ' checked' : '') + '></label>' });
  }
  /* after a check: the menu label and the header say it at once, not after a reload */
  function ghGot(st, j) { st.gh = j; if (OV && OV.update) { OV.update.newer = j.newer && j.latest ? j.latest.version : null; decorateNav(); } }
  function ghWire(p, st) {
    var e = function (m, id) { var x = p.querySelector(id || '#ix-ghe'); if (x) x.textContent = m || ''; };
    var c = p.querySelector('#ix-ghc'), a = p.querySelector('#ix-gha'), i = p.querySelector('#ix-ghi');
    if (c) c.onclick = function () { c.disabled = true; c.textContent = tr('Checking…'); api('gh_check', {}).then(function (j) { if (j && j.repo) ghGot(st, j); drawUpdate(p, st, null); }, function () { c.disabled = false; c.textContent = tr('Check Now'); e(tr('Can\'t reach the server.')); }); };
    if (a) a.onchange = function () { api('gh_auto', { on: a.checked }).then(function (j) { if (j && j.repo) st.gh = j; }); };
    if (i) i.onclick = function () {
      i.disabled = true; i.textContent = tr('Downloading and Checking…'); e('', '#ix-ghie');
      api('gh_install', {}).then(function (j) {
        if (!j.ok) { i.disabled = false; i.textContent = tr('Update Now'); e(trm(j.error || 'The download did not work.'), '#ix-ghie'); return; }
        drawUpdate(p, st, j);
      }, function () { i.disabled = false; i.textContent = tr('Update Now'); e(tr('Lost the connection while downloading. Nothing was changed.'), '#ix-ghie'); });
    };
    if (st.gh && st.gh.auto && st.gh.due && st.gh.curl && !st.ghTried) { st.ghTried = true; api('gh_check', { auto: true }).then(function (j) { if (j && j.repo) { ghGot(st, j); drawUpdate(p, st, null); } }); }
  }
  function drawUpdate(p, st, chk) {
    var staged = (chk && chk.staged) || st.staged, plan = (chk && chk.plan) || st.plan, prev = st.previous;
    var problems = [];
    if (!st.canInflate) problems.push(tr('This server cannot unpack zip files (PHP\'s zlib is missing). Ask your host to turn it on.'));
    if (st.unwritable && st.unwritable.length) problems.push(tr('The site is not allowed to change files in {folders}. Ask your host to allow it, or update with the File Manager.', { folders: '<code>' + st.unwritable.map(esc).join('</code>, <code>') + '</code>' }));
    if (!st.hasManifest) problems.push(tr('This copy of the site has no file list yet, so it cannot tell which files are its own. Update once with the File Manager; after that the site can update itself.'));
    var steps = [tr('Upload the Zip'), tr('Check it'), tr('Review the Changes'), tr('Apply')], at = staged ? 3 : 1;
    var stepsHtml = stepBar(steps, at - 1, { locked: true, done: steps.map(function (t, i) { return i + 1 < at; }) });   // (1.66.0) the shared step bar
    var changes = function (k, label) { var l = (plan && plan[k]) || []; return '<div class="ix-chg ' + k + '"><b>' + l.length + '</b><small>' + label + '</small></div>'; };
    var review = '';
    if (staged) {
      var rows = []; [['updated', tr('Updated')], ['new', tr('New')], ['removed', tr('Removed')]].forEach(function (k) { ((plan && plan[k[0]]) || []).slice(0, 60).forEach(function (f) { rows.push('<div class="ix-chr ' + k[0] + '"><span>' + k[1] + '</span><code>' + esc(f) + '</code></div>'); }); });
      review = '<div class="ix-zipcard"><div><b>' + esc(staged.name) + '</b> <span class="ix-mu">· ' + size(staged.size) + ' · ' + esc(tr('Version {version}', { version: staged.version })) + '</span>' +
          '<div class="ix-fp">' + tr('Fingerprint (SHA-256):') + ' <code>' + esc(staged.sha256) + '</code></div></div><button type="button" class="ix-btn" id="ix-uchg">' + tr('Choose Another') + '</button></div>' +
        (chk && chk.checks ? '<h4>' + tr('Checked before anything changes') + '</h4><div class="ix-checks">' + chk.checks.map(function (k) { return '<div><span class="' + (k.ok ? 'ix-ok' : 'ix-bad') + '">' + (k.ok ? '✓' : '✗') + '</span><span><b>' + esc(trm(k.title)) + '</b> <small>' + esc(trm(k.note)) + '</small></span></div>'; }).join('') + '</div>'
          : '<p class="ix-note">' + tr('This update passed every check when you uploaded it.') + '</p>') +
        (chk && chk.relation === 'same' ? '<p class="ix-note">' + tr('<b>This is the same version you have.</b> Applying it repairs your files.') + '</p>' : '') +
        ((chk && chk.notes) || st.notes ? '<h4>' + tr('What Is in This Update') + '</h4><div class="ix-md ix-newbody">' + mdBlocks((chk && chk.notes) || st.notes) + '</div>' : '') +
        '<h4>' + tr('What Will Change') + '</h4><div class="ix-chgs">' + changes('updated', tr('files updated')) + changes('new', tr('new files')) + changes('removed', tr('old files removed')) + '<div class="ix-chg zero"><b>0</b><small>' + tr('of your data touched') + '</small></div></div>' +
        (rows.length ? '<details class="ix-more"><summary>' + tr('Show the Files') + '</summary><div class="ix-chl">' + rows.join('') + '</div></details>' : '') +
        '<p class="ix-note">' + tr('Never touched: <b>site-data</b> (all your data), <b>web/hub/media</b> (your pictures and logo), <b>web/hub/core/config.php</b> and the Tools settings made from your settings.') + (chk && chk.noOldList ? ' ' + tr('This copy had no file list, so no old files can be removed this time.') : '') + '</p>' +
        '<div class="ix-apl"><label for="ix-upw">' + tr('Website Password') + '</label><div class="ix-row"><input type="password" id="ix-upw" autocomplete="current-password" placeholder="' + tr('Needed to change the site\'s code') + '" style="max-width:340px"><button type="button" class="ix-btn pri" id="ix-uap">' + tr('Apply Update') + '</button><button type="button" class="ix-btn" id="ix-ucn">' + tr('Cancel') + '</button></div></div>' +
        '<label class="ix-tg"><span>' + tr('Go Back by Itself') + '<small>' + tr('Returns to the old version if the site stops answering.') + '</small></span><input type="checkbox" id="ix-uauto"' + (st.autoUndo ? ' checked' : '') + '></label>' +
        '<p class="ix-err" id="ix-ue"></p>';
    } else {
      review = '<label class="ix-dropz" id="ix-udz"><input type="file" id="ix-ufile" accept=".zip,application/zip"><b>' + tr('Drop the Update Zip Here') + '</b><span>' + tr('or click to choose it') + '</span></label>' +
        '<p class="ix-note">' + tr('After the check you see its fingerprint (SHA-256), which you can compare with the one you were given. Nothing changes until you apply it.') + '</p><div class="ix-upm" id="ix-upm"></div>';
    }
    var ov = st.openU || (st.openU = {}), E = (st.cl && st.cl.entries) || [], at0 = -1, atP = -1;
    E.forEach(function (e, i) { if (e.ver === st.version) at0 = i; if (prev && e.ver === prev.version) atP = i; });
    st.staged = staged || null;
    var zipRow = rowCard({ cls: 'ix-upzip', plain: !!staged, ic: ICON.box, title: staged ? esc(tr('Version {version}', { version: staged.version })) + upPill(tr('Ready to Apply'), 'warn') : tr('Have a Zip Instead?'),
      desc: staged ? tr('Checked. Review what changes below, then type your website password to apply it.') : tr('Update from a zip you downloaded yourself. Only use one from a source you trust: it replaces the site\'s own code.'),
      act: staged ? '' : '<button type="button" class="ix-btn" data-xo="zip">' + tr('Choose a Zip') + '</button>', body: stepsHtml + review, hide: !staged });
    var rest = clOlder(E, st.version, [st.version].concat(prev ? [prev.version] : []));
    var nodes = rest.one.concat([{ v: st.version, html: upMe(st, E[at0], at0) }], prev && prev.version !== st.version ? [{ v: prev.version, html: upBack(prev, E[atP], atP) }] : []);
    nodes.sort(function (a, b) { return clCmp(b.v, a.v); });   // after Go Back the saved version is the newer one, so it stands above yours
    p.innerHTML =
      (problems.length ? '<div class="ix-upprob">' + problems.map(function (m) { return '<div class="ix-status"><span>!</span><span>' + m + '</span></div>'; }).join('') + '</div>' : '') +
      (E.length ? clBar() : '') +
      '<div class="ix-tl" id="ix-cll">' + (staged ? '<div class="ix-tln new">' + upBox('zip', zipRow) + '</div>' : upNew(st)) + nodes.map(function (n) { return n.html; }).join('') + rest.groups + '</div>' +
      (E.length ? '' : '<p class="ix-note">' + tr('The notes of each version could not be read. Updating and going back still work.') + '</p>') +
      (staged ? '' : upBox('zip', zipRow) + upBox('daily', upDaily(st.gh || {})));
    clWire(p, E);
    /* long notes show their first part, so the older versions stay in view */
    var nb = p.querySelector('.ix-tln.me .ix-clnb');
    if (nb && nb.scrollHeight > 460) {
      var mb = document.createElement('button'); mb.type = 'button'; mb.className = 'ix-btn ix-clall'; mb.textContent = tr('Show All Notes'); mb.setAttribute('aria-expanded', 'false'); nb.classList.add('clip'); nb.after(mb);
      mb.onclick = function () { var clip = nb.classList.toggle('clip'); mb.textContent = clip ? tr('Show All Notes') : tr('Show Less'); mb.setAttribute('aria-expanded', String(!clip)); };
    }
    var ar = p.querySelector('.ix-upar'), ad = p.querySelector('.ix-clin');
    if (ar) { ar.onclick = function () { ad.open = !ad.open; }; ad.addEventListener('toggle', function () { ar.setAttribute('aria-expanded', String(ad.open)); }); }
    bindRows(p, ov);
    if (!staged) ghWire(p, st);
    var dz = p.querySelector('#ix-udz');
    if (dz) {
      var up = function (file) {
        var box = p.querySelector('#ix-upm'), piece = st.chunk || 1048576, n = Math.max(1, Math.ceil(file.size / piece)), id = rnd16(), i = 0;
        box.className = 'ix-upm';
        if (!/\.zip$/i.test(file.name)) { box.className = 'ix-err ix-upm'; box.textContent = tr('Choose the site update zip (a file ending in .zip).'); return; }
        (function next() {
          if (i >= n) { box.textContent = tr('Checking the update…'); return api('update_check', { name: file.name }).then(function (j) { if (!j.ok) { box.className = 'ix-err ix-upm'; box.textContent = trm(j.error || 'The check failed.'); return; } drawUpdate(p, st, j); }); }
          box.textContent = tr('Uploading…') + ' ' + Math.round(100 * i / n) + '%';
          return fetch(CORE + 'api.php?action=update_chunk&id=' + id + '&i=' + i + '&n=' + n, { method: 'POST', credentials: 'same-origin', headers: { 'X-Hub-CSRF': S.csrf, 'Content-Type': 'application/octet-stream' }, body: file.slice(i * piece, (i + 1) * piece) })
            .then(function (r) { return r.json(); }).then(function (j) { if (!j.ok) throw new Error(j.error || 'The upload failed.'); i++; return next(); });
        })().catch(function (e) { box.className = 'ix-err ix-upm'; box.textContent = trm(e.message || 'The upload failed.'); });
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
      var pw = pwEl.value; if (!pw) { errEl.className = 'ix-err'; errEl.textContent = tr('Type your website password first.'); return; }
      btn.disabled = true; errEl.className = 'ix-note'; errEl.textContent = label + ' ' + tr('This takes a few seconds. Keep this page open.');
      api('update_apply', { password: pw, back: back }).then(function (j) {
        if (j.ok) { errEl.className = 'ix-note ix-ok'; errEl.textContent = '✓ ' + tr('Now on version {version}.', { version: j.version }) + (j.selfCheck === 'ok' ? ' ' + tr('The site looked at itself afterwards and answered.') : '') + (j.removed && j.removed.length ? ' ' + tr('{n} old file was removed.|{n} old files were removed.', { n: j.removed.length }) : '') + ' ' + tr('Reloading…'); try { sessionStorage.removeItem('ix-ov'); } catch (e) {} setTimeout(function () { location.reload(); }, 2500); return; }
        btn.disabled = false; errEl.className = 'ix-err'; errEl.textContent = trm(j.error || 'The update did not go through.');
      }, function () { btn.disabled = false; errEl.className = 'ix-err'; errEl.textContent = tr('Lost the connection while updating. Wait a minute, reload, and look at the version shown in Overview.'); });
    };
    var ap = p.querySelector('#ix-uap'); if (ap) ap.onclick = function () { run(ap, false, p.querySelector('#ix-upw'), p.querySelector('#ix-ue'), tr('Applying the update…')); };
    var bk = p.querySelector('#ix-ubk'); if (bk) bk.onclick = function () { run(bk, true, p.querySelector('#ix-bpw'), p.querySelector('#ix-be'), tr('Going back…')); };
  }
  /* the files on the server compared with this version's list (j: what files_scan answered), drawn into Health; again() reads the page anew */
  function drawFiles(p, j, again) {
    if (!j.ok) { p.innerHTML = '<p class="ix-err">' + esc(trm(j.error || 'Could not check.')) + '</p>'; return; }
    if (j.noList) { p.innerHTML = '<div class="ix-status"><span>!</span><span>' + tr('<b>This copy of the site has no file list yet.</b> Update once with the File Manager (or with Updates on a site that has one); after that Health can show you which files do not belong.') + '</span></div>'; return; }
    var ex = j.extra || [];
    var stat = function (n, label, cls) { return '<div class="ix-chg ' + cls + '"><b>' + n + '</b><small>' + label + '</small></div>'; };
    var list = ex.map(function (e, i) {
      return '<label class="ix-fr"><input type="checkbox" data-i="' + i + '" checked><span class="ix-frp"><code>' + esc(e.path) + '</code><small>' + esc(trm(e.why)) + '</small></span><span class="ix-pill ' + (e.tone || '') + '">' + esc(tr(e.tag)) + '</span><span class="ix-mu ix-frs">' + size(e.size) + '</span></label>'; }).join('');
    p.innerHTML =
      '<div class="ix-chgs">' + stat(j.matched, esc(tr('files match version {version}', { version: j.version })), 'new') + stat(j.changed.length, tr('changed by hand'), j.changed.length ? 'updated' : 'zero') + stat(j.missing.length, tr('missing'), j.missing.length ? 'removed' : 'zero') + stat(ex.length, tr('not part of this version'), ex.length ? 'updated' : 'zero') + '</div>' +
      (ex.length ? '' : '<div class="ix-status"><span class="ix-ok">✓</span><span>' + tr('<b>Nothing on your server is out of place.</b> Every file there belongs to version {version}.', { version: esc(j.version) }) + '</span></div>') +
      (ex.length || j.changed.length || j.missing.length ? '<div class="ix-autob ix-secb">' +   // (1.86.13) the same rows as every other Settings tab
        (ex.length ? rowCard({ ic: ICON.file, title: tr('Extra Files'), desc: tr('Not part of any version of the site. You see the list first and nothing goes until you confirm with your password.'),
          act: '<span class="ix-mu"><a href="#" id="ix-fall">' + tr('Select All') + '</a> · <a href="#" id="ix-fnone">' + tr('None') + '</a></span>',
          body: '<div class="ix-frl">' + list + '</div><div class="ix-apl"><label for="ix-fpw">' + tr('Website Password') + '</label><div class="ix-row"><input type="password" id="ix-fpw" autocomplete="current-password" style="max-width:340px"><button type="button" class="ix-btn danger" id="ix-fdel">' + tr('Delete Selected') + '</button></div></div><p class="ix-err" id="ix-fe"></p>' }) : '') +
        (j.changed.length ? rowCard({ ic: ICON.edit, title: tr('Changed by Hand'), desc: esc(tr('These differ from what version {version} ships. If you did not change them yourself, apply the same version again from Updates to put them back.', { version: j.version })),
          body: '<div class="ix-frl">' + j.changed.map(function (c) { return '<div class="ix-fr"><span class="ix-frp"><code>' + esc(c.path) + '</code></span><span class="ix-mu ix-frs">' + size(c.size) + '</span></div>'; }).join('') + '</div>' }) : '') +
        (j.missing.length ? rowCard({ ic: ICON.search, title: tr('Missing'), desc: tr('These belong to this version but are not on your server. Apply the same version again from Updates to bring them back.'),
          body: '<div class="ix-frl">' + j.missing.map(function (m) { return '<div class="ix-fr"><span class="ix-frp"><code>' + esc(m) + '</code></span></div>'; }).join('') + '</div>' }) : '') +
        '</div>' : '') +
      (j.other && j.other.length ? '<p class="ix-note">' + tr('Other items in your site folder (not part of this site, never listed for deletion or touched):') + ' ' + j.other.map(function (o) { return '<code>' + esc(o) + '</code>'; }).join(' ') + '</p>' : '') +
      '<p class="ix-note">' + tr('Never listed or touched: <b>site-data</b>, <b>web/hub/media</b> (your pictures and logo), <b>web/hub/core/config.php</b>. Compared just now in {ms} ms.', { ms: j.ms }) + '</p>';
    var all = p.querySelector('#ix-fall'); if (all) { all.onclick = function (e) { e.preventDefault(); p.querySelectorAll('.ix-fr input').forEach(function (c) { c.checked = true; }); }; p.querySelector('#ix-fnone').onclick = function (e) { e.preventDefault(); p.querySelectorAll('.ix-fr input').forEach(function (c) { c.checked = false; }); }; }
    var del = p.querySelector('#ix-fdel');
    if (del) del.onclick = function () {
      var er = p.querySelector('#ix-fe'), pick = [].map.call(p.querySelectorAll('.ix-fr input:checked'), function (c) { return ex[+c.dataset.i].path; });
      if (!pick.length) { er.className = 'ix-err'; er.textContent = tr('Tick at least one file.'); return; }
      var pw = p.querySelector('#ix-fpw').value; if (!pw) { er.className = 'ix-err'; er.textContent = tr('Type your website password.'); return; }
      del.disabled = true; er.className = 'ix-note'; er.textContent = tr('Deleting…');
      api('files_delete', { paths: pick, password: pw }).then(function (r) {
        if (!r.ok) { del.disabled = false; del.dataset.armed = ''; del.textContent = tr('Delete Selected'); er.className = 'ix-err'; er.textContent = trm(r.error || 'Nothing was deleted.'); return; }
        toast(r.deleted.length + (r.deleted.length === 1 ? ' file deleted.' : ' files deleted.') + (r.skipped.length ? ' Not deleted: ' + r.skipped.length + '.' : ''), !!r.skipped.length); again();
      }, function () { del.disabled = false; er.className = 'ix-err'; er.textContent = tr('Lost the connection. Nothing was deleted.'); });
    };
  }

