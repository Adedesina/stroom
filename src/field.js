// field.js: the force field round every wall (2026-12-24).
//
// "Furniture should never sit inside the wall" (owner). hold() is the one gate: app.js sends every edit and every preview of one through it, and the
// suggestions use it too (suggest.js). It works out the plan as the edit would leave it and, where a piece of furniture would stand in a wall,
// puts it on the wall's face in the same edit, by ordinary moveFurn steps. So one undo takes everything back, a saved drawing replays exactly
// as it was made (model.js knows nothing of this), and a piece that already stood in a wall stays there, in red, until it is moved.
//   Furniture that is moved: it stops at the face, on the side it came from or was put; several pieces move as one body. No room nearby: refused.
//   Walls that are moved, drawn or changed: the furniture they would cover gives way, unless it is locked. The wall always goes where it was put.
// A piece marked built into the wall (furn.built) is left alone.
import { place } from './catalog.js';
import { applyOp, cloneState, describeOp } from './model.js';
import { solidsNear, solidsOf, suspects } from './analyze.js';
import { standsIn, nearest, between, sideOf, bodiesIn, covered } from './solid.js';
import { centerline, wallT } from './walls.js';

export const NO_ROOM = 'No room for it there: a wall is in the way', IN_WAY = 'A wall is in the way';
const tidy = (v) => { const r = Math.round(v * 1e6) / 1e6; return Math.abs(r - Math.round(r)) < 1e-6 ? Math.round(r) : r; };
const flat = (op, out = []) => { if (op.t === 'batch') op.ops.forEach((o) => flat(o, out)); else out.push(op); return out; };
const mid = (r) => [r.x + r.w / 2, r.y + r.h / 2], boxed = (r) => [r.x, r.y, r.x + r.w, r.y + r.h], half = (r) => Math.hypot(r.w, r.h) / 2;
const at = (f) => { const p = place(f); return { r: p.stands, h: p.def.h }; };
const same = (a, b) => ['x', 'y', 'rot', 'w', 'd', 'h', 'type', 'sym'].every((k) => (a[k] ?? null) === (b[k] ?? null)) && !(a.built && !b.built);

// s0: the plan before. op: the edit, stamped. o.opts(s): what else shapes the walls of a level (analyze.js: through, lifts). o.reach: how far a piece
// may be put from where it was asked for, in cells. o.stay: it may not end up on the other side of a wall. o.names: for the edit's own words.
// o.from: { id: a spot } on whose side of a wall a new piece belongs: where a copy was made from, or where it was pasted.
// o.drag: { p: the pointer, grab: the spot of the furniture it holds, last: { id: { x, y } }, where each piece stands now }.
// Returns { op, s } (the edit with what it needs added, the plan after it), plus shifted: a piece is not where it was asked for, same: nothing moved, or { error }.
export function hold(s0, op, o = {}) {
  const s = applyOp(cloneState(s0), op), ops = flat(op), opts = o.opts || (() => ({})), put = new Map();
  const set = (id, x, y) => { const f = s.furn[id], p = [tidy(x), tidy(y)]; if (Math.abs(f.x - p[0]) < 1e-9 && Math.abs(f.y - p[1]) < 1e-9) return; f.x = p[0]; f.y = p[1]; put.set(id, { t: 'moveFurn', id, type: f.type, x: f.x, y: f.y, rot: f.rot }); };
  const done = (more) => ({ op: put.size ? withMoves(op, put, o.names) : op, s, shifted: false, ...more });
  asOne(s0, s, ops, set);
  const moved = Object.values(s.furn).filter((f) => !s0.furn[f.id] || !same(s0.furn[f.id], f)), changed = wallsChanged(s0, s);
  if (changed) { giveWay(s0, s, opts, changed, moved, set, o.near); return done(); }
  const free = new Set(moved.filter((f) => !f.built).map((f) => f.id)); if (!free.size) return done();

  // what moves as one body: a selection, a copy of several pieces
  const bodies = [], taken = new Set(), body = (ids) => { ids = ids.filter((id) => free.has(id) && !taken.has(id)); ids.forEach((id) => taken.add(id)); if (ids.length) bodies.push(ids); };
  for (const q of ops) if (q.t === 'xform') body(q.furn || []); body(ops.filter((q) => q.t === 'addFurn').map((q) => q.id)); for (const id of free) body([id]);
  // nearby: half as far as what is moved is big, several pieces at most 6 ft (more than 8 of them 3 ft, to keep a drag smooth); or as far as a copy is from where it was made
  const reachOf = (ids) => { const B = ids.map((id) => boxed(at(s.furn[id]).r)), k = [0, 1, 2, 3].map((i) => Math[i < 2 ? 'min' : 'max'](...B.map((b) => b[i]))); return o.reach ?? Math.max(Math.min(Math.hypot(k[2] - k[0], k[3] - k[1]) / 2, ids.length > 8 ? 4.5 : ids.length > 1 ? 12 : Infinity), ...ids.map((id, i) => (o.from?.[id] ? Math.hypot((B[i][0] + B[i][2]) / 2 - o.from[id][0], (B[i][1] + B[i][3]) / 2 - o.from[id][1]) : 0))) + 1.5; };
  const S = solidsNear(s, opts(s), bodies.flatMap((ids) => { const far = reachOf(ids) + 1; return ids.map((id) => { const b = boxed(at(s.furn[id]).r); return [b[0] - far, b[1] - far, b[2] + far, b[3] + far]; }); })), { shell } = s, D = o.drag;
  const indoors = shell.open ? () => true : (r) => r.x > -1e-6 && r.y > -1e-6 && r.x + r.w < shell.w + 1e-6 && r.y + r.h < shell.h + 1e-6;
  let shifted = false;
  for (const ids of bodies) {
    const P = ids.map((id) => at(s.furn[id])), C = P.map((p) => mid(p.r)), clear = () => P.every((p) => !standsIn(S, p.r, p.h)); if (clear()) continue;
    // Which side of a wall each piece belongs on is looked at from somewhere: from where it was asked for, or from where it stands now if it has to stay on
    // that side. It has to when it was turned, resized or nudged, and while it is dragged until both the pointer and the middle of what it drags are through the wall.
    const was = ids.map((id) => { const f = D?.last?.[id] ? { ...s.furn[id], ...D.last[id] } : s0.furn[id]; return f ? mid(at(f).r) : null; }), mean = (L) => [0, 1].map((k) => L.reduce((a, c) => a + c[k], 0) / L.length);
    const spun = ids.some((id) => s0.furn[id] && s0.furn[id].rot !== s.furn[id].rot), through = D?.grab && between(S, D.grab, D.p) && between(S, mean(was), mean(C));
    const seen = (from) => (v) => P.every((p, i) => indoors({ ...p.r, x: p.r.x + v[0], y: p.r.y + v[1] }) && !between(S, from[i] || C[i], [C[i][0] + v[0], C[i][1] + v[1]]));
    const asked = seen(C), home = seen(was), pointer = D && seen(ids.map(() => D.p)), source = o.from && seen(ids.map((id) => o.from[id]));
    const oks = D?.grab ? (through ? (ids.length > 1 ? [pointer, home] : [asked, pointer]) : [home]) : source ? [source, asked] : spun && ids.length > 1 ? [home, asked] : o.stay || spun || ops.some((q) => q.t === 'delFurn' || q.t === 'setFurn' || q.t === 'setFlags') ? [home] : [asked];
    let v = nearest(S, P, oks, reachOf(ids));
    if (!v && D?.last) {      // dragged where it does not fit: it waits where it was
      const L = ids.map((id) => ({ ...s.furn[id], ...(D.last[id] || {}) })), now = L.map(at); if (now.every((p) => !standsIn(S, p.r, p.h))) { ids.forEach((id, i) => set(id, L[i].x, L[i].y)); shifted = true; continue; }
    }
    if (!v) return { op, s, error: NO_ROOM };
    ids.forEach((id) => set(id, s.furn[id].x + v[0], s.furn[id].y + v[1])); shifted = true;
  }
  return done({ shifted, same: shifted && !ops.some((q) => !['moveFurn', 'xform'].includes(q.t)) && moved.every((f) => s0.furn[f.id] && same(s0.furn[f.id], f)) });
}

// the edit with the moves it needs: a piece the edit itself places goes straight to the right spot, every other move is added behind it
function withMoves(op, put, names) {
  const left = new Map(put), aim = (q) => { const m = left.get(q.id); if (!m || !(q.t === 'addFurn' || q.t === 'moveFurn')) return q; left.delete(q.id); return { ...q, x: m.x, y: m.y }; };
  if (op.t !== 'batch') { const q = aim(op); return left.size ? { t: 'batch', ops: [q, ...left.values()], label: describeOp(op, names) } : q; }
  const last = new Map(op.ops.map((q, i) => [q.id, i])), ops = op.ops.map((q, i) => (last.get(q.id) === i ? aim(q) : q));
  return { ...op, ops: [...ops, ...left.values()], label: describeOp(op, names) };
}

// A selection keeps its pieces exactly as far apart as they were. The replay of a move works in whole 6 in squares, which would pull a piece that stands
// off them (on the face of a wall) out of line with the rest, so those are put where the move really takes them.
function asOne(s0, s, ops, set) {
  const n = new Map(); for (const q of ops) for (const id of q.t === 'xform' ? q.furn || [] : [q.id]) n.set(id, (n.get(id) || 0) + 1);
  for (const q of ops) {
    const ids = q.t === 'xform' ? (q.furn || []).filter((id) => s0.furn[id] && s.furn[id]) : [], [a, b, c, d, e, f] = q.m || [], slide = a === 1 && d === 1 && !b && !c; if (!ids.length) continue;
    const walls = !!(q.walls?.length || q.stairs?.length), whole = ids.every((id) => place(s0.furn[id]).whole); if (whole && !(walls && slide && (e % 1 || f % 1))) continue;
    const [dx, dy] = slide && !walls ? [Math.round(e), Math.round(f)] : [e, f];
    for (const id of ids) { if (n.get(id) > 1) continue; const [x, y] = mid(place(s0.furn[id]).draw), R = place(s.furn[id]).draw; set(id, a * x + c * y + dx - R.w / 2, b * x + d * y + dy - R.h / 2); }
  }
}

// the walls an edit draws or changes (their place, thickness, or what is cut through them), or null
function wallsChanged(a, b) {
  if (JSON.stringify([a.walls, a.doors, a.wins]) === JSON.stringify([b.walls, b.doors, b.wins])) return null;
  const out = new Set(), differ = (x, y) => JSON.stringify(x) !== JSON.stringify(y);
  for (const id of new Set([...Object.keys(a.walls), ...Object.keys(b.walls)])) if (differ(a.walls[id], b.walls[id])) out.add(id);
  for (const k of ['doors', 'wins']) for (const id of new Set([...Object.keys(a[k]), ...Object.keys(b[k])])) if (differ(a[k][id], b[k][id])) for (const x of [a[k][id], b[k][id]]) if (x) out.add(x.wall);
  return out;
}

// Furniture gives way to the walls. Each piece goes to the face of the wall that would cover it, on the side its middle was on, and through no other wall.
// Only pieces the edit puts (deeper) into a wall: one that stood in a wall before, and still does, is left as it is, and so is a locked one.
function giveWay(s0, s, opts, changed, moved, set, near) {
  const L = [...changed].map((id) => s.walls[id]).filter(Boolean), went = new Set(moved.map((f) => f.id)); if (!L.length && !went.size) return;
  const lines = L.map((w) => { const P = centerline(w), k = 3 + wallT(w) * 6, X = P.map((p) => p[0]), Y = P.map((p) => p[1]); return [Math.min(...X) - k, Math.min(...Y) - k, Math.max(...X) + k, Math.max(...Y) + k]; });
  const F = Object.values(s.furn).filter((f) => { if (f.built || f.lock) return false; if (went.has(f.id)) return true; const b = boxed(place(f).stands); return lines.some((q) => q[0] < b[2] && q[2] > b[0] && q[1] < b[3] && q[3] > b[1]); }); if (!F.length) return;
  // near: only the walls round a piece are worked out, and only for one that could be in a wall
  const may = near ? suspects(s, opts(s)) : () => true, L1 = F.filter((f) => may(place(f))); if (!L1.length) return;
  const A1 = solidsOf(s, opts(s)), A0 = solidsOf(s0, opts(s0)), round = (r, k) => [r.x - k, r.y - k, r.x + r.w + k, r.y + r.h + k], spot = (A, r, k) => A(near ? [round(r, k)] : null), close = (r) => Math.max(r.w, r.h) / 2 + 2;
  if (near) A1.ready(L1.map((f) => { const { r } = at(f); return round(r, close(r)); }));
  for (const f of L1) {
    const p = at(f), S = spot(A1, p.r, close(p.r)), hit = bodiesIn(S, p.r, p.h); if (!hit.length) continue;
    const f0 = s0.furn[f.id], p0 = f0 && at(f0), S0 = p0 && spot(A0, p0.r, 0); if (p0 && standsIn(S0, p0.r, p0.h) && covered(S, p.r, p.h) <= covered(S0, p0.r, p0.h) + 1e-3) continue;
    const c = mid(p.r), ids = new Set(hit.map((b) => b.id)), sides = [];
    for (const l of S.lines) if (ids.has(l.id)) {
      const w0 = s0.walls[l.id], P0 = w0 && !went.has(f.id) ? centerline(w0) : null, end = (P) => [P[P.length - 1][0] - P[0][0], P[P.length - 1][1] - P[0][1]];
      const v0 = P0 && end(P0), v1 = end(l.P), k = v0 ? v0[0] * v1[0] + v0[1] * v1[1] : 0, side = P0 && Math.abs(k) > 0.5 * Math.hypot(...v0) * Math.hypot(...v1) ? sideOf(P0, c) * Math.sign(k) : sideOf(l.P, c);      // a wall turned right round: looked at as it is now
      if (side) sides.push([l.P, side]);
    }
    const ok = (S) => [(v) => { const q = [c[0] + v[0], c[1] + v[1]]; return sides.every(([P, side]) => sideOf(P, q) === side) && !between(S, c, q, ids); }], far = p.r.w + p.r.h + 2;
    const v = nearest(S, [p], ok(S), close(p.r)) || (([S]) => nearest(S, [p], ok(S), far))([spot(A1, p.r, far)]); if (v) set(f.id, f.x + v[0], f.y + v[1]);      // no room: it stays, and the plan says so in red
  }
}
