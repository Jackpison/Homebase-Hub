/*! Homebase Hub - https://github.com/Jackpison/Homebase-Hub
 * Copyright (C) 2026 Jackpison
 * SPDX-License-Identifier: GPL-3.0-only
 * This program is free software: you can redistribute it and/or modify it under the terms of the GNU General Public License
 * as published by the Free Software Foundation, version 3 of the License. It is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.
 * See the GNU General Public License (the LICENSE file) for more details.
 */
/* Hub shell, admin part: Settings, Security, Telegram, Health and Backup.
 * Only you need these screens, so they load on first use (shell.js fetches this file when you open Settings or Backup,
 * and prefetches it quietly while you are logged in). Visitors never download it.
 * It shares shell.js's state and helpers through window.__ixShell (K below); nothing here runs until called. */
/* Map of this file (search for the names; line numbers would go stale). One closure, in this order:
 *   frame      SECTIONS, PANES, mount(), go(), pane(), boxify(), the draft and "Save Settings" (saveSettings)
 *   search     SEARCH: add a line here for every new setting
 *   General    helpCards (shown in Features), pGeneral, textSizes
 *   Appearance pStyle (and browsePresets), pBarTabs, pControls, pGlass, the live preview (livePv, apFrame), barHtml, accentHtml, PRESETS / PRESET_GROUPS (data)
 *   Bar        barPartHtml and bindBarPart (bar settings and tabs, Appearance > Bar and Tabs), tabEditor (In the Bar and Hidden)
 *   Notifications pNotify
 *   Menu       decorateNav, paintHead, stepBar
 *   Changelog mdInline, mdBlocks, clParse, pChangelog (a tab of Updates)
 *   Updates    pUpdate, ghCard, ghWire, drawUpdate, drawFiles (shown in Health)
 *   building blocks (used by every pane)  rowCard, ecField, ecChip, tabHead, tile, checkRow, spinRow
 *   Security   pSecurity, VK (devices), PP (password and encryption flows)
 *   Backup     NAMES, pBackup           Health  pHealth
 * Panes share state through the closure, so they are not separate files: splitting them needs a module loader and a real browser test of every
 * Settings section first (tests/browser/pages_test.py opens all of them). */
(function (K) {
  'use strict';
  if (!K || K.impl) return;
  K.langMore('settings'); var tr = K.tr, trm = K.trm;   // (1.90.0) the site's language: whole sentences, never what somebody typed; trm for a finished message, and for what the server says
  var rowCard = K.row;   // (1.86.14) the one settings row is the shell's: the same function draws every page's settings window
  var S = K.S, esc = K.esc, toast = K.toast, api = K.api, ICON = K.ICON, svg = K.svg, remember = K.remember, applySizes = K.applySizes, APP = K.APP, openDlg = K.openDlg, closeDlg = K.closeDlg, login = K.login, ROOT = K.ROOT, applyFont = K.applyFont, applyColors = K.applyColors, applyAttrs = K.applyAttrs, PG_APPS = K.PG_APPS, CORE = K.CORE, ASSETS = K.ASSETS, COLOR_DEFAULT = K.COLOR_DEFAULT, pageList = K.pageList, applyFavicon = K.applyFavicon, SIZE_SPEC = K.SIZE_SPEC, PAGE_DEF = K.PAGE_DEF, FONTS = K.FONTS, COLOR_KEYS = K.COLOR_KEYS, when = K.when, redraw = K.redraw, stepper = K.stepper, linkField = K.linkField;
  function D() { return document.getElementById('ix-dlg'); }
  /* element lookup: inside an open small dialog (Text Sizes) first, otherwise inside the Settings page */
  /* (1.65.1) a window that is closing (its 150 ms fade) no longer counts as open: right after the Keyboard Shortcuts window closed, a change of
     section looked inside it, found no #ix-pane and stopped, so the page kept showing the old section */
  function $(sel) { var ov = document.getElementById('ix-dlg'), h = ov && ov.classList.contains('open') && !ov.classList.contains('closing') ? ov : (PAGE || ov); return h ? h.querySelector(sel) : null; }
  /* ---------- 10. Settings ----------
     Eight sections (1.70.0); Overview, Appearance, Health and Updates hold sub-tabs along the top. General and Appearance edit a draft that
     previews live and is kept with Save Settings; Telegram, Security and Health save each change at once. */
  ICON.send = 'M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z';
  ICON.archive = 'M3 3h18v5H3zM5 8v11a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8M10 12h4';
  ICON.cloud = 'M17.5 19a4.5 4.5 0 0 0 .7-8.95A6.5 6.5 0 0 0 5.6 9.6 4.8 4.8 0 0 0 6.5 19z';
  ICON.home = 'M3 11l9-7 9 7M5 10v10h14V10';
  ICON.server = 'M4 4h16v6H4zM4 14h16v6H4zM8 7h.01M8 17h.01';
  ICON.grid = 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z';
  ICON.upload = 'M12 16V4M7 9l5-5 5 5M4 20h16';
  ICON.sparkle = 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 16l.7 1.8L21.5 18.5l-1.8.7L19 21l-.7-1.8-1.8-.7 1.8-.7z';
  ICON.device = 'M7 2h10a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1zM11 18h2';
  ICON.desktop = 'M3 4h18v12H3zM8 20h8M12 16v4';
  ICON.clock = 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2';
  // (1.87.1) a glyph for each Appearance and General row, so no two rows in a part share one
  ICON.contrast = 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 3v18M12 7.5h4.8M12 12h6M12 16.5h4.8';
  ICON.layers = 'M12 3l9 5-9 5-9-5zM3 13l9 5 9-5M3 17.5l9 5 9-5';
  ICON.reset = 'M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5';
  ICON.font = 'M4 19l5-14 5 14M6 14h6M17 10.5a2.5 2.5 0 0 1 5 0V19M22 15.5c-1.5-1-5-1-5 1.5s3.5 2.5 5 1';
  ICON.textsize = 'M3 7V5h11v2M8.5 5v14M6.5 19h4M14 13v-1.5h7V13M17.5 11.5V19M16 19h3';
  ICON.shapes = 'M8.3 10a.7.7 0 0 1-.6-1l3.7-6a.7.7 0 0 1 1.2 0l3.7 6a.7.7 0 0 1-.6 1zM3 14h7v7H3zM17.5 13.5a3.75 3.75 0 1 1 0 7.5 3.75 3.75 0 0 1 0-7.5z';
  ICON.drop = 'M12 2.7l5.7 5.7a8 8 0 1 1-11.3 0z';
  ICON.sliders = 'M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M2 14h4M10 8h4M18 16h4';
  ICON.layout = 'M3 3h18v18H3zM3 9h18M9 21V9';
  ICON.tag = 'M12.6 2.6A2 2 0 0 0 11.2 2H4a2 2 0 0 0-2 2v7.2a2 2 0 0 0 .6 1.4l8.7 8.7a2.4 2.4 0 0 0 3.4 0l6.6-6.6a2.4 2.4 0 0 0 0-3.4zM7.5 7.5h.01';
  ICON.globe = 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zM2 12h20M12 2a15 15 0 0 1 0 20M12 2a15 15 0 0 0 0 20';
  ICON.tabs = 'M3 8h18v12H3zM3 8V5a1 1 0 0 1 1-1h5l2 4M11 8V5a1 1 0 0 1 1-1h4l2 4';
  ICON.bolt = 'M13 2L4 14h7l-1 8 9-12h-7z';
  ICON.log = 'M5 3h14v18H5zM9 8h6M9 12h6M9 16h4';
  ICON.info = 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 11v5M12 8h.01';
  ICON.warn = 'M12 3l10 18H2zM12 10v5M12 18h.01';
  ICON.cmd = 'M4 17l6-6-6-6M12 19h8';
  ICON.users = 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21a7 7 0 0 1 14 0M17 3.5a4 4 0 0 1 0 7.5M22 21a7 7 0 0 0-5-6.7';
  // [id, name, icon, what it is for (shown under the title), sub-tabs [[id, name]], menu group]
  var SECTIONS = [
    // (1.87.3) four groups by what they are for: Your Site, Keep Safe, Messages, Upkeep (old links keep working: they go by id)
    ['general', tr('General'), ICON.home, tr('Your site\'s name, logo and time zone.'), null, tr('Your Site')],
    ['look', tr('Appearance'), ICON.palette, tr('Your look, the bar and tabs, controls and glass.'), [['look', tr('Style')], ['bar', tr('Bar and Tabs')], ['controls', tr('Controls')], ['glass', tr('Glass')]], tr('Your Site')],
    // (1.76.0) Features: what the site does, page by page; (1.87.0) one page of cards, with each page's on/off switch
    ['features', tr('Features'), ICON.grid, tr('What each page does, which ones are on, and help with the site.'), null, tr('Your Site')],
    ['security', tr('Security'), ICON.shield, tr('Login, private data and devices.'), null, tr('Keep Safe')],
    ['backup', tr('Backup & Restore'), ICON.box, tr('Keep copies of your site, go back in time, and move files in and out.'), null, tr('Keep Safe')],
    ['notifications', tr('Notifications'), ICON.bell, tr('What your site tells you, and where: your devices, Telegram or both.'), null, tr('Messages')],   // (1.89.13) Phone Notifications and Telegram in one
    ['logs', tr('Logs'), ICON.log, tr('What the site told you, what was done and who logged in, and what went wrong.'), [['logs', tr('Notifications')], ['logsign', tr('Activity')], ['logerr', tr('PHP Errors')]], tr('Messages')],
    // (1.88.0) Updates is one timeline: the new version, yours, and every older one with its notes (Update and Changelog were two tabs)
    ['updates', tr('Updates'), ICON.upload, tr('Update from GitHub or a zip, go back, and what changed in each version.'), null, tr('Upkeep')],
    ['health', tr('Health'), ICON.pulse, tr('What to fix, how your site and server are doing, and the space it takes.'), null, tr('Upkeep')]];
  /* (1.66.0) the left panel in the "System tiles" look: a solid colour tile with a white icon for each section (icons from Lucide,
     lucide.dev, ISC licence: see web/hub/docs/THIRD-PARTY.md). [colour, the icon's SVG inside] */
  var SEC_TILE = {
    general: ['#3b82f6', '<path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/>'],
    look: ['#a855f7', '<path d="M12 2C6.5 2 2 6.5 2 12s4.5 10 10 10c.926 0 1.648-.746 1.648-1.688 0-.437-.18-.835-.437-1.125-.29-.289-.438-.652-.438-1.125a1.64 1.64 0 0 1 1.668-1.668h1.996c3.051 0 5.555-2.503 5.555-5.554C21.965 6.012 17.461 2 12 2z"/><circle cx="13.5" cy="6.5" r=".8" fill="currentColor"/><circle cx="17.5" cy="10.5" r=".8" fill="currentColor"/><circle cx="8.5" cy="7.5" r=".8" fill="currentColor"/><circle cx="6.5" cy="12.5" r=".8" fill="currentColor"/>'],
    security: ['#22c55e', '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m9 12 2 2 4-4"/>'],
    notifications: ['#ec4899', '<path d="M10.268 21a2 2 0 0 0 3.464 0"/><path d="M3.262 15.326A1 1 0 0 0 4 17h16a1 1 0 0 0 .74-1.673C19.41 13.956 18 12.499 18 8A6 6 0 0 0 6 8c0 4.499-1.411 5.956-2.738 7.326"/>'],
    telegram: ['#0ea5e9', '<path d="M14.536 21.686a.5.5 0 0 0 .937-.024l6.5-19a.496.496 0 0 0-.635-.635l-19 6.5a.5.5 0 0 0-.024.937l7.93 3.18a2 2 0 0 1 1.112 1.11z"/><path d="m21.854 2.147-10.94 10.939"/>'],
    backup: ['#f97316', '<rect x="2" y="3" width="20" height="5" rx="1"/><path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8"/><path d="m9.5 14.5 2.5 2.5 2.5-2.5M12 11v6"/>'],
    logs: ['#64748b', '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>'],
    health: ['#f43f5e', '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/><path d="M3.22 12H9.5l.5-1 2 4.5 2-7 1.5 3.5h5.27"/>'],
    features: ['#eab308', '<path d="M12 3l2.4 5.2 5.6.6-4.2 3.8 1.2 5.6L12 15.3 7 18.2l1.2-5.6L4 8.8l5.6-.6z"/>'],
    updates: ['#14b8a6', '<path d="M4.393 15.269A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.436 8.284"/><path d="M12 21v-9M8 16l4-4 4 4"/>'],
  };
  var LOGOUT_ICON = '<path d="m16 17 5-5-5-5"/><path d="M21 12H9"/><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/>';
  var tileSvg = function (inner) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + inner + '</svg>'; };
  /* the highlight glides to the chosen section and takes its colour */
  function navGlide() {
    var nav = PAGE && PAGE.querySelector('.ix-snav'), hl = nav && nav.querySelector('.ix-shl'), on = nav && nav.querySelector('[data-sec][aria-current="page"]');
    if (!hl) return;
    if (!on || !on.offsetParent) { hl.style.opacity = '0'; return; }
    hl.style.opacity = '1'; hl.style.top = on.offsetTop + 'px'; hl.style.height = on.offsetHeight + 'px';
    nav.style.setProperty('--hc', on.style.getPropertyValue('--c'));
  }
  var PANES = { logs: pLogNotes, logsign: pLogSign, logerr: pLogErr, general: pGeneral, look: pStyle, bar: pBarTabs, controls: pControls, glass: pGlass, security: pSecurity, notifications: pNotify, backup: pBackup, updates: pUpdate, health: pHealth, features: pFeatures };
  var PANE_FN = new Map(Object.keys(PANES).map(function (k) { return [k, PANES[k]]; }));   // a Map never answers a built-in name like "constructor"
  var SUB_OF = Object.create(null);   // sub-tab -> its section (nav -> general, colors -> look); no built-in names (#constructor is not a section)
  function own(o, k) { return Object.prototype.hasOwnProperty.call(o, k); }
  SECTIONS.forEach(function (x) { (x[4] || [[x[0]]]).forEach(function (t) { SUB_OF[t[0]] = x[0]; }); });
  var PAGE = null;                       // the page's own element when Settings runs as a page (web/settings/)
  function P() { return PAGE || D(); }
  function ovLabels() { ovGet().then(function (j) { if (j.ok) { OV = j; decorateNav(); } }).catch(function () {}); }
  function ovFresh() { ovAt = 0; ovLabels(); }   // something the labels show just changed
  var OV = null;                         // what the Overview last learned: the little status labels in the menu come from it
  var TABSEL = {};                       // the part of a page an address asked for (#security/passkeys); the page takes it once
  var SAVED_KEYS = ['siteName', 'nav', 'theme', 'accent', 'accentPg', 'look', 'homeBar', 'glass', 'glassFx', 'ui', 'barRound', 'font', 'fontCustom', 'colors', 'pages', 'tz', 'lang'];
  var draft;
  /* what Save Settings would send, written the same way every time (empty color sets and their order don't count) */
  function canonColors(c) {
    c = c || {}; var out = {};
    ['dark', 'light'].forEach(function (m) { var s = c[m] || {}; Object.keys(s).sort().forEach(function (k) { if (s[k]) out[m + '.' + k] = s[k]; }); });
    var pg = c.pg || {}; Object.keys(pg).sort().forEach(function (a) { ['dark', 'light'].forEach(function (m) { if (pg[a] && pg[a][m]) out['pg.' + a + '.' + m] = pg[a][m]; }); });
    return out;
  }
  /* (1.68.2) the Glass tab: [key, name, what it does, min, max, built-in value, unit, card] (the server keeps the same ranges: hub_glass_ranges).
     (1.68.3) Bend and Colour Fringe start at 0: the bending reads from just outside the bar, where Chrome mirrors the page, so over text it
     shows upside-down copies; it is the Liquid effect (a quick pick). (1.68.4) one glass for the whole site, Home widgets included: frost up
     to 40 px and tint up to 94% (Home's old range), Rim Light and Shadow; GFLAGS are the switches and choices kept with them. */
  var GFX = [['frost', tr('Frost'), tr('Blur behind the glass.'), 0, 40, 3, ' px', 'fine'], ['tint', tr('Tint'), tr('How much colour sits over the glass.'), 0, 94, 20, '%', 'fine'],
    ['sat', tr('Saturation'), tr('How vivid things look through the glass.'), 50, 200, 100, '%', 'fine'], ['rim', tr('Rim Light'), tr('The light edge.'), 0, 100, 35, '%', 'fine'],
    ['shadow', tr('Shadow'), tr('How much the glass floats.'), 0, 80, 30, '%', 'fine'],
    ['bend', tr('Liquid Bend'), '0 = off.', 0, 100, 0, '', 'liquid'], ['edge', tr('Edge Width'), tr('How far in from the rim the bending reaches.'), 2, 40, 7, '%', 'liquid'],
    ['fringe', tr('Colour Fringe'), tr('The red, green and blue split at the bent edges.'), 0, 40, 0, '', 'liquid']];
  // [key, min, max, built-in]: tone 0 Auto / 1 Light / 2 Dark; solid; photo = Liquid only on the start page; where else glass shows
  var GFLAGS = [['tone', 0, 2, 0], ['solid', 0, 1, 0], ['photo', 0, 1, 1], ['wpop', 0, 1, 0], ['wdrawer', 0, 1, 0], ['wsearch', 0, 1, 0], ['wwin', 0, 1, 0]];
  var GLOOK = ['frost', 'tint', 'sat', 'bend', 'edge', 'fringe', 'solid'];   // what a Quick Pick sets (tone, rim, shadow and Where stay as they are)
  var GPICKS = [['soft', tr('Soft'), {}], ['clear', tr('Clear'), { frost: 0, tint: 10 }], ['frosted', tr('Frosted'), { frost: 14, tint: 35, sat: 120 }], ['solid', tr('Solid'), { solid: 1 }],
    ['liquid', tr('Liquid'), { bend: 60, fringe: 10 }], ['strong', tr('Strong Liquid'), { bend: 100, edge: 20, fringe: 20, tint: 5, sat: 130 }]];
  var GWHERE = [['wpop', tr('Menus and Pop-ups'), tr('The Edit menu, search options and other small menus.')], ['wdrawer', tr('Phone Page List'), tr('The panel that slides in on a phone.')],
    ['wsearch', tr('Search Results'), tr('The list under the search box.')], ['wwin', tr('Settings Windows'), tr('The Settings windows of Links, Info, Cards and Tasks.')]];
  /* only the values that differ from the built-in look, whole numbers inside their range, always in the same order */
  function canonGfx(o) {
    var out = {}; o = o && typeof o === 'object' ? o : {};
    GFX.map(function (g) { return [g[0], g[3], g[4], g[5]]; }).concat(GFLAGS).forEach(function (g) {
      var v = o[g[0]]; if (typeof v === 'number' && isFinite(v)) { v = Math.max(g[1], Math.min(g[2], Math.round(v))); if (v !== g[3]) out[g[0]] = v; } });
    return out;
  }
  function canonUi(o) { var out = {}; o = o && typeof o === 'object' ? o : {}; var top = K.UI_TOP;   /* (1.84.15) the same list every page uses (10-look-before-paint.js), not a copy */ Object.keys(top).forEach(function (k) { var v = o[k] | 0; if (v >= 1 && v <= top[k]) out[k] = v; }); return out; }
  function gLook(o) { var r = {}; GLOOK.forEach(function (k) { if (o[k] !== undefined) r[k] = o[k]; }); return JSON.stringify(r); }
  function canonAccents(a) { var out = {}; Object.keys(a || {}).sort().forEach(function (k) { if (a[k]) out[k] = a[k]; }); return out; }
  function pick(o) {
    var r = {};
    SAVED_KEYS.forEach(function (k) { r[k] = k === 'colors' ? canonColors(o.colors) : k === 'accentPg' ? canonAccents(o.accentPg) : k === 'glassFx' ? canonGfx(o.glassFx) : k === 'ui' ? canonUi(o.ui) : k === 'barRound' ? o.barRound !== false : k === 'pages' ? (o.pages || []) : (o[k] === undefined ? null : o[k]); });
    return JSON.stringify(r);
  }
  function dirty() { return !!draft && pick(draft) !== pick(S); }
  /* the footer says when something is not saved yet */
  function markDirty(edited) {
    var f = $('#ix-sfnote'); if (!f) return;
    var d = dirty(), sf = $('#ix-sf');
    f.textContent = d ? tr('You have changes that are not saved yet.') : tr('No changes yet.'); f.className = d ? 'ix-dirty' : '';
    // (1.68.3) the bar shows only once something has really changed (and while it is saving), on every tab; before, the tabs kept
    // with Save Settings showed it greyed from the start ("No changes yet."), which looked like something needed saving
    var b = $('#ix-save'), x = $('#ix-discard');
    if (sf) sf.hidden = !d && !(b && b.textContent === tr('Saving…')); if (b && b.textContent !== tr('Saving…')) b.disabled = !d; if (x) x.disabled = !d;
  }
  function mount(host, hash) {
    PAGE = host; host.classList.add('ix-pg'); host.id = 'ix-page';
    if (!S.admin) {
      window.HUB.gate(host, tr('Settings'), tr('Log in to change your site\'s settings.'));
      return;
    }
    draft = JSON.parse(JSON.stringify(S)); colorMode = '';
    var gl = null;
    host.innerHTML = '<aside class="ix-snav" aria-label="' + tr('Settings Sections') + '"><div class="ix-snh">' + tr('Settings') + '</div><div class="ix-ssearch"><input type="search" id="ix-ss" placeholder="' + tr('Search Settings') + '" aria-label="' + tr('Search Settings') + '" autocomplete="off" spellcheck="false"><div class="ix-sres" id="ix-ssr" hidden></div></div>' + SECTIONS.map(function (x) {
        var head = x[5] !== gl ? (gl = x[5], x[5] ? '<div class="ix-sgl">' + x[5] + '</div>' : '') : '';
        var t = SEC_TILE[x[0]];
        return head + '<button type="button" data-sec="' + x[0] + '" style="--c:' + (t ? t[0] : '#71717a') + '"><i class="ix-sti">' + (t ? tileSvg(t[1]) : svg(x[2])) + '</i><span>' + x[1] + '</span><em class="ix-sp" data-pill="' + x[0] + '"></em></button>'; }).join('') +
        '<div class="ix-scard"><img class="ix-sclogo" alt="" src="' + esc(S.logo ? ROOT + S.logo : CORE + 'assets/brand/logo-192.png') + '"><div><b>' + esc(S.siteName || 'Homebase Hub') + '</b><small>' + esc(location.host) + '<span data-sver></span></small></div>' +
          '<button type="button" class="ix-out" data-ix="logout" aria-label="' + tr('Log Out') + '" title="' + tr('Log Out') + '">' + tileSvg(LOGOUT_ICON) + '</button></div><span class="ix-shl" aria-hidden="true"></span></aside>' +
      '<section class="ix-pane" id="ix-pane"></section>' +
      '<div class="ix-sf" id="ix-sf" hidden><span id="ix-sfnote"></span><span class="ix-err" id="ix-sferr"></span><button type="button" class="ix-btn" id="ix-discard">' + tr('Discard') + '</button><button type="button" class="ix-btn pri" id="ix-save">' + tr('Save Settings') + '</button></div>';
    host.querySelectorAll('[data-sec]').forEach(function (b) { b.onclick = function () { go(b.dataset.sec); }; });
    $('#ix-save').onclick = saveSettings;
    bindSearch(host);
    $('#ix-discard').onclick = function () {   // throw the unsaved changes away and show the saved look again
      draft = JSON.parse(JSON.stringify(S)); applyAttrs(); applyColors(); applyFont(); K.restoreTheme(); redraw(); pane(curSub); markDirty();
    };
    ['input', 'change'].forEach(function (ev) { host.addEventListener(ev, function () { setTimeout(function () { markDirty(true); }, 0); }); });
    host.addEventListener('click', function () { setTimeout(function () { markDirty(false); }, 0); });
    window.addEventListener('beforeunload', function (e) { if (PAGE && dirty()) { e.preventDefault(); e.returnValue = ''; } });
    window.addEventListener('hashchange', function () { if (PAGE) go(location.hash); });
    window.addEventListener('resize', navGlide);
    var h = String(hash || location.hash || '').replace(/^#/, '');
    var narrow = window.matchMedia && window.matchMedia('(max-width: 859px)').matches;
    if (h) go(h);
    else if (narrow) host.setAttribute('data-view', 'list');
    else { var last = ''; try { last = sessionStorage.getItem('ix-sec') || ''; } catch (e) {} go(SUB_OF[last] ? last : 'general'); }
    ovLabels();
  }
  /* Opening Settings asks for the overview twice at once (the menu badges and the Overview page): one request serves both. */
  var ovP = null, ovAt = 0;
  function ovGet() { if (!ovP || Date.now() - ovAt > 3000) { ovAt = Date.now(); ovP = api('overview'); } return ovP; }
  /* Search Settings: type a word ("passphrase", "cron", "font") and jump to the place for it. "/" focuses the box. */
  var SEARCH = [
    ['Site Name', 'general', 'title brand called'], ['Site Logo', 'general', 'icon favicon image picture'], ['Time Zone', 'general', 'timezone clock hour'], ['Keyboard Shortcuts', 'features', 'keys keyboard hotkeys shortcut question mark help'], ['Install on Your Phone', 'features', 'app home screen phone install add to home screen iphone android help'],
    ['Features', 'features', 'what the site does pages home links info cards tasks files tools'],
    ['Cloud Backup', 'backup', 'webdav nextcloud owncloud synology nas storage box off site copy encrypted schedule'],
    ['Offline Reading', 'features', 'offline airplane no connection internet read without cache device app'],
    ['Navigation Style', 'bar', 'top bar sidebar dock menu rail pill bottom navigation'], ['Show the Bar on the Home Page', 'bar', 'home start page corner bar'], ['Hide the Bar While Scrolling', 'bar', 'auto hide slide away stay put fixed scroll dock shrink bar'], ['Bar Glass', 'glass', 'glass bend frost tint fringe saturation refraction transparent'], ['Rename, Reorder or Hide Tabs', 'bar', 'tabs pages names order navigation'],
    ['Font', 'controls', 'typeface text trebuchet georgia'], ['Buttons and Controls', 'controls', 'buttons switches fields sliders focus ring effects glow'], ['Icons', 'controls', 'icon tile shape line iphone android circle'], ['Shape, Spacing and Motion', 'controls', 'corners rounded sharp compact roomy animation motion'], ['Theme', 'look', 'dark light amoled follow device system'], ['Text Sizes', 'controls', 'bigger smaller font size info cards zoom'], ['Accent Color', 'look', 'gold buttons highlight'],
    ['Presets', 'look', 'themes looks dracula nord gallery surprise my save share import export'], ['Colors', 'look', 'background text borders menu bar page accent per page'],
    ['Website Password', 'security/password', 'change login'], ['Lock Private Data', 'security/encryption', 'encryption passphrase encrypt lock private tabs backups'], ['Recovery Key', 'security/encryption', 'forgot passphrase spare'],
    ['Passkeys', 'security/passkeys', 'passkey fingerprint face pin webauthn security key log in without password'], ['Second Step', 'security/two-step-login', '2fa two-step authenticator app totp recovery codes telegram tap approve login approval'],
    ['Language', 'general', 'translate translation swedish german french spanish english locale'], ['Trusted Browsers', 'security/trusted-browsers', 'skip second step code remember'], ['Devices and Login History', 'security/devices', 'log out sessions activity wrong password ip'],
    ['Notifications', 'notifications', 'phone push notify alerts reminders iphone android device browser due now digest turn on'],
    ['Telegram Bot Setup', 'notifications/setup', 'token botfather chat cron schedule connect'], ['Send Backups to Telegram', 'backup', 'telegram send backup schedule daily weekly'],
    ['What You Get', 'notifications/what', 'telegram messages digest reminders alerts daily hour due login backup security summary'], ['Schedule', 'notifications/schedule', 'cron job command every 5 minutes minute telegram'], ['Instant Replies', 'notifications/ask', 'telegram webhook commands bot ask today week add done snooze status'],
    ['Back Up', 'backup/overview', 'download backup file locked passphrase'], ['Restore a Backup', 'backup/import', 'import upload file'], ['Bring In and Take Out', 'backup/export', 'import export csv json spreadsheet links cards tasks'],
    ['Go Back in Time', 'backup/restore', 'earlier versions history undo'], ['Start Over', 'backup/start-over', 'erase reset'],
    ['Update the Site', 'updates', 'upload zip version install'], ['Update From GitHub', 'updates', 'github check now daily release download'], ['Files That Do Not Belong', 'health/files', 'extra changed missing leftover files'],
    ['Health', 'health', 'disk speed errors log'], ['HTTPS', 'health/https', 'ssl certificate lock secure not secure'], ['Server Check', 'health/server', 'php memory gd curl extensions limit photos connections'], ['Test a Restore', 'health/backups', 'verify backup check works'], ['Clean Up', 'health/clean', 'cleanup clean clear delete versions photos sessions error log space disk free tidy'],
    ['Logs', 'logs', 'notifications messages history log activity'], ['Activity', 'logsign', 'sign-in history logins wrong password what was done backups updates restores changes settings saved audit'], ['PHP Errors', 'logerr', 'error log'],
    ['Changelog', 'updates', 'changelog versions history what changed new version map'], ['Good to Know', 'features', 'notes how updating works']
  ].map(function (x) { return [tr(x[0]), x[1], x[0] + ' ' + x[2]]; });   // found by its name in the site's language and by the English words
  function bindSearch(host) {
    var q = host.querySelector('#ix-ss'), box = host.querySelector('#ix-ssr'); if (!q) return;
    var shown = [];
    function draw() {
      var terms = q.value.toLocaleLowerCase().split(/\s+/).filter(Boolean);
      shown = terms.length ? SEARCH.filter(function (x) { var hay = (x[0] + ' ' + x[2]).toLocaleLowerCase(); return terms.every(function (t) { return hay.indexOf(t) >= 0; }); }).slice(0, 7) : [];
      box.hidden = !terms.length;
      box.innerHTML = shown.length ? shown.map(function (x, i) { return '<button type="button" data-i="' + i + '"' + (i === 0 ? ' class="on"' : '') + '><b>' + esc(x[0]) + '</b><small>' + esc(SECTIONS.filter(function (z) { return z[0] === SUB_OF[x[1].split('/')[0]]; })[0][1]) + '</small></button>'; }).join('') : terms.length ? '<p>' + tr('No setting matches that. Try one word, like "password" or "font".') + '</p>' : '';
      box.querySelectorAll('button').forEach(function (b) { b.onmousedown = function (e) { e.preventDefault(); pick(+b.dataset.i); }; });
    }
    function pick(i) { var x = shown[i]; if (!x) return; q.value = ''; draw(); q.blur(); go(x[1]); }
    q.oninput = draw;
    q.onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); pick(0); } else if (e.key === 'Escape') { q.value = ''; draw(); q.blur(); } };
    q.onblur = function () { setTimeout(function () { box.hidden = true; }, 120); };
    q.onfocus = draw;
    document.addEventListener('keydown', function (e) {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || !PAGE || !document.body.contains(q)) return;
      var t = e.target && e.target.tagName; if (t === 'INPUT' || t === 'TEXTAREA' || t === 'SELECT' || (e.target && e.target.isContentEditable)) return;
      e.preventDefault(); q.focus();
    });
  }
  /* Open a section, one of its sub-tabs ('colors'), or a tab inside it ('security/encryption'). */
  function go(target) {
    if (document.querySelector('#ix-dlg.open .ix-brw')) closeDlg();   // (1.87.0) a new address closes Browse Presets first: while it is open, the page's parts are looked up in it
    target = String(target || '').replace(/^#/, ''); var parts = target.split('/'), id = parts[0] || 'general';
    if (id === 'system') id = 'updates';   // the System section of 1.48 is Updates, Health and Changelog again
    if (id === 'changelog') id = 'updates';   // (1.88.0) one page; #changelog/1.80.2 still opens that version
    if (id === 'pages' || id === 'nav') id = 'bar';   // Pages (1.48.5) and the Bar tab (1.78.0): Appearance > Bar and Tabs since 1.87.0
    if (id === 'colors' || id === 'themes') { apJump = id; id = 'look'; }   // (1.87.0) Colors and Presets are part of Style
    if (/^ft-/.test(id)) { ftJump = id.slice(3); id = 'features'; }   // (1.87.0) the page tabs of Features are cards on one page now
    if (id === 'domains') id = 'health';   // Domains and Uptime was removed in 1.78.0
    if (id === 'setup') id = 'general';   // Start Here was removed in 1.78.0
    // (1.70.0) Telegram > Backups is part of Backup & Restore; (1.89.1) Server Check, Cleanup and the files list are parts of the one Health page
    if (id === 'check' || id === 'cleanup' || id === 'files') { parts = ['health', id]; id = 'health'; }
    if ((id === 'telegram' || id === 'remind') && parts[1] === 'backups') { id = 'backup'; parts = ['backup']; }
    if (id === 'telegram' || id === 'remind' || id === 'push') { parts = ['notifications', { setup: 'setup', schedule: 'schedule', messages: 'what', 'instant-replies': 'ask' }[parts[1]]]; id = 'notifications'; }   // (1.89.13) the two pages it was
    if (!PAGE) { location.href = K.ROOT + 'web/settings/#' + target; return; }
    if (!own(SUB_OF, id)) id = 'general';
    if (id === 'backup' && parts[1]) parts[1] = { 'back-up': 'overview', 'export-data': 'export', 'earlier-versions': 'restore' }[parts[1]] || parts[1];   // the tabs of 1.60 and before
    if (parts[1]) TABSEL[id] = parts[1];
    pane(id);
  }
  function sectionOf(id) { return SECTIONS.filter(function (x) { return x[0] === id; })[0]; }
  var curSub = '';
  function pane(id) {
    var sec = SUB_OF[id] || 'general', s = sectionOf(sec);
    var subs = s[4] || [[sec, s[1]]], sub = subs.some(function (t) { return t[0] === id; }) ? id : subs[0][0];
    var tabs = subTabs(subs, sub);
    P().querySelectorAll('[data-sec]').forEach(function (b) { if (b.dataset.sec === sec) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    navGlide();
    P().style.setProperty('--sc', (SEC_TILE[sec] || ['#71717a'])[0]);   // (1.66.1) the section's colour for the tiles on its pages
    curSub = sub; P().setAttribute('data-view', 'detail');
    try { sessionStorage.setItem('ix-sec', sub); if (location.hash !== '#' + sub) history.replaceState(null, '', '#' + sub); } catch (e) {}
    var box = $('#ix-pane'); box.scrollTop = 0; window.scrollTo(0, 0);
    // (1.74.3) one header for every section: its tile, the name, what it is for, and on the right its status (and a next step where there is one)
    box.innerHTML = '<div class="ix-ph" data-sec="' + sec + '"><button type="button" class="ix-back" aria-label="' + tr('Back to All Settings') + '">' + '‹ ' + tr('Settings') + '</button>' +
      '<div class="ix-phr"><span class="ix-pht" aria-hidden="true">' + tileSvg((SEC_TILE[sec] || ['', ''])[1]) + '</span><div class="ix-phx"><h2>' + s[1] + '</h2><p>' + s[3] + '</p></div><div class="ix-phs" id="ix-phs" hidden></div></div>' +
      tabs + '</div><div id="ix-pc" class="ix-anim"></div>';
    box.querySelector('.ix-back').onclick = function () { P().setAttribute('data-view', 'list'); try { history.replaceState(null, '', location.pathname); } catch (e) {} window.scrollTo(0, 0); };
    bindSubTabs(box, subs);
    mountPane(sub); subMark(); markDirty(); paintHead();
  }
  /* The tabs along the top of a section. A tab can hold a few tabs of its own when its third field names a group: each group is
     then one tab, and a group with more than one part gets a small row of its own below.  */
  function grpOf(t) { return t[2] || t[1]; }
  function subTabs(subs, sub) {
    var cur = subs.filter(function (t) { return t[0] === sub; })[0] || subs[0], cg = grpOf(cur), groups = [];
    subs.forEach(function (t) { var g = grpOf(t); if (groups.indexOf(g) < 0) groups.push(g); });
    var first = function (g) { return subs.filter(function (t) { return grpOf(t) === g; })[0][0]; };
    var inG = subs.filter(function (t) { return grpOf(t) === cg; });
    return (groups.length > 1 ? '<div class="ix-subt" role="tablist">' + groups.map(function (g) {
        return '<button type="button" role="tab" data-grp="' + first(g) + '"' + (/^ft-/.test(first(g)) ? ' style="--sc:' + K.pageColor(first(g).slice(3)) + '"' : '') + ' aria-selected="' + (g === cg) + '">' + esc(g) + '</button>'; }).join('') + '<i class="ix-subi"></i></div>' : '') +
      (inG.length > 1 ? '<div class="ix-seg ix-subseg" role="tablist" aria-label="' + esc(cg) + '">' + inG.map(function (t) {
        return '<button type="button" role="tab" data-sub="' + t[0] + '" aria-selected="' + (t[0] === sub) + '">' + esc(t[1]) + '</button>'; }).join('') + '</div>' : '');
  }
  function bindSubTabs(box, subs) {
    box.querySelectorAll('[data-grp]').forEach(function (b) { b.onclick = function () {
      var g = grpOf(subs.filter(function (t) { return t[0] === b.dataset.grp; })[0]), cg = grpOf(subs.filter(function (t) { return t[0] === curSub; })[0] || subs[0]);
      if (g !== cg) pane(b.dataset.grp); }; });
    box.querySelectorAll('[data-sub]').forEach(function (b) { b.onclick = function () { if (b.dataset.sub !== curSub) subPane(b.dataset.sub); }; });
  }
  /* switching a sub-tab keeps the section header and only swaps the content below it */
  function subPane(sub) {
    var box = $('#ix-pane'), pc = box.querySelector('#ix-pc');
    curSub = sub; try { sessionStorage.setItem('ix-sec', sub); history.replaceState(null, '', '#' + sub); } catch (e) {}
    box.querySelectorAll('[data-sub]').forEach(function (b) { b.setAttribute('aria-selected', b.dataset.sub === sub ? 'true' : 'false'); });
    var n = pc.cloneNode(false); pc.replaceWith(n); box.scrollTop = 0;
    mountPane(sub); subMark(); markDirty();
  }
  function subMark() {
    var t = $('#ix-pane .ix-subt'); if (!t) return;
    var on = t.querySelector('[aria-selected="true"]'), i = t.querySelector('.ix-subi');
    if (on && i) { i.style.width = on.offsetWidth + 'px'; i.style.transform = 'translateX(' + on.offsetLeft + 'px)'; }
    if (on) t.scrollLeft = Math.max(0, on.offsetLeft - (t.clientWidth - on.offsetWidth) / 2);   // (1.74.2) on a phone the strip scrolls: the open tab is brought into view
  }
  var boxObs = null;
  var OFFL = function () { return K.offline(); };
  /* (1.86.2) the Security pattern everywhere it fits: each run of cards (between two part headings) becomes one box of rows, with a line
     between them instead of a frame round each. The cards are only moved, so everything keeps working. */
  var BOXIFY = { general: 1, features: 1, logs: 1, logsign: 1, logerr: 1, look: 1, colors: 1, glass: 1 };
  function boxify(root) {
    if (!root) return;
    [root].forEach(function (c) {
      var run = [], flush = function () {
        if (run.length) {
          var b = document.createElement('div'); b.className = 'ix-autob ix-secb ix-boxed'; c.insertBefore(b, run[0]);
          run.forEach(function (k) { if (k.classList.contains('ix-rcl')) { while (k.firstChild) b.appendChild(k.firstChild); k.remove(); } else b.appendChild(k); });   // a list of rows joins the box it follows
        }
        run = [];
      };
      [].slice.call(c.children).forEach(function (k) { if (k.matches('.ix-rc') || (run.length && k.matches('.ix-rcl'))) run.push(k); else flush(); });
      flush();
    });
  }
  function mountPane(sub) {
    var draw = PANE_FN.get(sub); if (typeof draw !== 'function') { sub = 'general'; draw = PANE_FN.get(sub); }   // only a pane of ours runs, whatever the address says
    var pc = $('#ix-pc'); if (boxObs) { boxObs.disconnect(); boxObs = null; }
    var box = BOXIFY[sub];
    if (box) { boxObs = new MutationObserver(function () { boxify(pc); }); boxObs.observe(pc, { childList: true }); }
    draw(pc); if (box) boxify(pc);
  }
  function seg(name, opts, val) {
    return '<div class="ix-seg" data-seg="' + name + '">' + opts.map(function (o) {
      return '<button type="button" data-v="' + o[0] + '" aria-pressed="' + (String(val) === String(o[0])) + '">' + o[1] + '</button>'; }).join('') + '</div>';
  }
  function bindSeg(p, cb) {
    p.querySelectorAll('[data-seg]').forEach(function (g) {
      g.querySelectorAll('button').forEach(function (b) { b.onclick = function () {
        g.querySelectorAll('button').forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
        var had = document.activeElement === b, k = g.dataset.seg, v = b.dataset.v;
        cb(k, v);
        /* (1.86.19) a choice that redraws its part (Second Step) kept no focus: the keyboard landed at the top of the page. Put it back on the same choice. */
        if (had && !b.isConnected) { var n = p.querySelector('[data-seg="' + k + '"] [data-v="' + v + '"]'); if (n) n.focus(); } }; });
      g.onkeydown = function (e) {   // (1.86.19) Left and Right move between the choices, as in any group of options
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        var bs = [].slice.call(g.querySelectorAll('button:not(:disabled)')), i = bs.indexOf(document.activeElement); if (i < 0) return;
        e.preventDefault(); bs[(i + (e.key === 'ArrowRight' ? 1 : bs.length - 1)) % bs.length].focus(); };
    });
  }
  function preview() { K.previewWith(draft); }
  /* Shrinks a picked image to a small PNG so the logo stays light. */
  /* (1.86.19) One short reason when an upload or save fails; since 1.86.20 the shell's, which every page uses (issue #28). */
  function saveFail(j, what) { return K.failWhy(j && j._status, j && j.error, what); }
  function smallImage(file, px, cb) {
    var r = new FileReader();
    r.onload = function () {
      var img = new Image();
      img.onload = function () {
        var k = Math.min(1, px / Math.max(img.width, img.height)), c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        cb(c.toDataURL('image/png'));
      };
      img.onerror = function () { toast("That image can't be read. Pick a PNG, JPG, WebP or GIF.", true); };
      img.src = r.result;
    };
    r.readAsDataURL(file);
  }
