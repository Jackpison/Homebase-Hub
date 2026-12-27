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
  var TZ_OFF = {};   // each zone's offset is worked out once
  function tzAll(cur) {
    var all = []; try { all = Intl.supportedValuesOf('timeZone'); } catch (e) {}
    if (!all.length) all = ['Asia/Kolkata', 'UTC', 'Europe/London', 'Europe/Berlin', 'America/New_York', 'America/Chicago', 'America/Los_Angeles', 'Asia/Dubai', 'Asia/Singapore', 'Asia/Tokyo', 'Australia/Sydney'];
    if (all.indexOf(cur) < 0) all.unshift(cur);
    return all;
  }
  function tzTop(cur) {
    var mine = ''; try { mine = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) {}
    return [cur].concat(mine && mine !== cur ? [mine] : []);   // the saved zone, then this device's own
  }
  function tzOff(z) {
    if (TZ_OFF[z] != null) return TZ_OFF[z];
    var v = ''; try { v = (new Intl.DateTimeFormat('en-US', { timeZone: z, timeZoneName: 'shortOffset' }).formatToParts(new Date()).filter(function (x) { return x.type === 'timeZoneName'; })[0] || {}).value || ''; } catch (e) {}
    TZ_OFF[z] = v; return v;
  }
  function tzOpt(cur, z, label) { return '<option value="' + esc(z) + '"' + (z === cur ? ' selected' : '') + '>' + esc(label || z.replace(/_/g, ' ')) + ' (' + esc(tzOff(z).replace('GMT', 'UTC') || 'UTC') + ')</option>'; }
  /* every time zone the browser knows, the saved one and this device's own first; each with its current offset from UTC.
     (1.82.7) Only the first group is built when Settings opens: the other ~400 zones (each one costs a time formatter) are added by tzMore below. */
  function tzOptions(cur) {
    return '<optgroup label="' + tr('Saved and This Device') + '">' + tzTop(cur).map(function (z) { return tzOpt(cur, z, z === 'Asia/Kolkata' ? 'India Standard Time, IST' : ''); }).join('') + '</optgroup><optgroup label="' + tr('All Time Zones') + '"></optgroup>';
  }
  /* (1.70.0) Overview > Start Here: under Guided Setup, Install on Your Phone and Keyboard Shortcuts (they were in General; they are help, not settings) */
  function helpCards(p) {
    // (1.87.0) five small tiles on Features (the ids stay: links and tests point at them)
    var tipsOff = K.tips.isOff(), hintsOn = K.hints.isOn();
    p.innerHTML = '<div class="ix-htiles">' +
      htile({ id: 'ix-tiph', c: '#f59e0b', ic: ICON.bell, title: tr('First-Use Tips'), desc: tipsOff ? tr('Off. Turn them on and they show again, one at a time, as you visit each page.') : tr('A short note next to a feature the first time you see it, one per visit.'),
        act: '<button type="button" class="ix-btn" id="ix-tipall">' + (tipsOff ? tr('Turn Tips On') : tr('Show All Again')) + '</button>' + (tipsOff ? '' : '<button type="button" class="ix-linkbtn" id="ix-tipoff">' + tr('Turn Off') + '</button>') }) +
      htile({ id: 'ix-hinth', c: '#8b5cf6', cls: 'ix-kbonly', ic: ICON.info, title: tr('Hover Hints'), top: '<input type="checkbox" class="ix-sw" id="ix-hintonoff"' + (hintsOn ? ' checked' : '') + ' aria-label="' + tr('Hover Hints') + '">',
        desc: tr('A short sentence when you point at a setting or a button and wait a moment.'),
        act: '<select class="ix-sel" id="ix-hintdelay" aria-label="' + tr('How fast hints appear') + '"' + (hintsOn ? '' : ' disabled') + '><option value="fast">' + tr('Fast') + '</option><option value="normal">' + tr('Normal') + '</option><option value="slow">' + tr('Slow') + '</option></select>' }) +
      htile({ id: 'ix-keyh', c: '#64748b', cls: 'ix-kbonly', ic: ICON.keyboard, title: tr('Keyboard Shortcuts'), desc: tr('Search, go to a page and edit from the keyboard. Press {key} on any page.', { key: '<kbd>?</kbd>' }),
        act: '<button type="button" class="ix-btn" id="ix-keysb">' + tr('View Shortcuts') + '</button>' }) +
      htile({ id: 'ix-install', c: '#22c55e', ic: ICON.down, title: tr('Install on Your Phone'), desc: tr('Opens like an app, with its own icon.'),
        act: '<button type="button" class="ix-btn pri" id="ix-inst" hidden>' + svg(ICON.down) + tr('Install') + '</button>' +
          '<details class="ix-how"><summary>' + tr('How to Install') + '</summary><div class="ix-steps"><h4>' + tr('iPhone or iPad') + '</h4><p>' + tr('In Safari, tap Share, then Add to Home Screen.') + '</p>' +
          '<h4>' + tr('Android') + '</h4><p>' + tr('In Chrome, open the menu (the three dots), then Install App or Add to Home Screen.') + '</p>' +
          '<h4>' + tr('Computer') + '</h4><p>' + tr('In Chrome or Edge, click the install icon at the right end of the address bar, or open the menu and choose Install.') + '</p></div></details>' }) +
      // (1.72.0) Offline Reading: one switch for this device (the copy stays in this browser only)
      htile({ id: 'ix-offh', c: '#0ea5e9', ic: ICON.box, title: tr('Offline Reading'), top: '<input type="checkbox" class="ix-sw" id="ix-offsw"' + (OFFL().on() ? ' checked' : '') + (OFFL().can() ? '' : ' disabled') + ' aria-label="' + tr('Offline Reading on this device') + '">',
        desc: tr('Home, Links, Info, Cards and Tasks without a connection, read-only, on this device. Log Out deletes the copy.'),
        act: '<small id="ix-offst">' + (OFFL().can() ? tr('Off') : tr('Needs a secure (https) connection.')) + '</small>' }) + '</div>';
    var redo = function () { helpCards(p); };
    p.querySelector('#ix-tipall').onclick = function () { K.tips.reset(); toast(tipsOff ? 'Tips are on.' : 'The tips will show again, one at a time.'); redo(); };
    if (p.querySelector('#ix-tipoff')) p.querySelector('#ix-tipoff').onclick = function () { K.tips.setOff(true); toast('Tips are off.'); redo(); };
    p.querySelector('#ix-hintonoff').onchange = function (e) { K.hints.setOn(e.target.checked); toast(e.target.checked ? 'Hints are on.' : 'Hints are off.'); p.querySelector('#ix-hintdelay').disabled = !e.target.checked; };
    var sel = p.querySelector('#ix-hintdelay'); sel.value = K.hints.delay();
    sel.onchange = function () { K.hints.setDelay(sel.value); toast(sel.value === 'fast' ? 'Hints appear fast.' : sel.value === 'slow' ? 'Hints appear slowly.' : 'Hints appear at normal speed.'); };
    p.querySelector('#ix-keysb').onclick = function () { window.HUB.showKeys(); };
    var offSt = function () {
      var st = p.querySelector('#ix-offst'); if (!st || !OFFL().can()) return;
      if (!OFFL().on()) { st.textContent = tr('Off'); return; }
      OFFL().count().then(function (n) { st.textContent = n ? tr('On: {n} page or file kept on this device.|On: {n} pages and files kept on this device.', { n: n }) : tr('On: pages are kept as you open them.'); });
    };
    p.querySelector('#ix-offsw').onchange = function (e) {
      var on = e.target.checked; e.target.disabled = true;
      OFFL().set(on).then(function (ok) { e.target.disabled = false; if (on && !ok) { e.target.checked = false; OFFL().set(false); toast('This browser cannot keep the site for offline use.'); } else toast(on ? 'Offline Reading is on for this device.' : 'Offline Reading is off; the copy is deleted.'); offSt(); });
    };
    offSt();
    // the Install button shows only when this browser offers it (settings.js keeps the offer: beforeinstallprompt)
    var ib = p.querySelector('#ix-inst');
    var offer = function () { ib.hidden = !window.__hubInstall; };
    offer(); document.addEventListener('hub-install', offer);
    ib.onclick = function () {
      var ev = window.__hubInstall; if (!ev) return;
      window.__hubInstall = null; ib.hidden = true; ev.prompt();
      Promise.resolve(ev.userChoice).then(function (r) { if (r && r.outcome === 'accepted') toast('Installed.'); }, function () {});
    };
  }
  /* (1.80.8) Site at a Glance: read from the overview and the activity list that are already kept (no slow checks) */
  function glance(box) {
    if (!box) return;
    Promise.all([ovGet(), api('activity').catch(function () { return null; })]).then(function (r) {
      var ov = r[0], ac = r[1];
      if (!box.isConnected) return;
      if (!ov || !ov.ok) { box.innerHTML = '<p class="ix-err">' + tr('Could not load.') + '</p>'; return; }
      var login = ac && ac.ok ? (ac.events.filter(function (e) { return e.ev === 'login'; })[0] || null) : null, due = ov.backup.last && ov.backup.every && (Date.now() / 1000 - ov.backup.last) / 86400 >= ov.backup.every;
      var next = ov.protect.next, left = ov.protect.total - ov.protect.on;
      var cards = hCard('Last Backup', ov.backup.last ? esc(ago(ov.backup.last)) : tr('Never'), ov.backup.enc ? tr('Encrypted') : tr('Not encrypted'), !ov.backup.last || due ? 'warn' : 'good', 'backup') +
        hCard('Last Login', login ? esc(ago(login.t)) : tr('None Yet'), login ? esc(login.who || '') + (login.ip ? ' · ' + esc(login.ip) : '') : tr('Logins appear after you log in again'), login ? 'good' : '', 'logsign') +
        hCard('Security', tr('{a} of {b}', { a: ov.protect.on, b: ov.protect.total }), next ? esc(tr('Off: {name}', { name: tr(next.title) })) : left ? tr('{n} to turn on|{n} to turn on', { n: left }) : tr('Everything is on'), left || next ? 'warn' : 'good', 'security') +   // (1.86.0) the Security card names HTTPS while it is off, though it is not counted
        hCard('Version', esc(ov.version), ov.update.newer ? esc(tr('{version} is available', { version: ov.update.newer })) : tr('Up to Date'), ov.update.newer ? 'warn' : 'good', 'updates');
      var told = ov.alerts.map(function (a) { return a.need; }), rest = ov.needs.filter(function (k) { return told.indexOf(k) < 0; }).length;   // (1.89.1) what only Health lists, so General never says "nothing" while Health has something
      var need = ov.alerts.slice(0, 4).concat(rest ? [{ level: 'info', go: 'health', text: tr('Health has {n} thing to fix.|Health has {n} things to fix.', { n: rest }) }] : []).map(function (a) { return '<div class="ix-fix"><span class="ix-fixm ' + (a.level === 'warn' ? 'warn' : 'info') + '" aria-hidden="true">!</span><div class="ix-fixt"><span>' + esc(trm(a.text)) + '</span></div><button type="button" class="ix-btn" data-gl="' + esc(a.go) + '">' + tr('Open') + '</button></div>'; }).join('');
      var recent = ac && ac.ok ? ac.events.slice(0, 3).map(actRow).join('') : '';
      box.innerHTML = '<div class="ix-hcards">' + cards + '</div>' +
        '<div class="ix-sect">' + tr('Needs You') + '</div>' + (need || '<div class="ix-fix good"><span class="ix-fixm good" aria-hidden="true">✓</span><div class="ix-fixt"><span>' + tr('Nothing needs you right now.') + '</span></div></div>') +
        (recent ? '<div class="ix-sect">' + tr('Recent Activity') + '</div><div class="ix-checks">' + recent + '</div><div class="ix-row"><button type="button" class="ix-btn" data-gl="logsign">' + tr('Open Logs') + '</button></div>' : '');
      [].forEach.call(box.querySelectorAll('[data-go],[data-gl]'), function (b) { b.onclick = function () { go(b.dataset.go || b.dataset.gl); }; });
    }, function () { if (box.isConnected) box.innerHTML = '<p class="ix-err">' + tr('Can\'t reach the server.') + '</p>'; });
  }
  /* (1.87.1) General: Your Site (name, logo, time zone with the time there now), then the site at a glance and a few shortcuts */
  function gnZoneName(z) {
    var n = ''; try { n = (new Intl.DateTimeFormat(K.loc || 'en-US', { timeZone: z, timeZoneName: 'long' }).formatToParts(new Date()).filter(function (x) { return x.type === 'timeZoneName'; })[0] || {}).value || ''; } catch (e) {}
    return n && !/^GMT/.test(n) ? n : z.replace(/_/g, ' ').replace(/\//g, ' / ');   // a browser without zone names gives GMT+00:00: show the zone itself
  }
  /* General's At a Glance: a coloured tile with an icon, a status dot, the value big and a line under it */
  var HC_ICON = { 'Last Login': [ICON.out, '#3b82f6'], 'Security': [ICON.shield || ICON.lock, '#22c55e'], 'Version': [ICON.upload, '#14b8a6'], 'Last Backup': [ICON.box, '#f97316'] };
  function hCard(label, val, sub, cls, go) {
    var ic = HC_ICON[label] || [ICON.pulse, '#888'];
    return '<' + (go ? 'button type="button" data-go="' + go + '"' : 'div') + ' class="ix-hc ' + (cls || '') + '"><span class="ix-hc-i" style="background:' + ic[1] + '">' + svg(ic[0]) + '</span>' +
      '<span class="ix-hc-t"' + (go ? ' data-more="' + tr('Open') + ' ›"' : '') + '><small>' + tr(label) + '</small><b>' + val + '</b><span>' + sub + '</span></span><i class="ix-hc-d" aria-hidden="true"></i></' + (go ? 'button' : 'div') + '>';
  }
  /* (1.90.0) each language by its own name; Same as the Browser lets every visitor see their own */
  function langOptions(cur) {
    var own = function (c) { var n = ''; try { n = new Intl.DisplayNames([c], { type: 'language' }).of(c) || ''; } catch (e) {} return n ? n.charAt(0).toLocaleUpperCase(c) + n.slice(1) : c; };
    var opt = function (v, t) { return '<option value="' + v + '"' + (v === cur ? ' selected' : '') + '>' + esc(t) + '</option>'; };
    return opt('en', 'English') + opt('auto', tr('Same as the Browser')) + window.HUB.langs.map(function (c) { return [c, own(c)]; }).sort(function (a, b) { return a[1].localeCompare(b[1]); }).map(function (x) { return opt(x[0], x[1]); }).join('');
  }
  function pGeneral(p) {
    var mine = ''; try { mine = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) {}
    p.innerHTML = '<div class="ix-gng">' +
      '<div class="ix-sect">' + tr('Your Site') + '</div><div class="ix-autob ix-secb">' +
      rowCard({ ic: ICON.tag, k: '#3b82f6', title: tr('Site Name'), desc: tr('Shown in the bar, Telegram messages and backup names.'), act: '<input type="text" id="ix-name" maxlength="30" value="' + esc(draft.siteName) + '" aria-label="' + tr('Site Name') + '">' }) +
      rowCard({ cls: 'ix-gnlogo', ic: ICON.image, k: '#ec4899', title: tr('Site Logo'), desc: tr('Shown in the bar and the browser tab. PNG, JPG, WebP or GIF. You can also drop a picture here.'), act:
        '<span class="ix-logoprev" id="ix-lp">' + (S.logo ? '<img src="' + esc(ROOT + S.logo) + '" alt="">' : '<span>' + esc((S.siteName || 'M').charAt(0).toUpperCase()) + '</span>') + '</span>' +
        '<button type="button" class="ix-btn" id="ix-lu">' + svg(ICON.upload) + tr('Change Logo') + '</button><button type="button" class="ix-btn" id="ix-lx"' + (S.logo ? '' : ' hidden') + '>' + tr('Remove') + '</button>' +
        '<input type="file" id="ix-lf2" accept="image/png,image/jpeg,image/webp,image/gif" hidden>' }) +
      rowCard({ ic: ICON.globe, k: '#f59e0b', title: tr('Time Zone'), desc: tr('Today, due times, backups and Telegram all follow it.'), act: '<select id="ix-tz" class="ix-sel" aria-label="' + tr('Time Zone') + '">' + tzOptions(draft.tz || 'Asia/Kolkata') + '</select>',
        body: '<div class="ix-gnclk"><span class="ix-gnclk-t" id="ix-gnct">--:--</span><span class="ix-gnclk-d"><b id="ix-gncd"></b><small id="ix-gncz"></small></span></div>' +
          (mine ? '<div class="ix-gntz" hidden>' + esc(tr('This device is set to {zone}.', { zone: mine.replace(/_/g, ' ') })) + '<button type="button" class="ix-linkbtn" id="ix-tzme" data-z="' + esc(mine) + '">' + tr('Use This Zone') + '</button></div>' : '') }) +
      rowCard({ ic: ICON.type, k: '#0ea5e9', title: tr('Language'), desc: tr('For the bar, menus, search, login, messages, Home, the pages and Settings. Tools are still in English.'), act: '<select id="ix-lang" class="ix-sel" aria-label="' + tr('Language') + '">' + langOptions(draft.lang || 'en') + '</select>' }) +
      '</div>' +
      '<div class="ix-sect">' + tr('At a Glance') + '</div><div id="ix-gl">' + spinRow(tr('Looking…')) + '</div>' +
      '<div class="ix-sect">' + tr('Shortcuts') + '</div><div class="ix-gnqa">' +
        [['backup', ICON.box, '#f97316', tr('Back Up'), tr('Download or schedule a backup')], ['updates', ICON.up, '#14b8a6', tr('Updates'), tr('Check for a new version')],
         ['security/password', ICON.lock, '#22c55e', tr('Change Password'), tr('The website password')], ['features', ICON.grid, '#8b5cf6', tr('Features'), tr('Turn pages on or off')]].map(function (q) {
          return '<button type="button" class="ix-gnq" data-go="' + q[0] + '"><span class="ix-gnqi ix-ic" style="--tc:' + q[2] + '">' + svg(q[1]) + '</span><span><b>' + q[3] + '</b><small>' + q[4] + '</small></span></button>'; }).join('') +
      '</div></div>';
    [].forEach.call(p.querySelectorAll('.ix-gnq'), function (b) { b.onclick = function () { go(b.dataset.go); }; });
    var nameIn = p.querySelector('#ix-name');
    var pvName = function () {   // the letter that stands in for a logo follows the name as you type
      var n = (nameIn.value || '').trim() || 'M', l = p.querySelector('#ix-lp>span'); if (l) l.textContent = n.charAt(0).toUpperCase();
    };
    var clkT = 0, clock = function () {
      if (!p.isConnected || !p.querySelector('#ix-gnct')) return;
      var z = draft.tz || 'Asia/Kolkata', d = new Date();
      try {
        p.querySelector('#ix-gnct').textContent = new Intl.DateTimeFormat(K.loc || 'en-US', { timeZone: z, hour: 'numeric', minute: '2-digit' }).format(d);
        p.querySelector('#ix-gncd').textContent = new Intl.DateTimeFormat(K.loc || 'en-GB', { timeZone: z, weekday: 'long', day: 'numeric', month: 'long' }).format(d);
      } catch (e) {}
      p.querySelector('#ix-gncz').textContent = gnZoneName(z) + ' · ' + (tzOff(z).replace('GMT', 'UTC') || 'UTC');
      var me = p.querySelector('#ix-tzme'); if (me) me.parentNode.hidden = me.dataset.z === z;
      clearTimeout(clkT); clkT = setTimeout(clock, 1000 * (60 - d.getSeconds()) || 1000);   // once a minute, on the minute (one timer, however often it is redrawn)
    };
    pvName(); clock();
    nameIn.addEventListener('input', pvName);
    var meB = p.querySelector('#ix-tzme');
    if (meB) meB.onclick = function () {
      var z = meB.dataset.z, sel = p.querySelector('#ix-tz');
      if (![].some.call(sel.options, function (o) { return o.value === z; })) sel.insertBefore(new Option(z, z), sel.firstChild);
      sel.value = z; draft.tz = z; clock(); sel.focus();
    };
    p.querySelector('#ix-tz').addEventListener('change', function () { setTimeout(clock, 0); });
    // drop a picture on the Site Logo row: the same path as Change Logo
    var lrow = p.querySelector('.ix-gnlogo');
    lrow.addEventListener('dragover', function (e) { if (e.dataTransfer && [].indexOf.call(e.dataTransfer.types || [], 'Files') >= 0) { e.preventDefault(); lrow.classList.add('drop'); } });
    lrow.addEventListener('dragleave', function () { lrow.classList.remove('drop'); });
    lrow.addEventListener('drop', function (e) {
      e.preventDefault(); lrow.classList.remove('drop');
      var f = e.dataTransfer && e.dataTransfer.files[0]; if (!f) return;
      if (!/^image\/(png|jpeg|webp|gif)$/.test(f.type)) { toast('Use a PNG, JPG, WebP or GIF picture.', true); return; }
      upLogo(f);
    });
    glance(p.querySelector('#ix-gl'));
    var tzSel = p.querySelector('#ix-tz'), tzFilled = false, tzRows = null, tzAt = 0;
    // the long list is added after the page is drawn, 60 zones at a time while the page is idle; touching the list adds the rest at once
    var tzMore = function (all) {
      if (!tzSel.isConnected) return;
      var cur = draft.tz || 'Asia/Kolkata';
      if (!tzRows) { var top = tzTop(cur); tzRows = tzAll(cur).filter(function (z) { return top.indexOf(z) < 0; }); }
      var grp = tzSel.querySelector('optgroup:last-child'), end = all ? tzRows.length : Math.min(tzRows.length, tzAt + 60);
      if (end > tzAt) grp.insertAdjacentHTML('beforeend', tzRows.slice(tzAt, end).map(function (z) { return tzOpt(cur, z); }).join(''));
      tzAt = end; tzFilled = tzAt >= tzRows.length;
      if (!tzFilled) setTimeout(function () { tzMore(false); }, 30);
    };
    var tzFill = function () { if (!tzFilled) tzMore(true); };
    ['focus', 'pointerenter', 'touchstart', 'keydown'].forEach(function (ev) { tzSel.addEventListener(ev, tzFill, { once: true }); });
    if (window.requestIdleCallback) requestIdleCallback(function () { tzMore(false); }, { timeout: 1500 }); else setTimeout(function () { tzMore(false); }, 400);
    tzSel.onchange = function (e) { draft.tz = e.target.value; };
    p.querySelector('#ix-lang').onchange = function (e) { draft.lang = e.target.value; };
    p.querySelector('#ix-name').oninput = function (e) { draft.siteName = e.target.value; };
    p.querySelector('#ix-lu').onclick = function () { p.querySelector('#ix-lf2').click(); };
    function upLogo(f) {
      smallImage(f, 192, function (data) {
        api('logo', { data: data }).then(function (j) {
          if (!j.ok) { toast(saveFail(j, 'The logo was not changed.'), true); return; }
          S.logo = draft.logo = j.state.logo; remember(S); redraw(); applyFavicon(); subPane('general'); toast('Logo updated.');
        }, function () { toast("Can't reach the server. The logo was not changed.", true); });
      });
    }
    p.querySelector('#ix-lf2').onchange = function (e) { var f = e.target.files[0]; if (f) upLogo(f); };
    p.querySelector('#ix-lx').onclick = function () {
      api('logo', { remove: true }).then(function (j) { if (j.ok) { S.logo = draft.logo = ''; remember(S); redraw(); subPane('general'); toast('Logo removed.'); } });
    };
  }
  /* Appearance (1.87.0): Style, Bar and Tabs, Controls and Glass, each with a live preview beside it. Accent Color is on Style, the glass switch on Glass. */
  /* (1.84.8) one row per Look choice: its name and what it changes on the left, a list on the right (the same as the toggle rows elsewhere in Settings) */
  var EG = {   /* the sample in the middle of each row: real controls, so the choice shows at once; the page's own look rules style them */
    btn: '<button type="button" class="ix-btn pri" tabindex="-1">' + tr('Save') + '</button><button type="button" class="ix-btn" tabindex="-1">' + tr('Cancel') + '</button>',
    fx: '<button type="button" class="ix-btn" tabindex="-1">' + tr('Point at me') + '</button>',
    sw: '<input type="checkbox" class="ix-sw" checked tabindex="-1"><input type="checkbox" class="ix-sw" tabindex="-1">',
    fld: '<input type="text" placeholder="' + tr('A text box') + '" tabindex="-1">',
    rng: '<input type="range" min="0" max="100" value="60" style="--p:60%" tabindex="-1">',
    foc: '<button type="button" class="ix-btn ix-eg-foc" tabindex="-1">' + tr('Tab lands here') + '</button>',
    cor: '<span class="ix-eg-box">' + tr('A card') + '</span>',
    den: '<span class="ix-eg-rows"><span class="ix-tg"><span>' + tr('Row one') + '</span></span><span class="ix-tg"><span>' + tr('Row two') + '</span></span></span>',
    mot: '<span class="ix-eg-trk"><span class="ix-eg-dot"></span></span>',
    ico: '<span class="ix-eg-ic"><span class="ix-rt" style="--c:#3b82f6"><svg viewBox="0 0 24 24"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg></span><span class="ix-rt" style="--c:#22c55e"><svg viewBox="0 0 24 24"><path d="M5 12l5 5L20 7"/></svg></span><span class="ix-rt" style="--c:#a855f7"><svg viewBox="0 0 24 24"><path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zM12 7v5l3 2"/></svg></span></span>'
  };
  EG.ics = EG.ico; EG.icw = EG.ico;
  function uiRows(list) {
    return list.map(function (r) {
      return '<div class="ix-tg ix-uir"><span>' + r[1] + '<small>' + r[2] + '</small></span><span class="ix-eg" aria-hidden="true">' + (EG[r[0]] || '') + '</span><select class="ix-sel" data-ui="' + r[0] + '" aria-label="' + r[1] + '">' + r[3].map(function (o) {
        return '<option value="' + o[0] + '"' + (((draft.ui || {})[r[0]] | 0) === (o[0] | 0) ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select></div>'; }).join('');
  }
  /* (1.87.0) Appearance in four tabs: Style (mode, accent, presets and colors), Bar and Tabs, Controls, and Glass. A live preview sits beside the
     choices on every tab: it stays in view on a computer and is a strip at the top on a phone. Changes show at once; Save Settings keeps them. */
  var apJump = '';   // set by go() for an old address: #colors opens Style at Fine-Tune Colors, #themes opens Browse Presets
  function curMode() { return colorMode || (document.documentElement.dataset.theme === 'light' ? 'light' : 'dark'); }
  function colorsDraft() {
    var cur = draft.colors = draft.colors || {};
    ['dark', 'light', 'pg'].forEach(function (m) { if (!cur[m] || Array.isArray(cur[m])) cur[m] = {}; });   // PHP sends an empty set as []
    PG_APPS.forEach(function (a) { if (!cur.pg[a[0]] || Array.isArray(cur.pg[a[0]])) cur.pg[a[0]] = {}; });
    return cur;
  }
  function keepY(p, fn) { var pn = p.closest('.ix-pane'), y = pn ? pn.scrollTop : 0; fn(); if (pn) pn.scrollTop = y; }
  /* the preview: a small page made of the real controls, so the page's own look rules draw them the way your choices do */
  function livePv() {
    return '<div class="ix-apvh"><b>' + tr('Live Preview') + '</b>' + seg('pvmode', [['dark', tr('Dark')], ['light', tr('Light')]], curMode()) + '</div>' +
      '<div class="ix-apvs" inert>' +
        '<div class="ix-apvb"><i></i><span>' + tr('Links') + '</span><span class="on">' + tr('Info') + '</span><span>' + tr('Cards') + '</span><span>' + tr('Tasks') + '</span></div>' +
        '<div class="ix-apvc"><b>' + tr('Groceries') + '</b><small>' + tr('Milk, bread and eggs') + '</small><div class="ix-apvr"><button type="button" class="ix-btn pri">' + tr('Save') + '</button><button type="button" class="ix-btn">' + tr('Cancel') + '</button><input type="checkbox" class="ix-sw" checked aria-label="' + tr('Sample switch') + '"></div></div>' +
        '<div class="ix-apvr"><input type="text" placeholder="' + tr('A text box') + '" aria-label="' + tr('Sample text box') + '"><select class="ix-sel" aria-label="' + tr('Sample list') + '"><option>' + tr('A list') + '</option></select></div>' +
        '<div class="ix-apvr ix-apvx"><button type="button" class="fbtn" aria-pressed="true">' + tr('All') + '</button><button type="button" class="fbtn" aria-pressed="false">' + tr('Today') + '</button>' + EG.ico + '</div>' +
        '<div class="ix-apvr ix-apvx"><input type="range" min="0" max="100" value="60" style="--p:60%" aria-label="' + tr('Sample slider') + '"><button type="button" class="ix-btn ix-eg-foc">' + tr('Focus') + '</button></div>' +
      '</div><p class="ix-note">' + tr('Nothing is kept until you press Save Settings.') + '</p>';
  }
  /* a tab of Appearance: its choices, and the preview beside them (Glass brings its own); returns the part that holds the choices */
  function apFrame(p, main, redraw, side) {
    p.innerHTML = '<div class="ix-apg"><div class="ix-apm">' + main + '</div><aside class="ix-apv" aria-label="' + tr('Live Preview') + '">' + (side || livePv()) + '</aside></div>';
    bindSeg(p.querySelector('.ix-apv'), function (k, v) { colorMode = v; K.previewTheme(v); if (redraw) keepY(p, redraw); });
    return p.querySelector('.ix-apm');
  }
  /* Style: the look as a whole. Mode, accent, a preset and your own presets first; the single colors under Fine-Tune Colors, each group behind Edit. */
  var PICKS = { dark: ['AMOLED', 'Midnight', 'Dracula', 'Nord', 'Tokyo Night', 'Catppuccin Mocha', 'Gruvbox', 'Rosé Pine'] };
  var colOpen = {}, mixOn = null, mpOpen = false;   // the color groups opened with Edit; the Surprise Me mix that is on; the Save This Look form
  function presetSame(a, b) {
    var ka = Object.keys(a).filter(function (k) { return a[k]; }).sort(), kb = Object.keys(b).filter(function (k) { return b[k]; }).sort();
    return ka.join() === kb.join() && ka.every(function (k) { return String(a[k]).toLowerCase() === String(b[k]).toLowerCase(); });
  }
  function presetIsOn(pr, set) { return presetSame(pr.c, set) && (!presetAccent || !pr.a || pr.a === draft.accent); }
  function presetCard(pr, i, def, on) {
    var c = Object.assign({}, def, pr.c), acc = presetAccent && pr.a ? pr.a : (draft.accent || S.accent || '#ffc21a');
    return '<button type="button" class="ix-preset" data-pre="' + i + '" data-g="' + pr.g + '" data-name="' + esc(pr.n.toLowerCase()) + '" aria-pressed="' + on + '" title="' + esc(pr.n) + (pr.a ? ' (' + pr.a + ')' : '') + '">' +
      miniPage(c, acc) + '<span class="ix-pn">' + esc(pr.n) + '</span><small class="ix-pgl">' + esc((PRESET_GROUPS.filter(function (g) { return g[0] === pr.g; })[0] || ['', ''])[1]) + '</small></button>';
  }
  function usePreset(m, pr) { colorsDraft()[m] = JSON.parse(JSON.stringify(pr.c)); if (presetAccent && pr.a) draft.accent = pr.a; mixOn = null; preview(); }
  function crow(label, val, shown, attrs) {
    val = /^#[0-9a-f]{6}$/i.test(String(val || '')) ? String(val) : ''; shown = /^#[0-9a-f]{6}$/i.test(String(shown || '')) ? String(shown) : '#000000';   // only a real colour code reaches the page
    return '<div class="ix-cr"><span>' + esc(label) + '</span><input type="color" ' + attrs + ' value="' + esc(shown) + '" aria-label="' + esc(label) + '">' +
      '<input type="text" class="ix-hex" maxlength="7" placeholder="' + esc(shown) + '" value="' + esc(val) + '" spellcheck="false" aria-label="' + esc(tr('{name}, hex code', { name: label })) + '">' +
      '<button type="button" class="ix-ib ix-crx" title="' + tr('Back to the Default') + '"' + (val ? '' : ' hidden') + ' aria-label="' + esc(tr('Reset {name}', { name: label })) + '">↺</button></div>';
  }
  function pStyle(p) {
    var cur = colorsDraft(), m = curMode(); colorMode = m;
    var set = cur[m], def = COLOR_DEFAULT[m], list = presetList(m), redraw = function () { pStyle(p); };
    var current = list.filter(function (pr) { return presetIsOn(pr, set); })[0];
    var mixed = !current && mixOn && mixOn.m === m && presetSame(mixOn.c, set);
    var names = PICKS[m] || list.filter(function (pr) { return pr.g !== 'mine'; }).slice(0, 8).map(function (pr) { return pr.n; });
    var picks = list.filter(function (pr) { return pr.g === 'mine'; }).slice(-3).concat(names.map(function (n) { return list.filter(function (pr) { return pr.n === n && pr.g !== 'mine'; })[0]; }).filter(Boolean));
    if (current && picks.indexOf(current) < 0) picks.unshift(current);
    picks = picks.slice(0, 8);
    var now = current ? esc(tr('Now: {name}.', { name: current.n })) : mixed ? esc(tr('Now: {name}.', { name: mixOn.n })) : Object.keys(set).length ? tr('Now: your own mix.') : tr('Now: the built-in colors.');
    var nMine = (S.myPresets || []).length;
    var anyPg = PG_APPS.some(function (a) { return cur.pg[a[0]][m]; }) || Object.keys(draft.accentPg || {}).length > 0;
    var pgs = [['home', tr('Start Page')]].concat(PG_APPS.map(function (x) { return [x[0], tr(x[1])]; }));
    var own = function (id) { return !!((cur.pg[id] && cur.pg[id][m]) || (draft.accentPg || {})[id]); };
    if (!pgs.some(function (a) { return a[0] === pgSel; })) pgSel = 'home';
    var pgBg = pgSel === 'home' ? '' : cur.pg[pgSel][m], pgAc = (draft.accentPg || {})[pgSel];
    var dots = function (keys) { return '<span class="ix-cdots" aria-hidden="true">' + keys.map(function (k) { return '<i data-k="' + k[0] + '" style="background:' + esc(set[k[0]] || def[k[0]]) + '"></i>'; }).join('') + '</span>'; };
    var edit = function (k, label) { return '<button type="button" class="ix-btn" data-cedit="' + k + '" aria-expanded="' + !!colOpen[k] + '">' + (colOpen[k] ? tr('Done') : label) + '</button>'; };
    var dk = m === 'dark';
    var a = apFrame(p, '<div class="ix-sect">' + tr('Your Look') + '</div><div class="ix-autob ix-secb">' +
      rowCard({ ic: ICON.contrast, k: '#6366f1', title: tr('Mode'), desc: tr('Dark or light for everyone. The sun/moon button in the bar changes it for you.'), act: seg('theme', [['auto', tr('Follow Device')], ['dark', tr('Dark')], ['light', tr('Light')]], draft.theme) }) +
      accentHtml() +
      rowCard({ cls: 'ix-prow', ic: ICON.sparkle, k: '#f59e0b', title: tr('Preset'), desc: now,
        act: '<button type="button" class="ix-btn" id="ix-sura">' + svg(ICON.sparkle) + tr('Surprise Me') + '</button><button type="button" class="ix-btn pri" id="ix-pbrowse">' + tr('Browse All {n}|Browse All {n}', { n: list.length }) + '</button>',
        body: (mixed ? '<div class="ix-mixr"><span>' + esc(tr('{name} is a mix made just now, not one of the presets.', { name: mixOn.n })) + '</span><button type="button" class="ix-btn" id="ix-surs">' + tr('Save to My Presets') + '</button></div>' : '') + '<div class="ix-picks">' + picks.map(function (pr) { return presetCard(pr, list.indexOf(pr), def, pr === current); }).join('') + '</div>' }) +
      rowCard({ cls: 'ix-mpbox', ic: ICON.layers, k: '#8b5cf6', title: tr('My Presets'), desc: nMine ? tr('{n} saved. Save the look you have now as one more.|{n} saved. Save the look you have now as one more.', { n: nMine }) : tr('Save the look you have now to use again later.'),
        act: '<button type="button" class="ix-btn" id="ix-mpopen" aria-expanded="' + mpOpen + '">' + tr('Save This Look') + '</button>',
        body: '<div class="ix-row ix-mpform"' + (mpOpen ? '' : ' hidden') + '><input type="text" id="ix-mpn" maxlength="30" placeholder="' + tr('Name This Look') + '" aria-label="' + tr('Name for this look') + '"><button type="button" class="ix-btn pri" id="ix-mps">' + tr('Save') + '</button><button type="button" class="ix-btn" id="ix-mpc">' + tr('Cancel') + '</button></div>' +
          (S.myPresets || []).map(function (mp, i) { return '<div class="ix-dev"><span class="ix-dev-i" style="background:' + esc(mp.a || '#888') + '"></span><div class="ix-dev-b"><b>' + esc(mp.n) + '</b></div><button type="button" class="ix-btn danger" data-mpd="' + i + '">' + tr('Delete') + '</button></div>'; }).join('') +
          '<div class="ix-row ix-mpio"><button type="button" class="ix-btn" id="ix-mpx">' + svg(ICON.down) + tr('Export') + '</button><label class="ix-btn" for="ix-mpf">' + svg(ICON.upload) + tr('Import') + '</label><input type="file" id="ix-mpf" accept=".json,application/json" hidden><span class="ix-note">' + tr('A file with your presets, to keep or to open on another site.') + '</span></div>' +
          '<p class="ix-err" id="ix-mpe"></p>' }) + '</div>' +
      '<div class="ix-sect" id="ix-colors">' + tr('Fine-Tune Colors') + '<span class="ix-secp ix-pill">' + tr(dk ? 'Dark Mode' : 'Light Mode') + '</span></div>' +
      '<p class="ix-sectd">' + tr(dk ? 'These change dark mode, the one in the preview. Switch the preview to change the other.' : 'These change light mode, the one in the preview. Switch the preview to change the other.') + '</p><div class="ix-autob ix-secb">' +
      COLOR_GROUPS.map(function (g, gi) {
        return rowCard({ cls: 'ix-cgr', ic: g[3], k: g[4], title: g[0], desc: g[1], act: dots(g[2]) + edit(gi, tr('Edit')), hide: !colOpen[gi],
          body: '<div class="ix-cgrp">' + g[2].map(function (k) { return crow(k[1], set[k[0]], set[k[0]] || def[k[0]], 'data-k="' + k[0] + '"'); }).join('') + '</div>' });
      }).join('') +
      rowCard({ ic: ICON.layout, k: '#14b8a6', title: tr('Different Colors per Page'), act: edit('pg', tr('Choose Pages')), hide: !colOpen.pg,
        desc: (anyPg ? tr('Some pages have colors of their own; the dot marks them.') : tr('Off: every page uses the colors above.')) + ' ' + tr('A tab\'s own color is under the pencil on that tab.'),
        body: '<div class="ix-cgrp ix-pgc" id="ix-pgc">' + seg('pgsel', pgs.map(function (x) { return [x[0], esc(x[1]) + (own(x[0]) ? '<i class="ix-pgdot" aria-label="' + tr('has its own colors') + '"></i>' : '')]; }), pgSel) +
          '<div class="ix-pgrows">' + (pgSel === 'home' ? '' : crow(tr('Background'), pgBg, pgBg || set.bg || def.bg, 'data-pg="' + pgSel + '"')) + crow(tr('Accent'), pgAc, pgAc || draft.accent || '#ffc21a', 'data-ap="' + pgSel + '"') + '</div></div>' }) +
      rowCard({ ic: ICON.reset, k: '#64748b', title: tr('Start Over'), desc: tr(dk ? 'Back to the built-in dark colors, on every page.' : 'Back to the built-in light colors, on every page.'), act: '<button type="button" class="ix-btn" id="ix-cres">' + tr(dk ? 'Reset Dark Mode' : 'Reset Light Mode') + '</button>' }) + '</div>', redraw);
    bindSeg(a, function (k, v) {
      if (k === 'theme') { draft.theme = v; colorMode = ''; K.previewTheme(v); keepY(p, redraw); }
      else if (k === 'pgsel') { pgSel = v; keepY(p, redraw); }
    });
    bindAccent(a);
    a.querySelectorAll('[data-cedit]').forEach(function (b) {
      var x = b.closest('.ix-rc').querySelector('.ix-rc-x'), k = b.dataset.cedit, label = k === 'pg' ? tr('Choose Pages') : tr('Edit');
      b.onclick = function () {
        colOpen[k] = !colOpen[k]; x.hidden = !colOpen[k]; b.textContent = colOpen[k] ? tr('Done') : label; b.setAttribute('aria-expanded', String(colOpen[k]));
        if (colOpen[k]) { var f = x.querySelector('.ix-hex, button'); if (f) f.focus(); }
      };
      x.addEventListener('keydown', function (e) { if (e.key === 'Escape' && colOpen[k]) { e.preventDefault(); e.stopPropagation(); b.click(); b.focus(); } });
    });
    a.querySelectorAll('.ix-cr').forEach(function (r) {
      var sw = r.querySelector('input[type=color]'), tx = r.querySelector('.ix-hex'), x = r.querySelector('.ix-crx');
      var put = function (v) {
        if (sw.dataset.ap) { draft.accentPg = draft.accentPg || {}; if (v) draft.accentPg[sw.dataset.ap] = v; else delete draft.accentPg[sw.dataset.ap]; }
        else if (sw.dataset.pg) { if (v) cur.pg[sw.dataset.pg][m] = v; else delete cur.pg[sw.dataset.pg][m]; }
        else { if (v) set[sw.dataset.k] = v; else delete set[sw.dataset.k]; var dt = a.querySelector('.ix-cdots [data-k="' + sw.dataset.k + '"]'); if (dt) dt.style.background = v || def[sw.dataset.k]; }
        x.hidden = !v; preview();
        if (sw.dataset.pg || sw.dataset.ap) { var d = a.querySelector('[data-seg=pgsel] [aria-pressed=true]'); if (d) { var had = d.querySelector('.ix-pgdot'), id = sw.dataset.pg || sw.dataset.ap; if (own(id) && !had) d.insertAdjacentHTML('beforeend', '<i class="ix-pgdot" aria-label="' + tr('has its own colors') + '"></i>'); else if (!own(id) && had) had.remove(); } }
      };
      bindHex(sw, tx, put, true);
      x.onclick = function () { tx.value = ''; sw.value = tx.placeholder; put(''); };
    });
    a.querySelector('#ix-cres').onclick = function () { cur[m] = {}; PG_APPS.forEach(function (x) { delete cur.pg[x[0]][m]; }); mixOn = null; preview(); keepY(p, redraw); };
    a.querySelectorAll('.ix-picks [data-pre]').forEach(function (b) { b.onclick = function () { usePreset(m, list[+b.dataset.pre]); keepY(p, redraw); }; });
    a.querySelector('#ix-pbrowse').onclick = function () { browsePresets(m, function () { keepY(p, redraw); }); };
    /* Surprise Me: a new colour mix for this mode, on at once (Save Settings keeps it); pressed again, another one */
    a.querySelector('#ix-sura').onclick = function () {
      var mx = mixColors(m); if (!mx) return;
      var c = JSON.parse(JSON.stringify(mx.c)); delete c.accent; cur[m] = c; draft.accent = mx.a; mixOn = { m: m, n: mx.n, c: c, a: mx.a };
      preview(); keepY(p, redraw); var nb = p.querySelector('#ix-sura'); if (nb) nb.focus();
      toast('"' + mx.n + '" is on. Save Settings keeps it.');
    };
    var mpe = a.querySelector('#ix-mpe'), again = function () { keepY(p, redraw); };
    if (a.querySelector('#ix-surs')) a.querySelector('#ix-surs').onclick = function () {
      var mine = (S.myPresets || []).filter(function (x) { return x.n !== mixOn.n; });
      mine.push({ n: mixOn.n, a: mixOn.a, dark: JSON.parse(JSON.stringify(cur.dark || {})), light: JSON.parse(JSON.stringify(cur.light || {})) });
      saveMine(mine.slice(-40)).then(function () { toast('Saved as "' + mixOn.n + '" in My Presets.'); mixOn = null; again(); }, function (e) { mpe.textContent = trm(e.message); });
    };
    /* My Presets: Save This Look opens its name box in place (Escape or Cancel closes it) */
    var form = a.querySelector('.ix-mpform'), opener = a.querySelector('#ix-mpopen');
    var showForm = function (on) { mpOpen = on; form.hidden = !on; opener.setAttribute('aria-expanded', String(on)); if (on) a.querySelector('#ix-mpn').focus(); else opener.focus(); };
    opener.onclick = function () { showForm(!mpOpen); };
    a.querySelector('#ix-mpc').onclick = function () { showForm(false); };
    form.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); showForm(false); } else if (e.key === 'Enter' && e.target.id === 'ix-mpn') { e.preventDefault(); a.querySelector('#ix-mps').click(); } });
    a.querySelector('#ix-mps').onclick = function () {
      var name = a.querySelector('#ix-mpn').value.trim(); if (!name) { mpe.textContent = tr('Give this look a name first.'); return; }
      var mine = (S.myPresets || []).filter(function (x) { return x.n !== name; });
      mine.push({ n: name, a: draft.accent || '', dark: JSON.parse(JSON.stringify(cur.dark || {})), light: JSON.parse(JSON.stringify(cur.light || {})) });
      saveMine(mine.slice(-40)).then(function () { toast('Saved as "' + name + '".'); mpOpen = false; again(); }, function (e) { mpe.textContent = trm(e.message); });
    };
    a.querySelectorAll('[data-mpd]').forEach(function (b) { b.onclick = function () {
      var was = (S.myPresets || []).slice();
      saveMine(was.filter(function (x, i) { return i !== +b.dataset.mpd; })).then(function () { again(); HUB.undo('Preset deleted: ' + was[+b.dataset.mpd].n, function () { saveMine(was).then(again, function (e) { toast(e.message, true); }); }); }, function (e) { mpe.textContent = trm(e.message); }); }; });
    a.querySelector('#ix-mpx').onclick = function () {
      if (!(S.myPresets || []).length) { mpe.textContent = tr('You have no presets of your own to export yet.'); return; }
      download('my-presets-' + new Date().toISOString().slice(0, 10) + '.json', 'application/json', JSON.stringify({ type: 'site-presets', version: 1, presets: S.myPresets }, null, 2)); mpe.textContent = '';
    };
    a.querySelector('#ix-mpf').onchange = function (e) {
      var f = e.target.files && e.target.files[0]; e.target.value = ''; if (!f) return;
      if (f.size > 400000) { mpe.textContent = tr('That file is too big to be a preset file.'); return; }
      var rd = new FileReader();
      rd.onload = function () {
        var j; try { j = JSON.parse(String(rd.result)); } catch (x) { mpe.textContent = tr('That is not a preset file (it could not be read).'); return; }
        var lst = Array.isArray(j) ? j : j && j.presets; if (!Array.isArray(lst)) { mpe.textContent = tr('That is not a preset file (no presets in it).'); return; }
        var mine = (S.myPresets || []).slice(), added = 0, hex = /^#[0-9a-f]{6}$/i;
        lst.forEach(function (x) {
          if (!x || typeof x.n !== 'string' || !x.n.trim()) return;
          var e2 = { n: x.n.trim().slice(0, 30), a: hex.test(x.a || '') ? x.a : '', dark: {}, light: {} };
          ['dark', 'light'].forEach(function (md) { Object.keys(x[md] || {}).forEach(function (k) { if (COLOR_KEYS.some(function (c) { return c[0] === k; }) && hex.test(x[md][k])) e2[md][k] = x[md][k]; }); });
          mine = mine.filter(function (y) { return y.n !== e2.n; }); mine.push(e2); added++;
        });
        if (!added) { mpe.textContent = tr('No usable presets were found in that file.'); return; }
        saveMine(mine.slice(-40)).then(function () { toast('Imported ' + added + (added === 1 ? ' preset.' : ' presets.')); again(); }, function (e3) { mpe.textContent = trm(e3.message); });
      };
      rd.readAsText(f);
    };
    var jump = apJump; apJump = '';
    if (jump === 'colors') { var cs = a.querySelector('#ix-colors'); if (cs) cs.scrollIntoView({ block: 'start' }); }
    else if (jump === 'themes') browsePresets(m, function () { keepY(p, redraw); });
  }
  /* Browse All: every preset of this mode in a window, with the search, the groups (remembered) and the accent switch. One click tries a preset on the whole site. */
  function browsePresets(m, done) {
    var list = presetList(m), def = COLOR_DEFAULT[m];
    var groups = PRESET_GROUPS.filter(function (g) { return list.some(function (pr) { return pr.g === g[0]; }); });
    var grp = presetGroup !== 'all' && groups.some(function (g) { return g[0] === presetGroup; }) ? presetGroup : 'all';
    var cards = function () { var set = colorsDraft()[m];
      return groups.map(function (g) { return '<span class="ix-psep" data-g="' + g[0] + '">' + g[1] + '</span>' + list.filter(function (pr) { return pr.g === g[0]; }).map(function (pr) { return presetCard(pr, list.indexOf(pr), def, presetIsOn(pr, set)); }).join(''); }).join(''); };
    openDlg('<div class="ix-brw"><div class="ix-brwh"><h2>' + tr(m === 'dark' ? 'Presets for Dark Mode' : 'Presets for Light Mode') + '</h2><button type="button" class="ix-ib ix-brwx" data-ix="close" aria-label="' + tr('Close') + '">×</button>' +
      '<div class="ix-ptools"><input type="search" id="ix-psearch" class="ix-psearch" placeholder="' + tr('Search {n} Presets|Search {n} Presets', { n: list.length }) + '" aria-label="' + tr('Search Presets') + '" autocomplete="off" spellcheck="false" autofocus>' +
        '<label class="ix-tg ix-pacl"><span>' + tr('Use Each Preset\'s Accent') + '</span><input type="checkbox" class="ix-sw" id="ix-pacc"' + (presetAccent ? ' checked' : '') + '></label></div>' +
      '<div class="ix-pfilt" role="group" aria-label="' + tr('Preset Groups') + '"><button type="button" data-pg-f="all" aria-pressed="' + (grp === 'all') + '">' + tr('All') + ' <small>' + list.length + '</small></button>' +
        groups.map(function (g) { var n = list.filter(function (pr) { return pr.g === g[0]; }).length; return '<button type="button" data-pg-f="' + g[0] + '" aria-pressed="' + (grp === g[0]) + '">' + g[1] + ' <small>' + n + '</small></button>'; }).join('') + '</div></div>' +
      '<div class="ix-brwb"><div class="ix-pcount" id="ix-pcount" aria-live="polite"></div><div class="ix-presets" id="ix-pgrid" data-grp="' + grp + '">' + cards() + '</div>' +
        '<p class="ix-note ix-pnone" id="ix-pnone" hidden>' + tr('No preset matches that name. Try a color or a style, like "blue", "mint" or "terminal".') + '</p></div>' +
      '<div class="ix-brwf"><span class="ix-note">' + tr('A click tries a preset on the whole site. Save Settings keeps it.') + '</span><button type="button" class="ix-btn pri" data-ix="close">' + tr('Done') + '</button></div></div>', true);
    var dl = D(), grid = dl.querySelector('#ix-pgrid'), search = dl.querySelector('#ix-psearch');
    function applyFilter() {
      var t = search.value.trim().toLowerCase(), g = grid.dataset.grp, shown = 0, all = grid.querySelectorAll('.ix-preset');
      all.forEach(function (c) { var hide = t ? c.dataset.name.indexOf(t) < 0 : (g !== 'all' && c.dataset.g !== g); c.hidden = hide; if (!hide) shown++; });
      grid.querySelectorAll('.ix-psep').forEach(function (sp) { sp.hidden = !!t || g !== 'all'; });
      dl.querySelector('#ix-pcount').textContent = t ? tr('{a} of {b} match', { a: shown, b: all.length }) : g === 'all' ? tr('{n} preset|{n} presets', { n: all.length }) : tr('{n} in this group|{n} in this group', { n: shown });
      dl.querySelector('#ix-pnone').hidden = shown > 0;
    }
    function bindCards() {
      grid.querySelectorAll('[data-pre]').forEach(function (b) { b.onclick = function () {
        usePreset(m, list[+b.dataset.pre]);
        grid.querySelectorAll('[data-pre]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
        done();
      }; });
    }
    search.oninput = applyFilter;
    dl.querySelector('#ix-pacc').onchange = function (e) { presetAccent = e.target.checked; lsSet('ix-pacc', presetAccent ? '1' : '0'); grid.innerHTML = cards(); bindCards(); applyFilter(); done(); };
    dl.querySelectorAll('[data-pg-f]').forEach(function (b) { b.onclick = function () {
      presetGroup = b.dataset.pgF; lsSet('ix-pgroup', presetGroup); grid.dataset.grp = presetGroup; search.value = '';
      dl.querySelectorAll('[data-pg-f]').forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); }); applyFilter();
    }; });
    bindCards(); applyFilter();
    var on = grid.querySelector('[aria-pressed="true"]'); if (on && !search.value) setTimeout(function () { on.scrollIntoView({ block: 'nearest' }); }, 60);
  }
  /* Controls: the font and text sizes, then how buttons, fields, icons and corners look on every page */
  function pControls(p) {
    var a = apFrame(p, '<div class="ix-sect">' + tr('Text') + '</div><div class="ix-autob ix-secb">' +
      rowCard({ ic: ICON.font, k: '#3b82f6', title: tr('Font'), desc: tr('One font for every page.'), act: '<select id="ix-font" class="ix-sel" aria-label="' + tr('Font') + '">' +
        FONTS.map(function (f) { return '<option value="' + f[0] + '"' + (draft.font === f[0] || (!draft.font && f[0] === 'default') ? ' selected' : '') + '>' + esc(tr(f[1])) + '</option>'; }).join('') + '</select>' +
      '<input type="text" id="ix-fontc" maxlength="40" placeholder="' + tr('Font name, like Calibri') + '" value="' + esc(draft.fontCustom || '') + '" aria-label="' + tr('Font Name') + '"' + (draft.font === 'custom' ? '' : ' hidden') + '>' }) +
      rowCard({ ic: ICON.textsize, k: '#06b6d4', title: tr('Text Sizes'), desc: tr('Bigger or smaller text on Info and Cards. Links has its own, in Links Settings.'),
        act: '<button type="button" class="ix-btn" data-ts="info">' + svg(ICON.type) + tr('Info Text Sizes') + '</button><button type="button" class="ix-btn" data-ts="cards">' + svg(ICON.type) + tr('Cards Text Sizes') + '</button>' }) + '</div>' +
      '<div class="ix-sect">' + tr('Buttons and Fields') + '</div><div class="ix-autob ix-secb">' + rowCard({ ic: ICON.sliders, k: '#f97316', title: tr('Buttons and Controls'), desc: tr('How controls look on every page. Classic is the usual look.'), body: uiRows([
        ['btn', tr('Buttons'), tr('Their shape and fill'), [['0', tr('Classic')], ['1', tr('Square')], ['2', tr('Pill')], ['3', tr('Outline')], ['4', tr('Solid')]]],
        ['fx', tr('Effects'), tr('The glow when you point at a button'), [['0', tr('Normal')], ['1', tr('Off')], ['2', tr('Subtle')], ['3', tr('Rich')], ['4', tr('Glow')]]],
        ['sw', tr('Switches'), tr('The on and off switches'), [['0', tr('Classic')], ['1', tr('Small')], ['2', tr('Square')], ['3', tr('Outline')], ['4', tr('Big')]]],
        ['fld', tr('Fields'), tr('Text boxes and lists in Settings and windows'), [['0', tr('Classic')], ['1', tr('Outline')], ['2', tr('Filled')], ['3', tr('Underline')], ['4', tr('Pill')]]],
        ['rng', tr('Sliders'), tr('The track and the handle'), [['0', tr('Classic')], ['1', tr('Thin')], ['2', tr('Chunky')], ['3', tr('Square')], ['4', tr('Glow')]]],
        ['foc', tr('Focus Ring'), tr('The outline that follows the keyboard'), [['0', tr('Classic')], ['1', tr('Thin')], ['2', tr('Bold')], ['3', tr('Glow')], ['4', tr('Double')]]]]) }) + '</div>' +
      // (1.84.14) one icon look for every page: the tiles on the page tabs, the Settings menu and cards, and every settings window
      '<div class="ix-sect">' + tr('Icons and Shape') + '</div><div class="ix-autob ix-secb">' + rowCard({ ic: ICON.grid, k: '#a855f7', title: tr('Icons'), desc: tr('The icon tiles on the page tabs, in Settings, in every settings window, in Tools and in Files.'), body: uiRows([
        ['ico', tr('Tile'), tr('What is behind each icon'), [['0', tr('Color')], ['1', tr('Soft')], ['2', tr('Outline')], ['3', tr('One Color')], ['4', tr('No Tile')], ['5', 'iPhone'], ['6', tr('Android')], ['7', tr('Glass')], ['8', tr('Neon')]]],
        ['ics', tr('Shape'), tr('The shape of the tile'), [['0', tr('Rounded')], ['1', tr('Circle')], ['2', tr('Square')]]],
        ['icw', tr('Line'), tr('How thick the icons are drawn'), [['0', tr('Classic')], ['1', tr('Thin')], ['2', tr('Bold')]]]]) }) +
      rowCard({ ic: ICON.shapes, k: '#22c55e', title: tr('Shape, Spacing and Motion'), desc: tr('Roundness, room and motion on every page.'), body: uiRows([
        ['cor', tr('Corners'), tr('Windows, cards and fields'), [['0', tr('Classic')], ['1', tr('Sharp')], ['2', tr('Rounder')], ['3', tr('Roundest')]]],
        ['den', tr('Spacing'), tr('The room between rows in Settings and windows'), [['0', tr('Classic')], ['1', tr('Compact')], ['2', tr('Roomy')]]],
        ['mot', tr('Motion'), tr('Animations on every page'), [['0', tr('Follow Device')], ['1', tr('Always Reduce')]]]]) }) + '</div>');
    a.querySelectorAll('select[data-ui]').forEach(function (sel) { sel.onchange = function () { draft.ui = draft.ui || {}; draft.ui[sel.dataset.ui] = sel.value | 0; preview(); }; });   // (1.84.8) the Look choices are lists, like Font
    a.querySelector('#ix-font').onchange = function (e) { draft.font = e.target.value; a.querySelector('#ix-fontc').hidden = draft.font !== 'custom'; if (draft.font === 'custom') a.querySelector('#ix-fontc').focus(); preview(); };
    a.querySelector('#ix-fontc').oninput = function (e) { draft.fontCustom = e.target.value; preview(); };
    a.querySelectorAll('[data-ts]').forEach(function (b) { b.onclick = function () { textSizes(b.dataset.ts); }; });
  }
  /* Bar and Tabs: where the bar sits and how it acts, then its tabs */
  function pBarTabs(p) { bindBarPart(apFrame(p, '<div class="ix-sect">' + tr('The Bar') + '</div>' + barPartHtml())); }
  /* the bar: how it looks and acts, then its tabs */
  function barHtml() {
    return rowCard({ ic: ICON.layout, k: '#0ea5e9', title: tr('Navigation Style'), desc: tr('Where the bar sits, on every page. Its glass is on the Glass tab.'), body: '<div class="ix-navpick">' + [['top', 't', tr('Top Bar')], ['side', 's', tr('Sidebar')], ['dock', 'd', tr('Bottom Dock')]].map(function (o) { return '<button type="button" class="' + o[1] + '" data-n="' + o[0] + '" aria-pressed="' + (draft.nav === o[0]) + '"><i></i>' + o[2] + '</button>'; }).join('') + '</div>' +
      '<label class="ix-tg"><span>' + tr('Show the Bar on the Home Page') + '<small>' + tr('Off keeps the home page clean; a corner button opens the menu.') + '</small></span><input type="checkbox" id="ix-hb"' + (draft.homeBar ? ' checked' : '') + '></label>' +
      '<label class="ix-tg"><span>' + tr('Rounded Bar') + '<small>' + tr('The top bar floats with rounded corners. Off makes it a flat bar across the top edge.') + '</small></span><input type="checkbox" id="ix-br"' + (draft.barRound !== false ? ' checked' : '') + '></label>' +
      '<label class="ix-tg"><span>' + tr('Hide the Bar While Scrolling') + '<small>' + tr('The top bar slides away as you scroll down and comes back as you scroll up; the dock shrinks a little. Off keeps the bar in place. This device only: your phone and your computer can differ.') + '</small></span><input type="checkbox" id="ix-bh"' + (barHideNow() ? ' checked' : '') + '></label>' });
  }
  /* (1.79.12) this device's own choice, else the site's value */
  function barHideNow() { var v = null; try { v = localStorage.getItem('hub-barhide'); } catch (x) {} return v === '1' ? true : v === '0' ? false : draft.barHide !== false; }
  function bindBar(p) {
    p.querySelectorAll('[data-n]').forEach(function (b) { b.onclick = function () {
      draft.nav = b.dataset.n; p.querySelectorAll('[data-n]').forEach(function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); }); preview(); }; });
    p.querySelector('#ix-hb').onchange = function (e) { draft.homeBar = e.target.checked; preview(); };
    p.querySelector('#ix-br').onchange = function (e) { draft.barRound = e.target.checked; preview(); };
    p.querySelector('#ix-bh').onchange = function (e) { try { localStorage.setItem('hub-barhide', e.target.checked ? '1' : '0'); } catch (x) {} preview(); };
  }
  /* Accent Color (on the Colors tab since 1.70.0). (1.65.3) The picker is adapted from Uiverse.io by Cobp, "horrible-quail-18" (MIT; see web/hub/docs/THIRD-PARTY.md):
     ten squares in a row that swell around the mouse, the hex code in a bubble; a click chooses (the original copies), the arrow keys move along the row */
  var ACC_SW = ['#ffc21a', '#fb923c', '#e11d48', '#f472b6', '#a78bfa', '#8b5cf6', '#3b82f6', '#0ea5e9', '#10b981', '#84cc16'];
  function accentHtml() {
    var tickOn = function (c) { var n = parseInt(c.slice(1), 16); return ((n >> 16) * 299 + (n >> 8 & 255) * 587 + (n & 255) * 114) / 1000 > 140 ? '#111' : '#fff'; };
    return rowCard({ ic: ICON.palette, k: '#ec4899', title: tr('Accent Color'), desc: tr('Buttons, the current page, links and highlights, on every page, in dark and light mode.'), body: '<div class="ix-cgrp"><div class="ix-sw"><div class="ix-apk" role="group" aria-label="' + tr('Accent Color') + '">' + ACC_SW.map(function (c, i) {
        var on = draft.accent === c, first = ACC_SW.indexOf(draft.accent) < 0 ? i === 0 : on;
        return '<button type="button" data-c="' + c + '" data-hex="' + c + '" style="--c:' + c + '" aria-label="' + tr(on ? 'Accent color {name}, chosen' : 'Accent color {name}', { name: c }) + '" aria-pressed="' + on + '" tabindex="' + (first ? 0 : -1) + '">' +
          '<svg class="ix-apt" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5l3 3 7-7" stroke="' + tickOn(c) + '"/></svg></button>'; }).join('') + '</div>' +
      '<label class="ix-swc" title="Your Own Color"><input type="color" id="ix-acc" value="' + esc(draft.accent) + '" aria-label="Your Own Color"></label><input type="text" class="ix-hex" id="ix-acch" maxlength="7" value="' + esc(draft.accent) + '" aria-label="' + tr('Accent Color Hex') + '" spellcheck="false"></div></div>' });
  }
  function bindAccent(p) {
    function setAcc(c, fromText) {
      draft.accent = c.toLowerCase(); if (!fromText) p.querySelector('#ix-acch').value = draft.accent; p.querySelector('#ix-acc').value = draft.accent;
      p.querySelectorAll('.ix-apk [data-c]').forEach(function (b) { var on = b.dataset.c === draft.accent; b.setAttribute('aria-pressed', on ? 'true' : 'false'); b.setAttribute('aria-label', tr(on ? 'Accent color {name}, chosen' : 'Accent color {name}', { name: b.dataset.c })); });
      preview();
    }
    var apk = [].slice.call(p.querySelectorAll('.ix-apk [data-c]'));   // the arrow keys move along the row (one stop for Tab)
    apk.forEach(function (b, i) {
      b.onclick = function () { setAcc(b.dataset.c); };
      b.onkeydown = function (e) {
        var d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!d) return; e.preventDefault();
        var n = apk[(i + d + apk.length) % apk.length]; apk.forEach(function (x) { x.tabIndex = -1; }); n.tabIndex = 0; n.focus(); }; });
    p.querySelector('#ix-acc').oninput = function (e) { setAcc(e.target.value); };
    p.querySelector('#ix-acch').oninput = function (e) { var h = hexOf(e.target.value); e.target.classList.toggle('bad', !h); if (h) setAcc(h, true); };
  }
  /* A color swatch with an editable hex box beside it (#1a1a1a, 1a1a1a or #fff). Typing a valid color applies it; clearing the box means "default".
     set(value) gets a #rrggbb string, or '' for default. */
  function hexOf(v) {
    v = String(v || '').trim().replace(/^#/, '');
    if (/^[0-9a-f]{3}$/i.test(v)) v = v.replace(/./g, '$&$&');
    return /^[0-9a-f]{6}$/i.test(v) ? '#' + v.toLowerCase() : '';
  }
  function bindHex(sw, tx, set, canClear) {
    sw.addEventListener('input', function () { tx.value = sw.value; tx.classList.remove('bad'); set(sw.value.toLowerCase()); });
    tx.addEventListener('input', function () {
      var h = hexOf(tx.value);
      if (h) { tx.classList.remove('bad'); sw.value = h; set(h); }
      else if (!tx.value.trim() && canClear) { tx.classList.remove('bad'); set(''); }
      else tx.classList.add('bad');
    });
    tx.addEventListener('blur', function () { var h = hexOf(tx.value); if (h) tx.value = h; });
  }
  /* "Text sizes" for Info and Cards: sliders that preview live; the sizes are saved with the site settings. app: the page whose sizes
     these are (1.70.0: Settings > Appearance > Look opens them for Info or Cards; on those pages it is the page itself). The page
     itself follows the sliders only when it is that page; the sample in the window always does. */
  function textSizes(app) {
    app = typeof app === 'string' && SIZE_SPEC[app] ? app : APP;
    var spec = SIZE_SPEC[app], here = app === APP; if (!spec) return;
    if (!S.admin) { login().then(function () { textSizes(app); }, function () {}); return; }
    var cur = ((S.sizes || {})[app]) || {}, val = {};
    spec.forEach(function (k) { var v = +cur[k[0]]; val[k[0]] = v >= k[2] && v <= k[3] ? v : k[4]; });
    // the same layout as Links' Text sizes: a labelled slider per size, then a sample that follows the sliders
    var SAMPLE = {
      info: [['tab', tr('Info')], ['head', tr('Box Title')], ['text', tr('Your notes, lists and links read like this.')]],
      cards: [['title', tr('Cards')], ['box', '₹1,24,000'], ['text', 'HDFC Regalia · Visa · due 12 Nov']]
    }[app] || [];
    openDlg('<h2 style="margin:0 0 16px">' + (here ? '' : esc(tr(app.charAt(0).toUpperCase() + app.slice(1))) + ': ') + tr('Text Sizes') + '</h2>' +
      spec.map(function (k) {
        return '<div class="ix-tsf"><label for="ix-ts-' + k[0] + '">' + esc(tr(k[1])) + '</label><div class="ix-tsr"><input type="range" id="ix-ts-' + k[0] + '" data-k="' + k[0] + '" min="' + k[2] + '" max="' + k[3] + '" step="1" value="' + val[k[0]] + '"><output>' + val[k[0]] + ' px</output></div></div>';
      }).join('') +
      '<div class="ix-tss ix-tss-' + app + '" aria-hidden="true">' + SAMPLE.map(function (x) { return '<div data-s="' + x[0] + '">' + esc(x[1]) + '</div>'; }).join('') + '</div>' +
      '<p class="ix-err" id="ix-tze"></p>' +
      '<div class="ix-acts"><button class="ix-btn" id="ix-tzr" style="margin-right:auto">' + tr('Reset Sizes') + '</button><button class="ix-btn" data-ix="close">' + tr('Cancel') + '</button><button class="ix-btn pri" id="ix-tzs">' + tr('Save Sizes') + '</button></div>');
    var saved = false;
    var sample = function () { D().querySelectorAll('[data-s]').forEach(function (el) { el.style.fontSize = val[el.dataset.s] + 'px'; }); };
    D().querySelectorAll('input[type=range]').forEach(function (r) {
      r.oninput = function () { val[r.dataset.k] = +r.value; r.nextElementSibling.textContent = r.value + ' px'; sample(); if (here) applySizes(null, val); };
    });
    sample();
    $('#ix-tzr').onclick = function () {
      spec.forEach(function (k) { val[k[0]] = k[4]; });
      D().querySelectorAll('input[type=range]').forEach(function (r) { r.value = val[r.dataset.k]; r.nextElementSibling.textContent = r.value + ' px'; });
      sample(); if (here) applySizes(null, {});
    };
    $('#ix-tzs').onclick = function () {
      var mine = {}; spec.forEach(function (k) { if (val[k[0]] !== k[4]) mine[k[0]] = val[k[0]]; });
      var all = JSON.parse(JSON.stringify(S.sizes || {})); if (Array.isArray(all)) all = {};
      if (Object.keys(mine).length) all[app] = mine; else delete all[app];
      var b = $('#ix-tzs'); b.disabled = true;
      api('settings', { settings: { sizes: all } }).then(function (j) {
        b.disabled = false;
        if (!j.ok) { $('#ix-tze').textContent = trm(j.error || 'Could not save.'); return; }
        saved = true; S.sizes = j.state.sizes; remember(S); applySizes(); closeDlg(); toast('Text sizes saved.');
      }).catch(function () { b.disabled = false; $('#ix-tze').textContent = tr("Can't reach the server."); });
    };
    new MutationObserver(function (m, o) { if (!D().classList.contains('open') || !D().querySelector('#ix-tzs')) { o.disconnect(); if (!saved && here) applySizes(); } }).observe(D(), { attributes: true, childList: true });
  }
  /* Colors: one mode at a time (the site switches to it, so changes show live), grouped by what they paint. Empty = the built-in color. */
  var COLOR_GROUPS = [
    [tr('Menu Bar'), tr('The top bar, sidebar or dock, on every page.'), [['bar', tr('Background')], ['barText', tr('Tabs and Icons')]], ICON.menu, '#0ea5e9'],
    [tr('Page'), tr('What sits behind and around your content.'), [['bg', tr('Page Background')], ['box', tr('Boxes and Cards')], ['panel', tr('Menus and Dialogs')], ['line', tr('Borders')]], ICON.pages, '#22c55e'],
    [tr('Text'), tr('Headings, body text, and quieter labels and hints.'), [['text', tr('Text')], ['mute', tr('Secondary Text')]], ICON.font, '#3b82f6']
  ];
  /* Presets: n = name, g = group, c = colors (left out = the built-in color), a = accent ('' = keep yours). */
  var PRESET_GROUPS = [['mine', tr('My Presets')], ['site', tr('Site Looks')], ['classic', tr('Editor Classics')], ['modern', tr('Modern')], ['vivid', tr('Vivid')], ['neon', tr('Neon')], ['soft', tr('Soft')], ['pastel', tr('Pastel')], ['earth', tr('Earthy')], ['mono', tr('Monochrome')], ['retro', tr('Retro')], ['contrast', tr('High Contrast')], ['spot', tr('Spotlight')]];
  var PRESETS = {
    dark: [
      { n: 'AMOLED', g: 'site', c: {  }, a: '' },
      { n: 'Soft Dark', g: 'site', c: { bg: '#1a1a1a', box: '#212121', panel: '#292929', line: '#363636', text: '#cdcdcd', mute: '#9a9a9a', bar: '#151515', barText: '#9a9a9a' }, a: '' },
      { n: 'Soft Warm', g: 'site', c: { bg: '#1f160d', box: '#2a1f13', panel: '#342718', line: '#463524', text: '#dccfb6', mute: '#a39478', bar: '#1a120a', barText: '#a39478' }, a: '' },
      { n: 'Midnight', g: 'site', c: { bg: '#0a0f1d', box: '#111a2d', panel: '#172238', line: '#24304a', text: '#e8edf7', mute: '#97a3bd', bar: '#0d1426', barText: '#97a3bd' }, a: '' },
      { n: 'Dracula', g: 'classic', c: { bg: '#21222c', box: '#282a36', panel: '#2f3241', line: '#44475a', text: '#f8f8f2', mute: '#a4abd6', bar: '#191a21', barText: '#a4abd6' }, a: '#bd93f9' },
      { n: 'Monokai', g: 'classic', c: { bg: '#272822', box: '#2f302a', panel: '#3e3d32', line: '#49483e', text: '#f8f8f2', mute: '#a8a48e', bar: '#1e1f1c', barText: '#a8a48e' }, a: '#a6e22e' },
      { n: 'Solarized', g: 'classic', c: { bg: '#002b36', box: '#073642', panel: '#0b3f4c', line: '#1e4d58', text: '#e4ddc8', mute: '#93a1a1', bar: '#00232c', barText: '#93a1a1' }, a: '#b58900' },
      { n: 'Gruvbox', g: 'classic', c: { bg: '#282828', box: '#32302f', panel: '#3c3836', line: '#504945', text: '#ebdbb2', mute: '#bdae93', bar: '#1d2021', barText: '#bdae93' }, a: '#fabd2f' },
      { n: 'One Dark', g: 'classic', c: { bg: '#21252b', box: '#282c34', panel: '#2c313a', line: '#3e4451', text: '#dcdfe4', mute: '#9da5b4', bar: '#1b1f24', barText: '#9da5b4' }, a: '#61afef' },
      { n: 'Nord', g: 'classic', c: { bg: '#2e3440', box: '#3b4252', panel: '#434c5e', line: '#4c566a', text: '#eceff4', mute: '#b3bccb', bar: '#272c36', barText: '#b3bccb' }, a: '#88c0d0' },
      { n: 'Material Palenight', g: 'classic', c: { bg: '#292d3e', box: '#2f3347', panel: '#34324a', line: '#444267', text: '#e0e4f2', mute: '#a6accd', bar: '#232635', barText: '#a6accd' }, a: '#c792ea' },
      { n: 'Tokyo Night', g: 'modern', c: { bg: '#1a1b26', box: '#1f2335', panel: '#24283b', line: '#2f3549', text: '#c0caf5', mute: '#9aa5ce', bar: '#16161e', barText: '#9aa5ce' }, a: '#7aa2f7' },
      { n: 'Catppuccin Mocha', g: 'modern', c: { bg: '#1e1e2e', box: '#252536', panel: '#313244', line: '#45475a', text: '#cdd6f4', mute: '#a6adc8', bar: '#181825', barText: '#a6adc8' }, a: '#cba6f7' },
      { n: 'GitHub Dark', g: 'modern', c: { bg: '#0d1117', box: '#161b22', panel: '#1c2128', line: '#30363d', text: '#e6edf3', mute: '#8d96a0', bar: '#010409', barText: '#8d96a0' }, a: '#4493f8' },
      { n: 'Rosé Pine', g: 'modern', c: { bg: '#191724', box: '#1f1d2e', panel: '#26233a', line: '#403d52', text: '#e0def4', mute: '#908caa', bar: '#16141f', barText: '#908caa' }, a: '#ebbcba' },
      { n: 'Kanagawa', g: 'modern', c: { bg: '#1f1f28', box: '#2a2a37', panel: '#363646', line: '#54546d', text: '#dcd7ba', mute: '#a6a69c', bar: '#16161d', barText: '#a6a69c' }, a: '#7e9cd8' },
      { n: 'Everforest', g: 'modern', c: { bg: '#272e33', box: '#2e383c', panel: '#374145', line: '#4f5b58', text: '#d3c6aa', mute: '#a5b0a4', bar: '#1e2326', barText: '#a5b0a4' }, a: '#a7c080' },
      { n: 'Ayu Mirage', g: 'modern', c: { bg: '#1f2430', box: '#242936', panel: '#2a3040', line: '#3a4152', text: '#cccac2', mute: '#9da3b0', bar: '#1a1f29', barText: '#9da3b0' }, a: '#ffcc66' },
      { n: 'Night Owl', g: 'modern', c: { bg: '#011627', box: '#0b2236', panel: '#102a44', line: '#1d3b53', text: '#d6deeb', mute: '#93a8bd', bar: '#010e1a', barText: '#93a8bd' }, a: '#7fdbca' },
      { n: 'Synthwave \'84', g: 'vivid', c: { bg: '#211d30', box: '#2a2139', panel: '#34294f', line: '#463465', text: '#f6f0ff', mute: '#bbb3d1', bar: '#191624', barText: '#bbb3d1' }, a: '#ff7edb' },
      { n: 'Cobalt2', g: 'vivid', c: { bg: '#15232d', box: '#193549', panel: '#1f4662', line: '#2c5b7e', text: '#ffffff', mute: '#a6c5dc', bar: '#122738', barText: '#a6c5dc' }, a: '#ffc600' },
      { n: 'Shades of Purple', g: 'vivid', c: { bg: '#1e1e3f', box: '#2d2b55', panel: '#35336a', line: '#4a4785', text: '#ffffff', mute: '#b8b5e8', bar: '#1a1a36', barText: '#b8b5e8' }, a: '#fad000' },
      { n: 'Horizon', g: 'vivid', c: { bg: '#1c1e26', box: '#232530', panel: '#2e303e', line: '#3a3d4d', text: '#e0e0e0', mute: '#a2a6c0', bar: '#16161c', barText: '#a2a6c0' }, a: '#e95678' },
      { n: 'Cyberpunk', g: 'neon', c: { bg:'#0d0221',box:'#1a0b3b',panel:'#240f4f',line:'#3d1f7a',text:'#f5f0ff',mute:'#b9a7e6',bar:'#08011a',barText:'#b9a7e6' }, a: '#00f0ff' },
      { n: 'Neon Pink', g: 'neon', c: { bg:'#14000d',box:'#200016',panel:'#2d0020',line:'#4d0a38',text:'#fff0f8',mute:'#e6a3c8',bar:'#0d0008',barText:'#e6a3c8' }, a: '#ff2d95' },
      { n: 'Electric Blue', g: 'neon', c: { bg:'#000b1a',box:'#001330',panel:'#001a40',line:'#0a3a80',text:'#eef5ff',mute:'#9dc1f2',bar:'#00060f',barText:'#9dc1f2' }, a: '#2d8cff' },
      { n: 'Matrix', g: 'neon', c: { bg:'#000a02',box:'#001a05',panel:'#002709',line:'#064d14',text:'#d9ffe3',mute:'#6fc986',bar:'#000601',barText:'#6fc986' }, a: '#00ff41' },
      { n: 'Volt', g: 'neon', c: { bg:'#0a0a0a',box:'#151515',panel:'#1e1e1e',line:'#3a3a3a',text:'#ffffff',mute:'#bdbdbd',bar:'#050505',barText:'#bdbdbd' }, a: '#faff00' },
      { n: 'Aurora', g: 'neon', c: { bg:'#02100f',box:'#06201e',panel:'#0a2c29',line:'#14504a',text:'#e8fffb',mute:'#8fd4c8',bar:'#010a09',barText:'#8fd4c8' }, a: '#2effc4' },
      { n: 'Laser Lime', g: 'neon', c: { bg:'#0a0f00',box:'#141c00',panel:'#1c2600',line:'#34450a',text:'#f6ffe0',mute:'#b8cc7a',bar:'#070b00',barText:'#b8cc7a' }, a: '#c6ff00' },
      { n: 'Sunset', g: 'vivid', c: { bg:'#1a0a0f',box:'#2a1018',panel:'#381520',line:'#5c2335',text:'#fff1ea',mute:'#e6a98f',bar:'#12060a',barText:'#e6a98f' }, a: '#ff6a3d' },
      { n: 'Ruby', g: 'vivid', c: { bg:'#150204',box:'#240508',panel:'#310a0e',line:'#5a141c',text:'#fff0f0',mute:'#e8a0a4',bar:'#0e0103',barText:'#e8a0a4' }, a: '#ff2a3d' },
      { n: 'Grape', g: 'vivid', c: { bg:'#12061f',box:'#1e0c33',panel:'#29114a',line:'#46206f',text:'#f6edff',mute:'#c3a5e8',bar:'#0c0414',barText:'#c3a5e8' }, a: '#b44cff' },
      { n: 'Tangerine', g: 'vivid', c: { bg:'#130800',box:'#221000',panel:'#2f1700',line:'#55300a',text:'#fff3e6',mute:'#e8b98a',bar:'#0c0500',barText:'#e8b98a' }, a: '#ff9100' },
      { n: 'Candy Night', g: 'vivid', c: { bg:'#160a1f',box:'#24112f',panel:'#311842',line:'#55296f',text:'#fff0fb',mute:'#e0aee6',bar:'#0f0616',barText:'#e0aee6' }, a: '#ff5ccf' },
      { n: 'Emerald', g: 'vivid', c: { bg:'#00140b',box:'#00230f',panel:'#003217',line:'#0a5a2e',text:'#e6fff0',mute:'#86d4a4',bar:'#000d07',barText:'#86d4a4' }, a: '#14e07a' },
      { n: 'Pure Contrast', g: 'contrast', c: { bg: '#000000', box: '#000000', panel: '#0a0a0a', line: '#6b6b6b', text: '#ffffff', mute: '#d0d0d0', bar: '#000000', barText: '#e6e6e6' }, a: '#ffd400' },
      { n: 'Night Contrast', g: 'contrast', c: { bg: '#000814', box: '#00101f', panel: '#001a33', line: '#4d6b8a', text: '#ffffff', mute: '#cfe0f1', bar: '#000814', barText: '#d6e6f5' }, a: '#00d1ff' },
      { n: 'Catppuccin Frappé', g: 'modern', c: { bg: '#303446', box: '#373b50', panel: '#414559', line: '#51576d', text: '#c6d0f5', mute: '#a5adce', bar: '#292c3c', barText: '#a5adce' }, a: '#ca9ee6' },
      { n: 'Rosé Pine Moon', g: 'modern', c: { bg: '#232136', box: '#2a273f', panel: '#393552', line: '#44415a', text: '#e0def4', mute: '#908caa', bar: '#1d1b2e', barText: '#908caa' }, a: '#ea9a97' },
      { n: 'Ayu Dark', g: 'modern', c: { bg: '#0b0e14', box: '#10141c', panel: '#151a23', line: '#232834', text: '#bfbdb6', mute: '#8a919c', bar: '#080a0f', barText: '#8a919c' }, a: '#e6b450' },
      { n: 'GitHub Dimmed', g: 'modern', c: { bg: '#22272e', box: '#2d333b', panel: '#373e47', line: '#444c56', text: '#adbac7', mute: '#8b98a6', bar: '#1c2128', barText: '#8b98a6' }, a: '#539bf5' },
      { n: 'Material Ocean', g: 'modern', c: { bg: '#0f111a', box: '#141722', panel: '#1a1c25', line: '#292d3e', text: '#c3cbe8', mute: '#8f93a2', bar: '#090b10', barText: '#8f93a2' }, a: '#82aaff' },
      { n: 'Poimandres', g: 'modern', c: { bg: '#1b1e28', box: '#222634', panel: '#2a2f3f', line: '#3a4157', text: '#e4f0fb', mute: '#a6accd', bar: '#171922', barText: '#a6accd' }, a: '#5de4c7' },
      { n: 'Moonlight', g: 'modern', c: { bg: '#212337', box: '#2a2d46', panel: '#32365a', line: '#444a73', text: '#c8d3f5', mute: '#9aa5ce', bar: '#1b1d2f', barText: '#9aa5ce' }, a: '#82aaff' },
      { n: 'Oxocarbon', g: 'modern', c: { bg: '#161616', box: '#1e1e1e', panel: '#262626', line: '#393939', text: '#f2f4f8', mute: '#b6b8bb', bar: '#101010', barText: '#b6b8bb' }, a: '#be95ff' },
      { n: 'Vesper', g: 'modern', c: { bg: '#101010', box: '#161616', panel: '#1c1c1c', line: '#2a2a2a', text: '#d8d8d8', mute: '#a0a0a0', bar: '#0a0a0a', barText: '#a0a0a0' }, a: '#ffc799' },
      { n: 'Darcula', g: 'classic', c: { bg: '#2b2b2b', box: '#313335', panel: '#3c3f41', line: '#4b4d4f', text: '#a9b7c6', mute: '#909ca8', bar: '#242424', barText: '#909ca8' }, a: '#cc7832' },
      { n: 'Zenburn', g: 'classic', c: { bg: '#3f3f3f', box: '#484848', panel: '#4f4f4f', line: '#5f5f5f', text: '#dcdccc', mute: '#bcbcac', bar: '#383838', barText: '#bcbcac' }, a: '#f0dfaf' },
      { n: 'Tomorrow Night', g: 'classic', c: { bg: '#1d1f21', box: '#282a2e', panel: '#303337', line: '#373b41', text: '#c5c8c6', mute: '#9a9d9c', bar: '#161718', barText: '#9a9d9c' }, a: '#81a2be' },
      { n: 'Oceanic Next', g: 'classic', c: { bg: '#1b2b34', box: '#223540', panel: '#2a3f4c', line: '#3b505c', text: '#d8dee9', mute: '#a7b2c0', bar: '#15222a', barText: '#a7b2c0' }, a: '#6699cc' },
      { n: 'Base16 Eighties', g: 'classic', c: { bg: '#2d2d2d', box: '#393939', panel: '#424242', line: '#515151', text: '#d3d0c8', mute: '#b0ada5', bar: '#232323', barText: '#b0ada5' }, a: '#6699cc' },
      { n: 'Graphite', g: 'mono', c: { bg: '#131416', box: '#1c1d1f', panel: '#242629', line: '#3a3d41', text: '#eff0f1', mute: '#b6b8b9', bar: '#0e0f10', barText: '#b6b8b9' }, a: '#7dd3fc' },
      { n: 'Smoke', g: 'mono', c: { bg: '#171717', box: '#202020', panel: '#292929', line: '#404040', text: '#f0f0f0', mute: '#b8b8b8', bar: '#121212', barText: '#b8b8b8' }, a: '#e5e5e5' },
      { n: 'Ink', g: 'mono', c: { bg: '#0c0e12', box: '#13161d', panel: '#1b1e28', line: '#2e3342', text: '#edeef3', mute: '#b2b5bd', bar: '#08090c', barText: '#b2b5bd' }, a: '#93c5fd' },
      { n: 'Espresso', g: 'earth', c: { bg: '#17110c', box: '#231913', panel: '#2e2219', line: '#4a382b', text: '#f4efeb', mute: '#c0b6af', bar: '#110c09', barText: '#c0b6af' }, a: '#e0a96d' },
      { n: 'Moss', g: 'earth', c: { bg: '#11170d', box: '#1a2213', panel: '#222e1a', line: '#38492c', text: '#eff4eb', mute: '#b6c0b0', bar: '#0c1009', barText: '#b6c0b0' }, a: '#a3c46b' },
      { n: 'Pine', g: 'earth', c: { bg: '#0b1611', box: '#11221b', panel: '#172d24', line: '#294a3c', text: '#ebf4f0', mute: '#aec1b9', bar: '#080f0c', barText: '#aec1b9' }, a: '#4fd1a0' },
      { n: 'Olive Grove', g: 'earth', c: { bg: '#15160d', box: '#1f2214', panel: '#2a2d1a', line: '#44482d', text: '#f2f4ec', mute: '#bdbfb0', bar: '#0f1009', barText: '#bdbfb0' }, a: '#c7c34f' },
      { n: 'Copper', g: 'earth', c: { bg: '#18100c', box: '#241811', panel: '#302017', line: '#4d3428', text: '#f4eeeb', mute: '#c2b4ae', bar: '#110b08', barText: '#c2b4ae' }, a: '#e07b39' },
      { n: 'Rust', g: 'earth', c: { bg: '#190e0b', box: '#251511', panel: '#311c16', line: '#4f2f27', text: '#f4edeb', mute: '#c2b1ad', bar: '#120a08', barText: '#c2b1ad' }, a: '#f0694a' },
      { n: 'Desert Night', g: 'earth', c: { bg: '#18150e', box: '#241e14', panel: '#2f281b', line: '#4b402d', text: '#f4f1eb', mute: '#c0bab0', bar: '#120f0a', barText: '#c0bab0' }, a: '#f2b84b' },
      { n: 'Deep Teal', g: 'modern', c: { bg: '#081616', box: '#0d2322', panel: '#12302f', line: '#214f4d', text: '#ebf4f4', mute: '#abc4c4', bar: '#060f0e', barText: '#abc4c4' }, a: '#2dd4bf' },
      { n: 'Lagoon', g: 'modern', c: { bg: '#081417', box: '#0c2024', panel: '#112c32', line: '#1f4951', text: '#ebf3f4', mute: '#a9c1c6', bar: '#050e0f', barText: '#a9c1c6' }, a: '#22d3ee' },
      { n: 'Abyss', g: 'modern', c: { bg: '#060f16', box: '#0a1924', panel: '#0e2331', line: '#1c3b52', text: '#ebf0f4', mute: '#a8bac7', bar: '#040a0e', barText: '#a8bac7' }, a: '#38bdf8' },
      { n: 'Indigo Night', g: 'modern', c: { bg: '#0b0a1a', box: '#110f27', panel: '#161434', line: '#272352', text: '#ecebf4', mute: '#adabc4', bar: '#080712', barText: '#adabc4' }, a: '#818cf8' },
      { n: 'Twilight', g: 'modern', c: { bg: '#110a19', box: '#1a1026', panel: '#231533', line: '#392451', text: '#efebf4', mute: '#b7acc4', bar: '#0c0712', barText: '#b7acc4' }, a: '#c084fc' },
      { n: 'Orchid', g: 'vivid', c: { bg: '#190b19', box: '#251125', panel: '#311631', line: '#4f274f', text: '#f4ebf4', mute: '#c2adc2', bar: '#120812', barText: '#c2adc2' }, a: '#e879f9' },
      { n: 'Wine', g: 'vivid', c: { bg: '#170a0d', box: '#231014', panel: '#30151b', line: '#4d262e', text: '#f4ebed', mute: '#c2adb1', bar: '#100709', barText: '#c2adb1' }, a: '#fb7185' },
      { n: 'Mulberry', g: 'vivid', c: { bg: '#180b13', box: '#24111c', panel: '#311726', line: '#4e283e', text: '#f4ebf0', mute: '#c2adb9', bar: '#11080e', barText: '#c2adb9' }, a: '#f472b6' },
      { n: 'Blueberry', g: 'vivid', c: { bg: '#080b19', box: '#0d1126', panel: '#111734', line: '#202853', text: '#ebedf4', mute: '#a9aec6', bar: '#060811', barText: '#a9aec6' }, a: '#60a5fa' },
      { n: 'Ultraviolet', g: 'vivid', c: { bg: '#1a0b2e', box: '#24113f', panel: '#2d1650', line: '#43246d', text: '#f6efff', mute: '#c9b6ea', bar: '#140824', barText: '#c9b6ea' }, a: '#ff4fd8' },   // 1.59
      { n: 'Cyber Lime', g: 'vivid', c: { bg: '#06180f', box: '#0b2318', panel: '#112f21', line: '#1d4834', text: '#ecfff4', mute: '#a3dcc0', bar: '#04120b', barText: '#a3dcc0' }, a: '#b6ff3b' },   // 1.59
      { n: 'Magma', g: 'vivid', c: { bg: '#200805', box: '#2c0e09', panel: '#39140d', line: '#552117', text: '#fff2ec', mute: '#f2bda9', bar: '#180604', barText: '#f2bda9' }, a: '#ff6a1f' },   // 1.59
      { n: 'Tropic Night', g: 'vivid', c: { bg: '#002a2b', box: '#003639', panel: '#004346', line: '#0f5e61', text: '#eafffe', mute: '#a6dcda', bar: '#001f20', barText: '#a6dcda' }, a: '#ffcc00' },   // 1.59
      { n: 'Royal Blue', g: 'vivid', c: { bg: '#0a1446', box: '#101c5b', panel: '#17256f', line: '#28388c', text: '#f0f3ff', mute: '#b8c1f2', bar: '#070f39', barText: '#b8c1f2' }, a: '#ffd23f' },   // 1.59
      { n: 'Berry Blast', g: 'vivid', c: { bg: '#2a0420', box: '#37072c', panel: '#440b37', line: '#62164f', text: '#ffeef8', mute: '#f2b4d9', bar: '#21031a', barText: '#f2b4d9' }, a: '#00e5ff' },   // 1.59
      { n: 'Jungle Neon', g: 'vivid', c: { bg: '#03200f', box: '#062c17', panel: '#0a381e', line: '#145230', text: '#ecfff2', mute: '#a5ddb9', bar: '#02190b', barText: '#a5ddb9' }, a: '#ff3d8b' },   // 1.59
      { n: 'Cobalt Flame', g: 'vivid', c: { bg: '#071a3a', box: '#0c244d', panel: '#122f60', line: '#1f4580', text: '#eef5ff', mute: '#aac4ec', bar: '#05132c', barText: '#aac4ec' }, a: '#ff7a1a' },   // 1.59
      { n: 'Terminal Green', g: 'retro', c: { bg: '#020b04', box: '#06140a', panel: '#0a1d0f', line: '#134a22', text: '#9dffb0', mute: '#5fc77a', bar: '#010603', barText: '#5fc77a' }, a: '#33ff66' },
      { n: 'Amber Terminal', g: 'retro', c: { bg: '#0d0700', box: '#1a0f00', panel: '#241500', line: '#4d3000', text: '#ffd58a', mute: '#d19a3a', bar: '#080500', barText: '#d19a3a' }, a: '#ffb000' },
      { n: 'Game Console', g: 'retro', c: { bg: '#0f380f', box: '#164a16', panel: '#1c5a1c', line: '#2d7a2d', text: '#d0f0a8', mute: '#9bc36a', bar: '#0a2a0a', barText: '#9bc36a' }, a: '#c4f06a' },
      { n: 'Vaporwave', g: 'retro', c: { bg: '#1a0b2e', box: '#251042', panel: '#301659', line: '#4a2682', text: '#ffe9ff', mute: '#d4a8f0', bar: '#12061f', barText: '#d4a8f0' }, a: '#ff71ce' },
      { n: 'Arcade', g: 'retro', c: { bg: '#0b0b1f', box: '#14143a', panel: '#1c1c52', line: '#33337a', text: '#f0f0ff', mute: '#a8a8e8', bar: '#07071a', barText: '#a8a8e8' }, a: '#05ffa1' },
      { n: 'Retro Blue', g: 'retro', c: { bg: '#1c1a52', box: '#25236b', panel: '#2e2c82', line: '#4543a8', text: '#d6d4ff', mute: '#a9a7f0', bar: '#14123c', barText: '#a9a7f0' }, a: '#9d99ff' },
      { n: 'Amber Contrast', g: 'contrast', c: { bg: '#000000', box: '#000000', panel: '#0a0a0a', line: '#8a6d00', text: '#ffffff', mute: '#ffe9a0', bar: '#000000', barText: '#ffe9a0' }, a: '#ffb000' },
      { n: 'Green Contrast', g: 'contrast', c: { bg: '#000000', box: '#000000', panel: '#0a0a0a', line: '#1f8a3a', text: '#ffffff', mute: '#b9f5c8', bar: '#000000', barText: '#b9f5c8' }, a: '#3dff7a' },
      { n: 'Dusk Pastel', g: 'pastel', c: { bg: '#1a1627', box: '#221c33', panel: '#2a233e', line: '#3e3559', text: '#eeebf4', mute: '#b4b0c0', bar: '#161221', barText: '#b4b0c0' }, a: '#b8c0ff' },
      { n: 'Cotton Night', g: 'pastel', c: { bg: '#25181f', box: '#301f28', panel: '#3b2630', line: '#563947', text: '#f3ecf0', mute: '#beb1b8', bar: '#1f141a', barText: '#beb1b8' }, a: '#ffc8dd' },
      { n: 'Mint Night', g: 'pastel', c: { bg: '#16221e', box: '#1d2d28', panel: '#243831', line: '#375249', text: '#ecf3f1', mute: '#b1beba', bar: '#121c19', barText: '#b1beba' }, a: '#b5ead7' },
      { n: 'Peach Night', g: 'pastel', c: { bg: '#261c17', box: '#31241e', panel: '#3c2d25', line: '#574238', text: '#f3eeec', mute: '#beb5b1', bar: '#201713', barText: '#beb5b1' }, a: '#ffcba4' },
      { n: 'Spotlight Ember', g: 'spot', c: { bg: '#0f0703', box: '#180c07', panel: '#22120b', line: '#3f2418', text: '#f8f3f1', mute: '#c6b2a9', bar: '#0b0502', barText: '#c6b2a9' }, a: '#ff6a3d' },
      { n: 'Spotlight Lime', g: 'spot', c: { bg: '#0b0f03', box: '#131807', panel: '#1c220b', line: '#333f18', text: '#f6f8f1', mute: '#bdc6a9', bar: '#080b02', barText: '#bdc6a9' }, a: '#b6f23a' },
      { n: 'Spotlight Sky', g: 'spot', c: { bg: '#03090f', box: '#071018', panel: '#0b1822', line: '#182d3f', text: '#f1f5f8', mute: '#a9b9c6', bar: '#02070b', barText: '#a9b9c6' }, a: '#38bdf8' },
      { n: 'Spotlight Violet', g: 'spot', c: { bg: '#07030f', box: '#0c0718', panel: '#120b22', line: '#24183f', text: '#f3f1f8', mute: '#b2a9c6', bar: '#05020b', barText: '#b2a9c6' }, a: '#a78bfa' },
      { n: 'Spotlight Pink', g: 'spot', c: { bg: '#0f030a', box: '#180712', panel: '#220b1a', line: '#3f1831', text: '#f8f1f6', mute: '#c6a9bb', bar: '#0b0207', barText: '#c6a9bb' }, a: '#f472b6' },
      { n: 'Spotlight Gold', g: 'spot', c: { bg: '#0f0b03', box: '#181307', panel: '#221c0b', line: '#3f3318', text: '#f8f6f1', mute: '#c6bda9', bar: '#0b0802', barText: '#c6bda9' }, a: '#fbbf24' }],
    light: [
      { n: 'Paper', g: 'site', c: {  }, a: '' },
      { n: 'Solarized Light', g: 'classic', c: { bg: '#fdf6e3', box: '#fffaf0', panel: '#fffaf0', line: '#e6dfc8', text: '#253f46', mute: '#56696f', bar: '#eee8d5', barText: '#4e6167' }, a: '#268bd2' },
      { n: 'Gruvbox Light', g: 'classic', c: { bg: '#fbf1c7', box: '#fdf6d8', panel: '#fffaeb', line: '#d5c4a1', text: '#3c3836', mute: '#665c54', bar: '#ebdbb2', barText: '#665c54' }, a: '#b57614' },
      { n: 'One Light', g: 'classic', c: { bg: '#f0f0f1', box: '#fafafa', panel: '#ffffff', line: '#dbdbdc', text: '#383a42', mute: '#696c77', bar: '#e5e5e6', barText: '#5a5d68' }, a: '#4078f2' },
      { n: 'Nord Snow', g: 'classic', c: { bg: '#eceff4', box: '#f8f9fb', panel: '#ffffff', line: '#d8dee9', text: '#2e3440', mute: '#4c566a', bar: '#e5e9f0', barText: '#4c566a' }, a: '#5e81ac' },
      { n: 'GitHub Light', g: 'modern', c: { bg: '#f6f8fa', box: '#ffffff', panel: '#ffffff', line: '#d0d7de', text: '#1f2328', mute: '#59636e', bar: '#ffffff', barText: '#59636e' }, a: '#0969da' },
      { n: 'Catppuccin Latte', g: 'modern', c: { bg: '#eff1f5', box: '#fafbfc', panel: '#ffffff', line: '#ccd0da', text: '#4c4f69', mute: '#62657b', bar: '#e6e9ef', barText: '#5c5f77' }, a: '#8839ef' },
      { n: 'Rosé Pine Dawn', g: 'modern', c: { bg: '#faf4ed', box: '#fffaf3', panel: '#fffaf3', line: '#dfdad9', text: '#575279', mute: '#6a6687', bar: '#f2e9e1', barText: '#615d7f' }, a: '#d7827e' },
      { n: 'Tokyo Night Day', g: 'modern', c: { bg: '#e1e2e7', box: '#eceef3', panel: '#f4f5f8', line: '#c4c8da', text: '#33395a', mute: '#525a85', bar: '#d6d9e4', barText: '#484f7a' }, a: '#2e7de9' },
      { n: 'Ayu Light', g: 'modern', c: { bg: '#f8f9fa', box: '#ffffff', panel: '#ffffff', line: '#e3e5e8', text: '#4a4f55', mute: '#62686e', bar: '#f0f1f3', barText: '#5c6268' }, a: '#fa8d3e' },
      { n: 'Everforest Light', g: 'modern', c: { bg: '#fdf6e3', box: '#fffbef', panel: '#fffbef', line: '#e6e2cc', text: '#4d5b62', mute: '#5d6b65', bar: '#f4f0d9', barText: '#56645e' }, a: '#8da101' },
      { n: 'Kanagawa Lotus', g: 'modern', c: { bg: '#f2ecbc', box: '#f8f3d4', panel: '#fbf7e0', line: '#d5cea3', text: '#43436c', mute: '#5f5f72', bar: '#e7dba0', barText: '#4d4d63' }, a: '#4d699b' },
      { n: 'Peach', g: 'soft', c: { bg: '#fdf1ec', box: '#ffffff', panel: '#ffffff', line: '#f2dcd2', text: '#3a2a24', mute: '#6f5a51', bar: '#f8e4db', barText: '#6a554c' }, a: '#f0784a' },
      { n: 'Bubblegum', g: 'vivid', c: { bg:'#fff0f7',box:'#ffffff',panel:'#ffffff',line:'#ffc9e3',text:'#3a0a24',mute:'#8a4468',bar:'#ffe0ef',barText:'#7a3a5c' }, a: '#ff2d95' },
      { n: 'Citrus', g: 'vivid', c: { bg:'#fffbe6',box:'#ffffff',panel:'#ffffff',line:'#ffe58a',text:'#2e2500',mute:'#7a6a10',bar:'#fff2b3',barText:'#6b5c0d' }, a: '#ff9100' },
      { n: 'Tropical', g: 'vivid', c: { bg:'#e8fff7',box:'#ffffff',panel:'#ffffff',line:'#a8f0d4',text:'#002e22',mute:'#2d7a62',bar:'#c9fae8',barText:'#266b55' }, a: '#00c389' },
      { n: 'Coral Reef', g: 'vivid', c: { bg:'#fff1ee',box:'#ffffff',panel:'#ffffff',line:'#ffd0c7',text:'#3a1410',mute:'#8a4a40',bar:'#ffe0da',barText:'#7a4036' }, a: '#ff4d4d' },
      { n: 'Electric Lilac', g: 'vivid', c: { bg:'#f3ecff',box:'#ffffff',panel:'#ffffff',line:'#dcc8ff',text:'#240a45',mute:'#6a4a99',bar:'#e9dcff',barText:'#5f4390' }, a: '#8a2be2' },
      { n: 'Sunny Day', g: 'vivid', c: { bg:'#fffde7',box:'#ffffff',panel:'#ffffff',line:'#fff0a0',text:'#2a2400',mute:'#756a12',bar:'#fff7c2',barText:'#665c0f' }, a: '#f5a800' },
      { n: 'Sky Pop', g: 'vivid', c: { bg:'#e6f6ff',box:'#ffffff',panel:'#ffffff',line:'#b3e0ff',text:'#00233a',mute:'#2f6a92',bar:'#d2eeff',barText:'#2a5f85' }, a: '#0091ff' },
      { n: 'Fresh Lime', g: 'vivid', c: { bg:'#f4ffe0',box:'#ffffff',panel:'#ffffff',line:'#d6f59a',text:'#1a2b00',mute:'#527a12',bar:'#e8fbbd',barText:'#496d10' }, a: '#6cc800' },
      { n: 'Sunburst', g: 'vivid', c: { bg: '#fff1bd', box: '#fff9e8', panel: '#ffffff', line: '#f0d06d', text: '#2b1d00', mute: '#5f4a00', bar: '#ffe27f', barText: '#3d2c00' }, a: '#c24a00' },   // 1.59
      { n: 'Flamingo', g: 'vivid', c: { bg: '#ffdcea', box: '#fff2f7', panel: '#ffffff', line: '#f2a9c6', text: '#3a0a1f', mute: '#7e2a4a', bar: '#ffc2da', barText: '#4f1129' }, a: '#c80f55' },   // 1.59
      { n: 'Aqua Pop', g: 'vivid', c: { bg: '#d2f6ff', box: '#effcff', panel: '#ffffff', line: '#90d9ec', text: '#002a35', mute: '#1d5a6a', bar: '#afeeff', barText: '#00384a' }, a: '#0068b8' },   // 1.59
      { n: 'Lime Soda', g: 'vivid', c: { bg: '#e3ffcc', box: '#f4ffea', panel: '#ffffff', line: '#afe383', text: '#0f2900', mute: '#375c14', bar: '#cdf7a6', barText: '#1a3d00' }, a: '#2a8a00' },   // 1.59
      { n: 'Grape Soda', g: 'vivid', c: { bg: '#eadcff', box: '#f7f1ff', panel: '#ffffff', line: '#c5a9f3', text: '#1e0a3f', mute: '#53368a', bar: '#d9c5ff', barText: '#2e1460' }, a: '#6d22e0' },   // 1.59
      { n: 'Tangerine', g: 'vivid', c: { bg: '#ffdfc7', box: '#fff3e8', panel: '#ffffff', line: '#f4b98a', text: '#331300', mute: '#723a0f', bar: '#ffcca3', barText: '#4a1d00' }, a: '#c44d00' },   // 1.59
      { n: 'Neon Day', g: 'neon', c: { bg:'#ffffff',box:'#ffffff',panel:'#ffffff',line:'#e0e0e0',text:'#10002b',mute:'#4a3a70',bar:'#f5f0ff',barText:'#4a3a70' }, a: '#e100ff' },
      { n: 'Electric Cyan', g: 'neon', c: { bg:'#effcff',box:'#ffffff',panel:'#ffffff',line:'#a8ecfa',text:'#002933',mute:'#1f6a7d',bar:'#d4f7ff',barText:'#1c5f70' }, a: '#00b8d9' },
      { n: 'High Contrast', g: 'contrast', c: { bg: '#ffffff', box: '#ffffff', panel: '#ffffff', line: '#575757', text: '#000000', mute: '#2b2b2b', bar: '#ffffff', barText: '#1a1a1a' }, a: '#0050c8' },
      { n: 'Catppuccin Frappé Light', g: 'modern', c: { bg: '#e6e9ef', box: '#f5f6f9', panel: '#ffffff', line: '#c9cdd9', text: '#4c4f69', mute: '#5c5f77', bar: '#dce0e8', barText: '#5c5f77' }, a: '#687ffd' },
      { n: 'Tomorrow Light', g: 'classic', c: { bg: '#f7f7f6', box: '#ffffff', panel: '#ffffff', line: '#dcdcda', text: '#4d4d4c', mute: '#6a6a68', bar: '#ebebe9', barText: '#62625f' }, a: '#4778b9' },
      { n: 'Newsprint', g: 'classic', c: { bg: '#f2efe8', box: '#faf8f3', panel: '#fdfcf9', line: '#d9d4c7', text: '#1f1d19', mute: '#5e594e', bar: '#e8e4d8', barText: '#575246' }, a: '#c1590a' },
      { n: 'Sepia', g: 'classic', c: { bg: '#f4ecd8', box: '#faf3e1', panel: '#fdf8ea', line: '#dccfb0', text: '#433422', mute: '#6b5a41', bar: '#ebe1c8', barText: '#625239' }, a: '#a7692c' },
      { n: 'GitHub Soft', g: 'modern', c: { bg: '#f6f8fa', box: '#ffffff', panel: '#ffffff', line: '#d8dee4', text: '#24292f', mute: '#57606a', bar: '#eaeef2', barText: '#57606a' }, a: '#1c8a3c' },
      { n: 'Ash', g: 'mono', c: { bg: '#eeeeee', box: '#ffffff', panel: '#ffffff', line: '#d6d6d6', text: '#1a1a1a', mute: '#5c5c5c', bar: '#e7e7e7', barText: '#575757' }, a: '#777777' },
      { n: 'Concrete', g: 'mono', c: { bg: '#ececeb', box: '#ffffff', panel: '#ffffff', line: '#d5d4d3', text: '#1b1a18', mute: '#5d5c5b', bar: '#e5e4e3', barText: '#585756' }, a: '#cf7106' },
      { n: 'Linen', g: 'earth', c: { bg: '#f6f3ee', box: '#ffffff', panel: '#ffffff', line: '#e2dcd2', text: '#221c11', mute: '#685f4f', bar: '#f1ece4', barText: '#625a4b' }, a: '#d4470d' },
      { n: 'Oat', g: 'earth', c: { bg: '#f3f1ec', box: '#ffffff', panel: '#ffffff', line: '#dedad1', text: '#221d11', mute: '#656052', bar: '#eeeae2', barText: '#605a4e' }, a: '#b1810b' },
      { n: 'Sage', g: 'earth', c: { bg: '#f0f3ef', box: '#ffffff', panel: '#ffffff', line: '#d6ddd5', text: '#161f14', mute: '#586156', bar: '#e7ece6', barText: '#535c51' }, a: '#5b9847' },
      { n: 'Olive Light', g: 'earth', c: { bg: '#f2f3ec', box: '#ffffff', panel: '#ffffff', line: '#dcded1', text: '#1f2211', mute: '#626553', bar: '#ecede3', barText: '#5d5f4e' }, a: '#81911a' },
      { n: 'Latte Cream', g: 'earth', c: { bg: '#f7f4f0', box: '#ffffff', panel: '#ffffff', line: '#e2dbd5', text: '#221a11', mute: '#665c51', bar: '#f1ece7', barText: '#61574d' }, a: '#a8683c' },
      { n: 'Pastel Blue', g: 'pastel', c: { bg: '#eff4f8', box: '#ffffff', panel: '#ffffff', line: '#d1dbe6', text: '#111922', mute: '#4b5c6c', bar: '#e4ecf4', barText: '#475766' }, a: '#418be1' },
      { n: 'Pastel Green', g: 'pastel', c: { bg: '#edf8f1', box: '#ffffff', panel: '#ffffff', line: '#cfe5d8', text: '#112218', mute: '#4b6c59', bar: '#e2f3e9', barText: '#476654' }, a: '#369a6d' },
      { n: 'Seafoam', g: 'pastel', c: { bg: '#edf7f6', box: '#ffffff', panel: '#ffffff', line: '#d0e4e1', text: '#11221f', mute: '#4d6b66', bar: '#e3f2f0', barText: '#486560' }, a: '#1a9a88' },
      { n: 'Ocean Light', g: 'modern', c: { bg: '#edf4f8', box: '#ffffff', panel: '#ffffff', line: '#cfdee5', text: '#111c22', mute: '#4b616c', bar: '#e2edf3', barText: '#475c66' }, a: '#0891b2' },
      { n: 'Lilac Mist', g: 'modern', c: { bg: '#f1eef6', box: '#ffffff', panel: '#ffffff', line: '#d8d2e2', text: '#171122', mute: '#584f68', bar: '#e9e4f1', barText: '#544b62' }, a: '#7d5df0' },
      { n: 'Rose Quartz', g: 'modern', c: { bg: '#f8f0f2', box: '#ffffff', panel: '#ffffff', line: '#e4d2d7', text: '#221115', mute: '#6a4e55', bar: '#f3e5e9', barText: '#644a50' }, a: '#d6487a' },
      { n: 'Retro Paper', g: 'retro', c: { bg: '#f5e6c8', box: '#fbf0da', panel: '#fdf6e6', line: '#d9c294', text: '#3b2a14', mute: '#6a5330', bar: '#ecd9b0', barText: '#5e4a2a' }, a: '#d4470d' },
      { n: 'Old Terminal Light', g: 'retro', c: { bg: '#e8f5e9', box: '#f3fbf4', panel: '#ffffff', line: '#b8dcbc', text: '#0b3d12', mute: '#2f6b3a', bar: '#d4ecd7', barText: '#2a5f34' }, a: '#1b9e3a' },
      { n: 'Blue Contrast', g: 'contrast', c: { bg: '#ffffff', box: '#ffffff', panel: '#ffffff', line: '#4a4a4a', text: '#000000', mute: '#262626', bar: '#ffffff', barText: '#111111' }, a: '#0e6fff' },
      { n: 'Warm Contrast', g: 'contrast', c: { bg: '#fffdf5', box: '#ffffff', panel: '#ffffff', line: '#5c4a00', text: '#000000', mute: '#2e2500', bar: '#fffdf5', barText: '#1a1500' }, a: '#a46b00' },
      { n: 'Spotlight Ember', g: 'spot', c: { bg: '#fceee8', box: '#ffffff', panel: '#f9e5dc', line: '#e3c3b5', text: '#22120b', mute: '#624b41', bar: '#fbe4da', barText: '#624b41' }, a: '#d9441a' },
      { n: 'Spotlight Lime', g: 'spot', c: { bg: '#f6fce8', box: '#ffffff', panel: '#f0f9dc', line: '#d5e3b5', text: '#1c220b', mute: '#586241', bar: '#f1fbda', barText: '#586241' }, a: '#4d7c0f' },
      { n: 'Spotlight Sky', g: 'spot', c: { bg: '#e8f3fc', box: '#ffffff', panel: '#dcecf9', line: '#b5cee3', text: '#0b1822', mute: '#415362', bar: '#daecfb', barText: '#415362' }, a: '#0369a1' },
      { n: 'Spotlight Violet', g: 'spot', c: { bg: '#eee8fc', box: '#ffffff', panel: '#e5dcf9', line: '#c3b5e3', text: '#120b22', mute: '#4b4162', bar: '#e4dafb', barText: '#4b4162' }, a: '#6d28d9' },
      { n: 'Spotlight Pink', g: 'spot', c: { bg: '#fce8f5', box: '#ffffff', panel: '#f9dcee', line: '#e3b5d2', text: '#220b1a', mute: '#624156', bar: '#fbdaef', barText: '#624156' }, a: '#be185d' },
      { n: 'Spotlight Gold', g: 'spot', c: { bg: '#fcf6e8', box: '#ffffff', panel: '#f9f0dc', line: '#e3d5b5', text: '#221c0b', mute: '#625841', bar: '#fbf1da', barText: '#625841' }, a: '#b45309' }]
  };
  var lsGet = function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } };
  var lsSet = function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} };
  var presetAccent = lsGet('ix-pacc') !== '0', presetGroup = lsGet('ix-pgroup') || 'all';   // remembered in this browser
  var colorMode = '', pgSel = 'home';
  /* the preset gallery: group chips (remembered), then the presets of that group, or all of them under headings */
  /* the looks you saved (kept with your settings, so they are in every backup) are listed with the built-in ones */
  function presetList(m) {
    return PRESETS[m].concat((S.myPresets || []).map(function (mp) { return { n: mp.n, g: 'mine', c: Array.isArray(mp[m]) ? {} : JSON.parse(JSON.stringify(mp[m] || {})), a: mp.a || '' }; }));
  }
  function saveMine(list) {
    return api('settings', { settings: { myPresets: list } }).then(function (j) {
      if (!j.ok || !j.state) throw new Error(j.error || 'Could not save.');
      S.myPresets = j.state.myPresets || []; return S.myPresets;
    });
  }
  /* (1.65.0) a preset card's picture: a small page in its colours (the bar with its pages, two boxes with text, an accent button) */
  function miniPage(c, acc) {
    return '<span class="ix-pv" style="background:' + c.bg + ';border-color:' + c.line + '"><i style="background:' + c.bar + '"><em style="background:' + c.mute + '"></em><em style="background:' + acc + '"></em><em style="background:' + c.mute + '"></em><em style="background:' + c.mute + '"></em></i>' +
      '<b style="background:' + c.box + ';border-color:' + c.line + '"><em style="background:' + c.text + '"></em><em style="background:' + c.mute + '"></em><em style="background:' + c.mute + '"></em></b>' +
      '<b style="background:' + c.box + ';border-color:' + c.line + '"><em style="background:' + c.text + '"></em><em style="background:' + c.mute + '"></em></b><u style="background:' + acc + '"></u></span>';
  }
  /* (1.65.0) Surprise Me: a new colour mix, not one of the presets. One hue for the page, another for the accent; tried again until the
     text and the muted text are easy to read on the boxes (contrast 7 and 4.5, the rules the presets pass) and the accent stands out. */
  function hslHex(h, s, l) {
    s /= 100; l /= 100; var k = function (n) { return (n + h / 30) % 12; }, a = s * Math.min(l, 1 - l);
    var f = function (n) { return Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1))))).toString(16).padStart(2, '0'); };
    return '#' + f(0) + f(8) + f(4);
  }
  function luminance(hex) { var v = [1, 3, 5].map(function (i) { var x = parseInt(hex.substr(i, 2), 16) / 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; }
  function contrastOf(a, b) { var x = luminance(a), y = luminance(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
  var MIX_HUE = [[15, 'Ember'], [35, 'Amber'], [55, 'Gold'], [80, 'Lime'], [120, 'Moss'], [160, 'Jade'], [180, 'Teal'], [195, 'Lagoon'], [215, 'Ocean'], [235, 'Indigo'], [260, 'Violet'], [285, 'Plum'], [315, 'Orchid'], [340, 'Rose'], [361, 'Ember']];
  var MIX_MOOD = { dark: ['Dusk', 'Night', 'Haze', 'Deep', 'Midnight', 'Shadow', 'Velvet'], light: ['Morning', 'Mist', 'Paper', 'Cloud', 'Linen', 'Daylight', 'Breeze'] };
  function mixColors(mode) {
    var R = function (a, b) { return a + Math.random() * (b - a); };
    for (var tries = 0; tries < 40; tries++) {
      var h = Math.round(R(0, 360)), s = R(12, 32), ah = Math.round((h + R(120, 220)) % 360), c;
      if (mode === 'dark') c = { bg: hslHex(h, s, R(5, 9)), bar: hslHex(h, s, R(3, 6)), box: hslHex(h, s, R(10, 14)), panel: hslHex(h, s, R(13, 17)), line: hslHex(h, s * .9, R(20, 26)),
        text: hslHex(h, R(8, 20), R(87, 93)), mute: hslHex(h, R(6, 14), R(62, 70)), barText: hslHex(h, R(6, 14), R(62, 70)), accent: hslHex(ah, R(70, 90), R(60, 68)) };
      else c = { bg: hslHex(h, s, R(94, 97)), bar: hslHex(h, s, R(90, 93)), box: hslHex(h, s * .6, R(98, 100)), panel: hslHex(h, s * .6, R(97, 99)), line: hslHex(h, s * .8, R(82, 87)),
        text: hslHex(h, R(15, 30), R(10, 16)), mute: hslHex(h, R(8, 16), R(34, 40)), barText: hslHex(h, R(8, 16), R(34, 40)), accent: hslHex(ah, R(65, 85), R(38, 46)) };
      if (contrastOf(c.text, c.box) >= 7 && contrastOf(c.mute, c.box) >= 4.5 && contrastOf(c.mute, c.bg) >= 4.5 && contrastOf(c.accent, c.bg) >= 3) {
        var hn = MIX_HUE.filter(function (x) { return h < x[0]; })[0][1], md = MIX_MOOD[mode];
        return { n: hn + ' ' + md[Math.floor(Math.random() * md.length)], c: c, a: c.accent };
      }
    }
    return null;
  }
  /* (1.68.2) Appearance > Glass; (1.68.4) one glass for the whole site: the bar, the dock, the Home widgets and the places under Where.
     The real bar and the preview follow each move (preview); Save keeps it. */
  function pGlass(p) {
    draft.glassFx = canonGfx(draft.glassFx);
    var fx = draft.glassFx, val = function (k, d) { return typeof fx[k] === 'number' ? fx[k] : d; };
    var ua = navigator.userAgent, bends = !((/Safari/.test(ua) && !/Chrome/.test(ua)) || /Firefox/.test(ua));
    var picked = GPICKS.filter(function (k) { return gLook(canonGfx(k[2])) === gLook(fx); })[0];
    var slider = function (g) { var v = val(g[0], g[5]);
      return '<div class="ix-tsf ix-gxf"><label for="ix-gx-' + g[0] + '">' + g[1] + '<small>' + esc(g[2]) + '</small></label><div class="ix-tsr"><input type="range" id="ix-gx-' + g[0] + '" data-g="' + g[0] + '" min="' + g[3] + '" max="' + g[4] + '" step="1" value="' + v + '"><output>' + v + g[6] + '</output></div></div>'; };
    var sw = function (id, name, help, on, off) { return '<label class="ix-tg"><span>' + name + '<small>' + esc(help) + '</small></span><input type="checkbox" id="' + id + '"' + (on ? ' checked' : '') + (off ? ' disabled' : '') + '></label>'; };
    var photo = ROOT + 'web/home/starter/mountains.jpg';
    var side = '<div class="ix-apvh"><b>' + tr('Live Preview') + '</b></div><div class="ix-gpv" aria-hidden="true"><i class="ix-gpvb"><b></b><b></b><b></b><em></em></i>' +
          '<i class="ix-gpvc">6:13</i><i class="ix-gpvw"><b>' + tr('Note') + '</b><span>' + tr('Buy milk. Call the plumber on Monday.') + '</span></i><i class="ix-gpvd"><b></b><b></b><b></b><b></b><b></b></i></div>' +
      '<p class="ix-note">' + tr('The preview follows every change.') + ' ' + (bends ? tr('Liquid shows on the real glass (with Only Over Photos: on the start page).') : tr('This browser shows frosted glass: Liquid, Edge Width and Colour Fringe change nothing here; Chrome and Edge show them.')) + '</p>';
    var main = '<div class="ix-sect">' + tr('Your Glass') + '</div><div class="ix-autob ix-secb">' + rowCard({ ic: ICON.drop, k: '#06b6d4', title: tr('Glass'), desc: tr('One glass for the whole site: the top bar or the dock, the Home widgets, and the places you pick under Where.'), body:
        sw('ix-glass2', tr('Glass on the Bar'), tr('The top bar or the dock (not the sidebar). The Home widgets are always glass.'), draft.glass) }) +
      rowCard({ ic: ICON.bolt, k: '#f59e0b', title: tr('Quick Picks'), desc: tr('A starting point; everything below fine-tunes it. Solid is easiest to read on busy photos.'), body: seg('gpick', GPICKS.map(function (k) { return [k[0], k[1]]; }), picked ? picked[0] : '') }) + '</div>' +
      '<div class="ix-sect">' + tr('Details') + '</div><div class="ix-autob ix-secb">' + rowCard({ ic: ICON.sliders, k: '#f97316', title: tr('Fine-Tune'), desc: tr('Every glass on the site follows these.'), body:
        '<div class="ix-gxt"><span>' + tr('Tone') + '<small>' + tr('Auto follows the theme; Light and Dark keep one look.') + '</small></span>' + seg('gtone', [['0', tr('Auto')], ['1', tr('Light')], ['2', tr('Dark')]], String(val('tone', 0))) + '</div>' +
        GFX.filter(function (g) { return g[7] === 'fine'; }).map(slider).join('') }) +
      rowCard({ ic: ICON.sparkle, k: '#8b5cf6', title: tr('Liquid'), desc: tr('Bends what is under the edges of the glass, with a thin colour fringe. Over text it mirrors the words a little, so at first it shows only over the start page\'s photo.'), body:
        GFX.filter(function (g) { return g[7] === 'liquid'; }).map(slider).join('') +
        sw('ix-gphoto', tr('Only Over Photos'), tr('Liquid on the start page (the photo); plain glass on pages of text.'), val('photo', 1) === 1) }) + '</div>' +
      '<div class="ix-sect">' + tr('More Places') + '</div><div class="ix-autob ix-secb">' + rowCard({ ic: ICON.layers, k: '#14b8a6', title: tr('Where'), desc: tr('Glass in more places, each on its own switch. These stay easy to read: they keep most of their own colour.'), body:
        sw('ix-gwhome', tr('Home Widgets'), tr('Today, Countdown, Note, Calendar, Quote and the open widget.'), true, true) +
        GWHERE.map(function (w) { return sw('ix-g' + w[0], w[1], w[2], val(w[0], 0) === 1); }).join('') +
        '<div class="ix-acts"><button type="button" class="ix-btn" id="ix-gxr">' + tr('Reset to Default') + '</button></div>' }) + '</div>';
    apFrame(p, main, null, side);
    p.querySelector('.ix-gpv').style.backgroundImage = 'url("' + photo + '")';   // the start page's own mountain photo
    var setFx = function (k, v) { var o = Object.assign({}, draft.glassFx); o[k] = v; draft.glassFx = canonGfx(o); };
    var markPick = function () { var pk = GPICKS.filter(function (k) { return gLook(canonGfx(k[2])) === gLook(draft.glassFx); })[0];
      p.querySelectorAll('[data-seg="gpick"] button').forEach(function (b) { b.setAttribute('aria-pressed', pk && b.dataset.v === pk[0] ? 'true' : 'false'); }); };
    p.querySelector('#ix-glass2').onchange = function (e) { draft.glass = e.target.checked; preview(); };
    p.querySelector('#ix-gphoto').onchange = function (e) { setFx('photo', e.target.checked ? 1 : 0); preview(); };
    GWHERE.forEach(function (w) { p.querySelector('#ix-g' + w[0]).onchange = function (e) { setFx(w[0], e.target.checked ? 1 : 0); preview(); }; });
    bindSeg(p, function (k, v) {
      if (k === 'gtone') { setFx('tone', +v); preview(); return; }
      if (k !== 'gpick') return;
      var pk = GPICKS.filter(function (x) { return x[0] === v; })[0], o = Object.assign({}, draft.glassFx);
      GLOOK.forEach(function (key) { delete o[key]; }); Object.assign(o, pk ? pk[2] : {});
      draft.glassFx = canonGfx(o); preview(); var y = p.closest('.ix-pane') ? p.closest('.ix-pane').scrollTop : 0; pGlass(p); if (p.closest('.ix-pane')) p.closest('.ix-pane').scrollTop = y;
    });
    p.querySelectorAll('[data-g]').forEach(function (r) {
      var g = GFX.filter(function (x) { return x[0] === r.dataset.g; })[0];
      r.oninput = function () { setFx(g[0], +r.value); r.nextElementSibling.textContent = r.value + g[6]; markPick(); preview(); };
    });
    p.querySelector('#ix-gxr').onclick = function () { draft.glassFx = {}; preview(); pGlass(p); };
  }
  /* (1.86.10) the bar's part of Look as rows (Navigation Style, Tabs); pLook puts it in the page, bindBarPart wires it */
  function barPartHtml() {
    return '<div class="ix-autob ix-secb">' + barHtml() + rowCard({ ic: ICON.tabs, k: '#f97316', title: tr('Tabs'), desc: tr('The pages in your bar, in this order. Drag a tab to move it, and click a name to rename it. Home is your logo and site name.'),
      body: '<div class="ix-tabl" id="ix-tabl"></div><div class="ix-row"><button type="button" class="ix-btn" id="ix-tabreset">' + tr('Reset Names and Order') + '</button></div>' }) + '</div>';
  }
  function bindBarPart(p) {
    bindBar(p);
    tabEditor(p.querySelector('#ix-tabl'));
    p.querySelector('#ix-tabreset').onclick = function () { draft.pages = []; tabEditor(p.querySelector('#ix-tabl')); preview(); markDirty(true); };
  }
  /* Settings > Appearance > Look > Tabs (1.67.2; General > Tabs before 1.70.0, on Look since 1.78.0). Home is not listed: the logo and site name lead there.
     (1.84.13) Two groups: In the Bar (drag to move, Hide) and Hidden (Show puts the tab back at the end of the bar). Each tab says what its page is for,
     or the name it had before you renamed it. The list is the preview, so the strip that copied the bar is gone. */
  var GRIP = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6h.01M9 12h.01M9 18h.01M15 6h.01M15 12h.01M15 18h.01"/></svg>';
  var TAB_ABOUT = { links: tr('Bookmarks in tabs'), info: tr('Notes in boxes'), cards: tr('Card details, kept private'), tasks: tr('Lists, repeats and reminders'), files: tr('Locked files and share links'), tools: tr('Small tools that run in your browser') };
  function tabEditor(box) {
    var all = pageList(draft).map(function (q) { var d = PAGE_DEF.filter(function (x) { return x[0] === q[0]; })[0];
      return { id: q[0], name: q[1] === d[1] ? '' : q[1], hide: q[4], def: d[1], icon: d[3] }; });
    var home = all.filter(function (x) { return x.id === 'home'; })[0], list = all.filter(function (x) { return x.id !== 'home'; });
    // every change marks the window as changed at once: a drag ends without a click, so Save Settings stayed grey until another click (1.67.2)
    var keep = function () { draft.pages = (home ? [home] : []).concat(list).map(function (x) { return { id: x.id, name: x.name, hide: x.hide }; }); preview(); markDirty(true); };
    var tile = function (x) { return '<span class="ix-pgt" style="--c:' + K.pageColor(x.id) + '" aria-hidden="true">' + (K.pageTile(x.id) || svg(x.icon)) + '</span>'; };
    var about = function (x) { return x.name && x.name !== x.def ? tr('Renamed from {name}', { name: x.def }) : (TAB_ABOUT[x.id] || ''); };
    var shown = function () { return list.filter(function (x) { return !x.hide; }); };
    var dragFrom = -1;
    function row(x) {
      var i = list.indexOf(x);
      return '<div class="ix-pgr' + (x.hide ? ' off' : '') + '"' + (x.hide ? '' : ' draggable="true"') + ' data-i="' + i + '">' +
        (x.hide ? '<span class="ix-pgg"></span>' : '<span class="ix-pgg" title="' + tr('Drag to move') + '">' + GRIP + '</span>') + tile(x) +
        '<span class="ix-pgn"><input type="text" maxlength="20" value="' + esc(x.name) + '" placeholder="' + esc(x.def) + '" title="' + tr('Click to rename') + '" aria-label="' + esc(x.hide ? tr('Name of the tab {name}', { name: x.def }) : tr('Name of the tab {name} (Alt + Up or Down moves it)', { name: x.def })) + '" data-k="name">' +
        '<small class="ix-pgd">' + esc(about(x)) + '</small></span>' +
        '<button type="button" class="ix-pgb" data-k="' + (x.hide ? 'show' : 'hide') + '" aria-label="' + esc(x.hide ? tr('Show the tab {name}', { name: x.def }) : tr('Hide the tab {name}', { name: x.def })) + '">' + svg(x.hide ? ICON.plus : ICON.eyeoff) + '<span>' + (x.hide ? tr('Show') : tr('Hide')) + '</span></button></div>';
    }
    function draw() {
      var on = shown(), off = list.filter(function (x) { return x.hide; });
      box.innerHTML = '<div class="ix-tabh">' + tr('In the Bar') + '<b>' + on.length + '</b></div><div class="ix-tabg" data-g="on">' + on.map(row).join('') + '</div>' +
        '<div class="ix-tabh">' + tr('Hidden') + '<b>' + off.length + '</b></div><div class="ix-tabg" data-g="off">' + (off.length ? off.map(row).join('') : '<p class="ix-tabe">' + tr('Nothing hidden. A tab you hide waits here, ready to come back.') + '</p>') + '</div>';
    }
    function focusRow(x, sel) { var r = box.querySelector('.ix-pgr[data-i="' + list.indexOf(x) + '"] ' + sel); if (r) r.focus(); }
    function move(i, j) { if (j < 0 || j >= list.length || i === j || list[j].hide) return false; var x = list.splice(i, 1)[0]; list.splice(j, 0, x); draw(); keep(); return true; }
    box.oninput = function (e) {
      var r = e.target.closest('.ix-pgr'); if (!r || e.target.dataset.k !== 'name') return;
      var x = list[+r.dataset.i]; x.name = e.target.value.trim(); r.querySelector('.ix-pgd').textContent = about(x); keep();
    };
    box.onclick = function (e) {
      var b = e.target.closest('.ix-pgb'); if (!b) return;
      var x = list[+b.closest('.ix-pgr').dataset.i];
      if (b.dataset.k === 'hide') {
        if (shown().length === 1) { toast('Keep at least one tab.'); return; }
        x.hide = true;
      } else {   // back at the end of the bar, where you can see it come back
        var last = list.indexOf(shown().pop()); list.splice(list.indexOf(x), 1); list.splice(last + 1, 0, x); x.hide = false;
      }
      draw(); keep(); focusRow(x, '.ix-pgb');
    };
    // from the keyboard: Alt + Up or Down on a tab's name moves it one place among the shown tabs, and the name keeps the focus
    box.onkeydown = function (e) {
      if (!e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
      var r = e.target.closest('.ix-pgr'); if (!r) return;
      var x = list[+r.dataset.i], on = shown(), k = on.indexOf(x), y = on[k + (e.key === 'ArrowUp' ? -1 : 1)]; if (k < 0 || !y) return;
      e.preventDefault(); if (move(list.indexOf(x), list.indexOf(y))) focusRow(x, 'input[data-k=name]');
    };
    var target = function (e) { var r = e.target.closest('.ix-pgr'); return r && !r.classList.contains('off') ? r : null; };
    box.ondragstart = function (e) { var r = e.target.closest && e.target.closest('.ix-pgr'); if (!r || r.classList.contains('off') || e.target.tagName === 'INPUT') return; dragFrom = +r.dataset.i; r.classList.add('drag'); try { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', r.dataset.i); } catch (er) {} };
    box.ondragover = function (e) {
      if (dragFrom < 0) return; var r = target(e); if (!r) return; e.preventDefault();
      box.querySelectorAll('.over').forEach(function (x) { if (x !== r) x.classList.remove('over'); }); if (+r.dataset.i !== dragFrom) r.classList.add('over');
    };
    box.ondrop = function (e) { var r = target(e); if (dragFrom >= 0 && r) { e.preventDefault(); move(dragFrom, +r.dataset.i); } dragFrom = -1; };
    box.ondragend = function () { dragFrom = -1; box.querySelectorAll('.drag,.over').forEach(function (x) { x.classList.remove('drag'); x.classList.remove('over'); }); };
    draw();
  }
  /* Settings > Notifications (1.89.13; Phone Notifications and Telegram were two pages): where they go (your devices, turned on where you hold
     them, and your own Telegram bot), what you get (each kind once, a switch for each place), what only the bot can do, and the schedule
     both need. Everything saves straight away. */
  function hourLabel(h) { return K.loc ? new Intl.DateTimeFormat(K.loc, { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' }).format(new Date(Date.UTC(2026, 0, 1, h))) : (h % 12 || 12) + ':00 ' + (h < 12 ? 'AM' : 'PM'); }
  function hourSel(id, hour, label) {
    return '<select id="' + id + '" class="ix-sel" aria-label="' + label + '">' + Array.apply(null, Array(24)).map(function (x, h) { return '<option value="' + h + '"' + (hour === h ? ' selected' : '') + '>' + esc(tr('At {time}', { time: hourLabel(h) })) + '</option>'; }).join('') + '</select>';
  }
  function schedRunning(n) { return !!(n.cronLast && n.now - n.cronLast < 1800); }
  function schedWarn(n) {
    return (n.cronLast ? tr('<b>The schedule has stopped.</b> It last ran {when}, so nothing goes out on time.', { when: esc(ago(n.cronLast)) }) : tr('<b>No schedule yet.</b> Messages only go out while one of your pages is open.')) +
      ' <button type="button" class="ix-linkbtn" data-go="sch">' + tr('Show the Command') + '</button>';
  }
  function schedBox(n) {
    return '<p>' + tr('In your hosting panel (cPanel › Cron Jobs), add this to run <b>every 5 minutes</b>:') + '</p>' +
      linkField({ id: 'nt-cmd', value: n.cronCmd, prefix: tr('Cron'), readonly: true, label: tr('Cron job command'), cls: 'ix-uf-gap' }) +   // (1.69.1) the link field
      '<p>' + tr('If your host only accepts a web address, use this one instead and keep it private:') + '</p>' +
      // the key in the address shows as dots; Copy gives the whole line
      linkField({ id: 'nt-url', value: n.cronUrl, show: String(n.cronUrl).replace(/([?&]key=)[^&]+/, '$1•••••'), prefix: 'curl', readonly: true,
        copyText: 'curl -s "' + n.cronUrl + '"', label: tr('Cron job web address'), cls: 'ix-uf-gap' });
  }
  function pushReg() {   // the worker that shows them (web/hub/share-sw.js), once it is running
    return navigator.serviceWorker.register(K.ROOT + 'web/hub/share-sw.js', { scope: K.ROOT + 'web/hub/' }).then(function (r) {
      var w = r.active || r.waiting || r.installing; if (!w || w.state === 'activated') return r;
      return new Promise(function (res) { w.addEventListener('statechange', function () { if (w.state === 'activated') res(r); }); });
    });
  }
  /* asks the browser's push service for an address made for this site's key, and gives it to the site. again: it was on before (after a new login) */
  function pushOn(key, again) {
    var raw = Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), function (c) { return c.charCodeAt(0); });
    return pushReg().then(function (r) {
      return r.pushManager.getSubscription().then(function (s) {
        var k = s && s.options && s.options.applicationServerKey, same = k && String(new Uint8Array(k)) === String(raw);
        return !s || same ? s : s.unsubscribe().then(function () { return null; });
      }).then(function (s) { return s || r.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: raw }); });
    }).then(function (s) { return api('push_on', { sub: s.toJSON(), again: !!again }); }).then(function (j) { if (j.ok) K.push().id(j.id); return j; });
  }
  function pushOff() {
    var push = K.push(), id = push.id(); push.id(null);
    return pushReg().then(function (r) { return r.pushManager.getSubscription(); }).then(function (s) { return s && s.unsubscribe(); }).catch(function () {}).then(function () { return api('push_off', { id: id }); });
  }
  function pNotify(p) {
    p.innerHTML = spinRow();
    var push = K.push(), n, u, chats = null, jump = TABSEL.notifications || ''; delete TABSEL.notifications;
    var opened = { setup: jump === 'setup' || undefined, sch: jump === 'schedule', ask: jump === 'ask' };
    var apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);   // an iPad says it is a Mac
    var BK_TXT = { 1: tr('Every day'), 3: tr('Every 3 days'), 7: tr('Every week'), 14: tr('Every 2 weeks'), 30: tr('Every month') };
    var CMDS = [[tr('See What Is Coming'), [['/today', tr('Overdue and today, with Done buttons')], ['/week', tr('The next 7 days')], ['/next', tr('The next 10 tasks')], ['/status', tr('A quick check of the site')]]],
      [tr('Get Things Done'), [['/add Netflix 649 monthly 5 Nov', tr('A new task. Price, repeat, date and time are optional')], ['/done Netflix', tr('Mark a task done')], ['/snooze Netflix 2h', tr('Pause its reminders')], ['/backup', tr('Send a backup file now')]]]];
    var btn = function (id, t, x) { return '<button type="button" class="ix-btn' + (x === 'pri' ? ' pri' : '') + '" id="' + id + '">' + t + '</button>'; };
    var xbtn = function (o, t, c, x) { return '<button type="button" class="ix-btn' + (x || '') + '" id="nt-x-' + o + '" data-xo="' + o + '" data-xc="' + c + '">' + t + '</button>'; };
    var pill = function (t, k) { return ' <span class="ix-pill ' + (k || '') + '">' + t + '</span>'; };
    var isMine = function (d) { return d.id === push.id(); };
    /* what this device can do now: [title, text, button, what is under it] */
    function here() {
      var others = u.devices.filter(function (d) { return !isMine(d); }).length;
      if (u.devices.some(isMine)) return [tr('Your Devices'), others ? tr('This device and {n} other get them, also when the site is closed.|This device and {n} others get them, also when the site is closed.', { n: others }) : tr('This device gets them, also when the site is closed.'), btn('pu-test', tr('Send a Test'))];
      if (u.note) return [tr('Not in the Demo'), esc(trm(u.note)), ''];   // website/demo/sw.js adds the note
      if (!u.can) return [tr('Your Server Can’t Send Them Yet'), tr('PHP needs the curl and openssl extensions. Ask your host to turn them on.'), btn('pu-health', tr('Open Health'))];
      if (!window.isSecureContext) return [tr('Your Site Needs HTTPS First'), tr('Browsers only allow notifications on a secure address.'), btn('pu-health', tr('Open Health'))];
      if (!push.can() && apple) return [tr('Add the Site to Your Home Screen First'), tr('An iPhone or iPad only shows notifications from sites on its home screen.'), '',
        '<ol class="ix-pusteps"><li>' + tr('In Safari, press <b>Share</b>, then <b>Add to Home Screen</b>.') + '</li><li>' + tr('Open the site from its new icon and log in.') + '</li><li>' + tr('Come back to this page there and press <b>Turn On</b>.') + '</li></ol><p class="ix-note">' + tr('This needs iOS 16.4 or newer.') + '</p>'];
      if (!push.can()) return [tr('This Browser Can’t Show Notifications'), tr('Try Chrome, Edge, Firefox or Safari.'), ''];
      if (Notification.permission === 'denied') return [tr('Notifications Are Blocked Here'), tr('Allow them for this site in your browser’s or phone’s settings, then reload this page.'), ''];
      return [tr('Get Notifications on This Device'), tr('Straight from your site. No other app needed.'), btn('pu-on', tr('Turn On'), 'pri')];
    }
    function deviceList() {
      return '<div class="ix-ntd">' + u.devices.map(function (d) {
        var me = isMine(d);
        return '<div><span><b>' + esc(d.name) + '</b><small>' + (me ? tr('This device.') + ' ' : '') + esc(tr('Added {when}.', { when: ago(d.added) })) + ' ' + (d.last ? esc(tr('Last notification {when}.', { when: ago(d.last) })) : tr('Nothing sent yet.')) + '</small></span>' +
          (me ? btn('pu-off', tr('Turn Off')) : '<button type="button" class="ix-btn" data-rm="' + esc(d.id) + '" aria-label="' + esc(tr('Remove {name}', { name: d.name })) + '">' + tr('Remove') + '</button>') + '</div>';
      }).join('') + '</div>';
    }
    function setup() {
      var d1 = !!n.hasToken, d2 = !!n.chat;
      // (1.78.1) each step has its number, what to do and its state on the left, the fields and buttons on the right
      var step = function (num, done, open, title, desc, body) {
        return '<div class="ix-srow' + (done ? ' done' : '') + '"><div class="ix-srow-h"><span class="ix-srow-n">' + (done ? '✓' : num) + '</span><div><div class="ix-srow-t">' + title + pill(done ? tr('Done') : open ? tr('Next') : tr('Waiting'), done ? 'good' : open ? 'warn' : '') + '</div><div class="ix-srow-d">' + desc + '</div></div></div><div class="ix-srow-b">' + body + '</div></div>';
      };
      return step(1, d1, !d1, tr('Create Your Bot'), d1 ? esc(n.tokenHint ? tr('Token saved ({hint}). Paste a new one to replace it.', { hint: n.tokenHint }) : tr('Token saved. Paste a new one to replace it.')) :
          tr('In Telegram, open {bot}, send {command} and answer its questions. It gives you a <b>token</b>, a long line of letters and numbers. Paste it here.', { bot: '<b>@BotFather</b>', command: '<code>/newbot</code>' }),
          '<div class="ix-fact ix-fbot"><div class="ix-fd ix-fdw"><label for="nt-tok">' + tr('Bot Token') + '</label><input type="password" id="nt-tok" autocomplete="off" spellcheck="false" placeholder="' + esc(n.tokenHint || '123456789:AAE…') + '"></div>' +
            '<button type="button" class="ix-btn' + (d1 ? '' : ' pri') + '" id="nt-st">' + (d1 ? tr('Replace Token') : tr('Save Token')) + '</button>' + (d1 ? '<button type="button" data-hold class="ix-btn" id="nt-rm">' + tr('Remove') + '</button>' : '') + '</div>' +
            '<p class="ix-note">' + tr('It stays on your server and is only used to talk to Telegram.') + '</p>') +
        step(2, d2, d1, tr('Connect Your Chat'), d2 ? tr('Connected to {name}. To use another chat, send {command} from it and look again.', { name: '<b>' + esc(n.chatName || n.chat) + '</b>', command: '<code>/start</code>' }) :
          tr('Open your new bot in Telegram, send it {command}, then press <b>Find My Chat</b>.', { command: '<code>/start</code>' }),
          '<div class="ix-row"><button type="button" class="ix-btn' + (d1 && !d2 ? ' pri' : '') + '" id="nt-find"' + (d1 ? '' : ' disabled') + '>' + tr('Find My Chat') + '</button></div>' +
            (chats && chats.length > 1 ? '<div class="ix-row" style="margin-top:10px">' + chats.map(function (c) { return '<button type="button" class="ix-btn" data-chat="' + esc(c.id) + '" data-name="' + esc(c.name) + '">' + esc(tr('Use {name}', { name: c.name || c.id })) + '</button>'; }).join('') + '</div>' : ''));
    }
    /* only what is wrong gets a line of its own */
    function wrongs(used, running, tg) {
      var rows = [], hi = n.hookInfo || {}, line = function (t) { rows.push(checkRow('warn', '!', '', t)); };
      if (used && !running) line(schedWarn(n));
      if (u.devices.length && u.lastError) line('<b>' + tr('Last problem on your devices:') + '</b> ' + esc(trm(u.lastError)));
      if (tg && n.lastError) line('<b>' + tr('Last problem in Telegram:') + '</b> ' + esc(trm(n.lastError)));
      if (tg && n.bkEvery && n.bkError) line('<b>' + tr('The last backup to Telegram failed:') + '</b> ' + esc(trm(n.bkError)));
      if (tg && n.hook && hi.error) line('<b>' + tr('Instant replies have a problem:') + '</b> ' + esc(hi.error) + (hi.errorAt ? ' (' + esc(ago(hi.errorAt)) + ')' : ''));
      return rows.length ? '<div class="ix-checks">' + rows.join('') + '</div>' : '';
    }
    function draw(err) {
      var h = here(), dev = u.devices.length > 0, off = (S.off || []).indexOf('telegram') >= 0, tg = !off && !!(n.hasToken && n.chat), running = schedRunning(n);
      if (opened.setup === undefined && n.hasToken && !n.chat) opened.setup = true;   // half way: the next step is in view
      var had = document.activeElement, keep = had && p.contains(had) ? (had.dataset.k ? '[data-k="' + had.dataset.k + '"]' : had.dataset.u ? '[data-u="' + had.dataset.u + '"]' : had.id ? '#' + had.id : '') : '';   // the page is drawn again after each save: the keyboard stays where it was
      var head = function (id, t) { return '<div class="ix-sect" id="ix-nt-' + id + '">' + t + '</div>'; };
      var sw = function (at, k, label, on, can) { return '<input type="checkbox" class="ix-sw" data-' + at + '="' + k + '" aria-label="' + label + '"' + (on && can ? ' checked' : '') + (can ? '' : ' disabled') + '>'; };
      var kind = function (k, ic, c, title, desc) {
        return '<div class="ix-ntr"><div class="ix-ntt"><i style="--c:' + c + '" aria-hidden="true">' + svg(ic) + '</i><b>' + title + '</b><small>' + desc + '</small></div><span>' + sw('u', k, tr('{name} on Your Devices', { name: title }), u[k], dev) + '</span>' +
          (off ? '' : '<span class="tg">' + sw('k', k, tr('{name} in Telegram', { name: title }), n[k], tg) + '</span>') + '</div>';
      };
      var col = function (c, ic, t) { return '<span aria-hidden="true"><i style="--c:' + c + '">' + svg(ic) + '</i>' + t + '</span>'; };
      p.innerHTML = '<div class="ix-ntf">' + head('where', tr('Where They Go')) + '<div class="ix-autob ix-secb">' +
          rowCard({ cls: 'ix-ntme', ic: ICON.device, k: '#8b5cf6', title: h[0] + (dev ? pill(u.devices.length, 'good') : ''), desc: h[1], act: h[2] + (dev && !h[3] ? xbtn('dev', tr('Devices'), tr('Close')) : ''), body: (h[3] || '') + (dev ? deviceList() : ''), hide: !h[3] }) +
          (off ? rowCard({ cls: 'ix-nttg', ic: ICON.send, k: SEC_TILE.telegram[0], title: 'Telegram' + pill(tr('Off')), desc: tr('Turned off in Features, so the bot sends and answers nothing.'), act: btn('nt-feat', tr('Open Features')) }) :
            rowCard({ cls: 'ix-nttg', ic: ICON.send, k: SEC_TILE.telegram[0], title: tg ? 'Telegram' + (n.on ? pill(tr('On'), 'good') : pill(tr('Paused'), 'warn')) : n.hasToken ? tr('One More Step: Connect Your Chat') : 'Telegram',
              desc: tg ? (n.on ? esc(tr('Sends to {name}.', { name: n.chatName || n.chat })) + ' ' + (n.lastSent ? esc(tr('Last message {when}.', { when: ago(n.lastSent) })) : tr('Nothing sent yet.')) : tr('Paused: the bot still answers you, but sends nothing by itself.')) : tr('Your own bot. It can answer you and send backups too. It takes about two minutes.'),
              act: (tg ? btn('nt-test', tr('Send a Test')) + xbtn('setup', tr('Setup'), tr('Close')) + sw('k', 'on', tr('Telegram Messages'), n.on, true) : xbtn('setup', tr('Set Up'), tr('Close'), dev ? '' : ' pri')), body: setup(), hide: true })) + '</div>' +
        (err ? '<p class="ix-err" role="alert">' + esc(trm(err)) + '</p>' : '') + wrongs(dev || (tg && n.on), running, tg) +
        '<div class="ix-autob ix-ntm' + (off ? ' one' : '') + (tg && !n.on ? ' paused' : '') + '" id="ix-nt-what"><div class="ix-ntr ix-nth"><h3>' + tr('What You Get') + '</h3>' + col('#8b5cf6', ICON.device, tr('Devices')) + (off ? '' : col(SEC_TILE.telegram[0], ICON.send, 'Telegram')) + '</div>' +
          '<div class="ix-ntg"><h4>' + tr('Every Day') + '</h4>' + hourSel('nt-hour', u.hour, tr('When the daily notifications go out')) + '<small>' + esc(tr('{zone} time', { zone: String(n.tz).replace(/_/g, ' ') })) + '</small></div>' +
          kind('tasks', ICON.check, '#f43f5e', tr('Daily Digest'), tr('What is overdue, due today and coming up.')) +
          kind('backup', ICON.archive, '#f97316', tr('Backup Reminder'), tr('When a backup is due, or Cloud Backup fails.')) +
          kind('secsum', ICON.shield, '#22c55e', tr('Security Summary'), tr('Only after a day with wrong passwords.')) +
          '<div class="ix-ntg"><h4>' + tr('Straight Away') + '</h4></div>' +
          kind('timed', ICON.clock, '#8b5cf6', tr('Due Now'), tr('When the time of a task comes.')) +
          kind('login', ICON.key || ICON.lock, '#eab308', tr('Login Alerts'), tr('Logins, password changes and restores.')) + '</div>' +
        (tg ? head('ask', tr('Only in Telegram')) + '<div class="ix-autob ix-secb">' +
          rowCard({ ic: ICON.bolt, k: '#14b8a6', title: tr('Instant Replies'), desc: n.hook ? tr('Your bot answers within a second, and Approve logs you in at once.') : tr('Off. Your bot still answers, but within a few minutes.') + (S.https ? '' : ' ' + tr('Turning this on needs your site on https.')),
            act: '<input type="checkbox" class="ix-sw" id="nt-hook" aria-label="' + tr('Instant Replies') + '"' + (n.hook ? ' checked' : '') + '>' }) +
          rowCard({ ic: ICON.check, k: '#f43f5e', title: tr('Digest Now'), desc: tr('Today’s tasks in your chat, without waiting for the hour.'), act: btn('nt-today', tr('Send It Now')) }) +
          rowCard({ ic: ICON.down, k: '#6366f1', title: tr('Backup File'), desc: n.bkEvery ? tr(n.encReady ? '{often}: the whole site as one file, locked.' : '{often}: the whole site as one file. Not locked: set a passphrase in Security.', { often: BK_TXT[n.bkEvery] || tr('On') }) + (n.bkLast ? ' ' + esc(tr('Last one {when}.', { when: ago(n.bkLast) })) : '') : tr('Off. It can send the whole site as one file.'), act: btn('nt-bk', tr('Change')) }) +
          rowCard({ cls: 'ix-ntask', ic: ICON.log, k: '#64748b', title: tr('What You Can Ask'), desc: tr('{list} and {n} more command.|{list} and {n} more commands.', { list: '/today, /week, /add', n: CMDS[0][1].length + CMDS[1][1].length - 3 }), act: xbtn('ask', tr('Show'), tr('Hide')), hide: true,
            body: '<div class="ix-cmds">' + CMDS.map(function (g) {
              return '<div><h4>' + g[0] + '</h4>' + g[1].map(function (c) {
                return '<button type="button" class="ix-cmdc" data-cmd="' + esc(c[0]) + '" aria-label="' + esc(tr('Copy {name}', { name: c[0] })) + ': ' + esc(c[1]) + '"><span><code>' + esc(c[0]) + '</code><small>' + esc(c[1]) + '</small></span>' + svg(ICON.copy) + '</button>'; }).join('') + '</div>'; }).join('') + '</div>' +
              '<div class="ix-cmdn"><p>' + tr('Type {key} in your chat and Telegram lists these for you. Press one here to copy it. Only your own chat is answered.', { key: '<code>/</code>' }) + '</p>' +
              (n.hook ? '<details class="ix-how"><summary>' + tr('Behind Cloudflare?') + '</summary><p>' + tr('If replies stop, add a WAF rule that skips {path}.', { path: '<code>/web/hub/core/telegram.php</code>' }) + '</p></details>' : '') + '</div>' }) + '</div>' : '') +
        head('how', tr('How It Works')) + '<div class="ix-autob ix-secb">' +
          rowCard({ ic: ICON.clock, k: '#3b82f6', title: tr('Schedule') + (running ? pill(tr('Running'), 'good') : n.cronLast ? pill(tr('Stopped'), 'warn') : pill(tr('Not Set Up'), 'warn')),
            desc: (n.cronLast ? esc(tr('Last ran {when}.', { when: ago(n.cronLast) })) + ' ' : '') + tr('A small job on your host sends everything on time.'), act: xbtn('sch', tr('Show the Command'), tr('Hide the Command')),
            body: schedBox(n) + (tg ? '<div class="ix-row">' + btn('nt-now', tr('Check Now')) + '<span class="ix-note">' + tr('Sends what is due in Telegram right now.') + '</span></div>' : ''), hide: true }) +
          rowCard({ ic: ICON.lock, k: '#22c55e', title: tr('Private'), desc: tr('On your devices, each one is encrypted: Apple, Google, Mozilla and Microsoft pass it on but can’t read it. Logging out stops them on that device. Telegram can read what your bot sends.') }) + '</div></div>';
      bindRows(p, opened);
      if (keep) { var kf = p.querySelector(keep); if (kf) kf.focus({ preventScroll: true }); }
      if (jump) { var jt = p.querySelector({ schedule: '#nt-x-sch', ask: '#ix-nt-ask', what: '#ix-nt-what' }[jump] || '#none'); if (jt) jt.scrollIntoView({ block: jump === 'schedule' ? 'center' : 'start' }); jump = ''; }
      bind();
    }
    /* the answer is the new state of one of the two; an error is said, and the page shows what is saved */
    function call(action, body, b, wait) {
      if (b) b.disabled = true;
      return api(action, body || {}, null, wait).then(function (j) {
        if (b) b.disabled = false;
        var was = u.devices.length + ' ' + n.on + n.chat;
        if (j && j.devices) u = j; else if (j && j.cronCmd) { n = j; u.hour = j.hour; }
        if (was !== u.devices.length + ' ' + n.on + n.chat) ovFresh();
        if (!j || !j.ok) { var e = (j && j.error) || 'Something went wrong.'; draw(e); toast(e, true); return null; }
        return j;
      }, function () {   // no answer in time (a slow host, or the connection dropped): the action may still have worked
        if (b) b.disabled = false;
        draw(); toast('The site did not answer. Check your connection, and look whether it arrived before you try again.', true); return null;
      });
    }
    function bind() {
      var on = function (sel, fn) { var b = p.querySelector(sel); if (b) b.onclick = function () { fn(b); }; };
      var say = function (j, t) { if (j) { draw(); toast(t); } return j; };
      on('#pu-health', function () { go('health/' + (u.can ? 'https' : 'server')); });
      on('#nt-feat', function () { go('features'); });
      on('#nt-bk', function () { go('backup'); });
      p.querySelectorAll('[data-go=sch]').forEach(function (x) { x.onclick = function () { var o = p.querySelector('#nt-x-sch'); if (o.getAttribute('aria-expanded') !== 'true') o.click(); o.scrollIntoView({ block: 'center', behavior: 'smooth' }); o.focus({ preventScroll: true }); }; });
      // your devices
      on('#pu-on', function (b) {
        b.disabled = true;
        Promise.resolve(Notification.requestPermission()).then(function (r) {
          if (r !== 'granted') { draw(); if (r !== 'denied') toast('Nothing changed. Press Turn On again and choose Allow.'); return; }
          return pushOn(u.key).then(function (j) { if (!j.ok) { draw(); toast(j.error || 'Something went wrong.', true); return; } u = j; draw(); ovFresh(); toast('This device gets notifications now.'); });
        }).catch(function () { draw(); toast('This browser could not set up notifications. In Brave, first turn on “Use Google services for push messaging” in its settings.', true); });
      });
      on('#pu-off', function (b) { b.disabled = true; pushOff().then(function (j) { if (j.ok) { u = j; ovFresh(); toast('Notifications are off on this device.'); } draw(); }, function () { draw(); toast('The site did not answer. Try again.', true); }); });
      on('#pu-test', function (b) { call('push_test', { id: push.id() }, b).then(function (j) { say(j, 'Test sent. It shows in a few seconds.'); }); });
      p.querySelectorAll('[data-rm]').forEach(function (b) { b.onclick = function () { call('push_off', { id: b.dataset.rm }, b).then(function (j) { say(j, 'Device removed.'); }); }; });
      // what you get
      p.querySelectorAll('[data-u]').forEach(function (c) { c.onchange = function () { var o = {}; o[c.dataset.u] = c.checked; call('push_save', o).then(function (j) { say(j, 'Saved.'); }); }; });
      p.querySelectorAll('[data-k]').forEach(function (c) { c.onchange = function () { var o = {}; o[c.dataset.k] = c.checked; call('notify_save', o).then(function (j) { say(j, c.dataset.k !== 'on' ? 'Saved.' : n.on ? 'Telegram messages are on.' : 'Telegram messages are paused.'); }); }; });
      p.querySelector('#nt-hour').onchange = function (e) { call('notify_save', { hour: +e.target.value }).then(function (j) { say(j, 'Daily notifications at ' + hourLabel(u.hour) + '.'); }); };
      // Telegram
      var tok = p.querySelector('#nt-tok');
      on('#nt-st', function (b) { if (!tok.value.trim()) { tok.focus(); return; } call('notify_save', { token: tok.value.trim() }, b).then(function (j) { chats = null; opened.setup = true; say(j, 'Token saved. Now send /start to your bot and press Find My Chat.'); }); });
      on('#nt-rm', function (b) { call('notify_save', { clearToken: true }, b).then(function (j) { say(j, 'Bot removed. Telegram gets nothing now.'); }); });
      on('#nt-find', function (b) {
        call('notify_find', {}, b).then(function (j) {
          if (!j) return;
          chats = j.chats || []; var none = ('No messages found. Open your bot in Telegram, send /start, then try again.');
          draw(chats.length ? '' : none); toast(!chats.length ? none : chats.length === 1 ? 'Found your chat. Send a Test shows that it works.' : 'Several chats wrote to the bot. Pick yours.', !chats.length);
        });
      });
      p.querySelectorAll('[data-chat]').forEach(function (b) { b.onclick = function () {
        call('notify_save', { chat: b.dataset.chat }, b).then(function (j) { if (j) call('notify_test', { chatName: b.dataset.name }).then(function (k) { chats = null; say(k, 'Chat saved and a test message sent.'); }); });
      }; });
      on('#nt-test', function (b) { call('notify_test', {}, b).then(function (j) { say(j, 'Test message sent. Check Telegram.'); }); });
      on('#nt-now', function (b) { call('notify_run', {}, b).then(function (j) { say(j, (j && j.note) || 'Done.'); }); });
      on('#nt-today', function (b) { b.textContent = tr('Sending…'); call('notify_today', {}, b, { timeout: 30000 }).then(function (j) { b.textContent = tr('Send It Now'); if (j) toast('Sent. Check Telegram.'); }); });
      var hk = p.querySelector('#nt-hook');
      if (hk) hk.onchange = function () { call('tg_hook', { on: hk.checked }, hk).then(function (j) { say(j, n.hook ? 'Instant replies are on. Send /help to your bot to try it.' : 'Instant replies are off; the site checks every few minutes.'); }); };
      // press a command to copy it
      p.querySelectorAll('[data-cmd]').forEach(function (b) { b.onclick = function () {
        var t = b.dataset.cmd, sv = b.querySelector('path'), ok = function () { b.classList.add('ok'); sv.setAttribute('d', ICON.check); toast('Copied ' + t); clearTimeout(b.__t); b.__t = setTimeout(function () { b.classList.remove('ok'); sv.setAttribute('d', ICON.copy); }, 1600); };
        copyText(t, function (done) { if (done) ok(); else toast('Could not copy. Select the command and press Ctrl+C.', true); });
      }; });
    }
    Promise.all([api('notify'), api('push')]).then(function (r) {
      var bad = r.filter(function (x) { return !x || !x.ok; })[0];
      if (bad || !r[0] || !r[1]) { p.innerHTML = '<p class="ix-err">' + esc(trm((bad && bad.error) || 'Could not load.')) + '</p>'; return; }
      n = r[0]; u = r[1];
      if (push.id() && u.mine !== push.id() && u.key && push.can() && Notification.permission === 'granted') return pushOn(u.key, true).then(function (j) { if (j.ok) u = j; draw(); }, function () { draw(); });   // it was on here before the last login
      draw();
    }, function () { p.innerHTML = '<p class="ix-err">' + tr('Could not load. Check your connection.') + '</p>'; });
  }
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


  /* ---------- Changelog: web/hub/docs/CHANGELOG.md, read through the API (the docs folder is closed to browsers).
     (1.88.0) its versions are drawn as the timeline of Settings > Updates (70-updates.js) ---------- */
  var CL = null;             // the parsed file (kept while Settings is open)
  function mdInline(src) {                // everything is escaped first; only code, bold, italic and web links are turned back into markup
    // (1.87.0) code is set aside first, so bold around a code word works too ("**Never delete `site-data`.**")
    var codes = [], t = esc(String(src).replace(/\u0000/g, '').replace(/`([^`]+)`/g, function (m, c) { codes.push(c); return '\u0000' + (codes.length - 1) + '\u0000'; }));
    t = t.replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/(^|[^*\w])\*([^*\s][^*]*)\*(?![\w*])/g, '$1<i>$2</i>');
    t = t.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
    return t.replace(/\u0000(\d+)\u0000/g, function (m, n) { return '<code>' + esc(codes[+n]) + '</code>'; });
  }
  function mdBlocks(md) {
    var L = String(md).replace(/\r/g, '').split('\n'), out = [], i = 0, stack = [];
    var closeTo = function (n) { while (stack.length > n) out.push('</li></' + stack.pop() + '>'); };
    while (i < L.length) {
      var ln = L[i], m;
      if (/^```/.test(ln)) {                                           // a code block
        closeTo(0); var code = []; i++;
        while (i < L.length && !/^```/.test(L[i])) code.push(L[i++]);
        i++; out.push('<pre><code>' + esc(code.join('\n')) + '</code></pre>'); continue;
      }
      if ((m = /^(\s*)([-*]|\d+\.)\s+(.*)$/.exec(ln))) {               // a list item; two spaces of indent = one level deeper
        var lvl = Math.floor(m[1].length / 2) + 1, tag = /\d/.test(m[2]) ? 'ol' : 'ul';
        if (lvl > stack.length) { while (stack.length < lvl) { out.push('<' + tag + '>'); stack.push(tag); } out.push('<li>' + mdInline(m[3])); }
        else { closeTo(lvl); out.push('</li><li>' + mdInline(m[3])); }
        i++; continue;
      }
      if (stack.length && /^\s{2,}\S/.test(ln)) { out.push('<br>' + mdInline(ln.trim())); i++; continue; }   // a wrapped list line
      closeTo(0);
      if (!ln.trim()) { i++; continue; }
      if ((m = /^(#{1,6})\s+(.*)$/.exec(ln))) { var h = Math.min(6, Math.max(4, m[1].length + 1)); out.push('<h' + h + '>' + mdInline(m[2]) + '</h' + h + '>'); i++; continue; }
      if (/^-{3,}\s*$/.test(ln)) { i++; continue; }
      if (/^\|/.test(ln)) {                                            // a table
        var rows = []; while (i < L.length && /^\|/.test(L[i])) rows.push(L[i++]);
        var cells = function (r) { return r.replace(/^\||\|\s*$/g, '').split('|').map(function (c) { return c.trim(); }); };
        var head = cells(rows[0]), bodyRows = rows.slice(/^\|[\s:|-]+\|?\s*$/.test(rows[1] || '') ? 2 : 1);
        out.push('<div class="ix-tblw"><table><thead><tr>' + head.map(function (c) { return '<th>' + mdInline(c) + '</th>'; }).join('') + '</tr></thead><tbody>' +
          bodyRows.map(function (r) { return '<tr>' + cells(r).map(function (c) { return '<td>' + mdInline(c) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>'); continue;
      }
      if (/^>\s?/.test(ln)) { var q = []; while (i < L.length && /^>\s?/.test(L[i])) q.push(L[i++].replace(/^>\s?/, '')); out.push('<blockquote>' + mdInline(q.join(' ')) + '</blockquote>'); continue; }
      var para = [ln]; i++;
      while (i < L.length && L[i].trim() && !/^(#{1,6}\s|```|\||>|\s*([-*]|\d+\.)\s)/.test(L[i])) para.push(L[i++]);
      out.push('<p>' + mdInline(para.join(' ')) + '</p>');
    }
    closeTo(0); return out.join('');
  }
  function clParse(md) {
    var secs = [], cur = null, fence = false;
    String(md).replace(/\r/g, '').split('\n').forEach(function (ln) {
      if (/^```/.test(ln)) fence = !fence;
      var m = !fence && /^## (.+)$/.exec(ln);
      if (m) { cur = { title: m[1].trim(), lines: [] }; secs.push(cur); } else if (cur) cur.lines.push(ln);
    });
    var map = {}, entries = [], notes = [];
    secs.forEach(function (x) {
      var body = x.lines.join('\n').replace(/\n-{3,}\s*$/, '').replace(/^\s+|\s+$/g, '');
      if (x.title === 'Version Map') {
        body.split('\n').forEach(function (r) { var c = /^\|\s*([^|]+?)\s*\|\s*(.+?)\s*\|\s*$/.exec(r); if (c && c[1] !== 'Version' && !/^-+$/.test(c[1])) map[c[1]] = c[2]; });
        x.mapRows = body.split('\n').filter(function (r) { return /^\|/.test(r); }).slice(2).map(function (r) { var c = /^\|\s*([^|]+?)\s*\|\s*(.+?)\s*\|\s*$/.exec(r); return c ? [c[1], c[2]] : null; }).filter(Boolean);
        CL.mapRows = x.mapRows;
      } else if (/^\d/.test(x.title)) {
        var d = /^(\S+?)(?:\s*\((\d{4}-\d{2}-\d{2})\))?(?::\s*(.*))?$/.exec(x.title) || [x.title, x.title];
        var firstWord = x.title.split(/\s|:/)[0];
        entries.push({ ver: firstWord, title: x.title, date: d[2] || '', label: d[3] || '', body: body });
      } else notes.push({ title: x.title, body: body });
    });
    entries.forEach(function (e) { e.summary = map[e.ver] || map[e.title] || ''; });
    return { entries: entries, notes: notes };
  }
  function clLoad() {
    if (CL && CL.entries) return Promise.resolve(CL);
    return api('changelog').then(function (j) {
      if (!j || !j.ok) throw new Error((j && j.error) || 'Could not load the changelog.');
      CL = { version: j.version, time: j.time, mapRows: [] };
      var r = clParse(j.md); CL.entries = r.entries; CL.notes = r.notes;
      return CL;
    });
  }
  // (1.76.0) tags for a version, from its ### headings: New, Fixes, or the heading itself (Settings, Files, Security…)
  var CLTAGS = ['New', 'Fixes', 'Settings', 'Files', 'Security'];
  function clTags(e) {
    var seen = [], out = [];
    String(e.body).split('\n').forEach(function (ln) {
      var m = /^### (.+)$/.exec(ln); if (!m) return;
      var t = m[1].trim(); if (/^(added|new)\b/i.test(t)) t = 'New'; else if (/^fix/i.test(t)) t = 'Fixes';
      if (seen.indexOf(t) < 0) { seen.push(t); out.push(t); }
    });
    return out;
  }
  function clDay(iso, year) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || ''); if (!m) return ''; if (K.loc) return new Intl.DateTimeFormat(K.loc, { day: 'numeric', month: 'short', year: year ? 'numeric' : undefined, timeZone: 'UTC' }).format(new Date(iso + 'T00:00:00Z')); return +m[3] + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][+m[2] - 1] + (year ? ' ' + m[1] : ''); }
  function clDate(iso) { return clDay(iso, true); }
  /* which of two versions is newer: above 0 when a is */
  function clCmp(a, b) { var x = String(a).split('.'), y = String(b).split('.'); for (var i = 0; i < 3; i++) { var d = (+x[i] || 0) - (+y[i] || 0); if (d) return d; } return 0; }
  function clSeries(v) { return String(v).split('.').slice(0, 2).join('.'); }
  /* one version: its number, day, one line and tags; its notes open under it */
  function clRow(e, i) {
    return '<details class="ix-cl" data-i="' + i + '"><summary><span class="ix-cl-l"><span class="ix-cl-v">' + esc(e.ver) + '</span>' + (e.date ? '<span class="ix-cl-date">' + esc(clDay(e.date)) + '</span>' : '') + '</span>' +
      '<span class="ix-cl-m"><span class="ix-cl-d">' + mdInline(e.summary || e.label || '') + '</span><span class="ix-cl-tags">' + clTags(e).slice(0, 3).map(function (t) { return '<span class="ix-cl-tag">' + esc(tr(t)) + '</span>'; }).join('') + '</span></span></summary><div class="ix-cl-b ix-md"></div></details>';
  }
  /* (1.88.0) the older versions of the timeline: the newest few of your own series one by one, then one card for each series. skip: versions that have their own place */
  var CLONE = 4, CLSHOWN = 4;
  function clOlder(E, cur, skip) {
    var out = [], groups = [], gi = {}, mine = clSeries(cur);
    E.forEach(function (e, i) {
      if (skip.indexOf(e.ver) >= 0) return;
      if (clSeries(e.ver) === mine && out.length < CLONE) { out.push({ v: e.ver, html: '<div class="ix-tln">' + clRow(e, i) + '</div>' }); return; }
      var k = clSeries(e.ver); if (!(k in gi)) { gi[k] = groups.length; groups.push({ k: k, rows: [] }); }
      groups[gi[k]].rows.push(i);
    });
    var html = groups.map(function (g, n) {
      var first = E[g.rows[0]], c = g.rows.length;
      return '<div class="ix-tln"><details class="ix-cg" data-k="' + esc(g.k) + '"' + (n >= CLSHOWN ? ' data-old hidden' : '') + '><summary><span class="ix-cg-v">' + esc(g.k) + '</span><span class="ix-cg-n">' + (g.k === mine ? tr('{n} earlier version|{n} earlier versions', { n: c }) : tr('{n} version|{n} versions', { n: c })) +
        (first.date ? ' · ' + esc(clDate(first.date)) : '') + '</span><span class="ix-cg-s">' + mdInline(first.summary || first.label || '') + '</span></summary><div class="ix-cg-b">' + g.rows.map(function (i) { return clRow(E[i], i); }).join('') + '</div></details></div>';
    }).join('');
    var older = Math.max(0, groups.length - CLSHOWN);
    return { one: out, groups: html + (older ? '<div class="ix-tln ix-clmore"><button type="button" class="ix-btn" id="ix-clold">' + tr('Show {n} Older Series|Show {n} Older Series', { n: older }) + '</button></div>' : '') };
  }
  function clBar() {
    return '<div class="ix-cl-bar"><div class="ix-cl-search">' + svg(ICON.search) + '<input type="search" id="ix-clq" placeholder="' + tr('Search Every Version') + '" aria-label="' + tr('Search Every Version') + '" autocomplete="off" spellcheck="false"></div>' +
      '<div class="ix-clchips" role="group" aria-label="' + tr('Filter by kind') + '"><button type="button" class="ix-fchip on" data-t="" aria-pressed="true">' + tr('All') + '</button>' +
      CLTAGS.map(function (t) { return '<button type="button" class="ix-fchip" data-t="' + t + '" aria-pressed="false">' + tr(t) + '</button>'; }).join('') + '</div></div>' +
      '<div class="ix-pcount" id="ix-clcount" aria-live="polite"></div><p class="ix-note ix-pnone" id="ix-clnone2" hidden>' + tr('No version matches that. Try a shorter word.') + '</p>';
  }
  /* search, kinds, notes that are drawn when they open, and an address with a version in it */
  function clWire(p, E) {
    var q = p.querySelector('#ix-clq'); if (!q) return;
    var rows = [].slice.call(p.querySelectorAll('details.ix-cl')), grps = [].slice.call(p.querySelectorAll('details.ix-cg')), me = p.querySelector('.ix-tln.me'), old = p.querySelector('#ix-clold'), chips = [].slice.call(p.querySelectorAll('.ix-fchip')), kind = '', showOld = false;
    var fill = function (d) { var b = d.querySelector('.ix-cl-b'); if (!b.dataset.done) { b.innerHTML = mdBlocks(E[+d.dataset.i].body); b.dataset.done = '1'; } };
    rows.forEach(function (d) { d.addEventListener('toggle', function () { if (d.open) fill(d); }); });
    var filter = function () {
      var t = q.value.trim().toLowerCase(), n = 0, narrowed = !!(t || kind);
      var hits = function (e) { return (!t || (e.title + ' ' + e.summary + ' ' + e.body).toLowerCase().indexOf(t) >= 0) && (!kind || clTags(e).indexOf(kind) >= 0); };
      if (me && me.dataset.i) { me.hidden = narrowed && !hits(E[+me.dataset.i]); if (!me.hidden) n++; }
      rows.forEach(function (d) { var hit = hits(E[+d.dataset.i]); d.hidden = !hit; if (hit) { n++; if (t && n <= 6) { d.open = true; fill(d); } } });
      grps.forEach(function (g) { var any = [].some.call(g.querySelectorAll('details.ix-cl'), function (d) { return !d.hidden; }); g.hidden = !any || (!narrowed && !showOld && g.hasAttribute('data-old')); if (narrowed && any) g.open = true; });
      if (old) old.parentNode.hidden = narrowed || showOld;
      p.querySelector('#ix-clcount').textContent = narrowed ? tr('{a} of {b} versions match', { a: n, b: E.length }) : '';
      p.querySelector('#ix-clnone2').hidden = n > 0;
    };
    q.oninput = filter;
    chips.forEach(function (c) { c.onclick = function () { kind = c.dataset.t; chips.forEach(function (x) { x.classList.toggle('on', x === c); x.setAttribute('aria-pressed', String(x === c)); }); filter(); }; });
    if (old) old.onclick = function () { showOld = true; filter(); };
    var want = TABSEL.updates; delete TABSEL.updates;   // (1.86.2) #changelog/1.80.2 opens that version (older series included)
    if (!/^\d+\.\d+/.test(want || '')) return;
    var is = function (f) { return rows.filter(function (d) { return f(E[+d.dataset.i].ver); })[0]; };
    var hit = is(function (v) { return v === want; }) || is(function (v) { return v.indexOf(want) === 0; }); if (!hit) return;
    showOld = true; filter(); var g = hit.closest('details.ix-cg'); if (g) g.open = true; hit.open = true; fill(hit);
    setTimeout(function () { hit.scrollIntoView({ block: 'start', behavior: 'smooth' }); }, 60);
  }

  /* ---------- Features (1.76.0): a showcase of what the site offers, page by page (the same words as the website's feature pages).
     It holds no settings: each page keeps its own (Files Settings in Files, Home Settings in Home, and so on). ---------- */
  var FEATS = [
    { id: "home", name: tr("Home"), c: "#3b82f6", ic: ICON.home, url: "web/home/",
      lead: tr("Your own start page: a clock, your day in frosted-glass widgets, and background photos that change. Show it with the bar, or without it."),
      hl: [[tr("Widgets, just for you"), tr("Today's tasks with Quick Add, a countdown, a note from Info, recent tools, a calendar, a scratch pad, a quote, world clocks and the weather. Visitors see only the clock.")],
        [tr("Photos with credit"), tr("Each photo keeps its credit in the corner.")],
        [tr("Phone-sized copies"), tr("Large photos get a smaller copy for phones, so the page opens quickly.")],
        [tr("With or without the bar"), tr("Show the start page full screen, or keep the bar. It is a setting in Settings, Appearance, Look.")],
        [tr("Search from anywhere"), tr("Press / or Ctrl+K on any page to search Links, Info, Tasks and Tools at once.")],
        [tr("Animated designs"), tr("Sixteen backgrounds drawn live, from React Bits: light, galaxies, waves and more. Choose which take turns and change their colours. The heaviest are for computers only.")],
        [tr("Glass your way"), tr("Home Settings sets the glass: Light, Dark or Solid, how see-through, and how much it blurs.")],
        [tr("Pull for a new photo"), tr("On a phone, pull down from the top for the next background.")]] },
    { id: "links", name: tr("Links"), c: "#22c55e", ic: 'M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7l-1.7 1.7M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7l1.7-1.7', url: "web/links/",
      lead: tr("Bookmarks in tabs and categories, with icons saved on your server. Bring yours from any browser in a minute."),
      hl: [[tr("Import with a preview"), tr("Pick the file, see how many links and which folders become which categories, then choose a new tab or an existing one. Links you already have are not added twice.")],
        [tr("Easy to undo"), tr("A copy of Links is kept just before an import, in Settings, Backup and Restore, Go Back in Time.")],
        [tr("Colours and sizes"), tr("Each tab can have its own column colours and text sizes.")],
        [tr("Encrypted tabs"), tr("Tabs can be encrypted with your passphrase. The keys are made in your browser.")],
        [tr("See which links you open most"), tr("Each link shows how often it was opened, at the end of its row. Only you see the numbers; links in encrypted tabs are never counted.")],
        [tr("One bar while you edit"), tr("Press the pencil, choose Edit This Page, and Colors, Fetch Icons, Import Bookmarks and Links Settings sit in one bar at the bottom.")]] },
    { id: "info", name: tr("Info"), c: "#a855f7", ic: ICON.log, url: "web/info/",
      lead: tr("Notes in tabs. Each tab holds 1 to 12 boxes, or is written as one document with an outline."),
      hl: [[tr("Boxes you can size and arrange"), tr("Each tab holds 1 to 12 boxes. Resize them and put them where you want.")],
        [tr("Cards or a document"), tr("Arrange boxes as cards, or write the tab as one document with an outline.")],
        [tr("Export as PDF or text"), tr("Export one tab, or all of them.")],
        [tr("Found by search"), tr("Search covers the text of your notes, not only their titles.")],
        [tr("Undo after a delete"), tr("Delete a box or a tab by mistake and a message offers Undo for 7 seconds. It comes back with its text, also in a locked tab.")],
        [tr("Settings in one window"), tr("Info Settings holds privacy, text sizes and how the edit bar looks.")]] },
    { id: "cards", name: tr("Cards"), c: "#ec4899", ic: 'M3 6h18v12H3zM3 10h18', url: "web/cards/",
      lead: tr("Your cards in a table you can search and filter, with the yearly charges added up."),
      hl: [[tr("One searchable table"), tr("Search your cards, and filter by bank, network, type and holder.")],
        [tr("Table, By Holder or Wallet"), tr("See your cards in a table, by person, or drawn like real cards in their bank's colour.")],
        [tr("Yearly charges added up"), tr("See what your cards cost you in a year.")],
        [tr("Export to Excel"), tr("Take a copy whenever you need one.")],
        [tr("Sent only after login"), tr("Card data is not sent to a browser until you are logged in.")],
        [tr("Holders and Banks"), tr("One window to rename or add the people your cards belong to, and one for every bank: its name, the link it opens, and how many cards.")]] },
    { id: "tasks", name: tr("Tasks"), c: "#f59e0b", ic: 'M9 11l3 3 8-8M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9', url: "web/tasks/",
      lead: tr("Add a task in plain words, set it to repeat, and get a reminder on your phone when it is due."),
      hl: [[tr("Add in plain words"), tr("Type a name, a price and how often, like Netflix 649 monthly 5 Nov, and the task fills itself in.")],
        [tr("Calendar and analytics"), tr("See your tasks on a calendar, and how they add up in Analytics.")],
        [tr("Done, Skip or Snooze on Telegram"), tr("Handle a reminder from the message itself: snooze for 1 hour, 3 hours or until tomorrow.")],
        [tr("Year in Review"), tr("A PDF that looks back over your year of bills, renewals and chores.")],
        [tr("Calendar Link"), tr("Turn it on in Tasks Settings for a secret link, and your tasks show up in Google Calendar, Apple Calendar or Outlook. A new link ends the old one.")],
        [tr("Tasks Settings"), tr("Your currency, when a task counts as due soon, what the page opens on, and how dates look.")]] },
    { id: "files", name: tr("Files"), c: "#0ea5e9", ic: 'M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z', url: "web/files/",
      lead: tr("Keep documents, photos and anything else on your own server, in folders you name. Each file is locked in your browser before it is sent, so the server only ever holds scrambled data."),
      hl: [[tr("Quick Access"), tr("Your starred and newest files as pictures on top, then your folders, then your files.")],
        [tr("Point and act"), tr("Share, Download and Star appear when you point at a row, and the list says who can see each file.")], [tr("Folders, search and preview"), tr("Make folders, search by name, and open a picture, a PDF or a text file without downloading it. A folder downloads as one zip.")],
        [tr("Locked before it leaves your browser"), tr("Every file has its own key, and the name is locked too. Your passphrase unlocks them; the server never gets it.")],
        [tr("Share links you control"), tr("Make a link for one file and choose when it ends. The key sits after the # in the address, so it is never sent to your server. Switch share links off to end them all.")],
        [tr("Starred and Recent"), tr("Star the files you reach for, and see the newest ones under Recent.")],
        [tr("Share from your phone"), tr("In the installed app on Android, share a photo or a file to Homebase Hub and save it to Files, or open it in Tools.")],
        [tr("Files Settings"), tr("The storage limit, share links on or off, and how long the Trash keeps things.")]] },
    { id: "tools", name: tr("Tools"), c: "#14b8a6", ic: 'M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.4 2.4-2.6-.6-.6-2.6z', url: "web/tools/",
      lead: tr("Resize and convert images, merge and sign PDFs, work out loans and savings, make invoices, scan QR codes and more. Search, star your favourites and get on with your day."),
      hl: [[tr("Start with a file"), tr("Drop a photo, a PDF or a table on the page and see every tool that can use it. The one you pick opens with your file in it.")],
        [tr("Heavy engines load on demand"), tr("OCR, background removal and PDF encryption load only when a tool needs them.")],
        [tr("Favourites and your own order"), tr("Star favourites, drag tools to reorder them or move them between sections, and hide the ones you never use.")],
        [tr("Side menu or tabs"), tr("Show the sections as a side menu, or as tabs on top. Phones always get tabs.")],
        [tr("Search them all"), tr("Find a tool by name or by what it does.")],
        [tr("Calculators and documents"), tr("Loans, savings, deposits, percentages, dates, units and amounts in words; invoices as PDF, text compare, Markdown and spreadsheets.")],
        [tr("Saved presets"), tr("Keep a signature, a watermark, a QR style, image sizes or your business details on your server, while logged in. They are in your backups too.")]] }
  ];
  FEATS.forEach(function (f) { f.c = K.pageColor(f.id); });   // (1.79.3) each page wears its own color, the one on its tab in the bar
  // (1.77.3) where each page keeps its settings: buttons under What It Does that open them
  var REL = { home: [[tr('Style'), 'look'], [tr('Controls'), 'controls'], [tr('Glass'), 'glass']],
    links: [[tr('Back Up Links'), 'backup/overview'], [tr('Export Bookmarks'), 'backup/export'], [tr('Import Bookmarks'), 'backup/restore']],
    info: [[tr('Back Up Info'), 'backup/overview'], [tr('Lock Tabs'), 'security/encryption']],
    cards: [[tr('Back Up Cards'), 'backup/overview'], [tr('Lock Cards'), 'security/encryption']],
    tasks: [[tr('Notifications'), 'notifications'], [tr('Instant Replies'), 'notifications/ask']],
    files: [[tr('Encryption'), 'security/encryption'], [tr('Back Up Files'), 'backup/overview']],
    tools: [] };
  FEATS.forEach(function (f) { f.rel = REL[f.id] || []; });
  /* (1.87.0) Telegram has a card too: it is the other part that can be turned off */
  var TG = { id: 'telegram', name: 'Telegram', c: SEC_TILE.telegram[0], ic: ICON.send, go: 'notifications',
    lead: tr('Reminders, login alerts and backups, sent to your phone by your own bot. Answer a reminder right from the message.'),
    hl: [[tr('Reminders with buttons'), tr('A task that is due arrives as a message with Done, Skip and Snooze.')],
      [tr('Login alerts and approval'), tr('Hear about every login, and approve a new one with a tap.')],
      [tr('Backups to Telegram'), tr('A copy of your site sent to the chat on a schedule.')],
      [tr('Instant Replies'), tr('Ask the bot for today\'s tasks, add one, mark one done or get a backup, without opening the site.')]],
    rel: [[tr('Telegram Setup'), 'notifications/setup'], [tr('What You Get'), 'notifications/what'], [tr('Instant Replies'), 'notifications/ask']] };
  /* (1.79.0) Turn Off What You Don't Use: a switch for each page that can go. Off is for real: the page and what it runs stop, and Telegram leaves Settings > Notifications. Your data stays. */
  var OFFS = [['telegram', 'Telegram', tr('The bot, reminders, Telegram backups and login approval stop. Notifications on your devices stay.')], ['tasks', tr('Tasks'), tr('The page and its reminders stop.')], ['cards', tr('Cards'), tr('The page stops.')],
    ['files', tr('Files'), tr('The page and its share links stop.')], ['tools', tr('Tools'), tr('The page stops.')]];
  /* (1.86.17) one save at a time: two switches flipped quickly sent two saves that could land in either order, so the older list
     won and a page came back on. Each save now waits for the one before, sends the switches as they are when it goes out,
     and only the last reply redraws the page (an earlier one would flip back a switch that was changed after it). */
  var offQ = Promise.resolve(), offN = 0;
  function bindOff(p) {
    p.querySelectorAll('[data-off]').forEach(function (c) {
      c.onchange = function () {
        var er = p.querySelector('#ix-offe'), my = ++offN;
        er.textContent = '';
        offQ = offQ.then(function () {
          var off = [].slice.call(p.querySelectorAll('[data-off]')).filter(function (x) { return !x.checked; }).map(function (x) { return x.dataset.off; });
          return api('features_off', { off: off });
        }).then(function (j) {
          if (!j.ok) { c.checked = !c.checked; er.textContent = trm(j.error || 'Could not save.'); return; }
          if (my !== offN) return;
          S.off = j.state.off || []; remember(S); decorateNav(); redraw();
          if (p.isConnected) { var y = window.scrollY; pFeatures(p); window.scrollTo(0, y); var sw = p.querySelector('[data-off="' + c.dataset.off + '"]'); if (sw) sw.focus({ preventScroll: true }); }   // (1.87.0) the card says Off and drops Open
          toast((c.checked ? 'Turned on again: ' : 'Turned off: ') + (OFFS.filter(function (o) { return o[0] === c.dataset.off; })[0] || [0, ''])[1] + '.');
        }, function () { c.checked = !c.checked; er.textContent = tr("Can't reach the server. Nothing was changed."); });
        offQ = offQ.then(null, function () {});
      };
    });
  }
  /* (1.87.0) Features is one page: a card for each page and for Telegram, with its switch on the card and What It Does opening under it;
     then the help as five small tiles; then one line of notes to read. The old #ft-home and the like open the page with that card open. */
  var ftOpen = '', ftJump = '';
  function ftCard(f) {
    var off = S.off || [], o = OFFS.filter(function (x) { return x[0] === f.id; })[0], isOff = !!o && off.indexOf(f.id) >= 0, open = ftOpen === f.id;
    var isNew = f.hl.some(function (h) { return h[2]; });
    return '<div class="ix-fcard' + (isOff ? ' off' : '') + (open ? ' open' : '') + '" id="ix-ft-' + f.id + '" style="--fc:' + f.c + '">' +
      '<div class="ix-fch"><span class="ix-tile-i ix-fci" aria-hidden="true">' + svg(f.ic) + '</span><b>' + esc(f.name) + (isNew ? ' <span class="ix-cl-tag">' + tr('New') + '</span>' : '') + '</b>' +
        (o ? '<input type="checkbox" class="ix-sw" data-off="' + f.id + '"' + (isOff ? '' : ' checked') + ' aria-label="' + esc(tr('{name} is on', { name: f.name })) + '" title="' + esc(tr('Off') + ': ' + o[2]) + '">' : '<span class="ix-pill">' + tr('Always On') + '</span>') + '</div>' +
      '<p>' + (isOff ? '<b>' + tr('Off.') + '</b> ' + esc(o[2]) + ' ' + tr('Your data stays.') : esc(f.lead)) + '</p>' +
      '<div class="ix-fca">' + (isOff ? '' : (f.go ? '<button type="button" class="ix-btn" data-fgo="' + f.go + '">' + tr('Open') + '</button>' : '<a class="ix-btn" href="' + K.ROOT + f.url + '">' + tr('Open') + '</a>')) +
        '<button type="button" class="ix-btn ix-fmb" data-ftm="' + f.id + '" aria-expanded="' + open + '" aria-controls="ix-fm-' + f.id + '">' + tr('What It Does') + svg('M6 9l6 6 6-6') + '</button></div>' +
      '<div class="ix-fmore" id="ix-fm-' + f.id + '"' + (open ? '' : ' hidden') + '>' +
        '<div class="ix-fhl">' + f.hl.map(function (h, i) { return '<div class="ix-fhl-c"><span class="ix-fhl-n">' + (i + 1) + '</span><div><b>' + esc(h[0]) + (h[2] ? ' <span class="ix-cl-tag">' + tr('New') + '</span>' : '') + '</b><p>' + esc(h[1]) + '</p></div></div>'; }).join('') + '</div>' +
        (f.rel.length || K.tips.has(f.id) ? '<div class="ix-frel"><span>' + tr('Related Settings') + '</span>' + f.rel.map(function (r) { return '<button type="button" class="ix-btn" data-rel="' + r[1] + '">' + esc(r[0]) + '</button>'; }).join('') +
          (K.tips.has(f.id) ? '<button type="button" class="ix-btn" data-tips="' + f.id + '">' + tr('Show Tips') + '</button>' : '') + '</div>' : '') +
      '</div></div>';
  }
  function htile(o) {
    return '<div class="ix-htile' + (o.cls ? ' ' + o.cls : '') + '"' + (o.id ? ' id="' + o.id + '"' : '') + '><div class="ix-hth"><span class="ix-tile-i" style="--sc:' + o.c + '" aria-hidden="true">' + svg(o.ic) + '</span><b>' + o.title + '</b>' + (o.top || '') + '</div>' +
      '<p>' + o.desc + '</p><div class="ix-hta">' + (o.act || '') + '</div></div>';
  }
  function pFeatures(p) {
    var jump = ftJump; ftJump = ''; if (jump) ftOpen = jump;
    p.innerHTML = '<div class="ix-sect">' + tr('Pages') + '</div><p class="ix-note ix-fnote">' + tr('A switch turns a page off for real, not only hidden: it stops answering and its background work stops. Your data stays.') + '</p>' +
      '<div class="ix-fgrid">' + FEATS.concat([TG]).map(ftCard).join('') + '</div><p class="ix-err" id="ix-offe"></p>' +
      '<div class="ix-sect">' + tr('Help and Tips') + '</div><div class="ix-help"></div><p class="ix-note ix-fread" hidden></p>';
    bindOff(p);
    p.querySelectorAll('[data-ftm]').forEach(function (b) { b.onclick = function () {
      var id = b.dataset.ftm, c = b.closest('.ix-fcard'), m = c.querySelector('.ix-fmore'), open = m.hidden;
      p.querySelectorAll('.ix-fcard.open').forEach(function (x) { if (x !== c) { x.classList.remove('open'); x.querySelector('.ix-fmore').hidden = true; x.querySelector('[data-ftm]').setAttribute('aria-expanded', 'false'); } });
      m.hidden = !open; c.classList.toggle('open', open); b.setAttribute('aria-expanded', String(open)); ftOpen = open ? id : '';
      if (open) c.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }; });
    p.querySelectorAll('.ix-fmore').forEach(function (m) { m.onkeydown = function (e) { if (e.key === 'Escape') { e.stopPropagation(); var b = m.closest('.ix-fcard').querySelector('[data-ftm]'); b.click(); b.focus(); } }; });
    p.querySelectorAll('[data-fgo]').forEach(function (b) { b.onclick = function () { go(b.dataset.fgo); }; });
    p.querySelectorAll('[data-rel]').forEach(function (b) { b.onclick = function () { go(b.dataset.rel); }; });
    p.querySelectorAll('[data-tips]').forEach(function (b) { b.onclick = function () { var f = FEATS.filter(function (x) { return x.id === b.dataset.tips; })[0]; K.tips.reset(f.id); location.href = K.ROOT + f.url; }; });   // (1.82.1) the page's tips show again when it opens
    if (jump) { var jc = p.querySelector('#ix-ft-' + jump); if (jc) setTimeout(function () { jc.scrollIntoView({ block: 'start' }); }, 30); }
    helpCards(p.querySelector('.ix-help'));
    // (1.77.2) the notes that used to be a tab of What's New (how updating works and a few things worth knowing): one line of links, each opens in a window
    var nb = p.querySelector('.ix-fread');
    clLoad().then(function (cl) {
      if (!cl.notes.length || !nb.isConnected) return;
      nb.innerHTML = '<span>' + tr('Read more:') + '</span>' + cl.notes.map(function (x, i) { return '<button type="button" class="ix-linkbtn" data-note="' + i + '">' + esc(tr(x.title)) + '</button>'; }).join('');
      nb.hidden = false;
      nb.querySelectorAll('[data-note]').forEach(function (b) { b.onclick = function () {
        var x = cl.notes[+b.dataset.note];
        openDlg('<h2>' + esc(x.title) + '</h2><div class="ix-md">' + mdBlocks(x.body) + '</div><div class="ix-row" style="justify-content:flex-end"><button type="button" class="ix-btn pri" data-ix="close">' + tr('Done') + '</button></div>');
      }; });
    }).catch(function () {});
  }
  /* ---------- Updates ---------- */
  function rnd16() { var a = new Uint8Array(8); crypto.getRandomValues(a); return [].map.call(a, function (b) { return ('0' + b.toString(16)).slice(-2); }).join(''); }
  function pUpdate(p) {
    p.innerHTML = '<p class="ix-ld">' + tr('Looking at what this server allows…') + '</p>';
    // the changelog only adds the notes: without it the page still updates and goes back
    Promise.all([api('update_status'), clLoad().catch(function () { return null; })]).then(function (r) {
      var st = r[0]; st.cl = r[1];
      if (!st.ok) { p.innerHTML = '<p class="ix-err">' + esc(trm(st.error || 'Could not load.')) + '</p>'; return; }
      drawUpdate(p, st, null);
    }, function () { p.innerHTML = '<p class="ix-err">' + tr('Can\'t reach the server.') + '</p>'; });
  }

  /* (1.88.0) Updates is one timeline: a new version on top with its button, yours ("You Are Here") with its notes, then the older ones; Go Back sits on
     the version that is saved. Each version is one box with the shared row; the zip and the daily check are two quiet rows under it. */
  function upBox(id, rows) { return '<div class="ix-autob ix-secb ix-upb" data-body="' + id + '">' + rows + '</div>'; }
  function upPill(t, cls) { return ' <span class="ix-pill ' + cls + '">' + t + '</span>'; }
  function ghLink(g, newer) {
    /* (1.86.2) the project's page is a button with the GitHub mark (drawn here, nothing fetched); it says where it goes and what is there */
    return /^[\w.-]+\/[\w.-]+$/.test(g.repo || '') ? '<a class="ix-btn ix-ghb" href="https://github.com/' + esc(g.repo) + (newer ? '/releases/latest' : '') + '" target="_blank" rel="noopener" title="' + (newer ? tr('Read the full release notes on GitHub') : tr('The project\'s page on GitHub: source code, releases and issues')) + '">' +
      '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z"/></svg>' + (newer ? tr('Release Notes') : tr('View on GitHub')) + '</a>' : '';
  }
  /* the one line a new version brings with it ("A; B; C") as a short list */
  function upPoints(t) {
    var a = String(t || '').split(/;\s+/).filter(Boolean); if (!a.length) return '';
    return '<div class="ix-md ix-clnb"><ul>' + a.map(function (x) { return '<li>' + mdInline(x.charAt(0).toUpperCase() + x.slice(1).replace(/\.$/, '') + '.') + '</li>'; }).join('') + '</ul></div>';
  }
  function upNew(st) {
    var g = st.gh || {}, l = g.latest; if (!(g.newer && l)) return '';
    return '<div class="ix-tln new">' + upBox('new', rowCard({ plain: true, title: esc(tr('Version {version}', { version: l.version })) + upPill(tr('New Version'), 'warn'),
      desc: (l.published ? esc(tr('Published {date}.', { date: clDate(l.published.slice(0, 10)) })) + ' ' : '') + tr('You review it before it installs.'),
      act: ghLink(g, true) + (g.phpOk ? '<button type="button" class="ix-btn pri" id="ix-ghi">' + svg(ICON.upload) + tr('Update Now') + '</button>' : ''),
      body: upPoints(l.notes) + (g.phpOk ? '' : '<div class="ix-status"><span>!</span><span>' + esc(tr('Version {version} needs PHP {need} or newer; this server has {have}.', { version: l.version, need: l.minPhp, have: st.php })) + '</span></div>') + '<p class="ix-err" id="ix-ghie"></p>' })) + '</div>';
  }
  function upMe(st, now, i) {
    var g = st.gh || {}, newer = !!(g.newer && g.latest), last = st.last;
    return '<div class="ix-tln me"' + (now ? ' data-i="' + i + '"' : '') + '>' + upBox('gh', rowCard({ plain: true, title: esc(tr('Version {version}', { version: st.version })) + upPill(tr('You Are Here'), 'good'),
      desc: last ? esc(tr(last.how === 'back' ? 'You went back to it {when}.' : 'Installed {when}.', { when: ago(last.at) })) : '',
      act: st.staged ? '' : '<span class="ix-upwhen">' + (g.at ? esc(tr('Checked {when}', { when: ago(g.at) })) : tr('Not checked yet')) + '</span>' + (newer ? '' : ghLink(g, false)) + '<button type="button" class="ix-btn" id="ix-ghc"' + (g.curl ? '' : ' disabled') + '>' + tr('Check Now') + '</button>',
      body: (g.curl ? '' : '<div class="ix-status"><span>!</span><span>' + tr('This server\'s PHP has no curl, so it cannot reach GitHub. You can still update with a zip, below.') + '</span></div>') +
        '<p class="ix-err" id="ix-ghe">' + (g.err ? tr('Couldn\'t check') + ': ' + esc(trm(g.err)) : '') + '</p>' + (now ? '<div class="ix-md ix-clnb">' + mdBlocks(now.body) + '</div>' : '') })) + '</div>';
  }
  /* the version Go Back returns to: one line like the others, with its own button; the arrow opens its notes */
  function upBack(prev, e, i) {
    return '<div class="ix-tln saved">' + upBox('back', rowCard({ plain: true, title: '<span class="ix-cl-v">' + esc(prev.version) + '</span><span class="ix-cl-d">' + (e ? mdInline(e.summary || e.label || '') : '') + '</span>',
      act: upPill(tr('Saved'), 'warn') + '<button type="button" class="ix-btn" data-xo="back">' + tr('Go Back') + '</button>' + (e ? '<button type="button" class="ix-upar" aria-expanded="false" aria-label="' + esc(tr('What Changed in {version}', { version: prev.version })) + '"></button>' : ''), hide: true,
      body: '<p class="ix-note">' + esc(tr('Saved {when} ({size}), before the last update. Going back does not change your data.', { when: ago(prev.at), size: size(prev.bytes) })) + '</p><div class="ix-apl"><label for="ix-bpw">' + tr('Website Password') + '</label><div class="ix-row"><input type="password" id="ix-bpw" autocomplete="current-password" style="max-width:340px"><button type="button" class="ix-btn" id="ix-ubk">' + esc(tr('Go Back to {version}', { version: prev.version })) + '</button></div></div><p class="ix-err" id="ix-be"></p>' }) +
      (e ? '<details class="ix-cl ix-clin" data-i="' + i + '"><summary>' + esc(tr('What Changed in {version}', { version: prev.version })) + '</summary><div class="ix-cl-b ix-md"></div></details>' : '')) + '</div>';
  }
  function upDaily(g) {
    return rowCard({ cls: 'ix-updaily', ic: ICON.clock, title: tr('Check GitHub Once a Day'), desc: tr(g.auto ? 'On: the site asks GitHub once a day whether a new version is out.' : 'Off: GitHub is asked only when you press Check Now.') + ' ' + tr('Nothing ever installs by itself.'),
      act: '<label class="ix-tg ix-tgr"><input type="checkbox" id="ix-gha" aria-label="' + tr('Check GitHub Once a Day') + '"' + (g.auto ? ' checked' : '') + '></label>' });
  }
  /* after a check: the menu label and the header say it at once, not after a reload */
  function ghGot(st, j) { st.gh = j; if (OV && OV.update) { OV.update.newer = j.newer && j.latest ? j.latest.version : null; decorateNav(); } }
  function ghWire(p, st) {
    var e = function (m, id) { var x = p.querySelector(id || '#ix-ghe'); if (x) x.textContent = m || ''; };
    var c = p.querySelector('#ix-ghc'), a = p.querySelector('#ix-gha'), i = p.querySelector('#ix-ghi');
    if (c) c.onclick = function () { c.disabled = true; c.textContent = tr('Checking…'); api('gh_check', {}).then(function (j) { if (j && j.repo) ghGot(st, j); drawUpdate(p, st, null); }, function () { c.disabled = false; c.textContent = tr('Check Now'); e(tr('Can\'t reach the server.')); }); };
    if (a) a.onchange = function () { api('gh_auto', { on: a.checked }).then(function (j) { if (j && j.repo) st.gh = j; }); };
    if (i) i.onclick = function () {
      i.disabled = true; i.textContent = tr('Downloading and Checking…'); e('', '#ix-ghie');
      api('gh_install', {}).then(function (j) {
        if (!j.ok) { i.disabled = false; i.textContent = tr('Update Now'); e(trm(j.error || 'The download did not work.'), '#ix-ghie'); return; }
        drawUpdate(p, st, j);
      }, function () { i.disabled = false; i.textContent = tr('Update Now'); e(tr('Lost the connection while downloading. Nothing was changed.'), '#ix-ghie'); });
    };
    if (st.gh && st.gh.auto && st.gh.due && st.gh.curl && !st.ghTried) { st.ghTried = true; api('gh_check', { auto: true }).then(function (j) { if (j && j.repo) { ghGot(st, j); drawUpdate(p, st, null); } }); }
  }
  function drawUpdate(p, st, chk) {
    var staged = (chk && chk.staged) || st.staged, plan = (chk && chk.plan) || st.plan, prev = st.previous;
    var problems = [];
    if (!st.canInflate) problems.push(tr('This server cannot unpack zip files (PHP\'s zlib is missing). Ask your host to turn it on.'));
    if (st.unwritable && st.unwritable.length) problems.push(tr('The site is not allowed to change files in {folders}. Ask your host to allow it, or update with the File Manager.', { folders: '<code>' + st.unwritable.map(esc).join('</code>, <code>') + '</code>' }));
    if (!st.hasManifest) problems.push(tr('This copy of the site has no file list yet, so it cannot tell which files are its own. Update once with the File Manager; after that the site can update itself.'));
    var steps = [tr('Upload the Zip'), tr('Check it'), tr('Review the Changes'), tr('Apply')], at = staged ? 3 : 1;
    var stepsHtml = stepBar(steps, at - 1, { locked: true, done: steps.map(function (t, i) { return i + 1 < at; }) });   // (1.66.0) the shared step bar
    var changes = function (k, label) { var l = (plan && plan[k]) || []; return '<div class="ix-chg ' + k + '"><b>' + l.length + '</b><small>' + label + '</small></div>'; };
    var review = '';
    if (staged) {
      var rows = []; [['updated', tr('Updated')], ['new', tr('New')], ['removed', tr('Removed')]].forEach(function (k) { ((plan && plan[k[0]]) || []).slice(0, 60).forEach(function (f) { rows.push('<div class="ix-chr ' + k[0] + '"><span>' + k[1] + '</span><code>' + esc(f) + '</code></div>'); }); });
      review = '<div class="ix-zipcard"><div><b>' + esc(staged.name) + '</b> <span class="ix-mu">· ' + size(staged.size) + ' · ' + esc(tr('Version {version}', { version: staged.version })) + '</span>' +
          '<div class="ix-fp">' + tr('Fingerprint (SHA-256):') + ' <code>' + esc(staged.sha256) + '</code></div></div><button type="button" class="ix-btn" id="ix-uchg">' + tr('Choose Another') + '</button></div>' +
        (chk && chk.checks ? '<h4>' + tr('Checked before anything changes') + '</h4><div class="ix-checks">' + chk.checks.map(function (k) { return '<div><span class="' + (k.ok ? 'ix-ok' : 'ix-bad') + '">' + (k.ok ? '✓' : '✗') + '</span><span><b>' + esc(trm(k.title)) + '</b> <small>' + esc(trm(k.note)) + '</small></span></div>'; }).join('') + '</div>'
          : '<p class="ix-note">' + tr('This update passed every check when you uploaded it.') + '</p>') +
        (chk && chk.relation === 'same' ? '<p class="ix-note">' + tr('<b>This is the same version you have.</b> Applying it repairs your files.') + '</p>' : '') +
        ((chk && chk.notes) || st.notes ? '<h4>' + tr('What Is in This Update') + '</h4><div class="ix-md ix-newbody">' + mdBlocks((chk && chk.notes) || st.notes) + '</div>' : '') +
        '<h4>' + tr('What Will Change') + '</h4><div class="ix-chgs">' + changes('updated', tr('files updated')) + changes('new', tr('new files')) + changes('removed', tr('old files removed')) + '<div class="ix-chg zero"><b>0</b><small>' + tr('of your data touched') + '</small></div></div>' +
        (rows.length ? '<details class="ix-more"><summary>' + tr('Show the Files') + '</summary><div class="ix-chl">' + rows.join('') + '</div></details>' : '') +
        '<p class="ix-note">' + tr('Never touched: <b>site-data</b> (all your data), <b>web/hub/media</b> (your pictures and logo), <b>web/hub/core/config.php</b> and the Tools settings made from your settings.') + (chk && chk.noOldList ? ' ' + tr('This copy had no file list, so no old files can be removed this time.') : '') + '</p>' +
        '<div class="ix-apl"><label for="ix-upw">' + tr('Website Password') + '</label><div class="ix-row"><input type="password" id="ix-upw" autocomplete="current-password" placeholder="' + tr('Needed to change the site\'s code') + '" style="max-width:340px"><button type="button" class="ix-btn pri" id="ix-uap">' + tr('Apply Update') + '</button><button type="button" class="ix-btn" id="ix-ucn">' + tr('Cancel') + '</button></div></div>' +
        '<label class="ix-tg"><span>' + tr('Go Back by Itself') + '<small>' + tr('Returns to the old version if the site stops answering.') + '</small></span><input type="checkbox" id="ix-uauto"' + (st.autoUndo ? ' checked' : '') + '></label>' +
        '<p class="ix-err" id="ix-ue"></p>';
    } else {
      review = '<label class="ix-dropz" id="ix-udz"><input type="file" id="ix-ufile" accept=".zip,application/zip"><b>' + tr('Drop the Update Zip Here') + '</b><span>' + tr('or click to choose it') + '</span></label>' +
        '<p class="ix-note">' + tr('After the check you see its fingerprint (SHA-256), which you can compare with the one you were given. Nothing changes until you apply it.') + '</p><div class="ix-upm" id="ix-upm"></div>';
    }
    var ov = st.openU || (st.openU = {}), E = (st.cl && st.cl.entries) || [], at0 = -1, atP = -1;
    E.forEach(function (e, i) { if (e.ver === st.version) at0 = i; if (prev && e.ver === prev.version) atP = i; });
    st.staged = staged || null;
    var zipRow = rowCard({ cls: 'ix-upzip', plain: !!staged, ic: ICON.box, title: staged ? esc(tr('Version {version}', { version: staged.version })) + upPill(tr('Ready to Apply'), 'warn') : tr('Have a Zip Instead?'),
      desc: staged ? tr('Checked. Review what changes below, then type your website password to apply it.') : tr('Update from a zip you downloaded yourself. Only use one from a source you trust: it replaces the site\'s own code.'),
      act: staged ? '' : '<button type="button" class="ix-btn" data-xo="zip">' + tr('Choose a Zip') + '</button>', body: stepsHtml + review, hide: !staged });
    var rest = clOlder(E, st.version, [st.version].concat(prev ? [prev.version] : []));
    var nodes = rest.one.concat([{ v: st.version, html: upMe(st, E[at0], at0) }], prev && prev.version !== st.version ? [{ v: prev.version, html: upBack(prev, E[atP], atP) }] : []);
    nodes.sort(function (a, b) { return clCmp(b.v, a.v); });   // after Go Back the saved version is the newer one, so it stands above yours
    p.innerHTML =
      (problems.length ? '<div class="ix-upprob">' + problems.map(function (m) { return '<div class="ix-status"><span>!</span><span>' + m + '</span></div>'; }).join('') + '</div>' : '') +
      (E.length ? clBar() : '') +
      '<div class="ix-tl" id="ix-cll">' + (staged ? '<div class="ix-tln new">' + upBox('zip', zipRow) + '</div>' : upNew(st)) + nodes.map(function (n) { return n.html; }).join('') + rest.groups + '</div>' +
      (E.length ? '' : '<p class="ix-note">' + tr('The notes of each version could not be read. Updating and going back still work.') + '</p>') +
      (staged ? '' : upBox('zip', zipRow) + upBox('daily', upDaily(st.gh || {})));
    clWire(p, E);
    /* long notes show their first part, so the older versions stay in view */
    var nb = p.querySelector('.ix-tln.me .ix-clnb');
    if (nb && nb.scrollHeight > 460) {
      var mb = document.createElement('button'); mb.type = 'button'; mb.className = 'ix-btn ix-clall'; mb.textContent = tr('Show All Notes'); mb.setAttribute('aria-expanded', 'false'); nb.classList.add('clip'); nb.after(mb);
      mb.onclick = function () { var clip = nb.classList.toggle('clip'); mb.textContent = clip ? tr('Show All Notes') : tr('Show Less'); mb.setAttribute('aria-expanded', String(!clip)); };
    }
    var ar = p.querySelector('.ix-upar'), ad = p.querySelector('.ix-clin');
    if (ar) { ar.onclick = function () { ad.open = !ad.open; }; ad.addEventListener('toggle', function () { ar.setAttribute('aria-expanded', String(ad.open)); }); }
    bindRows(p, ov);
    if (!staged) ghWire(p, st);
    var dz = p.querySelector('#ix-udz');
    if (dz) {
      var up = function (file) {
        var box = p.querySelector('#ix-upm'), piece = st.chunk || 1048576, n = Math.max(1, Math.ceil(file.size / piece)), id = rnd16(), i = 0;
        box.className = 'ix-upm';
        if (!/\.zip$/i.test(file.name)) { box.className = 'ix-err ix-upm'; box.textContent = tr('Choose the site update zip (a file ending in .zip).'); return; }
        (function next() {
          if (i >= n) { box.textContent = tr('Checking the update…'); return api('update_check', { name: file.name }).then(function (j) { if (!j.ok) { box.className = 'ix-err ix-upm'; box.textContent = trm(j.error || 'The check failed.'); return; } drawUpdate(p, st, j); }); }
          box.textContent = tr('Uploading…') + ' ' + Math.round(100 * i / n) + '%';
          return fetch(CORE + 'api.php?action=update_chunk&id=' + id + '&i=' + i + '&n=' + n, { method: 'POST', credentials: 'same-origin', headers: { 'X-Hub-CSRF': S.csrf, 'Content-Type': 'application/octet-stream' }, body: file.slice(i * piece, (i + 1) * piece) })
            .then(function (r) { return r.json(); }).then(function (j) { if (!j.ok) throw new Error(j.error || 'The upload failed.'); i++; return next(); });
        })().catch(function (e) { box.className = 'ix-err ix-upm'; box.textContent = trm(e.message || 'The upload failed.'); });
      };
      p.querySelector('#ix-ufile').onchange = function (e) { if (e.target.files[0]) up(e.target.files[0]); };
      ['dragenter', 'dragover'].forEach(function (ev) { dz.addEventListener(ev, function (e) { e.preventDefault(); dz.classList.add('over'); }); });
      ['dragleave', 'drop'].forEach(function (ev) { dz.addEventListener(ev, function (e) { e.preventDefault(); dz.classList.remove('over'); }); });
      dz.addEventListener('drop', function (e) { if (e.dataTransfer.files[0]) up(e.dataTransfer.files[0]); });
    }
    var cancel = function () { api('update_cancel', {}).then(function () { pUpdate(p); }); };
    var ch = p.querySelector('#ix-uchg'); if (ch) ch.onclick = cancel;
    var cn = p.querySelector('#ix-ucn'); if (cn) cn.onclick = cancel;
    var au = p.querySelector('#ix-uauto'); if (au) au.onchange = function () { api('update_autoundo', { on: au.checked }); };
    var run = function (btn, back, pwEl, errEl, label) {
      var pw = pwEl.value; if (!pw) { errEl.className = 'ix-err'; errEl.textContent = tr('Type your website password first.'); return; }
      btn.disabled = true; errEl.className = 'ix-note'; errEl.textContent = label + ' ' + tr('This takes a few seconds. Keep this page open.');
      api('update_apply', { password: pw, back: back }).then(function (j) {
        if (j.ok) { errEl.className = 'ix-note ix-ok'; errEl.textContent = '✓ ' + tr('Now on version {version}.', { version: j.version }) + (j.selfCheck === 'ok' ? ' ' + tr('The site looked at itself afterwards and answered.') : '') + (j.removed && j.removed.length ? ' ' + tr('{n} old file was removed.|{n} old files were removed.', { n: j.removed.length }) : '') + ' ' + tr('Reloading…'); try { sessionStorage.removeItem('ix-ov'); } catch (e) {} setTimeout(function () { location.reload(); }, 2500); return; }
        btn.disabled = false; errEl.className = 'ix-err'; errEl.textContent = trm(j.error || 'The update did not go through.');
      }, function () { btn.disabled = false; errEl.className = 'ix-err'; errEl.textContent = tr('Lost the connection while updating. Wait a minute, reload, and look at the version shown in Overview.'); });
    };
    var ap = p.querySelector('#ix-uap'); if (ap) ap.onclick = function () { run(ap, false, p.querySelector('#ix-upw'), p.querySelector('#ix-ue'), tr('Applying the update…')); };
    var bk = p.querySelector('#ix-ubk'); if (bk) bk.onclick = function () { run(bk, true, p.querySelector('#ix-bpw'), p.querySelector('#ix-be'), tr('Going back…')); };
  }
  /* the files on the server compared with this version's list (j: what files_scan answered), drawn into Health; again() reads the page anew */
  function drawFiles(p, j, again) {
    if (!j.ok) { p.innerHTML = '<p class="ix-err">' + esc(trm(j.error || 'Could not check.')) + '</p>'; return; }
    if (j.noList) { p.innerHTML = '<div class="ix-status"><span>!</span><span>' + tr('<b>This copy of the site has no file list yet.</b> Update once with the File Manager (or with Updates on a site that has one); after that Health can show you which files do not belong.') + '</span></div>'; return; }
    var ex = j.extra || [];
    var stat = function (n, label, cls) { return '<div class="ix-chg ' + cls + '"><b>' + n + '</b><small>' + label + '</small></div>'; };
    var list = ex.map(function (e, i) {
      return '<label class="ix-fr"><input type="checkbox" data-i="' + i + '" checked><span class="ix-frp"><code>' + esc(e.path) + '</code><small>' + esc(trm(e.why)) + '</small></span><span class="ix-pill ' + (e.tone || '') + '">' + esc(tr(e.tag)) + '</span><span class="ix-mu ix-frs">' + size(e.size) + '</span></label>'; }).join('');
    p.innerHTML =
      '<div class="ix-chgs">' + stat(j.matched, esc(tr('files match version {version}', { version: j.version })), 'new') + stat(j.changed.length, tr('changed by hand'), j.changed.length ? 'updated' : 'zero') + stat(j.missing.length, tr('missing'), j.missing.length ? 'removed' : 'zero') + stat(ex.length, tr('not part of this version'), ex.length ? 'updated' : 'zero') + '</div>' +
      (ex.length ? '' : '<div class="ix-status"><span class="ix-ok">✓</span><span>' + tr('<b>Nothing on your server is out of place.</b> Every file there belongs to version {version}.', { version: esc(j.version) }) + '</span></div>') +
      (ex.length || j.changed.length || j.missing.length ? '<div class="ix-autob ix-secb">' +   // (1.86.13) the same rows as every other Settings tab
        (ex.length ? rowCard({ ic: ICON.file, title: tr('Extra Files'), desc: tr('Not part of any version of the site. You see the list first and nothing goes until you confirm with your password.'),
          act: '<span class="ix-mu"><a href="#" id="ix-fall">' + tr('Select All') + '</a> · <a href="#" id="ix-fnone">' + tr('None') + '</a></span>',
          body: '<div class="ix-frl">' + list + '</div><div class="ix-apl"><label for="ix-fpw">' + tr('Website Password') + '</label><div class="ix-row"><input type="password" id="ix-fpw" autocomplete="current-password" style="max-width:340px"><button type="button" class="ix-btn danger" id="ix-fdel">' + tr('Delete Selected') + '</button></div></div><p class="ix-err" id="ix-fe"></p>' }) : '') +
        (j.changed.length ? rowCard({ ic: ICON.edit, title: tr('Changed by Hand'), desc: esc(tr('These differ from what version {version} ships. If you did not change them yourself, apply the same version again from Updates to put them back.', { version: j.version })),
          body: '<div class="ix-frl">' + j.changed.map(function (c) { return '<div class="ix-fr"><span class="ix-frp"><code>' + esc(c.path) + '</code></span><span class="ix-mu ix-frs">' + size(c.size) + '</span></div>'; }).join('') + '</div>' }) : '') +
        (j.missing.length ? rowCard({ ic: ICON.search, title: tr('Missing'), desc: tr('These belong to this version but are not on your server. Apply the same version again from Updates to bring them back.'),
          body: '<div class="ix-frl">' + j.missing.map(function (m) { return '<div class="ix-fr"><span class="ix-frp"><code>' + esc(m) + '</code></span></div>'; }).join('') + '</div>' }) : '') +
        '</div>' : '') +
      (j.other && j.other.length ? '<p class="ix-note">' + tr('Other items in your site folder (not part of this site, never listed for deletion or touched):') + ' ' + j.other.map(function (o) { return '<code>' + esc(o) + '</code>'; }).join(' ') + '</p>' : '') +
      '<p class="ix-note">' + tr('Never listed or touched: <b>site-data</b>, <b>web/hub/media</b> (your pictures and logo), <b>web/hub/core/config.php</b>. Compared just now in {ms} ms.', { ms: j.ms }) + '</p>';
    var all = p.querySelector('#ix-fall'); if (all) { all.onclick = function (e) { e.preventDefault(); p.querySelectorAll('.ix-fr input').forEach(function (c) { c.checked = true; }); }; p.querySelector('#ix-fnone').onclick = function (e) { e.preventDefault(); p.querySelectorAll('.ix-fr input').forEach(function (c) { c.checked = false; }); }; }
    var del = p.querySelector('#ix-fdel');
    if (del) del.onclick = function () {
      var er = p.querySelector('#ix-fe'), pick = [].map.call(p.querySelectorAll('.ix-fr input:checked'), function (c) { return ex[+c.dataset.i].path; });
      if (!pick.length) { er.className = 'ix-err'; er.textContent = tr('Tick at least one file.'); return; }
      var pw = p.querySelector('#ix-fpw').value; if (!pw) { er.className = 'ix-err'; er.textContent = tr('Type your website password.'); return; }
      del.disabled = true; er.className = 'ix-note'; er.textContent = tr('Deleting…');
      api('files_delete', { paths: pick, password: pw }).then(function (r) {
        if (!r.ok) { del.disabled = false; del.dataset.armed = ''; del.textContent = tr('Delete Selected'); er.className = 'ix-err'; er.textContent = trm(r.error || 'Nothing was deleted.'); return; }
        toast(r.deleted.length + (r.deleted.length === 1 ? ' file deleted.' : ' files deleted.') + (r.skipped.length ? ' Not deleted: ' + r.skipped.length + '.' : ''), !!r.skipped.length); again();
      }, function () { del.disabled = false; er.className = 'ix-err'; er.textContent = tr('Lost the connection. Nothing was deleted.'); });
    };
  }

  function saveSettings() {
    var b = $('#ix-save'); if (b.disabled) return; b.disabled = true; b.textContent = tr('Saving…');
    var fail = function (msg) { b.disabled = false; b.textContent = tr('Save Settings'); $('#ix-sferr').textContent = trm(msg); };
    var send = { siteName: draft.siteName, nav: draft.nav, theme: draft.theme, accent: draft.accent, accentPg: canonAccents(draft.accentPg), look: draft.look, homeBar: draft.homeBar, glass: draft.glass === true, glassFx: canonGfx(draft.glassFx), ui: canonUi(draft.ui), barRound: draft.barRound !== false, font: draft.font, fontCustom: draft.fontCustom, colors: draft.colors, tools: draft.tools, backupEvery: draft.backupEvery, pages: draft.pages || [], tz: draft.tz || 'Asia/Kolkata', lang: draft.lang || 'en' };
    /* (1.80.1) the message names what was changed */
    var NAMES = { siteName: 'Site Name', nav: 'Navigation', theme: 'Theme', accent: 'Accent Color', accentPg: 'Page Colors', look: 'Look', homeBar: 'Bar on Home', glass: 'Glass Bar', glassFx: 'Glass Effects', ui: 'Buttons, Effects and Sliders', barRound: 'Rounded Bar', font: 'Font', fontCustom: 'Custom Font', colors: 'Colors', tools: 'Tools', backupEvery: 'Backup Reminder', pages: 'Pages', tz: 'Time Zone', lang: 'Language' };
    var changed = Object.keys(send).filter(function (k) { var a = JSON.stringify(send[k]), o = JSON.stringify(k === 'glass' ? S.glass === true : k === 'barRound' ? S.barRound !== false : k === 'accentPg' ? canonAccents(S.accentPg) : k === 'ui' ? canonUi(S.ui) : k === 'glassFx' ? canonGfx(S.glassFx) : k === 'pages' ? (S.pages || []) : k === 'tz' ? (S.tz || 'Asia/Kolkata') : k === 'lang' ? (S.lang || 'en') : S[k]); return a !== o; }).map(function (k) { return NAMES[k] || k; });
    api('settings', { settings: send }).then(function (j) {
      if (!j.ok || !j.state) {
        return fail(j._status === 401 ? 'You were logged out. Log in again, then save.' : j._status === 403 ? 'Security check failed. Reload the page, then save again.' : saveFail(j, 'Nothing was saved.'));
      }
      b.textContent = tr('Save Settings'); $('#ix-sferr').textContent = '';
      if ((j.state.lang || 'en') !== (S.lang || 'en')) { Object.assign(S, j.state); remember(S); location.reload(); return; }   // (1.90.0) a new language: everything is drawn again
      if (j.state.theme !== S.theme) K.storeTheme(j.state.theme);   // a newly saved theme becomes this browser's theme too (shown on close)
      try { localStorage.setItem('hub-theme-site', j.state.theme); } catch (e) {}
      Object.assign(S, j.state); remember(S); applyAttrs(); applyColors(); applyFont(); applySizes(); redraw();
      draft = JSON.parse(JSON.stringify(S));
      if (curSub) pane(curSub);   // the open section edits the new draft from here on
      var dr = document.getElementById('ix-drawer'); if (dr) dr.remove();   // the phone menu is drawn again with the new tab names
      toast(changed.length ? 'Settings saved: ' + changed.slice(0, 4).join(', ') + (changed.length > 4 ? ', …' : '.') : 'Settings saved. Nothing had changed.');
    }, function () { fail("Couldn't reach the server, so nothing was saved. Check your connection and save again."); });
  }

  /* --- Security ---
     One place for everything a password guards. An overview says what your one password protects; each part folds
     open below it. Info's encrypted tabs and backup encryption are managed here too (change, switch, remove), so the
     same password can do it all. The open/closed state of each part is kept while it redraws. */
  var secRefresh = null;
  /* (1.86.1) a row's button with data-xo="key" (data-xc: its label while open, Cancel if not given) opens the row's .ix-rc-x under it;
     open[key] remembers it across redraws. Security and Updates use it. */
  function bindRows(box, open) {
    box.querySelectorAll('[data-xo]').forEach(function (bt) {
      var row = bt.closest('.ix-rc'), x = row && row.querySelector('.ix-rc-x'), lab = bt.textContent, pri = bt.classList.contains('pri'); if (!x) return;
      var set = function (on) { x.hidden = !on; bt.setAttribute('aria-expanded', String(on)); bt.textContent = on ? (bt.dataset.xc || tr('Cancel')) : lab; bt.classList.toggle('pri', pri && !on); open[bt.dataset.xo] = on; };
      set(!!open[bt.dataset.xo]);
      bt.onclick = function () { set(x.hidden); if (!x.hidden) { var f = x.querySelector('input:not([type=checkbox]),button'); if (f) f.focus(); } };
      /* (1.86.19) keyboard: Escape closes the form that opened in place and puts you back on its button; a button that only says
         Show or Change also says which row it is for, for screen readers */
      x.onkeydown = bt.onkeydown = function (e) { if (e.key !== 'Escape' || x.hidden) return; e.preventDefault(); e.stopPropagation(); set(false); bt.focus(); };
      var tt = row.querySelector('.ix-rc-t>b') || row.querySelector('.ix-rc-t'); if (tt && ['Show', 'Change', 'Manage', 'Open', 'Set Up'].map(function (w) { return tr(w); }).indexOf(lab.trim()) >= 0) bt.setAttribute('aria-label', lab.trim() + ': ' + tt.textContent.trim());
    });
  }
  function ecField(id, label, type, auto, hint, wrapId, extra) {
    return '<div class="ix-fd"' + (wrapId ? ' id="' + wrapId + '" hidden' : '') + '><label for="' + id + '">' + label + '</label><input type="' + type + '" id="' + id + '" autocomplete="' + auto + '"' + (extra || '') + '>' + (hint ? '<small>' + hint + '</small>' : '') + '</div>';
  }
  function ecChip(k, v, good) { return '<span class="ix-chip' + (good ? ' on' : '') + '"><b>' + k + '</b>' + v + '</span>'; }
  /* More building blocks (shared): a part heading, check rows. */
  function tabHead(icon, title, desc) {   // (1.86.2) a part heading with one line under it, like Security's parts (the icon is the section's own, in the page title)
    return '<div class="ix-sect">' + title + '</div>' + (desc ? '<p class="ix-sectd">' + desc + '</p>' : '');
  }
  function checkRow(cls, mark, title, text) {
    return '<div class="ix-chkrow ' + cls + '"><span>' + mark + '</span><div>' + (title ? '<b>' + title + '</b>' : '') + (text ? (title ? '<small>' : '<div>') + text + (title ? '</small>' : '</div>') : '') + '</div></div>';
  }
  function spinRow(t) { return '<div class="ix-row"><span class="ix-spin" aria-hidden="true"><i></i><i></i><i></i></span><span>' + (t || tr('Loading…')) + '</span></div>'; }
  function copyText(t, done) { K.copyText(t).then(done); }
  /* how strong a new password looks: length counts most, then mixing letters, digits and symbols */
  function pwScore(s) {
    var n = s.length, kinds = (/[a-z]/.test(s) ? 1 : 0) + (/[A-Z]/.test(s) ? 1 : 0) + (/\d/.test(s) ? 1 : 0) + (/[^A-Za-z0-9]/.test(s) ? 1 : 0);
    if (n < 8) return { pct: 14, cls: 'bad', label: tr('Too short: use at least 8 characters') };
    var pts = (n >= 12 ? 1 : 0) + (n >= 16 ? 1 : 0) + (kinds >= 3 ? 1 : 0) + (kinds === 4 ? 1 : 0);
    return pts === 0 ? { pct: 38, cls: 'warn', label: tr('Weak: add length or mix in digits and symbols') } : pts === 1 ? { pct: 58, cls: 'warn', label: tr('Fair: a few more characters would help') } :
           pts === 2 ? { pct: 80, cls: 'good', label: tr('Good') } : { pct: 100, cls: 'good', label: tr('Strong') };
  }

  /* (1.86.0) Security in three parts, one under the other, with no tabs: Login (the password, one Second Step choice and passkeys),
     Lock Private Data (the passphrase with its recovery key) and Devices (where you are logged in, the trusted browsers among them).
     Two things count: a Second Step at login, and Lock Private Data. HTTPS is the host's setting: it shows as a warning only while it is
     off. Old addresses like #security/two-step-login scroll to the part that now holds it.
     (1.86.1) Each part is one box of rows, with where it stands beside its heading; a button on a row opens what it needs under that row. */
  var SEC_PART = { login: 'login', 'sign-in': 'login', password: 'login', passkeys: 'login', 'two-step-login': 'login', 'telegram-login-approval': 'login', 'login-approval': 'login',
                   data: 'data', 'data-protection': 'data', encryption: 'data', devices: 'dev', 'trusted-browsers': 'dev', dev: 'dev' };
  var STEP2 = { off: tr('Off'), app: tr('Authenticator App'), tg: tr('Telegram Tap'), both: tr('Both') };
  function pSecurity(p) {
    var head = function (id, t) { return '<div class="ix-sect" id="ix-sp-' + id + '">' + t + '<span class="ix-secp" data-sp="' + id + '"></span></div>'; };
    p.innerHTML = '<div id="ix-sov"></div>' +
      head('login', tr('Login')) + '<div class="ix-autob ix-secb"><div data-body="pw"></div><div data-body="ss"></div><div data-body="pk"></div><div data-body="lo"></div></div>' +
      head('data', tr('Lock Private Data')) + '<div class="ix-autob ix-secb" data-body="enc"></div>' +
      head('dev', tr('Devices')) + '<div class="ix-autob ix-secb" data-body="dev"></div>';
    var body = function (k) { return p.querySelector('[data-body="' + k + '"]'); };
    var st = { vault: null, sv: null, svUse: [], pk: [], pkSecure: false, tabs: 0, bk: {}, ap: { trusted: [] }, want: null, open: {} };
    var jump = SEC_PART[TABSEL.security]; st.open.pk = TABSEL.security === 'passkeys'; st.open.enc = /^(encryption|data-protection)$/.test(TABSEL.security || ''); delete TABSEL.security;   // an old tab address: scroll to its part once (#security/passkeys opens them)

    /* an old address scrolls to its part once the parts have their height: after the first drawing, and again when Devices has its list (it comes last) */
    function toPart(last) { if (jump && jump !== 'login') { var h = p.querySelector('#ix-sp-' + jump); if (h) h.scrollIntoView({ block: 'start' }); } if (last) jump = null; }
    function secondState() { return S.twoStep && st.ap.on ? 'both' : S.twoStep ? 'app' : st.ap.on ? 'tg' : 'off'; }
    function overview() {
      var ss = secondState(), dataOn = encOn() && st.rec, key = ss + (dataOn ? 1 : 0);
      if (st.ovKey !== undefined && st.ovKey !== key) ovFresh();   // the count in the header and the menu follows a change
      st.ovKey = key;
      p.querySelector('#ix-sov').innerHTML = S.https ? '' : location.protocol === 'https:' ? '<div class="ix-checks ix-secw">' + checkRow('warn', '!', tr('Your Proxy Is Not Listed'), tr('You are on HTTPS, but the site can\'t tell, so passkeys don\'t work. Settings > Health shows the line to add.')) + '</div>' : '<div class="ix-checks ix-secw">' + checkRow('warn', '!', tr('This Page Is Not Using HTTPS'), tr('Turn on SSL with your host. On a home server without a domain, Tailscale gives it a private https address (the Install page on the website has the steps). With a domain, use a reverse proxy such as Caddy or Nginx Proxy Manager. Files, locked data and passkeys need it.')) + '</div>';
      var pill = function (id, txt, cls) { var e = p.querySelector('[data-sp="' + id + '"]'); if (e) { e.textContent = txt; e.className = 'ix-secp ix-pill ' + cls; } };
      pill('login', ss === 'off' ? tr('Second Step Off') : tr('Second Step') + ': ' + STEP2[ss], ss === 'off' ? 'warn' : 'good');
      pill('data', dataOn ? tr('Locked') : encOn() ? tr('Recovery Key Missing') : tr('Not Locked'), dataOn ? 'good' : 'warn');
      var lo = body('lo').querySelector('.ix-lockt');
      if (lo) lo.innerHTML = '<p><b>' + tr('No phone with you?') + '</b> ' + (S.twoStep ? tr('Type one of your recovery codes instead of the 6-digit code.') : tr('With the Authenticator App on, a recovery code can stand in for the code.')) + '</p>' +
        '<p>' + tr('<b>Telegram can\'t be reached?</b> The login goes through, because the password was already right.') + '</p>' +
        '<p>' + tr('<b>Locked out completely?</b> In your hosting file manager, delete {file1} (the Telegram tap) or {file2} (the password and the app code), then open the site right away and choose a new password.', { file1: '<code>site-data/core/login-approval.php</code>', file2: '<code>site-data/core/auth.php</code>' }) + '</p>';
    }
    /* (1.86.1) one way to open a row: a button with data-xo opens the part under its row (and reads Cancel or Close while it is open) */
    function load() {
      return Promise.all([
        fetch(ROOT + 'web/info/api.php', { credentials: 'same-origin', cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }),
        api('bkkey').catch(function () { return {}; }), api('approval').catch(function () { return {}; }),
        fetch(ROOT + 'web/links/api.php?action=get', { credentials: 'same-origin', cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }),
        api('sv_get').catch(function () { return {}; }), api('pk_list').catch(function () { return {}; })
      ]).then(function (r) {
        var info = r[0];
        st.pk = r[5] && r[5].ok ? r[5].keys : []; st.pkSecure = !!(r[5] && r[5].secure);
        st.sv = r[4] && r[4].ok && r[4].vault && r[4].vault.wrap ? r[4].vault : null; st.svUse = (r[4] && r[4].use) || [];
        st.vault = info && info.page && info.page.vault || null;
        st.info = info; st.tabs = info && info.tabs ? info.tabs.filter(function (t) { return t.enc; }).length : 0;
        st.bk = r[1] && r[1].ok ? r[1] : {}; st.ap = r[2] && r[2].ok ? r[2] : { trusted: [] };
        st.lenc = r[3] && r[3].data && r[3].data.tabs ? r[3].data.tabs.filter(function (t) { return typeof t.enc === 'string'; }).length : 0;
        st.lvault = r[3] && r[3].data && r[3].data.settings && r[3].data.settings.vault && r[3].data.settings.vault.wrap ? r[3].data.settings.vault : null;
        st.rec = !!((st.vault && st.vault.rec) || (st.lvault && st.lvault.rec) || (st.sv && st.sv.rec));
        st.recGap = st.rec && ((st.vault && !st.vault.rec) || (st.lvault && !st.lvault.rec) || (st.sv && !st.sv.rec));   // a key made before the site key existed does not cover it
        overview(); drawEnc(); drawPk(); drawSecond(); drawDevices();
        toPart();
      });
    }
    secRefresh = function () { overview(); };

    /* Password: one row; Change Password opens the form under it */
    body('pw').innerHTML = rowCard({ ic: ICON.key, title: tr('Website Password'), desc: tr('One password opens every page. Changing it logs out your other devices.'),
      act: '<button type="button" class="ix-btn" id="ix-cpo" data-xo="pw">' + tr('Change Password') + '</button>', hide: true,
      body: '<form id="ix-cp"><div class="ix-frm">' + ecField('ix-cur', tr('Current Password'), 'password', 'current-password') + ecField('ix-n1', tr('New Password'), 'password', 'new-password') + ecField('ix-n2', tr('Type It Again'), 'password', 'new-password') + '</div>' +
        '<div class="ix-fact"><div class="ix-meterw" id="ix-pwm"><div class="ix-meter"><i></i></div><small></small></div><button class="ix-btn pri">' + tr('Change Password') + '</button></div><p class="ix-err" id="ix-cpe"></p></form>' });
    bindRows(body('pw'), st.open);
    /* Locked Out? is the last row of Login: what to do without your phone, without Telegram, or with no way in */
    body('lo').innerHTML = rowCard({ cls: 'ix-quiet', ic: ICON.info, title: tr('Locked Out?'), desc: tr('What to do without your phone, without Telegram, or with no way in at all.'),
      act: '<button type="button" class="ix-btn" data-xo="lo" data-xc="' + tr('Close') + '">' + tr('Show') + '</button>', hide: true, body: '<div class="ix-lockt"></div>' });
    bindRows(body('lo'), st.open);
    p.querySelector('#ix-n1').oninput = function () {
      var r = pwScore(this.value), m = p.querySelector('#ix-pwm'), bar = m.querySelector('i');
      m.classList.toggle('on', !!this.value); bar.style.width = this.value ? r.pct + '%' : '0'; bar.className = r.cls; m.querySelector('small').textContent = this.value ? r.label : '';
    };
    p.querySelector('#ix-cp').onsubmit = function (e) {
      e.preventDefault(); var er = p.querySelector('#ix-cpe');
      if (p.querySelector('#ix-n1').value !== p.querySelector('#ix-n2').value) { er.textContent = tr("The two new passwords don't match."); return; }
      var cur = p.querySelector('#ix-cur').value, nw = p.querySelector('#ix-n1').value, btn = e.target.querySelector('button.pri');
      btn.disabled = true; er.textContent = tr('Changing…');
      Promise.all([rewrapVault(cur, nw), rewrapLinks(cur, nw)]).then(function (r) {
        var v = r[0], lv = r[1];
        return api('password', { current: cur, password: nw, vault: v ? v.vault : null, prev: v ? v.prev : '', linksVault: lv ? lv.vault : null, linksPrev: lv ? lv.prev : '' }).then(function (j) {
          if (!j.ok) { er.textContent = trm(j.error); return; }
          S.csrf = j.csrf; e.target.reset(); p.querySelector('#ix-n1').oninput();
          var also = [];
          if (j.vault) also.push(tr('Info\'s encrypted tabs use the new password too.'));
          if (j.links) also.push(tr('Links\' encrypted tabs use the new password too.'));
          if (j.backup) also.push(tr('New encrypted backups use the new password; files made before today still open with the old one.'));
          er.innerHTML = '<span class="ix-ok">' + esc([tr('Password changed. Other devices are logged out.')].concat(also).join(' ')) + '</span>';
          load();
        });
      }).catch(function () { er.textContent = tr("Can't reach the server. Nothing was changed."); }).finally(function () { btn.disabled = false; });
    };
    /* Passkeys (1.61.0): log in with a fingerprint, face, PIN or security key. Adding or removing one needs the website password. */
    function drawPk() {
      var b = body('pk'), keys = st.pk || [], can = !!(window.PublicKeyCredential && st.pkSecure && window.isSecureContext);
      var when1 = function (t) { return t ? K.when(t) : tr('never'); };
      var list = keys.length ? '<div class="ix-devs">' + keys.map(function (k) {
        return '<div class="ix-dev"><span class="ix-dev-i" aria-hidden="true">' + svg(ICON.key) + '</span><div class="ix-dev-b"><b>' + esc(k.name) + '</b><small>' + esc(tr('Added {when}', { when: when1(k.at) }) + ' · ' + tr('Last used: {when}', { when: when1(k.last) })) + '</small></div>' +
          '<button type="button" class="ix-btn" data-pkren="' + esc(k.id) + '">' + tr('Rename') + '</button><button type="button" class="ix-btn danger" data-pkdel="' + esc(k.id) + '">' + tr('Remove') + '</button></div>'; }).join('') + '</div>'
        : '<p class="ix-note">' + tr('No passkey yet. Add one here, on this device or with a security key.') + '</p>';
      /* (1.86.0) one row in Login: what passkeys are and how many you have; Manage opens your passkeys and Add a Passkey under it */
      var n = keys.length ? tr('{n} passkey.|{n} passkeys.', { n: keys.length }) + ' ' : '';
      b.innerHTML = rowCard({ ic: ICON.device, title: tr('Passkeys'), desc: n + (can ? tr('Log in with your fingerprint, face or PIN instead of the password. A passkey skips the second step.') : tr('Passkeys need HTTPS and a browser that supports them.')),
        act: can || keys.length ? '<button type="button" class="ix-btn" id="ix-pko" data-xo="pk" data-xc="' + tr('Close') + '">' + (keys.length ? tr('Manage') : tr('Add a Passkey')) + '</button>' : '', hide: true,
        body: list + (can ? '<div id="ix-pkst"></div><p class="ix-err" id="ix-pke"></p>' : keys.length ? '<p class="ix-note">' + tr('You can still remove the ones you have: type your website password below.') + '</p><div class="ix-frm">' + ecField('ix-pkw', tr('Website Password'), 'password', 'current-password') + '</div><p class="ix-err" id="ix-pke"></p>' : '') });
      bindRows(b, st.open);
      var err = function (t) { var e = b.querySelector('#ix-pke'); if (e) e.textContent = trm(t); }, val = function (id) { var x = b.querySelector(id); return x ? x.value : ''; };
      /* (1.69.0) Add a Passkey is a Stepper: Name -> Your Device (the last button, #ix-pkadd, asks the device). A wrong password goes back. */
      var pkHost = b.querySelector('#ix-pkst');
      if (pkHost) stepper(pkHost, { kind: 'dots', linear: true, lastId: 'ix-pkadd', complete: tr('Ask My Device'),
        steps: [
          { title: tr('Name'), html: '<div class="ix-frm">' + ecField('ix-pkn', tr('Name'), 'text', 'off', '', '', ' placeholder="' + tr('Like My Phone or Laptop') + '"') + ecField('ix-pkw', tr('Website Password'), 'password', 'current-password') + '</div>',
            next: function (q, c) { if (!val('#ix-pkw')) { c.err(tr('Type your website password first.')); return false; } } },
          { title: tr('Your Device'), html: '<p>' + tr('Your browser or phone now asks which device or key to use: your fingerprint, face, PIN or a security key.') + '</p>',
            next: function (q, c) {
              var pw = val('#ix-pkw'), nm = val('#ix-pkn').trim() || tr('Passkey'); err('');
              return api('pk_register_begin', { password: pw }).then(function (j) {
                if (!j.ok) { if (j._status === 401) { var e = new Error('That isn\'t your website password.'); e.back = true; throw e; } throw new Error(j.error || 'Could not start.'); }
                var o = j.publicKey, H = window.HUB;
                return navigator.credentials.create({ publicKey: { challenge: H.b64uBuf(o.challenge), rp: o.rp, user: { id: H.b64uBuf(o.user.id), name: o.user.name, displayName: o.user.displayName }, pubKeyCredParams: o.pubKeyCredParams, timeout: o.timeout,
                  attestation: o.attestation, authenticatorSelection: o.authenticatorSelection, excludeCredentials: (o.excludeCredentials || []).map(function (x) { return { type: 'public-key', id: H.b64uBuf(x.id) }; }) } });
              }).then(function (cr) {
                if (!cr) throw new Error('No passkey was made.');
                var H = window.HUB;
                return api('pk_register_finish', { name: nm, response: { clientDataJSON: H.bufB64u(cr.response.clientDataJSON), attestationObject: H.bufB64u(cr.response.attestationObject) } });
              }).then(function (j) {
                if (!j.ok) throw new Error(j.error || 'The passkey was not saved.');
                st.pk = j.keys; toast('Passkey added.'); return true;
              }).catch(function (x) {
                var msg = x && x.name === 'NotAllowedError' ? 'No passkey was made: it was cancelled or timed out.' : x && x.name === 'InvalidStateError' ? 'This device already has a passkey here.' : (x && x.message) || 'Could not add a passkey.';
                msg = trm(msg);
                if (x && x.back) { setTimeout(function () { c.go(1); c.err(msg); }, 0); return false; }   // after the Stepper has finished this try
                throw new Error(msg);
              });
            } }],
        done: '<div class="ix-st-fin"><span class="ix-st-big"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7"/></svg></span><h3>' + tr('Passkey added') + '</h3><p>' + tr('It can log in without the password now.') + '</p></div>',
        onDone: function () { setTimeout(function () { drawPk(); overview(); }, 1200); } });
      // (1.62.1) Remove used to say nothing near the button: its messages went to the line in the box below, out of sight. Now each one also shows as a message on top.
      var say = function (t) { err(t); toast(t, true); };
      b.querySelectorAll('[data-pkdel]').forEach(function (x) { x.onclick = function () {
        var pw = val('#ix-pkw'), pwBox = b.querySelector('#ix-pkw');
        if (!pw) {
          say('Type your website password in the box below, then press Remove again.');
          if (pwBox) { pwBox.scrollIntoView({ block: 'center', behavior: 'smooth' }); pwBox.focus(); }
          return;
        }
        x.disabled = true; api('pk_delete', { id: x.dataset.pkdel, password: pw }).then(function (j) {
          if (!j.ok) { say(j._status === 401 ? 'That isn\'t your website password.' : j.error || 'Could not remove it.'); x.disabled = false; x.dataset.armed = ''; x.textContent = tr('Remove'); return; }
          st.pk = j.keys; toast('Passkey removed.'); drawPk(); overview();
        });
      }; });
      b.querySelectorAll('[data-pkren]').forEach(function (x) { x.onclick = function () {
        var k = keys.filter(function (y) { return y.id === x.dataset.pkren; })[0]; if (!k) return;
        var nn = window.prompt(tr('A new name for this passkey'), k.name); if (nn == null || !nn.trim()) return;
        api('pk_rename', { id: k.id, name: nn.trim() }).then(function (j) { if (j.ok) { st.pk = j.keys; drawPk(); } else toast(j.error || 'Could not rename it.', true); });
      }; });
    }

    /* (1.86.0) Second Step: one choice in place of the separate Two-Step Login and Telegram Login Approval parts. Picking another option
       shows what it takes to get there: the app is set up first (scan, type the code, save the recovery codes); the rest is one press with
       the website password. The server keeps the two as before, so "Both" is simply both on. */
    function drawSecond() {
      var b = body('ss'), a = st.ap; if (!b) return;
      if (!a.ok) { b.innerHTML = spinRow(); return; }
      var cur = secondState(), want = st.want || cur;
      /* (1.86.1) a row like the others, with the choice under it across the whole row; what is on now is the pill beside Login and the (now) mark */
      b.innerHTML = rowCard({ cls: 'ix-ssc', ic: ICON.shield, title: tr('Second Step'), desc: tr('After the password, a login also needs a code from your phone, a tap in Telegram, or both, so a stolen password alone gets nobody in. Passkeys and trusted browsers skip it.'),
        body: seg('ss', [['off', tr('Off')], ['app', tr('Authenticator App')], ['tg', tr('Telegram Tap')], ['both', tr('Both')]], want) +
          (want !== cur ? '<p class="ix-ssto">' + tr('From {a} to {b}', { a: '<b>' + STEP2[cur] + '</b>', b: '<b>' + STEP2[want] + '</b>' }) + '</p>' : '') + '<div id="ix-ssp"></div>' });
      var now = b.querySelector('[data-seg=ss] [data-v="' + cur + '"]'); if (now && want !== cur) now.classList.add('ix-now');
      bindSeg(b, function (k, v) { st.want = v === secondState() ? null : v; drawSecond(); });
      var pn = b.querySelector('#ix-ssp'), go2 = function () { var g = pn.querySelector('#ix-apgo'); if (g) g.onclick = function (e) { e.preventDefault(); go('notifications/setup'); }; };
      var cancel = '<button type="button" class="ix-btn" id="ix-ssx">' + tr('Cancel') + '</button>';
      pn.onkeydown = function (e) { if (e.key !== 'Escape') return; var x = pn.querySelector('#ix-ssx'); if (!x) return; e.preventDefault(); e.stopPropagation(); st.want = null; drawSecond(); var w = body('ss') && body('ss').querySelector('[data-seg=ss] [aria-pressed=true]'); if (w) w.focus(); };   // (1.86.19) Escape cancels a Second Step change
      pn.onclick = function (e) { var t = e.target;   // Cancel and Done for the whole panel (the app's steps draw Cancel again)
        if (t.id === 'ix-ssx') { st.want = null; drawSecond(); } else if (t.id === 'ix-ssdone') after(); };
      var after = function () { st.want = null; return api('approval').then(function (n) { st.ap = n && n.ok ? n : st.ap; overview(); drawSecond(); drawDevices(); }); };
      if (want === cur) {   // nothing to change: what it does now, and the recovery codes when the app is on
        pn.innerHTML = cur === 'off' ? '<p class="ix-note">' + tr('Pick one above to set it up.') + '</p>'
          : (cur !== 'app' ? '<p class="ix-note">' + tr('Every new browser waits until you tap <b>Approve</b> in Telegram. You see every login and can refuse it.') + '</p>' : '') +
            (cur !== 'tg' ? '<div class="ix-chips" style="margin:4px 0 12px">' + ecChip(tr('Recovery Codes Left'), String(S.recoveryLeft), S.recoveryLeft > 2) + '</div>' +
              (S.recoveryLeft <= 2 ? '<p class="ix-note">' + tr('Running low. Make new recovery codes and keep them somewhere safe.') + '</p>' : '') +
              '<div class="ix-fact ix-fbot">' + ecField('ix-2p', tr('Website Password'), 'password', 'current-password', '', '', ' placeholder="' + tr('Needed for new codes') + '"') +
              '<button type="button" class="ix-btn" id="ix-rc">' + tr('New Recovery Codes') + '</button></div><p class="ix-err" id="ix-2e"></p><div id="ix-rcs"></div>' : '');
        var rc = pn.querySelector('#ix-rc');
        if (rc) rc.onclick = function () { api('recovery_new', { password: pn.querySelector('#ix-2p').value }).then(function (j) {
          if (!j.ok) { pn.querySelector('#ix-2e').textContent = trm(j.error); return; } S.recoveryLeft = j.recovery.length; overview(); showCodes(pn.querySelector('#ix-rcs'), j.recovery); }); };
        return;
      }
      var needApp = (want === 'app' || want === 'both') && !S.twoStep, dropApp = (want === 'off' || want === 'tg') && S.twoStep;
      var needTg = (want === 'tg' || want === 'both') && !a.on, dropTg = (want === 'off' || want === 'app') && a.on;
      if (needTg && !a.telegram) {
        pn.innerHTML = '<div class="ix-status"><span>!</span><span><b>' + tr('The Telegram tap needs the Telegram bot.') + '</b> <a href="#" id="ix-apgo">' + tr('Set it up in Notifications') + '</a> ' + tr('Then come back here.') + '</span></div><div class="ix-row">' + cancel + '</div>';
        go2(); return;
      }
      if (needApp) {   // the app first; once it is on, the panel shows what is left (if anything)
        pn.innerHTML = (needTg || dropTg ? '<p class="ix-note">' + tr('First the app. Then one more press finishes the switch.') + '</p>' : '') + '<div id="ix-2fa"></div>';
        twoStep(pn.querySelector('#ix-2fa'), function () { pn.insertAdjacentHTML('beforeend', '<div class="ix-row"><button type="button" class="ix-btn pri" id="ix-ssdone">' + tr('Done') + '</button></div>'); }, cancel);
        return;
      }
      var says = [];
      if (needTg) says.push(tr('This turns on the Telegram tap.')); if (dropTg) says.push(tr('This turns off the Telegram tap.')); if (dropApp) says.push(tr('This turns off the app\'s code.'));
      var label = want === 'off' ? tr('Turn Off the Second Step') : tr('Switch to {name}', { name: STEP2[want] });
      pn.innerHTML = '<p class="ix-note">' + says.join(' ') + (want === 'off' ? ' ' + tr('A stolen password would then be enough to log in.') : '') + (dropApp ? ' ' + tr('Your recovery codes stop working.') : '') + '</p>' +
        '<form class="ix-fact ix-fbot" id="ix-ssf">' + ecField('ix-ssw', tr('Website Password'), 'password', 'current-password', '', '', ' placeholder="' + tr('To confirm it is you') + '"') +
        '<button class="ix-btn ' + (want === 'off' ? 'danger' : 'pri') + '">' + label + '</button>' + cancel + '</form><p class="ix-err" id="ix-sse"></p>';
      pn.querySelector('#ix-ssf').onsubmit = function (e) {
        e.preventDefault(); var pw = pn.querySelector('#ix-ssw').value, er = pn.querySelector('#ix-sse'), btn = e.target.querySelector('button.pri,button.danger');
        if (!pw) { er.textContent = tr('Type your website password.'); return; }
        var steps = [];
        if (needTg) steps.push(function () { return api('approval_on', { password: pw }); });
        if (dropTg) steps.push(function () { return api('approval_off', { password: pw }); });
        if (dropApp) steps.push(function () { return api('twostep_disable', { password: pw }).then(function (j) { if (j.ok) S.twoStep = false; return j; }); });
        btn.disabled = true; er.textContent = tr('Saving…');
        steps.reduce(function (pr, f) { return pr.then(function (j) { return j && !j.ok ? j : f(); }); }, Promise.resolve(null)).then(function (j) {
          if (j && !j.ok) { toast(j.error || 'That did not work.', true); after(); return; }   // a part may have changed: show where things stand now
          toast(want === 'off' ? 'The second step is off.' : 'Second step: ' + STEP2[want] + '.'); after();
        }).catch(function () { er.textContent = tr("Can't reach the server."); btn.disabled = false; });
      };
    }
    /* Encryption: one passphrase, a second password for secure data. It locks Info's encrypted tabs, Links' encrypted tabs and backup
       files (also the ones sent to Telegram). Set it or remove it; that is all there is to do here. */
    function encOn() { return !!(st.bk && st.bk.pp); }
    function drawEnc() {
      var b = body('enc'), bk = st.bk, on = encOn();
      if (!bk.ok) { b.innerHTML = spinRow(); return; }
      var cnt = function (n, has, hint) { return has ? tr('{n} tab encrypted|{n} tabs encrypted', { n: n }) : hint; };
      var fd = function (id, label, auto, hint, wrapId) { return ecField(id, label, 'password', auto, hint, wrapId); };
      /* (1.86.1) one box of rows, like Login: where it stands, then Recovery Key, Change Passphrase, This Device and Remove Encryption.
         A button on a row opens its form under the row; a missing recovery key is the one button in colour. */
      var what = [tr('Info') + ': ' + cnt(st.tabs, !!st.vault, tr('none')), tr('Links') + ': ' + cnt(st.lenc, !!st.lvault, tr('none')),
        tr('Files, Cards, Presets') + ': ' + (st.sv ? (st.svUse.length ? tr('{list} locked', { list: st.svUse.map(function (x) { return tr(x); }).join(', ') }) : tr('ready')) : tr('none')),
        tr('Backups') + ': ' + (bk.available ? (bk.set ? tr('locked') : tr('not locked')) : tr('not available on this host'))].join(' · ');
      var older = (!on && (st.vault || st.lvault || bk.set)) ? ' ' + tr('Some locked data still uses an older key; setting the passphrase moves it all.') : '';
      var recOk = st.rec && !st.recGap, html;
      if (!on) {
        html = rowCard({ cls: 'ix-encs', ic: ICON.lock, title: tr('Lock Private Data'), desc: tr('One passphrase locks your Files, Cards and saved presets, the encrypted tabs in Info and Links, and your backup files. Only you can unlock them, even if someone copies your server.') + older + (window.HubVault.ok() ? '' : ' ' + tr('It needs an https address.')),   // (1.89.16) said first, not after three steps
          act: window.HubVault.ok() ? '<button type="button" class="ix-btn pri" data-xo="enc">' + tr('Set a Passphrase') + '</button>' : '', hide: true, body: '<div id="ix-encst"></div><p class="ix-err" id="ix-ee"></p>' });
      } else {
        html = rowCard({ cls: 'ix-encs', ic: ICON.lock, title: tr('Your Private Data Is Locked'), desc: what + '. ' + tr('To lock a tab: edit it, then choose Encrypted Tab.') }) +
          '<div id="ix-rec">' + rowCard({ cls: recOk ? '' : 'warn', ic: ICON.box, title: tr('Recovery Key'), desc: recOk ? tr('Created. A spare way in if you ever forget the passphrase: it opens your locked data and lets you set a new passphrase.') : st.recGap ? tr('Your recovery key is older than Files and Cards, so it does not open them. Make a new one.') : tr('Missing. Without one, a forgotten passphrase means your locked data is lost.'),
            act: '<button type="button" class="ix-btn' + (recOk ? '' : ' pri') + '" data-xo="rec">' + (st.rec ? tr('Make a New One') : tr('Create Recovery Key')) + '</button>', hide: true,
            body: '<p class="ix-note">' + tr('Keep it somewhere safe (print it, or put it in a password manager): anyone who has it can open your locked data.') + '</p><div class="ix-frm">' + fd('ix-rpp', tr('Your Passphrase'), 'off') + fd('ix-rpw', tr('Website Password'), 'current-password') + '</div>' +
              '<div class="ix-fact"><p class="ix-err" id="ix-re"></p><button type="button" class="ix-btn pri" id="ix-rmk">' + (st.rec ? tr('Make a New Recovery Key') : tr('Create Recovery Key')) + '</button>' +
              (st.rec ? '<button type="button" class="ix-btn danger" id="ix-rdel">' + tr('Remove Recovery Key') + '</button>' : '') + '</div><div id="ix-rshow"></div>' }) + '</div>' +
          rowCard({ ic: ICON.key, title: tr('Change Passphrase'), desc: tr('Your locked data is not touched. New backups use the new passphrase; older backup files keep opening with the old one.'),
            act: '<button type="button" class="ix-btn" data-xo="chg">' + tr('Change') + '</button>', hide: true,
            body: '<div class="ix-frm">' + fd('ix-ccur', tr('Current Passphrase or Recovery Key'), 'off') + fd('ix-cpw', tr('Website Password'), 'current-password') + fd('ix-cn1', tr('New Passphrase'), 'new-password') + fd('ix-cn2', tr('Type It Again'), 'new-password') + '</div>' +
              '<div class="ix-fact"><p class="ix-err" id="ix-ce"></p><button type="button" class="ix-btn pri" id="ix-cgo">' + tr('Change Passphrase') + '</button></div>' }) +
          rowCard({ ic: ICON.desktop, title: tr('This Device'), desc: tr('With "Keep unlocked on this device" ticked, this browser keeps your data open until you log out. Forget the kept keys to make it ask next time.'),
            act: '<button type="button" class="ix-btn" id="ix-forget">' + tr('Forget Keys') + '</button>' }) +
          '<form id="ix-ef">' + rowCard({ cls: 'danger', ic: ICON.out, title: tr('Remove Encryption'), desc: tr('Locked tabs turn back into normal private tabs (still hidden from visitors) and backup files stop being locked.'),
            act: '<button type="button" class="ix-btn danger" data-xo="rm">' + tr('Remove') + '</button>', hide: true,
            body: '<div class="ix-frm">' + fd('ix-ecur', tr('Your Passphrase'), 'off') + fd('ix-epw', tr('Website Password'), 'current-password') + '</div>' +
              fd('ix-eold', tr('Earlier Passphrase'), 'off', tr('The one your existing locked tabs use now.'), 'ix-eoldw') +
              '<div class="ix-fact"><p class="ix-err" id="ix-ee"></p><button type="button" class="ix-btn danger" id="ix-erm">' + tr('Remove Passphrase') + '</button></div>' }) + '</form>';
      }
      b.innerHTML = html; bindRows(b, st.open);
      var er = b.querySelector('#ix-ee'), val = function (id) { var x = b.querySelector(id); return x ? x.value : ''; };
      var run = function (btn, msg, work, ok) {
        btn.disabled = true; er.textContent = msg;
        work().then(function () { er.textContent = ''; toast(ok); afterVaultChange(); })
          .catch(function (x) { er.textContent = x && x.user ? trm(x.message) : tr("Can't reach the server. Nothing was changed."); if (x && x.needOld) b.querySelector('#ix-eoldw').hidden = false; if (btn.dataset.armed) { btn.dataset.armed = ''; btn.textContent = tr('Remove Passphrase'); } })
          .finally(function () { btn.disabled = false; });
      };
      /* (1.69.0) the first passphrase is a Stepper: Passphrase -> Confirm It's You (sets it) -> Recovery Key (made and shown at once) */
      var fg = b.querySelector('#ix-forget');   // (1.79.0) "Keep unlocked on this device" is easy to find: here it can be undone, and the unlock window offers it
      if (fg) fg.onclick = function () { if (window.HubVault) window.HubVault.devDropAll(); toast('This device will ask for your passphrase again.'); };
      if (!on) {
        var recCode = '', recFail = function (x) { return x && x.user ? trm(x.message) : tr("Can't reach the server. Nothing was changed."); };
        stepper(b.querySelector('#ix-encst'), { kind: 'numbers', linear: true, complete: tr('Finish'),
          steps: [
            { title: tr('Passphrase'), html: '<p>' + tr('At least 8 characters. A few words you will remember work better than a short jumble.') + '</p><div class="ix-frm">' + fd('ix-en1', tr('New Passphrase'), 'new-password') + fd('ix-en2', tr('Type It Again'), 'new-password') + '</div>' +
                '<label class="ix-chk"><input type="checkbox" id="ix-eack"> ' + tr('I understand a lost passphrase cannot be recovered without a recovery key') + '</label>',
              next: function (p, c) {
                if (val('#ix-en1').length < 8) { c.err(tr('Use at least 8 characters for the passphrase.')); return false; }
                if (val('#ix-en1') !== val('#ix-en2')) { c.err(tr('The two passphrases are not the same.')); return false; }
                if (!b.querySelector('#ix-eack').checked) { c.err(tr('Please confirm you understand the passphrase can\'t be recovered.')); return false; } } },
            { title: tr('Confirm It\'s You'), html: fd('ix-epw', tr('Website Password'), 'current-password', tr('To confirm that it is you. This sets the passphrase.')) +
                fd('ix-eold', tr('Earlier Passphrase'), 'off', tr('The one your existing locked tabs use now.'), 'ix-eoldw'),
              next: function (p, c) {
                if (!val('#ix-epw')) { c.err(tr('Type your website password.')); return false; }
                return PP.set({ pp: val('#ix-en1'), site: val('#ix-epw'), old: val('#ix-eold') }).then(function () { toast('Passphrase set. Info tabs, Links tabs and backups use it now.'); return true; },
                  function (x) { if (x && x.needOld) b.querySelector('#ix-eoldw').hidden = false; throw new Error(recFail(x)); });
              } },
            { title: tr('Recovery Key'), html: '<p>' + tr('A spare way in: if you ever forget the passphrase, this code opens your locked data and lets you set a new passphrase. It is shown only once. You can also make it later, in this section.') + '</p>' +
                '<div id="ix-ercode"><div class="ix-row"><button type="button" class="ix-btn pri" id="ix-ermk">' + tr('Make My Recovery Key') + '</button></div></div>' +
                '<label class="ix-chk" id="ix-erackw" hidden><input type="checkbox" id="ix-erack"> ' + tr('I saved the recovery key somewhere safe') + '</label>',
              // (1.69.0) made on a click, not on arrival: it is slow work (600,000 rounds), and some people want it later
              enter: function (p, c) {
                var mk = p.querySelector('#ix-ermk'); if (!mk || mk.__on) return; mk.__on = true;
                mk.onclick = function () {
                  mk.disabled = true; mk.textContent = tr('Making it…'); c.err(''); c.block(3, true);
                  PP.makeRecovery({ pp: val('#ix-en1'), site: val('#ix-epw') }).then(function (code) {
                    recCode = code; st.rec = true;
                    p.querySelector('#ix-ercode').innerHTML = linkField({ id: 'ix-rcode', value: code, prefix: tr('Key'), readonly: true, copyId: 'ix-ercopy', label: tr('Recovery key'), cls: 'ix-uf-key', wrap: true });
                    p.querySelector('#ix-erackw').hidden = false; c.block(3, false);
                  }, function (x) { mk.disabled = false; mk.textContent = tr('Make My Recovery Key'); c.err(recFail(x)); c.block(3, false); });
                };
              },
              next: function (p, c) { if (recCode && !b.querySelector('#ix-erack').checked) { c.err(tr('Tick the box once you have saved it.')); return false; } } }],
          done: '<div class="ix-st-fin"><span class="ix-st-big"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7"/></svg></span><h3>' + tr('Encryption is on') + '</h3><p>' + tr('To lock a tab: edit it, then choose Encrypted Tab.') + '</p></div>',
          onDone: function () { setTimeout(afterVaultChange, 1400); } });
      }
      var cgo = b.querySelector('#ix-cgo');
      if (cgo) cgo.onclick = function () {
        var ce = b.querySelector('#ix-ce'), cur = val('#ix-ccur'), n1 = val('#ix-cn1'), site = val('#ix-cpw');
        if (!cur) { ce.textContent = tr('Type the current passphrase (or a recovery key).'); return; }
        if (n1.length < 8) { ce.textContent = tr('Use at least 8 characters for the new passphrase.'); return; }
        if (n1 !== val('#ix-cn2')) { ce.textContent = tr('The two new passphrases are not the same.'); return; }
        if (!site) { ce.textContent = tr('Type your website password.'); return; }
        cgo.disabled = true; ce.textContent = tr('Changing…');
        PP.set({ pp: n1, site: site, old: cur, change: true }).then(function () { ce.textContent = ''; toast('Passphrase changed. Info tabs, Links tabs and new backups use it now.'); afterVaultChange(); })
          .catch(function (x) { ce.textContent = x && x.user ? trm(x.message) : tr("Can't reach the server. Nothing was changed."); })
          .finally(function () { cgo.disabled = false; });
      };
      var rmk = b.querySelector('#ix-rmk'), rdel = b.querySelector('#ix-rdel');
      if (rmk) rmk.onclick = function () {
        var re = b.querySelector('#ix-re'), pp = val('#ix-rpp'), site = val('#ix-rpw');
        if (!pp || !site) { re.textContent = tr('Type the passphrase and your website password first.'); return; }
        rmk.disabled = true; re.textContent = tr('Making it…');
        PP.makeRecovery({ pp: pp, site: site }).then(function (code) {
          re.textContent = ''; st.rec = true;
          b.querySelector('#ix-rshow').innerHTML = '<div class="ix-status"><span class="ix-ok">✓</span><span><b>' + tr('Your recovery key. It is shown only now.') + '</b></span></div>' + linkField({ id: 'ix-rcode', value: code, prefix: tr('Key'), readonly: true, copyId: 'ix-rcopy', label: tr('Recovery key'), cls: 'ix-uf-key', wrap: true }) +
            '<p class="ix-note">' + tr('Save it before you close this. A key made earlier no longer works.') + '</p>';
          toast('Recovery key created.');
        }).catch(function (x) { re.textContent = x && x.user ? trm(x.message) : tr("Can't reach the server. Nothing was changed."); })
          .finally(function () { rmk.disabled = false; });
      };
      if (rdel) rdel.onclick = function () {
        var re = b.querySelector('#ix-re'), site = val('#ix-rpw');
        if (!site) { re.textContent = tr('Type your website password first.'); return; }
        rdel.disabled = true; re.textContent = tr('Removing…');
        PP.dropRecovery({ site: site }).then(function () { toast('Recovery key removed.'); afterVaultChange(); drawEnc(); })
          .catch(function (x) { re.textContent = x && x.user ? trm(x.message) : tr("Can't reach the server. Nothing was changed."); rdel.dataset.armed = ''; rdel.textContent = tr('Remove Recovery Key'); })
          .finally(function () { rdel.disabled = false; });
      };
      var rm = b.querySelector('#ix-erm');
      if (rm) rm.onclick = function () {
        var pp = val('#ix-ecur'), site = val('#ix-epw');
        if (!pp || !site) { er.textContent = tr('Type the passphrase and your website password first.'); return; }
        run(rm, tr('Decrypting…'), function () { return PP.remove({ pp: pp, site: site, old: val('#ix-eold') }); }, 'Passphrase removed. Encrypted tabs are normal private tabs now.');
      };
    }
    // Info open behind Settings holds the old key: it reloads so it never saves with it
    function afterVaultChange() { if (APP === 'info') setTimeout(function () { location.reload(); }, 900); else load(); }

    /* Devices (1.86.0): one list. Your logins, with a Trusted badge on this browser when it skips the second step, then the other trusted
       browsers (they skip it for 30 days). Recent Activity waits behind Show Activity. */
    function drawDevices() {
      var b = body('dev'); if (!b) return;
      if (!b.firstChild) b.innerHTML = spinRow();
      /* (1.86.1) one box: the summary row, then one row per device. A trusted browser that is also logged in is one row (same address,
         same browser), with a Trusted badge; one that is not logged in now shows on its own. Recent Activity is the last row. */
      var t = st.ap.trusted || [], until = function (x) { return tr('trusted until {date}', { date: new Date(x.until * 1000).toLocaleDateString(K.loc) }); };
      var brw = function (n) { return String(n || '').split(' ')[0].toLowerCase(); };
      var icon = function (n) { return svg(/Android|iOS|iPhone|iPad/.test(n || '') ? ICON.device : ICON.desktop); };
      api('activity').then(function (j) {
        if (!j || !j.ok) { b.innerHTML = '<p class="ix-err">' + esc(trm((j && j.error) || 'Could not load.')) + '</p>'; return; }
        var used = {}, ses = j.sessions.slice().sort(function (x, y) { return (y.me ? 1 : 0) - (x.me ? 1 : 0); });
        var trOf = function (x) {
          var hit = t.filter(function (r) { return !used[r.i] && ((x.me && r.me) || (r.ip && r.ip === x.ip && brw(r.name) === brw(x.who))); })[0];
          if (hit) used[hit.i] = 1; return hit;
        };
        var rows = ses.map(function (x) {
          var tst = trOf(x);
          return '<div class="ix-dev"><span class="ix-dev-i">' + icon(x.who) + '</span><div class="ix-dev-b"><b>' + esc(x.who || tr('Unknown Browser')) + (x.me ? ' <span class="ix-pill good">' + tr('This Device') + '</span>' : '') + (tst ? ' <span class="ix-pill">' + tr('Trusted') + '</span>' : '') + '</b>' +
            '<small>' + esc(x.ip || tr('Unknown address')) + ' · ' + esc(tr('logged in {when}', { when: ago(x.t) })) + (tst ? ' · ' + esc(until(tst)) : '') + '</small></div>' +
            (tst ? '<button type="button" class="ix-btn" data-untrust="' + tst.i + '">' + tr('Stop Trusting') + '</button>' : '') + (x.me ? '' : '<button type="button" class="ix-btn" data-rev="' + esc(x.id) + '">' + tr('Log Out') + '</button>') + '</div>';
        }).concat(t.filter(function (r) { return !used[r.i]; }).map(function (r) {
          return '<div class="ix-dev"><span class="ix-dev-i">' + icon(r.name) + '</span><div class="ix-dev-b"><b>' + esc(r.name) + ' <span class="ix-pill">' + tr('Trusted') + '</span></b>' +
            '<small>' + tr('Not logged in now') + ' · ' + esc(r.ip || tr('Unknown address')) + ' · ' + esc(tr('last used {when}', { when: when(r.last) })) + ' · ' + esc(until(r)) + '</small></div>' +
            '<button type="button" class="ix-btn" data-untrust="' + r.i + '">' + tr('Stop Trusting') + '</button></div>';
        }));
        var others = j.sessions.filter(function (x) { return !x.me; }).length, n = j.sessions.length;
        var ev = j.events.filter(function (e) { return LOGSEC[e.ev]; }).map(actRow);   // only the security events here; everything else is in Logs > Activity
        b.innerHTML = rowCard({ ic: ICON.users, title: tr('{n} Login|{n} Logins', { n: n }) + (t.length ? ' · ' + tr('{n} Trusted|{n} Trusted', { n: t.length }) : ''),
            desc: others ? tr('Lost a phone or used a shared computer? End every other login in one press.') : tr('You are logged in on this device only.') + (t.length ? '' : ' ' + tr('Tick "Trust this browser" when you log in to skip the second step there for 30 days.')),
            act: '<button type="button" class="ix-btn danger" data-ix="logout">' + tr('Log Out Here') + '</button><button type="button" class="ix-btn pri" id="ix-lo"' + (others ? '' : ' disabled') + '>' + tr('Log Out Other Devices') + '</button>' }) +
          (rows.length ? '<div class="ix-devs">' + rows.join('') + '</div>' : '') +
          rowCard({ cls: 'ix-quiet', ic: ICON.info, title: tr('Recent Activity'), desc: ev.length ? tr('Logins, wrong passwords and security changes: the last {n}.|Logins, wrong passwords and security changes: the last {n}.', { n: Math.min(ev.length, 20) }) : tr('Logins, wrong passwords and security changes appear here.'),
            act: (t.length > 1 ? '<button type="button" class="ix-btn danger" data-untrust="-1">' + tr('Stop Trusting All') + '</button>' : '') + (ev.length ? '<button type="button" class="ix-btn" data-xo="act" data-xc="' + tr('Close') + '">' + tr('Show') + '</button>' : ''), hide: true,
            body: '<div id="ix-act"><div class="ix-checks">' + ev.slice(0, 20).join('') + '</div></div>' });
        bindRows(b, st.open);
        b.querySelector('#ix-lo').onclick = function () { api('logoutall', {}).then(function (k) { if (k.ok) { S.csrf = k.csrf; toast('Every other device is logged out.'); drawDevices(); } else toast(k.error); }); };
        b.querySelectorAll('[data-rev]').forEach(function (x) { x.onclick = function () {
          x.disabled = true; api('session_revoke', { id: x.dataset.rev }).then(function (k) { toast(k.ok ? 'That device is logged out.' : (k.error || 'Could not log it out.')); drawDevices(); }); }; });
        b.querySelectorAll('[data-untrust]').forEach(function (x) { x.onclick = function () {
          x.disabled = true; api('approval_untrust', { i: +x.dataset.untrust }).then(function (k) { if (k.ok) toast('It asks for the second step again.'); return api('approval'); }).then(function (m) { if (m && m.ok) st.ap = m; drawDevices(); }); }; });
        var dp = p.querySelector('[data-sp="dev"]'); if (dp) { dp.textContent = tr('{n} Login|{n} Logins', { n: n }); dp.className = 'ix-secp ix-pill'; }
        toPart(true);
      }).catch(function () { b.innerHTML = '<p class="ix-err">' + tr('Can\'t reach the server.') + '</p>'; });
    }

    load();   // (1.77.1) drawn once, when the data is there: it used to draw with empty values first, and then change
  }
  /* POST to Info's own API (encrypted tabs live there) with the site's security token. Resolves the fetch Response. */
  function infoApi(b) {
    return fetch(ROOT + 'web/info/api.php', { method: 'POST', credentials: 'same-origin', cache: 'no-store', headers: { 'Content-Type': 'application/json', 'X-Hub-CSRF': S.csrf || '' }, body: JSON.stringify(b) });
  }
  /* Info's and Links' encrypted-tab keys: the shared encryption in shell.js (section 14, window.HubVault). Everything happens here. */
  var VK = (function () {
    var V = window.HubVault;
    return {
      unwrap: function (v, pass) {   // the raw key, or null when the password (or the recovery key) doesn't fit
        if (!V.ok()) return Promise.reject(new Error('Encrypted tabs need a secure (https) connection.'));
        return V.unwrap(v, pass);
      },
      wrap: V.wrap,
      use: function (raw) { return V.useKey(raw, true); },
      open: function (s, key) { return V.openDeep(key, s); }   // plain text from "enc1:..." (also text that was encrypted more than once)
    };
  })();
  /* Info's encrypted tabs that use the website password: their key is re-wrapped here, in the browser, with the new password
     (the server never sees the key). Resolves {vault, prev}, or null when there is nothing to re-wrap. */
  function rewrapVault(cur, nw) {
    if (!window.crypto || !crypto.subtle) return Promise.resolve(null);
    return fetch(ROOT + 'web/info/api.php', { credentials: 'same-origin', cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      var v = j && j.page && j.page.vault;
      if (!v || !v.login) return null;
      return VK.unwrap(v, cur).then(function (raw) {
        if (!raw) return null;   // wrapped with another password (changed while away): unlock it once in Settings › Security
        return VK.wrap(raw, nw, true).then(function (nv) { raw.fill(0); return { vault: nv, prev: v.wrap }; });
      });
    }, function () { return null; });
  }
  /* The same for Links' encrypted tabs: their key is wrapped with the website password and follows it here, in the browser. */
  function rewrapLinks(cur, nw) {
    if (!window.crypto || !crypto.subtle) return Promise.resolve(null);
    return fetch(ROOT + 'web/links/api.php?action=get', { credentials: 'same-origin', cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
      var v = j && j.data && j.data.settings && j.data.settings.vault;
      if (!v || !v.login || !v.wrap) return null;
      return VK.unwrap(v, cur).then(function (raw) {
        if (!raw) return null;   // locked with another password (changed while away): open it once in Links with "I changed my password"
        return VK.wrap(raw, nw, true).then(function (nv) { raw.fill(0); return { vault: nv, prev: v.wrap }; });
      });
    }, function () { return null; });
  }
  /* The encryption passphrase. It wraps the key of Info's encrypted tabs and the key of Links' encrypted tabs here, in the browser
     (the server never sees either key), and the server makes the backup key from it. set() also moves anything still locked the
     older way (your website password, or a separate Info passphrase) onto it; remove() opens every encrypted tab and turns it back
     into a normal private tab. Both can be run again after a failure: what is already done is left as it is. */
  var PP = (function () {
    var fail = function (t, needOld) { var e = new Error(t); e.user = true; e.needOld = !!needOld; throw e; };
    var getJson = function (u) { return fetch(ROOT + 'web/' + u, { credentials: 'same-origin', cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : fail('Could not read the saved data. Nothing was changed.'); }); };
    var linksApi = function (action, b) {
      return fetch(ROOT + 'web/links/api.php?action=' + action, { method: 'POST', credentials: 'same-origin', cache: 'no-store',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'bookmarks', 'X-Hub-CSRF': S.csrf || '' }, body: JSON.stringify(b) });
    };
    var okOrFail = function (r, what) {
      if (r.status === 401) return fail('That isn\'t your website password.');
      if (r.status === 429) return fail('Too many wrong tries. Wait a few minutes.');
      if (r.status === 409) return fail(tr(what) + ' has changed on another device. Close Settings and try again.');
      if (!r.ok) return fail('Could not save. Nothing was changed.');
      return r;
    };
    var checkSite = function (site) {
      return api('pp_check', { password: site }).then(function (j) {
        if (j.ok) return;
        if (j._status === 401) fail('That isn\'t your website password.');   // the server's own words ("Wrong password.") don't say which password
        fail(j.error || 'Could not check your website password.');
      });
    };
    var state = function () {
      return Promise.all([getJson('info/api.php'), getJson('links/api.php?action=get'), api('sv_get')]).then(function (r) {
        var ls = r[1].data && r[1].data.settings, sv = r[2] && r[2].ok && r[2].vault && r[2].vault.wrap ? r[2].vault : null;
        return { info: r[0], iv: (r[0].page && r[0].page.vault && r[0].page.vault.wrap) ? r[0].page.vault : null, links: r[1].data || {}, lv: ls && ls.vault && ls.vault.wrap ? ls.vault : null, sv: sv, use: (r[2] && r[2].use) || [] };
      });
    };
    // the site key (Files, Cards, Tools presets): the same wrap, saved through the core API with the website password
    var svSave = function (vault, prev, site) {
      return api('sv_save', { vault: vault, prev: prev, password: site }).then(function (j) {
        if (j.ok) return j;
        if (j._status === 401) fail('That isn\'t your website password.');
        if (j._status === 409) fail(tr('Passphrase') + ' has changed on another device. Close Settings and try again.');
        fail(j.error || 'Could not save. Nothing was changed.');
      });
    };
    var infoSave = function (vault, prev) { return infoApi({ action: 'save_vault', vault: vault, prev: prev, pw: '' }); };
    var linksSave = function (vault, prev, site) { return linksApi('save_vault', { vault: vault, prev: prev, pw: site }); };
    // the three keys in the order they are changed: site, Info, Links. Whatever moved is put back when a later one fails, so they never end up on different passphrases.
    var changeAll = function (d, o, mk) {   // mk(v, what) gives the vault to store, or null to leave it
      var undo = [];
      var one = function (v, what, save, back) {
        return Promise.resolve(mk(v, what)).then(function (nv) {
          if (!nv) return;
          return save(nv, v ? v.wrap : '').then(function () { if (v) undo.push(function () { return back(v, nv.wrap); }); });
        });
      };
      var chain = Promise.resolve();
      if (d.sv || o.makeSite) chain = chain.then(function () { return one(d.sv, 'Site', function (nv, prev) { return svSave(nv, prev, o.site); }, function (v, cur) { return svSave(v, cur, o.site); }); });
      if (d.iv || o.makeInfo) chain = chain.then(function () { return one(d.iv, 'Info', function (nv, prev) { return infoSave(nv, prev).then(function (r) { return okOrFail(r, 'Info'); }); }, infoSave); });
      if (d.lv || o.makeLinks) chain = chain.then(function () { return one(d.lv, 'Links', function (nv, prev) { return linksSave(nv, prev, o.site).then(function (r) { return okOrFail(r, 'Links'); }); }, function (v, cur) { return linksSave(v, cur, o.site); }); });
      return chain.catch(function (e) {
        var back = function () { return undo.reduceRight(function (q, f) { return q.then(f, f); }, Promise.resolve()); };
        return back().then(function () { throw e; }, function () { throw e; });
      });
    };
    // opens a key with the first secret that fits: the passphrase, the website password (older lock), or an earlier passphrase
    var openWith = function (v, o) {
      var list = [['pp', o.pp]]; if (v.login) list.push(['site', o.site]); list.push(['old', o.old]);
      var i = 0;
      var next = function () {
        while (i < list.length && !list[i][1]) i++;
        if (i >= list.length) return Promise.resolve(null);
        var item = list[i++];
        return VK.unwrap(v, item[1]).then(function (raw) { return raw ? { raw: raw, used: item[0] } : next(); });
      };
      return next();
    };
    var needOld = function (what, o) {
      if (o && o.change) return fail('That isn\'t the current passphrase or recovery key.');
      return fail((what === 'Site' ? 'Your Files, Cards and saved presets are' : tr(what) + ' tabs are') + ' locked with a different passphrase. Type it under “Earlier Passphrase” and they move to the new one.', true);
    };
    // a vault (none yet: made now) ends up wrapped with the passphrase
    var move = function (v, o, what, save) {
      if (!v) {
        var raw = crypto.getRandomValues(new Uint8Array(32));
        return Promise.all([VK.wrap(raw, o.pp, false), what === 'Site' ? crypto.subtle.digest('SHA-256', raw) : null]).then(function (w) {
          raw.fill(0); var nv = w[0];
          if (w[1]) nv.kid = Array.prototype.map.call(new Uint8Array(w[1]).subarray(0, 8), function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');   // the key's id (see lib/vault.php)
          return save(nv, '');
        });
      }
      return openWith(v, o).then(function (r) {
        if (!r) return needOld(what, o);
        if (r.used === 'pp' && !v.login) { r.raw.fill(0); return null; }   // already locked with it
        return VK.wrap(r.raw, o.pp, false).then(function (nv) { r.raw.fill(0); if (v.rec) nv.rec = v.rec; return save(nv, v.wrap); });   // the recovery key opens the same key, so it stays valid
      });
    };
    function set(o) {
      return checkSite(o.site).then(state).then(function (d) {
        return changeAll(d, { site: o.site, makeSite: true, makeInfo: true, makeLinks: true }, function (v, what) {
          var save = null;
          return move(v, o, what, function (nv) { save = nv; return Promise.resolve(); }).then(function () { return save; });   // null when it already opens with this passphrase
        });
      }).then(function () { return api('pp_set', { password: o.site, passphrase: o.pp }); })
        .then(function (j) { if (!j.ok) fail(j.error || 'Could not save the passphrase.'); return j; });
    }
    // Files, Cards and saved presets are locked with the site key: Cards and presets are turned back into plain data here; Files must be deleted first
    var plainPost = function (path, body) {
      return fetch(ROOT + 'web/' + path, { method: 'POST', credentials: 'same-origin', cache: 'no-store', headers: { 'Content-Type': 'application/json', 'X-Hub-CSRF': S.csrf || '' }, body: JSON.stringify(body) });
    };
    // Cards: opened with the key and saved as plain data again (the server accepts that only when asked on purpose)
    var unlockCards = function (key) {
      return getJson('cards/api.php').then(function (j) {
        if (typeof j.enc !== 'string') return;
        return VK.open(j.enc, key).then(function (txt) {
          var d = JSON.parse(txt);
          if (!d || !Array.isArray(d.cards)) throw new Error('shape');
          return plainPost('cards/api.php', { cards: d.cards, people: d.people || [], notes: d.notes || '', banks: d.banks || {}, settings: d.settings || {}, unlock: true, rev: j.rev });
        }).then(function (r) { if (!r.ok) fail('Could not save your cards as plain data. Nothing was changed.'); }, function (e) { if (e && e.user) throw e; fail('Your cards could not be opened with that key, so nothing was changed.'); });
      });
    };
    // Tools presets: every locked one is opened here and saved as plain settings again
    var unlockPresets = function (key) {
      return api('presets').then(function (j) {
        if (!j.ok || !j.locked) return;
        var jobs = [], items = [];
        Object.keys(j.kinds || {}).forEach(function (k) { (j.kinds[k] || []).forEach(function (p) {
          if (!p.enc) return;
          jobs.push(VK.open(p.enc, key).then(function (txt) { var d = JSON.parse(txt); items.push({ kind: k, id: p.id, name: d.name, data: d.data }); }));
        }); });
        return Promise.all(jobs).then(function () { return api('presets', { op: 'unlock_all', items: items }); }, function () { fail('Your saved presets could not be opened with that key, so nothing was changed.'); })
          .then(function (r) { if (r && !r.ok) fail(r.error || 'Could not save your presets as plain settings. Nothing was changed.'); });
      });
    };
    var PP_UNLOCK = function (key, use) {
      var jobs = [];
      if (use.indexOf('Tools presets') >= 0) jobs.push(unlockPresets(key));
      if (use.indexOf('Cards') >= 0) jobs.push(unlockCards(key));
      return Promise.all(jobs);
    };
    var unlockSiteData = function (d, o) {
      if (!d.sv || !d.use.length) return Promise.resolve();
      if (d.use.indexOf('Files') >= 0) return fail('Files are locked with your passphrase. Download what you need and delete every file in Files first; then you can remove the passphrase.');
      return openWith(d.sv, o).then(function (r) {
        if (!r) return needOld('Site', o);
        return VK.use(r.raw).then(function (key) { r.raw.fill(0); return PP_UNLOCK(key, d.use); });
      });
    };
    function remove(o) {
      return checkSite(o.site).then(state).then(function (d) {
        var siteStep = unlockSiteData(d, o);
        var infoStep = function () { return !d.iv ? Promise.resolve() : openWith(d.iv, o).then(function (r) {
          if (!r) return needOld('Info');
          return VK.use(r.raw).then(function (key) {
            r.raw.fill(0);
            var out = {}, jobs = [];
            (d.info.tabs || []).forEach(function (t) {
              if (!t.enc) return; out[t.id] = [];
              t.boxes.forEach(function (bx, k) { jobs.push(Promise.all([VK.open(bx.title, key), VK.open(bx.notes, key)]).then(function (x) { out[t.id][k] = { title: x[0], notes: x[1], rev: bx.rev | 0 }; })); });
            });
            return Promise.all(jobs).then(function () { return out; }, function () { return fail('A box couldn\'t be decrypted, so nothing was changed.'); });
          }).then(function (tabs) { return infoApi({ action: 'remove_vault', prev: d.iv.wrap, pw: o.site, tabs: tabs }); }).then(function (r2) { return okOrFail(r2, 'Info'); });
        }); };
        return siteStep.then(infoStep).then(function () {
          if (!d.lv) return null;
          return openWith(d.lv, o).then(function (r) {
            if (!r) return needOld('Links');
            return VK.use(r.raw).then(function (key) {
              r.raw.fill(0);
              var out = {}, jobs = [];
              (d.links.tabs || []).forEach(function (t) {
                if (typeof t.enc !== 'string') return;
                jobs.push(VK.open(t.enc, key).then(function (txt) {
                  var j = JSON.parse(txt); if (!j || !Array.isArray(j.categories)) throw new Error('shape');
                  if (Array.isArray(j.icons)) j.categories.forEach(function (c) { (c.links || []).forEach(function (l) { var m = l && typeof l.icon === 'string' && /^#i:(\d+)$/.exec(l.icon); if (m) l.icon = typeof j.icons[+m[1]] === 'string' ? j.icons[+m[1]] : ''; }); });   // icons stored once inside the tab (1.29)
                  out[t.id] = { enc: t.enc, categories: j.categories };
                }));
              });
              return Promise.all(jobs).then(function () { return out; }, function () { return fail('A tab couldn\'t be decrypted, so nothing was changed.'); });
            }).then(function (tabs) { return linksApi('remove_vault', { pw: o.site, prev: d.lv.wrap, tabs: tabs }).then(function (r2) { return okOrFail(r2, 'Links'); }); });
          });
        });
      }).then(function () { return api('pp_clear', { password: o.site }); })
        .then(function (j) { if (!j.ok) fail(j.error || 'Could not remove the passphrase.'); window.HubVault.devDropAll(); return j; });
    }
    /* Recovery key: the same tab keys, wrapped a second time with a random code shown once. It opens Info and Links tabs when the
       passphrase is forgotten (type it where the passphrase goes), and can set a new passphrase. The server never sees the code. */
    var CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';   // no 0, 1, I, O: easy to read out and type
    var newCode = function () {
      var b = crypto.getRandomValues(new Uint8Array(20)), c = '';
      for (var i = 0; i < 20; i++) c += CODE_CHARS.charAt(b[i] & 31) + (i % 4 === 3 && i < 19 ? '-' : '');
      return c;
    };
    function makeRecovery(o) {   // o = {pp, site}
      var code = newCode(), plain = code.replace(/-/g, '');
      return checkSite(o.site).then(state).then(function (d) {
        if (!d.iv && !d.lv && !d.sv) fail('Set the passphrase first.');
        var list = [['Site', d.sv], ['Info', d.iv], ['Links', d.lv]], recs = {};
        var open = function (v) {
          return VK.unwrap({ salt: v.salt, iter: v.iter, wrap: v.wrap }, o.pp).then(function (raw) { if (!raw) fail('That isn\'t the passphrase.'); return raw; });   // the passphrase only: never the recovery key itself
        };
        return Promise.all(list.map(function (x) {
          if (!x[1]) return null;
          return open(x[1]).then(function (raw) { return VK.wrap(raw, plain, false).then(function (r) { raw.fill(0); recs[x[0]] = { salt: r.salt, iter: r.iter, wrap: r.wrap }; }); });
        })).then(function () {
          return changeAll(d, { site: o.site }, function (v, what) {
            if (!v || !recs[what]) return null;
            var nv = { v: 1, salt: v.salt, iter: v.iter, wrap: v.wrap }; if (v.login) nv.login = true; nv.rec = recs[what]; return nv;
          });
        });
      }).then(function () { return code; });
    }
    function dropRecovery(o) {   // o = {site}
      return checkSite(o.site).then(state).then(function (d) {
        return changeAll(d, { site: o.site }, function (v) {
          if (!v || !v.rec) return null;
          var nv = { v: 1, salt: v.salt, iter: v.iter, wrap: v.wrap }; if (v.login) nv.login = true; return nv;
        });
      });
    }
    return { set: set, remove: remove, makeRecovery: makeRecovery, dropRecovery: dropRecovery };
  })();
  /* Setting up the app's 6-digit code (1.86.0: only from Second Step, which shows what is on): what it takes, then scan, type the code,
     and save the recovery codes. done() runs once it is on and the codes are shown. */
  function twoStep(box, done, extra) {
    extra = extra || '';
    var how = function (n, t, d) { return '<div class="ix-mini"><span class="ix-num">' + n + '</span><b>' + t + '</b><p>' + d + '</p></div>'; };
    var tsBar = function (at) { return stepBar([tr('Get an App'), tr('Scan the Code'), tr('Type the Code'), tr('Save Recovery Codes')], at, { locked: true, done: [0, 1, 2, 3].map(function (i) { return i < at; }) }); };   // (1.66.0)
    box.innerHTML = '<div class="ix-trio" style="margin:0 0 14px">' + how(1, tr('Get an App'), tr('Any authenticator app works: Google Authenticator, Microsoft Authenticator, Aegis, 1Password.')) + how(2, tr('Scan the Code'), tr('Point the app at the code on the next screen.')) + how(3, tr('Save Your Codes'), tr('Keep the recovery codes somewhere safe, for the day you lose your phone.')) + '</div>' +
        '<div class="ix-row"><button type="button" class="ix-btn pri" id="ix-on">' + tr('Set Up the App') + '</button>' + extra + '</div>';
    box.querySelector('#ix-on').onclick = function () {
      api('twostep_begin', {}).then(function (j) {
        if (!j.ok) { toast(j.error); return; }
        box.innerHTML = tsBar(1) + '<div class="ix-duo">' + rowCard({ ic: ICON.device, title: tr('Step 1: Scan the Code'), desc: tr('Scan this with your authenticator app. You can also type the key by hand.') + ' <a href="' + esc(j.uri) + '">' + tr('On your phone: open in the app') + '</a>',
            body: '<div class="ix-qr" id="ix-qr"></div>' + linkField({ value: j.secret.replace(/(.{4})/g, '$1 ').trim(), copyText: j.secret, prefix: tr('Key'), readonly: true, label: tr('Two-step key'), cls: 'ix-uf-key', wrap: true }) }) +
          rowCard({ ic: ICON.check, title: tr('Step 2: Type the 6-Digit Code'), desc: tr('The app now shows a code that changes every 30 seconds. Type the current one to finish.'),
            body: '<div class="ix-fd"><label for="ix-tc">' + tr('6-Digit Code') + '</label><input type="text" id="ix-tc" inputmode="numeric" autocomplete="one-time-code" maxlength="7" style="max-width:220px"></div>' +
            '<p class="ix-err" id="ix-te2"></p><div class="ix-row"><button type="button" class="ix-btn pri" id="ix-en">' + tr('Turn On') + '</button>' + extra + '</div>' }) + '</div><div id="ix-rcs"></div>';
        qr(box.querySelector('#ix-qr'), j.uri);
        box.querySelector('#ix-tc').addEventListener('focus', function () { [].forEach.call(box.querySelectorAll('.ix-sbi'), function (x, k) { x.classList.toggle('now', k === 2); x.classList.toggle('done', k < 2); }); });
        box.querySelector('#ix-en').onclick = function () {
          api('twostep_enable', { code: box.querySelector('#ix-tc').value }).then(function (k) {
            if (!k.ok) { box.querySelector('#ix-te2').textContent = trm(k.error); return; }
            S.twoStep = true; S.recoveryLeft = k.recovery.length; if (secRefresh) secRefresh();
            box.innerHTML = tsBar(3) + rowCard({ ic: ICON.shield, color: '#22c55e', title: tr('The App Is On'), desc: tr('From now on, logins ask for the 6-digit code. Save your recovery codes below, then press Done.') }) + '<div id="ix-rcs"></div>'; showCodes(box.querySelector('#ix-rcs'), k.recovery);
            if (done) done();
          });
        };
      });
    };
  }
  function showCodes(box, codes) {
    var d = document.createElement('div');
    d.innerHTML = rowCard({ ic: ICON.key, title: tr('Recovery Codes'), desc: tr('Each code works once, if you don\'t have your phone. Save them somewhere safe now: they won\'t be shown again.'),
      body: '<div class="ix-codes">' + codes.map(function (c) { return '<span class="ix-mono">' + esc(c) + '</span>'; }).join('') + '</div>' +
      '<div class="ix-row"><button type="button" class="ix-btn">' + svg(ICON.copy) + tr('Copy Codes') + '</button></div>' });
    d.querySelector('button').onclick = function () { copyText(codes.join('\n'), function (ok) { toast(ok ? 'Copied.' : 'The browser did not allow copying. Select the codes and copy them yourself.', !ok); }); };
    box.appendChild(d);
  }
  function qr(el, text) {
    var s = document.createElement('script'); s.src = ASSETS + 'vendor/qrcode.js';
    s.onload = function () { try { var q = window.qrcode(0, 'M'); q.addData(text); q.make(); el.innerHTML = q.createImgTag(5, 0); } catch (e) { el.hidden = true; } };
    s.onerror = function () { el.hidden = true; };
    document.head.appendChild(s);
  }


  /* --- Backup --- */
  var NAMES = { links: tr('Links'), info: tr('Info'), cards: tr('Cards'), tasks: tr('Tasks'), files: tr('Files'), home: tr('Home'), settings: tr('Settings'), telegram: tr('Telegram and Notifications'), tools: tr('Tools Presets') };
  function size(n) { return n >= 1073741824 ? (n / 1073741824).toFixed(1) + ' GB' : n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; }   // (1.61.6) GB from 1 GB up
  function openBackup() { go('backup'); }
  /* what the server says is in a part ("3 tabs, 12 links"), piece by piece */
  function sumTr(t) { t = String(t || ''); return tr(t) !== t ? tr(t) : t.split(', ').map(trm).join(', '); }
  /* "3 days ago", "2 hours ago", "just now" */
  function ago(t) {
    var d = Date.now() / 1000 - t;
    if (d < 90) return tr('just now');
    if (d < 5400) return tr('{n} minute ago|{n} minutes ago', { n: Math.round(d / 60) });
    if (d < 129600) return tr('{n} hour ago|{n} hours ago', { n: Math.round(d / 3600) });
    return tr('{n} day ago|{n} days ago', { n: Math.round(d / 86400) });
  }
  /* Export Data: the page's data is read through the API; the CSV or JSON file is made here in the browser */
  function csvCell(v) { v = String(v == null ? '' : v); return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
  function scalars(o) {
    var r = {}; Object.keys(o || {}).forEach(function (k) {
      var v = o[k];
      if (v === null || v === undefined) r[k] = '';
      else if (Array.isArray(v)) { if (v.every(function (x) { return typeof x !== 'object'; })) r[k] = v.join('; '); }
      else if (typeof v !== 'object') r[k] = typeof v === 'string' && v.length > 2000 ? '' : v;   // pictures stored inside a record are not spreadsheet material
    }); return r;
  }
  function exportRows(app, data) {
    var rows = [], locked = 0;
    if (app === 'links') (data.tabs || []).forEach(function (t) {
      if (typeof t.enc === 'string') { locked++; return; }
      (t.categories || []).forEach(function (c) { (c.links || []).forEach(function (l) { if (!l.divider) rows.push(Object.assign({ tab: t.title || '', category: c.title || c.name || '' }, scalars(l))); }); });
    });
    else if (app === 'cards') (data.cards || []).forEach(function (c) { rows.push(scalars(c)); });
    else (data.tasks || []).forEach(function (t) { var r = scalars(t); if (t.repeat) { r.repeat_every = t.repeat.n; r.repeat_unit = t.repeat.unit; } rows.push(r); });
    return { rows: rows, locked: locked };
  }
  function download(name, mime, text, bom) {
    var a = document.createElement('a'), u = URL.createObjectURL(new Blob([bom ? '\ufeff' : '', text], { type: mime }));
    a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(u); }, 4000);
  }
  /* ---------- (1.72.0) the Import Center (Backup & Restore › Bring In and Take Out) ----------
     importer.js reads the file here in the browser; the list shows what was found (all ticked, past calendar events not); Add hands what
     is ticked to the page it goes to (sessionStorage "hub-import", read once by HUB.importTake), which adds it with its own save and
     offers Undo. Info gets one new tab of at most 12 boxes, Links one new tab with a category per folder or tag. */
  var impP = null;
  function importer() {
    if (window.HubImport) return Promise.resolve(window.HubImport);
    return impP || (impP = new Promise(function (ok, fail) {
      var me = document.querySelector('script[src*="shell.js"]'), ver = me ? ((/\?v=[^&#]+/.exec(me.src) || [''])[0]) : '';
      var sc = document.createElement('script'); sc.src = ASSETS + 'importer.js' + ver;
      sc.onload = function () { if (window.HubImport) ok(window.HubImport); else { impP = null; fail(); } }; sc.onerror = function () { impP = null; fail(); };
      document.head.appendChild(sc);
    }));
  }
  var IMP_PAGE = { tasks: [tr('Tasks'), 'web/tasks/', '{n} task found.|{n} tasks found.'], info: [tr('Info'), 'web/info/', '{n} note found.|{n} notes found.'], links: [tr('Links'), 'web/links/', '{n} link found.|{n} links found.'], cards: [tr('Cards'), 'web/cards/', '{n} card found.|{n} cards found.'] };
  var IMP_FIELD = { bank: tr('Bank'), name: tr('Card Name'), network: tr('Network'), variant: tr('Variant'), kind: tr('Credit or Debit'), type: tr('Fee Type'), limit: tr('Limit'), fee: tr('Annual Fee'), expiry: tr('Expiry'), owner: tr('Holder'), remark: tr('Remark') };
  /* notes into the boxes of one tab: a box per note when there are 12 or fewer; else a box per folder or label (the notes in it under headings) */
  function packBoxes(notes) {
    if (notes.length <= 12) return notes.map(function (n) { return { title: n.title, notes: n.notes }; });
    var groups = [], by = {};
    notes.forEach(function (n) { var g = n.group || tr('Notes'); if (!by[g]) { by[g] = []; groups.push(g); } by[g].push(n); });
    groups.sort(function (a, b) { return by[b].length - by[a].length; });
    if (groups.length > 12) { var rest = [].concat.apply([], groups.slice(11).map(function (g) { return by[g]; })); groups = groups.slice(0, 11).concat([tr('More')]); by[tr('More')] = rest; }
    if (groups.length === 1) {   // one big group: share it out over 12 boxes, in order
      var per = Math.ceil(notes.length / 12); groups = []; by = {};
      for (var i = 0; i < notes.length; i += per) { var nm = tr('Notes {a}–{b}', { a: i + 1, b: Math.min(notes.length, i + per) }); groups.push(nm); by[nm] = notes.slice(i, i + per); }
    }
    return groups.map(function (g) { return { title: g.slice(0, 80), notes: by[g].map(function (n) { return '### ' + n.title + (n.notes ? '\n\n' + n.notes : ''); }).join('\n\n---\n\n') }; });
  }
  function bindImport(p) {
    var inp = p.querySelector('#ix-imfile'), drop = p.querySelector('#ix-imdrop'), res = p.querySelector('#ix-imres'); if (!inp) return;
    var cur = null, on = [];
    var take = function (files) {
      if (!files || !files.length) return;
      var one = files.length === 1 ? files[0] : null, rs = p.querySelector('#ix-rst'); rs.hidden = true; rs.innerHTML = '';
      if (one && /\.gz$/i.test(one.name)) { p.__pickFile(one); return; }
      if (one && /\.json$/i.test(one.name)) {   // a backup, or a note out of Google Keep: what is inside says which
        one.text().then(function (t) { var j = null; try { j = JSON.parse(t); } catch (e) {} if (j && (j.format === 'site-backup-encrypted' || Object.keys(backupParts(j)).length)) p.__pickFile(one); else read(files); }, function () { read(files); });
        return;
      }
      read(files);
    };
    var read = function (files) {
      res.innerHTML = spinRow(files.length === 1 ? tr('Reading {name}…', { name: esc(files[0].name) }) : tr('Reading {n} file…|Reading {n} files…', { n: files.length })); res.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      importer().then(function (H) { return H.read(files); }).then(function (r) { cur = r; on = r.items ? r.items.map(function (x) { return !x.past; }) : []; draw(); },
        function () { res.innerHTML = '<p class="ix-err">' + tr('The importer could not load. Reload the page and try again.') + '</p>'; });
    };
    inp.onchange = function () { var fl = [].slice.call(inp.files || []); inp.value = ''; take(fl); };   // a copy: clearing the box empties its list
    drop.addEventListener('dragover', function (e) { e.preventDefault(); drop.classList.add('over'); });
    drop.addEventListener('dragleave', function () { drop.classList.remove('over'); });
    drop.addEventListener('drop', function (e) { e.preventDefault(); drop.classList.remove('over'); take([].slice.call((e.dataTransfer && e.dataTransfer.files) || [])); });
    var line = function (r, x) {
      if (r.to === 'tasks') return [x.name, [x.due + (x.time ? ' ' + x.time : ''), x.repeat && x.repeat.unit !== 'none' ? tr('repeats') : '', x.past ? tr('already past') : ''].filter(Boolean).join(' · ')];
      if (r.to === 'info') return [x.title, (x.group && x.group !== 'Notes' ? x.group + ' · ' : '') + (x.notes || '').replace(/\s+/g, ' ').slice(0, 90)];
      if (r.to === 'links') return [x.title, x.group + ' · ' + x.url];
      return [[x.bank, x.name].filter(Boolean).join(' '), [x.network, x.owner, x.expiry].filter(Boolean).join(' · ')];
    };
    function draw() {
      var r = cur; if (!r) return;
      if (r.error) { res.innerHTML = '<p class="ix-err">' + esc(trm(r.error)) + '</p>'; return; }
      if (!r.items.length) { res.innerHTML = '<p class="ix-err">' + tr('Nothing to import was found in this file.') + '</p>'; return; }
      var pg = IMP_PAGE[r.to], shown = r.items.slice(0, 500);
      var map = r.to === 'cards' ? '<div class="ix-immap">' + window.HubImport.FIELDS.map(function (f) {
        return '<label>' + IMP_FIELD[f] + '<select data-f="' + f + '"><option value="">' + tr('(none)') + '</option>' + r.head.map(function (h) { return '<option' + (r.map[f] === h ? ' selected' : '') + '>' + esc(h) + '</option>'; }).join('') + '</select></label>'; }).join('') + '</div>' : '';
      res.innerHTML = '<div class="ix-status"><span class="ix-ok">✓</span><span><b>' + esc(r.label) + '</b>: ' + tr(pg[2], { n: r.items.length }) + ' ' + (r.to === 'info' ? tr('They go to {page}, as a new tab.', { page: '<b>' + pg[0] + '</b>' }) : r.to === 'links' ? tr('They go to {page}, as a new tab with a category per folder or tag.', { page: '<b>' + pg[0] + '</b>' }) : tr('They go to {page}.', { page: '<b>' + pg[0] + '</b>' })) +
          ' ' + tr('What is already there is not added twice.') + '</span></div>' + map +
        '<div class="ix-imtools"><button type="button" class="ix-linkbtn" data-imall="1">' + tr('Tick All') + '</button><button type="button" class="ix-linkbtn" data-imall="0">' + tr('Untick All') + '</button><span class="ix-mu" id="ix-imn"></span></div>' +
        '<div class="ix-imlist">' + shown.map(function (x, i) { var l = line(r, x); return '<label class="ix-imrow"><input type="checkbox" data-i="' + i + '"' + (on[i] ? ' checked' : '') + '><span><b>' + esc(l[0] || tr('(no name)')) + '</b><small>' + esc(l[1] || '') + '</small></span></label>'; }).join('') +
          (r.items.length > 500 ? '<p class="ix-note">' + tr('The first 500 are listed; the other {n} is added too.|The first 500 are listed; the other {n} are added too.', { n: r.items.length - 500 }) + '</p>' : '') + '</div>' +
        '<p class="ix-err" id="ix-imerr"></p><div class="ix-row"><button type="button" class="ix-btn pri" id="ix-imgo">' + svg(ICON.upload) + tr('Add to {page}', { page: pg[0] }) + '</button></div>';
      var count = function () { var n = on.filter(Boolean).length + Math.max(0, r.items.length - 500); res.querySelector('#ix-imn').textContent = tr('{done} of {total} ticked', { done: n, total: r.items.length }); };
      count();
      res.querySelectorAll('[data-i]').forEach(function (c) { c.onchange = function () { on[+c.dataset.i] = c.checked; count(); }; });
      res.querySelectorAll('[data-imall]').forEach(function (b) { b.onclick = function () { var v = b.dataset.imall === '1'; on = on.map(function () { return v; }); res.querySelectorAll('[data-i]').forEach(function (c) { c.checked = v; }); count(); }; });
      res.querySelectorAll('[data-f]').forEach(function (sel) { sel.onchange = function () {   // Cards: another column for this field, and the list is read again
        r.map[sel.dataset.f] = sel.value; r.items = window.HubImport.cards(r.csv, r.map); on = r.items.map(function () { return true; }); draw(); }; });
      res.querySelector('#ix-imgo').onclick = function () {
        var pick = r.items.filter(function (x, i) { return i >= 500 || on[i]; });
        if (!pick.length) { res.querySelector('#ix-imerr').textContent = tr('Tick at least one.'); return; }
        var out = { to: r.to, src: r.label };
        if (r.to === 'info') { out.tab = ('From ' + r.label).slice(0, 40); out.boxes = packBoxes(pick); }
        else if (r.to === 'links') {
          var cats = [], by = {}; pick.forEach(function (l) { var g = l.group || tr('Links'); if (!by[g]) { by[g] = { title: g, links: [] }; cats.push(by[g]); } by[g].links.push({ title: l.title, url: l.url }); });
          out.tab = ('From ' + r.label).slice(0, 40); out.cats = cats;
        } else out.items = pick;
        var raw = JSON.stringify(out);
        if (raw.length > 1800000) { res.querySelector('#ix-imerr').textContent = tr('That is too much for one go ({size} of text). Untick some and add the rest after.', { size: Math.round(raw.length / 1e6 * 10) / 10 + ' MB' }); return; }
        try { sessionStorage.setItem('hub-import', raw); } catch (e) { res.querySelector('#ix-imerr').textContent = tr('This browser could not hold that much. Untick some and add the rest after.'); return; }
        location.href = ROOT + pg[1] + '#hub-import';
      };
    }
  }
  function bindExport(p) {
    if (p.__xb) return; p.__xb = true;
    var leftOut = function (n) { return tr('{n} encrypted tab was left out.|{n} encrypted tabs were left out.', { n: n }); };
    p.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-export]'); if (!b) return;
      var app = b.dataset.export, fmt = b.dataset.fmt, st = document.getElementById('ix-xs'); b.disabled = true; if (st) st.textContent = tr('Reading your {page}…', { page: NAMES[app] });
      api('export&app=' + app).then(function (j) {
        if (!(app === 'cards' && j && j.ok && j.data && typeof j.data.enc === 'string')) return j;
        if (st) st.textContent = tr('Opening your locked cards…');   // locked in the browser (1.61.0): opened here with your passphrase, never on the server
        return window.HubSite.openJson(j.data.enc).then(function (d) { j.data = d; return j; }, function (e) { return { ok: false, error: e && e.code === 'cancel' ? tr('Not exported: Cards are locked and need your passphrase.') : tr('Your cards could not be unlocked, so nothing was exported.') }; });
      }).then(function (j) {
        b.disabled = false;
        if (!j || !j.ok) { if (st) st.textContent = trm((j && j.error) || 'Could not read the data.'); return; }
        var day = new Date().toISOString().slice(0, 10), r = exportRows(app, j.data);
        if (fmt === 'html') {   // (1.61.0) the bookmark file other browsers import, made here
          var pv = document.getElementById('ix-bmpriv'), all = j.data.tabs || [], lk = all.filter(function (t) { return typeof t.enc === 'string'; }).length;
          var pick = all.filter(function (t) { return typeof t.enc !== 'string' && (pv && pv.checked || !t.private); });
          var cnt = pick.reduce(function (a, t) { return a + (t.categories || []).reduce(function (b, c) { return b + (c.links || []).filter(function (l) { return !l.divider; }).length; }, 0); }, 0);
          if (!cnt) { if (st) st.textContent = tr('There is nothing to export yet.') + (lk ? ' ' + tr('Encrypted tabs stay locked.') : ''); return; }
          download('bookmarks-' + day + '.html', 'text/html', window.HUB.bookmarksHtml(pick, (j.data.settings && j.data.settings.title) || tr('Bookmarks')));
          if (st) st.textContent = tr('Saved {file} with {n} bookmark.|Saved {file} with {n} bookmarks.', { file: 'bookmarks-' + day + '.html', n: cnt }) + (lk ? ' ' + leftOut(lk) : ''); return;
        }
        if (fmt === 'json') { download(app + '-' + day + '.json', 'application/json', JSON.stringify(j.data, null, 2)); if (st) st.textContent = tr('Saved {file}.', { file: app + '-' + day + '.json' }); return; }
        var cols = []; r.rows.forEach(function (x) { Object.keys(x).forEach(function (k) { if (cols.indexOf(k) < 0) cols.push(k); }); });
        if (!r.rows.length) { if (st) st.textContent = tr('There is nothing to export yet.') + (r.locked ? ' ' + tr('Encrypted tabs stay locked.') : ''); return; }
        download(app + '-' + day + '.csv', 'text/csv', [cols.map(csvCell).join(',')].concat(r.rows.map(function (x) { return cols.map(function (k) { return csvCell(x[k]); }).join(','); })).join('\r\n'), true);
        if (st) st.textContent = tr('Saved {file} with {n} row.|Saved {file} with {n} rows.', { file: app + '-' + day + '.csv', n: r.rows.length }) + (r.locked ? ' ' + leftOut(r.locked) : '');
      }, function () { b.disabled = false; if (st) st.textContent = tr('Can\'t reach the server.'); });
    });
  }
  /* ---------- Cloud Backup (1.77.0): an encrypted copy sent to a WebDAV folder (Nextcloud, ownCloud, a NAS, a Storage Box) or (1.79.5) to an S3 bucket; Restore From Cloud brings one back ---------- */
  var clOpen = false;   // (1.79.6) the Cloud Backup card starts folded; Expand opens it, and it stays as you left it after a save
  /* (1.89.0) one place copies go to: a tile, its name and state, one line, and its own controls */
  function placeCard(ic, k, title, pill, cls, desc, act) {
    return '<div class="ix-bkw"><div class="ix-bkw-h"><span class="ix-rc-i" style="--sc:' + k + '">' + svg(ic) + '</span><b>' + title + '</b><span class="ix-pill ' + cls + '">' + pill + '</span></div><p>' + desc + '</p><div class="ix-bkw-a">' + act + '</div></div>';
  }
  function cloudCard(c, enc) {
    if (!c || !c.ok) return '';
    var every = [[1, tr('Daily')], [3, tr('Every 3 Days')], [7, tr('Weekly')]], keeps = [7, 14, 30, 60, 90], s3 = c.type === 's3';
    var set = !!(c.url && c.user && c.hasPass), evLabel = (every.filter(function (e) { return e[0] === c.every; })[0] || every[0])[1], host = String(c.url || '').replace(/^https?:\/\//, '').replace(/\/+$/, '');
    // folded: one line says where it goes and how often; opened and set up: the same facts as a short list with Edit; not set up yet: the form itself
    var line = set ? (s3 ? tr('S3 bucket {name}', { name: c.bucket || host }) : 'WebDAV ' + host) + ' · ' + tr('Keeps {n} copy|Keeps {n} copies', { n: c.keep }) + ' · ' + (c.last ? tr('Last copy: {when}', { when: ago(c.last) }) + (c.tested === 'ok' ? ' · ' + tr('Tested') : '') : tr('No copy sent yet.'))
      : tr('A locked copy in a WebDAV folder or an S3 bucket, sent by itself.');
    var kv = function (k, v) { return '<dt>' + k + '</dt><dd>' + esc(v) + '</dd>'; };
    var sum = set ? '<dl class="ix-clsum">' + kv(tr('Send To'), s3 ? tr('S3 Bucket') : 'WebDAV') + kv(tr('Address'), host) + (s3 ? kv(tr('Bucket'), (c.bucket || '') + (c.region ? ' (' + c.region + ')' : '')) : '') + kv(tr('Folder'), c.dir || '') + kv(tr('Copy'), evLabel + ' · ' + tr('Keeps {n} copy|Keeps {n} copies', { n: c.keep })) + kv(tr('Schedule'), c.on ? tr('On') : tr('Off')) + '</dl>' : '';
    var status = c.error ? '<p class="ix-note"><span class="ix-err">' + tr('Last problem') + ': ' + esc(trm(c.error)) + '</span></p>'
      : c.last ? '<p class="ix-note">' + esc(tr('Last copy: {when}', { when: when(c.last) })) + ' · ' + esc(c.lastName) + ' (' + Math.max(1, Math.round(c.lastSize / 1024)) + ' KB).' + (c.note ? ' ' + esc(trm(c.note)) : '') + '</p>' +
        (c.testNote ? '<div class="ix-checks" id="ix-cltested">' + checkRow(c.tested === 'ok' ? 'ok' : 'warn', c.tested === 'ok' ? '✓' : '!', c.tested === 'ok' ? tr('This Copy Works') : c.tested === 'part' ? tr('This Copy Has a Problem') : tr('Not Tested'), esc(trm(c.testNote))) + '</div>' : '') : '<p class="ix-note">' + tr('No copy sent yet.') + '</p>';
    return '<div id="ix-cloud"' + (clOpen ? ' class="open"' : '') + '>' + placeCard(ICON.cloud, '#6366f1', tr('Cloud'), set ? (c.error ? tr('Last Try Failed') : c.tested === 'part' ? tr('Has a Problem') : c.on ? evLabel : tr('Schedule Off')) : tr('Off'), set ? (c.error || c.tested === 'part' ? 'warn' : c.on ? 'good' : '') : '', esc(line),
        '<button type="button" class="ix-btn' + (set ? '' : ' pri') + '" id="ix-clexp" aria-expanded="' + (clOpen ? 'true' : 'false') + '" aria-controls="ix-clbody">' + (clOpen ? tr('Close') : set ? tr('Details') : tr('Set Up')) + '</button>') +
      '<div class="ix-rc-x ix-clbody" id="ix-clbody">' +
      '<p class="ix-note">' + tr('An encrypted copy of the whole site, sent to a WebDAV folder (Nextcloud, ownCloud, Synology, a Storage Box) or to an S3 bucket (Amazon S3, Cloudflare R2, Backblaze B2, Wasabi, MinIO).') + ' ' +
      (enc.mode === 'login' ? tr('It is always locked with your website password, and the password or keys for the cloud stay on your server.') : tr('It is always locked with your encryption passphrase, and the password or keys for the cloud stay on your server.')) +
      (c.encReady ? '' : ' ' + tr('<b>Set an encryption passphrase first</b> (Settings › Security): without one, nothing is sent.')) + '</p>' + sum +
      '<div id="ix-clform"' + (set ? ' hidden' : '') + '>' +
      '<div class="ix-row"><label class="ix-lab" for="ix-cltype">' + tr('Send To') + '</label><select id="ix-cltype" aria-label="' + tr('Kind of cloud') + '"><option value="webdav"' + (s3 ? '' : ' selected') + '>' + tr('WebDAV (Nextcloud, a NAS)') + '</option><option value="s3"' + (s3 ? ' selected' : '') + '>' + tr('S3 Bucket (Amazon, R2, B2, MinIO)') + '</option></select></div>' +
      '<div class="ix-fdgrid"><div class="ix-cltp" data-for="webdav"' + (s3 ? ' hidden' : '') + '>' +
        ecField('ix-clurl', tr('WebDAV Address'), 'url', 'off', tr('Like https://cloud.example.com/remote.php/dav/files/you/. On your own network, http:// works too.'), '', ' value="' + esc(s3 ? '' : c.url) + '" spellcheck="false" placeholder="https://"') +
        ecField('ix-cluser', tr('User Name'), 'text', 'off', '', '', ' value="' + esc(s3 ? '' : c.user) + '" spellcheck="false"') +
        ecField('ix-clpass', tr('Password'), 'password', 'new-password', c.hasPass && !s3 ? tr('A password is saved. Type a new one only to change it.') : tr('For Nextcloud, make an app password in its security settings.'), '', ' placeholder="' + (c.hasPass && !s3 ? tr('Saved') : '') + '"') + '</div>' +
        '<div class="ix-cltp" data-for="s3"' + (s3 ? '' : ' hidden') + '>' +
        ecField('ix-cls3url', tr('S3 Address'), 'url', 'off', tr('The server only, like https://s3.eu-central-1.amazonaws.com or https://ACCOUNT.r2.cloudflarestorage.com. On your own network, http:// works too.'), '', ' value="' + esc(s3 ? c.url : '') + '" spellcheck="false" placeholder="https://"') +
        ecField('ix-clregion', tr('Region'), 'text', 'off', tr('Like eu-central-1. Cloudflare R2 uses auto.'), '', ' value="' + esc(c.region || 'us-east-1') + '" spellcheck="false"') +
        ecField('ix-clbucket', tr('Bucket'), 'text', 'off', tr('The bucket must already exist. Lower-case letters, numbers, dots and hyphens. Backblaze B2 keeps older versions of deleted files unless the bucket\'s Lifecycle Settings say Keep Only the Last Version.'), '', ' value="' + esc(c.bucket || '') + '" spellcheck="false"') +
        ecField('ix-clak', tr('Access Key ID'), 'text', 'off', '', '', ' value="' + esc(s3 ? c.user : '') + '" spellcheck="false"') +
        ecField('ix-clsk', tr('Secret Access Key'), 'password', 'new-password', c.hasPass && s3 ? tr('A secret key is saved. Type a new one only to change it.') : tr('Make a key that may only use this bucket.'), '', ' placeholder="' + (c.hasPass && s3 ? tr('Saved') : '') + '"') + '</div>' +
        ecField('ix-cldir', tr('Folder'), 'text', 'off', tr('Made for you inside that address (inside the bucket for S3).'), '', ' value="' + esc(c.dir) + '" spellcheck="false"') + '</div>' +
      '<div class="ix-row"><label class="ix-lab" for="ix-clevery">' + tr('Copy') + '</label><select id="ix-clevery" aria-label="' + tr('How often') + '">' + every.map(function (e) { return '<option value="' + e[0] + '"' + (c.every === e[0] ? ' selected' : '') + '>' + e[1] + '</option>'; }).join('') + '</select>' +
        '<span class="ix-clk"><label class="ix-lab" for="ix-clkeep">' + tr('Keep') + '</label><select id="ix-clkeep" aria-label="' + tr('How many copies to keep') + '">' + keeps.map(function (k) { return '<option value="' + k + '"' + (c.keep === k ? ' selected' : '') + '>' + tr('{n} copy|{n} copies', { n: k }) + '</option>'; }).join('') + '</select></span></div>' +
      '<label class="ix-tg"><span>' + tr('Send Copies on a Schedule') + '<small>' + tr('One try a day. Older copies this feature made are removed after a new one arrives; nothing else in the folder is touched.') + '</small></span><input type="checkbox" id="ix-clon"' + (c.on ? ' checked' : '') + '></label>' +
      '<label class="ix-tg"><span>' + tr('Test Each New Copy') + '<small>' + tr('Fetches the copy back, checks that it is the file that was sent, and opens it. It downloads as much as was sent.') + '</small></span><input type="checkbox" id="ix-clcheck"' + (c.check ? ' checked' : '') + '></label>' +
      '<div class="ix-row"><button type="button" class="ix-btn pri" id="ix-clsave">' + tr('Save') + '</button></div></div>' +
      status +
      '<div class="ix-row">' + (set ? '<button type="button" class="ix-btn" id="ix-cledit" aria-expanded="false">' + tr('Edit') + '</button>' : '') + '<button type="button" class="ix-btn" id="ix-cltest">' + tr('Test Connection') + '</button><button type="button" class="ix-btn" id="ix-clnow">' + svg(ICON.box) + tr('Back Up Now') + '</button><button type="button" class="ix-btn" id="ix-clrestore">' + tr('Restore From Cloud') + '</button>' + (set ? '<button type="button" data-hold class="ix-btn danger" id="ix-clclear" title="' + tr('Hold to disconnect') + '">' + tr('Hold to Disconnect') + '</button>' : '') + '</div>' +
      '<p class="ix-note" id="ix-clmsg" aria-live="polite"></p><div id="ix-cllist"></div></div></div>';
  }
  function wireCloud(p, c) {
    var box = p.querySelector('#ix-cloud'); if (!box) return;
    var q = function (id) { return box.querySelector(id); }, msg = function (t, bad) { var m = q('#ix-clmsg'); m.textContent = trm(t); m.className = 'ix-note' + (bad ? ' ix-err' : ''); };
    var isS3 = function () { return q('#ix-cltype').value === 's3'; };
    var body = function () {
      var s3 = isS3();
      return { type: s3 ? 's3' : 'webdav', url: (s3 ? q('#ix-cls3url') : q('#ix-clurl')).value.trim(), user: (s3 ? q('#ix-clak') : q('#ix-cluser')).value.trim(), pass: (s3 ? q('#ix-clsk') : q('#ix-clpass')).value,
        region: q('#ix-clregion').value.trim(), bucket: q('#ix-clbucket').value.trim(), dir: q('#ix-cldir').value.trim(), every: +q('#ix-clevery').value, keep: +q('#ix-clkeep').value, on: q('#ix-clon').checked, check: q('#ix-clcheck').checked };
    };
    var ex = q('#ix-clexp'), ed = q('#ix-cledit');
    ex.onclick = function () { clOpen = !box.classList.contains('open'); box.classList.toggle('open', clOpen); ex.setAttribute('aria-expanded', clOpen ? 'true' : 'false'); ex.textContent = clOpen ? tr('Close') : (c.url && c.user && c.hasPass) ? tr('Details') : tr('Set Up'); };
    if (ed) ed.onclick = function () { var f = q('#ix-clform'), on = f.hidden; f.hidden = !on; ed.setAttribute('aria-expanded', on ? 'true' : 'false'); ed.textContent = on ? tr('Close') : tr('Edit'); };
    var busy = function (b, t, on) { b.disabled = on; if (on) { b.dataset.t = b.textContent; b.textContent = t; } else if (b.dataset.t) b.textContent = b.dataset.t; };
    q('#ix-cltype').onchange = function () {
      var s3 = isS3();
      box.querySelectorAll('.ix-cltp').forEach(function (g) { g.hidden = g.dataset.for !== (s3 ? 's3' : 'webdav'); });
      q('#ix-cllist').innerHTML = ''; msg('');
    };
    q('#ix-clsave').onclick = function () {
      var b = this; busy(b, tr('Saving…'), true);
      api('cloud_save', body()).then(function (r) { busy(b, '', false); if (r.ok) { toast('Cloud Backup saved.'); pBackup(p); } else msg(saveFail(r, 'Could not save.'), true); });
    };
    q('#ix-cltest').onclick = function () {
      var b = this; busy(b, tr('Testing…'), true); msg(tr('Connecting…'));
      api('cloud_test', body(), 'POST', { timeout: 60000 }).then(function (r) { busy(b, '', false); msg(r.ok ? r.message : (r.error || r.message || 'It did not work.'), !r.ok); });
    };
    q('#ix-clnow').onclick = function () {
      var b = this; busy(b, tr('Backing up…'), true); msg(tr('Making the copy and sending it. A big site can take a minute.'));
      api('cloud_save', body()).then(function (s) {
        if (!s.ok) { busy(b, '', false); msg(saveFail(s, 'Could not save.'), true); return; }
        return api('cloud_run', {}, 'POST', { timeout: 600000 }).then(function (r) { busy(b, '', false); if (r.ok) { toast(r.message); pBackup(p); } else msg(r.message && !r.error ? r.message : saveFail(r, 'It did not work.'), true); });
      });
    };
    /* Restore From Cloud (1.79.5): lists the copies in the saved folder or bucket; a pick is fetched (still encrypted) and handed to the Restore steps below,
       which ask for the passphrase and open it in this browser, like a file you chose yourself. It uses the saved settings: Save first after a change. */
    var clr = q('#ix-clclear');   // (1.79.6) held, not pressed: drops the saved address, keys and schedule; the copies already in the cloud stay
    if (clr) clr.onclick = function () { api('cloud_clear', {}).then(function (r) { if (r.ok) { toast(r.message); pBackup(p); } else msg(r.error || 'Could not disconnect.', true); }); };
    q('#ix-clrestore').onclick = function () {
      var b = this, out = q('#ix-cllist'); busy(b, tr('Looking…'), true); msg(tr('Looking in the cloud for copies…')); out.innerHTML = '';
      api('cloud_list', null, 'GET', { timeout: 60000 }).then(function (r) {
        busy(b, '', false);
        if (!r.ok) { msg(saveFail(r, 'It did not work.'), true); return; }
        if (!r.copies.length) { msg('No copies of this kind are in that folder yet.'); return; }
        msg(tr('{n} copy found, newest first. Pick the one to restore.|{n} copies found, newest first. Pick the one to restore.', { n: r.copies.length }));
        out.innerHTML = r.copies.map(function (k) {
          return '<div class="ix-ver"><span class="ix-tag">' + esc(k.date) + '</span><span>' + esc(k.name) + ' <small>' + (k.size ? Math.max(1, Math.round(k.size / 1024)) + ' KB' : '') + (c.tested === 'ok' && k.name === c.lastName ? ' · ' + tr('Tested') : '') + '</small></span>' +
            '<button type="button" class="ix-btn" data-cn="' + esc(k.name) + '" data-ct="1" aria-label="' + tr('Test {name}', { name: esc(k.name) }) + '">' + tr('Test') + '</button><button type="button" class="ix-btn" data-cn="' + esc(k.name) + '">' + tr('Use This Copy') + '</button></div>'; }).join('');
        out.querySelectorAll('[data-cn]').forEach(function (u) {
          u.onclick = function () {
            var n = u.dataset.cn; busy(u, tr('Fetching…'), true);
            fetch(CORE + 'api.php?action=cloud_fetch&name=' + encodeURIComponent(n), { credentials: 'same-origin', cache: 'no-store', headers: S.csrf ? { 'X-Hub-CSRF': S.csrf } : {} }).then(function (res) {
              if (!res.ok) return res.json().catch(function () { return {}; }).then(function (j) { j._status = res.status; throw new Error(saveFail(j, 'The copy could not be fetched.')); });
              return res.blob();
            }).then(function (blob) {
              busy(u, '', false);
              if (!p.__pickFile) throw new Error('The restore steps are not ready. Reload the page and try again.');
              p.__pickFile(new File([blob], n, { type: 'application/json' }), !!u.dataset.ct);
              toast('Copy fetched. Enter your passphrase to open it.');
            }).catch(function (e) { busy(u, '', false); msg(e.message || 'The copy could not be fetched.', true); });
          };
        });
      });
    };
  }
  var bkOpen = {}, VPAGE = { links: ICON.bookmark, info: ICON.file, cards: ICON.card, tasks: ICON.check, home: ICON.home };
  function pBackup(p) {
    bindExport(p);
    var want = TABSEL.backup, jump = { restore: 'ix-bp-time', 'export': 'ix-bp-files', 'import': 'ix-bp-files', 'start-over': 'ix-reset' }[want] || ''; delete TABSEL.backup;   // an old tab address opens its part once
    bkOpen.reset = want === 'start-over';
    p.innerHTML = spinRow();
    Promise.all([api('backup_overview'), api('notify').catch(function () { return {}; }), api('bkkey').catch(function () { return {}; }), api('cloud_get').catch(function () { return {}; })]).then(function (r) {
      var j = r[0], n = r[1] || {}, enc = r[2] || {}, cl = r[3] || {};
      if (!j.ok) { p.innerHTML = '<p class="ix-err">' + esc(trm(j.error)) + '</p>'; return; }
      var parts = j.parts, last = +S.backupLast || 0, every = +S.backupEvery || 0;
      var due = every > 0 && (Date.now() / 1000 - Math.max(+S.backupFrom || 0, last)) / 86400 >= every;   // (1.86.19) a new site counts from the day it was made
      var tgOn = !!(n.ok && n.hasToken && n.chat);
      var from = Math.max(+S.backupFrom || 0, last), left = every ? Math.max(0, Math.ceil(every - (Date.now() / 1000 - from) / 86400)) : 0;
      var TGE = { 1: tr('Daily'), 3: tr('Every 3 Days'), 7: tr('Weekly'), 14: tr('Every 2 Weeks'), 30: tr('Monthly') };
      var ring = every && last ? '<b>' + left + '</b><small>' + tr('day left|days left', { n: left }) + '</small>' : svg(last ? ICON.check : ICON.archive);
      var pct = !last ? 0 : every ? Math.round(100 * left / every) : 100;
      var opt = function (v, t, cur) { return '<option value="' + v + '"' + (cur === v ? ' selected' : '') + '>' + t + '</option>'; };
      var csv = function (app, ic, name) {
        return rowCard({ ic: ic, k: K.pageColor(app), title: name, desc: esc(sumTr((parts[app] || {}).summary)), act: '<button type="button" class="ix-btn" data-export="' + app + '" data-fmt="csv" aria-label="' + tr('Download {name} as {type}', { name: name, type: 'CSV' }) + '">CSV</button><button type="button" class="ix-btn" data-export="' + app + '" data-fmt="json" aria-label="' + tr('Download {name} as {type}', { name: name, type: 'JSON' }) + '">JSON</button>' }); };
      p.innerHTML =
        /* (1.89.0) one page: are you safe, where copies go, what you can go back to, one place for every file, and Start Over at the end */
        '<div class="ix-bksafe' + (due || !last ? ' due' : '') + '"><span class="ix-bkring" style="--p:' + pct + '%"><i>' + ring + '</i></span>' +
          '<div class="ix-bksafe-t"><b>' + (due ? tr('A Backup Is Due') : last ? tr('Your Site Is Backed Up') : tr('No Backup Yet')) + '</b><span>' +
            (last ? tr('Last full backup: {when}.', { when: '<span title="' + esc(when(last)) + '">' + esc(ago(last)) + '</span>' }) + ' ' : tr('One file brings back your pages and settings, on this server or any other.') + ' ') +
            (enc.set ? enc.mode === 'login' ? tr('Backups are locked with your website password.') : tr('Backups are locked with your passphrase.') : tr('Backups are <b>not locked</b>.')) + ' ' + '<a href="#" id="ix-encgo2">' + (enc.set ? tr('Change') : tr('Set a Passphrase')) + '</a></span></div>' +
          '<div class="ix-bksafe-a"><button type="button" class="ix-btn" id="ix-chbtn" aria-expanded="false" aria-controls="ix-choose">' + tr('Choose Pages') + '</button>' +
          '<button type="button" class="ix-btn" id="ix-bktest">' + tr('Test a Backup') + '</button><input type="file" id="ix-bktf" accept=".json,.gz,application/json,application/gzip" aria-label="' + tr('Backup file to test') + '" hidden>' +
          '<button type="button" class="ix-btn pri" id="ix-exp">' + svg(ICON.down) + tr('Back Up Now') + '</button></div></div>' +
        '<div class="ix-autob" id="ix-choose" hidden><div class="ix-bkh"><b>' + tr('What Goes In') + '</b><span class="ix-mu" id="ix-bksum"></span></div>' +
          [['pages', tr('Pages'), tr('Links, Info, Cards, Tasks, Home and Tools presets.')], ['site', tr('Site'), tr('Your settings, Telegram and what your notifications send.')]].concat(parts.files ? [['files', tr('Files'), tr('The files you keep on the Files page. Can be big, so it is off unless you want it.')]] : []).map(function (g) {
            return '<label class="ix-tg"><span>' + g[1] + '<small>' + g[2] + '</small></span><input type="checkbox" data-grp="' + g[0] + '"></label>'; }).join('') +
          '<details class="ix-more ix-onebyone"><summary>' + tr('Pick One by One') + '</summary>' +
          '<div class="ix-bkh"><b>' + tr('Pages and Parts') + '</b><span class="ix-mu"><a href="#" id="ix-bkall">' + tr('All') + '</a> · <a href="#" id="ix-bknone">' + tr('None') + '</a></span></div>' +
          '<div class="ix-bkgrid">' + Object.keys(NAMES).map(function (k) {
            var pt = parts[k] || {}, tabs = pt.tabs && pt.tabs.length ? pt.tabs : null;
            return '<div class="ix-bkp"><label class="ix-bkl"><input type="checkbox" data-part="' + k + '" data-size="' + (+pt.size || 0) + '"' + (k === 'files' ? '' : ' checked') + '><span class="ix-bkn"><b>' + NAMES[k] + '</b><small title="' + esc(sumTr(pt.summary)) + '">' + esc(sumTr(pt.summary)) + '</small></span>' + (pt.size ? '<em>' + size(pt.size) + '</em>' : '') + '</label>' +
              (tabs ? '<button type="button" class="ix-linkbtn" data-tabsbtn="' + k + '">' + tr('Choose tabs ({n})', { n: tabs.length }) + '</button><div class="ix-tabs" data-tabs="' + k + '" hidden>' + tabs.map(function (t) {
                return '<label><input type="checkbox" value="' + esc(t.id) + '" checked>' + esc(t.name || tr('Tab')) + (t.enc ? ' 🔒' : t.private ? ' (' + tr('private') + ')' : '') + '</label>'; }).join('') + '</div>' : '') + '</div>';
          }).join('') + '</div></details><p class="ix-note">' + tr('Moving the site? You can also copy its whole folder: your data is in {folder}.', { folder: '<code>site-data</code>' }) + '</p></div>' +

        '<div class="ix-sect" id="ix-bp-where">' + tr('Where Copies Go') + '</div><div class="ix-bkws">' +
          '<div id="ix-remind">' + placeCard(ICON.desktop, '#f97316', tr('Your Device'), last ? shortAgo(Date.now() / 1000 - last) : tr('Never'), due || !last ? 'warn' : 'good', tr('You download the file and keep it.') + ' ' + (every ? tr('The bell and the bar say when it is time.') : tr('There is no reminder.')),
            '<select id="ix-every" class="ix-sel" aria-label="' + tr('Remind me to back up') + '">' + [0, 1, 3, 7, 14, 30].map(function (d) { return opt(d, d ? tr('Remind Me') + ': ' + (d > 1 ? tr('{n} Day|{n} Days', { n: d }) : tr('Daily')) : tr('No Reminder'), every); }).join('') + '</select>') + '</div>' +
          '<div id="ix-tgbk">' + placeCard(ICON.send, '#0ea5e9', 'Telegram', !tgOn ? tr('Set Up') : n.bkError ? tr('Last One Failed') : TGE[n.bkEvery] || tr('Off'), !tgOn ? '' : n.bkError ? 'warn' : n.bkEvery ? 'good' : '',
            !tgOn ? tr('The whole site as one file, sent to your chat by itself. Connect a bot first.') : (n.bkEvery ? tr('Sent to your chat by itself.') : tr('One file, sent to your chat.')) + ' ' + (n.bkLast ? tr('Last one: {when}.', { when: '<span title="' + esc(when(n.bkLast)) + '">' + esc(ago(n.bkLast)) + '</span>' }) + ' ' : '') +
              (enc.set ? '' : tr('Not locked: anyone in your Telegram could open it.') + ' ') + (n.bkError ? '<span class="ix-err">' + esc(trm(n.bkError)) + '</span>' : ''),
            tgOn ? '<select id="ix-nbk" class="ix-sel" aria-label="' + tr('Send backups to Telegram') + '">' + [0, 1, 3, 7, 14, 30].map(function (d) { return opt(d, d ? TGE[d] : tr('Off'), +n.bkEvery || 0); }).join('') + '</select><button type="button" class="ix-btn" id="ix-tgbknow">' + tr('Send Now') + '</button>'
              : '<button type="button" class="ix-btn pri" id="ix-tgsetup">' + tr('Set Up') + '</button>') + '</div>' +
          cloudCard(cl, enc) + '</div>' +

        '<div class="ix-sect" id="ix-bp-time">' + tr('Go Back in Time') + (j.versions.length ? '<select id="ix-vf" class="ix-sel" aria-label="' + tr('Show versions of') + '">' + opt('all', tr('All Pages'), 'all') + Object.keys(VPAGE).map(function (k) {
            var c = j.versions.filter(function (v) { return v.app === k; }).length; return c ? opt(k, NAMES[k] + ' (' + c + ')', '') : ''; }).join('') + '</select>' : '') + '</div>' +
          '<p class="ix-sectd">' + tr('Each page keeps its earlier versions by itself while you edit, up to 40. Restoring one keeps a copy of what is there now.') + '</p><div class="ix-tl ix-bktl" id="ix-vl"></div>' +

        '<div class="ix-sect" id="ix-bp-files">' + tr('Bring In and Take Out') + '</div><div class="ix-bkio">' +
          '<label class="ix-dropz" id="ix-imdrop"><input type="file" id="ix-imfile" multiple accept=".json,.gz,.ics,.csv,.zip,.md,.markdown,.txt,.html,.htm,application/json,application/gzip">' +
            '<span class="ix-ico" style="--sc:#f59e0b">' + svg(ICON.upload) + '</span><b>' + tr('Drop Any File Here') + '</b><span>' + tr('or click to choose. A backup, or an export from another app: it is recognised by itself, and you see everything before it is added.') + '</span>' +
            '<span class="ix-fmts">' + [tr('Backup'), tr('Bookmarks'), 'Google Keep', 'Notion', 'Todoist', 'Raindrop', 'Pocket', tr('Calendar'), tr('Notes'), tr('Cards (CSV)')].map(function (x) { return '<i>' + x + '</i>'; }).join('') + '</span></label>' +
          '<div class="ix-autob ix-secb">' + csv('links', ICON.bookmark, tr('Links')) + csv('cards', ICON.card, tr('Cards')) + csv('tasks', ICON.check, tr('Tasks')) +
            rowCard({ ic: ICON.globe, k: '#64748b', title: tr('Bookmark File'), desc: tr('For Chrome, Edge, Firefox or Safari.') + ' <label class="ix-bmp"><input type="checkbox" id="ix-bmpriv"> ' + tr('Include private tabs') + '</label>',
              act: '<button type="button" class="ix-btn" data-export="links" data-fmt="html" aria-label="' + tr('Download your bookmarks as HTML') + '">HTML</button>' }) + '</div></div>' +
          '<div class="ix-bkres" id="ix-imres" aria-live="polite"></div><div class="ix-autob ix-bkres" id="ix-rst" hidden></div>' +
          '<p class="ix-note" id="ix-xs" aria-live="polite">' + tr('CSV, JSON and HTML files hold your data as plain text, so keep them somewhere safe. Encrypted tabs stay locked and are left out.') + '</p>' +

        '<div class="ix-autob ix-secb ix-bkover" id="ix-reset">' + rowCard({ cls: 'danger', ic: ICON.warn, k: '#ef4444', title: tr('Start Over'), desc: tr('Erase everything and begin again, like a new site. Three steps, and a backup comes first.'),
          act: '<button type="button" class="ix-btn danger" data-xo="reset">' + tr('Start Over') + '</button>', body: '<div id="ix-rsst"></div>', hide: true }) + '</div>';
      bindRows(p, bkOpen);
      wireCloud(p, cl);
      bindImport(p);
      var chb = p.querySelector('#ix-chbtn'), chd = p.querySelector('#ix-choose');
      var choose = function (on) { chd.hidden = !on; chb.setAttribute('aria-expanded', String(on)); chb.textContent = on ? tr('Done') : tr('Choose Pages'); };
      chb.onclick = function () { choose(chd.hidden); };
      var tgb = p.querySelector('#ix-tgbk');
      if (!tgOn) tgb.querySelector('#ix-tgsetup').onclick = function () { go('notifications/setup'); };
      else {
        tgb.querySelector('#ix-nbk').onchange = function () {
          var v = this.value;
          api('notify_save', { bkEvery: +v }).then(function (r2) {
            if (!r2 || !r2.ok) { toast((r2 && r2.error) || 'Could not save.'); pBackup(p); return; }
            toast({ 1: 'Backups will be sent every day.', 3: 'Backups will be sent every 3 days.', 7: 'Backups will be sent every week.', 14: 'Backups will be sent every 2 weeks.', 30: 'Backups will be sent every month.' }[r2.bkEvery] || 'Backups to Telegram are off.'); pBackup(p);
          }, function () { toast("Can't reach the server."); });
        };
        tgb.querySelector('#ix-tgbknow').onclick = function () {
          var b = this; b.disabled = true; b.textContent = tr('Sending…');
          api('notify_backup', {}, null, { timeout: 240000 }).then(function (r2) {
            b.disabled = false; b.textContent = tr('Send Now');
            if (!r2 || !r2.ok) { toast((r2 && r2.error) || 'Something went wrong.'); return; }
            S.backupLast = r2.backupLast || S.backupLast; remember(S); redraw(); toast('Backup sent. Check Telegram.'); pBackup(p);
          }, function () { b.disabled = false; b.textContent = tr('Send Now'); toast('The site did not answer in time. A backup can still arrive in Telegram: look there before you try again.'); });
        };
      }
      /* (1.69.0) Start Over is a Stepper: What Gets Erased -> Back Up First -> Type ERASE. The last button keeps the Erase Everything look (#ix-rsgo). */
      stepper(p.querySelector('#ix-rsst'), { kind: 'numbers', linear: true, danger: true, lastId: 'ix-rsgo', lastClass: 'ix-erase',
        lastHtml: '<span class="ix-et">' + tr('Erase Everything') + '</span><span class="ix-ei" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M24 20.188l-8.315-8.209 8.2-8.282-3.697-3.697-8.212 8.318-8.31-8.203-3.666 3.666 8.321 8.24-8.206 8.313 3.666 3.666 8.237-8.318 8.285 8.203z"/></svg></span>',
        steps: [
          { title: tr('What Gets Erased'), html: '<p>' + tr('<b>This erases:</b> every page\'s data and earlier versions (Links, Info, Cards, Tasks, Start page), your pictures, icons and logo, the site settings and colors, Telegram, notifications, the encryption passphrase and Telegram login approval.') + '</p>' +
              '<p>' + tr('<b>This keeps:</b> your password and two-step login, so you can log in again. Encrypted tabs cannot be opened afterwards unless you restore a backup and set the same passphrase.') + '</p>' },
          { title: tr('Back Up First'), html: '<p>' + tr('Everything comes back by dropping a backup file on this page. <b>Download a full backup first</b>; it holds what is ticked under Choose Pages.') + '</p>' +
              '<div class="ix-row"><button type="button" class="ix-btn pri" id="ix-rsbk">' + svg(ICON.down) + tr('Download a Backup') + '</button></div>' },
          { title: tr('Confirm'), html: '<label class="ix-fl2">' + tr('Type ERASE') + '<input type="text" id="ix-rsc" autocomplete="off" spellcheck="false"></label>' +
              '<label class="ix-fl2">' + tr('Website Password') + '<input type="password" id="ix-rsp" autocomplete="current-password"></label><p class="ix-err" id="ix-rse"></p>',
            next: function (q, c) {
              var er = p.querySelector('#ix-rse');
              if (p.querySelector('#ix-rsc').value.trim() !== 'ERASE') { er.textContent = tr('Type ERASE (in capitals) to confirm.'); return false; }
              if (!p.querySelector('#ix-rsp').value) { er.textContent = tr('Type your website password.'); return false; }
              if (!confirm(tr('Erase all data and settings now? This cannot be undone except by importing a backup file.'))) return false;
              er.textContent = tr('Erasing…');
              return api('reset_all', { confirm: 'ERASE', password: p.querySelector('#ix-rsp').value }).then(function (j) {
                if (!j.ok) { er.textContent = trm(saveFail(j, 'Nothing was erased.')); return false; }
                try { localStorage.clear(); sessionStorage.clear(); } catch (e) {}   // this browser's copies too (theme, cached pages, kept keys)
                window.HubVault.devDropAll();
                er.textContent = '';
                setTimeout(function () { location.reload(); }, 1200);
                return true;
              }, function () { er.textContent = tr("Can't reach the server. Nothing was erased."); return false; });
            } }],
        done: '<div class="ix-st-fin"><span class="ix-st-big"><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7"/></svg></span><h3>' + tr('Everything is erased') + '</h3><p>' + tr('Reloading…') + '</p></div>' });
      p.querySelector('#ix-rsbk').onclick = function () { var x = p.querySelector('#ix-exp'); if (x) x.click(); };
      p.querySelectorAll('[data-tabsbtn]').forEach(function (b) { b.onclick = function () { var t = p.querySelector('[data-tabs="' + b.dataset.tabsbtn + '"]'); t.hidden = !t.hidden; }; });
      // tab choices follow their part's checkbox
      p.querySelectorAll('[data-part]').forEach(function (c) { c.onchange = function () { var t = p.querySelector('[data-tabs="' + c.dataset.part + '"]'), b = p.querySelector('[data-tabsbtn="' + c.dataset.part + '"]'); if (b) b.hidden = !c.checked; if (t && !c.checked) t.hidden = true; }; });
      var bkSum = function () {
        var cs = [].slice.call(p.querySelectorAll('[data-part]')), on = cs.filter(function (c) { return c.checked; }), bytes = on.reduce(function (a, c) { return a + (+c.dataset.size || 0); }, 0), el = p.querySelector('#ix-bksum');
        if (el) el.textContent = tr('{done} of {total} selected', { done: on.length, total: cs.length }) + (bytes ? ' · ' + tr('about {size}', { size: size(bytes) }) : '');
      };
      var GRP = { pages: ['links', 'info', 'cards', 'tasks', 'home', 'tools'], site: ['settings', 'telegram'], files: ['files'] };
      var syncGrp = function () { p.querySelectorAll('[data-grp]').forEach(function (g) { var cs = GRP[g.dataset.grp].map(function (k) { return p.querySelector('[data-part="' + k + '"]'); }).filter(Boolean); g.checked = cs.length > 0 && cs.every(function (c) { return c.checked; }); }); };
      p.querySelectorAll('[data-grp]').forEach(function (g) { g.onchange = function () { var on = g.checked; GRP[g.dataset.grp].forEach(function (k) { var c = p.querySelector('[data-part="' + k + '"]'); if (c) { c.checked = on; c.dispatchEvent(new Event('change')); } }); }; });
      p.querySelectorAll('[data-part]').forEach(function (c) { c.addEventListener('change', function () { bkSum(); syncGrp(); }); }); bkSum(); syncGrp();
      // (1.84.14) Back Up This Page (a page's Import and Export window): only that page is ticked, and the choice is open to see
      var only = ''; try { only = sessionStorage.getItem('ix-bkonly') || ''; sessionStorage.removeItem('ix-bkonly'); } catch (e) {}
      if (only && p.querySelector('[data-part="' + only + '"]')) {
        p.querySelectorAll('[data-part]').forEach(function (c) { var w = c.dataset.part === only; if (c.checked !== w) { c.checked = w; c.dispatchEvent(new Event('change')); } });
        choose(true); var obo = p.querySelector('.ix-onebyone'); if (obo) obo.open = true;
        toast('Only ' + NAMES[only] + ' is picked. Press Back Up Now.');
      }
      [['ix-bkall', true], ['ix-bknone', false]].forEach(function (x) { var a = p.querySelector('#' + x[0]); if (a) a.onclick = function (e) { e.preventDefault(); p.querySelectorAll('[data-part]').forEach(function (c) { c.checked = x[1]; c.dispatchEvent(new Event('change')); }); }; });
      p.querySelector('#ix-exp').onclick = function () {
        var q = [], extra = '';
        p.querySelectorAll('[data-part]').forEach(function (c) {
          if (!c.checked) return; q.push(c.dataset.part);
          var t = p.querySelector('[data-tabs="' + c.dataset.part + '"]');
          if (t) { var all = t.querySelectorAll('input'), on = t.querySelectorAll('input:checked');
            if (!on.length) { q.pop(); return; }
            if (on.length < all.length) extra += '&' + c.dataset.part + '_tabs=' + encodeURIComponent([].map.call(on, function (x) { return x.value; }).join(',')); }
        });
        if (!q.length) { toast('Pick at least one part.'); return; }
        // downloaded with the security token in a header (not in the address), then saved from memory
        var btn = this; btn.disabled = true;
        if (enc.set) extra += '&enc=1';   // (1.61.0) a backup is always locked once there is a passphrase
        fetch(CORE + 'api.php?action=backup&parts=' + q.join(',') + extra, { credentials: 'same-origin', headers: { 'X-Hub-CSRF': S.csrf } }).then(function (r) {
          if (!r.ok) return r.json().catch(function () { return {}; }).then(function (j) { j._status = r.status; throw new Error(saveFail(j, 'Backup failed.')); });
          var name = (/filename="([^"]+)"/.exec(r.headers.get('Content-Disposition') || '') || [])[1] || 'backup.json';
          return r.blob().then(function (blob) {
            var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
            document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
            if (q.length >= Object.keys(NAMES).filter(function (k) { return k !== 'files'; }).length && !/_tabs=/.test(extra) && Object.keys(NAMES).every(function (k) { return k === 'files' || q.indexOf(k) >= 0; })) { S.backupLast = Date.now() / 1000; remember(S); redraw(); pBackup(p); }
            toast('Backup downloaded.');
          });
        }).catch(function (e) { toast(e.message || 'Backup failed.'); }).finally(function () { btn.disabled = false; });
      };
      var tf = p.querySelector('#ix-bktf');
      p.querySelector('#ix-bktest').onclick = function () { tf.click(); };
      tf.onchange = function () { var f = tf.files[0]; tf.value = ''; if (f) p.__pickFile(f, true); };
      p.querySelector('#ix-encgo2').onclick = function (e) { e.preventDefault(); go('security'); };
      p.querySelector('#ix-every').onchange = function (e) {
        S.backupEvery = +e.target.value;
        api('settings', { settings: { backupEvery: S.backupEvery } }).then(function () { remember(S); redraw(); toast('Reminder saved.'); pBackup(p); });
      };
      /* (1.89.0) a backup file, from the drop zone or from the cloud: importFile() lists what is in it (or asks for the passphrase of a
         locked one first), and Restore shows once there is something to restore */
      p.__pickFile = function (f, test) {
        var bx = p.querySelector('#ix-rst'); p.querySelector('#ix-imres').innerHTML = '';
        bx.hidden = false;
        bx.innerHTML = '<div class="ix-bkh"><b>' + (test ? tr('Test a Backup') : tr('Restore From a Backup')) + '</b><span class="ix-mu">' + esc(f.name) + '</span></div><div id="ix-impx"></div><div id="ix-tstr" aria-live="polite"></div>' +
          '<div class="ix-row"><button type="button" class="ix-btn pri" id="ix-rsok" hidden>' + tr('Restore') + '</button><button type="button" class="ix-btn" id="ix-rstst" hidden>' + tr('Test First') + '</button><button type="button" class="ix-btn" id="ix-rsno">' + (test ? tr('Close') : tr('Cancel')) + '</button></div>';
        var q = bx.querySelector('#ix-impx'), okb = bx.querySelector('#ix-rsok'), tsb = bx.querySelector('#ix-rstst');
        var run = function () { tsb.disabled = true; return testBackup(q.__file, bx.querySelector('#ix-tstr')).then(function () { tsb.disabled = false; bx.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }); };
        q.__ready = function () { if (test) { q.innerHTML = ''; run(); } else { okb.hidden = tsb.hidden = false; } };
        tsb.onclick = run;
        bx.querySelector('#ix-rsno').onclick = function () { bx.hidden = true; bx.innerHTML = ''; p.querySelector(test ? '#ix-bktest' : '#ix-imfile').focus(); };
        okb.onclick = function () {
          var go2 = q.__restore(); if (!go2) return;
          okb.disabled = true; okb.textContent = tr('Restoring…');
          go2.then(function (ok) { if (!ok) { okb.disabled = false; okb.textContent = tr('Restore'); } });
        };
        importFile(f, q); bx.scrollIntoView({ behavior: 'smooth', block: 'center' });
      };
      /* the timeline: earlier versions of every page, and your last full backup among them; five first, then twenty more at a time */
      var vl = p.querySelector('#ix-vl'), vf = p.querySelector('#ix-vf'), filt = 'all', shown = 5;
      var node = function (cls, o) { return '<div class="ix-tln' + cls + '"><div class="ix-autob ix-secb">' + rowCard(o) + '</div></div>'; };
      function drawVersions() {
        var all = j.versions.filter(function (v) { return filt === 'all' || v.app === filt; }).sort(function (a, b) { return b.time - a.time; }), list = all.slice(0, shown);
        var full = node(' me', { ic: ICON.archive, k: '#22c55e', title: tr('Full Backup') + (last ? ' · ' + esc(ago(last)) : ''), desc: last ? tr('Everything. The file is on your device.') : tr('Everything, from a backup file you kept.'), act: '<button type="button" class="ix-btn" id="ix-vfile">' + tr('Choose the File') + '</button>' });
        var out = list.map(function (v) {
          return [v.time, node('', { ic: VPAGE[v.app], k: K.pageColor(v.app), title: NAMES[v.app] + ', ' + esc(ago(v.time)), desc: esc(when(v.time)) + ', ' + size(v.size),
            act: '<button type="button" data-hold class="ix-btn" data-app="' + v.app + '" data-id="' + esc(v.id) + '" aria-label="' + tr('Restore {name} from {when}', { name: NAMES[v.app], when: esc(when(v.time)) }) + '">' + tr('Restore') + '</button>' })]; });
        if (filt === 'all') { var at = out.length; if (last) while (at > 0 && out[at - 1][0] < last) at--; out.splice(at, 0, [last, full]); }
        vl.innerHTML = out.map(function (x) { return x[1]; }).join('') + (all.length > shown ? '<div class="ix-row"><button type="button" class="ix-btn" id="ix-vmore">' + tr('Show {n} More', { n: Math.min(20, all.length - shown) }) + '</button></div>' : '');
        vl.querySelectorAll('[data-id]').forEach(function (b) { b.onclick = function () {
          api('version_restore', { app: b.dataset.app, id: b.dataset.id }).then(function (k) {
            if (!k.ok) { toast(k.error); return; } toast(NAMES[b.dataset.app] + ' restored. Reloading…'); setTimeout(function () { location.reload(); }, 900); });
        }; });
        var more = vl.querySelector('#ix-vmore'), fb = vl.querySelector('#ix-vfile');
        if (more) more.onclick = function () { shown += 20; drawVersions(); };
        if (fb) fb.onclick = function () { p.querySelector('#ix-imfile').click(); };
      }
      drawVersions();
      if (vf) vf.onchange = function () { filt = vf.value; shown = 5; drawVersions(); };
      if (jump) { var jt = p.querySelector('#' + jump); jump = ''; if (jt) jt.scrollIntoView({ block: 'start' }); }
    });
  }
  /* An encrypted backup: the passphrase is asked here and used only in this browser (PBKDF2-SHA256 -> AES-256-GCM, then gzip). */
  function b64bytes(s) { var b = atob(s), u = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; }
  function decryptBackup(j, pass) {
    var enc = new TextEncoder();
    return crypto.subtle.importKey('raw', enc.encode(pass), 'PBKDF2', false, ['deriveKey']).then(function (base) {
      return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: b64bytes(j.salt), iterations: j.iter, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
    }).then(function (key) {
      return crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64bytes(j.iv), tagLength: 128 }, key, b64bytes(j.data));
    }).then(function (gz) {
      return new Response(new Blob([gz]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
    });
  }
  function askPassphrase(j, file, box) {
    if (!window.crypto || !crypto.subtle || !window.DecompressionStream) { box.innerHTML = '<p class="ix-err">' + tr('This browser can\'t open encrypted backups. Use a current Chrome, Edge, Firefox or Safari, on https.') + '</p>'; return; }
    box.innerHTML = '<form class="ix-encask" id="ix-encf"><p style="margin-top:10px"><b>' + '🔒 ' + tr('Encrypted Backup') + '</b>' + (j.site ? ' · ' + esc(j.site) : '') + (j.created ? ' · ' + esc(new Date(j.created).toLocaleString(K.loc)) : '') + '</p>' +
      '<label for="ix-encp">' + (j.pw === 'login' ? tr('Website Password') : tr('Encryption Passphrase (or Website Password)')) + '</label><div class="ix-row"><input type="password" id="ix-encp" autocomplete="' + (j.pw === 'login' ? 'current-password' : 'off') + '" style="flex:1"><button class="ix-btn pri" id="ix-encgo">' + tr('Unlock') + '</button></div>' +
      '<p class="ix-note">' + tr('Used only in this browser.') + '</p><p class="ix-err" id="ix-ence"></p></form>';
    var f = box.querySelector('#ix-encf'); box.querySelector('#ix-encp').focus();
    f.onsubmit = function (e) {
      e.preventDefault();
      var b = box.querySelector('#ix-encgo'); b.disabled = true; b.textContent = tr('Unlocking…');
      decryptBackup(j, box.querySelector('#ix-encp').value).then(function (text) {
        importFile(new File([text], file.name.replace(/(\.enc)?\.json$/i, '.json'), { type: 'application/json' }), box);
      }, function () { b.disabled = false; b.textContent = tr('Unlock'); box.querySelector('#ix-ence').textContent = tr('That doesn\'t open this file (or the file was changed).'); });
    };
  }
  /* what a readable backup file holds, by page; {} when it is not one of ours */
  function backupParts(j) {
    if (!j || typeof j !== 'object') return {};
    if (j.format === 'site-backup') return j.parts || {};
    if (j.format === 'bookmarks-backup') return { links: j };
    if (j.tabs && j.page && j.tabs[0] && j.tabs[0].boxes) return { info: j };
    if (Array.isArray(j.cards)) return { cards: j };
    if (j.format === 'tasks-export' && Array.isArray(j.tasks)) return { tasks: j };
    return {};
  }
  /* Test a Backup (1.89.18): the server opens every part the way a restore would and says what is in it; nothing is changed */
  function testBackup(j, out) {
    out.innerHTML = spinRow(tr('Testing every part…'));
    return api('backup_test', { backup: j }, 'POST', { timeout: 120000 }).then(function (r) {
      if (!r.ok) { out.innerHTML = '<p class="ix-err">' + esc(trm(saveFail(r, 'The test did not run.'))) + '</p>'; return; }
      var bad = r.result.filter(function (x) { return !x.ok; }).length, have = r.result.map(function (x) { return x.part; });
      var left = Object.keys(NAMES).filter(function (k) { return have.indexOf(k) < 0; }).map(function (k) { return NAMES[k]; });
      out.innerHTML = '<div class="ix-checks">' + checkRow(bad ? 'warn' : 'ok', bad ? '!' : '✓', bad ? tr('{n} Part Has a Problem|{n} Parts Have a Problem', { n: bad }) : tr('This Backup Works'), (j.created ? tr('Made: {when}.', { when: esc(new Date(j.created).toLocaleString(K.loc)) }) + ' ' : '') + tr('Nothing on your site was changed.')) +
        r.result.map(function (x) {
          var now = r.now[x.part] || '', cnt = x.ok && /^\d/.test(x.text) && /^\d/.test(now) && x.part !== 'files' && x.text.indexOf(now) !== 0;
          return checkRow(x.ok ? 'ok' : 'warn', x.ok ? '✓' : '!', NAMES[x.part], esc(sumTr(x.text)) + (/\.$/.test(x.text) ? '' : '.') + (cnt ? ' ' + tr('Your site has now: {what}.', { what: esc(sumTr(now)) }) : '')); }).join('') + '</div>' +
        (left.length ? '<p class="ix-note">' + tr('Not in this file: {list}.', { list: left.join(', ') }) + '</p>' : '');
    }, function () { out.innerHTML = '<p class="ix-err">' + tr('The server did not answer. The file may be too large for it.') + '</p>'; });
  }
  function importFile(file, box) {
    if (!file) return;
    // .json.gz (big backups sent to Telegram): unpacked in the browser first
    if (/\.gz$/i.test(file.name)) {
      if (!window.DecompressionStream) { box.innerHTML = '<p class="ix-err">' + tr('This browser can\'t open .gz files. Use a current Chrome, Edge, Firefox or Safari.') + '</p>'; return; }
      new Response(file.stream().pipeThrough(new DecompressionStream('gzip'))).blob().then(function (b) { importFile(new File([b], file.name.replace(/\.gz$/i, '')), box); },
        function () { box.innerHTML = '<p class="ix-err">' + tr('This .gz file could not be unpacked.') + '</p>'; });
      return;
    }
    var r = new FileReader();
    r.onload = function () {
      var j; try { j = JSON.parse(r.result); } catch (e) { box.innerHTML = '<p class="ix-err">' + tr('This isn\'t a backup file (not valid JSON).') + '</p>'; return; }
      if (j.format === 'site-backup-encrypted') return askPassphrase(j, file, box);
      var parts = backupParts(j);
      var keys = Object.keys(parts).filter(function (k) { return NAMES[k]; });
      if (!keys.length) { box.innerHTML = '<p class="ix-err">' + tr('This file isn\'t a site, Links, Info, Cards or Tasks backup.') + '</p>'; return; }
      var tabbed = keys.some(function (k) { return k === 'links' || k === 'info'; });
      box.innerHTML = '<p style="margin-top:10px">' + tr('Found in this file') + (j.created ? ' (' + esc(new Date(j.created).toLocaleString(K.loc)) + ')' : '') + ':</p>' +
        keys.map(function (k) { return '<div class="ix-part"><label><input type="checkbox" data-r="' + k + '" checked> <b>' + NAMES[k] + '</b></label></div>'; }).join('') +
        (tabbed ? '<p>' + tr('For Links and Info:') + '</p>' + seg('mode', [['replace', tr('Replace Everything')], ['merge', tr('Add or Update These Tabs Only')]], 'replace') : '') +
        '<p class="ix-note">' + tr('What is there now is kept as an earlier version first.') + '</p><p class="ix-err" id="ix-re"></p>';
      var mode = 'replace';
      if (tabbed) bindSeg(box, function (k, v) { mode = v; });
      // run by the Restore button; true when it went through (then the page reloads)
      box.__restore = function () {
        var pick = {}; box.querySelectorAll('[data-r]:checked').forEach(function (c) { pick[c.dataset.r] = true; });
        box.querySelector('#ix-re').textContent = '';
        if (!Object.keys(pick).length) { box.querySelector('#ix-re').textContent = tr('Pick at least one part.'); return false; }
        return api('restore', { backup: j, pick: pick, mode: mode }).then(function (k) {
          if (!k.ok) { box.querySelector('#ix-re').textContent = trm(saveFail(k, 'Restore failed.')); return false; }
          toast('Restored: ' + k.restored.join(', ') + '. Reloading…'); setTimeout(function () { location.reload(); }, 1100); return true;
        }, function () { box.querySelector('#ix-re').textContent = tr('The file may be too large for this server.'); return false; });
      };
      box.__file = j;
      if (box.__ready) box.__ready();
    };
    r.readAsText(file);
  }


  /* ---------- Health (Settings > Health), one page since 1.89.1: one answer at the top, To Fix (only when something is wrong), Your Site,
     Space with Clean Up, and Your Server. Overview, Server Check and Cleanup were three tabs; #check, #cleanup and #files still open their part.
     What is to fix comes from the server (health_needs), so the menu's label and this page always say the same. ---------- */
  var CLEAN = [
    ['versions', tr('Earlier Versions'), function (k) { return tr('The undo history of Links, Info, Cards, Tasks and Home. The newest {n} of each page stays.|The undo history of Links, Info, Cards, Tasks and Home. The newest {n} of each page stay.', { n: k }); }, tr('old undo history'), 'pages'],
    ['photos', tr('Unused Start Page Photos'), function () { return tr('Downloaded photos that nothing uses any more. Your own uploads are never touched.'); }, tr('photos nothing uses'), 'pictures'],
    ['sessions', tr('Old Logins'), function () { return tr('Browsers whose login ran out long ago. Anyone logged in now stays logged in.'); }, tr('ended logins'), 'core'],
    ['logs', tr('Error Logs'), function () { return tr('The error_log files your host wrote in the site folder. Emptied, not deleted.'); }, tr('error logs'), 'code']];
  var SPACE = [['files', tr('Files'), '#0ea5e9'], ['pictures', tr('Pictures'), '#a855f7'], ['pages', tr('Pages and Versions'), '#22c55e'], ['core', tr('Settings and Logins'), '#64748b'], ['code', tr('The Site Itself'), '#f97316']];
  /* one fact about the site (its title is plain text, already escaped): its row says how it is, and the whole row (or its arrow) opens the details under it */
  function factRow(key, o) {
    return rowCard({ id: 'ix-hr-' + key, cls: 'ix-hfact', k: o.k, ic: o.ic, title: o.title, desc: o.desc,
      act: (o.btn || '') + (o.val ? '<span class="ix-hval ' + (o.cls || '') + '">' + o.val + '</span>' : '') +
        '<button type="button" class="ix-hx" data-hx="' + key + '" aria-expanded="false" aria-label="' + tr('Details') + ': ' + o.title + '">' + svg('M6 9l6 6 6-6') + '</button>', body: o.body, hide: true });
  }
  function bindFacts(p, open) {
    p.querySelectorAll('[data-hx]').forEach(function (bt) {
      var row = bt.closest('.ix-rc'), x = row.querySelector('.ix-rc-x');
      var set = function (on) { x.hidden = !on; bt.setAttribute('aria-expanded', String(on)); open[bt.dataset.hx] = on; };
      set(!!open[bt.dataset.hx]);
      row.onclick = function (e) { if (e.target.closest('[data-hx]') || !e.target.closest('.ix-rc-x,button,a,input,label')) set(x.hidden); };
      row.onkeydown = function (e) { if (e.key !== 'Escape' || x.hidden) return; e.preventDefault(); e.stopPropagation(); set(false); bt.focus(); };
    });
  }
  function hRow(name, val, note, bar) { return '<div class="ix-hrow"><span>' + name + '</span>' + (bar === undefined ? '<span></span>' : '<span class="ix-hbar"><i style="width:' + bar + '%"></i></span>') + '<b>' + val + '</b><small>' + (note || '') + '</small></div>'; }
  function pHealth(p) {
    var open = {}, jump = { check: 'server', cleanup: 'clean' }[TABSEL.health] || TABSEL.health || ''; TABSEL.health = null;
    if (jump) open[jump] = true;
    p.innerHTML = spinRow(tr('Checking your site…'));
    var load = function () {
      return Promise.all([api('files_scan').catch(function () { return { ok: false, error: 'Can\'t reach the server.' }; }), api('health')]).then(function (r) {
        if (!p.isConnected) return;
        if (!r[1].ok) { p.innerHTML = '<p class="ix-err">' + esc(trm(r[1].error || 'Could not load.')) + '</p>'; return; }
        draw(r[1], r[0]);
      }).catch(function () { p.innerHTML = '<p class="ix-err">' + tr('Can\'t reach the server.') + '</p>'; });
    };
    /* the connection tests ask other websites, so they run only from here */
    var again = function () {
      var b = p.querySelector('#ix-hagain'); if (b) { b.disabled = true; b.textContent = tr('Checking…'); }
      return api('diag', {}).then(function (j) { if (!j || !j.ok) toast((j && j.error) || 'The connections could not be tested.', true); }, function () { toast("Can't reach the server.", true); }).then(load);
    };
    var draw = function (h, f) {
      var now = Date.now() / 1000, bk = h.backup, up = h.update || {}, checks = h.checks, bad = checks.filter(function (c) { return !c.ok; }), known = f.ok && !f.noList, extra = known ? f.extra.filter(function (e) { return e.tag !== 'Error log'; }) : [], elogs = known ? f.extra.length - extra.length : 0, odd = known ? extra.length + f.changed.length + f.missing.length : 0;
      var needs = h.needs.filter(function (k) { return k !== 'files'; }); if (odd) needs.push('files');   // the files were compared just now: that answer counts
      if (OV) { OV.needs = needs; decorateNav(); }
      var errLines = h.logs.reduce(function (n, l) { return n + l.lines.length; }, 0), openLogs = h.logs.filter(function (l) { return l.public === true; }), clearable = h.logs.filter(function (l) { return l.clear && l.size; });
      var logBody = h.logs.map(function (l) {
        return (l.public === true ? '<div class="ix-status"><span>!</span><span><b>' + tr('{file} can be opened by anyone on the internet.', { file: esc(l.file) }) + '</b> ' + tr('Error logs can show file paths. Add this to the {file} in your site\'s main folder:', { file: '<code>.htaccess</code>' }) + ' <code>&lt;FilesMatch "^error_log(\\.[0-9]+)?$"&gt; Require all denied &lt;/FilesMatch&gt;</code></span></div>' : '') +
          '<div class="ix-log"><div class="ix-row" style="justify-content:space-between"><b>' + esc(l.file) + '</b><span class="ix-mu">' + size(l.size) + ', ' + esc(when(l.at)) + '</span>' + (l.clear && l.size ? '<button type="button" class="ix-btn" data-clr="' + esc(l.file) + '">' + tr('Clear') + '</button>' : '') + '</div><pre>' + (l.lines.length ? esc(l.lines.slice(-40).join('\n')) : tr('(empty)')) + '</pre></div>'; }).join('');
      /* ---- To Fix: one row for each thing, with the button that helps; what only the host can do comes with a message to send them ---- */
      var hostBtn = function (ask) { return '<button type="button" class="ix-btn" data-host="' + esc('Hello,\n\nCould you please ' + ask + '?\n\nMy site: ' + (h.site || location.origin) + '\n\nThank you.') + '">' + tr('Copy Message for Host') + '</button>'; };
      var fix = function (key, ic, title, desc, act, body) { return rowCard({ id: 'ix-hf-' + key.replace(':', '-'), cls: 'ix-hfix warn', ic: ic, title: title, desc: desc, act: act, body: body, hide: true }); };
      var FIX = {
        https: function (k) {
          var line = "define('HUB_TRUSTED_PROXY', '" + h.proxy + "');";
          if (h.proxy) return fix(k, ICON.lock, tr('Your Proxy Is Not Listed'), tr('You are on HTTPS, but the site can\'t tell.'), '<button type="button" class="ix-btn pri" data-xo="https" data-xc="' + tr('Close') + '">' + tr('Show Me How') + '</button>',
            '<p class="ix-note">' + tr('A proxy at {address} sends visitors here over HTTPS. Until you list its address, passkeys don\'t work, links in messages start with http, and all visitors count as one at login.', { address: '<b>' + esc(h.proxy) + '</b>' }) + '</p><ol class="ix-hsteps"><li>' + tr('<b>Docker</b>: set the variable {name} to {value} and start the container again. On Unraid the field is called <b>Trusted proxy</b>.', { name: '<code>HUB_TRUSTED_PROXY</code>', value: '<code>' + esc(h.proxy) + '</code>' }) + '</li><li>' + tr('<b>Anywhere else</b>: put this line in {file} (make the file if it isn\'t there), below a first line {first}', { file: '<code>web/hub/core/config.php</code>', first: '<code>&lt;?php</code>' }) + ': <code>' + esc(line) + '</code></li><li>' + tr('Come back here and press <b>Check Again</b>.') + '</li></ol><p class="ix-note">' + tr('List it only if it is your own proxy.') + '</p>');
          return fix(k, ICON.lock, tr('Your Site Is Not on HTTPS'), tr('What you type and see can be read on the way.'), '<button type="button" class="ix-btn pri" data-xo="https" data-xc="' + tr('Close') + '">' + tr('Show Me How') + '</button>',
          '<ol class="ix-hsteps"><li>' + tr('In your hosting panel, find <b>SSL</b> or <b>Let\'s Encrypt</b> and turn it on for your site. It is free with most hosts. In cPanel it is called <b>SSL/TLS Status</b>.') + '</li><li>' + tr('Open your site with <b>https://</b> in front and log in there.') + '</li><li>' + tr('Come back here and press <b>Check Again</b>.') + '</li></ol>' +
          '<div class="ix-row">' + hostBtn('turn on HTTPS (a free SSL certificate) for my site and send visitors from http to https') + '</div><p class="ix-note">' + tr('Only at home, on your own network? Then this matters less, but Files, locked data, passkeys and phone notifications need HTTPS. Without a domain, Tailscale gives your site a private https address (the Install page on the website has the steps). With a domain, use a reverse proxy such as Caddy or Nginx Proxy Manager.') + '</p>'); },
        schedule: function (k) { return fix(k, ICON.clock, h.cron ? tr('The Schedule Stopped: {when}', { when: esc(titleAgo(now - h.cron)) }) : tr('The Schedule Is Not Set Up'), tr('Reminders and automatic backups wait for it.'), '<button type="button" class="ix-btn pri" data-go="notifications/schedule">' + tr('Show the Command') + '</button>'); },
        errors: function (k) {
          var at = Math.max.apply(null, h.logs.map(function (l) { return l.lines.length || l.public === true ? l.at : 0; }));
          return fix(k, ICON.warn, errLines ? tr('{n} PHP Error Line|{n} PHP Error Lines', { n: errLines }) : tr('An Error Log Is Public'), (openLogs.length ? tr('Anyone on the internet can open {n} log.|Anyone on the internet can open {n} logs.', { n: openLogs.length }) + ' ' : '') + tr('The newest: {when}.', { when: esc(ago(at)) }),
            '<button type="button" class="ix-btn" data-xo="errors" data-xc="' + tr('Close') + '">' + tr('Read Them') + '</button>' + (clearable.length ? '<button type="button" class="ix-btn" data-fixlogs>' + tr('Clear') + '</button>' : ''), logBody); },
        backup: function (k) { return fix(k, ICON.box, bk.last ? tr('A Backup Is Due') : tr('No Backup Yet'), bk.last ? tr('Last full backup: {when}.', { when: esc(ago(bk.last)) }) : tr('Download one, so you can always go back.'), '<button type="button" class="ix-btn pri" data-go="backup">' + tr('Back Up Now') + '</button>'); },
        files: function (k) { return fix(k, ICON.file, tr('{n} File Does Not Match|{n} Files Do Not Match', { n: odd }), tr('Compared with version {version}: {list}.', { version: esc(f.version), list: [extra.length ? tr('{n} extra|{n} extra', { n: extra.length }) : '', f.changed.length ? tr('{n} changed by hand|{n} changed by hand', { n: f.changed.length }) : '', f.missing.length ? tr('{n} missing|{n} missing', { n: f.missing.length }) : ''].filter(Boolean).join(', ') }),
          '<button type="button" class="ix-btn pri" data-xo="files" data-xc="' + tr('Close') + '">' + tr('Review') + '</button>', '<div class="ix-fls"></div>'); },
        leftovers: function (k) { return fix(k, ICON.upload, tr('{n} Leftover From an Earlier Update|{n} Leftovers From an Earlier Update', { n: h.leftovers.length }), tr('Old parts the update could not remove or replace.'), '<button type="button" class="ix-btn pri" data-xo="left" data-xc="' + tr('Close') + '">' + tr('Show Them') + '</button>',
          '<ul class="ix-ul">' + h.leftovers.map(function (x) { return '<li>' + esc(trm(x)) + '</li>'; }).join('') + '</ul>'); }
      };
      var fixes = needs.map(function (k) {
        if (Object.prototype.hasOwnProperty.call(FIX, k)) return FIX[k](k);
        var c = bad.filter(function (x) { return 'check:' + x.id === k; })[0]; return c ? fix(k, /^reach/.test(c.id) ? ICON.globe : /^write/.test(c.id) ? ICON.file : ICON.server, esc(trm(c.bad || c.name)), esc(trm(c.note)), c.host ? hostBtn(c.host) : '') : '';
      }).filter(Boolean), n = fixes.length, has = function (k) { return needs.indexOf(k) >= 0; };
      /* ---- the answer ---- */
      var total = checks.length + 5 + (h.uses ? 1 : 0), pct = Math.round(100 * Math.max(0, total - n) / total);
      var hero = '<div class="ix-bksafe' + (n ? ' due' : '') + '" id="ix-hsafe"><span class="ix-bkring" style="--p:' + pct + '%"><i>' + (n ? '<b>' + n + '</b><small>' + tr('to fix') + '</small>' : svg(ICON.check)) + '</i></span>' +
        '<div class="ix-bksafe-t"><b>' + (n ? tr('{n} Thing to Fix|{n} Things to Fix', { n: n }) : tr('Everything Is Fine')) + '</b><span>' + (n ? tr('Your site works. This is worth a minute.|Your site works. These are worth a minute.', { n: n }) + ' ' + tr('{n} check.|{n} checks.', { n: total }) : tr('Backups, errors, HTTPS, your files and your server.') + ' ' + tr('{n} check, all passed.|{n} checks, all passed.', { n: total })) + '</span></div>' +
        '<div class="ix-bksafe-a"><button type="button" class="ix-btn" id="ix-hagain">' + tr('Check Again') + '</button></div></div>';
      /* ---- Your Site ---- */
      var rows = (h.speed || {}).rows || [], slow = rows.filter(function (x) { return x.ms > 150 || x.bytes > 1500000; }), ms = rows.reduce(function (a, x) { return a + x.ms; }, 0);
      var site = factRow('version', { k: '#14b8a6', ic: ICON.upload, title: tr('Version'), desc: has('leftovers') ? tr('An earlier update left something behind.') : tr('Every page uses it, and nothing old is left behind.'), val: up.newer ? tr('{version} Is Out', { version: esc(up.version) }) : esc(h.version), cls: up.newer ? 'warn' : '',
          body: (up.newer ? '<div class="ix-status"><span>!</span><span><b>' + tr('Version {version} is available.', { version: esc(up.version) }) + '</b> ' + esc(up.notes || '') + (up.link ? ' <a href="' + esc(up.link) + '" target="_blank" rel="noopener">' + tr('Get It') + '</a>' : '') + '</span></div>' : '') +
            '<p>' + tr('New versions are in {page}. If you publish your own copy, give the address of a JSON file with {code} and this page tells you when a newer one is out.', { page: '<button type="button" class="ix-linkbtn" style="padding:0" data-go="updates">' + tr('Updates') + '</button>', code: '<code>{"version": "1.18.0", "notes": "…", "url": "…"}</code>' }) + '</p>' +
            '<form class="ix-row" id="ix-upf"><input type="text" id="ix-upurl" placeholder="https://…/version.json" aria-label="' + tr('Update address (optional)') + '" value="' + esc(up.url || '') + '" style="flex:1;min-width:200px"><button class="ix-btn">' + tr('Save and Check') + '</button></form>' +
            (up.err ? '<p class="ix-err">' + esc(trm(up.err)) + '</p>' : up.at ? '<p class="ix-note">' + tr('Last checked: {when}.', { when: esc(ago(up.at)) }) + '</p>' : '') }) +
        factRow('backups', { k: '#f97316', ic: ICON.box, title: tr('Backups'), desc: (bk.encrypted ? tr('Locked with your passphrase.') : tr('Not locked.')) + ' ' + (bk.tgEvery ? tr('Telegram sends one every day.|Telegram sends one every {n} days.', { n: bk.tgEvery }) : bk.every ? tr('You are reminded every day.|You are reminded every {n} days.', { n: bk.every }) : tr('No reminder is on.')),
          val: bk.last ? esc(titleAgo(now - bk.last)) : tr('Never'), cls: has('backup') ? 'warn' : bk.last ? 'good' : '',
          body: hRow(tr('Last Full Backup'), bk.last ? esc(when(bk.last)) : tr('Never'), bk.every ? tr('reminder every day|reminder every {n} days', { n: bk.every }) : tr('no reminder')) + hRow(tr('Telegram Backups'), bk.telegram ? esc(when(bk.telegram)) : tr('None Sent'), bk.tgEvery ? tr('every day|every {n} days', { n: bk.tgEvery }) : tr('off')) +
            (Object.keys(h.versions).filter(function (k) { return h.versions[k].count; }).map(function (k) { var v = h.versions[k]; return hRow(tr('Earlier Versions') + ': ' + (NAMES[k] || k), v.count, esc(size(v.bytes))); }).join('') || hRow(tr('Earlier Versions'), tr('None'), tr('made as you edit'))) +
            '<div class="ix-row" style="margin-top:12px"><button type="button" class="ix-btn" id="ix-vbk">' + tr('Test a Restore') + '</button><span class="ix-note" style="margin:0">' + tr('Makes a backup, opens it again and checks it, without changing anything.') + '</span></div><div id="ix-vres"></div>' }) +
        (has('schedule') ? '' : factRow('schedule', { k: '#3b82f6', ic: ICON.clock, title: tr('Schedule'), desc: h.uses ? tr('Last run: {when}. Sends reminders and backups.', { when: esc(ago(h.cron)) }) : tr('Nothing needs it. Notifications and Cloud Backup do.'), val: h.uses ? tr('Running') : tr('Not Needed'), cls: h.uses ? 'good' : '',
          body: hRow(tr('Last Run'), h.cron ? esc(when(h.cron)) : tr('Never')) + hRow(tr('Telegram Messages'), h.bot.ready && h.bot.on ? tr('On') : tr('Off'), h.reminders ? tr('last looked {when}', { when: esc(ago(h.reminders)) }) : '') + '<div class="ix-row" style="margin-top:12px"><button type="button" class="ix-btn" data-go="notifications">' + tr('Open Notifications') + '</button></div>' })) +
        factRow('speed', { k: '#22c55e', ic: ICON.pulse, title: tr('Speed'), desc: slow.length ? tr('Slow to read: {list}.', { list: slow.map(function (x) { return esc(trm(x.name)); }).join(', ') }) : tr('Your saved data reads quickly.'), val: ms < 1 ? tr('Under 1 ms') : Math.round(ms) + ' ms', cls: slow.length ? 'warn' : 'good',
          body: rows.map(function (x) { return hRow(esc(trm(x.name)), x.bytes ? x.ms + ' ms' : '—', x.bytes ? esc(size(x.bytes)) : tr('no data yet')); }).join('') + hRow(tr('This Check Took'), h.speed.request_ms + ' ms', tr('on the server')) +
            hRow(tr('PHP Code Cache (OPcache)'), h.speed.opcache ? tr('On') : tr('Off'), h.speed.opcache ? tr('pages start faster') : tr('ask your host to turn it on')) + '<p class="ix-note">' + tr('Slow page? Fast data here means the wait is your connection or host.') + '</p>' }) +
        (has('errors') ? '' : factRow('errors', { k: '#f43f5e', ic: ICON.warn, title: tr('PHP Errors'), desc: tr('Nothing in your host\'s error logs.'), val: tr('None'), cls: 'good', body: logBody || '<p>' + tr('No error_log files were found. That is good news.') + '</p>' }));
      /* ---- Space: what fills the site in one bar, and what can go ---- */
      var items = h.clean.items, can = 0, cans = [], take = {};
      CLEAN.forEach(function (c) { var i = items[c[0]]; can += i.bytes; take[c[4]] = (take[c[4]] || 0) + i.bytes; if (i.count) cans.push(c); });
      var parts = SPACE.map(function (g) { return [g[1], g[2], Math.max(0, h.sizes.reduce(function (a, x) { return a + (x.group === g[0] ? x.bytes : 0); }, 0) - (take[g[0]] || 0))]; }).filter(function (x) { return x[2] > 0; });
      var maxB = Math.max.apply(null, h.sizes.map(function (x) { return x.bytes; }).concat([1])), all = Math.max(1, parts.reduce(function (a, x) { return a + x[2]; }, can));
      var cap = function (t) { return t.charAt(0).toUpperCase() + t.slice(1); };
      var space = '<div class="ix-hsp"><div class="ix-hsp-t"><b>' + esc(size(h.total)) + '</b><span>' + tr('used by your site') + '</span>' + (can ? '<em>' + tr('{size} can go', { size: esc(size(can)) }) + '</em>' : '') + '</div>' +
          '<div class="ix-hsp-b" role="img" aria-label="' + esc(parts.map(function (x) { return x[0] + ' ' + size(x[2]); }).join(', ')) + '">' + parts.map(function (x) { return '<i style="background:' + x[1] + ';flex-grow:' + (x[2] / all * 100).toFixed(2) + '"></i>'; }).join('') + (can ? '<i class="go" style="flex-grow:' + (can / all * 100).toFixed(2) + '"></i>' : '') + '</div>' +
          '<div class="ix-hsp-l">' + parts.map(function (x) { return '<span><i style="background:' + x[1] + '"></i>' + x[0] + ' <b>' + esc(size(x[2])) + '</b></span>'; }).join('') + (can ? '<span><i class="go"></i>' + tr('Can Go') + ' <b>' + esc(size(can)) + '</b></span>' : '') + '</div></div>' +
        factRow('clean', { k: cans.length ? '#f59e0b' : '#22c55e', ic: cans.length ? ICON.layers : ICON.check, title: cans.length ? tr('Clean Up {size}', { size: esc(size(can)) }) : tr('Nothing to Clean Up'),
          desc: cans.length ? esc(cap(cans.map(function (c) { return c[3]; }).join(', '))) + '. ' + tr('Nothing you made.') : tr('The site is tidy.'), btn: cans.length ? '<button type="button" class="ix-btn" id="ix-clall">' + tr('Clean') + '</button>' : '',
          body: CLEAN.map(function (c) { var i = items[c[0]]; return '<div class="ix-hcl" id="ix-cl-' + c[0] + '"><span><b>' + c[1] + '</b><small>' + c[2](h.clean.keep) + '</small></span><em>' + (i.count ? esc(size(i.bytes)) + '<small>' + tr('{n} file|{n} files', { n: i.count }) + '</small>' : tr('Nothing')) + '</em>' +
            (i.count ? '<button type="button" class="ix-btn" data-cl="' + c[0] + '">' + (c[0] === 'logs' ? tr('Empty') : tr('Clean')) + '</button>' : '') + '</div>'; }).join('') }) +
        factRow('space', { k: '#0ea5e9', ic: ICON.grid, title: tr('What Takes the Space'), desc: tr('Every part of your site, with its size.'), val: tr('{n} File|{n} Files', { n: h.sizes.reduce(function (a, x) { return a + x.files; }, 0) }),
          body: h.sizes.filter(function (x) { return x.bytes; }).sort(function (a, b) { return b.bytes - a.bytes; }).map(function (x) { return hRow(esc(trm(x.name)), esc(size(x.bytes)), tr('{n} file|{n} files', { n: x.files }), Math.max(1, x.bytes / maxB * 100)); }).join('') +
            (h.sizes.some(function (x) { return !x.bytes; }) ? '<p class="ix-note">' + tr('Empty##health') + ': ' + h.sizes.filter(function (x) { return !x.bytes; }).map(function (x) { return esc(trm(x.name)); }).join(', ') + '.</p>' : '') });
      /* ---- Your Server ---- */
      var pn = h.phpNotice, ext = Object.keys(h.ext), noExt = ext.filter(function (e) { return !h.ext[e]; }), okN = checks.length - bad.length;
      var server = factRow('server', { k: '#22c55e', ic: ICON.check, title: bad.length ? tr('{done} of {total} Checks Passed', { done: okN, total: checks.length }) : tr('{n} Check Passed|{n} Checks Passed', { n: checks.length }), desc: h.reachAt ? tr('Folders, PHP and connections. Connections tested: {when}.', { when: esc(ago(h.reachAt)) }) : tr('Folders and PHP. Press Check Again to test connections too.'),
          val: bad.length ? tr('{n} to Fix|{n} to Fix', { n: bad.length }) : tr('All Good'), cls: bad.length ? 'warn' : 'good',
          body: '<div class="ix-checks">' + bad.concat(checks.filter(function (c) { return c.ok; })).map(function (c) { return checkRow(c.ok ? '' : 'warn', c.ok ? '✓' : '!', esc(trm(c.name)), esc(trm(c.note))); }).join('') + '</div>' +
            (h.reachAt ? '' : '<p class="ix-note">' + tr('Whether your server can reach Google, DuckDuckGo and GitHub is tested only when you press <b>Check Again</b>, because it contacts them.') + '</p>') }) +
        factRow('php', { k: '#a855f7', ic: ICON.server, title: 'PHP ' + esc(h.php), desc: tr('Uploads up to {size}.', { size: esc(h.limits.upload) }) + ' ' + (String(h.limits.memory) === '-1' ? tr('No memory limit.') : tr('{size} of memory for each page.', { size: esc(h.limits.memory) })), val: !pn ? tr('Supported') : pn.level === 'warn' ? tr('Too Old') : tr('Ends Soon'), cls: pn ? 'warn' : 'good',
          body: (pn ? '<div class="ix-status"><span>!</span><span>' + esc(trm(pn.text)) + '</span></div>' : '') + hRow(tr('Web Server'), esc(h.server || tr('Unknown'))) + hRow(tr('Largest Request'), esc(h.limits.post)) + hRow(tr('Time Limit'), h.limits.time ? h.limits.time + ' s' : tr('None')) + hRow(tr('Time Zone'), esc(String(h.tz || '').replace(/_/g, ' '))) +
            '<div class="ix-exts">' + ext.map(function (e) { return '<span class="' + (h.ext[e] ? 'on' : 'off') + '">' + (h.ext[e] ? '✓ ' : '✗ ') + esc(e) + '</span>'; }).join('') + '</div>' + (noExt.length ? '<p class="ix-note">' + tr('Not loaded: {list}. The checks above say what that changes.', { list: noExt.map(esc).join(', ') }) + '</p>' : '') }) +
        (odd ? '' : factRow('files', { k: '#64748b', ic: ICON.file, title: tr('Files on Your Server'), desc: !f.ok ? esc(trm(f.error || 'Could not check.')) : f.noList ? tr('This copy has no file list yet.') : tr('All files belong to version {version} ({n}).', { version: esc(f.version), n: f.matched }) + (elogs ? ' ' + tr('And {n} error log.|And {n} error logs.', { n: elogs }) : ''), val: !f.ok || f.noList ? tr('Not Checked') : tr('All in Place'), cls: !f.ok || f.noList ? '' : 'good', body: '<div class="ix-fls"></div>' }));
      var sect = function (t) { return '<div class="ix-sect">' + t + '</div>'; }, box = function (x) { return '<div class="ix-autob ix-secb">' + x + '</div>'; };
      p.innerHTML = hero + (n ? sect(tr('To Fix')) + box(fixes.join('')) : '') + sect(tr('Your Site')) + box(site) + sect(tr('Space')) + box(space) + sect(tr('Your Server')) + box(server);
      var fl = p.querySelector('.ix-fls'); if (fl) drawFiles(fl, f, load);
      bindFacts(p, open); bindRows(p, open);
      wire(clearable, cans);
      if (jump) { var jt = p.querySelector('#ix-hr-' + jump) || p.querySelector('#ix-hf-' + jump); jump = ''; if (jt) setTimeout(function () { jt.scrollIntoView({ block: 'start' }); }, 30); }
    };
    var wire = function (clearable, cans) {
      p.querySelector('#ix-hagain').onclick = again;
      p.querySelectorAll('[data-go]').forEach(function (b) { b.onclick = function () { go(b.dataset.go); }; });
      p.querySelectorAll('[data-host]').forEach(function (b) { b.onclick = function () { copyText(b.dataset.host, function (ok) { toast(ok ? 'Message copied. Send it to your host.' : 'Could not copy the message.', !ok); }); }; });
      /* one after another, then the page is read again */
      var each = function (list, one, btn, done) {
        btn.disabled = true;
        list.reduce(function (pr, x) { return pr.then(function () { return one(x).then(function (j) { if (!j.ok) throw new Error(j.error || 'That did not work.'); return j; }); }); }, Promise.resolve()).then(done, function (e) { toast(e && e.message && !/fetch|network/i.test(e.message) ? e.message : "Can't reach the server.", true); }).then(load);
      };
      var fx = p.querySelector('[data-fixlogs]'); if (fx) fx.onclick = function () { each(clearable, function (l) { return api('health_log_clear', { file: l.file }); }, fx, function () { toast('Error logs cleared.'); }); };
      p.querySelectorAll('[data-clr]').forEach(function (b) { b.onclick = function () { each([b.dataset.clr], function (x) { return api('health_log_clear', { file: x }); }, b, function () { toast('Log cleared.'); }); }; });
      var clean = function (kinds, b) {
        var c = 0, by = 0;
        each(kinds, function (k) { return api('cleanup_run', { kind: k }).then(function (r) { if (r.ok) { c += r.count; by += r.bytes; } return r; }); }, b, function () { toast('Cleaned ' + c + (c === 1 ? ' file (' : ' files (') + size(by) + ').'); });
      };
      p.querySelectorAll('[data-cl]').forEach(function (b) { b.onclick = function () { clean([b.dataset.cl], b); }; });
      var ca = p.querySelector('#ix-clall'); if (ca) ca.onclick = function () { clean(cans.map(function (c) { return c[0]; }), ca); };
      var vb = p.querySelector('#ix-vbk');
      vb.onclick = function () {
        var box = p.querySelector('#ix-vres'); vb.disabled = true; box.innerHTML = spinRow(tr('Testing…'));
        api('health_verify', {}).then(function (j) {
          vb.disabled = false;
          if (!j.checks) { box.innerHTML = '<p class="ix-err">' + esc(trm(j.error || 'The test could not run.')) + '</p>'; return; }
          var wrong = j.checks.some(function (c) { return !c.ok; });
          box.innerHTML = '<div class="ix-status"><span class="' + (wrong ? '">!' : 'ix-ok">✓') + '</span><span><b>' + (wrong ? tr('Something did not check out.') : tr('Your backups work.')) + '</b></span></div>' +
            '<ul class="ix-ul">' + j.checks.map(function (c) { return '<li>' + (c.ok ? '✓ ' : '✗ ') + esc(trm(c.name)) + (c.note ? ' <small>(' + esc(trm(c.note)) + ')</small>' : '') + '</li>'; }).join('') + '</ul>';
        }).catch(function () { vb.disabled = false; box.innerHTML = '<p class="ix-err">' + tr('The test could not run.') + '</p>'; });
      };
      p.querySelector('#ix-upf').onsubmit = function (e) { e.preventDefault(); api('health_update', { url: p.querySelector('#ix-upurl').value }).then(function (j) { if (j.ok) load(); else toast(j.error || 'That address could not be saved.', true); }, function () { toast("Can't reach the server.", true); }); };
    };
    load();
  }
  /* ---------- Logs (Settings > Logs): what the site told you, who logged in, and what went wrong ---------- */
  /* (1.78.0) what the site records, in plain words: [label, style, mark, security?]. The detail (e.x) is what was changed, never a value. */
  var LOGEV = { login: [tr('Logged In'), '', '✓', 1], failed: [tr('Wrong Password'), 'warn', '!', 1], locked: [tr('Logins Paused After Too Many Wrong Tries'), 'warn', '!', 1], password: [tr('Password Changed'), '', '✓', 1],
    logoutall: [tr('Other Devices Logged Out'), '', '✓', 1], twostep_on: [tr('Two-Step Login Turned On'), '', '✓', 1], twostep_off: [tr('Two-Step Login Turned Off'), 'warn', '!', 1],
    recovery: [tr('New Recovery Codes Made'), '', '✓', 1], restore: [tr('Backup Restored'), 'warn', '!', 1], passkey: [tr('Passkey'), '', '✓', 1], session_revoke: [tr('Device Logged Out'), '', '✓', 1], approval: [tr('Telegram Login Approval'), '', '✓', 1],
    encryption: [tr('Encryption'), '', '✓', 1], activity_cleared: [tr('Activity Cleared'), 'warn', '!', 1], settings: [tr('Settings Saved'), '', '✓'], logo: [tr('Logo'), '', '✓'], backup: [tr('Backup'), '', '✓'], version_restore: [tr('Earlier Version Restored'), 'warn', '!'],
    update: [tr('Site Updated'), '', '✓'], features: [tr('Features'), '', '✓'], cleanup: [tr('Cleanup'), '', '✓'], update_back: [tr('Went Back to the Saved Version'), 'warn', '!'], files_delete: [tr('Files Deleted'), 'warn', '!'], files: [tr('Files'), '', '✓'], reset: [tr('Site Erased'), 'warn', '!'], telegram: ['Telegram', '', '✓'], push: [tr('Notifications'), '', '✓'] };
  var LOGSEC = {}; Object.keys(LOGEV).forEach(function (k) { if (LOGEV[k][3]) LOGSEC[k] = 1; });
  var LOGKEY = { siteName: tr('site name'), nav: tr('navigation'), theme: tr('theme'), accent: tr('accent color'), accentPg: tr('page accents'), look: tr('look'), homeBar: tr('bar on Home'), glass: tr('glass'), glassFx: tr('glass settings'), ui: tr('buttons, effects and sliders'), barRound: tr('bar corners'), barHide: tr('hide bar'), font: tr('font'), fontCustom: tr('font'), colors: tr('colors'), pages: tr('tabs'), tz: tr('time zone'), sizes: tr('text sizes'), lang: tr('language') };
  /* one line of the activity list: what happened (with what it was about), then who, from where and when */
  function actRow(e) {
    var m = LOGEV[e.ev] || [e.ev, '', '•'], x = String(e.x || ''), label = m[0];
    if (e.ev === 'failed') label = x === 'code' ? tr('Wrong Two-Step Code') : x === 'passkey' ? tr('Passkey Not Accepted') : tr('Wrong Password');
    else if (e.ev === 'passkey') label = x === 'removed' ? tr('Passkey Removed') : tr('Passkey Added');
    else if (e.ev === 'settings') label += ': ' + x.split(', ').map(function (k) { return LOGKEY[k] || k; }).filter(function (k, i, a) { return a.indexOf(k) === i; }).join(', ');
    else if (x && e.ev !== 'login') label += ': ' + sumTr(x);   // what it was about: the parts restored, "3 files", "passphrase set"
    var k = m[1] === 'warn' ? ['#f59e0b', ICON.warn] : ACTKIND[e.ev] || ['#64748b', ICON.log];
    return '<div class="ix-chkrow ix-acr' + (m[1] ? ' ' + m[1] : '') + '"><i class="ix-acr-i ix-ic" style="--tc:' + k[0] + '" aria-hidden="true">' + svg(k[1]) + '</i><div><b>' + esc(label) + '</b><small>' +
      esc(e.who || '') + ' · ' + esc(e.ip || '') + (e.cc ? ' (' + esc(e.cc) + ')' : '') + '</small></div><time class="ix-acr-t" title="' + esc(new Date(e.t * 1000).toLocaleString(K.loc)) + '">' + esc(ago(e.t)) + '</time></div>';
  }
  /* (1.87.1) each kind of activity has its colour and icon: logins blue, keys and passkeys green, backups orange, updates teal, settings purple, files sky */
  var ACTKIND = {};
  [[['login', 'logoutall', 'session_revoke', 'approval'], '#3b82f6', ICON.user], [['password', 'twostep_on', 'twostep_off', 'recovery', 'passkey'], '#22c55e', ICON.key], [['encryption'], '#14b8a6', ICON.lock],
   [['backup', 'restore', 'version_restore'], '#f97316', ICON.box], [['update', 'update_back'], '#14b8a6', ICON.up], [['settings', 'logo', 'features', 'cleanup', 'telegram', 'push'], '#8b5cf6', ICON.sliders],
   [['files', 'files_delete'], '#0ea5e9', ICON.file], [['reset', 'activity_cleared'], '#ef4444', ICON.reset]].forEach(function (g) { g[0].forEach(function (ev) { ACTKIND[ev] = [g[1], g[2]]; }); });
  /* (1.87.1) a row of counts at the top of a Logs tab; a count with a filter is a button that applies it */
  function lgSum(items) {
    return '<div class="ix-lgsum">' + items.map(function (it) {
      var tag = it.f ? 'button type="button" data-lgs="' + it.f + '"' + (it.on ? ' aria-pressed="true"' : ' aria-pressed="false"') : 'div';
      return '<' + tag + ' class="ix-lgst"><span class="ix-lgst-i ix-ic" style="--tc:' + it.c + '" aria-hidden="true">' + svg(it.ic) + '</span><span><b>' + it.n + '</b><small>' + it.t + '</small></span></' + tag.split(' ')[0] + '>';
    }).join('') + '</div>';
  }
  var LOGDAY = function (ts) { var d = new Date(ts), t = new Date(), y = new Date(Date.now() - 864e5); return d.toDateString() === t.toDateString() ? tr('Today') : d.toDateString() === y.toDateString() ? tr('Yesterday') : d.toLocaleDateString(K.loc, { weekday: 'long', day: 'numeric', month: 'long' }); };
  /* (1.80.6) 100 lines to a page. (1.80.8) First, Previous, a page number box, Next and Last. */
  var LOGPAGE = 100;
  function lgPages(total) { return Math.max(1, Math.ceil(total / LOGPAGE)); }
  function lgPager(total, pg) {
    var pages = lgPages(total);
    return pages < 2 ? '' : '<div class="ix-row ix-lgpg"><span class="ix-lgpb"><button type="button" class="ix-btn" data-pg="first"' + (pg <= 0 ? ' disabled' : '') + '>' + tr('First') + '</button><button type="button" class="ix-btn" data-pg="-1"' + (pg <= 0 ? ' disabled' : '') + '>' + tr('Previous') + '</button></span>' +
      '<span class="ix-note ix-lgpn" style="margin:0">' + tr('Page {box} of {total}', { box: '<input type="number" id="ix-lgpn" min="1" max="' + pages + '" value="' + (pg + 1) + '" aria-label="' + tr('Page number') + '">', total: pages }) + '</span>' +
      '<span class="ix-lgpb"><button type="button" class="ix-btn" data-pg="1"' + (pg >= pages - 1 ? ' disabled' : '') + '>' + tr('Next') + '</button><button type="button" class="ix-btn" data-pg="last"' + (pg >= pages - 1 ? ' disabled' : '') + '>' + tr('Last') + '</button></span></div>';
  }
  function lgPagerOn(p, f, total, redraw) {
    var last = lgPages(total) - 1, go = function (n) { redraw(Math.max(0, Math.min(last, n))); };
    [].forEach.call(p.querySelectorAll('.ix-lgpg [data-pg]'), function (b) { b.onclick = function () { var d = b.dataset.pg; go(d === 'first' ? 0 : d === 'last' ? last : f.pg + +d); }; });
    var n = p.querySelector('#ix-lgpn'); if (n) n.onchange = function () { go((parseInt(n.value, 10) || 1) - 1); };
  }
  /* (1.80.8) search, time range and kind, kept while the list is drawn again; and Export for what is shown */
  var LGKINDS = { logins: ['login', 'failed', 'locked', 'password', 'logoutall', 'twostep_on', 'twostep_off', 'recovery', 'passkey', 'session_revoke', 'approval'], backups: ['backup', 'restore', 'version_restore'], updates: ['update', 'update_back'], settings: ['settings', 'logo', 'features', 'cleanup', 'encryption', 'telegram', 'push', 'files', 'files_delete', 'reset', 'activity_cleared'] };
  var LGRANGE = [['0', tr('Any Time')], ['1', tr('Last 24 Hours')], ['7', tr('Last 7 Days')], ['30', tr('Last 30 Days')]];
  /* (1.80.10) two lines: search, time and kind on the first; the count and 30-day note on the left of the second, Export and the Clear buttons on its right (no menu) */
  function lgBar(f, withKind, lead, actions, chips) {
    var sel = function (id, label, opts, cur) { return '<select id="' + id + '" aria-label="' + label + '">' + opts.map(function (o) { return '<option value="' + o[0] + '"' + (String(cur) === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') + '</select>'; };
    return '<div class="ix-row ix-lgbar ix-lgf">' + lead + '<input type="search" id="ix-lgq" placeholder="' + tr('Search') + '" aria-label="' + tr('Search') + '" autocomplete="off" value="' + esc(f.q) + '">' + sel('ix-lgd', tr('When'), LGRANGE, f.days) +
      (withKind ? sel('ix-lgk', tr('Kind'), [['all', tr('All Kinds')], ['logins', tr('Logins')], ['backups', tr('Backups')], ['updates', tr('Updates')], ['settings', tr('Settings')]], f.kind) : '') + '</div>' +
      '<div class="ix-row ix-lgact"><div class="ix-lgchips">' + chips.map(function (c) { return '<i>' + c + '</i>'; }).join('') + '<i>' + tr('Last 30 days kept') + '</i></div><div class="ix-lgbtns">' + actions + '</div></div>';
  }
  function lgBind(p, f, redraw, doExport) {
    var q = p.querySelector('#ix-lgq'), d = p.querySelector('#ix-lgd'), k = p.querySelector('#ix-lgk'), x = p.querySelector('#ix-lgex');
    if (f.fq && q) { f.fq = 0; q.focus(); q.setSelectionRange(q.value.length, q.value.length); }
    if (q) q.oninput = function () { f.q = q.value; f.pg = 0; f.fq = 1; redraw(); };
    if (d) d.onchange = function () { f.days = d.value; f.pg = 0; redraw(); };
    if (k) k.onchange = function () { f.kind = k.value; f.pg = 0; redraw(); };
    if (x) x.onclick = doExport;
  }
  function lgCsv(name, head, rows) {
    var cell = function (v) { v = String(v == null ? '' : v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    var text = [head].concat(rows).map(function (r) { return r.map(cell).join(','); }).join('\n') + '\n';
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + text], { type: 'text/csv;charset=utf-8' })); a.download = name + '.csv';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
    toast('Exported ' + rows.length + (rows.length === 1 ? ' line.' : ' lines.'));
  }
  var lgStamp = function () { return new Date().toISOString().slice(0, 10); };
  function pLogNotes(p) {
    lsSet('hub-logs-seen', String(Date.now())); if (OV) decorateNav();   // (1.87.3) opening Notifications clears the Logs label
    var all = K.noteLog().slice().reverse(), only = false, f = { q: '', days: '0', kind: 'all', pg: 0, fq: 0 };
    K.noteLogSync().then(function (l) { if (p.isConnected) { all = l.slice().reverse(); draw(); } });   // (1.79.12) the lines of every device
    K.langFor(['links', 'info', 'cards', 'tasks', 'files', 'home'], function () { if (p.isConnected) draw(); });   // the messages of the other pages, in your language
    var shown = function () {
      var q = f.q.trim().toLowerCase(), since = +f.days ? Date.now() - +f.days * 864e5 : 0;
      return all.filter(function (n) { return (!only || n.b) && (!since || n.ts >= since) && (!q || [n.m, trm(n.m), n.d, n.p, n.s, n.w, n.dev].join(' ').toLowerCase().indexOf(q) >= 0); });
    };
    var draw = function () {
      var full = shown(), day = '', perDay = {};
      full.forEach(function (n) { var d = LOGDAY(n.ts); perDay[d] = (perDay[d] || 0) + 1; });   // (1.80.8) how many each day has, in its heading
      f.pg = Math.min(f.pg, lgPages(full.length) - 1);
      var list = full.slice(f.pg * LOGPAGE, (f.pg + 1) * LOGPAGE);
      var today = LOGDAY(Date.now()), devs = {}, bad = 0;
      all.forEach(function (n) { if (n.dev) devs[n.dev] = 1; if (n.b) bad++; });
      p.innerHTML = tabHead(ICON.bell, tr('Notifications'), tr('Every message the site showed you, from every device you log in from, newest first. The last 30 days are kept.')) +
        lgSum([{ n: all.filter(function (n) { return LOGDAY(n.ts) === today; }).length, t: tr('Today'), ic: ICON.bell, c: '#3b82f6' }, { n: bad, t: bad === 1 ? tr('Problem') : tr('Problems'), ic: ICON.warn, c: bad ? '#ef4444' : '#22c55e', f: 'bad', on: only },
          { n: Object.keys(devs).length || 1, t: Object.keys(devs).length === 1 || !Object.keys(devs).length ? tr('Device') : tr('Devices'), ic: ICON.device, c: '#8b5cf6' }, { n: all.length, t: tr('In 30 Days'), ic: ICON.clock, c: '#64748b' }]) +
        lgBar(f, false, '<div class="ix-seg" role="tablist" aria-label="' + tr('Show') + '"><button type="button" role="tab" data-f="all" aria-selected="' + !only + '">' + tr('All') + '</button><button type="button" role="tab" data-f="bad" aria-selected="' + only + '">' + tr('Problems') + '</button></div>',
          '<button type="button" class="ix-btn" id="ix-lgex">' + tr('Export') + '</button>' +
          '<select id="ix-lgage" aria-label="' + tr('Clear older messages') + '"' + (all.length ? '' : ' disabled') + '><option value="">' + tr('Clear Older Than…') + '</option><option value="1">' + tr('1 Day') + '</option><option value="7">' + tr('7 Days') + '</option><option value="14">' + tr('14 Days') + '</option></select>' +
          '<button type="button" class="ix-btn" id="ix-lgclr"' + (all.length ? '' : ' disabled') + '>' + tr('Clear') + '</button>', [tr('{n} message|{n} messages', { n: full.length })]) +
        (list.length ? '<div class="ix-lg">' + list.map(function (n) {
          var d = LOGDAY(n.ts), head = d !== day ? '<div class="ix-sect">' + esc(d) + ' · ' + perDay[d] + '</div>' : ''; day = d;
          return head + '<div class="ix-lgr" style="--pc:' + K.noteColor(n) + '">' + K.noteTile(n) + '<div class="ix-lgt"><b></b><i class="ix-lgd"></i></div><div class="ix-lgm"><small>' + esc(K.noteP(n.p || n.s || '')) + (n.w ? ' · ' + esc(tr(n.w)) : '') + (n.dev ? ' · ' + esc(n.dev) : '')
          + '</small><small>' + esc(new Date(n.ts).toLocaleString(K.loc, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', second: '2-digit' })) + '</small></div><span class="ix-lgk' + (n.b ? ' bad' : '') + '">' + esc(K.noteLabel(n)) + '</span></div>'; }).join('') + '</div>'
          : '<div class="ix-empty"><b>' + (only ? tr('No Problems') : all.length ? tr('No Matches') : tr('Nothing Yet')) + '</b><p>' + (only ? tr('Nothing has gone wrong on this device.') : all.length ? tr('Try a different search or time.') : tr('Messages appear here as the site shows them.')) + '</p></div>') + lgPager(full.length, f.pg);
      [].forEach.call(p.querySelectorAll('.ix-lgr .ix-lgt b'), function (b, i) { b.textContent = trm(list[i].m); });
      [].forEach.call(p.querySelectorAll('.ix-lgr .ix-lgd'), function (d, i) { if (list[i].d) d.textContent = trm(list[i].d); else d.remove(); });
      p.querySelectorAll('[data-f]').forEach(function (b) { b.onclick = function () { only = b.dataset.f === 'bad'; f.pg = 0; draw(); }; });
      var sb = p.querySelector('[data-lgs="bad"]'); if (sb) sb.onclick = function () { only = !only; f.pg = 0; draw(); };
      lgBind(p, f, draw, function () { lgCsv('notifications-' + lgStamp(), [tr('Time'), tr('Message'), tr('Detail'), tr('Where'), tr('Device')], full.map(function (n) { return [new Date(n.ts).toISOString(), n.m, n.d || '', n.p || n.s || '', n.dev || '']; })); });
      lgPagerOn(p, f, full.length, function (n) { f.pg = n; draw(); p.scrollIntoView({ block: 'start' }); });
      var c = p.querySelector('#ix-lgclr'); if (c) c.onclick = function () { K.noteLogClear(); all = []; draw(); };   // for every device
      var ag = p.querySelector('#ix-lgage'); if (ag) ag.onchange = function () {   // (1.80.8) only the older ones
        if (!ag.value) return; var cut = Date.now() - +ag.value * 864e5, before = all.length;
        K.noteLogClear(cut); all = all.filter(function (n) { return n.ts >= cut; }); toast(before - all.length + (before - all.length === 1 ? ' older message cleared.' : ' older messages cleared.')); draw();
      };
    };
    draw();
  }
  function pLogSign(p) {
    p.innerHTML = spinRow(tr('Reading the activity…'));
    api('activity').then(function (j) {
      if (!j || !j.ok) { p.innerHTML = '<p class="ix-err">' + esc(trm((j && j.error) || 'Could not load.')) + '</p>'; return; }
      var f = { q: '', days: '0', kind: 'all', pg: 0, fq: 0 };
      var shown = function () {
        var q = f.q.trim().toLowerCase(), since = +f.days ? Date.now() / 1000 - +f.days * 86400 : 0, kinds = LGKINDS[f.kind];
        return j.events.filter(function (e) { return (!since || e.t >= since) && (!kinds || kinds.indexOf(e.ev) >= 0) && (!q || [(LOGEV[e.ev] || [e.ev])[0], e.ev, e.x, e.who, e.ip, e.cc].join(' ').toLowerCase().indexOf(q) >= 0); });
      };
      var show = function () {
      var full = shown(); f.pg = Math.min(f.pg, lgPages(full.length) - 1);
      var day = '', perDay = {}, page = full.slice(f.pg * LOGPAGE, (f.pg + 1) * LOGPAGE);
      full.forEach(function (e) { var d = LOGDAY(e.t * 1000); perDay[d] = (perDay[d] || 0) + 1; });
      var rows = page.map(function (e) { var d = LOGDAY(e.t * 1000), head = d !== day ? (day ? '</div>' : '') + '<div class="ix-sect">' + esc(d) + ' · ' + perDay[d] + '</div><div class="ix-checks ix-acl">' : ''; day = d; return head + actRow(e); });
      var cnt = function (list) { return j.events.filter(function (e) { return list.indexOf(e.ev) >= 0; }).length; };
      var sum = lgSum([{ n: cnt(['login']), t: tr('Logins'), ic: ICON.user, c: '#3b82f6', f: 'logins', on: f.kind === 'logins' }, { n: cnt(['failed', 'locked']), t: tr('Wrong Tries'), ic: ICON.warn, c: cnt(['failed', 'locked']) ? '#f59e0b' : '#22c55e', f: 'logins', on: false },
        { n: cnt(LGKINDS.backups), t: tr('Backups'), ic: ICON.box, c: '#f97316', f: 'backups', on: f.kind === 'backups' }, { n: cnt(LGKINDS.settings), t: tr('Changes'), ic: ICON.sliders, c: '#8b5cf6', f: 'settings', on: f.kind === 'settings' }]);
      p.innerHTML = tabHead(ICON.out, tr('Activity'), tr('What was done on your site and who logged in: backups, updates, restores, settings saved, passkeys, encryption and every login. The last 30 days are kept, 100 lines to a page. Who is logged in right now is under Security › Devices.')) +
        sum + lgBar(f, true, '', '<button type="button" class="ix-btn" id="ix-lgex">' + tr('Export') + '</button><button type="button" class="ix-btn" id="ix-actgo"' + (j.events.length ? '' : ' disabled') + '>' + tr('Clear') + '</button>', [tr('{n} line|{n} lines', { n: full.length }), tr('100 per page')]) +
        '<form class="ix-row" id="ix-actclr" autocomplete="off"><input type="password" id="ix-actpw" placeholder="' + tr('Website Password') + '" autocomplete="current-password" aria-label="' + tr('Website Password') + '" hidden style="max-width:240px"></form><p class="ix-err" id="ix-acterr"></p>' +
        (rows.length ? rows.join('') + '</div>' : '<div class="ix-empty"><b>' + (j.events.length ? tr('No Matches') : tr('No Activity Yet')) + '</b><p>' + (j.events.length ? tr('Try a different search, kind or time.') : tr('Logins, backups, updates and changes to settings appear here.')) + '</p></div>') + lgPager(full.length, f.pg);
      var pw = p.querySelector('#ix-actpw'), go = p.querySelector('#ix-actgo'), er = p.querySelector('#ix-acterr');
      go.onclick = function () {   // first press asks for the password; the second clears. One line stays: that it was cleared.
        if (pw.hidden) { pw.hidden = false; pw.focus(); go.textContent = tr('Clear Activity'); return; }
        if (!pw.value) { er.textContent = tr('Type your website password.'); return; }
        go.disabled = true; er.textContent = '';
        api('activity_clear', { password: pw.value }).then(function (r) {
          if (!r.ok) { er.textContent = trm(r.error || 'Could not clear.'); go.disabled = false; return; }
          toast('Activity cleared.'); pLogSign(p);
        }, function () { er.textContent = tr("Can't reach the server."); go.disabled = false; });
      };
      p.querySelector('#ix-actclr').onsubmit = function (e) { e.preventDefault(); go.click(); };
      lgBind(p, f, show, function () { lgCsv('activity-' + lgStamp(), [tr('Time'), tr('What'), tr('Detail'), tr('Browser'), tr('Address'), tr('Country')], full.map(function (e) { return [new Date(e.t * 1000).toISOString(), (LOGEV[e.ev] || [e.ev])[0], e.x || '', e.who || '', e.ip || '', e.cc || '']; })); });
      lgPagerOn(p, f, full.length, function (n) { f.pg = n; show(); });
      [].forEach.call(p.querySelectorAll('[data-lgs]'), function (b) { b.onclick = function () { f.kind = f.kind === b.dataset.lgs ? 'all' : b.dataset.lgs; f.pg = 0; show(); }; });
      };
      show();
    }, function () { p.innerHTML = '<p class="ix-err">' + tr('Can\'t reach the server.') + '</p>'; });
  }
  /* (1.80.8) the same error again and again becomes one line that says how many times ("seen 40 times"), with the time of the latest */
  function lgGroup(lines) {
    var by = {}, order = [];
    lines.forEach(function (ln) {
      var m = /^(\[[^\]]*\]\s*)?(.*)$/.exec(ln), key = m[2];
      if (!by[key]) { by[key] = { n: 0, last: '' }; order.push(key); }
      by[key].n++; by[key].last = m[1] || '';
    });
    return order.slice(-40).map(function (k) { var g = by[k]; return g.last + k + (g.n > 1 ? '   (' + tr('seen {n} time|seen {n} times', { n: g.n }) + ')' : ''); });
  }
  function pLogErr(p) {
    p.innerHTML = spinRow(tr('Looking for PHP error logs…'));
    api('health').then(function (h) {
      if (!h || !h.ok) { p.innerHTML = '<p class="ix-err">' + esc(trm((h && h.error) || 'Could not load.')) + '</p>'; return; }
      var lines = 0, kinds = 0; h.logs.forEach(function (l) { lines += l.lines.length; kinds += lgGroup(l.lines).length; });
      p.innerHTML = tabHead(ICON.warn, tr('PHP Errors'), tr('From your host\'s error_log files, newest last. The same error again and again shows once, with how many times. Clearing them is under Health.')) +
        lgSum([{ n: h.logs.length, t: h.logs.length === 1 ? tr('Log File') : tr('Log Files'), ic: ICON.file, c: '#64748b' }, { n: lines, t: lines === 1 ? tr('Line') : tr('Lines'), ic: ICON.log, c: lines ? '#ef4444' : '#22c55e' }, { n: kinds, t: kinds === 1 ? tr('Different Error') : tr('Different Errors'), ic: ICON.warn, c: kinds ? '#f59e0b' : '#22c55e' }]) +
        (h.logs.length ? h.logs.map(function (l) { return '<div class="ix-log"><div class="ix-logh"><span class="ix-ic" style="--tc:#ef4444" aria-hidden="true">' + svg(ICON.file) + '</span><b>' + esc(l.file) + '</b><small>' + tr('{n} line|{n} lines', { n: l.lines.length }) + '</small></div><pre>' + esc(lgGroup(l.lines).join('\n')) + '</pre></div>'; }).join('') +
            '<div class="ix-row"><button type="button" class="ix-btn" data-go="health/errors">' + svg(ICON.reset) + tr('Clear Them in Health') + '</button></div>'
          : '<div class="ix-empty ix-lgok"><span class="ix-ic" style="--tc:#22c55e" aria-hidden="true">' + svg(ICON.check) + '</span><b>' + tr('No Errors Logged') + '</b><p>' + tr('Nothing has gone wrong that your server wrote down.') + '</p></div>');
      [].forEach.call(p.querySelectorAll('[data-go]'), function (b) { b.onclick = function () { go(b.dataset.go); }; });
    }, function () { p.innerHTML = '<p class="ix-err">' + tr('Can\'t reach the server.') + '</p>'; });
  }
  /* (1.72.0) the site-wide search finds Settings too: [name, where it opens, more words, the section's name] */
  function searchIndex() { return SEARCH.map(function (x) { var s = sectionOf(SUB_OF[x[1].split('/')[0]] || ''); return [x[0], x[1], x[2], s ? tr('Settings') + ' › ' + s[1] : tr('Settings')]; }); }
  K.impl = { settings: go, mount: mount, openBackup: openBackup, textSizes: textSizes, searchIndex: searchIndex, pushOn: pushOn };
})(window.__ixShell);
