// Image Compressor: shrink photos to a target size, or by quality, and see exactly how much you saved.
import { h, seg, range, input, select, button, dropzone, panel, busy, field, tr } from '../ui.js';
import { ACCEPT, decode, encode, toTarget, outName, results, each, extOf } from '../lib/image.js';

export default function (root) {
  let files = [];
  const mode = seg(tr('Shrink by'), [['size', tr('Target size')], ['q', tr('Quality')]], 'size', () => box()), size = input({ type: 'number', min: 1, value: 200, 'aria-label': tr('Target size') }), unit = select([['KB', 'KB'], ['MB', 'MB']], 'KB', { 'aria-label': tr('Unit') });
  const q = range(tr('Quality'), 10, 95, 1, 75, (v) => v + '%'), fmt = select([['same', tr('Same as the original (PNG becomes WebP)')], ['jpg', 'JPG'], ['webp', 'WebP'], ['avif', tr('AVIF (smallest, slower)')]], 'same');
  const b = h('div'), list = h('p', { class: 'hint' }), prog = h('p', { class: 'hint', 'aria-live': 'polite' }), out = h('div');
  function box() { b.replaceChildren(mode.value === 'size' ? h('div', { class: 'row' }, field(tr('Each image at most'), size), unit) : q.el); }
  const go = button(tr('Compress'), { primary: true, icon: 'compress' });
  go.addEventListener('click', () => busy(go, async () => {
    if (!files.length) return;
    const max = Math.max(1, +size.value || 200) * (unit.value === 'MB' ? 1048576 : 1024);
    results(out, await each(files, prog, async (file) => {
      const e = extOf(file), f = fmt.value !== 'same' ? fmt.value : ['jpg', 'webp', 'avif'].includes(e) ? e : 'webp', c = await decode(file);
      let blob = mode.value === 'size' ? await toTarget(c, f, max) : await encode(c, f, q.value / 100);
      if (blob.size >= file.size && f === e) blob = file;   // never hand back something bigger in the same format
      return { name: outName(file.name, f, blob === file ? '' : 'small'), blob, before: file.size };
    }), 'compressed.zip');
  }));
  box();
  root.append(dropzone({ accept: ACCEPT, multiple: true, label: tr('Choose photos'), onFiles: (fs) => { files = fs; list.textContent = tr('{n} photo chosen.|{n} photos chosen.', { n: fs.length }); out.replaceChildren(); } }),
    panel(list, mode.el, b, field(tr('Save as'), fmt), go, prog, out));
}
