/*! Homebase Hub - https://github.com/Jackpison/Homebase-Hub
 * Copyright (C) 2026 Jackpison
 * SPDX-License-Identifier: GPL-3.0-only
 * This program is free software: you can redistribute it and/or modify it under the terms of the GNU General Public License
 * as published by the Free Software Foundation, version 3 of the License. It is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.
 * See the GNU General Public License (the LICENSE file) for more details.
 */
/* (1.64.6, 1.64.8) A web host's firewall can answer a request with its own page (a plain "403 Forbidden", or a CAPTCHA) before Homebase Hub sees it.
   Our own answers from api.php are always JSON (or a file), never a web page. So when api.php answers with a web page, the host spoke, not the site:
   say so, hand the page a "could not reach the server" answer (nothing is logged out), and PAUSE sending for a minute. Some hosts count every
   request a blocked visitor makes (one host blacklists the address after 101), so piling on makes it worse.
   (1.89.15) The message says which request it was (Settings > Logs keeps it), so you and your host can find the cause. A blocked save of Links,
   Tasks or Cards lives only in the open page: leaving asks first, and coming back to the page sends it again once (the event hub:retry). */
(function () {
  var f = window.fetch, pausedUntil = 0, lost = false; if (!f || f._ixHost) return;
  var API = /\/api\.php(\?|$)/, held = function () { return new Response('', { status: 503, statusText: 'Blocked by the host' }); };
  /* what a request was for: its page and its action, never what was in it. The small ones are no change of yours: nothing is lost with them. */
  var SMALL = /^(visit|notelog_add|state|push|seen|refill|log(in|out)|pk_login\w*)$/;
  function about(url, input, init) {
    var page = (/.*\/web\/([a-z]+)\//.exec(url.pathname) || [])[1] || 'home', body = init && init.body;
    var act = (url.searchParams.get('action') || (typeof body === 'string' && (/"action"\s*:\s*"(\w{1,30})"/.exec(body.slice(0, 400)) || [])[1]) || '').replace(/\W/g, '').slice(0, 30);
    var save = !/^get$/i.test((init && init.method) || input.method || 'get') && !SMALL.test(act);
    return { save: save, whole: save && /^(links|tasks|cards)$/.test(page) && (!act || act === 'save'), text: (save ? 'saving ' : act === 'visit' ? 'counting an opened link, ' : 'loading ') + page + (act ? '/' + act : '') };
  }
  function say(w, r, body) {
    var cf = r.headers.get('cf-mitigated'), who = cf ? 'Cloudflare' : (/imunify360|mod_?security|bitninja|sucuri|wordfence/i.exec(body) || [])[0], srv = r.headers.get('server') || '';
    if (!who && !/cloudflare/i.test(srv)) who = srv.replace(/[^\w ./-]/g, '').slice(0, 24);
    var line = 'Blocked: ' + w.text + ', code ' + r.status + (/captcha/i.test(body) ? ', CAPTCHA' : '') + (who ? ', ' + who : '') + '. Open the site in a new tab, solve the CAPTCHA if it asks, then ' + (w.save ? 'come back to this page.' : 'reload this page.');
    if (window.HUB && HUB.toast) HUB.toast((cf ? 'Cloudflare' : 'Your web host\'s firewall') + ' blocked a ' + (w.save ? 'save. Keep this page open.' : 'request. Nothing was lost.'), true, true,
      { label: 'Details', more: line + ' Nothing is sent for a minute. If it keeps happening, give your host the time and this line: both are in Settings > Logs.' }, line);
  }
  window.fetch = function (input, init) {
    var url = null, own = false, w = null;
    try { url = new URL(typeof input === 'string' ? input : (input && input.url) || String(input || ''), location.href); own = url.origin === location.origin && API.test(url.pathname + url.search); if (own) w = about(url, input, init); } catch (e) { /* not a plain address */ }
    if (own && w && Date.now() < pausedUntil) { if (w.whole) lost = true; return Promise.resolve(held()); }
    return f.apply(this, arguments).then(function (r) {
      try {
        var type = r.headers.get('content-type') || '';
        if (own && w && [200, 403, 429, 503].indexOf(r.status) >= 0 && /html/i.test(type) && !/json/i.test(type)) {
          var first = Date.now() >= pausedUntil; pausedUntil = Date.now() + 60000; if (w.whole) lost = true;
          if (first) r.text().then(function (t) { say(w, r, t.slice(0, 40000)); }, function () { say(w, r, ''); });
          return held();
        }
        if (own && w && w.whole && r.ok && lost) {   // saved after all: the message has nothing left to say
          lost = false; [].forEach.call(document.querySelectorAll('#ix-toast .ix-nc'), function (c) { if (/blocked a save/.test(c.dataset.msg || '')) c.querySelector('.ix-nx').click(); });
        }
      } catch (e) { /* leave the answer as it is */ }
      return r;
    });
  };
  window.fetch._ixHost = true;
  document.addEventListener('visibilitychange', function () { if (!lost || document.hidden) return; pausedUntil = 0; document.dispatchEvent(new CustomEvent('hub:retry')); });
  window.addEventListener('beforeunload', function (e) { if (lost) { e.preventDefault(); e.returnValue = ''; } });
})();
/* Hub shell. Loaded first in the <head> of every page:
 *   <script src="../hub/core/assets/shell.js?v=1.90.3" data-app="links"></script>
 * It draws the shared bar (top, side or dock), keeps ONE theme across pages, handles the one login,
 * the unified search and the Edit menu.  window.HUB is the small API pages use.
 * Settings, Security, Telegram, Health and Backup live in shell-admin.js, loaded the first time you open them
 * (section 10); it uses this file's state and helpers through window.__ixShell.
 *
 *   1. before the page paints: look, nav style, theme, colors, font, text sizes
 *   2. small helpers (fetch with retry, api, toast)
 *   3. page contract: the pencil menu built from what each page marks
 *   4. the bar          5. small popup menus      6. theme
 *   7. search (+ 7b. logo as tab icon)            8. dialogs
 *   9. login           10. loader for shell-admin.js
 *  12. clicks on the bar and dialogs              13. start, and the bridge for shell-admin.js */
(function () {
  'use strict';
  var me = document.currentScript;
  var APP = (me && me.dataset.app) || 'page';
  /* Not inside someone else's page (clickjacking). The server sends X-Frame-Options or a CSP for this where .htaccess is honoured; this covers hosts that ignore it. Nothing on this site uses frames. */
  try { if (window.top !== window.self) { document.documentElement.style.display = 'none'; window.top.location = window.self.location; } } catch (e) { document.documentElement.style.display = 'none'; }
  var ASSETS = new URL('.', me ? me.src : location.href).href;        // .../web/hub/core/assets/
  var CORE = new URL('../', ASSETS).href;                             // .../web/hub/core/
  var ROOT = new URL('../../../', CORE).href;                            // site root
  /* every page of the site: [id, default name, address, icon]. Names, order and hidden tabs come from Settings > Appearance > Bar. */
  var PAGE_DEF = [
    ['home', 'Home', ROOT, 'M3 11l9-7 9 7M5 10v10h14V10'],
    ['links', 'Links', ROOT + 'web/links/', 'M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1'],
    ['info', 'Info', ROOT + 'web/info/', 'M6 3h12a1 1 0 0 1 1 1v16a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM9 8h6M9 12h6M9 16h4'],
    ['cards', 'Cards', ROOT + 'web/cards/', 'M3 6h18v13H3zM3 10h18M7 15h4'],
    ['tasks', 'Tasks', ROOT + 'web/tasks/', 'M4 6h16v15H4zM4 10h16M8 3v4M16 3v4M8.5 15.5l2.2 2.2 4.8-4.8'],
    ['files', 'Files', ROOT + 'web/files/', 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z'],
    ['tools', 'Tools', ROOT + 'web/tools/', 'M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.4-3.4a6 6 0 0 1-7.9 7.9l-6.9 6.9a2.1 2.1 0 0 1-3-3l6.9-6.9a6 6 0 0 1 7.9-7.9z']
  ];
  /* (1.67.0) the pages in the bar as colour tiles with white Lucide icons (lucide.dev, ISC: see web/hub/docs/THIRD-PARTY.md): [colour, the icon's SVG inside] */
  var PAGE_TILE = {
    home: ['#f5a524', '<path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/>'],
    links: ['#3b82f6', '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>'],
    info: ['#a855f7', '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4M10 9H8M16 13H8M16 17H8"/>'],
    files: ['#0ea5e9', '<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>'],
    cards: ['#22c55e', '<rect width="20" height="14" x="2" y="5" rx="2"/><path d="M2 10h20"/>'],
    tools: ['#f97316', '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/>'],
    tasks: ['#f43f5e', '<rect width="18" height="18" x="3" y="4" rx="2"/><path d="M16 2v4M8 2v4M3 10h18M9 16l2 2 4-4"/>']
  };
  var TOOL_C = { theme: '#f5a524', bell: '#8b5cf6', backup: '#22c55e', due: '#ef4444', account: '#9aa3b2', login: '#f5a524', search: '#71717a' };
  var pageColor = function (id) { return (PAGE_TILE[id] || ['#71717a'])[0]; };
  var pageIcon = function (p) { var t = PAGE_TILE[p[0]]; return '<span class="ix-pt" aria-hidden="true">' + (t ? '<svg viewBox="0 0 24 24">' + t[1] + '</svg>' : svg(p[3])) + '</span>'; };
  var ICON = {
    sun: 'M12 7.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9zM12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41',
    moon: 'M20.99 12.79A9 9 0 1 1 11.21 3a7 7 0 0 0 9.78 9.79z',
    gear: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z',
    keyboard: 'M3 6.5h18v11H3zM6.5 10h.01M9.5 10h.01M12.5 10h.01M15.5 10h.01M17.5 10h.01M7 13.8h10',   // (1.65.1) Keyboard Shortcuts
    key: 'M2.586 17.414A2 2 0 0 0 2 18.828V21a1 1 0 0 0 1 1h3a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h1a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h.172a2 2 0 0 0 1.414-.586l.814-.814a6.5 6.5 0 1 0-4-4zM16.5 7.5h.01',
    out: 'M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10',
    lock: 'M7 11V7a5 5 0 0 1 10 0v4M5 11h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2z',
    menu: 'M4 7h16M4 12h16M4 17h16',
    site: 'M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8',
    palette: 'M12 3a9 9 0 1 0 0 18c1.5 0 2-1 2-2s-1-1.5-1-2.5 1-1.5 2-1.5h2a4 4 0 0 0 4-4c0-4.5-4-8-9-8z',
    shield: 'M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1zM9 12l2 2 4-4',
    box: 'M12 4v11M7 10l5 5 5-5M5 20h14',
    tool: 'M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.4-3.4a6 6 0 0 1-7.9 7.9l-6.9 6.9a2.1 2.1 0 0 1-3-3l6.9-6.9a6 6 0 0 1 7.9-7.9z',
    up: 'M12 19V5M6 11l6-6 6 6',
    bookmark: 'm19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z',
    pulse: 'M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2',
    bell: 'M10.268 21a2 2 0 0 0 3.464 0M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326',
    copy: 'M10 8h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-8a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2zM4 16c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2h8c1.1 0 2 .9 2 2',
    down: 'M12 5v14M6 13l6 6 6-6',
    eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
    eyeoff: 'M3 3l18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.9 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4.1M6.6 6.6C3.9 8.4 2 12 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6',
    bank: 'M3 10l9-6 9 6M5 10v8M10 10v8M14 10v8M19 10v8M3 21h18',
    pages: 'M4 5h7v7H4zM13 5h7v4h-7zM13 11h7v8h-7zM4 14h7v5H4z',
    edit: 'M13 21h8M15 5l4 4M16.376 3.622a1 1 0 0 1 3.002 3.002L7.368 18.635a2 2 0 0 1-.855.506l-2.872.838a.5.5 0 0 1-.62-.62l.838-2.872a2 2 0 0 1 .506-.854z',
    check: 'M5 12l5 5L20 7',
    search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM20 20l-4-4',
    image: 'M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM21 15l-3.086-3.086a2 2 0 0 0-2.828 0L6 21M11 9a2 2 0 1 1-4 0 2 2 0 0 1 4 0z',
    filter: 'M4 7h9M17 7h3M4 17h3M11 17h9M15 5v4M9 15v4',
    plus: 'M12 5v14M5 12h14',
    type: 'M5 6V4h14v2M12 4v16M9 20h6',
    cols: 'M4 5h4v14H4zM10 5h4v14h-4zM16 5h4v14h-4z',
    file: 'M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7zM14 2v4a2 2 0 0 0 2 2h4M10 9H8M16 13H8M16 17H8',
    user: 'M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0z',
    card: 'M4 5h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM2 10h20',
    back: 'M15 6l-6 6 6 6',
    grid: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z'
  };
  var svg = function (d) { return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + d + '"/></svg>'; };
  var isHex = function (v) { return /^#[0-9a-f]{6}$/i.test(v || ''); };   // a color like #d9a85b (also shared as HUB.isHex)
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var ls = { get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
             set: function (k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch (e) {} } };
  var H = document.documentElement;
  // (1.61.9) the glide between pages (@view-transition in shell.css): when you move on very fast the browser cuts it short and
  // rejects its promises ("Transition was aborted ... Page already revealed"). Harmless: catch them so they are not page errors.
  ['pagereveal', 'pageswap'].forEach(function (ev) {
    addEventListener(ev, function (e) { var vt = e.viewTransition; if (vt) [vt.ready, vt.finished, vt.updateCallbackDone].forEach(function (p) { if (p && p.catch) p.catch(function () {}); }); });
  });
  // (1.71.0) after a swipe the new page slides in from the side it came from (shell.css: html.ix-swn / ix-swp). The old page set a note
  // ('n' next or 'p' previous, with the time) just before it left; a note older than 3 seconds is from a swipe that never arrived.
  addEventListener('pagereveal', function (e) {
    var d = ''; try { d = sessionStorage.getItem('ix-swd') || ''; sessionStorage.removeItem('ix-swd'); } catch (x) {}
    var m = /^([np]):(\d+)$/.exec(d), vt = e.viewTransition;
    if (!m || Date.now() - +m[2] > 3000 || !vt || matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.hasAttribute('data-ix-mot')) return;
    var c = m[1] === 'n' ? 'ix-swn' : 'ix-swp'; document.documentElement.classList.add(c);
    var off = function () { document.documentElement.classList.remove(c); };
    if (vt.finished && vt.finished.then) vt.finished.then(off, off); else off();
  });
  // The same cut-short glide can reject after this script loaded (a slow computer, or a page that was already shown). Only that one message is
  // let through quietly; every other rejection stays a page error.
  addEventListener('unhandledrejection', function (e) { var m = e.reason && e.reason.message; if (typeof m === 'string' && /^Transition was aborted|Skipped ViewTransition/.test(m)) e.preventDefault(); });
  /* The tabs as you set them: [id, name, address, icon, hidden], in your order. Pages added later appear at their default place. */
  function pageList(st) {
    st = st || S;
    var def = {}, out = [], seen = {};
    PAGE_DEF.forEach(function (d) { def[d[0]] = d; });
    (Array.isArray(st.pages) ? st.pages : []).forEach(function (x) {
      var d = x && def[x.id]; if (!d || seen[x.id]) return; seen[x.id] = 1;
      out.push([d[0], String(x.name || '').trim() || tr(d[1]), d[2], d[3], !!x.hide]);
    });
    PAGE_DEF.forEach(function (d, i) {
      if (seen[d[0]]) return;
      var at = out.length; for (var k = 0; k < out.length; k++) if (PAGE_DEF.map(function (p) { return p[0]; }).indexOf(out[k][0]) > i) { at = k; break; }
      out.splice(at, 0, [d[0], tr(d[1]), d[2], d[3], false]);
    });
    return out;
  }
  /* the tabs to show: hidden ones stay out, except the page you are on */
  function pages() { var off = S.off || []; return pageList().filter(function (p) { return off.indexOf(p[0]) < 0 && (!p[4] || p[0] === APP); }); }   // (1.79.0) a page turned off in Features leaves the bar
  var reduced = function () { return matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.hasAttribute('data-ix-mot'); };   // (1.84.5) or Look > Motion > Reduce

  /* ---------- 1. before the page paints: look, nav style and theme from the last visit ---------- */
  var S = {};
  try { S = JSON.parse(ls.get('hub-state') || '{}') || {}; } catch (e) { S = {}; }
  function themeNow() {
    var t = ls.get('hub-theme') || S.theme || 'dark';
    if (t === 'auto') t = matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
    return t === 'light' ? 'light' : 'dark';
  }
  /* Every page remembers its theme under its own key; write them all so each page's own early script agrees. */
  function syncThemeKeys(t) {
    ls.set('bm-theme', t); ls.set('info3-theme', t); ls.set('theme4', t);
  }
  var gfx = {}, liquidHere = false;
  /* (1.68.4) One glass for the whole site (Settings > Appearance > Glass): the bar, the dock, the Home widgets and the places switched on
     under "Where" all read these variables. Defaults = the Soft pick. 1.68.3 had lost the saturation line inside a comment. */
  function glassVars() {
    var gv = function (k, d) { return typeof gfx[k] === 'number' ? gfx[k] : d; }, st = H.style;
    st.setProperty('--ix-gt', gv('tint', 20) + '%'); st.setProperty('--ix-gb', gv('frost', 3) + 'px'); st.setProperty('--ix-gs', String(gv('sat', 100) / 100));
    st.setProperty('--ix-grim', String(gv('rim', 35) / 100)); st.setProperty('--ix-gsh', String(gv('shadow', 30) / 100));
    st.setProperty('--ix-gtc', ['var(--ix-barbg,var(--ix-bg))', '#f4f4f1', '#101114'][gv('tone', 0)] || 'var(--ix-barbg,var(--ix-bg))');
    var flag = function (a, on) { if (on) H.setAttribute(a, ''); else H.removeAttribute(a); };
    flag('data-ix-gsolid', gv('solid', 0) === 1);
    flag('data-ix-gpop', gv('wpop', 0) === 1); flag('data-ix-gdrawer', gv('wdrawer', 0) === 1); flag('data-ix-gsearch', gv('wsearch', 0) === 1); flag('data-ix-gwin', gv('wwin', 0) === 1);
    // Liquid (the bending) only where it is wanted: with "Only Over Photos" (on by default) just on the start page, where the photo is
    liquidHere = (gv('bend', 0) > 0 || gv('fringe', 0) > 0) && gv('solid', 0) !== 1 && (gv('photo', 1) !== 1 || APP === 'home');
    if (!liquidHere) st.setProperty('--ix-gf', 'blur(0px)');
  }
  /* (1.84.15) Appearance > Look: each choice and its last number (0 is the built-in look). The one list in the browser: every page uses it here,
     and Settings uses it to know what changed and what to save (shell-admin.js gets it as K.UI_TOP). The server keeps the same list: hub_clean_ui. */
  var UI_TOP = { btn: 4, fx: 4, rng: 4, foc: 4, sw: 4, fld: 4, cor: 3, den: 2, mot: 1, ico: 8, ics: 2, icw: 2 };
  function applyAttrs() {
    H.setAttribute('data-ix-app', APP);
    H.setAttribute('data-ix-nav', S.nav || 'top');
    if (S.look !== false) H.setAttribute('data-ix-look', ''); else H.removeAttribute('data-ix-look');
    if (APP !== 'home' || S.homeBar === true) H.setAttribute('data-ix-bar', ''); else H.removeAttribute('data-ix-bar');
    if (S.glass === true) H.setAttribute('data-ix-glass', ''); else H.removeAttribute('data-ix-glass');   // (1.68.0) Settings > Appearance > Bar Glass
    // (1.68.2) the Glass tab: tint, frost and saturation are CSS; bend, edge and fringe go to glass.js (gfx, read by glass())
    gfx = (S.glassFx && typeof S.glassFx === 'object' && !Array.isArray(S.glassFx)) ? S.glassFx : {};
    glassVars();
    // (1.68.2) Settings > Appearance > Hide the Bar While Scrolling (on unless switched off)
    var bhl = ls.get('hub-barhide');   // (1.79.12) Hide the Bar While Scrolling is a choice of this device; the site's value is only the start
    if (bhl === '0' || (bhl !== '1' && S.barHide === false)) { H.setAttribute('data-ix-nohide', ''); H.classList.remove('ix-hide', 'ix-scrolling'); } else H.removeAttribute('data-ix-nohide');
    // (1.83.3) Appearance > Look: Buttons, Effects and Sliders (0 = the built-in look = no attribute)
    var ui = (S.ui && typeof S.ui === 'object' && !Array.isArray(S.ui)) ? S.ui : {};
    var top = UI_TOP; Object.keys(top).forEach(function (k) { var v = ui[k] | 0; if (v >= 1 && v <= top[k]) H.setAttribute('data-ix-' + k, String(v)); else H.removeAttribute('data-ix-' + k); });
    if (S.barRound === false) H.setAttribute('data-ix-flat', ''); else H.removeAttribute('data-ix-flat');   // (1.79.10) Appearance > Rounded Bar
    var acc = (S.accentPg && S.accentPg[APP]) || S.accent || '#ffc21a';   // a page can have an accent of its own (Settings > Appearance > Colors)
    H.style.setProperty('--ix-accent', acc);
    H.style.setProperty('--ix-ink', inkFor(acc));
  }
  /* The text on an accent-colored button: black or white, whichever reads better on that accent (a dark blue accent gets white text). */
  function inkFor(hex) {
    var m = /^#([0-9a-f]{6})$/i.exec(hex || ''); if (!m) return '#000';
    var c = [0, 2, 4].map(function (i) { var v = parseInt(m[1].substr(i, 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    var l = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    return (l + 0.05) / 0.05 >= 1.05 / (l + 0.05) ? '#000' : '#fff';   // contrast with black against contrast with white
  }
  /* Custom colors (Settings > Appearance > Colors): which CSS variable each portion of the site sets, per page.
     Written as one <style> so every page gets them before it paints. They only apply while "Same look on every page" is on. */
  var COLOR_KEYS = [['bg', 'Page Background'], ['box', 'Boxes and Cards'], ['panel', 'Menus and Dialogs'], ['line', 'Borders'], ['text', 'Text'], ['mute', 'Secondary Text'],
                    ['bar', 'Bar Background'], ['barText', 'Bar Tabs and Icons']];
  var COLOR_DEFAULT = {
    dark: { bg: '#000000', box: '#0e0e0e', panel: '#161616', line: '#262626', text: '#f2f2f2', mute: '#a0a0a0', bar: '#000000', barText: '#a0a0a0' },
    light: { bg: '#f6f5f1', box: '#ffffff', panel: '#ffffff', line: '#e2dfd6', text: '#141414', mute: '#5f5b54', bar: '#f6f5f1', barText: '#5f5b54' }
  };
  var COLOR_VARS = {
    bg:    { all: ['--ix-bg'], links: ['--bg'], info: ['--bg'], cards: ['--bg'], tasks: ['--bg'], files: ['--bg'], tools: ['--bg', '--sidebar'] },
    box:   { all: ['--ix-s1'], links: ['--raise'], info: ['--box'], cards: ['--panel'], tasks: ['--box'], files: ['--box'], tools: ['--card'], home: ['--s-bg2'] },
    panel: { all: ['--ix-s2'], links: ['--panel'], info: ['--panel'], tasks: ['--panel'], files: ['--panel'], tools: ['--card-2'], home: ['--s-bg'] },
    line:  { all: ['--ix-line', '--ix-line2'], links: ['--line', '--line2'], info: ['--line', '--border'], cards: ['--line', '--border2'], tasks: ['--line'], files: ['--line'], tools: ['--line', '--line-2'], home: ['--s-line'] },
    text:  { all: ['--ix-tx'], links: ['--text'], info: ['--fg'], cards: ['--fg'], tasks: ['--fg'], files: ['--fg'], tools: ['--text'], home: ['--s-ink'] },
    mute:  { all: ['--ix-mu', '--ix-mu2'], links: ['--muted'], info: ['--mute'], cards: ['--mute'], tasks: ['--mute'], files: ['--mute'], tools: ['--muted'], home: ['--s-mute'] },
    bar:   { all: ['--ix-barbg'] },        // the menu bar (top bar, sidebar or dock) on every page
    barText: { all: ['--ix-bartx'] }
  };
  var PG_APPS = [['links', 'Links'], ['info', 'Info'], ['cards', 'Cards'], ['tasks', 'Tasks'], ['files', 'Files'], ['tools', 'Tools']];
  function colorsCss(c, look) {
    if (!c || look === false) return '';
    var css = '';
    ['dark', 'light'].forEach(function (m) {
      var set = c[m] || {}, byScope = {};
      COLOR_KEYS.forEach(function (k) {
        var v = set[k[0]]; if (!isHex(v)) return;
        Object.keys(COLOR_VARS[k[0]]).forEach(function (scope) {
          (byScope[scope] = byScope[scope] || []).push.apply(byScope[scope], COLOR_VARS[k[0]][scope].map(function (n) { return n + ':' + v + '!important'; }));
        });
      });
      Object.keys(byScope).forEach(function (scope) {
        var sel = 'html[data-theme="' + m + '"]' + (scope === 'all' ? '' : '[data-ix-app="' + scope + '"][data-ix-app][data-ix-app]');
        css += sel + '{' + byScope[scope].join(';') + '}\n';
      });
    });
    /* a background set for one page wins over the general one (written last, with more weight) */
    var pg = c.pg || {};
    PG_APPS.forEach(function (a) {
      ['dark', 'light'].forEach(function (m) {
        var v = pg[a[0]] && pg[a[0]][m]; if (!isHex(v)) return;
        css += 'html[data-theme="' + m + '"][data-ix-app="' + a[0] + '"][data-ix-app][data-ix-app][data-ix-app]{' + COLOR_VARS.bg[a[0]].map(function (n) { return n + ':' + v + '!important'; }).join(';') + '}\n';
      });
    });
    return css;
  }
  function applyColors(st) {
    st = st || S;
    var el = document.getElementById('ix-colors');
    if (!el) { el = document.createElement('style'); el.id = 'ix-colors'; document.head.appendChild(el); }
    var css = colorsCss(st.colors, st.look);
    if (el.textContent !== css) el.textContent = css;
  }
  /* Site-wide font (Settings > Appearance). One <style> overrides the font of every page, but leaves code and keyboard keys alone. */
  var FONTS = [['default', 'Each page\'s own font', ''],
    ['trebuchet', 'Trebuchet MS', '"Trebuchet MS","Lucida Grande","Lucida Sans Unicode","Lucida Sans",Tahoma,system-ui,sans-serif'],
    ['system', 'System Default', 'system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif'],
    ['verdana', 'Verdana', 'Verdana,Geneva,Tahoma,sans-serif'],
    ['tahoma', 'Tahoma', 'Tahoma,Verdana,Geneva,sans-serif'],
    ['segoe', 'Segoe UI', '"Segoe UI",system-ui,-apple-system,Roboto,sans-serif'],
    ['arial', 'Arial / Helvetica', 'Arial,"Helvetica Neue",Helvetica,sans-serif'],
    ['georgia', 'Georgia (Serif)', 'Georgia,"Times New Roman",Times,serif'],
    ['palatino', 'Palatino (Serif)', '"Palatino Linotype",Palatino,"Book Antiqua",Georgia,serif'],
    ['mono', 'Monospace', 'ui-monospace,Consolas,"SF Mono",Menlo,"Courier New",monospace'],
    ['custom', 'Other Font…', '']];
  function fontStack(st) {
    var k = st && st.font;
    if (k === 'custom') { var n = String(st.fontCustom || '').replace(/[^\w \-]/g, '').trim(); return n ? '"' + n + '",system-ui,sans-serif' : ''; }
    for (var i = 0; i < FONTS.length; i++) if (FONTS[i][0] === k) return FONTS[i][2];
    return '';
  }
  function applyFont(st) {
    st = st || S;
    var el = document.getElementById('ix-fontcss'), f = fontStack(st);
    if (!f) { if (el) el.textContent = ''; H.removeAttribute('data-ix-font'); return; }
    if (!el) { el = document.createElement('style'); el.id = 'ix-fontcss'; document.head.appendChild(el); }
    H.setAttribute('data-ix-font', '');
    el.textContent = 'html[data-ix-font] body,html[data-ix-font] body *:not(code):not(pre):not(kbd):not(samp):not(#jsonText):not(svg):not(svg *){font-family:' + f + '!important}';
  }
  /* Text sizes per page (Info, Cards): the page's own CSS reads --ix-s-<key>; Links keeps its own sizes inside its data. */
  var SIZE_SPEC = {
    info: [['tab', 'Tabs', 14, 34, 16], ['head', 'Box Titles', 14, 36, 20], ['text', 'Box Text', 12, 30, 16]],
    cards: [['title', 'Page Title', 22, 60, 40], ['box', 'Summary Boxes', 16, 44, 24], ['text', 'Table Text', 12, 26, 16]]
  };
  function applySizes(st, only) {
    var spec = SIZE_SPEC[APP]; if (!spec) return;
    var z = ((st || S).sizes || {})[APP] || {};
    if (only) z = only;
    spec.forEach(function (k) { var v = +z[k[0]]; if (v >= k[2] && v <= k[3]) H.style.setProperty('--ix-s-' + k[0], v + 'px'); else H.style.removeProperty('--ix-s-' + k[0]); });
  }
  syncThemeKeys(themeNow());
  H.setAttribute('data-theme', themeNow());
  applyAttrs();
  applyColors();
  applyFont();
  applySizes();

  /* ---------- 2b. the language (1.90.0) ----------
     The English text is the key: tr('Log In') gives the text in the site's language, or the same English when it has no translation
     yet. tr('{n} task|{n} tasks', { n: 3 }) picks the form the language uses for that number (Intl.PluralRules; a language file lists its
     forms in the order of its own "_forms"). Only the interface goes through tr: never a name, a title or a note somebody typed.
     One file per language (assets/lang/<code>.js) and one more for a page's own texts, fetched once per version and then kept in this browser, so it is there before anything
     is drawn. English fetches nothing. Settings > General > Language picks it; "auto" follows the browser. */
  var LANGS = 'sv da nb fi de nl fr es pt-BR it pl cs hu ro el uk ru tr hi bn id vi th ja ko zh-Hans zh-Hant'.split(' ');
  function langPick(want) {
    if (want !== 'auto') return LANGS.indexOf(want) >= 0 ? want : 'en';
    var found = 'en';
    (navigator.languages || [navigator.language]).some(function (l) {
      l = String(l || '').toLowerCase(); var b = l.split('-')[0];
      if (b === 'en') return true;
      if (b === 'zh') { found = /hant|tw|hk|mo/.test(l) ? 'zh-Hant' : 'zh-Hans'; return true; }
      b = b === 'pt' ? 'pt-BR' : b === 'no' || b === 'nn' ? 'nb' : b;
      if (LANGS.indexOf(b) >= 0) { found = b; return true; }
      return false;
    });
    return found;
  }
  var LANG = langPick(S.lang || 'en'), LOC = LANG === 'en' ? undefined : LANG, DICT = {}, FORMS = null;   // LOC: the language dates and numbers are written in (English keeps the browser's own way)
  var LANG_PAGES = ['links', 'info', 'cards', 'tasks', 'files', 'home', 'settings', 'tools', 'help'];   // the pages with their own texts: assets/lang/<page>/<code>.js, read on that page only; help = the tours, hover hints and quick tips, read when the first one opens (langMore)
  var LANG_VER = ((me && /\?v=([^&#]+)/.exec(me.src)) || ['', ''])[1];
  function langPart(store, file) {
    if (LANG === 'en') { ls.set(store, null); return {}; }
    var key = LANG + ' ' + LANG_VER, kept = null;
    // read and kept under its own key only, and used only when it holds nothing but text and <b>: some of these texts are put on the page as HTML
    var clean = function (raw) { return raw && !/<(?!\/?b>)/.test(raw) ? JSON.parse(raw) : null; };
    try { kept = clean(localStorage.getItem(store)); } catch (e) {}
    if (!kept || kept.k !== key) {
      try {   // the one time it waits for the file: the first page after choosing a language or updating the site
        var x = new XMLHttpRequest(); x.open('GET', ASSETS + 'lang/' + file + '.js?v=' + LANG_VER, false); x.send();
        if (x.status === 200) { kept = { k: key, d: clean(x.responseText.slice(x.responseText.indexOf('{'), x.responseText.lastIndexOf('}') + 1)) }; localStorage.setItem(store, JSON.stringify(kept)); }
      } catch (e) {}
    }
    return (kept && kept.d) || {};
  }
  DICT = langPart('hub-lang', LANG); FORMS = DICT._forms || null;
  if (LANG_PAGES.indexOf(APP) >= 0) { Object.assign(DICT, langPart('hub-lang-' + APP, APP + '/' + LANG)); document.documentElement.lang = LANG; }   // for screen readers, hyphens and capitals
  /* Settings' texts on another page (its Backup window, the settings found by the search): added under what the page has, once */
  var langHas = {};
  function langMore(app) { if (APP !== app && !langHas[app]) { langHas[app] = 1; Object.assign(DICT, langPart('hub-lang-' + app, app + '/' + LANG), Object.assign({}, DICT)); MADE = null; } }
  /* a list of messages from other pages (the bell, Settings > Logs): their texts too, fetched without holding the page up; then() draws the list again */
  function langFor(apps, then) {
    var need = LOC ? LANG_PAGES.filter(function (a) { return a !== APP && !langHas[a] && apps.indexOf(a) >= 0; }) : [];
    if (need.length) Promise.all(need.map(function (a) { return fetch(ASSETS + 'lang/' + a + '/' + LANG + '.js?v=' + LANG_VER).catch(function () {}); })).then(function () { need.forEach(langMore); then(); });
  }
  function tr(text, vars) {
    text = String(text == null ? '' : text);
    var own = Object.prototype.hasOwnProperty.call(DICT, text) && typeof DICT[text] === 'string', out = own ? DICT[text] : text.replace(/##[a-z]+$/, '');   // 'New##files': the same English word with another meaning there
    if (!vars) return out;
    if (vars.n != null && text.indexOf('|') >= 0) {
      var f = out.split('|'), i = +vars.n === 1 ? 0 : 1;
      if (own && FORMS) { i = FORMS.indexOf(new Intl.PluralRules(LANG).select(+vars.n)); if (i < 0) i = f.length - 1; }
      out = f[Math.min(i, f.length - 1)];
    }
    return out.replace(/\{(\w+)\}(\.(?!\.))?/g, function (m, k, dot) {
      if (vars[k] == null) return m;
      var v = String(vars[k]); return v + (dot && v.slice(-1) !== '.' ? dot : '');   // "30. Dez." at the end of a sentence brings its own full stop
    });
  }
  /* A whole message that already has its names and numbers in it, such as "Link saved: Docs" or "Fetching icons: 3 of 9". Messages stay
     English inside (their icon and Settings > Logs go by the words) and are put into the language where they are shown: the line itself,
     else the words before the first ": ", else the line of the language file it was made from ("Fetching icons: {n} of {total}"). */
  var MADE = null;
  function trm(msg) {
    msg = String(msg == null ? '' : msg).trim();
    var has = function (k) { return Object.prototype.hasOwnProperty.call(DICT, k); }, c = msg.indexOf(': '), hit = null;
    if (!LOC || !msg || has(msg)) return tr(msg);
    if (!MADE) {
      MADE = [];
      Object.keys(DICT).forEach(function (k) {
        if (k.indexOf('{') < 0) return;
        k.split(/ \| /.test(k) ? /$^/ : '|').forEach(function (f) {
          var names = [], re = f.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{(\w+)\}/g, function (m, w) { names.push(w); return w === 'n' ? '(\\d+)' : '([^]+?)'; }), plain = f.replace(/\{\w+\}/g, '');
          if (/[a-z]{3}/i.test(plain)) MADE.push({ k: k, names: names, re: new RegExp('^' + re + '$'), w: plain.length });
        });
      });
      MADE.sort(function (a, b) { return b.w - a.w; });
    }
    var made = function (long) {   // long: a name may hold a full stop and more ("Saved {name}." must not take in the sentence after it)
      return MADE.some(function (x) {
        var m = x.re.exec(msg); if (!m || !long && m.slice(1).some(function (g) { return /[.!?] [A-Z0-9]/.test(g); })) return false;
        var v = {}; x.names.forEach(function (w, i) { v[w] = m[i + 1]; }); hit = tr(x.k, v); return true;
      });
    };
    if (made()) return hit;
    if (c < 0 || !has(msg.slice(0, c))) {   // several sentences in one message: each on its own, unless it is one line around a name of several
      var parts = (msg.match(/[^]+?[.!?](?= [A-Z0-9])|[^]+$/g) || []).map(function (p) { return p.trim(); }), said = parts.length < 2 ? [] : parts.map(trm);
      if (said.length && said.every(function (p, i) { return p !== parts[i]; }) || !made(true)) return said.length ? said.join(' ') : msg;
      return hit;
    }
    var rest = msg.slice(c + 2);   // after the ": " is what somebody typed, except in "Info settings saved: Page Title, Hide From Visitors."
    if (/settings saved$/i.test(msg.slice(0, c))) rest = rest.replace(/[^,.]+/g, function (p) { return p.replace(p.trim(), tr(p.trim())); });
    return tr(msg.slice(0, c)) + ': ' + rest;
  }
  /* The texts written in a page's own HTML (its windows, buttons and fields), once, before anything of yours is on the page. A row keeps
     its English words in data-rt: its icon is chosen by them. The edit bar's buttons are read by the bar, which translates them itself. */
  function trDom(root) {
    if (!LOC || !root) return;
    var norm = function (t) { return t.replace(/\s+/g, ' ').trim(); }, skip = 'script,style,svg,textarea,[data-hub-ebar],[data-notr]';
    [].forEach.call(root.querySelectorAll('.ix-srow:not([data-rt]),.g-row:not([data-rt])'), function (r) {
      var lab = r.querySelector('.g-label') || r.querySelector('label,span'), t = lab && lab.firstChild ? norm(lab.firstChild.textContent) : '';
      if (t) r.setAttribute('data-rt', t);
    });
    [].forEach.call(root.querySelectorAll('[aria-label],[placeholder],[title]'), function (el) {
      if (el.closest('[data-hub-ebar],[data-notr]')) return;
      ['aria-label', 'placeholder', 'title'].forEach(function (a) { var v = el.getAttribute(a), key = v && /^(.+)( \(Ctrl\+[^)]+\))$/.exec(v), t = key ? tr(key[1]) + key[2] : v && tr(v); if (t && t !== v) el.setAttribute(a, t); });   // ("Bold (Ctrl+B)" is the word and its keys)
    });
    var walk = function (el) {
      if (el.matches(skip)) return;
      if (el.querySelector(':scope>b') && [].every.call(el.children, function (k) { return k.tagName === 'B'; })) {   // a sentence with a bold word: one text
        var h = norm(el.innerHTML), t = tr(h); if (t !== h) { el.innerHTML = t; return; }
      }
      [].slice.call(el.childNodes).forEach(function (n) {
        if (n.nodeType === 1) { walk(n); return; }
        if (n.nodeType !== 3) return;
        var v = norm(n.nodeValue), w = v && tr(el.getAttribute('data-tr') || v); if (w && w !== v) n.nodeValue = n.nodeValue.replace(/^(\s*)[^]*?(\s*)$/, function (m, a, b) { return a + w + b; });
      });
    };
    walk(root.nodeType === 9 ? root.body : root);
  }
  /* the site's language was changed (here or on another device) since this page was drawn: draw it again, unless you are in the middle of something */
  function langFollow() {
    if (langPick(S.lang || 'en') === LANG || editing() || document.querySelector('dialog[open]') || (dlg && dlg.classList.contains('open'))) return;
    try { if ((JSON.parse(ls.get('hub-state') || '{}').lang || 'en') !== (S.lang || 'en')) return; } catch (e) { return; }   // this browser keeps nothing: it would only load again and again
    location.reload();
  }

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

  /* ---------- 3. page contract: the pencil menu is built from what each page marks ----------
     A page marks its own controls with data-hub="toggle | item | done | logout | hide" (see shell.css and README),
     so adding an option to a page never means touching this file. */
  var HAS_EDIT = APP !== 'settings';   // Settings has nothing to edit: no pencil there (1.53.5)
  /* options a page has no buttons for (Tools is a separate app): [label, icon, action] */
  var EXTRA = { tools: [{ label: tr('Tools Settings'), pageIcon: 'tools', run: function () { location.hash = '#/settings'; } }] }[APP] || [];
  var q1 = function (kind) { return document.querySelector('[data-hub="' + kind + '"]'); };
  function hubItems() {
    return [].slice.call(document.querySelectorAll('[data-hub="item"]')).map(function (el, i) {
      return { el: el, label: el.getAttribute('data-hub-label') || el.textContent.trim(), group: el.getAttribute('data-hub-group') || '', order: +(el.getAttribute('data-hub-order') || 0), i: i,
               icon: ICON[el.getAttribute('data-hub-icon')] || '', sep: el.hasAttribute('data-hub-sep'), main: el.hasAttribute('data-hub-main') };
    }).sort(function (a, b) { return a.order - b.order || a.i - b.i; });
  }
  /* Menu entries for the page's items. Items sharing a data-hub-group fold into one entry ("Edit...", "Export...") that opens a short list. */
  function itemEntries(anchor, t, mainOnly) {
    var out = [], groups = {};
    hubItems().filter(function (it) { return !mainOnly || it.main; }).forEach(function (it) {
      var run = function () { if (t && !editing()) startEdit(it.label); else it.el.click(); };
      if (it.sep && !mainOnly) out.push({ sep: true });   // the two-item pencil menu has no lines
      if (!it.group) { out.push({ label: tr(it.label), en: it.label, icon: it.icon, run: run }); return; }
      var g = groups[it.group];
      if (!g) {
        g = groups[it.group] = { label: tr(it.group) + '…', en: it.group, icon: it.icon, sub: [], run: function () { popMenu(anchor, [{ label: tr('Back'), icon: ICON.back, run: function () { backToMenu(anchor); } }, { sep: true }].concat(g.sub), { corner: anchor.getAttribute('data-ix') === 'corner' }); } };
        out.push(g);
      }
      g.sub.push({ label: tr(it.label), en: it.label, icon: it.icon, run: run });
    });
    return out;
  }
  function backToMenu(anchor) { if (anchor.getAttribute('data-ix') === 'corner') cornerMenu(anchor); else editMenu(anchor); }
  var editing = function () { return !!(document.body && document.body.classList.contains('editing')); };
  function afterLogin(thenLabel) {   // logged-in pages load differently, so reload, then continue where the click left off
    try { sessionStorage.setItem('hub-after', 'edit'); if (thenLabel) sessionStorage.setItem('hub-then', thenLabel); } catch (x) {}
    location.reload();
  }
  /* Cards and Tasks have no edit mode of their own: there, editing only shows the edit bar */
  var ownEdit = function () { return !q1('toggle') && hubItems().some(function (it) { return !it.main; }); };
  var canEdit = function () { return !!q1('toggle') || ownEdit(); };
  function doneEdit() { var d = q1('done'); if (d) d.click(); else document.body.classList.remove('editing'); }
  function startEdit(thenLabel) {
    if (S.admin === undefined) return whenKnown(function () { if (S.admin !== undefined) startEdit(thenLabel); });
    var t = q1('toggle'); if (!canEdit()) return;
    if (!S.admin) { login().then(function () { afterLogin(thenLabel); }, function () {}); return; }
    if (!editing()) { if (t) t.click(); else document.body.classList.add('editing'); }
    if (thenLabel) setTimeout(function () { runItem(thenLabel); }, 450);
    else setTimeout(function () {   // (1.86.20) chosen from the gear menu, the focus fell to the page: it goes to the edit bar, where the page's actions are
      var a = document.activeElement; if (a && a !== document.body) return;
      var f = document.querySelector('#ix-ebar:not([hidden]) .ix-eb'); if (f) f.focus();
    }, 350);
  }
  function runItem(label) { hubItems().some(function (it) { if (it.label === label) { it.el.click(); return true; } }); }
  /* (1.79.1) The gear menu: Edit This Page (or Done Editing), the page's own settings (data-hub-main), then Site Settings. Everything else is on the edit bar (3b). */
  function gearMenu(anchor) {
    whenKnown(function () {
      var items = [], t = q1('toggle');
      if (canEdit()) items.push(editing()
        ? { label: tr('Done Editing'), icon: ICON.check, accent: true, run: doneEdit }
        : { label: tr('Edit This Page'), icon: ICON.edit, tint: pageColor(APP), run: function () { startEdit(); } });
      itemEntries(anchor, t, true).forEach(function (x) { if (/ Settings$/.test(x.en) && PAGE_TILE[APP]) x.pageIcon = APP; items.push(x); });
      EXTRA.forEach(function (x) { items.push(x); });
      if (items.length) items.push({ sep: true });
      items.push({ label: tr('Site Settings'), icon: ICON.gear, run: function () { settings(); } });
      items.push({ label: tr('Log Out'), icon: ICON.out, danger: true, run: logout });   // (1.79.7) on every page, like the start page's menu
      popMenu(anchor, items);
    });
  }
  /* The pencil menu: Edit This Page and the page's own Settings (data-hub-main). Everything else is on the edit bar (3b). */
  function editMenu(anchor) {
    var items = [], t = q1('toggle');
    if (canEdit()) items.push(editing()
      ? { label: tr('Done Editing'), icon: ICON.check, accent: true, run: doneEdit }
      : { label: tr('Edit This Page'), icon: ICON.edit, tint: pageColor(APP), run: function () { startEdit(); } });
    itemEntries(anchor, t, true).forEach(function (x) { if (/ Settings$/.test(x.en) && PAGE_TILE[APP]) x.pageIcon = APP; items.push(x); });   // (1.79.2) the page's own Settings wears the page's icon, like its tab in the bar
    EXTRA.forEach(function (x) { items.push(x); });
    if (!items.length) { toast('There is nothing to edit on this page.'); return; }
    popMenu(anchor, items);
  }


  /* ---------- 3b. the edit bar (1.53.5): while a page is being edited, its tools sit in one pill at the bottom, the same on
     every page (Home's look). The page's own items in order, its Settings last, then Done. A page's old bar is marked
     data-hub-ebar and hidden (html[data-ix-ebar] in shell.css); its data-hub-hint is said once per visit when editing starts.
     Each page's Settings chooses Icons Only or Icons and Text: a select marked data-ix-editbar, saved with that dialog's
     data-ix-save button into the site setting editBar ({links: 'text'}; icons is the default). Phones always show icons. */
  H.setAttribute('data-ix-ebar', '');
  var editBarMode = function () { return S.editBar && S.editBar[APP] === 'text' ? 'text' : 'icons'; };
  var ebarKey = '', ebarEnts = [], ebarWas = false;
  function barEntries() {
    var all = hubItems(), out = [], groups = {}, io = 0;
    all.filter(function (it) { return !it.main; }).concat(all.filter(function (it) { return it.main; })).forEach(function (it) {
      var run = function () { it.el.click(); };
      if (it.main && ioHas() && !io) io = out.push({ label: tr('Import and Export'), en: 'Import and Export', icon: ICON.up, run: ioOpen });   // (1.84.14) a page without exports (Files, Home) gets it before its Settings
      if (it.group === 'Export' && IO[APP]) { if (!io) io = out.push({ label: tr('Import and Export'), en: 'Import and Export', icon: ICON.up, run: ioOpen }); return; }   // (1.84.14) the exports fold into one window
      if (!it.group) { out.push({ label: tr(it.label), en: it.label, icon: it.icon, run: run }); return; }
      var g = groups[it.group];
      if (!g) { g = groups[it.group] = { label: tr(it.group), en: it.group, icon: it.icon, sub: [] }; g.run = function (btn) { popMenu(btn, g.sub); }; out.push(g); }
      g.sub.push({ label: tr(it.label), en: it.label, icon: it.icon, run: run });
    });
    return out;
  }
  /* (1.65.1) the edit bar's look comes from Uiverse.io by firemonste_8052, "lucky-catfish-97" (MIT; see web/hub/docs/THIRD-PARTY.md): round buttons
     in a dark pill; on hover the button lifts a little, its icon takes the colour of what it does, and its name pops up above in a light bubble. */
  function ebTone(label) {
    return /delet|remov|clear|erase/i.test(label) ? 'red' : /^(add|new)\b|import|paste/i.test(label) ? 'green' : /export|backup|download|fetch|save/i.test(label) ? 'blue' :
      /setting|color|colour|look|text size|theme/i.test(label) ? 'violet' : 'accent';
  }
  function drawEditBar() {
    var el = document.getElementById('ix-ebar'), on = editing() && HAS_EDIT;
    if (on && !ebarWas) {   // editing just started: the page's hint, once per visit
      var hn = document.querySelector('[data-hub-hint]'), hk = 'hub-hint-' + APP;
      try { if (hn && !sessionStorage.getItem(hk)) { sessionStorage.setItem(hk, '1'); toast(hn.getAttribute('data-hub-hint')); } } catch (e) {}
    }
    ebarWas = on;
    H.classList.toggle('ix-editing', on);   // (1.67.1) the dock steps aside while editing (shell.css)
    if (!on) { if (el) el.hidden = true; var tp = document.getElementById('ix-ebtip'); if (tp) tp.remove(); return; }
    if (!el) {
      el = document.createElement('div'); el.id = 'ix-ebar'; el.setAttribute('role', 'toolbar'); el.setAttribute('aria-label', tr('Edit Tools'));
      el.addEventListener('click', function (e) {
        var b = e.target.closest('button'); if (!b) return;
        if (b.hasAttribute('data-ix-done')) { closePop(); return doneEdit(); }
        var it = ebarEnts[+b.getAttribute('data-i')]; if (it) it.run(b);
      });
      document.body.appendChild(el);
    }
    ebarEnts = barEntries();
    var mode = editBarMode(), key = mode + '|' + ebarEnts.map(function (x) { return x.label; }).join('|');
    if (key !== ebarKey) {
      ebarKey = key; el.className = mode === 'text' ? 'ix-ebar-text' : '';
      el.innerHTML = ebarEnts.map(function (x, i) {
        return '<button type="button" class="ix-eb" data-i="' + i + '" data-c="' + ebTone(x.en) + '" aria-label="' + esc(x.label) + '" data-tip="' + esc(x.label) + '">' + svg(x.icon || ICON.edit) +
          '<span class="ix-ebl">' + esc(x.label) + '</span></button>';
      }).join('') + (ebarEnts.length ? '<span class="ix-ebsep" aria-hidden="true"></span>' : '') +
        '<button type="button" class="ix-eb ix-ebdone" data-ix-done aria-label="' + tr('Done') + '" data-tip="' + tr('Done') + '">' + svg(ICON.check) + '</button>';
    }
    el.hidden = false;
  }
  /* the Edit Bar choice in the page's Settings: shown when the dialog opens, saved with its Save button */
  function editBarPick() { [].forEach.call(document.querySelectorAll('[data-ix-editbar]'), function (s) { s.value = editBarMode(); }); }
  function watchEditBarPick() {
    [].forEach.call(document.querySelectorAll('[data-ix-editbar]'), function (s) {
      var d = s.closest('dialog'); if (!d || d._ixEb) return; d._ixEb = true;
      new MutationObserver(function () { if (d.open) editBarPick(); }).observe(d, { attributes: true, attributeFilter: ['open'] });
    });
    editBarPick();
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-ix-save]'), d = b && b.closest('dialog'), sel = d && d.querySelector('[data-ix-editbar]');
    if (!sel || !S.admin || sel.value === editBarMode()) return;
    var eb = {}; Object.keys(S.editBar || {}).forEach(function (k) { eb[k] = S.editBar[k]; });
    if (sel.value === 'text') eb[APP] = 'text'; else delete eb[APP];
    api('settings', { settings: { editBar: eb } }).then(function (j) {
      if (!j.ok || !j.state) { toast(j.error || 'The Edit Bar choice could not be saved.'); return; }
      S.editBar = j.state.editBar; remember(S); ebarKey = ''; drawEditBar();
    }).catch(function () { toast('The Edit Bar choice could not be saved.'); });
  }, true);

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

  /* ---------- 4b. the top bar hides while you scroll down and comes back on any scroll up ----------
     It stays while the search box has focus, a menu is open, or the mouse is at the top edge. The dock gets smaller while you scroll.
     Pages that scroll inside a box count too (the listener catches every scroll), but small boxes (a list in a dialog) do not. */
  var scrollT = 0;
  function holdBar() {
    var bar = document.getElementById('ix-bar');
    var a = document.activeElement;   // typing in the search box keeps it; a button that was just tapped does not
    return !!(popEl || (bar && a && bar.contains(a) && a.tagName === 'INPUT') || (sres && !sres.hidden) || document.querySelector('#ix-drawer.open,#ix-sheet.open,#ix-spot.open'));
  }
  function barHidden(on) {
    if (on && holdBar()) on = false;
    if (H.classList.contains('ix-hide') !== on) H.classList.toggle('ix-hide', on);
  }
  document.addEventListener('scroll', function (e) {
    if (!H.hasAttribute('data-ix-bar') || H.hasAttribute('data-ix-nohide')) return;   // (1.68.2) the bar can be set to stay put
    var t = e.target, el = (t === document || t === H || t === document.body) ? null : t;
    if (el && (el.nodeType !== 1 || el.clientHeight < innerHeight * 0.5 || el.closest('#ix-bar,#ix-pop,#ix-drawer,#ix-sheet,#ix-spot,.ix-panel,#ix-dlg,dialog'))) return;
    var box = el || window, y = el ? el.scrollTop : (window.scrollY || 0), prev = box.__ixY == null ? y : box.__ixY;
    box.__ixY = y;
    if (NAV() === 'dock') { H.classList.add('ix-scrolling'); clearTimeout(scrollT); scrollT = setTimeout(function () { H.classList.remove('ix-scrolling'); }, 240); }   // (1.71.0) only the dock shrinks
    if (NAV() !== 'top') return;
    if (y < 8) barHidden(false);
    else if (y - prev > 6 && y > 60) barHidden(true);
    else if (y - prev < -4) barHidden(false);
  }, { capture: true, passive: true });
  document.addEventListener('focusin', function (e) { var bar = document.getElementById('ix-bar'); if (bar && bar.contains(e.target)) barHidden(false); });
  document.addEventListener('mousemove', function (e) { if (e.clientY < 10 && H.classList.contains('ix-hide')) barHidden(false); }, { passive: true });

  /* ---------- 5. small popup menu (Edit) ---------- */
  var popEl = null, popAnchor = null, popPage = false, popY = 0, popNth = 0;
  function closePop() { if (popEl) { popEl.remove(); popEl = null; } if (popPage && popAnchor) popAnchor.setAttribute('aria-expanded', 'false'); popAnchor = null; popPage = false; }
  /* (1.89.3) opts.page: a menu that belongs to a button of the page (HUB.menu). It closes when the page scrolls, and the keyboard is back on its
     button when it closes. The arrow keys move in every menu. */
  function popKeys(e) {
    var all = [].slice.call(popEl.querySelectorAll('button')), i = all.indexOf(document.activeElement), k = e.key;
    var to = k === 'ArrowDown' ? (i + 1) % all.length : k === 'ArrowUp' ? (i < 1 ? all.length : i) - 1 : k === 'Home' ? 0 : k === 'End' ? all.length - 1 : -1;
    if (to >= 0) { e.preventDefault(); all[to].focus(); return; }
    if (k === 'Escape' && popPage) { e.stopPropagation(); popBack(); }
  }
  /* (1.89.4) a page can redraw while its menu is open (a save that just finished): the focus then goes to the new copy of the same button */
  function popSame(a) { var l = a.getAttribute('aria-label'); return l ? [].filter.call(document.querySelectorAll('button[aria-label]'), function (b) { return b.getAttribute('aria-label') === l; }) : []; }
  function popBack() { var a = popAnchor, n = popNth; closePop(); if (a && !a.isConnected) a = popSame(a)[n]; if (a) a.focus({ preventScroll: true }); }
  function popMenu(anchor, items, opts) {
    var again = popAnchor === anchor; closePop(); if (again) return;
    popAnchor = anchor; popPage = !!(opts && opts.page); popY = scrollY;
    if (popPage) { anchor.setAttribute('aria-expanded', 'true'); popNth = Math.max(0, popSame(anchor).indexOf(anchor)); }
    popEl = document.createElement('div'); popEl.id = 'ix-pop'; popEl.setAttribute('role', 'menu');
    popEl.innerHTML = items.map(function (it, i) {
      return it.sep ? '<hr>' : '<button type="button" role="menuitem" data-i="' + i + '"' + (it.focus ? ' data-first' : '') + (it.danger ? ' class="danger"' : it.accent ? ' class="accent"' : '') + '>' +
        (it.pageIcon ? '<svg viewBox="0 0 24 24" aria-hidden="true" style="color:' + pageColor(it.pageIcon) + '">' + PAGE_TILE[it.pageIcon][1] + '</svg>' : it.icon ? (it.tint ? svg(it.icon).replace('<svg ', '<svg style="color:' + it.tint + '" ') : svg(it.icon)) : '<span class="ix-gap"></span>') + '<span class="ix-pl">' + esc(it.label) + '</span>' +
        (it.note ? '<small' + (it.warn ? ' class="warn"' : '') + '>' + esc(it.note) + '</small>' : '') + '</button>';
    }).join('');
    document.body.appendChild(popEl);
    var r = anchor.getBoundingClientRect(), w = popEl.offsetWidth, h = popEl.offsetHeight;
    // the rail's menus open beside it; everything else opens below its button, or above it when the button sits low on the screen
    var sideMode = !(opts && opts.corner) && NAV() === 'side' && !phone() && !!anchor.closest('#ix-bar');
    var top = r.top > innerHeight / 2 ? r.top - h - 8 : r.bottom + 8;
    if (sideMode) top = Math.min(r.top, innerHeight - h - 8);
    var left = sideMode ? anchor.closest('#ix-bar').getBoundingClientRect().right + 8 : r.right - w;
    popEl.style.top = Math.max(8, Math.min(top, innerHeight - h - 8)) + 'px';
    popEl.style.left = Math.max(8, Math.min(left, innerWidth - w - 8)) + 'px';
    popEl.onclick = function (e) {
      var b = e.target.closest('button[data-i]'); if (!b) return;
      var it = items[+b.dataset.i]; if (popPage) popBack(); else closePop();
      if (it && it.run) { if (!/…$/.test(it.label) && it.label !== tr('Back')) closePanels(); it.run(); }
    };
    popEl.onkeydown = popKeys;
    var f = popEl.querySelector('[data-first]') || popEl.querySelector('button'); if (f) f.focus({ preventScroll: true });
  }
  window.addEventListener('scroll', function () { if (popPage && Math.abs(scrollY - popY) > 24) closePop(); }, { passive: true });
  document.addEventListener('mousedown', function (e) { if (popEl && !popEl.contains(e.target) && !(popAnchor && popAnchor.contains(e.target))) closePop(); }, true);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closePop(); });
  window.addEventListener('resize', closePop);

  /* ---------- 6. theme: one switch for every page, with a smooth cross-fade ---------- */
  /* preview = show the theme without remembering it (Settings previews; closing Settings puts your own theme back) */
  function applyTheme(t, preview) {
    if (!preview) { ls.set('hub-theme', t); syncThemeKeys(t); }
    H.setAttribute('data-theme', t);
    document.dispatchEvent(new CustomEvent('hub:theme', { detail: t }));   // pages that recolour themselves listen to this
    var m = document.querySelector('meta[name="theme-color"]'); if (m && APP !== 'tools') m.setAttribute('content', t === 'light' ? '#f6f5f1' : '#000000');
    drawBar();
  }
  /* (1.77.2) like Magic UI's Animated Theme Toggler: the new theme grows as a circle from the button you pressed (from the middle without one) */
  function setTheme(t, from) {
    if (t !== 'light') t = 'dark';
    if (H.getAttribute('data-theme') === t && ls.get('hub-theme') === t) return;
    if (reduced()) return applyTheme(t);
    if (document.startViewTransition) {
      var r = from && from.getBoundingClientRect ? from.getBoundingClientRect() : null,
          x = r ? r.left + r.width / 2 : innerWidth / 2, y = r ? r.top + r.height / 2 : innerHeight / 2,
          rad = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
      H.classList.add('ix-vt', 'ix-circ');
      var vt = document.startViewTransition(function () { applyTheme(t); });
      var done = function () { H.classList.remove('ix-vt', 'ix-circ'); };
      vt.ready.then(function () {
        H.animate({ clipPath: ['circle(0px at ' + x + 'px ' + y + 'px)', 'circle(' + rad + 'px at ' + x + 'px ' + y + 'px)'] }, { duration: 550, easing: 'cubic-bezier(.4,0,.2,1)', pseudoElement: '::view-transition-new(root)' });
      }).catch(function () {});
      vt.finished.then(done, done);
    } else {
      H.classList.add('ix-fade'); applyTheme(t);
      setTimeout(function () { H.classList.remove('ix-fade'); }, 450);
    }
  }
  function resolveTheme(t) { return t === 'auto' ? (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark') : (t === 'light' ? 'light' : 'dark'); }
  function previewTheme(t) { t = resolveTheme(t); if (H.getAttribute('data-theme') !== t) applyTheme(t, true); }
  /* this browser's own theme: what it last chose, else the site default */
  function myTheme() { var t = ls.get('hub-theme'); return t === 'light' || t === 'dark' ? t : resolveTheme(S.theme); }
  function restoreTheme() { var t = myTheme(); if (H.getAttribute('data-theme') !== t) applyTheme(t, true); }
  function storeTheme(t) { t = resolveTheme(t); ls.set('hub-theme', t); syncThemeKeys(t); }
  // another tab changed the theme
  window.addEventListener('storage', function (e) { if (e.key === 'hub-theme' && e.newValue && e.newValue !== H.getAttribute('data-theme')) applyTheme(e.newValue === 'light' ? 'light' : 'dark'); });

  /* ---------- (1.82.1) First-use tips: one small note per visit, next to the thing it explains, for the person who runs the site.
     "Got It" remembers it on this device; "Skip Tips" turns them all off. Features in Settings brings them back (all, or one page's).
     Browsers driven by a script (navigator.webdriver) never get tips, so tests and screenshots stay clean. ---------- */
  var TIPS = [
    { id: 'search', page: '*', sel: '#ix-bar [data-ix="search"]', title: 'Search Everything', text: 'Press / or Ctrl + K on any page to search Links, Info, Tasks and Tools at once.' },
    { id: 'edit', page: '*', sel: '#ix-bar [data-ix="edit"]', title: 'Edit This Page', text: 'Press the pencil to change this page. Its own tools appear in a bar at the bottom.' },
    { id: 'theme', page: '*', sel: '#ix-bar [data-ix="theme"]', title: 'Light or Dark', text: 'Switch between Light and Dark here. Settings, Appearance holds colors, glass and sizes.' },
    { id: 'home-place', page: 'home', sel: '#wFree .wcard, #wCards .wcard, #clock', title: 'Put Widgets Anywhere', text: 'On a computer, drag a card to any place on the page, drag the little corner to resize it, and drag the clock by its handle. Alt with an arrow key moves it a step.' },
    { id: 'home-edit', page: 'home', sel: '#editBtn, #ix-bar [data-ix="edit"]', title: 'Press E to Edit', text: 'The E key opens Edit on Home: widgets, background and the look of the cards.' },
    { id: 'links-tabs', page: 'links', sel: '#tabs', title: 'Tabs and Categories', text: 'Links live in tabs. Open the pencil menu to add tabs, import bookmarks, fetch icons and change colors.' },
    { id: 'backup', page: '*', sel: '#ix-bar [data-ix="backup"]', title: 'Backup and Import', text: 'Make a copy of your whole site here, or bring in bookmarks and files from elsewhere. A copy is also kept just before every update, so Go Back works.' },
    { id: 'menu', page: '*', sel: '#ix-bar [data-ix="menu"], #ix-bar [data-ix="sheet"]', title: 'Settings and Help', text: 'Settings, Features, Health and Logs live here. Features shows what each page can do, and brings these tips back.' },
    { id: 'filters', page: '*', sel: '#ix-bar [data-ix="filters"]', title: 'Search Options', text: 'Choose where the search looks, so Links, Info, Tasks and Tools do not all answer at once.' },
    { id: 'home-widgets', page: 'home', sel: '#wFree .wcard, #wCards .wcard, #wDock .wdb', title: 'Open a Widget', text: 'Click a card to open its panel: tasks, calendar, a note, recent tools and more. Edit, then Widgets, chooses which show and how they look.' },
    { id: 'home-bg', page: 'home', sel: '#nextBg', title: 'A New Background', text: 'Press this for the next photo. Each photo keeps its credit in the corner. On a phone, pull down from the top.' },
    { id: 'home-layouts', page: 'home', sel: '#clock', title: 'Save a Layout', text: 'Once you like where things sit, Edit, Widgets, Saved Layouts keeps it under a name, like Work, so you can switch back and forth.' },
    { id: 'links-search', page: 'links', sel: '#q', title: 'Find a Link Fast', text: 'Type to filter every tab at once. Press Esc to clear. Links you open most show above the page as Most Used.' },
    { id: 'links-private', page: 'links', sel: '#tabs', title: 'Locked Tabs', text: 'A tab can be encrypted with your own passphrase. The key is made in your browser and never reaches the server.' },
    { id: 'info-search', page: 'info', sel: '#q', title: 'Search Your Notes', text: 'The search reads the text inside your notes, not only their titles.' },
    { id: 'info-tabs', page: 'info', sel: '#tabs', title: 'Tabs Hold Notes', text: 'Each tab holds one to twelve boxes, or one long document with an outline. Closed tabs can be brought back.' },
    { id: 'cards-filter', page: 'cards', sel: '#fq, #filters', title: 'Filter Your Cards', text: 'Type to filter, or use the buttons to show only some kinds. Cards can be locked with a password.' },
    { id: 'cards-lock', page: 'cards', sel: '#lockBtn', title: 'Lock Your Cards', text: 'Lock Cards with its own password. Locked data is handled in your browser only.' },
    { id: 'tasks-add', page: 'tasks', sel: '#qadd, #add', title: 'Add a Task Quickly', text: 'Type a task and press Enter. Plain words like “tomorrow” or “friday” set the date for you.' },
    { id: 'tasks-views', page: 'tasks', sel: '#stats [data-view=cal]', title: 'List, Calendar and More', text: 'Switch between the list, the calendar and the charts. You can export as CSV or a calendar file.' },
    { id: 'files-up', page: 'files', sel: '#ix-bar [data-ix="edit"], #app, main', title: 'Your Files, Your Server', text: 'Upload by dragging files onto the page. A file can be shared with a link, and locked shares are encrypted in your browser.' },
    { id: 'tools-search', page: 'tools', sel: '#root', title: 'Tools That Run Here', text: 'Everything in Tools runs in your browser. Nothing you type or drop in is sent anywhere. Press / to search them.' },
    { id: 'info-boxes', page: 'info', sel: '#ix-bar [data-ix="edit"]', title: 'Boxes You Can Arrange', text: 'Each tab holds up to 12 boxes. Edit the page to size and place them, or write the tab as one document.' }
  ];
  var tipState = function () { var s = null; try { s = JSON.parse(ls.get('ix-tips') || 'null'); } catch (e) { s = null; } return s && Array.isArray(s.seen) ? s : { seen: [], off: 0 }; };
  var tipSave = function (s) { ls.set('ix-tips', JSON.stringify(s)); };
  var tipsApi = {
    pages: ['home', 'links', 'info', 'cards', 'tasks', 'files', 'tools'],
    isOff: function () { return !!tipState().off; },
    setOff: function (v) { var s = tipState(); s.off = v ? 1 : 0; tipSave(s); },
    reset: function (page) { var s = tipState(); s.off = 0; s.seen = page ? s.seen.filter(function (id) { return !TIPS.some(function (t) { return t.id === id && (t.page === page || t.page === '*'); }); }) : []; tipSave(s); },
    has: function (page) { return TIPS.some(function (t) { return t.page === page; }); }
  };
  function firstTipHide(mark) {
    var el = document.getElementById('ix-ftip'); if (!el) return;
    if (mark) { var s = tipState(); if (s.seen.indexOf(el.dataset.tip) < 0) s.seen.push(el.dataset.tip); tipSave(s); }
    el.remove();
  }
  function firstTipShow() {
    if (!S.admin || navigator.webdriver || tipState().off || document.getElementById('ix-ftip') || document.querySelector('dialog[open], body.editing')) return;
    var seen = tipState().seen, pick = null, target = null;
    TIPS.some(function (t) {
      if ((t.page !== '*' && t.page !== APP) || seen.indexOf(t.id) >= 0) return false;
      var e = Array.prototype.slice.call(document.querySelectorAll(t.sel)).filter(function (x) { var r = x.getBoundingClientRect(); return r.width > 0 && r.height > 0; })[0];
      if (!e) return false; pick = t; target = e; return true;
    });
    if (!pick) return;
    langMore('help');
    var el = document.createElement('div'); el.id = 'ix-ftip'; el.dataset.tip = pick.id; el.setAttribute('role', 'status');
    el.innerHTML = '<i class="ftl"></i><b></b><p></p><div class="ix-ftip-a"><button type="button" class="ix-btn pri" data-ix-tip="ok">' + esc(tr('Got It')) + '</button><button type="button" class="ix-btn" data-ix-tip="off">' + esc(tr('Skip Tips')) + '</button></div>';
    el.querySelector('.ftl').textContent = tr('Quick Tip'); el.querySelector('b').textContent = tr(pick.title); el.querySelector('p').textContent = tr(pick.text);
    el.addEventListener('click', function (e) { var b = e.target.closest ? e.target.closest('[data-ix-tip]') : null; if (!b) return; if (b.dataset.ixTip === 'off') tipsApi.setOff(true); firstTipHide(true); });
    document.body.appendChild(el);
    var r = target.getBoundingClientRect(), w = el.offsetWidth, h = el.offsetHeight, below = r.bottom + 12 + h < innerHeight;
    var lx = Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2));
    el.style.left = lx + 'px'; el.style.setProperty('--ix-ax', Math.round(Math.max(22, Math.min(w - 22, r.left + r.width / 2 - lx))) + 'px'); el.className = below ? 'below' : 'above';   // the pointer shows which thing it explains
    el.style.top = Math.max(8, below ? r.bottom + 12 : r.top - 12 - h) + 'px';
  }
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && document.getElementById('ix-ftip')) firstTipHide(true); });
  setTimeout(firstTipShow, 2600);
  document.addEventListener('hub:login', function () { setTimeout(firstTipShow, 1500); });
  /* ---------- (1.82.5) Hover hints: a short plain sentence on a setting, a field or a button, drawn in the tooltip bubble with a pointer to the thing.
     Added by id after the page and its dialogs are built (a row gets the hint, so pointing anywhere on it works). Off, or slower or faster, in
     Settings, Features, Hover Hints (kept on this device). Touch screens have no hover, so they get none. ---------- */
  var HINTS = {
    /* Home: Settings */
    sTitle: 'The name in the browser tab and in the bookmark list.',
    sPrivate: 'When on, only you can see this page. Visitors get a login screen first.',
    sHomeBar: 'Shows the menu bar on Home. Turn it off for a plain page: a small corner button still opens the same menu.',
    sEditBar: 'Icons Only is smaller, and each name shows when you point at it. Icons and Text writes the name under every tool.',
    /* Home: Widgets */
    wShow: 'Shows or hides the cards and the dock. Nothing is deleted: your cards and notes come back when you turn it on.',
    wStyle: 'Glass Dock keeps a few small chips under the clock, and the dock opens each card. Glance and Expand puts small cards along the bottom; click one to open it.',
    wClock: 'The big time, date and greeting. Visitors see it even when the cards are hidden.',
    wClockPos: 'Where the clock sits. On a computer you can also drag it, or press M and move it with the arrow keys.',
    wCardsPos: 'Where the dock of cards sits. Drag a card on a computer to put it anywhere.',
    wResetLayout: 'Puts the clock and the cards back where they started. Undo is offered.',
    wLayName: 'Type a name, like Work, then press Save. Choose it later to switch the whole layout back.',
    wLaySave: 'Keeps the clock, the card places, the sizes and the look under this name. You can keep six.',
    wTint: 'How see-through the cards are, from clear glass to solid.',
    wCorner: 'How round the corners of the cards are.',
    wAccent: 'The colour of highlights, buttons and the lines on the cards.',
    wCardSel: 'Pick one card, then give only that card its own colour.',
    wCardAcc: 'The colour for the card you picked. Reset takes it back to the accent colour.',
    wCdName: 'What you are counting down to, like Holiday.',
    wCdDate: 'The day it happens. The card shows the days left.',
    wNote: 'A note on the page. It is saved on the server like the rest of Home.',
    wZones: 'Cities for the World Clock card, one per line, like Europe/London.',
    /* Links: Settings */
    sWebIcons: 'Off by default. If you turn it on, link icons come from Google, so Google learns which sites you save.',
    sVisits: 'Counts clicks on each link. Visitors are counted too, but only you see the numbers.',
    sStyle: 'How the page looks: a close list, cards with bigger icons, or app icons like on a phone.',
    sHost: 'Shows the address with each link, so you can tell similar links apart.',
    sMost: 'A strip of your most opened links above the page. It does not need the counts to be shown.',
    sMostN: 'Six is usual. Fewer show until you have opened that many different links.',
    sTextBtn: 'Adds a button in the edit bar for the text sizes.',
    versionsBtn: 'Earlier saved copies of this page. Pick one to go back.',
    exportBtn: 'Downloads your links as a file you can keep or open in another browser.',
    importBtn: 'Adds links from a file you exported before. Nothing is lost: it is added to what you have.',
    importBmBtn: 'Brings in bookmarks from your browser (a bookmarks file).',
    iconsBtn: 'Looks up icons for links that have none. It contacts the icon service, and only when you press this.',
    colorsBtn: 'Choose the colours of the page, in dark and light.',
    textBtn: 'Choose the text sizes of the page.',
    /* Info */
    gin: 'The name in the browser tab and in the bookmark list.',
    spriv: 'Visitors get a login screen instead of this page.',
    setsizes: 'Choose the text sizes for this page.',
    /* Cards */
    tcols: 'Which columns the Excel and PDF exports have, and in what order.',
    tonlyme: 'Visitors must log in first. They see nothing of this page.',
    fq: 'Type part of a name, a bank or a number. Press Esc to clear it.',
    sortSel: 'Changes the order of the cards. It does not change the cards.',
    lockBtn: 'Locks the cards with their own password. The password never leaves your browser.',
    /* Tasks */
    's-soon': 'How many days ahead a task counts as Due Soon. A task’s own Remind Me comes first.',
    's-start': 'The page that opens first when you open Tasks.',
    's-week': 'The day the calendar week starts on.',
    's-onlyme': 'Visitors must log in first. They see nothing of this page.',
    qadd: 'Type a task and press Enter. Words like “tomorrow”, “9.30pm” or “every Friday” are understood.',
    xcsv: 'Downloads your tasks as a spreadsheet file.',
    xics: 'Downloads your due dates as a calendar file.',
    /* Files */
    newb: 'Uploads files or a folder, or makes a new folder here.',
    stbtn: 'How much space your files use on the server.',
    sort: 'Changes the order of the list. It does not move files.',
    up: 'Pick files from this device. You can also drag them onto the page.',
    mk: 'Makes a new folder here.',
    /* (1.82.9) More hints, for first-time visitors: each says what the setting does in plain words */
    bgMotion: 'Slowly zooms the photo so the page feels alive. Turn it off if it distracts you.',
    bgDim: 'Darkens the picture so the clock and cards are easy to read. Raise it for bright photos.',
    bgRotate: 'How often the background changes. On Refresh picks a new one each time you open Home.',
    bgQuery: 'Words that decide which photos you get, like mountains or ocean. Separate them with commas.',
    bgChance: 'How often one of your own uploaded pictures is chosen instead of an online photo.',
    bgVideo: 'How often a video is shown instead of a still photo.',
    addCustom: 'Adds another photo website. Most people never need this.',
    lTitleFetch: 'Reads the page name from the web address for you. It contacts that website, and only when you press this.',
    lIconFetch: 'Finds the small icon of this website. It asks the icon service, and only when you press this.',
    bxpin: 'Keeps this box at the top of the page, above the others.',
    bxrem: 'Pick a day to be reminded. Today on Home shows the box when that day comes.',
    bxhc: 'The color of this box. Use Default goes back to the color of the page.',
    sortBtn: 'Switch between your own order and the boxes you changed most recently.',
    fmore: 'Narrow the list by bank, network or type, and sort it.',
    fclear: 'Removes every filter so all the cards show again.',
    's-range': 'Which tasks show when you open the page. Where I Left Off remembers your last choice.',
    's-sort': 'The order tasks are listed in when the page opens. Where I Left Off remembers your last choice.',
    's-dates': 'How dates are written, like 16 Oct 2026 or Oct 16, 2026.',
    's-cur': 'The currency shown for a task that has a price but no currency of its own.',
    fgroup: 'Puts the tasks under headings, like Today and This Week, or by month, year or category.',
    'e-remind': 'When to remind you before the due date. Page Default uses the choice in Tasks settings.',
    'e-rep': 'How often the task comes back. Doesn’t Repeat keeps it a one-time task.',
    'e-on': 'For monthly or yearly tasks: the same date each time, the last day of the month, or a weekday like the 2nd Tuesday.',
    q: 'Type to search this page. Press / to jump here from anywhere.',
    /* Everywhere */
    themeBtn: 'Switches between Light and Dark.',
    editBtn: 'Opens the tools to change this page. Press Done when you finish.',
    settingsBtn: 'Settings for this page, like its title and its look.',
    logoutBtn: 'Logs you out on this device. Your other devices stay logged in.',
    doneBtn: 'Saves your changes and closes the edit tools.'
  };
  /* hints whose card also shows what the setting is now (On now, Off now, Now: the choice): the ones where the answer changes what the person sees */
  var HINT_STATE = ['sPrivate', 'sHomeBar', 'wShow', 'wClock', 'sWebIcons', 'sVisits', 'sHost', 'sMost', 'tonlyme', 's-onlyme', 'spriv', 'sStyle', 'sortSel', 'wStyle'];
  /* how a hint card looks: warn = a caution (outside services, links that expose things), tip = a way to try it; keys = the key to press */
  var HINT_KIND = { sWebIcons: 'warn', iconsBtn: 'warn', lTitleFetch: 'warn', lIconFetch: 'warn', qadd: 'tip', fq: 'tip', bgQuery: 'tip', wLayName: 'tip' };
  var HINT_KEY = { qadd: 'Enter', fq: 'Esc', wClockPos: 'M', q: '/' };
  var HINT_SLOW = { fast: 120, normal: 450, slow: 900 };
  function hintPref() { try { return JSON.parse(localStorage.getItem('ix-hints') || '{}') || {}; } catch (e) { return {}; } }
  function hintSave(o) { try { localStorage.setItem('ix-hints', JSON.stringify(o)); } catch (e) { /* private window */ } }
  function hintsOn() { return !hintPref().off && !(window.matchMedia && matchMedia('(hover:none)').matches); }
  function hintDelay() { return HINT_SLOW[hintPref().delay] || HINT_SLOW.normal; }
  function hintApply() {
    Object.keys(HINTS).forEach(function (id) {
      var el = document.getElementById(id);
      if (!el) return;
      var row = el.closest('.ix-srow, .ix-rcw, .g-row') || el;
      if (row.hasAttribute('data-hint') || (row.hasAttribute('data-tip') && row === el)) return;
      row.setAttribute('data-hint', HINTS[id]);
      if (HINT_STATE.indexOf(id) >= 0) row.setAttribute('data-hint-state', '1');
      if (HINT_KIND[id]) row.setAttribute('data-hint-kind', HINT_KIND[id]);
      if (HINT_KEY[id]) row.setAttribute('data-hint-key', HINT_KEY[id]);
    });
  }
  var hintsApi = {
    isOn: function () { return !hintPref().off; },
    setOn: function (v) { var o = hintPref(); o.off = v ? 0 : 1; hintSave(o); tipShow(null); },
    delay: function () { return hintPref().delay || 'normal'; },
    setDelay: function (d) { var o = hintPref(); o.delay = HINT_SLOW[d] ? d : 'normal'; hintSave(o); }
  };
  var hintT = 0;
  function hintLater() { clearTimeout(hintT); hintT = setTimeout(function () { hintApply(); }, 250); }
  document.addEventListener('DOMContentLoaded', function () { hintApply(); try { new MutationObserver(hintLater).observe(document.body, { childList: true, subtree: true }); } catch (e) { /* no observer: hints stay as first applied */ } });
  if (document.readyState !== 'loading') { hintApply(); hintLater(); }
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

  /* ---------- 7a. keyboard shortcuts (1.61.0) ----------
     ? shows them. G then a letter goes to a page (G H Home, G L Links ...); E starts editing the page. Search keeps / and Ctrl+K.
     They never fire while you type in a field or while a window is open, and never with Ctrl, Alt or Cmd held. */
  var GOKEY = { home: 'h', links: 'l', info: 'i', cards: 'c', tasks: 't', files: 'f', tools: 'o' };
  var PAGEKEYS = {
    home: [['E', 'Edit this page']], links: [['1 to 9', 'Open that tab'], ['/', 'Search the bookmarks'], ['Alt ↑ ↓', 'Move a link while editing']], tasks: [['N', 'New task'], ['F', 'Search tasks'], ['C', 'Switch between List and Calendar']],
    files: [['/', 'Search your files']], cards: [['/', 'Search the cards']]
  };
  var chordT = 0;
  function goKeys() {
    var l = pages().filter(function (p) { return GOKEY[p[0]]; }).map(function (p) { return [GOKEY[p[0]], p[1], p[2]]; });
    if (S.admin) l.push(['s', tr('Settings'), ROOT + 'web/settings/']);
    return l;
  }
  function chordEnd() { clearTimeout(chordT); chordT = 0; var h = document.getElementById('ix-chord'); if (h) h.remove(); }
  function showKeys() {
    var go = goKeys(), row = function (k, t) { return '<div class="ix-krow"><span>' + esc(t) + '</span><span class="ix-kk">' + k + '</span></div>'; };
    var kbd = function (a) { return a.split(' ').map(function (x) { return x === 'then' ? ' ' + tr('then') + ' ' : '<kbd>' + esc(x) + '</kbd>'; }).join(''); };
    openDlg('<div class="ix-ico">' + svg(ICON.keyboard) + '</div><h2>' + tr('Keyboard Shortcuts') + '</h2>' +
      '<div class="ix-keys" tabindex="0" role="region" aria-label="' + tr('Keyboard Shortcuts') + '"><h3>' + tr('Anywhere') + '</h3>' + row(kbd('/') + ' ' + tr('or') + ' ' + kbd('Ctrl + K'), tr('Search, or jump to a page or action')) + row(kbd('?'), tr('Show this list')) + row(kbd('Esc'), tr('Close a window')) +
      (S.admin ? row(kbd('E'), tr('Edit this page (or open the gear menu)')) : '') + (SWIPE_APPS.indexOf(APP) >= 0 ? row(kbd('[') + ' ' + tr('and') + ' ' + kbd(']'), tr('The page before or after (like a swipe on a phone)')) : '') +
      '<h3>' + tr('Go to a Page') + '</h3>' + go.map(function (g) { return row(kbd('G') + ' ' + tr('then') + ' ' + kbd(g[0].toUpperCase()), g[1]); }).join('') +
      (PAGEKEYS[APP] ? '<h3>' + tr('On This Page') + '</h3>' + PAGEKEYS[APP].filter(function (k) { return APP !== 'home' || S.admin; }).map(function (k) { return row(k[0] === '1 to 9' ? '<kbd>1</kbd>–<kbd>9</kbd>' : kbd(k[0]), tr(k[1])); }).join('') : '') + '</div>' +
      '<div class="ix-acts"><button type="button" class="ix-btn pri" id="ix-kclose" autofocus>' + tr('Close') + '</button></div>');
    var c = document.getElementById('ix-kclose'); if (c) c.onclick = function () { closeDlg(); };
  }
  document.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented || e.isComposing) return;
    var ae = document.activeElement || {};
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName || '') || ae.isContentEditable || document.querySelector('dialog[open]') || (dlg && dlg.classList.contains('open'))) { if (chordT) chordEnd(); return; }
    var k = e.key;
    if (chordT) {   // G was pressed a moment ago: this key says where
      var t = goKeys().filter(function (g) { return g[0] === String(k).toLowerCase(); })[0];
      chordEnd();
      if (t) { e.preventDefault(); e.stopPropagation(); location.href = t[2]; } else if (k === 'Escape') e.stopPropagation();
      return;
    }
    if (k === '?') { e.preventDefault(); e.stopPropagation(); showKeys(); return; }
    if (k === 'g' || k === 'G') {
      e.preventDefault(); e.stopPropagation(); chordEnd(); chordT = setTimeout(chordEnd, 1600);
      var el = document.createElement('div'); el.id = 'ix-chord'; el.setAttribute('role', 'status');
      el.innerHTML = tr('Go to:') + ' ' + goKeys().map(function (g) { return '<kbd>' + esc(g[0].toUpperCase()) + '</kbd> ' + esc(g[1]); }).join(' · ');
      document.body.appendChild(el); return;
    }
    if ((k === '[' || k === ']') && SWIPE_APPS.indexOf(APP) >= 0 && !e.ctrlKey && !e.metaKey && !e.altKey) { if (swipePage(k === ']' ? 1 : -1)) { e.preventDefault(); return; } }   // (1.72.0) like a swipe
    if ((k === 'e' || k === 'E') && APP !== 'home' && S.admin) { var tg = document.querySelector('[data-hub=toggle]'); if (tg) { e.preventDefault(); e.stopPropagation(); tg.click(); } }
  }, true);

  /* ---------- 7b. the site logo is the tab icon of every page ----------
     Pages set their own icons while loading; this puts the logo from Settings > General (or Homebase Hub's own) back, whenever one changes it. */
  function applyFavicon() {
    if (!document.head) return;
    var href = S.logo ? ROOT + S.logo : CORE + 'assets/brand/favicon-64.png';
    // a page without a tab icon of its own (an iPhone icon alone does not count) gets one, so the browser never shows a blank globe
    if (!document.head.querySelector('link[rel~="icon"]')) { var l = document.createElement('link'); l.rel = 'icon'; document.head.appendChild(l); }
    var links = document.head.querySelectorAll('link[rel~="icon"],link[rel="apple-touch-icon"]');
    [].forEach.call(links, function (l) {
      if (l.getAttribute('href') === href) return;
      l.setAttribute('href', href); l.removeAttribute('type'); l.removeAttribute('sizes');
    });
  }
  function watchFavicon() {
    applyFavicon();
    new MutationObserver(applyFavicon).observe(document.head, { childList: true, subtree: true, attributes: true, attributeFilter: ['href'] });
  }

  /* ---------- 8. dialogs ---------- */
  var dlg;
  function openDlg(html, wide) {
    if (window.__ixShell) window.__ixShell.beforeClose = null;   // a new dialog starts without the previous one's close guard
    if (!dlg) {
      dlg = document.createElement('div'); dlg.id = 'ix-dlg'; dlg.setAttribute('role', 'dialog'); dlg.setAttribute('aria-modal', 'true');
      document.body.appendChild(dlg);
      dlg.addEventListener('mousedown', function (e) { if (e.target === dlg) closeDlg(); });
    }
    if (dlg._shut) { clearTimeout(dlg._shut); dlg._shut = 0; }   // a dialog closing right now is replaced, never wiped later
    dlg.classList.remove('closing');
    dlg.innerHTML = '<div class="ix-box' + (wide ? ' wide' : '') + '">' + html + '</div>';
    dlg.classList.add('open');
    var f = dlg.querySelector('[autofocus]') || dlg.querySelector('input,button'); if (f) setTimeout(function () { f.focus(); }, 30);
    return dlg;
  }
  function closeDlg(force) {
    var K = window.__ixShell;   // Settings can hold the close while it has unsaved changes (shell-admin.js)
    if (!force && K && K.beforeClose && K.beforeClose() === false) return;
    if (K) K.beforeClose = null;
    if (dlg && dlg.classList.contains('open') && !dlg._shut) {   // fades out, then empties
      dlg.classList.add('closing');
      dlg._shut = setTimeout(function () { dlg._shut = 0; dlg.classList.remove('open', 'closing'); dlg.innerHTML = ''; }, matchMedia('(prefers-reduced-motion:reduce)').matches ? 0 : 150);
    }
    if (loginWait) { loginWait.reject(); loginWait = null; }
  }
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && dlg && dlg.classList.contains('open')) { e.stopPropagation(); closeDlg(); } }, true);
  var $ = function (s) { return dlg.querySelector(s); };

  /* ---------- 9. login ---------- */
  var loginWait = null;
  function login(reason) {
    if (S.admin) return Promise.resolve();
    if (S.admin === undefined) return refresh().then(function () { return S.admin ? undefined : S.admin === undefined ? loginBox(reason) : login(reason); });   // not known yet: ask the server first
    return loginBox(reason);
  }
  /* The two windows that ask for the site's password (Log In, and Welcome on a new site): the logo and a line on top, and a field that can show what is typed. */
  function lHead(html) { return '<div class="ix-lhead"><img class="ix-llogo" alt="" src="' + esc(S.logo ? ROOT + S.logo : CORE + 'assets/brand/logo-192.png') + '">' + html + '</div>'; }
  function pwField(kind) {
    return '<div class="ix-pwrap"><input type="password" id="ix-pw" autocomplete="' + kind + '" autofocus>' +
      '<button type="button" class="ix-eye" id="ix-eye" aria-label="' + tr('Show Password') + '" aria-pressed="false" title="' + tr('Show Password') + '">' + svg(ICON.eye) + '</button></div>';
  }
  function eyeOn() {
    $('#ix-eye').onclick = function () {
      var on = $('#ix-pw').type === 'password';
      $('#ix-pw').type = on ? 'text' : 'password'; this.innerHTML = svg(on ? ICON.eyeoff : ICON.eye); this.classList.remove('ix-blink'); void this.offsetWidth; this.classList.add('ix-blink');
      this.setAttribute('aria-pressed', String(on)); this.setAttribute('aria-label', tr(on ? 'Hide Password' : 'Show Password')); this.title = this.getAttribute('aria-label');
      $('#ix-pw').focus();
    };
  }
  /* the server's answers with a number in them, as whole sentences with a place for it */
  function loginWhy(err) {
    var m;
    if ((m = /^Wrong password\. (\d+) tr(y|ies) left before logins pause\.$/.exec(err))) return tr('Wrong password. {n} try left before logins pause.|Wrong password. {n} tries left before logins pause.', { n: +m[1] });
    if ((m = /^Too many wrong tries\. Try again in (\d+) minutes\.$/.exec(err))) return tr('Too many wrong tries. Try again in {n} minute.|Too many wrong tries. Try again in {n} minutes.', { n: +m[1] });
    return tr(err || 'Could not log in.');
  }
  function loginBox(reason) {
    return new Promise(function (res, rej) {
      if (loginWait) loginWait.reject();
      loginWait = { resolve: res, reject: rej };
      if (S.setup) return setupForm();
      /* 1.53.8: the site's logo and name, a password that can be shown, one wide Log In button. Trust This Browser starts off. */
      openDlg(lHead('<h2>' + tr('Log In to {site}', { site: esc(S.siteName || 'Homebase Hub') }) + '</h2><p>' + esc(tr(reason || 'Your website password opens editing and your private pages.')) + '</p>') +
        '<form id="ix-lf"><label for="ix-pw">' + tr('Password') + '</label>' + pwField('current-password') +
        '<div id="ix-2s" hidden><label for="ix-code">' + tr('Code from Your Authenticator App') + '</label><input type="text" id="ix-code" inputmode="numeric" autocomplete="one-time-code" placeholder="' + tr('123456 or a recovery code') + '">' +
          '<label class="ix-chk"><input type="checkbox" id="ix-ltrust"> ' + tr('Trust this browser for 30 days (no code here next time)') + '</label></div>' +
        '<p class="ix-err" id="ix-le" role="alert"></p><button class="ix-btn pri ix-wide" id="ix-lg">' + tr('Log In') + '</button>' +
        (S.passkeys && window.PublicKeyCredential && window.isSecureContext ? '<div class="ix-lor" aria-hidden="true">' + tr('or') + '</div><button type="button" class="ix-btn ix-wide" id="ix-pk">' + svg(ICON.key) + ' ' + tr('Log In with a Passkey') + '</button>' : '') +
        '<button type="button" class="ix-btn ix-quiet" data-ix="close">' + tr('Cancel') + '</button></form>');
      dlg.querySelector('.ix-box').classList.add('ix-login');
      eyeOn();
      if ($('#ix-pk')) $('#ix-pk').onclick = function () {
        var pb = this; pb.disabled = true; $('#ix-le').textContent = '';
        passkeyLogin().then(function (j) {
          pb.disabled = false;
          if (j && j.ok) return loggedIn();
          $('#ix-le').textContent = tr((j && j.error) || 'The passkey was not accepted.');
        }).catch(function (x) { pb.disabled = false; $('#ix-le').textContent = tr(x && x.name === 'NotAllowedError' ? 'The passkey was not used: it was cancelled or timed out.' : (x && x.message) || 'The passkey could not be used.'); });
      };
      $('#ix-lf').onsubmit = function (e) {
        e.preventDefault();
        var b = $('#ix-lg'); b.disabled = true; $('#ix-le').textContent = '';
        var pw = $('#ix-pw').value, twoStep = !$('#ix-2s').hidden;
        api('login', { password: pw, code: $('#ix-code').value, trust: twoStep && $('#ix-ltrust').checked }).then(function (j) {
          b.disabled = false;
          if (j.ok) return loggedIn(pw);
          if (j.approval) return approvalWait(j.approval, pw, twoStep && $('#ix-ltrust').checked, j.recovery);
          if (j.setup) { S.setup = true; return setupForm(); }
          if (j.need2fa) { $('#ix-2s').hidden = false; $('#ix-code').focus(); }
          $('#ix-le').textContent = loginWhy(j.error);
        }).catch(function () { b.disabled = false; $('#ix-le').textContent = tr("Can't reach the server."); });
      };
    });
  }
  /* Passkeys (1.61.0): the browser asks for a fingerprint, face, PIN or security key; the server checks the signature (lib/passkey.php). */
  function bufB64u(buf) { var u = new Uint8Array(buf), t = ''; for (var i = 0; i < u.length; i++) t += String.fromCharCode(u[i]); return btoa(t).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function b64uBuf(x) { x = x.replace(/-/g, '+').replace(/_/g, '/'); while (x.length % 4) x += '='; var t = atob(x), u = new Uint8Array(t.length); for (var i = 0; i < t.length; i++) u[i] = t.charCodeAt(i); return u.buffer; }
  function passkeyLogin() {
    return api('pk_login_begin', {}).then(function (j) {
      if (!j.ok) throw new Error(j.error || 'No passkey is set up on this site.');
      var o = j.publicKey;
      return navigator.credentials.get({ publicKey: { challenge: b64uBuf(o.challenge), rpId: o.rpId, timeout: o.timeout, userVerification: o.userVerification,
        allowCredentials: o.allowCredentials.map(function (c) { return { type: 'public-key', id: b64uBuf(c.id) }; }) } });
    }).then(function (c) {
      if (!c) throw new Error('No passkey was chosen.');
      return api('pk_login_finish', { id: c.id, response: { clientDataJSON: bufB64u(c.response.clientDataJSON), authenticatorData: bufB64u(c.response.authenticatorData), signature: bufB64u(c.response.signature) } });
    });
  }
  /* "www.example.com" -> "Example", "shop.example.co.uk" -> "Example", an IP address -> "Homebase Hub" */
  function guessName(host) {
    if (!host || /^[\d.:]+$/.test(host) || host.indexOf('.') < 0) return host ? host.charAt(0).toUpperCase() + host.slice(1) : 'Homebase Hub';
    var l = host.split('.'), n = l.length >= 3 && l[l.length - 2].length <= 3 ? l[l.length - 3] : l[l.length - 2];
    return n.charAt(0).toUpperCase() + n.slice(1);
  }
  /* (1.89.9) A new site: one window with a password and a name, and it opens by itself (start). The look, the time zone and the
     encryption passphrase wait in Settings. It was three steps with a code from a file. */
  function setupForm() {
    var nm = S.siteName && S.siteName !== 'My Site' ? S.siteName : guessName(S.host || '');
    openDlg(lHead('<h2>' + tr('Welcome!') + '</h2><p>' + tr('Choose a password to begin.') + '</p>') +
      '<form id="ix-setf"><label for="ix-pw">' + tr('Password (at least 8 characters)') + '</label>' + pwField('new-password') +
      '<label for="ix-sn">' + tr('Site Name') + '</label><input type="text" id="ix-sn" maxlength="30" autocomplete="off" value="' + esc(nm) + '">' +
      '<p class="ix-err" id="ix-le" role="alert"></p><button class="ix-btn pri ix-wide" id="ix-lg">' + tr('Create My Site') + '</button>' +
      '<button type="button" class="ix-btn ix-quiet" data-ix="close">' + tr('Later') + '</button></form>');
    dlg.querySelector('.ix-box').classList.add('ix-login'); eyeOn();
    try { sessionStorage.setItem('hl-setup', '1'); } catch (x) {}   // opened once in this tab: Later means later
    $('#ix-setf').onsubmit = function (e) {
      e.preventDefault();
      var b = $('#ix-lg'), er = $('#ix-le'), pw = $('#ix-pw').value, tz = ''; er.textContent = '';
      if (pw.length < 8) { er.textContent = tr('Use at least 8 characters.'); $('#ix-pw').focus(); return; }
      try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (x) {}   // a new site starts with this browser's time zone, and the theme that follows the device
      b.disabled = true;
      api('setup', { password: pw, siteName: $('#ix-sn').value, tz: tz, theme: 'auto' }).then(function (j) {
        if (!j.ok) { b.disabled = false; er.textContent = tr(j.error || 'Could not save.'); return; }
        S.setup = false;
        try { localStorage.setItem('hl-tour-due', '1'); } catch (x) {}   // (1.69.0) the Home Tour on the first visit
        return loggedIn().then(function () { location.reload(); });
      }).catch(function () { b.disabled = false; er.textContent = tr("Can't reach the server."); });
    };
  }
  /* The password was right; the login waits for Approve in Telegram (or a two-step recovery code, when two-step is on).
     Settings > Security turns this on. */
  function approvalWait(id, pw, trust, rc) {
    var left = 300, timer = null, stopped = false;
    openDlg('<div class="ix-ico">' + svg(ICON.lock) + '</div><h2>' + tr('Approve in Telegram') + '</h2>' +
      '<p>' + tr('Your bot sent a message. Tap <b>Approve</b> there and this page logs in by itself.') + '</p>' +
      '<div class="ix-apw"><span class="ix-spin" aria-hidden="true"><i></i><i></i><i></i></span><span id="ix-apt" aria-live="polite">' + tr('Waiting…') + ' 5:00</span></div>' +
      '<label class="ix-chk"><input type="checkbox" id="ix-trust"' + (trust === true ? ' checked' : '') + '> ' + tr('Trust this browser for 30 days (no code or tap here next time)') + '</label>' +
      (rc ? '<details class="ix-apc"><summary>' + tr('No phone? Use a recovery code instead') + '</summary>' +
        '<form id="ix-apf"><label for="ix-apcode">' + tr('One of your two-step recovery codes') + '</label>' +
        '<input type="text" id="ix-apcode" autocomplete="one-time-code" spellcheck="false" placeholder="ABCDE-FGHJK"><button class="ix-btn" id="ix-apgo">' + tr('Use Code') + '</button></form></details>' : '') +
      '<p class="ix-err" id="ix-ape"></p><div class="ix-acts"><button type="button" class="ix-btn" data-ix="close">' + tr('Cancel') + '</button></div>');
    var apf = $('#ix-apf');
    var stop = function () { stopped = true; clearTimeout(timer); };
    var done = function (j) {
      if (j.ok) { stop(); return loggedIn(pw); }
      if (j.wait) return;
      stop(); $('#ix-ape').textContent = tr(j.error || 'The login did not go through.');
      $('#ix-apt').textContent = tr(j.denied ? 'Denied in Telegram.' : 'Ended.');
    };
    var tick = function () {
      if (stopped || !$('#ix-apt')) return stop();
      api('login_wait', { id: id, trust: $('#ix-trust').checked }).then(function (j) {
        if (stopped) return;
        if (j.left != null) left = j.left;
        $('#ix-apt').textContent = tr('Waiting…') + ' ' + Math.floor(left / 60) + ':' + ('0' + left % 60).slice(-2);
        done(j); if (!stopped) timer = setTimeout(tick, 2500);
      }, function () { if (!stopped) timer = setTimeout(tick, 4000); });
    };
    timer = setTimeout(tick, 1500);
    if (apf) apf.onsubmit = function (e) {
      e.preventDefault();
      api('login_code', { id: id, code: $('#ix-apcode').value, trust: $('#ix-trust').checked }).then(function (j) { if (j.ok) done(j); else $('#ix-ape').textContent = tr(j.error || 'That code did not work.'); });
    };
    var K = window.__ixShell; if (K) K.beforeClose = function () { stop(); return true; };
  }
  /* pw: the password just typed. The login promise hands it to the page that asked (Info uses it to open its encrypted
     tabs right away, as they use the same password); it is never stored. */
  function loggedIn(pw) {
    var w = loginWait; loginWait = null;
    return refresh().then(function () {
      closeDlg();
      if (w) w.resolve(pw);
      document.dispatchEvent(new CustomEvent('hub:login'));
    });
  }
  function logout() {
    api('logout', {}).finally(function () {
      // private copies some pages keep in this browser
      ls.set('family4', null); ls.set('cards3', null); ls.set('notes4', null); ls.set('hub-recent-links', null);   // (1.72.0) Home's Recent Links
      try { sessionStorage.clear(); } catch (e) {}
      if (window.caches) ['hub-offline', 'hub-pages'].forEach(function (n) { caches.delete(n).catch(function () {}); });   // (1.72.0) Offline Reading's copy; the switch stays on
      window.HubVault.devDropAll();   // the "keep unlocked on this device" keys of Links and Info
      location.reload();
    });
  }

  /* The pages' own Edit buttons (and "Log in" buttons inside pages): logged out, they open the one login first. */
  document.addEventListener('click', function (e) {
    if (S.admin || !e.target.closest) return;
    var btn = e.target.closest('[data-hub="toggle"]');
    if (!btn) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (S.admin === undefined) { refresh().then(function () { if (S.admin) btn.click(); else login().then(function () { afterLogin(); }, function () {}); }); return; }   // state not loaded yet
    login().then(function () { afterLogin(); }, function () {});
  }, true);
  /* The pages' own Log out buttons end the one login everywhere. */
  document.addEventListener('click', function (e) {
    if (!e.target.closest || !e.target.closest('[data-hub="logout"]')) return;
    e.preventDefault(); e.stopImmediatePropagation(); logout();
  }, true);
  function afterLoad() {
    var a = null, then = null;
    try { a = sessionStorage.getItem('hub-after'); then = sessionStorage.getItem('hub-then'); sessionStorage.removeItem('hub-after'); sessionStorage.removeItem('hub-then'); } catch (e) {}
    if (a === 'edit') waitFor(function () { var b = q1('toggle'); return (b ? !b.disabled : ownEdit()) && document.readyState === 'complete'; },
      function () { setTimeout(function () { var t = q1('toggle'); if (!editing()) { if (t) t.click(); else document.body.classList.add('editing'); } if (then) setTimeout(function () { runItem(then); }, 450); }, 250); });
    if (/[#&]hub=settings/.test(location.hash) && S.admin) { history.replaceState(null, '', location.pathname + location.search); settings(); }
  }
  function waitFor(test, go) { var n = 0, t = setInterval(function () { if (test()) { clearInterval(t); go(); } else if (++n > 60) clearInterval(t); }, 100); }

  /* Links from other pages: …/info/#hub-info=<tab>&q=<text> opens that tab with the text highlighted; …#hub-edit starts editing. */
  function openFromHash() {
    var h = location.hash;
    var mi = /hub-info=([^&]+)&q=([^&]*)/.exec(h);
    if (mi && APP === 'info') {
      var id = decodeURIComponent(mi[1]), q = decodeURIComponent(mi[2]);
      history.replaceState(null, '', location.pathname + location.search);
      waitFor(function () { try { return typeof showTab === 'function' && typeof TABS !== 'undefined' && TABS.length > 0; } catch (e) { return false; } }, function () {
        try {
          if (TABS.some(function (t) { return t.id === id; })) {
            if (q && typeof setHighlight === 'function') setHighlight(q);
            showTab(id);
            setTimeout(function () { var m = document.querySelector('.box mark'); if (m) m.scrollIntoView({ block: 'center', behavior: reduced() ? 'auto' : 'smooth' }); }, 120);
          }
        } catch (e) {}
      });
      return;
    }
    if (/hub-edit/.test(h)) {
      history.replaceState(null, '', location.pathname + location.search);
      waitFor(function () { return S.admin !== undefined && document.readyState === 'complete'; }, function () { startEdit(); });
    }
  }

  /* ---------- 10. Settings, Backup and Text sizes: loaded on first use from shell-admin.js ---------- */
  function when(t) { try { return new Date(t * 1000).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: S.tz || 'Asia/Kolkata' }); } catch (e) { return new Date(t * 1000).toLocaleString(); } }
  var adminP = null;
  function adminJs() {
    if (window.__ixShell.impl) return Promise.resolve(window.__ixShell.impl);
    return adminP || (adminP = new Promise(function (ok, fail) {
      var ver = ((me && /\?v=[^&#]+/.exec(me.src)) || [''])[0], waiting = 1, bad = false;
      var done = function () { if (bad) return; if (--waiting === 0) window.__ixShell.impl ? ok(window.__ixShell.impl) : fail(); };
      var oops = function () { if (bad) return; bad = true; adminP = null; toast("Couldn't load Settings. Check your connection."); fail(); };
      // the Settings styles are a file of their own (the Settings page links it itself); other pages get it only now
      if (!document.querySelector('link[data-ix-settings-css]')) {
        var l = document.createElement('link'); l.rel = 'stylesheet'; l.href = ASSETS + 'shell-settings.css' + ver; l.setAttribute('data-ix-settings-css', '');
        waiting++; l.onload = done; l.onerror = oops; document.head.appendChild(l);
      }
      var s = document.createElement('script');
      s.src = ASSETS + 'shell-admin.js' + ver;
      s.onload = done; s.onerror = oops;
      document.head.appendChild(s);
    }));
  }
/* Settings is a page of its own (web/settings/). From any other page these just go there; on that page they switch section. */
  function settings(sec) {
    if (S.admin === undefined) return whenKnown(function () { if (S.admin !== undefined) settings(sec); else login().then(function () { settings(sec); }, function () {}); });
    if (!S.admin) return login().then(function () { settings(sec); }, function () {});
    if (APP === 'settings') return adminJs().then(function (m) { m.settings(sec); }, function () {});
    location.href = ROOT + 'web/settings/' + (sec ? '#' + sec : '');
  }
  function openBackup() { settings('backup'); }
  document.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('[data-hub-action="sizes"]')) adminJs().then(function (m) { m.textSizes(); }, function () {}); });
  /* Settings previews a draft: the bar and colors are drawn from it for a moment, then the saved state is put back. */
  function previewWith(st) { var keep = S; S = st; applyAttrs(); applyColors(); applyFont(); lastBar = ''; drawBar(); S = keep; }
  /* ---------- 12. clicks on the bar and dialogs ---------- */
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-ix]'); if (!b) return;
    var k = b.dataset.ix, inPanel = !!b.closest('#ix-drawer,#ix-sheet');
    if (k === 'close') { closeDlg(); closePanels(); return; }
    if (k === 'spotx') { if (spot) spot.classList.remove('open'); return; }
    if (k === 'menu') return drawer(true, b);
    if (k === 'sheet') return sheet(true, b);
    if (k === 'theme') { if (inPanel) closePanels(); return setTheme(themeNow() === 'light' ? 'dark' : 'light', inPanel ? null : b); }
    if (k === 'login') return login().then(function () { location.reload(); }, function () {});
    if (k === 'logout') return logout();
    if (k === 'search') { closePanels(); return openSpot(); }
    if (k === 'filters') return toggleFilters(b);
    if (k === 'backup') { closePanels(); backupSeen(); return openBackup(); }
    if (k === 'corner') return cornerMenu(b);
    if (k === 'edit') return whenKnown(function () { if (!S.admin && canEdit()) { closePanels(); return startEdit(); } editMenu(b); });
    if (k === 'account') { closePanels(); return HAS_EDIT && !inPanel ? gearMenu(b) : settings(); }
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !popEl) closePanels(); });


  /* what shell-admin.js may use (it holds this same S object, so it always sees the current state) */
  window.__ixShell = { S: S, tr: tr, trm: trm, loc: LOC, langMore: langMore, langFor: langFor, esc: esc, toast: toast, failWhy: failWhy, noteLog: noteLogGet, noteLogSync: noteLogSync, noteLogClear: noteLogClear, noteTile: noteTile, noteLabel: function (n) { return tr(noteLook(n).l); }, noteP: noteP, copyText: copyText, api: api, ICON: ICON, dollar: $, svg: svg, row: hubRow, drawBar: drawBar, redraw: function () { lastBar = ''; drawBar(); },
    remember: remember, applySizes: applySizes, APP: APP, openDlg: openDlg, closeDlg: closeDlg, login: login, ROOT: ROOT, applyFont: applyFont,
    applyColors: applyColors, applyAttrs: applyAttrs, PG_APPS: PG_APPS, CORE: CORE, ASSETS: ASSETS, COLOR_DEFAULT: COLOR_DEFAULT, setTheme: setTheme, pageList: pageList,
    applyFavicon: applyFavicon, SIZE_SPEC: SIZE_SPEC, PAGE_DEF: PAGE_DEF, FONTS: FONTS, UI_TOP: UI_TOP, COLOR_KEYS: COLOR_KEYS, when: when, previewWith: previewWith,
    previewTheme: previewTheme, restoreTheme: restoreTheme, storeTheme: storeTheme, resolveTheme: resolveTheme,
    stepper: stepper, tips: tipsApi, hints: hintsApi, linkField: linkField, offline: function () { return offline; }, push: function () { return push; }, pageColor: pageColor, noteColor: noteColor, pageTile: function (id) { var x = PAGE_TILE[id]; return x ? '<svg viewBox="0 0 24 24">' + x[1] + '</svg>' : ''; } };

  /* ---------- (1.69.0) Stepper: a flow of a few steps in one box. Ported to plain JavaScript from React Bits' Stepper (David Haz, MIT +
     Commons Clause; credited in THIRD-PARTY.md). The current step sits on a raised tile that slides along; a finished step turns into a tick
     that draws itself; the content slides and the box grows or shrinks to the new step; Back / Continue below (Continue says the last action).
     All steps are built at once and only shown one at a time, so their fields and handlers stay as they are.
     o = { steps: [{ title, html, enter(pane, ctl), next(pane, ctl) -> false to stay (or a promise) }], kind: 'numbers' | 'dots',
           linear (only back to steps already reached), complete (last button), danger (red last button), skip (a Skip button: function),
           done (html shown after the last step), onDone(ctl), frame (a glass panel around it), back, cont }
     Also: lastId, lastClass, lastHtml (the last button's id, class and inside), skipText, start (the step to open on). Returns { el, go(n), pane(n), err(text), block(n, on), fin (the done pane), step() }. */
  /* (1.72.0) a short message a screen reader reads out (a step changed, a copy worked, how many results), without moving the focus */
  var liveT = 0;
  function announce(text) {
    var el = document.getElementById('ix-live');
    if (!el) { if (!document.body) return; el = document.createElement('div'); el.id = 'ix-live'; el.className = 'ix-sr'; el.setAttribute('aria-live', 'polite'); el.setAttribute('role', 'status'); document.body.appendChild(el); }
    clearTimeout(liveT); el.textContent = ''; liveT = setTimeout(function () { el.textContent = String(text || ''); }, 60);   // emptied first, so the same words are read again
  }
  function stepper(host, o) {
    var steps = o.steps, total = steps.length, kind = o.kind || 'numbers', cur = 1, reached = 1, busy = false, blocked = {};
    var TICK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7"/></svg>';
    var root = document.createElement('div'); root.className = 'ix-st' + (o.frame ? ' ix-st-frame' : '');
    var head = document.createElement('div'); head.className = 'ix-st-head ix-st-' + kind;
    var view = document.createElement('div'); view.className = 'ix-st-view';   // (1.72.0) no aria-live here: it read the whole step out; announce() says which step it is
    var foot = document.createElement('div'); foot.className = 'ix-st-foot';
    var panes = steps.map(function (st, i) {
      var p = document.createElement('div'); p.className = 'ix-st-pane'; p.tabIndex = -1; p.hidden = i > 0;
      p.setAttribute('role', 'group'); p.setAttribute('aria-label', tr('Step {n} of {total}: {name}', { n: i + 1, total: steps.length, name: tr(st.title || '') }));
      p.innerHTML = (st.html || '') + '<p class="ix-err ix-st-err" role="alert"></p>'; view.appendChild(p); return p;
    });
    var fin = document.createElement('div'); fin.className = 'ix-st-pane ix-st-done'; fin.hidden = true; fin.tabIndex = -1; view.appendChild(fin);
    root.append(head, view, foot); host.innerHTML = ''; host.appendChild(root);
    var status = function (n) { return cur > total || n < cur ? 'done' : n === cur ? 'active' : 'upcoming'; };
    var can = function (n) { return !busy && n !== cur && cur <= total && (!o.linear || n <= reached); };
    function drawHead() {
      if (kind === 'dots') {
        head.innerHTML = '<div class="ix-st-dots">' + steps.map(function (st, i) { var n = i + 1;
          return '<button type="button" data-n="' + n + '" data-s="' + status(n) + '" aria-label="' + esc(tr('Step {n} of {total}: {name}', { n: n, total: total, name: tr(st.title) })) + '"' + (n === cur ? ' aria-current="step"' : '') + (can(n) ? '' : ' disabled') + '><i></i></button>'; }).join('') + '</div>';
      } else {
        if (!head.firstChild) head.innerHTML = '<div class="ix-st-track"><span class="ix-st-glider" aria-hidden="true"></span>' + steps.map(function (st, i) {
          return '<button type="button" class="ix-st-seg" data-n="' + (i + 1) + '"><span class="ix-st-badge"></span><span class="ix-st-name">' + esc(tr(st.title)) + '</span><span class="ix-st-sr"></span></button>'; }).join('') + '</div>';
        head.querySelectorAll('.ix-st-seg').forEach(function (b) {
          var n = +b.dataset.n, s = status(n), bd = b.firstChild; b.dataset.s = s; b.disabled = !can(n);
          b.querySelector('.ix-st-sr').textContent = s === 'done' ? ', ' + tr('Done') : '';   // the name is what shows (number and title), plus ", done"
          if (n === cur) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
          if (bd.dataset.s !== s) { bd.dataset.s = s; bd.innerHTML = s === 'done' ? TICK : String(n); }
        });
        placeGlider(true);
      }
      head.querySelectorAll('[data-n]').forEach(function (b) { b.onclick = function () { go(+b.dataset.n); }; });
    }
    function placeGlider(anim) {
      var g = head.querySelector('.ix-st-glider'), seg = head.querySelector('.ix-st-seg[data-n="' + Math.min(cur, total) + '"]');
      if (!g || !seg) return;
      if (!anim) g.style.transition = 'none';
      g.style.width = seg.offsetWidth + 'px'; g.style.height = seg.offsetHeight + 'px';
      g.style.transform = 'translate(' + seg.offsetLeft + 'px,' + seg.offsetTop + 'px)'; g.style.opacity = cur > total ? '0' : '1';
      if (!anim) { void g.offsetWidth; g.style.transition = ''; }
    }
    function drawFoot() {
      if (cur > total) { foot.hidden = true; return; }
      var last = cur === total;
      foot.innerHTML = '<button type="button" class="ix-btn ix-st-back"' + (cur <= 1 ? ' data-h' : '') + '>' + esc(tr(o.back || 'Back')) + '</button>' +
        (o.skip ? '<button type="button" class="ix-btn ix-st-skip">' + esc(tr(o.skipText || 'Skip')) + '</button>' : '') +
        '<button type="button" class="ix-btn ' + (last && o.danger ? 'danger' : 'pri') + (last && o.lastClass ? ' ' + o.lastClass : '') + ' ix-st-next"' + (last && o.lastId ? ' id="' + o.lastId + '"' : '') + (blocked[cur] ? ' disabled' : '') + '>' +
          (last && o.lastHtml ? o.lastHtml : esc(tr(last ? (o.complete || 'Done') : (o.cont || 'Continue')))) + '</button>';
      foot.querySelector('.ix-st-back').onclick = function () { go(cur - 1); };
      foot.querySelector('.ix-st-next').onclick = forward;
      if (o.skip) foot.querySelector('.ix-st-skip').onclick = function () { o.skip(ctl); };
    }
    function err(t) { var e = panes[Math.min(cur, total) - 1].querySelector('.ix-st-err'); if (e) e.textContent = t || ''; }
    function forward() {
      if (busy || blocked[cur]) return;
      var st = steps[cur - 1], b = foot.querySelector('.ix-st-next'), label = b.innerHTML;
      err('');
      var r = st.next ? st.next(panes[cur - 1], ctl) : true;
      if (r && typeof r.then === 'function') {
        busy = true; b.disabled = true; if (!o.lastHtml || cur < total) b.textContent = tr('Working…');
        r.then(function (ok) { busy = false; if (b.isConnected) { b.disabled = !!blocked[cur]; b.innerHTML = label; } if (ok !== false) go(cur + 1); },
          function (e) { busy = false; if (b.isConnected) { b.disabled = !!blocked[cur]; b.innerHTML = label; } err((e && e.message) || "Can't reach the server."); });
      } else if (r !== false) go(cur + 1);
    }
    function go(n) {
      n = Math.max(1, Math.min(total + 1, n));
      if (n === cur || busy) return;
      var dir = n > cur ? 1 : -1, from = view.offsetHeight, old = cur <= total ? panes[cur - 1] : fin;
      cur = n; reached = Math.max(reached, n);
      var now = n > total ? fin : panes[n - 1];
      if (n > total) { fin.innerHTML = o.done || ''; }
      old.hidden = true; now.hidden = false;
      var moving = now.animate && !reduced();
      if (moving) {
        now.animate([{ transform: 'translateX(' + (dir * 36) + 'px)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 420, easing: 'cubic-bezier(.34,1.3,.64,1)' });
        var to = view.offsetHeight;
        if (Math.abs(to - from) > 1) view.animate([{ height: from + 'px' }, { height: to + 'px' }], { duration: 420, easing: 'cubic-bezier(.34,1.3,.64,1)' });
      }
      drawHead(); drawFoot();
      if (n <= total) { var st = steps[n - 1]; if (st.enter) st.enter(now, ctl); var f = now.querySelector('input:not([type=hidden]):not([disabled]),select,textarea'); (f || now).focus({ preventScroll: true }); announce(tr('Step {n} of {total}: {name}', { n: n, total: total, name: tr(st.title || '') })); }
      else { if (o.onDone) o.onDone(ctl); if (fin.isConnected && !fin.contains(document.activeElement)) fin.focus({ preventScroll: true }); announce(tr('Done.')); }
    }
    // block(n, on): Continue stays off on step n until it is unblocked (a file not chosen yet, a box not ticked)
    var block = function (n, on) { blocked[n] = !!on; var b = foot.querySelector('.ix-st-next'); if (b && n === cur && !busy) b.disabled = !!on; };
    var ctl = { el: root, go: go, err: err, block: block, fin: fin, pane: function (n) { return panes[n - 1]; }, step: function () { return cur; } };
    root.addEventListener('keydown', function (e) { if (e.key === 'Enter' && e.target.tagName === 'INPUT' && e.target.type !== 'checkbox' && e.target.type !== 'radio') { e.preventDefault(); forward(); } });
    if (window.ResizeObserver) new ResizeObserver(function () { root.classList.toggle('ix-st-tight', root.clientWidth < 420); placeGlider(false); }).observe(root);
    if (o.start > 1 && o.start <= total) { panes[0].hidden = true; cur = reached = o.start; panes[cur - 1].hidden = false; }   // start: open on a later step
    drawHead(); drawFoot();
    if (steps[cur - 1].enter) steps[cur - 1].enter(panes[cur - 1], ctl);
    return ctl;
  }

  /* ---------- (1.84.4) Page tours: Take the Tour in each page's Settings (Links, Info, Cards, Tasks, Files) and as a Quick Action in Ctrl+K (also for Tools).
     The steps live here, one list per page; the tour is the same Stepper card as the Home Tour. It never opens by itself. A Settings row only needs a
     button with data-hub-tour. spot is a selector for the part of the page to light up (the first one that can be seen). */
  var PAGE_TOURS = {
    links: { name: 'Links', steps: [
      { h: 'Tabs and Categories', p: 'Links sit in categories, and categories sit on tabs. Use a tab for each topic, like Work or Home.', spot: '.tabi, #grid' },
      { h: 'Find a Link', p: 'Type in the search box to find a link at once.', spot: '#q' },
      { h: 'Edit', p: 'Press Edit to add links, move them between categories and change tabs.', spot: '#editBtn' },
      { h: 'Make It Yours', p: 'Links Settings has Page Style, Most Used, Visit Counts and more.', spot: '' }] },
    info: { name: 'Info', steps: [
      { h: 'Boxes on Tabs', p: 'Each box keeps a note, a list or some code. Boxes sit on tabs.', spot: '#panels' },
      { h: 'Find Anything', p: 'Search looks inside every box on the page.', spot: '#q' },
      { h: 'Pins and Reminders', p: 'Pin a box to keep it on top. Give a box a reminder date and the page tells you when it is near.', spot: '#panels' },
      { h: 'Edit', p: 'Press Edit to add boxes, move them and make a tab private.', spot: '#editBtn' }] },
    cards: { name: 'Cards', steps: [
      { h: 'Your Cards', p: 'Your cards in one list, with the bank, the holder and the fee dates.', spot: '#list' },
      { h: 'Find and Filter', p: 'Search, pick a holder, or press the funnel for bank, network, type and sort. Wallet draws your cards like real ones.', spot: '#fq, #filters' },
      { h: 'Holders and Banks', p: 'The page menu has Holders and Banks, so each card picks them from a list.', spot: '' },
      { h: 'Keep It Private', p: 'Lock Cards with a password. Locked data is encrypted in your browser.', spot: '#lockBtn' }] },
    tasks: { name: 'Tasks', steps: [
      { h: 'Your Tasks', p: 'Tasks with due dates, prices and repeats.', spot: '#list' },
      { h: 'Three Views', p: 'Your lists, then Calendar, Analytics and Completed.', spot: '#stats [data-view=cal]' },
      { h: 'Add a Task', p: 'Type a task and press Add. More Options opens the full form, with a date and Remind Me.', spot: '#qaf, #addp' },
      { h: 'Filters', p: 'Filters narrow the list by status, price or place. Sort is next to it.', spot: '#fbtn' }] },
    files: { name: 'Files', steps: [
      { h: 'Your Files', p: 'Your starred and newest files are on top in Quick Access, then your folders and files.', spot: '#list' },
      { h: 'New', p: 'New uploads files or a folder and makes folders. You can also drop files anywhere on the page.', spot: '#newb' },
      { h: 'Share and Lock', p: 'A file can have a share link, or be locked with a passphrase that stays in your browser.', spot: '#list' },
      { h: 'Trash', p: 'Deleted files wait in Trash. Files Settings sets how long they stay.', spot: '' }] },
    tools: { name: 'Tools', steps: [
      { h: 'Find a Tool', p: 'Type in the search box, or pick a section on the left. Every tool runs in your browser.', spot: '#tools-q' },
      { h: 'Start With a File', p: 'Drop a file here to see every tool that can use it. The one you pick opens with your file in it.', spot: '.hdrop' },
      { h: 'Favourites and Recent', p: 'Star a tool to keep it in Favourites. Recent shows the ones you used last.', spot: 'a[href="#/favourites"]' },
      { h: 'Organise', p: 'Organise lets you hide the tools you do not use.', spot: 'a[href="#/organise"]' }] }
  };
  function pageTour() {
    var spec = PAGE_TOURS[APP]; if (!spec || document.getElementById('ix-tour')) return;
    langMore('help');
    var box = document.createElement('div'); box.id = 'ix-tour'; box.className = 'ix-tour'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', tr('{page} Tour', { page: tr(spec.name) }));
    document.body.appendChild(box);
    var lit = null;
    function spot(sel) {
      if (lit) lit.classList.remove('ix-spot'); lit = null;
      var l = sel ? document.querySelectorAll(sel) : [];
      for (var i = 0; i < l.length; i++) if (l[i].offsetParent || l[i].getClientRects().length) { lit = l[i]; break; }
      if (lit) { lit.classList.add('ix-spot'); if (lit.scrollIntoView) lit.scrollIntoView({ block: 'nearest' }); }
    }
    function close() { spot(null); box.remove(); }
    stepper(box, { kind: 'dots', frame: true, complete: 'Done', skip: close, done: '', onDone: close,
      steps: spec.steps.map(function (st) { return { title: st.h, html: '<h3 class="ix-tour-h">' + esc(tr(st.h)) + '</h3><p class="ix-tour-p">' + esc(tr(st.p)) + '</p>', enter: function () { spot(st.spot); } }; }) });
    box.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
  }
  document.addEventListener('click', function (e) {
    var b = e.target && e.target.closest && e.target.closest('[data-hub-tour]'); if (!b) return;
    var d = b.closest('dialog'); if (d && d.open) d.close();   // the Settings window closes, then the tour opens
    setTimeout(pageTour, 250);
  });
  /* ---------- 13. start ---------- */
  /* One request at a time: a second caller gets the answer already on its way. */
  var refreshing = null;
  function refresh() {
    if (refreshing) return refreshing;
    refreshing = refreshNow().then(function () { refreshing = null; });
    return refreshing;
  }
  /* Runs fn once the server has said whether you are logged in. Right after a page opens (above all one the browser prepared
     in the background) that answer may still be on its way; deciding before it came showed the login box to someone already
     logged in (1.53.6). */
  function whenKnown(fn) { if (S.admin !== undefined) fn(); else refresh().then(fn); }
  /* (1.79.0) A page turned off in Settings > Features says so instead of showing itself (its api.php already refuses). */
  function offPage() {
    var off = (S.off || []).indexOf(APP) >= 0, old = document.getElementById('ix-offp');
    if (!off) { if (old) old.remove(); return; }
    if (old) return;
    var d = document.createElement('div'), h = document.createElement('h1'), p = document.createElement('p'), a = document.createElement('a'), c = document.createElement('div');
    d.id = 'ix-offp'; d.setAttribute('role', 'status'); c.className = 'ix-offc';
    h.textContent = tr('{page} is turned off', { page: tr(NOTE_SRC[APP] || 'This page') });
    p.textContent = tr(S.admin ? 'Your data is still here. Turn it on again in Settings, Features.' : 'The owner turned this page off.');
    c.append(h, p);
    if (S.admin) { a.className = 'ix-btn pri'; a.href = ROOT + 'web/settings/#features'; a.textContent = tr('Open Features'); c.appendChild(a); }
    d.appendChild(c); document.body.appendChild(d);
  }
  function refreshNow() {
    return api('state').then(function (st) {
      if (!st || !('admin' in st)) return;
      var changed = st.nav !== S.nav || st.look !== S.look || st.accent !== S.accent || st.homeBar !== S.homeBar || st.glass !== S.glass || st.barHide !== S.barHide || st.barRound !== S.barRound || JSON.stringify(st.ui || {}) !== JSON.stringify(S.ui || {}) || JSON.stringify(st.glassFx) !== JSON.stringify(S.glassFx) || st.font !== S.font || st.fontCustom !== S.fontCustom || JSON.stringify(st.colors) !== JSON.stringify(S.colors);
      // the site theme was changed in Settings (on any device) since this browser last looked: follow it
      var seen = ls.get('hub-theme-site');
      if (st.theme && seen !== st.theme) { if (seen) applyTheme(resolveTheme(st.theme)); ls.set('hub-theme-site', st.theme); }
      Object.keys(S).forEach(function (k) { delete S[k]; }); Object.assign(S, st); remember(st); langFollow();
      if (changed) applyAttrs();
      applyColors(); applyFont(); applySizes();
      drawBar(); applyFavicon(); ebarKey = ''; drawEditBar(); editBarPick(); offPage();
    }).catch(function () {});
  }
  /* (1.61.0) Share from your phone: one small service worker (web/hub/share-sw.js, which also shows this device's notifications) takes what the phone's Share button sends to this
     site (when it is added to the home screen). It is set up for you only, once you are logged in, and only on a secure address. */
  function shareWorker() {
    if (!S.admin || !('serviceWorker' in navigator) || !window.isSecureContext) return;
    navigator.serviceWorker.register(ROOT + 'web/hub/share-sw.js', { scope: ROOT + 'web/hub/' }).catch(function () {});
  }
  /* (1.89.9) A new site asks for its password by itself, once in a tab. */
  function welcome() {
    var seen = null; try { seen = sessionStorage.getItem('hl-setup'); } catch (x) {}
    if (S.setup && !seen) login().catch(function () {});
  }
  function start() {
    drawBar(); watchFavicon(); watchEditBarPick();
    var go = function () { refresh().then(function () { afterLoad(); openFromHash(); welcome(); backupReminder(); shareWorker(); push.start(); offlineStart(); }, function () { offlineStart(); }); };
    if (document.prerendering) document.addEventListener('prerenderingchange', go, { once: true }); else go();   // a page prepared in the background waits until you open it
    window.addEventListener('hashchange', openFromHash);
    // the Edit icon lights up while the page is in edit mode
    new MutationObserver(markEditing).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    if (document.prerendering) document.addEventListener('prerenderingchange', function () { drawBar(); }, { once: true });
    else if (window.requestIdleCallback) requestIdleCallback(prefetchPages, { timeout: 1500 }); else setTimeout(prefetchPages, 600);
  }
  /* Next page ready before you click: the other pages are prepared in the background (prerendered), so a click is an instant swap.
     The start page is only prefetched, because it counts background views. Chrome and Edge do this; other browsers just load normally. */
  function prefetchPages() {
    var cn = navigator.connection, thin = !!(cn && (cn.saveData || /(^|-)2g$/.test(cn.effectiveType || '')));   // not on data saver or a slow connection
    if ((S.admin || S.adm) && !thin && !document.querySelector('link[data-ix-admin]')) {
      var ver = ((me && /\?v=[^&#]+/.exec(me.src)) || [''])[0];
      [['script', 'shell-admin.js'], ['style', 'shell-settings.css']].forEach(function (f) {
        // (1.67.1) not what this page already has (the Settings page links its styles and loads the script itself): it was fetched twice
        if (f[0] === 'style' ? document.querySelector('link[data-ix-settings-css]') : (APP === 'settings' || window.__ixShell.impl || document.querySelector('script[src*="shell-admin.js"]'))) return;
        var pl = document.createElement('link'); pl.rel = 'prefetch'; pl.as = f[0]; pl.setAttribute('data-ix-admin', ''); pl.href = ASSETS + f[1] + ver; document.head.appendChild(pl);
      });
    }
    // Pre-loading the other pages is done by the browser from web/hub/core/assets/speculation-rules.json, which every page names in a
    // Speculation-Rules response header (an inline rule set would be refused by the pages' security policy).
  }
  /* ---------- 15. swipe gestures on a phone (1.59) ----------
     - swipe left or right: the next or previous page, in the order of the bar (Home, Links, Info, Cards, Tasks; Tools and
       Settings are left out: their own screens use sideways moves). 1.59.1: a swipe no longer changes Links' or Info's tabs;
     - Home: pull down from the top for the next background.
     Never while editing, in a window or menu, in a text field, on a tab strip (Links, Info, Files) or something that scrolls sideways, or with two fingers.
     (1.84.5) Harder to start by accident: clearly sideways (2 times), a flick needs 90 px and a quick, straight move. */
  var SWIPE_APPS = ['home', 'links', 'info', 'cards', 'tasks', 'files'];
  function swipePages() { return pages().filter(function (p) { return SWIPE_APPS.indexOf(p[0]) >= 0 && (!p[4] || p[0] === APP); }); }
  function swipeTo(dir) { var list = swipePages(), at = list.findIndex(function (p) { return p[0] === APP; }); return at < 0 ? null : list[at + dir] || null; }
  function swipePage(dir) {
    var to = swipeTo(dir); if (!to) return false;
    try { sessionStorage.setItem('ix-swd', (dir > 0 ? 'n' : 'p') + ':' + Date.now()); } catch (e) {}   // the new page slides in from that side
    location.href = to[2]; return true;
  }
  /* the quick checks, made when a finger touches down: editing, a window open, a field or the bar under the finger */
  function swipeQuick(t) {
    if (editing() || document.querySelector('dialog[open], #ix-dlg.open, #ix-pop, #ix-drawer.open, #ix-sheet.open, .wpanel:not([hidden])')) return true;
    return !t || !t.closest || !!t.closest('input, textarea, select, [contenteditable], #ix-bar, #ix-ebar, [data-no-swipe], .grip, .lgrip, .tabs');
  }
  /* something under the finger scrolls sideways itself (a wide table, a strip of chips). (1.71.0) Asked only once the finger moves
     sideways, not on every touch: it reads the style of each box up the page. */
  function swipeScrolls(t) {
    for (var e = t; e && e !== document.body; e = e.parentElement) {
      if (e.scrollWidth > e.clientWidth + 1 && /(auto|scroll)/.test(getComputedStyle(e).overflowX)) return true;   // (1.84.5) any real overflow, not only 5 px: a strip a few px too wide could not be scrolled
    }
    return false;
  }
  function swipeBlocked(t) { return swipeQuick(t) || swipeScrolls(t); }
  /* (1.71.0) The page follows the finger: everything on the page moves except the bar, the edit bar and windows. Let go past a third
     of the screen (or with a quick flick) and it slides away while the next page slides in (shell.css); not far enough, it springs
     back. With no page that way it only gives a little. Reduce Motion: nothing moves under the finger, and the page changes with a fade. */
  var SWIPE_SKIP = '#ix-bar,#ix-ebar,#ix-toast,#ix-dlg,#ix-pop,#ix-drawer,#ix-sheet,#ix-spot,#ix-ebtip,#ix-sfoot,script,style,link,template,dialog';
  function swipeLayers() { return [].filter.call(document.body.children, function (e) { return !e.matches(SWIPE_SKIP); }); }
  function swipeMove(els, x, ms) {
    els.forEach(function (e) { e.style.transition = ms ? 'transform ' + ms + 'ms cubic-bezier(.2,.8,.2,1)' : 'none'; e.style.transform = x ? 'translate3d(' + x + 'px,0,0)' : ''; });
  }
  function swipeClear(els) { els.forEach(function (e) { e.style.transition = ''; e.style.transform = ''; e.style.willChange = ''; }); H.classList.remove('ix-swiping'); }
  function swipes() {
    if (!matchMedia('(pointer: coarse)').matches || SWIPE_APPS.indexOf(APP) < 0) return;
    var g = null;   // the gesture: where it started, its mode (wait, drag, flick, vert, off), the layers that move
    if (APP === 'home') H.style.overscrollBehaviorY = 'none';   // Home's pull-down is ours (the browser's own pull-to-reload would reload instead)
    var reduce = function () { return reduced(); };
    var back = function (gg) { if (gg.raf) cancelAnimationFrame(gg.raf); swipeMove(gg.els, 0, 220); setTimeout(function () { swipeClear(gg.els); }, 240); };
    document.addEventListener('touchstart', function (e) {
      if (g && g.mode === 'drag') back(g);
      g = e.touches.length !== 1 || swipeQuick(e.target) ? null : { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now(), top: (window.scrollY || 0) <= 0, el: e.target, mode: 'wait', dx: 0 };
    }, { passive: true });
    document.addEventListener('touchmove', function (e) {
      if (!g || g.mode === 'off' || g.mode === 'vert') return;
      if (e.touches.length !== 1) { if (g.mode === 'drag') back(g); g = null; return; }
      var dx = e.touches[0].clientX - g.x, dy = e.touches[0].clientY - g.y;
      if (g.mode === 'wait') {
        if (Math.abs(dx) < 10 && Math.abs(dy) < 10) return;
        if (Math.abs(dx) < Math.abs(dy) * 2) { g.mode = 'vert'; return; }   // (1.84.5) clearly sideways (was 1.5 times): a slightly slanted scroll no longer moves the page
        if (swipeScrolls(g.el) || (window.getSelection && String(window.getSelection()).length)) { g.mode = 'off'; return; }
        if (reduce()) { g.mode = 'flick'; return; }
        g.mode = 'drag'; g.els = swipeLayers(); g.els.forEach(function (x) { x.style.willChange = 'transform'; }); H.classList.add('ix-swiping');
      }
      if (g.mode !== 'drag') return;
      g.dx = dx; var gg = g;
      if (!gg.raf) gg.raf = requestAnimationFrame(function () { gg.raf = 0; swipeMove(gg.els, swipeTo(gg.dx < 0 ? 1 : -1) ? gg.dx : gg.dx * 0.25, 0); });
    }, { passive: true });
    document.addEventListener('touchcancel', function () { if (g && g.mode === 'drag') back(g); g = null; }, { passive: true });
    document.addEventListener('touchend', function (e) {
      var gg = g; g = null;
      if (!gg || gg.mode === 'off' || !e.changedTouches.length) return;
      var dx = e.changedTouches[0].clientX - gg.x, dy = e.changedTouches[0].clientY - gg.y, dt = Math.max(1, Date.now() - gg.t), dir = dx < 0 ? 1 : -1;
      if (gg.mode === 'drag') {
        if (gg.raf) { cancelAnimationFrame(gg.raf); gg.raf = 0; }
        var w = innerWidth || 390, go = swipeTo(dir) && (Math.abs(dx) > w * 0.33 || (Math.abs(dx) > 90 && Math.abs(dx) / dt > 0.5 && Math.abs(dx) > Math.abs(dy) * 2.5));
        if (!go) { back(gg); return; }
        swipeMove(gg.els, dir > 0 ? -w : w, 170);
        setTimeout(function () { swipePage(dir); }, 150);
        return;
      }
      if (dt > 700 || (window.getSelection && String(window.getSelection()).length)) return;
      if (gg.mode === 'flick') { if (Math.abs(dx) > 90 && Math.abs(dx) > Math.abs(dy) * 2.5) swipePage(dir); return; }
      if (APP === 'home' && gg.top && dy > 90 && dy > Math.abs(dx) * 2) {
        var nb = document.getElementById('nextBg'); if (nb && nb.offsetParent !== null) nb.click();
      }
    }, { passive: true });
    // back to this page from the browser's memory (Back after a swipe): the page is still slid away, so put it back
    addEventListener('pageshow', function (e) { if (e.persisted) swipeClear(swipeLayers()); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', swipes); else swipes();
  window.__hubSwipe = { page: swipePage, pages: function () { return swipePages().map(function (p) { return p[0]; }); }, blocked: swipeBlocked };   // for the tests

  whenBody(function () { drawBar(); });                 // the bar is there on the very first paint
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();

  /* (1.61.0) Export Bookmarks: the standard bookmark file every browser imports (Chrome, Edge, Firefox, Safari). Made here in the
     browser from tabs [{title, categories: [{title, links: [{title, url}]}]}], so nothing extra leaves the server. Only web addresses
     (http, https, ftp) and mail links are written. Each tab becomes a folder, each category a folder inside it. */
  function bookmarksHtml(tabs, title) {
    var e = function (v) { return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); };
    var ok = function (u) { return /^(https?|ftp):\/\/|^mailto:/i.test(String(u || '').trim()); };
    var now = Math.floor(Date.now() / 1000), o = ['<!DOCTYPE NETSCAPE-Bookmark-file-1>', '<!-- This is an automatically generated file. It will be read and overwritten. DO NOT EDIT! -->',
      '<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">', '<TITLE>' + e(title || 'Bookmarks') + '</TITLE>', '<H1>' + e(title || 'Bookmarks') + '</H1>', '<DL><p>'];
    (tabs || []).forEach(function (t) {
      o.push('    <DT><H3 ADD_DATE="' + now + '">' + e(t.title || t.name || 'Tab') + '</H3>', '    <DL><p>');
      (t.categories || []).forEach(function (c) {
        o.push('        <DT><H3 ADD_DATE="' + now + '">' + e(c.title || c.name || 'Links') + '</H3>', '        <DL><p>');
        (c.links || []).forEach(function (l) { if (l && !l.divider && ok(l.url)) o.push('            <DT><A HREF="' + e(String(l.url).trim()) + '" ADD_DATE="' + now + '">' + e(l.title || l.url) + '</A>'); });
        o.push('        </DL><p>');
      });
      o.push('    </DL><p>');
    });
    o.push('</DL><p>');
    return o.join('\n') + '\n';
  }

  /* ---------- (1.69.1) Link field: a label in front (https://, Link, Key, curl), the field, and a copy icon whose tip says COPY, then COPIED.
     Idea from Uiverse "itchy-dodo-49" by Bodyhc (MIT; credited in THIRD-PARTY.md), redone in plain HTML and CSS on the site's colours.
     o = { id, value, prefix, scheme (the prefix is https:// or http://: a tap switches it, a typed or pasted https:// moves into it),
           strip (a typed or pasted https:// or http:// is dropped: the field wants only the host),
           readonly, mono, open (an arrow that opens the link), copy (default on), copyText (what Copy puts on the clipboard, if not the field),
           show (what a read-only field shows, if not the value), copyId, placeholder, label (for screen readers), required, cls }.
     Returns HTML. HUB.linkValue(input) gives the whole address back, HUB.linkSet(input, url) fills it. */
  var UF_CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true" class="ix-draw"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';   // (1.80.7) the copy icon turns into a check that draws itself
  var UF_COPY = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/></svg>';
  function linkField(o) {
    var a = function (k, v) { return v == null || v === false ? '' : ' ' + k + (v === true ? '' : '="' + esc(v) + '"'); };
    var px = o.prefix || '', sch = !!o.scheme, ro = !!o.readonly;
    return '<div class="ix-uf' + (o.mono || ro ? ' ix-uf-mono' : '') + (o.cls ? ' ' + esc(o.cls) : '') + '"' + a('data-scheme', sch) + a('data-strip', !!o.strip) + '>' +
      (px ? (sch ? '<button type="button" class="ix-uf-px" data-uf-px title="Tap for http:// or https://" aria-label="Address starts with ' + esc(px) + '. Tap to switch">' + esc(px) + '</button>'
                 : '<span class="ix-uf-px" aria-hidden="true">' + esc(px) + '</span>') : '') +
      // (1.72.0) o.wrap: a read-only key that may wrap onto a second line on a narrow phone (a textarea), so no part of it is ever cut off
      (o.wrap && ro ? '<textarea rows="1" readonly' + a('id', o.id) + a('aria-label', o.label) + ' autocomplete="off" spellcheck="false">' + esc(o.show != null ? o.show : o.value) + '</textarea>'
        : '<input type="text"' + a('id', o.id) + a('value', o.show != null ? o.show : o.value) + a('readonly', ro) + a('required', o.required) + a('placeholder', o.placeholder) +
        a('aria-label', o.label) + ' autocomplete="off" spellcheck="false"' + (sch ? ' inputmode="url"' : '') + '>') +
      (o.open ? '<button type="button" class="ix-uf-open" aria-label="Open the link in a new tab" title="Open"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg></button>' : '') +
      (o.copy === false ? '' : '<button type="button" class="ix-uf-cp"' + a('id', o.copyId) + a('data-copy', o.copyText) + ' aria-label="' + tr('Copy') + '">' + UF_COPY + '<span class="ix-uf-tip" aria-hidden="true">' + tr('COPY') + '</span></button>') +
      '</div>';
  }
  var ufOf = function (inp) { return inp && inp.closest ? inp.closest('.ix-uf') : null; };
  /* The whole address: the prefix plus what is typed (nothing typed: empty). An address with its own scheme (mailto:, ftp://) is kept as typed. */
  function linkValue(inp) {
    if (!inp) return '';
    var v = inp.value.trim(), f = ufOf(inp), px = f && f.hasAttribute('data-scheme') ? f.querySelector('.ix-uf-px') : null;
    if (!v || !px || /^[a-z][a-z0-9+.-]*:/i.test(v) && !/^[^:/]+:\d+(\/|$)/.test(v)) return v;
    return px.textContent + v;
  }
  function ufSplit(inp) {   // https:// or http:// at the start moves into the prefix; another scheme hides the prefix
    var f = ufOf(inp); if (!f) return;
    if (f.hasAttribute('data-strip')) { var w = inp.value.replace(/^\s*https?:\/\//i, ''); if (w !== inp.value) inp.value = w; return; }
    if (!f.hasAttribute('data-scheme')) return;
    var px = f.querySelector('.ix-uf-px'), m = /^\s*(https?):\/\/(.*)$/i.exec(inp.value);
    if (m) { if (px) px.textContent = m[1].toLowerCase() + '://'; inp.value = m[2]; }
    f.classList.toggle('ix-uf-raw', /^[a-z][a-z0-9+.-]*:/i.test(inp.value.trim()) && !/^[^:/]+:\d+(\/|$)/.test(inp.value.trim()));
  }
  function linkSet(inp, url) {
    if (!inp) return;
    var f = ufOf(inp), px = f && f.querySelector('.ix-uf-px');
    if (px && f.hasAttribute('data-scheme')) px.textContent = 'https://';
    inp.value = url || ''; ufSplit(inp);
  }
  function ufCopied(b, ok) {
    var tip = b.querySelector('.ix-uf-tip');
    clearTimeout(b.__t); var was = b.classList.contains('done'); b.classList.toggle('done', ok); if (was !== ok) { var sv = b.querySelector('svg'); if (sv) sv.outerHTML = ok ? UF_CHECK : UF_COPY; } if (tip) tip.textContent = ok ? tr('COPIED') : tr('COPY');
    b.setAttribute('aria-label', tr(ok ? 'Copied' : 'Copy')); if (ok) announce(tr('Copied'));
    if (ok) b.__t = setTimeout(function () { ufCopied(b, false); }, 1600);
  }
  /* the older copy command, for pages without the clipboard API: a hidden box holds the exact text (the field may show it spaced) */
  function legacyCopy(text) {
    var a = document.createElement('textarea'), ok = false, was = document.activeElement;
    a.value = text; a.setAttribute('readonly', ''); a.style.cssText = 'position:fixed;top:0;left:-9999px;opacity:0';
    ([].slice.call(document.querySelectorAll('dialog[open]')).pop() || document.body).appendChild(a); a.select();   // (1.89.16) inside an open window: the page behind it takes no focus try { a.setSelectionRange(0, text.length); } catch (e) {}
    try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
    a.remove(); if (was && was.focus) try { was.focus({ preventScroll: true }); } catch (e) {}
    return ok;
  }
  /* (1.89.16) the one way to copy text, for every page and Tools (HUB.copy): the answer is true when it worked. At a plain http address the
     browser has no clipboard for a page, and the older command does it. */
  function copyText(text) {
    var old = function () { return legacyCopy(text); };
    try { return (navigator.clipboard && window.isSecureContext ? navigator.clipboard.writeText(text) : Promise.reject()).then(function () { return true; }, old); } catch (x) { return Promise.resolve(old()); }
  }
  document.addEventListener('input', function (e) { var t = e.target; if (t && t.tagName === 'INPUT' && ufOf(t)) ufSplit(t); });
  document.addEventListener('click', function (e) {
    var b = e.target && e.target.closest ? e.target.closest('.ix-uf-px[data-uf-px], .ix-uf-cp, .ix-uf-open') : null;
    if (!b) return;
    var f = ufOf(b), inp = f && f.querySelector('input, textarea');
    if (b.classList.contains('ix-uf-px')) { b.textContent = b.textContent === 'https://' ? 'http://' : 'https://'; if (inp) inp.dispatchEvent(new Event('change', { bubbles: true })); return; }
    if (b.classList.contains('ix-uf-open')) { var u = linkValue(inp); if (/^https?:\/\//i.test(u)) window.open(u, '_blank', 'noopener'); else toast('Type the address first.'); return; }
    var text = b.hasAttribute('data-copy') ? b.getAttribute('data-copy') : linkValue(inp);
    if (!text) return;
    // only when copying fails is the text selected, with a note that fits the device
    copyText(text).then(function (ok) {
      if (ok) { ufCopied(b, true); return; }
      if (inp) { inp.focus(); inp.select(); }
      toast(matchMedia('(pointer: coarse)').matches ? 'Selected: tap and hold, then Copy.' : 'Selected: press Ctrl+C (Cmd+C on a Mac) to copy.');
    });
  });

  /* ---------- (1.72.0) Instant pages: each page keeps the last data it got from the server in this browser tab (sessionStorage), and
     shows it at once on the next visit while the fresh data loads. Only what the page got while you were logged in; locked tabs and
     locked Cards stay locked in it (scrambled, as the server sends them). It is gone when the tab closes, and Log Out clears it.
     While the old copy is on screen (html.ix-stale) the pencil waits: nothing can be edited until the fresh data is in. ---------- */
  var snap = {
    get: function (app) { try { var v = JSON.parse(sessionStorage.getItem('hub-snap-' + app) || 'null'); return v && v.d ? v.d : null; } catch (e) { return null; } },
    put: function (app, d) {
      try { if (d == null) sessionStorage.removeItem('hub-snap-' + app); else sessionStorage.setItem('hub-snap-' + app, JSON.stringify({ t: Date.now(), d: d })); }
      catch (e) { try { sessionStorage.removeItem('hub-snap-' + app); } catch (x) {} }   // too big for this browser: no copy, the page just loads as before
    },
    stale: function (on) { H.classList.toggle('ix-stale', !!on); }
  };
  document.addEventListener('click', function (e) {
    var t = e.target && e.target.closest ? e.target.closest('[data-hub=toggle]') : null;
    if (!t || editing()) return;
    var off = H.classList.contains('ix-offline');
    if (!off && !H.classList.contains('ix-stale')) return;
    e.preventDefault(); e.stopImmediatePropagation();
    toast(off ? 'You are offline: editing comes back when you are online.' : 'Loading the latest version first…');
  }, true);

  /* ---------- (1.72.0) Offline Reading: a switch per device (Settings > Overview > Start Here), off by default. On, a service worker
     (assets/offline-sw.js, served by api.php?action=sw so it may look after the whole site) keeps the pages and their last data in this
     browser, and shows them, read-only, when there is no connection. Log Out deletes the copy; switching it off deletes it and the worker. */
  var OFF_KEY = 'hub-offline', SW_URL = /api\.php\?action=sw(&|$)/;
  var theWorker = function (r) { var w = r.active || r.waiting || r.installing; return !!w && SW_URL.test(w.scriptURL); };
  var offline = {
    can: function () { return 'serviceWorker' in navigator && !!window.isSecureContext && !!window.caches; },
    on: function () { return ls.get(OFF_KEY) === '1'; },
    start: function () {
      if (!offline.can()) return Promise.resolve(false);
      return navigator.serviceWorker.register(CORE + 'api.php?action=sw' + (fast.want() ? '&fast=1' + (offline.on() ? '&keep=1' : '') : ''), { scope: ROOT }).then(function () { return true; }, function () { return false; });
    },
    stop: function () {
      var p = [];
      if ('serviceWorker' in navigator) p.push(navigator.serviceWorker.getRegistrations().then(function (rs) {
        return Promise.all(rs.filter(theWorker).map(function (r) { return r.unregister(); }));
      }));
      if (window.caches) p.push(caches.delete('hub-offline'), caches.delete('hub-pages'));
      return Promise.all(p).then(function () { return true; }, function () { return false; });
    },
    set: function (v) { ls.set(OFF_KEY, v ? '1' : null); 
      if (v) return offline.start().then(function (ok) { if (ok) offlineKeepPage(); return ok; });
      return offline.stop().then(function (ok) { return fast.want() ? offline.start() : ok; });   // Faster Pages stays
    },
    count: function () { return window.caches ? caches.open('hub-offline').then(function (c) { return c.keys(); }).then(function (k) { return k.length; }, function () { return 0; }) : Promise.resolve(0); }
  };
  /* ---------- (1.89.12) Faster Pages: Chrome and Edge prepare the next page before you press its tab (speculation-rules.json); Safari and
     Firefox can't, so there every tab waited for the server. For you, once logged in, the same worker keeps the empty page layouts on this
     device and shows them at once (assets/offline-sw.js). No data is in them, and no switch is needed. (Newer Safari says it supports
     speculation rules, but it only fetches the page as you press; document.prerendering tells who really prepares one.) ---------- */
  var fast = {
    want: function () { var c = 'serviceWorker' in navigator && navigator.serviceWorker.controller; return !!S.admin && offline.can() && !('prerendering' in document) && !(c && /\/demo\/sw\.js/.test(c.scriptURL)); },   // the live demo is one worker already
    warm: function () {   // the pages in the bar, when this one has settled
      navigator.serviceWorker.ready.then(function () {
        setTimeout(function () {
          var w = navigator.serviceWorker.controller; if (!w || !SW_URL.test(w.scriptURL)) return;
          w.postMessage({ warm: ['links', 'info', 'cards', 'tasks', 'files', 'settings'].filter(function (p) { return (S.off || []).indexOf(p) < 0; }).map(function (p) { return new URL(ROOT + 'web/' + p + '/', location.href).href; }) });
        }, 1200);
      }).catch(function () {});
    },
    /* the server is on another version than this page: the site was updated (or went back) after the layout was kept. Fetched again, once per version. */
    check: function (v) {
      var mine = ((me && /[?&]v=([^&#]+)/.exec(me.src)) || [])[1], c = navigator.serviceWorker && navigator.serviceWorker.controller;
      if (!v || !mine || v === mine || !c || !/[?&]fast=1/.test(c.scriptURL) || editing()) return;
      try { if (sessionStorage.getItem('hub-pages-v') === v) return; sessionStorage.setItem('hub-pages-v', v); } catch (e) { return; }
      caches.delete('hub-pages').then(function () { location.reload(); }, function () {});
    }
  };
  /* ---------- (1.89.10) Notifications on this device: what every page needs. The rest is in admin/40-notifications.js. hub-push holds the id
     the server gave this device. Logging out stops them on the server; after the next login this adds the device again by itself. */
  var PUSH_KEY = 'hub-push';
  var push = {
    can: function () { return 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && !!window.isSecureContext; },
    id: function (v) { if (v !== undefined) ls.set(PUSH_KEY, v); return ls.get(PUSH_KEY) || ''; },
    /* once in a tab, and after logging in: is this device still on the list, under this login? (Log Out removes the device of the login that ends) */
    start: function () {
      if (!S.admin || !push.id() || !push.can() || Notification.permission !== 'granted') return;
      try { if (sessionStorage.getItem(PUSH_KEY)) return; } catch (e) { return; }
      api('push').then(function (j) { if (j.ok && j.key && j.mine !== push.id()) return adminJs().then(function (m) { return m.pushOn(j.key, true); }); }).then(function () { sessionStorage.setItem(PUSH_KEY, '1'); }).catch(function () {});   // marked when it is done: a page that reloads right after a login must not lose it
    }
  };
  document.addEventListener('hub:login', function () { try { sessionStorage.removeItem(PUSH_KEY); } catch (e) {} push.start(); });
  /* no connection (the browser says so, or the worker had to show its copy): a note at the top, and editing waits (see the click guard above) */
  function offlineNote(on) {
    var was = H.classList.contains('ix-offline'); if (was === on) return;
    H.classList.toggle('ix-offline', on);
    var n = document.getElementById('ix-offl');
    if (on && !n && document.body) {
      n = document.createElement('div'); n.id = 'ix-offl'; n.setAttribute('role', 'status');
      n.textContent = tr('Offline: showing your last copy. Changes can’t be saved until you are back online.');
      document.body.appendChild(n);
    } else if (!on && n) n.remove();
    clearTimeout(backTimer);
    if (was && !on) backTimer = setTimeout(function () {   // back online: the page fetches everything fresh, once the connection has held for a moment (1.73.2: a flicker, or an "online" the browser reports too early, must not reload a page you are leaving)
      if (navigator.onLine !== false && !H.classList.contains('ix-offline') && !editing()) location.reload();
    }, 1500);
  }
  var backTimer = 0;
  addEventListener('offline', function () { offlineNote(true); });
  addEventListener('online', function () { offlineNote(false); });
  if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', function (e) {
    if (!e.data) return;
    if (e.data.hub === 'offline') offlineNote(true);
    if (e.data.hub === 'gone' && !editing()) location.reload();   // the server no longer gives this page: show what it does give
    if (e.data.hub === 'go' && !editing() && String(e.data.to).indexOf(new URL(ROOT, location.href).href) === 0) {   // a notification was pressed: this window goes there, unless you are in the middle of editing
      if (e.ports[0]) e.ports[0].postMessage(1);
      var same = location.href.split('#')[0] === e.data.to.split('#')[0]; location.href = e.data.to; if (same) location.reload();
    }
  });
  /* the worker may have started after this page loaded (the page where it was switched on, or a slow start): hand it what the page loaded */
  function offlineKeepPage() {
    navigator.serviceWorker.ready.then(function (reg) {
      var more = (performance.getEntriesByType ? performance.getEntriesByType('resource') : []).map(function (e) { return e.name; })
        .filter(function (n) { return n.indexOf(location.origin + '/') === 0; });
      var send = function () { if (reg.active) reg.active.postMessage({ keep: { page: location.href.split('#')[0], more: more } }); };
      if (reg.active && /[?&]fast=1$/.test(reg.active.scriptURL)) navigator.serviceWorker.addEventListener('controllerchange', send, { once: true });   // just switched on: the worker of Faster Pages is still there, the one that keeps data takes over in a moment
      else send();
    }).catch(function () {});
  }
  function offlineStart() {
    if (navigator.onLine === false) offlineNote(true);
    if (offline.on()) offline.start().then(function (ok) { if (ok) offlineKeepPage(); });
    else if (fast.want()) offline.start();
    else if (S.admin !== undefined && 'serviceWorker' in navigator && navigator.serviceWorker.controller && SW_URL.test(navigator.serviceWorker.controller.scriptURL)) offline.stop();   // switched off in another tab, or logged out
    if (fast.want()) { fast.check(S.v); fast.warm(); }
  }

  /* (1.87.3) The one "this page is private" screen, for a visitor on Cards, Tasks or Files (each page had its own copy, and Files its own look). */
  function privateScreen(title, why) {
    document.body.innerHTML = '<div id="ix-private"><div class="ix-ico"><svg viewBox="0 0 24 24"><path d="M5 11h14v10H5zM8 11V8a4 4 0 0 1 8 0v3"/></svg></div><h1></h1><p>' + tr('This page is private. Log in to see it.') + '</p><button type="button">' + tr('Log In') + '</button></div>';
    document.querySelector('#ix-private h1').textContent = tr(title);
    document.querySelector('#ix-private button').onclick = function () { login(why).then(function () { location.reload(); }, function () {}); };
    refresh();
  }
  window.HUB = {
    app: APP, tr: tr, trm: trm, trDom: trDom, loc: LOC, langFor: langFor, langMore: langMore, lang: LANG, langs: LANGS, state: function () { return S; }, login: login, logout: logout, settings: settings, toast: toast, undo: function (msg, run, ms) { toast(msg, false, false, { label: 'Undo', run: run, ms: ms }); }, theme: themeNow, setTheme: setTheme,
    isAdmin: function () { return !!S.admin; }, ready: function () { return refresh(); }, privateScreen: privateScreen, fetch: hubFetch, esc: esc, isHex: isHex, failWhy: failWhy,   // (1.86.20) one reason for a failed upload or save, on every page
    bufB64u: bufB64u, b64uBuf: b64uBuf, bookmarksHtml: bookmarksHtml,   // (1.61.0) for the passkey screens of Settings
    api: api,   // (1.60) the core API with the security token, for pages without their own (Tools' presets)
    menu: function (anchor, items) { popMenu(anchor, items.map(function (it) { return it.icon && ICON[it.icon] ? Object.assign({}, it, { icon: ICON[it.icon] }) : it; }), { page: true }); },   // (1.89.3) the shared pop-up menu for a page's own button (Links)
    stepper: stepper,   // (1.69.0) a flow of a few steps (Links import, Files share, the Home tour)
    linkField: linkField, linkValue: linkValue, linkSet: linkSet,   // (1.69.1) the link field (Links, Files share, Settings)
    findHook: function (fn) { FIND_HOOK = typeof fn === 'function' ? fn : null; },
    // (1.72.0) the Import Center hands what you chose to the page it goes to (sessionStorage, read once): Tasks, Info, Links or Cards
    importTake: function (to) {
      if (location.hash !== '#hub-import') return null;
      var p = null; try { p = JSON.parse(sessionStorage.getItem('hub-import') || 'null'); } catch (e) { p = null; }
      if (!p || p.to !== to) return null;
      try { sessionStorage.removeItem('hub-import'); history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
      return p;
    },   // (1.72.0) a page adds what only it can read (unlocked tabs) to the search
    snap: snap,   // (1.72.0) instant pages: the last data of a page in this tab
    /* (1.65.1) A page that needs the login (Settings when logged out): a card with the site's logo, a line and the Log In button, on a
       faint dot grid. One copy for every such page, styled by shell.css, so it never falls back to the browser's own grey button. */
    gate: function (host, title, text) {   // built from elements (textContent), so nothing is read as HTML
      if (S.setup) { title = 'Set Up Your Site'; text = 'This site has no password yet. Set one to start editing.'; }   // (1.86.19) a new site has nothing to log in with
      var el = function (tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt) e.textContent = txt; return e; };
      var wrap = el('div', 'ix-gate'), card = el('div', 'ix-gcard'), img = el('img', 'ix-llogo'), btn = el('button', 'ix-btn pri ix-wide');
      img.alt = ''; img.src = S.logo ? ROOT + S.logo : CORE + 'assets/brand/logo-192.png';
      btn.type = 'button'; btn.id = 'ix-glg'; var NS = 'http://www.w3.org/2000/svg', ic = document.createElementNS(NS, 'svg'), pa = document.createElementNS(NS, 'path'); ic.setAttribute('viewBox', '0 0 24 24'); ic.setAttribute('aria-hidden', 'true'); pa.setAttribute('d', ICON.key); ic.appendChild(pa); btn.appendChild(ic); btn.appendChild(document.createTextNode(' ' + tr(S.setup ? 'Set Up Your Site' : 'Log In')));
      btn.onclick = function () { login().then(function () { location.reload(); }, function () {}); };
      card.append(img, el('h1', '', tr(title)), el('p', '', tr(text)), btn); wrap.appendChild(card);
      host.replaceChildren(wrap);
    },
    showKeys: function () { showKeys(); },   // (1.65.1) Settings > General opens the list too
    mountSettings: function (host, hash) { return adminJs().then(function (m) { m.mount(host, hash); }, function () {}); },   // the Settings page hands its element to the admin part
    tz: function () { return S.tz || 'Asia/Kolkata'; },   // the site's time zone (Settings > General)
    settingsWindow: function (d, spec) { if (spec) return settingsWindow(d, spec); d.classList.add('ix-sdlg'); sdlgBuild(d); },   // (1.86.5) with spec: drawn from plain data (40-settings-windows.js)
    /* (1.89.2) The line at the bottom of Info, Cards and Tasks: shown only when it says something you need to know (a save that failed, offline).
       "Saved to your server" and "Saving" stay in the page for the page's own code, but are not shown. */
    /* (1.89.16) the currencies Cards and Tasks offer, [code, name]; the browser knows the names */
    currencies: function () {
      var n = null; try { n = new Intl.DisplayNames([LOC || 'en'], { type: 'currency' }); } catch (e) {}
      return 'INR USD EUR GBP AED AUD BRL CAD CHF CNY CZK DKK HKD HUF IDR ILS JPY KRW MXN MYR NOK NZD PHP PLN SAR SEK SGD THB TRY TWD VND ZAR'.split(' ').map(function (c) { return [c, (n ? n.of(c) + ' ' : '') + '(' + c + ')']; });
    },
    copy: copyText,
    savedLine: function (el, text) {
      el.textContent = trm(text);   // (what follows goes by the English words)
      el.hidden = !text || /^(Saved (to your|on the) server|Saving…|Loading…|Checking for updates…|Locked$)/.test(text);
    },
    /* (1.65.0) Numbers roll up to their value when a page opens (about 0.6 s): the first number in each element, in its own format (Indian or
       Western digit groups, decimals, a currency sign or a unit around it). Reduce motion, or a number that is not shown: no animation. */
    countUp: function (els) {
      if (reduced()) return;
      [].forEach.call(els || [], function (el) {
        var tw = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), n, m;
        while ((n = tw.nextNode())) if ((m = /\d[\d,]*(?:\.\d+)?/.exec(n.nodeValue))) break;
        if (!n || !m || !el.offsetParent) return;
        var raw = m[0], to = parseFloat(raw.replace(/,/g, '')), dec = (raw.split('.')[1] || '').length;
        var loc = /,/.test(raw) ? (/\d,\d{2},\d{3}/.test(raw) ? 'en-IN' : 'en-US') : null, pre = n.nodeValue.slice(0, m.index), post = n.nodeValue.slice(m.index + raw.length);
        var fmt = function (v) { return loc ? v.toLocaleString(loc, { minimumFractionDigits: dec, maximumFractionDigits: dec }) : v.toFixed(dec); };
        if (!(to > 0)) return;
        var t0 = performance.now(), node = n;
        (function step(t) {
          var k = Math.min(1, (t - t0) / 600), e = 1 - Math.pow(1 - k, 3);
          node.nodeValue = pre + fmt(k < 1 ? (dec ? to * e : Math.round(to * e)) : to) + post;
          if (k < 1) requestAnimationFrame(step); else node.nodeValue = pre + raw + post;
        })(t0);
      });
    },
    settingsParts: function (parts) { var t = document.createElement('template'); t.innerHTML = settingsParts(parts); return [].slice.call(t.content.childNodes); },   // (1.86.6) the same parts and rows for a page that draws its own window (Files)
    settingsRows: function (body, heads) { sdlgDecorate(body, heads || 'h3,h4'); }   // (1.61.6) cards and tiles for a body a page draws itself (Files Settings)   // (1.61.6) a Settings window made later by a page (Import and Export, Files Settings) gets the same look
  };
})();

/* ---------- 14. HubVault: the encryption of encrypted tabs, shared by Links, Info and Settings (1.53.2) ----------
   One copy of what those three pages each carried before. Nothing here talks to the server.
   - A tab key is 32 random bytes. The server keeps it only "wrapped": AES-256-GCM with a key made from your password or
     passphrase (PBKDF2-SHA256, 600,000 rounds, 16-byte salt). Stored as {v: 1, salt, iter, wrap: base64(iv + ciphertext)},
     with "login": true when the website password wraps it, and "rec": the same key wrapped with the recovery code.
   - Text of an encrypted tab is "enc1:" + base64(12-byte iv + AES-256-GCM ciphertext).
   - "Keep unlocked on this device": the tab key is kept in this browser's IndexedDB ("hub-vault", store "k"), encrypted with a
     device key that cannot be read out of the browser. Each page keeps its own record (Links "links", Info "dev").
   The format must never change without a way to open the old one: tests/fixtures/vault-vectors.json was made by the code
   before this file, and pages_test P49 opens it with this one. */
(function () {
  'use strict';
  var ENC = 'enc1:', ITER = 600000;
  var te = new TextEncoder(), td = new TextDecoder();
  var ok = function () { return !!(window.isSecureContext && window.crypto && crypto.subtle); };
  var b64 = function (u) { var s = ''; for (var i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s); };
  var ub64 = function (s) { var b = atob(s), u = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
  var rnd = function (n) { return crypto.getRandomValues(new Uint8Array(n)); };
  var isEnc = function (s) { return typeof s === 'string' && s.indexOf(ENC) === 0; };
  /* the key made from a password or passphrase */
  function kek(pass, salt, iter) {
    return crypto.subtle.importKey('raw', te.encode(pass), 'PBKDF2', false, ['deriveKey']).then(function (base) {
      return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: salt, iterations: iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    });
  }
  /* wraps a raw tab key with a password; login: true when it is the website password */
  function wrap(raw, pass, login) {
    var salt = rnd(16), iv = rnd(12);
    return kek(pass, salt, ITER).then(function (k) { return crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, k, raw); }).then(function (ct) {
      ct = new Uint8Array(ct); var w = new Uint8Array(12 + ct.length); w.set(iv); w.set(ct, 12);
      var v = { v: 1, salt: b64(salt), iter: ITER, wrap: b64(w) }; if (login) v.login = true; return v;
    });
  }
  /* the raw key from one wrap, or null when the password does not fit (or the wrap is damaged) */
  function unwrapOne(x, pass) {
    return Promise.resolve().then(function () {
      var w = ub64(x.wrap);
      return kek(pass, ub64(x.salt), x.iter).then(function (k) { return crypto.subtle.decrypt({ name: 'AES-GCM', iv: w.subarray(0, 12) }, k, w.subarray(12)); });
    }).then(function (r) { return new Uint8Array(r); }, function () { return null; });
  }
  var normRec = function (s) { return String(s).replace(/[\s-]/g, '').toUpperCase(); };   // a recovery code may be typed with dashes, spaces or small letters
  /* the raw key from the password, else from the recovery code; null when neither fits */
  function unwrap(v, pass) {
    return unwrapOne(v, pass).then(function (raw) { return raw || (v && v.rec ? unwrapOne(v.rec, normRec(pass)) : null); });
  }
  /* the tab key, usable but never readable again; decryptOnly for pages that only open text */
  function useKey(raw, decryptOnly) { return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, decryptOnly ? ['decrypt'] : ['encrypt', 'decrypt']); }
  function seal(key, text) {
    var iv = rnd(12);
    return crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, key, te.encode(text)).then(function (ct) {
      ct = new Uint8Array(ct); var w = new Uint8Array(12 + ct.length); w.set(iv); w.set(ct, 12);
      return ENC + b64(w);
    });
  }
  /* one layer: the text inside "enc1:...". Rejects when the key does not fit. */
  function unseal(key, s) {
    return Promise.resolve().then(function () {
      var w = ub64(s.slice(ENC.length));
      return crypto.subtle.decrypt({ name: 'AES-GCM', iv: w.subarray(0, 12) }, key, w.subarray(12));
    }).then(function (r) { return td.decode(r); });
  }
  /* text that may have been encrypted more than once (it happened when a tab lost its encrypted mark): up to 5 layers */
  function openDeep(key, s) {
    var n = 0;
    var step = function (x) {
      if (!isEnc(x)) return Promise.resolve(x);
      if (++n > 5) return Promise.reject(new Error('too many layers'));
      return unseal(key, x).then(step);
    };
    return step(s);
  }
  /* "keep unlocked on this device" */
  function devDb() {
    return new Promise(function (res, rej) { var q = indexedDB.open('hub-vault', 1);
      q.onupgradeneeded = function () { q.result.createObjectStore('k'); }; q.onsuccess = function () { res(q.result); }; q.onerror = function () { rej(q.error); }; q.onblocked = function () { rej(0); }; });
  }
  function devOp(mode, fn) {
    return devDb().then(function (db) {
      return new Promise(function (res, rej) { var t = db.transaction('k', mode), q = fn(t.objectStore('k'));
        t.oncomplete = function () { res(q && q.result); }; t.onerror = t.onabort = function () { rej(t.error); }; })
        .then(function (r) { db.close(); return r; }, function (e) { db.close(); throw e; });   // closed at once, so a log out elsewhere can delete it
    });
  }
  function devSave(name, raw) {
    return crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']).then(function (dk) {
      var iv = rnd(12);
      return crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv }, dk, raw).then(function (ct) { return devOp('readwrite', function (st) { return st.put({ dk: dk, iv: iv, ct: new Uint8Array(ct) }, name); }); });
    }).then(function () {}, function () {});
  }
  function devLoad(name) {
    return devOp('readonly', function (st) { return st.get(name); }).then(function (r) {
      if (!r || !r.dk) return null;
      return crypto.subtle.decrypt({ name: 'AES-GCM', iv: r.iv }, r.dk, r.ct).then(function (x) { return new Uint8Array(x); });
    }).catch(function () { return null; });
  }
  function devForget(name) { return devOp('readwrite', function (st) { return st.delete(name); }).catch(function () {}); }
  function devDropAll() { try { indexedDB.deleteDatabase('hub-vault'); } catch (e) {} }
  /* "Keep unlocked on this device" for one page (Links, Info): whether it is on (a switch kept in localStorage, on unless turned off),
     the kept key, and opening the tabs right after a login. dropAll: forgetting the key deletes every page's kept key, not only this one. */
  function keeper(name, switchKey, dropAll) {
    function on() { try { return localStorage.getItem(switchKey) !== '0'; } catch (e) { return true; } }
    function clear() { return dropAll ? devDropAll() : devForget(name); }
    return {
      on: on,
      set: function (v) { try { v ? localStorage.removeItem(switchKey) : localStorage.setItem(switchKey, '0'); } catch (e) {} },
      save: function (raw) { return devSave(name, raw); },
      load: function () { return devLoad(name); },
      clear: clear,
      // Just logged in: the password was typed, so a key that uses it is opened and kept right away. getVault() gives the stored vault record.
      afterLogin: function (pw, getVault) {
        if (!pw || !ok() || !on()) return Promise.resolve();
        return Promise.resolve().then(getVault).then(function (v) {
          if (!v || !v.login) return;
          return unwrap(v, pw).then(function (raw) { if (raw) return devSave(name, raw).then(function () { raw.fill(0); }); });
        }).catch(function () {});
      }
    };
  }
  window.HubVault = { keeper: keeper, ENC: ENC, ok: ok, b64: b64, ub64: ub64, rnd: rnd, isEnc: isEnc, kek: kek, wrap: wrap, unwrapOne: unwrapOne, unwrap: unwrap, normRec: normRec,
    useKey: useKey, seal: seal, unseal: unseal, openDeep: openDeep, devSave: devSave, devLoad: devLoad, devForget: devForget, devDropAll: devDropAll };
  /* (1.74.2) sliders: --p, the part of the track to fill, follows the value (the look is in shell.css). It is set when a slider moves, appears,
     or a window opens with new values in it. */
  function fillRanges() {
    document.querySelectorAll('input[type=range]').forEach(function (r) {
      var mn = +r.min || 0, mx = r.max === '' ? 100 : +r.max, v = (mx > mn ? Math.min(100, Math.max(0, (+r.value - mn) / (mx - mn) * 100)) : 0).toFixed(1) + '%';
      if (r.style.getPropertyValue('--p') !== v) r.style.setProperty('--p', v);
    });
  }
  var fillT = 0;
  function fillQ() { if (!fillT) fillT = requestAnimationFrame(function () { fillT = 0; fillRanges(); }); }
  document.addEventListener('input', function (e) { if (e.target && e.target.type === 'range') fillQ(); }, true);
  new MutationObserver(fillQ).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['open', 'hidden'] });
  fillQ();
})();

/* ---------- 16. HubSite: the site key (1.61.0) ----------
   One random 32-byte key, made in this browser, that locks what the pages keep for you: Files, Cards and Tools' saved presets.
   Same scheme as the tab keys of Info and Links (section 14): the server only holds it wrapped with the encryption passphrase (and a
   second time with the recovery key), in site-data/core/site-vault.php. It never sees the key or the passphrase for this.
   - HubSite.key() gives the key (a CryptoKey that cannot be read out), asking for the passphrase once per page visit; "Keep unlocked
     on this device" keeps it in this browser's IndexedDB like the tabs do (record "site").
   - HubSite.seal(text) / open(text): "enc1:" + base64(12-byte iv + AES-256-GCM), the same text as an encrypted tab.
   - Errors carry .code: login, nopass (no passphrase yet), insecure (not https), cancel, wrongkey, server. */
(function () {
  'use strict';
  var V = window.HubVault, NAME = 'site';
  var cached = null, cachedKid = '', fromDevice = false, stat = null, asking = null;
  var K = function () { return window.__ixShell; };
  var kidOf = function (raw) { return crypto.subtle.digest('SHA-256', raw).then(function (h) { return Array.prototype.map.call(new Uint8Array(h).subarray(0, 8), function (b) { return ('0' + b.toString(16)).slice(-2); }).join(''); }); };
  var fail = function (code, msg) { var e = new Error(msg || code); e.code = code; return e; };
  var core = function (a, b) { return window.HUB.api(a, b); };
  var get = function (u) { return window.HUB.fetch(K().ROOT + 'web/' + u, { credentials: 'same-origin', cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }, function () { return null; }); };

  /* {vault, pp, use}: what the server holds (the wrapped key, whether a passphrase is set, what is locked with the key) */
  function status(force) {
    if (stat && !force) return stat;
    var p = stat = core('sv_get').then(function (j) {
      if (j._status === 401) throw fail('login', 'Log in first.');
      if (!j.ok) throw fail('server', j.error || 'Could not read the key.');
      return j;
    });
    p.catch(function () { if (stat === p) stat = null; });
    return p;
  }
  function useRaw(raw, keep) {
    return Promise.all([V.useKey(raw), kidOf(raw)]).then(function (r) {
      var done = keep ? V.devSave(NAME, raw) : Promise.resolve();
      return done.then(function () { raw.fill(0); cached = r[0]; cachedKid = r[1]; fromDevice = false; return r[0]; });
    });
  }
  /* is this the passphrase of the tabs (Info or Links)? Used when the site key does not exist yet, so a typo can't make a new key. */
  function checkPassphrase(pass) {
    return Promise.all([get('info/api.php'), get('links/api.php?action=get')]).then(function (r) {
      var iv = r[0] && r[0].page && r[0].page.vault && r[0].page.vault.wrap ? r[0].page.vault : null;
      var ls = r[1] && r[1].data && r[1].data.settings, lv = ls && ls.vault && ls.vault.wrap ? ls.vault : null;
      var list = [iv, lv].filter(Boolean);
      if (!list.length) return null;   // nothing to check it against: the caller asks for it twice
      return Promise.all(list.map(function (v) { return V.unwrapOne(v, pass); })).then(function (raws) {
        raws.forEach(function (x) { if (x) x.fill(0); });
        return raws.some(Boolean);
      });
    });
  }
  /* the one dialog: unlock (the key exists) or set up (it does not yet; needs the website password too) */
  function ask(st) {
    if (asking) return asking;
    var K0 = K(), setup = !st.vault;
    asking = new Promise(function (res, rej) {
      var settled = false;
      var done = function (fn, v) { if (settled) return; settled = true; asking = null; K0.beforeClose = null; fn(v); };
      K0.openDlg('<div class="ix-ico">' + K0.svg(K0.ICON.lock) + '</div><h2>' + (setup ? (st.pp ? 'Lock Files and Cards' : 'Set Up Encryption') : 'Unlock Your Data') + '</h2>' +
        '<p>' + (setup ? (st.pp ? 'Your passphrase is already set. Type it once more, with your website password, to lock this page the same way. This happens once.' : 'Your data is locked in this browser. The server only holds scrambled data.')
                       : 'Type your passphrase (or recovery key) to open your data.') + '</p>' +
        '<form id="ix-skf"><label for="ix-skp">Encryption Passphrase' + (setup ? '' : ' or Recovery Key') + '</label><input type="password" id="ix-skp" autocomplete="off" autofocus>' +
        (setup ? '<label for="ix-skw">Website Password</label><input type="password" id="ix-skw" autocomplete="current-password"><p class="ix-note">To confirm that it is you.</p>' : '') +
        '<label class="ix-chk"><input type="checkbox" id="ix-skk"> Keep unlocked on this device</label>' +
        '<p class="ix-err" id="ix-ske" role="alert"></p><div class="ix-acts"><button type="button" class="ix-btn" data-ix="close">Cancel</button><button class="ix-btn pri" id="ix-skg">' + (setup ? 'Set Up' : 'Unlock') + '</button></div></form>');
      K0.beforeClose = function () { done(rej, fail('cancel', 'Cancelled.')); };
      var d = K0.dollar, err = function (t) { d('#ix-ske').textContent = t; };
      d('#ix-skf').onsubmit = function (e) {
        e.preventDefault(); err('');
        var pass = d('#ix-skp').value, keep = d('#ix-skk').checked, btn = d('#ix-skg');
        if (!pass) return err(setup ? 'Type your encryption passphrase.' : 'Type your encryption passphrase or recovery key.');
        btn.disabled = true;
        var finish = function (k) { K0.beforeClose = null; K0.closeDlg(true); done(res, k); };
        var oops = function (x) { btn.disabled = false; err(x && x.user ? x.message : "Can't reach the server. Nothing was changed."); };
        if (!setup) {
          V.unwrap(st.vault, pass).then(function (raw) {
            if (!raw) { btn.disabled = false; return err("That doesn't open it. Check the passphrase (or the recovery key)."); }
            return useRaw(raw, keep).then(finish);
          }, oops); return;
        }
        var site = d('#ix-skw').value;
        if (!site) { btn.disabled = false; return err('Type your website password.'); }
        checkPassphrase(pass).then(function (ok) {
          if (ok === false) { btn.disabled = false; return err("That isn't your encryption passphrase."); }
          var raw = V.rnd(32);
          return Promise.all([V.wrap(raw, pass, false), kidOf(raw)]).then(function (w) {
            var nv = w[0]; nv.kid = w[1];
            return core('sv_save', { vault: nv, prev: '', password: site }).then(function (j) {
              if (!j.ok) { raw.fill(0); var e2 = new Error(j._status === 401 ? "That isn't your website password." : (j.error || 'Could not save the key.')); e2.user = true; throw e2; }
              stat = null; return useRaw(raw, keep).then(finish);
            });
          });
        }).catch(oops);
      };
    });
    return asking;
  }
  function key(o) {
    o = o || {};
    if (cached) return Promise.resolve(cached);
    return status().then(function (st) {
      if (!V.ok()) throw fail('insecure', 'Encryption needs a secure (https) connection.');
      if (!st.pp) throw fail('nopass', 'Set an encryption passphrase first (Settings, Security, Encryption).');
      var dev = st.vault ? V.devLoad(NAME) : Promise.resolve(null);
      return dev.then(function (raw) {
        if (raw) {   // a remembered key that is not this vault's (the key was made again) is dropped, and the passphrase asked for
          return kidOf(raw).then(function (kid) {
            if (st.vault.kid && kid !== st.vault.kid) { raw.fill(0); return V.devForget(NAME).then(function () { if (o.ask === false) throw fail('locked', 'Locked.'); return status(true).then(ask); }); }
            return V.useKey(raw).then(function (k) { raw.fill(0); cached = k; cachedKid = kid; fromDevice = true; return k; });
          });
        }
        if (o.ask === false) throw fail('locked', 'Locked.');
        return status(true).then(ask);   // the newest wrap (it can have changed on another device since this page loaded)
      });
    });
  }
  /* an old device record that no longer fits (the key was made again): forget it and ask */
  function relock() { cached = null; cachedKid = ''; fromDevice = false; return V.devForget(NAME); }
  function withKey(fn) {
    return key().then(function (k) {
      return fn(k).catch(function (e) {
        if (!fromDevice || (e && e.code)) throw e;
        return relock().then(key).then(fn);   // the remembered key did not fit: ask once with the dialog
      });
    });
  }
  function seal(text) { return withKey(function (k) { return V.seal(k, String(text)); }); }
  function open(text) {
    return withKey(function (k) { return V.openDeep(k, text); }).catch(function (e) { if (e && e.code) throw e; throw fail('wrongkey', "That doesn't open with your key."); });
  }
  function sealJson(o) { return seal(JSON.stringify(o)); }
  function openJson(s) { return open(s).then(function (t) { return JSON.parse(t); }); }
  /* (1.80.2) Attach File: Tasks and Cards pick a file from Files and get a link that opens it there. The names are opened here with the site key,
     as in Files; nothing but the id goes into the link. Resolves {id, name, link}, or null when closed. */
  function pickFile() {
    return key().then(function () {
      return window.HUB.fetch(new URL('../files/api.php?action=list', location.href).href, { cache: 'no-store' }).then(function (r) { return r.json(); });
    }).then(function (j) {
      var items = (j.items || []).filter(function (i) { return i.t === 'f' && i.del === 0 && !i.up && i.m; });
      return Promise.all(items.map(function (i) { return openJson(i.m).then(function (m) { return { id: i.id, name: m.n, size: m.s, at: m.mt || i.at * 1000 }; }, function () { return null; }); }));
    }).then(function (all) {
      var list = all.filter(Boolean).sort(function (a, b) { return b.at - a.at; });
      return new Promise(function (done) {
        var d = document.createElement('dialog'); d.className = 'ix-fp'; d.setAttribute('aria-labelledby', 'ix-fpt');
        var h = document.createElement('h2'); h.id = 'ix-fpt'; h.textContent = HUB.tr('Attach a File');
        var q = document.createElement('input'); q.type = 'search'; q.placeholder = HUB.tr('Search Your Files'); q.setAttribute('aria-label', q.placeholder); q.autocomplete = 'off';
        var ul = document.createElement('div'); ul.className = 'ix-fpl';
        var x = document.createElement('button'); x.type = 'button'; x.className = 'ix-fpx'; x.textContent = HUB.tr('Cancel');
        var fin = function (v) { d.close(); d.remove(); done(v); };
        function draw() {
          var w = q.value.trim().toLowerCase(); ul.textContent = ''; var n = 0;
          list.forEach(function (f) {
            if (w && f.name.toLowerCase().indexOf(w) < 0) return; if (++n > 200) return;
            var b = document.createElement('button'); b.type = 'button'; b.textContent = f.name;
            b.onclick = function () { fin({ id: f.id, name: f.name, link: new URL('../files/#file=' + f.id, location.href).href }); }; ul.appendChild(b);
          });
          if (!n) { var e = document.createElement('p'); e.textContent = HUB.tr(list.length ? 'No file has that name.' : 'There are no files in Files yet.'); ul.appendChild(e); }
        }
        q.oninput = draw; x.onclick = function () { fin(null); }; d.addEventListener('cancel', function (e) { e.preventDefault(); fin(null); });
        d.append(h, q, ul, x); document.body.appendChild(d); draw(); d.showModal(); q.focus();
      });
    });
  }
  window.HubSite = { pickFile: pickFile, key: key, status: status, seal: seal, open: open, sealJson: sealJson, openJson: openJson, relock: relock, isSealed: V.isEnc,
    unlocked: function () { return !!cached; }, kid: function () { return cachedKid; }, forget: function () { cached = null; cachedKid = ''; stat = null; return V.devForget(NAME); } };
})();
