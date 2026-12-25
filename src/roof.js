// roof.js: a pitched roof, as numbers (2026-12-23). No solids here: this is what a check, a wall and the plan ask of it. The solid is roofbuilt.js.
//
// A roof is a rectangle on its level's plan, out to the outside faces of the walls that carry it, and one rule: it rises from the sides that are EAVES.
//   gable   two sides across from each other are eaves, so there is a ridge between them and a gable at each end. dir: the way the ridge runs, 'x' or 'y'
//   hip     all four sides are eaves
//   shed    one side is: a single slope. dir: its low side, 'n' 'e' 's' or 'w' (n is up on the plan)
// Under it, at any point:  plate + pitch x the distance to the nearest eave.  Several roofs on a level are one roof: the highest one counts, which is what makes
// valleys where they cross. The walls of the level rise to it, so the gable ends and the partitions need nothing drawn.
//   { id, kind, dir, x, y, w, d      cells
//     pitch                          inches of rise for each 12 across
//     plate                          inches from this level's floor to the underside, straight over the outside face of an eave wall. null: the level's own wall height
//     over, rake                     inches it runs out past the wall, at an eave and at any other side
//     thick                          inches, measured square to the slope
//     look }                         { color, trim, course }: paint and the lines of its shingles (finish.js)
import { CELL_IN } from './walls.js';

export const KINDS = { gable: 'Gable roof', hip: 'Hip roof', shed: 'Single slope' };
export const START = { kind: 'gable', dir: 'x', pitch: 8, over: 12, rake: 8, thick: 10 };
export const LIMITS = { pitch: [0.25, 36], over: [0, 96], rake: [0, 96], thick: [1, 36], plate: [0, 1200] };      // what can be drawn, not what a rule allows
export const DIRS = { gable: ['x', 'y'], hip: ['x'], shed: ['n', 'e', 's', 'w'] };
const HAIR = 0.25;      // cells: a wall whose face is a hair outside the rectangle still counts as under it

export const eavesOf = (r) => (r.kind === 'hip' ? 'nesw' : r.kind === 'shed' ? (DIRS.shed.includes(r.dir) ? r.dir : 's') : r.dir === 'y' ? 'ew' : 'ns');
// everything about it in inches, for a level whose walls are clear inches high
export function solved(r, clear = 96) {
  const x0 = r.x * CELL_IN, y0 = r.y * CELL_IN, x1 = (r.x + r.w) * CELL_IN, y1 = (r.y + r.d) * CELL_IN, eaves = eavesOf(r), p = r.pitch / 12, out = (k) => (eaves.includes(k) ? r.over : r.rake) || 0;
  const far = { n: (x, y) => y - y0, s: (x, y) => y1 - y, w: (x) => x - x0, e: (x) => x1 - x }, plate = r.plate ?? clear, near = (x, y) => Math.min(...[...eaves].map((k) => far[k](x, y)));
  const W = x1 - x0, D = y1 - y0, run = eaves.length === 4 ? Math.min(W, D) / 2 : eaves.length === 2 ? (eaves === 'ns' ? D : W) / 2 : eaves === 'n' || eaves === 's' ? D : W;
  return { r, box: [x0, y0, x1, y1], out: [x0 - out('w'), y0 - out('n'), x1 + out('e'), y1 + out('s')], eaves, p, plate, up: r.thick * Math.hypot(1, p), under: (x, y) => plate + p * near(x, y), peak: plate + p * run, run };
}
const within = (r, x, y, by) => x >= r.x - by && x <= r.x + r.w + by && y >= r.y - by && y <= r.y + r.d + by;
// how high the underside is over a point of the plan (cells), in inches from the floor. null: no pitched roof there
export function underAt(roofs, x, y, clear = 96, by = HAIR) { let h = null; for (const r of roofs || []) if (within(r, x, y, by)) h = Math.max(h ?? -Infinity, solved(r, clear).under(x * CELL_IN, y * CELL_IN)); return h; }
// how high a wall may rise along its line P: the highest place the roof has over it, or the slab where no roof covers it
export function topOver(roofs, P, clear = 96) {
  if (!roofs?.length) return clear; let top = 0; const S = roofs.map((r) => solved(r, clear)), at = (x, y) => { let h = null; roofs.forEach((r, i) => { if (within(r, x, y, HAIR)) h = Math.max(h ?? -Infinity, S[i].under(x * CELL_IN, y * CELL_IN)); }); top = Math.max(top, h ?? clear); };
  for (let i = 1; i < P.length; i++) { const [a, b] = [P[i - 1], P[i]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(L * 2)); for (let k = i > 1 ? 1 : 0; k <= n; k++) at(a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n);
    // and straight under each ridge it crosses
    for (const r of roofs) for (const [k, m] of [[0, r.x + r.w / 2], [1, r.y + r.d / 2]]) { const t = (m - a[k]) / (b[k] - a[k]); if (t > 0 && t < 1) at(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t); } }
  return top;
}
export const highest = (roofs, clear = 96) => Math.max(clear, ...roofs.map((r) => { const q = solved(r, clear); return q.peak + q.up; }));
// where a flat slab has no business: under the roof, out to a hair past the wall's face so that no thread of it is left along the wall
export const coverRings = (roofs) => (roofs || []).map((r) => { const e = 0.05; return [[r.x - e, r.y - e], [r.x + r.w + e, r.y - e], [r.x + r.w + e, r.y + r.d + e], [r.x - e, r.y + r.d + e]]; });
// the smallest rectangle round a footprint, with the ridge along its long side: where a new roof starts
export function over(rings) { const P = rings.flat(); if (!P.length) return null; const X = P.map((p) => p[0]), Y = P.map((p) => p[1]), t = (v) => Math.round(v * 1e4) / 1e4, x = t(Math.min(...X)), y = t(Math.min(...Y)), w = t(Math.max(...X) - x), d = t(Math.max(...Y) - y); return { x, y, w, d, dir: d > w ? 'y' : 'x' }; }
export const pitchName = (p) => `${Math.round(p * 100) / 100} in 12`, slopeDeg = (p) => (Math.atan2(p, 12) * 180) / Math.PI;
export const nextDir = (r) => { const L = DIRS[r.kind] || ['x']; return L[(L.indexOf(r.dir) + 1) % L.length]; };
export const asKind = (r, kind) => ({ kind, dir: DIRS[kind].includes(r.dir) ? r.dir : kind === 'gable' ? (r.d > r.w ? 'y' : 'x') : DIRS[kind][kind === 'shed' ? 2 : 0] });
// moved, turned a quarter or mirrored by the map m of the selection
export function mapped(r, m) {
  const [a, b, c, d, e, f] = m, T = (x, y) => [a * x + c * y + e, b * x + d * y + f], t = (v) => Math.round(v * 1e6) / 1e6; const mid = T(r.x + r.w / 2, r.y + r.d / 2), turned = Math.abs(a) < 0.5, w = turned ? r.d : r.w, h = turned ? r.w : r.d;
  const q = { x: t(mid[0] - w / 2), y: t(mid[1] - h / 2), w, d: h, dir: r.dir }; if (r.kind === 'gable' && turned) q.dir = r.dir === 'x' ? 'y' : 'x';
  if (r.kind === 'shed') { const V = { n: [0, -1], e: [1, 0], s: [0, 1], w: [-1, 0] }, v = V[r.dir] || V.s, u = [a * v[0] + c * v[1], b * v[0] + d * v[1]]; q.dir = Object.keys(V).reduce((p, k) => (V[k][0] * u[0] + V[k][1] * u[1] > V[p][0] * u[0] + V[p][1] * u[1] ? k : p), 's'); }
  return q;
}
