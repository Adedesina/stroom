// marks.js: the Studio's furniture (2026-12-21). One drawing language for every piece, after the owner's reference: a seat or a top is its
// outline, what a body touches or leans on is one bold stroke, detail is a hairline, legs, trunks and stools are dots, and cushions, crowns and
// pillows are soft fills. The plan draws these (render.js), the Furniture tab shows them, and the 3D view lifts them (view3d.js), so a piece is
// the same thing in all three. Every piece is drawn here from its own width and depth, in inches: u runs along the width, v from the back (0)
// to the front (depth). Nothing is copied from a maker; sizes come from symbolset.js and are typical ones, recalled, to verify.
//   { p: [[u, v], ...], c: closed, k }   k: 'o' outline | 's' bold | 'h' hairline | 'd' dot (solid ink) | 'q' soft (light ink)
//   f: the outline is filled with the floor's paper first, so lines under the piece stay hidden. lv keeps the older drawing's level of detail.
import { goodMarks } from './goods.js';
const TAU = Math.PI * 2;
export const ell = (x, y, rx, ry = rx, a0 = 0, a1 = TAU, n = 36) => { const full = Math.abs(a1 - a0) >= TAU - 1e-9, k = Math.max(4, Math.ceil((n * Math.abs(a1 - a0)) / TAU)); return Array.from({ length: full ? k : k + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / k; return [x + rx * Math.cos(a), y + ry * Math.sin(a)]; }); };
function rr(x, y, w, h, r = 0) {
  const q = (Array.isArray(r) ? r : [r, r, r, r]).map((a) => Math.max(0, Math.min(a, w / 2, h / 2))), out = [];
  [[x + q[0], y + q[0], Math.PI], [x + w - q[1], y + q[1], -Math.PI / 2], [x + w - q[2], y + h - q[2], 0], [x + q[3], y + h - q[3], Math.PI / 2]].forEach(([cx, cy, a], i) => (q[i] > 0.01 ? out.push(...ell(cx, cy, q[i], q[i], a, a + Math.PI / 2, 20)) : out.push([cx, cy])));
  return out;
}
const quad = (a, b, c, n = 12) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, s = 1 - t; return [s * s * a[0] + 2 * s * t * b[0] + t * t * c[0], s * s * a[1] + 2 * s * t * b[1] + t * t * c[1]]; });
const spin = (pts, x, y, a) => { const c = Math.cos(a), s = Math.sin(a); return pts.map(([u, v]) => [x + u * c - v * s, y + u * s + v * c]); };
// a closed line with its corners rounded, each by its own radius
const soft = (P, R) => P.flatMap((p, i) => { const r = R[i]; if (!r) return [p]; const e = [P[(i + P.length - 1) % P.length], P[(i + 1) % P.length]].map((q) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]); return [p[0] + ((q[0] - p[0]) * r) / l, p[1] + ((q[1] - p[1]) * r) / l]; }); return quad(e[0], p, e[1], 5); });
const dice = (seed) => { let s = Math.max(1, Math.floor(seed) % 2147483646); return () => (s = (s * 16807) % 2147483647) / 2147483647; };
// a closed outline with a soft wave, for crowns and shrubs
const blob = (cx, cy, rx, ry, n, deep, seed) => { const g = dice(seed), m = Math.max(24, n * 6); return Array.from({ length: m }, (_, i) => { const a = (i / m) * TAU, k = 1 - deep + deep * Math.abs(Math.sin((a * n) / 2)) * (0.85 + g() * 0.3); return [cx + rx * k * Math.cos(a), cy + ry * k * Math.sin(a)]; }); };

const O = (p, f = true) => ({ p, c: true, f, k: 'o', lv: 0 }), OL = (p) => ({ p, c: false, k: 'o', lv: 0 }), S = (p, c = false) => ({ p, c, k: 's', lv: 0 });
const H = (p, c = false, dash) => ({ p, c, k: 'h', lv: 2, dash }), Q = (p) => ({ p, c: true, k: 'q', lv: 1 }), D = (x, y, r) => ({ p: ell(x, y, r, r, 0, TAU, 18), c: true, k: 'd', lv: 0, dot: [x, y, r] });
const L2 = (a, b) => [a, b];

// ---------- parts ----------
// a chair whose seat's middle is at x, y, facing the front (a = 0) of what it stands at: the seat is the outline, its back the bold stroke
const tag = (o, ch) => o.map((q) => ({ ...q, ch }));
const chair = (x, y, a = 0, w = 18) => { const at = (p) => spin(p, x, y, a); return tag([O(at(rr(-w / 2, -w / 2, w, w, w * 0.2))), S(at([[-w * 0.44, -w / 2 - 0.6], [w * 0.44, -w / 2 - 0.6]]))], 1); };
const taskChair = (x, y, a = 0) => { const at = (p) => spin(p, x, y, a), o = []; for (let i = 0; i < 5; i++) { const t = Math.PI / 2 + (i * TAU) / 5, e = [12 * Math.cos(t), 12 * Math.sin(t)]; o.push(H(at([[0, 0], e])), D(...at([e])[0], 1.1)); } o.push(O(at(rr(-9, -8, 18, 17, 4))), S(at(quad([-9, -9.5], [0, -13], [9, -9.5])))); return tag(o, 1); };
const stool = (x, y, r = 7) => tag([{ ...O(ell(x, y, r, r, 0, TAU, 28)), seat: [x, y, r] }, H(ell(x, y, r * 0.6, r * 0.6, 0, TAU, 20)), D(x, y, r * 0.16)], 2);
const basin = (x, y, rx, ry) => [O(ell(x, y, rx, ry), false), H(ell(x, y + ry * 0.08, rx * 0.72, ry * 0.68)), D(x, y, 0.9)];
const ring = (x, y, r) => [H(ell(x, y, r)), H(ell(x, y, r * 0.5, r * 0.5, 0, TAU, 16))];

// ---------- cars and bikes ----------
// Where a car's parts fall, as shares of its length from the nose, and its heights in shares of its height. Our own shapes, no maker's: typical proportions, recalled.
// cowl: foot of the windscreen; r0, r1: the roof's front and back; deck: foot of the rear window; belt: the line under the windows; nose, tail: the body's height at its ends
export const CARS = {
  hatch: { cowl: 0.27, r0: 0.44, r1: 0.86, deck: 0.975, belt: 0.6, nose: 0.47, tail: 0.6, posts: [0.63] },
  sedan: { cowl: 0.29, r0: 0.45, r1: 0.7, deck: 0.85, belt: 0.62, nose: 0.47, tail: 0.63, posts: [0.6] },
  suv: { cowl: 0.27, r0: 0.4, r1: 0.92, deck: 0.98, belt: 0.6, nose: 0.52, tail: 0.6, posts: [0.57, 0.77] },
  pickup: { cowl: 0.26, r0: 0.37, r1: 0.545, deck: 0.58, belt: 0.6, nose: 0.52, tail: 0.58, posts: [0.46], bed: true },
};
/** Half a car's width at t (0 the nose, 1 the tail): round at the corners, a little narrower towards the nose. */
export const carHalf = (w, d, t) => { const e = Math.min(t * 1.15, 1 - t) * d, r = w * 0.3, k = e < r ? 1 - (1 - Math.sqrt(Math.max(0, 1 - ((r - e) / r) ** 2))) * 0.42 : 1; return (w / 2 - 1) * k * (t < 0.3 ? 0.97 + 0.1 * t : 1); };

const F = {
  // a car seen from above, its nose to the front: body, glass, roof, the lines of the bonnet, mirrors. Its nose is the bold stroke
  car(w, d, { kind = 'sedan' } = {}) {
    const K = CARS[kind] || CARS.sedan, v = (t) => d * (1 - t), side = (t0, t1, k, n = 18) => Array.from({ length: n + 1 }, (_, i) => { const t = t0 + ((t1 - t0) * i) / n; return [carHalf(w, d, t) * k, v(t)]; }), at = (p, s) => p.map(([u, q]) => [w / 2 + s * u, q]);
    const arc = Array.from({ length: 13 }, (_, i) => 0.13 * (1 - Math.cos((i / 12) * Math.PI / 2))), right = [...arc, 0.3, 0.5, 0.7, ...arc.map((t) => 1 - t).reverse()].map((t) => [carHalf(w, d, t), v(t)]), hull = [...at(right, 1), ...at(right, -1).reverse()], R = K.belt > 0 ? 0.78 : 1, row = (t, k) => [[w / 2 - carHalf(w, d, t) * k, v(t)], [w / 2 + carHalf(w, d, t) * k, v(t)]];
    const pane = (a, ka, b, kb) => { const p = row(a, ka), q = row(b, kb); return [p[0], p[1], q[1], q[0]]; }, nose = side(0, 0.05, 1, 6);
    const o = [O(hull), Q(pane(K.cowl, 0.86, K.r0, R)), Q(pane(K.r1, R, K.deck, 0.84)), H(pane(K.r0, R, K.r1, R), true), H(pane(K.cowl, 0.9, K.deck, 0.9), true), S([...at(nose, -1).reverse(), ...at(nose, 1)])];
    for (const s of [-1, 1]) o.push(H(at([[w * 0.3, v(0.04)], [w * 0.36, v(K.cowl - 0.01)]], s)), O(at([[w / 2 - 1, v(K.cowl + 0.05)], [w / 2 + 6, v(K.cowl + 0.055)], [w / 2 + 6, v(K.cowl + 0.085)], [w / 2 - 1, v(K.cowl + 0.08)]], s)), ...K.posts.map((t) => H(at([[carHalf(w, d, t) * R, v(t)], [carHalf(w, d, t) * 0.9, v(t)]], s))));
    if (K.bed) o.push(H(rr(5, 4, w - 10, v(K.deck) - 8, 2), true)); return o;
  },
  bike(w, d) { const x = w / 2, r = d * 0.2; return [O(rr(x - 1, 0, 2, 2 * r, 1)), O(rr(x - 1, d - 2 * r, 2, 2 * r, 1)), S([[x, r], [x, d - r]]), S(quad([1, d - r * 1.5], [x, d - r * 0.9], [w - 1, d - r * 1.5])), Q(ell(x, d * 0.33, 3, 5.5)), H([[x - 6, d * 0.44], [x + 6, d * 0.44]])]; },

  // ---------- sleep ----------
  bed(w, d, { pillows = 2, cushions = 0, fold = 'flat' } = {}) {
    const pw = Math.min(26, (w - 6) / pillows - 2), gap = (w - pillows * pw) / (pillows + 1), o = [O(rr(0, 0, w, d, [1, 1, 4, 4])), S([[0, 0.6], [w, 0.6]])];
    for (let i = 0; i < pillows; i++) o.push(Q(rr(gap + i * (pw + gap), 4, pw, 13, 5)));
    for (let i = 0; i < cushions; i++) o.push(Q(rr(w / 2 + (i - cushions / 2) * 15 + 1, 14, 13, 8, 3.5)));
    const t = Math.max(24, d * 0.32); o.push(H([[0, t], [w, t]])); if (fold === 'corner') o.push(H([[w * 0.55, t], [w, t + w * 0.42]])); else o.push(H([[0, t], [w * 0.28, t + w * 0.16]]));
    return o;
  },
  bunk(w, d) { const o = F.bed(w, d, { pillows: 1 }); o.push(H(rr(2, 2, w - 4, d - 4, 1), true)); o.push(S([[w - 1, d - 26], [w - 1, d - 2]])); for (let y = d - 23; y < d - 3; y += 5) o.push(H([[w - 7, y], [w - 1, y]])); return o; },
  crib(w, d) { const o = [O(rr(0, 0, w, d, 2)), S([[0, 0.6], [w, 0.6]]), S([[0, d - 0.6], [w, d - 0.6]])]; for (let y = 5; y < d - 3; y += 4) o.push(H([[0, y], [2.2, y]]), H([[w - 2.2, y], [w, y]])); o.push(Q(rr(w / 2 - 8, 4, 16, 9, 4))); return o; },
  nightstand(w, d) { const r = Math.min(w, d) * 0.3; return [O(rr(0, 0, w, d, 1.5)), S([[1, d - 0.6], [w - 1, d - 0.6]]), Q(ell(w / 2, d * 0.45, r)), D(w / 2, d * 0.45, r * 0.25)]; },
  bench(w, d) { const o = [O(rr(0, 0, w, d, 3))]; for (let i = 1; i < 6; i++) o.push(H([[(w * i) / 6, 2], [(w * i) / 6, d - 2]])); o.push(S([[1, d - 0.6], [w - 1, d - 0.6]])); return o; },
  daybed(w, d) { const o = [O(rr(0, 0, w, d, [3, 3, 1, 1])), S([[0, 0.6], [w, 0.6]]), S([[0.6, 0], [0.6, d]]), S([[w - 0.6, 0], [w - 0.6, d]])], n = Math.max(2, Math.round(w / 28)), q = (w - 6) / n; for (let i = 0; i < n; i++) o.push(Q(rr(3 + q * i + 1, 3, q - 2, 8, 3.5))); o.push(H(rr(3, 12, w - 6, d - 15, 2), true)); return o; },
  dresser(w, d, { drawers = 3 } = {}) { const o = [O(rr(0, 0, w, d, 1)), S([[0, d - 0.6], [w, d - 0.6]])], q = w / drawers; for (let i = 0; i < drawers; i++) { if (i) o.push(H([[q * i, d * 0.25], [q * i, d]])); o.push(D(q * (i + 0.5), d - 3, 0.9)); } o.push(Q(ell(w * 0.15, d * 0.42, Math.min(5, d * 0.24)))); return o; },
  closet(w, d) { const m = w * 0.62, y = d * 0.5, o = [O([[0, d], [0, 0], [w, 0], [w, d]]), H([[0, d], [w, d]], false, true), S([[2, y], [m - 1, y]]), H([[m, 0], [m, d]])]; for (let x = 5; x < m - 3; x += 4) o.push(H([[x - 0.8, y - d * 0.32], [x + 0.8, y + d * 0.32]])); o.push(H(rr(m + 3, 3, w - m - 6, d * 0.36, 1), true), D(w - 6.5, 3 + d * 0.18, 1.2)); return o; },
  slider(w, d) { const o = [O(rr(0, 0, w, d)), H([[1, d * 0.42], [w - 1, d * 0.42]])]; for (let x = 5; x < w - 3; x += 5) o.push(H([[x, d * 0.42 - 6], [x + 0.6, d * 0.42 + 6]])); o.push(S([[1, d - 3.5], [w * 0.53, d - 3.5]]), S([[w * 0.47, d - 1], [w - 1, d - 1]])); return o; },
  luggage(w, d) { const o = [O(rr(0, 0, w, d, 1.5))]; for (let i = 0; i < 4; i++) { const x = w * (0.14 + 0.24 * i); o.push(H([[x, 1], [x, d - 1]])); } for (const [u, v] of [[2, 2], [w - 2, 2], [w - 2, d - 2], [2, d - 2]]) o.push(D(u, v, 1)); return o; },

  // ---------- tables and desks ----------
  table(w, d, { round = false, seats = 4, ends = true, centre = 'bowl' } = {}) {
    const o = [];
    if (round) for (let i = 0; i < seats; i++) { const a = (i * TAU) / seats + (seats % 2 ? -Math.PI / 2 : TAU / seats / 2); o.push(...chair(w / 2 + (w / 2 + 6) * Math.cos(a), d / 2 + (d / 2 + 6) * Math.sin(a), a + Math.PI / 2)); }
    else { const e = ends ? 2 : 0, n = (seats - e) / 2; for (let i = 0; i < n; i++) { const x = (w * (i + 0.5)) / n; o.push(...chair(x, -6), ...chair(x, d + 6, Math.PI)); } if (ends) o.push(...chair(-6, d / 2, -Math.PI / 2), ...chair(w + 6, d / 2, Math.PI / 2)); }
    o.push(O(round ? ell(w / 2, d / 2, w / 2, d / 2, 0, TAU, 64) : rr(0, 0, w, d, 2)), H(round ? ell(w / 2, d / 2, w / 2 - 2, d / 2 - 2, 0, TAU, 60) : rr(2, 2, w - 4, d - 4, 1), true));
    if (centre === 'bowl' && Math.min(w, d) > 34) o.push(Q(ell(w / 2, d / 2, 4)), D(w / 2, d / 2, 1.2)); if (centre === 'runner') o.push(Q(rr(w * 0.2, d / 2 - 4, w * 0.6, 8, 1)));
    return o;
  },
  booth(w, d) { const s = 20; return [O(rr(0, 0, w, s, 2)), S([[0, 1], [w, 1]]), O(rr(0, d - s, w, s, 2)), S([[0, d - 1], [w, d - 1]]), O(rr(2, s + 2, w - 4, d - 2 * s - 4, 2)), H(rr(4, s + 4, w - 8, d - 2 * s - 8, 1), true)]; },
  stools(w, d, { n = 3 } = {}) { const o = []; for (let i = 0; i < n; i++) o.push(...stool((w * (i + 0.5)) / n, d + 9)); o.push(O(rr(0, 0, w, d, 1)), S([[0, d - 0.6], [w, d - 0.6]])); return o; },
  island(w, d, { n = 3 } = {}) { const o = []; for (let i = 0; i < n; i++) o.push(...stool((w * (i + 0.5)) / n, d + 6)); o.push(O(rr(0, 0, w, d, 1.5)), S([[0, d - 0.6], [w, d - 0.6]]), ...basin(w * 0.5, d * 0.34, 8, d * 0.2)); return o; },
  desk(w, d, { screens = 1 } = {}) { const o = [...taskChair(w / 2, d + 9, Math.PI), O(rr(0, 0, w, d, 1.5)), S([[0, d - 0.6], [w, d - 0.6]])]; for (let i = 0; i < screens; i++) { const x = w / 2 + (i - (screens - 1) / 2) * 24; o.push(H([[x - 10, 4], [x + 10, 4]])); } o.push(H(rr(w / 2 - 8, d - 10, 16, 5, 1), true)); return o; },
  deskL(w, d) { const t = Math.min(24, d * 0.4); return [O([[0, 0], [w, 0], [w, t], [t + 6, t], [t, t + 6], [t, d], [0, d]]), S([[w, t - 0.6], [t + 6, t - 0.6], [t - 0.6, t + 6], [t - 0.6, d]]), H([[w * 0.5, 4], [w * 0.78, 4]]), ...taskChair(t + 12, t + 12, Math.PI * 1.25)]; },
  deskPair(w, d) { return [...taskChair(w / 2, -9), ...taskChair(w / 2, d + 9, Math.PI), O(rr(0, 0, w, d, 1.5)), H([[0, d / 2], [w, d / 2]]), S([[0, 0.6], [w, 0.6]]), S([[0, d - 0.6], [w, d - 0.6]])]; },
  drafting(w, d) { return [...stool(w / 2, d + 9), O(rr(0, 0, w, d, 1)), Q(rr(w * 0.14, d * 0.16, w * 0.6, d * 0.6, 0.5)), S([[0.8, d * 0.68], [w - 0.8, d * 0.68]]), H([[w * 0.68, d * 0.64], [w * 0.68 + 10, d * 0.64], [w * 0.68, d * 0.64 - 10]], true)]; },
  meeting(w, d, { seats = 8 } = {}) { const n = (seats - 2) / 2, o = []; for (let i = 0; i < n; i++) { const x = w * 0.14 + (w * 0.72 * (i + 0.5)) / n; o.push(...chair(x, -5, 0, 20), ...chair(x, d + 5, Math.PI, 20)); } o.push(...chair(-5, d / 2, -Math.PI / 2, 20), ...chair(w + 5, d / 2, Math.PI / 2, 20), O(rr(0, 0, w, d, d / 2)), H(rr(3, 3, w - 6, d - 6, d / 2 - 3), true)); return o; },
  reception(w, d) { const t = Math.min(14, d * 0.42), front = quad([0, 0], [w / 2, d * 1.5], [w, 0], 24), back = quad([w - t, 0], [w / 2, d * 1.5 - 2 * t], [t, 0], 24); return [O([...front, ...back]), S(front.map(([u, v]) => [u, v - 0.6])), ...taskChair(w / 2, t + 2, 0)]; },
  bookcase(w, d) { const o = [O(rr(0, 0, w, d)), S([[0, d - 0.6], [w, d - 0.6]])], n = Math.max(1, Math.round(w / 18)), g = dice(11); for (let i = 1; i < n; i++) o.push(H([[(w * i) / n, 0], [(w * i) / n, d]])); for (let x = 2; x < w - 2; x += 2 + g() * 2.5) o.push(H([[x, 2], [x, d - 3]])); return o; },
  coffee(w, d, { round = false } = {}) { return round ? [O(ell(w / 2, d / 2, w / 2, d / 2, 0, TAU, 56)), H(ell(w / 2, d / 2, w / 2 - 2, d / 2 - 2, 0, TAU, 52)), Q(ell(w * 0.62, d * 0.6, 4)), D(w * 0.62, d * 0.6, 1.2)] : [O(rr(0, 0, w, d, 2)), H(rr(2, 2, w - 4, d - 4, 1), true), Q(rr(w * 0.2, d * 0.3, w * 0.22, d * 0.4, 1)), D(w * 0.7, d * 0.5, 1.5)]; },
  side(w, d) { return [O(ell(w / 2, d / 2, w / 2, d / 2, 0, TAU, 40)), Q(ell(w * 0.45, d * 0.45, w * 0.22)), D(w * 0.45, d * 0.45, w * 0.07)]; },

  // ---------- seating ----------
  sofa(w, d, { seats = 3, chaise = 0 } = {}) {
    const arm = Math.min(7, w * 0.1), D0 = chaise ? 36 : d, back = Math.min(9, D0 * 0.27), q = (w - 2 * arm) / seats, o = [];
    if (chaise) { const x = w - arm - q - 1; o.push(O(soft([[0, 0], [w, 0], [w, d], [x, d], [x, D0], [0, D0]], [5, 5, 4, 4, 0, 4]))); } else o.push(O(rr(0, 0, w, d, [5, 5, 4, 4])));
    o.push(S([[arm * 0.5, back * 0.55], [w - arm * 0.5, back * 0.55]]), H([[arm, back], [arm, D0 - 1]]), H([[w - arm, back], [w - arm, d - 1]]));
    for (let i = 0; i < seats; i++) { const x = arm + q * i, deep = chaise && i === seats - 1 ? d : D0; o.push(Q(rr(x + 1, back + 0.5, q - 2, deep - back - 2, [2, 2, 3, 3]))); }
    return o;
  },
  armchair(w, d) { const a = w * 0.17; return [O(rr(0, 0, w, d, [w * 0.3, w * 0.3, 4, 4])), S(quad([a * 0.4, d * 0.26], [w / 2, -d * 0.02], [w - a * 0.4, d * 0.26])), H([[a, d * 0.3], [a, d - 2]]), H([[w - a, d * 0.3], [w - a, d - 2]]), Q(rr(a + 1.5, d * 0.3, w - 2 * a - 3, d * 0.62, 3))]; },
  lounge(w, d) { return [O(rr(w * 0.12, d * 0.04, w * 0.76, d * 0.56, 8)), S(quad([w * 0.14, d * 0.14], [w / 2, -d * 0.04], [w * 0.86, d * 0.14])), Q(rr(w * 0.22, d * 0.16, w * 0.56, d * 0.38, 5)), O(rr(w * 0.2, d * 0.7, w * 0.6, d * 0.28, 5)), Q(rr(w * 0.24, d * 0.73, w * 0.52, d * 0.22, 4))]; },
  // the chair families of the Furniture tab, drawn in a square of 100 and stretched to the piece's own size
  seat(w, d, { kind = 'dining' } = {}) {
    const k = [w / 100, d / 100], N = (p) => p.map(([x, y]) => [x * k[0], y * k[1]]), P = (x, y) => [x * k[0], y * k[1]], r = (x, y, ww, hh, rad) => N(rr(x, y, ww, hh, rad)), c = (x, y, rad, n) => N(ell(x, y, rad, rad, 0, TAU, n)), a = (x, y, rad, a0, a1) => N(ell(x, y, rad, rad, a0, a1, 24)), q = (A, B, C2) => N(quad(A, B, C2)), d0 = (x, y, rad) => D(x * k[0], y * k[1], rad * Math.min(...k));
    const K = {
      dining: () => [O(r(8, 10, 84, 86, 10)), S(N([[6, 4], [94, 4]])), H(N([[22, 74], [78, 74]]))],
      windsor: () => [O(N(ell(50, 58, 44, 40, 0, TAU, 40))), S(a(50, 54, 50, Math.PI * 1.1, Math.PI * 1.9)), ...[1.22, 1.36, 1.5, 1.64, 1.78].map((t) => d0(50 + 40 * Math.cos(Math.PI * t), 56 + 40 * Math.sin(Math.PI * t), 3))],
      shell: () => [O([...q([4, 34], [4, 4], [50, 4]), ...q([50, 4], [96, 4], [96, 34]), P(90, 88), ...q([90, 88], [50, 104], [10, 88])]), S([...q([5, 40], [4, 6], [50, 6]), ...q([50, 6], [96, 6], [95, 40])]), H([...q([20, 44], [50, 30], [80, 44]), P(76, 80), ...q([76, 80], [50, 90], [24, 80])], true)],
      cafe: () => [O(c(50, 56, 40, 40)), S(a(50, 56, 47, Math.PI * 1.15, Math.PI * 1.85)), H(c(50, 56, 20, 24), true)],
      wishbone: () => [O([P(8, 26), P(92, 26), P(88, 86), ...q([88, 86], [50, 104], [12, 86])]), S([P(6, 66), ...q([6, 22], [50, -4], [94, 22]), P(94, 66)]), H(N([[24, 56], [76, 56]])), H(N([[24, 70], [76, 70]]))],
      club: () => [O(r(2, 2, 96, 96, 20)), S([...q([4, 22], [4, 4], [22, 4]), P(78, 4), ...q([78, 4], [96, 4], [96, 22])]), Q(r(20, 26, 60, 64, 8)), H(N([[20, 26], [20, 96]])), H(N([[80, 26], [80, 96]]))],
      wingback: () => [O(r(10, 18, 80, 80, 12)), S(N([[2, 44], [10, 6], [90, 6], [98, 44]])), Q(r(24, 30, 52, 58, 8))],
      slipper: () => [O(r(4, 6, 92, 90, 16)), S(q([4, 18], [50, -4], [96, 18])), Q(r(16, 24, 68, 64, 12))],
      barrel: () => [O(c(50, 52, 48, 48)), S(a(50, 52, 48, Math.PI * 0.85, Math.PI * 2.15)), Q(c(50, 58, 28, 32))],
      rocking: () => [O(r(14, 20, 72, 64, 10)), S(N([[10, 12], [90, 12]])), S(N([[6, 0], [6, 100]])), S(N([[94, 0], [94, 100]])), H(N([[24, 72], [76, 72]]))],
      task: () => { const o = []; for (let i = 0; i < 5; i++) { const t = Math.PI / 2 + (i * TAU) / 5, e = [50 + 46 * Math.cos(t), 54 + 46 * Math.sin(t)]; o.push(H(N([[50, 54], e])), d0(...e, 4)); } return [...o, O(r(22, 28, 56, 52, 12)), S(q([20, 22], [50, 6], [80, 22]))]; },
      stool: () => [O(c(50, 50, 46, 48)), H(c(50, 50, 30, 36)), Q(c(50, 50, 30, 36)), d0(50, 50, 5)],
      bar: () => [H(c(50, 50, 48, 40)), O(c(50, 50, 32, 36)), d0(50, 50, 11)],
      bench: () => { const o = [O(r(0, 8, 100, 84, 8))]; for (let x = 14; x < 96; x += 14) o.push(H(N([[x, 18], [x, 82]]))); return [...o, S(N([[0, 90], [100, 90]]))]; },
      pouf: () => [Q(c(50, 50, 48, 40)), O(c(50, 50, 48, 40)), d0(50, 50, 5)],
    };
    return (K[kind] || K.dining)();
  },

  // ---------- bath ----------
  toilet(w, d, { wall = false } = {}) { const t = wall ? 3 : 8, o = [O(rr(w * 0.08, 0, w * 0.84, t, 1.5)), S([[w * 0.08, 0.6], [w * 0.92, 0.6]]), O(ell(w / 2, t + (d - t) * 0.5, w * 0.42, (d - t) * 0.5, 0, TAU, 40)), H(ell(w / 2, t + (d - t) * 0.54, w * 0.26, (d - t) * 0.32, 0, TAU, 32))]; return o; },
  bidet(w, d) { return [O(ell(w / 2, d / 2, w / 2, d / 2, 0, TAU, 40)), H(ell(w / 2, d * 0.56, w * 0.3, d * 0.3)), D(w / 2, d * 0.6, 1), S([[w * 0.3, 0.8], [w * 0.7, 0.8]])]; },
  vanity(w, d, { basins = 1 } = {}) { const o = [O(rr(0, 0, w, d, 1)), S([[0, d - 0.6], [w, d - 0.6]])], k = w / basins; for (let i = 0; i < basins; i++) o.push(...basin(k * (i + 0.5), d * 0.52, Math.min(9, k * 0.32), Math.min(6.5, d * 0.3))); return o; },
  pedestal(w, d) { return [O(quad([0, 0], [w / 2, d * 1.45], [w, 0], 20)), S([[1, 0.6], [w - 1, 0.6]]), ...basin(w / 2, d * 0.42, w * 0.3, d * 0.26)]; },
  shower(w, d, { seat = false } = {}) { const o = [O(rr(0, 0, w, d, 1)), H(rr(2, 2, w - 4, d - 4, 1), true), ...ring(seat ? w * 0.42 : w / 2, d * 0.5, 4), D(seat ? w * 0.42 : w / 2, d * 0.5, 1), S([[0, d - 0.6], [w * (seat ? 0.6 : 0.66), d - 0.6]])], x = seat ? w * 0.42 : w / 2, y = d * 0.5, r = seat ? w - 17 : w - 2;
    for (const [u, v] of [[2, 2], [r, 2], [r, d - 2], [2, d - 2]]) { const l = Math.hypot(x - u, y - v) || 1; o.push({ ...H([[u, v], [x - ((x - u) / l) * 4.6, y - ((y - v) / l) * 4.6]]), k: 'q', lv: 0 }); }      // the floor falls to the drain from its four corners (owner, 2026-12-27)
    if (seat) o.push(Q(rr(w - 17, 2, 15, d - 4, 1))); return o; },
  tub(w, d, { free = false } = {}) { return free ? [O(ell(w / 2, d / 2, w / 2, d / 2, 0, TAU, 64)), H(ell(w / 2, d / 2, w / 2 - 3, d / 2 - 3, 0, TAU, 56)), D(w * 0.26, d / 2, 1.3), S(ell(w / 2, d / 2, w / 2 - 0.6, d / 2 - 0.6, Math.PI * 0.8, Math.PI * 1.2, 12))] : [O(rr(0, 0, w, d, 1.5)), H(rr(4, 3.5, w - 8, d - 7, Math.min(12, d / 2 - 4)), true), S([[0.6, 0], [0.6, d]]), D(9, d / 2, 1.3)]; },

  // ---------- kitchen ----------
  counter(w, d) { const o = [O(rr(0, 0, w, d)), S([[0, d - 0.6], [w, d - 0.6]])], n = Math.max(2, Math.round(w / 24)); for (let i = 1; i < n; i++) o.push(H([[(w * i) / n, d - 3], [(w * i) / n, d]])); o.push(H(rr(w * 0.08, 5, 26, d - 10, 2), true), D(w * 0.08 + 13, d / 2, 1)); if (w > 60) o.push(...ring(w * 0.7, d * 0.34, 3.4), ...ring(w * 0.84, d * 0.34, 3.4), ...ring(w * 0.7, d * 0.68, 3.4), ...ring(w * 0.84, d * 0.68, 3.4)); return o; },
  range(w, d) { const o = [O(rr(0, 0, w, d)), S([[0, d - 0.6], [w, d - 0.6]])]; for (const [u, v, r] of [[0.27, 0.32, 3.6], [0.73, 0.32, 2.8], [0.27, 0.68, 2.8], [0.73, 0.68, 3.6]]) o.push(...ring(w * u, d * v, r)); for (const u of [0.2, 0.4, 0.6, 0.8]) o.push(D(w * u, d - 2.4, 0.8)); return o; },
  fridge(w, d) { return [O(rr(0, 0, w, d - 2)), S([[0.5, d - 1], [w / 2 - 0.5, d - 1]]), S([[w / 2 + 0.5, d - 1], [w - 0.5, d - 1]]), H([[1.5, 3], [w - 1.5, d - 5]], false, true)]; },

  // ---------- living, planting, light ----------
  plant(w, d) { return [Q(blob(w / 2, d / 2, w / 2, d / 2, 7, 0.14, 5)), O(blob(w / 2, d / 2, w / 2, d / 2, 7, 0.14, 5), false), O(ell(w / 2, d / 2, w * 0.22), false), D(w / 2, d / 2, w * 0.05)]; },
  rug(w, d) { const o = [H(rr(0, 2, w, d - 4), true), H(rr(5, 7, w - 10, d - 14), true)]; for (let x = 2; x < w; x += 4) o.push(H([[x, 0], [x, 2]]), H([[x, d - 2], [x, d]])); return o; },
  lantern(w, d, { shape = 'round', hung = false } = {}) {
    const x = w / 2, y = d / 2, out = shape === 'round' ? ell(x, y, x, y, 0, TAU, 48) : shape === 'square' ? rr(0, 0, w, d, 0.5) : Array.from({ length: 8 }, (_, i) => [x + x * Math.cos(((i + 0.5) * TAU) / 8), y + y * Math.sin(((i + 0.5) * TAU) / 8)]);
    return [{ ...O(out), dash: hung }, H(shape === 'round' ? ell(x, y, x * 0.62, y * 0.62) : rr(w * 0.2, d * 0.2, w * 0.6, d * 0.6), true), Q(ell(x, y, x * 0.32, y * 0.32)), D(x, y, Math.min(w, d) * 0.07)];
  },

  // trees, seen from above: the crown is the soft fill and its edge, the trunk the dot. With vary, the seed comes from the placed piece's own id
  tree(w, d, { kind = 'broad', seed = 7, lobes = 15 } = {}) {
    const k = [w / 100, d / 100], N = (p) => p.map(([x, y]) => [x * k[0], y * k[1]]), g = dice(seed), c = 50, m = Math.min(...k), dot = (r) => D(c * k[0], c * k[1], Math.min(r * m, 3 + 0.9 * Math.sqrt(r * m))), crown = (p) => [Q(N(p)), O(N(p), false)];
    const T = {
      broad: () => [...crown(blob(c, c, 48, 48, lobes, 0.13, seed)), H(N(blob(c, c, 32, 32, Math.max(5, lobes - 5), 0.12, seed + 1)), true), ...Array.from({ length: 6 }, (_, i) => { const a = (i * TAU) / 6 + g() * 0.6; return H(N([[c, c], [c + 34 * Math.cos(a), c + 34 * Math.sin(a)]])); }), dot(4.5)],
      round: () => [...crown(blob(c, c, 48, 48, 9, 0.08, seed)), dot(4)],
      maple: () => { const p = Array.from({ length: 70 }, (_, i) => { const a = (i / 70) * TAU + g() * 0.01, r = 48 * (0.72 + 0.28 * Math.pow(Math.abs(Math.cos(a * 2.5)), 0.6)); return [c + r * Math.cos(a), c + r * Math.sin(a)]; }); return [...crown(p), ...[0, 1, 2, 3, 4].map((i) => { const a = (i / 5) * TAU; return H(N([[c, c], [c + 42 * Math.cos(a), c + 42 * Math.sin(a)]])); }), dot(4)]; },
      linden: () => [Q(N(ell(c, c, 48))), O(N(ell(c, c, 48)), false), ...[36, 24, 12].map((r) => H(N(ell(c, c, r)), true)), dot(3.5)],
      willow: () => [Q(N(ell(c, c, 48))), ...Array.from({ length: 28 }, (_, i) => { const a = (i / 28) * TAU + g() * 0.1, r0 = 10 + g() * 8; return H(N(quad([c + r0 * Math.cos(a), c + r0 * Math.sin(a)], [c + 34 * Math.cos(a + 0.12), c + 34 * Math.sin(a + 0.12)], [c + 47 * Math.cos(a), c + 47 * Math.sin(a) + 3], 8))); }), O(N(ell(c, c, 48)), false), dot(4)],
      multi: () => [[36, 38, 28], [64, 40, 26], [50, 66, 27]].flatMap(([x, y, r], i) => [Q(N(blob(x, y, r, r, 7, 0.1, seed + i))), (i ? H : (p) => O(p, false))(N(blob(x, y, r, r, 7, 0.1, seed + i)), true)]).concat([[45, 46], [55, 47], [50, 55]].map(([x, y]) => D(x * k[0], y * k[1], Math.min(3 * m, 4)))),
      acer: () => [...crown(blob(c, c, 47, 47, 11, 0.16, seed)), ...Array.from({ length: 7 }, (_, i) => { const a = (i * TAU) / 7 + g() * 0.5; return H(N(quad([c, c], [c + 18 * Math.cos(a + 0.3), c + 18 * Math.sin(a + 0.3)], [c + 38 * Math.cos(a), c + 38 * Math.sin(a)], 5))); }), ...[[47, 48], [54, 48], [50, 54]].map(([x, y]) => D(x * k[0], y * k[1], Math.min(2.4 * m, 3)))],
      conifer: () => { const n = 22, p = Array.from({ length: n * 2 }, (_, i) => { const a = (i / (n * 2)) * TAU, r = i % 2 ? 34 : 48 * (0.94 + g() * 0.06); return [c + r * Math.cos(a), c + r * Math.sin(a)]; }); return [...crown(p), ...Array.from({ length: n }, (_, i) => { const a = (i / n) * TAU; return H(N([[c, c], [c + 30 * Math.cos(a), c + 30 * Math.sin(a)]])); }), dot(3.5)]; },
      cypress: () => [Q(N(ell(c, c, 46))), O(N(ell(c, c, 46)), false), H(N(ell(c, c, 26)), true), dot(9)],
      palm: () => [...Array.from({ length: 9 }, (_, i) => { const a = (i / 9) * TAU + g() * 0.2; return [{ ...OL(N(quad([c, c], [c + 30 * Math.cos(a), c + 30 * Math.sin(a)], [c + 48 * Math.cos(a + 0.35), c + 48 * Math.sin(a + 0.35)]))), crown: 1 }, ...[0.45, 0.65, 0.82].map((t) => { const x = c + 48 * t * Math.cos(a + 0.2 * t), y = c + 48 * t * Math.sin(a + 0.2 * t); return H(N([[x, y], [x + 8 * Math.cos(a + 1.1), y + 8 * Math.sin(a + 1.1)]])); })]; }).flat(), Q(N(ell(c, c, 44))), dot(5)],
      olive: () => [...Array.from({ length: 14 }, () => { const a = g() * TAU, r = g() * 32; return Q(N(ell(c + r * Math.cos(a), c + r * Math.sin(a), 7 + g() * 7))); }), O(N(blob(c, c, 46, 46, 6, 0.22, seed)), false), S(N(quad([c - 4, c + 3], [c, c - 5], [c + 5, c - 3]))), dot(3)],
      flowering: () => [Q(N(blob(c, c, 46, 46, 8, 0.1, seed))), O(N(blob(c, c, 46, 46, 8, 0.1, seed)), false), ...Array.from({ length: 30 }, () => { const a = g() * TAU, r = Math.sqrt(g()) * 38; const x = (c + r * Math.cos(a)) * k[0], y = (c + r * Math.sin(a)) * k[1], q = (1.6 + g() * 2.4) * m; return g() < 0.35 ? D(x, y, Math.min(q, 3)) : H(ell(x, y, q, q, 0, TAU, 12), true); }), dot(3)],
      bare: () => { const o = []; const grow = (x, y, a, n, s) => { const x2 = x + s * Math.cos(a), y2 = y + s * Math.sin(a); o.push((n > 2 ? (p) => ({ ...OL(p), crown: 1 }) : H)(N([[x, y], [x2, y2]]))); if (n > 0) for (const t of [-0.45, 0.4]) grow(x2, y2, a + t + (g() - 0.5) * 0.3, n - 1, s * 0.68); }; for (let i = 0; i < 5; i++) grow(c, c, (i / 5) * TAU + g() * 0.4, 3, 17); return [...o, dot(4.5)]; },
      shrub: () => [...crown(blob(c, c, 46, 46, 7, 0.18, seed)), H(N(blob(c, c, 24, 24, 5, 0.2, seed + 3)), true)],
      hedge: () => [Q(N(rr(2, 4, 96, 92, 30))), O(N(rr(2, 4, 96, 92, 30)), false), H(N([[12, 50], [88, 50]]))],
      grass: () => [...Array.from({ length: 26 }, () => { const a = g() * TAU, l = 22 + g() * 26; return H(N(quad([c, c], [c + l * 0.6 * Math.cos(a + 0.3), c + l * 0.6 * Math.sin(a + 0.3)], [c + l * Math.cos(a), c + l * Math.sin(a)], 6))); }), Q(N(ell(c, c, 40))), dot(7)],
      agave: () => [...Array.from({ length: 12 }, (_, i) => { const a = (i / 12) * TAU, l = i % 2 ? 30 : 47; return (i % 2 ? H : (p) => OL(p))(N([[c + 6 * Math.cos(a + 0.5), c + 6 * Math.sin(a + 0.5)], [c + l * Math.cos(a), c + l * Math.sin(a)], [c + 6 * Math.cos(a - 0.5), c + 6 * Math.sin(a - 0.5)]])); }), Q(N(ell(c, c, 40))), dot(4)],
    };
    return (T[kind] || T.broad)();
  },

  // not a lift: a mark that says where one could go. Dashed all round, no door, and it says so
  liftMark(w, d, { kind = 'car' } = {}) {
    const o = [{ ...O(rr(0, 0, w, d)), dash: true }], k = Math.min(w, d) * 0.13, y = d * 0.36, arrows = (x) => [-1, 1].map((s) => { const u = x + s * k * 0.9; return O([[u - k * 0.6, y + s * k * 0.5], [u + k * 0.6, y + s * k * 0.5], [u, y - s * k * 0.6]], false); });
    if (kind === 'bank') for (let i = 0; i < 2; i++) o.push(H(rr((w / 2) * i + 4, 4, w / 2 - 8, d - 8), true, true), ...arrows((w / 2) * (i + 0.5))); else o.push(H(rr(4, 4, w - 8, d - 8), true, true), ...arrows(w / 2));
    o.push({ t: ['SCHEMATIC', 'SCHEM.', 'NTS'], at: [w / 2, d * 0.7], lv: 0, wide: w - 6 }); return o;
  },
};
export const MARKED = new Set(Object.keys(F));
// the trees and planting families grow from the placed piece's own id, so no two are alike
export const VARIES = new Set(['tree']);
export const seedOf = (id) => { let h = 7; for (const ch of String(id)) h = (h * 31 + ch.charCodeAt(0)) % 2147483647; return h || 7; };
F.good = (w, d, o) => goodMarks(o.id, w, d, o.h, o.look);
const MEMO = new Map();
// the marks of a piece at a size (inches), worked out once for each size and seed
export function markOf(art, w, d, seed = 0) {
  const [fam, opt0] = art, opt = seed && VARIES.has(fam) ? { ...(opt0 || {}), seed } : opt0 || {}, key = `${fam}|${JSON.stringify(opt)}|${w}|${d}`; let s = MEMO.get(key);
  if (!s) { s = (F[fam] || F.dresser)(w, d, opt); if (MEMO.size > 1500) MEMO.clear(); MEMO.set(key, s); }
  return s;
}
