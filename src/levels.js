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
import { union, difference, shutRings, ringArea, centerline, pathLength, pointAt, closest, floorOf } from './walls.js';
import { RULES } from './rules.js';
import { bare } from './materials.js';

export const L1 = 'unit-1';
export const levelHeightDefault = () => RULES.floorToFloor.value;   // inches
export const MIN_H = 84, MAX_H = 2400;      // floor to floor: 7 ft to 200 ft (a hall, a hangar, an arena)
export const slabDefault = () => RULES.slabDepth.value;             // inches: a level's own floor slab, until one is typed
export const MIN_SLAB = 2, MAX_SLAB = 120;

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
// A level can be "the same as" another (sameAs): hotel floors, flats, classrooms, parking decks. Both names then lead to
// one op stream, so there is nothing to keep in step: an edit, an undo or a branch on either is the same edit.
export const sourceOf = (p, id) => { const c = p.compartments[id]; return c?.sameAs && p.compartments[c.sameAs] ? c.sameAs : id; };
export const storeOf = (p, id) => { const s = sourceOf(p, id); return s === L1 ? p : p.compartments[s]; };
// every level drawn from the same stream as this one, itself included
export const twinsOf = (p, id) => p.levelOrder.filter((x) => sourceOf(p, x) === sourceOf(p, id));
const STORE = ['shell', 'branches', 'current', 'head'];
// A copy of a level's history leaves out the steps about the building, not this floor: heights and slabs, levels added, deleted or given their own drawing, a material, the name.
const BUILDING = new Set(['setLevel', 'dropLevel', 'addLevels', 'ownLevel', 'setName']);
const take = (st, born = 0) => {      // born: when a level that is new began, else it is as old as the one it was copied from
  const c = structuredClone(Object.fromEntries(STORE.map((k) => [k, st[k]]))), own = (o) => (o.t === 'addLevels' && o.ops ? { t: 'batch', ops: o.ops, label: 'The roof went up' } : o);      // what a new level took off this floor stays off its copies
  for (const b of Object.values(c.branches || {})) {
    b.ops = b.ops.map(own); if (b.redo) b.redo = b.redo.map(own); const mine = (o) => !BUILDING.has(o.t) && !!bare(o), keep = (n) => b.ops.slice(0, n).filter(mine).length;
    if (b.id === c.current) c.head = keep(c.head); b.forkAt = keep(b.forkAt || 0); b.ops = b.ops.filter(mine).map(bare); if (b.redo) b.redo = b.redo.filter(mine).map(bare);
  }
  if (born && c.branches?.main) c.branches.main.created = born; return c;
};
const renumber = (p) => p.levelOrder.forEach((id, i) => { const c = p.compartments[id]; if (/^Level \d+$/.test(c.levelName || '')) c.levelName = `Level ${i + 1}`; });
// Repeat a level n times, straight above it. linked: the copies are the same floor; otherwise each is its own.
export function repeatLevel(p, id, n, linked) {
  ensureLevels(p);
  const src = sourceOf(p, id), from = p.compartments[id], out = [];
  for (let i = 0; i < n; i++) {
    const nid = rid('level-'); out.push(nid);
    p.compartments[nid] = { id: nid, kind: 'level', name: 'Level', levelName: 'Level 0', height: from.height || levelHeightDefault(), ...(from.slab ? { slab: from.slab } : {}), access: 'edit', ...(linked ? { sameAs: src } : take(storeOf(p, id), Date.now())) };
  }
  p.levelOrder.splice(p.levelOrder.indexOf(id) + 1, 0, ...out); renumber(p);
  return out;
}
// Give a level its own copy of the floor it shares. The level the others follow hands its floor to the next one first.
export function unlinkLevel(p, id) {
  const c = p.compartments[id], tw = twinsOf(p, id).filter((x) => x !== id); if (!tw.length) return false;
  if (c.sameAs) { const st = take(storeOf(p, id)); delete c.sameAs; Object.assign(c, st); return true; }
  handOver(p, id, tw); return true;
}
function handOver(p, id, tw) {
  const heir = p.compartments[tw[0]]; delete heir.sameAs; Object.assign(heir, take(storeOf(p, id)));
  for (const x of tw.slice(1)) p.compartments[x].sameAs = tw[0];
}

// the stack, from the ground up, with derived elevations (inches)
export function levelList(p) {
  ensureLevels(p);
  let elev = 0;
  const slab = (id) => p.compartments[id].slab || slabDefault();
  return p.levelOrder.map((id, index) => {
    const c = p.compartments[id], height = c.height || levelHeightDefault();
    const lv = { id, index, name: c.levelName || `Level ${index + 1}`, height, elev, store: storeOf(p, id),
      slab: slab(id), over: slab(p.levelOrder[index + 1] || id) };      // over: the slab its walls rise to (the roof is as thick as the top floor)
    elev += height; return lv;
  });
}
export const activeLevel = (p) => levelList(p).find((l) => l.id === p.activeLevel) || levelList(p)[0];

// A new level on top of the stack. `ops` are its first steps (the copied outside walls), recorded as one batch so the
// new level's story starts with "Copied the outside walls of Level n".
export function addLevel(p, ops = [], label = 'New level') {
  ensureLevels(p);
  const id = rid('level-'), n = p.levelOrder.length + 1;
  const store = newProject(OPEN_SITE, ops.length ? [{ t: 'batch', ops, label, time: Date.now() }] : []);
  p.compartments[id] = { id, kind: 'level', name: `Level ${n}`, levelName: `Level ${n}`, height: levelHeightDefault(), ...(p.compartments[p.levelOrder[p.levelOrder.length - 1]]?.slab ? { slab: p.compartments[p.levelOrder[p.levelOrder.length - 1]].slab } : {}), access: 'edit', ...store };
  p.levelOrder.push(id); p.activeLevel = id;
  return id;
}
// What deleting a level takes away, kept so that undo can put it back exactly: the order, the level itself (its whole
// history with it), the floors linked to it (one of them may take over its drawing) and every level's name.
export function levelBack(p, id) {
  const keep = twinsOf(p, id);
  return { order: [...p.levelOrder], comps: Object.fromEntries(keep.map((x) => [x, structuredClone(p.compartments[x])])), names: Object.fromEntries(p.levelOrder.map((x) => [x, p.compartments[x].levelName ?? null])) };
}
// Only what the deleting took away is put back. A level drawn on or added since, from another floor, stays as it now is.
export function putLevelBack(p, b) {
  const id = b.order.find((x) => b.comps[x] && !p.compartments[x]); if (!id) return;
  const was = b.comps[id], src = was.sameAs, heir = p.compartments[b.order.find((x) => x !== id && b.comps[x]?.sameAs === id && p.compartments[x])], has = (x) => x === L1 || !!p.compartments[x]?.branches, c = structuredClone(was);
  if (src && !has(src)) { delete c.sameAs; Object.assign(c, take(b.comps[src])); }      // the floor it followed is gone too: it keeps the drawing they shared
  else if (!src && heir) {
    if (told(heir) === told(take(was))) for (const [k, x] of Object.entries(b.comps)) { const q = p.compartments[k]; if (q && x.sameAs === id) { for (const f of STORE) delete q[f]; q.sameAs = id; } }
    else { for (const k of STORE) delete c[k]; c.sameAs = heir.sameAs || heir.id; }      // the floor they share was drawn on since: it shows that, as it would have
  }
  p.compartments[id] = c; insert(p, id, b.order);
  if (p.levelOrder.join() === b.order.join()) for (const [k, n] of Object.entries(b.names)) { const q = p.compartments[k]; if (!q) continue; if (n == null) delete q.levelName; else q.levelName = n; } else renumber(p);
}
const told = (st) => JSON.stringify([st.current, Object.values(st.branches || {}).map((b) => [b.id, b.ops])]);
// back into the order, above the nearest level that was under it
function insert(p, id, order) { const under = order.slice(0, order.indexOf(id)).reverse().find((x) => p.levelOrder.includes(x)); p.levelOrder.splice(under ? p.levelOrder.indexOf(under) + 1 : 1, 0, id); }

// ---------- adding levels, repeating one and giving one its own drawing are steps too ----------
// Such a step lies on the floor one stood on. Undo takes the levels away and keeps them in the step (now), so that redo puts them back as they were.
// mark: how a level's drawing stood. A level drawn on since is not taken away: that work is nobody's to lose to an undo.
const mark = (p, id) => { const c = p.compartments[id]; if (!c) return null; if (c.sameAs) return `=${c.sameAs}`; const st = storeOf(p, id), b = st.branches[st.current], s = JSON.stringify(b.ops[b.ops.length - 1] ?? 0); let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return [Object.keys(st.branches).length, st.head, b.ops.length, h].join(); };
// ops: what it takes off the level it lies on, the roofs that went up (roofup.js)
export const addedStep = (p, ids, from, go, label, ops = null) => ({ t: 'addLevels', ...(ops ? { ops } : {}), ids, from, go, marks: Object.fromEntries(ids.map((id) => [id, mark(p, id)])), label });
export const untouched = (p, op, id) => !!p.compartments[id] && mark(p, id) === op.marks[id];
export function takeAdded(p, op) {
  const here = op.ids.filter((id) => p.compartments[id]), kept = here.filter((id) => !untouched(p, op, id)), gone = here.filter((id) => !kept.includes(id)), at = p.activeLevel, names = kept.map((id) => p.compartments[id].levelName);
  if (gone.length) op.now = { order: [...p.levelOrder], comps: { ...(op.now?.comps || {}), ...Object.fromEntries(gone.map((id) => [id, structuredClone(p.compartments[id])])) } };
  for (const id of gone) removeLevel(p, id); if (gone.includes(at)) p.activeLevel = p.compartments[op.from] ? op.from : L1; return { gone, kept, names };
}
export function giveAdded(p, op) {
  const back = op.now ? op.ids.filter((id) => op.now.comps[id] && !p.compartments[id]) : []; for (const id of back) { p.compartments[id] = op.now.comps[id]; insert(p, id, op.now.order); } delete op.now; renumber(p); if (op.go && p.compartments[op.ids[0]]) p.activeLevel = op.ids[0]; return back;
}
// The step that added this level, if nothing was drawn on it since and nothing was done after it where it was added: { from, op }. There is nothing left to undo here but the level itself
export function bornBy(p, id) {
  for (const from of new Set(p.levelOrder.map((x) => sourceOf(p, x)))) { const st = storeOf(p, from), b = st.branches[st.current], op = b.ops[b.ops.length - 1]; if (st.head === b.ops.length && op?.t === 'addLevels' && op.ids.includes(id) && untouched(p, op, id)) return { from: p.compartments[op.from] ? op.from : from, op }; } return null;
}
// its own drawing: to: the level whose drawing it shared, or heir: the one that took over a copy because the others followed this one
export function ownStep(p, id, label) { const to = p.compartments[id].sameAs || null, tw = twinsOf(p, id).filter((x) => x !== id); if (!unlinkLevel(p, id)) return null; return { t: 'ownLevel', id, ...(to ? { to } : { heir: tw[0], mark: mark(p, tw[0]) }), label }; }
export function relink(p, op) {
  const c = p.compartments[op.id], follow = (who, whom) => { const q = p.compartments[who]; for (const k of STORE) delete q[k]; q.sameAs = whom; for (const x of p.levelOrder) if (x !== whom && p.compartments[x].sameAs === who) p.compartments[x].sameAs = whom; }; if (!c || c.sameAs) return false;
  if (op.to) { if (!p.compartments[op.to]) return false; follow(op.id, sourceOf(p, op.to)); return true; }
  if (!p.compartments[op.heir] || mark(p, op.heir) !== op.mark) return false; follow(op.heir, op.id); return true;
}
// Level 1 is the ground and stays; any other level can go (the ones above it come down by its height)
export function removeLevel(p, id) {
  if (id === L1 || !p.compartments[id]) return false;
  const tw = twinsOf(p, id).filter((x) => x !== id);
  if (tw.length && !p.compartments[id].sameAs) handOver(p, id, tw);      // the others keep the floor they share
  p.levelOrder = p.levelOrder.filter((x) => x !== id); delete p.compartments[id]; renumber(p);
  if (p.activeLevel === id) p.activeLevel = L1;
  return true;
}
export function setLevelHeight(p, id, inches) { const c = p.compartments[id]; if (c) c.height = Math.max(MIN_H, Math.min(MAX_H, Math.round(inches))); }
export function setLevelSlab(p, ids, inches) { for (const id of ids) { const c = p.compartments[id]; if (c) c.slab = Math.max(MIN_SLAB, Math.min(MAX_SLAB, Math.round(inches * 4) / 4)); } }
export function renameLevel(p, id, name) { const c = p.compartments[id]; if (c && name.trim()) c.levelName = name.trim().slice(0, 40); }
// Height, slab and name belong to the building, not to a level's drawing, but changing them is a step like any other: { t: 'setLevel', set, was },
// both { level id: { height, slab, levelName } }. was is what undo puts back.
export function levelStep(p, change, label) {
  const KEYS = ['height', 'slab', 'levelName'], read = () => Object.fromEntries(p.levelOrder.map((id) => [id, Object.fromEntries(KEYS.map((k) => [k, p.compartments[id][k] ?? null]))])), a = read(); change(); const b = read(), was = {}, set = {};
  for (const id of p.levelOrder) for (const k of KEYS) if (a[id][k] !== b[id][k]) { (was[id] ||= {})[k] = a[id][k]; (set[id] ||= {})[k] = b[id][k]; }
  return Object.keys(set).length ? { t: 'setLevel', set, was, label } : null;
}
// from what a step says (undo: was, redo: set). A value someone changed since, from another level, is left as it is: { kept: how many }
export function putLevels(p, to, from) { let kept = 0; for (const [id, v] of Object.entries(to)) { const c = p.compartments[id]; if (c) for (const [k, x] of Object.entries(v)) if ((c[k] ?? null) !== (from[id]?.[k] ?? null)) kept++; else if (x == null) delete c[k]; else c[k] = x; } return kept; }

// ---------- copying the outside walls ----------
// The walls that have a room on one side and the outside on the other (read from the level's analysis), with the
// windows in them. Doors are left out: a front door does not repeat on the floor above. If nothing is enclosed yet,
// every wall is copied. New ids, so each level's elements are its own.
// tall: the level's height. An opening that reaches past it comes up into the new level by itself (through.js), so it is not copied
// the walls with a room on one side and outdoors on the other
export function outsideWalls(s, A) {
  const outside = new Set();
  const roomAt = (x, y) => { const i = Math.floor(x) - A.ox, j = Math.floor(y) - A.oy; return i >= 0 && j >= 0 && i < A.W && j < A.H && !A.rooms[A.roomOf[j * A.W + i]]?.out ? A.roomOf[j * A.W + i] : -1; };
  for (const g of A.geo.walls.values()) {
    if (s.walls[g.id]?.kind === 'guard') continue;      // a terrace's edge is not the building's
    // samples run along the whole wall, not facet by facet: a tight curve's facets are shorter than any one step
    const P = g.P, k = g.t / 2 + 0.75, T = pathLength(P), n0 = Math.max(6, Math.ceil(T / 4));
    for (let m = 0; m < n0; m++) {
      const q = pointAt(P, (m + 0.5) / n0), i = closest(P, q).seg + 1, a = P[i - 1], b = P[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const n = [-(b[1] - a[1]) / L, (b[0] - a[0]) / L];
      if ((roomAt(q[0] + n[0] * k, q[1] + n[1] * k) >= 0) !== (roomAt(q[0] - n[0] * k, q[1] - n[1] * k) >= 0)) { outside.add(g.id); break; }
    }
  }
  return [...outside];
}
export function outsideWallOps(s, A, tall = Infinity) {
  const outside = new Set(outsideWalls(s, A)), ids = outside.size ? [...outside] : Object.keys(floorOf(s).walls), map = {}, ops = [];
  for (const id of ids) {
    const w = s.walls[id]; if (!w) continue;
    const nid = rid('w'); map[id] = nid;
    const { id: _, lock, hide, ...rest } = structuredClone(w);
    ops.push({ t: 'addWall', id: nid, ...rest });
  }
  for (const o of Object.values(s.wins)) if (map[o.wall] && o.head <= tall + 0.05) {
    const { id: _, lock, hide, row, i, ...rest } = structuredClone(o);
    ops.push({ t: 'addWin', id: rid('n'), ...rest, wall: map[o.wall] });
  }
  return { ops, map, walls: Object.keys(map).length, all: !outside.size };
}

// ---------- footprints and slabs ----------
// A level's footprint: the union of its wall solids with their door and window openings filled back in (the slab runs
// under a doorway), and holes filled (every hole a ring of walls closes is floor).
// skip: walls to leave out. Without its guards a floor is what stands under cover: a balcony or a terrace drops out, so
// nothing is built over it unless the level above reaches that far.
export const guardsOf = (s) => new Set(Object.values(floorOf(s).walls).filter((w) => w.kind === 'guard').map((w) => w.id));
export function footprint(geo, skip = null) {
  const rings = shutRings(geo, skip);
  if (!rings.length) return [];
  const out = outersOf(union(rings)).map(smoothRing);
  return out.length > 1 ? union(out) : out;      // a wall standing free inside is on the floor, not a second floor
}
// a seal (walls.js) can leave a jog of a few ten-thousandths of an inch on a curved edge: too small to see, but 3D would
// draw it as a crease. Points that close to each other and to the line through their neighbours go.
function smoothRing(r) {
  const o = [...r];
  for (let again = true; again && o.length > 4;) {
    again = false;
    for (let i = 0; i < o.length && o.length > 4; i++) {
      const a = o[(i - 1 + o.length) % o.length], p = o[i], b = o[(i + 1) % o.length], ab = [b[0] - a[0], b[1] - a[1]], L = Math.hypot(ab[0], ab[1]);
      const near = Math.min(Math.hypot(p[0] - a[0], p[1] - a[1]), Math.hypot(p[0] - b[0], p[1] - b[1]));
      const off = L > 1e-9 ? Math.abs(ab[0] * (p[1] - a[1]) - ab[1] * (p[0] - a[0])) / L : near;
      if (near < 0.03 && off < 0.001) { o.splice(i, 1); i--; again = true; }
    }
  }
  return o;
}
export function outersOf(rings) {
  if (!rings.length) return [];
  const big = rings.reduce((a, r) => (Math.abs(ringArea(r)) > Math.abs(ringArea(a)) ? r : a));
  const s = Math.sign(ringArea(big));
  return rings.filter((r) => Math.sign(ringArea(r)) === s && Math.abs(ringArea(r)) > 1e-6);
}
// A railing is thinner than the walls it stands in line with, and a floor does not step back because of that (owner, 2026-12-28: a terrace edge 2 in behind the wall beside it). Where a railing on the floor's edge runs in line with a wall,
// the floor goes out to that wall's outside face, and the railing stands in from the edge. In line with: its middle lies within the wall's thickness and runs the same way, and the wall either comes to its end on this level (straight on, or
// through a wall that crosses there, or over another railing in the same line) or stands under it. The railing itself does not move, and a floor never comes in because of one.
// fp: the outline as footprint() gives it. geo: the walls it was made from. below: the walls of the level under it, or null.
const decks = new WeakMap(), WITH = 0.02, HOP = 4, LAP = 0.01;      // how far from parallel still counts as in line (about a degree), and how thick a crossing wall may be, in cells; how far pieces lap over each other
export function deckOf(fp, geo, below = null) {
  if (!geo || !fp?.length) return fp; const had = decks.get(fp); if (had && had.geo === geo && had.below === below) return had.out;
  const out = deckMade(fp, geo, below); decks.set(fp, { geo, below, out }); return out;
}
function deckMade(fp, geo, below) {
  const live = (G) => [...(G?.walls.values() || [])].filter((g) => g.w && g.P?.length > 1), all = live(geo), rails = all.filter((g) => g.w.kind === 'guard'); if (!rails.length) return fp;
  const walls = all.filter((g) => g.w.kind !== 'guard'), under = live(below).filter((g) => g.w.kind !== 'guard' && !g.w.under && !(g.w.height != null && g.w.height < COVER_MIN));
  const way = (P, i) => { const a = P[i], b = P[i + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; }, ends = (g) => [{ p: g.P[0], d: way(g.P, 0), out: -1 }, { p: g.P.at(-1), d: way(g.P, g.P.length - 2), out: 1 }];
  const same = (u, v) => Math.abs(u[0] * v[1] - u[1] * v[0]) < WITH, left = (d) => [-d[1], d[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1];
  const filled = (a, b) => { const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.1); for (let k = 1; k < n; k++) { const q = [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]; if (!all.some((g) => closest(g.P, q).d <= g.t / 2 + 1e-3)) return false; } return true; };
  // how far the floor goes past a railing's middle, to its left [0] and to its right [1]
  const reach = new Map(rails.map((g) => [g.id, [g.t / 2, g.t / 2]])), grow = (g, off, l, r) => { const R = reach.get(g.id), a = off + l, b = r - off; let more = false; if (a > R[0] + 1e-4) { R[0] = a; more = true; } if (b > R[1] + 1e-4) { R[1] = b; more = true; } return more; };
  const meets = (g, h) => { for (const e of ends(g)) for (const f of ends(h)) { const v = [f.p[0] - e.p[0], f.p[1] - e.p[1]], on = dot(v, e.d) * e.out, off = dot(v, left(e.d)); if (same(e.d, f.d) && on > -1e-3 && on <= HOP && Math.abs(off) <= h.t / 2 + 1e-3 && dot(f.d, e.d) * f.out * e.out < 0 && filled(e.p, f.p)) return { off, turn: dot(f.d, e.d) < 0, e, f }; } return null; };
  for (const g of rails) {
    for (const h of walls) { const m = meets(g, h); if (m) grow(g, m.off, h.t / 2, h.t / 2); }
    const L = pathLength(g.P), n = Math.max(2, Math.round(L / 0.5)), Q = Array.from({ length: n }, (_, i) => at(g.P, ((i + 0.5) * L) / n)), B = spanOf(g.P);
    for (const h of under) { const C = spanOf(h.P), m = h.t / 2 + 0.01; if (C[0] > B[2] + m || C[2] < B[0] - m || C[1] > B[3] + m || C[3] < B[1] - m) continue; const hL = pathLength(h.P); let k = 0, sum = 0; for (const q of Q) { if (q.p[0] < C[0] - m || q.p[0] > C[2] + m || q.p[1] < C[1] - m || q.p[1] > C[3] + m) continue; const c = closest(h.P, q.p); if (c.d > h.t / 2 + 1e-3) continue; const a = at(h.P, c.u * hL); if (!same(q.d, a.d)) continue; k++; sum += dot([a.p[0] - q.p[0], a.p[1] - q.p[1]], left(q.d)); } if ((k * L) / n >= 1) grow(g, sum / k, h.t / 2, h.t / 2); }
  }
  for (let go = true, i = 0; go && i <= rails.length; i++) { go = false; for (const g of rails) for (const h of rails) if (g !== h) { const m = meets(g, h); if (m) { const [l, r] = reach.get(h.id); if (grow(g, m.off, m.turn ? r : l, m.turn ? l : r)) go = true; } } }
  // only on a side where the floor ends at the railing, never where there is floor on both sides or on neither
  const add = [], side = new Map();
  for (const g of rails) { const L = pathLength(g.P); let s = 0; for (let i = 0; i < 9; i++) { const q = at(g.P, ((i + 0.5) * L) / 9), n = left(q.d), k = g.t / 2 + 0.05, a = insideAny([q.p[0] + n[0] * k, q.p[1] + n[1] * k], fp), b = insideAny([q.p[0] - n[0] * k, q.p[1] - n[1] * k], fp); s += a === b ? 0 : a ? -1 : 1; } if (s) side.set(g.id, Math.sign(s)); }
  const far = (g) => reach.get(g.id)[side.get(g.id) > 0 ? 0 : 1];
  for (const g of rails) { const k = side.get(g.id), r = k && far(g); if (!k || r <= g.t / 2 + 1e-4) continue;
    const edge = g.P.map((p, i) => { const u = way(g.P, Math.max(0, i - 1)), v = way(g.P, Math.min(g.P.length - 2, i)), n = left(u), m = left(v), c = 1 + dot(n, m); return [p[0] + (k * r * (n[0] + m[0])) / c, p[1] + (k * r * (n[1] + m[1])) / c]; }); add.push([...g.P, ...edge.reverse()]);
    // where it runs on into a wall or another railing: one piece across the joint, or rounding leaves a hairline crack there
    for (const h of all) { if (h === g) continue; const m = meets(g, h); if (!m) continue; const l = h.w.kind === 'guard' ? reach.get(h.id) : [h.t / 2, h.t / 2], to = k > 0 ? m.off + (m.turn ? l[1] : l[0]) : (m.turn ? l[0] : l[1]) - m.off, w = Math.min(r, to); if (w <= 0) continue; const n = left(m.e.d), u = [m.e.d[0] * m.e.out, m.e.d[1] * m.e.out], on = dot([m.f.p[0] - m.e.p[0], m.f.p[1] - m.e.p[1]], u) + LAP, p = [m.e.p[0] - u[0] * LAP, m.e.p[1] - u[1] * LAP], q = [m.e.p[0] + u[0] * on, m.e.p[1] + u[1] * on]; add.push([p, q, [q[0] + n[0] * k * w, q[1] + n[1] * k * w], [p[0] + n[0] * k * w, p[1] + n[1] * k * w]]); }
    // a corner: the two edges run on until they meet
    for (const e of ends(g)) for (const h of all) { if (h === g) continue; for (const f of ends(h)) { if (Math.hypot(f.p[0] - e.p[0], f.p[1] - e.p[1]) > 0.05 || same(e.d, f.d)) continue; const hk = h.w.kind === 'guard' ? side.get(h.id) : null, turn = e.out !== f.out ? 1 : -1, q = hk || k * turn; if (hk && hk !== k * turn) continue; const w = h.w.kind === 'guard' ? far(h) : h.t / 2, n = left(e.d), m = left(f.d), A = [e.p[0] + n[0] * k * r, e.p[1] + n[1] * k * r], B = [f.p[0] + m[0] * q * w, f.p[1] + m[1] * q * w], x = e.d[0] * f.d[1] - e.d[1] * f.d[0], t = ((B[0] - A[0]) * f.d[1] - (B[1] - A[1]) * f.d[0]) / x; if (t * e.out <= 0 || Math.abs(t) > 4 * Math.max(r, w)) continue; const z = LAP * e.out, y = LAP * f.out; add.push([e.p, [A[0] - e.d[0] * z, A[1] - e.d[1] * z], [A[0] + e.d[0] * t, A[1] + e.d[1] * t], [B[0] - f.d[0] * y, B[1] - f.d[1] * y]]); } } }
  if (!add.length) return fp; const ccw = (r) => (ringArea(r) < 0 ? [...r].reverse() : r); return outersOf(union([...fp, ...add].map(ccw))).map(smoothRing).map(dusted);
}
// points that stand less than two thousandths of an inch off the line between their neighbours: rounding, not a shape
function dusted(r) { const o = [...r]; for (let i = 0; i < o.length && o.length > 3; i++) { const a = o[(i - 1 + o.length) % o.length], p = o[i], b = o[(i + 1) % o.length], x = b[0] - a[0], y = b[1] - a[1], L = Math.hypot(x, y); if (L > 1e-9 && Math.abs(x * (p[1] - a[1]) - y * (p[0] - a[0])) / L < 3e-4 && (p[0] - a[0]) * (b[0] - p[0]) + (p[1] - a[1]) * (b[1] - p[1]) >= 0) { o.splice(i, 1); i = Math.max(-1, i - 2); } } return o; }
const spanOf = (P) => P.reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [Infinity, Infinity, -Infinity, -Infinity]);
// a point so far along a path, and the way it runs there
function at(P, s) { for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l > 1e-9 && (s <= l || i === P.length - 1)) { const k = Math.min(1, s / l); return { p: [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k], d: [(b[0] - a[0]) / l, (b[1] - a[1]) / l] }; } s -= l; } return { p: P[0], d: [1, 0] }; }
// The slabs of a stack of footprints (fp[i] for level i, from the ground up): slabs[i] is the slab a level stands on
// (i = 0 the ground floor slab, then the floors between levels), and roof covers the top level.
// wells[i]: the openings cut in slab i, the stairwells of the stairs that climb from level i - 1 (holes kept, so a slab
// can be a ring with a stairwell in it).
// covers[i]: the part of level i that the slab above it has to cover (all of it, unless told otherwise).
// The openings of one slab, from several sources (each stair's well, each lift, the rooms open to below, ...): each source's
// rings are made one consistent outline first. A ring traced one way and an overlapping one traced the other way would
// otherwise cancel where they overlap (the winding rule), and the slab would come back there: a lid over a stair that
// rises inside an atrium.
export const holesOf = (groups) => groups.flatMap((g) => (g && g.length ? union(g) : []));
// a wall that runs past the floor (walls.js, pastBy) stands where the slab over it would be: that slab is cut to the wall's own outline, doors and windows filled in
export const pastWells = (geo) => (geo ? [...geo.walls.values()].filter((g) => g.up > 0) : []).map((g) => [...g.rings, ...g.openings.flatMap((o) => o.rings || [])]);
const slabKept = new WeakMap();      // by the outline that stands on it: the slab between two floors that did not change is the same slab
export function slabsOf(fps, wells = [], covers = fps) {
  const slabs = fps.map((fp, i) => {
    const under = i ? covers[i - 1] : null, k = JSON.stringify(wells[i] || []), had = slabKept.get(fp); if (had && had.under === under && had.k === k) return had.slab;
    const slab = made(fp, i); slabKept.set(fp, { under, k, slab }); return slab;
  });
  function made(fp, i) {
    const solid = i === 0 ? fp : outersOf(union([...covers[i - 1], ...fp]));
    return wells[i]?.length && solid.length ? difference(solid, wells[i]) : solid;
  }
  return { slabs, roof: covers.length ? covers[covers.length - 1] : [] };
}
// A wall lower than this has no roof on it: a planter, a parapet, a counter. One that is lower than its storey but taller than this still has.
export const COVER_MIN = 72;
export const openAbove = (s) => { const g = guardsOf(s); for (const w of Object.values(floorOf(s).walls)) if (w.height != null && w.height < COVER_MIN) g.add(w.id); return g; };
// What of a level has a roof or a floor over it. A wall that ends lower than its level and closes no room carries none, however tall it is: a privacy screen on a terrace, a garden wall (owner, 2026-12-27: a strip of flat
// roof hung in the air over a 6 ft screen). It closes no room when the floor without it is smaller by no more than the wall itself.
export function underCover(s, geo, fp) {
  const g = openAbove(s), size = (R) => Math.abs(R.reduce((a, r) => a + ringArea(r), 0)); let all = g.size ? footprint(geo, g) : fp;
  for (const w of Object.values(floorOf(s).walls)) { const q = geo.walls.get(w.id); if (!q || w.height == null || g.has(w.id) || w.height >= (s.clearH ?? 96) - 0.5) continue; const less = footprint(geo, new Set([...g, w.id])); if (size(all) - size(less) <= (pathLength(q.P) + q.t) * q.t + 0.5) { g.add(w.id); all = less; } }
  return all;
}
export const slabArea = (rings) => Math.abs(rings.reduce((a, r) => a + ringArea(r), 0));      // holes count against it

// of a level's outline, the parts that are a building: a low wall that stands free in the garden is none. All of it when nothing else stands there
export function housePart(geo, rings) {
  const P = [...geo.walls.values()].filter((g) => g.w && !['guard', 'rail'].includes(g.w.kind) && !((g.w.height ?? LOW) < LOW)).map((g) => { const c = centerline(g.w), n = c.length; return n % 2 ? c[n >> 1] : [0, 1].map((k) => (c[n / 2 - 1][k] + c[n / 2][k]) / 2); }), on = rings.filter((r) => P.some((p) => insideAny(p, [r]))); return on.length ? on : rings;
}
export const LOW = 72;      // inches: a wall lower than this does not close a building
export function insideAny([x, y], rings) {
  let c = 0;
  for (const r of rings) { let k = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) k = !k; } if (k) c++; }
  return c % 2 === 1;
}
// Where a wall on this level stands past the footprint of the level below: the point to mark, or null.
// (The slab still reaches it, as a cantilever; the check is soft: it needs structure to carry it.)
const hung = new WeakMap();      // the answers for a floor below, kept while that floor stands: a wall that hasn't moved isn't asked again
export function overhangAt(w, below) {
  if (!below || !below.length) return null;
  const P = centerline(w), k = P.join(';'); let m = hung.get(below); if (!m || m.size > 20000) hung.set(below, m = new Map());
  if (!m.has(k)) m.set(k, overhang(P, below)); return m.get(k);
}
function overhang(P, below) {
  for (let i = 1; i < P.length; i++) {
    const a = P[i - 1], b = P[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(L));
    for (let k = 0; k <= n; k++) { const q = [a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]; if (!insideAny(q, below)) return q; }
  }
  return null;
}
