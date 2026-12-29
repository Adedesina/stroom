// edit.js: entity operations for any selection (2026-12-17).
// Every function reads the state and returns { op } (one op, often a batch, so one undo step) or { error } with a
// sentence for the person. Nothing here changes the state; app.js commits the op. The same functions serve the mouse,
// the keyboard and the inspector, so every entity gets the same lifecycle (see docs/editor/RESULTS.md).
import { rid } from './model.js';
import { place } from './catalog.js';
import { isSpline, isCurved, isLoop, knotsOf, splineFrame, pieceOf, offsetCurve, mapCurve } from './curve.js';
import { centerline, peers, dist, wallT, pointAt, closest, attachments, arcInfo, CELL_IN, GEO_EPS, JOIN_EPS, floorOf } from './walls.js';
import { fmtIn } from './units.js';
import { frame, placeOn } from './openings.js';
import { moveShape, shapeFoot, wordOf, hangsOn } from './shapes.js';
import { against } from './roofs.js';
import { loneDormer, beside, mainAt, frontOf } from './dormer.js';
import { memberOf, wordFor, moveMember, isColumn } from './structure.js';
import { footOfMember } from './framing.js';
import { stairPlan } from './stairs.js';
import { isLift } from './lifts.js';
import { mapped as mapCase } from './casework.js';
import { nextTo } from './liftwall.js';
import { freshLegs } from './lighting/lamps.js';

const sub = (a, b) => [a[0] - b[0], a[1] - b[1]], dot = (a, b) => a[0] * b[0] + a[1] * b[1], cross = (a, b) => a[0] * b[1] - a[1] * b[0];
const unit = (v) => { const l = Math.hypot(v[0], v[1]) || 1; return [v[0] / l, v[1] / l]; };
const tidy = (v) => (Math.abs(v - Math.round(v)) < 1e-6 ? Math.round(v) : Math.round(v * 1e6) / 1e6);

export function kindOf(s, id) { return s.walls[id] ? 'wall' : s.doors[id] ? 'door' : s.wins[id] ? 'window' : s.furn[id] ? 'furniture' : s.stairs?.[id] ? 'stair' : s.shapes?.[id] ? 'shape' : s.columns?.[id] ? 'column' : s.beams?.[id] ? 'beam' : s.roofs?.[id] ? 'roof' : s.cases?.[id] ? 'case' : null; }
// the selection sorted by kind (a group counts as its members)
export function parts(s, ids) {
  const out = { walls: [], doors: [], wins: [], furn: [], stairs: [], shapes: [], members: [], roofs: [], cases: [] };
  for (const id of ids) { const k = kindOf(s, id); if (k === 'wall') out.walls.push(id); else if (k === 'door') out.doors.push(id); else if (k === 'window') out.wins.push(id); else if (k === 'furniture') out.furn.push(id); else if (k === 'stair') out.stairs.push(id); else if (k === 'shape') out.shapes.push(id); else if (k === 'column' || k === 'beam') out.members.push(id); else if (k === 'roof') out.roofs.push(id); else if (k === 'case') out.cases.push(id); }
  return out;
}
export function groupOf(s, id) { for (const [gid, ids] of Object.entries(s.groups || {})) if (ids.includes(id)) return gid; return null; }
export function locked(s, id) { const e = s.walls[id] || s.doors[id] || s.wins[id] || s.furn[id] || s.stairs?.[id] || s.shapes?.[id] || memberOf(s, id) || s.roofs?.[id] || s.cases?.[id]; return !!e?.lock; }

// the box around a selection (cells): walls by their paths, furniture by its footprint (by its true size where it stands off the whole 6 in squares), openings by their middle
export const standing = (p) => (p.whole ? p.fp : p.draw);
// the middle a selection turns or mirrors about: on the half squares, so what stands on the squares stays on them; the true middle for furniture that stands off them
const middleOf = (s, ids, b) => (ids.every((id) => s.furn[id]) && ids.some((id) => !place(s.furn[id]).whole) ? [b.cx, b.cy] : [Math.round(b.cx * 2) / 2, Math.round(b.cy * 2) / 2]);
export function bounds(s, ids) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; const at = (p) => { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); };
  for (const id of ids) {
    if (s.walls[id]) centerline(s.walls[id]).forEach(at);
    else if (s.furn[id]) { const R = standing(place(s.furn[id])); at([R.x, R.y]); at([R.x + R.w, R.y + R.h]); }
    else if (s.stairs?.[id]) at([s.stairs[id].x, s.stairs[id].y]);
    else if (s.shapes?.[id]) shapeFoot(s.shapes[id]).rings.forEach((r) => r.forEach(at));
    else if (memberOf(s, id)) footOfMember(s, id).forEach((r) => r.forEach(at));
    else if (s.roofs?.[id]) { const r = s.roofs[id]; at([r.x, r.y]); at([r.x + r.w, r.y + r.d]); }
    else if (s.cases?.[id]) s.cases[id].pts.forEach(at);
    else { const o = s.doors[id] || s.wins[id]; if (o && s.walls[o.wall]) at(frame(s.walls[o.wall]).at(o.s + o.width / 2).p); }
  }
  return x0 === Infinity ? null : { x0, y0, x1, y1, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
}

function refuseLocked(s, ids) { const L = ids.filter((id) => locked(s, id)); return L.length ? { error: `${L.length === 1 ? 'One item is' : L.length + ' items are'} locked. Unlock to change ${L.length === 1 ? 'it' : 'them'}.` } : null; }

// ---------- move, turn, mirror ----------
// Walls and furniture move by the map; doors and windows selected without their wall slide along it by the
// part of the move that runs along the wall (they stay hosted).
// room tags that go along: those whose nearest wall, looking left, right, up and down, is moving on every side
function tagsWithin(s, ids) {
  if (ids.length < 2) return [];
  const set = new Set(ids), paths = Object.values(floorOf(s).walls).map((w) => [w.id, centerline(w)]);
  return Object.values(s.rooms || {}).filter((t) => [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([dx, dy]) => {
    let best = Infinity, hit = null;
    for (const [id, P] of paths) for (let i = 1; i < P.length; i++) {
      const a = P[i - 1], e = sub(P[i], a), den = dx * e[1] - dy * e[0]; if (Math.abs(den) < 1e-12) continue;
      const k = ((a[0] - t.x) * e[1] - (a[1] - t.y) * e[0]) / den, u = ((a[0] - t.x) * dy - (a[1] - t.y) * dx) / den;
      if (k > 0 && k < best && u >= 0 && u <= 1) { best = k; hit = id; }
    }
    return hit && set.has(hit);
  })).map((t) => t.id);
}
export function xformOp(s, ids, m, label) {
  const bad = refuseLocked(s, ids); if (bad) return bad;
  const P = parts(s, [...ids, ...hangsOn(s, ids)]), ops = [];      // with the holes and the pieces that belong to them
  if (P.roofs.length && Math.abs(m[0] * m[1]) > 1e-6) return { error: 'A pitched roof turns by quarter turns only' };
  if (P.walls.length || P.furn.length || P.stairs.length || P.roofs.length || P.cases.length || P.shapes.length || P.members.length) { if (P.members.length === 1 && ids.length === 1 && s.beams?.[P.members[0]]?.role === 'lintel') return { error: 'A lintel stands over its opening. Move the door or window and it goes along' }; const rooms = tagsWithin(s, P.walls); ops.push({ t: 'xform', ...(P.furn.length ? { true: 1 } : {}), walls: P.walls, furn: P.furn, stairs: P.stairs, ...(rooms.length ? { rooms } : {}), ...(P.shapes.length ? { shapes: P.shapes } : {}), ...(P.members.length ? { members: P.members } : {}), ...(P.roofs.length ? { roofs: P.roofs } : {}), ...(P.cases.length ? { cases: P.cases } : {}), m }); }
  const hosted = new Set(P.walls);
  for (const id of [...P.doors, ...P.wins]) {
    const o = s.doors[id] || s.wins[id]; if (hosted.has(o.wall)) continue;
    const w = s.walls[o.wall], F = frame(w), c = F.at(o.s + o.width / 2).p, c2 = [m[0] * c[0] + m[2] * c[1] + m[4], m[1] * c[0] + m[3] * c[1] + m[5]];
    const pl = placeOn(s, o.wall, F.along(c2), o.width, { skip: id, free: true });
    if (!pl) return { error: 'The opening has no room to move there on its wall' };
    ops.push({ t: s.doors[id] ? 'setDoor' : 'setWin', id, set: { s: tidy(pl.s) } });
  }
  if (!ops.length) return { error: 'Nothing to move' };
  return { op: ops.length === 1 && ops[0].t === 'xform' ? { ...ops[0], label } : { t: 'batch', ops, label } };
}
export const moveOp = (s, ids, dx, dy) => xformOp(s, ids, [1, 0, 0, 1, tidy(dx), tidy(dy)], 'Moved ' + what(s, ids));
// A wall on a roof has no direction and no place of its own: a dormer faces the way its slope does, and a parapet follows the edge. Turned by itself it would only be put back
const bound = (s, ids) => (loneDormer(s, ids) ? 'A dormer faces the way its slope does. It turns with the roof it stands on.' : ids.length && ids.every((id) => s.walls[id]?.para != null) ? 'A parapet follows the edge of its roof. It turns with the roof it stands on.' : null);
export function rotateOp(s, ids, deg, about = null) {
  const no = bound(s, ids); if (no) return { error: no };
  const b = about || bounds(s, ids); if (!b) return { error: 'Nothing to turn' };
  // a lift on a wall is square to it: turned, it goes to the other side of the wall
  const up = ids.length === 1 && s.stairs?.[ids[0]]; if (up?.host) { const bad = refuseLocked(s, ids); if (bad) return bad; const d = ((deg % 360) + 360) % 360; return d >= 90 && d <= 270 ? { op: { t: 'setStair', id: up.id, set: { host: { ...up.host, face: -up.host.face } }, label: 'Put a lift on the other side of its wall' } } : { error: 'A lift stands square to its wall. A quarter turn puts it on the other side' }; }
  const [cx, cy] = about || middleOf(s, ids, b), a = (deg * Math.PI) / 180, c = tidy(Math.cos(a)), sn = tidy(Math.sin(a));
  return xformOp(s, ids, [c, sn, -sn, c, tidy(cx - c * cx + sn * cy), tidy(cy - sn * cx - c * cy)], `Turned ${what(s, ids)} ${deg}°`);
}
// mirror left-right ('x': across a vertical line) or top-bottom ('y'), about the selection's middle
export function mirrorOp(s, ids, axis = 'x') {
  const b = bounds(s, ids); if (!b) return { error: 'Nothing to mirror' };
  const P = parts(s, ids);
  // a door alone mirrors in place: it swaps the hinge to the other jamb (the same as flipping its hinge)
  const only = !P.walls.length && !P.furn.length && !P.stairs.length && !P.roofs.length && !P.cases.length && !P.shapes.length && !P.members.length;
  if (only && P.doors.length && P.doors.every((id) => s.doors[id].up && s.doors[id].up !== 'slider')) return { error: 'A garage door is the same either way round' };
  if (only && P.doors.length) return { op: { t: 'batch', ops: P.doors.map((id) => ({ t: 'setDoor', id, set: { hinge: 1 - s.doors[id].hinge } })), label: 'Mirrored a door' } };
  if (only && !P.roofs.length && !P.cases.length) return { error: 'A window is the same either way round' };
  const up = loneDormer(s, ids), q = up && frontOf(up); if (q) { const [a, c] = q.o, [x, y] = q.M.map((v) => v / CELL_IN), r = [2 * a * a - 1, 2 * a * c, 2 * a * c, 2 * c * c - 1]; return xformOp(s, ids, [...r, tidy(x - r[0] * x - r[2] * y), tidy(y - r[1] * x - r[3] * y)], 'Mirrored a dormer'); }      // left for right, as one stands before it
  const [cx, cy] = middleOf(s, ids, b);
  const m = axis === 'x' ? [-1, 0, 0, 1, 2 * cx, 0] : [1, 0, 0, -1, 0, 2 * cy];
  return xformOp(s, ids, m, `Mirrored ${what(s, ids)} ${axis === 'x' ? 'left to right' : 'top to bottom'}`);
}

// A stair of runs turned the other way: it climbs on from the same first step, and what lay to its left lies to its right
export function otherWayOp(s, id) {
  const q = s.stairs?.[id]; if (!q) return { error: 'Nothing to turn' }; const c = tidy(Math.cos(2 * q.a)), n = tidy(Math.sin(2 * q.a)), x = tidy(q.x - c * q.x - n * q.y), y = tidy(q.y - n * q.x + c * q.y);
  const r = q.runs || [], B = q.build || {}, same = (a) => JSON.stringify(a?.l ?? null) === JSON.stringify(a?.r ?? null);
  if (q.shape === 'runs' && r.length === 1 && !r[0].c && !r[0].wide && !(r[0].line?.pts || []).some((p) => Math.abs(p[1]) > 1e-6) && same(B.side) && same(B.rail) && same(q.rail)) return { error: 'This stair goes straight up and is the same on both sides: there is no other way to turn it' };
  const o = xformOp(s, [id], [c, n, n, -c, x, y], 'Turned the stair the other way'); return o;
}

// ---------- duplicate ----------
// Copies walls (with the doors and windows on them), furniture, and openings selected alone (placed in the next free
// spot along their own wall). Returns the op and the new ids, so the copies become the selection.
// Where a copy goes. Four cells away is enough to see and to take hold of. But two houses in one place are one roof cut to pieces by the other: with a roof in it the copy goes clear of the first, eaves and all
export function clearOf(s, ids, dx = 4, dy = 4) {
  const R = ids.map((id) => s.shapes?.[id]).filter((sh) => sh?.slope && !sh.slope.stands); if (!R.length) return { dx, dy }; let x0 = Infinity, x1 = -Infinity; const at = (x) => { x0 = Math.min(x0, x); x1 = Math.max(x1, x); }; for (const sh of R) for (const r of shapeFoot(sh).rings) for (const p of r) at(p[0]); for (const id of ids) if (s.walls[id]) for (const p of centerline(s.walls[id])) at(p[0]); return { dx: Math.ceil(x1 - x0) + dx, dy: 0, say: 'The copy stands beside it, clear of its roof' };
}
// from (here and in pasteOp): where each new piece of furniture comes from, so that beside a wall the copy stays on that side of it (field.js)
// where a copy of a stair, a lift or an escalator goes by itself: beside the first, as wide as that is
function besideStair(st) { const p = stairPlan(st, 120), n = [-Math.sin(st.a), Math.cos(st.a)], d = [p.outline, ...(p.room?.above === false ? [p.room.poly] : [])].flat().map((q) => q[0] * n[0] + q[1] * n[1]), k = Math.max(...d) - Math.min(...d) + (isLift(st) ? 1 : 0); return [n[0] * k, n[1] * k]; }
// on: the wall its copy is on. One whose wall was not copied looks for a wall where it lands
const hostIn = (st, map) => (st.host ? { ...st.host, wall: map[st.host.wall] || '' } : null);
// the same door or window on a wall, at s along it
const twinOf = (o, door, id, wall, s) => (door ? { t: 'addDoor', id, wall, s, width: o.width, swing: o.swing, hinge: o.hinge, glass: o.glass, look: o.look, up: o.up, low: o.low, head: o.head, make: o.make, shape: o.shape } : { t: 'addWin', id, wall, s, width: o.width, ...winLook(o) });
// a copy of one door or window, put where it is dropped: at { wall, s }. Its lintel comes along
export function openingCopyOp(s, id, at, nid) { const door = !!s.doors[id], o = s.doors[id] || s.wins[id], map = { [id]: nid }; return { t: 'batch', ops: [twinOf(o, door, nid, at.wall, at.s), ...memberCopies(liesOver(s, map), 0, 0, map, [])], label: `Copied a ${door ? 'door' : 'window'}` }; }
export function duplicateOp(s, ids, dx = 4, dy = 4) {
  const own = arguments.length > 2; let say = ''; const up = arguments.length < 3 && loneDormer(s, ids); if (up) { const q = beside(s, up); if (q.say) return { error: q.say }; ({ dx, dy } = q); }      // a dormer: beside it on the same slope
  else if (arguments.length < 3) ({ dx, dy, say } = clearOf(s, ids, dx, dy));
  const come = hangsOn(s, ids), P = parts(s, [...ids, ...come]), ops = [], map = {}, out = [], from = {};
  for (const id of P.walls) { const w = s.walls[id], nid = rid('w'); map[id] = nid; if (!come.includes(id)) out.push(nid); const { id: _, lock, hide, ...rest } = structuredClone(w); mapCurve(rest, (x, y) => [tidy(x + dx), tidy(y + dy)]); ops.push({ t: 'addWall', id: nid, ...rest, x1: tidy(w.x1 + dx), y1: tidy(w.y1 + dy), x2: tidy(w.x2 + dx), y2: tidy(w.y2 + dy) }); }
  for (const o of [...Object.values(s.doors), ...Object.values(s.wins)]) if (map[o.wall]) {
    const door = !!s.doors[o.id], nid = rid(door ? 'd' : 'n'); map[o.id] = nid;
    ops.push(twinOf(o, door, nid, map[o.wall], o.s));
  }
  for (const id of [...P.doors, ...P.wins]) {
    const o = s.doors[id] || s.wins[id]; if (map[o.wall]) continue;
    const door = !!s.doors[id], F = frame(s.walls[o.wall]);
    // the next free spot after it, else before it
    let pl = placeOn(s, o.wall, o.s + o.width * 1.5 + 4, o.width, { tol: 0, body: o.fill === 'solid' });
    if (!pl || Math.abs(pl.s - o.s) < o.width - 1e-6) pl = placeOn(s, o.wall, o.s - o.width / 2 - 4, o.width, { tol: 0, body: o.fill === 'solid' });
    if (!pl || Math.abs(pl.s - o.s) < o.width - 1e-6 || pl.s + o.width > F.L) return { error: `No room for another ${door ? 'door' : 'window'} this size on the wall` };
    const nid = rid(door ? 'd' : 'n'); out.push(nid); map[id] = nid;
    ops.push(twinOf(o, door, nid, o.wall, tidy(pl.s)));
  }
  const legs = freshLegs(s, P.furn.map((id) => s.furn[id]));      // lights copied with their switch are a group of their own
  for (const id of P.furn) { const f = legs(s.furn[id]), nid = rid('f'), { draw: R } = place(f); out.push(nid); from[nid] = [R.x + R.w / 2, R.y + R.h / 2]; const { id: _, lock, hide, ...rest } = structuredClone(f); ops.push({ t: 'addFurn', id: nid, ...rest, x: f.x + Math.round(dx), y: f.y + Math.round(dy) }); }
  ops.push(...shapeCopies(P.shapes.map((id) => s.shapes[id]), tidy(dx), tidy(dy), map, out, s, come), ...memberCopies([...P.members.map((id) => ({ kind: isColumn(s, id) ? 'column' : 'beam', el: s.columns?.[id] || s.beams[id] })), ...liesOver(s, map, P.members)], tidy(dx), tidy(dy), map, out)); for (const o of ops) if (o.t === 'addWall' && map[o.stands]) o.stands = map[o.stands];
  for (const id of P.cases) { const nid = rid('cs'); out.push(nid); const { id: _, lock, hide, ...run } = structuredClone(s.cases[id]); ops.push({ t: 'addCase', id: nid, run: { ...run, ...mapCase(run, [1, 0, 0, 1, tidy(dx), tidy(dy)]) } }); }
  // a stair, a lift or an escalator goes beside the first, as wide as it is; with walls it goes where they go
  for (const id of P.stairs) {
    const st = s.stairs[id], put = P.walls.length || own ? [Math.round(dx), Math.round(dy)] : besideStair(st), next = st.host && !P.walls.length && !own && nextTo(s, st, Math.hypot(...put));
    if (st.host && !P.walls.length && !own && !next) return { error: 'No room for another lift beside it on this wall' }; ops.push(...stairCopies([st], put[0], put[1], out, map, next));
  }
  if (!ops.length) return { error: 'Nothing to duplicate' };
  return { op: { t: 'batch', ops, label: 'Duplicated ' + what(s, ids) }, ids: out, say, from };
}
// Copies of stairs. on: the place on a wall that a lift's copy gets. addStair does not carry all that a stair can hold, so the rest is set after it, in the same step
function stairCopies(stairs, dx, dy, out, map = {}, on = null) {
  return stairs.flatMap((q) => { const { id: _, lock, hide, host, ...st } = structuredClone(q), id = rid('st'), to = on || hostIn(q, map); out.push(id); if (to) st.host = { ...to }; st.x = tidy(st.x + dx); st.y = tidy(st.y + dy); if (st.tread == null) delete st.tread; return [{ t: 'addStair', ...st, id }, { t: 'setStair', id, set: st }]; });
}
// Copies of shapes, moved by dx, dy cells. What a shape is joined to, and what a cut reaches, is the copy where that was copied too. Otherwise it
// stays the original, if that is here (s); pasted where it is not, the shape stands by itself and the cut takes what it touches.
// come: the ones that only come along; they are copied, and not picked afterwards
function shapeCopies(shapes, dx, dy, map, out, s, come = []) {
  for (const sh of shapes) { map[sh.id] = rid('sh'); if (!come.includes(sh.id)) out.push(map[sh.id]); }
  return shapes.map((sh) => {
    const { id, lock, hide, ...rest } = structuredClone(moveShape(sh, [1, 0, 0, 1, dx, dy])), to = (x) => map[x] || (!s || kindOf(s, x) || x === 'slab' || x === 'roof' ? x : null);
    if (rest.join) { rest.join = to(rest.join); if (!rest.join) delete rest.join; }
    if (rest.only?.length) { rest.only = rest.only.map(to).filter(Boolean); if (!rest.only.length) delete rest.only; }
    if (rest.slope?.stands) { rest.slope.stands = { ...rest.slope.stands, on: map[rest.slope.stands.on] || rest.slope.stands.on }; rest.slope.on = rest.slope.on.map((x) => map[x] || x); return { t: 'addShape', id: map[id], shape: rest }; }      // a dormer: on the copy of its roof, or on the same one, further along (dormer.js finds the slope that is there)
    // a roof goes with the copies of its walls. Copied without them it stands by itself, or two roofs would follow the same walls
    if (rest.slope?.on) { const on = rest.slope.on.filter((x) => !s || kindOf(s, x) || map[x]); if (on.length && on.every((x) => map[x])) rest.slope.on = on.map((x) => map[x]); else delete rest.slope.on; }
    if (rest.bend?.on) { const on = rest.bend.on.filter((x) => !s || kindOf(s, x) || map[x]); rest.bend = on.length && on.every((x) => map[x]) ? { on: on.map((x) => map[x]) } : {}; }
    // and a side that ran into another roof ends by itself where that one was not copied
    if (rest.slope?.by && !shapes.some((o) => o !== sh && o.slope && against(sh, o))) for (const [k, v] of Object.entries(rest.slope.by)) if (v?.meets) { const { meets, ...q } = v; rest.slope.by[k] = Object.keys(q).length ? { p: null, ...q } : null; }
    return { t: 'addShape', id: map[id], shape: rest };
  });
}
// Copies of columns and beams. What an end followed is the copy of it, where that was copied too; else it takes hold of whatever is under it there (model.js)
function memberCopies(L, dx, dy, map, out) {
  for (const { kind, el } of L) map[el.id] = rid(kind === 'column' ? 'co' : 'be'); return L.flatMap(({ kind, el }) => { const { id, lock, hide, ...rest } = structuredClone(el), m = moveMember(rest, [1, 0, 0, 1, dx, dy]); if (m.role === 'lintel') { if (!map[m.of]) return []; m.of = map[m.of]; } else out.push(map[id]); for (const k of ['a', 'b']) if (m[k]?.on) { if (map[m[k].on]) m[k].on = map[m[k].on]; else delete m[k].on; } return [{ t: 'addMember', kind, id: map[id], el: m }]; }).sort((a, b) => (a.kind === 'column' ? 0 : 1) - (b.kind === 'column' ? 0 : 1));
}
// the lintels of openings that were copied go with them
const liesOver = (s, map, has = []) => Object.values(s.beams || {}).filter((b) => b.role === 'lintel' && map[b.of] && !has.includes(b.id)).map((el) => ({ kind: 'beam', el }));
// what a window or an arch looks like, for a copy of it
export const winLook = (o) => ({ sill: o.sill, head: o.head, glaze: o.glaze, ...(o.shape ? { shape: { ...o.shape } } : {}), ...(o.fill ? { fill: o.fill } : {}), ...(o.door ? { door: { ...o.door } } : {}), ...Object.fromEntries(['deep', 'outs', 'frame', 'side', 'look', 'into'].filter((k) => o[k] != null).map((k) => [k, structuredClone(o[k])])) });
// the clipboard: a self-contained copy of a selection, pasted with its middle at a point
export function copyOf(s, ids) {
  const come = hangsOn(s, ids), P = parts(s, [...ids, ...come]), b = bounds(s, ids); if (!b) return null;
  const walls = P.walls.map((id) => structuredClone(s.walls[id])), wset = new Set(P.walls);
  const opens = [...Object.values(s.doors).map((o) => ({ ...o, door: true })), ...Object.values(s.wins)].filter((o) => wset.has(o.wall)).map((o) => structuredClone(o));
  return { walls, opens, furn: P.furn.map((id) => structuredClone(s.furn[id])), ...(P.stairs.length ? { stairs: P.stairs.map((id) => structuredClone(s.stairs[id])) } : {}), ...(P.shapes.length ? { shapes: P.shapes.map((id) => structuredClone(s.shapes[id])), come } : {}), members: structuredClone([...P.members.map((id) => ({ kind: isColumn(s, id) ? 'column' : 'beam', el: s.columns?.[id] || s.beams[id] })), ...liesOver(s, Object.fromEntries(opens.map((o) => [o.id, 1])), P.members)]), cases: P.cases.map((id) => structuredClone(s.cases[id])), cx: b.cx, cy: b.cy };
}
// s: the floor it is pasted on
export function pasteOp(clip, at, s = null) {
  const dx = Math.round(at[0] - clip.cx), dy = Math.round(at[1] - clip.cy), ops = [], map = {}, out = [], from = {};
  for (const w of clip.walls) { const nid = rid('w'); map[w.id] = nid; if (!clip.come?.includes(w.id)) out.push(nid); const { id, lock, hide, ...rest } = structuredClone(w); mapCurve(rest, (x, y) => [x + dx, y + dy]); ops.push({ t: 'addWall', id: nid, ...rest, x1: w.x1 + dx, y1: w.y1 + dy, x2: w.x2 + dx, y2: w.y2 + dy }); }
  for (const o of clip.opens) { const nid = rid(o.door ? 'd' : 'n'); map[o.id] = nid; ops.push(o.door ? { t: 'addDoor', id: nid, wall: map[o.wall], s: o.s, width: o.width, swing: o.swing, hinge: o.hinge, glass: o.glass, look: o.look, up: o.up, low: o.low, head: o.head, make: o.make, shape: o.shape } : { t: 'addWin', id: nid, wall: map[o.wall], s: o.s, width: o.width, ...winLook(o) }); }
  const legs = s ? freshLegs(s, clip.furn) : (f) => f;
  for (const f of clip.furn) { const nid = rid('f'); out.push(nid); from[nid] = at; const { id, lock, hide, ...rest } = legs(f); ops.push({ t: 'addFurn', id: nid, ...rest, x: f.x + dx, y: f.y + dy }); }
  ops.push(...stairCopies(clip.stairs || [], dx, dy, out, map));
  ops.push(...shapeCopies(clip.shapes || [], dx, dy, map, out, s, clip.come), ...memberCopies(clip.members || [], dx, dy, map, out));
  // a dormer without its roof: on the roof that is where it is put
  for (const o of ops) if (o.t === 'addWall' && map[o.stands]) o.stands = map[o.stands]; for (const o of ops) { const on = o.t === 'addShape' && o.shape.slope?.stands?.on; if (!on || Object.values(map).includes(on)) continue; const q = frontOf(o.shape), id = q && mainAt(s, q.M); if (!id) return { error: 'A dormer stands on the slope of a roof. Point at one, then paste' }; o.shape.slope.stands.on = id; for (const w of ops) if (w.t === 'addWall' && o.shape.slope.on.includes(w.id)) w.stands = id; }
  for (const c of clip.cases || []) { const nid = rid('cs'); out.push(nid); const { id, lock, hide, ...run } = structuredClone(c); ops.push({ t: 'addCase', id: nid, run: { ...run, ...mapCase(run, [1, 0, 0, 1, dx, dy]) } }); }
  return { op: { t: 'batch', ops, label: 'Pasted' }, ids: out, from };
}

// ---------- walls ----------
export function splitOp(s, id, at = null) {
  const w = s.walls[id]; if (!w) return { error: 'Pick a wall to split' };
  if (w.lock) return { error: 'The wall is locked' };
  const F = frame(w); at = at ?? F.L / 2;
  if (at <= 0.5 || at >= F.L - 0.5) return { error: 'Split at least 3 in from either end' };
  const o = [...Object.values(s.doors), ...Object.values(s.wins)].find((o) => o.wall === id && o.s < at - 1e-6 && o.s + o.width > at + 1e-6);
  if (o) return { error: `That point is inside a ${s.doors[o.id] ? 'door' : 'window'}; split beside it` };
  const ids = [rid('w'), rid('w')];
  return { op: { t: 'splitWall', id, at: tidy(at), ids }, ids };
}
// Extend (or trim) each free end of a wall to the nearest wall its own path meets: a straight wall along its line, a
// curved wall along its own circle (same centre, same radius). Hits are exact: line with line, line with circle,
// circle with circle, each kept only where it lies on the other wall's path.
export function extendOp(s, id, mode = 'extend') {
  const w = s.walls[id]; if (!w) return { error: 'Pick a wall' };
  const others = peers(s, w).filter((o) => o.id !== id);
  const free = (p) => !others.some((o) => dist([o.x1, o.y1], p) < JOIN_EPS || dist([o.x2, o.y2], p) < JOIN_EPS || centerlineNear(o, p));
  if (isSpline(w)) return extendCurve(s, w, others, free, mode);
  const hitsPts = [];
  const C = arcInfo(w);
  for (const o of others) hitsPts.push(...(C ? circleHits(C.ctr, C.R, o) : lineHits([w.x1, w.y1], [w.x2, w.y2], o)));
  const set = {};
  if (!C) {
    const a = [w.x1, w.y1], b = [w.x2, w.y2], d = unit(sub(b, a)), L = dist(a, b);
    const hits = hitsPts.map((q) => dot(sub(q, a), d)), to = [null, null];
    for (const e of [0, 1]) {
      const p = e ? b : a; if (!free(p)) continue;
      if (mode === 'extend') to[e] = (e ? hits.filter((t) => t > L + GEO_EPS).sort((x, y) => x - y)[0] : hits.filter((t) => t < -GEO_EPS).sort((x, y) => y - x)[0]) ?? null;
      else { const inside = hits.filter((t) => t > GEO_EPS && t < L - GEO_EPS).sort((x, y) => x - y); to[e] = e ? inside[inside.length - 1] ?? null : inside[0] ?? null; }
    }
    keepShorterTrim(to, 0, L, mode);
    for (const e of [0, 1]) {
      const t = to[e]; if (t == null) continue;
      const q = [tidy(a[0] + d[0] * t), tidy(a[1] + d[1] * t)];
      if (e) { set.x2 = q[0]; set.y2 = q[1]; } else { set.x1 = q[0]; set.y1 = q[1]; }
    }
  } else {
    // a curve: angles measured from its start in the direction it sweeps; the arc runs from 0 to |sweep|
    const sg = Math.sign(C.sweep), SW = Math.abs(C.sweep), TAU = 2 * Math.PI, aEps = GEO_EPS / C.R;
    const at = (q) => ((((Math.atan2(q[1] - C.ctr[1], q[0] - C.ctr[0]) - C.a0) * sg) % TAU) + TAU) % TAU;
    const hits = hitsPts.map(at);
    const to = [null, null];
    for (const e of [0, 1]) {
      const p = e ? [w.x2, w.y2] : [w.x1, w.y1]; if (!free(p)) continue;
      const beyond = hits.filter((h) => h > SW + aEps && h < TAU - aEps);
      if (mode === 'extend') {
        if (e) to[1] = beyond.sort((x, y) => x - y)[0] ?? null;
        else { const h = beyond.sort((x, y) => y - x)[0]; to[0] = h != null ? h - TAU : null; }
      } else {
        const inside = hits.filter((h) => h > aEps && h < SW - aEps).sort((x, y) => x - y);
        if (inside.length) to[e] = e ? inside[inside.length - 1] : inside[0];
      }
    }
    keepShorterTrim(to, 0, SW, mode);
    const s0 = to[0] ?? 0, s1 = to[1] ?? SW;
    if (s1 - s0 >= TAU - 0.05) return { error: 'That would close the curve into a full circle' };
    if (s0 !== 0 || s1 !== SW) {
      const pt = (u) => { const ang = C.a0 + sg * u; return [tidy(C.ctr[0] + Math.cos(ang) * C.R), tidy(C.ctr[1] + Math.sin(ang) * C.R)]; };
      const A0 = pt(s0), A1 = pt(s1), sweep = s1 - s0;
      Object.assign(set, { x1: A0[0], y1: A0[1], x2: A1[0], y2: A1[1], bulge: tidy(Math.sign(w.bulge) * C.R * (1 - Math.cos(sweep / 2))) });
    }
  }
  if (!Object.keys(set).length) return { error: mode === 'extend' ? 'No wall ahead of a free end to extend to' : 'No free end runs past a wall to trim' };
  return { op: { t: 'editWall', id, set, label: (mode === 'extend' ? 'Extended a ' : 'Trimmed a ') + (C ? 'curved wall' : 'wall') } };
}
// The same for a curve through points: it is cut where it crosses, and it runs on straight ahead from its end.
function extendCurve(s, w, others, free, mode) {
  if (isLoop(w)) return { error: 'A closed loop has no free end' };
  const F = splineFrame(w), ends = [0, 1].map((e) => free(e ? [w.x2, w.y2] : [w.x1, w.y1])), label = mode === 'extend' ? 'Extended a curve' : 'Trimmed a curve';
  if (mode === 'trim') {
    const hits = []; for (const o of others) { const Q = centerline(o); for (let i = 1; i < F.P.length; i++) for (let k = 1; k < Q.length; k++) { const u = segHit(F.P[i - 1], F.P[i], Q[k - 1], Q[k]); if (u != null) hits.push(F.S[i - 1] + u * (F.S[i] - F.S[i - 1])); } }
    const inside = hits.filter((h) => h > 0.02 && h < F.L - 0.02).sort((a, b) => a - b), to = [ends[0] ? inside[0] ?? null : null, ends[1] ? inside[inside.length - 1] ?? null : null];
    keepShorterTrim(to, 0, F.L, mode); if (to[0] == null && to[1] == null) return { error: 'No free end runs past a wall to trim' };
    return { op: { t: 'editWall', id: w.id, set: pieceOf(w, to[0] ?? 0, to[1] ?? F.L), label } };
  }
  const K = knotsOf(w).map((q) => [...q]), set = { tan: [F.at(0).t, F.at(F.L).t] }; let any = false;
  for (const e of [0, 1]) {
    if (!ends[e]) continue; const f = F.at(e ? F.L : 0), d = e ? f.t : [-f.t[0], -f.t[1]], far = [f.p[0] + d[0] * 1e4, f.p[1] + d[1] * 1e4]; let best = Infinity;
    for (const o of others) { const Q = centerline(o); for (let k = 1; k < Q.length; k++) { const u = segHit(f.p, far, Q[k - 1], Q[k]); if (u != null && u * 1e4 > GEO_EPS) best = Math.min(best, u * 1e4); } }
    if (!isFinite(best)) continue; any = true; const at = (k) => [tidy(f.p[0] + d[0] * k), tidy(f.p[1] + d[1] * k)];
    if (e) K.push(at(best / 2), at(best)); else K.unshift(at(best), at(best / 2));
  }
  if (!any) return { error: 'No wall ahead of a free end to extend to' };
  const n = K.length - 1; return { op: { t: 'editWall', id: w.id, set: { ...set, x1: K[0][0], y1: K[0][1], via: K.slice(1, n), x2: K[n][0], y2: K[n][1] }, label } };
}
// how far along a-b (0 to 1) it meets c-d, or null
function segHit(a, b, c, d) { const r = sub(b, a), q = sub(d, c), den = cross(r, q); if (Math.abs(den) < 1e-12) return null; const u = cross(sub(c, a), q) / den, v = cross(sub(c, a), r) / den; return u >= -1e-9 && u <= 1 + 1e-9 && v >= -1e-9 && v <= 1 + 1e-9 ? u : null; }
// Trim with both ends free and one crossing between them would cut both ends back to the same point (nothing left):
// trim only the end that runs past it by less, as a drafter trims the short stub.
function keepShorterTrim(to, lo, hi, mode) {
  if (mode !== 'trim' || to[0] == null || to[1] == null || to[1] - to[0] > GEO_EPS) return;
  if (to[0] - lo <= hi - to[1]) to[1] = null; else to[0] = null;
}
// where the infinite line through a and b meets wall o's path (a segment or an arc)
function lineHits(a, b, o) {
  const d = unit(sub(b, a)), C = arcInfo(o), out = [];
  if (isSpline(o)) { const Q = centerline(o); for (let k = 1; k < Q.length; k++) out.push(...lineHits(a, b, { x1: Q[k - 1][0], y1: Q[k - 1][1], x2: Q[k][0], y2: Q[k][1] })); return out; }
  if (!C) {
    const p = [o.x1, o.y1], sg = sub([o.x2, o.y2], p), den = cross(d, sg); if (Math.abs(den) < 1e-12) return out;
    const u = cross(sub(p, a), d) / den; if (u >= -1e-9 && u <= 1 + 1e-9) out.push([p[0] + sg[0] * u, p[1] + sg[1] * u]);
    return out;
  }
  const f = sub(a, C.ctr), B = dot(f, d), c = dot(f, f) - C.R * C.R, disc = B * B - c; if (disc < 0) return out;
  for (const t of [-B - Math.sqrt(disc), -B + Math.sqrt(disc)]) { const q = [a[0] + d[0] * t, a[1] + d[1] * t]; if (onArc(C, q)) out.push(q); }
  return out;
}
// where the circle (ctr, R) meets wall o's path
function circleHits(ctr, R, o) {
  if (isSpline(o)) { const Q = centerline(o), all = []; for (let k = 1; k < Q.length; k++) all.push(...circleHits(ctr, R, { x1: Q[k - 1][0], y1: Q[k - 1][1], x2: Q[k][0], y2: Q[k][1] })); return all; }
  const C = arcInfo(o), out = [];
  if (!C) {
    const a = [o.x1, o.y1], b = [o.x2, o.y2], L = dist(a, b); if (L < 1e-9) return out;
    const d = unit(sub(b, a)), f = sub(a, ctr), B = dot(f, d), c = dot(f, f) - R * R, disc = B * B - c; if (disc < 0) return out;
    for (const t of [-B - Math.sqrt(disc), -B + Math.sqrt(disc)]) if (t >= -1e-9 && t <= L + 1e-9) out.push([a[0] + d[0] * t, a[1] + d[1] * t]);
    return out;
  }
  const v = sub(C.ctr, ctr), D = Math.hypot(v[0], v[1]); if (D < 1e-9 || D > R + C.R || D < Math.abs(R - C.R)) return out;
  const k = (D * D + R * R - C.R * C.R) / (2 * D), h = Math.sqrt(Math.max(0, R * R - k * k)), u = [v[0] / D, v[1] / D], m = [ctr[0] + u[0] * k, ctr[1] + u[1] * k];
  for (const sgn of [-1, 1]) { const q = [m[0] - u[1] * h * sgn, m[1] + u[0] * h * sgn]; if (onArc(C, q)) out.push(q); }
  return out;
}
function onArc(C, q) {
  const sg = Math.sign(C.sweep), u = ((((Math.atan2(q[1] - C.ctr[1], q[0] - C.ctr[0]) - C.a0) * sg) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
  const e = 1e-6; return u <= Math.abs(C.sweep) + e || u >= 2 * Math.PI - e;
}
function centerlineNear(o, p) { const P = centerline(o); for (let k = 1; k < P.length; k++) { const a = P[k - 1], ab = sub(P[k], a), L2 = dot(ab, ab); if (L2 < 1e-12) continue; const t = Math.max(0, Math.min(1, dot(sub(p, a), ab) / L2)); if (dist(p, [a[0] + ab[0] * t, a[1] + ab[1] * t]) < wallT(o) / 2 + JOIN_EPS) return true; } return false; }
// a parallel copy at a distance (cells, + = to the wall's left), straight or concentric for a curve
export function offsetOp(s, id, d) {
  const w = s.walls[id]; if (!w) return { error: 'Pick a wall' };
  if (Math.abs(d) < GEO_EPS) return { error: 'Give a distance' };
  const nid = rid('w'), { id: _, lock, hide, join, ...rest } = structuredClone(w);
  if (isSpline(w)) { const c = offsetCurve(w, d); if (!c) return { error: 'Too far: the curve bends too tightly for a copy there' }; delete rest.tan; return { op: { t: 'addWall', id: nid, ...rest, ...c, label: 'Offset a curve' }, ids: [nid] }; }
  const A = arcInfo(w);
  if (!A) { const n = unit([-(w.y2 - w.y1), w.x2 - w.x1]); return { op: { t: 'addWall', id: nid, ...rest, x1: tidy(w.x1 + n[0] * d), y1: tidy(w.y1 + n[1] * d), x2: tidy(w.x2 + n[0] * d), y2: tidy(w.y2 + n[1] * d), label: 'Offset a wall' }, ids: [nid] }; }
  // a curve: the same centre and sweep, the radius changed (the left side of a curve bowing left is its outside)
  const R2 = A.R - Math.sign(w.bulge) * d; if (R2 <= 0.25) return { error: 'Too far: the copy would pass the curve’s centre' };
  const p = (pt) => { const v = unit(sub(pt, A.ctr)); return [tidy(A.ctr[0] + v[0] * R2), tidy(A.ctr[1] + v[1] * R2)]; };
  const a = p([w.x1, w.y1]), b = p([w.x2, w.y2]);
  return { op: { t: 'addWall', id: nid, ...rest, x1: a[0], y1: a[1], x2: b[0], y2: b[1], bulge: tidy(Math.sign(w.bulge) * R2 * (1 - Math.cos(Math.abs(A.sweep) / 2))), label: 'Offset a curved wall' }, ids: [nid] };
}
// a new thickness, keeping the centre line, the left face or the right face where it is (straight walls)
export function thickOp(s, id, inches, keep = 'center') {
  const w = s.walls[id]; if (!w) return { error: 'Pick a wall' };
  const min = w.kind === 'glass' ? 0.25 : 1, t = Math.max(min, Math.min(60, inches)), set = { thick: t };
  if (keep !== 'center' && !isCurved(w)) {
    const dT = (t - (w.thick ?? 4.5)) / CELL_IN / 2, n = unit([-(w.y2 - w.y1), w.x2 - w.x1]), k = keep === 'left' ? -dT : dT;
    Object.assign(set, { x1: tidy(w.x1 + n[0] * k), y1: tidy(w.y1 + n[1] * k), x2: tidy(w.x2 + n[0] * k), y2: tidy(w.y2 + n[1] * k) });
  }
  return { op: { t: 'editWall', id, set, label: `Wall thickness ${t} in${keep !== 'center' ? ', ' + keep + ' face kept' : ''}` } };
}
// ---------- a door set back from the face of its wall ----------
// A door that swings in, and a garage door, stand at the inside of their wall. So a door set deeper is a wall made thicker: its outside face stays where it is and it grows into the house, and every other
// door in that wall goes back with it. out: which face of the wall is outdoors (1 the left one, -1 the right one).
// { inches: how far back it stands now, most } or null: a wall with no outdoors, a curved one, or a door that slides, folds or goes into its wall
const LEAF_IN = 2, WALL_MOST = 60;
export function setInOf(s, id, out) {
  const d = s.doors[id], w = d && s.walls[d.wall]; if (!w || !out || w.kind || isCurved(w) || w.stands || w.para != null || (!d.up && d.make?.opens && d.make.opens !== 'swing')) return null;
  const leaf = d.up ? 0 : LEAF_IN, inward = (d.swing >= 0 ? 1 : -1) !== out; return { inches: inward ? Math.max(0, (w.thick ?? 4.5) - leaf) : 0, most: WALL_MOST - leaf, leaf, inward };
}
export function setInOp(s, id, inches, out) {
  const q = setInOf(s, id, out); if (!q) return { error: 'This door cannot be set back: its wall is curved, or neither side of it is outdoors' }; const d = s.doors[id], w = s.walls[d.wall]; if (w.lock) return { error: 'Its wall is locked' };
  if (!(inches >= 0 && inches <= q.most)) return { error: `Type how far back it stands, up to ${fmtIn(q.most)}` };
  const t = Math.max(4.5, Math.round((inches + q.leaf) * 8) / 8), label = `Door set in ${fmtIn(t - q.leaf)}`, wall = { ...thickOp(s, w.id, t, out > 0 ? 'left' : 'right').op, label };
  return { op: q.inward ? wall : { t: 'batch', ops: [wall, { t: 'setDoor', id, set: { swing: -out } }], label }, inches: t - q.leaf };
}
// an exact length (inches) and/or angle (degrees anticlockwise from east), the start kept
export function lengthAngleOp(s, id, { inches = null, angle = null }) {
  const w = s.walls[id]; if (!w) return { error: 'Pick a wall' };
  if (isCurved(w)) return { error: 'Set the length of a straight wall; curve it after' };
  const a = [w.x1, w.y1], v = sub([w.x2, w.y2], a), L = inches != null ? inches / CELL_IN : Math.hypot(v[0], v[1]);
  if (L < 0.5) return { error: 'A wall needs to be at least 3 in long' };
  const ang = angle != null ? (-angle * Math.PI) / 180 : Math.atan2(v[1], v[0]);
  return { op: { t: 'editWall', id, set: { x2: tidy(a[0] + Math.cos(ang) * L), y2: tidy(a[1] + Math.sin(ang) * L) }, label: 'Set a wall’s length and angle' } };
}

// A wall made longer or shorter by its number. What stands across its far end goes along whole, as when it is dragged: a square room stays square. (Moving only the corner turned the
// next wall aslant.) The end that is free moves; with both free or both held, the one to the right, or below
export function stretchOp(s, id, inches) {
  const w = s.walls[id]; if (!w) return { error: 'Pick a wall' }; if (isCurved(w)) return { error: 'Set the length of a straight wall; curve it after' };
  const E = [[w.x1, w.y1], [w.x2, w.y2]], L0 = dist(...E), L = inches / CELL_IN; if (!(L >= 0.5)) return { error: 'A wall needs to be at least 3 in long' };
  const at = (e) => peers(s, w).filter((o) => o.id !== id && (() => { const c = closest(centerline(o), E[e]); return c.d <= wallT(o) / 2 + JOIN_EPS; })()), T = [at(0), at(1)], d = sub(E[1], E[0]), on = Math.abs(d[0]) > 1e-6 ? d[0] > 0 : d[1] > 0;
  const e = !T[0].length !== !T[1].length ? (T[0].length ? 1 : 0) : on ? 1 : 0, u = [((E[e][0] - E[1 - e][0]) / L0), (E[e][1] - E[1 - e][1]) / L0], by = L - L0, label = `Wall ${Math.round(inches * 8) / 8} in long`;
  // a wall that meets this one part of the way along has to stay on it
  const last = Math.max(0, ...attachments(s, id).filter((a) => a.kind === 'body').map((a) => dist(pointAt(centerline(w), a.u), E[1 - e]))); if (last > L - 0.25) return { error: `Another wall meets it ${fmtIn(Math.round(last * CELL_IN * 8) / 8)} along. It cannot end before that` };
  const across = T[e].filter((o) => { if (isCurved(o)) return false; const v = [o.x2 - o.x1, o.y2 - o.y1]; return Math.abs(v[0] * u[1] - v[1] * u[0]) > 0.02 * Math.hypot(...v); }), stuck = across.find((o) => locked(s, o.id)); if (stuck) return { error: 'The wall at its end is locked. Pick that one and press L to unlock it' };
  const x = tidy(u[0] * by), y = tidy(u[1] * by);
  if (across.length === 1 && T[e].length === 1) { const o = across[0], v = Math.abs(o.x1 - o.x2) < 1e-6, h = Math.abs(o.y1 - o.y2) < 1e-6; if ((v && Math.abs(u[1]) < 1e-9) || (h && Math.abs(u[0]) < 1e-9)) return { op: { t: 'moveWall', id: o.id, to: tidy(v ? o.x1 + x : o.y1 + y), label } }; }
  if (across.length) { const r = moveOp(s, across.map((o) => o.id), x, y); if (r.op) return { op: { ...r.op, label } }; }
  const q = [tidy(E[e][0] + x), tidy(E[e][1] + y)]; return { op: { t: 'editWall', id, set: e ? { x2: q[0], y2: q[1] } : { x1: q[0], y1: q[1] }, label } };
}

// ---------- furniture ----------
// push a piece back against the nearest straight wall face, turned to face away from it
export function alignToWallOp(s, A, id) {
  const f = s.furn[id]; if (!f) return { error: 'Pick a piece of furniture' };
  const P = place(f), c = [P.cx, P.cy];
  let best = null;
  for (const w of Object.values(floorOf(s).walls)) {
    if (isCurved(w)) continue;
    const a = [w.x1, w.y1], ab = sub([w.x2, w.y2], a), L2 = dot(ab, ab); if (L2 < 1e-9) continue;
    const t = Math.max(0, Math.min(1, dot(sub(c, a), ab) / L2)), q = [a[0] + ab[0] * t, a[1] + ab[1] * t], d = dist(c, q);
    const dir = unit(ab); if (Math.abs(dir[0]) > 1e-6 && Math.abs(dir[1]) > 1e-6) continue;    // furniture turns in quarter turns: square walls only
    if (!best || d < best.d) best = { w, q, d, dir };
  }
  if (!best) return { error: 'No square wall near enough to back onto' };
  const side = Math.sign(cross(best.dir, sub(c, best.q))) || 1, n = [-best.dir[1] * side, best.dir[0] * side];   // from the wall into the room
  const rot = [[0, 1], [-1, 0], [0, -1], [1, 0]].findIndex((v) => Math.abs(v[0] - n[0]) < 1e-6 && Math.abs(v[1] - n[1]) < 1e-6);
  // its back goes exactly on the wall's face; along the wall it stays where it is
  const q = place({ ...f, rot, x: 0, y: 0 }), { w: W, h: H } = q.draw, k = wallT(best.w) / 2, M = P.whole ? c : [P.draw.x + P.draw.w / 2, P.draw.y + P.draw.h / 2], on = (v, half) => tidy(P.whole ? Math.round(v - half) : v - half);
  const x = Math.abs(n[0]) > 0.5 ? tidy(n[0] > 0 ? best.q[0] + k : best.q[0] - k - W) : on(M[0], (P.whole ? q.fp.w : W) / 2), y = Math.abs(n[0]) > 0.5 ? on(M[1], (P.whole ? q.fp.h : H) / 2) : tidy(n[1] > 0 ? best.q[1] + k : best.q[1] - k - H);
  return { op: { t: 'moveFurn', id, type: f.type, x, y, rot, label: 'Backed onto the wall' } };
}

export function what(s, ids) {
  if (ids.length === 1) { const k = kindOf(s, ids[0]); return k === 'furniture' ? 'a piece' : k === 'shape' ? 'a ' + wordOf(s.shapes[ids[0]]) : k === 'column' || k === 'beam' ? 'a ' + wordFor(s, ids[0]) : k ? 'a ' + k : 'an item'; }
  return `${ids.length} items`;
}
