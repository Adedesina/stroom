// carve.js: the shapes of a level where they meet the rest of the building (2026-12-22). What a cut takes out of walls, glass, the floor slab and the roof of its own level, and
// what plans need from a solid: its cut face, what is seen below the cut, what hangs over it, the ground it covers. The solids themselves are made in solids.js.
// 3D, section, plan, elevation and IFC all ask here, so a hole is the same hole in each. Nothing here touches the page.
//
// A mesh is in inches in its level's space, and never changed: what is worked out for one is kept by the mesh itself. An edit to one shape gives that shape a new mesh, the others
// keep theirs, and so does everything worked out for them.
//
// Which cuts reach what: a cut with no list (`only`) goes through all it touches on its level. A list may hold the ids of shapes and of walls, and the words 'slab' and 'roof'.
import { shapesOn, solidOf, boxOf, turn, isExact } from './solids.js';
import { minus, trimmed, shadow, joined, common, READY } from './csg.js';
import { clipMesh, volume } from './loft.js';
import { raised, project, smoothOf, edgesOf } from './built.js';
import { shapeFoot } from './shapes.js';
import { union, ringArea, CELL_IN } from './walls.js';
import { wallPrisms } from './prisms.js';
import { mapped } from './form.js';
import { stairCuts } from './stairwalls.js';
import { askedOf, answered } from './fitted.js';
import { softCuts } from './softedge.js';
import { landOf } from './ground.js';
import { grounded } from './groundbody.js';

export const PLAN_CUT = 48;      // inches above the floor: where a plan is cut
const NONE = { bodies: [], cuts: [], wrong: [], drawn: [] }, uids = new WeakMap(); let last = 0; const uid = (o) => { if (!uids.has(o)) uids.set(o, ++last); return uids.get(o); };
const keep = new WeakMap(), by = (o, k, make, most = 80) => { let m = keep.get(o); if (!m) keep.set(o, (m = new Map())); if (!m.has(k)) { if (m.size >= most) m.delete(m.keys().next().value); m.set(k, make()); } return m.get(k); };
const box = (m) => by(m, 'box', () => boxOf(m)), meet = (a, b, e = 1e-3) => a.lo.every((x, k) => x < b.hi[k] - e && b.lo[k] < a.hi[k] - e), bare = (id) => id === 'slab' || id === 'roof';

// ---------- the shapes ----------
// All of a level's shapes: what shapesOn gives, and drawn: the bodies that are not hidden. Kept as long as every shape in it is the same object
const seen = new WeakMap();
export function shapesOf(state) {
  const S = state?.shapes; if (!S) return NONE; const L = Object.values(S); if (!L.length) return NONE; const had = seen.get(S), asked = askedOf(state), land = landOf(state); if (had && had.asked === asked && had.land === land && had.L.length === L.length && had.L.every((x, i) => x === L[i]) && (!had.rough || (had.at === turn() && !isExact()))) return had.r;
  let r = asked ? answered(state, shapesOn(state)) : shapesOn(state); if (land || L.some((sh) => sh.ground)) r = grounded(state, r); for (const b of r.bodies) if (b.mesh.rough && !b.ground) b.mesh.foot = b.ids.flatMap((id) => shapeFoot(S[id]).rings);      // not joined yet: its plan is only its outline
  r.drawn = r.bodies.filter((b) => !b.hide).map((b) => ({ ...b, look: lookOf(b) })); seen.set(S, { L, r, asked, land, at: turn(), rough: [...r.bodies, ...r.cuts].some((b) => b.mesh.rough) }); return r;
}
export const bodiesOf = (state) => shapesOf(state).drawn;
// how a drawing treats it: a floor and a roof as slabs, what stands about in a room as furniture, glass as glass, a plain mass hatched
// where it is cut and not solid ink: it can be as big as a building
const lookOf = (b) => (b.as === 'ground' ? `ground-${b.mat}` : b.as === 'fill' ? (b.mat === 'water' ? 'stair-paper' : 'stair-hatch') : b.mat === 'glass' ? 'glass' : b.as === 'floor' || b.as === 'roof' ? 'slab' : b.as === 'planter' || b.as === 'bench' ? 'furn' : b.as === 'mass' ? 'mass' : 'shape');

// ---------- cutting ----------
// A mesh less these cuts: [{ id, mesh }]. The same mesh if none touches it. faces[s].id says which cut made a surface. If it cannot be done it stays whole
export function carved(m, cuts) {
  const B = box(m), C = cuts.filter((c) => meet(box(c.mesh), B)); if (!C.length || !READY || !m.t.length) return m;
  return by(m, C.map((c) => uid(c.mesh)).join(), () => { const r = minus(m, C.map((c) => c.mesh)); if (r.say) { if (volume(m) > 0 && C.some((c) => covers(c.mesh, m))) return { v: [], t: [], faces: {} }; console.warn('A cut could not be made:', r.say); return m; }
    const faces = {}; for (const T of r.t) if (!(T.s in faces)) { const q = r.from?.[T.s]; faces[T.s] = q && q[0] ? { ...C[q[0] - 1].mesh.faces?.[q[1]], id: C[q[0] - 1].id, cut: true } : { ...(q && m.faces?.[q[1]]) }; } return { v: r.v, t: r.t, faces }; });
}
// Where two solids that are not joined stand in each other: the line their surfaces meet in, [[p, q]...] in inches. free: may it be worked out now? null while it may not
export function seams(bodies, free = () => true) {
  const out = []; let all = true; for (let i = 0; i < bodies.length; i++) for (let j = i + 1; j < bodies.length; j++) {
    const [a, b] = [bodies[i].mesh, bodies[j].mesh]; if (!READY || a.rough || b.rough || !a.t.length || !b.t.length || a.t.length + b.t.length > 40000 || !meet(box(a), box(b))) continue; const m = keep.get(a), k = `seam${uid(b)}`; if (!m?.has(k) && !free()) { all = false; continue; }
    out.push(...by(a, k, () => { const u = joined([a, b]); if (u.say || !u.from) return []; return edgesOf(u).list.filter((e) => { const [p, q] = e.f.map((f) => u.from[u.t[f].s]?.[0]); return p != null && q != null && p !== q && e.turn > 1; }).map((e) => [u.v[e.a], u.v[e.b]]); }));
  } return { lines: out, all };
}
const covers = (c, m) => { const a = box(c), b = box(m); return a.lo.every((x, k) => x <= b.lo[k] + 1e-3) && a.hi.every((x, k) => x >= b.hi[k] - 1e-3); };
const ringBox = (R) => { const b = { lo: [Infinity, Infinity], hi: [-Infinity, -Infinity] }; for (const r of R) for (const p of r) for (const k of [0, 1]) { b.lo[k] = Math.min(b.lo[k], p[k] * CELL_IN); b.hi[k] = Math.max(b.hi[k], p[k] * CELL_IN); } return b; };
const whole = (g) => [...g.rings, ...(g.openings || []).flatMap((o) => o.rings || [])].filter((r) => Math.abs(ringArea(r)) > 1e-6), near = (r, c) => [0, 1].every((k) => r.lo[k] < c.hi[k] && c.lo[k] < r.hi[k]);
// What the cuts of a level do to its walls: { cuts: [{ id, mesh, only }], wall(mesh, ids), piece(mesh, wall id), hits(wall id) }, or null if nothing is cut. A cut made for some walls
// is that cut less every other wall that stands in it, as an opening is (built.js): the walls are one solid, and the one behind keeps its own part
// The walls a roof rests on (slope.on) rise to its underside, or its gables would stand open: { wall id: [the solid that comes on top of it...] }. A wall lower than the others stays as it is
const roofsOn = (state) => Object.values(state?.shapes || {}).filter((sh) => sh.slope?.on?.length);
const belly = (sh) => by(sh, 'belly', () => { const { repeat, wave, ...q } = sh, { on, ...slope } = sh.slope, m = solidOf({ ...q, slope: { ...slope, thick: 0 } }); return m.say ? null : m; });      // all that is under its slopes
function headsOf(roofs, geo, height) {
  const out = new Map(); for (const sh of roofs) {
    const m = belly(sh), on = sh.slope.on.map((id) => geo.walls.get(id)).filter(Boolean); if (!m || !on.length) continue; const B = box(m), seat = Math.max(...on.map(height)), base = sh.at?.o[2] ?? 0;
    for (const g of on) { const h = height(g); if (h < seat - 0.01 || B.hi[2] < h + 0.05) continue; const L = [...raised(union(whole(g)), h, B.hi[2] + 1).filter((q) => !q.say).map((q) => common(q, m)), ...(base > h + 0.05 ? raised(union(whole(g)), h, base) : [])].filter((q) => !q.say && q.t.length && volume(q) > 1); if (L.length) out.set(g.id, [...(out.get(g.id) || []), ...L]); }
  } return out;
}
const limited = new Map();
// heads(id): what a roof adds to that wall, less what is cut out of it. changed(id): it is not the plain wall
export function cutLevel(state, geo, clearIn = null) {
  const cuts = [...shapesOf(state).cuts, ...stairCuts(state)], roofs = roofsOn(state); if ((!cuts.length && !roofs.length) || !READY) return null; return by(geo, `${clearIn}|${cuts.map((c) => `${uid(c.mesh)}:${c.only || ''}`).join()}|${roofs.map(uid)}`, () => {
    const W = [...geo.walls.values()], height = (g) => (g.w?.height != null ? Math.min(g.w.height, clearIn ?? Infinity) : clearIn ?? g.h), H = headsOf(roofs, geo, height), top = (g) => Math.max(height(g), ...(H.get(g.id) || []).map((m) => box(m).hi[2])), C = [], hit = new Map();
    for (const c of cuts) {
      const B = box(c.mesh), at = W.filter((g) => (!c.only || c.only.includes(g.id)) && B.lo[2] < top(g) && B.hi[2] > 0 && near(ringBox(whole(g)), B)); if (!at.length) continue; for (const g of at) hit.set(g.id, [...(hit.get(g.id) || []), c.id]);
      let mesh = c.mesh; if (c.only) { const other = W.filter((g) => !c.only.includes(g.id) && near(ringBox(whole(g)), B)).flatMap(whole); if (other.length) { const k = `${uid(c.mesh)}|${JSON.stringify(other)}`; mesh = limited.get(k); if (!mesh) { const no = raised(union(other), -2, Math.max(2, B.hi[2]) + 2).filter((q) => !q.say), r = no.length ? minus(c.mesh, no) : c.mesh; mesh = r.say ? c.mesh : r === c.mesh ? r : { v: r.v, t: r.t, faces: Object.fromEntries([...new Set(r.t.map((t) => t.s))].map((s) => [s, r.from?.[s]?.[0] === 0 ? { ...c.mesh.faces?.[r.from[s][1]] } : {}])) }; if (limited.size > 60) limited.delete(limited.keys().next().value); limited.set(k, mesh); } } }
      C.push({ id: c.id, mesh, only: c.only });
    }
    if (!C.length && !H.size) return null; const all = (id) => C.filter((c) => !c.only || c.only.includes(id)), piece = (m, id) => (hit.has(id) ? carved(m, all(id)) : m), risen = (m, ids) => { const L = [...(ids || H.keys())].flatMap((id) => H.get(id) || []); return L.length ? by(m, `up${L.map(uid)}`, () => { const j = joined([m, ...L]); return j.say ? m : { v: j.v, t: j.t }; }) : m; };
    return { cuts: C, hits: (id) => hit.get(id) || [], changed: (id) => hit.has(id) || H.has(id), heads: (id) => (H.get(id) || []).map((m) => piece(m, id)).filter((m) => m.t.length), wall: (m, ids) => carved(risen(m, ids), ids && [...ids].every((i) => !geo.walls.has(i)) ? C.filter((c) => !c.only) : C), piece };
  });
}
// The pieces a wall is made of (prisms.js), as meshes: to show one wall by itself, with what is cut out of it
export function piecesOf(geo, id, clearIn = null) {
  return by(geo, `piece|${id}|${clearIn}`, () => wallPrisms({ walls: new Map([[id, geo.walls.get(id)]]) }, false, clearIn).filter((q) => ['wall', 'sill', 'head'].includes(q.part)).flatMap((q) => {
    if (q.mesh) return [mapped(q.mesh, ([x, y, z]) => [x * CELL_IN, y * CELL_IN, z * 12])];
    if (q.slices) return q.slices.map(({ ring: R, z: [a0, b0, a1, b1] }) => { const v = [...R.map(([x, y], i) => [x * CELL_IN, y * CELL_IN, [a0, a1, a1, a0][i] * 12]), ...R.map(([x, y], i) => [x * CELL_IN, y * CELL_IN, [b0, b1, b1, b0][i] * 12])], t = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], ...[0, 1, 2, 3].flatMap((i) => { const n = (i + 1) % 4; return [[i, n, n + 4], [i, n + 4, i + 4]]; })].filter((T) => new Set(T.map((i) => v[i].join())).size === 3).map((T) => { T.s = 1; return T; }); return mapped({ v, t }, (p) => p); });
    return raised(q.rings, q.y0 * 12, q.y1 * 12).filter((m) => !m.say);
  }), 40);
}
// A slab or a roof with its level's cuts taken out: its solids, or null if no cut touches it. what: 'slab' or 'roof'
export const slabCuts = (state, what) => shapesOf(state).cuts.filter((c) => !c.only || c.only.includes(what));
export function slabParts(state, rings, z0, z1, what = 'slab', smooth) {
  if (!rings?.length || !READY) return null; const soft = what === 'slab' ? softCuts(state, rings, z0, z1) : [], C = [...slabCuts(state, what), ...soft].filter((c) => { const b = box(c.mesh); return b.lo[2] < z1 - 1e-3 && b.hi[2] > z0 + 1e-3; }); if (!C.length) return null;
  const whole = soft.length && !smooth ? by(rings, `soft${z0},${z1}`, () => raised(rings, z0, z1, (p, turn) => turn < 20).filter((m) => !m.say)) : slabMesh(rings, z0, z1, smooth), cut = whole.map((m) => carved(m, C)); return cut.every((m, i) => m === whole[i]) ? null : cut.filter((m) => m.t.length);
}
// the cuts that really take something out of it
export const slabHits = (state, rings, z0, z1, what = 'slab') => { const W = rings?.length && READY ? slabMesh(rings, z0, z1) : []; return slabCuts(state, what).filter((c) => W.some((m) => carved(m, [c]) !== m && Math.abs(volume(carved(m, [c])) - volume(m)) > 1)); };
export const slabMesh = (rings, z0, z1, smooth) => by(rings, `slab${z0},${z1}`, () => raised(rings, z0, z1, smooth).filter((m) => !m.say));

// The holes the cuts make in one straight wall, seen square on: [{ id, rings: [[along the wall in cells from its start, inches up]...] }], at the middle of its thickness
export function cutsOnWall(K, g, F) {
  if (!K || F.arc || F.spline) return []; const P = F.at(0), on = K.hits(g.id); return on.length ? by(g, `on${K.cuts.map((c) => uid(c.mesh))}`, () => K.cuts.filter((c) => on.includes(c.id)).map((c) => { const m = mapped(c.mesh, ([x, y, z]) => { const a = x / CELL_IN - P.p[0], b = y / CELL_IN - P.p[1]; return [(a * P.t[0] + b * P.t[1]) * CELL_IN, z, (a * P.n[0] + b * P.n[1]) * CELL_IN]; }); return { id: c.id, rings: sliceAt(m, 0).map((r) => r.map(([s, z]) => [s, z * CELL_IN])) }; }).filter((q) => q.rings.length)) : [];
}
// how high a roof takes a straight wall, seen square on: the same kind of rings
export function headsOnWall(K, g, F) {
  if (!K || F.arc || F.spline) return []; const P = F.at(0); return K.heads(g.id).flatMap((h) => by(h, 'square', () => { const m = mapped(h, ([x, y, z]) => { const a = x / CELL_IN - P.p[0], b = y / CELL_IN - P.p[1]; return [(a * P.t[0] + b * P.t[1]) * CELL_IN, z, (a * P.n[0] + b * P.n[1]) * CELL_IN]; }); return sliceAt(m, 0).map((r) => r.map(([s, z]) => [s, z * CELL_IN])); }));
}
// all of it for one level, for the drawings made from built.js (partsOf). null where there is nothing to add or take away
export function carving(state, geo, clearIn = null) {
  const q = shapesOf(state); if (!q.drawn.length && !q.cuts.length && !stairCuts(state).length) return null; const K = geo ? cutLevel(state, geo, clearIn) : null, smooth = geo ? smoothOf([...geo.walls.values()]) : undefined;
  return { bodies: q.drawn, wall: (m, ids) => (K ? K.wall(m, ids) : m), piece: (m, id) => (K ? K.piece(m, id) : m), slab: (rings, z0, z1, what) => slabParts(state, rings, z0, z1, what, smooth) };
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
