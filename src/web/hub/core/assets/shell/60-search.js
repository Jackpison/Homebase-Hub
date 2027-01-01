  /* ---------- 7. one search for the whole site (Links, Info, Tools; Cards keeps its own) ----------
     Filters (scope, one tab, which fields, whole words) are remembered in this browser.
     Typing "links: text", "info: text" or "tools: text" is a shortcut for the scope. */
  var SX = { at: 0, p: null, links: [], info: [], linkTabs: [], infoTabs: [] };
  var SF = { scope: 'all', tab: '' };   // where to look; names, web addresses and note text are always searched
  try { var sf0 = JSON.parse(ls.get('hub-sfilter') || '{}') || {}; ['scope', 'tab'].forEach(function (k) { if (k in sf0) SF[k] = sf0[k]; }); } catch (e) {}
  var saveSF = function () { ls.set('hub-sfilter', JSON.stringify(SF)); };
  if (SF.tab && SF.tab.split(':')[0] !== SF.scope) SF.tab = '';   // (1.89.4) one tab goes with Links or Info, not with Everything

  function plainNote(t) {
    return String(t || '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[#*_`>~|]+/g, ' ').replace(/\s+/g, ' ').trim();
  }
  function loadSearchData(asked) {
    // whether you are logged in may not be known yet, right after the page opens: without waiting, the search went without your tasks, cards and settings for a minute
    if (S.admin === undefined && !asked) return new Promise(whenKnown).then(function () { return loadSearchData(true); });
    if (SX.p && Date.now() - SX.at < 60000) return SX.p;
    SX.at = Date.now();
    var get = function (url) { return hubFetch(url, { credentials: 'same-origin', cache: 'no-store' }, { timeout: 20000 }).then(function (r) { return r.json(); }).catch(function () { return null; }); };
    // (1.72.0) also Cards (not locked), Home's Scratch Pad and every Settings item, while you are logged in
    var adm = S.admin;
    SX.p = Promise.all([get(ROOT + 'web/links/api.php?action=get'), get(ROOT + 'web/info/api.php'), adm ? get(ROOT + 'web/tasks/api.php') : null,
      adm ? get(ROOT + 'web/cards/api.php') : null, adm ? hubFetch(ROOT + 'web/home/api.php?action=pad', { credentials: 'same-origin', cache: 'no-store', headers: { 'X-Hub-CSRF': S.csrf || '' } }, { timeout: 20000 }).then(function (r) { return r.json(); }).catch(function () { return null; }) : null,
      adm ? adminJs().then(function (m) { return m.searchIndex ? m.searchIndex() : []; }, function () { return []; }) : null]).then(function (r) {
      var L = r[0], I = r[1], K = r[2], C = r[3], PD = r[4];
      SX.links = []; SX.linkTabs = []; SX.info = []; SX.infoTabs = []; SX.tasks = []; SX.cards = []; SX.pad = ''; SX.files = []; SX.settings = r[5] || [];
      var kept = function (k) { try { var v = JSON.parse(sessionStorage.getItem(k) || 'null'); return Array.isArray(v) ? v : []; } catch (e) { return []; } };
      if (C && C.auth !== false && Array.isArray(C.cards)) C.cards.forEach(function (c) { SX.cards.push({ bank: String(c.bank || ''), name: String(c.name || ''), owner: String(c.owner || ''), net: String(c.network || '') }); });
      else kept('hub-find-cards').forEach(function (c) { SX.cards.push(c); });   // locked Cards: only the names, once opened in this tab
      if (PD && typeof PD.text === 'string') SX.pad = PD.text;
      SX.files = kept('hub-find-files');   // Files' names are locked: they are searchable once Files has opened them in this tab
      if (K && K.auth) (K.tasks || []).forEach(function (t) {   // Tasks are private: only searched while you are logged in
        SX.tasks.push({ id: t.id, name: String(t.name || ''), cat: String(t.cat || ''), pay: String(t.pay || ''), notes: plainNote(t.notes), due: t.due, status: t.status,
          price: t.price, cur: t.cur || (K.settings && K.settings.currency) || '' });
      });
      ((L && L.data && L.data.tabs) || []).forEach(function (t) {
        SX.linkTabs.push({ id: t.id, name: t.title || 'Tab' });
        (t.categories || []).forEach(function (c) {
          (c.links || []).forEach(function (l) {
            if (!l || l.divider || !l.url) return;
            SX.links.push({ title: String(l.title || l.url), url: String(l.url), icon: String(l.icon || ''), where: (t.title || '') + (c.title ? ' › ' + c.title : ''), tab: t.id });
          });
        });
      });
      if (I && !I.closed) (I.tabs || []).forEach(function (t) {
        SX.infoTabs.push({ id: t.id, name: t.name || 'Tab' });
        SX.info.push({ title: String(t.name || 'Tab'), text: '', body: '', tab: t.id, color: t.color || '' });
        (t.boxes || []).forEach(function (b) {
          if (/^enc1:/.test(b.title || '') || /^enc1:/.test(b.notes || '')) return;   // encrypted: only the tab name is searchable
          SX.info.push({ title: String(t.name || 'Tab'), text: String(b.title || ''), body: plainNote(b.notes), tab: t.id, color: t.color || '' });
        });
      });
    });
    return SX.p;
  }
  function snip(text, q) {
    var i = text.toLowerCase().indexOf(q); if (i < 0) return esc(text.slice(0, 90));
    var a = Math.max(0, i - 30), z = Math.min(text.length, i + q.length + 60);
    return (a ? '…' : '') + esc(text.slice(a, i)) + '<mark>' + esc(text.slice(i, i + q.length)) + '</mark>' + esc(text.slice(i + q.length, z)) + (z < text.length ? '…' : '');
  }
  function parseQuery(raw) {
    var scope = SF.scope, m = /^(links|info|tasks|tools)\s*:\s*/i.exec(raw);
    if (m) { scope = m[1].toLowerCase(); raw = raw.slice(m[0].length); }
    return { q: raw.trim(), scope: scope };
  }
  /* (1.72.0) a small typo still finds it: one letter wrong, missing, extra or two swapped, in words of 4 letters or more */
  function near(a, b) {
    if (Math.abs(a.length - b.length) > 1) return false;
    var i = 0; while (i < a.length && a.charAt(i) === b.charAt(i)) i++;
    if (i === a.length && i === b.length) return true;
    var x = a.slice(i + 1), y = b.slice(i + 1);
    return x === y || a.slice(i + 1) === b.slice(i) || a.slice(i) === b.slice(i + 1) || (a.charAt(i) === b.charAt(i + 1) && a.charAt(i + 1) === b.charAt(i) && a.slice(i + 2) === b.slice(i + 2));
  }
  function searchResults(p) {
    var q = p.q.toLowerCase(), scope = p.scope;
    var rank = function (s) {
      s = String(s || '').toLowerCase();
      var i = s.indexOf(q); if (i >= 0) return i === 0 ? 0 : /[\s./:-]/.test(s.charAt(i - 1)) ? 1 : 2;
      if (q.length < 4 || q.indexOf(' ') >= 0) return 9;
      var w = s.split(/[^a-z0-9\u00c0-\uffff]+/);
      for (var k = 0; k < w.length; k++) if (w[k].length >= 3 && (near(w[k], q) || (w[k].length > q.length && near(w[k].slice(0, q.length), q)))) return 4;
      return 9;
    };
    var links = [], info = [], seen = {}, tabFilter = SF.tab && SF.tab.split(':')[0] === scope ? SF.tab.split(':') : null;
    if (scope === 'all' || scope === 'links') SX.links.forEach(function (l, i) {
      if (tabFilter && !(tabFilter[0] === 'links' && tabFilter[1] === l.tab)) return;
      var r = Math.min(rank(l.title), rank(l.url) + 1, rank(l.where) + 2);
      if (r < 9) links.push({ r: r, i: i, v: l });
    });
    if (scope === 'all' || scope === 'info') SX.info.forEach(function (x, i) {
      if (tabFilter && !(tabFilter[0] === 'info' && tabFilter[1] === x.tab)) return;
      var r = Math.min(rank(x.title), x.text ? rank(x.text) + 1 : 9, x.body ? rank(x.body) + 2 : 9);
      if (r >= 9) return;
      var key = x.tab + '|' + x.text; if (seen[key]) return; seen[key] = 1;
      info.push({ r: r, i: i, v: x });
    });
    var tasks = [];
    if ((scope === 'all' || scope === 'tasks') && !tabFilter) (SX.tasks || []).forEach(function (t, i) {
      var r = Math.min(rank(t.name), rank(t.cat) + 1, rank(t.pay) + 2, t.notes ? rank(t.notes) + 2 : 9);
      if (r < 9) tasks.push({ r: r + (t.status === 'done' ? 3 : 0), i: i, v: t });
    });
    var cards = [], files = [], pad = [], sets = [], here = [];
    var all = (scope === 'all') && !tabFilter;
    if (all) {
      (SX.cards || []).forEach(function (c, i) { var r = Math.min(rank(c.name), rank(c.bank), rank(c.owner) + 1, rank(c.net) + 2); if (r < 9) cards.push({ r: r, i: i, v: c }); });
      (SX.files || []).forEach(function (f, i) { var r = rank(f.n); if (r < 9) files.push({ r: r, i: i, v: f }); });
      if (SX.pad) SX.pad.split(/\n+/).forEach(function (line, i) { var r = rank(line); if (r < 9 && line.trim()) pad.push({ r: r, i: i, v: line.trim() }); });
      (SX.settings || []).forEach(function (x, i) { var r = Math.min(rank(x[0]), rank(x[2]) + 2); if (r < 9) sets.push({ r: r, i: i, v: x }); });
    }
    // the page you are on may add what only it can read: tabs and cards it has unlocked (kept in its memory, never stored)
    if (typeof FIND_HOOK === 'function' && (scope === 'all' || scope === APP)) {
      try { (FIND_HOOK() || []).forEach(function (x, i) { var r = Math.min(rank(x.title), rank(x.text) + 1); if (r < 9) here.push({ r: r, i: i, v: x }); }); } catch (e) {}
    }
    var cmp = function (a, b) { return a.r - b.r || a.i - b.i; };
    var cut = function (a) { a.sort(cmp); return a.slice(0, 8).map(function (x) { return x.v; }); };
    return { links: cut(links), info: cut(info), tasks: cut(tasks), cards: cut(cards), files: cut(files), pad: cut(pad), settings: cut(sets), here: cut(here),
      count: { links: links.length, info: info.length, tasks: tasks.length, cards: cards.length, files: files.length, pad: pad.length, settings: sets.length, here: here.length } };
  }
  var FIND_HOOK = null;
  /* (1.72.0) recent searches, on this device only (shown when the box is empty; a click searches again) */
  var RECENT_KEY = 'hub-srecent';
  function recentList() { try { var v = JSON.parse(ls.get(RECENT_KEY) || '[]'); return Array.isArray(v) ? v.filter(function (x) { return typeof x === 'string'; }).slice(0, 6) : []; } catch (e) { return []; } }
  function recentAdd(q) { q = String(q || '').trim(); if (q.length < 2) return; ls.set(RECENT_KEY, JSON.stringify([q].concat(recentList().filter(function (x) { return x.toLowerCase() !== q.toLowerCase(); })).slice(0, 6))); }
  function host(u) { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return u; } }
  var infoHref = function (x, q) { return ROOT + 'web/info/#hub-info=' + encodeURIComponent(x.tab) + '&q=' + encodeURIComponent(q); };

  /* (1.89.4) a colour tile in front of every row: the page it comes from, or what the action does. It is the site's own .ix-rt tile, so Settings > Appearance > Icons changes it too. */
  function resTile(color, paths) { return '<span class="ix-rt" style="--c:' + color + '" aria-hidden="true"><svg viewBox="0 0 24 24">' + paths + '</svg></span>'; }
  function pageRes(id, color) { return resTile(/^#[0-9a-f]{3,8}$/i.test(color || '') ? color : pageColor(id), PAGE_TILE[id][1]); }
  var one = function (d) { return '<path d="' + d + '"/>'; };
  var ACT_TILE = { cal: ['#ff375f', 'M4 6h16v15H4zM4 10h16M8 3v4M16 3v4M12 13v5M9.5 15.500h5'], theme: ['#f5a524', ICON.moon], edit: ['#3b82f6', ICON.edit], settings: ['#71717a', ICON.gear], backup: ['#22c55e', ICON.box], keys: ['#6366f1', ICON.keyboard],
    hints: ['#ec4899', 'M9 18h6M10 21h4M12 3a6 6 0 0 0-3.8 10.6c.6.5.8 1.1.8 1.9h6c0-.8.2-1.4.8-1.9A6 6 0 0 0 12 3z'], tour: ['#14b8a6', ICON.bookmark],
    tips: ['#0ea5e9', 'M4 12a8 8 0 1 0 2.6-5.9M4 4.5v4h4'], logout: ['#ef4444', ICON.out] };
  function actTile(a) {
    if (a.page) return PAGE_TILE[a.page[0]] ? pageRes(a.page[0]) : resTile('#71717a', one(a.page[3]));
    var t = ACT_TILE[a.k]; return resTile(t[0], one(a.k === 'theme' && themeNow() !== 'light' ? ICON.sun : t[1]));
  }
  /* where to look (one press), and for Links and Info one tab only; names, web addresses and note text are always searched */
  function filtersHtml(scope) {
    var btn = function (f, v, l, on) { return '<button type="button" data-sf="' + f + '" data-v="' + esc(v) + '" aria-pressed="' + on + '">' + esc(l) + '</button>'; };
    var names = [['all', 'Everything'], ['links', 'Links'], ['info', 'Info'], S.admin ? ['tasks', 'Tasks'] : null, ['tools', 'Tools']].filter(Boolean).map(function (n) { return [n[0], tr(n[1])]; });
    var tabs = scope === 'links' ? SX.linkTabs : scope === 'info' ? SX.infoTabs : [], cur = SF.tab.split(':')[0] === scope ? SF.tab : '';
    return '<div class="ix-fs" role="group" aria-label="' + tr('Search in') + '">' + names.map(function (n) { return btn('scope', n[0], n[1], scope === n[0]); }).join('') + '</div>' +
      (tabs.length > 1 ? '<div class="ix-ftabs" role="group" aria-label="' + tr('Only in Tab') + '">' + btn('tab', '', tr('All Tabs'), !cur) + tabs.map(function (t) { return btn('tab', scope + ':' + t.id, t.name, cur === scope + ':' + t.id); }).join('') + '</div>' : '');
  }
  /* (1.82.10) Quick Actions: Ctrl+K (and the search box) also finds what you can DO, not only what you saved: go to a page, switch Light and Dark, open Edit,
     Settings or Backup, the keyboard shortcuts, turn hints and tips on or off, log out. Each is a row; a row with an address just goes there. */
  function actionList() {
    var out = [], adm = S.admin, dark = themeNow() === 'light';
    out.push({ k: 'theme', t: tr(dark ? 'Switch to Dark Mode' : 'Switch to Light Mode'), s: tr('Look'), w: 'theme dark light mode night day appearance colors' });
    if (adm && HAS_EDIT) out.push({ k: 'edit', t: tr('Edit This Page'), s: tr('Action'), w: 'edit change pencil arrange' });
    if (adm) out.push({ k: 'settings', t: tr('Open Settings'), s: tr('Action'), w: 'settings preferences options gear', href: ROOT + 'web/settings/' });
    if (adm && (S.off || []).indexOf('tasks') < 0) out.push({ k: 'cal', t: tr('Connect a Calendar'), s: tr('Tasks'), w: 'google calendar apple icloud outlook ical ics webcal sync holidays events subscribe follow feed link', href: ROOT + 'web/tasks/#calendars' });
    if (adm) out.push({ k: 'backup', t: tr('Backup and Import'), s: tr('Action'), w: 'backup import export restore download save copy' });
    out.push({ k: 'keys', t: tr('Keyboard Shortcuts'), s: tr('Help'), w: 'keys keyboard shortcuts hotkeys help', href: '#ix-keys' });
    if (adm) out.push({ k: 'hints', t: tr(hintsApi.isOn() ? 'Turn Hover Hints Off' : 'Turn Hover Hints On'), s: tr('Help'), w: 'hints hover help tooltips explain' });
    if (adm && PAGE_TOURS[APP]) out.push({ k: 'tour', t: tr('Take the {page} Tour', { page: tr(PAGE_TOURS[APP].name) }), s: tr('Help'), w: 'tour help guide welcome learn how' });
    if (adm) out.push({ k: 'tips', t: tr('Show All Tips Again'), s: tr('Help'), w: 'tips first use tour help welcome' });
    pages().forEach(function (p) { if (p[0] !== APP) out.push({ k: 'go', t: tr('Go to {page}', { page: p[1] }), s: tr('Page'), w: p[0] + ' ' + p[1].toLowerCase() + ' go to open page', href: p[2], page: p }); });
    if (adm) out.push({ k: 'logout', t: tr('Log Out'), s: tr('Account'), w: 'logout log out sign out leave' });
    return out;
  }
  function actionsHtml(q, first, max) {   // nothing typed: two columns of buttons; typed: rows like the other results
    var ql = String(q || '').trim().toLowerCase(), words = ql ? ql.split(/\s+/) : [], list = actionList().filter(function (a) {
      var hay = a.t.toLowerCase() + ' ' + a.w; return words.every(function (w) { return hay.indexOf(w) >= 0; });
    });
    if (ql) list.sort(function (a, b) { return (a.t.toLowerCase().indexOf(ql) === 0 ? 0 : 1) - (b.t.toLowerCase().indexOf(ql) === 0 ? 0 : 1); });
    list = list.slice(0, max || 5); if (!list.length) return { html: '', n: 0 };
    return { n: list.length, html: '<div class="ix-rh">' + tr('Quick Actions') + '</div>' + (ql ? '' : '<div class="ix-qg">') + list.map(function (a, i) {
      return '<a class="ix-r ix-act" role="option" id="ix-r' + (first + i) + '" href="' + esc(a.href || '#') + '" data-act="' + a.k + '">' + actTile(a) + '<span class="ix-rx"><b>' + esc(a.t) + '</b>' + (ql ? '<span>' + esc(a.s) + '</span>' : '') + '</span></a>';
    }).join('') + (ql ? '' : '</div>') };
  }
  function runAction(k) {
    var click = function (sel) { var b = document.querySelector(sel); if (b) b.click(); };
    if (k === 'theme') setTheme(themeNow() === 'light' ? 'dark' : 'light');
    else if (k === 'edit') click('#ix-bar [data-ix="edit"], #editBtn');
    else if (k === 'backup') click('#ix-bar [data-ix="backup"]');
    else if (k === 'hints') hintsApi.setOn(!hintsApi.isOn());
    else if (k === 'tips') tipsApi.reset();
    else if (k === 'tour') setTimeout(pageTour, 250);
    else if (k === 'logout') logout();
  }
  function resultsHtml(p) {
    var r = searchResults(p), n = 0, h = '', q = p.q, ql = q.toLowerCase();
    var row = function (href, ext, lead, title, sub, end) {
      return '<a class="ix-r" role="option" id="ix-r' + (n++) + '" href="' + esc(href) + '"' + (ext ? ' target="_blank" rel="noopener"' : '') + '>' + lead + '<span class="ix-rx"><b>' + title + '</b><span>' + sub + '</span></span>' + (end ? '<span class="ix-rp">' + end + '</span>' : '') + '</a>';
    };
    // (1.65.1) "?", "keys", "shortcuts", "keyboard" or "hotkeys": the list of keyboard shortcuts comes first
    if (/^\s*\?\s*$|^keys?$|keyboard|shortcut|hotkey/i.test(q)) h += '<div class="ix-rh">' + tr('Help') + '</div>' + row('#ix-keys', false, actTile({ k: 'keys' }), tr('Keyboard Shortcuts'), tr('Search, go to a page, edit: press ? on any page'));
    if (p.scope === 'all') { var ac = actionsHtml(q, n, 4); h += ac.html; n += ac.n; }
    var head = function (name, k) { var c = r.count[k]; return '<div class="ix-rh">' + tr(name) + (c ? ' <span class="ix-rc">' + c + '</span>' : '') + '</div>'; };
    if (r.links.length) h += head('Links', 'links') + r.links.map(function (l) {
      var ic = /^icons\//.test(l.icon) ? ROOT + 'web/hub/media/links/' + l.icon : /^https?:/.test(l.icon) ? l.icon : '';
      return row(safeHref(l.url), true, ic ? '<img src="' + esc(ic) + '" alt="" loading="lazy">' : pageRes('links'), snip(l.title, ql), esc(host(l.url)) + ' · ' + esc(l.where));
    }).join('');
    if (r.info.length) h += head('Info', 'info') + r.info.map(function (x) {
      var sub = x.text ? esc(x.text) + (x.body && x.body.toLowerCase().indexOf(ql) >= 0 ? ' — ' + snip(x.body, ql) : '') : (x.body ? snip(x.body, ql) : tr('Tab'));
      return row(infoHref(x, q), false, pageRes('info', x.color), snip(x.title, ql), sub);
    }).join('');
    if (r.tasks.length) h += head('Tasks', 'tasks') + r.tasks.map(function (t) {
      var d = ''; try { d = new Date(t.due + 'T12:00:00').toLocaleDateString(LOC, { day: 'numeric', month: 'short', year: 'numeric' }); } catch (e) {}
      var pr = ''; if (t.price != null) { try { pr = new Intl.NumberFormat(t.cur === 'INR' ? 'en-IN' : LOC, t.cur ? { style: 'currency', currency: t.cur, maximumFractionDigits: 2, minimumFractionDigits: 0 } : {}).format(t.price); } catch (e) { pr = String(t.price); } }
      var sub = [t.status === 'done' ? tr('Done') : t.status === 'paused' ? tr('Paused') : tr('Due {date}', { date: d }), t.cat].filter(Boolean).map(esc).join(' · ');
      return row(ROOT + 'web/tasks/#task=' + encodeURIComponent(t.id), false, pageRes('tasks'), snip(t.name, ql), sub + (t.notes && t.notes.toLowerCase().indexOf(ql) >= 0 ? ' — ' + snip(t.notes, ql) : ''), esc(pr));
    }).join('');
    if (r.here.length) h += head('Unlocked on This Page', 'here') + r.here.map(function (x) {
      return row(x.href || '#', false, resTile('#22c55e', one(ICON.lock)), snip(x.title, ql), esc(x.where || '') + (x.text && x.text.toLowerCase().indexOf(ql) >= 0 ? ' — ' + snip(x.text, ql) : ''));
    }).join('');
    if (r.cards.length) h += head('Cards', 'cards') + r.cards.map(function (c) {
      return row(ROOT + 'web/cards/#q=' + encodeURIComponent(c.name || c.bank), false, pageRes('cards'), snip([c.bank, c.name].filter(Boolean).join(' '), ql), esc([c.net, c.owner].filter(Boolean).join(' · ')));
    }).join('');
    if (r.files.length) h += head('Files', 'files') + r.files.map(function (f) {
      return row(ROOT + 'web/files/#q=' + encodeURIComponent(f.n), false, pageRes('files'), snip(f.n, ql), esc(f.d ? tr('In {folder}', { folder: f.d }) : tr('Files')));
    }).join('');
    if (r.pad.length) h += head('Scratch Pad', 'pad') + r.pad.map(function (line) { return row(ROOT + 'web/home/#pad', false, resTile(pageColor('home'), one(ICON.edit)), snip(line, ql), tr('Home')); }).join('');
    if (r.settings.length) h += head('Settings', 'settings') + r.settings.map(function (x) {
      return row(ROOT + 'web/settings/#' + x[1], false, actTile({ k: 'settings' }), snip(x[0], ql), esc(tr(x[3] || 'Settings')));
    }).join('');
    // the search words are escaped (esc) before they go into the markup
    if (p.scope === 'all' || p.scope === 'tools') h += '<div class="ix-rh">' + tr('Tools') + '</div>' + row(ROOT + 'web/tools/#/search/' + encodeURIComponent(q), false, pageRes('tools'), tr('Search Tools for “{q}”', { q: esc(q) }), tr('Image, PDF and Utility Tools'));   // nosemgrep: javascript.browser.security.raw-html-concat.raw-html-concat
    var none = n ? '' : '<div class="ix-none">' + tr('No matches in {page}.', { page: tr(p.scope === 'links' ? 'Links' : p.scope === 'info' ? 'Info' : 'Tasks') }) + ' <button type="button" class="ix-rclr" data-sf="scope" data-v="all">' + tr('Search Everything') + '</button></div>';
    return h + none;
  }

  /* One results list for both the bar's box and the full-screen search. */
  function makeSearch(input, panel, onPick) {
    var idx = -1, t = 0, token = 0, forceOpen = false;
    function items() { return panel.querySelectorAll('.ix-r'); }
    function mark(i) { var it = items(); if (!it.length) { input.removeAttribute('aria-activedescendant'); return; } idx = (i + it.length) % it.length; it.forEach(function (e, k) { e.setAttribute('aria-selected', String(k === idx)); }); it[idx].scrollIntoView({ block: 'nearest' }); input.setAttribute('aria-activedescendant', it[idx].id); }
    // (1.89.4) Up and Down go to the row above or below as you see it: the Quick Actions stand two beside each other
    function step(d) {
      var it = items(), from = it[idx], best = -1, least = Infinity; if (!from) return mark(d > 0 ? 0 : -1);
      var a = from.getBoundingClientRect();
      it.forEach(function (e, k) {
        var b = e.getBoundingClientRect(), gap = d > 0 ? b.top - a.bottom : a.top - b.bottom; if (e === from || gap < -4) return;
        var far = Math.max(0, gap) * 1000 + Math.abs(b.left - a.left); if (far < least) { least = far; best = k; }
      });
      mark(best < 0 ? (d > 0 ? 0 : -1) : best);
    }
    // (1.72.0) the box says what it controls; a screen reader hears how many results there are
    input.setAttribute('role', 'combobox'); input.setAttribute('aria-autocomplete', 'list'); input.setAttribute('aria-controls', panel.id || ''); input.setAttribute('aria-expanded', 'false');
    new MutationObserver(function () { input.setAttribute('aria-expanded', String(!panel.hidden)); if (panel.hidden) input.removeAttribute('aria-activedescendant'); }).observe(panel, { attributes: true, attributeFilter: ['hidden'] });
    function show() {
      var p = parseQuery(input.value), my = ++token;
      if (!p.q && !forceOpen) { panel.hidden = true; panel.innerHTML = ''; return; }
      loadSearchData().then(function () {
        if (my !== token) return;
        var rec = p.q ? [] : recentList(), acts = p.q ? null : actionsHtml('', rec.length, 6);
        var recs = rec.length ? '<div class="ix-rh">' + tr('Recent') + ' <button type="button" class="ix-rclr" data-recent-clear>' + tr('Clear') + '</button></div><div class="ix-recs">' + rec.map(function (x, i) {
          return '<a class="ix-r ix-rec" role="option" id="ix-r' + i + '" href="#" data-recent="' + esc(x) + '">' + svg('M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7.5V12l3 2') + '<b>' + esc(x) + '</b></a>'; }).join('') + '</div>' : '';
        panel.innerHTML = filtersHtml(p.scope) + '<div class="ix-pb">' + (p.q ? resultsHtml(p) : recs + acts.html + (rec.length ? '' : '<div class="ix-none">' + tr('Type to search links, notes, tasks, cards, files, settings and tools.') + '</div>')) + '</div>' +
          '<div class="ix-pf"><span><kbd>↑</kbd><kbd>↓</kbd>' + tr('Move') + '</span><span><kbd>↵</kbd>' + tr('Open') + '</span><span><kbd>Esc</kbd>' + tr('Close') + '</span><a class="ix-khint" href="#ix-keys"><kbd>?</kbd>' + tr('Keyboard Shortcuts') + '</a></div>';   // (1.65.1) so the list can be found
        var on = panel.querySelector('.ix-ftabs [aria-pressed="true"]');
        panel.hidden = false; idx = -1; if (p.q) { mark(0); var nr = panel.querySelectorAll('a.ix-r').length; announce(nr ? tr('{n} result|{n} results', { n: nr }) : tr('No results')); }
        placePanel(input, panel); if (on) on.parentNode.scrollLeft = on.offsetLeft - 60;   // the chosen tab stays in view
      });
    }
    panel._toggle = function () {   // the options button: open the filters even before anything is typed
      if (!panel.hidden && forceOpen) { forceOpen = false; if (!input.value.trim()) panel.hidden = true; return; }
      forceOpen = true; input.focus(); show();
    };
    var quiet = false;   // (1.86.19) set while Escape hands the focus back, so the box does not open the panel again
    input.addEventListener('focus', function () { if (quiet) return; loadSearchData(); if (input.value.trim()) show(); else { forceOpen = true; show(); } });   // (1.72.0) empty: the recent searches; (1.83.0) and the Quick Actions
    var follow = function () { if (!panel.hidden) placePanel(input, panel); };   // (1.89.4) the box in the bar grows when you press it: the panel stays right under it
    if (window.ResizeObserver) new ResizeObserver(follow).observe(input);
    if (window.visualViewport) visualViewport.addEventListener('resize', follow);
    input.addEventListener('input', function () { clearTimeout(t); t = setTimeout(show, 60); });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown') { e.preventDefault(); step(1); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); step(-1); }
      else if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && !input.value && idx >= 0) { e.preventDefault(); mark(idx + (e.key === 'ArrowRight' ? 1 : -1)); }
      else if (e.key === 'Enter') { var it = items()[idx]; if (it) { e.preventDefault(); it.click(); } }
      else if (e.key === 'Escape') { if (input.value) { input.value = ''; show(); } else { forceOpen = false; panel.hidden = true; input.blur(); onPick && onPick(true); } }
    });
    panel.addEventListener('mousedown', function (e) { e.preventDefault(); });
    /* (1.86.19) Escape inside the open panel (its filters) closes it and puts you back in the search box */
    panel.addEventListener('keydown', function (e) { if (e.key !== 'Escape' || panel.hidden) return; e.preventDefault(); e.stopPropagation(); forceOpen = false; panel.hidden = true; quiet = true; input.focus(); quiet = false; });
    /* (1.86.20) Tab out of the search (to the page, the bar) closes the panel: it stayed open over the page, and its items came up again at the end of the page */
    document.addEventListener('focusin', function (e) {
      if (panel.hidden || e.target === input || panel.contains(e.target) || (e.target.closest && e.target.closest('#ix-sbox'))) return;
      forceOpen = false; panel.hidden = true;
    });
    panel.addEventListener('click', function (e) {
      var s = e.target.closest('[data-sf]');
      if (s && s.tagName === 'BUTTON') {
        var f = s.getAttribute('data-sf');
        input.value = parseQuery(input.value).q;   // a press wins over a typed "links:"
        if (f === 'scope') { SF.scope = s.getAttribute('data-v'); SF.tab = ''; }
        else { SF.tab = s.getAttribute('data-v'); SF.scope = SF.tab ? SF.tab.split(':')[0] : SF.scope; }
        saveSF(); forceOpen = true; show(); input.focus(); return;
      }
      if (e.target.closest('[data-recent-clear]')) { e.preventDefault(); ls.set(RECENT_KEY, null); forceOpen = true; show(); input.focus(); return; }
      var rc = e.target.closest('a[data-recent]');
      if (rc) { e.preventDefault(); input.value = rc.getAttribute('data-recent'); forceOpen = true; show(); input.focus(); return; }
      var a = e.target.closest('a.ix-r, a.ix-khint'); if (!a) return;
      if (a.hasAttribute('data-act')) { var ak = a.getAttribute('data-act'); if (a.getAttribute('href') === '#') e.preventDefault(); panel.hidden = true; forceOpen = false; input.value = ''; onPick && onPick(); if (a.getAttribute('href') !== '#ix-keys') { runAction(ak); return; } }
      else recentAdd(input.value);
      panel.hidden = true; forceOpen = false; onPick && onPick();
      if (a.getAttribute('href') === '#ix-keys') { e.preventDefault(); input.blur(); showKeys(); return; }
      if (a.href.indexOf('#hub-info=') >= 0 && a.href.split('#')[0] === location.href.split('#')[0]) {   // already on that page: no reload
        e.preventDefault(); location.hash = a.href.split('#')[1]; window.dispatchEvent(new HashChangeEvent('hashchange'));
      }
    });
  }
  function placePanel(input, panel) {
    var r = input.getBoundingClientRect(), w = Math.min(Math.max(r.width, 420), innerWidth - 16), vv = window.visualViewport;
    if (panel.id === 'ix-sres') {
      panel.style.top = (r.bottom + 8) + 'px';
      panel.style.left = Math.max(8, Math.min(r.left, innerWidth - 8 - w)) + 'px';
      panel.style.width = w + 'px';
    }
    // (1.89.4) never taller than what you can see: on a phone the keyboard covers the lower half, and the last rows were under it
    panel.style.maxHeight = Math.max(200, Math.min(640, (vv ? vv.height + vv.offsetTop : innerHeight) - r.bottom - 20)) + 'px';
  }
  var sres;
  function bindInlineSearch() {
    var q = document.getElementById('ix-q'); if (!q) return;
    if (!sres) { sres = document.createElement('div'); sres.id = 'ix-sres'; sres.className = 'ix-panel'; sres.setAttribute('role', 'listbox'); sres.hidden = true; document.body.appendChild(sres); }
    makeSearch(q, sres);
    document.addEventListener('mousedown', function (e) { if (sres && !sres.hidden && !sres.contains(e.target) && !e.target.closest('#ix-sbox')) sres.hidden = true; });
  }
  /* full-screen search: the dock, phones, and the "/" shortcut when the bar has no search box */
  var spot;
  function openSpot() {
    if (!spot) {
      spot = document.createElement('div'); spot.id = 'ix-spot';
      spot.innerHTML = '<div class="ix-scrim" data-ix="spotx"></div><div class="ix-spotbox"><div class="ix-search">' + svg(ICON.search) +
        '<input type="search" id="ix-sq" placeholder="' + tr('Search') + '" autocomplete="off" spellcheck="false" aria-label="' + tr('Search the Whole Site') + '"><button type="button" class="ix-fbtn" data-ix="filters" aria-label="' + tr('Search Options') + '">' + svg(ICON.filter) + '</button></div>' +
        '<div class="ix-panel inline" id="ix-spres" role="listbox" hidden></div></div>';
      document.body.appendChild(spot);
      makeSearch(spot.querySelector('#ix-sq'), spot.querySelector('#ix-spres'), function () { spot.classList.remove('open'); });
    }
    spot.classList.add('open');
    var i = spot.querySelector('#ix-sq'); i.focus(); i.select();
  }
  function toggleFilters(btn) {
    var box = btn.closest('#ix-spot') ? spot.querySelector('#ix-spres') : sres;
    if (box && box._toggle) box._toggle();
  }
  function focusSearch() {
    var q = document.getElementById('ix-q');
    barHidden(false);
    if (q && q.offsetParent !== null) { q.focus(); q.select(); } else openSpot();
  }
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && spot && spot.classList.contains('open')) { spot.classList.remove('open'); return; }
    var typing = /^(INPUT|TEXTAREA|SELECT)$/.test((document.activeElement || {}).tagName || '') || (document.activeElement && document.activeElement.isContentEditable) || document.querySelector('dialog[open]') || (dlg && dlg.classList.contains('open'));
    if (typing || APP === 'cards' && e.key === '/') return;
    if (e.key === '/' || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k')) { e.preventDefault(); e.stopPropagation(); focusSearch(); }
  }, true);

