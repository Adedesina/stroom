// follow.js: a roof and the walls it rests on (2026-12-22). A roof that was put over walls says which: slope.on: [wall ids]. When those walls move, its outline and its height go with
// them, in the same step. It lets go of them when its own outline is drawn otherwise, or when it is carried off without them. Its walls rise to its underside (carve.js, headsOf), so
// that nothing stays open under a gable. What follows is written into the step itself: a saved drawing plays back without any of this.
import { solveWalls, closest, wallHs, ringArea, CELL_IN } from './walls.js';
import { footprint } from './levels.js';
import { frameOf, flat } from './shapes.js';

const tidy = (x) => Math.round(x * 1e5) / 1e5 + 0, far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), rests = (sh) => sh?.slope?.on?.length > 0;
// an outline without the points that lie in one line with their neighbours
export const straight = (r) => r.filter((q, i) => { const a = r[(i + r.length - 1) % r.length], b = r[(i + 1) % r.length], l = far(a, b); return l < 1e-6 || Math.abs((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0])) / l > 1e-3; });
// how high the walls stand, up to the slab over them. A roof sits on the highest
export const topOf = (s, w) => Math.min(wallHs(s, w), s.clearH ?? Infinity);
const seatOf = (s, ids) => Math.max(...ids.map((id) => topOf(s, s.walls[id])));
// The outer outlines of walls that close round something, in inches, and which walls make each: [{ ring, ids, z }]
export function outlinesOf(s, geo) {
  return footprint(geo).filter((r) => r.length > 2).map((r) => { const R = [...r, r[0]], ids = [...geo.walls.values()].filter((g) => s.walls[g.id] && g.w?.kind !== 'guard' && [...g.rings, ...(g.openings || []).flatMap((o) => o.rings || [])].some((q) => q.some((a, i) => { const b = q[(i + 1) % q.length]; return far(a, b) > 0.15 && [0.25, 0.75].every((t) => closest(R, [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]).d < 0.01); }))).map((g) => g.id); const own = [...geo.walls.values()].filter((g) => ids.includes(g.id)).reduce((a, g) => a + g.rings.reduce((x, q) => x + Math.abs(ringArea(q)), 0), 0); return ids.length && Math.abs(ringArea(r)) > own * 1.3 ? { ring: straight(r).map((p) => [p[0] * CELL_IN, p[1] * CELL_IN]), ids, z: seatOf(s, ids) } : null; }).filter((q) => q && q.ring.length > 2);
}
const solved = (s, ids) => { const walls = Object.fromEntries(ids.filter((id) => s.walls[id]).map((id) => [id, s.walls[id]])); if (!Object.keys(walls).length) return []; const q = { ...s, shell: { ...s.shell, open: true }, walls }; return outlinesOf(q, { walls: solveWalls(q).walls }); };
const same = (P, Q, e = 0.05) => P.length === Q.length && P.every((p) => Q.some((q) => far(p, q) < e));
const world = (sh) => { const F = frameOf(sh); return flat(sh.profile).map(([a, b]) => [F.o[0] + F.u[0] * a + F.v[0] * b, F.o[1] + F.u[1] * a + F.v[1] * b]); };
// The walls whose outline this one lies on: { ring, ids, z }, or null
export const under = (L, P) => L.find((q) => same(straight(P), q.ring, 1)) || null;

const best = (L) => L.reduce((m, q) => (!m || Math.abs(ringArea(q.ring)) > Math.abs(ringArea(m.ring)) ? q : m), null);
// The outline a roof should have on these walls now, its sides numbered as they were as far as they can be told apart: { profile, by }
function fitted(sh, ring) {
  const F = frameOf(sh), was = flat(sh.profile), to = ([x, y]) => { const a = x - F.o[0], b = y - F.o[1]; return [a * F.u[0] + b * F.u[1], a * F.v[0] + b * F.v[1]]; }; let P = ring.map(to); if ((ringArea(P) > 0) !== (ringArea(was) > 0)) P.reverse();
  const by = sh.slope.by || {}, n = P.length, turned = (k) => P.map((_, i) => P[(i + k) % n]);
  if (n === was.length) { let k = 0, m = Infinity; for (let i = 0; i < n; i++) { const c = turned(i).reduce((a, p, j) => a + far(p, was[j]), 0); if (c < m - 1e-9) { m = c; k = i; } } P = turned(k); return { P, by }; }
  // other corners than before: a side that was given a slope of its own hands it to the one that looks the same way, nearest to it
  const side = (R, i) => { const a = R[i], b = R[(i + 1) % R.length], l = far(a, b) || 1; return { d: [(b[0] - a[0]) / l, (b[1] - a[1]) / l], m: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }; }, out = {}; for (const [e, v] of Object.entries(by)) { const o = side(was, +e); let to_ = null, m = Infinity; for (let i = 0; i < n; i++) { const q = side(P, i); if (q.d[0] * o.d[0] + q.d[1] * o.d[1] < 0.97 || i in out) continue; const c = far(q.m, o.m); if (c < m) { m = c; to_ = i; } } if (to_ != null) out[to_] = v; } return { P, by: out };
}
// A step, with what it does to the roofs that rest on walls. after(op): the state it leads to
export function withRoofs(s, op, after) {
  const R = Object.values(s.shapes || {}).filter(rests); if (!R.length) return op; const t = after(op), more = [];
  for (const sh of R) {
    const n = t.shapes?.[sh.id]; if (!rests(n)) continue; const L0 = solved(s, sh.slope.on), a = best(L0); let b = best(solved(t, n.slope.on)), P0 = world(sh), P1 = world(n); const loose = () => { const { on, ...q } = n.slope; more.push({ t: 'setShape', id: sh.id, set: { slope: q } }); };
    if (!b) { const all = outlinesOf(t, { walls: solveWalls({ ...t, shell: { ...t.shell, open: true } }).walls }).find((q) => q.ids.some((id) => n.slope.on.includes(id))); if (!all) { if (!n.slope.on.some((id) => t.walls[id])) loose(); continue; } b = all; }
    const fits = same(P1, b.ring), moved = !a || !same(a.ring, b.ring), dz = a ? b.z - a.z : 0, o = frameOf(n).o;
    if (!fits && !moved && same(P0, a.ring, 1)) { loose(); continue; }      // it was drawn otherwise, or carried off
    if (!fits && !moved) continue; const set = {}; if (!fits) { const q = fitted(n, b.ring), { by, ...rest } = n.slope; set.profile = { pts: q.P.map((p) => ({ p: [tidy(p[0]), tidy(p[1])] })) }; if (JSON.stringify(by || {}) !== JSON.stringify(q.by)) set.slope = { ...rest, ...(Object.keys(q.by).length ? { by: q.by } : {}) }; }
    if (Math.abs(dz) > 0.01 && Math.abs(o[2] - frameOf(sh).o[2]) < 1e-6) { const F = frameOf(n); set.at = { o: [F.o[0], F.o[1], tidy(F.o[2] + dz)], u: [...F.u], v: [...F.v] }; }
    if (b.ids.some((id) => !n.slope.on.includes(id))) set.slope = { ...(set.slope || n.slope), on: b.ids }; if (Object.keys(set).length) more.push({ t: 'setShape', id: sh.id, set });
  }
  return more.length ? { t: 'batch', ops: [...(op.t === 'batch' ? op.ops : [op]), ...more], ...(op.label ? { label: op.label } : {}) } : op;
}
