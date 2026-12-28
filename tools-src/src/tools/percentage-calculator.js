// Percentage and Discount Calculator: the everyday percentage sums, each worked out as you type.
import { h, panel, tr } from '../ui.js';
import { numField, num } from '../lib/calc.js';

const f = (n) => num(n, 4);
export default function (root) {
  const cards = [];
  /** A small card: fields, and a function that turns their values into the result line(s). */
  function card(title, defs, calc) {
    const out = h('div', { 'aria-live': 'polite' }), fs = defs.map(([l, v, sfx]) => numField(l, v, { suffix: sfx, onInput: () => run() }));
    const run = () => { const v = fs.map((x) => x.value); const r = v.some((x) => !isFinite(x)) ? null : calc(...v); out.replaceChildren(...(r ? [h('div', { class: 'big-out', text: r[0] }), r[1] ? h('p', { class: 'hint', text: r[1] }) : null] : [h('p', { class: 'hint', text: tr('Fill in both numbers.') })])); };
    cards.push(panel(h('h2', { text: title }), h('div', { class: 'mini' }, fs.map((x) => x.el)), out)); run();
  }
  card(tr('Percent Of a Number'), [[tr('Percent'), 15, '%'], [tr('Of'), 2400]], (p, n) => [f(p / 100 * n), tr('{p}% of {b}', { p, b: f(n) })]);
  card(tr('What Percent Is It'), [[tr('Number'), 300], [tr('Of'), 2400]], (a, b) => b === 0 ? null : [f(a / b * 100) + '%', tr('{a} is {p}% of {b}', { a: f(a), p: f(a / b * 100), b: f(b) })]);
  card(tr('Percent Change'), [[tr('From'), 1200], [tr('To'), 1500]], (a, b) => a === 0 ? null : [(b >= a ? '+' : '') + f((b - a) / Math.abs(a) * 100) + '%', tr(b >= a ? 'An increase of {x}' : 'A decrease of {x}', { x: f(Math.abs(b - a)) })]);
  card(tr('Discount'), [[tr('Price'), 2499], [tr('Discount'), 20, '%']], (p, d) => [f(p * (1 - d / 100)), tr('You save {x}', { x: f(p * d / 100) })]);
  card(tr('Two Discounts in a Row'), [[tr('Price'), 1000], [tr('First'), 20, '%'], [tr('Then'), 10, '%']], (p, a, b) => { const x = p * (1 - a / 100) * (1 - b / 100); return [f(x), tr('The same as one discount of {p}% (not {q}%)', { p: f((1 - x / p) * 100), q: f(a + b) })]; });
  card(tr('Add a Percentage'), [[tr('Amount'), 1000], [tr('Add'), 18, '%']], (a, p) => [f(a * (1 + p / 100)), tr('{a} is {p}% of {b}', { a: f(a * p / 100), p: f(p), b: f(a) })]);
  card(tr('Remove a Percentage (Inclusive Price)'), [[tr('Price With It'), 1180], [tr('Included'), 18, '%']], (a, p) => [f(a / (1 + p / 100)), tr('The included part is {x}', { x: f(a - a / (1 + p / 100)) })]);
  card(tr('Price Before a Discount'), [[tr('Price Paid'), 800], [tr('Discount Was'), 20, '%']], (a, d) => d >= 100 ? null : [f(a / (1 - d / 100)), tr('The original price before {p}% off', { p: f(d) })]);
  root.append(h('div', { class: 'cols' }, cards));
}
