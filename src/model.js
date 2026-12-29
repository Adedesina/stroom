import { keepRound } from './profile.js';
import { HOUSE } from './shellwalls.js';
import { settleGrids, changedGrid, gridSay, dropGrid, gridsMoved, placedBy, goneFrom } from './colgrid.js';
import { followGrid } from './gridwalls.js';
import { EXTRA } from './form.js';
import { START as ROOF, mapped as mapRoof } from './roof.js';
import { mapped as mapCase } from './casework.js';
import { RULES } from './rules.js';
import { DEFAULT_SITE } from './sun.js';
import { attachments, carry, centerline, pathLength, GEO_EPS, wallT, peers } from './walls.js';
import { frame, fromAxisDoor } from './openings.js';
import { isSpline, isCurved, isLoop, pieceOf, mapCurve } from './curve.js';
import { place } from './catalog.js';
import { settleRows, ownChange, dropRow, shareSet } from './rows.js';
import { beds, settleBeds } from './groundfollow.js';
import { UNDER } from './terrain.js';
import { pulled } from './street.js';
import { settleHoods } from './hood.js';
import { settleFrame, memberSay, madeMember, changedMember, moveMember, holderAt } from './structure.js';
import { settleLifts, settled, land } from './liftwall.js';
import { made, changed, once, shapeSay, moveShape, wordOf, shapeFoot } from './shapes.js';

// The design graph. State = shell + walls + doors + windows + furniture + stairs + shapes. Every change is an op.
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

// ---------- rounded corners keep their shape (2026-12-19) ----------
// A curve that runs smoothly out of one straight wall and into another is a rounded corner. When one of those walls is
// moved without turning, the corner moves with it, whole: same radius, same middle, still tangent at both ends; the
// other wall grows or shrinks along its own line to meet it. (It used to be stretched between its ends.)
// Only edits made since then ask for this (arcs: 1, put on by stamp), so a saved drawing replays exactly as it was drawn.
// arcs: 2 (later the same day): also where the curve and the wall stop up to a wall's thickness apart, or meet a few degrees off.
// Moving the wall brings the two ends together. A curve's end that meets a wall elsewhere stays level with where it was.
export function stamp(op) {
  // "back to the default" is written as null: undefined is dropped when a drawing is saved, and the change would be lost
  if (op.set) for (const k of Object.keys(op.set)) if (op.set[k] === undefined) op.set[k] = null;
  // cuts: 1 (22 December 2026): a hole cut in a wall goes with its wall. line: 1 (the same day): a wall that is moved out of a line leaves the wall it was in line with where it is (walls.js, carry)
  if (op.t === 'batch') op.ops.forEach(stamp); else if (op.t === 'moveWall' || op.t === 'editWall' || op.t === 'xform') { op.arcs = 2; op.cuts = 1; op.line = 1; }
  return op;
}
const NEARLY = 0.17;      // about 10 degrees: a curve whose end was left to find its own direction
const SMOOTH = 0.05;      // sine of the largest kink that still reads as smooth (about 3 degrees)
const endOf = (w, e) => (e ? [w.x2, w.y2] : [w.x1, w.y1]), setEnd = (w, e, p) => { if (w.x1 === w.x2) p = [w.x1, p[1]]; else if (w.y1 === w.y2) p = [p[0], w.y1]; if (e) { w.x2 = tidy6(p[0]); w.y2 = tidy6(p[1]); } else { w.x1 = tidy6(p[0]); w.y1 = tidy6(p[1]); } };
const crossOf = (a, b) => a[0] * b[1] - a[1] * b[0], dirOf = (w) => { const d = [w.x2 - w.x1, w.y2 - w.y1], l = Math.hypot(d[0], d[1]) || 1; return [d[0] / l, d[1] / l]; };
function corners(s, id, att, arcs, moving = new Set([id])) {
  const w = s.walls[id]; if (!w || isCurved(w)) return [];
  const out = [], wd = dirOf(w);
  for (const a of att) {
    const c = s.walls[a.o], loose = arcs >= 2; let we = a.we;
    if (loose && a.kind === 'body' && c) { const p = endOf(c, a.e), d = [0, 1].map((e) => Math.hypot(endOf(w, e)[0] - p[0], endOf(w, e)[1] - p[1])); we = d[0] < d[1] ? 0 : 1; if (d[we] > wallT(w)) continue; }
    if ((a.kind !== 'end' && !loose) || !isCurved(c) || isLoop(c) || moving.has(c.id)) continue;
    const F = frame(c), at = (e) => F.at(e ? F.L : 0).t; if (Math.abs(crossOf(at(a.e), wd)) > (loose ? NEARLY : SMOOTH)) continue;
    const far = endOf(c, 1 - a.e);
    for (const o of peers(s, w)) {
      if (o.id === c.id || moving.has(o.id) || isCurved(o)) continue;
      const oe = [0, 1].find((e) => Math.hypot(endOf(o, e)[0] - far[0], endOf(o, e)[1] - far[1]) < 1e-3); if (oe == null || Math.abs(crossOf(at(1 - a.e), dirOf(o))) > SMOOTH) continue;
      out.push({ c: c.id, we, p: endOf(c, a.e), far, o: o.id, oe, wd }); break;
    }
  }
  return out;
}
// after the wall has moved: the corners that could go with it (the rest are stretched, as any joined wall is)
function moveCorners(s, id, list) {
  const w = s.walls[id], done = new Set(), nd = dirOf(w);
  for (const k of list) {
    const c = s.walls[k.c], o = s.walls[k.o], u = dirOf(o), den = crossOf(u, nd); if (Math.abs(crossOf(nd, k.wd)) > 1e-6 || Math.abs(den) < 0.05) continue;
    const r = crossOf([w.x1 - k.p[0], w.y1 - k.p[1]], nd) / den; if (Math.abs(r) < 1e-9) continue;
    const v = [u[0] * r, u[1] * r], base = endOf(o, 1 - k.oe), q = [k.far[0] + v[0], k.far[1] + v[1]], L = (k.oe ? 1 : -1) * ((q[0] - base[0]) * u[0] + (q[1] - base[1]) * u[1]);
    const we = endOf(w, 1 - k.we), p = [k.p[0] + v[0], k.p[1] + v[1]]; if (L < 1 || (k.we ? 1 : -1) * ((p[0] - we[0]) * nd[0] + (p[1] - we[1]) * nd[1]) < 1) continue;      // no straight wall left: stretch
    const T = (x, y) => [tidy6(x + v[0]), tidy6(y + v[1])]; [c.x1, c.y1] = T(c.x1, c.y1); [c.x2, c.y2] = T(c.x2, c.y2); mapCurve(c, T); setEnd(o, k.oe, q); setEnd(w, k.we, p); done.add(k.c);
  }
  return done;
}

// Slide a square wall perpendicular to itself; walls joined to it (ends on its ends or its body) stretch with it.
export function slideWall(s, id, to, arcs = false, line = false) {
  const w = s.walls[id]; if (!w) return;
  const att = attachments(s, id), r = wallRange(w);
  const cs = arcs ? corners(s, id, att, arcs) : [], keep = pinOpenings(s, [id, ...att.map((a) => a.o), ...cs.map((c) => c.o)]);
  if (r.v) { w.x1 = w.x2 = to; } else { w.y1 = w.y2 = to; }
  const gone = moveCorners(s, id, cs);
  carry(s, id, att.filter((a) => !gone.has(a.o)), { keepParallel: true, along: arcs, line });
  keep(gone);
  prune(s);
}

// Change any wall (ends, curve, thickness, height, join settings); joined walls follow unless op.carry === false.
export function editWall(s, id, set, follow = true, arcs = false) {
  const w = s.walls[id]; if (!w) return;
  const att = follow ? attachments(s, id) : [];
  const cs = arcs ? corners(s, id, att, arcs) : [], keep = pinOpenings(s, [id, ...att.map((a) => a.o), ...cs.map((c) => c.o)]);
  Object.assign(w, set);
  for (const k of ['kind', 'rail', 'thick', 'glass', 'under', 'made', 'bears', 'look', 'follow', 'past']) if (w[k] == null) delete w[k];
  if (w.height == null) delete w.height;          // no height of its own: it rises to the slab above
  if (w.join && w.join.every((m) => !m || m === 'auto')) delete w.join;
  if (w.via && !w.via.length) delete w.via;
  if (w.via) delete w.bulge; else delete w.tan;
  if (w.tan && !w.tan.some(Boolean)) delete w.tan;
  if (!w.bulge) delete w.bulge;
  const gone = isCurved(w) ? new Set() : moveCorners(s, id, cs);
  carry(s, id, att.filter((a) => !gone.has(a.o)), { along: arcs });
  keep(gone);
  prune(s);
}

// Doors and windows stay where they are in the room when their wall is stretched, turned or curved:
// note each one's middle before the change, then find it again on the changed wall.
// (A wall slid sideways carries its openings with it: the middle is found again square across.)
const hosts = (s) => Object.values(s.stairs || {}).filter((st) => st.host).map((st) => (st.host = { ...st.host }));      // a lift keeps its place on its wall the same way: s is the middle of its door
function pinOpenings(s, ids) {
  const list = [...Object.values(s.doors), ...Object.values(s.wins), ...hosts(s)].filter((o) => ids.includes(o.wall) && o.s != null && s.walls[o.wall]);
  const before = list.filter((o, i) => list.indexOf(o) === i).map((o) => ({ o, p: frame(s.walls[o.wall]).at(o.s + (o.width || 0) / 2).p }));
  // a row in chosen places keeps them in the room the same way (rows.js, at)
  const spots = Object.values(s.rows || {}).filter((r) => r.at && ids.includes(r.wall) && s.walls[r.wall]).map((r) => ({ r, P: r.at.map((m) => frame(s.walls[r.wall]).at(m).p) }));
  return (rode = new Set()) => {      // rode: walls that moved whole, their openings with them
    for (const { r, P } of spots) { const w = s.walls[r.wall]; if (w && !rode.has(r.wall)) { const F = frame(w); r.at = P.map((p) => Math.round(F.along(p) * 1e6) / 1e6); } }
    for (const { o, p } of before) {
      const w = s.walls[o.wall]; if (!w || rode.has(o.wall)) continue;
      const F = frame(w), sc = F.along(p);
      o.s = Math.round((sc - (o.width || 0) / 2) * 1e6) / 1e6;
    }
  };
}

// the make of a stair seen in a mirror: what was on its left is on its right
function turnedOver(B) {
  const swap = (q) => q && { ...q, l: q.r ?? null, r: q.l ?? null }, on = (w) => (w?.on?.pts ? { ...w, on: { ...w.on, pts: w.on.pts.map(([x, y]) => [x, -y]) } } : w), side = swap(B.side), rail = swap(B.rail);
  const cut = (q) => (q?.prof?.pts ? { ...q, prof: { ...q.prof, pts: q.prof.pts.map(([x, y]) => [-x, y]).reverse() } } : q);      // a profile somebody drew
  return { ...B, ...(B.side ? { side: { ...side, l: on(side.l), r: on(side.r) } } : {}), ...(B.rail ? { rail: { ...rail, l: cut(rail.l), r: cut(rail.r) } } : {}), ...(B.light ? { light: swap(B.light) } : {}) };
}

// Move, turn or mirror a set of walls, furniture, stairs and shapes by one affine map m = [a, b, c, d, e, f]
// (x' = a x + c y + e, y' = b x + d y + f). Doors and windows ride on their walls (their distance along the wall is
// kept); a mirror flips which side they open to and which way curves bow. Walls joined to the set but not in it
// stretch to stay joined, and their own openings keep their place in the room.
function xform(s, { walls = [], furn = [], stairs = [], rooms = [], shapes = [], members = [], roofs = [], cases = [], m, arcs = false, line = false }, op = null) {
  const [a, b, c, d, e, f] = m, det = a * d - b * c, T = (x, y) => [tidy6(a * x + c * y + e), tidy6(b * x + d * y + f)];
  for (const id of stairs) {     // a stair: its foot moves, its direction turns, a mirror swaps the side its landing turns to
    const st = s.stairs?.[id]; if (!st) continue;
    [st.x, st.y] = T(st.x, st.y);
    const du = [Math.cos(st.a), Math.sin(st.a)]; st.a = Math.atan2(b * du[0] + d * du[1], a * du[0] + c * du[1]);
    if (det < 0) { st.side = -(st.side ?? 1); if (st.runs) st.runs = st.runs.map((r) => ({ ...r, b: -r.b, d: -r.d, ...(r.c ? { c: -r.c } : {}),
      ...(r.line ? { line: { ...r.line, pts: r.line.pts.map(([x, y]) => [x, -y]) } } : {}), ...(r.wide ? { wide: r.wide.map(({ l, r: q, ...w }) => ({ ...w, l: q, r: l })) } : {}) }));
      if (st.build) st.build = turnedOver(st.build); }   // runs are kept in the stair's own frame: a mirror flips them across it
  }
  for (const id of rooms) { const t = s.rooms?.[id]; if (t) [t.x, t.y] = T(t.x, t.y); }
  for (const id of shapes) { const sh = s.shapes?.[id]; if (sh) s.shapes[id] = once(op || m, id, sh, m, () => moveShape(sh, m)); }
  for (const id of roofs) if (s.roofs?.[id]) Object.assign(s.roofs[id], mapRoof(s.roofs[id], m));
  for (const id of cases) if (s.cases?.[id]) Object.assign(s.cases[id], mapCase(s.cases[id], m));
  const set = new Set(walls.filter((id) => s.walls[id])), going = new Set([...walls, ...members]);
  for (const id of members) for (const S of [s.columns, s.beams]) if (S?.[id]) S[id] = moveMember(S[id], m, (x) => going.has(x));
  gridsMoved(s, members, m);
  // a curve held at both ends by walls that move together goes with them
  if (arcs) { const held = new Map(); for (const id of [...set]) for (const a of attachments(s, id)) if ((a.kind === 'end' || arcs >= 2) && !set.has(a.o) && isCurved(s.walls[a.o])) held.set(a.o, (held.get(a.o) || new Set()).add(a.e)); for (const [id, e] of held) if (e.size === 2) set.add(id); }
  const atts = [...set].map((id) => [id, attachments(s, id).filter((x) => !set.has(x.o))]);
  const cs = new Map(arcs ? atts.map(([id, at]) => [id, corners(s, id, at, arcs, set)]) : []);
  const keep = pinOpenings(s, [...atts.flatMap(([, at]) => at.map((x) => x.o)), ...[...cs.values()].flat().map((c) => c.o)]), rode = new Set();
  for (const id of set) {
    const w = s.walls[id]; [w.x1, w.y1] = T(w.x1, w.y1); [w.x2, w.y2] = T(w.x2, w.y2); mapCurve(w, T);
    if (det < 0 && w.bulge) w.bulge = -w.bulge;
  }
  if (det < 0) for (const o of [...Object.values(s.wins), ...Object.values(s.rows || {}).flatMap((r) => [r, ...Object.values(r.own || {}).map((v) => ({ v, wall: r.wall, fill: v.fill ?? r.fill }))])]) if (set.has(o.wall)) {      // its first face becomes its second
    const T = s.walls[o.wall].thick ?? 4.5, q = o.v || o; if (q.deep != null) q.deep = tidy6(T - q.deep); if (q.side) q.side = -q.side; if (q.outs && o.fill !== 'solid') q.outs = q.outs.map((e) => ({ ...e, d: tidy6(T - e.d) }));
  }
  if (det < 0) for (const o of Object.values(s.doors)) if (set.has(o.wall)) o.swing = -(o.swing ?? 1);
  for (const [id, at] of atts) { const gone = cs.has(id) && s.walls[id] ? moveCorners(s, id, cs.get(id)) : new Set(); for (const g of gone) rode.add(g); const u = s.walls[id] && dirOf(s.walls[id]); carry(s, id, at.filter((a) => !gone.has(a.o)), { along: arcs, line: line && !!u && a === 1 && d === 1 && !b && !c && Math.abs(u[0] * e + u[1] * f) < 1e-6 && Math.hypot(e, f) > 1e-6 }); }
  keep(rode); prune(s);
  for (const id of members) { const b = s.beams?.[id]; if (b && b.role !== 'lintel') s.beams[id] = { ...b, a: restOn(s, id, b.a, b.b.at), b: restOn(s, id, b.b, b.a.at) }; }
  for (const id of furn) {
    const fu = s.furn[id]; if (!fu) continue;
    const P = place({ ...fu, x: Math.round(fu.x), y: Math.round(fu.y) }), [cx, cy] = T(P.cx, P.cy);      // whole cells, as every drawing kept so far was made (field.js puts a piece that stands off them right)
    // which way the piece faces after the map: its front and its own x axis, turned (and maybe mirrored)
    const FR = [[0, 1], [-1, 0], [0, -1], [1, 0]], lin = (v) => [a * v[0] + c * v[1], b * v[0] + d * v[1]];
    const fr = lin(FR[P.rot]); let r = 0, bd = -Infinity; FR.forEach((v, i) => { const dd = v[0] * fr[0] + v[1] * fr[1]; if (dd > bd) { bd = dd; r = i; } });
    fu.rot = r; if (det < 0) { if (fu.flip) delete fu.flip; else fu.flip = true; }
    const Q = place({ ...fu, x: 0, y: 0 });
    if (op?.true) { const D = P.draw, [ux, uy] = T(D.x + D.w / 2, D.y + D.h / 2), n = (v) => Math.round(v * 1e6) / 1e6; fu.x = n(ux - Q.draw.w / 2); fu.y = n(uy - Q.draw.h / 2); continue; }      // its true middle goes where the move says (since 26 December 2026); steps made before that went to the nearest 6 in, and still do when they are replayed
    fu.x = Math.round(cx - Q.fp.x - Q.fp.w / 2); fu.y = Math.round(cy - Q.fp.y - Q.fp.h / 2);
  }
}
// the end of a beam that was moved off what held it takes hold of what it is on now
const restOn = (s, id, e, far) => { if (e.on) return e; const h = holderAt(s, e.at, 0.05, id, far); return h ? { at: h.at, on: h.id } : e; };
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
  for (const r of Object.values(s.rows || {})) if (r.wall === id) dropRow(s, r.id, true);      // one wall, one rule: cut in two, its openings stay as they are
  s.walls[ids[0]] = piece(ids[0], [w.x1, w.y1], p, 0, at);
  s.walls[ids[1]] = piece(ids[1], p, [w.x2, w.y2], at, F.L);
  for (const o of [...Object.values(s.doors), ...Object.values(s.wins), ...hosts(s)]) if (o.wall === id) { if (o.s + (o.width || 0) / 2 < at) o.wall = ids[0]; else { o.wall = ids[1]; o.s = Math.round((o.s - at) * 1e6) / 1e6; } }
  delete s.walls[id];
  for (const g of Object.values(s.groups || {})) { const i = g.indexOf(id); if (i >= 0) g.splice(i, 1, ...ids); }
  for (const sh of Object.values(s.shapes || {})) if (sh.only?.includes(id)) s.shapes[sh.id] = { ...sh, only: sh.only.flatMap((x) => (x === id ? ids : [x])) };      // a cut made for this wall goes through both pieces
}

function prune(s) { for (const o of Object.values(s.walls)) if (pathLength(centerline(o)) <= GEO_EPS) removeWall(s, o.id); }

function removeWall(s, id) {
  delete s.walls[id]; for (const r of Object.values(s.rows || {})) if (r.wall === id) delete s.rows[r.id];
  for (const d of Object.values(s.doors)) if (d.wall === id) delete s.doors[d.id];
  for (const d of Object.values(s.wins)) if (d.wall === id) delete s.wins[d.id];
}

// Rows are worked out again after every edit, inside the same step, so undo, replay and a preview need nothing of their own.
export function applyOp(s, op) { const was = beds(s); applyOne(s, op); if (s.rows) settleRows(s); if (was || beds(s)) settleBeds(s, was); if (s.grids) settleGrids(s); if (s.beams || s.columns) settleFrame(s); if (settled(s)) settleLifts(s); if (s.shapes) settleHoods(s); return s; }
// The cuts made for a wall (shapes with only: [walls]) go with it, as its doors and windows do: along with a wall that moves whole, and kept at their place in the room, on the wall, when it is
// stretched or turned. A step that moves a cut itself (xform) has the last word on it
function pinCuts(s, op) {
  const L = Object.values(s.shapes || {}).filter((sh) => sh.cut && sh.only?.length && sh.only.every((x) => s.walls[x]) && !op.shapes?.includes(sh.id)); if (!L.length) return null;
  const was = L.map((sh) => { const w = s.walls[sh.only[0]], P = shapeFoot(sh).rings.flat(), x = P.map((p) => p[0]), y = P.map((p) => p[1]), c = [(Math.min(...x) + Math.max(...x)) / 2, (Math.min(...y) + Math.max(...y)) / 2], F = frame(w), f = F.at(F.along(c)); return { id: sh.id, w: { ...w }, c, f, d: (c[0] - f.p[0]) * f.n[0] + (c[1] - f.p[1]) * f.n[1] }; });
  return () => { for (const { id, w, c, f, d } of was) {
    const sh = s.shapes[id], v = s.walls[w.id]; if (!sh || !v || ['x1', 'y1', 'x2', 'y2', 'bulge'].every((k) => (w[k] || 0) === (v[k] || 0)) && JSON.stringify(w.via) === JSON.stringify(v.via)) continue; const D = [v.x1 - w.x1, v.y1 - w.y1], whole = Math.hypot(v.x2 - w.x2 - D[0], v.y2 - w.y2 - D[1]) < 1e-6; let m = [1, 0, 0, 1, ...D];
    if (!whole) { const F = frame(v), g = F.at(F.along(c)), C = tidy6(f.t[0] * g.t[0] + f.t[1] * g.t[1]), S = tidy6(f.t[0] * g.t[1] - f.t[1] * g.t[0]), q = [g.p[0] + g.n[0] * d, g.p[1] + g.n[1] * d]; m = [C, S, -S, C, tidy6(q[0] - C * c[0] + S * c[1]), tidy6(q[1] - S * c[0] - C * c[1])]; }
    s.shapes[id] = once(op, id, sh, m, () => moveShape(sh, m));
  } };
}
function applyOne(s, op) {
  const pinned = op.cuts && s.shapes ? pinCuts(s, op) : null; applyOnly(s, op); pinned?.(); return s;
}
function applyOnly(s, op) {
  switch (op.t) {
    case 'setMat': case 'setPiece': break;      // one of the building's materials (materials.js) or a piece kept with it (wallpiece.js), a step here so that undo knows it
    case 'addLevels': for (const o of op.ops || []) applyOp(s, o); break;      // the roofs that went up to the new level (roofup.js)
    case 'setLevel': case 'dropLevel': case 'ownLevel': case 'setName': break;      // dropLevel: a level deleted, kept whole in the step (levels.js levelBack)      // a level's height, slab or name: kept with the building (levels.js), a step here so that undo knows it
    case 'addWall': {
      const w = { id: op.id, x1: op.x1, y1: op.y1, x2: op.x2, y2: op.y2 };
      for (const k of ['bulge', 'via', 'tan', 'thick', 'height', 'join', 'kind', 'rail', 'glass', 'under', 'stands', 'para', 'made', 'bears', 'look', 'follow', 'past']) if (op[k] != null && !(k === 'under' && typeof op[k] === 'object')) w[k] = structuredClone(op[k]);
      s.walls[op.id] = w; break;
    }
    case 'moveWall': slideWall(s, op.id, op.to, op.arcs, op.line); break;
    case 'editWall': editWall(s, op.id, structuredClone(op.set), op.carry !== false, op.arcs); break;
    case 'delWall': removeWall(s, op.id); break;
    case 'addDoor': {
      // plans saved before 17 Dec 2026 store 'at' on a square wall: read it as distance along the wall
      const d = { id: op.id, wall: op.wall, s: op.s, at: op.at, width: op.width, swing: op.swing ?? 1, hinge: op.hinge ?? 0, ...(op.glass ? { glass: true } : {}), ...(op.look ? { look: { ...op.look } } : {}), ...(op.up ? { up: op.up, head: op.head ?? RULES.garageSize.height, ...(op.low > 0 ? { low: op.low } : {}) } : op.head != null ? { head: op.head } : {}), ...(op.make ? { make: structuredClone(op.make) } : {}), ...(op.shape ? { shape: { ...op.shape } } : {}) };
      s.doors[op.id] = fromAxisDoor(s.walls[op.wall], d); if (s.doors[op.id].at === undefined) delete s.doors[op.id].at; break;
    }
    case 'setDoor': if (s.doors[op.id]) { const d = Object.assign(s.doors[op.id], structuredClone(op.set)); for (const k of ['head', 'make', 'low', 'shape']) if (d[k] === null) delete d[k]; } break;
    case 'delDoor': delete s.doors[op.id]; break;
    case 'addWin': s.wins[op.id] = { id: op.id, wall: op.wall, s: op.s, width: op.width, sill: op.sill ?? 30, head: op.head ?? 84, glaze: op.glaze || 'curved', ...(op.shape ? { shape: { ...op.shape } } : {}), ...(op.fill ? { fill: op.fill } : {}), ...(op.door ? { door: { ...op.door } } : {}), ...Object.fromEntries(EXTRA.filter((k) => op[k] != null).map((k) => [k, structuredClone(op[k])])) }; keepRound(s.wins[op.id], {}); break;
    case 'setWin': if (s.wins[op.id]) { ownChange(s, op.id, op.set); Object.assign(s.wins[op.id], structuredClone(op.set)); if (op.set.shape === null) delete s.wins[op.id].shape; if (op.set.door === null) delete s.wins[op.id].door; for (const k of EXTRA) if (op.set[k] === null) delete s.wins[op.id][k]; if (['width', 'sill', 'head', 'shape'].some((k) => k in op.set)) keepRound(s.wins[op.id], op.set); } break;
    case 'delWin': ownChange(s, op.id, null); delete s.wins[op.id]; break;
    // a row (rows.js): openings spread along a wall by one rule
    case 'addRow': (s.rows ||= {})[op.id] = { id: op.id, ...structuredClone(op.row) }; break;
    case 'setRow': if (s.rows?.[op.id]) for (const [id, set] of shareSet(s, op.id, op.set)) { Object.assign(s.rows[id], structuredClone(set)); for (const [k, v] of Object.entries(set)) if (v === null) delete s.rows[id][k]; } break;
    case 'delRow': dropRow(s, op.id, op.keep); break;
    case 'addFurn': { const f = { id: op.id, type: op.type, x: op.x, y: op.y, rot: op.rot || 0 }; for (const k of ['name', 'h', 'flip', 'w', 'd', 'who', 'wake', 'sun', 'sym', 'grown', 'tall', 'plant', 'built', 'look', 'lv', 'z', 'light', 'leg', 'of', 'sw']) if (op[k] != null) f[k] = op[k]; s.furn[op.id] = f; break; }
    case 'moveFurn': if (s.furn[op.id]) Object.assign(s.furn[op.id], { x: op.x, y: op.y, rot: op.rot ?? s.furn[op.id].rot }); for (const r of op.along || []) if (s.furn[op.id] && s.furn[r.id]) Object.assign(s.furn[r.id], { x: op.x + r.dx, y: op.y + r.dy, rot: r.rot }); break;      // along: what stands on it (sits.js)
    case 'delFurn': delete s.furn[op.id]; break;
    case 'setFurn': if (s.furn[op.id]) { Object.assign(s.furn[op.id], op.set); for (const k of ['look', 'lv', 'z', 'light', 'leg', 'of', 'sw']) if (op.set?.[k] === null) delete s.furn[op.id][k]; } break;
    case 'setSite': s.site = { ...s.site, ...op.set }; break;
    case 'addStair': (s.stairs ||= {})[op.id] = { id: op.id, x: op.x, y: op.y, a: op.a, width: op.width, ...(op.tread == null ? {} : { tread: op.tread }), shape: op.shape || 'straight', side: op.side ?? 1, ...(op.turns ? { turns: op.turns } : {}), ...(op.shape === 'runs' ? { runs: structuredClone(op.runs), mat: op.mat || 'concrete', rail: { ...op.rail }, ...(op.body ? { body: op.body } : {}), ...(op.build ? { build: structuredClone(op.build) } : {}), ...(op.over ? { over: true } : {}) } : {}), ...(op.shape === 'escalator' ? { angle: op.angle, run: op.run || 'up' } : {}), ...(op.shape === 'lift' ? { depth: op.depth, door: op.door, to: op.to ?? null, skip: op.skip || [], ...(op.drive ? { drive: op.drive } : {}), ...(op.host ? { host: { ...op.host } } : {}) } : {}) }; break;
    case 'setStair': if (s.stairs?.[op.id]) Object.assign(s.stairs[op.id], structuredClone(op.set)); break;
    case 'delStair': if (s.stairs) delete s.stairs[op.id]; break;
    // a pitched roof (roof.js): a rectangle and the sides it rises from
    case 'addRoof': (s.roofs ||= {})[op.id] = { id: op.id, ...ROOF, ...structuredClone(op.roof) }; break;
    case 'setRoof': if (s.roofs?.[op.id]) { const r = Object.assign(s.roofs[op.id], structuredClone(op.set)); for (const k of ['plate', 'look']) if (r[k] == null) delete r[k]; } break;
    case 'delRoof': if (s.roofs) delete s.roofs[op.id]; break;
    // a run of closets or cabinets (casework.js): the line of its back, and which side it stands on
    case 'addCase': (s.cases ||= {})[op.id] = { id: op.id, side: 1, ...structuredClone(op.run) }; break;
    case 'setCase': if (s.cases?.[op.id]) { const c = Object.assign(s.cases[op.id], structuredClone(op.set)); for (const k of ['unit', 'two', 'fit', 'look']) if (c[k] == null || c[k].length === 0) delete c[k]; } break;
    case 'delCase': if (s.cases) delete s.cases[op.id]; break;
    // what a person says about a room (spaces.js): a tag at a point on its floor. An empty value clears that part.
    case 'setRoom': {
      const t = ((s.rooms ||= {})[op.id] ||= { id: op.id, x: op.x, y: op.y });
      for (const [k, v] of Object.entries(op.set || {})) { if (v == null || v === '' || v === false) delete t[k]; else t[k] = v; }
      if (!t.floor) delete t.turn;
      if (Object.keys(t).every((k) => k === 'id' || k === 'x' || k === 'y')) delete s.rooms[op.id]; break;      // nothing left of what was said
    }
    // a shape (shapes.js). One that cannot exist is not taken, so the last good one stays; commit says why before it comes to this
    case 'addShape': { const sh = once(op, op.id, null, op.shape, () => (op.shape ? made(op.id, op.shape) : null)); if (!shapeSay(sh)) (s.shapes ||= {})[op.id] = sh; break; }
    case 'setShape': { const was = s.shapes?.[op.id]; if (!was) break; const sh = once(op, op.id, was, op.set, () => { const q = changed(was, op.set || {}); return ['street', 'fence'].includes(was.ground?.is) && op.set?.profile && !op.set.ground ? pulled(was, q) : q; }); if (!shapeSay(sh)) s.shapes[op.id] = sh; break; }
    case 'delShape': if (s.shapes?.[op.id]) { delete s.shapes[op.id]; for (const x of Object.values(s.shapes)) if (x.join === op.id) { const { join, ...rest } = x; s.shapes[x.id] = rest; } } break;
    // columns and beams (structure.js): never changed in place. One that cannot exist is not taken
    case 'addMember': { const el = madeMember(op.id, { ...op.el, grid: null }); if (!memberSay(op.kind, el)) (s[op.kind === 'column' ? 'columns' : 'beams'] ||= {})[op.id] = el; break; }
    case 'setMember': { const S = s.columns?.[op.id] ? s.columns : s.beams; if (!S?.[op.id]) break; const el = changedMember(S[op.id], op.set); if (!memberSay(S === s.columns ? 'column' : 'beam', el)) { S[op.id] = el; if (el.grid && (op.set.at || op.set.a || op.set.b || 'turn' in op.set)) placedBy(s, op.id); } break; }
    case 'delMember': goneFrom(s, op.id); if (s.columns) delete s.columns[op.id]; if (s.beams) delete s.beams[op.id]; break;
    // a grid for columns (colgrid.js), never changed in place. Its columns and beams follow in the same step (settleGrids)
    case 'addGrid': { const g = changedGrid({ id: op.id }, op.grid); if (!gridSay(g)) (s.grids ||= {})[op.id] = g; break; }
    case 'setGrid': { const g = s.grids?.[op.id] && changedGrid(s.grids[op.id], op.set); if (g && !gridSay(g)) { const was = s.grids[op.id]; s.grids[op.id] = g; followGrid(s, was, g); } break; }
    case 'delGrid': dropGrid(s, op.id, op.keep); break;
    case 'batch': for (const o of op.ops) applyOne(s, o); break;
    case 'xform': xform(s, op, op); for (const id of op.stairs || []) if (s.stairs?.[id]?.host) land(s, s.stairs[id], (op.walls || []).includes(s.stairs[id].host.wall)); break;
    case 'splitWall': splitWall(s, op); for (const b of Object.values(s.beams || {})) if ([b.a?.on, b.b?.on].includes(op.id)) { const e = (q, far) => (q.on === op.id ? restOn(s, b.id, { at: q.at }, far) : q); s.beams[b.id] = { ...b, a: e(b.a, b.b.at), b: e(b.b, b.a.at) }; } break;
    case 'group': (s.groups ||= {})[op.id] = [...op.ids]; break;
    case 'ungroup': if (s.groups) delete s.groups[op.id]; break;
    case 'setFlags': for (const id of op.ids) { const sh = s.shapes?.[id]; if (sh) { s.shapes[id] = once(op, id, sh, op.set, () => { const n = { ...sh }; for (const [k, v] of Object.entries(op.set)) if (v) n[k] = v; else delete n[k]; return n; }); continue; } const F = s.columns?.[id] ? s.columns : s.beams?.[id] ? s.beams : null; if (F) { const n = { ...F[id] }; for (const [k, v] of Object.entries(op.set)) if (v) n[k] = v; else delete n[k]; F[id] = n; continue; } const e = s.walls[id] || s.doors[id] || s.wins[id] || s.furn[id] || s.stairs?.[id] || s.roofs?.[id] || s.cases?.[id]; if (!e) continue; for (const [k, v] of Object.entries(op.set)) { if (v) e[k] = v; else delete e[k]; } } break;
  }
  return s;
}

// a copy of plain data (numbers, words, lists and objects of them), which is all a drawing holds: ten times quicker than the browser's own copy, and it is made at every move of the pointer
export const copyOf = (v) => { if (typeof v !== 'object' || v === null) return v; if (Array.isArray(v)) return v.map(copyOf); if (Object.getPrototypeOf(v) !== Object.prototype) return structuredClone(v); const o = {}; for (const k in v) o[k] = copyOf(v[k]); return o; };
// The outline of the next floor up. It is worked out, not drawn, so it is kept under a symbol: copies of the state carry it, but it is never written out with the level or compared as part of it
export const ABOVE = Symbol('above');
// The other levels of the house: { levels: [{ st, dz }] }, dz how high that floor lies over this one, in inches. A shell on one of them goes over this one too (carve.js). Kept the same way
export { HOUSE };
export function cloneState(s) {
  return { shell: s.shell, ...(s.clearH ? { clearH: s.clearH } : {}), ...(s.overH ? { overH: s.overH } : {}), ...(s.ups ? { ups: s.ups } : {}), ...(s[ABOVE] ? { [ABOVE]: s[ABOVE] } : {}), ...(s[UNDER] ? { [UNDER]: s[UNDER] } : {}), ...(s[HOUSE] ? { [HOUSE]: s[HOUSE] } : {}), site: { ...s.site }, walls: copyOf(s.walls), doors: copyOf(s.doors), wins: copyOf(s.wins || {}), ...(s.rows ? { rows: copyOf(s.rows) } : {}), furn: copyOf(s.furn), groups: copyOf(s.groups || {}), stairs: copyOf(s.stairs || {}), rooms: copyOf(s.rooms || {}), ...(s.shapes ? { shapes: { ...s.shapes } } : {}), ...(s.columns ? { columns: { ...s.columns } } : {}), ...(s.beams ? { beams: { ...s.beams } } : {}), ...(s.roofs ? { roofs: structuredClone(s.roofs) } : {}), ...(s.cases ? { cases: structuredClone(s.cases) } : {}), ...(s.grids ? { grids: { ...s.grids } } : {}) };      // shapes are never changed in place, so a copy shares them
}

export function describeOp(op, names = {}) {
  const n = (id) => names[id] || id;
  switch (op.t) {
    case 'addWall': return op.via ? `Drew a ${op.x1 === op.x2 && op.y1 === op.y2 ? 'loop' : 'curve'} through ${op.via.length + (op.x1 === op.x2 && op.y1 === op.y2 ? 1 : 2)} points` : op.bulge ? 'Drew a curved wall' : 'Drew a wall';
    case 'moveWall': return op.label || 'Moved a wall';
    case 'editWall': return op.label || 'Changed a wall';
    case 'delWall': return 'Removed a wall';
    case 'addDoor': return op.up ? 'Added a garage door' : 'Added a door';
    case 'setDoor': return op.label || (op.set && (op.set.s != null || op.set.wall) ? 'Moved a door' : op.set && op.set.width ? 'Changed a door width' : 'Flipped a door');
    case 'delDoor': return 'Removed a door';
    case 'addWin': return 'Added a window';
    case 'setWin': return op.label || 'Changed a window';
    case 'delWin': return 'Removed a window';
    case 'addRow': return op.label || 'Drew a row of openings';
    case 'setRow': return op.label || 'Changed a row';
    case 'delRow': return op.keep ? 'Let a row go: its openings stay' : 'Removed a row';
    case 'addFurn': return 'Placed ' + (names[op.sym] || op.name || n(op.type));
    case 'moveFurn': return 'Moved ' + n(op.type || 'furniture');
    case 'delFurn': return 'Removed ' + n(op.type || 'furniture');
    case 'setFurn': return op.label || 'Changed who uses ' + n(op.type || 'furniture');
    case 'setSite': return op.label || 'Set north and location';
    case 'addStair': return op.shape === 'lift' ? 'Drew a lift' : op.shape === 'escalator' ? 'Drew an escalator' : 'Drew a stair';
    case 'setStair': return op.label || 'Changed a stair';
    case 'delStair': return op.lift ? 'Removed a lift' : op.esc ? 'Removed an escalator' : 'Removed a stair';
    case 'addShape': return op.label || (op.shape?.cut ? 'Drew a cut' : `Drew a ${wordOf(op.shape)}`);
    case 'setShape': return op.label || 'Changed a shape';
    case 'delShape': return op.label || 'Removed a shape';
    case 'addMember': return op.label || `Added a ${op.kind === 'column' ? 'column' : op.el?.role === 'joist' ? 'row of joists' : op.el?.role || 'beam'}`;
    case 'setMember': return op.label || 'Changed a column or beam';
    case 'addGrid': return op.label || 'Drew a grid of columns';
    case 'setGrid': return op.label || 'Changed a grid';
    case 'delGrid': return op.keep ? 'Let a grid go: its columns stay' : 'Removed a grid';
    case 'delMember': return op.label || 'Removed a column or beam';
    case 'addRoof': return op.label || 'Put on a pitched roof';
    case 'setRoof': return op.label || 'Changed a roof';
    case 'delRoof': return 'Removed a roof';
    case 'addCase': return op.label || 'Drew a closet';
    case 'setCase': return op.label || 'Changed a closet';
    case 'delCase': return op.label || 'Removed a closet';
    case 'setRoom': return op.label || 'Described a room';
    case 'batch': return op.label || 'Several changes';
    case 'xform': return op.label || 'Moved a selection';
    case 'splitWall': return 'Split a wall';
    case 'group': return 'Grouped a selection';
    case 'ungroup': return 'Ungrouped';
    case 'setFlags': return op.label || 'Changed lock or visibility';
    case 'setLevel': return op.label || 'Changed a level';
    case 'setMat': return op.label || 'Changed a material';
    case 'setPiece': return op.label || 'Changed a kept piece';
    case 'dropLevel': return op.label || 'Deleted a level';
    case 'addLevels': return op.label || 'Added a level';
    case 'ownLevel': return op.label || 'Gave a level its own drawing';
    case 'setName': return op.set ? `Named the drawing ${op.set}` : 'Took the name off the drawing';
    default: return op.t;
  }
}

// A sample two-bedroom layout, recorded as ops so the timeline can replay it.
export function sampleOps() {
  const W = (id, x1, y1, x2, y2) => ({ t: 'addWall', id, x1, y1, x2, y2 });
  const D = (id, wall, at, width, swing, hinge = 0) => ({ t: 'addDoor', id, wall, at, width, swing, hinge });
  const F = (id, type, x, y, rot) => ({ t: 'addFurn', id, type, x, y, rot });
  const S = 0.5, P = 0.375;      // from a wall's line to its face, in cells: the shell is 6 in thick, a wall drawn in it 4.5 in
  return [
    // Test shell turned so its west windows face true east (plan up = true south). Not a real site.
    { t: 'setSite', set: { north: 180 }, label: 'Set north: plan up faces south' },
    W('wA', 24, 0, 24, 52), W('wB', 0, 25, 24, 25),
    W('wC', 35, 0, 35, 20), W('wD', 24, 20, 35, 20),      // the bath is 61.5 in clear between its walls: a 60 in tub fits
    D('d1', 'wA', 20, 5, -1), D('d2', 'wA', 27, 5, -1), D('d3', 'wD', 5, 5, 1),
    F('f1', 'bed_queen', S, 7, 3), F('f2', 'bed_queen', S, 33, 3),
    F('f3', 'tub', 24 + P, S, 0), F('f4', 'toilet', 24 + P, 9, 3), F('f5', 'vanity', 24 + P, 14, 3),
    F('f6', 'kitchen_run', 60 - S, 16, 1), F('f7', 'fridge', 59 - S, 32, 1),
    F('f8', 'sofa', 38, 20, 2), F('f9', 'dining4', 40, 38, 0),
  ];
}
