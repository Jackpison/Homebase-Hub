/*! Homebase Hub - https://github.com/Jackpison/Homebase-Hub
 * Copyright (C) 2026 Jackpison
 * SPDX-License-Identifier: GPL-3.0-only
 * This program is free software: you can redistribute it and/or modify it under the terms of the GNU General Public License
 * as published by the Free Software Foundation, version 3 of the License. It is distributed in the hope that it will be
 * useful, but WITHOUT ANY WARRANTY; see <https://www.gnu.org/licenses/> for details.
 */
/* Links > Import Bookmarks. Loaded by links.js the first time the menu item is used.
   Reads a browser's bookmark export (the "Netscape bookmark file" every browser writes: Chrome, Edge, Firefox, Brave,
   Opera, Safari) in this browser with DOMParser. Nothing is uploaded except the normal Links save. Text from the file is
   only ever placed with textContent or as a form value, never as markup. */
// @ts-check
(function () {
  'use strict';
  const tr = window.HUB.tr, trm = window.HUB.trm;   // (1.90.0) the site's language
  const MAX_BYTES = 5 * 1048576, MAX_LINKS = 5000, MAX_SAVE = 2900000;   // the server takes saves up to 3 MB
  const MAX_TITLE = 200, MAX_CAT = 80;
  const OK_SCHEMES = ['http:', 'https:', 'ftp:'];
  const CONTAINERS = /^(bookmarks bar|bookmarks toolbar|other bookmarks|mobile bookmarks|favorites|favourites|favorites bar|bookmarks menu|bookmarks|reading list|imported|speed dial)$/i;

  const clean = (s, max) => String(s || '').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069\ufeff\ufffd]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

  /** A URL for comparing: host in small letters, no #part, no slash at the end. '' when it is not a web address. */
  function urlKey(u) {
    try {
      const x = new URL(u);
      if (!OK_SCHEMES.includes(x.protocol)) return '';
      let path = x.pathname.replace(/\/+$/, '');
      return x.protocol + '//' + x.host.toLowerCase() + path + x.search;
    } catch (e) { return ''; }
  }

  /** "A / B / C", or for a long path its end: "… / Level 11 / Level 12" (so deep folders stay apart). */
  function pathName(parts) {
    const all = parts.join(' / ');
    if (all.length <= MAX_CAT) return all;
    let tail = parts[parts.length - 1].slice(0, MAX_CAT - 4);
    for (let i = parts.length - 2; i >= 0 && ('… / ' + parts[i] + ' / ' + tail).length <= MAX_CAT; i--) tail = parts[i] + ' / ' + tail;
    return '… / ' + tail;
  }

  /** The whole file as folders and links. Throws an Error with a sentence for the person. */
  function parse(text, importName) {
    if (typeof text !== 'string' || !text.trim()) throw new Error('That file is empty.');
    const head = text.slice(0, 4096), ctl = (head.match(/[\u0000-\u0008\u000e-\u001a]/g) || []).length;
    if (ctl > 8 || !/<dt[\s>]/i.test(text) || !/<a[\s>]/i.test(text) && !/<h3[\s>]/i.test(text))
      throw new Error('That file is not a bookmarks export. In your browser, open the bookmarks manager and choose Export Bookmarks (an .html file).');
    // Bookmark exports never hold pictures or event handlers. Take them out before parsing, so a hostile file cannot even make the
    // browser try one (a parsed document never runs them, but newer Chromium still reports the blocked onerror of an <img> in it).
    // (2026-11) Complete, not one pass: the tags are removed until nothing changes ("<im<img>g>" left an <img> after one pass), and any
    // "<" still in front of such a name becomes text, so it can never turn into an element. Event attributes: below.
    const MEDIA = /<\/?(img|image|picture|source|svg|video|audio|track|iframe|object|embed|link)\b[^>]*>/gi;
    let safe = text, was;
    do { was = safe; safe = safe.replace(MEDIA, ''); } while (safe !== was);
    safe = safe.replace(/<(?=\/?(?:img|image|picture|source|svg|video|audio|track|iframe|object|embed|link)\b)/gi, '&lt;');
    // Event attributes are renamed before parsing (newer Chromium reports an inline handler in a parsed file as a refused script). Each tag
    // is found whole, quoted values included (a ">" inside quotes does not end it), and every on...= in it is renamed in one pass: the new
    // name ("data-x-on...") never starts a match again, so nothing is left behind.
    safe = safe.replace(/<(?:[^>"']|"[^"]*"|'[^']*')*>/g, (tag) => tag.replace(/([\s/])on([a-z]+)(\s*=)/gi, '$1data-x-on$2$3'));
    const doc = new DOMParser().parseFromString(safe, 'text/html');   // a parsed document never runs scripts or loads images
    doc.querySelectorAll('*').forEach((el) => { for (const a of [...el.attributes]) if (/^on/i.test(a.name)) el.removeAttribute(a.name); });
    // the top list: where the first entry sits (inside the outer <DL> in most exports; straight in the page in some Safari ones)
    const first = doc.querySelector('dt');
    let root = first && first.parentElement;
    while (root && (root.tagName === 'P' || root.tagName === 'DIV')) root = root.parentElement;
    if (!root) throw new Error('That file is not a bookmarks export.');
    /** @type {{cats: Map<string, any[]>, skipped: {scheme: number, dupFile: number}, links: number, folders: number, mapping: any[]}} */
    const out = { cats: new Map(), skipped: { scheme: 0, dupFile: 0 }, links: 0, folders: 0, mapping: [] };
    const seen = new Set();
    const cat = (name, from) => {
      name = clean(name, MAX_CAT) || importName;
      if (!out.cats.has(name)) { out.cats.set(name, []); out.mapping.push([from, name]); }
      return out.cats.get(name);
    };
    function addLink(a, into) {
      const href = String(a.getAttribute('href') || '').trim();
      let url;
      try { url = new URL(href); } catch (e) { out.skipped.scheme++; return; }
      if (!OK_SCHEMES.includes(url.protocol) || !url.hostname) { out.skipped.scheme++; return; }
      const key = urlKey(url.href);
      if (seen.has(key)) { out.skipped.dupFile++; return; }
      seen.add(key);
      out.links++;
      into.push({ title: clean(a.textContent, MAX_TITLE) || url.hostname, url: url.href, key });
    }
    // The items of one list: <dt> entries, also when a stray <p> or <div> wraps them (old exports leave <p> unclosed).
    function items(dl) {
      const res = [];
      for (const e of dl.children) {
        const tag = e.tagName;
        if (tag === 'DT') res.push(e);
        else if (tag === 'P' || tag === 'DIV') res.push(...items(e));
      }
      return res;
    }
    function sublist(dt) {
      const inside = [...dt.children].find(e => e.tagName === 'DL');
      if (inside) return inside;
      // Firefox writes a folder's description (<DD>) before its list; the parser then puts the list inside the <DD>
      for (let n = dt.nextElementSibling; n; n = n.nextElementSibling) {
        if (n.tagName === 'DL') return n;
        if (n.tagName !== 'DD') return null;
        const d = [...n.children].find(e => e.tagName === 'DL');
        if (d) return d;
      }
      const inDd = [...dt.children].find(e => e.tagName === 'DD');
      return inDd ? [...inDd.children].find(e => e.tagName === 'DL') || null : null;
    }
    // depth 0: the top of the file. Top folders are containers (their own links get a category named after them);
    // their folders become categories; deeper folders become "Folder / Subfolder".
    function walk(dl, path, depth) {
      for (const dt of items(dl)) {
        const h = [...dt.children].find(e => e.tagName === 'H3' || e.tagName === 'A');
        if (!h) continue;
        if (h.tagName === 'A') {
          // the category: the folder path without the browser's own container at the top ("Bookmarks bar" and the like)
          const named = path.filter((p, i) => !(i === 0 && CONTAINERS.test(p)));
          const name = depth === 0 ? importName : named.length ? pathName(named) : path[0];
          addLink(h, cat(name, depth === 0 ? '(Top of the File)' : path.join(' / ')));
          continue;
        }
        const sub = sublist(dt); if (!sub) continue;
        out.folders++;
        if (depth > 40) continue;   // a file nested this deep is not a real export
        walk(sub, path.concat(clean(h.textContent, MAX_CAT) || 'Folder'), depth + 1);
      }
    }
    walk(root, [], 0);
    // folders without links of their own make no category
    for (const [k, v] of [...out.cats]) if (!v.length) out.cats.delete(k);
    out.mapping = out.mapping.filter(([, name]) => out.cats.has(name));
    if (!out.links && !out.skipped.scheme && !out.skipped.dupFile) throw new Error('No bookmarks were found in that file.');
    if (out.links > MAX_LINKS) throw new Error(tr('That file has {n} links. Import up to {max} at a time: export one folder at a time from your browser.', { n: out.links, max: MAX_LINKS }));
    return out;
  }

  /* ---------- the dialog ---------- */
  const el = (tag, props, ...kids) => {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') e.className = v; else if (k === 'text') e.textContent = v; else if (k in e && typeof v !== 'string') e[k] = v; else e.setAttribute(k, v === true ? '' : v);
    }
    for (const c of kids) if (c != null) e.append(c);
    return e;
  };
  const linksN = n => tr('{n} link|{n} links', { n }), cats = n => tr('{n} category|{n} categories', { n }), imported = () => tr('Imported {when}', { when: today() });
  const today = () => new Date().toLocaleDateString(window.HUB.loc, { day: 'numeric', month: 'short', year: 'numeric' });

  let /** @type {any} */ dlg = null, /** @type {any} */ parts = null;
  /* (1.69.0) Import is a flow of four steps in the Stepper (shell.js): File -> Preview -> Where -> Import. Export stays below it. */
  function build() {
    dlg = el('dialog', { id: 'impDlg', 'aria-labelledby': 'impH' });
    const form = el('form', { method: 'dialog' });
    parts = {
      // (1.61.6) one short line and a button; the file input itself stays (hidden) so the browser's own picker is used
      file: el('div', { class: 'ix-srow ix-swrap', 'data-rt': 'Bookmarks File' }, el('span', {}, tr('Bookmarks File'), el('small', { id: 'impFileName', text: tr('Export bookmarks from your browser (.html), then pick the file.') })),
        el('button', { class: 'btn', type: 'button', id: 'impPick', text: tr('Choose File') }), el('input', { id: 'impFile', type: 'file', accept: '.html,.htm,text/html', hidden: true })),
      prev: el('div', { id: 'impPrev', class: 'imp-prev', role: 'status', 'aria-live': 'polite' }),
      where: el('fieldset', { id: 'impWhere', class: 'imp-where' },
        el('legend', { text: 'Where They Go' }),
        el('label', { class: 'check' }, el('input', { type: 'radio', name: 'impTo', value: 'new', id: 'impToNew', checked: true }), el('span', { text: 'A New Tab' })),
        el('div', { class: 'field imp-sub' }, el('label', { for: 'impName', text: 'Tab Name' }), el('input', { id: 'impName', maxlength: '40' })),
        el('label', { class: 'check imp-sub' }, el('input', { type: 'checkbox', id: 'impPrivate' }), el('span', { text: 'Make the New Tab Private' })),
        el('label', { class: 'check' }, el('input', { type: 'radio', name: 'impTo', value: 'tab', id: 'impToTab' }), el('span', { text: 'An Existing Tab' })),
        el('div', { class: 'field imp-sub' }, el('label', { for: 'impTab', text: 'Tab' }), el('select', { id: 'impTab' })),
        el('p', { id: 'impTabNote', class: 'hint', style: 'font-size:12.5px;color:var(--muted);margin:4px 0 0' })),
      sum: el('p', { id: 'impSum', class: 'imp-sum', role: 'status' }),
      done: el('div', { id: 'impDone', class: 'imp-done', role: 'status', 'aria-live': 'polite', hidden: true })
    };
    form.append(
      el('h3', { id: 'impH', text: 'Import and Export Bookmarks' }),
      el('h4', { text: 'Import' }),
      el('div', { id: 'impSt' }),
      el('p', { class: 'err', id: 'impErr', role: 'alert' }),
      el('h4', { text: 'Export' }),
      el('div', { class: 'ix-srow' }, el('span', {}, 'Export Bookmarks', el('small', { text: 'A file any browser can import.' })), el('button', { class: 'btn', type: 'button', id: 'impExport', text: 'Export' })),
      el('div', { class: 'ix-srow' }, el('label', { for: 'impExPriv' }, 'Include Private Tabs', el('small', { text: 'Keep that file safe.' })), el('input', { type: 'checkbox', class: 'ix-sw', id: 'impExPriv' })),
      el('p', { class: 'hint', id: 'impExNote', role: 'status', 'aria-live': 'polite' }),
      el('div', { class: 'actions' },
        el('button', { class: 'btn', value: 'cancel', formnovalidate: true, id: 'impClose', text: tr('Cancel') })));
    dlg.append(form);
    document.body.append(dlg); window.HUB.trDom(dlg);
    if (window.HUB && HUB.settingsWindow) HUB.settingsWindow(dlg);   // the Settings window look: title and X, cards, Cancel at the bottom
    parts.file.querySelector('#impPick').onclick = () => parts.file.querySelector('#impFile').click();
  }

  function open(BM) {
    if (!dlg) build();
    const $ = s => dlg.querySelector(s) || Object.values(parts).map(p => p.matches(s) ? p : p.querySelector(s)).find(Boolean);
    let /** @type {any} */ plan = null;
    const plain = () => BM.tabs().filter(t => !t.encrypted && !t.enc);
    const where = () => $('#impToNew').checked ? 'new' : 'tab';
    // the four steps; the nodes above are moved into them (so their handlers and ids stay)
    const st = window.HUB.stepper($('#impSt'), { kind: 'numbers', linear: true, lastId: 'impGo', complete: 'Import',
      steps: [
        { title: 'File' },
        { title: 'Preview' },
        { title: 'Where', next: () => { if (where() === 'tab' && !$('#impTab').value) { $('#impErr').textContent = tr('Pick a tab.'); return false; } } },
        { title: 'Import', enter: () => summary(), next: () => doImport() }],
      onDone: c => { c.fin.textContent = ''; c.fin.append(parts.done); } });
    st.pane(1).prepend(parts.file); st.pane(2).prepend(parts.prev); st.pane(3).prepend(parts.where); st.pane(4).prepend(parts.sum);
    st.block(1, true); st.block(2, true);
    $('#impExport').onclick = () => {   // Export Bookmarks: the standard bookmark file, made here from what the page holds
      const withPriv = $('#impExPriv').checked, tabs = BM.tabs(), locked = tabs.filter(t => t.encrypted && (t.locked || t.bad)).length;
      const pick = tabs.filter(t => !(t.encrypted && (t.locked || t.bad)) && (withPriv || !t.private));
      const n = pick.reduce((a, t) => a + (t.categories || []).reduce((c, g) => c + (g.links || []).filter(l => !l.divider).length, 0), 0);
      const note = $('#impExNote');
      if (!n) { note.textContent = tr(locked ? 'Nothing to export yet (locked tabs are left out).' : 'Nothing to export yet.'); return; }
      const blob = new Blob([window.HUB.bookmarksHtml(pick, BM.title())], { type: 'text/html' });
      const a = el('a', { href: URL.createObjectURL(blob), download: 'bookmarks-' + new Date().toISOString().slice(0, 10) + '.html' });
      document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      note.textContent = tr('Exported {n} bookmark.|Exported {n} bookmarks.', { n }) + (locked ? ' ' + tr('Locked tabs left out: {n}.', { n: locked }) : '');
    };
    $('#impFile').value = ''; $('#impFileName').textContent = tr('Export bookmarks from your browser (.html), then pick the file.'); $('#impPrev').textContent = ''; $('#impErr').textContent = '';
    $('#impDone').hidden = true; $('#impDone').textContent = ''; $('#impClose').textContent = tr('Cancel');
    $('#impName').value = imported(); $('#impPrivate').checked = false;
    const sel = $('#impTab'); sel.textContent = '';
    for (const t of plain()) sel.append(el('option', { value: t.id, text: t.title || 'Untitled' }));
    const full = BM.tabs().length >= BM.maxTabs, none = !plain().length;
    $('#impToNew').disabled = full; $('#impToTab').disabled = none;
    $('#impToNew').checked = !full; $('#impToTab').checked = full && !none;
    $('#impTabNote').textContent = full ? tr('Links already has {n} tabs, the most it holds, so the links go into an existing tab.', { n: BM.maxTabs }) : (BM.tabs().length > plain().length ? tr('Encrypted tabs are not listed: an import never writes into them.') : '');
    const sync = () => { const n = where() === 'new'; $('#impName').disabled = !n; $('#impPrivate').disabled = !n; sel.disabled = n; preview(); };
    $('#impToNew').onchange = $('#impToTab').onchange = sel.onchange = sync;

    function existingKeys(tab) {
      const s = new Set();
      for (const c of (tab ? tab.categories : [])) for (const l of c.links || []) if (l && l.url) s.add(urlKey(l.url));
      return s;
    }
    function allKeys() { const s = new Set(); for (const t of plain()) for (const k of existingKeys(t)) s.add(k); return s; }

    function preview() {
      const box = $('#impPrev'); box.textContent = '';
      if (!plan) return;
      const p = plan.parsed, inLinks = allKeys();
      const already = [...p.cats.values()].flat().filter(l => inLinks.has(l.key)).length;
      box.append(el('p', { style: 'margin:0', text: tr('Found: {links}, {cats}, {folders}.', { links: linksN(p.links), cats: cats(p.cats.size), folders: tr('{n} folder|{n} folders', { n: p.folders }) }) + ' ' + (already ? tr('Already in Links: {n}.', { n: already }) : tr('None of them are in Links yet.')) }));
      const skip = [];
      if (p.skipped.scheme) skip.push(tr('{n} address that is not a web link (javascript:, file:, browser pages and the like)|{n} addresses that are not web links (javascript:, file:, browser pages and the like)', { n: p.skipped.scheme }));
      if (p.skipped.dupFile) skip.push(tr('{n} link listed twice in the file|{n} links listed twice in the file', { n: p.skipped.dupFile }));
      if (skip.length) box.append(el('p', { style: 'margin:6px 0 0', text: tr('Skipped: {list}.', { list: skip.join('; ') }) }));
      const ul = el('ul', { 'aria-label': tr('Folders and the categories they become') });
      for (const [from, to] of p.mapping) ul.append(el('li', { text: from === to ? to : from + ' → ' + to }));
      box.append(ul);
      st.block(2, !p.links);
    }
    // Step 4: what will happen, in one line
    function summary() {
      if (!plan) return;
      const toNew = where() === 'new', tab = toNew ? null : plain().find(t => t.id === sel.value), have = existingKeys(tab);
      const links = [...plan.parsed.cats.values()].flat(), fresh = links.filter(l => !have.has(l.key)).length;
      $('#impSum').textContent = tr(!toNew ? '{links} in {cats} will go into "{tab}".' : $('#impPrivate').checked ? '{links} in {cats} will go into a new private tab, "{tab}".' : '{links} in {cats} will go into a new tab, "{tab}".',
        { links: linksN(fresh), cats: cats(plan.parsed.cats.size), tab: toNew ? clean($('#impName').value, 40) || imported() : (tab && tab.title) || '' }) +
        (links.length - fresh ? ' ' + tr('Already there, left as they are: {n}.', { n: links.length - fresh }) : '');
    }

    $('#impFile').onchange = async () => {
      plan = null; $('#impErr').textContent = ''; $('#impPrev').textContent = ''; $('#impDone').hidden = true; st.block(1, true);
      const f = $('#impFile').files[0]; if (!f) return;
      $('#impFileName').textContent = f.name;
      if (f.size > MAX_BYTES) { $('#impErr').textContent = tr('That file is larger than 5 MB. Export one folder at a time from your browser.'); return; }
      try {
        const text = await f.text();
        plan = { parsed: parse(text, clean(imported(), MAX_CAT)) };
        preview(); st.block(1, false);
        if (st.step() === 1) st.go(2);   // a good file: straight on to its preview
      } catch (/** @type {any} */ e) { $('#impErr').textContent = trm(e && e.message ? e.message : 'That file could not be read.'); }
    };

    async function doImport() {
      if (!plan) return false;
      $('#impErr').textContent = '';
      const toNew = where() === 'new';
      const name = clean($('#impName').value, 40) || imported();
      let tab = toNew ? null : plain().find(t => t.id === sel.value);
      if (!toNew && !tab) { $('#impErr').textContent = tr('Pick a tab.'); return false; }
      if (toNew && BM.tabs().length >= BM.maxTabs) { $('#impErr').textContent = tr('Links already has {n} tabs. Pick an existing tab.', { n: BM.maxTabs }); return false; }
      const have = existingKeys(tab);
      let added = 0, there = 0, cut = 0;
      const newCats = [], into = new Map();   // existing categories of the target tab, by name, get the links of the same name
      for (const c of (tab ? tab.categories : [])) into.set((c.title || '').toLowerCase(), c);
      const newTab = toNew ? { id: BM.uid(), title: name, categories: [] } : null;
      if (newTab && $('#impPrivate').checked) newTab.private = true;
      const target = newTab || tab;
      // the save must stay under the server's limit: links are added in order until it would not
      let budget = MAX_SAVE - await BM.size();
      const extra = [];   // [category, link] pairs, so a failed save can take them out again
      for (const [cname, links] of plan.parsed.cats) {
        let c = into.get(cname.toLowerCase());
        for (const l of links) {
          if (have.has(l.key)) { there++; continue; }
          const link = { title: l.title, url: l.url };
          const cost = JSON.stringify(link).length + 4 + (c ? 0 : cname.length + 60);
          if (cost > budget) { cut++; continue; }
          budget -= cost; have.add(l.key);
          if (!c) { c = { id: BM.uid(), title: cname, links: [], col: 0 }; newCats.push(c); into.set(cname.toLowerCase(), c); }
          extra.push([c, link]); added++;
        }
      }
      if (!added) {
        $('#impErr').textContent = there ? tr('Every link in the file is already in {tab}. Nothing was changed.', { tab: target.title }) : tr('There is no room left in Links for these links. Nothing was changed.');
        return false;
      }
      $('#impSum').textContent = tr('Saving…');
      const apply = () => {
        if (newTab) BM.tabs().push(newTab);
        for (const c of newCats) { c.col = BM.shortestCol(target); target.categories.push(c); }
        for (const [c, link] of extra) c.links.push(link);
      };
      const undo = () => {
        for (const [c, link] of extra) { const i = c.links.indexOf(link); if (i >= 0) c.links.splice(i, 1); }
        for (const c of newCats) { const i = target.categories.indexOf(c); if (i >= 0) target.categories.splice(i, 1); }
        if (newTab) { const i = BM.tabs().indexOf(newTab); if (i >= 0) BM.tabs().splice(i, 1); }
      };
      try { await BM.save(apply, undo); }
      catch (/** @type {any} */ err) {
        summary();
        $('#impErr').textContent = tr('Nothing was imported.') + ' ' + trm(err && err.message ? err.message : 'That did not work.');
        return false;
      }
      BM.showTab(target.id);
      const skipped = plan.parsed.skipped.scheme + plan.parsed.skipped.dupFile + cut;
      const done = $('#impDone'); done.textContent = ''; done.hidden = false;
      done.append(el('p', { text: tr('Added to {tab}: {n}. Already there: {there}. Skipped: {skipped}.', { tab: target.title, n: added, there, skipped }) }));
      if (cut) done.append(el('p', { text: tr('Skipped links that did not fit: {n}. Links saves at most 3 MB. Import the rest into another tab, or remove links you no longer need.', { n: cut }) }));
      done.append(el('p', { text: tr('Their icons: choose Fetch Icons in the same menu. To undo the import: Settings › Backup & Restore › Go Back in Time (a copy of Links was kept just before).') }));
      $('#impClose').textContent = tr('Close');
      BM.toast(tr('{n} link imported|{n} links imported', { n: added }));
      return true;
    }
    sync();
    dlg.showModal();
    $('#impPick').focus();
  }

  window.LinksImport = { open, parse, urlKey };
})();
