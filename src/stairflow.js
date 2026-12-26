// stairflow.js: a landing that goes on with the line of the stair (docs/geometry/STAIRS.md, section 1). Between two runs that bend, a landing with square corners would cut the sweep off:
// this one leaves the end of the first run the way that run arrives, bends on, and meets the start of the next the way it sets off, as wide as the two are. Pure; cells, plan coordinates
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k], sub = (a, b) => [a[0] - b[0], a[1] - b[1]], dot = (a, b) => a[0] * b[0] + a[1] * b[1], crs = (a, b) => a[0] * b[1] - a[1] * b[0], len = (a) => Math.hypot(a[0], a[1]), right = (d) => [-d[1], d[0]];

// from the end e of a run (its way w there, its half widths he: left, right, and ve: how fast they grow there) to the start s of the next (g, hs, vs): { L, th, at(length), pts, l, r } or null where there is no such way.
// l and r are its two edges, from the first run to the next, in pieces that turn less than 3 degrees each, so that walls along them stay smooth
export function flowOf(e, w, he, s, g, hs, ve = [0, 0], vs = [0, 0]) {
  const d = sub(s, e), c = len(d), th = Math.atan2(crs(w, g), dot(w, g)), a = Math.abs(th); if (c < 0.5 || a > 2.4 || dot(d, w) < 0.05 * c || dot(d, g) < 0.05 * c) return null;
  const h = a > 1e-3 ? ((4 / 3) * Math.tan(a / 4) * c) / (2 * Math.sin(a / 2)) : c / 3, B = [e, add(e, w, h), add(s, g, -h), s];
  const on = (u) => { const v = 1 - u, p = [0, 1].map((k) => v ** 3 * B[0][k] + 3 * v * v * u * B[1][k] + 3 * v * u * u * B[2][k] + u ** 3 * B[3][k]), q = [0, 1].map((k) => v * v * (B[1][k] - B[0][k]) + 2 * v * u * (B[2][k] - B[1][k]) + u * u * (B[3][k] - B[2][k])), l = len(q) || 1; return { p, d: [q[0] / l, q[1] / l] }; };
  const M = 96, S = [0]; for (let i = 1; i <= M; i++) S.push(S[i - 1] + len(sub(on(i / M).p, on((i - 1) / M).p))); const L = S[M], u = (x) => { if (x <= 0) return 0; if (x >= L) return 1; let i = 0, j = M; while (j - i > 1) { const m = (i + j) >> 1; if (S[m] <= x) i = m; else j = m; } return (i + (x - S[i]) / (S[i + 1] - S[i] || 1)) / M; };
  const wide = (x) => { const t = x / L, k = t * t * (3 - 2 * t), a = t * (1 - t) ** 2 * L, b = -t * t * (1 - t) * L; return [0, 1].map((i) => { const d = hs[i] - he[i], q = (v) => (v * d <= 0 ? 0 : Math.sign(d) * Math.min(Math.abs(v), (3 * Math.abs(d)) / L)); return he[i] + d * k + a * q(ve[i]) + b * q(vs[i]); }); };
  for (let n = Math.max(3, Math.ceil(a / 0.045), Math.ceil((L * 6) / 4)); n <= 200; n *= 2) {
    const Q = Array.from({ length: n + 1 }, (_, i) => { const x = (L * i) / n, q = i === 0 ? { p: e, d: w } : i === n ? { p: s, d: g } : on(u(x)), v = right(q.d), y = wide(x); return { ...q, l: add(q.p, v, -y[0]), r: add(q.p, v, y[1]) }; });
    const way = (k) => Q.slice(1).map((q, i) => sub(q[k], Q[i][k])), E = [way('l'), way('r')]; if (E.some((W) => W.some((v, i) => dot(v, Q[i].d) < (0.12 * L) / n))) return null;      // the inside of the bend has no room for it
    if (E.some((W) => W.some((v, i) => i && dot(v, W[i - 1]) < 0.9986 * len(v) * len(W[i - 1])))) continue; return { L, th, at: (x) => on(u(x)), wide, pts: Q.map((q) => q.p), l: Q.map((q) => q.l), r: Q.map((q) => q.r) };
  }
  return null;
}
// where one stands, and which way, x further on than e when one bends evenly by k (1 / cells) on the way
export function onArc(e, w, k, x) { if (Math.abs(k) < 1e-9) return { p: add(e, w, x), d: [...w] }; const r = 1 / k, v = right(w), a = k * x, C = Math.cos(a), D = Math.sin(a), rot = (q) => [q[0] * C - q[1] * D, q[0] * D + q[1] * C], O = add(e, v, r); return { p: add(O, rot(v), -r), d: rot(w) }; }
