/* ---------- render ---------- */
function visibleCols() { return innerWidth >= 1100 ? 4 : innerWidth >= 700 ? 2 : 1; }

// The tabs: one wrapper per tab (the tab and its pencil, shown while editing). Drag a tab to move it (tabs.js); Alt + Left/Right does the same from the keyboard.
const tabDrag = HubTabs.drag($('#tabs'), { enabled: () => S.editing, onDrop(order, focusId) {
  const by = new Map(S.data.tabs.map(x => [x.id, x]));
  S.data.tabs.splice(0, S.data.tabs.length, ...order.map(id => by.get(id)).filter(Boolean));
  persist('Tabs moved'); if (focusId) { const a = /** @type {HTMLElement | null} */ (document.querySelector(`#tabs .tab[data-tab="${CSS.escape(focusId)}"]`)); if (a) a.focus(); }
} });
$('#tabs').addEventListener('dragstart', e => { if (S.editing) e.preventDefault(); });   // a tab is a link: the browser must not drag it as one
// The icon of a tab: the one chosen for it (Edit Tab), else the ribbon.
const tabIcon = t => HubTabs.isIcon(t.icon) ? h('span', { 'aria-hidden': 'true', html: HubTabs.iconSvg(t.icon) }).firstChild : ribbon();
function renderTabs() {
  const wrap = $('#tabs'); wrap.innerHTML = '';
  const tabs = S.data.tabs, cur = curTab();
  tabs.forEach(t => {
    const active = t === cur && !S.q;
    wrap.append(h('div', { class: 'tabi' + (active ? ' on' : ''), 'data-t': t.id, role: 'none' },
      h('a', { class: 'tab' + (active ? ' active' : ''), href: '#' + encodeURIComponent(t.id), 'data-tab': t.id, role: 'tab', style: isHex(t.ribbon) ? `--tc:${t.ribbon}` : null, 'aria-selected': active ? 'true' : 'false',
        onclick: e => { if (tabDrag.justDragged()) { e.preventDefault(); return; } if (S.editing && active) { e.preventDefault(); editTab(t); return; } if (S.q) { $('#q').value = ''; S.q = ''; } } }, tabIcon(t), h('span', {}, t.title), t.encrypted && (t.locked || t.bad) ? null : h('small', {}, String(t.categories.reduce((n, c) => n + linkCount(c), 0))),
        h('span', { class: 'tslot', 'aria-label': t.private ? tr(t.encrypted ? 'encrypted' : 'private') : null, title: t.private ? tr(t.encrypted ? 'Encrypted: locked with your passphrase' : 'Private: visible only when logged in') : null, html: t.private ? (t.encrypted ? ICONS.safe : ICONS.lock) : '' })),
      h('button', { class: 'pen', type: 'button', title: tr('Edit Tab'), 'aria-label': tr('Edit tab {name}', { name: t.title }), html: ICONS.edit, onclick: () => { if (!tabDrag.justDragged()) editTab(t); } })));
  });
  if (S.editing) wrap.append(h('button', { class: 'tab add', type: 'button', onclick: addTab, title: tabs.length >= MAX_TABS ? tr('You can have up to {n} tabs', { n: MAX_TABS }) : tr('New Tab') }, ribbon(true), tr('New Tab')));   // (1.79.3) still there at the limit: it says why instead of vanishing
  const act = wrap.querySelector('.tab.active');
  if (act && wrap.scrollWidth > wrap.clientWidth) act.scrollIntoView({ block: 'nearest', inline: 'center' });
}
function addTab() {
  if (S.data.tabs.length >= MAX_TABS) return toast(`You can have up to ${MAX_TABS} tabs`, true);
  editTab(null);
}
// New Tab and Edit Tab: the window itself is shared with Info (tabs.js); what saving does is Links' own.
function editTab(t) {
  const stuck = !!(t && t.encrypted && (t.locked || t.bad));   // a locked tab can only be turned back to plain text after unlocking it
  const noKey = !vault() && !(t && t.encrypted);   // keys are made in Settings › Security › Encryption
  HubTabs.edit({
    isNew: !t, title: t ? 'Edit Tab' : 'New Tab', saveLabel: t ? 'Save Tab' : 'Add Tab', name: t ? t.title : '',
    color: t && isHex(t.ribbon) ? t.ribbon : '', colorShown: colorsFor(mode()).ribbon, colorLabel: 'Ribbon Color', colorHint: 'Default uses the ribbon color from Colors.',
    icon: t && t.icon, iconDefault: 'bookmark', priv: !!(t && t.private), enc: !!(t && t.encrypted),
    encWhy: !CAN_ENC ? 'Needs a secure (https) connection.' : noKey ? 'Set an encryption passphrase first: Settings › Security › Encryption.' : stuck ? 'Unlock this tab first to change this.' : '',
    canDelete: !!t && S.data.tabs.length > 1,
    async onSave(v, ctl) {
      const wantEnc = v.enc, wasEnc = !!(t && t.encrypted);
      if (wantEnc && !wasEnc && !(await ensureKey())) { ctl.say('Encryption was not turned on.'); return; }
      if (!wantEnc && wasEnc && !confirm(tr('Store this tab as readable text again? Its links will no longer be encrypted on the server.'))) return;
      let tab = t;
      if (!tab) {
        if (S.data.tabs.length >= MAX_TABS) { ctl.say(`You can have up to ${MAX_TABS} tabs`); return; }
        tab = { id: uid(), title: v.name, categories: [] };
        S.data.tabs.push(tab); S.tab = tab.id; history.replaceState(null, '', '#' + tab.id);
      }
      tab.title = v.name;
      if (v.color) tab.ribbon = v.color; else delete tab.ribbon;
      if (v.icon) tab.icon = v.icon; else delete tab.icon;
      if (wantEnc) { tab.encrypted = true; tab.private = true; if (!wasEnc) { tab._blob = ''; tab._plain = ''; tab.locked = false; tab.bad = false; } }
      else {
        if (wasEnc) { delete tab.encrypted; delete tab._blob; delete tab._plain; delete tab.locked; delete tab.bad; }
        if (v.priv) tab.private = true; else delete tab.private;
      }
      ctl.close();
      persist((t ? 'Tab saved: ' : 'Tab added: ') + tab.title);
    },
    onDelete(ctl) {
      const tabs = S.data.tabs, ti = tabs.indexOf(t);   // (1.65.0) the Delete Tab button is held to confirm
      const gone = tabs.splice(ti, 1)[0]; S.tab = tabs[Math.max(0, ti - 1)].id; history.replaceState(null, '', '#' + S.tab); ctl.close(); persist('');
      undoable('Tab deleted: ' + gone.title, () => { tabs.splice(Math.min(ti, tabs.length), 0, gone); S.tab = gone.id; history.replaceState(null, '', '#' + S.tab); persist('Tab restored'); });
    }
  });
}
async function addCategory(col) {
  const t = curTab();
  const n = await askName(tr('Add Category to {name}', { name: t.title }), '', 'Add Category'); if (!n) return;
  t.categories.push({ id: uid(), title: n, links: [], col: col == null ? shortestCol(t) : col });
  persist(said(t, 'Category added', n));
}

/* (1.64.10) A category's drawn section is kept and used again while nothing it shows has changed: its links (and which objects they are, since
   its buttons act on them), its place in the columns, edit mode, Icons from Google, visit counts and the tab's lock. Switching back to a tab then
   draws nothing, and moving or editing one link redraws only its own category. Search results and a drag in progress are always drawn fresh. */
const drawnCats = new WeakMap(), objIds = new WeakMap(); let nextObjId = 1;
const oid = o => { let v = objIds.get(o); if (!v) { v = nextObjId++; objIds.set(o, v); } return v; };
function catSig(t, cat, multi) {
  const same = t.categories.filter(c => c.col === cat.col), vis = S.visits || {};
  return [oid(t), oid(cat), t.categories.indexOf(cat), same.indexOf(cat), same.length, t.encrypted ? 1 : 0, S.editing ? 1 : 0, multi ? 1 : 0,
    showVisits() ? 1 : 0, webIcons() ? 1 : 0, cat.links.map(oid).join(','), cat.links.map(l => vis[l.url] | 0).join(','), catColor(t, cat), shut.has(cat.id) ? 1 : 0, JSON.stringify(cat)].join('\u0001');
}
const FIRST_ROWS = 24;   // (1.67.1) about one screen of rows in each column (it was 3 categories, which could be hundreds of links)
const catRows = c => c.links.length + 2;   // its links and its heading
let fillJob = 0;
function isDrawn(t, cat, multi) { const hit = drawnCats.get(cat); return !!hit && hit.sig === catSig(t, cat, multi); }
// Draws the rest of a tab a few categories at a time (about 12 ms of work per frame), in order, before each column's Add Category button.
// A newer drawing of the page (another tab, an edit) stops it: its board is gone.
function fillLater(list, job, multi) {
  const step = () => {
    if (job !== fillJob) return;
    const t0 = performance.now();
    while (list.length && performance.now() - t0 < 12) { const [col, t, cat] = list.shift(); col.insertBefore(drawnCategory(t, cat, multi), col.querySelector(':scope > .col-add')); }
    if (list.length) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
function drawnCategory(t, cat, multi) {
  const sig = catSig(t, cat, multi), hit = drawnCats.get(cat);
  if (hit && hit.sig === sig) return hit.sec;
  const sec = renderCategory(t, cat, '', multi); drawnCats.set(cat, { sig, sec }); return sec;
}
/* (1.89.3) what the menus and buttons of edit mode do. Moving keeps the Move menu open on the same category or link, so it can go several steps. */
const tabOf = cat => S.data.tabs.find(t => t.categories.includes(cat));
const movedMsg = (cat, l) => said(tabOf(cat), l.divider ? 'Divider moved' : 'Link moved', nameOf(l));
const removeLink = (cat, i) => { const l = cat.links[i]; cat.links.splice(i, 1); persist(''); undoable(said(tabOf(cat), 'Link deleted', nameOf(l)), () => { cat.links.splice(Math.min(i, cat.links.length), 0, l); persist('Link restored'); }); };
const removeDivider = (cat, i) => { const d = cat.links.splice(i, 1)[0]; persist(''); undoable('Divider removed', () => { cat.links.splice(Math.min(i, cat.links.length), 0, d); persist('Divider is back'); }); };
const rowMore = (cat, i) => /** @type {HTMLElement | null} */ (document.querySelector(`#grid section.cat[data-id="${CSS.escape(cat.id)}"] li[data-i="${i}"] .more`));
const focusOn = (items, last) => items.map(it => (it && it.label === last ? { ...it, focus: true } : it));   // the menu opens again with the same choice under your finger or key
function rowMoves(cat, i) {
  const go = d => { if (!move(cat.links, i, d)) return; persist(movedMsg(cat, cat.links[i + d])); const b = rowMore(cat, i + d); if (b && b.offsetParent) { b.focus(); openMenu(b, focusOn(rowMoves(cat, i + d), d < 0 ? 'Move Up' : 'Move Down')); } };
  return [i > 0 && { label: 'Move Up', icon: 'mup', run: () => go(-1) }, i < cat.links.length - 1 && { label: 'Move Down', icon: 'mdown', run: () => go(1) }];
}
function catMenu(t, cat, at) {
  return [
    { label: 'Rename', icon: 'edit', run: async () => { const n = await askName(tr('Rename Category'), cat.title, 'Save'); if (n) { cat.title = n; persist(said(t, 'Category renamed', n)); } } },
    { label: 'Color…', icon: 'dot', tint: isHex(cat.color) ? cat.color : autoColors(t).get(cat.id), run: () => openMenu(at, catColors(t, cat, () => openMenu(at, catMenu(t, cat, at)))) },
    catMoves(t, cat).length > 0 && { label: 'Move…', icon: 'move', run: () => openMenu(at, catMoves(t, cat, () => openMenu(at, catMenu(t, cat, at)))) },
    { label: 'Add Divider', icon: 'line', run: () => { cat.links.push({ divider: true }); persist('Divider added'); } },
    { sep: true },
    { label: 'Delete', icon: 'bin', danger: true, run: () => { const ci = t.categories.indexOf(cat); t.categories.splice(ci, 1); persist(''); undoable(said(t, 'Category deleted', cat.title), () => { t.categories.splice(Math.min(ci, t.categories.length), 0, cat); persist('Category restored'); }); } }];
}
function catColors(t, cat, back) {
  const set = c => () => { if (c) cat.color = c; else delete cat.color; persist(said(t, 'Category color changed', cat.title)); };
  return [{ label: 'Back', icon: 'back', run: back }, { sep: true }, { label: 'Automatic', icon: 'dot', focus: !isHex(cat.color), run: set('') },
    ...CAT_COLORS.map(([label, c]) => ({ label, icon: 'dot', tint: c, focus: cat.color === c, run: set(c) }))];
}
function catMoves(t, cat, back) {
  const same = t.categories.filter(c => c.col === cat.col), pos = same.indexOf(cat);
  const go = (label, fn) => () => { fn(); persist(said(t, 'Category moved', cat.title)); const b = /** @type {HTMLElement | null} */ (document.querySelector(`#grid section.cat[data-id="${CSS.escape(cat.id)}"] .cat-head .more`)); if (b) { b.scrollIntoView({ block: 'nearest', behavior: 'instant' }); b.focus(); openMenu(b, focusOn(catMoves(t, cat, () => openMenu(b, catMenu(t, cat, b))), label)); } };
  const out = [
    pos > 0 && { label: 'Move Up', icon: 'mup', run: go('Move Up', () => moveWithinCol(t, cat, -1)) },
    pos < same.length - 1 && { label: 'Move Down', icon: 'mdown', run: go('Move Down', () => moveWithinCol(t, cat, 1)) },
    cat.col > 0 && { label: 'Column on the Left', icon: 'left', run: go('Column on the Left', () => placeInCol(t, cat, cat.col - 1)) },
    cat.col < COLS - 1 && { label: 'Column on the Right', icon: 'right', run: go('Column on the Right', () => placeInCol(t, cat, cat.col + 1)) }].filter(Boolean);
  return back ? [{ label: 'Back', icon: 'back', run: back }, { sep: true }, ...out] : out;
}
function renderCategory(t, cat, q, multi) {
  let items = cat.links.map((l, i) => ({ l, i }));
  if (q) items = items.filter(({ l }) => !l.divider && ((l.title || '').toLowerCase().includes(q) || (l.url || '').toLowerCase().includes(q)
    || (l.extra || []).some(x => (x.title || '').toLowerCase().includes(q))));
  if (q && !items.length) return null;
  const count = linkCount(cat);

  // Pressing the name folds the category away
  const closed = !q && shut.has(cat.id);
  const fold = () => { const on = !shut.has(cat.id); setShut(cat.id, on); sec.classList.toggle('shut', on); head.querySelector('.fold').setAttribute('aria-expanded', String(!on)); };
  const E = S.editing;   // (1.64.11) the edit controls (hidden unless editing) are only built while editing: most of the work of drawing a tab
  const head = h('div', { class: 'cat-head' },
    E ? h('span', { class: 'grip', html: ICONS.grip, 'aria-hidden': 'true' }) : null,
    h('h2', {}, h(q ? 'span' : 'button', { class: 'fold', type: q ? null : 'button', 'aria-expanded': q ? null : String(!closed), onclick: q ? null : fold },
      h('span', { class: 'ct' }, q && multi ? h('span', { class: 'from' }, t.title + ' / ') : null, cat.title),
      h('span', { class: 'count' }, String(q ? items.length : count)), q ? null : iconNodes(ICONS.chev))),
    !E ? null : h('div', { class: 'ctrl' },
      ib('plus', tr('Add Link to {name}', { name: cat.title }), () => { if (shut.has(cat.id)) fold(); openLink(cat, -1); }, 'addl'),
      moreBtn(tr('More for {name}', { name: cat.title }), at => catMenu(t, cat, at))));

  const ul = h('ul', { class: 'links', 'data-cat': cat.id });
  const dragHandle = () => E ? h('span', { class: 'lgrip', html: ICONS.lgrip, 'aria-hidden': 'true' }) : null;
  for (const { l, i } of items) {
    if (drag && drag.started && drag.kind === 'link' && l === drag.link) continue; // in the user's hand
    let li;
    if (l.divider) {
      ul.append(li = h('li', { class: 'divider-row', 'data-i': i }, dragHandle(), h('div', { class: 'divider', role: 'separator' }),
        !E ? null : h('div', { class: 'ctrl' },
          ib('del', tr('Remove Divider'), () => removeDivider(cat, i), 'del pc'),
          moreBtn(tr('More for This Divider'), () => [...rowMoves(cat, i), { sep: true }, { label: 'Remove', icon: 'bin', danger: true, run: () => removeDivider(cat, i) }], 'tch'))));
      if (E) li.addEventListener('pointerdown', e => startLinkDrag(e, t, cat, l, li));
      continue;
    }
    ul.append(li = h('li', { class: 'row', 'data-i': i }, dragHandle(),
      h('a', { class: 'main', href: safeUrl(l.url), target: '_blank', rel: 'noopener noreferrer', title: l.url, 'data-host': hostOf(l.url), 'data-u': t.encrypted ? null : l.url },
        linkIcon(l, t.encrypted), h('span', { class: /\S{9}/.test(l.title) ? 't long' : 't' }, l.title)),
      (l.extra || []).map(x => h('a', { class: 'extra', href: safeUrl(x.url), target: '_blank', rel: 'noopener noreferrer', title: x.url, 'data-u': t.encrypted ? null : x.url }, x.title)),
      t.encrypted ? null : visitBadge(l.url),   // at the end of the row, so the numbers line up (1.53.8)
      !E ? null : h('div', { class: 'ctrl' },
        ib('edit', tr('Edit Link'), () => openLink(cat, i), 'pc'),
        ib('del', tr('Delete Link'), () => removeLink(cat, i), 'del pc'),
        moreBtn(tr('More for {name}', { name: l.title || l.url }), () => [{ label: 'Edit', icon: 'edit', run: () => openLink(cat, i) }, ...rowMoves(cat, i), { sep: true },
          { label: 'Delete', icon: 'bin', danger: true, run: () => removeLink(cat, i) }], 'tch'))));
    if (E) li.addEventListener('pointerdown', e => startLinkDrag(e, t, cat, l, li));
  }
  if (!cat.links.length) ul.append(h('li', { class: 'empty-cat' }, tr(S.editing ? 'No links yet. Press + to add one.' : 'No links yet.')));

  const sec = h('section', { class: 'cat' + (closed ? ' shut' : ''), 'data-id': cat.id, style: `--cat:${catColor(t, cat)}` }, head, ul);
  head.addEventListener('pointerdown', e => startDrag(e, t, cat, sec));
  return sec;
}

