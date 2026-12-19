// spaces.js: what a room is, and whether it has a floor (2026-12-18).
//
// A room is found, never drawn: it is whatever the walls enclose (analyze.js). What a person says about it (its name,
// its use, "open to below") hangs on a tag: a point on the floor. The tag belongs to the room it stands in, so it
// survives the walls moving around it. One idea covers every kind of building: an atrium, a stair hall, a double-height
// living room, a light well, a shaft and the edge of a mezzanine are all "a room with no floor".
import { union, difference, ringArea } from './walls.js';

const T = 'IBC Table 1004.5, read in Washington State\'s adoption (WAC 51-54A-1004); compare with your own code';
const N = 'Not in IBC Table 1004.5: the nearest listed function is used; the authority decides';
// name, group, square feet per person (null: no figure with a source yet), where that comes from. 'out': not indoors.
const U = (name, group, load = null, basis = '', more = {}) => ({ name, group, load, basis, ...more });
export const USES = [
  U('Bedroom', 'Living'), U('Living', 'Living'), U('Kitchen', 'Living'), U('Dining', 'Living'), U('Study', 'Living'), U('Bath', 'Living'), U('Closet', 'Living'), U('Guest room', 'Living', 200, T),
  U('Office', 'Work', 150, T), U('Meeting room', 'Work', 15, T), U('Reception', 'Work'), U('Shop', 'Work', 60, T), U('Commercial kitchen', 'Work', 200, T), U('Workshop', 'Work'),
  U('Classroom', 'Learning'), U('Library reading room', 'Learning', 50, T), U('Library stacks', 'Learning', 100, T), U('Laboratory', 'Learning'),
  U('Patient room', 'Care'), U('Treatment room', 'Care'),
  U('Seating, chairs only', 'Gathering', 7, T), U('Tables and chairs', 'Gathering', 15, T), U('Standing space', 'Gathering', 5, T), U('Gallery', 'Gathering', 30, T), U('Stage', 'Gathering', 15, T), U('Lobby', 'Gathering'),
  U('Exercise room', 'Sport', 50, T), U('Court', 'Sport', 50, N), U('Pool or rink', 'Sport', 50, T), U('Pool deck', 'Sport', 15, T), U('Locker room', 'Sport', 50, T),
  U('Corridor', 'Service'), U('Stair hall', 'Service'), U('Toilets', 'Service'), U('Storage', 'Service', 300, T), U('Plant room', 'Service', 300, T), U('Warehouse', 'Service', 500, T), U('Parking', 'Service'), U('Loading', 'Service'), U('Shaft', 'Service'),
  U('Terrace', 'Outside', null, '', { out: true }), U('Courtyard', 'Outside', null, '', { out: true }),
];
export const useOf = (name) => USES.find((u) => u.name === name) || null;
export const USE_GROUPS = [...new Set(USES.map((u) => u.group))];
export const occupants = (area, use) => { const u = useOf(use); return u?.load ? Math.ceil(area / u.load - 1e-9) : null; };

// What the wall tool draws. A guard is a low wall: it closes a floor's edge, so it bounds a room like any wall.
export const WALL_KINDS = {
  wall: { name: 'Wall', set: {} },
  guard: { name: 'Guard (low wall)', set: { kind: 'guard', height: 42, thick: 2 } },
  glass: { name: 'Glass partition', set: { kind: 'glass', thick: 0.5 } },
  curtain: { name: 'Curtain wall', set: { kind: 'curtain', thick: 6 } },
};

const inRing = ([x, y], r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; };
// The exact inside outline of the enclosure around each point: from wall face to wall face, curves kept, doorways
// closed, less anything standing free inside it. Points not enclosed give nothing.
export function enclosure(geo, points) {
  if (!points.length) return [];
  const solid = []; for (const g of geo.walls.values()) { solid.push(...g.rings); for (const o of g.openings || []) if (o.rings) solid.push(...o.rings); }
  if (!solid.length) return [];
  const U2 = union(solid), big = U2.reduce((a, r) => (Math.abs(ringArea(r)) > Math.abs(ringArea(a)) ? r : a)), sg = Math.sign(ringArea(big)), out = [];
  for (const p of points) {
    const hole = U2.filter((r) => Math.sign(ringArea(r)) !== sg && inRing(p, r)).sort((a, b) => Math.abs(ringArea(a)) - Math.abs(ringArea(b)))[0]; if (!hole) continue;
    const isle = U2.filter((r) => r !== hole && Math.sign(ringArea(r)) === sg && Math.abs(ringArea(r)) < Math.abs(ringArea(hole)) && inRing(r[0], hole) && !inRing(p, r));
    out.push(...(isle.length ? difference([hole], isle) : [hole]));
  }
  return out;
}
