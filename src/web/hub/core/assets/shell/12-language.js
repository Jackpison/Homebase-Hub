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

