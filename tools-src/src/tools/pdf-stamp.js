// Watermark and Page Numbers: text or a logo on every page, and page numbers in the style you like.
import { h, field, input, select, range, check, button, dropzone, panel, busy, note, toast, tr } from '../ui.js';
import { decode, encode, results } from '../lib/image.js';
import { loadLib, lib, pdfBlob, pdfName, ranges } from '../lib/pdf.js';
import { canvas } from '../lib/image.js';
import { presetBar, controls, picture } from '../lib/presets.js';
import { logoUrl } from './img-watermark.js';

const POS = [['bc', tr('Bottom centre')], ['br', tr('Bottom right')], ['bl', tr('Bottom left')], ['tc', tr('Top centre')], ['tr', tr('Top right')], ['tl', tr('Top left')]];
// the numbers themselves stay English: the PDF's own font has Latin letters only
const STYLES = [['n', '1'], ['page', 'Page 1'], ['of', 'Page 1 of 9'], ['slash', '1 / 9'], ['dash', '- 1 -']];
const fmtNum = (s, n, total) => ({ n: String(n), page: 'Page ' + n, of: 'Page ' + n + ' of ' + total, slash: n + ' / ' + total, dash: '- ' + n + ' -' })[s];
const rgbOf = (hex, rgb) => { const v = parseInt(hex.slice(1), 16); return rgb(((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255); };
export default function (root) {
  let file = null, logo = null;
  const wm = check(tr('Add a watermark'), true), text = input({ value: 'CONFIDENTIAL', 'aria-label': tr('Watermark text') }), wsize = range(tr('Size'), 12, 120, 1, 60, (v) => v + ' pt'), op = range(tr('Opacity'), 5, 100, 1, 20, (v) => v + '%'), angle = range(tr('Angle'), -90, 90, 1, 45, (v) => v + '°'), wcol = h('input', { type: 'color', value: '#c62828' });
  const logoZone = dropzone({ accept: 'image/*', label: tr('Or use a logo instead of text'), hint: tr('A PNG with a transparent background looks best.'), onFiles: async ([f]) => { logo = await decode(f); toast(tr('The logo will be used instead of the text.')); } });
  const lsize = range(tr('Logo width'), 5, 90, 1, 40, (v) => tr('{p}% of the page', { p: v }));
  const nums = check(tr('Add page numbers'), true), style = select(STYLES, 'of'), pos = select(POS, 'bc'), start = input({ type: 'number', min: 0, value: 1, 'aria-label': tr('First number') }), nsize = range(tr('Number size'), 6, 24, 1, 10, (v) => v + ' pt'), skip = check(tr('No number on the first page'), false);
  const rg = input({ placeholder: tr('All pages, or e.g. 2-10'), 'aria-label': tr('Pages') }), info = h('p', { class: 'hint' }), out = h('div');
  const go = button(tr('Stamp and Save'), { primary: true, icon: 'stamp' });
  go.addEventListener('click', () => busy(go, async () => {
    if (!file) return; if (!wm.value && !nums.value) { toast(tr('Choose a watermark, page numbers or both.'), true); return; }
    const d = await loadLib(file), { StandardFonts, rgb, degrees } = await lib(), font = await d.embedFont(StandardFonts.Helvetica), bold = await d.embedFont(StandardFonts.HelveticaBold);
    const pages = d.getPages(), total = pages.length, pick = rg.value.trim() ? new Set(ranges(rg.value, total).flatMap(([a, z]) => Array.from({ length: z - a + 1 }, (_, j) => a + j))) : null;
    const img = wm.value && logo ? await d.embedPng(new Uint8Array(await (await encode(logo, 'png')).arrayBuffer())) : null;
    try {
      pages.forEach((p, i) => {
        if (pick && !pick.has(i)) return;
        const { width: W, height: H } = p.getSize();
        if (wm.value && img) { const w = W * lsize.value / 100, ht = w * img.height / img.width; p.drawImage(img, { x: (W - w) / 2, y: (H - ht) / 2, width: w, height: ht, opacity: op.value / 100 }); }
        else if (wm.value && text.value.trim()) {
          const s = wsize.value, tw = bold.widthOfTextAtSize(text.value, s), a = angle.value * Math.PI / 180;
          p.drawText(text.value, { x: W / 2 - Math.cos(a) * tw / 2 + Math.sin(a) * s / 3, y: H / 2 - Math.sin(a) * tw / 2 - Math.cos(a) * s / 3, size: s, font: bold, color: rgbOf(wcol.value, rgb), opacity: op.value / 100, rotate: degrees(angle.value) });
        }
        if (nums.value && !(skip.value && i === 0)) {
          const n = (+start.value || 0) + i - (skip.value ? 1 : 0), t = fmtNum(style.value, n, total - (skip.value ? 1 : 0) + (+start.value || 0) - 1), s = nsize.value, tw = font.widthOfTextAtSize(t, s), m = 28, [v, hz] = pos.value;
          p.drawText(t, { x: hz === 'l' ? m : hz === 'c' ? (W - tw) / 2 : W - tw - m, y: v === 'b' ? m - s / 3 : H - m, size: s, font, color: rgb(0.2, 0.2, 0.2) });
        }
      });
    } catch (e) { if (/WinAnsi|cannot encode/i.test(e.message)) throw new Error(tr('Text stamps can use Latin letters only. For other scripts, use a logo image.')); throw e; }
    results(out, [{ name: pdfName(file.name, 'stamped'), blob: pdfBlob(await d.save()) }]);
  }));
  const ctl = controls({ wm, text, wsize, op, angle, wcol, lsize, nums, style, pos, start, nsize, skip });
  const bar = presetBar('pdf-stamp', {
    get: () => ({ ...ctl.get(), logo: logo ? logoUrl(logo) : '' }),
    set: async (v) => { ctl.set(v); logo = null; if (v.logo) { const i = await picture(v.logo), c = canvas(i.width, i.height); c.getContext('2d').drawImage(i, 0, 0); logo = c; } },
  });
  root.append(bar, dropzone({ accept: '.pdf,application/pdf', label: tr('Choose a PDF'), onFiles: ([f]) => { file = f; info.textContent = tr('{name} chosen.', { name: f.name }); out.replaceChildren(); } }), info,
    h('div', { class: 'cols' }, panel(wm.el, field(tr('Watermark text'), text), wsize.el, field(tr('Colour'), wcol), angle.el, op.el, logoZone, lsize.el),
      panel(nums.el, field(tr('Style'), style), field(tr('Place'), pos), field(tr('First number'), start), nsize.el, skip.el, field(tr('Pages'), rg), go, out, note(tr('Stamps are drawn onto the pages: anyone can still see them, they are not a security feature.')))));
}
