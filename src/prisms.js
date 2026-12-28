// Pure geometry shared by the 3D view and the 2D section drawing (no three.js).
import { arcStep, ringArea, wallOutline, builtTo } from './walls.js';
import { frame, FRAME, LEAF_MAX } from './openings.js';
import { outline, facets, slices, widthIn, shaped } from './profile.js';
import { wallRound, paneOf, frameSolids, spanOf, bends, inWall, clipMesh, mapped, sliceAt } from './form.js';
import { creases } from './loft.js';
import { topOver } from './roof.js';
import { infillOf } from './infill.js';
import { railOf, railDrawn } from './railing.js';
export const DOOR_H = 80 / 12, SILL = 30 / 12, HEAD = 84 / 12, CUT = 4;
// how high a door is, in feet: a garage door has its own height, every other door is as high as doors are
export const PANE = (o) => (o.virtual || !(o.sill > 1) || o.from ? 0.25 : 0.5 / 6);      // how thick glass is drawn, cells: half an inch in a window; what stands on the floor meets the edge of the slab as before (through.js)
export const doorTop = (o) => (o.kind !== 'window' && o.head != null ? o.head / 12 : DOOR_H);      // a door with no height of its own is 6 ft 8 in high

// Group rings into outlines with holes: a ring is a hole of the smallest ring of the other sign that contains it.
export function shapesOf(rings) {
  if (!rings.length) return [];
  const big = rings.reduce((a, r) => (Math.abs(ringArea(r)) > Math.abs(ringArea(a)) ? r : a));
  const outSign = Math.sign(ringArea(big));
  const outers = rings.filter((r) => Math.sign(ringArea(r)) === outSign).map((r) => ({ outer: r, holes: [] }));
  for (const h of rings.filter((r) => Math.sign(ringArea(r)) !== outSign)) {
    const host = outers.filter((o) => inside(h[0], o.outer)).sort((a, b) => Math.abs(ringArea(a.outer)) - Math.abs(ringArea(b.outer)))[0];
    if (host) host.holes.push(h);
  }
  return outers;
}
function inside([x, y], r) { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; }

// An opening whose top is not flat: its sill as before, and the wall over it and the glass in it as upright slices that follow the wall.
// slices: { ring: [4 plan corners: start left, end left, end right, start right], z: [bottom, top at the start, bottom, top at the end] } in feet up
function shapedPieces(g, o, top) {
  const F = frame(g.w), v = outline(o), W = widthIn(o), lo = o.sill ?? 0, out = [], bend = F.arc ? F.arc.R : F.spline ? 20 : 0;
  const more = []; if (bend) { const n = Math.ceil(o.width / bend / arcStep(bend)); for (let i = 1; i < n; i++) more.push((W * i) / n); if (F.S) for (const s of F.S) if (s > o.s0 && s < o.s0 + o.width) more.push((s - o.s0) * 6); }
  const near = bend ? 0.4 : 0.05;      // a curved wall is drawn in flat pieces, so its corners stand a little off the true curve
  if (lo > 0) out.push({ id: g.id, part: 'sill', rings: o.rings, y0: 0, y1: Math.min(top, lo / 12), kind: o.kind });
  if (top * 12 <= lo) return out;
  const pts = facets(v), at = (u, k) => { const f = F.at(o.s0 + u / 6); return [f.p[0] + f.n[0] * k, f.p[1] + f.n[1] * k]; }, ring = (u0, u1, k) => [at(u0, k), at(u1, k), at(u1, -k), at(u0, -k)];
  const cut = slices(pts, W, lo, top * 12, more), put = (part, key, k) => { const sl = cut.flatMap((c) => c[key].map(([a0, b0, a1, b1]) => ({ ring: ring(c.u0, c.u1, k), z: [a0 / 12, b0 / 12, a1 / 12, b1 / 12] }))); if (sl.length) out.push({ id: g.id, part, kind: o.kind, slices: sl, rings: [], y0: Math.min(...sl.flatMap((s) => [s.z[0], s.z[2]])), y1: top, ...(part === 'head' ? { near, corners: ring(0, W, g.t / 2), top: [1, -1].map((e) => [...cut.map((c) => at(c.u0, (e * g.t) / 2)), at(W, (e * g.t) / 2)]), from: lo / 12, spring: [L0, L1, L1, L0], line: [1, -1].flatMap((e) => runs.map((r) => r.map(([u, z]) => [...at(u, (e * g.t) / 2), z / 12]))) } : {}) }); };
  // its edges: the jambs, as high as the hole is at each end, and the line along the top of the hole where wall stands over it
  const L0 = (cut[0]?.open.at(-1)?.[1] ?? lo) / 12, L1 = (cut.at(-1)?.open.at(-1)?.[3] ?? lo) / 12, runs = [];
  for (const c of cut) { const q = c.open.at(-1); if (!q || Math.min(q[1], q[3]) > top * 12 - 1e-6) continue; const last = runs.at(-1), p = last?.at(-1); if (p && Math.abs(p[0] - c.u0) + Math.abs(p[1] - q[1]) < 1e-6) last.push([c.u1, q[3]]); else runs.push([[c.u0, q[1]], [c.u1, q[3]]]); }
  put('head', 'solid', g.t / 2); if (o.fill !== 'none' && o.kind === 'window') put('glass', 'open', Math.min(g.t * 0.3, PANE(o)) / 2);
  return out;
}
// ---- pieces that are not upright extrusions: solid meshes, in plan cells and feet up (form.js) ----
// { id, part, mesh: { v: [[x, y, ft]], t }, edges: [[p, q]], caps: rings cut at the top, y0, y1 }
const lines = new WeakMap(), edgesOf = (m) => { let e = lines.get(m); if (!e) lines.set(m, (e = creases(m))); return e; };
function meshPiece(id, part, kind, list, to, top, skip = null) {
  const v = [], t = [], edges = [], caps = []; let y0 = Infinity, y1 = -Infinity;
  for (const m0 of list) {
    let m = m0; const hi = Math.max(...m.v.map((p) => p[2])); if (hi > top * 12 + 1e-6) { const c = clipMesh(m, 2, top * 12, -1); if (!c.mesh?.t.length) continue; m = c.mesh; caps.push(...c.loops.map((r) => r.map(([u, d]) => to([u, d, 0]).slice(0, 2)))); }
    const w = mapped(m, (p) => { const q = to(p); return [q[0], q[1], q[2] / 12]; }), n = v.length; v.push(...w.v); for (const q of w.t) t.push(q.map((i) => i + n));
    for (const p of m.v) { y0 = Math.min(y0, p[2] / 12); y1 = Math.max(y1, p[2] / 12); }
    for (const [a, b] of edgesOf(m)) if (!skip?.(a, b)) edges.push([a, b].map((p) => { const q = to(p); return [q[0], q[1], q[2] / 12]; }));
  }
  return t.length ? [{ id, part, kind, mesh: { v, t }, edges, caps, rings: [], y0, y1 }] : [];
}
// an opening with outlines at more than one depth, its glass at its own depth, or a frame that divides it
function formedPieces(g, o, top) {
  const { o: q, T, ok } = o.form, F = frame(g.w), to = inWall(F, q, T), [a, b] = ok ? spanOf(q, T) : [0, widthIn(q)], bend = bends(F, q, a, b), H = g.h, out = [];
  if (ok) {
    const m = wallRound(q, T, H, bend), seam = (p, r) => [a, b].some((u, i) => Math.abs(p[0] - u) < 1e-6 && Math.abs(r[0] - u) < 1e-6 && Math.abs(q.pad?.[i] ?? 1) > 1e-6);
    if (!m.say) for (const p of meshPiece(g.id, 'head', o.kind, [m], to, top, seam)) out.push({ ...p, near: bend.length ? 0.4 : 0.05, corners: [[a, 0], [b, 0], [b, T], [a, T]].map(([u, d]) => to([u, d, 0]).slice(0, 2)), top: [], from: 0, spring: [0, 0, 0, 0], line: [] });
  } else if (shaped(o)) out.push(...shapedPieces(g, o, top).filter((p) => p.part !== 'glass')); else for (const [y0, y1, part] of [[0, Math.min(top, o.sill / 12), 'sill'], [o.head / 12, top, 'head']]) if (y1 > y0) out.push({ id: g.id, part, rings: o.rings, y0, y1, kind: o.kind });
  if (o.fill === 'none') return out;
  if (!q.frame) return [...out, ...(o.door ? doorFrame(g, o, top, (T / 2 - (q.deep ?? T / 2)) / 6) : []), ...meshPiece(g.id, 'glass', o.kind, paneOf(q, T, H, bend), to, top)];
  const S = frameSolids(q, T, H, o.door, bend); return [...out, ...meshPiece(g.id, 'mull', 'mull', S.filter((p) => p.kind !== 'pane').map((p) => p.mesh), to, top), ...meshPiece(g.id, 'glass', o.kind, S.filter((p) => p.kind === 'pane').map((p) => p.mesh), to, top)];
}
const bodyPiece = (g, top) => (g.form.ok ? meshPiece(g.id, 'body', 'solid', [g.body], ([x, y, z]) => [x / 6, y / 6, z], top) : []);
// the frame of a door in a glazed opening: two jambs, a head, and where a pair meets
function doorFrame(g, o, top, off = 0) {
  const d = o.door, F = frame(g.w), h = d.head / 12, f = FRAME, k = Math.max(0.15, g.t * 0.12), out = []; if (d.s + d.width > F.L + 1e-6) return out;
  const bar = (a, b, y0, y1) => { const n = F.arc || F.spline ? Math.max(1, Math.ceil((b - a) / 2)) : 1; for (let i = 0; i < n; i++) { const p = F.at(a + ((b - a) * i) / n), q = F.at(a + ((b - a) * (i + 1)) / n), at = (r, e) => [r.p[0] + r.n[0] * (e + off), r.p[1] + r.n[1] * (e + off)]; if (y0 < top) out.push({ id: g.id, part: 'mull', kind: 'mull', rings: [[at(p, k), at(q, k), at(q, -k), at(p, -k)]], y0, y1: Math.min(top, y1) }); } };
  bar(d.s - f, d.s, 0, h); bar(d.s + d.width, d.s + d.width + f, 0, h); bar(d.s - f, d.s + d.width + f, h, h + f / 2); if (d.width * 6 > LEAF_MAX) bar(d.s + d.width / 2 - f / 2, d.s + d.width / 2 + f / 2, 0, h);
  return out;
}
// the hole itself, for a curved wall: slices as above, k cells each side of the wall's line
export function shapedCut(F, o, k) {
  const W = widthIn(o), more = [], n = F.arc ? Math.ceil((o.width / F.arc.R) / (2 * Math.PI / 180)) : 1; for (let i = 1; i < n; i++) more.push((W * i) / n); if (F.S) for (const s of F.S) if (s > o.s0 && s < o.s0 + o.width) more.push((s - o.s0) * 6);
  const at = (u, q) => { const f = F.at(o.s0 + u / 6); return [f.p[0] + f.n[0] * q, f.p[1] + f.n[1] * q]; };
  return slices(facets(outline(o), 0.003), W, o.sill ?? 0, o.head, more).flatMap((c) => c.open.map(([a0, b0, a1, b1]) => ({ ring: [at(c.u0, k), at(c.u1, k), at(c.u1, -k), at(c.u0, -k)], z: [a0 / 12, b0 / 12, a1 / 12, b1 / 12] })));
}
// the same pieces as flat-topped boxes, for a drawing that only wants heights (the section)
export const boxes = (prisms) => prisms.flatMap((p) => (p.mesh ? Array.from({ length: 12 }, (_, i) => { const h = (p.y1 - p.y0) / 12, y = p.y0 + h * i; return { ...p, whole: p, rings: sliceAt(p.mesh, y + h / 2), y0: y, y1: y + h }; }) : p.slices ? p.slices.map((s) => ({ ...p, slices: null, rings: [s.ring], y0: (s.z[0] + s.z[2]) / 2, y1: (s.z[1] + s.z[3]) / 2 })) : [p]));

// the glass of a glass wall or a curtain wall: it goes as high as its wall does
export const allGlass = (o) => !!o.virtual && String(o.id).startsWith('gl:');
// Every solid piece to extrude: the walls, and the pieces that fill their openings (door heads, window sills and heads, glass)
// clearIn (levels): the height up to the slab above. A wall with no height of its own rises to it; a taller one stops
// under it; a lower one (a half wall, a counter wall) keeps its own height.
// fit (carve.js): a wall that a roof takes higher rises to its highest point; what then stands out of the roof is taken off its pieces after (fit.piece)
export function wallPrisms(geo, cut = false, clearIn = null, fit = null) {
  const out = [];
  for (const g0 of geo.walls.values()) {
    // under a pitched roof it rises to the roof, and what fills its openings goes up as far. These separate pieces are flat on top: the gable itself is in the joined solid (built.js)
    const free = geo.roofs?.length ? topOver(geo.roofs, g0.P, clearIn ?? g0.h) : null, plain = free == null ? (clearIn == null ? g0 : { ...g0, h: builtTo(g0, clearIn) }) : { ...g0, h: Math.min(g0.w?.height ?? Infinity, free) }, g = fit?.taller(g0.id) ? { ...plain, h: fit.top(g0.id) } : plain;
    const top = cut ? Math.min(CUT, g.h / 12) : g.h / 12;
    if (railOf(g.w)) { out.push(...railDrawn(g, [...geo.walls.values()], g.h, top)); continue; }      // a railing is bars, wires or glass, not a slab of wall
    out.push({ id: g.id, part: 'wall', rings: g.rings, y0: 0, y1: top, h: g.h });
    for (const o of g.openings) {
      const sill = (o.sill ?? SILL * 12) / 12, head = allGlass(o) ? g.h / 12 : Math.min(g.h / 12, (o.head ?? HEAD * 12) / 12);
      if (o.form && g.w) { out.push(...formedPieces(g, o, top)); continue; }
      if (o.door && g.w) out.push(...doorFrame(g, o, top));
      if (o.shape && g.w) { out.push(...shapedPieces(g, o, top)); continue; }
      const fill = o.infill && o.panes ? infillOf(o.infill, o.panes, o.transoms, g.h / 12, g.t) : null; if (fill) for (const q of fill.pieces) { const y1 = Math.min(q.y1, top); if (y1 > q.y0) out.push({ id: g.id, part: 'mull', rings: q.rings, y0: q.y0, y1, kind: 'mull', fill: q.fill, color: q.color }); }
      const pieces = o.kind === 'window' ? [[0, sill, 'sill'], [head, g.h / 12, 'head'], ...(fill ? fill.glass : [[sill, head]]).map((q) => [...q, 'glass'])] : [[doorTop(o), g.h / 12, 'head']];
      for (const [a, b, part] of pieces) { if (part === 'glass' && o.fill === 'none') continue; const y1 = Math.min(b, top); if (y1 > a) out.push({ id: g.id, part, rings: part === 'glass' && o.glass ? o.glass : o.rings, y0: a, y1, kind: o.kind }); }
      // curtain wall mullions and frames (full height, square to the wall), and transoms along each pane
      const quad = (p, t, along, across) => { const n = [-t[1], t[0]]; return [[p[0] - t[0] * along - n[0] * across, p[1] - t[1] * along - n[1] * across], [p[0] + t[0] * along - n[0] * across, p[1] + t[1] * along - n[1] * across], [p[0] + t[0] * along + n[0] * across, p[1] + t[1] * along + n[1] * across], [p[0] - t[0] * along + n[0] * across, p[1] - t[1] * along + n[1] * across]]; };
      if (o.mullions) o.mullions.forEach((p, i) => { const mw = Math.max(o.mullW || 0, 0.15) / 2; out.push({ id: g.id, part: 'mull', rings: [quad(p, o.mullT[i], mw, g.t / 2)], y0: 0, y1: top, kind: 'mull' }); });
      if (o.transoms && o.panes) for (const h of o.transoms) for (const pn of o.panes) {
        const a = pn[0], b = pn[pn.length - 1];
        const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 1e-6) continue; const t = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        const y = h / 12, hw = Math.max(o.mullW || 0.2, 0.15) * 0.25; if (y < top) out.push({ id: g.id, part: 'mull', rings: pn.length > 2 ? wallOutline(pn, g.t * 0.7) : [quad(m, t, L / 2, g.t * 0.35)], y0: y - hw, y1: Math.min(top, y + hw), kind: 'mull' });
      }
    }
  }
  for (const b of geo.solids || []) if (geo.walls.get(b.wall)?.w) out.push(...bodyPiece(b, cut ? CUT : 1e4).map((q) => (b.look ? Object.assign(q, { look: b.look }) : q)));
  return out;
}
