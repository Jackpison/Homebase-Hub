/* The live demo: this service worker answers every request under demo/ with the real site, its PHP code running in the visitor's own browser.
   No server is involved and nothing leaves the browser. Each visitor has their own copy with invented data: kept in this browser
   (IndexedDB), deleted by Start Over, and made fresh when it is older than a day or comes from another version.
   Built by scripts/website/make-demo.py, which fills in BUILD. The pages' scripts, styles and pictures come straight from the website. */
import { PHP, PHPRequestHandler, loadPHPRuntime } from '@php-wasm/universal';
import * as loader from './node_modules/@php-wasm/web-8-4/asyncify/php_8_4.js';

const BUILD = __BUILD__, WASM_SIZE = __WASM_SIZE__, CSP = __CSP__;   // the version and a fingerprint, the size of php.wasm, each page's security policy
const ROOT = new URL('./', self.location.href), DOC = '/site', DAY = 864e5, PASSWORD = 'homebase-demo';
const KEEP = [DOC + '/site-data', DOC + '/web/hub/media'];           // the visitor's data: everything else is the app itself
const RENEW = 250;                                                    // PHP starts again after this many requests, so memory does not grow

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

/* ---------- the visitor's copy, in IndexedDB ---------- */
const db = () => new Promise((ok, no) => {
  const r = indexedDB.open('homebase-hub-demo', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('files');
  r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
});
async function store(mode, work) {
  const d = await db();
  try {
    return await new Promise((ok, no) => { const t = d.transaction('files', mode), out = work(t.objectStore('files')); t.oncomplete = () => ok(out && 'result' in out ? out.result : out); t.onerror = t.onabort = () => no(t.error); });
  } finally { d.close(); }
}
const loadCopy = () => store('readonly', s => { const o = {}; s.openCursor().onsuccess = e => { const c = e.target.result; if (c) { o[c.key] = c.value; c.continue(); } }; return { get result() { return o; } }; });

/* ---------- cookies: a page cannot set them through a service worker, so the demo keeps the login itself ---------- */
class Jar {
  constructor(c) { this.c = c || {}; }
  rememberCookiesFromResponseHeaders(h) {
    for (const line of h['set-cookie'] || []) {
      const [pair, ...at] = line.split(';'), i = pair.indexOf('='), n = pair.slice(0, i).trim(), v = pair.slice(i + 1).trim();
      const gone = at.some(x => { const [k, y] = x.trim().split('='); return (/^max-age$/i.test(k) && +y <= 0) || (/^expires$/i.test(k) && Date.parse(y) < Date.now()); });
      if (gone || !v) delete this.c[n]; else this.c[n] = v;
    }
  }
  getCookieRequestHeader() { return Object.entries(this.c).map(([k, v]) => k + '=' + v).join('; '); }
}

/* ---------- starting PHP with the site in it ---------- */
let site = null, told = null;   // the running site (a promise), and who hears how far it is
const tell = o => { if (told) told.postMessage(o); };

async function wasm() {
  const r = await fetch(new URL('php.wasm?v=' + BUILD, ROOT)); if (!r.ok) throw new Error('php.wasm: ' + r.status);
  let n = 0;
  const count = new TransformStream({ transform(x, c) { n += x.length; tell({ part: Math.min(1, n / WASM_SIZE) }); c.enqueue(x); } });
  return new Response(r.body.pipeThrough(count), { headers: { 'Content-Type': 'application/wasm' } });
}

async function start(fresh) {
  const pack = fetch(new URL('site.json?v=' + BUILD, ROOT)).then(r => { if (!r.ok) throw new Error('site.json: ' + r.status); return r.json(); });
  let FS = null;
  const id = await new Promise((ok, no) => loadPHPRuntime(loader, {
    onRuntimeInitialized: rt => { FS = rt.FS; },
    instantiateWasm(info, done) { wasm().then(r => WebAssembly.instantiateStreaming(r, info)).then(r => done(r.instance, r.module)).catch(no); return {}; }
  }).then(ok, no));
  const php = new PHP(id), files = await pack;
  const put = (p, v) => { const d = p.slice(0, p.lastIndexOf('/')); if (!php.isDir(d)) php.mkdir(d); php.writeFile(p, v); };
  for (const [p, v] of Object.entries(files.text)) put(DOC + '/' + p, v);
  for (const [p, v] of Object.entries(files.seed)) put('/seed/' + p, v);
  for (const p of files.names) put(DOC + '/' + p, '');   // the other files of the app, empty: PHP only looks whether they are there (Home's photos)
  for (const d of files.dirs) if (!php.isDir(DOC + '/' + d)) php.mkdir(DOC + '/' + d);

  let copy = fresh ? {} : await loadCopy().catch(() => ({})), meta = copy['#'];
  if (!meta || meta.build !== BUILD || Date.now() - meta.made > DAY) { copy = {}; meta = null; }
  const jar = new Jar(meta && meta.cookies), s = { php, FS, jar, files, seen: new Map(), made: meta ? meta.made : Date.now(), count: 0, line: Promise.resolve() };
  s.handler = new PHPRequestHandler({ php, documentRoot: DOC, absoluteUrl: ROOT.href.replace(/\/$/, ''), cookieStore: jar });
  if (meta) {
    for (const [p, v] of Object.entries(copy)) if (p !== '#') { if (v === null) { if (!php.isDir(p)) php.mkdir(p); } else put(p, v); }
    look(s, (p, k) => s.seen.set(p, k));
  } else {
    await store('readwrite', x => x.clear()).catch(() => {});
    await seed(s); await save(s);
  }
  return s;
}

/* A new copy: the real first setup, then the invented example data (due dates and times count from today). */
async function seed(s) {
  tell({ step: 'Filling in the example data' });
  for (const [p, b] of Object.entries(s.files.icons)) { const f = DOC + '/' + p, d = f.slice(0, f.lastIndexOf('/')); if (!s.php.isDir(d)) s.php.mkdir(d); s.php.writeFile(f, Uint8Array.from(atob(b), c => c.charCodeAt(0))); }
  const api = async (path, body, csrf) => {
    const r = await s.handler.request({ url: new URL(path, ROOT).href, method: body ? 'POST' : 'GET', body: body && new TextEncoder().encode(JSON.stringify(body)),
      headers: { 'user-agent': navigator.userAgent, host: ROOT.host, 'content-type': 'application/json', 'x-hub-csrf': csrf || '', 'x-requested-with': 'bookmarks' } });
    return JSON.parse(r.text);
  };
  const f = DOC + '/site-data/core/SETUP-CODE.php'; await api('web/hub/core/api.php?action=state');   // a release before 1.89.9 asks for the code it wrote here
  const code = s.php.fileExists(f) ? s.php.readFileAsText(f).match(/[A-Z0-9]{4}-[A-Z0-9]{4}/)[0] : '';
  const done = await api('web/hub/core/api.php?action=setup', { code, password: PASSWORD });
  const csrf = done.csrf || (await api('web/hub/core/api.php?action=state')).csrf;
  const { links, tasks } = JSON.parse(s.php.readFileAsText('/seed/data.json')), day = n => { const d = new Date(Date.now() + n * DAY); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };
  await api('web/links/api.php?action=save', { data: links }, csrf);
  await api('web/tasks/api.php', { action: 'save', rev: 0, tasks: tasks.map(t => ({ ...t, due: day(t.due) })) }, csrf);
  s.php.writeFile('/seed/zone.txt', Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC');
  for (const f of ['seed', 'seed_demo', 'seed_visits', 'seed_home']) {   // each on its own, as from a command line: "php seed_home.php /site dock"
    const r = await s.php.run({ code: `<?php $argv = ['', '${DOC}', 'dock']; require '/seed/${f}.php';` });
    if (r.exitCode) throw new Error('The example data could not be made: ' + (r.errors || r.text).slice(0, 200));
  }
}

/* ---------- after a request: what changed goes to IndexedDB ---------- */
function look(s, each) {
  const walk = d => {
    each(d, '/');
    for (const n of s.FS.readdir(d)) {
      if (n === '.' || n === '..') continue;
      const p = d + '/' + n, st = s.FS.stat(p);
      if (s.FS.isDir(st.mode)) walk(p); else each(p, st.size + ':' + +st.mtime);
    }
  };
  for (const d of KEEP) if (s.php.isDir(d)) walk(d);
}
async function save(s) {
  const now = new Map(), put = []; look(s, (p, k) => { now.set(p, k); if (s.seen.get(p) !== k) put.push(p); });
  const gone = [...s.seen.keys()].filter(p => !now.has(p)), cookies = JSON.stringify(s.jar.c);
  if (!put.length && !gone.length && cookies === s.cookies) return;
  const data = put.map(p => [p, now.get(p) === '/' ? null : s.php.readFileAsBuffer(p).slice()]);
  s.seen = now; s.cookies = cookies;
  await store('readwrite', x => { for (const [p, v] of data) x.put(v, p); for (const p of gone) x.delete(p); x.put({ build: BUILD, made: s.made, cookies: { ...s.jar.c } }, '#'); });
}

const get = fresh => { if (!site || fresh) { const p = site = start(fresh); p.catch(() => { if (site === p) site = null; }); } return site; };

/* one request at a time: PHP here is a single program */
async function inLine(work) {
  const s = await get(), turn = s.line.then(() => work(s)); s.line = turn.catch(() => {}); return turn;
}

/* ---------- what a page in a browser cannot do ---------- */
const NOT_HERE = /^(notify_(test|find|run|backup|today)|gh_(check|install|auto)|update_(check|chunk|apply)|health_(update|verify)|cloud_(save|test|run|list|fetch)|push_(on|test|act)|favicon|tg_hook|files_(scan|delete))$/;
const WHY = 'This needs a real server, so it is not in the demo.';
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });

const dress = html => { const tag = '<link rel="stylesheet" href="' + ROOT.pathname + 'demo-bar.css?v=' + BUILD + '"><script src="' + ROOT.pathname + 'demo-bar.js?v=' + BUILD + '" defer></script>', i = html.lastIndexOf('</body>'); return i < 0 ? html + tag : html.slice(0, i) + tag + html.slice(i); };

async function answer(req, u, rel) {
  if (!/\.php$/.test(rel) && rel !== '') {   // a page that is plain HTML
    const s = await get(), page = rel.replace(/\/$/, '') + (/\.html$/.test(rel) ? '' : '/index.html'), app = page.split('/')[1];
    const html = s.files.text[page]; if (html === undefined) return fetch(req);
    if (!/(\/|\.html)$/.test(rel)) return Response.redirect(u.href.replace(/([^/?#]+)(?=$|[?#])/, '$1/'), 301);
    return new Response(dress(html), { headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...(CSP[app] ? { 'Content-Security-Policy': CSP[app] } : {}) } });
  }
  if (/^web\/hub\/core\/api\.php$/.test(rel) && NOT_HERE.test(u.searchParams.get('action') || '')) return json({ ok: false, error: WHY });
  const push = /^web\/hub\/core\/api\.php$/.test(rel) && u.searchParams.get('action') === 'push';   // Settings > Notifications: the page shows, and says that here it can not send
  const body = /^(GET|HEAD)$/.test(req.method) ? undefined : new Uint8Array(await req.arrayBuffer());
  const headers = { ...Object.fromEntries(req.headers), 'user-agent': navigator.userAgent, host: u.host };
  return inLine(async s => {
    const r = await s.handler.request({ url: u.href.split('#')[0], method: req.method, headers, body });
    const h = new Headers(); for (const [k, v] of Object.entries(r.headers)) if (!/^(set-cookie|speculation-rules|x-powered-by)$/.test(k)) for (const x of v) h.append(k, x);
    await save(s).catch(() => {});   // private windows may refuse: the demo still works, only shorter
    if (++s.count >= RENEW) site = null;   // the next request starts PHP again from the copy
    const empty = /^(204|304)$/.test(String(r.httpStatusCode)), page = req.mode === 'navigate' && /text\/html/.test(h.get('content-type') || '');
    if (page || push) h.delete('content-length');
    return new Response(empty ? null : page ? dress(r.text) : push ? JSON.stringify({ ...JSON.parse(r.text), note: WHY }) : r.bytes, { status: r.httpStatusCode, headers: h });
  });
}

const TYPES = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', svg: 'image/svg+xml', ico: 'image/x-icon', mp4: 'video/mp4', webm: 'video/webm' };
async function media(rel) {
  const s = await get(), p = DOC + '/' + decodeURIComponent(rel), type = TYPES[p.split('.').pop().toLowerCase()];
  if (!type || /\.\./.test(p) || !s.php.fileExists(p) || s.php.isDir(p)) return new Response('Not found', { status: 404 });
  return new Response(s.php.readFileAsBuffer(p).slice(), { headers: { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'" } });
}

self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (!u.href.startsWith(ROOT.href)) return;
  const rel = u.pathname.slice(ROOT.pathname.length), nav = e.request.mode === 'navigate';
  if (/^web\/hub\/media\/./.test(rel)) return e.respondWith(media(rel));   // icons, and pictures the visitor added
  if (!/\.php$/.test(rel) && !nav) return;                                 // scripts, styles and pictures of the app: from the website
  if (nav && /\.(?!php$|html$)[a-z0-9]+$/.test(rel)) return;
  e.respondWith(answer(e.request, u, rel).catch(x => { console.error('Demo:', x); return nav ? new Response('<!doctype html><meta charset="utf-8"><title>Demo</title><p>The demo stopped. <a href="' + ROOT.pathname + 'start.html?again">Start it again</a>.</p>', { status: 500, headers: { 'Content-Type': 'text/html' } }) : json({ ok: false, error: 'The demo stopped. Load the page again.' }, 500); }));
});

self.addEventListener('message', e => {
  const port = e.ports[0]; if (!port || !e.data) return;
  if (e.data.demo === 'start' || e.data.demo === 'over') {
    told = port; e.waitUntil(get(e.data.demo === 'over').then(() => port.postMessage({ ok: true }), x => port.postMessage({ error: String(x && x.message || x) })).finally(() => { if (told === port) told = null; }));
  }
});
