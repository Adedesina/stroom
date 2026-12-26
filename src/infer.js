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
//   7. fallback: the nearest 15 degree direction with a rounded length if that is within reach (drawing), else the grid
// No snap ever carries a point further than its screen tolerance: what you aim at is what you get.
// Tolerances are screen pixels (the same feel at every zoom, larger for touch); geometry tolerances stay in cells.
// ctx.free (Alt held) switches every inference off: the point is exactly where the pointer is.
// ctx.lock fixes the drawing direction (Shift): every candidate is projected onto that line.
//
// Construction axes (v0.9, axes.js): ctx.cs turns the angle fan, the grid, the alignment guides and the whole-step
// lengths to the active axes (a lot line, a wall, two points, an exact angle). Lot and parcel lines take part as
// read-only lines (ctx.lines): their corners, crossings with walls, being on them, and, for the lot's own lines and
// lines the pointer has rested on (ctx.lineDirs), parallel, perpendicular and their extensions. Nothing is rounded to a
// step that the axes do not ask for.
import { centerline, closest, dist, arcInfo, pointAt, CELL_IN } from './walls.js';

export const TOL = { point: 10, guide: 8, wall: 9 };
// What you cannot see (a lot line carried on past its end, a 15 degree step, a parallel) pulls only from within 2 ft on
// the ground, however far out the view is. Ends, walls, lot lines and square directions keep their full screen reach. (cells)
const FAR_REACH = 4;
const KIND = { end: 'Endpoint', mid: 'Midpoint', cross: 'Intersection', center: 'Centre', ref: 'Point', track: 'Aligned', on: 'On wall', perp: 'Perpendicular', parallel: 'Parallel', axis: '', angle: '', equal: 'Equal length', grid: '', free: 'Snapping off', locked: 'Locked',
  corner: 'Lot corner', online: 'On lot line', gcross: 'Grid crossing', ongrid: 'On grid line', lparallel: 'Parallel to lot line', lperp: 'Perpendicular to lot line', csaxis: 'Axis', ext: 'Lot line extended', loose: '' };
const PLAN_CS = { a: 0, o: [0, 0], u: [1, 0], v: [0, 1], step: 15, snap: true, plan: true, name: 'Global' };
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
// lot and parcel lines: their corners, where walls cross them, and the lines themselves as read-only targets
const lineCache = new WeakMap();
function linesOf(lines, walls) {
  let by = lineCache.get(lines); if (!by) { by = new WeakMap(); lineCache.set(lines, by); }
  let c = by.get(walls); if (c) return c;
  const pts = [], segs = [], seen = new Set();
  for (const ln of lines) {
    segs.push({ id: ln.id, P: ln.P, line: true, grid: ln.kind === 'grid' });
    for (const p of ln.curve ? ln.P.filter((_, i) => ln.cross?.[i]) : ln.P) { const k = `${p[0].toFixed(5)},${p[1].toFixed(5)}`; if (seen.has(k)) continue; seen.add(k); pts.push({ p, kind: ln.kind === 'grid' ? 'gcross' : 'corner', id: ln.id }); }
  }
  for (const g of walls) for (const ln of lines) for (let m = 1; m < g.P.length; m++) { const x = segX(g.P[m - 1], g.P[m], ln.P[0], ln.P[1]); if (x) pts.push({ p: x, kind: 'cross', id: g.id }); }
  c = { pts, segs }; by.set(walls, c); return c;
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
  const from = ctx.from || null, G = ctx.grid || 1, gr = (v) => Math.round(v / G) * G;      // the grid: 6 in, finer when zoomed in
  const cs = ctx.cs || { ...PLAN_CS, step: ctx.angles || 15 }; ctx.cs = cs;
  if (ctx.free) return out(q, 'free', from, [], {}, cs);
  const P0 = pointsOf(ctx.geo, ctx.walls), list = P0.list;
  const LN = ctx.lines?.length ? linesOf(ctx.lines, list) : null;
  const pts = LN ? P0.pts.concat(LN.pts) : P0.pts;
  const dirs = P0.dirs.concat((ctx.lineDirs || []).map((ln) => ({ d: unit(sub(ln.P[1], ln.P[0])), id: ln.id, line: true })));
  const usable = (c) => c.id !== ctx.skip && !(ctx.skipPt && dist(c.p, ctx.skipPt) < 1e-6) && !(from && dist(c.p, from) < 1e-6);
  const refs = (ctx.refs || []).filter((r) => !(from && dist(r, from) < 1e-6) && !(ctx.skipPt && dist(r, ctx.skipPt) < 1e-6));
  const walls = list.filter((g) => g.id !== ctx.skip).concat(LN ? LN.segs : []);
  const onKind = (g) => (g.grid ? 'ongrid' : g.line ? 'online' : 'on');

  // a locked direction: every answer lies on the line from 'from' along it
  if (ctx.lock && from) {
    const d = ctx.lock.d, onLine = (x) => { const t = Math.max(0, dot(sub(x, from), d)); return [from[0] + d[0] * t, from[1] + d[1] * t]; };
    const guide = [{ a: from, b: onLine(q), kind: 'lock' }];
    let best = null;
    for (const c of [...pts.filter(usable), ...refs.map((r) => ({ p: r, kind: 'ref' }))]) { const dd = dist(c.p, q); if (dd < tolP && (!best || dd < best.dd)) best = { ...c, dd }; }
    if (best) { const x = onLine(best.p); return out(x, best.kind, from, [...guide, { a: best.p, b: x, kind: 'align' }], { locked: true, d }, cs); }
    for (const g of walls) for (const t of rayHits(from, d, g.P)) { const x = [from[0] + d[0] * t, from[1] + d[1] * t]; if (dist(x, q) < tolW) return out(x, onKind(g), from, guide, { locked: true, d }, cs); }
    return out(lenRound(from, d, dot(sub(q, from), d), ctx, tolG), 'locked', from, guide, { locked: true, d, equal: equalHit(dot(sub(q, from), d), ctx, tolG) }, cs);
  }

  // 1. points
  let best = null;
  for (const c of pts) { if (!usable(c)) continue; const dd = dist(c.p, q); if (dd < tolP && (!best || dd < best.dd || (Math.abs(dd - best.dd) < 1e-9 && rank(c.kind) < rank(best.kind)))) best = { ...c, dd }; }
  for (const r of refs) { const dd = dist(r, q); if (dd < tolP && (!best || dd < best.dd - 1e-9)) best = { p: r, kind: 'ref', dd }; }
  if (best) return out(best.p, best.kind, from, from ? [{ a: from, b: best.p, kind: 'dir' }] : [], {}, cs);

  // alignment guides through acquired points (horizontal and vertical)
  // n: the guide's normal, c: its offset (the guide is dot(x, n) = c). Through acquired points along the axes, and the
  // lot's own lines carried on past their ends (the end nearer the pointer is where the guide is drawn from).
  const aligns = [];
  for (const r of refs) { aligns.push({ r, n: cs.v, c: dot(r, cs.v) }, { r, n: cs.u, c: dot(r, cs.u) }); }
  for (const ln of ctx.lineDirs || []) {
    const d = unit(sub(ln.P[1], ln.P[0])), n = [-d[1], d[0]], t = dot(sub(q, ln.P[0]), d), L = dist(ln.P[0], ln.P[1]);
    if (t > -1e-6 && t < L + 1e-6) continue;           // only beyond the line's ends: on it, the line itself snaps
    if (Math.abs(dot(q, n) - dot(ln.P[0], n)) > FAR_REACH) continue;
    aligns.push({ r: t < 0 ? ln.P[0] : ln.P[1], n, c: dot(ln.P[0], n), ext: true });
  }
  const alignDist = (x, a) => Math.abs(dot(x, a.n) - a.c);
  const onAlign = (x, a) => { const e = dot(x, a.n) - a.c; return [x[0] - a.n[0] * e, x[1] - a.n[1] * e]; };

  if (from) {
    // directions: parallel / perpendicular to straight walls, axes, then 15 degree steps
    const cand = [];
    for (const w of dirs) { if (w.id === ctx.skip) continue; for (const [d, kind] of [[w.d, w.line ? 'lparallel' : 'parallel'], [[-w.d[1], w.d[0]], w.line ? 'lperp' : 'perp']]) for (const s of [1, -1]) cand.push({ d: [d[0] * s, d[1] * s], kind, id: w.id }); }
    if (cs.snap) for (const c of fan(cs)) cand.push(c);
    const v = sub(q, from), L = Math.hypot(v[0], v[1]);
    const near = [];
    for (const c of cand) {
      const t = dot(v, c.d); if (t <= 0) continue;
      const off = Math.abs(cross(c.d, v)); if (off < (c.kind === 'axis' || c.kind === 'csaxis' ? tolG : Math.min(tolG, FAR_REACH))) near.push({ ...c, t, off });
    }
    // axis and 15 degree lines that coincide with a wall's parallel or perpendicular take the wall's name (more meaning)
    // (lines within a hair of each other are the same line: the one with more meaning wins)
    near.sort((a, b) => a.off - b.off || rank(a.kind) - rank(b.kind));
    // distinct directions closer together at the pointer than a hand can tell apart (1.5 px) are offered in turn: Tab
    // while drawing steps through them (ctx.dirPick), and the label says how many there are
    const px = 1.5 / (ctx.scale || 12), alts = [];
    for (const c of near) {
      if (c.off - (near[0]?.off ?? 0) > px) break;
      const same = alts.findIndex((a) => dot(a.d, c.d) > 1 - 1e-8);
      if (same < 0) alts.push(c); else if (rank(c.kind) < rank(alts[same].kind) && c.off - alts[same].off < 1e-5) alts[same] = c;
    }
    // a wall drawn a hair off square must not pass its tilt on: where the two cannot be told apart, the axes come first
    const offAxis = (c) => (c.kind === 'parallel' || c.kind === 'perp' ? 1 : 0);
    if (alts.some((c) => c.kind === 'axis' || c.kind === 'csaxis')) alts.sort((a, b) => offAxis(a) - offAxis(b));
    const pickI = alts.length ? (ctx.dirPick || 0) % alts.length : 0, dirBest = alts[pickI];
    const altX = alts.length > 1 ? { alt: alts.length, altI: pickI } : {};

    // 2. tracking: a direction crossing an alignment guide
    let tb = null;
    for (const c of near) for (const a of aligns) {
      const den = dot(c.d, a.n); if (Math.abs(den) < 1e-9) continue;
      const t = (a.c - dot(from, a.n)) / den; if (t <= 1e-6) continue;
      const x = [from[0] + c.d[0] * t, from[1] + c.d[1] * t], dd = dist(x, q);
      if (dd < tolP && (!tb || dd < tb.dd - 1e-9 || (Math.abs(dd - tb.dd) < 1e-9 && rank(c.kind) < rank(tb.c.kind)))) tb = { x, dd, c, a };
    }
    if (tb) return out(tb.x, 'track', from, [{ a: from, b: tb.x, kind: 'dir' }, { a: tb.a.r, b: tb.x, kind: 'align' }], { d: tb.c.d, dirKind: tb.c.kind, ext: tb.a.ext }, cs);

    // 3. a wall reached along a direction, or the foot of the perpendicular to a straight wall
    let wb = null;
    for (const g of walls) {
      const c = closest(g.P, q); if (c.d >= tolW) continue;
      if (dirBest) for (const t of rayHits(from, dirBest.d, g.P)) { const x = [from[0] + dirBest.d[0] * t, from[1] + dirBest.d[1] * t], dd = dist(x, q); if (dd < tolW && (!wb || dd < wb.dd)) wb = { x, dd, kind: onKind(g), dir: dirBest }; }
      if (g.P.length === 2) {
        const a = g.P[0], ab = sub(g.P[1], a), L2 = dot(ab, ab), t = dot(sub(from, a), ab) / L2, foot = [a[0] + ab[0] * t, a[1] + ab[1] * t], dd = dist(foot, q);
        if (t > 0 && t < 1 && dd < tolW && dist(foot, from) > 1e-6 && (!wb || dd < wb.dd - 1e-9)) wb = { x: foot, dd, kind: 'perp' };
      }
    }
    if (wb) return out(wb.x, wb.kind, from, [{ a: from, b: wb.x, kind: 'dir' }], wb.dir ? { d: wb.dir.d, dirKind: wb.dir.kind, ...altX } : {}, cs);

    // 4. a direction, with equal length or a whole grid length
    if (dirBest) {
      const eq = equalHit(dirBest.t, ctx, tolG);
      const x = eq != null ? [from[0] + dirBest.d[0] * eq, from[1] + dirBest.d[1] * eq] : lenRound(from, dirBest.d, dirBest.t, ctx, tolG);
      return out(x, eq != null ? 'equal' : 'dir', from, [{ a: from, b: x, kind: 'dir', ext: true }], { d: dirBest.d, dirKind: dirBest.kind, ...altX }, cs);
    }
    // 5. one alignment guide, the length free
    const al = aligns.map((a) => ({ a, dd: alignDist(q, a) })).filter((x) => x.dd < tolG).sort((x, y) => x.dd - y.dd)[0];
    if (al) { const x = onAlign(q, al.a); return out(x, al.a.ext ? 'ext' : 'track', from, [{ a: al.a.r, b: x, kind: 'align' }, { a: from, b: x, kind: 'dir' }], {}, cs); }
    // 6. on a wall (or a lot line)
    const ow = nearestOn(walls, q, tolW); if (ow) return out(ow.q, onKind(ow.g), from, [{ a: from, b: ow.q, kind: 'dir' }], {}, cs);
    // 7. fallback: the nearest step of the angle fan, the length rounded (half a grid step off the axes); with the
    // angle fan off, the point is where the pointer is
    if (!cs.snap) return out(q, 'loose', from, [], {}, cs);
    const step = (cs.step * Math.PI) / 180, k = Math.round((Math.atan2(v[1], v[0]) - cs.a) / step), d = dirAt(cs, k * cs.step), sq = isAxisDir(d, cs);
    const Ls = sq ? gr(L) : Math.min(0.5, G) * Math.round(L / Math.min(0.5, G));
    const x = [from[0] + d[0] * Ls, from[1] + d[1] * Ls];
    // never carried further than the snap reach: past it the point lands under the pointer, on the grid
    if (dist(x, q) > Math.min(tolG, FAR_REACH)) { const l = toLoc(cs, q); return out(fromLoc(cs, [gr(l[0]), gr(l[1])]), 'grid', from, [], {}, cs); }
    return out(x, sq ? (cs.plan ? 'axis' : 'csaxis') : 'angle', from, [], { d }, cs);
  }

  // not drawing: two alignment guides crossing, one guide, a wall, the grid
  const near = aligns.map((a) => ({ a, dd: alignDist(q, a) })).filter((x) => x.dd < tolG).sort((x, y) => x.dd - y.dd);
  const h = near[0], v = h && near.find((x) => Math.abs(cross(x.a.n, h.a.n)) > 0.5);
  if (h && v) {   // two guides crossing: solve n1.x = c1, n2.x = c2
    const det = cross(h.a.n, v.a.n), x = [(h.a.c * v.a.n[1] - v.a.c * h.a.n[1]) / det, (h.a.n[0] * v.a.c - v.a.n[0] * h.a.c) / det];
    return out(x, 'track', null, [{ a: h.a.r, b: x, kind: 'align' }, { a: v.a.r, b: x, kind: 'align' }], {}, cs);
  }
  const ow = nearestOn(walls, q, tolW); if (ow) return out(ow.q, onKind(ow.g), null, [], {}, cs);
  if (h) { const x = onAlign(q, h.a), l = toLoc(cs, x), along = Math.abs(dot(h.a.n, cs.v)) > 0.5 ? 0 : 1; l[along] = gr(l[along]); return out(onAlign(fromLoc(cs, l), h.a), h.a.ext ? 'ext' : 'track', null, [{ a: h.a.r, b: x, kind: 'align' }], {}, cs); }
  if (cs.free) return out(q, 'loose', null, [], {}, cs);
  // the grid of the active axes: whole cells along them, from their origin
  const l = toLoc(cs, q);
  return out(fromLoc(cs, [gr(l[0]), gr(l[1])]), 'grid', null, [], {}, cs);
}
function rank(kind) { return { end: 0, cross: 1, corner: 1, gcross: 1, mid: 2, center: 3, ref: 4, perp: 0, lperp: 0, parallel: 1, lparallel: 1, axis: 2, csaxis: 2, angle: 3 }[kind] ?? 9; }
function nearestOn(walls, q, tol) { let b = null, bg = null; for (const g of walls) { const c = closest(g.P, q); if (c.d < tol && (!b || c.d < b.d)) { b = c; bg = g; } } return b && { q: b.q, g: bg }; }
// the angle fan of the axes: exact axis vectors at the quarter turns, cos/sin between
function dirAt(cs, deg) {
  const k = ((deg % 360) + 360) % 360;
  if (Math.abs(k % 90) < 1e-9 || Math.abs((k % 90) - 90) < 1e-9) { const q = Math.round(k / 90) % 4; return [cs.u, cs.v, [-cs.u[0], -cs.u[1]], [-cs.v[0], -cs.v[1]]][q].map((x) => (x === 0 ? 0 : x)); }
  const a = cs.a + (deg * Math.PI) / 180; return [Math.cos(a), Math.sin(a)];
}
function fan(cs) {
  const out = [];
  for (let i = 0; i * cs.step < 360 - 1e-9; i++) { const deg = i * cs.step, d = dirAt(cs, deg); out.push({ d, kind: Math.abs(deg % 90) < 1e-9 ? (cs.plan ? 'axis' : 'csaxis') : 'angle' }); }
  return out;
}
const isAxisDir = (d, cs) => Math.abs(cross(d, cs.u)) < 1e-9 || Math.abs(dot(d, cs.u)) < 1e-9;
const toLoc = (cs, p) => { const d = sub(p, cs.o); return [dot(d, cs.u), dot(d, cs.v)]; };
const fromLoc = (cs, l) => [cs.o[0] + cs.u[0] * l[0] + cs.v[0] * l[1], cs.o[1] + cs.u[1] * l[0] + cs.v[1] * l[1]];
function equalHit(t, ctx, tol) { const L = ctx.lastLen; return L && Math.abs(t - L) < tol ? L : null; }
function lenRound(from, d, t, ctx) {
  const axis = isAxisDir(d, ctx.cs || PLAN_CS), G = ctx.grid || 1, g = axis ? G : Math.min(0.5, G), Ls = Math.max(0, Math.round(t / g) * g);
  return [from[0] + d[0] * Ls, from[1] + d[1] * Ls];
}
function out(x, kind, from, guides, extra = {}, cs = PLAN_CS) {
  const r = { x: tidy(x[0]), y: tidy(x[1]), kind, guides, ...extra };
  const K = (k) => (k === 'csaxis' ? `${cs.name} axis` : KIND[k]);
  let label = extra.equal != null ? 'Equal length' : (K(kind) ?? '');
  if (kind === 'track' && extra.ext) label = KIND.ext;
  if ((kind === 'dir' || kind === 'equal') && extra.dirKind && K(extra.dirKind)) label = kind === 'equal' ? `${K(extra.dirKind)} · equal length` : K(extra.dirKind);
  if (kind === 'track' && extra.dirKind && K(extra.dirKind)) label = `${K(extra.dirKind)} · ${extra.ext ? 'lot line extended' : 'aligned'}`;
  if ((kind === 'on' || kind === 'online' || kind === 'ongrid') && extra.dirKind && K(extra.dirKind)) label = `${K(extra.dirKind)} · ${kind === 'ongrid' ? 'on grid line' : kind === 'online' ? 'on lot line' : 'on wall'}`;
  if (extra.alt > 1) label = `${label} (Tab: ${extra.altI + 1} of ${extra.alt})`;
  if (from) {
    // the angle is read from the active axes' x (anticlockwise), so a wall along a lot line reads 0°, square to it 90°
    const v = [r.x - from[0], r.y - from[1]], L = Math.hypot(v[0], v[1]);
    if (L > 1e-6) { const deg = Math.round((((-(Math.atan2(v[1], v[0]) - cs.a) * 180) / Math.PI) % 360 + 360) % 360 * 10) / 10 % 360; r.len = L; r.deg = deg; label = [label, `${deg}°`, ftIn(L * CELL_IN)].filter(Boolean).join(' · '); }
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
// A typed angle is read from the active axes' x, anticlockwise (cs: the axes; none = the plan's).
export function atLength(from, toward, inches, angleDeg = null, cs = null) {
  const L = inches / CELL_IN;
  let d;
  if (angleDeg != null) d = dirAt(cs || PLAN_CS, -angleDeg);
  else { d = unit(sub(toward, from)); if (!isFinite(d[0]) || (d[0] === 0 && d[1] === 0)) d = [1, 0]; }
  return [tidy(from[0] + d[0] * L), tidy(from[1] + d[1] * L)];
}
