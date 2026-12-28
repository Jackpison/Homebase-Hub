  /* ---------- (1.61.0) buttons instead of a dropdown ----------
     <select data-ix-seg> with 2 or 3 options becomes one row of buttons (role radiogroup). The select stays, hidden, and is the
     truth: a click sets it and fires "change"; code that sets select.value is followed on the next change or when the window opens. */
  function segBuild(sel) {
    if (sel._ixSeg || sel.options.length > 3 || !sel.options.length) return; sel._ixSeg = true;   // an empty one waits for its options
    var g = document.createElement('div'); g.className = 'ix-sgc'; g.setAttribute('role', 'radiogroup');
    var lab = sel.id && document.querySelector('label[for="' + sel.id + '"]'); if (lab) { if (!lab.id) lab.id = sel.id + '-l'; g.setAttribute('aria-labelledby', lab.id); } else if (sel.getAttribute('aria-label')) g.setAttribute('aria-label', sel.getAttribute('aria-label'));
    [].forEach.call(sel.options, function (o) {
      var b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'radio'); b.dataset.v = o.value; b.textContent = o.textContent;
      b.addEventListener('click', function () { if (sel.value === o.value) return; sel.value = o.value; sel.dispatchEvent(new Event('change', { bubbles: true })); paint(); });
      g.appendChild(b);
    });
    function paint() { [].forEach.call(g.children, function (b) { var on = b.dataset.v === sel.value; b.setAttribute('aria-checked', on ? 'true' : 'false'); b.tabIndex = on ? 0 : -1; }); }
    g.addEventListener('keydown', function (e) {
      var k = e.key, d = k === 'ArrowRight' || k === 'ArrowDown' ? 1 : k === 'ArrowLeft' || k === 'ArrowUp' ? -1 : 0; if (!d) return;
      e.preventDefault(); var bs = [].slice.call(g.children), i = bs.indexOf(document.activeElement); if (i < 0) i = bs.findIndex(function (b) { return b.dataset.v === sel.value; });
      var n = bs[(i + d + bs.length) % bs.length]; n.focus(); n.click();
    });
    sel.classList.add('ix-sgc-h'); sel.setAttribute('aria-hidden', 'true'); sel.tabIndex = -1; sel.parentNode.insertBefore(g, sel.nextSibling);
    sel._ixSegPaint = paint; sel.addEventListener('change', paint); paint();
    var d = sel.closest('dialog'); if (d) new MutationObserver(function () { if (d.open) paint(); }).observe(d, { attributes: true, attributeFilter: ['open'] });
    var pv = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');   // setting .value from a page's code repaints too
    Object.defineProperty(sel, 'value', { configurable: true, get: function () { return pv.get.call(sel); }, set: function (v) { pv.set.call(sel, v); paint(); } });
  }
  var SEG_SEL = 'select[data-ix-seg],select[data-ix-editbar]';
  function segAll(root) { [].forEach.call((root || document).querySelectorAll(SEG_SEL), segBuild); }
  // (1.67.1) only what was just added is looked at: before, every change anywhere on the page searched the whole page again
  function segAdded(list) {
    list.forEach(function (m) { if (m.target.nodeType === 1 && m.target.matches(SEG_SEL)) segBuild(m.target);   // options filled in later
      [].forEach.call(m.addedNodes, function (n) { if (n.nodeType !== 1) return; if (n.matches(SEG_SEL)) segBuild(n); else if (n.firstElementChild) segAll(n);
        if (n.matches('.ix-srow')) rowUpgrade(n); else if (n.firstElementChild) [].forEach.call(n.querySelectorAll('.ix-srow'), rowUpgrade); }); });   // (1.86.14) a window row added later becomes the one row too
  }
  whenBody(function () { segAll(); new MutationObserver(segAdded).observe(document.body, { childList: true, subtree: true }); });

  /* ---------- (1.61.0) one Settings window for every page ----------
     dialog.ix-sdlg: title + close X on top, a scrolling body, the buttons in a footer. The X does what Cancel does. */
  /* (1.64.0) every window opens with its first text field ready to type in (a computer only: a phone would pop the keyboard),
     and the focus never sits on the close X (it drew a yellow ring); with no field the window itself takes it */
  function sdlgFocus(d, body, x) {
    new MutationObserver(function () {
      if (!d.open || (x && document.activeElement !== x)) return;
      var f = matchMedia('(pointer:fine)').matches && body.querySelector('input:not(.swatch *):not([type=hidden]):not([disabled]):not([type=checkbox]):not([type=radio]):not([type=range]):not([type=color]):not([type=file]):not([type=date]):not([type=time]),select:not([disabled]),textarea:not([disabled])');
      if (f && f.offsetParent && f.getBoundingClientRect().bottom <= body.getBoundingClientRect().bottom) f.focus();   // (1.89.4) only a field in view: Box Settings opened scrolled to its end
       else { d.setAttribute('tabindex', '-1'); d.focus({ preventScroll: true }); }
    }).observe(d, { attributes: true, attributeFilter: ['open'] });
  }
  function sdlgBuild(d) {
    if (d._ixS) return; d._ixS = true;
    var plain = d.classList.contains('ix-plain');   // (1.61.9) a page's own window (Add Link, Edit Card...): the frame only, its fields keep their own layout
    if (d.querySelector('.dh,.ix-sh')) { var db = d.querySelector('.db'); if (db) db.classList.add('ix-sb'); /* (1.64.1) the same body as every window: its fields take the shared look */ if (!plain) sdlgDecorate(db, '.sh3'); sdlgFocus(d, d.querySelector('.db,.ix-sb') || d, d.querySelector('.dh [data-close],.dh .ib,.ix-sx')); return; }
    var c = d.querySelector(':scope>form') || (d.children.length === 1 && d.firstElementChild.tagName === 'DIV' ? d.firstElementChild : d), kids = [].slice.call(c.children);   // a form, a single wrapper (Info's Export) or the dialog itself
    var t = kids.filter(function (k) { return /^H[23]$/.test(k.tagName); })[0];
    var foot = kids.slice().reverse().filter(function (k) { return k.matches('.act,.actions'); })[0];
    if (!t || !foot) return;
    var h = document.createElement('div'); h.className = 'ix-sh';
    var x = document.createElement('button'); x.type = 'button'; x.className = 'ix-sx'; x.setAttribute('aria-label', tr('Close'));
    x.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
    x.addEventListener('click', function () {
      var cb = foot.querySelector('[data-close],[value=cancel],[data-r=cancel],[id$=cancel],[id$=Cancel]');
      if (cb) cb.click(); else d.close();
    });
    c.insertBefore(h, t); h.appendChild(t); h.appendChild(x);
    var b = document.createElement('div'); b.className = 'ix-sb';
    kids.forEach(function (k) { if (k !== t && k !== foot) b.appendChild(k); });
    c.insertBefore(b, foot); foot.classList.add('ix-sf'); if (!plain) sdlgDecorate(b, 'h3,h4');
    d.setAttribute('aria-labelledby', t.id || (t.id = (d.id || 'sd') + '-t'));
    sdlgFocus(d, b, x);
  }
  /* (1.61.5) the look inside a Settings window: each section's rows in one rounded card, a small coloured tile in front of each row */
  var RT = [
    /* (1.79.3) the two tab privacy rows: one shield with a check; blue for Private Tab, green for Encrypted Tab (they must come before the wider words below) */
    [/^\s*private tab\b/i, 'M12 3l7.5 3v5.5c0 4.6-3.1 8-7.5 9.5-4.4-1.5-7.5-4.9-7.5-9.5V6zM8.7 12.3l2.4 2.4 4.2-4.6', '59,130,246'],
    [/^\s*encrypted tab\b/i, 'M12 3l7.5 3v5.5c0 4.6-3.1 8-7.5 9.5-4.4-1.5-7.5-4.9-7.5-9.5V6zM8.7 12.3l2.4 2.4 4.2-4.6', '62,207,142'],
    /* (1.84.14) rows that shared one icon get their own: Tasks' Open On, Show, Sort By, Week Strip, Dates, Due Soon and Show Amounts; Links'
       Page Style, Show Site Address and Show Most Used */
    [/^\s*open on/i, 'M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4M10 17l5-5-5-5M15 12H3', '95,214,138'],
    [/^\s*show\s*$/i, 'M3 5h18l-7 8v6l-4 2v-8z', '76,201,240'],
    [/^\s*sort by/i, 'M7 4v16M3 16l4 4 4-4M17 20V4M13 8l4-4 4 4', '91,141,255'],
    [/^\s*week strip/i, 'M3 8h18v8H3zM9 8v8M15 8v8', '255,107,129'],
    [/^\s*dates?\s*$/i, 'M4 7h16M4 12h10M4 17h7', '179,146,240'],
    [/^\s*due soon/i, 'M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10 21h4', '255,138,92'],
    /* (1.86.4) Info's Box Settings */
    [/^\s*(width|height)\b/i, 'M4 9V4h5M20 15v5h-5M4 4l6 6M20 20l-6-6', '91,141,255'],
    [/^\s*pin to/i, 'M12 17v5M9 3h6l-1 6 3 3H7l3-3z', '255,138,92'],
    [/^\s*place\s*$/i, 'M7 7l-4 5 4 5M17 7l4 5-4 5M3 12h18', '76,201,240'],
    [/^\s*show amounts/i, 'M5 20V10M12 20V4M19 20v-7', '76,201,240'],
    [/^\s*page style/i, 'M12 3 3 8l9 5 9-5zM3 13l9 5 9-5M3 17.5l9 5 9-5', '179,146,240'],
    [/site address/i, 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1', '76,201,240'],
    [/^\s*how many to show/i, 'M9 4 7 20M17 4l-2 16M4 9h16M4 15h16', '255,138,92'],   // (1.89.4) Links' Most Used
    [/most used/i, 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z', '255,194,26'],
    /* (1.64.3) Encrypt first: "Encrypt All Private Tabs" has the word private and took the green lock of Hide From Visitors; now it keeps its own purple shield */
    /* (1.84.14) the rows of Import and Export: the same four tiles on every page */
    /* (1.86.15) Links' Import: the file you pick */
    [/^\s*bookmarks file/i, 'M6 3h12v18l-6-4-6 4z', '91,141,255'],
    [/^\s*import\b|^\s*upload files/i, 'M12 19V5M6 11l6-6 6 6M5 21h14', '34,197,94'],
    [/^\s*(export|pdf|excel|spreadsheet|calendar file|text(?! size))\b/i, 'M12 4v11M7 10l5 5 5-5M5 20h14', '59,130,246'],
    [/^\s*back up\b/i, 'M4 7h16v13H4zM4 7l2-3h12l2 3M10 12h4', '20,184,166'],
    [/^\s*earlier versions/i, 'M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5M12 7v5l3 2', '168,85,247'],
    [/encrypt|passphrase|recovery/i, 'M12 3l7.5 3v5.5c0 4.6-3.1 8-7.5 9.5-4.4-1.5-7.5-4.9-7.5-9.5V6zM9.5 12.5h5v3.5h-5zM10.5 12.5v-1a1.5 1.5 0 0 1 3 0v1', '179,146,240'],
    /* (1.86.17) Home's Widgets and Background windows: every row its own icon (before, about fifteen had the grey sliders and the clock rows a padlock) */
    [/^\s*slow zoom/i, 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4M11 8v6M8 11h6', '76,201,240'],
    [/^\s*darken/i, 'M12 3a9 9 0 1 0 9 9 7 7 0 0 1-9-9z', '179,146,240'],
    [/^\s*change background/i, 'M20 11a8 8 0 0 0-14.9-3M4 4v4h4M4 13a8 8 0 0 0 14.9 3M20 20v-4h-4', '91,141,255'],
    [/^\s*animated designs/i, 'M12 3l2 5 5 2-5 2-2 5-2-5-5-2 5-2zM19 15l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z', '255,107,129'],
    [/^\s*sources\s*$/i, 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18', '62,207,142'],
    [/^\s*video source|^\s*how often videos/i, 'M4 6h12v12H4zM16 10l5-3v10l-5-3', '255,107,129'],
    [/^\s*uploads\s*$|^\s*how often uploads/i, 'M12 16V4M7 9l5-5 5 5M4 20h16', '255,138,92'],
    [/^\s*photo source/i, 'M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15 9h.01', '255,138,92'],
    [/^\s*cards position/i, 'M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3', '91,141,255'],
    [/^\s*reset layout/i, 'M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5', '255,138,92'],
    [/^\s*save this layout/i, 'M5 3h11l3 3v15H5zM8 3v5h7V3M8 21v-7h8v7', '62,207,142'],
    [/^\s*focus timer/i, 'M7 3h10M7 21h10M8 3c0 5 8 5 8 9s-8 4-8 9M16 3c0 5-8 5-8 9', '255,138,92'],
    [/^\s*habit streaks/i, 'M12 21a6 6 0 0 0 6-6c0-4-3-6-4-10-2 2-3 4-3 6-1-1-2-2-2-3-2 2-3 4-3 7a6 6 0 0 0 6 6z', '255,107,129'],
    [/^\s*year progress/i, 'M12 3a9 9 0 1 0 9 9h-9z', '179,146,240'],
    [/^\s*today\s*$/i, 'M9 6h11M9 12h11M9 18h11M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2', '62,207,142'],
    [/^\s*quote of the day/i, 'M5 7h5v6c0 2-1 4-4 4M14 7h5v6c0 2-1 4-4 4', '179,146,240'],
    [/^\s*scratch pad/i, 'M13 21h8M16.4 3.6a2.1 2.1 0 0 1 3 3L7.4 18.6 3 20l1.4-4.4z', '255,194,26'],
    [/^\s*upcoming bills/i, 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6M9 16h3', '62,207,142'],
    [/^\s*recent tools/i, 'M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z', '255,138,92'],
    [/^\s*search\s*$/i, 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4', '91,141,255'],
    [/^\s*converter/i, 'M4 8h15l-4-4M20 16H5l4 4', '76,201,240'],
    [/^\s*recent files/i, 'M6 3h8l4 4v14H6zM14 3v4h4', '91,141,255'],
    [/^\s*server status/i, 'M4 4h16v6H4zM4 14h16v6H4zM8 7h.01M8 17h.01', '62,207,142'],
    [/only me|private|\block\b|password/i, 'M5 11h14v10H5zM8 11V8a4 4 0 0 1 8 0v3', '80,200,140'],
    /* (1.80.1) Home Settings and Widgets: each row has an icon that fits it */
    [/hide from visitors/i, 'M5 11h14v10H5zM8 11V8a4 4 0 0 1 8 0v3', '80,200,140'],
    [/home tour|tour\b/i, 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM15.5 8.5l-2 5-5 2 2-5z', '255,194,26'],
    [/^\s*edit bar/i, 'M4 7h10M18 7h2M4 17h2M10 17h10M14 5v4M8 15v4', '179,146,240'],
    /* (1.84.1) Card Look: a stack of layers for Card Style, a rounded corner for Corners */
    [/^\s*card style/i, 'M12 3 3 8l9 5 9-5zM3 13l9 5 9-5M3 17.5l9 5 9-5', '179,146,240'],
    [/^\s*corners/i, 'M5 20V12a7 7 0 0 1 7-7h8M5 20h.01M20 5h.01', '76,201,240'],
    [/countdown/i, 'M9 3h6M12 8v5l3 2M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16z', '255,107,129'],
    [/world clock|time zone/i, 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18', '91,141,255'],
    [/weather/i, 'M7 18a4 4 0 0 1-.5-8A6 6 0 0 1 18 9.5 4 4 0 0 1 17 18z', '76,201,240'],
    [/pinned note|note\b/i, 'M6 3h9l4 4v14H6zM14 3v5h5M9 13h6M9 17h4', '255,194,26'],
    [/show the clock|^\s*clock/i, 'M12 7v5l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z', '255,194,26'],
    [/google|icons?\b/i, 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18', '255,138,92'],
    [/colou?r|ribbon|accent|palette/i, 'M12 3a9 9 0 1 0 0 18c1.5 0 2-1 1.5-2-.5-1.2.3-2.5 1.6-2.5H17a4 4 0 0 0 4-4c0-5-4-9.5-9-9.5zM7.5 11h.01M10 7.5h.01M14.5 7.5h.01', '255,107,129'],
    [/visit|count|analytics/i, 'M5 20V10M12 20V4M19 20v-7', '91,141,255'],
    [/text size|font/i, 'M4 19 9 5l5 14M6 14h6M16 19l2.5-7 2.5 7M17 17h3', '255,194,26'],
    [/edit bar|bar\b|menu/i, 'M3 15h18v4H3zM7 11l2-2 2 2', '76,201,240'],
    [/column|order|sort/i, 'M5 4v16M12 4v16M19 4v16', '91,141,255'],
    [/calendar|due|week|date|remind/i, 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4', '255,107,129'],
    [/amount|price|stat|currency|spend/i, 'M12 3v18M16 7c-1-1-2.5-1.5-4-1.5-2.5 0-4 1-4 2.8 0 4 8 2 8 5.7 0 1.8-1.7 2.8-4 2.8-1.7 0-3.2-.6-4.2-1.7', '95,214,138'],
    [/share|link|webcal/i, 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1', '91,141,255'],
    [/storage|limit|disk|photo|upload|background/i, 'M4 7h16v10H4zM8 17v3M16 17v3M4 11h16', '255,138,92'],
    [/trash|delete|erase/i, 'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13', '170,170,170'],
    [/export|import|backup/i, 'M12 4v11m-4-4 4 4 4-4M5 20h14', '255,138,92'],
    [/title|name|page/i, 'M13 21h8M15 5l4 4M16.376 3.622a1 1 0 0 1 3.002 3.002L7.368 18.635a2 2 0 0 1-.855.506l-2.872.838a.5.5 0 0 1-.62-.62l.838-2.872a2 2 0 0 1 .506-.854z', '91,141,255'],
    [/welcome|hello|greeting/i, 'M12 3l2 5 5 2-5 2-2 5-2-5-5-2 5-2z', '255,194,26'],
    [/api key|token/i, 'M21 2l-2 2m-7.6 7.6a5.5 5.5 0 1 1-7.8 7.8 5.5 5.5 0 0 1 7.8-7.8zm0 0L15.5 7.5m0 0l3 3L22 7l-3-3m-3.5 3.5L19 4', '255,194,26'],
    [/tint|opacity|blur|glass/i, 'M12 3s6 6.5 6 11a6 6 0 0 1-12 0c0-4.5 6-11 6-11z', '179,146,240'],
    [/widget|clock|show/i, 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z', '76,201,240']
  ];
  function rtHit(text) { return RT.filter(function (r) { return r[0].test(text); })[0] || [0, 'M4 7h10M18 7h2M4 17h2M10 17h10M14 5v4M8 15v4', '170,170,170']; }
  function rowTile(text) {
    var hit = rtHit(text), t = document.createElement('span'); t.className = 'ix-rt'; t.setAttribute('aria-hidden', 'true');
    t.style.setProperty('--c', 'rgb(' + hit[2] + ')');   // (1.66.1) a solid colour tile with a white icon, like the Settings menu
    t.innerHTML = '<svg viewBox="0 0 24 24"><path d="' + hit[1] + '"/></svg>'; return t;
  }
  /* ---------- (1.86.14) the one settings row ----------
     Every row on the Settings page and in every page's settings window comes from here: an icon tile, a title and a line under it
     (desc), what you can do on the right (act) and what opens under it (body). A window row (win) is the compact size of the same
     row: its title is the label of its control and its tile picks an icon from the words (rt, else the title). title, desc, act and
     body are markup: a caller puts plain text through esc() first. */
  function hubRow(o) {
    var tile, tt = '<b>' + o.title + '</b>' + (o.desc ? '<small>' + o.desc + '</small>' : ''), tag = o.label ? 'label' : 'span';
    if (o.win) {
      var hit = rtHit(o.rt || o.text || ''); tile = '<span class="ix-rc-i ix-rt" aria-hidden="true" style="--c:rgb(' + hit[2] + ')"><svg viewBox="0 0 24 24"><path d="' + hit[1] + '"/></svg></span>';
      tt = '<' + tag + ' class="ix-rc-t"' + (o.label ? ' for="' + o.label + '"' : '') + '>' + tt + '</' + tag + '>';
    } else {
      // (1.87.1) o.k: the row's own tile colour (a fixed #hex from our code), so rows in one part are told apart at a glance
      tile = o.plain ? '' : '<span class="ix-rc-i"' + (o.color ? ' style="background:' + o.color + ';color:#fff"' : o.k && /^#[0-9a-f]{6}$/i.test(o.k) ? ' style="--sc:' + o.k + '"' : '') + '>' + svg(o.ic) + '</span>';
      tt = '<div class="ix-rc-t">' + tt + '</div>';
    }
    return '<div class="ix-rc' + (o.win ? ' ix-rcw' : '') + (o.plain ? ' ix-rcp' : '') + (o.cls ? ' ' + o.cls : '') + '"' + (o.id ? ' id="' + o.id + '"' : '') + (o.rt ? ' data-rt="' + esc(o.rt) + '"' : '') + '>' + tile + tt +
      (o.act ? '<div class="ix-rc-a">' + o.act + '</div>' : '') + (o.body ? '<div class="ix-rc-x"' + (o.hide ? ' hidden' : '') + '>' + o.body + '</div>' : '') + '</div>';
  }
  function sdlgDecorate(body, headSel) {
    if (!body || body._ixG) return; body._ixG = true;
    var kids = [].slice.call(body.children), grp = null;
    kids.forEach(function (k) {
      if (k.matches(headSel)) { grp = null; return; }
      if (k.matches('.ix-sub')) { grp = null; return; }   // (1.64.0) a panel with its own headings and cards (Colors' Dark and Light sets): decorated below
      if (k.matches('.err,[id$=Err],.ix-sb-skip,.split,p:not(.hint)')) return;   // status lines and old leftovers stay outside the cards
      if (k.matches('p.hint,.hint') && !grp) return;
      // (1.61.6) a hidden row (Encrypt All Private Tabs) joins its card too, so it is not drawn loose once it shows; a hint stays with its row
      if (!grp) { grp = document.createElement('div'); grp.className = 'ix-grp'; body.insertBefore(grp, k); }
      grp.appendChild(k);
    });
    [].forEach.call(body.querySelectorAll('.ix-srow'), rowUpgrade);   // (1.86.14) a row a page wrote by hand becomes the one row
    [].forEach.call(body.querySelectorAll('.g-row:not(.stack)'), function (r) {
      var lab = r.querySelector('label,.g-label,span'); if (!lab || r.querySelector('.ix-rt') || r.classList.contains('ix-nt')) return;   // ix-nt: a row without a tile (a colour row has its own swatch)
      r.insertBefore(rowTile(r.getAttribute('data-rt') || (lab.firstChild && lab.firstChild.textContent || lab.textContent || '')), r.firstChild);
    });
    [].forEach.call(body.querySelectorAll(':scope>.ix-sub'), function (sub) { sdlgDecorate(sub, headSel); });
    [].forEach.call(body.querySelectorAll('.ix-grp'), function (g) { if (!g.children.length) g.remove(); });
  }
  /* (1.86.14) A row a page writes by hand in a window (class ix-srow: its words first, a <span> or <label> with a <small> line, then its
     controls) is turned into the one row, in place: the same element (its id, classes and data stay, so a page that holds it still
     has it), its words as the row's title, the same <small> (its id stays) and the same controls (moved, so their handlers stay).
     The Settings page's own ix-srow (its steps and fields) is not a window row and is left alone. */
  function rowUpgrade(el) {
    if (el._ixRow || !el.closest('dialog') || el.closest('#ix-page')) return;
    var kids = [].slice.call(el.children).filter(function (k) { return !k.classList.contains('ix-rt'); }), txt = kids[0];
    if (!txt || !/^(SPAN|LABEL)$/.test(txt.tagName)) return;
    el._ixRow = true;
    var had = document.activeElement && el.contains(document.activeElement) ? document.activeElement : null;   // moving a control takes its focus away
    var small = txt.querySelector('small'), title = [].filter.call(txt.childNodes, function (n) { return n.nodeType === 3; }).map(function (n) { return n.textContent; }).join('').trim();
    var forId = txt.tagName === 'LABEL' && el.tagName !== 'LABEL' ? txt.htmlFor : '';
    var t = document.createElement('template');
    t.innerHTML = hubRow({ win: true, rt: el.getAttribute('data-rt') || title, text: title, label: forId ? esc(forId) : '', title: esc(title), act: ' ' });
    var nr = t.content.firstChild, tile = nr.querySelector('.ix-rc-i'), rt = nr.querySelector('.ix-rc-t'), ra = nr.querySelector('.ix-rc-a');
    if (small) rt.appendChild(small);
    ra.textContent = ''; kids.slice(1).forEach(function (k) { ra.appendChild(k); });
    el.textContent = '';
    if (!el.classList.contains('ix-nt')) el.appendChild(tile);   // ix-nt: a row without a tile (a colour row has its own swatch)
    el.appendChild(rt); el.appendChild(ra);
    el.classList.remove('ix-srow'); el.classList.add('ix-rc', 'ix-rcw');
    if (had) had.focus({ preventScroll: true });
  }
  /* ---------- (1.86.5) one way to describe a page's settings window ----------
     A page gives its parts and rows as plain data; this draws the same markup every window uses (a heading per part, a row per
     setting, Cancel and Save Settings), and the frame above boxes it and gives each row its tile. The rows every page has are
     written once here: Page Title, the page's Tour, Hide From Visitors (a switch, or Always On), Text Sizes and Edit Bar.
     Each page keeps its own ids and its own saving. */
  /* (1.86.5) One description, one window: a page passes plain data, these draw the rows every page shares once. */
  function stdRow(r) {
    var i = esc(r.id), sw = '<input type="checkbox" class="ix-sw" id="' + i + '">';
    return ({
      title: ['Page Title', 'Shown in the browser tab.', '<input id="' + i + '" maxlength="' + (r.max || 60) + '" autocomplete="off"' + (r.ph ? ' placeholder="' + esc(tr(r.ph)) + '"' : '') + '>', 1],
      tour: [tr('{page} Tour', { page: tr(r.page) }), '', '<button type="button" class="btn" id="' + i + '" data-hub-tour>' + tr('Take the Tour') + '</button>', 1],
      hide: ['Hide From Visitors', 'Visitors must log in first. They see nothing of this page.', sw, 1],
      always: ['Hide From Visitors', tr('Visitors must log in to see {page}. This cannot be turned off.', { page: tr(r.page) }), '<span class="ix-always" id="' + i + '">' + tr('Always On') + '</span>'],
      sizes: ['Text Sizes', '', '<button type="button" id="' + i + '" data-hub-action="sizes">' + tr('Change') + '</button>'],
      editbar: ['Edit Bar', 'Icons Only shows each name on hover.', '<select id="' + i + '" data-ix-editbar><option value="icons">' + tr('Icons Only') + '</option><option value="text">' + tr('Icons and Text') + '</option></select>', 1]
    })[r.std];
  }
  // A row: {std} for a shared one, or {title, desc, id} with a control: sw (a switch), opts ([[value, text]...], a list; seg: drawn as buttons) or ctl (the page's own markup).
  function settingsRow(r) {
    var d = r.std ? stdRow(r) : [], i = esc(r.id || ''), t = r.title || d[0], ds = r.desc || d[1];
    var ctl = r.ctl || (r.sw ? '<input type="checkbox" class="ix-sw" id="' + i + '">' : r.opts ? '<select id="' + i + '"' + (r.seg ? ' data-ix-seg' : '') + '>' + r.opts.map(function (o) { return '<option value="' + esc(o[0]) + '">' + esc(tr(o[1])) + '</option>'; }).join('') + '</select>' : d[2] || '');
    var lab = r.label || (d[3] || r.sw || r.opts ? r.id : '');
    return hubRow({ win: true, rt: r.rt || (LOC ? t : ''), text: t, id: r.rowId ? esc(r.rowId) : '', label: lab ? esc(lab) : '', title: esc(tr(t)), desc: ds ? esc(tr(ds)) : '', act: ctl });
  }
  function settingsParts(parts) {   // the parts of a window: each a heading and its rows (a string row is the page's own markup)
    return parts.map(function (p) { return '<h3>' + esc(tr(p.name)) + '</h3>' + p.rows.map(function (r) { return typeof r === 'string' ? r : settingsRow(r); }).join(''); }).join('');
  }
  // spec: {title, parts: [{name, rows}], after: markup under the parts, foot: {cancel, save, saveText, btn: the page's button class, pri: its main-button class}, form: {id, method}}.
  // In a form, Save submits it; with method "dialog", Cancel closes the window as the browser's own cancel does.
  function settingsWindow(d, spec) {
    if (typeof d === 'string') d = document.getElementById(d);
    var f = spec.foot || {}, fm = spec.form, dlgForm = fm && fm.method === 'dialog';
    var html = '<h2>' + esc(tr(spec.title)) + '</h2>' + settingsParts(spec.parts) + (spec.after || '') + '<div class="act"><button ' + (dlgForm ? 'value="cancel" formnovalidate' : 'type="button"') + (f.btn ? ' class="' + esc(f.btn) + '"' : '') + ' id="' + esc(f.cancel) + '">' + tr('Cancel') + '</button><button type="' + (fm ? 'submit' : 'button') + '" class="' + esc((f.btn ? f.btn + ' ' : '') + (f.pri || 'pri')) + '" id="' + esc(f.save) + '" data-ix-save>' + esc(tr(f.saveText || 'Save Settings')) + '</button></div>';
    d.innerHTML = fm ? '<form' + (fm.id ? ' id="' + esc(fm.id) + '"' : '') + (dlgForm ? ' method="dialog"' : '') + '>' + html + '</form>' : html;
    d._ixS = false; sdlgBuild(d);
    return d;
  }
  function sdlgAll() { [].forEach.call(document.querySelectorAll('dialog.ix-sdlg'), sdlgBuild); [].forEach.call(document.querySelectorAll('dialog.sheet .sb'), function (b) { sdlgDecorateSheet(b); }); }
  function sdlgDecorateSheet(b) {   // Home's own sheets (1.64.3): the same tiles on every row (a row with a field or slider under it too), the same Save Settings dimming, and the focus off the X
    if (b._ixT) return; b._ixT = true;
    var tiles = function () { [].forEach.call(b.querySelectorAll('.g-row'), function (r) { var lab = r.querySelector('.g-label'); if (lab && !r.querySelector('.ix-rt')) r.insertBefore(rowTile(r.getAttribute('data-rt') || (lab.firstChild ? lab.firstChild.textContent : '')), r.firstChild); }); };
    tiles();
    // (1.82.8) rows the page draws later (API keys, sources, custom sources) get their tile too; before, they had an empty space where it belongs
    if (window.MutationObserver) { var tq = 0; new MutationObserver(function () { if (!tq) tq = requestAnimationFrame(function () { tq = 0; tiles(); }); }).observe(b, { childList: true, subtree: true }); }
    var d = b.closest('dialog'); if (!d) return;
    sdlgFocus(d, b, d.querySelector('.sh .x'));
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', sdlgAll); else sdlgAll();   // the dialogs are further down the page than the body

