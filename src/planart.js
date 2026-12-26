// planart.js: how the most used furniture is drawn in plan (2026-12-26). The owner: "it feels so robotic".
// marks.js draws a piece for the plan, the shelf and the 3D view in one go, out of straight boxes, which the 3D view needs. A plan is looked at, so the pieces
// one sees most are drawn here once more by curves: cushions that bulge, pillows that lie a little askew, a duvet with a fold, chairs that somebody pushed back.
// Same size, same marks (see marks.js), same place; only the hand is different. What is not here is drawn from marks.js. The 3D view does not read this file.
// Nothing is random from one look to the next: how a piece lies comes from its own id, so two beds differ and each stays as it is.
import { ell } from './marks.js';
const TAU = Math.PI * 2, O = (p, f = true) => ({ p, c: true, f, k: 'o', lv: 0 }), S = (p) => ({ p, c: false, k: 's', lv: 0 }), H = (p, c = false, dash) => ({ p, c, k: 'h', lv: 2, dash }), Q = (p) => ({ p, c: true, k: 'q', lv: 1 }), D = (x, y, r) => ({ p: ell(x, y, r, r, 0, TAU, 18), c: true, k: 'd', dot: [x, y, r], lv: 1 });
const dice = (seed) => { let s = Math.max(1, Math.floor(seed) % 2147483646); for (let i = 0; i < 3; i++) s = (s * 16807) % 2147483647; return () => (s = (s * 16807) % 2147483647) / 2147483647; };
const at = (P, x, y, a = 0) => { const c = Math.cos(a), s = Math.sin(a); return P.map(([u, v]) => [x + u * c - v * s, y + u * s + v * c]); };
// a smooth line through the points
function through(P, closed = false, k = 6) {
  const n = P.length, g = (i) => (closed ? P[(i + n) % n] : P[Math.max(0, Math.min(n - 1, i))]), out = [];
  for (let i = 0; i < (closed ? n : n - 1); i++) { const [a, b, c, d] = [g(i - 1), g(i), g(i + 1), g(i + 2)]; for (let j = 0; j < k; j++) { const t = j / k, t2 = t * t, t3 = t2 * t; out.push([0, 1].map((q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t2 + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t3))); } }
  if (!closed) out.push(P[n - 1]); return out;
}
const bend = (a, m, b, n) => Array.from({ length: n }, (_, i) => { const t = i / n, s = 1 - t; return [s * s * a[0] + 2 * s * t * m[0] + t * t * b[0], s * s * a[1] + 2 * s * t * m[1] + t * t * b[1]]; });
// a closed line with each corner rounded by its own radius, and its sides swollen by `puff`
const rounded = (P, R, puff = 0) => { const n = P.length, L = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, to = (a, b, r) => [a[0] + ((b[0] - a[0]) * r) / L(a, b), a[1] + ((b[1] - a[1]) * r) / L(a, b)], r = (i) => Math.min(Array.isArray(R) ? R[i] : R, L(P[i], P[(i + 1) % n]) * 0.48, L(P[i], P[(i + n - 1) % n]) * 0.48);
  return P.flatMap((p, i) => { const q = P[(i + 1) % n], o = P[(i + n - 1) % n], a = to(p, o, r(i)), b = to(p, q, r(i)), c = to(q, p, r((i + 1) % n)), l = L(p, q), m = [(b[0] + c[0]) / 2 + ((q[1] - p[1]) / l) * puff * 2, (b[1] + c[1]) / 2 - ((q[0] - p[0]) / l) * puff * 2]; return [...bend(a, p, b, 6), ...(puff ? bend(b, m, c, 8) : [b])]; }); };
// a box, about its own middle
const plump = (w, h, r, puff = 0) => { const a = w / 2, b = h / 2; return rounded([[-a, -b], [a, -b], [a, b], [-a, b]], r, puff); };
// a pillow: its corners stand out, its sides draw in
const pillow = (x, y, w, h, a = 0) => { const u = w / 2, v = h / 2, P = through([[-u, -v], [-u * 0.5, -v * 0.9], [0, -v * 0.93], [u * 0.5, -v * 0.9], [u, -v], [u * 0.95, 0], [u, v], [u * 0.5, v * 0.9], [0, v * 0.94], [-u * 0.5, v * 0.9], [-u, v], [-u * 0.95, 0]], true, 4), f = (sx, sy) => H(at(through([[sx * u * 0.9, sy * v * 0.86], [sx * u * 0.68, sy * v * 0.55], [sx * u * 0.55, sy * v * 0.42]]), x, y, a)); return [Q(at(P, x, y, a)), f(-1, 1), f(1, 1)]; };
const chair = (x, y, a, g, w = 17.5) => {      // seen from above: a seat wider at the front, a thin bent back
  const r = a + (g() - 0.5) * 0.13, X = x + (g() - 0.5) * 1.1, Y = y + (g() - 0.5) * 1.1, h = w / 2, seat = through([[-h * 0.84, -h * 0.86], [0, -h * 0.95], [h * 0.84, -h * 0.86], [h * 0.97, 0], [h, h * 0.78], [h * 0.8, h * 0.98], [0, h * 1.04], [-h * 0.8, h * 0.98], [-h, h * 0.78], [-h * 0.97, 0]], true, 4), back = through([[-h * 0.9, -h * 0.76], [-h * 0.52, -h * 1.02], [0, -h * 1.1], [h * 0.52, -h * 1.02], [h * 0.9, -h * 0.76]]);
  return [O(at(seat, X, Y, r)), S(at(back, X, Y, r))].map((q) => ({ ...q, ch: 1 }));
};
const task = (x, y, a, g) => { const r = a + (g() - 0.5) * 0.5, P = (p) => at(p, x, y, r), o = []; for (let i = 0; i < 5; i++) { const t = (i * TAU) / 5 + 0.3, e = [11.5 * Math.cos(t), 11.5 * Math.sin(t)]; o.push(H(P([[0, 0], e])), H(P(ell(e[0], e[1], 1.1, 1.1, 0, TAU, 10)), true)); } return [...o, O(P(plump(18, 17, 6, 0.5))), S(P(through([[-8.4, -6.4], [-5, -9.6], [0, -10.6], [5, -9.6], [8.4, -6.4]])))].map((q) => ({ ...q, ch: 1 })); };
const stool = (x, y, r = 6.6) => [{ ...O(ell(x, y, r, r, 0, TAU, 30)), ch: 2 }, { ...H(ell(x, y, r * 0.8, r * 0.8, 0, TAU, 26), true), ch: 2 }];
const vase = (x, y, r, g) => { const o = [], n = 7; for (let i = 0; i < n; i++) { const a = (i / n) * TAU + g() * 0.5, l = r * (0.8 + g() * 0.5), b = 0.32; o.push(H(at(through([[0, 0], [l * 0.45, -l * b * 0.5], [l, 0], [l * 0.45, l * b * 0.5], [0, 0]]), x, y, a))); } return [...o, Q(ell(x, y, r * 0.3, r * 0.3, 0, TAU, 14))]; };
const book = (x, y, w, h, a) => [Q(at([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]], x, y, a)), H(at([[-w / 2 + 0.9, -h / 2], [-w / 2 + 0.9, h / 2]], x, y, a))];
const box = (w, d, r = 1) => at(plump(w, d, r, 0), w / 2, d / 2);
const line = (a, b, sag = 0) => through([a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 + sag], b]);

const P = {
  bed(w, d, { pillows = 2, cushions = 0 } = {}, g) {
    const t = Math.min(d * 0.42, 34), o = [O(at(plump(w - 1.6, d - 2.6, 3, 0), w / 2, d / 2 + 0.6)), S([[0.4, 0.8], [w - 0.4, 0.8]])], pw = Math.min(27, (w - 5) / pillows - 1.5), gap = (w - pillows * pw) / (pillows + 1);
    for (let i = 0; i < pillows; i++) o.push(...pillow(gap + i * (pw + gap) + pw / 2, 11 + g() * 0.8, pw, 15.5, (g() - 0.5) * 0.09)); if (cushions || pillows > 1) for (let i = 0; i < (cushions || 1); i++) o.push(...pillow(w / 2 + (i - ((cushions || 1) - 1) / 2) * 15, 19.5, 14.5, 9.5, (g() - 0.5) * 0.22));
    // the duvet hangs a little over both sides; its top is turned down
    const e = 1 + g() * 0.6, duvet = through([[0.2, t + 1], [w * 0.25, t + e], [w * 0.55, t - e * 0.5], [w * 0.8, t + e * 0.6], [w - 0.2, t], [w, d * 0.62], [w - 0.2, d - 4], [w - 2.6, d - 0.6], [w * 0.7, d - 0.1], [w * 0.4, d - 0.7], [2.6, d - 0.4], [0.2, d - 4], [0, d * 0.62]], true, 5);
    o.push(O(duvet), H(through([[0.3, t + 8.4], [w * 0.3, t + 7.4], [w * 0.62, t + 9], [w - 0.3, t + 7.8]])));
    for (const [a, b, c, y] of [[0.14, 0.2, 0.17, 0.97], [0.47, 0.44, 0.49, 0.98], [0.8, 0.84, 0.79, 0.97]]) o.push(H(through([[w * a, d * y], [w * b, d * (y - 0.09)], [w * c, d * (y - 0.17 - g() * 0.06)]])));
    o.push(H(through([[w * 0.99, d * 0.7], [w * 0.88, d * 0.735], [w * 0.8, d * 0.72]]))); return o;
  },
  sofa(w, d, { seats = 3, chaise = 0 } = {}, g) {
    const arm = Math.min(6.5, w * 0.09), D0 = chaise ? 36 : d, back = Math.min(6, D0 * 0.17), q = (w - 2 * arm) / seats, x1 = w - arm - q, o = [];
    o.push(O(chaise ? rounded([[0, 0], [w, 0], [w, d], [x1 - 0.6, d], [x1 - 0.6, D0], [0, D0]], [4.5, 4.5, 4.5, 4.5, 1.5, 4.5]) : box(w, d, 4.5)));
    o.push(H(line([arm, 1.2], [w - arm, 1.2])), H(line([arm, back], [w - arm, back])), H(through([[arm, 1], [arm - 0.4, D0 * 0.5], [arm, D0 - 0.6]])), H(through([[w - arm, 1], [w - arm + 0.4, d * 0.5], [w - arm, d - 0.6]])));
    for (let i = 0; i < seats; i++) { const x = arm + q * (i + 0.5), deep = (chaise && i === seats - 1 ? d : D0) - back - 7.4; o.push(Q(at(plump(q - 0.7, deep, 3, 0.35), x, back + 6.6 + deep / 2)), Q(at(plump(q - 1, 8.4, 3.4, 0.5), x + (g() - 0.5) * 0.5, back + 3.8, (g() - 0.5) * 0.02))); }
    if (w > 58) { o.push(...pillow(arm + 8, back + 11, 15, 10.5, 0.5 + g() * 0.35)); if (g() > 0.35 || chaise) o.push(...pillow(w - arm - 8.5, back + 11, 15, 10.5, -0.45 - g() * 0.35)); } return o;
  },
  armchair(w, d, o_, g) { const a = Math.min(6, w * 0.18), b = d * 0.17; return [O(through([[w * 0.2, 0.6], [w / 2, 0], [w * 0.8, 0.6], [w - 0.8, d * 0.16], [w, d * 0.5], [w - 0.4, d * 0.9], [w - a * 0.55, d], [w - a, d * 0.94], [w / 2, d * 0.99], [a, d * 0.94], [a * 0.55, d], [0.4, d * 0.9], [0, d * 0.5], [0.8, d * 0.16]], true, 5)), H(through([[a, d * 0.95], [a * 0.95, d * 0.5], [w * 0.24, b * 1.1], [w / 2, b * 0.8], [w * 0.76, b * 1.1], [w - a * 0.95, d * 0.5], [w - a, d * 0.95]])), Q(at(plump(w - 2 * a - 1.4, d * 0.62, 4, 0.5), w / 2, d * 0.63)), ...pillow(w * 0.5 + (g() - 0.5) * 3, d * 0.3, w * 0.42, d * 0.24, (g() - 0.5) * 0.5)]; },
  lounge(w, d, o_, g) { return [O(at(plump(w * 0.84, d * 0.58, 8, 0.4), w / 2, d * 0.31)), H(through([[w * 0.16, d * 0.5], [w * 0.2, d * 0.14], [w / 2, d * 0.07], [w * 0.8, d * 0.14], [w * 0.84, d * 0.5]])), Q(at(plump(w * 0.58, d * 0.34, 5, 0.5), w / 2, d * 0.38)), ...pillow(w / 2, d * 0.17, w * 0.44, d * 0.13, (g() - 0.5) * 0.2), O(at(plump(w * 0.6, d * 0.26, 5, 0.4), w / 2 + 1, d * 0.84, (g() - 0.5) * 0.14)), H(at([[-w * 0.24, 0], [w * 0.24, 0]], w / 2 + 1, d * 0.84))]; },
  table(w, d, { round = false, seats = 4, ends = true, centre = 'bowl' } = {}, g) {
    const o = [], k = 6.6; if (round) for (let i = 0; i < seats; i++) { const a = (i * TAU) / seats + (seats % 2 ? -Math.PI / 2 : TAU / seats / 2); o.push(...chair(w / 2 + (w / 2 + k) * Math.cos(a), d / 2 + (d / 2 + k) * Math.sin(a), a + Math.PI / 2, g)); }
    else { const e = ends ? 2 : 0, n = (seats - e) / 2; for (let i = 0; i < n; i++) { const x = (w * (i + 0.5)) / n; o.push(...chair(x, -k, 0, g), ...chair(x, d + k, Math.PI, g)); } if (ends) o.push(...chair(-k, d / 2, -Math.PI / 2, g), ...chair(w + k, d / 2, Math.PI / 2, g)); }
    o.push(O(round ? ell(w / 2, d / 2, w / 2, d / 2, 0, TAU, 64) : box(w, d, 2.4))); if (!round) for (const t of [0.34, 0.67]) o.push(H(line([1.2, d * t], [w - 1.2, d * t], (g() - 0.5) * 0.5)));
    if (Math.min(w, d) > 30) { if (centre === 'runner') o.push(Q(at(plump(w * 0.17, 7.4, 3.6, 0.2), w * 0.44, d / 2, (g() - 0.5) * 0.1)), H(ell(w * 0.42, d / 2, 2, 2, 0, TAU, 16), true), H(ell(w * 0.46, d / 2 + 0.4, 1.8, 1.8, 0, TAU, 16), true)); o.push(...vase(centre === 'runner' ? w * 0.59 : w / 2, d / 2, 5.6, g)); } return o;
  },
  desk(w, d, { screens = 1 } = {}, g) {
    const o = [...task(w / 2 + (g() - 0.5) * 4, d + 8, Math.PI, g), O(box(w, d, 1.6))]; for (let i = 0; i < screens; i++) { const x = w / 2 + (i - (screens - 1) / 2) * 24; o.push(Q(at([[-10.5, -0.6], [10.5, -0.6], [10.5, 0.6], [-10.5, 0.6]], x, 5, (i - (screens - 1) / 2) * 0.22)), H(at(plump(7, 4, 1.5, 0), x, 6.6), true)); }
    o.push(H(at(plump(15, 4.8, 1, 0), w / 2, d * 0.62, (g() - 0.5) * 0.05), true), H(ell(w / 2 + 11, d * 0.63, 1.3, 2, 0, TAU, 16), true)); if (w > 40) o.push(...book(w * 0.14 + 1, d * 0.56, 8.5, 11, (g() - 0.3) * 0.4), H(ell(w * 0.89, d * 0.26, 3.2, 3.2, 0, TAU, 24), true), H(ell(w * 0.89, d * 0.26, 1.2, 1.2, 0, TAU, 14), true)); return o;
  },
  island(w, d, { n = 3 } = {}) { const o = []; for (let i = 0; i < n; i++) o.push(...stool((w * (i + 0.5)) / n, d + 5.6)); return [...o, O(box(w, d, 1)), Q(at(plump(20, d * 0.42, 1.8, 0), w * 0.5, d * 0.36)), H(ell(w * 0.5, d * 0.36, 1, 1, 0, TAU, 12), true), H(through([[w * 0.5, 2], [w * 0.5, d * 0.22]]))]; },
  stools(w, d, { n = 3 } = {}) { const o = []; for (let i = 0; i < n; i++) o.push(...stool((w * (i + 0.5)) / n, d + 9)); return [...o, O(box(w, d, 1))]; },
  coffee(w, d, { round = false } = {}, g) { return [O(round ? ell(w / 2, d / 2, w / 2, d / 2, 0, TAU, 56) : box(w, d, 3)), ...book(w * 0.3, d * 0.52, Math.min(11, w * 0.3), Math.min(8, d * 0.4), 0.18 + g() * 0.3), ...vase(w * 0.7, d * 0.46, Math.min(5, d * 0.24), g)]; },
  side(w, d, o_, g) { return [O(ell(w / 2, d / 2, w / 2, d / 2, 0, TAU, 40)), ...vase(w * 0.48, d * 0.48, w * 0.24, g)]; },
  nightstand(w, d, o_, g) { const r = Math.min(w, d) * 0.27; return [O(box(w, d, 1.2)), H([[1, d - 1], [w - 1, d - 1]]), H(ell(w * 0.44, d * 0.4, r), true), H(ell(w * 0.44, d * 0.4, r * 0.55, r * 0.55, 0, TAU, 18), true), ...(w > 15 ? book(w * 0.72, d * 0.7, 5.5, 4, -0.2 - g() * 0.3) : [])]; },
  dresser(w, d, { drawers = 3 } = {}, g) { const o = [O(box(w, d, 0.8)), H([[0.6, d - 1], [w - 0.6, d - 1]])]; for (let i = 1; i < drawers; i++) o.push(H([[(w * i) / drawers, d - 1], [(w * i) / drawers, d]])); return [...o, ...vase(w * 0.16, d * 0.46, Math.min(6, d * 0.3), g), ...(w > 40 ? book(w * 0.72, d * 0.5, 10, 7, -0.15 + g() * 0.3) : [])]; },
  toilet(w, d, { wall = false } = {}) { const t = wall ? 2.5 : 7.4, m = w / 2, L = d - t, egg = (k, y0) => Array.from({ length: 40 }, (_, i) => { const a = (i / 40) * TAU; return [m + w * 0.42 * k * Math.sin(a) * (1 + 0.1 * Math.cos(a)), y0 + (L * k * (1 - Math.cos(a))) / 2]; }); return [O(at(plump(w * 0.9, t, 1.6, 0.2), m, t / 2)), O(egg(1, t)), H(egg(0.7, t + L * 0.17), true), H(ell(m, t * 0.45, 0.9, 0.9, 0, TAU, 12), true)]; },
  vanity(w, d, { basins = 1 } = {}) { const o = [O(box(w, d, 0.8))], k = w / basins; for (let i = 0; i < basins; i++) { const x = k * (i + 0.5), r = Math.min(9.5, k * 0.34); o.push(Q(at(plump(r * 2, Math.min(13, d * 0.58), 4, 0.4), x, d * 0.56)), H(ell(x, d * 0.56, 0.8, 0.8, 0, TAU, 12), true), H([[x, d * 0.12], [x, d * 0.36]]), H(ell(x, d * 0.12, 0.9, 0.9, 0, TAU, 12), true)); } return o; },
  plant(w, d, o_, g) { const o = [], n = 11, r = Math.min(w, d) / 2; for (let i = 0; i < n; i++) { const a = (i / n) * TAU + (g() - 0.5) * 0.35, l = r * (0.78 + g() * 0.22), b = 0.17 + g() * 0.06; o.push(O(at(through([[l * 0.12, 0], [l * 0.5, -l * b], [l * 0.99, 0], [l * 0.5, l * b], [l * 0.12, 0]]), w / 2, d / 2, a)), H(at([[l * 0.12, 0], [l * 0.86, 0]], w / 2, d / 2, a))); } return [...o, O(ell(w / 2, d / 2, r * 0.16, r * 0.16, 0, TAU, 14))]; },
};
const MEMO = new Map();
/** The plan drawing of a piece, when it has one of its own here; otherwise null. seed: from the piece's id. */
export function planArt(art, w, d, seed = 0) {
  const f = P[art[0]]; if (!f) return null; const key = `${JSON.stringify(art)}|${w}|${d}|${seed}`; let m = MEMO.get(key); if (!m) { m = f(w, d, art[1] || {}, dice((seed || 5) % 99991 + 3)); if (MEMO.size > 1200) MEMO.clear(); MEMO.set(key, m); } return m;
}
