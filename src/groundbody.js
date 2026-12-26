// groundbody.js: the ground as solids (2026-12-24): each piece in its layers, exactly where ground.js says it lies, so that a cut through the yard shows mulch, soil and stone at their heights.
// carve.js puts these in place of the plain slabs the pieces were drawn as.
import { raised } from './built.js';
import { landOf, levelOfGround, layersOf } from './ground.js';

const RISE = { bed: 1.5 }, made = new WeakMap();      // mulch lies a little proud of the lawn
const solid = (q, ground) => {
  const L = layersOf(q.sh), key = `${ground}|${L.map((l) => l[2]).join()}`; let had = made.get(q.rings); if (!had) made.set(q.rings, (had = new Map())); if (had.has(key)) return had.get(key); let z = ground + (RISE[q.is] || 0); const out = [];
  for (const [mat, , inches] of L) { const z0 = z - inches; for (const m of raised(q.rings, z0, z)) if (m.say) out.say = m.say; else if (m.t.length) out.push({ mat, mesh: { v: m.v, t: m.t, faces: Object.fromEntries([...new Set(m.t.map((t) => t.s))].map((s) => [s, { id: q.id }])) } }); z = z0; } had.set(key, out); return out;
};
// a street: the road lies a curb's height below its sidewalks, the lines on it a hair over the asphalt
const street = (q, ground) => {
  let had = made.get(q.rings); if (had?.has(ground)) return had.get(ground); if (!had) made.set(q.rings, (had = new Map())); const out = [], put = (mat, say, R, z0, z1) => { for (const m of raised(R, z0, z1)) if (m.say) out.say = m.say; else if (m.t.length) out.push({ mat, say, in: z1 - z0, mesh: { v: m.v, t: m.t, faces: Object.fromEntries([...new Set(m.t.map((t) => t.s))].map((s) => [s, { id: q.id }])) } }); };
  for (const p of q.parts) { let z = ground + p.top; for (const [mat, say, inches] of p.layers) { put(mat, say, p.rings, z - inches, z); z -= inches; } } const top = ground + (q.parts.find((p) => p.k === 'road')?.top || 0); for (const m of q.marks) put(m.mat, m.say, m.rings, top, top + 0.12); had.set(ground, out); return out;
};
export function grounded(state, r) {
  const G = Object.values(state.shapes).filter((sh) => sh.ground); if (!G.length) return r; const ids = new Set(G.map((sh) => sh.id)), land = landOf(state), z = levelOfGround(state), bodies = r.bodies.filter((b) => !ids.has(b.id));
  const wrong = [...r.wrong];      // a piece that cannot be drawn says so: it is never just missing
  for (const q of land?.pieces || []) { const L = (q.parts ? street : solid)(q, z); if (L.say) wrong.push({ id: q.id, say: L.say }); L.forEach(({ mat, mesh, say, in: inches }, i) => bodies.push({ id: q.id, ids: [q.id], as: 'ground', mat, mesh, ground: q.is, top: i === 0, ...(say ? { say, in: inches } : {}) })); }
  return { ...r, bodies, wrong, land };
}
