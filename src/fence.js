// fence.js: a fence that stands on the ground (2026-12-27). It is a piece of the ground (ground.js) with a line down its middle, as a street has (street.js), but takes no ground away and makes no room:
//   ground: { is: 'fence', kind, tall, mat, gates: [{ at, wide }] }   inches; at: the middle of a gate, along the fence from where it begins
// Between two posts it follows the ground in a straight line, so on a slope its panels lean along and its posts stay upright (terrain.js).
//   mesh    panels of wire mesh, each welded into a frame of square tube, held by short brackets between separate posts that stand a little higher       bars    upright bars between two rails
//   boards  upright boards, close together       slats   level boards with gaps
// Sizes are ours, from looking at such fences: nothing is held to a code or to a maker.
import { middleOf } from './street.js';
import { CELL_IN } from './walls.js';
export const FENCES = { mesh: { n: 'Wire mesh', tall: 48, mat: 'white', bay: 72, post: 2.5 }, bars: { n: 'Bars', tall: 48, mat: 'black', bay: 96, post: 2.5 }, boards: { n: 'Boards', tall: 72, mat: 'wood', bay: 96, post: 3.5 }, slats: { n: 'Slats', tall: 72, mat: 'wood', bay: 72, post: 3.5 } };
export const FENCE_MATS = { white: 'White', black: 'Black', steel: 'Steel', wood: 'Wood' }, GATE = 42;
const LOOK = { white: 'paint', black: 'black', steel: 'steel', wood: 'wood' };
// { line, S: how far each corner lies along it, L: inches, runs: [{ a, b, gate }], posts: [along], at(s) => { p, u }, n of gates left out }
export function fenceOf(sh) {
  const line = middleOf(sh); if (!line || line.length < 2) return null; const g = sh.ground, K = FENCES[g.kind] || FENCES.mesh, P = line.map((p) => p.map((v) => v * CELL_IN)), S = [0]; for (let i = 1; i < P.length; i++) S.push(S[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); const L = S[S.length - 1]; if (!(L > 6)) return null;
  const seg = (s) => { let i = 1; while (i < P.length - 1 && s > S[i] - 1e-6) i++; return i; }, at = (s, i = seg(s)) => { const l = S[i] - S[i - 1] || 1, u = [(P[i][0] - P[i - 1][0]) / l, (P[i][1] - P[i - 1][1]) / l], k = s - S[i - 1]; return { p: [P[i - 1][0] + u[0] * k, P[i - 1][1] + u[1] * k], u }; };
  // a gate lies within one straight stretch, its two posts beside it
  const e = K.post, gates = []; for (const q of [...(g.gates || [])].map((q, k) => ({ ...q, k })).sort((a, b) => a.at - b.at)) { const i = seg(Math.max(0, Math.min(L, q.at))), a0 = Math.max(S[i - 1], gates.length ? gates[gates.length - 1].b : 0), w = Math.min(q.wide || GATE, S[i] - a0 - e); if (w < 18) continue; const m = Math.max(a0 + (w + e) / 2, Math.min(S[i] - (w + e) / 2, q.at)); gates.push({ a: m - (w + e) / 2, b: m + (w + e) / 2, wide: w, k: q.k }); }
  const stops = [...S, ...gates.flatMap((q) => [q.a, q.b])].sort((a, b) => a - b).filter((s, i, A) => !i || s - A[i - 1] > 0.5), runs = [], posts = [0]; for (let i = 1; i < stops.length; i++) { const [a, b] = [stops[i - 1], stops[i]], gate = gates.find((q) => Math.abs(q.a - a) < 1 && Math.abs(q.b - b) < 1), n = gate ? 1 : Math.max(1, Math.ceil((b - a) / K.bay - 0.02)); for (let k = 0; k < n; k++) { const q = { a: a + ((b - a) * k) / n, b: a + ((b - a) * (k + 1)) / n, seg: seg((a + b) / 2), ...(gate ? { gate } : {}) }; runs.push(q); posts.push(q.b); } }
  const shut = Math.hypot(P[0][0] - P[P.length - 1][0], P[0][1] - P[P.length - 1][1]) < 1; if (shut) posts.pop(); return { K, kind: FENCES[g.kind] ? g.kind : 'mesh', tall: g.tall || K.tall, mat: LOOK[g.mat || K.mat] || 'paint', P, S, L, seg, at, runs, posts, gates, shut };
}
// the place along a fence nearest to a point of the plan: { s, d } inches
export function onFence(F, [x, y]) { const q = [x * CELL_IN, y * CELL_IN]; let best = { d: Infinity, s: 0 }; for (let i = 1; i < F.P.length; i++) { const l = F.S[i] - F.S[i - 1], { u } = F.at(F.S[i - 1], i), t = Math.max(0, Math.min(l, (q[0] - F.P[i - 1][0]) * u[0] + (q[1] - F.P[i - 1][1]) * u[1])), d = Math.hypot(F.P[i - 1][0] + u[0] * t - q[0], F.P[i - 1][1] + u[1] * t - q[1]); if (d < best.d) best = { d, s: F.S[i - 1] + t }; } return best; }
const SIDES = [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]];
// all of it as one closed solid of many parts, or with part: 'frame' | 'wire' one of the two. every: only each so many of its wires, for a drawing in lines, which would be black with all of them. { v: [[x, y, z]] inches from the floor, t, faces }. ground: ([x, y] cells) => inches
export function fenceMesh(F, ground, id, { part = null, every = 1 } = {}) {
  const v = [], t = [], tags = new Set(), G = (s, i) => { const { p } = F.at(s, i); return ground([p[0] / CELL_IN, p[1] / CELL_IN]); };
  // a bar from a to b along the stretch, lo to hi over the ground (which goes from za at sa to zb at sb), c0 to c1 across it
  const bar = (r, a, b, lo, hi, c0, c1, wire = false) => { if (part && wire !== (part === 'wire')) return; const n = v.length, z = (s) => r.za + ((r.zb - r.za) * (s - r.a)) / (r.b - r.a), { p, u } = F.at(r.a, r.seg), at = (s, c, h) => v.push([p[0] + u[0] * (s - r.a) - u[1] * c, p[1] + u[1] * (s - r.a) + u[0] * c, z(s) + h]); for (const h of [lo, hi]) { at(a, c0, h); at(b, c0, h); at(b, c1, h); at(a, c1, h); } SIDES.forEach((q, k) => { const tag = 10 * r.seg + k; tags.add(tag); for (const T of [[q[0], q[1], q[2]], [q[0], q[2], q[3]]]) { const w = T.map((i) => i + n); w.s = tag; t.push(w); } }); };
  const { tall: H, kind, K } = F, e = K.post / 2, over = kind === 'mesh' ? 3 : kind === 'bars' ? 2 : 1;
  for (const s of F.posts) { const i = F.seg(s), z = G(s, i); bar({ a: s - 1, b: s + 1, za: z, zb: z, seg: i }, s - e, s + e, -8, H + over, -e, e); }
  for (const q of F.runs) {
    const r = { ...q, za: G(q.a, q.seg), zb: G(q.b, q.seg) }, a = q.a + e, b = q.b - e; if (b - a < 1) continue; const gate = !!q.gate, tube = kind === 'mesh' ? 1 : 0.75;
    if (kind === 'mesh') {
      const gap = b - a > 12 ? 1.75 : 0, a0 = a + gap, b0 = b - gap, lo = 3, w = 2; if (b0 - a0 < 4) continue; for (const [x, y] of [[a0, a0 + w], [b0 - w, b0]]) bar(r, x, y, lo, H, -tube, tube); for (const [x, y] of [[lo, lo + w], [H - w, H]]) bar(r, a0 + w, b0 - w, x, y, -tube, tube);
      if (gap) for (const h of [lo + 5, H - 7]) for (const [x, y] of [[a, a0], [b0, b]]) bar(r, x, y, h, h + 1.25, -0.5, 0.5);
      // the wires: level ones close together, upright ones behind them
      const c = 0.1, up = H - lo - 2 * w, m = Math.max(1, Math.round(up / 2.75)), l = b0 - a0 - 2 * w, n = Math.max(1, Math.round(l / 5)); for (let i = 1; i < m; i++) { if (i % every) continue; const z = lo + w + (up * i) / m; bar(r, a0 + w, b0 - w, z - c, z + c, -c, c, true); } for (let i = 1; i < n; i++) { if (i % every) continue; const x = a0 + w + (l * i) / n; bar(r, x - c, x + c, lo + w, H - w, c, 3 * c, true); }
    } else if (kind === 'bars') {
      const g_ = gate ? 0.75 : 0, a0 = a + g_, b0 = b - g_; for (const z of [4, H - 6]) bar(r, a0, b0, z, z + 1.5, -0.6, 0.6); if (gate) for (const [x, y] of [[a0, a0 + 1.25], [b0 - 1.25, b0]]) bar(r, x, y, 5.5, H - 6, -0.6, 0.6); const l = b0 - a0, m = Math.max(1, Math.floor(l / 4.4)); for (let i = 1; i < m; i++) { const x = a0 + (l * i) / m; for (const [z0, z1] of [[2, 4], [5.5, H - 6], [H - 4.5, H]]) bar(r, x - 0.375, x + 0.375, z0, z1, -0.375, 0.375); }
    } else if (kind === 'boards') {
      const g_ = gate ? 0.75 : 0, a0 = a + g_, b0 = b - g_, l = b0 - a0, m = Math.max(1, Math.round(l / 5.7)); for (const z of [8, H - 12]) bar(r, a0, b0, z, z + 3.5, -1.5, 0); for (let i = 0; i < m; i++) bar(r, a0 + (l * i) / m + 0.1, a0 + (l * (i + 1)) / m - 0.1, 2, H, 0, 0.75);
    } else { const g_ = gate ? 0.75 : 0, a0 = a + g_, b0 = b - g_, m = Math.max(1, Math.round((H - 3) / 4.75)); if (gate) for (const x of [a0, b0 - 3]) bar(r, x, x + 3, 3, H, -0.75, 0); for (let i = 0; i < m; i++) { const z = 3 + ((H - 3) * i) / m; bar(r, a0, b0, z + 0.6, z + (H - 3) / m - 0.6, 0, 0.75); } }
    if (gate) bar(r, b - 7, b - 3, Math.min(H - 8, 36), Math.min(H - 8, 36) + 1.25, tube, tube + 1.5);      // its latch
  }
  return { v, t, faces: Object.fromEntries([...tags].map((s) => [s, { id }])) };
}
