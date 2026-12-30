// closes.js: what the solids that are drawn leave open of a step beside a roof (2026-12-29). A step between two roofs, or the side of a slanted one, can be closed by a panel as well as by a wall. Every check of a
// roof that is open asks here. Panels of the levels above and below count too: one that hangs from the floor above is a shape of that level. What is hidden, or only roughly made so far, closes nothing.
// The step is an upright strip along an edge. Every half inch along it each solid is cut through, across the edge, and what it takes up of the height there is worked out from its faces: no thin sheet is missed
import { shapesOf } from './carve.js';
import { exactly } from './solids.js';
import { CELL_IN } from './rules.js';
import { HOUSE } from './shellwalls.js';

export const FINE = 0.5, FEW = 1;      // inches: from one look to the next along the edge; a joint, not an opening
const IN = -0.6, OUT = 1.8, MID = 0.61803;      // how far from the edge, to the roof's side and away from it, a solid still counts as standing at it; and a line in between
const box = (m) => m.v.reduce((b, p) => { for (let k = 0; k < 3; k++) { if (p[k] < b[k]) b[k] = p[k]; if (p[k] > b[k + 3]) b[k + 3] = p[k]; } return b; }, [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]);
// a flat sheet in one piece, which may lean: { n: the way it is thick }
const sheet = (sh) => (sh && sh.make === 'extrude' && !sh.repeat && !sh.slope && Math.abs(sh.h) <= 12 ? { u: sh.at?.u || [1, 0, 0], v: sh.at?.v || [0, 1, 0] } : null);
// the solids of a level and of the levels round it, in inches over the floor of this one. but(id): a roof of this level that is asked about; it is left out unless it is one body with something else
export function solidsRound(s, but = () => false) {
  const of = (st, dz) => exactly(() => shapesOf(st).drawn).filter((b) => b.mesh?.t?.length && !b.mesh.say && !b.mesh.rough && !b.ground && (b.ids?.length > 1 || dz || !but(b.id))).map((b) => ({ m: b.mesh, dz, b: box(b.mesh), flat: b.ids?.length > 1 ? null : sheet(st.shapes[b.id]) }));
  return [...of(s, 0), ...(s[HOUSE]?.levels || []).flatMap(({ st, dz }) => of(st, dz))];
}
/** The strip runs from a (cells) along u for len inches; o points away from the roof. lo[i], hi[i]: the heights it has to be closed between at look i, null where nobody asks. foot: [from, to] at each look, the edge of
 *  the roof itself, where a flat ceiling is all there is beside it; then a sheet that touches that edge and leans away from it to the ceiling closes it too. Gives { bare: [the tallest piece left open at each look], any: [is a solid there] }. */
export function bareAlong(L, a, u, o, len, lo, hi, foot = null) {
  const n = lo.length, step = len / n, A = [a[0] * CELL_IN, a[1] * CELL_IN], got = Array.from({ length: n }, () => []), z0 = Math.min(...lo.filter((z) => z != null)), z1 = Math.max(...hi.filter((z) => z != null)), S = (i) => (i + 0.5) * step + 1.7e-4;
  if (z0 < z1) for (const { m, dz, b, flat } of L) {
    if (b[2] + dz > z1 || b[5] + dz < z0) continue; const c = [[b[0], b[1]], [b[3], b[1]], [b[3], b[4]], [b[0], b[4]]].map(([x, y]) => [(x - A[0]) * u[0] + (y - A[1]) * u[1], (x - A[0]) * o[0] + (y - A[1]) * o[1]]), min = (k) => Math.min(...c.map((q) => q[k])), max = (k) => Math.max(...c.map((q) => q[k])); if (min(0) > len || max(0) < 0 || min(1) > OUT || max(1) < IN) continue;
    const lean = foot && flat && Math.abs((flat.u[1] * flat.v[2] - flat.u[2] * flat.v[1]) * u[0] + (flat.u[2] * flat.v[0] - flat.u[0] * flat.v[2]) * u[1]) < 0.5, near = new Map(), far = new Map(), line = new Map(), put = (M, i, q) => { const l = M.get(i); if (l) l.push(q); else M.set(i, [q]); };
    const V = m.v.map(([x, y, z]) => [(x - A[0]) * u[0] + (y - A[1]) * u[1], (x - A[0]) * o[0] + (y - A[1]) * o[1], z + dz]);
    for (const t of m.t) { const T = [V[t[0]], V[t[1]], V[t[2]]], s0 = Math.min(T[0][0], T[1][0], T[2][0]), s1 = Math.max(T[0][0], T[1][0], T[2][0]), d0 = Math.min(T[0][1], T[1][1], T[2][1]), d1 = Math.max(T[0][1], T[1][1], T[2][1]); if (s1 < 0 || s0 > len || d1 < IN || (d0 > OUT && !lean)) continue;
      const way = (T[1][0] - T[0][0]) * (T[2][1] - T[0][1]) - (T[1][1] - T[0][1]) * (T[2][0] - T[0][0]);
      for (let i = Math.max(0, Math.ceil(s0 / step - 0.5 - 1e-3)); i < n && S(i) <= s1; i++) { if (lo[i] == null) continue; const x = S(i), P = []; if (x < s0) continue;
        for (let k = 0; k < 3; k++) { const p = T[k], q = T[(k + 1) % 3]; if ((p[0] > x) !== (q[0] > x)) { const f = (x - p[0]) / (q[0] - p[0]); P.push([p[1] + (q[1] - p[1]) * f, p[2] + (q[2] - p[2]) * f]); } } if (P.length < 2) continue;
        const [p, q] = P[0][0] <= P[1][0] ? P : [P[1], P[0]], at = (d) => (q[0] - p[0] < 1e-9 ? p[1] : p[1] + ((q[1] - p[1]) * (d - p[0])) / (q[0] - p[0])), cut = (d, e) => { if (q[0] < d || p[0] > e) return null; const g = p[0] < d ? at(d) : p[1], h = q[0] > e ? at(e) : q[1]; return g < h ? [g, h] : [h, g]; };
        const c1 = cut(IN, OUT); if (c1) put(near, i, c1); if (lean) { const c2 = cut(IN, Infinity); if (c2) put(far, i, c2); } if (Math.abs(way) > 1e-9 && p[0] <= MID && q[0] > MID) put(line, i, [at(MID), way > 0 ? -1 : 1]); } }
    // inside a solid that is thicker than the strip there is no face to see: the line up the middle tells
    for (const [i, H] of line) { H.sort((p, q) => p[0] - q[0]); let k = 0, from = 0; for (const [z, w] of H) { if (k === 0) from = z; k += w; if (k === 0 && z > from) put(near, i, [from, z]); } }
    for (const [i, N] of near) { got[i].push(...N); if (lean && far.has(i)) { const [e, f] = foot[i]; if (N.some(([p, q]) => p <= f + FEW && q >= e - FEW)) got[i].push(...far.get(i)); } }
  }
  const any = got.map((g, i) => lo[i] != null && g.some(([p, q]) => q > lo[i] && p < hi[i])), bare = got.map((g, i) => { if (lo[i] == null || hi[i] - lo[i] <= FEW) return 0; g.sort((p, q) => p[0] - q[0]); let at = lo[i], most = 0; for (const [p, q] of g) { if (p > at) most = Math.max(most, Math.min(p, hi[i]) - at); if (q > at) at = q; if (at >= hi[i]) break; } most = Math.max(most, hi[i] - at); return most > FEW ? most : 0; });
  for (let i = 0; i < n; i++) { if (!bare[i]) continue; let j = i; while (j < n && bare[j]) j++; if ((j - i) * step <= FEW && (i === 0 || lo[i - 1] != null) && (j === n || lo[j] != null)) bare.fill(0, i, j); i = j; }      // a joint between two sheets
  return { bare, any };
}
