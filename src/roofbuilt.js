// roofbuilt.js: the pitched roofs of a level as one closed solid (2026-12-23), by the same library as the walls (csg.js). Meshes are in inches from the level's floor.
//   outside  every roof as a solid block under its top side, joined          inside  every roof as a block under its underside, joined
// The roof is outside less inside. So where two roofs cross, the valley outside and the room inside come out right at any pitch and height, and no roof is left standing in
// another one's room. The walls keep what lies under the inside.
import { joined, minus, common, trimmed, READY } from './csg.js';
import { normals, volume } from './loft.js';
import { solved, highest } from './roof.js';

const DEEP = -6000, FACE = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]];
const box = ([x0, y0, x1, y1], z0, z1) => ({ v: [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], t: FACE.map((t) => [...t]) });
const wider = ([x0, y0, x1, y1], e) => [x0 - e, y0 - e, x1 + e, y1 + e];
// what lies under the slopes of a roof, lifted by dz, within a rectangle
function below(q, rect, dz) {
  const [x0, y0, x1, y1] = q.box, S = { n: [[0, q.p], -q.p * y0], s: [[0, -q.p], q.p * y1], w: [[q.p, 0], -q.p * x0], e: [[-q.p, 0], q.p * x1] };
  let m = box(rect, DEEP, q.peak + dz + 12 + q.p * 200); for (const k of q.eaves) { const [[a, b], c] = S[k]; m = trimmed(m, [a, b, -1], -(q.plate + dz + c)); if (m.say) return m; } return m;
}
// every triangle says which flat face it is part of: a roof has no curves, so two are the same face when they lie in the same plane
function faced(m) { const N = normals(m), at = new Map(); m.t.forEach((T, i) => { const n = N[i] || [0, 0, 0], p = m.v[T[0]], k = [...n.map((x) => Math.round(x * 500)), Math.round((n[0] * p[0] + n[1] * p[1] + n[2] * p[2]) * 20)].join(); if (!at.has(k)) at.set(k, at.size + 1); T.s = at.get(k); }); return m; }

const kept = new Map(), key = (roofs, clear) => JSON.stringify([clear, roofs.map((r) => [r.kind, r.dir, r.x, r.y, r.w, r.d, r.pitch, r.plate ?? null, r.over, r.rake, r.thick])]);
const say = (list) => list.find((m) => m.say)?.say;
// { mesh, lines: [{ a, b, k }], say } — lines: ridges, hips and valleys and the outline, as the plan shows them, in inches
export function roofOf(roofs, clear = 96) {
  if (!roofs?.length || !READY) return null; const K = key(roofs, clear); if (kept.has(K)) return kept.get(K); if (kept.size > 80) kept.delete(kept.keys().next().value); const r = make(roofs, clear); kept.set(K, r); return r;
}
function make(roofs, clear) {
  const Q = roofs.map((r) => solved(r, clear)), O = Q.map((q) => below(q, q.out, q.up)), I = Q.map((q) => below(q, wider(q.out, 0.05), 0)); const bad = say([...O, ...I]); if (bad) return { mesh: null, lines: [], say: bad };
  const out = joined(O), ins = joined(I); if (out.say || ins.say) return { mesh: null, lines: [], say: out.say || ins.say }; const m = minus(out, [ins]); if (m.say) return { mesh: null, lines: [], say: m.say };
  return { mesh: faced(m), lines: linesOf(faced(out)), vol: volume(m), say: null };
}
function linesOf(m) {
  const N = normals(m), at = new Map(), L = []; m.t.forEach((T, f) => { for (let i = 0; i < 3; i++) { const a = T[i], b = T[(i + 1) % 3], k = a < b ? a * 1e7 + b : b * 1e7 + a; if (at.has(k)) at.get(k).push(f); else at.set(k, [a, b, f]); } });
  for (const [a, b, f, g] of at.values()) {
    if (g == null || !N[f] || !N[g]) continue; const uf = N[f][2] > 0.02, ug = N[g][2] > 0.02, dot = N[f][0] * N[g][0] + N[f][1] * N[g][1] + N[f][2] * N[g][2]; if (!(uf || ug) || dot > 0.99999) continue;
    const p = m.v[a], q = m.v[b]; if (Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.05) continue; let k = 'edge';
    if (uf && ug) { const c = m.t[g].find((i) => i !== a && i !== b), d = [0, 1, 2].reduce((s, i) => s + (m.v[c][i] - p[i]) * N[f][i], 0); k = d < 0 ? (Math.abs(p[2] - q[2]) < 0.05 ? 'ridge' : 'hip') : 'valley'; }
    L.push({ a: p, b: q, k });
  }
  return L;
}
// the space a level's walls may fill, as one solid: up to the roof where there is one, up to the slab where there is none. Under the overhang, the lower of the two
const rooms = new Map();
export function roomUnder(roofs, clear, [x0, y0, x1, y1]) {
  const at = wider([x0, y0, x1, y1], 24).map((v) => Math.round(v)), K = key(roofs, clear) + at; if (rooms.has(K)) return rooms.get(K); if (rooms.size > 40) rooms.delete(rooms.keys().next().value);
  const Q = roofs.map((r) => solved(r, clear)), top = highest(roofs, clear) + 400, I = Q.map((q) => below(q, wider(q.box, 1.5), 0)), over = Q.map((q) => { const all = box(q.out, DEEP - 10, top), b = below(q, wider(q.out, 1), 0); return b.say ? b : minus(all, [b]); });
  let r = say([...I, ...over]); if (r) r = { say: r }; else { const flat = minus(box(at, DEEP / 2, clear), over); r = flat.say ? flat : joined([flat, ...I]); } rooms.set(K, r); return r;
}
export const underRoof = (m, room) => (room.say ? room : common(m, room));
