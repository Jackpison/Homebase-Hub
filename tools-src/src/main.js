// Tools: the page around the tools. Sections, search, favourites, recently used, your own order, settings.
// Every tool lives in src/tools/<id>.js and is loaded only when it is opened. The list of tools is src/tools.json, the one list the
// app, the website's tool finder and the tests all read.
import { presetsPanel } from './lib/presets.js';
import LOAD from './load.gen.js';
import DATA from './tools.json';
import { icon } from './icons.js';
import { h, button, seg, check, toast, tr } from './ui.js';
import * as st from './state.js';
import { loadShared, offer, waiting, onWaiting, redrawNote } from './lib/shared.js';
import './styles.css';

// LOAD (each tool's module, loaded when it is opened) is written from tools.json by build.mjs into load.gen.js (1.60): adding a tool
// is its line in tools.json and its file in tools/ (scripts/app/new-tool.py does both).


// the names in the site's language; the English ones stay in `en`, so a search finds a tool by either
const TOOLS = DATA.tools.map((t) => ({ ...t, en: t.name + ' ' + t.desc, name: tr(t.name), short: tr(t.short), desc: tr(t.desc) })), CATS = DATA.categories.map((c) => ({ ...c, name: tr(c.name), desc: tr(c.desc) }));
const BY = Object.fromEntries(TOOLS.map((t) => [t.id, t]));
// (1.87.0) each tool wears its own colour on a solid tile (neighbours in tools.json differ); Settings > Appearance > Icons can change the tile
const TCOL = ['#ef4444', '#f97316', '#f59e0b', '#84cc16', '#22c55e', '#14b8a6', '#06b6d4', '#0ea5e9', '#3b82f6', '#6366f1', '#8b5cf6', '#a855f7', '#d946ef', '#ec4899', '#f43f5e'];
const ttile = (t, cls) => { const s = h('span', { class: 'tci ix-ic' + (cls ? ' ' + cls : '') }, icon(t.icon)); s.style.setProperty('--tc', TCOL[(TOOLS.indexOf(t) * 4) % TCOL.length]); return s; };
// (1.61.9) tools that became a tab of another: their old addresses, favourites and recent entries open that tab
const MOVED = { 'svg-png': ['image-converter', 'svg'], 'img-base64': ['image-converter', 'base64'] };
st.load(new Set(TOOLS.map((t) => t.id)), Object.fromEntries(Object.entries(MOVED).map(([a, b]) => [a, b[0]])));

const root = document.getElementById('root');
const nav = h('nav', { class: 'tnav', 'aria-label': tr('Tools sections') });
const view = h('main', { class: 'view', id: 'tools-main', tabindex: '-1' });
const app = h('div', { class: 'tl' }, nav, view);
root.replaceChildren(app);
let cleanup = null, lastList = '#/';

const visible = (list) => list.filter((t) => !st.isHidden(t.id));
const inCat = (id) => TOOLS.filter((t) => t.cat === id).sort((a, b) => (a.popular || 99) - (b.popular || 99));   // the most used first, until you make your own order (Organise)
const catName = (id) => (CATS.find((c) => c.id === id) || {}).name || id;

function layout() {
  const S = st.state();
  app.dataset.layout = S.layout; app.dataset.compact = String(S.layout === 'side' && S.compact);
}

// (1.87.1) the side list's tiles are solid like the bar's, each in its own colour, and follow the Icons setting (.ix-ic)
const NCOL = { 'c-all': '#6366f1', 'c-recent': '#22c55e', 'c-fav': '#f59e0b', 'c-org': '#64748b', 'c-set': '#71717a', 'c-images': '#14b8a6', 'c-photos': '#3b82f6', 'c-pdf': '#ef4444', 'c-documents': '#0ea5e9', 'c-calculators': '#f97316', 'c-utilities': '#8b5cf6' };
const ntile = (ic, cls) => { const t = h('span', { class: 'nt ix-ic' }, icon(ic)); t.style.setProperty('--tc', NCOL[cls] || '#71717a'); return t; };
function drawNav(route, cur) {
  const S = st.state(), side = S.layout === 'side';
  const count = (c) => visible(TOOLS.filter((t) => t.cat === c)).length;
  const item = (href, ic, label, on, cls, n, open) => h('a', { href, class: 'ni ' + cls + (open ? ' open' : ''), 'aria-current': on ? 'page' : null, title: label },
    ntile(ic, cls), h('span', { class: 'nl', text: label }), n != null ? h('span', { class: 'nb', text: String(n) }) : null);
  const sections = st.sections(CATS).flatMap((c) => {
    // 1.60: a section is one line; its tools are on the page itself (the menu no longer unfolds a list under it)
    const here = cur && cur.cat === c.id;
    return [item('#/s/' + c.id, c.icon, c.name, route === '#/s/' + c.id, 'c-' + c.id, count(c.id), here)];
  });
  const collapse = side ? h('button', { type: 'button', class: 'ncollapse', 'aria-label': S.compact ? tr('Expand the menu to show names') : tr('Collapse the menu to icons'), title: S.compact ? tr('Expand the menu to show names') : tr('Collapse the menu to icons'), onClick: () => { st.setCompact(!S.compact); layout(); drawNav(route, cur); } }, icon('panel')) : null;
  nav.replaceChildren(...[
    item('#/', 'apps', tr('All Tools'), route === '#/', 'c-all', visible(TOOLS).length),
    item('#/recent', 'clock', tr('Recent'), route === '#/recent', 'c-recent'),
    item('#/favourites', 'star', tr('Favourites'), route === '#/favourites', 'c-fav'),
    h('span', { class: 'nsep', text: tr('Sections'), 'aria-hidden': 'true' }),
    ...sections,
    h('div', { class: 'nbot' }, item('#/organise', 'organise', tr('Organise'), route === '#/organise', 'c-org'),
      h('div', { class: 'nrow' }, item('#/settings', 'settings', tr('Settings'), route === '#/settings', 'c-set'), collapse)),
  ].filter(Boolean));
}

/** The file types a tool takes and gives, as small chips: JPG PNG +3 → JPG WEBP. */
function chips(t) {
  if (!t.in || !t.out) return null;
  const cut = (a, n) => (a.length > n ? [...a.slice(0, n), '+' + (a.length - n)] : a);
  const f = (x, o) => h('span', { class: 'f' + (o ? ' o' : ''), text: x.startsWith('+') ? x : x.toUpperCase() });
  return h('span', { class: 'fc' }, cut(t.in, 3).map((x) => f(x, false)), h('span', { class: 'fa', 'aria-hidden': 'true', text: '→' }), cut(t.out, 4).map((x) => f(x, true)));
}

function card(t) {
  return h('article', { class: 'tc c-' + t.cat },
    h('a', { href: '#/tool/' + t.id, class: 'tcm' }, ttile(t), h('b', { text: t.name }), h('span', { class: 'td', text: t.desc }),
      h('span', { class: 'tf' }, chips(t) || h('span'), h('span', { class: 'go', 'aria-hidden': 'true' }, icon('ext')))),
    t.popular ? h('span', { class: 'pop-b', text: tr('Popular') }) : null, starBtn(t));
}
const grid = (list) => list.length ? h('div', { class: 'grid' }, list.map(card)) : null;
const heading = (title, sub) => h('header', { class: 'vh' }, h('h1', { text: title }), sub ? h('p', { text: sub }) : null);

function matches(t, q) {
  const hay = (t.name + ' ' + t.desc + ' ' + t.en + ' ' + t.kw.join(' ') + ' ' + catName(t.cat)).toLowerCase();
  return q.toLowerCase().split(/\s+/).filter(Boolean).every((w) => hay.includes(w));
}

/* ---------- the first page (1.88.0): drop a file and see what fits, your own tools in one row, then every tool in a box of its section ---------- */
function starBtn(t) {
  const b = h('button', { type: 'button', class: 'star', 'aria-pressed': String(st.isFav(t.id)), 'aria-label': tr('Favourite: {name}', { name: t.name }) }, icon(st.isFav(t.id) ? 'starf' : 'star'));
  b.addEventListener('click', () => { const on = st.toggleFav(t.id); b.setAttribute('aria-pressed', String(on)); b.replaceChildren(icon(on ? 'starf' : 'star')); toast(tr(on ? '{name} is a favourite' : '{name} is no longer a favourite', { name: t.name })); drawMine(); });
  return b;
}
const line = (t) => h('article', { class: 'tc tr' }, h('a', { href: '#/tool/' + t.id, class: 'tcm' }, ttile(t), h('span', {}, h('b', { text: t.name }), h('small', { text: t.short }))), starBtn(t));
const SHOWN = 4;
function box(c, list) {
  const rows = list.map(line), rest = rows.slice(SHOWN);
  rest.forEach((r) => { r.hidden = true; });
  const more = rest.length ? h('button', { type: 'button', class: 'bmore', 'aria-expanded': 'false', text: tr('{n} more', { n: rest.length }) }) : null;
  more?.addEventListener('click', () => { const open = more.getAttribute('aria-expanded') !== 'true'; rest.forEach((r) => { r.hidden = !open; }); more.setAttribute('aria-expanded', String(open)); more.textContent = open ? tr('Show Less') : tr('{n} more', { n: rest.length }); });
  const dot = h('span', { class: 'nt ix-ic' }, icon(c.icon)); dot.style.setProperty('--tc', NCOL['c-' + c.id] || '#71717a');
  return h('section', { class: 'bx c-' + c.id }, h('h3', {}, h('a', { href: '#/s/' + c.id }, dot, c.name, h('small', { text: String(list.length) }))), rows, more);
}
/** Favourites first, then what you used last: one row of small tiles */
const mine = h('div');
function drawMine() {
  const S = st.state(), list = visible([...new Set([...S.fav, ...S.recent])].map((id) => BY[id]).filter(Boolean)).slice(0, 8);
  mine.replaceChildren(...(list.length ? [h('div', { class: 'sh' }, h('h2', { text: tr('Your Tools') }), h('a', { href: '#/favourites', text: tr('Favourites') })),
    h('div', { class: 'yt' }, list.map((t) => h('a', { href: '#/tool/' + t.id }, ttile(t), h('span', { text: t.name.replace(/ (Generator|Calculator|Downloader & Maker)$/, '') }), st.isFav(t.id) ? h('i', { class: 'ys', role: 'img', 'aria-label': tr('Favourite') }, icon('starf')) : null)))] : []));
}
/** The tools that take every waiting file, the most used first */
const SAME = { jpeg: 'jpg', tif: 'tiff', heif: 'heic', markdown: 'md', xls: 'xlsx' };
const extOf = (f) => { const m = /\.([a-z0-9]+)$/i.exec(f.name); const e = m ? m[1].toLowerCase() : (f.type || '').split('/').pop(); return SAME[e] || e; };
const fitting = (files) => visible(TOOLS).filter((t) => t.in && files.every((f) => t.in.includes(extOf(f)))).sort((a, b) => (a.popular || 99) - (b.popular || 99));
const sizeOf = (n) => (n < 1024 ? n + ' B' : n < 1048576 ? Math.round(n / 1024) + ' KB' : (n / 1048576).toFixed(1) + ' MB');

let picUrl = '', picOf = null;   // the picture shown for the waiting file
function pageHome(q = '') {
  const results = h('div', { class: 'results' }), count = h('p', { class: 'count', role: 'status', 'aria-live': 'polite' });
  const search = h('input', { type: 'search', class: 'inp big', id: 'tools-q', value: q, placeholder: tr('Try "heic", "compress pdf" or "qr"'), autocomplete: 'off', 'aria-label': tr('Search the tools') });
  const draw = () => {
    const s = search.value.trim(); mine.hidden = !!s;
    if (!s) {
      count.textContent = '';
      results.replaceChildren(h('div', { class: 'sh' }, h('h2', { text: tr('All Tools') }), h('a', { href: '#/organise', text: tr('Organise') })),
        h('div', { class: 'boxes' }, st.sections(CATS).map((c) => { const list = visible(st.ordered(c.id, inCat(c.id))); return list.length ? box(c, list) : null; })));
      return;
    }
    const found = visible(TOOLS).filter((t) => matches(t, s));
    count.textContent = found.length ? tr('{n} tool|{n} tools', { n: found.length }) : tr('No tool matches that. Try a shorter word.');
    results.replaceChildren(grid(found) || '');
  };
  search.addEventListener('input', draw);
  search.addEventListener('keydown', (e) => { if (e.key === 'Enter') { const a = results.querySelector('.tcm'); if (search.value.trim() && a) location.hash = a.getAttribute('href'); } });
  const pop = TOOLS.filter((t) => t.popular && !st.isHidden(t.id)).sort((a, b) => a.popular - b.popular).slice(0, 3);
  const pick = h('input', { type: 'file', id: 'tools-file', multiple: true, class: 'sr', onChange: () => { if (pick.files.length) offer([...pick.files]); pick.value = ''; } });
  const hero = h('section', { class: 'hero' });
  const drawHero = () => {
    const files = waiting(), f = files[0] || null;
    if (picOf !== f) { if (picUrl) URL.revokeObjectURL(picUrl); picUrl = ''; picOf = f; }
    if (!f) {
      hero.replaceChildren(h('div', { class: 'ha' }, h('h1', { text: tr('What do you want to do?') }), h('p', { text: tr('Everything runs in your browser. Your files stay with you.') }),
        h('div', { class: 'qbox' }, icon('search'), search), h('div', { class: 'pop' }, pop.map((t) => h('a', { href: '#/tool/' + t.id, class: 'chip', text: t.name })))),
      h('div', { class: 'hb' }, pick, h('label', { class: 'hdrop', for: 'tools-file' }, h('span', { class: 'hup' }, icon('upload')), h('b', { text: tr('Drop a File Here') }), h('span', { text: tr('and see every tool that can use it') }))));
      return;
    }
    const fit = fitting(files), kind = extOf(f).toUpperCase(), n = files.length;
    const opts = fit.map((t, n) => { const a = h('a', { href: '#/tool/' + t.id, class: 'opt' }, ttile(t), h('span', {}, h('b', { text: t.name }), h('small', { text: t.short }))); a.hidden = n > 5; return a; });
    const more = opts.length > 6 ? h('button', { type: 'button', class: 'bmore', text: tr('{n} more', { n: opts.length - 6 }), onClick: () => { opts.forEach((o) => { o.hidden = false; }); more.remove(); opts[6].focus(); } }) : null;
    const show = /^(jpg|png|webp|gif|avif|bmp|svg)$/.test(extOf(f)); if (show && !picUrl) picUrl = URL.createObjectURL(f);
    const pic = show ? h('img', { src: picUrl, alt: '' }) : h('span', { class: 'hup' }, icon(extOf(f) === 'pdf' ? 'filepdf' : /^(heic|tiff)$/.test(extOf(f)) ? 'image' : 'archive'));
    hero.replaceChildren(h('div', { class: 'ha' }, h('h1', { text: fit.length ? (n > 1 ? tr('What to do with these {n} files?', { n }) : tr('What to do with this file?')) : n > 1 ? tr('No tool takes these {n} files', { n }) : tr('No tool takes this file') }),
      h('p', { role: 'status', text: fit.length ? (n > 1 ? tr('{n} tool can use them. Pick one and it opens with your files in it.|{n} tools can use them. Pick one and it opens with your files in it.', { n: fit.length }) : tr('{n} tool can use a {kind} file. Pick one and it opens with your file in it.|{n} tools can use a {kind} file. Pick one and it opens with your file in it.', { n: fit.length, kind })) : files.length > 1 ? tr('Try files of one kind, like only pictures or only PDFs.') : tr('Tools opens pictures, PDFs, Markdown, JSON, CSV and Excel files.') }),
      h('div', { class: 'opts' }, opts), more),
    h('div', { class: 'hb got' }, pic, h('b', { text: n > 1 ? tr('{n} file|{n} files', { n }) : f.name }), h('span', { text: files.length > 1 ? files.map((x) => x.name).slice(0, 3).join(', ') + (files.length > 3 ? '…' : '') : kind + ' · ' + sizeOf(f.size) }),
      h('button', { type: 'button', class: 'btn sm', text: tr('Use Another File'), onClick: () => { offer([]); hero.querySelector('.hdrop')?.scrollIntoView({ block: 'nearest' }); search.focus({ preventScroll: true }); } })));
  };
  onWaiting(() => { if (hero.isConnected) { drawHero(); if (waiting().length) hero.querySelector('.opt, .got .btn').focus({ preventScroll: true }); } });
  drawHero(); drawMine();
  view.replaceChildren(hero, count, mine, results);
  draw();
  if (!q && !waiting().length && matchMedia('(hover:hover)').matches) setTimeout(() => search.focus({ preventScroll: true }), 0);
}
/* a file dropped anywhere on the first page, or pasted there */
const onHome = () => !!view.querySelector('.hero');
for (const ev of ['dragover', 'dragleave', 'drop']) window.addEventListener(ev, (e) => {
  if (!onHome() || ![...(e.dataTransfer?.types || [])].includes('Files')) return;
  e.preventDefault(); view.querySelector('.hero').classList.toggle('over', ev === 'dragover');
  if (ev === 'drop' && e.dataTransfer.files.length) offer([...e.dataTransfer.files]);
});
document.addEventListener('paste', (e) => { const fs = [...(e.clipboardData?.files || [])]; if (onHome() && fs.length) offer(fs); });

function pageList(title, sub, list, empty) {
  view.replaceChildren(heading(title, sub), grid(list) || h('p', { class: 'empty', text: empty }));
}

function pageOrganise() {
  const body = h('div', { class: 'org' });
  const draw = () => body.replaceChildren(...st.sections(CATS).map((c, si, all) => {
    const list = st.ordered(c.id, inCat(c.id));
    // (1.61.9) a section moves up or down as a whole: the side menu, the home page and the tabs follow
    const smove = (by) => { st.moveSection(CATS, c.id, by); draw(); drawNav(location.hash || '#/organise'); const b = body.querySelector('[data-sec="' + c.id + '"] [data-m="' + (by < 0 ? 'up' : 'down') + '"]'); if (b && !b.disabled) b.focus(); };
    return h('section', { class: 'sec', 'data-sec': c.id }, h('div', { class: 'osh' }, h('h2', {}, icon(c.icon), c.name),
      h('button', { type: 'button', class: 'ib', 'data-m': 'up', 'aria-label': tr('Move the section {name} up', { name: c.name }), title: tr('Move the section {name} up', { name: c.name }), disabled: si === 0, onClick: () => smove(-1) }, icon('up')),
      h('button', { type: 'button', class: 'ib', 'data-m': 'down', 'aria-label': tr('Move the section {name} down', { name: c.name }), title: tr('Move the section {name} down', { name: c.name }), disabled: si === all.length - 1, onClick: () => smove(1) }, icon('down'))), h('ul', { class: 'olist' }, list.map((t, i) => h('li', { class: st.isHidden(t.id) ? 'off' : '' },
      h('span', { class: 'on' }, icon(t.icon), h('span', { text: t.name })),
      h('button', { type: 'button', class: 'ib', 'aria-label': tr('Move {name} up', { name: t.name }), disabled: i === 0, onClick: () => { st.move(c.id, TOOLS.filter((x) => x.cat === c.id), t.id, -1); draw(); } }, icon('up')),
      h('button', { type: 'button', class: 'ib', 'aria-label': tr('Move {name} down', { name: t.name }), disabled: i === list.length - 1, onClick: () => { st.move(c.id, TOOLS.filter((x) => x.cat === c.id), t.id, 1); draw(); } }, icon('down')),
      h('button', { type: 'button', class: 'ib', 'aria-pressed': String(st.isFav(t.id)), 'aria-label': tr('Favourite: {name}', { name: t.name }), onClick: () => { st.toggleFav(t.id); draw(); } }, icon(st.isFav(t.id) ? 'starf' : 'star')),
      h('button', { type: 'button', class: 'ib', 'aria-pressed': String(!st.isHidden(t.id)), 'aria-label': tr('Show {name}', { name: t.name }), onClick: () => { st.toggleHidden(t.id); draw(); } }, icon(st.isHidden(t.id) ? 'eyeoff' : 'eye'))))));
  }));
  draw();
  view.replaceChildren(heading(tr('Organise'), tr('Move sections and tools up or down, star favourites, and hide tools you never use.')), body);
}

function pageSettings() {
  const S = st.state();
  const lay = seg(tr('Layout'), [['side', tr('Side Menu')], ['tabs', tr('Tabs on Top')]], S.layout, (v) => { st.setLayout(v); layout(); route(); });
  const comp = check(tr('Show icons only in the side menu'), S.compact, (v) => { st.setCompact(v); layout(); drawNav(location.hash || '#/'); });
  view.replaceChildren(heading(tr('Tools Settings'), tr('Layout and your data are kept in this browser; presets on your server. Light and dark follow the site.')),
    h('section', { class: 'panel' }, h('h2', { text: tr('Layout') }), lay.el, comp.el, h('p', { class: 'hint', text: tr('Phones always show the sections as tabs.') })),
    h('section', { class: 'panel' }, h('h2', { text: tr('Your Data') }),
      h('div', { class: 'row' }, button(tr('Clear Recently Used'), { icon: 'clock', onClick: () => { st.clearRecent(); toast(tr('Recently used is empty')); } }),
        button(tr('Reset Tools'), { icon: 'refresh', onClick: () => { if (confirm(tr('Reset favourites, your order, hidden tools and the layout?'))) { st.resetAll(); layout(); route(); toast(tr('Tools reset')); } } })),
      h('p', { class: 'hint', text: tr('Files you open in a tool stay in your browser. Tools does not keep them.') })),
    presetsPanel());
}

async function pageTool(id, tab) {
  const t = BY[id];
  if (!t) return pageList(tr('Tool not found'), tr('That tool does not exist. Pick one below.'), visible(TOOLS), '');
  st.used(id);
  document.title = t.name + ' · ' + tr('Tools');
  const star = h('button', { type: 'button', class: 'star big', 'aria-pressed': String(st.isFav(id)), 'aria-label': tr('Favourite: {name}', { name: t.name }) }, icon(st.isFav(id) ? 'starf' : 'star'));
  star.addEventListener('click', () => { const on = st.toggleFav(id); star.setAttribute('aria-pressed', String(on)); star.replaceChildren(icon(on ? 'starf' : 'star')); });
  const body = h('div', { class: 'tbody', 'aria-busy': 'true' }, h('p', { class: 'loading', text: tr('Loading the tool…') }));
  view.dataset.cat = t.cat;   // the page takes its section's colour
  const more = visible(TOOLS.filter((x) => x.cat === t.cat && x.id !== t.id)).slice(0, 8);
  view.replaceChildren(
    h('header', { class: 'th c-' + t.cat }, h('nav', { class: 'crumbs', 'aria-label': tr('Breadcrumb') }, h('a', { href: '#/', text: tr('Home') }), h('span', { 'aria-hidden': 'true', text: '/' }), h('a', { href: '#/s/' + t.cat, text: catName(t.cat) }), h('span', { 'aria-hidden': 'true', text: '/' }), h('span', { 'aria-current': 'page', text: t.name })),
      h('div', { class: 'tt' }, ttile(t, 'big'), h('div', {}, h('h1', { text: t.name }), h('p', { text: t.desc }), chips(t)), star)),
    body,
    more.length ? h('section', { class: 'moretools c-' + t.cat }, h('h2', { text: tr('More Tools') }), h('div', { class: 'mgrid' }, more.map((x) => h('a', { href: '#/tool/' + x.id, class: 'mt' }, ttile(x), h('span', { text: x.name }), icon('ext'))))) : null);
  if (!LOAD[id]) { body.replaceChildren(h('p', { class: 'note', text: tr('This tool is being rebuilt and will be back in the next version.') })); body.removeAttribute('aria-busy'); return; }
  try {
    const mod = await LOAD[id]();
    if (location.hash.split('?')[0] !== '#/tool/' + id) return;   // the visitor moved on while it loaded
    body.replaceChildren(); body.removeAttribute('aria-busy');
    cleanup = mod.default(body, { tool: t, tab }) || null;
  } catch (e) {
    console.error(e);
    body.replaceChildren(h('p', { class: 'note bad', role: 'alert', text: tr('This tool could not load. Check your connection and reload the page.') }));
  }
}

function route() {
  if (typeof cleanup === 'function') { try { cleanup(); } catch (e) { /* ignore */ } }
  cleanup = null;
  const hash = location.hash || '#/';
  const [path, qs] = hash.split('?');
  document.title = tr('Tools');
  const cur = path.startsWith('#/tool/') ? { id: decodeURIComponent(path.slice(7)), cat: (BY[decodeURIComponent(path.slice(7))] || {}).cat } : path.startsWith('#/s/') ? { cat: path.slice(4) } : null;
  if (!path.startsWith('#/tool/')) delete view.dataset.cat;
  drawNav(path.startsWith('#/tool/') ? lastList : path, cur);
  const moved = path.startsWith('#/tool/') && MOVED[decodeURIComponent(path.slice(7))];
  if (moved) { location.replace('#/tool/' + moved[0] + '?tab=' + moved[1]); return; }
  if (path.startsWith('#/tool/')) pageTool(decodeURIComponent(path.slice(7)), new URLSearchParams(qs || '').get('tab') || '');
  else {
    lastList = path;
    if (path === '#/recent') pageList(tr('Recently Used'), tr('The tools you opened last, newest first.'), visible(st.state().recent.map((id) => BY[id]).filter(Boolean)), tr('Tools you open will show up here.'));
    else if (path === '#/favourites') pageList(tr('Favourites'), tr('Star a tool to keep it here.'), visible(st.state().fav.map((id) => BY[id]).filter(Boolean)), tr('No favourites yet. Press the star on any tool.'));
    else if (path.startsWith('#/s/') && CATS.some((c) => c.id === path.slice(4))) { const c = CATS.find((x) => x.id === path.slice(4)); pageList(c.name, c.desc, visible(st.ordered(c.id, inCat(c.id))), tr('Every tool in this section is hidden. Show them again in Organise.')); }
    else if (path === '#/organise') pageOrganise();
    else if (path === '#/settings') pageSettings();
    else if (path.startsWith('#/search/')) pageHome(decodeURIComponent(path.slice(9)));   // the site's search sends people here
    else pageHome(new URLSearchParams(qs || '').get('q') || '');
  }
  if (document.activeElement && document.activeElement !== document.body && !view.contains(document.activeElement)) view.focus({ preventScroll: true });
  redrawNote();
  window.scrollTo(0, 0);
}

layout();
window.addEventListener('hashchange', route);
loadShared();
route();
