// A wall is kept as the line along its middle. Drawings of real houses give sizes over the outside, so this file goes from the one to the other:
// which side of a wall is outside, how long its outside face is, and where the middles have to go so that the line somebody drew is the outside.
import { CELL_IN, DEF_T_IN, centerline } from './walls.js';
import { isCurved } from './curve.js';
const half = (w) => (w.thick ?? DEF_T_IN) / CELL_IN / 2, tidy = (x) => Math.round(x * 1e6) / 1e6, gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const along = (w) => { const L = Math.hypot(w.x2 - w.x1, w.y2 - w.y1) || 1; return { t: [(w.x2 - w.x1) / L, (w.y2 - w.y1) / L], n: [-(w.y2 - w.y1) / L, (w.x2 - w.x1) / L], L }; };

// 1: outside is on the side its normal points to, -1: on the other side, 0: rooms on both sides, or on none
export function outSide(w, A) {
  if (!A || isCurved(w)) return 0; const { t, n, L } = along(w), inside = (k) => { let c = 0; for (const f of [0.2, 0.35, 0.5, 0.65, 0.8]) { const x = w.x1 + t[0] * L * f + n[0] * k, y = w.y1 + t[1] * L * f + n[1] * k, i = Math.floor(x) - (A.ox || 0), j = Math.floor(y) - (A.oy || 0), r = i >= 0 && j >= 0 && i < A.W && j < A.H ? A.rooms[A.roomOf[j * A.W + i]] : null; if (r && !r.out) c++; } return c; };
  const d = half(w) + 0.75, a = inside(d), b = inside(-d); return a && !b ? -1 : b && !a ? 1 : 0;
}
// how far the face on one side reaches past the wall's two ends, in cells: round an outside corner it is longer by the other wall's half thickness
export function faceReach(s, w, side) {
  const { t, n } = along(w), out = [0, 0];
  for (const e of [0, 1]) { const p = e ? [w.x2, w.y2] : [w.x1, w.y1], away = e ? t : [-t[0], -t[1]];
    for (const o of Object.values(s.walls)) { if (o.id === w.id) continue; const P = centerline(o), k = gap(P[0], p) < 0.05 ? 1 : gap(P[P.length - 1], p) < 0.05 ? -1 : 0; if (!k) continue;
      const a = k > 0 ? P[0] : P[P.length - 1], b = k > 0 ? P[1] : P[P.length - 2], l = gap(a, b) || 1, u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], sq = Math.abs(u[0] * away[1] - u[1] * away[0]); if (sq < 0.3) continue;
      const turn = (u[0] * n[0] + u[1] * n[1]) * side < 0 ? 1 : -1, cos = u[0] * away[0] + u[1] * away[1]; out[e] = (turn * (half(o) - half(w) * cos)) / sq; } }
  return out;
}
// The outside face of a wall in inches, null where it has none
export function outsideLength(s, A, id) { const w = s.walls[id]; if (!w || isCurved(w)) return null; const k = outSide(w, A); if (!k) return null; const r = faceReach(s, w, k); return (along(w).L + r[0] + r[1]) * CELL_IN; }

// Walls drawn one after another along the outside: each middle goes in by half its own thickness, and corners stay corners. An end that was drawn onto another wall stays on that wall.
// ids: in the order they were drawn. { op } or null where there is nothing to do, { say } where it cannot be done
export function outsideOp(s, A, ids) {
  const W = ids.map((id) => s.walls[id]).filter(Boolean); if (!W.length) return null; if (W.some(isCurved)) return { say: 'Curved walls stay with the line along their middle' };
  const sides = W.map((w) => outSide(w, A)), all = sides.reduce((a, b) => a + b, 0); if (!all) return { say: 'These walls have no outside yet, so the line stays along their middle' };
  const k = Math.sign(all), lines = W.map((w) => { const { t, n } = along(w), h = half(w) * k; return { p: [w.x1 - n[0] * h, w.y1 - n[1] * h], t, n, h }; });
  const cross = (a, b) => { const d = a.t[0] * b.t[1] - a.t[1] * b.t[0]; if (Math.abs(d) < 0.02) return null; const q = [b.p[0] - a.p[0], b.p[1] - a.p[1]], x = (q[0] * b.t[1] - q[1] * b.t[0]) / d; return [a.p[0] + a.t[0] * x, a.p[1] + a.t[1] * x]; };
  const mine = new Set(ids), end = (i, e) => {
    const w = W[i], p = e ? [w.x2, w.y2] : [w.x1, w.y1], l = lines[i], straight = [p[0] - l.n[0] * l.h, p[1] - l.n[1] * l.h];
    const next = W.findIndex((o, j) => j !== i && [[o.x1, o.y1], [o.x2, o.y2]].some((q) => gap(p, q) < 0.05)); if (next >= 0) return cross(l, lines[next]) || straight;
    for (const o of Object.values(s.walls)) { if (mine.has(o.id) || isCurved(o)) continue; const u = along(o), x = (p[0] - o.x1) * u.t[0] + (p[1] - o.y1) * u.t[1], y = Math.abs((p[0] - o.x1) * u.n[0] + (p[1] - o.y1) * u.n[1]); if (y < 0.1 && x > -0.1 && x < u.L + 0.1) { const c = cross(l, { p: [o.x1, o.y1], t: u.t }); if (c) return c; } }
    return straight;
  };
  const ops = W.map((w, i) => { const a = end(i, 0), b = end(i, 1); return { t: 'editWall', id: w.id, set: { x1: tidy(a[0]), y1: tidy(a[1]), x2: tidy(b[0]), y2: tidy(b[1]) }, carry: false }; });
  return { op: { t: 'batch', ops, label: 'The line drawn is the outside of the walls' } };
}
