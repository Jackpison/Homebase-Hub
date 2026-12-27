  /* ---------- Changelog: web/hub/docs/CHANGELOG.md, read through the API (the docs folder is closed to browsers).
     (1.88.0) its versions are drawn as the timeline of Settings > Updates (70-updates.js) ---------- */
  var CL = null;             // the parsed file (kept while Settings is open)
  function mdInline(src) {                // everything is escaped first; only code, bold, italic and web links are turned back into markup
    // (1.87.0) code is set aside first, so bold around a code word works too ("**Never delete `site-data`.**")
    var codes = [], t = esc(String(src).replace(/\u0000/g, '').replace(/`([^`]+)`/g, function (m, c) { codes.push(c); return '\u0000' + (codes.length - 1) + '\u0000'; }));
    t = t.replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/(^|[^*\w])\*([^*\s][^*]*)\*(?![\w*])/g, '$1<i>$2</i>');
    t = t.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
    return t.replace(/\u0000(\d+)\u0000/g, function (m, n) { return '<code>' + esc(codes[+n]) + '</code>'; });
  }
  function mdBlocks(md) {
    var L = String(md).replace(/\r/g, '').split('\n'), out = [], i = 0, stack = [];
    var closeTo = function (n) { while (stack.length > n) out.push('</li></' + stack.pop() + '>'); };
    while (i < L.length) {
      var ln = L[i], m;
      if (/^```/.test(ln)) {                                           // a code block
        closeTo(0); var code = []; i++;
        while (i < L.length && !/^```/.test(L[i])) code.push(L[i++]);
        i++; out.push('<pre><code>' + esc(code.join('\n')) + '</code></pre>'); continue;
      }
      if ((m = /^(\s*)([-*]|\d+\.)\s+(.*)$/.exec(ln))) {               // a list item; two spaces of indent = one level deeper
        var lvl = Math.floor(m[1].length / 2) + 1, tag = /\d/.test(m[2]) ? 'ol' : 'ul';
        if (lvl > stack.length) { while (stack.length < lvl) { out.push('<' + tag + '>'); stack.push(tag); } out.push('<li>' + mdInline(m[3])); }
        else { closeTo(lvl); out.push('</li><li>' + mdInline(m[3])); }
        i++; continue;
      }
      if (stack.length && /^\s{2,}\S/.test(ln)) { out.push('<br>' + mdInline(ln.trim())); i++; continue; }   // a wrapped list line
      closeTo(0);
      if (!ln.trim()) { i++; continue; }
      if ((m = /^(#{1,6})\s+(.*)$/.exec(ln))) { var h = Math.min(6, Math.max(4, m[1].length + 1)); out.push('<h' + h + '>' + mdInline(m[2]) + '</h' + h + '>'); i++; continue; }
      if (/^-{3,}\s*$/.test(ln)) { i++; continue; }
      if (/^\|/.test(ln)) {                                            // a table
        var rows = []; while (i < L.length && /^\|/.test(L[i])) rows.push(L[i++]);
        var cells = function (r) { return r.replace(/^\||\|\s*$/g, '').split('|').map(function (c) { return c.trim(); }); };
        var head = cells(rows[0]), bodyRows = rows.slice(/^\|[\s:|-]+\|?\s*$/.test(rows[1] || '') ? 2 : 1);
        out.push('<div class="ix-tblw"><table><thead><tr>' + head.map(function (c) { return '<th>' + mdInline(c) + '</th>'; }).join('') + '</tr></thead><tbody>' +
          bodyRows.map(function (r) { return '<tr>' + cells(r).map(function (c) { return '<td>' + mdInline(c) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>'); continue;
      }
      if (/^>\s?/.test(ln)) { var q = []; while (i < L.length && /^>\s?/.test(L[i])) q.push(L[i++].replace(/^>\s?/, '')); out.push('<blockquote>' + mdInline(q.join(' ')) + '</blockquote>'); continue; }
      var para = [ln]; i++;
      while (i < L.length && L[i].trim() && !/^(#{1,6}\s|```|\||>|\s*([-*]|\d+\.)\s)/.test(L[i])) para.push(L[i++]);
      out.push('<p>' + mdInline(para.join(' ')) + '</p>');
    }
    closeTo(0); return out.join('');
  }
  function clParse(md) {
    var secs = [], cur = null, fence = false;
    String(md).replace(/\r/g, '').split('\n').forEach(function (ln) {
      if (/^```/.test(ln)) fence = !fence;
      var m = !fence && /^## (.+)$/.exec(ln);
      if (m) { cur = { title: m[1].trim(), lines: [] }; secs.push(cur); } else if (cur) cur.lines.push(ln);
    });
    var map = {}, entries = [], notes = [];
    secs.forEach(function (x) {
      var body = x.lines.join('\n').replace(/\n-{3,}\s*$/, '').replace(/^\s+|\s+$/g, '');
      if (x.title === 'Version Map') {
        body.split('\n').forEach(function (r) { var c = /^\|\s*([^|]+?)\s*\|\s*(.+?)\s*\|\s*$/.exec(r); if (c && c[1] !== 'Version' && !/^-+$/.test(c[1])) map[c[1]] = c[2]; });
        x.mapRows = body.split('\n').filter(function (r) { return /^\|/.test(r); }).slice(2).map(function (r) { var c = /^\|\s*([^|]+?)\s*\|\s*(.+?)\s*\|\s*$/.exec(r); return c ? [c[1], c[2]] : null; }).filter(Boolean);
        CL.mapRows = x.mapRows;
      } else if (/^\d/.test(x.title)) {
        var d = /^(\S+?)(?:\s*\((\d{4}-\d{2}-\d{2})\))?(?::\s*(.*))?$/.exec(x.title) || [x.title, x.title];
        var firstWord = x.title.split(/\s|:/)[0];
        entries.push({ ver: firstWord, title: x.title, date: d[2] || '', label: d[3] || '', body: body });
      } else notes.push({ title: x.title, body: body });
    });
    entries.forEach(function (e) { e.summary = map[e.ver] || map[e.title] || ''; });
    return { entries: entries, notes: notes };
  }
  function clLoad() {
    if (CL && CL.entries) return Promise.resolve(CL);
    return api('changelog').then(function (j) {
      if (!j || !j.ok) throw new Error((j && j.error) || 'Could not load the changelog.');
      CL = { version: j.version, time: j.time, mapRows: [] };
      var r = clParse(j.md); CL.entries = r.entries; CL.notes = r.notes;
      return CL;
    });
  }
  // (1.76.0) tags for a version, from its ### headings: New, Fixes, or the heading itself (Settings, Files, Security…)
  var CLTAGS = ['New', 'Fixes', 'Settings', 'Files', 'Security'];
  function clTags(e) {
    var seen = [], out = [];
    String(e.body).split('\n').forEach(function (ln) {
      var m = /^### (.+)$/.exec(ln); if (!m) return;
      var t = m[1].trim(); if (/^(added|new)\b/i.test(t)) t = 'New'; else if (/^fix/i.test(t)) t = 'Fixes';
      if (seen.indexOf(t) < 0) { seen.push(t); out.push(t); }
    });
    return out;
  }
  function clDay(iso, year) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ''); if (!m) return ''; if (K.loc) return new Intl.DateTimeFormat(K.loc, { day: 'numeric', month: 'short', year: year ? 'numeric' : undefined, timeZone: 'UTC' }).format(new Date(iso + 'T00:00:00Z')); return +m[3] + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+m[2] - 1] + (year ? ' ' + m[1] : ''); }
  function clDate(iso) { return clDay(iso, true); }
  /* which of two versions is newer: above 0 when a is */
  function clCmp(a, b) { var x = String(a).split('.'), y = String(b).split('.'); for (var i = 0; i < 3; i++) { var d = (+x[i] || 0) - (+y[i] || 0); if (d) return d; } return 0; }
  function clSeries(v) { return String(v).split('.').slice(0, 2).join('.'); }
  /* one version: its number, day, one line and tags; its notes open under it */
  function clRow(e, i) {
    return '<details class="ix-cl" data-i="' + i + '"><summary><span class="ix-cl-l"><span class="ix-cl-v">' + esc(e.ver) + '</span>' + (e.date ? '<span class="ix-cl-date">' + esc(clDay(e.date)) + '</span>' : '') + '</span>' +
      '<span class="ix-cl-m"><span class="ix-cl-d">' + mdInline(e.summary || e.label || '') + '</span><span class="ix-cl-tags">' + clTags(e).slice(0, 3).map(function (t) { return '<span class="ix-cl-tag">' + esc(tr(t)) + '</span>'; }).join('') + '</span></span></summary><div class="ix-cl-b ix-md"></div></details>';
  }
  /* (1.88.0) the older versions of the timeline: the newest few of your own series one by one, then one card for each series. skip: versions that have their own place */
  var CLONE = 4, CLSHOWN = 4;
  function clOlder(E, cur, skip) {
    var out = [], groups = [], gi = {}, mine = clSeries(cur);
    E.forEach(function (e, i) {
      if (skip.indexOf(e.ver) >= 0) return;
      if (clSeries(e.ver) === mine && out.length < CLONE) { out.push({ v: e.ver, html: '<div class="ix-tln">' + clRow(e, i) + '</div>' }); return; }
      var k = clSeries(e.ver); if (!(k in gi)) { gi[k] = groups.length; groups.push({ k: k, rows: [] }); }
      groups[gi[k]].rows.push(i);
    });
    var html = groups.map(function (g, n) {
      var first = E[g.rows[0]], c = g.rows.length;
      return '<div class="ix-tln"><details class="ix-cg" data-k="' + esc(g.k) + '"' + (n >= CLSHOWN ? ' data-old hidden' : '') + '><summary><span class="ix-cg-v">' + esc(g.k) + '</span><span class="ix-cg-n">' + (g.k === mine ? tr('{n} earlier version|{n} earlier versions', { n: c }) : tr('{n} version|{n} versions', { n: c })) +
        (first.date ? ' · ' + esc(clDate(first.date)) : '') + '</span><span class="ix-cg-s">' + mdInline(first.summary || first.label || '') + '</span></summary><div class="ix-cg-b">' + g.rows.map(function (i) { return clRow(E[i], i); }).join('') + '</div></details></div>';
    }).join('');
    var older = Math.max(0, groups.length - CLSHOWN);
    return { one: out, groups: html + (older ? '<div class="ix-tln ix-clmore"><button type="button" class="ix-btn" id="ix-clold">' + tr('Show {n} Older Series|Show {n} Older Series', { n: older }) + '</button></div>' : '') };
  }
  function clBar() {
    return '<div class="ix-cl-bar"><div class="ix-cl-search">' + svg(ICON.search) + '<input type="search" id="ix-clq" placeholder="' + tr('Search Every Version') + '" aria-label="' + tr('Search Every Version') + '" autocomplete="off" spellcheck="false"></div>' +
      '<div class="ix-clchips" role="group" aria-label="' + tr('Filter by kind') + '"><button type="button" class="ix-fchip on" data-t="" aria-pressed="true">' + tr('All') + '</button>' +
      CLTAGS.map(function (t) { return '<button type="button" class="ix-fchip" data-t="' + t + '" aria-pressed="false">' + tr(t) + '</button>'; }).join('') + '</div></div>' +
      '<div class="ix-pcount" id="ix-clcount" aria-live="polite"></div><p class="ix-note ix-pnone" id="ix-clnone2" hidden>' + tr('No version matches that. Try a shorter word.') + '</p>';
  }
  /* search, kinds, notes that are drawn when they open, and an address with a version in it */
  function clWire(p, E) {
    var q = p.querySelector('#ix-clq'); if (!q) return;
    var rows = [].slice.call(p.querySelectorAll('details.ix-cl')), grps = [].slice.call(p.querySelectorAll('details.ix-cg')), me = p.querySelector('.ix-tln.me'), old = p.querySelector('#ix-clold'), chips = [].slice.call(p.querySelectorAll('.ix-fchip')), kind = '', showOld = false;
    var fill = function (d) { var b = d.querySelector('.ix-cl-b'); if (!b.dataset.done) { b.innerHTML = mdBlocks(E[+d.dataset.i].body); b.dataset.done = '1'; } };
    rows.forEach(function (d) { d.addEventListener('toggle', function () { if (d.open) fill(d); }); });
    var filter = function () {
      var t = q.value.trim().toLowerCase(), n = 0, narrowed = !!(t || kind);
      var hits = function (e) { return (!t || (e.title + ' ' + e.summary + ' ' + e.body).toLowerCase().indexOf(t) >= 0) && (!kind || clTags(e).indexOf(kind) >= 0); };
      if (me && me.dataset.i) { me.hidden = narrowed && !hits(E[+me.dataset.i]); if (!me.hidden) n++; }
      rows.forEach(function (d) { var hit = hits(E[+d.dataset.i]); d.hidden = !hit; if (hit) { n++; if (t && n <= 6) { d.open = true; fill(d); } } });
      grps.forEach(function (g) { var any = [].some.call(g.querySelectorAll('details.ix-cl'), function (d) { return !d.hidden; }); g.hidden = !any || (!narrowed && !showOld && g.hasAttribute('data-old')); if (narrowed && any) g.open = true; });
      if (old) old.parentNode.hidden = narrowed || showOld;
      p.querySelector('#ix-clcount').textContent = narrowed ? tr('{a} of {b} versions match', { a: n, b: E.length }) : '';
      p.querySelector('#ix-clnone2').hidden = n > 0;
    };
    q.oninput = filter;
    chips.forEach(function (c) { c.onclick = function () { kind = c.dataset.t; chips.forEach(function (x) { x.classList.toggle('on', x === c); x.setAttribute('aria-pressed', String(x === c)); }); filter(); }; });
    if (old) old.onclick = function () { showOld = true; filter(); };
    var want = TABSEL.updates; delete TABSEL.updates;   // (1.86.2) #changelog/1.80.2 opens that version (older series included)
    if (!/^\d+\.\d+/.test(want || '')) return;
    var is = function (f) { return rows.filter(function (d) { return f(E[+d.dataset.i].ver); })[0]; };
    var hit = is(function (v) { return v === want; }) || is(function (v) { return v.indexOf(want) === 0; }); if (!hit) return;
    showOld = true; filter(); var g = hit.closest('details.ix-cg'); if (g) g.open = true; hit.open = true; fill(hit);
    setTimeout(function () { hit.scrollIntoView({ block: 'start', behavior: 'smooth' }); }, 60);
  }

