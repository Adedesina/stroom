// infer.js: the geometric inference engine (2026-12-17).
//
// One function, infer(p, ctx), answers "where does this pointer position really mean?" for every tool that places
// a point: drawing walls and arcs, moving a wall end, placing by number. It ranks candidates in a fixed order and
// returns the winner, what it is, and the temporary guides to draw.
//
// Order (first that is within its screen tolerance wins; ties go to the nearer on screen):
//   1. points: wall ends, midpoints, intersections of wall paths, arc centres, acquired points
//   2. tracking: a drawing direction crossing an alignment guide (exact, both inferences hold)
//   3. a wall reached along a drawing direction, or the foot of the perpendicular to it
//   4. a drawing direction: parallel or perpendicular to any straight wall, horizontal, vertical, then 15 degree steps;
//      on it, the length snaps to the previous segment's (equal length) or to whole grid steps
//   5. one alignment guide (horizontal or vertical through an acquired point)
//   6. the nearest point on a wall
//   7. fallback: the nearest 15 degree direction with a rounded length (drawing), or the grid (not drawing)
// Tolerances are screen pixels (the same feel at every zoom, larger for touch); geometry tolerances stay in cells.
// ctx.free (Alt held) switches every inference off: the point is exactly where the pointer is.
// ctx.lock fixes the drawing direction (Shift): every candidate is projected onto that line.
import { centerline, closest, dist, arcInfo, pointAt, CELL_IN } from './walls.js';

export const TOL = { point: 10, guide: 8, wall: 9 };
const KIND = { end: 'Endpoint', mid: 'Midpoint', cross: 'Intersection', center: 'Centre', ref: 'Point', track: 'Aligned', on: 'On wall', perp: 'Perpendicular', parallel: 'Parallel', axis: '', angle: '', equal: 'Equal length', grid: '', free: 'Snapping off', locked: 'Locked' };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]], dot = (a, b) => a[0] * b[0] + a[1] * b[1], cross = (a, b) => a[0] * b[1] - a[1] * b[0];
const unit = (v) => { const l = Math.hypot(v[0], v[1]) || 1; return [v[0] / l, v[1] / l]; };
const tidy = (v) => (Math.abs(v - Math.round(v)) < 1e-6 ? Math.round(v) : Math.round(v * 1e6) / 1e6);

// ---------- candidates from the drawing (cached per solved geometry) ----------
const cache = new WeakMap();
function pointsOf(geo, walls) {
  let c = cache.get(geo); if (c) return c;
  const list = [...geo.values()], pts = [], segs = [];
  for (const g of list) {
    const P = g.P, w = walls[g.id];
    pts.push({ p: P[0], kind: 'end', id: g.id }, { p: P[P.length - 1], kind: 'end', id: g.id }, { p: pointAt(P, 0.5), kind: 'mid', id: g.id });
    const A = w && arcInfo(w); if (A) pts.push({ p: A.ctr, kind: 'center', id: g.id });
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const q of P) { x0 = Math.min(x0, q[0]); y0 = Math.min(y0, q[1]); x1 = Math.max(x1, q[0]); y1 = Math.max(y1, q[1]); }
    segs.push({ g, box: [x0, y0, x1, y1] });
  }
  // where two wall paths cross (not where they merely meet end to end: those are endpoints already)
  for (let i = 0; i < segs.length; i++) for (let j = i + 1; j < segs.length; j++) {
    const a = segs[i], b = segs[j];
    if (a.box[0] > b.box[2] || b.box[0] > a.box[2] || a.box[1] > b.box[3] || b.box[1] > a.box[3]) continue;
    const P = a.g.P, Q = b.g.P;
    for (let m = 1; m < P.length; m++) for (let n = 1; n < Q.length; n++) {
      const x = segX(P[m - 1], P[m], Q[n - 1], Q[n]); if (!x) continue;
      if ([P[0], P[P.length - 1], Q[0], Q[Q.length - 1]].some((e) => dist(e, x) < 1e-6)) continue;
      pts.push({ p: x, kind: 'cross', id: a.g.id });
    }
  }
  // the directions of straight walls, for parallel and perpendicular
  const dirs = [];
  for (const g of list) if (g.P.length === 2 && dist(g.P[0], g.P[1]) > 1e-6) dirs.push({ d: unit(sub(g.P[1], g.P[0])), id: g.id });
  c = { pts, dirs, list }; cache.set(geo, c); return c;
}
function segX(a, b, c, d) {
  const r = sub(b, a), s = sub(d, c), den = cross(r, s); if (Math.abs(den) < 1e-12) return null;
  const t = cross(sub(c, a), s) / den, u = cross(sub(c, a), r) / den;
  if (t < -1e-9 || t > 1 + 1e-9 || u < -1e-9 || u > 1 + 1e-9) return null;
  return [a[0] + r[0] * t, a[1] + r[1] * t];
}
// ray from o along d meets the polyline P: the hit nearest to the pointer's distance along the ray
function rayHits(o, d, P) {
  const out = [];
  for (let k = 1; k < P.length; k++) {
    const s = sub(P[k], P[k - 1]), den = cross(d, s); if (Math.abs(den) < 1e-12) continue;
    const t = cross(sub(P[k - 1], o), s) / den, u = cross(sub(P[k - 1], o), d) / den;
    if (t > 1e-6 && u >= -1e-9 && u <= 1 + 1e-9) out.push(t);
  }
  return out;
}

// ---------- the engine ----------
// p: {x, y} in cells. ctx: { geo (Map of solved walls with .P), walls (state.walls), scale (px per cell), from ([x,y]
// or null), refs ([[x,y]] acquired points), lastLen (cells), skip (wall id to ignore), skipPt ([x,y] to ignore),
// free, lock ({ d: unit direction }), touch, angles (default 15 degree steps) }
export function infer(p, ctx) {
  const q = [p.x, p.y], k = 1 / ctx.scale * (ctx.touch ? 1.8 : 1);
  const tolP = TOL.point * k, tolG = TOL.guide * k, tolW = TOL.wall * k;
  const from = ctx.from || null;
  if (ctx.free) return out(q, 'free', from, []);
  const { pts, dirs, list } = pointsOf(ctx.geo, ctx.walls);
  const usable = (c) => c.id !== ctx.skip && !(ctx.skipPt && dist(c.p, ctx.skipPt) < 1e-6) && !(from && dist(c.p, from) < 1e-6);
  const refs = (ctx.refs || []).filter((r) => !(from && dist(r, from) < 1e-6) && !(ctx.skipPt && dist(r, ctx.skipPt) < 1e-6));
  const walls = list.filter((g) => g.id !== ctx.skip);

  // a locked direction: every answer lies on the line from 'from' along it
  if (ctx.lock && from) {
    const d = ctx.lock.d, onLine = (x) => { const t = Math.max(0, dot(sub(x, from), d)); return [from[0] + d[0] * t, from[1] + d[1] * t]; };
    const guide = [{ a: from, b: onLine(q), kind: 'lock' }];
    let best = null;
    for (const c of [...pts.filter(usable), ...refs.map((r) => ({ p: r, kind: 'ref' }))]) { const dd = dist(c.p, q); if (dd < tolP && (!best || dd < best.dd)) best = { ...c, dd }; }
    if (best) { const x = onLine(best.p); return out(x, best.kind, from, [...guide, { a: best.p, b: x, kind: 'align' }], { locked: true, d }); }
    for (const g of walls) for (const t of rayHits(from, d, g.P)) { const x = [from[0] + d[0] * t, from[1] + d[1] * t]; if (dist(x, q) < tolW) return out(x, 'on', from, guide, { locked: true, d }); }
    return out(lenRound(from, d, dot(sub(q, from), d), ctx, tolG), 'locked', from, guide, { locked: true, d, equal: equalHit(dot(sub(q, from), d), ctx, tolG) });
  }

  // 1. points
  let best = null;
  for (const c of pts) { if (!usable(c)) continue; const dd = dist(c.p, q); if (dd < tolP && (!best || dd < best.dd || (Math.abs(dd - best.dd) < 1e-9 && rank(c.kind) < rank(best.kind)))) best = { ...c, dd }; }
  for (const r of refs) { const dd = dist(r, q); if (dd < tolP && (!best || dd < best.dd - 1e-9)) best = { p: r, kind: 'ref', dd }; }
  if (best) return out(best.p, best.kind, from, from ? [{ a: from, b: best.p, kind: 'dir' }] : []);

  // alignment guides through acquired points (horizontal and vertical)
  const aligns = [];
  for (const r of refs) { aligns.push({ r, n: [0, 1], c: r[1] }, { r, n: [1, 0], c: r[0] }); }   // n: the axis the guide fixes (y = c or x = c)
  const alignDist = (x, a) => Math.abs(dot(x, a.n) - a.c);

  if (from) {
    // directions: parallel / perpendicular to straight walls, axes, then 15 degree steps
    const cand = [];
    for (const w of dirs) { if (w.id === ctx.skip) continue; for (const [d, kind] of [[w.d, 'parallel'], [[-w.d[1], w.d[0]], 'perp']]) for (const s of [1, -1]) cand.push({ d: [d[0] * s, d[1] * s], kind, id: w.id }); }
    const step = (ctx.angles || 15) * Math.PI / 180;
    const z = (v) => (Math.abs(v) < 1e-12 ? 0 : v);    // exact unit vectors (0 where cos or sin is 0)
    for (let i = 0; i * step < 2 * Math.PI - 1e-9; i++) { const a = i * step, d = [z(Math.cos(a)), z(Math.sin(a))]; cand.push({ d, kind: Math.abs(Math.sin(2 * a)) < 1e-9 ? 'axis' : 'angle' }); }
    const v = sub(q, from), L = Math.hypot(v[0], v[1]);
    const near = [];
    for (const c of cand) {
      const t = dot(v, c.d); if (t <= 0) continue;
      const off = Math.abs(cross(c.d, v)); if (off < tolG) near.push({ ...c, t, off });
    }
    // axis and 15 degree lines that coincide with a wall's parallel or perpendicular take the wall's name (more meaning)
    // (lines within a hair of each other are the same line: the one with more meaning wins)
    near.sort((a, b) => a.off - b.off || rank(a.kind) - rank(b.kind));
    const dirBest = near[0] && near.filter((c) => c.off - near[0].off < 1e-5 && dot(c.d, near[0].d) > 1 - 1e-8).sort((a, b) => rank(a.kind) - rank(b.kind))[0];

    // 2. tracking: a direction crossing an alignment guide
    let tb = null;
    for (const c of near) for (const a of aligns) {
      const den = dot(c.d, a.n); if (Math.abs(den) < 1e-9) continue;
      const t = (a.c - dot(from, a.n)) / den; if (t <= 1e-6) continue;
      const x = [from[0] + c.d[0] * t, from[1] + c.d[1] * t], dd = dist(x, q);
      if (dd < tolP && (!tb || dd < tb.dd - 1e-9 || (Math.abs(dd - tb.dd) < 1e-9 && rank(c.kind) < rank(tb.c.kind)))) tb = { x, dd, c, a };
    }
    if (tb) return out(tb.x, 'track', from, [{ a: from, b: tb.x, kind: 'dir' }, { a: tb.a.r, b: tb.x, kind: 'align' }], { d: tb.c.d, dirKind: tb.c.kind });

    // 3. a wall reached along a direction, or the foot of the perpendicular to a straight wall
    let wb = null;
    for (const g of walls) {
      const c = closest(g.P, q); if (c.d >= tolW) continue;
      if (dirBest) for (const t of rayHits(from, dirBest.d, g.P)) { const x = [from[0] + dirBest.d[0] * t, from[1] + dirBest.d[1] * t], dd = dist(x, q); if (dd < tolW && (!wb || dd < wb.dd)) wb = { x, dd, kind: 'on', dir: dirBest }; }
      if (g.P.length === 2) {
        const a = g.P[0], ab = sub(g.P[1], a), L2 = dot(ab, ab), t = dot(sub(from, a), ab) / L2, foot = [a[0] + ab[0] * t, a[1] + ab[1] * t], dd = dist(foot, q);
        if (t > 0 && t < 1 && dd < tolW && dist(foot, from) > 1e-6 && (!wb || dd < wb.dd - 1e-9)) wb = { x: foot, dd, kind: 'perp' };
      }
    }
    if (wb) return out(wb.x, wb.kind, from, [{ a: from, b: wb.x, kind: 'dir' }], wb.dir ? { d: wb.dir.d, dirKind: wb.dir.kind } : {});

    // 4. a direction, with equal length or a whole grid length
    if (dirBest) {
      const eq = equalHit(dirBest.t, ctx, tolG);
      const x = eq != null ? [from[0] + dirBest.d[0] * eq, from[1] + dirBest.d[1] * eq] : lenRound(from, dirBest.d, dirBest.t, ctx, tolG);
      return out(x, eq != null ? 'equal' : 'dir', from, [{ a: from, b: x, kind: 'dir', ext: true }], { d: dirBest.d, dirKind: dirBest.kind });
    }
    // 5. one alignment guide, the length free
    const al = aligns.map((a) => ({ a, dd: alignDist(q, a) })).filter((x) => x.dd < tolG).sort((x, y) => x.dd - y.dd)[0];
    if (al) { const x = al.a.n[0] ? [al.a.c, tidy(q[1])] : [tidy(q[0]), al.a.c]; return out(x, 'track', from, [{ a: al.a.r, b: x, kind: 'align' }, { a: from, b: x, kind: 'dir' }]); }
    // 6. on a wall
    const ow = nearestOn(walls, q, tolW); if (ow) return out(ow, 'on', from, [{ a: from, b: ow, kind: 'dir' }]);
    // 7. fallback: the nearest 15 degree direction, the length rounded (half a grid step off the axes)
    const a = Math.round(Math.atan2(v[1], v[0]) / step) * step, d = [z(Math.cos(a)), z(Math.sin(a))], sq = Math.abs(Math.sin(2 * a)) < 1e-9;
    const Ls = sq ? Math.round(L) : Math.round(L * 2) / 2;
    return out([from[0] + d[0] * Ls, from[1] + d[1] * Ls], sq ? 'axis' : 'angle', from, [], { d });
  }

  // not drawing: two alignment guides crossing, one guide, a wall, the grid
  const near = aligns.map((a) => ({ a, dd: alignDist(q, a) })).filter((x) => x.dd < tolG);
  const h = near.filter((x) => x.a.n[1]).sort((x, y) => x.dd - y.dd)[0], v = near.filter((x) => x.a.n[0]).sort((x, y) => x.dd - y.dd)[0];
  if (h && v) { const x = [v.a.c, h.a.c]; return out(x, 'track', null, [{ a: h.a.r, b: x, kind: 'align' }, { a: v.a.r, b: x, kind: 'align' }]); }
  const ow = nearestOn(walls, q, tolW); if (ow) return out(ow, 'on', null, []);
  if (h || v) { const a = (h || v).a, x = a.n[0] ? [a.c, Math.round(q[1])] : [Math.round(q[0]), a.c]; return out(x, 'track', null, [{ a: a.r, b: x, kind: 'align' }]); }
  return out([Math.round(q[0]), Math.round(q[1])], 'grid', null, []);
}
function rank(kind) { return { end: 0, cross: 1, mid: 2, center: 3, ref: 4, perp: 0, parallel: 1, axis: 2, angle: 3 }[kind] ?? 9; }
function nearestOn(walls, q, tol) { let b = null; for (const g of walls) { const c = closest(g.P, q); if (c.d < tol && (!b || c.d < b.d)) b = c; } return b && b.q; }
function equalHit(t, ctx, tol) { const L = ctx.lastLen; return L && Math.abs(t - L) < tol ? L : null; }
function lenRound(from, d, t, ctx) {
  const axis = Math.abs(d[0]) < 1e-9 || Math.abs(d[1]) < 1e-9, Ls = Math.max(0, axis ? Math.round(t) : Math.round(t * 2) / 2);
  return [from[0] + d[0] * Ls, from[1] + d[1] * Ls];
}
function out(x, kind, from, guides, extra = {}) {
  const r = { x: tidy(x[0]), y: tidy(x[1]), kind, guides, ...extra };
  let label = extra.equal != null ? 'Equal length' : (KIND[kind] ?? '');
  if ((kind === 'dir' || kind === 'equal') && extra.dirKind && KIND[extra.dirKind]) label = kind === 'equal' ? `${KIND[extra.dirKind]} · equal length` : KIND[extra.dirKind];
  if (kind === 'track' && extra.dirKind && KIND[extra.dirKind]) label = `${KIND[extra.dirKind]} · aligned`;
  if (kind === 'on' && extra.dirKind && KIND[extra.dirKind]) label = `${KIND[extra.dirKind]} · on wall`;
  if (from) {
    const v = [r.x - from[0], r.y - from[1]], L = Math.hypot(v[0], v[1]);
    if (L > 1e-6) { const deg = Math.round((((-Math.atan2(v[1], v[0]) * 180) / Math.PI) + 360) % 360 * 10) / 10; r.len = L; label = [label, `${deg}°`, ftIn(L * CELL_IN)].filter(Boolean).join(' · '); }
  }
  r.label = label;
  return r;
}
function ftIn(inches) {
  inches = Math.round(inches * 4) / 4; const f = Math.floor(inches / 12), i = Math.round((inches - f * 12) * 4) / 4;
  const w = Math.floor(i), q = Math.round((i - w) * 4), fr = q ? ['', '¼', '½', '¾'][q] : '';
  return w || fr ? `${f}′-${w}${fr}″` : `${f}′`;
}
// a point at a typed length (and optional angle) from 'from', along the pointer's current inferred direction
export function atLength(from, toward, inches, angleDeg = null) {
  const L = inches / CELL_IN;
  let d;
  if (angleDeg != null) { const a = (-angleDeg * Math.PI) / 180; d = [Math.cos(a), Math.sin(a)]; }
  else { d = unit(sub(toward, from)); if (!isFinite(d[0]) || (d[0] === 0 && d[1] === 0)) d = [1, 0]; }
  return [tidy(from[0] + d[0] * L), tidy(from[1] + d[1] * L)];
}
