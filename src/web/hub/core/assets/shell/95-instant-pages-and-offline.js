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
