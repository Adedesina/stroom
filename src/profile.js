// profile.js: the true outline of an opening, as seen square on to its wall (2026-12-20).
//
// An opening keeps width (cells), sill and head (inches) as before. shape says what its top looks like:
//   none                      a rectangle (every drawing made before this stays exactly as it was)
//   { k: 'arch', rise }       rise (inches) from the spring line to the crown. head is the crown. A rise of half the width is a
//                             semicircle, less is a segment of a circle, more is half an ellipse
//   { k: 'free', v }         any closed outline, drawn or edited by hand: corners as below, each with an id, in the opening's own box (0..1 along, 0..1 up),
//                             so it follows a new width, sill or head. Its box is always exactly the opening's
//   { k: 'cut', v }           a piece of a bigger outline, as corners (see outline below): what an opening from another level leaves here
// fill: 'glass' (as before) or 'none' (an open arch).
//
// Here u runs along the wall from the opening's start and z is the height above the level's floor, both in INCHES, so that a circle is
// a circle. Plan, elevation, 3D and IFC all read the same outline.
const CELL_IN = 6;
export const widthIn = (o) => o.width * CELL_IN;
export const shaped = (o) => !!(o.shape && (o.shape.k === 'cut' || o.shape.k === 'free' || riseOf(o) > 0.01));
// the rise it can really have: never more than the opening is high
export function riseOf(o) { return o.shape?.k === 'arch' ? Math.max(0, Math.min(o.shape.rise, o.head - (o.sill || 0))) : 0; }
export const springOf = (o) => o.head - riseOf(o);
export function nameOf(o) {
  if (o.shape?.k === 'free') return 'Own outline';
  const r = riseOf(o), h = widthIn(o) / 2; if (r < 0.01) return 'Flat head';
  return Math.abs(r - h) < 0.05 ? 'Semicircular arch' : r < h ? 'Segmental arch' : 'Elliptical arch';
}
// radius of a circular head, or null
export function radiusOf(o) { const r = riseOf(o), h = widthIn(o) / 2; return r > 0.01 && r <= h + 1e-6 ? (h * h + r * r) / (2 * r) : null; }

// Corners going round, starting at the bottom left: { p: [u, z], mid } where mid, if there, is the middle of a true circular arc to the next corner
export function outline(o) {
  if (o.shape?.k === 'cut') return o.shape.v;
  if (o.shape?.k === 'free') return inBox(o.shape.v, [0, o.sill || 0, widthIn(o), o.head]);
  const W = widthIn(o), z0 = o.sill || 0, r = riseOf(o), zs = o.head - r, h = W / 2, v = [{ p: [0, z0] }, { p: [W, z0] }];
  if (r < 0.01) return [...v, { p: [W, o.head] }, { p: [0, o.head] }];
  const straight = zs - z0 > 1e-6; if (!straight) v.length = 0;      // springing from the floor itself: no jambs
  if (r <= h + 1e-6) return [...v, { p: [W, zs], mid: [h, o.head] }, { p: [0, zs] }];
  const n = 48; return [...v, ...Array.from({ length: n + 1 }, (_, i) => ({ p: [h + h * Math.cos((Math.PI * i) / n), zs + r * Math.sin((Math.PI * i) / n)], ...(i && i < n ? { soft: true } : {}) }))];      // soft: a point on a curve, not a corner
}
// An outline ready for its corners to be moved: a curve kept as many points (half an ellipse) becomes a few true arcs, through the same points
export function editable(v) {
  const out = []; let i = 0; while (i < v.length) { const c = v[i]; let j = i + 1; while (j < v.length && v[j].soft) j++; const run = v.slice(i, j + 1); if (j >= v.length) run.push(v[0]);
    if (j - i < 2) out.push({ p: c.p, ...(c.mid ? { mid: c.mid } : {}) }); else for (let k = 0; k < j - i; k += 8) { const e = Math.min(k + 8, j - i), m = (k + e) >> 1; out.push({ p: run[k].p, ...(m > k ? { mid: run[m].p } : {}) }); } i = j; }
  return out;
}
// the circle through three points: its middle, its radius, and the turn from the first to the last by way of the second
export function arcOf([ax, ay], [mx, my], [bx, by]) {
  const d = 2 * (ax * (my - by) + mx * (by - ay) + bx * (ay - my)); if (Math.abs(d) < 1e-9) return null;
  const A = ax * ax + ay * ay, M = mx * mx + my * my, B = bx * bx + by * by, cx = (A * (my - by) + M * (by - ay) + B * (ay - my)) / d, cy = (A * (bx - mx) + M * (ax - bx) + B * (mx - ax)) / d;
  const t0 = Math.atan2(ay - cy, ax - cx), TAU = 2 * Math.PI, turn = (x) => ((x % TAU) + TAU) % TAU;
  let sw = turn(Math.atan2(by - cy, bx - cx) - t0); if (turn(Math.atan2(my - cy, mx - cx) - t0) > sw) sw -= TAU;
  return { o: [cx, cy], R: Math.hypot(ax - cx, ay - cy), t0, sw };
}
// the same as plain points, arcs cut into pieces that stand at most tol (inches) off the curve
export function facets(v, tol = 0.1) {
  const out = [];
  v.forEach((a, i) => {
    out.push(a.p); if (!a.mid) return;
    const A = arcOf(a.p, a.mid, v[(i + 1) % v.length].p); if (!A) return; const { o: [cx, cy], R, t0, sw } = A;
    const n = Math.max(2, 2 * Math.ceil(Math.abs(sw) / Math.sqrt((8 * tol) / Math.max(R, tol)) / 2));
    for (let k = 1; k < n; k++) out.push([cx + R * Math.cos(t0 + (sw * k) / n), cy + R * Math.sin(t0 + (sw * k) / n)]);
  });
  return out;
}
// An outline cut by a straight line, arcs staying true arcs: what is left where coordinate k (0 along the wall, 1 up) is above c (side 1) or
// below it (side -1). For outlines without hollows, which is every one there is so far.
export function clip(v, k, c, side) {
  const ok = (p) => (p[k] - c) * side > -1e-9, kept = [];
  v.forEach((a, i) => {
    const p = a.p, q = v[(i + 1) % v.length].p;
    if (!a.mid) { const A = ok(p), B = ok(q); if (A && B) kept.push([p, null, q]); else if (A !== B) { const t = (c - p[k]) / (q[k] - p[k]), m = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; m[k] = c; kept.push(A ? [p, null, m] : [m, null, q]); } return; }
    const { o, R, t0, sw } = arcOf(p, a.mid, q), at = (t) => [o[0] + R * Math.cos(t0 + sw * t), o[1] + R * Math.sin(t0 + sw * t)], cut = [], h = (c - o[k]) / R, TAU = 2 * Math.PI;
    if (Math.abs(h) < 1) for (const x of k ? [Math.asin(h), Math.PI - Math.asin(h)] : [Math.acos(h), -Math.acos(h)]) for (const n of [-2, -1, 0, 1, 2]) { const t = (x - t0 + n * TAU) / sw; if (t > 1e-9 && t < 1 - 1e-9) cut.push(t); }
    const T = [0, ...cut.sort((x, y) => x - y), 1], pt = (t) => { if (!t) return p; if (t === 1) return q; const m = at(t); m[k] = c; return m; };
    for (let j = 1; j < T.length; j++) { const m = at((T[j - 1] + T[j]) / 2); if (ok(m)) kept.push([pt(T[j - 1]), m, pt(T[j])]); }
  });
  const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) > 1e-9, out = [];
  kept.filter(([a, , b]) => far(a, b)).forEach(([a, mid, b], i, all) => { out.push(mid ? { p: a, mid } : { p: a }); if (far(b, all[(i + 1) % all.length][0])) out.push({ p: b }); });
  return out;
}
// the box round an outline, its arcs' own bulge included
export function bounds(v) {
  const b = [Infinity, Infinity, -Infinity, -Infinity], add = (x, y) => { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); }, TAU = 2 * Math.PI;
  v.forEach((a, i) => { add(...a.p); const A = a.mid && arcOf(a.p, a.mid, v[(i + 1) % v.length].p); if (!A) return; for (let q = 0; q < 4; q++) { const g = (q * Math.PI) / 2, t = ((((g - A.t0) * Math.sign(A.sw)) % TAU) + TAU) % TAU; if (t < Math.abs(A.sw)) add(A.o[0] + A.R * Math.cos(g), A.o[1] + A.R * Math.sin(g)); } });
  return b;
}
// An outline stretched to fill a box. Stretched more one way than the other an arc is no longer round: it becomes the true arc through the same three
// stretched points, whose bulge may differ a little, so the box is fitted again until it is exact.
function inBox(v, [x0, y0, x1, y1]) {
  let q = v.map((c) => ({ ...c, p: [x0 + c.p[0] * (x1 - x0), y0 + c.p[1] * (y1 - y0)], ...(c.mid ? { mid: [x0 + c.mid[0] * (x1 - x0), y0 + c.mid[1] * (y1 - y0)] } : {}) }));
  for (let n = 0; n < 40; n++) { const b = bounds(q); if (Math.max(Math.abs(b[0] - x0), Math.abs(b[1] - y0), Math.abs(b[2] - x1), Math.abs(b[3] - y1)) < 1e-7) break; const f = ([x, y]) => [x0 + ((x - b[0]) * (x1 - x0)) / (b[2] - b[0]), y0 + ((y - b[1]) * (y1 - y0)) / (b[3] - b[1])]; q = q.map((c) => ({ ...c, p: f(c.p), ...(c.mid ? { mid: f(c.mid) } : {}) })); }
  return q;
}
// The other way: corners in inches (u from anywhere, z above the floor) as an opening's shape. { du: how far its box starts from u = 0, width (cells), sill, head, shape }
export function asShape(v) {
  const [x0, y0, x1, y1] = bounds(v), r = (n) => Math.round(n * 1e9) / 1e9, f = ([x, y]) => [r((x - x0) / (x1 - x0)), r((y - y0) / (y1 - y0))];
  return { du: x0, width: (x1 - x0) / CELL_IN, sill: y0, head: y1, shape: { k: 'free', v: v.map((c, i) => ({ id: c.id || `c${i + 1}`, p: f(c.p), ...(c.mid ? { mid: f(c.mid) } : {}) })) } };
}
export function areaIn(v) { const p = facets(v, 0.001); let a = 0; p.forEach((q, i) => { const n = p[(i + 1) % p.length]; a += q[0] * n[1] - n[0] * q[1]; }); return Math.abs(a / 2); }

// The wall around an opening, cut into upright slices: [{ u0, u1, solid: [[lo0, hi0, lo1, hi1]...], open: [same] }] between z = lo and z = hi.
// lo0/hi0 are the heights at u0, lo1/hi1 at u1. Any outline without holes will do, so later shapes need nothing new here.
// more: extra places to cut at (the facets of a curved wall)
export function slices(pts, W, lo, hi, more = []) {
  const n = pts.length, at = new Set([0, W, ...more]), E = pts.map((p, i) => [p, pts[(i + 1) % n]]);
  for (const [a, b] of E) { at.add(a[0]); for (const z of [lo, hi]) if ((a[1] - z) * (b[1] - z) < 0) at.add(a[0] + ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1])); }
  const U = [...at].filter((u) => u >= -1e-9 && u <= W + 1e-9).sort((a, b) => a - b).filter((u, i, all) => !i || u - all[i - 1] > 1e-6), out = [], cl = (z) => Math.max(lo, Math.min(hi, z));
  for (let i = 1; i < U.length; i++) {
    const u0 = U[i - 1], u1 = U[i], m = (u0 + u1) / 2, z = (e, u) => e[0][1] + ((e[1][1] - e[0][1]) * (u - e[0][0])) / (e[1][0] - e[0][0]);
    const hit = E.filter(([a, b]) => (a[0] - m) * (b[0] - m) < 0).sort((p, q) => z(p, m) - z(q, m)), solid = [], open = []; let b0 = lo, b1 = lo;
    for (let k = 0; k + 1 < hit.length; k += 2) {
      const l0 = cl(z(hit[k], u0)), l1 = cl(z(hit[k], u1)), h0 = cl(z(hit[k + 1], u0)), h1 = cl(z(hit[k + 1], u1));
      if (l0 - b0 + l1 - b1 > 1e-6) solid.push([b0, l0, b1, l1]); if (h0 - l0 + h1 - l1 > 1e-6) open.push([l0, h0, l1, h1]); b0 = h0; b1 = h1;
    }
    if (2 * hi - b0 - b1 > 1e-6) solid.push([b0, hi, b1, hi]);
    out.push({ u0, u1, solid, open });
  }
  return out;
}
