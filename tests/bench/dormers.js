// dormers.js (bench): roofs that stand on a roof (src/dormer.js), many of them at random, looked at as a whole house: are the roofs one good roof, is every wall of a dormer shut between the slope it
// stands on and its own roof, and does no line of sight get out of a room? Test data, no houses.
import { check, linesSay, through, rect } from './roofs.js';
import { baseState, applyOp, OPEN_SITE } from '../../src/model.js';
import { analyze } from '../../src/analyze.js';
import { outlinesOf } from '../../src/follow.js';
import { dormerAt, upOf, settled, frontOf, dormersOf } from '../../src/dormer.js';
import { cutLevel, shapesOf } from '../../src/carve.js';
import { builtLevel, raised } from '../../src/built.js';
import { exactly } from '../../src/solids.js';
import { common, minus } from '../../src/csg.js';
import { closed, volume } from '../../src/loft.js';
import { linesUnder } from '../../src/roofs.js';

const X = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], D = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], vol = (L) => L.reduce((a, m) => a + (m.say || !m.t.length ? 0 : volume(m)), 0);
// all that is built of a level: { walls: [mesh...], ups: [{ u, K, list }], roofs }
export const built = (s, A = analyze(s)) => exactly(() => { const h = s.clearH ?? null, K = cutLevel(s, A.geo, h), b = builtLevel(A.geo, h, K?.fit), walls = b.list.map((p) => (K ? K.wall(p.mesh, p.ids) : p.mesh)); return { A, walls, ups: upOf(s).map((u) => { const k = cutLevel(s, u.geo, null), q = builtLevel(u.geo, null, k?.fit); return { u, K: k, list: q.list.map((p) => (k ? k.wall(p.mesh, p.ids) : p.mesh)) }; }), roofs: shapesOf(s).bodies.map((q) => q.mesh) }; });
// Lines go out from the rooms and from inside every dormer, level and upwards all round; each has to meet a wall or a roof. { rays, out, some }
export function leaks(s, B = built(s), n = 700) {
  const tri = [], from = [], A = B.A, out = []; let rays = 0; for (const m of [...B.walls, ...B.ups.flatMap((u) => u.list), ...B.roofs]) for (const t of m.t) { const [p, q, r] = t.map((i) => m.v[i]); tri.push([p, sub(q, p), sub(r, p)]); }
  for (const r of A.rooms.filter((r) => !r.out)) for (const f of [0.12, 0.5, 0.88]) { const c = r.cells[Math.floor(r.cells.length * f)]; from.push([((c % A.W) + 0.5 + A.ox) * 6, (Math.floor(c / A.W) + 0.5 + A.oy) * 6, 12]); }
  for (const { u } of B.ups.filter((q) => !q.u.para)) { const q = frontOf(u.sh), t = u.sh.slope.stands.wall; for (const [x, y] of [[0, t + 3], [q.w / 2 - t - 3, t + 6], [-q.w / 2 + t + 3, t + 6]]) from.push([q.M[0] + q.d[0] * x - q.o[0] * y, q.M[1] + q.d[1] * x - q.o[1] * y, u.foot + u.sh.slope.stands.h - 3], [q.M[0] + q.d[0] * x - q.o[0] * y, q.M[1] + q.d[1] * x - q.o[1] * y, u.foot + u.sh.slope.stands.h * 0.55 + (y * (u.p || 0)) / 12]); }
  for (const o of from) for (let i = 0; i < n; i++) { const up = 1 - (1.35 * (i + 0.5)) / n, t = i * 2.399963, w = Math.sqrt(1 - up * up), d = [w * Math.cos(t), w * Math.sin(t), up]; if (up < 0) continue; rays++; let hit = false; for (const [a, u, v] of tri) { const p = X(d, v), e = D(u, p); if (Math.abs(e) < 1e-12) continue; const q = sub(o, a), l = D(q, p) / e; if (l < 0 || l > 1) continue; const g = X(q, u), m = D(d, g) / e; if (m < 0 || l + m > 1) continue; if (D(v, g) / e > 1e-6) { hit = true; break; } } if (!hit) out.push([...o, ...d].map((x) => Math.round(x * 100) / 100)); }
  return { rays, out: out.length, some: out.slice(0, 3) };
}
// the walls of the dormers: closed, in no roof, and from the slope to their own roof without a gap. [what is wrong...]
export function fitted(s, B = built(s)) {
  const bad = []; for (const { u, list } of B.ups) {
    if (!list.length) bad.push(`${u.id} has no walls`); for (const m of list) { if (!closed(m) || !(volume(m) > 0)) bad.push(`${u.id}: a wall is not closed`); const in_ = vol(B.roofs.map((r) => common(m, r))); if (in_ > 2) bad.push(`${u.id}: ${Math.round(in_)} cu in of its walls stand in a roof`); }
    // straight up through the walls, a hair inside each face: roof, wall, roof, and nothing open between them
    for (const g of u.geo.walls.values()) { const { x1, y1, x2, y2 } = g.w, l = Math.hypot(x2 - x1, y2 - y1), e = [(x2 - x1) / l, (y2 - y1) / l]; for (let k = 0; k < 9; k++) for (const o of [-0.45, 0, 0.45]) { const a = (l * (k + 0.53)) / 9.2, p = [(x1 + e[0] * a - e[1] * o * g.t) * 6, (y1 + e[1] * a + e[0] * o * g.t) * 6], W = list.flatMap((m) => through(m, ...p)), R = B.roofs.flatMap((m) => through(m, ...p)); const all = [...W, ...R].sort((x, y) => x[0] - y[0]); if (!all.length) { bad.push(`${u.id}: nothing over its wall`); continue; } let z = all[0][1]; for (const q of all.slice(1)) { if (q[0] > z + 0.1) { bad.push(`${u.id}: ${(q[0] - z).toFixed(1)} in open at ${p.map(Math.round)}, ${Math.round(z)} in up, in ${g.id}`); break; } z = Math.max(z, q[1]); } } }
  } return [...new Set(bad)].slice(0, 6);
}
const ids = (k) => ({ roof: `d${k}`, walls: [`d${k}f`, `d${k}r`, `d${k}l`] });
// a house of one room with a roof on it: the state
export function house(w, d, z, slope, t = 6) {
  const s = baseState(OPEN_SITE); s.clearH = z; const W = (id, a, b) => applyOp(s, { t: 'addWall', id, x1: a[0], y1: a[1], x2: b[0], y2: b[1], thick: t }), [x0, y0, x1, y1] = [t / 12, t / 12, w / 6 - t / 12, d / 6 - t / 12]; W('s', [x0, y0], [x1, y0]); W('e', [x1, y0], [x1, y1]); W('n', [x1, y1], [x0, y1]); W('w', [x0, y1], [x0, y0]);
  applyOp(s, { t: 'addShape', id: 'a', shape: { make: 'extrude', as: 'roof', at: { o: [0, 0, z], u: [1, 0, 0], v: [0, 1, 0] }, profile: { pts: rect(0, 0, w, d).map((p) => ({ p })) }, slope: { ...slope, on: ['s', 'e', 'n', 'w'] } } }); return s;
}
const SIDES = { gable: { 0: null, 2: { meets: true } }, hip: { 2: { meets: true } }, shed: { 1: null, 3: null, 2: { meets: true } } };
// put one on: null, or why not
export function put(s, k, a, b, how, kind = 'gable') {
  let q = dormerAt(s.shapes.a, a, b, ids(k), how); if (q.say) return q.say; const ops = kind === 'gable' ? q.ops : q.ops.map((o) => (o.t === 'addShape' ? { ...o, shape: { ...o.shape, slope: { ...o.shape.slope, by: SIDES[kind] } } } : o)), t = structuredClone({ ...s, shapes: undefined }); t.shapes = { ...s.shapes }; for (const o of ops) applyOp(t, o); const r = settled(t, null); if (r.say) return r.say; for (const o of [...ops, ...r.ops]) applyOp(s, o); return null;
}
// everything that is asked of one house: [what is wrong...]
export function sound(s) { s = { ...s, wins: Object.fromEntries(Object.entries(s.wins || {}).filter(([, o]) => !s.walls[o.wall]?.stands)) };      // its windows are shut: one looks out through glass
  const B = built(s), L = Object.values(s.shapes), c = check(L, 26), bad = [...c.bad, ...fitted(s, B)], ls = linesSay(L); if (ls) bad.push(ls); const q = leaks(s, B); if (q.out) bad.push(`${q.out} of ${q.rays} lines of sight get out, e.g. ${JSON.stringify(q.some[0])}`); return bad; }
// n houses with one to four dormers each -> { houses, dormers, good, said: { words: n }, wrong: [{ bad, how }], kinds }
export function run(n = 60, seed = 11) {
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, G = (a, b, k = 1) => a + Math.floor(rnd() * ((b - a) / k + 1)) * k, out = { houses: 0, dormers: 0, good: 0, said: {}, wrong: [], kinds: {}, mains: {} };
  while (out.dormers < n) {
    const w = G(28, 50) * 12, d = G(20, 32) * 12, z = G(84, 120, 6), main = ['gable', 'hip', 'shed', 'bent'][G(0, 3)], pitch = G(main === 'shed' ? 3 : 6, main === 'shed' ? 8 : 14), by = main === 'gable' ? { 1: null, 3: null } : main === 'shed' ? { 1: null, 2: null, 3: null } : main === 'bent' ? { 0: { p: [[0, 18], [60, 7]] }, 1: null, 2: { p: [[0, 18], [60, 7]] }, 3: null } : {}, s = house(w, d, z, { pitch, over: G(0, 3) * 6, thick: G(5, 11, 2), by }), how = []; let k = 0;
    for (let i = G(1, 4); i > 0; i--) { const wide = G(30, 120, 3), side = main === 'shed' ? 0 : G(0, 1) * 2, x = G(wide / 2 + 6, w - wide / 2 - 6), f = G(0, d / 3), kind = ['gable', 'gable', 'hip', 'shed'][G(0, 3)], p = kind === 'shed' ? G(1, 5) : G(4, 14), y = side ? d - f : f, q = { pitch: p, over: G(0, 2) * 4, thick: G(4, 9), wall: G(4, 8), h: G(14, 60, 2) }, no = put(s, k, [x - wide / 2, y], [x + wide / 2, y], q, kind); if (no) { out.said[no] = (out.said[no] || 0) + 1; continue; } how.push({ kind, wide, side, x, f, ...q }); out.kinds[kind] = (out.kinds[kind] || 0) + 1; k++; }
    if (!k) continue; out.houses++; out.dormers += k; out.mains[main] = (out.mains[main] || 0) + 1; let bad; try { bad = sound(s); } catch (e) { bad = [`${e.message} ${e.stack?.split('\n')[1]}`]; } if (bad.length) out.wrong.push({ bad, main, w, d, z, slope: s.shapes.a.slope, how }); else out.good++;
  } return out;
}
// The control: one dormer without one of its cheeks, and one that is not let into the roof. The checks have to see both
export function control() {
  const S = () => { const s = house(480, 312, 96, { pitch: 9, over: 12, thick: 8, by: { 1: null, 3: null } }); put(s, 0, [180, 40], [264, 40], { pitch: 9, over: 6, thick: 6, wall: 6, h: 40 }); return s; }, good = sound(S()), a = S(); delete a.walls.d0r; const b = S(); b.shapes.d0 = { ...b.shapes.d0, at: { ...b.shapes.d0.at, o: [0, 0, b.shapes.d0.at.o[2] + 6] } }; return { good, cheek: sound(a), lifted: sound(b) };
}
