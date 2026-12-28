// landheights.js: how high the real ground lies on a lot (2026-12-27), measured from the air by the US Geological Survey (api/heights.py) and brought in when somebody asks for it. It is one piece of the land (terrain.js):
//   ground: { is: 'real', to: 'site', of, m: [x, y, step], n, z: [...], o: [x, y], T: [a, b, c, d, e, f], src, got }
//   m: the south-west one of its n by n points in the metres of the site, and how far apart they lie; z: centimetres, row by row from the south; of: which site
//   o: the place of the plan (cells) where the ground lies as far below the floor as was typed; T: from cells to metres as the building lay then, for a drawing that has lost its site
// The heights belong to the lot: move or turn the building there and it comes to stand on other ground.
import { siteNow } from './standing.js';
import { boxOf, CELL_IN } from './walls.js';
const siteKey = (S) => (S?.origin ? `${(+S.origin.lat).toFixed(6)},${(+S.origin.lon).toFixed(6)}` : ''), flat = (f) => { const o = f([0, 0]), x = f([1, 0]), y = f([0, 1]); return [o[0], o[1], x[0] - o[0], x[1] - o[1], y[0] - o[0], y[1] - o[1]].map((v) => Math.round(v * 1e6) / 1e6); };
// from cells to metres for these heights as things lie now; null: the drawing stands on another lot, where they say nothing
export function mapOf(g) { const S = siteNow(); return !S?.T?.back ? g.T : siteKey(S) === g.of ? flat(S.T.back) : null; }
// { at: ([x, y]) => inches over or under the ground at o, lo, hi }, for one way the building lies
export function heightsOf(g, T = mapOf(g)) {
  if (!T || !(g.n > 1) || g.z?.length !== g.n * g.n) return null; const { n, z } = g, [x0, y0, d] = g.m, c = (v) => Math.max(0, Math.min(n - 1.000001, v)), e = (i) => (i < 0 ? 0 : i >= n ? n - 1 : i);
  // a smooth sheet through the points (cubic B-spline): straight from one to the next, every contour line would have a kink at each of them
  const w = (t) => [(1 - t) ** 3 / 6, (3 * t ** 3 - 6 * t * t + 4) / 6, (-3 * t ** 3 + 3 * t * t + 3 * t + 1) / 6, t ** 3 / 6];
  const cm = ([x, y]) => { const u = c((T[0] + T[2] * x + T[4] * y - x0) / d), v = c((T[1] + T[3] * x + T[5] * y - y0) / d), i = Math.floor(u), j = Math.floor(v), A = w(u - i), B = w(v - j); let s = 0; for (let q = 0; q < 4; q++) { const r = e(j - 1 + q) * n; s += B[q] * (A[0] * z[r + e(i - 1)] + A[1] * z[r + i] + A[2] * z[r + e(i + 1)] + A[3] * z[r + e(i + 2)]); } return s; }, base = cm(g.o);
  return { at: (p) => (cm(p) - base) / 2.54, lo: (Math.min(...z) - base) / 2.54, hi: (Math.max(...z) - base) / 2.54 };
}
// The measured points carry a few centimetres of noise: each is evened out with its neighbours. No height moves far by it, and the contour lines become lines
export function evened(z, n) { const w = [1, 2, 1]; return z.map((_, k) => { const i = k % n, j = (k - i) / n; let s = 0, t = 0; for (let b = -1; b < 2; b++) for (let a = -1; a < 2; a++) { const x = i + a, y = j + b; if (x < 0 || y < 0 || x >= n || y >= n) continue; const q = w[a + 1] * w[b + 1]; s += q * z[y * n + x]; t += q; } return s / t; }); }
// the piece of land from an answer of the server. S: the site as it is drawn, o: the middle of the house, cells
export function realGround(id, a, S, o, z = 0) {
  const { n, r } = a, step = (2 * r) / n, back = S.T.back, up = []; for (let j = n - 1; j >= 0; j--) up.push(...a.z.slice(j * n, j * n + n)); const h = evened(up, n).map((v) => Math.round(v * 100)), x = -r + step / 2, C = [[-r, -r], [r, -r], [r, r], [-r, r]].map((q) => S.T(q)), r2 = (v) => Math.round(v * 100) / 100;
  return { t: 'addShape', id, label: 'Brought in the real heights of the ground', shape: { make: 'extrude', as: 'floor', h: -1, profile: { pts: C.map((p) => ({ p: p.map((v) => r2(v * CELL_IN)) })) }, ground: { is: 'real', to: 'site', of: siteKey(S), m: [x, x, step].map((v) => Math.round(v * 1e4) / 1e4), n, z: h, o: o.map(r2), T: flat(back), src: a.source, got: new Date().toISOString().slice(0, 10), z0: z } } };
}
// how far round the lot they have to reach, metres
export function reachOf(S, houses = []) { const P = [...(S.lot?.P || []), ...(S.others || []).flatMap((o) => o.P), ...houses.flat()].map((p) => S.T.back(p)), far = Math.max(25, ...P.map((p) => Math.max(Math.abs(p[0]), Math.abs(p[1])))) + 12; return Math.min(290, Math.ceil(far)); }
export async function fetchHeights(origin, r) {
  const n = Math.max(24, Math.min(96, Math.round((2 * r) / 1))); let a, b = null; try { a = await fetch(`/api/heights?lat=${origin.lat}&lon=${origin.lon}&r=${r}&n=${n}`); } catch { throw new Error('The heights could not be fetched. Is this computer online?'); }
  try { b = await a.json(); } catch { /* said below */ } if (!a.ok || !b?.z) throw new Error(b?.error || `The heights could not be fetched (${a.status}).`); return b;
}
export const middleOfHouse = (rings) => { const B = boxOf(rings.flat()); return [(B[0] + B[2]) / 2, (B[1] + B[3]) / 2]; };
