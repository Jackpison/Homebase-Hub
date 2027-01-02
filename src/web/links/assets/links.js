/*! Homebase Hub - https://github.com/Jackpison/Homebase-Hub
 * Copyright (C) 2026 Jackpison
 * SPDX-License-Identifier: GPL-3.0-only
 * This program is free software: you can redistribute it and/or modify it under the terms of the GNU General Public License
 * as published by the Free Software Foundation, version 3 of the License. It is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.
 * See the GNU General Public License (the LICENSE file) for more details.
 */
// @ts-check
(() => {
const tr = HUB.tr, trm = HUB.trm;   // (1.90.0) the site's language: only for texts of the page, never for what somebody typed
HUB.trDom(document);   // the page's own HTML, before anything of yours is on it
const API = 'api.php';
const MAX_TABS = 20, COLS = 4;
const DEFAULT_COLORS = { dark: { bg: '#1a1a1a', accent: '#d9a85b' }, light: { bg: '#f4f4f5', accent: '#a5701c' } };
// the ribbon follows the accent, and each category has its own color, until the owner sets one (Colors: one for a whole column)
// [key, label, min, max, default] in px
/** @type {[string, string, number, number, number][]} */
const SIZE_KEYS = [['tab', 'Tabs', 14, 32, 16], ['cat', 'Categories', 11, 22, 15], ['link', 'Links', 12, 22, 15]];
function sizesFor(s) {
  const out = {}, old = parseInt(s && s.fontSize, 10); // "fontSize" came from version 5/6
  const legacy = old >= 12 && old <= 20 ? { tab: Math.round(old * 1.35), cat: Math.round(old * .93), link: old } : null;
  for (const [k, , min, max, def] of SIZE_KEYS) {
    const v = parseInt(s && s.sizes && s.sizes[k], 10), lg = /** @type {any} */ (legacy);
    out[k] = v >= min && v <= max ? v : legacy ? Math.min(max, Math.max(min, lg[k])) : def;
  }
  return out;
}
const COLOR_KEYS = [['bg', 'Background'], ['accent', 'Accent (Buttons)'], ['ribbon', 'Tab Ribbon'],
  ['c0', 'Column 1'], ['c1', 'Column 2'], ['c2', 'Column 3'], ['c3', 'Column 4']];
const S = { data: { tabs: [], settings: {} }, auth: false, setup: false, locked: false, rev: '', editing: false, q: '', tab: null };
/** @type {(s: string) => any} */   // (any: the page knows which element each id is)
const $ = s => document.querySelector(s);
const root = document.documentElement;

/* ---------- helpers ---------- */
const hostOf = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };   // (1.81.0) shown beside a link on hover
// (1.67.1) The icons (ICONS) are parsed once and copied after that: in edit mode every row has several, and parsing each one
// again made turning edit mode on take about a quarter of a second with 600 links.
let ICON_SET = null;
const iconSet = () => ICON_SET || (ICON_SET = new Set(Object.values(ICONS)));
const ICON_TPL = new Map();
function iconNodes(s) {
  let tp = ICON_TPL.get(s);
  if (!tp) { tp = document.createElement('template'); tp.innerHTML = s; ICON_TPL.set(s, tp); }
  return tp.content.cloneNode(true);
}
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'html') { if (iconSet().has(v)) el.append(iconNodes(v)); else el.innerHTML = v; }
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) el.append(c.nodeType ? c : document.createTextNode(c));
  return el;
}
function safeUrl(u) {
  u = String(u || '').trim();
  if (!u) return '#';
  if (/^(https?:|mailto:|\/|\.\/|#|icons\/)/i.test(u)) return u;
  if (/^[a-z][a-z0-9+.-]*:/i.test(u)) return '#';
  return 'https://' + u;
}
// Saved icons are stored as "icons/…" and live in web/hub/media/links (before 1.29.3: next to this page). Only the address shown changes.
const mediaUrl = u => /^icons\//i.test(u) ? '../hub/media/links/' + u : u;
function host(u) { try { return new URL(safeUrl(u), location.href).hostname; } catch { return ''; } }
const uid = () => Math.random().toString(36).slice(2, 9);
const isWeb = u => /^https?:/i.test(u || '');
const isHex = HUB.isHex;
// Full name on hover, only for names cut off with "..."
const tip = document.body.appendChild(document.createElement('div'));
tip.className = 'tip'; tip.setAttribute('aria-hidden', 'true');   // repeats the link's own name, which screen readers already read
let tipFor = null, tipTimer = 0;
function hideTip() {
  clearTimeout(tipTimer); tip.classList.remove('show');
  if (tipFor && tipFor.dataset.tt != null) { tipFor.title = tipFor.dataset.tt; delete tipFor.dataset.tt; }
  tipFor = null;
}
document.addEventListener('mouseover', e => {
  const tg = /** @type {Element} */ (e.target), el = /** @type {HTMLAnchorElement | null} */ (tg.closest && tg.closest('#grid a.main, #grid .cat-head .ct, #tabs a.tab'));
  if (el === tipFor) return;
  hideTip();
  if (!el || document.body.classList.contains('dragging')) return;
  const txt = el.matches('a.main') ? el.querySelector('.t') : el.matches('a.tab') ? el.querySelector('span') : el;
  if (!txt || txt.scrollWidth <= txt.clientWidth + 1) return; // fits: nothing to show
  tipFor = el;
  if (el.title) { el.dataset.tt = el.title; el.removeAttribute('title'); } // no second, native tooltip
  tipTimer = setTimeout(() => {
    tip.textContent = txt.textContent;
    if (el.matches('a.main')) tip.append(h('small', {}, host(el.href).replace(/^www\./, '')));
    const r = txt.getBoundingClientRect();
    tip.style.left = '0px'; tip.style.top = '0px'; tip.classList.add('show');
    const w = tip.offsetWidth, ht = tip.offsetHeight;
    const left = Math.max(12, Math.min(r.left - 10, innerWidth - w - 12));
    const top = r.bottom + 6 + ht > innerHeight - 8 ? r.top - ht - 6 : r.bottom + 6;
    tip.style.left = left + 'px'; tip.style.top = top + 'px';
  }, 220);
});
document.addEventListener('mouseout', e => { if (tipFor && !tipFor.contains(e.relatedTarget)) hideTip(); });
addEventListener('scroll', hideTip, { passive: true });
document.addEventListener('pointerdown', hideTip);

const toast = (msg, bad, sticky) => { if (window.HUB) HUB.toast(msg, bad, sticky); };   // the site's one message box (shell.js)
// (1.61.9) after a delete: the message offers Undo for 7 seconds, which puts it back where it was and saves again
/* (1.89.19) What a message says about something in a tab. Messages are kept in Settings > Logs on the server, so nothing in an encrypted tab is ever named. */
const said = (t, what, name) => what + (name && t && !t.encrypted ? ': ' + name : '');
const nameOf = l => (l.divider ? '' : l.title || l.url);
const undoable = (msg, undo) => { if (window.HUB) HUB.undo(msg, undo); };
const RIBBON = '<path d="M3 0h14a2 2 0 0 1 2 2v19.2a.6.6 0 0 1-.95.49L10 16.5l-8.05 5.19A.6.6 0 0 1 1 21.2V2a2 2 0 0 1 2-2z"/>';
const ribbon = outline => h('span', { 'aria-hidden': 'true', html:
  `<svg viewBox="0 0 20 22" ${outline ? 'fill="none" stroke="currentColor" stroke-width="2"' : 'fill="currentColor"'}>${RIBBON}</svg>` }).firstChild;
const ICONS = {
  edit: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M13 21h8M15 5l4 4M16.376 3.622a1 1 0 0 1 3.002 3.002L7.368 18.635a2 2 0 0 1-.855.506l-2.872.838a.5.5 0 0 1-.62-.62l.838-2.872a2 2 0 0 1 .506-.854z"/></svg>',
  del: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  more: '<svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.9"/><circle cx="12" cy="12" r="1.9"/><circle cx="19" cy="12" r="1.9"/></svg>',
  lock: '<svg class="lock" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false"><path d="M12 2.4c2.3 2 5 3 8.1 3v6.2c0 4.8-3.2 8.5-8.1 10.4-4.9-1.9-8.1-5.6-8.1-10.4V5.4c3.1 0 5.8-1 8.1-3z" fill="#4a9bff"/><path d="M12 2.4c2.3 2 5 3 8.1 3v6.2c0 4.8-3.2 8.5-8.1 10.4z" fill="#1c6fe8" opacity=".35"/><path d="M8.3 12.2l2.6 2.7 4.9-5.4" fill="none" stroke="#fff" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/></svg>',   // a private tab: a blue shield with a check (1.79.3)
  safe: '<svg class="lock" viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" focusable="false"><path d="M12 2.4c2.3 2 5 3 8.1 3v6.2c0 4.8-3.2 8.5-8.1 10.4-4.9-1.9-8.1-5.6-8.1-10.4V5.4c3.1 0 5.8-1 8.1-3z" fill="#2fc983"/><path d="M12 2.4c2.3 2 5 3 8.1 3v6.2c0 4.8-3.2 8.5-8.1 10.4z" fill="#13935a" opacity=".35"/><path d="M8.3 12.2l2.6 2.7 4.9-5.4" fill="none" stroke="#fff" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/></svg>',   // an encrypted tab: the same shield, green (1.79.3)
  chev: '<svg class="chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>',
  lgrip: '<svg viewBox="0 0 9 14" fill="currentColor"><circle cx="2" cy="2" r="1.3"/><circle cx="7" cy="2" r="1.3"/><circle cx="2" cy="7" r="1.3"/><circle cx="7" cy="7" r="1.3"/><circle cx="2" cy="12" r="1.3"/><circle cx="7" cy="12" r="1.3"/></svg>',
  grip: '<svg viewBox="0 0 12 16" fill="currentColor"><circle cx="3.5" cy="3" r="1.4"/><circle cx="8.5" cy="3" r="1.4"/><circle cx="3.5" cy="8" r="1.4"/><circle cx="8.5" cy="8" r="1.4"/><circle cx="3.5" cy="13" r="1.4"/><circle cx="8.5" cy="13" r="1.4"/></svg>',
  sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6"/></svg>',
  moon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z"/></svg>',
};
const ib = (icon, label, fn, cls = '') => h('button', { class: 'ib ' + cls, type: 'button', title: label, 'aria-label': label, html: ICONS[icon], onclick: fn });
/* (1.89.3) the … button of a category, a link and a divider: one menu instead of a row of small buttons. items() is asked when it opens. */
const MENU_ICON = {
  dot: 'M12 5a7 7 0 1 0 0 14 7 7 0 0 0 0-14zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  move: 'M12 4v16M8 8l4-4 4 4M8 16l4 4 4-4', left: 'M19 12H5M11 6l-6 6 6 6', right: 'M5 12h14M13 6l6 6-6 6', line: 'M4 12h16',
  bin: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13', mup: 'M12 19V5M6 11l6-6 6 6', mdown: 'M12 5v14M6 13l6 6 6-6',
};
const openMenu = (at, items) => { if (window.HUB && HUB.menu) HUB.menu(at, items.filter(Boolean).map(it => ({ ...it, label: tr(it.label), icon: MENU_ICON[it.icon] || it.icon }))); };
const moreBtn = (label, items, cls = '') => { const b = h('button', { class: 'ib more ' + cls, type: 'button', title: label, 'aria-label': label, 'aria-haspopup': 'menu', 'aria-expanded': 'false', html: ICONS.more, onclick: () => openMenu(b, items(b)) }); return b; };
const move = (arr, i, d) => { const j = i + d; if (j < 0 || j >= arr.length) return false; [arr[i], arr[j]] = [arr[j], arr[i]]; return true; };
const curTab = () => S.data.tabs.find(t => t.id === S.tab) || S.data.tabs[0] || { id: '', title: '', categories: [] };
const allCats = () => S.data.tabs.flatMap(t => t.categories);
const allLinks = () => allCats().flatMap(c => c.links).filter(l => !l.divider);
const linkCount = c => c.links.filter(l => !l.divider).length;

/* (1.89.19) Each category has its own color. It comes from its id, so moving or renaming it never changes it, and two categories of a tab share one only
   when the ten are used up. A color chosen for the category (its … menu) wins, then the one chosen for its column (Colors). */
const CAT_COLORS = [['Blue', '#3b82f6'], ['Red', '#ef4444'], ['Amber', '#f59e0b'], ['Teal', '#14b8a6'], ['Violet', '#8b5cf6'], ['Pink', '#ec4899'], ['Green', '#22c55e'], ['Orange', '#f97316'], ['Cyan', '#06b6d4'], ['Indigo', '#6366f1']];
const pick = s => { let n = 0; for (const ch of String(s)) n = (n * 31 + ch.charCodeAt(0)) >>> 0; return n % CAT_COLORS.length; };
const autoKept = new WeakMap();
function autoColors(t) {
  const ids = t.categories.map(c => c.id).sort(), key = ids.join(), hit = autoKept.get(t); if (hit && hit.key === key) return hit.map;
  const map = new Map(); let used = new Set();
  for (const id of ids) { if (used.size === CAT_COLORS.length) used = new Set(); let k = pick(id); while (used.has(k)) k = (k + 1) % CAT_COLORS.length; used.add(k); map.set(id, CAT_COLORS[k][1]); }
  autoKept.set(t, { key, map }); return map;
}
const catColor = (t, cat) => isHex(cat.color) ? cat.color : `var(--c${cat.col},${autoColors(t).get(cat.id)})`;
/* Folded categories are remembered in this browser only (their ids, never a name) */
const shut = new Set(); try { for (const id of JSON.parse(localStorage.getItem('lk-shut') || '[]')) shut.add(String(id)); } catch { /* storage blocked: everything is open */ }
function setShut(id, on) { if (on) shut.add(id); else shut.delete(id); try { localStorage.setItem('lk-shut', JSON.stringify([...shut].slice(-300))); } catch { /* kept until the page closes */ } }

// Column helpers: each category stores col (0..3); order inside a column = order in the array
function colHeights(t) {
  const hgt = Array(COLS).fill(0);
  t.categories.forEach(c => { if (c.col != null) hgt[c.col] += c.links.length + 3; });
  return hgt;
}
const shortestCol = t => { const hg = colHeights(t); return hg.indexOf(Math.min(...hg)); };
function placeInCol(t, cat, col, beforeId) {
  const cats = t.categories;
  const from = cats.indexOf(cat); if (from >= 0) cats.splice(from, 1);
  cat.col = col;
  let at = beforeId ? cats.findIndex(c => c.id === beforeId) : -1;
  if (at < 0) { at = cats.length; for (let i = cats.length - 1; i >= 0; i--) if (cats[i].col === col) { at = i + 1; break; } }
  cats.splice(at, 0, cat);
}
function moveWithinCol(t, cat, d) {
  const same = t.categories.filter(c => c.col === cat.col);
  const i = same.indexOf(cat), j = i + d;
  if (j < 0 || j >= same.length) return false;
  const cats = t.categories, a = cats.indexOf(cat), b = cats.indexOf(same[j]);
  [cats[a], cats[b]] = [cats[b], cats[a]];
  return true;
}

function normalize(d, allowEmpty) {
  d = d && typeof d === 'object' ? d : {};
  // settings must be a plain object (older saves could store an empty list, which silently drops anything set on it)
  const isObj = v => v && typeof v === 'object' && !Array.isArray(v);
  const settings = isObj(d.settings) ? d.settings : {};
  for (const k of ['dark', 'light', 'sizes']) if (k in settings && !isObj(settings[k])) delete settings[k];
  if (!Array.isArray(d.tabs)) d = { tabs: [{ id: 'main', title: 'Bookmarks', categories: Array.isArray(d.categories) ? d.categories : [] }] };
  d = { settings, tabs: d.tabs };
  // links brought in without ids get the same ones on every load: a category's color and whether it is folded go by its id
  d.tabs.forEach((t, ti) => {
    t.id ||= 't' + ti; t.title ||= 'Untitled';
    t.categories = Array.isArray(t.categories) ? t.categories : [];
    t.categories.forEach((c, ci) => {
      c.id ||= t.id + '-' + ci; c.links = Array.isArray(c.links) ? c.links : [];
      if (c.col != null) c.col = Math.min(COLS - 1, Math.max(0, parseInt(c.col, 10) || 0));
    });
    // give old categories a column, balancing column heights
    t.categories.forEach(c => { if (c.col == null) c.col = shortestCol(t); });
  });
  if (!d.tabs.length && !allowEmpty) d.tabs.push({ id: uid(), title: 'Bookmarks', categories: [] });
  return d;
}

/* ---------- theme & look ---------- */
const mode = () => root.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
function lum(hex) {
  const n = parseInt(hex.slice(1), 16), ch = [n >> 16 & 255, n >> 8 & 255, n & 255].map(v => { v /= 255; return v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; });
  return .2126 * ch[0] + .7152 * ch[1] + .0722 * ch[2];
}
// The accent a page really shows: with the shared look on, it is the site accent from Settings.
function siteAccent(m) {
  if (!root.hasAttribute('data-ix-look')) return DEFAULT_COLORS[m].accent;
  if (m === 'light') return '#a5701c';
  const v = getComputedStyle(root).getPropertyValue('--ix-accent').trim();
  return isHex(v) ? v : DEFAULT_COLORS[m].accent;
}
const COL_KEYS = ['ribbon', 'c0', 'c1', 'c2', 'c3'];
function colorsFor(m, s = S.data.settings) {
  const c = { ...DEFAULT_COLORS[m] }, o = (s && s[m]) || {};
  if (isHex(o.bg)) c.bg = o.bg;
  c.accent = isHex(o.accent) ? o.accent : siteAccent(m);
  for (const k of COL_KEYS) c[k] = isHex(o[k]) ? o[k] : k === 'ribbon' && m === 'light' && root.hasAttribute('data-ix-look') ? '#c99400' : c.accent;
  return c;
}
// Only what the owner set (plus background and accent) is written as a variable; the rest follows the accent through the style sheet.
function lookVars(m, s) {
  const c = colorsFor(m, s), o = (s && s[m]) || {}, v = { bg: c.bg, accent: c.accent };
  for (const k of COL_KEYS) if (isHex(o[k])) v[k] = o[k];
  return v;
}
function setThemeBtn() {
  const tb = $('#themeBtn'), m = mode();
  tb.innerHTML = m === 'dark' ? ICONS.sun : ICONS.moon;
  tb.title = m === 'dark' ? tr('Switch to Light Mode') : tr('Switch to Dark Mode');
  tb.setAttribute('aria-label', tb.title);
}
// (1.81.0) the page style and its two switches are classes on the page: lk-classic, lk-panels, lk-nohost (set again by links-boot.js before anything paints)
const LOOK_CLASSES = ['lk-classic', 'lk-panels', 'lk-nohost'];
const lookClasses = s => { s = s || {}; const o = []; if (s.style === 'classic') o.push('lk-classic'); if (s.style === 'panels') o.push('lk-panels'); if (s.showHost === false) o.push('lk-nohost'); return o; };
function applyLook(s = S.data.settings) {
  const m = mode(), c = colorsFor(m, s);
  const lv = lookVars(m, s);
  for (const [k] of COLOR_KEYS) { if (k in lv) root.style.setProperty('--' + k, lv[k]); else root.style.removeProperty('--' + k); }
  const z = sizesFor(s); for (const k in z) root.style.setProperty('--fs-' + k, z[k] + 'px');
  root.style.setProperty('--on-accent', lum(c.accent) > .4 ? '#1a1a1a' : '#ffffff');
  const cls = lookClasses(s); for (const k of LOOK_CLASSES) root.classList.toggle(k, cls.includes(k));
  document.title = (s && s.title) || 'Bookmarks';
  // the tab icon is the site logo (set by the bar); Links does not change it
  setThemeBtn();
  try {
    localStorage.setItem('bm-look', JSON.stringify({ dark: lookVars('dark', s), light: lookVars('light', s),
      title: (s && s.title) || '', sizes: sizesFor(s), cls }));
  } catch {}
}
$('#themeBtn').onclick = () => {
  const next = mode() === 'dark' ? 'light' : 'dark';
  root.setAttribute('data-theme', next);
  try { localStorage.setItem('bm-theme', next); } catch {}
  applyLook();
};

/* ---------- API ---------- */
const HF = HUB.fetch;   // the site's fetch: longer timeout and a quiet retry on slow hosts
/* ---------- encrypted tabs ----------
   An encrypted tab is stored as "enc1:" + base64(iv + AES-256-GCM ciphertext) of its categories (links, notes, icons), made here in the
   browser. The key is random; the server only keeps it wrapped with a key made from your encryption passphrase (PBKDF2-SHA256, 600,000 rounds),
   so the server, its earlier versions and backup files cannot read the tab. The open key lives in this page's memory, and (so a reload
   doesn't ask again) in this browser's IndexedDB under a device key that can't be read out; logging out or Lock deletes it. */
const V = window.HubVault, CAN_ENC = V.ok();   // the shared encryption (shell.js, section 14)
const keeper = V.keeper('links', 'links-keep', false);   // "keep unlocked on this device": on unless turned off in the unlock box
const keepOn = keeper.on, setKeep = keeper.set;
let KEY = null;
const b64 = V.b64;
const vault = () => (S.data.settings && S.data.settings.vault && S.data.settings.vault.wrap) ? S.data.settings.vault : null;
const wrapKey = (raw, pass) => V.wrap(raw, pass, true);
const unwrapKey = V.unwrap;   // the raw key, or null when the password (or the recovery key) doesn't fit
const useKey = raw => V.useKey(raw);
const seal = text => V.seal(KEY, text);
const unseal = s => V.unseal(KEY, s);
// "Keep unlocked on this device": the same IndexedDB Info uses (its own record), deleted when you log out or press Lock.
const devSave = keeper.save, devLoad = keeper.load, devClear = keeper.clear;
// What the server sent: tabs with "enc" become locked tabs (marked at once, so the page can draw; their text is opened afterwards).
function markEnc() {
  for (const t of S.data.tabs) {
    if (typeof t.enc !== 'string') continue;
    t.encrypted = true; t._blob = t.enc; delete t.enc; t.private = true; t.categories = []; t.locked = true; t.bad = false;
  }
  return !!(S.auth && S.data.tabs.some(t => t.encrypted));
}
// The key this browser kept (IndexedDB can be slow on its first open), then the text of every encrypted tab.
async function openKept() {
  if (!KEY && CAN_ENC && vault()) { const raw = await devLoad(); if (raw) { try { KEY = await useKey(raw); } catch {} raw.fill(0); } }
  if (KEY) await decryptAll();
}
// Identical icons (many links from one site) are stored once inside the encrypted text; each link points at its copy as "#i:N".
// Tabs saved before 1.29 (version 1, icons written out in full) still open, and are rewritten the next time they change.
function packPlain(categories) {
  const table = [], seen = new Map(), cats = JSON.parse(JSON.stringify(categories));
  for (const c of cats) for (const l of c.links || []) {
    if (l && typeof l.icon === 'string' && l.icon.startsWith('data:') && l.icon.length > 120) {
      let n = seen.get(l.icon); if (n === undefined) { n = table.length; table.push(l.icon); seen.set(l.icon, n); }
      l.icon = '#i:' + n;
    }
  }
  return JSON.stringify(table.length ? { v: 2, categories: cats, icons: table } : { v: 1, categories: cats });
}
function unpackPlain(j) {
  if (Array.isArray(j.icons)) for (const c of j.categories) for (const l of c.links || []) {
    const m = l && typeof l.icon === 'string' && /^#i:(\d+)$/.exec(l.icon);
    if (m) l.icon = typeof j.icons[+m[1]] === 'string' ? j.icons[+m[1]] : '';
  }
  return j.categories;
}
async function decryptAll() {
  let bad = 0;
  for (const t of S.data.tabs) {
    if (!t.encrypted || !(t.locked || t.bad)) continue;
    try {
      const j = JSON.parse(await unseal(t._blob));
      if (!j || !Array.isArray(j.categories)) throw new Error('shape');
      t.categories = unpackPlain(j); normalize({ tabs: [t] }, true);
      t._plain = packPlain(t.categories);
      t.locked = false; t.bad = false;
    } catch { t.categories = []; t.locked = true; t.bad = true; bad++; }
  }
  if (bad) { KEY = null; devClear(); }   // a kept key that no longer fits is dropped
}
async function lockNow() {
  await saving;   // anything still being saved goes out first
  KEY = null; devClear();
  for (const t of S.data.tabs) if (t.encrypted && !t.locked) { t.categories = []; t.locked = true; t._plain = ''; }
  render(); toast('Encrypted tabs are locked');
}
// Just logged in: the password was typed, so the key is opened right away and kept for this browser (the page reloads next).
const unlockAfterLogin = pw => keeper.afterLogin(pw, async () => { const j = await api('get'); return j.data && j.data.settings && j.data.settings.vault; });
// Icons of an encrypted tab travel inside its encrypted text (a file in icons/ is named after the site and readable by the server).
let embeddedAny = false;   // icons were swapped for embedded copies: the page must redraw (the old files are deleted by the server)
async function embedIcons(t) {
  const MIME = { png: 'image/png', ico: 'image/x-icon', gif: 'image/gif', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', svg: 'image/svg+xml' };
  for (const c of t.categories) for (const l of c.links) {
    const m = typeof l.icon === 'string' && /^icons\/[A-Za-z0-9._\/-]+\.(png|ico|gif|jpe?g|webp|svg)(\?.*)?$/i.exec(l.icon);
    if (!m) continue;
    try {
      const r = await fetch(mediaUrl(l.icon), { credentials: 'same-origin' }); if (!r.ok) continue;
      const bin = new Uint8Array(await r.arrayBuffer()); if (!bin.length || bin.length > 500 * 1024) continue;
      l.icon = 'data:' + MIME[m[1].toLowerCase()] + ';base64,' + b64(bin); embeddedAny = true;
    } catch {}
  }
}
// The data to send: encrypted tabs go as their encrypted text (a locked one as it came, never re-encrypted from nothing).
async function buildSnapshot() {
  const settings = JSON.parse(JSON.stringify(S.data.settings || {})); delete settings.vault;   // the key only changes through its own request
  const tabs = [];
  for (const t of S.data.tabs) {
    const { locked, bad, encrypted, _blob, _plain, categories, ...meta } = t;
    if (!encrypted) { tabs.push(JSON.parse(JSON.stringify({ ...meta, categories }))); continue; }
    const out = JSON.parse(JSON.stringify(meta)); out.private = true; out.categories = [];
    if (locked || bad) out.enc = _blob;
    else {
      await embedIcons(t);
      const plain = packPlain(t.categories);
      if (plain !== t._plain || !t._blob) { t._blob = await seal(plain); t._plain = plain; }
      out.enc = t._blob;
    }
    tabs.push(out);
  }
  return { settings, tabs };
}
// Opens the encrypted tabs with the encryption passphrase (set in Settings › Security › Encryption: that is the only place keys are made).
// Resolves true when the key is open.
function ensureKey() {
  if (KEY) return Promise.resolve(true);
  if (!CAN_ENC) { toast('Encryption needs a secure (https) connection.', true); return Promise.resolve(false); }
  const v = vault();
  if (!v) { toast('Set an encryption passphrase first: Settings › Security › Encryption.', true); return Promise.resolve(false); }
  return new Promise(resolve => {
    const dlg = $('#keyDlg'); let done = false, legacy = !!v.login;   // legacy: still locked with the website password (set a passphrase to move it)
    $('#keyText').textContent = tr(legacy ? 'These tabs are still locked with your website password. Set an encryption passphrase in Settings › Security › Encryption to move them onto it.'
      : 'Type your encryption passphrase to open the encrypted tabs in this browser.');
    $('#keyPwLbl').textContent = tr(legacy ? 'Website Password' : 'Passphrase or Recovery Key');
    $('#keyPw').autocomplete = legacy ? 'current-password' : 'off';
    $('#keyGo').textContent = tr('Unlock');
    $('#keyOldBox').hidden = !legacy; $('#keyOldBox').open = false;
    $('#keyPw').value = ''; $('#keyOld').value = ''; $('#keyErr').textContent = ''; $('#keyKeep').checked = keepOn();
    dlg.addEventListener('close', () => { if (!done) resolve(false); }, { once: true });
    $('#keyGo').onclick = async e => {
      e.preventDefault();
      const pw = $('#keyPw').value, old = legacy ? $('#keyOld').value : '', err = $('#keyErr'), btn = $('#keyGo');
      if (!pw) { err.textContent = tr(legacy ? 'Type your website password.' : 'Type your encryption passphrase.'); return; }
      btn.disabled = true; err.textContent = tr('Unlocking…');
      try {
        const raw = await unwrapKey(v, old || pw);
        if (!raw) { err.textContent = tr(old ? "That earlier password doesn't open them." : legacy ? "That password doesn't open them. If you changed your password while these tabs were locked, open \"I changed my password\"." : "That passphrase isn't right."); btn.disabled = false; return; }
        if (old) {   // older site-password lock: moved to the current password
          const nv = await wrapKey(raw, pw), j = await api('save_vault', { vault: nv, prev: v.wrap, pw });
          S.data.settings.vault = j.vault; S.rev = j.rev;
        }
        KEY = await useKey(raw); setKeep($('#keyKeep').checked);
        if ($('#keyKeep').checked) await devSave(raw); else devClear();
        raw.fill(0);
        await decryptAll();
        done = true; dlg.close(); render(); resolve(!!KEY);
      } catch (e2) {
        err.textContent = trm(e2.message || 'That did not work.');
        if (e2.status === 409) await load();
      }
      btn.disabled = false;
    };
    dlg.showModal(); $('#keyPw').focus();
  });
}
async function api(action, body) {
  const opt = body === undefined ? {} : {
    method: 'POST', body: JSON.stringify(body),
    headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'bookmarks' }
  };
  const r = await HF(`${API}?action=${action}&t=${Date.now()}`, { credentials: 'same-origin', ...opt });
  let j = {}; try { j = await r.json(); } catch {}
  if (!r.ok) { const e = /** @type {any} */ (new Error(window.HUB && HUB.failWhy ? HUB.failWhy(r.status, j.error) : j.error || `Request failed (${r.status})`)); e.status = r.status; e.data = j; throw e; }
  return j;
}
function pickTab() {
  const want = decodeURIComponent(location.hash.slice(1));
  S.tab = S.data.tabs.some(t => t.id === want) ? want : (S.data.tabs[0] || {}).id;
}
// Show the last public view instantly while the server answers (never used for logged-in data).
function paintFromCache() {
  try {
    const c = JSON.parse(localStorage.getItem('bm-cache') || 'null');
    if (!c || !Array.isArray(c.tabs)) return;
    S.data = normalize(c, true); pickTab(); render();
  } catch {}
}
// (1.72.0) the site search finds links in locked tabs too, while they are unlocked on this page (read from memory, never stored)
{ const HB0 = /** @type {any} */ (window).HUB; if (HB0 && HB0.findHook) HB0.findHook(() => {
  const out = [];
  for (const t of S.data.tabs) if (t.encrypted && !t.locked) for (const c of t.categories || []) for (const l of c.links || []) if (l && !l.divider && l.url) out.push({ title: String(l.title || l.url), text: String(l.url), where: (t.title || 'Tab') + (c.title ? ' › ' + c.title : ''), href: l.url });
  return out;
}); }
async function load() {
  let j;
  // (1.72.0) instant: the last data this tab got while you were logged in shows at once; the fresh data replaces it below
  const HB = /** @type {any} */ (window).HUB, sn = HB && HB.snap && !S.data.tabs.length ? HB.snap.get('links') : null;
  if (sn && sn.data) {
    S.auth = !!sn.auth; S.setup = !!sn.setup; S.locked = !!sn.locked; S.rev = sn.rev || ''; S.data = normalize(sn.data, !S.auth);
    S.visits = sn.visits && typeof sn.visits === 'object' ? sn.visits : {}; markEnc(); pickTab(); applyLook(); HB.snap.stale(true); render();
  }
  try {
    const w = /** @type {any} */ (window), early = w.__bmGet ? await w.__bmGet : null; w.__bmGet = null;   // used once: later reloads ask the server again
    j = early && early.r.ok && early.j && early.j.data ? early.j : await api('get');
  }
  catch (e) {
    if (HB && HB.snap) HB.snap.stale(false);
    if (S.data.tabs.length) { toast('Could not reach the server: ' + trm(e.message), true); return; }
    $('#grid').innerHTML = '';
    $('#grid').append(h('div', { class: 'loading' }, tr('Could not load bookmarks: {why} Check that api.php is uploaded and PHP is enabled.', { why: trm(e.message).replace(/([^.!?。？！])$/, '$1.') })));
    return;
  }
  S.auth = !!j.auth; S.setup = !!j.setup; S.locked = !!j.locked; S.rev = j.rev || '';
  if (HB && HB.snap) { HB.snap.put('links', S.auth ? j : null); HB.snap.stale(false); }
  S.data = normalize(j.data, !S.auth);
  S.visits = S.auth && j.visits && typeof j.visits === 'object' ? j.visits : {};
  noFile = new Set(Array.isArray(j.missingIcons) ? j.missingIcons : []);   // (1.64.12) saved icons whose file is gone: show the letter, and Fetch Icons > Only Missing gets them again   // visit counts: only you get them
  const enc = markEnc(), mine = S.data;
  try {
    if (!S.auth && !S.locked) localStorage.setItem('bm-cache', JSON.stringify(j.data));
    else localStorage.removeItem('bm-cache');
  } catch {}
  pickTab(); applyLook();
  if (enc && KEY) await decryptAll();   // the key is already in memory: quick
  S.opening = enc && !KEY && CAN_ENC && !!vault();   // a kept key may open the tabs: draw the page first and unlock in the background
  render();
  takeImport();
  if (S.opening) {
    try { await openKept(); } catch {}
    if (S.data === mine) { S.opening = false; render(); }
  }
}
/* (1.72.0) the Import Center hands over links (Raindrop, Pocket, bookmarks): a new private tab with a category per folder or tag (when all
   all the tabs are in use, the categories go into the first tab that is not locked); a link already anywhere in Links is left out. With Undo. */
function takeImport() {
  const HB = /** @type {any} */ (window).HUB, p = HB && HB.importTake ? HB.importTake('links') : null;
  if (!p || !Array.isArray(p.cats)) return;
  if (!S.auth) { toast('Log in to add what you imported.', true); return; }
  const have = new Set(); S.data.tabs.forEach(t => (t.categories || []).forEach(c => (c.links || []).forEach(l => { if (l && l.url) have.add(l.url); })));
  let dup = 0;
  const cats = p.cats.map((/** @type {any} */ c, /** @type {number} */ i) => ({ id: uid(), title: String(c.title || 'Links').slice(0, 60), col: i % COLS,
    links: (Array.isArray(c.links) ? c.links : []).filter((/** @type {any} */ l) => { if (!l || !/^https?:\/\//i.test(String(l.url))) return false; if (have.has(l.url)) { dup++; return false; } have.add(l.url); return true; })
      .map((/** @type {any} */ l) => ({ id: uid(), title: String(l.title || l.url).slice(0, 120), url: String(l.url) })) })).filter(c => c.links.length);
  const n = cats.reduce((a, c) => a + c.links.length, 0);
  if (!n) { toast(dup ? 'Nothing new to add: every link is already in Links.' : 'Nothing new to add.'); return; }
  /** @type {any} */
  let tab = null, added = null;
  if (S.data.tabs.length < MAX_TABS) { tab = { id: uid(), title: String(p.tab || 'Imported').slice(0, 40), categories: cats, private: true }; S.data.tabs.push(tab); S.tab = tab.id; added = tab; }
  else { tab = S.data.tabs.find(t => !t.encrypted); if (!tab) { toast('Every tab is locked: unlock one, or make room for a new tab.', true); return; } tab.categories.push(...cats); S.tab = tab.id; }
  persist('Imported');
  const msg = 'Links added from ' + (p.src || 'a file') + ': ' + n + (dup ? '. Already here: ' + dup : '');
  if (HB.undo) HB.undo(msg, () => {
    if (added) { S.data.tabs = S.data.tabs.filter(t => t !== added); S.tab = S.data.tabs[0] ? S.data.tabs[0].id : ''; }
    else tab.categories = tab.categories.filter((/** @type {any} */ c) => !cats.includes(c));
    persist('Import undone');
  }); else toast(msg);
}

// Saving: changes made while a save is running are sent together right after it.
let saving = Promise.resolve(), inFlight = false, again = false, pendingMsg = null;
function persist(msg = 'Saved', redraw = true) {   // redraw false: only the look changed (colors, text sizes, the title), which the CSS variables already show
  if (msg) pendingMsg = msg;
  if (redraw) render(); else renderTabs();
  if (inFlight) { again = true; return saving; }
  inFlight = true;
  saving = (async () => {
    do {
      again = false;
      const m = pendingMsg;
      pendingMsg = null;
      try {
        const snapshot = await buildSnapshot(), redraw = embeddedAny; embeddedAny = false;
        const j = await api('save', { rev: S.rev, data: snapshot });
        S.rev = j.rev; if (m) toast(m);
        if (redraw) render();
        const map = j.iconMap || {};
        if (Object.keys(map).length) { allLinks().forEach(l => { if (map[l.icon]) l.icon = map[l.icon]; }); render(); }
      } catch (e) {
        again = false;
        if (e.status === 401) endSession('Session ended. Log in again to keep editing.', true);
        else toast(e.message, true);
      }
    } while (again);
    inFlight = false;
  })();
  return saving;
}
document.addEventListener('hub:retry', () => { if (S.auth && S.data) persist(); });   // (1.89.15) a save the host's firewall blocked, sent again when you come back (00-head.js)
addEventListener('beforeunload', e => { if (inFlight) { e.preventDefault(); e.returnValue = ''; } });

/* ---------- icons ---------- */
const DATA_ICON = /^data:image\/(png|jpeg|gif|webp|x-icon|svg\+xml);base64,[A-Za-z0-9+\/=]+$/;
const isFallbackIcon = v => /^https:\/\/www\.google\.com\/s2\/favicons/.test(v || '');
// Links Settings > Icons from Google (1.51, off at first): only then does the browser ask Google's favicon service for an icon.
// Off, a link without an icon saved on your server shows its first letter, and Google never learns which sites are in your Links.
const webIcons = () => !!(S.data && S.data.settings && S.data.settings.webIcons);
let noFile = new Set();
function iconSrc(l, noWeb) {
  if (l.icon && !noFile.has(l.icon) && (webIcons() || !isFallbackIcon(l.icon))) return DATA_ICON.test(l.icon) ? l.icon : mediaUrl(safeUrl(l.icon));
  if (l.noIcon || noWeb || !webIcons()) return '';   // noWeb: in an encrypted tab the browser doesn't ask a favicon service about your sites
  const d = isWeb(l.url) ? host(l.url) : '';
  return d ? `https://www.google.com/s2/favicons?domain=${encodeURIComponent(d)}&sz=64` : '';
}
// (1.80.9) GitHub's own icon is black: on the dark theme it turns white (class "inv", see links.css)
const blackIcon = u => /^(https?:\/\/)?([a-z0-9-]+\.)*github\.com(\/|:|$)/i.test(String(u || '').trim());
// (1.81.0) A logo that is almost all black vanishes on the dark theme (Ledger, X, Vercel, and many more), and an almost all white one on the light theme.
// The icon is looked at once, small, on a canvas; it then gets the class "ainv" (turns white on dark) or "ainvl" (turns black on light); a dark square tile gets "ainvb" (a light edge instead). Always on. A picture from
// another site cannot be read by the browser, so it is left alone (the saved icons are on your own server, so they can be read).
/* The icon's colors, as 24 by 24 points (null: a picture from another site, which the browser does not let us read). Firefox draws an SVG without a width and
   height of its own squeezed into half the square, so a dark tile looked like a glyph and was turned white: an SVG is first made 24 by 24 by the browser itself.
   Chrome's copy of such an SVG is empty, but it draws the SVG itself right: with nothing in the copy, the picture is read as it is. */
const ICON_PX = 24, isSvg = src => /^data:image\/svg|\.svg(?=$|[?#])/i.test(src);
function readPixels(pic) {
  const c = document.createElement('canvas'); c.width = c.height = ICON_PX;
  const g = /** @type {CanvasRenderingContext2D} */ (c.getContext('2d', { willReadFrequently: true }));
  g.drawImage(pic, 0, 0, ICON_PX, ICON_PX); return g.getImageData(0, 0, ICON_PX, ICON_PX).data;
}
async function iconPixels(img) {
  if (isSvg(img.src) && window.createImageBitmap) {
    try { const d = readPixels(await createImageBitmap(img, { resizeWidth: ICON_PX, resizeHeight: ICON_PX })); if (d.some((v, i) => i % 4 === 3 && v)) return d; } catch { /* the picture as it is */ }
  }
  try { return readPixels(img); } catch { return null; }
}
function iconTone(d) {
  let all = 0, dark = 0, light = 0, solid = 0;
  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3]; if (a < 40) continue; solid++; const r = d[i], gg = d[i + 1], b = d[i + 2]; all += a;
    if (Math.max(r, gg, b) - Math.min(r, gg, b) > 48) continue;   // a coloured pixel keeps its colour
    const y = .2126 * r + .7152 * gg + .0722 * b; if (y < 70) dark += a; else if (y > 215) light += a;
  }
  if (!all) return '';
  if (solid > ICON_PX * ICON_PX * .9) return dark / all >= .8 ? 'ainvb' : '';   // a dark square tile (a white glyph on black): turning it white would wipe the glyph, so it only gets a light edge
  return dark / all >= .8 ? 'ainv' : light / all >= .8 ? 'ainvl' : '';
}
/* (1.89.19) The tile behind an icon takes the icon's own color. An icon in one flat color is drawn on it in white (Panels), and one that is a square of its
   own fills the tile. A picture from another site cannot be read, so its tile stays plain. */
function iconTile(img, d) {
  const box = /** @type {HTMLElement | null} */ (img.closest('.ico')); if (!box) return;
  box.classList.remove('mono', 'lite', 'dim', 'full'); box.style.removeProperty('--b'); box.style.removeProperty('--tint');
  const px = []; if (d) for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200) px.push([d[i], d[i + 1], d[i + 2]]);
  if (!px.length) return;
  const mean = list => [0, 1, 2].map(k => Math.round(list.reduce((a, p) => a + p[k], 0) / list.length));
  const all = mean(px), near = px.filter(p => Math.abs(p[0] - all[0]) + Math.abs(p[1] - all[1]) + Math.abs(p[2] - all[2]) < 60).length / px.length;
  const vivid = px.filter(p => Math.max(...p) - Math.min(...p) > 48), col = near < .97 && vivid.length > px.length * .08 ? mean(vivid) : all;
  const y = (.299 * col[0] + .587 * col[1] + .114 * col[2]) / 255, rgb = `rgb(${col.join()})`;
  if (px.length > ICON_PX * ICON_PX * .9) box.classList.add('full'); else if (near >= .97) { box.classList.add('mono'); if (y > .72) box.classList.add('lite'); else if (y < .22) box.classList.add('dim'); }
  box.style.setProperty('--b', rgb); box.style.setProperty('--tint', y < .22 || y > .86 ? 'var(--text)' : rgb);
}
async function adaptIcon(img) {
  const src = img.src, d = await iconPixels(img);
  if (img.src !== src) return;   // another picture came meanwhile: its own turn comes
  iconTile(img, d); img.classList.remove('ainv', 'ainvl', 'ainvb');
  const t = d && !img.classList.contains('inv') ? iconTone(d) : ''; if (t) img.classList.add(t);
}
function linkIcon(l, noWeb) {
  const src = iconSrc(l, noWeb);
  const fb = (l.title || '?').trim().charAt(0).toUpperCase();
  const own = CAT_COLORS[pick(l.title || '')][1], box = h('span', { class: 'ico' + (src ? ' has' : ''), 'aria-hidden': 'true', style: src ? null : `--b:${own};--tint:${own}` });
  if (src) {
    const img = h('img', { src, alt: '', loading: 'lazy', referrerpolicy: 'no-referrer', class: blackIcon(l.url) ? 'inv' : '' });
    img.onerror = () => { img.remove(); box.classList.remove('has'); box.style.cssText = `--b:${own};--tint:${own}`; box.textContent = fb; };
    img.onload = () => adaptIcon(img);
    box.append(img);
  } else box.textContent = fb;
  return box;
}
// If this server can't reach the site (some hosts block outgoing requests), save the favicon web service's address instead,
// so the icon still shows and is kept. Settings > Health explains what the host allows.
const fetchIcon = url => api('icon', { url: safeUrl(url) }).then(j => j.icon).catch(e => {
  if (e.status === 401 || e.status === 400) throw e;                                  // not logged in / not a fetchable address
  if (e.status === 404 && !(e.data && e.data.fallback)) throw e;                      // the server could reach the site and really found no icon
  if (!webIcons()) throw e;                                                          // Icons from Google is off: no service address
  return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(host(url))}&sz=64`;   // timeout, blocked or failing host: the service address still shows an icon
});

// (1.84.11) One saved icon per site, but GitHub and GitLab Pages give every project of a person the same host (name.github.io/Project), so each project is its own site
const iconKey = url => { const h = host(url); try { const seg = new URL(safeUrl(url)).pathname.split('/')[1] || ''; return /\.(github|gitlab)\.io$/.test(h) && seg ? h + '/' + seg.toLowerCase() : h; } catch { return h; } };
let bulkRunning = false, iconStop = false;
const iconTargets = (mode, auto) => allLinks().filter(l => isWeb(l.url) && (mode === 'all' || !l.icon || isFallbackIcon(l.icon) || noFile.has(l.icon)) && !(auto && (l.noIcon || isFallbackIcon(l.icon))));
// Fetches icons for the links picked by mode ("missing" or "all"). ui(done, total) reports progress. Returns the counts, or null if one run is already going.
async function fetchIcons(mode, auto, ui) {
  if (bulkRunning) return null;
  const todo = iconTargets(mode, auto), n = { total: todo.length, saved: 0, service: 0, none: 0, reason: '' };
  if (!todo.length) return n;
  bulkRunning = true; iconStop = false; $('#iconsBtn').disabled = true;
  let done = 0;
  const byHost = {}, queue = [...todo];
  const worker = async () => {
    while (queue.length && S.auth && !iconStop) {
      const l = queue.shift(), hs = iconKey(l.url);
      byHost[hs] ||= fetchIcon(l.url).then(icon => ({ icon }), err => ({ err }));
      const r = await byHost[hs];
      await new Promise(go => setTimeout(go, 150));
      if (r.err && r.err.status === 401) { S.auth = false; break; }
      if (r.icon) { l.icon = r.icon; delete l.noIcon; isFallbackIcon(r.icon) ? n.service++ : n.saved++; }
      else { if (!n.reason && r.err) n.reason = r.err.message || ''; if (!l.icon) l.noIcon = true; n.none++; }
      done++;
      if (ui) ui(done, todo.length); else if (!auto) toast(`Fetching icons: ${done} of ${todo.length}`, false, true);
      if (done % 20 === 0 && !drag) persist(null);
    }
  };
  await Promise.all([worker(), worker()]);   // two at a time, with a short pause, so slow hosts are not overloaded
  bulkRunning = false; $('#iconsBtn').disabled = false;
  if (!S.auth) { endSession('Session ended. Log in again to fetch icons.', true); return n; }
  persist(auto ? null : 'Icons saved');
  return n;
}
const fetchMissingIcons = auto => fetchIcons('missing', auto);   // runs by itself when you start editing, without a dialog

/* "Fetch icons" dialog: choose which links, watch the progress, read what happened */
function iconSummary(n) {
  if (!n.total) return tr('Nothing to fetch: every link already has an icon.');
  const parts = [];
  if (n.saved) parts.push(tr('{n} saved from the sites', { n: n.saved }));
  if (n.service) parts.push(tr('{n} using the favicon service', { n: n.service }));
  if (n.none) parts.push(tr('{n} with no icon found', { n: n.none }));
  let t = parts.join(', ') + '.';
  if (n.service && !n.saved) t += ' ' + tr('Your host could not reach those sites, so the favicon service address was saved instead. Settings > Health > Check Again shows why.');
  else if (n.none && n.reason) t += ' ' + trm(n.reason);
  return t;
}
function openIconDlg() {
  const c1 = iconTargets('missing').length, c2 = iconTargets('all').length;
  $('#iconCnt1').textContent = tr('{n} link|{n} links', { n: c1 }); $('#iconCnt2').textContent = tr('{n} link|{n} links', { n: c2 });
  $('#iconProg').hidden = true; $('#iconStat').textContent = ''; $('#iconGo').disabled = false;
  $('#iconDlg').showModal();
}
$('#iconGo').onclick = async e => {
  e.preventDefault();
  if (bulkRunning) return;
  const mode = /** @type {HTMLInputElement} */ (document.querySelector('input[name=iconMode]:checked')).value;
  $('#iconGo').disabled = true; $('#iconProg').hidden = false; $('#iconBar').style.width = '0%'; $('#iconStat').textContent = tr('Starting…');
  const n = await fetchIcons(mode, false, (d, t) => { $('#iconBar').style.width = Math.round(d / t * 100) + '%'; $('#iconStat').textContent = tr('Fetching icons: {n} of {total}', { n: d, total: t }); });
  $('#iconGo').disabled = false;
  if (!n) return;
  $('#iconBar').style.width = '100%'; $('#iconStat').textContent = iconSummary(n);
  render();
};
$('#iconDlg').addEventListener('close', () => { iconStop = true; });

/* ---------- Import Bookmarks: links-import.js is loaded the first time the menu item is used ---------- */
let importer = null;
// What the importer may use. It changes Links only through save(), which keeps an earlier version first (so Backup & Restore >
// Earlier Versions can undo the import) and sends the page's revision, so a change made in another window is never overwritten.
const BM = {
  tabs: () => S.data.tabs, title: () => (S.data.settings && S.data.settings.title) || 'Bookmarks', maxTabs: MAX_TABS, uid, toast, shortestCol, host,
  size: async () => JSON.stringify(await buildSnapshot()).length,
  async save(apply, undo, msg) {
    await saving;
    apply(); render();
    try { const j = await api('save', { rev: S.rev, data: await buildSnapshot(), keep: true }); S.rev = j.rev; render(); return true; }
    catch (e) { undo(); render(); if (e.status === 401) endSession('Session ended. Log in again to keep editing.', true); throw e; }
  },
  showTab(id) { S.tab = id; location.hash = encodeURIComponent(id); render(); },
};
function openImport() {
  if (!S.auth) return toast('Log in to import bookmarks.', true);
  importer ||= new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = 'assets/links-import.js?v=1.90.3';
    s.onload = () => window.LinksImport ? ok(window.LinksImport) : no(new Error('The importer did not start.'));
    s.onerror = () => no(new Error('Could not load the importer. Check your connection and try again.'));
    document.head.append(s);
  });
  importer.then(m => m.open(BM), e => { importer = null; toast(e.message, true); });
}
$('#importBmBtn').onclick = openImport;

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

/* ---------- drag categories between columns ---------- */
let drag = null;
// (1.89.19) Leaving the window in the middle of a drag (another program, another browser tab) puts the link back: the release would never arrive, and it stuck to the pointer
const track = f => { f('pointermove', onDragMove); f('pointerup', endDrag); f('pointercancel', cancelDrag); f('blur', cancelDrag); };
function startDrag(e, t, cat, sec) {
  if (!S.editing || S.q || visibleCols() !== COLS) return;
  if (e.button !== 0 || e.target.closest('button:not(.fold),a,input')) return;
  e.preventDefault();
  const r = sec.getBoundingClientRect();
  drag = { id: e.pointerId, kind: 'cat', t, cat, sec, dx: e.clientX - r.left, dy: e.clientY - r.top, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, started: false, w: r.width, hgt: r.height };
  track(addEventListener);
}
// Links (and dividers) drag the same way: to any category, in any tab.
// Mouse: grab the row anywhere. Touch: use the dotted handle, so the page still scrolls.
function startLinkDrag(e, t, cat, link, li) {
  if (!S.editing || S.q || drag) return;
  if (e.button !== 0 || e.target.closest('button,input,.extra')) return;
  if (e.pointerType !== 'mouse' && !e.target.closest('.lgrip')) return;
  e.preventDefault();
  const r = li.getBoundingClientRect();
  drag = { id: e.pointerId, kind: 'link', t, from: cat, link, sec: li, dx: e.clientX - r.left, dy: e.clientY - r.top, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, started: false, w: r.width, hgt: r.height };
  track(addEventListener);
}
const placeAny = () => (drag.kind === 'link' ? placeLinkPlaceholder() : placePlaceholder());
function placeLinkPlaceholder() {
  const d = drag;
  let best = null, bestDist = Infinity;
  for (const c of document.querySelectorAll('.board .cat')) {
    const r = c.getBoundingClientRect();
    const dist = Math.max(0, r.left - d.x, d.x - r.right) * 3 + Math.max(0, r.top - d.y, d.y - r.bottom);
    if (dist < bestDist) { bestDist = dist; best = c; }
  }
  if (!best) return;
  const ul = best.querySelector('ul.links');
  let before = null; const grid = root.classList.contains('lk-panels');   // icons side by side: the row, then the place in it
  for (const row of ul.querySelectorAll(':scope > li[data-i]')) {
    const r = row.getBoundingClientRect();
    if (grid ? d.y < r.top || (d.y < r.bottom && d.x < r.left + r.width / 2) : d.y < r.top + r.height / 2) { before = row; break; }
  }
  if (d.ph.parentElement !== ul || d.ph.nextElementSibling !== before) ul.insertBefore(d.ph, before);
}
function beginDrag() {
  const d = drag; d.started = true;
  d.ph = h(d.kind === 'link' ? 'li' : 'div', { class: 'placeholder', style: `height:${d.hgt}px` });
  d.ghost = d.sec.cloneNode(true); d.ghost.classList.add('ghost');
  Object.assign(d.ghost.style, { width: d.w + 'px' });
  d.sec.replaceWith(d.ph);
  // what the finger holds stays in the page, hidden: on a phone, taking it out ends the touch and the drag never hears the release
  d.sec.hidden = true; document.body.append(d.sec); try { document.body.setPointerCapture(d.id); } catch { /* the page still follows the pointer */ }
  document.body.append(d.ghost); document.body.classList.add('dragging');
  d.scroll = setInterval(autoScroll, 16);
}
function onDragMove(e) {
  const d = drag; if (!d || e.pointerId !== d.id) return;
  if (e.pointerType === 'mouse' && !(e.buttons & 1)) { endDrag(e); return; }   // released where the page could not see it
  d.x = e.clientX; d.y = e.clientY;
  if (!d.started) { if (Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < 6) return; beginDrag(); }
  d.ghost.style.left = (d.x - d.dx) + 'px'; d.ghost.style.top = (d.y - d.dy) + 'px';
  const under = document.elementFromPoint(d.x, d.y);
  const tabEl = under && under.closest('a.tab[data-tab]');
  setTabHover(tabEl);
  if (!tabEl) placeAny();
}
// Hovering a tab while dragging: highlight it, and open it after a short pause
function setTabHover(tabEl) {
  const d = drag;
  if (tabEl === d.hoverTab) return;
  if (d.hoverTab) d.hoverTab.classList.remove('drop-target');
  clearTimeout(d.hoverTimer);
  d.hoverTab = tabEl || null;
  if (!tabEl) return;
  tabEl.classList.add('drop-target');
  const id = tabEl.dataset.tab;
  if (id !== curTab().id) d.hoverTimer = setTimeout(() => {
    if (drag !== d) return;
    S.tab = id; history.replaceState(null, '', '#' + id);
    d.allowRender = true; render(); d.allowRender = false;
    d.hoverTab = null; // tabs were redrawn
    setTabHover(document.querySelector(`a.tab[data-tab="${CSS.escape(id)}"]`));
    placeAny();
  }, 450);
}
function placePlaceholder() {
  const d = drag, cols = [...document.querySelectorAll('.board .col')];
  let best = cols[0], bestDist = Infinity;
  for (const c of cols) {
    const r = c.getBoundingClientRect();
    const dist = d.x < r.left ? r.left - d.x : d.x > r.right ? d.x - r.right : 0;
    if (dist < bestDist) { bestDist = dist; best = c; }
  }
  const cats = [...best.querySelectorAll(':scope > .cat')];
  let before = best.querySelector(':scope > .col-add');
  for (const c of cats) { const r = c.getBoundingClientRect(); if (d.y < r.top + r.height / 2) { before = c; break; } }
  if (d.ph.nextElementSibling !== before || d.ph.parentElement !== best) best.insertBefore(d.ph, before);
}
function autoScroll() {
  const d = drag; if (!d) return;
  const edge = 70;
  let dy = 0;
  if (d.y < edge) dy = -Math.ceil((edge - d.y) / 7);
  else if (d.y > innerHeight - edge) dy = Math.ceil((d.y - innerHeight + edge) / 7);
  if (dy) { scrollBy({ top: dy, behavior: 'instant' }); if (!drag.hoverTab) placeAny(); }
}
// The drawn lists are kept and used again (drawnCategory). The two this drag changed by hand are drawn new, or the dashed box stayed in one and the link was missing from the other.
function forgetDrawn(d) {
  if (d.kind !== 'link') return;
  drawnCats.delete(d.from); const ul = /** @type {HTMLElement | null} */ (d.ph.closest('ul.links')), c = ul && allCats().find(x => x.id === ul.dataset.cat); if (c) drawnCats.delete(c);
}
function cleanupDrag() {
  track(removeEventListener);
  if (drag && drag.started) {
    forgetDrawn(drag); clearInterval(drag.scroll); clearTimeout(drag.hoverTimer); drag.ghost.remove(); drag.sec.remove(); drag.sec.hidden = false; document.body.classList.remove('dragging');
    if (drag.hoverTab) drag.hoverTab.classList.remove('drop-target');
  }
}
function endDrag(e) {
  const d = drag; if (e && d && e.pointerId !== d.id) return;   // another finger
  cleanupDrag(); drag = null;
  if (!d || !d.started) return;
  if (d.kind === 'link') return dropLink(d);
  swallowClick();   // the name is a button (it folds): a drag that began on it must not press it
  const sig = t => t.categories.map(c => c.id + ':' + c.col).join();
  const before = sig(d.t);
  let target = curTab(), col, beforeId = null;
  const droppedOnTab = d.hoverTab && S.data.tabs.find(t => t.id === d.hoverTab.dataset.tab);
  if (droppedOnTab) {
    // dropped straight onto a ribbon: same column, at the bottom of that tab
    target = droppedOnTab; col = d.cat.col;
    if (target === d.t) { render(); return; }
  } else {
    col = +d.ph.parentElement.dataset.col;
    const next = d.ph.nextElementSibling;
    beforeId = next && next.classList.contains('cat') ? next.dataset.id : null;
  }
  if (target !== d.t) d.t.categories.splice(d.t.categories.indexOf(d.cat), 1);
  placeInCol(target, d.cat, col, beforeId);
  if (target !== d.t) {
    S.tab = target.id; history.replaceState(null, '', '#' + target.id);
    persist(said(target.encrypted ? target : d.t, 'Category moved', d.cat.title + ' to ' + target.title));
  } else if (before === sig(d.t)) render();
  else persist(said(d.t, 'Category moved', d.cat.title));
}
function cancelDrag() { cleanupDrag(); drag = null; render(); }
// A drag that started on a link must not also open it
function swallowClick() {
  const f = e => { e.preventDefault(); e.stopPropagation(); };
  addEventListener('click', f, true);
  setTimeout(() => removeEventListener('click', f, true), 0);
}
function dropLink(d) {
  swallowClick();
  let target, idx;
  const onTab = d.hoverTab && S.data.tabs.find(t => t.id === d.hoverTab.dataset.tab);
  if (onTab) {
    // dropped on a ribbon: bottom of that tab's first category
    if (onTab === d.t) { render(); return; }
    target = [...onTab.categories].sort((a, b) => a.col - b.col)[0];
    if (!target) { toast(tr('{name} has no categories yet. Add one first.', { name: onTab.title }), true); render(); return; }
    idx = target.links.length;
  } else {
    const ul = d.ph.parentElement;
    target = ul && allCats().find(c => c.id === ul.dataset.cat);
    if (!target) { render(); return; }
    let n = d.ph.nextElementSibling;
    while (n && !n.dataset.i) n = n.nextElementSibling;
    idx = n ? +n.dataset.i : target.links.length;
  }
  const from = d.from, si = from.links.indexOf(d.link);
  if (si < 0) { render(); return; }
  if (target === from) { if (idx > si) idx--; if (idx === si) { render(); return; } }
  from.links.splice(si, 1);
  target.links.splice(idx, 0, d.link);
  const tTab = S.data.tabs.find(t => t.categories.includes(target));
  if (tTab && tTab.id !== S.tab) { S.tab = tTab.id; history.replaceState(null, '', '#' + tTab.id); }
  persist(target === from ? movedMsg(from, d.link) : said(tTab && tTab.encrypted ? tTab : d.t, d.link.divider ? 'Divider moved' : 'Link moved', (nameOf(d.link) || 'divider') + ' to ' + target.title));
}
// stop the browser's own link/image dragging while editing
document.addEventListener('dragstart', e => { if (S.editing) e.preventDefault(); });

/* ---------- name dialog ---------- */
function askName(title, value, btn) {
  return new Promise(res => {
    const d = $('#nameDlg');
    $('#nameDlgTitle').textContent = title; $('#nameSave').textContent = tr(btn || 'Save');
    $('#nameInput').value = value || '';
    let result = null;
    $('#nameSave').onclick = e => { e.preventDefault(); const v = $('#nameInput').value.trim(); if (!v) return; result = v; d.close(); };
    d.onclose = () => res(result);
    d.showModal(); $('#nameInput').select();
  });
}

/* ---------- edit mode ---------- */
function setEditing(on) { S.editing = on; render(); }
function openSetup() {   // the site's one login box (it also creates the password on a new site)
  if (window.HUB) HUB.login().then(pw => unlockAfterLogin(pw)).then(() => location.reload(), () => {});   // encrypted tabs open with the password just typed
}
$('#editBtn').onclick = () => {
  if (S.editing) return setEditing(false);
  if (S.setup && !S.auth) return openSetup();
  if (S.auth) { setEditing(true); fetchMissingIcons(true); return; }
  openSetup();   // logging in is the site's one login box
};
$('#doneBtn').onclick = () => setEditing(false);
// Leaving the owner view: hide private things at once, then load exactly what a visitor gets.
async function endSession(msg, bad, serverLogout) {
  KEY = null; devClear();   // leaving the owner view locks the encrypted tabs
  S.auth = false; S.editing = false; S.rev = '';
  ['#linkDlg', '#iconDlg', '#hubTabDlg', '#nameDlg', '#setDlg', '#colorDlg', '#textDlg', '#verDlg'].forEach(id => { const d = $(id); if (d.open) d.close(); });
  if (S.data.settings && S.data.settings.private) { S.locked = true; S.data.tabs = []; }
  else S.data.tabs = S.data.tabs.filter(t => !t.private);
  pickTab(); render();
  if (location.hash && !S.data.tabs.some(t => '#' + t.id === location.hash)) history.replaceState(null, '', location.pathname + location.search);
  toast(msg, bad);
  if (serverLogout) { try { await api('logout', {}); } catch {} }
  await load();
}
$('#logoutBtn').onclick = () => endSession('Logged out', false, true);
$('#iconsBtn').onclick = openIconDlg;

/* ---------- link dialog ---------- */
let linkCtx = null;
function showIconPreview() {
  const v = $('#lIcon').value.trim(), p = $('#lIconPrev'); p.innerHTML = '';
  if (v) { const img = h('img', { src: mediaUrl(safeUrl(v)), alt: '', class: blackIcon(urlNow()) ? 'inv' : '' }); img.onerror = () => img.remove(); p.append(img); }
}
// (1.69.1) the Address field keeps https:// (or http://) in front of the box: these give and take the whole address
const urlNow = () => window.HUB && HUB.linkValue ? HUB.linkValue($('#lUrl')) : $('#lUrl').value.trim();
const linkSet = u => { if (window.HUB && HUB.linkSet) HUB.linkSet($('#lUrl'), u); else $('#lUrl').value = u; };
function openLink(cat, i) {
  const l = i >= 0 ? cat.links[i] : {};
  linkCtx = { cat, i, oldHost: host(l.url || ''), oldIcon: l.icon || '' };
  $('#linkDlgTitle').textContent = i >= 0 ? tr('Edit Link') : tr('Add Link to {name}', { name: cat.title });
  $('#lTitle').value = l.title || '';
  linkSet(l.url || '');
  $('#lIcon').value = l.icon || ''; showIconPreview();
  $('#lExtra').value = (l.extra || []).map(x => `${x.title} | ${x.url}`).join('\n');
  const sel = $('#lCat'); sel.innerHTML = '';
  S.data.tabs.forEach(t => sel.append(h('optgroup', { label: t.title },
    t.categories.map(c => h('option', { value: c.id, selected: c === cat }, c.title)))));
  $('#lOptIcon').open = !!l.icon; $('#lOptExtra').open = !!(l.extra && l.extra.length);   // a link that has them shows them
  $('#linkErr').textContent = '';
  titleSeq++; titleUrl = '';
  $('#lTitleFetch').disabled = false; $('#lTitleFetch').textContent = tr('Get Title');
  $('#lTitle').placeholder = tr('Filled in from the page title');
  $('#linkDlg').showModal(); (i >= 0 ? $('#lTitle') : $('#lUrl')).focus();
}
$('#lIcon').addEventListener('change', showIconPreview);
// Name from the address (instant guess), then the real page title from the server
const nameGuess = url => { const d = host(url).replace(/^www\./, ''); return d ? d.split('.')[0].replace(/^./, c => c.toUpperCase()) : ''; };
const fetchTitle = url => api('title', { url: safeUrl(url) }).then(j => j.title);
let titleSeq = 0, titleUrl = ''; // the box stays empty while loading, so your typing is never mixed in
function autoTitle(force) {
  const url = urlNow(), name = $('#lTitle');
  if (!url || !isWeb(safeUrl(url))) return;
  if (!force && (name.value.trim() || titleUrl === url)) return; // has a name, or already on its way
  const seq = ++titleSeq, btn = $('#lTitleFetch');
  titleUrl = url;
  name.placeholder = tr('Getting the page title…'); btn.disabled = true; btn.textContent = tr('Getting…');
  fetchTitle(url).then(t => {
    if (seq !== titleSeq || !$('#linkDlg').open) return;
    if (force || !name.value.trim()) { name.value = t; if (document.activeElement === name) name.select(); }
  }).catch(err => {
    if (seq !== titleSeq || !$('#linkDlg').open) return;
    if (force) $('#linkErr').textContent = trm(err.message);
    else if (!name.value.trim()) name.value = nameGuess(url); // the site hid its title: use the domain
  }).finally(() => {
    if (seq !== titleSeq) return;
    titleUrl = ''; btn.disabled = false; btn.textContent = tr('Get Title'); name.placeholder = tr('Filled in from the page title');
  });
}
$('#lUrl').addEventListener('change', () => autoTitle(false));
$('#lUrl').addEventListener('paste', () => setTimeout(() => autoTitle(false)));
$('#lTitleFetch').onclick = () => { $('#linkErr').textContent = ''; autoTitle(true); };
$('#lIconFetch').onclick = async e => {
  const btn = e.currentTarget, url = urlNow();
  if (!url) { $('#linkErr').textContent = tr('Enter the URL first.'); return; }
  btn.disabled = true; btn.textContent = tr('Fetching…'); $('#linkErr').textContent = '';
  try { $('#lIcon').value = await fetchIcon(url); showIconPreview(); }
  catch (err) { $('#linkErr').textContent = trm(err.message); }
  btn.disabled = false; btn.textContent = tr('Fetch');
};
$('#linkSave').onclick = e => {
  e.preventDefault();
  const url = urlNow();
  if (!url) { $('#linkErr').textContent = tr('Enter the URL.'); return; }
  // saved before the page title arrived: keep the quick guess now, swap in the real title when it comes
  const typed = $('#lTitle').value.trim();
  const title = typed || nameGuess(url) || url;
  const waitTitle = !typed && isWeb(safeUrl(url)); // saved before the title arrived
  const extra = [];
  for (const line of $('#lExtra').value.split('\n').map(s => s.trim()).filter(Boolean)) {
    const k = line.indexOf('|');
    if (k < 1) { $('#linkErr').textContent = tr('Extra link "{text}" needs the format: label | URL', { text: line }); return; }
    extra.push({ title: line.slice(0, k).trim(), url: safeUrl(line.slice(k + 1)) });
  }
  const link = { title, url: safeUrl(url) };
  if (extra.length) link.extra = extra;
  let icon = $('#lIcon').value.trim();
  if (icon && icon === linkCtx.oldIcon && host(link.url) !== linkCtx.oldHost) icon = '';
  if (icon) link.icon = safeUrl(icon);

  const { cat, i } = linkCtx;
  const target = allCats().find(c => c.id === $('#lCat').value) || cat;
  if (i >= 0 && target === cat) cat.links[i] = link;
  else { if (i >= 0) cat.links.splice(i, 1); target.links.push(link); }
  $('#linkDlg').close();
  persist(said(tabOf(target), i >= 0 ? 'Link saved' : 'Link added', title || link.url));
  titleSeq++; // the dialog is closed; any title still on its way is handled here instead
  if (waitTitle) fetchTitle(link.url).then(t => { if (link.title === title) { link.title = t; persist('Name updated from the page title'); } }).catch(() => {});
  if (!link.icon && isWeb(link.url)) {
    fetchIcon(link.url).then(ic => { link.icon = ic; persist(said(tabOf(target), 'Icon saved', nameOf(link))); })
      .catch(() => { link.noIcon = true; persist(null); });
  }
};

/* ---------- settings + colors (each dialog edits a draft, previews live, reverts on cancel) ---------- */
// (1.86.6) Links Settings is drawn by the shared builder from this description
HUB.settingsWindow('setDlg', { title: 'Links Settings', form: { method: 'dialog' }, foot: { cancel: 'setCancel', save: 'setSave', btn: 'btn', pri: 'primary' }, parts: [
  { name: 'General', rows: [{ std: 'title', id: 'sTitle', ph: 'Bookmarks' }, { std: 'tour', id: 'sTour', page: 'Links', desc: 'A short look at tabs, search, Edit and Settings.' }] },
  { name: 'Privacy', rows: [{ std: 'hide', id: 'sPrivate' }, { title: 'Icons from Google', desc: 'Asks Google for missing icons. Google sees which sites you use.', id: 'sWebIcons', sw: 1 }] },
  { name: 'Look', rows: [
    { title: 'Show Visit Counts', desc: 'Shows how often each link was opened. Only you see it.', id: 'sVisits', sw: 1 },
    { title: 'Page Style', desc: 'Classic is a close list without boxes. Refined shows cards with bigger icons. Panels shows app icons, like the home screen of a phone.', id: 'sStyle', opts: [['classic', 'Classic'], ['refined', 'Refined'], ['panels', 'Panels']] },
    { title: 'Show Site Address', desc: 'Refined shows it under the name. Classic shows it when you point at a link, and always on a phone. Panels shows names only.', id: 'sHost', sw: 1 },
    { title: 'Show Most Used', desc: 'Shows the links you open most above the page, once two different links have been opened. It works even when the numbers are hidden.', id: 'sMost', sw: 1 },
    { title: 'How Many to Show', desc: 'The number of links in Most Used, 5 to 10.', id: 'sMostN', opts: [5, 6, 7, 8, 9, 10].map(n => [String(n), String(n)]) },
    { title: 'Text Sizes', desc: 'Make the tabs, headings and links bigger or smaller.', ctl: '<button type="button" id="sTextBtn">Change</button>' },
    { std: 'editbar', id: 'sEditBar' }] }],
  after: '<div class="split" data-hub="hide"><button class="btn" type="button" id="versionsBtn">Restore Earlier Version</button></div>'
    + '<div class="split" style="display:none"><button class="btn" type="button" id="exportBtn">Export Backup</button><button class="btn" type="button" id="importBtn">Import Backup</button>'
    + '<input type="file" id="importFile" accept=".json,application/json" hidden></div><p class="err" id="setErr" style="margin-top:14px"></p>' });
let draft = null, draftSaved = false;
const openDraft = () => { draft = JSON.parse(JSON.stringify(S.data.settings || {})); draftSaved = false; };
// (1.64.9) Saving Settings, Colors or Text Sizes redraws every link only when a setting changes what is drawn (icons from Google, visit counts,
// Hide From Visitors). Colors, text sizes and the title are CSS variables and the browser tab's name: with 1,500 links the full redraw took about a second.
const drawnBy = s => [!!(s && s.webIcons), (s && s.showMost) === false, mostCount(s), !(s && s.visitCounts === false), !!(s && s.private)].join();
function commitDraft(dlg, msg) { const redraw = drawnBy(S.data.settings) !== drawnBy(draft); const keepV = S.data.settings && S.data.settings.vault; S.data.settings = draft; if (keepV) S.data.settings.vault = keepV; else delete S.data.settings.vault; draftSaved = true; dlg.close(); applyLook(); persist(msg, redraw); }
['#setDlg', '#colorDlg', '#textDlg'].forEach(id => $(id).addEventListener('close', () => { if (!draftSaved) applyLook(); }));

/* colors */
for (const m of ['dark', 'light']) {
  for (const [k, label] of COLOR_KEYS.filter(c => c[0] !== 'bg' && c[0] !== 'accent')) $('#' + m + (k[0] === 'c' ? 'Colors4' : 'Colors')).append(h('div', { class: 'ix-srow ix-nt' },
    h('span', { class: 'lbl' }, tr(k === 'ribbon' ? 'Ribbon' : label)),
    h('span', { class: 'cprev', 'data-p': `${m}.${k}` }, k === 'ribbon' ? '▮ ' + tr('Tab') : tr('Category')),
    h('button', { type: 'button', class: 'crst', 'data-rst': `${m}.${k}`, title: tr('Back to the Default'), 'aria-label': tr('Reset {name}', { name: tr(label) }) }, '↺'),
    h('label', { class: 'swatch' }, h('input', { type: 'color', 'data-k': `${m}.${k}` }),
      h('input', { type: 'text', 'data-k': `${m}.${k}`, maxlength: 7, 'aria-label': `${m} ${label} hex` }))));
}
const colorInputs = () => /** @type {HTMLInputElement[]} */ ([...document.querySelectorAll('#colorDlg input[data-k]')]);
function fillColorInputs() {
  colorInputs().forEach(inp => { if (inp === document.activeElement && inp.type === 'text') return; const [m, k] = inp.dataset.k.split('.'); inp.value = colorsFor(m, draft)[k]; });
  document.querySelectorAll('#colorDlg [data-p]').forEach((/** @type {HTMLElement} */ el) => { const [m, k] = el.dataset.p.split('.'); const own = k === 'ribbon' || !!(draft[m] && isHex(draft[m][k])); el.style.color = own ? colorsFor(m, draft)[k] : ''; if (k !== 'ribbon') el.textContent = tr(own ? 'Category' : 'Automatic'); });
  document.querySelectorAll('#colorDlg [data-rst]').forEach((/** @type {HTMLElement} */ b) => { const [m, k] = b.dataset.rst.split('.'); b.style.visibility = draft[m] && isHex(draft[m][k]) ? 'visible' : 'hidden'; });
}
// one mode at a time: the one the page shows now first
function colorMode(m) {
  document.querySelectorAll('#colorDlg [data-cm]').forEach((/** @type {HTMLElement} */ b) => b.setAttribute('aria-pressed', b.dataset.cm === m ? 'true' : 'false'));
  document.querySelectorAll('#colorDlg .cpanel').forEach((/** @type {HTMLElement} */ p) => { p.hidden = p.dataset.m !== m; });
  $('#colorDlg').dataset.mode = m;
}
document.querySelectorAll('#colorDlg [data-cm]').forEach((/** @type {HTMLElement} */ b) => b.onclick = () => colorMode(b.dataset.cm));
document.querySelectorAll('#colorDlg [data-rst]').forEach((/** @type {HTMLElement} */ b) => b.onclick = () => { const [m, k] = b.dataset.rst.split('.'); if (draft[m]) delete draft[m][k]; fillColorInputs(); applyLook(draft); });
document.querySelectorAll('#colorDlg [data-same]').forEach((/** @type {HTMLElement} */ b) => b.onclick = () => {
  const m = b.dataset.same, c0 = colorsFor(m, draft).c0; draft[m] ||= {};
  for (const k of ['c0', 'c1', 'c2', 'c3']) draft[m][k] = c0;
  fillColorInputs(); applyLook(draft);
});
$('#colorsBtn').onclick = () => { openDraft(); colorMode(mode()); fillColorInputs(); $('#colorDlg').showModal(); };
colorInputs().forEach(inp => inp.addEventListener('input', () => {
  let v = inp.value.trim(); if (inp.type === 'text' && v && v[0] !== '#') v = '#' + v;
  if (!isHex(v)) return;
  const [m, k] = inp.dataset.k.split('.');
  (draft[m] ||= {})[k] = v.toLowerCase();
  fillColorInputs(); // keeps the twin input and anything following the accent in step
  applyLook(draft);
}));
$('#colorReset').onclick = () => { const m = $('#colorDlg').dataset.mode || mode(); for (const k of ['ribbon', 'c0', 'c1', 'c2', 'c3']) if (draft[m]) delete draft[m][k]; fillColorInputs(); applyLook(draft); };
$('#colorSave').onclick = e => { e.preventDefault(); commitDraft($('#colorDlg'), 'Colors saved'); };

/* text: separate sizes for tabs, categories and links (the font is one site-wide setting in Settings > Appearance) */
for (const [k, label, min, max] of SIZE_KEYS) $('#xSizes').append(h('div', { class: 'ix-srow', 'data-rt': 'text size' },
  h('label', { for: 'xSize-' + k }, tr(label)),
  h('div', { class: 'range' }, h('input', { type: 'range', id: 'xSize-' + k, min, max, step: 1 }), h('output', { id: 'xOut-' + k }))));
function fillTextForm() {
  const z = sizesFor(draft);
  for (const [k] of SIZE_KEYS) $('#xSize-' + k).value = z[k];
  readTextForm();
}
function readTextForm() {
  delete draft.font; delete draft.fontCustom;
  draft.sizes = {};
  for (const [k] of SIZE_KEYS) { draft.sizes[k] = +$('#xSize-' + k).value; $('#xOut-' + k).textContent = draft.sizes[k] + ' px'; }
  delete draft.fontSize;
  applyLook(draft);
}
$('#textBtn').onclick = () => { openDraft(); fillTextForm(); $('#textErr').textContent = ''; $('#textDlg').showModal(); };
$('#xSizes').addEventListener('input', readTextForm);
$('#textReset').onclick = () => { delete draft.font; delete draft.fontCustom; delete draft.sizes; delete draft.fontSize; fillTextForm(); };
$('#textSave').onclick = e => {
  e.preventDefault(); readTextForm();
  if (draft.font === 'custom' && !draft.fontCustom) { $('#textErr').textContent = tr('Type a font name, or pick one from the list.'); return; }
  if (!draft.font || draft.font === 'trebuchet') delete draft.font;
  if (draft.font !== 'custom') delete draft.fontCustom;
  if (SIZE_KEYS.every(([k, , , , def]) => draft.sizes[k] === def)) delete draft.sizes;
  commitDraft($('#textDlg'), 'Text saved');
};

/* settings */
function readSettingsForm() {
  draft.title = $('#sTitle').value.trim();
  draft.private = $('#sPrivate').checked;
  draft.webIcons = $('#sWebIcons').checked;
  draft.visitCounts = $('#sVisits').checked;
  draft.style = $('#sStyle').value; draft.showHost = $('#sHost').checked; draft.showMost = $('#sMost').checked; draft.mostN = Number($('#sMostN').value) || 6;
  $('#sMostN').closest('.ix-rc').hidden = !draft.showMost;   // (1.89.4) the number only matters while the strip shows
  applyLook(draft);
}
// Text Sizes lives inside Settings: close it, then open the sizes
$('#sTextBtn').onclick = () => { $('#setDlg').close(); $('#textBtn').click(); };
$('#settingsBtn').onclick = () => {
  openDraft();
  $('#sTitle').value = draft.title || '';
  $('#sPrivate').checked = !!draft.private;
  $('#sWebIcons').checked = !!draft.webIcons;
  $('#sVisits').checked = draft.visitCounts !== false;
  $('#sStyle').value = ['classic', 'panels'].includes(draft.style) ? draft.style : 'refined'; $('#sHost').checked = draft.showHost !== false; $('#sMost').checked = draft.showMost !== false; $('#sMostN').value = String(mostCount(draft));
  readSettingsForm(); $('#setErr').textContent = '';
  $('#setDlg').showModal();
};
$('#sTitle').addEventListener('input', readSettingsForm);
['#sStyle', '#sHost', '#sMost'].forEach(id => $(id).addEventListener('change', readSettingsForm));   // (1.81.0) the page shows the choice at once
$('#setSave').onclick = e => {
  e.preventDefault(); readSettingsForm();
  if (!draft.title) delete draft.title;
  delete draft.favicon;   // no separate Links icon any more: the site logo is used
  if (!draft.private) delete draft.private;
  if (!draft.webIcons) delete draft.webIcons;
  if (draft.style === 'refined') delete draft.style;   // the usual look is not stored
  if (draft.showHost !== false) delete draft.showHost;
  if (draft.showMost !== false) delete draft.showMost;
  if (draft.mostN === 6) delete draft.mostN;   // six is the usual number
  commitDraft($('#setDlg'), 'Settings saved');
};

/* earlier versions kept on the server */
$('#versionsBtn').onclick = async () => {
  const list = $('#verList'); list.innerHTML = ''; $('#verErr').textContent = '';
  $('#verDlg').showModal();
  list.append(h('li', {}, tr('Loading…')));
  try {
    const j = await api('backups'); list.innerHTML = '';
    if (!j.backups.length) list.append(h('li', {}, tr('No earlier versions yet. They appear as you edit.')));
    for (const b of j.backups) list.append(h('li', {},
      h('div', { class: 'when' }, new Date(b.time * 1000).toLocaleString(HUB.loc), h('small', {}, tr('{n} tab|{n} tabs', { n: b.tabs }) + ', ' + tr('{n} link|{n} links', { n: b.links }))),
      h('button', { class: 'btn', type: 'button', onclick: async ev => {
        if (!confirm(tr('Restore the version from {when}? The current version is kept as a backup too.', { when: new Date(b.time * 1000).toLocaleString(HUB.loc) }))) return;
        ev.currentTarget.disabled = true;
        try { await api('rollback', { name: b.name }); $('#verDlg').close(); draftSaved = true; $('#setDlg').close(); await load(); toast('Earlier version restored'); }
        catch (err) { $('#verErr').textContent = trm(err.message); ev.currentTarget.disabled = false; }
      } }, tr('Restore'))));
  } catch (err) { list.innerHTML = ''; $('#verErr').textContent = trm(err.message); }
};

/* export (inside settings) */
$('#exportBtn').onclick = async e => {
  const btn = e.currentTarget; btn.disabled = true; btn.textContent = 'Preparing…';
  try {
    const r = await fetch(`${API}?action=backup&t=${Date.now()}`, { credentials: 'same-origin' });
    if (!r.ok) { let j = {}; try { j = await r.json(); } catch {} throw new Error(window.HUB && HUB.failWhy ? HUB.failWhy(r.status, j.error, 'Backup failed.') : j.error || `Backup failed (${r.status})`); }
    const blob = await r.blob();
    const a = h('a', { href: URL.createObjectURL(blob), download: `bookmarks-backup-${new Date().toISOString().slice(0, 10)}.json` });
    document.body.append(a); a.click(); a.remove();
    toast('Backup downloaded');
  } catch (err) { $('#setErr').textContent = trm(err.message); }
  btn.disabled = false; btn.textContent = 'Export Backup';
};
$('#importBtn').onclick = () => $('#importFile').click();
$('#importFile').onchange = async () => {
  const f = $('#importFile').files[0]; $('#importFile').value = '';
  if (!f) return;
  let backup;
  try { backup = JSON.parse(await f.text()); } catch { $('#setErr').textContent = 'That file is not valid JSON, so it cannot be a backup.'; return; }
  const d = backup && backup.format === 'bookmarks-backup' ? backup.data : backup;
  const tabs = d && Array.isArray(d.tabs) ? d.tabs : d && Array.isArray(d.categories) ? [{ categories: d.categories }] : null;
  if (!tabs) { $('#setErr').textContent = 'That file is not a bookmarks backup.'; return; }
  const nLinks = tabs.reduce((a, t) => a + (t.categories || []).reduce((b, c) => b + (c.links || []).filter(l => !l.divider).length, 0), 0);
  const nIcons = backup.icons ? Object.keys(backup.icons).length : 0;
  if (!confirm(`Replace everything on this site with this backup?\n\n${tabs.length} tab${tabs.length > 1 ? 's' : ''}, ${nLinks} links, ${nIcons} icons.\n\nThe current bookmarks are kept in data/backups first.`)) return;
  const btn = $('#importBtn'); btn.disabled = true; btn.textContent = 'Importing…'; $('#setErr').textContent = '';
  try {
    const j = await api('restore', { backup });
    draftSaved = true; $('#setDlg').close();
    toast(`Backup imported: ${nLinks} links, ${j.icons} icons`);
    await load(); setEditing(true);
  } catch (err) { $('#setErr').textContent = trm(err.message); }
  btn.disabled = false; btn.textContent = 'Import Backup';
};

/* ---------- tabs via URL hash, search, keys ---------- */
window.addEventListener('hashchange', () => {
  const id = decodeURIComponent(location.hash.slice(1));
  if (S.data.tabs.some(t => t.id === id)) {
    S.tab = id; render();
    const g = $('#grid'); g.classList.remove('swap'); requestAnimationFrame(() => requestAnimationFrame(() => g.classList.add('swap')));   // the new tab eases in (only on a real switch); (1.64.10) restarted on the next frame instead of forcing the whole page to be measured now
  }
});
const qi = $('#q');
qi.addEventListener('input', () => { S.q = qi.value.trim(); render(); });
qi.addEventListener('keydown', e => {
  if (e.key === 'Escape') { qi.value = ''; S.q = ''; render(); qi.blur(); }
  if (e.key === 'Enter') { const first = $('#grid a.main'); if (first) window.open(first.href, '_blank', 'noopener'); }
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && drag) { cancelDrag(); return; }
  if (document.querySelector('dialog[open]') || /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;
  /* (1.89.3) Alt + up or down moves the link (or divider) you are on: the same as dragging it, for the keyboard */
  const li = S.editing && !S.q && e.altKey && /^Arrow(Up|Down)$/.test(e.key) ? /** @type {HTMLElement | null} */ (document.activeElement.closest('#grid li[data-i]')) : null;
  if (li) {
    e.preventDefault(); const d = e.key === 'ArrowUp' ? -1 : 1, i = +li.dataset.i, sec = /** @type {HTMLElement} */ (li.closest('section.cat')), cat = curTab().categories.find(c => c.id === sec.dataset.id);
    if (cat && move(cat.links, i, d)) { persist(movedMsg(cat, cat.links[i + d])); const a = /** @type {HTMLElement | null} */ (document.querySelector(`#grid section.cat[data-id="${CSS.escape(cat.id)}"] li[data-i="${i + d}"] :is(a.main,.ib)`)); if (a) a.focus(); }
    return;
  }
  if (e.key === '/') { e.preventDefault(); qi.focus(); }
  const n = parseInt(e.key, 10);
  if (n >= 1 && n <= S.data.tabs.length && !e.ctrlKey && !e.metaKey && !e.altKey) location.hash = S.data.tabs[n - 1].id;
});

document.addEventListener('hub:theme', () => applyLook());   // the bar's theme switch
setThemeBtn();
paintFromCache();
/* (1.81.0) Page Style > Panels: a soft light in the category's colour follows the pointer inside a panel (computers only) */
if (matchMedia('(hover: hover)').matches && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  let lit = null;
  document.addEventListener('pointermove', e => {
    if (!root.classList.contains('lk-panels')) { if (lit) { lit.classList.remove('lit'); lit = null; } return; }
    const tg = /** @type {Element} */ (e.target), c = /** @type {HTMLElement | null} */ (tg.closest && tg.closest('.cat'));
    if (lit && lit !== c) lit.classList.remove('lit');
    if (!c) { lit = null; return; }
    const r = c.getBoundingClientRect(); c.style.setProperty('--mx', (e.clientX - r.left) + 'px'); c.style.setProperty('--my', (e.clientY - r.top) + 'px'); c.classList.add('lit'); lit = c;
  }, { passive: true });
}
load();
})();
