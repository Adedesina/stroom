// bay.js: one bay of a front, drawn once and repeated (2026-12-25). A bay is what stands between two piers: one opening or several, the piers, the panel under and over them, a band along the floor.
// Across: each opening of the bay is a row (rows.js), all with the same `bay`. Round a corner: a row of the other wall that is `like` the first and takes its size and its make from it. Up: floors that are
// the same as each other (levels.js, linked). So a change to one opening is a change to it in every bay, and one that was made different by hand stays different (rows.js, own).
import { CELL_IN, wallT } from './walls.js';
import { frame } from './openings.js';
import { rowFrom } from './rows.js';
import { RULES } from './rules.js';

const r6 = (v) => Math.round(v * 1e6) / 1e6, LOOK = ['sill', 'head', 'shape', 'fill', 'glaze', 'deep', 'outs', 'frame', 'side', 'make'];
export const IRON = '#2f4a43';
export const rowsOn = (s, wall) => Object.values(s.rows || {}).filter((r) => r.wall === wall);
// the bays a wall has: how many, and how wide (inches), or null
export function baysOf(s, wall) { const w = s.walls[wall], R = rowsOn(s, wall).filter((r) => r.bay); return w && R.length ? { n: R[0].n, wide: (frame(w).L / R[0].n) * CELL_IN, rows: R } : null; }
// how wide the bay is that was drawn, when nobody says: what is drawn stands in the middle of the first one
export function guess(s, wall) { const w = s.walls[wall], O = Object.values(s.wins).filter((o) => o.wall === wall && !o.row && !o.up); if (!w || !O.length) return null; const a = Math.min(...O.map((o) => o.s)), b = Math.max(...O.map((o) => o.s + o.width)), L = frame(w).L; return Math.min(L, Math.max(a + b, b - a + 1)) * CELL_IN; }

// The bay drawn on the wall ids[0], over that wall and the others. wide: inches; each wall takes the nearest whole number of them. side(id): which side of a wall is outdoors, 1 or -1.
// { ops, n: [how many on each], left: [walls left as they were] } or { say }
export function bayOps(s, ids, wide, side = () => 1, key = Date.now().toString(36)) {
  const [first, ...more] = ids, w = s.walls[first]; if (!w) return { say: 'Pick the wall with the bay on it' };
  const F = frame(w), had = baysOf(s, first), W = wide || had?.wide || guess(s, first); if (!W) return { say: 'Draw the openings of one bay on this wall first' }; if (W < RULES.bay.value.least) return { say: `A bay of less than ${RULES.bay.value.least / 12} ft leaves no room for an opening` };
  const count = (L) => Math.max(1, Math.round((L * CELL_IN) / W)), n = count(F.L), B = F.L / n, ops = [], out = [n], left = []; let rows;
  if (had) { rows = had.rows.map((r) => ({ id: r.id, off: r.a, r })); if (had.n !== n) for (const r of had.rows) ops.push({ t: 'setRow', id: r.id, set: { n, nums: null } }); }
  else {
    const O = Object.values(s.wins).filter((o) => o.wall === first && !o.row && !o.up).sort((p, q) => p.s - q.s); if (!O.length) return { say: 'Draw the openings of one bay on this wall first' };
    const mid = (Math.min(...O.map((o) => o.s)) + Math.max(...O.map((o) => o.s + o.width))) / 2, at = Math.min(n - 1, Math.floor(mid / (W / CELL_IN))) * (W / CELL_IN) + W / CELL_IN / 2;      // the middle of the bay it was drawn in
    if (O.some((o) => o.width > B - 0.5)) return { say: 'The opening is wider than the bay' };
    rows = O.map((o, i) => { const off = r6(o.s + o.width / 2 - at), row = { wall: first, a: off, b: r6(-off), n, width: o.width, ends: 'half', bay: `b${key}`, ...Object.fromEntries(LOOK.filter((k) => o[k] != null).map((k) => [k, structuredClone(o[k])])) }; return { id: `r${key}${i}`, off, r: row, o }; });
    for (const q of rows) { const c = rowFrom(s, q.o, q.r); if (c.say) return c; ops.push({ t: 'addRow', id: q.id, row: c.row }); }
  }
  const out0 = side(first) || 1;
  more.forEach((id, j) => {
    const v = s.walls[id]; if (!v || id === first) return; const L = frame(v).L, m = count(L), turn = (side(id) || 1) === out0 ? 1 : -1, mine = rowsOn(s, id).filter((r) => r.like && rows.some((q) => q.id === r.like));
    if (mine.length) { out.push(m); for (const r of mine) if (r.n !== m) ops.push({ t: 'setRow', id: r.id, set: { n: m, nums: null } }); return; }
    if ([...Object.values(s.wins), ...Object.values(s.doors)].some((o) => o.wall === id && !o.up)) { left.push(id); return; }
    out.push(m); for (const [i, q] of rows.entries()) { const off = r6(q.off * turn); ops.push({ t: 'addRow', id: `r${key}${i}_${j}`, row: { wall: id, a: off, b: r6(-off), n: m, width: q.r.width, ends: 'half', bay: q.r.bay, like: q.r.like || q.id } }); }
  });
  return ops.length ? { ops, n: out, left } : { say: left.length ? 'The other wall has openings of its own. Take them away first' : 'It is so already', left };
}

// ---------- what goes with the openings of a bay and stands on the wall: piers, panels, a band ----------
// opening.make.pier = { w, out }: an upright in every gap between the openings, and from the last one to the corner; its middle is the middle of the gap. make.panel: a plate under and over the opening, as wide as it is.
// make.belt = { h, out, at: 'foot', run: 'dentil' }: a band along the whole wall, at its top or its foot. Worked out from where the openings are, so they go along with them.
// O: the wall's openings, [{ s0, s1 (cells), sill, head, shape, make }]; U: from where to where the face runs, inches; z: [lowest, top]. Gives boxes in inches: [{ kind, u: [a, b], z: [a, b], d: how far out, color }]
export function piecesOf(O, U, [lo, top], look = {}) {
  const V = RULES.bay.value, out = [], stone = look.color, pale = look.trim || look.color, on = O.filter((o) => o.make && o.s0 != null), S = on.map((o) => [o.s0 * CELL_IN, o.s1 * CELL_IN, o]).sort((p, q) => p[0] - q[0]), P = S.find(([, , o]) => o.make.pier)?.[2].make.pier, B = S.map(([, , o]) => o.make.belt).filter(Boolean);
  if (P) {
    const spans = []; for (const o of O.filter((q) => q.s0 != null).map((q) => [q.s0 * CELL_IN, q.s1 * CELL_IN]).sort((p, q) => p[0] - q[0])) { const l = spans[spans.length - 1]; if (l && o[0] <= l[1] + 0.5) l[1] = Math.max(l[1], o[1]); else spans.push([...o]); }
    const w = P.w || V.pier.w, d = P.out ?? V.pier.out, gaps = spans.slice(1).map((q, i) => [spans[i][1], q[0]]), wide = Math.max(0, ...gaps.map(([a, b]) => b - a)), G = gaps.filter(([a, b]) => b - a > wide - 6), e = gaps.length ? Math.max(1, (wide - w) / 2) : 4;      // e: the wall that shows between an opening and a pier
    const put = (a, b) => b - a > 3 && out.push({ kind: 'pier', u: [a, b], z: [lo, top], d, color: stone }); for (const [a, b] of G) { const m = (a + b) / 2, k = Math.min(w, b - a - 1) / 2; put(m - k, m + k); }
    if (spans.length === 1) { const m = spans[0][0] + spans[0][1]; put(U[0], Math.min(w / 2, spans[0][0] - 1)); if (m + w / 2 < U[1]) put(Math.max(m - w / 2, spans[0][1] + 1), m + w / 2); }      // one bay, not repeated yet: its own two piers, as they will stand
    else if (spans.length) { put(U[0], spans[0][0] - e); put(spans[spans.length - 1][1] + e, U[1]); }
  }
  for (const [a, b, o] of S) if (o.make.panel) { const c = o.make.color || IRON; if ((o.sill ?? 0) - lo > 1) out.push({ kind: 'panel', u: [a, b], z: [lo, o.sill ?? 0], d: V.panel, color: c }); if (top - o.head > 1) out.push({ kind: 'panel', u: [a, b], z: [o.head, top], d: V.panel, color: c }); }
  for (const at of ['top', 'foot']) { const b = B.find((q) => (q.at || 'top') === at); if (!b) continue; const h = b.h || V.belt.h, d = b.out ?? V.belt.out, z = at === 'foot' ? lo : top - h, R = (z0, z1, k) => out.push({ kind: 'band', u: [U[0] - (U[0] < 0 ? k : 0), U[1] + (U[1] > 0 ? k : 0)], z: [z + h * z0, z + h * z1], d: k, color: pale }); R(0, 0.3, d * 0.45); R(0.3, 0.72, d * (b.run ? 0.5 : 0.7)); R(0.72, 1, d); if (b.run === 'dentil') { const p = h * 0.72, L = U[1] - U[0], n = Math.max(1, Math.round(L / p)); for (let i = 0; i < n; i++) { const m = U[0] + (L * (i + 0.5)) / n; out.push({ kind: 'band', u: [m - (L / n) * 0.29, m + (L / n) * 0.29], z: [z + h * 0.32, z + h * 0.72], d: d * 0.86, color: pale }); } } }
  return out;
}
export const hasPieces = (g) => g.openings.some((o) => { const m = o.make || o.of?.make; return m && (m.pier || m.panel || m.belt); });
export const openingsOf = (g) => g.openings.filter((o) => !(o.up || o.of?.up || o.lift || o.of?.lift || o.kind === 'solid')).map((o) => ({ ...(o.of || {}), ...Object.fromEntries(['s0', 's1', 'sill', 'head', 'shape', 'make'].filter((k) => o[k] != null).map((k) => [k, o[k]])) })).filter((o) => o.s0 != null && o.s1 != null);
