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
    return '<optgroup label="' + tr('Saved and This Device') + '">' + tzTop(cur).map(function (z) { return tzOpt(cur, z, z === 'Asia/Kolkata' ? 'India Standard Time, IST' : ''); }).join('') + '</optgroup><optgroup label="' + tr('All Time Zones') + '"></optgroup>';
  }
  /* (1.70.0) Overview > Start Here: under Guided Setup, Install on Your Phone and Keyboard Shortcuts (they were in General; they are help, not settings) */
  function helpCards(p) {
    // (1.87.0) five small tiles on Features (the ids stay: links and tests point at them)
    var tipsOff = K.tips.isOff(), hintsOn = K.hints.isOn();
    p.innerHTML = '<div class="ix-htiles">' +
      htile({ id: 'ix-tiph', c: '#f59e0b', ic: ICON.bell, title: tr('First-Use Tips'), desc: tipsOff ? tr('Off. Turn them on and they show again, one at a time, as you visit each page.') : tr('A short note next to a feature the first time you see it, one per visit.'),
        act: '<button type="button" class="ix-btn" id="ix-tipall">' + (tipsOff ? tr('Turn Tips On') : tr('Show All Again')) + '</button>' + (tipsOff ? '' : '<button type="button" class="ix-linkbtn" id="ix-tipoff">' + tr('Turn Off') + '</button>') }) +
      htile({ id: 'ix-hinth', c: '#8b5cf6', cls: 'ix-kbonly', ic: ICON.info, title: tr('Hover Hints'), top: '<input type="checkbox" class="ix-sw" id="ix-hintonoff"' + (hintsOn ? ' checked' : '') + ' aria-label="' + tr('Hover Hints') + '">',
        desc: tr('A short sentence when you point at a setting or a button and wait a moment.'),
        act: '<select class="ix-sel" id="ix-hintdelay" aria-label="' + tr('How fast hints appear') + '"' + (hintsOn ? '' : ' disabled') + '><option value="fast">' + tr('Fast') + '</option><option value="normal">' + tr('Normal') + '</option><option value="slow">' + tr('Slow') + '</option></select>' }) +
      htile({ id: 'ix-keyh', c: '#64748b', cls: 'ix-kbonly', ic: ICON.keyboard, title: tr('Keyboard Shortcuts'), desc: tr('Search, go to a page and edit from the keyboard. Press {key} on any page.', { key: '<kbd>?</kbd>' }),
        act: '<button type="button" class="ix-btn" id="ix-keysb">' + tr('View Shortcuts') + '</button>' }) +
      htile({ id: 'ix-install', c: '#22c55e', ic: ICON.down, title: tr('Install on Your Phone'), desc: tr('Opens like an app, with its own icon.'),
        act: '<button type="button" class="ix-btn pri" id="ix-inst" hidden>' + svg(ICON.down) + tr('Install') + '</button>' +
          '<details class="ix-how"><summary>' + tr('How to Install') + '</summary><div class="ix-steps"><h4>' + tr('iPhone or iPad') + '</h4><p>' + tr('In Safari, tap Share, then Add to Home Screen.') + '</p>' +
          '<h4>' + tr('Android') + '</h4><p>' + tr('In Chrome, open the menu (the three dots), then Install App or Add to Home Screen.') + '</p>' +
          '<h4>' + tr('Computer') + '</h4><p>' + tr('In Chrome or Edge, click the install icon at the right end of the address bar, or open the menu and choose Install.') + '</p></div></details>' }) +
      // (1.72.0) Offline Reading: one switch for this device (the copy stays in this browser only)
      htile({ id: 'ix-offh', c: '#0ea5e9', ic: ICON.box, title: tr('Offline Reading'), top: '<input type="checkbox" class="ix-sw" id="ix-offsw"' + (OFFL().on() ? ' checked' : '') + (OFFL().can() ? '' : ' disabled') + ' aria-label="' + tr('Offline Reading on this device') + '">',
        desc: tr('Home, Links, Info, Cards and Tasks without a connection, read-only, on this device. Log Out deletes the copy.'),
        act: '<small id="ix-offst">' + (OFFL().can() ? tr('Off') : tr('Needs a secure (https) connection.')) + '</small>' }) + '</div>';
    var redo = function () { helpCards(p); };
    p.querySelector('#ix-tipall').onclick = function () { K.tips.reset(); toast(tipsOff ? 'Tips are on.' : 'The tips will show again, one at a time.'); redo(); };
    if (p.querySelector('#ix-tipoff')) p.querySelector('#ix-tipoff').onclick = function () { K.tips.setOff(true); toast('Tips are off.'); redo(); };
    p.querySelector('#ix-hintonoff').onchange = function (e) { K.hints.setOn(e.target.checked); toast(e.target.checked ? 'Hints are on.' : 'Hints are off.'); p.querySelector('#ix-hintdelay').disabled = !e.target.checked; };
    var sel = p.querySelector('#ix-hintdelay'); sel.value = K.hints.delay();
    sel.onchange = function () { K.hints.setDelay(sel.value); toast(sel.value === 'fast' ? 'Hints appear fast.' : sel.value === 'slow' ? 'Hints appear slowly.' : 'Hints appear at normal speed.'); };
    p.querySelector('#ix-keysb').onclick = function () { window.HUB.showKeys(); };
    var offSt = function () {
      var st = p.querySelector('#ix-offst'); if (!st || !OFFL().can()) return;
      if (!OFFL().on()) { st.textContent = tr('Off'); return; }
      OFFL().count().then(function (n) { st.textContent = n ? tr('On: {n} page or file kept on this device.|On: {n} pages and files kept on this device.', { n: n }) : tr('On: pages are kept as you open them.'); });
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
      if (!ov || !ov.ok) { box.innerHTML = '<p class="ix-err">' + tr('Could not load.') + '</p>'; return; }
      var login = ac && ac.ok ? (ac.events.filter(function (e) { return e.ev === 'login'; })[0] || null) : null, due = ov.backup.last && ov.backup.every && (Date.now() / 1000 - ov.backup.last) / 86400 >= ov.backup.every;
      var next = ov.protect.next, left = ov.protect.total - ov.protect.on;
      var cards = hCard('Last Backup', ov.backup.last ? esc(ago(ov.backup.last)) : tr('Never'), ov.backup.enc ? tr('Encrypted') : tr('Not encrypted'), !ov.backup.last || due ? 'warn' : 'good', 'backup') +
        hCard('Last Login', login ? esc(ago(login.t)) : tr('None Yet'), login ? esc(login.who || '') + (login.ip ? ' · ' + esc(login.ip) : '') : tr('Logins appear after you log in again'), login ? 'good' : '', 'logsign') +
        hCard('Security', tr('{a} of {b}', { a: ov.protect.on, b: ov.protect.total }), next ? esc(tr('Off: {name}', { name: tr(next.title) })) : left ? tr('{n} to turn on|{n} to turn on', { n: left }) : tr('Everything is on'), left || next ? 'warn' : 'good', 'security') +   // (1.86.0) the Security card names HTTPS while it is off, though it is not counted
        hCard('Version', esc(ov.version), ov.update.newer ? esc(tr('{version} is available', { version: ov.update.newer })) : tr('Up to Date'), ov.update.newer ? 'warn' : 'good', 'updates');
      var told = ov.alerts.map(function (a) { return a.need; }), rest = ov.needs.filter(function (k) { return told.indexOf(k) < 0; }).length;   // (1.89.1) what only Health lists, so General never says "nothing" while Health has something
      var need = ov.alerts.slice(0, 4).concat(rest ? [{ level: 'info', go: 'health', text: tr('Health has {n} thing to fix.|Health has {n} things to fix.', { n: rest }) }] : []).map(function (a) { return '<div class="ix-fix"><span class="ix-fixm ' + (a.level === 'warn' ? 'warn' : 'info') + '" aria-hidden="true">!</span><div class="ix-fixt"><span>' + esc(trm(a.text)) + '</span></div><button type="button" class="ix-btn" data-gl="' + esc(a.go) + '">' + tr('Open') + '</button></div>'; }).join('');
      var recent = ac && ac.ok ? ac.events.slice(0, 3).map(actRow).join('') : '';
      box.innerHTML = '<div class="ix-hcards">' + cards + '</div>' +
        '<div class="ix-sect">' + tr('Needs You') + '</div>' + (need || '<div class="ix-fix good"><span class="ix-fixm good" aria-hidden="true">✓</span><div class="ix-fixt"><span>' + tr('Nothing needs you right now.') + '</span></div></div>') +
        (recent ? '<div class="ix-sect">' + tr('Recent Activity') + '</div><div class="ix-checks">' + recent + '</div><div class="ix-row"><button type="button" class="ix-btn" data-gl="logsign">' + tr('Open Logs') + '</button></div>' : '');
      [].forEach.call(box.querySelectorAll('[data-go],[data-gl]'), function (b) { b.onclick = function () { go(b.dataset.go || b.dataset.gl); }; });
    }, function () { if (box.isConnected) box.innerHTML = '<p class="ix-err">' + tr('Can\'t reach the server.') + '</p>'; });
  }
  /* (1.87.1) General: Your Site (name, logo, time zone with the time there now), then the site at a glance and a few shortcuts */
  function gnZoneName(z) {
    var n = ''; try { n = (new Intl.DateTimeFormat(K.loc || 'en-US', { timeZone: z, timeZoneName: 'long' }).formatToParts(new Date()).filter(function (x) { return x.type === 'timeZoneName'; })[0] || {}).value || ''; } catch (e) {}
    return n && !/^GMT/.test(n) ? n : z.replace(/_/g, ' ').replace(/\//g, ' / ');   // a browser without zone names gives GMT+00:00: show the zone itself
  }
  /* General's At a Glance: a coloured tile with an icon, a status dot, the value big and a line under it */
  var HC_ICON = { 'Last Login': [ICON.out, '#3b82f6'], 'Security': [ICON.shield || ICON.lock, '#22c55e'], 'Version': [ICON.upload, '#14b8a6'], 'Last Backup': [ICON.box, '#f97316'] };
  function hCard(label, val, sub, cls, go) {
    var ic = HC_ICON[label] || [ICON.pulse, '#888'];
    return '<' + (go ? 'button type="button" data-go="' + go + '"' : 'div') + ' class="ix-hc ' + (cls || '') + '"><span class="ix-hc-i" style="background:' + ic[1] + '">' + svg(ic[0]) + '</span>' +
      '<span class="ix-hc-t"' + (go ? ' data-more="' + tr('Open') + ' ›"' : '') + '><small>' + tr(label) + '</small><b>' + val + '</b><span>' + sub + '</span></span><i class="ix-hc-d" aria-hidden="true"></i></' + (go ? 'button' : 'div') + '>';
  }
  /* (1.90.0) each language by its own name; Same as the Browser lets every visitor see their own */
  function langOptions(cur) {
    var own = function (c) { var n = ''; try { n = new Intl.DisplayNames([c], { type: 'language' }).of(c) || ''; } catch (e) {} return n ? n.charAt(0).toLocaleUpperCase(c) + n.slice(1) : c; };
    var opt = function (v, t) { return '<option value="' + v + '"' + (v === cur ? ' selected' : '') + '>' + esc(t) + '</option>'; };
    return opt('en', 'English') + opt('auto', tr('Same as the Browser')) + window.HUB.langs.map(function (c) { return [c, own(c)]; }).sort(function (a, b) { return a[1].localeCompare(b[1]); }).map(function (x) { return opt(x[0], x[1]); }).join('');
  }
  function pGeneral(p) {
    var mine = ''; try { mine = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) {}
    p.innerHTML = '<div class="ix-gng">' +
      '<div class="ix-sect">' + tr('Your Site') + '</div><div class="ix-autob ix-secb">' +
      rowCard({ ic: ICON.tag, k: '#3b82f6', title: tr('Site Name'), desc: tr('Shown in the bar, Telegram messages and backup names.'), act: '<input type="text" id="ix-name" maxlength="30" value="' + esc(draft.siteName) + '" aria-label="' + tr('Site Name') + '">' }) +
      rowCard({ cls: 'ix-gnlogo', ic: ICON.image, k: '#ec4899', title: tr('Site Logo'), desc: tr('Shown in the bar and the browser tab. PNG, JPG, WebP or GIF. You can also drop a picture here.'), act:
        '<span class="ix-logoprev" id="ix-lp">' + (S.logo ? '<img src="' + esc(ROOT + S.logo) + '" alt="">' : '<span>' + esc((S.siteName || 'M').charAt(0).toUpperCase()) + '</span>') + '</span>' +
        '<button type="button" class="ix-btn" id="ix-lu">' + svg(ICON.upload) + tr('Change Logo') + '</button><button type="button" class="ix-btn" id="ix-lx"' + (S.logo ? '' : ' hidden') + '>' + tr('Remove') + '</button>' +
        '<input type="file" id="ix-lf2" accept="image/png,image/jpeg,image/webp,image/gif" hidden>' }) +
      rowCard({ ic: ICON.globe, k: '#f59e0b', title: tr('Time Zone'), desc: tr('Today, due times, backups and Telegram all follow it.'), act: '<select id="ix-tz" class="ix-sel" aria-label="' + tr('Time Zone') + '">' + tzOptions(draft.tz || 'Asia/Kolkata') + '</select>',
        body: '<div class="ix-gnclk"><span class="ix-gnclk-t" id="ix-gnct">--:--</span><span class="ix-gnclk-d"><b id="ix-gncd"></b><small id="ix-gncz"></small></span></div>' +
          (mine ? '<div class="ix-gntz" hidden>' + esc(tr('This device is set to {zone}.', { zone: mine.replace(/_/g, ' ') })) + '<button type="button" class="ix-linkbtn" id="ix-tzme" data-z="' + esc(mine) + '">' + tr('Use This Zone') + '</button></div>' : '') }) +
      rowCard({ ic: ICON.type, k: '#0ea5e9', title: tr('Language'), desc: tr('For the bar, menus, search, login, messages, Home, the pages and Settings. Tools are still in English.'), act: '<select id="ix-lang" class="ix-sel" aria-label="' + tr('Language') + '">' + langOptions(draft.lang || 'en') + '</select>' }) +
      '</div>' +
      '<div class="ix-sect">' + tr('At a Glance') + '</div><div id="ix-gl">' + spinRow(tr('Looking…')) + '</div>' +
      '<div class="ix-sect">' + tr('Shortcuts') + '</div><div class="ix-gnqa">' +
        [['backup', ICON.box, '#f97316', tr('Back Up'), tr('Download or schedule a backup')], ['updates', ICON.up, '#14b8a6', tr('Updates'), tr('Check for a new version')],
         ['security/password', ICON.lock, '#22c55e', tr('Change Password'), tr('The website password')], ['features', ICON.grid, '#8b5cf6', tr('Features'), tr('Turn pages on or off')]].map(function (q) {
          return '<button type="button" class="ix-gnq" data-go="' + q[0] + '"><span class="ix-gnqi ix-ic" style="--tc:' + q[2] + '">' + svg(q[1]) + '</span><span><b>' + q[3] + '</b><small>' + q[4] + '</small></span></button>'; }).join('') +
      '</div></div>';
    [].forEach.call(p.querySelectorAll('.ix-gnq'), function (b) { b.onclick = function () { go(b.dataset.go); }; });
    var nameIn = p.querySelector('#ix-name');
    var pvName = function () {   // the letter that stands in for a logo follows the name as you type
      var n = (nameIn.value || '').trim() || 'M', l = p.querySelector('#ix-lp>span'); if (l) l.textContent = n.charAt(0).toUpperCase();
    };
    var clkT = 0, clock = function () {
      if (!p.isConnected || !p.querySelector('#ix-gnct')) return;
      var z = draft.tz || 'Asia/Kolkata', d = new Date();
      try {
        p.querySelector('#ix-gnct').textContent = new Intl.DateTimeFormat(K.loc || 'en-US', { timeZone: z, hour: 'numeric', minute: '2-digit' }).format(d);
        p.querySelector('#ix-gncd').textContent = new Intl.DateTimeFormat(K.loc || 'en-GB', { timeZone: z, weekday: 'long', day: 'numeric', month: 'long' }).format(d);
      } catch (e) {}
      p.querySelector('#ix-gncz').textContent = gnZoneName(z) + ' · ' + (tzOff(z).replace('GMT', 'UTC') || 'UTC');
      var me = p.querySelector('#ix-tzme'); if (me) me.parentNode.hidden = me.dataset.z === z;
      clearTimeout(clkT); clkT = setTimeout(clock, 1000 * (60 - d.getSeconds()) || 1000);   // once a minute, on the minute (one timer, however often it is redrawn)
    };
    pvName(); clock();
    nameIn.addEventListener('input', pvName);
    var meB = p.querySelector('#ix-tzme');
    if (meB) meB.onclick = function () {
      var z = meB.dataset.z, sel = p.querySelector('#ix-tz');
      if (![].some.call(sel.options, function (o) { return o.value === z; })) sel.insertBefore(new Option(z, z), sel.firstChild);
      sel.value = z; draft.tz = z; clock(); sel.focus();
    };
    p.querySelector('#ix-tz').addEventListener('change', function () { setTimeout(clock, 0); });
    // drop a picture on the Site Logo row: the same path as Change Logo
    var lrow = p.querySelector('.ix-gnlogo');
    lrow.addEventListener('dragover', function (e) { if (e.dataTransfer && [].indexOf.call(e.dataTransfer.types || [], 'Files') >= 0) { e.preventDefault(); lrow.classList.add('drop'); } });
    lrow.addEventListener('dragleave', function () { lrow.classList.remove('drop'); });
    lrow.addEventListener('drop', function (e) {
      e.preventDefault(); lrow.classList.remove('drop');
      var f = e.dataTransfer && e.dataTransfer.files[0]; if (!f) return;
      if (!/^image\/(png|jpeg|webp|gif)$/.test(f.type)) { toast('Use a PNG, JPG, WebP or GIF picture.', true); return; }
      upLogo(f);
    });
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
    p.querySelector('#ix-lang').onchange = function (e) { draft.lang = e.target.value; };
    p.querySelector('#ix-name').oninput = function (e) { draft.siteName = e.target.value; };
    p.querySelector('#ix-lu').onclick = function () { p.querySelector('#ix-lf2').click(); };
    function upLogo(f) {
      smallImage(f, 192, function (data) {
        api('logo', { data: data }).then(function (j) {
          if (!j.ok) { toast(saveFail(j, 'The logo was not changed.'), true); return; }
          S.logo = draft.logo = j.state.logo; remember(S); redraw(); applyFavicon(); subPane('general'); toast('Logo updated.');
        }, function () { toast("Can't reach the server. The logo was not changed.", true); });
      });
    }
    p.querySelector('#ix-lf2').onchange = function (e) { var f = e.target.files[0]; if (f) upLogo(f); };
    p.querySelector('#ix-lx').onclick = function () {
      api('logo', { remove: true }).then(function (j) { if (j.ok) { S.logo = draft.logo = ''; remember(S); redraw(); subPane('general'); toast('Logo removed.'); } });
    };
  }
