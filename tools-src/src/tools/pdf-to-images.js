// PDF → Images: every page, or a range, as JPG or PNG images.
import { h, field, input, seg, button, dropzone, panel, busy, tr } from '../ui.js';
import { encode, results } from '../lib/image.js';
import { openDoc, renderPage, ranges } from '../lib/pdf.js';

export default function (root) {
  let file = null, doc = null;
  const fmt = seg(tr('Save as'), [['jpg', 'JPG'], ['png', 'PNG']], 'jpg'), dpi = seg(tr('Sharpness'), [['72', tr('Screen (72 dpi)')], ['150', tr('Good (150 dpi)')], ['300', tr('Print (300 dpi)')]], '150');
  const rg = input({ placeholder: tr('All pages, or e.g. 1-3, 5'), 'aria-label': tr('Pages') }), info = h('p', { class: 'hint' }), prog = h('p', { class: 'hint', 'aria-live': 'polite' }), out = h('div');
  const go = button(tr('Make Images'), { primary: true, icon: 'image' });
  go.addEventListener('click', () => busy(go, async () => {
    if (!doc) return;
    const idx = rg.value.trim() ? ranges(rg.value, doc.numPages).flatMap(([a, z]) => Array.from({ length: z - a + 1 }, (_, j) => a + j)) : Array.from({ length: doc.numPages }, (_, i) => i);
    const items = [], base = file.name.replace(/\.pdf$/i, '');
    for (const [k, i] of idx.entries()) {
      prog.textContent = tr('Page {i} of {total}', { i: k + 1, total: idx.length }) + '…';
      const page = await doc.getPage(i + 1), w = page.getViewport({ scale: +dpi.value / 72 }).width, { canvas: c } = await renderPage(doc, i + 1, w);
      items.push({ name: base + '-page-' + (i + 1) + '.' + fmt.value, blob: await encode(c, fmt.value, 0.92) });
    }
    prog.textContent = ''; results(out, items, base + '-images.zip');
  }));
  root.append(dropzone({ accept: '.pdf,application/pdf', label: tr('Choose a PDF'), onFiles: async ([f]) => { file = f; out.replaceChildren(); doc = await openDoc(f); info.textContent = f.name + ': ' + tr('{n} page|{n} pages', { n: doc.numPages }); } }),
    panel(info, fmt.el, dpi.el, field(tr('Pages'), rg), go, prog, out));
}
