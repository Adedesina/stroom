// built.js: the building as one evaluated solid, and every line and cut face a drawing needs from it (2026-12-21).
//
// The drawing (the design graph) stays the truth. This works out, once for each state, what it is made into: { v: [[x, y, z]...] in inches, t } for each
// material, with every triangle saying which designed surface it is part of (T.s, loft.js). 3D, section, elevation and axonometric all read this, so they
// cannot disagree. No drawing decides for itself what an edge is.
//   walls    one solid for all the walls that join, with the openings cut out of it and the bodies on them joined to it: no faces inside it, no seams
//   edges    where two surfaces meet at an angle: 'sharp'. Where they meet with no angle: 'tangent', not drawn. Between the flat pieces of one curve: nothing
//   project  what is seen from one side, lines behind anything taken out; with a plane, what it cuts and what is seen beyond it
// Works only with the library of csg.js. Without it READY is false and the drawings fall back on the separate pieces of prisms.js, as before.
import { goodOf, goodSolids, seeThrough } from './goods.js';
import { minus, joined, shadow, READY } from './csg.js';
import { closed, volume, clipMesh, plate, areaOf, normals, named, oneSurface } from './loft.js';
import { cutSolid, spanOf, bends, inWall, mapped, formOf } from './form.js';
import { frame } from './openings.js';
import { doorPieces, isGate } from './doors.js';
import { union, shutRings, ringArea, intersect, CELL_IN, centerline, builtTo } from './walls.js';
import { isCurved } from './curve.js';
import { wallPrisms, shapesOf, allGlass, doorTop, CUT } from './prisms.js';
import { inView, wellSmooth } from './stairdraw.js';
import { partsOf as caseParts } from './casework.js';
import { roofOf, roomUnder, underRoof } from './roofbuilt.js';
import { highest } from './roof.js';
import { liftMesh } from './liftparts.js';
import { escMesh } from './escalator.js';
import { garagesOf, garageMesh } from './garage.js';
import { joineryOf, solidsOf, revealOf } from './joinery.js';
import { IRON } from './bay.js';
import { widthIn } from './profile.js';
import { railOf } from './railing.js';

export { READY };
export const SHARP = 1.5;      // degrees: two surfaces that turn by less than this at their joint run on into each other
const RAD = Math.PI / 180, SINK = 0.02;      // SINK, inches: how far a body reaches into the wall it stands on, so that they are one solid
const inches = (m) => mapped(m, ([x, y, z]) => [x * CELL_IN, y * CELL_IN, z]);

// rings in the plan (cells), given a height: one closed mesh for each outline. smoothAt(p, turn): the outline runs on smoothly at this point
export function raised(rings, z0, z1, smoothAt = () => false) {
  return shapesOf(rings.filter((r) => Math.abs(ringArea(r)) > 1e-4)).flatMap(({ outer, holes }) => {
    const m = plate(outer.map(inch), holes.map((h) => h.map(inch)), z0, z1); if (m.say) return [m];
    // its sides again: plate() goes by the angle alone, here it is known which points lie on a curved wall
    const q = mapped(m, ([a, d, b]) => [a, b, d]), N = normals(q), side = q.t.map((t, i) => (N[i] && Math.abs(N[i][2]) < 0.5 ? i : -1)), at = new Map(); let id = 10;
    q.t.forEach((t, i) => { if (side[i] < 0) { t.s = N[i]?.[2] > 0 ? 1 : 0; return; } t.s = null; for (const k of t) { const key = `${q.v[k][0]},${q.v[k][1]}`; if (!at.has(key)) at.set(key, []); if (!at.get(key).includes(i)) at.get(key).push(i); } });
    for (let i = 0; i < q.t.length; i++) { if (side[i] < 0 || q.t[i].s != null) continue; const go = [i]; q.t[i].s = ++id; while (go.length) { const g = go.pop(); for (const k of q.t[g]) for (const h of at.get(`${q.v[k][0]},${q.v[k][1]}`)) { if (q.t[h].s != null) continue; const c = N[g][0] * N[h][0] + N[g][1] * N[h][1], turn = Math.acos(Math.max(-1, Math.min(1, c))) / RAD; if (turn < 1e-3 || smoothAt([q.v[k][0] / CELL_IN, q.v[k][1] / CELL_IN], turn)) { q.t[h].s = id; go.push(h); } } } }
    return [q];
  });
}
const inch = ([x, y]) => [x * CELL_IN, y * CELL_IN];

// The hole an opening makes, as a solid that goes a little past both faces of its wall
function holeOf(g, o, H) {
  // where it is along the wall: as solved, or read off its cut (an opening in a square wall is kept as places on the grid)
  const F = frame(g.w), T = g.t * CELL_IN, on = o.s0 != null && (o.s1 ?? o.width) != null ? [o.s0, o.s1 ?? o.s0 + o.width] : (o.cut || o.rings?.flat() || []).map((p) => F.along(p)), s0 = Math.min(...on), s1 = Math.max(...on); if (!o.form?.ok && !(s1 > s0)) return { say: 'its place on the wall is not known' };
  const q = o.form?.ok ? o.form.o : { s: s0, s0, width: s1 - s0, sill: o.kind === 'window' ? o.sill ?? 30 : 0, head: o.kind === 'window' ? o.head ?? 84 : doorTop(o) * 12, ...(o.shape ? { shape: o.shape } : {}) };
  const f = formOf(q, T); if (f.say) return f; const past = Math.max(0.6, T * 0.02), m = cutSolid(q, T, bends(F, q, f.lo, f.hi), past); return m.say ? m : inches(mapped(m, inWall(F, q, T)));
}
const flatBox = (m) => m.v.reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [Infinity, Infinity, -Infinity, -Infinity]);
const ringBox = (R) => R.flat().reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [Infinity, Infinity, -Infinity, -Infinity]), meet = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

const store = new WeakMap(), byKey = new Map();
// One level's walls and what stands on them. clearIn: up to the slab above (levels). { list: [mesh], fill: [piece], say } — list: solids of the wall's
// material, one for each group that is kept apart; fill: glass and frames, as the pieces of prisms.js; say: what could not be made
// fit: what the roofs over it do to its walls (carve.js, cutLevel().fit). They are fitted first, then the openings are cut out of the whole of each wall
export function builtLevel(geo, clearIn = null, fit = null) {
  const own = `${clearIn}|${fit?.key || ''}`; if (!READY) return null; let by = store.get(geo); if (!by) store.set(geo, (by = new Map())); if (by.has(own)) return by.get(own);
  const key = keyOf(geo, clearIn, fit); let b = byKey.get(key); if (!b) { const t0 = performance.now(); b = make(geo, clearIn, fit); b.ms = performance.now() - t0; cost = b.ms; if (byKey.size > 60) byKey.delete(byKey.keys().next().value); } else byKey.delete(key); byKey.set(key, b); by.set(own, b); return b;
}
// The same for a picture that has to follow the hand. A small level is there at once. A large one is not worked out while somebody waits: null now, so the picture shows the separate
// pieces first; the levels are then joined one by one, a quarter of a second after the last change, with room between them for the mouse, and ready() is called when all are done.
// Every picture asks for all its levels again, so a new question makes the old ones out of date: what is left of them is dropped
let cost = 0, due = 0, asked = [], turn = 0, sameTurn = false, waiting = false; const SLOW = 40, LARGE = 200;
export const busy = () => waiting;      // is a level still being joined for the picture?
const sizeOf = (geo) => { let n = 0; for (const g of geo.walls.values()) for (const r of g.rings) n += r.length; return n; };
export function builtSoon(geo, clearIn, ready, fit = null) {
  if (!READY) return null; const had = store.get(geo)?.get(`${clearIn}|${fit?.key || ''}`) || byKey.get(keyOf(geo, clearIn, fit)); if (had || (cost < SLOW && sizeOf(geo) < LARGE)) return builtLevel(geo, clearIn, fit);
  if (!sameTurn) { sameTurn = true; asked = []; turn++; queueMicrotask(() => { sameTurn = false; }); }
  asked.push([geo, clearIn, fit]); clearTimeout(due); const mine = turn;
  waiting = true;
  due = setTimeout(() => { const L = asked; asked = []; const next = () => { if (turn !== mine) return; const q = L.shift(); if (!q) { waiting = false; ready(); return; } builtLevel(...q); setTimeout(next, 8); }; next(); }, 250); return null;
}
const keyOf = (geo, c, fit) => JSON.stringify([c, fit?.key, geo.roofs || 0, [...geo.walls.values()].map((g) => [g.id, g.t, g.h, g.up, g.off, railOf(g.w), g.rings, g.openings.map((o) => [o.id, o.kind, o.s0, o.s1, o.cut, o.sill, o.head, o.shape, o.fill, o.rings, o.form && [o.form.o, o.form.ok], o.door, o.panes, o.glaze])]), (geo.solids || []).map((q) => [q.id, q.wall, q.joint, q.body && [q.body.v.length, q.body.v[0], volume(q.body)], q.form?.ok])]);

// Does a point lie nearer than r to a line of many short pieces? The pieces are sorted into squares first, so a point asks only the few beside it, not the whole curve
function beside(P, r) {
  const K = Math.max(2 * r, 4), at = new Map(), key = (i, j) => i * 1e5 + j;
  for (let i = 1; i < P.length; i++) { const [a, b] = [P[i - 1], P[i]], lo = [0, 1].map((k) => Math.floor((Math.min(a[k], b[k]) - r) / K)), hi = [0, 1].map((k) => Math.floor((Math.max(a[k], b[k]) + r) / K)); for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) { const q = at.get(key(x, y)); if (q) q.push(i); else at.set(key(x, y), [i]); } }
  return ([x, y]) => (at.get(key(Math.floor(x / K), Math.floor(y / K))) || []).some((i) => { const a = P[i - 1], u = P[i][0] - a[0], v = P[i][1] - a[1], l2 = u * u + v * v, t = l2 ? Math.max(0, Math.min(1, ((x - a[0]) * u + (y - a[1]) * v) / l2)) : 0; return Math.hypot(a[0] + u * t - x, a[1] + v * t - y) < r; });
}
// which corners of an outline are only the flat pieces of a curved wall, and which are real
export function smoothOf(walls) {
  const G = walls.filter((g) => g.w), curved = G.filter((g) => isCurved(g.w)).map((g) => ({ P: centerline(g.w), t: g.t, g })); if (!curved.length) return () => false;
  // an end of a curved wall that another wall of the same thickness carries on in the same direction: no edge there. The true directions of the walls, not those of their flat pieces
  const ends = (g) => { const F = frame(g.w), a = F.at(0), b = F.at(F.L); return [[a.p, a.t], [b.p, [-b.t[0], -b.t[1]]]]; }, all = G.map((g) => ({ g, E: ends(g) }));
  for (const c of curved) c.on = ends(c.g).map(([p, d]) => all.some((o) => o.g !== c.g && Math.abs(o.g.t - c.t) < 1e-6 && o.E.some(([q, e]) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.02 && d[0] * e[0] + d[1] * e[1] < -0.9998)));
  for (const c of curved) c.by = beside(c.P, c.t / 2 + 0.02);
  return (p, turn) => turn < 12 && curved.some((c) => { if (!c.by(p)) return false; const a = Math.hypot(p[0] - c.P[0][0], p[1] - c.P[0][1]), b = Math.hypot(p[0] - c.P.at(-1)[0], p[1] - c.P.at(-1)[1]); return Math.min(a, b) > c.t / 2 + 0.02 || (turn < 4.2 && c.on[a < b ? 0 : 1]); });
}

function make(geo, clearIn, fit) {
  // under pitched roofs the walls are made too high, then everything over the roof's underside is cut away (roofbuilt.js): so gable ends, partitions and knee walls all come of one rule
  const roofs = geo.roofs || [], flat = clearIn ?? 96, up = roofs.length ? highest(roofs, flat) + 1 : null, room = up == null ? null : roomUnder(roofs, flat, ringBox([...geo.walls.values()].flatMap((g) => g.rings)).map((x) => x * CELL_IN));
  const G = [...geo.walls.values()].filter((g) => !railOf(g.w)).map((g) => ({ ...g, H: up == null ? builtTo(g, clearIn) : Math.min(g.w?.height ?? Infinity, up) })), wrong = [], list = [], solidsOf = new Map();
  for (const b of geo.solids || []) if (b.body && b.form?.ok && geo.walls.get(b.wall)?.w) solidsOf.set(b.id, b);
  // walls that are kept apart (an end set to "off") are a joint somebody asked for: they stay solids of their own
  const apart = G.filter((g) => g.off?.[0] || g.off?.[1]), one = G.filter((g) => !apart.includes(g));
  const smooth = smoothOf(G);
  for (const set of [one, ...apart.map((g) => [g])]) {
    if (!set.length) continue; const parts = [], ids = new Set(set.map((g) => g.id));
    // one outline for each height, each standing within the lower one
    const hs = [...new Set(set.map((g) => g.H))].sort((a, b) => a - b), whole = (g) => [...g.rings, ...g.openings.flatMap((o) => o.rings || [])].filter((r) => Math.abs(ringArea(r)) > 1e-6);
    let z = 0; for (const h of hs) { if (h - z < 1e-6) continue; const R = union(set.filter((g) => g.H >= h).flatMap(whole)); for (const m of raised(R, z, h, smooth)) if (m.say) wrong.push(m.say); else parts.push(m); z = h; }
    if (!parts.length) continue; const holes = [];
    for (const g of set) for (const o of g.openings) {
      if (!g.w || (o.form && !o.form.ok)) { if (!g.w || !o.rings?.length) { if (o.rings?.length) for (const m of raised(o.rings, o.kind === 'window' ? o.sill ?? 30 : -1, o.kind === 'window' ? o.head ?? 84 : doorTop(o) * 12, () => false)) if (!m.say) holes.push(m); continue; } }
      let m = holeOf(g, allGlass(o) && fit?.taller(g.id) ? { ...o, head: fit.top(g.id) + 1 } : o, g.H); if (m.say) { wrong.push(`${o.id}: ${m.say}`); continue; }
      // a wall that stands in the way keeps its own part: the opening is in its host only
      const box = flatBox(m).map((x) => x / CELL_IN), other = G.filter((x) => x.id !== g.id && !o.also?.some((a) => (a.id || a) === x.id) && x.rings.length && meet(ringBox(x.rings), box)).flatMap((x) => { const R = intersect(x.rings, [[[box[0], box[1]], [box[2], box[1]], [box[2], box[3]], [box[0], box[3]]]]); return R.filter((r) => Math.abs(ringArea(r)) > 1e-3); });
      if (other.length) { const no = raised(other, -2, Math.max(...m.v.map((p) => p[2])) + 2, () => false).filter((q) => !q.say); if (no.length) { const r = minus(m, no); if (!r.say) m = r; } }
      if (m.t.length) holes.push(m);
    }
    if (fit) { for (const id of ids) parts.push(...(fit.heads.get(id) || [])); holes.push(...fit.less); }
    let m = parts.length > 1 ? joined(parts) : parts[0]; if (!m.say && holes.length) m = minus(m, holes);
    if (room && !m.say) { m = underRoof(m, room); if (m.say) { wrong.push(`under the roof: ${m.say}`); continue; } }
    // the bodies on them. One with a joint of its own stays apart
    const on = [...solidsOf.values()].filter((b) => ids.has(b.wall)), own = on.filter((b) => b.joint); let near = on.filter((b) => !b.joint).map((b) => sunk(b, geo.walls.get(b.wall)));
    if (!m.say && near.length) m = joined([m, ...near]);
    if (m.say) { wrong.push(m.say); continue; } if (m.t.length) list.push({ ids, mesh: m }); for (const b of own) list.push({ ids: new Set([b.id]), mesh: named(b.body) });
  }
  return { list, say: wrong, vol: list.reduce((a, p) => a + volume(p.mesh), 0) };
}
// a body, reaching a hair into its wall: every point that lies on the wall's face goes in by SINK
function sunk(b, g) {
  const F = frame(g.w), T = g.t / 2 + (b.form.o.face || 0) / CELL_IN, sd = b.form.o.side === -1 ? -1 : 1; return { v: b.body.v.map(([x, y, z]) => { const p = [x / CELL_IN, y / CELL_IN], s = F.along(p), f = F.at(s), d = ((p[0] - f.p[0]) * f.n[0] + (p[1] - f.p[1]) * f.n[1]) * sd; return Math.abs(d - T) < 2e-3 ? [x - f.n[0] * sd * SINK, y - f.n[1] * sd * SINK, z] : [x, y, z]; }), t: b.body.t };
}

// ---------- edges ----------
// [{ a, b, cls: 'sharp' | 'tangent' | 'curve', turn, f: [triangle, triangle] }] — 'curve': between two flat pieces of one curved surface, never drawn as an edge,
// but its outline may be seen against what is behind it (project)
const seen = new WeakMap();
export function edgesOf(m) {
  if (seen.has(m)) return seen.get(m); const N = normals(m), at = new Map(), out = [], flat = [], even = [];      // even: across one flat piece
  m.t.forEach((T, f) => { for (let i = 0; i < 3; i++) { const a = T[i], b = T[(i + 1) % 3], k = a < b ? a * 1e7 + b : b * 1e7 + a, e = at.get(k); if (e) e.f.push(f); else at.set(k, { a, b, f: [f] }); } });
  const deg = (n, k) => Math.atan2(Math.hypot(n[1] * k[2] - n[2] * k[1], n[2] * k[0] - n[0] * k[2], n[0] * k[1] - n[1] * k[0]), n[0] * k[0] + n[1] * k[1] + n[2] * k[2]) / RAD;
  for (const e of at.values()) for (let i = 1; i < e.f.length; i += 2) { const [f, g] = [e.f[i - 1], e.f[i]]; if (!N[f] || !N[g]) continue; const turn = deg(N[f], N[g]); const same = oneSurface(m, m.t[f].s, m.t[g].s); const wave = same && !!m.faces?.[m.t[f].s]?.wave; if (turn < 0.02 && same && !wave) { even.push({ a: e.a, b: e.b, f: [f, g], turn, cls: 'curve' }); continue; } const len = Math.hypot(...[0, 1, 2].map((k) => m.v[e.a][k] - m.v[e.b][k])); if (len < 1e-4) continue; (turn < 0.02 && !wave ? flat : out).push({ a: e.a, b: e.b, f: [f, g], turn, cls: same ? 'curve' : turn < SHARP ? 'tangent' : 'sharp', ...(wave ? { wave } : {}) }); }
  whole(m, out, flat); const r = { N, C: roundly(m, N), list: out, even }; seen.set(m, r); return r;
}
// Which way a bent surface faces at each of its pieces (faces[s].wave), taken from the pieces round it. Its horizon, where it turns away from the eye, is drawn from this: piece by piece the answer goes to and fro
// where the surface is seen almost edge on, and the line broke up into a scribble (29 Dec 2026)
function roundly(m, N) {
  const on = m.faces && Object.values(m.faces).some((q) => q?.wave); if (!on) return N; const at = new Map(), key = (i, s) => i * 4096 + s;
  let C = N; for (let r = 0; r < 6; r++) { at.clear(); m.t.forEach((T, f) => { const n = C[f]; if (!n || !m.faces[T.s]?.wave) return; for (const i of T) { const k = key(i, T.s), q = at.get(k); if (q) { q[0] += n[0]; q[1] += n[1]; q[2] += n[2]; } else at.set(k, [...n]); } });
    C = m.t.map((T, f) => { if (!C[f] || !m.faces[T.s]?.wave) return N[f]; const s = [0, 0, 0]; for (const i of T) { const q = at.get(key(i, T.s)), l = Math.hypot(...q) || 1; s[0] += q[0] / l; s[1] += q[1] / l; s[2] += q[2] / l; } const l = Math.hypot(...s) || 1; return [s[0] / l, s[1] / l, s[2] / l]; }); }
  return C;
}
// An edge that flattens out on its way (a square that becomes a circle) turns less and less, not at all, and more again: between two pieces of it that are drawn, it is drawn too. flat: those that do not turn at all
function whole(m, list, flat) {
  const by = new Map(); for (const e of [...list, ...flat]) if (e.cls !== 'curve') { const [a, b] = e.f.map((f) => m.t[f].s), k = a < b ? `${a},${b}` : `${b},${a}`; if (!by.has(k)) by.set(k, []); by.get(k).push(e); }
  for (const L of by.values()) { if (!L.some((e) => e.cls === 'tangent') || L.filter((e) => e.cls === 'sharp').length < 2) continue; const at = new Map(); for (const e of L) for (const v of [e.a, e.b]) at.set(v, [...(at.get(v) || []), e]); const done = new Set();
    for (const s of L) { if (s.cls !== 'tangent' || done.has(s)) continue; const run = [s], ends = new Set(); done.add(s); for (let i = 0; i < run.length; i++) for (const v of [run[i].a, run[i].b]) for (const q of at.get(v)) if (q.cls === 'sharp') ends.add(v); else if (!done.has(q)) { done.add(q); run.push(q); } if (ends.size > 1) for (const e of run) { e.cls = 'sharp'; if (e.turn < 0.02) list.push(e); } } }
}
// what 3D draws: [[p, q]...] in inches
export const hardEdges = (m) => edgesOf(m).list.filter((e) => e.cls === 'sharp').map((e) => [m.v[e.a], m.v[e.b]]);

// ---------- seen from one side ----------
// view: { o: a point on the plane, r: right, u: up, d: the way one looks }, unit vectors. parts: [{ mesh (inches), mat }]. cut: the plane goes through o and what lies before it
// is taken away; else everything is seen.
// { cut: [{ mat, rings }], lines: [{ a, b, cls, mat, w }], faces: [{ p: [3 points], w, n, mat }] }: right and up in inches; w: how far beyond the plane. Lines that something
// stands in front of are left out; glass hides nothing. A part's own (inches): how far its own surface may stand before its outline without hiding it: a thin round bar is made of
// flat pieces, and each hides a little of the outline of the next, so that a handrail was drawn as dots and dashes.
// A tree (foot: where its trunk stands) is drawn as architects do: one line round its leaves, which hide nothing, and its limbs; it is not cut, unless its trunk is taken away.
const soft = (R) => { for (let k = 0; k < 2; k++) R = R.flatMap((p, i) => { const q = R[(i + 1) % R.length]; return [[0.75 * p[0] + 0.25 * q[0], 0.75 * p[1] + 0.25 * q[1]], [0.25 * p[0] + 0.75 * q[0], 0.25 * p[1] + 0.75 * q[1]]]; }); return R; };
export function project(parts, view, { cut = true, hide = true, faces = true } = {}) {
  const { o, r, u, d } = view, dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], to = (p) => { const q = [p[0] - o[0], p[1] - o[1], p[2] - o[2]]; return [dot(q, r), dot(q, u), dot(q, d)]; }, out = { cut: [], lines: [], faces: [], glass: [] }, G = new Map(), T = [], E = [];
  let n = 0; for (const { mesh, mat, id, foot, own = 0 } of parts) {
    n++; let m = { v: mesh.v.map(to), t: mesh.t, faces: mesh.faces }; const w = m.v.reduce((a, p) => [Math.min(a[0], p[2]), Math.max(a[1], p[2])], [Infinity, -Infinity]), whole = !!foot && to(foot)[2] > -36; if (cut && w[1] < 1e-6 && !whole) continue;
    if (cut && w[0] < -1e-6 && !whole) { const c = clipMesh(m, 2, 0, 1, true, -1); if (!c.mesh) { const j = clipMesh({ v: m.v.map((p) => [p[0], p[1], p[2] - 1.7e-4]), t: m.t }, 2, 0, 1, true, -1); if (!j.mesh) { (out.say ||= []).push(`${id || mat}: could not be cut`); continue; } m = j.mesh; out.cut.push({ mat, id, rings: j.loops.map((l) => l.map(([x, y]) => [x, y])) }); } else { m = c.mesh; if (c.loops.length) out.cut.push({ mat, id, rings: c.loops.map((l) => l.map(([x, y]) => [x, y])) }); } }
    if (!m.t.length) continue; m = { v: m.v, t: m.t, faces: mesh.faces }; if (mat === 'leaves') { const z = m.v.reduce((s, p) => s + p[2], 0) / m.v.length; for (const R of shadow(volume(m) < 0 ? { v: m.v, t: m.t.map(([a, b, c]) => [a, c, b]) } : { v: m.v, t: m.t.map((t) => [...t]) })) { const q = soft(R); if (Math.abs(ringArea(q)) > 60) q.forEach((p, i) => { const n = q[(i + 1) % q.length]; E.push({ a: [...p, z], b: [...n, z], cls: 'silhouette', mat }); }); } continue; } if (Math.sign(volume(m)) !== Math.sign(volume(mesh)) && volume(mesh)) m = { v: m.v, t: m.t, faces: mesh.faces };
    const { N, C, list, even } = edgesOf(m), way = volume(m) < 0 ? -1 : 1, front = N.map((n) => n && n[2] * way < -1e-7), round = C === N ? front : C.map((n) => n && n[2] * way < -1e-7);
    m.t.forEach((t, i) => { if (!front[i] || t.s === -1) return; const p = t.map((k) => m.v[k]); if (own) p.n = n; if (mat !== 'glass') T.push(p); else if (faces) { const n = N[i], c = n[0] * p[0][0] + n[1] * p[0][1] + n[2] * p[0][2], key = [...n.map((x) => x.toFixed(4)), c.toFixed(2)].join(); if (!G.has(key)) G.set(key, { n, c, tris: [] }); G.get(key).tris.push(p.map((q) => [q[0], q[1]])); } if (faces) out.faces.push({ p: p.map((q) => [q[0], q[1]]), w: Math.max(...p.map((q) => q[2])), z: p.map((q) => q[2]), n: N[i][2] * way, up: 0, mat }); });
    // the face the plane made hides what is behind it as well
    if (mat !== 'glass') m.t.forEach((t, i) => { if (t.s === -1) T.push(t.map((k) => m.v[k])); });
    for (const e of own ? [...list, ...even] : list) {      // round a bend the outline of a bar goes straight across a piece that is seen edge on
      const [f, g] = e.f, a = front[f], b = front[g], capped = m.t[f].s === -1 || m.t[g].s === -1; if (capped || (!a && !b)) continue;
      const cls = e.cls === 'sharp' ? (a !== b ? 'outline' : 'sharp') : (e.cls === 'curve' ? round[f] !== round[g] : a !== b) ? 'silhouette' : null; if (cls) E.push({ a: m.v[e.a], b: m.v[e.b], cls, mat, own, n });
    }
  }
  for (const q of G.values()) out.glass.push(...shown(q, T));
  out.lines = hide ? hidden(E, T) : E.map((e) => ({ a: e.a.slice(0, 2), b: e.b.slice(0, 2), cls: e.cls, mat: e.mat, w: (e.a[2] + e.b[2]) / 2 })); out.lines = straight(out.lines); return out;
}
// a pane and what covers it: { tris, over, box }, over: the parts of solids that lie before its plane. The painter paints the one and rubs out the other. (Taken off as polygons,
// some of the thin slivers here sent the polygon library round for ever: a drawing must not depend on that.) The rim of a sheet of glass, under an inch wide, is left to its lines
function shown({ n, c, tris }, T) {
  if (Math.abs(n[2]) < 1e-4) return []; const box = tris.flat().reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [Infinity, Infinity, -Infinity, -Infinity]), over = []; if (box[2] - box[0] < 1 || box[3] - box[1] < 1) return [];
  for (const t of T) {
    if (Math.max(t[0][0], t[1][0], t[2][0]) <= box[0] || Math.min(t[0][0], t[1][0], t[2][0]) >= box[2] || Math.max(t[0][1], t[1][1], t[2][1]) <= box[1] || Math.min(t[0][1], t[1][1], t[2][1]) >= box[3]) continue;
    const f = t.map((p) => p[2] - (c - n[0] * p[0] - n[1] * p[1]) / n[2] + 0.03), r = [];      // how far behind the pane each corner is
    for (let i = 0; i < 3; i++) { const j = (i + 1) % 3, a = t[i], b = t[j]; if (f[i] < 0) r.push([a[0], a[1]]); if (f[i] < 0 !== f[j] < 0) { const k = f[i] / (f[i] - f[j]); r.push([a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]); } }
    if (r.length > 2) over.push(r);
  }
  return [{ tris, over, box }];
}
// takes out of each line the stretches that lie behind a triangle. Exact: where a line passes under a triangle, and from where on it is behind it, are both linear
function hidden(E, T) {
  const NEAR = 0.03, out = []; if (!E.length) return out; let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const p of T.flat()) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); }
  const size = Math.max(4, Math.sqrt(((x1 - x0) * (y1 - y0)) / Math.max(1, T.length)) * 1.5), nx = Math.max(1, Math.min(400, Math.ceil((x1 - x0) / size))), ny = Math.max(1, Math.min(400, Math.ceil((y1 - y0) / size))), sx = (x1 - x0) / nx || 1, sy = (y1 - y0) / ny || 1, grid = new Map(), cx = (x) => Math.max(0, Math.min(nx - 1, Math.floor((x - x0) / sx))), cy = (y) => Math.max(0, Math.min(ny - 1, Math.floor((y - y0) / sy)));
  const P = T.map((t) => { const [a, b, c] = t, det = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); if (Math.abs(det) < 1e-6) return null; const s = Math.sign(det), ed = [[a, b], [b, c], [c, a]].map(([p, q]) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]); return [(-(q[1] - p[1]) * s) / l, ((q[0] - p[0]) * s) / l, p[0], p[1]]; }); const gx = ((b[2] - a[2]) * (c[1] - a[1]) - (c[2] - a[2]) * (b[1] - a[1])) / det, gy = ((b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2])) / det; return { ed, a, gx, gy, n: t.n, w: Math.min(a[2], b[2], c[2]), box: [Math.min(a[0], b[0], c[0]), Math.min(a[1], b[1], c[1]), Math.max(a[0], b[0], c[0]), Math.max(a[1], b[1], c[1])] }; });
  P.forEach((t, i) => { if (!t) return; for (let x = cx(t.box[0]); x <= cx(t.box[2]); x++) for (let y = cy(t.box[1]); y <= cy(t.box[3]); y++) { const k = y * nx + x, l = grid.get(k); if (l) l.push(i); else grid.set(k, [i]); } });
  const mark = new Int32Array(T.length).fill(-1);
  E.forEach((e, n) => {
    const { a, b } = e, dx = b[0] - a[0], dy = b[1] - a[1], dw = b[2] - a[2], L = Math.hypot(dx, dy); if (L < 0.01) return; const hid = [], far = Math.max(a[2], b[2]), bx = [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[0], b[0]), Math.max(a[1], b[1])];
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx) / sx, Math.abs(dy) / sy))), try_ = (i) => {
      if (mark[i] === n) return; mark[i] = n; const t = P[i], EPS = e.own && t.n === e.n ? e.own : NEAR; if (t.w > far - EPS || t.box[0] > bx[2] || t.box[2] < bx[0] || t.box[1] > bx[3] || t.box[3] < bx[1]) return; let lo = 0, hi = 1;
      const keep = (c0, c1) => { if (Math.abs(c1) < 1e-12) { if (c0 <= 0) hi = -1; return; } const x = -c0 / c1; if (c1 > 0) lo = Math.max(lo, x); else hi = Math.min(hi, x); };      // where c0 + c1 t > 0
      for (const [ex, ey, px, py] of t.ed) { keep((a[0] - px) * ex + (a[1] - py) * ey + 1e-4, dx * ex + dy * ey); if (lo >= hi) return; }
      keep(a[2] - (t.a[2] + t.gx * (a[0] - t.a[0]) + t.gy * (a[1] - t.a[1])) - EPS, dw - t.gx * dx - t.gy * dy); if (lo < hi) hid.push([lo, hi]);
    };
    for (let q = 0; q < steps; q++) { const p0 = [a[0] + (dx * q) / steps, a[1] + (dy * q) / steps], p1 = [a[0] + (dx * (q + 1)) / steps, a[1] + (dy * (q + 1)) / steps]; for (let x = cx(Math.min(p0[0], p1[0])); x <= cx(Math.max(p0[0], p1[0])); x++) for (let y = cy(Math.min(p0[1], p1[1])); y <= cy(Math.max(p0[1], p1[1])); y++) for (const i of grid.get(y * nx + x) || []) try_(i); }
    hid.sort((p, q) => p[0] - q[0]); let at = 0; const put = (p, q) => { if ((q - p) * L > 0.05) out.push({ a: [a[0] + dx * p, a[1] + dy * p], b: [a[0] + dx * q, a[1] + dy * q], cls: e.cls, mat: e.mat, w: a[2] + dw * (p + q) / 2 }); };
    for (const [p, q] of hid) { if (p > at) put(at, p); at = Math.max(at, q); } if (at < 1) put(at, 1);
  });
  return out;
}
// lines that lie on each other are one, and pieces that run on in a straight line are joined
function straight(L) {
  const by = new Map(), out = []; for (const l of L) { let [x, y] = [l.b[0] - l.a[0], l.b[1] - l.a[1]]; const n = Math.hypot(x, y); if (n < 0.02) continue; x /= n; y /= n; if (x < -1e-6 || (Math.abs(x) <= 1e-6 && y < 0)) { x = -x; y = -y; } const c = -y * l.a[0] + x * l.a[1], k = `${l.mat}|${Math.round(Math.atan2(y, x) * 2e3)}|${Math.round(c * 25)}`, s = [l.a, l.b].map((p) => p[0] * x + p[1] * y).sort((p, q) => p - q); if (!by.has(k)) by.set(k, { x, y, c, mat: l.mat, S: [] }); by.get(k).S.push({ s, l }); }
  const rank = { outline: 0, silhouette: 1, sharp: 2 };
  for (const g of by.values()) { g.S.sort((p, q) => p.s[0] - q.s[0]); let now = null; const put = () => now && out.push({ a: [g.x * now.s[0] - g.y * g.c, g.y * now.s[0] + g.x * g.c], b: [g.x * now.s[1] - g.y * g.c, g.y * now.s[1] + g.x * g.c], cls: now.cls, mat: g.mat, w: now.w }); for (const { s, l } of g.S) { if (now && s[0] <= now.s[1] + 0.03 && Math.abs(now.w - l.w) < 24) { now.s[1] = Math.max(now.s[1], s[1]); now.w = Math.min(now.w, l.w); if (rank[l.cls] < rank[now.cls]) now.cls = l.cls; } else { put(); now = { s: [...s], cls: l.cls, w: l.w }; } } put(); }
  return out;
}

// ---------- everything a drawing can show of one level ----------
// parts for project(): walls (evaluated), glass, frames, furniture, stairs and slabs, base inches up
// carve: what its shapes add and take away (carve.js, carving). slab: [[rings, z0, z1, 'slab' or 'roof'; nothing: another level's, which no cut of this one reaches]...]
export function partsOf(LA, { base = 0, clearIn = null, slab = null, furn = true, carve: K = null, tree = null, more = [] } = {}) {
  const b = builtLevel(LA.geo, clearIn, K?.fit); if (!b || b.say.length) return null; const up = (m) => (base ? { v: m.v.map(([x, y, z]) => [x, y, z + base]), t: m.t } : m), out = b.list.map((p) => ({ mesh: up(K ? K.wall(p.mesh, p.ids) : p.mesh), mat: 'wall' })).filter((p) => p.mesh.t.length);
  const smooth = wellSmooth([...(LA.stairsIn || []), ...(LA.stairs || [])], smoothOf([...LA.geo.walls.values()])), block = (rings, z0, z1, mat, id) => { for (const m of raised(rings, z0, z1, mat === 'slab' ? smooth : () => false)) if (!m.say) out.push({ mesh: up(m), mat, id }); };
  const LEFT = K?.left || LA.geo; for (const p of fillOf(LEFT, clearIn, K?.fit)) { const m = K ? K.piece(p.mesh, p.id) : p.mesh; if (m.t.length) out.push({ ...p, mesh: up(m) }); }
  if (furn) { const f = fittings(LEFT, clearIn, K); for (const m of [f, f.face]) if (m.t.length) out.push({ mesh: up(m), mat: 'frame' }); }
  if (furn) for (const q of doorsUnder(LEFT, { clearIn }, K)) if (q.mesh) out.push({ mesh: up(q.mesh), mat: q.m === 'glass' ? 'glass' : 'frame', id: q.id }); else block([q.ring], q.z0, q.z1, q.m === 'glass' ? 'glass' : 'frame', q.id);
  for (const st of LA.stairs || []) if (!st.esc) { const own = inView(st, base); if (own) { out.push(...own); continue; } for (const q of [...st.steps, ...st.landings]) block([q.poly], Math.max(0, q.top - 10), q.top, 'stair', st.id); }
  const solid = (q, mat, id) => out.push({ mesh: up({ v: q.v.map(([x, y, z]) => [x * CELL_IN, y * CELL_IN, z]), t: q.t.map((t) => { const n = [...t]; n.s = 1; return n; }) }), mat, id });
  for (const pl of LA.lifts || []) for (const q of liftMesh(pl, { top: LA.liftTop ?? null })) solid(q, 'stair', pl.id);
  for (const st of LA.stairs || []) if (st.esc) for (const q of escMesh(st, { ground: LA.ground })) solid(q, q.part === 'glass' ? 'glass' : 'stair', st.id);
  for (const g of garagesOf(LA.geo)) for (const q of garageMesh(g)) solid(q, 'frame', g.id);
  if (furn) for (const p of [...(LA.furn || []), ...more]) { if (p.f?.hide) continue; const T = tree?.(p); if (T) { for (const q of T) out.push({ mesh: up(q.mesh), mat: q.what === 'leaves' ? 'leaves' : 'furn', id: p.f.id, foot: [q.foot[0], q.foot[1], q.foot[2] + base] }); continue; } if (goodOf(p.f?.sym)) { for (const q of goodSolids(p)) out.push({ mesh: up(q.mesh), mat: seeThrough(q.mat) ? 'glass' : 'furn', id: p.f.id }); continue; } const R = p.draw; block([[[R.x, R.y], [R.x + R.w, R.y], [R.x + R.w, R.y + R.h], [R.x, R.y + R.h]]], 0, Math.max(0.5, p.def.h), 'furn'); }
  if (furn) for (const p of LA.cases || []) if (!p.c.hide && !p.Q.say) for (const q of caseParts(p.c, p.Q)) block([q.ring], q.z0, q.z1, 'furn', p.id);
  if (slab) for (const [rings, z0, z1, what] of slab) { const cut = what && what !== 'base' && K && K.slab(rings, z0, z1, what); if (cut) for (const m of cut) out.push({ mesh: up(m), mat: 'slab' }); else block(rings, z0, z1, what === 'base' ? 'mass' : 'slab'); }
  if (K) for (const q of K.bodies) out.push({ mesh: up(q.fine?.drawn || q.mesh), mat: q.look, id: q.id });
  const R = roofOf(LA.geo.roofs, clearIn ?? 96); if (R?.mesh) out.push({ mesh: up(R.mesh), mat: 'roof' });
  return out;
}
// the pieces of every door (doors.js), less what a roof takes off the wall it is in: a door ends at the roof too. One that no roof reaches is the piece it was
export function doorsUnder(geo, how, K = null) {
  if (!K?.fit) return doorPieces(geo, how); return [...geo.walls.values()].flatMap((g) => { const L = doorPieces({ walls: new Map([[g.id, g]]) }, how); if (!K.fit.own(g.id)) return L; return L.flatMap((q) => { const { ring, z0, z1, lines, ...rest } = q; let less = false; const M = (q.mesh ? [q.mesh] : raised([ring], z0, z1).filter((m) => !m.say)).map((m) => { const r = K.fit.piece(m, g.id); if (r !== m && volume(r) < volume(m) - 0.5) less = true; return r; }); return less ? M.filter((m) => m.t.length).map((mesh) => ({ ...rest, mesh })) : [q]; }); });
}
// ---------- what stands in a plain opening ----------
// Frames, sashes, bars, sills, lintels, trim, and the threshold of a door that leads outside (joinery.js): one mesh, in inches, less what a roof or a cut takes off the wall they are in (K). The doors
// themselves are made in doors.js. Openings with a flare or a frame of their own bring theirs from prisms.js.
const lined = new WeakMap(), numbered = new WeakMap(); let lastMesh = 0; const meshNo = (m) => { if (!numbered.has(m)) numbered.set(m, ++lastMesh); return numbered.get(m); };      // a cut that moves is another mesh: the parts are cut again
export function fittings(geo, clearIn, K = null) {
  const key = `${clearIn}|${K ? (K.cuts || []).map((c) => `${c.id}:${meshNo(c.mesh)}`) : ''}|${K?.fit?.key || ''}`; let by = lined.get(geo); if (!by) lined.set(geo, (by = new Map())); if (by.has(key)) return by.get(key);
  const parts = [], face = [], tints = new Map(), given = new Map(), own = (color) => (given.has(color) || given.set(color, []), given.get(color)); for (const g of geo.walls.values()) { if (!g.w || g.w.kind) continue; const n0 = [parts.length, face.length]; const F = frame(g.w), H = builtTo(g, clearIn), T = g.t * CELL_IN;
    for (const { of: o } of g.openings) {
      const J = o && joineryOf(geo, g, o, F, H); if (!J) continue; const add = (mesh, to = parts) => { const q = K ? K.piece(mesh, g.id) : mesh, c = K?.fit?.trim ? K.fit.trim(q, g.id) : q; if (c.t.length) to.push(c); };
      for (const p of solidsOf(J, F, H, 0.06)) if (p.kind !== 'glass') add(p.mesh, ['sill', 'lintel', 'trim', 'mold'].includes(p.kind) ? face : p.kind === 'iron' || p.kind === 'cut' || o.make?.color ? own(o.make?.color || IRON) : parts);
      const V = /^#[0-9a-f]{6}$/i.test(g.w.look?.color || '') && revealOf(J); if (V) for (const p of solidsOf(V, F, H)) add(p.mesh, own(g.w.look.color));
      // a threshold where a door leads outside
      if (J.sort === 'door' && J.out && !isGate(J.q, g.w, clearIn)) for (const m of solidsOf({ ...J, list: [{ id: 'threshold', kind: 'sill', outer: [[0, 0], [widthIn(J.q), 0], [widthIn(J.q), 0.75], [0, 0.75]], holes: [], d: [-0.25, T + 0.25] }] }, F, H)) add(m.mesh);
    } const tint = /^#[0-9a-f]{6}$/i.test(g.w.look?.trim || '') ? g.w.look.trim : ''; if (!tints.has(tint)) tints.set(tint, [[], []]); tints.get(tint)[0].push(...parts.slice(n0[0])); tints.get(tint)[1].push(...face.slice(n0[1])); }
  const one = (L) => { const v = [], t = []; let s = 0; for (const m of L) { const n = v.length; let most = 0; for (const p of m.v) v.push(p); for (const q of m.t) { const r = q.map((i) => i + n); r.s = s + (q.s || 0); most = Math.max(most, q.s || 0); t.push(r); } s += most + 1; } return { v, t }; };
  const r = one(parts); r.face = one(face); r.tints = [...tints].map(([color, [p, f]]) => ({ color, parts: one(p), face: one(f) })).concat([...given].map(([color, p]) => ({ color, given: true, parts: one(p), face: one([]) }))); by.set(key, r); return r;      // face: what stands on the faces of the wall, in a paler tone. tints: the same, wall by wall, in the color its trim was given ('': none)
}
// glass, frames and leaves, as meshes in inches
const fills = new WeakMap();
export function fillOf(geo, clearIn, fit = null) { const k = `${clearIn}|${fit?.key || ''}`; let by = fills.get(geo); if (!by) fills.set(geo, (by = new Map())); if (!by.has(k)) by.set(k, fillMade(geo, clearIn, fit)); return by.get(k); }
function fillMade(geo, clearIn, fit) {
  const out = [], smooth = smoothOf([...geo.walls.values()]); for (const p of wallPrisms(geo, false, clearIn, fit)) {
    if (p.part !== 'glass' && p.part !== 'mull') continue; const mat = p.part === 'glass' ? 'glass' : 'frame';
    if (p.mesh) out.push({ mesh: mapped(p.mesh, ([x, y, z]) => [x * CELL_IN, y * CELL_IN, z * 12]), mat, id: p.id });
    else if (p.slices) { const L = p.slices; if (L.length) { const a = L.flatMap(({ ring: R, z: [a0, b0, a1, b1] }) => { const v = [...R.map((q, i) => [...inch(q), [a0, a1, a1, a0][i] * 12]), ...R.map((q, i) => [...inch(q), [b0, b1, b1, b0][i] * 12])], t = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], ...[0, 1, 2, 3].flatMap((i) => { const n = (i + 1) % 4; return [[i, n, n + 4], [i, n + 4, i + 4]]; })].filter((T) => new Set(T.map((i) => v[i].join())).size === 3).map((T) => { T.s = 1; return T; }); return Math.max(b0 - a0, b1 - a1) > 1e-6 ? [mapped({ v, t }, (q) => q)] : []; }); const m = a.length > 1 ? joined(a.filter(closed)) : a[0]; if (m && !m.say) out.push({ mesh: m, mat, id: p.id }); } }
    else for (const m of raised(p.rings, p.y0 * 12, p.y1 * 12, smooth)) if (!m.say) out.push({ mesh: m, mat, id: p.id });
  }
  return out;
}
