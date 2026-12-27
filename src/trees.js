// trees.js: the trees of a drawing (2026-12-24). treeform.js says how one grows; this says where it stands, how high it is, and what it keeps clear of. A tree stands on what is
// under its trunk (the soil of a bed, the ground) and grows round what is there: the floors above with their openings, walls, stairs and the head room over them. Worked out, never
// stored: raise the bed, move the opening, and the tree follows. Plan, 3D, elevation, section and IFC ask here, so it is one tree. Only a piece with `grown` is one: the trees of an
// older drawing stay the frosted crowns they are.
import { houseOf } from './ground.js';
import { groundAt } from './terrain.js';
import { within } from './rings.js';
import { SYMBOLS } from './symbolset.js';
import { grow, habitOf, usualHeight } from './treeform.js';
import { shapesOf } from './carve.js';
import { boxOf } from './solids.js';
import { seedOf } from './marks.js';
import { blobOf } from './csg.js';
import { stackNow } from './standing.js';
import { plantIn, grownPlant, shapeOfPlan } from './plants.js';
import { isWood } from './plantgrow.js';

const onFloor = (state, p) => { const H = houseOf(state); return within(H.rings, p) || within(H.walls, p) || H.courts.some((r) => within([r], p)); };
const FT = 0.5, clamp = (x, a, b) => Math.max(a, Math.min(b, x));      // feet to a cell of the plan
export const canGrow = (sym) => SYMBOLS[sym]?.art?.[0] === 'tree', isGrown = (f) => !!f?.grown && f.id !== 'thumb' && (!!f.plant || canGrow(f.sym));

// ---------- what it stands on ----------
// the highest top of a drawn shape under x, y (inches) that a tree can stand on, up to 5 ft up; else the floor
export function standAt(state, x, y) {
  const at = [x / 6, y / 6], out = !!state?.walls && !onFloor(state, at); let z = out ? groundAt(state, at) : 0; for (const b of state?.shapes ? shapesOf(state).bodies : []) { if (b.hide || b.draped) continue; const B = boxOf(b.mesh); if (x < B.lo[0] || x > B.hi[0] || y < B.lo[1] || y > B.hi[1] || B.lo[2] > 60) continue;
    for (const [i, j, k] of b.mesh.t) { const [p, q, r] = [b.mesh.v[i], b.mesh.v[j], b.mesh.v[k]], D = (q[1] - r[1]) * (p[0] - r[0]) + (r[0] - q[0]) * (p[1] - r[1]); if (Math.abs(D) < 1e-9) continue; const u = ((q[1] - r[1]) * (x - r[0]) + (r[0] - q[0]) * (y - r[1])) / D, v = ((r[1] - p[1]) * (x - r[0]) + (p[0] - r[0]) * (y - r[1])) / D; if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue; const h = u * p[2] + v * q[2] + (1 - u - v) * r[2]; if (h > z && h <= 60) z = h; } }
  return z;
}

// ---------- what it keeps clear of ----------
const inside = (R, x, y) => { let s = false; for (const r of R) for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > y !== r[j][1] > y && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) s = !s; return s; };
// columns of room over the crown: for each the heights that are taken. cx, cz, r, h: feet, from the floor of level i
function clearing(W, i, cx, cz, r, h, base) {
  const step = Math.max(0.25, r / 36), n = Math.ceil((2 * r) / step) + 3, x0 = cx - (n * step) / 2, z0 = cz - (n * step) / 2, col = Array(n * n), me = W.levels[i]; let sig = 0;
  const take = (rings, a, b, pad) => {
    if (b <= base || a >= base + h || !rings?.length) return; let lo = [Infinity, Infinity], hi = [-Infinity, -Infinity]; for (const q of rings) for (const p of q) for (const k of [0, 1]) { lo[k] = Math.min(lo[k], p[k] * FT); hi[k] = Math.max(hi[k], p[k] * FT); }
    const i0 = Math.max(0, Math.floor((lo[0] - x0) / step)), i1 = Math.min(n - 1, Math.ceil((hi[0] - x0) / step)), j0 = Math.max(0, Math.floor((lo[1] - z0) / step)), j1 = Math.min(n - 1, Math.ceil((hi[1] - z0) / step)); if (i0 > i1 || j0 > j1) return; const m = Math.round(pad / step), on = new Set();
    for (let b_ = j0; b_ <= j1; b_++) for (let a_ = i0; a_ <= i1; a_++) if (inside(rings, (x0 + (a_ + 0.5) * step) / FT, (z0 + (b_ + 0.5) * step) / FT)) for (let v = -m; v <= m; v++) for (let u = -m; u <= m; u++) { const p = a_ + u, q = b_ + v; if (p >= 0 && q >= 0 && p < n && q < n && u * u + v * v <= m * m + 0.5) on.add(q * n + p); }
    for (const c of on) { (col[c] ||= []).push([a - base, b - base]); sig = (sig * 31 + c * 7 + Math.round(a * 16) * 13 + Math.round(b * 16)) % 2147483647; }
  };
  W.levels.forEach((l, j) => {
    if (j < i) return; const y = (l.elev - me.elev) / 12; if (y > base + h + 1) return; if (j > i) take(W.slabs?.[j], y - l.slab / 12 - 0.3, y + 0.2, 0.3); if (j === W.levels.length - 1) take(W.roof, y + l.clear / 12 - 0.3, y + l.height / 12 + 0.2, 0.3);
    for (const g of l.geo?.walls?.values() || []) take(g.rings, y - 0.1, y + (g.h ?? l.clear) / 12, 0.3);
    for (const pl of l.stairs || []) { if (pl.lift) { take([pl.outline], y, y + l.height / 12, 0.4); continue; } for (const q of [...(pl.steps || []), ...(pl.landings || [])]) take([q.poly], y + q.top / 12 - 1.4, y + q.top / 12 + 6.8, 0.95); }
  });
  return { sig, may: (x, y, z) => { const a = Math.floor((x + cx - x0) / step), b = Math.floor((z + cz - z0) / step); if (a < 0 || b < 0 || a >= n || b >= n) return true; const c = col[b * n + a]; return !c || !c.some(([p, q]) => y > p && y < q); } };
}

// ---------- the tree of a piece ----------
export const kindOf = (f) => (f.plant ? 'plant' : SYMBOLS[f.sym]?.art?.[1]?.kind || 'broad'), sizesOf = (p) => { const k = kindOf(p.f), w = p.win / 12, d = p.din / 12, r = Math.min(w, d) / 2, h = (p.f.tall ?? Math.round((k === 'plant' ? 2 * r : usualHeight({ kind: k }, k === 'hedge' ? Math.max(3, Math.min(w, d)) : 2 * r)) * 12)) / 12; return k === 'hedge' ? { k, r: w / 2, d: d / 2, h } : { k, r, h }; };
const had = new Map();
// { T, at: [x, z] feet in the plan, stand: inches over its floor, turn: quarter turns, h } ; T is the same object as long as the tree is the same
export function treeOf(p, state) {
  const f = p.f, { k, r, d, h } = sizesOf(p), R = p.draw, at = [(R.x + R.w / 2) * FT, (R.y + R.h / 2) * FT]; if (f.bed) return { T: grownPlant(plantIn(f).F, { r, h, seed: (f.n * 5 + 2) % 6 }), at, stand: f.stand, turn: f.rot, h };      // one of a bed (planting.js): one of a few shapes, turned about
  const stand = standAt(state, at[0] * 12, at[1] * 12), W = stackNow(), i = W ? W.levels.findIndex((l) => l.furn?.[f.id]) : -1, turn = (((p.rot ?? f.rot ?? 0) % 4) + 4) % 4, free = W ? clearing(W, i < 0 ? W.cur || 0 : i, ...at, Math.max(r, d || 0) * 1.1, h, stand / 12) : null, key = [k, r, d, h, free?.sig ? `${turn}/${free.sig}` : 0, f.plant || ''].join('|');
  let q = had.get(f.id); if (q?.key !== key) { const may = free && (turn ? (x, y, z) => { const [a, b] = spun(turn, x, z); return free.may(a, y, b); } : free.may); const P = plantIn(f), o = { r, h, seed: seedOf(f.id), free: free?.sig ? may : null }; q = { key, T: P ? grownPlant(P.F, o) : grow({ kind: k, d, ...o }) }; had.delete(f.id); had.set(f.id, q); if (had.size > 400) had.delete(had.keys().next().value); }
  return { T: q.T, at, stand, turn, h };
}
export const spun = (n, x, z) => [[x, z], [-z, x], [-x, -z], [z, -x]][n];
// as high as a person asks for, inches
export const TALL = [6, 1800];

// ---------- as closed solids, for the drawings that are made of solids and for IFC ----------
const solid = new WeakMap(), SIDES = 7;
function tube(L) {
  const v = [], t = [], n = SIDES; let u = null; L.forEach((p, i) => { const a = L[Math.max(0, i - 1)], b = L[Math.min(L.length - 1, i + 1)], d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1, w = d.map((x) => x / l); if (!u) u = Math.abs(w[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]; const f = u[0] * w[0] + u[1] * w[1] + u[2] * w[2]; u = u.map((x, k) => x - f * w[k]); const m = Math.hypot(...u) || 1; u = u.map((x) => x / m); const s = [w[1] * u[2] - w[2] * u[1], w[2] * u[0] - w[0] * u[2], w[0] * u[1] - w[1] * u[0]]; for (let k = 0; k < n; k++) { const q = (k / n) * Math.PI * 2, c = Math.cos(q) * p[3], e = Math.sin(q) * p[3]; v.push([0, 1, 2].map((x) => p[x] + u[x] * c + s[x] * e)); } });
  const m = L.length; for (let i = 0; i + 1 < m; i++) for (let k = 0; k < n; k++) { const a = i * n + k, b = i * n + ((k + 1) % n); t.push([a, b, b + n], [a, b + n, a + n]); } for (let k = 1; k + 1 < n; k++) t.push([0, k + 1, k], [(m - 1) * n, (m - 1) * n + k, (m - 1) * n + k + 1]); return { v, t };
}
// its limbs, and its crown as one soft body round all its leaves: { wood: [mesh], crown: mesh or null }, inches, the foot of the trunk at 0, z up
export function solidsOf(T) {
  if (solid.has(T)) return solid.get(T); const up = (m) => ({ v: m.v.map(([x, y, z]) => [x * 12, z * 12, y * 12]), t: m.t.map(([a, b, c]) => [a, c, b]) }), thick = T.limbs.map((L) => Math.max(...L.map((p) => p[3]))), least = Math.max(0.035, Math.max(0, ...thick) * 0.16);
  const herb = T.F && !T.wood && !T.ribs, wood = (herb ? [] : T.limbs).filter((L, i) => thick[i] >= least).map((L) => { const n = L.findIndex((p) => p[3] < least * 0.6); return n > 1 ? L.slice(0, n + 1) : L; }).map((L) => L.filter((p, i) => !i || i === L.length - 1 || i % 2 === 0)).filter((L) => L.length > 1).map((L) => up(tube(L)));
  let crown = null; const P = (T.F && T.leaves.length < 400 ? [0.2, 0.45, 0.7, 0.95] : [0.5]).flatMap((t) => T.leaves.map((l) => [l.p[0] + l.d[0] * l.s * t, l.p[1] + l.d[1] * l.s * t, l.p[2] + l.d[2] * l.s * t]));
  if (P.length > 20) {
    const lo = [0, 1, 2].map((k) => Math.min(...P.map((p) => p[k]))), hi = [0, 1, 2].map((k) => Math.max(...P.map((p) => p[k]))), big = Math.max(...hi.map((x, k) => x - lo[k])), e = big / 15, q = e * 1.45, n = hi.map((x, k) => Math.ceil((x - lo[k] + 2 * q) / e) + 2), o = lo.map((x) => x - q - e / 2), F = new Float32Array(n[0] * n[1] * n[2]), ix = (a, b, c) => (c * n[1] + b) * n[0] + a;
    for (const p of P) { const c = p.map((x, k) => (x - o[k]) / e), m = Math.ceil(q / e); for (let z = Math.floor(c[2]) - m; z <= c[2] + m; z++) for (let y = Math.floor(c[1]) - m; y <= c[1] + m; y++) for (let x = Math.floor(c[0]) - m; x <= c[0] + m; x++) { if (x < 0 || y < 0 || z < 0 || x >= n[0] || y >= n[1] || z >= n[2]) continue; const s = ((x - c[0]) ** 2 + (y - c[1]) ** 2 + (z - c[2]) ** 2) * (e / q) ** 2; if (s < 1) F[ix(x, y, z)] += (1 - s) ** 2; } }
    const f = (p) => { const c = p.map((x, k) => clamp((x - o[k]) / e, 0, n[k] - 1.001)), i = c.map(Math.floor), w = c.map((x, k) => x - i[k]); let s = 0; for (let k = 0; k < 8; k++) { const a = k & 1, b = (k >> 1) & 1, d = k >> 2; s += F[ix(i[0] + a, i[1] + b, i[2] + d)] * (a ? w[0] : 1 - w[0]) * (b ? w[1] : 1 - w[1]) * (d ? w[2] : 1 - w[2]); } return s; };
    const m = blobOf((p) => f(p) - Math.min(1.1, P.length / 900 + 0.35), { min: o, max: o.map((x, k) => x + (n[k] - 1) * e) }, e * 1.05); if (m && !m.say && m.t.length) crown = up(m);
  }
  const r = { wood, crown }; solid.set(T, r); return r;
}
// the solids of a placed tree where it stands, inches: [{ mesh, what: 'wood' or 'leaves', foot: where its trunk stands }]
export function treeSolids(p, state) {
  const { T, at, stand, turn } = treeOf(p, state), { wood, crown } = solidsOf(T), put = (m) => ({ v: m.v.map(([x, y, z]) => { const [a, b] = spun(turn, x, y); return [a + at[0] * 12, b + at[1] * 12, z + stand]; }), t: m.t }); const foot = [at[0] * 12, at[1] * 12, stand]; return [...wood.map((m) => ({ mesh: put(m), what: 'wood', foot })), ...(crown ? [{ mesh: put(crown), what: 'leaves', foot }] : [])];
}

// ---------- from above ----------
// what the plan draws of it, in the piece's own inches (u, v from its corner, not turned): the edge of the crown, the limbs that carry it, its stems where the plan is cut, 4 ft up
const seen = new WeakMap();
export function marksOf(T, w, d, cut = 4) {
  if (T.F && !(isWood(T.F.form) && T.h > 5 && T.F.form !== 'vine')) return shapeOfPlan(T, w, d);
  const was = seen.get(T); if (was?.w === w && was.d === d) return was.o; const c = [w / 2, d / 2], to = (x, z) => [c[0] + x * 12, c[1] + z * 12], N = 64, far = new Float64Array(N), o = [], L = T.leaves.length ? T.leaves.map((l) => [l.p[0] + l.d[0] * l.s, l.p[2] + l.d[2] * l.s]) : T.limbs.map((q) => [q[q.length - 1][0], q[q.length - 1][2]]);
  for (const [x, z] of L) { const a = Math.floor(((Math.atan2(z, x) / (Math.PI * 2) + 1) % 1) * N), r = Math.hypot(x, z); for (const k of [-1, 0, 1]) far[(a + k + N) % N] = Math.max(far[(a + k + N) % N], r * (k ? 0.965 : 1)); }
  const edge = Array.from({ length: N }, (_, i) => { const r = 0.25 * far[(i + N - 1) % N] + 0.5 * far[i] + 0.25 * far[(i + 1) % N], a = ((i + 0.5) / N) * Math.PI * 2; return to(r * Math.cos(a), r * Math.sin(a)); });
  o.push({ p: edge, c: true, k: 'q', lv: 1 }, { p: edge, c: true, f: false, k: 'o', lv: 0 }); const thick = Math.max(0, ...T.limbs.map((q) => q[0][3])), G = T.limbs.map((q) => q.filter((p) => p[3] > thick * 0.13)).filter((q) => q.length > 2 && Math.hypot(q[q.length - 1][0] - q[0][0], q[q.length - 1][2] - q[0][2]) > 0.4); for (const q of G) o.push({ p: q.map((p) => to(p[0], p[2])), c: false, k: 'h', lv: 2 });
  const z = Math.min(cut, 0.3 * Math.max(...T.limbs.flat().map((p) => p[1]), 1)), D = T.limbs.flatMap((q) => { for (let i = 0; i + 1 < q.length; i++) if (q[i][1] <= z && q[i + 1][1] > z) { const t = (z - q[i][1]) / (q[i + 1][1] - q[i][1]), s = q[i].map((x, k) => x + (q[i + 1][k] - x) * t); return s[3] > thick * 0.3 ? [s] : []; } return []; });
  for (const s of D.length ? D : [[0, 0, 0, Math.max(0.05, thick)]]) { const [x, y] = to(s[0], s[2]), r = Math.max(0.7, s[3] * 12); o.push({ p: Array.from({ length: 18 }, (_, i) => [x + r * Math.cos((i / 18) * Math.PI * 2), y + r * Math.sin((i / 18) * Math.PI * 2)]), c: true, k: 'd', lv: 0, dot: [x, y, r] }); }
  seen.set(T, { w, d, o }); return o;
}
export { habitOf };
