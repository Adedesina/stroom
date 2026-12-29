// roofup.js: a level goes on top of a house that has a roof (2026-12-29). The roof goes up with it, in the same step: left where it was it would stand inside the new storey. It rests on the copies of its walls, and what
// belongs to it comes along: its dormers with their windows, its parapets, the skylights cut in it, what is joined to it. A roof over a part that the new level does not cover (a porch, a carport) stays where it is.
import { frameOf, flat, inSpace, hangsOn, shapeFoot, bentRoof } from './shapes.js';
import { intersect, union, ringArea, floorOf, CELL_IN } from './walls.js';
import { topOf } from './follow.js';
import { withDormers } from './dormer.js';
import { withParapets } from './parapet.js';
import { applyOp, cloneState, rid } from './model.js';

const size = (R) => Math.abs(R.reduce((a, r) => a + ringArea(r), 0)), round = (r) => (ringArea(r) < 0 ? [...r].reverse() : r), tidy = (x) => Math.round(x * 1e5) / 1e5 + 0;
const restsOn = (sh) => sh.slope?.on || sh.bend?.on || null;
// s: the level that was the top one. t: the new level with its walls, map: { wall: its copy }, fp: what it covers (cells). { down: the steps that take the roofs off the old level, up: those that put them on the new one,
// n: how many go, stay: how many are left } or null when nothing goes
export function roofUp(s, t, map, fp) {
  const over = union(fp.filter((r) => r.length > 2).map(round)), under = (R) => { const a = size(R); return a > 0 && over.length > 0 && size(intersect(R, over)) > a / 2; }, top = s.clearH ?? 96, m = { ...map };
  const ringOf = (sh) => { const F = frameOf(sh); return sh.make === 'extrude' ? [round(flat(sh.profile).map((p) => { const q = inSpace(F, p[0], p[1]); return [q[0] / CELL_IN, q[1] / CELL_IN]; }))] : union(shapeFoot(sh).rings.filter((r) => Math.abs(ringArea(r)) > 1e-6).map(round)); };
  // held: all its walls went up, so it does too, however far its eaves reach past them (a shed, a hut). under: most of it is over the new level
  // a roof, and whatever else lies on the top of this level or over it
  const all = Object.values(s.shapes || {}).filter((sh) => !sh.cut && !sh.ground && !sh.slope?.stands && !sh.join && (sh.as === 'roof' ? restsOn(sh) || bentRoof(sh) || shapeFoot(sh).z1 > top : shapeFoot(sh).z0 >= top - 0.5)), held = (sh) => { const on = restsOn(sh) || []; return on.length > 2 && on.every((w) => map[w]); }, go = all.filter((sh) => under(ringOf(sh)) || held(sh)), old = Object.values(s.roofs || {}), goes = old.filter((r) => under([[[r.x, r.y], [r.x + r.w, r.y], [r.x + r.w, r.y + r.d], [r.x, r.y + r.d]]])), roofs = go.filter((sh) => sh.as === 'roof' || sh.slope);
  if (!roofs.length && !goes.length) return null;
  const ids = new Set(go.map((sh) => sh.id)); for (const id of hangsOn(s, [...ids])) ids.add(id); for (const sh of Object.values(s.shapes || {})) if (sh.cut && !ids.has(sh.id) && (sh.only?.length ? sh.only.every((x) => x === 'roof' || ids.has(x)) : shapeFoot(sh).z0 >= top - 0.5 && under(ringOf(sh)))) ids.add(sh.id);
  const shapes = Object.values(s.shapes || {}).filter((sh) => ids.has(sh.id)), walls = Object.values(s.walls).filter((w) => w.stands && ids.has(w.stands)), on = new Set(walls.map((w) => w.id)); for (const sh of shapes) m[sh.id] = rid('sh'); for (const w of walls) m[w.id] = rid('w');
  const up = [], put = (x, more) => { const { id, ...q } = structuredClone(x); return { ...q, ...more }; }, list = (L) => L.map((x) => m[x] || (x === 'roof' || x === 'slab' ? x : null)).filter(Boolean);
  for (const sh of shapes) { const q = put(sh); if (q.join) q.join = m[q.join]; if (q.only) q.only = list(q.only); if (q.slope?.on) { q.slope.on = list(q.slope.on); if (!q.slope.on.length) delete q.slope.on; } if (q.bend) q.bend = q.bend.on ? { on: list(q.bend.on) } : {}; if (q.slope?.stands) q.slope.stands.on = m[q.slope.stands.on]; up.push({ t: 'addShape', id: m[sh.id], shape: q }); }
  for (const w of walls) up.push({ t: 'addWall', id: m[w.id], ...put(w, { stands: m[w.stands] }) }); for (const o of Object.values(s.wins)) if (on.has(o.wall)) { const { row, i, ...q } = put(o, { wall: m[o.wall] }); up.push({ t: 'addWin', id: rid('n'), ...q }); }
  for (const r of goes) up.push({ t: 'addRoof', id: rid('r'), roof: put(r) });
  // as high over its walls as it was: the new storey may be higher or lower than the old one
  const by = (sh) => { const L = (restsOn(sh) || []).filter((w) => s.walls[w] && t.walls[m[w]]), z = (q, W) => Math.max(...W.map((w) => topOf(q, w))); return L.length ? z(t, L.map((w) => t.walls[m[w]])) - z(s, L.map((w) => s.walls[w])) : (t.clearH ?? 96) - top; };
  let op = { t: 'batch', ops: up }; const lift = shapes.filter((sh) => !sh.slope?.stands).map((sh) => [sh, by(shapes.find((q) => q.id === sh.join) || shapes.find((q) => sh.only?.includes(q.id)) || sh)]).filter(([, d]) => Math.abs(d) > 0.01);
  if (lift.length) { const u = cloneState(t); applyOp(u, op); const after = (o) => { const q = cloneState(u); applyOp(q, o); return q; }, move = { t: 'batch', ops: lift.map(([sh, d]) => { const F = frameOf(sh); return { t: 'setShape', id: m[sh.id], set: { at: { o: [F.o[0], F.o[1], tidy(F.o[2] + d)], u: F.u, v: F.v } } }; }) }, r = withDormers(u, move, after); up.push(...withParapets(u, r.op, after).ops); }
  return { up, down: [...walls.map((w) => ({ t: 'delWall', id: w.id })), ...shapes.map((sh) => ({ t: 'delShape', id: sh.id })), ...goes.map((r) => ({ t: 'delRoof', id: r.id }))], n: roofs.filter((sh) => !sh.join).length + goes.length, stay: Object.values(s.shapes || {}).filter((sh) => sh.as === 'roof' && !sh.cut && !sh.join && !ids.has(sh.id)).length + old.length - goes.length };
}
