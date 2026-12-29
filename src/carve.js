// carve.js: the shapes of a level where they meet the rest of the building (2026-12-22). What a cut takes out of walls, glass, the floor slab and the roof of its own level, and
// what plans need from a solid: its cut face, what is seen below the cut, what hangs over it, the ground it covers. The solids themselves are made in solids.js.
// 3D, section, plan, elevation and IFC all ask here, so a hole is the same hole in each. Nothing here touches the page.
//
// A mesh is in inches in its level's space, and never changed: what is worked out for one is kept by the mesh itself. An edit to one shape gives that shape a new mesh, the others
// keep theirs, and so does everything worked out for them.
//
// Which cuts reach what: a cut with no list (`only`) goes through all it touches on its level. A list may hold the ids of shapes and of walls, and the words 'slab' and 'roof'.
import { shapesOn, solidOf, partsOfShape, boxOf, turn, isExact, exactly, metOf } from './solids.js';
import { bellyOf, linesUnder, strip, facing } from './roofs.js';
import { minus, trimmed, shadow, joined, common, READY } from './csg.js';
import { clipMesh, volume, closed } from './loft.js';
import { raised, project, smoothOf, edgesOf } from './built.js';
import { shapeFoot, bentRoof, belowRoof } from './shapes.js';
import { union, intersect, difference, thickenSq, ringArea, CELL_IN, builtTo } from './walls.js';
import { ABOVE } from './model.js';
import { footprint, underCover } from './levels.js';
import { roofedOver } from './follow.js';
import { enclosure } from './spaces.js';
import { wallPrisms } from './prisms.js';
import { mapped } from './form.js';
import { stairCuts } from './stairwalls.js';
import { askedOf, answered } from './fitted.js';
import { HOUSE } from './shellwalls.js';
import { grow } from './flat.js';
import { softCuts } from './softedge.js';
import { landOf } from './ground.js';
import { grounded } from './groundbody.js';
import { frame } from './openings.js';
import { outline, facets } from './profile.js';
import { framingOf } from './framing.js';

export const PLAN_CUT = 48;      // inches above the floor: where a plan is cut
const NONE = { bodies: [], cuts: [], wrong: [], drawn: [] }, uids = new WeakMap(); let last = 0; const uid = (o) => { if (!uids.has(o)) uids.set(o, ++last); return uids.get(o); };
const keep = new WeakMap(), by = (o, k, make, most = 80) => { let m = keep.get(o); if (!m) keep.set(o, (m = new Map())); if (!m.has(k)) { if (m.size >= most) m.delete(m.keys().next().value); m.set(k, make()); } return m.get(k); };
const box = (m) => by(m, 'box', () => boxOf(m)), meet = (a, b, e = 1e-3) => a.lo.every((x, k) => x < b.hi[k] - e && b.lo[k] < a.hi[k] - e), bare = (id) => id === 'slab' || id === 'roof';

// ---------- the shapes ----------
// All of a level's shapes: what shapesOn gives, and drawn: the bodies that are not hidden. Kept as long as every shape in it is the same object
const seen = new WeakMap();
export function shapesOf(state) {
  const S = state?.shapes; if (!S) return NONE; const L = Object.values(S); if (!L.length) return NONE; const had = seen.get(S), asked = askedOf(state), land = landOf(state); if (had && had.asked === asked && had.land === land && had.zg === (state.site?.ground || 0) && had.L.length === L.length && had.L.every((x, i) => x === L[i]) && (!had.rough || (had.at === turn() && !isExact()))) return had.r;
  let r = asked ? answered(state, shapesOn(state)) : shapesOn(state); if (land || L.some((sh) => sh.ground)) r = grounded(state, r); for (const b of r.bodies) if (b.mesh.rough && !b.ground) b.mesh.foot = b.ids.flatMap((id) => shapeFoot(S[id]).rings);      // not joined yet: its plan is only its outline
  r.drawn = r.bodies.filter((b) => !b.hide).map((b) => ({ ...b, look: lookOf(b) })); seen.set(S, { L, r, asked, land, zg: state.site?.ground || 0, at: turn(), rough: [...r.bodies, ...r.cuts].some((b) => b.mesh.rough) }); return r;
}
export const bodiesOf = (state) => shapesOf(state).drawn;
// how a drawing treats it: a floor and a roof as slabs, what stands about in a room as furniture, glass as glass, a plain mass hatched
// where it is cut and not solid ink: it can be as big as a building
const lookOf = (b) => (b.as === 'ground' ? `ground-${b.mat}` : b.as === 'fill' ? (b.mat === 'water' ? 'stair-paper' : 'stair-hatch') : b.mat === 'glass' ? 'glass' : b.as === 'floor' || b.as === 'roof' ? 'slab' : b.as === 'planter' || b.as === 'bench' ? 'furn' : b.as === 'mass' ? 'mass' : 'shape');

// ---------- shells ----------
// A shell (shape.hollow) goes over what stands under it, and nothing that stands under it goes through it: walls, floors and flat roofs end at its inner face, on every level it passes, whichever level it was drawn
// on. That follows from the shell itself, each time, so a wall drawn or moved later ends there too and nobody has to cut it. What stands outside the ground it covers is left alone.
// What it takes away: all that is over that ground, from its foot up, less the room inside it. Where its top is an open edge it goes on in another shape, and nothing over that is touched
const HIGHEST = 2400, FREE = 0.01 /* cells: a face that lies exactly in the outline of the shell is under it too, or a sheet with no thickness would be left of it */, clears = new WeakMap();
function clearOf(sh) {
  if (clears.has(sh)) return clears.get(sh); const part = (p) => exactly(() => partsOfShape({ ...sh, hollow: { ...sh.hollow, part: p } })), all = part('whole'), room = part('in'), out = []; if (!all.say && !room.say && READY) all.forEach(({ mesh: m }, i) => {
    const b = box(m), R = grow(rings(m), FREE, true); if (!R.length) return; const flat = topOpen(sh, m), W = raised(R, b.lo[2], flat ? b.hi[2] : b.hi[2] + HIGHEST).filter((q) => !q.say); for (const w of W) { const q = minus(w, [room[i].mesh]); if (!q.say && q.t.length) out.push({ v: q.v, t: q.t, faces: {} }); } });
  // slices side by side take away one piece, not one each: between two of them a line would be left on what they leave standing
  const one = out.length > 1 ? joined(out) : null, r = one && !one.say ? [{ v: one.v, t: one.t, faces: {} }] : out; clears.set(sh, r); return r;
}
// is its highest part an open edge that lies level, or one of its two open ends?
function topOpen(sh, m) { const { o, u, v } = { o: [0, 0, 0], u: [1, 0, 0], v: [0, 1, 0], ...sh.at }, n = u[0] * v[1] - u[1] * v[0]; if (Math.abs(n) > 0.99) return true; const P = sh.profile.pts, z = (c) => u[2] * c.p[0] + v[2] * c.p[1], top = Math.max(...m.v.map((p) => p[2])) - Math.min(...m.v.map((p) => p[2])), lo = Math.min(...P.map(z)); return P.some((c, i) => c.open && z(c) - lo > top - 0.05 && z(P[(i + 1) % P.length]) - lo > top - 0.05); }
const lift = (m, dz) => (dz ? by(m, `up${dz}`, () => ({ v: m.v.map((p) => [p[0], p[1], p[2] + dz]), t: m.t, faces: m.faces })) : m), has = (st) => Object.values(st?.shapes || {}).filter((sh) => sh.hollow && !sh.cut);
export function shellCuts(state) { return [...has(state).map((sh) => [sh, 0]), ...(state?.[HOUSE]?.levels || []).flatMap(({ st, dz }) => has(st).map((sh) => [sh, dz]))].flatMap(([sh, dz]) => clearOf(sh).map((m) => ({ id: sh.id, only: null, shell: true, mesh: lift(m, dz) }))); }

// ---------- cutting ----------
// A mesh less these cuts: [{ id, mesh }]. The same mesh if none touches it. faces[s].id says which cut made a surface. If it cannot be done it stays whole
export function carved(m, cuts) {
  const B = box(m), C = cuts.filter((c) => meet(box(c.mesh), B)); if (!C.length || !READY || !m.t.length) return m;
  return by(m, C.map((c) => uid(c.mesh)).join(), () => { const r = minus(m, C.map((c) => c.mesh)); if (r.say) { if (volume(m) > 0 && C.some((c) => covers(c.mesh, m))) return { v: [], t: [], faces: {} }; console.warn('A cut could not be made:', r.say); return m; }
    const faces = {}; for (const T of r.t) if (!(T.s in faces)) { const q = r.from?.[T.s]; faces[T.s] = q && q[0] ? { ...C[q[0] - 1].mesh.faces?.[q[1]], id: C[q[0] - 1].id, cut: true } : { ...(q && m.faces?.[q[1]]) }; } return { v: r.v, t: flushed(r.v, r.t, faces), faces }; });
}
// Where a cut ends right at the face of another wall, what it lays bare of that wall is that wall's own face: the same paint, and no line round it (27 Dec 2026: two walls that ended under a stair left
// a pale strip each on the garage wall behind them). A piece of a cut is part of a face it shares an edge with, lies level with and looks the same way as.
function flushed(v, t, faces) {
  if (!t.some((T) => faces[T.s]?.cut) || t.every((T) => faces[T.s]?.cut)) return t;
  const N = t.map(([i, j, k]) => { const a = v[i], b = v[j], c = v[k], u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n); return l > 1e-9 ? n.map((x) => x / l) : null; });
  const spot = (i) => v[i].map((x) => Math.round(x * 1e4)).join(), at = new Map(), own = t.map((T) => (faces[T.s]?.cut ? null : T.s)); t.forEach((T, f) => { for (let i = 0; i < 3; i++) { const k = [spot(T[i]), spot(T[(i + 1) % 3])].sort().join('|'); if (at.has(k)) at.get(k).push(f); else at.set(k, [f]); } });
  const level = (f, g) => N[f] && N[g] && N[f][0] * N[g][0] + N[f][1] * N[g][1] + N[f][2] * N[g][2] > 0.99999 && Math.abs(N[f].reduce((s, x, k) => s + x * (v[t[f][0]][k] - v[t[g][0]][k]), 0)) < 0.002, pairs = [...at.values()].filter((L) => L.length > 1);
  let more = true, any = false; while (more) { more = false; for (const L of pairs) for (const f of L) if (own[f] == null) { const g = L.find((x) => own[x] != null && level(f, x)); if (g != null) { own[f] = own[g]; more = any = true; } } }
  // and where such a piece lies between two faces of that wall that were apart only because the cut wall stood between them, the three are one
  const to = new Map(), root = (s) => { while (to.has(s)) s = to.get(s); return s; }; if (any) for (const L of pairs) for (const f of L) for (const g of L) if (f < g && own[f] != null && own[g] != null && (faces[t[f].s]?.cut || faces[t[g].s]?.cut)) { const a = root(own[f]), b = root(own[g]); if (a !== b && level(f, g) && JSON.stringify(faces[a]) === JSON.stringify(faces[b])) to.set(b, a); }
  if (to.size) own.forEach((s, f) => { if (s != null) own[f] = root(s); });
  return any ? t.map((T, f) => { if (own[f] == null || own[f] === T.s) return T; const q = [T[0], T[1], T[2]]; q.s = own[f]; return q; }) : t;
}
// Where two solids that are not joined stand in each other: the line their surfaces meet in, [[p, q]...] in inches. free: may it be worked out now? null while it may not
export function seams(bodies, free = () => true) {
  const out = []; let all = true; for (let i = 0; i < bodies.length; i++) for (let j = i + 1; j < bodies.length; j++) {
    if (bodies[i].met && bodies[j].met) continue;      // roofs are fitted to each other already
    const [a, b] = [bodies[i].mesh, bodies[j].mesh]; if (!READY || a.rough || b.rough || !a.t.length || !b.t.length || a.t.length + b.t.length > 40000 || !meet(box(a), box(b))) continue; const m = keep.get(a), k = `seam${uid(b)}`; if (!m?.has(k) && !free()) { all = false; continue; }
    out.push(...by(a, k, () => { const u = joined([a, b]); if (u.say || !u.from) return []; return edgesOf(u).list.filter((e) => { const [p, q] = e.f.map((f) => u.from[u.t[f].s]?.[0]); return p != null && q != null && p !== q && e.turn > 1; }).map((e) => [u.v[e.a], u.v[e.b]]); }));
  } return { lines: out, all };
}
const covers = (c, m) => { const a = box(c), b = box(m); return a.lo.every((x, k) => x <= b.lo[k] + 1e-3) && a.hi.every((x, k) => x >= b.hi[k] - 1e-3); };
const ringBox = (R) => { const b = { lo: [Infinity, Infinity], hi: [-Infinity, -Infinity] }; for (const r of R) for (const p of r) for (const k of [0, 1]) { b.lo[k] = Math.min(b.lo[k], p[k] * CELL_IN); b.hi[k] = Math.max(b.hi[k], p[k] * CELL_IN); } return b; };
const whole = (g) => [...g.rings, ...(g.openings || []).flatMap((o) => o.rings || [])].filter((r) => Math.abs(ringArea(r)) > 1e-6), near = (r, c) => [0, 1].every((k) => r.lo[k] < c.hi[k] && c.lo[k] < r.hi[k]);
// ---------- walls under a roof ----------
// One rule: a wall under a roof is fitted to the underside of that roof, before its doors and windows are cut out of it.
//   a wall the roof rests on (slope.on) rises to it, or its gables would stand open. Only one lower than 5 ft, where the slope over it starts higher, keeps its height
//   where a roof ends over the wall of a higher part, because it stands too high to run into the roof there, that wall rises to it too
//   any wall under it that would stand up through it ends at it: an inner wall, and one that runs out under the eaves, if it is no higher than the walls the roof rests on
//     (a higher one there is another part of the house, and the roof has to stop at it)
//   under two roofs a wall ends at the higher of the two undersides
//   a wall that stands on a roof (wall.stands, the front and cheeks of a dormer) begins at the upper face of that roof: all of it that is lower is taken off
// A hidden roof still ends the walls under it; what it adds to them is hidden with it, unless all is asked for (IFC, and how high an opening may be)
const standOn = (state, geo) => [...geo.walls.values()].map((g) => g.w?.stands && state?.shapes?.[g.w.stands]).filter((sh) => sh?.slope), roofsOn = (state) => Object.values(state?.shapes || {}).filter((sh) => sh.slope?.on?.length && !sh.cut);
const bentOn = (state) => Object.values(state?.shapes || {}).filter((sh) => bentRoof(sh));
const bare_ = (sh) => { const { repeat, wave, slope, ...q } = sh, { on, ...s } = slope; return { q, s }; }, make = (s) => exactly(() => solidOf(s)), good = (L) => L.filter((q) => !q.say && q.t.length);
// the same roof with every edge moved: to(how far it reaches now). A roof whose edge is flush with its wall ends exactly on the face of that wall, and what is cut there with a rounded number may keep a sheet with no
// thickness: the walls are fitted to a roof that goes on a hair past them
const reaching = new WeakMap(), edgeTo = (sh, to) => { const { over, rake, by, ...s } = sh.slope; return { ...sh, slope: { ...s, over: to(over || 0), ...(rake != null ? { rake: to(rake) } : {}), ...(by ? { by: Object.fromEntries(Object.entries(by).map(([k, v]) => [k, v && v.over != null ? { ...v, over: to(v.over) } : v])) } : {}) } }; };
const past = (sh) => { let q = reaching.get(sh); if (!q) reaching.set(sh, (q = linesUnder(sh).some((l) => !l.meets && (l.S.over || 0) < 0.05) ? edgeTo(sh, (x) => Math.max(x, 0.05)) : sh)); return q; };
const belly = (sh, run = {}) => bellyOf(past(sh), run, make);      // all that is under its slopes, a side that runs into another roof carried on (roofs.js)
// What is above that: { in: over the outline of its walls, out: over its eaves }, less all that is under the roofs beside it
const HIGH = 1200, RAIL = 60, above = (sh, m, others) => by(sh, `above${uid(m)}|${others.map(uid)}`, () => {
  const base = m && solidOf({ ...bare_(sh).q, h: 1 }); if (!m || base.say) return { ring: [], in: [], out: [] }; const B = box(m), R = rings(base), no = [m, ...others.filter((q) => meet(box(q), { lo: B.lo, hi: [B.hi[0], B.hi[1], B.hi[2] + HIGH] }))], col = good(raised(R, B.lo[2], B.hi[2] + HIGH));
  return { ring: R, in: good(col.map((c) => minus(c, no))), out: B.lo.some((x, k) => k < 2 && x < box(base).lo[k] - 0.01) || B.hi.some((x, k) => k < 2 && x > box(base).hi[k] + 0.01) ? good(good(raised(rings(m), B.lo[2], B.hi[2] + HIGH)).map((c) => minus(c, [...no, ...col]))) : [] };
});
const flatOf = (g) => by(g, 'flat', () => union(whole(g))), within = (g, z0, z1) => good(raised(flatOf(g), z0, z1)), onto = (o, k, make) => by(o, k, make, 400);
const bends = (sh) => sh.profile.smooth || sh.profile.pts.some((c) => c.mid);
// What a bent roof has beside it: up, the floor above (no wall goes up through that), and lid, the rooms that have a flat roof or a floor over them instead, from wall to wall
const turned = (R) => union(R.map((r) => (ringArea(r) < 0 ? [...r].reverse() : r))), size = (R) => R.filter((r) => Math.abs(ringArea(r)) > 1e-4);
function besideBent(state, geo) {
  const up = turned((state[ABOVE] || []).filter((r) => r.length > 2 && Math.abs(ringArea(r)) > 1e-3)), sky = Object.values(state.rooms || {}).filter((r) => r.sky).map((r) => [r.x, r.y]), k = JSON.stringify([up, sky, state.clearH, Object.values(state.shapes || {}).filter((sh) => sh.slope || bentRoof(sh)).map(uid)]);
  return by(geo, `bent${k}`, () => { let lid = difference(underCover(state, geo, footprint(geo)), roofedOver(state)); if (sky.length && lid.length) lid = difference(lid, turned(enclosure(geo, sky))); if (lid.length) lid = difference(lid, turned([...geo.walls.values()].flatMap(whole))); return { key: k, up, lid: grow(grow(size(lid), -1.5, true), 1.5, true) }; });
}
// { key, top(id): how high the wall reaches, heads: { wall id: [what a roof adds on top of it...] }, less: [what is taken off the walls of this level...], off(id): the same for the pieces of one wall,
// piece(mesh, id): a piece of that wall, built up to top(id), fitted, trim(mesh, id): what stands on its outer face, ended at a bent roof beside it too, own(id): is it another wall than without a roof?, at(g, p): how high it is at one point of the plan }, or null
// everything that is lower than the upper face of a roof, where this wall is
// a parapet stands flush with the edge of its roof: what trims its foot goes on past that edge, or a sheet with no thickness would be left hanging down along it
const footOn = (sh, geo, g) => onto(sh, `below${uid(geo)}|${g.id}`, () => { const m = bellyOf(g.w.para != null ? edgeTo(sh, (x) => x + 2) : sh, {}, make), t = sh.slope.thick || 0; if (!m) return []; const b = ringBox(whole(g)), x = [b.lo[0] / CELL_IN - 1, b.hi[0] / CELL_IN + 1], y = [b.lo[1] / CELL_IN - 1, b.hi[1] / CELL_IN + 1], R = [[[x[0], y[0]], [x[1], y[0]], [x[1], y[1]], [x[0], y[1]]]], B = box(m), z = g.w.para != null ? B.lo[2] + t : (sh.at?.o[2] ?? 0) + t; return good([...raised(R, z, B.hi[2] + t + 1).map((c) => common(c, mapped(m, ([p, q, h]) => [p, q, h + t]))), ...raised(R, -HIGH, z + 0.01)]); });
// What stands on the outer face of a wall (trim, sills) reaches past a bent roof that has no overhang there. Beside its edge, as far as any trim goes, the roof is taken to run on: all that is over it. Not where a side is an arc
const SKIRT = 6, skirtOf = (sh, foot) => (bends(sh) ? [] : onto(sh, `skirt${foot}`, () => { const P = sh.profile.pts, n = P.length, g = Math.sign(ringArea(P.map((c) => c.p))) || 1, D = P.map((c, i) => { const q = P[(i + 1) % n].p, l = Math.hypot(q[0] - c.p[0], q[1] - c.p[1]) || 1; return [((q[1] - c.p[1]) / l) * g, (-(q[0] - c.p[0]) / l) * g]; }), pts = P.map((c, i) => { const a = D[(i + n - 1) % n], b = D[i], k = SKIRT / Math.max(0.2, 1 + a[0] * b[0] + a[1] * b[1]); return { ...c, p: [c.p[0] + (a[0] + b[0]) * k, c.p[1] + (a[1] + b[1]) * k] }; });
  const { holes, ...rest } = sh, m = make(belowRoof({ ...rest, profile: { ...sh.profile, pts } })), own = make(belowRoof({ ...rest })); if (m.say || own.say) return []; return good(raised(size(difference(rings(m), rings(own))), foot, box(m).hi[2] + HIGH)).map((c) => minus(c, [m])).filter((q) => !q.say && q.t.length); }));
function fitOf(state, geo, height, all) {
  const roofs = roofsOn(state), stood = new Set(standOn(state, geo)), bents = bentOn(state).map((sh) => { const m = make(belowRoof(sh)); return !m.say ? [sh, m] : null; }).filter(Boolean); if ((!roofs.length && !stood.size && !bents.length) || !READY) return null; const heads = new Map(), less = new Map(), lost = new Map(), high = new Map(), W = [...geo.walls.values()], add = (m, k, L) => { if (L.length) m.set(k, [...(m.get(k) || []), ...L]); }, base = (sh) => sh.at?.o[2] ?? 0, R0 = metOf(state.shapes);
  // where a side ends over a wall of a higher part, what is under the roof goes on over that wall
  const past = (sh) => { const run = { ...(R0?.run.get(sh.id) || {}) }; for (const k of R0?.open.get(sh.id) || []) { const l = sides(sh).find((q) => q.key === k); run[k] = Math.max(0, ...held(sh, k).map((g) => Math.min(g.t * CELL_IN, Math.max(...flatOf(g).flat().map((p) => (p[0] * CELL_IN - l.a[0]) * l.o[0] + (p[1] * CELL_IN - l.a[1]) * l.o[1]))))) + 0.02; } return run; }, sides = (sh) => (bends(sh) ? [] : linesUnder(sh)), on_ = (l, g, x0, x1) => Math.abs(intersect([strip(l, x0, x1).map((p) => p.map((x) => x / CELL_IN))], flatOf(g)).reduce((a, r) => a + ringArea(r), 0)) * CELL_IN * CELL_IN > Math.min(12, l.l / 4), held = (sh, k) => by(sh, `held${k}|${uid(geo)}`, () => { const l = sides(sh).find((q) => q.key === k); return W.filter((g) => on_(l, g, 0, 1.5) || Math.abs(intersect([strip(l, -g.t * CELL_IN + 0.1, 1.5).map((p) => p.map((x) => x / CELL_IN))], flatOf(g)).reduce((a, r) => a + ringArea(r), 0)) * CELL_IN > g.t * (g.t * CELL_IN + 1.5) * 2); });
  // The sides of a roof that a lower part runs into: the wall there may be counted with the lower part, and has to go up to this roof all the same, or it is open over the roof of the lower one
  const beside = (sh) => sides(sh).filter((l) => !l.meets && roofs.some((o) => o !== sh && sides(o).some((m) => m.meets && facing(l, m)))).map((l) => l.key);
  const under_ = new Map(roofs.map((sh) => [sh, belly(sh, past(sh))])), B_ = (sh) => under_.get(sh), rooms = new Map(roofs.map((sh) => [sh, R0?.rooms.get(sh.id) || []]));
  const seats = new Map(roofs.map((sh) => [sh, sh.slope.on.map((id) => geo.walls.get(id)).filter(Boolean)])), live = roofs.filter((sh) => seats.get(sh).length && B_(sh)); if (!live.length && !stood.size && !bents.length) return null;
  // A wall one can look over (a rail, a porch wall) stays as it is where every slope over it starts higher. Any other one is there to close a room, and rises: beside a higher wall in the same line, or between two parts of the house
  const low_ = (sh, g, h, seat) => { if (h >= Math.min(seat, RAIL) - 0.01 || live.some((o) => o !== sh && sides(o).some((l) => l.meets && held(o, l.key).includes(g)))) return false; const S = sides(sh).filter((l) => !l.meets && on_(l, g, -1.5, 0)); return !S.length || !S.some((l) => l.S.eave == null || base(sh) + l.S.p.find((q) => q[1] != null)[0] <= h + 0.01); };
  for (const sh of live) {
    const m = B_(sh), B = box(m), on = seats.get(sh), seat = Math.max(...on.map(height)), T = above(sh, m, live.flatMap((o) => (o === sh ? [] : [B_(o), ...rooms.get(o)]))), must = new Set([...(R0?.open.get(sh.id) || []), ...beside(sh)]), ends = R0 ? sides(sh).filter((l) => must.has(l.key) || !l.meets).map((l) => l.key) : [], theirs = new Set(live.flatMap((o) => (o === sh ? [] : seats.get(o)))),
      // one wall can stand under two roofs, a stretch under each. It is counted with one of them, and rises to the other as well
      extra = [...new Set(ends.flatMap((k) => held(sh, k).filter((g) => must.has(k) || (theirs.has(g) && !low_(sh, g, height(g), seat)))))].filter((g) => !on.includes(g)), mine = new Set(on.map((g) => g.id));
    // what of the walls rises with g: all of its own, and the corners it shares, whichever wall they were given to
    const up = (g) => { const sq = thickenSq(g.P, g.t), b = ringBox(sq), L = W.filter((o) => o === g || near(ringBox(whole(o)), b)); return union([...flatOf(g), ...intersect(intersect(sq, L.flatMap(flatOf)), T.ring)]).filter((r) => Math.abs(ringArea(r)) > 1e-4); };
    // a corner of g that was given to a lower wall (that of a shed behind it): it is as high as g too
    const short = (g, h) => { const sq = thickenSq(g.P, g.t), b = ringBox(sq); return W.filter((o) => o !== g && height(o) < h - 0.05 && near(ringBox(whole(o)), b)).map((o) => [height(o), intersect(intersect(sq, flatOf(o)), T.ring).filter((r) => Math.abs(ringArea(r)) > 1e-4)]).filter((x) => x[1].length); };
    const low = (g, h) => low_(sh, g, h, seat), parts = live.flatMap((o) => (o === sh ? [] : R0?.parts.get(o.id) || []));
    if (all || !sh.hide) for (const g of [...on, ...extra]) { const h = height(g), more = extra.includes(g); if (low(g, h) && !more || B.hi[2] < h + 0.05) continue; const S = more ? [] : short(g, h), R = more ? intersect(flatOf(g), ends.flatMap((k) => { const l = sides(sh).find((q) => q.key === k); return held(sh, k).includes(g) ? [strip(l, -g.t * CELL_IN - 0.1, g.t * CELL_IN + 1).map((p) => p.map((x) => x / CELL_IN))] : []; })) : up(g), L = onto(sh, `up${h}|${uid(m)}|${parts.map(uid)}|${JSON.stringify([R, S])}`, () => [...S.flatMap(([z, r]) => good(raised(r, z, h))), ...good(raised(R, h, B.hi[2] + 1)).map((q) => common(q, m)), ...(B.lo[2] > h + 0.05 ? good(raised(R, h, B.lo[2])) : [])].filter((q) => !q.say && q.t.length).flatMap((q) => { const P = parts.filter((p) => meet(box(p), box(q))); return P.length ? good([minus(q, P)]) : [q]; }).filter((q) => volume(q) > 1)); if (L.length) { add(heads, g.id, L); add(high, g.id, [sh]); } }
    for (const g of W) { const h = height(g), b = ringBox(whole(g)), hits = (q) => box(q).lo[2] < h - 0.05 && near(b, box(q)), part = (q) => within(g, box(q).lo[2], h).map((w) => common(w, q)).filter((x) => !x.say && x.t.length && volume(x) > 1);
      const inn = T.in.filter(hits), out = mine.has(g.id) || extra.includes(g) || h > seat + 0.05 ? [] : T.out.filter(hits); if (!inn.length && !out.length) continue;
      const q = onto(sh, `off${h}|${uid(T.in)}|${JSON.stringify(flatOf(g))}`, () => { const I = inn.map((x) => [x, part(x)]).filter((x) => x[1].length), O = out.flatMap(part); return { less: [...I.map((x) => x[0]), ...O], lost: [...I.flatMap((x) => x[1]), ...O] }; }); add(less, g.id, q.less); add(lost, g.id, q.lost); }
  }
  // a bent roof (shapes.js): every wall under it that closes a room goes up to its underside, and none goes through. A rail or a low wall stays as it is, but ends there too
  // Under a floor of the level above a wall ends at that floor. And where the roof stops at a wall that has a room with a flat roof behind it, that wall goes on over the roof up to the flat one, or one would look in over it
  const skirts = new Map(), near_ = bents.length ? besideBent(state, geo) : null;
  for (const [sh, m] of bents) {
    under_.set(sh, m); const B = box(m), R = rings(m), nibs = near_.lid.length ? turned(size(W.filter((g) => height(g) >= RAIL && g.w?.kind !== 'guard').flatMap((g) => intersect(intersect(flatOf(g), R), grow(near_.lid, g.t + 0.01, true))))) : [], foot = B.lo[2] < -0.5 ? -0.5 : 1;
    const T = by(m, `over${JSON.stringify(nibs)}`, () => { const all = good(raised(R, foot, B.hi[2] + HIGH)).map((c) => minus(c, [m])).filter((q) => !q.say && q.t.length), N = nibs.length ? good(raised(nibs, foot - 1, B.hi[2] + HIGH + 1)) : [], own = N.length && make(sh); return N.length ? [...all.map((q) => minus(q, N)), ...N.map((q) => common(own, q))].filter((q) => !q.say && q.t.length) : all; });
    for (const g of W) { const h = height(g), r = size(intersect(flatOf(g), R)), rise = near_.up.length ? size(difference(r, near_.up)) : r; if (!r.length) continue;
      if ((all || !sh.hide) && g.w && g.w.kind !== 'guard' && h >= RAIL && rise.length && B.hi[2] > h + 0.02) { const L = onto(sh, `up${h}|${JSON.stringify(rise)}`, () => good(raised(rise, h, B.hi[2] + 1)).map((q) => common(q, m)).filter((q) => !q.say && q.t.length && volume(q) > 1)); if (L.length) { add(heads, g.id, L); add(high, g.id, [sh]); } }
      const L = onto(sh, `off${h}|${JSON.stringify([r, nibs])}`, () => { const hit = T.filter((q) => box(q).lo[2] < h - 0.02), gone = hit.flatMap((q) => within(g, Math.max(0, box(q).lo[2]), h).map((w) => common(w, q))).filter((x) => !x.say && x.t.length && volume(x) > 1); return { hit: gone.length ? hit : [], gone }; }); add(less, g.id, L.hit); add(lost, g.id, L.gone); if (L.hit.length) add(skirts, g.id, skirtOf(sh, foot)); }
  }
  const foot = new Map(); for (const g of W) { const on = g.w?.stands && state.shapes[g.w.stands]; if (!on?.slope) continue; const L = footOn(on, geo, g).filter((q) => box(q).lo[2] < height(g)); add(foot, g.id, L); add(lost, g.id, onto(on, `foot${uid(geo)}|${g.id}|${height(g)}`, () => within(g, 0, height(g)).flatMap((w) => L.map((q) => common(w, q))).filter((x) => !x.say && x.t.length && volume(x) > 1))); }
  if (!heads.size && !less.size && !foot.size) return null; const get = (m, id) => m.get(id) || [], top = (id) => Math.max(height(geo.walls.get(id)), ...get(heads, id).map((q) => box(q).hi[2]));
  // all that is over the top of one wall, a little wider than the wall
  const over = (id) => by(geo, `over|${id}|${uid(heads)}`, () => { const g = geo.walls.get(id), h = height(g), b = ringBox(whole(g)), x = [b.lo[0] / CELL_IN - 4, b.hi[0] / CELL_IN + 4], y = [b.lo[1] / CELL_IN - 4, b.hi[1] / CELL_IN + 4], R = [[[x[0], y[0]], [x[1], y[0]], [x[1], y[1]], [x[0], y[1]]]], up = Math.max(h, ...get(high, id).map((sh) => box(B_(sh)).lo[2])); return good(raised(R, h, top(id) + 2).map((c) => minus(c, [...get(high, id).map(B_), ...(up > h + 0.05 ? raised(R, h, up) : [])]))); }, 200), sheets = [...(R0?.parts.values() || [])], off = (id) => [...get(less, id), ...get(foot, id), ...(heads.has(id) ? [...over(id), ...sheets] : [])];      // what rises may come up beside another roof than its own, and ends at that too
  const piece = (m, id) => { if (!m.t.length || !(heads.has(id) || less.has(id) || foot.has(id))) return m; const L = off(id).filter((q) => meet(box(q), box(m))); return L.length ? by(m, `fit${L.map(uid)}`, () => { const r = minus(m, L); return r.say ? m : { v: r.v, t: r.t }; }) : m; };
  const trim = (m, id) => { const L = m.t.length && skirts.has(id) ? skirts.get(id).filter((q) => meet(box(q), box(m))) : []; if (!L.length) return m; const r = minus(m, L); return r.say ? m : { v: r.v, t: r.t }; };
  const at = (g, [x, y]) => { let z = Math.max(height(g), ...get(heads, g.id).map((q) => upright(q, x, y).at(-1) ?? 0)); for (const q of get(less, g.id)) { const u = upright(q, x, y)[0]; if (u < z) z = u; } return z; };
  return { key: `${live.map((sh) => uid(sh))}|${[...stood].map(uid)}|${!!all}${bents.map(([sh]) => `b${uid(sh)}`)}${near_ ? near_.key : ''}`, heads, less: [...new Set([...less.values(), ...foot.values()].flat())], top, off, piece, trim, own: (id) => heads.has(id) || less.has(id) || foot.has(id), taller: (id) => heads.has(id), at, lost: (id) => get(lost, id), marks: (id) => [...get(heads, id), ...get(lost, id)] };
}
// where an upright line through a point of the plan (cells) goes in and out of a mesh, from below
function upright(m, X, Y) {
  const x = X * CELL_IN, y = Y * CELL_IN, z = []; for (const [i, j, k] of m.t) { const a = m.v[i], b = m.v[j], c = m.v[k], d = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); if (Math.abs(d) < 1e-9) continue; const u = ((x - a[0]) * (c[1] - a[1]) - (y - a[1]) * (c[0] - a[0])) / d, v = ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / d; if (u >= -1e-9 && v >= -1e-9 && u + v <= 1 + 1e-9) z.push(a[2] + (b[2] - a[2]) * u + (c[2] - a[2]) * v); }
  return z.sort((p, q) => p - q);
}
// How much higher an opening could be before it meets the roof over its wall, in inches; less than nothing: it already runs into it. null: no roof changes that wall
export function roomOver(K, g, o) {
  if (!K?.fit?.own(g?.id)) return null; const F = frame(g.w), P = facets(outline(o), 0.05), t = g.t / 2 - 0.01, lo = Math.min(...P.map((p) => p[0])), hi = Math.max(...P.map((p) => p[0]));
  // where to look: its own corners, and where the top of the wall has one
  const at = new Set(P.map((p) => p[0])); for (const m of K.fit.marks(g.id)) for (const p of m.v) { const q = [p[0] / CELL_IN, p[1] / CELL_IN], s = F.along(q), f = F.at(s); if (Math.abs((q[0] - f.p[0]) * f.n[0] + (q[1] - f.p[1]) * f.n[1]) < g.t / 2 + 0.05) { const u = (s - o.s) * CELL_IN; if (u > lo && u < hi) at.add(u); } }
  let room = Infinity; for (const u of at) {
    let z = -Infinity; P.forEach((a, i) => { const b = P[(i + 1) % P.length]; if (u < Math.min(a[0], b[0]) - 1e-9 || u > Math.max(a[0], b[0]) + 1e-9) return; z = Math.max(z, Math.abs(a[0] - b[0]) < 1e-9 ? Math.max(a[1], b[1]) : a[1] + ((b[1] - a[1]) * (u - a[0])) / (b[0] - a[0])); });
    const f = F.at(Math.max(0.01, Math.min(F.L - 0.01, o.s + Math.max(lo + 0.05, Math.min(hi - 0.05, u)) / CELL_IN))); for (const k of [-t, t]) room = Math.min(room, K.fit.at(g, [f.p[0] + f.n[0] * k, f.p[1] + f.n[1] * k]) - z);
  }
  return Math.abs(room) < 0.01 ? 0 : room;
}
// What the cuts and the roofs of a level do to its walls, or null if nothing: { cuts: [{ id, mesh, only }], fit (above), wall(mesh, ids): the solid of built.js with the cuts taken out,
// piece(mesh, wall id): one piece of a wall, fitted and cut, hits(wall id), changed(wall id): it is not the plain wall, heads(wall id): what a roof adds to it }. A cut made for some walls
// is that cut less every other wall that stands in it, as an opening is (built.js): the walls are one solid, and the one behind keeps its own part
const limited = new Map();
// The niches of a level (niche.js), as cuts in the wall they are in. What stands in one stays: mesh is the niche less that, for a wall that is one solid with it; whole is for the wall by itself
const nicheCuts = (geo) => (geo.niches || []).filter((g) => g.body && geo.walls.has(g.wall)).map((g) => { const on = (geo.solids || []).filter((b) => b.body && b.wall === g.wall && b.form?.o.held && meet(box(b.body), box(g.body))); return { id: g.id, only: [g.wall], niche: true, whole: g.body, mesh: on.length ? by(g.body, on.map((b) => uid(b.body)).join(), () => { const r = minus(g.body, on.map((b) => b.body)); return r.say ? g.body : r; }) : g.body }; });
// a beam that ends in a wall sits in a pocket of its own shape, cut in that wall alone (framing.js)
export function cutLevel(state, geo, clearIn = null, { all = false } = {}) {
  const { pockets } = framingOf(state), { cuts: own } = shapesOf(state), cuts = [...own, ...shellCuts(state), ...stairCuts(state), ...pockets, ...nicheCuts(geo)], roofs = [...new Set([...roofsOn(state), ...bentOn(state), ...standOn(state, geo)])]; if ((!cuts.length && !roofs.length) || !READY) return null; return by(geo, `${clearIn}|${all && roofs.some((r) => r.hide)}|${cuts.map((c) => `${uid(c.mesh)}:${c.only || ''}`).join()}|${roofs.map(uid)}${roofs.some(bentRoof) ? besideBent(state, geo).key : ''}`, () => {
    const W = [...geo.walls.values()], height = (g) => builtTo(g, clearIn), fit = fitOf(state, geo, height, all), top = (g) => fit?.top(g.id) ?? height(g), C = [], hit = new Map();
    for (const c of cuts) {
      const B = box(c.mesh), at = W.filter((g) => (!c.only || c.only.includes(g.id)) && B.lo[2] < top(g) && B.hi[2] > 0 && near(ringBox(whole(g)), B)); if (!at.length) continue; for (const g of at) hit.set(g.id, [...(hit.get(g.id) || []), c.id]);
      let mesh = c.mesh; if (c.only) { const other = W.filter((g) => !c.only.includes(g.id) && near(ringBox(whole(g)), B)).flatMap(whole); if (other.length) { const k = `${uid(c.mesh)}|${JSON.stringify(other)}`; mesh = limited.get(k); if (!mesh) { const no = raised(union(other), -2, Math.max(2, B.hi[2]) + 2).filter((q) => !q.say), r = no.length ? minus(c.mesh, no) : c.mesh; mesh = r.say ? c.mesh : r === c.mesh ? r : { v: r.v, t: r.t, faces: Object.fromEntries([...new Set(r.t.map((t) => t.s))].map((s) => [s, r.from?.[s]?.[0] === 0 ? { ...c.mesh.faces?.[r.from[s][1]] } : {}])) }; if (limited.size > 60) limited.delete(limited.keys().next().value); limited.set(k, mesh); } } }
      C.push({ id: c.id, mesh, only: c.only, ...(c.frame ? { frame: true } : {}), ...(c.niche ? { niche: true, whole: c.whole } : {}), ...(c.shell ? { shell: true } : {}) });
    }
    if (!C.length && !fit) return null; const mine = (id) => C.filter((c) => !c.only || c.only.includes(id)).map((c) => (c.whole ? { id: c.id, mesh: c.whole } : c)), piece = (m, id) => { const q = fit ? fit.piece(m, id) : m; return hit.has(id) && q.t.length ? carved(q, mine(id)) : q; };
    return { cuts: C, fit, hits: (id) => hit.get(id) || [], changed: (id) => hit.has(id) || !!fit?.own(id), heads: (id) => (fit?.heads.get(id) || []).map((m) => piece(m, id)).filter((m) => m.t.length), wall: (m, ids) => carved(m, ids && [...ids].every((i) => !geo.walls.has(i)) ? C.filter((c) => !c.only) : C), piece };
  });
}
// The walls with only the doors and windows that still have a wall to stand in: where a shell takes all of the wall round one, its frame, boards and glass go with it. The same geometry if that is so for none
export function openLeft(geo, K) {
  const C = K?.cuts.filter((c) => c.shell) || []; if (!C.length) return geo; return by(geo, `left${C.map((c) => uid(c.mesh))}`, () => {
    const gone = (g, o) => { const w = o.of || o, s0 = o.s0 ?? w.s0 ?? w.s, s1 = o.s1 ?? w.s1 ?? s0 + (w.width ?? 0); if (!g.w || !(s1 > s0)) return false; const F = frame(g.w), a = Math.max(0, w.sill ?? 0), b = Math.max(a + 1, Math.min(w.head ?? 80, g.w.height ?? Infinity)); return [[0.5, 0.5], [0.05, 0.05], [0.95, 0.05], [0.05, 0.95], [0.95, 0.95]].every(([p, q]) => { const at = F.at(s0 + (s1 - s0) * p).p, z = a + (b - a) * q; return C.some((c) => upright(c.mesh, at[0] + 1.3e-4, at[1] + 1.7e-4).filter((x) => x < z).length % 2 === 1); }); };
    let any = false; const W = new Map([...geo.walls].map(([id, g]) => { const L = g.openings?.filter((o) => !gone(g, o)); if (!L || L.length === g.openings.length) return [id, g]; any = true; return [id, { ...g, openings: L }]; })); return any ? { ...geo, walls: W } : geo; });
}
// The pieces a wall is made of (prisms.js), as meshes: to show one wall by itself, with what is cut out of it
export function piecesOf(geo, id, clearIn = null, fit = null) {      // fit: as high as a roof takes it (cutLevel). Its pieces still have to be fitted: piece()
  return by(geo, `piece|${id}|${clearIn}|${fit?.key || ''}`, () => wallPrisms({ walls: new Map([[id, geo.walls.get(id)]]) }, false, clearIn, fit).filter((q) => ['wall', 'sill', 'head'].includes(q.part)).flatMap((q) => {
    if (q.mesh) return [mapped(q.mesh, ([x, y, z]) => [x * CELL_IN, y * CELL_IN, z * 12])];
    if (q.slices) return q.slices.map(({ ring: R, z: [a0, b0, a1, b1] }) => { const v = [...R.map(([x, y], i) => [x * CELL_IN, y * CELL_IN, [a0, a1, a1, a0][i] * 12]), ...R.map(([x, y], i) => [x * CELL_IN, y * CELL_IN, [b0, b1, b1, b0][i] * 12])], t = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], ...[0, 1, 2, 3].flatMap((i) => { const n = (i + 1) % 4; return [[i, n, n + 4], [i, n + 4, i + 4]]; })].filter((T) => new Set(T.map((i) => v[i].join())).size === 3).map((T) => { T.s = 1; return T; }); return mapped({ v, t }, (p) => p); });
    return raised(q.rings, q.y0 * 12, q.y1 * 12).filter((m) => !m.say);
  }), 400);
}
// A slab or a roof with its level's cuts taken out: its solids, or null if no cut touches it. what: 'slab' or 'roof'
export const slabCuts = (state, what) => shapesOf(state).cuts.filter((c) => !c.only || c.only.includes(what));
export function slabParts(state, rings, z0, z1, what = 'slab', smooth) {
  if (!rings?.length || !READY) return null; const soft = what === 'slab' ? softCuts(state, rings, z0, z1) : [], C = [...slabCuts(state, what), ...shellCuts(state), ...soft].filter((c) => { const b = box(c.mesh); return b.lo[2] < z1 - 1e-3 && b.hi[2] > z0 + 1e-3; }); if (!C.length) return null;
  const whole = soft.length && !smooth ? by(rings, `soft${z0},${z1}`, () => raised(rings, z0, z1, (p, turn) => turn < 20).filter((m) => !m.say)) : slabMesh(rings, z0, z1, smooth), cut = whole.map((m) => carved(m, C)); return cut.every((m, i) => m === whole[i]) ? null : cut.filter((m) => m.t.length);
}
// a thin sheet over the edge of a floor (its skirt, the siding that runs on over it) ends where that floor does: { v, t }, the sheet less what the cuts take. at: where its face is, in: which way the floor lies
// what sheetLess would take from it, as text: '' where nothing
export const shellKey = (state, what = 'slab') => (READY ? [...slabCuts(state, what), ...shellCuts(state)].map((c) => `${uid(c.mesh)}`).join() : '');
export function sheetLess(state, m, what = 'slab') {
  const C = [...slabCuts(state, what), ...shellCuts(state)]; if (!C.length || !READY) return m; const [a, b, c] = m.t[0].map((i) => m.v[i]), u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n); if (!(l > 1e-9)) return m;
  const N = n.map((x) => x / l), k = m.v.length, q = m.v.slice(), t = []; for (const p of m.v) q.push(p.map((x, i) => x - N[i] * 0.05)); const put = (T, s) => { T.s = s; t.push(T); }, E = new Map(); for (const T of m.t) { put([...T], 1); put([T[0] + k, T[2] + k, T[1] + k], 2); for (let i = 0; i < 3; i++) { const x = T[i], y = T[(i + 1) % 3]; if (E.has(`${y},${x}`)) E.delete(`${y},${x}`); else E.set(`${x},${y}`, [x, y]); } } let s = 3; for (const [x, y] of E.values()) { put([y, x, x + k], s); put([y, x + k, y + k], s++); }
  const solid = { v: q, t, faces: {} }; if (!closed(solid) || !C.some((c) => meet(box(c.mesh), box(solid)))) return m; const r = minus(solid, C.map((c) => c.mesh)); if (r.say) return m; return { v: r.v, t: r.t.filter((T) => r.from[T.s]?.[0] === 0 && r.from[T.s][1] === 1) };
}
// the cuts that really take something out of it
export const slabHits = (state, rings, z0, z1, what = 'slab') => { const W = rings?.length && READY ? slabMesh(rings, z0, z1) : []; return [...slabCuts(state, what), ...shellCuts(state)].filter((c) => W.some((m) => carved(m, [c]) !== m && Math.abs(volume(carved(m, [c])) - volume(m)) > 1)); };
export const slabMesh = (rings, z0, z1, smooth) => by(rings, `slab${z0},${z1}`, () => raised(rings, z0, z1, smooth).filter((m) => !m.say));

// The holes the cuts make in one straight wall, seen square on: [{ id, rings: [[along the wall in cells from its start, inches up]...] }], at the middle of its thickness
export function cutsOnWall(K, g, F) {
  if (!K || F.arc || F.spline) return []; const P = F.at(0), on = K.hits(g.id); return on.length ? by(g, `on${K.cuts.map((c) => uid(c.mesh))}`, () => K.cuts.filter((c) => !c.frame && !c.niche && on.includes(c.id)).map((c) => { const m = mapped(c.mesh, ([x, y, z]) => { const a = x / CELL_IN - P.p[0], b = y / CELL_IN - P.p[1]; return [(a * P.t[0] + b * P.t[1]) * CELL_IN, z, (a * P.n[0] + b * P.n[1]) * CELL_IN]; }); return { id: c.id, rings: sliceAt(m, 0).map((r) => r.map(([s, z]) => [s, z * CELL_IN])) }; }).filter((q) => q.rings.length)) : [];
}
// What a roof adds to a straight wall and what it takes off it, seen square on: { up, off }, the same kind of rings. side: from which side one looks, 1 the way its normal points. It is what
// that face of the wall shows from a to b (cells along it): round an outside corner that is the end of the next wall
export function roofOnWall(K, geo, g, F, side = 1, [a, b] = [0, F.L]) {
  const out = { up: [], off: [] }; if (!K?.fit || !g || F.arc || F.spline) return out; const P = F.at(0), at = (side * (g.t - 0.03) * CELL_IN) / 2, L = [...geo.walls.keys()].filter((id) => K.fit.own(id));
  const face = (h) => by(h, `square${side}${P.p},${P.t}`, () => { const m = mapped(h, ([x, y, z]) => { const p = x / CELL_IN - P.p[0], q = y / CELL_IN - P.p[1]; return [(p * P.t[0] + q * P.t[1]) * CELL_IN, z, (p * P.n[0] + q * P.n[1]) * CELL_IN]; }); return sliceAt(m, at).map((r) => r.map(([s, z]) => [s, z * CELL_IN])); });
  // from where to where this wall itself is on that face. Before and after it: at a corner the end of the next wall, else it stands in another wall, and its top simply carries on
  const on = flatOf(g).flatMap((r) => r.flatMap((p, i) => { const q = r[(i + 1) % r.length], n = ([x, y]) => (x - P.p[0]) * P.n[0] + (y - P.p[1]) * P.n[1] - at / CELL_IN, m = n(p), o = n(q); if ((m > 0) === (o > 0)) return []; const k = m / (m - o); return [(p[0] + (q[0] - p[0]) * k - P.p[0]) * P.t[0] + (p[1] + (q[1] - p[1]) * k - P.p[1]) * P.t[1]]; })), own = [K.heads(g.id).flatMap(face), K.fit.lost(g.id).flatMap(face)]; for (const r of own.flat()) on.push(...r.map((p) => p[0])); const lo = on.length ? Math.min(...on) : 0, hi = on.length ? Math.max(...on) : F.L, corner = [a < -1e-6, b > F.L + 1e-6];
  const mine = (r) => [r.map(([u, z]) => [!corner[0] && u < lo + 0.03 ? Math.min(a, u) : !corner[1] && u > hi - 0.03 ? Math.max(b, u) : u, z])], next = (r) => { const s = r.map((p) => p[0]), x = Math.min(...s), y = Math.max(...s), R = corner[0] && x < lo - 0.02 && y > a + 0.02 ? [a, lo] : corner[1] && y > hi + 0.02 && x < b - 0.02 ? [hi, b] : null; return R ? [r.map(([u, z]) => [Math.max(R[0], Math.min(R[1], u)), z])] : []; };
  out.up.push(...own[0].flatMap(mine)); out.off.push(...own[1].flatMap(mine)); for (const id of L) if (id !== g.id) { out.up.push(...K.heads(id).flatMap(face).flatMap(next)); out.off.push(...K.fit.lost(id).flatMap(face).flatMap(next)); } return out;
}
// all of it for one level, for the drawings made from built.js (partsOf). null where there is nothing to add or take away
export function carving(state, geo, clearIn = null) {
  const q = shapesOf(state), beams = framingOf(state).bodies.filter((b) => !b.hide), K = geo ? cutLevel(state, geo, clearIn) : null; if (!q.drawn.length && !q.cuts.length && !stairCuts(state).length && !beams.length && !K && !shellCuts(state).length) return null; const smooth = geo ? smoothOf([...geo.walls.values()]) : undefined;
  return { bodies: beams.length ? [...q.drawn, ...beams] : q.drawn, fit: K?.fit || null, cuts: K?.cuts || [], left: K && geo ? openLeft(geo, K) : null, wall: (m, ids) => (K ? K.wall(m, ids) : m), piece: (m, id) => (K ? K.piece(m, id) : m), slab: (rings, z0, z1, what) => slabParts(state, rings, z0, z1, what, smooth) };
}

// ---------- what a plan needs of a solid ----------
const cells = (R) => R.map((r) => r.map(([x, y]) => [x / CELL_IN, y / CELL_IN])), rings = (m) => { const r = shadow(m); return r?.say ? [] : cells(r).filter((q) => Math.abs(ringArea(q)) > 1e-4); };
// its cut face at a height: rings in cells, holes the other way round
export const sliceAt = (m, z) => by(m, `at${z}`, () => { const b = box(m); if (!(b.lo[2] < z && b.hi[2] > z)) return []; let c = clipMesh(m, 2, z, -1); if (!c.loops.length) c = clipMesh(m, 2, z + 1.7e-4, -1); return cells(c.loops); });
// { cut: its face at height z, low: the ground covered by what is under z, lines: the edges seen of that from above [[a, b, heavy]...], over: outline of what is above z, where it is not
// the same as the cut face, lo, hi }. Points in cells
export function planOf(m, z = PLAN_CUT) {
  if (m.rough && m.foot) { const b = box(m), lo = b.lo[2], hi = b.hi[2]; return { lo, hi, cut: [], low: lo < z ? m.foot : [], lines: [], over: hi > z ? m.foot : [] }; } if (m.pre && z === PLAN_CUT) return m.pre.plan;
  return by(m, `plan${z}`, () => {
    const b = box(m), lo = b.lo[2], hi = b.hi[2], cut = lo < z && hi > z ? sliceAt(m, z) : [], out = { lo, hi, cut, low: [], lines: [], over: [] }, A = (R) => Math.abs(R.reduce((a, r) => a + ringArea(r), 0));
    if (lo < z - 1e-3) {
      const under = hi > z && READY ? trimmed(m, [0, 0, -1], -z) : m; if (!under.say) out.low = rings(under);      // also where the plane passes between two of its parts: the ones above it cover nothing down here
      // straight through, up and down, nothing of it is seen beside its cut face
      if (!cut.length || !out.low.length || A(out.low) > A(cut) * 1.002 + 1e-3) { const r = project([{ mesh: m, mat: 'shape' }], { o: [0, 0, z], r: [1, 0, 0], u: [0, 1, 0], d: [0, 0, -1] }, { cut: hi > z, faces: false }); out.lines = r.lines.filter((l) => hi <= 0.5 || l.w < z + 0.5).map((l) => [[l.a[0] / CELL_IN, l.a[1] / CELL_IN], [l.b[0] / CELL_IN, l.b[1] / CELL_IN], l.cls !== 'sharp']); }
    }
    if (hi > z + 1e-3) { const up = lo < z ? trimmed(m, [0, 0, 1], z) : m, R = up.say ? [] : rings(up); if (!cut.length || A(R) > A(cut) * 1.01 + 1e-3 || A(R) < A(cut) * 0.99) out.over = R; }
    return out;
  });
}
// The ground one shape covers, all its copies: rings in cells, holes the other way round. Exact; where the solid library is not there or the shape cannot be made, near enough
const feet = new WeakMap();
export function footOf(sh) { let r = feet.get(sh); if (!r) { const m = solidOf(sh); r = m.say || m.rough ? [] : m.pre?.foot || by(m, 'foot', () => rings(m)); if (!r.length) r = shapeFoot(sh).rings; if (!m.rough) feet.set(sh, r); } return r; }
export const preOf = (m) => ({ plan: planOf(m), foot: rings(m) });      // what a plan asks first, worked out where the solid is (solids-work.js)
// how far a point of the plan (cells) is from the ground a shape covers: 0 on it
export function offFoot(sh, [x, y]) {
  let c = false, best = Infinity; for (const r of footOf(sh)) for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
    const L = (xj - xi) ** 2 + (yj - yi) ** 2, t = L ? Math.max(0, Math.min(1, ((x - xi) * (xj - xi) + (y - yi) * (yj - yi)) / L)) : 0; best = Math.min(best, Math.hypot(x - xi - (xj - xi) * t, y - yi - (yj - yi) * t));
  }
  return c ? 0 : best;
}
export { solidOf, boxOf, READY };
