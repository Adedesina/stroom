// underroof.js: how high the underside of a roof is over a place on the plan (2026-12-29). One answer for every kind of roof that is a shape, sloped or bent, and every check asks here: what stands under it, how high a room
// is, whether it goes through a floor, whether it is open beside the roof next to it. A new kind of roof is added in one place, roofShape
import { shapesOf } from './carve.js';
import { bentRoof, frameOf, flat, inSpace } from './shapes.js';
import { CELL_IN } from './rules.js';
import { isIn } from './finish.js';
import { solidsRound, bareAlong } from './closes.js';
import { exactly, solidOf } from './solids.js';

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
  // a roof that is one body with something else is measured by itself: a panel joined to it is not its underside, and whichever of the two has the name, it is still a roof
  const L = shapesOf(s).drawn.flatMap((b) => (!b.mesh?.t?.length ? [] : (b.ids?.length > 1 ? b.ids : [b.id]).filter((id) => (s.shapes[id]?.as || b.as) === 'roof' && roofShape(s.shapes[id])).map((id) => { const own = b.ids?.length > 1 ? exactly(() => solidOf(s.shapes[id])) : null, mesh = own?.t?.length && !own.say ? own : b.mesh; return { id, sh: s.shapes[id], mesh, get cells() { return gridOf(mesh); } }; }))); if (!L.length) return null;
  const least = (f) => L.reduce((a, r) => { const q = f(r); return q && (!a || q[0] < a[0]) ? q : a; }, null);
  return { L, cell: (i, j) => least((r) => r.cells.get(i, j)), at: (x, y) => least((r) => over(r.mesh, x, y)) };
}
export const over = (m, x, y) => m.t.reduce((q, t) => wider(q, hit(m, t, x * CELL_IN + 1.3e-4, y * CELL_IN + 0.7e-4)), null);
// Where a bent roof ends inside the house and nothing closes the step between it and the roof beside it, neither a wall nor a panel (closes.js): [{ id, at, len, high, on: a wall stands there and ends at the lower of
// the two, part: something is there and leaves this much }]. room(x, y): is that place in a room? flat: how high the flat roof beside it lies, lid: how thick that is, s: the drawing with its panels
export function openBeside(R, geo, room, flat_, { s = null, lid = 0 } = {}) {
  const W = [...geo.walls.values()].filter((g) => g.w?.kind !== 'guard').flatMap((g) => [...g.rings, ...(g.openings || []).flatMap((o) => o.rings || [])]).map((r) => ({ r, b: [Math.min(...r.map((p) => p[0])), Math.min(...r.map((p) => p[1])), Math.max(...r.map((p) => p[0])), Math.max(...r.map((p) => p[1]))] })), out = [], ids = new Set(R.L.map((r) => r.id)); let S = null; const solids = () => (S ||= s ? solidsRound(s, (id) => ids.has(id)) : []);
  for (const r of R.L) { if (!bentRoof(r.sh)) continue; const F = frameOf(r.sh), P = flat(r.sh.profile).map((p) => { const q = inSpace(F, p[0], p[1]); return [q[0] / CELL_IN, q[1] / CELL_IN]; }), g = P.reduce((a, p, i) => { const q = P[(i + 1) % P.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0) > 0 ? 1 : -1;
    P.forEach((a, i) => { const b = P[(i + 1) % P.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l * 3)) * 4; if (l < 0.5) return; const u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], o = [u[1] * g, -u[0] * g], at = (k, d) => [a[0] + u[0] * l * ((k + 0.5) / n) + o[0] * d, a[1] + u[1] * l * ((k + 0.5) / n) + o[1] * d];
      const near = W.filter(({ b: q }) => q[0] <= Math.max(a[0], b[0]) + 1 && q[2] >= Math.min(a[0], b[0]) - 1 && q[1] <= Math.max(a[1], b[1]) + 1 && q[3] >= Math.min(a[1], b[1]) - 1), wall = (p) => near.some(({ r: q }) => isIn(p, [q])), sets = { lo: [Array(n).fill(null), Array(n).fill(null)], hi: [Array(n).fill(null), Array(n).fill(null)], two: [Array(n).fill(null), Array(n).fill(null)] }, held = Array(n).fill(false), foot = Array(n).fill(null); let some = false, hold = false, asked = false;
      // the height at the edge itself, from two places beside it: on a steep roof half an inch makes a difference
      const edge = (m, k, d) => { const p = over(m, ...at(k, d)), q = p && over(m, ...at(k, 2 * d)); return p && q && Math.abs(p[0] - q[0]) < 6 ? [2 * p[0] - q[0], 2 * p[1] - q[1]] : p; };
      for (let k = 0; k < n; k++) { if (k % 4 === 0) { const f = at(k + 1.5, 0.3); asked = !wall(f) && room(...f); hold = asked && wall(at(k + 1.5, -0.1)); } if (!asked) continue; const me = edge(r.mesh, k, -0.1); if (!me) continue; const by = R.L.find((q) => q !== r && over(q.mesh, ...at(k, 0.3))), next = by && edge(by.mesh, k, 0.3); if (hold && !next) continue;
        const [w, z0, z1] = next ? ['two', ...(hold || next[0] - me[1] >= me[0] - next[1] ? [me[1], next[0]] : [next[1], me[0]])] : flat_ - me[1] >= me[0] - flat_ - lid ? ['lo', me[1], flat_] : ['hi', flat_ + lid, me[0]]; if (z1 - z0 <= 1) continue; sets[w][0][k] = z0; sets[w][1][k] = z1; held[k] = hold && !!next; foot[k] = me; some = true; }
      if (!some) return; let len = 0, high = 0, spot = null, on = false, part = false; const each = (l * CELL_IN) / n;
      for (const [w, [lo, hi]] of Object.entries(sets)) { if (!lo.some((z) => z != null)) continue; const { bare } = bareAlong(solids(), a, u, o, l * CELL_IN, lo, hi, w === 'two' ? null : foot); bare.forEach((z, k) => { if (!z) return; len += each; if (z > high + 1e-6) { high = z; spot = at(k, -0.1); on = held[k]; part = z < hi[k] - lo[k] - 1; } }); }
      if (len >= 6 - 1e-6) out.push({ id: r.id, at: spot, len, high, on, part }); }); }
  return out;
}
