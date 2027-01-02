/* Used by scripts/app/build-designs.py for a design that draws with vgpu (Aero Shards). vgpu takes only shaders that were prepared when the
   site was built ("prepared ShaderSource v2"); the component, kept as React Bits published it, has them as plain text, and with plain text
   it stops before it draws anything. This writes a copy of the component in which each `const X_SHADER = ...` text is a prepared module.
     node scripts/app/prepare-shaders.mjs <Component.jsx> <folder for the copy> */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { transformWgsl } from '@vgpu/wgsl/loader-vite';
import { draw, init } from 'vgpu/mock';

const [file, out] = process.argv.slice(2);
const dir = path.dirname(path.resolve(file)), texts = {}, todo = [];
let code = fs.readFileSync(file, 'utf8');
code = code.replace(/^const ([A-Z_]+) = `([^`]*)`;$/gm, (all, name, text) => {
  texts[name] = text.replace(/\$\{([A-Z_]+)\}/g, (m, other) => { if (!(other in texts)) throw new Error(name + ' uses ' + other + ', which is not a text before it'); return texts[other]; });
  if (!name.endsWith('_SHADER')) return all;
  if (/\$\{|\\/.test(texts[name])) throw new Error(name + ' has a part this script cannot read');
  todo.push(name);
  return 'import ' + name + " from './" + name + ".js';";
});
const used = new Set([...code.matchAll(/\b[A-Z_]+_SHADER\b/g)].map((m) => m[0]));
if (!todo.length || [...used].some((n) => !todo.includes(n))) throw new Error('not every shader was found: ' + [...used].join(', '));
for (const name of todo) fs.writeFileSync(path.join(out, name + '.js'), (await transformWgsl(texts[name], name + '.wgsl', { minify: { whitespace: true } })).code);
// the renderer itself (without a graphics card) must take every one of them, so a newer vgpu that wants something else stops the build here
const gpu = await init();
for (const name of todo) draw(gpu, { shader: (await import(pathToFileURL(path.resolve(out, name + '.js')).href)).default, ...(name === 'SHARD_SHADER' ? { entry: { fragment: 'fs_solid' } } : {}) });
gpu.dispose();
code = code.replace(/from '(\.[^']+)'|import '(\.[^']+)'/g, (all, a, b) => todo.some((n) => a === './' + n + '.js') ? all : all.replace(a || b, path.join(dir, a || b)));
fs.writeFileSync(path.join(out, path.basename(file)), code);
