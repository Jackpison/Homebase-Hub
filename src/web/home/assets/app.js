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
'use strict';

/** @type {(s: string, r?: ParentNode) => any} */   // (any: the page knows which element each id is)
const $  = (s, r = document) => r.querySelector(s);
/** @type {(s: string, r?: ParentNode) => any[]} */
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc=HUB.esc;   // the shell's HTML escaper (shell.js, loaded first)
const pick = a => a[Math.floor(Math.random() * a.length)];
/* (1.90.0) the site's language (shell.js): tr for the interface, never for what somebody typed; trm for a finished message */
const tr = (text, vars) => HUB.tr(text, vars), trm = HUB.trm, LOC = HUB.loc;
HUB.trDom(document); $$('[data-most]').forEach(e => { e.textContent = tr(e.textContent.trim(), { n:e.dataset.most }); });   // [data-most]: a sentence with a limit in it
if (LOC) document.documentElement.lang = HUB.lang;
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;
let PUB = /** @type {any} */ (window).PUB;      // what visitors see
let ADMIN = null;          // full data while logged in
let CSRF = null;
let editing = false;
/* Saved pictures are stored as "photos/…", "uploads/…" and "icons/…" and live in web/hub/media/home (before 1.29.3: next to this page). Only the address shown changes. */
const media = u => /^(photos|uploads|icons)\//.test(u || '') ? '../hub/media/home/' + u : u;

const DEFAULT_FAVICON = "data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><rect width='100' height='100' rx='26' fill='%23111827'/><circle cx='50' cy='50' r='20' fill='%23A8D8FF'/></svg>";
let lastIcon = PUB.icon;
function setFavicon(icon){
  // Replace the <link> element: some browsers ignore a changed href on the old one.
  const old = $('#favicon');
  const link = document.createElement('link');
  link.id = 'favicon'; link.rel = 'icon'; link.sizes = 'any';
  const ext = (icon.split('.').pop() || '').toLowerCase();
  link.type = icon ? ({ ico:'image/x-icon', png:'image/png', jpg:'image/jpeg', gif:'image/gif', webp:'image/webp' }[ext] || '') : (/** @type {any} */ (window).LOGO_FAVICON ? '' : 'image/svg+xml');
  link.href = icon ? media(icon) + '?v=' + Date.now() : (/** @type {any} */ (window).LOGO_FAVICON || DEFAULT_FAVICON);
  old.replaceWith(link);
}
function applyPageMeta(src){
  document.title = src.title || 'Home';
  if (src.icon !== lastIcon){ setFavicon(src.icon); lastIcon = src.icon; }
  document.documentElement.style.setProperty('--dim', src.bg.dim);
}

/* ======================================================================
   BACKGROUND
   Photos live on your own server (photos/), so they load fast.
   The next background is preloaded, so the refresh button is instant.
   ====================================================================== */
/* Held upright, a phone shows only the middle slice of a landscape photo, so it gets the phone-shaped copy ("name-p.jpg", about half
   the bytes, same picture). Landscape screens and photos without a copy use the full photo. Turning the phone swaps the file. */
const portraitMQ = matchMedia('(max-aspect-ratio: 3/4)');
const bgSrc = item => media(item.p && portraitMQ.matches ? item.url.replace(/\.(jpe?g|png|webp)$/i, '-p.jpg') : item.url);
portraitMQ.addEventListener?.('change', () => document.querySelectorAll('#bg > img[data-p]').forEach((/** @type {HTMLImageElement} */ n) => { n.src = bgSrc({ url:n.dataset.u, p:1 }); }));

/* ---------- animated designs (1.74.0) ----------
   A design is drawn live in the browser (designs/<id>.js, with its small .css, loaded only when it is on screen). Computers only for the heavy
   ones; Reduce Motion keeps to the designs that can stand still; a phone gets a lower pixel ratio. */
const isPhone = () => matchMedia('(pointer: coarse), (max-width: 699px), (max-height: 699px)').matches;   // (1.86.17) one media query: no layout read while loading
const designOk = i => i.type !== 'design' || !(DESIGNS.failed.has(i.design.id) || (i.design.desktop && isPhone()) || (i.design.gpu === 'webgpu' && !(/** @type {any} */ (navigator).gpu)) || (REDUCED && !i.design.still));
const DESIGNS = {
  files: {},   // id -> the promise of its files
  failed: new Set(),   // designs this computer could not draw: not picked again until the page is opened anew
  need(id){
    return this.files[id] ||= new Promise((res, rej) => {
      const css = document.createElement('link'); css.rel = 'stylesheet'; css.href = `designs/${id}.css?v=${PUB.bg.dv || 0}`; css.onerror = () => {}; document.head.appendChild(css);
      const js = document.createElement('script'); js.src = `designs/${id}.js?v=${PUB.bg.dv || 0}`;
      js.onload = () => (/** @type {any} */ (window).HubDesigns?.[id] ? res(true) : rej(new Error('design')));
      js.onerror = () => { delete this.files[id]; rej(new Error('design')); };
      document.head.appendChild(js);
    });
  },
  async load(item){
    const d = item.design; await this.need(d.id);
    const node = /** @type {any} */ (document.createElement('div')); node.className = 'design'; node.setAttribute('aria-hidden', 'true');
    const props = { ...d.props }; if (d.dpr) props.dpr = isPhone() ? 1.5 : 2;
    // the browser has WebGPU but the graphics of this computer cannot run it: the design says so a moment after it starts, and the next background takes over (it used to stay empty)
    props.onError = () => { this.failed.add(d.id); if (BG.cur === item.url) BG.next(); };
    node._start = () => {
      try {
        node._run = /** @type {any} */ (window).HubDesigns[d.id].start(node, props);
        if (REDUCED && d.still) setTimeout(() => node._run?.update({ paused:true }), 1500);   // one still picture
      } catch { node.remove(); }
    };
    node._stop = () => { try { node._run?.destroy(); } catch {} node._run = null; };
    return node;
  },
};

const BG = {
  el: $('#bg'),
  token: 0,
  timer: 0,
  nextUp: null,          // { item, node } preloaded and ready
  preloading: null,      // { item, promise } the next one, still on its way
  stepping: false,       // the refresh button is working: another press does not start over
  cur: '',               // the address on screen

  credit(text, link){
    const a = $('#creditText');
    a.textContent = text === 'Your upload' || text === 'From React Bits' ? tr(text) : text || '';
    if (link) a.href = link; else a.removeAttribute('href');
  },
  busy(on){ $('#nextBg').classList.toggle('spin', on); },
  /* the refresh button reacts at once: the picture on screen dims a little while the next one arrives */
  wait(on){ this.busy(on); this.el.classList.toggle('wait', on); },

  load(item, wait = 20000){
    if (item.type === 'design') return DESIGNS.load(item);
    return new Promise((res, rej) => {
      // a video with a still picture: the picture shows at once, and stays where the video can't play (AV1 on an older browser, data saver, Reduce Motion)
      if (item.type === 'video' && item.poster){
        const v = document.createElement('video');
        const still = () => { const img = new Image(); img.alt = ''; img.onload = () => res(img); img.onerror = () => rej(new Error('load')); img.src = media(item.poster); };
        if (/** @type {any} */ (navigator).connection?.saveData || REDUCED || (/\.mp4$/i.test(item.url) && !v.canPlayType('video/mp4; codecs="av01.0.08M.08"'))) return still();
        Object.assign(v, { muted:true, loop:true, autoplay:true, playsInline:true, preload:'auto', poster:media(item.poster) });
        v.setAttribute('muted', ''); v.setAttribute('playsinline', '');
        v.onerror = () => { v.remove(); const cur = this.el.lastElementChild; if (cur === v) this.show({ ...item, type:'image', url:item.poster }, { count:false }); };
        const pre = new Image(); pre.onload = pre.onerror = () => res(v); pre.src = v.poster;   // ready as soon as its still picture is
        v.src = media(item.url);
        return;
      }
      if (item.type === 'video'){
        const v = document.createElement('video');
        Object.assign(v, { muted:true, loop:true, autoplay:true, playsInline:true, preload:'auto' });
        v.setAttribute('muted', ''); v.setAttribute('playsinline', '');
        const t = setTimeout(() => rej(new Error('timeout')), wait);
        v.oncanplay = () => { clearTimeout(t); v.oncanplay = null; res(v); };
        v.onerror = () => { clearTimeout(t); rej(new Error('load')); };
        v.src = media(item.url);
        return;
      }
      const img = new Image();
      img.alt = ''; img.decoding = 'async';
      if (item.p){ img.dataset.u = item.url; img.dataset.p = '1'; }
      const t = setTimeout(() => rej(new Error('timeout')), wait);
      img.onload = () => { clearTimeout(t); (img.decode ? img.decode().catch(() => {}) : Promise.resolve()).then(() => res(img)); };
      img.onerror = () => { clearTimeout(t); rej(new Error('load')); };
      img.src = bgSrc(item);
    });
  },

  swap(node, item){
    const old = [...this.el.children];
    if (node.tagName === 'IMG' && motionOn()) node.classList.add('kb');
    this.el.appendChild(node);
    if (node._start) node._start();
    if (node.tagName === 'VIDEO') node.play().catch(() => {});
    requestAnimationFrame(() => requestAnimationFrame(() => {
      node.classList.add('on');
      old.forEach(n => n.classList.remove('on'));
      setTimeout(() => old.forEach(n => { n.remove(); if (n._stop) n._stop(); }), 1800);
    }));
    this.credit(item.credit, item.link);
    this.cur = item.url;
    remember(item.url);
  },

  /** Pick a random item: uploads by chance, then videos by chance, otherwise a photo (source first, then photo).
      Backgrounds this browser showed lately are skipped; when all of a kind were shown, the one shown longest ago comes back. */
  pick(exclude = []){
    const seen = seenTags(), last = lastBg(); if (last) seen.push(bgTag(last));
    const fresh = list => {
      const pool = list.filter(i => !exclude.includes(i.url)); const l = pool.length ? pool : list;
      const f = l.filter(i => !seen.includes(bgTag(i.url)));
      if (f.length) return f;
      const rank = i => seen.lastIndexOf(bgTag(i.url)), oldest = Math.min(...l.map(rank));
      return l.filter(i => rank(i) === oldest);
    };
    const saveData = /** @type {any} */ (navigator).connection?.saveData;
    const all = PUB.bg.photos || [];
    const videos = saveData ? [] : all.filter(i => i.type === 'video');
    const images = all.filter(i => i.type !== 'video');
    const ups = (PUB.uploads || []).filter(u => !(saveData && u.type === 'video'));

    if (PUB.bg.theme === 'mix'){   // (1.74.1) Mix Everything: your own backgrounds, the designs and the online photos take turns, each kind in turn
      const mine = (PUB.bg.own || []).filter(i => !(saveData && i.type === 'video' && !i.poster) && designOk(i));
      const kinds = [mine, images, videos].filter(l => l.length);
      return kinds.length ? pick(fresh(pick(kinds))) : null;
    }
    if (PUB.bg.theme && PUB.bg.theme !== 'online'){   // a theme (Starter or your own): its backgrounds take turns
      const mine = (PUB.bg.own || []).filter(i => !(saveData && i.type === 'video' && !i.poster) && designOk(i));
      return mine.length ? pick(fresh(mine)) : null;
    }
    if (ups.length && (Math.random() < PUB.bg.uploadChance || (!images.length && !videos.length))) return pick(fresh(ups));
    if (videos.length && (Math.random() < PUB.bg.videoChance || !images.length)) return pick(fresh(videos));
    if (images.length){
      const bySrc = {};
      fresh(images).forEach(i => (bySrc[i.src] ||= []).push(i));
      return pick(bySrc[pick(Object.keys(bySrc))]);
    }
    return ups.length ? pick(fresh(ups)) : null;
  },

  async show(item, { count = true, wait = 20000 } = {}){
    if (!item) return false;
    const my = ++this.token;
    let node;
    if (this.nextUp && this.nextUp.item.url === item.url){ node = this.nextUp.node; this.nextUp = null; }
    else {
      if (!this.stepping) this.busy(true);
      try { node = await this.load(item, wait); }
      catch { if (!this.stepping) this.busy(false); return false; }
    }
    if (my !== this.token) return false;
    if (!this.stepping) this.busy(false);
    this.swap(node, item);
    if (count) this.seen(item);
    this.preloadNext(item);
    return true;
  },

  /** Tell the server this photo was shown. After a few views it's replaced with a new one. */
  seen(item){
    if (!item.url.startsWith('photos/')) return;
    fetch('api.php?action=seen', { method:'POST', headers:{ 'Content-Type':'application/json' }, body:JSON.stringify({ url:item.url }), keepalive:true, credentials:'same-origin' })
      .then(r => r.json()).then(r => {
        if (!r.removed) return;
        PUB.bg.photos = (PUB.bg.photos || []).filter(p => p.url !== item.url);
        if (this.nextUp?.item.url === item.url) this.nextUp = null;
        setTimeout(() => this.refill(false), 3000);   // fetch a replacement in the background
      }).catch(() => {});
  },

  /* The next background is fetched soon after one appears (a video: its still picture first), so the refresh button
     usually swaps at once. */
  preloadNext(current){
    this.nextUp = null; this.preloading = null;
    if (/** @type {any} */ (navigator).connection?.saveData) return;   // data saver: the next photo is fetched only when asked for
    const item = this.pick([current.url]);
    if (!item || item.url === current.url) return;
    // (1.71.0) on a phone a next background that is a video is fetched only when asked for (a whole video on mobile data), and a
    // photo waits 3 seconds after the page is ready, so it never slows down the start
    const phone = matchMedia('(pointer: coarse)').matches;
    if (phone && item.type === 'video') return;
    const go = () => {
      if (this.cur !== current.url || !designOk(item)) return;   // something else is on screen by now, or this design failed since it was picked
      const p = this.load(item);
      this.preloading = { item, promise:p };
      p.then(node => { if (this.preloading?.promise !== p) return; this.preloading = null; if (this.cur !== item.url) this.nextUp = { item, node }; })
       .catch(() => { if (this.preloading?.promise === p) this.preloading = null; });
    };
    // (1.67.1) once the page has finished loading and the browser is idle, so the next photo never competes with the first one
    const idle = () => setTimeout(() => (window.requestIdleCallback ? requestIdleCallback(go, { timeout: 4000 }) : go()), phone ? 3000 : 600);
    if (document.readyState === 'complete') idle(); else addEventListener('load', idle, { once: true });
  },

  /* The refresh button (and the timer): the ready one at once; the one on its way if it arrives within 6 seconds; otherwise
     two other backgrounds, 6 seconds each. Pressing again while it works does nothing (it never starts over). */
  async next(){
    if (this.stepping) return;
    this.stepping = true; this.wait(true);
    try {
      if (this.nextUp){ const { item } = this.nextUp; if (await this.show(item)) return; }
      if (this.preloading){
        const { item, promise } = this.preloading;
        const node = await Promise.race([promise, new Promise(r => setTimeout(() => r(null), 6000))]).catch(() => null);
        if (node && node.isConnected === false){
          this.token++; this.nextUp = null; this.preloading = null;
          this.swap(node, item); this.seen(item); this.preloadNext(item);
          return;
        }
      }
      const tried = [this.cur];
      for (let i = 0; i < 2; i++){   // at most 6 + 2 x 6 = 18 seconds before the button is free again
        const item = this.pick(tried); if (!item) break; tried.push(item.url);
        if (await this.show(item, { wait:6000 })) return;
      }
    } finally { this.stepping = false; this.wait(false); }
  },

  /** Ask the server to download more photos in the background. Visitors never wait for this. */
  refillRunning: false,
  async refill(showIfEmpty){
    if (this.refillRunning) return;
    this.refillRunning = true;
    try {
      const r = await fetch('api.php?action=refill', { credentials:'same-origin' }).then(r => r.json());
      if (r.added?.length){
        PUB.bg.photos = [...(PUB.bg.photos || []), ...r.added];
        if (showIfEmpty && !this.el.children.length) this.show(r.added[0]);
      }
    } catch {}
    this.refillRunning = false;
  },

  start(){
    const force = new URLSearchParams(location.search).get('bg');
    let first = PUB.first;
    if (force === 'upload' && PUB.uploads.length) first = pick(PUB.uploads);
    else if (force && (PUB.bg.photos || []).some(p => p.src === force)) first = pick(PUB.bg.photos.filter(p => p.src === force));
    if (first && !designOk(first)) first = this.pick();   // (1.74.0) the server chose a design this device cannot run (a computers-only one on a phone)
    if (first) this.show(first);
    if (PUB.bg.refill) setTimeout(() => this.refill(!first), first ? 4000 : 0);
    this.schedule();
  },

  schedule(){
    clearInterval(this.timer);
    const min = PUB.bg.rotate | 0;
    if (min > 0) this.timer = setInterval(() => { if (!document.hidden) this.next(); }, min * 60000);
  },
};
// videos pause while the tab is hidden, so they don't use battery in the background
document.addEventListener('visibilitychange', () => document.querySelectorAll('#bg video').forEach((/** @type {HTMLVideoElement} */ v) => { if (document.hidden) v.pause(); else v.play().catch(() => {}); }));
function motionOn(){ return (editing && ADMIN ? ADMIN.bg.motion : PUB.bg.motion) && !REDUCED; }
const BG_REMEMBER = 30;   // the same as BG_REMEMBER in lib.php
/** A short tag for a background's address (FNV-1a, 32 bits, hex); bg_tag() in lib.php gives the same. */
function bgTag(url){ let h = 0x811c9dc5; for (const b of new TextEncoder().encode(url)) { h ^= b; h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16); }
function seenTags(){ const m = document.cookie.match(/(?:^|; )hl_seen=([^;]*)/); return m ? m[1].split('.').filter(t => /^[0-9a-f]{1,8}$/.test(t)).slice(-BG_REMEMBER) : []; }
function remember(url){
  const t = bgTag(url), s = seenTags().filter(x => x !== t); s.push(t);
  document.cookie = 'hl_seen=' + s.slice(-BG_REMEMBER).join('.') + ';path=/;max-age=2592000;samesite=lax';
  document.cookie = 'hl_last=' + encodeURIComponent(url) + ';path=/;max-age=2592000;samesite=lax';
}
function lastBg(){ const m = document.cookie.match(/(?:^|; )hl_last=([^;]*)/); return m ? decodeURIComponent(m[1]) : ''; }

/* ======================================================================
   TOAST
   ====================================================================== */
function toast(msg, err = false){ if (window.HUB) HUB.toast(msg, err); }   // the site's one message box (shell.js)

/* ======================================================================
   API
   ====================================================================== */
/* (1.86.20) why a request failed: the server's own message, else what its answer means (the shell's, the same on every page) */
const why = (status, error) => window.HUB && HUB.failWhy ? HUB.failWhy(status, error) : (error || `The server answered ${status}.`);
async function api(action, body, form = false, keepalive = false){
  /** @type {any} */
  const o = { method: body !== undefined ? 'POST' : 'GET', credentials:'same-origin', headers:{}, keepalive };
  if (CSRF) o.headers['X-CSRF-Token'] = CSRF;
  if (body !== undefined){
    if (form) o.body = body;
    else { o.headers['Content-Type'] = 'application/json'; o.body = JSON.stringify(body); }
  }
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), form ? 120000 : 45000);
  o.signal = ctl.signal;
  let r;
  try { r = await (window.HUB ? HUB.fetch('api.php?action=' + action, o) : fetch('api.php?action=' + action, o)); }
  catch { throw new Error('Couldn\'t reach your server. Check your connection and try again.'); }
  finally { clearTimeout(timer); }
  let j, odd = false; try { j = await r.json(); } catch { j = {}; odd = true; }
  if (!r.ok || j.error || odd){
    if (r.status === 401 && editing){ exitEdit(true); }
    throw Object.assign(new Error(why(r.status, j.error)), { status:r.status, data:j });
  }
  return j;
}
async function withBusy(btn, fn){
  btn?.classList.add('busy');
  try { return await fn(); } finally { btn?.classList.remove('busy'); }
}

/* ======================================================================
   SHEETS (dialogs)
   ====================================================================== */
function openSheet(id){ const d = $('#' + id); if (!d.open) d.showModal(); return d; }
function closeSheet(id){ const d = $('#' + id); if (d.open) d.close(); }
document.addEventListener('click', e => {
  const c = /** @type {Element} */ (e.target).closest('[data-close]'); if (c) c.closest('dialog').close();
  const o = /** @type {HTMLElement | null} */ (/** @type {Element} */ (e.target).closest('[data-open]')); if (o) openSheetFor(o.dataset.open);
});
$$('dialog.sheet').forEach(d => d.addEventListener('click', e => { if (e.target === d) d.close(); }));

function confirmBox(title, text, yes = 'Delete'){
  return new Promise(res => {
    const d = $('#confirmSheet');
    $('#confirmTitle').textContent = tr(title); $('#confirmText').textContent = trm(text); $('#confirmYes').textContent = tr(yes);
    d.returnValue = '';
    d.addEventListener('close', () => res(d.returnValue === 'yes'), { once:true });
    d.showModal();
  });
}

function seg(el, value){
  $$('button', el).forEach(b => b.setAttribute('aria-checked', String(b.dataset.v === String(value))));
}
$$('.seg').forEach(el => el.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || b.disabled) return;
  seg(el, b.dataset.v); el.dispatchEvent(new CustomEvent('change', { detail:b.dataset.v }));
}));

/* ======================================================================
   AUTH / EDIT MODE
   ====================================================================== */
let editOpening = false;
/* One login for the whole site: if you are not logged in, the site's Welcome box opens (same password, same two-step code). */
$('#editBtn').addEventListener('click', async () => {
  if (editOpening) return;
  editOpening = true;
  const btn = $('#editBtn');
  btn.classList.add('busy'); btn.textContent = tr('Opening…');
  try {
    let s = await api('state');
    if (!s.admin){
      if (!window.HUB) throw new Error('The site login is not available. Reload the page.');
      btn.classList.remove('busy'); btn.textContent = tr('Edit');
      await HUB.login();
      s = await api('state');
    }
    CSRF = s.csrf; await enterEdit();
  } catch (e){ if (e && e.message) toast(e.message, true); }
  finally { editOpening = false; btn.classList.remove('busy'); btn.textContent = tr('Edit'); }
});

async function enterEdit(){
  try {
    ADMIN = await api('admin_data');
    editing = true;
    document.body.classList.add('editing');
    $('#toolbar').hidden = false;
    if (JSON.stringify(ADMIN.widgets) !== JSON.stringify(WCFG)) setWidgets(ADMIN.widgets);   // just logged in: the widgets appear
  } catch (e){ toast(e.message, true); }
}
function exitEdit(loggedOut = false){
  editing = false;
  document.body.classList.remove('editing');
  $('#toolbar').hidden = true;
  $$('dialog[open]').forEach(d => d.close());
  if (loggedOut){ CSRF = null; ADMIN = null; setWidgets(null); toast('You were logged out. Log in again to keep editing.', true); }
}
$('#doneBtn').addEventListener('click', () => exitEdit());

/** Save the whole site and refresh local copies. */
async function saveAll(msg = 'Saved'){
  const r = await api('save', stripAdmin(ADMIN));
  ADMIN = r.site; PUB = { ...r.public, first:null };
  applyPageMeta(ADMIN);
  if (JSON.stringify(ADMIN.widgets) !== JSON.stringify(WCFG)) setWidgets(ADMIN.widgets);
  if (msg) toast(msg);
  return r;
}
function stripAdmin(a){
  const { uploadsAdmin, sourceInfo, keyInfo, poolStats, limits, starterInfo, ...rest } = a;
  return rest;
}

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
/* ======================================================================
   BACKGROUND SHEET
   ====================================================================== */
let bgDraft = null;
/* The Background sheet's tabs: Main, Animated, Sources, Uploads. The sheet opens on the tab you used last. */
let bgTab = 'main';
function showBgTab(/** @type {string} */ id, /** @type {boolean} */ focus){
  bgTab = id;
  document.querySelectorAll('#bgSheet [data-bgt]').forEach(el => { const b = /** @type {HTMLElement} */ (el), on = b.dataset.bgt === id; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; if (on && focus) b.focus(); });
  document.querySelectorAll('#bgSheet .bgp').forEach(el => { /** @type {HTMLElement} */ (el).hidden = el.id !== 'bgp-' + id; });
  const sb = document.querySelector('#bgSheet .sb'); if (sb) sb.scrollTop = 0;
}
$('#bgSheet .bgtabs').addEventListener('click', e => { const b = /** @type {HTMLElement | null} */ (/** @type {Element} */ (e.target).closest('[data-bgt]')); if (b) showBgTab(b.dataset.bgt || 'main', false); });
$('#bgSheet .bgtabs').addEventListener('keydown', e => {
  const ids = [...document.querySelectorAll('#bgSheet [data-bgt]')].map(b => /** @type {HTMLElement} */ (b).dataset.bgt || ''), i = ids.indexOf(bgTab);
  const k = /** @type {KeyboardEvent} */ (e).key;
  const to = k === 'ArrowRight' ? (i + 1) % ids.length : k === 'ArrowLeft' ? (i + ids.length - 1) % ids.length : k === 'Home' ? 0 : k === 'End' ? ids.length - 1 : -1;
  if (to < 0) return; e.preventDefault(); showBgTab(ids[to], true);
});
/* (1.83.3) tabs you switched off (Main > Tabs) are not shown; Main stays */
function renderBgTabs(){
  const off = /** @type {string[]} */ (bgDraft && bgDraft.tabsOff || []);
  document.querySelectorAll('#bgSheet [data-bgt]').forEach(el => { const b = /** @type {HTMLElement} */ (el); b.hidden = off.includes(b.dataset.bgt || ''); });
  document.querySelectorAll('#bgTabSwitches [data-tab]').forEach(el => { const c = /** @type {HTMLInputElement} */ (el); c.checked = !off.includes(c.dataset.tab || ''); });
  if (off.includes(bgTab)) showBgTab('main', false);
}
$('#bgTabSwitches').addEventListener('change', e => {
  const c = /** @type {HTMLInputElement | null} */ (/** @type {Element} */ (e.target).closest('input[data-tab]')); if (!c || !bgDraft) return;
  const off = new Set(bgDraft.tabsOff || []); if (c.checked) off.delete(c.dataset.tab); else off.add(c.dataset.tab);
  bgDraft.tabsOff = ['animated', 'sources', 'uploads'].filter(t => off.has(t));
  if (off.has('animated') && bgDraft.theme === 'designs') bgDraft.theme = 'online';
  renderBgTabs(); renderThemes();
});
function openBg(){
  bgDraft = structuredClone(ADMIN.bg); showBgTab(bgTab, false);
  bgDraft.custom = bgDraft.custom || [];
  customDirty = false;
  renderDesigns(); renderThemes(); renderSources(); renderKeys(); renderCustom(); renderBgTabs();
  $('#bgQuery').value = bgDraft.query;
  $('#bgVideo').value = Math.round(bgDraft.videoChance * 100);
  $('#videoVal').textContent = $('#bgVideo').value + '%';
  $('#bgChance').value = Math.round(bgDraft.uploadChance * 100);
  $('#chanceVal').textContent = $('#bgChance').value + '%';
  $('#bgDim').value = Math.round(bgDraft.dim * 100);
  $('#dimVal').textContent = $('#bgDim').value + '%';
  $('#bgMotion').checked = bgDraft.motion;
  seg($('#bgRotate'), bgDraft.rotate);
  renderThumbs(ADMIN.uploadsAdmin || []);
  openSheet('bgSheet');
}
/* Theme picker (1.82.8): a big preview of the theme in use, and one row of round chips to switch. Edit, Export and Remove show under the preview for the chosen theme. */
function renderThemes(){
  const st = ADMIN.starterInfo || [], on = bgDraft.theme || 'online', off = !!bgDraft.starterOff;
  const thumb = i => `<img src="${esc(media(i.poster || i.url))}" alt="" loading="lazy">`;
  const chip = id => `<span class="dz-chip" style="--dzg:${esc(dzGrad(id))}"></span>`;
  const vids = st.filter(i => i.type === 'video').length, pics = st.length - vids;
  const what = [vids ? tr('{n} video|{n} videos', { n:vids }) : '', pics ? tr('{n} photo|{n} photos', { n:pics }) : ''].filter(Boolean).join(', ');
  const dids = (bgDraft.tabsOff || []).includes('animated') ? [] : Object.keys(ADMIN.designsInfo || {}).filter(id => !dzDraft(id).removed);   // (1.83.3)
  const list = [];   // { id, name, about, pics: [html], pick, acts, dim }
  list.push({ id:'mix', short:tr('Mix'), name:tr('Mix Everything'), about:tr('A bit of everything, in turn'), pics:[...st.slice(0, 2).map(thumb), ...dids.slice(0, 3).map(chip)], pick:'data-t="use-mix"' });
  if (dids.length) list.push({ id:'designs', short:tr('Designs'), name:tr('Animated Designs'), about:tr('{a} of {b} drawn live. Choose them in the Animated tab.', { a:dids.filter(id => dzDraft(id).on).length, b:dids.length }), pics:dids.slice(0, 5).map(chip), pick:'data-t="use-designs"' });
  if (off) list.push({ id:'starter-off', name:tr('Starter'), about:tr('Removed. It comes with the app, so you can bring it back.'), pics:[], dim:true, pick:'data-t="back"', acts:`<button type="button" class="btn small primary" data-t="back">${tr('Bring Back Starter')}</button>` });
  else list.push({ id:'starter', name:tr('Starter'), about:esc(what || tr('Comes with the app')) + (st[0]?.type === 'video' ? ' · ' + esc(tr('{name} first', { name:st[0].credit })) : ''), pics:st.map(thumb), pick:'data-t="use-starter"', acts:`<button type="button" class="btn small danger" data-t="remove">${tr('Remove Starter')}</button>` });
  list.push({ id:'online', short:tr('Online'), name:tr('Online Photos'), about:tr('New photos from the sources you set up in the Sources tab.'), pics:[], ph:tr('Always new'), pick:'data-t="use-online"' });
  (bgDraft.themes || []).forEach(t => {
    const ups = (ADMIN.uploadsAdmin || []).filter(u => t.items.includes(u.url));
    const dz = t.items.filter(u => u.startsWith('design:') && dzInfo()[u.slice(7)]), n = ups.length + dz.length;
    const pics = ups.length ? ups.map(u => u.type === 'video' ? `<video src="${esc(media(u.url))}#t=0.5" muted preload="metadata"></video>` : `<img src="${esc(media(u.url))}" alt="" loading="lazy">`) : dz.map(u => chip(u.slice(7)));
    list.push({ id:'t:' + t.id, name:esc(t.name), about:tr('{n} background · yours|{n} backgrounds · yours', { n }), pics, ph:tr('No backgrounds yet'), pick:n ? `data-t="use" data-id="${t.id}"` : `data-t="edit" data-id="${t.id}"`,
      acts:`<button type="button" class="btn small" data-t="edit" data-id="${t.id}">${tr('Edit')}</button><button type="button" class="btn small" data-t="export" data-id="${t.id}"${ups.length ? '' : ' disabled'}>${tr('Export')}</button>` });
  });
  const cur = list.find(x => x.id === on) || list.find(x => x.id === 'online');
  const k = cur.pics.length >= 5 ? 5 : Math.min(cur.pics.length, 3);
  const face = x => x.pics.length ? x.pics[0] : '<span class="theme-blank"></span>';
  $('#themeRows').innerHTML = `<div class="theme-big" data-theme-now="${esc(cur.id)}"><div class="theme-mos" data-n="${k}">${cur.pics.length ? cur.pics.slice(0, k).join('') : `<span class="theme-ph">${esc(cur.ph || tr('No pictures'))}</span>`}</div>
      <div class="theme-cap"><b>${cur.name}</b><small>${cur.about}</small></div></div>
    <div class="theme-chips" role="group" aria-label="${tr('Themes')}">${list.map(x => `<button type="button" class="theme${x.id === on ? ' on' : ''}${x.dim ? ' dim' : ''}" data-theme="${esc(x.id)}" ${x.pick} aria-pressed="${x.id === on}" aria-label="${esc(x.name.replace(/&[a-z#0-9]+;/g, ''))}"><span class="theme-face">${face(x)}</span><span class="theme-nm">${x.short || x.name}</span></button>`).join('')}
      ${(bgDraft.themes || []).length < 8 ? `<button type="button" class="theme new" data-t="new" aria-label="${tr('New Theme')}"><span class="theme-face"><span class="theme-plus">+</span></span><span class="theme-nm">${tr('New##home')}</span></button>` : ''}</div>
    <div class="theme-acts">${cur.acts || ''}<button type="button" class="btn small" data-t="import">${tr('Import a Theme File')}</button></div>`;
}
$('#themeRows').addEventListener('click', e => {
  const b = e.target.closest('[data-t]'); if (!b) return;
  const t = b.dataset.t;
  if (t === 'use-starter') bgDraft.theme = 'starter';
  else if (t === 'use-designs') bgDraft.theme = 'designs';
  else if (t === 'use-mix') bgDraft.theme = 'mix';
  else if (t === 'use-online') bgDraft.theme = 'online';
  else if (t === 'remove'){ bgDraft.starterOff = true; bgDraft.theme = 'online'; }
  else if (t === 'back'){ bgDraft.starterOff = false; bgDraft.theme = 'starter'; }
  else if (t === 'use') bgDraft.theme = 't:' + b.dataset.id;
  else if (t === 'new') return openTheme(null);
  else if (t === 'edit') return openTheme(b.dataset.id);
  else if (t === 'import') return $('#themeFile').click();
  else if (t === 'export') return withBusy(b, () => exportTheme(bgDraft.themes.find(x => x.id === b.dataset.id)));
  renderThemes();
});

/* ---------- Animated Designs (1.74.0): the list in Background, Preview, and each design's options ---------- */
const dzInfo = () => ADMIN.designsInfo || {};
const dzDraft = id => { if (!bgDraft.designs || Array.isArray(bgDraft.designs)) bgDraft.designs = {}; return (bgDraft.designs[id] ||= { on:true, opts:{} }); };   // an empty list arrives from PHP as [], which cannot carry named entries
const dzProps = id => ({ ...dzInfo()[id].defaults, ...dzDraft(id).opts });
const dzColors = id => {
  const p = dzProps(id), out = [];
  dzInfo()[id].options.forEach(o => { if (o.type === 'color') out.push(p[o.k]); else if (o.type === 'colors') out.push(...(p[o.k] || [])); });
  ['horizonColor', 'waveColor', 'color', 'color1', 'color2', 'color3'].forEach(k => { if (typeof p[k] === 'string' && !out.includes(p[k])) out.push(p[k]); });
  return out.filter(c => /^#[0-9a-f]{6}$/i.test(c)).slice(0, 3);
};
const dzGrad = id => { const c = dzColors(id); while (c.length < 2) c.push('#14141c'); return `linear-gradient(135deg,#0b0b12 0%,${c[0]} 50%,${c[1]} 100%)`; };
function dzItem(id){
  const d = dzInfo()[id];
  return { url:'design:' + id, type:'design', credit:'From React Bits', link:d.link, src:'design', design:{ id, props:dzProps(id), desktop:d.desktop, gpu:d.gpu, still:d.still, dpr:d.dpr } };
}
function dzShow(id){ BG.nextUp = null; BG.preloading = null; BG.show(dzItem(id), { count:false }); }
const dzIds = () => Object.keys(dzInfo()).filter(id => !dzDraft(id).removed);   // (1.83.3) removed designs are out of the list
function renderDesigns(){
  const ids = dzIds(), gone = Object.keys(dzInfo()).length - ids.length;
  $('#designRows').innerHTML = ids.map(id => {
    const d = dzInfo()[id], here = designOk({ type:'design', design:d }), st = dzDraft(id);
    return `<div class="dz${here ? '' : ' nope'}" data-id="${id}"><span class="dz-sw" aria-hidden="true" style="--dzg:${esc(dzGrad(id))}"></span>
      <div class="dz-b"><b>${esc(d.name)}${d.desktop ? ` <span class="pill soft">${tr('Computers Only')}</span>` : ''}${BG.cur === 'design:' + id ? ` <span class="pill">${tr('On Screen')}</span>` : ''}</b><small>${esc(tr(d.about))}${here ? '' : ' ' + tr('Not available on this device.')}</small></div>
      <label class="dz-on"><input type="checkbox" class="switch" data-z="on"${st.on ? ' checked' : ''} aria-label="${esc(tr('Include {name} in Animated Designs', { name:d.name }))}"></label>
      <div class="dz-a"><button type="button" class="btn small" data-z="preview"${here ? '' : ' disabled'}>${tr('Preview')}</button><button type="button" class="btn small" data-z="opts">${tr('Options')}</button><button type="button" class="btn small ghost" data-z="rm" aria-label="${esc(tr('Remove {name}', { name:d.name }))}">${tr('Remove')}</button></div></div>`;
  }).join('') + (gone ? `<div class="dz-gone"><span>${tr('{n} removed', { n:gone })}</span><button type="button" class="btn small" data-z="restore">${tr('Restore All')}</button></div>` : '');
}
let dzEdit = '', dzTimer = 0;
function drawDesignOpts(){
  const id = dzEdit, d = dzInfo()[id], p = dzProps(id);
  $('#designTitle').textContent = d.name;
  $('#designOpts').innerHTML = d.options.map(o => {
    if (o.type === 'color') return `<label class="field"><span>${esc(tr(o.label))}</span><input type="color" data-o="${o.k}" value="${esc(p[o.k])}"></label>`;
    if (o.type === 'colors'){
      const l = p[o.k] || [];
      return `<div class="field"><span>${esc(tr(o.label))}</span><div class="dz-cols">${l.map((c, i) => `<input type="color" data-o="${o.k}" data-i="${i}" value="${esc(c)}" aria-label="${esc(tr(o.label))} ${i + 1}">`).join('')}
        ${l.length < o.max ? `<button type="button" class="btn small" data-oa="${o.k}">${tr('Add Color')}</button>` : ''}${l.length > 1 ? `<button type="button" class="btn small" data-or="${o.k}">${tr('Remove Last')}</button>` : ''}</div></div>`;
    }
    if (o.type === 'range') return `<label class="field"><span>${esc(tr(o.label))} <b data-v="${o.k}">${+p[o.k]}</b></span><input type="range" data-o="${o.k}" min="${o.min}" max="${o.max}" step="${o.step}" value="${+p[o.k]}"></label>`;
    return `<div class="field"><span>${esc(tr(o.label))}</span><div class="seg" role="radiogroup" aria-label="${esc(tr(o.label))}">${o.choices.map(c => `<button type="button" role="radio" data-oc="${o.k}" data-v="${esc(c)}" aria-checked="${p[o.k] === c}">${esc((w => w[0].toUpperCase() + w.slice(1))(tr(c)))}</button>`).join('')}</div></div>`;
  }).join('');
}
function dzSet(k, v){
  const st = dzDraft(dzEdit); st.opts = { ...st.opts, [k]:v };
  renderDesigns(); renderThemes();
  clearTimeout(dzTimer); dzTimer = setTimeout(() => dzShow(dzEdit), 350);   // the background follows your change
}
$('#designRows').addEventListener('click', e => {
  const b = /** @type {HTMLElement | null} */ (/** @type {Element} */ (e.target).closest('button[data-z]')); if (!b) return;
  const id = /** @type {HTMLElement} */ (b.closest('[data-id]') || b).dataset.id;
  if (b.dataset.z === 'restore'){ Object.keys(dzInfo()).forEach(k => { const s = dzDraft(k); if (s.removed){ delete s.removed; s.on = true; } }); renderDesigns(); renderThemes(); return; }
  if (b.dataset.z === 'rm'){ const s = dzDraft(id); s.removed = true; s.on = false; renderDesigns(); renderThemes(); return; }
  if (b.dataset.z === 'preview') dzShow(id);
  else if (b.dataset.z === 'opts'){ dzEdit = id; drawDesignOpts(); openSheet('designSheet'); }
});
$('#designRows').addEventListener('change', e => {
  const c = /** @type {HTMLInputElement | null} */ (/** @type {Element} */ (e.target).closest('input[data-z="on"]')); if (!c) return;
  dzDraft(/** @type {HTMLElement} */ (c.closest('[data-id]')).dataset.id).on = c.checked; renderThemes();
});
$('#designOpts').addEventListener('input', e => {
  const t = /** @type {HTMLInputElement} */ (e.target), k = t.dataset.o; if (!k) return;
  const o = dzInfo()[dzEdit].options.find(x => x.k === k);
  if (o.type === 'range'){ const q = $('[data-v="' + k + '"]'); if (q) q.textContent = t.value; dzSet(k, +t.value); }
  else if (o.type === 'color') dzSet(k, t.value);
  else if (o.type === 'colors'){ const l = [...dzProps(dzEdit)[k]]; l[+t.dataset.i] = t.value; dzSet(k, l); }
});
$('#designOpts').addEventListener('click', e => {
  const b = /** @type {HTMLElement | null} */ (/** @type {Element} */ (e.target).closest('button')); if (!b) return;
  if (b.dataset.oc){ dzSet(b.dataset.oc, b.dataset.v); drawDesignOpts(); }
  else if (b.dataset.oa){ const l = [...dzProps(dzEdit)[b.dataset.oa]]; l.push(l[l.length - 1]); dzSet(b.dataset.oa, l); drawDesignOpts(); }
  else if (b.dataset.or){ const l = [...dzProps(dzEdit)[b.dataset.or]]; l.pop(); dzSet(b.dataset.or, l); drawDesignOpts(); }
});
$('#designReset').addEventListener('click', () => { dzDraft(dzEdit).opts = {}; drawDesignOpts(); renderDesigns(); renderThemes(); dzShow(dzEdit); });
$('#designForm').addEventListener('submit', () => closeSheet('designSheet'));

/* Your own theme: a name and the uploads it takes turns with. Kept in bgDraft until Save Background. */
let themeEdit = null;
function openTheme(id){
  const t = id ? bgDraft.themes.find(x => x.id === id) : null;
  themeEdit = { id, name:t ? t.name : '', items:t ? [...t.items] : [] };
  $('#themeTitle').textContent = t ? tr('Edit Theme') : tr('New Theme');
  $('#tDelete').hidden = !t;
  $('#tName').value = themeEdit.name;
  drawThemePick();
  openSheet('themeSheet');
}
function drawThemePick(){
  const ups = ADMIN.uploadsAdmin || [];
  const designs = Object.keys(dzInfo()).map(id => `<label class="thumb dzp${themeEdit.items.includes('design:' + id) ? ' sel' : ''}"><span class="dz-sw" aria-hidden="true" style="--dzg:${esc(dzGrad(id))}"></span><span class="badge">${esc(dzInfo()[id].name)}</span>
      <input type="checkbox" data-u="design:${id}"${themeEdit.items.includes('design:' + id) ? ' checked' : ''} aria-label="${esc(tr('Use {name}', { name:dzInfo()[id].name }))}"></label>`).join('');
  $('#tPick').innerHTML = ups.map(u => `<label class="thumb${themeEdit.items.includes(u.url) ? ' sel' : ''}">
      ${u.type === 'video' ? `<video src="${esc(media(u.url))}#t=0.5" muted preload="metadata"></video><span class="badge">${tr('Video')}</span>` : `<img src="${esc(media(u.url))}" alt="" loading="lazy">`}
      <input type="checkbox" data-u="${esc(u.url)}"${themeEdit.items.includes(u.url) ? ' checked' : ''} aria-label="${tr('Use this background')}"></label>`).join('') + designs;
  $('#tCount').textContent = themeEdit.items.length ? tr('({n} chosen)', { n:themeEdit.items.length }) : '';
}
$('#tPick').addEventListener('change', e => {
  const c = e.target.closest('[data-u]'); if (!c) return;
  themeEdit.items = c.checked ? [...themeEdit.items, c.dataset.u] : themeEdit.items.filter(u => u !== c.dataset.u);
  c.closest('.thumb').classList.toggle('sel', c.checked);
  $('#tCount').textContent = themeEdit.items.length ? tr('({n} chosen)', { n:themeEdit.items.length }) : '';
});
$('#themeForm').addEventListener('submit', e => {
  const name = $('#tName').value.trim();
  if (!name){ e.preventDefault(); $('#tName').focus(); return; }
  if (!themeEdit.items.length){ e.preventDefault(); toast('Choose at least one background.', true); return; }
  bgDraft.themes = bgDraft.themes || [];
  const t = themeEdit.id && bgDraft.themes.find(x => x.id === themeEdit.id);
  if (t) Object.assign(t, { name, items:themeEdit.items });
  else { const id = crypto.getRandomValues(new Uint32Array(1))[0].toString(16).padStart(8, '0'); bgDraft.themes.push({ id, name, items:themeEdit.items }); bgDraft.theme = 't:' + id; }
  renderThemes();
});
$('#tDelete').addEventListener('click', () => {
  bgDraft.themes = bgDraft.themes.filter(x => x.id !== themeEdit.id);
  if (bgDraft.theme === 't:' + themeEdit.id) bgDraft.theme = bgDraft.starterOff ? 'online' : 'starter';
  closeSheet('themeSheet'); renderThemes();
});

/* A theme file is a plain zip (stored, not compressed: pictures and videos are compressed already) with theme.json and the files. */
const ZIP = (() => {
  const CRC = new Uint32Array(256);
  for (let n = 0; n < 256; n++){ let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; CRC[n] = c >>> 0; }
  const crc = b => { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  const enc = new TextEncoder();
  function make(files){   // [[name, Uint8Array]] -> Blob
    const parts = [], cd = []; let off = 0;
    for (const [name, d] of files){
      const n = enc.encode(name), c = crc(d), h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint32(14, c, true); h.setUint32(18, d.length, true); h.setUint32(22, d.length, true); h.setUint16(26, n.length, true);
      parts.push(new Uint8Array(h.buffer), n, d);
      const e = new DataView(new ArrayBuffer(46));
      e.setUint32(0, 0x02014b50, true); e.setUint16(4, 20, true); e.setUint16(6, 20, true); e.setUint16(8, 0x0800, true); e.setUint32(16, c, true); e.setUint32(20, d.length, true); e.setUint32(24, d.length, true); e.setUint16(28, n.length, true); e.setUint32(42, off, true);
      cd.push(new Uint8Array(e.buffer), n); off += 30 + n.length + d.length;
    }
    const len = cd.reduce((s, x) => s + x.length, 0), end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, len, true); end.setUint32(16, off, true);
    return new Blob([...parts, ...cd, new Uint8Array(end.buffer)], { type:'application/zip' });
  }
  function read(buf){   // a zip made by make() -> { name: Uint8Array }; null for anything else
    const v = new DataView(buf), out = {}, dec = new TextDecoder(); let p = 0;
    while (p + 30 <= buf.byteLength && v.getUint32(p, true) === 0x04034b50){
      if (v.getUint16(p + 8, true) !== 0 || (v.getUint16(p + 6, true) & 8)) return null;   // only stored entries with their sizes up front
      const size = v.getUint32(p + 18, true), nl = v.getUint16(p + 26, true), xl = v.getUint16(p + 28, true);
      const name = dec.decode(new Uint8Array(buf, p + 30, nl)), at = p + 30 + nl + xl;
      if (at + size > buf.byteLength) return null;
      out[name] = new Uint8Array(buf, at, size); p = at + size;
    }
    return Object.keys(out).length ? out : null;
  }
  return { make, read };
})();
async function exportTheme(t){
  if (!t) return;
  const ups = (ADMIN.uploadsAdmin || []).filter(u => t.items.includes(u.url));
  const files = [], items = [];
  for (const [i, u] of ups.entries()){
    const r = await fetch(media(u.url), { credentials:'same-origin' }); if (!r.ok) continue;
    const name = String(i + 1).padStart(2, '0') + '.' + u.url.split('.').pop();
    files.push([name, new Uint8Array(await r.arrayBuffer())]); items.push({ file:name, type:u.type });
  }
  files.unshift(['theme.json', new TextEncoder().encode(JSON.stringify({ format:'homebase-theme', version:1, name:t.name, items }, null, 2))]);
  const a = document.createElement('a'); a.href = URL.createObjectURL(ZIP.make(files));
  a.download = 'theme-' + (t.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'mine') + '.zip';
  document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  toast('Theme exported');
}
$('#themeFile').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  const bad = () => toast('That file isn\'t a Homebase Hub theme. Choose a file made with Export.', true);
  let zip, meta;
  try { zip = ZIP.read(await f.arrayBuffer()); meta = zip && JSON.parse(new TextDecoder().decode(zip['theme.json'])); } catch { zip = null; }
  if (!zip || !meta || meta.format !== 'homebase-theme' || !Array.isArray(meta.items)) return bad();
  const MIME = { jpg:'image/jpeg', jpeg:'image/jpeg', png:'image/png', webp:'image/webp', gif:'image/gif', avif:'image/avif', mp4:'video/mp4', webm:'video/webm' };
  const got = [];
  $('#prog').classList.add('on');
  for (const it of meta.items.slice(0, 60)){
    const data = zip[it.file], ext = String(it.file || '').split('.').pop().toLowerCase();
    if (!data || !MIME[ext]) continue;
    try { $('#prog i').style.width = '0'; const r = await uploadOne(new File([data], it.file, { type:MIME[ext] })); if (r.uploads) renderThumbs(r.uploads); if (r.file) got.push(r.file); }
    catch (err){ toast(`${it.file}: ${trm(err.message)}`, true); }
  }
  $('#prog').classList.remove('on');
  if (!got.length) return bad();
  const id = crypto.getRandomValues(new Uint32Array(1))[0].toString(16).padStart(8, '0');
  let name = String(meta.name || tr('Imported Theme')).slice(0, 36), n = 1;
  const taken = new Set((bgDraft.themes || []).map(t => t.name));
  while (taken.has(n === 1 ? name : name + ' ' + n)) n++;
  bgDraft.themes = [...(bgDraft.themes || []), { id, name:n === 1 ? name : name + ' ' + n, items:got }];
  bgDraft.theme = 't:' + id;
  renderThemes();
  toast(tr('Imported {n} background. Press Save Background to use the theme.|Imported {n} backgrounds. Press Save Background to use the theme.', { n:got.length }));
});
function renderSources(){
  const info = ADMIN.sourceInfo, stats = ADMIN.poolStats || {};
  $('#sourceRows').innerHTML = Object.entries(info).filter(([, s]) => !s.custom).map(([k, s]) => {
    const on = !!bgDraft.sources[k];
    const st = stats[k] || { count:0, target:0, error:null };
    const missingKey = s.key && !bgDraft.keys[s.key];
    let status = '';
    if (on && missingKey) status = `<div class="src-status bad">${esc(tr('Needs your {name} key (below)', { name:ADMIN.keyInfo[s.key].name }))}</div>`;
    else if (on) status = `<div class="src-status ${st.error && !st.count ? 'bad' : ''}">${tr(s.video ? 'Videos saved: {a} of {b}' : 'Photos saved: {a} of {b}', { a:Number(st.count) || 0, b:Number(st.target) || 0 })}${st.error ? ` <span class="src-err">${esc(tr('Last problem: {error}', { error:trm(st.error) }))}</span>` : ''}</div>`;
    return `<div class="g-row stack src-row" data-rt="${s.video ? 'video source' : 'photo source'}">
      <div class="src-head">
        <span class="g-label">${esc(tr(s.name))}<small>${esc(tr(s.about))}</small></span>
        <span class="src-tools">
          <button type="button" class="btn small ghost" data-preview="${esc(k)}">${tr('Preview')}</button>
          <input type="checkbox" class="switch" data-src="${esc(k)}" ${on ? 'checked' : ''} aria-label="${esc(tr('Use {name}', { name:tr(s.name) }))}">
        </span>
      </div>${status}</div>`;
  }).join('');
}
function renderCustom(){
  const stats = ADMIN.poolStats || {};
  const list = bgDraft.custom || [];
  $('#customRows').hidden = !list.length;
  $('#addCustom').hidden = list.length >= ADMIN.limits.maxCustom;
  $('#customRows').innerHTML = list.map((c, i) => {
    const k = 'c' + c.id, on = bgDraft.sources[k] !== false && !!bgDraft.sources[k];
    const st = stats[k];
    let host = ''; try { host = new URL(c.url.replace(/\{[a-z]+\}/g, 'x')).hostname; } catch {}
    const status = !on ? '' : st
      ? `<div class="src-status ${st.error && !st.count ? 'bad' : ''}">${tr(c.type === 'video' ? 'Videos saved: {a} of {b}' : 'Photos saved: {a} of {b}', { a:Number(st.count) || 0, b:Number(st.target) || 0 })}${st.error ? ` <span class="src-err">${esc(tr('Last problem: {error}', { error:trm(st.error) }))}</span>` : ''}</div>`
      : `<div class="src-status">${tr('Save to start downloading.')}</div>`;
    return `<div class="g-row stack src-row" data-rt="${c.type === 'video' ? 'video source' : 'photo source'}">
      <div class="src-head">
        <span class="g-label">${esc(c.name)}<small>${[c.kind === 'image' ? tr('Image Address') : 'JSON API', esc(host), c.type === 'video' ? tr('Videos') : ''].filter(Boolean).join(' · ')}</small></span>
        <span class="src-tools">
          <button type="button" class="btn small ghost" data-cedit="${Number(i)}">${tr('Edit')}</button>
          <button type="button" class="btn small ghost" data-preview="${esc(k)}">${tr('Preview')}</button>
          <input type="checkbox" class="switch" data-src="${esc(k)}" ${on ? 'checked' : ''} aria-label="${esc(tr('Use {name}', { name:c.name }))}">
        </span>
      </div>${status}</div>`;
  }).join('');
}
$('#customRows').addEventListener('change', e => {
  const k = e.target.dataset.src; if (!k) return;
  bgDraft.sources[k] = e.target.checked; renderCustom();
});
$('#customRows').addEventListener('click', e => {
  const ed = e.target.closest('[data-cedit]');
  if (ed) openCustom(+ed.dataset.cedit);
});
function renderKeys(){
  $('#keyRows').innerHTML = Object.entries(ADMIN.keyInfo).map(([k, info]) => `
    <div class="g-row stack" data-rt="API Key">
      <span class="g-label">${esc(tr('{name} key', { name:info.name }))}<small>${esc(tr(info.help))} <a href="${esc(info.url)}" target="_blank" rel="noopener" class="ext">${tr('Get a Free Key')}</a></small></span>
      <div class="keyin"><input type="password" data-key="${k}" value="${esc(bgDraft.keys[k] || '')}" placeholder="${esc(tr('Paste your {name} key', { name:info.name }))}" autocomplete="off" spellcheck="false" aria-label="${esc(tr('{name} key', { name:info.name }))}"><button type="button" class="btn" data-keyshow="${k}" aria-pressed="false">${tr('Show')}</button></div>
    </div>`).join('');
}
// (1.82.8) keys are hidden while you look at the sheet (a screenshot or a glance over the shoulder shows dots); Show reveals one
$('#keyRows').addEventListener('click', e => {
  const b = e.target.closest('[data-keyshow]'); if (!b) return;
  const inp = $(`#keyRows [data-key="${b.dataset.keyshow}"]`), show = inp.type === 'password';
  inp.type = show ? 'text' : 'password'; b.textContent = show ? tr('Hide') : tr('Show'); b.setAttribute('aria-pressed', String(show));
});
$('#keyRows').addEventListener('input', e => {
  const k = e.target.dataset.key; if (!k) return;
  bgDraft.keys[k] = e.target.value.trim(); renderSources();
});
$('#sourceRows').addEventListener('change', e => {
  const k = e.target.dataset.src; if (!k) return;
  bgDraft.sources[k] = e.target.checked; renderSources();
});
async function previewSource(e){
  const b = e.target.closest('[data-preview]'); if (!b) return;
  const k = b.dataset.preview, s = ADMIN.sourceInfo[k];
  if (!s || customDirty){ toast('Save your changes first, then preview.', true); return; }
  if (s.key && !bgDraft.keys[s.key]){ toast(tr('Add your {name} key below, then save.', { name:ADMIN.keyInfo[s.key].name }), true); return; }
  if (JSON.stringify(bgDraft.keys) !== JSON.stringify(ADMIN.bg.keys) || bgDraft.query !== ADMIN.bg.query){
    toast('Save your changes first, then preview.', true); return;
  }
  b.textContent = tr('Loading…');
  await withBusy(b, async () => {
    try {
      const r = await api('photo_now', { src:k });
      ADMIN.poolStats = r.stats; renderSources(); renderCustom();
      if (!(PUB.bg.photos || []).some(p => p.url === r.photo.url)) PUB.bg.photos = [...(PUB.bg.photos || []), r.photo];
      await BG.show(r.photo, { count:false });
    } catch (err){
      if (err.data?.stats){ ADMIN.poolStats = err.data.stats; renderSources(); renderCustom(); }
      toast(err.message, true);
    }
  });
  const btn = $(`[data-preview="${esc(k)}"]`); if (btn) btn.textContent = tr('Preview');
}
$('#sourceRows').addEventListener('click', previewSource);
$('#customRows').addEventListener('click', previewSource);
$('#bgQuery').addEventListener('input', e => bgDraft.query = e.target.value);
$('#bgVideo').addEventListener('input', e => { bgDraft.videoChance = e.target.value / 100; $('#videoVal').textContent = e.target.value + '%'; });
$('#bgChance').addEventListener('input', e => { bgDraft.uploadChance = e.target.value / 100; $('#chanceVal').textContent = e.target.value + '%'; });
$('#bgDim').addEventListener('input', e => { bgDraft.dim = e.target.value / 100; $('#dimVal').textContent = e.target.value + '%'; document.documentElement.style.setProperty('--dim', bgDraft.dim); });
$('#bgMotion').addEventListener('change', e => bgDraft.motion = e.target.checked);
$('#bgRotate').addEventListener('change', e => bgDraft.rotate = +e.detail);
$('#bgSheet').addEventListener('close', () => document.documentElement.style.setProperty('--dim', ADMIN ? ADMIN.bg.dim : PUB.bg.dim));

$('#saveBg').addEventListener('click', e => withBusy(e.currentTarget, async () => {
  const prev = ADMIN.bg;
  ADMIN.bg = bgDraft;
  const missing = [...new Set(Object.entries(ADMIN.sourceInfo).filter(([k, s]) => s.key && bgDraft.sources[k] && !bgDraft.keys[s.key]).map(([, s]) => s.name))];
  try {
    await saveAll(missing.length ? tr('Saved. Add a key to turn on: {names}.', { names:missing.join(', ') }) : 'Background saved');
    $$('#bg > img').forEach(n => n.classList.toggle('kb', ADMIN.bg.motion && !REDUCED));
    BG.schedule();
    customDirty = false;
    if (PUB.bg.refill) BG.refill(false);   // start downloading photos for newly enabled sources
    closeSheet('bgSheet');
  } catch (err){ ADMIN.bg = prev; toast(err.message, true); }
}));

/* custom source sheet */
const PRESETS = {
  openverse: { name:'Openverse', kind:'json', type:'image', url:'https://api.openverse.org/v1/images/?q={keyword}&aspect_ratio=wide&size=large&mature=false&page_size=40&page={page}', headers:'', list:'results', image:'url', credit:'creator', link:'foreign_landing_url' },
  pexels:    { name:'Pexels', kind:'json', type:'image', url:'https://api.pexels.com/v1/search?query={keyword}&orientation=landscape&size=large&per_page=40&page={page}', headers:'Authorization: YOUR_PEXELS_KEY', list:'photos', image:'src.original', credit:'photographer', link:'url' },
  image:     { name:'Picsum (example)', kind:'image', type:'image', url:'https://picsum.photos/{width}/1440?random={random}', headers:'', list:'', image:'', credit:'', link:'' },
};
let customIdx = null, customDraft = null, customDirty = false;
function openCustom(i){
  customIdx = i;
  customDraft = i === null ? { id:null, name:'', kind:'json', type:'image', url:'', headers:'', list:'', image:'', credit:'', link:'' } : { ...bgDraft.custom[i] };
  $('#customTitle').textContent = i === null ? tr('Add Custom Source') : tr('Edit Custom Source');
  $('#cDelete').hidden = i === null;
  $('#customPresets').closest('.field').hidden = i !== null;
  fillCustom();
  openSheet('customSheet');
}
function fillCustom(){
  const d = customDraft;
  $('#cName').value = d.name; $('#cUrl').value = d.url; $('#cHeaders').value = d.headers;
  $('#cList').value = d.list; $('#cImage').value = d.image; $('#cCredit').value = d.credit; $('#cLink').value = d.link;
  seg($('#cKind'), d.kind); seg($('#cType'), d.type);
  $$('#customSheet [data-kind]').forEach(el => el.hidden = el.dataset.kind !== d.kind);
  $('#cTestOut').textContent = ''; $('#cTestOut').className = 'test-out'; $('#customErr').textContent = '';
}
function readCustom(){
  return { ...customDraft, name:$('#cName').value.trim(), url:$('#cUrl').value.trim(), headers:$('#cHeaders').value,
    list:$('#cList').value.trim(), image:$('#cImage').value.trim(), credit:$('#cCredit').value.trim(), link:$('#cLink').value.trim() };
}
$('#addCustom').addEventListener('click', () => openCustom(null));
$('#customPresets').addEventListener('click', e => {
  const b = e.target.closest('[data-preset]'); if (!b) return;
  customDraft = { ...customDraft, ...PRESETS[b.dataset.preset] }; fillCustom();
});
$('#cKind').addEventListener('change', e => { customDraft = readCustom(); customDraft.kind = e.detail; fillCustom(); });
$('#cType').addEventListener('change', e => { customDraft.type = e.detail; });
$('#cTest').addEventListener('click', e => withBusy(e.currentTarget, async () => {
  const out = $('#cTestOut');
  out.className = 'test-out'; out.textContent = tr('Testing…');
  try { const r = await api('test_source', readCustom()); out.className = 'test-out ok'; out.textContent = trm(r.message); }
  catch (err){ out.className = 'test-out bad'; out.textContent = trm(err.message); }
}));
$('#customForm').addEventListener('submit', e => {
  e.preventDefault();
  const d = readCustom();
  if (!d.name){ $('#customErr').textContent = tr('Give it a name.'); return; }
  if (!/^https?:\/\//i.test(d.url)){ $('#customErr').textContent = tr('The address must start with https://'); return; }
  if (d.kind === 'json' && !d.image){ $('#customErr').textContent = tr('Fill in where the image or video address is in the reply.'); return; }
  if (customIdx === null){
    d.id = Math.random().toString(36).slice(2, 10).replace(/[^a-z0-9]/g, 'x').padEnd(8, '0');
    bgDraft.custom.push(d);
    bgDraft.sources['c' + d.id] = true;
  } else bgDraft.custom[customIdx] = d;
  customDirty = true;
  closeSheet('customSheet');
  renderCustom();
  toast('Press Save Background to keep it.');
});
$('#cDelete').addEventListener('click', async () => {
  closeSheet('customSheet');
  const c = bgDraft.custom[customIdx];
  if (!(await confirmBox('Delete this source?', tr('“{name}” and its saved photos are removed when you save.', { name:c.name })))){ openSheet('customSheet'); return; }
  bgDraft.custom.splice(customIdx, 1);
  delete bgDraft.sources['c' + c.id];
  customDirty = true;
  renderCustom();
});

/* uploads */
function renderThumbs(list){
  ADMIN.uploadsAdmin = list;
  PUB.uploads = list.map(u => ({ url:u.url, type:u.type, credit:'Your upload' }));
  $('#thumbs').innerHTML = list.map(u => `
    <div class="thumb">
      ${u.type === 'video' ? `<video src="${esc(media(u.url))}#t=0.5" muted preload="metadata"></video><span class="badge">${tr('Video')}</span>` : `<img src="${esc(media(u.url))}" alt="" loading="lazy">`}
      <div class="acts">
        <button type="button" data-show="${esc(u.url)}" data-type="${u.type}">${tr('Show')}</button>
        <button type="button" class="del" data-del="${esc(u.file)}">${tr('Delete')}</button>
      </div>
    </div>`).join('');
}
$('#thumbs').addEventListener('click', async e => {
  const s = e.target.closest('[data-show]'), d = e.target.closest('[data-del]');
  if (s) BG.show({ url:s.dataset.show, type:s.dataset.type, credit:'Your upload' }, { count:false });
  if (d){
    if (!(await confirmBox('Delete this background?', 'The file is removed from your server.'))){ openSheet('bgSheet'); return; }
    openSheet('bgSheet');
    try { const r = await api('delete_upload', { file:d.dataset.del }); renderThumbs(r.uploads); toast('Background deleted'); }
    catch (err){ toast(err.message, true); }
  }
});
/** One POST with progress. `done` = bytes already sent before this request (for the overall bar). */
function sendForm(action, fd, done, total){
  return new Promise((resolve, reject) => {
    const x = new XMLHttpRequest();
    x.open('POST', 'api.php?action=' + action);
    x.setRequestHeader('X-CSRF-Token', CSRF);
    x.timeout = 300000;
    x.upload.onprogress = e => { if (e.lengthComputable) $('#prog i').style.width = Math.min(100, (done + e.loaded) / total * 100) + '%'; };
    x.onload = () => {
      let j; try { j = JSON.parse(x.responseText); } catch {
        j = { error: x.status === 413 ? 'The file is bigger than your host or Cloudflare accepts.' : x.status === 403 ? "Your host's firewall blocked the upload (403)." : tr('Upload failed (server answered {status}).', { status:x.status }) };
      }
      (x.status < 300 && !j.error) ? resolve(j) : reject(new Error(j.error || 'Upload failed.'));
    };
    x.onerror = () => reject(new Error('The connection dropped during the upload. Try again.'));
    x.ontimeout = () => reject(new Error('The upload took too long. Try a smaller file or a faster connection.'));
    x.send(fd);
  });
}
const BG_OK = /^(image\/(jpeg|png|webp|gif|avif)|video\/(mp4|webm))$/;
/** Small files go in one request; bigger ones in pieces that fit the host's limit, joined on the server. */
async function uploadOne(file){
  const lim = (ADMIN && ADMIN.limits) || {}, maxMB = lim.maxUploadMB || 40, piece = lim.piece || 1572864;
  if (file.type && !BG_OK.test(file.type)) {
    throw new Error(/^video\//.test(file.type) ? tr('This video type ({type}) isn\'t supported. Use MP4 or WebM.', { type:file.type.replace('video/', '').toUpperCase() }) : 'Use JPG, PNG, WebP, GIF, AVIF, MP4 or WebM.');
  }
  if (file.size > maxMB * 1048576) throw new Error(tr('The file is {size} MB; the most is {max} MB.', { size:(file.size / 1048576).toFixed(1), max:maxMB }));
  if (file.size <= piece) { const fd = new FormData(); fd.append('file', file); return sendForm('upload', fd, 0, file.size); }
  const id = [...crypto.getRandomValues(new Uint8Array(8))].map(b => b.toString(16).padStart(2, '0')).join('');
  const total = Math.ceil(file.size / piece);
  let r;
  for (let i = 0; i < total; i++){
    const fd = new FormData();
    fd.append('id', id); fd.append('index', String(i)); fd.append('total', String(total)); fd.append('size', String(file.size));
    fd.append('piece', file.slice(i * piece, Math.min(file.size, (i + 1) * piece)), 'piece');
    for (let tries = 0; ; tries++){   // a dropped piece is sent again (twice at most)
      try { r = await sendForm('upload_chunk', fd, i * piece, file.size); break; }
      catch (e){ if (tries >= 2 || !/connection|too long/.test(e.message)) throw e; await new Promise(ok => setTimeout(ok, 1500)); }
    }
  }
  return r;
}
async function handleFiles(files){
  if (!files.length) return;
  $('#prog').classList.add('on');
  let ok = 0;
  for (const f of files){
    $('#prog i').style.width = '0';
    try { const r = await uploadOne(f); if (r.uploads) renderThumbs(r.uploads); ok++; }
    catch (e){ toast(`${f.name}: ${trm(e.message)}`, true); }
  }
  $('#prog').classList.remove('on');
  if (ok) toast(ok === 1 ? 'Background uploaded' : tr('{n} background uploaded|{n} backgrounds uploaded', { n:ok }));
}
const drop = $('#drop');
drop.addEventListener('click', () => $('#bgFile').click());
drop.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' '){ e.preventDefault(); $('#bgFile').click(); } });
$('#bgFile').addEventListener('change', e => { handleFiles([...e.target.files]); e.target.value = ''; });
['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('over'); }));
['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('over'); }));
drop.addEventListener('drop', e => handleFiles([...e.dataTransfer.files]));

/* ======================================================================
   CLOCK AND WIDGETS (1.51)
   The clock is for everyone. The widgets appear only while you are logged in, and read their data from this site only:
   Tasks, Info, Tools and the Scratch Pad. Nothing here contacts another site.
   Settings > Widgets chooses the style: Glass Dock (chips under the clock, a dock that opens each widget)
   or Glance and Expand (small widgets along the bottom; click one to open it).
   ====================================================================== */
const svgI = d => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const wText = x => tr(LOC && x === 'Clear' ? 'Clear sky' : x);   // "Clear" alone is also a button
const msgP = (text, small) => `<p class="wmsg${small ? ' small' : ''}">${tr(text)}</p>`;
const W_META = {
  today:     { name:'Today',          short:'Today',     icon:'<path d="M4 6h16v15H4zM4 10h16M8 3v4M16 3v4M8.5 15.5l2.2 2.2 4.8-4.8"/>' },
  countdown: { name:'Countdown',      short:'Countdown', icon:'<path d="M6 3h12M6 21h12M7 3c0 5 10 5 10 9s-10 4-10 9M17 3c0 5-10 5-10 9s10 4 10 9"/>' },
  note:      { name:'Pinned Note',    short:'Note',      icon:'<path d="M6 3h9l4 4v14H6zM15 3v4h4M9 12h7M9 16h5"/>' },
  tools:     { name:'Recent Tools',   short:'Tools',     icon:'<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.4-3.4a6 6 0 0 1-7.9 7.9l-6.9 6.9a2.1 2.1 0 0 1-3-3l6.9-6.9a6 6 0 0 1 7.9-7.9z"/>' },
  calendar:  { name:'Month Calendar', short:'Calendar',  icon:'<rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>' },
  pad:       { name:'Scratch Pad',    short:'Pad',       icon:'<path d="M4 20h4L19 9l-4-4L4 16zM13 7l4 4"/>' },
  quote:     { name:'Quote of the Day', short:'Quote',    icon:'<path d="M7 7h4v4c0 3-2 5-4 6M14 7h4v4c0 3-2 5-4 6"/>' },
  worldclock:{ name:'World Clock',    short:'World',     icon:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.5 2.7 3.8 5.7 3.8 9s-1.3 6.3-3.8 9c-2.5-2.7-3.8-5.7-3.8-9S9.5 5.7 12 3z"/>' },
  // (1.72.0) four more: money due this month, the links you opened last, your newest files, and how the site is doing
  bills:     { name:'Upcoming Bills', short:'Bills',     icon:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18M7 15h4"/>' },
  recent:    { name:'Recent Links',   short:'Links',     icon:'<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>' },
  files:     { name:'Recent Files',   short:'Files',     icon:'<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>' },
  status:    { name:'Server Status',  short:'Status',    icon:'<path d="M4 4h16v6H4zM4 14h16v6H4zM8 7h.01M8 17h.01"/>' },
  // (1.82.6) six more: your favorite links, a timer, habits, a search box, how far the year is, and a unit converter
  most:      { name:'Most Used Links', short:'Most Used', icon:'<path d="M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.5 6.6 19.5l1.2-6L3.3 9.3l6.1-.7z"/>' },
  focus:     { name:'Focus Timer',    short:'Focus',     icon:'<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9.5 2.5h5M12 2.5V5"/>' },
  habits:    { name:'Habit Streaks',  short:'Habits',    icon:'<path d="M4 12.5l4.5 4.5L14 10.5M15 18h5M15 13.5h5M15 9h5"/>' },
  search:    { name:'Search',         short:'Search',    icon:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21"/>' },
  year:      { name:'Year Progress',  short:'Year',      icon:'<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>' },
  convert:   { name:'Converter',      short:'Convert',   icon:'<path d="M7 4L3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7"/>' },
  weather:   { name:'Weather',        short:'Weather',   icon:'<path d="M8 3v1.5M3.5 8H2M4.8 4.8l1 1M12 6.5A4 4 0 0 0 5 9"/><path d="M8 20h9a3.5 3.5 0 0 0 0-7 5 5 0 0 0-9.6 1.6A2.8 2.8 0 0 0 8 20z"/>' },
};
for (const m of Object.values(W_META)){ m.rt = m.name; m.name = tr(m.name); m.short = tr(m.short); }   // rt: the English name, which picks the icon of its row
let WCFG = PUB.widgets || null;   // null: a visitor, or logged out
const WD = { tasks:null, tasksErr:'', set:{}, info:null, infoErr:'', tools:null, pad:null, padErr:'', weather:null, weatherErr:'', events:[], recent:null, files:null, status:null, statusErr:'', most:null, mostErr:'', rem:[] };
let wOpen = '', calMonth = '';

/* dates: Tasks uses the site's time zone (Settings > General), so "today" here is the same day as on the Tasks page */
const pad2 = n => String(n).padStart(2, '0');
const SITE_TZ = () => (window.HUB && HUB.tz && HUB.tz()) || 'Asia/Kolkata';
function siteToday(){
  try {
    const p = new Intl.DateTimeFormat('en-CA', { timeZone:SITE_TZ(), year:'numeric', month:'2-digit', day:'2-digit' }).formatToParts(new Date());
    const g = t => p.find(x => x.type === t).value;
    return g('year') + '-' + g('month') + '-' + g('day');
  } catch { const d = new Date(); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
}
/** @type {(s: string) => Date} */
const dParse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const dStr = d => d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
const dDiff = (a, b) => Math.round((+dParse(a) - +dParse(b)) / 86400000);   // days from b to a
/* (1.80.3) dates read "November 15th 2026, Sunday" */
const ordinal = n => n + (n % 100 >= 11 && n % 100 <= 13 ? 'th' : ({ 1:'st', 2:'nd', 3:'rd' })[n % 10] || 'th');
const dFull = d => LOC ? d.toLocaleDateString(LOC, { weekday:'long', day:'numeric', month:'long', year:'numeric' }) : d.toLocaleDateString('en-US', { month:'long' }) + ' ' + ordinal(d.getDate()) + ' ' + d.getFullYear() + ', ' + d.toLocaleDateString('en-US', { weekday:'long' });
const dLong = s => dFull(dParse(s));

/* ---------- the clock ---------- */
/* a time the way this browser writes it; a 24-hour clock always has two digits for the hour (00:23, not 0:23) */
const H24 = (() => { try { return new Intl.DateTimeFormat(LOC || [], { hour:'numeric' }).resolvedOptions().hour12 === false; } catch { return false; } })();
/** @type {(d: Date, more?: Intl.DateTimeFormatOptions) => string} */
const hmOf = (/** @type {any} */ s) => s ? timeOf(new Date(2026, 0, 1, +s.slice(0, 2), +s.slice(3, 5))) : '';   // the time of a task or an event, "21:30", as the clock writes it
const timeOf = (d, more) => d.toLocaleTimeString(LOC || [], { minute:'2-digit', ...(H24 ? { hour:'2-digit', hourCycle:'h23' } : { hour:'numeric' }), ...more });
let clockT = 0, secT = 0;
function renderClock(){
  clearTimeout(clockT);
  const on = !!(WCFG ? WCFG.clock : PUB.clock);
  $('#clock').hidden = !on;
  document.body.dataset.clockpos = (WCFG ? WCFG.clockPos : PUB.clockPos) || 'center';   // (1.82.0)
  const cell = freeOk() ? (WCFG ? WCFG.pos && WCFG.pos.clock : PUB.clockCell) : null;   // (1.82.1) a place of its own on the page grid, for everyone who sees the clock
  document.body.classList.toggle('clock-free', !!cell);
  if (cell){ document.body.style.setProperty('--cx', String(cell.x)); document.body.style.setProperty('--cy', String(cell.y)); document.body.style.setProperty('--cs', String((WCFG ? WCFG.pos && WCFG.pos.clockScale : PUB.clockScale) || 1)); }
  if (!on) return;
  const now = new Date(), h = now.getHours();
  $('#greet').textContent = tr(h < 5 ? 'Good night' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : h < 22 ? 'Good evening' : 'Good night');
  $('#time').textContent = timeOf(now, { second:'2-digit' });   // (1.79.9) with seconds
  $('#date').textContent = dFull(now);
  clockT = setTimeout(() => (WCFG ? renderWidgets(true) : renderClock()), 60500 - now.getSeconds() * 1000 - now.getMilliseconds());
  clearInterval(secT);
  secT = setInterval(() => { if (document.hidden) return; $('#time').textContent = timeOf(new Date(), { second:'2-digit' }); }, 1000);
}

/* ---------- reading this site's data ---------- */
async function siteJSON(url, body, opts = {}){
  /** @type {any} */
  const o = { method: body ? 'POST' : 'GET', credentials:'same-origin', headers:{}, ...opts };
  if (body){ o.headers['Content-Type'] = 'application/json'; if (CSRF) o.headers['X-Hub-CSRF'] = CSRF; o.body = JSON.stringify(body); }
  let r;
  try { r = await (window.HUB ? HUB.fetch(url, o) : fetch(url, o)); }
  catch { throw new Error('Couldn\'t reach your server. Check your connection and try again.'); }
  let j, odd = false; try { j = await r.json(); } catch { j = {}; odd = true; }
  if (!r.ok || j.error || odd) throw Object.assign(new Error(why(r.status, j.error)), { status:r.status });
  return j;
}
/* (1.79.12) Show Widgets is a choice of this device. Without one, a phone shows none and a computer follows the site's setting. */
const wShowNow = () => { if (!WCFG) return false; let d = null; try { d = localStorage.getItem('hl-wshow'); } catch {} return d === '1' ? true : d === '0' ? false : !!WCFG.show && !matchMedia('(max-width:640px)').matches; };
const wGridOn = () => { try { return localStorage.getItem('hl-wgrid') === '1'; } catch { return false; } };   // this device only
const wOn = id => wShowNow() && WCFG.list.some(w => w.id === id && w.on);
let tasksN = 0;
async function loadTasks(){
  const n = ++tasksN;
  try { const j = await siteJSON('../tasks/api.php'); if (n !== tasksN) return;   // (1.89.5) asked again since: an older answer never replaces a newer one
    WD.tasks = j.auth ? j.tasks : []; WD.set = j.settings || {}; WD.tasksErr = ''; }
  catch (e){ if (n !== tasksN) return; WD.tasksErr = e.message; }
  renderWidgets();
  // (1.72.0) today's events from the calendars you follow in Tasks (read-only)
  try { const s = await siteJSON('../tasks/api.php?action=subs'); const t = siteToday(), cals = Object.fromEntries((s.cals || []).map(c => [c.id, c]));
    WD.events = (s.events || []).filter(e => e.d === t).map(e => ({ ...e, cal:cals[e.c] || { name:'Calendar', color:'#4cc9f0' } })).sort((a, b) => (a.t || '').localeCompare(b.t || '')); renderWidgets(); } catch { WD.events = []; }
}
/* (1.72.0) Recent Links: the links you opened last on this device (Links keeps the list; nothing from a locked tab) */
function loadRecent(){
  try { WD.recent = (JSON.parse(localStorage.getItem('hub-recent-links') || '[]') || []).filter(x => x && /^https?:/i.test(x.u)).slice(0, 6); } catch { WD.recent = []; }
  renderWidgets();
}
/* (1.72.0) Recent Files: the names are locked, so they come from Files once it has opened them in this tab */
function loadFilesW(){
  try { WD.files = (JSON.parse(sessionStorage.getItem('hub-find-files') || '[]') || []).filter(x => x && x.t).sort((a, b) => b.t - a.t).slice(0, 5); } catch { WD.files = []; }
  renderWidgets();
}
/* (1.72.0) Server Status: the same overview as Settings › Overview (logged in only) */
async function loadStatus(){
  try { const j = window.HUB && HUB.api ? await HUB.api('overview') : null; if (!j || !j.ok) throw new Error(j && j.error || 'Couldn\'t check the site'); WD.status = j; WD.statusErr = ''; }
  catch (e){ WD.statusErr = e.message; }
  renderWidgets();
}
/* (1.72.0) Upcoming Bills: what is still to pay this month (and anything overdue), from Tasks: priced tasks only */
function billsNow(){
  const t = siteToday(), end = t.slice(0, 7) + '-31', cur = (WD.set && WD.set.currency) || '';
  const l = (WD.tasks || []).filter(x => x.status === 'active' && x.price != null && x.due <= end).sort((a, b) => a.due.localeCompare(b.due));
  const tot = {}; l.forEach(x => { const c = x.cur || cur; tot[c] = (tot[c] || 0) + x.price; });
  return { list:l, tot, over:l.filter(x => x.due < t).length };
}
function moneyW(v, c){ try { return new Intl.NumberFormat(c === 'INR' ? 'en-IN' : LOC, c ? { style:'currency', currency:c, maximumFractionDigits:2, minimumFractionDigits:0 } : { maximumFractionDigits:2 }).format(v); } catch { return String(v); } }
const dShortW = s => dParse(s).toLocaleDateString(LOC, { day:'numeric', month:'short' });
/* (1.82.6) Info reminders: boxes with a reminder date that has come (never from a locked tab) show in Today */
async function loadRem(){
  try {
    const j = await siteJSON('../info/api.php'), t = siteToday(), out = [];
    for (const tab of j.tabs || []) if (!tab.enc) for (const b of tab.boxes || []) if (b && /^\d{4}-\d{2}-\d{2}$/.test(b.rem || '') && b.rem <= t) out.push({ tab:tab.id, id:b.id, n:String(b.title || 'Box').slice(0, 80), d:b.rem });
    WD.rem = out.sort((a, b) => a.d.localeCompare(b.d)).slice(0, 8);
  } catch { WD.rem = []; }
  renderWidgets();
}
async function loadInfo(){
  try { WD.info = await siteJSON('../info/api.php'); WD.infoErr = ''; } catch (e){ WD.infoErr = e.message; }
  renderWidgets();
}
/* Tools keeps its recently used tools in this browser (the same site, so Home can read them); the names come from Tools' own list. */
async function loadTools(){
  let ids = [];
  try { ids = (JSON.parse(localStorage.getItem('tools.v3') || 'null') || {}).recent || []; } catch {}
  ids = ids.filter(x => typeof x === 'string').slice(0, 6);
  if (!ids.length){ WD.tools = []; renderWidgets(); return; }
  try {
    const list = await siteJSON('../tools/assets/tools-list.json');
    const by = Object.fromEntries((list.tools || []).map(t => [t.id, t.name]));
    WD.tools = ids.filter(id => by[id]).map(id => ({ id, name:by[id] }));
    if (WD.tools.length) HUB.langFor(['tools'], renderWidgets);   // their names in the site's language
  } catch { WD.tools = []; }
  renderWidgets();
}
async function loadPad(){
  try { WD.pad = await api('pad'); WD.padErr = ''; } catch (e){ WD.padErr = e.message; }
  renderWidgets();
}
async function loadWeather(){
  try { WD.weather = await api('weather'); WD.weatherErr = ''; } catch (e){ WD.weatherErr = e.message; }
  renderWidgets();
}
function loadWidgets(){
  if (!WCFG) return;
  if (wOn('weather')) loadWeather();
  if (wOn('today') || wOn('calendar') || wOn('bills')) loadTasks();
  if (wOn('recent')) loadRecent();
  if (wOn('files')) loadFilesW();
  if (wOn('status')) loadStatus();
  if (wOn('most')) loadMost();
  if (wOn('today')) loadRem();
  if (wOn('focus')) focusResume();
  if (wOn('note') && WCFG.note.box) loadInfo();
  if (wOn('tools')) loadTools();
  if (wOn('pad')) loadPad();
  // (1.72.0) a search result from the Scratch Pad: open it
  if (location.hash === '#pad' && wOn('pad')){ history.replaceState(null, '', location.pathname + location.search); if (wOpen !== 'pad') openWidget('pad'); }
}

/* ---------- what each widget says ---------- */
function dueNow(){
  const t = siteToday();
  return (WD.tasks || []).filter(x => x.status === 'active' && x.due <= t)
    .sort((a, b) => a.due.localeCompare(b.due) || (a.time || '99').localeCompare(b.time || '99') || a.name.localeCompare(b.name));
}
function pinnedBox(){
  const n = WCFG.note, tab = (WD.info?.tabs || []).find(t => t.id === n.tab);
  const box = tab?.boxes?.find(b => b.id === n.box);
  return { tab, box };
}
function countdown(){
  const c = WCFG.countdown;
  if (!c.date) return null;
  const days = dDiff(c.date, siteToday()), name = c.name || tr('Countdown');
  return { name, days, when: days > 1 ? tr('{n} day|{n} days', { n:days }) : days === 1 ? tr('Tomorrow') : days === 0 ? tr('Today') : tr('{n} day ago|{n} days ago', { n:-days }),
           chip: days > 1 ? tr('{name} in {n} day|{name} in {n} days', { name, n:days }) : days === 1 ? tr('{name} is tomorrow', { name }) : days === 0 ? tr('{name} is today', { name }) : tr('{name} was {n} day ago|{name} was {n} days ago', { name, n:-days }) };
}
/* (1.79.0) live countdown: days, hours, minutes and seconds to the date (and the time, when one is set), in the site's time zone. One timer updates every .wcl. */
function cdLive(date, time){
  try {
    const p = new Intl.DateTimeFormat('en-CA', { timeZone:SITE_TZ(), hourCycle:'h23', year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit', second:'2-digit' }).formatToParts(new Date());
    const g = t => +p.find(x => x.type === t).value;
    const now = Date.UTC(g('year'), g('month') - 1, g('day'), g('hour'), g('minute'), g('second'));
    const [y, m, d] = date.split('-').map(Number), [hh, mm] = (time || '00:00').split(':').map(Number);
    let s = Math.floor((Date.UTC(y, m - 1, d, hh, mm, 0) - now) / 1000);
    if (s <= 0) return '';
    const days = Math.floor(s / 86400); s -= days * 86400;
    const h = Math.floor(s / 3600); s -= h * 3600;
    return `${days}d ${pad2(h)}h ${pad2(Math.floor(s / 60))}m ${pad2(s % 60)}s`;
  } catch { return ''; }
}
function cdTick(){ if (document.hidden) return; document.querySelectorAll('.wcl').forEach(e => { const el = /** @type {HTMLElement} */ (e); el.textContent = cdLive(el.dataset.d || '', el.dataset.t || ''); }); }
setInterval(cdTick, 1000);
/* Quote of the Day: short sayings, all long out of copyright, kept here (nothing is fetched). One a day; Another Quote shows the next. */
const QUOTES = [
  ['The journey of a thousand miles begins with a single step.', 'Lao Tzu'],
  ['Waste no more time arguing what a good man should be. Be one.', 'Marcus Aurelius'],
  ['Very little is needed to make a happy life.', 'Marcus Aurelius'],
  ['It is not that we have a short time to live, but that we waste a lot of it.', 'Seneca'],
  ['While we are postponing, life speeds by.', 'Seneca'],
  ['Begin at once to live, and count each separate day as a separate life.', 'Seneca'],
  ['Men are disturbed not by things, but by the views which they take of things.', 'Epictetus'],
  ['First say to yourself what you would be; and then do what you have to do.', 'Epictetus'],
  ['No man is free who is not master of himself.', 'Epictetus'],
  ['Well done is better than well said.', 'Benjamin Franklin'],
  ['Lost time is never found again.', 'Benjamin Franklin'],
  ['Little strokes fell great oaks.', 'Benjamin Franklin'],
  ['Write it on your heart that every day is the best day in the year.', 'Ralph Waldo Emerson'],
  ['Nothing great was ever achieved without enthusiasm.', 'Ralph Waldo Emerson'],
  ['Our life is frittered away by detail. Simplify, simplify.', 'Henry David Thoreau'],
  ['Heaven is under our feet as well as over our heads.', 'Henry David Thoreau'],
  ['It is not enough to be busy. The question is: what are we busy about?', 'Henry David Thoreau'],
  ['The best way out is always through.', 'Robert Frost'],
  ['Rest is not idleness.', 'John Lubbock'],
  ['There is nothing either good or bad, but thinking makes it so.', 'William Shakespeare'],
  ['The fault, dear Brutus, is not in our stars, but in ourselves.', 'William Shakespeare'],
  ['Hope is the thing with feathers that perches in the soul.', 'Emily Dickinson'],
  ['Forever is composed of nows.', 'Emily Dickinson'],
  ['If you shed tears when you miss the sun, you also miss the stars.', 'Rabindranath Tagore'],
  ['To know what you know and to know what you do not know, that is true knowledge.', 'Confucius'],
  ['Slow and steady wins the race.', 'Aesop'],
  ['Know thyself.', 'Inscription at Delphi'],
  ['Nothing in excess.', 'Inscription at Delphi'],
  ['Many hands make light work.', 'Proverb'],
  ['Measure twice, cut once.', 'Proverb'],
  ['Rome was not built in a day.', 'Proverb'],
];
let quoteMore = 0;
function quoteNow(){ const day = Math.floor(+dParse(siteToday()) / 86400000); return QUOTES[((day + quoteMore) % QUOTES.length + QUOTES.length) % QUOTES.length]; }
/* World Clock: the time in up to three places you choose, and how far ahead or behind you they are */
function tzOffset(tz, d){
  /** @type {any} */
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone:tz, hourCycle:'h23', year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit' }).formatToParts(d).map(x => [x.type, x.value]));
  return Math.round((Date.UTC(+p.year, p.month - 1, +p.day, +p.hour, +p.minute) - d.getTime()) / 60000);
}
const zoneName = z => z.name || z.tz.split('/').pop().replace(/_/g, ' ');
function zoneNow(z){
  const d = new Date();
  try {
    const diff = tzOffset(z.tz, d) + d.getTimezoneOffset(), a = Math.abs(diff);
    return { name:zoneName(z), time:timeOf(d, { timeZone:z.tz }), day:d.toLocaleDateString(LOC || [], { timeZone:z.tz, weekday:'short' }),
             off: diff === 0 ? tr('Same time as you') : tr(diff > 0 ? '{time} ahead' : '{time} behind', { time:`${Math.floor(a / 60)}h${a % 60 ? ' ' + (a % 60) + 'm' : ''}` }) };
  } catch { return { name:zoneName(z), time:'—', day:'', off:tr('Unknown time zone') }; }
}
const W_PIC = {
  sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  partly:W_META.weather.icon, cloud:'<path d="M7 19h10a4 4 0 0 0 0-8 6 6 0 0 0-11.5 2A3 3 0 0 0 7 19z"/>', fog:'<path d="M4 9h16M3 13h18M5 17h14"/>',
  rain:'<path d="M7 15h10a4 4 0 0 0 0-8 6 6 0 0 0-11.5 2A3 3 0 0 0 7 15z"/><path d="M8 18l-1 3M12 18l-1 3M16 18l-1 3"/>',
  snow:'<path d="M7 15h10a4 4 0 0 0 0-8 6 6 0 0 0-11.5 2A3 3 0 0 0 7 15z"/><path d="M8 19h.01M12 21h.01M16 19h.01"/>',
  storm:'<path d="M7 15h10a4 4 0 0 0 0-8 6 6 0 0 0-11.5 2A3 3 0 0 0 7 15z"/><path d="M13 14l-2 3.5h3L12 21"/>',
};
/** A short summary for the Glance card (and the chips). */
function summary(id){
  if (id === 'today'){
    if (WD.tasksErr) return { big:'—', small:tr('Couldn\'t load your tasks') };
    if (!WD.tasks) return { big:'…', small:'' };
    const l = dueNow(), over = l.filter(x => x.due < siteToday()).length, next = l.find(x => x.due === siteToday()) || l[0];
    return { big: l.length ? tr('{n} task|{n} tasks', { n:l.length }) : tr('All clear'), small: next ? tr('Next: {name}', { name:next.name + (next.time ? ', ' + hmOf(next.time) : '') }) : tr('Nothing due today'),
             alert: over ? tr('{n} overdue', { n:over }) : '', chip: l.length ? tr('{n} task today|{n} tasks today', { n:l.length - over }) + (over ? ' · ' + tr('{n} overdue', { n:over }) : '') : tr('Nothing due today'), hot: !!over };
  }
  if (id === 'countdown'){
    const c = countdown();
    return c ? { title:c.name, big:c.when, small:dLong(WCFG.countdown.date), chip:c.chip } : { big:tr('Not set'), small:tr('Choose a date in Edit › Settings') };
  }
  if (id === 'note'){
    if (!WCFG.note.box) return { small:tr('Choose a note in Edit › Settings') };
    if (WD.infoErr) return { small:tr('Couldn\'t load Info') };
    if (!WD.info) return { small:'…' };
    const { tab, box } = pinnedBox();
    if (!box) return { small:tr('That note is gone. Choose another in Edit › Settings.') };
    if (tab.enc) return { title:tr('Pinned Note'), small:tr('This note is encrypted. Open it in Info.') };
    return { title:box.title, small:box.notes.slice(0, 120) || tr('Empty') };
  }
  if (id === 'tools'){
    if (!WD.tools) return { small:'…' };
    return { small: WD.tools.length ? WD.tools.map(t => tr(t.name)).join(' · ') : tr('Tools you open show up here') };
  }
  if (id === 'calendar'){
    const t = siteToday();
    return { big: dParse(t).toLocaleDateString(LOC, { month:'long' }), small: dLong(t) };
  }
  if (id === 'quote'){ const q = quoteNow(); return { small:'“' + q[0] + '” ' + q[1] }; }
  if (id === 'worldclock'){
    if (!WCFG.zones.length) return { small:tr('Choose up to three places in Edit › Settings') };
    const z = WCFG.zones.map(zoneNow);
    return { title:z[0].name, big:z[0].time, small: z.length > 1 ? z.slice(1).map(x => x.name + ' ' + x.time).join(' · ') : [z[0].day, z[0].off].filter(Boolean).join(' · ') };
  }
  if (id === 'weather'){
    if (!WCFG.weather.town) return { small:tr('Type your town in Edit › Settings') };
    if (WD.weatherErr) return { small:tr(WD.weatherErr) };
    if (!WD.weather) return { small:'…' };
    const w = WD.weather;
    return { big:w.temp + '°', small:wText(w.text) + ' · ' + w.place.split(',')[0], chip:w.temp + '° ' + w.place.split(',')[0], pic:w.pic };
  }
  if (id === 'bills'){
    if (WD.tasksErr) return { small:tr('Couldn\'t load your tasks') };
    if (!WD.tasks) return { small:'…' };
    const b = billsNow(), sums = Object.entries(b.tot).map(([c, v]) => moneyW(v, c));
    return { big: sums[0] || tr('Nothing'), small: b.list.length ? tr('{n} bill left this month|{n} bills left this month', { n:b.list.length }) + (sums.length > 1 ? ' · + ' + sums.slice(1).join(' · ') : '') : tr('Nothing left to pay this month'),
             alert: b.over ? tr('{n} overdue', { n:b.over }) : '', chip: sums[0] ? tr('{sum} to pay', { sum:sums[0] }) : tr('No bills'), hot: !!b.over };
  }
  if (id === 'recent'){
    if (!WD.recent) return { small:'…' };
    return { small: WD.recent.length ? WD.recent.slice(0, 3).map(x => x.n).join(' · ') : tr('Links you open show up here') };
  }
  if (id === 'files'){
    if (!WD.files) return { small:'…' };
    return { small: WD.files.length ? WD.files.slice(0, 3).map(x => x.n).join(' · ') : tr('Open Files to see your newest files here') };
  }
  if (id === 'status'){
    if (WD.statusErr) return { small:tr(WD.statusErr) };
    if (!WD.status) return { small:'…' };
    const o = WD.status, n = (o.alerts || []).length;
    return { big: n ? tr('{n} thing|{n} things', { n }) : tr('All good'), small: n ? tr(o.alerts[0].text) : tr('Backups, updates and security look fine'), alert: n ? tr('Take a Look') : '', chip: n ? tr('{n} thing to see|{n} things to see', { n }) : tr('All good'), hot: !!n };
  }
  if (id === 'pad'){
    if (WD.padErr) return { small:tr('Couldn\'t load the pad') };
    if (!WD.pad) return { small:'…' };
    return { small: WD.pad.text.slice(0, 120) || tr('Empty. Click to write a quick note.') };
  }
  return mwSummary(id);
}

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

/* ======================================================================
   SIX MORE WIDGETS (1.82.6)
   Most Used Links, Focus Timer, Habit Streaks, Search, Year Progress and Converter.
   Most Used Links reads Links from this site. Focus Timer and Habit Streaks keep their data in this browser only (like Recent Links).
   Search opens a search site only when you press Enter. Year Progress and Converter work out everything on the page itself.
   ====================================================================== */
/** @type {Record<string, [string, string]>} */
const MW_ENGINES = { ddg:['DuckDuckGo', 'https://duckduckgo.com/?q='], wiki:['Wikipedia', 'https://en.wikipedia.org/w/index.php?search='], yt:['YouTube', 'https://www.youtube.com/results?search_query='], maps:['OpenStreetMap', 'https://www.openstreetmap.org/search?query='] };
/** @type {Record<string, [string, number]>} */
const MW_FOCUS = { focus:['Focus', 25], short:['Short Break', 5], long:['Long Break', 15] };
/** @type {Record<string, Record<string, [string, number]>>} */
const MW_UNITS = {   // every unit is its size in the first one of its group (a temperature is worked out on its own)
  Length: { m:['Meters', 1], km:['Kilometers', 1000], cm:['Centimeters', 0.01], mm:['Millimeters', 0.001], mi:['Miles', 1609.344], yd:['Yards', 0.9144], ft:['Feet', 0.3048], in:['Inches', 0.0254] },
  Weight: { kg:['Kilograms', 1], g:['Grams', 0.001], mg:['Milligrams', 0.000001], lb:['Pounds', 0.45359237], oz:['Ounces', 0.028349523125] },
  Temperature: { c:['Celsius', 0], f:['Fahrenheit', 0], k:['Kelvin', 0] },
  Volume: { l:['Liters', 1], ml:['Milliliters', 0.001], gal:['US Gallons', 3.785411784], cup:['US Cups', 0.2365882365], floz:['US Fluid Ounces', 0.0295735295625] },
  Speed: { kmh:['Kilometers per Hour', 1], mph:['Miles per Hour', 1.609344], ms:['Meters per Second', 3.6], kn:['Knots', 1.852] },
};
let mwForce = false;   // true: draw the open panel even while you are typing in it
const mwLoad = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? d : v; } catch { return d; } };
const mwSave = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage blocked: it just won't be remembered */ } };

/* ---------- Most Used Links: what you opened most in Links (never from a locked tab) ---------- */
async function loadMost(){
  try {
    const j = await siteJSON('../links/api.php'), vis = j.visits || {}, seen = new Set(), all = [];
    if (j.auth && j.data) for (const t of j.data.tabs || []) if (!t.encrypted) for (const c of t.categories || []) for (const l of c.links || []){
      if (!l || l.divider || !l.url || !/^https?:/i.test(l.url) || seen.has(l.url) || !(vis[l.url] | 0)) continue;
      seen.add(l.url); all.push({ u:l.url, n:String(l.title || l.url).slice(0, 80), c:vis[l.url] | 0 });
    }
    WD.most = all.sort((a, b) => b.c - a.c).slice(0, 6); WD.mostErr = '';
  } catch (e){ WD.mostErr = e.message; }
  renderWidgets();
}

/* ---------- Focus Timer ---------- */
const focusState = () => { const s = mwLoad('hub-focus', null); return s && MW_FOCUS[s.mode] ? s : { mode:'focus', end:0, left:MW_FOCUS.focus[1] * 60000, done:{} }; };
let focusT = 0;
const focusLeft = s => s.end ? Math.max(0, s.end - Date.now()) : s.left;
const clockMS = ms => { const t = Math.ceil(ms / 1000); return pad2(Math.floor(t / 60)) + ':' + pad2(t % 60); };
function focusTick(){
  const s = focusState(), left = focusLeft(s);
  if (s.end && left <= 0){
    const t = siteToday(); s.done = { [t]:(s.done[t] | 0) + (s.mode === 'focus' ? 1 : 0) };
    s.end = 0; s.left = MW_FOCUS[s.mode][1] * 60000; mwSave('hub-focus', s);
    toast(tr(s.mode === 'focus' ? 'Focus time is over. Take a break.' : 'Break is over.'));
    clearInterval(focusT); focusT = 0; renderWidgets(); return;
  }
  const txt = clockMS(left);
  document.querySelectorAll('[data-w="focus"] .wc-big, #wFocusT').forEach(el => { if (el.textContent !== txt) el.textContent = txt; });
}
function focusResume(){ clearInterval(focusT); focusT = 0; if (focusState().end){ focusT = setInterval(focusTick, 500); focusTick(); } }
function focusAct(a, mode){
  const s = focusState();
  if (a === 'mode'){ s.mode = mode; s.end = 0; s.left = MW_FOCUS[mode][1] * 60000; }
  if (a === 'start'){ s.end = Date.now() + (s.left > 0 ? s.left : MW_FOCUS[s.mode][1] * 60000); }
  if (a === 'pause'){ s.left = focusLeft(s); s.end = 0; }
  if (a === 'reset'){ s.end = 0; s.left = MW_FOCUS[s.mode][1] * 60000; }
  mwSave('hub-focus', s); focusResume(); renderWidgets();
}

/* ---------- Habit Streaks ---------- */
const habits = () => (mwLoad('hub-habits', []) || []).filter(h => h && typeof h.n === 'string' && Array.isArray(h.d)).slice(0, 8);
function habitStreak(h, t){   // days in a row, counted up to today (or yesterday while today is still open)
  const d = new Set(h.d); let n = 0, c = d.has(t) ? t : dStr(new Date(+dParse(t) - 86400000));
  while (d.has(c) && n < 1000){ n++; const p = dParse(c); p.setDate(p.getDate() - 1); c = dStr(p); }
  return n;
}
function habitToggle(id){
  const l = habits(), h = l.find(x => x.id === id), t = siteToday(); if (!h) return;
  h.d = h.d.includes(t) ? h.d.filter(x => x !== t) : [...h.d, t].sort().slice(-400);
  mwSave('hub-habits', l); renderWidgets();
}

/* ---------- Year Progress ---------- */
function yearNow(){
  const t = siteToday(), d = dParse(t), y = d.getFullYear(), start = new Date(y, 0, 1), len = Math.round((+new Date(y + 1, 0, 1) - +start) / 86400000);
  const day = Math.round((+d - +start) / 86400000) + 1, mlen = new Date(y, d.getMonth() + 1, 0).getDate(), wd = (d.getDay() + (WD.set.week === 'mon' ? 6 : 0)) % 7;
  return { y, day, len, left:len - day, pct:Math.floor(day / len * 100), mon:d.toLocaleDateString(LOC, { month:'long' }), md:d.getDate(), mlen, wd:wd + 1 };
}

/* ---------- Converter ---------- */
const cv = { cat:'Length', from:'km', to:'mi', val:'1' };
function convert(cat, from, to, v){
  if (cat === 'Temperature'){
    const c = from === 'c' ? v : from === 'f' ? (v - 32) * 5 / 9 : v - 273.15;
    return to === 'c' ? c : to === 'f' ? c * 9 / 5 + 32 : c + 273.15;
  }
  return v * MW_UNITS[cat][from][1] / MW_UNITS[cat][to][1];
}
function convertText(){
  const v = parseFloat(String(cv.val).replace(',', '.'));
  if (!isFinite(v)) return '';
  const r = convert(cv.cat, cv.from, cv.to, v);
  return new Intl.NumberFormat(LOC, { maximumSignificantDigits:8 }).format(r) + ' ' + tr(MW_UNITS[cv.cat][cv.to][0]);
}

/* ---------- the cards and the panels ---------- */
function mwSummary(id){
  if (id === 'most'){
    if (WD.mostErr) return { small:tr(WD.mostErr) };
    if (!WD.most) return { small:'…' };
    return { small: WD.most.length ? WD.most.slice(0, 3).map(x => x.n).join(' · ') : tr('Links you open show up here') };
  }
  if (id === 'focus'){
    const s = focusState(), left = focusLeft(s), n = s.done[siteToday()] | 0;
    return { big:clockMS(left), small:tr(MW_FOCUS[s.mode][0]) + (s.end ? ' · ' + tr('running') : left < MW_FOCUS[s.mode][1] * 60000 ? ' · ' + tr('paused') : '') + (n ? ' · ' + tr('{n} session today|{n} sessions today', { n }) : '') };
  }
  if (id === 'habits'){
    const l = habits(), t = siteToday();
    if (!l.length) return { small:tr('Add a habit and tick it off each day') };
    const done = l.filter(h => h.d.includes(t)).length, best = l.map(h => [habitStreak(h, t), h.n]).sort((a, b) => b[0] - a[0])[0];
    return { big:tr('{a} of {b}', { a:done, b:l.length }), small:best[0] ? best[1] + ': ' + tr('{n} day in a row|{n} days in a row', { n:best[0] }) : tr('Done today'), alert:done < l.length ? '' : tr('All done') };
  }
  if (id === 'search') return { small:tr('Type and press Enter') };
  if (id === 'year'){ const y = yearNow(); return { big:y.pct + '%', small:tr('Day {a} of {b}', { a:y.day, b:y.len }) + ' · ' + tr('{n} day left|{n} days left', { n:y.left }) }; }
  if (id === 'convert') return { small:tr('Length, weight, temperature, volume and speed') };
  return {};
}
function mwPanel(id){
  if (id === 'most'){
    const more = `<a class="wmore" href="../links/">${tr('Open Links')}</a>`;
    if (WD.mostErr) return `<p class="wmsg">${esc(tr(WD.mostErr))}</p>`;
    if (!WD.most) return msgP('Loading…');
    if (!WD.most.length) return msgP('Links you open show up here') + more;
    return `<div class="wlist">${WD.most.map(x => `<a class="wrow" href="${esc(x.u)}" target="_blank" rel="noopener noreferrer"><span class="wr-n">${esc(x.n)}</span><span class="wr-t">${tr('{n} visit|{n} visits', { n:x.c })}</span></a>`).join('')}</div>${more}`;
  }
  if (id === 'focus'){
    const s = focusState(), run = !!s.end, n = s.done[siteToday()] | 0;
    return `<p class="wfocus" id="wFocusT" role="timer" aria-label="${tr('Time left')}">${clockMS(focusLeft(s))}</p>
      <div class="wseg" role="group" aria-label="${tr('Timer Length')}">${Object.entries(MW_FOCUS).map(([k, m]) => `<button type="button" class="wbtn${k === s.mode ? ' on' : ''}" data-fmode="${k}" aria-pressed="${k === s.mode}">${tr(m[0])} ${m[1]}</button>`).join('')}</div>
      <div class="wseg"><button type="button" class="wbtn on" data-fact="${run ? 'pause' : 'start'}" id="wFocusGo">${tr(run ? 'Pause' : 'Start')}</button><button type="button" class="wbtn" data-fact="reset">${tr('Reset')}</button></div>
      <p class="wmsg small">${n ? tr('{n} focus session finished today.|{n} focus sessions finished today.', { n }) + ' ' : ''}${tr('Kept in this browser only.')}</p>`;
  }
  if (id === 'habits'){
    const l = habits(), t = siteToday();
    return `<div class="wlist">${l.map(h => { const on = h.d.includes(t), n = habitStreak(h, t);
      return `<div class="wrow whab${on ? ' on' : ''}"><button type="button" class="wtick" data-hab="${esc(h.id)}" aria-pressed="${on}" aria-label="${esc(h.n)}: ${tr('Done today')}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></button><span class="wr-n">${esc(h.n)}</span><span class="wr-t">${tr('{n} day|{n} days', { n })}</span><button type="button" class="wx" data-habdel="${esc(h.id)}" aria-label="${tr('Remove {name}', { name:esc(h.n) })}">×</button></div>`; }).join('')}</div>
      ${l.length ? '' : msgP('Add a habit and tick it off each day')}
      ${l.length < 8 ? `<form class="wqa" id="wHabForm"><input type="text" id="wHab" maxlength="40" autocomplete="off" placeholder="${tr('+ Add a habit, press Enter')}" aria-label="${tr('New Habit')}"></form>` : msgP('Eight habits is the most.', 1)}
      ${msgP('Kept in this browser only.', 1)}`;
  }
  if (id === 'search'){
    const e = mwLoad('hub-search-engine', 'ddg');
    return `<form class="wqa wsearch" id="wSearchForm"><input type="search" id="wSq" maxlength="200" autocomplete="off" placeholder="${tr('Search and press Enter')}" aria-label="${tr('Search')}"><select id="wSe" aria-label="${tr('Search With')}">${Object.entries(MW_ENGINES).map(([k, v]) => `<option value="${k}"${k === e ? ' selected' : ''}>${v[0]}</option>`).join('')}</select></form>
      ${msgP('Nothing is sent until you press Enter. The search opens in a new tab.', 1)}`;
  }
  if (id === 'year'){
    const y = yearNow(), bar = (label, a, b, note) => `<div class="wbarr"><span class="wz-n">${label}<small>${note}</small></span><div class="wbar" role="img" aria-label="${label}: ${Math.floor(a / b * 100)}%"><i style="width:${Math.min(100, a / b * 100).toFixed(1)}%"></i></div><b>${Math.floor(a / b * 100)}%</b></div>`;
    return `<div class="wbars">${bar(String(y.y), y.day, y.len, tr('Day {a} of {b}', { a:y.day, b:y.len }) + ' · ' + tr('{n} day left|{n} days left', { n:y.left }))}${bar(esc(y.mon), y.md, y.mlen, tr('Day {a} of {b}', { a:y.md, b:y.mlen }))}${bar(tr('This Week'), y.wd, 7, tr('Day {a} of {b}', { a:y.wd, b:7 }))}</div>`;
  }
  if (id === 'convert'){
    const u = MW_UNITS[cv.cat], opt = sel => Object.entries(u).map(([k, v]) => `<option value="${k}"${k === sel ? ' selected' : ''}>${tr(v[0])}</option>`).join('');
    return `<div class="wcv"><select id="wCvCat" aria-label="${tr('What to Convert')}">${Object.keys(MW_UNITS).map(c => `<option value="${c}"${c === cv.cat ? ' selected' : ''}>${tr(c)}</option>`).join('')}</select>
      <input type="text" id="wCvVal" inputmode="decimal" autocomplete="off" value="${esc(cv.val)}" aria-label="${tr('Amount')}">
      <select id="wCvFrom" aria-label="${tr('From')}">${opt(cv.from)}</select><select id="wCvTo" aria-label="${tr('To')}">${opt(cv.to)}</select></div>
      <p class="wcvout" id="wCvOut" aria-live="polite">${esc(convertText())}</p>${msgP('Worked out on this page. Nothing is sent anywhere.', 1)}`;
  }
  return '';
}

/* ---------- what you press and type ---------- */
$('#wBody').addEventListener('click', e => {
  const t = /** @type {HTMLElement} */ (e.target), b = /** @type {HTMLElement | null} */ (t.closest('[data-fmode],[data-fact],[data-hab],[data-habdel]'));
  if (!b) return;
  if (b.dataset.fmode) focusAct('mode', b.dataset.fmode);
  else if (b.dataset.fact) focusAct(b.dataset.fact);
  else if (b.dataset.hab){ habitToggle(b.dataset.hab); $(`[data-hab="${b.dataset.hab}"]`)?.focus(); }
  else if (b.dataset.habdel){ mwSave('hub-habits', habits().filter(h => h.id !== b.dataset.habdel)); renderWidgets(); $('#wHab')?.focus(); }
});
$('#wBody').addEventListener('submit', e => {
  const f = /** @type {HTMLElement} */ (e.target);
  if (f.id === 'wHabForm'){
    e.preventDefault();
    const inp = $('#wHab'), n = inp.value.trim().slice(0, 40), l = habits();
    if (!n || l.length >= 8) return;
    l.push({ id:Date.now().toString(36), n, d:[] }); mwSave('hub-habits', l);
    mwForce = true; renderWidgets(); mwForce = false; $('#wHab')?.focus();
  }
  if (f.id === 'wSearchForm'){
    e.preventDefault();
    const q = $('#wSq').value.trim(), k = $('#wSe').value; if (!q || !MW_ENGINES[k]) return;
    mwSave('hub-search-engine', k);
    window.open(MW_ENGINES[k][1] + encodeURIComponent(q), '_blank', 'noopener,noreferrer');
  }
});
$('#wBody').addEventListener('input', e => {
  if (!e.target.id || !e.target.id.startsWith('wCv')) return;
  cv.val = $('#wCvVal').value; $('#wCvOut').textContent = convertText();
});
$('#wBody').addEventListener('change', e => {
  const id = e.target.id; if (!id || !id.startsWith('wCv')) return;
  if (id === 'wCvCat'){ cv.cat = e.target.value; const k = Object.keys(MW_UNITS[cv.cat]); cv.from = k[0]; cv.to = k[1] || k[0]; mwForce = true; renderPanel(); mwForce = false; $('#wCvCat').focus(); return; }
  if (id === 'wCvFrom') cv.from = e.target.value;
  if (id === 'wCvTo') cv.to = e.target.value;
  $('#wCvOut').textContent = convertText();
});
/* ---------- opening, closing and acting ---------- */
function openWidget(id){
  wOpen = wOpen === id ? '' : id;
  if (wOpen === 'calendar') calMonth = '';
  if (wOpen === 'pad' && !WD.pad) loadPad();
  if (wOpen === 'note' && !WD.info && WCFG.note.box) loadInfo();
  if (wOpen === 'tools') loadTools();   // a tool you opened since Home loaded
  renderWidgets();
  if (wOpen) ($('#wQa') || $('#wPad') || $('#wSq') || $('#wHab') || $('#wCvVal') || $('#wClose')).focus();
}
function closeWidget(){
  if (!wOpen) return;
  const was = wOpen; wOpen = ''; renderWidgets();
  $(`[data-w="${was}"]`)?.focus();
}
document.addEventListener('click', e => {
  const b = /** @type {HTMLElement | null} */ (/** @type {Element} */ (e.target).closest('[data-w]'));
  if (b && !b.closest('#wPanel')) return openWidget(b.dataset.w);
  const c = /** @type {HTMLElement | null} */ (/** @type {Element} */ (e.target).closest('[data-cal]'));
  if (c){
    const d = dParse((calMonth || siteToday().slice(0, 7)) + '-01'); d.setMonth(d.getMonth() + +c.dataset.cal);
    calMonth = dStr(d).slice(0, 7); renderPanel(); $(`[data-cal="${c.dataset.cal}"]`)?.focus();
  }
});
$('#wClose').addEventListener('click', closeWidget);
$('#wBody').addEventListener('click', e => { if (e.target.closest('#wQuoteNext')){ quoteMore++; renderWidgets(); $('#wQuoteNext')?.focus(); } });
addEventListener('keydown', e => { if (e.key === 'Escape' && wOpen && !$$('dialog[open]').length) closeWidget(); });

// Today: tick a task to mark it done (a repeating task moves to its next date), or type one into Quick Add
$('#wBody').addEventListener('change', async e => {
  const cb = e.target.closest('[data-done]'); if (!cb) return;
  cb.disabled = true;
  try {
    const r = await siteJSON('../tasks/api.php', { action:'done', id:cb.dataset.done, due:cb.dataset.due });
    const name = (WD.tasks || []).find(x => x.id === cb.dataset.done)?.name || tr('Task');
    toast(String(r.result || '').startsWith('next:') ? tr('Done. {name} comes back on {date}.', { name, date:dLong(r.result.slice(5)) }) : tr('Done: {name}', { name }));
  } catch (err){ toast(err.message, true); }
  loadTasks();
});
$('#wBody').addEventListener('submit', async e => {
  if (e.target.id !== 'wQaForm') return;
  e.preventDefault();
  const inp = $('#wQa'), text = inp.value.trim();
  if (!text) return;
  inp.disabled = true;
  try {
    const r = await siteJSON('../tasks/api.php', { action:'quick_add', text });
    toast(tr('Added: {name}', { name:`${r.task.name}, ${r.task.due === siteToday() ? tr('today') : dLong(r.task.due)}` }));
    inp.value = '';
    await loadTasks();
  } catch (err){ toast(err.message, true); }
  const again = $('#wQa'); if (again){ again.disabled = false; again.focus(); }
});

// Scratch Pad: saves a moment after you stop typing, and when you leave the page
let padT = 0, padDirty = false;
async function savePad(keepalive = false){
  const el = $('#wPad'); if (!el || !padDirty) return;
  padDirty = false; clearTimeout(padT);
  const st = $('#wPadState');
  try {
    const r = await api('pad', { text:el.value }, false, keepalive);
    WD.pad = { text:el.value, saved:r.saved };
    if (st) st.textContent = tr('Saved');
  } catch (err){ padDirty = true; if (st) st.textContent = tr('Not saved. Try again.') + ' ' + tr(err.message); }
}
$('#wBody').addEventListener('input', e => {
  if (e.target.id !== 'wPad') return;
  padDirty = true; $('#wPadState').textContent = tr('Saving…');
  clearTimeout(padT); padT = setTimeout(savePad, 800);
});
$('#wBody').addEventListener('focusout', e => { if (e.target.id === 'wPad') savePad(); });
addEventListener('pagehide', () => savePad(true));

/* logged in or out after the page loaded (Edit, Log Out, or another tab) */
function setWidgets(cfg){
  WCFG = cfg || null;
  if (!WCFG){ Object.assign(WD, { tasks:null, tasksErr:'', set:{}, info:null, infoErr:'', tools:null, pad:null, padErr:'', weather:null, weatherErr:'', most:null, mostErr:'', rem:[] }); wOpen = ''; }
  renderWidgets();
  loadWidgets();
}

/* ---------- (1.82.1) the page grid: put the clock and every widget where you like ----------
   The page has an invisible grid of 24 columns by 16 rows. Drag a card (or the clock by its handle) and it snaps to a cell; the grid shows
   while you drag. A widget with a place of its own is saved like any Widgets setting; the others keep the usual layout (Widgets > Layout).
   Alt + arrow keys move the focused card or clock handle by one cell. Under 900 px wide the usual layout is always used. */
const GRID_COLS = 24, GRID_ROWS = 16;
/* (1.86.17) a media query, not innerWidth: reading innerWidth while the page is still being built made the browser lay it out twice on load */
const FREE_MQ = matchMedia('(min-width:900px)'), freeOk = () => FREE_MQ.matches;
let mv = /** @type {any} */ (null), justDragged = false, kb = false;   // kb: Move mode from the keyboard
function say(/** @type {string} */ msg){
  let l = document.getElementById('wLive');
  if (!l){ l = document.createElement('div'); l.id = 'wLive'; l.className = 'sr'; l.setAttribute('role', 'status'); document.body.append(l); }
  l.textContent = ''; setTimeout(() => { l.textContent = msg; }, 30);
}
document.addEventListener('focusin', e => { if (kb && !(/** @type {Element} */ (e.target)).closest('.pgrip, .crs, .wcard[data-w]')) kb = false; });
const clampN = (/** @type {number} */ n, /** @type {number} */ lo, /** @type {number} */ hi) => Math.max(lo, Math.min(hi, n));
const cellFromRect = (/** @type {number} */ left, /** @type {number} */ top) => ({ x: clampN(Math.round(left / (innerWidth / GRID_COLS)), 0, GRID_COLS - 1), y: clampN(Math.round(top / (innerHeight / GRID_ROWS)), 0, GRID_ROWS - 1) });
const cellFromPoint = (/** @type {number} */ x, /** @type {number} */ y) => ({ x: clampN(Math.floor(x / (innerWidth / GRID_COLS)), 0, GRID_COLS - 1), y: clampN(Math.floor(y / (innerHeight / GRID_ROWS)), 0, GRID_ROWS - 1) });
async function savePlace(/** @type {(w: any) => void} */ change, /** @type {boolean} */ undo = true, /** @type {string} */ label = 'Moved'){
  const wasEditing = editing;
  try { if (!ADMIN) ADMIN = await api('admin_data'); } catch (err){ toast(err.message, true); return; }   // outside Edit the full settings are not loaded yet
  const before = JSON.stringify(ADMIN.widgets), posBefore = JSON.stringify(ADMIN.widgets.pos || { clock:null, cards:{} }), listBefore = JSON.stringify(ADMIN.widgets.list);
  ADMIN.widgets.pos = ADMIN.widgets.pos || { clock:null, cards:{} };
  change(ADMIN.widgets);
  if (JSON.stringify(ADMIN.widgets) !== before){
    try {
      await saveAll(''); setWidgets(ADMIN.widgets);
      const H = /** @type {any} */ (window).HUB;   // (1.82.3) Moved, with Undo (15 seconds since 1.83.3)
      if (undo && H && H.undo) H.undo(label, () => savePlace(w => { w.pos = JSON.parse(posBefore); w.list = JSON.parse(listBefore); }, false), 15000); else toast('Saved');
    } catch (err){ ADMIN.widgets = JSON.parse(before); setWidgets(ADMIN.widgets); toast(err.message, true); }
  }
  if (!wasEditing) ADMIN = null;
}
// (1.82.3) a piece dropped on another card or the clock goes to the nearest free cell instead
function clearCell(/** @type {any} */ d){
  const others = [...document.querySelectorAll('.wcard:not(.wdim):not(.wghost), #clock:not(.wdim):not(.wghost)')].map(e => e.getBoundingClientRect()).filter(r => r.width > 0 && r.height > 0);
  const at = (/** @type {{x:number,y:number}} */ c) => d.kind === 'card' ? { x:Math.min(c.x * innerWidth / GRID_COLS, innerWidth - 236 * d.s), y:Math.min(c.y * innerHeight / GRID_ROWS, innerHeight - 100 * d.s) } : { x:(c.x + .5) * innerWidth / GRID_COLS - d.w / 2, y:(c.y + .5) * innerHeight / GRID_ROWS - d.h / 2 };
  const fits = (/** @type {{x:number,y:number}} */ c) => { const p = at(c); return p.x >= 0 && p.y >= 0 && p.x + d.w <= innerWidth && p.y + d.h <= innerHeight && !others.some(r => p.x < r.right + 6 && p.x + d.w + 6 > r.left && p.y < r.bottom + 6 && p.y + d.h + 6 > r.top); };
  if (fits(d.cell)) return;
  let best = null, bd = 1e9;
  for (let dy = -8; dy <= 8; dy++) for (let dx = -8; dx <= 8; dx++){
    const c = { x:d.cell.x + dx, y:d.cell.y + dy }, dist = dx * dx + dy * dy;
    if (dist < bd && c.x >= 0 && c.y >= 0 && c.x < GRID_COLS && c.y < GRID_ROWS && fits(c)){ best = c; bd = dist; }
  }
  if (best) d.cell = best;
}
// (1.83.3) Back to the Row: a card with a place of its own can go back to the usual row (its button, a drop on the row band, or Backspace in Move mode);
// dropping a card on the band also sets where in the row it goes
function toRow(/** @type {string} */ id, /** @type {string | null} */ beforeId = undefined){   // undefined: keep its place in the order
  return savePlace(w => {
    delete w.pos.cards[id];
    if (beforeId !== undefined){
      const i = w.list.findIndex((/** @type {any} */ x) => x.id === id); if (i < 0) return;
      const it = w.list.splice(i, 1)[0], j = beforeId ? w.list.findIndex((/** @type {any} */ x) => x.id === beforeId) : -1;
      if (j >= 0) w.list.splice(j, 0, it); else w.list.push(it);
    }
  }, true, 'Back in the row');
}
// the band where the row goes: the row itself when it shows, otherwise the strip it would fill
function rowBand(){
  const row = document.getElementById('wCards');
  if (row && !row.hidden){ const r = row.getBoundingClientRect(); if (r.width > 0) return { x:r.left - 12, y:r.top - 12, w:r.width + 24, h:r.height + 24 }; }
  const side = document.body.dataset.cardspos;
  if (side === 'left' || side === 'right') return { x:side === 'left' ? 16 : innerWidth - 276, y:innerHeight * .15, w:260, h:innerHeight * .7 };
  return { x:innerWidth * .1, y:innerHeight - 124, w:innerWidth * .8, h:108 };
}
function rowShow(/** @type {any} */ d, /** @type {boolean} */ on){
  let b = document.getElementById('mvRow');
  if (!b){ b = document.createElement('div'); b.id = 'mvRow'; b.setAttribute('aria-hidden', 'true'); b.innerHTML = `<i class="mb"><b>${tr('Drop Here to Put It Back in the Row')}</b></i><i class="mi"></i>`; document.body.append(b); }
  b.hidden = !d; if (!d) return;
  const r = rowBand(), bb = /** @type {HTMLElement} */ (b.firstElementChild), mi = /** @type {HTMLElement} */ (b.lastElementChild);
  bb.style.cssText = `left:${r.x}px;top:${r.y}px;width:${r.w}px;height:${r.h}px`;
  d.band = r; b.classList.toggle('hot', !!on);
  mi.hidden = !on; if (!on) return;
  const vert = r.h > r.w, cards = [...document.querySelectorAll('#wCards .wcard')].filter(c => c !== d.el).map(c => ({ id:/** @type {HTMLElement} */ (c).dataset.w || '', r:c.getBoundingClientRect() }));
  const pv = vert ? d.py : d.px, hit = cards.find(c => pv < (vert ? c.r.top + c.r.height / 2 : c.r.left + c.r.width / 2));
  d.before = hit ? hit.id : null;
  const last = cards[cards.length - 1];
  const x = hit ? (vert ? hit.r.left : hit.r.left - 6) : last ? (vert ? last.r.left : last.r.right + 6) : r.x + r.w / 2, y = hit ? (vert ? hit.r.top - 6 : hit.r.top) : last ? (vert ? last.r.bottom + 6 : last.r.top) : r.y + r.h / 2;
  const len = last || hit ? (vert ? (hit || last).r.width : (hit || last).r.height) : 40;
  mi.style.cssText = vert ? `left:${x}px;top:${y}px;width:${len}px;height:3px` : `left:${x}px;top:${y}px;width:3px;height:${len}px`;
}
function gridShow(/** @type {{x:number,y:number,w:number,h:number} | null} */ box){
  let g = document.getElementById('mvGrid');
  if (!g){ g = document.createElement('div'); g.id = 'mvGrid'; g.setAttribute('aria-hidden', 'true'); g.innerHTML = '<i></i>'; document.body.append(g); }
  g.hidden = !box; if (!box) return;
  const c = /** @type {HTMLElement} */ (g.firstElementChild);
  c.style.cssText = `left:${box.x}px;top:${box.y}px;width:${box.w}px;height:${box.h}px`;
}
// (1.82.3) guide lines: when the target lines up with the edge or middle of another piece, a thin line shows it
function guideShow(/** @type {{x:number,y:number,w:number,h:number}} */ b, /** @type {DOMRect[]} */ others){
  const g = document.getElementById('mvGrid'); if (!g) return;
  g.querySelectorAll('.gl').forEach(n => n.remove());
  const xs = [b.x, b.x + b.w / 2, b.x + b.w], ys = [b.y, b.y + b.h / 2, b.y + b.h];
  let vx = null, hy = null;
  for (const r of others){
    for (const a of xs) for (const c of [r.left, r.left + r.width / 2, r.right]) if (vx === null && Math.abs(a - c) < 3) vx = c;
    for (const a of ys) for (const c of [r.top, r.top + r.height / 2, r.bottom]) if (hy === null && Math.abs(a - c) < 3) hy = c;
  }
  if (vx !== null){ const l = document.createElement('i'); l.className = 'gl gv'; l.style.left = vx + 'px'; g.append(l); }
  if (hy !== null){ const l = document.createElement('i'); l.className = 'gl gh'; l.style.top = hy + 'px'; g.append(l); }
}
function moveBegin(/** @type {PointerEvent} */ e, /** @type {HTMLElement} */ el, /** @type {string} */ kind, /** @type {string} */ id){
  const r = el.getBoundingClientRect();
  mv = { s:kind === 'clock' ? (document.body.classList.contains('clock-free') ? Number(getComputedStyle(document.body).getPropertyValue('--cs')) || 1 : 1) : Number(getComputedStyle(el).getPropertyValue('--ws')) || 1, kind, id, el, sx:e.clientX, sy:e.clientY, ox:e.clientX - r.left, oy:e.clientY - r.top, w:r.width, h:r.height, started:false, cell:null, ghost:null, pid:e.pointerId, raf:0, px:e.clientX, py:e.clientY };
}
// the piece in your hand follows the pointer by transform (no layout work), lifts a little, and glides into its cell when you let go
const lift = (/** @type {number} */ x, /** @type {number} */ y, /** @type {number} */ k) => `translate3d(${x}px,${y}px,0) scale(${mv.s * k})`;
function moveStart(){
  mv.started = true; document.body.classList.add('moving');
  const r = mv.el.getBoundingClientRect(), g = /** @type {HTMLElement} */ (mv.el.cloneNode(true));
  g.querySelectorAll('[id]').forEach(n => n.removeAttribute('id')); g.querySelectorAll('.pgrip, .crs').forEach(n => n.remove()); g.removeAttribute('id'); g.removeAttribute('data-w');
  g.classList.add('wghost'); g.style.cssText = `position:fixed;left:0;top:0;right:auto;bottom:auto;width:${mv.w / mv.s}px;margin:0;z-index:11;pointer-events:none;transform-origin:0 0;will-change:transform;transform:${lift(r.left, r.top, 1)}`;
  document.body.append(g); mv.ghost = g; mv.el.classList.add('wdim');
  mv.others = [...document.querySelectorAll('.wcard:not(.wdim):not(.wghost), #clock:not(.wdim):not(.wghost)')].map(e => e.getBoundingClientRect()).filter(r => r.width > 0 && r.height > 0);
  if (mv.kind === 'card' && !(WCFG && WCFG.style === 'dock')) rowShow(mv, false);
  requestAnimationFrame(() => { if (mv && mv.ghost === g) g.classList.add('wlift'); });
}
function movePoint(/** @type {number} */ x, /** @type {number} */ y){
  mv.px = x; mv.py = y;
  if (mv.raf) return;   // once a frame is enough
  mv.raf = requestAnimationFrame(() => { if (mv){ mv.raf = 0; moveFrame(mv); } });
}
function moveFrame(/** @type {any} */ d){
  const left = clampN(d.px - d.ox, 0, innerWidth - d.w), top = clampN(d.py - d.oy, 0, innerHeight - d.h);
  if (d.ghost) d.ghost.style.transform = `translate3d(${left}px,${top}px,0) scale(${d.s * 1.03})`;
  if (d.kind === 'card' && d.band){   // (1.83.3) over the row band: it goes back in the row, not on a cell
    const r = d.band; d.row = d.px >= r.x && d.px <= r.x + r.w && d.py >= r.y && d.py <= r.y + r.h; rowShow(d, d.row);
    const c = /** @type {HTMLElement} */ (document.getElementById('mvGrid')?.firstElementChild); if (c) c.style.visibility = d.row ? 'hidden' : '';
    if (d.row){ d.cell = null; return; }
  }
  if (d.kind === 'card'){
    d.cell = cellFromRect(left, top); const bx = { x:d.cell.x * innerWidth / GRID_COLS, y:d.cell.y * innerHeight / GRID_ROWS, w:d.w, h:d.h }; gridShow(bx); guideShow(bx, d.others || []);
  } else {
    d.cell = cellFromPoint(left + d.w / 2, top + d.h / 2);
    const bx = { x:(d.cell.x + .5) * innerWidth / GRID_COLS - d.w / 2, y:(d.cell.y + .5) * innerHeight / GRID_ROWS - d.h / 2, w:d.w, h:d.h }; gridShow(bx); guideShow(bx, d.others || []);
  }
}
function moveEnd(/** @type {boolean} */ commit){
  if (!mv) return;
  const d = mv; mv = null; cancelAnimationFrame(d.raf);
  if (!d.started) return;
  if (commit){ moveFrame(d); if (d.cell && !d.row) clearCell(d); }   // the last pointer position counts, even if no frame was drawn for it
  document.body.classList.remove('moving'); gridShow(null); if (d.band) rowShow(null, false);
  justDragged = true; setTimeout(() => { justDragged = false; }, 0);   // the click that ends a drag must not open the widget
  const done = () => { d.ghost?.remove(); d.el.classList.remove('wdim'); };
  if (commit && d.row){ toRow(d.id, d.before || null).then(done); return; }
  if (!commit || !d.cell){ done(); return; }
  // glide the piece onto its cell, keep it there until the saved page is drawn, then hand over
  const c = d.cell, g = d.ghost;
  const tx = d.kind === 'card' ? Math.min(c.x * innerWidth / GRID_COLS, innerWidth - 236 * d.s) : (c.x + .5) * innerWidth / GRID_COLS - d.w / 2, ty = d.kind === 'card' ? Math.min(c.y * innerHeight / GRID_ROWS, innerHeight - 100 * d.s) : (c.y + .5) * innerHeight / GRID_ROWS - d.h / 2;
  if (g){ g.classList.remove('wlift'); g.classList.add('wdrop'); g.style.transform = `translate3d(${tx}px,${ty}px,0) scale(${d.s})`; }
  const t0 = Date.now();
  savePlace(w => { if (d.kind === 'clock') w.pos.clock = c; else w.pos.cards[d.id] = Object.assign({}, c, d.s && d.s !== 1 ? { s:d.s } : {}); }).then(() => { setTimeout(done, Math.max(0, 200 - (Date.now() - t0))); });
}
document.addEventListener('pointerdown', e => {
  const t = /** @type {Element} */ (e.target); if (!WCFG || e.button || editing || !freeOk() || !t.closest) return;
  const grip = /** @type {HTMLElement | null} */ (t.closest('.pgrip')), card = /** @type {HTMLElement | null} */ (t.closest('.wcard[data-w]'));
  if (grip){ e.preventDefault(); moveBegin(e, /** @type {HTMLElement} */ (document.getElementById('clock')), 'clock', ''); moveStart(); movePoint(e.clientX, e.clientY); }
  else if (card) moveBegin(e, card, 'card', card.dataset.w || '');
  if (mv){ try { (grip || card)?.setPointerCapture(e.pointerId); } catch { /* the page still follows the pointer */ } }
});
document.addEventListener('pointermove', e => {
  if (!mv || e.pointerId !== mv.pid) return;
  if (!mv.started){ if (Math.hypot(e.clientX - mv.sx, e.clientY - mv.sy) < 7) return; moveStart(); }
  movePoint(e.clientX, e.clientY);
});
document.addEventListener('pointerup', () => moveEnd(true));
document.addEventListener('pointercancel', () => moveEnd(false));
document.addEventListener('click', e => { if (justDragged){ e.preventDefault(); e.stopImmediatePropagation(); } }, true);
document.addEventListener('keydown', e => {
  const t = /** @type {Element} */ (e.target);
  if (mv && mv.started && e.key === 'Escape'){ moveEnd(false); return; }
  if (!WCFG || editing || !freeOk() || !t.closest) return;
  // (1.82.3) M on a focused card or the clock handle starts Move mode: arrows move it, Plus and Minus resize it, Enter or Escape puts it down
  const onPiece = !!t.closest('.pgrip, .crs, .wcard[data-w]');
  if (!e.altKey && !e.ctrlKey && !e.metaKey && e.key.toLowerCase() === 'm' && onPiece){ e.preventDefault(); kb = !kb; say(kb ? tr('Move mode. Arrow keys move, Plus and Minus resize, Backspace puts it back in the row, Enter puts it down.') : tr('Placed.')); return; }
  if ((kb || e.altKey) && onPiece && (e.key === 'Backspace' || e.key === 'Delete')){   // (1.83.3) a card with its own place goes back in the row
    const id = /** @type {HTMLElement | null} */ (t.closest('.wcard[data-w]'))?.dataset.w || '';
    if (id && WCFG.pos && WCFG.pos.cards[id]){ e.preventDefault(); toRow(id).then(() => { say(tr('Back in the row')); /** @type {HTMLElement | null} */ (document.querySelector(`.wcard[data-w="${id}"]`))?.focus(); }); return; }
  }
  if (kb && (e.key === 'Enter' || e.key === 'Escape')){ e.preventDefault(); e.stopPropagation(); kb = false; say(tr('Placed.')); return; }
  if (!(e.altKey || (kb && onPiece)) || !e.key.startsWith('Arrow')) return;
  const grip = t.closest('.pgrip'), card = /** @type {HTMLElement | null} */ (t.closest('.wcard[data-w]'));
  if (!grip && !card) return;
  e.preventDefault();
  const id = card ? card.dataset.w || '' : '', pos = WCFG.pos || { clock:null, cards:{} };
  let cur = card ? pos.cards[id] : pos.clock;
  if (!cur){ const r = /** @type {HTMLElement} */ (card || document.getElementById('clock')).getBoundingClientRect(); cur = card ? cellFromRect(r.left, r.top) : cellFromPoint(r.left + r.width / 2, r.top + r.height / 2); }
  const dx = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0, dy = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
  const to = { x:clampN(cur.x + dx, 0, GRID_COLS - 1), y:clampN(cur.y + dy, 0, GRID_ROWS - 1) };
  savePlace(w => { if (card) w.pos.cards[id] = Object.assign({}, to, cur.s ? { s:cur.s } : {}); else w.pos.clock = to; }).then(() => { const sel = card ? `.wcard[data-w="${id}"]` : '.pgrip'; /** @type {HTMLElement | null} */ (document.querySelector(sel))?.focus(); });
});
// when the window crosses 900 px the usual layout (narrow) or the free places (wide) are drawn
let wasFree = freeOk();
addEventListener('resize', () => { const f = freeOk(); if (f !== wasFree){ wasFree = f; if (WCFG) renderWidgets(true); else renderClock(); } });

/* ---------- (1.82.1) resize: a card from 0.7 to 2 times, the clock from 0.5 to 2.5 times, in steps of 0.05 ---------- */
const SCALE_LIM = { card:[0.7, 2], clock:[0.5, 2.5] };
const snap05 = (/** @type {number} */ n, /** @type {number[]} */ lim) => clampN(Math.round(n / 0.05) * 0.05, lim[0], lim[1]);
let rz = /** @type {any} */ (null);
document.addEventListener('pointerdown', e => {
  const t = /** @type {Element} */ (e.target); if (!WCFG || e.button || editing || !freeOk() || !t.closest) return;
  const h = /** @type {HTMLElement | null} */ (t.closest('.wrs, .crs')); if (!h) return;
  e.preventDefault(); e.stopPropagation();
  const clock = h.classList.contains('crs'), box = /** @type {HTMLElement} */ (clock ? document.getElementById('clock') : h.closest('.wfc')), r = box.getBoundingClientRect();
  const s0 = clock ? Number(getComputedStyle(document.body).getPropertyValue('--cs')) || 1 : Number(getComputedStyle(box).getPropertyValue('--ws')) || 1;
  rz = { clock, box, id:h.dataset.w || '', s0, s:s0, pid:e.pointerId, ox:clock ? r.left + r.width / 2 : r.left, oy:clock ? r.top + r.height / 2 : r.top, d0:clock ? Math.hypot(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2)) : Math.max(8, e.clientX - r.left) };
  document.body.classList.add('moving'); try { h.setPointerCapture(e.pointerId); } catch { /* the page still follows the pointer */ }
}, true);
document.addEventListener('pointermove', e => {
  if (!rz || e.pointerId !== rz.pid) return;
  const d = rz.clock ? Math.hypot(e.clientX - rz.ox, e.clientY - rz.oy) : Math.max(8, e.clientX - rz.ox);
  rz.s = snap05(rz.s0 * d / Math.max(8, rz.d0), rz.clock ? SCALE_LIM.clock : SCALE_LIM.card);
  if (rz.clock){ document.body.classList.add('clock-free'); document.body.style.setProperty('--cs', String(rz.s)); } else rz.box.style.setProperty('--ws', String(rz.s));
});
function resizeEnd(/** @type {boolean} */ commit){
  if (!rz) return; const d = rz; rz = null; document.body.classList.remove('moving'); justDragged = true; setTimeout(() => { justDragged = false; }, 0);
  if (!commit || d.s === d.s0) { if (d.clock && !(WCFG && WCFG.pos && WCFG.pos.clock) && !PUB.clockCell) renderClock(); return; }
  scaleSave(d.clock, d.id, d.s);
}
let keySaveT = /** @type {any} */ (0);
function scaleSave(/** @type {boolean} */ clock, /** @type {string} */ id, /** @type {number} */ s){
  const sv = s === 1 ? undefined : s;
  return savePlace(w => {
    if (clock){ if (!w.pos.clock){ const r = /** @type {HTMLElement} */ (document.getElementById('clock')).getBoundingClientRect(); w.pos.clock = cellFromPoint(r.left + r.width / 2, r.top + r.height / 2); } w.pos.clockScale = s; }
    else if (w.pos.cards[id]){ const c = Object.assign({}, w.pos.cards[id]); if (sv) c.s = sv; else delete c.s; w.pos.cards[id] = c; }
  });
}
document.addEventListener('pointerup', () => resizeEnd(true));
document.addEventListener('pointercancel', () => resizeEnd(false));
document.addEventListener('keydown', e => {
  const t = /** @type {Element} */ (e.target);
  if (!WCFG || editing || !freeOk() || !(e.altKey || kb) || !['+', '=', '-', '_'].includes(e.key) || !t.closest) return;
  const clock = !!t.closest('.pgrip, .crs'), card = /** @type {HTMLElement | null} */ (t.closest('.wfc'));
  if (!clock && !card) return;
  e.preventDefault();
  const cur = clock ? Number(getComputedStyle(document.body).getPropertyValue('--cs')) || 1 : Number(getComputedStyle(/** @type {HTMLElement} */ (card)).getPropertyValue('--ws')) || 1;
  const to = snap05(cur + (e.key === '-' || e.key === '_' ? -0.05 : 0.05), clock ? SCALE_LIM.clock : SCALE_LIM.card);
  if (to === cur) return;
  const id = card ? card.querySelector('.wcard')?.getAttribute('data-w') || '' : '';
  if (clock) document.body.style.setProperty('--cs', String(to)); else /** @type {HTMLElement} */ (card).style.setProperty('--ws', String(to));   // seen at once
  clearTimeout(keySaveT);   // saved once, a moment after the last key
  keySaveT = setTimeout(() => { scaleSave(clock, id, to).then(() => { /** @type {HTMLElement | null} */ (document.querySelector(clock ? '.pgrip' : `.wcard[data-w="${id}"]`))?.focus(); }); }, 350);
});

// (1.83.3) the Back to Row button on a card with its own place
document.addEventListener('click', e => {
  const b = /** @type {HTMLElement | null} */ ((/** @type {Element} */ (e.target)).closest?.('.wbk')); if (!b || !WCFG || editing) return;
  e.preventDefault(); toRow(b.dataset.w || '');
});
/* ======================================================================
   HOME TOUR (1.69.0): four cards in the Stepper (shell.js), each lighting up a part of the page. It opens once, on the first visit
   after the site is set up (New Site Setup leaves "hl-tour-due"), and any time from Home Settings > Take the Tour.
   ====================================================================== */
function tour(){
  if (!window.HUB || !HUB.stepper || $('#hlTour')) return;
  HUB.langMore('help');
  const box = document.createElement('div'); box.id = 'hlTour'; box.className = 'hl-tour'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', tr('{page} Tour', { page: tr('Home') }));
  document.body.append(box);
  let lit = null;
  const spot = sel => { if (lit) lit.classList.remove('hl-spot'); lit = sel ? $$(sel).find(e => e.offsetParent || e.getClientRects().length) || null : null; if (lit) lit.classList.add('hl-spot'); };
  const close = () => { spot(null); box.remove(); try { localStorage.setItem('hl-tour', '1'); localStorage.removeItem('hl-tour-due'); } catch (x) { /* nothing kept */ } };
  const step = (title, p, sel) => ({ title, html: '<h3 class="hl-tour-h">' + tr(title) + '</h3><p class="hl-tour-p">' + tr(p) + '</p>', enter: () => spot(sel) });
  HUB.stepper(box, { kind: 'dots', frame: true, complete: 'Start', skip: close,
    steps: [
      step('Your Start Page', 'The clock, a greeting and your photo. A new photo comes with the arrow, or set your own in Edit.', '.clock'),
      step('The Bar', 'Every page is one click away: Links, Info, Cards, Tasks, Files and Tools. On Home it can stay hidden behind the corner button.', '#ix-bar, [data-ix="corner"]'),
      step('Widgets', 'Today, Countdown, Note, Calendar and more. Choose them under Edit › Widgets.', '#wChips:not([hidden]), #wDock:not([hidden]), .wcards, #editBtn'),
      step('Make It Yours', 'Settings › Appearance changes the theme, the colours and the glass. Edit changes this page.', '#editBtn, [data-ix="account"]')],
    done: '', onDone: close });
  box.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
}
$('#sTour')?.addEventListener('click', () => { closeSheet('settingsSheet'); setTimeout(tour, 250); });
try { if (localStorage.getItem('hl-tour-due') === '1') setTimeout(tour, 1800); } catch (x) { /* no storage: no tour */ }

/* ======================================================================
   START
   ====================================================================== */
renderWidgets();
// the pad needs the login's security token. (1.79.11) Opened from a saved or restored copy of the page (the app on a phone), it can arrive without the
// widgets although you are logged in: the answer here brings them in, so Home looks the same every time.
api('state').then(st => { CSRF = st.csrf || CSRF; if (st.admin && st.widgets && !WCFG) { setWidgets(st.widgets); return 'set'; } }).catch(() => {}).then(r => { if (WCFG && r !== 'set') loadWidgets(); });
// coming back to Home later (another tab, or the phone woke up): the tasks may have changed, and the date too
let wSeen = Date.now();
document.addEventListener('visibilitychange', () => {
  if (document.hidden || !WCFG || Date.now() - wSeen < 30000) return;
  wSeen = Date.now();
  if (wOn('weather') && (!WD.weather || WD.weather.saved < Date.now() / 1000 - 1800)) loadWeather();
  if (wOn('recent')) loadRecent(); if (wOn('files')) loadFilesW(); if (wOn('status')) loadStatus(); if (wOn('most')) loadMost();
  if (wOn('today') || wOn('calendar') || wOn('bills')) loadTasks(); else renderWidgets();
});
// ?bg=picsum | bing | wikimedia | wallhaven | artic | unsplash | pixabay | pixabay_video | upload  forces a source (handy for testing)
BG.start();
$('#nextBg').addEventListener('click', () => BG.next());
addEventListener('keydown', e => {
  if (/** @type {Element} */ (e.target).matches('input, textarea') || $$('dialog[open]').length) return;
  if (e.key.toLowerCase() === 'e' && !e.ctrlKey && !e.metaKey && !e.altKey) { if (editing) exitEdit(); else $('#editBtn').click(); }   // (1.82.1) also with Caps Lock on
  if (e.key === 'Escape' && editing) exitEdit();
});
})();
