// ceiling.js: what is over a light (2026-12-27): the flat ceiling of the level, or the underside of a roof, a canopy or a slab that is drawn. Where Stroom's roofs come down lower than the ceiling, the light
// comes down with them. Outside, under eaves and on a porch, a light sits on the underside of what is there. Only for lights on a switch leg and the built-in ones: a lamp of an older drawing stays as it was
import { solved } from '../roof.js';
import { shapesOf } from '../carve.js';
import { CELL_IN } from '../rules.js';

const seen = new WeakMap();
// the lowest face of a solid over a point (inches), from low up. null: nothing there
function overIn(m, x, y, low) {
  if (!m?.v?.length || !m.t) return null; let K = seen.get(m); if (!K) { let b = [1e9, 1e9, -1e9, -1e9]; for (const q of m.v) b = [Math.min(b[0], q[0]), Math.min(b[1], q[1]), Math.max(b[2], q[0]), Math.max(b[3], q[1])]; seen.set(m, (K = { b, at: new Map() })); }
  const [x0, y0, x1, y1] = K.b; if (x < x0 || y < y0 || x > x1 || y > y1) return null; const key = `${x.toFixed(2)},${y.toFixed(2)},${low}`; if (K.at.has(key)) return K.at.get(key); let best = null; x += 1.3e-4; y += 0.7e-4;      // not on an edge
  for (const [i, j, k] of m.t) { const a = m.v[i], b = m.v[j], c = m.v[k], d = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); if (Math.abs(d) < 1e-9) continue; const u = ((x - a[0]) * (c[1] - a[1]) - (y - a[1]) * (c[0] - a[0])) / d, v = ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / d; if (u < 0 || v < 0 || u + v > 1) continue; const z = a[2] + u * (b[2] - a[2]) + v * (c[2] - a[2]); if (z >= low && (best == null || z < best)) best = z; }
  if (K.at.size > 4000) K.at.clear(); K.at.set(key, best); return best;
}
// the underside of whatever is over a point of the plan (cells), inches over the floor. null: open sky, or only the flat ceiling
export function underside(s, x, y, low = 66) {
  const flat = s.clearH ?? 96; let h = null; const R = Object.values(s.roofs || {}).filter((r) => !r.hide); for (const r of R) { const S = solved(r, flat), [a, b, c, d] = S.out, X = x * CELL_IN, Y = y * CELL_IN; if (X >= a && X <= c && Y >= b && Y <= d) h = Math.max(h ?? -Infinity, S.under(X, Y)); }      // its overhangs too
  if (s.shapes && Object.keys(s.shapes).length) for (const b of shapesOf(s).drawn) { if (b.ground) continue; const z = overIn(b.mesh, x * CELL_IN, y * CELL_IN, low); if (z != null && (h == null || z < h)) h = z; }
  return h;
}
// how high the ceiling is for a placed piece. rooms: the room at a point of the plan, or null outside
export function ceilingFor(s, roomAt) {
  const flat = s.clearH ?? 96, some = Object.keys(s.roofs || {}).length || Object.keys(s.shapes || {}).length;
  return (p) => { if (!some || !(p.f.leg || /^light_/.test(p.f.sym || ''))) return flat; const x = p.draw.x + p.draw.w / 2, y = p.draw.y + p.draw.h / 2, u = underside(s, x, y), rm = roomAt(x, y); return u == null ? flat : p.f.light?.on === 'roof' || !rm || rm.out ? u : Math.min(flat, u); };
}
