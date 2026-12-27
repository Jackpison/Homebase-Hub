  /* ---------- 2. small helpers ---------- */
  /* fetch that does not give up on a slow host: a generous timeout, and a quiet retry after a short pause when the connection
     fails or a gateway times out (GET: also on 502/503/504/524; other methods: only when nothing reached the server). */
  var leaving = 0;   // how much is on its way that may outlive the page
  function hubFetch(url, opts, o) {
    o = o || {}; opts = opts || {};
    var tries = o.retries == null ? 2 : o.retries, timeout = o.timeout || 30000, method = (opts.method || 'GET').toUpperCase();
    /* changes on this site carry the login's security token, so the server can tell them from requests made by other websites.
       (1.89.16) A change made before the page heard from the server has no token yet and was refused: it waits for that answer. */
    if (method !== 'GET' && method !== 'HEAD' && !S.csrf && S.admin === undefined && !o.asked && sameSite(url)) return refresh().then(function () { return hubFetch(url, opts, Object.assign({}, o, { asked: true })); });
    var base = Object.assign({}, opts);
    if (method !== 'GET' && method !== 'HEAD' && S.csrf && sameSite(url)) {
      if (typeof Headers !== 'undefined' && base.headers instanceof Headers) { base.headers = new Headers(base.headers); if (!base.headers.has('X-Hub-CSRF')) base.headers.set('X-Hub-CSRF', S.csrf); }
      else { base.headers = Object.assign({}, base.headers); if (!base.headers['X-Hub-CSRF']) base.headers['X-Hub-CSRF'] = S.csrf; }
    }
    /* (1.89.19) a small change arrives even when the page is left meanwhile. Browsers allow 64 KB of these at a time and refuse the request above it, so they are counted. */
    var size = method !== 'GET' && method !== 'HEAD' && typeof base.body === 'string' && base.body.length <= 15000 && sameSite(url) ? base.body.length * 3 : 0;   // at most 3 bytes a character
    function once(n) {
      var mine = size && leaving + size < 60000 ? size : 0, ctl = window.AbortController ? new AbortController() : null, timer = ctl && setTimeout(function () { ctl.abort(); }, timeout);
      var init = Object.assign({}, base); if (ctl && !init.signal) init.signal = ctl.signal;
      if (mine) { init.keepalive = true; leaving += mine; }
      return fetch(url, init).then(function (r) {
        if (timer) clearTimeout(timer);
        leaving -= mine; mine = 0;
        var gw = r.status === 502 || r.status === 504 || r.status === 524, again = (method === 'GET' ? gw || r.status === 503 : r.status === 503);
        if (again && n < tries) return new Promise(function (go) { setTimeout(go, 500 * (n + 1)); }).then(function () { return once(n + 1); });
        return r;
      }, function (err) {
        if (timer) clearTimeout(timer);
        leaving -= mine; mine = 0;
        var timedOut = err && err.name === 'AbortError';
        if (n < tries && (method === 'GET' || !timedOut)) return new Promise(function (go) { setTimeout(go, 500 * (n + 1)); }).then(function () { return once(n + 1); });
        throw err;
      });
    }
    var track = method !== 'GET' && method !== 'HEAD' && /\/web\/(links|info|cards|tasks|home)\//.test(String(url));   // page saves only
    if (!track) return once(0);
    saveNote('saving');
    return once(0).then(function (r) { saveNote(r.ok ? 'saved' : 'failed'); return r; }, function (e) { saveNote('failed'); throw e; });
  }
  /* (1.61.5) a small "Saving... / Saved / Not saved" note at the bottom left, on every page that saves */
  var saveT = 0;
  function saveNote(state) {
    var n = document.getElementById('ix-savepill');
    if (!n) { n = document.createElement('div'); n.id = 'ix-savepill'; n.setAttribute('role', 'status'); n.setAttribute('aria-live', 'polite'); (document.body || document.documentElement).appendChild(n); }
    clearTimeout(saveT); n.className = 'on ' + state;
    n.textContent = tr(state === 'saving' ? 'Saving…' : state === 'saved' ? 'Saved' : 'Not saved. Try again.');
    if (state !== 'saving') saveT = setTimeout(function () { n.className = ''; }, state === 'saved' ? 1800 : 7000);
  }
  function sameSite(u) { try { return new URL(u, location.href).origin === location.origin; } catch (e) { return false; } }
  /* only web addresses become links; anything like javascript: turns into a harmless "#" */
  function safeHref(u) { u = String(u || '').trim(); if (/^(https?:|mailto:|\/|\.\/|#)/i.test(u)) return u; return /^[a-z][a-z0-9+.-]*:/i.test(u) ? '#' : (u ? 'https://' + u : '#'); }
  /* (1.86.20) One short reason when an upload or save fails, for every page (it began as the logo's in 1.86.19, issue #28).
     The server's own message comes first; a page that a host's firewall or limit sends back has none, so its status says why.
     A page handles its own logged-out answer (401, and 403 where it means that) before asking here. */
  function failWhy(status, error, what) {
    var st = +status || 0, tail = what ? ' ' + what : '';
    if (error) return String(error);
    return (st === 413 ? 'It is larger than this host accepts.' :
      st === 403 || st === 406 ? 'Your host blocked it (often a firewall such as ModSecurity). Ask your host to allow it.' :
      st === 429 ? 'Too many tries at once. Wait a minute, then try again.' :
      st === 503 ? 'The site could not take it just now.' :
      st >= 500 ? 'The server had an error. Settings > Health lists it.' :
      st >= 200 && st < 300 ? "The server's answer was not understood. Check that PHP is on." :
      st ? 'The server answered ' + st + '.' : "Can't reach the server.") + tail;
  }
  function api(action, body, method, wait) {   // wait: {timeout: ms} for the few jobs that take a while (hubFetch gives up after 30 s otherwise)
    var o = { method: method || (body ? 'POST' : 'GET'), headers: {}, credentials: 'same-origin', cache: 'no-store' };
    if (body) { o.headers['Content-Type'] = 'application/json'; o.body = JSON.stringify(body); }
    if (S.csrf) o.headers['X-Hub-CSRF'] = S.csrf;
    return hubFetch(CORE + 'api.php?action=' + action, o, wait).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) { j._status = r.status; return j; });
    });
  }
  /* (1.75.0) The one place every message of the site appears: cards in the bottom right corner, newest at the bottom, each with a tile, the message,
     where it came from and when. A message that goes away on its own is still kept in the list behind the bell (this tab's last 30), so
     nothing is missed when it was not looked at. Hovering a card keeps it; the cross closes it. toast() keeps its old form, so every page
     and every pane calls it the same way. bad: a problem (red, stays longer); sticky: stays until closed; act: {label, run} adds a button, such as Undo; act: {label, more}
     opens the rest of the message in the card. */
  var NOTE_MAX = 4, NOTE_KEEP = 30, noteHist = [], noteSeen = 0, noteNew = 0;   // noteNew: messages since the list was last opened (the history is capped, so its length cannot count them)
  try { noteHist = JSON.parse(sessionStorage.getItem('ix-notes') || '[]').filter(function (n) { return n && typeof n.m === 'string'; }).slice(-NOTE_KEEP); noteSeen = +sessionStorage.getItem('ix-notes-seen') || 0; noteNew = +sessionStorage.getItem('ix-notes-new') || 0; } catch (e) {}
  var NOTE_SRC = { home: 'Home', links: 'Links', info: 'Info', cards: 'Cards', tasks: 'Tasks', files: 'Files', tools: 'Tools', settings: 'Settings' };
  /* (1.77.2) each message gets the icon and color of what it did: saved, deleted, backed up, sent, copied, locked, updated, added, or a problem */
  var NOTE_ICON = { bad: 'M12 3l10 18H2zM12 10v5M12 18h.01', ok: 'M5 12l5 5 9-10', act: 'M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3',
    del: 'M3 6h18M8 6V4h8v2M6 6l1 14h10l1-14M10 11v6M14 11v6', box: 'M21 8v13H3V8M1 3h22v5H1zM10 12h4', send: 'M22 2L11 13M22 2l-7 20-4-9-9-4z',
    copy: 'M9 9h11v11H9zM5 15H4V4h11v1', lock: 'M5 11h14v10H5zM8 11V7a4 4 0 0 1 8 0v4', sync: 'M21 12a9 9 0 0 1-15.5 6.3L3 16M3 12a9 9 0 0 1 15.5-6.3L21 8M3 21v-5h5M21 3v5h-5', plus: 'M12 5v14M5 12h14' };
  var NOTE_HINT = /^Hold the button down to confirm\.?$/;
  function noteHead(msg) { return String(msg).split(': ')[0].toLowerCase(); }   // (1.89.19) what happened, without the name after it: a link called "Backup" is not a backup
  function noteKind(msg, bad, act) {
    if (bad) return 'bad'; if (act) return 'act'; var m = noteHead(msg);
    if (/^moved to (?!the trash)|^(link|category|tab|divider) moved/.test(m)) return 'ok';
    if (/trash|delet|remov|erase|cleared/.test(m)) return 'del';
    if (/telegram|test message|message sent|sent to/.test(m)) return 'send';
    if (/backup|backed up|download|export/.test(m)) return 'box';
    if (/copied|copy/.test(m)) return 'copy';
    if (/passkey|passphrase|password|encrypt|locked|unlock|log(ged)? (in|out)|two-step/.test(m)) return 'lock';
    if (/updat|version|restor|refresh|reload|synced/.test(m)) return 'sync';
    if (/added|created|uploaded|imported|new /.test(m)) return 'plus';
    return 'ok';
  }
  /* (1.79.3) a richer record: what kind of thing it was, where on the site it happened (page, tab, open window) and a detail line when the page gives one */
  var NOTE_LABEL = { ok: 'Done', bad: 'Problem', act: 'Can be undone', del: 'Deleted', box: 'Backup', send: 'Sent', copy: 'Copied', lock: 'Security', sync: 'Updated', plus: 'Added' };
  /* (1.89.19) How a message looks: the colour and label say what was done, the icon says to what (a link, a category, a tab, a task...). Read from its words,
     so older lines get it too. */
  var NOTE_DID = { move: ['Moved', 'M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3'], edit: ['Renamed', 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4'], save: ['Saved', 'M5 12l5 5 9-10'] };
  var NOTE_WHAT = [[/\bdividers?\b/, 'M3 12h18M8 6h8M8 18h8'], [/\b(categor(y|ies)|folders?)\b/, 'M3 6h6l2 3h10v10H3z'], [/\b(icons?|logo|backgrounds?|picture)\b/, 'M4 4h16v16H4zM4 16l5-5 4 4 3-3 4 4M15 8.5h.01'],
    [/\btabs?\b/, 'M3 19V6h7l2 4h9v9zM14 6h3M19 6h2'], [/\b(links?|bookmarks?)\b/, 'M10 14a4 4 0 0 0 6 .4l3-3a4 4 0 0 0-5.7-5.7l-1.3 1.3M14 10a4 4 0 0 0-6-.4l-3 3a4 4 0 0 0 5.7 5.7l1.3-1.3'],
    [/\b(settings?|theme|colors?|text sizes)\b/, 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4'], [/\b(tasks?|reminders?)\b/, 'M4 4h16v16H4zM8 12l3 3 5-6'], [/\bcards?\b/, 'M3 5h18v14H3zM3 10h18M7 15h4'],
    [/\b(box(es)?|notes?|scratch pad)\b/, 'M6 3h9l4 4v14H6zM9 12h6M9 16h6'], [/\bfiles?\b/, 'M6 3h8l5 5v13H6zM14 3v5h5'], [/\b(widgets?|layouts?|presets?)\b/, 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z']];
  function noteLook(n) {
    var k = Object.prototype.hasOwnProperty.call(NOTE_ICON, n.k || '') ? n.k : n.b ? 'bad' : 'ok', m = noteHead(n.m || ''), l = NOTE_LABEL[k], i = NOTE_ICON[k], w = null;
    if (k === 'ok') { k = /\bmoved\b/.test(m) ? 'move' : /\brenamed\b/.test(m) ? 'edit' : /\bsaved\b/.test(m) ? 'save' : 'ok'; if (NOTE_DID[k]) { l = NOTE_DID[k][0]; i = NOTE_DID[k][1]; } }
    if (/^(ok|save|plus|del|act)$/.test(k)) NOTE_WHAT.some(function (x) { return x[0].test(m) && (w = x[1]); });
    return { k: k, l: l, i: w || i };
  }
  function noteWhere() {
    var tab = document.querySelector('.tabi.on .tab, .tab.active, .tab[aria-selected="true"]'), dl = [].slice.call(document.querySelectorAll('dialog[open]')).pop(), h = dl && dl.querySelector('h3, h2');
    var t = tab && (tab.querySelector('span:not(.tslot):not(.lk)') || tab).textContent.trim().slice(0, 40), w = h && h.textContent.trim().slice(0, 40);
    return { p: (NOTE_SRC[APP] || 'Homebase Hub') + (t && t.toLowerCase() !== String(NOTE_SRC[APP] || '').toLowerCase() ? ' › ' + t : ''), w: w && w !== t ? w : '' };   // (1.84.5) not "Links › Links" when the tab has the page's name
  }
  /* (1.77.2) every message is also kept on this device (the last 30 days, in Settings > Logs), after the tab and its short list are gone */
  /* (1.79.12) The list in Settings > Logs is shared by every device: each message is kept here at once and sent to the site when this browser is logged in
     (a line that could not be sent waits and goes with the next one). Reading it brings the other devices' lines in too. */
  var noteTimer = 0, noteBusy = false, NOTE_LOCAL = ['Files', 'Cards'];
  function noteNewId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
  function noteLogGet() { try { return (JSON.parse(ls.get('hub-notelog') || '[]') || []).filter(function (n) { return n && typeof n.m === 'string'; }); } catch (e) { return []; } }
  function notePendGet() { try { return (JSON.parse(ls.get('hub-notepend') || '[]') || []).filter(function (x) { return typeof x === 'string'; }); } catch (e) { return []; } }
  function noteLogPut(a) { try { ls.set('hub-notelog', JSON.stringify(a.filter(function (n) { return !n.ts || n.ts > Date.now() - 30 * 864e5; }).slice(-3000))); } catch (x) {} }   // (1.80.6) 30 days, at most 3000
  function noteLogAdd(e) {
    try { var a = noteLogGet(); a.push(e); noteLogPut(a); var p = notePendGet(); p.push(e.id); ls.set('hub-notepend', JSON.stringify(p.slice(-300))); noteFlushSoon(2000); } catch (x) {}
  }
  function noteFlushSoon(ms) { clearTimeout(noteTimer); noteTimer = setTimeout(noteFlush, ms); }
  function noteFlush() {
    if (noteBusy || !isAdmin() || !S.csrf) return;
    var a = noteLogGet(), p = notePendGet(), fix = false;
    a.forEach(function (n) { if (!n.id) { n.id = 'l' + (+n.ts || 0).toString(36) + String(n.m).length.toString(36) + noteNewId().slice(-4); p.push(n.id); fix = true; } });   // lines from before 1.79.12 get an id once
    if (fix) { noteLogPut(a); ls.set('hub-notepend', JSON.stringify(p)); }
    var send = a.filter(function (n) { return p.indexOf(n.id) >= 0 && NOTE_LOCAL.indexOf(n.s) < 0; }).slice(0, 50);   // Files and Cards alerts can name locked things: they stay on this device
    if (!send.length) { if (p.length) ls.set('hub-notepend', '[]'); return; }   // (all that is left to send stays here)
    noteBusy = true;
    api('notelog_add', { items: send }).then(function (j) {
      noteBusy = false;
      if (!j || !j.ok) return;
      var done = send.map(function (n) { return n.id; });
      ls.set('hub-notepend', JSON.stringify(notePendGet().filter(function (x) { return done.indexOf(x) < 0; })));
      if (notePendGet().length) noteFlushSoon(500);
    }, function () { noteBusy = false; });
  }
  /** The shared list: what the site has, plus what is only here so far, oldest first. */
  function noteLogSync() {
    if (!isAdmin()) return Promise.resolve(noteLogGet());
    noteFlush();
    return api('notelog').then(function (j) {
      if (!j || !j.ok) return noteLogGet();
      var by = {}, out = [];
      (j.items || []).concat(noteLogGet()).forEach(function (n) { if (n && n.id && !by[n.id]) { by[n.id] = 1; out.push(n); } else if (n && !n.id) out.push(n); });
      out.sort(function (x, y) { return (x.ts || 0) - (y.ts || 0); }); out = out.filter(function (n) { return !n.ts || n.ts > Date.now() - 30 * 864e5; }).slice(-3000);
      noteLogPut(out); return out;
    }, function () { return noteLogGet(); });
  }
  /** Clear: the list on this device and, when logged in, on the site (so every device). */
  function noteLogClear(before) {   // (1.80.8) before: only the lines older than this time (ms) go
    try {
      if (before) { noteLogPut(noteLogGet().filter(function (n) { return (n.ts || 0) >= before; })); }
      else { ls.set('hub-notelog', '[]'); ls.set('hub-notepend', '[]'); }
    } catch (x) {}
    return isAdmin() ? api('notelog_clear', before ? { before: before } : {}).then(function () {}, function () {}) : Promise.resolve();
  }
  function noteSave() { try { sessionStorage.setItem('ix-notes', JSON.stringify(noteHist.slice(-NOTE_KEEP))); sessionStorage.setItem('ix-notes-seen', String(noteSeen)); sessionStorage.setItem('ix-notes-new', String(noteNew)); } catch (e) {} }
  function noteAgo(ts) { var s = Math.max(0, Math.round((Date.now() - ts) / 1000)); return s < 45 ? tr('now') : s < 3600 ? tr('{n}m ago', { n: Math.round(s / 60) }) : tr('{n}h ago', { n: Math.round(s / 3600) }); }
  /* (1.79.9) every message wears the colour of the page (or Settings) it came from, so the source can be guessed at a glance */
  function noteColor(n) { var a = n.a; if (!a) Object.keys(NOTE_SRC).forEach(function (k) { if (String(n.s) === NOTE_SRC[k]) a = k; }); return a === 'settings' || !PAGE_TILE[a] ? '#8b5cf6' : pageColor(a); }
  function noteP(p) { p = String(p).replace(/^(.+) › \1$/i, '$1').split(' › '); p[0] = tr(p[0]); return p.join(' › '); }   // (1.84.5) older lines said "Links › Links"
  function noteTile(n) { var o = noteLook(n); return '<span class="ix-ntl ix-ic ' + esc(o.k) + '" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="' + esc(o.i) + '"/></svg></span>'; }
  function noteBell() {
    var b = document.getElementById('ix-bell'), n = noteNew, box = document.getElementById('ix-toast'), live = box && box.querySelector('.ix-nc');
    var tools = document.querySelector('#ix-bar .ix-tools');   // (1.79.12) with the bar showing, the bell sits in it next to the theme button; without a bar it floats in the corner
    if (live && !tools) { if (b) b.hidden = true; return; }   // (1.77.2) the bell stays on every page, so the alerts can always be read again; the number shows only what was missed
    if (!b) {
      b = document.createElement('button'); b.type = 'button'; b.id = 'ix-bell'; b.setAttribute('aria-label', tr('Alerts you may have missed')); b.title = tr('Alerts');
      b.onclick = function () { noteList(); };
    }
    if (tools) { if (b.parentNode !== tools) { var th = tools.querySelector('[data-ix="theme"]'); tools.insertBefore(b, th ? th.nextSibling : tools.firstChild); } /* (1.80.6) order: theme, alerts, backup, settings */ b.classList.add('ix-bb'); }
    else if (document.querySelector('.corner')) { var cn = document.querySelector('.corner'), eb = cn.querySelector('#editBtn'); if (b.parentNode !== cn) cn.insertBefore(b, eb); b.classList.remove('ix-bb'); b.classList.add('ix-bc'); /* (1.82.1) on Home the bell sits in the top-right buttons, between Different Background and Edit; (1.82.3) there it is the same line bell as the gear and refresh */ }
    else { if (b.parentNode !== document.body) document.body.appendChild(b); b.classList.remove('ix-bb', 'ix-bc'); }
    b.innerHTML = (tools ? toolTile('bell', svg(ICON.bell)) : svg(ICON.bell)) + (n > 0 ? '<b aria-hidden="true"></b>' : ''); b.classList.toggle('ix-quiet', n <= 0); b.setAttribute('aria-label', n > 0 ? tr('Alerts: {n} new', { n: n }) : tr('Alerts you may have missed')); b.hidden = false;
  }
  /* (1.80.7) the bell rings once when a new message arrives (not when it is only redrawn) */
  function noteRing() { var b = document.getElementById('ix-bell'); if (!b) return; b.classList.remove('ix-ring'); void b.offsetWidth; b.classList.add('ix-ring'); clearTimeout(b.__r); b.__r = setTimeout(function () { b.classList.remove('ix-ring'); }, 900); }
  noteFlushSoon(4000);   // lines that were not sent yet (this browser was logged out, or offline) go once the page is up
  whenBody(noteBell);   // the bell is there from the first moment on every page
  /* (1.82.5) On Home this script runs before the corner buttons are in the page, so the bell is first made floating at the bottom right.
     It moves to its place once the page is read (and again after everything loads), without waiting for the next alert. */
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', noteBell);
  addEventListener('load', noteBell);
  /* the list behind the bell: the last messages of this tab, newest first */
  function noteList() {
    var old = document.getElementById('ix-nlist'); if (old) { old.remove(); return; }
    var fresh = Math.min(noteNew, noteHist.length);   // what came in since the list was last open shows first, under New
    noteSeen = noteHist.length; noteNew = 0; noteSave(); noteBell();
    var l = document.createElement('div'); l.id = 'ix-nlist'; l.setAttribute('role', 'dialog'); l.setAttribute('aria-label', tr('Alerts'));
    l.innerHTML = '<div class="ix-nlh"><b>' + tr('Alerts') + '</b><span>' + (noteHist.length ? (fresh ? '<em>' + tr('{n} new', { n: fresh }) + '</em>' : tr('{n} recent', { n: noteHist.length })) : '') + '</span><button type="button" class="ix-nlx" aria-label="' + tr('Close') + '">×</button>' + '<div class="ix-nla"><button type="button" class="ix-nlc" ' + (noteHist.length ? '' : 'hidden ') + 'data-clear>' + svg(NOTE_ICON.del) + tr('Clear') + '</button><button type="button" class="ix-nlc ix-nlq" data-logs>' + svg('M4 6h16M4 12h16M4 18h10') + tr('Logs') + '</button><button type="button" class="ix-nlc ix-nlq" data-keys>' + svg('M3 7h18v10H3zM7 11h.01M11 11h.01M15 11h.01M8 14h8') + tr('Shortcuts') + '</button></div></div><div class="ix-nlb">' + (noteHist.length ? '' : '<div class="ix-nle"><i>' + svg(ICON.bell) + '</i><b>' + tr('You\'re all caught up') + '</b><span>' + tr('Saves, backups and other messages show up here. Older ones stay in Logs.') + '</span></div>') +
      noteHist.slice().reverse().map(function (n, i) {
        var head = fresh && i === 0 ? '<div class="ix-nlg">' + tr('New') + '</div>' : fresh && i === fresh ? '<div class="ix-nlg">' + tr('Earlier') + '</div>' : '';
        return head + '<div class="ix-nc' + (n.b ? ' bad' : '') + (i < fresh ? ' new' : '') + '" style="--pc:' + noteColor(n) + '">' + noteTile(n) + '<div class="ix-nb"><div class="ix-nm"></div><small><i class="ix-ns" aria-hidden="true"></i>' + esc(noteP(n.p || n.s)) + ' · ' + esc(noteAgo(n.ts)) + '</small></div></div>'; }).join('') + '</div>';
    var hist = noteHist.slice().reverse(), say = function () { [].forEach.call(l.querySelectorAll('.ix-nm'), function (m, i) { m.textContent = trm(hist[i].m); }); };
    say(); langFor(hist.map(function (n) { return n.a; }), say);
    var bell = document.getElementById('ix-bell'); if (bell && bell.classList.contains('ix-bb') && NAV() === 'top') l.classList.add('ix-under');   // under the bar, at the right
    document.body.appendChild(l);
    /* (1.86.20) closed by Escape or ×, the list puts you back on the bell (the focus fell to the page before) */
    var shut = function () { var had = l.contains(document.activeElement); l.remove(); var bl = document.getElementById('ix-bell'); if (had && bl) bl.focus(); };
    l.querySelector('.ix-nlx').onclick = shut;
    l.querySelector('[data-keys]').onclick = function () { l.remove(); showKeys(); };
    l.querySelector('[data-logs]').onclick = function () { l.remove(); settings('logs'); };   // (1.79.9) the full list is in Settings > Logs
    var c = l.querySelector('[data-clear]'); if (c) c.onclick = function () { noteHist = []; noteSeen = 0; noteNew = 0; noteSave(); l.remove(); };
    l.querySelector('.ix-nlx').focus();
    l.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.stopPropagation(); shut(); } });
    /* (1.79.9) a press anywhere outside the list (the bell itself toggles it) puts it back to the bell */
    var away = function (e) {
      if (l.isConnected && (l.contains(e.target) || (e.target.closest && e.target.closest('#ix-bell')))) return;
      document.removeEventListener('pointerdown', away, true); l.remove();
    };
    setTimeout(function () { document.addEventListener('pointerdown', away, true); }, 0);
  }
  /* runs a change to a list and slides every item that stayed from where it was to where it is now (a spring-like curve) */
  function flip(box, change) {
    var before = new Map(); [].forEach.call(box.children, function (ch) { before.set(ch, ch.getBoundingClientRect().top); });
    change();
    if (reduced()) return;
    [].forEach.call(box.children, function (ch) {
      var b = before.get(ch); if (b == null || !ch.animate) return;
      var d = b - ch.getBoundingClientRect().top;
      if (d) ch.animate([{ translate: '0 ' + d + 'px' }, { translate: '0 0' }], { duration: 450, easing: 'cubic-bezier(.3,1.25,.5,1)' });
    });
  }
  function toast(msg, bad, sticky, act, detail) {
    msg = String(msg == null ? '' : msg); if (!msg) return;
    var t = document.getElementById('ix-toast');
    if (bad && t && /^The site could not take it/.test(msg) && t.querySelector('[data-msg*="blocked a save"]')) return;   // the firewall's card says it already
    if (!t) { t = document.createElement('div'); t.id = 'ix-toast'; t.setAttribute('role', 'status'); t.setAttribute('aria-live', 'polite'); }
    // a page's open modal <dialog> is drawn above everything: the messages go inside it so they can be seen
    var host = [].slice.call(document.querySelectorAll('dialog[open]')).pop() || document.body;
    if (t.parentNode !== host) host.appendChild(t);
    // (1.90.0) a window that closes right after ("Card added") hands its messages to what is behind it: inside it nobody saw them
    if (host !== document.body) host.addEventListener('close', function () { if (t.parentNode === host) ([].slice.call(document.querySelectorAll('dialog[open]')).pop() || document.body).appendChild(t); }, { once: true });
    var list = document.getElementById('ix-nlist'); if (list) list.remove();
    var same = [].filter.call(t.children, function (c) { return c.dataset.msg === msg; })[0];   // the same message again: one card, kept longer
    if (same) { clearTimeout(+same.dataset.tm); same.remove(); }
    if (!same || Date.now() - +same.dataset.at > 55000) {   // (1.89.15) a card that stays on screen does not hide that it happened again later
      var wh = noteWhere(), e = { id: noteNewId(), m: msg, b: !!bad, k: noteKind(msg, bad, act), s: NOTE_SRC[APP] || 'Homebase Hub', a: APP, ts: Date.now(), p: wh.p, w: wh.w, d: detail ? String(detail).slice(0, 200) : '' };
      noteHist.push(e); noteHist = noteHist.slice(-NOTE_KEEP); noteNew++; noteSave(); noteBell(); noteRing();   // (1.80.5) the bell shows its dot at once, even while the message is still on screen
      if (!NOTE_HINT.test(msg)) noteLogAdd(e);   // (1.78.0) a hint ("Hold the button down to confirm.") is shown, but it is not something that got done: it stays out of Settings > Logs
    }
    var c = document.createElement('div'), kind = noteKind(msg, bad, act);
    c.className = 'ix-nc' + (bad ? ' bad' : ''); c.dataset.msg = msg; c.dataset.at = String(Date.now()); c.style.setProperty('--pc', noteColor({ a: APP }));
    c.innerHTML = noteTile({ m: msg, b: bad, k: kind }) + '<div class="ix-nb"><div class="ix-nm"></div><small>' + esc(noteP(noteWhere().p)) + ' · ' + tr('now') + '</small></div><button type="button" class="ix-nx" aria-label="' + tr('Close message') + '">×</button>';
    c.querySelector('.ix-nm').textContent = trm(msg);   // (1.90.0) the message itself stays English inside (its icon and Logs go by its words)
    var gone = function () { clearTimeout(+c.dataset.tm); c.classList.remove('in'); setTimeout(function () { flip(t, function () { c.remove(); }); if (!t.querySelector('.ix-nc')) { t.classList.remove('on'); } noteBell(); }, 160); };
    var arm = function (ms) { clearTimeout(+c.dataset.tm); if (!sticky) c.dataset.tm = String(setTimeout(gone, ms)); };
    if (act && act.label) {
      var ab = document.createElement('button'); ab.type = 'button'; ab.className = 'ix-tact'; ab.textContent = tr(act.label);
      ab.onclick = function () {
        if (!act.more) { gone(); act.run(); return; }
        var o = document.createElement('p'); o.className = 'ix-nmore'; o.tabIndex = -1; o.textContent = trm(act.more); ab.replaceWith(o); o.focus();
      };
      if (act.more) c.querySelector('.ix-nb').appendChild(ab); else c.insertBefore(ab, c.querySelector('.ix-nx'));
    }
    c.querySelector('.ix-nx').onclick = function () { gone(); };   // (1.80.5) closing a message does not clear the bell's dot: opening the list does
    c.addEventListener('pointerenter', function () { clearTimeout(+c.dataset.tm); });
    c.addEventListener('pointerleave', function () { arm(2500); });
    // (1.77.2) like Magic UI's Animated List: the newest message is on top and springs in from nothing; the others slide to their new place
    flip(t, function () {
      t.insertBefore(c, t.firstChild); t.classList.add('on');
      while (t.children.length > NOTE_MAX) { clearTimeout(+t.lastChild.dataset.tm); t.removeChild(t.lastChild); }
    });
    requestAnimationFrame(function () { c.classList.add('in'); });
    var bell = document.getElementById('ix-bell'); if (bell && !bell.classList.contains('ix-bb')) bell.hidden = true;
    arm(bad ? 7000 : act ? (act.ms || 8000) : 4500);
  }
  function remember(st) {
    var keep = {}; ['siteName', 'logo', 'nav', 'theme', 'accent', 'accentPg', 'look', 'homeBar', 'glass', 'glassFx', 'ui', 'barHide', 'barRound', 'editBar', 'colors', 'font', 'fontCustom', 'sizes', 'pages', 'backupEvery', 'backupLast', 'backupFrom', 'tz', 'lang'].forEach(function (k) { if (k in st) keep[k] = st[k]; });
    keep.adm = !!st.admin;   // only a hint so the bar draws the right icons straight away; the server decides what is allowed
    ls.set('hub-state', JSON.stringify(keep));
  }
  var isAdmin = function () { return S.admin === undefined ? !!S.adm : !!S.admin; };
  function whenBody(fn) {
    if (document.body) return fn();
    var mo = new MutationObserver(function () { if (document.body) { mo.disconnect(); fn(); } });
    mo.observe(H, { childList: true });
  }

