// form.js: what an outline on a wall is made into (2026-12-21). loft.js does the geometry; this file knows walls.
//
// An opening keeps its own outline (profile.js), and may have more:
//   deep   how deep in the wall its glass stands, in inches from the wall's first face. Left out: the middle
//   outs   more outlines at other depths: [{ id, d, l, r, b, t, shape? }]. d: inches from the first face. l, r, b, t: how much further out than the
//          opening's own outline it goes on the left, right, bottom and top, so it follows when the opening changes. shape: an outline of its own
//   frame  what divides it: { edge, bar, depth, posts: [{ id, u, z0?, z1? }], rails: [{ id, z, u0?, u1? }] }, all inches. u from the opening's
//          middle, z above the floor. z0, z1, u0, u1: where a bar starts and stops, if it does not run all the way
//   fill   'glass', 'none' (a hole) or 'solid': a body that stands on a face of the wall, side 1 or -1. Then d is how far out from that face
// The first face is the one on the left, walking along the wall from its start.
import { outline, facets, riseOf, shaped, widthIn, asShape } from './profile.js';
import { loft, solidOf, cutBlock, split, mapped, clipMesh, plate, boxIn, areaOf, inset } from './loft.js';
import { CELL_IN, difference, intersect, ringArea } from './walls.js';

export const isSolid = (o) => o?.fill === 'solid';
export const EXTRA = ['deep', 'outs', 'frame', 'side'];      // what an opening may have besides size, shape and fill
export const glassAt = (o, T) => Math.max(0, Math.min(T, o.deep ?? T / 2));
export const formed = (o) => isSolid(o) || !!o.outs?.length;
const memo = new Map(), kept = (key, make) => { let v = memo.get(key); if (v === undefined) { v = make(); if (memo.size > 600) for (const k of [...memo.keys()].slice(0, 200)) memo.delete(k); memo.set(key, v); } return v; };      // equal bays share one shape
const recipe = (o, T) => JSON.stringify([o.width, o.sill, o.head, o.shape, o.outs, o.deep, o.fill, o.lift, T]);

// One of the other outlines, as corners measured from the opening's own start
export function endOutline(o, e) {
  const w = { width: o.width + (e.l + e.r) / CELL_IN, sill: (o.sill ?? 0) - e.b, head: o.head + e.t }, own = e.shape !== undefined ? e.shape : o.shape;
  // with no outline of its own it is the opening's, moved out: the spring line of an arch stays where it is
  const shape = e.shape === undefined && own?.k === 'arch' ? { k: 'arch', rise: Math.max(0, riseOf(o) + e.t) } : own, move = ([u, z]) => [u - e.l, z];
  return outline({ ...w, ...(shape ? { shape } : {}) }).map((c) => ({ ...c, p: move(c.p), ...(c.mid ? { mid: move(c.mid) } : {}) }));
}
// An outline in inches from the opening's start, as an end of it
export function asEnd(o, v) { const q = asShape(v), W = widthIn(o), r = (n) => Math.round(n * 1e6) / 1e6; return { l: r(-q.du), r: r(q.du + q.width * CELL_IN - W), b: r((o.sill ?? 0) - q.sill), t: r(q.head - o.head), shape: q.shape }; }
export const sections = (o, T) => [{ id: 'own', d: isSolid(o) ? 0 : glassAt(o, T), v: outline(o) }, ...(o.outs || []).map((e) => ({ id: e.id, d: e.d, v: endOutline(o, e) }))];

// The shape between all its outlines: { L, lo, hi, z0, z1 } with the box it takes up within the wall, or { say }
export function formOf(o, T) {
  return kept(`f${recipe(o, T)}`, () => {
    const L = loft(sections(o, T)); if (L.say) return L; if (isSolid(o) && L.list.length < 2) return { say: 'a solid needs an outline at its outer end' };
    const B = (isSolid(o) ? L.list : L.rings(0, T)).map((s) => boxIn(s.p)); return { L, lo: Math.min(...B.map((b) => b[0])), z0: Math.min(...B.map((b) => b[1])), hi: Math.max(...B.map((b) => b[2])), z1: Math.max(...B.map((b) => b[3])) };
  });
}
// lift: an opening that comes up from a level below is measured from that level's floor, lift inches down
const lower = (m, by) => ({ v: m.v.map(([u, d, z]) => [u, d, z - by]), t: m.t });
const PAD = 1;      // inches of plain wall beside it, so that its own edges are never the joint with the next piece of wall
// The wall left round it, up to height H: a mesh in [u, d, z], inches. more: places along it to bend at (a curved wall)
export function wallRound(o, T, H, more = [], span = null) {
  return kept(`w${recipe(o, T)}|${H}|${more.join()}|${span || o.pad}`, () => { const f = formOf(o, T), up = o.lift || 0; if (f.say) return f; const [u0, u1] = span || spanOf(o, T), q = cutBlock(f.L, { u0, u1, z0: up, z1: up + H, T }); if (q.say) return q; const m = up ? lower(q, up) : q; return more.filter((u) => u > u0 && u < u1).reduce((q, u) => split(q, 0, u), m); });
}
// how much of the wall it takes, in inches from the opening's start
export const spanOf = (o, T) => { const f = formOf(o, T); return [f.lo - (o.pad?.[0] ?? PAD), f.hi + (o.pad?.[1] ?? PAD)]; };
export function bodyOf(o, more = []) { return kept(`b${recipe(o, 0)}|${more.join()}`, () => { const f = formOf(o, 0); if (f.say) return f; const m = solidOf(f.L); return m.say ? m : more.reduce((q, u) => split(q, 0, u), m); }); }
// the cut as a solid of its own, a little longer than the wall is thick: what IFC takes out of the wall
export function cutSolid(o, T, more = [], past = 0.6) { const f = formOf(o, T); if (f.say) return f; const m = solidOf(f.L, -past, T + past); return m.say ? m : more.reduce((q, u) => split(q, 0, u), o.lift ? lower(m, o.lift) : m); }
// one plain pane that fills the opening, at its depth
export function paneOf(o, T, H, more = []) { return kept(`g${recipe(o, T)}|${H}|${more.join()}`, () => { const P = facets(outline(o), 0.05), up = o.lift || 0, c = intersect([P], [strip(-BIG, BIG, up, up + H)]), [a, b] = depthOf(o, T, 'pane'); return parts(c).flatMap((q) => { const m = plate(q.outer, q.holes, a, b); return m.say ? [] : [more.reduce((x, u) => split(x, 0, u), up ? lower(m, up) : m)]; }); }); }

// ---------- into the world ----------
// Plan cells and inches up. F: the wall's line (openings.js frame), s0: where the opening starts on it, T: its thickness in inches
const place = (F, s0, off) => ([u, d, z]) => { const f = F.at(s0 + u / CELL_IN), k = off(d) / CELL_IN; return [f.p[0] + f.n[0] * k, f.p[1] + f.n[1] * k, z]; };
export const inWall = (F, o, T) => place(F, o.s0 ?? o.s, (d) => T / 2 - d);
export const onFace = (F, o, T) => place(F, o.s0 ?? o.s, (d) => (o.side === -1 ? -1 : 1) * (T / 2 + d));
// where a curved wall bends, in inches from the opening's start: 2 degrees at a time
export function bends(F, o, a, b) {
  const s0 = o.s0 ?? o.s; if (F.S) return [...F.S].map((s) => (s - s0) * CELL_IN).filter((u) => u > a && u < b); if (!F.arc) return [];
  const step = Math.min(24, F.arc.R * CELL_IN * 0.035), n = Math.ceil((b - a) / step); return Array.from({ length: n - 1 }, (_, i) => Math.round((a + ((b - a) * (i + 1)) / n) * 1e6) / 1e6);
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
    return c.flatMap((q, i) => { const m = plate(q.outer, q.holes, a, b); return m.say ? [] : [{ id: i ? `${p.id}~${i + 1}` : p.id, kind: p.kind, mesh: more.reduce((x, u) => split(x, 0, u), up ? lower(m, up) : m) }]; });
  }));
}
export { mapped, clipMesh };
