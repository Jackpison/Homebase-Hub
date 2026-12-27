  /* ---------- Overview: where things stand ---------- */
  /* (1.87.3) "16 h ago": a short time since, so the Backup label does not read like a length of time */
  function shortAgo(d) {
    if (d < 90) return tr('Just Now');
    if (d < 5400) return tr('{n} min ago|{n} min ago', { n: Math.round(d / 60) });
    if (d < 129600) return tr('{n} h ago|{n} h ago', { n: Math.round(d / 3600) });
    var n = Math.round(d / 86400); return tr('{n} day ago|{n} days ago', { n: n });
  }
  function titleAgo(d) { return K.loc ? shortAgo(d) : shortAgo(d).replace(/\b(day|days|ago)\b/g, function (w) { return w.charAt(0).toUpperCase() + w.slice(1); }); }   // "2 Days Ago": a value on its own at the end of a row
  /* (1.87.3) problems the site told you about since you last opened Logs (in this browser) */
  function logProblems() {
    var seen = +(lsGet('hub-logs-seen') || 0);
    return K.noteLog().filter(function (n) { return n.b && (n.ts || 0) > seen; }).length;
  }
  function decorateNav() {
    if (!OV || !PAGE) return;
    var pill = function (id, txt, cls) { var e = PAGE.querySelector('[data-pill="' + id + '"]'); if (e) { e.textContent = txt || ''; e.className = 'ix-sp ' + (cls || ''); } };
    var pr = OV.protect, tg = OV.telegram, bk = OV.backup, up = OV.update, now = Date.now() / 1000, run = tg.cronLast && now - tg.cronLast < 1800;
    pill('security', tr('{a} of {b}', { a: pr.on, b: pr.total }), pr.on >= pr.total && !pr.next ? 'good' : 'warn');
    /* (1.87.3) Title Case everywhere; each label says one thing: when (Backup), what to do (Health, Telegram), how many (Features, Logs) */
    var bot = tg.ready && (S.off || []).indexOf('telegram') < 0, any = !!(OV.push || {}).devices || (bot && tg.on);   // is there a place they go to?
    pill('notifications', !any ? (bot ? tr('Paused') : tr('Set Up')) : run ? tr('On') : tr('Not Sending'), !any ? '' : run ? 'good' : 'warn');
    var late = bk.every > 0 && (!bk.last || (now - bk.last) / 86400 >= bk.every);
    pill('backup', bk.last ? shortAgo(now - bk.last) : tr('Never'), late ? 'warn' : bk.last ? 'good' : '');
    pill('updates', up.staged ? tr('Ready') : up.newer ? tr('New Version') : tr('Up to Date'), up.staged || up.newer ? 'warn' : 'good');   // (1.89.1) files that do not match are counted by Health, which lists them
    pill('look', S.theme === 'auto' ? tr('Auto') : S.theme === 'light' ? tr('Light') : tr('Dark'), '');
    var nd = (OV.needs || []).length;   // the same list as To Fix on Health (health_needs() on the server; HTTPS is one of them)
    pill('health', nd ? tr('{n} to Fix|{n} to Fix', { n: nd }) : tr('All Fine'), nd ? 'warn' : 'good');
    var on = 7 - (S.off || []).filter(function (x) { return ['cards', 'tasks', 'files', 'tools'].indexOf(x) >= 0; }).length;   // Home, Links and Info are always on
    pill('features', tr('{n} of 7 On|{n} of 7 On', { n: on }), '');
    var bad = logProblems();
    pill('logs', bad ? tr('{n} Problem|{n} Problems', { n: bad }) : '', bad ? 'warn' : '');
    var sv = PAGE.querySelector('[data-sver]'); if (sv) sv.textContent = ' · v' + OV.version;    paintHead();
  }
  /* (1.74.3) the status on the right of the section header: the same words and colour as the pill in the left panel; Security adds a bar
     and, when the next step is HTTPS (which is set up with the host, in Health), a button to it */
  function paintHead() {
    var h = PAGE && PAGE.querySelector('#ix-phs'), box = h && h.closest('.ix-ph'); if (!h || !OV) return;
    var sec = box.dataset.sec, pill = PAGE.querySelector('[data-pill="' + sec + '"]'), txt = pill ? pill.textContent : '', cls = pill && /good|warn/.test(pill.className) ? (/good/.test(pill.className) ? 'good' : 'warn') : '';
    if (sec === 'look' || !txt) { h.hidden = true; h.innerHTML = ''; return; }
    var pr = OV.protect, bar = sec === 'security' ? '<span class="ix-phb"><i style="width:' + Math.round(100 * pr.on / Math.max(1, pr.total)) + '%"></i></span>' : '';
    var nx = sec === 'security' && pr.next && pr.next.key === 'https' ? '<button type="button" class="ix-btn pri" data-phgo="health">' + tr('Fix Next: HTTPS') + '</button>' : '';
    h.innerHTML = '<span class="ix-phc ' + cls + '">' + esc(txt) + '</span>' + bar + nx; h.hidden = false;
    var b = h.querySelector('[data-phgo]'); if (b) b.onclick = function () { go(b.dataset.phgo); };
  }
  /* (1.66.0) One step bar for every step-by-step screen: thin bars with the step names under them. Done steps fill with the accent, the
     current one is bright, the ones to come are dim, a skipped one is dashed. o.keys: a data-open key per step (Guided Setup) or o.show (the
     step whose card shows); o.locked: the bar only shows where you are (Updates, Two-Step Login). Phones show
     only "2 of 4 · Name" under the bars. */
  function stepBar(names, at, o) {
    o = o || {};
    return '<div class="ix-sbar' + (o.locked ? ' locked' : '') + '" role="list" aria-label="' + tr('Steps') + '">' + names.map(function (n, i) {
      var st = (o.done && o.done[i] ? ' done' : '') + (o.skip && o.skip[i] ? ' skip' : '') + (i === at ? ' now' : '');
      var lab = tr(i === at ? 'Step {a} of {b}, {name}, current' : o.done && o.done[i] ? 'Step {a} of {b}, {name}, done' : 'Step {a} of {b}, {name}', { a: i + 1, b: names.length, name: n });
      var attr = o.keys ? ' data-open="' + o.keys[i] + '"' : o.show ? ' data-stp="' + i + '"' : '';
      return o.locked ? '<span role="listitem" class="ix-sbi' + st + '" aria-label="' + esc(lab) + '"' + (i === at ? ' aria-current="step"' : '') + '><i></i><b>' + esc(n) + '</b></span>'
        : '<button type="button" role="listitem" class="ix-sbi' + st + '"' + attr + ' aria-label="' + esc(lab) + '"' + (i === at ? ' aria-current="step"' : '') + '><i></i><b>' + esc(n) + '</b></button>';
    }).join('') + '</div><div class="ix-sbph">' + tr('{a} of {b}', { a: at + 1, b: names.length }) + ' · ' + esc(names[Math.max(0, at)] || '') + '</div>';
  }


