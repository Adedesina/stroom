// openlist.js: every window and door of this level by room, beside the drawing. A tick picks it, so what the Opening tray and the sizes here say goes for
// all the ticked ones at once. Also the types: windows and doors ready to use, a person's own first. They are kept in this browser, for every drawing.
import { h, read, write } from './dom.js';
import { icon } from './icons.js';
import { fmtIn } from '../units.js';
import { TYPES } from '../types.js';
import { CELL_IN } from '../rules.js';
import { partsOf, designOf, besideOf, DOORS, WAYS } from '../joinery.js';
import { isSolid } from '../form.js';
import { frame } from '../openings.js';
import { wallT } from '../walls.js';
import { inches } from './trays.js';

export const mine = () => read('types', []), keep = (L) => write('types', L);
export const typesOf = (door) => [...mine(), ...TYPES].filter((t) => !!t.door === !!door);
// a window or a door square on, small, from the parts it is made of. All of a kind are drawn to one scale
export function thumb(t, w = 46, H = 44) {
  const u = Math.min((H - 3) / 104, (w - 4) / (t.width + 10)), x0 = (w - t.width * u) / 2, P = (r) => `M${r.map(([x, z]) => `${(x0 + x * u).toFixed(1)} ${(H - 1.5 - z * u).toFixed(1)}`).join('L')}Z`, box = (a, b, c, d) => P([[a, b], [c, b], [c, d], [a, d]]);
  let list = []; try { list = partsOf({ width: t.width / CELL_IN, sill: t.sill, head: t.head, shape: t.shape, make: t.make }, 6, { sort: t.door ? 'door' : 'window', out: 1, top: 1e4 }); } catch (e) { list = []; }
  let s = list.filter((p) => p.kind !== 'trim').map((p) => `<path d="${[p.outer, ...p.holes].map(P).join('')}" fill-rule="evenodd" ${p.kind === 'glass' ? 'fill="currentColor" fill-opacity=".13" stroke="none"' : `fill="${p.kind === 'lintel' || p.kind === 'sill' ? 'currentColor' : 'none'}" fill-opacity=".25" stroke-width=".7"`}/>`).join('');
  if (t.door) { const [l, r, over] = besideOf(t), a = l, b = t.width - r, top = t.head - over, two = b - a > 48 || t.make?.opens === 'slide', n = two ? 2 : 1, lw = (b - a) / n; s += `<path d="${box(a, 0, b, top)}" stroke-width=".9"/>`; for (let i = 0; i < n; i++) { const X = a + lw * i, D = designOf(t.glass ? 'full' : t.make?.style, lw, top); s += `<path d="${box(X, 0, X + lw, top)}" stroke-width=".6"/>`; for (const [p, q, e, f] of D.lines) s += `<path d="${box(X + p, q, X + e, f)}" stroke-width=".5"/>`; for (const [p, q, e, f] of D.panes) s += `<path d="${box(X + p, q, X + e, f)}" fill="currentColor" fill-opacity=".16" stroke-width=".5"/>`; } }
  return `<svg viewBox="0 0 ${w} ${H}" width="${w}" height="${H}" aria-hidden="true" fill="none" stroke="currentColor" stroke-linejoin="round">${s}</svg>`;
}
const HOW = { hung: 'Double hung', casement: 'Casement', pair: 'Pair', slide: 'Sliding', awning: 'Awning', fixed: 'Fixed' };
export const madeName = (o, door) => (door ? (o.up ? 'Garage door' : [o.glass ? 'Glass' : o.make?.cut ? 'Patterned' : DOORS[o.make?.style || 'panels'], o.make?.opens && o.make.opens !== 'swing' ? WAYS[o.make.opens].toLowerCase() : '', besideOf(o).some((x) => x) ? 'with glass round it' : ''].filter(Boolean).join(', ')) : o.fill === 'none' ? (o.make?.cut ? 'Patterned panel' : 'Open') : HOW[o.make?.opens || 'fixed']);
// which room each is in: a door the one it opens into, a window the one behind it
export function byRoom(S) {
  const s = S.now, A = S.solved, out = new Map(), at = (p) => { const W = A.W, x = Math.floor(p[0]) - (A.ox || 0), y = Math.floor(p[1]) - (A.oy || 0); return x >= 0 && y >= 0 && x < W && y < A.H ? A.rooms[A.roomOf[y * W + x]] : null; };
  for (const [door, L] of [[false, s.wins], [true, s.doors]]) for (const o of Object.values(L || {})) {
    const w = s.walls[o.wall]; if (!w || o.s == null || isSolid(o) || o.hide) continue; const F = frame(w), m = F.at(o.s + o.width / 2), k = wallT(w) / 2 + 0.6, side = (e) => at([m.p[0] + m.n[0] * k * e, m.p[1] + m.n[1] * k * e]), way = door && (o.swing ?? 1) < 0 ? [-1, 1] : [1, -1], R = way.map(side).find((r) => r && !r.out && r.area >= 6);
    const key = R ? R.id : -1; if (!out.has(key)) out.set(key, { name: R ? R.name : 'No room', L: [] }); out.get(key).L.push({ o, door });
  }
  for (const g of out.values()) g.L.sort((a, b) => a.door - b.door || a.o.wall.localeCompare(b.o.wall) || a.o.s - b.o.s); return [...out].sort((a, b) => (a[0] < 0) - (b[0] < 0) || a[1].name.localeCompare(b[1].name)).map(([, g]) => g);
}
export function openSheet(st, close) {
  const S = st.api, G = byRoom(S), on = new Set(S.ids()), all = G.flatMap((g) => g.L), pick = (ids) => { S.select(ids); if (ids.length && st.trayK !== 'opening') st.open('opening'); st.sync(); }, flip = (L) => { const ids = L.map((q) => q.o.id), has = ids.every((i) => on.has(i)), keep = [...on].filter((i) => all.some((q) => q.o.id === i) && !ids.includes(i)); pick(has ? keep : [...keep, ...ids]); };
  const tick = (L, say) => { const n = L.filter((q) => on.has(q.o.id)).length; return h('button', { class: 'ol-t', role: 'checkbox', 'aria-checked': n === 0 ? 'false' : n === L.length ? 'true' : 'mixed', 'aria-label': say, onclick: () => flip(L), html: n ? `<svg viewBox="0 0 12 12" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.8"><path d="${n === L.length ? 'M2.5 6.5L5 9L9.5 3.5' : 'M3 6H9'}"/></svg>` : '' }); }, T = all.filter((q) => on.has(q.o.id)), wins = all.filter((q) => !q.door), doors = all.filter((q) => q.door);
  const same = (k) => { const L = T.map((q) => (k === 'width' ? q.o.width * CELL_IN : q.o[k] ?? { sill: q.door ? 0 : 30, head: q.door ? 80 : 84 }[k])); return L.length && L.every((v) => Math.abs(v - L[0]) < 0.01) ? fmtIn(L[0]) : ''; }, field = (k, t) => h('label', {}, t, h('input', { id: `ol-${k}`, value: same(k), placeholder: T.length > 1 ? 'mixed' : '', spellcheck: 'false', onkeydown: (e) => { e.stopPropagation(); if (e.key === 'Enter') e.target.blur(); }, onchange: (e) => { const v = inches(e.target.value); if (!Number.isFinite(v)) return S.toast('Type a size like 36 or 3\'6'); S.sizeAll(T.map((q) => q.o.id), { [k]: v }); } }));
  const body = h('div', { class: 'ol' }, all.length ? h('div', { class: 'ol-q' }, h('button', { class: 'tx', id: 'olWins', onclick: () => flip(wins), disabled: !wins.length }, `All ${wins.length} windows`), h('button', { class: 'tx', id: 'olDoors', onclick: () => flip(doors), disabled: !doors.length }, `All ${doors.length} doors`)) : h('p', { class: 'none' }, 'No windows or doors on this level yet'),
    ...G.map((g) => h('section', {}, h('header', { class: 'ol-h' }, tick(g.L, `All in ${g.name}`), h('b', {}, g.name), h('small', {}, `${g.L.length}`)), ...g.L.map(({ o, door }) => h('div', { class: 'ol-r', 'data-id': o.id }, tick([{ o }], `${door ? 'Door' : 'Window'} in ${g.name}`), h('button', { class: 'ol-b', onclick: () => pick([o.id]) }, h('span', { class: 'ol-p', html: thumb({ door, width: o.width * CELL_IN, sill: o.sill ?? 0, head: o.head ?? 80, make: o.make, glass: o.glass, shape: o.shape }, 34, 32) }), h('span', {}, h('b', {}, madeName(o, door)), h('small', {}, `${fmtIn(o.width * CELL_IN)} × ${fmtIn((o.head ?? 80) - (door ? 0 : o.sill))}${door ? '' : `, sill ${fmtIn(o.sill)}`}${o.lock ? ', locked' : ''}`))))))));
  const foot = T.length ? h('div', { class: 'ol-f' }, h('b', {}, `${T.length} ticked`), field('width', 'Width'), T.some((q) => !q.door) ? field('sill', 'Sill') : null, field('head', 'Head'), h('small', {}, 'How they are made, and their lintel, sill and trim, are in the tray')) : null;
  return [h('header', {}, h('h3', {}, 'Windows and doors'), h('button', { class: 'b sm', html: icon('close', { size: 18 }), 'aria-label': 'Close', onclick: close })), h('div', { class: 'sheet-b' }, body), ...(foot ? [foot] : [])];
}
