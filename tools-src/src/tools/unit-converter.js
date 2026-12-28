// Unit Converter: length, weight, area (with Indian land units), volume, temperature, speed, data, time, pressure and energy.
import { h, panel, seg, select, field, button, tr } from '../ui.js';
import { numField, num, table } from '../lib/calc.js';

// Each unit: [id, name, how many base units one of it is]. Temperature is worked out separately.
const U = {
  length: [tr('Length'), [['mm', tr('Millimetre'), 0.001], ['cm', tr('Centimetre'), 0.01], ['m', tr('Metre'), 1], ['km', tr('Kilometre'), 1000], ['in', tr('Inch'), 0.0254], ['ft', tr('Foot##unit'), 0.3048], ['yd', tr('Yard'), 0.9144], ['mi', tr('Mile'), 1609.344], ['nmi', tr('Nautical Mile'), 1852]]],
  weight: [tr('Weight'), [['mg', tr('Milligram'), 1e-6], ['g', tr('Gram'), 0.001], ['kg', tr('Kilogram'), 1], ['t', tr('Tonne'), 1000], ['q', tr('Quintal'), 100], ['oz', tr('Ounce'), 0.028349523125], ['lb', tr('Pound##unit'), 0.45359237], ['st', tr('Stone##unit'), 6.35029318], ['tola', tr('Tola'), 0.0116638038], ['ct', tr('Carat'), 0.0002]]],
  area: [tr('Area'), [['m2', tr('Square Metre'), 1], ['km2', tr('Square Kilometre'), 1e6], ['ft2', tr('Square Foot'), 0.09290304], ['yd2', tr('Square Yard (Gaj)'), 0.83612736], ['in2', tr('Square Inch'), 0.00064516], ['ac', tr('Acre'), 4046.8564224], ['ha', tr('Hectare'), 10000], ['cent', tr('Cent##unit'), 40.468564224], ['guntha', tr('Guntha'), 101.17141056], ['mi2', tr('Square Mile'), 2589988.110336]]],
  volume: [tr('Volume'), [['ml', tr('Millilitre'), 0.001], ['l', tr('Litre'), 1], ['m3', tr('Cubic Metre'), 1000], ['tsp', tr('Teaspoon'), 0.005], ['tbsp', tr('Tablespoon'), 0.015], ['cup', tr('Cup (US)'), 0.2365882365], ['floz', tr('Fluid Ounce (US)'), 0.0295735295625], ['gal', tr('Gallon (US)'), 3.785411784], ['galuk', tr('Gallon (UK)'), 4.54609], ['ft3', tr('Cubic Foot'), 28.316846592]]],
  temp: [tr('Temperature'), [['c', tr('Celsius')], ['f', tr('Fahrenheit')], ['k', tr('Kelvin')]]],
  speed: [tr('Speed'), [['kmh', tr('Kilometres an Hour'), 1 / 3.6], ['ms', tr('Metres a Second'), 1], ['mph', tr('Miles an Hour'), 0.44704], ['kn', tr('Knot'), 1852 / 3600], ['fts', tr('Feet a Second'), 0.3048]]],
  data: [tr('Data'), [['b', tr('Byte'), 1], ['kb', tr('Kilobyte (1000)'), 1e3], ['mb', tr('Megabyte (1000²)'), 1e6], ['gb', tr('Gigabyte (1000³)'), 1e9], ['tb', tr('Terabyte (1000⁴)'), 1e12], ['kib', tr('Kibibyte (1024)'), 1024], ['mib', tr('Mebibyte (1024²)'), 1048576], ['gib', tr('Gibibyte (1024³)'), 1073741824], ['bit', tr('Bit##unit'), 0.125], ['mbit', tr('Megabit'), 125000]]],
  time: [tr('Time##unit'), [['s', tr('Second##unit'), 1], ['min', tr('Minute'), 60], ['h', tr('Hour'), 3600], ['d', tr('Day'), 86400], ['wk', tr('Week'), 604800], ['mo', tr('Month (average)'), 2629746], ['yr', tr('Year (365.25 days)'), 31557600]]],
  pressure: [tr('Pressure'), [['pa', tr('Pascal'), 1], ['kpa', tr('Kilopascal'), 1000], ['bar', tr('Bar##unit'), 1e5], ['psi', tr('Pound per Square Inch (psi)'), 6894.757293168], ['atm', tr('Atmosphere'), 101325], ['mmhg', tr('Millimetre of Mercury'), 133.322387415]]],
  energy: [tr('Energy'), [['j', tr('Joule'), 1], ['kj', tr('Kilojoule'), 1000], ['cal', tr('Calorie'), 4.184], ['kcal', tr('Kilocalorie'), 4184], ['wh', tr('Watt Hour'), 3600], ['kwh', tr('Kilowatt Hour (Unit)'), 3.6e6]]],
};
const toK = { c: (v) => v + 273.15, f: (v) => (v - 32) * 5 / 9 + 273.15, k: (v) => v }, fromK = { c: (v) => v - 273.15, f: (v) => (v - 273.15) * 9 / 5 + 32, k: (v) => v };
export function convert(kind, v, a, b) {
  if (kind === 'temp') return fromK[b](toK[a](v));
  const L = U[kind][1], fa = L.find((u) => u[0] === a)[2], fb = L.find((u) => u[0] === b)[2]; return v * fa / fb;
}
const nice = (x) => !isFinite(x) ? '—' : Math.abs(x) >= 1e15 || (x !== 0 && Math.abs(x) < 1e-6) ? x.toPrecision(6) : num(x, Math.abs(x) >= 100 ? 4 : 8);

export default function (root) {
  const DEF = { length: ['m', 'ft'], weight: ['kg', 'lb'], area: ['ft2', 'm2'], volume: ['l', 'gal'], temp: ['c', 'f'], speed: ['kmh', 'mph'], data: ['gb', 'mib'], time: ['h', 'min'], pressure: ['bar', 'psi'], energy: ['kwh', 'kj'] };
  const val = numField(tr('Value'), 1, { onInput: () => draw() }), fromS = select([], ''), toS = select([], ''), out = h('div', { 'aria-live': 'polite' }), all = h('div');
  fromS.addEventListener('change', () => draw()); toS.addEventListener('change', () => draw());
  const kind = seg('', Object.entries(U).map(([k, [n]]) => [k, n]), 'length', () => fill());
  function fill() {
    const L = U[kind.value][1], [a, b] = DEF[kind.value];
    for (const [s, v] of [[fromS, a], [toS, b]]) s.replaceChildren(...L.map(([id, n]) => h('option', { value: id, text: n, selected: id === v })));
    draw();
  }
  function draw() {
    const v = val.value, k = kind.value, name = (id) => U[k][1].find((u) => u[0] === id)[1];
    if (!isFinite(v)) { out.replaceChildren(h('p', { class: 'note', text: tr('Type a number.') })); all.replaceChildren(); return; }
    out.replaceChildren(h('div', { class: 'big-out', text: nice(convert(k, v, fromS.value, toS.value)) + ' ' + name(toS.value) }), h('p', { class: 'hint', text: nice(v) + ' ' + name(fromS.value) + ' =' }));
    all.replaceChildren(table([tr('Unit'), tr('Value')], U[k][1].map(([id, n]) => [n, nice(convert(k, v, fromS.value, id))])));
  }
  const swap = button(tr('Swap'), { icon: 'convert', onClick: () => { const a = fromS.value; fromS.value = toS.value; toS.value = a; draw(); } });
  root.append(h('div', { class: 'field' }, kind.el), h('div', { class: 'cols pl' },
    panel(h('h2', { text: tr('Result') }), out, h('h2', { text: tr('In Every Unit') }), all),
    panel(h('h2', { text: tr('Convert') }), val.el, field(tr('From'), fromS), h('div', { class: 'row' }, swap), field(tr('To'), toS),
      h('p', { class: 'hint', text: tr('Cent and Guntha are the usual South and West Indian land units. Bigha and Kanal differ from state to state, so they are not listed.') }))));
  fill();
}
