/*! Homebase Hub - https://github.com/Jackpison/Homebase-Hub
 * Copyright (C) 2026 Jackpison
 * SPDX-License-Identifier: GPL-3.0-only
 * This program is free software: you can redistribute it and/or modify it under the terms of the GNU General Public License
 * as published by the Free Software Foundation, version 3 of the License. It is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.
 * See the GNU General Public License (the LICENSE file) for more details.
 */
/* Files: your files, locked in this browser before they are sent (see web/files/lib.php for what the server keeps).
   Every file has its own random key (FK). The file is cut into 2 MB pieces, each locked with FK (AES-256-GCM; the piece number and the
   piece count are part of what is checked, so a piece can not be moved, repeated or cut off). FK is kept next to the file, locked with
   your site key (HubSite, shell.js). Names, types, sizes and dates are locked with the site key too.
   A share link holds the token and, after the #, FK: browsers never send the part after # to the server. */
// @ts-check
(() => {
"use strict";
/** @type {(id: string) => any} the page's own elements: they are all in index.html */
const $ = id => document.getElementById(id);
/** @typedef {any} Loose */
const why = e => (e instanceof Error ? e.message : String(e));
const HF = HUB.fetch;
const toast = (m, bad) => window.HUB ? HUB.toast(m, bad) : alert(m);
const V = window.HubVault, SITE = window.HubSite;
const tr = HUB.tr, trm = HUB.trm, LOC = HUB.loc; HUB.trDom(document);   // (1.90.0) the site's language
const PIECE = 2 * 1024 * 1024, OVER = 28;   // a piece is locked into iv (12) + the same bytes + tag (16)
const te = new TextEncoder();

/* ---------- small helpers ---------- */
const NS = "http://www.w3.org/2000/svg";
const ICONS = {
  folder: "M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z",
  file: "M6 3h9l4 4v14H6zM14 3v5h5",
  image: "M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M9 9.5h.01",
  video: "M3 6h13v12H3zM16 10l5-3v10l-5-3z",
  audio: "M9 18V6l10-2v12M9 18a3 3 0 1 1-3-3 3 3 0 0 1 3 3zM19 16a3 3 0 1 1-3-3 3 3 0 0 1 3 3z",
  pdf: "M6 3h9l4 4v14H6zM14 3v5h5M9 14h6M9 17h4",
  text: "M6 3h9l4 4v14H6zM14 3v5h5M9 12h6M9 15h6M9 18h4",
  zip: "M6 3h9l4 4v14H6zM14 3v5h5M11 8h2M11 11h2M11 14h2M10 17h4v3h-4z",
  more: "M6 12h.01M12 12h.01M18 12h.01",
  down: "M12 4v12M7 11l5 5 5-5M5 20h14",
  share: "M18 8a3 3 0 1 0-3-3M6 15a3 3 0 1 0 0 .01M18 22a3 3 0 1 0 0-.01M8.6 13.5l6.8 4M15.4 6.5l-6.8 4",
  link: "M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1",
  trash: "M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3",
  back: "M3 12a9 9 0 1 0 3-6.7M3 4v5h5",
  move: "M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM10 13h6M13.5 10.5l2.5 2.5-2.5 2.5",
  edit: "M13 21h8M15 5l4 4M16.376 3.622a1 1 0 0 1 3.002 3.002L7.368 18.635a2 2 0 0 1-.855.506l-2.872.838a.5.5 0 0 1-.62-.62l.838-2.872a2 2 0 0 1 .506-.854z",
  x: "M6 6l12 12M18 6L6 18",
  lock: "M5 11h14v10H5zM8 11V8a4 4 0 0 1 8 0v3",
  up: "M12 16V4M7 9l5-5 5 5M5 20h14",
  star: "M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.7-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z"
};
const svg = (name, cls) => { const s = document.createElementNS(NS, "svg"); s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("aria-hidden", "true"); if (cls) s.setAttribute("class", cls); const p = document.createElementNS(NS, "path"); p.setAttribute("d", ICONS[name] || ICONS.file); s.appendChild(p); return s; };
const h = (tag, attrs, ...kids) => {
  const e = document.createElement(tag);
  for (const k in (attrs || {})) { const v = attrs[k]; if (v === false || v == null) continue; if (k === "class") e.className = v; else if (k === "text") e.textContent = v; else if (k.startsWith("on")) e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? "" : v); }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(String(c)));
  return e;
};
const fmt = n => { if (n == null) return ""; const u = ["B", "KB", "MB", "GB", "TB"]; let i = 0; while (n >= 1024 && i < 4) { n /= 1024; i++; } return (i ? (n >= 100 ? n.toFixed(0) : n.toFixed(1)).replace(/\.0$/, "") : String(n)) + " " + u[i]; };
/** (1.80.4) the list's date: 15/11/2026 9:29pm */
const stamp = ms => { try { const d = new Date(ms); if (LOC) return d.toLocaleString(LOC, { dateStyle: "short", timeStyle: "short" }); const h12 = d.getHours() % 12 || 12; return d.getDate() + "/" + (d.getMonth() + 1) + "/" + d.getFullYear() + " " + h12 + ":" + String(d.getMinutes()).padStart(2, "0") + (d.getHours() < 12 ? "am" : "pm"); } catch (e) { return ""; } };
const when = ms => { try { return new Date(ms).toLocaleDateString(LOC, { day: "numeric", month: "short", year: "numeric" }); } catch (e) { return ""; } };
const b64 = u => V.b64(u), ub64 = s => V.ub64(s);
const b64u = u => b64(u).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const ext = n => { const m = /\.([A-Za-z0-9]{1,8})$/.exec(n || ""); return m ? m[1].toLowerCase() : ""; };
const KINDS = {
  image: ["png", "jpg", "jpeg", "gif", "webp", "avif", "bmp", "svg", "heic", "heif"], video: ["mp4", "webm", "mov", "m4v", "ogv"], audio: ["mp3", "m4a", "wav", "ogg", "oga", "flac", "aac", "opus"],
  pdf: ["pdf"], text: ["txt", "md", "csv", "json", "log", "xml", "html", "css", "js", "py", "php", "sh", "yml", "yaml", "ini", "tsv", "rtf", "ics", "vcf"], zip: ["zip", "7z", "rar", "tar", "gz"]
};
const MIME = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", avif: "image/avif", heic: "image/heic", heif: "image/heif", bmp: "image/bmp", svg: "image/svg+xml", mp4: "video/mp4", webm: "video/webm", mov: "video/quicktime", m4v: "video/mp4", ogv: "video/ogg",
  mp3: "audio/mpeg", m4a: "audio/mp4", wav: "audio/wav", ogg: "audio/ogg", oga: "audio/ogg", flac: "audio/flac", aac: "audio/aac", opus: "audio/ogg", pdf: "application/pdf" };
const kindOf = n => { const e = ext(n); for (const k in KINDS) if (KINDS[k].includes(e)) return k; return "file"; };
const PREVIEW_MAX = 80 * 1024 * 1024;

/* ---------- state ---------- */
/** @type {{ items: any[], shares: any[], settings: any, usage: number, free: number | null, max: number | null }} */
let D = { items: [], shares: [], settings: { limit: 5368709120, shares: true, trashDays: 30, view: "list", sort: "name" }, usage: 0, free: null, max: null };
let byId = new Map();
const MC = new Map();   // locked text -> what it says (names do not change under an id, so each is opened once)
let unlocked = false, noPass = false, cwd = "", tab = "files", q = "";
const sel = new Set();
let started = false;
/** (1.80.0) the keyboard cursor, the row a Shift-click range starts from, and the search filters */
let lpHit = 0;
let cur = "", anchor = "", kindF = "", sizeF = "", dateF = "", everywhere = true;

/** (1.86.20) why a request failed: the shell's one message for every page (the server's own words first)
 * @param {number} status @param {string} [error] @param {string} [what] @returns {string} */
const failMsg = (status, error, what) => window.HUB && HUB.failWhy ? HUB.failWhy(status, error, what) : (error || (status ? "The server answered " + status + "." : "Can't reach the server.")) + (what && !error ? " " + what : "");
const post = async (action, body) => {
  for (let tries = 0; tries < 2; tries++) {
    let r;
    try { r = await HF("api.php?action=" + action, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body || {}) }); }
    catch (e) { return { ok: false, error: "Can't reach the server. Nothing was changed." }; }
    let odd = false;
    const j = await r.json().catch(() => { odd = true; return { ok: false }; });
    if ((r.status === 401 || r.status === 403) && window.HUB && tries === 0) { try { await HUB.login("You were logged out. Log in to continue."); await HUB.ready(); continue; } catch (e) { return { ok: false, error: "You are logged out." }; } }
    if ((odd || !r.ok) && !j.error) { j.ok = false; j.error = failMsg(r.status, ""); }   // (1.86.20) a host's limit or firewall answered instead: say which
    j._s = r.status; return j;
  }
  return { ok: false, error: "You are logged out." };
};

function apply(j) {
  D = j; byId = new Map(j.items.map(i => [i.id, i]));
  document.title = (j.settings && j.settings.title) || tr("Files");   // (1.84.14) Page Title, as on the other pages
  for (const id of [...sel]) if (!byId.has(id) || byId.get(id).del > 0 !== (tab === "trash")) sel.delete(id);
}
const live = () => D.items.filter(i => !i.up && i.del === 0);
const trashed = () => D.items.filter(i => !i.up && i.top && i.del > 0);
const meta = i => MC.get(i.m) || null;
const nameOf = i => { const m = meta(i); return m ? m.n : (i.t === "d" ? tr("Folder") : tr("Locked file")); };
const sizeOf = i => { const m = meta(i); return i.t === "f" ? (m ? m.s : Math.max(0, i.z - i.c * OVER)) : null; };
const dateOf = i => { const m = meta(i); return m && m.mt ? m.mt : i.at * 1000; };

async function names() {
  let key = null;
  try { key = await SITE.key({ ask: false }); } catch (e) { key = null; }
  unlocked = !!key;
  if (!unlocked) return;
  const todo = D.items.filter(i => !MC.has(i.m));
  for (let k = 0; k < todo.length; k += 150) {
    await Promise.all(todo.slice(k, k + 150).map(async i => { try { MC.set(i.m, await SITE.openJson(i.m)); } catch (e) { /* stays locked */ } }));
  }
}
async function ensureKey() {
  try {
    await SITE.key();
    if (!unlocked) { unlocked = true; noPass = false; await names(); render(); }
    return true;
  } catch (err) {
    const e = /** @type {any} */ (err);
    if (e && e.code === "nopass") { noPass = true; render(); }
    else if (e && e.code === "insecure") toast("Files need a secure (https) connection to lock your files.", true);
    else if (e && e.code === "login" && window.HUB) HUB.login("Log in to open Files.").catch(() => {});
    else if (!e || e.code !== "cancel") toast((e && e.message) || "Could not unlock.", true);
    return false;
  }
}

/* ---------- crypto of one file ---------- */
const aad = (i, n) => { const a = new Uint8Array(8), v = new DataView(a.buffer); v.setUint32(0, i); v.setUint32(4, n); return a; };
const fileKey = (raw, use) => crypto.subtle.importKey("raw", raw, "AES-GCM", false, use);
async function lockPiece(fk, plain, i, n) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: aad(i, n) }, fk, plain));
  const out = new Uint8Array(12 + ct.length); out.set(iv); out.set(ct, 12); return out;
}
async function openPiece(fk, data, i, n) {
  if (data.length < 28) throw new Error("short");
  return crypto.subtle.decrypt({ name: "AES-GCM", iv: data.subarray(0, 12), additionalData: aad(i, n) }, fk, data.subarray(12));
}
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crcUp = (c, u) => { c ^= 0xFFFFFFFF; for (let i = 0; i < u.length; i++) c = CRC[(c ^ u[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
async function rawKeyOf(item) { return ub64(await SITE.open(item.k)); }

/* (1.80.2) Keep on This Device: the file's locked pieces (the same bytes the server holds) are copied into this browser's storage, so the file opens with no
   connection. Opening one still needs your key unlocked on this device. The last list is kept too (only while a file is kept) so the page can show names offline. */
let offView = false;
const OFF = "hub-files-offline", OFFSET = new Set(), offUrl = (id, n) => new URL("api.php?action=chunk&id=" + id + "&n=" + n, location.href).href, offMark = id => new URL("api.php?kept=" + id, location.href).href, offList = () => new URL("api.php?action=list", location.href).href;
const offCache = () => ("caches" in window ? caches.open(OFF).catch(() => null) : Promise.resolve(null));
const offReading = () => { try { return localStorage.getItem("hub-offline") === "1"; } catch (e) { return true; } };
async function offScan() { OFFSET.clear(); const c = await offCache(); if (!c) return; for (const r of await c.keys()) { const m = /api\.php\?kept=([A-Za-z0-9_-]+)$/.exec(r.url); if (m) OFFSET.add(m[1]); } }
async function offKeep(i) {
  const c = await offCache(); if (!c) { toast("This browser cannot keep files offline.", true); return; }
  toast("Keeping " + nameOf(i) + " on this device…");
  try {
    for (let n = 0; n < i.c; n++) { const r = await HF("api.php?action=chunk&id=" + i.id + "&n=" + n, { cache: "no-store" }); if (!r.ok) throw new Error("Could not download (" + r.status + ")."); await c.put(offUrl(i.id, n), r); }
    await c.put(offMark(i.id), new Response("1")); OFFSET.add(i.id); toast(nameOf(i) + (offReading() ? " is kept on this device." : " is kept on this device. Turn on Offline Reading in Settings so this page opens with no connection too.")); offSaveList();
  } catch (e) { for (let n = 0; n < i.c; n++) await c.delete(offUrl(i.id, n)); toast((e && /** @type {any} */ (e).message) || "Could not keep it.", true); }
  finally { render(); }
}
async function offDrop(ids) { const c = await offCache(); if (!c) return; for (const id of ids) { const i = byId.get(id); for (let n = 0; n < ((i && i.c) || 1); n++) await c.delete(offUrl(id, n)); await c.delete(offMark(id)); OFFSET.delete(id); } if (!OFFSET.size) await c.delete(offList()); }
async function offSaveList() { const c = await offCache(); if (c && OFFSET.size) try { await c.put(offList(), new Response(JSON.stringify(D), { headers: { "Content-Type": "application/json" } })); } catch (e) { /* the list is a convenience */ } }
async function offGet(id, n) { const c = await offCache(); return c ? c.match(offUrl(id, n)) : undefined; }
/* A whole file, opened: {blob, crc, size}. Pieces are fetched one after the other, so a big file never has two copies in memory. */
async function readFile(item, type, onBytes) {
  const raw = await rawKeyOf(item), fk = await fileKey(raw, ["decrypt"]); raw.fill(0);
  const parts = []; let crc = 0, size = 0;
  for (let i = 0; i < item.c; i++) {
    /** @type {Response | undefined} */ let r;
    try { r = await HF("api.php?action=chunk&id=" + item.id + "&n=" + i, { cache: "no-store" }); } catch (e) { r = undefined; }
    if (!r || (!r.ok && r.status >= 500)) { const k = await offGet(item.id, i); if (k) r = k; }
    if (!r) throw new Error("No connection, and this file is not kept on this device.");
    if (!r.ok) throw new Error(r.status === 404 ? "A piece of this file is missing on the server." : "Could not download (" + r.status + ").");
    const plain = new Uint8Array(await openPiece(fk, new Uint8Array(await r.arrayBuffer()), i, item.c).catch(() => { throw new Error("This file did not open: it was changed, or your key does not fit."); }));
    crc = crcUp(crc, plain); size += plain.length; parts.push(plain); if (onBytes) onBytes(plain.length);
  }
  return { blob: new Blob(parts, { type: type || "application/octet-stream" }), crc, size };
}
/* (1.61.6) small pictures for the grid view and the details panel: opened here (like a preview), shrunk to 320 px, kept in this tab only.
   One at a time, only for pictures up to 12 MB that come into view; anything that fails keeps its icon. */
const THUMB = new Map(), THUMB_MAX = 12 * 1048576, thumbQ = [];
let thumbBusy = false;
const thumbKey = i => i.id + ":" + (dateOf(i) || "") + ":" + sizeOf(i);
const thumbable = i => i.t === "f" && unlocked && sizeOf(i) > 0 && ((kindOf(nameOf(i)) === "image" && ext(nameOf(i)) !== "svg" && sizeOf(i) <= THUMB_MAX) || (kindOf(nameOf(i)) === "video" && sizeOf(i) <= 40 * 1048576) || (ext(nameOf(i)) === "pdf" && sizeOf(i) <= 20 * 1048576));
/** (1.80.2) a PDF's picture: page 1, drawn with the same pdf.js Tools uses (its own copy here; eval off, worker is Tools' file) */
async function pdfFrame(blob) {
  /** @type {any} */ const pdfjs = await import("./vendor/pdf.min.mjs");
  pdfjs.GlobalWorkerOptions.workerSrc = new URL("../tools/assets/pdf.worker.min.mjs", location.href).href;
  const task = pdfjs.getDocument({ data: new Uint8Array(await blob.arrayBuffer()), isEvalSupported: false }), doc = await task.promise;
  try {
    const pg = await doc.getPage(1), v0 = pg.getViewport({ scale: 1 }), vp = pg.getViewport({ scale: 320 / Math.max(v0.width, v0.height) });
    const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(vp.width)); c.height = Math.max(1, Math.round(vp.height));
    const g = /** @type {any} */ (c.getContext("2d")); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height);
    await pg.render({ canvasContext: g, viewport: vp }).promise;
    return c;
  } finally { task.destroy(); }
}
/** (1.80.0) a video's picture: its first second, drawn from the opened file (videos up to 40 MB) */
async function videoFrame(blob) {
  const u = URL.createObjectURL(blob), v = document.createElement("video"); v.muted = true; v.preload = "auto"; v.playsInline = true;
  try {
    await new Promise((res, rej) => { v.onloadeddata = res; v.onerror = () => rej(new Error("no frame")); v.src = u; setTimeout(() => rej(new Error("slow")), 8000); });
    await new Promise(res => { v.onseeked = res; v.currentTime = Math.min(1, (v.duration || 2) / 4); setTimeout(res, 3000); });
    return await createImageBitmap(v);
  } finally { URL.revokeObjectURL(u); }
}
async function thumbMake(i) {
  if (ext(nameOf(i)) === "pdf") {
    const c = await pdfFrame((await readFile(i, "application/pdf")).blob), b = await new Promise(res => c.toBlob(res, "image/webp", 0.8)); if (!b) throw new Error("no thumbnail");
    return URL.createObjectURL(/** @type {Blob} */ (b));
  }
  const r = await readFile(i, MIME[ext(nameOf(i))] || "image/png"), bmp = kindOf(nameOf(i)) === "video" ? await videoFrame(r.blob) : await createImageBitmap(r.blob), sc = Math.min(1, 320 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(bmp.width * sc)); c.height = Math.max(1, Math.round(bmp.height * sc));
  /** @type {any} */ (c.getContext("2d")).drawImage(bmp, 0, 0, c.width, c.height); bmp.close();
  const b = await new Promise(res => c.toBlob(res, "image/webp", 0.8)); if (!b) throw new Error("no thumbnail");
  return URL.createObjectURL(/** @type {Blob} */ (b));
}
async function thumbNext() {
  if (thumbBusy) return; const job = thumbQ.shift(); if (!job) return; thumbBusy = true;
  const k = thumbKey(job.i);
  if (!THUMB.has(k)) { let u = ""; try { u = await thumbMake(job.i); } catch (e) { /* keeps its icon */ } THUMB.set(k, u); }
  thumbBusy = false; thumbShow(job.i); thumbNext();
}
function thumbShow(i) {
  const u = THUMB.get(thumbKey(i)); if (!u) return;
  for (const box of document.querySelectorAll('[data-th="' + i.id + '"]')) if (!box.querySelector("img.th")) { box.replaceChildren(h("img", { class: "th", src: u, alt: "" })); box.classList.add("hasth"); }
}
const thumbIO = "IntersectionObserver" in window ? new IntersectionObserver((es, io) => { for (const e of es) if (e.isIntersecting) { io.unobserve(e.target); const i = byId.get(/** @type {any} */ (e.target).dataset.th); if (i && !THUMB.has(thumbKey(i))) { thumbQ.push({ i }); thumbNext(); } } }, { rootMargin: "200px" }) : null;
function thumbWatch(box, i) {
  if (!thumbable(i)) return; box.dataset.th = i.id;
  if (THUMB.has(thumbKey(i))) thumbShow(i); else if (thumbIO) thumbIO.observe(box);
}
const save = (blob, name) => { const u = URL.createObjectURL(blob), a = h("a", { href: u, download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); };

/* ---------- a zip, made here (stored, not squeezed: pictures and PDFs do not shrink anyway) ---------- */
function zipOf(entries) {   // [{path, blob, crc, size, mt}]
  const parts = [], cen = []; let off = 0;
  const dos = ms => { const d = new Date(Math.max(ms || Date.now(), 315532800000)); return [((d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1)) & 0xFFFF, (((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate()) & 0xFFFF]; };
  for (const e of entries) {
    const nm = te.encode(e.path), [tm, dt] = dos(e.mt), lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, 0, true); lh.setUint16(10, tm, true); lh.setUint16(12, dt, true);
    lh.setUint32(14, e.crc, true); lh.setUint32(18, e.size, true); lh.setUint32(22, e.size, true); lh.setUint16(26, nm.length, true); lh.setUint16(28, 0, true);
    parts.push(lh.buffer, nm, e.blob);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(10, 0, true); ch.setUint16(12, tm, true); ch.setUint16(14, dt, true);
    ch.setUint32(16, e.crc, true); ch.setUint32(20, e.size, true); ch.setUint32(24, e.size, true); ch.setUint16(28, nm.length, true); ch.setUint32(42, off, true);
    cen.push(ch.buffer, nm);
    off += 30 + nm.length + e.size;
  }
  const cdSize = cen.reduce((a, x) => a + x.byteLength, 0), end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, entries.length, true); end.setUint16(10, entries.length, true); end.setUint32(12, cdSize, true); end.setUint32(16, off, true);
  return new Blob([...parts, ...cen, end.buffer], { type: "application/zip" });
}

/* ---------- dialogs ---------- */
const dlg = $("dlg"), dform = $("dform");
function openDialog(title, body, buttons, o) {   // buttons: [{text, pri, danger, left, run}]; run returns false to keep the dialog open
  return new Promise(resolve => {
    o = o || {};
    dlg.setAttribute("aria-labelledby", "dtitle");   // the window is named by its own title
    const framed = !!o.frame; dlg.classList.toggle("ix-sdlg", framed); dlg.classList.toggle("ix-pset", !!o.pset);   // ix-pset: a page settings window (one width on every page)   // Settings: the same window as every other page's (title and X, scrolling body, footer)
    const x = h("button", { type: "button", class: "ix-sx", "aria-label": tr("Close"), onclick: () => dform.querySelector(".act button").click() });
    x.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>';
    const err = h("p", { class: "err", id: "derr", role: "alert" });
    const parts = framed ? [h("div", { class: "ix-sh" }, h("h2", { text: title, id: "dtitle" }), x), h("div", { class: "ix-sb" }, ...[].concat(body), err)] : [h("h2", { text: title, id: "dtitle" }), ...[].concat(body), err];
    dform.replaceChildren(...parts,
      h("div", { class: framed ? "act ix-sf" : "act" }, ...buttons.map(b => h("button", { type: "button", class: "btn" + (b.pri ? " pri" : "") + (b.danger ? " danger" : "") + (b.left ? " left" : ""), text: b.text, "data-hold": b.danger ? "" : null, "data-ix-save": b.pri && o.pset ? "" : null, title: b.danger ? tr("Hold to delete") : null,   // (1.65.0) a danger button is held, not clicked

        onclick: async ev => { const btn = ev.currentTarget; btn.disabled = true; let keep = false; try { keep = (await b.run()) === false; } finally { btn.disabled = false; } if (!keep) { dlg.close(); resolve(b.text); } } }))));
    dlg.onclose = () => resolve(null);
    dform.onsubmit = ev => { ev.preventDefault(); const p = buttons.find(b => b.pri); if (p) dform.querySelector(".act .pri").click(); };
    if (o.rows && window.HUB && HUB.settingsRows) HUB.settingsRows(dform.querySelector(".ix-sb"), "h3");   // (1.61.6) the same cards and tiles as every Settings window
    dlg.showModal();
    const f = o.frame ? dform.querySelector(".ix-sb input:not([type=checkbox]):not([type=hidden]),.ix-sb select") : dform.querySelector("[autofocus],input,select"); if (f) { f.focus(); if (f.select) f.select(); }   // (1.64.1) a frame window: its first field, never the close X
  });
}
const derr = t => { const e = $("derr"); if (e) e.textContent = trm(t); };
const cancelBtn = { text: tr("Cancel"), run: () => {} };

const confirmBox = (title, text, yes, danger) => openDialog(title, h("p", { text }), [cancelBtn, { text: yes, pri: !danger, danger: !!danger, run: () => {} }]).then(r => r === yes);

async function nameBox(title, label, value, yes) {
  let out = null;
  const inp = h("input", { type: "text", id: "dname", maxlength: "180", value: value || "", autocomplete: "off", "aria-label": label, autofocus: true });
  await openDialog(title, [h("label", { for: "dname", text: label }), inp], [cancelBtn, { text: yes, pri: true, run: () => {
    const v = inp.value.trim().replace(/[\\/]+/g, "-");
    if (!v || v === "." || v === "..") { derr("Type a name."); return false; }
    out = v;
  } }]);
  return out;
}

/* ---------- the list ---------- */
const pathOf = id => { const out = []; let x = byId.get(id), n = 0; while (x && n++ < 40) { out.unshift(x); x = x.p ? byId.get(x.p) : null; } return out; };
const kidsOf = id => live().filter(i => i.p === id);
function shown() {
  let list;
  if (tab === "trash") list = trashed();
  else if (tab === "recent" && !q) list = live().filter(i => i.t === "f");
  else if (tab === "starred" && !q) list = live().filter(i => (meta(i) || {}).st);
  else if (tab === "shared" && !q) { const ids = new Set(D.shares.map(x => x.id)); list = live().filter(i => ids.has(i.id)); }
  else if (q) { const t = q.toLowerCase(); list = live().filter(i => (nameOf(i).toLowerCase().includes(t) || String((meta(i) || {}).nt || "").toLowerCase().includes(t)) && (everywhere || i.p === cwd)); }
  else list = kidsOf(cwd);
  if (tab !== "trash") list = list.filter(passes);
  const s = D.settings.sort || "name";
  list.sort((a, b) => {
    if (tab === "files" && a.t !== b.t) return a.t === "d" ? -1 : 1;
    if (s === "date" || (tab === "recent" && !q)) return dateOf(b) - dateOf(a);
    if (s === "size") return bytesOf(b) - bytesOf(a);
    return nameOf(a).localeCompare(nameOf(b), undefined, { numeric: true, sensitivity: "base" });
  });
  return list;
}
const DOCS = ["pdf", "doc", "docx", "odt", "xls", "xlsx", "ods", "ppt", "pptx", "odp", "txt", "md", "rtf", "csv", "epub"];
/** (1.80.0) the filter chips and the size and date lists: a folder always stays (so you can still go in) unless a type chip is on */
function passes(i) {
  if (kindF) { if (i.t === "d") return false; const e = ext(nameOf(i)), k = kindOf(nameOf(i)); if (kindF === "doc" ? !DOCS.includes(e) : k !== kindF) return false; }
  if (i.t === "f" && sizeF && (sizeOf(i) || 0) < +sizeF) return false;
  if (i.t === "f" && dateF && dateOf(i) < Date.now() - +dateF * 86400000) return false;
  return true;
}
/** (1.80.1) how much a folder holds: every file inside it, folders within folders included (worked out once per list) */
let fbCache = new Map();
function folderBytes(id) {
  if (fbCache.has(id)) return fbCache.get(id);
  let n = 0; for (const k of D.items.filter(x => !x.up && x.p === id && (tab === "trash" ? x.del > 0 : x.del === 0))) n += k.t === "d" ? folderBytes(k.id) : (sizeOf(k) || 0);
  fbCache.set(id, n); return n;
}
const bytesOf = i => i.t === "d" ? folderBytes(i.id) : (sizeOf(i) || 0);
const icoOf = i => i.t === "d" ? "d" : kindOf(nameOf(i));
/** (1.66.0) a file's type card (filecard.js); folders keep the folder icon */
const FC = /** @type {any} */ (window).FileCard;
/** (1.80.7) a folder is a flat two-tone shape (a darker back and a lighter front); a colour label repaints both tones */
const folderIcon = () => {
  const s = document.createElementNS(NS, "svg"); s.setAttribute("viewBox", "0 0 512 512"); s.setAttribute("aria-hidden", "true"); s.setAttribute("class", "fold");
  for (const [c, d] of [["fb", "M196 80H472a40 40 0 0 1 40 40V320H196z"], ["ff", "M0 96a40 40 0 0 1 40-40H152c18 0 36 8 48 22l36 46c4 5 10 8 17 8H472a40 40 0 0 1 40 40V416a40 40 0 0 1-40 40H40A40 40 0 0 1 0 416z"]]) {
    const p = document.createElementNS(NS, "path"); p.setAttribute("class", c); p.setAttribute("d", d); s.appendChild(p);
  }
  return s;
};
const icoBody = (i, size) => i.t === "d" ? folderIcon() : !FC ? svg(icoName(i)) : FC.make(nameOf(i), size);
const icoName = i => i.t === "d" ? "folder" : ({ image: "image", video: "video", audio: "audio", pdf: "pdf", text: "text", zip: "zip" }[kindOf(nameOf(i))] || "file");

/* (1.86.20) The keyboard keeps its place: a redraw, a closed menu or a closed window put the focus back on the same control of the same row
   (or, when it is gone or renamed, the row's name). Before, it fell to the top of the page. */
/** @type {{id: string, cls: string, name: string, at: number}|null} */
let keyAt = null;
const placeOf = () => {
  const a = /** @type {HTMLElement|null} */ (document.activeElement), l = $("list");
  if (!a || a === document.body || !l || !l.contains(a)) return null;
  const r = /** @type {HTMLElement|null} */ (a.closest(".row"));
  return { id: r ? r.dataset.id || "" : "", cls: String(a.className || ""), name: a.getAttribute("aria-label") || "", at: r ? [...r.querySelectorAll("button, input")].indexOf(a) : -1 };
};
/** @param {{id: string, cls: string, name: string, at: number}|null} k */
const placeBack = k => {
  if (!k || (document.activeElement && document.activeElement !== document.body)) return;
  const r = k.id ? $("list").querySelector('.row[data-id="' + CSS.escape(k.id) + '"]') : null;
  if (!r) return;
  const all = [...r.querySelectorAll("button, input")];
  const same = all[k.at] && String(all[k.at].className) === k.cls ? all[k.at] : null;   // the same place in the row (its name may have changed: Rename)
  const el = /** @type {HTMLElement|undefined} */ (all.find(e => e.getAttribute("aria-label") === k.name) || same || all.find(e => String(e.className) === k.cls) || r.querySelector(".nm"));
  if (el) el.focus({ preventScroll: true });
};
document.addEventListener("focusin", () => { const k = placeOf(); if (k) keyAt = k; });
document.addEventListener("close", e => { if (/** @type {HTMLElement} */ (e.target).tagName === "DIALOG") setTimeout(() => placeBack(keyAt), 0); }, true);
function render() {
  const k = placeOf() || (document.activeElement === document.body ? keyAt : null);
  drawList();
  placeBack(k);
}
function drawList() {
  fbCache = new Map();
  $("tn").textContent = trashed().length ? " " + trashed().length : "";
  for (const b of $("tabs").querySelectorAll("button")) b.setAttribute("aria-pressed", String(b.dataset.t === tab));
  for (const b of $("vsw").querySelectorAll("button")) b.setAttribute("aria-pressed", String(b.dataset.v === D.settings.view));
  $("sort").value = D.settings.sort || "name";
  /* where you are */
  const cr = $("crumbs"); cr.replaceChildren();
  if (tab === "trash") cr.append(h("button", { type: "button", "aria-current": "page", text: tr("Trash (kept {n} day, then removed for good)|Trash (kept {n} days, then removed for good)", { n: D.settings.trashDays }) }));
  else if (q) cr.append(h("button", { type: "button", "aria-current": "page", text: tr("Search results") }));
  else if (tab !== "files") cr.append(h("button", { type: "button", "aria-current": "page", text: { recent: tr("Recent: your newest files"), shared: tr("Files with a share link"), starred: tr("Starred") }[tab] }));
  else {
    const trail = [{ id: "", n: tr("My Files") }].concat(pathOf(cwd).map(i => ({ id: i.id, n: nameOf(i) })));
    trail.forEach((c, k) => { if (k) cr.append(h("i", { "aria-hidden": "true", text: "/" })); cr.append(h("button", { type: "button", "data-to": c.id, text: c.n, "aria-current": k === trail.length - 1 ? "page" : false, onclick: () => { if (k < trail.length - 1) { cwd = c.id; sel.clear(); render(); } } })); });
  }
  if (tab === "files" && !q && unlocked && live().some(i => i.t === "d")) cr.append(h("button", { type: "button", class: "cjump", id: "cjump", "aria-label": tr("Jump to a folder"), "aria-haspopup": "menu", title: tr("Jump to a folder"), onclick: e => { e.stopPropagation(); if (pm && pm.classList.contains("jump")) closeMenu(); else jumpMenu(e.currentTarget); } }, "▾"));
  pins(); chips(); resumeNote();
  $("empty").hidden = !(tab === "trash" && trashed().length);
  $("mk").hidden = $("up").hidden = true;   // the sidebar's New button does both
  $("newb").hidden = tab === "trash";
  /* locked / no passphrase */
  const lock = $("lock"); lock.replaceChildren();
  if (noPass) { lock.hidden = false; lock.append(h("p", {}, h("b", { text: tr("Files are locked with your encryption passphrase.") + " " }), tr("Set one first, in Settings, Security, Encryption.")), h("button", { type: "button", class: "btn pri", text: tr("Open Encryption Settings"), onclick: () => window.HUB ? HUB.settings("security/encryption") : location.href = "../settings/#security/encryption" })); }
  else if (!unlocked && D.items.length) { lock.hidden = false; lock.append(h("p", {}, h("b", { text: tr("Your files are locked.") + " " }), tr("Type your encryption passphrase to see their names and open them.")), h("button", { type: "button", class: "btn pri", text: tr("Unlock"), onclick: () => { ensureKey(); } })); }
  else lock.hidden = true;
  /* rows (1.88.0): Quick Access, then the folders as tiles, then the files; the Trash is one plain list */
  const list = shown(), box = $("list"), grid = D.settings.view === "grid", parts = tab !== "trash";
  const fo = parts ? list.filter(x => x.t === "d") : [], fi = parts ? list.filter(x => x.t !== "d") : list, qk = quickOf();
  box.className = "list" + (grid ? " grid" : ""); box.replaceChildren();
  const head = (t, n, kid) => h("div", { class: "gh" }, h("h2", { text: t }), kid, n ? h("span", { class: "gn num", text: String(n) }) : null);
  if (qk.length) box.append(head(tr("Quick Access"), 0), h("div", { class: "qk" }, qk.map(quick)));
  if (fo.length) box.append(head(tr("Folders"), fo.length, fi.length ? null : SELA), h("div", { class: "fgrid" }, fo.map(row)));
  if (fi.length) box.append(...(parts ? [head(tr("Files"), fi.length, SELA)] : []), h("div", { class: grid ? "fgal" : "flist" }, fi.map(row)));
  if (!parts || !list.length) $("crumbs").after(SELA);
  const root = tab === "files" && !q && !cwd; $("crumbs").classList.toggle("atroot", root);   // the menu already says My Files
  const none = $("none"); none.hidden = list.length > 0;
  none.classList.toggle("zone", !list.length && !q && (tab === "files" || !tab));   // (1.75.0) an empty folder is a drop zone
  if (!list.length) {
    none.replaceChildren(...(tab === "trash" ? [h("b", { text: tr("The Trash is empty") }), tr("Things you remove wait here, and are removed for good after {n} day.|Things you remove wait here, and are removed for good after {n} days.", { n: D.settings.trashDays })]
      : q ? [h("b", { text: tr("Nothing found") }), tr("No file or folder has that in its name.")]
      : tab === "starred" ? [h("b", { text: tr("Nothing starred yet") }), tr("Pick a file and press Star to keep it here.")]
      : tab === "shared" ? [h("b", { text: tr("No share links yet") }), tr("Pick a file and press Share to make a link.")]
      : tab === "recent" ? [h("b", { text: tr("No files yet") }), tr("Your newest files show up here.")]
      : !window.isSecureContext ? [h("b", { text: tr("Files needs an https address") }), tr("Your browser locks every file before it is sent, and browsers only do that over https. The other pages work without it.")]   // (1.89.16) said before someone picks a file
      : [h("b", { text: cwd ? tr("This folder is empty") : tr("No files yet") }), h("span", { class: "zsub" }, tr("Drag files here, or use the buttons below."), h("br"), tr("Everything is locked in your browser before it is sent.")), h("div", { class: "zbtns" }, h("button", { type: "button", class: "btn pri", text: cwd ? tr("Upload Files") : tr("Upload Your First File"), onclick: () => $("pick").click() }), h("button", { type: "button", class: "btn", text: tr("New Folder"), onclick: () => mkdir() }))]).filter(Boolean));
  }
  bulk(); usage(); details();
  $("sync").textContent = offView ? tr("Offline: showing the last list. Files kept on this device still open.") : D.items.length ? tr("Saved on your server, locked") : "";
}

/** (1.80.0) Resume: uploads the server still holds half of (the tab was closed, the network dropped). Pick the same file again and only the missing pieces are sent. */
function resumeNote() {
  const box = $("resume"), busy = xfers.some(x => x.up && (x.state === "go" || x.state === "lock" || x.state === "wait"));
  const open = D.items.filter(i => i.up && i.t === "f" && MC.has(i.m) && Date.now() / 1000 - i.at > 90);
  box.hidden = !open.length || busy || tab === "trash"; box.replaceChildren(); if (box.hidden) return;
  box.append(h("p", {}, h("b", { text: (open.length === 1 ? tr("An upload did not finish:") : tr("{n} upload did not finish.|{n} uploads did not finish.", { n: open.length })) + " " }), open.length === 1 ? (MC.get(open[0].m) || {}).n : tr("Pick the same file again to carry on where it stopped.")));
  for (const i of open.slice(0, 5)) {
    const nm = (MC.get(i.m) || {}).n || tr("File");
    box.append(h("div", { class: "rs" }, h("span", { text: nm + " · " + fmt((MC.get(i.m) || {}).s) }), h("button", { type: "button", class: "btn pri", "data-resume": i.id, text: tr("Resume"), "aria-label": tr("Resume {name}", { name: nm }), onclick: () => { resumeId = i.id; $("pickres").click(); } }), h("button", { type: "button", class: "btn", text: tr("Discard"), "aria-label": tr("Discard {name}", { name: nm }), onclick: async () => { await post("put_abort", { id: i.id }); await refresh(); } })));
  }
}
let resumeId = "";
async function resumeUpload(file) {
  const i = byId.get(resumeId), m = i && MC.get(i.m); resumeId = "";
  if (!i || !m) return;
  if (file.size !== m.s || (m.n && file.name !== m.n && !(await confirmBox(tr("Different Name"), tr("This file is called {name}, the unfinished one is {old}. Carry on anyway?", { name: file.name, old: m.n }), tr("Carry On"))))) { if (file.size !== m.s) toast("That is not the same file: its size is different.", true); return; }
  const c = xfer(tr("Uploading {name}", { name: m.n }), m.n, file.size, true); c.set("lock", tr("Checking what arrived"));
  try {
    const raw = await rawKeyOf(i), fk = await fileKey(raw, ["encrypt"]); raw.fill(0);
    const r = await HF("api.php?action=put_status&id=" + i.id, { cache: "no-store" }), j = await r.json().catch(() => ({}));
    if (!j.ok) throw new Error(j.error || "That upload is not open any more.");
    let sent = 0; await sendPieces(file, fk, i.id, i.c, c, new Set(j.have), () => sent, v => { sent = v; }, true);
    c.done(tr("Finished") + " · " + fmt(file.size)); toast("Uploaded: " + m.n); await refresh();
  } catch (e) { if (c.stopped) c.set("stop", tr("Stopped. Press Resume to carry on.")); else c.fail(why(e)); await refresh(); }
}

/** (1.80.0) Storage: what takes the room, the biggest files, empty folders and files that look the same (same name and size). Everything is worked out here from the opened names. */
const BUCKETS = [["image", tr("Pictures")], ["video", tr("Videos")], ["audio", tr("Audio")], ["doc", tr("Documents")], ["zip", tr("Archives")], ["other", tr("Other")]];
const bucketOf = i => { const n = nameOf(i), k = kindOf(n); return k === "image" || k === "video" || k === "audio" || k === "zip" ? k : (k === "pdf" || k === "text" || DOCS.includes(ext(n)) ? "doc" : "other"); };
function storageInfo() {
  const files = live().filter(i => i.t === "f"), by = {}; for (const b of BUCKETS) by[b[0]] = 0;
  for (const f of files) by[bucketOf(f)] += sizeOf(f) || 0;
  const trashBytes = D.items.filter(i => !i.up && i.t === "f" && i.del > 0).reduce((a, f) => a + (sizeOf(f) || 0), 0);
  const big = files.slice().sort((a, b) => (sizeOf(b) || 0) - (sizeOf(a) || 0)).slice(0, 8);
  const empty = live().filter(f => f.t === "d" && !D.items.some(k => !k.up && k.del === 0 && k.p === f.id));
  /* "photo (2).jpg" counts as "photo.jpg" */
  const groups = new Map(); for (const f of files) { const k = nameOf(f).replace(/ \(\d+\)(\.[A-Za-z0-9]{1,8})?$/, "$1").toLowerCase() + "|" + sizeOf(f); if (!(sizeOf(f) > 0)) continue; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(f); }
  const dups = [...groups.values()].filter(g => g.length > 1).map(g => g.slice().sort((a, b) => dateOf(a) - dateOf(b)));
  return { by, trashBytes, big, empty, dups, total: Object.values(by).reduce((a, b) => a + b, 0) };
}
async function storageBox() {
  if (!await ensureKey()) return;
  const st = storageInfo(), box = h("div", { class: "stor" });
  const go = async (act) => { dlg.close(); await act(); };
  const sec = (title, sub, ...kids) => h("section", { class: "stsec" }, h("div", { class: "sth" }, h("h3", { text: title }), sub ? h("small", { text: sub }) : null), ...kids);
  const all = st.total + st.trashBytes, pct = v => all ? Math.round(v / all * 1000) / 10 : 0;
  /* the whole picture: one bar in colours, and a legend that doubles as the list */
  const parts = BUCKETS.map(b => [b[0], b[1], st.by[b[0]]]).concat([["trash", tr("In the Trash"), st.trashBytes]]);
  box.append(sec(tr("What Takes the Room"), tr("{size} in all", { size: fmt(all) }) + (D.max ? " · " + tr("{a} of {b} used", { a: fmt(D.usage), b: fmt(D.max) }) : ""),
    h("div", { class: "stack", role: "img", "aria-label": tr("Share of the room by type") }, parts.filter(x => x[2] > 0).map(x => h("i", { class: "b-" + x[0], style: "width:" + pct(x[2]) + "%", title: x[1] + " " + fmt(x[2]) }))),
    h("ul", { class: "stleg" }, parts.map(x => h("li", { class: "stb", "data-bucket": x[0] }, h("i", { class: "dot b-" + x[0] }), h("span", { text: x[1] }), h("small", { text: fmt(x[2]) + (x[2] ? " · " + Math.round(pct(x[2])) + "%" : "") }))))));
  box.append(sec(tr("Biggest Files"), st.big.length ? tr("The biggest first") : "", st.big.length ? h("ul", { class: "stl", id: "stbig" }, st.big.map(f => h("li", {}, h("span", { class: "sic" }, FC ? FC.make(nameOf(f), "s") : svg("file")), h("span", { class: "n", text: nameOf(f), title: pathOf(f.p || "").map(nameOf).concat(nameOf(f)).join(" / ") }), h("small", { text: fmt(sizeOf(f)) }), h("button", { type: "button", class: "btn", text: tr("Show"), "aria-label": tr("Show {name}", { name: nameOf(f) }), onclick: () => go(async () => { tab = "files"; cwd = f.p || ""; q = ""; $("q").value = ""; sel.clear(); sel.add(f.id); cur = anchor = f.id; render(); }) }), h("button", { type: "button", class: "btn", text: tr("Trash"), "aria-label": tr("Move {name} to the Trash", { name: nameOf(f) }), onclick: () => go(() => trash([f.id])) })))) : h("p", { class: "hint", text: tr("No files yet") })));
  box.append(sec(tr("Empty Folders"), st.empty.length ? tr("{n} folder|{n} folders", { n: st.empty.length }) : "", st.empty.length ? h("div", { id: "stempty" }, h("p", { class: "hint", text: st.empty.slice(0, 6).map(nameOf).join(", ") + (st.empty.length > 6 ? ", …" : "") }), h("button", { type: "button", class: "btn", id: "stclr", text: tr("Move Empty Folders to the Trash"), onclick: () => go(() => trash(st.empty.map(f => f.id))) })) : h("p", { class: "hint", id: "stempty", text: tr("None. Good.") })));
  const extra = st.dups.reduce((a, g) => a + (g.length - 1) * (sizeOf(g[0]) || 0), 0);
  box.append(sec(tr("Files That Look the Same"), st.dups.length ? tr("Frees {size}", { size: fmt(extra) }) : "", st.dups.length ? h("div", { id: "stdup" }, h("p", { class: "hint", text: st.dups.slice(0, 4).map(g => tr("{name} ({n} copy)|{name} ({n} copies)", { name: nameOf(g[0]), n: g.length })).join(", ") + (st.dups.length > 4 ? ", …" : "") + ". " + tr("Same name (numbers like (2) ignored) and same size.") }), h("button", { type: "button", class: "btn", id: "stdel", text: tr("Move Extra Copies to the Trash"), onclick: () => go(() => trash(st.dups.flatMap(g => g.slice(1).map(f => f.id)))) }), h("p", { class: "hint", text: tr("The oldest copy stays. The rest go to the Trash, where you can bring them back.") })) : h("p", { class: "hint", id: "stdup", text: tr("None found.") })));
  await openDialog(tr("Storage"), box, [{ text: tr("Done"), pri: true, run: () => {} }], { frame: true });
}
/** (1.80.1) Send to Telegram. This is the one place a file leaves locked: it is opened here and sent readable through your server to your own Telegram chat, so it asks first. */
async function sendTelegram(i) {
  if (!await ensureKey()) return;
  if ((sizeOf(i) || 0) > 49 * 1048576) return toast("Telegram bots can send at most 50 MB.", true);
  const ok = await confirmBox(tr("Send to Telegram?"), tr("Your files are locked on your server. To send {name}, this browser opens it and sends the readable file through your server to your Telegram chat. Telegram will keep a readable copy. Send it?", { name: nameOf(i) }), tr("Send It"));
  if (!ok) return;
  const p = progress(tr("Sending {name}", { name: nameOf(i) }), nameOf(i), sizeOf(i));
  try {
    const r = await readFile(i, "application/octet-stream", n => p.add(n, sizeOf(i) || 1));
    const res = await HF("api.php?action=tg_send&name=" + encodeURIComponent(nameOf(i)), { method: "POST", headers: { "Content-Type": "application/octet-stream" }, body: r.blob }), j = await res.json().catch(() => ({}));
    if (!j.ok) throw new Error(j.error || "Telegram did not take it.");
    p.done(tr("Sent to Telegram")); toast("Sent: " + nameOf(i) + ". Check Telegram.");
  } catch (e) { p.fail(why(e)); }
}
/** (1.80.0) Open a stored file in Tools: it is opened here, handed over through the browser's own storage (the same way Share from the phone does), and never sent anywhere */
async function openInTools(i) {
  if (!await ensureKey()) return;
  if ((sizeOf(i) || 0) > 300 * 1048576) return toast("That file is too big to hand to Tools (300 MB at most).", true);
  const p = progress(tr("Opening {name}", { name: nameOf(i) }), nameOf(i), sizeOf(i));
  try {
    const name = nameOf(i), r = await readFile(i, MIME[ext(name)] || "application/octet-stream", n => p.add(n, sizeOf(i) || 1)), id = [...crypto.getRandomValues(new Uint8Array(10))].map(b => b.toString(16).padStart(2, "0")).join("");
    const c = await caches.open("hub-share");
    await c.put(shareKey(id, "f0"), new Response(r.blob)); await c.put(shareKey(id, "meta"), new Response(JSON.stringify({ title: "", text: "", url: "", files: [{ n: name, type: r.blob.type || "application/octet-stream" }] }), { headers: { "Content-Type": "application/json" } }));
    p.done(tr("Handed to Tools")); location.href = "../tools/?shared=" + id;
  } catch (e) { p.fail(why(e)); }
}

/** (1.80.0) Colour labels and a short note: kept in the item's own locked details (fields lb and nt), so the server never sees them */
const LABELS = [["", tr("None")], ["red", tr("Red")], ["orange", tr("Orange")], ["yellow", tr("Yellow")], ["green", tr("Green")], ["blue", tr("Blue")], ["purple", tr("Purple")], ["gray", tr("Gray")]];
/** @param {string} v */ const labelName = v => (LABELS.find(l => l[0] === v) || ["", v])[1];
async function labelBox(i) {
  if (!await ensureKey()) return;
  const old = meta(i) || {}; let lb = old.lb || "";
  const sw = h("div", { class: "lbs", role: "group", "aria-label": tr("Color") });
  const draw = () => sw.replaceChildren(...LABELS.map(l => h("button", { type: "button", class: "lbb" + (l[0] ? " lb-" + l[0] : " none"), "aria-label": l[1], "aria-pressed": String(lb === l[0]), title: l[1], onclick: () => { lb = l[0]; draw(); } })));
  draw();
  const nt = h("textarea", { id: "lnote", rows: "3", maxlength: "300", "aria-label": tr("Note"), placeholder: tr("A short note, only you see it") }); nt.value = old.nt || "";
  const r = await openDialog(tr("Label and Note"), [h("p", { text: nameOf(i) }), sw, h("label", { for: "lnote", text: tr("Note") }), nt], [cancelBtn, { text: tr("Save"), pri: true, run: () => {} }]);
  if (r !== tr("Save")) return;
  const next = Object.assign({}, old); if (lb) next.lb = lb; else delete next.lb; const note = nt.value.trim(); if (note) next.nt = note; else delete next.nt;
  await run(post("rename", { id: i.id, m: await SITE.sealJson(next) }), "Saved: " + nameOf(i));
}

/** (1.80.0) Pin a folder to the sidebar: it is kept in the folder's own locked details, so it follows you to every device */
async function pin(i) {
  if (!await ensureKey()) return;
  const old = meta(i) || {}, m = await SITE.sealJson(Object.assign({}, old, { pin: old.pin ? 0 : 1 }));
  await run(post("rename", { id: i.id, m }), (old.pin ? "Unpinned: " : "Pinned: ") + nameOf(i));
}
function pins() {
  const box = $("pins"), fs = live().filter(i => i.t === "d" && (meta(i) || {}).pin).sort((a, b) => nameOf(a).localeCompare(nameOf(b), undefined, { numeric: true }));
  box.hidden = !fs.length; box.replaceChildren();
  if (!fs.length) return;
  box.append(h("b", { text: tr("Pinned") }), ...fs.map(f => h("button", { type: "button", "data-pin": f.id, "aria-pressed": String(tab === "files" && cwd === f.id), title: pathOf(f.id).map(nameOf).join(" / "), onclick: () => { tab = "files"; cwd = f.id; q = ""; $("q").value = ""; sel.clear(); render(); } }, svg("folder", "i"), h("span", { text: nameOf(f) }))));
}
/** (1.80.0) the filter chips; (1.88.0) the funnel beside Sort opens them, and a search or a filter keeps them open. Closing them clears the filters */
let chipsOn = false;
function chips() {
  const box = $("chips"); box.replaceChildren();
  const on = tab === "files" || tab === "recent" || tab === "starred" || tab === "shared"; const can = on && !!D.items.length && unlocked, b = $("fbtn"), set = !!(kindF || sizeF || dateF);
  box.hidden = !can || !(chipsOn || set || q); b.hidden = !can; b.setAttribute("aria-expanded", String(!box.hidden)); b.classList.toggle("on", set); if (box.hidden) return;
  const chip = (v, t) => h("button", { type: "button", class: "chip", "data-k": v, "aria-pressed": String(kindF === v), text: t, onclick: () => { kindF = v; render(); } });
  const list = (id, label, cur1, opts, set) => { const s1 = h("select", { class: "sel chs", id, "aria-label": label, onchange: e => { set(e.target.value); render(); } }, opts.map(o => h("option", { value: o[0], text: o[1], selected: o[0] === cur1 }))); return s1; };
  box.append(chip("", tr("All")), chip("image", tr("Pictures")), chip("doc", tr("Documents")), chip("video", tr("Videos")), chip("audio", tr("Audio")),
    list("fsize", tr("Size"), sizeF, [["", tr("Any Size")], [String(1 << 20), tr("Over {size}", { size: "1 MB" })], [String(10 << 20), tr("Over {size}", { size: "10 MB" })], [String(100 << 20), tr("Over {size}", { size: "100 MB" })]], v => { sizeF = v; }),
    list("fdate", tr("Date"), dateF, [["", tr("Any Time")], ["1", tr("Today")], ["7", tr("Last {n} Day|Last {n} Days", { n: 7 })], ["30", tr("Last {n} Day|Last {n} Days", { n: 30 })], ["365", tr("Last Year")]], v => { dateF = v; }));
  if (q && tab === "files") box.append(h("button", { type: "button", class: "chip", id: "fscope", "aria-pressed": String(!everywhere), text: everywhere ? tr("Searching Everywhere") : tr("Searching This Folder"), onclick: () => { everywhere = !everywhere; render(); } }));
}
/** (1.80.0) the arrow next to the path: jump to any folder */
function jumpMenu(anchor) {
  closeMenu();
  const fs = folderPicker([], cwd);
  pm = h("div", { class: "pm jump", role: "menu" }, fs.map(f => h("button", { type: "button", role: "menuitem", style: "padding-left:" + (11 + f.d * 14) + "px", "aria-current": f.id === cwd ? "true" : false, onclick: () => { closeMenu(); cwd = f.id; q = ""; $("q").value = ""; sel.clear(); render(); } }, svg("folder"), f.n)));
  document.body.append(pm);
  const r = anchor.getBoundingClientRect(); pm.style.left = Math.max(8, Math.min(innerWidth - pm.offsetWidth - 8, r.left)) + "px"; pm.style.top = (r.bottom + 4) + "px"; pm.style.maxHeight = Math.max(160, innerHeight - r.bottom - 20) + "px";
  pm.querySelector("button").focus();
  pm.addEventListener("keydown", e => { const b = [...pm.querySelectorAll("button")], k = b.indexOf(document.activeElement); if (e.key === "ArrowDown") { b[(k + 1) % b.length].focus(); e.preventDefault(); } if (e.key === "ArrowUp") { b[(k - 1 + b.length) % b.length].focus(); e.preventDefault(); } if (e.key === "Escape") { closeMenu(); anchor.focus(); } });
}

const shareFlags = i => { const l = D.shares.filter(x => x.id === i.id); return (l.some(x => x.pw) ? " · " + tr("Password") : "") + (l.some(x => x.lim) ? " · " + tr("Downloads") + ": " + l.filter(x => x.lim).map(x => x.dl + "/" + x.lim).join(", ") : ""); };
/** (1.80.1) a folder with a colour label is painted in that colour */
const lbCls = i => i.t === "d" && (meta(i) || {}).lb ? " lb-" + (meta(i) || {}).lb : "";
function row(i) {
  const isD = i.t === "d", tile = isD && tab !== "trash", name = nameOf(i), sz = sizeOf(i), at = dateOf(i);
  const where = q && i.p ? pathOf(i.p).map(nameOf).join(" / ") : "";
  const left = tab === "trash" ? Math.max(0, Math.ceil((i.del + D.settings.trashDays * 86400 - Date.now() / 1000) / 86400)) : 0;
  const sub = tab === "trash" ? tr("Removed for good in {n} day|Removed for good in {n} days", { n: left }) : (isD ? tr("Folder") + " · " + fmt(bytesOf(i)) : fmt(sz)) + " · " + dayOf(at) + (where ? " · " + tr("in {folder}", { folder: where }) : "");
  const ck = h("input", { type: "checkbox", class: "ck", "aria-label": tr("Pick {name}", { name }), checked: sel.has(i.id), onchange: e => { anchor = cur = i.id; e.target.checked ? sel.add(i.id) : sel.delete(i.id); row.sync(); } });
  const open = h("button", { type: "button", class: "nm", title: name, onclick: ev => { cur = i.id; if (ev.shiftKey && anchor) return range(i.id); if (ev.ctrlKey || ev.metaKey) { anchor = i.id; sel.has(i.id) ? sel.delete(i.id) : sel.add(i.id); return row.sync(); } anchor = i.id; if (i.t === "d" || tab === "trash") return openItem(i); pick1(i.id); } },
    // (1.87.0) a list row and a folder wear a solid tile in their type's colour (the Icons choice in Settings changes it); files in the grid keep their picture cards
    D.settings.view === "grid" && !isD ? h("span", { class: "ico " + icoOf(i) + " fc" }, icoBody(i, "m")) : h("span", { class: "ico ix-ic " + icoOf(i) + lbCls(i) }, svg(icoName(i))), h("span", { class: "t" }, name, (meta(i) || {}).st ? h("span", { class: "stm" + (popId === i.id ? " pop" : ""), "aria-label": tr("Starred"), text: "★" }) : null, OFFSET.has(i.id) ? h("span", { class: "stm offm", title: tr("Kept on this device"), "aria-label": tr("Kept on this device"), text: "⬇" }) : null, (meta(i) || {}).lb && i.t !== "d" ? h("span", { class: "lbd lb-" + (meta(i) || {}).lb, role: "img", "aria-label": tr("Label: {name}", { name: labelName((meta(i) || {}).lb) }) }) : null, (meta(i) || {}).nt ? h("span", { class: "ntm", title: (meta(i) || {}).nt, role: "img", "aria-label": tr("Has a note"), text: "✎" }) : null, where && tab === "files" ? h("small", { text: tr("in {folder}", { folder: where }) }) : null, tile ? h("small", { class: "num", text: tr("{n} file|{n} files", { n: filesIn(i.id) }), title: fmt(bytesOf(i)) }) : null));
  const more = h("button", { type: "button", class: "ib more", "aria-label": tr("More for {name}", { name }), "aria-haspopup": "menu", onclick: e => menu(e.currentTarget, i) }, svg("more"));
  const shared = D.shares.some(x => x.id === i.id);
  const quick = tab === "trash" || isD ? null : h("span", { class: "qa" },
    h("button", { type: "button", class: "ib qb", "aria-label": (meta(i) || {}).st ? tr("Unstar {name}", { name }) : tr("Star {name}", { name }), title: tr("Star"), "aria-pressed": String(!!(meta(i) || {}).st), onclick: e => { e.stopPropagation(); star(i); } }, svg("star")),
    i.t === "f" && D.settings.shares ? h("button", { type: "button", class: "qb", "aria-label": tr("Share {name}", { name }), onclick: e => { e.stopPropagation(); shareBox(i); } }, tr("Share")) : null,
    h("button", { type: "button", class: "ib qb", "aria-label": tr("Download {name}", { name }), title: tr("Download"), onclick: e => { e.stopPropagation(); download([i.id]); } }, svg("down")),
    h("button", { type: "button", class: "ib qb", "aria-label": tr("Rename {name}", { name }), title: tr("Rename"), onclick: e => { e.stopPropagation(); rename(i); } }, svg("edit")),
    h("button", { type: "button", class: "ib qb", "aria-label": tr("Move {name} to the Trash", { name }), title: tr("Move to Trash"), onclick: e => { e.stopPropagation(); trash([i.id]); } }, svg("trash")));
  const el = h("div", { class: "row" + (tile ? " fo" : "") + (sel.has(i.id) ? " sel" : "") + (cur === i.id ? " cur" : ""), "data-id": i.id, draggable: tab === "trash" ? null : "true", ondblclick: () => { if (i.t === "f") openItem(i); }, oncontextmenu: e => { e.preventDefault(); e.stopPropagation(); cur = i.id; if (!sel.has(i.id)) { sel.clear(); sel.add(i.id); row.sync(); } menu(more, i, { x: e.clientX, y: e.clientY }); } },
    ck, open, h("span", { class: "cell vis" + (shared ? " on" : ""), title: shared ? tr("Anyone with the link") + shareFlags(i) : "", text: shared && tab !== "trash" ? tr("Shared") : "" }),
    h("span", { class: "cell sz num", text: fmt(isD ? bytesOf(i) : sz) }), h("span", { class: "cell dt", title: stamp(at), text: tab === "trash" ? tr("{n} day left|{n} days left", { n: left }) : dayOf(at) }), quick, more, h("span", { class: "cell meta", text: sub }));
  if (D.settings.view === "grid" && !isD) { const ic = open.querySelector(".ico"); if (ic) queueMicrotask(() => thumbWatch(ic, i)); }
  return el;
}
row.sync = () => { for (const c of $("list").querySelectorAll(".qc")) c.classList.toggle("sel", sel.has(c.dataset.q)); for (const r of $("list").querySelectorAll(".row")) { r.classList.toggle("sel", sel.has(r.dataset.id)); r.classList.toggle("cur", r.dataset.id === cur); const c = r.querySelector(".ck"); if (c) c.checked = sel.has(r.dataset.id); } bulk(); details(); };
/** (1.80.0) Shift-click: everything from the row you clicked last to this one */
function range(id) {
  const ids = shown().map(x => x.id), a = ids.indexOf(anchor), b = ids.indexOf(id); if (a < 0 || b < 0) return;
  sel.clear(); for (const x of ids.slice(Math.min(a, b), Math.max(a, b) + 1)) sel.add(x); row.sync();
}
/* one click on a file picks it and shows it in the panel on the right: it never downloads */
/* (1.80.11) a click on the file that is already the only pick lets go of it; the panel then closes a moment later, not at once: closing it re-lays out the list, and the second click of a double-click would land on another file */
let keepDet = false;
function pick1(id) { if (sel.size === 1 && sel.has(id)) { sel.clear(); keepDet = true; } else { sel.clear(); sel.add(id); } row.sync(); }

/** (1.88.0) the storage card: how much is used, one bar split by type, and what each type takes */
function usage() {
  const u = $("usage"), max = D.max, used = D.usage, by = {}, all = max || used || 1;
  if (unlocked) for (const f of live()) if (f.t === "f") { const b = bucketOf(f), k = b === "image" || b === "video" || b === "doc" ? b : "other"; by[k] = (by[k] || 0) + (sizeOf(f) || 0); }
  const known = (by.image || 0) + (by.video || 0) + (by.doc || 0), kinds = [["image", tr("Pictures"), by.image || 0], ["video", tr("Videos"), by.video || 0], ["doc", tr("Documents"), by.doc || 0], ["other", tr("Other"), Math.max(0, used - known)]];
  u.replaceChildren(h("b", { class: "num", text: max ? tr("{a} of {b}", { a: fmt(used), b: fmt(max) }) : tr("{size} used", { size: fmt(used) }) }),
    h("span", { class: "stack" + (max && used / max > 0.9 ? " hot" : ""), role: "img", "aria-label": max ? tr("{n} percent used", { n: Math.round(used / max * 100) }) : tr("Share of the room by type") }, kinds.filter(k => k[2]).map(k => h("i", { class: "b-" + k[0], style: "width:" + Math.min(100, k[2] / all * 100) + "%" }))),
    unlocked && used ? h("span", { class: "ulg" }, kinds.map(k => h("span", {}, h("i", { class: "b-" + k[0] }), k[1], h("em", { class: "num", text: fmt(k[2]) })))) : "");
}

/** (1.88.0) how many files a folder holds, the ones in its folders included */
function filesIn(id) { let n = 0; for (const k of kidsOf(id)) n += k.t === "d" ? filesIn(k.id) : 1; return n; }
/** (1.88.0) "Today", "Yesterday", "12 Dec"; the whole date and time are in the title */
const dayOf = ms => {
  const d = new Date(ms), day = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime(), n = Math.round((day(new Date()) - day(d)) / 86400000);
  if (n === 0 || n === 1) return n ? tr("Yesterday") : tr("Today");
  if (LOC) return d.toLocaleDateString(LOC, d.getFullYear() === new Date().getFullYear() ? { day: "numeric", month: "short" } : { day: "numeric", month: "short", year: "numeric" });
  return d.getDate() + " " + ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][d.getMonth()] + (d.getFullYear() === new Date().getFullYear() ? "" : " " + d.getFullYear());
};
/** (1.88.0) Quick Access on the first page: starred files, then the newest, four in all. Left out while you search or filter, and when there are too few files to need it */
function quickOf() {
  if (tab !== "files" || cwd || q || kindF || sizeF || dateF || !unlocked) return [];
  const fs = live().filter(i => i.t === "f"); if (fs.length < 5) return [];
  const st = i => (meta(i) || {}).st ? 1 : 0;
  return fs.sort((a, b) => st(b) - st(a) || dateOf(b) - dateOf(a)).slice(0, 4);
}
function quick(i) {
  const name = nameOf(i), pic = h("span", { class: "qp " + icoOf(i) }, svg(icoName(i)));
  queueMicrotask(() => thumbWatch(pic, i));
  return h("button", { type: "button", class: "qc" + (sel.has(i.id) ? " sel" : ""), "data-q": i.id, title: name, onclick: () => { cur = i.id; pick1(i.id); }, ondblclick: () => openItem(i) },
    pic, (meta(i) || {}).st ? h("span", { class: "qs", "aria-label": tr("Starred"), text: "★" }) : null, h("span", { class: "qn", text: name }), h("small", { text: dayOf(dateOf(i)) }));
}

/* ---------- the details panel (right side) ---------- */
const KIND = { image: tr("Picture"), video: tr("Video"), audio: tr("Sound"), pdf: tr("PDF document"), text: tr("Text"), zip: tr("Zip archive") };
let detWait = 0;
function details(now) {
  const det = $("det"), fa = $("fa"), ids = [...sel];
  selbtn();
  const i = ids.length === 1 ? byId.get(ids[0]) : null;
  if (!i) { clearTimeout(detWait); detWait = 0; if (keepDet && !det.hidden && !now) { keepDet = false; detWait = setTimeout(() => { detWait = 0; details(true); }, 300); return; } keepDet = false; }
  // (1.80.3) the panel opens a moment after a pick, so a double-click (open) is not thrown off by the list narrowing under the pointer
  else if (det.hidden && !now) { if (!detWait) detWait = setTimeout(() => { detWait = 0; details(true); }, 300); return; }
  else { clearTimeout(detWait); detWait = 0; }
  /* (1.80.3) closed until you pick one file or folder (it used to open with a summary of the folder) */
  if (!i) { det.hidden = true; fa.classList.remove("hasdet"); selbtn(); return; }
  if (tab === "trash") { det.hidden = true; fa.classList.remove("hasdet"); return; }
  det.hidden = false; fa.classList.add("hasdet");
  const isD = i.t === "d", name = nameOf(i), m = meta(i) || {};
  const where = pathOf(i.p || "").map(nameOf).join(" / ");
  const shares = D.shares.filter(x => x.id === i.id).length, canShare = !isD && D.settings.shares, line = (t, v) => h("div", {}, h("dt", { text: t }), h("dd", { text: v }));
  const btn = (icon, text, cls, run) => h("button", { type: "button", class: "btn" + cls, onclick: run }, svg(icon, "i"), text);
  const pv = h(isD || !previewable(i) ? "div" : "button", { class: "pv " + icoOf(i) + lbCls(i) + (isD ? "" : " fc"), type: isD || !previewable(i) ? null : "button", "aria-label": isD || !previewable(i) ? null : tr("Preview {name}", { name }), title: isD || !previewable(i) ? null : tr("Preview"), onclick: isD || !previewable(i) ? null : () => openItem(i) }, icoBody(i, "l"));
  queueMicrotask(() => thumbWatch(pv, i));
  /* (1.88.0) the name on top with Star and Close, the picture (it opens the preview), what there is to know, then the two things people do */
  det.replaceChildren(...[
    h("div", { class: "dh" }, h("h3", { text: name }), h("button", { type: "button", class: "ib star", "aria-pressed": String(!!m.st), "aria-label": m.st ? tr("Remove Star") : tr("Star"), title: m.st ? tr("Remove Star") : tr("Star"), onclick: () => star(i) }, svg("star")), h("button", { type: "button", class: "ib", "aria-label": tr("Close details"), title: tr("Close"), onclick: () => { sel.clear(); row.sync(); } }, svg("x"))),
    pv, m.nt ? h("p", { class: "dnote", text: m.nt }) : null,
    h("dl", {}, line(tr("Type"), isD ? tr("Folder") : (KIND[kindOf(name)] || (ext(name) ? tr("{type} file", { type: ext(name).toUpperCase() }) : tr("File")))), line(tr("Size"), fmt(bytesOf(i))), line(tr("Modified"), dayOf(dateOf(i)) + ", " + new Date(dateOf(i)).toLocaleTimeString(LOC, { hour: "numeric", minute: "2-digit" })),
      line(tr("Folder"), where || tr("My Files")), canShare ? line(tr("Share Link"), shares ? tr("{n} active link|{n} active links", { n: shares }) : tr("None yet")) : null),
    h("div", { class: "acts" }, isD ? btn("folder", tr("Open"), " pri", () => openItem(i)) : null, btn("down", tr("Download"), isD ? "" : " pri", () => download([i.id])), canShare ? btn("link", shares ? tr("Manage Share Link") : tr("Share Link"), "", () => shareBox(i)) : null),
    h("p", { class: "locknote" }, svg("lock"), tr("Locked in your browser. The server can't read it."))].filter(Boolean));
}
function toggleAll() { const vis = shown(); if (sel.size === vis.length) sel.clear(); else for (const x of vis) sel.add(x.id); row.sync(); }
/** Select All: it sits on the Files heading (1.88.0), so it is kept here while the list is drawn again. */
const SELA = $("sela");
function selbtn() {
  const vis = shown(); SELA.hidden = !vis.length; SELA.textContent = sel.size && sel.size === vis.length ? tr("Clear Selection") : tr("Select All"); }
let popId = "";   // (1.80.7) the star just set pops once
async function star(i) {
  if (!await ensureKey()) return;
  const old = meta(i) || {}, m = await SITE.sealJson(Object.assign({}, old, { st: old.st ? 0 : 1 }));
  popId = old.st ? "" : i.id; setTimeout(() => { popId = ""; }, 1200);
  await run(post("rename", { id: i.id, m }), (old.st ? "Star removed: " : "Starred: ") + nameOf(i));
}
function newMenu() {
  closeMenu();
  /** @type {any[][]} */
  const acts = [["up", tr("Upload Files"), () => $("pick").click()], ["folder", tr("Upload Folder"), () => $("pickdir").click()], ["folder", tr("New Folder"), mkdir]];
  if (matchMedia("(pointer:coarse)").matches) acts.splice(2, 0, ["image", tr("Take Photo or Video"), () => $("pickcam").click()]);
  pm = h("div", { class: "pm newm", role: "menu" }, acts.map(a => h("button", { type: "button", role: "menuitem", onclick: () => { closeMenu(); a[2](); } }, svg(a[0]), a[1])));
  document.body.append(pm);
  const r = $("newb").getBoundingClientRect(); pm.style.left = r.left + "px"; pm.style.top = (r.bottom + 4) + "px"; pm.querySelector("button").focus();
  pm.addEventListener("keydown", e => { if (e.key === "Escape") { closeMenu(); $("newb").focus(); } });
}

/* ---------- the little menu ---------- */
let /** @type {any} */ pm = null;
function closeMenu() { if (pm) { const had = pm.contains(document.activeElement); pm.remove(); pm = null; if (had) setTimeout(() => placeBack(keyAt), 0); } }   // (1.86.20) back to the row's More button
function menu(anchor, i, at) {
  closeMenu();
  /** @type {any[][]} */
  const acts = [];
  if (tab === "trash") acts.push(["back", tr("Restore"), () => restore([i.id])], ["trash", tr("Delete Forever"), () => purge([i.id])]);
  else {
    acts.push([i.t === "d" ? "folder" : "file", i.t === "d" || !previewable(i) ? tr("Open") : tr("Preview"), () => openItem(i)]);
    acts.push(["down", i.t === "d" ? tr("Download as Zip") : tr("Download"), () => download([i.id])]);
    if (i.t === "f" && D.settings.shares) acts.push(["share", tr("Share Link"), () => shareBox(i)]);
    const mine = D.shares.filter(x => x.id === i.id);
    if (i.t === "f" && mine.length) acts.push(["link", tr("Copy Share Link"), async () => { try { await navigator.clipboard.writeText(await linkOf(i, mine[mine.length - 1].token)); toast("Link copied."); } catch (e) { toast("Could not copy. Open Share Link instead.", true); } }]);
    if (i.t === "f" && "caches" in window) acts.push(["down", OFFSET.has(i.id) ? tr("Remove from This Device") : tr("Keep on This Device"), async () => { if (OFFSET.has(i.id)) { await offDrop([i.id]); toast("Removed from this device."); render(); } else offKeep(i); }]);
    if (i.t === "f") acts.push(["file", tr("Open in Tools"), () => openInTools(i)], ["share", tr("Send to Telegram"), () => sendTelegram(i)]);
    if (i.t === "f") acts.push(["link", tr("Copy Link to This File"), async () => { try { await navigator.clipboard.writeText(new URL("./#file=" + i.id, location.href).href); toast("Link copied. It opens this file after you log in."); } catch (e) { toast("Could not copy the link.", true); } }]);
    acts.push(["edit", tr("Label and Note"), () => labelBox(i)]);
    if (i.t === "f") acts.push(["star", (meta(i) || {}).st ? tr("Remove Star") : tr("Star"), () => star(i)]);
    if (i.t === "d") acts.push(["folder", (meta(i) || {}).pin ? tr("Unpin from Sidebar") : tr("Pin to Sidebar"), () => pin(i)]);
    acts.push(["edit", tr("Rename"), () => rename(i)], ["move", tr("Move##files"), () => moveBox([i.id])], ["trash", tr("Move to Trash"), () => trash([i.id])]);
  }
  pm = h("div", { class: "pm", role: "menu" }, acts.map(a => h("button", { type: "button", role: "menuitem", onclick: () => { closeMenu(); a[2](); } }, svg(a[0]), a[1])));
  document.body.append(pm);
  const r = anchor.getBoundingClientRect(), w = pm.offsetWidth, hh = pm.offsetHeight;
  if (at) { pm.style.left = Math.max(8, Math.min(innerWidth - w - 8, at.x)) + "px"; pm.style.top = Math.max(8, Math.min(innerHeight - hh - 8, at.y)) + "px"; }
  else {
    pm.style.left = Math.max(8, Math.min(innerWidth - w - 8, r.right - w)) + "px";
    pm.style.top = Math.max(8, Math.min(innerHeight - hh - 8, r.bottom + hh + 12 > innerHeight && r.top > hh ? r.top - hh - 4 : r.bottom + 4)) + "px";
  }
  pm.querySelector("button").focus();
  pm.addEventListener("keydown", e => { const b = [...pm.querySelectorAll("button")], k = b.indexOf(document.activeElement); if (e.key === "ArrowDown") { b[(k + 1) % b.length].focus(); e.preventDefault(); } if (e.key === "ArrowUp") { b[(k + b.length - 1) % b.length].focus(); e.preventDefault(); } if (e.key === "Escape") { closeMenu(); anchor.focus(); } });
}
document.addEventListener("pointerdown", e => { const t = /** @type {Element} */ (e.target); if (pm && !pm.contains(t) && !t.closest(".more") && !t.closest("#newb") && !t.closest("#cjump")) closeMenu(); });

/* ---------- picking several ---------- */
function bulk() {
  const b = $("bulk"); b.replaceChildren();
  const ids = [...sel]; b.hidden = ids.length < 2 && !(ids.length === 1 && tab === "trash"); if (b.hidden) return;
  const btn = (t, f, o) => h("button", { type: "button", class: "btn" + (o && o.danger ? " danger" : ""), text: t, onclick: f });
  const total = ids.reduce((a, id) => a + bytesOf(byId.get(id) || { t: "f" }), 0);
  b.append(h("b", { text: tr("{n} item selected|{n} items selected", { n: ids.length }) }), total ? h("span", { class: "bsz", text: fmt(total) }) : null);
  if (tab === "trash") b.append(btn(tr("Restore"), () => restore(ids)), btn(tr("Delete Forever"), () => purge(ids), { danger: true }));
  else {
    b.append(btn(tr("Download"), () => download(ids)), btn(tr("Move##files"), () => moveBox(ids)));
    const pics = ids.map(id => byId.get(id)).filter(x => x && x.t === "f" && kindOf(nameOf(x)) === "image");
    if (D.settings.shares && ids.length > 1 && pics.length === ids.length && ids.length <= 20) b.append(btn(tr("Share as Gallery"), () => galleryBox(pics)));
    if (ids.length === 1 && byId.get(ids[0]).t === "f" && D.settings.shares) b.append(btn(tr("Share Link"), () => shareBox(byId.get(ids[0]))));
    b.append(btn(tr("Move to Trash"), () => trash(ids), { danger: true }));
  }
  b.append(btn(tr("Clear Selection"), () => { sel.clear(); render(); }));
}

/* ---------- actions ---------- */
async function refresh() {
  const r = await HF("api.php?action=list", { cache: "no-store" }).catch(() => null);
  const j = r && r.ok ? await r.json().catch(() => null) : null;
  if (j && j.ok) { apply(j); await names(); render(); return true; }
  toast("Could not reload the list.", true); return false;
}
async function run(p, okMsg) {
  const j = await p;
  if (!j.ok) { toast(j.error || "That did not work.", true); return false; }
  if (okMsg) toast(okMsg);
  await refresh(); return true;
}
function openItem(i) {
  if (tab === "trash") return toast(i.t === "d" ? "Restore the folder to open it." : "Restore the file to open it.");
  if (i.t === "d") { cwd = i.id; q = ""; $("q").value = ""; sel.clear(); render(); return; }
  if (!unlocked) { ensureKey().then(ok => { if (ok) openItem(byId.get(i.id)); }); return; }
  if (previewable(i)) preview(i); else toast("No preview for this kind of file. Use Download.");
}
async function mkdir() {
  if (!await ensureKey()) return;
  const n = await nameBox(tr("New Folder"), tr("Folder Name"), "", tr("Create"));
  if (n == null) return;
  const fname = uniqueName(cwd, n, "d"), m = await SITE.sealJson({ n: fname });
  await run(post("mkdir", { p: cwd, m }), "Folder made: " + fname);
}
function uniqueName(parent, name, t) {
  const have = new Set(live().filter(i => i.p === parent && i.t === t).map(nameOf));
  if (!have.has(name)) return name;
  const e = t === "f" && /\.[A-Za-z0-9]{1,8}$/.test(name) ? name.slice(name.lastIndexOf(".")) : "", base = e ? name.slice(0, -e.length) : name;
  for (let k = 2; k < 1000; k++) if (!have.has(base + " (" + k + ")" + e)) return base + " (" + k + ")" + e;
  return name;
}
async function rename(i) {
  if (!await ensureKey()) return;
  const n = await nameBox(i.t === "d" ? tr("Rename Folder") : tr("Rename File"), tr("Name"), nameOf(i), tr("Save"));
  if (n == null || n === nameOf(i)) return;
  const old = meta(i) || {};
  const m = await SITE.sealJson(Object.assign({}, old, { n })), was = nameOf(i), id = i.id;
  if (!await run(post("rename", { id, m }), "")) return;
  const msg = "Renamed: " + was + " to " + n;
  if (window.HUB) HUB.undo(msg, async () => { await run(post("rename", { id, m: await SITE.sealJson(old) }), "Name put back: " + was); }); else toast(msg);
}
function folderPicker(skip, current) {
  const skipSet = new Set(); for (const id of skip) { skipSet.add(id); (function walk(x) { for (const k of kidsOf(x)) if (k.t === "d") { skipSet.add(k.id); walk(k.id); } })(id); }
  const out = [{ id: "", n: tr("My Files"), d: 0 }];
  (function walk(parent, d) { for (const f of kidsOf(parent).filter(x => x.t === "d").sort((a, b) => nameOf(a).localeCompare(nameOf(b), undefined, { numeric: true }))) { if (skipSet.has(f.id)) continue; out.push({ id: f.id, n: nameOf(f), d }); walk(f.id, d + 1); } })("", 1);
  return out;
}
async function moveBox(ids) {
  if (!await ensureKey()) return;
  let to = cwd;
  const box = h("div", { class: "pick", role: "group", "aria-label": tr("Folders") });
  const draw = () => { box.replaceChildren(...folderPicker(ids).map(f => h("button", { type: "button", "aria-pressed": String(f.id === to), style: "padding-left:" + (12 + f.d * 18) + "px", onclick: () => { to = f.id; draw(); } }, svg("folder", "i"), f.n))); };
  draw();
  await openDialog(ids.length === 1 ? tr("Move {name}", { name: nameOf(byId.get(ids[0])) }) : tr("Move {n} Item|Move {n} Items", { n: ids.length }), [h("p", { text: tr("Pick the folder to move it into.") }), box], [cancelBtn, { text: tr("Move Here"), pri: true, run: async () => {
    const err = await moveTo(ids, to); if (err) { derr(err); return false; }
  } }]);
}
/* (1.79.3) Drag files and folders onto a folder, a folder name in the path above the list, or the Trash. A picked row drags everything picked. */
async function moveTo(ids, to) {   // gives back why it did not work
  const what = ids.length === 1 ? nameOf(byId.get(ids[0])) : ids.length + " items", dest = to ? " to " + nameOf(byId.get(to)) : " to My Files";
  const back = ids.map(id => [id, (byId.get(id) || {}).p || ""]);
  const j = await post("move", { ids, p: to });
  if (!j.ok) return j.error || "That did not work.";
  sel.clear(); await refresh(); movedMsg("Moved: " + what + dest, back); return "";
}
/* Messages are written in English (Settings > Logs goes by the words) and shown in the site's language by the shell, which finds the line they were made from.
   The ones with a number in them: "Moved: {n} item to {to}|Moved: {n} items to {to}", "Moved: {n} item to My Files|Moved: {n} items to My Files",
   "Moved to the Trash: {n} item|Moved to the Trash: {n} items", "Uploaded {n} file, the last one {name}|Uploaded {n} files, the last one {name}" */
/** (1.80.0) Move can be undone: each item goes back to the folder it came from */
function movedMsg(msg, back) {
  if (!window.HUB) return toast(msg);
  HUB.undo(msg, async () => {
    const by = new Map(); for (const [id, p] of back) { if (!by.has(p)) by.set(p, []); /** @type {any[]} */ (by.get(p)).push(id); }
    for (const [p, ids] of by) await post("move", { ids, p });
    await refresh(); toast("Moved back");
  });
}
function dragSetup() {
  let /** @type {any} */ ids = null, /** @type {any} */ over = null;
  /** @param {Event} e */
  const target = e => {
    if (!ids) return null;
    const at = /** @type {Element | null} */ (e.target);
    const r = /** @type {HTMLElement | null} */ (at && at.closest ? at.closest(".row[data-id]") : null);
    if (r) { const f = byId.get(r.dataset.id); return f && f.t === "d" && !ids.includes(f.id) ? { el: r, to: f.id } : null; }
    const c = /** @type {HTMLElement | null} */ (at && at.closest ? at.closest("#crumbs button[data-to]") : null);
    if (c && c.getAttribute("aria-current") !== "page") return { el: c, to: c.dataset.to };
    const t = at && at.closest ? at.closest('#tabs button[data-t="trash"]') : null;
    return t ? { el: t, to: null } : null;
  };
  const clear = () => { if (over) over.classList.remove("dropto"); over = null; };
  document.addEventListener("dragstart", e => {
    const at = /** @type {Element | null} */ (e.target), r = /** @type {HTMLElement | null} */ (at && at.closest ? at.closest(".row[data-id]") : null), dt = e.dataTransfer;
    if (!r || !dt || tab === "trash" || !byId.has(r.dataset.id)) return;
    ids = sel.has(r.dataset.id) ? [...sel] : [r.dataset.id];
    dt.effectAllowed = "move"; dt.setData("application/x-hub-files", JSON.stringify(ids));
    for (const x of document.querySelectorAll(".row[data-id]")) x.classList.toggle("dragging", ids.includes(/** @type {HTMLElement} */ (x).dataset.id));
  });
  document.addEventListener("dragend", () => { ids = null; clear(); for (const x of document.querySelectorAll(".row.dragging")) x.classList.remove("dragging"); });
  document.addEventListener("dragover", e => { const t = target(e); if (!t) { clear(); return; } e.preventDefault(); if (e.dataTransfer) e.dataTransfer.dropEffect = "move"; if (over !== t.el) { clear(); over = t.el; over.classList.add("dropto"); } });
  document.addEventListener("drop", e => {
    const t = target(e); if (!t) return; e.preventDefault(); const go = ids; ids = null; clear();
    for (const x of document.querySelectorAll(".row.dragging")) x.classList.remove("dragging");
    if (t.to == null) trash(go); else moveTo(go, t.to).then(err => { if (err) toast(err, true); });
  });
}
async function trash(ids) {
  sel.clear();
  const what = ids.length === 1 ? nameOf(byId.get(ids[0])) : ids.length + " items";
  if (!await run(post("trash", { ids }), "")) return;
  const msg = "Moved to the Trash: " + what;
  if (window.HUB) HUB.undo(msg, () => restore(ids)); else toast(msg);
}
async function restore(ids) { sel.clear(); await run(post("restore", { ids }), "Restored."); }
async function purge(ids) {
  offDrop(ids);
  if (!await confirmBox(tr("Delete Forever?"), ids.length === 1 ? tr("This can't be undone.") : tr("This {n} item can't be brought back.|These {n} items can't be brought back.", { n: ids.length }), tr("Delete Forever"), true)) return;
  sel.clear(); await run(post("purge", { ids }), "Deleted.");
}

/* ---------- download ---------- */
async function download(ids) {
  if (!await ensureKey()) return;
  const items = ids.map(id => byId.get(id)).filter(Boolean);
  try {
    if (items.length === 1 && items[0].t === "f") {
      const i = items[0], p = progress(tr("Downloading {name}", { name: nameOf(i) }), nameOf(i), sizeOf(i));
      try { const r = await readFile(i, "application/octet-stream", n => p.add(n, sizeOf(i))); save(r.blob, nameOf(i)); p.done(tr("Downloaded")); } catch (e) { p.fail(why(e)); }
      return;
    }
    /* folders and several files: one zip, made here */
    const files = [];
    const collect = (i, base) => { if (i.t === "f") files.push({ i, path: base + nameOf(i) }); else for (const k of kidsOf(i.id)) collect(k, base + nameOf(i) + "/"); };
    for (const i of items) collect(i, "");
    const total = files.reduce((a, f) => a + (sizeOf(f.i) || 0), 0);
    if (!files.length) return toast("There is nothing in there to download.");
    if (total > 3.5 * 1024 * 1024 * 1024) return toast("That is too much for one zip (" + fmt(total) + "). Download the folders inside it one at a time.", true);
    const p = progress(tr("Making a zip of {n} file|Making a zip of {n} files", { n: files.length }), "", total, true);
    try {
      const out = []; let done = 0;
      for (const f of files) { const r = await readFile(f.i, "application/octet-stream", n => { done += n; p.add(done, total, true); }); out.push({ path: f.path, blob: r.blob, crc: r.crc, size: r.size, mt: dateOf(f.i) }); }
      const nm = items.length === 1 ? nameOf(items[0]) : tr("Files");
      save(zipOf(out), nm + ".zip"); p.done(tr("Zip ready"));
    } catch (e) { p.fail(why(e)); }
  } catch (e) { toast(why(e) || "Could not download.", true); }
}

/* ---------- preview ---------- */
const previewable = i => i.t === "f" && ["image", "video", "audio", "pdf", "text"].includes(kindOf(nameOf(i))) && (sizeOf(i) || 0) <= PREVIEW_MAX;
const pdlg = $("pdlg"), pbox = $("pbox");
/** (1.80.0) a small, safe Markdown: headings, bold, italic, code, links (http and https only), lists, quotes, rules. Everything is made with textContent, never HTML. */
function mdInline(text) {
  const out = document.createDocumentFragment(), re = /(`[^`]+`)|(\*\*[^*]+\*\*)|(\*[^*\s][^*]*\*)|(\[[^\]]+\]\((https?:\/\/[^)\s]+)\))/g;
  let at = 0, m;
  while ((m = re.exec(text))) {
    if (m.index > at) out.append(text.slice(at, m.index));
    if (m[1]) out.append(h("code", { text: m[1].slice(1, -1) }));
    else if (m[2]) out.append(h("b", { text: m[2].slice(2, -2) }));
    else if (m[3]) out.append(h("i", { text: m[3].slice(1, -1) }));
    else out.append(h("a", { href: m[5], target: "_blank", rel: "noopener noreferrer", text: m[4].slice(1, m[4].indexOf("]")) }));
    at = m.index + m[0].length;
  }
  if (at < text.length) out.append(text.slice(at));
  return out;
}
function markdown(src) {
  const root = h("div", { class: "md" }), lines = src.replace(/\r/g, "").split("\n");
  let k = 0, para = [], /** @type {any} */ list = null;
  const flush = () => { if (para.length) { root.append(h("p", {}, mdInline(para.join(" ")))); para = []; } list = null; };
  while (k < lines.length) {
    const l = lines[k++]; let m;
    if (/^```/.test(l)) { flush(); const code = []; while (k < lines.length && !/^```/.test(lines[k])) code.push(lines[k++]); k++; root.append(h("pre", { class: "mdc", text: code.join("\n") })); }
    else if ((m = /^(#{1,6})\s+(.*)$/.exec(l))) { flush(); root.append(h("h" + m[1].length, {}, mdInline(m[2]))); }
    else if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(l)) { flush(); root.append(h("hr")); }
    else if ((m = /^\s*(?:[-*+]|\d+\.)\s+(.*)$/.exec(l))) { if (!list) { para.length && flush(); list = h(/^\s*\d/.test(l) ? "ol" : "ul"); root.append(list); } list.append(h("li", {}, mdInline(m[1]))); }
    else if ((m = /^>\s?(.*)$/.exec(l))) { flush(); root.append(h("blockquote", {}, mdInline(m[1]))); }
    else if (!l.trim()) flush();
    else { list = null; para.push(l.trim()); }
  }
  flush(); return root;
}
let pvList = /** @type {any[]} */ ([]), pvAt = 0, pvUrl = "", pvGen = 0, pvDir = 0;
function preview(i) {
  if (!pdlg.open) { pvList = shown().filter(previewable); pdlg.showModal(); pdlg.onclose = () => { pvGen++; if (pvUrl) URL.revokeObjectURL(pvUrl); pvUrl = ""; pbox.replaceChildren(); }; }
  pvAt = Math.max(0, pvList.findIndex(x => x.id === i.id)); if (!pvList.length) pvList = [i];
  return pvShow(i);
}
function pvStep(d) { if (pvList.length < 2) return; pvDir = d; pvAt = (pvAt + d + pvList.length) % pvList.length; pvShow(pvList[pvAt]); }
async function pvShow(i) {
  const gen = ++pvGen; if (pvUrl) { URL.revokeObjectURL(pvUrl); pvUrl = ""; }
  const name = nameOf(i), k = kindOf(name), mime = MIME[ext(name)] || (k === "text" ? "text/plain" : "application/octet-stream");
  const tb = (t, f, label, id) => h("button", { type: "button", class: "btn pb", text: t, id, "aria-label": label || t, onclick: f });
  const many = pvList.length > 1, img = k === "image";
  const zoom = /** @type {any} */ ({ z: 1 });
  const setZoom = z => { zoom.z = Math.max(.25, Math.min(6, z)); const im = pbox.querySelector("img"); if (im) { im.style.maxWidth = zoom.z === 1 ? "100%" : "none"; im.style.maxHeight = zoom.z === 1 ? "" : "none"; im.style.width = zoom.z === 1 ? "" : Math.round(zoom.z * (zoom.w || im.naturalWidth || 400)) + "px"; } const zl = $("pzl"); if (zl) zl.textContent = Math.round(zoom.z * 100) + "%"; };
  pbox.replaceChildren(h("div", { class: "ph" }, h("b", { text: name, title: name }), many ? h("span", { class: "pcount", id: "pcount", text: tr("{a} of {b}", { a: pvAt + 1, b: pvList.length }) }) : null,
    many ? tb("‹", () => pvStep(-1), tr("Previous"), "pprev") : null, many ? tb("›", () => pvStep(1), tr("Next"), "pnext") : null,
    img ? tb("−", () => setZoom(zoom.z / 1.25), tr("Zoom Out"), "pzo") : null, img ? h("span", { class: "pcount", id: "pzl", text: "100%" }) : null, img ? tb("+", () => setZoom(zoom.z * 1.25), tr("Zoom In"), "pzi") : null, img ? tb(tr("Fit"), () => setZoom(1), tr("Fit to Window"), "pfit") : null,
    tb(tr("Full Screen"), () => { const pv = $("pv"); if (document.fullscreenElement) document.exitFullscreen(); else if (pv && pv.requestFullscreen) pv.requestFullscreen().catch(() => {}); }, tr("Full Screen"), "pfs"),
    i.t === "f" && D.settings.shares ? tb(tr("Share"), () => { pdlg.close(); shareBox(i); }, tr("Share"), "pshare") : null,
    tb(tr("Download"), () => download([i.id]), tr("Download"), "pdl"), tb(tr("Close"), () => pdlg.close(), tr("Close"), "pclose")), h("div", { class: "pv", id: "pv", text: tr("Opening…") }));
  const fb = $(pvDir > 0 && $("pnext") ? "pnext" : pvDir < 0 && $("pprev") ? "pprev" : $("pnext") ? "pnext" : "pclose"); if (fb) fb.focus();   // the key stays inside the preview
  pbox.onkeydown = e => { if (e.key === "ArrowLeft") { e.preventDefault(); pvStep(-1); } else if (e.key === "ArrowRight") { e.preventDefault(); pvStep(1); } else if (img && (e.key === "+" || e.key === "=")) setZoom(zoom.z * 1.25); else if (img && e.key === "-") setZoom(zoom.z / 1.25); else if (img && e.key === "0") setZoom(1); };
  pbox.onwheel = e => { if (img && e.ctrlKey) { e.preventDefault(); setZoom(zoom.z * (e.deltaY < 0 ? 1.1 : 1 / 1.1)); } };
  try {
    const r = await readFile(i, mime), pv = $("pv"); if (!pdlg.open || gen !== pvGen) return;
    pv.replaceChildren();
    if (k === "text") { const t = await r.blob.slice(0, 600000).text(), more = r.size > 600000 ? "\n\n… " + tr("(only the start is shown)") : ""; if (gen !== pvGen) return; if (ext(name) === "md") { pv.classList.add("mdv"); pv.append(markdown(t + more)); } else pv.append(h("pre", { text: t + more })); return; }
    pvUrl = URL.createObjectURL(r.blob);
    if (k === "image") {
      const heic = /^hei[cf]$/.test(ext(name));
      const im = h("img", { src: pvUrl, alt: name, onload: e => { zoom.w = e.target.naturalWidth; }, onerror: () => {
        // (1.80.3) HEIC is a picture, but only Safari and a few browsers can draw it: elsewhere the preview says so and offers Tools' converter
        if (!heic || gen !== pvGen) return;
        pv.replaceChildren(h("p", { class: "pvno", text: tr("This browser cannot show HEIC pictures. Open it in Tools to convert it to JPG or PNG, or download it.") }), h("button", { type: "button", class: "btn pri", text: tr("Open in Tools"), onclick: () => { pdlg.close(); openInTools(i); } }));
      } }); pv.append(im);
    }
    else if (k === "video") pv.append(h("video", { src: pvUrl, controls: true }));
    else if (k === "audio") pv.append(h("audio", { src: pvUrl, controls: true }));
    else pv.append(h("iframe", { src: pvUrl, title: name }));
  } catch (e) { const pv = $("pv"); if (pv && gen === pvGen) pv.textContent = trm(why(e)); }
}

/* ---------- uploads (and downloads): the Transfers box ----------
   (1.66.0) One card per file, shown as soon as it is picked or dropped: Waiting (dashed, "Ready to upload"), Locking (encrypted in this
   browser), Uploading with its % and a thin bar, Failed (red, with ↻ to try again), Done ("Uploaded · 1.8 MB", stays until Clear Done or the
   box is closed). × takes a waiting file off the list, or stops one that is going (the half file is thrown away on the server: put_abort).
   At the top: "Uploading 2 of 5", one overall bar, Stop All and Clear Done. Downloads and zips use the same cards. */
const ups = $("ups"); let /** @type {any} */ upList = null, /** @type {any} */ upHead = null, /** @type {any} */ upAll = null;
/** @type {any[]} every card in the box, oldest first */
const xfers = [];
const XI = { wait: "M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z", bad: "M12 8v5M12 16.5h.01M10.3 3.9 2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z", done: "M5 12.5l4.5 4.5L19 7",
  re: "M20 11a8 8 0 0 0-14.9-3M4 4v4h4M4 13a8 8 0 0 0 14.9 3M20 20v-4h-4", x: "M6 6l12 12M18 6 6 18", stop: "M8 8h8v8H8z" };
const xsvg = d => { const v = document.createElementNS("http://www.w3.org/2000/svg", "svg"), pa = document.createElementNS("http://www.w3.org/2000/svg", "path"); v.setAttribute("viewBox", "0 0 24 24"); v.setAttribute("aria-hidden", "true"); pa.setAttribute("d", d); v.append(pa); return v; };
function upBox() {
  if (upList) return;
  upHead = h("b", { class: "uht", "aria-live": "polite" });
  const clear = h("button", { type: "button", class: "ubtn", text: tr("Clear Done"), onclick: () => { for (const x of xfers.slice()) if (x.state === "done" || x.state === "stop") x.drop(); upSync(); } });
  const stopAll = h("button", { type: "button", class: "ubtn", text: tr("Stop All"), onclick: () => { for (const x of xfers) if (x.state === "wait" || x.state === "lock" || x.state === "go") x.stop(); upSync(); } });
  const hide = h("button", { type: "button", class: "ib", "aria-label": tr("Close Transfers"), onclick: () => { for (const x of xfers.slice()) if (x.state === "done" || x.state === "stop" || x.state === "bad") x.drop(); upSync(); if (!xfers.length) ups.hidden = true; } }, svg("x"));
  upAll = h("i");
  ups.replaceChildren(h("div", { class: "uph" }, upHead, clear, stopAll, hide), h("div", { class: "upbar" }, upAll), upList = h("div", { class: "upl" }));
  /** @type {any} */ (ups)._clear = clear; /** @type {any} */ (ups)._stop = stopAll;
}
/* (1.89.14) Messages show in the same corner. They stay above the box, however tall it is, and come back down when it closes
   (also when less than two messages fit above it, as on a small phone with the details open). */
function upRoom() {
  const top = ups.getClientRects().length ? ups.getBoundingClientRect().top : 0;
  if (top > 180) document.documentElement.style.setProperty("--ix-over", Math.round(innerHeight - top + 10) + "px");
  else document.documentElement.style.removeProperty("--ix-over");
}
{ const ro = new ResizeObserver(upRoom); ro.observe(ups); ro.observe($("det")); addEventListener("resize", upRoom);   // the details sheet lifts the box on a phone
  new MutationObserver(upRoom).observe(document.documentElement, { attributes: true, attributeFilter: ["data-ix-nav", "data-ix-glass"] }); }   // the box moves with the bar, without changing its size
function upSync() {
  if (!upList) return;
  const going = xfers.filter(x => x.state === "go" || x.state === "lock"), waiting = xfers.filter(x => x.state === "wait"), done = xfers.filter(x => x.state === "done");
  const ups1 = xfers.filter(x => x.up), cur = ups1.findIndex(x => x.state === "go" || x.state === "lock");
  upHead.textContent = cur >= 0 ? tr("Uploading {a} of {b}", { a: cur + 1, b: ups1.length }) : going.length ? xfers.find(x => x.state === "go" || x.state === "lock").label : waiting.length ? tr("Waiting") + ": " + waiting.length : done.length ? tr("Transfers · {n} done", { n: done.length }) : tr("Transfers");
  const tot = xfers.reduce((a, x) => a + (x.total || 0), 0), got = xfers.reduce((a, x) => a + (x.state === "done" ? (x.total || 0) : x.state === "go" ? (x.total || 0) * x.frac : 0), 0);
  upAll.style.width = tot ? Math.round(got / tot * 100) + "%" : (done.length && !going.length && !waiting.length ? "100%" : "0%");
  /** @type {any} */ (ups)._clear.hidden = !xfers.some(x => x.state === "done" || x.state === "stop");
  /** @type {any} */ (ups)._stop.hidden = !(going.length + waiting.length);
  if (!xfers.length) ups.hidden = true;
}
/** One card. name: the file's name (its type card shows while it waits or is done); up: an upload (retry runs again) */
function xfer(label, name, total, up, zip) {
  upBox(); ups.hidden = false;
  const ic = h("span", { class: "uic" }), nm = h("b", { text: name || label }), sub = h("small"), bar = h("span", { class: "upb" });
  const re = h("button", { type: "button", class: "ib re", "aria-label": tr("Try {name} again", { name: name || label }), title: tr("Try again"), hidden: true }, xsvg(XI.re));
  const x = h("button", { type: "button", class: "ib", "aria-label": tr("Remove {name}", { name: name || label }) });
  const el = h("div", { class: "uc" }, ic, h("span", { class: "ut" }, nm, sub), re, x, bar);
  upList.append(el);
  const card = { label, name, total: total || 0, frac: 0, got: 0, up, state: "", stopped: false, retry: /** @type {any} */ (null),
    set(st, text) {
      card.state = st; el.className = "uc " + st; sub.textContent = text;
      if (st === "go" || st === "lock") { if (!ic.querySelector(".ix-spin")) ic.replaceChildren(h("span", { class: "ix-spin", "aria-hidden": "true" }, h("i"), h("i"), h("i"))); }
      else ic.replaceChildren(st === "bad" ? xsvg(XI.bad) : st === "stop" ? xsvg(XI.stop) : name && FC ? FC.make(name, "s") : xsvg(st === "done" ? XI.done : XI.wait));
      re.hidden = st !== "bad" || !card.retry;
      x.setAttribute("aria-label", st === "go" || st === "lock" ? tr("Stop {name}", { name: name || label }) : tr("Remove {name}", { name: name || label })); x.replaceChildren(xsvg(XI.x));
      bar.style.width = st === "go" ? Math.round(card.frac * 100) + "%" : "0";
      upSync();
    },
    add(n, tot, absolute) { const t = tot || card.total; if (tot) card.total = tot; const done = absolute ? n : (card.got || 0) + n; card.got = done; card.frac = t ? Math.min(1, done / t) : 0;
      card.set("go", (up ? tr("Uploading") : zip ? tr("Making the zip") : tr("Downloading")) + " · " + (t ? Math.round(card.frac * 100) + "%" : fmt(done))); },
    done(t) { card.frac = 1; card.set("done", t || tr("Done")); },
    fail(t) { card.set("bad", trm(t || "Failed. Try again.")); x.title = trm(t); },
    stop() { card.stopped = true; if (card.state === "wait") card.set("stop", tr("Not uploaded")); },
    drop() { el.remove(); xfers.splice(xfers.indexOf(card), 1); }
  };
  x.onclick = () => { if (card.state === "go" || card.state === "lock") { card.stopped = true; sub.textContent = tr("Stopping…"); } else if (card.state === "wait") { card.stop(); } else { card.drop(); upSync(); } };
  re.onclick = () => { if (card.retry) card.retry(); };
  xfers.push(card); card.set("wait", up ? tr("Ready to upload") : tr("Waiting"));
  return card;
}
/* downloads and zips: a card that starts at once */
function progress(label, name, total, zip) { const c = xfer(label, name, total, false, zip); c.set("go", zip ? tr("Making the zip") : tr("Downloading") + " · 0%"); return c; }
let queue = Promise.resolve();
function uploadAll(entries) {   // [{file, parts: [folder names]}]
  if (!entries.length) return;
  const base = cwd;   // the folder the files were dropped into, even if you open another one while they wait
  const jobs = entries.map(e => ({ e, card: e.file ? xfer(tr("Uploading {name}", { name: e.file.name }), e.file.name, e.file.size, true) : null }));
  queue = queue.then(() => doUploads(jobs, base)).catch(e => toast(e.message || "Upload stopped.", true));
}
async function doUploads(jobs, base) {
  if (!await ensureKey()) { for (const j of jobs) if (j.card && j.card.state === "wait") j.card.set("stop", tr("Not uploaded (locked)")); return; }
  const made = new Map([["", base]]);
  const folderFor = async parts => {
    let parent = base, key = "";
    for (const nm of parts) {
      key += "/" + nm;
      if (!made.has(key)) {
        const have = live().find(i => i.t === "d" && i.p === parent && nameOf(i) === nm);
        if (have) made.set(key, have.id);
        else {
          const m = await SITE.sealJson({ n: nm }), j = await post("mkdir", { p: parent, m });
          if (!j.ok) throw new Error(j.error);
          await refresh();
          const f = live().find(i => i.t === "d" && i.p === parent && nameOf(i) === nm); if (!f) throw new Error("Could not make a folder.");
          made.set(key, f.id);
        }
      }
      parent = /** @type {string} */ (made.get(key));
    }
    return parent;
  };
  let okN = 0, okName = "";
  const one = async j => {
    const c = j.card;
    if (!c) { await folderFor(j.e.parts); return; }   // an empty folder that was dropped
    if (c.stopped || c.state !== "wait") return;
    c.retry = () => { c.stopped = false; c.frac = 0; c.got = 0; c.set("wait", tr("Ready to upload")); queue = queue.then(() => one(j)).then(() => refresh()).catch(e => toast(e.message || "Upload stopped.", true)); };
    try {
      c.set("lock", tr("Locking in your browser"));
      const parent = await folderFor(j.e.parts);
      const same = live().find(x => x.t === "f" && x.p === parent && nameOf(x) === j.e.file.name);
      if (same) {
        const ch = await clashChoice(j.e.file.name);
        if (ch === "skip") { c.set("stop", tr("Skipped. The same name is already there.")); return; }
        if (ch === "replace") { await post("trash", { ids: [same.id] }); await refresh(); toast("The old " + j.e.file.name + " is in the Trash."); }
      }
      await uploadOne(j.e.file, parent, c); okN++; okName = j.e.file.name;
      c.done(tr("Uploaded") + " · " + fmt(j.e.file.size));
    } catch (x) { if (c.stopped) c.set("stop", tr("Stopped. Nothing was kept.")); else c.fail(why(x) || "Upload failed. Try again."); }
  };
  for (const j of jobs) await one(j);
  await refresh();
  if (okN) toast(okN === 1 ? "Uploaded: " + okName : "Uploaded " + okN + " files, the last one " + okName);
}
/** (1.80.0) A file with this name is already in the folder: Keep Both (the new one gets a number), Replace (the old one goes to the Trash), or Skip. "Do this for the rest" remembers the answer for this batch. */
let clashAll = "";
async function clashChoice(name) {
  if (clashAll) return clashAll;
  const all = h("input", { type: "checkbox", id: "clall" });
  let ch = "skip";
  const r = await openDialog(tr("Name Already Used"), [h("p", { text: tr("A file called {name} is already in this folder.", { name }) }), h("label", { class: "chk", for: "clall" }, all, " " + tr("Do this for the rest"))],
    [{ text: tr("Skip"), run: () => { ch = "skip"; } }, { text: tr("Replace"), run: () => { ch = "replace"; } }, { text: tr("Keep Both"), pri: true, run: () => { ch = "keep"; } }]);
  if (r == null) ch = "skip";
  if (all.checked) { clashAll = ch; setTimeout(() => { clashAll = ""; }, 60000); }
  return ch;
}
async function uploadOne(file, parent, p, resume) {
  const raw = crypto.getRandomValues(new Uint8Array(32)), fk = await fileKey(raw, ["encrypt"]);
  const n = Math.max(1, Math.ceil(file.size / PIECE)), z = file.size + n * OVER;
  const name = uniqueName(parent, file.name || "file", "f");
  const m = await SITE.sealJson({ n: name, ty: file.type || "", s: file.size, mt: file.lastModified || Date.now() });
  const k = await SITE.seal(b64(raw)); raw.fill(0);
  const st = await post("put_start", { p: parent, m, k, c: n, z });
  if (!st.ok) throw new Error(st.error || "Could not start.");
  const id = st.id; let sent = 0;
  await sendPieces(file, fk, id, n, p, new Set(), () => sent, v => { sent = v; });
}
/** The pieces of one file, one by one. have: pieces the server already holds (Resume skips them). A failed or stopped upload is thrown away on the server unless keep is set. */
async function sendPieces(file, fk, id, n, p, have, getSent, setSent, keep) {
  let sent = getSent();
  try {
    for (let i = 0; i < n; i++) {
      if (have.has(i)) { sent += Math.min(PIECE, file.size - i * PIECE); setSent(sent); p.add(sent, file.size || 1, true); continue; }
      const plain = await file.slice(i * PIECE, Math.min(file.size, (i + 1) * PIECE)).arrayBuffer();
      const body = await lockPiece(fk, plain, i, n);
      let /** @type {any} */ r = null;
      for (let t = 0; t < 3 && !(r && r.ok); t++) { r = await HF("api.php?action=put_chunk&id=" + id + "&n=" + i, { method: "POST", headers: { "Content-Type": "application/octet-stream" }, body }).catch(() => null); if (r && !r.ok && r.status !== 502 && r.status !== 504) break; }
      if (!r || !r.ok) { const j = r ? await r.json().catch(() => ({})) : {}; throw new Error(j.error || trm(failMsg(r ? r.status : 0)) + " " + tr("The upload stopped.")); }
      sent += plain.byteLength; setSent(sent); p.add(sent, file.size || 1, true);
      if (p.stopped) throw new Error("Stopped");   // (1.66.0) × on its card: the half file is thrown away below
    }
    const dn = await post("put_done", { id }); if (!dn.ok) throw new Error(dn.error || "The file did not finish.");
  } catch (e) { if (!keep) await post("put_abort", { id }); throw e; }
}
/* what was dropped: files, and folders with everything in them */
async function dropped(dt) {
  const out = [];
  const walk = async (en, parts) => {
    if (en.isFile) { const f = await new Promise((res, rej) => en.file(res, rej)); out.push({ file: f, parts }); }
    else if (en.isDirectory) {
      const rd = en.createReader(), kids = []; for (;;) { const b = await new Promise((res, rej) => rd.readEntries(res, rej)); if (!b.length) break; kids.push(...b); }
      if (!kids.length) out.push({ file: null, parts: parts.concat(en.name), empty: true });
      for (const k of kids) await walk(k, parts.concat(en.name));
    }
  };
  const items = [...(dt.items || [])].map(it => it.webkitGetAsEntry && it.webkitGetAsEntry()).filter(Boolean);
  if (items.length) for (const en of items) await walk(en, en.isDirectory ? [] : []);
  else for (const f of dt.files) out.push({ file: f, parts: [] });
  return out.filter(x => x.file);
}

/* ---------- share links ---------- */
/** (1.80.0) The proof of a link's password: PBKDF2 of the password with the file key as salt. The server keeps only a hash of it; share.js makes the same proof. */
async function shareProof(password, raw) {
  const salt = new Uint8Array(raw.length + 12); salt.set(te.encode("hub-share-pw"), 0); salt.set(raw, 12);
  const base = await crypto.subtle.importKey("raw", te.encode(password), "PBKDF2", false, ["deriveBits"]);
  return b64u(new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: 150000 }, base, 256)));
}
const linkOf = async (i, token) => { const raw = await rawKeyOf(i); const u = new URL("share.html", location.href); u.searchParams.set("t", token); u.hash = b64u(raw); raw.fill(0); return u.href; };
const ENDS = [["0", tr("Never")], ...[1, 7, 30, 90].map(n => [String(n * 86400), tr("After {n} day|After {n} days", { n })])];   // when a link ends
/** a line about each link: password, downloads used, end date */
const shareNote = x => [x.pw ? tr("Password") : "", x.lim ? tr("{a} of {n} download used|{a} of {n} downloads used", { a: x.dl, n: x.lim }) : "", x.exp ? tr("ends {date}", { date: when(x.exp * 1000) }) : tr("never ends")].filter(Boolean).join(" · ");
/** (1.80.0) a QR code of a link, made here (the library is the one Settings uses) */
let /** @type {any} */ qrLoad = null;
function qrMake(text, into) {
  if (!qrLoad) qrLoad = new Promise((res, rej) => { const sc = document.createElement("script"); sc.src = "../hub/core/assets/vendor/qrcode.js"; sc.onload = res; sc.onerror = rej; document.head.append(sc); });
  return qrLoad.then(() => { const q = /** @type {any} */ (window).qrcode(0, "M"); q.addData(text); q.make(); into.innerHTML = q.createImgTag(5, 8); const im = into.querySelector("img"); if (im) im.setAttribute("alt", tr("QR code of the link")); }).catch(() => { into.textContent = tr("Could not make the QR code."); });
}
/** (1.80.1) One link for several pictures: each picture gets its own share link (same end date, limit and password), and the gallery link holds them all */
async function galleryBox(pics) {
  if (!await ensureKey()) return;
  const exp = h("select", { id: "gexp", "aria-label": tr("Link Ends") }, ENDS.slice(0, 4).map(o => h("option", { value: o[0], text: o[1] })));
  const pw = h("input", { type: "password", id: "gpw", autocomplete: "new-password", placeholder: tr("No password"), "aria-label": tr("Password") });
  const out = h("div", { class: "links" });
  await openDialog(tr("Share {n} Picture|Share {n} Pictures", { n: pics.length }), [h("p", { text: tr("Makes one link that shows all these pictures together. Each picture also has its own link, so you can remove them one by one in Shared Links. Pictures stay locked in your browser: the keys are in the link, after the #.") }),
    h("div", { class: "shend" }, h("label", { for: "gexp", text: tr("Link Ends") }), exp, h("label", { for: "gpw", text: tr("Password (Optional)") }), pw), out],
  [{ text: tr("Make the Gallery Link"), pri: true, left: true, run: async () => {
    const ts = [], ks = [];
    for (const i of pics) {
      const raw = await rawKeyOf(i), fk = await fileKey(raw, ["encrypt"]), m1 = meta(i) || { n: nameOf(i), s: sizeOf(i) };
      const body = { id: i.id, sm: await V.seal(fk, JSON.stringify({ n: m1.n, ty: m1.ty || "", s: m1.s })), exp: +exp.value ? Math.floor(Date.now() / 1000) + +exp.value : 0, lim: 0 };
      if (pw.value) body.pw = await shareProof(pw.value, raw);
      const j = await post("share_create", body); if (!j.ok) { derr(j.error); raw.fill(0); return false; }
      ts.push(j.token); ks.push(b64u(raw)); raw.fill(0);
    }
    const u = new URL("share.html", location.href); u.searchParams.set("t", ts.join(",")); u.hash = ks.join(",");
    await refresh();
    const fld = h("div", { class: "uf-host" }); fld.innerHTML = HUB.linkField({ value: u.href, prefix: tr("Link"), readonly: true, label: tr("Gallery link") });
    out.replaceChildren(h("div", { class: "lk" }, h("div", { class: "meta", text: tr("Gallery link for {n} picture|Gallery link for {n} pictures", { n: pics.length }) }), h("div", { class: "linkbox" }, fld)));
    try { await navigator.clipboard.writeText(u.href); toast("Gallery link made and copied."); } catch (e) { toast("Gallery link made."); }
    return false;
  } }, { text: tr("Done"), run: () => {} }]);
}
async function shareBox(i) {
  if (!await ensureKey()) return;
  const raw = await rawKeyOf(i), fk = await fileKey(raw, ["encrypt"]);
  const linkFor = t => { const u = new URL("share.html", location.href); u.searchParams.set("t", t); u.hash = b64u(raw); return u.href; };
  const box = h("div", { class: "links" });
  const exp = h("select", { id: "dexp", "aria-label": tr("Link Ends") }, ENDS.map(o => h("option", { value: o[0], text: o[1] })));
  const draw = () => {
    const mine = D.shares.filter(s => s.id === i.id);
    box.replaceChildren(...(mine.length ? mine.map(s => {
      // (1.69.1) the link field: "Link" in front, the address, the copy icon (COPY, then COPIED); shell.js does the copying
      const url = linkFor(s.token), fld = h("div", { class: "uf-host" });
      fld.innerHTML = HUB.linkField({ value: url, prefix: tr("Link"), readonly: true, label: tr("Share Link") });
      fld.querySelector("input").addEventListener("focus", e => e.target.select());
      const qr = h("div", { class: "qrbox", hidden: true });
      return h("div", { class: "lk" }, h("div", { class: "meta", "data-meta": s.token, text: tr("Made {date}", { date: when(s.at * 1000) }) + " · " + shareNote(s) }),
        h("div", { class: "linkbox" }, fld,
          h("button", { type: "button", class: "btn", text: tr("QR Code"), "aria-expanded": "false", onclick: e => { qr.hidden = !qr.hidden; e.currentTarget.setAttribute("aria-expanded", String(!qr.hidden)); if (!qr.hidden && !qr.firstChild) qrMake(url, qr); } }),
          h("button", { type: "button", class: "btn danger", text: tr("Remove"), onclick: async () => { const j = await post("share_delete", { token: s.token }); if (!j.ok) return derr(j.error); await refresh(); draw(); } })), qr);
    }) : [h("p", { class: "shnone", text: tr("No link yet. Choose the options below, then press Make a New Link. The link is copied for you.") })]));
  };
  draw();
  /* (1.77.2) one window, no steps: your links on top, then how long the next one lasts. Making a link copies it for you. */
  const copyNew = async u => { try { await navigator.clipboard.writeText(u); return true; } catch (e) { return false; } };
  const make = async () => {
    const meta1 = meta(i) || { n: nameOf(i), s: sizeOf(i) };
    const sm = await V.seal(fk, JSON.stringify({ n: meta1.n, ty: meta1.ty || "", s: meta1.s }));
    const e = +exp.value, pwv = pw.value, body = { id: i.id, sm, exp: e ? Math.floor(Date.now() / 1000) + e : 0, lim: +lim.value || 0 };
    if (pwv) body.pw = await shareProof(pwv, raw);
    const j = await post("share_create", body);
    if (!j.ok) { derr(j.error); return false; }
    pw.value = "";
    await refresh(); draw();
    const made = D.shares.filter(x => x.id === i.id).find(x => x.token === j.token) || D.shares.filter(x => x.id === i.id).slice(-1)[0];
    toast(made && await copyNew(linkFor(made.token)) ? "Link made and copied." : "Link made."); return true;
  };
  const pw = h("input", { type: "password", id: "dpw", autocomplete: "new-password", placeholder: tr("No password"), "aria-label": tr("Password for the next link") });
  const lim = h("select", { id: "dlim", "aria-label": tr("Downloads Allowed") }, [["0", tr("No limit")], ...[1, 5, 10, 50].map(n => [String(n), tr("{n} download|{n} downloads", { n })])].map(o => h("option", { value: o[0], text: o[1] })));
  const ends = h("div", { class: "shend" }, h("label", { for: "dexp", text: tr("Link Ends") }), exp, h("label", { for: "dlim", text: tr("Downloads Allowed") }), lim, h("label", { for: "dpw", class: "shw", text: tr("Password (Optional)") }), h("div", { class: "shw" }, pw),
    h("small", { class: "pwn shw", text: tr("With a password, the person needs it and the link. Your server only keeps a fingerprint of it, never the password.") }));
  await openDialog(tr("Share {name}", { name: nameOf(i) }), [
    FC ? h("div", { class: "shfc" }, FC.make(nameOf(i), "m"), h("div", { class: "shfn" }, h("b", { text: nameOf(i) }), h("small", { text: fmt(sizeOf(i)) }))) : null,
    h("p", { class: "shintro", text: tr("Anyone with the link can open this file, and nothing else. The key that unlocks it is part of the link (after the #), so your server never sees it and the file stays locked there.") }),
    h("h3", { text: tr("Your Links") }), box,
    h("h3", { text: tr("New Link") }), ends],
    [{ text: tr("Done"), run: () => {} }, { text: tr("Make a New Link"), pri: true, run: async () => { await make(); return false; } }], { frame: true });
  raw.fill(0);
}

/* ---------- settings ---------- */
/** (1.79.9) The storage limit is one typed number with a GB or TB choice (empty or 0 = no limit), with what the server has left. */
const GB = 1073741824, TB = 1024 * GB;
function limitControl(bytes) {
  let cur = bytes;
  const note = h("small", { id: "dlimn", class: "limn" });
  const asTB = bytes >= TB && bytes % TB === 0, shown = bytes ? String(Math.round(bytes / (asTB ? TB : GB) * 100) / 100) : "";
  const num = /** @type {HTMLInputElement} */ (h("input", { type: "number", id: "dlimv", min: "0", step: "any", inputmode: "decimal", placeholder: tr("No limit"), value: shown, "aria-label": tr("Storage Limit") }));
  const unit = /** @type {HTMLSelectElement} */ (h("select", { id: "dlimu", "aria-label": tr("Unit") }, [h("option", { value: "gb", selected: !asTB, text: "GB" }), h("option", { value: "tb", selected: asTB, text: "TB" })]));
  const el = h("div", { class: "limin" }, num, unit);
  const paint = () => {
    const n = parseFloat(num.value);
    cur = n > 0 ? Math.round(n * (unit.value === "tb" ? TB : GB)) : 0;
    const v = cur, free = D.free, used = D.usage;
    let t = free != null ? tr("Used now: {used}. Free on the server: {free}.", { used: fmt(used), free: fmt(free) }) : tr("Used now: {used}.", { used: fmt(used) });
    if (v && v < used) t += " " + tr("That is less than you use now, so new uploads stop until you free some space.");
    else if (v && free != null && v > used + free) t += " " + tr("That is more than the server has room for, so the server's free space limits you first.");
    else if (!v) t += " " + tr("No limit: only the server's free space limits you.");
    note.textContent = t;
  };
  num.oninput = paint; unit.onchange = paint;
  paint();
  return { el, note, value: () => cur };
}
async function settingsBox() {
  // (1.86.6) the parts and rows come from the shared builder (HUB.settingsParts), the same words as every page's Settings; this wires up the fields
  const s = D.settings, lc = limitControl(s.limit || 0), st = window.HUB && HUB.state ? HUB.state() : {};
  const body = HUB.settingsParts([
    { name: "General", rows: [{ std: "title", id: "dttl", ph: "Files" }, { std: "tour", id: "dtour", page: "Files", desc: "A short look at folders, upload, sharing and Trash." }] },
    { name: "Privacy", rows: [{ std: "always", id: "donly", page: "Files" }] },
    { name: "Look", rows: [{ std: "editbar", id: "deb" }] },
    { name: "Storage", rows: [{ title: "Storage Limit", desc: "Type a size. Leave it empty for no limit.", label: "dlimv", ctl: '<span id="dlimslot"></span>' }, '<div class="limx" id="dlimx"></div>'] },
    { name: "Sharing", rows: [{ title: "Share Links", desc: "Off ends every link.", id: "dsh", sw: 1 }] },
    { name: "Trash", rows: [{ title: "Keep in Trash", desc: "Then it is deleted for good.", id: "dtd", opts: [7, 14, 30, 60, 90].map(d => [String(d), tr("{n} day|{n} days", { n: d })]) }] }]);
  const pick = sel => /** @type {any} */ (body.map(n => n.querySelector ? (n.matches(sel) ? n : n.querySelector(sel)) : null).find(Boolean));
  const ttl = pick("#dttl"), sh = pick("#dsh"), td = pick("#dtd"), eb = pick("#deb");
  ttl.value = s.title || ""; sh.checked = !!s.shares; td.value = [7, 14, 30, 60, 90].includes(s.trashDays) ? String(s.trashDays) : "7"; eb.value = st.editBar && st.editBar.files === "text" ? "text" : "icons";
  pick("#dlimslot").replaceWith(lc.el); pick("#dlimx").append(lc.note);
  await openDialog(tr("Files Settings"), body, [cancelBtn, { text: tr("Save Settings"), pri: true, run: async () => {
    const j = await post("settings", { settings: { limit: lc.value(), shares: sh.checked, trashDays: +td.value, title: ttl.value.trim().slice(0, 60) } });
    if (!j.ok) { derr(j.error); return false; }
    await refresh(); toast("Saved.");
  } }], { frame: true, rows: true, pset: true });
}

/* ---------- start ---------- */
function privateScreen(j) {
  HUB.privateScreen(document.title || tr("Files"), "Log in to see your files.");
}
/* ---------- shared from the phone's Share button (1.61.0) ----------
   web/hub/share-sw.js keeps what was shared in this browser (Cache "hub-share") and opens this page with ?shared=<id>.
   Here you choose: Save to Files (locked like any upload), Open in Tools, or Discard. */
const shareKey = (id, p) => new URL("../hub/share-inbox/" + id + "/" + p, location.href).href;
async function shareTake(id) {
  const c = await caches.open("hub-share"), m = await c.match(shareKey(id, "meta"));
  if (!m) return null;
  const meta = await m.json(), files = [];
  for (let i = 0; i < meta.files.length; i++) { const r = await c.match(shareKey(id, "f" + i)); if (r) files.push(new File([await r.blob()], meta.files[i].n, { type: meta.files[i].type })); }
  return { meta, files };
}
async function shareDrop(id) { try { const c = await caches.open("hub-share"); for (const k of await c.keys()) if (k.url.includes("/share-inbox/" + id + "/")) await c.delete(k); } catch (e) { /* nothing kept */ } }
async function sharedBox(id) {
  if (!/^[a-f0-9]{20}$/.test(id)) { toast(id === "toobig" ? "That share is too big (300 MB at most)." : "Nothing came through from Share.", true); return; }
  const got = await shareTake(id).catch(() => null);
  if (!got) { toast("That share is no longer here.", true); return; }
  const { meta, files } = got, text = [meta.title, meta.text, meta.url].filter(Boolean).join("\n");
  const list = h("ul", { class: "shl" }, files.map(f => h("li", {}, f.name, h("small", { text: " " + fmt(f.size) }))), text ? h("li", {}, tr("Text or link"), h("small", { text: " " + text.slice(0, 120) })) : null);
  const choice = await openDialog(tr("Shared With Homebase Hub"), [h("p", { text: tr("Something was sent here from Share. Nothing has been saved yet.") }), list],
    [{ text: tr("Discard"), run: () => {} }, { text: tr("Open in Tools"), run: () => {} }, { text: tr("Save to Files"), pri: true, run: () => {} }]);
  if (choice === tr("Open in Tools")) { location.href = "../tools/?shared=" + id; return; }   // Tools takes the files from the browser's storage and removes them
  if (choice === tr("Save to Files")) {
    const entries = files.map(f => ({ file: f, parts: [] }));
    if (text) entries.push({ file: new File([text + "\n"], "Shared text.txt", { type: "text/plain" }), parts: [] });
    uploadAll(entries); await queue;
  }
  await shareDrop(id);
}
async function load() {
  let /** @type {any} */ j = null;
  await offScan(); let cached = false;
  try { const r = await HF("api.php?action=list", { cache: "no-store" }); j = await r.json(); } catch (e) { j = null; }
  if (!j && OFFSET.size) { try { const c = await offCache(), r = c && await c.match(offList()); if (r) { j = await r.json(); cached = true; } } catch (e) { j = null; } }
  if (!j) { $("sync").textContent = tr("Could not reach the server."); return; }
  if (j.private && !j.auth) return privateScreen(j);
  apply(j); await names(); started = true; offView = cached; if (!cached) offSaveList();
  // (1.72.0) the site search finds files by name once they are opened here: only the names (and their folder), in this tab only
  if (unlocked) { try { sessionStorage.setItem("hub-find-files", JSON.stringify(live().filter(i => MC.has(i.m)).slice(0, 3000).map(i => ({ n: nameOf(i), d: i.p && byId.get(i.p) ? nameOf(byId.get(i.p)) : "", t: i.t === "f" ? dateOf(i) : 0 })))); } catch (e) { /* too big: no names */ } }
  // (1.80.2) a link to one file (made by Attach File in Tasks and Cards, or Copy Link to This File): open its folder and show it
  const hf = /^#file=([A-Za-z0-9_-]+)$/.exec(location.hash);
  if (hf) { history.replaceState(null, "", location.pathname + location.search); const fi = byId.get(hf[1]); if (fi && fi.t === "f" && fi.del === 0) { tab = "files"; cwd = fi.p || ""; sel.clear(); sel.add(fi.id); cur = anchor = fi.id; render(); openItem(fi); } else { render(); toast("That file is not in Files any more."); } }
  const hq = /^#q=(.+)$/.exec(location.hash);   // a search result: show the file
  if (hq) { try { q = decodeURIComponent(hq[1]); } catch (e) { q = ""; } tab = "files"; $("q").value = q; history.replaceState(null, "", location.pathname + location.search); }
  render();
  const sh = new URLSearchParams(location.search).get("shared");
  if (sh) { history.replaceState(null, "", location.pathname + location.hash); sharedBox(sh); }
}
/** (1.80.0) the page's keys: arrows move, Enter opens, Space picks, F2 renames, Delete removes, Ctrl+A picks all, / searches, Escape clears */
function keys(e) {
  const t = /** @type {Element} */ (document.activeElement), typing = /INPUT|TEXTAREA|SELECT/.test(t?.tagName || "") && !(t.classList && t.classList.contains("ck")), dlgOpen = !!document.querySelector("dialog[open]");
  if (dlgOpen) return;
  if (e.key === "/" && !typing) { e.preventDefault(); $("q").focus(); return; }
  if (typing || e.altKey || !started) return;
  if (pm && (e.key.startsWith("Arrow") || e.key === "Enter" || e.key === " ")) return;   // the open menu has its own keys
  const vis = shown(), ids = vis.map(x => x.id), at = ids.indexOf(cur), grid = D.settings.view === "grid";
  const cols = grid ? Math.max(1, Math.round($("list").clientWidth / (($("list").querySelector(".fgal .row") || $("list").querySelector(".row") || { clientWidth: 1 }).clientWidth + 12))) : 1;
  const go = n => { if (!ids.length) return; n = Math.max(0, Math.min(ids.length - 1, n)); cur = ids[n]; if (e.shiftKey) { if (!anchor) anchor = ids[Math.max(0, at)]; range(cur); } else { anchor = cur; } row.sync(); const el = $("list").querySelector('.row[data-id="' + cur + '"]'); if (el) { el.scrollIntoView({ block: "nearest" }); } };
  const i = byId.get(cur);
  if (e.key === "ArrowDown") { e.preventDefault(); go(at < 0 ? 0 : at + cols); }
  else if (e.key === "ArrowUp") { e.preventDefault(); go(at < 0 ? 0 : at - cols); }
  else if (e.key === "ArrowRight" && grid) { e.preventDefault(); go(at < 0 ? 0 : at + 1); }
  else if (e.key === "ArrowLeft" && grid) { e.preventDefault(); go(at < 0 ? 0 : at - 1); }
  else if (e.key === "Home") { e.preventDefault(); go(0); }
  else if (e.key === "End") { e.preventDefault(); go(ids.length - 1); }
  else if (e.key === "Enter" && i && !/BUTTON|A/.test(t?.tagName || "")) { e.preventDefault(); openItem(i); }
  else if (e.key === " " && i && !/BUTTON|A/.test(t?.tagName || "")) { e.preventDefault(); anchor = i.id; sel.has(i.id) ? sel.delete(i.id) : sel.add(i.id); row.sync(); }
  else if (e.key === "F2" && tab !== "trash") { const x = i || (sel.size === 1 ? byId.get([...sel][0]) : null); if (x) { e.preventDefault(); rename(x); } }
  else if ((e.key === "Delete" || e.key === "Backspace") && (sel.size || i)) { e.preventDefault(); const ids2 = sel.size ? [...sel] : [i.id]; tab === "trash" ? purge(ids2) : trash(ids2); }
  else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "a") { e.preventDefault(); for (const x of vis) sel.add(x.id); row.sync(); }
  else if (e.key === "Escape") { if (sel.size) { sel.clear(); row.sync(); } else if (cur) { cur = ""; row.sync(); } }
}
/** (1.80.0) On a phone: swipe a row left for Trash and right for Star, and pull the list down to reload it */
function phone() {
  let sx = 0, sy = 0, /** @type {any} */ row1 = null, dx = 0, mode = "", pull = 0;
  const reset = () => { if (row1) { row1.style.transform = ""; row1.classList.remove("swl", "swr"); } row1 = null; mode = ""; dx = 0; };
  document.addEventListener("touchstart", e => {
    if (e.touches.length !== 1 || document.querySelector("dialog[open]")) return; const t = e.touches[0]; sx = t.clientX; sy = t.clientY; dx = 0; mode = ""; pull = 0;
    const r = /** @type {Element} */ (e.target).closest && /** @type {Element} */ (e.target).closest("#list .row"); row1 = r && tab !== "trash" && D.settings.view !== "grid" ? /** @type {HTMLElement} */ (r) : null;
  }, { passive: true });
  document.addEventListener("touchmove", e => {
    const t = e.touches[0], mx = t.clientX - sx, my = t.clientY - sy;
    if (!mode) { if (Math.abs(mx) > 12 && Math.abs(mx) > Math.abs(my) * 1.6 && row1) mode = "swipe"; else if (my > 12 && Math.abs(my) > Math.abs(mx) && scrollY <= 0 && !row1) mode = "pull"; else if (Math.abs(my) > 12) { mode = "scroll"; } }
    if (mode === "swipe" && row1) { dx = Math.max(-140, Math.min(140, mx)); row1.style.transform = "translateX(" + dx + "px)"; row1.classList.toggle("swl", dx < -8); row1.classList.toggle("swr", dx > 8); }
    if (mode === "pull") pull = my;
  }, { passive: true });
  document.addEventListener("touchend", () => {
    const r = row1, d = dx, m = mode, pl = pull; reset(); pull = 0;
    if (m === "swipe" && r) { const i = byId.get(/** @type {any} */ (r).dataset.id); if (!i) return; if (d <= -90) trash([i.id]); else if (d >= 90 && i.t === "f") star(i); }
    else if (m === "pull" && pl > 90) refresh().then(ok => { if (ok) toast("Up to date."); });
  }, { passive: true });
  document.addEventListener("touchcancel", () => { reset(); pull = 0; }, { passive: true });
}
function areaMenu(at) {
  closeMenu();
  /** @type {any[][]} */
  const acts = [["up", tr("Upload Files"), () => $("pick").click()], ["folder", tr("Upload Folder"), () => $("pickdir").click()], ["folder", tr("New Folder"), mkdir]];
  pm = h("div", { class: "pm newm", role: "menu" }, acts.map(a => h("button", { type: "button", role: "menuitem", onclick: () => { closeMenu(); a[2](); } }, svg(a[0]), a[1])));
  document.body.append(pm);
  pm.style.left = Math.max(8, Math.min(innerWidth - pm.offsetWidth - 8, at.x)) + "px"; pm.style.top = Math.max(8, Math.min(innerHeight - pm.offsetHeight - 8, at.y)) + "px";
  pm.querySelector("button").focus();
  pm.addEventListener("keydown", e => { if (e.key === "Escape") closeMenu(); });
}
function wire() {
  $("up").onclick = $("uph").onclick = () => $("pick").click();
  $("newb").onclick = e => { e.stopPropagation(); if (pm && pm.classList.contains("newm")) closeMenu(); else newMenu(); };
  $("mk").onclick = $("mkh").onclick = mkdir;
  $("psets").onclick = settingsBox; $("setbtn").onclick = settingsBox;   // (1.87.1) Settings under Storage too
  $("stbtn").onclick = storageBox;
  phone();
  $("pick").onchange = e => { uploadAll([...e.target.files].map(f => ({ file: f, parts: [] }))); e.target.value = ""; };
  $("pickdir").onchange = e => { const fl = [...e.target.files]; uploadAll(fl.map(f => ({ file: f, parts: String(f.webkitRelativePath || "").split("/").slice(0, -1) }))); e.target.value = ""; };
  $("pickcam").onchange = e => { uploadAll([...e.target.files].map(f => ({ file: f, parts: [] }))); e.target.value = ""; };
  $("pickres").onchange = e => { const f = e.target.files[0]; e.target.value = ""; if (f) resumeUpload(f); };
  /* (1.80.0) paste a picture or a file anywhere on the page: it is uploaded here */
  document.addEventListener("paste", e => { const fl = [...((e.clipboardData && e.clipboardData.files) || [])]; if (!fl.length || tab !== "files" || document.querySelector("dialog[open]") || /INPUT|TEXTAREA/.test(document.activeElement?.tagName || "")) return; e.preventDefault(); uploadAll(fl.map((f, k) => ({ file: f.name && f.name !== "image.png" ? f : new File([f], "Pasted " + new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-") + (k ? " " + (k + 1) : "") + "." + (ext(f.name) || (f.type.split("/")[1] || "png")), { type: f.type, lastModified: Date.now() }), parts: [] }))); });
  SELA.onclick = toggleAll;
  $("fbtn").onclick = () => { chipsOn = $("chips").hidden; if (!chipsOn) { kindF = sizeF = dateF = ""; render(); } else chips(); };
  $("empty").onclick = async () => { if (await confirmBox(tr("Empty the Trash?"), tr("Everything in the Trash is deleted for good. This can't be undone."), tr("Empty Trash"), true)) await run(post("empty_trash"), "Trash emptied."); };
  $("tabs").onclick = e => { const b = e.target.closest("button"); if (!b) return; tab = b.dataset.t; sel.clear(); q = ""; $("q").value = ""; render(); };
  $("vsw").onclick = e => { const b = e.target.closest("button"); if (!b) return; D.settings.view = b.dataset.v; render(); post("settings", { settings: { view: b.dataset.v } }); };
  $("sort").onchange = e => { D.settings.sort = e.target.value; render(); post("settings", { settings: { sort: e.target.value } }); };
  let qt; $("q").oninput = e => { clearTimeout(qt); qt = setTimeout(() => { q = e.target.value.trim(); if (q && tab !== "files") tab = "files"; render(); }, 120); };
  dragSetup();
  const dz = $("drop"); let depth = 0;
  window.addEventListener("dragenter", e => { if ([...(e.dataTransfer?.types || [])].includes("Files")) { depth++; dz.classList.add("over"); } });
  window.addEventListener("dragleave", () => { depth = Math.max(0, depth - 1); if (!depth) dz.classList.remove("over"); });
  window.addEventListener("dragover", e => { if ([...(e.dataTransfer?.types || [])].includes("Files")) e.preventDefault(); });
  window.addEventListener("drop", async e => { depth = 0; dz.classList.remove("over"); if (![...(e.dataTransfer?.types || [])].includes("Files") || tab !== "files") return; e.preventDefault(); uploadAll(await dropped(/** @type {DataTransfer} */ (e.dataTransfer))); });
  document.addEventListener("keydown", keys);
  /* (1.80.0) right-click on the empty part of the list, and a long press on a phone */
  $("drop").addEventListener("contextmenu", e => { if (e.target.closest(".row") || tab !== "files" || !unlocked) return; e.preventDefault(); areaMenu({ x: e.clientX, y: e.clientY }); });
  let lp = 0, lpx = 0, lpy = 0;
  $("list").addEventListener("pointerdown", e => { if (e.pointerType !== "touch") return; const r = e.target.closest(".row"); if (!r) return; lpx = e.clientX; lpy = e.clientY; clearTimeout(lp); lp = setTimeout(() => { const i = byId.get(r.dataset.id); if (!i) return; cur = i.id; if (!sel.has(i.id)) { sel.clear(); sel.add(i.id); row.sync(); } menu(r.querySelector(".more") || r, i, { x: lpx, y: lpy }); lpHit = Date.now(); }, 520); });
  for (const t of ["pointerup", "pointercancel"]) $("list").addEventListener(t, () => clearTimeout(lp));
  $("list").addEventListener("pointermove", e => { if (Math.abs(e.clientX - lpx) > 10 || Math.abs(e.clientY - lpy) > 10) clearTimeout(lp); });
  $("list").addEventListener("contextmenu", e => { if (/** @type {any} */ (e).pointerType === "touch" || Date.now() - lpHit < 800) e.preventDefault(); });
}
wire();
load();
window.__files = { state: () => ({ D, unlocked, cwd, tab, started }) };   // read-only, for the tests
})();
