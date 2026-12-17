import { DEFAULT_SITE } from './sun.js';

// The design graph. State = shell + walls + doors + furniture. Every change is an op.
// Walls are axis-aligned segments on grid lines (cell units, 1 cell = 6 in).

export const TEST_SHELL = {
  name: 'Test shell A (not a real site)',
  w: 64, h: 52,                                   // 32 ft x 26 ft = 832 sf
  windows: [{ side: 'N', a: 6, b: 16 }, { side: 'N', a: 38, b: 48 }, { side: 'N', a: 52, b: 60 }, { side: 'W', a: 32, b: 42 }],
  entry: { side: 'S', at: 50, width: 6 },
  stacks: [{ x: 64, y: 26, label: 'Shared stack' }],
  neighbor: { side: 'E', name: 'Unit 203 (read-only)', wet: { y0: 18, y1: 34 } },
};

export function baseState(shell) {
  return { shell, site: { ...DEFAULT_SITE }, walls: {}, doors: {}, furn: {} };
}

export const rid = (p) => p + Math.random().toString(36).slice(2, 8);

export function wallRange(w) {
  const v = w.x1 === w.x2;
  return v ? { v, c: w.x1, lo: Math.min(w.y1, w.y2), hi: Math.max(w.y1, w.y2) }
           : { v, c: w.y1, lo: Math.min(w.x1, w.x2), hi: Math.max(w.x1, w.x2) };
}

// Slide a wall perpendicular to itself; walls that end on it stretch with it.
export function slideWall(s, id, to) {
  const w = s.walls[id]; if (!w) return;
  const r = wallRange(w);
  for (const o of Object.values(s.walls)) {
    if (o === w) continue;
    const or = wallRange(o);
    if (or.v === r.v) continue;
    if (!(or.c >= r.lo && or.c <= r.hi)) continue;
    for (const e of [1, 2]) {
      const key = r.v ? 'x' + e : 'y' + e;
      if (o[key] === r.c) {
        const oldLo = wallRange(o).lo;
        o[key] = to;
        const shift = wallRange(o).lo - oldLo;
        if (shift) for (const d of Object.values(s.doors)) if (d.wall === o.id) d.at -= shift;
      }
    }
  }
  if (r.v) { w.x1 = w.x2 = to; } else { w.y1 = w.y2 = to; }
  for (const o of Object.values(s.walls)) {
    const or = wallRange(o);
    if (or.hi - or.lo <= 0) removeWall(s, o.id);
  }
}

function removeWall(s, id) {
  delete s.walls[id];
  for (const d of Object.values(s.doors)) if (d.wall === id) delete s.doors[d.id];
}

export function applyOp(s, op) {
  switch (op.t) {
    case 'addWall': s.walls[op.id] = { id: op.id, x1: op.x1, y1: op.y1, x2: op.x2, y2: op.y2 }; break;
    case 'moveWall': slideWall(s, op.id, op.to); break;
    case 'delWall': removeWall(s, op.id); break;
    case 'addDoor': s.doors[op.id] = { id: op.id, wall: op.wall, at: op.at, width: op.width, swing: op.swing ?? 1, hinge: op.hinge ?? 0 }; break;
    case 'setDoor': if (s.doors[op.id]) Object.assign(s.doors[op.id], op.set); break;
    case 'delDoor': delete s.doors[op.id]; break;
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
  return { shell: s.shell, site: { ...s.site }, walls: structuredClone(s.walls), doors: structuredClone(s.doors), furn: structuredClone(s.furn) };
}

export function describeOp(op, names = {}) {
  const n = (id) => names[id] || id;
  switch (op.t) {
    case 'addWall': return 'Drew a wall';
    case 'moveWall': return 'Moved a wall';
    case 'delWall': return 'Removed a wall';
    case 'addDoor': return 'Added a door';
    case 'setDoor': return 'Flipped a door';
    case 'delDoor': return 'Removed a door';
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
