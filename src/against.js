// against.js: a wall is solid to furniture (2026-12-26, the owner: "that wall should feel like a solid rock").
//
// Where may a piece stand? Every wall, true thickness, slanted and curved ones too, is grown by the piece's own box turned about
// (the Minkowski sum of the two, both convex, so it is the hull of their corners taken away from each other). The piece's own point
// is then free anywhere outside that shape and nowhere inside it, so one question answers all: is the point inside, and which place on
// the edge is nearest. A place on the edge is a piece that touches a wall; a corner of it is a piece in the corner of a room.
// Columns count as walls. Rugs count as furniture. A tree does not: its crown may reach over a wall (its trunk is checked by analyze.js).
// Nothing here changes a drawing: it says where a piece can stand, and app.js draws and commits that.
import { centerline, wallT, wallOutline, union, shellWalls, CELL_IN } from './walls.js';
import { isCurved } from './curve.js';
import { place } from './catalog.js';
import { footOfMember } from './framing.js';

const EPS = 1e-3, r6 = (v) => Math.round(v * 1e6) / 1e6, cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
function hull(P) {
  const p = [...P].sort((a, b) => a[0] - b[0] || a[1] - b[1]), half = (q) => { const o = []; for (const v of q) { while (o.length > 1 && cross(o[o.length - 2], o[o.length - 1], v) <= 1e-9) o.pop(); o.push(v); } o.pop(); return o; };
  return [...half(p), ...half([...p].reverse())];
}
// what is solid on this level, as convex parts in cells: { id, p }. A wall that meets another is carried half its thickness on, so no gap is left at the corner
const PARTS = new WeakMap();
function parts(s) {
  let L = PARTS.get(s); if (L) return L; L = [];
  const W = [...(s.shell?.open ? [] : shellWalls(s.shell)), ...Object.values(s.walls)].filter((w) => !w.hide).map((w) => ({ w, P: centerline(w), t: wallT(w) }));
  const near = (p, me) => W.some((o) => o !== me && o.P.some((b, i) => { if (!i) return false; const a = o.P[i - 1], d = [b[0] - a[0], b[1] - a[1]], n = d[0] * d[0] + d[1] * d[1], k = n ? Math.max(0, Math.min(1, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]) / n)) : 0; return Math.hypot(p[0] - a[0] - d[0] * k, p[1] - a[1] - d[1] * k) < o.t / 2 + 0.05; }));
  for (const q of W) {
    const P = q.P.map((p) => [...p]), n = P.length - 1; if (n < 1) continue; const out = (a, b) => { const l = Math.hypot(a[0] - b[0], a[1] - b[1]) || 1; a[0] += ((a[0] - b[0]) / l) * (q.t / 2); a[1] += ((a[1] - b[1]) / l) * (q.t / 2); };
    if (!isCurved(q.w)) { const j0 = near(q.P[0], q), j1 = near(q.P[n], q); if (j0) out(P[0], P[1]); if (j1) out(P[n], P[n - 1]); }
    for (let i = 1; i <= n; i++) { if (Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]) < 1e-6) continue; const o = wallOutline([P[i - 1], P[i]], q.t)[0]; if (o) L.push({ id: q.w.id, p: hull(o) }); }
  }
  for (const id of Object.keys(s.columns || {})) for (const r of footOfMember(s, id)) if (r.length > 2) L.push({ id, p: hull(r) });
  PARTS.set(s, L); return L;
}
/** The box a piece takes up, measured from its own point, in cells. reach: the box of its whole drawing (chairs at a table), when that is known. Null for a tree. */
export function boxFor(f, reach = null) {
  if (f.grown) return null; const p = place(f), R = p.draw, b = [R.x, R.y, R.x + R.w, R.y + R.h], q = reach?.(p);
  if (q) [0, 1].forEach((i) => { if (b[i] - q[i] > 1 / CELL_IN) b[i] = q[i]; if (q[i + 2] - b[i + 2] > 1 / CELL_IN) b[i + 2] = q[i + 2]; });
  return [b[0] - f.x, b[1] - f.y, b[2] - f.x, b[3] - f.y].map((v) => Math.round(v * 1e6) / 1e6);
}
// the shape a piece's own point may not be in. boxes: one piece, or several that move as one. skip: walls that move along with them
const KEPT = new WeakMap();
function shut(s, boxes, skip) {
  let M = KEPT.get(s); if (!M) KEPT.set(s, (M = new Map())); const key = `${boxes.map((b) => b.map(r6).join()).join('|')}/${skip ? [...skip].sort().join() : ''}`; let R = M.get(key);
  if (!R) { if (M.size > 200) M.clear(); const H = parts(s).filter((q) => !skip?.has(q.id)).flatMap((q) => boxes.map(([a, b, c, d]) => hull(q.p.flatMap(([x, y]) => [[x - a, y - b], [x - c, y - b], [x - c, y - d], [x - a, y - d]])))), k4 = (v) => Math.round(v * 1e4), T = [0, 1].map((k) => new Map(H.flat().map((c) => [k4(c[k]), c[k]]))); R = union(H).map((r) => r.map((c) => c.map((v, k) => T[k].get(k4(v)) ?? v))); M.set(key, R); }      // joined on a grid of a ten-thousandth: the numbers that were there before are put back exactly
  return R;
}
const within = (R, x, y) => { let k = false; for (const r of R) for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [a, b] = r[i], [c, d] = r[j]; if (b > y !== d > y && x < ((c - a) * (y - b)) / (d - b) + a) k = !k; } return k; };
/** Is a piece at this place in a wall? By more than a hundredth of an inch: touching is not in it. */
export function inWalls(s, boxes, x, y, skip) { const R = shut(s, boxes, skip); return within(R, x, y) && edge(R, x, y).d > EPS * 2; }
// does the straight way from p to q go through something solid?
const blocked = (L, p, q) => L.some(({ p: r }) => { let a = 0, b = 1; const d = [q[0] - p[0], q[1] - p[1]]; for (let i = 0; i < r.length; i++) { const u = r[i], v = r[(i + 1) % r.length], n = [v[1] - u[1], u[0] - v[0]], s0 = (p[0] - u[0]) * n[0] + (p[1] - u[1]) * n[1], k = d[0] * n[0] + d[1] * n[1]; if (Math.abs(k) < 1e-12) { if (s0 >= -1e-9) return false; continue; } const t = -s0 / k; if (k < 0) a = Math.max(a, t); else b = Math.min(b, t); if (b - a <= 1e-9) return false; } return true; });
// the nearest place on the edge that is on the side of the walls where the piece is held: past(x, y) says that a place is on the other side
function edgeHere(R, x, y, past) {
  const L = []; for (const r of R) for (let i = 0; i < r.length; i++) { const q = near1(r[i], r[(i + 1) % r.length], x, y); if (q) L.push(q); }
  return L.sort((a, b) => a.d - b.d).find((q) => !past(q.x, q.y)) || L[0];
}
const near1 = (a, b, x, y) => { const dx = b[0] - a[0], dy = b[1] - a[1], n = dx * dx + dy * dy; if (!n) return null; const k = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / n)), u = a[0] + dx * k, v = a[1] + dy * k; return { d: Math.hypot(u - x, v - y), x: u, y: v }; };
function edge(R, x, y) {
  let m = { d: Infinity, x, y };
  for (const r of R) for (let i = 0; i < r.length; i++) { const q = near1(r[i], r[(i + 1) % r.length], x, y); if (q && q.d < m.d) m = q; }
  return m;
}
/**
 * Where a piece ends up when it is wanted at x, y: there, or against the nearest wall. Within `pull` cells of a wall it goes to it, and into
 * the corner when a second wall is as near. Inside a wall it always goes out, by the shortest way on the side where it is held; nothing turns that off.
 * hold: where the pointer has it (its middle, when nobody holds it), so a wide piece in the corner of a room stays in the room.
 * from: a place on the side of the walls the piece is on. It stays on that side, however far past the wall the pointer is (sideOf says when it may change).
 * Returns { x, y, moved, on }: on, the piece touches a wall.
 */
export function against(s, boxes, x, y, { pull = 0, skip = null, hold = null, from = null } = {}) {
  const R = shut(s, boxes, skip); if (!R.length) return { x, y, moved: false, on: false };
  const go = (q) => ({ x: r6(q.x), y: r6(q.y), moved: Math.abs(q.x - x) > EPS || Math.abs(q.y - y) > EPS, on: true });
  const b0 = boxes[0], h = hold || [x + (b0[0] + b0[2]) / 2, y + (b0[1] + b0[3]) / 2], g = [h[0] - x, h[1] - y], L = parts(s).filter((q) => !skip?.has(q.id)), past = (u, v) => blocked(L, from || h, [u + g[0], v + g[1]]), shutOut = within(R, x, y) || (from && past(x, y));
  if (pull > 0 && !shutOut) {
    let c = null; for (const r of R) for (let i = 0; i < r.length; i++) { const p = r[i], d = Math.max(Math.abs(p[0] - x), Math.abs(p[1] - y)); if (d > pull || (c && d >= c.d)) continue; const a = r[(i + r.length - 1) % r.length], b = r[(i + 1) % r.length], u = [p[0] - a[0], p[1] - a[1]], v = [b[0] - p[0], b[1] - p[1]], k = Math.abs(u[0] * v[1] - u[1] * v[0]) / (Math.hypot(...u) * Math.hypot(...v) || 1); if (k > 0.3) c = { d, x: p[0], y: p[1] }; }
    if (c) return go(c);
  }
  if (shutOut) return go(edgeHere(R, x, y, past));
  const e = edge(R, x, y); if (e.d <= pull) return go(e); return { x, y, moved: false, on: false };
}
/** The side of the walls a held piece is on, as the pointer moves from `was` to `now`: it changes only once the pointer is well clear of the wall between (15 in), not when it overshoots. */
export function sideOf(s, was, now, clear = 2.5) {
  if (!was || !blocked(parts(s), was, now)) return inside(s, now) ? was || now : now;
  return parts(s).some(({ p }) => p.some((a, i) => near1(a, p[(i + 1) % p.length], now[0], now[1])?.d < clear)) || inside(s, now) ? was : now;
}
const inside = (s, q) => parts(s).some(({ p }) => p.every((a, i) => cross(a, p[(i + 1) % p.length], q) >= 0));
/** Which sides of a box standing at x, y touch a wall: [[from, to], ...] in cells, for the mark the plan draws. */
export function touching(s, box, x, y) {
  const L = parts(s), [a, b, c, d] = [x + box[0], y + box[1], x + box[2], y + box[3]], at = (u, v) => L.some(({ p }) => p.every((q, i) => cross(q, p[(i + 1) % p.length], [u, v]) >= -1e-9)), out = [], N = 24, o = 0.03;
  for (const [p, q, n] of [[[a, b], [c, b], [0, -o]], [[a, d], [c, d], [0, o]], [[a, b], [a, d], [-o, 0]], [[c, b], [c, d], [o, 0]]]) {
    const hit = []; for (let i = 0; i <= N; i++) { const k = Math.min(0.995, Math.max(0.005, i / N)), u = [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]; if (at(u[0] + n[0], u[1] + n[1])) hit.push(u); }
    if (hit.length > 1) out.push([hit[0], hit[hit.length - 1]]);
  }
  return out;
}
// ---------- backs ----------
// the pieces that have a back, by the family of their drawing: while one is being placed it turns its back to the wall it comes near
const BACKED = new Set(['bed', 'bunk', 'crib', 'nightstand', 'daybed', 'dresser', 'closet', 'slider', 'bookcase', 'sofa', 'toilet', 'bidet', 'vanity', 'pedestal', 'shower', 'tub', 'counter', 'range', 'fridge', 'desk']);
export const hasBack = (art) => !!art && BACKED.has(art[0]) && !art[1]?.free;
/** How a piece with a back stands when its middle is at p: quarter turns, facing away from the nearest square wall it could reach. Null: none is near. */
export function turnTo(s, f, p, near = 2) {
  let m = null; for (const { p: q } of parts(s)) for (let i = 0; i < q.length; i++) {
    const a = q[i], b = q[(i + 1) % q.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 2) continue; const u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], n = [u[1], -u[0]]; if (Math.abs(n[0]) > 1e-6 && Math.abs(n[1]) > 1e-6) continue;      // counter-clockwise corners: n points out of the wall
    const off = (p[0] - a[0]) * n[0] + (p[1] - a[1]) * n[1], k = (p[0] - a[0]) * u[0] + (p[1] - a[1]) * u[1]; if (off < 0 || k < 0 || k > l) continue; if (!m || off < m.off) m = { off, n };
  }
  if (!m) return null; const rot = [[0, 1], [-1, 0], [0, -1], [1, 0]].findIndex((v) => Math.abs(v[0] - m.n[0]) < 1e-6 && Math.abs(v[1] - m.n[1]) < 1e-6), deep = place({ ...f, x: 0, y: 0, rot: 0 }).draw.h;
  return m.off <= deep / 2 + near ? rot : null;
}
/**
 * The last word on any step: a piece that a step puts, moves, turns or resizes never ends up in a wall. Returns the step, with those pieces moved
 * out by the shortest way. after: the state once the step is applied. A step that carries walls along is left as it is: the pieces keep their places in the room.
 */
export function outOfWalls(op, after, reach = null) {
  const fix = [], walk = (o) => {
    if (o.t === 'batch') return o.ops.forEach(walk);
    if (o.t === 'xform' && !o.walls?.length) return (o.furn || []).forEach((id) => fix.push([id, null]));
    if (o.t === 'addFurn' || o.t === 'moveFurn' || (o.t === 'setFurn' && ['x', 'y', 'w', 'd', 'sym', 'flip', 'rot'].some((k) => o.set && k in o.set))) fix.push([o.id, o]);
  };
  if (op.t === 'batch' && op.ops.some((o) => ['addWall', 'editWall', 'moveWall', 'delWall', 'splitWall'].includes(o.t) || (o.t === 'xform' && o.walls?.length))) return op;
  walk(op); if (!fix.length) return op; const put = new Map();
  for (const [id] of fix) { const f = after.furn[id], b = f && boxFor(f, reach); if (!b || !inWalls(after, [b], f.x, f.y)) continue; const q = against(after, [b], f.x, f.y); put.set(id, { x: q.x, y: q.y }); }
  if (!put.size) return op; const left = new Map(put);
  const mend = (o) => { if (o.t === 'batch') return { ...o, ops: o.ops.map(mend) }; const q = put.get(o.id); if (!q || !['addFurn', 'moveFurn', 'setFurn'].includes(o.t)) return o; left.delete(o.id); return o.t === 'setFurn' ? { ...o, set: { ...o.set, ...q } } : { ...o, ...q }; };
  const next = mend(op); if (!left.size) return next;
  return { t: 'batch', ops: [...(next.t === 'batch' ? next.ops : [next]), ...[...left].map(([id, q]) => ({ t: 'moveFurn', id, type: after.furn[id].type, ...q }))], label: op.label };
}
