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
    s.src = 'assets/links-import.js?v=1.90.2';
    s.onload = () => window.LinksImport ? ok(window.LinksImport) : no(new Error('The importer did not start.'));
    s.onerror = () => no(new Error('Could not load the importer. Check your connection and try again.'));
    document.head.append(s);
  });
  importer.then(m => m.open(BM), e => { importer = null; toast(e.message, true); });
}
$('#importBmBtn').onclick = openImport;

