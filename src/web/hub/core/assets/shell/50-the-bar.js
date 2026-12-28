  /* ---------- 4. the bar: three styles, each with its own layout ----------
     top:  logo, pages, search box, theme, pencil, Backup, gear. It slides away while you scroll down (4b).
     side: an 80 px rail: logo, search, pages, then theme, pencil, Backup, gear. Phones: a floating button (or a swipe
           from the left edge) opens the same things as a panel.
     dock: one floating pill: pages, search, pencil, Backup, gear. Phones: the pill holds the pages, a round button
           beside it opens a sheet with the rest.
     Every style ends with Backup (red while a backup is due) and the gear, which opens the Settings page. */
  var lastBar = '';
  var NAV = function () { var n = H.getAttribute('data-ix-nav'); return n === 'side' || n === 'dock' ? n : 'top'; };
  var phone = function () { return matchMedia('(max-width:760px)').matches; };
  function iconBtn(k, label, icon, cls, id) {
    return '<button type="button" class="ix-ib' + (cls ? ' ' + cls : '') + '"' + (id ? ' id="' + id + '"' : '') + ' data-ix="' + k + '" aria-label="' + label + '" title="' + label + '">' + icon + '</button>';
  }
  /* (1.67.0) a button of the bar's right side: one icon in its own colour (TOOL_C); (1.89.4) no tile */
  function toolTile(k, icon) { return '<span class="ix-tt" style="--c:' + (TOOL_C[k] || TOOL_C.account) + '" aria-hidden="true">' + icon + '</span>'; }
  /* (1.65.0; 1.89.19: only for what Undo can't bring back in one press: Delete Tab, Delete Forever, Disconnect Cloud Backup, Remove the bot, Restore an
     earlier version. Everything else is one press, with Undo or your password) A button with data-hold acts only after it is held for 0.9 s (a red fill runs across it); letting go early
     does nothing, and a plain click says to hold it. Works with a mouse, a finger and the keyboard (hold Enter or Space). The page's own
     click handler runs once the hold is complete, so each page keeps its own delete and Undo. */
  var HOLD_MS = 900, holding = null;
  function holdBtn(n) { return n && n.closest ? n.closest('[data-hold]') : null; }
  function holdStart(b) {
    if (holding || !b || b.disabled) return;
    holding = b; b.classList.add('ix-holding'); b.setAttribute('aria-busy', 'true');
    b._hold = setTimeout(function () { holdStop(); b._held = true; try { b.click(); } finally { b._held = false; } }, reduced() ? 500 : HOLD_MS);
  }
  function holdStop() { var b = holding; holding = null; if (!b) return; clearTimeout(b._hold); b.classList.remove('ix-holding'); b.removeAttribute('aria-busy'); }
  document.addEventListener('pointerdown', function (e) { var b = holdBtn(e.target); if (b && e.button === 0) holdStart(b); }, true);
  ['pointerup', 'pointercancel'].forEach(function (k) { addEventListener(k, holdStop, true); });
  addEventListener('blur', function (e) { if (e.target === window) holdStop(); });   // the window lost focus (another app); not a field losing it to the button
  document.addEventListener('pointerout', function (e) { if (holding && holdBtn(e.target) === holding && !holding.contains(e.relatedTarget)) holdStop(); }, true);
  document.addEventListener('contextmenu', function (e) { if (holdBtn(e.target)) e.preventDefault(); }, true);   // a long press on a phone
  document.addEventListener('keydown', function (e) { var b = holdBtn(e.target); if (b && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); if (!e.repeat) holdStart(b); } }, true);
  document.addEventListener('keyup', function (e) { if (holdBtn(e.target) && (e.key === 'Enter' || e.key === ' ')) holdStop(); }, true);
  document.addEventListener('click', function (e) {
    var b = holdBtn(e.target); if (!b || b._held) return;
    e.preventDefault(); e.stopImmediatePropagation();
    toast('Hold the button down to confirm.');
  }, true);

  /* (1.65.0) One tooltip for every button that shows only an icon: the Edit Bar (Icons Only), the bar's buttons, and the page tabs when the bar
     shows icons only. Dark glass with a thin accent line; it eases in after a moment, sits below a button in the top half of the screen and
     above one in the bottom half, and stays on the screen. Buttons whose name is already visible get none. The names stay for screen readers
     (aria-label); the browser's own title tooltip is moved into data-tip so two never show at once. */
  function tipTarget(n) {
    var bt = n && n.closest && n.closest('#ix-ebar .ix-eb, #ix-bar [data-tip], #ix-drawer [data-tip], [data-tip].ix-tipme, [data-hint]');
    if (!bt) return null;
    if (bt.hasAttribute('data-hint')) return hintsOn() ? bt : null;   // (1.82.5) a longer hint on a row, a field or a button with its own name
    var vis = (bt.innerText || '').trim();   // a visible name: no tooltip needed
    return vis ? null : bt;
  }
  /* (1.82.9) A hover hint is a small glass card: the name of the setting in bold, then the sentence. Only a setting whose answer matters at a glance
     (a switch or a choice listed in HINT_STATE) also gets a footer with what it is now, like On now or Now: Refined. Built with DOM calls, so the
     hint text is never read as markup. */
  function hintCard(t, bt) {
    langMore('help'); t.textContent = '';
    var lab = bt.querySelector('.g-label, .ix-slabel, label'), name = lab ? (lab.firstChild ? lab.firstChild.textContent : '') : (bt.getAttribute('aria-label') || '');
    name = (name || '').trim(); if (name.length > 40) name = '';
    if (name) { var b = document.createElement('b'); b.className = 'hh'; b.textContent = name; t.appendChild(b); }
    var kind = bt.getAttribute('data-hint-kind');
    if (kind) { var k = document.createElement('i'); k.className = 'hl'; k.textContent = tr(kind === 'warn' ? 'Heads up' : 'Try this'); t.appendChild(k); }
    var p = document.createElement('p'); p.className = 'hp'; p.textContent = tr(bt.getAttribute('data-hint')); t.appendChild(p);
    if (bt.hasAttribute('data-hint-key')) { var kb = document.createElement('kbd'); kb.className = 'hk'; kb.textContent = bt.getAttribute('data-hint-key'); t.appendChild(kb); }
    if (bt.hasAttribute('data-hint-state')) {
      var cb = bt.querySelector('input[type=checkbox]'), sel = bt.querySelector('select'), now = cb ? tr(cb.checked ? 'On now' : 'Off now') : sel && sel.selectedIndex >= 0 ? tr('Now: {choice}', { choice: sel.options[sel.selectedIndex].text }) : '';
      if (now) { var f = document.createElement('div'); f.className = 'hf'; f.textContent = now; t.appendChild(f); }
    }
  }
  function tipShow(bt) {
    var t = document.getElementById('ix-ebtip');
    if (!bt) { if (t) t.remove(); return; }
    var host = bt.closest('dialog[open]') || document.body;   // (1.82.5) a dialog covers the page, so the hint is drawn inside it
    if (!t) { t = document.createElement('div'); t.id = 'ix-ebtip'; t.setAttribute('aria-hidden', 'true'); }
    if (t.parentNode !== host) host.appendChild(t);
    if (t._for === bt) return;
    var hint = bt.hasAttribute('data-hint');
    t._for = bt; if (hint) hintCard(t, bt); else t.textContent = bt.getAttribute('data-tip'); t.className = hint ? 'hint' : ''; t.style.animationDelay = hint ? hintDelay() + 'ms' : '';
    var r = bt.getBoundingClientRect(), below = r.top + r.height / 2 < innerHeight / 2;
    var left = Math.max(8, Math.min(innerWidth - t.offsetWidth - 8, r.left + r.width / 2 - t.offsetWidth / 2));
    t.style.left = left + 'px';
    t.style.top = (below ? r.bottom + 10 : r.top - t.offsetHeight - 10) + 'px';
    t.style.setProperty('--ix-ax', Math.round(r.left + r.width / 2 - left) + 'px');
    t.className = (below ? 'below' : '') + (bt.closest('#ix-ebar') ? ' eb' : '') + (hint ? ' hint' : '') + (hint && bt.getAttribute('data-hint-kind') ? ' k-' + bt.getAttribute('data-hint-kind') : '');
  }
  /* (1.85.0) a hint follows the focus only when you move it with the keyboard (Tab, the arrows): focus the page moves by itself, like a
     window putting it on its first field as it opens, shows none. Before (1.84.14) only the first 1.5 s after a window opened were left out,
     which a slow phone or computer could miss, and the hint covered the next row. */
  /* (1.85.0) the same rule when the focus leaves a field: it shows the next field's hint only after Tab or an arrow key */
  var keyAt = 0;
  document.addEventListener('keydown', function (e) { if (!e.ctrlKey && !e.metaKey && !e.altKey && /^(Tab|Arrow|Home|End|Page)/.test(e.key)) keyAt = Date.now(); }, true);
  ['mouseover', 'focusin'].forEach(function (k) { document.addEventListener(k, function (e) { if (k === 'focusin' && Date.now() - keyAt > 1000) return; tipShow(tipTarget(e.target)); }, true); });
  ['mouseout', 'focusout'].forEach(function (k) { document.addEventListener(k, function (e) { var to = k === 'focusout' && Date.now() - keyAt > 1000 ? null : tipTarget(e.relatedTarget); if (!to || to !== tipTarget(e.target)) tipShow(to); }, true); });
  ['scroll', 'pointerdown', 'keydown'].forEach(function (k) { addEventListener(k, function (e) { if (k !== 'keydown' || e.key === 'Escape') tipShow(null); }, true); });
  function tipNames(root) { [].forEach.call(root.querySelectorAll('[title]'), function (b) { var t = b.getAttribute('title'); if (!b.hasAttribute('aria-label')) b.setAttribute('aria-label', t); b.setAttribute('data-tip', t); b.removeAttribute('title'); }); }   // the name stays for screen readers

  /* the theme button shows what it switches to: a sun in dark mode, a moon in light mode; its tooltip says the same.
     (1.65.1) The day/night switch of 1.65.0 is gone again: the owner preferred the icon button. */
  function themeIcon() { return svg(themeNow() === 'light' ? ICON.moon : ICON.sun); }
  function themeLabel() { return tr(themeNow() === 'light' ? 'Switch to Dark Mode' : 'Switch to Light Mode'); }
  /* Logged in: Backup (green, red with a dot while a backup is due) and the gear that opens Settings. Logged out: the key. */
  function acctButtons(adm) {
    if (!adm) return iconBtn('login', tr('Log In'), toolTile('login', svg(ICON.key)), 'ix-key');
    var due = backupDue();
    return '<button type="button" class="ix-ib ix-bk' + (due ? ' due' : '') + '" data-ix="backup" aria-label="' + tr(due ? 'Backup (a backup is due)' : 'Backup') + '" title="' +
      tr(due ? 'A backup is due: open Backup' : 'Backup and Import') + '">' + toolTile(due ? 'due' : 'backup', svg(ICON.box)) + '</button>' + iconBtn('account', tr(HAS_EDIT ? 'Edit and Settings' : 'Settings'), toolTile('account', svg(ICON.gear)));
  }
  /* (1.67.1) The logo and the site name lead to the start page, so the top bar and the sidebar leave Home out of the page list
     (the dock has no logo: it keeps Home). On the start page the logo is the current page. Built with DOM calls, so no name is
     ever pasted into markup. */
  function brandEl(inBar) {
    var a = document.createElement('a'), img = document.createElement('img'), name = document.createElement('span'), n = S.siteName || 'Homebase Hub';
    a.className = 'ix-brand'; a.href = ROOT; if (inBar) a.setAttribute('aria-label', n); if (APP === 'home') a.setAttribute('aria-current', 'page');
    img.className = 'ix-logo'; img.alt = ''; img.src = S.logo ? ROOT + S.logo : CORE + 'assets/brand/logo-192.png';   // your logo, or Homebase Hub's own
    if (inBar) name.className = 'ix-bname'; name.textContent = n;
    a.append(img, name); return a;
  }
  function fillBrand(root, inBar) { [].forEach.call(root.querySelectorAll('span[data-ix-brand]'), function (s) { s.replaceWith(brandEl(inBar)); }); }
  function listPages() { return pages().filter(function (p) { return p[0] !== 'home' || NAV() === 'dock'; }); }
  function pageLinks() {
    return '<div class="ix-links">' + listPages().map(function (p) {
      return '<a href="' + p[2] + '" data-page="' + p[0] + '" style="--c:' + pageColor(p[0]) + '"' + (p[0] === APP ? ' aria-current="page"' : '') + ' title="' + esc(p[1]) + '">' + pageIcon(p) + '<span>' + esc(p[1]) + '</span></a>';
    }).join('') + '<span class="ix-pline" aria-hidden="true"></span></div>';
  }
  function drawBar() {
    var bar = document.getElementById('ix-bar');
    cornerButton();
    if (!H.hasAttribute('data-ix-bar')) { if (bar) { bar.remove(); noteBell(); } lastBar = ''; glass(); return; }
    if (!document.body) return whenBody(drawBar);
    var adm = isAdmin(), nav = NAV();
    var brand = '<span data-ix-brand></span>';   // the logo and site name: brandEl() puts them in once the markup is in place
    var theme = iconBtn('theme', themeLabel(), toolTile('theme', themeIcon()));
    var edit = '';   // (1.79.1) the pencil is gone from the bar: the gear opens Edit This Page, the page's settings and Site Settings
    var me = acctButtons(adm), links = pageLinks();
    var html;
    if (nav === 'side') {
      html = brand + iconBtn('search', tr('Search (press /)'), svg(ICON.search), 'ix-sbtn') + links +
        '<div class="ix-tools">' + theme + edit + me + '</div>' +
        '<button type="button" class="ix-fab" data-ix="menu" aria-label="' + tr('Pages and Menu') + '" title="' + tr('Pages and Menu') + '">' + svg(ICON.menu) + '</button>';
    } else if (nav === 'dock') {
      html = '<div class="ix-pill">' + links + '<span class="ix-div" aria-hidden="true"></span><div class="ix-tools">' +
        iconBtn('search', tr('Search (press /)'), toolTile('search', svg(ICON.search)), 'ix-sbtn') + edit + me + '</div></div>' +
        '<button type="button" class="ix-fab" data-ix="sheet" aria-label="' + tr('Search and Menu') + '" title="' + tr('Search and Menu') + '">' + svg(ICON.search) + '</button>';
    } else {
      html = '<button type="button" class="ix-ib ix-menu" data-ix="menu" aria-label="' + tr('Pages') + '" title="' + tr('Pages') + '">' + svg(ICON.menu) + '</button>' + brand + links +
        '<div class="ix-search" id="ix-sbox">' + svg(ICON.search) + '<input type="search" id="ix-q" placeholder="' + tr('Search') + '" autocomplete="off" spellcheck="false" aria-label="' + tr('Search the Whole Site') + '">' +
          '<button type="button" class="ix-fbtn" data-ix="filters" aria-label="' + tr('Search Options') + '" title="' + tr('Search Options') + '">' + svg(ICON.filter) + '</button><kbd aria-hidden="true"><span>' + (/Mac|iPhone|iPad/.test(navigator.platform || '') ? '\u2318' : 'Ctrl') + '</span><span>K</span></kbd></div>' +
        '<div class="ix-tools">' + iconBtn('search', tr('Search'), toolTile('search', svg(ICON.search)), 'ix-sbtn') + theme + edit + me + '</div>';
    }
    var key = html + '|' + (S.siteName || '') + '|' + (S.logo || '');   // a new name or logo draws the bar again too
    if (key === lastBar && bar) { glass(); return; }
    lastBar = key;
    if (!bar) { bar = document.createElement('div'); bar.id = 'ix-bar'; bar.setAttribute('role', 'navigation'); bar.setAttribute('aria-label', tr('Site')); if (LOC) bar.lang = LANG; document.body.prepend(bar); }
    var q = document.getElementById('ix-q'), qv = q ? q.value : '', had = q && document.activeElement === q;
    bar.innerHTML = html;
    fillBrand(bar, true);
    bar.style.setProperty('--hc', pageColor(APP));
    placeLineSoon();
    if (qv && (q = document.getElementById('ix-q'))) { q.value = qv; if (had) q.focus(); }
    bindInlineSearch();
    markEditing();
    tipNames(bar);
    noteBell();
    glass();
  }
  /* (1.68.0) Bar Glass: the top bar, or the dock's pill, turns to glass (React Bits GlassSurface, glass.js, loaded only when it is on).
     Not for the sidebar. (1.68.1) It shows whenever it is switched on: Windows with Transparency effects off tells the browser to reduce
     transparency, and 1.68.0 then left the glass off although the owner had switched it on. */
  var glassP = null;
  function glass() {
    var bar = document.getElementById('ix-bar'), nav = NAV();
    var on = H.hasAttribute('data-ix-glass') && !!bar && nav !== 'side';
    var el = on ? (nav === 'dock' ? bar.querySelector('.ix-pill') : bar) : null;
    // (1.68.4) glass.js is wanted for the bar's glass, or for Liquid on the Home widgets (the start page) even without the bar's glass
    var fx = liquidHere ? gfx : Object.assign({}, gfx, { bend: 0, fringe: 0 });
    if (!el && !liquidHere) { if (window.HubGlass) { window.HubGlass.off(); window.HubGlass.set(fx); } return; }
    if (window.HubGlass) { if (el) window.HubGlass.apply(el); else window.HubGlass.off(); window.HubGlass.set(fx); return; }
    glassP = glassP || new Promise(function (ok) {
      var s = document.createElement('script'), ver = ((me && /\?v=[^&#]+/.exec(me.src)) || [''])[0];
      s.src = ASSETS + 'glass.js' + ver; s.onload = ok; s.onerror = function () { glassP = null; };
      document.head.appendChild(s);
    });
    glassP.then(function () { glass(); });   // looked at again once loaded: the setting or the bar may have changed meanwhile
  }
  /* (1.67.0) the line in the current page's colour: under it (top bar), beside it (sidebar) or above it (dock). It carries the view-transition
     name, so on browsers that slide between pages it glides over from the page you came from. */
  function placeLine() {
    var bar = document.getElementById('ix-bar'), links = bar && bar.querySelector('.ix-links'), line = links && links.querySelector('.ix-pline'), a = links && links.querySelector('a[aria-current="page"]');
    if (!line) return;
    if (!a || !a.offsetParent) { line.hidden = true; return; }
    line.hidden = false;
    var L = links.getBoundingClientRect(), A = a.getBoundingClientRect(), B = bar.getBoundingClientRect(), nav = NAV(), pill = bar.querySelector('.ix-pill');
    if (nav === 'side') { line.style.cssText = 'left:' + (B.left - L.left) + 'px;top:' + (A.top - L.top + 12) + 'px;width:3px;height:' + Math.max(8, A.height - 24) + 'px'; return; }
    var top = nav === 'dock' ? (pill ? pill.getBoundingClientRect().top : A.top - 6) - L.top : B.bottom - L.top - 3;
    line.style.cssText = 'left:' + (A.left - L.left + 10) + 'px;top:' + top + 'px;width:' + Math.max(8, A.width - 20) + 'px;height:3px';
  }
  /* (1.82.7) the line is measured once per frame, just before it is drawn, together with the page's own layout (measuring it while the bar was still being built made the browser lay the page out twice) */
  var lineT = 0;
  function placeLineSoon() { if (lineT) return; lineT = requestAnimationFrame(function () { lineT = 0; placeLine(); }); }
  addEventListener('resize', placeLineSoon);
  /* Start page with the bar switched off: its corner shows reload and ONE gear button instead of Edit.
     Logged out it opens the login; logged in it lists editing, the other sections and Settings. */
  function cornerButton() {
    var c = APP === 'home' && document.querySelector('.corner'), b = c && c.querySelector('[data-ix="corner"]');
    if (!c || H.hasAttribute('data-ix-bar')) { if (b) b.remove(); return; }
    if (!b) { b = document.createElement('button'); b.type = 'button'; b.setAttribute('data-ix', 'corner'); c.appendChild(b); }
    /* (1.86.19) a site with no password yet says so on the gear, so a new owner sees where to start; afterwards it is the plain gear */
    var set = !!S.setup; if (b.dataset.setup === String(set)) return;
    b.dataset.setup = String(set); b.className = set ? 'chip ix-setup' : 'chip round';
    b.title = tr(set ? 'Set Up Your Site' : 'Menu'); b.setAttribute('aria-label', b.title);
    b.innerHTML = svg(ICON.gear) + (set ? '<span>' + tr('Set Up Your Site') + '</span>' : '');
  }
  function cornerMenu(b) {
    if (S.admin === undefined) return whenKnown(function () { if (S.admin !== undefined) cornerMenu(b); });
    if (!S.admin) { login().then(function () { location.reload(); }, function () {}); return; }
    var t = q1('toggle'), items = [];
    if (canEdit()) items.push(editing() ? { label: tr('Done Editing'), icon: ICON.check, accent: true, run: doneEdit } : { label: tr('Edit This Page'), icon: ICON.edit, tint: pageColor(APP), run: function () { startEdit(); } });
    itemEntries(b, t, true).forEach(function (x) { if (/ Settings$/.test(x.en) && PAGE_TILE[APP]) x.pageIcon = APP; items.push(x); });   // (1.79.9) Home Settings wears the page's colour, like on every other page
    items.push({ sep: true });
    pages().filter(function (p) { return p[0] !== APP; }).forEach(function (p) { items.push({ label: p[1], icon: p[3], run: function () { location.href = p[2]; } }); });
    items.push({ sep: true }, { label: tr('Settings'), icon: ICON.gear, run: function () { settings(); } }, { label: tr('Log Out'), icon: ICON.out, danger: true, run: logout });
    popMenu(b, items, { corner: true });
  }
  function markEditing() { var b = document.querySelector('#ix-bar [data-ix=account]'); if (b) b.classList.toggle('on', editing() && HAS_EDIT); drawEditBar(); }   // (1.79.1) the gear lights up while the page is being edited
  /* The Backup icon is green, and red while a backup is due (Backup > Remind me every). Clicking it turns it green again
     for a day; exporting a full backup starts the countdown over. */
  function backupDue() {
    var every = +S.backupEvery || 0, last = Math.max(+S.backupFrom || 0, +S.backupLast || 0);   // (1.86.19) backupFrom: the last backup, or the day the site was made
    if (!S.admin && !S.adm || every <= 0) return false;
    if (last && (Date.now() / 1000 - last) / 86400 < every) return false;
    var ack = +(ls.get('hub-bk-ack') || 0);
    return !(ack && Date.now() - ack < 86400000 && ack / 1000 > last);
  }
  function backupSeen() { if (backupDue()) { ls.set('hub-bk-ack', String(Date.now())); lastBar = ''; drawBar(); } }
  /* ...and one quiet message per visit while it is due */
  function backupReminder() {
    if (!S.admin || !backupDue() || APP === 'settings') return;   // same rule as the red icon; (1.61.6) not on Settings, whose menu already says when Backup is due
    var days = Math.floor((Date.now() / 1000 - (S.backupLast || 0)) / 86400);
    try { if (sessionStorage.getItem('hub-bk-told')) return; sessionStorage.setItem('hub-bk-told', '1'); } catch (e) {}
    toast(S.backupLast ? tr('Backup reminder: your last backup was {n} day ago. Use the Backup icon.|Backup reminder: your last backup was {n} days ago. Use the Backup icon.', { n: days }) : 'Backup reminder: no backup yet. Use the Backup icon.');
  }
  /* A panel that slides in (the page list on phones, and the whole sidebar on phones) or a sheet from the bottom (the dock on phones).
     Both are drawn fresh each time they open, so they always show the current login, theme and backup state. */
  function panelFoot(adm) {
    return (HAS_EDIT ? '<button type="button" class="ix-pbtn" data-ix="edit">' + svg(ICON.edit) + '<span>' + tr('Edit') + '</span></button>' : '') +
      '<button type="button" class="ix-pbtn" data-ix="theme">' + themeIcon() + '<span>' + tr(themeNow() === 'light' ? 'Dark' : 'Light') + '</span></button>' + acctButtons(adm);
  }
  function openPanel(id, open, build, from) {   // from: the button that opened it (Safari does not focus a clicked button)
    var d = document.getElementById(id);
    if (!open) {
      if (d && d.classList.contains('open')) { d.classList.remove('open'); if (d._from && d._from.focus && document.contains(d._from)) d._from.focus(); }
      return;
    }
    if (!d) { d = document.createElement('div'); d.id = id; if (LOC) d.lang = LANG; document.body.appendChild(d); }
    d._from = from || document.activeElement;
    d.innerHTML = build(isAdmin());
    fillBrand(d, false);
    d.classList.add('open');
    var f = d.querySelector('[aria-current="page"]') || d.querySelector('button,a'); if (f) setTimeout(function () { f.focus(); }, 30);
  }
  function drawer(open, from) {
    openPanel('ix-drawer', open, function (adm) {
      return '<div class="ix-scrim" data-ix="close"></div><nav aria-label="' + tr('Pages') + '"><span data-ix-brand></span>' +
        '<button type="button" class="ix-psearch" data-ix="search">' + svg(ICON.search) + '<span>' + tr('Search') + '</span></button>' +
        listPages().map(function (p) { return '<a href="' + p[2] + '" style="--c:' + pageColor(p[0]) + '"' + (p[0] === APP ? ' aria-current="page"' : '') + '>' + pageIcon(p) + esc(p[1]) + '</a>'; }).join('') +
        '<div class="ix-pfoot">' + panelFoot(adm) + '</div></nav>';
    }, from);
  }
  function sheet(open, from) {
    openPanel('ix-sheet', open, function (adm) {
      var due = backupDue();
      var tile = function (k, icon, label, cls) { return '<button type="button" class="ix-stile' + (cls ? ' ' + cls : '') + '" data-ix="' + k + '">' + icon + '<span>' + tr(label) + '</span></button>'; };
      return '<div class="ix-scrim" data-ix="close"></div><div class="ix-shp" role="dialog" aria-modal="true" aria-label="' + tr('Search and Menu') + '"><span class="ix-grab" aria-hidden="true"></span>' +
        '<button type="button" class="ix-psearch" data-ix="search">' + svg(ICON.search) + '<span>' + tr('Search everything') + '</span></button><div class="ix-tiles6">' +
        (HAS_EDIT ? tile('edit', svg(ICON.edit), editing() ? 'Editing' : 'Edit') : '') +
        tile('theme', themeIcon(), themeNow() === 'light' ? 'Dark Mode' : 'Light Mode') +
        (adm ? tile('backup', svg(ICON.box), due ? 'Backup Due' : 'Backup', due ? 'due' : '') + tile('account', svg(ICON.gear), 'Settings') + tile('logout', svg(ICON.out), 'Log Out', 'danger')
             : tile('login', svg(ICON.key), 'Log In')) + '</div></div>';
    }, from);
  }
  function closePanels() { drawer(false); sheet(false); }
  /* Sidebar style on a phone: a swipe from the left edge opens the panel */
  var swipe = null;
  document.addEventListener('touchstart', function (e) {
    var t = e.touches[0]; swipe = null;
    if (t && t.clientX < 18 && NAV() === 'side' && phone() && H.hasAttribute('data-ix-bar')) swipe = { x: t.clientX, y: t.clientY };
  }, { passive: true });
  document.addEventListener('touchmove', function (e) {
    var t = e.touches[0]; if (!swipe || !t) return;
    if (t.clientX - swipe.x > 50 && Math.abs(t.clientY - swipe.y) < 40) { swipe = null; drawer(true); }
  }, { passive: true });

