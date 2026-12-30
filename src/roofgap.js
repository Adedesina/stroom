// roofgap.js: where a sloped roof is left open (2026-12-27). A roof that rests on walls makes them rise to it. Where its side runs on over a stretch with no wall in it, over an open stair for
// instance, nothing closes the triangle under the slope and one looks into the house. That stretch is found here; what closes it is a real wall, open below as far as one wants (a plain opening).
import { linesUnder, bellyOf } from './roofs.js';
import { exactly, solidOf } from './solids.js';
import { READY } from './csg.js';
import { CELL_IN } from './walls.js';
import { isIn } from './finish.js';
import { solidsRound, bareAlong } from './closes.js';

const make = (q) => exactly(() => solidOf(q)), STEP = 2, LEAST = 6;      // inches
const top = (m, x, y) => { let z = null; for (const [i, j, k] of m.t) { const a = m.v[i], b = m.v[j], c = m.v[k], d = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); if (Math.abs(d) < 1e-9) continue; const u = ((x - a[0]) * (c[1] - a[1]) - (y - a[1]) * (c[0] - a[0])) / d, v = ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / d; if (u >= -1e-9 && v >= -1e-9 && u + v <= 1 + 1e-9) z = Math.max(z ?? -Infinity, a[2] + (b[2] - a[2]) * u + (c[2] - a[2]) * v); } return z; };
/** [{ id, a, b, len, high, at }]: the roof, the stretch in inches on the plan, how long it is and how far the roof is above the ceiling there. inRoom([x, y]): cells. */
export function openUnder(s, geo, clear, inRoom, lid = 0) {
  const out = []; if (!READY) return out; let S = null; const solids = () => (S ||= solidsRound(s, (id) => !!s.shapes[id]?.slope)); const up = new Set(Object.values(s.shapes || {}).flatMap((q) => (q.slope && !q.hide && q.slope.on) || []));      // walls that go on up to a roof; any other ends at the ceiling, and shuts nothing above it
  const W = [...geo.walls.values()].filter((g) => !g.w?.kind).map((g) => ({ rings: [...g.rings, ...(g.openings || []).flatMap((o) => o.rings || [])], up: up.has(g.w?.id) ? Infinity : g.w?.height ?? clear }));
  for (const sh of Object.values(s.shapes || {})) {
    if (!sh.slope?.on?.some((id) => geo.walls.has(id)) || sh.cut || sh.hide || sh.slope.stands) continue; const m = bellyOf(sh, {}, make); if (!m) continue;
    for (const l of linesUnder(sh)) {
      if (l.meets) continue; const u = [(l.b[0] - l.a[0]) / l.l, (l.b[1] - l.a[1]) / l.l], at = (d, k) => [(l.a[0] + u[0] * d - l.o[0] * k) / CELL_IN, (l.a[1] + u[1] * d - l.o[1] * k) / CELL_IN], n = Math.max(1, Math.round(l.l / STEP));
      const shut = Array.from({ length: n }, (_, i) => { const d = ((i + 0.5) * l.l) / n; let z; return [-2, 1, 3, 6, 9].some((k) => { const p = at(d, k); return W.some((w) => (k < 9 || w.up === Infinity) && w.rings.some((r) => isIn(p, [r])) && (w.up === Infinity || w.up >= (z ??= (([x, y]) => top(m, x * CELL_IN, y * CELL_IN) ?? -1)(at(d, 1))) - LEAST)); }); });
      // what is left open where no wall is, every half inch: a panel closes it as well as a wall (closes.js), from the top of the flat roof beside it (lid: how thick that is) up to this one
      const N = n * 4, open = shut.flatMap((q) => [!q, !q, !q, !q]), z = open.map((q, k) => (q ? (([x, y]) => top(m, x * CELL_IN, y * CELL_IN))(at(((k + 0.5) * l.l) / N, 1)) : null)); if (!open.some(Boolean)) continue;
      const { bare, any } = bareAlong(solids(), at(0, 0), u, l.o, l.l, z.map((q) => (q != null && q > clear + 1 ? Math.min(clear + lid, q) : null)), z.map((q) => (q != null && q > clear + 1 ? q : null))), some = any.some(Boolean), left = open.map((q, k) => q && (!some || bare[k] > 0)); let runs = [];
      for (let i = 0; i < N; i++) { if (!left[i]) continue; let j = i; while (j < N && left[j]) j++; if (i && j < N) runs.push([i, j]); i = j; }      // open at one end: a porch, a carport
      runs = runs.filter(([i, j]) => inRoom(at((((i + j) / 2) * l.l) / N, 16))); const by = [];      // openings between slats are one opening: only a wall parts two
      for (const q of runs) { const p = by.at(-1); if (p && !shut.slice(Math.floor(p.at(-1)[1] / 4), Math.ceil(q[0] / 4)).some(Boolean)) p.push(q); else by.push([q]); }
      for (const R of by) { const len = R.reduce((a, [i, j]) => a + ((j - i) * l.l) / N, 0); if (len < LEAST) continue; const [i, j] = R.reduce((a, q) => (q[1] - q[0] > a[1] - a[0] ? q : a)), p = at((((i + j) / 2) * l.l) / N, 1), h = top(m, p[0] * CELL_IN, p[1] * CELL_IN), a = R[0][0], b = R.at(-1)[1];
        if (h != null && h > clear + 1) out.push({ id: sh.id, a: at((a * l.l) / N, 0), b: at((b * l.l) / N, 0), len, high: h - clear, at: p, part: any.slice(Math.max(0, a - 4), b + 4).some(Boolean) }); }
    }
  }
  return out;
}
