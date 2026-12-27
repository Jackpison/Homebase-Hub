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

