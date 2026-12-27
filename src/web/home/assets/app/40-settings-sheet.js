/* ======================================================================
   SETTINGS SHEET
   ====================================================================== */
// (1.86.7) Home Settings is drawn by the shared builder, like every other page's Settings. Home keeps its own tour (70-tour.js), so its button is the page's own.
HUB.settingsWindow('settingsSheet', { title: 'Home Settings', foot: { cancel: 'settingsCancel', save: 'saveSettings', btn: 'btn', pri: 'primary' }, parts: [
  { name: 'General', rows: [{ std: 'title', id: 'sTitle', ph: 'Home', max: 80 },
    { std: 'tour', id: 'sTour', page: 'Home', desc: 'A short look at the clock, the bar, the widgets and Settings.', ctl: '<button type="button" class="btn" id="sTour">' + tr('Take the Tour') + '</button>' }] },
  { name: 'Privacy', rows: [{ std: 'hide', id: 'sPrivate' }] },
  { name: 'Look', rows: [{ title: 'Show the Bar on the Home Page', desc: 'Off keeps Home clean. A corner button opens the menu.', id: 'sHomeBar', sw: 1 },
    { title: 'Glass', rt: 'glass', desc: 'The widgets use the same glass as the bar.', ctl: '<a class="btn" href="../settings/#glass">' + tr('Change') + '</a>' },
    { std: 'editbar', id: 'sEditBar' }] }] });
$('#settingsCancel').addEventListener('click', () => closeSheet('settingsSheet'));
let settingsDraft = null;
function openSheetFor(id){
  if (id === 'settingsSheet') return openSettings();
  if (id === 'widgetsSheet') return openWidgets();
  if (id === 'bgSheet') return openBg();
  openSheet(id);
}
function openSettings(){
  settingsDraft = { title:ADMIN.title, icon:ADMIN.icon };   // (1.68.4) the glass is set in Settings > Appearance > Glass
  $('#sTitle').value = settingsDraft.title;
  $('#sHomeBar').checked = homeBarOn();
  $('#sPrivate').checked = !!ADMIN.private;
  openSheet('settingsSheet');
}
/* Show the Bar on the Home Page: the site-wide setting (Settings > Appearance), shown here too */
const homeBarOn = () => !!(window.HUB && HUB.state && HUB.state().homeBar);
async function saveHomeBar(on){
  if (!window.HUB) throw new Error('Reload the page and try again.');
  const r = await HUB.fetch('../hub/core/api.php?action=settings', { method:'POST', credentials:'same-origin', headers:{ 'Content-Type':'application/json', ...(CSRF ? { 'X-Hub-CSRF':CSRF } : {}) }, body:JSON.stringify({ settings:{ homeBar:on } }) });
  let j = {}; try { j = await r.json(); } catch {}
  if (!r.ok || !j.ok) throw new Error(j.error || 'Could not save the bar setting. Reload the page and try again.');
}
/* Widgets: their own window (the edit pill's Widgets button) */
let widgetsDraft = null, widgetsOrig = { clockPos:'center', cardsPos:'bottom' };
function openWidgets(){
  widgetsDraft = structuredClone(ADMIN.widgets);
  const w = widgetsDraft;
  $('#wShow').checked = wShowNow(); $('#wGrid').checked = wGridOn();
  seg($('#wStyle'), w.style);
  $('#wClock').checked = w.clock;
  seg($('#wClockPos'), w.clockPos || 'center'); seg($('#wCardsPos'), w.cardsPos || 'bottom');
  const lk = w.look || {}; seg($('#wTint'), lk.tint || 'glass'); seg($('#wCorner'), lk.corner || 'round'); $('#wAccent').value = lk.accent || '#ffd45c'; $('#wAccent').dataset.set = lk.accent ? '1' : ''; accSync();
  widgetsOrig = { clockPos:w.clockPos || 'center', cardsPos:w.cardsPos || 'bottom' };
  drawLayouts(); fillCardSel();
  $('#wCdName').value = w.countdown.name; $('#wCdDate').value = w.countdown.date; $('#wCdTime').value = w.countdown.time || '';
  drawWidgetList(); wFoldRestore();
  fillNotePicker();
  drawZones();
  $('#wTown').value = w.weather.town; seg($('#wUnit'), w.weather.unit);
  openSheet('widgetsSheet');
}
/* Settings > Widgets: tick the ones to show, and move them up or down (the dock and the cards follow this order) */
/* (1.84.3) The list is shown in four groups. The arrows move a widget past the next one of its own group; the dock and the cards follow the one list order. */
const W_GROUPS = [['Time', ['countdown', 'calendar', 'worldclock', 'weather', 'year', 'focus', 'habits']], ['Your Stuff', ['today', 'note', 'pad', 'bills', 'quote']], ['Tools', ['tools', 'search', 'convert', 'most']], ['Site', ['recent', 'files', 'status']]];
const wGroupOf = id => (W_GROUPS.find(g => g[1].includes(id)) || ['More'])[0];
function drawWidgetList(){
  const l = widgetsDraft.list, names = [...W_GROUPS.map(g => g[0]), 'More'];
  const near = (i, by) => { const g = wGroupOf(l[i].id); for (let j = i + by; j >= 0 && j < l.length; j += by) if (wGroupOf(l[j].id) === g) return j; return -1; };
  $('#wList').innerHTML = names.map(n => {
    const rows = l.map((w, i) => [w, i]).filter(([w]) => wGroupOf(w.id) === n); if (!rows.length) return '';
    return `<h4 class="wl-gh">${tr(n)}</h4>` + rows.map(([w, i]) => `<div class="g-row wl-row" data-rt="${esc(W_META[w.id].rt)}">
      <label class="g-label" for="wl-${esc(w.id)}">${esc(W_META[w.id].name)}</label>
      <span class="wl-mv"><button type="button" class="btn small" data-wmove="${i}" data-by="-1" aria-label="${esc(tr('Move {name} up', { name:W_META[w.id].name }))}"${near(i, -1) < 0 ? ' disabled' : ''}>↑</button><button type="button" class="btn small" data-wmove="${i}" data-by="1" aria-label="${esc(tr('Move {name} down', { name:W_META[w.id].name }))}"${near(i, 1) < 0 ? ' disabled' : ''}>↓</button></span><input type="checkbox" class="switch" id="wl-${esc(w.id)}" data-wl="${esc(w.id)}"${w.on ? ' checked' : ''}>
    </div>`).join('');
  }).join('');
  wDetailsSync();
}
/* Widget Details: a widget's own settings show only while that widget is on; with none of them on, the whole fold is hidden */
function wDetailsSync(){
  const on = new Set(widgetsDraft.list.filter(w => w.on).map(w => w.id));
  document.querySelectorAll('#widgetsSheet [data-wf]').forEach(r => { const h = /** @type {HTMLElement} */ (r); h.hidden = !on.has(h.dataset.wf || ''); });
  document.querySelectorAll('#wDetails .group').forEach(g => { /** @type {HTMLElement} */ (g).hidden = ![...g.querySelectorAll('[data-wf]')].some(r => !(/** @type {HTMLElement} */ (r)).hidden); });
  $('#wDetails').hidden = ![...$('#wDetails').querySelectorAll('[data-wf]')].some(r => !(/** @type {HTMLElement} */ (r)).hidden);
}
$('#wList').addEventListener('change', e => { const c = e.target.closest('[data-wl]'); if (c){ widgetsDraft.list.find(w => w.id === c.dataset.wl).on = c.checked; wDetailsSync(); } });
$('#wList').addEventListener('click', e => {
  const b = e.target.closest('[data-wmove]'); if (!b) return;
  const l = widgetsDraft.list, i = +b.dataset.wmove, by = +b.dataset.by, g = wGroupOf(l[i].id);
  let j = i + by; while (j >= 0 && j < l.length && wGroupOf(l[j].id) !== g) j += by;
  if (j < 0 || j >= l.length) return;
  const id = l[i].id; l.splice(j, 0, l.splice(i, 1)[0]); drawWidgetList();
  const ni = l.findIndex(w => w.id === id);
  $(`[data-wmove="${ni}"][data-by="${by}"]:not(:disabled)`)?.focus() || $(`[data-wmove="${ni}"]:not(:disabled)`)?.focus();
});
/* remember which fold you left open (this device; only a click on its title counts) */
const wFoldKey = 'hl-wfold';
function wFoldRestore(){ let o = ''; try { o = localStorage.getItem(wFoldKey) || ''; } catch {} document.querySelectorAll('#widgetsSheet .wfold').forEach((d, i) => { /** @type {HTMLDetailsElement} */ (d).open = String(i) === o; }); }
document.querySelectorAll('#widgetsSheet .wfold > summary').forEach((s, i) => s.addEventListener('click', () => { const d = /** @type {HTMLDetailsElement} */ (s.parentNode); try { localStorage.setItem(wFoldKey, d.open ? '' : String(i)); } catch {} }));
$('#wGrid').addEventListener('change', e => { try { localStorage.setItem('hl-wgrid', /** @type {HTMLInputElement} */ (e.target).checked ? '1' : '0'); } catch {} document.body.classList.toggle('wshowh', !!WCFG && wGridOn()); });
$('#wStyle').addEventListener('click', e => { const b = e.target.closest('button[data-v]'); if (!b) return; widgetsDraft.style = b.dataset.v; seg($('#wStyle'), b.dataset.v); });
/* World Clock: three rows of name and time zone; the browser offers its list of time zones */
function drawZones(){
  const z = widgetsDraft.zones;
  $('#wZones').innerHTML = [0, 1, 2].map(i => `<div class="inline"><input type="text" list="tzList" data-zt="${i}" value="${esc(z[i]?.tz || '')}" placeholder="${['Europe/London', 'America/New_York', 'Asia/Tokyo'][i]}" aria-label="${tr('Place {n}: time zone', { n:i + 1 })}" autocomplete="off" spellcheck="false"><input type="text" data-zn="${i}" value="${esc(z[i]?.name || '')}" maxlength="30" placeholder="${tr('Name (optional)')}" aria-label="${tr('Place {n}: name', { n:i + 1 })}"></div>`).join('');
  const dl = $('#tzList');
  if (!dl.options.length && Intl.supportedValuesOf) dl.innerHTML = Intl.supportedValuesOf('timeZone').map(t => `<option value="${esc(t)}">`).join('');
}
const tzOk = tz => { try { new Intl.DateTimeFormat('en', { timeZone:tz }); return /\//.test(tz) || tz === 'UTC'; } catch { return false; } };
/* the Pinned Note list: the boxes of your Info tabs (an encrypted tab's boxes can't be read here, so they are left out) */
async function fillNotePicker(){
  const sel = $('#wNote'), cur = widgetsDraft.note, val = cur.box ? cur.tab + '|' + cur.box : '';
  sel.innerHTML = `<option value="">${tr('None')}</option>` + (val ? `<option value="${esc(val)}">${tr('Loading…')}</option>` : '');
  sel.value = val;
  try {
    const info = await siteJSON('../info/api.php');
    const groups = (info.tabs || []).filter(t => !t.enc && (t.boxes || []).length).map(t => `<optgroup label="${esc(t.name)}">${t.boxes.map(b => `<option value="${esc(t.id + '|' + b.id)}">${esc(b.title)}</option>`).join('')}</optgroup>`).join('');
    sel.innerHTML = `<option value="">${tr('None')}</option>` + groups;
    sel.value = [...sel.options].some(o => o.value === val) ? val : '';
  } catch { sel.innerHTML = `<option value="">${tr('None')}</option>` + (val ? `<option value="${esc(val)}">${tr('The note you chose')}</option>` : ''); sel.value = val; }
}
$('#saveSettings').addEventListener('click', e => withBusy(e.currentTarget, async () => {
  const prev = { title:ADMIN.title, icon:ADMIN.icon, private:ADMIN.private };
  ADMIN.title = $('#sTitle').value.trim() || 'Home';
  ADMIN.private = $('#sPrivate').checked;
  ADMIN.icon = '';   // no separate start page icon any more: the site logo is used
  const bar = $('#sHomeBar').checked, barChanged = bar !== homeBarOn();
  try {
    if (!barChanged) closeSheet('settingsSheet');   // (1.64.4) the window closes at once; the server catches up. If it refuses, it opens again below
    await saveAll(barChanged ? '' : 'Settings saved');
    if (barChanged){ await saveHomeBar(bar); toast('Settings saved'); setTimeout(() => location.reload(), 600); return; }   // the bar comes or goes with a reload
    closeSheet('settingsSheet');
  } catch (err){ Object.assign(ADMIN, prev); toast(err.message, true); openSheet('settingsSheet'); }
}));
$('#saveWidgets').addEventListener('click', e => withBusy(e.currentTarget, async () => {
  const prev = ADMIN.widgets;
  const w = widgetsDraft, [tab, box] = ($('#wNote').value || '|').split('|');
  const zones = [0, 1, 2].map(i => ({ tz:$(`[data-zt="${i}"]`).value.trim(), name:$(`[data-zn="${i}"]`).value.trim() })).filter(z => z.tz);
  const badZone = zones.find(z => !tzOk(z.tz));
  if (badZone){ toast(tr('“{name}” is not a time zone. Pick one from the list, like Europe/London.', { name:badZone.tz }), true); $(`[data-zt]`)?.focus(); return; }
  try { localStorage.setItem('hl-wshow', $('#wShow').checked ? '1' : '0'); } catch {}   // this device only
  w.zones = zones;
  w.weather = { town:$('#wTown').value.trim(), unit:$('#wUnit [aria-checked="true"]')?.dataset.v === 'f' ? 'f' : 'c' };
  w.clock = $('#wClock').checked;
  w.look = { tint:$('#wTint [aria-checked="true"]')?.dataset.v || 'glass', corner:$('#wCorner [aria-checked="true"]')?.dataset.v || 'round', accent:$('#wAccent').dataset.set ? $('#wAccent').value : '', cardAccent:(widgetsDraft.look && widgetsDraft.look.cardAccent) || {} };
  w.clockPos = $('#wClockPos [aria-checked="true"]')?.dataset.v || 'center'; w.cardsPos = $('#wCardsPos [aria-checked="true"]')?.dataset.v || 'bottom';
  if (w.clockPos !== widgetsOrig.clockPos && w.pos) w.pos.clock = null;   // choosing a place here replaces a place you dragged to
  if (w.cardsPos !== widgetsOrig.cardsPos && w.pos) w.pos.cards = {};
  w.countdown = { name:$('#wCdName').value.trim(), date:$('#wCdDate').value, time:$('#wCdTime').value };
  w.note = { tab:tab || '', box:box || '' };
  ADMIN.widgets = w;
  try {
    await saveAll('Widgets saved');
    renderWidgets(); loadWidgets();   // (1.79.12) this device's Show Widgets switch is not part of the saved settings, so draw again
    closeSheet('widgetsSheet');
  } catch (err){ ADMIN.widgets = prev; toast(err.message, true); }
}));


/* (1.82.1) Widgets > Layout and Card Look: Reset Layout, and the look shows on the page while you choose (Cancel puts it back) */
function previewLook(){
  const b = document.body, t = $('#wTint [aria-checked="true"]')?.dataset.v || 'glass', c = $('#wCorner [aria-checked="true"]')?.dataset.v || 'round';
  b.dataset.wtint = t; b.dataset.wcorner = c;
  if ($('#wAccent').dataset.set) b.style.setProperty('--wacc', $('#wAccent').value); else b.style.removeProperty('--wacc');
  accSync();
}
['#wTint', '#wCorner'].forEach(id => $(id).addEventListener('click', () => setTimeout(previewLook, 0)));
$('#wAccent').addEventListener('input', () => { $('#wAccent').dataset.set = '1'; previewLook(); });
$('#wAccentReset').addEventListener('click', () => { $('#wAccent').value = '#ffd45c'; $('#wAccent').dataset.set = ''; previewLook(); });
$('#wResetLayout').addEventListener('click', () => {
  if (!widgetsDraft) return;
  widgetsDraft.pos = { clock:null, cards:{} }; widgetsOrig = { clockPos:'center', cardsPos:'bottom' }; seg($('#wClockPos'), 'center'); seg($('#wCardsPos'), 'bottom');
  toast('Layout reset. Press Save Widgets to keep it.');
});
$('#widgetsSheet').addEventListener('close', () => { if (WCFG) renderWidgets(true); });   // the page goes back to what is saved (after Save, to what was just saved)


/* (1.82.3) Saved layouts (the places, sizes and look under a name, up to six) and a color for one card */
const readLook = () => ({ tint:$('#wTint [aria-checked="true"]')?.dataset.v || 'glass', corner:$('#wCorner [aria-checked="true"]')?.dataset.v || 'round', accent:$('#wAccent').dataset.set ? $('#wAccent').value : '', cardAccent:{ ...((widgetsDraft.look && widgetsDraft.look.cardAccent) || {}) } });
function drawLayouts(){
  const L = widgetsDraft.layouts || [];
  $('#wLayList').innerHTML = L.map((l, i) => `<div class="g-row"><span class="g-label">${esc(l.name)}</span><span class="inline"><button type="button" class="btn" data-lay-use="${i}">${tr('Use')}</button><button type="button" class="btn" data-lay-del="${i}" aria-label="${esc(tr('Delete {name}', { name:l.name }))}">${tr('Delete')}</button></span></div>`).join('');
  $('#wLaySave').disabled = L.length >= 6;
}
$('#wLaySave').addEventListener('click', () => {
  if (!widgetsDraft) return;
  const name = $('#wLayName').value.trim().slice(0, 30); if (!name){ toast('Give the layout a name first.', true); $('#wLayName').focus(); return; }
  const L = widgetsDraft.layouts = (widgetsDraft.layouts || []).filter(l => l.name !== name);
  if (L.length >= 6){ toast('Six layouts are the most. Delete one first.', true); return; }
  L.push({ name, clockPos:$('#wClockPos [aria-checked="true"]')?.dataset.v || 'center', cardsPos:$('#wCardsPos [aria-checked="true"]')?.dataset.v || 'bottom', pos:structuredClone(widgetsDraft.pos || { clock:null, cards:{} }), look:readLook() });
  $('#wLayName').value = ''; drawLayouts(); toast(tr('“{name}” is saved. Press Save Widgets to keep it.', { name }));
});
$('#wLayList').addEventListener('click', e => {
  const t = /** @type {Element} */ (e.target), use = t.closest('[data-lay-use]'), del = t.closest('[data-lay-del]');
  if (!widgetsDraft || !(use || del)) return;
  const L = widgetsDraft.layouts || [];
  if (del){ L.splice(Number(/** @type {HTMLElement} */ (del).dataset.layDel), 1); drawLayouts(); return; }
  const l = L[Number(/** @type {HTMLElement} */ (use).dataset.layUse)]; if (!l) return;
  widgetsDraft.pos = structuredClone(l.pos); widgetsDraft.look = structuredClone(l.look); widgetsOrig = { clockPos:l.clockPos, cardsPos:l.cardsPos };
  seg($('#wClockPos'), l.clockPos); seg($('#wCardsPos'), l.cardsPos); seg($('#wTint'), l.look.tint); seg($('#wCorner'), l.look.corner);
  $('#wAccent').value = l.look.accent || '#ffd45c'; $('#wAccent').dataset.set = l.look.accent ? '1' : ''; fillCardSel(); previewLook();
  toast(tr('“{name}” is chosen. Press Save Widgets to keep it.', { name:l.name }));
});
// (1.83.3) the Settings > Appearance > Colors picker, here for Accent Color and Color for One Card: ten colors that grow under the mouse, your own color, a hex box
const ACC_SW = ['#ffc21a', '#fb923c', '#e11d48', '#f472b6', '#a78bfa', '#8b5cf6', '#3b82f6', '#0ea5e9', '#10b981', '#84cc16'];
const tickOn = (/** @type {string} */ c) => { const n = parseInt(c.slice(1), 16); return ((n >> 16) * 299 + (n >> 8 & 255) * 587 + (n & 255) * 114) / 1000 > 140 ? '#111' : '#fff'; };
document.querySelectorAll('.wpick').forEach(g => {
  const f = /** @type {HTMLInputElement} */ (document.getElementById(/** @type {HTMLElement} */ (g).dataset.for || '')), row = /** @type {HTMLElement} */ (g.querySelector('.ix-apk')), hx = /** @type {HTMLInputElement} */ (g.querySelector('.ix-hex'));
  row.innerHTML = ACC_SW.map((c, i) => `<button type="button" data-c="${c}" data-hex="${c}" style="--c:${c}" aria-label="${tr('Color {name}', { name:c })}" aria-pressed="false" tabindex="${i ? -1 : 0}"><svg class="ix-apt" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5l3 3 7-7" stroke="${tickOn(c)}"/></svg></button>`).join('');
  const put = (/** @type {string} */ c) => { f.value = c; f.dispatchEvent(new Event('input', { bubbles:true })); };
  const btns = /** @type {HTMLElement[]} */ ([...row.querySelectorAll('button')]);
  btns.forEach((b, i) => {
    b.addEventListener('click', () => put(b.dataset.c || '#ffc21a'));
    b.addEventListener('keydown', e => { const d = /** @type {any} */ ({ ArrowRight:1, ArrowDown:1, ArrowLeft:-1, ArrowUp:-1 })[e.key]; if (!d) return; e.preventDefault(); const n = btns[(i + d + btns.length) % btns.length]; btns.forEach(x => { x.tabIndex = -1; }); n.tabIndex = 0; n.focus(); });
  });
  hx.addEventListener('input', () => { let v = hx.value.trim().replace(/^#/, ''); if (/^[0-9a-f]{3}$/i.test(v)) v = v.replace(/./g, '$&$&'); const ok = /^[0-9a-f]{6}$/i.test(v); hx.classList.toggle('bad', !ok); if (ok) put('#' + v.toLowerCase()); });
  hx.addEventListener('blur', () => { hx.value = f.value; hx.classList.remove('bad'); });
  f.addEventListener('input', () => accSync());
});
function accSync(){
  document.querySelectorAll('.wpick').forEach(g => {
    const f = /** @type {HTMLInputElement} */ (document.getElementById(/** @type {HTMLElement} */ (g).dataset.for || '')), hx = /** @type {HTMLInputElement} */ (g.querySelector('.ix-hex')), v = f.value.toLowerCase();
    if (document.activeElement !== hx){ hx.value = v; hx.classList.remove('bad'); }
    g.querySelectorAll('.ix-apk button').forEach(b => { const on = /** @type {HTMLElement} */ (b).dataset.c === v; b.setAttribute('aria-pressed', String(on)); });
  });
}
function fillCardSel(){
  const sel = /** @type {HTMLSelectElement} */ ($('#wCardSel')), keep = sel.value;
  sel.innerHTML = Object.keys(W_META).map(id => `<option value="${id}">${esc(W_META[id].name)}</option>`).join(''); if (keep) sel.value = keep;
  cardAccShow();
}
function cardAccShow(){ const c = (widgetsDraft && widgetsDraft.look && widgetsDraft.look.cardAccent) || {}, id = /** @type {HTMLSelectElement} */ ($('#wCardSel')).value; $('#wCardAcc').value = c[id] || '#ffd45c'; accSync(); }
$('#wCardSel').addEventListener('change', cardAccShow);
$('#wCardAcc').addEventListener('input', () => { if (!widgetsDraft) return; widgetsDraft.look = widgetsDraft.look || {}; (widgetsDraft.look.cardAccent = widgetsDraft.look.cardAccent || {})[/** @type {HTMLSelectElement} */ ($('#wCardSel')).value] = $('#wCardAcc').value; });
$('#wCardAccReset').addEventListener('click', () => { if (!widgetsDraft || !widgetsDraft.look || !widgetsDraft.look.cardAccent) return; delete widgetsDraft.look.cardAccent[/** @type {HTMLSelectElement} */ ($('#wCardSel')).value]; cardAccShow(); });
