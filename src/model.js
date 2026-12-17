import { DEFAULT_SITE } from './sun.js';
import { attachments, carry, centerline, pathLength, GEO_EPS } from './walls.js';
import { frame, fromAxisDoor } from './openings.js';

// The design graph. State = shell + walls + doors + windows + furniture. Every change is an op.
// Doors and windows are hosted by distance along their wall (openings.js), so they sit on any wall, curved too.
// A wall is a reference path in cell units (1 cell = 6 in): start x1,y1 -> end x2,y2, straight or curved
// (bulge = sagitta in cells, to the left of start->end), with thickness (thick) and height in inches and a join
// setting per end (join: ['auto'|'miter'|'butt'|'off', ...]). Square walls on grid lines are the common case;
// angled and curved walls are allowed. How walls meet is solved in walls.js, never stored here.

// A real site has no shell: the building is the walls you draw on the lot. The plan's origin sits on the lot
// (see site.js), and the analysis grid grows with the drawing (analyze.js, frameOf).
export const OPEN_SITE = { name: 'Open site', open: true, w: 0, h: 0, windows: [], entry: null, stacks: [], neighbor: null };

// LABELLED TEST DATA, used only by the test pages and by plans saved before v0.6: a made-up unit inside a fixed
// shell. Never the starting point of the app.
export const TEST_SHELL = {
  name: 'Test shell A (not a real site)',
  w: 64, h: 52,                                   // 32 ft x 26 ft = 832 sf
  windows: [{ side: 'N', a: 6, b: 16 }, { side: 'N', a: 38, b: 48 }, { side: 'N', a: 52, b: 60 }, { side: 'W', a: 32, b: 42 }],
  entry: { side: 'S', at: 50, width: 6 },
  stacks: [{ x: 64, y: 26, label: 'Shared stack' }],
  neighbor: { side: 'E', name: 'Unit 203 (read-only)', wet: { y0: 18, y1: 34 } },
};

export function baseState(shell) {
  return { shell, site: { ...DEFAULT_SITE, ...(shell.open ? { north: 0 } : {}) }, walls: {}, doors: {}, wins: {}, furn: {} };
}

export const rid = (p) => p + Math.random().toString(36).slice(2, 8);

export function wallRange(w) {
  const v = w.x1 === w.x2;
  return v ? { v, c: w.x1, lo: Math.min(w.y1, w.y2), hi: Math.max(w.y1, w.y2) }
           : { v, c: w.y1, lo: Math.min(w.x1, w.x2), hi: Math.max(w.x1, w.x2) };
}

// Slide a square wall perpendicular to itself; walls joined to it (ends on its ends or its body) stretch with it.
export function slideWall(s, id, to) {
  const w = s.walls[id]; if (!w) return;
  const att = attachments(s, id), r = wallRange(w);
  const keep = pinOpenings(s, [id, ...att.map((a) => a.o)]);
  if (r.v) { w.x1 = w.x2 = to; } else { w.y1 = w.y2 = to; }
  carry(s, id, att, { keepParallel: true });
  keep(id);
  prune(s);
}

// Change any wall (ends, curve, thickness, height, join settings); joined walls follow unless op.carry === false.
export function editWall(s, id, set, follow = true) {
  const w = s.walls[id]; if (!w) return;
  const att = follow ? attachments(s, id) : [];
  const keep = pinOpenings(s, [id, ...att.map((a) => a.o)]);
  Object.assign(w, set);
  if (w.join && w.join.every((m) => !m || m === 'auto')) delete w.join;
  if (!w.bulge) delete w.bulge;
  carry(s, id, att);
  keep();
  prune(s);
}

// Doors and windows stay where they are in the room when their wall is stretched, turned or curved:
// note each one's middle before the change, then find it again on the changed wall.
// (A wall slid sideways carries its openings with it: the middle is found again square across.)
function pinOpenings(s, ids) {
  const list = [...Object.values(s.doors), ...Object.values(s.wins)].filter((o) => ids.includes(o.wall) && o.s != null && s.walls[o.wall]);
  const before = list.map((o) => ({ o, p: frame(s.walls[o.wall]).at(o.s + o.width / 2).p }));
  return () => {
    for (const { o, p } of before) {
      const w = s.walls[o.wall]; if (!w) continue;
      const F = frame(w), sc = F.along(p);
      o.s = Math.round((sc - o.width / 2) * 1e6) / 1e6;
    }
  };
}

function prune(s) { for (const o of Object.values(s.walls)) if (pathLength(centerline(o)) <= GEO_EPS) removeWall(s, o.id); }

function removeWall(s, id) {
  delete s.walls[id];
  for (const d of Object.values(s.doors)) if (d.wall === id) delete s.doors[d.id];
  for (const d of Object.values(s.wins)) if (d.wall === id) delete s.wins[d.id];
}

export function applyOp(s, op) {
  switch (op.t) {
    case 'addWall': {
      const w = { id: op.id, x1: op.x1, y1: op.y1, x2: op.x2, y2: op.y2 };
      for (const k of ['bulge', 'thick', 'height', 'join']) if (op[k] != null) w[k] = structuredClone(op[k]);
      s.walls[op.id] = w; break;
    }
    case 'moveWall': slideWall(s, op.id, op.to); break;
    case 'editWall': editWall(s, op.id, structuredClone(op.set), op.carry !== false); break;
    case 'delWall': removeWall(s, op.id); break;
    case 'addDoor': {
      // plans saved before 17 Dec 2026 store 'at' on a square wall: read it as distance along the wall
      const d = { id: op.id, wall: op.wall, s: op.s, at: op.at, width: op.width, swing: op.swing ?? 1, hinge: op.hinge ?? 0 };
      s.doors[op.id] = fromAxisDoor(s.walls[op.wall], d); if (s.doors[op.id].at === undefined) delete s.doors[op.id].at; break;
    }
    case 'setDoor': if (s.doors[op.id]) Object.assign(s.doors[op.id], op.set); break;
    case 'delDoor': delete s.doors[op.id]; break;
    case 'addWin': s.wins[op.id] = { id: op.id, wall: op.wall, s: op.s, width: op.width, sill: op.sill ?? 30, head: op.head ?? 84, glaze: op.glaze || 'curved' }; break;
    case 'setWin': if (s.wins[op.id]) Object.assign(s.wins[op.id], op.set); break;
    case 'delWin': delete s.wins[op.id]; break;
    case 'addFurn': s.furn[op.id] = { id: op.id, type: op.type, x: op.x, y: op.y, rot: op.rot || 0 }; break;
    case 'moveFurn': if (s.furn[op.id]) Object.assign(s.furn[op.id], { x: op.x, y: op.y, rot: op.rot ?? s.furn[op.id].rot }); break;
    case 'delFurn': delete s.furn[op.id]; break;
    case 'setFurn': if (s.furn[op.id]) Object.assign(s.furn[op.id], op.set); break;
    case 'setSite': s.site = { ...s.site, ...op.set }; break;
    case 'batch': for (const o of op.ops) applyOp(s, o); break;
  }
  return s;
}

export function cloneState(s) {
  return { shell: s.shell, site: { ...s.site }, walls: structuredClone(s.walls), doors: structuredClone(s.doors), wins: structuredClone(s.wins || {}), furn: structuredClone(s.furn) };
}

export function describeOp(op, names = {}) {
  const n = (id) => names[id] || id;
  switch (op.t) {
    case 'addWall': return op.bulge ? 'Drew a curved wall' : 'Drew a wall';
    case 'moveWall': return 'Moved a wall';
    case 'editWall': return op.label || 'Changed a wall';
    case 'delWall': return 'Removed a wall';
    case 'addDoor': return 'Added a door';
    case 'setDoor': return op.label || (op.set && (op.set.s != null || op.set.wall) ? 'Moved a door' : op.set && op.set.width ? 'Changed a door width' : 'Flipped a door');
    case 'delDoor': return 'Removed a door';
    case 'addWin': return 'Added a window';
    case 'setWin': return op.label || 'Changed a window';
    case 'delWin': return 'Removed a window';
    case 'addFurn': return 'Placed ' + n(op.type);
    case 'moveFurn': return 'Moved ' + n(op.type || 'furniture');
    case 'delFurn': return 'Removed ' + n(op.type || 'furniture');
    case 'setFurn': return op.label || 'Changed who uses ' + n(op.type || 'furniture');
    case 'setSite': return op.label || 'Set north and location';
    case 'batch': return op.label || 'Several changes';
    default: return op.t;
  }
}

// A sample two-bedroom layout, recorded as ops so the timeline can replay it.
export function sampleOps() {
  const W = (id, x1, y1, x2, y2) => ({ t: 'addWall', id, x1, y1, x2, y2 });
  const D = (id, wall, at, width, swing, hinge = 0) => ({ t: 'addDoor', id, wall, at, width, swing, hinge });
  const F = (id, type, x, y, rot) => ({ t: 'addFurn', id, type, x, y, rot });
  return [
    // Test shell turned so its west windows face true east (plan up = true south). Not a real site.
    { t: 'setSite', set: { north: 180 }, label: 'Set north: plan up faces south' },
    W('wA', 24, 0, 24, 52), W('wB', 0, 25, 24, 25),
    W('wC', 34, 0, 34, 20), W('wD', 24, 20, 34, 20),
    D('d1', 'wA', 20, 5, -1), D('d2', 'wA', 27, 5, -1), D('d3', 'wD', 5, 5, 1),
    F('f1', 'bed_queen', 0, 7, 3), F('f2', 'bed_queen', 0, 33, 3),
    F('f3', 'tub', 24, 0, 0), F('f4', 'toilet', 24, 9, 3), F('f5', 'vanity', 24, 14, 3),
    F('f6', 'kitchen_run', 60, 16, 1), F('f7', 'fridge', 59, 32, 1),
    F('f8', 'sofa', 38, 20, 2), F('f9', 'dining4', 40, 38, 0),
  ];
}
