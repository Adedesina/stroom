// stairfix.js: a landing put into a run, moved along it and taken out again, and what puts a stair right that the code speaks against (docs/geometry/STAIRS.md, section 6).
// Pure: a stair goes in, the `set` of a setStair comes out. The foot and the top stay where they are wherever the treads that leaves are deep enough; else the foot stays and the rest moves on.
import { RULES } from './rules.js';
import { stairPlan, runEnd, movedRuns, landingRuns, made, asRuns, overlapArea } from './stairs.js';
import { bendAt, curveOf, halfAt, widthsOf, runPoint, wayAt, layoutOf } from './stairline.js';
import { onArc } from './stairflow.js';
import { placed, stored, treadSet, widthSet } from './stairpull.js';
import { HAND, POSTS, WALL } from './stairkinds.js';
import { stairSense, isSpiral, riserMost } from './staircheck.js';
import { across, joined } from './stairslide.js';
import { bendWithin } from './stairbend.js';

const CELL = 6, dot = (a, b) => a[0] * b[0] + a[1] * b[1], right = (d) => [-d[1], d[0]], add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k], sub = (a, b) => [a[0] - b[0], a[1] - b[1]], len = (a) => Math.hypot(a[0], a[1]), turnBy = (a, b) => Math.atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1]), clamp = (x, a, b) => Math.max(a, Math.min(b, x)), r8 = (x) => Math.round(x * 8) / 8, r6 = (x) => +x.toFixed(6);
const FR = ['', '⅛', '¼', '⅜', '½', '⅝', '¾', '⅞'], say = (x) => { const e = r8(x), w = Math.floor(e), f = FR[Math.round((e - w) * 8)]; return `${w || !f ? w : ''}${f} in`; }, GOOD = RULES.stairTreadDefault.value, LEAST = RULES.stairTread.value;

// ---------- a landing in a run ----------
// the points of the piece of a curve from a to b: its own dots there, and as many between as it takes to be the same curve and to set off and arrive the same way
// (loose: a line that was eased anyway is described by as few dots as will do, that bend no more than it does or `loose`, see bends, lets them: few. hard: null where twelve do not do)
function piece(C, own, a, b, loose = false, hard = false) {
  if (loose) return few(C, a, b, { lim: loose, most: 12, any: !hard, joints: loose.joints, by: +hard > 1 ? hard : 1 }); let S = [a, ...own.filter((s) => s > a + 2.5 && s < b - 2.5), b]; if (S.length < 3) S = [a, (a + b) / 2, b];
  for (let i = 0; ; i++) { const P = S.map((s) => C.at(s).p), c = curveOf(P), off = Math.max(...Array.from({ length: 25 }, (_, j) => len(sub(c.at((c.L * j) / 24).p, C.at(a + ((b - a) * j) / 24).p)))), w = Math.max(...[[0, a], [c.L, b]].map(([s, t]) => Math.abs(turnBy(c.at(s).d, C.at(t).d)))); if (i > 6 || (off < 0.05 && w < 0.02)) return P; let k = 1; for (let j = 2; j < S.length; j++) if (S[j] - S[j - 1] > S[k] - S[k - 1]) k = j; S.splice(k, 0, (S[k] + S[k - 1]) / 2); }
}
// the fewest dots whose curve is the piece of C from a to b: at most 1½ in beside it, setting off and arriving the same way within two degrees, and bending no tighter, or no tighter than lim lets it. The ends stay; the dots between are shifted
// across the line until it fits best (least squares). most: no more dots than that; null where they do not do, or, with any, the nearest they come
function few(C, a, b, { by = 1, most = 12, any = false, off = 0.25, turn = 0.035, bent = 1.005, lim = null, joints = false } = {}) {
  const N = 32, ask = Array.from({ length: N + 1 }, (_, j) => C.at(a + ((b - a) * j) / N)), top = Math.max(...ask.map((q) => Math.abs(q.k))) * bent + 5e-4, TURN = 8, BEND = 12, near = Array.from({ length: 2 * N + 1 }, (_, j) => { const s = a + ((b - a) * j) / (2 * N); return lim ? [Math.max(Math.abs(C.at(s).k), lim(s / C.L, -1)), Math.max(Math.abs(C.at(s).k), lim(s / C.L, 1))] : [top, top]; });
  // where a bend sets in or ends at once, the dots stand closer
  const J = joints && Array.from({ length: 121 }, (_, j) => a + ((b - a) * j) / 120), M = J && [0]; if (J) { const K = J.map((s) => C.at(s).k), tv = K.reduce((t, k, j) => t + (j ? Math.abs(k - K[j - 1]) : 0), 0) || 1; for (let j = 1; j < 121; j++) { let t = 0; for (let i = Math.max(1, j - 8); i <= Math.min(120, j + 8); i++) t += Math.abs(K[i] - K[i - 1]) / 17; M.push(M[j - 1] + 1 / 120 + t / tv); } } const spot = (u) => { if (!J || u <= 0 || u >= 1) return a + (b - a) * u; let i = 1; while (i < 120 && M[i] < u * M[120]) i++; return J[i - 1] + ((u * M[120] - M[i - 1]) / (M[i] - M[i - 1] || 1)) * (J[i] - J[i - 1]); };
  const over = (c, j) => { const { k } = c.at((c.L * j) / (2 * N)); return Math.abs(k) - near[j][k > 0 ? 1 : 0]; }; let P = null;
  for (let n = by > 1 ? most - 2 * by : 3; n <= most; n += by) {
    const A = Array.from({ length: n }, (_, j) => C.at(spot(j / (n - 1)))), put = (x) => A.map((q, j) => (j && j < n - 1 ? add(q.p, right(q.d), x[j - 1]) : q.p));
    const miss = (c) => { const r = []; for (let j = 1; j < N; j++) { const q = c.at((c.L * j) / N), z = ask[j]; r.push(dot(sub(q.p, z.p), right(z.d))); } return [...r, ...near.map((_, j) => Math.max(0, over(c, j) + 0.0015) * BEND), turnBy(ask[0].d, c.at(0).d) * TURN, turnBy(ask[N].d, c.at(c.L).d) * TURN]; };
    let x = new Array(n - 2).fill(0); for (let g = 0; g < 3; g++) { const r = miss(curveOf(put(x))), J = x.map((_, i) => { const y = [...x]; y[i] += 0.05; return miss(curveOf(put(y))).map((v, j) => (v - r[j]) / 0.05); }), d = solve(J.map((u) => J.map((v) => u.reduce((t, q, j) => t + q * v[j], 0))), J.map((u) => -u.reduce((t, q, j) => t + q * r[j], 0))); if (!d) break; x = x.map((v, i) => clamp(v + d[i], -1.5, 1.5)); }
    P = put(x); const c = curveOf(P), r = miss(c); if (r.slice(0, N - 1).every((v) => Math.abs(v) < off) && r.slice(-2).every((v) => Math.abs(v) < turn * TURN) && near.every((_, j) => over(c, j) < 5e-4)) return P;
  }
  return any ? P : null;
}
// M x = v
function solve(M, v) { const n = v.length, A = M.map((r, i) => [...r, v[i]]); for (let i = 0; i < n; i++) { let k = i; for (let j = i + 1; j < n; j++) if (Math.abs(A[j][i]) > Math.abs(A[k][i])) k = j; if (Math.abs(A[k][i]) < 1e-9) return null; [A[i], A[k]] = [A[k], A[i]]; for (let j = 0; j < n; j++) if (j !== i) { const f = A[j][i] / A[i][i]; for (let m = i; m <= n; m++) A[j][m] -= f * A[i][m]; } } return A.map((r, i) => r[n] / r[i]); }
const whereOn = (C, P) => P.map((p) => { let b = 0, m = Infinity; for (let i = 0; i <= 480; i++) { const s = (C.L * i) / 480, d = len(sub(C.at(s).p, p)); if (d < m) { m = d; b = s; } } return b; });
// a line C with another length and the same two ends, the same ways there. Between a and b (a landing: nobody climbs there) it may turn as tightly as it takes; before and after it keeps its own bends,
// eased a little where they are strongest. { L, at } or null where no such line is near. Three numbers are looked for: how much to ease each side, and the bend between a and b.
// old: where a landing was that is there no more: the bend it had taken goes with it. a null: no landing at all, that bend is spread over the whole line
// cap(share of the way, which way it turns, on the landing): how tightly the steps may bend at most: a bend that is stronger is held there, and what is missing is shared out. The landing may bend until its side wall has no room
// soft: so far before and after a place its bend is evened out first (a line from dots cannot go from a straight into a bend at once)
export function eased(C, L, a, b, old = null, cap = null, soft = 0) {
  const N = Math.max(60, Math.ceil(L * 4)), h = L / N, z = C.L / L, K0 = Array.from({ length: N }, (_, i) => C.at((i + 0.5) * h * z).k * z), turn = K0.reduce((x, k) => x + k * h, 0); if (old) { const [i0, i1] = old.map((s) => clamp(Math.round(s / z / h), 0, N)), m = Math.max(2, Math.round(1.5 / h)), av = (x, y) => { const A = K0.slice(Math.max(0, x), Math.min(N, y)); return A.length > 1 ? A.reduce((p, q) => p + q, 0) / A.length : null; }, u = av(i0 - m, i0), v = av(i1, i1 + m); for (let i = i0; i < i1; i++) K0[i] = (u ?? v ?? 0) + ((v ?? u ?? 0) - (u ?? v ?? 0)) * (i + 0.5 - i0) / (i1 - i0); }
  if (soft) { const m = Math.round(soft / h), K1 = [...K0]; for (let i = 0; i < N; i++) { const w = Math.min(m, i, N - 1 - i); let x = 0; for (let j = i - w; j <= i + w; j++) x += K1[j]; K0[i] = x / (2 * w + 1); } }
  const mean = K0.reduce((x, k) => x + Math.abs(k), 0) / N, W = K0.map((k) => (Math.abs(k) + 0.2 * mean + 1e-4) / (mean + 1e-4)), zone = Array.from({ length: N }, (_, i) => { const s = (i + 0.5) * h; return s < a ? 0 : s > b ? 1 : 2; });
  const even = cap || a == null, H = cap && Array.from({ length: N }, (_, i) => [-cap((i + 0.5) / N, -1, zone[i] === 2), cap((i + 0.5) / N, 1, zone[i] === 2)]), held = (k, i) => (H ? clamp(k, H[i][0] * loose, H[i][1] * loose) : k); let loose = 1;
  // the least change of the bend that moves the end by so much is a straight function of where one stands: one number for each way, and one for the turn
  const G = even && Array.from({ length: N }, (_, i) => sub(C.at((i + 0.5) * h * z).p, C.at(C.L / 2).p).map((v) => v / C.L));
  const s0 = C.at(0), s1 = C.at(C.L), t0 = Math.atan2(s0.d[1], s0.d[0]), run = (V) => { let t = t0, p = [...s0.p]; const T = [{ p, t }]; for (let i = 0; i < N; i++) { const k = even ? held(K0[i] + V[0] + V[1] * G[i][0] + V[2] * G[i][1], i) : zone[i] === 2 ? V[2] : K0[i] + V[zone[i]] * W[i], m = t + (k * h) / 2; p = [p[0] + Math.cos(m) * h, p[1] + Math.sin(m) * h]; t += k * h; T.push({ p, t }); } return T; }, miss = (T) => { const e = T[N]; return [e.p[0] - s1.p[0], e.p[1] - s1.p[1], (e.t - t0 - turn) * 20]; };
  let V = [0, 0, even ? 0 : (turn - K0.reduce((x, k, i) => x + (zone[i] === 2 ? 0 : k * h), 0)) / Math.max(h, b - a)], T = run(V), M = miss(T); const size = (m) => Math.hypot(...m);
  // the limits close in little by little, so that it is never far from the next answer
  for (const r of cap ? [4, 2.5, 1.8, 1.5, 1.3, 1.2, 1.12, 1.06, 1.03, 1] : [1]) { loose = r; T = run(V); M = miss(T); for (let c = 0; c < 25 && size(M) > 1e-7; c++) {
    const J = [0, 1, 2].map((j) => { const Q = [...V]; Q[j] += 1e-6; return miss(run(Q)).map((x, i) => (x - M[i]) / 1e-6); }), A = [0, 1, 2].map((i) => [...[0, 1, 2].map((j) => J[j][i]), -M[i]]); for (let i = 0; i < 3; i++) { let q = i; for (let j = i + 1; j < 3; j++) if (Math.abs(A[j][i]) > Math.abs(A[q][i])) q = j; [A[i], A[q]] = [A[q], A[i]]; if (Math.abs(A[i][i]) < 1e-9) return null; for (let j = 0; j < 3; j++) if (j !== i) { const f = A[j][i] / A[i][i]; for (let k = i; k < 4; k++) A[j][k] -= f * A[i][k]; } }
    const d = [0, 1, 2].map((i) => A[i][3] / A[i][i]); let g = 1, Q, R, S; do { Q = V.map((v, i) => v + d[i] * g); R = run(Q); S = miss(R); g /= 2; } while (size(S) > size(M) && g > 1e-3); if (size(S) >= size(M)) break; V = Q; T = R; M = S;
  } }
  if (size(M) > 1e-3 || (!even && Math.abs(V[2]) > 0.25)) return null; return { L, at: (s) => { const x = Math.max(0, Math.min(N, s / h)), i = Math.min(N - 1, Math.floor(x)), u = x - i, t = T[i].t + (T[i + 1].t - T[i].t) * u; return { p: [T[i].p[0] + (T[i + 1].p[0] - T[i].p[0]) * u, T[i].p[1] + (T[i + 1].p[1] - T[i].p[1]) * u], d: [Math.cos(t), Math.sin(t)], k: (T[i + 1].t - T[i].t) / h }; } };
}
// widths given along a run, for its piece from share a to share b
function widePiece(st, r, a, b) { if (!r.wide) return null; const h = st.width / 2, w = widthsOf(r.wide, h / CELL), at = (u) => ({ l: r8(w.l(u) * CELL), r: r8(w.r(u) * CELL) }), W = [{ t: 0, ...at(a) }, ...r.wide.filter((q) => q.t > a + 0.03 && q.t < b - 0.03).map((q) => ({ ...q, t: +((q.t - a) / (b - a)).toFixed(4) })), { t: 1, ...at(b) }]; return W.every((q) => Math.abs(q.l - h) < 0.07 && Math.abs(q.r - h) < 0.07) ? null : W; }
export const clean = (r, o) => { const { wide, flow, deep, line, c, ...q } = r, out = { ...q, ...o }; for (const k in out) if (out[k] == null) delete out[k]; return out; };

// how tightly a run with treads T may bend for the code (10 in deep 12 in from the narrow end, 6 in at the end itself), for eased(): share of it, or `had`, the bend it has already. A landing bends until the side wall round it has no room
export const bends = (st, r, T, share, had = 0) => { const w = widthsOf(r.wide, st.width / 2 / CELL); return (t, way, flat) => { const y = way > 0 ? w.r(t) : w.l(t); if (flat) return 0.85 / (y + (st.build?.side?.[way > 0 ? 'r' : 'l']?.thick || 0) / CELL); return Math.max(had, share * Math.max(0.002, Math.min(y > 2 ? (1 - RULES.stairWinderWalk.value / CELL / T) / (y - 2) : Infinity, (1 - RULES.stairWinderNarrow.value / CELL / T) / y))); }; };

// run k along the curve C with a landing at each of the cuts [{ i: after which of its risers, D: how deep, in cells }], its treads T: the runs it becomes, for stored() of stairpull.js. own: how far along C its dots are
export function divided(st, w, r, n, C, own, T, cuts, loose = false, hard = false) {
  const out = []; let s = 0, i0 = 0; for (let c = 0; c <= cuts.length; c++) { const q = cuts[c], i = (q ? q.i : n) - i0, b = q ? s + T * (i - 1) : C.L; if (!(b - s > 0.05)) return null; const P = piece(C, own, s, b, loose, hard); if (!P) return null; out.push({ ...w, P, new: true, r: clean(r, { n: i, line: r.line, flow: q ? true : r.flow, wide: widePiece(st, r, s / C.L, b / C.L) }) }); if (q) { s = b + q.D; i0 = q.i; } } return out;
}
// run k with a landing `deep` inches deep after its i-th riser. stay: its two ends stay where they are and its treads share what is left, or, with a tread given, the landing takes as much more of the bend
// as makes the line that long (held: and no step bends more than that share of what the code lets it); else the treads stay as deep as they are and what follows moves on
export function landed(st, pl, k, i, { deep = 48, stay = false, tread = 0, held = 0 } = {}) {
  const f = pl.frames[k], n = f.n, r = st.runs[k], D = deep / CELL; if (!(i >= 2 && n - i >= 2)) return null; let T = f.n > 1 ? f.L / (n - 1) : st.tread / CELL; const full = st.runs.map((q, j) => ({ ...q, n: pl.flights[j] ?? q.n }));
  if (r.line) {
    if (stay) T = tread / CELL || (f.L - D) / (n - 2); if (T * CELL < RULES.stairSize.tread[0]) return null; const L = T * (n - 2) + D, W = placed({ ...st, runs: full }), bow = stay && tread, j = bow ? 1 : L / f.L, o = W[k].s, P0 = W[k].P.map((p) => add(o, sub(p, o), j)), a = T * (i - 1), b = a + D, C0 = curveOf(P0), C = bow ? eased(C0, L, a, b, null, held ? bends(st, r, T, held) : null) : C0; if (!C) return null; const own = whereOn(C0, P0).map((s) => (s * C.L) / C0.L);
    const E = C.at(C.L), old = { e: f.e, w: f.we }, go = (w) => { const t = turnBy(old.w, E.d), q = sub(w.s, old.e), c = Math.cos(t), s = Math.sin(t); return { ...w, s: add(E.p, [q[0] * c - q[1] * s, q[0] * s + q[1] * c]), ang: w.ang + t }; }, two = divided(st, W[k], r, n, C, own, T, [{ i, D }], bow && bends(st, r, T, 0.995), !!held); return two && stored(st, [...W.slice(0, k), ...two, ...W.slice(k + 1).map(go)]);
  }
  // straight, or one bend: the treads are the stair's own, so they can only share what is left where there is no other run
  const set = {}; if (stay) { if (st.runs.length > 1) return null; T = (f.L - D) / (n - 2); if (T * CELL < RULES.stairSize.tread[0]) return null; set.tread = +(T * CELL).toFixed(4); }
  const c = f.c || 0, m = onArc(f.s, f.w, c, T * (i - 1)), g = onArc(m.p, m.d, c, D), z = onArc(g.p, g.d, c, T * (n - i - 1)), U = [Math.cos(st.a), Math.sin(st.a)], V = [-U[1], U[0]], o = sub(g.p, [st.x, st.y]), L = T * (n - 2) + D, flow = made(st) || c ? true : null, after = movedRuns({ ...st, runs: full }, k + 1, f.e, f.we, z.p, z.d);
  return { ...set, runs: [...full.slice(0, k), clean(r, { n: i, c: r.c, flow, wide: widePiece(st, r, 0, (T * (i - 1)) / L) }), clean(r, { a: +(o[0] * U[0] + o[1] * U[1]).toFixed(6), b: +(o[0] * V[0] + o[1] * V[1]).toFixed(6), d: +((r.d || 0) + c * (T * (i - 1) + D)).toFixed(9), n: n - i, c: r.c, flow: r.flow, wide: widePiece(st, r, (T * (i - 1) + D) / L, 1) }), ...after.slice(k + 1)] };
}
// can the landing after run k be moved along or taken out? Only where the way goes on over it
export function goesOn(st, pl, k) { const l = pl.landings.find((x) => x.run === k), f = pl.frames[k], g = pl.frames[k + 1]; if (!l || !g) return false; if (l.flow) return !!f.line === !!g.line && (!!f.line || Math.abs((f.c || 0) - (g.c || 0)) < 1e-6); return !f.line && !g.line && !f.c && !g.c && !l.turn && Math.abs((g.s[0] - f.e[0]) * f.we[1] - (g.s[1] - f.e[1]) * f.we[0]) < 0.02; }
// the two runs beside the landing after run k as one again, between the same two places
export function rejoined(st, pl, k) {
  if (!goesOn(st, pl, k)) return null; const f = pl.frames[k], g = pl.frames[k + 1], l = pl.landings.find((x) => x.run === k), D = l.depth / CELL, L = f.L + D + g.L, n = f.n + g.n, h = st.width / 2, full = st.runs.map((q, j) => ({ ...q, n: pl.flights[j] ?? q.n })), a = st.runs[k], b = st.runs[k + 1];
  let wide = a.wide || b.wide ? [...(a.wide || [{ t: 0, l: h, r: h }, { t: 1, l: h, r: h }]).map((q) => ({ ...q, t: +((q.t * f.L) / L).toFixed(4) })), ...(b.wide || [{ t: 0, l: h, r: h }, { t: 1, l: h, r: h }]).map((q) => ({ ...q, t: +((f.L + D + q.t * g.L) / L).toFixed(4) }))] : null; if (wide) { const same = (u, v) => Math.abs(u.l - v.l) < 0.2 && Math.abs(u.r - v.r) < 0.2; wide = wide.filter((q, i, all) => !i || i === all.length - 1 || !(same(q, all[i - 1]) && same(q, all[i + 1]))); }
  if (!f.line) { const z = onArc(f.s, f.w, f.c || 0, ((n - 1) * st.tread) / CELL), to = movedRuns({ ...st, runs: full }, k + 2, g.e, g.we, z.p, z.d); return { runs: [...full.slice(0, k), clean(a, { n, c: a.c, flow: b.flow, wide }), ...to.slice(k + 2)] }; }      // (its treads are the stair's own and stay as deep as they are: what follows moves up)
  const W = placed({ ...st, runs: full }), P = [...W[k].P.slice(0, W[k].P.length > 2 ? -1 : undefined), l.flow.at(l.flow.L / 2).p, ...W[k + 1].P.slice(W[k + 1].P.length > 2 ? 1 : 0)]; return stored(st, [...W.slice(0, k), { ...W[k], P, new: true, r: clean(a, { n, line: a.line, flow: b.flow, wide }) }, ...W.slice(k + 2)]);
}
// a stair as if its landings were not there: { st, pl, cuts: for each of its runs, where they were, at: for each run as it is, which of those it is part of (m) and how far along that it starts (off) }
const flat = new WeakMap();
export function unlanded(st, pl) {
  let e = flat.get(pl); if (e && e.of === st) return e.v; const cuts = st.runs.map(() => []), at = st.runs.map((_, m) => ({ m, off: 0 })); let q = st, p = pl, ok = true;
  for (let k = 0, j = 0; k < q.runs.length - 1;) { const f = p.frames[k]; if (!goesOn(q, p, k)) { k++; j++; for (let x = j; x < at.length; x++) at[x] = { m: k, off: 0 }; continue; } const D = p.landings.find((l) => l.run === k).depth / CELL, set = rejoined(q, p, k); if (!set) { ok = false; break; } cuts[k].push({ i: f.n, D }, ...cuts[k + 1]); cuts.splice(k + 1, 1); j++; at[j] = { m: k, off: f.L + D }; for (let x = j + 1; x < at.length; x++) at[x] = { m: k + 1, off: 0 }; q = { ...q, ...set }; p = stairPlan(q, pl.rise, pl.slab); }
  // a line that was in two pieces is held by as few dots as will do: with a dot every foot or so, pulling one would only make a kink
  if (ok && cuts.some((c, m) => c.length && q.runs[m].line)) { const W = placed({ ...q, runs: q.runs.map((r, m) => ({ ...r, n: p.flights[m] ?? r.n })) }), set = stored(q, W.map((w, m) => { if (!cuts[m].length || !q.runs[m].line || w.P.length < 4) return w; const C = curveOf(w.P), P = few(C, 0, C.L, { most: Math.min(8, w.P.length - 1), off: 0.35, turn: 0.07, bent: 1.15 }); return P ? { ...w, P, new: true } : w; })), z = set && stairPlan({ ...q, ...set }, pl.rise, pl.slab); if (z && !z.say) { q = { ...q, ...set }; p = z; } }
  const v = ok ? { st: q, pl: p, cuts, at } : null; flat.set(pl, { of: st, v }); return v;
}
// its landings put back: the ends of every line stay and the treads share what the landings leave; in a straight run or a bend the treads stay as deep as they are. The set of a setStair, or null where they leave nothing
export function relanded(st, pl, cuts) {
  if (!cuts.some((c) => c.length)) return { runs: st.runs, ...(st.tread ? { tread: st.tread } : {}) };
  // straight runs and single bends, the last landing first
  if (!st.runs.every((r, k) => r.line || !cuts[k].length)) {
    let q = st, p = pl; const own = {}, put = (set) => { if (!set) return false; Object.assign(own, set); q = { ...q, ...set }; p = stairPlan(q, pl.rise, pl.slab); return true; };
    for (let k = cuts.length - 1; k >= 0; k--) if (!st.runs[k].line) for (const c of [...cuts[k]].reverse()) if (!put(landed(q, p, k, c.i, { deep: c.D * CELL }))) return null;
    const L = cuts.flatMap((c, k) => (st.runs[k].line ? [c] : [[], ...c.map(() => [])])); return L.some((c) => c.length) ? { ...own, ...relanded(q, p, L) } : own;
  }
  const W = placed({ ...st, runs: st.runs.map((q, j) => ({ ...q, n: pl.flights[j] ?? q.n })) }), out = []; for (let k = 0; k < W.length; k++) { const c = cuts[k]; if (!c.length) { out.push(W[k]); continue; } const n = pl.frames[k].n, C = curveOf(W[k].P), T = (C.L - c.reduce((a, q) => a + q.D, 0)) / (n - 1 - c.length); if (!(T > 0.1)) return null; const L = divided(st, W[k], st.runs[k], n, C, whereOn(C, W[k].P), T, c); if (!L) return null; out.push(...L); } return stored(st, out);
}
// how much its narrowest step lacks of what the code asks: at the narrow end itself, and 12 in from it (inches; 0: nothing)
export function lacks(pl) {
  let a = 1e9, b = 1e9; for (const f of pl.frames || []) if (f.n > 1 && (f.c || f.line)) for (let j = 0; j < f.n - 1; j++) { const t = ((j + 0.5) * f.L) / (f.n - 1), k = bendAt(f, t), w = f.half ? halfAt(f, t) : [pl.width / 2 / CELL, pl.width / 2 / CELL], y = w[k > 0 ? 1 : 0], T = f.L / (f.n - 1); if (Math.abs(k) < 1e-6) continue; a = Math.min(a, T * (1 - Math.abs(k) * y)); b = Math.min(b, T * (1 - Math.abs(k) * (y - 2))); }
  return [Math.max(0, RULES.stairWinderNarrow.value - a * CELL), Math.max(0, RULES.stairWinderWalk.value - b * CELL)];
}
// too narrow now where they were not before, or a good deal narrower than they were
export const narrower = (was, pl) => lacks(pl).some((x, i) => x > (was[i] > 1e-6 ? was[i] + 0.25 : 1e-6));
// the way over the landing after run k as it is: the first run, the landing, the second run, each by its own curve. { L, at(s): { p, d, k } } and where the landing is on it
export function wayOver(pl, k, at0 = null, L0 = 0) {
  const g = pl.frames[k], h = pl.frames[k + 1], l = pl.landings.find((x) => x.run === k), La = g.L, Lb = La + l.flow.L, L = Lb + h.L, at = (s) => (s <= La ? { p: runPoint(g, Math.max(0, s)), d: wayAt(g, Math.max(0, s)) } : s >= Lb ? { p: runPoint(h, Math.min(h.L, s - Lb)), d: wayAt(h, Math.min(h.L, s - Lb)) } : l.flow.at(s - La)); return { C: bent(at, [0, La, Lb, L]), La, Lb };
}
// a way with its bend, told from the turn over a few hundredths; E: where one curve of it ends and the next begins
export const bent = (at, E) => ({ L: E[E.length - 1], at: (s) => { let i = 1; while (i < E.length - 1 && s > E[i]) i++; const u = Math.max(E[i - 1], s - 0.05), v = Math.min(E[i], s + 0.05); return { ...at(s), k: turnBy(at(u).d, at(v).d) / (v - u || 1) }; } });
// the one landing of a line moved, made deeper or taken out: the line keeps its ends and its length, and the bend that a landing takes on the inside of a turn goes along with it. null: it is done the plain way
function led(st, pl, u, k, m, to) {
  const r = u.st.runs[m], f = u.pl.frames[m], l = pl.landings.find((x) => x.run === k); if (!r.line || !l?.flow || u.cuts[m].length !== 1 || u.cuts.some((c, x) => x !== m && c.length)) return null;
  const q = to && { ...u.cuts[m][0], ...to }; if (q && !(q.i >= 2 && f.n - q.i >= 2)) return null; const { C, La, Lb } = wayOver(pl, k), Z = placed({ ...st, runs: st.runs.map((x, i) => ({ ...x, n: pl.flights[i] ?? x.n })) }); return swept(st, pl, u, m, k, q, { C, La, Lb, own: whereOn(C, [...Z[k].P.slice(0, -1), ...Z[k + 1].P.slice(1)]) });
}
// u: the stair with run m as one line along the way C, which has a landing from La to Lb now. q: where it is to be ({ i, D }), or null for none; k: which run it comes after then
const LAND = (RULES.stairLanding.value + 0.02) / CELL;
export function swept(st, pl, u, m, k, q, { C: C0, La, Lb, own }) {
  const r = u.st.runs[m], f = u.pl.frames[m], n = f.n, L = C0.L, W = placed({ ...u.st, runs: u.st.runs.map((x, i) => ({ ...x, n: u.pl.flights[i] ?? x.n })) }), was = lacks(pl); let first = null, ok = null, spare = null; const tight = (p) => p.build && layoutOf(p).say && !layoutOf(pl).say;      // no room for a side wall, a rail, a string
  // first as if there were no landing: one even sweep. Then a landing in it where it is asked for, the line as long as it is, or, where the steps would come out too narrow on the inside of the bend, a little longer
  const S0 = eased(C0, L, null, null, [La, Lb]); if (!S0) return null;
  // a stair that is too tight for the code already may stay as tight as it is
  const had = was.some((x) => x > 1e-6) ? Math.max(...[[0, La], [Lb, L]].flatMap(([x, y]) => Array.from({ length: 24 }, (_, i) => Math.abs(C0.at(x + ((y - x) * (i + 0.5)) / 24).k)))) : 0;
  // (steps so deep that two risers and a tread come to more than is a natural step, where they did not before, are only taken where nothing else will do)
  const pace = (T) => 2 * pl.R + T * CELL > RULES.stairPace.max + 1e-6, was2 = pl.frames.some((x) => x.n > 1 && pace(x.L / (x.n - 1))), long = (T) => !was2 && pace(T);
  // a landing is measured on the line as it came out, which may be shorter there than the one that was asked for: never under what the code asks because of that
  const low = (z) => (q ? Math.max(0, Math.min(q.D, LAND) - z.landings.find((x) => x.run === k)?.depth / CELL - 0.025) || 0 : 0);
  const tries = q ? [[0, 0.98], [0, 0.93], [0.1, 0.96], [0.25, 0.95], [0.5, 0.95], [1, 0.95], [0.5, 0.88], [1, 0.75]] : [[0, 1]];
  for (const it of tries) {
    const [more, share, up = 0] = it, D = q ? q.D + up : 0, M = L + (more / CELL) * (n - 1), T = q ? (M - D) / (n - 2) : 0; if (q && T * CELL < RULES.stairSize.tread[0]) return first;
    const a = q ? T * (q.i - 1) : null, C = q ? eased(S0, M, a, a + D, null, bends(u.st, r, T, share, had)) : S0, two = C && divided(u.st, W[m], r, n, C, own.map((s) => (s * M) / L), T, q ? [{ i: q.i, D }] : [], bends(u.st, r, T || f.L / (n - 1), 0.995, had), q && share > 0.75), set = two && stored(u.st, [...W.slice(0, m), ...two, ...W.slice(m + 1)]); if (!set) continue;
    const z = stairPlan({ ...u.st, ...set }, pl.rise, pl.slab), now = !z.say && !tight(z) && (!q || z.landings.find((x) => x.run === k)?.flow); if (!now) continue; first ||= set; if (low(z) && !up) tries.splice(tries.indexOf(it) + 1, 0, [more, share, low(z) + 0.03]); if (narrower(was, z) || low(z)) continue; if (long(T)) { spare ||= set; continue; }
    // the next one that will do is taken instead if its landing turns far less: else the landing would swing about while it is slid
    const turn = q ? Math.abs(z.landings.find((x) => x.run === k).flow.th) : 0; if (!q) return set; if (ok) return ok.turn > 1.5 * turn ? set : ok.set; ok = { set, turn };
  }
  if (ok) return ok.set;
  // none of these: every line there could be between the two ends is asked for, first one that is as long as this, then a longer one with deeper steps
  let turn = 0; for (let j = 0, d = C0.at(0).d; j < 200; j++) { const e = C0.at((L * (j + 1)) / 200).d; turn += turnBy(d, e); d = e; }
  // taken out, and the even line would bend too much: one that does not, as long as this or a little shorter or longer
  if (!q) {
    for (const more of [0, -0.5, 0.5, -1, 1, 1.5, 2, 3]) for (const share of [0.8, 0.95, 0.985]) {
      const T = L / (n - 1) + more / CELL; if (T * CELL < RULES.stairSize.tread[0]) continue; const lim = bends(u.st, r, T, 0.997, had), C = bendWithin({ from: C0.at(0), to: C0.at(L), turn, parts: [{ len: T * (n - 1), cap: bends(u.st, r, T, share, had) }] }); if (!C) continue; lim.joints = true;
      const two = divided(u.st, W[m], r, n, C, [], T, [], lim, true), set = two && stored(u.st, [...W.slice(0, m), ...two, ...W.slice(m + 1)]), z = set && stairPlan({ ...u.st, ...set }, pl.rise, pl.slab); if (z && !z.say && !tight(z) && !narrower(was, z)) return set;
    } return first;
  }
  const one = (D, more, share, by = true, again = false) => {
    const T = (L - D) / (n - 2) + more / CELL; if (T * CELL < RULES.stairSize.tread[0]) return null; const cap = bends(u.st, r, T, share, had), lim = bends(u.st, r, T, 0.997, had), C = bendWithin({ from: C0.at(0), to: C0.at(L), turn, parts: [{ len: T * (q.i - 1), cap }, { len: D, cap: (t, way) => cap(t, way, true) }, { len: T * (n - q.i - 1), cap }] }); if (!C) return null; lim.joints = true;
    const two = divided(u.st, W[m], r, n, C, [], T, [{ i: q.i, D }], lim, by), set = two && stored(u.st, [...W.slice(0, m), ...two, ...W.slice(m + 1)]), z = set && stairPlan({ ...u.st, ...set }, pl.rise, pl.slab); if (!z || z.say || tight(z) || !z.landings.find((x) => x.run === k)?.flow || narrower(was, z)) return null; return !low(z) ? set : again ? null : one(D + low(z) + 0.03, more, share, by, true);
  };
  // (give: nobody asked for this depth just now. Then a landing that was deeper than the code asks may come down to that)
  const deep = [q.D, ...(q.give && q.D > LAND + 1e-3 ? [LAND] : [])];
  for (const D of deep) for (const more of [0, 0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3]) for (const share of [0.95, 0.985]) { if (spare && long((L - D) / (n - 2) + more / CELL)) break; const set = one(D, more, share); if (set) return set; }
  if (spare) return spare;
  // and as close to what the code lets it bend as can be, or a good deal longer
  for (const more of [0, 1, 2, 3, 3.5, 4, 4.5, 5, 5.5, 6]) for (const D of deep) for (const share of [0.99, 0.993]) { const set = one(D, more, share, 3); if (set) return set; }
  // there is none: the one whose steps are the least too narrow, whatever length and bend it takes to have one that can be built at all
  let best = first && [first, sum(lacks(stairPlan({ ...u.st, ...first }, pl.rise, pl.slab)))]; const least = Math.max(0.002, ...Array.from({ length: 40 }, (_, j) => Math.abs(C0.at((L * (j + 0.5)) / 40).k)));
  for (const more of [0, 1, 2, 4]) for (const x of [0.45, 0.6, 1, 1.6]) { const T = (L - q.D) / (n - 2) + more / CELL, cap = bends(u.st, r, T, 0.99, least * x), C = bendWithin({ from: C0.at(0), to: C0.at(L), turn, parts: [{ len: T * (q.i - 1), cap }, { len: q.D, cap: (t, way) => cap(t, way, true) }, { len: T * (n - q.i - 1), cap }] }); if (!C) continue; const lim = bends(u.st, r, T, 0.999, least * x * 1.1); lim.joints = true; const two = divided(u.st, W[m], r, n, C, [], T, [q], lim, 3), set = two && stored(u.st, [...W.slice(0, m), ...two, ...W.slice(m + 1)]), z = set && stairPlan({ ...u.st, ...set }, pl.rise, pl.slab), v = z && !z.say && !tight(z) && z.landings.find((y) => y.run === k)?.flow ? sum(lacks(z)) : null; if (v == null) continue; if (!best || v < best[1] - 0.05) best = [set, v]; break; }
  return best?.[0] || null;
}
const sum = (a) => a.reduce((x, y) => x + y, 0);
// one of them moved to after a riser of the stair ({ riser }; or { i }, counted from the foot of the run it lies in), made D cells deep, or (null) taken out. It stays in its own run where it can, and goes on into the next one (stairslide.js)
export function cutSet(st, pl, k, to) {
  const u = goesOn(st, pl, k) && unlanded(st, pl), i0 = u ? u.pl.frames[u.at[k].m].i0 : 0; if (to?.riser != null) to = { ...to, i: to.riser - i0 };
  if (u) {
    const { m } = u.at[k], j = u.at.slice(0, k).filter((q) => q.m === m).length, had = u.cuts[m][j]; if (to && had && (to.i ?? had.i) === had.i && Math.abs((to.D ?? had.D) - had.D) < 0.01) return { runs: st.runs };
    const q = to && { i: to.i ?? had.i, D: to.D ?? had.D, give: to.D == null }, cuts = u.cuts.map((c, x) => (x !== m ? c : to ? c.map((z, y) => (y === j ? q : z)) : c.filter((_, y) => y !== j))), all = (set) => set && { x: u.st.x, y: u.st.y, a: u.st.a, tread: u.st.tread, ...(u.st.build ? { build: u.st.build } : {}), ...set }, set = led(st, pl, u, k, m, q), out = set || relanded(u.st, u.pl, cuts), stands = (x) => !!x && !stairPlan({ ...st, ...x }, pl.rise, pl.slab).say;
    // cut the plain way it cannot be built: then with the runs gone over into one line, the landing as deep as it is or (where nobody asked for this depth just now) no deeper than the code asks
    if (out && !set && q && !u.st.runs[m].line && !stands(all(out))) { for (const D of [q.give ? null : q.D, ...(q.give && q.D > LAND + 1e-3 ? [LAND] : [])]) { const y = across(st, pl, k, { i: i0 + q.i, D }); if (stands(y)) return y; } }
    if (out) return all(out);
  } else if (!to) return joined(st, pl, k); else if (to.i == null) { const f = pl.frames[k], g = pl.frames[k + 1]; if (!(f?.line && g?.line)) return { runs: landingRuns(st, pl, k, to.D * CELL) }; }
  return to && across(st, pl, k, { i: to.i == null ? null : i0 + to.i, D: to.D ?? null });
}
// the climb with no landing in it that has the most risers: { n, at(j): the run and the riser in it that is its j-th }
export function longest(pl) { let best = null, cur = []; const end = () => { const n = cur.reduce((a, f) => a + f.n, 0); if (n && (!best || n > best.n)) { const L = cur; best = { n, at: (j) => { let k = 0, i = j; while (k < L.length - 1 && i > L[k].n) i -= L[k++].n; return { k: L[k].k, i }; } }; } cur = []; }; for (const f of pl.frames || []) { cur.push(f); if (pl.landings.some((l) => l.run === f.k)) end(); } end(); return best; }
// ways to put a landing in the middle of the longest climb, or as many as it takes to have none over `most` inches, one at a time. First with both ends where they are: in the middle, then a little below and
// above it, the line as little longer as it can be; then growing. An eighth of an inch deeper than the code asks, as the landing is measured on its own line, which may be a hair shorter than the one it was cut from
export function* landing(st, rise, slab, { most = 0 } = {}) {
  const plan = (q) => stairPlan(q, rise, slab), go = (stay, off, over = 0, held = 0) => { let q = st, pl = plan(q), one = false; for (let c = 0; c < 8; c++) { const L = longest(pl); if (!L || (most ? L.n * pl.R <= most + 1e-6 : one)) break; const parts = most ? Math.ceil(L.n / Math.floor(most / pl.R + 1e-6)) : 2, p = L.at(Math.round(L.n / parts)), f = pl.frames[p.k], i = clamp(p.i + off, 2, f.n - 2), T = f.L / (f.n - 1), turns = f.c ? (1.9 / Math.abs(f.c)) * CELL : 1e9, deep = Math.min(turns, clamp(Math.floor((f.L - (GOOD / CELL) * (f.n - 2)) * CELL), RULES.stairLanding.value + 1 / 8, 48)); if (f.n < 4) return null;
    if (most && Math.max(i, parts === 2 ? L.n - Math.round(L.n / parts) - off : 0) * pl.R > most + 1e-6) return null; const share = (f.L * CELL - deep) / (f.n - 2); if (stay && !over && (share < LEAST - 1e-6 || T * CELL < LEAST)) return null; if (over && !st.runs[p.k]?.line) return null; const set = landed(q, pl, p.k, i, { deep: stay ? deep : Math.min(48, turns), stay, ...(over ? { held, tread: Math.max(share, LEAST - over / 2) + over } : {}) }); if (!set) return null; q = { ...q, ...set }; pl = plan(q); one = true; if (pl.say || ((f.c || f.line) && !pl.landings.find((l) => l.run === p.k)?.flow && made(q))) return null; } return one ? q : null; };
  const each = function* (stay, offs, overs = [0], held = 0) { for (const over of overs) for (const off of offs) { const q = go(stay, off, over, held); if (q) yield q; } }; yield* each(true, [0, 1, -1, 2, -2, 3, -3, 4, -4]); for (const [offs, overs] of [[[0], [0.55, 0.65, 0.75, 0.9, 1.1, 1.5, 1.8, 2.2, 2.7]], [[1, -1], [0.55, 1, 1.6, 2.4]]]) for (const over of overs) for (const held of [0.97, 0.92]) yield* each(true, offs, [over], held); yield* each(true, [0, 2, -2, 4, -4], [0.5, 1, 1.5, 2, 2.5, 3]); yield* each(false, [0, 2, -2, 4, -4]);
}

// a landing asked for by hand: in the middle of the longest climb, as well as it can be there. The set of a setStair, or null where no climb is long enough
export function withLanding(st0, rise, slab) { const st = st0.shape === 'runs' ? st0 : asRuns(st0, rise) && { ...st0, ...asRuns(st0, rise), rail: st0.rail, mat: st0.mat, body: st0.body }; if (!st) return null; const kind = (k) => k.split(':')[0], was = new Set((wrongs(st, rise, slab) || []).map(kind)); let ok = null, first = null, n = 0;
  // the first that brings nothing new; and a little further on, should there be one that is right altogether
  for (const q of landing(st, rise, slab)) { first ||= q; const now = (wrongs(q, rise, slab) || ['x']).map(kind).filter((k) => /^(narrow|walk|tread|off|x)$/.test(k)); if (!now.length) return changed(st0, q); if (now.every((k) => was.has(k))) { if (!ok) { ok = q; n = 34; } } if (++n > 40) break; }
  first = ok || first; return first && changed(st0, first); }

// ---------- what the code speaks against, and what puts it right ----------
const KEYS = ['x', 'y', 'a', 'shape', 'width', 'tread', 'riser', 'runs', 'rail', 'build'];
export const changed = (st, q) => Object.fromEntries(KEYS.filter((k) => q[k] !== undefined && JSON.stringify(q[k]) !== JSON.stringify(st[k])).map((k) => [k, q[k]]));
// what is wrong with a stair in itself, as analyze.js names it (without what stands round it)
export function wrongs(st, rise, slab, walled) {
  const pl = stairPlan(st, rise, slab); if (pl.say || !pl.steps) return null; const out = stairSense(pl, walled).map((q) => q.key);
  if (!pl.frames && pl.width < RULES.stairWidth.value) out.push('width'); if (!pl.frames && pl.T < LEAST) out.push('tread'); if (pl.rails?.length && (pl.rails[0].h < RULES.stairRailH.value || pl.rails[0].h > RULES.stairRailH.max)) out.push('railh'); if (pl.rails?.some((r) => (r.kind || 'posts') === 'posts')) out.push('gap');
  if (pl.R > riserMost(pl) + 1e-9) out.push('riser'); if (pl.flightRise > RULES.stairFlight.value + 1e-9) out.push('flight'); return out;
}
// a stair with n risers. A drawn line keeps its two ends and shares them out, if the treads stay deep enough; a stair of one straight run may too; else what follows each run moves on with its end
function risers(st, pl, rise, slab, n) {
  let riser = Math.ceil((rise / n) * 4 - 1e-6) / 4; if (Math.ceil(rise / riser - 1e-9) !== n) riser = Math.ceil((rise / n) * 1000) / 1000; if (!pl.frames) return [{ ...st, riser }]; const c = [...pl.flights], more = n - pl.n; for (let i = 0; i < Math.abs(more); i++) c[c.length - 1 - (i % c.length)] += Math.sign(more); if (c.some((x) => x < 2)) return [];
  const deep = (k) => (pl.frames[k].L * CELL) / (c[k] - 1), lines = st.runs.every((r) => r.line), out = []; if (lines && c.every((_, k) => deep(k) >= LEAST - 1e-6)) out.push({ ...st, riser, runs: st.runs.map((r, k) => ({ ...r, n: c[k] })) }); if (!lines && st.runs.length === 1 && deep(0) >= LEAST - 1e-6 && st.runs.every((r) => !r.line)) out.push({ ...st, riser, tread: +deep(0).toFixed(4), runs: [{ ...st.runs[0], n: c[0] }] });
  let q = { ...st, riser, runs: st.runs.map((r, k) => ({ ...r, n: c[k] })) }; if (lines) { const p = stairPlan(q, rise, slab); out.push({ ...q, ...treadSet(q, p, Math.max(GOOD, Math.min(pl.T, 27.5 - (2 * rise) / n))) }); return out; }
  pl.frames.forEach((f, k) => { if (f.line || c[k] === f.n || k === pl.frames.length - 1) return; const a = f.L, b = ((c[k] - 1) * st.tread) / CELL, F = stairPlan({ ...q }, rise, slab).frames[k], e0 = runEnd(F.s, F.w, f.c, a), e1 = runEnd(F.s, F.w, f.c, b); q = { ...q, runs: movedRuns(q, k + 1, e0.e, e0.we, e1.e, e1.we) }; }); out.push(q); return out;
}
// ---------- a spiral: one run round a pole ----------
// the same spiral with n risers, its pole as thick as `inner` (in, from its middle), turned by `turn` in all (radians), so wide. Its foot stays where it is and sets off the same way; its top stays too wherever the turn is a whole one, or neither pole nor turn is another
// mid: the middle of the pole stays instead, and the stair grows evenly round it
function spun(st, pl, rise, { n = pl.n, inner, turn, width = st.width, mid = false }) {
  const f = pl.frames[0], sg = Math.sign(f.c), r = st.runs[0], had = f.half[sg > 0 ? 'r' : 'l'](0) * CELL + (width - st.width) / 2, R = inner + had, riser = Math.ceil((rise / n) * 4 - 1e-6) / 4, q = { ...st, riser: Math.ceil(rise / riser - 1e-9) === n ? riser : Math.ceil((rise / n) * 1000) / 1000, tread: +((R * turn) / (n - 1)).toFixed(4), ...(width === st.width ? {} : widthSet(st, width)) };
  q.runs = q.runs.map((x) => ({ ...x, n, c: +((sg * CELL) / R).toFixed(9) })); if (inner >= 4 && st.build) q.build = { ...st.build, pole: true };
  if (mid) { const d = sg * (1 / Math.abs(f.c) - R / CELL); q.x = r6(st.x + f.v[0] * d); q.y = r6(st.y + f.v[1] * d); } return q;
}
// what is deep enough 12 in in from the pole: fewer and higher risers, a thicker pole, a little more turn, or two of them together. The least change first: how far its foot and top move, how much wider the stair gets, and how much higher one steps
function rounder(st, pl, rise, goal) {
  const f = pl.frames[0], S = RULES.stairSpiral, turn = Math.abs(f.c) * f.L, R0 = CELL / Math.abs(f.c), inner = R0 - halfAt(f, 0)[f.c > 0 ? 1 : 0] * CELL, deg = Math.PI / 180, out = [], most = st.build ? S.pole : 3.95, far = (q) => { const F = stairPlan(q, rise, pl.slab).frames; return F ? (len(sub(F[0].e, f.e)) + len(sub(F[0].s, f.s))) * CELL : 1e3; };
  const put = (t, o, more) => { for (const mid of o.inner ? [false, true] : [false]) { const q = spun(st, pl, rise, { inner, turn, ...o, mid }), R = rise / (o.n || pl.n); out.push({ t, st: q, cost: 0.4 * far(q) + (o.inner ? o.inner - inner : 0) + 6 * Math.max(0, R - pl.R) + more }); } };
  for (let n = Math.max(pl.n, Math.ceil(rise / S.riser - 1e-9)); n >= 3 && rise / n <= S.riser + 1e-9; n--) {
    const need = Math.ceil((goal * (n - 1) / turn - 12) * 2 - 1e-6) / 2, wide = Math.ceil((goal * (n - 1) / (inner + 12) - turn) / deg / 5 - 1e-6) * 5, same = n === pl.n, R = `${n} risers of ${say(rise / n)}`;
    if (need <= inner + 1e-6) { if (!same) put(R, { n }, 0); break; }      // (fewer still would only be higher)
    if (need <= most) put(same ? `A thicker pole, ${say(2 * need)}` : `${R} round a pole ${say(2 * need)} thick`, { n, inner: need }, same ? 0 : 1);
    if (wide <= 90) put(same ? `Turned ${wide}° further` : `${R}, turned ${wide}° further`, { n, turn: turn + wide * deg }, same ? 0 : 1);
  }
  return out.sort((a, b) => a.cost - b.cost);
}
const SIDE = { l: 'left', r: 'right' };
// ways to put right what `key` names, the best first: [{ t: what it does, st: the stair as it would be }]
export function cures(st, rise, slab, key) {
  const pl = stairPlan(st, rise, slab); if (pl.lift || pl.say) return []; const B = st.build, [what, x] = key.split(':'), R = (n) => `${n} risers of ${say(rise / n)}`, with_ = (part, s, v) => ({ ...st, build: { ...B, [part]: { ...B[part], [s]: v } } }), up = (o) => ({ ...st, rail: { l: true, r: true, h: 36, mat: 'steel', kind: 'posts', ...st.rail, ...o } });
  const count = (n) => risers(st, pl, rise, slab, n).map((q) => ({ t: R(n), st: q }));
  if (isSpiral(pl)) { const S = RULES.stairSpiral, f = pl.frames[0], h = halfAt(f, 0)[f.c > 0 ? 1 : 0] * CELL, inner = CELL / Math.abs(f.c) - h, turn = Math.abs(f.c) * f.L;
    if (what === 'walk' || what === 'riser') return rounder(st, pl, rise, S.all); 
    // it comes out over its own steps: turned less (or a little more), round a pole as thick as its steps then need
    if (what === 'off') return [-15, 15, -30, 30, -45, -60, -90, -120, -150, -180, -240, -300, -360].flatMap((d) => { const w = turn + d * Math.PI / 180, need = Math.max(inner, Math.ceil((S.all * (pl.n - 1) / w - 12) * 2 - 1e-6) / 2); return w > 1.5 && need <= (st.build ? S.pole : 3.95) ? [{ t: `Turned ${Math.abs(d)}° ${d > 0 ? 'further' : 'less'}${need > inner + 0.25 ? `, round a pole ${say(2 * need)} thick` : ''}`, st: spun(st, pl, rise, { inner: need, turn: w }) }] : []; });
    if (what === 'width') { const q = spun(st, pl, rise, { inner, turn, width: S.width }), d = (S.width - st.width) / CELL + 0.01, U = [Math.cos(st.a), Math.sin(st.a)]; return [[0, 0], right(U), right(U).map((v) => -v), U, U.map((v) => -v)].map((v, i) => ({ t: i ? `${S.width} in wide, clear of the wall` : `${S.width} in wide`, st: { ...q, x: r6(st.x + v[0] * d), y: r6(st.y + v[1] * d) } })); } }
  // (more risers make shallower treads, which may be too shallow where the stair turns; a landing that takes that turn may then be the answer to both)
  if (what === 'riser') { const n = Math.ceil(rise / RULES.stairRiserAll.value - 1e-9), L = count(n); return (function* () { if (L.length > 1) { yield L[0]; if (n * (rise / n) > RULES.stairFlight.value && L[0].st.runs) for (const q of landing(L[0].st, rise, slab, { most: RULES.stairFlight.value })) yield { t: `${L[0].t} and a landing`, st: q }; } yield L[L.length - 1]; })(); }
  if (what === 'flight') { const own = st.shape === 'runs' ? st : (asRuns(st, rise) && { ...st, ...asRuns(st, rise), rail: st.rail, mat: st.mat, body: st.body }); if (!own) return []; return (function* () { for (const q of landing(own, rise, slab, { most: RULES.stairFlight.value })) { const m = stairPlan(q, rise, slab).landings.length - pl.landings.length; yield { t: m > 1 ? `${m} landings` : 'A landing on the way up', st: q }; } })(); }
  if (what === 'norail') {
    if (!B) return [{ t: 'Railings on both sides', st: up({ l: true, r: true }) }]; const rail = (s) => { const w = B.side?.[s]; if (!w) return structuredClone(POSTS); const h = structuredClone(HAND); h.up = clamp((+w.up || 36) - 2, RULES.stairRailH.value, 36); return h; }, both = ['l', 'r'];
    return [both, ['r'], ['l']].map((L) => ({ t: L.length > 1 ? 'A handrail on both sides' : `A handrail on the ${SIDE[L[0]]}`, st: { ...st, build: { ...B, rail: Object.fromEntries(both.map((s) => [s, L.includes(s) ? rail(s) : null])) } } }));
  }
  if (what === 'pace' || what === 'tread') {
    const T = pl.frames ? Math.min(...pl.frames.filter((f) => f.n > 1).map((f) => (f.L * CELL) / (f.n - 1))) : pl.T, out = []; if (what === 'pace') for (const d of 2 * pl.R + T > RULES.stairPace.max ? [1, 2, 3, 4] : [-1, -2]) if (rise / (pl.n + d) <= Math.max(pl.R, RULES.stairRiserAll.value) + 1e-9) out.push(...count(pl.n + d).slice(0, 1));
    const v = what === 'tread' ? GOOD : clamp(T, Math.max(LEAST, RULES.stairPace.value - 2 * pl.R), RULES.stairPace.max - 2 * pl.R); for (const u of what === 'tread' ? [GOOD, LEAST] : [Math.floor(v * 4) / 4]) out.push({ t: `Treads of ${say(u)}`, st: { ...st, ...treadSet(st, pl, u) } }); return out;
  }
  if (what === 'narrow' || what === 'walk') return [1.1, 1.2, 1.35, 1.5].map((k) => { const v = Math.ceil(pl.T * k * 2) / 2; return { t: `Treads of ${say(v)}`, st: { ...st, ...treadSet(st, pl, v) } }; });
  if (what === 'width') { const least = RULES.stairWidth.value, L = st.runs?.some((r) => r.wide) ? { ...st, runs: st.runs.map((r) => (r.wide ? { ...r, wide: r.wide.map((w) => { const d = Math.max(0, least - w.l - w.r) / 2; return { ...w, l: w.l + d, r: w.r + d }; }) } : r)) } : st; const q = { ...L, ...(st.width < least ? widthSet(L, least) : {}) }, d = Math.max(least - st.width, 0) / 2 / CELL + 0.01, U = [Math.cos(st.a), Math.sin(st.a)];      // to both sides; and moved aside, where a wall is in the way of one
    return [{ t: `${least} in wide`, st: q }, ...[right(U), right(U).map((v) => -v), U, U.map((v) => -v)].map((v) => ({ t: `${least} in wide, clear of the wall`, st: { ...q, x: r6(st.x + v[0] * d), y: r6(st.y + v[1] * d) } }))]; }
  if (what === 'railh') { if (!B) return [{ t: 'Railings 36 in high', st: up({ h: 36 }) }]; const r = B.rail?.[x]; return r ? [36, 35, 34].map((v) => ({ t: `The handrail ${v} in up`, st: with_('rail', x, { ...r, up: v }) })) : []; }
  if (what === 'gap') { if (!B) return [{ t: 'Glass under the railing', st: up({ kind: 'glass' }) }]; const r = B.rail?.[x], n = RULES.guardGap.value; return r ? [n + 1, n + 0.5].map((v) => ({ t: `Posts ${say(v)} apart`, st: with_('rail', x, { ...r, hold: 'posts', every: v }) })) : []; }
  if (what === 'open') { if (!B) return [{ t: 'A glass railing there', st: up({ [x]: true, kind: 'glass' }) }]; const o = B.side?.[x], z = B.side?.[x === 'l' ? 'r' : 'l'], r = B.rail?.[x === 'l' ? 'r' : 'l']; return [...(o ? [{ t: `That wall 36 in high`, st: with_('side', x, { ...o, up: 36 }) }] : z ? [{ t: 'A wall like the other one', st: with_('side', x, { ...structuredClone(z), on: undefined }) }] : [{ t: 'A rail on close posts there', st: with_('rail', x, { ...structuredClone(r || POSTS), hold: 'posts', every: Math.min(+r?.every || 5, 5) }) }]), ...(o ? [] : [{ t: 'A wall there', st: with_('side', x, structuredClone(WALL)) }])]; }
  if (what === 'risers') return [{ t: 'Closed risers', st: { ...st, build: { ...B, finish: { ...B.finish, riser: 0.75 } } } }];
  return [];
}
// the first way that is rid of it and brings nothing new: { t, st } or null. A side wall that comes out a little too low beside steeper steps is made that much higher with it
export function cure(st, rise, slab, key, walled, ok = () => true) {
  const was = new Set(wrongs(st, rise, slab, walled) || []), look = (q) => { try { return wrongs(q, rise, slab, walled); } catch (e) { console.warn(e); return null; } };
  for (const c of cures(st, rise, slab, key)) {
    let q = c.st, now = look(q), t = c.t; if (!now || now.includes(key)) continue; const low = now.filter((k) => !was.has(k)), wall = (k) => (k.startsWith('open:') ? q.build?.side?.[k[5]] : null);
    if (low.length && low.every(wall)) for (const more of [1, 2, 3]) { const side = { ...c.st.build.side }; for (const k of low) side[k[5]] = { ...side[k[5]], up: (+side[k[5]].up || 36) + more }; const z = { ...c.st, build: { ...c.st.build, side } }, n = look(z); if (n && !n.includes(key) && n.every((k) => was.has(k))) { q = z; now = n; t = `${c.t}, and ${low.length > 1 ? 'the side walls' : `the ${SIDE[low[0][5]]} wall`} ${more} in higher`; break; } }
    if (now.every((k) => was.has(k)) && ok(q)) return { t, st: q };
  }
  return null;
}
// all of it, one after the other: { t: [what each does], st, left } or null where nothing helps
export function cureAll(st, rise, slab, walled, ok = () => true, skip = []) {
  let q = st; const did = [], order = ['norail', 'width', 'riser', 'flight', 'tread', 'pace'], rank = (k) => { const i = order.indexOf(k.split(':')[0]); return i < 0 ? 9 : i; }, no = new Set(skip);
  for (let c = 0; c < 14; c++) { const left = (wrongs(q, rise, slab, walled) || []).filter((k) => !no.has(k)).sort((a, b) => rank(a) - rank(b)); if (!left.length) break; const w = cure(q, rise, slab, left[0], walled, ok); if (w) { q = w.st; did.push(w.t); } else no.add(left[0]); } return did.length ? { t: did, st: q, left: (wrongs(q, rise, slab, walled) || []).filter((k) => !skip.includes(k)) } : null;
}
// what the card of a stair offers: `keys` are the faults that show there (what else is measured here is no fault where a wall stands beside it). { each: { key: { t, set } }, all: { t, set, left, n } }
// room: the outlines of the walls of that level near by: no fix pushes the stair into one. over: those of the walls and guards on the level above: none comes to stand over the opening for the stair
export function offers(st, rise, slab, keys, room = null, over = null) {
  const into = (q) => { const p = stairPlan(q, rise, slab); return [room?.length ? overlapArea(room, p.outline) : 0, over?.length ? (p.wells || [p.outline]).reduce((a, w) => a + overlapArea(over, w), 0) : 0]; }, had = room?.length || over?.length ? into(st) : null, ok = had ? (q) => into(q).every((v, i) => v <= Math.max(0.1, had[i]) + 1e-6) : undefined;
  const own = wrongs(st, rise, slab) || [], skip = own.filter((k) => !keys.includes(k)), each = {}, set = (q) => changed(st, q); for (const k of keys) { if (!own.includes(k)) continue; const c = cure(st, rise, slab, k, undefined, ok); if (c) each[k] = { t: c.t, set: set(c.st) }; }
  const all = keys.length > 1 ? cureAll(st, rise, slab, undefined, ok, skip) : null; return { each, all: all && all.t.length ? { t: all.t, set: set(all.st), left: all.left, n: keys.filter((k) => own.includes(k)).length } : null };
}

