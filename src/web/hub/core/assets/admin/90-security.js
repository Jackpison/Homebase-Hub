  /* (1.86.0) Security in three parts, one under the other, with no tabs: Login (the password, one Second Step choice and passkeys),
     Lock Private Data (the passphrase with its recovery key) and Devices (where you are logged in, the trusted browsers among them).
     Two things count: a Second Step at login, and Lock Private Data. HTTPS is the host's setting: it shows as a warning only while it is
     off. Old addresses like #security/two-step-login scroll to the part that now holds it.
     (1.86.1) Each part is one box of rows, with where it stands beside its heading; a button on a row opens what it needs under that row. */
  var SEC_PART = { login: 'login', 'sign-in': 'login', password: 'login', passkeys: 'login', 'two-step-login': 'login', 'telegram-login-approval': 'login', 'login-approval': 'login',
                   data: 'data', 'data-protection': 'data', encryption: 'data', devices: 'dev', 'trusted-browsers': 'dev', dev: 'dev' };
  var STEP2 = { off: tr('Off'), app: tr('Authenticator App'), tg: tr('Telegram Tap'), both: tr('Both') };
  function pSecurity(p) {
    var head = function (id, t) { return '<div class="ix-sect" id="ix-sp-' + id + '">' + t + '<span class="ix-secp" data-sp="' + id + '"></span></div>'; };
    p.innerHTML = '<div id="ix-sov"></div>' +
      head('login', tr('Login')) + '<div class="ix-autob ix-secb"><div data-body="pw"></div><div data-body="ss"></div><div data-body="pk"></div><div data-body="lo"></div></div>' +
      head('data', tr('Lock Private Data')) + '<div class="ix-autob ix-secb" data-body="enc"></div>' +
      head('dev', tr('Devices')) + '<div class="ix-autob ix-secb" data-body="dev"></div>';
    var body = function (k) { return p.querySelector('[data-body="' + k + '"]'); };
    var st = { vault: null, sv: null, svUse: [], pk: [], pkSecure: false, tabs: 0, bk: {}, ap: { trusted: [] }, want: null, open: {} };
    var jump = SEC_PART[TABSEL.security]; st.open.pk = TABSEL.security === 'passkeys'; st.open.enc = /^(encryption|data-protection)$/.test(TABSEL.security || ''); delete TABSEL.security;   // an old tab address: scroll to its part once (#security/passkeys opens them)

    /* an old address scrolls to its part once the parts have their height: after the first drawing, and again when Devices has its list (it comes last) */
    function toPart(last) { if (jump && jump !== 'login') { var h = p.querySelector('#ix-sp-' + jump); if (h) h.scrollIntoView({ block: 'start' }); } if (last) jump = null; }
    function secondState() { return S.twoStep && st.ap.on ? 'both' : S.twoStep ? 'app' : st.ap.on ? 'tg' : 'off'; }
    function overview() {
      var ss = secondState(), dataOn = encOn() && st.rec, key = ss + (dataOn ? 1 : 0);
      if (st.ovKey !== undefined && st.ovKey !== key) ovFresh();   // the count in the header and the menu follows a change
      st.ovKey = key;
      p.querySelector('#ix-sov').innerHTML = S.https ? '' : location.protocol === 'https:' ? '<div class="ix-checks ix-secw">' + checkRow('warn', '!', tr('Your Proxy Is Not Listed'), tr('You are on HTTPS, but the site can\'t tell, so passkeys don\'t work. Settings > Health shows the line to add.')) + '</div>' : '<div class="ix-checks ix-secw">' + checkRow('warn', '!', tr('This Page Is Not Using HTTPS'), tr('Turn on SSL with your host. On a home server without a domain, Tailscale gives it a private https address (the Install page on the website has the steps). With a domain, use a reverse proxy such as Caddy or Nginx Proxy Manager. Files, locked data and passkeys need it.')) + '</div>';
      var pill = function (id, txt, cls) { var e = p.querySelector('[data-sp="' + id + '"]'); if (e) { e.textContent = txt; e.className = 'ix-secp ix-pill ' + cls; } };
      pill('login', ss === 'off' ? tr('Second Step Off') : tr('Second Step') + ': ' + STEP2[ss], ss === 'off' ? 'warn' : 'good');
      pill('data', dataOn ? tr('Locked') : encOn() ? tr('Recovery Key Missing') : tr('Not Locked'), dataOn ? 'good' : 'warn');
      var lo = body('lo').querySelector('.ix-lockt');
      if (lo) lo.innerHTML = '<p><b>' + tr('No phone with you?') + '</b> ' + (S.twoStep ? tr('Type one of your recovery codes instead of the 6-digit code.') : tr('With the Authenticator App on, a recovery code can stand in for the code.')) + '</p>' +
        '<p>' + tr('<b>Telegram can\'t be reached?</b> The login goes through, because the password was already right.') + '</p>' +
        '<p>' + tr('<b>Locked out completely?</b> In your hosting file manager, delete {file1} (the Telegram tap) or {file2} (the password and the app code), then open the site right away and choose a new password.', { file1: '<code>site-data/core/login-approval.php</code>', file2: '<code>site-data/core/auth.php</code>' }) + '</p>';
    }
    /* (1.86.1) one way to open a row: a button with data-xo opens the part under its row (and reads Cancel or Close while it is open) */
    function load() {
      return Promise.all([
        fetch(ROOT + 'web/info/api.php', { credentials: 'same-origin', cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }),
        api('bkkey').catch(function () { return {}; }), api('approval').catch(function () { return {}; }),
        fetch(ROOT + 'web/links/api.php?action=get', { credentials: 'same-origin', cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }),
        api('sv_get').catch(function () { return {}; }), api('pk_list').catch(function () { return {}; })
      ]).then(function (r) {
        var info = r[0];
        st.pk = r[5] && r[5].ok ? r[5].keys : []; st.pkSecure = !!(r[5] && r[5].secure);
        st.sv = r[4] && r[4].ok && r[4].vault && r[4].vault.wrap ? r[4].vault : null; st.svUse = (r[4] && r[4].use) || [];
        st.vault = info && info.page && info.page.vault || null;
        st.info = info; st.tabs = info && info.tabs ? info.tabs.filter(function (t) { return t.enc; }).length : 0;
        st.bk = r[1] && r[1].ok ? r[1] : {}; st.ap = r[2] && r[2].ok ? r[2] : { trusted: [] };
        st.lenc = r[3] && r[3].data && r[3].data.tabs ? r[3].data.tabs.filter(function (t) { return typeof t.enc === 'string'; }).length : 0;
        st.lvault = r[3] && r[3].data && r[3].data.settings && r[3].data.settings.vault && r[3].data.settings.vault.wrap ? r[3].data.settings.vault : null;
        st.rec = !!((st.vault && st.vault.rec) || (st.lvault && st.lvault.rec) || (st.sv && st.sv.rec));
        st.recGap = st.rec && ((st.vault && !st.vault.rec) || (st.lvault && !st.lvault.rec) || (st.sv && !st.sv.rec));   // a key made before the site key existed does not cover it
        overview(); drawEnc(); drawPk(); drawSecond(); drawDevices();
        toPart();
      });
    }
    secRefresh = function () { overview(); };

    /* Password: one row; Change Password opens the form under it */
    body('pw').innerHTML = rowCard({ ic: ICON.key, title: tr('Website Password'), desc: tr('One password opens every page. Changing it logs out your other devices.'),
      act: '<button type="button" class="ix-btn" id="ix-cpo" data-xo="pw">' + tr('Change Password') + '</button>', hide: true,
      body: '<form id="ix-cp"><div class="ix-frm">' + ecField('ix-cur', tr('Current Password'), 'password', 'current-password') + ecField('ix-n1', tr('New Password'), 'password', 'new-password') + ecField('ix-n2', tr('Type It Again'), 'password', 'new-password') + '</div>' +
        '<div class="ix-fact"><div class="ix-meterw" id="ix-pwm"><div class="ix-meter"><i></i></div><small></small></div><button class="ix-btn pri">' + tr('Change Password') + '</button></div><p class="ix-err" id="ix-cpe"></p></form>' });
    bindRows(body('pw'), st.open);
    /* Locked Out? is the last row of Login: what to do without your phone, without Telegram, or with no way in */
    body('lo').innerHTML = rowCard({ cls: 'ix-quiet', ic: ICON.info, title: tr('Locked Out?'), desc: tr('What to do without your phone, without Telegram, or with no way in at all.'),
      act: '<button type="button" class="ix-btn" data-xo="lo" data-xc="' + tr('Close') + '">' + tr('Show') + '</button>', hide: true, body: '<div class="ix-lockt"></div>' });
    bindRows(body('lo'), st.open);
    p.querySelector('#ix-n1').oninput = function () {
      var r = pwScore(this.value), m = p.querySelector('#ix-pwm'), bar = m.querySelector('i');
      m.classList.toggle('on', !!this.value); bar.style.width = this.value ? r.pct + '%' : '0'; bar.className = r.cls; m.querySelector('small').textContent = this.value ? r.label : '';
    };
    p.querySelector('#ix-cp').onsubmit = function (e) {
      e.preventDefault(); var er = p.querySelector('#ix-cpe');
      if (p.querySelector('#ix-n1').value !== p.querySelector('#ix-n2').value) { er.textContent = tr("The two new passwords don't match."); return; }
      var cur = p.querySelector('#ix-cur').value, nw = p.querySelector('#ix-n1').value, btn = e.target.querySelector('button.pri');
      btn.disabled = true; er.textContent = tr('Changing…');
      Promise.all([rewrapVault(cur, nw), rewrapLinks(cur, nw)]).then(function (r) {
        var v = r[0], lv = r[1];
        return api('password', { current: cur, password: nw, vault: v ? v.vault : null, prev: v ? v.prev : '', linksVault: lv ? lv.vault : null, linksPrev: lv ? lv.prev : '' }).then(function (j) {
          if (!j.ok) { er.textContent = trm(j.error); return; }
          S.csrf = j.csrf; e.target.reset(); p.querySelector('#ix-n1').oninput();
          var also = [];
          if (j.vault) also.push(tr('Info\'s encrypted tabs use the new password too.'));
          if (j.links) also.push(tr('Links\' encrypted tabs use the new password too.'));
          if (j.backup) also.push(tr('New encrypted backups use the new password; files made before today still open with the old one.'));
          er.innerHTML = '<span class="ix-ok">' + esc([tr('Password changed. Other devices are logged out.')].concat(also).join(' ')) + '</span>';
          load();
        });
      }).catch(function () { er.textContent = tr("Can't reach the server. Nothing was changed."); }).finally(function () { btn.disabled = false; });
    };
    /* Passkeys (1.61.0): log in with a fingerprint, face, PIN or security key. Adding or removing one needs the website password. */
    function drawPk() {
      var b = body('pk'), keys = st.pk || [], can = !!(window.PublicKeyCredential && st.pkSecure && window.isSecureContext);
      var when1 = function (t) { return t ? K.when(t) : tr('never'); };
      var list = keys.length ? '<div class="ix-devs">' + keys.map(function (k) {
        return '<div class="ix-dev"><span class="ix-dev-i" aria-hidden="true">' + svg(ICON.key) + '</span><div class="ix-dev-b"><b>' + esc(k.name) + '</b><small>' + esc(tr('Added {when}', { when: when1(k.at) }) + ' · ' + tr('Last used: {when}', { when: when1(k.last) })) + '</small></div>' +
          '<button type="button" class="ix-btn" data-pkren="' + esc(k.id) + '">' + tr('Rename') + '</button><button type="button" class="ix-btn danger" data-pkdel="' + esc(k.id) + '">' + tr('Remove') + '</button></div>'; }).join('') + '</div>'
        : '<p class="ix-note">' + tr('No passkey yet. Add one here, on this device or with a security key.') + '</p>';
      /* (1.86.0) one row in Login: what passkeys are and how many you have; Manage opens your passkeys and Add a Passkey under it */
      var n = keys.length ? tr('{n} passkey.|{n} passkeys.', { n: keys.length }) + ' ' : '';
      b.innerHTML = rowCard({ ic: ICON.device, title: tr('Passkeys'), desc: n + (can ? tr('Log in with your fingerprint, face or PIN instead of the password. A passkey skips the second step.') : tr('Passkeys need HTTPS and a browser that supports them.')),
        act: can || keys.length ? '<button type="button" class="ix-btn" id="ix-pko" data-xo="pk" data-xc="' + tr('Close') + '">' + (keys.length ? tr('Manage') : tr('Add a Passkey')) + '</button>' : '', hide: true,
        body: list + (can ? '<div id="ix-pkst"></div><p class="ix-err" id="ix-pke"></p>' : keys.length ? '<p class="ix-note">' + tr('You can still remove the ones you have: type your website password below.') + '</p><div class="ix-frm">' + ecField('ix-pkw', tr('Website Password'), 'password', 'current-password') + '</div><p class="ix-err" id="ix-pke"></p>' : '') });
      bindRows(b, st.open);
      var err = function (t) { var e = b.querySelector('#ix-pke'); if (e) e.textContent = trm(t); }, val = function (id) { var x = b.querySelector(id); return x ? x.value : ''; };
      /* (1.69.0) Add a Passkey is a Stepper: Name -> Your Device (the last button, #ix-pkadd, asks the device). A wrong password goes back. */
      var pkHost = b.querySelector('#ix-pkst');
      if (pkHost) stepper(pkHost, { kind: 'dots', linear: true, lastId: 'ix-pkadd', complete: tr('Ask My Device'),
        steps: [
          { title: tr('Name'), html: '<div class="ix-frm">' + ecField('ix-pkn', tr('Name'), 'text', 'off', '', '', ' placeholder="' + tr('Like My Phone or Laptop') + '"') + ecField('ix-pkw', tr('Website Password'), 'password', 'current-password') + '</div>',
            next: function (q, c) { if (!val('#ix-pkw')) { c.err(tr('Type your website password first.')); return false; } } },
          { title: tr('Your Device'), html: '<p>' + tr('Your browser or phone now asks which device or key to use: your fingerprint, face, PIN or a security key.') + '</p>',
            next: function (q, c) {
              var pw = val('#ix-pkw'), nm = val('#ix-pkn').trim() || tr('Passkey'); err('');
              return api('pk_register_begin', { password: pw }).then(function (j) {
                if (!j.ok) { if (j._status === 401) { var e = new Error('That isn\'t your website password.'); e.back = true; throw e; } throw new Error(j.error || 'Could not start.'); }
                var o = j.publicKey, H = window.HUB;
                return navigator.credentials.create({ publicKey: { challenge: H.b64uBuf(o.challenge), rp: o.rp, user: { id: H.b64uBuf(o.user.id), name: o.user.name, displayName: o.user.displayName }, pubKeyCredParams: o.pubKeyCredParams, timeout: o.timeout,
                  attestation: o.attestation, authenticatorSelection: o.authenticatorSelection, excludeCredentials: (o.excludeCredentials || []).map(function (x) { return { type: 'public-key', id: H.b64uBuf(x.id) }; }) } });
              }).then(function (cr) {
                if (!cr) throw new Error('No passkey was made.');
                var H = window.HUB;
                return api('pk_register_finish', { name: nm, response: { clientDataJSON: H.bufB64u(cr.response.clientDataJSON), attestationObject: H.bufB64u(cr.response.attestationObject) } });
              }).then(function (j) {
                if (!j.ok) throw new Error(j.error || 'The passkey was not saved.');
                st.pk = j.keys; toast('Passkey added.'); return true;
              }).catch(function (x) {
                var msg = x && x.name === 'NotAllowedError' ? 'No passkey was made: it was cancelled or timed out.' : x && x.name === 'InvalidStateError' ? 'This device already has a passkey here.' : (x && x.message) || 'Could not add a passkey.';
                msg = trm(msg);
                if (x && x.back) { setTimeout(function () { c.go(1); c.err(msg); }, 0); return false; }   // after the Stepper has finished this try
                throw new Error(msg);
              });
            } }],
        done: '<div class="ix-st-fin"><span class="ix-st-big"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7"/></svg></span><h3>' + tr('Passkey added') + '</h3><p>' + tr('It can log in without the password now.') + '</p></div>',
        onDone: function () { setTimeout(function () { drawPk(); overview(); }, 1200); } });
      // (1.62.1) Remove used to say nothing near the button: its messages went to the line in the box below, out of sight. Now each one also shows as a message on top.
      var say = function (t) { err(t); toast(t, true); };
      b.querySelectorAll('[data-pkdel]').forEach(function (x) { x.onclick = function () {
        var pw = val('#ix-pkw'), pwBox = b.querySelector('#ix-pkw');
        if (!pw) {
          say('Type your website password in the box below, then press Remove again.');
          if (pwBox) { pwBox.scrollIntoView({ block: 'center', behavior: 'smooth' }); pwBox.focus(); }
          return;
        }
        x.disabled = true; api('pk_delete', { id: x.dataset.pkdel, password: pw }).then(function (j) {
          if (!j.ok) { say(j._status === 401 ? 'That isn\'t your website password.' : j.error || 'Could not remove it.'); x.disabled = false; x.dataset.armed = ''; x.textContent = tr('Remove'); return; }
          st.pk = j.keys; toast('Passkey removed.'); drawPk(); overview();
        });
      }; });
      b.querySelectorAll('[data-pkren]').forEach(function (x) { x.onclick = function () {
        var k = keys.filter(function (y) { return y.id === x.dataset.pkren; })[0]; if (!k) return;
        var nn = window.prompt(tr('A new name for this passkey'), k.name); if (nn == null || !nn.trim()) return;
        api('pk_rename', { id: k.id, name: nn.trim() }).then(function (j) { if (j.ok) { st.pk = j.keys; drawPk(); } else toast(j.error || 'Could not rename it.', true); });
      }; });
    }

    /* (1.86.0) Second Step: one choice in place of the separate Two-Step Login and Telegram Login Approval parts. Picking another option
       shows what it takes to get there: the app is set up first (scan, type the code, save the recovery codes); the rest is one press with
       the website password. The server keeps the two as before, so "Both" is simply both on. */
    function drawSecond() {
      var b = body('ss'), a = st.ap; if (!b) return;
      if (!a.ok) { b.innerHTML = spinRow(); return; }
      var cur = secondState(), want = st.want || cur;
      /* (1.86.1) a row like the others, with the choice under it across the whole row; what is on now is the pill beside Login and the (now) mark */
      b.innerHTML = rowCard({ cls: 'ix-ssc', ic: ICON.shield, title: tr('Second Step'), desc: tr('After the password, a login also needs a code from your phone, a tap in Telegram, or both, so a stolen password alone gets nobody in. Passkeys and trusted browsers skip it.'),
        body: seg('ss', [['off', tr('Off')], ['app', tr('Authenticator App')], ['tg', tr('Telegram Tap')], ['both', tr('Both')]], want) +
          (want !== cur ? '<p class="ix-ssto">' + tr('From {a} to {b}', { a: '<b>' + STEP2[cur] + '</b>', b: '<b>' + STEP2[want] + '</b>' }) + '</p>' : '') + '<div id="ix-ssp"></div>' });
      var now = b.querySelector('[data-seg=ss] [data-v="' + cur + '"]'); if (now && want !== cur) now.classList.add('ix-now');
      bindSeg(b, function (k, v) { st.want = v === secondState() ? null : v; drawSecond(); });
      var pn = b.querySelector('#ix-ssp'), go2 = function () { var g = pn.querySelector('#ix-apgo'); if (g) g.onclick = function (e) { e.preventDefault(); go('notifications/setup'); }; };
      var cancel = '<button type="button" class="ix-btn" id="ix-ssx">' + tr('Cancel') + '</button>';
      pn.onkeydown = function (e) { if (e.key !== 'Escape') return; var x = pn.querySelector('#ix-ssx'); if (!x) return; e.preventDefault(); e.stopPropagation(); st.want = null; drawSecond(); var w = body('ss') && body('ss').querySelector('[data-seg=ss] [aria-pressed=true]'); if (w) w.focus(); };   // (1.86.19) Escape cancels a Second Step change
      pn.onclick = function (e) { var t = e.target;   // Cancel and Done for the whole panel (the app's steps draw Cancel again)
        if (t.id === 'ix-ssx') { st.want = null; drawSecond(); } else if (t.id === 'ix-ssdone') after(); };
      var after = function () { st.want = null; return api('approval').then(function (n) { st.ap = n && n.ok ? n : st.ap; overview(); drawSecond(); drawDevices(); }); };
      if (want === cur) {   // nothing to change: what it does now, and the recovery codes when the app is on
        pn.innerHTML = cur === 'off' ? '<p class="ix-note">' + tr('Pick one above to set it up.') + '</p>'
          : (cur !== 'app' ? '<p class="ix-note">' + tr('Every new browser waits until you tap <b>Approve</b> in Telegram. You see every login and can refuse it.') + '</p>' : '') +
            (cur !== 'tg' ? '<div class="ix-chips" style="margin:4px 0 12px">' + ecChip(tr('Recovery Codes Left'), String(S.recoveryLeft), S.recoveryLeft > 2) + '</div>' +
              (S.recoveryLeft <= 2 ? '<p class="ix-note">' + tr('Running low. Make new recovery codes and keep them somewhere safe.') + '</p>' : '') +
              '<div class="ix-fact ix-fbot">' + ecField('ix-2p', tr('Website Password'), 'password', 'current-password', '', '', ' placeholder="' + tr('Needed for new codes') + '"') +
              '<button type="button" class="ix-btn" id="ix-rc">' + tr('New Recovery Codes') + '</button></div><p class="ix-err" id="ix-2e"></p><div id="ix-rcs"></div>' : '');
        var rc = pn.querySelector('#ix-rc');
        if (rc) rc.onclick = function () { api('recovery_new', { password: pn.querySelector('#ix-2p').value }).then(function (j) {
          if (!j.ok) { pn.querySelector('#ix-2e').textContent = trm(j.error); return; } S.recoveryLeft = j.recovery.length; overview(); showCodes(pn.querySelector('#ix-rcs'), j.recovery); }); };
        return;
      }
      var needApp = (want === 'app' || want === 'both') && !S.twoStep, dropApp = (want === 'off' || want === 'tg') && S.twoStep;
      var needTg = (want === 'tg' || want === 'both') && !a.on, dropTg = (want === 'off' || want === 'app') && a.on;
      if (needTg && !a.telegram) {
        pn.innerHTML = '<div class="ix-status"><span>!</span><span><b>' + tr('The Telegram tap needs the Telegram bot.') + '</b> <a href="#" id="ix-apgo">' + tr('Set it up in Notifications') + '</a> ' + tr('Then come back here.') + '</span></div><div class="ix-row">' + cancel + '</div>';
        go2(); return;
      }
      if (needApp) {   // the app first; once it is on, the panel shows what is left (if anything)
        pn.innerHTML = (needTg || dropTg ? '<p class="ix-note">' + tr('First the app. Then one more press finishes the switch.') + '</p>' : '') + '<div id="ix-2fa"></div>';
        twoStep(pn.querySelector('#ix-2fa'), function () { pn.insertAdjacentHTML('beforeend', '<div class="ix-row"><button type="button" class="ix-btn pri" id="ix-ssdone">' + tr('Done') + '</button></div>'); }, cancel);
        return;
      }
      var says = [];
      if (needTg) says.push(tr('This turns on the Telegram tap.')); if (dropTg) says.push(tr('This turns off the Telegram tap.')); if (dropApp) says.push(tr('This turns off the app\'s code.'));
      var label = want === 'off' ? tr('Turn Off the Second Step') : tr('Switch to {name}', { name: STEP2[want] });
      pn.innerHTML = '<p class="ix-note">' + says.join(' ') + (want === 'off' ? ' ' + tr('A stolen password would then be enough to log in.') : '') + (dropApp ? ' ' + tr('Your recovery codes stop working.') : '') + '</p>' +
        '<form class="ix-fact ix-fbot" id="ix-ssf">' + ecField('ix-ssw', tr('Website Password'), 'password', 'current-password', '', '', ' placeholder="' + tr('To confirm it is you') + '"') +
        '<button class="ix-btn ' + (want === 'off' ? 'danger' : 'pri') + '">' + label + '</button>' + cancel + '</form><p class="ix-err" id="ix-sse"></p>';
      pn.querySelector('#ix-ssf').onsubmit = function (e) {
        e.preventDefault(); var pw = pn.querySelector('#ix-ssw').value, er = pn.querySelector('#ix-sse'), btn = e.target.querySelector('button.pri,button.danger');
        if (!pw) { er.textContent = tr('Type your website password.'); return; }
        var steps = [];
        if (needTg) steps.push(function () { return api('approval_on', { password: pw }); });
        if (dropTg) steps.push(function () { return api('approval_off', { password: pw }); });
        if (dropApp) steps.push(function () { return api('twostep_disable', { password: pw }).then(function (j) { if (j.ok) S.twoStep = false; return j; }); });
        btn.disabled = true; er.textContent = tr('Saving…');
        steps.reduce(function (pr, f) { return pr.then(function (j) { return j && !j.ok ? j : f(); }); }, Promise.resolve(null)).then(function (j) {
          if (j && !j.ok) { toast(j.error || 'That did not work.', true); after(); return; }   // a part may have changed: show where things stand now
          toast(want === 'off' ? 'The second step is off.' : 'Second step: ' + STEP2[want] + '.'); after();
        }).catch(function () { er.textContent = tr("Can't reach the server."); btn.disabled = false; });
      };
    }
    /* Encryption: one passphrase, a second password for secure data. It locks Info's encrypted tabs, Links' encrypted tabs and backup
       files (also the ones sent to Telegram). Set it or remove it; that is all there is to do here. */
    function encOn() { return !!(st.bk && st.bk.pp); }
    function drawEnc() {
      var b = body('enc'), bk = st.bk, on = encOn();
      if (!bk.ok) { b.innerHTML = spinRow(); return; }
      var cnt = function (n, has, hint) { return has ? tr('{n} tab encrypted|{n} tabs encrypted', { n: n }) : hint; };
      var fd = function (id, label, auto, hint, wrapId) { return ecField(id, label, 'password', auto, hint, wrapId); };
      /* (1.86.1) one box of rows, like Login: where it stands, then Recovery Key, Change Passphrase, This Device and Remove Encryption.
         A button on a row opens its form under the row; a missing recovery key is the one button in colour. */
      var what = [tr('Info') + ': ' + cnt(st.tabs, !!st.vault, tr('none')), tr('Links') + ': ' + cnt(st.lenc, !!st.lvault, tr('none')),
        tr('Files, Cards, Presets') + ': ' + (st.sv ? (st.svUse.length ? tr('{list} locked', { list: st.svUse.map(function (x) { return tr(x); }).join(', ') }) : tr('ready')) : tr('none')),
        tr('Backups') + ': ' + (bk.available ? (bk.set ? tr('locked') : tr('not locked')) : tr('not available on this host'))].join(' · ');
      var older = (!on && (st.vault || st.lvault || bk.set)) ? ' ' + tr('Some locked data still uses an older key; setting the passphrase moves it all.') : '';
      var recOk = st.rec && !st.recGap, html;
      if (!on) {
        html = rowCard({ cls: 'ix-encs', ic: ICON.lock, title: tr('Lock Private Data'), desc: tr('One passphrase locks your Files, Cards and saved presets, the encrypted tabs in Info and Links, and your backup files. Only you can unlock them, even if someone copies your server.') + older + (window.HubVault.ok() ? '' : ' ' + tr('It needs an https address.')),   // (1.89.16) said first, not after three steps
          act: window.HubVault.ok() ? '<button type="button" class="ix-btn pri" data-xo="enc">' + tr('Set a Passphrase') + '</button>' : '', hide: true, body: '<div id="ix-encst"></div><p class="ix-err" id="ix-ee"></p>' });
      } else {
        html = rowCard({ cls: 'ix-encs', ic: ICON.lock, title: tr('Your Private Data Is Locked'), desc: what + '. ' + tr('To lock a tab: edit it, then choose Encrypted Tab.') }) +
          '<div id="ix-rec">' + rowCard({ cls: recOk ? '' : 'warn', ic: ICON.box, title: tr('Recovery Key'), desc: recOk ? tr('Created. A spare way in if you ever forget the passphrase: it opens your locked data and lets you set a new passphrase.') : st.recGap ? tr('Your recovery key is older than Files and Cards, so it does not open them. Make a new one.') : tr('Missing. Without one, a forgotten passphrase means your locked data is lost.'),
            act: '<button type="button" class="ix-btn' + (recOk ? '' : ' pri') + '" data-xo="rec">' + (st.rec ? tr('Make a New One') : tr('Create Recovery Key')) + '</button>', hide: true,
            body: '<p class="ix-note">' + tr('Keep it somewhere safe (print it, or put it in a password manager): anyone who has it can open your locked data.') + '</p><div class="ix-frm">' + fd('ix-rpp', tr('Your Passphrase'), 'off') + fd('ix-rpw', tr('Website Password'), 'current-password') + '</div>' +
              '<div class="ix-fact"><p class="ix-err" id="ix-re"></p><button type="button" class="ix-btn pri" id="ix-rmk">' + (st.rec ? tr('Make a New Recovery Key') : tr('Create Recovery Key')) + '</button>' +
              (st.rec ? '<button type="button" class="ix-btn danger" id="ix-rdel">' + tr('Remove Recovery Key') + '</button>' : '') + '</div><div id="ix-rshow"></div>' }) + '</div>' +
          rowCard({ ic: ICON.key, title: tr('Change Passphrase'), desc: tr('Your locked data is not touched. New backups use the new passphrase; older backup files keep opening with the old one.'),
            act: '<button type="button" class="ix-btn" data-xo="chg">' + tr('Change') + '</button>', hide: true,
            body: '<div class="ix-frm">' + fd('ix-ccur', tr('Current Passphrase or Recovery Key'), 'off') + fd('ix-cpw', tr('Website Password'), 'current-password') + fd('ix-cn1', tr('New Passphrase'), 'new-password') + fd('ix-cn2', tr('Type It Again'), 'new-password') + '</div>' +
              '<div class="ix-fact"><p class="ix-err" id="ix-ce"></p><button type="button" class="ix-btn pri" id="ix-cgo">' + tr('Change Passphrase') + '</button></div>' }) +
          rowCard({ ic: ICON.desktop, title: tr('This Device'), desc: tr('With "Keep unlocked on this device" ticked, this browser keeps your data open until you log out. Forget the kept keys to make it ask next time.'),
            act: '<button type="button" class="ix-btn" id="ix-forget">' + tr('Forget Keys') + '</button>' }) +
          '<form id="ix-ef">' + rowCard({ cls: 'danger', ic: ICON.out, title: tr('Remove Encryption'), desc: tr('Locked tabs turn back into normal private tabs (still hidden from visitors) and backup files stop being locked.'),
            act: '<button type="button" class="ix-btn danger" data-xo="rm">' + tr('Remove') + '</button>', hide: true,
            body: '<div class="ix-frm">' + fd('ix-ecur', tr('Your Passphrase'), 'off') + fd('ix-epw', tr('Website Password'), 'current-password') + '</div>' +
              fd('ix-eold', tr('Earlier Passphrase'), 'off', tr('The one your existing locked tabs use now.'), 'ix-eoldw') +
              '<div class="ix-fact"><p class="ix-err" id="ix-ee"></p><button type="button" class="ix-btn danger" id="ix-erm">' + tr('Remove Passphrase') + '</button></div>' }) + '</form>';
      }
      b.innerHTML = html; bindRows(b, st.open);
      var er = b.querySelector('#ix-ee'), val = function (id) { var x = b.querySelector(id); return x ? x.value : ''; };
      var run = function (btn, msg, work, ok) {
        btn.disabled = true; er.textContent = msg;
        work().then(function () { er.textContent = ''; toast(ok); afterVaultChange(); })
          .catch(function (x) { er.textContent = x && x.user ? trm(x.message) : tr("Can't reach the server. Nothing was changed."); if (x && x.needOld) b.querySelector('#ix-eoldw').hidden = false; if (btn.dataset.armed) { btn.dataset.armed = ''; btn.textContent = tr('Remove Passphrase'); } })
          .finally(function () { btn.disabled = false; });
      };
      /* (1.69.0) the first passphrase is a Stepper: Passphrase -> Confirm It's You (sets it) -> Recovery Key (made and shown at once) */
      var fg = b.querySelector('#ix-forget');   // (1.79.0) "Keep unlocked on this device" is easy to find: here it can be undone, and the unlock window offers it
      if (fg) fg.onclick = function () { if (window.HubVault) window.HubVault.devDropAll(); toast('This device will ask for your passphrase again.'); };
      if (!on) {
        var recCode = '', recFail = function (x) { return x && x.user ? trm(x.message) : tr("Can't reach the server. Nothing was changed."); };
        stepper(b.querySelector('#ix-encst'), { kind: 'numbers', linear: true, complete: tr('Finish'),
          steps: [
            { title: tr('Passphrase'), html: '<p>' + tr('At least 8 characters. A few words you will remember work better than a short jumble.') + '</p><div class="ix-frm">' + fd('ix-en1', tr('New Passphrase'), 'new-password') + fd('ix-en2', tr('Type It Again'), 'new-password') + '</div>' +
                '<label class="ix-chk"><input type="checkbox" id="ix-eack"> ' + tr('I understand a lost passphrase cannot be recovered without a recovery key') + '</label>',
              next: function (p, c) {
                if (val('#ix-en1').length < 8) { c.err(tr('Use at least 8 characters for the passphrase.')); return false; }
                if (val('#ix-en1') !== val('#ix-en2')) { c.err(tr('The two passphrases are not the same.')); return false; }
                if (!b.querySelector('#ix-eack').checked) { c.err(tr('Please confirm you understand the passphrase can\'t be recovered.')); return false; } } },
            { title: tr('Confirm It\'s You'), html: fd('ix-epw', tr('Website Password'), 'current-password', tr('To confirm that it is you. This sets the passphrase.')) +
                fd('ix-eold', tr('Earlier Passphrase'), 'off', tr('The one your existing locked tabs use now.'), 'ix-eoldw'),
              next: function (p, c) {
                if (!val('#ix-epw')) { c.err(tr('Type your website password.')); return false; }
                return PP.set({ pp: val('#ix-en1'), site: val('#ix-epw'), old: val('#ix-eold') }).then(function () { toast('Passphrase set. Info tabs, Links tabs and backups use it now.'); return true; },
                  function (x) { if (x && x.needOld) b.querySelector('#ix-eoldw').hidden = false; throw new Error(recFail(x)); });
              } },
            { title: tr('Recovery Key'), html: '<p>' + tr('A spare way in: if you ever forget the passphrase, this code opens your locked data and lets you set a new passphrase. It is shown only once. You can also make it later, in this section.') + '</p>' +
                '<div id="ix-ercode"><div class="ix-row"><button type="button" class="ix-btn pri" id="ix-ermk">' + tr('Make My Recovery Key') + '</button></div></div>' +
                '<label class="ix-chk" id="ix-erackw" hidden><input type="checkbox" id="ix-erack"> ' + tr('I saved the recovery key somewhere safe') + '</label>',
              // (1.69.0) made on a click, not on arrival: it is slow work (600,000 rounds), and some people want it later
              enter: function (p, c) {
                var mk = p.querySelector('#ix-ermk'); if (!mk || mk.__on) return; mk.__on = true;
                mk.onclick = function () {
                  mk.disabled = true; mk.textContent = tr('Making it…'); c.err(''); c.block(3, true);
                  PP.makeRecovery({ pp: val('#ix-en1'), site: val('#ix-epw') }).then(function (code) {
                    recCode = code; st.rec = true;
                    p.querySelector('#ix-ercode').innerHTML = linkField({ id: 'ix-rcode', value: code, prefix: tr('Key'), readonly: true, copyId: 'ix-ercopy', label: tr('Recovery key'), cls: 'ix-uf-key', wrap: true });
                    p.querySelector('#ix-erackw').hidden = false; c.block(3, false);
                  }, function (x) { mk.disabled = false; mk.textContent = tr('Make My Recovery Key'); c.err(recFail(x)); c.block(3, false); });
                };
              },
              next: function (p, c) { if (recCode && !b.querySelector('#ix-erack').checked) { c.err(tr('Tick the box once you have saved it.')); return false; } } }],
          done: '<div class="ix-st-fin"><span class="ix-st-big"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7"/></svg></span><h3>' + tr('Encryption is on') + '</h3><p>' + tr('To lock a tab: edit it, then choose Encrypted Tab.') + '</p></div>',
          onDone: function () { setTimeout(afterVaultChange, 1400); } });
      }
      var cgo = b.querySelector('#ix-cgo');
      if (cgo) cgo.onclick = function () {
        var ce = b.querySelector('#ix-ce'), cur = val('#ix-ccur'), n1 = val('#ix-cn1'), site = val('#ix-cpw');
        if (!cur) { ce.textContent = tr('Type the current passphrase (or a recovery key).'); return; }
        if (n1.length < 8) { ce.textContent = tr('Use at least 8 characters for the new passphrase.'); return; }
        if (n1 !== val('#ix-cn2')) { ce.textContent = tr('The two new passphrases are not the same.'); return; }
        if (!site) { ce.textContent = tr('Type your website password.'); return; }
        cgo.disabled = true; ce.textContent = tr('Changing…');
        PP.set({ pp: n1, site: site, old: cur, change: true }).then(function () { ce.textContent = ''; toast('Passphrase changed. Info tabs, Links tabs and new backups use it now.'); afterVaultChange(); })
          .catch(function (x) { ce.textContent = x && x.user ? trm(x.message) : tr("Can't reach the server. Nothing was changed."); })
          .finally(function () { cgo.disabled = false; });
      };
      var rmk = b.querySelector('#ix-rmk'), rdel = b.querySelector('#ix-rdel');
      if (rmk) rmk.onclick = function () {
        var re = b.querySelector('#ix-re'), pp = val('#ix-rpp'), site = val('#ix-rpw');
        if (!pp || !site) { re.textContent = tr('Type the passphrase and your website password first.'); return; }
        rmk.disabled = true; re.textContent = tr('Making it…');
        PP.makeRecovery({ pp: pp, site: site }).then(function (code) {
          re.textContent = ''; st.rec = true;
          b.querySelector('#ix-rshow').innerHTML = '<div class="ix-status"><span class="ix-ok">✓</span><span><b>' + tr('Your recovery key. It is shown only now.') + '</b></span></div>' + linkField({ id: 'ix-rcode', value: code, prefix: tr('Key'), readonly: true, copyId: 'ix-rcopy', label: tr('Recovery key'), cls: 'ix-uf-key', wrap: true }) +
            '<p class="ix-note">' + tr('Save it before you close this. A key made earlier no longer works.') + '</p>';
          toast('Recovery key created.');
        }).catch(function (x) { re.textContent = x && x.user ? trm(x.message) : tr("Can't reach the server. Nothing was changed."); })
          .finally(function () { rmk.disabled = false; });
      };
      if (rdel) rdel.onclick = function () {
        var re = b.querySelector('#ix-re'), site = val('#ix-rpw');
        if (!site) { re.textContent = tr('Type your website password first.'); return; }
        rdel.disabled = true; re.textContent = tr('Removing…');
        PP.dropRecovery({ site: site }).then(function () { toast('Recovery key removed.'); afterVaultChange(); drawEnc(); })
          .catch(function (x) { re.textContent = x && x.user ? trm(x.message) : tr("Can't reach the server. Nothing was changed."); rdel.dataset.armed = ''; rdel.textContent = tr('Remove Recovery Key'); })
          .finally(function () { rdel.disabled = false; });
      };
      var rm = b.querySelector('#ix-erm');
      if (rm) rm.onclick = function () {
        var pp = val('#ix-ecur'), site = val('#ix-epw');
        if (!pp || !site) { er.textContent = tr('Type the passphrase and your website password first.'); return; }
        run(rm, tr('Decrypting…'), function () { return PP.remove({ pp: pp, site: site, old: val('#ix-eold') }); }, 'Passphrase removed. Encrypted tabs are normal private tabs now.');
      };
    }
    // Info open behind Settings holds the old key: it reloads so it never saves with it
    function afterVaultChange() { if (APP === 'info') setTimeout(function () { location.reload(); }, 900); else load(); }

    /* Devices (1.86.0): one list. Your logins, with a Trusted badge on this browser when it skips the second step, then the other trusted
       browsers (they skip it for 30 days). Recent Activity waits behind Show Activity. */
    function drawDevices() {
      var b = body('dev'); if (!b) return;
      if (!b.firstChild) b.innerHTML = spinRow();
      /* (1.86.1) one box: the summary row, then one row per device. A trusted browser that is also logged in is one row (same address,
         same browser), with a Trusted badge; one that is not logged in now shows on its own. Recent Activity is the last row. */
      var t = st.ap.trusted || [], until = function (x) { return tr('trusted until {date}', { date: new Date(x.until * 1000).toLocaleDateString(K.loc) }); };
      var brw = function (n) { return String(n || '').split(' ')[0].toLowerCase(); };
      var icon = function (n) { return svg(/Android|iOS|iPhone|iPad/.test(n || '') ? ICON.device : ICON.desktop); };
      api('activity').then(function (j) {
        if (!j || !j.ok) { b.innerHTML = '<p class="ix-err">' + esc(trm((j && j.error) || 'Could not load.')) + '</p>'; return; }
        var used = {}, ses = j.sessions.slice().sort(function (x, y) { return (y.me ? 1 : 0) - (x.me ? 1 : 0); });
        var trOf = function (x) {
          var hit = t.filter(function (r) { return !used[r.i] && ((x.me && r.me) || (r.ip && r.ip === x.ip && brw(r.name) === brw(x.who))); })[0];
          if (hit) used[hit.i] = 1; return hit;
        };
        var rows = ses.map(function (x) {
          var tst = trOf(x);
          return '<div class="ix-dev"><span class="ix-dev-i">' + icon(x.who) + '</span><div class="ix-dev-b"><b>' + esc(x.who || tr('Unknown Browser')) + (x.me ? ' <span class="ix-pill good">' + tr('This Device') + '</span>' : '') + (tst ? ' <span class="ix-pill">' + tr('Trusted') + '</span>' : '') + '</b>' +
            '<small>' + esc(x.ip || tr('Unknown address')) + ' · ' + esc(tr('logged in {when}', { when: ago(x.t) })) + (tst ? ' · ' + esc(until(tst)) : '') + '</small></div>' +
            (tst ? '<button type="button" class="ix-btn" data-untrust="' + tst.i + '">' + tr('Stop Trusting') + '</button>' : '') + (x.me ? '' : '<button type="button" class="ix-btn" data-rev="' + esc(x.id) + '">' + tr('Log Out') + '</button>') + '</div>';
        }).concat(t.filter(function (r) { return !used[r.i]; }).map(function (r) {
          return '<div class="ix-dev"><span class="ix-dev-i">' + icon(r.name) + '</span><div class="ix-dev-b"><b>' + esc(r.name) + ' <span class="ix-pill">' + tr('Trusted') + '</span></b>' +
            '<small>' + tr('Not logged in now') + ' · ' + esc(r.ip || tr('Unknown address')) + ' · ' + esc(tr('last used {when}', { when: when(r.last) })) + ' · ' + esc(until(r)) + '</small></div>' +
            '<button type="button" class="ix-btn" data-untrust="' + r.i + '">' + tr('Stop Trusting') + '</button></div>';
        }));
        var others = j.sessions.filter(function (x) { return !x.me; }).length, n = j.sessions.length;
        var ev = j.events.filter(function (e) { return LOGSEC[e.ev]; }).map(actRow);   // only the security events here; everything else is in Logs > Activity
        b.innerHTML = rowCard({ ic: ICON.users, title: tr('{n} Login|{n} Logins', { n: n }) + (t.length ? ' · ' + tr('{n} Trusted|{n} Trusted', { n: t.length }) : ''),
            desc: others ? tr('Lost a phone or used a shared computer? End every other login in one press.') : tr('You are logged in on this device only.') + (t.length ? '' : ' ' + tr('Tick "Trust this browser" when you log in to skip the second step there for 30 days.')),
            act: '<button type="button" class="ix-btn danger" data-ix="logout">' + tr('Log Out Here') + '</button><button type="button" class="ix-btn pri" id="ix-lo"' + (others ? '' : ' disabled') + '>' + tr('Log Out Other Devices') + '</button>' }) +
          (rows.length ? '<div class="ix-devs">' + rows.join('') + '</div>' : '') +
          rowCard({ cls: 'ix-quiet', ic: ICON.info, title: tr('Recent Activity'), desc: ev.length ? tr('Logins, wrong passwords and security changes: the last {n}.|Logins, wrong passwords and security changes: the last {n}.', { n: Math.min(ev.length, 20) }) : tr('Logins, wrong passwords and security changes appear here.'),
            act: (t.length > 1 ? '<button type="button" class="ix-btn danger" data-untrust="-1">' + tr('Stop Trusting All') + '</button>' : '') + (ev.length ? '<button type="button" class="ix-btn" data-xo="act" data-xc="' + tr('Close') + '">' + tr('Show') + '</button>' : ''), hide: true,
            body: '<div id="ix-act"><div class="ix-checks">' + ev.slice(0, 20).join('') + '</div></div>' });
        bindRows(b, st.open);
        b.querySelector('#ix-lo').onclick = function () { api('logoutall', {}).then(function (k) { if (k.ok) { S.csrf = k.csrf; toast('Every other device is logged out.'); drawDevices(); } else toast(k.error); }); };
        b.querySelectorAll('[data-rev]').forEach(function (x) { x.onclick = function () {
          x.disabled = true; api('session_revoke', { id: x.dataset.rev }).then(function (k) { toast(k.ok ? 'That device is logged out.' : (k.error || 'Could not log it out.')); drawDevices(); }); }; });
        b.querySelectorAll('[data-untrust]').forEach(function (x) { x.onclick = function () {
          x.disabled = true; api('approval_untrust', { i: +x.dataset.untrust }).then(function (k) { if (k.ok) toast('It asks for the second step again.'); return api('approval'); }).then(function (m) { if (m && m.ok) st.ap = m; drawDevices(); }); }; });
        var dp = p.querySelector('[data-sp="dev"]'); if (dp) { dp.textContent = tr('{n} Login|{n} Logins', { n: n }); dp.className = 'ix-secp ix-pill'; }
        toPart(true);
      }).catch(function () { b.innerHTML = '<p class="ix-err">' + tr('Can\'t reach the server.') + '</p>'; });
    }

    load();   // (1.77.1) drawn once, when the data is there: it used to draw with empty values first, and then change
  }
  /* POST to Info's own API (encrypted tabs live there) with the site's security token. Resolves the fetch Response. */
  function infoApi(b) {
    return fetch(ROOT + 'web/info/api.php', { method: 'POST', credentials: 'same-origin', cache: 'no-store', headers: { 'Content-Type': 'application/json', 'X-Hub-CSRF': S.csrf || '' }, body: JSON.stringify(b) });
  }
  /* Info's and Links' encrypted-tab keys: the shared encryption in shell.js (section 14, window.HubVault). Everything happens here. */
  var VK = (function () {
    var V = window.HubVault;
    return {
      unwrap: function (v, pass) {   // the raw key, or null when the password (or the recovery key) doesn't fit
        if (!V.ok()) return Promise.reject(new Error('Encrypted tabs need a secure (https) connection.'));
        return V.unwrap(v, pass);
      },
      wrap: V.wrap,
      use: function (raw) { return V.useKey(raw, true); },
      open: function (s, key) { return V.openDeep(key, s); }   // plain text from "enc1:..." (also text that was encrypted more than once)
    };
  })();
  /* Info's encrypted tabs that use the website password: their key is re-wrapped here, in the browser, with the new password
     (the server never sees the key). Resolves {vault, prev}, or null when there is nothing to re-wrap. */
  function rewrapVault(cur, nw) {
    if (!window.crypto || !crypto.subtle) return Promise.resolve(null);
    return fetch(ROOT + 'web/info/api.php', { credentials: 'same-origin', cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      var v = j && j.page && j.page.vault;
      if (!v || !v.login) return null;
      return VK.unwrap(v, cur).then(function (raw) {
        if (!raw) return null;   // wrapped with another password (changed while away): unlock it once in Settings › Security
        return VK.wrap(raw, nw, true).then(function (nv) { raw.fill(0); return { vault: nv, prev: v.wrap }; });
      });
    }, function () { return null; });
  }
  /* The same for Links' encrypted tabs: their key is wrapped with the website password and follows it here, in the browser. */
  function rewrapLinks(cur, nw) {
    if (!window.crypto || !crypto.subtle) return Promise.resolve(null);
    return fetch(ROOT + 'web/links/api.php?action=get', { credentials: 'same-origin', cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      var v = j && j.data && j.data.settings && j.data.settings.vault;
      if (!v || !v.login || !v.wrap) return null;
      return VK.unwrap(v, cur).then(function (raw) {
        if (!raw) return null;   // locked with another password (changed while away): open it once in Links with "I changed my password"
        return VK.wrap(raw, nw, true).then(function (nv) { raw.fill(0); return { vault: nv, prev: v.wrap }; });
      });
    }, function () { return null; });
  }
  /* The encryption passphrase. It wraps the key of Info's encrypted tabs and the key of Links' encrypted tabs here, in the browser
     (the server never sees either key), and the server makes the backup key from it. set() also moves anything still locked the
     older way (your website password, or a separate Info passphrase) onto it; remove() opens every encrypted tab and turns it back
     into a normal private tab. Both can be run again after a failure: what is already done is left as it is. */
  var PP = (function () {
    var fail = function (t, needOld) { var e = new Error(t); e.user = true; e.needOld = !!needOld; throw e; };
    var getJson = function (u) { return fetch(ROOT + 'web/' + u, { credentials: 'same-origin', cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : fail('Could not read the saved data. Nothing was changed.'); }); };
    var linksApi = function (action, b) {
      return fetch(ROOT + 'web/links/api.php?action=' + action, { method: 'POST', credentials: 'same-origin', cache: 'no-store',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'bookmarks', 'X-Hub-CSRF': S.csrf || '' }, body: JSON.stringify(b) });
    };
    var okOrFail = function (r, what) {
      if (r.status === 401) return fail('That isn\'t your website password.');
      if (r.status === 429) return fail('Too many wrong tries. Wait a few minutes.');
      if (r.status === 409) return fail(tr(what) + ' has changed on another device. Close Settings and try again.');
      if (!r.ok) return fail('Could not save. Nothing was changed.');
      return r;
    };
    var checkSite = function (site) {
      return api('pp_check', { password: site }).then(function (j) {
        if (j.ok) return;
        if (j._status === 401) fail('That isn\'t your website password.');   // the server's own words ("Wrong password.") don't say which password
        fail(j.error || 'Could not check your website password.');
      });
    };
    var state = function () {
      return Promise.all([getJson('info/api.php'), getJson('links/api.php?action=get'), api('sv_get')]).then(function (r) {
        var ls = r[1].data && r[1].data.settings, sv = r[2] && r[2].ok && r[2].vault && r[2].vault.wrap ? r[2].vault : null;
        return { info: r[0], iv: (r[0].page && r[0].page.vault && r[0].page.vault.wrap) ? r[0].page.vault : null, links: r[1].data || {}, lv: ls && ls.vault && ls.vault.wrap ? ls.vault : null, sv: sv, use: (r[2] && r[2].use) || [] };
      });
    };
    // the site key (Files, Cards, Tools presets): the same wrap, saved through the core API with the website password
    var svSave = function (vault, prev, site) {
      return api('sv_save', { vault: vault, prev: prev, password: site }).then(function (j) {
        if (j.ok) return j;
        if (j._status === 401) fail('That isn\'t your website password.');
        if (j._status === 409) fail(tr('Passphrase') + ' has changed on another device. Close Settings and try again.');
        fail(j.error || 'Could not save. Nothing was changed.');
      });
    };
    var infoSave = function (vault, prev) { return infoApi({ action: 'save_vault', vault: vault, prev: prev, pw: '' }); };
    var linksSave = function (vault, prev, site) { return linksApi('save_vault', { vault: vault, prev: prev, pw: site }); };
    // the three keys in the order they are changed: site, Info, Links. Whatever moved is put back when a later one fails, so they never end up on different passphrases.
    var changeAll = function (d, o, mk) {   // mk(v, what) gives the vault to store, or null to leave it
      var undo = [];
      var one = function (v, what, save, back) {
        return Promise.resolve(mk(v, what)).then(function (nv) {
          if (!nv) return;
          return save(nv, v ? v.wrap : '').then(function () { if (v) undo.push(function () { return back(v, nv.wrap); }); });
        });
      };
      var chain = Promise.resolve();
      if (d.sv || o.makeSite) chain = chain.then(function () { return one(d.sv, 'Site', function (nv, prev) { return svSave(nv, prev, o.site); }, function (v, cur) { return svSave(v, cur, o.site); }); });
      if (d.iv || o.makeInfo) chain = chain.then(function () { return one(d.iv, 'Info', function (nv, prev) { return infoSave(nv, prev).then(function (r) { return okOrFail(r, 'Info'); }); }, infoSave); });
      if (d.lv || o.makeLinks) chain = chain.then(function () { return one(d.lv, 'Links', function (nv, prev) { return linksSave(nv, prev, o.site).then(function (r) { return okOrFail(r, 'Links'); }); }, function (v, cur) { return linksSave(v, cur, o.site); }); });
      return chain.catch(function (e) {
        var back = function () { return undo.reduceRight(function (q, f) { return q.then(f, f); }, Promise.resolve()); };
        return back().then(function () { throw e; }, function () { throw e; });
      });
    };
    // opens a key with the first secret that fits: the passphrase, the website password (older lock), or an earlier passphrase
    var openWith = function (v, o) {
      var list = [['pp', o.pp]]; if (v.login) list.push(['site', o.site]); list.push(['old', o.old]);
      var i = 0;
      var next = function () {
        while (i < list.length && !list[i][1]) i++;
        if (i >= list.length) return Promise.resolve(null);
        var item = list[i++];
        return VK.unwrap(v, item[1]).then(function (raw) { return raw ? { raw: raw, used: item[0] } : next(); });
      };
      return next();
    };
    var needOld = function (what, o) {
      if (o && o.change) return fail('That isn\'t the current passphrase or recovery key.');
      return fail((what === 'Site' ? 'Your Files, Cards and saved presets are' : tr(what) + ' tabs are') + ' locked with a different passphrase. Type it under “Earlier Passphrase” and they move to the new one.', true);
    };
    // a vault (none yet: made now) ends up wrapped with the passphrase
    var move = function (v, o, what, save) {
      if (!v) {
        var raw = crypto.getRandomValues(new Uint8Array(32));
        return Promise.all([VK.wrap(raw, o.pp, false), what === 'Site' ? crypto.subtle.digest('SHA-256', raw) : null]).then(function (w) {
          raw.fill(0); var nv = w[0];
          if (w[1]) nv.kid = Array.prototype.map.call(new Uint8Array(w[1]).subarray(0, 8), function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');   // the key's id (see lib/vault.php)
          return save(nv, '');
        });
      }
      return openWith(v, o).then(function (r) {
        if (!r) return needOld(what, o);
        if (r.used === 'pp' && !v.login) { r.raw.fill(0); return null; }   // already locked with it
        return VK.wrap(r.raw, o.pp, false).then(function (nv) { r.raw.fill(0); if (v.rec) nv.rec = v.rec; return save(nv, v.wrap); });   // the recovery key opens the same key, so it stays valid
      });
    };
    function set(o) {
      return checkSite(o.site).then(state).then(function (d) {
        return changeAll(d, { site: o.site, makeSite: true, makeInfo: true, makeLinks: true }, function (v, what) {
          var save = null;
          return move(v, o, what, function (nv) { save = nv; return Promise.resolve(); }).then(function () { return save; });   // null when it already opens with this passphrase
        });
      }).then(function () { return api('pp_set', { password: o.site, passphrase: o.pp }); })
        .then(function (j) { if (!j.ok) fail(j.error || 'Could not save the passphrase.'); return j; });
    }
    // Files, Cards and saved presets are locked with the site key: Cards and presets are turned back into plain data here; Files must be deleted first
    var plainPost = function (path, body) {
      return fetch(ROOT + 'web/' + path, { method: 'POST', credentials: 'same-origin', cache: 'no-store', headers: { 'Content-Type': 'application/json', 'X-Hub-CSRF': S.csrf || '' }, body: JSON.stringify(body) });
    };
    // Cards: opened with the key and saved as plain data again (the server accepts that only when asked on purpose)
    var unlockCards = function (key) {
      return getJson('cards/api.php').then(function (j) {
        if (typeof j.enc !== 'string') return;
        return VK.open(j.enc, key).then(function (txt) {
          var d = JSON.parse(txt);
          if (!d || !Array.isArray(d.cards)) throw new Error('shape');
          return plainPost('cards/api.php', { cards: d.cards, people: d.people || [], notes: d.notes || '', banks: d.banks || {}, settings: d.settings || {}, unlock: true, rev: j.rev });
        }).then(function (r) { if (!r.ok) fail('Could not save your cards as plain data. Nothing was changed.'); }, function (e) { if (e && e.user) throw e; fail('Your cards could not be opened with that key, so nothing was changed.'); });
      });
    };
    // Tools presets: every locked one is opened here and saved as plain settings again
    var unlockPresets = function (key) {
      return api('presets').then(function (j) {
        if (!j.ok || !j.locked) return;
        var jobs = [], items = [];
        Object.keys(j.kinds || {}).forEach(function (k) { (j.kinds[k] || []).forEach(function (p) {
          if (!p.enc) return;
          jobs.push(VK.open(p.enc, key).then(function (txt) { var d = JSON.parse(txt); items.push({ kind: k, id: p.id, name: d.name, data: d.data }); }));
        }); });
        return Promise.all(jobs).then(function () { return api('presets', { op: 'unlock_all', items: items }); }, function () { fail('Your saved presets could not be opened with that key, so nothing was changed.'); })
          .then(function (r) { if (r && !r.ok) fail(r.error || 'Could not save your presets as plain settings. Nothing was changed.'); });
      });
    };
    var PP_UNLOCK = function (key, use) {
      var jobs = [];
      if (use.indexOf('Tools presets') >= 0) jobs.push(unlockPresets(key));
      if (use.indexOf('Cards') >= 0) jobs.push(unlockCards(key));
      return Promise.all(jobs);
    };
    var unlockSiteData = function (d, o) {
      if (!d.sv || !d.use.length) return Promise.resolve();
      if (d.use.indexOf('Files') >= 0) return fail('Files are locked with your passphrase. Download what you need and delete every file in Files first; then you can remove the passphrase.');
      return openWith(d.sv, o).then(function (r) {
        if (!r) return needOld('Site', o);
        return VK.use(r.raw).then(function (key) { r.raw.fill(0); return PP_UNLOCK(key, d.use); });
      });
    };
    function remove(o) {
      return checkSite(o.site).then(state).then(function (d) {
        var siteStep = unlockSiteData(d, o);
        var infoStep = function () { return !d.iv ? Promise.resolve() : openWith(d.iv, o).then(function (r) {
          if (!r) return needOld('Info');
          return VK.use(r.raw).then(function (key) {
            r.raw.fill(0);
            var out = {}, jobs = [];
            (d.info.tabs || []).forEach(function (t) {
              if (!t.enc) return; out[t.id] = [];
              t.boxes.forEach(function (bx, k) { jobs.push(Promise.all([VK.open(bx.title, key), VK.open(bx.notes, key)]).then(function (x) { out[t.id][k] = { title: x[0], notes: x[1], rev: bx.rev | 0 }; })); });
            });
            return Promise.all(jobs).then(function () { return out; }, function () { return fail('A box couldn\'t be decrypted, so nothing was changed.'); });
          }).then(function (tabs) { return infoApi({ action: 'remove_vault', prev: d.iv.wrap, pw: o.site, tabs: tabs }); }).then(function (r2) { return okOrFail(r2, 'Info'); });
        }); };
        return siteStep.then(infoStep).then(function () {
          if (!d.lv) return null;
          return openWith(d.lv, o).then(function (r) {
            if (!r) return needOld('Links');
            return VK.use(r.raw).then(function (key) {
              r.raw.fill(0);
              var out = {}, jobs = [];
              (d.links.tabs || []).forEach(function (t) {
                if (typeof t.enc !== 'string') return;
                jobs.push(VK.open(t.enc, key).then(function (txt) {
                  var j = JSON.parse(txt); if (!j || !Array.isArray(j.categories)) throw new Error('shape');
                  if (Array.isArray(j.icons)) j.categories.forEach(function (c) { (c.links || []).forEach(function (l) { var m = l && typeof l.icon === 'string' && /^#i:(\d+)$/.exec(l.icon); if (m) l.icon = typeof j.icons[+m[1]] === 'string' ? j.icons[+m[1]] : ''; }); });   // icons stored once inside the tab (1.29)
                  out[t.id] = { enc: t.enc, categories: j.categories };
                }));
              });
              return Promise.all(jobs).then(function () { return out; }, function () { return fail('A tab couldn\'t be decrypted, so nothing was changed.'); });
            }).then(function (tabs) { return linksApi('remove_vault', { pw: o.site, prev: d.lv.wrap, tabs: tabs }).then(function (r2) { return okOrFail(r2, 'Links'); }); });
          });
        });
      }).then(function () { return api('pp_clear', { password: o.site }); })
        .then(function (j) { if (!j.ok) fail(j.error || 'Could not remove the passphrase.'); window.HubVault.devDropAll(); return j; });
    }
    /* Recovery key: the same tab keys, wrapped a second time with a random code shown once. It opens Info and Links tabs when the
       passphrase is forgotten (type it where the passphrase goes), and can set a new passphrase. The server never sees the code. */
    var CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';   // no 0, 1, I, O: easy to read out and type
    var newCode = function () {
      var b = crypto.getRandomValues(new Uint8Array(20)), c = '';
      for (var i = 0; i < 20; i++) c += CODE_CHARS.charAt(b[i] & 31) + (i % 4 === 3 && i < 19 ? '-' : '');
      return c;
    };
    function makeRecovery(o) {   // o = {pp, site}
      var code = newCode(), plain = code.replace(/-/g, '');
      return checkSite(o.site).then(state).then(function (d) {
        if (!d.iv && !d.lv && !d.sv) fail('Set the passphrase first.');
        var list = [['Site', d.sv], ['Info', d.iv], ['Links', d.lv]], recs = {};
        var open = function (v) {
          return VK.unwrap({ salt: v.salt, iter: v.iter, wrap: v.wrap }, o.pp).then(function (raw) { if (!raw) fail('That isn\'t the passphrase.'); return raw; });   // the passphrase only: never the recovery key itself
        };
        return Promise.all(list.map(function (x) {
          if (!x[1]) return null;
          return open(x[1]).then(function (raw) { return VK.wrap(raw, plain, false).then(function (r) { raw.fill(0); recs[x[0]] = { salt: r.salt, iter: r.iter, wrap: r.wrap }; }); });
        })).then(function () {
          return changeAll(d, { site: o.site }, function (v, what) {
            if (!v || !recs[what]) return null;
            var nv = { v: 1, salt: v.salt, iter: v.iter, wrap: v.wrap }; if (v.login) nv.login = true; nv.rec = recs[what]; return nv;
          });
        });
      }).then(function () { return code; });
    }
    function dropRecovery(o) {   // o = {site}
      return checkSite(o.site).then(state).then(function (d) {
        return changeAll(d, { site: o.site }, function (v) {
          if (!v || !v.rec) return null;
          var nv = { v: 1, salt: v.salt, iter: v.iter, wrap: v.wrap }; if (v.login) nv.login = true; return nv;
        });
      });
    }
    return { set: set, remove: remove, makeRecovery: makeRecovery, dropRecovery: dropRecovery };
  })();
  /* Setting up the app's 6-digit code (1.86.0: only from Second Step, which shows what is on): what it takes, then scan, type the code,
     and save the recovery codes. done() runs once it is on and the codes are shown. */
  function twoStep(box, done, extra) {
    extra = extra || '';
    var how = function (n, t, d) { return '<div class="ix-mini"><span class="ix-num">' + n + '</span><b>' + t + '</b><p>' + d + '</p></div>'; };
    var tsBar = function (at) { return stepBar([tr('Get an App'), tr('Scan the Code'), tr('Type the Code'), tr('Save Recovery Codes')], at, { locked: true, done: [0, 1, 2, 3].map(function (i) { return i < at; }) }); };   // (1.66.0)
    box.innerHTML = '<div class="ix-trio" style="margin:0 0 14px">' + how(1, tr('Get an App'), tr('Any authenticator app works: Google Authenticator, Microsoft Authenticator, Aegis, 1Password.')) + how(2, tr('Scan the Code'), tr('Point the app at the code on the next screen.')) + how(3, tr('Save Your Codes'), tr('Keep the recovery codes somewhere safe, for the day you lose your phone.')) + '</div>' +
        '<div class="ix-row"><button type="button" class="ix-btn pri" id="ix-on">' + tr('Set Up the App') + '</button>' + extra + '</div>';
    box.querySelector('#ix-on').onclick = function () {
      api('twostep_begin', {}).then(function (j) {
        if (!j.ok) { toast(j.error); return; }
        box.innerHTML = tsBar(1) + '<div class="ix-duo">' + rowCard({ ic: ICON.device, title: tr('Step 1: Scan the Code'), desc: tr('Scan this with your authenticator app. You can also type the key by hand.') + ' <a href="' + esc(j.uri) + '">' + tr('On your phone: open in the app') + '</a>',
            body: '<div class="ix-qr" id="ix-qr"></div>' + linkField({ value: j.secret.replace(/(.{4})/g, '$1 ').trim(), copyText: j.secret, prefix: tr('Key'), readonly: true, label: tr('Two-step key'), cls: 'ix-uf-key', wrap: true }) }) +
          rowCard({ ic: ICON.check, title: tr('Step 2: Type the 6-Digit Code'), desc: tr('The app now shows a code that changes every 30 seconds. Type the current one to finish.'),
            body: '<div class="ix-fd"><label for="ix-tc">' + tr('6-Digit Code') + '</label><input type="text" id="ix-tc" inputmode="numeric" autocomplete="one-time-code" maxlength="7" style="max-width:220px"></div>' +
            '<p class="ix-err" id="ix-te2"></p><div class="ix-row"><button type="button" class="ix-btn pri" id="ix-en">' + tr('Turn On') + '</button>' + extra + '</div>' }) + '</div><div id="ix-rcs"></div>';
        qr(box.querySelector('#ix-qr'), j.uri);
        box.querySelector('#ix-tc').addEventListener('focus', function () { [].forEach.call(box.querySelectorAll('.ix-sbi'), function (x, k) { x.classList.toggle('now', k === 2); x.classList.toggle('done', k < 2); }); });
        box.querySelector('#ix-en').onclick = function () {
          api('twostep_enable', { code: box.querySelector('#ix-tc').value }).then(function (k) {
            if (!k.ok) { box.querySelector('#ix-te2').textContent = trm(k.error); return; }
            S.twoStep = true; S.recoveryLeft = k.recovery.length; if (secRefresh) secRefresh();
            box.innerHTML = tsBar(3) + rowCard({ ic: ICON.shield, color: '#22c55e', title: tr('The App Is On'), desc: tr('From now on, logins ask for the 6-digit code. Save your recovery codes below, then press Done.') }) + '<div id="ix-rcs"></div>'; showCodes(box.querySelector('#ix-rcs'), k.recovery);
            if (done) done();
          });
        };
      });
    };
  }
  function showCodes(box, codes) {
    var d = document.createElement('div');
    d.innerHTML = rowCard({ ic: ICON.key, title: tr('Recovery Codes'), desc: tr('Each code works once, if you don\'t have your phone. Save them somewhere safe now: they won\'t be shown again.'),
      body: '<div class="ix-codes">' + codes.map(function (c) { return '<span class="ix-mono">' + esc(c) + '</span>'; }).join('') + '</div>' +
      '<div class="ix-row"><button type="button" class="ix-btn">' + svg(ICON.copy) + tr('Copy Codes') + '</button></div>' });
    d.querySelector('button').onclick = function () { copyText(codes.join('\n'), function (ok) { toast(ok ? 'Copied.' : 'The browser did not allow copying. Select the codes and copy them yourself.', !ok); }); };
    box.appendChild(d);
  }
  function qr(el, text) {
    var s = document.createElement('script'); s.src = ASSETS + 'vendor/qrcode.js';
    s.onload = function () { try { var q = window.qrcode(0, 'M'); q.addData(text); q.make(); el.innerHTML = q.createImgTag(5, 0); } catch (e) { el.hidden = true; } };
    s.onerror = function () { el.hidden = true; };
    document.head.appendChild(s);
  }


