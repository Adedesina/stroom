// molding.js: what is carved round an opening (2026-12-26). opening.make.mold = { k, w, out, foot, run, key, ears, own }
//   k     the profile, a name of PROFILES, or 'own' with own: [[how wide, how far out], ...] in inches, from the opening outward
//   w     how wide it is, out: how far it stands out at most, inches. A named profile is stretched to them
//   foot  'spring': only over the arch (or the head), 'sill': down both sides as well
//   run   an ornament that goes along in it, one after another: RUNS       key: a keystone, 'plain' or 'scroll'      ears: the ends turned outward where the arch begins
// Everything is worked out as flat plates of one thickness each, laid on the wall: closed solids, so plan, 3D and the view square on show the same. A curve in a profile is a few steps.
import { RULES } from './rules.js';

// from the opening (0) outward (1): [to where, how far out], both as a share. A curve is written as its steps
const round = (a, b, lo, hi, n = 4) => Array.from({ length: n }, (_, i) => { const t = (i + 0.5) / n; return [a + ((b - a) * (i + 1)) / n, lo + (hi - lo) * Math.sin(Math.PI * t)]; }), ogee = (a, b, lo, hi, n = 4) => Array.from({ length: n }, (_, i) => [a + ((b - a) * (i + 1)) / n, lo + ((hi - lo) * (1 - Math.cos((Math.PI * (i + 0.5)) / n))) / 2]);
export const PROFILES = {
  flat: { n: 'Flat band', P: [[1, 1]] },
  steps: { n: 'Three steps', P: [[0.3, 0.4], [0.62, 0.66], [0.9, 0.86], [1, 1]] },
  classic: { n: 'Classical', P: [...round(0, 0.09, 0.2, 0.46, 3), [0.34, 0.4], [0.38, 0.52], [0.66, 0.56], ...ogee(0.66, 0.88, 0.6, 0.94, 4), [1, 1]], at: 0.52, wide: 0.24, on: 0.56 },
  rich: { n: 'Rich', P: [...round(0, 0.08, 0.2, 0.5, 3), [0.2, 0.34], ...round(0.2, 0.3, 0.4, 0.7, 3), [0.34, 0.3], [0.6, 0.38], [0.64, 0.6], ...ogee(0.64, 0.86, 0.62, 0.96, 4), [0.9, 0.72], [1, 1]], at: 0.47, wide: 0.22, on: 0.38 },
  round: { n: 'Round', P: round(0, 1, 0.15, 1, 7) },
};
export const RUNS = { dentil: 'Teeth', bead: 'Beads', egg: 'Eggs', leaf: 'Leaves', stones: 'Stones' };
export const FULL = RULES.molding.value;
const strip = (a, b, c, d) => [[a, c], [b, c], [b, d], [a, d]], near = (x, a, b) => Math.max(a, Math.min(b, x));
// the bands of it, inches: [{ a, b, d }]
export function bandsOf(m) {
  const w = m.w || FULL.w, out = m.out || FULL.out; if (m.k === 'own' && m.own?.length) { let a = 0; return m.own.filter(([x]) => x > 0).map(([x, d]) => ({ a, b: (a += x), d })).filter((q) => q.d > 0.05); }
  let a = 0; return (PROFILES[m.k] || PROFILES.classic).P.map(([b, d]) => { const q = { a: a * w, b: b * w, d: d * out }; a = b; return q; });
}
export const wideOf = (m) => (m.k === 'own' && m.own?.length ? m.own.reduce((s, [x]) => s + Math.max(0, x), 0) : m.w || FULL.w);
const outOf = (m) => Math.max(0.5, ...bandsOf(m).map((q) => q.d));
// the profile at another width: everything in the same proportion (too little room beside the opening)
const fitted = (B, k) => B.map((q) => ({ a: q.a * k, b: q.b * k, d: q.d }));

// a line along the opening at a distance u from it, cut off at its foot: the longest piece of the ring that lies above z0
function lineAt(ring, z0) { const n = ring.length, runs = []; let cur = null; const cross = (a, b) => { const t = (z0 - a[1]) / (b[1] - a[1]); return [a[0] + (b[0] - a[0]) * t, z0]; }; let s = ring.findIndex((p) => p[1] < z0 - 1e-6); if (s < 0) return [...ring, ring[0]];
  for (let i = 0; i <= n; i++) { const a = ring[(s + i) % n], b = ring[(s + i + 1) % n], ia = a[1] >= z0 - 1e-6, ib = b[1] >= z0 - 1e-6; if (!ia && ib) cur = [b[1] > z0 + 1e-6 && a[1] < z0 ? cross(a, b) : b]; if (ib && cur) { if (cur[cur.length - 1] !== b) cur.push(b); } if (ia && !ib && cur) { cur.push(cross(a, b)); runs.push(cur); cur = null; } }
  const len = (L) => L.reduce((t, p, i) => t + (i ? Math.hypot(p[0] - L[i - 1][0], p[1] - L[i - 1][1]) : 0), 0); return runs.sort((a, b) => len(b) - len(a))[0] || null; }
// even places along a line: [{ p, t: along, n: outward }]
function placed(L, pitch, { half = false } = {}) { const S = [0]; for (let i = 1; i < L.length; i++) S.push(S[i - 1] + Math.hypot(L[i][0] - L[i - 1][0], L[i][1] - L[i - 1][1])); const T = S[S.length - 1], n = Math.max(1, Math.round(T / pitch)), out = []; for (let k = 0; k < n + (half ? 1 : 0); k++) { const s = (T * (k + (half ? 0 : 0.5))) / n; let i = 1; while (i < S.length - 1 && S[i] < s) i++; const l = S[i] - S[i - 1] || 1, f = (s - S[i - 1]) / l, t = [(L[i][0] - L[i - 1][0]) / l, (L[i][1] - L[i - 1][1]) / l]; out.push({ p: [L[i - 1][0] + (L[i][0] - L[i - 1][0]) * f, L[i - 1][1] + (L[i][1] - L[i - 1][1]) * f], t, n: [t[1], -t[0]] }); } return { L: out, step: T / n }; }
const FORMS = { dentil: [[-0.3, -0.5], [0.3, -0.5], [0.3, 0.5], [-0.3, 0.5]], bead: Array.from({ length: 10 }, (_, i) => [0.42 * Math.cos((i * Math.PI) / 5), 0.42 * Math.sin((i * Math.PI) / 5)]), egg: Array.from({ length: 12 }, (_, i) => { const a = (i * Math.PI) / 6; return [0.33 * Math.cos(a), 0.5 * Math.sin(a) * (Math.sin(a) > 0 ? 1 : 0.8)]; }), leaf: [[-0.34, -0.5], [0.34, -0.5], [0.4, -0.1], [0.2, 0.25], [0, 0.5], [-0.2, 0.25], [-0.4, -0.1]] };

// The parts: [{ id, rings, d: how far out from the face }] in the plane of the wall (inches along, inches up).
//   ringAt(u): the outline u inches outside the opening. cut(A, B), keep(A, B), join(A): difference, intersection, union. q: { W, lo, hi, z0: where the arch begins }, room: how much there is beside it and over it
export function moldParts(m, q, room, { ringAt, cut, keep, join }) {
  const own = wideOf(m), w = Math.min(own, room.side, room.up); if (w < 1) return []; const z0 = m.foot === 'sill' ? q.lo : q.z0, B = fitted(bandsOf(m), w / own), out = [], BIG = 1e4, over = [strip(-BIG, BIG, z0, BIG)], O = outOf(m), form = PROFILES[m.k], put = (id, rings, d) => rings.length && d > 0.02 && out.push({ id, rings, d });
  const stones = m.run === 'stones' && !form?.none; let ear = 0;
  if (stones) { const L = lineAt(ringAt(w / 2), z0); if (L) { const { L: S, step } = placed(L, Math.max(5, w * 0.62), { half: true }), gaps = join(S.slice(1, -1).map(({ p, t, n }) => { const a = 0.3, l = w; return [[p[0] - t[0] * a - n[0] * l, p[1] - t[1] * a - n[1] * l], [p[0] + t[0] * a - n[0] * l, p[1] + t[1] * a - n[1] * l], [p[0] + t[0] * a + n[0] * l, p[1] + t[1] * a + n[1] * l], [p[0] - t[0] * a + n[0] * l, p[1] - t[1] * a + n[1] * l]]; }).map(turned)); const all = keep(cut([ringAt(w)], [ringAt(0)]), over); put('mold-back', all, O * 0.45); if (step > 1) put('mold-stones', cut(all, gaps), O); } }
  else B.forEach((b, i) => put(`mold${i}`, keep(cut([ringAt(b.b)], [ringAt(b.a)]), over), b.d));
  if (!stones && FORMS[m.run]) { const at = form?.at ?? 0.5, deep = (form?.wide ?? 0.4) * w, on = B.find((b) => at * w >= b.a - 1e-6 && at * w <= b.b + 1e-6)?.d ?? O * 0.6, L = lineAt(ringAt(at * w), z0); if (L && deep > 0.8) { const { L: S, step } = placed(L, deep * { dentil: 1.05, bead: 0.92, egg: 0.86, leaf: 0.94 }[m.run]), F = FORMS[m.run], k = Math.min(step, deep * 1.1); put('mold-run', S.map(({ p, t, n }) => turned(F.map(([a, b]) => [p[0] + t[0] * a * k + n[0] * b * deep, p[1] + t[1] * a * k + n[1] * b * deep]))), Math.max(on + O * 0.22, O * 0.74)); if (m.run === 'egg') put('mold-yolk', S.map(({ p }) => Array.from({ length: 8 }, (_, i) => [p[0] + deep * 0.17 * Math.cos((i * Math.PI) / 4), p[1] + deep * 0.22 * Math.sin((i * Math.PI) / 4)])), Math.max(on + O * 0.36, O * 0.9)); } }
  // the ends turned outward where the arch begins: the outer half of the profile, lying level
  if (m.ears && z0 > q.lo + 1) { ear = Math.min(w * 0.9, room.side - w); if (ear > 1) for (const [s, x] of [[0, -1], [1, 1]]) { const e = s ? q.W : 0, X = (a, b) => (x < 0 ? strip(e - b, e - a, 0, 0) : strip(e + a, e + b, 0, 0)), at = (a, b, z, y) => { const r = X(a, b); return [[r[0][0], z], [r[1][0], z], [r[1][0], y], [r[0][0], y]]; }; const h = w * 0.5; put(`mold-ear${s}`, [at(0, w + ear, z0 - h * 0.45, z0)], O); put(`mold-ear-in${s}`, [at(0, w + ear * 0.8, z0 - h * 0.8, z0 - h * 0.45)], O * 0.7); put(`mold-ear-low${s}`, [at(0, w + ear * 0.6, z0 - h, z0 - h * 0.8)], O * 0.4); } }
  if (m.key) { const W = q.W / 2, top = Math.min(q.hi + w * 1.18, q.hi + room.up), low = q.hi - Math.min(3, w * 0.25), half = Math.min(W * 0.4, Math.max(3, w * 0.42)), T = (a, b) => { const x = (z) => half * (0.74 + (0.26 * (z - low)) / (top - low)); return [[W - x(a), a], [W + x(a), a], [W + x(b), b], [W - x(b), b]]; }, H = top - low, k = O * 1.5;
    if (m.key === 'scroll') { const n = 7; for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; put(`mold-key${i}`, [T(low + (H * 0.82 * i) / n, low + (H * 0.82 * (i + 1)) / n)], k * (0.72 + 0.5 * t + 0.16 * Math.sin(t * Math.PI * 2.4))); } for (const s of [-1, 1]) put(`mold-key-eye${s}`, [Array.from({ length: 10 }, (_, i) => [W + s * half * 0.62 + half * 0.4 * Math.cos((i * Math.PI) / 5), low + H * 0.66 + half * 0.4 * Math.sin((i * Math.PI) / 5)])], k * 1.42); put('mold-key-top', [strip(W - half * 1.18, W + half * 1.18, low + H * 0.82, top)], k * 1.5); }
    else { put('mold-key', [T(low, top)], k); put('mold-key-face', [T(low + H * 0.12, top - H * 0.12).map(([x, z]) => [W + (x - W) * 0.72, z])], k * 1.18); } }
  return out;
}
const areaOf = (r) => r.reduce((s, p, i) => { const n = r[(i + 1) % r.length]; return s + p[0] * n[1] - n[0] * p[1]; }, 0) / 2, turned = (r) => (areaOf(r) < 0 ? [...r].reverse() : r);
// the profile as a drawing: a path of [how wide, how far out], inches
export const lineOf = (m) => { const L = [[0, 0]]; for (const q of bandsOf(m)) L.push([q.a, q.d], [q.b, q.d]); L.push([wideOf(m), 0]); return L; };
// painted by hand: a profile as a row of equal steps, and back
export const barsOf = (m, n = 16) => { const w = wideOf(m), B = bandsOf(m); return Array.from({ length: n }, (_, i) => B.find((b) => ((i + 0.5) * w) / n >= b.a && ((i + 0.5) * w) / n < b.b)?.d ?? 0); };
export const ownOf = (bars, w) => { const s = w / bars.length, out = []; for (const d of bars.map((v) => near(Math.round(v * 8) / 8, 0, 24))) { const l = out[out.length - 1]; if (l && l[1] === d) l[0] += s; else out.push([s, d]); } return out.map(([a, d]) => [Math.round(a * 1e4) / 1e4, d]); };
