// curve.js: one wall through many points (2026-12-18).
//
// A wall may carry via: [[x, y], ...], the points it passes through between its two ends. Its path is then the smooth
// curve through all of them: a cubic spline, so there is no kink and no jump in how tightly it bends from one point to
// the next. Moving one point reshapes the curve near it and hardly touches the rest. Where the first and last points are
// the same, the curve is a closed loop, smooth all the way round.
// tan: [a, b] holds a direction of travel at either end when the curve has to run smoothly on from something there;
// without one, the end bends like the circle through the nearest three points (so three points give very nearly an arc).
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]], add = (a, b) => [a[0] + b[0], a[1] + b[1]], mul = (a, k) => [a[0] * k, a[1] * k];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1], cross = (a, b) => a[0] * b[1] - a[1] * b[0], len = (a) => Math.hypot(a[0], a[1]);
const unit = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l]; };
const turn = (a, t) => [a[0] * Math.cos(t) - a[1] * Math.sin(t), a[0] * Math.sin(t) + a[1] * Math.cos(t)];
const angle = (a, b) => Math.atan2(cross(a, b), dot(a, b));

export const isSpline = (w) => !!w.via?.length;
export const isCurved = (w) => !!w.bulge || isSpline(w);
export const knotsOf = (w) => [[w.x1, w.y1], ...(w.via || []), [w.x2, w.y2]];
export const isLoop = (w) => (w.via?.length || 0) >= 2 && Math.hypot(w.x1 - w.x2, w.y1 - w.y2) < 1e-6;

// the direction at a of the circle through a, b and c: the chord a-b, turned back by the angle c sees it under
function circleDir(a, b, c) { const s = Math.sign(cross(sub(b, a), sub(c, b))); return unit(turn(sub(b, a), -s * Math.abs(angle(sub(a, c), sub(b, c))))); }

const memo = new Map();
// the solved curve: { P: points along it, T: the direction at each, S: the distance to each, K: how tightly it bends at
// each (1 / radius, + to the left), at: the index in P of every given point }
export function splineOf(w) {
  const key = JSON.stringify([w.x1, w.y1, w.via, w.x2, w.y2, w.tan || 0]); let c = memo.get(key);
  if (!c) { c = solve(knotsOf(w), w.tan || [], isLoop(w)); if (memo.size > 600) memo.clear(); memo.set(key, c); }
  return c;
}
const STRAY = 0.4 / 152.4;      // 0.4 mm, in cells
function solve(Q, tan, loop) {
  Q = Q.filter((q, i) => !i || len(sub(q, Q[i - 1])) > 1e-6); const n = Q.length - 1;
  if (n < 1) return { P: [Q[0], Q[0]], T: [[1, 0], [1, 0]], S: [0, 0], K: [0, 0], at: [0, 1] };
  // the parameter runs with the distance between the points, so adding a point on the curve barely changes its shape
  const c = [], h = []; for (let i = 0; i < n; i++) { c.push(len(sub(Q[i + 1], Q[i]))); h.push(c[i]); }
  const M = Array.from({ length: n + 1 }, () => [0, 0]);
  const mid = (hp, hn, a, b, d) => mul(add(mul(sub(b, a), hn / hp), mul(sub(d, b), hp / hn)), 3);
  if (loop) {      // the same equations all the way round: solved as one small dense system
    const A = [], B = [];
    for (let i = 0; i < n; i++) { const p = (i - 1 + n) % n, r = new Array(n).fill(0); r[p] += h[i]; r[i] += 2 * (h[p] + h[i]); r[(i + 1) % n] += h[p]; A.push(r); B.push(mid(h[p], h[i], Q[p], Q[i], Q[i + 1])); }
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { if (j === i || !A[j][i]) continue; const k = A[j][i] / A[i][i]; for (let m = i; m < n; m++) A[j][m] -= k * A[i][m]; B[j] = sub(B[j], mul(B[i], k)); }
    for (let i = 0; i < n; i++) M[i] = mul(B[i], 1 / A[i][i]); M[n] = M[0];
  } else {
    const d0 = tan[0] || (n > 1 ? circleDir(Q[0], Q[1], Q[2]) : null), d1 = tan[1] || (n > 1 ? mul(circleDir(Q[n], Q[n - 1], Q[n - 2]), -1) : null);
    // as long as the arc that leaves in that direction, not the straight line
    const size = (d, e, i) => { const f = Math.min(2.6, Math.abs(angle(d, e))); return (c[i] * (f < 1e-6 ? 1 : f / Math.sin(f > 1.6 ? 1.6 : f))) / h[i]; };
    const e0 = sub(Q[1], Q[0]), e1 = sub(Q[n], Q[n - 1]), u0 = d0 || unit(e0), u1 = d1 || unit(e1);
    M[0] = mul(u0, size(u0, e0, 0)); M[n] = mul(u1, size(u1, e1, n - 1));
    const cp = [], dp = [];
    for (let i = 1; i < n; i++) {
      const a = h[i], b = 2 * (h[i - 1] + h[i]), e = h[i - 1]; let r = mid(h[i - 1], h[i], Q[i - 1], Q[i], Q[i + 1]);
      if (i === 1) r = sub(r, mul(M[0], a)); if (i === n - 1) r = sub(r, mul(M[n], e));
      const k = i === 1 ? b : b - a * cp[i - 1]; cp[i] = e / k; dp[i] = mul(i === 1 ? r : sub(r, mul(dp[i - 1], a)), 1 / k);
    }
    for (let i = n - 1; i > 0; i--) M[i] = i === n - 1 ? dp[i] : sub(dp[i], mul(M[i + 1], cp[i]));
  }
  // points along it: close enough together that no step turns more than 4 degrees, and none stands more than STRAY off the
  // curve (the angle alone lets a big, gentle curve run 16 mm flat)
  const P = [], T = [], K = [], at = [0];
  const put = (i, u) => {
    const a = Q[i], b = Q[i + 1], H = h[i], m0 = mul(M[i], H), m1 = mul(M[i + 1], H), u2 = u * u, u3 = u2 * u;
    const f = (k) => a[k] * (2 * u3 - 3 * u2 + 1) + m0[k] * (u3 - 2 * u2 + u) + b[k] * (3 * u2 - 2 * u3) + m1[k] * (u3 - u2);
    const g = (k) => a[k] * (6 * u2 - 6 * u) + m0[k] * (3 * u2 - 4 * u + 1) + b[k] * (6 * u - 6 * u2) + m1[k] * (3 * u2 - 2 * u);
    const q = (k) => a[k] * (12 * u - 6) + m0[k] * (6 * u - 4) + b[k] * (6 - 12 * u) + m1[k] * (6 * u - 2);
    const v = [g(0), g(1)], s = len(v) || 1e-9; return { p: [f(0), f(1)], t: unit(v), k: cross(v, [q(0), q(1)]) / (s * s * s) };
  };
  // the middle of a straight piece against the curve itself: half way between two points, how far the chord is from where the curve runs
  const stray = (pts) => { let w = 0; for (let j = 1; j < pts.length; j++) { const a = pts[j - 1], b = pts[j]; w = Math.max(w, (len(sub(b.p, a.p)) ** 2 * Math.max(Math.abs(a.k), Math.abs(b.k))) / 8); } return w; };
  const push = (o) => { P.push(o.p); T.push(o.t); K.push(o.k); };
  for (let i = 0; i < n; i++) {
    let m = 2, pts; const most = () => { let w = 0; for (let j = 1; j <= m; j++) w = Math.max(w, Math.abs(angle(pts[j - 1].t, pts[j].t))); return w; };
    for (;;) { pts = Array.from({ length: m + 1 }, (_, j) => put(i, j / m)); const w = Math.max(most() / (4 * Math.PI / 180), Math.sqrt(stray(pts) / STRAY)); if (w <= 1 || m >= 96) break; m = Math.min(96, Math.max(m + 1, Math.ceil(m * Math.min(w, 4)))); }
    if (!i) push(put(0, 0)); for (let j = 1; j < m; j++) push(put(i, j / m)); push(put(i, 1));
    P[P.length - 1] = Q[i + 1]; at.push(P.length - 1);
  }
  P[0] = Q[0];
  const S = [0]; for (let i = 1; i < P.length; i++) S.push(S[i - 1] + len(sub(P[i], P[i - 1])));
  return { P, T, S, K, at };
}
// the path a wall is solved on: the curve's points, plus one a hair from each end along the true direction there, so how
// it meets its neighbour is read exactly (as for arcs)
export function splinePath(w) {
  const c = splineOf(w), P = c.P.map((q) => [...q]), n = P.length, e = Math.min(1e-3 * c.S[n - 1], len(sub(P[1], P[0])) / 4, len(sub(P[n - 1], P[n - 2])) / 4);
  return [P[0], add(P[0], mul(c.T[0], e)), ...P.slice(1, -1), sub(P[n - 1], mul(c.T[n - 1], e)), P[n - 1]];
}
// the curve as a measured path (openings.js, frame): exact at its points, smooth directions between them
export function splineFrame(w) {
  const { P, T, S, K } = splineOf(w), n = P.length, L = S[n - 1], left = (d) => [-d[1], d[0]];
  const at = (s) => {
    if (s <= 0) return { p: add(P[0], mul(T[0], s)), t: T[0], n: left(T[0]), k: K[0] };
    if (s >= L) return { p: add(P[n - 1], mul(T[n - 1], s - L)), t: T[n - 1], n: left(T[n - 1]), k: K[n - 1] };
    let a = 0, b = n - 1; while (b - a > 1) { const m = (a + b) >> 1; if (S[m] <= s) a = m; else b = m; }
    const u = (s - S[a]) / (S[b] - S[a] || 1), t = unit(add(mul(T[a], 1 - u), mul(T[b], u)));
    return { p: add(P[a], mul(sub(P[b], P[a]), u)), t, n: left(t), k: K[a] * (1 - u) + K[b] * u };
  };
  const near = (p) => {
    let best = { d: Infinity, s: 0 };
    for (let i = 1; i < n; i++) { const a = P[i - 1], e = sub(P[i], a), l2 = dot(e, e) || 1, u = Math.max(0, Math.min(1, dot(sub(p, a), e) / l2)), d = len(sub(p, add(a, mul(e, u)))); if (d < best.d) best = { d, s: S[i - 1] + u * Math.sqrt(l2) }; }
    return best;
  };
  const along = (p) => { const b = near(p); if (b.s <= 1e-9) return Math.min(0, dot(sub(p, P[0]), T[0])); if (b.s >= L - 1e-9) return L + Math.max(0, dot(sub(p, P[n - 1]), T[n - 1])); return b.s; };
  return { w, L, arc: null, spline: true, at, along, off: (p) => near(p).d, P, S };
}
export const tightest = (w) => { const { K } = splineOf(w); return 1 / Math.max(1e-9, ...K.map(Math.abs)); };      // smallest radius, cells
// A curve through as few points as keep it within tol of a path: it starts with the ones given and adds one wherever it
// strays most. ss: distances along the source frame F; at(s): the point wanted there; dirs: the directions at the ends.
const r6 = (v) => Math.round(v * 1e6) / 1e6;
function fit(at, ss, tan, tol = 0.02) {      // 0.02 cells: an eighth of an inch
  let w;
  for (let round = 0; round < 24; round++) {
    const Q = ss.map((s) => at(s).map(r6)), n = Q.length - 1;
    w = { x1: Q[0][0], y1: Q[0][1], via: Q.slice(1, n), x2: Q[n][0], y2: Q[n][1], ...(tan ? { tan: tan.map((t) => t.map(r6)) } : {}) };
    const G = splineFrame(w), K = splineOf(w), add_ = [];
    for (let i = 1; i <= n; i++) {      // each span checked on its own; the worst place in it becomes a point
      let worst = tol, where = null; for (let k = 1; k < 8; k++) { const s = ss[i - 1] + ((ss[i] - ss[i - 1]) * k) / 8, d = G.off(at(s)); if (d > worst) { worst = d; where = s; } }
      if (where != null) add_.push((ss[i - 1] + ss[i]) / 2);
    }
    if (!add_.length || K.P.length > 2000) break; ss = [...ss, ...add_].sort((a, b) => a - b);
  }
  return w;
}
const knotStops = (w) => { const c = splineOf(w); return c.at.map((i) => c.S[i]); };
// The stretch from s0 to s1 as a wall of its own: { x1, y1, via, x2, y2, tan }, the same shape to an eighth of an inch.
export function pieceOf(w, s0, s1) {
  const F = splineFrame(w), gap = Math.min(0.5, (s1 - s0) / 6), in_ = knotStops(w).filter((s) => s > s0 + gap && s < s1 - gap);
  return fit((s) => F.at(s).p, [s0, ...(in_.length ? in_ : [(s0 + s1) / 2]), s1], [F.at(s0).t, F.at(s1).t]);
}
// a parallel curve at distance d (+ to the left), or null where the bend is too tight for it to exist
export function offsetCurve(w, d) {
  const c = splineOf(w), F = splineFrame(w), loop = isLoop(w); if (c.K.some((k) => 1 - d * k < 0.05)) return null;
  const o = fit((s) => { const f = F.at(s >= F.L - 1e-9 && loop ? 0 : s); return add(f.p, mul(f.n, d)); }, knotStops(w), loop ? null : [F.at(0).t, F.at(F.L).t]);
  return o;
}
// move every point of a wall by a map (and turn its end directions)
export function mapCurve(w, T) {
  if (w.via) w.via = w.via.map(([x, y]) => T(x, y));
  if (w.tan) { const o = T(0, 0); w.tan = w.tan.map((t) => (t ? unit(sub(T(t[0], t[1]), o)) : null)); }
}
