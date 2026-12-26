// loft.js: one general way to make a shape: the solid, or the cut, between outlines set at places along a line (2026-12-21).
//
// The same outline twice is an extrusion. Two different ones make a taper, a splay or a flare. Three or more make a section that changes on the way.
// Nothing here knows what the shape is for: no arch, no window, no project.
//
// Outlines are corners with true arcs between them (profile.js): { p: [u, z], mid? }, in inches. A section is { d, v }: outline v at distance d.
// A mesh is { v: [[u, d, z]...], t: [[i, j, k]...] }, always closed: every edge is shared by two triangles, once each way. Whoever makes one checks it
// (closed, volume), and a shape that cannot be closed is not made: it says why.
// A triangle may say which surface it is part of: T.s, a number. The flat pieces a curve is made of have the same one; faces that meet at a corner do not.
// That is how a drawing knows a real edge from a seam between two flat pieces. Every operation here hands it on.
import { arcOf } from './profile.js';

const EPS = 1e-7, TAU = Math.PI * 2, STEP = (10 * Math.PI) / 180, SMOOTH = (0.5 * Math.PI) / 180;      // no flat piece of a curve turns more than STEP; two edges that turn less than SMOOTH run on into each other
const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
export const areaOf = (p) => { let a = 0; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; a += p[i][0] * q[1] - q[0] * p[i][1]; } return a / 2; };
export const boxIn = (p) => p.reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [Infinity, Infinity, -Infinity, -Infinity]);

// ---------- one outline, walked along its edges ----------
// the direction a run of points has at its two ends, taken as a curve: the circle through the first (last) three
function tangents(Q) {
  const n = Q.length, way = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]), len = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]), end = (a, b, c) => { const x = way(a, b), t = ((way(b, c) - x + 3 * Math.PI) % TAU) - Math.PI; return x - (t * len(a, b)) / (len(a, b) + len(b, c) || 1); };
  return n < 3 ? [way(Q[0], Q[n - 1]), way(Q[0], Q[n - 1])] : [end(Q[0], Q[1], Q[2]), end(Q[n - 1], Q[n - 2], Q[n - 3]) + Math.PI];
}
function walk(v0) {
  // points marked soft lie on a curve between two corners: together they are one edge
  const first = Math.max(0, v0.findIndex((c) => !c.soft)), raw = [...v0.slice(first), ...v0.slice(0, first)]; let v = []; for (const c of raw) if (c.soft && v.length) v[v.length - 1].via.push(c.p); else v.push({ p: c.p, mid: c.mid, via: [] });
  const n = v.length, rough = areaOf(v.flatMap((c) => [c.p, ...(c.mid ? [c.mid] : []), ...c.via]));
  if (rough < 0) v = v.map((_, i) => { const e = v[(2 * n - 2 - i) % n]; return { p: v[n - 1 - i].p, mid: e.mid, via: [...e.via].reverse() }; });      // always anticlockwise
  const run = (Q) => { const s = [0]; for (let i = 1; i < Q.length; i++) s.push(s[i - 1] + Math.hypot(Q[i][0] - Q[i - 1][0], Q[i][1] - Q[i - 1][1])); const len = s[s.length - 1]; return { len, A: null, soft: Q.length - 1, ends: tangents(Q), at: (t) => { if (t <= 0) return Q[0]; if (t >= 1) return Q[Q.length - 1]; const x = t * len, i = Math.max(1, s.findIndex((q) => q >= x)), k = (x - s[i - 1]) / (s[i] - s[i - 1] || 1); return [Q[i - 1][0] + (Q[i][0] - Q[i - 1][0]) * k, Q[i - 1][1] + (Q[i][1] - Q[i - 1][1]) * k]; } }; };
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
// more: how many times as finely to divide each edge of the outline with the most corners
export function matched(vs, tol = 0.05, more = []) {
  const W = vs.map(walk), M = W.reduce((a, w) => (w.n > a.n ? w : a)), n = M.n;
  // where each corner of the outline with the most corners falls on each of the others: { e: edge, t }
  const where = W.map((w) => {
    if (w === M) return M.P.map((_, i) => ({ e: i, t: 0 })); const to = pairing(M, w), out = new Array(n);
    for (let j = 0; j < w.n; j++) { const a = to[j], span = ((to[(j + 1) % w.n] - a + n) % n) || n, L = Array.from({ length: span }, (_, k) => M.E[(a + k) % n].len), T = L.reduce((x, y) => x + y, 0) || 1; let s = 0; for (let k = 0; k < span; k++) { out[(a + k) % n] = { e: j, t: s / T }; s += L[k]; } }
    return out;
  });
  const need = (E, share) => (E.A ? Math.max(1, Math.ceil((Math.abs(E.A.sw) * share) / Math.min(STEP, Math.sqrt((8 * tol) / Math.max(E.A.R, tol))) - 1e-9)) : E.soft ? Math.max(1, Math.ceil(E.soft * share - 1e-9)) : 1), rings = W.map(() => []);
  // a corner of the outlines is a real one if any of them turns there. Where all run on smoothly (an arch springing from its jamb) the surface goes on
  // a curve given as short pieces has the direction of its first piece less half the turn to the next (a parabola through three points)
  const heading = (E, t, h) => { if (E.ends) return h > 0 ? E.ends[0] : E.ends[1]; const a = E.at(Math.max(0, t - (h < 0 ? 1e-4 : 0))), b = E.at(Math.min(1, t + (h > 0 ? 1e-4 : 0))); return Math.atan2(b[1] - a[1], b[0] - a[0]); };
  const turns = (i) => W.some((w, k) => { const c = where[k][i]; if (c.t > 1e-9 && c.t < 1 - 1e-9) return false; const e = c.t > 0.5 ? (c.e + 1) % w.n : c.e, a = heading(w.E[(e + w.n - 1) % w.n], 1, -1), b = heading(w.E[e], 0, 1); return Math.abs(((b - a + 3 * Math.PI) % TAU) - Math.PI) > SMOOTH; });
  const tag = []; let id = 0; for (let i = 0; i < n; i++) { if (i && turns(i)) id++; tag.push(id); } if (id && !turns(0)) for (let i = 0; i < n; i++) if (tag[i] === id) tag[i] = 0;
  rings.tag = []; rings.side = [];
  for (let i = 0; i < n; i++) {
    const seg = W.map((w, k) => { const a = where[k][i], b = where[k][(i + 1) % n], t1 = b.e === a.e && b.t > a.t ? b.t : 1; return { E: w.E[a.e], a: a.t, b: t1 }; }), way = seg.map((s) => { const p = s.E.at(s.a), q = s.E.at(s.b); return Math.hypot(q[0] - p[0], q[1] - p[1]) > 0.5 ? Math.atan2(q[1] - p[1], q[0] - p[0]) : null; });
    // an edge that turns on its way to the next outline makes a twisted surface: two flat triangles are not enough for it
    const twist = Math.max(0, ...way.map((x, k) => (k && x != null && way[k - 1] != null ? Math.abs(((x - way[k - 1] + 3 * Math.PI) % TAU) - Math.PI) : 0))), own = Math.max(...seg.map((s) => need(s.E, s.b - s.a))), c = Math.min(Math.max(200, own), Math.max(Math.ceil(twist / STEP - 0.05), own) * (more[i] || 1));
    for (let k = 0; k < c; k++) { rings.tag.push(tag[i]); rings.side.push(i); } for (let k = 0; k < c; k++) seg.forEach((s, j) => rings[j].push(s.E.at(s.a + ((s.b - s.a) * k) / c)));
  }
  return rings;
}
// a loop that does not cross or touch itself, and holds something. Neighbouring points may coincide (an edge that shrank to nothing).
export function simple(p0) {
  const p = p0.filter((q, i) => { const r = p0[(i + p0.length - 1) % p0.length]; return Math.hypot(q[0] - r[0], q[1] - r[1]) > 1e-6; }), n = p.length; if (n < 3 || areaOf(p) < 0.5) return false;
  // from left to right, so that each edge is only asked about those it can reach
  const x0 = new Float64Array(n), x1 = new Float64Array(n), by = Array.from({ length: n }, (_, i) => { const a = p[i][0], b = p[(i + 1) % n][0]; x0[i] = Math.min(a, b); x1[i] = Math.max(a, b); return i; }).sort((i, j) => x0[i] - x0[j]);
  for (let e = 0; e < n; e++) for (let f = e + 1, i = by[e]; f < n && x0[by[f]] <= x1[i] + EPS; f++) {
    const j = by[f], g = Math.abs(i - j); if (g === 1 || g === n - 1) continue; const a = p[i], b = p[(i + 1) % n], c = p[j], d = p[(j + 1) % n];
    if (Math.max(a[1], b[1]) < Math.min(c[1], d[1]) - EPS || Math.max(c[1], d[1]) < Math.min(a[1], b[1]) - EPS) continue;
    const s = cross(a, b, c), t = cross(a, b, d), u = cross(c, d, a), v = cross(c, d, b); if (s * t <= EPS && u * v <= EPS) return false;
  }
  return true;
}

// Sections, in order of d, made ready: { list: [{ d, p }], at(d) }. Before the first and after the last the outline goes on unchanged.
// say: why there is no such shape.
// Where an outline slides along itself faster than it moves in depth, pieces that are near enough to the surface can still be pleated. So the pieces' own
// directions are looked at, and a side with folds over STEP is divided more finely
export function loft(sections, tol = 0.05, smooth = false) {
  let more = [], L = lofted(sections, tol, smooth, more); if (L.say) return L;
  for (let r = 0; r < 3; r++) { const F = folds(L), bad = F.flatMap((x, i) => (x > 0.05 ? [i] : [])); if (!bad.length) break; const next = more.slice(); for (const i of bad) next[i] = (more[i] || 1) * 2; const N = lofted(sections, tol, smooth, next); if (N.say) break; const G = folds(N); if (sum(G) > sum(F) * 0.7) break; more = next; L = N; }
  return L;
}
const sum = (L) => L.reduce((a, x) => a + (x || 0), 0);
// how much neighbouring flat pieces of one surface turn, where that is more than twice STEP, times the length they do it over, for each side. A real tight bend stays, however fine
function folds({ list, tag, side }) {
  const out = []; for (let r = 1; r < list.length; r++) {
    const A = list[r - 1], B = list[r], n = A.p.length, P = (s, i) => [s.p[i][0], s.d, s.p[i][1]], N = (a, b, c) => { const x = b.map((q, k) => q - a[k]), y = c.map((q, k) => q - a[k]), z = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]], l = Math.hypot(...z), w = Math.max(Math.hypot(...x), Math.hypot(...y)); return l < 0.01 * w || l < 1e-6 ? null : z.map((q) => q / l); };
    let last = null, lastTag = null; for (let i = 0; i < n; i++) { const j = (i + 1) % n, a = P(A, i), b = P(A, j), c = P(B, j), e = P(B, i), D = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]), T = D(a, c) <= D(b, e) ? [N(a, c, e), N(a, b, c)] : [N(a, b, e), N(b, c, e)]; for (const t of T) { if (t && last && lastTag === tag[i]) { const x = Math.acos(Math.max(-1, Math.min(1, t[0] * last[0] + t[1] * last[1] + t[2] * last[2]))); if (x > STEP * 2) out[side[i]] = (out[side[i]] || 0) + (x - STEP) * (t === T[1] ? Math.min(D(a, c), D(b, e)) : D(a, e)); } if (t) { last = t; lastTag = tag[i]; } } }
  }
  return out;
}
function lofted(sections, tol, smooth, more) {
  const S = [...sections].sort((a, b) => a.d - b.d); if (S.some((s, i) => i && s.d - S[i - 1].d < 0.05)) return { say: 'two outlines are at the same depth' };
  const P = matched(S.map((s) => s.v), tol, more), tag = P.tag; let list = S.map((s, i) => ({ d: s.d, p: P[i], g: i }));
  if (smooth && list.length > 2) { const c = curved(list, S.map((s) => !!s.sharp), tol); if (c.say) return c; list = c; }
  list = list.flatMap((s, i) => {      // and between the outlines, for the same reason
    if (!i) return [s]; const a = list[i - 1]; let t = 0; for (let k = 0; k < s.p.length; k++) { const j = (k + 1) % s.p.length, x = [a.p[j][0] - a.p[k][0], a.p[j][1] - a.p[k][1]], y = [s.p[j][0] - s.p[k][0], s.p[j][1] - s.p[k][1]]; if (Math.hypot(...x) > 0.05 && Math.hypot(...y) > 0.05) t = Math.max(t, Math.abs(Math.atan2(x[0] * y[1] - x[1] * y[0], x[0] * y[0] + x[1] * y[1]))); }
    const n = Math.min(18, Math.max(1, Math.ceil(t / STEP - 0.05))); return [...Array.from({ length: n - 1 }, (_, q) => { const f = (q + 1) / n; return { d: a.d + (s.d - a.d) * f, g: a.g, p: a.p.map((p, k) => [p[0] + (s.p[k][0] - p[0]) * f, p[1] + (s.p[k][1] - p[1]) * f]) }; }), s];
  });
  const at = (d) => { if (d <= list[0].d) return list[0].p; const L = list[list.length - 1]; if (d >= L.d) return L.p; const i = list.findIndex((s) => s.d > d), a = list[i - 1], b = list[i], t = (d - a.d) / (b.d - a.d); return a.p.map((q, k) => [q[0] + (b.p[k][0] - q[0]) * t, q[1] + (b.p[k][1] - q[1]) * t]); };
  for (const s of list) if (!simple(s.p)) return { say: 'an outline crosses itself or has no area' };
  for (let i = 1; i < list.length; i++) for (const t of [0.25, 0.5, 0.75]) if (!simple(at(list[i - 1].d + (list[i].d - list[i - 1].d) * t))) return { say: 'the surface between two outlines would cross itself' };
  const part = (d) => { const i = list.findIndex((s) => s.d > d); return i < 0 ? list[list.length - 1].g : i ? list[i - 1].g : -1; };      // which stretch between outlines a depth is in
  return { list, tag, side: P.side, part, at, rings: (a, b) => [{ d: a, p: at(a) }, ...list.filter((s) => s.d > a + 0.02 && s.d < b - 0.02), { d: b, p: at(b) }] };
}

// The outlines joined by a surface that curves from one to the next instead of running straight: each point follows a cubic spline through its places on all of
// them, with the same bend on both sides of an outline (G2). An outline marked sharp stays an edge. More outlines are put in until none is tol off the curve
export function curved(list, sharp, tol) {
  const K = list.map((s, i) => (i ? Math.max(1e-3, Math.sqrt(s.p.reduce((a, p, k) => a + (p[0] - list[i - 1].p[k][0]) ** 2 + (p[1] - list[i - 1].p[k][1]) ** 2, 0) / s.p.length + (s.d - list[i - 1].d) ** 2)) : 0)); for (let i = 1; i < K.length; i++) K[i] += K[i - 1];
  const cuts = [0, ...sharp.flatMap((x, i) => (x && i && i < list.length - 1 ? [i] : [])), list.length - 1], out = [];
  for (let c = 1; c < cuts.length; c++) {
    const S = list.slice(cuts[c - 1], cuts[c] + 1), t = K.slice(cuts[c - 1], cuts[c] + 1), n = S.length, h = t.slice(1).map((x, i) => x - t[i]), lines = [S.map((s) => s.d), ...S[0].p.flatMap((_, k) => [S.map((s) => s.p[k][0]), S.map((s) => s.p[k][1])])];
    // the second derivatives, none at the two ends
    const M = lines.map((y) => { const a = new Array(n).fill(0), m = new Array(n).fill(0), g = new Array(n).fill(0); for (let i = 1; i < n - 1; i++) { const q = 2 * (h[i - 1] + h[i]) - h[i - 1] * a[i - 1]; a[i] = h[i] / q; g[i] = ((6 * ((y[i + 1] - y[i]) / h[i] - (y[i] - y[i - 1]) / h[i - 1])) - h[i - 1] * g[i - 1]) / q; } for (let i = n - 2; i > 0; i--) m[i] = g[i] - a[i] * m[i + 1]; return m; });
    const at = (i, x) => { const a = 1 - x, b = x; return lines.map((y, k) => a * y[i] + b * y[i + 1] + ((a ** 3 - a) * M[k][i] + (b ** 3 - b) * M[k][i + 1]) * h[i] * h[i] / 6); };
    const ring = (r) => ({ d: r[0], p: Array.from({ length: (r.length - 1) / 2 }, (_, k) => [r[1 + 2 * k], r[2 + 2 * k]]), g: cuts[c - 1] });
    if (c === 1) out.push({ ...S[0], g: cuts[0] });
    for (let i = 0; i < n - 1; i++) {
      let m = 2; for (; m < 64; m *= 2) { let off = 0, bend = 0; for (let q = 0; q < m; q++) { const a = at(i, q / m), b = at(i, (q + 1) / m), v = at(i, (q + 0.5) / m); for (let k = 1; k < v.length; k += 2) { off = Math.max(off, Math.hypot(v[k] - (a[k] + b[k]) / 2, v[k + 1] - (a[k + 1] + b[k + 1]) / 2, v[0] - (a[0] + b[0]) / 2)); const p = [v[0] - a[0], v[k] - a[k], v[k + 1] - a[k + 1]], w = [b[0] - v[0], b[k] - v[k], b[k + 1] - v[k + 1]], l = Math.hypot(...p) * Math.hypot(...w); if (l > 1e-6) bend = Math.max(bend, Math.acos(Math.max(-1, Math.min(1, (p[0] * w[0] + p[1] * w[1] + p[2] * w[2]) / l)))); } } if (off < tol && bend < STEP / 2) break; }
      for (let q = 1; q <= m; q++) out.push(q === m ? { ...S[i + 1], g: i === n - 2 ? cuts[c] : cuts[c - 1] } : ring(at(i, q / m)));
    }
  }
  for (let i = 1; i < out.length; i++) if (out[i].d - out[i - 1].d < 1e-4) return { say: 'a smooth surface through these outlines would turn back on itself; move an outline, or mark one as an edge' };
  return out;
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
  // A corner that lies on a slanting edge lands a hair past it once it is rounded, and an ear is then cut straight across what it belongs to. If the exact way ends so, once more: what is that close to an edge is on it
  const T = ears(L, 0) || ears(L, HAIR); return T && Math.abs(T.got - want) <= 1e-6 * Math.max(1, Math.abs(want)) ? T.out : null;
}
const HAIR = 1e-3;      // inches
function ears(from, hair) {
  // Each corner keeps what was worked out about it: a cut changes only the two corners beside it, and a corner that is free stays free
  const L = from.slice(), out = [], K = [], Q = [], free = L.map(() => false), len = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]), same = (a, b) => Math.abs(a[0] - b[0]) < (hair || 1e-9) && Math.abs(a[1] - b[1]) < (hair || 1e-9); let got = 0;
  const know = (i) => { const n = L.length, a = L[(i + n - 1) % n], b = L[i], c = L[(i + 1) % n], k = cross(a, b, c), l = Math.max((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2, (c[0] - b[0]) ** 2 + (c[1] - b[1]) ** 2, (a[0] - c[0]) ** 2 + (a[1] - c[1]) ** 2); K[i] = k; Q[i] = l ? k / l : 0; free[i] = false; };
  L.forEach((_, i) => know(i));
  while (L.length > 2) {
    const n = L.length; let at = -1;
    for (let i = 0; i < n; i++) {
      if (K[i] < -1e-9 || (at >= 0 && Q[i] <= Q[at])) continue;
      if (!free[i]) {
        const a = L[(i + n - 1) % n], b = L[i], c = L[(i + 1) % n], x0 = Math.min(a[0], b[0], c[0]) - hair, x1 = Math.max(a[0], b[0], c[0]) + hair, y0 = Math.min(a[1], b[1], c[1]) - hair, y1 = Math.max(a[1], b[1], c[1]) + hair, [u, v, w] = hair ? [len(a, b) * hair, len(b, c) * hair, len(c, a) * hair] : [1e-9, 1e-9, 1e-9]; let ok = true;
        for (const p of L) if (p[0] >= x0 && p[0] <= x1 && p[1] >= y0 && p[1] <= y1 && !same(p, a) && !same(p, b) && !same(p, c) && cross(a, b, p) >= -u && cross(b, c, p) >= -v && cross(c, a, p) >= -w) { ok = false; break; }
        if (!ok) continue; free[i] = true;
      }
      at = i; if (Q[i] > 0.3) break;
    }
    // nothing left to cut but a sliver: the thinnest one, if it is no thicker than a hair, is closed as flat
    if (at < 0 && hair) { let thin = hair; for (let i = 0; i < n; i++) { const a = L[(i + n - 1) % n], b = L[i], c = L[(i + 1) % n], d = Math.abs(K[i]) / (Math.max(len(a, b), len(b, c), len(c, a)) || 1); if (d < thin) { thin = d; at = i; } } }
    if (at < 0) return null; out.push([L[(at + n - 1) % n][2], L[at][2], L[(at + 1) % n][2]]); got += K[at] / 2;
    for (const q of [L, K, Q, free]) q.splice(at, 1); if (L.length > 2) { know(at % L.length); know((at + L.length - 1) % L.length); }
  }
  return { out, got };
}

// ---------- meshes ----------
const as = (t, s) => { if (s != null) t.s = s; return t; }, flip = (t) => as([t[0], t[2], t[1]], t.s);
export function closed(m) { const c = new Map(); for (const [a, b, d] of m.t) for (const [p, q] of [[a, b], [b, d], [d, a]]) { const k = p < q ? p * 1e6 + q : q * 1e6 + p; c.set(k, (c.get(k) || 0) + (p < q ? 1 : -1)); } for (const v of c.values()) if (v) return false; return m.t.length > 3; }
export function volume(m) { let s = 0; for (const [i, j, k] of m.t) { const a = m.v[i], b = m.v[j], c = m.v[k]; s += a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]); } return s / 6; }
const tidy = (m) => { const at = new Map(), v = []; const t = m.t.map((q) => q.map((i) => { if (!at.has(i)) { at.set(i, v.length); v.push(m.v[i]); } return at.get(i); })); m.t.forEach((q, i) => as(t[i], q.s)); return { v, t }; };
// the skin between rings of equal length: the shorter way across each four-sided patch
// tag(r, i): the surface that side i of the stretch before ring r is part of
function skin(m, R, inside, tag = null) { for (let r = 1; r < R.length; r++) { const A = R[r - 1], B = R[r], n = A.length, D = (i, j) => { const a = m.v[i], b = m.v[j]; return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); }; for (let i = 0; i < n; i++) { const j = (i + 1) % n, q = D(A[i], B[j]) <= D(A[j], B[i]) ? [[A[i], A[j], B[j]], [A[i], B[j], B[i]]] : [[A[i], A[j], B[i]], [A[j], B[j], B[i]]]; for (const t of q) m.t.push(as(inside ? t : flip(t), tag?.(r, i))); } } }
const lay = (m, p, d) => p.map(([u, z]) => m.v.push([u, d, z]) - 1), flat = (m, idx) => idx.map((i) => [m.v[i][0], m.v[i][2], i]);

// The solid between the outlines, from depth a to depth b: { v, t } or { say }
export function solidOf(L, a = L.list[0].d, b = L.list[L.list.length - 1].d) {
  const m = { v: [], t: [] }, Q = L.rings(a, b), R = Q.map((s) => lay(m, s.p, s.d)); skin(m, R, false, sideOf(L, Q));
  const lo = triangulate(flat(m, R[0])), hi = triangulate(flat(m, R[R.length - 1])); if (!lo || !hi) return { say: 'an end of it could not be closed' };
  m.t.push(...lo.map((t) => as(t, 0)), ...hi.map((t) => as(flip(t), 1))); return sound(m);
}
const sideOf = (L, Q) => (r, i) => 10 + (L.part((Q[r - 1].d + Q[r].d) / 2) + 1) * 1000 + L.tag[i];
// The wall that is left round a cut: a block from u0 to u1, height z0 to z1 and depth 0 to T, less the shape between the outlines. The shape may touch
// or pass the block's sides, floor and top: it is cut off there.
export function cutBlock(L, { u0, u1, z0, z1, T }) {
  const m = { v: [], t: [] }, S = L.rings(0, T), all = S.map((s) => boxIn(s.p)), E = 12, far = (c, side, n) => { const w = side * Math.max(...all.map((b) => side * b[n])); return side * (c - w) > 0.01 ? c : w + side * E; },
    X = [far(u0, -1, 0), far(z0, -1, 1), far(u1, 1, 2), far(z1, 1, 3)];      // on the block's own side, unless the shape comes up to it: then outside it, and trimmed after
  const R = S.map((s) => lay(m, s.p, s.d)), box = [[X[0], X[1]], [X[2], X[1]], [X[2], X[3]], [X[0], X[3]]], A = lay(m, box, 0), B = lay(m, box, T); skin(m, R, true, sideOf(L, S)); skin(m, [A, B], false, (r, i) => 2 + i);
  const lo = triangulate(flat(m, A), [flat(m, R[0]).reverse()]), hi = triangulate(flat(m, B), [flat(m, R[R.length - 1]).reverse()]); if (!lo || !hi) return { say: 'the wall round it could not be closed' };
  m.t.push(...lo.map((t) => as(t, 0)), ...hi.map((t) => as(flip(t), 1))); let q = m; for (const [i, [k, c, side, x]] of [[0, u0, 1, X[0]], [0, u1, -1, X[2]], [2, z0, 1, X[1]], [2, z1, -1, X[3]]].entries()) { if (x === c) continue; q = clipMesh(q, k, c, side, true, [5, 3, 2, 4][i]).mesh; if (!q) return { say: 'the wall round it could not be closed' }; if (!q.t.length) return q; }
  return sound(q);
}
const sound = (m) => { const v = closed(m) ? volume(m) : 0; return v === 0 ? { say: 'the shape is not closed' } : v < 0 ? { v: m.v, t: m.t.map(flip) } : m; };

// where triangles cross the plane k = c, once for each edge, so neighbours stay joined
function crossing(m, k, c) {
  const v = m.v.map((p) => (Math.abs(p[k] - c) < 1e-6 && p[k] !== c ? p.map((x, i) => (i === k ? c : x)) : p)), side = v.map((p) => Math.sign(p[k] - c)), made = new Map();
  const cut = (i, j) => { const [a, b] = i < j ? [i, j] : [j, i], key = a * 1e6 + b; if (!made.has(key)) { const p = v[a], q = v[b], t = (c - p[k]) / (q[k] - p[k]), r = p.map((x, n) => x + (q[n] - x) * t); r[k] = c; made.set(key, v.push(r) - 1); side.push(0); } return made.get(key); };
  // the parts of a triangle on one side
  const part = (T, s) => { const o = []; for (let i = 0; i < 3; i++) { const a = T[i], b = T[(i + 1) % 3]; if (side[a] * s >= 0) o.push(a); if (side[a] * side[b] < 0) o.push(cut(a, b)); } return o.length < 3 || o.every((i) => side[i] === 0) ? [] : (o.length === 3 ? [o] : [[o[0], o[1], o[2]], [o[0], o[2], o[3]]]).map((t) => as(t, T.s)); };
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
    for (let n = 1; n < at.length; n++) { const q = P.filter((i) => v[i][k] >= at[n - 1] && v[i][k] <= at[n]); for (let i = 2; i < q.length; i++) t.push(as([q[0], q[i - 1], q[i]], T.s)); }
  }
  return { v, t };
}
// What is left on one side of the plane k = c, closed again there. loops: the outline of the cut face, as [other axis, other axis] points; mesh null if it could not be closed
export function clipMesh(m, k, c, side, cap = true, tag = 900000 + k * 2 + (side > 0 ? 1 : 0)) {      // tag: the surface the cut face is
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
    for (const { l, h } of outs) { const T = triangulate(l, h); if (!T) return { mesh: null, loops: solid }; t.push(...T.map((q) => as(q, tag))); }
  }
  return { mesh: tidy(out), loops: solid };
}
const inLoop = (q, l) => { const [x, y] = q.reduce((a, p) => [a[0] + p[0] / q.length, a[1] + p[1] / q.length], [0, 0]), hit = (px, py) => { let c = false; for (let i = 0, j = l.length - 1; i < l.length; j = i++) if ((l[i][1] > py) !== (l[j][1] > py) && px < ((l[j][0] - l[i][0]) * (py - l[i][1])) / (l[j][1] - l[i][1]) + l[i][0]) c = !c; return c; }; return hit(x, y) || q.every((p) => hit(p[0], p[1])); };

// A flat shape with holes, given a thickness from depth a to depth b: panes, posts, rails, frames
export function plate(outer, holes, a, b) {
  const m = { v: [], t: [] }, O = areaOf(outer) < 0 ? [...outer].reverse() : outer, H = holes.map((h) => (areaOf(h) > 0 ? [...h].reverse() : h)), lo = [O, ...H].map((r) => lay(m, r, a)), hi = [O, ...H].map((r) => lay(m, r, b));
  const f = triangulate(flat(m, lo[0]), lo.slice(1).map((r) => flat(m, r))); if (!f) return { say: 'a flat part could not be closed' };
  // its sides: one surface as long as the outline turns by no more than a curve's flat pieces do
  const side = [O, ...H].map((r, h) => { const n = r.length, t = []; let id = 0; const bend = (i) => { const a = r[(i + n - 1) % n], p = r[i], q = r[(i + 1) % n]; return Math.abs(Math.atan2(cross(a, p, q), (p[0] - a[0]) * (q[0] - p[0]) + (p[1] - a[1]) * (q[1] - p[1]))) > STEP * 1.05; }; for (let i = 0; i < n; i++) { if (i && bend(i)) id++; t.push(id); } if (id && !bend(0)) for (let i = 0; i < n; i++) if (t[i] === id) t[i] = 0; return t.map((x) => 10 + h * 1000 + x); });
  lo.forEach((r, i) => skin(m, [r, hi[i]], false, (_, k) => side[i][k])); const up = new Map(lo.flatMap((r, i) => r.map((x, j) => [x, hi[i][j]]))); m.t.push(...f.map((t) => as(t, 0)), ...f.map((t) => as(flip(t.map((i) => up.get(i))), 1))); return sound(m);
}
// Moved into another space, point by point (a wall's line, straight or bent). It always faces outwards after.
export function mapped(m, fn) { const q = { v: m.v.map(fn), t: m.t }; return volume(q) < 0 ? { v: q.v, t: q.t.map(flip) } : q; }
// A mesh whose triangles all say which surface they are part of. Where they don't, faces that turn by less than 20 degrees are taken to be one surface
export function named(m) {
  if (m.t.every((t) => t.s != null)) return m; const N = normals(m), by = new Map(), t = m.t.map((q) => as([...q], q.s)); let id = 1e6;
  t.forEach((T, f) => { for (let i = 0; i < 3; i++) { const a = T[i], b = T[(i + 1) % 3], k = a < b ? a * 1e6 + b : b * 1e6 + a; if (by.has(k)) by.get(k).push(f); else by.set(k, [f]); } });
  for (let f = 0; f < t.length; f++) { if (t[f].s != null) continue; const go = [f]; t[f].s = ++id; while (go.length) { const g = go.pop(), T = t[g]; for (let i = 0; i < 3; i++) { const a = T[i], b = T[(i + 1) % 3]; for (const h of by.get(a < b ? a * 1e6 + b : b * 1e6 + a)) if (t[h].s == null && N[g] && N[h] && N[g][0] * N[h][0] + N[g][1] * N[h][1] + N[g][2] * N[h][2] > 0.94) { t[h].s = id; go.push(h); } } } }
  return { v: m.v, t };
}
export const normals = (m) => m.t.map(([i, j, k]) => { const a = m.v[i], b = m.v[j], c = m.v[k], u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n); return l > 1e-9 ? n.map((x) => x / l) : null; });
// Are two surfaces of a mesh pieces of one curved one? The same number, or both over one curve of an outline (faces[s].bend: { of: which curve, d: the way the outline runs there }, solids.js) and next to each other on it.
// Where two far places of one curve meet, as at the ridge of an oval roof, the outline runs another way: that line is real
const NEXT = Math.cos((12 * Math.PI) / 180);
export function oneSurface(m, s, r) { if (s === r) return true; const a = m.faces?.[s], b = m.faces?.[r]; return !!(a?.bend && b?.bend) && a.bend.of === b.bend.of && a.part === b.part && (a.step || 0) === (b.step || 0) && a.id === b.id && a.bend.d[0] * b.bend.d[0] + a.bend.d[1] * b.bend.d[1] > NEXT; }
// the edges to draw: where the surface turns by more than so many degrees
export function creases(m, deg = 35) {
  const N = m.t.map(([i, j, k]) => { const a = m.v[i], b = m.v[j], c = m.v[k], u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n); return l > 1e-9 ? n.map((x) => x / l) : null; }), at = new Map(), out = [], c = Math.cos((deg * Math.PI) / 180);
  m.t.forEach((T, f) => { for (let i = 0; i < 3; i++) { const a = T[i], b = T[(i + 1) % 3], k = a < b ? a * 1e6 + b : b * 1e6 + a; if (at.has(k)) at.get(k)[2].push(f); else at.set(k, [a, b, [f]]); } });
  for (const [a, b, F] of at.values()) { const n = F.map((f) => N[f]).filter(Boolean); if (n.length === 2 && n[0][0] * n[1][0] + n[0][1] * n[1][1] + n[0][2] * n[1][2] < c) out.push([m.v[a], m.v[b]]); }
  return out;
}
