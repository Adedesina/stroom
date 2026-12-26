// groundbody.js: the ground as solids (2026-12-24): each piece in its layers, exactly where ground.js says it lies, so that a cut through the yard shows mulch, soil and stone at their heights.
// carve.js puts these in place of the plain slabs the pieces were drawn as.
import { raised } from './built.js';
import { landOf, levelOfGround, layersOf } from './ground.js';

const RISE = { bed: 1.5 }, made = new WeakMap();      // mulch lies a little proud of the lawn
const solid = (q, ground) => {
  const L = layersOf(q.sh), key = `${ground}|${L.map((l) => l[2]).join()}`; let had = made.get(q.rings); if (!had) made.set(q.rings, (had = new Map())); if (had.has(key)) return had.get(key); let z = ground + (RISE[q.is] || 0); const out = [];
  for (const [mat, , inches] of L) { const z0 = z - inches; for (const m of raised(q.rings, z0, z)) if (m.say) out.say = m.say; else if (m.t.length) out.push({ mat, mesh: { v: m.v, t: m.t, faces: Object.fromEntries([...new Set(m.t.map((t) => t.s))].map((s) => [s, { id: q.id }])) } }); z = z0; } had.set(key, out); return out;
};
export function grounded(state, r) {
  const G = Object.values(state.shapes).filter((sh) => sh.ground); if (!G.length) return r; const ids = new Set(G.map((sh) => sh.id)), land = landOf(state), z = levelOfGround(state), bodies = r.bodies.filter((b) => !ids.has(b.id));
  const wrong = [...r.wrong];      // a piece that cannot be drawn says so: it is never just missing
  for (const q of land?.pieces || []) { const L = solid(q, z); if (L.say) wrong.push({ id: q.id, say: L.say }); L.forEach(({ mat, mesh }, i) => bodies.push({ id: q.id, ids: [q.id], as: 'ground', mat, mesh, ground: q.is, top: i === 0 })); }
  return { ...r, bodies, wrong, land };
}
