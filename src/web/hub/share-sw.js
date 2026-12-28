// Share from your phone (1.61.0). When this site is added to the home screen, the phone's Share button lists it. The shared pictures,
// files, text or link arrive as a POST to web/hub/share-target; this service worker catches it in the browser, keeps the files in the
// browser's own storage (Cache "hub-share", on this device only, for a day at most), and opens the Files page, which asks what to do:
// Save to Files (locked in the browser like any upload), Open in Tools, or Discard. Nothing is sent to the server by this step.
//
// It also shows this device's notifications (1.89.10, Settings > Notifications): see the end of this file.
const CACHE = 'hub-share';
const KEEP_MS = 24 * 3600 * 1000;      // a share nobody picked up is dropped after a day
const MAX_BYTES = 300 * 1024 * 1024;   // one share, all files together
const root = new URL('../../', self.location);   // the site's folder (this file is web/hub/share-sw.js)

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (e) => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'POST' || u.origin !== self.location.origin || !u.pathname.endsWith('/web/hub/share-target')) return;   // everything else goes to the network, untouched
  e.respondWith(take(r));
});

async function sweep(cache) {
  for (const k of await cache.keys()) {
    if (!k.url.endsWith('/meta')) continue;
    const m = await (await cache.match(k)).json().catch(() => null);
    if (!m || Date.now() - m.t > KEEP_MS) await dropEntry(cache, k.url.split('/').slice(-2)[0]);
  }
}
async function dropEntry(cache, id) {
  for (const k of await cache.keys()) if (k.url.includes('/share-inbox/' + id + '/')) await cache.delete(k);
}

async function take(req) {
  const back = (v) => Response.redirect(new URL('web/files/?shared=' + v, root).href, 303);
  try {
    const fd = await req.formData();
    const files = fd.getAll('files').filter((f) => f && typeof f !== 'string');
    const str = (k) => String(fd.get(k) || '').slice(0, 4000);
    const size = files.reduce((n, f) => n + f.size, 0);
    if (size > MAX_BYTES) return back('toobig');
    if (!files.length && !str('text') && !str('url') && !str('title')) return back('none');
    const cache = await caches.open(CACHE);
    await sweep(cache);
    const id = Array.from(crypto.getRandomValues(new Uint8Array(10)), (b) => b.toString(16).padStart(2, '0')).join('');
    const at = (p) => new URL('web/hub/share-inbox/' + id + '/' + p, root).href;
    for (let i = 0; i < files.length; i++) await cache.put(at('f' + i), new Response(files[i], { headers: { 'Content-Type': files[i].type || 'application/octet-stream' } }));
    const meta = { id, t: Date.now(), title: str('title'), text: str('text'), url: str('url'), files: files.map((f) => ({ n: String(f.name || 'file').slice(0, 180), type: f.type || '', size: f.size })) };
    await cache.put(at('meta'), new Response(JSON.stringify(meta), { headers: { 'Content-Type': 'application/json' } }));
    return back(id);
  } catch (err) {
    return back('error');
  }
}

/* ---------- Notifications on this device ----------
   The site sends each one encrypted for this device (lib/push.php). t title, b text, u the page it opens (inside this site), g tag: a newer
   one with the same tag replaces the old; k {id, due, done, later} a task, which gets
   the buttons Done and Tomorrow, in the site's language, where the browser shows them. */
const site = (u) => { const x = new URL(String(u || ''), root); return x.href.startsWith(root.href) ? x.href : root.href; };   // never a page of another site
self.addEventListener('push', (e) => {
  let m = {}; try { m = e.data.json(); } catch (err) { /* nothing readable: the plain line below */ }
  e.waitUntil(self.registration.showNotification(m.t || 'Homebase Hub', {
    body: m.b || 'Something needs a look.', tag: m.g || 'hub', renotify: true, data: { u: site(m.u), k: m.k || null },
    icon: new URL('web/hub/core/assets/brand/logo-192.png', root).href,
    actions: m.k ? [{ action: 'done', title: m.k.done || 'Done' }, { action: 'tomorrow', title: m.k.later || 'Tomorrow' }] : [],
  }));
});
self.addEventListener('notificationclick', (e) => {
  const d = e.notification.data || {}; e.notification.close();
  e.waitUntil(e.action && d.k ? press(e.action, d) : openPage(d.u));
});
/* a button: marked on the server with this device's own login. Logged out, or no connection: the task opens instead. */
async function press(what, d) {
  try {
    const r = await fetch(new URL('web/hub/core/api.php?action=push_act', root), { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ do: what, id: d.k.id, due: d.k.due }) });
    if (r.ok && (await r.json()).ok) return;
  } catch (err) { /* below */ }
  await openPage(d.u);
}
/* an open window of this site goes there by itself (it answers when it does); otherwise a new one opens */
async function openPage(to) {
  const w = (await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).find((c) => c.url.startsWith(root.href));
  if (w) {
    const took = await new Promise((res) => {
      const ch = new MessageChannel(); ch.port1.onmessage = () => res(true); setTimeout(() => res(false), 600);
      w.postMessage({ hub: 'go', to }, [ch.port2]);
    });
    if (took) return w.focus();
  }
  return self.clients.openWindow(to);
}
