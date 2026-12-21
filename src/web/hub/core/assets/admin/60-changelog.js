  /* ---------- Changelog: web/hub/docs/CHANGELOG.md, read through the API (the docs folder is closed to browsers) ---------- */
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
  function clFail(p) { return function (e) { p.innerHTML = '<div class="ix-empty"><span class="ix-empty-i">' + svg(ICON.warn) + '</span><b>Could Not Load the Changelog</b><p>' + esc(e && e.message || 'Can\'t reach the server.') + '</p></div>'; }; }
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
  function clDay(iso) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ''); if (!m) return ''; return +m[3] + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+m[2] - 1]; }
  function pChangelog(p) {
    p.innerHTML = spinRow('Reading the changelog…');
    clLoad().then(function (cl) {
      var cur = cl.version, shown = cl.entries, now = shown.filter(function (x) { return x.ver === cur; })[0] || shown[0];
      var groups = [], gi = {};
      shown.forEach(function (e, i) {
        var k = e.ver.split('.').slice(0, 2).join('.'); if (!(k in gi)) { gi[k] = groups.length; groups.push({ k: k, rows: [] }); }
        groups[gi[k]].rows.push(i);
      });
            var row = function (e, i) {
        return '<details class="ix-cl' + (e.ver === cur ? ' cur' : '') + '" data-i="' + i + '"><summary><span class="ix-cl-l"><span class="ix-cl-v">' + esc(e.ver) + '</span>' +
          (e.date ? '<span class="ix-cl-date">' + esc(clDay(e.date)) + '</span>' : '') + '</span><span class="ix-cl-m"><span class="ix-cl-d">' + mdInline(e.summary || e.label || '') + '</span><span class="ix-cl-tags">' +
          (e.ver === cur ? '<span class="ix-sd ix-sd-live">Installed</span>' : '') +
          clTags(e).slice(0, 3).map(function (t) { return '<span class="ix-cl-tag">' + esc(t) + '</span>'; }).join('') + '</span></span></summary><div class="ix-cl-b ix-md"></div></details>';
      };
      /* (1.86.2) two parts, like Security: This Version (its notes open, no button to press) and All Versions (search, kinds, then one box of
         series; the newest 8 series show, the rest wait behind Show Older Versions until you search) */
      var SHOWN = 8, older = Math.max(0, groups.length - SHOWN);
      p.innerHTML = (now ? '<div class="ix-sect" id="ix-cl-now">This Version<span class="ix-secp ix-pill good">Installed</span></div>' +
          '<div class="ix-autob ix-secb ix-clnow">' + rowCard({ cls: 'ix-clcur', ic: ICON.sparkle, title: 'Version ' + esc(now.ver) + (now.date ? ' <span class="ix-cl-date">' + esc(clDay(now.date)) + ' ' + now.date.slice(0, 4) + '</span>' : ''),
            desc: mdInline(now.summary || now.label || ''), body: '<div class="ix-md ix-clnb">' + mdBlocks(now.body) + '</div>' }) + '</div>' : '') +
        '<div class="ix-sect" id="ix-cl-all">All Versions<span class="ix-secp ix-pill">' + shown.length + ' Versions</span></div>' +
        '<div class="ix-cl-bar"><div class="ix-cl-search">' + svg(ICON.search) + '<input type="search" id="ix-clq" placeholder="Search the Changelog" aria-label="Search the Changelog" autocomplete="off" spellcheck="false"></div>' +
          '<button type="button" class="ix-btn" id="ix-clnone">Collapse All</button></div>' +
        '<div class="ix-clchips" role="group" aria-label="Filter by kind"><button type="button" class="ix-fchip on" data-t="">All</button>' +
          CLTAGS.map(function (t) { return '<button type="button" class="ix-fchip" data-t="' + t + '">' + t + '</button>'; }).join('') + '</div>' +
        '<div class="ix-pcount" id="ix-clcount" aria-live="polite"></div>' +
        '<div id="ix-cll" class="ix-autob ix-cllb">' + groups.map(function (g, gn) {
          var first = shown[g.rows[0]];
          return '<details class="ix-cg" data-k="' + g.k + '"' + (gn >= SHOWN ? ' data-old hidden' : '') + '><summary><span class="ix-cg-v">' + esc(g.k) + '</span><span class="ix-cg-n">' + g.rows.length + (g.rows.length === 1 ? ' version' : ' versions') +
            (first.date ? ' · ' + esc(clDay(first.date)) + ' ' + first.date.slice(0, 4) : '') + '</span><span class="ix-cg-s">' + mdInline(first.summary || first.label || '') + '</span></summary><div class="ix-cg-b">' + g.rows.map(function (i) { return row(shown[i], i); }).join('') + '</div></details>';
        }).join('') + '</div>' +
        (older ? '<div class="ix-row ix-clmore"><button type="button" class="ix-btn" id="ix-clold">Show ' + older + ' Older Series</button></div>' : '') +
        '<p class="ix-note ix-pnone" id="ix-clnone2" hidden>Nothing in the changelog matches that. Try a shorter word.</p>';
      var rows = [].slice.call(p.querySelectorAll('details.ix-cl')), grps = [].slice.call(p.querySelectorAll('details.ix-cg')), kind = '', showOld = false;
      var fill = function (d) { var b = d.querySelector('.ix-cl-b'); if (!b.dataset.done) { b.innerHTML = mdBlocks(shown[+d.dataset.i].body); b.dataset.done = '1'; } };
      rows.forEach(function (d) { d.addEventListener('toggle', function () { if (d.open) fill(d); }); });
      var q = p.querySelector('#ix-clq');
      var filter = function () {
        var t = q.value.trim().toLowerCase(), n = 0, narrowed = !!(t || kind);
        rows.forEach(function (d) {
          var e = shown[+d.dataset.i], tags = clTags(e), hit = (!t || (e.title + ' ' + e.summary + ' ' + e.body).toLowerCase().indexOf(t) >= 0) && (!kind || tags.indexOf(kind) >= 0);
          d.hidden = !hit; if (hit) n++;
          if (t && hit && n <= 6) { d.open = true; fill(d); }
        });
        grps.forEach(function (g) { var any = [].some.call(g.querySelectorAll('details.ix-cl'), function (d) { return !d.hidden; }); g.hidden = !any || (!narrowed && !showOld && g.hasAttribute('data-old')); if (narrowed && any) g.open = true; });
        var mb = p.querySelector('#ix-clold'); if (mb) mb.parentNode.hidden = narrowed || showOld;
        p.querySelector('#ix-clcount').textContent = narrowed ? n + ' of ' + rows.length + ' versions match' : '';
        p.querySelector('#ix-clnone2').hidden = n > 0;
      };
      q.oninput = filter;
      [].forEach.call(p.querySelectorAll('.ix-fchip'), function (c) { c.onclick = function () { kind = c.dataset.t; [].forEach.call(p.querySelectorAll('.ix-fchip'), function (x) { x.classList.toggle('on', x === c); }); filter(); }; });
      var ob = p.querySelector('#ix-clold'); if (ob) ob.onclick = function () { showOld = true; filter(); };
      p.querySelector('#ix-clnone').onclick = function () { rows.forEach(function (d) { d.open = false; }); grps.forEach(function (g) { g.open = false; }); };
      var reveal = function (want) {
        var hit = rows.filter(function (d) { return shown[+d.dataset.i].ver === want; })[0] || rows.filter(function (d) { return shown[+d.dataset.i].ver.indexOf(want) === 0; })[0];
        if (!hit) return; showOld = true; filter(); hit.closest('details.ix-cg').open = true; hit.open = true; fill(hit);
        setTimeout(function () { hit.scrollIntoView({ block: 'start', behavior: 'smooth' }); }, 60);
      };
      var want = TABSEL.changelog; delete TABSEL.changelog;   // (1.86.2) #changelog/1.80.2 opens that version (older series included)
      if (/^\d+\.\d+/.test(want || '') && (!now || want !== now.ver)) reveal(want);
    }).catch(clFail(p));
  }

