  var TZ_OFF = {};   // each zone's offset is worked out once
  function tzAll(cur) {
    var all = []; try { all = Intl.supportedValuesOf('timeZone'); } catch (e) {}
    if (!all.length) all = ['Asia/Kolkata', 'UTC', 'Europe/London', 'Europe/Berlin', 'America/New_York', 'America/Chicago', 'America/Los_Angeles', 'Asia/Dubai', 'Asia/Singapore', 'Asia/Tokyo', 'Australia/Sydney'];
    if (all.indexOf(cur) < 0) all.unshift(cur);
    return all;
  }
  function tzTop(cur) {
    var mine = ''; try { mine = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) {}
    return [cur].concat(mine && mine !== cur ? [mine] : []);   // the saved zone, then this device's own
  }
  function tzOff(z) {
    if (TZ_OFF[z] != null) return TZ_OFF[z];
    var v = ''; try { v = (new Intl.DateTimeFormat('en-US', { timeZone: z, timeZoneName: 'shortOffset' }).formatToParts(new Date()).filter(function (x) { return x.type === 'timeZoneName'; })[0] || {}).value || ''; } catch (e) {}
    TZ_OFF[z] = v; return v;
  }
  function tzOpt(cur, z, label) { return '<option value="' + esc(z) + '"' + (z === cur ? ' selected' : '') + '>' + esc(label || z.replace(/_/g, ' ')) + ' (' + esc(tzOff(z).replace('GMT', 'UTC') || 'UTC') + ')</option>'; }
  /* every time zone the browser knows, the saved one and this device's own first; each with its current offset from UTC.
     (1.82.7) Only the first group is built when Settings opens: the other ~400 zones (each one costs a time formatter) are added by tzMore below. */
  function tzOptions(cur) {
    return '<optgroup label="Saved and This Device">' + tzTop(cur).map(function (z) { return tzOpt(cur, z, z === 'Asia/Kolkata' ? 'India Standard Time, IST' : ''); }).join('') + '</optgroup><optgroup label="All Time Zones"></optgroup>';
  }
  /* (1.70.0) Overview > Start Here: under Guided Setup, Install on Your Phone and Keyboard Shortcuts (they were in General; they are help, not settings) */
  function helpCards(p) {
    // (1.87.0) five small tiles on Features (the ids stay: links and tests point at them)
    var tipsOff = K.tips.isOff(), hintsOn = K.hints.isOn();
    p.innerHTML = '<div class="ix-htiles">' +
      htile({ id: 'ix-tiph', c: '#f59e0b', ic: ICON.bell, title: 'First-Use Tips', desc: tipsOff ? 'Off. Turn them on and they show again, one at a time, as you visit each page.' : 'A short note next to a feature the first time you see it, one per visit.',
        act: '<button type="button" class="ix-btn" id="ix-tipall">' + (tipsOff ? 'Turn Tips On' : 'Show All Again') + '</button>' + (tipsOff ? '' : '<button type="button" class="ix-linkbtn" id="ix-tipoff">Turn Off</button>') }) +
      htile({ id: 'ix-hinth', c: '#8b5cf6', cls: 'ix-kbonly', ic: ICON.info, title: 'Hover Hints', top: '<input type="checkbox" class="ix-sw" id="ix-hintonoff"' + (hintsOn ? ' checked' : '') + ' aria-label="Hover Hints">',
        desc: 'A short sentence when you point at a setting or a button and wait a moment.',
        act: '<select class="ix-sel" id="ix-hintdelay" aria-label="How fast hints appear"' + (hintsOn ? '' : ' disabled') + '><option value="fast">Fast</option><option value="normal">Normal</option><option value="slow">Slow</option></select>' }) +
      htile({ id: 'ix-keyh', c: '#64748b', cls: 'ix-kbonly', ic: ICON.keyboard, title: 'Keyboard Shortcuts', desc: 'Search, go to a page and edit from the keyboard. Press <kbd>?</kbd> on any page.',
        act: '<button type="button" class="ix-btn" id="ix-keysb">View Shortcuts</button>' }) +
      htile({ id: 'ix-install', c: '#22c55e', ic: ICON.down, title: 'Install on Your Phone', desc: 'Opens like an app, with its own icon.',
        act: '<button type="button" class="ix-btn pri" id="ix-inst" hidden>' + svg(ICON.down) + 'Install</button>' +
          '<details class="ix-how"><summary>How to Install</summary><div class="ix-steps"><h4>iPhone or iPad</h4><p>In Safari, tap Share, then Add to Home Screen.</p>' +
          '<h4>Android</h4><p>In Chrome, open the menu (the three dots), then Install App or Add to Home Screen.</p>' +
          '<h4>Computer</h4><p>In Chrome or Edge, click the install icon at the right end of the address bar, or open the menu and choose Install.</p></div></details>' }) +
      // (1.72.0) Offline Reading: one switch for this device (the copy stays in this browser only)
      htile({ id: 'ix-offh', c: '#0ea5e9', ic: ICON.box, title: 'Offline Reading', top: '<input type="checkbox" class="ix-sw" id="ix-offsw"' + (OFFL().on() ? ' checked' : '') + (OFFL().can() ? '' : ' disabled') + ' aria-label="Offline Reading on this device">',
        desc: 'Home, Links, Info, Cards and Tasks without a connection, read-only, on this device. Log Out deletes the copy.',
        act: '<small id="ix-offst">' + (OFFL().can() ? 'Off' : 'Needs a secure (https) connection.') + '</small>' }) + '</div>';
    var redo = function () { helpCards(p); };
    p.querySelector('#ix-tipall').onclick = function () { K.tips.reset(); toast(tipsOff ? 'Tips are on.' : 'The tips will show again, one at a time.'); redo(); };
    if (p.querySelector('#ix-tipoff')) p.querySelector('#ix-tipoff').onclick = function () { K.tips.setOff(true); toast('Tips are off.'); redo(); };
    p.querySelector('#ix-hintonoff').onchange = function (e) { K.hints.setOn(e.target.checked); toast(e.target.checked ? 'Hints are on.' : 'Hints are off.'); p.querySelector('#ix-hintdelay').disabled = !e.target.checked; };
    var sel = p.querySelector('#ix-hintdelay'); sel.value = K.hints.delay();
    sel.onchange = function () { K.hints.setDelay(sel.value); toast('Hints appear ' + sel.value.toLowerCase() + '.'); };
    p.querySelector('#ix-keysb').onclick = function () { window.HUB.showKeys(); };
    var offSt = function () {
      var st = p.querySelector('#ix-offst'); if (!st || !OFFL().can()) return;
      if (!OFFL().on()) { st.textContent = 'Off'; return; }
      OFFL().count().then(function (n) { st.textContent = n ? 'On: ' + n + ' pages and files kept on this device.' : 'On: pages are kept as you open them.'; });
    };
    p.querySelector('#ix-offsw').onchange = function (e) {
      var on = e.target.checked; e.target.disabled = true;
      OFFL().set(on).then(function (ok) { e.target.disabled = false; if (on && !ok) { e.target.checked = false; OFFL().set(false); toast('This browser cannot keep the site for offline use.'); } else toast(on ? 'Offline Reading is on for this device.' : 'Offline Reading is off; the copy is deleted.'); offSt(); });
    };
    offSt();
    // the Install button shows only when this browser offers it (settings.js keeps the offer: beforeinstallprompt)
    var ib = p.querySelector('#ix-inst');
    var offer = function () { ib.hidden = !window.__hubInstall; };
    offer(); document.addEventListener('hub-install', offer);
    ib.onclick = function () {
      var ev = window.__hubInstall; if (!ev) return;
      window.__hubInstall = null; ib.hidden = true; ev.prompt();
      Promise.resolve(ev.userChoice).then(function (r) { if (r && r.outcome === 'accepted') toast('Installed.'); }, function () {});
    };
  }
  /* (1.80.8) Site at a Glance: read from the overview and the activity list that are already kept (no slow checks) */
  function glance(box) {
    if (!box) return;
    Promise.all([ovGet(), api('activity').catch(function () { return null; })]).then(function (r) {
      var ov = r[0], ac = r[1];
      if (!box.isConnected) return;
      if (!ov || !ov.ok) { box.innerHTML = '<p class="ix-err">Could not load.</p>'; return; }
      var login = ac && ac.ok ? (ac.events.filter(function (e) { return e.ev === 'login'; })[0] || null) : null, due = ov.backup.last && ov.backup.every && (Date.now() / 1000 - ov.backup.last) / 86400 >= ov.backup.every;
      var next = ov.protect.next, left = ov.protect.total - ov.protect.on;
      var cards = hCard('Last Backup', ov.backup.last ? esc(ago(ov.backup.last)) : 'Never', ov.backup.enc ? 'Encrypted' : 'Not encrypted', !ov.backup.last || due ? 'warn' : 'good', 'backup') +
        hCard('Last Login', login ? esc(ago(login.t)) : 'None Yet', login ? esc(login.who || '') + (login.ip ? ' · ' + esc(login.ip) : '') : 'Logins appear after you log in again', login ? 'good' : '', 'logsign') +
        hCard('Security', ov.protect.on + ' of ' + ov.protect.total, next ? esc(next.title + ' is off') : left ? left + ' to turn on' : 'Everything is on', left || next ? 'warn' : 'good', 'security') +   // (1.86.0) the Security card names HTTPS while it is off, though it is not counted
        hCard('Version', esc(ov.version), ov.update.newer ? esc(ov.update.newer) + ' is available' : 'Up to date', ov.update.newer ? 'warn' : 'good', 'updates');
      var need = ov.alerts.slice(0, 4).map(function (a) { return '<div class="ix-fix"><span class="ix-fixm ' + (a.level === 'warn' ? 'warn' : 'info') + '" aria-hidden="true">!</span><div class="ix-fixt"><span>' + esc(a.text) + '</span></div><button type="button" class="ix-btn" data-gl="' + esc(a.go) + '">Open</button></div>'; }).join('');
      var recent = ac && ac.ok ? ac.events.slice(0, 3).map(actRow).join('') : '';
      box.innerHTML = '<div class="ix-hcards">' + cards + '</div>' +
        '<div class="ix-sect">Needs You</div>' + (need || '<div class="ix-fix good"><span class="ix-fixm good" aria-hidden="true">✓</span><div class="ix-fixt"><span>Nothing needs you right now.</span></div></div>') +
        (recent ? '<div class="ix-sect">Recent Activity</div><div class="ix-checks">' + recent + '</div><div class="ix-row"><button type="button" class="ix-btn" data-gl="logsign">Open Logs</button></div>' : '');
      [].forEach.call(box.querySelectorAll('[data-go],[data-gl]'), function (b) { b.onclick = function () { go(b.dataset.go || b.dataset.gl); }; });
    }, function () { if (box.isConnected) box.innerHTML = '<p class="ix-err">Can\'t reach the server.</p>'; });
  }
  function pGeneral(p) {
    // (1.86.9) General is built from rowCard, the same rows as Security, Updates and Health (it was headings the frame turned into cards)
    p.innerHTML = '<div class="ix-autob ix-secb">' + rowCard({ cls: 'ix-glrow', ic: ICON.pulse, title: 'Overview', desc: 'Backup, login, security and what needs you.', body: '<div id="ix-gl">' + spinRow('Looking…') + '</div>' }) + '</div>' +
      '<div class="ix-sect">Your Site</div><div class="ix-autob ix-secb">' +
      rowCard({ ic: ICON.edit, title: 'Site Name', desc: 'Shown in the bar, Telegram messages and backup names.', act: '<input type="text" id="ix-name" maxlength="30" value="' + esc(draft.siteName) + '" aria-label="Site Name">' }) +
      rowCard({ ic: ICON.image, title: 'Site Logo', desc: 'Shown in the bar and the browser tab. PNG, JPG, WebP or GIF.', act:
        '<span class="ix-logoprev" id="ix-lp">' + (S.logo ? '<img src="' + esc(ROOT + S.logo) + '" alt="">' : '<span>' + esc((S.siteName || 'M').charAt(0).toUpperCase()) + '</span>') + '</span>' +
        '<button type="button" class="ix-btn" id="ix-lu">' + svg(ICON.image) + 'Change Logo</button><button type="button" class="ix-btn" id="ix-lx"' + (S.logo ? '' : ' hidden') + '>Remove</button>' +
        '<input type="file" id="ix-lf2" accept="image/png,image/jpeg,image/webp,image/gif" hidden>' }) +
      rowCard({ ic: ICON.clock, title: 'Time Zone', desc: 'Today, due times, backups and Telegram all follow it.', act: '<select id="ix-tz" class="ix-sel" aria-label="Time Zone">' + tzOptions(draft.tz || 'Asia/Kolkata') + '</select>' }) +
      '</div>';   // (1.80.6) no Site Address card: the address is the one in the browser, and the version is in the footer
    glance(p.querySelector('#ix-gl'));
    var tzSel = p.querySelector('#ix-tz'), tzFilled = false, tzRows = null, tzAt = 0;
    // the long list is added after the page is drawn, 60 zones at a time while the page is idle; touching the list adds the rest at once
    var tzMore = function (all) {
      if (!tzSel.isConnected) return;
      var cur = draft.tz || 'Asia/Kolkata';
      if (!tzRows) { var top = tzTop(cur); tzRows = tzAll(cur).filter(function (z) { return top.indexOf(z) < 0; }); }
      var grp = tzSel.querySelector('optgroup:last-child'), end = all ? tzRows.length : Math.min(tzRows.length, tzAt + 60);
      if (end > tzAt) grp.insertAdjacentHTML('beforeend', tzRows.slice(tzAt, end).map(function (z) { return tzOpt(cur, z); }).join(''));
      tzAt = end; tzFilled = tzAt >= tzRows.length;
      if (!tzFilled) setTimeout(function () { tzMore(false); }, 30);
    };
    var tzFill = function () { if (!tzFilled) tzMore(true); };
    ['focus', 'pointerenter', 'touchstart', 'keydown'].forEach(function (ev) { tzSel.addEventListener(ev, tzFill, { once: true }); });
    if (window.requestIdleCallback) requestIdleCallback(function () { tzMore(false); }, { timeout: 1500 }); else setTimeout(function () { tzMore(false); }, 400);
    tzSel.onchange = function (e) { draft.tz = e.target.value; };
    p.querySelector('#ix-name').oninput = function (e) { draft.siteName = e.target.value; };
    p.querySelector('#ix-lu').onclick = function () { p.querySelector('#ix-lf2').click(); };
    p.querySelector('#ix-lf2').onchange = function (e) {
      var f = e.target.files[0]; if (!f) return;
      smallImage(f, 192, function (data) {
        api('logo', { data: data }).then(function (j) {
          if (!j.ok) { toast(saveFail(j, 'The logo was not changed.'), true); return; }
          S.logo = draft.logo = j.state.logo; remember(S); redraw(); applyFavicon(); subPane('general'); toast('Logo updated.');
        }, function () { toast("Can't reach the server. The logo was not changed.", true); });
      });
    };
    p.querySelector('#ix-lx').onclick = function () {
      api('logo', { remove: true }).then(function (j) { if (j.ok) { S.logo = draft.logo = ''; remember(S); redraw(); subPane('general'); toast('Logo removed.'); } });
    };
  }
