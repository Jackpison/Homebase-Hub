// Age and Date Calculator: an exact age, the time between two dates (with working days), and a date plus or minus some days.
import { h, panel, seg, input, field, select, check, tr, loc } from '../ui.js';
import { numField, stats, num } from '../lib/calc.js';

const DAY = 86400000;
const iso = (d) => d.toISOString().slice(0, 10);
const today = () => { const n = new Date(); return new Date(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate())); };
const read = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s); return m ? new Date(Date.UTC(+m[1], m[2] - 1, +m[3])) : null; };
const long = (d) => d.toLocaleDateString(loc(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const days_ = (n) => tr('{n} day|{n} days', { n });
const dim = (y, m) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();

/** Whole years, months and days from a to b (a <= b), counted the way people say an age. */
export function ymd(a, b) {
  let y = b.getUTCFullYear() - a.getUTCFullYear(), m = b.getUTCMonth() - a.getUTCMonth(), d = b.getUTCDate() - a.getUTCDate();
  if (d < 0) { m--; d += dim(b.getUTCFullYear(), b.getUTCMonth() - 1); }
  if (m < 0) { y--; m += 12; }
  return [y, m, d];
}
/** Monday to Friday between a and b, both counted. */
export function workdays(a, b) { let n = 0; for (let t = a.getTime(); t <= b.getTime(); t += DAY) { const w = new Date(t).getUTCDay(); if (w && w < 6) n++; } return n; }
export function addTo(d, n, unit) {
  const r = new Date(d.getTime());
  if (unit === 'd') r.setUTCDate(r.getUTCDate() + n); else if (unit === 'w') r.setUTCDate(r.getUTCDate() + n * 7);
  else { const months = unit === 'y' ? n * 12 : n, day = r.getUTCDate(); r.setUTCDate(1); r.setUTCMonth(r.getUTCMonth() + months); r.setUTCDate(Math.min(day, dim(r.getUTCFullYear(), r.getUTCMonth()))); }
  return r;
}

export default function (root) {
  const area = h('div'), out = h('div', { 'aria-live': 'polite' });
  const date = (v, lbl) => { const i = input({ type: 'date', value: v, onInput: () => draw() }); return { el: field(lbl, i), get d() { return read(i.value); }, i }; };
  const t0 = iso(today());
  const P = {
    age: { born: date('1990-05-15', tr('Date of Birth')), on: date(t0, tr('Age On')) },
    between: { a: date(t0.slice(0, 4) + '-01-01', tr('From##date')), b: date(t0, tr('To##date')), incl: check(tr('Count the last day too'), false, () => draw()) },
    add: { a: date(t0, tr('Start Date')), op: select([['+', tr('Add')], ['-', tr('Subtract')]], '+', { onChange: () => draw() }), n: numField(tr('How Many'), 90, { onInput: () => draw() }), u: select([['d', tr('Days')], ['w', tr('Weeks')], ['m', tr('Months')], ['y', tr('Years')]], 'd', { onChange: () => draw() }) },
  };
  const tab = seg('', [['age', tr('Age')], ['between', tr('Between Two Dates')], ['add', tr('Add or Subtract')]], 'age', () => show());
  function show() {
    const p = P[tab.value];
    area.replaceChildren(...(tab.value === 'age' ? [p.born.el, p.on.el] : tab.value === 'between' ? [p.a.el, p.b.el, p.incl.el] : [p.a.el, h('div', { class: 'mini' }, field(tr('Add or Subtract'), p.op), p.n.el, field(tr('Of##unit'), p.u))]));
    draw();
  }
  function draw() {
    const p = P[tab.value], bad = (t) => out.replaceChildren(h('p', { class: 'note', text: t }));
    if (tab.value === 'age') {
      const a = p.born.d, b = p.on.d; if (!a || !b) return bad(tr('Choose both dates.')); if (a > b) return bad(tr('The date of birth is after the other date.'));
      const [y, m, d] = ymd(a, b), days = Math.round((b - a) / DAY);
      let next = new Date(Date.UTC(b.getUTCFullYear(), a.getUTCMonth(), Math.min(a.getUTCDate(), dim(b.getUTCFullYear(), a.getUTCMonth())))); if (next < b) next = addTo(next, 1, 'y');
      const left = Math.round((next - b) / DAY);
      out.replaceChildren(h('div', { class: 'big-out', text: [tr('{n} year|{n} years', { n: y }), tr('{n} month|{n} months', { n: m }), days_(d)].join(', ') }),
        stats([[tr('Total Months'), num(y * 12 + m, 0)], [tr('Total Weeks'), num(Math.floor(days / 7), 0)], [tr('Total Days'), num(days, 0)], [tr('Next Birthday'), left === 0 ? tr('Today!') : tr('In {n} day|In {n} days', { n: left })]]),
        h('p', { class: 'hint', text: tr('Day of birth: {day}. Turns {age} on {date}.', { day: a.toLocaleDateString(loc(), { weekday: 'long', timeZone: 'UTC' }), age: y + (left === 0 ? 0 : 1), date: long(next) }) }));
    } else if (tab.value === 'between') {
      let a = p.a.d, b = p.b.d; if (!a || !b) return bad(tr('Choose both dates.')); let sign = false; if (a > b) { [a, b] = [b, a]; sign = true; }
      const end = p.incl.value ? addTo(b, 1, 'd') : b, [y, m, d] = ymd(a, end), days = Math.round((end - a) / DAY);
      out.replaceChildren(h('div', { class: 'big-out', text: days_(days) }), stats([[tr('Years, Months, Days'), tr('{y} y, {m} m, {d} d', { y, m, d })], [tr('Weeks'), tr('{w} w, {d} d', { w: Math.floor(days / 7), d: days % 7 })], [tr('Working Days (Mon–Fri)'), num(days ? workdays(a, addTo(end, -1, 'd')) : 0, 0)], [tr('Hours'), num(days * 24, 0)]]), sign ? h('p', { class: 'hint', text: tr('Counted from the earlier date (the first date is the later one).') }) : null);
    } else {
      const a = p.a.d, n = Math.round(p.n.value); if (!a || !isFinite(n)) return bad(tr('Choose a date and a number.'));
      const r = addTo(a, p.op.value === '-' ? -n : n, p.u.value);
      out.replaceChildren(h('div', { class: 'big-out', text: long(r) }), h('p', { class: 'hint', text: iso(r) }));
    }
  }
  root.append(h('div', { class: 'field' }, tab.el), h('div', { class: 'cols pl' }, panel(h('h2', { text: tr('Result') }), out), panel(h('h2', { text: tr('Dates') }), area)));
  show();
}
