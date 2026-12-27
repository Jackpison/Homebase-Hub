  /* (1.86.10) the bar's part of Look as rows (Navigation Style, Tabs); pLook puts it in the page, bindBarPart wires it */
  function barPartHtml() {
    return '<div class="ix-autob ix-secb">' + barHtml() + rowCard({ ic: ICON.tabs, k: '#f97316', title: tr('Tabs'), desc: tr('The pages in your bar, in this order. Drag a tab to move it, and click a name to rename it. Home is your logo and site name.'),
      body: '<div class="ix-tabl" id="ix-tabl"></div><div class="ix-row"><button type="button" class="ix-btn" id="ix-tabreset">' + tr('Reset Names and Order') + '</button></div>' }) + '</div>';
  }
  function bindBarPart(p) {
    bindBar(p);
    tabEditor(p.querySelector('#ix-tabl'));
    p.querySelector('#ix-tabreset').onclick = function () { draft.pages = []; tabEditor(p.querySelector('#ix-tabl')); preview(); markDirty(true); };
  }
  /* Settings > Appearance > Look > Tabs (1.67.2; General > Tabs before 1.70.0, on Look since 1.78.0). Home is not listed: the logo and site name lead there.
     (1.84.13) Two groups: In the Bar (drag to move, Hide) and Hidden (Show puts the tab back at the end of the bar). Each tab says what its page is for,
     or the name it had before you renamed it. The list is the preview, so the strip that copied the bar is gone. */
  var GRIP = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6h.01M9 12h.01M9 18h.01M15 6h.01M15 12h.01M15 18h.01"/></svg>';
  var TAB_ABOUT = { links: tr('Bookmarks in tabs'), info: tr('Notes in boxes'), cards: tr('Card details, kept private'), tasks: tr('Lists, repeats and reminders'), files: tr('Locked files and share links'), tools: tr('Small tools that run in your browser') };
  function tabEditor(box) {
    var all = pageList(draft).map(function (q) { var d = PAGE_DEF.filter(function (x) { return x[0] === q[0]; })[0];
      return { id: q[0], name: q[1] === d[1] ? '' : q[1], hide: q[4], def: d[1], icon: d[3] }; });
    var home = all.filter(function (x) { return x.id === 'home'; })[0], list = all.filter(function (x) { return x.id !== 'home'; });
    // every change marks the window as changed at once: a drag ends without a click, so Save Settings stayed grey until another click (1.67.2)
    var keep = function () { draft.pages = (home ? [home] : []).concat(list).map(function (x) { return { id: x.id, name: x.name, hide: x.hide }; }); preview(); markDirty(true); };
    var tile = function (x) { return '<span class="ix-pgt" style="--c:' + K.pageColor(x.id) + '" aria-hidden="true">' + (K.pageTile(x.id) || svg(x.icon)) + '</span>'; };
    var about = function (x) { return x.name && x.name !== x.def ? tr('Renamed from {name}', { name: x.def }) : (TAB_ABOUT[x.id] || ''); };
    var shown = function () { return list.filter(function (x) { return !x.hide; }); };
    var dragFrom = -1;
    function row(x) {
      var i = list.indexOf(x);
      return '<div class="ix-pgr' + (x.hide ? ' off' : '') + '"' + (x.hide ? '' : ' draggable="true"') + ' data-i="' + i + '">' +
        (x.hide ? '<span class="ix-pgg"></span>' : '<span class="ix-pgg" title="' + tr('Drag to move') + '">' + GRIP + '</span>') + tile(x) +
        '<span class="ix-pgn"><input type="text" maxlength="20" value="' + esc(x.name) + '" placeholder="' + esc(x.def) + '" title="' + tr('Click to rename') + '" aria-label="' + esc(x.hide ? tr('Name of the tab {name}', { name: x.def }) : tr('Name of the tab {name} (Alt + Up or Down moves it)', { name: x.def })) + '" data-k="name">' +
        '<small class="ix-pgd">' + esc(about(x)) + '</small></span>' +
        '<button type="button" class="ix-pgb" data-k="' + (x.hide ? 'show' : 'hide') + '" aria-label="' + esc(x.hide ? tr('Show the tab {name}', { name: x.def }) : tr('Hide the tab {name}', { name: x.def })) + '">' + svg(x.hide ? ICON.plus : ICON.eyeoff) + '<span>' + (x.hide ? tr('Show') : tr('Hide')) + '</span></button></div>';
    }
    function draw() {
      var on = shown(), off = list.filter(function (x) { return x.hide; });
      box.innerHTML = '<div class="ix-tabh">' + tr('In the Bar') + '<b>' + on.length + '</b></div><div class="ix-tabg" data-g="on">' + on.map(row).join('') + '</div>' +
        '<div class="ix-tabh">' + tr('Hidden') + '<b>' + off.length + '</b></div><div class="ix-tabg" data-g="off">' + (off.length ? off.map(row).join('') : '<p class="ix-tabe">' + tr('Nothing hidden. A tab you hide waits here, ready to come back.') + '</p>') + '</div>';
    }
    function focusRow(x, sel) { var r = box.querySelector('.ix-pgr[data-i="' + list.indexOf(x) + '"] ' + sel); if (r) r.focus(); }
    function move(i, j) { if (j < 0 || j >= list.length || i === j || list[j].hide) return false; var x = list.splice(i, 1)[0]; list.splice(j, 0, x); draw(); keep(); return true; }
    box.oninput = function (e) {
      var r = e.target.closest('.ix-pgr'); if (!r || e.target.dataset.k !== 'name') return;
      var x = list[+r.dataset.i]; x.name = e.target.value.trim(); r.querySelector('.ix-pgd').textContent = about(x); keep();
    };
    box.onclick = function (e) {
      var b = e.target.closest('.ix-pgb'); if (!b) return;
      var x = list[+b.closest('.ix-pgr').dataset.i];
      if (b.dataset.k === 'hide') {
        if (shown().length === 1) { toast('Keep at least one tab.'); return; }
        x.hide = true;
      } else {   // back at the end of the bar, where you can see it come back
        var last = list.indexOf(shown().pop()); list.splice(list.indexOf(x), 1); list.splice(last + 1, 0, x); x.hide = false;
      }
      draw(); keep(); focusRow(x, '.ix-pgb');
    };
    // from the keyboard: Alt + Up or Down on a tab's name moves it one place among the shown tabs, and the name keeps the focus
    box.onkeydown = function (e) {
      if (!e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
      var r = e.target.closest('.ix-pgr'); if (!r) return;
      var x = list[+r.dataset.i], on = shown(), k = on.indexOf(x), y = on[k + (e.key === 'ArrowUp' ? -1 : 1)]; if (k < 0 || !y) return;
      e.preventDefault(); if (move(list.indexOf(x), list.indexOf(y))) focusRow(x, 'input[data-k=name]');
    };
    var target = function (e) { var r = e.target.closest('.ix-pgr'); return r && !r.classList.contains('off') ? r : null; };
    box.ondragstart = function (e) { var r = e.target.closest && e.target.closest('.ix-pgr'); if (!r || r.classList.contains('off') || e.target.tagName === 'INPUT') return; dragFrom = +r.dataset.i; r.classList.add('drag'); try { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', r.dataset.i); } catch (er) {} };
    box.ondragover = function (e) {
      if (dragFrom < 0) return; var r = target(e); if (!r) return; e.preventDefault();
      box.querySelectorAll('.over').forEach(function (x) { if (x !== r) x.classList.remove('over'); }); if (+r.dataset.i !== dragFrom) r.classList.add('over');
    };
    box.ondrop = function (e) { var r = target(e); if (dragFrom >= 0 && r) { e.preventDefault(); move(dragFrom, +r.dataset.i); } dragFrom = -1; };
    box.ondragend = function () { dragFrom = -1; box.querySelectorAll('.drag,.over').forEach(function (x) { x.classList.remove('drag'); x.classList.remove('over'); }); };
    draw();
  }
