// fit.js: where equal openings can really go along a wall, and which of those places come closest to an even row (2026-12-20).
//
// Pure arithmetic in one length unit; it knows nothing of arches, columns or Sediment, and it changes nothing. free: the clear spaces [from, to],
// face to face, in order (clear.js works them out over every level an opening reaches). Touching a face is allowed, any overlap is not.
import { arrange } from './distribute.js';

const EPS = 1e-6, sum = (a) => a.reduce((x, y) => x + y, 0);
export const inside = (free, from, to) => free.map(([a, b]) => [Math.max(a, from), Math.min(b, to)]).filter(([a, b]) => b - a > EPS);
// the most that fit clear, and the widest that n of them could be
export const most = (free, width) => sum(free.map(([a, b]) => Math.floor((b - a + EPS) / width)));
export function widest(free, n) {
  // the answer is always some space divided by a whole number
  const c = []; for (const [a, b] of free) for (let k = 1; k <= n; k++) c.push((b - a) / k);
  return c.sort((p, q) => q - p).find((w) => w > EPS && most(free, w) >= n) || 0;
}

// n of them with one spacing, all clear, moved as little as can be from where the rule put the first and the last: starts, or null if there is no such row.
// A row is a point (first, last); opening i being inside a space is a strip in that plane. So all rows with the openings in given spaces are a convex
// shape, found by cutting it down one opening at a time, and the nearest point of it is the answer. Exact, not a search over a grid.
const LIMIT = 60000;
export function equal(free, n, width, want) {
  const R = free.map(([a, b]) => [a, b - width]).filter(([a, b]) => b - a > -EPS); if (!R.length) return { at: null, all: true };
  if (n === 1) { const x = R.map(([a, b]) => Math.min(b, Math.max(a, want[0]))).sort((p, q) => Math.abs(p - want[0]) - Math.abs(q - want[0]))[0]; return { at: [x], all: true }; }
  const lo = R[0][0], hi = R[R.length - 1][1]; let steps = 0, best = null;
  const cut = (P, a, b, c) => {      // keep a*u + b*v <= c
    const out = [], d = P.map(([u, v]) => a * u + b * v - c); for (let i = 0; i < P.length; i++) { const j = (i + 1) % P.length, p = P[i], q = P[j]; if (d[i] <= EPS) out.push(p); if ((d[i] > EPS && d[j] < -EPS) || (d[i] < -EPS && d[j] > EPS)) { const t = d[i] / (d[i] - d[j]); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); } }
    return out; };
  const near = (P) => { let m = null; const [x, y] = want, tryIt = (u, v) => { const d = (u - x) ** 2 + (v - y) ** 2; if (!m || d < m.d) m = { d, u, v }; };
    let inn = P.length > 2, sg = 0; for (let i = 0; i < P.length; i++) { const [a, b] = P[i], [c, d] = P[(i + 1) % P.length], l = (c - a) ** 2 + (d - b) ** 2, t = l > 1e-18 ? Math.max(0, Math.min(1, ((x - a) * (c - a) + (y - b) * (d - b)) / l)) : 0; tryIt(a + (c - a) * t, b + (d - b) * t); const k = (c - a) * (y - b) - (d - b) * (x - a); if (Math.abs(k) > 1e-12) { if (sg && Math.sign(k) !== sg) inn = false; sg ||= Math.sign(k); } }
    if (inn && sg) tryIt(x, y); return m; };
  const order = [0, n - 1, ...Array.from({ length: Math.max(0, n - 2) }, (_, i) => i + 1)];      // the two ends first: they bound the shape most
  const go = (P, k) => {
    if (++steps > LIMIT || !P.length) return; if (best && near(P).d >= best.d - 1e-12) return; if (k === n) { best = near(P); return; }
    const t = order[k] / (n - 1), x = P.map(([u, v]) => u * (1 - t) + v * t), x0 = Math.min(...x), x1 = Math.max(...x);
    for (const [a, b] of R) if (b >= x0 - EPS && a <= x1 + EPS) go(cut(cut(P, 1 - t, t, b), t - 1, -t, -a), k + 1);
  };
  const gap = width * (n - 1); go(cut([[lo, lo], [hi, lo], [hi, hi], [lo, hi]], 1, -1, -gap), 0);
  return { at: best ? Array.from({ length: n }, (_, i) => best.u + ((best.v - best.u) * i) / (n - 1)) : null, all: steps <= LIMIT };
}

// n of them, each in a clear space, the whole as near as can be to where the rule put them (least sum of squares, exact). how 'near': each as near its own
// place as its space allows; 'middle': in the middle of its space, several in one space spread evenly. pin: [[index, start]], openings that stay where they are
export function chosen(free, n, width, want, how = 'near') {
  const m = free.length, room = free.map(([a, b]) => Math.min(n, Math.floor((b - a + EPS) / width))); if (sum(room) < n) return null;
  const put = (j, i, k) => {
    const [a, b] = free[j]; if (how === 'middle') return arrange({ length: b - a, width, n: k }).at.map((x) => a + x);
    // take the widths out, and what is left must only never go back: the nearest rising row (pool adjacent violators), kept inside the space
    const B = []; for (let q = 0; q < k; q++) { B.push([want[i + q] - q * width, 1]); while (B.length > 1 && B[B.length - 2][0] > B[B.length - 1][0]) { const [y, c] = B.pop(), p = B[B.length - 1]; p[0] = (p[0] * p[1] + y * c) / (p[1] + c); p[1] += c; } }
    const hi = Math.max(a, b - k * width); return B.flatMap(([y, c]) => new Array(c).fill(Math.max(a, Math.min(hi, y)))).map((y, q) => y + q * width);
  };
  const best = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(null)); best[m][n] = [0, 0, null];
  for (let j = m - 1; j >= 0; j--) for (let i = n; i >= 0; i--) for (let k = 0; k <= Math.min(room[j], n - i); k++) {
    const z = best[j + 1][i + k]; if (!z) continue; const at = k ? put(j, i, k) : [], d = z[0] + sum(at.map((x, q) => (x - want[i + q]) ** 2)); if (!best[j][i] || d < best[j][i][0] - 1e-9) best[j][i] = [d, k, at]; }
  if (!best[0][0]) return null; const at = [], where = []; for (let j = 0, i = 0; j < m; j++) { const [, k, x] = best[j][i]; at.push(...(x || [])); for (let q = 0; q < k; q++) where.push(j); i += k; } return { at, where };
}

// How far each opening runs into what stands there: [{ over, from, to }], the widest overlap first of each; 0 is clear. bodies: [{ from, to, ... }]
export const into = (at, width, bodies) => at.map((x) => bodies.map((b) => ({ over: Math.min(x + width, b.to) - Math.max(x, b.from), from: Math.max(x, b.from), to: Math.min(x + width, b.to), what: b })).filter((q) => q.over > EPS).sort((p, q) => q.over - p.over));

// The ways to put n of them between from and to, best first. Nothing is chosen here: the architect does that. Lengths in one unit, starts measured as free is.
//   even    one spacing, all clear                      near    each in a clear space, as near to an even row as can be
//   middle  the same, in the middle of its space        asked   the even row the rule asks for, whatever stands there
//   narrow  too many to fit clear at this width: all as wide as lets them
// stay: starts of openings that should not move (an entrance): the nearest one of the row goes there exactly, where its space has room for that
export function ways({ free, bodies, n, width, from, to, ends = 'half', stay = [] }) {
  const F = inside(free, from, to), len = to - from, rule = arrange({ length: len, width, n, ends }), want = rule ? rule.at.map((x) => from + x) : Array.from({ length: n }, (_, i) => from + (n > 1 ? ((len - width) * i) / (n - 1) : (len - width) / 2));
  const cap = most(F, width), out = [], add = (k, at, w, more) => { const hit = into(at, w, bodies), gaps = at.slice(1).map((x, i) => x - at[i]); out.push({ k, n, at, width: w, hit, clear: hit.filter((h) => !h.length).length, worst: Math.max(0, ...hit.map((h) => h[0]?.over || 0)), step: gaps.length ? [Math.min(...gaps), Math.max(...gaps)] : null, ...more }); };
  const same = (a, b) => a.every((x, i) => Math.abs(x - b[i]) < 0.02);
  const hold = (c) => { const at = [...c.at]; for (const x of stay) { const i = at.reduce((b, y, k) => (Math.abs(y - x) < Math.abs(at[b] - x) ? k : b), 0), f = F[c.where[i]]; if (x >= f[0] - EPS && x + width <= f[1] + EPS && (i === 0 || c.where[i - 1] !== c.where[i] || at[i - 1] + width <= x + EPS) && (i === n - 1 || c.where[i + 1] !== c.where[i] || x + width <= at[i + 1] + EPS)) at[i] = x; } return at; };
  const clear = (at) => into(at, width, bodies).every((h) => !h.length);
  if (rule && clear(want)) add('asked', want, width);
  else if (n <= cap) { const e = equal(F, n, width, [want[0], want[n - 1]]); if (e.at) add('even', e.at, width); else if (!e.all) out.unsure = true; }
  if (n <= cap) { const all = out.some((q) => q.k === 'asked'), a = hold(chosen(F, n, width, want)), b = hold(chosen(F, n, width, want, 'middle')); if (!all || !same(a, want)) add('near', a, width); if (!same(a, b)) add('middle', b, width); }
  else { const w = widest(F, n); if (w > 0) { const m = chosen(F, n, w, want, 'middle'); add('narrow', m.at, w); } }
  if (rule && !clear(want)) add('asked', want, width);
  return { list: out, cap, unsure: !!out.unsure };
}
