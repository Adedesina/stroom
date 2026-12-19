// Levels (2026-12-17). A building is a stack of levels, and each level is a compartment of its own: its own id,
// its own op stream with branches and undo, its own walls, doors, windows and furniture. One person can draw Level 2
// while another furnishes Level 1, and neither touches the other's data. Levels refer to each other only by place in
// the stack (what is below, what is above) and by reading each other's solved geometry.
//
//   unit-1          Level 1. Its op stream is the project's own branches (kept where they always were, so plans
//                   saved before levels open unchanged).
//   level-xxxxxx    every level above. The compartment holds { shell, branches, current, head } like a project, so
//                   the history functions (history.js) work on it as they are.
//
// The stack: project.levelOrder lists the level ids from the ground up; each level has a floor-to-floor height in
// inches. Elevations are never stored: a level's floor is the sum of the heights below it, so changing one height
// moves everything above it and nothing can drift apart.
//
// Slabs are never stored either. A level's footprint is its walls' solid outline with what they enclose filled in.
// The slab under level n is the union of the footprints of level n-1 and level n (it is the ceiling of the one and the
// floor of the other); the roof is the top level's footprint. So when a wall moves, stretches, curves or extends on
// any level, the slab follows it to the outside face of the walls, with no gap and no overhang left behind.
import { OPEN_SITE, rid } from './model.js';
import { newProject } from './history.js';
import { union, difference, ringArea, centerline, pathLength, pointAt, closest } from './walls.js';
import { RULES } from './rules.js';

export const L1 = 'unit-1';
export const levelHeightDefault = () => RULES.floorToFloor.value;   // inches
export const slabIn = () => RULES.slabDepth.value;                  // inches

// make sure the stack exists (and Level 1 carries its name and height)
export function ensureLevels(p) {
  p.compartments ||= {};
  const c = (p.compartments[L1] ||= { id: L1, kind: 'unit', name: 'Unit', store: 'branches' });
  c.levelName ||= 'Level 1'; c.height ||= levelHeightDefault();
  p.levelOrder ||= [L1];
  p.levelOrder = p.levelOrder.filter((id) => id === L1 || p.compartments[id]);
  if (!p.levelOrder.includes(L1)) p.levelOrder.unshift(L1);
  if (!p.levelOrder.includes(p.activeLevel)) p.activeLevel = L1;
  return p;
}

// the history store of a level: the project itself for Level 1, the compartment for the others
export const storeOf = (p, id) => (id === L1 ? p : p.compartments[id]);

// the stack, from the ground up, with derived elevations (inches)
export function levelList(p) {
  ensureLevels(p);
  let elev = 0;
  return p.levelOrder.map((id, index) => {
    const c = p.compartments[id], height = c.height || levelHeightDefault();
    const lv = { id, index, name: c.levelName || `Level ${index + 1}`, height, elev, store: storeOf(p, id) };
    elev += height; return lv;
  });
}
export const activeLevel = (p) => levelList(p).find((l) => l.id === p.activeLevel) || levelList(p)[0];

// A new level on top of the stack. `ops` are its first steps (the copied outside walls), recorded as one batch so the
// new level's story starts with "Copied the outside walls of Level n".
export function addLevel(p, ops = [], label = 'New level') {
  ensureLevels(p);
  const id = rid('level-'), n = p.levelOrder.length + 1;
  const store = newProject(OPEN_SITE, ops.length ? [{ t: 'batch', ops, label }] : []);
  p.compartments[id] = { id, kind: 'level', name: `Level ${n}`, levelName: `Level ${n}`, height: levelHeightDefault(), access: 'edit', ...store };
  p.levelOrder.push(id); p.activeLevel = id;
  return id;
}
// Level 1 is the ground and stays; any other level can go (the ones above it come down by its height)
export function removeLevel(p, id) {
  if (id === L1 || !p.compartments[id]) return false;
  p.levelOrder = p.levelOrder.filter((x) => x !== id); delete p.compartments[id];
  if (p.activeLevel === id) p.activeLevel = L1;
  return true;
}
export function setLevelHeight(p, id, inches) { const c = p.compartments[id]; if (c) c.height = Math.max(84, Math.min(360, Math.round(inches))); }
export function renameLevel(p, id, name) { const c = p.compartments[id]; if (c && name.trim()) c.levelName = name.trim().slice(0, 40); }

// ---------- copying the outside walls ----------
// The walls that have a room on one side and the outside on the other (read from the level's analysis), with the
// windows in them. Doors are left out: a front door does not repeat on the floor above. If nothing is enclosed yet,
// every wall is copied. New ids, so each level's elements are its own.
export function outsideWallOps(s, A) {
  const outside = new Set();
  const roomAt = (x, y) => { const i = Math.floor(x) - A.ox, j = Math.floor(y) - A.oy; return i >= 0 && j >= 0 && i < A.W && j < A.H ? A.roomOf[j * A.W + i] : -1; };
  for (const g of A.geo.walls.values()) {
    // samples run along the whole wall, not facet by facet: a tight curve's facets are shorter than any one step
    const P = g.P, k = g.t / 2 + 0.75, T = pathLength(P), n0 = Math.max(6, Math.ceil(T / 4));
    for (let m = 0; m < n0; m++) {
      const q = pointAt(P, (m + 0.5) / n0), i = closest(P, q).seg + 1, a = P[i - 1], b = P[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const n = [-(b[1] - a[1]) / L, (b[0] - a[0]) / L];
      if ((roomAt(q[0] + n[0] * k, q[1] + n[1] * k) >= 0) !== (roomAt(q[0] - n[0] * k, q[1] - n[1] * k) >= 0)) { outside.add(g.id); break; }
    }
  }
  const ids = outside.size ? [...outside] : Object.keys(s.walls), map = {}, ops = [];
  for (const id of ids) {
    const w = s.walls[id]; if (!w) continue;
    const nid = rid('w'); map[id] = nid;
    const { id: _, lock, hide, ...rest } = structuredClone(w);
    ops.push({ t: 'addWall', id: nid, ...rest });
  }
  for (const o of Object.values(s.wins)) if (map[o.wall]) {
    const { id: _, lock, hide, ...rest } = structuredClone(o);
    ops.push({ t: 'addWin', id: rid('n'), ...rest, wall: map[o.wall] });
  }
  return { ops, walls: Object.keys(map).length, all: !outside.size };
}

// ---------- footprints and slabs ----------
// A level's footprint: the union of its wall solids with their door and window openings filled back in (the slab runs
// under a doorway), and holes filled (every hole a ring of walls closes is floor).
export function footprint(geo) {
  const rings = [];
  for (const g of geo.walls.values()) { rings.push(...g.rings); for (const o of g.openings || []) if (o.rings) rings.push(...o.rings); }
  if (!rings.length) return [];
  return outersOf(union(rings));
}
export function outersOf(rings) {
  if (!rings.length) return [];
  const big = rings.reduce((a, r) => (Math.abs(ringArea(r)) > Math.abs(ringArea(a)) ? r : a));
  const s = Math.sign(ringArea(big));
  return rings.filter((r) => Math.sign(ringArea(r)) === s && Math.abs(ringArea(r)) > 1e-6);
}
// The slabs of a stack of footprints (fp[i] for level i, from the ground up): slabs[i] is the slab a level stands on
// (i = 0 the ground floor slab, then the floors between levels), and roof covers the top level.
// wells[i]: the openings cut in slab i, the stairwells of the stairs that climb from level i - 1 (holes kept, so a slab
// can be a ring with a stairwell in it).
export function slabsOf(fps, wells = []) {
  const slabs = fps.map((fp, i) => {
    const solid = i === 0 ? fp : outersOf(union([...fps[i - 1], ...fp]));
    return wells[i]?.length && solid.length ? difference(solid, wells[i]) : solid;
  });
  return { slabs, roof: fps.length ? fps[fps.length - 1] : [] };
}
export const slabArea = (rings) => rings.reduce((a, r) => a + Math.abs(ringArea(r)), 0);

export function insideAny([x, y], rings) {
  let c = 0;
  for (const r of rings) { let k = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) k = !k; } if (k) c++; }
  return c % 2 === 1;
}
// Where a wall on this level stands past the footprint of the level below: the point to mark, or null.
// (The slab still reaches it, as a cantilever; the check is soft: it needs structure to carry it.)
export function overhangAt(w, below) {
  if (!below || !below.length) return null;
  const P = centerline(w);
  for (let i = 1; i < P.length; i++) {
    const a = P[i - 1], b = P[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(L));
    for (let k = 0; k <= n; k++) { const q = [a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]; if (!insideAny(q, below)) return q; }
  }
  return null;
}
