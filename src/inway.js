// inway.js: solids that somebody walking cannot get past (2026-12-25). A shape or a column is real: a door with one standing across it is no way through, and the walk through the
// rooms goes round it. What is walked on or under (ground, a floor, a roof, whatever hangs above head height or lies flat) is in nobody's way.
import { shapesOf, sliceAt } from './carve.js';
import { boxOf } from './solids.js';
import { footOfMember } from './framing.js';
import { union, intersect, CELL_IN } from './walls.js';
import { RULES } from './rules.js';

const ON = new Set(['ground', 'fill', 'floor', 'roof']), LOW = 10, STEP = 8;      // inches: what is lower than this is stepped over; a body is looked at every so far up
const NAMES = { mass: 'A solid', wall: 'A wall shape', column: 'A column', beam: 'A beam', rail: 'A rail', trim: 'A trim', planter: 'A planter', bench: 'A bench', panel: 'A panel' }, feet = new WeakMap();
const footOf = (m) => { let R = feet.get(m); if (R) return R; const b = boxOf(m), top = RULES.doorTall.value - 4, out = []; if (b.lo[2] < top && b.hi[2] > LOW) { if (m.rough && m.foot) return m.foot; for (let z = Math.max(LOW, b.lo[2] + 0.5); z <= Math.min(top, b.hi[2] - 0.1); z += STEP) out.push(...sliceAt(m, z)); } R = out.length ? union(out) : []; feet.set(m, R); return R; };
export function solidsInWay(s) {
  const out = []; for (const b of shapesOf(s).bodies) if (!b.ground && !ON.has(b.as)) { const rings = footOf(b.mesh); if (rings.length) out.push({ id: b.ids?.[0] ?? b.id, what: NAMES[b.as] || 'A solid', rings }); }
  for (const id of Object.keys(s.columns || {})) { const rings = footOfMember(s, id); if (rings?.length) out.push({ id, what: 'A column', rings }); }
  return out;
}
// How much of a door or way is left between what stands in it, or within a foot before or behind it: { free: inches, wide: inches, by } or null
export function leftOf(g, list) {
  const a = g.P?.[0], b = g.P?.[g.P.length - 1]; if (!list.length || !a) return null; const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (!(L > 0.1)) return null; const t = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], n = [-t[1], t[0]], e = (g.t || 0) / 2 + 2, at = (u, v) => [a[0] + t[0] * u + n[0] * v, a[1] + t[1] * u + n[1] * v], way = [[at(0, -e), at(L, -e), at(L, e), at(0, e)]], K = []; let by = null;
  for (const q of list) { const R = intersect(q.rings, way); if (!R.length) continue; const U = R.flat().map((p) => (p[0] - a[0]) * t[0] + (p[1] - a[1]) * t[1]); for (const r of R) { const V = r.map((p) => (p[0] - a[0]) * t[0] + (p[1] - a[1]) * t[1]); K.push([Math.min(...V), Math.max(...V)]); } if (Math.max(...U) - Math.min(...U) > (by?.w || 0)) by = { ...q, w: Math.max(...U) - Math.min(...U) }; }
  if (!K.length) return null; K.sort((x, y) => x[0] - y[0]); let free = 0, to = 0; for (const [u0, u1] of K) { free = Math.max(free, u0 - to); to = Math.max(to, u1); } free = Math.max(free, L - to); return { free: free * CELL_IN, wide: L * CELL_IN, by };
}
