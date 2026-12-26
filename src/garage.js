// Garage doors (2026-12-24): a door that goes up instead of swinging to the side. It is a door like any other in state.doors, with two more
// fields: up, how it opens (sectional, rollup, swingup, or slider, which goes to the side: sidedoor.js), and head, how high it is in inches. Its `swing` says which side of the wall it
// opens into. Older doors have neither field and are untouched.
// The room each kind needs over it, beside it and behind it comes from its makers (rules.js). Shown closed in 3D, the section and IFC; the plan
// shows it closed too, with the place it takes overhead when it is open dashed.
import { RULES } from './rules.js';
import { solidOf, BOX_T } from './stairs.js';
import { slideNeeds, slideMesh } from './sidedoor.js';

const CELL = 6;
export const GARAGE = { sectional: 'Sectional', rollup: 'Roll-up', swingup: 'Swing-up', slider: 'Side-sliding' };
// inches: over = above the opening, side = beside it, back = into the room, near = what it takes at the floor, out = how far it comes out in front
export function garageNeeds(up, head) {
  if (up === 'slider') return slideNeeds();
  const D = RULES.garageDrawn; if (up === 'rollup') { const R = RULES.garageRollup, over = (R.steps.find(([h]) => head <= h) || R.steps.at(-1))[1], r = (over - 3) / 2; return { over, side: R.side, back: 2 * r + 1, near: D.track, out: 0, r }; }
  if (up === 'swingup') { const R = RULES.garageSwing; return { over: R.value, side: R.side, back: head, near: D.track, out: head * R.out }; }
  const R = RULES.garageSectional; return { over: R.value, side: R.side, back: head + R.back, near: D.track, out: 0 };
}
const add = (p, q, k) => [p[0] + q[0] * k, p[1] + q[1] * k];
// what the plan and the checks need, on the solved opening g: A, B its two ends, side the way into the garage
// bow: on a curved wall, how far its middle stands in from the straight line between A and B, on this side (cells). The door hangs straight across, on the inside of its two jambs, so shut it does close the opening
// how far a wall curves across a width of it, from the straight line between its two ends (cells), and whether a garage door, which is straight, can go there
export function bowAt(F, s, width) { const A = F.at(s).p, B = F.at(s + width).p, L = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1; let b = 0; for (let i = 1; i < 12; i++) { const p = F.at(s + (width * i) / 12).p; b = Math.max(b, Math.abs((p[0] - A[0]) * (B[1] - A[1]) - (p[1] - A[1]) * (B[0] - A[0])) / L); } return b; }
export const tooBent = (bow) => bow * CELL > RULES.garageBow.value;
export function garageShape(g, o, A, B, side, bow = 0) {
  const L = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1, u = [(B[0] - A[0]) / L, (B[1] - A[1]) / L], N = garageNeeds(o.up, o.head), k = g.t / 2;
  const P = (a, d) => add(add(A, u, a / CELL), side, k + d / CELL), W = L * CELL, rect = (a0, a1, d0, d1) => [P(a0, d0), P(a1, d0), P(a1, d1), P(a0, d1)], back = -(g.t + Math.max(0, -bow)) * CELL; g.bow = Math.abs(bow); g.into = Math.max(0, bow); g.off = k;
  Object.assign(g, { up: o.up, low: o.low || 0, head: o.head, need: N, u, inn: side, A0: A, W, open: rect(0, W, 0, N.back), guides: [rect(-3, -1, 0, N.back), rect(W + 1, W + 3, 0, N.back)], room: rect(-N.side, W + N.side, 0, N.back), leafLine: [P(0, 1), P(W, 1)] });
  if (N.out) g.outward = rect(0, W, back, back - N.out);
  // what it sweeps at the floor: a strip along the wall, and in front of it when its foot swings out
  g.swingPoly = N.out ? rect(-N.side, W + N.side, back - N.out, N.near) : rect(-N.side, W + N.side, 0, N.near); g.hingeP = g.swingPoly[0]; g.otherP = g.tip = g.swingPoly[1]; g.arc = g.swingPoly.slice(1); g.leaf = L;
  const x = g.swingPoly.map((q) => q[0]), y = g.swingPoly.map((q) => q[1]); g.swingRect = { x: Math.min(...x), y: Math.min(...y), w: Math.max(...x) - Math.min(...x), h: Math.max(...y) - Math.min(...y) };
  return g;
}
// Its solid parts, closed: { v, t, part } with v in plan cells and inches above its floor. top: nothing above this height
// its floor may lie lower than the level's (lowfloor.js): it is made that much taller, and stands down there. still: only what does not move (doormove.js has the leaf on its way)
export function garageMesh(g, { top = null, lath, still = false } = {}) { return g.low ? meshAt({ ...g, head: g.head + g.low }, top == null ? null : top + g.low, lath, still).map((m) => ({ ...m, v: m.v.map(([x, y, z]) => [x, y, z - g.low]) })) : meshAt(g, top, lath, still); }
function meshAt(g, top, lath, still) {
  if (g.up === 'slider') return slideMesh(g, { top, lath, track: still });
  const out = [], N = g.need, W = g.W, H = g.head, k = g.off, cap = top ?? Infinity, D = RULES.garageDrawn, P = (a, d, z) => [...add(add(g.A0, g.u, a / CELL), g.inn, k + d / CELL), z];
  const hexa = (a0, a1, r, part) => { if (Math.max(...r.map((q) => q[1])) > cap + 1e-6) return; out.push(solidOf({ v: [...r.map(([d, z]) => P(a0, d, z)), ...r.map(([d, z]) => P(a1, d, z))], t: BOX_T, part })); };
  const box = (a0, a1, d0, d1, z0, z1, part) => { z1 = Math.min(z1, cap); if (a1 - a0 > 1e-6 && d1 - d0 > 1e-6 && z1 - z0 > 1e-6) hexa(a0, a1, [[d0, z0], [d1, z0], [d1, z1], [d0, z1]], part); };
  const bar = (a0, a1, d, z, r, part) => { if (z + r > cap) return; const n = 24, ring = (a) => Array.from({ length: n }, (_, i) => P(a, d + r * Math.cos((i / n) * 2 * Math.PI), z + r * Math.sin((i / n) * 2 * Math.PI))), t = []; for (let i = 0; i < n; i++) { const j = (i + 1) % n; t.push([i, j, j + n], [i, j + n, i + n]); if (i > 1) t.push([0, i, i - 1], [n, n + i - 1, n + i]); } out.push(solidOf({ v: [...ring(a0), ...ring(a1)], t, part })); };
  const both = (f) => { f(-3, -1); f(W + 1, W + 3); };
  if (g.up === 'sectional') {
    const n = Math.max(3, Math.ceil(H / D.section)), h = H / n; for (let i = 0; !still && i < n; i++) box(0, W, 0.5, 0.5 + D.leaf, i * h + (i ? 0.125 : 0), (i + 1) * h - 0.125, 'leaf');
    // a track each side: up beside the door, round a 12 in bend, and back under the ceiling
    const R = RULES.garageSectional.radius, z = H - 2, d0 = 0.5, m = 6, at = (r, i) => { const q = ((i / m) * Math.PI) / 2; return [d0 + R - r * Math.cos(q), z + r * Math.sin(q)]; };
    both((a, b) => { box(a, b, d0, d0 + 2, 0, z, 'track'); for (let i = 0; i < m; i++) hexa(a, b, [at(R, i), at(R - 2, i), at(R - 2, i + 1), at(R, i + 1)], 'track'); box(a, b, d0 + R, N.back, z + R - 2, z + R, 'track'); });
    bar(0, W, 4, H + 8, 1.5, 'spring');
  } else if (g.up === 'rollup') {
    const r = N.r, d = r + 1, z = H + 2 + r; both((a, b) => box(a, b, 0, 3, 0, H, 'track')); if (!still) box(-2, W + 2, 1, 1 + D.curtain, 0, z, 'leaf'); bar(-2, W + 2, d, z, r, still ? 'roll' : 'leaf');
    for (const [a, b] of [[-N.side + 1, -N.side + 2], [W + N.side - 2, W + N.side - 1]]) box(a, b, 0, 2 * r, z - r, z + r, 'track'); bar(-N.side + 2, -2, d, z, 1.5, 'track'); bar(W + 2, W + N.side - 2, d, z, 1.5, 'track');
  } else {
    // one leaf, a little wider than its opening, hung on an arm each side
    const e = D.lap; if (!still) box(-e, W + e, 0.25, 0.25 + D.leaf, 0, H, 'leaf'); for (const [a, b] of [[-N.side, -e - 0.1], [W + e + 0.1, W + N.side]]) { box(a, b, 0.25, 2.25, 0, H + 1, 'track'); box(a, b, 2.25, 3.5, H * 0.45, H + 1, 'track'); box(a, b, 0.25, N.back, H + 1, H + 3, 'track'); }
  }
  return out;
}
// every garage door of a floor's solved walls, once each
export function garagesOf(geo) { const by = new Map(); for (const g of geo?.walls?.values() || []) for (const o of g.openings || []) if (o.garage && !by.has(o.id)) by.set(o.id, o.garage); return [...by.values()]; }
export const garageSummary = (d, inches) => `${GARAGE[d.up]}, ${inches(d.width * CELL)} wide`;
