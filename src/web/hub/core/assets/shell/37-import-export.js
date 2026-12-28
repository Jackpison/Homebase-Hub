  /* ---------- 3c. (1.84.14) Import and Export: one window on every page ----------
     A page's export items (data-hub-group="Export", each with a data-hub-desc) fold into one edit bar button, Import and Export. Its
     window has the same three parts on every page: Import (what this page takes in: Settings › Backup & Restore › Import reads the
     file, or the page's own way in), Export (one row per format), and Back Up (this page alone, and its earlier versions). Links keeps
     its own Import and Export window, which has the bookmark steps. */
  var IO = {
    info: { imp: 'Google Keep, Notion or text notes, as a new tab.', ver: true },
    cards: { imp: 'A spreadsheet of cards (CSV).', ver: true },
    tasks: { imp: 'Todoist (CSV) or a calendar file (.ics).', ver: true },
    files: { own: 'Upload' },
    home: { ver: true }
  };
  var ioHas = function () { return !!IO[APP] && S.admin === true; };
  var ioName = function () { var p = pageList().filter(function (x) { return x[0] === APP; })[0]; return p ? p[1] : tr('This Page'); };
  function ioGo(hash, only) {
    try { if (only) sessionStorage.setItem('ix-bkonly', only); } catch (e) {}
    location.href = ROOT + 'web/settings/#' + hash;
  }
  function ioOpen() {
    var cfg = IO[APP] || {}, name = ioName(), d = document.getElementById('ix-io');
    if (d) d.remove();
    var exps = hubItems().filter(function (it) { return it.group === 'Export'; });
    var row = function (rt, title, desc, btn, attr) {
      return '<div class="ix-srow" data-rt="' + rt + '"><span>' + esc(title) + '<small>' + esc(desc) + '</small></span><button type="button" ' + attr + '>' + esc(btn) + '</button></div>';
    };
    var html = '<form method="dialog"><h3>Import and Export</h3>';
    if (cfg.imp || cfg.own) {
      html += '<h4>Import</h4>';
      html += cfg.own ? row('upload files', 'Upload Files', 'From this device, or drop them on the page.', 'Upload', 'data-io="own"')
        : row('import', 'Import From Another App', cfg.imp, 'Choose File', 'data-io="imp"');
    }
    if (exps.length) {
      html += '<h4>Export</h4>';
      exps.forEach(function (it, i) { html += row('export', it.label, it.el.getAttribute('data-hub-desc') || '', 'Download', 'data-io="x" data-i="' + i + '"'); });
    }
    html += '<h4>Back Up</h4>' + row('back up', tr('Back Up {page}', { page: name }), tr('One file with only {page} in it.', { page: name }), 'Back Up', 'data-io="bk"');
    if (cfg.ver) html += row('earlier versions', 'Earlier Versions', 'Copies kept while you edit. Bring one back.', 'Open', 'data-io="ver"');
    html += '<div class="act"><button type="button" class="btn" data-close>Close</button></div></form>';
    d = document.createElement('dialog'); d.id = 'ix-io'; d.className = 'ix-sdlg ix-pset'; d.innerHTML = html; trDom(d);
    document.body.appendChild(d); sdlgBuild(d);
    d.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b || !d.contains(b)) return;
      var k = b.getAttribute('data-io');
      if (b.hasAttribute('data-close')) { d.close(); return; }
      if (!k) return;
      d.close();
      if (k === 'x') { var it = exps[+b.getAttribute('data-i')]; if (it) it.el.click(); }
      else if (k === 'own') runItem(cfg.own);
      else if (k === 'imp') ioGo('backup/import');
      else if (k === 'bk') ioGo('backup/overview', APP);
      else if (k === 'ver') ioGo('backup/restore');
    });
    d.addEventListener('close', function () { setTimeout(function () { d.remove(); }, 0); });
    d.showModal();
  }
