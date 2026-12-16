  function saveSettings() {
    var b = $('#ix-save'); if (b.disabled) return; b.disabled = true; b.textContent = 'Saving…';
    var fail = function (msg) { b.disabled = false; b.textContent = 'Save Settings'; $('#ix-sferr').textContent = msg; };
    var send = { siteName: draft.siteName, nav: draft.nav, theme: draft.theme, accent: draft.accent, accentPg: canonAccents(draft.accentPg), look: draft.look, homeBar: draft.homeBar, glass: draft.glass === true, glassFx: canonGfx(draft.glassFx), ui: canonUi(draft.ui), barRound: draft.barRound !== false, font: draft.font, fontCustom: draft.fontCustom, colors: draft.colors, tools: draft.tools, backupEvery: draft.backupEvery, pages: draft.pages || [], tz: draft.tz || 'Asia/Kolkata' };
    /* (1.80.1) the message names what was changed */
    var NAMES = { siteName: 'Site Name', nav: 'Navigation', theme: 'Theme', accent: 'Accent Color', accentPg: 'Page Colors', look: 'Look', homeBar: 'Bar on Home', glass: 'Glass Bar', glassFx: 'Glass Effects', ui: 'Buttons, Effects and Sliders', barRound: 'Rounded Bar', font: 'Font', fontCustom: 'Custom Font', colors: 'Colors', tools: 'Tools', backupEvery: 'Backup Reminder', pages: 'Pages', tz: 'Time Zone' };
    var changed = Object.keys(send).filter(function (k) { var a = JSON.stringify(send[k]), o = JSON.stringify(k === 'glass' ? S.glass === true : k === 'barRound' ? S.barRound !== false : k === 'accentPg' ? canonAccents(S.accentPg) : k === 'ui' ? canonUi(S.ui) : k === 'glassFx' ? canonGfx(S.glassFx) : k === 'pages' ? (S.pages || []) : k === 'tz' ? (S.tz || 'Asia/Kolkata') : S[k]); return a !== o; }).map(function (k) { return NAMES[k] || k; });
    api('settings', { settings: send }).then(function (j) {
      if (!j.ok || !j.state) {
        return fail(j._status === 401 ? 'You were logged out. Log in again, then save.' : j._status === 403 ? 'Security check failed. Reload the page, then save again.' : (j.error || 'Could not save (server answered ' + (j._status || 'nothing') + ').'));
      }
      b.textContent = 'Save Settings'; $('#ix-sferr').textContent = '';
      if (j.state.theme !== S.theme) K.storeTheme(j.state.theme);   // a newly saved theme becomes this browser's theme too (shown on close)
      try { localStorage.setItem('hub-theme-site', j.state.theme); } catch (e) {}
      Object.assign(S, j.state); remember(S); applyAttrs(); applyColors(); applyFont(); applySizes(); redraw();
      draft = JSON.parse(JSON.stringify(S));
      if (curSub) pane(curSub);   // the open section edits the new draft from here on
      var dr = document.getElementById('ix-drawer'); if (dr) dr.remove();   // the phone menu is drawn again with the new tab names
      toast(changed.length ? 'Saved: ' + changed.slice(0, 4).join(', ') + (changed.length > 4 ? ' and ' + (changed.length - 4) + ' more' : '') + '.' : 'Settings saved. Nothing had changed.');
    }, function () { fail("Couldn't reach the server, so nothing was saved. Check your connection and save again."); });
  }

  /* --- Security ---
     One place for everything a password guards. An overview says what your one password protects; each part folds
     open below it. Info's encrypted tabs and backup encryption are managed here too (change, switch, remove), so the
     same password can do it all. The open/closed state of each part is kept while it redraws. */
  var secRefresh = null;
  /* Card, field and chip builders shared by Encryption, Telegram setup and Backup, so they look like one family. */
  function ecCard(cls, icon, title, desc, bodyHtml, pill) {
    return '<section class="ix-ec ' + cls + '"><div class="ix-ec-h">' + (icon ? '<span class="ix-ec-i">' + svg(icon) + '</span>' : '') + '<div><div class="ix-ec-t">' + title + (pill || '') + '</div>' + (desc ? '<div class="ix-ec-d">' + desc + '</div>' : '') + '</div></div>' + (bodyHtml ? '<div class="ix-ec-b">' + bodyHtml + '</div>' : '') + '</section>';
  }
  /* (1.77.2) one row card for every list of things (Features, Good to Know, ...): an icon tile, a title and a line, and what you can do on the right. */
  function rowCard(o) {
    return '<div class="ix-rc' + (o.cls ? ' ' + o.cls : '') + '"' + (o.id ? ' id="' + o.id + '"' : '') + '><span class="ix-rc-i"' + (o.color ? ' style="background:' + o.color + ';color:#fff"' : '') + '>' + svg(o.ic) + '</span><div class="ix-rc-t"><b>' + o.title + '</b>' + (o.desc ? '<small>' + o.desc + '</small>' : '') + '</div>' +
      (o.act ? '<div class="ix-rc-a">' + o.act + '</div>' : '') + (o.body ? '<div class="ix-rc-x"' + (o.hide ? ' hidden' : '') + '>' + o.body + '</div>' : '') + '</div>';
  }
  /* (1.86.1) a row's button with data-xo="key" (data-xc: its label while open, Cancel if not given) opens the row's .ix-rc-x under it;
     open[key] remembers it across redraws. Security and Updates use it. */
  function bindRows(box, open) {
    box.querySelectorAll('[data-xo]').forEach(function (bt) {
      var row = bt.closest('.ix-rc'), x = row && row.querySelector('.ix-rc-x'), lab = bt.textContent, pri = bt.classList.contains('pri'); if (!x) return;
      var set = function (on) { x.hidden = !on; bt.setAttribute('aria-expanded', String(on)); bt.textContent = on ? (bt.dataset.xc || 'Cancel') : lab; bt.classList.toggle('pri', pri && !on); open[bt.dataset.xo] = on; };
      set(!!open[bt.dataset.xo]);
      bt.onclick = function () { set(x.hidden); if (!x.hidden) { var f = x.querySelector('input:not([type=checkbox]),button'); if (f) f.focus(); } };
    });
  }
  function ecField(id, label, type, auto, hint, wrapId, extra) {
    return '<div class="ix-fd"' + (wrapId ? ' id="' + wrapId + '" hidden' : '') + '><label for="' + id + '">' + label + '</label><input type="' + type + '" id="' + id + '" autocomplete="' + auto + '"' + (extra || '') + '>' + (hint ? '<small>' + hint + '</small>' : '') + '</div>';
  }
  function ecChip(k, v, good) { return '<span class="ix-chip' + (good ? ' on' : '') + '"><b>' + k + '</b>' + v + '</span>'; }
  /* More building blocks (Security, Telegram and the Changelog share them): a tab header, status tiles, check rows. */
  function tabHead(icon, title, desc) {   // (1.86.2) a part heading with one line under it, like Security's parts (the icon is the section's own, in the page title)
    return '<div class="ix-sect">' + title + '</div>' + (desc ? '<p class="ix-sectd">' + desc + '</p>' : '');
  }
  function tile(go, icon, title, pill, cls, text) {
    return '<button type="button" class="ix-tile ' + (cls || '') + '" data-go="' + go + '"><span class="ix-tile-i">' + svg(icon) + '</span><span class="ix-tile-b"><span class="ix-tile-h"><b>' + title + '</b>' +
      (pill ? '<span class="ix-pill ' + (cls || '') + '">' + esc(pill) + '</span>' : '') + '</span><small>' + text + '</small></span></button>';
  }
  function checkRow(cls, mark, title, text) {
    return '<div class="ix-chkrow ' + cls + '"><span>' + mark + '</span><div>' + (title ? '<b>' + title + '</b>' : '') + (text ? (title ? '<small>' : '<div>') + text + (title ? '</small>' : '</div>') : '') + '</div></div>';
  }
  function spinRow(t) { return '<div class="ix-row"><span class="ix-spin" aria-hidden="true"><i></i><i></i><i></i></span><span>' + (t || 'Loading…') + '</span></div>'; }
  /* how strong a new password looks: length counts most, then mixing letters, digits and symbols */
  function pwScore(s) {
    var n = s.length, kinds = (/[a-z]/.test(s) ? 1 : 0) + (/[A-Z]/.test(s) ? 1 : 0) + (/\d/.test(s) ? 1 : 0) + (/[^A-Za-z0-9]/.test(s) ? 1 : 0);
    if (n < 8) return { pct: 14, cls: 'bad', label: 'Too short: use at least 8 characters' };
    var pts = (n >= 12 ? 1 : 0) + (n >= 16 ? 1 : 0) + (kinds >= 3 ? 1 : 0) + (kinds === 4 ? 1 : 0);
    return pts === 0 ? { pct: 38, cls: 'warn', label: 'Weak: add length or mix in digits and symbols' } : pts === 1 ? { pct: 58, cls: 'warn', label: 'Fair: a few more characters would help' } :
           pts === 2 ? { pct: 80, cls: 'good', label: 'Good' } : { pct: 100, cls: 'good', label: 'Strong' };
  }

