// Plan symbols for catalogue pieces (2026-12-20). Every one is drawn here from its own width and depth: no pictures, nothing copied.
// A symbol is a list of lines in the piece's own frame, in inches: u runs along the width, v from the back (0) to the front (depth).
//   { p: [[u, v], ...], c: closed, f: filled with paper, lv: 0 outline | 1 parts | 2 fine detail, dash }   or   { t: text, at, lv }
// The plan and the catalogue's cards both draw this list through render.js, so a card cannot look different from what it places.
import { markOf } from './marks.js';
const TAU = Math.PI * 2;
const ell = (x, y, rx, ry = rx, a0 = 0, a1 = TAU, n = 32) => { const k = Math.max(3, Math.ceil(n * Math.abs(a1 - a0) / TAU)), full = Math.abs(a1 - a0) >= TAU - 1e-9; return Array.from({ length: full ? k : k + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / k; return [x + rx * Math.cos(a), y + ry * Math.sin(a)]; }); };
// a rectangle with rounded corners; r: one radius, or four (back left, back right, front right, front left)
function rr(x, y, w, h, r = 0) {
  const q = (Array.isArray(r) ? r : [r, r, r, r]).map((a) => Math.max(0, Math.min(a, w / 2, h / 2))), out = [];
  [[x + q[0], y + q[0], Math.PI], [x + w - q[1], y + q[1], -Math.PI / 2], [x + w - q[2], y + h - q[2], 0], [x + q[3], y + h - q[3], Math.PI / 2]].forEach(([cx, cy, a], i) => (q[i] > 0.01 ? out.push(...ell(cx, cy, q[i], q[i], a, a + Math.PI / 2, 24)) : out.push([cx, cy])));
  return out;
}
// a smooth line through points
function through(P, closed = false, k = 5) {
  const n = P.length, at = (i) => (closed ? P[(i + n) % n] : P[Math.max(0, Math.min(n - 1, i))]), out = [];
  for (let i = 0; i < (closed ? n : n - 1); i++) { const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)]; for (let j = 0; j < k; j++) { const t = j / k, f = (m) => 0.5 * (2 * b[m] + (c[m] - a[m]) * t + (2 * a[m] - 5 * b[m] + 4 * c[m] - d[m]) * t * t + (3 * b[m] - a[m] - 3 * c[m] + d[m]) * t * t * t); out.push([f(0), f(1)]); } }
  if (!closed) out.push(P[n - 1]);
  return out;
}
const solid = (p, lv = 0) => ({ p, c: true, f: true, lv }), loop = (p, lv = 1, dash) => ({ p, c: true, lv, dash }), line = (p, lv = 1, dash) => ({ p, lv, dash });
const spin = (pts, x, y, a) => { const c = Math.cos(a), s = Math.sin(a); return pts.map(([u, v]) => [x + u * c - v * s, y + u * s + v * c]); };
const dice = (seed) => { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; };

// ---------- parts ----------
const pillow = (x, y, w, h) => [solid(through([[x + 1.5, y + 1], [x + w / 2, y + 0.3], [x + w - 1.5, y + 1], [x + w - 0.5, y + h / 2], [x + w - 1.2, y + h - 1], [x + w / 2, y + h - 0.2], [x + 1.2, y + h - 1], [x + 0.5, y + h / 2]], true, 4), 1), line(through([[x + w * 0.22, y + h * 0.62], [x + w * 0.5, y + h * 0.5], [x + w * 0.78, y + h * 0.62]]), 2)];
// a chair with its seat's middle at x, y, pushed up to something on the side it faces (a = 0: faces the front)
const chair = (x, y, a = 0, w = 18) => [solid(spin(rr(-w / 2, -w / 2, w, w, [w * 0.28, w * 0.28, w * 0.14, w * 0.14]), x, y, a), 0), line(spin(ell(0, 0, w * 0.4, w * 0.36, Math.PI * 1.08, Math.PI * 1.92), x, y, a), 1)];
function taskChair(x, y, a = 0) {
  const at = (p) => spin(p, x, y, a), arm = (s) => solid(at(rr(s * 11 - 1.5, -5, 3, 11, 1.5)), 1);
  return [...[0, 1, 2, 3, 4].map((i) => { const t = a + Math.PI / 2 + (i * TAU) / 5; return line([[x, y], [x + 13 * Math.cos(t), y + 13 * Math.sin(t)]], 1); }), solid(at(rr(-9.5, -9, 19, 19, 5)), 0), arm(-1), arm(1), solid(at(through([[-9, -8], [0, -12.5], [9, -8], [8, -5.8], [0, -9.6], [-8, -5.8]], true, 4)), 0)];
}
const setting = (x, y, a) => { const at = (p) => spin(p, x, y, a); return [loop(ell(x, y, 5), 1), loop(ell(x, y, 3.3), 2), line(at([[-6.6, -3.5], [-6.6, 3.5]]), 2), line(at([[6.6, -3.5], [6.6, 3.5]]), 2), loop(at(ell(6.4, -6, 1.3, 1.3, 0, TAU, 12)), 2)]; };
const monitor = (x, y, w = 22) => [solid(rr(x - w / 2, y, w, 2, 0.8), 1), line([[x - 4, y + 3.4], [x + 4, y + 3.4]], 2)];
const keys = (x, y) => [loop(rr(x - 8, y, 16, 5, 1), 2), line([[x - 7, y + 2.5], [x + 7, y + 2.5]], 2), loop(ell(x + 12, y + 2.6, 1.4, 2.1, 0, TAU, 14), 2)];
const basin = (x, y, rx, ry) => [loop(ell(x, y, rx, ry), 1), loop(ell(x, y + ry * 0.08, rx * 0.84, ry * 0.8), 2), loop(ell(x, y, 0.9, 0.9, 0, TAU, 10), 2), loop(rr(x - 0.8, y - ry - 1.6, 1.6, 4.6, 0.7), 1), loop(ell(x - 4, y - ry - 0.2, 0.9, 0.9, 0, TAU, 10), 2), loop(ell(x + 4, y - ry - 0.2, 0.9, 0.9, 0, TAU, 10), 2)];
const drain = (x, y, r = 1.6) => [loop(ell(x, y, r, r, 0, TAU, 14), 1), line([[x - r, y], [x + r, y]], 2), line([[x, y - r], [x, y + r]], 2)];

// ---------- families ----------
// seating, low tables, kitchens, planting and rugs (2026-12-21): the pieces drawn for the Studio
const burner = (x, y, r) => [loop(ell(x, y, r), 1), loop(ell(x, y, r * 0.55, r * 0.55, 0, TAU, 18), 2), line([[x - r * 1.25, y], [x - r * 0.75, y]], 2), line([[x + r * 0.75, y], [x + r * 1.25, y]], 2), line([[x, y - r * 1.25], [x, y - r * 0.75]], 2), line([[x, y + r * 0.75], [x, y + r * 1.25]], 2)];
const bowl = (x, y, w, h) => [loop(rr(x, y, w, h, 2.4), 1), loop(rr(x + 1.2, y + 1.2, w - 2.4, h - 2.4, 1.8), 2), loop(ell(x + w / 2, y + h / 2, 1.2, 1.2, 0, TAU, 12), 2)];
const cushion = (x, y, w, h, a = 0) => { const q = [[-w / 2, -h / 2 + 1], [0, -h / 2 + 0.2], [w / 2, -h / 2 + 1], [w / 2 - 0.6, 0], [w / 2, h / 2 - 1], [0, h / 2 - 0.2], [-w / 2, h / 2 - 1], [-w / 2 + 0.6, 0]]; return solid(spin(q, x, y, a), 2); };
const FAMILY = {
  // chaise: the last seat runs on to the full depth, and the rest of the sofa is seat deep (inches)
  sofa(w, d, { seats = 3, chaise = 0 } = {}) {
    const arm = Math.min(7, w * 0.1), D = chaise ? 36 : d, back = Math.min(9, D * 0.27), q = (w - 2 * arm) / seats, o = [];
    if (chaise) { const x = w - arm - q - 1; o.push(solid([[4, 0], [w - 4, 0], [w - 1.2, 1.2], [w, 4], [w, d - 4], [w - 1.2, d - 1.2], [w - 4, d], [x + 4, d], [x + 1.2, d - 1.2], [x, d - 4], [x, D], [3, D], [0.9, D - 0.9], [0, D - 3], [0, 4], [1.2, 1.2]])); } else o.push(solid(rr(0, 0, w, d, [5, 5, 4, 4])));
    o.push(line([[arm, back], [arm, D - 0.6]], 1), line([[w - arm, back], [w - arm, d - 0.6]], 1));
    for (let i = 0; i < seats; i++) { const x = arm + q * i, deep = chaise && i === seats - 1 ? d : D; o.push(solid(rr(x + 0.5, back - 1, q - 1, deep - back + 0.2, [1.5, 1.5, 3, 3]), 1), solid(rr(x + 0.8, 2, q - 1.6, back - 1.2, 2.8), 1), line([[x + 4, back - 3.2], [x + q - 4, back - 3.2]], 2)); }
    o.push(cushion(arm + 6, back + 4.5, 13, 11, -0.35), cushion(w - arm - 6, back + 4.5, 13, 11, 0.3)); return o;
  },
  armchair(w, d) { const a = w * 0.17; return [solid(rr(0, 0, w, d, [w * 0.3, w * 0.3, 4, 4])), solid(rr(a, d * 0.24, w - 2 * a, d * 0.74, [3, 3, 4, 4]), 1), line(ell(w / 2, d * 0.34, w * 0.36, d * 0.22, Math.PI * 1.06, Math.PI * 1.94), 1), line([[a + 3, d * 0.82], [w - a - 3, d * 0.82]], 2)]; },
  lounge(w, d) { const c = w / 2; return [solid(rr(w * 0.2, d * 0.72, w * 0.6, d * 0.27, 4)), line([[w * 0.26, d * 0.855], [w * 0.74, d * 0.855]], 2), solid(rr(w * 0.02, d * 0.2, 4.6, d * 0.3, 2)), solid(rr(w * 0.98 - 4.6, d * 0.2, 4.6, d * 0.3, 2)), solid(rr(w * 0.12, d * 0.16, w * 0.76, d * 0.46, [6, 6, 7, 7])), solid(rr(w * 0.14, d * 0.02, w * 0.72, d * 0.21, [8, 8, 4, 4]), 1), line([[w * 0.2, d * 0.135], [w * 0.8, d * 0.135]], 2), line([[w * 0.2, d * 0.39], [w * 0.8, d * 0.39]], 2), loop(ell(c, d * 0.5, 0.7, 0.7, 0, TAU, 8), 2)]; },
  coffee(w, d, { round = false } = {}) { if (round) return [solid(ell(w / 2, d / 2, w / 2, d / 2, 0, TAU, 56)), loop(ell(w / 2, d / 2, w / 2 - 1.6, d / 2 - 1.6, 0, TAU, 52), 2), loop(spin(rr(-5, -3.6, 10, 7.2, 0.4), w * 0.4, d * 0.42, 0.4), 1), loop(ell(w * 0.66, d * 0.62, 3.4), 1), loop(ell(w * 0.66, d * 0.62, 1.5, 1.5, 0, TAU, 12), 2)]; return [solid(rr(0, 0, w, d, 2)), loop(rr(1.6, 1.6, w - 3.2, d - 3.2, 1.2), 2), loop(spin(rr(-6, -4, 12, 8, 0.4), w * 0.28, d * 0.5, 0.08), 1), loop(spin(rr(-4.6, -3, 9.2, 6, 0.4), w * 0.28, d * 0.48, -0.18), 2), loop(ell(w * 0.72, d * 0.5, 4.4), 1), loop(ell(w * 0.72, d * 0.5, 2, 2, 0, TAU, 12), 2)]; },
  side(w, d) { return [solid(ell(w / 2, d / 2, w / 2, d / 2, 0, TAU, 40)), loop(ell(w / 2, d / 2, w / 2 - 1.2, d / 2 - 1.2, 0, TAU, 36), 2), loop(ell(w * 0.42, d * 0.44, w * 0.2), 1), loop(ell(w * 0.42, d * 0.44, w * 0.08, w * 0.08, 0, TAU, 12), 2)]; },
  counter(w, d) { const o = [solid(rr(0, 0, w, d)), line([[0, 1.2], [w, 1.2]], 2), line([[0, d - 1.4], [w, d - 1.4]], 1)], n = Math.max(2, Math.round(w / 24)); for (let i = 1; i < n; i++) o.push(line([[(w * i) / n, d - 1.4], [(w * i) / n, d]], 1)); const x = w * 0.08; o.push(...bowl(x, 5, 14, d - 9.5), ...bowl(x + 15.4, 5, 11, d - 9.5), loop(rr(x + 13.6, 2, 2, 7.5, 0.9), 1)); for (let i = 0; i < 5; i++) o.push(line([[x + 29.4 + i * 1.9, 6], [x + 29.4 + i * 1.9, d - 5.5]], 2)); const h = w * 0.64; o.push(loop(rr(h, 2.6, 29, d - 5.4, 0.8), 1), ...burner(h + 7.6, 7.2, 3.4), ...burner(h + 21.4, 7.2, 2.7), ...burner(h + 7.6, d - 8.6, 2.7), ...burner(h + 21.4, d - 8.6, 3.4)); return o; },
  range(w, d) { return [solid(rr(0, 0, w, d)), line([[0, 2.2], [w, 2.2]], 1), line([[0, d - 2.2], [w, d - 2.2]], 1), line([[w * 0.14, d - 0.4], [w * 0.86, d - 0.4]], 1), ...burner(w * 0.27, d * 0.32, 3.6), ...burner(w * 0.73, d * 0.32, 2.8), ...burner(w * 0.27, d * 0.68, 2.8), ...burner(w * 0.73, d * 0.68, 3.6), ...[0.2, 0.4, 0.6, 0.8].map((k) => loop(ell(w * k, d - 1.3, 0.55, 0.55, 0, TAU, 8), 2))]; },
  island(w, d, { n = 3 } = {}) { const o = []; for (let i = 0; i < n; i++) { const x = (w * (i + 0.5)) / n; o.push(solid(ell(x, d + 5, 8)), loop(ell(x, d + 5, 6.2), 2)); } o.push(solid(rr(0, 0, w, d, 1.2)), line([[0, d * 0.7], [w, d * 0.7]], 1, true), ...bowl(w * 0.5 - 9, d * 0.14, 18, d * 0.42), loop(rr(w * 0.5 - 0.9, 1.4, 1.8, 7, 0.8), 1), loop(spin(rr(-7, -4.6, 14, 9.2, 0.8), w * 0.2, d * 0.36, 0.06), 2), loop(ell(w * 0.82, d * 0.36, 5), 1), loop(ell(w * 0.82, d * 0.36, 3.2), 2)); return o; },
  fridge(w, d) { return [solid(rr(0, 0, w, d - 3)), solid(rr(0.4, d - 3, w / 2 - 0.6, 3, 0.8), 1), solid(rr(w / 2 + 0.2, d - 3, w / 2 - 0.6, 3, 0.8), 1), line([[0, 2], [w, 2]], 2), line([[w / 2 - 2, d + 0.9], [w / 2 - 2, d]], 1), line([[w / 2 + 2, d + 0.9], [w / 2 + 2, d]], 1), line([[1.5, 3.5], [w - 1.5, d - 4.5]], 2, true), line([[w - 1.5, 3.5], [1.5, d - 4.5]], 2, true)]; },
  plant(w, d) { const x = w / 2, y = d / 2, o = [solid(ell(x, y, w * 0.3, d * 0.3))]; for (let ring = 0; ring < 2; ring++) for (let i = 0; i < 9 - ring * 2; i++) { const a = (i * TAU) / (9 - ring * 2) + ring * 0.4, R = (w / 2) * (ring ? 0.62 : 1), at = (t, s) => [x + R * t * Math.cos(a + s), y + R * t * Math.sin(a + s)]; o.push(solid([at(0.08, 0), at(0.34, -0.3), at(0.66, -0.24), at(1, 0.05), at(0.7, 0.28), at(0.36, 0.3)], ring), line([at(0.1, 0), at(0.86, 0.04)], 2)); } return o; },
  rug(w, d) { const o = [loop(rr(0, 2, w, d - 4), 0), loop(rr(4, 6, w - 8, d - 12), 1), loop(rr(6, 8, w - 12, d - 16), 2)]; for (let x = 1.5; x < w; x += 3) o.push(line([[x, 2], [x, 0]], 2), line([[x, d - 2], [x, d]], 2)); return o; },

  // a made bed: headboard, pillows, the duvet turned down, a throw over the foot
  bed(w, d, { pillows = 2, cushions = 0, throwOver = true, fold = 'flat' } = {}) {
    const hb = 3, pw = Math.min(28, (w - 4) / pillows - 1.5), gap = (w - pillows * pw) / (pillows + 1), top = hb + 17, o = [solid(rr(0, 0, w, d, [1, 1, 4, 4])), line([[0, hb], [w, hb]], 1)];
    for (let i = 0; i < pillows; i++) o.push(...pillow(gap + i * (pw + gap), hb + 1.5, pw, 14));
    if (fold === 'corner') o.push(line([[0, top + 3], [w * 0.56, top + 3], [w, top + w * 0.44 + 3]], 1), line([[w * 0.56, top + 3], [w * 0.6, top + w * 0.36], [w, top + w * 0.44 + 3]], 1));
    else o.push(solid([[0, top], [w, top], [w, top + 8], [0, top + 8]], 1), line([[0, top + 6.6], [w, top + 6.6]], 2));
    for (let i = 0; i < cushions; i++) o.push(...pillow(w / 2 + (i - cushions / 2) * 15 + 0.5, hb + 11.5, 14, 9));
    const q = throwOver ? d - 22 : d - 5;
    if (q - top > 20) for (const f of fold === 'corner' ? [0.16, 0.34, 0.5] : [0.2, 0.42, 0.66, 0.85]) o.push(line(through([[w * f, top + (fold === 'corner' ? 9 : 14)], [w * f + 1.4, (top + q) / 2 + 4], [w * f - 0.8, q - 3]]), 2));
    if (throwOver) { o.push(solid([[0, d - 20], [w, d - 20], [w, d - 8], [0, d - 8]], 1)); for (let x = 3; x < w - 1; x += 3.5) o.push(line([[x, d - 8], [x, d - 6.2]], 2)); o.push(line([[0, d - 17.5], [w, d - 17.5]], 2), line([[0, d - 10.5], [w, d - 10.5]], 2)); }
    return o;
  },
  bunk(w, d) { const o = FAMILY.bed(w, d, { pillows: 1, throwOver: false }); o.push(loop(rr(1.8, 1.8, w - 3.6, d - 3.6, 1), 1)); for (let y = d - 24; y < d - 4; y += 4.5) o.push(line([[w - 7, y], [w, y]], 1)); o.push(line([[w - 7, d - 26], [w - 7, d - 2]], 1)); return o; },
  crib(w, d) { const o = [solid(rr(0, 0, w, d, 1.5)), loop(rr(2, 2, w - 4, d - 4, 2), 1)]; for (let y = 5; y < d - 3; y += 3.4) o.push(line([[0, y], [2, y]], 2), line([[w - 2, y], [w, y]], 2)); o.push(...pillow(w / 2 - 8, 4, 16, 9), line(through([[2, d * 0.42], [w / 2, d * 0.45], [w - 2, d * 0.42]]), 1)); return o; },
  nightstand(w, d) { const r = Math.min(w, d) * 0.3; return [solid(rr(0, 0, w, d, 1)), loop(ell(w / 2, d * 0.46, r), 1), loop(ell(w / 2, d * 0.46, r * 0.42), 2), line([[1.5, d - 1.6], [w - 1.5, d - 1.6]], 2), loop(ell(w - 3.2, d - 4.4, 1.4, 1.4, 0, TAU, 12), 2)]; },
  bench(w, d) { const o = [solid(rr(0, 0, w, d, 3)), loop(rr(1.4, 1.4, w - 2.8, d - 2.8, 2.2), 2)]; for (let i = 1; i < 6; i++) for (const v of [d / 3, (2 * d) / 3]) o.push(loop(ell((w * i) / 6, v, 0.6, 0.6, 0, TAU, 8), 2)); return o; },

  // a daybed stands with its long side to the wall: a frame on three sides, the mattress, bolsters along the back and one pillow at the end
  daybed(w, d) {
    const t = 3, o = [solid(rr(0, 0, w, d, [2.5, 2.5, 1, 1])), solid(rr(t, t, w - 2 * t, d - t - 0.8, [1, 1, 3, 3]), 1), loop(rr(t + 1.4, t + 10.5, w - 2 * t - 2.8, d - t - 13, 2), 2)], n = Math.max(2, Math.round((w - 2 * t) / 27)), q = (w - 2 * t) / n;
    for (let i = 0; i < n; i++) o.push(solid(rr(t + q * i + 0.7, t + 0.6, q - 1.4, 8.4, 3.4), 1), line([[t + q * i + 4, t + 4.8], [t + q * (i + 1) - 4, t + 4.8]], 2));
    o.push(...pillow(t + 1.6, t + 11.5, 13, Math.min(22, d - 18)), line(through([[w * 0.62, t + 11], [w * 0.64, d * 0.66], [w * 0.61, d - 1.6]]), 1), line(through([[w * 0.68, t + 11], [w * 0.7, d * 0.66], [w * 0.67, d - 1.6]]), 2));
    return o;
  },
  // a chest seen from above: its top, the drawer fronts and pulls standing proud of it, and what stands on it
  dresser(w, d, { drawers = 3 } = {}) {
    const o = [solid(rr(0, 0, w, d, 0.6)), line([[0, d - 1.6], [w, d - 1.6]], 1)], q = w / drawers;
    for (let i = 0; i < drawers; i++) { if (i) o.push(line([[q * i, d - 1.6], [q * i, d]], 1)); o.push(solid(rr(q * (i + 0.5) - 3, d - 0.2, 6, 1.1, 0.5), 1)); }
    const x = w * 0.16, y = d * 0.44, r = Math.min(5, d * 0.24); o.push(loop(ell(x, y, r), 1), loop(ell(x, y, r * 0.4), 2), loop(rr(w * 0.36, 1.4, w * 0.4, 1.5, 0.4), 1), loop(rr(w * 0.82, d * 0.3, w * 0.11, d * 0.34, 0.5), 2), line([[w * 0.82, d * 0.36], [w * 0.93, d * 0.36]], 2));
    return o;
  },
  // an open hotel closet: hanging on one side with the rail and hangers, shelves and a safe on the other, no doors
  closet(w, d) {
    const t = 0.9, m = w * 0.62, y = d * 0.5, r = dice(5), o = [solid([[0, 0], [w, 0], [w, d], [w - t, d], [w - t, t], [t, t], [t, d], [0, d]]), line([[t, d], [w - t, d]], 1, true), line([[m, t], [m, d]], 1), line([[m + t, t], [m + t, d]], 1), line([[t, y - 0.5], [m, y - 0.5]], 1), line([[t, y + 0.5], [m, y + 0.5]], 1)];
    for (let x = 4; x < m - 3; x += 3.3) { const a = (r() - 0.5) * 0.34, k = d * 0.36, s = (v) => [x + Math.sin(a) * v, y + v]; o.push(line([s(-k), s(k)], 1), line([s(-k), [x + 0.9, y], s(k)], 2)); }
    o.push(loop(rr(m + 2.6, 2.6, w - m - 5.2, d * 0.36, 0.5), 1), loop(ell(w - 6.4, 2.6 + d * 0.18, 1.5, 1.5, 0, TAU, 14), 2), line([[m + t, d * 0.52], [w - t, d * 0.52]], 1), loop(rr(m + 3.4, d * 0.6, w - m - 7, d * 0.28, 1.2), 2), line([[m + 3.4, d * 0.74], [w - 3.6, d * 0.74]], 2));
    return o;
  },
  // a wardrobe with sliding doors: one leaf runs in front of the other, so nothing swings into the room
  slider(w, d) {
    const o = [solid(rr(0, 0, w, d)), loop([[1, 1], [w - 1, 1], [w - 1, d - 4.4], [1, d - 4.4]], 1), line([[1, d * 0.42], [w - 1, d * 0.42]], 1)];
    for (let x = 4.5; x < w - 3; x += 4.2) o.push(line([[x, d * 0.42 - 6.5], [x + 0.8, d * 0.42 + 6.5]], 2));
    o.push(solid(rr(0.8, d - 3.8, w * 0.53, 1.5), 1), solid(rr(w * 0.47, d - 1.9, w * 0.53 - 0.8, 1.5), 1), line([[w * 0.2, d + 2.4], [w * 0.34, d + 2.4], [w * 0.315, d + 1.2]], 2), line([[w * 0.8, d + 2.4], [w * 0.66, d + 2.4], [w * 0.685, d + 1.2]], 2));
    return o;
  },
  // a folding luggage rack: crossed legs under straps
  luggage(w, d) { const o = [solid(rr(0, 0, w, d, 1)), loop(rr(1.6, 1.6, w - 3.2, d - 3.2, 0.6), 1), line([[1.6, 1.6], [w - 1.6, d - 1.6]], 2, true), line([[w - 1.6, 1.6], [1.6, d - 1.6]], 2, true)]; for (let i = 0; i < 4; i++) { const x = w * (0.14 + 0.24 * i); o.push(solid([[x - 1.3, 0.5], [x + 1.3, 0.5], [x + 1.3, d - 0.5], [x - 1.3, d - 0.5]], 1)); } return o; },
  // a drafting table: the tilted board with its parallel rule, a sheet taped at the corners, a set square, a round stool in front
  drafting(w, d) {
    const x = w * 0.14, y = d * 0.16, a = w * 0.6, b = d * 0.6, o = [solid(ell(w / 2, d + 9, 7, 7), 0), loop(ell(w / 2, d + 9, 5.2, 5.2), 2), solid(rr(0, 0, w, d, 0.8)), line([[0, d - 2], [w, d - 2]], 1), solid([[x, y], [x + a, y], [x + a, y + b], [x, y + b]], 1)];
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) o.push(line([[x + u * a + (u ? -2 : 2), y + v * b], [x + u * a, y + v * b + (v ? -2 : 2)]], 2));
    o.push(loop([[x + a * 0.12, y + b * 0.2], [x + a * 0.56, y + b * 0.2], [x + a * 0.56, y + b * 0.5], [x + a * 0.36, y + b * 0.5], [x + a * 0.36, y + b * 0.68], [x + a * 0.12, y + b * 0.68]], 2), solid(rr(0.8, d * 0.66, w - 1.6, 2, 0.3), 1), line([[0.8, d * 0.66 + 1], [w - 0.8, d * 0.66 + 1]], 2));
    o.push(loop([[w * 0.68, d * 0.64], [w * 0.68 + 10, d * 0.64], [w * 0.68, d * 0.64 - 10]], 1), loop(ell(w - 5, 5, 2.6), 1), line([[w - 5, 5], [w * 0.76, d * 0.3]], 1));
    return o;
  },

  // dining: the size is the table's; the chairs stand around it, as around the catalogue's own table for 4
  table(w, d, { round = false, seats = 4, ends = true, r = 2, centre = 'bowl' } = {}) {
    const o = [], set = [];
    if (round) for (let i = 0; i < seats; i++) { const a = (i * TAU) / seats + (seats % 2 ? -Math.PI / 2 : TAU / seats / 2), R = w / 2; o.push(...chair(w / 2 + (R + 6) * Math.cos(a), d / 2 + (d / 2 + 6) * Math.sin(a), a + Math.PI / 2)); set.push([w / 2 + (R - 8) * Math.cos(a), d / 2 + (d / 2 - 8) * Math.sin(a), a - Math.PI / 2]); }
    else {
      const e = ends ? 2 : 0, n = (seats - e) / 2;
      for (let i = 0; i < n; i++) { const x = (w * (i + 0.5)) / n; o.push(...chair(x, -6), ...chair(x, d + 6, Math.PI)); set.push([x, 8, Math.PI], [x, d - 8, 0]); }
      if (ends) { o.push(...chair(-6, d / 2, -Math.PI / 2), ...chair(w + 6, d / 2, Math.PI / 2)); if (w / n > 20) set.push([8, d / 2, Math.PI / 2], [w - 8, d / 2, -Math.PI / 2]); }
    }
    o.push(solid(round ? ell(w / 2, d / 2, w / 2, d / 2, 0, TAU, 64) : rr(0, 0, w, d, r)));
    for (const q of set) o.push(...setting(...q));
    if (centre === 'bowl' && Math.min(w, d) > 34) o.push(loop(ell(w / 2, d / 2, 3.6), 2), loop(ell(w / 2, d / 2, 2.2), 2));
    if (centre === 'runner') o.push(loop(rr(w * 0.18, d / 2 - 4, w * 0.64, 8, 0.5), 2));
    return o;
  },
  booth(w, d) { const s = 20, o = [solid(rr(0, 0, w, d, 2)), solid(rr(0, 0, w, s, 2)), solid(rr(0, d - s, w, s, 2)), line([[0, 4.5], [w, 4.5]], 1), line([[0, d - 4.5], [w, d - 4.5]], 1), solid(rr(0, s + 2, w - 2, d - 2 * s - 4, [0, 3, 3, 0]), 0)]; for (const v of [s + 10, d - s - 10]) for (const u of [w * 0.28, w * 0.72]) o.push(...setting(u, v, v < d / 2 ? Math.PI : 0)); for (let i = 1; i < 4; i++) o.push(line([[(w * i) / 4, 0.5], [(w * i) / 4, 4.5]], 2), line([[(w * i) / 4, d - 4.5], [(w * i) / 4, d - 0.5]], 2)); return o; },
  stools(w, d, { n = 3 } = {}) { const o = []; for (let i = 0; i < n; i++) { const x = (w * (i + 0.5)) / n; o.push(solid(ell(x, d + 9, 7.5), 0), loop(ell(x, d + 9, 5.6), 2)); } o.push(solid(rr(0, 0, w, d, 1)), line([[0, 3], [w, 3]], 1)); for (let i = 0; i < n; i++) { const x = (w * (i + 0.5)) / n; o.push(loop(ell(x, d - 6, 1.7, 1.7, 0, TAU, 14), 2)); } return o; },

  // office: the chair stands in front of the desk, as with the catalogue's own desk
  desk(w, d, { screens = 1, drawers = true } = {}) { const o = [...taskChair(w / 2, d + 9, Math.PI), solid(rr(0, 0, w, d, 1.2))]; for (let i = 0; i < screens; i++) o.push(...monitor(w / 2 + (i - (screens - 1) / 2) * 24, 4)); o.push(...keys(w / 2 - 2, d - 10)); if (drawers) o.push(line([[w - 15, 0], [w - 15, d]], 1, true)); o.push(loop(ell(5, d - 6, 1.6, 1.6, 0, TAU, 14), 2), loop(spin(rr(-4, -5.5, 8, 11, 0.4), w - 8, d * 0.45, 0.12), 2)); return o; },
  // an L: the arm runs to the front on the left, and the chair stands in the corner, inside the piece's own rectangle
  deskL(w, d) { const t = Math.min(24, d * 0.4), o = [solid([[0, 0], [w, 0], [w, t], [t + 6, t], [t, t + 6], [t, d], [0, d]])]; o.push(...monitor(w * 0.58, 4), ...keys(w * 0.58 - 2, t - 8), line([[0, t], [t, t]], 2), loop(spin(rr(-4.2, -5.5, 8.4, 11, 0.4), t / 2, d * 0.62, -0.15), 2), loop(rr(3, d - 15, t - 6, 11, 0.6), 2), ...taskChair(w * 0.6, t + 12, Math.PI)); return o; },
  deskPair(w, d) { const h = d / 2; return [...taskChair(w / 2, -9), ...taskChair(w / 2, d + 9, Math.PI), solid(rr(0, 0, w, d, 1.2)), line([[0, h - 0.6], [w, h - 0.6]], 1), line([[0, h + 0.6], [w, h + 0.6]], 1), ...monitor(w / 2, h + 3), ...monitor(w / 2, h - 5), ...keys(w / 2 - 2, d - 9), ...keys(w / 2 - 2, 4), loop(ell(6, 7, 1.6, 1.6, 0, TAU, 14), 2), loop(ell(w - 6, d - 7, 1.6, 1.6, 0, TAU, 14), 2)]; },
  meeting(w, d, { seats = 8 } = {}) { const n = (seats - 2) / 2, o = []; for (let i = 0; i < n; i++) { const x = w * 0.14 + (w * 0.72 * (i + 0.5)) / n; o.push(...chair(x, -5, 0, 20), ...chair(x, d + 5, Math.PI, 20)); } o.push(...chair(-5, d / 2, -Math.PI / 2, 20), ...chair(w + 5, d / 2, Math.PI / 2, 20), solid(through([[0, d / 2], [w * 0.03, d * 0.16], [w * 0.14, 0.8], [w / 2, 0], [w * 0.86, 0.8], [w * 0.97, d * 0.16], [w, d / 2], [w * 0.97, d * 0.84], [w * 0.86, d - 0.8], [w / 2, d], [w * 0.14, d - 0.8], [w * 0.03, d * 0.84]], true)), loop(rr(w * 0.36, d / 2 - 3, w * 0.28, 6, 3), 1), line([[w * 0.4, d / 2], [w * 0.6, d / 2]], 2)); return o; },
  reception(w, d) { const t = Math.min(14, d * 0.42), y = d - t, o = [solid(through([[0, 0], [w * 0.02, d * 0.5], [w * 0.14, d * 0.86], [w * 0.3, d], [w * 0.7, d], [w * 0.86, d * 0.86], [w * 0.98, d * 0.5], [w, 0]], false, 6).concat([[w - t, 0], ...through([[w - t, 2], [w * 0.88 - t * 0.4, d * 0.42], [w * 0.68, y], [w * 0.32, y], [w * 0.12 + t * 0.4, d * 0.42], [t, 2]], false, 6), [t, 0]]))]; o.push(...monitor(w / 2, y + 2, 18), line([[w * 0.33, d - 4], [w * 0.67, d - 4]], 1), ...taskChair(w / 2, y - 12)); return o; },
  bookcase(w, d) { const o = [solid(rr(0, 0, w, d)), line([[0, 1], [w, 1]], 2)], r = dice(11), n = Math.max(1, Math.round(w / 18)); for (let i = 1; i < n; i++) o.push(line([[(w * i) / n, 0], [(w * i) / n, d]], 1)); for (let x = 1.5; x < w - 2;) { const t = 0.9 + r() * 1.5; if (r() > 0.14) o.push(loop([[x, 1.6], [x + t, 1.6], [x + t, d * (0.62 + r() * 0.26)], [x, d * (0.62 + r() * 0.26)]], 2)); x += t + 0.2; } return o; },

  // bath
  toilet(w, d, { wall = false } = {}) { const t = wall ? 2 : 7.5, b = d - t, c = w / 2, r = Math.min(w * 0.36, 7.4), bowl = (k, y0) => through([[c - r * 0.66 * k, y0], [c, y0 - 0.4], [c + r * 0.66 * k, y0], [c + r * k, t + b * 0.42], [c + r * 0.8 * k, t + b * (0.5 + 0.34 * k)], [c, t + b * (0.5 + 0.5 * k)], [c - r * 0.8 * k, t + b * (0.5 + 0.34 * k)], [c - r * k, t + b * 0.42]], true); return [solid(wall ? rr(1, 0, w - 2, t) : rr(0.5, 0, w - 1, t, 1.4)), ...(wall ? [] : [line([[0.5, 1.3], [w - 0.5, 1.3]], 2), loop(ell(c, 3.9, 1.5, 1.1, 0, TAU, 14), 2)]), solid(bowl(1, t + (wall ? 0.4 : 1))), loop(bowl(0.74, t + 5), 1), loop(ell(c, t + b * 0.6, 1.5, 1.9, 0, TAU, 14), 2), line([[c - 4, t + 2.6], [c + 4, t + 2.6]], 2)]; },
  bidet(w, d) { const c = w / 2; return [solid(through([[c - w * 0.4, 0], [c + w * 0.4, 0], [w - 0.4, d * 0.4], [w * 0.88, d * 0.82], [c, d], [w * 0.12, d * 0.82], [0.4, d * 0.4]], true)), loop(ell(c, d * 0.58, w * 0.31, d * 0.3), 1), loop(ell(c, d * 0.62, 1, 1, 0, TAU, 10), 2), loop(rr(c - 0.8, 2.4, 1.6, 4.4, 0.7), 1)]; },
  vanity(w, d, { basins = 1 } = {}) { const o = [solid(rr(0, 0, w, d, 0.8)), line([[0, d - 1.3], [w, d - 1.3]], 2)], k = w / basins; for (let i = 0; i < basins; i++) { o.push(...basin(k * (i + 0.5), d * 0.54, Math.min(9.5, k * 0.34), Math.min(6.6, d * 0.3))); if (i) o.push(line([[k * i, 0], [k * i, d]], 1, true)); } if (w / basins > 26) o.push(loop(ell(w - 3.4, d * 0.3, 1.5, 1.5, 0, TAU, 12), 2)); return o; },
  pedestal(w, d) { return [solid(through([[0.5, 0], [w - 0.5, 0], [w, d * 0.4], [w * 0.84, d * 0.84], [w / 2, d], [w * 0.16, d * 0.84], [0, d * 0.4]], true)), ...basin(w / 2, d * 0.56, w * 0.33, d * 0.28), line([[2, 1.4], [w - 2, 1.4]], 2)]; },
  shower(w, d, { seat = false, glass = true } = {}) { const o = [solid(rr(0, 0, w, d)), loop(rr(1.8, 1.8, w - 3.6, d - 3.6, 1.2), 1)], x = seat ? w * 0.42 : w / 2, y = d * 0.52; for (const [u, v] of [[2.6, 2.6], [w - 2.6, 2.6], [w - 2.6, d - 2.6], [2.6, d - 2.6]]) o.push(line([[u, v], [x + (u - x) * 0.12, y + (v - y) * 0.12]], 2)); o.push(...drain(x, y, 2)); if (seat) o.push(solid(rr(w - 15, 1.8, 13.2, d - 3.6, 0.6), 1), ...[4.6, 7.8, 11].map((k) => line([[w - 15 + k, 3], [w - 15 + k, d - 3]], 2))); o.push(line([[1.8, d * 0.3], [7, d * 0.3]], 1), loop(ell(9.6, d * 0.3, 2.8, 2.8, 0, TAU, 16), 1)); for (const [a, b] of [[-1, 0], [1, 0], [0, -1], [0, 1], [0, 0]]) o.push(loop(ell(9.6 + a * 1.3, d * 0.3 + b * 1.3, 0.25, 0.25, 0, TAU, 6), 2)); if (glass) o.push(line([[0, d - 0.9], [w * 0.56, d - 0.9]], 1), line([[w * 0.44, d - 2.6], [w, d - 2.6]], 1)); return o; },
  tub(w, d, { free = false } = {}) { const c = d / 2; if (free) return [solid(ell(w / 2, c, w / 2, c, 0, TAU, 64)), loop(ell(w / 2, c, w / 2 - 2.4, c - 2.4, 0, TAU, 56), 1), loop(ell(w / 2, c, w / 2 - 8, c - 6.4, 0, TAU, 48), 2), ...drain(w / 2, c, 1.5), loop(rr(w / 2 - 1, -0.5, 2, 7.5, 0.9), 1), line([[w / 2 - 3.6, 1.8], [w / 2 + 3.6, 1.8]], 1)]; return [solid(rr(0, 0, w, d)), loop(rr(3, 3, w - 6, d - 6, [4, 10, 10, 4]), 1), loop(rr(6, 5.6, w - 15, d - 11.2, [3, 8, 8, 3]), 2), ...drain(10, c, 1.5), loop(rr(0.8, c - 0.9, 5, 1.8, 0.8), 1), loop(ell(2, c - 5, 1.1, 1.1, 0, TAU, 10), 2), loop(ell(2, c + 5, 1.1, 1.1, 0, TAU, 10), 2), line(through([[w - 10, 6.5], [w - 7.4, c], [w - 10, d - 6.5]]), 2)]; },

  // lanterns: one that hangs is dashed, as things overhead are on a plan
  lantern(w, d, { shape = 'round', hung = false } = {}) {
    const x = w / 2, y = d / 2, o = [], poly = (n, k, a = 0) => Array.from({ length: n }, (_, i) => [x + x * k * Math.cos(a + (i * TAU) / n), y + y * k * Math.sin(a + (i * TAU) / n)]);
    if (shape === 'round') { o.push({ ...solid(ell(x, y, x, y, 0, TAU, 48)), dash: hung }); for (const k of [0.8, 0.58, 0.36]) o.push(loop(ell(x, y, x * k, y * k), k === 0.58 ? 1 : 2)); for (let i = 0; i < 12; i++) { const a = (i * TAU) / 12; o.push(line([[x + x * 0.36 * Math.cos(a), y + y * 0.36 * Math.sin(a)], [x + x * 0.97 * Math.cos(a), y + y * 0.97 * Math.sin(a)]], 2)); } }
    else if (shape === 'square') { o.push({ ...solid(rr(0, 0, w, d, 0.4)), dash: hung }, loop(rr(w * 0.14, d * 0.14, w * 0.72, d * 0.72), 1), loop(rr(w * 0.34, d * 0.34, w * 0.32, d * 0.32), 1)); for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) o.push(line([[u * w, v * d], [w * (0.34 + u * 0.32), d * (0.34 + v * 0.32)]], 1)); for (const k of [0.38, 0.62]) o.push(line([[w * k, 0], [w * k, d * 0.14]], 2), line([[w * k, d * 0.86], [w * k, d]], 2), line([[0, d * k], [w * 0.14, d * k]], 2), line([[w * 0.86, d * k], [w, d * k]], 2)); }
    else { const n = 8, A = Math.PI / 8, R = 1 / Math.cos(A) * 0.999; o.push({ ...solid(poly(n, R, A).map(([u, v]) => [Math.max(0, Math.min(w, u)), Math.max(0, Math.min(d, v))])), dash: hung }); o.push(loop(poly(4, 0.8), 1), loop(poly(4, 0.8, Math.PI / 4), 1), loop(poly(8, 0.4, A), 1)); for (let i = 0; i < n; i++) { const a = A + (i * TAU) / n; o.push(line([[x + x * 0.4 * Math.cos(a), y + y * 0.4 * Math.sin(a)], [x + x * 0.98 * Math.cos(a), y + y * 0.98 * Math.sin(a)]], 2)); } }
    o.push(loop(ell(x, y, w * 0.07, d * 0.07, 0, TAU, 12), 1)); if (hung) o.push(line([[x - w * 0.12, y], [x + w * 0.12, y]], 2), line([[x, y - d * 0.12], [x, y + d * 0.12]], 2));
    return o;
  },

  // trees, seen from above: the width is the crown's spread. Each kind is told apart by its outline and its branches
  tree(w, d, { kind = 'broad', seed = 7, lobes = 15 } = {}) {
    const x = w / 2, y = d / 2, r = dice(seed), at = (a, k) => [x + x * k * Math.cos(a), y + y * k * Math.sin(a)], o = [], trunk = (k) => solid(ell(x, y, x * k, y * k, 0, TAU, 14), 1);
    const scallop = (n, k, deep, j) => Array.from({ length: n }, (_, i) => { const a = (i * TAU) / n, a1 = ((i + 1) * TAU) / n, q = k * (1 - j * r()); return [0, 0.06, 0.16, 0.3, 0.5, 0.7, 0.84, 0.94].map((t) => at(a + (a1 - a) * t, q * (1 - deep + deep * Math.sqrt(Math.sin(Math.PI * t))))); }).flat();
    if (kind === 'broad') { o.push(solid(scallop(lobes, 1, 0.13, 0.07)), loop(scallop(lobes - 4, 0.68, 0.1, 0.12), 2)); for (let i = 0; i < 7; i++) { const a = (i * TAU) / 7 + r() * 0.5, b = a + (r() - 0.5) * 0.5, m = at(a, 0.38); o.push(line([[x, y], m, at(b, 0.74)], 1), line([m, at(a + 0.42, 0.62)], 2), line([m, at(a - 0.4, 0.6)], 2)); } o.push(trunk(0.06)); }
    else if (kind === 'conifer') { const n = 22, star = (k, q, a0) => Array.from({ length: n * 2 }, (_, i) => at(a0 + (i * Math.PI) / n, i % 2 ? k * q : k * (1 - 0.06 * r()))); o.push(solid(star(1, 0.8, 0)), loop(star(0.7, 0.8, 0.07), 1), loop(star(0.42, 0.76, 0), 1)); for (let i = 0; i < n; i++) o.push(line([at((i * TAU) / n, 0.08), at((i * TAU) / n, 0.9)], 2)); o.push(trunk(0.035)); }
    else if (kind === 'palm') { const n = 11; for (let i = 0; i < n; i++) { const a = (i * TAU) / n, L = 1 - 0.1 * r(), bend = 0.16, rib = [0, 0.25, 0.5, 0.75, 1].map((t) => [a + bend * t * t, 0.07 + (L - 0.07) * t]), side = (s) => rib.map(([b, k], j) => at(b + (s * 0.17 * Math.sin(Math.PI * Math.min(1, (j + 0.35) / 4.35))) / (0.35 + k), k)); o.push(solid([...through(side(-1), false, 3), ...through(side(1), false, 3).reverse()]), line(through(rib.map(([b, k]) => at(b, k)), false, 3), 1)); for (const t of [1, 2, 3]) { const [b, k] = rib[t]; for (const s of [-1, 1]) o.push(line([at(b, k), at(b + (s * 0.13) / (0.35 + k), Math.min(0.97, k + 0.11))], 2)); } } o.push(trunk(0.075)); }
    else if (kind === 'bare') { const grow = (p, a, n, s) => { const q = [p[0] + s * Math.cos(a), p[1] + s * Math.sin(a)], m = Math.hypot(...q), e = m > 0.97 ? [(q[0] * 0.97) / m, (q[1] * 0.97) / m] : q; o.push(line([p, e].map(([u, v]) => [x + x * u, y + y * v]), n > 1 ? 1 : 2)); if (n > 0 && e === q) for (const t of [-1, 1]) grow(q, a + t * (0.3 + 0.25 * r()), n - 1, s * (0.72 + 0.12 * r())); }; o.push({ ...loop(ell(x, y, x, y, 0, TAU, 60), 0, true), f: true }); for (let i = 0; i < 6; i++) grow([0, 0], (i * TAU) / 6 + r() * 0.4, 3, 0.36); o.push(trunk(0.05)); }
    else if (kind === 'multi') { const c = [[0.36, 0.38, 0.36], [0.65, 0.36, 0.345], [0.66, 0.66, 0.33], [0.34, 0.65, 0.335]], R = (a) => { let m = 0; for (const [u, v, q] of c) { const p = [(u - 0.5) * 2, (v - 0.5) * 2], s = p[0] * Math.cos(a) + p[1] * Math.sin(a), e = p[0] ** 2 + p[1] ** 2 - 4 * q * q; m = Math.max(m, s + Math.sqrt(Math.max(0, s * s - e))); } return Math.min(1, m); }; o.push(solid(Array.from({ length: 72 }, (_, i) => { const a = (i * TAU) / 72; return at(a, R(a) * (i % 2 ? 0.955 : 1)); }))); for (const [u, v, q] of c) { const p = [u * w, v * d]; for (let i = 0; i < 6; i++) { const a = (i * TAU) / 6 + u * 5; o.push(line([p, [p[0] + w * q * 0.7 * Math.cos(a), p[1] + d * q * 0.7 * Math.sin(a)]], 2)); } o.push(line([[x, y], p], 1), solid(ell(p[0], p[1], w * 0.022, d * 0.022, 0, TAU, 10), 1)); } }
    else { o.push(solid(scallop(9, 1, 0.2, 0.04)), loop(scallop(7, 0.6, 0.18, 0.08), 1)); for (let i = 0; i < 16; i++) { const a = r() * TAU, k = 0.15 + r() * 0.65, [u, v] = at(a, k), q = w * 0.035; o.push(line([[u - q, v + q * 0.6], [u, v - q * 0.5], [u + q, v + q * 0.6]], 2)); } }
    return o;
  },

  // not a lift: a mark that says where one could go. Dashed all round, no door, and it says so. A working lift is drawn with the lift tool.
  liftMark(w, d, { kind = 'car' } = {}) {
    const o = [{ ...solid(rr(0, 0, w, d)), dash: true }], x = w / 2, y = d * 0.36, k = Math.min(w, d) * 0.13;
    if (kind === 'bank') { const n = 2; for (let i = 0; i < n; i++) { const q = w / n; o.push(loop(rr(q * i + 4, 4, q - 8, d - 8), 1, true)); for (const s of [-1, 1]) { const u = q * (i + 0.5) + s * k * 0.9; o.push(loop([[u - k * 0.6, y + s * k * 0.5], [u + k * 0.6, y + s * k * 0.5], [u, y - s * k * 0.6]], 0)); } o.push({ t: ['SCHEMATIC', 'SCHEM.', 'NTS'], at: [q * (i + 0.5), d * 0.7], lv: 0, wide: q - 12 }); } return o; }
    else { o.push(loop(rr(4, 4, w - 8, d - 8), 1, true)); for (const s of [-1, 1]) { const u = x + s * k * 0.9; o.push(loop([[u - k * 0.6, y + s * k * 0.5], [u + k * 0.6, y + s * k * 0.5], [u, y - s * k * 0.6]], 0)); } }
    o.push({ t: ['SCHEMATIC', 'SCHEM.', 'NTS'], at: [x, d * 0.7], lv: 0, wide: w - 6 }); return o;
  },
};

const MEMO = new Map();
// the lines of a symbol at a size (inches), worked out once
export function symbolOf(art, w, d) {
  const [fam, opt] = art, k = `${fam}|${JSON.stringify(opt || 0)}|${w}|${d}`; let s = MEMO.get(k);
  if (!FAMILY[fam]) return markOf(art, w, d);      // a piece drawn only in the Studio's language (marks.js)
  if (!s) { s = FAMILY[fam](w, d, opt || {}); if (MEMO.size > 600) MEMO.clear(); MEMO.set(k, s); }
  return s;
}
// the box a symbol really covers (inches): chairs stand outside the table they belong to
export function reachOf(sym) { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const q of sym) for (const [u, v] of q.p || []) { a = Math.min(a, u); b = Math.min(b, v); c = Math.max(c, u); d = Math.max(d, v); } return [a, b, c, d]; }
