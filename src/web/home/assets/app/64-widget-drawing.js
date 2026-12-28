/* ---------- drawing ---------- */
// (1.82.3) the cards are redrawn only when what they show has changed (each minute most of them have not): no flicker, focus and hover stay, less work
function setHtml(/** @type {any} */ el, /** @type {string} */ html){ if (el.__h !== html){ el.innerHTML = html; el.__h = html; } }
function renderWidgets(quiet = false){
  renderClock();
  const a = /** @type {HTMLElement} */ (document.activeElement), keep = a && a.dataset && a.dataset.w && !$('#wPanel').contains(a) ? [a.closest('.wfree') ? 'wFree' : /** @type {HTMLElement} */ (a.parentNode).id, a.dataset.w] : null;   // (1.82.3) a free card sits in a wrapper: its row is #wFree
  const list = wShowNow() ? WCFG.list.filter(w => w.on && W_META[w.id]).map(w => w.id) : [];   // Widgets > Show Widgets off: none
  const dock = WCFG && WCFG.style === 'dock';
  if (wOpen && !list.includes(wOpen)) wOpen = '';
  document.body.classList.toggle('has-widgets', list.length > 0);
  document.body.classList.toggle('w-open', !!wOpen);
  document.body.dataset.wstyle = WCFG ? WCFG.style : '';
  document.body.dataset.cardspos = WCFG && WCFG.cardsPos || 'bottom'; document.body.dataset.clockpos = WCFG ? WCFG.clockPos || 'center' : document.body.dataset.clockpos;   // (1.82.0)
  { const lk = WCFG && WCFG.look || {}; document.body.dataset.wtint = lk.tint || 'glass'; document.body.dataset.wcorner = lk.corner || 'round'; if (lk.accent) document.body.style.setProperty('--wacc', lk.accent); else document.body.style.removeProperty('--wacc'); }   // (1.82.1) Widgets > Look
  document.body.classList.toggle('can-move', !!WCFG);   // the handles to drag the clock and the cards show for you only
  document.body.classList.toggle('wshowh', !!WCFG && wGridOn());   // (1.84.3) Widgets > Layout > Show Grid and Handles

  // Glass Dock: chips under the clock for Today and Countdown, and a dock with every widget
  const chips = dock ? ['today', 'countdown', 'weather'].filter(id => list.includes(id)).map(id => ({ id, s:summary(id) })).filter(c => c.s.chip) : [];
  $('#wChips').hidden = !chips.length;
  setHtml($('#wChips'), chips.map(c => `<button type="button" class="lg wchip" data-w="${c.id}" aria-controls="wPanel" aria-expanded="${wOpen === c.id}">${c.s.hot ? '<i class="dot"></i>' : ''}${c.s.pic ? svgI(W_PIC[c.s.pic] || '') : ''}${esc(c.s.chip)}</button>`).join(''));
  $('#wDock').hidden = !dock || !list.length;
  setHtml($('#wDock'), dock ? list.map(id => `<button type="button" class="wdb" data-w="${id}" aria-controls="wPanel" aria-expanded="${wOpen === id}" aria-label="${esc(W_META[id].name)}">${svgI(W_META[id].icon)}<span>${esc(W_META[id].short)}</span></button>`).join('') : '');

  // Glance and Expand: one small glass card per widget
  // (1.82.1) a widget with a place of its own on the page grid is drawn there (#wFree); the others keep the usual layout (#wCards)
  const cells = freeOk() && WCFG && WCFG.pos ? WCFG.pos.cards || {} : {}, freeIds = dock ? [] : list.filter(id => cells[id]), autoIds = dock ? [] : list.filter(id => !cells[id]);
  const cardAcc = (WCFG && WCFG.look && WCFG.look.cardAccent) || {};   // (1.82.3) a color for one card
  const card = id => {
    const s = summary(id);
    return `<button type="button" class="lg wcard" data-w="${id}" aria-controls="wPanel" aria-expanded="${wOpen === id}"${cardAcc[id] ? ` style="--wacc:${cardAcc[id]}"` : ''}>
      <span class="wc-h"><span>${esc(s.title || W_META[id].name)}</span>${s.alert ? `<em>${esc(s.alert)}</em>` : ''}</span>
      ${s.big ? `<b class="wc-big">${esc(s.big)}</b>` : ''}<span class="wc-s">${esc(s.small || '')}</span></button>`;
  };
  // (1.82.1) a free card sits in a wrapper with its own size handle (a button cannot hold another button)
  const freeCard = id => `<div class="wfc" style="--gx:${cells[id].x};--gy:${cells[id].y};--ws:${cells[id].s || 1}">${card(id)}<button type="button" class="wrs" data-w="${id}" aria-label="${esc(tr('Resize {name} (Alt + Plus or Minus)', { name:W_META[id].name }))}" title="${tr('Drag to resize')}"></button><button type="button" class="wbk" data-w="${id}" aria-label="${esc(tr('Put {name} back in the row', { name:W_META[id].name }))}" title="${tr('Back to the Row')}"><svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/></svg></button></div>`;
  $('#wCards').hidden = dock || !autoIds.length;
  $('#wCards').classList.toggle('many', autoIds.length > 7);   // a column down the side holds two rows of cards when there are many
  $('#wCards').style.setProperty('--n', autoIds.length <= 6 ? autoIds.length : Math.ceil(autoIds.length / 2));   // one row, or two even rows
  setHtml($('#wCards'), autoIds.map(card).join(''));
  $('#wFree').hidden = !freeIds.length;
  setHtml($('#wFree'), freeIds.map(freeCard).join(''));
  if (!quiet || wOpen === 'worldclock') renderPanel();   // each minute: only World Clock's open panel changes (never one you type in)
  if (keep) $(`#${keep[0]} [data-w="${keep[1]}"]`)?.focus();
}

/* The open widget sits just above the dock or the cards, never on top of them, and scrolls inside when space is short.
   If it would reach the clock or the chips, they step aside while it is open (body.w-cover). */
function placePanel(){
  const p = $('#wPanel');
  if (p.hidden){ document.body.classList.remove('w-cover'); return; }
  const glance = document.body.dataset.wstyle === 'glance', anchor = glance ? $('#wCards') : $('#wDock');
  const open = glance ? document.querySelector('.wcard[aria-expanded="true"]') : null;
  // above the row of cards or the dock; beside the cards (a side column, or a card with a place of its own): in the middle of the page
  const above = !!anchor && !anchor.hidden && (!glance || (document.body.dataset.cardspos === 'bottom' && !(open && open.closest('#wFree'))) || innerWidth < 900);
  p.dataset.where = above ? 'above' : 'middle';
  if (above){
    const top = anchor.getBoundingClientRect().top, gap = 14;
    p.style.top = 'auto';
    p.style.bottom = Math.round(innerHeight - top + gap) + 'px';
    p.style.maxHeight = Math.max(160, Math.min(560, Math.round(top - gap - 12))) + 'px';
  } else { p.style.top = ''; p.style.bottom = ''; p.style.maxHeight = ''; }
  const pr = p.getBoundingClientRect();
  document.body.classList.toggle('w-cover', [$('#clock'), $('#wChips')].some(el => { if (el.hidden) return false; const r = el.getBoundingClientRect(); return r.bottom > pr.top - 8 && r.top < pr.bottom + 8 && r.right > pr.left && r.left < pr.right; }));
}
addEventListener('resize', () => placePanel());
function renderPanel(){
  const p = $('#wPanel');
  if (!wOpen){ if (!p.hidden){ p.hidden = true; } placePanel(); return; }
  const keep = document.activeElement && p.contains(document.activeElement) ? document.activeElement.id : '';
  if (wOpen === 'pad' && !p.hidden && $('#wPad')) return;
  if (!mwForce && !p.hidden && p.dataset.shown === wOpen && p.contains(document.activeElement) && document.activeElement.matches('input:enabled, select:enabled')) return;   // (1.82.6) never redraw while you type or choose in Habit Streaks, Search or Converter; (1.89.5) a box switched off while it saves is not typing: Safari keeps the focus on it, and a task just added did not show   // never redraw the pad while you type
  p.hidden = false;
  p.dataset.shown = wOpen;
  $('#wPanelTitle').textContent = wOpen === 'note' && WD.info && pinnedBox().box && !pinnedBox().tab.enc ? pinnedBox().box.title : W_META[wOpen].name;
  $('#wBody').innerHTML = panelHTML(wOpen);
  $('#wPanelIcon').innerHTML = svgI(W_META[wOpen].icon);   // (1.82.1) every panel: a picture, the name, a count
  const due = $$('#wBody .wrow:not(.wev)').length;
  $('#wPanelCount').hidden = !due; $('#wPanelCount').textContent = String(due);
  placePanel();
  if (keep && document.getElementById(keep)) document.getElementById(keep).focus();
}

function panelHTML(id){
  const more = (href, text) => `<a class="wmore" href="${href}">${tr(text)}</a>`;
  if (id === 'today'){
    if (WD.tasksErr) return `<p class="wmsg">${esc(tr(WD.tasksErr))}</p>`;
    if (!WD.tasks) return msgP('Loading…');
    const t = siteToday(), l = dueNow();
    const rows = l.map(x => {
      const late = dDiff(t, x.due), when = late === 1 ? tr('yesterday') : late > 1 ? tr('{n} day ago|{n} days ago', { n:late }) : hmOf(x.time);
      return `<label class="wrow${late > 0 ? ' late' : ''}"><input type="checkbox" data-done="${esc(x.id)}" data-due="${esc(x.due)}"><span class="wr-n">${esc(x.name)}</span>${when ? `<span class="wr-t">${esc(when)}</span>` : ''}</label>`;
    }).join('');
    const evs = (WD.events || []).map(e => `<div class="wrow wev" style="--ec:${esc(e.cal.color)}"><span class="wr-n">${esc(e.s)}</span><span class="wr-t">${esc(hmOf(e.t) || tr('All day'))} · ${esc(e.cal.name)}</span></div>`).join('');
    const rems = (WD.rem || []).map(x => `<a class="wrow${x.d < t ? ' late' : ''}" href="../info/#${encodeURIComponent(x.tab)}"><span class="wr-n">${esc(x.n)}</span><span class="wr-t">${x.d === t ? tr('Reminder today') : tr('Reminder') + ' · ' + esc(dShortW(x.d))}</span></a>`).join('');
    return `<div class="wlist">${rows || (evs || rems ? '' : msgP('Nothing due today'))}${rems ? msgP('Reminders From Info', 1) + rems : ''}${evs ? msgP('From Your Calendars', 1) + evs : ''}</div>
      <form class="wqa" id="wQaForm"><input type="text" id="wQa" maxlength="300" autocomplete="off" placeholder="${tr('+ Add a task, press Enter')}" aria-label="${tr('Quick Add')}" aria-describedby="wQaHint"></form>
      <p class="wmsg small" id="wQaHint">${LOC ? 'Pay rent 5 Nov · Netflix 649 monthly' : 'For example: Pay rent 5 Nov, or Netflix 649 monthly'}</p>${more('../tasks/', 'Open Tasks')}`;
  }
  if (id === 'countdown'){
    const c = countdown();
    if (!c) return msgP('Choose a date in Edit › Settings');
    const n = Math.abs(c.days);
    const live = c.days >= 0 ? `<p class="wcl" aria-hidden="true" data-d="${esc(WCFG.countdown.date)}" data-t="${esc(WCFG.countdown.time || '')}">${esc(cdLive(WCFG.countdown.date, WCFG.countdown.time))}</p>` : '';   // the seconds are for the eyes: the sentence above says it for a screen reader
    return `<p class="wcount"><b>${c.days > 1 || c.days < -1 ? n : esc(c.when)}</b><span>${c.days > 1 ? tr('day to {name}|days to {name}', { n, name:esc(c.name) }) : c.days < -1 ? tr('day since {name}|days since {name}', { n, name:esc(c.name) }) : esc(c.name)} · ${esc(dLong(WCFG.countdown.date))}${WCFG.countdown.time ? ', ' + esc(WCFG.countdown.time) : ''}</span></p>${live}`;
  }
  if (id === 'note'){
    if (!WCFG.note.box) return msgP('Choose a note in Edit › Settings');
    if (WD.infoErr) return `<p class="wmsg">${esc(tr(WD.infoErr))}</p>`;
    if (!WD.info) return msgP('Loading…');
    const { tab, box } = pinnedBox();
    if (!box) return msgP('That note is gone. Choose another in Edit › Settings.') + more('../info/', 'Open Info');
    if (tab.enc) return msgP('This note is encrypted. Open it in Info.') + more('../info/', 'Open Info');
    return `<p class="wnote">${esc(box.notes) || `<i>${tr('Empty')}</i>`}</p>${more('../info/', 'Open in Info')}`;
  }
  if (id === 'tools'){
    if (!WD.tools) return msgP('Loading…');
    if (!WD.tools.length) return msgP('Tools you open show up here') + more('../tools/', 'Open Tools');
    return `<div class="wtools">${WD.tools.map(t => `<a href="../tools/#/tool/${encodeURIComponent(t.id)}">${esc(tr(t.name))}</a>`).join('')}</div>${more('../tools/', 'Open Tools')}`;
  }
  if (id === 'calendar') return calendarHTML();
  if (id === 'quote'){
    const q = quoteNow();
    return `<figure class="wquote"><blockquote>“${esc(q[0])}”</blockquote><figcaption>${esc(q[1])}</figcaption></figure><button type="button" class="wbtn" id="wQuoteNext">${tr('Another Quote')}</button>`;
  }
  if (id === 'worldclock'){
    if (!WCFG.zones.length) return msgP('Choose up to three places in Edit › Settings');
    return `<div class="wzones">${WCFG.zones.map(zoneNow).map(z => `<div class="wzone"><span class="wz-n">${esc(z.name)}<small>${esc([z.day, z.off].filter(Boolean).join(' · '))}</small></span><b>${esc(z.time)}</b></div>`).join('')}</div>`;
  }
  if (id === 'weather'){
    if (!WCFG.weather.town) return msgP('Type your town in Edit › Settings');
    if (WD.weatherErr) return `<p class="wmsg">${esc(tr(WD.weatherErr))}</p>`;
    if (!WD.weather) return msgP('Loading…');
    const w = WD.weather, t = siteToday();
    const day = s => s === t ? tr('Today') : dDiff(s, t) === 1 ? tr('Tomorrow') : dParse(s).toLocaleDateString(LOC, { weekday:'long' });
    return `<div class="wwnow">${svgI(W_PIC[w.pic] || '')}<b>${w.temp}${esc(w.unit)}</b><span>${esc(wText(w.text))}<small>${esc(w.place)}</small></span></div>
      <div class="wwdays">${w.days.map(d => `<div class="wwday"><span>${esc(day(d.date))}</span>${svgI(W_PIC[d.pic] || '')}<span class="ww-t">${esc(wText(d.text))}</span><b>${d.max}°</b><span class="ww-min">${d.min}°</span></div>`).join('')}</div>
      ${w.stale ? msgP('Open-Meteo can\'t be reached just now, so this is the last forecast your server got.', 1) : ''}
      <a class="wmore" href="https://open-meteo.com/" target="_blank" rel="noopener">${tr('Weather data by Open-Meteo.com')}</a>`;
  }
  if (id === 'bills'){
    if (WD.tasksErr) return `<p class="wmsg">${esc(tr(WD.tasksErr))}</p>`;
    if (!WD.tasks) return msgP('Loading…');
    const b = billsNow(), t = siteToday();
    if (!b.list.length) return msgP('Nothing left to pay this month') + more('../tasks/', 'Open Tasks');
    return `<div class="wlist">${b.list.slice(0, 8).map(x => `<a class="wrow${x.due < t ? ' late' : ''}" href="../tasks/#task=${encodeURIComponent(x.id)}"><span class="wr-n">${esc(x.name)}</span><span class="wr-t">${esc(dShortW(x.due))} · ${esc(moneyW(x.price, x.cur || (WD.set && WD.set.currency) || ''))}</span></a>`).join('')}</div>
      <p class="wmsg small">${tr('Left this month:')} ${Object.entries(b.tot).map(([c, v]) => esc(moneyW(v, c))).join(' · ')}</p>${more('../tasks/', 'Open Tasks')}`;
  }
  if (id === 'recent'){
    if (!WD.recent) return msgP('Loading…');
    if (!WD.recent.length) return msgP('Links you open show up here') + more('../links/', 'Open Links');
    return `<div class="wtools">${WD.recent.map(x => `<a href="${esc(x.u)}" target="_blank" rel="noopener">${esc(x.n)}</a>`).join('')}</div>${more('../links/', 'Open Links')}`;
  }
  if (id === 'files'){
    if (!WD.files) return msgP('Loading…');
    if (!WD.files.length) return msgP('Your files are locked, so their names show here once Files has opened them in this tab.') + more('../files/', 'Open Files');
    return `<div class="wlist">${WD.files.map(x => `<a class="wrow" href="../files/#q=${encodeURIComponent(x.n)}"><span class="wr-n">${esc(x.n)}</span><span class="wr-t">${esc(new Date(x.t).toLocaleDateString(LOC, { day:'numeric', month:'short' }))}</span></a>`).join('')}</div>${more('../files/', 'Open Files')}`;
  }
  if (id === 'status'){
    if (WD.statusErr) return `<p class="wmsg">${esc(tr(WD.statusErr))}</p>`;
    if (!WD.status) return msgP('Checking…');
    const o = WD.status, bk = o.backup || {}, up = o.update || {}, ago = s => { const d = Math.round((Date.now() / 1000 - s) / 86400); return d < 1 ? tr('today') : d === 1 ? tr('yesterday') : tr('{n} day ago|{n} days ago', { n:d }); };
    const rows = [[tr('Last Backup'), bk.last ? ago(bk.last) : tr('Never'), !bk.last], [tr('Updates'), up.staged ? tr('Ready to install') : up.newer ? tr('Version {v} is out', { v:up.newer }) : tr('Up to date'), !!(up.staged || up.newer)],
      [tr('Protection'), (o.protect ? tr('{a} of {b}', { a:o.protect.on, b:o.protect.total }) : '—'), !!(o.protect && o.protect.on < o.protect.total)], [tr('Secure Connection'), o.https ? tr('Yes (https)') : tr('No'), !o.https]];
    return `<div class="wzones">${rows.map(r => `<div class="wzone${r[2] ? ' late' : ''}"><span class="wz-n">${esc(r[0])}</span><b>${esc(r[1])}</b></div>`).join('')}</div>
      ${(o.alerts || []).slice(0, 3).map(a => `<p class="wmsg small">• ${esc(tr(a.text))}</p>`).join('')}${more('../settings/#overview', 'Open Settings')}`;
  }
  if (id === 'pad'){
    if (WD.padErr) return `<p class="wmsg">${esc(tr(WD.padErr))}</p>`;
    if (!WD.pad) return msgP('Loading…');
    return `<textarea id="wPad" rows="6" maxlength="20000" aria-label="${tr('Scratch Pad')}" placeholder="${tr('Type anything. It saves by itself.')}">${esc(WD.pad.text)}</textarea><p class="wmsg small" id="wPadState" aria-live="polite">${tr('Saves by itself')}</p>`;
  }
  return mwPanel(id);
}

/* the month calendar: today, and the days that have a task (repeating tasks included) */
function stepDue(t, s){
  const n = t.repeat?.n || 1, u = t.repeat?.unit;
  const d = dParse(s);
  if (u === 'day') d.setDate(d.getDate() + n);
  else if (u === 'week') d.setDate(d.getDate() + 7 * n);
  else if (u === 'month' || u === 'year'){
    const m = d.getMonth() + (u === 'month' ? n : 12 * n), y = d.getFullYear() + Math.floor(m / 12), mm = ((m % 12) + 12) % 12;
    const last = new Date(y, mm + 1, 0).getDate();
    return y + '-' + pad2(mm + 1) + '-' + pad2(Math.min(t.day || d.getDate(), last));
  } else return '';
  return dStr(d);
}
function calendarHTML(){
  const t = siteToday(), m = calMonth || t.slice(0, 7);
  const first = dParse(m + '-01'), days = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  const mon = WD.set.week === 'mon', lead = (first.getDay() - (mon ? 1 : 0) + 7) % 7;
  const busy = {};
  for (const x of WD.tasks || []){
    if (x.status !== 'active') continue;
    for (let s = x.due, i = 0; s && s <= m + '-31' && i < 400; s = stepDue(x, s), i++) if (s.startsWith(m)) (busy[s] = busy[s] || []).push(x.name);
  }
  const names = [0, 1, 2, 3, 4, 5, 6].map(i => new Date(2024, 0, (mon ? 1 : 7) + i).toLocaleDateString(LOC || 'en-US', { weekday:'narrow' }));
  let cells = names.map(n => `<span class="wcal-h" aria-hidden="true">${n}</span>`).join('') + '<span></span>'.repeat(lead);
  for (let d = 1; d <= days; d++){
    const s = m + '-' + pad2(d), b = busy[s];
    const label = dParse(s).toLocaleDateString(LOC, { weekday:'long', day:'numeric', month:'long' }) + (b ? ': ' + b.join(', ') : '');
    cells += `<span class="wcal-d${s === t ? ' now' : ''}${b ? ' busy' : ''}" role="gridcell" aria-label="${esc(label)}"${b ? ` title="${esc(b.join(', '))}"` : ''}>${d}</span>`;
  }
  const title = first.toLocaleDateString(LOC, { month:'long', year:'numeric' });
  return `<div class="wcal-nav"><button type="button" class="wx" data-cal="-1" aria-label="${tr('Previous Month')}">‹</button><b>${esc(title)}</b><button type="button" class="wx" data-cal="1" aria-label="${tr('Next Month')}">›</button></div>
    <div class="wcal" role="grid" aria-label="${esc(title)}">${cells}</div>${WD.tasksErr ? `<p class="wmsg small">${esc(tr(WD.tasksErr))}</p>` : ''}<a class="wmore" href="../tasks/">${tr('Open Tasks')}</a>`;
}

