// solid.js: walls are solid to furniture (2026-12-24).
//
// Furniture may stand against a wall, exactly on its face, but no part of it may be inside one (owner). Everything here works on the
// walls as they are solved (walls.js: thickness, joins, curves, angles), never on their centre lines or on the 6 in grid, and on a
// piece's true size (catalog.js, draw). Units: plan cells. The gate every edit passes is field.js; the red problem is in analyze.js.
import { isOpen } from './pattern.js';
import { GEO_EPS, boxOf, union, intersect, difference, ringArea, area } from './walls.js';

export const TOL = GEO_EPS;      // 0.006 in: numbers are rounded, a design allowance it is not
const K = 100, EPS = 1e-5;       // Clipper rounds to 1e-4 cell (walls.js): asked in hundredths it rounds to 1e-6. EPS lets a piece into a space exactly its size
const right = (R) => { const big = R.reduce((a, r) => (Math.abs(ringArea(r)) > Math.abs(ringArea(a)) ? r : a), R[0]); return ringArea(big) < 0 ? R.map((r) => [...r].reverse()) : R; };      // outlines one way round, holes the other

// What stands in the way on a level: list = every solid body in plan ({ id: its wall, rings, box, lo: inches above the floor where it starts }),
// lines = the walls' middles, to tell one side from the other, and gaps = the ways through them. A window is wall (there is wall under and over
// it, and glass in it), and so is glass from face to face. A doorway, an open arch down to the floor and a lift's door are gaps.
export function bodiesOf(geo, doors = []) {
  const list = [], gaps = [], lines = [], put = (id, R, lo = 0) => { R = (R || []).filter((r) => r.length > 2); if (R.length) list.push({ id, rings: right(R), lo, box: boxOf(R.flat()) }); };
  for (const g of geo.walls.values()) {
    lines.push({ id: g.id, P: g.P, t: g.t, box: boxOf(g.P) }); put(g.id, g.rings); put(g.id, g.jambs);
    for (const o of g.openings) {
      if (!o.rings?.length) continue;
      if (o.kind !== 'window' || (isOpen(o.of || o) && !(o.sill > 0))) { gaps.push(...o.rings); continue; }
      const d = o.door && doors.find((x) => x.inside === o.id && x.valid); if (d) gaps.push(...intersect(o.rings, [d.cut]));      // the entrance in a glazed opening
      put(g.id, d ? difference(o.rings, [d.cut]) : o.rings);
    }
  }
  for (const q of geo.solids || []) if (q.valid && q.foot?.length) put(q.wall, union(right(q.foot)), q.z?.[0] ?? 0);      // what is built on a wall's face
  return { list, gaps, lines };
}

// ---------- does it stand in a wall? ----------
// Does a line cross the inside of the box b (its edge does not count)?
function through(p, q, b) {
  let t0 = 0, t1 = 1; const dx = q[0] - p[0], dy = q[1] - p[1];
  for (const [d, e] of [[-dx, p[0] - b[0]], [dx, b[2] - p[0]], [-dy, p[1] - b[1]], [dy, b[3] - p[1]]]) {
    if (d === 0) { if (e <= 0) return false; continue; }
    const t = e / d; if (d < 0) { if (t > t0) t0 = t; } else if (t < t1) t1 = t; if (t1 <= t0) return false;
  }
  return t1 - t0 > 1e-9;
}
const inside = ([x, y], R) => { let n = 0; for (const r of R) for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[j], b = r[i]; if ((a[1] > y) !== (b[1] > y) && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) n += b[1] > a[1] ? 1 : -1; } return n !== 0; };
const hits = (r, h, b) => {      // r: the piece's true rectangle; h: how high it is, for a body that starts above it
  if (b.lo > 0 && b.lo >= h) return false; const B = [r.x + TOL, r.y + TOL, r.x + r.w - TOL, r.y + r.h - TOL];
  if (b.box[0] >= B[2] || b.box[2] <= B[0] || b.box[1] >= B[3] || b.box[3] <= B[1]) return false;
  for (const R of b.rings) for (let i = 0, j = R.length - 1; i < R.length; j = i++) if (through(R[j], R[i], B)) return true;
  return inside([(B[0] + B[2]) / 2, (B[1] + B[3]) / 2], b.rings);      // no edge runs through it: it is wholly in the wall, or wholly out of it
};
export const bodiesIn = (S, r, h = 1e9) => S.list.filter((b) => hits(r, h, b));
export const standsIn = (S, r, h = 1e9) => S.list.some((b) => hits(r, h, b));
const ring = (r) => [[r.x, r.y], [r.x + r.w, r.y], [r.x + r.w, r.y + r.h], [r.x, r.y + r.h]];
export const covered = (S, r, h) => { const L = bodiesIn(S, r, h); return L.length ? area(intersect(union(L.flatMap((b) => b.rings)), [ring(r)])) : 0; };      // how much of it is in a wall, square cells
// how far in, in cells: the shortest way out of the wall it is deepest in
export function depthIn(S, r, h) { let d = 0; for (const b of bodiesIn(S, r, h)) { const v = nearest({ list: [b], lines: [] }, [{ r, h }], [() => true], Math.hypot(r.w, r.h) + 200); d = Math.max(d, v ? Math.hypot(...v) : 0); } return d; }

// ---------- which side of a wall ----------
// Is there a wall between two points? A way through it is not one.
export function between(S, a, b, skip = null) {
  const x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]), y0 = Math.min(a[1], b[1]), y1 = Math.max(a[1], b[1]), rx = b[0] - a[0], ry = b[1] - a[1];
  for (const l of S.lines) {
    if (skip?.has(l.id) || l.box[0] > x1 || l.box[2] < x0 || l.box[1] > y1 || l.box[3] < y0) continue;
    for (let i = 1; i < l.P.length; i++) {
      const p = l.P[i - 1], q = l.P[i], sx = q[0] - p[0], sy = q[1] - p[1], den = rx * sy - ry * sx; if (Math.abs(den) < 1e-12) continue;
      const t = ((p[0] - a[0]) * sy - (p[1] - a[1]) * sx) / den, u = ((p[0] - a[0]) * ry - (p[1] - a[1]) * rx) / den; if (t <= 1e-9 || t >= 1 - 1e-9 || u < 0 || u > 1) continue;
      if (!S.gaps.length || !inside([a[0] + rx * t, a[1] + ry * t], S.gaps)) return true;
    }
  }
  return false;
}
// 1 or -1: the side of a wall's line a point is on, looked at from the nearest piece of it; 0 on the line
export function sideOf(P, p) {
  let best = Infinity, s = 0;
  for (let i = 1; i < P.length; i++) { const a = P[i - 1], dx = P[i][0] - a[0], dy = P[i][1] - a[1], L2 = dx * dx + dy * dy; if (L2 < 1e-12) continue; const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2)), d = Math.hypot(a[0] + dx * t - p[0], a[1] + dy * t - p[1]); if (d < best - 1e-12) { best = d; const c = (dx * (p[1] - a[1]) - dy * (p[0] - a[0])) / Math.sqrt(L2); s = Math.abs(c) < 1e-6 ? 0 : Math.sign(c); } }
  return s;
}

// ---------- the nearest place that is clear ----------
// A piece is clear of a wall when its middle is outside that wall grown by half the piece each way. Grown walls joined into one outline: every place on
// the outline is a piece standing exactly on a face (in a corner: on two), and the nearest one to where it was asked for is where it goes. Several
// pieces moved as one body have their grown walls laid over each other, so one shift clears them all.
// pieces: [{ r: true rectangle where it was asked for, h }]. oks: what a shift has to satisfy, tried in turn. Returns [dx, dy], or null if there is none within reach.
// Of a big selection only a few pieces meet a wall, so it starts with those, and takes in another one when the place found for them puts that one in a wall.
export function nearest(S, pieces, oks, reach) {
  const inWall = (v, L) => L.filter((p) => standsIn(S, { ...p.r, x: p.r.x + v[0], y: p.r.y + v[1] }, p.h)); let on = inWall([0, 0], pieces); if (!on.length) { if (oks[0]([0, 0])) return [0, 0]; on = pieces; }
  const near = [2, 6].filter((r) => r < reach).concat(reach); let found = [];      // mostly it is close by, and then only the walls close by are looked at
  for (const ok of oks) for (let i = 0; i < near.length; i++) for (let more = true; more;) {
    more = false;
    for (const [, v] of (found[i] ||= spotsWithin(S, on, near[i]))) {
      if (!ok(v)) continue; const q = flush(S, on, v); if (inWall(q, on).length) continue;
      const hit = on === pieces ? [] : inWall(q, pieces); if (!hit.length) return q;
      on = [...on, ...hit]; found = []; more = true; break;
    }
  }
  return null;
}
// the outlines of all that stands on the floor as one, so that a face two walls share is not looked at
const oneOutline = (S) => (S.one ||= [{ lo: 0, rings: union(S.list.filter((b) => !(b.lo > 0)).flatMap((b) => b.rings)).map((r) => Object.assign(r, { box: boxOf(r) })) }, ...S.list.filter((b) => b.lo > 0)]);
function spotsWithin(S, pieces, reach) {
  const grown = [];
  for (const { r, h = 1e9 } of pieces) {
    const cx = r.x + r.w / 2, cy = r.y + r.h / 2, w = r.w / 2 - EPS, d = r.h / 2 - EPS, B = [cx - w - reach, cy - d - reach, cx + w + reach, cy + d + reach], at = (p, sx, sy) => [(p[0] - cx + sx * w) * K, (p[1] - cy + sy * d) * K];
    for (const b of oneOutline(S)) {
      if (b.lo > 0 && b.lo >= h) continue; const R = b.rings.filter((r) => { const q = (r.box ||= boxOf(r)); return q[0] <= B[2] && q[2] >= B[0] && q[1] <= B[3] && q[3] >= B[1]; }); if (!R.length) continue;
      if (inside([cx, cy], b.rings)) grown.push([[-0.02, -0.02], [0.02, -0.02], [0.02, 0.02], [-0.02, 0.02]]);
      for (const r of R) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
        let p = r[j], q = r[i]; if (Math.max(p[0], q[0]) < B[0] || Math.min(p[0], q[0]) > B[2] || Math.max(p[1], q[1]) < B[1] || Math.min(p[1], q[1]) > B[3]) continue;
        if (q[0] < p[0]) [p, q] = [q, p];
        grown.push(q[1] >= p[1] ? [at(p, -1, -1), at(p, 1, -1), at(q, 1, -1), at(q, 1, 1), at(q, -1, 1), at(p, -1, 1)] : [at(p, -1, -1), at(q, -1, -1), at(q, 1, -1), at(q, 1, 1), at(p, 1, 1), at(p, -1, 1)]);
      }
    }
  }
  const spots = [], add = (v) => { const e = Math.hypot(...v); if (e <= reach) spots.push([e, v]); };
  for (const R of union(grown)) for (let i = 0, j = R.length - 1; i < R.length; j = i++) {
    const ax = R[j][0] / K, ay = R[j][1] / K, dx = R[i][0] / K - ax, dy = R[i][1] / K - ay, L2 = dx * dx + dy * dy, t = L2 ? -(ax * dx + ay * dy) / L2 : 0;
    add([ax, ay]); if (t > 0 && t < 1) add([ax + dx * t, ay + dy * t]);
  }
  return spots.sort((a, b) => a[0] - b[0]);
}
// The last ten-thousandth: solved outlines are rounded to 1e-4 cell (walls.js), so a side that is on a square wall's face within that is put exactly on the
// face the wall was drawn with (its line and half its thickness); or else on the edge itself, when that is square (a corner, a solid, a jamb)
function flush(S, pieces, v) {
  const out = [...v], near = 3e-4;
  for (const k of [0, 1]) find: for (const { r } of pieces) {
    const lo = (k ? r.y : r.x) + v[k], hi = lo + (k ? r.h : r.w), a = (k ? r.x : r.y) + v[1 - k] - near, b = a + (k ? r.w : r.h) + 2 * near, take = (c) => { const e = Math.abs(c - lo) < near ? c - lo : Math.abs(c - hi) < near ? c - hi : null; if (e == null) return false; out[k] += e; return true; };
    for (const l of S.lines) if (l.P.length === 2 && l.P[0][k] === l.P[1][k] && l.box[1 - k] - l.t <= b && l.box[3 - k] + l.t >= a && (take(l.P[0][k] + l.t / 2) || take(l.P[0][k] - l.t / 2))) break find;
    for (const q of S.list) { if (q.box[k] > hi + near || q.box[k + 2] < lo - near) continue; for (const R of q.rings) for (let i = 0, j = R.length - 1; i < R.length; j = i++) if (Math.abs(R[i][k] - R[j][k]) < 1e-9 && Math.max(R[i][1 - k], R[j][1 - k]) >= a && Math.min(R[i][1 - k], R[j][1 - k]) <= b && take(R[i][k])) break find; }
  }
  return out;
}
