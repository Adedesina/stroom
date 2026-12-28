// takeoffsheet.js: what to order for this building, beside the drawing (takeoff.js). Counted anew whenever the drawing changes. Prices and the size of the crew are kept in this browser: they are not part of the drawing.
import { h, read, write } from './dom.js';
import { icon } from './icons.js';
import { drywall, order, work, csvOf, spread } from '../takeoff.js';
import { framing, orderFrame, csvFrame } from '../takeoffframe.js';
import { TAKEOFF as R, FRAMING as W2 } from '../takeoffrules.js';

const num = (x) => Math.round(x).toLocaleString('en-US'), usd = (x) => `$${num(x)}`, span = ([a, b], f = num) => (f(a) === f(b) ? f(a) : `${f(a)} to ${f(b)}`);
const quiet = (t) => h('p', { class: 'quiet' }, t), head = (...L) => h('thead', {}, h('tr', {}, ...L.map((t) => h('th', {}, t))));

export function takeoffSheet(S, close, again) {
  const B = S.building(), D = drywall(B), P = read('takeoff', {}) || {}, size = P.size === 'twelve' ? 'twelve' : 'eight', crew = Math.min(12, Math.max(1, P.crew || R.crew.value));
  const put = (set) => { write('takeoff', { ...P, ...set }); again(); };
  const price = {}; for (const k of Object.keys(R.boards)) price[k] = P[`${size}-${k}`] ?? (size === 'eight' ? R.price[k].each : null);
  const O = order(D, { size, price }), W = work(D, crew);
  const trade = P.trade === 'framing' ? 'framing' : 'drywall', G = framing(B), mine = {}, wood = {}; for (const k of Object.keys(R.boards)) if (P[`${size}-${k}`]) mine[k] = P[`${size}-${k}`]; for (const k of Object.keys(P)) if (k.startsWith('wood-')) wood[k.slice(5)] = P[k];
  const Q = orderFrame(G, { price: wood, sf: D.rooms.reduce((a, r) => a + r.floor, 0) }), V = spread(O, W, mine), parts = [V && [...V.cost.keys()].map((i) => V.cost[i] + V.labor[i]), Q.rows.length ? Q.cost.map((c, i) => c + Q.labor[i]) : null], sum = [0, 1, 2].map((i) => parts.reduce((a, q) => a + (q?.[i] || 0), 0)), round = (x) => usd(Math.round(x / 100) * 100);
  const save = () => { const a = document.createElement('a'), f = trade === 'framing'; a.href = URL.createObjectURL(new Blob([f ? csvFrame(Q) : csvOf(D, O)], { type: 'text/csv;charset=utf-8' })); a.download = f ? 'framing.csv' : 'drywall.csv'; a.click(); };
  const tab = (k, t) => h('button', { class: 'tx', role: 'radio', 'aria-checked': `${k === trade}`, 'data-trade': k, onclick: () => put({ trade: k }) }, t);
  const three = (L, id) => h('div', { class: 'to-3', id }, ...['Low', 'Likely', 'High'].map((t, i) => h('span', {}, h('small', {}, t), h('b', {}, round(L[i])))));
  const top = () => h('div', { class: 'to-sum' }, h('span', {}, V ? 'Drywall and framing so far, material and labor' : 'Framing only: the drywall has no price for this size'), three(sum, 'toSum'), quiet('Two trades, not the whole house. Foundation, windows, roofing, pipes, air, wires and finishes are still to come.'), h('div', { class: 'to-s', role: 'radiogroup', 'aria-label': 'Trade' }, tab('drywall', 'Drywall'), tab('framing', 'Framing')));
  const plank = (r) => h('tr', {}, h('td', { class: 'n' }, num(r.n)), h('td', {}, h('b', {}, r.name), h('small', {}, r.where)), h('td', {}, h('label', { class: 'to-p' }, '$', h('input', { class: 'fi', inputmode: 'decimal', 'data-price': r.k, value: r.each == null ? '' : r.each.toFixed(2), placeholder: 'price', 'aria-label': `Price of one ${r.unit === 'ft' ? 'foot' : r.unit}: ${r.name}`, onkeydown: (e) => { e.stopPropagation(); if (e.key === 'Enter') e.target.blur(); }, onchange: (e) => { const v = parseFloat(e.target.value.replace(/[$,\s]/g, '')); put({ [`wood-${r.k}`]: v > 0 ? v : undefined }); } }))), h('td', { class: 'n' }, r.cost ? usd(r.cost[1]) : ''));
  const frame = () => [
    h('div', { class: 'to-h' }, h('b', { class: 'big', id: 'toStuds' }, num(Q.rows.filter((r) => r.unit === 'piece').reduce((a, r) => a + r.n, 0))), h('span', {}, 'studs, and the wood that goes with them')),
    quiet(`A check on the count: ${num(G.count)} whole studs in ${num(G.length)} ft of wall. The rule of thumb in the trade, 1 to 1.25 for a foot, gives ${span(G.rule)}. Pieces over and under openings, and waste, come on top.`),
    h('h4', {}, 'Material'), three(Q.cost, 'toWood'), h('h4', {}, 'Labor'), three(Q.labor, 'toFrameWork'), quiet(`${W2.labor.text}. ${W2.labor.source}. A guide by the ${W2.days.source.split(',')[0]} gives a common house ${W2.days.text}; this may take longer. Ask framers for a real price.`),
    h('table', { class: 'pl to' }, head('', 'Wood', 'Each', 'Likely'), h('tbody', {}, ...Q.rows.map(plank))), quiet(`${W2.from}. ${W2.waste.text}. Sales tax is not in it. Type your own yard's price over any of them.`),
    h('h4', {}, 'What an engineer decides, and what is missing'), ...G.not.map(quiet), h('div', { class: 'pl-a' }, h('button', { class: 'tx', id: 'toCsv', onclick: save }, 'Save for a spreadsheet'))];
  const pick = (k) => h('button', { class: 'tx', role: 'radio', 'aria-checked': `${k === size}`, 'data-size': k, onclick: () => put({ size: k }) }, R.sizes[k].name);
  const typed = (r) => h('input', { class: 'fi', inputmode: 'decimal', 'data-price': r.k, value: r.each == null ? '' : r.each.toFixed(2), placeholder: 'price', 'aria-label': `Price of one sheet of ${r.name}`,
    onkeydown: (e) => { e.stopPropagation(); if (e.key === 'Enter') e.target.blur(); }, onchange: (e) => { const v = parseFloat(e.target.value.replace(/[$,\s]/g, '')); put({ [`${size}-${r.k}`]: v > 0 ? v : undefined }); } });
  const line = (r) => h('tr', {}, h('td', { class: 'n' }, num(r.sheets)), h('td', {}, h('b', {}, r.name), h('small', {}, `${r.where}, ${num(r.sf)} sq ft`)), h('td', {}, h('label', { class: 'to-p' }, '$', typed(r))), h('td', { class: 'n' }, r.cost == null ? '' : usd(r.cost)));
  const step = (d, name, off) => h('button', { class: 'b sm', 'aria-label': name, disabled: off, onclick: () => put({ crew: crew + d }) }, d < 0 ? '−' : '+');
  const body = !D.rooms.length ? h('p', { class: 'none' }, 'No rooms yet. Close walls into a room and its drywall is counted here.') : trade === 'framing' ? h('div', { class: 'pl-b' }, top(), ...frame()) : h('div', { class: 'pl-b' }, top(),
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
  return [h('header', {}, h('h3', {}, 'Materials and cost'), h('button', { class: 'b sm', html: icon('close', { size: 18 }), 'aria-label': 'Close', onclick: close })), h('div', { class: 'sheet-b' }, body)];
}
