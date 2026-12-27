// steps.js: steps outside, from a door down to the ground (2026-12-27). They belong to their door and go with it (groundfollow.js), and count their risers from the ground they end on, flat or not (terrain.js):
//   ground: { is: 'steps', on: { door, side, wide, len }, land, tread, rail, mat }   inches; land: how deep the landing at the door is; rail: 'none' | 'bars' | 'posts' | 'glass' | 'slats' | 'solid'
// A riser is at most 7 in here: ours, and lower than what a stair inside may have. Nothing is held to a code.
import { wayBy, rulerAt, backOf, midOf } from './groundfollow.js';
import { raised } from './built.js';
import { groundAt } from './terrain.js';
import { railMesh } from './stairs.js';
import { CELL_IN } from './walls.js';
export const STEP = { riser: 7, tread: 12, land: 36, wide: 48, rail: 36 }, STEP_RAILS = { none: 'No railing', bars: 'Bars', posts: 'Posts', glass: 'Glass', slats: 'Slats', solid: 'Solid' }, STEP_MATS = { walk: 'Concrete', stone: 'Stone', wood: 'Wood' };
// { rings, n: risers, R: each, land, tread, wide, len, drop: how far down, u: along the wall, n_: straight out, to: (along, out) => a place in cells } or { say }
export function stepsOf(state, sh) {
  const g = sh.ground, on = g?.on, d = on?.door && wayBy(state, on.door), w = d && state.walls?.[d.wall], R = w && rulerAt(w, on.side, midOf(d)); if (!R) return { say: 'The door they started at is gone' };
  const wide = Math.max(12, on.wide || STEP.wide), tread = Math.max(6, g.tread || STEP.tread), land = Math.max(0, g.land ?? STEP.land), s = midOf(d) + (on.off || 0), to = (a, o) => R.to(s + a / CELL_IN, o / CELL_IN); let n = 0, len = land, foot = 0;
  // how many risers there are decides how far out they reach, and that decides how high the ground is there
  for (let i = 0; i < 12; i++) { foot = Math.min(...[-wide / 2, 0, wide / 2].map((a) => groundAt(state, to(a, len)))); const m = -foot < 0.5 ? 0 : Math.max(1, Math.ceil(-foot / (g.riser || STEP.riser) - 1e-6)), l = land + Math.max(0, m - 1) * tread; if (m === n && Math.abs(l - len) < 1e-6) break; if (i > 8 && m < n) break; n = m; len = l; }
  const h = wide / 2, drop = Math.max(0, -foot), P = Math.max(len, 1), b = backOf(R, h / CELL_IN) * CELL_IN, face = R.face ? (a) => R.face((on.off || 0) + a / CELL_IN) * CELL_IN : null, base = { face, n, R: n ? drop / n : 0, land, tread, wide, len: P, drop, u: R.u, n_: R.n, to }; if (foot > 0.5) return { ...base, n: 0, rings: [[to(-h, b), to(h, b), to(h, P), to(-h, P)]], say: 'The ground is higher than the floor here' };
  return { ...base, rings: [[to(-h, b), to(h, b), to(h, P), to(-h, P)]], ...(n ? {} : { say: 'The ground is level with the floor here: nothing to climb' }) };
}
const facing = (m) => { let v = 0; for (const [a, b, c] of m.t) { const [A, B, C] = [m.v[a], m.v[b], m.v[c]]; v += A[0] * (B[1] * C[2] - B[2] * C[1]) - A[1] * (B[0] * C[2] - B[2] * C[0]) + A[2] * (B[0] * C[1] - B[1] * C[0]); } if (v < 0) m.t = m.t.map((T) => { const q = [T[0], T[2], T[1]]; q.s = T.s; return q; }); return m; };
// its solids, inches from the floor: [{ mat, say, in, mesh }]. deep: how far they go into the ground
export function stepsSolids(q, g, id, deep = 6) {
  if (!q?.n) return []; const { n, R, land, tread, wide, drop, to } = q, h = wide / 2, z0 = -drop - deep, out = [];
  // what it looks like from the side: [how far out, how high] of each level piece
  const C = []; if (land > 0) C.push([0, land, 0]); for (let j = 1; j < n; j++) C.push([land + (j - 1) * tread, land + j * tread, -j * R]); if (!C.length) C.push([0, 1, 0]);
  const v = [], t = [], at = new Map(), V = (a, o, z) => { const k = `${a},${o.toFixed(4)},${z.toFixed(4)}`; if (!at.has(k)) { const [x, y] = to(a, o); at.set(k, v.length); v.push([x * CELL_IN, y * CELL_IN, z]); } return at.get(k); }, face = (s, L) => { for (let i = 1; i < L.length - 1; i++) { const T = [L[0], L[i], L[i + 1]]; T.s = s; t.push(T); } };
  C.forEach(([a, b, z], i) => {
    const nx = C[i + 1]?.[2] ?? z0; face(10 + i * 2, [V(-h, a, z), V(-h, b, z), V(h, b, z), V(h, a, z)]); face(11 + i * 2, [V(-h, b, z), V(-h, b, nx), V(h, b, nx), V(h, b, z)]); face(0, [V(-h, a, z0), V(h, a, z0), V(h, b, z0), V(-h, b, z0)]);
    const side = (e, s) => { const L = [V(e, a, z0), V(e, b, z0), ...(nx > z0 ? [V(e, b, nx)] : []), V(e, b, z), V(e, a, z)]; face(s, e < 0 ? L : L.reverse()); }; side(-h, 1); side(h, 2);
  }); face(3, [V(-h, 0, z0), V(-h, 0, C[0][2]), V(h, 0, C[0][2]), V(h, 0, z0)]);
  const m = facing({ v, t }); out.push({ mat: g.mat || 'walk', say: 'Steps', in: drop, mesh: { ...m, faces: Object.fromEntries([...new Set(t.map((T) => T.s))].map((s) => [s, { id }])) } });
  // a wall that bends away from them: what lies between their straight back and its face is filled, as high as the landing
  if (q.face) for (const s of [-1, 1]) { const A = [], N = 10; for (let i = 0; i <= N; i++) { const a = (s * h * i) / N, o = q.face(a); if (o < -0.05) A.push([a, o - 0.2]); } if (!A.length) continue; const R0 = [[(s * h * Math.max(0, N - A.length)) / N, 0], ...A, [s * h, 0]].map(([a, o]) => to(a, o)); for (const m of raised([R0], z0, 0)) if (!m.say && m.t.length) out.push({ mat: g.mat || 'walk', say: 'Steps', in: drop, mesh: { v: m.v, t: m.t, faces: Object.fromEntries([...new Set(m.t.map((T) => T.s))].map((k) => [k, { id }])) } }); }
  const kind = g.rail || 'bars'; if (kind === 'none') return out;
  // railings on both sides, 2 in within the edge: level along the landing, then down with the treads
  const by = new Map(); for (const e of [-h + 2, h - 2]) {
    const L = [], put = (o, z) => { const [x, y] = to(e, o); L.push([x, y, z + drop]); }; const o0 = q.face ? Math.max(0, q.face(e)) : 0; if (land > o0 + 6) put(o0 + 1.5, 0); const o1 = land + (n - 1) * tread; put(land > o0 + 6 ? land : o0 + 1, 0); if (n > 1) put(Math.max(land + 1, o1 - 1.5), -(n - 1) * R); if (L.length < 2) continue;
    for (const b of railMesh({ pts: L, h: STEP.rail, kind, low: 6 })) { const mat = b.part === 'glass' ? 'glass' : b.part === 'panel' ? g.mat || 'walk' : 'steel'; if (!by.has(mat)) by.set(mat, { v: [], t: [], n: 1 }); const M = by.get(mat), k = M.v.length; for (const p of b.v) M.v.push([p[0] * CELL_IN, p[1] * CELL_IN, p[2] - drop]); for (const T of b.t) { const q = T.map((i) => i + k), N = nor(M.v, q); q.s = `${M.n}|${N}`; M.t.push(q); } M.n++; }
  } let c = 100; const no = new Map(); for (const [mat, M] of by) { for (const T of M.t) { const k = `${mat}${T.s}`; if (!no.has(k)) no.set(k, c++); T.s = no.get(k); } out.push({ mat, say: 'Railing', in: STEP.rail, mesh: { v: M.v, t: M.t, faces: Object.fromEntries([...new Set(M.t.map((T) => T.s))].map((s) => [s, { id }])) } }); }
  return out;
}
const nor = (v, [a, b, c]) => { const [A, B, C] = [v[a], v[b], v[c]], u = B.map((x, i) => x - A[i]), w = C.map((x, i) => x - A[i]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n) || 1; return n.map((x) => (x / l).toFixed(2)).join(); };
