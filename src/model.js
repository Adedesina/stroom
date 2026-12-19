import { DEFAULT_SITE } from './sun.js';
import { attachments, carry, centerline, pathLength, GEO_EPS } from './walls.js';
import { frame, fromAxisDoor } from './openings.js';
import { isSpline, pieceOf, mapCurve } from './curve.js';
import { place } from './catalog.js';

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
  return { shell, site: { ...DEFAULT_SITE, ...(shell.open ? { north: 0 } : {}) }, walls: {}, doors: {}, wins: {}, furn: {}, groups: {}, stairs: {}, rooms: {} };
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
  if (w.height == null) delete w.height;          // no height of its own: it rises to the slab above
  if (w.join && w.join.every((m) => !m || m === 'auto')) delete w.join;
  if (w.via && !w.via.length) delete w.via;
  if (w.via) delete w.bulge; else delete w.tan;
  if (w.tan && !w.tan.some(Boolean)) delete w.tan;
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

// Move, turn or mirror a set of walls and furniture by one affine map m = [a, b, c, d, e, f]
// (x' = a x + c y + e, y' = b x + d y + f). Doors and windows ride on their walls (their distance along the wall is
// kept); a mirror flips which side they open to and which way curves bow. Walls joined to the set but not in it
// stretch to stay joined, and their own openings keep their place in the room.
function xform(s, { walls = [], furn = [], stairs = [], rooms = [], m }) {
  const [a, b, c, d, e, f] = m, det = a * d - b * c, T = (x, y) => [tidy6(a * x + c * y + e), tidy6(b * x + d * y + f)];
  for (const id of stairs) {     // a stair: its foot moves, its direction turns, a mirror swaps the side its landing turns to
    const st = s.stairs?.[id]; if (!st) continue;
    [st.x, st.y] = T(st.x, st.y);
    const du = [Math.cos(st.a), Math.sin(st.a)]; st.a = Math.atan2(b * du[0] + d * du[1], a * du[0] + c * du[1]);
    if (det < 0) st.side = -(st.side ?? 1);
  }
  for (const id of rooms) { const t = s.rooms?.[id]; if (t) [t.x, t.y] = T(t.x, t.y); }
  const set = new Set(walls.filter((id) => s.walls[id]));
  const atts = [...set].map((id) => [id, attachments(s, id).filter((x) => !set.has(x.o))]);
  const keep = pinOpenings(s, atts.flatMap(([, at]) => at.map((x) => x.o)));
  for (const id of set) {
    const w = s.walls[id]; [w.x1, w.y1] = T(w.x1, w.y1); [w.x2, w.y2] = T(w.x2, w.y2); mapCurve(w, T);
    if (det < 0 && w.bulge) w.bulge = -w.bulge;
  }
  if (det < 0) for (const o of Object.values(s.doors)) if (set.has(o.wall)) o.swing = -(o.swing ?? 1);
  for (const [id, at] of atts) carry(s, id, at);
  keep(); prune(s);
  for (const id of furn) {
    const fu = s.furn[id]; if (!fu) continue;
    const P = place(fu), [cx, cy] = T(P.cx, P.cy);
    // which way the piece faces after the map: its front and its own x axis, turned (and maybe mirrored)
    const FR = [[0, 1], [-1, 0], [0, -1], [1, 0]], lin = (v) => [a * v[0] + c * v[1], b * v[0] + d * v[1]];
    const fr = lin(FR[P.rot]); let r = 0, bd = -Infinity; FR.forEach((v, i) => { const dd = v[0] * fr[0] + v[1] * fr[1]; if (dd > bd) { bd = dd; r = i; } });
    fu.rot = r; if (det < 0) { if (fu.flip) delete fu.flip; else fu.flip = true; }
    const Q = place({ ...fu, x: 0, y: 0 });
    fu.x = Math.round(cx - Q.fp.x - Q.fp.w / 2); fu.y = Math.round(cy - Q.fp.y - Q.fp.h / 2);
  }
}
const tidy6 = (v) => (Math.abs(v - Math.round(v)) < 1e-6 ? Math.round(v) : Math.round(v * 1e6) / 1e6);
// Split a wall at distance 'at' along it into two walls (ids[0] from the start, ids[1] to the end), both keeping its
// thickness, height, kind and curve; doors and windows go to the piece they sit on (edit.js refuses a split through one).
function splitWall(s, { id, at, ids }) {
  const w = s.walls[id]; if (!w) return;
  const F = frame(w); if (at <= GEO_EPS || at >= F.L - GEO_EPS) return;
  const p = F.at(at).p.map(tidy6), base = { ...structuredClone(w) }; delete base.join;
  const piece = (nid, a, b, s0, s1) => {
    const nw = { ...structuredClone(base), id: nid, x1: a[0], y1: a[1], x2: b[0], y2: b[1] };
    if (isSpline(w)) Object.assign(nw, pieceOf(w, s0, s1), { x1: a[0], y1: a[1], x2: b[0], y2: b[1] });
    else if (F.arc) { const D = (s1 - s0) / F.arc.R; nw.bulge = Math.sign(w.bulge) * F.arc.R * (1 - Math.cos(D / 2)); } else delete nw.bulge;
    if (w.join) nw.join = [s0 === 0 ? w.join[0] : 'auto', s1 === F.L ? w.join[1] : 'auto'];
    return nw;
  };
  s.walls[ids[0]] = piece(ids[0], [w.x1, w.y1], p, 0, at);
  s.walls[ids[1]] = piece(ids[1], p, [w.x2, w.y2], at, F.L);
  for (const o of [...Object.values(s.doors), ...Object.values(s.wins)]) if (o.wall === id) { if (o.s + o.width / 2 < at) o.wall = ids[0]; else { o.wall = ids[1]; o.s = Math.round((o.s - at) * 1e6) / 1e6; } }
  delete s.walls[id];
  for (const g of Object.values(s.groups || {})) { const i = g.indexOf(id); if (i >= 0) g.splice(i, 1, ...ids); }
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
      for (const k of ['bulge', 'via', 'tan', 'thick', 'height', 'join', 'kind', 'glass']) if (op[k] != null) w[k] = structuredClone(op[k]);
      s.walls[op.id] = w; break;
    }
    case 'moveWall': slideWall(s, op.id, op.to); break;
    case 'editWall': editWall(s, op.id, structuredClone(op.set), op.carry !== false); break;
    case 'delWall': removeWall(s, op.id); break;
    case 'addDoor': {
      // plans saved before 17 Dec 2026 store 'at' on a square wall: read it as distance along the wall
      const d = { id: op.id, wall: op.wall, s: op.s, at: op.at, width: op.width, swing: op.swing ?? 1, hinge: op.hinge ?? 0, ...(op.glass ? { glass: true } : {}) };
      s.doors[op.id] = fromAxisDoor(s.walls[op.wall], d); if (s.doors[op.id].at === undefined) delete s.doors[op.id].at; break;
    }
    case 'setDoor': if (s.doors[op.id]) Object.assign(s.doors[op.id], op.set); break;
    case 'delDoor': delete s.doors[op.id]; break;
    case 'addWin': s.wins[op.id] = { id: op.id, wall: op.wall, s: op.s, width: op.width, sill: op.sill ?? 30, head: op.head ?? 84, glaze: op.glaze || 'curved' }; break;
    case 'setWin': if (s.wins[op.id]) Object.assign(s.wins[op.id], op.set); break;
    case 'delWin': delete s.wins[op.id]; break;
    case 'addFurn': { const f = { id: op.id, type: op.type, x: op.x, y: op.y, rot: op.rot || 0 }; for (const k of ['name', 'h', 'flip', 'w', 'd', 'who', 'wake', 'sun']) if (op[k] != null) f[k] = op[k]; s.furn[op.id] = f; break; }
    case 'moveFurn': if (s.furn[op.id]) Object.assign(s.furn[op.id], { x: op.x, y: op.y, rot: op.rot ?? s.furn[op.id].rot }); break;
    case 'delFurn': delete s.furn[op.id]; break;
    case 'setFurn': if (s.furn[op.id]) Object.assign(s.furn[op.id], op.set); break;
    case 'setSite': s.site = { ...s.site, ...op.set }; break;
    case 'addStair': (s.stairs ||= {})[op.id] = { id: op.id, x: op.x, y: op.y, a: op.a, width: op.width, tread: op.tread, shape: op.shape || 'straight', side: op.side ?? 1, ...(op.shape === 'lift' ? { depth: op.depth, door: op.door, to: op.to ?? null, skip: op.skip || [] } : {}) }; break;
    case 'setStair': if (s.stairs?.[op.id]) Object.assign(s.stairs[op.id], op.set); break;
    case 'delStair': if (s.stairs) delete s.stairs[op.id]; break;
    // what a person says about a room (spaces.js): a tag at a point on its floor. An empty value clears that part.
    case 'setRoom': {
      const t = ((s.rooms ||= {})[op.id] ||= { id: op.id, x: op.x, y: op.y });
      for (const [k, v] of Object.entries(op.set || {})) { if (v == null || v === '' || v === false) delete t[k]; else t[k] = v; }
      if (!t.name && !t.use && !t.open) delete s.rooms[op.id]; break;
    }
    case 'batch': for (const o of op.ops) applyOp(s, o); break;
    case 'xform': xform(s, op); break;
    case 'splitWall': splitWall(s, op); break;
    case 'group': (s.groups ||= {})[op.id] = [...op.ids]; break;
    case 'ungroup': if (s.groups) delete s.groups[op.id]; break;
    case 'setFlags': for (const id of op.ids) { const e = s.walls[id] || s.doors[id] || s.wins[id] || s.furn[id] || s.stairs?.[id]; if (!e) continue; for (const [k, v] of Object.entries(op.set)) { if (v) e[k] = v; else delete e[k]; } } break;
  }
  return s;
}

export function cloneState(s) {
  return { shell: s.shell, ...(s.clearH ? { clearH: s.clearH } : {}), site: { ...s.site }, walls: structuredClone(s.walls), doors: structuredClone(s.doors), wins: structuredClone(s.wins || {}), furn: structuredClone(s.furn), groups: structuredClone(s.groups || {}), stairs: structuredClone(s.stairs || {}), rooms: structuredClone(s.rooms || {}) };
}

export function describeOp(op, names = {}) {
  const n = (id) => names[id] || id;
  switch (op.t) {
    case 'addWall': return op.via ? `Drew a ${op.x1 === op.x2 && op.y1 === op.y2 ? 'loop' : 'curve'} through ${op.via.length + (op.x1 === op.x2 && op.y1 === op.y2 ? 1 : 2)} points` : op.bulge ? 'Drew a curved wall' : 'Drew a wall';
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
    case 'addStair': return op.shape === 'lift' ? 'Drew a lift' : 'Drew a stair';
    case 'setStair': return op.label || 'Changed a stair';
    case 'delStair': return op.lift ? 'Removed a lift' : 'Removed a stair';
    case 'setRoom': return op.label || 'Described a room';
    case 'batch': return op.label || 'Several changes';
    case 'xform': return op.label || 'Moved a selection';
    case 'splitWall': return 'Split a wall';
    case 'group': return 'Grouped a selection';
    case 'ungroup': return 'Ungrouped';
    case 'setFlags': return op.label || 'Changed lock or visibility';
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
