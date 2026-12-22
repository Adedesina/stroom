// ray.js: where a ray first meets a mesh (2026-12-22). The triangles are sorted once into boxes within boxes, kept by the mesh itself, so that pointing at a building of
// fourteen storeys asks a few dozen of its triangles and not all of them. Meshes are those of loft.js: { v: [[x, y, z]...], t: [[i, j, k]...] }. No page, no three.js.
const trees = new WeakMap(), LEAF = 6;
function treeOf(m) {
  let T = trees.get(m); if (T) return T; const n = m.t.length, B = new Float64Array(n * 6), C = new Float64Array(n * 3), order = Uint32Array.from({ length: n }, (_, i) => i), box = [], kids = [];
  m.t.forEach((t, i) => { for (let k = 0; k < 3; k++) { const a = m.v[t[0]][k], b = m.v[t[1]][k], c = m.v[t[2]][k], lo = Math.min(a, b, c), hi = Math.max(a, b, c); B[i * 6 + k] = lo; B[i * 6 + 3 + k] = hi; C[i * 3 + k] = (lo + hi) / 2; } });
  const make = (from, to) => {
    const at = kids.length / 3, b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity], c = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]; kids.push(-1, from, to); for (let q = from; q < to; q++) { const i = order[q]; for (let k = 0; k < 3; k++) { if (B[i * 6 + k] < b[k]) b[k] = B[i * 6 + k]; if (B[i * 6 + 3 + k] > b[3 + k]) b[3 + k] = B[i * 6 + 3 + k]; const x = C[i * 3 + k]; if (x < c[k]) c[k] = x; if (x > c[3 + k]) c[3 + k] = x; } }
    box.push(...b); if (to - from <= LEAF) return at; const w = [0, 1, 2].map((k) => c[3 + k] - c[k]), k = w.indexOf(Math.max(...w)); if (!(w[k] > 1e-9)) return at;
    const cut = (c[k] + c[3 + k]) / 2; let i = from, j = to - 1; while (i <= j) { if (C[order[i] * 3 + k] < cut) i++; else { const x = order[i]; order[i] = order[j]; order[j] = x; j--; } } if (i === from || i === to) return at;
    make(from, i); kids[at * 3] = make(i, to); return at;
  };
  if (n) make(0, n); T = { box: Float64Array.from(box), kids, order }; trees.set(m, T); return T;
}
const into = (b, at, o, q, most) => { let lo = 0, hi = most; for (let k = 0; k < 3; k++) { let a = (b[at + k] - o[k]) * q[k], c = (b[at + 3 + k] - o[k]) * q[k]; if (a !== a || c !== c) { if (o[k] < b[at + k] - 1e-9 || o[k] > b[at + 3 + k] + 1e-9) return false; continue; } if (a > c) { const x = a; a = c; c = x; } if (a > lo) lo = a; if (c < hi) hi = c; if (lo > hi) return false; } return true; };
// o: where it starts, d: which way. { t: how far, in lengths of d, tri } or null
export function hitMesh(m, o, d, most = Infinity) {
  const T = treeOf(m); if (!T.order.length) return null; const q = d.map((x) => 1 / x), go = [0]; let best = null;
  while (go.length) {
    const at = go.pop(); if (!into(T.box, at * 6, o, q, best ? best.t : most)) continue; const far = T.kids[at * 3]; if (far > 0) { go.push(far, at + 1); continue; }
    for (let i = T.kids[at * 3 + 1]; i < T.kids[at * 3 + 2]; i++) {
      const tri = T.order[i], [a, b, c] = m.t[tri].map((x) => m.v[x]), e0 = b[0] - a[0], e1 = b[1] - a[1], e2 = b[2] - a[2], f0 = c[0] - a[0], f1 = c[1] - a[1], f2 = c[2] - a[2], p0 = d[1] * f2 - d[2] * f1, p1 = d[2] * f0 - d[0] * f2, p2 = d[0] * f1 - d[1] * f0, det = e0 * p0 + e1 * p1 + e2 * p2; if (Math.abs(det) < 1e-12) continue;
      const s0 = o[0] - a[0], s1 = o[1] - a[1], s2 = o[2] - a[2], u = (s0 * p0 + s1 * p1 + s2 * p2) / det; if (u < -1e-9 || u > 1 + 1e-9) continue; const r0 = s1 * e2 - s2 * e1, r1 = s2 * e0 - s0 * e2, r2 = s0 * e1 - s1 * e0, v = (d[0] * r0 + d[1] * r1 + d[2] * r2) / det; if (v < -1e-9 || u + v > 1 + 1e-9) continue;
      const t = (f0 * r0 + f1 * r1 + f2 * r2) / det; if (t > 1e-6 && t < (best ? best.t : most)) best = { t, tri };
    }
  }
  return best;
}
