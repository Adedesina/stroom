// form.js: what an outline on a wall is made into (2026-12-21). loft.js does the geometry; this file knows walls.
//
// An opening keeps its own outline (profile.js), and may have more:
//   deep   how deep in the wall its glass stands, in inches from the wall's first face. Left out: the middle
//   outs   more outlines at other depths: [{ id, d, l, r, b, t, shape? }]. d: inches from the first face. l, r, b, t: how much further out than the
//          opening's own outline it goes on the left, right, bottom and top, so it follows when the opening changes. shape: an outline of its own
//   frame  what divides it: { edge, bar, depth, posts: [{ id, u, z0?, z1? }], rails: [{ id, z, u0?, u1? }] }, all inches. u from the opening's
//          middle, z above the floor. z0, z1, u0, u1: where a bar starts and stops, if it does not run all the way
//   through  a solid only: the openings of the wall it stands on are cut through it as well
//   round    a solid only: what goes past the end of the wall goes on round the corner, on the wall that joins there
//   smooth   the surface runs through its outlines in one bend (curvature continuous) instead of straight from each to the next. An outline with
//            sharp: true breaks it: an edge stays there
//   make   what the window in it is made of (joinery.js)
//   into   a solid only: it goes into the wall instead of standing on it, a niche. d is then how far in (niche.js)
//   look   a solid only: what it wears, { color, face: 'plain', 'board' (upright lines) or 'lap' (level lines), course: inches between them } (finish.js)
//   fill   'glass', 'none' (a hole) or 'solid': a body that stands on a face of the wall, side 1 or -1. Then d is how far out from that face
// The first face is the one on the left, walking along the wall from its start.
import { outline, facets, riseOf, shaped, widthIn, asShape } from './profile.js';
import { loft, solidOf, cutBlock, split, mapped, clipMesh, plate, boxIn, areaOf, inset } from './loft.js';
import { minus, joined, trimmed, READY } from './csg.js';
import { CELL_IN, arcStep, difference, intersect, ringArea } from './walls.js';

export const JOINS = READY;      // solids can be joined and cut (csg.js)
export const isSolid = (o) => o?.fill === 'solid';
export const EXTRA = ['deep', 'outs', 'frame', 'side', 'through', 'round', 'smooth', 'make', 'look', 'into'];      // what an opening may have besides size, shape and fill
export const glassAt = (o, T) => Math.max(0, Math.min(T, o.deep ?? T / 2));
export const formed = (o) => isSolid(o) || !!o.outs?.length;
const memo = new Map();
export const kept = (key, make) => { let v = memo.get(key); if (v === undefined) { v = make(); if (memo.size > 600) for (const k of [...memo.keys()].slice(0, 200)) memo.delete(k); memo.set(key, v); } return v; };      // equal bays share one shape
const recipe = (o, T) => JSON.stringify([o.width, o.sill, o.head, o.shape, o.outs, o.deep, o.fill, o.lift, !!o.smooth, T]);

// One of the other outlines, as corners measured from the opening's own start
export function endOutline(o, e) {
  const w = { width: o.width + (e.l + e.r) / CELL_IN, sill: (o.sill ?? 0) - e.b, head: o.head + e.t }, own = e.shape !== undefined ? e.shape : o.shape;
  // with no outline of its own it is the opening's, moved out: the spring line of an arch stays where it is
  const shape = e.shape === undefined && own?.k === 'arch' ? { k: 'arch', rise: Math.max(0, riseOf(o) + e.t) } : own, move = ([u, z]) => [u - e.l, z];
  return outline({ ...w, ...(shape ? { shape } : {}) }).map((c) => ({ ...c, p: move(c.p), ...(c.mid ? { mid: move(c.mid) } : {}) }));
}
// An outline in inches from the opening's start, as an end of it
export function asEnd(o, v) { const q = asShape(v), W = widthIn(o), r = (n) => Math.round(n * 1e6) / 1e6; return { l: r(-q.du), r: r(q.du + q.width * CELL_IN - W), b: r((o.sill ?? 0) - q.sill), t: r(q.head - o.head), shape: q.shape }; }
export const sections = (o, T) => [{ id: 'own', d: isSolid(o) ? 0 : glassAt(o, T), v: outline(o) }, ...(o.outs || []).map((e) => ({ id: e.id, d: e.d, sharp: !!e.sharp, v: endOutline(o, e) }))];

// The shape between all its outlines: { L, lo, hi, z0, z1 } with the box it takes up within the wall, or { say }
export function formOf(o, T) {
  return kept(`f${recipe(o, T)}`, () => {
    if ((o.outs || []).some((e) => e.shape === undefined && (o.width * CELL_IN + e.l + e.r <= 0.05 || o.head + e.t - (o.sill ?? 0) + e.b <= 0.05))) return { say: 'an outline is pulled in past its own other side' };
    const L = loft(sections(o, T), 0.05, !!o.smooth); if (L.say) return L; if (isSolid(o) && L.list.length < 2) return { say: 'a solid needs an outline at its outer end' };
    const B = (isSolid(o) ? L.list : L.rings(0, T)).map((s) => boxIn(s.p)); return { L, lo: Math.min(...B.map((b) => b[0])), z0: Math.min(...B.map((b) => b[1])), hi: Math.max(...B.map((b) => b[2])), z1: Math.max(...B.map((b) => b[3])) };
  });
}
// lift: an opening that comes up from a level below is measured from that level's floor, lift inches down
const lower = (m, by) => ({ v: m.v.map(([u, d, z]) => [u, d, z - by]), t: m.t });
const PAD = 1;      // inches of plain wall beside it, so that its own edges are never the joint with the next piece of wall
// The wall left round it, up to height H: a mesh in [u, d, z], inches. more: places along it to bend at (a curved wall)
// o.near: openings beside it whose cuts run into its own: [{ o, du }], du inches further along. Each keeps its own piece of wall, up to a line between them, and all
// the cuts are taken out of every piece, so the ridge where two flares meet falls where the surfaces cross
export function wallRound(o, T, H, more = [], span = null) {
  const near = o.near || [];
  return kept(`w${recipe(o, T)}|${H}|${more.join()}|${span || o.pad}|${near.map((n) => `${n.du}${recipe(n.o, T)}`).join('|')}`, () => { const f = formOf(o, T), up = o.lift || 0; if (f.say) return f; const [u0, u1] = span || spanOf(o, T), q = near.length ? among(o, near, T, u0, u1, H) : cutBlock(f.L, { u0, u1, z0: up, z1: up + H, T }); if (q.say) return q; const m = up && !near.length ? lower(q, up) : q; return split(m, 0, more.filter((u) => u > u0 && u < u1)); });
}
function among(o, near, T, u0, u1, H) {
  const cuts = [{ o, du: 0 }, ...near].map((n) => { const c = cutSolid({ ...n.o, lift: o.lift }, T); return c.say ? c : { v: c.v.map(([u, d, z]) => [u + n.du, d, z]), t: c.t }; });
  return cuts.find((c) => c.say) || minus(plate(strip(u0, u1, 0, H), [], 0, T), cuts);
}
// how much of the wall it takes, in inches from the opening's start
export const spanOf = (o, T) => { const f = formOf(o, T); return [f.lo - (o.pad?.[0] ?? PAD), f.hi + (o.pad?.[1] ?? PAD)]; };
export function bodyOf(o, more = []) { return kept(`b${recipe(o, 0)}|${more.join()}`, () => { const f = formOf(o, 0); if (f.say) return f; const m = solidOf(f.L); return m.say ? m : split(m, 0, more); }); }
// A body folded at a corner: what is beyond u = U (on the side sg) goes on along the next wall. m: the tangent of half the turn, more than 0 at an outside corner.
// The body keeps its section up to the mitre, from both sides. { near, past }: near in the first wall's own [u, d, z], past the same but counted along the second
export function folded(b, U, sg, m) {
  const A = clipMesh(b, 0, U, -sg), B = clipMesh(b, 0, U, sg); if (!A.mesh || !B.mesh) return { say: 'it could not be folded at the corner' }; if (!B.mesh.t.length) return { near: b, past: null };
  const far = Math.max(...b.v.map((p) => p[1])) + 1, out = {}, big = A.loops.reduce((x, l) => (Math.abs(areaOf(l)) > Math.abs(areaOf(x)) ? l : x), A.loops[0] || []), rings = A.loops.map((l) => l.map(([d, z]) => [d, z])).map((l) => (areaOf(big) < 0 ? l.reverse() : l));
  for (const [name, q, way] of [['near', A.mesh, 1], ['past', B.mesh, -1]]) {
    let r = q; if (!q.t.length) { out[name] = null; continue; }
    if (m > 1e-6) { const e = [U, U + sg * way * far * m].sort((x, y) => x - y), more = parts(rings).map((s) => plate(s.outer, s.holes, e[0], e[1])); if (more.some((p) => p.say)) return { say: 'it could not be folded at the corner' }; r = joined([q, ...more.map((p) => mapped(p, ([d, u, z]) => [u, d, z]))]); if (r.say) return r; }
    if (Math.abs(m) > 1e-6) r = trimmed(r, [-sg * way, m, 0], -sg * way * U); if (r.say) return r; out[name] = r.t.length ? r : null;
  }
  return out;
}
// Where a flare runs into the ones beside it, for drawing it square on: null if it meets none. around(d): its outline at depth d without what lies in a neighbour's;
// lines: the ridges, found on the wall that is left, as the edges that lie on both surfaces
export function ridges({ o, T }) {
  if (!o.near?.length) return null; const mine = formOf(o, T), them = o.near.map((n) => ({ L: formOf(n.o, T).L, du: n.du })), H = Math.max(mine.z1, ...o.near.map((n) => formOf(n.o, T).z1)) + 12;
  const seg = (P) => P.map((p, i) => [p, P[(i + 1) % P.length]]), theirs = (n, d) => n.L.at(d).map(([u, z]) => [u + n.du, z]), inside = ([x, y], P) => seg(P).reduce((c, [a, b]) => ((a[1] > y) !== (b[1] > y) && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0] ? !c : c), false);
  const off = ([x, y], P) => Math.min(...seg(P).map(([a, b]) => { const u = b[0] - a[0], v = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * u + (y - a[1]) * v) / (u * u + v * v || 1))); return Math.hypot(x - a[0] - u * t, y - a[1] - v * t); }));
  const around = (d) => seg(mine.L.at(d)).flatMap(([a, b]) => { const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2)), at = (i) => [a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n]; return Array.from({ length: n }, (_, i) => [at(i), at(i + 1)]); }).filter(([a, b]) => { const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; return !them.some((n) => inside(m, theirs(n, d))); });
  const lines = kept(`r${recipe(o, T)}|${o.pad}|${o.near.map((n) => n.du + recipe(n.o, T)).join()}`, () => { const w = wallRound(o, T, H); if (w.say) return []; const both = w.v.map(([u, d, z]) => off([u, z], mine.L.at(d)) < 0.05 && them.some((n) => off([u, z], theirs(n, d)) < 0.05)), got = new Map(); for (const t of w.t) for (let i = 0; i < 3; i++) { const a = t[i], b = t[(i + 1) % 3]; if (!both[a] || !both[b]) continue; const p = w.v[a], q = w.v[b], m = [0, 1, 2].map((k) => (p[k] + q[k]) / 2); if (off([m[0], m[2]], mine.L.at(m[1])) < 0.05 && them.some((n) => off([m[0], m[2]], theirs(n, m[1])) < 0.05)) got.set(a < b ? `${a},${b}` : `${b},${a}`, [[p[0], p[2]], [q[0], q[2]]]); } return [...got.values()]; });
  return { around, lines };
}
// the cut as a solid of its own, a little longer than the wall is thick: what IFC takes out of the wall
export function cutSolid(o, T, more = [], past = 0.6) { const f = formOf(o, T); if (f.say) return f; const m = solidOf(f.L, -past, T + past); return m.say ? m : split(o.lift ? lower(m, o.lift) : m, 0, more); }
// one plain pane that fills the opening, at its depth
export function paneOf(o, T, H, more = []) { return kept(`g${recipe(o, T)}|${H}|${more.join()}`, () => { const P = facets(outline(o), 0.05), up = o.lift || 0, c = intersect([P], [strip(-BIG, BIG, up, up + H)]), [a, b] = depthOf(o, T, 'pane'); return parts(c).flatMap((q) => { const m = plate(q.outer, q.holes, a, b); return m.say ? [] : [split(up ? lower(m, up) : m, 0, more)]; }); }); }

// ---------- into the world ----------
// Plan cells and inches up. F: the wall's line (openings.js frame), s0: where the opening starts on it, T: its thickness in inches
const place = (F, s0, off) => ([u, d, z]) => { const f = F.at(s0 + u / CELL_IN), k = off(d) / CELL_IN; return [f.p[0] + f.n[0] * k, f.p[1] + f.n[1] * k, z]; };
export const inWall = (F, o, T) => place(F, o.s0 ?? o.s, (d) => T / 2 - d);
export const onFace = (F, o, T) => place(F, o.s0 ?? o.s, (d) => (o.side === -1 ? -1 : 1) * (T / 2 + (o.face || 0) + (o.into ? -d : d)));      // face: where it starts, out from the wall's own (niche.js)
// where a curved wall bends, in inches from the opening's start: 2 degrees at a time or less (walls.js, arcStep)
export function bends(F, o, a, b) {
  const s0 = o.s0 ?? o.s; if (F.S) return [...F.S].map((s) => (s - s0) * CELL_IN).filter((u) => u > a && u < b); if (!F.arc) return [];
  const step = Math.min(24, F.arc.R * CELL_IN * Math.min(0.035, arcStep(F.arc.R))), n = Math.ceil((b - a) / step); return Array.from({ length: n - 1 }, (_, i) => Math.round((a + ((b - a) * (i + 1)) / n) * 1e6) / 1e6);
}
// the outline of a mesh at a height, as rings of [x, y]
export const sliceAt = (m, z) => (clipMesh(m, 2, z, 1, false).loops || []).map((l) => l.map(([x, y]) => [x, y]));

// ---------- dividing an outline ----------
// Everything in it as flat parts, in the outline's own plane: { id, kind: 'edge' | 'post' | 'rail' | 'pane' | 'door' | 'leaf', outer, holes }. Posts run on, rails
// stop at them, panes are what is left. Names come from the posts and rails either side, so a pane keeps its name when another one is divided.
export const FRAME0 = () => ({ edge: 2.5, bar: 2.5, depth: 4, posts: [], rails: [] });
// posts and what they reach are measured from the opening's middle, so they stay about a door in it when the width changes
const strip = (a, b, c, d) => [[a, c], [b, c], [b, d], [a, d]], BIG = 1e4;
const parts = (rings) => { const out = rings.filter((r) => ringArea(r) > 0).map((outer) => ({ outer, holes: [] })); for (const h of rings.filter((r) => ringArea(r) < 0)) { const o = out.filter((x) => intersect([x.outer], [[...h].reverse()]).length).sort((a, b) => ringArea(a.outer) - ringArea(b.outer))[0]; if (o) o.holes.push(h); } return out; };
export function framed(o, door = null) {
  return kept(`p${recipe(o, 0)}|${JSON.stringify([o.frame, door && [door.s - o.s, door.width, door.head]])}`, () => {
    const F = o.frame, P = facets(outline(o), 0.05), all = [areaOf(P) < 0 ? P.reverse() : P], W = widthIn(o), out = [], add = (id, kind, rings) => parts(rings).forEach((p, i) => out.push({ id: i ? `${id}~${i + 1}` : id, kind, ...p })), half = F.bar / 2;
    let inner = F.edge > 0 ? inset(all[0], F.edge, (p, b) => difference([p], b)) : all; const way = door && strip((door.s - o.s) * CELL_IN - F.bar, (door.s - o.s + door.width) * CELL_IN + F.bar, -1, door.head + F.bar); if (F.edge > 0) add('edge', 'edge', difference(difference(all, inner), way ? [way] : []));
    // the door goes in first: its jambs and head, the leaves, and nothing else within them
    if (door) {
      const a = (door.s - o.s) * CELL_IN, b = a + door.width * CELL_IN, h = door.head, hole = strip(a, b, -1, h), rim = way, mid = (a + b) / 2, pair = b - a > 48, st = Math.min(3.5, (b - a) / 6);
      const here = intersect(all, [rim]); inner = difference(inner, [rim]); add('door', 'door', difference(here, [hole]));
      for (const [i, [x, y]] of (pair ? [[a + 0.15, mid - 0.15], [mid + 0.15, b - 0.15]] : [[a + 0.15, b - 0.15]]).entries()) { const leaf = strip(x, y, 0.4, h - 0.15), light = strip(x + st, y - st, 0.4 + st * 2.4, h - 0.15 - st); add(`leaf${i + 1}`, 'leaf', difference([leaf], [light])); add(`light${i + 1}`, 'pane', [light]); }
    }
    const m = W / 2, posts = F.posts.map((p) => ({ ...p, u: p.u + m })).filter((p) => p.u > 0 && p.u < W).sort((a, b) => a.u - b.u), rails = F.rails.map((r) => ({ ...r, ...(r.u0 != null ? { u0: r.u0 + m } : {}), ...(r.u1 != null ? { u1: r.u1 + m } : {}) })).filter((r) => r.z > (o.sill || 0) && r.z < o.head).sort((a, b) => a.z - b.z), bars = [];
    for (const p of posts) { const r = strip(p.u - half, p.u + half, p.z0 ?? -BIG, p.z1 ?? BIG), g = intersect(difference(inner, bars), [r]); if (g.length) { add(`post:${p.id}`, 'post', g); bars.push(r); } }
    for (const q of rails) { const r = strip(q.u0 ?? -BIG, q.u1 ?? BIG, q.z - half, q.z + half), g = intersect(difference(inner, bars), [r]); if (g.length) { add(`rail:${q.id}`, 'rail', g); bars.push(r); } }
    const seen = {}; for (const p of parts(difference(inner, bars))) { const b = boxIn(p.outer), c = [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2], name = `pane:${[...posts].reverse().find((q) => q.u < c[0])?.id || 'start'}:${[...rails].reverse().find((q) => q.z < c[1])?.id || 'foot'}`, n = (seen[name] = (seen[name] || 0) + 1); if (ringArea(p.outer) > 0.5) out.push({ id: n > 1 ? `${name}~${n}` : name, kind: 'pane', ...p }); }
    return out;
  });
}
// how deep each kind of part is, about the glass: [from, to]
export const depthOf = (o, T, kind) => { const c = glassAt(o, T), k = kind === 'pane' ? 0.5 : kind === 'leaf' ? 0.875 : (o.frame?.depth ?? 4) / 2; return [c - k, c + k]; };
// the same parts as solids, cut off at floor and at height H
export function frameSolids(o, T, H, door = null, more = []) {
  return kept(`s${recipe(o, T)}|${JSON.stringify([o.frame, door && [door.s - o.s, door.width, door.head]])}|${H}|${more.join()}`, () => framed(o, door).flatMap((p) => {
    const [a, b] = depthOf(o, T, p.kind), up = o.lift || 0, box = [strip(-BIG, BIG, up, up + H)], c = p.outer.every((q) => q[1] <= up + H + 1e-6 && q[1] >= up - 1e-6) ? [p] : parts(intersect([p.outer, ...p.holes], box));
    return c.flatMap((q, i) => { const m = plate(q.outer, q.holes, a, b); return m.say ? [] : [{ id: i ? `${p.id}~${i + 1}` : p.id, kind: p.kind, mesh: split(up ? lower(m, up) : m, 0, more) }]; });
  }));
}
export { mapped, clipMesh, plate, split, solidOf };
