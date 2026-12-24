// softedge.js: a soft, rolled edge round an opening in a ceiling (2026-12-24). A room that is open to below may have one: `soft`, inches, on what is said of the room (spaces.js).
// The underside of the slab turns up into the opening in a quarter round. It is taken out of the slab as a cut is (carve.js), so 3D, section, elevation and IFC all have it.
// Where a stair arrives the edge stays square, as that is what the stair bears on, and it runs out softly on both sides of it.
import { triangulate, simple, areaOf } from './loft.js';
import { stackNow } from './standing.js';

const C = 6, STEPS = 9, NEAR = 5, EASE = 16, kept = new WeakMap();      // inches: how near a stair the edge stays square, and how long it takes to run out
const within = (r, x, y) => { let s = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > y !== r[j][1] > y && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) s = !s; return s; };
const off = (r, x, y) => { let m = Infinity; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const a = r[j], b = r[i], u = b[0] - a[0], v = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * u + (y - a[1]) * v) / (u * u + v * v || 1))); m = Math.min(m, Math.hypot(x - a[0] - u * t, y - a[1] - v * t)); } return m; };
export const SOFT = [0.5, 24], softRooms = (state) => Object.values(state?.rooms || {}).filter((t) => t.open && t.soft > 0);

// the outline, inches, a point every few inches, going round so that its outside is on the right
function fine(ring) { let r = ring.map(([x, y]) => [x * C, y * C]).filter((p, i, a) => Math.hypot(p[0] - a[(i + 1) % a.length][0], p[1] - a[(i + 1) % a.length][1]) > 0.02); if (areaOf(r) < 0) r.reverse(); return r.flatMap((a, i) => { const b = r[(i + 1) % r.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(l / 5)); return Array.from({ length: n }, (_, k) => [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]); }); }
// what is taken out along one opening: the opening itself, growing wider towards the underside
function rolled(ring, soft, z0, z1, stairs) {
  const P = fine(ring), n = P.length; if (n < 3) return null; const N = P.map((p, i) => { const a = P[(i + n - 1) % n], b = P[(i + 1) % n], u = [p[0] - a[0], p[1] - a[1]], v = [b[0] - p[0], b[1] - p[1]], lu = Math.hypot(...u), lv = Math.hypot(...v), m = [u[1] / lu + v[1] / lv, -u[0] / lu - v[0] / lv], q = m[0] * m[0] + m[1] * m[1]; return q < 0.3 ? [m[0], m[1]] : [(2 * m[0]) / q, (2 * m[1]) / q]; });
  const S = stairs.map((r) => r.map(([x, y]) => [x * C, y * C])), k = P.map(([x, y]) => { const d = S.reduce((m, r) => Math.min(m, within(r, x, y) ? 0 : off(r, x, y)), Infinity), t = Math.max(0, Math.min(1, (d - NEAR) / EASE)); return t * t * (3 - 2 * t); }); if (!k.some((x) => x > 0.02)) return null;
  for (let R = Math.min(soft, z1 - z0 - 0.5); R > 0.2; R *= 0.7) {
    // tight bends inside: a smaller roll all round, rather than an edge that runs into itself
    const at = (d) => P.map((p, i) => [p[0] + N[i][0] * d * k[i], p[1] + N[i][1] * d * k[i]]), wide = at(R); if (!simple(wide) || areaOf(wide) <= 0) continue;
    const L = [[z0 - 1, wide]]; for (let j = 0; j <= STEPS; j++) { const a = (j / STEPS) * (Math.PI / 2), up = R * (1 - Math.cos(a)), out = R * (1 - Math.sin(a)); L.push([z0 + up, at(out)]); } L.push([z0 + R + 0.02, P.map((p, i) => [p[0] - N[i][0] * 0.02, p[1] - N[i][1] * 0.02])]);
    const v = L.flatMap(([z, r]) => r.map(([x, y]) => [x, y, z])), t = [], side = (T, s) => { T.s = s; return T; }; for (let j = 0; j + 1 < L.length; j++) for (let i = 0; i < n; i++) { const a = j * n + i, b = j * n + ((i + 1) % n); t.push(side([a, b, b + n], 1), side([a, b + n, a + n], 1)); }
    const cap = (r) => triangulate(r.map((p, i) => [p[0], p[1], i])), low = cap(L[0][1]), top = cap(L[L.length - 1][1]), last = (L.length - 1) * n; if (!low || !top) continue; for (const [a, b, c] of low) t.push(side([a, c, b], 2)); for (const [a, b, c] of top) t.push(side([a + last, b + last, c + last], 3)); return { v, t, faces: { 1: { id: 'slab' }, 2: { id: 'slab' }, 3: { id: 'slab' } } };
  }
  return null;
}
// the cuts a level's floor slab gets for them. rings: the slab, cells; z0..z1 inches
export function softCuts(state, rings, z0, z1) {
  const rooms = softRooms(state); if (!rooms.length) return []; const S = stackNow(), i = S ? S.levels.findIndex((l) => l.st === state || l.st?.rooms === state.rooms) : -1, below = i > 0 ? (S.levels[i - 1].stairs || []).filter((p) => !p.lift && !p.gone).map((p) => p.outline).filter(Boolean) : [];
  const key = JSON.stringify([z0, z1, rooms.map((t) => [t.x, t.y, t.soft]), below]), had = kept.get(rings); if (had?.key === key) return had.list; const list = [];
  for (const r of rings) { if (r.length < 3) continue; const inner = rooms.filter((t) => within(r, t.x, t.y)); if (!inner.length || rings.some((q) => q !== r && areaOf(q) * areaOf(r) < 0 && Math.abs(areaOf(q)) < Math.abs(areaOf(r)) && inner.every((t) => within(q, t.x, t.y)))) continue; if (!rings.some((q) => q !== r && Math.abs(areaOf(q)) > Math.abs(areaOf(r)) && within(q, r[0][0], r[0][1]))) continue; const m = rolled(r, Math.max(...inner.map((t) => t.soft)), z0, z1, below); if (m) list.push({ id: `soft${list.length}`, mesh: m, soft: true }); }
  kept.set(rings, { key, list }); return list;
}
