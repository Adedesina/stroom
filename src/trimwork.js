// trimwork.js: what finishes a room where its walls meet its floor (2026-12-27). A baseboard goes all the way round the inside of a room, with a strip of wood where it meets the floor
// (a shoe), and the floor that was laid there is seen in 3D as it is in the plan. A room says it: { base: { h, out, color, shoe }, floor, floorColor }. shoe: '#rrggbb', or null for none.
// It follows the room: nothing is kept but what was said, so it goes along when a wall moves, and it stops at doors, at glass down to the floor and at a stair.
import { CELL_IN, difference, intersect, union, ringArea } from './walls.js';
import { frame } from './openings.js';
import { enclosure } from './spaces.js';
import { bodies } from './staircheck.js';
import { plate } from './loft.js';
import { solids, DRAWN } from './joinery.js';
import { FLOORS, okFloor } from './floors.js';
import { isHue } from './materials.js';
import { RULES } from './rules.js';

export const BASE = RULES.baseboard.value, WOOD = '#b08a63';
const SHEET = 0.3;      // inches: well over the plain floor under it, which is drawn 0.12 up, or the two would flicker through each other
export const okBase = (b) => (b && typeof b === 'object' ? { ...BASE, ...b } : null);
const deep = (g) => g.t / 2 + 6 / CELL_IN, turned = (r) => (ringArea(r) < 0 ? [...r].reverse() : r);
// the inside of a room, from wall face to wall face: [rings], the outer one counted up and what stands free in it down
export function insideOf(geo, rm) { const R = enclosure(geo, [[rm.said?.x ?? rm.label.x, rm.said?.y ?? rm.label.y]]); if (!R.length) return []; const big = R.reduce((a, r) => (Math.abs(ringArea(r)) > Math.abs(ringArea(a)) ? r : a)); return ringArea(big) < 0 ? R.map((r) => [...r].reverse()) : R; }
// where no board goes: doors with the trim beside them, glass that comes down to it, and the foot of a stair
function gaps(geo, h, stairs) {
  const out = []; for (const g of geo.walls.values()) if (g.w) { if (g.w.kind) { const F = frame(g.w); out.push(across(F, g, 0, F.L)); continue; } for (const { of: o } of g.openings || []) { if (!o || !o.valid || o.s0 == null || o.wall !== g.w.id || (o.kind !== 'door' && (o.sill ?? 0) >= h)) continue; const T = o.make?.trim, w = T === false || o.kind !== 'door' ? 0 : (T?.w ?? DRAWN.trim.w) / CELL_IN; out.push(across(frame(g.w), g, o.s0 - w, o.s1 + w)); } }
  for (const pl of stairs) if (!pl.lift && !pl.esc && pl.steps) for (const b of bodies(pl)) if (b.lo < h) out.push(turned(b.poly)); return out;
}
function across(F, g, a, b) { const n = Math.max(1, Math.min(24, Math.ceil((b - a) / 2))), at = (s, k) => { const q = F.at(Math.max(0, Math.min(F.L, s))), e = s < 0 ? s : s > F.L ? s - F.L : 0; return [q.p[0] + q.t[0] * e + q.n[0] * k, q.p[1] + q.t[1] * e + q.n[1] * k]; }, S = Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n), d = deep(g); return turned([...S.map((s) => at(s, d)), ...S.map((s) => at(s, -d)).reverse()]); }
// a strip so wide along the inside of the room, its corners filled. Cells
export function stripOf(R, wide) {
  const L = []; for (const r of R) r.forEach((a, i) => { const b = r[(i + 1) % r.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 1e-6) return; const u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], n = [-u[1] * wide, u[0] * wide], e = [u[0] * wide, u[1] * wide]; L.push(turned([[a[0] - e[0], a[1] - e[1]], [b[0] + e[0], b[1] + e[1]], [b[0] + e[0] + n[0], b[1] + e[1] + n[1]], [a[0] - e[0] + n[0], a[1] - e[1] + n[1]]])); });
  return L.length ? intersect(union(L), R) : [];
}
const slabs = (rings, z0, z1) => solids(rings.map((r) => r.map((p) => p.map((v) => v * CELL_IN)))).map((q) => plate(q.outer, q.holes, z0, z1)).filter((m) => !m.say).map((m) => ({ ...m, v: m.v.map(([x, z, y]) => [x, y, z]), t: m.t.map((T) => { const r = [...T].reverse(); r.s = T.s; return r; }) }));      // a plate is made standing in a wall: laid flat it is the other way round
/** The boards round one room: [{ part: 'base' | 'shoe', color, mesh }], inches, from its floor up. */
export function boardsOf(geo, rm, stairs = []) {
  const b = okBase(rm.said?.base); if (!b || rm.open || rm.out) return []; const R = insideOf(geo, rm); if (!R.length) return [];
  const no = gaps(geo, b.h, stairs), run = (w) => { const S = stripOf(R, w / CELL_IN); return no.length ? difference(S, union(no)) : S; }, lip = Math.min(1.25, b.h * 0.25), out = [];
  for (const [w, z0, z1] of [[b.out, 0, b.h - lip], [b.out * 0.55, b.h - lip, b.h]]) for (const mesh of slabs(run(w), z0, z1)) out.push({ part: 'base', color: b.color, mesh });
  if (isHue(b.shoe)) for (const [w, z0, z1] of [[b.out + 0.5, 0, 0.45], [b.out + 0.3, 0.45, 0.75]]) for (const mesh of slabs(run(w), z0, z1)) out.push({ part: 'shoe', color: b.shoe, mesh });
  return out;
}
/** The floor that was laid in a room, as a thin sheet for the 3D view: [{ color, lines, mesh }]. wells: what is open in it. */
export function sheetOf(geo, rm, wells = []) {
  const k = okFloor(rm.said?.floor); if (!k || rm.open) return []; const R = insideOf(geo, rm); if (!R.length) return []; const F = FLOORS[k], t = rm.said.turn ? 1 : 0;
  const lines = { boards: { way: 5 + t, step: F.w }, herring: { way: 7, step: F.w }, tile: { way: 8, step: F.w }, large: { way: 8, step: F.w } }[k] || null;
  return slabs(wells.length ? difference(R, wells.map(turned)) : R, 0.02, SHEET).map((mesh) => ({ color: isHue(rm.said.floorColor) ? rm.said.floorColor : F.color, lines, mesh }));
}
// a level's, kept as long as its rooms are the same
const kept = new WeakMap();
export function finishesOf(LA) {
  if (!LA?.rooms?.length || !LA.geo) return []; if (kept.has(LA.rooms)) return kept.get(LA.rooms); const wells = (LA.stairsIn || []).flatMap((pl) => pl.wells || [pl.outline]), out = [];
  for (const rm of LA.rooms) if (rm.said?.base || rm.said?.floor) out.push(...sheetOf(LA.geo, rm, wells).map((q) => ({ ...q, part: 'floor' })), ...boardsOf(LA.geo, rm, LA.stairs || [])); kept.set(LA.rooms, out); return out;
}
/** The same boards in every room of a level that has walls: one step. b null: takes them away. */
export const everyBase = (rooms, rid, b) => rooms.flatMap((r) => (r.open || r.out || /garage|parking|storage under/i.test(`${r.tag} ${r.name} ${r.said?.use || ''}`) ? [] : [{ t: 'setRoom', id: r.said?.id || rid('rm'), x: r.said?.x ?? r.label.x, y: r.said?.y ?? r.label.y, set: { base: b } }]));
