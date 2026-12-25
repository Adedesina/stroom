// lowfloor.js: a floor that lies lower than the rest of its level, because a car has to get in. A garage door that says how far down its floor is (door.low, inches) takes the floor of the room
// behind it down with it, and the sill under the door. The walls of that room keep standing where they are, on the edge of the higher floor, as they do on a foundation wall. Worked out, never stored.
import { garagesOf } from './garage.js';
import { closedIn } from './clearfloor.js';
import { union, difference, ringArea, CELL_IN } from './walls.js';

const seen = new WeakMap(), cut = new WeakMap(), THICK = 4, hold = (r, [x, y]) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [a, b] = r[i], [p, q] = r[j]; if ((b > y) !== (q > y) && x < ((p - a) * (y - b)) / (q - b) + a) c = !c; } return c; }, way = (r) => (ringArea(r) < 0 ? [...r].reverse() : r);
// [{ id: the door, low, rings: cells }]: the lower floors of a solved level
export function lowsOf(geo) {
  if (!geo) return []; if (seen.has(geo)) return seen.get(geo); const out = [], G = garagesOf(geo).filter((g) => g.low > 0); seen.set(geo, out); if (!G.length) return out; const { holes, body } = closedIn(geo);
  for (const g of G) {
    const P = (a, d) => [0, 1].map((k) => g.A0[k] + (g.u[k] * a) / CELL_IN + g.inn[k] * d), t = g.t / 2, p = P(g.W / 2, t + 0.5), room = holes.filter((h) => hold(h.r, p)).sort((a, b) => a.a - b.a)[0], sill = way([P(0, -t - 0.02), P(g.W, -t - 0.02), P(g.W, t + 0.02), P(0, t + 0.02)]); if (!room) continue;      // no room round it: nothing is lower
    const isles = body.filter((b) => b.a < room.a && hold(room.r, b.r[0])).map((b) => way(b.r)), same = out.find((q) => q.room === room); if (same) { same.low = Math.max(same.low, g.low); same.rings = union([...same.rings, sill]); continue; }
    out.push({ id: g.id, low: g.low, room, rings: difference(union([way(room.r), sill]), isles) });
  } return out;
}
// a level's slab with the lower floors taken out of it, and those: { rings, lows: [{ rings, z0, z1 }] }
export function lowered(rings, geo) {
  const L = lowsOf(geo); if (!L.length || !rings?.length) return { rings, lows: [] }; let by = cut.get(rings); if (!by) cut.set(rings, (by = new WeakMap())); if (!by.has(geo)) by.set(geo, { rings: difference(rings, L.flatMap((q) => q.rings)), lows: L.map((q) => ({ id: q.id, rings: q.rings, z0: -q.low - THICK, z1: -q.low })) }); return by.get(geo);
}
