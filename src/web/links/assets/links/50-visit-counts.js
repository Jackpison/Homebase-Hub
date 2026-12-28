/* ---------- visit counts (1.53) ----------
   Every click on a link counts on your server (also a visitor's, once per browser per link every 30 seconds); only you see
   the numbers. Links Settings > Show Visit Counts (on at first) only hides them. Links in encrypted tabs are never counted. */
const showVisits = () => S.auth && (S.data.settings || {}).visitCounts !== false;
const fmtVisits = n => n >= 10000 ? Math.round(n / 1000) + 'k' : n >= 1000 ? (n / 1000).toFixed(1).replace(/\.0$/, '') + 'k' : String(n);
function visitBadge(url) {
  const n = (S.visits || {})[url] | 0;
  if (!showVisits() || !n) return null;
  return h('span', { class: 'vc', 'data-vu': url, title: tr('Opened {n} time|Opened {n} times', { n }), 'aria-label': tr('{n} visit|{n} visits', { n }) }, fmtVisits(n));
}
function countVisit(a) {
  const url = a.dataset.u; if (!url || S.editing) return;
  // a plain request (the link opens in a new tab, so this page stays): Firefox leaves the login cookie off keep-alive requests,
  // and the site's own fetch would retry, which counts as a second click
  fetch(`${API}?action=visit`, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'bookmarks' }, body: JSON.stringify({ url }) })
    .then(r => r.json()).then(j => {
      if (!j || !j.counted || !S.auth || !j.count) return;
      S.visits[url] = j.count;
      document.querySelectorAll('a.main[data-u]').forEach((/** @type {HTMLElement} */ m) => {
        if (m.dataset.u !== url) return;
        const row = m.closest('.row'), old = row.querySelector('.vc'), b = visitBadge(url);
        if (old) old.remove(); if (b) { const c = row.querySelector('.ctrl'); c ? row.insertBefore(b, c) : row.append(b); }
      });
    }).catch(() => {});
}
// (1.72.0) Home's Recent Links: the last links you opened on this device (localStorage; never those of a locked tab; Log Out clears it)
function rememberOpen(/** @type {any} */ a) {
  try {
    const url = a.getAttribute('data-u') || a.href; if (!/^https?:/i.test(url)) return;
    if (S.data.tabs.some(t => t.encrypted && (t.categories || []).some(c => (c.links || []).some(l => l && l.url === url)))) return;
    const title = (a.textContent || '').trim().slice(0, 120) || url;
    const list = JSON.parse(localStorage.getItem('hub-recent-links') || '[]').filter((/** @type {any} */ x) => x && x.u !== url);
    list.unshift({ u: url, n: title, t: Date.now() }); localStorage.setItem('hub-recent-links', JSON.stringify(list.slice(0, 12)));
  } catch { /* storage blocked: nothing to remember */ }
}
document.addEventListener('click', e => { const tg = /** @type {Element} */ (e.target), a = tg.closest && tg.closest('.links a[data-u], .most a[data-u]'); if (a) { countVisit(a); rememberOpen(a); } });
document.addEventListener('auxclick', e => { if (e.button !== 1) return; const tg = /** @type {Element} */ (e.target), a = tg.closest && tg.closest('.links a[data-u], .most a[data-u]'); if (a) countVisit(a); });   // the middle button opens a new tab

/* (1.89.4) how many links Most Used shows: 5 to 10 (Links Settings > How Many to Show), 6 unless chosen */
const mostCount = s => Math.min(10, Math.max(5, Math.round(Number(s && s.mostN)) || 6));
// (1.81.0) Most Used: the links you opened most (never from an encrypted tab), above the page. Counted on the server even when Show Visit Counts hides the numbers; Links Settings > Show Most Used turns it off.
function mostUsed() {
  if (!S.auth || S.q || S.editing || (S.data.settings || {}).showMost === false) return null;   // (1.82.3) it does not depend on Show Visit Counts: with the numbers hidden the strip still shows, without them
  const vis = S.visits || {}, seen = new Set(), all = [];
  for (const t of S.data.tabs) if (!t.encrypted) for (const c of t.categories) for (const l of c.links) {
    if (l.divider || !l.url || seen.has(l.url) || !(vis[l.url] | 0)) continue;
    seen.add(l.url); all.push(l);
  }
  const top = all.sort((a, b) => (vis[b.url] | 0) - (vis[a.url] | 0)).slice(0, mostCount(S.data.settings));
  if (top.length < 2) return null;
  return h('div', { class: 'most', style: '--n:' + top.length }, h('span', { class: 'ml' }, tr('Most Used')), top.map(l => h('a', { href: safeUrl(l.url), target: '_blank', rel: 'noopener noreferrer', title: `${l.title}\n${l.url}`, 'data-u': l.url },
    linkIcon(l, false), h('span', { class: 't' }, l.title), visitBadge(l.url))));
}
/* (1.86.20) A redraw replaces the buttons, so the one you were on (Add Link, after its window closed) was gone and the focus fell to the page.
   It is found again in the new drawing: the same category, the same kind of control, the same name. */
function focusKey() {
  const a = /** @type {HTMLElement|null} */ (document.activeElement), g = $('#grid');
  if (!a || a === document.body || !g || !g.contains(a)) return null;
  const sec = /** @type {HTMLElement|null} */ (a.closest('section.cat'));
  return { cat: sec ? sec.dataset.id : '', tag: a.tagName, name: (a.getAttribute('aria-label') || a.textContent || '').trim() };
}
function focusBack(k) {
  if (!k || (document.activeElement && document.activeElement !== document.body)) return;
  const root = k.cat ? document.querySelector(`#grid section.cat[data-id="${CSS.escape(k.cat)}"]`) : $('#grid');
  if (!root) return;
  const same = [...root.querySelectorAll(k.tag)].find(e => (e.getAttribute('aria-label') || e.textContent || '').trim() === k.name);
  const el = /** @type {HTMLElement|null} */ (same || root.querySelector('.addl'));
  if (el) el.focus({ preventScroll: true });
}
// (1.86.20) Every Links window puts you back where you opened it from when it closes (by Enter, Save or Escape), even after a redraw
let gridKey = null;
document.addEventListener('focusin', e => { const g = $('#grid'); if (g && g.contains(/** @type {Node} */ (e.target))) gridKey = focusKey(); });
document.addEventListener('close', e => { if (/** @type {HTMLElement} */ (e.target).tagName === 'DIALOG') setTimeout(() => focusBack(gridKey), 0); }, true);
function render() {
  const keep = focusKey();
  draw();
  focusBack(keep);
}
function draw() {
  if (drag && drag.started && !drag.allowRender) return; // redraw after the drop instead
  hideTip();
  renderTabs();
  const n = visibleCols();
  document.body.classList.toggle('editing', S.editing);
  document.body.classList.toggle('is-locked', S.locked);
  document.body.classList.toggle('searching', !!S.q);
  document.body.classList.toggle('can-drag', n === COLS && !S.q);
  const eb = $('#editBtn'); eb.classList.toggle('primary', S.editing); eb.textContent = tr(S.editing ? 'Done' : 'Edit'); eb.setAttribute('aria-pressed', String(S.editing));
  eb.hidden = !S.auth && root.hasAttribute('data-ix-bar');   // a visitor logs in from the site's bar
  const grid = $('#grid'); grid.innerHTML = '';
  if (S.locked || !S.data.tabs.length) {
    grid.append(h('div', { class: 'locked' },
      tr(S.locked ? 'This page is private. Log in to see the bookmarks.' : 'There is nothing to show here yet.'),
      S.auth ? null : h('button', { class: 'btn primary', type: 'button', onclick: () => $('#editBtn').click() }, tr(S.setup ? 'Create Password' : 'Log In'))));
    return;
  }
  const q = S.q.toLowerCase(), cur = curTab(), multi = S.data.tabs.length > 1;
  const tabsShown = q ? S.data.tabs : [cur];
  if (!q && S.opening && cur.encrypted && (cur.locked || cur.bad)) { grid.append(h('div', { class: 'skel', role: 'status', 'aria-label': tr('Loading') }, h('i'), h('i'), h('i'))); return; }   // the kept key is being opened
  if (!q && cur.encrypted && (cur.locked || cur.bad)) {   // an encrypted tab nobody has opened yet in this browser
    const what = vault() && vault().login ? 'website password' : 'encryption passphrase';
    grid.append(h('div', { class: 'gate' }, h('span', { class: 'lk', html: ICONS.safe }), h('h3', {}, tr('Encrypted Tab')),
      h('p', {}, tr(cur.bad ? "This tab couldn't be opened with the key this browser kept. Unlock it with your {what}." : 'This tab is encrypted. Unlock it with your {what} to view and edit it.', { what: tr(what) })),
      h('button', { class: 'pill', type: 'button', onclick: () => ensureKey() }, tr('Unlock'))));
    return;
  }
  if (!q && cur.encrypted && !cur.locked) grid.append(h('div', { class: 'encbar' }, h('span', { class: 'lk', html: ICONS.safe }),
    h('span', {}, tr(keepOn() ? 'Encrypted tab, unlocked on this device until you log out or lock it.' : 'Encrypted tab, unlocked on this device until you reload, log out or lock it.')), h('button', { type: 'button', onclick: lockNow }, tr('Lock Now'))));

  const board = h('div', { class: 'board', style: `--cols:${n}` });
  const cols = Array.from({ length: n }, (_, i) => h('div', { class: 'col', 'data-col': i }));
  // On narrower screens, data columns fold together: 2 visible -> (0,2) and (1,3); 1 visible -> all in order
  let shown = 0;
  // (1.64.11) A tab with many categories not drawn yet shows the top of each column at once and fills in the rest over the next frames.
  const fresh = !q && !(drag && drag.started), job = ++fillJob, perCol = new Map(), later = [];
  const quick = fresh && tabsShown.reduce((k, t) => k + t.categories.filter(c => !isDrawn(t, c, multi)).reduce((r, c) => r + catRows(c), 0), 0) > FIRST_ROWS * 2;
  for (let c = 0; c < COLS; c++) {
    const target = cols[n === COLS ? c : n === 2 ? c % 2 : 0];
    for (const t of tabsShown) for (const cat of t.categories.filter(x => x.col === c)) {
      if (drag && drag.started && drag.kind === 'cat' && cat === drag.cat) continue; // it's in the user's hand
      if (quick && (perCol.get(target) || 0) >= FIRST_ROWS) { later.push([target, t, cat]); continue; }
      const sec = fresh ? drawnCategory(t, cat, multi) : renderCategory(t, cat, q, multi);   // (1.64.10) reused when nothing in it changed
      if (sec) { target.append(sec); shown++; perCol.set(target, (perCol.get(target) || 0) + catRows(cat)); }
    }
  }
  if (later.length) fillLater(later, job, multi);
  if (n === COLS) cols.forEach((col, i) => col.append(h('button', { class: 'col-add', type: 'button', 'aria-label': tr('Add Category to column {n}', { n: i + 1 }), onclick: () => addCategory(i) }, tr('Add Category'))));   // (1.86.20) which column, for a screen reader
  else cols[0].append(h('button', { class: 'col-add', type: 'button', onclick: () => addCategory(null) }, tr('Add Category')));
  board.append(...cols);

  if (q && !shown) grid.append(h('div', { class: 'nores' }, tr('Nothing matches "{text}". Press Esc to clear the search.', { text: S.q })));
  if (!q && !cur.categories.length) grid.append(h('div', { class: 'nores first' },
    h('b', {}, tr(S.editing ? 'This tab has no categories yet' : 'This tab is empty')),
    h('span', {}, tr(S.editing ? 'Add one to any column below.' : 'Add a category, then your first links.')),
    S.auth && !S.editing ? h('div', { class: 'firstbtns' },
      h('button', { class: 'btn primary', type: 'button', onclick: () => { const t = /** @type {HTMLElement} */ (document.querySelector('[data-hub=toggle]')); if (t) t.click(); } }, tr('Add Your First Links')),
      h('button', { class: 'btn', type: 'button', onclick: () => { const t = document.getElementById('importBmBtn'); if (t) t.click(); } }, tr('Import From Your Browser'))) : null));   // (1.86.21) or bring the browser's bookmarks in
  if (!q && n === 1 && cur.categories.length > 1) grid.append(jumpRow(cur));
  const most = !q && !cur.encrypted ? mostUsed() : null; if (most) grid.append(most);
  grid.append(board);
}
// (1.89.19) On a phone: every category's name in one row that stays at the top. Pressing one goes there (it may still be waiting to be drawn).
function jumpRow(t) {
  const go = (id, tries) => { const el = document.querySelector(`#grid section.cat[data-id="${CSS.escape(id)}"]`); if (el) el.scrollIntoView({ block: 'start', behavior: 'instant' }); else if (tries) requestAnimationFrame(() => go(id, tries - 1)); };
  return h('nav', { class: 'jump', 'aria-label': tr('Jump to a Category') }, [...t.categories].sort((a, b) => a.col - b.col).map(c => h('button', { type: 'button', style: `--cat:${catColor(t, c)}`, onclick: () => go(c.id, 60) }, c.title)));
}
let lastCols = visibleCols();
addEventListener('resize', () => { const n = visibleCols(); if (n !== lastCols && !drag) { lastCols = n; render(); } });

