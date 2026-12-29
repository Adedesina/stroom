// openings.js: doors and windows hosted on any wall: straight, angled or curved (2026-12-17).
//
// An opening is stored by distance along its wall's reference path (s, in cells from the wall's start point) and a
// width (cells). Everything else is derived here: where it sits, the cut it makes (between two lines square to the
// wall, so on a curve the jambs point at the arc's centre), the door leaf and swing, the window's glass, and where it
// may go (the free stretches of the wall between the faces of the walls that meet it).
//
// Door fields: { id, wall, s, width, swing, hinge }  swing +1 opens to the wall's left (left of start -> end), -1 right;
//              hinge 0 = hinged at the jamb nearer the wall's start, 1 = the far jamb.
// Window fields: { id, wall, s, width, sill, head, glaze }  sill/head in inches; glaze 'curved' (follows the wall)
//              or 'flat' (straight panes, each at most 36 in).
import { besideOf, leafIn, archDoor } from './joinery.js';
import { isSolid, glassAt, formOf, spanOf, wallRound, bodyOf, solidOf, inWall, onFace, bends, sliceAt, framed, depthOf, mapped, plate, split, folded, kept, JOINS } from './form.js';
import { minus, joined, shadow } from './csg.js';
import { isNiche, faceOf, noNiche, dentsIn, within } from './niche.js';
import { garageShape } from './garage.js';
import { slideShape } from './sidedoor.js';
import { isSpline, isCurved, splineFrame } from './curve.js';
import { springOf, shaped, outline, facets } from './profile.js';
import { wallOutline, ringArea, arcInfo, centerline, arcStep, closest, dist, wallT, wallHs, shellWalls, JOIN_EPS, GEO_EPS, CELL_IN, peers } from './walls.js';

export const JAMB = 2 / CELL_IN;        // the least wall left beside an opening, against a joined wall's face (2 in)
export const STEP = 2 / CELL_IN;        // openings move in 2 in steps, counted from the face they are measured to
export const PANE_MAX = 36 / CELL_IN;   // a flat-glazed window is split into panes no wider than 36 in
export const DEF_SILL = 30, DEF_HEAD = 84, DOOR_CUT = 80;      // a door is cut 6 ft 8 in high (prisms.js, DOOR_H)

const sub = (a, b) => [a[0] - b[0], a[1] - b[1]], add = (a, b) => [a[0] + b[0], a[1] + b[1]], mul = (a, k) => [a[0] * k, a[1] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1], cross = (a, b) => a[0] * b[1] - a[1] * b[0];
const norm = (a) => { const l = Math.hypot(a[0], a[1]) || 1; return [a[0] / l, a[1] / l]; };
const left = (d) => [-d[1], d[0]];

// ---------- the wall as a measured path ----------
// frame(w): exact length L and, at any distance s along it, the point p, the direction of travel t and the left normal n.
export function frame(w) {
  if (isSpline(w)) return splineFrame(w);
  const A = arcInfo(w), a = [w.x1, w.y1], b = [w.x2, w.y2];
  if (!A) {
    const L = dist(a, b), d = norm(sub(b, a));
    return { w, L, arc: null, at: (s) => ({ p: add(a, mul(d, s)), t: d, n: left(d) }), along: (p) => dot(sub(p, a), d), off: (p) => Math.abs(cross(d, sub(p, a))) };
  }
  const sg = Math.sign(A.sweep), L = A.R * Math.abs(A.sweep), TAU = 2 * Math.PI;
  const at = (s) => { const g = A.a0 + (sg * s) / A.R, t = [-Math.sin(g) * sg, Math.cos(g) * sg]; return { p: [A.ctr[0] + A.R * Math.cos(g), A.ctr[1] + A.R * Math.sin(g)], t, n: left(t) }; };
  const along = (p) => {
    let u = ((((Math.atan2(p[1] - A.ctr[1], p[0] - A.ctr[0]) - A.a0) * sg) % TAU) + TAU) % TAU;
    if (u > Math.abs(A.sweep) + (TAU - Math.abs(A.sweep)) / 2) u -= TAU;   // just before the start reads negative
    return u * A.R;
  };
  return { w, L, arc: A, at, along, off: (p) => Math.abs(dist(p, A.ctr) - A.R) };
}
// exact points from s0 to s1 (arcs in steps of at most 4 degrees; glass asks for finer ones, it is seen close up)
export function subPath(F, s0, s1, deg = 4) {
  if (F.spline) return facetPiece(F.P, s0, s1);
  if (!F.arc) return [F.at(s0).p, F.at(s1).p];
  const n = Math.max(1, Math.ceil(Math.abs(s1 - s0) / F.arc.R / (deg * Math.PI / 180)));
  return Array.from({ length: n + 1 }, (_, i) => F.at(s0 + ((s1 - s0) * i) / n).p);
}
// the cut an opening makes: the band from s0 to s1, reaching k each side of the path, ends square to the wall
function band(F, s0, s1, k) {
  if (F.spline) return wallOutline(facetPiece(F.P, s0, s1), 2 * k).reduce((a, r) => (Math.abs(ringArea(r)) > Math.abs(ringArea(a)) ? r : a));
  const n = F.arc ? Math.max(1, Math.ceil(Math.abs(s1 - s0) / F.arc.R / arcStep(F.arc.R + Math.abs(k)))) : 1, L = [], R = [];
  const kIn = F.arc ? Math.min(k, F.arc.R * 0.98) : k;    // never past the centre of a tight curve
  for (let i = 0; i <= n; i++) {
    const f = F.at(s0 + ((s1 - s0) * i) / n);
    // on an arc the side toward the centre is the inner face
    const inL = F.arc ? Math.sign(F.arc.sweep) > 0 : false;
    L.push(add(f.p, mul(f.n, inL ? kIn : k))); R.push(sub(f.p, mul(f.n, inL ? k : kIn)));
  }
  return [...L, ...R.reverse()];
}
// the same stretch on the faceted centreline the grid analysis uses
export function facetPiece(P, s0, s1) {
  const out = []; let acc = 0;
  for (let i = 1; i < P.length; i++) {
    const a = P[i - 1], b = P[i], l = dist(a, b), lo = acc, hi = acc + l; acc = hi;
    if (hi < s0 || lo > s1 || l < 1e-12) continue;
    const pa = lo >= s0 ? a : add(a, mul(sub(b, a), (s0 - lo) / l)), pb = hi <= s1 ? b : add(a, mul(sub(b, a), (s1 - lo) / l));
    if (!out.length) out.push(pa); out.push(pb);
  }
  return out;
}

// ---------- where an opening may go ----------
// The faces along a wall that an opening can't cross: at each end, the face of the wall it meets (or 0 for a free end);
// along the body, the walls that tee into it (their thickness, widened for an angled meeting).
// What a curved wall takes up where it runs into this one: it fills the wall from where its face leaves ours to its end.
function curveOn(F, P, e, reach, sa, half, far = 8) {
  const Q = e ? [...P].reverse() : P; let a = sa - half, b = sa + half, run = 0;
  for (let i = 1; i < Q.length && run < far; i++) {
    const l = dist(Q[i - 1], Q[i]), n = Math.max(1, Math.ceil(l * 3));
    for (let k = 1; k <= n; k++) { const q = add(Q[i - 1], mul(sub(Q[i], Q[i - 1]), k / n)); if (F.off(q) > reach) return [a, b]; const u = F.along(q); a = Math.min(a, u); b = Math.max(b, u); }
    run += l;
  }
  return [a, b];
}
// The walls hidden inside this one: straight, no thicker, no taller, both faces within its faces (a partition drawn where
// a thicker wall already stands). They are in no opening's way: an opening in the wall people see goes through them too.
export function buried(s, w) {
  if (!w || isCurved(w)) return [];
  const F = frame(w), t = wallT(w) / 2, h = wallHs(s, w);
  return peers(s, w).filter((o) => o.id !== w.id && !isCurved(o) && wallHs(s, o) <= h && [[o.x1, o.y1], [o.x2, o.y2]].every((p) => F.off(p) + wallT(o) / 2 <= t + GEO_EPS)
    && Math.max(F.along([o.x1, o.y1]), F.along([o.x2, o.y2])) > GEO_EPS && Math.min(F.along([o.x1, o.y1]), F.along([o.x2, o.y2])) < F.L - GEO_EPS);
}
// The stretches of this straight wall that another wall's drawn outline (no reach past its own ends) covers: [from, to] pairs, one for each straight piece of it.
function coverRuns(F, t, o, P = centerline(o)) {
  const u = F.at(0).t, n = F.at(0).n, A = F.at(0).p, hw = wallT(o) / 2, k = t / 2 - GEO_EPS, out = [];
  for (let i = 1; i < P.length; i++) {
    const a = P[i - 1], b = P[i]; if (dist(a, b) < GEO_EPS) continue;
    const m = mul(left(norm(sub(b, a))), hw);
    let R = [add(a, m), add(b, m), sub(b, m), sub(a, m)].map((p) => { const d = sub(p, A); return [dot(d, u), dot(d, n)]; });      // its corners: along this wall, and off it
    for (const g of [1, -1]) R = R.flatMap((p, j) => { const q = R[(j + 1) % R.length], x = k - g * p[1], y = k - g * q[1], at = x * y < 0 ? [[p[0] + (q[0] - p[0]) * x / (x - y), p[1] + (q[1] - p[1]) * x / (x - y)]] : []; return x >= 0 ? [p, ...at] : at; });      // only the part within this wall's faces
    if (R.length) { const x = R.map((p) => p[0]), lo = Math.min(...x), hi = Math.max(...x); if (hi > lo) out.push([lo, hi]); }
  }
  return out;
}
// the same as one stretch, end to end, or null
function covers(F, t, w, o) { const r = coverRuns(F, t, o); return r.length ? [Math.min(...r.map((x) => x[0])), Math.max(...r.map((x) => x[1]))] : null; }
// How wide a door really is: the widest stretch of it where no other wall stands anywhere in its own wall's thickness, and which walls stand there.
// It looks at whole footprints, not at centrelines, and only tells: it never moves, trims or refuses anything. null in a curved wall (not measured).
export function doorClear(s, d) {
  const w = s.walls[d.wall]; if (!w || d.s == null || isCurved(w)) return null;
  const F = frame(w), t = wallT(w), m = F.at(d.s + d.width / 2).p, hidden = new Set(buried(s, w).map((o) => o.id)), runs = [], by = new Set();
  for (const o of [...shellWalls(s.shell), ...peers(s, w)]) {
    if (o.id === w.id || hidden.has(o.id)) continue;
    const r = d.width / 2 + t + wallT(o) * 2; let P = isCurved(o) ? centerline(o) : [[o.x1, o.y1], [o.x2, o.y2]];
    if (P.every((p) => p[0] > m[0] + r) || P.every((p) => p[0] < m[0] - r) || P.every((p) => p[1] > m[1] + r) || P.every((p) => p[1] < m[1] - r)) continue;
    // a wall that ends in this one, or crosses it, is built half its thickness past its end, through to the far face (walls.js does the same); one in line with it is not
    const n = P.length - 1, u = F.at(0).t, d0 = norm(sub(P[0], P[1])), d1 = norm(sub(P[n], P[n - 1])), meets = [P[0], P[n]].some((p) => { const a = F.along(p); return F.off(p) <= t / 2 + JOIN_EPS && a > JOIN_EPS && a < F.L - JOIN_EPS; })
      || P.some((p, i) => {      // a crossing counts where walls.js makes it a join: no end of either wall is near it
        const q = P[i + 1], A = F.at(0).p, off = (v) => dot(sub(v, A), F.at(0).n); if (!q || off(p) * off(q) >= 0) return false;
        const x = add(p, mul(sub(q, p), off(p) / (off(p) - off(q)))), a = dot(sub(x, A), u);
        return a > 0 && a < F.L && [P[0], P[n], A, F.at(F.L).p].every((e) => dist(e, x) >= Math.max(t, wallT(o)));
      });
    if (meets && (n > 1 || Math.abs(cross(d0, u)) >= 0.05)) { const h = wallT(o) / 2; P = [add(P[0], mul(d0, h)), ...P, add(P[n], mul(d1, h))]; }
    for (const [a, b] of coverRuns(F, t, o, P)) { const x = [Math.max(0, a - d.s), Math.min(d.width, b - d.s)]; if (x[1] - x[0] > GEO_EPS) { runs.push(x); by.add(o.id); } }
  }
  let at = 0, clear = 0; for (const [a, b] of runs.sort((p, q) => p[0] - q[0])) { clear = Math.max(clear, a - at); at = Math.max(at, b); }
  return { clear: Math.max(clear, d.width - at), by: [...by] };
}
// What stands in a wall along its length: columns drawn on it, beside it or half in it, and walls that meet it. [from, to, end] in cells,
// in order. end: it belongs to the wall at one of this wall's own ends (a corner), not to something standing along it.
export function standing(s, wallId) {
  const w = s.walls[wallId]; if (!w) return [];
  const F = frame(w), t = wallT(w), L = F.L, hidden = new Set(buried(s, w).map((o) => o.id)), out = [];
  for (const o of peers(s, w)) {
    if (o.id === wallId || o.kind || hidden.has(o.id)) continue;
    const P = centerline(o), ends = [P[0], P[P.length - 1]], h = wallT(o) / 2; let r = null;
    for (const p of ends) { const u = F.along(p); if (F.off(p) < t / 2 + 0.05 && u > -0.5 && u < L + 0.5) r = r ? [Math.min(r[0], u - h), Math.max(r[1], u + h)] : [u - h, u + h]; }
    if (!isCurved(w) && !isCurved(o)) { const c = covers(F, t, w, o); if (c && Math.abs(cross(norm(sub(P[1], P[0])), F.at(0).t)) < 0.05) r = c; else if (c && !r) r = c; }
    if (!r || r[1] < GEO_EPS || r[0] > L - GEO_EPS) continue;
    out.push([r[0], r[1], ends.some((p) => dist(p, F.at(0).p) < 0.05 || dist(p, F.at(L).p) < 0.05), o.id]);
  }
  return out.sort((a, b) => a[0] - b[0]);
}
// the clear spaces between them: [from, to, what stands before, what stands after] (ids, or '' at a free end)
export function bays(s, wallId) {
  const w = s.walls[wallId]; if (!w) return []; const L = frame(w).L, out = []; let at = 0, by = '';
  for (const [a, b, , id] of standing(s, wallId)) { if (a - at > GEO_EPS) out.push([at, a, by, id]); if (b > at) { at = b; by = id; } }
  if (L - at > GEO_EPS) out.push([at, L, by, '']); return out;
}
export function faces(s, wallId) {
  const w = s.walls[wallId]; if (!w) return null;
  const F = frame(w), t = wallT(w), L = F.L, ends = [0, 0], near = [0, 0], body = [], inside = new Set(buried(s, w).map((o) => o.id));
  const others = [...shellWalls(s.shell), ...peers(s, w)].filter((o) => o.id !== wallId && !inside.has(o.id));
  const half = (o, dirO, sAt) => { const tg = F.at(Math.max(0, Math.min(L, sAt))).t, sin = Math.abs(cross(norm(dirO), tg)); return Math.min(wallT(o) * 2, wallT(o) / 2 / Math.max(0.25, sin)); };
  // a wall that runs on from this one's end, smoothly or nearly (a straight into its curve), stands in nobody's way:
  // it takes only the sliver where the two faces mitre, not the width of a wall crossing at a sharp angle
  const runsOn = (o, out, e) => { const a = F.at(e ? L : 0).t, w = e ? a : [-a[0], -a[1]], u = norm(out), c = w[0] * u[0] + w[1] * u[1]; return c > 0.966 ? wallT(o) / 2 * Math.tan(Math.acos(Math.min(1, c)) / 2) : null; };
  for (const o of others) {
    const P = centerline(o), FO = frame(o);
    // the other wall's ends on this wall
    for (const e of [0, 1]) {
      const p = e ? P[P.length - 1] : P[0];
      if (F.off(p) > t / 2 + JOIN_EPS) continue;
      const sa = F.along(p); if (sa < -JOIN_EPS || sa > L + JOIN_EPS) continue;
      const dirO = FO.at(e ? FO.L : 0).t, hw = half(o, dirO, sa);
      if (sa < JOIN_EPS || sa > L - JOIN_EPS) { const z = sa < JOIN_EPS ? 0 : 1; const v = runsOn(o, e ? [-dirO[0], -dirO[1]] : dirO, z) ?? hw; ends[z] = Math.max(ends[z], v); near[z] = Math.max(near[z], v); }
      else if (!o.bulge && !o.via && !w.bulge && !w.via && Math.abs(cross(norm(dirO), F.at(sa).t)) < 0.05) body.push(curveOn(F, P, e, (t + wallT(o)) / 2, sa, 0, 1e9));      // a wall in line with this one: just its own length
      else if (o.bulge || o.via) body.push(curveOn(F, P, e, (t + wallT(o)) / 2, sa, wallT(o) / 2));
      else body.push([sa - hw, sa + hw]);
    }
    // this wall's ends on the other wall (an L or a T into it)
    for (const e of [0, 1]) {
      const p = e ? F.at(L).p : F.at(0).p, c = closest(P, p);
      if (c.d > wallT(o) / 2 + JOIN_EPS) continue;
      const so = FO.along(p), oe = so < JOIN_EPS ? 0 : so > FO.L - JOIN_EPS ? 1 : -1;
      if (oe >= 0) { const d0 = FO.at(oe ? FO.L : 0).t, on = runsOn(o, oe ? [-d0[0], -d0[1]] : d0, e); if (on != null) { ends[e] = Math.max(ends[e], on); near[e] = Math.max(near[e], on); continue; } }
      const dirO = FO.at(Math.max(0, Math.min(FO.L, FO.along(p)))).t, sin = Math.abs(cross(dirO, F.at(e ? L : 0).t));
      // This takes the wall to end on the other's centreline, and keeps back far too much where a thick column stands along the wall. 'near' is the same
      // end, but between two straight walls no further than the other's drawn outline really goes.
      const est = Math.min(wallT(o) * 2, wallT(o) / 2 / Math.max(0.25, sin)), c2 = isCurved(w) || isCurved(o) ? null : covers(F, t, w, o) || [e ? L : 0, e ? L : 0];
      ends[e] = Math.max(ends[e], est); near[e] = Math.max(near[e], c2 ? Math.min(est, Math.max(0, e ? L - c2[0] : c2[1])) : est);
    }
  }
  // what the estimate kept back for nothing: free again, except where any other wall stands (a third one it happened to hide)
  const taken = near.some((v, e) => v < ends[e] - GEO_EPS) ? others.map((o) => covers(F, t, w, o)).filter(Boolean) : null;
  return { F, L, ends, near, taken, body: body.sort((a, b) => a[0] - b[0]) };
}
// The free stretches of a wall, face to face: [a, b] pairs (cells along the wall).
// z: [from, to], how high the opening goes that asks, in inches: one that stands wholly over or under it is not in its way, as in Check (openClash). Not said: that of skip, the opening that is moved
// asDrawn: the older rule, kept for the glass of glass and curtain walls, so that no saved drawing changes by itself.
export const upTo = (o) => (o.sill != null || o.head != null ? [o.sill ?? 0, o.head ?? DOOR_CUT] : [0, DOOR_CUT]);
export function stretches(s, wallId, skip = null, asDrawn = false, z = null) {
  const fc = faces(s, wallId); if (!fc) return []; if (!z && skip) { const me = s.doors[skip] || s.wins?.[skip]; if (me) z = upTo(me); }
  const held = []; for (const o of [...Object.values(s.doors), ...Object.values(s.wins || {})]) if (o.wall === wallId && o.id !== skip && o.s != null && !isSolid(o) && !(z && (upTo(o)[0] >= z[1] - 0.01 || upTo(o)[1] <= z[0] + 0.01))) held.push(reachOf(s, o));
  for (const st of Object.values(s.stairs || {})) if (st.host?.wall === wallId && st.id !== skip) held.push([st.host.s - st.door / CELL_IN / 2, st.host.s + st.door / CELL_IN / 2]);      // the doors of a lift on this wall
  const runs = (ends, more) => {
    const blocks = [...fc.body, ...held, ...more].sort((a, b) => a[0] - b[0]), out = []; let cur = ends[0];
    for (const [a, b] of blocks) { if (a > cur) out.push([cur, a]); cur = Math.max(cur, b); }
    if (fc.L - ends[1] > cur) out.push([cur, fc.L - ends[1]]);
    return out.filter(([a, b]) => b - a > GEO_EPS);
  };
  const was = runs(fc.ends, []); if (asDrawn || !fc.taken) return was;
  // never less than before: what was free stays free, and what was kept back for nothing joins it
  const out = []; for (const [a, b] of [...was, ...runs(fc.near, fc.taken).map(([a, b]) => [a, Math.min(b, fc.L - fc.near[1])]).filter(([a, b]) => b - a > GEO_EPS)].sort((p, q) => p[0] - q[0])) { const z = out[out.length - 1]; if (z && a <= z[1] + GEO_EPS) z[1] = Math.max(z[1], b); else out.push([a, b]); }
  return out;
}
// Place an opening of a given width so its middle is as near sc as the wall allows.
// Snaps: to the middle of its free stretch (within tol), else to 2 in steps measured from the face before it.
// Returns { s, a, b, dims: [to the face before, to the face after], centred } or null if it fits nowhere on this wall.
export function placeOn(s, wallId, sc, width, { skip = null, tol = 0, free = false, body = isSolid(s.wins?.[skip]), z = null } = {}) {
  if (body) { const L = frame(s.walls[wallId]).L, x = Math.max(0, Math.min(L - width, sc - width / 2)), q = free ? x : Math.round(x / STEP) * STEP; return L < width - 1e-6 ? null : { s: q, a: 0, b: L, dims: [q, L - q - width], centred: false }; }      // a solid stands on the wall's face, over anything
  const runs = stretches(s, wallId, skip, false, z).filter(([a, b]) => b - a - 2 * JAMB >= width - 1e-9);
  if (!runs.length) return null;
  const want = sc - width / 2;
  const fit = (r) => Math.max(r[0] + JAMB, Math.min(r[1] - JAMB - width, want));
  const r = runs.reduce((best, r) => (Math.abs(fit(r) - want) < Math.abs(fit(best) - want) ? r : best));
  const lo = r[0] + JAMB, hi = r[1] - JAMB - width, mid = (r[0] + r[1] - width) / 2;
  let x = fit(r), centred = false;
  if (Math.abs(x - mid) <= tol) { x = mid; centred = true; }
  else if (!free) { x = r[0] + Math.round((x - r[0]) / STEP) * STEP; x = Math.max(lo, Math.min(hi, x)); }
  return { s: x, a: r[0], b: r[1], dims: [x - r[0], r[1] - x - width], centred };
}

// One side of an opening pulled along its wall to t: the other side stays where it is. end: 0 the side nearer the wall's start, 1 the far one; min, max, step in cells.
// It stops 2 in short of the next opening or wall. null: it lies on no wall
export function stretchTo(s, id, end, t, { min = 1, max = 80, step = 2 / CELL_IN } = {}) {
  const o = s.doors?.[id] || s.wins?.[id]; if (!o || !s.walls[o.wall]) return null; const L = frame(s.walls[o.wall]).L, solid = isSolid(s.wins?.[id]), run = solid ? [-JAMB, L + JAMB] : stretches(s, o.wall, id, false).find(([a, b]) => o.s + o.width / 2 > a && o.s + o.width / 2 < b), far = o.s + o.width; if (!run) return null;
  const room = end ? run[1] - JAMB - o.s : far - run[0] - JAMB, want = end ? t - o.s : far - t, width = Math.max(Math.min(min, o.width), Math.min(max, Math.max(room, o.width), Math.round(want / step) * step));
  return { s: end ? o.s : far - width, width, a: Math.max(0, run[0]), b: Math.min(L, run[1]) };
}

// ---------- geometry for drawing, cutting and checking ----------
export const LEAF_MAX = 48;      // inches: a wider door is hung as a pair (widest single leaf: IBC 1010.1.1, recalled, to verify)
// A door from its jambs: a = the jamb nearer the wall's start, b = the far one, side = the unit vector it opens toward.
export function doorShape(g, a, b, side) {
  const [hp, op] = g.hinge ? [b, a] : [a, b], leaf = dist(hp, op), c = norm(sub(op, hp));
  let nc = left(c); if (dot(nc, side) < 0) nc = mul(nc, -1);
  const tip = add(hp, mul(nc, leaf));
  const a0 = Math.atan2(nc[1], nc[0]), a1 = Math.atan2(c[1], c[0]);
  let da = a1 - a0; while (da > Math.PI) da -= 2 * Math.PI; while (da < -Math.PI) da += 2 * Math.PI;
  const arc = Array.from({ length: 13 }, (_, i) => { const t = a0 + (da * i) / 12; return [hp[0] + Math.cos(t) * leaf, hp[1] + Math.sin(t) * leaf]; });
  g.hingeP = hp; g.otherP = op; g.tip = tip; g.arc = arc; g.leaf = leaf;
  g.swingPoly = [hp, tip, add(op, mul(nc, leaf)), op];      // the square the leaf sweeps (kept clear of furniture)
  const xs = g.swingPoly.map((q) => q[0]), ys = g.swingPoly.map((q) => q[1]);
  g.swingRect = { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
  return g;
}

// one leaf, or a pair where it is wide: one hung on each jamb, meeting in the middle. What slides past itself is one thing
function hang(g, o, A, B, side) {
  if (o.width * CELL_IN <= LEAF_MAX || o.make?.opens === 'slide') { doorShape(g, A, B, side); return; }
  const M = mul(add(A, B), 0.5); g.hinge = 0; doorShape(g, A, M, side);
  const tw = doorShape({ hinge: 1 }, M, B, side), nc = norm(sub(g.tip, g.hingeP));
  g.twin = tw; g.swingPoly = [A, add(A, mul(nc, g.leaf)), add(B, mul(nc, g.leaf)), B]; boxed(g);
}
const boxed = (g) => { const xs = g.swingPoly.map((q) => q[0]), ys = g.swingPoly.map((q) => q[1]); g.swingRect = { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) }; };
// A door that does not swing keeps no room free for it: what slides stays in its wall, a leaf that folds comes out by half its width
function still(g, side) {
  for (const q of [g, g.twin]) if (q) { const n = norm(sub(q.tip, q.hingeP)), k = g.how === 'fold' ? q.leaf / 2 : 0; q.arc = [add(q.hingeP, mul(n, k)), add(q.otherP, mul(n, k)), q.otherP]; }
  const far = g.twin ? g.twin.hingeP : g.otherP, k = g.how === 'fold' ? g.leaf / 2 : 0; g.swingPoly = [g.hingeP, add(g.hingeP, mul(side, k)), add(far, mul(side, k)), far]; boxed(g);
}
// The door in a glazed opening that stands on the floor (an entrance): { width, head, swing } kept on the opening itself, in the middle of it. It is
// never wider than the opening less a frame each side, nor higher than where a shaped top begins. null: none, or no place for one.
// how high something this wide can stand in the middle of an outline drawn by hand; 0 where its foot does not reach the floor there
function roomFor(o, width) {
  const P = facets(outline(o), 0.05), m = o.width * 3, a = m - width * 3, b = m + width * 3; let top = o.head;
  for (const u of [a, m, b]) { const z = []; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; if ((p[0] <= u) !== (q[0] <= u)) z.push(p[1] + ((q[1] - p[1]) * (u - p[0])) / (q[0] - p[0])); } z.sort((x, y) => x - y); if (!z.length || z[0] > 0.05) return 0; top = Math.min(top, z[1]); }
  for (const [u, z] of P) if (u > a && u < b && z > 0.05) top = Math.min(top, z); return top;
}
export function doorIn(o) {
  if (!o.door || o.fill === 'none' || isSolid(o) || (o.sill ?? DEF_SILL) > 0.05) return null;
  const width = Math.min(o.door.width, o.width - 2 * FRAME), head = Math.min(o.door.head, shaped(o) && o.shape.k === 'arch' ? springOf(o) : o.shape?.k === 'free' ? roomFor(o, width) : o.head); if (width < 1 || head < 12) return null;
  return { id: `in:${o.id}`, wall: o.wall, s: o.s + (o.width - width) / 2, width, head, swing: o.door.swing ?? 1, hinge: 0, ...(o.deep != null ? { deep: o.deep } : {}) };
}
// where a shape is solid along a level line: [from, to] pairs
const acrossAt = (rings, z) => { const x = []; for (const r of rings) for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length]; if ((a[1] <= z) !== (b[1] <= z)) x.push(a[0] + ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1])); } x.sort((a, b) => a - b); return Array.from({ length: x.length >> 1 }, (_, i) => [x[2 * i], x[2 * i + 1]]); };
export const FRAME = 2 / CELL_IN;      // inches: the frame drawn round it, a drawing width, not a product's
// how much of its wall an opening takes, from face to face, all its outlines counted: [from, to] in cells
export function reachOf(s, o) { const w = s.walls[o.wall], f = w && o.outs?.length && !isSolid(o) ? formOf(o, wallT(w) * CELL_IN) : null; return f && !f.say ? [o.s + Math.min(0, f.lo / CELL_IN), o.s + Math.max(o.width, f.hi / CELL_IN)] : [o.s, o.s + o.width]; }
// The shape of an opening with more than one outline, made ready for its wall: { o, T, ok, why }. Where it can't be made the opening is cut plain, as its own
// outline, in every view and in the file, and why says what is wrong.
function shaping(s, w, F, o) {
  const T = wallT(w) * CELL_IN, b = { ...(o.base || o), s0: (o.base || o).s }, out = { o: b, T, ok: false, why: '' }; if (!b.outs?.length) return out;
  const fc = faces(s, o.wall), alone = (q) => {      // does it fit its wall, whatever stands beside it?
    const f = formOf(q, T); if (f.say) return { why: f.say }; const x = q.s0 + f.lo / CELL_IN, y = q.s0 + f.hi / CELL_IN;
    if (x < fc.ends[0] - 1e-4 || y > F.L - fc.ends[1] + 1e-4) return { why: 'it runs past the end of the wall' };
    return { x, y, why: fc.body.some(([p, q]) => (p + q) / 2 > x + 1e-6 && (p + q) / 2 < y - 1e-6) ? 'a wall stands in it' : '' };
  };
  const me = alone(b), { x, y } = me, mine = o.from?.id || o.id; if (me.why) return { ...out, why: me.why };
  const rest = [...Object.values(s.doors), ...Object.values(s.wins || {}).filter((q) => !isSolid(q))].filter((q) => q.wall === o.wall && q.id !== o.id && q.id !== mine && q.s != null).map((q) => ({ q, r: reachOf(s, q) }));
  for (const q of o.mates || []) if (q.wall === o.wall && q.id !== o.id && q.base) { const f = formOf(q.base, T); if (!f.say) rest.push({ q: q.base, r: [q.base.s + Math.min(0, f.lo / CELL_IN), q.base.s + Math.max(q.base.width, f.hi / CELL_IN)] }); }
  // Two flares may run into each other: the surfaces meet in a ridge. Neither may reach the other's own outline, and everything they run into on the way has to fit too
  const over = (a, c) => a[0] < c[1] - 1e-4 && a[1] > c[0] + 1e-4, own = (q) => [q.s, q.s + q.width], group = [{ q: b, r: [x, y] }];
  for (const g of group) for (const n of rest) {
    if (!over(g.r, n.r) || g.q === n.q) continue; if (!JOINS || !n.q.outs?.length || over(g.r, own(n.q)) || over(n.r, own(g.q)) || alone({ ...n.q, s0: n.q.s }).why) return { ...out, why: 'it runs into the opening beside it' };
    if (!group.includes(n)) group.push(n);
  }
  const meets = rest.filter((n) => over([x, y], n.r)), between = (a, c) => (a.r[1] + c.r[0]) / 2, line = (n) => (n.q.s < b.s0 ? between(n, { r: [x, y] }) : between({ r: [x, y] }, n));
  if (meets.length) b.near = meets.map((n) => ({ o: { ...n.q, s0: n.q.s }, du: (n.q.s - b.s0) * CELL_IN }));
  // an inch of plain wall each side, or half of what there is
  const lo = Math.max(fc.ends[0], ...rest.filter(({ r }) => r[1] <= x + 1e-4).map(({ r }) => (r[1] + x) / 2)), hi = Math.min(F.L - fc.ends[1], ...rest.filter(({ r }) => r[0] >= y - 1e-4).map(({ r }) => (r[0] + y) / 2)), L0 = meets.filter((n) => n.q.s < b.s0).map(line), H0 = meets.filter((n) => n.q.s > b.s0).map(line);
  const wide = [L0.length ? Math.max(...L0) : x - Math.max(0, Math.min(1, (x - lo) * CELL_IN)) / CELL_IN, H0.length ? Math.min(...H0) : y + Math.max(0, Math.min(1, (hi - y) * CELL_IN)) / CELL_IN];
  b.pad = [(x - wide[0]) * CELL_IN, (wide[1] - y) * CELL_IN]; return { ...out, ok: true, wide, reach: [x, y] };
}
// The corner at one end of a wall, seen along one of its faces: where that face meets the next one, and how to go on along it.
// { at: how far along the wall the two faces meet, m: the tangent of half the turn, to(u, d): a place on the next wall's face, w, side, L: how much of it there is,
// G: its frame, k: the end one walks towards, from: how far along it one starts }, in cells. A curved wall can be gone on to, or left, where it runs on without a bend
function nextFace(s, w, F, e, side) {
  const bent = !!(F.arc || F.spline), E = F.at(e ? F.L : 0), P = E.p, a = mul(E.t, e ? 1 : -1), N = mul(E.n, side), left_ = Math.sign(cross(a, N)); let best = null;
  for (const o of peers(s, w)) {
    if (o.id === w.id || o.kind) continue; const G = frame(o), C = centerline(o); for (const k of [0, 1]) { const end = C[k ? C.length - 1 : 0], b0 = sub(end, P), l = Math.hypot(...b0); if (l < 0.5) continue; if (G.arc || G.spline ? dist(C[k ? 0 : C.length - 1], P) > JOIN_EPS : G.off(P) > JOIN_EPS || G.along(P) < -JOIN_EPS || G.along(P) > G.L + JOIN_EPS) continue;
      const b = G.arc || G.spline ? mul(G.at(k ? 0 : G.L).t, k ? 1 : -1) : norm(b0), turn = (Math.atan2(dot(b, N), -dot(b, a)) + 2 * Math.PI) % (2 * Math.PI); if (turn > 0.02 && (!best || turn < best.turn)) best = { turn, b, l, o, G, k }; } }
  if (!best) return { why: 'it runs past the end of the wall, and no wall joins there to go round on to' };
  if (bent || best.G.arc || best.G.spline) {
    const { G, o, k } = best, q = k ? 0 : G.L; if (Math.abs(best.turn - Math.PI) > 0.01) return { why: 'a curved wall meets the next one at an angle there, and a body can only follow a curve that runs on without a bend' };
    if (Math.abs(wallT(o) - wallT(w)) > 1e-6) return { why: 'the wall it runs on to is not as thick' }; if (!(G.arc || G.spline) && Math.min(dist(G.at(0).p, P), dist(G.at(G.L).p, P)) > JOIN_EPS) return { why: 'a curved wall runs into the middle of another there' };
    const sd = dot(N, G.at(q).n) > 0 ? 1 : -1; return { at: e ? F.L : 0, m: 0, w: o, side: sd, L: G.L, G, k, from: q, to: (u, d) => { const f = G.at(q + (k ? u : -u)); return add(f.p, mul(f.n, sd * (wallT(o) / 2 + d))); } };
  }
  const { b, l, o, G } = best, th = best.turn - Math.PI, NB = mul([-b[1], b[0]], left_), hA = wallT(w) / 2, hB = wallT(o) / 2; if (Math.abs(th) > 2.7) return { why: 'the corner is too sharp to go round' };
  const across = dot(a, NB); if (Math.abs(across) < 1e-3 && Math.abs(hA - hB) > 1e-6) return { why: 'the wall it runs on to is not as thick' };
  const x = Math.abs(across) < 1e-3 ? 0 : (hB - hA * dot(N, NB)) / across, y = x * dot(a, b) + hA * dot(N, b), c = add(P, add(mul(a, x), mul(N, hA)));
  return { at: e ? F.L + x : -x, m: Math.abs(th) < 1e-3 ? 0 : Math.tan(th / 2), to: (u, d) => add(c, add(mul(b, u), mul(NB, d))), w: o, side: dot(NB, G.at(0).n) > 0 ? 1 : -1, L: l - y, G, k: best.k, from: G.along(c) };
}
// the openings of a wall as solids that stand out from one of its faces, far inches: what a solid there is cut by. In inches, where they are in the plan
function cutters(s, w, side, far) {
  const F = frame(w), T = wallT(w) * CELL_IN, out = [];
  for (const [q, kind] of [...Object.values(s.wins || {}).filter((q) => !isSolid(q)).map((q) => [q, 'window']), ...Object.values(s.doors).map((q) => [q, 'door'])]) {
    if (q.wall !== w.id || q.s == null) continue; const g = openingGeom(s, q, kind); if (!g?.valid) continue;
    const W = q.width * CELL_IN, P = kind === 'door' ? [[0, 0], [W, 0], [W, q.up ? q.head : 80], [0, q.up ? q.head : 80]] : g.form?.ok ? formOf(g.form.o, g.form.T).L.at(side === 1 ? 0 : T) : facets(outline(q), 0.05), m = plate(P, [], -1, far); if (m.say) continue;
    const us = P.map((p) => p[0]), o = { s0: q.s, side }, to = onFace(F, o, T); out.push(mapped(split(m, 0, bends(F, o, Math.min(...us), Math.max(...us))), (p) => { const r = to(p); return [r[0] * CELL_IN, r[1] * CELL_IN, r[2]]; }));
  }
  return out;
}
// The body itself, in inches where it stands in the plan: { m, foot }, or { say }
function standsAs(s, q, w, F, f, T) {
  const side = q.side === -1 ? -1 : 1, far = Math.max(...f.L.list.map((e) => e.d)), to = onFace(F, q, T), inches = (r, z) => [r[0] * CELL_IN, r[1] * CELL_IN, z], flat = bodyOf(q, bends(F, q, f.lo, f.hi)); if (flat.say) return flat;
  const lo = q.s0 + f.lo / CELL_IN, hi = q.s0 + f.hi / CELL_IN, on = [[w, side]]; let list = [flat], near = flat; const past = [];
  if (q.round && JOINS) for (const e of [0, 1]) {
    if (e ? hi <= F.L + 1e-6 : lo >= -1e-6) continue; const sg = e ? 1 : -1, end = e ? f.hi : f.lo; let c = nextFace(s, w, F, e, side), U = (c.at - q.s0) * CELL_IN, rest = near, first = true, lay = null;
    // from wall to wall: at each corner what is left goes on, and the part before it stays. u goes on being counted along the faces
    for (let n = 0; rest; n++) {
      if (c.why) return { say: c.why }; if (n > 40) return { say: 'it runs round too many corners' }; const r = folded(rest, U, sg, c.m); if (r.say) return r; if (first) near = r.near; else if (r.near) past.push(lay(r.near)); first = false; if (!r.past) break;
      const at = c, U0 = U; lay = (m) => { const us = at.G.arc || at.G.spline ? bends(at.G, { s0: 0 }, 0, at.G.L * CELL_IN).map((x) => U0 + sg * Math.abs(x - at.from * CELL_IN)).sort((x, y) => x - y) : []; return mapped(split(m, 0, us), ([u, d, z]) => inches(at.to((sg * (u - U0)) / CELL_IN, d / CELL_IN), z)); };
      on.push([c.w, c.side]); rest = r.past; if ((sg * (end - U)) / CELL_IN <= c.L + 1e-6) { past.push(lay(rest)); break; }
      const go = nextFace(s, c.w, c.G, c.k, c.side); if (!go.why) { const run = (go.at - c.from) * (c.k ? 1 : -1); if (run < 1e-6) return { say: 'there is no room on the wall between two corners' }; U = U0 + sg * run * CELL_IN; } else if (/past the end/.test(go.why)) go.why = 'it runs past the end of the wall round the corner'; c = go;
    }
  }
  list = [...(near ? [mapped(near, (p) => { const r = to(p); return inches(r, r[2]); })] : []), ...past]; let m = past.length ? joined(list) : list[0]; if (!m || m.say) return m || { say: 'nothing is left of it' };
  if (q.through && JOINS) { m = minus(m, on.flatMap(([x, k]) => cutters(s, x, k, far + 1))); if (m.say) return m; if (!m.t.length) return { say: 'the openings take all of it away' }; }
  return { m, foot: past.length ? shadow(m).map((r) => r.map(([x, y]) => [x / CELL_IN, y / CELL_IN])) : null };
}
// what a body depends on besides itself: the walls, and what is in them when they cut it
const around = (s, q, w) => JSON.stringify([w, q.round && peers(s, w), q.through && [Object.values(s.wins || {}).filter((o) => !isSolid(o)), Object.values(s.doors)]]);
// a body that stands on a face of a wall: { form, foot: its outline from above, cut: its outline at 4 ft }
// A recess in a face of a wall, and what is taken out of it: a mesh in inches in the plan, from a hair before the face to its back
function nicheMesh(s, o, w, F) {
  const T = wallT(w) * CELL_IN, face = faceOf(s, o), q = { ...o, s0: o.s, ...(face ? { face } : {}) }, f = formOf(q, 0); if (f.say) return f; return kept(`niche${JSON.stringify([q, w])}`, () => { const m = solidOf(f.L, -0.02, Math.max(...f.L.list.map((e) => e.d))), to = onFace(F, q, T); return m.say ? m : mapped(split(m, 0, bends(F, q, f.lo, f.hi)), (p) => { const r = to(p); return [r[0] * CELL_IN, r[1] * CELL_IN, r[2]]; }); });
}
function nicheGeom(s, o, w, F) {
  const T = wallT(w) * CELL_IN, f = formOf({ ...o, s0: o.s }, 0), m = f.say ? f : o.s + f.lo / CELL_IN < -1e-4 || o.s + f.hi / CELL_IN > F.L + 1e-4 ? { say: 'it runs past the end of the wall' } : nicheMesh(s, o, w, F), why = m.say || noNiche(s, o) || '', M = F.at(o.s + o.width / 2), k = ((o.side === -1 ? -1 : 1) * T) / 2 / CELL_IN;
  const g = { id: o.id, kind: 'niche', wall: o.wall, s0: o.s, s1: o.s + o.width, width: o.width, t: wallT(w), valid: !why, form: { o: { ...o, s0: o.s, face: faceOf(s, o) }, T, ok: !why, why }, sill: o.sill, head: o.head, mid: add(M.p, mul(M.n, k)), n: M.n, z: [o.sill, o.head], cut: [] }; g.P = [0, 1].map((e) => { const p = F.at(o.s + e * o.width); return add(p.p, mul(p.n, k)); });
  if (o.look?.color) g.look = o.look; if (m.say) { g.foot = [[...g.P, ...[...g.P].reverse()]]; return g; } g.z = [f.z0, f.z1]; g.foot = shadow(m).map((r) => r.map(([x, y]) => [x / CELL_IN, y / CELL_IN])); if (!why) g.body = m; return g;
}
// a panel, less the niches cut in it
function dented(s, o, F, w, m) { const L = m.say ? [] : dentsIn(s, o).filter((q) => !noNiche(s, q)).map((q) => nicheMesh(s, q, w, F)).filter((q) => !q.say); if (!L.length || !JOINS) return m; const r = minus(m, L); return r.say ? m : r; }
function solidGeom(s, o, w, F) {
  if (isNiche(o)) return nicheGeom(s, o, w, F); const held = !!within(s, o);      // held: it stands on the back of a niche
  const T = wallT(w) * CELL_IN, q = { ...o, s0: o.s, ...(held ? { held, face: faceOf(s, o) } : {}) }, f = formOf(q, 0), B = f.say ? f : !(o.round && JOINS) && (o.s + f.lo / CELL_IN < -1e-4 || o.s + f.hi / CELL_IN > F.L + 1e-4) ? { say: 'it runs past the end of the wall' } : kept(`body${JSON.stringify(q)}${around(s, q, w)}${JSON.stringify(dentsIn(s, o).map((d) => [d, faceOf(s, d), noNiche(s, d)]))}`, () => { const b = standsAs(s, q, w, F, f, T); return b.say ? b : { ...b, m: dented(s, o, F, w, b.m) }; }), why = B.say || '', g = { id: o.id, kind: 'solid', wall: o.wall, s0: o.s, s1: o.s + o.width, width: o.width, t: wallT(w), valid: !why, form: { o: q, T, ok: !why, why }, sill: o.sill, head: o.head };
  const M = F.at(o.s + o.width / 2), far = Math.max(0, ...(o.outs || []).map((e) => e.d)), k = (o.side === -1 ? -1 : 1) * (T / 2 + far / 2) / CELL_IN; g.mid = add(M.p, mul(M.n, k)); g.n = M.n; g.P = [0, 1].map((e) => { const p = F.at(o.s + e * o.width); return add(p.p, mul(p.n, k)); });
  if (o.look?.color) g.look = o.look; if (why) { g.foot = [[...g.P].flatMap((p, i) => { const n = F.at(o.s + i * o.width).n, h = far / 2 / CELL_IN; return i ? [add(p, mul(n, h)), add(p, mul(n, -h))] : [add(p, mul(n, -h)), add(p, mul(n, h))]; })]; g.cut = []; return g; }
  g.body = B.m; if (B.foot) g.foot = B.foot; else {      // its outline from above: how far it reaches each way at every depth, bent with the wall
    const D = f.L.list.flatMap((q, i, all) => (i ? [1, 2, 3, 4, 5, 6].map((k) => all[i - 1].d + ((q.d - all[i - 1].d) * k) / 6) : [q.d])), E = D.map((d) => { const u = f.L.at(d).map((p) => p[0]); return [d, Math.min(...u), Math.max(...u)]; }), to = onFace(F, q, T), a = E[0], b = E[E.length - 1], along = (d, u0, u1) => [u0, ...bends(F, q, Math.min(u0, u1), Math.max(u0, u1)).sort((x, y) => (u1 - u0) * (x - y)), u1].map((u) => [u, d]);
    g.foot = [[...along(a[0], a[1], a[2]), ...E.slice(1, -1).map(([d, , hi]) => [hi, d]), ...along(b[0], b[2], b[1]), ...E.slice(1, -1).reverse().map(([d, lo]) => [lo, d])].map(([u, d]) => to([u, d, 0]).slice(0, 2))];
  } g.cut = f.z0 < 48 && f.z1 > 48 ? sliceAt(g.body, 48).map((r) => r.map(([x, y]) => [x / CELL_IN, y / CELL_IN])) : []; g.z = [f.z0, f.z1]; return g;
}
export function openingGeom(s, o, kind) {
  const w = s.walls[o.wall]; if (!w || o.s == null) return null;
  const F = frame(w), t = wallT(w), s0 = o.s, s1 = o.s + o.width; if (isSolid(o)) return solidGeom(s, o, w, F);
  // valid: on the wall, and not across a wall that tees into it (its centreline). An opening that runs into a joined
  // wall's thickness is allowed and simply stops at that wall's face (walls.js trims it), as plans always have.
  const fc = faces(s, o.wall);
  const valid = s0 >= -1e-6 && s1 <= F.L + 1e-6 && !fc.body.some(([a, b]) => { const c = (a + b) / 2; return s0 < c - 1e-6 && s1 > c + 1e-6; });
  const mid = F.at((s0 + s1) / 2), A = F.at(s0).p, B = F.at(s1).p;
  const g = { id: o.id, kind, wall: o.wall, s0, s1, width: o.width, valid, P: subPath(F, s0, s1), Pg: facetPiece(centerline(w), s0, s1), cut: band(F, s0, s1, t * 2), mid: mid.p, n: mid.n, t };
  // the stretch of each wall hidden inside this one that the opening goes through
  g.also = buried(s, w).map((b) => { const f = frame(b), u = [f.along(A), f.along(B)], a = Math.max(0, Math.min(...u)), z = Math.min(f.L, Math.max(...u)); return { id: b.id, s0: a, s1: z, P: facetPiece(centerline(b), a, z) }; }).filter((x) => x.s1 - x.s0 > GEO_EPS);
  // on a square wall the grid analysis also gets the old axis form: v (vertical), c (the line), lo..hi (along it)
  const ax = !isCurved(w) && (w.x1 === w.x2 || w.y1 === w.y2);
  if (ax) { g.v = w.x1 === w.x2; g.c = g.v ? w.x1 : w.y1; const u = g.v ? [A[1], B[1]] : [A[0], B[0]]; g.lo = Math.min(...u); g.hi = Math.max(...u); }
  // how much wall is free beside it and over it, in inches: what trim, a sill and a lintel may take. Between two openings each has half. free: the same on the outer face, where a wall that meets it on the inside is in nobody's way
  if (kind !== 'solid') { let l = s0 - fc.near[0], r = F.L - fc.near[1] - s1, l0 = s0, r0 = F.L - s1, over = Infinity; const gap = [l, r]; const lo = kind === 'door' ? 0 : o.sill ?? DEF_SILL, hi = o.head ?? (kind === 'door' ? DOOR_CUT : DEF_HEAD); for (const [a, b] of fc.body) { if (b <= s0 + 1e-6) { l = Math.min(l, s0 - b); gap[0] = Math.min(gap[0], s0 - b); } if (a >= s1 - 1e-6) { r = Math.min(r, a - s1); gap[1] = Math.min(gap[1], a - s1); } } for (const q of [...Object.values(s.doors || {}), ...Object.values(s.wins || {})]) { if (q.wall !== o.wall || q.id === o.id || q.s == null || isSolid(q)) continue; const [z0, z1] = upTo(q), e = q.s + q.width; if (e > s0 && q.s < s1) { if (z0 >= hi - 0.01) over = Math.min(over, z0 - hi); continue; } if (z0 > hi + 8 || z1 < lo - 4) continue; if (e <= s0 + 1e-6) { gap[0] = Math.min(gap[0], s0 - e); l = Math.min(l, (s0 - e) / 2); l0 = Math.min(l0, (s0 - e) / 2); } else if (q.s >= s1 - 1e-6) { gap[1] = Math.min(gap[1], q.s - s1); r = Math.min(r, (q.s - s1) / 2); r0 = Math.min(r0, (q.s - s1) / 2); } } g.room = [Math.max(0, l * CELL_IN), Math.max(0, r * CELL_IN)]; g.free = [Math.max(0, l0 * CELL_IN), Math.max(0, r0 * CELL_IN)]; g.over = over; if (kind === 'door') g.gap = gap.map((v) => Math.max(0, v * CELL_IN)); if (o.make) g.make = o.make; if (kind === 'door' && o.head != null) g.head = o.head; if (o.from) g.from = o.from; if (o.lift) g.lift = o.lift; }
  if (o.off) for (const p of [A, B]) { const n = F.at(p === A ? s0 : s1).n; p[0] += n[0] * o.off; p[1] += n[1] * o.off; }      // a door that stands with its glass, off the wall's middle
  if (kind === 'door') { g.swing = o.swing; g.hinge = o.hinge; if (o.glass) g.glazed = true; if (o.look) g.look = o.look; if (o.hide) g.bare = true; const side = mul(mid.n, o.swing >= 0 ? 1 : -1);
    if (o.up === 'slider') slideShape(s, g, o, side);
    else if (o.up) {      // on a curved wall the way in is square to the door, not to the middle of the wall
      const u = norm(sub(B, A)), n = [-u[1], u[0]], sq = isCurved(w) ? (n[0] * side[0] + n[1] * side[1] >= 0 ? n : mul(n, -1)) : side; let bow = 0;
      if (isCurved(w)) for (const p of g.P) { const d = (p[0] - A[0]) * sq[0] + (p[1] - A[1]) * sq[1]; if (Math.abs(d) > Math.abs(bow)) bow = d; } garageShape(g, o, A, B, sq, bow);
    }
    else if (besideOf(o).some((x) => x) && leafIn(o).width > 1) { const [l, r, over] = besideOf(o), q = leafIn(o); g.top = (o.head ?? DOOR_CUT) - over; hang(g, q, F.at(s0 + l / CELL_IN).p, F.at(s1 - r / CELL_IN).p, side); }
    else hang(g, o, A, B, side);
    if (archDoor(o)) { g.shape = o.shape; g.head = o.head ?? DOOR_CUT; }
    g.how = !o.up && o.make?.opens || null; if (g.how && g.how !== 'swing') still(g, side);
  }
  else {

    g.sill = o.sill ?? DEF_SILL; g.head = o.head ?? DEF_HEAD; g.glaze = o.glaze || 'curved'; if (shaped(o)) g.shape = o.shape; if (o.fill === 'none') g.fill = 'none'; const d = doorIn(o); if (d) g.door = d;
    // the glass: one pane following the wall, or straight panes from jamb to jamb
    if (g.glaze === 'flat' || !(F.arc || F.spline)) { const n = F.arc || F.spline ? Math.max(1, Math.ceil(o.width / PANE_MAX - 1e-9)) : 1; const pts = Array.from({ length: n + 1 }, (_, i) => F.at(s0 + (o.width * i) / n).p); g.panes = pts.slice(1).map((p, i) => [pts[i], p]); }
    else g.panes = [g.P];
    if (o.outs?.length || o.deep != null || o.frame || o.base) {
      const f = (g.form = shaping(s, w, F, o)), T = f.T, own = g.panes, k = (T / 2 - glassAt(f.o, T)) / CELL_IN; if (k) g.panes = own.map((pn) => pn.map((p) => add(p, mul(F.at(F.along(p)).n, k))));
      if (f.ok && valid) {
        g.cut = band(F, f.wide[0], f.wide[1], t * 2); if (g.v != null) { const u = f.wide.map((q) => F.at(q).p[g.v ? 1 : 0]); g.lo = Math.min(...u); g.hi = Math.max(...u); }
        // the plan is cut 4 ft up, or where the opening is if that is higher or lower
        const up = f.o.lift || 0, z = up + Math.max(g.sill + 1, Math.min(48, g.head - 1)), m = wallRound({ ...f.o, lift: z - 1 }, T, 2, bends(F, f.o, ...spanOf(f.o, T))); if (!m.say) g.jamb = sliceAt(m, 1).map((r) => r.map(([u, d]) => inWall(F, f.o, T)([u, d, 0]).slice(0, 2)));
      }
      if (f.o.frame && o.fill !== 'none') { const z = (f.o.lift || 0) + Math.max(g.sill + 1, Math.min(48, g.head - 1)), d0 = depthOf(f.o, T, 'post'); g.bars = framed(f.o, g.door).filter((p) => !['pane', 'rail', 'leaf'].includes(p.kind)).flatMap((p) => acrossAt([p.outer, ...p.holes], z).map(([a, b]) => { const at = inWall(F, f.o, T), d = p.kind === 'leaf' ? depthOf(f.o, T, 'leaf') : d0; return [at([a, d[0], 0]), at([b, d[0], 0]), at([b, d[1], 0]), at([a, d[1], 0])].map((q) => q.slice(0, 2)); })); }
    }
  }
  return g;
}

// ---------- reading old plans ----------
// Doors used to be stored on square walls as 'at' (cells from the wall's low end) with swing along +x/+y and hinge at
// the low end. Convert to distance from the wall's start, swing to the wall's left, hinge at the start-side jamb.
export function fromAxisDoor(w, d) {
  if (d.s != null || d.at == null || !w) return d;
  const v = w.x1 === w.x2, start = v ? w.y1 : w.x1, end = v ? w.y2 : w.x2, fwd = end >= start, L = Math.abs(end - start);
  const s = fwd ? d.at : L - d.at - d.width;
  const dir = v ? [0, Math.sign(end - start)] : [Math.sign(end - start), 0], old = v ? [d.swing ?? 1, 0] : [0, d.swing ?? 1];
  const out = { ...d, s, swing: dot(old, left(dir)) >= 0 ? 1 : -1, hinge: fwd ? (d.hinge ?? 0) : 1 - (d.hinge ?? 0) };
  delete out.at; return out;
}

// ---------- tangents ----------
// The bulge (sagitta, cells, + to the left) that makes an arc from a to b leave a in direction ta (or arrive at b
// travelling in direction tb). Returns null if no arc can (the direction points back past the chord).
export function tangentBulge(a, b, ta, tb = null) {
  const c = dist(a, b); if (c < GEO_EPS) return null;
  const d = norm(sub(b, a)), n = left(d);
  const alpha = ta ? Math.atan2(dot(ta, n), dot(ta, d)) : Math.atan2(-dot(tb, n), dot(tb, d));
  if (Math.abs(alpha) > Math.PI * 0.95) return null;
  return (c / 2) * Math.tan(alpha / 2);
}
// a wall's direction of travel at its start (end 0) or end (end 1), exact on curves
export function travelAt(w, end) { const F = frame(w); return F.at(end ? F.L : 0).t; }
// Bulges that make wall w tangent to the walls joined at its ends: [{ end, bulge, with }]
export function tangentOptions(s, w) {
  const a = [w.x1, w.y1], b = [w.x2, w.y2], out = [];
  for (const o of peers(s, w)) {
    if (o.id === w.id) continue;
    for (const e of [0, 1]) {
      const p = e ? [o.x2, o.y2] : [o.x1, o.y1];
      // o's travel direction into the shared point, continued
      const into = e ? travelAt(o, 1) : mul(travelAt(o, 0), -1);
      if (dist(p, a) < JOIN_EPS) { const k = tangentBulge(a, b, into); if (k != null) out.push({ end: 0, bulge: k, with: o.id }); }
      if (dist(p, b) < JOIN_EPS) { const k = tangentBulge(a, b, null, mul(into, -1)); if (k != null) out.push({ end: 1, bulge: k, with: o.id }); }
    }
  }
  return out;
}

// ---------- round a corner ----------
// Two walls meeting end to end at p (wall a's end ea, wall b's end eb). Pull each end back by T along its wall and
// join them with an arc tangent to both. Returns the ops (as a batch) or null if the walls are too short or curved.
export function filletOps(s, aId, ea, bId, eb, T, id) {
  const A = s.walls[aId], B = s.walls[bId]; if (!A || !B || isCurved(A) || isCurved(B) || T <= GEO_EPS) return null;
  const pa = ea ? [A.x2, A.y2] : [A.x1, A.y1], qa = ea ? [A.x1, A.y1] : [A.x2, A.y2];
  const pb = eb ? [B.x2, B.y2] : [B.x1, B.y1], qb = eb ? [B.x1, B.y1] : [B.x2, B.y2];
  if (dist(pa, pb) > JOIN_EPS) return null;
  const ua = norm(sub(qa, pa)), ub = norm(sub(qb, pb));   // from the corner along each wall
  if (Math.abs(cross(ua, ub)) < 0.05) return null;          // straight on: nothing to round
  if (T > dist(pa, qa) - GEO_EPS || T > dist(pb, qb) - GEO_EPS) return null;
  if (T > roomBeforeOpening(s, aId, ea) + 1e-9 || T > roomBeforeOpening(s, bId, eb) + 1e-9) return null;
  const r6 = (v) => Math.round(v * 1e6) / 1e6;
  const ta = add(pa, mul(ua, T)), tb = add(pb, mul(ub, T));
  const bulge = tangentBulge(ta, tb, mul(ua, -1)); if (bulge == null) return null;
  const set = (e, p) => (e ? { x2: r6(p[0]), y2: r6(p[1]) } : { x1: r6(p[0]), y1: r6(p[1]) });
  const half = Math.acos(Math.max(-1, Math.min(1, dot(ua, ub)))) / 2, R = T * Math.tan(half);
  return { R, ta, tb, op: { t: 'batch', label: `Rounded a corner, radius ${Math.round(R * CELL_IN)} in`, ops: [
    { t: 'editWall', id: aId, set: set(ea, ta), carry: false },
    { t: 'editWall', id: bId, set: set(eb, tb), carry: false },
    { t: 'addWall', id, x1: r6(ta[0]), y1: r6(ta[1]), x2: r6(tb[0]), y2: r6(tb[1]), bulge, ...(A.thick != null ? { thick: A.thick } : {}), ...(A.height != null ? { height: A.height } : {}), ...(A.made ? { made: A.made } : {}), ...(A.kind && A.kind === B.kind ? { kind: A.kind } : {}), ...(A.look ? { look: A.look } : {}) },
  ] } };
}

// A curve that turns the corner between two straight walls: the two walls, the corner they would meet at, and the radius it
// has (exact: true only when it is an arc tangent to both; else the radius whose arc has the same middle). Null when it
// is not one.
export function cornerOf(s, id) {
  const w = s.walls[id]; if (!w || !isCurved(w) || dist([w.x1, w.y1], [w.x2, w.y2]) < GEO_EPS) return null;
  const at = [0, 1].map((e) => {
    const p = e ? [w.x2, w.y2] : [w.x1, w.y1], hit = [];
    for (const o of peers(s, w)) if (o.id !== id) for (const oe of [0, 1]) if (dist(oe ? [o.x2, o.y2] : [o.x1, o.y1], p) < JOIN_EPS) hit.push({ o, oe });
    return hit.length === 1 && !isCurved(hit[0].o) ? { id: hit[0].o.id, e: hit[0].oe, p: hit[0].oe ? [hit[0].o.x2, hit[0].o.y2] : [hit[0].o.x1, hit[0].o.y1], far: hit[0].oe ? [hit[0].o.x1, hit[0].o.y1] : [hit[0].o.x2, hit[0].o.y2] } : null;
  });
  if (!at[0] || !at[1] || at[0].id === at[1].id) return null;
  const [A, B] = at; for (const X of at) X.u = norm(sub(X.far, X.p));
  const k = cross(A.u, B.u); if (Math.abs(k) < 0.05) return null;
  const d = sub(B.p, A.p), q = add(A.p, mul(A.u, cross(d, B.u) / k));          // where the two lines cross
  for (const X of at) { X.t = dot(sub(X.p, q), X.u); X.max = dot(sub(X.far, q), X.u); if (X.t < GEO_EPS) return null; }
  const half = Math.acos(Math.max(-1, Math.min(1, dot(A.u, B.u)))) / 2, F = frame(w), m = F.at(F.L / 2).p;
  const exact = !!w.bulge && Math.abs(A.t - B.t) < 1e-4 && Math.abs(w.bulge - (tangentBulge(A.p, B.p, mul(A.u, -1)) ?? NaN)) < 1e-4;
  return { A, B, q, half, exact, R: exact ? A.t * Math.tan(half) : dist(m, q) / (1 / Math.sin(half) - 1) };
}
// Give that corner a true radius (cells): the curve becomes the arc tangent to both walls, which keep their lines and
// grow or shrink to meet it. Returns { op } or { why }.
export function cornerRadiusOp(s, id, R) {
  const c = cornerOf(s, id); if (!c) return { why: 'This curve does not join two straight walls' };
  const T = R / Math.tan(c.half), r6 = (v) => Math.round(v * 1e6) / 1e6; if (!(R > GEO_EPS)) return { why: 'Type a radius' };
  if ([...Object.values(s.doors), ...Object.values(s.wins || {})].some((o) => o.wall === id)) return { why: 'Take the door or window out of the corner first' };
  for (const X of [c.A, c.B]) { if (T > X.max - 0.5) return { why: 'The walls are too short for that radius' }; if (T > X.t + roomBeforeOpening(s, X.id, X.e) + 1e-9) return { why: 'That radius would cut into a door or window' }; }
  const a = add(c.q, mul(c.A.u, T)).map(r6), b = add(c.q, mul(c.B.u, T)).map(r6), bulge = tangentBulge(a, b, mul(c.A.u, -1)); if (bulge == null) return { why: 'No arc fits there' };
  const end = (X, p) => ({ t: 'editWall', id: X.id, set: X.e ? { x2: p[0], y2: p[1] } : { x1: p[0], y1: p[1] }, carry: false });
  return { op: { t: 'batch', label: `Corner radius ${Math.round(R * CELL_IN * 100) / 100} in`, ops: [end(c.A, a), end(c.B, b),
    { t: 'editWall', id, set: { x1: a[0], y1: a[1], x2: b[0], y2: b[1], bulge, via: [] } }] } };
}

// How far a wall can be cut back from one end before it reaches a door or window (leaving the 2 in jamb).
export function roomBeforeOpening(s, wallId, end) {
  const w = s.walls[wallId]; if (!w) return 0;
  const L = frame(w).L; let room = Infinity;
  for (const o of [...Object.values(s.doors), ...Object.values(s.wins || {})]) if (o.wall === wallId && o.s != null && !(o.fill === 'solid' && o.round))      // a solid told to go round the corner goes on past the end
    room = Math.min(room, end ? L - reachOf(s, o)[1] - JAMB : reachOf(s, o)[0] - JAMB);
  return room;
}
// The largest corner a fillet can take before it would cut into either wall's doors or windows.
export function filletLimit(s, aId, ea, bId, eb) { return Math.min(roomBeforeOpening(s, aId, ea), roomBeforeOpening(s, bId, eb)); }

// convex polygon vs axis rectangle (separating axes)
export function polyHitsRect(poly, R) {
  const rp = [[R.x, R.y], [R.x + R.w, R.y], [R.x + R.w, R.y + R.h], [R.x, R.y + R.h]];
  const axes = [[1, 0], [0, 1]];
  for (let i = 0; i < poly.length; i++) { const a = poly[i], b = poly[(i + 1) % poly.length]; const e = sub(b, a); if (Math.hypot(e[0], e[1]) > 1e-9) axes.push(left(e)); }
  for (const ax of axes) {
    const pr = (pts) => { let lo = Infinity, hi = -Infinity; for (const q of pts) { const v = dot(q, ax); lo = Math.min(lo, v); hi = Math.max(hi, v); } return [lo, hi]; };
    const [a0, a1] = pr(poly), [b0, b1] = pr(rp), tol = 1e-9 * Math.hypot(ax[0], ax[1]);
    if (a1 <= b0 + tol || b1 <= a0 + tol) return false;
  }
  return true;
}
