// hallwidth.js: how wide the passage beside a wall is, from face to face, while that wall is drawn or moved (2026-12-28). docs/geometry/STAIRS.md, section 5b.
//
// Halls go wrong by a few inches when walls are placed by their middles: a wall has a thickness, and what is left between two of them is what a stair, a door or a person gets. So the room between the faces is
// said while the wall can still be put elsewhere, and where the passage turns a corner, how much wider or narrower it is than before the turn.
// Pure: a solved plan goes in, dimensions { a, b, n, text } in plan cells come out. It only tells; nothing is checked or moved.
import { RULES } from './rules.js';
import { fmtIn, inWords } from './units.js';

const CELL = 6, dot = (a, b) => a[0] * b[0] + a[1] * b[1], sub = (a, b) => [a[0] - b[0], a[1] - b[1]], add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k], crs = (a, b) => a[0] * b[1] - a[1] * b[0], LEAST = 1, SHARE = 4;      // cells: closer than 6 in is no passage; walls that run less than 2 ft beside each other make none
// a straight wall as its line: from a, along d, L long, half its thickness t
const lineOf = (g) => { if (!g || g.P.length !== 2) return null; const [a, b] = g.P, e = sub(b, a), L = Math.hypot(...e); return L < 1e-6 ? null : { a, b, d: [e[0] / L, e[1] / L], L, t: g.t / 2 }; };
// the nearest wall that runs alongside, on the side n points to: { w: clear width (cells), from, to: where along, id } or null
function beside(geo, id, n) {
  const w = lineOf(geo.walls.get(id)); if (!w) return null; let best = null;
  for (const [k, g] of geo.walls) {
    if (k === id) continue; const q = lineOf(g); if (!q || Math.abs(dot(q.d, w.d)) < 1 - 1e-6) continue; const at = [q.a, q.b].map((p) => dot(sub(p, w.a), w.d)), from = Math.max(0, Math.min(...at)), to = Math.min(w.L, Math.max(...at)), room = dot(sub(q.a, w.a), n) - w.t - q.t;
    if (to - from >= SHARE - 1e-6 && room >= LEAST && (!best || room < best.w - 1e-6)) best = { w: room, from, to, id: k };
  }
  return best && best.w * CELL <= RULES.hallRead.value + 1e-6 ? best : null;
}
// the same passage round the corner: wall `id`, facing n, meets another wall square at one of its ends, and that one has a passage on the same hand
function before(geo, id, n) {
  const w = lineOf(geo.walls.get(id)); for (const [P, d] of [[w.a, w.d], [w.b, w.d.map((v) => -v)]]) for (const [k, g] of geo.walls) {
    const q = k === id ? null : lineOf(g); if (!q || Math.abs(dot(q.d, w.d)) > 1e-6) continue; const end = [q.a, q.b].findIndex((p) => Math.hypot(...sub(p, P)) < 0.05); if (end < 0) continue;
    const go = end ? q.d : q.d.map((v) => -v), side = Math.sign(crs(d, n)), r = beside(geo, k, [-go[1] * side, go[0] * side]); if (r) return r.w;
  }
  return null;
}
// what is said beside the wall `id` of a solved plan: one dimension for each side with a passage. Its text goes towards the start of the wall: the pointer has its own at the end
export function hallsBeside(geo, id) {
  const w = lineOf(geo?.walls?.get(id)); if (!w) return [];
  return [[-w.d[1], w.d[0]], [w.d[1], -w.d[0]]].flatMap((n) => {
    const r = beside(geo, id, n); if (!r) return []; const a = add(add(w.a, w.d, (r.from + r.to) / 2), n, w.t), was = before(geo, id, n) ?? before(geo, r.id, n.map((v) => -v)), more = was == null ? 0 : Math.round((r.w - was) * CELL * 8) / 8;
    return [{ a, b: add(a, n, r.w), n: w.d.map((v) => -v), text: `${fmtIn(r.w * CELL)} clear${more ? ` · ${inWords(more)} ${more > 0 ? 'wider' : 'narrower'} here` : ''}` }];
  });
}
