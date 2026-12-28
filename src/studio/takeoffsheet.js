// takeoffsheet.js: what to order for this building, beside the drawing (takeoff.js). Counted anew whenever the drawing changes. Prices and the size of the crew are kept in this browser: they are not part of the drawing.
import { h, read, write } from './dom.js';
import { icon } from './icons.js';
import { drywall, order, work, csvOf } from '../takeoff.js';
import { TAKEOFF as R } from '../takeoffrules.js';

const num = (x) => Math.round(x).toLocaleString('en-US'), usd = (x) => `$${num(x)}`, span = ([a, b], f = num) => (f(a) === f(b) ? f(a) : `${f(a)} to ${f(b)}`);
const quiet = (t) => h('p', { class: 'quiet' }, t), head = (...L) => h('thead', {}, h('tr', {}, ...L.map((t) => h('th', {}, t))));

export function takeoffSheet(S, close, again) {
  const D = drywall(S.building()), P = read('takeoff', {}) || {}, size = P.size === 'twelve' ? 'twelve' : 'eight', crew = Math.min(12, Math.max(1, P.crew || R.crew.value));
  const put = (set) => { write('takeoff', { ...P, ...set }); again(); };
  const price = {}; for (const k of Object.keys(R.boards)) price[k] = P[`${size}-${k}`] ?? (size === 'eight' ? R.price[k].each : null);
  const O = order(D, { size, price }), W = work(D, crew);
  const save = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([csvOf(D, O)], { type: 'text/csv;charset=utf-8' })); a.download = 'drywall.csv'; a.click(); };
  const pick = (k) => h('button', { class: 'tx', role: 'radio', 'aria-checked': `${k === size}`, 'data-size': k, onclick: () => put({ size: k }) }, R.sizes[k].name);
  const typed = (r) => h('input', { class: 'fi', inputmode: 'decimal', 'data-price': r.k, value: r.each == null ? '' : r.each.toFixed(2), placeholder: 'price', 'aria-label': `Price of one sheet of ${r.name}`,
    onkeydown: (e) => { e.stopPropagation(); if (e.key === 'Enter') e.target.blur(); }, onchange: (e) => { const v = parseFloat(e.target.value.replace(/[$,\s]/g, '')); put({ [`${size}-${r.k}`]: v > 0 ? v : undefined }); } });
  const line = (r) => h('tr', {}, h('td', { class: 'n' }, num(r.sheets)), h('td', {}, h('b', {}, r.name), h('small', {}, `${r.where}, ${num(r.sf)} sq ft`)), h('td', {}, h('label', { class: 'to-p' }, '$', typed(r))), h('td', { class: 'n' }, r.cost == null ? '' : usd(r.cost)));
  const step = (d, name, off) => h('button', { class: 'b sm', 'aria-label': name, disabled: off, onclick: () => put({ crew: crew + d }) }, d < 0 ? '−' : '+');
  const body = !D.rooms.length ? h('p', { class: 'none' }, 'No rooms yet. Close walls into a room and its drywall is counted here.') : h('div', { class: 'pl-b' },
    h('div', { class: 'to-h' }, h('b', { class: 'big', id: 'toSheets' }, num(O.sheets)), h('span', {}, 'sheets of drywall')),
    h('div', { class: 'to-s', role: 'radiogroup', 'aria-label': 'Size of a sheet' }, pick('eight'), pick('twelve')),
    h('table', { class: 'pl to' }, head('', 'Board', 'Each', 'Cost'), h('tbody', {}, ...O.rows.map(line)),
      h('tfoot', {}, h('tr', {}, h('td', { class: 'n' }, num(O.sheets)), h('td', { colspan: '2' }, `${num(D.sf)} sq ft, and ${Math.round(O.waste * 100)}% for cuts`), h('td', { class: 'n', id: 'toCost' }, O.cost == null ? '' : usd(O.cost))))),
    quiet(size === 'eight' ? `${R.price.source}. Type your own store's price over them. Sales tax is not in it.` : 'No price was found for this size. Type what your store asks.'),
    h('h4', {}, 'To put it up'), h('p', {}, `About ${num(O.extra.screws)} screws, ${num(O.extra.mud)} gallons of joint compound and ${num(O.extra.tape)} ft of tape.`),
    quiet('Rough, from second-hand rules of thumb. Guides differ most on the compound.'),
    h('h4', {}, 'The crew'), h('div', { class: 'to-c' }, step(-1, 'One person fewer', crew < 2), h('span', { id: 'toCrew' }, `${crew} ${crew === 1 ? 'person' : 'people'}, ${span(W.days)} working days`), step(1, 'One person more', crew > 11)),
    h('p', {}, `Labor ${span(W.cost, usd)}, on top of the material.`),
    quiet(`${R.hours.text}. ${R.hours.source}. ${R.labor.text}. ${R.labor.source}. Days for the compound to dry come on top. Ask two or three crews for a real price.`),
    h('h4', {}, 'Room by room'), h('table', { class: 'pl rm' }, head('Room', 'Walls', 'Openings', 'Ceiling'), h('tbody', {}, ...D.rooms.map((q) => h('tr', {}, h('td', {}, h('b', {}, q.name), h('small', {}, q.level)), h('td', { class: 'n' }, num(q.wall)), h('td', { class: 'n' }, q.open ? `−${num(q.open)}` : ''), h('td', { class: 'n' }, num(q.ceiling)))))),
    quiet('Square feet.'),
    D.not.length ? h('div', {}, h('h4', {}, 'Good to know'), ...D.not.map(quiet)) : null,
    h('div', { class: 'pl-a' }, h('button', { class: 'tx', id: 'toCsv', onclick: save }, 'Save for a spreadsheet')));
  return [h('header', {}, h('h3', {}, 'Materials: drywall'), h('button', { class: 'b sm', html: icon('close', { size: 18 }), 'aria-label': 'Close', onclick: close })), h('div', { class: 'sheet-b' }, body)];
}
