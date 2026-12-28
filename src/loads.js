// loads.js: what comes down on the columns, beams and walls of a level from above (docs/geometry/STRUCTURE.md): walls that stand on the floor over it, the feet of columns, sloped roofs, and the snow and
// wind of the place it is built. Pure: no page, no drawing. Plan in cells of 6 in, weights in lb.
//
// A piece that comes down: { q: { dead, live, roof, wind }, name, half, at: [x, y] } (lb) or { q (lb an inch), a, b } (a straight run). half: half its thickness, in. wall: the wall it is on already
// The place: state.site.loads of the lowest level = { snow: the ground snow load, lb a square foot, wind: the wind speed, miles an hour, open: 'B' | 'C' | 'D', quake: SDS } — typed in, never guessed
import { RULES } from './rules.js';
import { frame } from './openings.js';
import { CELL_IN, wallT, wallHs, boxOf } from './walls.js';
import { isCurved } from './curve.js';
import { solidOf } from './solids.js';
import { frameOf as spaceOf, inSpace, flat } from './shapes.js';

export const KINDS = ['dead', 'live', 'roof', 'wind'], none = () => ({ dead: 0, live: 0, roof: 0, wind: 0 }), times = (q, k) => Object.fromEntries(KINDS.map((x) => [x, (q[x] || 0) * k])), plus = (a, b) => { for (const k of KINDS) a[k] += b[k] || 0; return a; }, weighs = (q) => (q.dead || 0) + (q.live || 0) + (q.roof || 0), some = (q) => KINDS.some((k) => Math.abs(q[k] || 0) > 1e-9);
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]], dot = (a, b) => a[0] * b[0] + a[1] * b[1], cross = (a, b) => a[0] * b[1] - a[1] * b[0], len = (a) => Math.hypot(a[0], a[1]), mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];

// ---------- the place ----------
const TERRAIN = { B: [7, 1200], C: [9.5, 900], D: [11.5, 700] };      // ASCE 7-02 Table 6-2, read: how the wind grows with height
export const pushAt = (V, open, z) => { const [a, g] = TERRAIN[open] || TERRAIN.C; return 0.00256 * 2.01 * (Math.max(15, z) / g) ** (2 / a) * RULES.windWay.value * V * V; };      // lb a square foot at z feet (6.5.10, with no hill)
// How hard wind pulls on a small part of a roof: [on 10 sq ft or less, on 100 or more], by how steep it is and by where: 1 the middle, 2 beside an edge or a ridge, 3 at a corner (ASCE 7-02 Figure 6-11 B to D, read)
const PULL = [[7, { 1: [1, 0.9], 2: [1.8, 1.1], 3: [2.8, 1.1] }], [27, { 1: [0.9, 0.8], 2: [1.7, 1.2], 3: [2.6, 2] }], [90, { 1: [1, 0.8], 2: [1.2, 1], 3: [1.2, 1] }]];
export const pullAt = (steep, zone, area) => { const [a, b] = PULL.find(([d]) => steep <= d)[1][zone], k = Math.max(0, Math.min(1, Math.log10(Math.max(10, area)) - 1)); return a + (b - a) * k; };
// How high snow drifts, ft: up: the length of roof the wind sweeps it from, ft (Figure 7-9)
export const driftHigh = (up, pg) => Math.max(0, 0.43 * Math.cbrt(Math.max(25, up)) * (pg + 10) ** 0.25 - 1.5);
// how much more lies on one side of a ridge when the wind has moved it there. W: from eave to ridge, ft (7.6.1)
export const heaped = (steep, W, pg) => (steep > 70 || steep < 70 / W + 0.5 ? 1 : W <= 20 ? 1.5 : 1.2 * (1 + (pg <= 20 ? 1 : pg >= 40 ? 0.5 : 1.5 - 0.025 * pg) / 2));
// what the place puts on a square foot of roof: { roof: snow or people, whichever is more, flat: the same on a flat roof (rain on the snow, 7.10), up: what the wind pulls on the whole of it, pull(steep, zone, area): on a part of it, a: how wide its edge
// strip is, ft, CD, snowy, pg, ground: what the ground under the building bears }. tall, wide: the building's height and its shorter side, ft
export function airOf(site, tall = 0, wide = 0) {
  const L = site?.loads || {}, pg = L.snow || 0, least = Math.min(pg, 20), snow = pg ? Math.max(RULES.snowFlat.value * pg, least) : 0, live = RULES.loadRoof.value, qh = L.wind ? pushAt(L.wind, L.open, tall) : 0, flat = Math.max(live, snow, pg && pg <= 20 ? RULES.snowFlat.value * pg + 5 : 0);
  return { roof: Math.max(live, snow), flat, snow, snowy: snow > 0, pg, CD: snow > 0 ? 1.15 : 1.25, up: qh * (0.85 * (tall > wide / 2 ? 1.3 : 0.9) + 0.18), pull: (steep, zone, area) => qh * (pullAt(steep, zone, area) + 0.18), a: Math.max(3, 0.04 * wide, Math.min(0.1 * wide, 0.4 * tall)), qh, V: L.wind || 0, open: L.open || 'C', quake: L.quake || 0, ground: L.ground || 0, unset: ['snow', 'wind', 'quake'].filter((k) => L[k] == null) };
}
// 1, 2 or 3 of a place on a roof: how many of its edges are nearer than a. P: its outline, cells
export const zoneOf = (p, P, a) => { let n = 0; P.forEach((A, i) => { const B = P[(i + 1) % P.length], d = sub(B, A), k = Math.max(0, Math.min(1, dot(sub(p, A), d) / (dot(d, d) || 1))); if (len(sub(p, mix(A, B, k))) * (CELL_IN / 12) < a) n++; }); return Math.min(3, 1 + n); };
// Snow that drifts against the walls of the level above, on a lower roof beside them: { at(p): lb a square foot, key } or null. up: the frame of the level above; low: the state whose roof it is
export function driftsOf(up, low, air) {
  if (!air.snow || !up) return null; const W = up.walls.filter((q) => !lowWall(q.w)); if (W.length < 2) return null; const b0 = extent([low]), b1 = boxOf(W.flatMap((q) => [q.F.at(0).p, q.F.at(q.F.L).p])); if (!b0 || (b1[0] <= b0[0] + 0.1 && b1[1] <= b0[1] + 0.1 && b1[2] >= b0[2] - 0.1 && b1[3] >= b0[3] - 0.1)) return null;
  const FT = CELL_IN / 12, dense = Math.min(30, 0.13 * air.pg + 14), hb = air.snow / dense, S = W.flatMap((q) => chords(q.F).map((c) => ({ ...c, high: q.top / 12 }))), across = (b, n) => (Math.abs(n[0]) * (b[2] - b[0]) + Math.abs(n[1]) * (b[3] - b[1])) * FT;
  const inside = (p) => [[1, 0], [-1, 0], [0, 1], [0, -1]].every((d) => S.some(({ a, b }) => { const e = sub(b, a), D = cross(d, e); if (Math.abs(D) < 1e-9) return false; const k = cross(sub(a, p), e) / D, u = cross(sub(a, p), d) / D; return k >= -1e-6 && u >= -1e-6 && u <= 1 + 1e-6; }));
  const at = (p) => {
    let best = null; for (const s of S) { const d = sub(s.b, s.a), k = Math.max(0, Math.min(1, dot(sub(p, s.a), d) / (dot(d, d) || 1))), q = mix(s.a, s.b, k), e = len(sub(p, q)); if (!best || e < best.e - 1e-6) best = { s, q, e }; } const far = best.e * FT, hc = best.s.high - hb; if (far > 8 * hc || hc < 0.2 * hb || inside(p)) return 0;
    const n = best.e > 1e-6 ? mix([0, 0], sub(p, best.q), 1 / best.e) : [0, 0], edge = Math.min(...[0, 1].map((i) => (Math.abs(n[i]) < 1e-6 ? Infinity : ((n[i] > 0 ? b0[i + 2] : b0[i]) - best.q[i]) / n[i]))) * FT, hd = Math.max(driftHigh(across(b1, n), air.pg), 0.75 * driftHigh(Number.isFinite(edge) ? edge : 0, air.pg)), w = hd <= hc ? 4 * hd : Math.min((4 * hd * hd) / hc, 8 * hc); return far < w ? Math.min(hd, hc) * dense * (1 - far / w) : 0;
  }; return { at, key: JSON.stringify([air.pg, S, b0]) };
}
const extent = (levels) => { const P = levels.flatMap((s) => [...Object.values(s.walls || {}).flatMap((w) => [[w.x1, w.y1], [w.x2, w.y2]]), ...(s.shell && !s.shell.open ? [[0, 0], [s.shell.w, s.shell.h]] : [])]); return P.length ? boxOf(P) : null; };
// levels: their states from the ground up; rise: how high each floor is above the one under it (in), as far as known
export const heights = (levels, rise = null) => levels.map((s, i) => rise?.[i] ?? (s.clearH ?? 96) + 12);
export function placeOf(levels, rise = null) { const b = extent(levels), H = heights(levels, rise).reduce((a, x) => a + x, 0) / 12; return { ...airOf(levels[0]?.site, H, b ? (Math.min(b[2] - b[0], b[3] - b[1]) * CELL_IN) / 12 : 0), box: b, tall: H }; }

// ---------- walls ----------
export const lowWall = (w) => w.kind === 'guard' || w.kind === 'rail';
// What a wall is made of, and what a square foot of its face weighs: a number, or [thickness in, lb] to read between. Studs take the push of wind and earthquake in wood panels; the heavy ones are not counted for that yet
// ASCE 7-02 Table C3-1, read: brick veneer on studs; clay brick; concrete block of 135 lb a cubic foot, empty and filled. Concrete: Table C3-2, 150 lb a cubic foot
export const MADE = {
  wood: { t: 'Studs', say: 'wood studs', studs: true }, face: { t: 'Brick face', say: 'wood studs with a face of brick', lb: 48, studs: true }, brick: { t: 'Brick', say: 'brick', lb: [[4, 39], [8, 79], [12, 115], [16, 155]] },
  block: { t: 'Block', say: 'concrete block, not filled', lb: [[4, 29], [6, 30], [8, 39], [10, 47], [12, 54]] }, filled: { t: 'Filled block', say: 'concrete block, all of it filled', lb: [[6, 62], [8, 83], [10, 105], [12, 127]] }, concrete: { t: 'Concrete', say: 'concrete with bars', lb: [[4, 50], [12, 150]] },
};
const between = (L, x) => { if (x <= L[0][0]) return (L[0][1] * x) / L[0][0]; for (let i = 1; i < L.length; i++) if (x <= L[i][0]) return L[i - 1][1] + ((L[i][1] - L[i - 1][1]) * (x - L[i - 1][0])) / (L[i][0] - L[i - 1][0]); return (L.at(-1)[1] * x) / L.at(-1)[0]; };
export const madeOf = (w) => (w.kind === 'glass' || w.kind === 'curtain' || lowWall(w) ? null : MADE[w.made] || MADE.wood);
// how much a wall weighs, lb a square foot of its face
export const wallLb = (w) => { const m = madeOf(w), t = wallT(w) * CELL_IN; return !m ? RULES.wallGlass.value : Array.isArray(m.lb) ? between(m.lb, t) : m.lb || (t > 6.5 ? RULES.wallLb.thick : RULES.wallLb.value); };
export const highOf = (s, w) => (lowWall(w) ? w.height ?? 42 : wallHs(s, w));
// a wall as straight pieces of its middle line from s0 to s1 (cells along it)
export function chords(F, s0 = 0, s1 = F.L) { if (s1 - s0 < 1e-6) return []; const n = isCurved(F.w) ? Math.max(2, Math.ceil((s1 - s0) / 2)) : 1; return Array.from({ length: n }, (_, i) => ({ a: F.at(s0 + ((s1 - s0) * i) / n).p, b: F.at(s0 + ((s1 - s0) * (i + 1)) / n).p })); }

// ---------- sloped roofs ----------
// Each square foot of a roof runs down its slope to the wall at its foot. From a slope that goes up to a wall and not to a ridge, that wall has its share. The two sides of a ridge are taken to be tied together at their feet.
// { on: Map(wall id -> [lb of each kind an inch, foot by foot along it]), lost: lb found no wall }. Worked out once for each roof and place
const grids = new WeakMap(), STEP = 2;      // cells: a foot
function gridOf(sh) {
  if (grids.has(sh)) return grids.get(sh); let g = null; const m = solidOf(sh); if (!m.say && m.t?.length) {
    const V = m.v.map((p) => [p[0] / CELL_IN, p[1] / CELL_IN, p[2] / CELL_IN]), b = boxOf(V), nx = Math.ceil((b[2] - b[0]) / STEP), ny = Math.ceil((b[3] - b[1]) / STEP), top = new Float64Array(nx * ny).fill(-Infinity), way = Array(nx * ny).fill(null);
    if (nx * ny < 250000) { for (const [i, j, k] of m.t) { const A = V[i], B = V[j], C = V[k], n = [(B[1] - A[1]) * (C[2] - A[2]) - (B[2] - A[2]) * (C[1] - A[1]), (B[2] - A[2]) * (C[0] - A[0]) - (B[0] - A[0]) * (C[2] - A[2]), cross(sub(B, A), sub(C, A))], l = Math.hypot(...n); if (n[2] <= 1e-6 * l) continue; const t = boxOf([A, B, C]);
      for (let y = Math.max(0, Math.floor((t[1] - b[1]) / STEP - 0.5)); y < ny && b[1] + (y + 0.5) * STEP <= t[3]; y++) for (let x = Math.max(0, Math.floor((t[0] - b[0]) / STEP - 0.5)); x < nx && b[0] + (x + 0.5) * STEP <= t[2]; x++) { const p = [b[0] + (x + 0.5) * STEP, b[1] + (y + 0.5) * STEP], u = cross(sub(p, A), sub(C, A)) / n[2], v = cross(sub(B, A), sub(p, A)) / n[2]; if (u < -1e-9 || v < -1e-9 || u + v > 1 + 1e-9) continue; const z = A[2] + (B[2] - A[2]) * u + (C[2] - A[2]) * v; if (z > top[y * nx + x]) { top[y * nx + x] = z; way[y * nx + x] = { d: [n[0] / l, n[1] / l], up: n[2] / l }; } } }
      const F = spaceOf(sh), P = flat(sh.profile).map((p) => { const q = inSpace(F, p[0], p[1]); return [q[0] / CELL_IN, q[1] / CELL_IN]; }); g = { b, nx, ny, way, P }; } }
  grids.set(sh, g); return g;
}
const inPoly = (p, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
const edgeNear = (p, P) => { let best = null; P.forEach((a, i) => { const b = P[(i + 1) % P.length], d = sub(b, a), k = Math.max(0, Math.min(1, dot(sub(p, a), d) / (dot(d, d) || 1))), q = mix(a, b, k), e = len(sub(p, q)); if (!best || e < best.e) best = { q, e }; }); return best?.q; };
export const roofsOf = (s) => Object.values(s.shapes || {}).filter((sh) => sh.slope && !sh.cut && !(sh.repeat?.n > 1) && (sh.as === 'roof' || sh.slope.on?.length));
const roofMemo = new WeakMap();
export function roofDown(s, walls, air, drift = null) {
  const out = { on: new Map(), lost: 0, area: 0 }, R = roofsOf(s); if (!R.length) return out; const key = JSON.stringify([air.roof, air.pg, air.qh, air.a, drift?.key, walls.map((W) => [W.w.id, W.w.x1, W.w.y1, W.w.x2, W.w.y2, W.w.bulge, W.w.via])]);
  for (const sh of R) { let m = roofMemo.get(sh); if (!m) roofMemo.set(sh, (m = new Map())); let r = m.get(key); if (!r) { r = roofOne(sh, walls, air, drift); if (m.size > 6) m.clear(); m.set(key, r); } out.lost += r.lost; out.area += r.area; for (const [id, L] of r.on) { const q = out.on.get(id) || []; L.forEach((x, i) => { if (x) q[i] = plus(q[i] || none(), x); }); out.on.set(id, q); } } return out;
}
// is a slanted roof over p?
export function roofOver(s) { const G = roofsOf(s).map(gridOf).filter(Boolean); return (p) => G.some((g) => { const x = Math.floor((p[0] - g.b[0]) / STEP), y = Math.floor((p[1] - g.b[1]) / STEP); return x >= 0 && y >= 0 && x < g.nx && y < g.ny && !!g.way[y * g.nx + x]; }); }
function roofOne(sh, walls, air, drift) {
  const g = gridOf(sh), on = new Map(); let lost = 0, area = 0; if (!g) return { on, lost, area }; const mine = walls.filter((W) => !sh.slope.on?.length || sh.slope.on.includes(W.w.id)), at = (p) => { const x = Math.floor((p[0] - g.b[0]) / STEP), y = Math.floor((p[1] - g.b[1]) / STEP); return x >= 0 && y >= 0 && x < g.nx && y < g.ny ? g.way[y * g.nx + x] : null; };
  const give = (p, q) => { let best = null; for (const W of mine) { const u = Math.max(0, Math.min(W.F.L, W.F.along(p))), d = len(sub(W.F.at(u).p, p)); if (!best || d < best.d) best = { W, u, d }; } if (!best || best.d > 4) { lost += q.dead + q.roof; return; } const L = on.get(best.W.w.id) || [], i = Math.min(Math.floor(best.u / STEP), Math.max(0, Math.ceil(best.W.F.L / STEP) - 1)); L[i] = plus(L[i] || none(), q); on.set(best.W.w.id, L); };
  // on along a way until the outline ends (edge), or the slope turns to another side (ridge)
  const walk = (p, d, w) => { const h = len(d); for (let k = 1; k < 2000; k++) { const q = [p[0] + (d[0] / h) * k, p[1] + (d[1] / h) * k]; if (!inPoly(q, g.P)) return { q: edgeNear(q, g.P), n: k }; const v = at(q); if (v && len(v.d) > 0.02 && dot(v.d, w.d) < 0.3 * len(v.d) * len(w.d)) return { ridge: true, n: k }; } return { ridge: true, n: 2000 }; };
  for (let y = 0; y < g.ny; y++) for (let x = 0; x < g.nx; x++) { const w = g.way[y * g.nx + x]; if (!w) continue; const p = [g.b[0] + (x + 0.5) * STEP, g.b[1] + (y + 0.5) * STEP], steep = (Math.acos(Math.min(1, w.up)) * 180) / Math.PI, more = air.snow && drift ? drift.at(p) : 0, load = (W = 0, ridge = false) => ({ dead: RULES.loadDead.value / w.up, live: 0, roof: Math.max(RULES.loadRoof.value, (steep < 2.4 ? Math.max(air.snow, air.flat) : air.snow * (W ? heaped(steep, W, air.pg) : 1)) + more), wind: air.qh ? -air.pull(steep, Math.min(3, zoneOf(p, g.P, air.a) + (ridge && steep > 7 ? 1 : 0)), 100) : 0 }); let q = load(); area++;
    if (!inPoly(p, g.P)) { give(edgeNear(p, g.P), q); continue; } if (len(w.d) < 0.02) { give(edgeNear(p, g.P), q); continue; } const low = walk(p, w.d, w), high = walk(p, [-w.d[0], -w.d[1]], w); if (low.ridge) { give(edgeNear(p, g.P), q); continue; } if (high.ridge) { q = load((low.n + high.n) * (CELL_IN / 12), high.n * (CELL_IN / 12) < air.a); give(low.q, q); } else { const k = high.n / (low.n + high.n); give(low.q, times(q, k)); give(high.q, times(q, 1 - k)); } }
  return { on, lost, area };
}

// ---------- where each piece lands ----------
// f: the frame of the level below (structure.js frameOf); down: the pieces. { line(key): [{ P: q, at } | { w: q, a, b }], x in inches along the line, col(id): [q], wall(id): [pieces, to go on down], lost: [{ name, lb }], names(k): what stands there }
// A piece is cut in lengths of about 3 in. Each goes to what is under it: a column, a beam, a wall (over an opening, its lintel), a joist. What finds nothing under it goes to the two nearest that the same piece did find
export function land(f, down, { holds, widthOf, xOn, yOn }) {
  const lines = new Map(), cols = new Map(), walls = new Map(), lost = [], who = new Map(), put = (M, k, v) => { const L = M.get(k); if (L) L.push(v); else M.set(k, [v]); }, told = (k, name) => { if (!name) return; const s = who.get(k) || new Set(); s.add(name); who.set(k, s); };
  const L = f.lines.filter((l) => holds(l.el) && l.el.role !== 'lintel' && l.top > f.clear - 24), lint = new Map(f.lines.filter((l) => l.el.role === 'lintel' && holds(l.el)).map((l) => [l.el.of, l]));
  const inWall = (W, p) => { const u = W.F.along(p), op = W.opens.find((q) => u > q.s && u < q.e && lint.has(q.o.id)); return op ? { l: lint.get(op.o.id) } : { W }; };
  const under = (p, half, only) => {
    if (only) { const W = f.walls.find((q) => q.w.id === only); return W ? inWall(W, p) : null; }
    const c = f.cols.find((q) => holds(q.el) && len(sub(q.at, p)) * CELL_IN <= q.half + Math.max(1, half)); if (c) return { c }; let best = null, near = Infinity;
    for (const l of L) if (l.el.role !== 'joist') { const y = Math.abs(yOn(l, p)), x = xOn(l, p); if (y <= l.w / 2 + half && x >= l.x0 - half && x <= l.x1 + half && y < near) { near = y; best = l; } }
    const W = f.walls.find((q) => q.w.bears !== false && q.F.off(p) * CELL_IN <= q.t / 2 + half && q.F.along(p) * CELL_IN >= -half && (q.F.along(p) - q.F.L) * CELL_IN <= half); if (best && !(W && Math.abs(cross(best.t, W.F.at(0).t)) > 0.5)) return { l: best }; if (W) return inWall(W, p);      // over the end of a beam that lies on a wall, a wall above that wall goes straight down into it
    for (const l of L) if (l.el.role === 'joist') { const y = Math.abs(yOn(l, p)), x = xOn(l, p); if (y <= Math.max(l.w / 2 + half, (l.el.row?.s || 0) / 2 + 0.5) && x >= l.x0 - half && x <= l.x1 + half && y < near) { near = y; best = l; } } return best ? { l: best } : null;
  }, keyOf = (r) => (r.c ? `c${r.c.id}` : r.l ? `${r.l.id}#${r.l.i}` : `w${r.W.w.id}`);
  for (const d of down) {
    const half = d.half ?? 2.25; if (!some(d.q)) continue; if (d.at) { const r = under(d.at, half, d.wall); if (!r) { lost.push({ name: d.name, lb: weighs(d.q), at: d.at }); continue; } drop(r, d.at, d.q); told(keyOf(r), d.name); continue; }
    const D = len(sub(d.b, d.a)) * CELL_IN, n = Math.max(1, Math.ceil(D / 3)), step = D / n, S = Array.from({ length: n }, (_, i) => { const p = mix(d.a, d.b, (i + 0.5) / n); return { p, r: under(p, half, d.wall) }; }), hit = S.map((q, i) => (q.r ? i : -1)).filter((i) => i >= 0);
    if (!hit.length) { lost.push({ name: d.name, lb: weighs(d.q) * D, at: mix(d.a, d.b, 0.5) }); continue; } for (const i of hit) told(keyOf(S[i].r), d.name);
    S.forEach((q, i) => { if (q.r) return; const a = hit.filter((j) => j < i).at(-1), b = hit.find((j) => j > i), one = times(d.q, step); if (a == null) drop(S[b].r, S[b].p, one); else if (b == null) drop(S[a].r, S[a].p, one); else { const k = (i - a) / (b - a); drop(S[a].r, S[a].p, times(one, 1 - k)); drop(S[b].r, S[b].p, times(one, k)); } });
    for (let i = 0; i < n;) { const r = S[i].r; if (!r) { i++; continue; } const k = keyOf(r); let j = i; while (j + 1 < n && S[j + 1].r && keyOf(S[j + 1].r) === k) j++; const a = mix(d.a, d.b, i / n), b = mix(d.a, d.b, (j + 1) / n), all = times(d.q, step * (j - i + 1)); i = j + 1;
      if (r.W) { put(walls, r.W.w.id, { a, b, q: d.q, half, name: d.name }); continue; } if (r.l) { const x = [xOn(r.l, a), xOn(r.l, b)].sort((s, t) => s - t); if (x[1] - x[0] > 6) { put(lines, k, { w: times(all, 1 / (x[1] - x[0])), a: x[0], b: x[1] }); continue; } } drop(r, mix(a, b, 0.5), all); }
  }
  function drop(r, p, q) { if (r.c) put(cols, r.c.id, q); else if (r.l) put(lines, `${r.l.id}#${r.l.i}`, { P: q, at: xOn(r.l, p) }); else put(walls, r.W.w.id, { at: p, q, half: 2 }); }
  return { line: (k) => lines.get(k) || [], col: (id) => cols.get(id) || [], wall: (id) => walls.get(id) || [], walls, lost, names: (k) => [...(who.get(k) || [])] };
}

