// goodpic.js: a piece in its own colors, seen from the front, the right and above, on a small canvas (2026-12-25). Plain 2D drawing: a shelf of cards needs no 3D view.
import { goodOf, builtGood, meshOf, colorOf, seeThrough, normalsOf } from '../goods.js';
const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)), S = Math.SQRT1_2, K = Math.sqrt(1 / 6), L = [-0.35, 0.6, 0.72];
// u right and down, v left and down (the front looks at us from the left), z up
const at = ([u, v, z]) => [(u - v) * S, (u + v) * K - z * 2 * K], near = ([u, v, z]) => u + v + z;
export function goodPicture(cv, id, w, h, { look = {}, size = null } = {}) {
  const g0 = goodOf(id), z = Math.min(2, globalThis.devicePixelRatio || 1); cv.width = Math.round(w * z); cv.height = Math.round(h * z); if (cv.style) { cv.style.width = `${w}px`; cv.style.height = `${h}px`; } if (!g0) return;
  const [W, D, H] = size || g0.sizes[0].slice(1), B = builtGood(id, W, D, H), C = { ...g0.colors, ...look }, T = [], X = [1e9, 1e9, -1e9, -1e9];
  for (const q of B.parts) { const m = meshOf(q), nn = normalsOf(m), c = rgb(colorOf(C[q.slot])), P = m.v.map(at); for (const p of P) { X[0] = Math.min(X[0], p[0]); X[1] = Math.min(X[1], p[1]); X[2] = Math.max(X[2], p[0]); X[3] = Math.max(X[3], p[1]); }
    m.t.forEach((t, ti) => { const [a, b, e] = t.map((i) => m.v[i]), n = [(b[1] - a[1]) * (e[2] - a[2]) - (b[2] - a[2]) * (e[1] - a[1]), (b[2] - a[2]) * (e[0] - a[0]) - (b[0] - a[0]) * (e[2] - a[2]), (b[0] - a[0]) * (e[1] - a[1]) - (b[1] - a[1]) * (e[0] - a[0])], l = Math.hypot(...n); if (l < 1e-9 || n[0] + n[1] + n[2] < 1e-9) return;
      const f = nn[ti].map((q) => 0.62 + 0.42 * Math.max(0, q[0] * L[0] + q[1] * L[1] + q[2] * L[2])); T.push({ z: [near(a), near(b), near(e)], p: t.map((i) => P[i]), c, f, g: seeThrough(C[q.slot]) }); }); }
  if (!T.length) return; const pad = 5 * z, N = cv.width, M = cv.height, k = Math.min((N - pad * 2) / Math.max(1, X[2] - X[0]), (M - pad * 2) / Math.max(1, X[3] - X[1])), ox = N / 2 - (k * (X[0] + X[2])) / 2, oy = M / 2 - (k * (X[1] + X[3])) / 2, g = cv.getContext('2d'), I = g.createImageData(N, M), px = I.data, deep = new Float32Array(N * M).fill(-1e9);
  // each point shows what is nearest there; glass is laid over last
  for (const t of T.sort((a, b) => (a.g ? 1 : 0) - (b.g ? 1 : 0))) {
    const [a, b, c] = t.p.map(([x, y]) => [x * k + ox, y * k + oy]), A = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); if (Math.abs(A) < 1e-6) continue;
    for (let y = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]) - 0.5)); y <= Math.min(M - 1, Math.ceil(Math.max(a[1], b[1], c[1]))); y++) for (let x = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]) - 0.5)); x <= Math.min(N - 1, Math.ceil(Math.max(a[0], b[0], c[0]))); x++) {
      const p = x + 0.5, q = y + 0.5, m = ((b[0] - p) * (c[1] - q) - (b[1] - q) * (c[0] - p)) / A, n = ((c[0] - p) * (a[1] - q) - (c[1] - q) * (a[0] - p)) / A, r = 1 - m - n; if (m < -1e-4 || n < -1e-4 || r < -1e-4) continue;
      const d = m * t.z[0] + n * t.z[1] + r * t.z[2], o = y * N + x; if (d <= deep[o]) continue; const f = t.g ? 0.35 : 1, had = px[o * 4 + 3] / 255, al = f + had * (1 - f), lit = m * t.f[0] + n * t.f[1] + r * t.f[2]; for (let j = 0; j < 3; j++) px[o * 4 + j] = (Math.min(255, t.c[j] * lit) * f + px[o * 4 + j] * had * (1 - f)) / al; px[o * 4 + 3] = al * 255; if (!t.g) deep[o] = d;
    }
  }
  g.putImageData(I, 0, 0);
}
