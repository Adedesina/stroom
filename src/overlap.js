// overlap.js: how much two outlines share, with the answer checked (2026-12-27).
//
// Where edges lie on each other, or a hair apart, and are cut into many short pieces (a stair against a wall at an odd angle), the clipping library now and then answers with a large piece where the two only touch: up to 140
// squares in 1 of 200 random cases. So its answer is held against a sum of our own that has no such trouble: both outlines taken as fans of triangles, every pair cut with straight lines. Where the two differ the library is
// asked again with everything turned a quarter, which meets the edges in another order, and then a hair to the side. The piece that agrees best is the answer.
import { intersect, ringArea } from './walls.js';

const MOST = 40000, OFF = 0.01;      // pairs of triangles worth summing; square cells the two may differ by
const cross = (a, b, p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
function triArea(t, u) { let P = t; for (let i = 0; i < 3 && P.length; i++) { const a = u[i], b = u[(i + 1) % 3], out = []; for (let j = 0; j < P.length; j++) { const p = P[j], q = P[(j + 1) % P.length], c = cross(a, b, p), d = cross(a, b, q); if (c >= 0) out.push(p); if ((c > 0 && d < 0) || (c < 0 && d > 0)) { const k = c / (c - d); out.push([p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k]); } } P = out; } return P.length > 2 ? Math.abs(ringArea(P)) : 0; }
function fan(r) { const out = [], o = r[0]; for (let i = 1; i < r.length - 1; i++) { const a = r[i], b = r[i + 1], s = cross(o, a, b); if (Math.abs(s) < 1e-12) continue; const t = s > 0 ? [o, a, b] : [o, b, a]; out.push({ t, s: Math.sign(s), x0: Math.min(o[0], a[0], b[0]), x1: Math.max(o[0], a[0], b[0]), y0: Math.min(o[1], a[1], b[1]), y1: Math.max(o[1], a[1], b[1]) }); } return out; }
// the area two simple outlines share
export function shared(a, b) { let n = 0; const B = fan(b); for (const p of fan(a)) for (const q of B) if (p.x0 < q.x1 && q.x0 < p.x1 && p.y0 < q.y1 && q.y0 < p.y1) n += p.s * q.s * triArea(p.t, q.t); return Math.abs(n); }
const turned = (r) => r.map(([x, y]) => [-y, x]), back = (r) => r.map(([x, y]) => [y, -x]), sum = (R) => R.reduce((a, r) => a + Math.abs(ringArea(r)), 0);
// what a polygon and these rings share. The rings do not lie over each other (walls.js gives each piece to one of them); where one is a hole in another the library is taken at its word
export function common(rings, poly) {
  const cut = intersect(rings, [poly]), n = poly.length; let pairs = 0; for (const r of rings) pairs += r.length * n; if (pairs > MOST) return cut; const way = Math.sign(ringArea(rings[0])); if (rings.some((r) => Math.sign(ringArea(r)) !== way)) return cut;
  let want = 0; for (const r of rings) want += shared(r, poly); let best = cut, miss = Math.abs(sum(cut) - want); if (miss <= OFF) return cut;
  for (const again of [() => intersect(rings.map(turned), [turned(poly)]).map(back), () => intersect(rings, [poly.map(([x, y]) => [x + 3e-5, y - 2e-5])])]) { const q = again(), m = Math.abs(sum(q) - want); if (m < miss) { best = q; miss = m; } if (miss <= OFF) return best; }
  return want <= OFF ? [] : best;
}
