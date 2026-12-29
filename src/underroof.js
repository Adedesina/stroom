// underroof.js: how high the underside of a roof is over a place on the plan (2026-12-29). One answer for every kind of roof that is a shape, sloped or bent, and every check asks here: what stands under it, how high a room
// is, whether it goes through a floor, whether it is open beside the roof next to it. A new kind of roof is added in one place, roofShape
import { shapesOf } from './carve.js';
import { bentRoof, frameOf, flat, inSpace } from './shapes.js';
import { CELL_IN } from './rules.js';
import { isIn } from './finish.js';

export const roofShape = (sh) => !!sh && !sh.cut && (bentRoof(sh) || (!!sh.slope && (sh.as === 'roof' || !!sh.slope.on)));
const grids = new WeakMap(), hit = (m, [i, j, k], x, y) => { const a = m.v[i], b = m.v[j], c = m.v[k], d = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); if (Math.abs(d) < 1e-9) return null; const u = ((x - a[0]) * (c[1] - a[1]) - (y - a[1]) * (c[0] - a[0])) / d, v = ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / d; return u < -1e-9 || v < -1e-9 || u + v > 1 + 1e-9 ? null : a[2] + (b[2] - a[2]) * u + (c[2] - a[2]) * v; };
const wider = (q, z) => (z == null ? q : q ? [Math.min(q[0], z), Math.max(q[1], z)] : [z, z]);
// its lowest and highest face over the middle of every cell, worked out once for each solid: get(i, j): [low, high] or null, each(fn(i, j, low, high))
function gridOf(m) {
  let g = grids.get(m); if (g) return g; const end = (k, f, r) => r(f(...m.v.map((p) => p[k])) / CELL_IN - 0.5), i0 = Math.ceil(end(0, Math.min, Number)), j0 = Math.ceil(end(1, Math.min, Number)), W = Math.max(0, Math.floor(end(0, Math.max, Number)) - i0 + 1), H = Math.max(0, Math.floor(end(1, Math.max, Number)) - j0 + 1), lo = new Float32Array(W * H).fill(Infinity), hi = new Float32Array(W * H).fill(-Infinity);
  for (const t of m.t) { const [a, b, c] = t.map((i) => m.v[i]), d = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); if (Math.abs(d) < 1e-9) continue;
    const on = (k, f, r, e) => r(f(a[k], b[k], c[k]) / CELL_IN - 0.5 + e), x0 = Math.max(i0, on(0, Math.min, Math.ceil, -1e-9)), x1 = Math.min(i0 + W - 1, on(0, Math.max, Math.floor, 1e-9)), y0 = Math.max(j0, on(1, Math.min, Math.ceil, -1e-9)), y1 = Math.min(j0 + H - 1, on(1, Math.max, Math.floor, 1e-9));
    for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) { const x = (i + 0.5) * CELL_IN - a[0], y = (j + 0.5) * CELL_IN - a[1], u = (x * (c[1] - a[1]) - y * (c[0] - a[0])) / d, v = ((b[0] - a[0]) * y - (b[1] - a[1]) * x) / d; if (u < -1e-9 || v < -1e-9 || u + v > 1 + 1e-9) continue; const z = a[2] + (b[2] - a[2]) * u + (c[2] - a[2]) * v, k = (j - j0) * W + i - i0; if (z < lo[k]) lo[k] = z; if (z > hi[k]) hi[k] = z; } }
  g = { get(i, j) { if (i < i0 || j < j0 || i >= i0 + W || j >= j0 + H) return null; const k = (j - j0) * W + i - i0; return lo[k] === Infinity ? null : [lo[k], hi[k]]; }, each(f) { for (let k = 0; k < lo.length; k++) if (lo[k] !== Infinity) f(i0 + (k % W), j0 + Math.floor(k / W), lo[k], hi[k]); }, where(f) { const L = []; this.each((i, j, a, b) => { if (f(a, b, i, j)) L.push([i, j]); }); return L; } };
  grids.set(m, g); return g;
}
// { L: [{ id, sh, mesh, cells }], cell(i, j), at(x, y) }: [low, high] of the lowest roof over a cell, or over a point (cells). null: no roof is a shape here
export function roofsOver(s) {
  const L = shapesOf(s).drawn.filter((b) => b.as === 'roof' && b.mesh?.t?.length && roofShape(s.shapes[b.id])).map((b) => ({ id: b.id, sh: s.shapes[b.id], mesh: b.mesh, get cells() { return gridOf(b.mesh); } })); if (!L.length) return null;
  const least = (f) => L.reduce((a, r) => { const q = f(r); return q && (!a || q[0] < a[0]) ? q : a; }, null);
  return { L, cell: (i, j) => least((r) => r.cells.get(i, j)), at: (x, y) => least((r) => over(r.mesh, x, y)) };
}
export const over = (m, x, y) => m.t.reduce((q, t) => wider(q, hit(m, t, x * CELL_IN + 1.3e-4, y * CELL_IN + 0.7e-4)), null);
// Where a bent roof ends inside the house and nothing closes the step between it and the roof beside it: [{ id, at, len, high, on: a wall stands there and ends at the lower of the two }]. room(x, y): is that place in a room? flat: how high the flat roof beside it lies
export function openBeside(R, geo, room, flat_) {
  const W = [...geo.walls.values()].filter((g) => g.w?.kind !== 'guard').flatMap((g) => [...g.rings, ...(g.openings || []).flatMap((o) => o.rings || [])]), wall = (p) => W.some((r) => isIn(p, [r])), out = [];
  for (const r of R.L) { if (!bentRoof(r.sh)) continue; const F = frameOf(r.sh), P = flat(r.sh.profile).map((p) => { const q = inSpace(F, p[0], p[1]); return [q[0] / CELL_IN, q[1] / CELL_IN]; }), g = P.reduce((a, p, i) => { const q = P[(i + 1) % P.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0) > 0 ? 1 : -1;
    P.forEach((a, i) => { const b = P[(i + 1) % P.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.round(l); if (n < 1) return; const o = [((b[1] - a[1]) / l) * g, (-(b[0] - a[0]) / l) * g]; let len = 0, high = 0, at = null, on = false;
      for (let k = 0; k < n; k++) { const f = (k + 0.5) / n, m = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f], q = (d) => [m[0] + o[0] * d, m[1] + o[1] * d], far = q(0.3); if (wall(far) || !room(...far)) continue; const near = q(-0.1), me = over(r.mesh, ...near), next = R.L.reduce((x, o_) => x || (o_ !== r && over(o_.mesh, ...far)) || null, null), held = wall(near); if (!me) continue;
        const gap = next ? (held ? next[0] - me[1] : Math.max(next[0] - me[1], me[0] - next[1])) : held ? 0 : Math.max(flat_ - me[1], me[0] - flat_); if (gap > 1) { len += (l / n) * CELL_IN; if (gap > high) { high = gap; at = near; on = held && !!next; } } }
      if (len >= 6) out.push({ id: r.id, at, len, high, on }); }); }
  return out;
}
