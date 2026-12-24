// stairline.js: where a stair runs, seen from above, and how high its lines are (2026-12-22). Pure: no solids here, those are stairparts.js.
//
// Everything is told by (t along, y across): t in cells along the walking line from the first riser, y in cells to the right of it going up. A line of one t
// is straight and level right across the stair, so a tread, its riser, the underside and the walls beside them all share the same division of t and touch exactly.
//
//   curveOf(pts)            one smooth curve through points: its length, and at any length along it a place, a direction and a bend
//   widthsOf(wide, half)    half widths left and right, eased between the shares they are given at, never past them
//   runPoint(f, t, y)       a place of a run: straight, bent to one radius (c), or on a free line
//   layoutOf(pl)            the whole stair: flights (runs that carry on into each other are one), landings, and the line of each side with its heights
//   outsideOf(pl)           everything it covers seen from above: the opening it needs in the floor over it
//   pointAt, nearest        for handles
import { difference, intersect, ringArea, union } from './walls.js';
import { RULES } from './rules.js';

export const CELL = 6, WRAP = 0.37, POLE = 2 / CELL;      // the inside of a turn stops at a 2 in pole; the lining of a wall goes round its rounded end as far as where this share of its thickness is left
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k], sub = (a, b) => [a[0] - b[0], a[1] - b[1]], dot = (a, b) => a[0] * b[0] + a[1] * b[1], crs = (a, b) => a[0] * b[1] - a[1] * b[0], len = (a) => Math.hypot(a[0], a[1]);
const unit = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l]; }, right = (d) => [-d[1], d[0]], lerp = (a, b, k) => a + (b - a) * k, mix = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k)], clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const rot = (u, a) => [u[0] * Math.cos(a) - u[1] * Math.sin(a), u[0] * Math.sin(a) + u[1] * Math.cos(a)];
export const eased = (x) => { const u = clamp(x, 0, 1); return u * u * u * (u * (6 * u - 15) + 10); };      // 0 to 1, level at both ends

// ---------- a smooth line ----------
// A spline through the points whose bend never jumps. The way it sets off and arrives is that of the circle through the first (last) three points, so
// points of a circle give that circle (to 1/32 in where they are 24 degrees apart). d0, k0: the way and the bend it has to leave with, when it carries on from something else
export function curveOf(pts0, { d0 = null, k0 = null } = {}) {
  const P = pts0.filter((p, i) => !i || len(sub(p, pts0[i - 1])) > 1e-6), n = P.length - 1; if (n < 1) return null;
  const C = P.slice(1).map((p, i) => len(sub(p, P[i]))), bend = (i) => { if (i < 1 || i >= n) return 0; const a = sub(P[i], P[i - 1]), b = sub(P[i + 1], P[i]), c = len(sub(P[i + 1], P[i - 1])); return c < 1e-9 ? 0 : 2 * crs(a, b) / (C[i - 1] * C[i] * c); };
  const half = (c, k) => clamp(Math.asin(clamp(c * k / 2, -1, 1)), -1.25, 1.25), K = P.map((_, i) => bend(i)); K[0] = n > 1 ? K[1] : 0; K[n] = n > 1 ? K[n - 1] : 0;
  let s0 = d0 ? unit(d0) : rot(unit(sub(P[1], P[0])), -half(C[0], K[0])), s1 = rot(unit(sub(P[n], P[n - 1])), half(C[n - 1], K[n]));
  if (d0 && n === 1) { const c = unit(sub(P[1], P[0])), a = clamp(Math.atan2(crs(s0, c), dot(s0, c)), -1.4, 1.4); s1 = rot(c, a); K[0] = K[1] = 2 * Math.sin(a) / C[0]; }
  const h = C.map((c, i) => { const k = (Math.abs(K[i]) + Math.abs(K[i + 1])) / 2, a = Math.abs(half(c, k)); return a > 1e-6 ? c * a / Math.sin(a) : c; });      // how long each piece will be, near enough
  // the speeds at the points, so that the bend is the same on both sides of each
  const m = P.map(() => [0, 0]); m[0] = s0; m[n] = s1;
  for (const x of [0, 1]) { const a = [], b = [], c = [], r = []; for (let i = 1; i < n; i++) { a.push(1 / h[i - 1]); c.push(1 / h[i]); b.push(2 / h[i - 1] + 2 / h[i]); r.push(3 * ((P[i][x] - P[i - 1][x]) / h[i - 1] ** 2 + (P[i + 1][x] - P[i][x]) / h[i] ** 2)); }
    if (n > 1) { r[0] -= a[0] * m[0][x]; r[n - 2] -= c[n - 2] * m[n][x]; for (let i = 1; i < n - 1; i++) { const w = a[i] / b[i - 1]; b[i] -= w * c[i - 1]; r[i] -= w * r[i - 1]; } for (let i = n - 2; i >= 0; i--) m[i + 1][x] = (r[i] - (i < n - 2 ? c[i] * m[i + 2][x] : 0)) / b[i]; } }
  // each piece as powers of u (0 to its h). The first one takes a given bend too, by two powers more
  const S = h.map((q, i) => { const co = [0, 1].map((x) => { const p = P[i][x], e = P[i + 1][x], v = m[i][x], w = m[i + 1][x]; return [p, v, (3 * (e - p) / q - 2 * v - w) / q, (v + w - 2 * (e - p) / q) / (q * q)]; }); return co; });
  if (k0 != null) { const q = h[0], nn = right(s0), e2 = [0, 1].map((x) => (n > 1 ? 2 * S[1][x][2] : K[1] * right(s1)[x])); S[0] = [0, 1].map((x) => { const p = P[0][x], e = P[1][x], v = m[0][x], w = m[1][x], a = k0 * nn[x], b = e2[x], D = e - p - v * q - a * q * q / 2, V = w - v - a * q, A = b - a; return [p, v, a / 2, (10 * D / q - 4 * V + A * q / 2) / (q * q), (-15 * D / q + 7 * V - A * q) / q ** 3, (6 * D / q - 3 * V + A * q / 2) / q ** 4]; }); }
  const ev = (i, u, o) => [0, 1].map((x) => { const c = S[i][x]; let s = 0; for (let j = c.length - 1; j >= o; j--) s = s * u + c[j] * (o === 0 ? 1 : o === 1 ? j : j * (j - 1)); return s; });
  const tab = [[0, 0, 0]], G = [[-0.7745966692414834, 5 / 9], [0, 8 / 9], [0.7745966692414834, 5 / 9]]; let L = 0; const M = 24;
  for (let i = 0; i < n; i++) for (let j = 1; j <= M; j++) { const a = h[i] * (j - 1) / M, b = h[i] * j / M; L += (b - a) / 2 * G.reduce((s, [x, w]) => s + w * len(ev(i, (a + b) / 2 + x * (b - a) / 2, 1)), 0); tab.push([L, i, b]); }
  const inner = (s) => { let a = 0, b = tab.length - 1; while (b - a > 1) { const c = (a + b) >> 1; if (tab[c][0] <= s) a = c; else b = c; } const i = tab[b][1], u0 = tab[a][1] === i ? tab[a][2] : 0, q = tab[b][0] - tab[a][0], x = q > 0 ? (s - tab[a][0]) / q : 0, w = tab[b][2] - u0, v0 = len(ev(i, u0, 1)), v1 = len(ev(i, tab[b][2], 1)), u = u0 + w * (x + (v0 && v1 ? x * (1 - x) * (v1 - v0) / (v0 + v1) : 0));
    const p = ev(i, u, 0), d1 = ev(i, u, 1), d2 = ev(i, u, 2), v = len(d1) || 1e-9; return { p, d: [d1[0] / v, d1[1] / v], k: crs(d1, d2) / v ** 3 }; };
  const e0 = inner(0), e1 = inner(L);
  const on = (e, x) => { if (Math.abs(e.k) < 1e-9) return { p: add(e.p, e.d, x), d: e.d, k: 0 }; const r = 1 / e.k, v = right(e.d), O = add(e.p, v, r), a = e.k * x, w = rot(v, a); return { p: add(O, w, -r), d: rot(e.d, a), k: e.k }; };      // past its ends it bends on as it did
  return { L, n, at: (s) => (s < 0 ? on(e0, s) : s > L ? on(e1, s - L) : inner(s)) };
}
const curves = new WeakMap();
const lineOf = (line) => { const k = JSON.stringify(line.pts); let e = curves.get(line); if (!e || e.k !== k) curves.set(line, e = { k, c: curveOf(line.pts.length > 1 ? line.pts : [[0, 0], [1, 0]]) }); return e.c || curveOf([[0, 0], [1, 0]]); };

// ---------- widths ----------
// between the shares they are given at, half widths go smoothly and never past either value (monotone cubics)
function monotone(T, Y) {
  const n = T.length - 1; if (n < 1) return () => Y[0]; const h = T.slice(1).map((t, i) => t - T[i]), d = h.map((q, i) => (Y[i + 1] - Y[i]) / q), m = Y.map(() => 0);
  for (let i = 1; i < n; i++) if (d[i - 1] * d[i] > 0) { const a = 2 * h[i] + h[i - 1], b = h[i] + 2 * h[i - 1]; m[i] = (a + b) / (a / d[i - 1] + b / d[i]); }
  const end = (h0, h1, d0, d1) => { if (h1 == null) return d0; const s = ((2 * h0 + h1) * d0 - h0 * d1) / (h0 + h1); return s * d0 <= 0 ? 0 : d0 * d1 <= 0 && Math.abs(s) > 3 * Math.abs(d0) ? 3 * d0 : s; }; m[0] = end(h[0], h[1], d[0], d[1]); m[n] = end(h[n - 1], h[n - 2], d[n - 1], d[n - 2]);
  return (t) => { if (t <= T[0]) return T[0] > 1e-9 ? Y[0] : Y[0] + m[0] * (t - T[0]); if (t >= T[n]) return Y[n]; let i = 0; while (t > T[i + 1]) i++; const u = (t - T[i]) / h[i]; return Y[i] * (1 + 2 * u) * (1 - u) ** 2 + m[i] * h[i] * u * (1 - u) ** 2 + Y[i + 1] * u * u * (3 - 2 * u) + m[i + 1] * h[i] * u * u * (u - 1); };
}
export function widthsOf(wide, half) {
  if (!wide?.length) return { l: () => half, r: () => half, same: true }; const W = wide.map((w) => ({ t: clamp(+w.t || 0, 0, 1), l: (w.l ?? half * CELL) / CELL, r: (w.r ?? half * CELL) / CELL })).sort((a, b) => a.t - b.t).filter((w, i, all) => !i || w.t - all[i - 1].t > 1e-6), T = W.map((w) => w.t);
  return { l: monotone(T, W.map((w) => w.l)), r: monotone(T, W.map((w) => w.r)), same: false };
}

// ---------- a run ----------
// f: { s, w, v } where it starts and its ways on and to the right, c its bend, or `line` { L, at } in the frame { s, x, y }
export function runPoint(f, t, y = 0) {
  if (f.line) { const q = f.line.at(t), p = add(q.p, right(q.d), y); return [f.s[0] + f.x[0] * p[0] + f.y[0] * p[1], f.s[1] + f.x[1] * p[0] + f.y[1] * p[1]]; }
  if (Math.abs(f.c || 0) < 1e-9) return [f.s[0] + f.w[0] * t + f.v[0] * y, f.s[1] + f.w[1] * t + f.v[1] * y];
  const r = 1 / f.c, O = [f.s[0] + f.v[0] * r, f.s[1] + f.v[1] * r], q = rot([-f.v[0] * r, -f.v[1] * r], f.c * t), vt = rot(f.v, f.c * t);
  const yy = Math.sign(y) === Math.sign(f.c) ? Math.sign(y) * Math.min(Math.abs(y), Math.abs(r) - POLE) : y;
  return [O[0] + q[0] + vt[0] * yy, O[1] + q[1] + vt[1] * yy];
}
export const bendAt = (f, t) => (f.line ? f.line.at(t).k : f.c || 0);      // 1 / cells, > 0 turning right
export const wayAt = (f, t) => { if (f.line) { const d = f.line.at(t).d; return [f.x[0] * d[0] + f.y[0] * d[1], f.x[1] * d[0] + f.y[1] * d[1]]; } return rot(f.w, (f.c || 0) * t); };
// half widths of a run at t, in cells (a bent run's inside stops at the pole)
export function halfAt(f, t) { const u = f.L ? t / f.L : 0, l = f.half.l(u), r = f.half.r(u), m = Math.abs(f.c || 0) > 1e-9 ? 1 / Math.abs(f.c) - POLE : Infinity; return [f.c < 0 ? Math.min(l, m) : l, f.c > 0 ? Math.min(r, m) : r]; }
// what stairs.js adds to a run that follows a line of its own: the line, its length, its real way at both ends
export function lineRun(f, r) { const line = lineOf(r.line), x = f.w, y = f.v, W = (d) => [x[0] * d[0] + y[0] * d[1], x[1] * d[0] + y[1] * d[1]], g = { ...f, c: 0, line, x, y, L: line.L }; g.w = W(line.at(0).d); g.v = right(g.w); g.e = runPoint(g, g.L); g.we = W(line.at(g.L).d); g.ve = right(g.we); return g; }

// ---------- heights along a side ----------
// a line of straight slopes through V [[s, z]...] with slope k0 before the first and k1 after the last, each corner eased over up to E on both sides
function slopes(V, k0, k1, E) {
  const n = V.length, k = [k0, ...V.slice(1).map((v, i) => (v[1] - V[i][1]) / (v[0] - V[i][0])), k1], e = V.map((v, i) => Math.min(v[2] ?? E, i ? (v[0] - V[i - 1][0]) / 2 : Infinity, i < n - 1 ? (V[i + 1][0] - v[0]) / 2 : Infinity));
  const B = (x) => (x <= -1 ? 0 : x >= 1 ? x : (x + 1) ** 3 * (3 - x) / 16);
  return (s) => { let z = V[0][1] + k0 * (s - V[0][0]); for (let i = 0; i < n; i++) { const d = k[i + 1] - k[i]; if (d) z += d * (e[i] > 1e-9 ? e[i] * B((s - V[i][0]) / e[i]) : Math.max(0, s - V[i][0])); } return z; };
}

// ---------- what the parts measure (inches) ----------
export const FLAT = { tread: 1.5, string: 1.25, deep: 11.25, house: 0.375 };      // what stands in where build says nothing: a wooden tread, a stringer, how deep a tread is let into it
export function measures(pl) {
  const B = pl.build || {}, F = B.finish || null, strings = B.hold === 'strings', tt = F ? +F.tread || 0 : strings ? FLAT.tread : 0, rt = F ? +F.riser || 0 : 0, nose = F ? +F.nose || 0 : strings ? 1 : 0;
  const L = B.light, all = pl.frames.every((f) => f.half && tight({ f }, 1, column(pl))) ? 'r' : pl.frames.every((f) => f.half && tight({ f }, -1, column(pl))) ? 'l' : '', wall = (x) => !!B.side?.[x] && x !== all, lit = L ? ['l', 'r'].filter((x) => L[x] && wall(x)) : [], under = !!L && (!!L.nose || ['l', 'r'].some((x) => L[x] && !wall(x)) || (!L.l && !L.r)), lw = L ? +L.w || 0.5 : 0;
  let gap = F?.gap ? { h: +F.gap.h || 0.5, d: +F.gap.d || 0.5 } : null, notch = null;
  if (under && tt) { if (gap && gap.d + nose >= lw + 0.25) { /* the strip hangs in the gap */ } else if (nose >= lw + 0.375 - 1e-9 || rt === 0) notch = rt === 0 ? [-nose + Math.min(0.375, 0.3 * tt + 0.1), lw] : [-lw, lw]; else gap = { h: Math.max(gap?.h || 0, 0.5), d: Math.max(gap?.d || 0, lw + 0.125) }; }
  const waist = strings ? 0 : +B.waist || 8, st = B.string || {};
  return { F, strings, tt, rt, nose, round: F ? Math.min(+F.round || 0, tt / 2) : Math.min(0.375, tt / 2), gap, notch, under, lit, lw, waist, stepped: B.under === 'stepped', lining: strings && B.under === 'smooth' ? 0.625 : 0, ts: strings ? +st.thick || FLAT.string : 0, deep: +st.deep || FLAT.deep, house: Math.min(+st.house || FLAT.house, (+st.thick || FLAT.string) / 2), lead: Math.max(nose, 0.5) + 0.25 };
}

// ---------- the whole stair ----------
const saved = new WeakMap();
export function layoutOf(pl, ctx = {}) { const key = ctx.guards?.length ? null : pl, c = key && saved.get(key); if (c) return c; const r = layout(pl, ctx); if (key) saved.set(key, r); return r; }
const inches = (x) => { const e = Math.round(x * 8) / 8, w = Math.floor(e), f = ['', '⅛', '¼', '⅜', '½', '⅝', '¾', '⅞'][Math.round((e - w) * 8)]; return `${w || !f ? w : ''}${f} in`; };
const SIDE = { l: 'left', r: 'right' };

function layout(pl, ctx) {
  const B = pl.build || {}, F = pl.frames, R = pl.R, T0 = pl.T / CELL, M = measures(pl), I = (x) => x / CELL, notes = [], lay = { pl, M, R, notes, say: null, flights: [], lands: [], side: {}, wing: {}, rail: {}, poles: [], over: [] };
  const no = (s) => { lay.say ||= s; };
  // ----- flights: runs that carry on into the next with no landing between are one -----
  const joins = new Map(pl.steps.filter((x) => x.join).map((x) => [x.run, x])); let cur = null;
  for (const f of F) {
    cur ||= { k: lay.flights.length, h0: f.h0, i0: f.i0, runs: [], bits: [], ts: [], L: 0 }; const g = F[f.k + 1]; cur.runs.push(f.k); cur.bits.push({ a: cur.L, len: f.L, f, T: f.n > 1 ? f.L / (f.n - 1) : T0 }); for (let j = 0; j < f.n; j++) cur.ts.push(cur.L + (f.n > 1 ? j * f.L / (f.n - 1) : 0)); cur.L += f.L;
    if (g && joins.has(f.k)) { const a = halfAt(f, f.L), b = halfAt(g, 0); cur.bits.push({ a: cur.L, len: T0, T: T0, off: sub(g.s, add(f.e, f.we, T0)), f: { s: f.e, w: f.we, v: f.ve, c: 0, L: T0, half: { l: (u) => lerp(a[0], b[0], eased(u)), r: (u) => lerp(a[1], b[1], eased(u)) } } }); cur.L += T0; } else { lay.flights.push(cur); cur = null; }
  }
  // off: what the next run stands beside its place, which is never more than a hair
  for (const fl of lay.flights) {
    const bit = (t) => { let i = 0; while (i < fl.bits.length - 1 && t > fl.bits[i + 1].a - 1e-9) i++; return fl.bits[i]; };
    fl.n = fl.ts.length; fl.top = fl.h0 + fl.n * R; fl.last = fl === lay.flights[lay.flights.length - 1]; fl.at = (t, y = 0) => { const b = bit(t), p = runPoint(b.f, t - b.a, y); return b.off ? add(p, b.off, clamp((t - b.a) / b.len, 0, 1)) : p; }; fl.half = (t) => { const b = bit(t); return halfAt(b.f, t - b.a); }; fl.bend = (t) => { const b = bit(t); return bendAt(b.f, t - b.a); }; fl.way = (t) => { const b = bit(t); return wayAt(b.f, t - b.a); };
    fl.face = (t, sg) => { const h = fl.half(t); return fl.at(t, sg < 0 ? -h[0] : h[1]); }; fl.T = Math.min(...fl.bits.map((b) => b.T)); fl.step = (t) => { let i = 0; while (i < fl.n && fl.ts[i] <= t + 1e-9) i++; return i; };
    // the line through the nosings: straight slopes, eased where a run with another going carries on
    const V = [[0, fl.h0 + R]]; fl.bits.forEach((b) => { if (b.len > 0) V.push([b.a + b.len, V[V.length - 1][1] + b.len / b.T * R]); }); fl.V = V; const ks = fl.bits.filter((b) => b.len > 0).map((b) => R / b.T); fl.k0 = ks[0] ?? R / T0; fl.k1 = ks[ks.length - 1] ?? fl.k0; fl.N = slopes(V.length > 1 ? V : [[0, V[0][1]]], fl.k0, fl.k1, 2 * T0);
  }
  // ----- the underside: how far below the nosing line, and what it runs into at each end -----
  const slab = pl.slab ?? 12;
  for (const fl of lay.flights) {
    const k = R / (fl.T * CELL), c = Math.sqrt(1 + k * k), L = fl.L, T = fl.T;
    fl.H = M.strings ? Math.max(M.deep * c - 2, R + M.rt * k + M.tt + 0.75 + (M.lining ? M.lining + 0.5 : 0)) : M.stepped ? R + M.tt + M.waist + (M.rt + M.waist) * k : R + M.tt + M.rt * k + M.waist * c; fl.land = pl.landings.find((q) => q.run === fl.runs[fl.runs.length - 1]); fl.through = !fl.last && !!fl.land?.flow && !M.strings && !M.stepped; fl.lift = M.strings ? 0 : fl.through ? R : R / 2; fl.level = Math.max(0, fl.top - (fl.H - fl.lift));      // (a landing one or two steps up stands on the floor)
    // under a landing that goes on with the line the underside keeps the slope of the steps: that of the lower flight runs on under the landing for one tread, that of the upper one starts at its first riser, and in between it is level
    // the end past the last riser: into the floor above, as long as the underside needs to come level with the slab's; or a tread's length of the landing
    const x = L + (fl.H - slab) / (fl.k1 || 1), b = fl.top - slab;
    if (fl.last) fl.e = M.strings || M.stepped ? I(M.rt + 3.5 + (M.gap ? Math.max(0, M.gap.d - M.rt) : 0)) : Math.min(I(30), Math.max(I(M.rt + 4.5), x - L + 0.6 * T)); else fl.e = Math.min(T, fl.land ? fl.land.depth / CELL * 0.45 : T);
    const E = L + fl.e, near = Math.min(2 * T, Math.max(T, L / 2)), t1 = 2 * x - E, a = (t) => fl.N(t) - fl.H;
    fl.under = (t) => { let z = a(t); if (fl.k && t < near) z -= (R - lay.flights[fl.k - 1].lift) * (1 - Math.max(0, t) / near) ** 3; if (fl.through) { const b = L + fl.e, u = (t - (b - near)) / near; if (t >= b) return fl.level; if (u > 0) z += (fl.level - a(b)) * u ** 3; } else if (!fl.last) { if (t >= L) return fl.level; const u = (t - (L - near)) / near; if (u > 0) z += fl.lift * u ** 3; } else if (M.strings || M.stepped) z = Math.min(z, fl.top - R); else if (E > x) { if (t > t1) z = Math.min(z, b - fl.k1 * Math.max(0, E - t) ** 2 / (2 * (E - t1))); } else { const u = (t - (E - 3 * T)) / (3 * T); if (u > 0) z += (b - a(E)) * u ** 3; } return Math.max(0, z); };
  }
  // ----- the division of t everything shares: level lines, close enough together that no chord of a curve is more than 1/50 in off -----
  const S = B.side || {}, reach = (x) => (S[x] ? I(Math.max(S[x].thick || 0, S[x].thickEnd || 0) + (S[x].back?.thick || 0)) : 0) + I(M.ts);
  const edges = (fl) => { const { st } = fl, on = (P) => (t) => { let a = 0, b = st.length - 1; if (t <= st[0]) return P[0]; if (t >= st[b]) return P[b]; while (b - a > 1) { const c = (a + b) >> 1; if (st[c] <= t) a = c; else b = c; } return mix(P[a], P[b], (t - st[a]) / (st[b] - st[a])); }; fl.edge = [on(fl.pl), on(fl.pr)]; };
  for (const fl of lay.flights) {
    const st = [-I(M.lead), 0], tall = S.l || S.r || M.strings || B.rail?.l || B.rail?.r, cut = (a, b) => { const q = b - a; let m = 1; for (const u of [0.1, 0.5, 0.9]) { const t = a + q * u, k = fl.bend(t), h = fl.half(t), W = k < 0 ? h[1] + reach('r') : h[0] + reach('l'), y = Math.abs(k); if (y > 1e-9) { const d = Math.sqrt(8 * I(0.02) / (y * (1 + y * W))); m = Math.max(m, Math.ceil(q / d), Math.ceil(q * y / 0.12)); } const h0 = fl.half(a), h1 = fl.half(b); if (Math.abs(h1[0] + h1[1] - h0[0] - h0[1]) > 1e-6) m = Math.max(m, 3); } return Math.min(24, Math.max(m, Math.ceil(q / (tall || y1(fl) ? I((S.l || S.r) && ((!fl.last && b > fl.L - 1.5 * T0 && a < fl.L - 1e-6) || (fl.k && a < 1.5 * T0)) ? 2 : 4) : 99) - 1e-6))); };      // closer beside a landing, where the top of a wall eases level
    for (let i = 0; i < fl.n; i++) { const a = fl.ts[i], b = i < fl.n - 1 ? fl.ts[i + 1] : fl.L + fl.e, m = b - a > 1e-9 ? cut(a, b) : 0; for (let j = 1; j <= m; j++) st.push(a + (b - a) * j / m); }
    if (!fl.k && !M.strings && !M.stepped) { let a = 0, b = fl.L + fl.e; if (fl.under(b) > 0) { for (let i = 0; i < 60; i++) { const c = (a + b) / 2; if (fl.under(c) > 0) b = c; else a = c; } fl.off = a; if (!st.some((t) => Math.abs(t - a) < 1e-4)) st.push(a); } }      // where the underside leaves the floor
    st.sort((a, b) => a - b); fl.st = st; const out = (t, x) => (fl.k && t < 0 ? fl.at(t, (x ? 1 : -1) * Math.min(fl.half(t)[x], fl.half(0)[x])) : fl.face(t, x ? 1 : -1)); fl.pl = st.map((t) => out(t, 0)); fl.pr = st.map((t) => out(t, 1));      // (a nosing that stands out over the landing is no wider than its step)
    edges(fl);
    // the inside of the bend has to keep room for a step
    for (let i = 1; i < st.length && !lay.say; i++) { const m = (st[i] + st[i - 1]) / 2, d = fl.way(m), g = st[i] - st[i - 1]; for (const [P, x] of [[fl.pl, 'l'], [fl.pr, 'r']]) if (dot(sub(P[i], P[i - 1]), d) < g * 0.02 + 1e-7) { const q = Math.min(fl.n - 1, fl.step(m)) || 1, rad = Math.abs(1 / (fl.bend(m) || 1e-9)) * CELL; no(`At step ${fl.i0 + q} the line turns tighter (${inches(rad)} radius) than the stair is wide on its ${SIDE[x]} (${inches(fl.half(m)[x === 'l' ? 0 : 1] * CELL)}). Bend it less there, or make it narrower.`); } }
  }
  // ----- landings: what is left of each when the flight that arrives has taken its end, and the way round each side -----
  for (const fl of lay.flights) {
    if (fl.last) { if (fl.pre) { fl.pre.forEach((p, x) => { if (p) (x ? fl.pr : fl.pl)[0] = p; }); edges(fl); } continue; } const g = lay.flights[fl.k + 1], l = fl.land, L = fl.L; if (!l) { no('Two runs do not meet: the landing between them is missing.'); continue; } let ring = l.poly.map((p) => [...p]); if (ringArea(ring) < 0) ring.reverse();
    // the inside corner of a turn: where the foot of the next flight starts within a few inches of the end of this one, the two share that corner, and the edge of the next eases into its own line within a step
    if (!l.flow) { const w = fl.way(L), g0 = g.way(0), c = dot(w, g0); if (Math.abs(c) < 0.87) { const k = crs(w, g0) > 0 ? 1 : 0, sg = k ? 1 : -1, a = fl.face(L, sg), q = g.face(0, sg), d = sub(a, q); if (len(d) > 1e-5 && len(d) < (dot(d, w) < -0.3 ? 0.5 : 1.3) && g.L > 2 * len(d)) { const T = Math.min(g.L, Math.max(g.T, 2.5 * len(d))), was = g.face; g.face = (t, y) => (y === sg && t < T ? add(was(t, y), d, t <= 0 ? 1 : (1 - t / T) ** 2 * (1 + 2 * t / T)) : was(t, y)); (k ? (g.pr = g.st.map((t) => g.face(t, sg))) : (g.pl = g.st.map((t) => g.face(t, sg)))); edges(g); ring = ring.filter((p) => len(sub(p, q)) > 1e-4 || len(sub(p, a)) < 1e-4); if (!ring.some((p) => len(sub(p, a)) < 1e-4)) ring = l.poly; else l.cut = ring; }
        // and its outside is one corner, where the outer lines of the two flights meet
        const y = -sg, e = fl.face(L, y), o = g.face(0, y), i0 = fl.face(L, sg), i1 = g.face(0, sg), D = crs(w, g0), u = crs(sub(o, e), g0) / D, v = crs(sub(o, e), w) / D, X = add(e, w, u), far = 1.6 * (len(sub(e, i0)) + len(sub(o, i1))); if (u > 0.05 && v < -0.05 && u < far && -v < far) { const q = orient([i0, e, X, o, i1].filter((p, i, all) => len(sub(p, all[(i + all.length - 1) % all.length])) > 1e-5)); if (q.length > 3 && simple(q) && Math.abs(ringArea(q)) > 1) { ring = q.map((p) => [...p]); l.cut = ring; } } } }
    // its outline reaches round behind the end of a flight, or in under the first step of the next: the steps are there. Then the landing goes straight from the one to the other
    let direct = false;
    { const back = [[fl, L - Math.min(fl.T, L), L], [g, 0, Math.min(g.T, g.L)]].filter((q) => q[2] - q[1] > 1e-6).map(([f, a, b]) => orient([f.face(a, -1), f.face(b, -1), f.face(b, 1), f.face(a, 1)])), over = intersect([ring], back).reduce((a, r) => a + Math.abs(ringArea(r)), 0); direct = over > 2e-3; }
    const E = [fl.face(L, -1), fl.face(L, 1)], Q = [g.face(0, -1), g.face(0, 1)];
    { const over = Math.max(...[0, 1].map((k) => dot(sub(E[k], Q[k]), fl.way(L)))); if (over > 0.05 && Math.abs(dot(fl.way(L), g.way(0))) < 0.95) lay.over[fl.k] = `the foot of the run after landing ${fl.k + 1} is so wide that it reaches ${inches(over * CELL)} back over the run before it`; }
    for (const p of [...E, ...Q]) { if (ring.some((q) => len(sub(p, q)) < 1e-5)) continue; for (let i = 0; i < ring.length; i++) { const a = ring[i], b = ring[(i + 1) % ring.length], d = sub(b, a), q = dot(d, d), u = q ? dot(sub(p, a), d) / q : 0; if (u > 0 && u < 1 && Math.abs(crs(d, sub(p, a))) / Math.sqrt(q) < 1e-4) { ring.splice(i + 1, 0, [...p]); break; } } }
    const idx = (p) => ring.findIndex((q) => len(sub(p, q)) < 2e-5), chain = (k) => { const a = idx(E[k]), b = idx(Q[k]), o = idx(E[1 - k]); if (direct || a < 0 || b < 0) return [E[k], Q[k]]; if (a === b) return [E[k]]; for (const s of [1, -1]) { const r = [ring[a]]; let i = a, ok = true; while (i !== b) { i = (i + s + ring.length) % ring.length; if (i === o && i !== b) { ok = false; break; } r.push(ring[i]); } if (ok) return r; } return Object.assign([E[k], Q[k]], { straight: true }); };
    // an edge of a flight that lies inside the landing's outline: that side goes straight from the one flight to the other, and what lies beyond is not built
    const C = [chain(0), chain(1)], inside = (p) => { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const a = ring[i], b = ring[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
    // where the landing's edge turns in at once, right at the edge of a flight, there is nothing for that flight's end to stand on: the edge first goes on a little with the flight
    const plain = C.map((r) => Object.assign([...r], { straight: r.straight })), rings = () => [...C[0], ...[...C[1]].reverse()].filter((p, i, all) => len(sub(p, all[(i + all.length - 1) % all.length])) > 1e-6), soft = (r, k) => [add(E[k], fl.way(L), -1), ...r, add(Q[k], g.way(0), 1)].every((p, i, all) => !i || i === all.length - 1 || dot(unit(sub(p, all[i - 1])), unit(sub(all[i + 1], p))) > -0.75);
    [0, 1].forEach((k) => { const r = C[k], w = fl.way(L), g0 = g.way(0), y = k ? -0.02 : 0.02, d = I(Math.max(M.rt, M.gap?.d || 0, M.lead) + 2); if (r.length < 2 || (r.length === 2 && len(sub(r[1], r[0])) < I(1.5))) return; const c0 = unit(sub(r[1], r[0])), c1 = unit(sub(r[r.length - 1], r[r.length - 2])), cut = r.straight || idx(E[k]) < 0 || idx(Q[k]) < 0;
      const a = dot(c0, w) < 0.15 && (cut || !inside(add(add(E[k], w, 0.05), right(w), y))), b = dot(c1, g0) < 0.15 && (cut || !inside(add(add(Q[k], g0, -0.05), right(g0), y))); if (!a && !b) return; const n = [r[0], ...(a ? [add(E[k], w, d)] : []), ...r.slice(1, -1), ...(b ? [add(Q[k], g0, -d)] : []), r[r.length - 1]]; if (!soft(n, k)) return; C[k] = Object.assign(n, { straight: true }); const q = rings(); if (q.length < 3 || !simple(q)) C[k] = plain[k]; });
    if (direct || [0, 1].some((k) => idx(E[k]) < 0 || idx(Q[k]) < 0 || C[k].straight)) { const q = rings(); if (q.length > 2 && simple(q) && Math.abs(ringArea(q)) > 0.5) { ring = orient(q); l.cut = ring; } else { if (lay.over[fl.k]) no(`${cap1(lay.over[fl.k])}. Make it narrower there, or move it on.`); no(`Landing ${fl.k + 1} cannot join its two flights: their edges cross. Move the runs further apart.`); } }
    // (a thin wedge of the landing beside the end of a flight goes with that end)
    // (beside a landing that goes on with the line the end of a flight follows its edge, piece by piece: along(x, e) is the place on that edge e further on)
    const wf = fl.way(L), rest = (x, e) => { const r = C[x]; for (let i = 1; i < r.length; i++) { const a = dot(sub(r[i - 1], E[x]), wf), b = dot(sub(r[i], E[x]), wf); if (Math.abs(b - e) < 1e-3) return r.slice(i).map((p) => [...p]); if (b > e && b > a) return [mix(r[i - 1], r[i], (e - a) / (b - a)), ...r.slice(i).map((p) => [...p])]; } return null; }, along = (x, e) => rest(x, e)?.[0] || null, bends = (e) => [...new Set([0, 1].flatMap((x) => C[x].slice(1, -1).map((p) => dot(sub(p, E[x]), wf))).filter((u) => u > 1e-3 && u < e - 1e-3))].sort((a, b) => a - b).filter((u, i, all) => !i || u - all[i - 1] > 1e-3), goes = l.flow && !C[0].straight && !C[1].straight && !direct;
    const strip = (e) => { if (goes) { const P = [along(0, e), along(1, e)]; if (P[0] && P[1]) return [E[0], E[1], P[1], P[0]].map((p) => [...p]); } const w = fl.way(L), v = right(w), far = [0, 1].map((x) => { const p = E[x], q = add(p, w, e), i = idx(p), n = C[x][1] || (i < 0 ? null : [ring[(i + 1) % ring.length], ring[(i + ring.length - 1) % ring.length]].find((z) => len(sub(z, E[1 - x])) > 1e-5 && dot(sub(z, p), w) > 0)); if (!n) return q; const c = unit(sub(n, p)), k = dot(c, w); if (k < 0.15 || e / k > len(sub(n, p))) return q; const a = add(p, c, e / k), out = dot(sub(a, q), v) * (x ? 1 : -1); return out < -1e-6 || (out > 1e-6 && out < 0.35 * e) ? a : q; }); return [E[0], E[1], far[1], far[0]].map((p) => [...p]); }, need = I(Math.max(M.rt, M.gap?.d || 0) + 0.5), A = Math.abs(ringArea(ring)), fits = (e) => { if (goes && along(0, e) && along(1, e)) return true; const s = strip(e), c = difference([orient(s)], [ring]).reduce((x, r) => x + Math.abs(ringArea(r)), 0); return c < 1e-4 * Math.max(1, A * 0.05); };
    const e0 = fl.e; while (fl.e > need && !fits(fl.e)) fl.e = Math.max(need, fl.e - e0 / 12); for (const x of [0, 1]) { const d = sub(Q[x], E[x]), k = dot(d, fl.way(L)); if (k > need && Math.abs(crs(d, fl.way(L))) < 0.01 && fl.e > k - 0.02 && fl.e < k + 0.2) fl.e = Math.max(need, k - 0.02); } // (nor a hair past the corner where the next flight starts) past its last riser it goes straight on, whatever its line did
    // where the end of the flight meets the landing's edge there is one point: two a hair apart would have the walls beside them turn over
    { const c = fl.L + fl.e, end = strip(fl.e); const own = goes && along(0, fl.e) && along(1, fl.e); fl.st = [...fl.st.filter((t) => t < (own ? L + 1e-6 : c - 1e-6)), ...(own ? bends(fl.e).map((u) => L + u) : []), c]; [fl.pl, fl.pr] = [-1, 1].map((sg, x) => fl.st.map((t) => (t > L ? (own && along(x, t - L)) || mix(E[x], end[x ? 2 : 3], (t - L) / fl.e) : fl.face(t, sg)))); if (own && fl.through) for (const x of [0, 1]) { const p = along(x, fl.e), r = C[x], i = r.findIndex((q, j) => j && dot(sub(q, E[x]), wf) > fl.e - 1e-3); if (i > 0) { const near = [i - 1, i].find((j) => len(sub(r[j], p)) < 0.03); if (near == null) r.splice(i, 0, p); else if (near > 0 && near < r.length - 1) r[near] = p; } } fl.bent = own ? fl.st.filter((t) => t > L + 1e-6 && t < c - 1e-6) : []; }
    // and the nosing of the first step of the next one stands no further out than the edge of the landing there
    g.pre = C.map((r, x) => { if (r.length < 2) return null; const c = unit(sub(r[r.length - 2], r[r.length - 1])), w = g.way(0), k = -dot(c, w), d = -g.st[0], p = Q[x], v = right(w); if (k < 0.15) return null; const q = add(p, c, d / k), out = dot(sub(q, p), v) * (x ? 1 : -1); return out < -1e-6 ? q : null; });
    if (fl.pre) fl.pre.forEach((p, x) => { if (p) (x ? fl.pr : fl.pl)[0] = p; }); edges(fl);
    // what the flight takes of it; a hair wider where that is the landing's own edge, so that no sliver stays along it
    const holds = (p) => { let c = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const a = ring[i], b = ring[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
    const quad = (e) => { const w = fl.way(L), v = right(w), P = [fl.edge[0](L), fl.edge[1](L), fl.edge[1](L + e), fl.edge[0](L + e)], o = [-1, 1].map((k) => (holds(add(mix(P[k < 0 ? 0 : 1], P[k < 0 ? 3 : 2], 0.5), v, k * 0.02)) ? 0 : k * 0.01)); const on = (x) => (fl.bent || []).filter((t) => t < L + e - 1e-6).map((t) => add(fl.edge[x](t), v, o[x])); return orient([add(add(P[0], v, o[0]), w, -0.01), add(add(P[1], v, o[1]), w, -0.01), ...on(1), add(P[2], v, o[1]), add(P[3], v, o[0]), ...on(0).reverse()]); };
    lay.lands.push({ k: fl.k, l, ring, top: fl.top, level: fl.level, less: (e) => { const P = goes && [rest(0, e), rest(1, e)]; return P && P[0] && P[1] ? [orient([...P[0], ...P[1].reverse()])] : difference([ring], [quad(e)]).filter((r) => ringArea(r) > 1e-3); }, chain: C });
  }
  if (!lay.say) values(lay, no);
  // ----- the two sides. A side that turns round a pole has nothing but the pole: a side wall there is that pole, as solid as it is -----
  for (const [x, sg] of [['l', -1], ['r', 1]]) {
    const s = S[x], base = I(M.ts), all = lay.flights.flatMap((fl) => fl.bits.map((b) => ({ ...b, fl }))), P = all.filter((b) => tight(b, sg, column(pl)));
    for (const b of P) { const q = 1 / Math.abs(b.f.c), O = add(b.f.s, b.f.v, 1 / b.f.c), rad = q - halfAt(b.f, 0)[sg < 0 ? 0 : 1], hi = pl.rise + Math.max(36, s?.up || 0, (B.rail?.[x]?.up || 0) + 2); if (!lay.poles.some((p) => len(sub(p.at, O)) < 0.05)) lay.poles.push({ at: O, r: rad, top: hi, side: x, wall: s && P.length === all.length ? x : null, mat: s?.mat || (s ? 'plaster' : null) }); }
    if (P.length && P.length === all.length) { if (s) notes.push(`The ${SIDE[x]} side wall is a solid round pole: the turn leaves no room for more.`); if (s?.on?.pts?.length > 1 && !lay.say) wing(lay, x, sg, s, lay.poles[0], no); continue; }
    if (M.strings) { const w = offset(lay, sg, () => base, { from: -I(M.lead), base: 0 }); if (w.bad) { if (!P.length) no(`There is no room for the ${SIDE[x]} stringer: ${w.bad}.`); } else { w.soft = 0.8; w.under = squareUnder(lay, w); lay.side[`string-${x}`] = w; } }      // its top rounds off tighter than a rail's: at the head it would dip to the last nosing, where it stays half an inch above it
    if (s) wall(lay, x, sg, s, base, no, ctx); 
  }
  for (const [x, sg] of [['l', -1], ['r', 1]]) if (B.rail?.[x]) railing(lay, x, sg, B.rail[x], no);
  if (!lay.say) meets(lay, no);
  return lay;
}
const cap1 = (s) => s[0].toUpperCase() + s.slice(1), y1 = (fl) => fl.bits.some((b) => b.f.half?.same === false), orient = (r) => (ringArea(r) < 0 ? [...r].reverse() : r);
// the inside of a turn that leaves only a pole: under 4 in, or as much as a stair made round a pole (build.pole) has there
export const column = (pl) => (pl.build?.pole ? RULES.stairSpiral.pole + 0.01 : 4) / CELL;
const tight = (b, sg, most) => Math.abs(b.f.c || 0) > 1e-9 && Math.sign(b.f.c) === sg && 1 / Math.abs(b.f.c) - halfAt(b.f, 0)[sg < 0 ? 0 : 1] < most;
// numbers nothing can be built from
function values(lay, no) {
  const B = lay.pl.build; if (!B) return; const M = lay.M, F = M.F, T = Math.min(...lay.flights.map((f) => f.T)) * CELL, within = (v, a, b, what) => { if (!(v >= a && v <= b)) no(`${what} has to be between ${inches(a)} and ${inches(b)}: it is ${Number.isFinite(v) ? inches(v) : 'not a number'}.`); };
  if (!M.strings) within(M.waist, 2, 48, 'The thickness of the slab under the steps'); if (F) { within(M.tt, 0.1, Math.min(6, lay.R * 0.8), 'The thickness of a tread'); within(M.rt, 0, Math.min(4, T * 0.4), 'The thickness of a riser'); within(M.nose, 0, Math.min(4, T * 0.45), 'How far a nosing stands out'); }
  if (M.gap) { within(M.gap.h, 0, lay.R - M.tt - 0.5, 'The height of the shadow gap'); within(M.gap.d, 0, T * 0.4, 'The depth of the shadow gap'); if (!M.strings && M.gap.h > M.gap.d + M.waist) no('The shadow gap is higher than the slab is thick.'); }
  if (M.under && !M.tt) no('Light under the nosings needs treads that stand out over it: give the stair a finish.'); if (M.under) within(M.lw, 0.1, Math.min(3, T * 0.4), 'The width of the light strip'); for (const x of M.lit) if ((+B.side[x].thick || 8) < M.lw + 0.5) no(`The ${SIDE[x]} side wall is too thin for a light strip ${inches(M.lw)} wide.`);
  if (M.strings) within(M.ts, 0.25, 12, 'The thickness of a stringer');
}

// the line of one side, all the way up: nodes { p on the face, o the same place `thick` further out, n outwards, s how far along, fl, t }.
// Round a corner the lines from p to o turn little by little, so that the outside comes round as one skin with a mitre and nothing is cut.
function offset(lay, sg, thick, { from = 0, on = null, base = 0 } = {}) {
  const N = [], marks = []; let s = 0;
  const faceN = (fl, t) => { const h = 1e-3; return right(unit(sub(fl.face(t + h, sg), fl.face(t - h, sg)))).map((v) => v * sg); };
  for (const fl of lay.flights) {
    marks.push({ s0: s, s1: s + fl.L }); if (!fl.k) for (const t of from < fl.st[0] - 1e-6 ? spaced(from, fl.st[0], 3 / CELL) : []) N.push({ p: fl.face(t, sg), n: faceN(fl, t), s: t, fl, t, foot: true });
    const P = sg < 0 ? fl.pl : fl.pr; fl.st.forEach((t, i) => { if (t < (fl.k ? -1e-9 : from - 1e-9) || (!fl.last && t > fl.L + 1e-9)) return; N.push({ p: P[i], n: faceN(fl, t), s: s + t, fl, t }); });
    if (fl.last) break; const C = lay.lands[fl.k]?.chain[sg < 0 ? 0 : 1]; if (!C) return { bad: 'the landing has no edge there', N: [], marks }; let d = s + fl.L; const on = lay.lands[fl.k].l.flow, w0 = fl.way(fl.L), sc = on ? on.L / C.reduce((v, q, i) => (i ? v + len(sub(q, C[i - 1])) : 0), 0) : 1;      // a landing that goes on with the line is as long as that line on both its sides, as the flights are: a rail on a tight inside climbs on evenly there
    for (let i = 1; i < C.length; i++) { const q = len(sub(C[i], C[i - 1])), w = unit(sub(C[i], C[i - 1])), n = right(w).map((v) => v * sg), m = Math.max(1, Math.ceil(q / I6)); for (let j = 1; j <= m; j++) if (i < C.length - 1 || j < m) { const p = mix(C[i - 1], C[i], j / m); N.push({ p, n, s: d + q * sc * j / m, land: fl.k, ...(fl.through && { et: fl.L + dot(sub(p, C[0]), w0) }) }); } d += q * sc; }
    s = d;
  }
  if (on) N.unshift(...on);
  for (let i = N.length - 1; i > 0; i--) if (len(sub(N[i].p, N[i - 1].p)) < 1e-5) N.splice(i, 1);      // no way at all between two runs (a drawing keeps six decimals): one corner
  // corners: where the way turns at once, which is only beside a landing
  N[0].d = 0; for (let i = 1; i < N.length; i++) N[i].d = N[i - 1].d + len(sub(N[i].p, N[i - 1].p));
  const cor = [], joint = (q) => q.land != null || (q.fl && ((q.fl.k > 0 && q.t < 1e-9) || (!q.fl.last && q.t > q.fl.L - 1e-9)));
  for (let i = 1; i < N.length - 1; i++) { const q = N[i]; if (!joint(q)) continue; const a = unit(sub(q.p, N[i - 1].p)), b = unit(sub(N[i + 1].p, q.p)); if (dot(a, b) < 0.998) cor.push({ i, a, b }); else q.n = right(unit(add(a, b))).map((v) => v * sg); }
  for (const c of cor) { const na = right(c.a).map((v) => v * sg), nb = right(c.b).map((v) => v * sg), g = 1 + dot(na, nb); if (g < 0.08) return { bad: lay.over.find(Boolean) || 'the two runs beside the landing stand against each other there, with nothing between them', N, marks }; c.m = [(na[0] + nb[0]) / g, (na[1] + nb[1]) / g]; N[c.i].cor = c; }
  const put = (q, th) => { q.th = th; if (q.cor) return add(q.p, q.cor.m, th); return add(q.p, q.n, th); };
  N.forEach((q, i) => { const th = thick(q.s) , o0 = put(q, th + base), i0 = put(q, base); q.th = th; let e = [0, 0], w = right(q.n).map((v) => -v * sg), k = [0, 0]; if (!q.cor) for (const [c, g] of [[prev(cor, i), 1], [next(cor, i), -1]]) if (c) { const far = Math.abs(N[i].d - N[c.i].d), oth = g > 0 ? next(cor, c.i) : prev(cor, c.i), most = oth ? Math.abs(N[oth.i].d - N[c.i].d) : 1e9, al = (y) => { const Z = Math.min(most, 3 * Math.abs(y) + 2); return far < Z ? y * dot(c.m, g > 0 ? c.b : c.a) * (1 - far / Z) : 0; }; e = add(e, w, al(th + base)); k = add(k, w, al(base)); } q.o = add(o0, e); q.i = base ? add(i0, k) : q.p; });
  let bad = null; for (let i = 1; i < N.length && !bad; i++) { const v = sub(N[i].p, N[i - 1].p), a = sub(N[i].o, N[i - 1].o), l = len(v), d0 = sub(N[i - 1].o, N[i - 1].i), d1 = sub(N[i].o, N[i].i), folded = [d0, d1].some((d) => crs(d, sub(N[i].i, N[i - 1].i)) * crs(d, sub(N[i].o, N[i - 1].o)) < -1e-9) || Math.abs(crs(sub(N[i].o, N[i - 1].i), sub(N[i].i, N[i - 1].o))) < 0.45 * N[i].th * (len(sub(N[i].i, N[i - 1].i)) + len(a));      // turned over, or pinched to half its thickness
    if (l > 1e-6 && (dot(a, v) < 0.02 * l * l || folded)) bad = N[i].land != null || N[i - 1].land != null || N[i].cor || N[i - 1].cor ? lay.over.find(Boolean) || 'the runs beside the landing are too close together' : N[i].fl && !N[i].out ? `the turn at step ${N[i].fl.i0 + Math.max(1, Math.min(N[i].fl.n - 1, N[i].fl.step(N[i].t)))} is too tight` : 'its own line turns too tightly'; }
  // round a corner a face may also come back over itself further on
  for (const c of bad ? [] : cor) for (const k of ['o', 'i']) { const P = N.slice(Math.max(0, c.i - 9), c.i + 10).map((q) => q[k]).filter((p, i, all) => !i || len(sub(p, all[i - 1])) > 1e-6); for (let i = 1; i < P.length && !bad; i++) for (let j = i + 2; j < P.length; j++) { const a = P[i - 1], b = P[i], u = P[j - 1], v = P[j]; if (crs(sub(b, a), sub(u, a)) * crs(sub(b, a), sub(v, a)) < 0 && crs(sub(v, u), sub(a, u)) * crs(sub(v, u), sub(b, u)) < 0) { bad = lay.over.find(Boolean) || 'the runs beside the landing are too close together'; break; } } }
  return { N, marks, sg, bad };
}
const I6 = 5 / CELL, prev = (cor, i) => { let r = null; for (const c of cor) if (c.i < i) r = c; return r; }, next = (cor, i) => cor.find((c) => c.i > i) || null;
const spaced = (a, b, d) => { const m = Math.max(1, Math.ceil((b - a) / d - 1e-6)); return Array.from({ length: m }, (_, i) => a + (b - a) * i / m); };

// late: round the short inside of a turn it stays level, corner to corner, and climbs only from there: a wall turns there in one clean piece
// the nosing line along a side, over landings and all, as one eased line of s. floor: [height, ease] it comes down to and runs on at, before the first riser
export function noseLine(lay, marks, E, { floor = null, up = 0, ease = null, late = false } = {}) {
  const R = lay.R, V = []; let k0 = lay.flights[0].k0, k1 = 0;
  lay.flights.forEach((fl, i) => { const { s0 } = marks[i], v = fl.V.map(([t, z]) => [s0 + t, z]); if (i) { const T = R / fl.k0, p = V[V.length - 1], gap = s0 - p[0]; if (late && gap > 1 && gap < 3 * T && v.length > 1) { // level from corner to corner, near the height the upper flight starts at, so that it is nowhere low beside a step; it eases on the two flights, so that no part of the climb falls on the few inches between the corners
      const q = V[V.length - 2], r0 = q ? p[0] - q[0] : marks[i - 1].s1 - marks[i - 1].s0, r1 = v[1][0] - v[0][0], b0 = Math.min(5 * T, 0.45 * r0), b1 = Math.min(5 * T, 0.45 * r1), e = Math.min(0.3 * T, 0.4 * b0, 0.4 * b1), z = p[1] + 0.9 * R, m0 = q ? (p[1] - q[1]) / (p[0] - q[0]) : lay.flights[i - 1].k0, m1 = (v[1][1] - v[0][1]) / r1; V.pop(); V.push([p[0] - b0, p[1] - b0 * m0], [p[0] - e, z, e], [s0 + e, z, e]); v.splice(0, 1, [s0 + b1, v[0][1] + b1 * m1]); } else if (gap > T + 0.05) V.push([s0 - T, p[1]]); else { V.pop(); const q = V[V.length - 1], b = Math.min(3 * T, q ? (p[0] - q[0]) * 0.6 : 3 * T); V.push([p[0] - b, q ? p[1] - b * (p[1] - q[1]) / (p[0] - q[0]) : p[1] - b * fl.k0]); } } V.push(...(i ? v : v.length > 1 ? v.slice(1) : v)); });
  const W = V.filter((v, i) => i === V.length - 1 || !i || Math.abs((v[1] - V[i - 1][1]) / (v[0] - V[i - 1][0]) - (V[i + 1][1] - v[1]) / (V[i + 1][0] - v[0])) > 1e-6); W[W.length - 1][2] = Math.max(1e-3, Math.min(E, ease ?? E));
  // where the climb ends in a level, easing cuts the corner off and the line dips under its height: never by more than 2 in
  for (let i = 0; i < W.length; i++) { const v = W[i], k = i ? (v[1] - W[i - 1][1]) / (v[0] - W[i - 1][0]) : k0, d = k - (i < W.length - 1 ? (W[i + 1][1] - v[1]) / (W[i + 1][0] - v[0]) : k1); if (d > 1e-6) v[2] = Math.min(v[2] ?? E, 2 * 16 / 3 / d); }
  if (floor) { const z0 = lay.flights[0].h0 + R, x = (floor[0] - up - z0) / k0, lim = W[0][0]; if (x < lim - 0.5) { W.unshift([x, floor[0] - up, floor[1]]); k0 = 0; } }
  return slopes(W, k0, k1, E);
}

// where a free line is divided: no chord more than 1/50 in off, th cells to the side of it
const stations = (line, th) => { const L = line.L, S = [0]; while (S[S.length - 1] < L - 1e-6) { const v = S[S.length - 1], k = Math.abs(line.at(v + 0.2).k), y = Math.min(I_(5), k > 1e-6 ? Math.sqrt(8 * I_(0.02) / (k * (1 + k * th))) : 9, k > 1e-6 ? 0.12 / k : 9); S.push(v + Math.max(I_(0.8), y) > L - I_(0.4) ? L : v + Math.max(I_(0.8), y)); } return S; };
// a wall that runs on from the pole of a tight spiral: it grows out of the pole, no wider than it is there, and goes its own way over the floor at one height
function wing(lay, x, sg, s, pole, no) {
  const f0 = lay.flights[0], st = lay.pl.at0, want = +s.thick || 8, up = +(s.on.up ?? s.up) || 36, name = `the ${SIDE[x]} side wall`, d = f0.way(0).map((v) => -v), W = (q) => [st.x + st.u[0] * q[0] + st.v[0] * q[1], st.y + st.u[1] * q[0] + st.v[1] * q[1]], P = s.on.pts.map(W), O = pole.at, shut = P.length > 3 && len(sub(P[0], P[P.length - 1])) < 0.05;
  const near = I_(12); while (P.length > 1 && (len(sub(P[0], O)) < near || dot(sub(P[0], O), d) < I_(2)) && len(sub(P[0], O)) < 2 * near) P.shift(); if (shut) P[P.length - 1] = [...O]; const line = curveOf([O, ...P], { d0: d }); if (!line) return;
  for (const q of [1, 0.85, 0.7, 0.55, 0.4, 0.3]) { const th = want * q, L = line.L, a = Math.min(I_(th), 1.8 * pole.r), thick = (v) => lerp(a, I_(th), Math.min(eased((v - I_(lay.M.lead)) / I_(18)), shut ? eased((L - v) / I_(18)) : 1));
    const N = stations(line, I_(th)).reverse().map((v) => { const c = line.at(v), n = right(c.d).map((z) => -z * sg), t = thick(v); return { p: add(c.p, n, -t / 2), i: add(c.p, n, -t / 2), o: add(c.p, n, t / 2), n, th: t, s: -v, on: v, out: true }; });
    if (N.some((q2, i) => i && [['i', 'i'], ['o', 'o']].some(([k]) => dot(sub(q2[k], N[i - 1][k]), sub(add(q2.p, q2.n, q2.th / 2), add(N[i - 1].p, N[i - 1].n, N[i - 1].th / 2))) <= 0))) continue;
    lay.wing[x] = { N, marks: [], sg, on: { L, closes: false, shut }, past: 0, thick: th, end: th, top: () => up, under: () => 0, spec: s, back: +s.back?.thick || 0, x, name: `${SIDE[x][0].toUpperCase() + SIDE[x].slice(1)} side wall`, s0: -L, s1: 0, round: s.end !== 'square', meet: true, pole }; return; }
  lay.notes.push(`${cap1(name)} cannot run on from the pole: its line turns too tightly.`);
}

// ---------- a side wall ----------
function wall(lay, x, sg, s, base, no, ctx) {
  const M = lay.M, I = (v) => v / CELL, f0 = lay.flights[0], fz = lay.flights[lay.flights.length - 1], T = f0.T, want = +s.thick || 8, back = +s.back?.thick || 0, round = s.end !== 'square', name = `the ${SIDE[x]} side wall`;
  if (!(want >= 0.5 && want <= 48)) return no(`A side wall is between ½ and 48 in thick: ${name} is ${inches(want)}.`); if (!(+s.up > 0 || s.up == null)) return no(`${name[0].toUpperCase() + name.slice(1)} needs a height above the nosings.`);
  let r = null, th = want, last = '';
  for (const q of [1, 0.85, 0.7, 0.55, 0.4, 0.3, 0.2, 0.12]) {
    th = want * q; if (th < Math.min(1, want)) break; const end = (s.thickEnd ?? want) * q, on = s.on?.pts?.length > 1 ? s.on : null, past = Math.max(M.lead + (on || !round ? 0 : end / 2 + 0.05), +s.past || 0) , ln = 4 * T;
    const thick = (v) => I(lerp(end, th, on ? 1 : eased((v + I(past)) / (ln + I(past))))) ;
    let line = null, On = null;
    if (on) {      // it leaves the foot the way it stands there, in one line, and follows the points: its middle runs through them
      const t0 = -I(past), h = 1e-4, p = f0.face(t0, sg), d = unit(sub(f0.face(t0 - h, sg), f0.face(t0 + h, sg))), n = right(d).map((v) => -v * sg), th0 = I(th) / 2 + base, c0 = add(p, n, th0), st = lay.pl.at0, W = (q) => [st.x + st.u[0] * q[0] + st.v[0] * q[1], st.y + st.u[1] * q[0] + st.v[1] * q[1]];
      let P = on.pts.map(W); const foot = f0.face(0, sg), c1 = add(foot, n, th0), near = I(Math.max(12, 1.5 * th)); let closes = len(sub(P[P.length - 1], P[0])) < 0.05 && P.length > 3; while (P.length > 1 && (len(sub(P[0], c1)) < near || dot(sub(P[0], c0), d) < I(2)) && len(sub(P[0], c1)) < 2 * near) P.shift(); if (closes) P[P.length - 1] = add(add(c1, d, -I(6)), n, I(th) * 0.55);      // it runs into the side of the wall, and is cut to it
      const a = f0.face(t0 - 0.05, sg), b = f0.face(t0 - 0.1, sg), da = unit(sub(a, p)), db = unit(sub(b, a)), kF = Math.asin(clamp(crs(da, db), -1, 1)) / 0.05, kC = kF / (1 + kF * dot(right(d), n) * -th0 || 1);
      line = curveOf([c0, ...P], { d0: d, k0: Math.abs(kC) < 1 ? kC : 0 }); if (!line) return no(`The line ${name} runs on along has no length.`);
      const L = line.L;
      if (!closes) { const e = line.at(L).p; for (let q = 0; q < L * 0.6; q += I(4)) if (len(sub(line.at(q).p, e)) < I(th)) { closes = true; break; } }
      const S = stations(line, I(th));
      On = S.slice(1).reverse().map((v) => { const q = line.at(v), m = right(q.d).map((z) => -z * sg); return { p: add(q.p, m, -th0), n: m, s: t0 - v, on: v, out: true }; }); On.L = L; On.closes = closes;
    }
    r = offset(lay, sg, thick, { from: -I(past), on: On, base }); if (!r.bad && back) { const e = r.N.some((q, i) => { if (!i) return false; const u = r.N[i - 1], g = (z) => add(z.i, sub(z.o, z.i), 1 + I(back) / z.th), v = sub(q.p, u.p); return len(v) > 1e-6 && (dot(sub(g(q), g(u)), v) <= 0 || [u, q].some((z) => len(sub(q.o, u.o)) > 1e-6 && Math.abs(crs(unit(sub(z.o, z.i)), unit(sub(q.o, u.o)))) < 0.3)); }); if (e) r.bad = 'there is no room for its lining'; }
    if (!r.bad) { r.past = I(past); r.on = On; r.thick = th; r.end = end; break; } last = r.bad;
  }
  if (!r || r.bad || th < Math.min(1, want)) return no(`There is no room for ${name}, ${inches(want)} thick: ${last || 'no room'}. Make it thinner, leave it out, or give the turn more room.`);
  if (th < want - 1e-6) lay.notes.push(`${name[0].toUpperCase() + name.slice(1)} is ${inches(th)} thick, not ${inches(want)}: the turn leaves no more room.`);
  // ----- its height -----
  const up = +s.up || 36, on = r.on, sz = r.marks[lay.flights.length - 1].s1, E = Math.min(3.2 * T, 9), s1 = sz + fz.e, z0 = -r.past, far = on ? on.L : 0, dip = up + R0(lay) - f0.k0 * r.past, hF = s.endUp ?? (on ? on.up ?? s.on.up ?? up : dip < 0.5 * up ? 0.5 * up : null);      // a low wall that runs far past the foot levels off, and never comes down to the floor
  const lvl = on ? Math.max(1, hF) : null;
  let top = null; r.under = squareUnder(lay, r); const room = () => r.N.every((q) => r.under(q) <= top(q.s) - Math.min(3, up, hF ?? up) * 0.6);
  // the longer it takes to ease into its height at the foot the finer its line; it takes less where the underside would come through
  for (const soft of [1, 0.7, 0.5, 0.35, 0.22, 0.12]) { const N = noseLine(lay, r.marks, E, { up, late: lay.pl.build.rail?.[x]?.hold !== 'brackets', floor: on ? [lvl, soft * Math.min(3.6 * T, Math.max(1.5 * T, far * 0.7))] : null, ease: Math.max(0.2, fz.e * (ctx.guards?.length ? 0.95 : 1.5)) }); top = (v) => N(v) + up;
  if (on) { const d = (+(s.on.up ?? lvl) || lvl) - lvl, t0 = top, a = z0; if (Math.abs(d) > 1e-6) top = (v) => t0(v) + d * eased((a - v) / Math.max(far, 0.1)); const a0 = top(z0 - far), want0 = +(s.on.up ?? lvl) || lvl, d0 = want0 - a0; if (Math.abs(d0) > 0.02) { const t2 = top; top = (v) => t2(v) + d0 * eased(((a + 2 * T) - v) / (far + 2 * T)); } }
  else if (hF != null) { const d = +hF - top(z0), k = f0.k0, l = soft * clamp(Math.max(3 * Math.abs(d) / k, 4.5 * T), 0.5, Math.max(1.5 * T, 0.8 * (r.marks[0].s1 - z0))), t0 = top; top = (v) => t0(v) + d * Math.max(0, 1 - (v - z0) / l) ** 3; }
    if (room()) break; }
  // the guard of the floor above, when one stands within reach of the end: level with it and square to it
  r.meet = null; for (const g of ctx.guards || []) { const e = r.N[r.N.length - 1], c = mix(e.i, e.o, 0.5), z = g.v.filter((q) => len(sub(q, c)) < 5); if (z.length) { const h = Math.max(...z.map((q) => q[2])) - lay.pl.rise; if (h > 12 && h < 72) { const d = h - up, t0 = top; top = (v) => t0(v) + d * eased((v - (s1 - 4 * T)) / (4 * T)); r.meet = g; } } }
  r.top = top; r.spec = s; r.back = back; r.x = x; r.name = `${SIDE[x][0].toUpperCase() + SIDE[x].slice(1)} side wall`; r.s0 = z0 - far; r.s1 = s1; r.round = round;
  if (!room()) return no(`${name[0].toUpperCase() + name.slice(1)} comes down to nothing at its foot: give it more height there.`);
  lay.side[x] = r;
}
// the underside at a node of a side: that of the flight, or of the landing
export const under = (lay) => (q) => (q.out || q.foot ? 0 : Math.max(0, q.land != null ? (q.et != null ? lay.flights[q.land].under(q.et) : lay.lands[q.land].level) : q.fl.under(q.t)));
// the underside of a wall or a stringer, at either face of it: k 0 the inner one, 1 the outer, or a place between them. Beside a corner its nodes are fanned out, so each face is measured where it stands itself: level lines run square across.
// The inside of a turn is short on the outer face: there the underside waits, level, from where the outer corner stands to where it stands on the other leg, and only then climbs on, easing back to that of the steps. It is never higher than that, so no edge of a step shows
export function squareUnder(lay, r) {
  const at = under(lay), C = r.N.filter((q) => q.cor), last = r.marks.length - 1; if (!C.length) return at;
  const H = (s) => { for (let i = 0; i <= last; i++) { const { s0, s1 } = r.marks[i], fl = lay.flights[i], b = lay.flights[i - 1]; if (i && s < s0) return b.through ? b.under(b.L + (s - r.marks[i - 1].s1)) : lay.lands[i - 1].level; if (s <= s1 || i === last) return fl.under(s - s0); } }, T = lay.flights[0].T, end = r.marks[last].s1;
  const Z = C.map((q) => { const w = Math.max(0, len(sub(q.o, q.p)) * dot(unit(sub(q.o, q.p)), q.cor.b)); return { a: q.s - w, b: q.s + w }; }).filter((z) => z.b - z.a > 1e-6); let less = () => 0;
  Z.forEach((z, i) => { const was = less, V = (s) => Math.max(0, H(s)) - was(s), low = Math.min(V(z.a), V((z.a + z.b) / 2), V(z.b)), far = Z[i + 1] ? Math.min(3 * T, Math.max(T, Z[i + 1].a - z.b)) : 3 * T, l = Math.max(0.5 * T, Math.min(far, 0.8 * (end - z.b))); less = (s) => { if (s <= z.a) return was(s); const u = clamp((s - z.b) / l, 0, 1); return was(s) + (V(s) - low) * (1 - u * u * (3 - 2 * u)); }; });
  return Object.assign((q, k = 0) => { if (q.out || q.foot) return 0; if (q.cor) return Math.max(0, H(q.s) - less(q.s)); const w = right(q.n).map((v) => -v * r.sg), d = dot(sub(k ? mix(q.i || q.p, q.o, k) : q.i || q.p, q.p), w), a = C.filter((c) => c.s <= q.s).pop(), b = C.find((c) => c.s > q.s), s = clamp(q.s + d, a ? a.s : -Infinity, b ? b.s : Infinity); return Math.max(0, (Math.abs(d) < 1e-6 ? at(q) : H(s)) - less(s)); }, { fan: true });
}

// ---------- a handrail: the line of its middle, and its height ----------
export const PROFS = { round: [1.5, 1.5], oval: [2, 1.25], flat: [2, 0.375], drawn: [2, 2] };
export const profOf = (p = {}) => { const k = PROFS[p.k] ? p.k : 'round', w = +p.w || PROFS[k][0], h = k === 'round' ? w : +p.h || PROFS[k][1]; if (k === 'drawn' && p.pts?.length > 2) { const X = p.pts.map((q) => q[0]), Y = p.pts.map((q) => q[1]); return { k, w: Math.max(...X) - Math.min(...X), h: Math.max(...Y) - Math.min(...Y), pts: p.pts.map((q) => [q[0] - (Math.max(...X) + Math.min(...X)) / 2, q[1] - Math.max(...Y)]) }; } return { k: k === 'drawn' ? 'oval' : k, w, h }; };
const R0 = (lay) => lay.R, T0 = (lay) => lay.flights[0].T;
function railing(lay, x, sg, q, no) {
  const M = lay.M, I = (v) => v / CELL, s = lay.side[x], P = profOf(q.prof), off = +(q.off ?? 1.5), hold = q.hold || (s ? 'brackets' : 'posts'), name = `the ${SIDE[x]} handrail`, Up = name[0].toUpperCase() + name.slice(1);
  if (!lay.pl.build.side?.[x] && hold !== 'posts') return no(hold === 'top' ? `${Up} is to sit on top of a side wall, and there is none on that side. Give it posts, or put up the wall.` : `${Up} is to hang on brackets, and there is no side wall there to hold them. Give it posts, or put up the wall.`);
  const pole = lay.poles.find((p) => p.side === x); if (lay.pl.build.side?.[x] && !s && !pole) return; if (q.end === 'wall' && !s) lay.notes.push(`${Up} ends straight: there is no side wall for it to turn back to.`);
  if (hold === 'brackets' && off < 0.5) return no(`${Up} leaves no room for a hand: keep it at least ½ in clear of the wall.`);
  const face = s ? I(M.ts) : 0, top = hold === 'top' && !!s, inn = top ? null : I(off) + I(P.w) / 2 - face, r = top ? { N: s.N.map((n) => ({ ...n, o: mix(n.i, n.o, 0.5) })), marks: s.marks, sg } : offset(lay, sg, () => -inn, { from: s ? -s.past : -I(M.lead) });
  if (r.bad) return no(`There is no room for ${name}: ${r.bad}.`);
  for (let i = 1; i < r.N.length - 1; i++) if (r.N[i].cor) { const a = unit(sub(r.N[i].o, r.N[i - 1].o)), b = unit(sub(r.N[i + 1].o, r.N[i].o)); if (dot(a, b) < -0.65) return no(`There is no room for ${name} beside the landing: it would have to turn straight back. Move the runs apart there, or leave it out.`); }
  const E = 2.6 * lay.flights[0].T, fz = lay.flights[lay.flights.length - 1], N = noseLine(lay, r.marks, E, { ease: Math.max(0.2, fz.e * 0.9) }), up = +(q.up ?? 36);
  if (!top) { const w = lay.flights.map((fl) => Math.min(...fl.st.map((t) => fl.half(t)[0] + fl.half(t)[1]))); if (inn > Math.min(...w)) return no(`${Up} stands further in than the stair is wide.`); }
  // on a wall's top that climbs while it turns, the top is a little warped: the rail lies on its highest side. Where it stands almost upright (over 80 degrees) it is moved up along it, a sixth of an inch off the wall
  const lift = (v) => { let i = r.N.findIndex((n) => n.s > v); if (i < 0) i = r.N.length - 1; let q = 0, G = 0; for (let j = Math.max(1, i - 1); j <= Math.min(r.N.length - 1, i + 1); j++) { const a = r.N[j - 1], b = r.N[j]; q = Math.max(q, Math.abs(Math.atan2(crs(a.n, b.n), a.n[0] * b.n[0] + a.n[1] * b.n[1]))); if (a.i && b.i) G = Math.max(G, (s.top(b.s) - s.top(a.s)) / (len(sub(mix(a.i, a.o, 0.5), mix(b.i, b.o, 0.5))) * CELL || 1)); } const g = Math.abs(s.top(v + 0.1) - s.top(v - 0.1)) / 0.2 / CELL; return 0.002 + Math.max(Math.min(0.12, 0.4 * P.w * g * q), Math.min(0.4, 0.72 * P.w * q * Math.max(0, G - 2.5))) + Math.min(2, 0.6 * Math.max(0, G - 6)); };
  r.z = top ? (v) => s.top(v) + P.h + lift(v) : (v) => N(v) + up; r.P = P; r.spec = q; r.hold = hold === 'top' && !s ? 'brackets' : hold; r.x = x; r.wall = s; r.inn = inn;
  // close round a pole it climbs too steeply to ease level within the last step: it ends there
  // on the inside of a very tight turn the top of a wall stands up like a face, and a rail along it does too: it can be made, and past 75 degrees, a ladder, that is said
  if (top) for (let i = 1; i < s.N.length; i++) { const a = s.N[i - 1], b = s.N[i]; if (!a.i || !b.i || (a.h ?? 1) < 1 || (b.h ?? 1) < 1) continue; const z = s.top(b.s) - s.top(a.s), d = len(sub(mix(a.i, a.o, 0.5), mix(b.i, b.o, 0.5))) * CELL; if (z > 0.05 && z > 3.73 * d) { lay.notes.push(`${Up} stands at ${Math.round(Math.atan2(z, d) * 57.296)} degrees on top of the wall, steeper than a ladder: the turn is too tight there. Hang it on brackets, or bend the line less.`); break; } }
  { const f = lay.flights[lay.flights.length - 1], h = top ? 0 : f.half(f.L)[sg < 0 ? 0 : 1] - inn; if (!top && (1 - sg * f.bend(f.L) * h) * T0(lay) * CELL < 8) r.steep = r.marks[r.marks.length - 1].s1; }
  r.up = up; r.name = Up.slice(4)[0].toUpperCase() + Up.slice(5); lay.rail[x] = r;
}

const inPoly = ([x, y], r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y) && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
// how far along a rail a place is, in inches, and back
function alongRail(r) { const A = [0]; for (let i = 1; i < r.N.length; i++) A.push(A[i - 1] + len(sub(r.N[i].o, r.N[i - 1].o)) * CELL); const at = (K, v, V) => { let i = K.findIndex((k) => k > v); if (i < 0) i = K.length - 1; i = Math.max(1, i); return lerp(V[i - 1], V[i], clamp((v - K[i - 1]) / (K[i] - K[i - 1] || 1), 0, 1)); }, S = r.N.map((n) => n.s); return { of: (s) => at(S, s, A), s: (a) => at(A, a, S), p: (s) => [0, 1].map((k) => at(S, s, r.N.map((n) => n.o[k]))) }; }
// where posts stand under a rail: [how far along it, on what height]. As far apart as was asked, one to a tread at most; asked for closer than a tread is deep they are balusters
export function postsAt(lay, r, sg) {
  const rad = 0.5, I = (x) => x / CELL, R = lay.R, nt = I(lay.M.nose), S = [], want = clamp(+r.spec.every || 36, 2 * rad + 1, 96), every = Math.max(I(6), I(want)), deep = (fl, i) => { const t = (fl.ts[i] + fl.ts[i + 1]) / 2 - nt, h = fl.half(t)[sg < 0 ? 0 : 1] - r.inn; return (1 - sg * fl.bend(t) * h) * (fl.ts[i + 1] - fl.ts[i]) * CELL; };
  if (want < 0.75 * lay.flights[0].T * CELL) return balusters(lay, r, want, rad, deep);
  lay.flights.forEach((fl, fi) => { const s = r.marks[fi].s0, ok = []; for (let i = 0; i < fl.n - 1; i++) if (deep(fl, i) > Math.max(2 * rad + 0.35, R / 1.7)) ok.push([s + (fl.ts[i] + fl.ts[i + 1]) / 2 - nt, fl.h0 + (i + 1) * R]);
    let at0 = -1e9; ok.forEach((o, i) => { if (o[0] - at0 >= every - fl.T * 0.5 || i === ok.length - 1) { if (i === ok.length - 1 && o[0] - at0 < fl.T * 0.9 && at0 > -1e8) return; S.push(o); at0 = o[0]; } });
    const l = lay.lands[fi]; if (l) { const a = r.marks[fi].s1, b = r.marks[fi + 1].s0, g = b - a, m = Math.floor(g / every); for (let j = 1; j <= m; j++) S.push([a + g * j / (m + 1), l.top]); } if (fl.last && fl.e > I(2)) S.push([r.marks[fi].s1 + Math.max(fl.e / 2, I(1)), fl.top]); });
  return S;
}
// on every tread as many as it takes, alike; round a landing, and where the treads are slim, evenly between those. Each stands whole on one step, clear of the one above it
function balusters(lay, r, want, rad, deep) {
  const { M, R, pl } = lay, W = alongRail(r), I = (x) => x / CELL, back = Math.max(M.nose, 0), front = Math.max(M.nose, 0.1), T = [], Z = lay.flights[lay.flights.length - 1], P = [...pl.steps, ...pl.landings, { top: Z.top, poly: [Z.edge[0](Z.L), Z.edge[1](Z.L), Z.edge[1](Z.L + Z.e), Z.edge[0](Z.L + Z.e)] }];
  const stands = (s, m) => { const p = W.p(s), z = r.z(s) - r.up, lv = (q) => { let h = null; for (const x of P) if (x.top < z + 2.2 * R && x.top > z - 2.2 * R && inPoly(q, x.poly) && (h == null || x.top > h)) h = x.top; return h; }, h = lv(p); if (h == null) return null; for (let k = 0; k < 12; k++) { const u = [Math.cos(Math.PI * k / 6), Math.sin(Math.PI * k / 6)], a = lv(add(p, u, I(rad + 0.06))), b = lv(add(p, u, I(rad + 0.06 + m))); if (a == null || a < h - 0.01 || (b != null && b > h + 0.01)) return null; } return h; };
  lay.flights.forEach((fl, fi) => { const s0 = r.marks[fi].s0, L = []; T.push(L);
    for (let i = 0; i < fl.n - 1; i++) { const g = deep(fl, i), lo = -back + rad + 0.1, hi = g - front - rad - 0.1; if (hi <= lo) continue; let m = Math.max(1, Math.ceil(g / want - 0.002)); while (m > 1 && (m - 1) * g / m > hi - lo + 1e-6) m--; const mid = (lo + hi) / 2, D = fl.ts[i + 1] - fl.ts[i]; for (let j = 0; j < m; j++) L.push({ s: s0 + fl.ts[i] + D * (mid + (j - (m - 1) / 2) * g / m) / g, z: fl.h0 + (i + 1) * R, one: m === 1 }); }
    for (let i = 1; i < L.length - 1;) if (L[i].one && W.of(L[i + 1].s) - W.of(L[i - 1].s) <= want) L.splice(i, 1); else i++; });
  const A = T.flat().filter((q) => Math.abs((stands(q.s, back) ?? -99) - q.z) < 0.02).map((q) => [q.s, q.z]), S = [], z = lay.flights[lay.flights.length - 1], end = r.marks[r.marks.length - 1].s1;
  if (z.e > I(2)) { const a = end - I(back) + I(rad + 0.1), b = end + z.e - I(rad + 0.4), from = A.length ? A[A.length - 1][0] : a; for (let s = Math.max(a, Math.min(b, from + I(want))); s <= b + 1e-9; s += I(want)) A.push([s, z.top]); }
  // where two are still too far from each other: evenly if every one of them finds its place there, else each as far on as it may
  A.forEach((q, i) => { if (i) { const a = W.of(A[i - 1][0]), l = W.of(q[0]) - a, m = Math.ceil(l / want - 0.002), fit = []; for (let j = 1; j < m; j++) { const s = W.s(a + l * j / m), h = stands(s, front); if (h != null) fit.push([s, h]); }
    if (fit.length < m - 1) { fit.length = 0; for (let o = a; W.of(q[0]) - o > want + 0.05;) { let hit = null; for (let d = want; d > 2 * rad + 0.5 && !hit; d -= 0.2) { const h = stands(W.s(o + d), front); if (h != null) hit = [d, h]; } for (let d = want + 0.2; o + d < W.of(q[0]) - 2 * rad - 0.5 && !hit; d += 0.2) { const h = stands(W.s(o + d), front); if (h != null) hit = [d, h]; } if (!hit) break; o += hit[0]; if (W.of(q[0]) - o < 2 * rad + 0.4) break; fit.push([W.s(o), hit[1]]); } } S.push(...fit); } S.push(q); });
  return S;
}
// the widest opening between two of them, in inches
export function betweenPosts(lay, r, sg) { const S = postsAt(lay, r, sg), W = alongRail(r), A = S.map((q) => W.of(q[0])); let w = S.length > 1 ? 0 : Infinity; for (let i = 1; i < A.length; i++) w = Math.max(w, A[i] - A[i - 1] - 1); return w; }

// ---------- does it run into itself ----------
const apart = (A, B, e) => { for (const P of [A, B]) for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], nx = b[1] - a[1], ny = a[0] - b[0], l = Math.hypot(nx, ny); if (l < 1e-7) continue; let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity; for (const p of A) { const v = (p[0] * nx + p[1] * ny) / l; if (v < a0) a0 = v; if (v > a1) a1 = v; } for (const p of B) { const v = (p[0] * nx + p[1] * ny) / l; if (v < b0) b0 = v; if (v > b1) b1 = v; } if (a1 < b0 + e || b1 < a0 + e) return true; } return false; };
function meets(lay, no) {
  const Z = [], M = lay.M, R = lay.R, push = (P, lo, hi, s, kind, what) => { const X = P.map((p) => p[0]), Y = P.map((p) => p[1]); Z.push({ P, lo, hi, s, kind, what, b: [Math.min(...X), Math.min(...Y), Math.max(...X), Math.max(...Y)] }); };
  let at = 0; for (const fl of lay.flights) { for (let i = 0; i < fl.n; i++) { const a = fl.ts[i] - I_(M.nose), b = i < fl.n - 1 ? fl.ts[i + 1] : fl.L + fl.e, z = fl.h0 + (i + 1) * R, lo = M.strings ? (M.rt || M.lining ? z - R - M.tt : z - M.tt - 0.25) : Math.max(0, fl.under(Math.max(0, a))); if (b - a < 1e-6) continue; const st = [a, ...fl.st.filter((t) => t > a + 1e-6 && t < b - 1e-6 && (y1(fl) || fl.bend(t))), b], step = Math.max(1, Math.ceil(st.length / 3)); let u = 0; while (u < st.length - 1) { const v = Math.min(st.length - 1, u + step), p = st[u], q = st[v]; push([fl.edge[0](p), fl.edge[1](p), fl.edge[1](q), fl.edge[0](q)], lo, z, at + p, 'step', fl.i0 + i + 1); u = v; } } at += fl.L + 6; }
  for (const l of lay.lands) push(l.ring, l.level, l.top, 1e6 + l.k, 'land', l.k + 1);
  for (const x of ['l', 'r']) for (const [w, kind] of [[lay.side[x], 'wall'], [lay.wing[x], 'wall'], [lay.side[`string-${x}`], 'string'], [lay.rail[x], 'rail']]) if (w) { const N = w.N, tall = (n) => (kind === 'wall' ? w.top(n.s) : kind === 'rail' ? w.z(n.s) : nose(lay, w, n) + 2), low = (n) => (kind === 'rail' ? w.z(n.s) - 3 : Math.min(w.under(n), w.under(n, 1))), g = 3; for (let i = 0; i < N.length - 1;) { let j = Math.min(N.length - 1, i + g); for (let k = i; k < j; k++) if ((k > i && (N[k].cor || N[k].land != null)) || !N[k].out !== !N[k + 1].out) { j = Math.max(i + 1, k); break; } const a = N[i], b = N[j], w0 = kind === 'rail' ? 0.12 : 0, A = (n) => (w0 ? add(n.o, n.n, -w0) : n.i || n.p), O = (n) => (w0 ? add(n.o, n.n, w0) : w.back ? add(n.i, sub(n.o, n.i), 1 + w.back / CELL / n.th) : n.o), i0 = i, cut = () => { const F = []; for (let k = i0; k < j; k++) for (let h = 0; h < 4; h++) { const p = N[k], q = N[k + 1], f = h / 4, g1 = f + 0.25, lo = [low(p), low(q)], hi = [tall(p), tall(q)], v = (Y, t) => Y[0] + (Y[1] - Y[0]) * t; F.push({ P: [mix(A(p), A(q), f), mix(O(p), O(q), f), mix(O(p), O(q), g1), mix(A(p), A(q), g1)], lo: Math.min(v(lo, f), v(lo, g1)), hi: Math.max(v(hi, f), v(hi, g1)) }); } return F; }; push([A(a), O(a), O(b), A(b)], Math.min(low(a), low(b)), Math.max(tall(a), tall(b)), a.s, kind + x, kind === 'wall' ? `the ${SIDE[x]} side wall` : kind === 'rail' ? `the ${SIDE[x]} handrail` : `the ${SIDE[x]} stringer`); const z = Z[Z.length - 1]; z.cut = cut; z.n = a; z.e = b; z.i = i; z.j = j; z.w = w; i = j; } }
  const e = 0.04 / CELL * 2;
  for (let i = 0; i < Z.length; i++) for (let j = i + 1; j < Z.length; j++) {
    const a = Z[i], b = Z[j]; if (a.b[2] < b.b[0] || b.b[2] < a.b[0] || a.b[3] < b.b[1] || b.b[3] < a.b[1] || a.hi <= b.lo + 0.02 || b.hi <= a.lo + 0.02) continue;
    if (a.w && b.w && (a.w === b.w.wall || b.w === a.w.wall)) continue; if (a.kind === b.kind) { if (a.kind === 'step' && Math.abs(a.what - b.what) < 2) continue; if (a.w && (b.i - a.j < 1 || Math.abs(a.s - b.s) < 1.2)) continue; if ((a.w?.on?.closes || a.w?.on?.shut) && (a.n.on ?? 0) > a.w.on.L - 6 - a.w.thick / 3) continue; }
    else if (a.w && b.w && a.kind.slice(-1) === b.kind.slice(-1) && (Math.abs(a.s - b.s) < 6 || a.n.land != null || b.n.land != null)) continue;      // a wall and the rail or stringer on the same side of it
    else if ((a.kind === 'land') !== (b.kind === 'land') && !(a.n || b.n)?.out) { const z = a.kind === 'land' ? a : b, o = z === a ? b : a; if (o.kind === 'step' ? near(lay, z.what, o.what) : beside(lay, z.what, o.n) || beside(lay, z.what, o.e)) continue; }
    else if (a.kind !== 'land' && (a.kind === 'step' || b.kind === 'step')) { const o = a.kind === 'step' ? b : a, q = o === a ? b : a; if (o.n && !o.n.out && [o.n, o.e].some((n) => (n.fl && Math.abs(n.fl.i0 + n.fl.step(Math.max(0, n.t)) - q.what) < 3) || (n.land != null && near(lay, n.land + 1, q.what)))) continue; }
    if (apart(a.P, b.P, e)) continue;
    if (a.cut || b.cut) { const G = b.cut ? b.cut() : [b]; if (!(a.cut ? a.cut() : [a]).some((p) => G.some((q) => p.hi > q.lo + 0.02 && q.hi > p.lo + 0.02 && !apart(p.P, q.P, e)))) continue; }      // a long piece reaches lower at one end than at the other: look again in short ones
    const nm = (z) => (z.kind === 'step' ? `step ${z.what}` : z.kind === 'land' ? `landing ${z.what}` : `${z.what}${z.n?.out ? ' where it runs on' : z.n?.fl ? ` at step ${z.n.fl.i0 + Math.max(1, z.n.fl.step(Math.max(0, z.n.t)))}` : ''}`), [lo, hi] = a.lo < b.lo ? [a, b] : [b, a];
    return no(`The stair runs into itself: ${nm(hi)} would stand in ${nm(lo)}. Move the line apart there, or climb further before it passes.`);
  }
}
const I_ = (v) => v / CELL, near = (lay, k, step) => { const a = lay.flights[k - 1], n = a.i0 + a.n; return step >= n - 2 && step <= n + 2; }, beside = (lay, k, n) => n && (n.land === k - 1 || (n.fl && ((n.fl.k === k - 1 && n.t > n.fl.L - 3) || (n.fl.k === k && n.t < 3))));
const nose = (lay, w, n) => { w.N0 ||= noseLine(lay, w.marks, (w.soft || 2.6) * lay.flights[0].T); return w.N0(n.s); };

// how far the top edge of a wall is rounded over (inches), for a wall th thick
export const capRound = (w, th) => (w.spec.cap === 'round' ? th / 2 : w.spec.cap === 'flat' ? 0 : Math.min(1.5, th * 0.22));

// ---------- seen from above ----------
// everything the stair covers, its side walls and stringers with it, but not a wall that runs on past the foot. clear: so many inches more all along the sides
// from: { run, t }: only what lies from there on up (run: which flight, counted from 0)
export function outsideOf(pl, clear = 0, from = null) {
  const lay = layoutOf(pl), c = clear / CELL, z = lay.flights[lay.flights.length - 1], end = z.L + z.e, at = (q) => (q.land != null ? q.land * 1e5 + 9e4 + q.s / 1e3 : q.fl.k * 1e5 + q.t), sides = [];
  // the outermost line of each side, from the foot to the head: that of its wall, its stringer, or the ends of its treads
  for (const [x, sg] of [['l', -1], ['r', 1]]) {
    const w = lay.side[x], rl = lay.rail[x], wider = w && rl?.hold === 'top' ? Math.max(0, (rl.P.w - w.thick) / 2 + 0.05) / CELL : 0, N = (w ? plan(w) : (lay.side[`string-${x}`] || edgeOf(lay, sg)).N.map((q) => ({ ...q, a: q.p, b: q.o || q.p }))).filter((q) => !q.out), out = (q) => (c + wider ? add(q.b, wider && q.cor ? q.cor.m : q.n, c + wider) : q.b), foot = N.filter((q) => at(q) < 0), half = (q) => q.h != null && q.h < 0.999;
    const low = rl && pl.rise - (pl.slab ?? 12) < rl.up + lay.R + 6, way = z0(lay).way(0), on = N[0] && Math.max(6 / CELL, lay.side[x]?.on ? z0(lay).T : 0); if (low) foot.length = 0;      // under a floor so low that the handrail at the foot reaches into it, the opening is as long as the rails are, straight across
    const tip = N.filter((q) => half(q) && at(q) > (lay.flights.length - 1) * 1e5 + z.L / 2); sides.push({ N, foot: low ? [add(N[0].a, way, -on), add(out(N[0]), way, -on)] : [(sg < 0 ? z0(lay).pl : z0(lay).pr)[0], ...foot.reverse().map((q) => q.a)], out, head: [...tip.reverse().map((q) => q.a), ...(tip.length ? N.filter((q) => at(q) > at(tip[tip.length - 1])).map((q) => q.i) : [N[N.length - 1].a]), z.edge[sg < 0 ? 0 : 1](end)] });
  }
  // a tongue of floor left between two flights, or beside a wall, narrower than 8 in: nobody builds it, it goes with the opening
  const open = (r) => { const G = 8 / CELL; for (let go = 0; go < 6; go++) { let best = null; const n = r.length; const X = [...r, ...r].map((p) => p[0]), Y = [...r, ...r].map((p) => p[1]), S = X.map((x, i) => (i ? Math.sqrt((x - X[i - 1]) ** 2 + (Y[i] - Y[i - 1]) ** 2) : 0)); for (let i = 0; i < n; i++) { let a = 0, l = 0; const x0 = X[i], y0 = Y[i]; for (let k = 1; k < n - 2; k++) { const j = i + k, ux = X[j - 1] - x0, uy = Y[j - 1] - y0, vx = X[j] - x0, vy = Y[j] - y0; a += (ux * vy - uy * vx) / 2; l += S[j]; if (k < 2 || a > -0.02) continue; const m = Math.sqrt(vx * vx + vy * vy); if (m < G && l > 2.5 * m && -2 * a / l < G / 2 && (!best || -a > best.a)) best = { a: -a, i, k }; } } if (!best) return r; const s = r.filter((_, j) => { const d = (j - best.i + n) % n; return d === 0 || d >= best.k; }); if (s.length < 3 || !simple(s)) return r; const lost = difference([r], [s]).reduce((x, q) => x + ringArea(q), 0) > 1e-4 ? union([s, r]).filter((q) => ringArea(q) > 0) : null; if (lost && lost.length !== 1) return r; r = lost ? lost[0] : s; } return r; };      // (the end of a wall that the short way across would cut off stays in it)
  const clean = (r) => r.filter((p, i) => len(sub(p, r[(i + r.length - 1) % r.length])) > 1e-5), whole = (a, b) => { const S = sides.map((d) => [...(a === -Infinity ? d.foot : []), ...d.N.filter((q) => at(q) >= a - 1e-9 && at(q) <= b + 1e-9).map(d.out), ...(b === Infinity ? d.head : [])]); return orient(clean([...S[0], ...S[1].reverse()])); };
  const bot = from ? from.run * 1e5 + from.t : -Infinity, one = whole(bot, Infinity), R = lay.poles.map((p) => Array.from({ length: 48 }, (_, j) => [p.at[0] + (p.r + 0.01) * Math.cos(Math.PI * j / 24), p.at[1] + (p.r + 0.01) * Math.sin(Math.PI * j / 24)])); if (simple(one)) R.unshift(one);
  else {      // it passes over itself: pieces that turn by no more than a third of the way round, each a little into the next
    const cuts = [bot]; for (const fl of lay.flights) { let turn = 0; fl.st.forEach((t, i) => { if (i < 2 || t < 0) return; turn += Math.abs(fl.bend(t)) * (t - fl.st[i - 1]); if (turn > 2 && t < fl.L && fl.k * 1e5 + t > bot + 0.3) { turn = 0; cuts.push(fl.k * 1e5 + t); } }); if (!fl.last && fl.k * 1e5 + fl.L / 2 > bot + 0.3) cuts.push(fl.k * 1e5 + fl.L / 2); } const E = [...cuts, Infinity]; for (let i = 1; i < E.length; i++) { const f = E[i] === Infinity ? null : lay.flights[Math.floor(E[i] / 1e5)], t = f && E[i] - f.k * 1e5; R.push(whole(E[i - 1], f ? f.k * 1e5 + (f.st.find((v) => v > t + 0.3) ?? t) : Infinity)); }
  }
  // where the floor above is so low that a wall that runs on over the floor reaches into it, the opening goes along with that wall
  for (const x of ['l', 'r']) { const w = lay.side[x] || lay.wing[x]; if (!w?.on) continue; const t = lay.rail[x]?.hold === 'top' ? 1.25 * lay.rail[x].P.h + 0.6 : 0, wide = c + (t ? Math.max(0, (lay.rail[x].P.w - w.thick) / 2 + 0.05) / CELL : 0) + 0.01, N = plan(w), high = (q) => (t ? Math.max(w.top(q.s) + t, lay.rail[x].z(q.s) + 0.6) : w.top(q.s)) > pl.rise - (pl.slab ?? 12) - 0.5; for (let i = 0; i < N.length - 1; i++) { const p = N[i], q = N[i + 1]; if (!p.out || (!high(p) && !high(q))) continue; const r = [add(p.a, p.n, -wide), add(p.b, p.n, wide), add(q.b, q.n, wide), add(q.a, q.n, -wide)]; if (Math.abs(ringArea(r)) > 1e-6) R.push(orient(r)); } }
  return (R.length > 1 ? union(R).filter((r) => ringArea(r) > 1e-3 || ringArea(r) < -0.02) : R).map((r) => (ringArea(r) > 0 ? open(r) : r));
}
const z0 = (lay) => lay.flights[0];
const edgeOf = (lay, sg) => { const r = offset(lay, sg, () => 0, { from: 0 }); return r.N.length && r.N.every((q) => q.o) ? r : { N: lay.flights.flatMap((fl) => fl.st.map((t, i) => ({ p: (sg < 0 ? fl.pl : fl.pr)[i], n: right(fl.way(t)).map((v) => v * sg), s: t, fl, t })).filter((q) => q.t >= 0)) }; };
function simple(r) { const n = r.length, B = r.map((p, i) => { const q = r[(i + 1) % n]; return [Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[0], q[0]), Math.max(p[1], q[1])]; }); for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) { if (!i && j === n - 1) continue; const a = B[i], b = B[j]; if (a[2] < b[0] || b[2] < a[0] || a[3] < b[1] || b[3] < a[1]) continue; const p = r[i], q = r[i + 1], u = r[j], v = r[(j + 1) % n], d = sub(q, p), e = sub(v, u); if (crs(d, sub(u, p)) * crs(d, sub(v, p)) < -1e-12 && crs(e, sub(p, u)) * crs(e, sub(q, u)) < -1e-12) return false; } return true; }
// a wall's plan: its nodes with the two faces, drawn in to its rounded ends. a: the inner face, b: the outer one; q0, q1: the same as shares of its thickness
// how far a lining stands out sideways where a rounded end has left the share h of the wall: as thick, square to the round face, as everywhere
export const around = (w, th, h) => (h >= 1 ? w.back : Math.sqrt((th / 2 + w.back) ** 2 - (th / 2) ** 2 * (1 - h * h)) - th / 2 * h);
export function plan(w) { if (w.plan) return w.plan; const N = w.N.map((q) => ({ ...q, x0: 0 })), out = ends(w, N); return (w.plan = out.map((q) => { const v = sub(q.o, q.i), h = q.h ?? 1; return { ...q, a: add(q.i, v, (1 - h) / 2), b: add(q.i, v, (1 + h) / 2 + (w.back && h > WRAP ? around(w, q.th * CELL, h) / CELL / q.th : 0)) }; })); }
// the same at a place along the wall: towards a soft end the top rolls over more and more, until it goes round the end in one soft shoulder. s: along the stair, cells
const ROLL = 0.94, OVER = 34;
export const capAt = (w, th, s) => { const r = capRound(w, th); if (w.spec.end !== 'soft' || s == null) return r; const u = clamp(1 - ((s - w.s0) * CELL) / OVER, 0, 1), k = u * u * (3 - 2 * u); return r + Math.max(0, (th / 2) * ROLL - r) * k; };
// the ends of a wall: 'round' is half a circle in plan. Nodes are added so that it turns by no more than 15 degrees at a time. h: how much of the thickness is left there; d: how far from the end (cells)
export function ends(w, N) {
  if (!w.spec) return N; let out = N; const round = w.round; for (const z of [0, 1]) {
    if (z && w.meet) continue; if (!z && (w.on?.closes || w.on?.shut)) continue; const L = z ? [...out].reverse() : out, r = L[0].th / 2, e = round ? r : capRound(w, L[0].th * CELL) / CELL; if (!e) continue;
    const D = [0]; for (let i = 1; i < L.length; i++) D.push(D[i - 1] + len(sub(mix(L[i].i, L[i].o, 0.5), mix(L[i - 1].i, L[i - 1].o, 0.5)))); const at = (d) => { let i = 1; while (i < L.length - 1 && D[i] < d) i++; const u = clamp((d - D[i - 1]) / (D[i] - D[i - 1] || 1), 0, 1), a = L[i - 1], b = L[i], q = u > 0.5 ? b : a; return { ...q, cor: null, s: lerp(a.s, b.s, u), t: a.t != null && b.t != null ? lerp(a.t, b.t, u) : q.t, i: mix(a.i, b.i, u), o: mix(a.o, b.o, u), p: mix(a.p, b.p, u), th: lerp(a.th, b.th, u) }; };
    const m = round ? 8 : 4, R = []; if (!round) for (let j = 0; j <= m; j++) { const x = e * (1 - Math.cos(Math.PI / 2 * j / m)), q = at(x); q.xe = x; R.push(q); if (j === m) { L.forEach((n, i) => { if (D[i] > 1e-4 && D[i] < e - 1e-4) R.push({ ...n, xe: D[i] }); }); R.sort((a, b) => a.xe - b.xe); for (let i = R.length - 1; i > 0; i--) if (R[i].xe - R[i - 1].xe < 5e-3) R.splice(L.some((n) => n.p === R[i].p) ? i - 1 : i, 1); } } else for (let j = 0; j <= m; j++) { const a = Math.PI / 2 * j / m, q = at(e * (1 - Math.sin(a))); q.h = j === 0 ? 1 : j === m ? 0 : Math.cos(a); q.x = e * Math.sin(a); R.push(q); } if (round) R.reverse();
    out = [...R, ...L.filter((q, i) => D[i] > e + 1e-4)]; if (z) out.reverse();
  }
  return out;
}

// ---------- handles ----------
// a place of a run in the plan, with the height of the nosing line there: [x, y, z]. t, y in cells
export function pointAt(pl, run, t, y = 0) { const f = pl.frames[run], p = runPoint(f, t, y); return [p[0], p[1], f.h0 + pl.R + (f.L ? t / f.L * (f.n - 1) * pl.R : 0)]; }
// the place of the stair nearest p: { run, t, y, u (its share of the run), d (cells off the walking line), half: [l, r], in: is p on the stair there }
export function nearest(pl, p) {
  let best = null; for (const f of pl.frames || []) {
    let bt = 0, bd = Infinity; const n = Math.max(8, Math.ceil(f.L / 0.8)), D = (t) => { const q = runPoint(f, t); return (q[0] - p[0]) ** 2 + (q[1] - p[1]) ** 2; }; for (let i = 0; i <= n; i++) { const t = f.L * i / n, d = D(t); if (d < bd) { bd = d; bt = t; } }
    let a = Math.max(0, bt - f.L / n), b = Math.min(f.L, bt + f.L / n); for (let i = 0; i < 40; i++) { const c = a + (b - a) * 0.382, e = a + (b - a) * 0.618; if (D(c) < D(e)) b = e; else a = c; } const t = (a + b) / 2, q = runPoint(f, t), w = wayAt(f, t), v = sub(p, q), y = dot(v, right(w)), d = len(v), h = halfAt(f, t); if (!best || d < best.d) best = { run: f.k, t, y, u: f.L ? t / f.L : 0, d, half: h, in: y >= -h[0] && y <= h[1] && Math.abs(dot(v, w)) < 0.02 };
  }
  return best;
}
// the same free line with its length made `k` times as long about its start: what typing a tread does
export const stretched = (line, k) => ({ ...line, pts: line.pts.map(([a, b]) => [+(a * k).toFixed(6), +(b * k).toFixed(6)]) });
// points in the plan -> { x, y, a, line }: a line in its own frame, first point [0, 0], setting off along +a
export function lineFrom(P) { const c = curveOf(P), d = c.at(0).d, a = Math.atan2(d[1], d[0]), v = right(d); return { x: P[0][0], y: P[0][1], a, line: { pts: P.map((p) => { const q = sub(p, P[0]); return [+dot(q, d).toFixed(6), +dot(q, v).toFixed(6)]; }) } }; }
