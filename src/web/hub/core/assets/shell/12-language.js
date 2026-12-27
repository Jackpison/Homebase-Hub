  /* ---------- 2b. the language (1.89.21) ----------
     The English text is the key: tr('Log In') gives the text in the site's language, or the same English when it has no translation
     yet. tr('{n} task|{n} tasks', { n: 3 }) picks the form the language uses for that number (Intl.PluralRules; a language file lists its
     forms in the order of its own "_forms"). Only the interface goes through tr: never a name, a title or a note somebody typed.
     One file per language (assets/lang/<code>.js), fetched once per version and then kept in this browser, so it is there before anything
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
  (function () {
    if (LANG === 'en') { ls.set('hub-lang', null); return; }
    var ver = ((me && /\?v=([^&#]+)/.exec(me.src)) || ['', ''])[1], key = LANG + ' ' + ver, kept = null;
    try { kept = JSON.parse(ls.get('hub-lang') || 'null'); } catch (e) {}
    if (!kept || kept.k !== key) {
      try {   // the one time it waits for the file: the first page after choosing a language or updating the site
        var x = new XMLHttpRequest(); x.open('GET', ASSETS + 'lang/' + LANG + '.js?v=' + ver, false); x.send();
        if (x.status === 200) { kept = { k: key, d: JSON.parse(x.responseText.slice(x.responseText.indexOf('{'), x.responseText.lastIndexOf('}') + 1)) }; ls.set('hub-lang', JSON.stringify(kept)); }
      } catch (e) {}
    }
    DICT = (kept && kept.d) || {}; FORMS = DICT._forms || null;
  })();
  function tr(text, vars) {
    text = String(text == null ? '' : text);
    var own = Object.prototype.hasOwnProperty.call(DICT, text) && typeof DICT[text] === 'string', out = own ? DICT[text] : text;
    if (!vars) return out;
    if (vars.n != null && text.indexOf('|') >= 0) {
      var f = out.split('|'), i = +vars.n === 1 ? 0 : 1;
      if (own && FORMS) { i = FORMS.indexOf(new Intl.PluralRules(LANG).select(+vars.n)); if (i < 0) i = f.length - 1; }
      out = f[Math.min(i, f.length - 1)];
    }
    return out.replace(/\{(\w+)\}/g, function (m, k) { return vars[k] == null ? m : String(vars[k]); });
  }
  /* the site's language was changed (here or on another device) since this page was drawn: draw it again, unless you are in the middle of something */
  function langFollow() {
    if (langPick(S.lang || 'en') === LANG || editing() || document.querySelector('dialog[open]') || (dlg && dlg.classList.contains('open'))) return;
    try { if ((JSON.parse(ls.get('hub-state') || '{}').lang || 'en') !== (S.lang || 'en')) return; } catch (e) { return; }   // this browser keeps nothing: it would only load again and again
    location.reload();
  }

