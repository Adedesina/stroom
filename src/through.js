// through.js: openings taller than their level (2026-12-20).
//
// An opening belongs to the level it stands on and is stored there once. Where its head is above the next floor, it also cuts the solid
// walls that stand in the same line on the levels it reaches. Those cuts are worked out here from the opening each time, so they can
// never disagree with it. The floor between runs up to the glass and stops there (the owner's choice, 2026-12-20); with no glass it runs on.
import { frame, standing } from './openings.js';
import { wallT, centerline, floorOf } from './walls.js';
import { outline, facets, clip, shaped } from './profile.js';

const EPS = 0.05, cross = (a, b) => Math.abs(a[0] * b[1] - a[1] * b[0]);
// The stretch of wall a that wall b, on another level, stands over: { a, b, flip, s(x) } along a, or null. In line means that the middle of
// one lies inside the other, and for curved walls that both follow the same curve.
export function inLine(a, b) {
  if (a.kind || b.kind) return null;
  const A = frame(a), B = frame(b), P = centerline(b), e = [A.along(P[0]), A.along(P[P.length - 1])], lo = Math.min(...e), hi = Math.max(...e); if (hi - lo < EPS) return null;
  const tol = A.arc || A.spline || B.arc || B.spline ? EPS : Math.max(wallT(a), wallT(b)) / 2;
  for (const k of [0.02, 0.35, 0.65, 0.98]) { const p = A.at(lo + (hi - lo) * k), q = B.at(B.along(p.p)); if (B.off(p.p) > tol + 1e-6 || cross(p.t, q.t) > 0.02) return null; }
  return { a: lo, b: hi, flip: e[0] > e[1], s: (x) => B.along(A.at(x).p) };
}
// What comes up through the walls of level i from the levels below it: ordinary openings, each with from = { level, name, id }.
// levels: [{ id, name, elev, state }], elev in inches
// Its glass depth, frame and other outlines go up with it where the wall above stands exactly over this one: the same way round, as thick, face over face.
// Elsewhere it is cut plain there. base: the whole opening, measured on the wall above from the floor it starts on
function above(o, a, b, on, dz) {
  if (!(o.outs?.length || o.deep != null || o.frame) || on.flip || Math.abs(wallT(a) - wallT(b)) > 1e-6) return {}; const A = frame(a), B = frame(b), p = A.at((on.a + on.b) / 2).p; if (B.off(p) > 0.02) return {};
  return { base: { ...o, s: on.s(o.s), lift: dz } };
}
export function comingUp(levels, i) {
  const me = levels[i], out = [];
  for (let j = 0; j < i; j++) {
    const below = levels[j], dz = me.elev - below.elev, tall = Object.values(below.state.wins || {}).filter((o) => o.fill !== 'solid' && !o.make?.cut && o.head > dz + EPS); if (!tall.length) continue;
    const lines = new Map();
    for (const o of tall) {
      const host = below.state.walls[o.wall]; if (!host || host.kind) continue;
      if (!lines.has(host.id)) lines.set(host.id, Object.values(floorOf(me.state).walls).map((w) => ({ w, on: inLine(host, w) })).filter((x) => x.on).sort((p, q) => q.on.b - q.on.a - p.on.b + p.on.a));
      const glass = [];
      for (const { w, on } of lines.get(host.id)) {
        const a = Math.max(on.a, o.s), b = Math.min(on.b, o.s + o.width); if (b - a < EPS) continue;
        const W = (b - a) * 6, u0 = (a - o.s) * 6; let v = clip(outline(o), 1, dz, 1); if (a > o.s + 1e-6) v = clip(v, 0, u0, 1); if (b < o.s + o.width - 1e-6) v = clip(v, 0, u0 + W, -1); if (v.length < 2) continue;
        const move = ([u, z]) => [on.flip ? W - (u - u0) : u - u0, z - dz]; v = v.map((c) => ({ p: move(c.p), ...(c.mid ? { mid: move(c.mid) } : {}) }));
        const zs = facets(v, 0.01).map((p) => p[1]), sill = Math.max(0, Math.min(...zs)), head = Math.max(...zs); if (head - sill < EPS) continue;
        // two walls drawn in one place are both cut, but the glass is there once
        const twice = glass.some(([p, q]) => p < b - EPS && q > a + EPS); glass.push([a, b]);
        out.push({ id: `up:${o.id}:${w.id}`, wall: w.id, s: on.s(on.flip ? b : a), width: b - a, sill, head, glaze: o.glaze, ...(shaped(o) ? { shape: { k: 'cut', v } } : {}), ...(o.fill === 'none' || twice ? { fill: 'none' } : {}), ...above(o, host, w, on, dz), from: { level: below.id, name: below.name, id: o.id } });
      }
    }
  }
  return out;
}
// Where the floor of a level stops at that glass: the strips to take off its slab, from the pane's inner face out past the wall. Only where
// the floor ends at this wall. A floor that runs on outside (a balcony) is left whole. floors: the footprints the slab is made of.
export function atGlass(state, through, floors) {
  const out = [], on = ([x, y]) => floors.some((rings) => rings.reduce((c, r) => { for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y) && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; }, false));
  for (const o of through || []) {
    const w = state.walls[o.wall]; if (!w || o.fill === 'none' || o.sill > EPS) continue;
    const F = frame(w), t = wallT(w), low = facets(outline(o), 0.05).filter((p) => p[1] < EPS).map((p) => p[0] / 6), a = o.s + Math.min(...low), b = o.s + Math.max(...low); if (!(b - a > EPS)) continue;
    const m = F.at((a + b) / 2), off = (p, k) => [p.p[0] + p.n[0] * k, p.p[1] + p.n[1] * k], free = [1, -1].filter((k) => !on(off(m, k * (t / 2 + 0.75)))); if (free.length !== 1) continue;
    const k = free[0], n = F.arc || F.spline ? Math.max(8, Math.ceil(b - a)) : 1, at = Array.from({ length: n + 1 }, (_, i) => F.at(a + ((b - a) * i) / n)), pane = Math.min(t * 0.3, 0.25) / 2;
    out.push([...at.map((p) => off(p, -k * pane)), ...at.reverse().map((p) => off(p, k * (t / 2 + 0.5)))]);
  }
  return out;
}
// The storeys above a wall that have solid wall in its line, lowest first, seen along that wall: { id, name, z0, z1, spans, opens, tees }.
// z0: its floor, z1: the top of its walls, in inches above the wall's own floor. It stops at the first level with nothing in line.
export function storeys(levels, j, wall) {
  const out = [];
  for (let i = j + 1; i < levels.length; i++) {
    const l = levels[i], H = frame(wall), z0 = l.elev - levels[j].elev, on = Object.values(floorOf(l.state).walls).map((w) => ({ w, on: inLine(wall, w) })).filter((x) => x.on && x.on.b > EPS && x.on.a < H.L - EPS); if (!on.length) break;
    const opens = [], tees = [], solid = [];      // solid: what stands in that wall, by its real faces: [from, to, id]
    // a column drawn along the wall lies in line with it too, but it stands in the wall: only a wall no longer one lies over is the wall itself
    const host = on.filter((x) => !on.some((y) => y !== x && y.on.a <= x.on.a + EPS && y.on.b >= x.on.b - EPS && (y.on.b - y.on.a > x.on.b - x.on.a + EPS || y.w.id < x.w.id))), self = new Set(host.map((x) => x.w.id));
    for (const { w, on: q } of on) {
      const F = frame(w), back = (s) => H.along(F.at(s).p);
      for (const o of [...Object.values(l.state.wins || {}).filter((o) => o.fill !== 'solid'), ...Object.values(l.state.doors || {}).map((d) => ({ ...d, door: true, sill: 0, head: d.head ?? 80 }))]) if (o.wall === w.id && o.s != null) { const e = [back(Math.max(0, o.s)), back(Math.min(F.L, o.s + o.width))]; opens.push({ ...o, s: Math.min(...e), width: Math.abs(e[1] - e[0]), sill: (o.sill ?? 30) + z0, head: (o.head ?? 84) + z0, name: l.name }); }
      for (const o of Object.values(floorOf(l.state).walls)) if (o.id !== w.id && !o.kind) { const P = centerline(o); for (const p of [P[0], P[P.length - 1]]) { const u = F.along(p); if (F.off(p) < wallT(w) / 2 + EPS && u > 0.5 && u < F.L - 0.5 && !inLine(w, o)) { const c = back(u); tees.push([c - wallT(o) / 2, c + wallT(o) / 2]); } } }
      if (self.has(w.id)) for (const [a, b, , id] of standing(l.state, w.id)) if (!self.has(id)) { const m = F.at((a + b) / 2), c = H.along(m.p), h = (b - a) / 2; solid.push([c - h, c + h, id]); }
    }
    out.push({ id: l.id, name: l.name, z0, z1: z0 + Math.min(l.clear, Math.max(...on.map(({ w }) => w.height ?? l.clear))), spans: on.map((x) => [x.on.a, x.on.b]), opens, tees, solid });
  }
  return out;
}
// the parts of [a, b] that no span covers
export function bare([a, b], spans) { let left = [[a, b]]; for (const [p, q] of spans) left = left.flatMap(([x, y]) => [[x, Math.min(y, p)], [Math.max(x, q), y]].filter(([m, n]) => n - m > EPS)); return left; }
