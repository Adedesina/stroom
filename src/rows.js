// rows.js: openings spread along a wall by one rule (2026-12-20). The sums are in distribute.js; this keeps the rule with its openings.
//
// Row: { id, wall, a, b, n, width, ends, sill, head, shape, fill, glaze, lock, gap, own }
//   a, b   where the run starts and stops: cells in from the wall's two ends (below 0 reaches past the end, to an outside corner)
//   width  cells, as on every opening · ends 'half' | 'full' | 'none': the two end gaps against the gaps between
//   lock   what is kept when the wall changes length: { n, width, gap }. Two of them, and the third gives way. Not set: n and width
//   gap    the clear gap to keep (cells), when gap is locked
//   between  so many in each clear space between the columns and walls that stand there (openings.js, bays), instead of one even spacing.
//          A space too narrow for them is left empty. n, ends, lock and gap then say nothing
//   place  { index: [x, y, s, column before, column after, which one in the space] }, between only: where each one stands, so that it keeps its number (and what is its own) when a column comes or goes
//   own    { index: { width, sill, head, shape, fill, glaze, ds, gone } }: what one opening has of its own. ds: cells off its place
// The openings themselves are ordinary ones in state.wins, each with row and i. Nothing here knows Sediment, or arches.
import { frame, bays } from './openings.js';
import { arrange, options, ENDS } from './distribute.js';

const LOOK = ['sill', 'head', 'shape', 'fill', 'glaze', 'door'], r6 = (v) => Math.round(v * 1e6) / 1e6, EPS = 1e-6;
export const locksOf = (r) => r.lock || { n: true, width: true };
export const runOf = (r, L) => L - r.a - r.b;
// a semicircle stays one when its width changes: the rise goes with it, the crown stays where it is
export const fitShape = (shape, w0, w1) => (shape?.k === 'arch' && Math.abs(shape.rise - w0 * 3) < 0.05 ? { ...shape, rise: r6(w1 * 3) } : shape);

// Where everything goes on a wall L cells long: { n, width, gap, end, at } or { clash: { why, need, have } }, lengths in cells
export function solveRow(r, L, spaces = []) {
  if (r.between) {
    const at = [], key = []; let empty = 0; for (const [a, b, p, n] of spaces) { const q = arrange({ length: b - a, width: r.width, n: r.between }); if (q) { at.push(...q.at.map((x) => a + x - r.a)); key.push(...q.at.map((_, i) => [p, n, i])); } else empty++; }
    return at.length ? { n: at.length, width: r.width, at, key, empty } : { clash: { why: 'between', need: r.width * r.between, have: Math.max(0, ...spaces.map(([a, b]) => b - a)) } };
  }
  const length = runOf(r, L), k = locksOf(r), ends = r.ends || 'half', g = r.gap ?? 0, out = (n, width, gap) => { const end = (length - n * width - (n - 1) * gap) / 2; return { n, width, gap, end, at: Array.from({ length: n }, (_, i) => end + i * (width + gap)) }; };
  if (k.gap && k.width && !k.n) { const n = Math.floor((length + g - g * ENDS[ends] + EPS) / (r.width + g)); return n >= 1 ? out(n, r.width, g) : { clash: { why: 'gap', need: r.width + g * ENDS[ends], have: length } }; }
  if (k.gap && k.n && !k.width) { const w = (length - g * (r.n - 1 + ENDS[ends])) / r.n; return w > 1 ? { ...out(r.n, w, g), end: (g * ENDS[ends]) / 2 } : { clash: { why: 'gap', need: r.n + g * (r.n - 1 + ENDS[ends]), have: length } }; }
  if (k.gap && k.n && k.width) { const need = r.n * r.width + g * (r.n - 1 + ENDS[ends]); return Math.abs(need - length) < 0.01 ? out(r.n, r.width, g) : { clash: { why: 'all', need, have: length } }; }
  return arrange({ length, width: r.width, n: r.n, ends }) || { clash: { why: 'width', need: r.n * r.width, have: length } };
}
// every number of openings that fits, with its gap: what the editor shows as small pictures
export const rowOptions = (r, L) => options({ length: runOf(r, L), width: r.width, ends: r.ends || 'half' });

// Which number each opening of a 'between' row has. As many as before: the same ones, in order. More or fewer: each keeps the number of the one
// in the same space, known by the columns either side of it, then by where it stood; a new one gets a new number. Back to even spacing: numbered from the start again, each with what was its own.
function numbers(r, F, a) {
  const mid = a.at.map((x, k) => { const u = r.a + x + a.width / 2; return [...F.at(u).p.map(r6), r6(u), ...(a.key?.[k] || [])]; }), old = Object.entries(r.place || {}).map(([i, p]) => [+i, p]).sort((p, q) => p[1][2] - q[1][2]);
  if (!r.between) { if (r.place) { if (r.own) { const own = {}; old.forEach(([i], k) => { if (r.own[i]) own[k] = r.own[i]; }); r.own = own; } delete r.place; } return mid.map((_, i) => i); }
  const got = new Array(mid.length).fill(null);
  if (old.length === mid.length) old.forEach(([i], k) => (got[k] = i));
  else {
    // pairs in order, as many as can be kept, and of those the pairing with most columns in common, then the one that moves least: one opening never takes the place of its neighbour's
    const n = old.length, m = mid.length, best = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(null)); best[n].fill([0, 0, 0, 0]); for (const row of best) row[m] = [0, 0, 0, 0];
    const more = (p, q) => p[0] - q[0] || p[1] - q[1] || q[2] - p[2], same = (p, q) => (p[5] !== q[5] ? 0 : (p[3] && p[3] === q[3] ? 1 : 0) + (p[4] && p[4] === q[4] ? 1 : 0));
    for (let x = n - 1; x >= 0; x--) for (let k = m - 1; k >= 0; k--) {
      const c = same(old[x][1], mid[k]), d = Math.hypot(old[x][1][0] - mid[k][0], old[x][1][1] - mid[k][1]), a1 = best[x + 1][k], a2 = best[x][k + 1], z = best[x + 1][k + 1]; let b = more(a1, a2) >= 0 ? [a1[0], a1[1], a1[2], 1] : [a2[0], a2[1], a2[2], 2];
      const t = [z[0] + 1, z[1] + c, z[2] + d, 3]; if ((d < a.width || c === 2) && more(t, b) >= 0) b = t; best[x][k] = b;
    }
    for (let x = 0, k = 0; x < n && k < m;) { const s = best[x][k][3]; if (s === 3) got[k++] = old[x++][0]; else if (s === 1) x++; else k++; }
    let next = Math.max(-1, ...old.map(([i]) => i), ...Object.keys(r.own || {}).map(Number)) + 1; got.forEach((i, k) => { if (i == null) got[k] = next++; });
    for (const i of Object.keys(r.own || {})) if (!got.includes(+i)) delete r.own[i];
  }
  r.place = Object.fromEntries(got.map((i, k) => [i, mid[k]])); return got;
}
export function settleRows(s) {
  for (const r of Object.values(s.rows)) {
    const w = s.walls[r.wall]; if (!w) { dropRow(s, r.id, true); continue; }
    const a = solveRow(r, frame(w).L, r.between ? bays(s, r.wall) : []); if (a.clash) continue;      // it can't be kept: the openings stay where they were, and the editor says why
    const num = numbers(r, frame(w), a);
    for (const o of Object.values(s.wins)) if (o.row === r.id && !num.includes(o.i)) delete s.wins[o.id];
    for (const [k, i] of num.entries()) {
      const id = `${r.id}-${i}`, own = r.own?.[i] || {}, was = s.wins[id]; if (own.gone) { if (was?.row === r.id) delete s.wins[id]; continue; }
      const width = own.width ?? a.width, o = { id, wall: r.wall, s: r6(r.a + a.at[k] + (a.width - width) / 2 + (own.ds || 0)), width: r6(width), row: r.id, i };
      for (const k of LOOK) { const v = own[k] !== undefined ? own[k] : r[k]; if (v != null) o[k] = structuredClone(v); }
      if (o.shape && own.shape === undefined) o.shape = fitShape(o.shape, r.width, width);
      for (const q of ['lock', 'hide']) if (was?.[q]) o[q] = was[q];
      s.wins[id] = o;
    }
  }
  if (!Object.keys(s.rows).length) delete s.rows;
}
// One opening of a row is changed by hand: it keeps that as its own, and the others keep to the rule. set null: it is taken away.
export function ownChange(s, id, set) {
  const o = s.wins[id], r = o && o.row && s.rows?.[o.row]; if (!r) return;
  const own = ((r.own ||= {})[o.i] ||= {});
  if (!set || (set.wall && set.wall !== o.wall)) { r.own[o.i] = { gone: true }; if (set) { delete o.row; delete o.i; } return; }      // onto another wall: it leaves the row
  if (set.s != null || set.width != null) { const ds = r6((set.s ?? o.s) + (set.width ?? o.width) / 2 - (o.s + o.width / 2) + (own.ds || 0)); if (Math.abs(ds) > EPS) own.ds = ds; else delete own.ds; }
  if (set.width != null) own.width = set.width;
  for (const k of LOOK) if (set[k] !== undefined) own[k] = structuredClone(set[k]);
}
export function dropRow(s, id, keep) {
  for (const o of Object.values(s.wins)) if (o.row === id) { if (keep) { delete o.row; delete o.i; } else delete s.wins[o.id]; }
  if (s.rows) { delete s.rows[id]; if (!Object.keys(s.rows).length) delete s.rows; }
}
