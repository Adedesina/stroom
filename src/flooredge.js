// flooredge.js: where the edge of a floor lies flush with the walls over and under it, so that a house reads as one body and not as a stack of plates (2026-12-27).
// The slab stays what it is: only what its edge looks like is worked out here. Along each side of its outline: is there a wall face just here, on the level over it (up) and under it (down)?
// A stretch with a wall face at either is drawn in what that wall wears, and the line between the two is left out. A floor that sticks out past its walls, or steps back, keeps its edge.
import { closest, ringArea } from './walls.js';
import { footprint, insideAny } from './levels.js';
const NEAR = 0.06, STEP = 1, seen = new WeakMap(), sides = new WeakMap();      // cells: how far off a face still counts as flush (a third of an inch), how often it is asked
// the outside faces of a level's walls: the outline of all but its railings and the walls that do not reach the floor over them
function facesOf(geo, clear) {
  if (!geo) return null; let by = sides.get(geo); if (!by) sides.set(geo, (by = new Map())); if (by.has(clear)) return by.get(clear);
  const G = [...geo.walls.values()].filter((g) => g.w), low = new Set(G.filter((g) => g.w.kind === 'guard' || (clear != null && g.w.height != null && g.w.height < clear - 0.5)).map((g) => g.id)), W = G.filter((g) => !low.has(g.id)), r = { fp: footprint(geo, low), W }; by.set(clear, r); return r;
}
// the wall whose outside face passes through p, or null. n: outwards
const faceAt = (F, p, n) => { if (!F || !F.fp.length || insideAny([p[0] + n[0] * NEAR, p[1] + n[1] * NEAR], F.fp) || !insideAny([p[0] - n[0] * NEAR, p[1] - n[1] * NEAR], F.fp)) return null; let best = null; for (const g of F.W) { const d = closest(g.P, p).d - g.t / 2; if (!best || d < best.d) best = { d, g }; } return best?.g || null; };
// rings: a slab's outline (cells). over, under: the solved walls of the two levels, or null. clear: how high the walls of the lower one have to reach
// [{ a, b, up: the wall over it, down: the wall under it, out: which way round the outline runs }]
export function flush(rings, over, under, clear = null) {
  let by = seen.get(rings); if (!by) seen.set(rings, (by = [])); const had = by.find((q) => q.over === over && q.under === under && q.clear === clear); if (had) return had.L;
  const U = facesOf(over, null), D = facesOf(under, clear), L = [], out = (rings || []).reduce((m, r) => (Math.abs(ringArea(r)) > Math.abs(m) ? ringArea(r) : m), 0) > 0 ? 1 : -1;
  for (const r of rings || []) for (let i = 0; i < r.length; i++) {
    const a = r[i], b = r[(i + 1) % r.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 1e-4) continue; const n = Math.max(1, Math.round(l / STEP)), at = (k) => [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n], away = [((b[1] - a[1]) / l) * out, (-(b[0] - a[0]) / l) * out]; let run = null;
    for (let k = 0; k < n; k++) { const m = at(k + 0.5), up = faceAt(U, m, away), down = faceAt(D, m, away); if (run && !run.up === !up && !run.down === !down && run.up?.w.look === up?.w.look && run.down?.w.look === down?.w.look) run.b = at(k + 1); else { run = { a: at(k), b: at(k + 1), up, down, out }; L.push(run); } }
  }
  const kept = L.filter((q) => q.up || q.down); by.push({ over, under, clear, L: kept }); if (by.length > 8) by.shift(); return kept;
}
