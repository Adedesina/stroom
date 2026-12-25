// Escalators (2026-12-24). One escalator climbs one storey, like a stair, and lives with the stairs (state.stairs, shape 'escalator'):
//
//   { id, shape: 'escalator', x, y, a, width, angle, run }
//   x, y    the middle of its lower end, where the floor stops and its floor plate starts     a   the direction of the climb (radians, plan)
//   width   its nominal step width (24, 32 or 40 in)      angle   its slope (30 or 27.3 degrees)      run   'up' or 'down', the way it carries people
//
// Its length follows from the height between the floors. Every size comes from its maker's planning guide (rules.js, escalator).
// Along its length a runs from 0 at the lower end to H at the upper end, in inches; z is inches above the lower floor.
import { RULES } from './rules.js';
import { solidOf } from './stairs.js';

const CELL = 6;
export const isEsc = (st) => st?.shape === 'escalator';
export const STEPS = { 24: '24 in', 32: '32 in', 40: '40 in' };
export const escDefaults = () => ({ shape: 'escalator', width: 40, angle: RULES.escalator.value, run: 'up' });
const memo = new Map();
// the line its steps run on, for one climb and slope: flat, a bend, the slope, a bend, flat
export function escLine(rise, angle) {
  const key = `${Math.round(rise * 1000)}|${angle}`; if (memo.has(key)) return memo.get(key);
  const E = RULES.escalator, D = RULES.escalatorDrawn, th = (angle * Math.PI) / 180, tan = Math.tan(th), R = E.radius, t = R * Math.tan(th / 2), H = E.lower + rise / tan + E.upper, lo = E.lower, hi = H - E.upper, w = R * Math.sin(th);
  const z = (a) => (a <= lo - t ? 0 : a < lo - t + w ? R - Math.sqrt(R * R - (a - lo + t) ** 2) : a <= hi + t - w ? (a - lo) * tan : a < hi + t ? rise - R + Math.sqrt(R * R - (hi + t - a) ** 2) : rise);
  const under = (a) => Math.max(0, Math.min(rise, (a - lo) * tan)) - E.depth, flat = E.flat * D.step, cl = lo - t - flat, cu = hi + t + flat, arc = (from) => Array.from({ length: 9 }, (_, i) => from + (w * i) / 8);
  // the steps, one pitch apart along that line, the last one ending at the upper comb
  const nose = []; let a = cu, run = 0; const ds = 0.1; while (a > cl) { const b = a - ds * Math.cos(Math.atan((z(a) - z(a - 0.05)) / 0.05)); run += Math.hypot(a - b, z(a) - z(b)); a = b; if (run >= D.step - ds / 2) { if (a >= cl) nose.unshift(a); run = 0; } }
  const L = { rise, angle, tan, H, lo, hi, z, under, cl, cu, nose, bends: [...arc(lo - t), ...arc(hi + t - w)], newel: [cl - D.newel, cu + D.newel] }; if (memo.size > 60) memo.clear(); memo.set(key, L); return L;
}
export function escPlan(st, rise, slab = RULES.slabDepth.value) {
  const E = RULES.escalator, W = E.widths[st.width] || E.widths[40], L = escLine(rise, st.angle || E.value), hw = W.truss / 2, u = [Math.cos(st.a), Math.sin(st.a)], v = [-u[1], u[0]];
  const P = (a, b) => [st.x + (u[0] * a + v[0] * b) / CELL, st.y + (u[1] * a + v[1] * b) / CELL], rect = (a0, a1, b0, b1) => [P(a0, b0), P(a1, b0), P(a1, b1), P(a0, b1)], H = L.H, land = RULES.stairLanding.value;
  const treads = [...(L.nose[0] - L.cl > 0.5 ? [[L.cl, L.nose[0], 0]] : []), ...L.nose.map((a, i) => [a, L.nose[i + 1] ?? L.cu, L.z(a)])];
  // the floor above opens from where a person on the steps would no longer have headroom under it, to the upper end
  let from = L.lo; while (from < H && rise - slab - L.z(from) >= E.head) from += 0.5;
  const steps = treads.map(([a, b, z], i) => ({ poly: rect(a, b, -st.width / 2, st.width / 2), top: z, i: i + 1 })), pit = rect(0, E.pit, -W.pit / 2, W.pit / 2);
  return { id: st.id, esc: true, shape: 'escalator', rise, width: st.width, angle: st.angle || E.value, run: st.run === 'down' ? 'down' : 'up', line: L, steps, landings: [], n: steps.length, R: Math.max(...steps.map((s, i) => (i ? s.top - steps[i - 1].top : 0))), T: RULES.escalatorDrawn.step, flights: [steps.length], turns: 1, near: null, clear: null,
    outline: rect(0, H, -hw, hw), wells: [rect(from, H, -W.pit / 2, W.pit / 2)], from, pits: [pit], foot: rect(-land, 0, -hw, hw), top: rect(H, H + land, -hw, hw), u, v, o: [st.x, st.y], arrive: { a: P(H, -hw), b: P(H, hw), dir: u, mid: P(H, 0) }, path: [P(L.cl, 0), P(L.cu, 0)],
    combs: [L.cl, L.cu].map((a) => [P(a, -hw), P(a, hw)]), rails2: [-1, 1].map((s) => { const b = s * (st.width / 2 + RULES.escalatorDrawn.rail); return rect(L.newel[0], L.newel[1], b - 1.6, b + 1.6); }), truss: W.truss, pitW: W.pit, H };
}
// Its solid parts, closed: { v, t, part }, v in plan cells and inches above the lower floor. ground: it stands on the lowest floor, so its pit
// has walls and a floor of its own; higher up its lower end hangs in the opening of the slab.
export function escMesh(pl, { ground = false } = {}) {
  const out = [], E = RULES.escalator, D = RULES.escalatorDrawn, L = pl.line, { z, under, H, cl, cu } = L, [n0, n1] = L.newel, half = pl.width / 2, hw = pl.truss / 2, rise = pl.rise;
  const P = (a, b, h) => [pl.o[0] + (pl.u[0] * a + pl.v[0] * b) / CELL, pl.o[1] + (pl.u[1] * a + pl.v[1] * b) / CELL, h];
  // a band between two lines of points [a, z], pushed across from b0 to b1: one closed piece
  const band = (lo, hi, b0, b1, part) => { const n = lo.length, at = (k, s, i) => (k * 2 + s) * n + i, v = [b0, b1].flatMap((b) => [lo, hi].flatMap((r) => r.map(([a, h]) => P(a, b, h)))), t = [], quad = (p, q, r, s) => t.push([p, q, r], [p, r, s]);
    for (let i = 0; i < n - 1; i++) { quad(at(0, 0, i), at(0, 0, i + 1), at(0, 1, i + 1), at(0, 1, i)); quad(at(1, 0, i + 1), at(1, 0, i), at(1, 1, i), at(1, 1, i + 1)); quad(at(0, 0, i + 1), at(0, 0, i), at(1, 0, i), at(1, 0, i + 1)); quad(at(0, 1, i), at(0, 1, i + 1), at(1, 1, i + 1), at(1, 1, i)); }
    quad(at(0, 0, 0), at(0, 1, 0), at(1, 1, 0), at(1, 0, 0)); quad(at(0, 1, n - 1), at(0, 0, n - 1), at(1, 0, n - 1), at(1, 1, n - 1)); out.push(solidOf({ v, t, part })); };
  const box = (a0, a1, b0, b1, z0, z1, part) => band([[a0, z0], [a1, z0]], [[a0, z1], [a1, z1]], b0, b1, part);
  const A = [0, n0 - 0.5, n0, ...L.bends, L.lo, L.hi, n1, n1 + 0.5, H].sort((p, q) => p - q).filter((a, i, l) => !i || a - l[i - 1] > 1e-6), side = half + D.gap;
  // the truss with its cladding: a side each way, up to the deck beside the steps, a soffit between them, and its two ends
  for (const s of [-1, 1]) band(A.map((a) => [a, under(a)]), A.map((a) => [a, a < n0 - 1e-6 || a > n1 + 1e-6 ? z(a) - D.plate : z(a) + D.deck]), Math.min(s * side, s * hw), Math.max(s * side, s * hw), 'truss');
  band([0, L.lo, L.hi, H].map((a) => [a, under(a)]), [0, L.lo, L.hi, H].map((a) => [a, under(a) + D.plate]), -side, side, 'truss');
  box(0, D.plate, -side, side, D.plate - E.depth, -D.plate, 'truss'); box(H - D.plate, H, -side, side, rise + D.plate - E.depth, rise - D.plate, 'truss');
  // the floor plates people step on from, and the steps between their combs: a level tread, and a riser that leans back under it
  for (const [a0, a1, h] of [[0, n0 - 0.5, 0], [n1 + 0.5, H, rise]]) box(a0, a1, -hw, hw, h - D.plate, h, 'plate'); box(n0 - 0.5, cl, -side, side, -D.plate, 0, 'plate'); box(cu, n1 + 0.5, -side, side, rise - D.plate, rise, 'plate');
  if (L.nose[0] - cl > 0.5) box(cl, L.nose[0] - 0.25, -half, half, -1.5, 0, 'step');
  for (const a of L.nose) { const h = z(a), d = D.step - 0.25; band([[a + 1.9, h - 8.4], [a + 0.6, h - 4], [a, h], [a + d, h]], [[a + 3.1, h - 8.4], [a + 1.9, h - 4.4], [a + 1.4, h - 1.5], [a + d, h - 1.5]], -half, half, 'step'); }
  // the balustrades: glass from the deck to the handrail, round at both ends, and the handrail over it
  const Hh = D.hand, r = D.turn, k = 1.2, c0 = n0 + r, c1 = n1 - r, mid = [c0, ...L.bends, c1].sort((p, q) => p - q).filter((a, i, l) => a >= c0 - 1e-6 && a <= c1 + 1e-6 && (!i || a - l[i - 1] > 1e-6)), N = 12, turn = (c, base, rad, sg) => Array.from({ length: N + 1 }, (_, i) => { const q = -Math.PI / 2 + (i / N) * Math.PI; return [c - sg * rad * Math.cos(q), base + Hh - r + rad * Math.sin(q)]; });
  for (const s of [-1, 1]) {
    const b = s * (half + D.rail), line = (rad, dz) => [...turn(c0, 0, rad, 1), ...mid.slice(1, -1).map((a) => [a, z(a) + Hh - dz]), ...turn(c1, rise, rad, -1).reverse()]; band(line(r - k, k), line(r, 0), b - 1.6, b + 1.6, 'handrail');
    const rr = r - k, ang = Array.from({ length: 9 }, (_, i) => (0.12 + (i / 9) * 0.88) * (Math.PI / 2)), end = (c, base, sg) => ang.map((q) => ({ a: c - sg * rr * Math.cos(q), lo: base + Hh - r - rr * Math.sin(q), hi: base + Hh - r + rr * Math.sin(q) }));
    const G = [...end(c0, 0, 1), ...mid.map((a) => ({ a, lo: z(a) + D.deck, hi: z(a) + Hh - k })), ...end(c1, rise, -1).reverse()]; band(G.map((q) => [q.a, q.lo]), G.map((q) => [q.a, q.hi]), b - D.glass / 2, b + D.glass / 2, 'glass');
  }
  if (ground) { const w = RULES.liftDrawn.wall, bw = pl.pitW / 2, u0 = RULES.slabDepth.value; box(-w, E.pit + w, -bw - w, bw + w, -E.pitDepth - RULES.liftDrawn.slab, -E.pitDepth, 'pit'); for (const s of [-1, 1]) box(-w, E.pit + w, Math.min(s * bw, s * (bw + w)), Math.max(s * bw, s * (bw + w)), -E.pitDepth, -u0, 'pit'); box(-w, 0, -bw, bw, -E.pitDepth, -u0, 'pit'); box(E.pit, E.pit + w, -bw, bw, -E.pitDepth, -u0, 'pit'); }
  return out;
}
export const escSummary = (pl, f) => `${pl.width} in steps, ${pl.angle}°, runs ${pl.run}, ${f(Math.round(pl.H))} long`;
