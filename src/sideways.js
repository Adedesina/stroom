// sideways.js: what wind and an earthquake push a building sideways with, and how much length of wall there is to hold it (docs/geometry/STRUCTURE.md). Pure: no page, no drawing.
// Length of outer wall beside the length it would take, a level and a direction at a time, with what is added when the walls stand to one side and it wants to turn; and how hard the ends of the walls are
// lifted. Not looked at, and said so: whether the floors are stiff enough to take the push to the walls (they are taken as stiff), inner walls, and walls of brick, block or concrete.
import { RULES } from './rules.js';
import { CELL_IN } from './walls.js';
import { frameOf, clearOf } from './structure.js';
import { roofsOf, placeOf, pushAt, heights, wallLb, highOf, roofDown, madeOf } from './loads.js';
import { frame } from './openings.js';
import { solidOf, boxOf } from './solids.js';
const cross = (a, b) => a[0] * b[1] - a[1] * b[0], sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const R_WALLS = 6, F_SIMPLE = 1.2, ASD_QUAKE = 0.7, ASD_WIND = 0.6, GUST = 0.85, LEAST = 10;      // ASCE 7-02 Table 9.5.2.2, 9.5.4.1, 2.4.1, 6.5.8, 6.1.4.1

// The stretches of a wall that go from the floor up, with no opening: [[from, to] cells]
export function solidRuns(W) { const O = W.opens.filter((q) => q.head > 0).sort((a, b) => a.s - b.s), out = []; let at = 0; for (const o of O) { if (o.s - at > 0.01) out.push([at, o.s]); at = Math.max(at, o.e); } if (W.F.L - at > 0.01) out.push([at, W.F.L]); return out; }
// Is it an outer wall: from the middle of it, square out, is there one side with no other wall ahead?
export function outer(W, walls) { const q = W.F.at(W.F.L / 2), n = [-q.t[1], q.t[0]]; return [1, -1].some((sg) => !walls.some((V) => { if (V === W) return false; const a = V.F.at(0).p, b = V.F.at(V.F.L).p, e = sub(b, a), D = cross(n, e); if (Math.abs(D) < 1e-9) return false; const k = (cross(sub(a, q.p), e) / D) * sg, u = cross(sub(a, q.p), n) / D; return k > 0.5 && u >= -0.01 && u <= 1.01; })); }
// The pieces of a level's outer walls that hold it: how much of each counts, in feet of ordinary wall. One narrower than half its height counts less, one narrower than 1 to 3½ not at all (SDPWS 4.3.4)
// { list: [{ ft, len (ft), high (ft), lb (its own weight), t, at: [x, y] ft, a, b: its ends }], heavy: ft of brick, block and concrete that is not counted }
export function holdPieces(s) {
  const f = frameOf(s, true), list = []; let heavy = 0; for (const W of f.walls) { if (W.w.bulge || W.w.via?.length || W.top < f.clear - 1 || !outer(W, f.walls)) continue; const t = W.F.at(0).t, studs = madeOf(W.w)?.studs; if (W.w.kind) continue; for (const [a, b] of solidRuns(W)) { const l = (b - a) * CELL_IN, r = W.top / l; if (r > 3.5) continue; if (!studs) { heavy += l / 12; continue; } const m = W.F.at((a + b) / 2).p; list.push({ ft: ((r > 2 ? 1.25 - 0.125 * r : 1) * l) / 12, len: l / 12, high: W.top / 12, lb: (wallLb(W.w) * W.top * l) / 144, t, at: m.map((x) => (x * CELL_IN) / 12), a: W.F.at(a).p, b: W.F.at(b).p }); } } return { list, heavy };
}
export function wallFeet(s) { const out = [0, 0]; for (const q of holdPieces(s).list) [0, 1].forEach((i) => { if (Math.abs(q.t[i]) > 0.17) out[i] += q.ft * Math.abs(q.t[i]); }); return out; }
// How a push of 1 lb along x (d 0) or y (d 1) is shared by the pieces, lb on each foot that counts, when the floor over them is stiff. from: where the push goes through, ft across it. Walls to one side let it turn: the far ones take more
// { v: [lb a foot of each piece], twist: how many times more the hardest one takes than if they stood evenly } or null when nothing holds it
export function shared(list, d, from) {
  const o = 1 - d, K = list.reduce((a, q) => a + q.ft * Math.abs(q.t[d]), 0); if (!(K > 0)) return null; const J_ = list.reduce((a, q) => a + q.ft * Math.abs(q.t[o]), 0), c = list.reduce((a, q) => a + q.ft * Math.abs(q.t[d]) * q.at[o], 0) / K, c2 = J_ ? list.reduce((a, q) => a + q.ft * Math.abs(q.t[o]) * q.at[d], 0) / J_ : 0, J = list.reduce((a, q) => a + q.ft * (Math.abs(q.t[d]) * (q.at[o] - c) ** 2 + Math.abs(q.t[o]) * (q.at[d] - c2) ** 2), 0), e = from - c;
  if (Math.abs(e) > 0.1 && J < 1e-6) return { v: list.map(() => Infinity), twist: Infinity }; const v = list.map((q) => (Math.abs(q.t[d]) > 0.17 ? 1 / K + (Math.abs(e) > 1e-9 ? (e * (q.at[o] - c)) / J : 0) : Math.abs((e * (q.at[d] - c2)) / (J || 1)))); return { v, twist: Math.max(...v) * K };
}
// levels: their states from the ground up. floors: the floor over each level in square feet, where it is known (else the box round its walls)
// { unset: [what is not set], levels: [{ need: { wind: [x, y], quake: [x, y] } in feet of wall, has: [x, y], push: ... in lb }] }
export function sideways(levels, rise = null, floors = null) {
  const air = placeOf(levels, rise), H = heights(levels, rise), box = air.box, out = { unset: air.unset.filter((k) => k !== 'snow'), air, levels: [] }; if (!box) return out; const wide = [((box[2] - box[0]) * CELL_IN) / 12, ((box[3] - box[1]) * CELL_IN) / 12];      // how wide along x, along y
  const tops = H.map((_, i) => H.slice(0, i + 1).reduce((a, b) => a + b, 0) / 12), at = levels.map((s, i) => {
    const f = frameOf(s, true), W = f.walls.reduce((a, q) => a + (wallLb(q.w) * highOf(s, q.w) * q.F.L * CELL_IN) / 144, 0) + Object.values(s.walls || {}).filter((w) => !f.walls.some((q) => q.w.id === w.id)).reduce((a, w) => a + (wallLb(w) * highOf(s, w) * frame(w).L * CELL_IN) / 144, 0), roof = roofDown(s, f.walls, air).area, top = Math.max(0, ...roofsOf(s).map((sh) => { const m = solidOf(sh); return m.say || !m.t?.length ? 0 : boxOf(m).hi[2] - clearOf(s); })) / 12; return { W, roof, top };
  });
  const last = levels.length - 1, force = levels.map((s, i) => {      // on the floor over level i
    const high = H[i] / 24 + (i < last ? H[i + 1] / 24 : at[i].top), z = i < last ? tops[i] + H[i + 1] / 24 : tops[i] + at[i].top, p = air.V ? Math.max(ASD_WIND * GUST * (0.8 * pushAt(air.V, air.open, z) + 0.5 * air.qh), LEAST) : 0, wind = [p * high * wide[1], p * high * wide[0]];
    const area = Math.max(floors?.[i] ?? wide[0] * wide[1], at[i].roof), lb = area * (RULES.loadDead.value + (at[i].roof && i < last ? RULES.loadDead.value : 0)) + at[i].W / 2 + (i < last ? at[i + 1].W / 2 : 0) + (i === last && air.snow > 30 ? 0.2 * air.snow * area : 0), q = air.quake ? (ASD_QUAKE * F_SIMPLE * air.quake * lb) / R_WALLS : 0; return { wind, quake: [q, q], lb };
  });
  const sum = (i, k, d) => force.slice(i).reduce((a, q) => a + q[k][d], 0), on = (p, q) => [p.a, p.b].some((x) => { const e = sub(q.b, q.a), L = Math.hypot(...e), u = (sub(x, q.a)[0] * e[0] + sub(x, q.a)[1] * e[1]) / L; return u > -0.5 && u < L + 0.5 && Math.abs(cross(e, sub(x, q.a))) / L < 1; });
  const lift = {};      // of the level above, for each push: what its pieces pull up
  for (let i = last; i >= 0; i--) {
    const s = levels[i], P = holdPieces(s), has = [0, 1].map((d) => P.list.reduce((a, q) => a + (Math.abs(q.t[d]) > 0.17 ? q.ft * Math.abs(q.t[d]) : 0), 0)), push = { wind: [sum(i, 'wind', 0), sum(i, 'wind', 1)], quake: [sum(i, 'quake', 0), sum(i, 'quake', 1)] }, need = { wind: [0, 0], quake: [0, 0] }, all = [], b = boxOf_(s) || box; let tie = null;
    for (const k of ['wind', 'quake']) for (const d of [0, 1]) {
      const V = push[k][d], hold = k === 'wind' ? RULES.braceShear.wind : RULES.braceShear.value, o = 1 - d, mid = ((b[o] + b[o + 2]) / 2) * (CELL_IN / 12), side = k === 'quake' ? 0.05 * (b[o + 2] - b[o]) * (CELL_IN / 12) : 0; if (!V) { all.push({ k, d, need: 0, has: has[d], use: 0, twist: 1 }); continue; }
      const ways = (side ? [mid - side, mid + side] : [mid]).map((m) => shared(P.list, d, m)), w = ways.reduce((a, q) => (!q || (a && a.twist >= q.twist) ? a : q), null), twist = w ? w.twist : 1; need[k][d] = (V / hold) * (Number.isFinite(twist) ? twist : 1); all.push({ k, d, need: need[k][d], has: has[d], twist, use: !w || !Number.isFinite(twist) ? Infinity : need[k][d] / has[d] });
      if (!w || !Number.isFinite(twist)) continue; const was = lift[k + d] || [], now = P.list.map((q, n) => ({ q, lb: Math.max(...ways.map((x) => x.v[n])) * V * q.ft / q.len * q.high + Math.max(0, ...was.filter((x) => on(x.q, q)).map((x) => x.lb)) - 0.6 * q.lb / 2 })); lift[k + d] = now; for (const x of now) if (x.lb > (tie?.lb || 0)) tie = { lb: x.lb, k, d, at: [(x.q.a[0] + x.q.b[0]) / 2, (x.q.a[1] + x.q.b[1]) / 2] };
    }
    out.levels[i] = { push, has, need, heavy: P.heavy, tie, worst: all.sort((a, b) => b.use - a.use)[0] };
  } return out;
}
const boxOf_ = (s) => { const P = Object.values(s.walls || {}).flatMap((w) => [[w.x1, w.y1], [w.x2, w.y2]]); return P.length ? [Math.min(...P.map((p) => p[0])), Math.min(...P.map((p) => p[1])), Math.max(...P.map((p) => p[0])), Math.max(...P.map((p) => p[1]))] : null; };
export const sideSay = (q) => `${q.k === 'wind' ? 'Wind' : 'An earthquake'} pushing ${q.d ? 'up and down' : 'across'} the plan ${q.twist === Infinity ? 'can turn the building: the walls that hold it stand in one line' : `takes ${Math.ceil(q.need)} ft of outer wall in wood panels; there is ${Math.floor(q.has)} ft${q.twist > 1.1 ? '. That counts how it turns, as the walls stand more to one side' : ''}`}`;
export const tieSay = (l) => `${l.tie ? `The ends of its walls are pulled up by as much as ${(Math.round(l.tie.lb / 10) * 10).toLocaleString('en-US')} lb, and have to be tied down` : ''}${l.heavy >= 1 ? `${l.tie ? '. ' : ''}${Math.round(l.heavy)} ft of brick, block or concrete is not counted` : ''}`;
