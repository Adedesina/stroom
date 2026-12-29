// walls.js: the wall junction engine (2026-12-17).
//
// Pipeline: authored wall (reference path + thickness + height + end settings)
//   -> boundary (the path offset by half the thickness each side, square ends)
//   -> junction detection (L where ends meet, T where an end meets a wall's body, X where two bodies cross)
//   -> junction resolution (mitre or butt at L, trim at T and X; one wall always wins a shared area)
//   -> evaluated geometry: one set of polygons per wall that never overlap another wall's, minus its openings.
// The plan and the 3D view both draw from the evaluated geometry; the authored walls are never changed by it.
//
// Units: plan cells (1 cell = 6 in). Manifold's 2D engine (vendor/manifold) joins and cuts every outline, to SCALE units per cell. The older Clipper port only stands in where Manifold cannot be loaded: at walls
// at an angle it now and then went on for ever, and of 40,383 outlines of random houses it got 117 wrong, where Manifold got none wrong (tests/bench/outlines.js, 28 Dec 2026).
import { isSpline, isCurved, splinePath } from './curve.js';
import { M } from './csg.js';
import { skinWalls } from './shellwalls.js';
import { Clipper, Path64, Paths64, Point64, FillRule } from '../vendor/clipper2.js';

export const CELL_IN = 6;
export const SNAP_PX = 10;          // the cursor's snapping tolerance, in screen pixels (the app turns it into cells)
export const GEO_EPS = 1e-3;        // numerical tolerance for geometry, in cells (0.006 in)
export const JOIN_EPS = 0.02;       // a wall end within this of another wall (cells, ~1/8 in) is joined to it
const AREA_EPS = 1e-4;              // polygons smaller than this (sq cells) are numerical slivers and are dropped
const SCALE = 1e4;                  // units per cell every outline is rounded to
export const DEF_T_IN = 4.5, SHELL_T_IN = 6, DEF_H_IN = 96;
export const JOIN_MODES = ['auto', 'miter', 'butt', 'off'];

export const wallT = (w) => (w.thick ?? DEF_T_IN) / CELL_IN;  // thickness in cells (w.thick is inches)
export const wallH = (w) => w.height ?? DEF_H_IN;            // height in inches
// a wall's height on its level: its own, else up to the slab above (s.clearH, set per level), else the old default
export const wallHs = (s, w) => w.height ?? (s?.clearH == null ? DEF_H_IN : s.clearH + pastBy(s, w));
// A wall that runs past the floor (w.past, 2026-12-26) goes on up beside the slab over it, to the floor of the next level, and that slab stops at its inner face (levels.js, pastWells).
// s.overH: how thick that slab is, 0 where no level stands on this one. A wall with a height of its own keeps it
export const pastBy = (s, w) => (w?.past && w.height == null ? s?.overH || 0 : 0);
// how high a solved wall is built under a ceiling at clear: g is one of solveWalls' (g.up is its pastBy)
export const builtTo = (g, clear) => (g.w && g.w.height != null ? Math.min(g.w.height, clear ?? Infinity) : clear == null ? g.h : clear + (g.up || 0));
export const joinMode = (w, end) => (w.join && w.join[end]) || 'auto';
export const isAxis = (w) => !isCurved(w) && (w.x1 === w.x2 || w.y1 === w.y2) && [w.x1, w.y1, w.x2, w.y2].every(Number.isInteger);

// ---------- small vector helpers ----------
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]], add = (a, b) => [a[0] + b[0], a[1] + b[1]], mul = (a, k) => [a[0] * k, a[1] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1], cross = (a, b) => a[0] * b[1] - a[1] * b[0];
const len = (a) => Math.hypot(a[0], a[1]), norm = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l]; };
const left = (d) => [-d[1], d[0]];
export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

// ---------- reference path ----------
// A straight wall is its two points. A curved wall is an arc through both ends whose sagitta (the bulge, in cells)
// is measured to the left of start->end; everything that divides an arc into flat pieces asks arcStep how far one may turn.
export function arcInfo(w) {
  if (isSpline(w)) return null;      // a curve through points is not an arc (curve.js)
  const a = [w.x1, w.y1], b = [w.x2, w.y2], s = w.bulge || 0, c = dist(a, b);
  if (Math.abs(s) < GEO_EPS || c < GEO_EPS) return null;
  const d = norm(sub(b, a)), n = left(d), half = c / 2, R = (half * half + s * s) / (2 * Math.abs(s));
  const apex = add(mul(add(a, b), 0.5), mul(n, s)), ctr = sub(apex, mul(n, Math.sign(s) * R));
  const a0 = Math.atan2(a[1] - ctr[1], a[0] - ctr[0]);
  let a1 = Math.atan2(b[1] - ctr[1], b[0] - ctr[0]), am = Math.atan2(apex[1] - ctr[1], apex[0] - ctr[0]);
  // sweep from a0 to a1 through the apex
  const norm2 = (x) => ((x % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  let sweep = norm2(a1 - a0); if (norm2(am - a0) > sweep) sweep -= 2 * Math.PI;
  return { ctr, R, a0, sweep };
}
// how far one flat piece of an arc may turn, in radians: never more than 0.04 in from the true curve, nor more than 4 degrees. R in cells
export const arcStep = (R) => Math.max(0.6 * Math.PI / 180, Math.min(4 * Math.PI / 180, 2 * Math.acos(Math.max(0, 1 - 0.04 / CELL_IN / Math.max(R, 0.1)))));
export function centerline(w) {
  if (isSpline(w)) return splinePath(w);
  const A = arcInfo(w);
  if (!A) return [[w.x1, w.y1], [w.x2, w.y2]];
  const n = Math.max(6, Math.ceil(Math.abs(A.sweep) / arcStep(A.R + wallT(w) / 2))), pts = [];
  // plus a point a hair from each end, so the end facets run along the true tangent: how the wall meets its neighbour
  // (straight on, tangent, or at an angle) is then read exactly, and two tangent curves join without a kink
  const f = [0, 1e-3, ...Array.from({ length: n - 1 }, (_, i) => (i + 1) / n), 1 - 1e-3, 1];
  for (const u of f) { const t = A.a0 + A.sweep * u; pts.push([A.ctr[0] + A.R * Math.cos(t), A.ctr[1] + A.R * Math.sin(t)]); }
  pts[0] = [w.x1, w.y1]; pts[pts.length - 1] = [w.x2, w.y2];
  return pts;
}
// the point at fraction u (0..1, by length) along a path, and the closest point/fraction to p
export function pathLength(P) { let L = 0; for (let i = 1; i < P.length; i++) L += dist(P[i - 1], P[i]); return L; }
export function pointAt(P, u) {
  let L = pathLength(P) * u;
  for (let i = 1; i < P.length; i++) { const l = dist(P[i - 1], P[i]); if (L <= l || i === P.length - 1) return add(P[i - 1], mul(sub(P[i], P[i - 1]), l ? Math.min(1, L / l) : 0)); L -= l; }
  return P[P.length - 1];
}
export function closest(P, p) {
  let best = { d: Infinity, q: null, u: 0, seg: 0 }, acc = 0; const T = pathLength(P) || 1;
  for (let i = 1; i < P.length; i++) {
    const a = P[i - 1], b = P[i], ab = sub(b, a), l2 = dot(ab, ab), l = Math.sqrt(l2);
    const t = l2 ? Math.max(0, Math.min(1, dot(sub(p, a), ab) / l2)) : 0, q = add(a, mul(ab, t)), d = dist(p, q);
    if (d < best.d) best = { d, q, u: (acc + t * l) / T, seg: i - 1 };
    acc += l;
  }
  return best;
}
// outward direction at an end (pointing out of the wall, past its end)
function endDir(P, end) { return end ? norm(sub(P[P.length - 1], P[P.length - 2])) : norm(sub(P[0], P[1])); }

// ---------- joining and cutting outlines ----------
const toPath = (ring) => { const p = new Path64(); for (const [x, y] of ring) p.push(new Point64(Math.round(x * SCALE), Math.round(y * SCALE))); return p; };
const toPaths = (rings) => { const ps = new Paths64(); for (const r of rings) if (r.length > 2) ps.push(toPath(r)); return ps; };
const fromPaths = (ps) => [...ps].map((p) => [...p].map((q) => [q.x / SCALE, q.y / SCALE])).filter((r) => Math.abs(ringArea(r)) > AREA_EPS).map((r) => tidyRing(r));
// what is inside by the nonzero rule, whichever way each ring runs. Manifold fills only what runs anticlockwise, whatever rule it is given, so it is asked both ways round
const even = (rings) => rings.filter((r) => r.length > 2).map((r) => r.map(([x, y]) => [Math.round(x * SCALE) / SCALE, Math.round(y * SCALE) / SCALE]));
// How often the outlines run round each place, and which way: 1 where no place is run round clockwise, -1 where none is anticlockwise, 0 where that is not known (they cross or touch each other or themselves).
// Known, one way of asking is enough; else both are asked, which is always right. The sides are looked at from left to right, each only against those it can still meet: on a long curve that is a few, not all
const once = new WeakMap(), turnOf = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
const sidesOf = (r, n) => { let e = once.get(r); if (!e) once.set(r, (e = r.map((a, i) => { const b = r[(i + 1) % r.length]; return { i, a, b, x0: Math.min(a[0], b[0]), x1: Math.max(a[0], b[0]), y0: Math.min(a[1], b[1]), y1: Math.max(a[1], b[1]) }; }))); return e.map((q) => ({ ...q, n, m: r.length })); };
function meet(E) {
  let on = []; for (const e of E.sort((p, q) => p.x0 - q.x0)) { let k = 0; for (const f of on) { if (f.x1 < e.x0) continue; on[k++] = f; if (f.y1 < e.y0 || e.y1 < f.y0) continue; if (e.n === f.n) { const d = Math.abs(e.i - f.i); if (d === 1 || d === e.m - 1) continue; } if (turnOf(e.a, e.b, f.a) * turnOf(e.a, e.b, f.b) <= 0 && turnOf(f.a, f.b, e.a) * turnOf(f.a, f.b, e.b) <= 0) return true; } on.length = k; on.push(e); }
  return false;
}
function runs(rings) {
  const way = rings.map((r) => Math.sign(ringArea(r))); if (way.includes(0)) return 0; const one = way.every((w) => w === way[0]) ? way[0] : 0;
  if (one) return rings.some((r, n) => meet(sidesOf(r, n))) ? 0 : one;
  if (meet(rings.flatMap(sidesOf))) return 0;
  const has = (r, [x, y]) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > y !== r[j][1] > y && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
  const w = rings.map((r, n) => way[n] + rings.reduce((s, q, m) => s + (m !== n && has(q, r[0]) ? way[m] : 0), 0)); return w.every((v) => v >= 0) ? 1 : w.every((v) => v <= 0) ? -1 : 0;
}
function filled(rings) {
  const R = even(rings), flip = () => R.map((r) => [...r].reverse()), way = R.length ? runs(R) : 1; if (way) return new M.CrossSection(way > 0 ? R : flip(), 'Positive');
  const a = new M.CrossSection(R, 'Positive'), b = new M.CrossSection(flip(), 'Positive'); try { return b.isEmpty() ? a : a.add(b); } finally { if (!b.isEmpty()) a.delete(); b.delete(); }
}
// A side of an outline is known by its number: a roof keeps for each side whether it slopes. So the same outline always begins at the same corner, the one after its topmost (of a flat top the right one), and the
// outline that reaches lowest comes first. That is how the older port gave them, so roofs drawn before keep their sides
function inOrder(rings) {
  const e = 1e-3, top = (r) => r.reduce((m, p, i) => (p[1] < r[m][1] - e || (p[1] < r[m][1] + e && p[0] > r[m][0]) ? i : m), 0), low = (r) => r.reduce((m, p) => Math.max(m, p[1]), -Infinity);
  return rings.map((r) => { const k = (top(r) + 1) % r.length; return { r: k ? [...r.slice(k), ...r.slice(0, k)] : r, y: low(r) }; }).sort((a, b) => (Math.abs(a.y - b.y) > e ? b.y - a.y : 0)).map((q) => q.r);
}
// those of A that can reach B at all: what lies clear of it neither cuts it nor is cut
const spread = (R) => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const r of R) for (const [x, y] of r) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } return [x0, y0, x1, y1]; };
const near = (A, B) => { const q = spread(B), box = [q[0] - 1e-3, q[1] - 1e-3, q[2] + 1e-3, q[3] + 1e-3]; return A.filter((r) => { const s = spread([r]); return s[0] <= box[2] && s[2] >= box[0] && s[1] <= box[3] && s[3] >= box[1]; }).map((r) => (r.length > 24 ? shorn(r, box) : r)); };
// a long outline without the stretches far off the box: points in a row that all lie past one and the same side of it become the first and the last of them. Nothing in the box is run round any differently for it, and no side that comes into it is touched
function shorn(r, [x0, y0, x1, y1]) {
  const n = r.length, C = r.map(([x, y]) => (x < x0 ? 1 : x > x1 ? 2 : 0) | (y < y0 ? 4 : y > y1 ? 8 : 0)), at = Math.max(0, C.indexOf(0)), out = [];
  for (let k = 0; k < n;) { const i = (at + k) % n; let all = C[i], m = k + 1; while (all && m < n && all & C[(at + m) % n]) all &= C[(at + m++) % n]; out.push(r[i]); if (m - k > 1) out.push(r[(at + m - 1) % n]); k = m; }
  return out.length < n ? out : r;
}
const HOW = { Union: null, Difference: 'subtract', Intersect: 'intersect' };
export function solve(how, a, b, old = !M) {
  if (old) return fromPaths(Clipper[how](toPaths(a), toPaths(b), FillRule.NonZero)); if (!a.length) return how === 'Union' && b.length ? solve(how, b, []) : [];
  if (HOW[how]) { b = near(b, a); if (how === 'Intersect') { if (!b.length) return []; a = near(a, b); if (!a.length) return []; } if (!b.length) return solve('Union', a, []); }
  // one outline that never meets itself is its own answer
  if (!HOW[how]) { const R = even([...a, ...b]); if (!R.length) return []; if (R.length === 1 && runs(R)) return Math.abs(ringArea(R[0])) > AREA_EPS ? inOrder([tidyRing(ringArea(R[0]) < 0 ? [...R[0]].reverse() : R[0])]) : []; }
  const A = filled(HOW[how] ? a : [...a, ...b]), B = HOW[how] ? filled(b) : null, C = B ? A[HOW[how]](B) : A;
  try { return inOrder(even(C.toPolygons()).filter((r) => Math.abs(ringArea(r)) > AREA_EPS).map(tidyRing)); } finally { for (const x of new Set([A, B, C])) x?.delete(); }
}
export function ringArea(r) { let a = 0; for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; }
export const area = (rings) => rings.reduce((s, r) => s + ringArea(r), 0);     // outers and holes come with opposite signs
// Union for the plan's poché: the walls' own exact outlines merged; shared faces and mitre edges vanish.
export const union = (rings) => solve('Union', rings, []);
// The walls with every opening shut and every join filled: what they close in is a room, what they stand on is floor. An opening is shut with the wall's own outline
// from before it was cut: pieces laid beside each other leave a crack a ten-thousandth of a cell wide on a curved wall, and a floor runs out through it.
export const shutOf = (g) => [...g.rings, ...(g.openings || []).flatMap((o) => o.rings || []), ...(g.openings?.length ? g.whole || [] : [])];
export const shutRings = (geo, skip = null) => [...[...geo.walls.values()].flatMap((g) => (skip?.has(g.id) ? [] : shutOf(g))), ...(geo.joins || []).flatMap((j) => (j.seal && !(skip?.has(j.a) || skip?.has(j.b)) ? [j.seal] : []))];
// drop repeated points and points on a straight run (a cut can leave both)
export function tidyRing(r) {
  let o = r.filter((q, i) => { const p = r[(i - 1 + r.length) % r.length]; return Math.hypot(q[0] - p[0], q[1] - p[1]) > 1e-6; });
  for (let again = true; again && o.length > 3;) {
    again = false;
    for (let i = 0; i < o.length; i++) {
      const p = o[(i - 1 + o.length) % o.length], q = o[i], n = o[(i + 1) % o.length];
      const c = (q[0] - p[0]) * (n[1] - q[1]) - (q[1] - p[1]) * (n[0] - q[0]), L = Math.hypot(n[0] - p[0], n[1] - p[1]) || 1;
      if (Math.abs(c) / L < 1e-5) { o.splice(i, 1); again = true; break; }
    }
  }
  return o;
}
// While a wall is drawn or pulled the whole floor is solved at every move of the pointer, and all but a few walls ask for the very cuts they asked for the move before.
// What came out is kept beside what went in, number for number, and handed out again as a copy: the answer is the same to the last digit, without the work.
// Two boxes: when the new one is full it becomes the old one, and what nobody asked for since is dropped.
const KEEP = 6000, LONG = 1200; let fresh = new Map(), stale = new Map(), nums = new Float64Array(LONG), bits = new Int32Array(nums.buffer);
const copied = (rings) => rings.map((r) => r.map((p) => [p[0], p[1]]));
function kept(op, a, b, make) {
  let n = 0; nums[n++] = op;
  for (const rings of [a, b]) { nums[n++] = rings.length; for (const r of rings) { if (n + r.length * 2 + 4 > LONG) return make(); nums[n++] = r.length; for (const p of r) { nums[n++] = p[0]; nums[n++] = p[1]; } } }
  let h = 7; for (let i = 0; i < n * 2; i++) h = (Math.imul(h, 31) + bits[i]) | 0;
  let q = fresh.get(h), old = false; if (!q) { q = stale.get(h); old = true; }
  if (q && q.key.length === n) { let i = 0; while (i < n && q.key[i] === nums[i]) i++; if (i === n) { if (old) fresh.set(h, q); return copied(q.out); } }
  const key = nums.slice(0, n), out = make(); if (fresh.size >= KEEP) { stale = fresh; fresh = new Map(); } fresh.set(h, { key, out: copied(out) }); return out;
}
export const difference = (a, b) => (b.length ? kept(1, a, b, () => solve('Difference', a, b)) : a);
export const intersect = (a, b) => kept(2, a, b, () => solve('Intersect', a, b));
const cutFrom = difference;
const norm1 = (rings) => kept(3, rings, [], () => solve('Union', rings, []));   // orient + clean
// An open path thickened by t with square (butt) ends: the wall's raw outline. Built directly, not with a general
// offset: each face point sits on the bisector of the two facets it joins, pushed out by t/2 / cos(half the turn).
// On an arc that is exactly the concentric face (radius R +- t/2), so a curved wall's faces are true curves with
// no steps. A union then cleans the outline (and would remove any loop on a curve tighter than the wall).
export function wallOutline(P, t) {
  const n = P.length, L = [], R = [];
  for (let i = 0; i < n; i++) {
    const dIn = i > 0 ? norm(sub(P[i], P[i - 1])) : null, dOut = i < n - 1 ? norm(sub(P[i + 1], P[i])) : null;
    let v;
    if (!dIn) v = left(dOut); else if (!dOut) v = left(dIn);
    else { const n1 = left(dIn), n2 = left(dOut), m = norm(add(n1, n2)); v = mul(m, 1 / Math.max(0.2, dot(m, n1))); }
    L.push(add(P[i], mul(v, t / 2))); R.push(add(P[i], mul(v, -t / 2)));
  }
  return norm1([[...L, ...R.reverse()]]);
}
function thicken(P, t) { return wallOutline(P, t); }
// the same with ends that reach past each end by half the thickness: the room a wall takes up at a junction
export function thickenSq(P, t) {
  const Q = P.map((q) => q.slice()), n = Q.length;
  Q[0] = add(Q[0], mul(endDir(P, 0), t / 2)); Q[n - 1] = add(Q[n - 1], mul(endDir(P, 1), t / 2));
  return wallOutline(Q, t);
}
// What a join removes from a wall: the part on the far side of the cut line q1-q2 (away from point keep),
// only within r of the junction at p, so a cut can never reach round a curved wall and nick it somewhere else.
function cutAway(q1, q2, keep, p, r) {
  const d = norm(sub(q2, q1)), n0 = left(d), n = dot(sub(keep, q1), n0) >= 0 ? mul(n0, -1) : n0, big = r * 4;
  const a = add(q1, mul(d, -big)), b = add(q1, mul(d, big));
  const far = [[a, b, add(b, mul(n, big)), add(a, mul(n, big))]];
  const box = [[[p[0] - r, p[1] - r], [p[0] + r, p[1] - r], [p[0] + r, p[1] + r], [p[0] - r, p[1] + r]]];
  return intersect(far, box);
}
function lineX(p, d, q, e) { const den = cross(d, e); if (Math.abs(den) < 1e-9) return null; const s = cross(sub(q, p), e) / den; return add(p, mul(d, s)); }
function segX(a, b, c, d) {
  const r = sub(b, a), s = sub(d, c), den = cross(r, s); if (Math.abs(den) < 1e-12) return null;
  const t = cross(sub(c, a), s) / den, u = cross(sub(c, a), r) / den;
  return t > 0 && t < 1 && u > 0 && u < 1 ? { p: add(a, mul(r, t)), t, u } : null;
}

// ---------- the shell as walls ----------
// The four exterior walls of the test shell, centred on its outline (6 in thick, as drawn before), locked.
export function shellWalls(shell) {
  if (shell.open) return [];           // a real site: no shell, only the walls you draw
  const W = shell.w, H = shell.h;
  const mk = (id, x1, y1, x2, y2, side) => ({ id, x1, y1, x2, y2, thick: SHELL_T_IN, height: DEF_H_IN, shell: side });
  return [mk('shell:N', 0, 0, W, 0, 'N'), mk('shell:E', W, 0, W, H, 'E'), mk('shell:S', W, H, 0, H, 'S'), mk('shell:W', 0, H, 0, 0, 'W')];
}

export const boxOf = (P) => { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const [x, y] of P) { if (x < a) a = x; if (x > c) c = x; if (y < b) b = y; if (y > d) d = y; } return [a, b, c, d]; };
const inBox = (p, b, k) => p[0] >= b[0] - k && p[0] <= b[2] + k && p[1] >= b[1] - k && p[1] <= b[3] + k;

// ---------- walls that stand on a roof ----------
// The front and the cheeks of a dormer (dormer.js) are walls like any other, but they stand on a roof and not on the floor: wall.stands = the id of that roof. They bound no room of this
// level, and a wall of the floor that happens to be under them has nothing to do with them.
// floorOf: the same state with only what stands on the floor. The very same object where there is nothing else, so nothing is worked out twice
const floors = new WeakMap();
export function floorOf(s) {
  const W = Object.values(s.walls); if (!W.some((w) => w.stands)) return s; const n = [s.walls, s.wins, s.doors].map((o) => Object.keys(o || {}).join()).join('|'); let r = floors.get(s); if (r && r.n === n && r.W === s.walls) return r.q;
  const on = (L) => Object.fromEntries(Object.entries(L || {}).filter(([, o]) => !s.walls[o.wall]?.stands)); r = { n, W: s.walls, q: { ...s, walls: Object.fromEntries(W.filter((w) => !w.stands).map((w) => [w.id, w])), doors: on(s.doors), wins: on(s.wins) } }; floors.set(s, r); return r.q;
}
// the walls this one can touch: those that stand on the same roof, or those on the floor
export const peers = (s, w) => Object.values(s.walls).filter((o) => (o.stands || null) === (w?.stands || null));

// ---------- solve ----------
// Returns { walls: Map(id -> { w, P, t, h, rings, raw, ends: [junction|null, junction|null], openings }), joins: [...], plan: rings }
export function solveWalls(s, doorGeoms = []) {
  const items = [...shellWalls(s.shell), ...Object.values(s.up ? s.walls : floorOf(s).walls)].map((w, order) => {
    const P = centerline(w);
    return { w, id: w.id, P, t: wallT(w), h: wallH(w), up: pastBy(s, w), shell: !!w.shell, order, ext: [0, 0], cuts: [], ends: [null, null], cutBy: new Set() };
  }).filter((it) => pathLength(it.P) > GEO_EPS);
  for (const it of items) it.box = boxOf(it.P);      // most walls are nowhere near each other: boxes say so cheaply
  const byId = new Map(items.map((it) => [it.id, it]));
  // priority: the shell, then thicker walls, then older walls. The higher one wins any shared area.
  const prio = (it) => (it.shell ? 1e6 : 0) + it.t * 1000 - it.order;
  const joins = [], skin = skinWalls(s);      // skin: the walls that are a shell on its straight side (shellwalls.js)

  // 1. detect: ends that meet ends (nodes), ends that land on a body (T), bodies that cross (X)
  const endsAt = [];
  for (const it of items) for (const e of [0, 1]) {
    const m = joinMode(it.w, e);
    endsAt.push({ it, e, p: e ? it.P[it.P.length - 1] : it.P[0], d: endDir(it.P, e), off: m === 'off', mode: m });
  }
  // which ends lie near a point: they are put in squares as wide as the farthest that is asked for, so only nine squares are looked through, in the order the ends were made
  const wide = Math.max(1, ...items.map((it) => it.t)), squares = new Map(), at = (x, y) => `${x},${y}`;
  endsAt.forEach((b, i) => { b.i = i; const k = at(Math.floor(b.p[0] / wide), Math.floor(b.p[1] / wide)); squares.get(k)?.push(b) ?? squares.set(k, [b]); });
  const endsBy = (p) => { const x = Math.floor(p[0] / wide), y = Math.floor(p[1] / wide), L = []; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) { const q = squares.get(at(x + i, y + j)); if (q) L.push(...q); } return L.sort((a, b) => a.i - b.i); };
  const used = new Set(), nodes = [];
  for (const a of endsAt) {
    if (a.off || used.has(a)) continue;
    const grp = endsBy(a.p).filter((b) => !b.off && b.it !== a.it && dist(a.p, b.p) < JOIN_EPS);
    if (!grp.length) continue;
    const all = [a, ...grp.filter((b) => !used.has(b))]; all.forEach((b) => used.add(b)); nodes.push(all);
  }
  for (const node of nodes) {
    // pick the pair to join end to end: the two ends whose walls run most nearly straight through (or the only two)
    let pair = [node[0], node[1]], best = Infinity;
    for (let i = 0; i < node.length; i++) for (let j = i + 1; j < node.length; j++) { const c = dot(node[i].d, node[j].d); if (c < best) { best = c; pair = [node[i], node[j]]; } }
    resolveEndEnd(pair[0], pair[1], joins);
    for (const o of node) if (!pair.includes(o)) { // the rest tee into the pair
      o.it.ends[o.e] = { kind: 'T', with: [pair[0].it.id, pair[1].it.id] };
      o.it.cutBy.add(pair[0].it.id); o.it.cutBy.add(pair[1].it.id);
      joins.push({ kind: 'T', a: o.it.id, b: pair[0].it.id, at: o.p });
    }
  }
  // two ends of the same thickness that run straight on into each other but overlap a little: one joint half way. (Each used to land on the other's
  // body and be cut back by it, which left a gap between them.)
  for (const a of endsAt) {
    if (a.off || used.has(a) || a.it.shell) continue;
    const b = endsBy(a.p).find((b) => !b.off && !used.has(b) && !b.it.shell && b.it !== a.it && Math.abs(a.it.t - b.it.t) < 1e-6 && dist(a.p, b.p) < a.it.t && dot(a.d, b.d) < -0.98 && dot(sub(b.p, a.p), a.d) < 0 && Math.abs(cross(sub(b.p, a.p), a.d)) < JOIN_EPS);
    if (b) { used.add(a); used.add(b); resolveEndEnd(a, b, joins); }
  }
  for (const a of endsAt) {
    if (a.off || used.has(a)) continue;
    // T: this end lands on (or within JOIN_EPS short of) another wall's reference path, away from its ends
    let hit = null;
    for (const h of items) {
      if (h === a.it || !inBox(a.p, h.box, h.t / 2 + JOIN_EPS)) continue;
      const c = closest(h.P, a.p);
      // allow ends drawn anywhere inside the host's thickness (they are pulled to its centreline)
      if (c.d > h.t / 2 + JOIN_EPS) continue;
      const nearEnd = (dist(c.q, h.P[0]) < JOIN_EPS && joinMode(h.w, 0) !== 'off') || (dist(c.q, h.P[h.P.length - 1]) < JOIN_EPS && joinMode(h.w, 1) !== 'off');
      if (nearEnd && c.d < JOIN_EPS) continue;
      if (!hit || c.d < hit.c.d) hit = { h, c };
    }
    if (!hit) continue;
    const { h, c } = hit;
    // run the end along its own direction to the host's centreline, so no gap is left before the host's face
    const a0 = h.P[c.seg], b0 = h.P[c.seg + 1], x = lineX(a.p, a.d, a0, sub(b0, a0));
    if (x) { const s = dot(sub(x, a.p), a.d); if (Math.abs(s) <= h.t / 2 + JOIN_EPS) a.it.ext[a.e] = Math.max(a.it.ext[a.e], s); }
    a.it.cutBy.add(h.id); a.it.ends[a.e] = { kind: 'T', with: [h.id] };
    joins.push({ kind: 'T', a: a.it.id, b: h.id, at: c.q });
  }
  // X: two reference paths that cross away from both walls' ends
  for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
    const A = items[i], B = items[j]; if (A.box[0] > B.box[2] || B.box[0] > A.box[2] || A.box[1] > B.box[3] || B.box[1] > A.box[3]) continue;
    for (let p = 1; p < A.P.length; p++) for (let q = 1; q < B.P.length; q++) {
      const x = segX(A.P[p - 1], A.P[p], B.P[q - 1], B.P[q]); if (!x) continue;
      const nearEnds = [A.P[0], A.P[A.P.length - 1], B.P[0], B.P[B.P.length - 1]].some((e) => dist(e, x.p) < Math.max(A.t, B.t));
      if (nearEnds) continue;
      const [win, lose] = prio(A) >= prio(B) ? [A, B] : [B, A];
      lose.cutBy.add(win.id); joins.push({ kind: 'X', a: lose.id, b: win.id, at: x.p });
    }
  }

  function resolveEndEnd(a, b, out) {
    const A = a.it, B = b.it, p = mul(add(a.p, b.p), 0.5), c = dot(a.d, b.d);
    if (c < -Math.cos(3 * Math.PI / 180)) { // straight on: both stop on the line square to the wall at the shared point
      const r = (A.t + B.t) * 2;
      // one line for both, half way between their directions, each reaching just as far as that line asks. (Each used to stop square to its own direction: a curve that
      // starts a twentieth of a degree off the wall it runs on from left a slit a hundredth of an inch wide, open at the face, half the wall deep.)
      const m = norm(sub(a.d, b.d)), far = Math.max(A.t, B.t) / 2 * Math.abs(cross(m, a.d)) / Math.max(0.5, Math.abs(dot(m, a.d)));
      if (far > 1e-9) for (const x of [a, b]) x.it.ext[x.e] = Math.max(x.it.ext[x.e], far + 1e-3);
      for (const x of [a, b]) x.it.cuts.push(cutAway(p, add(p, left(m)), sub(p, x.d), p, r));
      A.ends[a.e] = { kind: 'I', with: [B.id] }; B.ends[b.e] = { kind: 'I', with: [A.id] };
      // seal: a sliver across the joint, so an outline made of the pieces (the floor's) closes there (wound like the walls' rings)
      const k = mul(left(a.d), Math.min(A.t, B.t) / 2), l = mul(a.d, 0.005);
      out.push({ kind: 'I', on: true, a: A.id, b: B.id, at: p, seal: [sub(add(p, k), l), sub(sub(p, k), l), add(sub(p, k), l), add(add(p, k), l)] }); return;
    }
    if (c > Math.cos(3 * Math.PI / 180)) { // one wall drawn on top of another: there is no corner, the stronger one keeps the shared area
      const [run, stop] = prio(A) >= prio(B) ? [a, b] : [b, a]; stop.it.cutBy.add(run.it.id);
      run.it.ends[run.e] = { kind: 'I', with: [stop.it.id] }; stop.it.ends[stop.e] = { kind: 'I', with: [run.it.id] };
      out.push({ kind: 'I', a: A.id, b: B.id, at: p }); return;
    }
    const tA = A.t, tB = B.t, nA = left(a.d), nB = left(b.d);
    // mitre: the faces of A meet the matching faces of B; the cut runs corner to corner
    const q1 = lineX(add(p, mul(nA, tA / 2)), a.d, sub(p, mul(nB, tB / 2)), b.d);
    const q2 = lineX(sub(p, mul(nA, tA / 2)), a.d, add(p, mul(nB, tB / 2)), b.d);
    const sharp = Math.acos(Math.max(-1, Math.min(1, c))) < 20 * Math.PI / 180;   // walls folding back on each other
    let mode = a.mode === 'butt' ? 'butt-a' : b.mode === 'butt' ? 'butt-b' : a.mode === 'miter' || b.mode === 'miter' ? 'miter' : skin.has(A.id) !== skin.has(B.id) ? (skin.has(A.id) ? 'butt-b' : 'butt-a') : 'auto';
    if (mode === 'auto') mode = sharp || !q1 || !q2 ? 'butt' : 'miter';
    if (mode === 'miter' && (!q1 || !q2 || sharp)) mode = 'butt';
    if (mode === 'miter') {
      const reach = Math.max(dot(sub(q1, p), a.d), dot(sub(q2, p), a.d), 0) + GEO_EPS, reachB = Math.max(dot(sub(q1, p), b.d), dot(sub(q2, p), b.d), 0) + GEO_EPS;
      A.ext[a.e] = Math.max(A.ext[a.e], reach); B.ext[b.e] = Math.max(B.ext[b.e], reachB);
      const r = Math.max(dist(p, q1), dist(p, q2)) + (tA + tB) * 2;
      A.cuts.push(cutAway(q1, q2, sub(p, mul(a.d, r)), p, r)); B.cuts.push(cutAway(q1, q2, sub(p, mul(b.d, r)), p, r));
      A.ends[a.e] = { kind: 'L', mode: 'miter', with: [B.id] }; B.ends[b.e] = { kind: 'L', mode: 'miter', with: [A.id] };
      out.push({ kind: 'L', mode: 'miter', a: A.id, b: B.id, at: p }); return;
    }
    // butt: one wall runs through to the other's outside face, the other stops against it.
    // Which one runs through: the end set to "butt" stops; otherwise the higher-priority wall runs through.
    let [run, stop] = mode === 'butt-a' ? [b, a] : mode === 'butt-b' ? [a, b] : prio(A) >= prio(B) ? [a, b] : [b, a];
    const R = run.it, S = stop.it, nS = left(stop.d);
    // the outside face of the stopping wall: the face line on the side the running wall comes from
    const side = dot(mul(run.d, -1), nS) >= 0 ? -1 : 1;
    const face0 = add(p, mul(nS, side * S.t / 2));
    R.ext[run.e] = Math.max(R.ext[run.e], (S.t + R.t) * 4);
    const r = R.ext[run.e] + (S.t + R.t) * 2;
    R.cuts.push(cutAway(face0, add(face0, stop.d), sub(p, mul(run.d, r)), p, r));
    S.cutBy.add(R.id);
    R.ends[run.e] = { kind: 'L', mode: 'butt', runs: true, with: [S.id] }; S.ends[stop.e] = { kind: 'L', mode: 'butt', runs: false, with: [R.id] };
    out.push({ kind: 'L', mode: 'butt', a: S.id, b: R.id, at: p });
  }

  // Every area two walls share goes to exactly one of them. A join can ask for more than that: two ends that each land in the other's body (a wall run
  // into a thick column, a corner drawn a little past) are each told to stop at the other, and three walls can pass one spot round in a ring.
  // The area was then cut out of all of them and nothing was left there. So where two walls each give way, the stronger keeps it; where three do so in a
  // ring over one spot, the strongest of them keeps it and the other two stay as they were. Nobody is then left out: with one winner per pair and no ring, one wall wins every spot.
  function settle() {
    for (const it of items) for (const id of [...it.cutBy]) { const o = byId.get(id); if (o.cutBy.has(it.id)) (prio(it) > prio(o) ? it : o).cutBy.delete(prio(it) > prio(o) ? o.id : it.id); }
    for (let again = true; again;) {
      again = false;
      for (const a of items) for (const i of a.cutBy) for (const k of byId.get(i).cutBy) {
        const b = byId.get(i), c = byId.get(k); if (!c.cutBy.has(a.id) || !near(a, b) || !near(b, c) || !near(c, a)) continue;
        const ab = intersect(a.primary, b.primary); if (!ab.length || !intersect(ab, c.primary).length) continue;
        const [x, y] = [[a, b], [b, c], [c, a]].sort((p, q) => prio(q[0]) - prio(p[0]))[0]; x.cutBy.delete(y.id); y.cutBy.add(x.id); again = true;
      }
    }
  }

  // 2. resolve: each wall's primary shape = its path, ends extended as the joins asked, cut by its mitre/butt lines
  for (const it of items) {
    const P = it.P.map((q) => q.slice()), n = P.length;
    if (it.ext[0]) P[0] = add(P[0], mul(endDir(it.P, 0), it.ext[0]));
    if (it.ext[1]) P[n - 1] = add(P[n - 1], mul(endDir(it.P, 1), it.ext[1]));
    let g = thicken(P, it.t);
    if (it.cuts.length) g = difference(g, it.cuts.flat());
    it.primary = it.whole = g;      // whole: before any opening is cut
  }
  // 3. openings come out of their host first (doors and the entry cut their wall; windows cut the shell), so a door
  //    that sits right at a junction never leaves a notch in the joined wall's corner
  const opens = [];
  for (const d of doorGeoms) if (d.valid && d.kind !== 'solid' && d.kind !== 'niche') opens.push({ of: d, host: d.entry ? 'shell:' + s.shell.entry.side : d.wall, kind: d.kind || (d.entry ? 'entry' : 'door'), id: d.id, cut: d.cut || null, v: d.v, c: d.c, lo: d.lo, hi: d.hi, panes: d.panes, sill: d.sill, head: d.head, glaze: d.glaze, mullions: d.mullions, mullT: d.mullT, mullW: d.mullW, transoms: d.transoms, infill: d.infill, low: d.low, virtual: d.virtual, ...(d.up ? { up: d.up, garage: d } : {}), ...(d.shape ? { shape: d.shape, s0: d.s0, width: d.width } : {}), ...(d.fill ? { fill: d.fill } : {}), ...(d.door ? { door: d.door } : {}), ...(d.form ? { form: d.form, jamb: d.jamb, bars: d.bars, s0: d.s0, width: d.width } : {}), ...(d.kind !== 'window' && !d.inside && (d.hingeP || d.lift) ? { leaf: { hingeP: d.hingeP, otherP: d.otherP, tip: d.tip, twin: d.twin, lift: d.lift, P: d.P, glazed: d.glazed, look: d.look, bare: d.bare, head: d.head, make: d.make, how: d.how, top: d.top, ...(d.shape ? { shape: d.shape } : {}) } } : {}), also: d.also?.map((x) => x.id) || [], ...(!d.kind || d.kind === 'door' ? { hung: { far: !!d.hinge, side: (d.swing ?? 1) >= 0 ? 1 : -1, glass: !!(s.doors[d.id]?.glass) } } : {}) });
  for (const wn of s.shell.windows) {
    const W = s.shell.w, H = s.shell.h, c = { N: 0, S: H, W: 0, E: W }[wn.side], v = wn.side === 'W' || wn.side === 'E';
    opens.push({ host: 'shell:' + wn.side, kind: 'window', v, c, lo: wn.a, hi: wn.b, panes: [v ? [[c, wn.a], [c, wn.b]] : [[wn.a, c], [wn.b, c]]] });
  }
  for (const it of items) it.openings = [];
  for (const o of opens) {
    const it = byId.get(o.host); if (!it) continue;
    const k = it.t * 2, R = o.cut || (o.v ? [[o.c - k, o.lo], [o.c + k, o.lo], [o.c + k, o.hi], [o.c - k, o.hi]] : [[o.lo, o.c - k], [o.hi, o.c - k], [o.hi, o.c + k], [o.lo, o.c + k]]);
    // an opening stops at the faces of the walls that meet its host: a door can't sit inside the wall it abuts
    // (a wall that only runs on from its host's end is met at the shared point: nothing is kept back, so glass passes from one to the other)
    const met = joins.filter((j) => j.a === it.id || j.b === it.id).map((j) => [byId.get(j.a === it.id ? j.b : j.a), j.on]).filter(([m]) => m && !o.also?.includes(m.id));
    // A wall that ends in the host is taken a half thickness past its end, so that it reaches the host's far face. One that lies in line with the host
    // (a column drawn on it) has nothing to reach: past its end is only more host, so it counts as it stands and no further.
    const inLine = (m) => it.P.length === 2 && m.P.length === 2 && Math.abs(cross(endDir(m.P, 1), endDir(it.P, 1))) < 0.05;
    const cut = met.length ? difference([R], met.flatMap(([m, on]) => (on ? thicken(m.P, m.t) : inLine(m) ? m.whole : thickenSq(m.P, m.t)))) : [R];
    const rings = intersect(it.primary, cut);
    // the glass (3D): a thin pane along each glazing line, inside the opening
    const glass = o.kind === 'window' && o.panes ? intersect(union(o.panes.map((pn) => wallOutline(pn, Math.min(it.t * 0.3, o.virtual || !(o.sill > 1) || o.of?.from ? 0.25 : 0.5 / 6))).flat()), cut) : null;
    it.openings.push({ ...o, rings, glass });
    if (o.jamb) it.jambs = [...(it.jambs || []), ...(met.length ? intersect(o.jamb, cut) : o.jamb)];      // the wall that stands within a splayed opening, as the plan cuts it
    it.primary = difference(it.primary, cut);
    for (const b of o.also || []) { const h = byId.get(b); if (h) h.primary = difference(h.primary, cut); }      // and out of any wall hidden inside the host
  }
  // 4. no shared area: a wall gives up what a wall it joins into (or a stronger wall it overlaps) holds.
  //    Every cut comes from a primary shape and "who wins" follows one order, so no area is ever left to nobody.
  const bb = (rings) => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const r of rings) for (const [x, y] of r) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); } return [x0, y0, x1, y1]; };
  for (const it of items) it.bb = bb(it.primary);
  const near = (a, b) => a.bb[0] < b.bb[2] && b.bb[0] < a.bb[2] && a.bb[1] < b.bb[3] && b.bb[1] < a.bb[3];
  for (const it of items) for (const o of items) {
    if (!near(it, o) || o === it || it.cutBy.has(o.id) || o.cutBy.has(it.id)) continue;
    if (prio(o) > prio(it) && intersect(it.primary, o.primary).length) it.cutBy.add(o.id);
  }
  settle();
  for (const it of items) {
    const clips = [...it.cutBy].flatMap((id) => byId.get(id)?.primary || []);
    it.solid = clips.length ? cutFrom(it.primary, clips) : norm1(it.primary);
  }
  weld(items);
  // what fills an opening above a door or around a window (3D): the host's share of it, never another wall's
  const nearBox = (rings, x) => { const b = bb(rings); return b[0] < x.bb[2] && x.bb[0] < b[2] && b[1] < x.bb[3] && x.bb[1] < b[3]; };
  for (const it of items) for (const o of it.openings) {
    const others = items.filter((x) => x !== it && nearBox(o.rings, x)).flatMap((x) => x.solid);
    if (others.length) o.rings = difference(o.rings, others);
  }
  const walls = new Map(items.map((it) => [it.id, { w: it.w, id: it.id, P: it.P, t: it.t, h: it.h, up: it.up, shell: it.shell, rings: it.solid, primary: it.primary, whole: it.whole, ends: it.ends, openings: it.openings, ...(it.jambs ? { jambs: it.jambs } : {}), off: [joinMode(it.w, 0) === 'off', joinMode(it.w, 1) === 'off'] }]));
  // the plan's poché: walls that join are one continuous solid on paper (no line between them).
  // A wall with an end set to "off" is kept apart, so its seam stays visible.
  const joined = [...walls.values()].filter((x) => !x.off[0] && !x.off[1]);
  const bare = union(joined.flatMap((x) => x.rings)), jambs = items.flatMap((it) => it.jambs || []);
  return { roofs: Object.values(s.roofs || {}).filter((r) => !r.hide), walls, joins, plan: jambs.length ? union([...joined.flatMap((x) => x.rings), ...jambs.map((r) => (ringArea(r) < 0 ? [...r].reverse() : r))]) : bare, bare, solids: doorGeoms.filter((d) => d.kind === 'solid'), niches: doorGeoms.filter((d) => d.kind === 'niche' && d.valid), apart: [...walls.values()].filter((x) => x.off[0] || x.off[1]) };
}

// Each wall is cut on its own, so at an angle two neighbours can land a rounding step (1e-4 cell) apart along the
// face they share. Weld them: a corner within WELD of another wall's corner becomes that exact point, and a corner
// lying on another wall's edge is inserted into that edge, so joined walls share their boundary point for point.
const WELD = 5e-4;
function weld(items) {
  const rings = items.flatMap((it) => it.solid.map((r) => ({ it, r })));
  // corners onto corners
  for (const R of rings) R.box = boxOf(R.r);
  // the rings that lie against this one (a little wider than any corner is moved): the only ones it can share a corner with
  const by = (A) => rings.filter((B) => B.it !== A.it && A.box[0] <= B.box[2] + 0.05 && B.box[0] <= A.box[2] + 0.05 && A.box[1] <= B.box[3] + 0.05 && B.box[1] <= A.box[3] + 0.05);
  rings.forEach((R, i) => { R.i = i; R.by = by(R); });
  for (let i = 0; i < rings.length; i++) for (const a of rings[i].r) for (const B of rings[i].by) {
    if (B.i <= i || !inBox(a, B.box, 0.01)) continue;
    for (const b of B.r) if (Math.abs(a[0] - b[0]) < WELD && Math.abs(a[1] - b[1]) < WELD) { b[0] = a[0]; b[1] = a[1]; }
  }
  // corners onto edges (T-points): split the edge at the corner
  for (const A of rings) for (const B of A.by) {
    for (const p of A.r) if (inBox(p, B.box, 0.01)) for (let k = 0; k < B.r.length; k++) {
      const a = B.r[k], b = B.r[(k + 1) % B.r.length], ab = sub(b, a), L2 = dot(ab, ab); if (L2 < 1e-12) continue;
      const t = dot(sub(p, a), ab) / L2; if (t <= 1e-6 || t >= 1 - 1e-6) continue;
      const q = add(a, mul(ab, t)); if (dist(p, q) >= WELD) continue;
      p[0] = q[0]; p[1] = q[1]; B.r.splice(k + 1, 0, [q[0], q[1]]); break;
    }
  }
}

// ---------- connectivity when a wall changes ----------
// Before a wall moves, find what is attached to it: other walls' ends sitting on its ends (L) or on its body (T).
export function attachments(s, id) {
  const w = s.walls[id]; if (!w) return [];
  const P = centerline(w), out = [];
  const others = peers(s, w);
  for (const o of others) {
    if (o.id === id) continue;
    for (const e of [0, 1]) {
      if (joinMode(o, e) === 'off') continue;
      const p = e ? [o.x2, o.y2] : [o.x1, o.y1];
      for (const we of [0, 1]) if (joinMode(w, we) !== 'off' && dist(p, we ? P[P.length - 1] : P[0]) < JOIN_EPS) { out.push({ o: o.id, e, kind: 'end', we }); break; }
      if (out.some((a) => a.o === o.id && a.e === e)) continue;
      const c = closest(P, p);
      if (c.d <= wallT(w) / 2 + JOIN_EPS) out.push({ o: o.id, e, kind: 'body', u: c.u, off: sub(p, c.q) });
    }
  }
  return out;
}
// After it moved: ends on its ends follow them; ends on its body slide along their own wall to meet it again
// (as an architect's tool stretches a partition when the wall it tees into moves). Doors and windows keep their
// place in the room (model.js pins them before the move and finds them again after).
const tidyCoord = (v) => (Math.abs(v - Math.round(v)) < 1e-6 ? Math.round(v) : v);
// line: the wall moved square to itself. At a corner where another wall goes on in one line with it and a third one crosses, the one in line stays where it is and the crossing one still reaches it: the moved wall
// steps out of the line. Without a wall across, nothing would close the step, and the one in line is stretched as before
export function carry(s, id, att, { keepParallel = false, along = false, line = false } = {}) {
  const w = s.walls[id]; if (!w) return;
  const P = centerline(w);
  // along: a wall lying in this one (a column or a thicker piece drawn on its line) goes with it, whole. Sliding its two
  // ends one by one would bring them to the same point and the wall would be lost.
  if (along && P.length === 2) for (const a of att) {
    const b = a.kind === 'body' && a.e === 0 && att.find((x) => x.o === a.o && x.e === 1 && x.kind === 'body'), o = b && s.walls[a.o]; if (!o) continue;
    for (const x of [a, b]) { const q = add(pointAt(P, x.u), x.off); if (x.e) [o.x2, o.y2] = q.map(tidyCoord); else [o.x1, o.y1] = q.map(tidyCoord); }
    att = att.filter((x) => x !== a && x !== b);
  }
  const way = (o) => norm([o.x2 - o.x1, o.y2 - o.y1]), runs = (a) => { const o = s.walls[a.o]; return !!o && !o.bulge && !o.via?.length && Math.abs(cross(way(o), way(w))) < 1e-6; }, step = line && P.length === 2 ? [0, 1].map((we) => { const L = att.filter((a) => a.kind === 'end' && a.we === we && s.walls[a.o]); return L.some(runs) && L.some((a) => !runs(a)); }) : [];
  for (const a of att) {
    const o = s.walls[a.o]; if (!o) continue;
    const kx = a.e ? 'x2' : 'x1', ky = a.e ? 'y2' : 'y1', fx = a.e ? 'x1' : 'x2', fy = a.e ? 'y1' : 'y2';
    let np;
    if (a.kind === 'end') {
      const target = a.we ? P[P.length - 1] : P[0];
      const od = norm([o[kx] - o[fx], o[ky] - o[fy]]), wd = norm(sub(P[P.length - 1], P[0]));
      if (keepParallel && Math.abs(cross(od, wd)) < 1e-6) continue;   // a wall running straight on from a slid wall stays put
      if (step[a.we]) { if (runs(a)) continue; const f = [o[fx], o[fy]], was = [o[kx], o[ky]]; if (dot(sub(target, f), sub(was, f)) > 0 && dist(target, f) < dist(was, f)) continue; }
      np = target;
    } else if (along >= 2 && (o.bulge || o.via?.length)) {      // a curve has no straight line to slide along: its end stays level with where it was
      np = add(closest(P, sub([o[kx], o[ky]], a.off)).q, a.off);
    } else {
      const from = [o[fx], o[fy]], d = norm(sub([o[kx], o[ky]], from));
      let best = null;
      for (let k = 1; k < P.length; k++) { const x = lineX(from, d, P[k - 1], sub(P[k], P[k - 1])); if (!x) continue; const c = closest([P[k - 1], P[k]], x); if (c.d < 1e-6 && (!best || dist(x, [o[kx], o[ky]]) < dist(best, [o[kx], o[ky]]))) best = x; }
      np = best || pointAt(P, a.u);
    }
    o[kx] = tidyCoord(np[0]); o[ky] = tidyCoord(np[1]);
  }
}
