// stairbend.js: is there a line from here to there, setting off and arriving as asked, that nowhere bends more than it may (docs/geometry/STAIRS.md, section 6)? The bend of many short pieces is looked for together, by least
// squares, from a few very different lines to begin with. Pure numbers; stairfix.js asks when none of its quick ways to move a landing will do.
const M0 = 72, START = [[0, 1], [1, 1], [-1, 1], [1, 2], [-1, 2], [0.5, 1], [-0.5, 1], [2, 1], [-2, 1]];

// from, to: { p, d } where it sets off and arrives, and the way it goes there; turn: how far it turns on the way (radians). parts: [{ len, cap(u, way) }] one after the other: how much it may bend (1 / cells) at the share u of the
// whole way to the left (way -1) and to the right (1). keep: how even it should be. tries: how many lines to begin with. { L, at(s): { p, d, k } }, or null where none is found
export function bendWithin({ from, to, turn, parts, keep = 0.15, tries = START.length, off = 0.02 }) {
  const L = parts.reduce((a, q) => a + q.len, 0), E = []; let s0 = 0; for (const q of parts) { const m = Math.max(3, Math.round((M0 * q.len) / L)), h = q.len / m; for (let j = 0; j < m; j++) { const s = s0 + j * h, u = (s + h / 2) / L; E.push({ s, h, l: q.cap(u, -1), r: q.cap(u, 1) }); } s0 += q.len; }
  const M = E.length, t0 = Math.atan2(from.d[1], from.d[0]), run = (K) => { let [x, y] = from.p, t = t0; const X = new Float64Array(M), Y = new Float64Array(M); for (let j = 0; j < M; j++) { const h = E[j].h, m = t + (K[j] * h) / 2; X[j] = x + (Math.cos(m) * h) / 2; Y[j] = y + (Math.sin(m) * h) / 2; x += Math.cos(m) * h; y += Math.sin(m) * h; t += K[j] * h; } return { x, y, t, X, Y }; };
  const A = 30, B = 200, OVER = 60, most = (K, j) => (K[j] < 0 ? E[j].l : E[j].r), cost = (K, r) => { let c = ((r.x - to.p[0]) * A) ** 2 + ((r.y - to.p[1]) * A) ** 2 + ((r.t - t0 - turn) * B) ** 2; for (let j = 0; j < M; j++) { const o = Math.abs(K[j]) - most(K, j); if (o > 0) c += (o * OVER) ** 2; if (j) c += ((K[j] - K[j - 1]) * keep) ** 2; } return c; };
  for (const [a, w] of START.slice(0, tries)) {
    let K = Float64Array.from(E, (e) => { const u = (e.s + e.h / 2) / L; return turn / L + a * 0.12 * Math.cos(Math.PI * u * w); }), R = run(K), c = cost(K, R), lam = 1e-2;
    for (let n = 0; n < 160; n++) {
      // the pull of every piece: on its neighbours (three numbers a row), and through where the line ends (three rows more), so that a step costs little
      const dg = new Float64Array(M), sd = new Float64Array(M), b = new Float64Array(M), J = [new Float64Array(M), new Float64Array(M), new Float64Array(M)], ex = (R.x - to.p[0]) * A, ey = (R.y - to.p[1]) * A, et = (R.t - t0 - turn) * B, k2 = keep * keep;
      for (let j = 0; j < M; j++) { const h = E[j].h; J[0][j] = -(R.y - R.Y[j]) * h * A; J[1][j] = (R.x - R.X[j]) * h * A; J[2][j] = h * B; b[j] = -(J[0][j] * ex + J[1][j] * ey + J[2][j] * et); const o = Math.abs(K[j]) - most(K, j); if (o > 0) { dg[j] += OVER * OVER; b[j] -= OVER * OVER * o * Math.sign(K[j]); } if (j) { dg[j] += k2; b[j] -= k2 * (K[j] - K[j - 1]); sd[j] = -k2; } if (j < M - 1) { dg[j] += k2; b[j] -= k2 * (K[j] - K[j + 1]); } }
      let done = true; for (let t = 0; t < 9; t++) {
        const x = step(dg, sd, b, J, lam); if (!x) { lam *= 6; continue; } const K2 = K.map((v, j) => v + x[j]), R2 = run(K2), c2 = cost(K2, R2); if (c2 < c) { done = c - c2 < 1e-6 * c || c2 < 1e-9; K = K2; R = R2; c = c2; lam = Math.max(1e-8, lam / 5); break; } lam *= 6;
      } if (done) break;
    }
    if (Math.hypot(R.x - to.p[0], R.y - to.p[1]) > off || Math.abs(R.t - t0 - turn) > off / 10 || K.some((k, j) => Math.abs(k) > most(K, j) * 1.004 + 2e-5)) continue;
    const P = []; { let [x, y] = from.p, t = t0; for (let j = 0; j < M; j++) { P.push([x, y, t]); const h = E[j].h, m = t + (K[j] * h) / 2; x += Math.cos(m) * h; y += Math.sin(m) * h; t += K[j] * h; } }
    return { L, at: (s) => { let i = 0, z = M; while (z - i > 1) { const m = (i + z) >> 1; if (E[m].s <= s) i = m; else z = m; } const [x, y, t] = P[i], q = Math.max(0, Math.min(E[i].h, s - E[i].s)), m = t + (K[i] * q) / 2, a1 = t + K[i] * q; return { p: [x + Math.cos(m) * q, y + Math.sin(m) * q], d: [Math.cos(a1), Math.sin(a1)], k: K[i] }; } };
  }
  return null;
}
// (tridiagonal + lam + J J') x = b
function step(dg, sd, b, J, lam) {
  const n = b.length, c = new Float64Array(n), w = new Float64Array(n), low = (v) => { const x = new Float64Array(n); x[0] = v[0] / w[0]; for (let i = 1; i < n; i++) x[i] = (v[i] - sd[i] * x[i - 1]) / w[i]; for (let i = n - 2; i >= 0; i--) x[i] -= c[i] * x[i + 1]; return x; };
  w[0] = dg[0] + lam; for (let i = 1; i < n; i++) { c[i - 1] = sd[i] / w[i - 1]; w[i] = dg[i] + lam - sd[i] * c[i - 1]; if (!(w[i] > 0)) return null; }
  const x = low(b), Z = J.map(low), dot = (p, q) => { let t = 0; for (let i = 0; i < n; i++) t += p[i] * q[i]; return t; }, G = [0, 1, 2].map((i) => [0, 1, 2].map((j) => dot(J[i], Z[j]) + (i === j ? 1 : 0))), v = J.map((q) => dot(q, x));
  for (let i = 0; i < 3; i++) { let q = i; for (let j = i + 1; j < 3; j++) if (Math.abs(G[j][i]) > Math.abs(G[q][i])) q = j; [G[i], G[q]] = [G[q], G[i]]; [v[i], v[q]] = [v[q], v[i]]; if (!(Math.abs(G[i][i]) > 1e-30)) return null; for (let j = 0; j < 3; j++) if (j !== i) { const f = G[j][i] / G[i][i]; for (let m = i; m < 3; m++) G[j][m] -= f * G[i][m]; v[j] -= f * v[i]; } }
  const y = v.map((q, i) => q / G[i][i]); for (let i = 0; i < n; i++) x[i] -= Z[0][i] * y[0] + Z[1][i] * y[1] + Z[2][i] * y[2]; return x;
}
