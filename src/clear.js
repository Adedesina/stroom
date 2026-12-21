// clear.js: what stands in the way along a wall, and the clear spaces left, face to face, on every level an opening passes through (2026-12-20).
//
// One measure for all of it: columns and walls by their real faces (openings.js, standing), the other openings in the wall, and where a level above has
// no wall in line. It reads and tells; it moves nothing. Distances are cells along the wall, heights inches above its floor.
import { frame, standing } from './openings.js';

const EPS = 1e-6;
// above: the storeys over this wall (through.js, storeys). o: { sill, head } of the opening that is to be repeated. skip: ids of openings that do not count
// (its own row). { bodies: [{ from, to, id, level, z: [low, high], what }], free: [[from, to]], levels }
export function clearAlong(s, wallId, above, o, skip = new Set()) {
  const w = s.walls[wallId]; if (!w) return { bodies: [], free: [], levels: [] };
  const L = frame(w).L, bodies = [], levels = [], top = Math.max(o.head, 0), add = (from, to, q) => { const a = Math.max(0, from), b = Math.min(L, to); if (b - a > EPS) bodies.push({ from: a, to: b, ...q }); };
  const reach = above.filter((u) => o.head > u.z0 + 0.05), z0 = [o.sill ?? 0, reach.length ? reach[0].z0 : top];
  for (const [a, b, , id] of standing(s, wallId)) add(a, b, { id, level: '', z: z0, what: 'wall' });
  const other = (q, level) => { const head = q.head ?? 80, sill = q.sill ?? 0; if (!skip.has(q.id) && Math.min(head, o.head) - Math.max(sill, o.sill ?? 0) > 0.5) add(q.s, q.s + q.width, { id: q.id, level, z: [sill, head], what: 'opening' }); };
  for (const q of [...Object.values(s.wins || {}), ...Object.values(s.doors || {})]) if (q.wall === wallId && q.s != null && q.fill !== 'solid') other(q, '');
  for (const u of reach) {
    levels.push(u.name); const z = [u.z0, Math.min(u.z1, top)];
    for (const [a, b, id] of u.solid) add(a, b, { id, level: u.name, z, what: 'wall' });
    for (const q of u.opens) other(q, u.name);
    let at = 0; for (const [a, b] of [...u.spans].sort((p, q) => p[0] - q[0])) { if (a - at > 0.05) add(at, a, { id: '', level: u.name, z, what: 'none' }); at = Math.max(at, b); } if (L - at > 0.05) add(at, L, { id: '', level: u.name, z, what: 'none' });
  }
  bodies.sort((p, q) => p.from - q.from || p.to - q.to);
  const free = []; let at = 0; for (const b of bodies) { if (b.from - at > EPS) free.push([at, b.from]); at = Math.max(at, b.to); } if (L - at > EPS) free.push([at, L]);
  return { bodies, free, levels };
}
