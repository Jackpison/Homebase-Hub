/*! Homebase Hub - https://github.com/Jackpison/Homebase-Hub
 * Copyright (C) 2026 Jackpison
 * SPDX-License-Identifier: GPL-3.0-only
 * This program is free software: you can redistribute it and/or modify it under the terms of the GNU General Public License
 * as published by the Free Software Foundation, version 3 of the License. It is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.
 * See the GNU General Public License (the LICENSE file) for more details.
 */
/* One worker for the whole site, with two jobs; its address says which are on (95-instant-pages-and-offline.js):
   ?action=sw              Offline Reading
   ?action=sw&fast=1       Faster Pages
   ?action=sw&fast=1&keep=1  both

   Faster Pages (1.89.12), for the owner's browser when it can't prepare pages ahead by itself (Safari, Firefox): it keeps the empty page
   layouts (the .html of Links, Info, Cards, Tasks, Files and Settings, the same for everyone) and their versioned scripts and styles in
   Cache "hub-pages", shows a layout at once and asks the server for it behind that. Never any of your data, and never Home (made by PHP).
   A reload always asks the server first. The page itself notices that the site was updated and has the layouts fetched again.

   Offline Reading (1.72.0). Only on a device where it was switched on (Settings > Overview > Start Here), and served by
   web/hub/core/api.php?action=sw so it may look after the whole site. It keeps, in this browser only (Cache "hub-offline"):
   the pages, their scripts and styles, and the last data of Home, Links, Info, Cards, Tasks and Files' list. Online, everything
   comes from the server as before (and the copy is refreshed); without a connection, the last copy is shown, read-only.
   Locked tabs, Cards and Files stay locked in the copy (the server only ever sends them scrambled). Log Out and switching it off
   delete the copy. Files themselves, pictures you upload and Tools are never kept here (Tools has its own). */
const CACHE = 'hub-offline';
const root = new URL('../../../', self.location);   // the site's folder (this script is web/hub/core/api.php?action=sw)
const WHAT = new URL(self.location.href).searchParams, FAST = WHAT.has('fast'), KEEP = !FAST || WHAT.has('keep');
const PAGES = 'hub-pages', LAYOUT = /^web\/(links|info|cards|tasks|files|settings)\/$/;
const WAIT_MS = 4000;                               // a slow answer counts as none: show the copy instead
// the data each page loads, by its address inside the site (query parts that only stop caching are dropped from the key)
const DATA = [/^web\/links\/api\.php\?action=get$/, /^web\/info\/api\.php$/, /^web\/cards\/api\.php$/, /^web\/tasks\/api\.php$/,
  /^web\/files\/api\.php\?action=list$/, /^web\/home\/api\.php\?action=state$/, /^web\/hub\/core\/api\.php\?action=state$/,
  /^web\/hub\/core\/assets\/brand\/[\w.-]+\.(png|svg|ico)$/, /^web\/hub\/media\/brand\/logo-[a-z0-9]+\.(png|jpg|webp|gif|ico)$/];   // the logo in the bar

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));
self.addEventListener('message', (e) => {
  if (e.data === 'clear') e.waitUntil(caches.delete(CACHE));
  else if (e.data && e.data.warm && FAST) e.waitUntil(warm(e.data.warm));
  else if (e.data && e.data.keep && KEEP) e.waitUntil(keep(e.data.keep));
});
/* (1.72.0) a page that loaded before this worker looked after it (the page where Offline Reading was switched on, or one that loaded
   while the worker was still starting) sends what it loaded: its own address and its files and data. Each is kept by the same rules as
   above; what is kept already is left alone. */
async function keep(o) {
  const c = await caches.open(CACHE), list = [[o.page, 'navigate']].concat((Array.isArray(o.more) ? o.more : []).slice(0, 80).map((x) => [x, 'cors']));
  for (const [a, mode] of list) {
    let u; try { u = new URL(String(a), root); } catch (e) { continue; }
    u.hash = '';
    const k = kind({ method: 'GET', mode }, u);
    if (!k || (mode === 'navigate') !== (k === 'page') || await c.match(keyOf(u))) continue;
    try {
      const r = await fetch(u.href, { credentials: 'same-origin' });
      if (r.ok && r.type === 'basic' && !r.redirected) await c.put(keyOf(u), r);
    } catch (e) { /* no connection: nothing to keep */ }
  }
}

/* the key a request is kept under: its full address without t= (a time stamp) and ih= (Info's icon check). Always a full address:
   a relative one would be read from this script's own folder. */
function keyOf(u) {
  const p = new URLSearchParams(u.search); p.delete('t'); p.delete('ih');
  const q = p.toString();
  return u.origin + u.pathname + (q ? '?' + q : '');
}
function kind(req, u) {
  if (req.method !== 'GET' || u.origin !== root.origin || !u.pathname.startsWith(root.pathname)) return '';
  const k = keyOf(u).slice(root.href.length);   // the address inside the site
  if (/^web\/tools\//.test(k) || /^web\/hub\/media\/(?!brand\/)/.test(k) || /^web\/home\/(photos|uploads|starter)\//.test(k)) return '';   // Tools has its own; pictures can be big
  if (req.mode === 'navigate') return 'page';
  if (DATA.some((r) => r.test(k))) return 'data';
  if (/\.(css|js|svg|png|woff2?)$/.test(u.pathname) && /[?&]v=/.test(u.search)) return 'asset';   // a versioned file never changes
  return '';
}
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url), k = kind(e.request, u);
  if (!k) return;   // everything else goes to the network, untouched
  if (FAST && k === 'page' && LAYOUT.test(keyOf(u).slice(root.href.length)) && !again(e.request)) { e.respondWith(layout(e, u)); return; }
  if (!KEEP && k !== 'asset') return;
  e.respondWith(k === 'asset' ? asset(e.request, u) : fresh(e.request, u, e.clientId || e.resultingClientId));
});
async function asset(req, u) {
  const c = await caches.open(KEEP ? CACHE : PAGES), hit = await c.match(keyOf(u));
  if (hit) return hit;
  const r = await fetch(req);
  if (r.ok) c.put(keyOf(u), r.clone()).catch(() => {});
  return r;
}
/* the network first; its answer is kept for next time. No answer within WAIT_MS (or none at all): the kept copy, and the page is told */
async function fresh(req, u, client) {
  const c = await caches.open(CACHE), key = keyOf(u);
  const net = fetch(req).then((r) => { if (r.ok && r.type === 'basic') c.put(key, r.clone()).catch(() => {}); return r; });
  const late = new Promise((res) => setTimeout(() => res(null), WAIT_MS));
  try {
    const r = await Promise.race([net, late]);
    if (r) return r;
  } catch (e) { /* no connection: the copy below */ }
  const hit = await c.match(key);
  if (!hit) return net;   // nothing kept: wait for the network after all (or its error)
  tell(client);
  return hit;
}
async function tell(id) {
  const list = id ? [await self.clients.get(id)] : await self.clients.matchAll({ type: 'window' });
  list.forEach((w) => { if (w) w.postMessage({ hub: 'offline' }); });
}

/* ---------- Faster Pages ---------- */
const again = (req) => req.cache === 'reload' || req.cache === 'no-cache' || req.cache === 'no-store';   // Reload was pressed
const isLayout = (r) => r.ok && r.type === 'basic' && !r.redirected && /^text\/html/i.test(r.headers.get('Content-Type') || '');
/* the kept layout at once, and the server's behind it for next time; nothing kept yet: the server's */
async function layout(e, u) {
  const c = await caches.open(PAGES), key = keyOf(u), hit = await c.match(key);
  if (hit) { e.waitUntil(renew(c, u, e.resultingClientId || e.clientId)); return hit; }
  if (KEEP) return fresh(e.request, u, e.clientId || e.resultingClientId);
  const r = await fetch(e.request);
  if (isLayout(r)) c.put(key, r.clone()).catch(() => {});
  return r;
}
async function renew(c, u, client) {
  let r; try { r = await fetch(u.href, { credentials: 'same-origin', cache: 'no-cache' }); } catch (x) { return; }   // no connection: the page says so itself
  if (isLayout(r)) return c.put(keyOf(u), r).catch(() => {});
  if (r.status >= 500) return;   // a hiccup of the server: the layout is still good
  await c.delete(keyOf(u));      // the server no longer gives this page (a login of the host, a redirect): show what it does give
  const w = client && await self.clients.get(client); if (w) w.postMessage({ hub: 'gone' });
}
/* the other pages of the bar, one after the other, so the first visit is fast too. Their scripts and styles come along. */
async function warm(list) {
  const c = await caches.open(PAGES), files = await caches.open(KEEP ? CACHE : PAGES);
  for (const a of (Array.isArray(list) ? list : []).slice(0, 8)) {
    let u; try { u = new URL(String(a), root); } catch (x) { continue; }
    if (u.origin !== root.origin || !LAYOUT.test(u.href.slice(root.href.length)) || await c.match(u.href)) continue;
    try {
      const r = await fetch(u.href, { credentials: 'same-origin' }); if (!isLayout(r)) continue;
      const html = await r.clone().text();
      for (const m of html.matchAll(/<(?:script|link)\b[^>]*?\b(?:src|href)="([^"]+\?v=[^"]+)"/g)) {
        const f = new URL(m[1].replace(/&amp;/g, '&'), u.href);
        if (kind({ method: 'GET', mode: 'cors' }, f) !== 'asset' || await files.match(keyOf(f))) continue;
        const x = await fetch(f.href, { credentials: 'same-origin' }); if (x.ok) await files.put(keyOf(f), x);
      }
      await c.put(u.href, r);   // last: a layout is kept only with its files
    } catch (x) { return; }     // no connection: another time
  }
}
