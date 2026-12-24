// sideways.js: what wind and an earthquake push a building sideways with, and how much length of wall there is to hold it (docs/geometry/STRUCTURE.md). Pure: no page, no drawing.
// Only a first look: length of outer wall beside the length it would take, a level and a direction at a time. Not looked at, and said so: walls that twist it because they are all at one side, the ties
// that keep the ends of a wall down, and the floors that take the push to the walls.
import { RULES } from './rules.js';
import { CELL_IN } from './walls.js';
import { frameOf, clearOf } from './structure.js';
import { roofsOf, placeOf, pushAt, heights, wallLb, highOf, roofDown } from './loads.js';
import { frame } from './openings.js';
import { solidOf, boxOf } from './solids.js';
const cross = (a, b) => a[0] * b[1] - a[1] * b[0], sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const R_WALLS = 6, F_SIMPLE = 1.2, ASD_QUAKE = 0.7, ASD_WIND = 0.6, GUST = 0.85, LEAST = 10;      // ASCE 7-02 Table 9.5.2.2, 9.5.4.1, 2.4.1, 6.5.8, 6.1.4.1

// The stretches of a wall that go from the floor up, with no opening: [[from, to] cells]
export function solidRuns(W) { const O = W.opens.filter((q) => q.head > 0).sort((a, b) => a.s - b.s), out = []; let at = 0; for (const o of O) { if (o.s - at > 0.01) out.push([at, o.s]); at = Math.max(at, o.e); } if (W.F.L - at > 0.01) out.push([at, W.F.L]); return out; }
// Is it an outer wall: from the middle of it, square out, is there one side with no other wall ahead?
export function outer(W, walls) { const q = W.F.at(W.F.L / 2), n = [-q.t[1], q.t[0]]; return [1, -1].some((sg) => !walls.some((V) => { if (V === W) return false; const a = V.F.at(0).p, b = V.F.at(V.F.L).p, e = sub(b, a), D = cross(n, e); if (Math.abs(D) < 1e-9) return false; const k = (cross(sub(a, q.p), e) / D) * sg, u = cross(sub(a, q.p), n) / D; return k > 0.5 && u >= -0.01 && u <= 1.01; })); }
// How much of the length of a level's outer walls counts against a push along x and along y, in feet of ordinary wall: a stretch narrower than half its height counts less, one narrower than 1 to 3½ not at all (SDPWS 4.3.4)
export function wallFeet(s) {
  const f = frameOf(s, true), out = [0, 0]; for (const W of f.walls) { if (W.w.bulge || W.w.via?.length || W.top < f.clear - 1 || !outer(W, f.walls)) continue; const t = W.F.at(0).t; for (const [a, b] of solidRuns(W)) { const l = (b - a) * CELL_IN, r = W.top / l; if (r > 3.5) continue; const k = r > 2 ? 1.25 - 0.125 * r : 1; [0, 1].forEach((i) => { if (Math.abs(t[i]) > 0.17) out[i] += (k * l * Math.abs(t[i])) / 12; }); } } return out;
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
  const sum = (i, k, d) => force.slice(i).reduce((a, q) => a + q[k][d], 0);
  out.levels = levels.map((s, i) => { const push = { wind: [sum(i, 'wind', 0), sum(i, 'wind', 1)], quake: [sum(i, 'quake', 0), sum(i, 'quake', 1)] }, has = wallFeet(s), need = { wind: push.wind.map((x) => x / RULES.braceShear.wind), quake: push.quake.map((x) => x / RULES.braceShear.value) }; return { push, has, need, worst: ['wind', 'quake'].flatMap((k) => [0, 1].map((d) => ({ k, d, need: need[k][d], has: has[d], use: need[k][d] ? (has[d] ? need[k][d] / has[d] : Infinity) : 0 }))).sort((a, b) => b.use - a.use)[0] }; }); return out;
}
export const sideSay = (q) => `${q.k === 'wind' ? 'Wind' : 'An earthquake'} pushing ${q.d ? 'up and down' : 'across'} the plan takes ${Math.ceil(q.need)} ft of outer wall in wood panels; there is ${Math.floor(q.has)} ft`;
