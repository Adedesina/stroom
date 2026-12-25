// standin.js: plain shapes that stand in for a real part. Pure.
// HARD RULE (CLAUDE.md): a wall is a wall, a window a window, a column a column. A shape that only looks like one has no thickness to type, no room beside it,
// no opening, and is counted as a lump. This names such shapes. It goes by size and place, never by what the picture looks like, so it can be wrong: it is a remark
// ("Worth a look"), and it never blocks, moves or changes anything. The sizes below are Stroom's own judgement, not code values.
import { frameOf, flat, shapeFoot } from './shapes.js';
import { centerline, wallT, CELL_IN } from './walls.js';
import { shapesOf } from './carve.js';
import { under } from './roofs.js';

const THIN = 24, PANE = 8, STOREY = 60, POST = 48, STACK = 120;      // inches: the thickest wall, the thickest pane or leaf, the least height of a wall or post, the widest post, the widest chimney
export const SAYS = {
  wall: ['This is a plain shape, not a real wall.', 'These are plain shapes, not real walls.', 'Draw it with Wall: then it makes rooms and takes doors and windows.'],
  window: ['This is a plain shape, not a real window.', 'These are plain shapes, not real windows.', 'Put a Window in the wall, or draw a glass wall.'],
  door: ['This is a plain shape, not a real door or window.', 'These are plain shapes, not real doors or windows.', 'Put a Door or a Window in the wall.'],
  column: ['This is a plain shape, not a real column.', 'These are plain shapes, not real columns.', 'Stroom cannot make real columns yet.'],
  chimney: ['This is a plain shape, not a real chimney.', 'These are plain shapes, not real chimneys.', 'It has no flue. A house from the House sheet comes with a real one, to move or copy.'],
};

const area = (r) => Math.abs(r.reduce((s, a, i) => { const b = r[(i + 1) % r.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0)) / 2, round = (r) => r.reduce((s, a, i) => { const b = r[(i + 1) % r.length]; return s + Math.hypot(b[0] - a[0], b[1] - a[1]); }, 0);
// the narrowest strip an outline fits in, and how long it is that way
function strip(r) {
  let best = [Infinity, 0, [1, 0]]; r.forEach((a, i) => { const b = r[(i + 1) % r.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 1e-6) return; const t = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], u = r.map((p) => p[0] * t[0] + p[1] * t[1]), v = r.map((p) => p[1] * t[0] - p[0] * t[1]), U = Math.max(...u) - Math.min(...u), V = Math.max(...v) - Math.min(...v); if (Math.min(U, V) < best[0]) best = U < V ? [U, V, [-t[1], t[0]]] : [V, U, t]; }); return best;
}
// how high the lowest roof over a point is (inches), or null
const roofAt = (s, [x, y]) => { let z = null; for (const b of shapesOf(s).drawn) if (b.as === 'roof' && b.mesh) { const u = under(b.mesh, x, y); if (u != null && (z == null || u < z)) z = u; } return z; };
const seen = new WeakMap();
// one copy of a shape as sizes in inches: thick, long (along dir), high, its middle, z0, z1; body: how thick its material is, for an outline that goes round a corner
function sizeOf(sh) {
  let q = seen.get(sh); if (q) return q; const one = sh.repeat ? { ...sh, repeat: undefined } : sh, f = shapeFoot(one), ring = f.rings[0].map((p) => p.map((x) => x * CELL_IN)), [thick, long, dir] = strip(ring);
  const up = Math.abs(frameOf(sh).n[2]) > 0.99, plain = sh.make === 'extrude' && !sh.twist && !sh.wave && (sh.taper ?? 1) === 1; let body = thick;
  if (up && plain) { const H = (sh.holes || []).map(flat), A = area(ring) - H.reduce((s, h) => s + area(h), 0), P = round(ring) + H.reduce((s, h) => s + round(h), 0); body = Math.min(thick, (2 * A) / P); }
  const mid = [0, 1].map((k) => (Math.min(...ring.map((p) => p[k])) + Math.max(...ring.map((p) => p[k]))) / 2); q = { thick, long, dir, body, z0: f.z0, z1: f.z1, high: f.z1 - f.z0, mid, plain }; seen.set(sh, q); return q;
}
// does it lie in a wall: along it, and no further from its middle line than the wall is thick
function inWall(s, q) {
  return Object.values(s.walls || {}).some((w) => { const L = centerline(w); for (let i = 1; i < L.length; i++) { const a = L[i - 1].map((x) => x * CELL_IN), b = L[i].map((x) => x * CELL_IN), l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 1e-6) continue; const t = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], d = [q.mid[0] - a[0], q.mid[1] - a[1]], along = d[0] * t[0] + d[1] * t[1]; if (Math.abs(t[0] * q.dir[1] - t[1] * q.dir[0]) < 0.1 && along > -1 && along < l + 1 && Math.abs(d[1] * t[0] - d[0] * t[1]) <= wallT(w) * CELL_IN / 2 + q.thick / 2 + 1) return true; } return false; });
}
// What a shape stands in for, or null
// (a chimney with a flue in it is a chimney)
export function standsFor(s, sh) {
  if (sh.cut || sh.hide || sh.slope || sh.join || (sh.chimney && sh.holes?.length)) return null; const as = sh.as || 'mass', q = sizeOf(sh); if (!['mass', 'wall', 'column', 'panel'].includes(as)) return null;
  if (as === 'column') return 'column'; if (as === 'wall') return q.plain ? 'wall' : null;      // a wall that leans, twists or tapers is what a shape is for
  const top = as === 'mass' && q.long <= STACK ? roofAt(s, q.mid) : null; if (top != null && q.z0 < top && q.z1 > top + 6) return 'chimney';
  if (q.thick <= PANE && q.high >= 12 && q.long >= 12) { if (sh.mat === 'glass') return 'window'; if (inWall(s, q)) return 'door'; }
  if (as === 'panel') return null;
  if (q.high >= STOREY && q.long <= POST && q.high >= 3 * q.long) return 'column';
  if (q.plain && q.body <= THIN && q.high >= STOREY && q.long >= 24 && q.long >= 3 * q.body) return 'wall';
  return null;
}
// All of them on a level: [{ kind, ids, msg }], one line for each kind
export function standIns(s) {
  const by = new Map(); for (const sh of Object.values(s.shapes || {})) { const k = standsFor(s, sh); if (k) by.set(k, [...(by.get(k) || []), sh.id]); }
  return [...by].map(([kind, ids]) => { const [one, more, then] = SAYS[kind]; return { kind, ids, msg: `${ids.length > 1 ? more : one} ${then}` }; });
}
