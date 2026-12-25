// colgrid.js: grids for columns (docs/geometry/STRUCTURE.md, "Grids"). Two sets of lines that can stand uneven, turn, slant, fan out and bend. A column stands where two lines cross, a beam runs from
// column to column along a line. They are ordinary columns and beams, so everything that reads those (3D, loads, Simulate, IFC) reads these; after every step the grid puts them where its lines cross.
//   grid: { id, at, turn, flip, u: [[key, x]...], v: [[key, y]...], bend, fan, slant, col, beam, run: 'none' | 'u' | 'v' | 'both', off: { id: 1 }, push: { id: [dx, dy, turn] } }
// at: where its middle is, in cells. u: lines numbered 1, 2, 3 at x. v: lines lettered A, B, C at y. bend: 1 / radius. fan: how much wider for each cell of y. slant: how far x goes for each y.
// off: columns and beams that were taken away, or go their own way. push: columns pulled out of line. Lines have keys, so that a column stays itself when another line comes or goes.
import { CELL_IN } from './walls.js';
const r6 = (v) => (Math.abs(v - Math.round(v)) < 1e-6 ? Math.round(v) : Math.round(v * 1e6) / 1e6), DEG = 180 / Math.PI, dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), span = (L) => L.at(-1)[1] - L[0][1], turned = (a) => r6(((a % 360) + 360) % 360) % 360;
export const LEAST = 2, MOST = 400, SWEEP = 300;      // cells between two lines, columns in a grid, degrees it can bend round
export const colId = (g, a, b) => `${g.id}_${a}_${b}`, beamId = (g, way, line, from) => `${g.id}_${way}${line}_${from}`;
export const letter = (i) => (i >= 26 ? letter(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + (i % 26));

// ---------- from the flat grid to the plan and back ----------
const warp = (g, [x, y]) => { const X = x * (1 + (g.fan || 0) * y) + (g.slant || 0) * y, k = g.bend || 0; if (Math.abs(k) < 1e-9) return [X, y]; const R = 1 / k, r = R - y; return [r * Math.sin(X * k), R - r * Math.cos(X * k)]; };
const flat = (g, [px, py]) => { const k = g.bend || 0; let X = px, y = py; if (Math.abs(k) >= 1e-9) { const R = 1 / k, s = Math.sign(R); y = R - s * Math.hypot(px, R - py); X = Math.atan2(px * s, (R - py) * s) * R; } return [(X - (g.slant || 0) * y) / (1 + (g.fan || 0) * y), y]; };
const set_ = (g, [x, y]) => { const a = (g.turn || 0) / DEG, X = g.flip ? -x : x, c = Math.cos(a), s = Math.sin(a); return [g.at[0] + X * c - y * s, g.at[1] + X * s + y * c]; };
export const square = (g, p) => { const a = (g.turn || 0) / DEG, dx = p[0] - g.at[0], dy = p[1] - g.at[1], c = Math.cos(a), s = Math.sin(a), X = dx * c + dy * s; return [g.flip ? -X : X, dy * c - dx * s]; };      // on the plan -> turned back, still bent
export const toPlan = (g, p) => set_(g, warp(g, p)), toGrid = (g, p) => flat(g, square(g, p));
// a line as points on the plan: way 'u' runs through every y at one x, 'v' through every x at one y
export function lineOn(g, way, at) { const L = way === 'u' ? g.v : g.u, a = L[0][1], b = L.at(-1)[1], n = way === 'v' && g.bend ? Math.max(2, Math.ceil(Math.abs(g.bend * (b - a) * DEG) / 3)) : 1; return Array.from({ length: n + 1 }, (_, i) => { const t = a + ((b - a) * i) / n; return toPlan(g, way === 'u' ? [at, t] : [t, at]); }); }
// where a column stands: the crossing, and how far it was pulled from it
export function postAt(g, a, b) { const x = g.u.find((q) => q[0] === a)?.[1], y = g.v.find((q) => q[0] === b)?.[1]; if (x == null || y == null) return null; const w = warp(g, [x, y]), p = g.push?.[colId(g, a, b)] || [0, 0, 0], k = g.bend || 0, face = (x * (1 + (g.fan || 0) * y) + (g.slant || 0) * y) * k * DEG; return { at: set_(g, [w[0] + p[0], w[1] + p[1]]).map(r6), turn: turned((g.turn || 0) + (g.flip ? -1 : 1) * (face + (p[2] || 0))) }; }
const crossings = (g) => g.v.map(([, y]) => g.u.map(([, x]) => toPlan(g, [x, y])));
export const middleOf = (g) => { const P = crossings(g).flat(); return [0, 1].map((i) => P.reduce((q, p) => q + p[i], 0) / P.length); };
// a change of shape about its own middle: what is left where it is
export const steady = (g, set, p = middleOf(g), q = null) => { const n = { ...g, ...set }, m = q ? q(n) : middleOf(n); return { ...set, at: [r6(g.at[0] + p[0] - m[0]), r6(g.at[1] + p[1] - m[1])] }; };

// ---------- making and changing ----------
export function gridSay(g) {
  if (!g.at?.every(Number.isFinite) || ![g.turn || 0, g.bend || 0, g.fan || 0, g.slant || 0, ...g.u.flat().filter((_, i) => i % 2), ...g.v.flat().filter((_, i) => i % 2)].every(Number.isFinite)) return 'it has no place';
  if (g.u.length + g.v.length < 3 || !g.u.length || !g.v.length) return 'a grid needs at least two columns'; if (g.u.length * g.v.length > MOST) return `that is more than ${MOST} columns`;
  for (const L of [g.u, g.v]) for (let i = 1; i < L.length; i++) if (L[i][1] - L[i - 1][1] < LEAST - 1e-6) return 'its lines have to be at least 1 ft apart';
  if (g.v.some(([, y]) => 1 + (g.fan || 0) * y < 0.05)) return 'its lines would meet: fan it out less'; if (g.v.some(([, y]) => 1 - (g.bend || 0) * y < 0.05)) return 'its lines would meet: bend it less'; if (Math.abs(sweepOf(g)) > SWEEP + 0.01) return 'it would run into itself: bend it less';
  const C = crossings(g); return C.some((R, j) => R.some((p, i) => (i && dist(p, R[i - 1]) < LEAST - 1e-6) || (j && dist(p, C[j - 1][i]) < LEAST - 1e-6))) ? 'columns would stand less than 1 ft apart' : null;
}
export const changedGrid = (g, set) => { const n = { ...g, ...structuredClone(set), id: g.id }; for (const k of Object.keys(n)) if (n[k] == null) delete n[k]; return n; };
export const nextKey = (L) => 1 + Math.max(0, ...L.map((q) => q[0])), keyed = (X) => X.map((x, i) => [i + 1, r6(x)]);
export const evenly = (L, n) => Array.from({ length: n + 1 }, (_, i) => -L / 2 + (L * i) / n);
// a new grid over a rectangle, its lines at most so far apart (inches). Thinner than a foot it is one row
export function overBox(a, b, most, more = {}) { const W = Math.abs(b[0] - a[0]), H = Math.abs(b[1] - a[1]), of = (L) => (L < LEAST ? [0] : evenly(L, Math.max(1, Math.ceil((L * CELL_IN) / most - 1e-6)))); return { at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], u: keyed(of(W)), v: keyed(of(H)), run: 'both', ...more }; }
// n bays, each so wide, about the same middle. Lines that stay keep their keys, so their columns stay who they are
export function bays(L, n, each = n && L.length > 1 ? span(L) / n : 0) { const mid = (L[0][1] + L.at(-1)[1]) / 2; let k = nextKey(L); return Array.from({ length: n + 1 }, (_, i) => [L[i]?.[0] ?? k++, r6(mid + (i - n / 2) * each)]); }
export const evenGap = (L) => { if (L.length < 2) return null; const e = span(L) / (L.length - 1); return L.every((q, i) => !i || Math.abs(q[1] - L[i - 1][1] - e) < 0.02) ? e : null; };
// what its shape is, in degrees: how far round it goes, how far its outer lines open, how far it leans
export const sweepOf = (g) => (g.bend || 0) * span(g.u) * DEG, fanOf = (g) => 2 * Math.atan(((g.fan || 0) * span(g.u)) / 2) * DEG, slantOf = (g) => Math.atan(g.slant || 0) * DEG;
export const bendFor = (g, deg) => (span(g.u) ? deg / DEG / span(g.u) : 0), fanFor = (g, deg) => (span(g.u) ? (2 * Math.tan(deg / DEG / 2)) / span(g.u) : 0);
// how far the middle of the line at y stands from between its ends, and the bend at which it stands so far (cells); or the most it can
export const sagOf = (g, y, k = g.bend || 0) => (Math.abs(k) < 1e-9 ? 0 : -(1 / k - y) * (1 - Math.cos((k * span(g.u)) / 2)));
export function bowed(g, y, by) { const W = span(g.u) / 2; if (!W || !by) return 0; const s = -Math.sign(by), far = Math.min(240 / DEG / (2 * W), 0.94 / Math.max(1e-6, ...g.v.map((q) => s * q[1]))), at = (i) => (s * far * i) / 200; let n = 1; while (n < 200 && Math.abs(sagOf(g, y, at(n))) < Math.abs(by) && Math.abs(sagOf(g, y, at(n + 1))) > Math.abs(sagOf(g, y, at(n)))) n++; let lo = at(n - 1), hi = at(n); if (Math.abs(sagOf(g, y, hi)) < Math.abs(by)) return hi; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (Math.abs(sagOf(g, y, m)) < Math.abs(by)) lo = m; else hi = m; } return Math.abs(hi * W * 2 * DEG) < 1 ? 0 : hi; }
// a flat grid has its middle between its outer lines, so that it bends and fans the same to both sides
export function centred(g) { if (g.bend || g.fan) return g; const c = [g.u, g.v].map((L) => (L[0][1] + L.at(-1)[1]) / 2); if (Math.hypot(...c) < 1e-6) return g; const at = toPlan(g, c).map(r6); return { ...g, at, u: g.u.map(([k, x]) => [k, r6(x - c[0])]), v: g.v.map(([k, y]) => [k, r6(y - c[1])]) }; }

// ---------- its columns and beams ----------
// Everything a grid wants to stand: columns by id, then beams from one column to the next along a line. Where a column was taken away the beam runs on to the one after it
function wanted(g) {
  const cols = new Map(), beams = new Map(), off = g.off || {}, run = g.run || 'none'; for (const [b] of g.v) for (const [a] of g.u) { const id = colId(g, a, b); if (!off[id]) cols.set(id, postAt(g, a, b)); }
  const row = (way, line, L, id) => { let last = null; for (const [k] of L) { const c = id(k); if (!cols.has(c)) continue; if (last) { const q = beamId(g, way, line, last.k); if (!off[q]) beams.set(q, [last.c, c]); } last = { k, c }; } };
  if (run === 'v' || run === 'both') for (const [b] of g.v) row('h', b, g.u, (a) => colId(g, a, b)); if (run === 'u' || run === 'both') for (const [a] of g.u) row('w', a, g.v, (b) => colId(g, a, b)); return { cols, beams };
}
// every id its lines can make: what was taken away on a line that is gone is forgotten
const known = (g) => { const S = new Set(); for (const [a] of g.u) for (const [b] of g.v) { S.add(colId(g, a, b)); S.add(beamId(g, 'h', b, a)); S.add(beamId(g, 'w', a, b)); } return S; };
export function settleGrids(s) {
  if (!s.grids) return; const want = new Map(), all = { columns: s.columns || {}, beams: s.beams || {} }, same = (a, b) => a.length === b.length && a.every((x, i) => Math.abs(x - b[i]) < 1e-6);
  for (let g of Object.values(s.grids)) {
    if (g.off || g.push) { const K = known(g), trim = (o) => { const q = Object.fromEntries(Object.entries(o || {}).filter(([k]) => K.has(k))); return Object.keys(q).length ? q : undefined; }, n = changedGrid(g, { off: trim(g.off), push: trim(g.push) }); if (JSON.stringify(n) !== JSON.stringify(g)) g = s.grids[g.id] = n; }
    const W = wanted(g); if (!W.cols.size) { delete s.grids[g.id]; continue; }      // the last of its columns was taken away
    for (const [id, p] of W.cols) { want.set(id, g.id); const e = all.columns[id]; if (e && e.grid === g.id && same(e.at, p.at) && (e.turn || 0) === p.turn) continue; const { turn, ...rest } = e || { sec: structuredClone(g.col) }; all.columns[id] = { ...rest, id, at: p.at, grid: g.id, ...(p.turn ? { turn: p.turn } : {}) }; }
    for (const [id, [a, b]] of W.beams) { want.set(id, g.id); const e = all.beams[id], A = { at: W.cols.get(a).at, on: a }, B = { at: W.cols.get(b).at, on: b }; if (e && e.grid === g.id && e.a.on === a && e.b.on === b && same(e.a.at, A.at) && same(e.b.at, B.at)) continue; all.beams[id] = { ...(e || { role: 'beam', sec: structuredClone(g.beam) }), id, a: A, b: B, grid: g.id }; }
  }
  for (const S of Object.values(all)) for (const el of Object.values(S)) if (el.grid && want.get(el.id) !== el.grid) delete S[el.id];
  s.columns = all.columns; s.beams = all.beams; if (!Object.keys(s.grids).length) delete s.grids;
}
const loose = ({ grid, ...el }) => el, leave = (s, el) => { const g = s.grids?.[el.grid]; if (g) s.grids[g.id] = { ...g, off: { ...g.off, [el.id]: 1 } }; };
// one that is deleted stays away
export const goneFrom = (s, id) => { const el = s.columns?.[id] || s.beams?.[id]; if (el?.grid) leave(s, el); };
// one whose place is changed by itself: a column keeps how far it is from its crossing, a beam goes its own way
export function placedBy(s, id) {
  const c = s.columns?.[id]; if (!c?.grid) { const b = s.beams?.[id]; if (b?.grid) { leave(s, b); s.beams[id] = loose(b); } return; }
  const g = s.grids?.[c.grid]; if (!g) return; const [a, b] = id.slice(g.id.length + 1).split('_').map(Number), base = { ...g, push: null }, p = postAt(base, a, b), q = square(g, c.at), w = square(g, p.at), t = turned((g.flip ? -1 : 1) * ((c.turn || 0) - p.turn)), d = [r6(q[0] - w[0]), r6(q[1] - w[1]), t], { [id]: _, ...push } = g.push || {};
  s.grids[g.id] = changedGrid(g, { push: Math.hypot(d[0], d[1]) < 1e-4 && !t ? push : { ...push, [id]: d } });
}
// a move, turn or mirror of some of them (model.js xform, after they moved): with all its columns the grid itself goes; else those are pulled out of line
export function gridsMoved(s, ids, m) {
  if (!s.grids) return; const set = new Set(ids), [a, b, c, d, e, f] = m;
  for (const g of Object.values(s.grids)) {
    const mine = Object.values(s.columns || {}).filter((q) => q.grid === g.id); if (mine.length && mine.every((q) => set.has(q.id))) { const L = (x, y) => { const p = set_({ ...g, at: [0, 0] }, [x, y]); return [a * p[0] + c * p[1], b * p[0] + d * p[1]]; }, flip = !!g.flip !== a * d - b * c < 0, x = L(1, 0); s.grids[g.id] = changedGrid(g, { at: [r6(a * g.at[0] + c * g.at[1] + e), r6(b * g.at[0] + d * g.at[1] + f)], turn: turned(Math.atan2(x[1], x[0]) * DEG + (flip ? 180 : 0)) || null, flip: flip || null }); continue; }
    for (const q of mine) if (set.has(q.id)) placedBy(s, q.id); for (const q of Object.values(s.beams || {})) if (q.grid === g.id && set.has(q.id) && !(set.has(q.a.on) && set.has(q.b.on))) placedBy(s, q.id);
  }
}
export function dropGrid(s, id, keep) { const g = s.grids?.[id]; if (!g) return; delete s.grids[id]; for (const S of [s.columns, s.beams]) for (const el of Object.values(S || {})) if (el.grid === id) { if (keep) S[el.id] = loose(el); else delete S[el.id]; } if (!Object.keys(s.grids).length) delete s.grids; }
// B2: the column where line B meets line 2. null: it is not on a grid
export function gridName(s, el) {
  const g = el && s.grids?.[el.grid]; if (!g) return null; const all = Object.keys(s.grids), of = all.length > 1 ? ` of grid ${all.indexOf(g.id) + 1}` : '', nm = (id) => { const [a, b] = id.slice(g.id.length + 1).split('_').map(Number); return `${letter(g.v.findIndex((q) => q[0] === b))}${g.u.findIndex((q) => q[0] === a) + 1}`; }; return el.at ? `Column ${nm(el.id)}${of}` : `Beam ${nm(el.a.on)} to ${nm(el.b.on)}${of}`;
}
