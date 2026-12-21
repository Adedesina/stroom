// loft.js: one general way to make a shape: the solid, or the cut, between outlines set at places along a line (2026-12-21).
//
// The same outline twice is an extrusion. Two different ones make a taper, a splay or a flare. Three or more make a section that changes on the way.
// Nothing here knows what the shape is for: no arch, no window, no project.
//
// Outlines are corners with true arcs between them (profile.js): { p: [u, z], mid? }, in inches. A section is { d, v }: outline v at distance d.
// A mesh is { v: [[u, d, z]...], t: [[i, j, k]...] }, always closed: every edge is shared by two triangles, once each way. Whoever makes one checks it
// (closed, volume), and a shape that cannot be closed is not made: it says why.
import { arcOf } from './profile.js';

const EPS = 1e-7, TAU = Math.PI * 2;
const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
export const areaOf = (p) => { let a = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; a += p[i][0] * q[1] - q[0] * p[i][1]; } return a / 2; };
export const boxIn = (p) => p.reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [Infinity, Infinity, -Infinity, -Infinity]);

// ---------- one outline, walked along its edges ----------
function walk(v0) {
  // points marked soft lie on a curve between two corners: together they are one edge
  const first = Math.max(0, v0.findIndex((c) => !c.soft)), raw = [...v0.slice(first), ...v0.slice(0, first)]; let v = []; for (const c of raw) if (c.soft && v.length) v[v.length - 1].via.push(c.p); else v.push({ p: c.p, mid: c.mid, via: [] });
  const n = v.length, rough = areaOf(v.flatMap((c) => [c.p, ...(c.mid ? [c.mid] : []), ...c.via]));
  if (rough < 0) v = v.map((_, i) => { const e = v[(2 * n - 2 - i) % n]; return { p: v[n - 1 - i].p, mid: e.mid, via: [...e.via].reverse() }; });      // always anticlockwise
  const run = (Q) => { const s = [0]; for (let i = 1; i < Q.length; i++) s.push(s[i - 1] + Math.hypot(Q[i][0] - Q[i - 1][0], Q[i][1] - Q[i - 1][1])); const len = s[s.length - 1]; return { len, A: null, soft: Q.length - 1, at: (t) => { if (t <= 0) return Q[0]; if (t >= 1) return Q[Q.length - 1]; const x = t * len, i = Math.max(1, s.findIndex((q) => q >= x)), k = (x - s[i - 1]) / (s[i] - s[i - 1] || 1); return [Q[i - 1][0] + (Q[i][0] - Q[i - 1][0]) * k, Q[i - 1][1] + (Q[i][1] - Q[i - 1][1]) * k]; } }; };
  const E = v.map((c, i) => { if (c.via.length) return run([c.p, ...c.via, v[(i + 1) % n].p]); const b = v[(i + 1) % n].p, A = c.mid && arcOf(c.p, c.mid, b); return A ? { len: Math.abs(A.sw) * A.R, A, at: (t) => (t <= 0 ? c.p : t >= 1 ? b : [A.o[0] + A.R * Math.cos(A.t0 + A.sw * t), A.o[1] + A.R * Math.sin(A.t0 + A.sw * t)]) }
    : { len: Math.hypot(b[0] - c.p[0], b[1] - c.p[1]), A: null, at: (t) => (t <= 0 ? c.p : t >= 1 ? b : [c.p[0] + (b[0] - c.p[0]) * t, c.p[1] + (b[1] - c.p[1]) * t]) }; });
  return { n, P: v.map((c) => c.p), E };
}
// Which corner of a goes with which corner of b (a has at least as many): in the same order round, as near as they can be, each outline measured in its own box.
function pairing(a, b) {
  const N = (w) => { const B = boxIn(w.P), x = B[2] - B[0] || 1, y = B[3] - B[1] || 1; return w.P.map((p) => [(p[0] - B[0]) / x, (p[1] - B[1]) / y]); }, A = N(a), B = N(b), n = a.n, m = b.n; let best = null;
  const cost = (i, j) => (A[i % n][0] - B[j][0]) ** 2 + (A[i % n][1] - B[j][1]) ** 2;
  for (let r = 0; r < n; r++) {
    // corner 0 of b on corner r of a; the others on later corners, at the least cost
    let row = new Array(n).fill(Infinity), from = []; row[0] = cost(r, 0);
    for (let j = 1; j < m; j++) { const nx = new Array(n).fill(Infinity), f = new Array(n).fill(-1); let lo = Infinity, at = -1; for (let k = 1; k < n; k++) { if (row[k - 1] < lo) { lo = row[k - 1]; at = k - 1; } if (n - k < m - j) continue; nx[k] = lo + cost(r + k, j); f[k] = at; } from.push(f); row = nx; }
    let k = 0; for (let i = 1; i < n; i++) if (row[i] < row[k]) k = i; if (best && row[k] > best.c - 1e-9) continue;
    const c = row[k], to = [k]; for (let j = m - 2; j >= 0; j--) to.unshift((k = from[j][k])); best = { c, to: to.map((x) => (x + r) % n) };
  }
  return best.to;
}
// The same number of points on every outline, point i of one belonging to point i of the next. Every corner of every outline is one of them.
export function matched(vs, tol = 0.05) {
  const W = vs.map(walk), M = W.reduce((a, w) => (w.n > a.n ? w : a)), n = M.n;
  // where each corner of the outline with the most corners falls on each of the others: { e: edge, t }
  const where = W.map((w) => {
    if (w === M) return M.P.map((_, i) => ({ e: i, t: 0 })); const to = pairing(M, w), out = new Array(n);
    for (let j = 0; j < w.n; j++) { const a = to[j], span = ((to[(j + 1) % w.n] - a + n) % n) || n, L = Array.from({ length: span }, (_, k) => M.E[(a + k) % n].len), T = L.reduce((x, y) => x + y, 0) || 1; let s = 0; for (let k = 0; k < span; k++) { out[(a + k) % n] = { e: j, t: s / T }; s += L[k]; } }
    return out;
  });
  const need = (E, share) => (E.A ? Math.max(1, Math.ceil((Math.abs(E.A.sw) * share) / Math.sqrt((8 * tol) / Math.max(E.A.R, tol)))) : E.soft ? Math.max(1, Math.ceil(E.soft * share - 1e-9)) : 1), rings = W.map(() => []);
  for (let i = 0; i < n; i++) {
    const seg = W.map((w, k) => { const a = where[k][i], b = where[k][(i + 1) % n], t1 = b.e === a.e && b.t > a.t ? b.t : 1; return { E: w.E[a.e], a: a.t, b: t1 }; }), c = Math.max(...seg.map((s) => need(s.E, s.b - s.a)));
    for (let k = 0; k < c; k++) seg.forEach((s, j) => rings[j].push(s.E.at(s.a + ((s.b - s.a) * k) / c)));
  }
  return rings;
}
// a loop that does not cross or touch itself, and holds something. Neighbouring points may coincide (an edge that shrank to nothing).
export function simple(p0) {
  const p = p0.filter((q, i) => { const r = p0[(i + p0.length - 1) % p0.length]; return Math.hypot(q[0] - r[0], q[1] - r[1]) > 1e-6; }), n = p.length; if (n < 3 || areaOf(p) < 0.5) return false;
  for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) {
    if (i === 0 && j === n - 1) continue; const a = p[i], b = p[(i + 1) % n], c = p[j], d = p[(j + 1) % n];
    if (Math.max(a[0], b[0]) < Math.min(c[0], d[0]) - EPS || Math.max(c[0], d[0]) < Math.min(a[0], b[0]) - EPS || Math.max(a[1], b[1]) < Math.min(c[1], d[1]) - EPS || Math.max(c[1], d[1]) < Math.min(a[1], b[1]) - EPS) continue;
    const s = cross(a, b, c), t = cross(a, b, d), u = cross(c, d, a), v = cross(c, d, b); if (s * t <= EPS && u * v <= EPS) return false;
  }
  return true;
}

// Sections, in order of d, made ready: { list: [{ d, p }], at(d) }. Before the first and after the last the outline goes on unchanged.
// say: why there is no such shape.
export function loft(sections, tol = 0.05) {
  const S = [...sections].sort((a, b) => a.d - b.d); if (S.some((s, i) => i && s.d - S[i - 1].d < 0.05)) return { say: 'two outlines are at the same depth' };
  const P = matched(S.map((s) => s.v), tol), list = S.map((s, i) => ({ d: s.d, p: P[i] }));
  const at = (d) => { if (d <= list[0].d) return list[0].p; const L = list[list.length - 1]; if (d >= L.d) return L.p; const i = list.findIndex((s) => s.d > d), a = list[i - 1], b = list[i], t = (d - a.d) / (b.d - a.d); return a.p.map((q, k) => [q[0] + (b.p[k][0] - q[0]) * t, q[1] + (b.p[k][1] - q[1]) * t]); };
  for (const s of list) if (!simple(s.p)) return { say: 'an outline crosses itself or has no area' };
  for (let i = 1; i < list.length; i++) for (const t of [0.25, 0.5, 0.75]) if (!simple(at(list[i - 1].d + (list[i].d - list[i - 1].d) * t))) return { say: 'the surface between two outlines would cross itself' };
  return { list, at, rings: (a, b) => [{ d: a, p: at(a) }, ...list.filter((s) => s.d > a + 0.02 && s.d < b - 0.02), { d: b, p: at(b) }] };
}

// An outline moved inwards by d, corners kept sharp: a list of rings, empty if nothing is left. Checked: every new corner is d from the old outline.
// Where the plain way does not hold (a notch closes, a curve is tighter than d) cut(p, bands) takes a band d wide off all round.
export function inset(p0, d, cut) {
  const p = p0.filter((q, i) => { const r = p0[(i + p0.length - 1) % p0.length]; return Math.hypot(q[0] - r[0], q[1] - r[1]) > 1e-6; }), n = p.length, N = p.map((a, i) => { const b = p[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; });
  const miter = (i, k) => { const a = N[(i + n - 1) % n], b = N[i], c = 1 + a[0] * b[0] + a[1] * b[1]; return c < 0.05 ? null : [p[i][0] + ((a[0] + b[0]) * k) / c, p[i][1] + ((a[1] + b[1]) * k) / c]; };
  const far = (q) => { let m = Infinity; for (let i = 0; i < n; i++) { const a = p[i], b = p[(i + 1) % n], x = b[0] - a[0], y = b[1] - a[1], t = Math.max(0, Math.min(1, ((q[0] - a[0]) * x + (q[1] - a[1]) * y) / (x * x + y * y))); m = Math.min(m, Math.hypot(q[0] - a[0] - x * t, q[1] - a[1] - y * t)); } return m; };
  const q = p.map((_, i) => miter(i, d)); if (q.every((x) => x && far(x) > d - 0.01) && simple(q) && areaOf(q) < areaOf(p)) return [q];
  const bands = p.flatMap((a, i) => { const b = p[(i + 1) % n], [x, y] = N[i], m = miter(i, d), z = N[(i + n - 1) % n], out = [[[a[0] - x, a[1] - y], [b[0] - x, b[1] - y], [b[0] + x * d, b[1] + y * d], [a[0] + x * d, a[1] + y * d]]]; if (m && z[0] * y - z[1] * x < 0) out.push([a, [a[0] + z[0] * d, a[1] + z[1] * d], m, [a[0] + x * d, a[1] + y * d]]); return out; }).map((r) => (areaOf(r) < 0 ? r.reverse() : r)); return cut(p, bands);
}

// ---------- triangles ----------
// Ears, cut one by one, the well-shaped ones first. outer anticlockwise, holes clockwise: lists of [x, y, index]. Returns index triples that together
// have exactly the area asked for, or null.
export function triangulate(outer, holes = []) {
  let L = outer.slice(); const same = (a, b) => Math.abs(a[0] - b[0]) < 1e-9 && Math.abs(a[1] - b[1]) < 1e-9, want = areaOf(outer) + holes.reduce((s, h) => s + areaOf(h), 0);
  const hits = (a, b, p, q) => { if (same(a, p) || same(a, q) || same(b, p) || same(b, q)) return false; const s = cross(a, b, p), t = cross(a, b, q), u = cross(p, q, a), v = cross(p, q, b); return s * t <= 0 && u * v <= 0; };
  const rest = holes.slice().sort((a, b) => Math.max(...b.map((q) => q[0])) - Math.max(...a.map((q) => q[0])));
  for (const [hi, h] of rest.entries()) {      // a hole is joined to the outside by its shortest free bridge
    const walls = [L, ...rest.slice(hi)], tries = []; h.forEach((p, i) => L.forEach((q, j) => tries.push([(p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2, i, j]))); tries.sort((a, b) => a[0] - b[0]);
    const inward = (q, j) => { const a = L[(j + L.length - 1) % L.length], b = L[(j + 1) % L.length], o = L[j]; return cross(a, o, b) >= 0 ? cross(a, o, q) >= 0 && cross(o, b, q) >= 0 : cross(a, o, q) >= 0 || cross(o, b, q) >= 0; };
    const b = tries.find(([, i, j]) => inward(h[i], j) && !walls.some((w) => w.some((q, k) => hits(h[i], L[j], q, w[(k + 1) % w.length])))); if (!b) return null;
    const [, i, j] = b; L = [...L.slice(0, j + 1), ...h.slice(i), ...h.slice(0, i + 1), ...L.slice(j)];
  }
  const out = []; let got = 0;
  while (L.length > 2) {
    const n = L.length; let best = null;
    for (let i = 0; i < n; i++) {
      const a = L[(i + n - 1) % n], b = L[i], c = L[(i + 1) % n], k = cross(a, b, c); if (k < -1e-9) continue;
      const l = Math.max((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2, (c[0] - b[0]) ** 2 + (c[1] - b[1]) ** 2, (a[0] - c[0]) ** 2 + (a[1] - c[1]) ** 2), q = l ? k / l : 0; if (best && q <= best.q) continue;
      const x0 = Math.min(a[0], b[0], c[0]), x1 = Math.max(a[0], b[0], c[0]), y0 = Math.min(a[1], b[1], c[1]), y1 = Math.max(a[1], b[1], c[1]); let ok = true;
      for (const p of L) if (p[0] >= x0 && p[0] <= x1 && p[1] >= y0 && p[1] <= y1 && !same(p, a) && !same(p, b) && !same(p, c) && cross(a, b, p) >= -1e-9 && cross(b, c, p) >= -1e-9 && cross(c, a, p) >= -1e-9) { ok = false; break; }
      if (ok) { best = { i, q, k, t: [a[2], b[2], c[2]] }; if (q > 0.3) break; }
    }
    if (!best) return null; out.push(best.t); got += best.k / 2; L.splice(best.i, 1);
  }
  return Math.abs(got - want) <= 1e-6 * Math.max(1, Math.abs(want)) ? out : null;
}

// ---------- meshes ----------
const flip = (t) => [t[0], t[2], t[1]];
export function closed(m) { const c = new Map(); for (const [a, b, d] of m.t) for (const [p, q] of [[a, b], [b, d], [d, a]]) { const k = p < q ? p * 1e6 + q : q * 1e6 + p; c.set(k, (c.get(k) || 0) + (p < q ? 1 : -1)); } for (const v of c.values()) if (v) return false; return m.t.length > 3; }
export function volume(m) { let s = 0; for (const [i, j, k] of m.t) { const a = m.v[i], b = m.v[j], c = m.v[k]; s += a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]); } return s / 6; }
const tidy = (m) => { const at = new Map(), v = []; const t = m.t.map((q) => q.map((i) => { if (!at.has(i)) { at.set(i, v.length); v.push(m.v[i]); } return at.get(i); })); return { v, t }; };
// the skin between rings of equal length: the shorter way across each four-sided patch
function skin(m, R, inside) { for (let r = 1; r < R.length; r++) { const A = R[r - 1], B = R[r], n = A.length, D = (i, j) => { const a = m.v[i], b = m.v[j]; return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); }; for (let i = 0; i < n; i++) { const j = (i + 1) % n, q = D(A[i], B[j]) <= D(A[j], B[i]) ? [[A[i], A[j], B[j]], [A[i], B[j], B[i]]] : [[A[i], A[j], B[i]], [A[j], B[j], B[i]]]; for (const t of q) m.t.push(inside ? t : flip(t)); } } }
const lay = (m, p, d) => p.map(([u, z]) => m.v.push([u, d, z]) - 1), flat = (m, idx) => idx.map((i) => [m.v[i][0], m.v[i][2], i]);

// The solid between the outlines, from depth a to depth b: { v, t } or { say }
export function solidOf(L, a = L.list[0].d, b = L.list[L.list.length - 1].d) {
  const m = { v: [], t: [] }, R = L.rings(a, b).map((s) => lay(m, s.p, s.d)); skin(m, R, false);
  const lo = triangulate(flat(m, R[0])), hi = triangulate(flat(m, R[R.length - 1])); if (!lo || !hi) return { say: 'an end of it could not be closed' };
  m.t.push(...lo, ...hi.map(flip)); return sound(m);
}
// The wall that is left round a cut: a block from u0 to u1, height z0 to z1 and depth 0 to T, less the shape between the outlines. The shape may touch
// or pass the block's sides, floor and top: it is cut off there.
export function cutBlock(L, { u0, u1, z0, z1, T }) {
  const m = { v: [], t: [] }, S = L.rings(0, T), all = S.map((s) => boxIn(s.p)), E = 12, far = (c, side, n) => { const w = side * Math.max(...all.map((b) => side * b[n])); return side * (c - w) > 0.01 ? c : w + side * E; },
    X = [far(u0, -1, 0), far(z0, -1, 1), far(u1, 1, 2), far(z1, 1, 3)];      // on the block's own side, unless the shape comes up to it: then outside it, and trimmed after
  const R = S.map((s) => lay(m, s.p, s.d)), box = [[X[0], X[1]], [X[2], X[1]], [X[2], X[3]], [X[0], X[3]]], A = lay(m, box, 0), B = lay(m, box, T); skin(m, R, true); skin(m, [A, B], false);
  const lo = triangulate(flat(m, A), [flat(m, R[0]).reverse()]), hi = triangulate(flat(m, B), [flat(m, R[R.length - 1]).reverse()]); if (!lo || !hi) return { say: 'the wall round it could not be closed' };
  m.t.push(...lo, ...hi.map(flip)); let q = m; for (const [k, c, side, x] of [[0, u0, 1, X[0]], [0, u1, -1, X[2]], [2, z0, 1, X[1]], [2, z1, -1, X[3]]]) { if (x === c) continue; q = clipMesh(q, k, c, side).mesh; if (!q) return { say: 'the wall round it could not be closed' }; if (!q.t.length) return q; }
  return sound(q);
}
const sound = (m) => { const v = closed(m) ? volume(m) : 0; return v === 0 ? { say: 'the shape is not closed' } : v < 0 ? { v: m.v, t: m.t.map(flip) } : m; };

// where triangles cross the plane k = c, once for each edge, so neighbours stay joined
function crossing(m, k, c) {
  const v = m.v.map((p) => (Math.abs(p[k] - c) < 1e-6 && p[k] !== c ? p.map((x, i) => (i === k ? c : x)) : p)), side = v.map((p) => Math.sign(p[k] - c)), made = new Map();
  const cut = (i, j) => { const [a, b] = i < j ? [i, j] : [j, i], key = a * 1e6 + b; if (!made.has(key)) { const p = v[a], q = v[b], t = (c - p[k]) / (q[k] - p[k]), r = p.map((x, n) => x + (q[n] - x) * t); r[k] = c; made.set(key, v.push(r) - 1); side.push(0); } return made.get(key); };
  // the parts of a triangle on one side
  const part = (T, s) => { const o = []; for (let i = 0; i < 3; i++) { const a = T[i], b = T[(i + 1) % 3]; if (side[a] * s >= 0) o.push(a); if (side[a] * side[b] < 0) o.push(cut(a, b)); } return o.length < 3 || o.every((i) => side[i] === 0) ? [] : o.length === 3 ? [o] : [[o[0], o[1], o[2]], [o[0], o[2], o[3]]]; };
  return { v, side, part };
}
// a mesh cut through at one plane or many, but not taken apart: for bending it afterwards. All in one pass: new points lie only where a plane crosses an edge that was
// there before, so neighbours stay joined and no slivers pile up
export function split(m, k, planes) {
  const C = [...new Set([planes].flat())].sort((a, b) => a - b), v = m.v.map((p) => { const c = C.find((x) => p[k] !== x && Math.abs(p[k] - x) < 1e-6); return c == null ? p : p.map((x, i) => (i === k ? c : x)); }), made = new Map(), t = [];
  const along = (i, j) => {      // the new points on an edge, from i to j
    const [a, b] = i < j ? [i, j] : [j, i], key = a * 1e6 + b; if (!made.has(key)) { const p = v[a], q = v[b], lo = Math.min(p[k], q[k]), hi = Math.max(p[k], q[k]), on = C.filter((c) => c > lo && c < hi).map((c) => { const u = (c - p[k]) / (q[k] - p[k]), r = p.map((x, n) => x + (q[n] - x) * u); r[k] = c; return v.push(r) - 1; }); made.set(key, q[k] < p[k] ? on.reverse() : on); }
    return i < j ? made.get(key) : [...made.get(key)].reverse();
  };
  for (const T of m.t) {
    const P = T.flatMap((i, n) => [i, ...along(i, T[(n + 1) % 3])]), z = T.map((i) => v[i][k]), lo = Math.min(...z), hi = Math.max(...z); if (P.length === 3) { t.push(T); continue; }
    const at = [lo, ...C.filter((c) => c > lo && c < hi), hi];
    for (let n = 1; n < at.length; n++) { const q = P.filter((i) => v[i][k] >= at[n - 1] && v[i][k] <= at[n]); for (let i = 2; i < q.length; i++) t.push([q[0], q[i - 1], q[i]]); }
  }
  return { v, t };
}
// What is left on one side of the plane k = c, closed again there. loops: the outline of the cut face, as [other axis, other axis] points; mesh null if it could not be closed
export function clipMesh(m, k, c, side, cap = true) {
  const X = crossing(m, k, c), t = m.t.flatMap((T) => X.part(T, side)), out = { v: X.v, t }, open = new Map(), ax = [0, 1, 2].filter((i) => i !== k);
  for (const T of t) for (let i = 0; i < 3; i++) { const a = T[i], b = T[(i + 1) % 3]; if (X.side[a] || X.side[b]) continue; const r = `${b},${a}`; if (open.has(r)) { if (open.get(r) > 1) open.set(r, open.get(r) - 1); else open.delete(r); } else open.set(`${a},${b}`, (open.get(`${a},${b}`) || 0) + 1); }
  // the edges left open go round the cut face the other way. Where two loops touch in a point, the sharpest turn keeps them apart
  const next = new Map(); for (const [key, n] of open) { const [a, b] = key.split(',').map(Number); for (let i = 0; i < n; i++) next.set(b, [...(next.get(b) || []), a]); }
  const P = (i) => [X.v[i][ax[0]], X.v[i][ax[1]], i], loops = [];
  while (next.size) {
    const s = next.keys().next().value, L = []; let at = s, was = null;
    do { const o = next.get(at); if (!o) return { mesh: null, loops: [] }; let j = 0; if (o.length > 1 && was != null) { const a = P(was), b = P(at), th = Math.atan2(b[1] - a[1], b[0] - a[0]); let lo = Infinity; o.forEach((q, i) => { const p = P(q), g = ((Math.atan2(p[1] - b[1], p[0] - b[0]) - th + Math.PI) % TAU + TAU) % TAU; if (g > 1e-9 && g < lo) { lo = g; j = i; } }); }
      const to = o.splice(j, 1)[0]; if (!o.length) next.delete(at); L.push(P(at)); was = at; at = to; } while (at !== s && L.length < 1e5);
    if (Math.abs(areaOf(L)) > 1e-9 || L.length > 2) loops.push(L);
  }
  const solid = loops.filter((l) => Math.abs(areaOf(l)) > 1e-9); if (!cap) return { mesh: tidy(out), loops: solid };
  if (loops.length) {
    const sg = Math.sign(areaOf(solid.reduce((a, l) => (Math.abs(areaOf(l)) > Math.abs(areaOf(a)) ? l : a), solid[0] || [])) || 1), M = (l) => (sg > 0 ? l : l.map(([x, y, i]) => [-x, y, i])), outs = loops.filter((l) => areaOf(l) * sg >= 0).map((l) => ({ l: M(l), h: [] })).sort((a, b) => areaOf(a.l) - areaOf(b.l));
    for (const h of loops.filter((l) => areaOf(l) * sg < 0)) { const q = M(h), o = outs.find((x) => inLoop(q, x.l)); if (!o) return { mesh: null, loops: solid }; o.h.push(q); }
    for (const { l, h } of outs) { const T = triangulate(l, h); if (!T) return { mesh: null, loops: solid }; t.push(...T); }
  }
  return { mesh: tidy(out), loops: solid };
}
const inLoop = (q, l) => { const [x, y] = q.reduce((a, p) => [a[0] + p[0] / q.length, a[1] + p[1] / q.length], [0, 0]), hit = (px, py) => { let c = false; for (let i = 0, j = l.length - 1; i < l.length; j = i++) if ((l[i][1] > py) !== (l[j][1] > py) && px < ((l[j][0] - l[i][0]) * (py - l[i][1])) / (l[j][1] - l[i][1]) + l[i][0]) c = !c; return c; }; return hit(x, y) || q.every((p) => hit(p[0], p[1])); };

// A flat shape with holes, given a thickness from depth a to depth b: panes, posts, rails, frames
export function plate(outer, holes, a, b) {
  const m = { v: [], t: [] }, O = areaOf(outer) < 0 ? [...outer].reverse() : outer, H = holes.map((h) => (areaOf(h) > 0 ? [...h].reverse() : h)), lo = [O, ...H].map((r) => lay(m, r, a)), hi = [O, ...H].map((r) => lay(m, r, b));
  const f = triangulate(flat(m, lo[0]), lo.slice(1).map((r) => flat(m, r))); if (!f) return { say: 'a flat part could not be closed' };
  lo.forEach((r, i) => skin(m, [r, hi[i]], false)); const up = new Map(lo.flatMap((r, i) => r.map((x, j) => [x, hi[i][j]]))); m.t.push(...f, ...f.map((t) => flip(t.map((i) => up.get(i))))); return sound(m);
}
// Moved into another space, point by point (a wall's line, straight or bent). It always faces outwards after.
export function mapped(m, fn) { const q = { v: m.v.map(fn), t: m.t }; return volume(q) < 0 ? { v: q.v, t: q.t.map(flip) } : q; }
// the edges to draw: where the surface turns by more than so many degrees
export function creases(m, deg = 35) {
  const N = m.t.map(([i, j, k]) => { const a = m.v[i], b = m.v[j], c = m.v[k], u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n); return l > 1e-9 ? n.map((x) => x / l) : null; }), at = new Map(), out = [], c = Math.cos((deg * Math.PI) / 180);
  m.t.forEach((T, f) => { for (let i = 0; i < 3; i++) { const a = T[i], b = T[(i + 1) % 3], k = a < b ? a * 1e6 + b : b * 1e6 + a; if (at.has(k)) at.get(k)[2].push(f); else at.set(k, [a, b, [f]]); } });
  for (const [a, b, F] of at.values()) { const n = F.map((f) => N[f]).filter(Boolean); if (n.length === 2 && n[0][0] * n[1][0] + n[0][1] * n[1][1] + n[0][2] * n[1][2] < c) out.push([m.v[a], m.v[b]]); }
  return out;
}
