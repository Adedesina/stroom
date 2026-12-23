// stairfix.js: a landing put into a run, moved along it and taken out again, and what puts a stair right that the code speaks against (docs/geometry/STAIRS.md, section 6).
// Pure: a stair goes in, the `set` of a setStair comes out. The foot and the top stay where they are wherever the treads that leaves are deep enough; else the foot stays and the rest moves on.
import { RULES } from './rules.js';
import { stairPlan, runEnd, movedRuns, made, asRuns } from './stairs.js';
import { curveOf, widthsOf, runPoint, wayAt, layoutOf } from './stairline.js';
import { onArc } from './stairflow.js';
import { placed, stored, treadSet, widthSet } from './stairpull.js';
import { HAND, POSTS, WALL } from './stairkinds.js';
import { stairSense } from './staircheck.js';

const CELL = 6, add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k], sub = (a, b) => [a[0] - b[0], a[1] - b[1]], len = (a) => Math.hypot(a[0], a[1]), turnBy = (a, b) => Math.atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1]), clamp = (x, a, b) => Math.max(a, Math.min(b, x)), r8 = (x) => Math.round(x * 8) / 8;
const FR = ['', '⅛', '¼', '⅜', '½', '⅝', '¾', '⅞'], say = (x) => { const e = r8(x), w = Math.floor(e), f = FR[Math.round((e - w) * 8)]; return `${w || !f ? w : ''}${f} in`; }, GOOD = RULES.stairTreadDefault.value, LEAST = RULES.stairTread.value;

// ---------- a landing in a run ----------
// the points of the piece of a curve from a to b: its own dots there, and as many between as it takes to be the same curve and to set off and arrive the same way
function piece(C, own, a, b) {
  let S = [a, ...own.filter((s) => s > a + 2.5 && s < b - 2.5), b]; if (S.length < 3) S = [a, (a + b) / 2, b];
  for (let i = 0; ; i++) { const P = S.map((s) => C.at(s).p), c = curveOf(P), off = Math.max(...Array.from({ length: 25 }, (_, j) => len(sub(c.at((c.L * j) / 24).p, C.at(a + ((b - a) * j) / 24).p)))), w = Math.max(...[[0, a], [c.L, b]].map(([s, t]) => Math.abs(turnBy(c.at(s).d, C.at(t).d)))); if (i > 6 || (off < 0.05 && w < 0.02)) return P; let k = 1; for (let j = 2; j < S.length; j++) if (S[j] - S[j - 1] > S[k] - S[k - 1]) k = j; S.splice(k, 0, (S[k] + S[k - 1]) / 2); }
}
const whereOn = (C, P) => P.map((p) => { let b = 0, m = Infinity; for (let i = 0; i <= 480; i++) { const s = (C.L * i) / 480, d = len(sub(C.at(s).p, p)); if (d < m) { m = d; b = s; } } return b; });
// a line C with another length and the same two ends, the same ways there. Between a and b (a landing: nobody climbs there) it may turn as tightly as it takes; before and after it keeps its own bends,
// eased a little where they are strongest. { L, at } or null where no such line is near. Three numbers are looked for: how much to ease each side, and the bend between a and b.
// old: where a landing was that is there no more: the bend it had taken goes with it. a null: no landing at all, that bend is spread over the whole line
// cap(share of the way, which way it turns, on the landing): how tightly the steps may bend at most: a bend that is stronger is held there, and what is missing is shared out. The landing may bend until its side wall has no room
function eased(C, L, a, b, old = null, cap = null) {
  const N = Math.max(60, Math.ceil(L * 4)), h = L / N, z = C.L / L, K0 = Array.from({ length: N }, (_, i) => C.at((i + 0.5) * h * z).k * z), turn = K0.reduce((x, k) => x + k * h, 0); if (old) { const [i0, i1] = old.map((s) => clamp(Math.round(s / z / h), 0, N)), m = Math.max(2, Math.round(1.5 / h)), av = (x, y) => { const A = K0.slice(Math.max(0, x), Math.min(N, y)); return A.length > 1 ? A.reduce((p, q) => p + q, 0) / A.length : null; }, u = av(i0 - m, i0), v = av(i1, i1 + m); for (let i = i0; i < i1; i++) K0[i] = (u ?? v ?? 0) + ((v ?? u ?? 0) - (u ?? v ?? 0)) * (i + 0.5 - i0) / (i1 - i0); }
  const mean = K0.reduce((x, k) => x + Math.abs(k), 0) / N, W = K0.map((k) => (Math.abs(k) + 0.2 * mean + 1e-4) / (mean + 1e-4)), zone = Array.from({ length: N }, (_, i) => { const s = (i + 0.5) * h; return s < a ? 0 : s > b ? 1 : 2; });
  const H = cap && Array.from({ length: N }, (_, i) => [-cap((i + 0.5) / N, -1), cap((i + 0.5) / N, 1)]), held = (k, i) => clamp(k, H[i][0], H[i][1]);
  const s0 = C.at(0), s1 = C.at(C.L), t0 = Math.atan2(s0.d[1], s0.d[0]), run = (V) => { let t = t0, p = [...s0.p]; const T = [{ p, t }]; for (let i = 0; i < N; i++) { const x = (2 * i + 1) / N - 1, k = cap ? (zone[i] === 2 ? V[2] : held(K0[i] + V[0] + V[1] * x, i)) : a == null ? K0[i] + V[0] + V[1] * x + V[2] * (x * x - 1 / 3) : zone[i] === 2 ? V[2] : K0[i] + V[zone[i]] * W[i], m = t + (k * h) / 2; p = [p[0] + Math.cos(m) * h, p[1] + Math.sin(m) * h]; t += k * h; T.push({ p, t }); } return T; }, miss = (T) => { const e = T[N]; return [e.p[0] - s1.p[0], e.p[1] - s1.p[1], (e.t - t0 - turn) * 20]; };
  let V = [0, 0, a == null ? 0 : (turn - K0.reduce((x, k, i) => x + (zone[i] === 2 ? 0 : k * h), 0)) / Math.max(h, b - a)], T = run(V), M = miss(T); const size = (m) => Math.hypot(...m);
  for (let c = 0; c < 25 && size(M) > 1e-7; c++) {
    const J = [0, 1, 2].map((j) => { const Q = [...V]; Q[j] += 1e-6; return miss(run(Q)).map((x, i) => (x - M[i]) / 1e-6); }), A = [0, 1, 2].map((i) => [...[0, 1, 2].map((j) => J[j][i]), -M[i]]); for (let i = 0; i < 3; i++) { let q = i; for (let j = i + 1; j < 3; j++) if (Math.abs(A[j][i]) > Math.abs(A[q][i])) q = j; [A[i], A[q]] = [A[q], A[i]]; if (Math.abs(A[i][i]) < 1e-9) return null; for (let j = 0; j < 3; j++) if (j !== i) { const f = A[j][i] / A[i][i]; for (let k = i; k < 4; k++) A[j][k] -= f * A[i][k]; } }
    const d = [0, 1, 2].map((i) => A[i][3] / A[i][i]); let g = 1, Q, R, S; do { Q = V.map((v, i) => v + d[i] * g); R = run(Q); S = miss(R); g /= 2; } while (size(S) > size(M) && g > 1e-3); if (size(S) >= size(M)) break; V = Q; T = R; M = S;
  }
  if (size(M) > 1e-3 || Math.abs(V[2]) > (cap ? cap((a + b) / 2 / L, Math.sign(V[2]), true) : 0.25)) return null; return { L, at: (s) => { const x = Math.max(0, Math.min(N, s / h)), i = Math.min(N - 1, Math.floor(x)), u = x - i, t = T[i].t + (T[i + 1].t - T[i].t) * u; return { p: [T[i].p[0] + (T[i + 1].p[0] - T[i].p[0]) * u, T[i].p[1] + (T[i + 1].p[1] - T[i].p[1]) * u], d: [Math.cos(t), Math.sin(t)], k: (T[i + 1].t - T[i].t) / h }; } };
}
// widths given along a run, for its piece from share a to share b
function widePiece(st, r, a, b) { if (!r.wide) return null; const h = st.width / 2, w = widthsOf(r.wide, h / CELL), at = (u) => ({ l: r8(w.l(u) * CELL), r: r8(w.r(u) * CELL) }), W = [{ t: 0, ...at(a) }, ...r.wide.filter((q) => q.t > a + 0.03 && q.t < b - 0.03).map((q) => ({ ...q, t: +((q.t - a) / (b - a)).toFixed(4) })), { t: 1, ...at(b) }]; return W.every((q) => Math.abs(q.l - h) < 0.07 && Math.abs(q.r - h) < 0.07) ? null : W; }
const clean = (r, o) => { const { wide, flow, deep, line, c, ...q } = r, out = { ...q, ...o }; for (const k in out) if (out[k] == null) delete out[k]; return out; };

// run k along the curve C with a landing at each of the cuts [{ i: after which of its risers, D: how deep, in cells }], its treads T: the runs it becomes, for stored() of stairpull.js. own: how far along C its dots are
function divided(st, w, r, n, C, own, T, cuts) {
  const out = []; let s = 0, i0 = 0; for (let c = 0; c <= cuts.length; c++) { const q = cuts[c], i = (q ? q.i : n) - i0, b = q ? s + T * (i - 1) : C.L; if (!(b - s > 0.05)) return null; out.push({ ...w, P: piece(C, own, s, b), new: true, r: clean(r, { n: i, line: r.line, flow: q ? true : r.flow, wide: widePiece(st, r, s / C.L, b / C.L) }) }); if (q) { s = b + q.D; i0 = q.i; } } return out;
}
// run k with a landing `deep` inches deep after its i-th riser. stay: its two ends stay where they are and its treads share what is left, or, with a tread given, the landing takes as much more of the bend
// as makes the line that long; else the treads stay as deep as they are and what follows moves on
export function landed(st, pl, k, i, { deep = 48, stay = false, tread = 0 } = {}) {
  const f = pl.frames[k], n = f.n, r = st.runs[k], D = deep / CELL; if (!(i >= 2 && n - i >= 2)) return null; let T = f.n > 1 ? f.L / (n - 1) : st.tread / CELL; const full = st.runs.map((q, j) => ({ ...q, n: pl.flights[j] ?? q.n }));
  if (r.line) {
    if (stay) T = tread / CELL || (f.L - D) / (n - 2); if (T * CELL < RULES.stairSize.tread[0]) return null; const L = T * (n - 2) + D, W = placed({ ...st, runs: full }), bow = stay && tread, j = bow ? 1 : L / f.L, o = W[k].s, P0 = W[k].P.map((p) => add(o, sub(p, o), j)), a = T * (i - 1), b = a + D, C0 = curveOf(P0), C = bow ? eased(C0, L, a, b) : C0; if (!C) return null; const own = whereOn(C0, P0).map((s) => (s * C.L) / C0.L);
    const E = C.at(C.L), old = { e: f.e, w: f.we }, go = (w) => { const t = turnBy(old.w, E.d), q = sub(w.s, old.e), c = Math.cos(t), s = Math.sin(t); return { ...w, s: add(E.p, [q[0] * c - q[1] * s, q[0] * s + q[1] * c]), ang: w.ang + t }; }, two = divided(st, W[k], r, n, C, own, T, [{ i, D }]); return two && stored(st, [...W.slice(0, k), ...two, ...W.slice(k + 1).map(go)]);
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
// the one landing of a line moved, made deeper or taken out: the line keeps its ends and its length, and the bend that a landing takes on the inside of a turn goes along with it. null: it is done the plain way
function led(st, pl, u, k, m, to) {
  const r = u.st.runs[m], f = u.pl.frames[m], g = pl.frames[k], l = pl.landings.find((x) => x.run === k); if (!r.line || !l?.flow || u.cuts[m].length !== 1 || u.cuts.some((c, x) => x !== m && c.length)) return null;
  // the way as it is: the first run, the landing, the second run, each by its own curve
  const h = pl.frames[k + 1], La = g.L, Lb = La + l.flow.L, L = Lb + h.L, at = (s) => (s <= La ? { p: runPoint(g, Math.max(0, s)), d: wayAt(g, Math.max(0, s)) } : s >= Lb ? { p: runPoint(h, Math.min(h.L, s - Lb)), d: wayAt(h, Math.min(h.L, s - Lb)) } : l.flow.at(s - La)), C0 = { L, at: (s) => { const [x, y] = s <= La ? [0, La] : s >= Lb ? [Lb, L] : [La, Lb], u = Math.max(x, s - 0.05), v = Math.min(y, s + 0.05); return { ...at(s), k: turnBy(at(u).d, at(v).d) / (v - u || 1) }; } };
  const n = f.n, q = to && { ...u.cuts[m][0], ...to }; if (q && !(q.i >= 2 && n - q.i >= 2)) return null; const W = placed({ ...u.st, runs: u.st.runs.map((x, i) => ({ ...x, n: u.pl.flights[i] ?? x.n })) }), Z = placed({ ...st, runs: st.runs.map((x, i) => ({ ...x, n: pl.flights[i] ?? x.n })) }), own = whereOn({ L, at }, [...Z[k].P.slice(0, -1), ...Z[k + 1].P.slice(1)]), was = new Set(wrongs(st, pl.rise, pl.slab) || []); let first = null; const tight = (p) => p.build && layoutOf(p).say && !layoutOf(pl).say;      // no room for a side wall, a rail, a string
  // first as if there were no landing: one even sweep. Then a landing in it where it is asked for, the line as long as it is, or, where the steps would come out too narrow on the inside of the bend, a little longer
  const S0 = eased(C0, L, null, null, [La, Lb]); if (!S0) return null;
  // a stair that is too tight for the code already may stay as tight as it is
  const wd = widthsOf(u.st.runs[m].wide, u.st.width / 2 / CELL), had = [...was].some((x) => /^(narrow|walk)/.test(x)) ? Math.max(...[[0, La], [Lb, L]].flatMap(([x, y]) => Array.from({ length: 24 }, (_, i) => Math.abs(C0.at(x + ((y - x) * (i + 0.5)) / 24).k)))) : 0;
  for (const [more, share] of q ? [[0, 0.98], [0.1, 0.97], [0.25, 0.96], [0.5, 0.95], [1, 0.95], [1, 0.75]] : [[0]]) {
    const M = L + (more / CELL) * (n - 1), T = q ? (M - q.D) / (n - 2) : 0; if (q && T * CELL < RULES.stairSize.tread[0]) return first;
    const cap = (t, way, flat) => { const y = way > 0 ? wd.r(t) : wd.l(t); if (flat) return 0.85 / (y + (u.st.build?.side?.[way > 0 ? 'r' : 'l']?.thick || 0) / CELL); return Math.max(had, share * Math.max(0.002, Math.min(y > 2 ? (1 - 10 / CELL / T) / (y - 2) : Infinity, (1 - 6 / CELL / T) / y))); };
    const a = q ? T * (q.i - 1) : null, C = q ? eased(S0, M, a, a + q.D, null, cap) : S0, two = C && divided(u.st, W[m], r, n, C, own.map((s) => (s * M) / L), T, q ? [q] : []), set = two && stored(u.st, [...W.slice(0, m), ...two, ...W.slice(m + 1)]); if (!set) continue;
    if (tight(stairPlan({ ...u.st, ...set }, pl.rise, pl.slab))) continue; const now = wrongs({ ...u.st, ...set }, pl.rise, pl.slab); if (!now) continue; first ||= set; if (now.every((x) => was.has(x) || !/^(narrow|walk)/.test(x))) return set;
  }
  return first;
}
// one of them moved to after its i-th riser, made D cells deep, or (null) taken out
export function cutSet(st, pl, k, to) { const u = unlanded(st, pl); if (!u) return null; const { m } = u.at[k], j = u.at.slice(0, k).filter((q) => q.m === m).length, had = u.cuts[m][j]; if (to && had && (to.i ?? had.i) === had.i && Math.abs((to.D ?? had.D) - had.D) < 0.01) return { runs: st.runs }; const cuts = u.cuts.map((c, x) => (x !== m ? c : to ? c.map((q, y) => (y === j ? { ...q, ...to } : q)) : c.filter((_, y) => y !== j))), set = led(st, pl, u, k, m, to) || relanded(u.st, u.pl, cuts); return set && { x: u.st.x, y: u.st.y, a: u.st.a, tread: u.st.tread, ...(u.st.build ? { build: u.st.build } : {}), ...set }; }
// the climb with no landing in it that has the most risers: { n, at(j): the run and the riser in it that is its j-th }
export function longest(pl) { let best = null, cur = []; const end = () => { const n = cur.reduce((a, f) => a + f.n, 0); if (n && (!best || n > best.n)) { const L = cur; best = { n, at: (j) => { let k = 0, i = j; while (k < L.length - 1 && i > L[k].n) i -= L[k++].n; return { k: L[k].k, i }; } }; } cur = []; }; for (const f of pl.frames || []) { cur.push(f); if (pl.landings.some((l) => l.run === f.k)) end(); } end(); return best; }
// ways to put a landing in the middle of the longest climb, or as many as it takes to have none over `most` inches, one at a time. First with both ends where they are: in the middle, then a little below and
// above it; then growing
export function* landing(st, rise, slab, { most = 0 } = {}) {
  const plan = (q) => stairPlan(q, rise, slab), go = (stay, off, over = 0) => { let q = st, pl = plan(q), one = false; for (let c = 0; c < 8; c++) { const L = longest(pl); if (!L || (most ? L.n * pl.R <= most + 1e-6 : one)) break; const parts = most ? Math.ceil(L.n / Math.floor(most / pl.R + 1e-6)) : 2, p = L.at(Math.round(L.n / parts)), f = pl.frames[p.k], i = clamp(p.i + off, 2, f.n - 2), T = f.L / (f.n - 1), turns = f.c ? (1.9 / Math.abs(f.c)) * CELL : 1e9, deep = Math.min(turns, clamp(Math.floor((f.L - (GOOD / CELL) * (f.n - 2)) * CELL), RULES.stairLanding.value, 48)); if (f.n < 4) return null;
    if (most && Math.max(i, parts === 2 ? L.n - Math.round(L.n / parts) - off : 0) * pl.R > most + 1e-6) return null; const share = (f.L * CELL - deep) / (f.n - 2); if (stay && !over && (share < LEAST - 1e-6 || T * CELL < LEAST)) return null; if (over && !st.runs[p.k]?.line) return null; const set = landed(q, pl, p.k, i, { deep: stay ? deep : Math.min(48, turns), stay, ...(over ? { tread: Math.max(share, LEAST - over / 2) + over } : {}) }); if (!set) return null; q = { ...q, ...set }; pl = plan(q); one = true; if (pl.say || (f.c && !pl.landings.find((l) => l.run === p.k)?.flow && made(q))) return null; } return one ? q : null; };
  const each = function* (stay, offs, overs = [0]) { for (const over of overs) for (const off of offs) { const q = go(stay, off, over); if (q) yield q; } }; yield* each(true, [0, 1, -1, 2, -2, 3, -3, 4, -4]); yield* each(true, [0, 2, -2, 4, -4], [0.5, 1, 1.5, 2, 2.5, 3]); yield* each(false, [0, 2, -2, 4, -4]);
}

// a landing asked for by hand: in the middle of the longest climb, as well as it can be there. The set of a setStair, or null where no climb is long enough
export function withLanding(st0, rise, slab) { const st = st0.shape === 'runs' ? st0 : asRuns(st0, rise) && { ...st0, ...asRuns(st0, rise), rail: st0.rail, mat: st0.mat, body: st0.body }; if (!st) return null; const was = new Set(wrongs(st, rise, slab) || []); let first = null, n = 0; for (const q of landing(st, rise, slab)) { first ||= q; if ((wrongs(q, rise, slab) || ['x']).every((k) => was.has(k) || !/^(narrow|walk|tread|off)/.test(k))) return changed(st0, q); if (++n > 24) break; } return first && changed(st0, first); }

// ---------- what the code speaks against, and what puts it right ----------
const KEYS = ['x', 'y', 'a', 'shape', 'width', 'tread', 'riser', 'runs', 'rail', 'build'];
export const changed = (st, q) => Object.fromEntries(KEYS.filter((k) => q[k] !== undefined && JSON.stringify(q[k]) !== JSON.stringify(st[k])).map((k) => [k, q[k]]));
// what is wrong with a stair in itself, as analyze.js names it (without what stands round it)
export function wrongs(st, rise, slab, walled) {
  const pl = stairPlan(st, rise, slab); if (pl.say || !pl.steps) return null; const out = stairSense(pl, walled).map((q) => q.key);
  if (!pl.frames && pl.width < RULES.stairWidth.value) out.push('width'); if (!pl.frames && pl.T < LEAST) out.push('tread'); if (pl.rails?.length && (pl.rails[0].h < RULES.stairRailH.value || pl.rails[0].h > RULES.stairRailH.max)) out.push('railh'); if (pl.rails?.some((r) => (r.kind || 'posts') === 'posts')) out.push('gap');
  if (pl.R > RULES.stairRiserAll.value + 1e-9) out.push('riser'); if (pl.flightRise > RULES.stairFlight.value + 1e-9) out.push('flight'); return out;
}
// a stair with n risers. A drawn line keeps its two ends and shares them out, if the treads stay deep enough; a stair of one straight run may too; else what follows each run moves on with its end
function risers(st, pl, rise, slab, n) {
  let riser = Math.ceil((rise / n) * 4 - 1e-6) / 4; if (Math.ceil(rise / riser - 1e-9) !== n) riser = Math.ceil((rise / n) * 1000) / 1000; if (!pl.frames) return [{ ...st, riser }]; const c = [...pl.flights], more = n - pl.n; for (let i = 0; i < Math.abs(more); i++) c[c.length - 1 - (i % c.length)] += Math.sign(more); if (c.some((x) => x < 2)) return [];
  const deep = (k) => (pl.frames[k].L * CELL) / (c[k] - 1), lines = st.runs.every((r) => r.line), out = []; if (lines && c.every((_, k) => deep(k) >= LEAST - 1e-6)) out.push({ ...st, riser, runs: st.runs.map((r, k) => ({ ...r, n: c[k] })) }); if (!lines && st.runs.length === 1 && deep(0) >= LEAST - 1e-6 && st.runs.every((r) => !r.line)) out.push({ ...st, riser, tread: +deep(0).toFixed(4), runs: [{ ...st.runs[0], n: c[0] }] });
  let q = { ...st, riser, runs: st.runs.map((r, k) => ({ ...r, n: c[k] })) }; if (lines) { const p = stairPlan(q, rise, slab); out.push({ ...q, ...treadSet(q, p, Math.max(GOOD, Math.min(pl.T, 27.5 - (2 * rise) / n))) }); return out; }
  pl.frames.forEach((f, k) => { if (f.line || c[k] === f.n || k === pl.frames.length - 1) return; const a = f.L, b = ((c[k] - 1) * st.tread) / CELL, F = stairPlan({ ...q }, rise, slab).frames[k], e0 = runEnd(F.s, F.w, f.c, a), e1 = runEnd(F.s, F.w, f.c, b); q = { ...q, runs: movedRuns(q, k + 1, e0.e, e0.we, e1.e, e1.we) }; }); out.push(q); return out;
}
const SIDE = { l: 'left', r: 'right' };
// ways to put right what `key` names, the best first: [{ t: what it does, st: the stair as it would be }]
export function cures(st, rise, slab, key) {
  const pl = stairPlan(st, rise, slab); if (pl.lift || pl.say) return []; const B = st.build, [what, x] = key.split(':'), R = (n) => `${n} risers of ${say(rise / n)}`, with_ = (part, s, v) => ({ ...st, build: { ...B, [part]: { ...B[part], [s]: v } } }), up = (o) => ({ ...st, rail: { l: true, r: true, h: 36, mat: 'steel', kind: 'posts', ...st.rail, ...o } });
  const count = (n) => risers(st, pl, rise, slab, n).map((q) => ({ t: R(n), st: q }));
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
  if (what === 'width') { const least = RULES.stairWidth.value, L = st.runs?.some((r) => r.wide) ? { ...st, runs: st.runs.map((r) => (r.wide ? { ...r, wide: r.wide.map((w) => { const d = Math.max(0, least - w.l - w.r) / 2; return { ...w, l: w.l + d, r: w.r + d }; }) } : r)) } : st; return [{ t: `${least} in wide`, st: { ...L, ...(st.width < least ? widthSet(L, least) : {}) } }]; }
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
export function offers(st, rise, slab, keys) {
  const own = wrongs(st, rise, slab) || [], skip = own.filter((k) => !keys.includes(k)), each = {}, set = (q) => changed(st, q); for (const k of keys) { if (!own.includes(k)) continue; const c = cure(st, rise, slab, k); if (c) each[k] = { t: c.t, set: set(c.st) }; }
  const all = keys.length > 1 ? cureAll(st, rise, slab, undefined, undefined, skip) : null; return { each, all: all && all.t.length ? { t: all.t, set: set(all.st), left: all.left, n: keys.filter((k) => own.includes(k)).length } : null };
}

