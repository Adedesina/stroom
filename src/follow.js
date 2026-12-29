// follow.js: a roof and the walls it rests on (2026-12-22). A roof that was put over walls says which: slope.on: [wall ids]. When those walls move, its outline and its height go with
// them, in the same step. It lets go of them when its own outline is drawn otherwise, or when it is carried off without them. Its walls rise to its underside (carve.js, fitOf), so
// that nothing stays open under a gable. What follows is written into the step itself: a saved drawing plays back without any of this.
import { solveWalls, closest, wallT, wallHs, pastBy, ringArea, union, difference, floorOf, CELL_IN } from './walls.js';
import { ABOVE } from './model.js';
import { footprint } from './levels.js';
import { enclosure } from './spaces.js';
import { frameOf, flat, inSpace, bentRoof } from './shapes.js';
import { outward, sideOf, withSide } from './slope.js';
import { against as beside, into } from './roofs.js';

const tidy = (x) => Math.round(x * 1e5) / 1e5 + 0, far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), rests = (sh) => sh?.slope?.on?.length > 0 && !sh.slope.stands;      // what stands on another roof goes by that one (dormer.js)
// an outline without the points that lie in one line with their neighbours
export const straight = (r) => r.filter((q, i) => { const a = r[(i + r.length - 1) % r.length], b = r[(i + 1) % r.length], l = far(a, b); return l < 1e-6 || Math.abs((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0])) / l > 1e-3; });
// an outline without its jogs of less than an inch, where a thin wall goes on from a thick one: the eave runs straight on, along the outer of the two
const JOG = 1 / CELL_IN;
export function evened(r, most = JOG, only = null, least = most) {
  let p = r; const sub = (a, b) => [a[0] - b[0], a[1] - b[1]], X = (a, b) => a[0] * b[1] - a[1] * b[0], D = (a, b) => a[0] * b[0] + a[1] * b[1], meet = (a, u, b, w) => { const k = X(u, w); return Math.abs(k) < 1e-6 * Math.hypot(...u) * Math.hypot(...w) ? null : [0, 1].map((x) => a[x] + (u[x] * X(sub(b, a), w)) / k); };
  for (let i = 0; i < p.length && p.length > 4;) {
    const n = p.length, [z, a, b, c, d, e] = [-2, -1, 0, 1, 2, 3].map((k) => p[(i + k + n) % n]), u = sub(b, a), w = sub(d, c), l = Math.hypot(...u) * Math.hypot(...w), s = Math.sign(ringArea(p));
    if (far(b, c) > most || far(a, b) <= least || far(c, d) <= least || D(u, w) < 0.9999 * l || (only && !only(b, c))) { i++; continue; }
    const out = X(u, sub(c, b)) * s < 0, q = out ? meet(z, sub(a, z), c, w) : meet(e, sub(d, e), b, u); if (!q || far(q, out ? a : d) > most * 2) { i++; continue; }      // out: the second of the two lies further out
    p = p.map((v) => (v === (out ? a : d) ? q : v)).filter((v) => v !== b && v !== c).filter((v, j, L) => far(v, L[(j + 1) % L.length]) > 1e-6); i = 0;      // two jogs in a row leave two corners in one place: that is one
  }
  return p;
}
// how high the walls stand, up to the slab over them. A roof sits on the highest
export const topOf = (s, w) => Math.min(wallHs(s, w), (s.clearH ?? Infinity) + pastBy(s, w));
const seatOf = (s, ids) => Math.max(...ids.map((id) => topOf(s, s.walls[id])));
// The outer outlines of walls that close round something, in inches, and which walls make each: [{ ring, ids, z }]
const along = (g, R, least = 0.15) => [...g.rings, ...(g.openings || []).flatMap((o) => o.rings || [])].some((q) => q.some((a, i) => { const b = q[(i + 1) % q.length]; return far(a, b) > least && [0.25, 0.75].every((t) => closest(R, [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]).d < 0.01); })), big = (r) => Math.abs(ringArea(r));
const inches = (r) => evened(straight(r)).map((p) => [p[0] * CELL_IN, p[1] * CELL_IN]);
function wholeOf(s, geo) {
  return footprint(geo).filter((r) => r.length > 2).map((r) => { const R = [...r, r[0]], ids = [...geo.walls.values()].filter((g) => s.walls[g.id] && g.w?.kind !== 'guard' && along(g, R)).map((g) => g.id); const own = [...geo.walls.values()].filter((g) => ids.includes(g.id)).reduce((a, g) => a + g.rings.reduce((x, q) => x + big(q), 0), 0); return ids.length && big(r) > own * 1.3 ? { ring: inches(r), ids, z: seatOf(s, ids), cells: r } : null; }).filter((q) => q && q.ring.length > 2);
}
// ---------- walls of different heights (docs/geometry/ROOFS.md, 1.4) ----------
// Rooms that stand out from the house with outer walls lower than those beside them have a roof of their own, which runs into the higher part. Of the rest, a side over lower walls only starts lower: its slope goes
// on further down, and the ridge stays one ridge. Wings of one height stay one outline.
const holds = (r, [x, y]) => { let c = false; r.forEach((a, i) => { const b = r[(i + 1) % r.length]; if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) c = !c; }); return c; }, holdsAny = (R, p) => R.filter((r) => holds(r, p)).length % 2 === 1;
const bodies = (g) => [...g.rings, ...(g.openings || []).flatMap((o) => o.rings || [])].filter((r) => big(r) > 1e-6), wall = (w, g) => w && g.w?.kind !== 'guard';
// what is beyond each stretch of the walls of a room: { ring, sides: [{ g: the wall, way: the direction out, to: 'out' | the number of another room | null }] }
function roomsOf(s, geo, cells) {
  const W = [...geo.walls.values()].filter((g) => wall(s.walls[g.id], g)), all = union(W.flatMap(bodies)), side = Math.sign(ringArea(all.reduce((m, r) => (big(r) > big(m) ? r : m), all[0]))), R = all.filter((r) => Math.sign(ringArea(r)) !== side && big(r) > 4).filter((r) => holds(cells, mid(r))), on = (g, p) => bodies(g).some((r) => holds(r, p));
  return R.map((ring) => { const way = Math.sign(ringArea(ring)), sides = [], thick = []; ring.forEach((a, i) => {
    const b = ring[(i + 1) % ring.length], l = far(a, b) || 1, o = [((b[1] - a[1]) / l) * way, (-(b[0] - a[0]) / l) * way]; let best = null; for (const t of l > 0.4 ? [0.5, 0.12, 0.88] : [0.5]) { const m = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], g = W.find((q) => on(q, [m[0] + o[0] * 0.03, m[1] + o[1] * 0.03])); if (!g) continue; best ??= g; if (l < 0.4) continue; const p = [m[0] + o[0] * (g.t + 0.1), m[1] + o[1] * (g.t + 0.1)], k = R.findIndex((r) => r !== ring && holds(r, p)); sides.push({ g, way: o, to: !holds(cells, p) ? 'out' : k >= 0 ? k : null }); } thick.push(best?.t ?? 0); });
    return { ring, sides, grown: outward(ring, thick) || null }; });
}
// a place inside an outline
function mid(r) { const c = [0, 1].map((k) => r.reduce((a, p) => a + p[k], 0) / r.length); if (holds(r, c)) return c; for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length], l = far(a, b); if (l < 0.2) continue; for (const k of [1, -1]) { const p = [(a[0] + b[0]) / 2 - ((b[1] - a[1]) / l) * 0.08 * k, (a[1] + b[1]) / 2 + ((b[0] - a[0]) / l) * 0.08 * k]; if (holds(r, p)) return p; } } return c; }
// the parts of one house, the highest first: [[ring in cells...]...], or null where it is all one
export function partsByHeight(s, geo, cells) {
  const tops = new Set([...geo.walls.values()].filter((g) => wall(s.walls[g.id], g)).map((g) => Math.round(topOf(s, s.walls[g.id]) * 2) / 2)); if (tops.size < 2) return null;
  const R = roomsOf(s, geo, cells); if (R.length < 2 || R.some((r) => !r.grown)) return null; const group = R.map((_, i) => i), top = R.map((r) => { const o = r.sides.filter((q) => q.to === 'out'); return o.length ? Math.max(...o.map((q) => topOf(s, s.walls[q.g.id]))) : null; }), beside = (i) => [...new Set(R[i].sides.map((q) => q.to).filter((k) => typeof k === 'number'))], put = (a, b) => { const x = group[a], y = group[b]; group.forEach((g, i) => { if (g === x) group[i] = y; }); }, high = (g) => Math.max(...group.map((x, i) => (x === g ? top[i] ?? -Infinity : -Infinity)));
  // rooms beside each other with outer walls of one height go together; one with no outer wall goes with the highest beside it
  R.forEach((_, i) => { for (const k of beside(i)) if (top[i] != null && top[k] != null && Math.abs(top[i] - top[k]) < 0.5) put(i, k); });
  for (let n = 0; n < R.length; n++) for (let i = 0; i < R.length; i++) if (high(group[i]) === -Infinity) { const k = beside(i).filter((q) => group[q] !== group[i]).sort((a, b) => high(group[b]) - high(group[a]))[0]; if (k != null) put(i, k); }
  // one that looks out one way only stands in the row of the others: it is under their roof, whose side starts lower there
  for (let more = true; more; ) { more = false; for (const g of new Set(group)) { const me = group.flatMap((x, i) => (x === g ? [i] : [])), ways = []; for (const i of me) for (const q of R[i].sides) if (q.to === 'out' && !ways.some((w) => w[0] * q.way[0] + w[1] * q.way[1] > 0.7)) ways.push(q.way); const next = me.flatMap(beside).filter((k) => group[k] !== g && high(group[k]) > high(g)); if (ways.length < 2 && next.length) { put(me[0], next.sort((a, b) => high(group[b]) - high(group[a]))[0]); more = true; break; } } }
  const G = [...new Set(group)]; if (G.length < 2) return null; const area = (g) => group.reduce((a, x, i) => a + (x === g ? big(R[i].ring) : 0), 0), out = []; let had = [];
  for (const g of G.sort((a, b) => high(b) - high(a) || area(b) - area(a))) { const mine = union(R.filter((_, i) => group[i] === g).map((r) => (ringArea(r.grown) < 0 ? [...r.grown].reverse() : r.grown))), sign = Math.sign(ringArea(mine.reduce((m, r) => (big(r) > big(m) ? r : m), mine[0]))), left = had.length ? difference(mine, had) : mine; for (const r of left) if (Math.sign(ringArea(r)) === sign && big(r) > 4) out.push(r); had = union([...had, ...mine]); }
  return out.length > 1 ? out : null;
}
// Where a wall of the house goes on past its corner as the wall of a lower part, the outline of that part has a jog as deep as the wall is thick. The roof's side runs straight on instead, along the outer of the two
const DEEP = 16, flush = (ring, others) => { const g = Math.sign(ringArea(ring)) || 1; return evened(ring, DEEP, (b, c) => { const l = far(b, c) || 1, m = [(b[0] + c[0]) / 2 + ((c[1] - b[1]) / l) * g * 1.5, (b[1] + c[1]) / 2 - ((c[0] - b[0]) / l) * g * 1.5]; return others.some((r) => holds(r, m)); }, 1); };
// Which sides of an outline (inches) lie against these others (inches): the outline with a corner where that begins or ends within a side, and by: { side: { meets: true } }
export function against(ring, others) {
  const P = [], by = {}, n = ring.length, g = Math.sign(ringArea(ring)) || 1; ring.forEach((a, i) => {
    const b = ring[(i + 1) % n], l = far(a, b) || 1, d = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], o = [d[1] * g, -d[0] * g], at = (t) => [a[0] + d[0] * t + o[0] * 1.5, a[1] + d[1] * t + o[1] * 1.5], cuts = [0, l, ...others.flatMap((r) => r.flatMap((p) => { const x = (p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1], y = (p[0] - a[0]) * o[0] + (p[1] - a[1]) * o[1]; return y < 1 && y > -DEEP && x > 6 && x < l - 6 ? [x] : []; }))].sort((x, y) => x - y), L = [];
    for (let k = 0; k + 1 < cuts.length; k++) { if (cuts[k + 1] - cuts[k] < 1) continue; const m = others.some((r) => holds(r, at((cuts[k] + cuts[k + 1]) / 2))); if (!L.length || L.at(-1).m !== m) L.push({ t: cuts[k], m }); }
    for (const q of L) { const e = P.push(q.t ? [a[0] + d[0] * q.t, a[1] + d[1] * q.t] : a) - 1; if (q.m) by[e] = { meets: true }; }
  }); return { P, by };
}
// How high the walls under each side stand, compared with z: { side: how much lower }. ids: only these walls. others: [{ ring, z }], the other parts. A wall
// between two parts that is no higher than those of the lower one is no eave of the higher one: it goes up to its roof
function starts(s, geo, P, z, ids, others = []) {
  const out = {}, n = P.length, w = Math.sign(ringArea(P)) || 1; P.forEach((a, i) => { const b = P[(i + 1) % n], l = far(a, b) || 1, m = [(a[0] + b[0]) / 2 + ((b[1] - a[1]) / l) * w * DEEP, (a[1] + b[1]) / 2 - ((b[0] - a[0]) / l) * w * DEEP]; const by = others.filter((o) => holds(o.ring, m)); const R = [a, b].map((p) => [p[0] / CELL_IN, p[1] / CELL_IN]), L = ids.filter((id) => geo.walls.has(id) && s.walls[id] && onLine(geo.walls.get(id), R)).map((id) => topOf(s, s.walls[id])); if (!L.length) return; const d = Math.max(...L) - z; if (by.some((o) => d < 0 && z + d < o.z + 0.01)) return; if (Math.abs(d) > 0.01) out[i] = tidy(d); }); return out;
}
// a wall with a face that lies on this line, an inch off at most, for more than its own thickness
const onLine = (g, [a, b]) => { const l = far(a, b) || 1, d = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], at = (p) => [(p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1], Math.abs((p[1] - a[1]) * d[0] - (p[0] - a[0]) * d[1])]; return bodies(g).some((r) => r.some((p, i) => { const x = at(p), y = at(r[(i + 1) % r.length]); return x[1] < JOG && y[1] < JOG && Math.min(l, Math.max(x[0], y[0])) - Math.max(0, Math.min(x[0], y[0])) > Math.min(g.t * 1.2, l / 2); })); };
// ---------- courts ----------
// A room that is open to the sky has no roof: a roof over the walls round it has a hole there, along the faces of the walls that look into the court, with eaves of its own. Those walls carry it as the outer ones do.
// [{ ring (inches), ids }], inside this outline (inches)
function courtsOf(s, geo, within) {
  const at = Object.values(s.rooms || {}).filter((r) => r.sky); if (!at.length) return []; const G = { walls: new Map([...geo.walls].filter(([id, g]) => s.walls[id] && !s.walls[id].stands && g.w?.kind !== 'guard')) }, out = []; if (!G.walls.size) return out;
  for (const r of at) { const [q] = enclosure(G, [[r.x, r.y]]).filter((q) => holds(q, [r.x, r.y])); if (!q) continue; const c = mid(q), ring = straight(q).map((p) => [p[0] * CELL_IN, p[1] * CELL_IN]); if (ring.length > 2 && holds(within, [c[0] * CELL_IN, c[1] * CELL_IN]) && !out.some((o) => same(o.ring, ring))) out.push({ ring, ids: [...G.walls.values()].filter((g) => along(g, [...q, q[0]])).map((g) => g.id) }); }
  return out;
}
const floorGeo = (s) => geoOf(s, Object.keys(s.walls).filter((id) => !s.walls[id].stands)).geo, skies = (s) => Object.values(s.rooms || {}).some((r) => r.sky);
const holed = (q, L) => (L.length ? { ...q, holes: [...(q.holes || []), ...L.map((c) => c.ring)], ids: [...new Set([...q.ids, ...L.flatMap((c) => c.ids)])] } : q);
// ---------- a floor above ----------
// s[ABOVE]: the outline of the floor over this one, in cells (app.js). A roof covers only what no floor covers. Where that floor begins the outline stops, and that side runs against the wall there as a low wing runs
// against the house: it stands up, has no eave and no parapet. A floor all round inside leaves a ring: its inner outline runs against the walls the same way
const turnedOn = (r) => (ringArea(r) < 0 ? [...r].reverse() : r), inchesOf = (r) => r.map((p) => [p[0] * CELL_IN, p[1] * CELL_IN]), cellsOf = (r) => r.map((p) => [p[0] / CELL_IN, p[1] / CELL_IN]);
// a strip narrower than this along the floor above is the thickness of a wall that lines up with it, no roof
const LEFT = 18;
function openTo(s, q) {
  const U = (s[ABOVE] || []).filter((r) => r.length > 2 && big(r) > 1e-3); if (!U.length) return [q]; const all = union([turnedOn(cellsOf(q.ring))]), up = union(U.map(turnedOn)), left = difference(all, up); if (!left.length) return []; const sum = (R) => Math.abs(R.reduce((a, r) => a + ringArea(r), 0)); if (sum(all) - sum(left) < 0.25) return [q];
  const main = Math.sign(ringArea(left.reduce((m, r) => (big(r) > big(m) ? r : m)))), outer = left.filter((r) => Math.sign(ringArea(r)) === main), inner = left.filter((r) => Math.sign(ringArea(r)) !== main && big(r) > 1e-3);
  return outer.map((r) => ({ r, holes: inner.filter((h) => holds(r, mid(h))) })).filter(({ r, holes }) => { const l = r.reduce((a, p, i) => a + far(p, r[(i + 1) % r.length]), 0), a = big(r) - holes.reduce((x, h) => x + big(h), 0); return (a / (l / 2 + holes.reduce((x, h) => x + h.reduce((y, p, i) => y + far(p, h[(i + 1) % h.length]), 0) / 2, 0))) * CELL_IN > LEFT; })
    .map(({ r, holes }) => ({ ring: evened(straight(inchesOf(r))), holes: holes.map((h) => straight(inchesOf(h))).filter((h) => h.length > 2) })).filter((o) => o.ring.length > 2);
}
// does a wall lie under this outline for a foot or more of its length? It may go on under the floor above
const runs = (g, R) => bodies(g).some((q) => q.some((a, i) => { const b = q[(i + 1) % q.length], l = far(a, b), n = Math.ceil(l); if (l <= g.t * 1.1) return false; let on = 0, was = false; for (let k = 0; k <= n; k++) { const now = closest(R, [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]).d < 0.01; if (now && was) on += l / n; was = now; } return on >= Math.min(2, l * 0.4); }));
// one outline of the walls, as the parts of it that are open to the sky: [{ ring, holes, ids, z, by }]
function underSky(s, geo, q) {
  const L = openTo(s, q); if (L.length === 1 && L[0] === q) return L; const up = s[ABOVE].map(inchesOf); return L.map((o) => {
    const { P, by } = against(o.ring, up), C = cellsOf(P), R = C.flatMap((a, i) => (by[i] ? [] : [[a, C[(i + 1) % C.length]]])), on = q.ids.filter((id) => geo.walls.has(id) && R.some((e) => runs(geo.walls.get(id), e))), ids = on.length ? on : q.ids, z = seatOf(s, ids);      // the walls under its open sides carry it
    for (const [i, d] of Object.entries(starts(s, geo, P, z, ids))) if (!by[i]) by[i] = { p: [[d]] };
    o.holes.forEach((h, k) => h.forEach((_, i) => { by[`${k + 1}:${i}`] = { meets: true }; })); return { ring: P, ids, z, ...(o.holes.length ? { holes: o.holes } : {}), ...(Object.keys(by).length ? { by } : {}) };
  });
}
// The outlines a roof would be put on, one for each part of each house: [{ ring, ids, z, by }]. by: what is known of its sides before anyone has touched them: where it meets a higher part, and where it starts lower
export function outlinesOf(s, geo) { const L = partedOf(s, geo).flatMap((q) => underSky(s, geo, q)); return skies(s) ? L.map((q) => holed(q, courtsOf(s, geo, q.ring))) : L; }
function partedOf(s, geo) {
  return wholeOf(s, geo).flatMap((q) => {
    const make = (ring, ids, higher, all = higher) => { const z = seatOf(s, ids), { P, by } = higher.length ? against(flush(ring, higher), higher) : { P: ring, by: {} }; for (const [k, d] of Object.entries(starts(s, geo, P, z, ids, all))) if (!by[k]) by[k] = { p: [[d]] }; return { ring: P, ids, z, ...(Object.keys(by).length ? { by } : {}) }; };
    const L = partsByHeight(s, geo, q.cells), taken = new Set(), all = []; for (const r of L || []) { const R = [...r, r[0]], ids = [...geo.walls.values()].filter((g) => wall(s.walls[g.id], g) && !taken.has(g.id) && along(g, R, g.t * 1.1)).map((g) => g.id), ring = inches(r); if (!ids.length || ring.length < 3) return [make(q.ring, q.ids, [])]; all.push({ ring, ids, z: seatOf(s, ids) }); ids.forEach((id) => taken.add(id)); }
    if (!all.length) return [make(q.ring, q.ids, [])]; const out = []; for (const p of all) out.push(make(p.ring, p.ids, out.map((o) => o.ring), all.filter((o) => o !== p))); return out;
  });
}
const geoOf = (s, ids) => { const walls = Object.fromEntries(ids.filter((id) => s.walls[id]).map((id) => [id, s.walls[id]])), q = { ...s, shell: { ...s.shell, open: true }, walls }; return { q, geo: { walls: solveWalls(q).walls } }; };
const solved = (s, ids) => { if (!ids.some((id) => s.walls[id])) return []; const { q, geo } = geoOf(s, ids); return wholeOf(q, geo); };
const same = (P, Q, e = 0.05) => P.length === Q.length && P.every((p) => Q.some((q) => far(p, q) < e));
const world = (sh) => { const F = frameOf(sh); return flat(sh.profile).map(([a, b]) => [F.o[0] + F.u[0] * a + F.v[0] * b, F.o[1] + F.u[1] * a + F.v[1] * b]); };
// The walls whose outline this one lies on: { ring, ids, z }, or null
export const under = (L, P) => L.find((q) => same(straight(P), q.ring, 1)) || null;

// What a roof covers in this state: { ring, ids, z, others: the outlines it runs into }, or null. Walls that close by themselves say it all. Those of a part that runs into another close only together with the walls of
// that one, and the part is what is left of the two when the other is taken away
function groundOf(s, sh, roofs, memo = new Map(), busy = new Set()) {
  if (memo.has(sh.id)) return memo.get(sh.id); if (busy.has(sh.id)) return null; busy.add(sh.id); const on = sh.slope.on.filter((id) => s.walls[id]), one = best(solved(s, on)); let r = one && { ...one, others: [] };
  if (!r && on.length) { const O = roofs.filter((o) => o.id !== sh.id && rests(o) && beside(sh, o)), R = O.map((o) => { const q = groundOf(s, o, roofs, memo, busy); return q && { ...q, id: o.id }; }).filter(Boolean); if (R.length) { const cell = (q) => q.map((p) => [p[0] / CELL_IN, p[1] / CELL_IN]), round = (q) => (ringArea(q) < 0 ? [...q].reverse() : q), U = solved(s, [...new Set([...on, ...R.flatMap((q) => q.ids)])]), geo = geoOf(s, on).geo, no = union(R.map((q) => round(cell(q.ring))));
    const left = U.flatMap((u) => difference([round(u.cells)], no)).filter((q) => ringArea(q) > 4).map((q) => ({ q, n: on.filter((id) => geo.walls.has(id) && along(geo.walls.get(id), [...q, q[0]])).length })).sort((a, b) => b.n - a.n || big(b.q) - big(a.q))[0]; if (left?.n) { const z = seatOf(s, on), others = R.filter((q) => q.z > z + 0.01 || into(sh, s.shapes[q.id])).map((q) => q.ring);      // a lower part that leans on this one is no roof this one runs into
      r = { ring: flush(inches(left.q), others), ids: on, z, others }; } } }
  if ((s[ABOVE]?.length || drawnOver(s, sh).length) && on.length) r = clearedOf(s, sh, r) || r;
  busy.delete(sh.id); if (r || !busy.size) memo.set(sh.id, r); return r;
}
// the same where a floor lies over a part of the house: of what is open to the sky, the part this roof lies on
function clearedOf(s0, sh, r) {
  const s = { ...s0, [ABOVE]: [...(s0[ABOVE] || []), ...drawnOver(s0, sh)] };
  const { geo } = geoOf(s, Object.keys(floorOf(s).walls)), W = world(sh), me = [turnedOn(cellsOf(W))], q = (r ? underSky(s, geo, r) : outlinesOf(s, geo)).map((o) => ({ o, a: difference(me, difference(me, [turnedOn(cellsOf(o.ring))])).reduce((x, p) => x + ringArea(p), 0), n: o.ids.filter((id) => sh.slope.on.includes(id)).length })).filter((x) => x.n && Math.abs(x.a) > 1).sort((x, y) => Math.abs(y.a) - Math.abs(x.a))[0]?.o;
  return q ? { ...q, ids: r ? r.ids : sh.slope.on.filter((id) => s.walls[id]), others: [...(r?.others || []), ...s[ABOVE].map(inchesOf)] } : null;
}
// An outline drawn by hand (inches), without what a floor above covers of it: drawn to the middle of the wall up there it ends at its face
export function clearOf(s, P) { const L = openTo(s, { ring: P }); return L.length === 1 && !L[0].holes?.length ? L[0].ring : P; }
// An outline drawn by hand (inches) to the middle of the outer walls means the walls: each side that lies in one goes out to its face. rings: the outlines of the house
export function toFace(P, rings) {
  const g = Math.sign(ringArea(P)) || 1, off = P.map((a, i) => {
    const b = P[(i + 1) % P.length], l = far(a, b) || 1, d = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], o = [d[1] * g, -d[0] * g]; let out = 0;
    for (const r of rings) r.forEach((p, j) => { const q = r[(j + 1) % r.length], m = far(p, q); if (m < 1 || Math.abs((q[0] - p[0]) * d[1] - (q[1] - p[1]) * d[0]) / m > 1e-3) return; const x = (p[0] - a[0]) * o[0] + (p[1] - a[1]) * o[1], T = [p, q].map((c) => (c[0] - a[0]) * d[0] + (c[1] - a[1]) * d[1]); if (x > 0.01 && x < DEEP && Math.min(l, Math.max(...T)) - Math.max(0, Math.min(...T)) > l / 2) out = Math.max(out, x); }); return out; });
  return off.some((x) => x) ? outward(P, off) || P : P;
}
// Roofs drawn by hand over a part of the house, resting on no walls of their own: what they cover is covered, as by a floor. [outline in cells]. not: a roof that is asked about itself, and what it lies over does not count
export function drawnOver(s, not = null) {
  const me = not && [turnedOn(cellsOf(world(not)))], sum = (R) => Math.abs(R.reduce((a, r) => a + ringArea(r), 0)); return Object.values(s.shapes || {}).filter((sh) => sh !== not && sh.id !== not?.id && sh.as === 'roof' && sh.slope && !sh.cut && !sh.hide && !sh.slope.stands && !sh.slope.on?.some((id) => s.walls[id]) && !bends(sh) && Math.abs(frameOf(sh).n[2]) > 1 - 1e-6).map((sh) => turnedOn(cellsOf(world(sh)))).filter((r) => { if (!me) return true; const a = sum(me); return a - sum(difference(me, [r])) < a * 0.02; });
}
// Roofs that go in under the floor above, because that floor was added or changed after them: [{ id, all: is nothing of it left under the sky }]. An inch along a wall is no matter
export function underFloor(s) {
  const U = (s[ABOVE] || []).filter((r) => r.length > 2 && big(r) > 1e-3).map(turnedOn); if (!U.length) return []; const up = union(U), sum = (R) => Math.abs(R.reduce((a, r) => a + ringArea(r), 0));
  return Object.values(s.shapes || {}).filter((sh) => (sh.slope && !sh.cut && !sh.slope.stands && (rests(sh) || sh.as === 'roof') && !bends(sh)) || bentRoof(sh)).flatMap((sh) => { const F = frameOf(sh), no = (sh.holes || []).map((h) => turnedOn(flat(h).map((p) => { const q = inSpace(F, p[0], p[1]); return [q[0] / CELL_IN, q[1] / CELL_IN]; }))), me = [turnedOn(cellsOf(world(sh)))], it = no.length ? difference(me, no) : me, l = me[0].reduce((a, p, i) => a + far(p, me[0][(i + 1) % me[0].length]), 0), left = sum(difference(it, up)); return sum(it) - left > (l / CELL_IN) * 1 ? [{ id: sh.id, all: left < sum(it) * 0.02 }] : []; });
}
const best = (L) => L.reduce((m, q) => (!m || Math.abs(ringArea(q.ring)) > Math.abs(ringArea(m.ring)) ? q : m), null);
// ---------- a side in parts ----------
// A straight side of a roof can be upright over a part of its length and slope over the next (slope.js, returns). In the drawing that is a corner that lies in one line with its neighbours.
// inParts: the real corners, and for each side between two of them its parts: [{ a, parts: [{ t: how far along the side it begins, v: what slope.by says of it, lo, hi: the same for the slopes of its
// own at its two ends }] }]. outOfParts: back to an outline and slope.by. Parts beside each other that are set alike become one. by of the inner courts goes through untouched
export function inParts(P, by = {}) {
  const n = P.length, C = straight(P), out = []; if (!C.length) return out; const k0 = P.indexOf(C[0]);
  for (let k = 0; k < n; k++) { const i = (k0 + k) % n, p = P[i], q = { t: 0, v: by[i], lo: by[`${i}-`], hi: by[`${i}+`] }; if (C.includes(p)) out.push({ a: p, i, parts: [q] }); else { const s = out.at(-1); s.parts.push({ ...q, t: far(p, s.a), i }); } } return out;
}
const alike = (x, y) => JSON.stringify(x) === JSON.stringify(y), stands = (v) => v !== undefined && sideOf({ pitch: 1, by: { 0: v } }, '0').p[0][1] == null;
export function outOfParts(L, was = {}) {
  const P = [], by = {}; L.forEach((s, k) => { const b = L[(k + 1) % L.length].a, l = far(s.a, b) || 1, w = [(b[0] - s.a[0]) / l, (b[1] - s.a[1]) / l], Q = s.parts.filter((q, i) => !i || !alike(q.v, s.parts[i - 1].v)); Q.forEach((q, j) => { const e = P.push(j ? [s.a[0] + w[0] * q.t, s.a[1] + w[1] * q.t] : s.a) - 1, up = stands(q.v); if (q.v !== undefined) by[e] = q.v; if (up && j && q.lo !== undefined) by[`${e}-`] = q.lo; if (up && j < Q.length - 1 && q.hi !== undefined) by[`${e}+`] = q.hi; }); });
  for (const e of Object.keys(was)) if (e.includes(':')) by[e] = was[e]; return { P, by };
}
// The outline a roof should have on these walls now, its sides numbered as they were as far as they can be told apart: { profile, by }
function fitted(sh, ring) {
  const F = frameOf(sh), all = flat(sh.profile), to = ([x, y]) => { const a = x - F.o[0], b = y - F.o[1]; return [a * F.u[0] + b * F.u[1], a * F.v[0] + b * F.v[1]]; }; let P = ring.map(to); if ((ringArea(P) > 0) !== (ringArea(all) > 0)) P.reverse();
  const by = sh.slope.by || {}, L = inParts(all, by), was = L.map((s) => s.a), m = was.length, n = P.length, turned = (k) => P.map((_, i) => P[(i + k) % n]), at = [], along = (R, i) => { const a = R[i], b = R[(i + 1) % R.length], l = far(a, b) || 1; return { a, l, d: [(b[0] - a[0]) / l, (b[1] - a[1]) / l], m: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] }; };
  if (n === m) { let k = 0, lo = Infinity; for (let i = 0; i < n; i++) { const c = turned(i).reduce((a, p, j) => a + far(p, was[j]), 0); if (c < lo - 1e-9) { lo = c; k = i; } } P = turned(k); was.forEach((_, i) => { at[i] = i; }); }
  else {
    // other corners than before: each side now is the one it was that looks the same way and lies nearest, and keeps what that one was set to. What was set for a side that is no more is gone
    const pairs = [], got = new Set(); for (let i = 0; i < m; i++) for (let j = 0; j < n; j++) { const o = along(was, i), q = along(P, j); if (q.d[0] * o.d[0] + q.d[1] * o.d[1] >= 0.97) pairs.push([far(q.m, o.m), i, j]); }
    for (const [, i, j] of pairs.sort((x, y) => x[0] - y[0])) if (at[i] == null && !got.has(j)) { at[i] = j; got.add(j); }
  }
  // where a part of a side began across from a corner of the walls (a wing beside it), it goes on beginning there; else it stays where it was
  const corner = (j) => { const a = at[(j + m - 1) % m], b = at[j]; return a != null && b === (a + 1) % n ? P[b] : null; }, out = P.map((a) => ({ a, parts: [{ t: 0 }] })), dot = (a, b, d) => (b[0] - a[0]) * d[0] + (b[1] - a[1]) * d[1];
  L.forEach((s, i) => {
    if (at[i] == null) return; const o = along(was, i), q = along(P, at[i]), move = (t) => { if (!t) return 0; let best = null; was.forEach((c, j) => { if (j === i || j === (i + 1) % m || Math.abs(dot(o.a, c, o.d) - t) > 1) return; const w = corner(j), x = far(c, [o.a[0] + o.d[0] * t, o.a[1] + o.d[1] * t]); if (w && (!best || x < best.x)) best = { x, t: dot(q.a, w, q.d) }; }); return best ? best.t : dot(q.a, [o.a[0] + o.d[0] * t, o.a[1] + o.d[1] * t], q.d); };
    const K = s.parts.map((p) => ({ ...p, t: move(p.t) })), M = K.filter((p, k) => p.t < q.l - 1 && (k === K.length - 1 || K[k + 1].t > 1)).map((p, k) => (k ? p : { ...p, t: 0 })); out[at[i]].parts = M.length ? M : [{ ...K[0], t: 0 }];
  });
  return outOfParts(out, by);
}
// what a side is set to when the wall under it gets d higher or lower than those the roof lies on: it starts that much higher or lower
function shifted(slope, key, d) {
  const S = sideOf(slope, key), v = slope.by?.[key], z = tidy(S.p[0][0] + d), o = v && typeof v === 'object' ? v : { p: v }, p = o.p === undefined || (Array.isArray(o.p) && o.p[0].length < 2) ? [[z]] : [[z, S.p[0][1]], ...S.p.slice(1).filter((q) => q[0] > z)], { p: _, ...rest } = o; return p.length === 1 && Math.abs(z) < 0.01 && !Object.keys(rest).length ? (p[0].length < 2 ? undefined : p[0][1]) : { ...rest, p: p.length === 1 && Math.abs(z) < 0.01 ? (p[0].length < 2 ? undefined : p[0][1]) : p };
}
const plainly = (o) => JSON.parse(JSON.stringify(o));
// The sides of a roof where the walls under them changed height between two states: the slope to set, or null
export function restarted(s, t, sh, n = sh, a = null, b = null) {
  const on = n.slope.on.filter((id) => t.walls[id]), was = sh.slope.on.filter((id) => s.walls[id]); if (!on.length || !was.length || bends(n)) return null; if (![...on, ...was].some((id) => !s.walls[id] || !t.walls[id] || Math.abs(topOf(s, s.walls[id]) - topOf(t, t.walls[id])) > 0.01)) return null;
  const near = (q) => Object.values(q.shapes || {}).filter((o) => o.id !== sh.id && rests(o) && !bends(o)).map((o) => ({ ring: world(o), z: frameOf(o).o[2] })), P0 = world(sh), P1 = world(n), z0 = a ?? seatOf(s, was), z1 = b ?? seatOf(t, on), S0 = P0.length === P1.length ? starts(s, geoOf(s, was).geo, P0, z0, was, near(s)) : {}, S1 = starts(t, geoOf(t, on).geo, P1, z1, on, near(t)); let q = n.slope, some = false;
  P1.forEach((_, i) => { const d = (S1[i] || 0) - (S0[i] || 0); if (Math.abs(d) < 0.01 || sideOf(q, `${i}`).meets) return; q = withSide(q, `${i}`, shifted(q, `${i}`, d)); some = true; }); return some ? plainly(q) : null;
}
const bends = (sh) => sh.profile.smooth || sh.profile.pts.some((c) => c.mid);
// A roof over walls that do not close by themselves (the front gable over a bay, the main roof beside it): no outline of the walls is its outline. It keeps its own, and each side goes with the wall it lies along; one
// with no wall under it goes with a wall in the same line. null: nothing under it moved, or it was drawn otherwise in this same step
function sidewise(s, t, sh, n, reach = 1) {      // reach: how far past its wall a side may lie (a bent roof, whose outline is its edge)
  if (bends(n) || JSON.stringify([sh.profile, sh.at]) !== JSON.stringify([n.profile, n.at])) return null; const F = frameOf(n), P = world(n), k = P.length, way = Math.sign(ringArea(P)) || 1, on = (q) => sh.slope.on.filter((id) => s.walls[id] && t.walls[id]).map((id) => topOf(q, q.walls[id])), dz = on(s).length ? Math.max(...on(t)) - Math.max(...on(s)) : 0;
  const W = Object.values(s.walls).filter((w) => t.walls[w.id] && !w.bulge && !w.via && !t.walls[w.id].bulge && !t.walls[w.id].via), L = P.map((a, i) => { const b = P[(i + 1) % k], l = far(a, b) || 1, d = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], o = [d[1], -d[0]]; let best = null;
    for (const w of W) { const v = t.walls[w.id], ends = (q) => [[q.x1, q.y1], [q.x2, q.y2]].map((p) => { const e = [p[0] * CELL_IN - a[0], p[1] * CELL_IN - a[1]]; return [e[0] * d[0] + e[1] * d[1], e[0] * o[0] + e[1] * o[1]]; }), A = ends(w), B = ends(v); if (Math.abs(A[0][1] - A[1][1]) > 0.05 || Math.abs(B[0][1] - B[1][1]) > 0.05) continue;
      for (const f of [1, -1]) { const at = A[0][1] + (f * wallT(w) * CELL_IN) / 2, off = at * way; if (reach > 1 ? off > 1 || off < -reach || !sh.slope.on.includes(w.id) : Math.abs(at) > 1) continue; const lap = Math.min(l, Math.max(A[0][0], A[1][0])) - Math.max(0, Math.min(A[0][0], A[1][0])); if (reach > 1 && (lap < 1 || (best && off < best.off + 1e-6))) continue; if (reach > 1 || !best || lap > best.lap) best = { lap, off, by: B[0][1] + (f * wallT(v) * CELL_IN) / 2 - at }; } }
    const m = best ? best.by : 0; return { p: [a[0] + o[0] * m, a[1] + o[1] * m], d, m }; });
  const set = {}; if (L.some((q) => Math.abs(q.m) > 0.01)) { const Q = L.map((q, i) => { const e = L[(i + k - 1) % k], c = e.d[0] * q.d[1] - e.d[1] * q.d[0]; if (Math.abs(c) < 1e-6) return q.p; const h = ((q.p[0] - e.p[0]) * q.d[1] - (q.p[1] - e.p[1]) * q.d[0]) / c; return [e.p[0] + e.d[0] * h, e.p[1] + e.d[1] * h]; });
    // a side that would turn round has nothing left to cover: then the roof stays as it was drawn
    if (Q.every((p, i) => { const q = Q[(i + 1) % k]; return (q[0] - p[0]) * L[i].d[0] + (q[1] - p[1]) * L[i].d[1] > 1; })) set.profile = { pts: Q.map(([x, y]) => { const u = x - F.o[0], v = y - F.o[1]; return { p: [tidy(u * F.u[0] + v * F.u[1]), tidy(u * F.v[0] + v * F.v[1])] }; }) }; }
  if (Math.abs(dz) > 0.01) set.at = { o: [F.o[0], F.o[1], tidy(F.o[2] + dz)], u: [...F.u], v: [...F.v] }; return Object.keys(set).length ? set : null;
}
// ---------- a bent roof on its walls ----------
// Made with Bend it (rooftool.js), it keeps the list of its walls: bend.on. When they move, each of its sides goes with the wall it lies along, as far past it as it was; the corners keep how far they were pulled. When they
// get higher or lower it goes up or down with them. It is asked about as the flat roof it was made from
const goes = (sh) => bentRoof(sh) && sh.bend?.on?.length > 0, asFlat = (sh) => ({ ...sh, slope: { pitch: 0, on: sh.bend.on }, profile: { pts: sh.profile.pts.map(({ p }) => ({ p })) } });
const OVER = 121, lineOf = (P, i) => { const a = P[i], b = P[(i + 1) % P.length], l = far(a, b) || 1, d = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; return { a, b, l, d }; };
// which side of ring A each side of outline P goes with, and how far it lies outside it: [{ i, by } | null]. Both run the same way round
const alongs = (P, A) => { const g = Math.sign(ringArea(P)) || 1; return P.map((_, j) => { const p = lineOf(P, j); let best = null; A.forEach((_, i) => { const q = lineOf(A, i); if (q.d[0] * p.d[0] + q.d[1] * p.d[1] < 0.9999) return; const by = ((p.a[0] - q.a[0]) * q.d[1] - (p.a[1] - q.a[1]) * q.d[0]) * g, T = [p.a, p.b].map((c) => (c[0] - q.a[0]) * q.d[0] + (c[1] - q.a[1]) * q.d[1]), lap = Math.min(q.l, T[1]) - Math.max(0, T[0]); if (by < -1 - DEEP / 2 || by > OVER || lap < 1) return; if (!best || Math.abs(by) < Math.abs(best.by)) best = { i, by }; }); return best; }); };
// the corners where these lines meet, each beside the other. Two in one line: the corner between them stays as far along as it was
const met = (P, L) => P.map((p, j) => { const n = P.length, u = L[(j + n - 1) % n], v = L[j], c = u.d[0] * v.d[1] - u.d[1] * v.d[0]; if (Math.abs(c) < 1e-6) { const o = lineOf(P, j), h = lineOf(P, (j + n - 1) % n), f = h.l / (h.l + o.l); return [u.a[0] + (v.b[0] - u.a[0]) * f, u.a[1] + (v.b[1] - u.a[1]) * f]; } const h = ((v.a[0] - u.a[0]) * v.d[1] - (v.a[1] - u.a[1]) * v.d[0]) / c; return [u.a[0] + u.d[0] * h, u.a[1] + u.d[1] * h]; });
function bentWith(s, t, sh, n, R0, R1, M0, M1) {
  const on = (q) => sh.bend.on.filter((id) => q.walls[id]), walls = (q) => JSON.stringify([on(q).map((id) => q.walls[id])]), F = frameOf(n), P = world(sh), N = world(n), same_ = P.length === N.length && P.every((p, i) => far(p, N[i]) < 1e-6); if (!on(t).length) return { bend: {} };
  if (walls(s) === walls(t)) return !same_ && P.length === N.length && P.every((p, i) => far(p, N[i]) > 0.1) ? { bend: {} } : null;      // carried off without its walls: it lets go of them
  if (bends(n)) return null; const a = groundOf(s, asFlat(sh), R0, M0), b = groundOf(t, asFlat(n), R1, M1), set = {}, turn = (r) => (ringArea(r) * ringArea(P) < 0 ? [...r].reverse() : r); let Q = null, H = n.profile.pts;
  if (a && b && !same(a.ring, b.ring, 0.01)) {
    const A = turn(straight(a.ring)); let B = turn(straight(b.ring)); const K = alongs(P, A), m = A.length;
    if (B.length === m) { let k = 0, lo = Infinity; for (let i = 0; i < m; i++) { const c = A.reduce((x, p, j) => x + far(p, B[(i + j) % m]), 0); if (c < lo - 1e-9) { lo = c; k = i; } } B = B.map((_, i) => B[(i + k) % m]); const g = Math.sign(ringArea(P)) || 1; const c0 = P.length === m ? A.reduce((x, _, k) => { const d = P.reduce((r, p, j) => r + far(p, A[(j + k) % m]), 0); return d < x.d - 1e-9 ? { k, d } : x; }, { k: 0, d: Infinity }).k : null;
      // a side that lies along no wall, because a corner was dragged sideways: it goes as far in or out as the wall it belongs to, and keeps its slant
      const slant = (j) => { const p = lineOf(P, j), i = (j + c0) % m, q = lineOf(A, i), r = lineOf(B, i), o = [q.d[1] * g, -q.d[0] * g], d = (r.a[0] - q.a[0]) * o[0] + (r.a[1] - q.a[1]) * o[1]; return { d: p.d, a: [p.a[0] + o[0] * d, p.a[1] + o[1] * d], b: [p.b[0] + o[0] * d, p.b[1] + o[1] * d] }; }, runs = (j) => { const i = (j + c0) % m, q = lineOf(A, i).d, r = lineOf(B, i).d, p = lineOf(P, j).d; return q[0] * r[0] + q[1] * r[1] > 0.9999 && q[0] * p[0] + q[1] * p[1] > 0.5; };
      if (K.some(Boolean) && K.every((k, j) => k || (c0 != null && runs(j)))) Q = met(P, K.map((k, j) => { if (!k) return slant(j); const { i, by } = k, q = lineOf(B, i), out = [q.d[1] * g * by, -q.d[0] * g * by]; return { d: q.d, a: [q.a[0] + out[0], q.a[1] + out[1]], b: [q.b[0] + out[0], q.b[1] + out[1]] }; })); }
    else if (K.some(Boolean)) {      // other corners than before: as far out as each side was, a new side as far as most were. A corner that is new stands as high as the edge did where it is
      const L = K.filter(Boolean).map((q) => q.by), most = [...L].sort((x, y) => L.filter((v) => Math.abs(v - y) < 0.5).length - L.filter((v) => Math.abs(v - x) < 0.5).length)[0], out = B.map((_, j) => { const q = lineOf(B, j), i = A.findIndex((_, x) => { const o = lineOf(A, x); return o.d[0] * q.d[0] + o.d[1] * q.d[1] > 0.9999 && Math.abs((o.a[0] - q.a[0]) * q.d[1] - (o.a[1] - q.a[1]) * q.d[0]) < 0.1; }); return K.find((k) => k && k.i === i)?.by ?? most; });
      Q = outward(B, out); if (Q) { const pts = n.profile.pts, high = (p) => { let r = null; P.forEach((_, i) => { const e = lineOf(P, i), f = Math.max(0, Math.min(1, ((p[0] - e.a[0]) * e.d[0] + (p[1] - e.a[1]) * e.d[1]) / e.l)), d = far(p, [e.a[0] + (e.b[0] - e.a[0]) * f, e.a[1] + (e.b[1] - e.a[1]) * f]); if (!r || d < r.d - 1e-6) r = { d, i, f }; }); const [u, v] = [pts[r.i], pts[(r.i + 1) % pts.length]]; return Object.fromEntries(['up', 'low'].map((k) => [k, tidy((u[k] || 0) * (1 - r.f) + (v[k] || 0) * r.f)]).filter(([, x]) => x)); }; H = Q.map(high); }
    }
    if (b.ids.some((id) => !n.bend.on.includes(id))) set.bend = { on: [...new Set([...b.ids])] };
  } else if (!a || !b) { const q = sidewise(s, t, { ...asFlat(sh), at: sh.at }, { ...asFlat(n), at: n.at }, OVER); if (q?.profile) Q = world({ ...n, profile: q.profile }); }
  if (Q && same_ && Q.some((p, i) => !N[i] || far(p, N[i]) > 1e-3) && Math.abs(ringArea(Q)) > 1 && Math.sign(ringArea(Q)) === Math.sign(ringArea(P))) set.profile = { ...n.profile, pts: Q.map(([x, y], i) => { const u = x - F.o[0], v = y - F.o[1]; return { ...H[i], p: [tidy(u * F.u[0] + v * F.u[1]), tidy(u * F.v[0] + v * F.v[1])] }; }) };
  // a side that would run the other way: with these overhangs there is no such roof. The wall moves all the same and the roof stays as it is
  if (set.profile && Q.length === P.length && Q.some((_, i) => { const q = lineOf(Q, i).d, p = lineOf(P, i).d; return q[0] * p[0] + q[1] * p[1] < 0; })) delete set.profile;
  const dz = b && a ? b.z - a.z : on(s).length ? seatOf(t, on(t)) - seatOf(s, on(s)) : 0; if (Math.abs(dz) > 0.01 && Math.abs(F.o[2] - frameOf(sh).o[2]) < 1e-6) set.at = { o: [F.o[0], F.o[1], tidy(F.o[2] + dz)], u: [...F.u], v: [...F.v] };
  return Object.keys(set).length ? set : null;
}
// A step, with what it does to the roofs that rest on walls. after(op): the state it leads to. lost: a list that is given the roofs of which a side with a setting of its own is gone
export function withRoofs(s, op, after, lost = []) {
  const R = Object.values(s.shapes || {}).filter(rests), bent = Object.values(s.shapes || {}).filter(goes); if (!R.length && !bent.length) return op; const t = after(op), more = [], T = Object.values(t.shapes || {}).filter(rests), M0 = new Map(), M1 = new Map(); let G0, G1;
  for (const sh of R) {
    const n = t.shapes?.[sh.id]; if (!rests(n)) continue; const a = groundOf(s, sh, R, M0); let b = groundOf(t, n, T, M1), P0 = straight(world(sh)), P1 = straight(world(n)); const loose = () => { const { on, ...q } = n.slope; more.push({ t: 'setShape', id: sh.id, set: { slope: q } }); };
    const round = (q) => wholeOf(q, geoOf(q, Object.keys(q.walls)).geo).some((o) => o.ids.some((id) => n.slope.on.includes(id)));      // do its walls close, together with all the others? Where this very step closes them, the roof takes that outline (below)
    if (!b && !a && n.slope.on.some((id) => t.walls[id]) && (round(s) || !round(t))) { const set = sidewise(s, t, sh, n); if (set) more.push({ t: 'setShape', id: sh.id, set }); continue; }
    if (!b) { if (!n.slope.on.some((id) => t.walls[id])) { loose(); continue; } const { geo } = geoOf(t, Object.keys(t.walls)), all = (Object.values(n.slope.by || {}).some((v) => v?.meets) ? outlinesOf(t, geo) : wholeOf(t, geo)).map((q) => ({ q, n: q.ids.filter((id) => n.slope.on.includes(id)).length })).sort((x, y) => y.n - x.n)[0]; if (!all?.n) continue; b = { ...all.q, others: null }; }
    const fits = same(P1, straight(b.ring)), moved = !a || !same(a.ring, b.ring), dz = a ? b.z - a.z : 0, o = frameOf(n).o;
    if (!fits && !moved && same(P0, a.ring, 1)) { loose(); continue; }      // it was drawn otherwise, or carried off
    const set = {}; if (!fits && moved) { const q = fitted(n, straight(b.ring)), { by, ...rest } = n.slope, count = (o) => Object.values(o || {}).filter((v) => !v?.meets).length; set.profile = { pts: q.P.map((p) => ({ p: [tidy(p[0]), tidy(p[1])] })) }; const n_ = count(by) - count(q.by); if (n_ > 0) lost.push({ id: sh.id, n: n_ }); if (JSON.stringify(by || {}) !== JSON.stringify(q.by)) set.slope = { ...rest, ...(Object.keys(q.by).length ? { by: q.by } : {}) };
      if (b.others) { const m = remet({ ...n, ...set }, b.others); if (m) Object.assign(set, m); } }
    if (moved && a || !fits || Math.abs(dz) > 0.01 || a) { const q = restarted(s, t, sh, { ...n, ...set }, a?.z, b.z); if (q) set.slope = q; }
    if (Math.abs(dz) > 0.01 && Math.abs(o[2] - frameOf(sh).o[2]) < 1e-6) { const F = frameOf(n); set.at = { o: [F.o[0], F.o[1], tidy(F.o[2] + dz)], u: [...F.u], v: [...F.v] }; }
    // the courts in it: only when they changed, so that a hole that was put in otherwise stays
    const C0 = a && skies(s) ? courtsOf(s, G0 ||= floorGeo(s), a.ring) : [], C1 = skies(t) ? courtsOf(t, G1 ||= floorGeo(t), b.ring) : [], new_ = C0.length !== C1.length || C1.some((c, i) => !same(c.ring, C0[i].ring, 0.01)), court = C1.flatMap((c) => c.ids);
    if (moved && b.ids.some((id) => !n.slope.on.includes(id)) && !b.others?.length) set.slope = { ...(set.slope || n.slope), on: [...new Set([...b.ids, ...court])] };
    if (new_) { const F = frameOf({ ...n, ...set }), q = set.slope || n.slope, was = n.holes || [], fits = (k) => { const m = /^(\d+):/.exec(k); return !m || (was[m[1] - 1] && C1[m[1] - 1] && was[m[1] - 1].pts.length === C1[m[1] - 1].ring.length); }, by = Object.fromEntries(Object.entries(q.by || {}).filter(([k]) => fits(k))), { by: _, ...rest } = q, old = C0.flatMap((c) => c.ids);
      set.holes = C1.length ? C1.map((c) => ({ pts: c.ring.map(([x, y]) => { const u = x - F.o[0], v = y - F.o[1]; return { p: [tidy(u * F.u[0] + v * F.u[1]), tidy(u * F.v[0] + v * F.v[1])] }; }) })) : null; set.slope = { ...rest, ...(Object.keys(by).length ? { by } : {}), on: [...new Set([...q.on.filter((id) => !old.includes(id) || b.ids.includes(id)), ...court])] }; } if (Object.keys(set).length) more.push({ t: 'setShape', id: sh.id, set });
  }
  for (const sh of bent) { const n = t.shapes?.[sh.id]; if (!goes(n)) continue; const set = bentWith(s, t, sh, n, R, T, M0, M1); if (set) more.push({ t: 'setShape', id: sh.id, set }); }
  return more.length ? { t: 'batch', ops: [...(op.t === 'batch' ? op.ops : [op]), ...more], ...(op.label ? { label: op.label } : {}) } : op;
}
// after its outline changed: which of its sides lie against the roofs it runs into now. What else was set for a side stays. { profile, slope }, or null if nothing is different
function remet(sh, others) {
  if (bends(sh)) return null; const F = frameOf(sh), W = world(sh), { P, by } = against(W, others), back = ([x, y]) => { const a = x - F.o[0], b = y - F.o[1]; return [tidy(a * F.u[0] + b * F.u[1]), tidy(a * F.v[0] + b * F.v[1])]; }, old = sh.slope.by || {}, now = {}; let at = -1, plain = true;
  P.forEach((p, i) => { if (at + 1 < W.length && far(p, W[at + 1]) < 1e-6) at++; else plain = false; const v = old[at], o = v && typeof v === 'object' ? { ...v } : v === undefined ? {} : { p: v }; for (const k of ['-', '+']) if (old[`${at}${k}`] !== undefined) now[`${i}${k}`] = old[`${at}${k}`]; if (by[i]) now[i] = v?.meets ? v : { ...o, p: undefined, meets: true }; else if (v?.meets) { const { meets, ...q } = o; if (Object.keys(q).length) now[i] = q; } else if (v !== undefined) now[i] = v; });
  for (const k of Object.keys(old)) if (k.includes(':')) now[k] = old[k]; const { by: _, ...rest } = sh.slope, slope = plainly({ ...rest, ...(Object.keys(now).length ? { by: now } : {}) }); return plain && JSON.stringify(slope.by || {}) === JSON.stringify(old) ? null : { profile: { pts: P.map((p) => ({ p: back(p) })) }, slope };
}
// Roofs on no walls (a porch on posts) that lay against a wall which has moved off: they stay where they were drawn, and that is said. [ids]
export function leftBehind(s, t) {
  const W = Object.values(s.walls).filter((w) => !w.bulge && !w.via && t.walls[w.id] && ['x1', 'y1', 'x2', 'y2'].some((k) => Math.abs(w[k] - t.walls[w.id][k]) > 1e-6)); if (!W.length) return [];
  const from = (w, p) => { const l = Math.hypot(w.x2 - w.x1, w.y2 - w.y1) || 1, u = [(w.x2 - w.x1) / l, (w.y2 - w.y1) / l], q = [p[0] / CELL_IN - w.x1, p[1] / CELL_IN - w.y1]; return { x: q[0] * u[0] + q[1] * u[1], y: (q[1] * u[0] - q[0] * u[1]) * CELL_IN, l, u }; };
  return Object.values(s.shapes || {}).filter((sh) => sh.as === 'roof' && sh.slope && !sh.slope.on?.some((id) => s.walls[id]) && t.shapes?.[sh.id] && JSON.stringify(sh.at) === JSON.stringify(t.shapes[sh.id].at) && JSON.stringify(sh.profile) === JSON.stringify(t.shapes[sh.id].profile)).filter((sh) => { const P = world(sh); return P.some((a, i) => { const b = P[(i + 1) % P.length], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], L = far(a, b) || 1; return W.some((w) => { const f = from(w, m), g = from(t.walls[w.id], m); return Math.abs((b[0] - a[0]) * f.u[1] - (b[1] - a[1]) * f.u[0]) / L < 0.05 && f.x > 0 && f.x < f.l && Math.abs(f.y) < ((w.thick ?? 4.5) / 2) + 8 && Math.abs(Math.abs(g.y) - Math.abs(f.y)) > 1; }); }); }).map((sh) => sh.id);
}

// What the sloped roofs of a level cover, in cells: no flat slab is needed there (app.js, coverOf). The true outline, not a box round it: in the notch of an L the slab stays.
// A hole in a bent roof is a hole: nothing flat is laid in it.
// A roof on walls: a hair wider, so that nothing thin is left along them. One drawn free counts if it starts where the walls end; it may be drawn along their middle, so with its eaves, up to a foot
const covers = new WeakMap();
export function roofedOver(s) {
  const on = Object.values(s?.shapes || {}).filter((sh) => bentRoof(sh) || sh.slope && !sh.cut && sh.make === 'extrude' && (sh.slope.on?.length || Math.abs((sh.at?.o?.[2] ?? 0) - (s.clearH ?? Infinity)) <= 6)); if (!on.length) return [];
  return union(on.flatMap((sh) => {
    if (covers.has(sh)) return covers.get(sh);
    const F = frameOf(sh), P = flat(sh.profile).map((p) => { const q = inSpace(F, p[0], p[1]); return [q[0] / CELL_IN, q[1] / CELL_IN]; }), w = (sh.slope?.on?.length ? 0.1 : Math.max(0.1, Math.min(12, sh.slope?.over ?? 0))) / CELL_IN, out = [P];
    P.forEach((a, i) => { const b = P[(i + 1) % P.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 1e-6) return; const u = [((b[0] - a[0]) / L) * w, ((b[1] - a[1]) / L) * w], c = [a[0] - u[0], a[1] - u[1]], d = [b[0] + u[0], b[1] + u[1]]; out.push([[c[0] + u[1], c[1] - u[0]], [d[0] + u[1], d[1] - u[0]], [d[0] - u[1], d[1] + u[0]], [c[0] - u[1], c[1] + u[0]]]); });
    let r = union(out.map((q) => (ringArea(q) < 0 ? [...q].reverse() : q))); const no = (bentRoof(sh) ? [] : sh.holes || []).map((h) => flat(h).map((p) => { const q = inSpace(F, p[0], p[1]); return [q[0] / CELL_IN, q[1] / CELL_IN]; })); if (no.length) r = difference(r, no.map((q) => (ringArea(q) < 0 ? [...q].reverse() : q))); covers.set(sh, r); return r;
  }));
}
