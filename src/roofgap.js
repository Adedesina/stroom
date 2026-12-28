// roofgap.js: where a sloped roof is left open (2026-12-27). A roof that rests on walls makes them rise to it. Where its side runs on over a stretch with no wall in it, over an open stair for
// instance, nothing closes the triangle under the slope and one looks into the house. That stretch is found here; what closes it is a real wall, open below as far as one wants (a plain opening).
import { linesUnder, bellyOf } from './roofs.js';
import { exactly, solidOf } from './solids.js';
import { READY } from './csg.js';
import { CELL_IN } from './walls.js';
import { isIn } from './finish.js';

const make = (q) => exactly(() => solidOf(q)), STEP = 2, LEAST = 6;      // inches
const top = (m, x, y) => { let z = null; for (const [i, j, k] of m.t) { const a = m.v[i], b = m.v[j], c = m.v[k], d = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); if (Math.abs(d) < 1e-9) continue; const u = ((x - a[0]) * (c[1] - a[1]) - (y - a[1]) * (c[0] - a[0])) / d, v = ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / d; if (u >= -1e-9 && v >= -1e-9 && u + v <= 1 + 1e-9) z = Math.max(z ?? -Infinity, a[2] + (b[2] - a[2]) * u + (c[2] - a[2]) * v); } return z; };
/** [{ id, a, b, len, high, at }]: the roof, the stretch in inches on the plan, how long it is and how far the roof is above the ceiling there. inRoom([x, y]): cells. */
export function openUnder(s, geo, clear, inRoom) {
  const out = []; if (!READY) return out; const up = new Set(Object.values(s.shapes || {}).flatMap((q) => (q.slope && !q.hide && q.slope.on) || []));      // walls that go on up to a roof; any other ends at the ceiling, and shuts nothing above it
  const W = [...geo.walls.values()].filter((g) => !g.w?.kind).map((g) => ({ rings: [...g.rings, ...(g.openings || []).flatMap((o) => o.rings || [])], up: up.has(g.w?.id) ? Infinity : g.w?.height ?? clear }));
  for (const sh of Object.values(s.shapes || {})) {
    if (!sh.slope?.on?.some((id) => geo.walls.has(id)) || sh.cut || sh.hide || sh.slope.stands) continue; const m = bellyOf(sh, {}, make); if (!m) continue;
    for (const l of linesUnder(sh)) {
      if (l.meets) continue; const u = [(l.b[0] - l.a[0]) / l.l, (l.b[1] - l.a[1]) / l.l], at = (d, k) => [(l.a[0] + u[0] * d - l.o[0] * k) / CELL_IN, (l.a[1] + u[1] * d - l.o[1] * k) / CELL_IN], n = Math.max(1, Math.round(l.l / STEP));
      const shut = Array.from({ length: n }, (_, i) => { const d = ((i + 0.5) * l.l) / n; let z; return [-2, 1, 3, 6, 9].some((k) => { const p = at(d, k); return W.some((w) => (k < 9 || w.up === Infinity) && w.rings.some((r) => isIn(p, [r])) && (w.up === Infinity || w.up >= (z ??= (([x, y]) => top(m, x * CELL_IN, y * CELL_IN) ?? -1)(at(d, 1))) - LEAST)); }); });
      for (let i = 0; i < n; i++) { if (shut[i]) continue; let j = i; while (j < n && !shut[j]) j++; const from = i, d = (((i + j) / 2) * l.l) / n, len = ((j - i) * l.l) / n; i = j; if (!from || j >= n || len < LEAST || !inRoom(at(d, 16))) continue;      // open at one end: a porch, a carport
        const p = at(d, 1), z = top(m, p[0] * CELL_IN, p[1] * CELL_IN); if (z != null && z > clear + 1) out.push({ id: sh.id, a: at((from * l.l) / n, 0), b: at((j * l.l) / n, 0), len, high: z - clear, at: p }); }
    }
  }
  return out;
}
