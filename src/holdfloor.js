// holdfloor.js: which walls of a level hold up the floor or flat roof over it. A suggestion made from the drawing, that a person confirms (walls[id].bears, docs/geometry/STRUCTURE.md). Pure: nothing is kept or changed.
// It asks stand.js, what Simulate uses, which walls can carry at all: up to the ceiling, not of glass, not said to hold nothing, with a wall or beam under them on the level below. Then it takes for granted what Simulate does:
// joists lie the shorter way between what holds, and may run on past a wall by half of what they reach. Inside walls are let go one by one, the shortest first, as long as the floor is held just as well without them.
// A first look, never a design: what a wall can take, and which way joists really lie, is an engineer's to say. Plan in cells of 6 in, reach in inches.
import { CELL_IN, boxOf } from './walls.js';
import { isCurved } from './curve.js';
import { insideAny, outersOf } from './levels.js';
import { standUp } from './stand.js';

const sub = (a, b) => [a[0] - b[0], a[1] - b[1]], dot = (a, b) => a[0] * b[0] + a[1] * b[1], cross = (a, b) => a[0] * b[1] - a[1] * b[0], len = (a) => Math.hypot(a[0], a[1]);
const EDGE = 0.6, FAR = 120, FEW = 3;      // cells: a wall this far past the edge still carries it; what counts as nothing there; a wall that fewer squares of floor rest on holds none
// L: the levels from the ground up as takeoff.js has them (st, over, height). reach: how far the joists reach, inches, or null for ordinary ones. chosen: { [level]: [ids] } said by a person, in place of the suggestion
// one a level, null where nothing lies over it: { walls: [{ id, a, b, ft, sq, edge, hold, marked }], reach, area, far: the longest way between two that hold, in, long: sq ft past its reach, none: sq ft with something on one side only }
export function holders(L, { reach = null, chosen = {} } = {}) {
  if (!L.length) return []; const rise = L.map((l) => l.height), over = L.map((l) => l.over || []), real = standUp(L.map((l) => l.st), over, { rise, reach }), able = standUp(L.map((l) => l.st), over, { rise, reach: FAR * CELL_IN });
  return L.map((l, i) => level(l, able.levels[i].lines, real.opt(i).reach, able.levels[i + 1]?.lines || [], chosen[i]));
}
function level(l, lines, reach, up, chosen) {
  const rings = l.over || [], walls = l.st.walls || {}; if (!rings.length) return null; const far = reach / CELL_IN, ids = [...new Set(lines.map((q) => q.id))]; if (!ids.length) return { walls: [], reach, area: 0, far: 0, long: 0, none: 0 };
  const main = lines.reduce((m, q) => (len(sub(q.b, q.a)) > len(sub(m.b, m.a)) ? q : m)), e = sub(main.b, main.a), u = e.map((x) => x / len(e)), ways = [u, [-u[1], u[0]]], E = outersOf(rings).flatMap((r) => r.map((p, i) => ({ a: p, b: r[(i + 1) % r.length] })));
  const hits = (p, d, S) => S.map((q) => { const g = sub(q.b, q.a), D = cross(d, g); if (Math.abs(D) < 0.7 * len(g)) return null; const w = sub(q.a, p), k = cross(w, g) / D, v = cross(w, d) / D, s = (q.half || 0.01) / len(g); return v >= -s && v <= 1 + s ? { id: q.id, k } : null; }).filter(Boolean);
  // each square foot of the floor: what lies each way from it, nearest first, no farther than the edge
  const B = boxOf(rings.flat()), st = Math.max(2, Math.ceil(Math.sqrt(Math.abs((B[2] - B[0]) * (B[3] - B[1])) / 2600))), cells = []; for (let y = B[1] + st / 2; y < B[3]; y += st) for (let x = B[0] + st / 2; x < B[2]; x += st) {
    const p = [x + 0.013, y + 0.017]; if (!insideAny(p, rings)) continue; cells.push(ways.map((d) => { const H = hits(p, d, lines), O = hits(p, d, E).map((h) => h.k), one = (sg) => { const end = Math.min(...O.filter((k) => k * sg > 0).map((k) => k * sg), FAR); return { end, on: H.filter((h) => h.k * sg >= 0 && h.k * sg <= end + EDGE).map((h) => ({ id: h.id, k: h.k * sg })).sort((a, b) => a.k - b.k) }; }; return [one(1), one(-1)]; }));
  }
  // over: how far past its reach a square is; m: how far it is between what holds it; by: those two
  const best = (c, on) => { let z = { over: FAR, m: Infinity, by: [] }; for (const [P, Q] of c) { const a = P.on.find((h) => on.has(h.id)), b = Q.on.find((h) => on.has(h.id)); let q = null; if (a && b) q = { m: a.k + b.k, over: Math.max(0, a.k + b.k - far - 1 / CELL_IN), by: [a.id, b.id] }; else if (a || b) { const [h, past, back] = a ? [a, Q.end, P.end] : [b, P.end, Q.end], out = h.k + past; if (out <= far / 2 && back - h.k >= out) q = { m: out, over: 0, by: [h.id] }; } if (q && (q.over < z.over - 1e-6 || (q.over < z.over + 1e-6 && q.m < z.m))) z = q; } return z; };
  const all = (on) => cells.reduce((t, c) => t + best(c, on).over, 0), share = (on) => { const n = new Map(); for (const c of cells) { const z = best(c, on); for (const id of z.by) n.set(id, (n.get(id) || 0) + 1 / z.by.length); } return n; };
  // only straight walls of this drawing can be said to hold; beams, and what else carries, are there anyway
  const long = (id) => lines.filter((q) => q.id === id).reduce((a, q) => a + len(sub(q.b, q.a)), 0), can = ids.filter((id) => walls[id] && !isCurved(walls[id])), marked = can.filter((id) => walls[id].bears === true), full = new Set(ids), outer = (id) => { const w = walls[id], mid = [(w.x1 + w.x2) / 2, (w.y1 + w.y2) / 2], g = sub([w.x2, w.y2], [w.x1, w.y1]), n = [-g[1] / len(g), g[0] / len(g)]; return [1.5, -1.5].some((k) => !insideAny([mid[0] + n[0] * k, mid[1] + n[1] * k], rings)); };
  // what stands right over a wall on the level above weighs on it already, so it is let go last
  const under = (id) => { const w = walls[id]; return up.some((q) => { const g = sub(q.b, q.a), h = sub([w.x2, w.y2], [w.x1, w.y1]), mid = [(q.a[0] + q.b[0]) / 2, (q.a[1] + q.b[1]) / 2], t = dot(sub(mid, [w.x1, w.y1]), h) / dot(h, h); return Math.abs(cross(g, h)) < 0.1 * len(g) * len(h) && t > 0 && t < 1 && Math.abs(cross(h, sub(mid, [w.x1, w.y1]))) / len(h) < 1.5; }); };
  let on = new Set(ids); if (chosen) on = new Set([...ids.filter((id) => !can.includes(id)), ...chosen]);
  else { let was = all(on); for (const id of can.filter((q) => !marked.includes(q) && !outer(q)).map((q) => [q, under(q) ? 1 : 0, long(q)]).sort((a, b) => a[1] - b[1] || a[2] - b[2]).map((q) => q[0])) { const less = new Set(on); less.delete(id); const z = all(less); if (z <= was + 0.5) { on = less; was = z; } } const n = share(on); for (const id of can) if (on.has(id) && !marked.includes(id) && (n.get(id) || 0) < FEW) on.delete(id); }
  const Z = cells.map((c) => best(c, on)), sq = (st * st) / 4, n = share(on), any = share(full);
  return { reach, area: cells.length * sq, far: Math.max(0, ...Z.filter((z) => z.by.length === 2).map((z) => z.m)) * CELL_IN, long: Z.filter((z) => z.over > 0 && z.by.length).length * sq, none: Z.filter((z) => !z.by.length).length * sq,
    walls: can.map((id) => { const w = walls[id]; return { id, a: [w.x1, w.y1], b: [w.x2, w.y2], ft: (long(id) * CELL_IN) / 12, sq: (n.get(id) || 0) * sq, use: any.has(id), edge: outer(id), hold: on.has(id), marked: marked.includes(id) }; }) };
}
