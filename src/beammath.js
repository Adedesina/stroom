// beammath.js: what a beam or a post does under load, and what it can take (docs/geometry/STRUCTURE.md). Pure numbers: no drawing, no page, no state.
// Units: pounds and inches throughout (psi, lb, lb-in, lb/in). Down is positive for loads and sag; a moment that sags the beam is positive.
// Wood and steel by allowable stress (NDS 2018, AISC 360-16 ASD), concrete by strength (ACI 318-19). Every result is a demand beside a limit. None of it says that anything is safe.

// ---------- statics ----------
// A straight beam of one section on any number of props. L: its length; props: [x...] from its start; fix: [left, right], an end built in; loads: [{ w, a, b }] (lb/in from a to b) or [{ P, at }]
// Gives { R: [at each prop], M0: [moment held at a built-in end], at(x) -> { V, M, y }, xs } or { say } when it would fall or turn over
// inches: two places on a beam nearer than this are one. A piece between them would be so stiff beside the others that the sums lose all their figures
const TINY = 0.01;
export function solve({ L, props, loads = [], EI = 1, fix = [false, false] }) {
  const P = [...new Set(props.map((x) => (Math.abs(x) < TINY ? 0 : Math.abs(x - L) < TINY ? L : +x.toFixed(6))))].sort((a, b) => a - b); if (!(L > 0)) return { say: 'it has no length' };
  if (!P.length) return { say: 'nothing holds it' }; if (P.length < 2 && !((fix[0] && P[0] === 0) || (fix[1] && Math.abs(P[0] - L) < 1e-6))) return { say: 'it is held at one place only' };
  const kept = [], X = [...new Set([0, L, ...P, ...loads.flatMap((q) => (q.P != null ? [q.at] : [q.a, q.b]))].map((x) => +Math.max(0, Math.min(L, x)).toFixed(6)))].sort((a, b) => a - b).filter((x, i, A) => { const pin = (q) => q === 0 || q === +L.toFixed(6) || P.includes(q); if (pin(x)) return kept.push(x); return !(kept.length && x - kept.at(-1) < TINY) && !A.some((q, j) => j > i && q - x < TINY && pin(q)) && kept.push(x); }), n = X.length, N = 2 * n, K = Array.from({ length: N }, () => new Float64Array(N)), F = new Float64Array(N), ix = (x) => X.reduce((m, q, i) => (Math.abs(q - x) < Math.abs(X[m] - x) ? i : m), 0);
  const seg = X.slice(1).map((x, i) => { const l = x - X[i], m = (x + X[i]) / 2; return { l, w: loads.reduce((s, q) => (q.P == null && q.a < m && q.b > m ? s + q.w : s), 0) }; });
  // four numbers an element: sag and slope at both ends. The load on it goes to its ends as the forces that would hold it still
  const ke = (l) => { const k = EI / l ** 3; return [[12, 6 * l, -12, 6 * l], [6 * l, 4 * l * l, -6 * l, 2 * l * l], [-12, -6 * l, 12, -6 * l], [6 * l, 2 * l * l, -6 * l, 4 * l * l]].map((r) => r.map((x) => x * k)); }, fe = (l, w) => [(w * l) / 2, (w * l * l) / 12, (w * l) / 2, (-w * l * l) / 12];
  seg.forEach(({ l, w }, i) => { const k = ke(l), f = fe(l, w); for (let a = 0; a < 4; a++) { F[2 * i + a] += f[a]; for (let b = 0; b < 4; b++) K[2 * i + a][2 * i + b] += k[a][b]; } });
  for (const q of loads) if (q.P != null) F[2 * ix(Math.max(0, Math.min(L, q.at)))] += q.P;
  const held = new Set(P.map((x) => 2 * ix(x))); if (fix[0]) held.add(1); if (fix[1]) held.add(N - 1); const free = [...Array(N).keys()].filter((i) => !held.has(i)), u = new Float64Array(N);
  const A = free.map((i) => [...free.map((j) => K[i][j]), F[i]]), m = free.length;
  for (let c = 0; c < m; c++) { let p = c; for (let r = c + 1; r < m; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r; if (Math.abs(A[p][c]) < 1e-14 * EI) return { say: 'it can turn over' }; [A[c], A[p]] = [A[p], A[c]]; for (let r = c + 1; r < m; r++) { const k = A[r][c] / A[c][c]; if (k) for (let j = c; j <= m; j++) A[r][j] -= k * A[c][j]; } }
  for (let c = m - 1; c >= 0; c--) { let s = A[c][m]; for (let j = c + 1; j < m; j++) s -= A[c][j] * u[free[j]]; u[free[c]] = s / A[c][c]; }
  const force = (i) => { let s = -F[i]; for (let j = 0; j < N; j++) s += K[i][j] * u[j]; return -s; }, S = seg.map(({ l, w }, i) => { const k = ke(l), f = fe(l, w), q = [0, 1].map((a) => k[a].reduce((s, x, b) => s + x * u[2 * i + b], 0) - f[a]); return { V: -q[0], M: q[1] }; });      // shear and moment at the near end of each element
  const at = (x) => { let i = seg.findIndex((_, k) => x <= X[k + 1] + 1e-9); if (i < 0) i = seg.length - 1; const t = Math.max(0, Math.min(seg[i].l, x - X[i])), { l, w } = seg[i], s = t / l, [a, b, c, d] = [u[2 * i], u[2 * i + 1], u[2 * i + 2], u[2 * i + 3]]; return { V: S[i].V - w * t, M: S[i].M + S[i].V * t - (w * t * t) / 2, y: a * (1 - 3 * s * s + 2 * s ** 3) + b * l * (s - 2 * s * s + s ** 3) + c * (3 * s * s - 2 * s ** 3) + d * l * (s ** 3 - s * s) + (w * t * t * (l - t) ** 2) / (24 * EI) }; };
  return { R: P.map((x) => force(2 * ix(x))), props: P, M0: [fix[0] ? force(1) : 0, fix[1] ? force(N - 1) : 0], at, X };
}
// The worst of all the ways the loads that come and go can lie: on each stretch between props, or past the last one, or not. dead, live, roof (snow, or people on a roof), wind (upwards: less than nought): loads as above
// loaded(...) solves each once: { at(k) } or { say }. k: [on dead, on live, on roof, on wind]. worst(...) is that for one k
// { Mmax, Mmin, V(skip): the most shear farther than skip from any prop's face, y: the most sag under live alone and under all, R: [{ max, min, dead, live, roof, wind }], spans, sag(x) }
export function worst({ k = [1, 1], ...o }) { const q = loaded(o); return q.say ? q : q.at(k); }
// The joists of a row are nearly all alike, and a drag leaves most beams as they were: what was solved is kept, and nothing that comes out of here is ever written to
const had = new Map(); export function loaded(o) { const key = JSON.stringify([o.L, o.props, o.dead, o.live, o.roof, o.wind, o.EI, o.fix, o.faces]); let r = had.get(key); if (!r) { r = solved(o); if (!r.say) { const ks = new Map(), at = r.at; r = { at: (k) => { const n = k.join(); let q = ks.get(n); if (!q) ks.set(n, (q = at(k))); return q; } }; } if (had.size > 600) for (const k of [...had.keys()].slice(0, 200)) had.delete(k); had.set(key, r); } return r; }
function solved({ L, props, dead = [], live = [], roof = [], wind = [], EI, fix, faces = null }) {
  const D = solve({ L, props, loads: dead, EI, fix }); if (D.say) return D; const P = D.props, cut = [...new Set([0, ...P, L])].sort((a, b) => a - b).filter((x, i, A) => !i || x - A[i - 1] > 1e-6), spans = cut.slice(1).map((b, i) => ({ a: cut[i], b, l: b - cut[i], end: !(P.some((p) => Math.abs(p - cut[i]) < 1e-6) && P.some((p) => Math.abs(p - b) < 1e-6)) }));
  const all = [live, roof, wind].flatMap((Q, kind) => spans.map((s, i) => { const q = Q.flatMap((o) => (o.P != null ? (o.at >= s.a && (o.at < s.b || (i === spans.length - 1 && o.at <= s.b)) ? [o] : []) : Math.min(o.b, s.b) - Math.max(o.a, s.a) > 1e-6 ? [{ ...o, a: Math.max(o.a, s.a), b: Math.min(o.b, s.b) }] : [])); return q.length ? { kind: kind + 1, r: solve({ L, props, loads: q, EI, fix }) } : null; })).filter(Boolean);
  const xs = [...new Set([...D.X, ...all.flatMap((c) => c.r.X), ...spans.flatMap((s) => Array.from({ length: 49 }, (_, i) => s.a + (s.l * i) / 48))])].sort((a, b) => a - b), pos = (x) => Math.max(0, x), neg = (x) => Math.min(0, x), one = (x) => x, dAt = xs.map((x) => D.at(x)), cAt = xs.map((x) => all.map((c) => c.r.at(x)));
  const sumR = (i, kind, f) => all.reduce((s, c) => (c.kind === kind ? s + f(c.r.R[i]) : s), 0), R0 = P.map((_, i) => ({ dead: D.R[i], live: sumR(i, 1, one), roof: sumR(i, 2, one), wind: sumR(i, 3, one), most: { live: sumR(i, 1, pos), roof: sumR(i, 2, pos), wind: sumR(i, 3, neg) } }));
  return { at: (k) => {
    const C = all.filter((c) => k[c.kind]), K = C.map((c) => k[c.kind]), pick = all.map((c, i) => i).filter((i) => k[all[i].kind]), over = (c, key, f) => c.reduce((s, q, i) => s + K[i] * f(q[key]), 0);
    const rows = xs.map((x, j) => { const d = dAt[j], c = pick.map((i) => cAt[j][i]), sum = (key, f) => k[0] * d[key] + over(c, key, f); return { x, Mp: sum('M', pos), Mn: sum('M', neg), Vp: sum('V', pos), Vn: sum('V', neg), yl: [over(c, 'y', pos), over(c, 'y', neg)], yt: [sum('y', pos), sum('y', neg)], M: sum('M', one) }; });
    // on each side of a prop or a point load the shear jumps: both sides are read
    const near = (x, e) => { const d = D.at(x + e), c = C.map((q) => q.r.at(x + e)); return Math.max(Math.abs(k[0] * d.V + over(c, 'V', pos)), Math.abs(k[0] * d.V + over(c, 'V', neg))); };
    const V = (skip = 0) => { let v = 0; const off = (x) => P.every((p, i) => Math.abs(x - p) >= skip + (faces?.[i] || 0) - 1e-6); for (const x of new Set([...D.X, ...C.flatMap((c) => c.r.X), ...P.flatMap((p, i) => [p - skip - (faces?.[i] || 0), p + skip + (faces?.[i] || 0)])])) if (x > -1e-6 && x < L + 1e-6 && off(x)) for (const e of [-1e-5, 1e-5]) if (x + e > 0 && x + e < L) v = Math.max(v, near(x, e)); return v; };
    const sag = spans.map((s) => { const r = rows.filter((q) => q.x >= s.a - 1e-6 && q.x <= s.b + 1e-6), most = (key) => r.reduce((m, q) => { for (const y of q[key]) if (Math.abs(y) > Math.abs(m.y)) m = { y, x: q.x }; return m; }, { y: 0, x: s.a }); return { ...s, live: most('yl'), all: most('yt') }; });
    const top = rows.reduce((m, q) => (q.Mp > m.Mp ? q : m)), low = rows.reduce((m, q) => (q.Mn < m.Mn ? q : m));
    return { Mmax: top.Mp, xMax: top.x, Mmin: low.Mn, xMin: low.x, V, sag, spans, rows, k, R: P.map((_, i) => ({ max: k[0] * D.R[i] + C.reduce((s, c, j) => s + K[j] * pos(c.r.R[i]), 0), min: k[0] * D.R[i] + C.reduce((s, c, j) => s + K[j] * neg(c.r.R[i]), 0), ...R0[i] })), props: P, y: (x) => k[0] * D.at(x).y + C.reduce((s, c, j) => s + K[j] * c.r.at(x).y, 0) };
  } };
}
// ---------- a beam that is curved in the plan, held up and held from rolling over at its two ends, free to bend there ----------
// Vlasov's equations of a curved bar. y: down, b: its slope, r: how far it rolls, M, T, V: bending, twist, shear; k: 1 / radius (either way), q: load. M = EI (k r - y''), T = GJ (r' + k y'), M' = V - k T, T' = k M, V' = -q
// L: along the curve. Gives rows of [y, b, r, M, T, V, V past a load] at X
export function arcSolve({ L, k, loads = [], EI, GJ, X }) {
  const run = (y, on) => { const out = []; y = [...y]; X.forEach((x, i) => { const P = on ? loads.reduce((s, q) => (q.P != null && Math.abs(q.at - x) < 2e-6 ? s + q.P : s), 0) : 0, V0 = y[5]; y[5] -= P; out.push([...y.slice(0, 5), V0, y[5]]); const z = X[i + 1]; if (z == null) return; const m = (x + z) / 2, q = on ? loads.reduce((s, o) => (o.P == null && o.a < m && o.b > m ? s + o.w : s), 0) : 0, h = z - x, d = (v) => [v[1], k * v[2] - v[3] / EI, v[4] / GJ - k * v[1], v[5] - k * v[4], k * v[3], -q], add = (v, w, c) => v.map((a, j) => a + w[j] * c); for (let n = 0; n < 1; n++) { const a = d(y), b = d(add(y, a, h / 2)), c = d(add(y, b, h / 2)), e = d(add(y, c, h)); y = y.map((v, j) => v + (h / 6) * (a[j] + 2 * b[j] + 2 * c[j] + e[j])); } }); return out; };
  // three things at its start are not known (slope, twist, shear); three at its end are (no sag, no roll, no bending)
  const one = [[0, 1, 0, 0, 0, 0], [0, 0, 0, 0, 1, 0], [0, 0, 0, 0, 0, 1]].map((y) => run(y, false)), P = run([0, 0, 0, 0, 0, 0], true), E = [0, 2, 3], A = E.map((e) => [...one.map((o) => o.at(-1)[e]), -P.at(-1)[e]]), size = [0, 1, 2].map((c) => Math.max(...A.map((r) => Math.abs(r[c]))) || 1); for (const r of A) { for (let c = 0; c < 3; c++) r[c] /= size[c]; const m = Math.max(...r.slice(0, 3).map(Math.abs)) || 1; for (let c = 0; c < 4; c++) r[c] /= m; }
  for (let c = 0; c < 3; c++) { let p = c; for (let r = c; r < 3; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r; [A[c], A[p]] = [A[p], A[c]]; for (let r = 0; r < 3; r++) if (r !== c) { const f = A[r][c] / A[c][c]; for (let j = c; j < 4; j++) A[r][j] -= f * A[c][j]; } } const u = [0, 1, 2].map((c) => A[c][3] / A[c][c] / size[c]);
  return P.map((r, i) => r.map((v, j) => v + u.reduce((s, x, c) => s + x * one[c][i][j], 0)));
}
// the same as loaded(), for a curved beam: at(k) -> what worst() gives, with T in its rows and Tmax
export function curved({ L, k, dead = [], live = [], roof = [], wind = [], EI, GJ }) {
  const Q = [dead, live, roof, wind], X = [...new Set([...Array.from({ length: 65 }, (_, i) => (L * i) / 64), ...Q.flat().flatMap((q) => (q.P != null ? [q.at] : [q.a, q.b]))].map((x) => +Math.max(0, Math.min(L, x)).toFixed(6)))].sort((a, b) => a - b), S = Q.map((loads) => (loads.length ? arcSolve({ L, k, loads, EI, GJ, X }) : null)), R = [0, 1].map((e) => S.map((r) => (r ? (e ? -r.at(-1)[6] : r[0][5]) : 0)));
  return { at: (on) => {
    const sum = (i, j, f = (x) => x) => S.reduce((s, r, n) => (r && on[n] ? s + on[n] * (n ? f(r[i][j]) : r[i][j]) : s), 0), pos = (x) => Math.max(0, x), neg = (x) => Math.min(0, x), rows = X.map((x, i) => ({ x, Mp: sum(i, 3, pos), Mn: sum(i, 3, neg), M: sum(i, 3), T: Math.max(Math.abs(sum(i, 4, pos)), Math.abs(sum(i, 4, neg))), V: Math.max(...[5, 6].flatMap((j) => [Math.abs(sum(i, j, pos)), Math.abs(sum(i, j, neg))])), y: sum(i, 0), yl: on[1] && S[1] ? on[1] * S[1][i][0] : 0 })), top = rows.reduce((m, q) => (q.Mp > m.Mp ? q : m)), low = rows.reduce((m, q) => (q.Mn < m.Mn ? q : m)), span = { a: 0, b: L, l: L, end: false }, far = (key) => rows.reduce((m, q) => (Math.abs(q[key]) > Math.abs(m.y) ? { y: q[key], x: q.x } : m), { y: 0, x: 0 });
    return { Mmax: top.Mp, xMax: top.x, Mmin: low.Mn, xMin: low.x, Tmax: Math.max(...rows.map((q) => q.T)), V: () => Math.max(...rows.map((q) => q.V)), sag: [{ ...span, live: far('yl'), all: far('y') }], spans: [span], rows, k: on, props: [0, L], R: R.map((r) => ({ max: r.reduce((s, x, n) => s + on[n] * (n ? pos(x) : x), 0), min: r.reduce((s, x, n) => s + on[n] * (n ? neg(x) : x), 0), dead: r[0], live: r[1], roof: r[2], wind: r[3], most: { live: pos(r[1]), roof: pos(r[2]), wind: neg(r[3]) } })), y: (x) => { let i = X.findIndex((z) => z >= x); if (i <= 0) return rows[i < 0 ? X.length - 1 : 0].y; const t = (x - X[i - 1]) / (X[i] - X[i - 1]); return rows[i - 1].y * (1 - t) + rows[i].y * t; } };
  } };
}
// how stiff a full rectangle is against twist (Roark, a and b its half sides)
export const twistJ = (b, d) => { const [s, l] = b < d ? [b / 2, d / 2] : [d / 2, b / 2]; return l * s ** 3 * (16 / 3 - 3.36 * (s / l) * (1 - s ** 4 / (12 * l ** 4))); };
// how much better a moment that changes along a stretch is than an even one, for tipping (AISC 360-16 F1-1). M: |moment| anywhere from a to b
export function evenness(M, a, b) { const m = (f) => Math.abs(M(a + (b - a) * f)); let top = 0; for (let i = 0; i <= 60; i++) top = Math.max(top, m(i / 60)); const d = 2.5 * top + 3 * m(0.25) + 4 * m(0.5) + 3 * m(0.75); return d ? (12.5 * top) / d : 1; }

// ---------- wood (NDS 2018) ----------
export const rect = (b, d) => ({ A: b * d, S: (b * d * d) / 6, I: (b * d ** 3) / 12, b, d });
// the length that counts for tipping, for an even load over the length lu between props (Table 3.3.3)
export const lengthE = (lu, d) => (lu / d < 7 ? 2.06 * lu : 1.63 * lu + 3 * d);
// tipping sideways: CL, 3.3.3. le: that length; Fbs: the bending value with every other factor but Cfu, CV and CL
export function woodCL({ b, d, le, Fbs, Emin }) { if (!le || d <= b) return { CL: 1, RB: 0 }; const RB = Math.sqrt((le * d) / (b * b)), a = (1.2 * Emin) / (RB * RB) / Fbs, q = (1 + a) / 1.9; return { CL: q - Math.sqrt(q * q - a / 0.95), RB, FbE: a * Fbs }; }
// glued laminated: CV, 5.3.6. x: 20 for southern pine, 10 for the others. L in inches, between the places where the moment is nought
export const glulamCV = ({ b, d, L, x = 10 }) => Math.min(1, ((21 * 12) / L) ** (1 / x) * (12 / d) ** (1 / x) * (5.125 / Math.min(b, 10.75)) ** (1 / x));
export const seatCb = (lb, fromEnd = 0) => (lb < 6 && fromEnd >= 3 ? (lb + 0.375) / lb : 1);      // 3.10.4
// v: { Fb, FbNeg?, Fv, Fcp, E, Emin }; f: the factors that apply, by name
export function woodBending({ b, d, v, f = {}, le = 0, CV = null, neg = false }) {
  const Fb = neg && v.FbNeg ? v.FbNeg : v.Fb, all = ['CD', 'CM', 'Ct', 'CF', 'Cr', 'Ci'].reduce((m, k) => m * (f[k] ?? 1), 1), Fbs = Fb * all, { CL, RB, FbE } = woodCL({ b, d, le, Fbs, Emin: v.Emin * (f.CMe ?? 1) * (f.Ct ?? 1) }); return { Fb: Fbs * (CV == null ? CL : f.both ? CL * CV : Math.min(CL, CV)) * (f.Cfu ?? 1), Fbs, CL, RB, FbE, CV };
}
export const woodShear = (v, f = {}) => v.Fv * (f.CD ?? 1) * (f.CMv ?? 1) * (f.Ct ?? 1);
// a post, 3.7.1: P that it may carry. leB, leD: free lengths against each side; c: 0.8 sawn, 0.85 round, 0.9 glued
export function woodPost({ b, d, leB, leD, v, f = {}, c = 0.8, A = b * d }) { const s = Math.max(leB / b, leD / d), Fcs = v.Fc * (f.CD ?? 1) * (f.CFc ?? 1), FcE = s ? (0.822 * v.Emin) / (s * s) : Infinity, a = FcE / Fcs, q = (1 + a) / (2 * c), CP = Number.isFinite(a) ? q - Math.sqrt(q * q - a / c) : 1; return { P: Fcs * CP * A, CP, slender: s, Fc: Fcs * CP }; }

// ---------- steel (AISC 360-16, allowable strength) ----------
export const ES = 29e6, OMEGA_B = 1.67;
const lam = (Fy) => Math.sqrt(ES / Fy);
// bending of a wide flange or a channel about its strong axis, F2 and F3. Lb: between places where it is held from tipping
export function steelBending(s, { Fy, Lb = 0, Cb = 1 }) {
  const Mp = Fy * s.Zx, ho = s.ho ?? s.d - s.tf, c = s.k === 'C' ? (ho / 2) * Math.sqrt(s.Iy / s.Cw) : 1, rts = s.rts ?? Math.sqrt(Math.sqrt(s.Iy * s.Cw) / s.Sx), Lp = 1.76 * s.ry * lam(Fy), q = (s.J * c) / (s.Sx * ho), Lr = 1.95 * rts * (ES / (0.7 * Fy)) * Math.sqrt(q + Math.sqrt(q * q + 6.76 * ((0.7 * Fy) / ES) ** 2));
  let Mn = Mp, how = 'yields'; if (Lb > Lp) { const m = Lb <= Lr ? Cb * (Mp - (Mp - 0.7 * Fy * s.Sx) * ((Lb - Lp) / (Lr - Lp))) : ((Cb * Math.PI ** 2 * ES) / (Lb / rts) ** 2) * Math.sqrt(1 + 0.078 * q * (Lb / rts) ** 2) * s.Sx; if (m < Mp) { Mn = m; how = 'tips'; } }
  const l = s.bf / ((s.k === 'C' ? 1 : 2) * s.tf), lp = 0.38 * lam(Fy), lr = lam(Fy); if (l > lp) { const m = l <= lr ? Mp - (Mp - 0.7 * Fy * s.Sx) * ((l - lp) / (lr - lp)) : (0.9 * ES * Math.max(0.35, Math.min(0.76, 4 / Math.sqrt((s.d - 2 * s.tf) / s.tw))) * s.Sx) / (l * l); if (m < Mn) { Mn = m; how = 'flange buckles'; } }
  return { Mn, Ma: Mn / OMEGA_B, Mp, Lp, Lr, how };
}
// a square or rectangular tube, F7. b: flat width, t: design wall (0.93 of the nominal one)
export function tubeBending(s, { Fy, Lb = 0, Cb = 1 }) {
  const Mp = Fy * s.Zx, lf = (s.bw ?? s.b - 3 * s.t) / s.t, lw = (s.hw ?? s.d - 3 * s.t) / s.t; let Mn = Mp, how = 'yields'; const take = (m, h) => { if (m < Mn) { Mn = m; how = h; } };
  if (lf > 1.4 * lam(Fy)) { const w = lf * s.t, be = Math.min(w, 1.92 * s.t * lam(Fy) * (1 - (0.38 / lf) * lam(Fy))), I = s.Ix - 2 * ((w - be) * s.t * ((s.d - s.t) / 2) ** 2); take(Fy * (I / (s.d / 2)), 'flange buckles'); } else if (lf > 1.12 * lam(Fy)) take(Mp - (Mp - Fy * s.Sx) * (3.57 * lf / lam(Fy) - 4), 'flange buckles');
  if (lw > 2.42 * lam(Fy)) take(Mp - (Mp - Fy * s.Sx) * (0.305 * lw / lam(Fy) - 0.738), 'web buckles');
  const g = Math.sqrt(s.J * s.A), Lp = (0.13 * ES * s.ry * g) / Mp, Lr = (2 * ES * s.ry * g) / (0.7 * Fy * s.Sx); if (s.d > s.b && Lb > Lp) take(Lb <= Lr ? Cb * (Mp - (Mp - 0.7 * Fy * s.Sx) * ((Lb - Lp) / (Lr - Lp))) : (2 * ES * Cb * s.ry * g) / Lb, 'tips'); return { Mn, Ma: Mn / OMEGA_B, Mp, Lp, Lr, how };
}
// an equal-leg angle bent about the axis along one leg, F10, with no hold against tipping between its ends. The upright leg's toe is pressed when it sags (a loose lintel)
export function angleBending(s, { Fy, Lb = 0, Cb = 1, toe = 'pressed' }) {
  const My = 0.8 * Fy * s.Sx, r = (Lb * s.t) / (s.b * s.b), Mcr = Lb ? ((0.58 * ES * s.b ** 4 * s.t * Cb) / (Lb * Lb)) * (Math.sqrt(1 + 0.88 * r * r) + (toe === 'pressed' ? -1 : 1)) : Infinity, k = My / Mcr; let Mn = k <= 1 ? Math.min(1.5 * My, (1.92 - 1.17 * Math.sqrt(k)) * My) : (0.92 - (0.17 * Mcr) / My) * Mcr, how = Mn < 1.5 * My - 1e-6 ? 'tips' : 'yields';
  if (!Lb) { Mn = 1.5 * Fy * s.Sx; how = 'yields'; } const l = s.d / s.t; if (toe === 'pressed' && l > 0.54 * lam(Fy)) { const Sc = 0.8 * s.Sx, m = l <= 0.91 * lam(Fy) ? Fy * Sc * (2.43 - (1.72 * l) / lam(Fy)) : ((0.71 * ES) / (l * l)) * Sc; if (m < Mn) { Mn = m; how = 'leg buckles'; } } return { Mn, Ma: Mn / OMEGA_B, how };
}
// shear in the web, G2 to G4
export function steelShear(s, Fy) {
  if (s.k === 'L') { const l = s.d / s.t, kv = 1.2; return { Va: (0.6 * Fy * s.d * s.t * cv2(l, kv, Fy)) / 1.67 }; } if (s.k === 'HSS') { const h = s.hw ?? s.d - 3 * s.t; return { Va: (0.6 * Fy * 2 * h * s.t * cv2(h / s.t, 5, Fy)) / 1.67 }; }
  const l = s.htw ?? (s.d - 2 * s.tf) / s.tw, A = s.d * s.tw; if (s.k === 'W' && l <= 2.24 * lam(Fy)) return { Va: (0.6 * Fy * A) / 1.5 }; const c = 1.1 * Math.sqrt((5.34 * ES) / Fy); return { Va: (0.6 * Fy * A * (l <= c ? 1 : c / l)) / 1.67 };
}
const cv2 = (l, kv, Fy) => { const q = Math.sqrt((kv * ES) / Fy); return l <= 1.1 * q ? 1 : l <= 1.37 * q ? (1.1 * q) / l : (1.51 * kv * ES) / (l * l * Fy); };
// where a steel beam sits on something: the web over it yields or crumples, J10.2 and J10.3. end: is that at its end?
export function steelSeat(s, { Fy, lb, end = true }) {
  const n = s.k === 'HSS' ? 2 : 1, tw = s.tw ?? s.t, tf = s.tf ?? s.t, k = s.kd ?? (s.k === 'HSS' ? 1.5 * s.t : tf * 2), yields = (n * Fy * tw * ((end ? 2.5 : 5) * k + lb)) / 1.5, r = (tw / tf) ** 1.5, g = Math.sqrt((ES * Fy * tf) / tw), Qf = 1;
  const crumple = (n * (end ? (lb / s.d <= 0.2 ? 0.4 * tw * tw * (1 + 3 * (lb / s.d) * r) : 0.4 * tw * tw * (1 + ((4 * lb) / s.d - 0.2) * r)) : 0.8 * tw * tw * (1 + 3 * (lb / s.d) * r)) * g * Qf) / 2; return { Ra: Math.min(yields, crumple), yields, crumple };
}
// a steel post pressed along its length, E3. KL: free length
export function steelPost(s, { Fy, KL }) { const r = Math.min(s.rx ?? Math.sqrt(s.Ix / s.A), s.ry), q = KL / r, Fe = (Math.PI ** 2 * ES) / (q * q), Fcr = !KL ? Fy : q <= 4.71 * lam(Fy) ? 0.658 ** (Fy / Fe) * Fy : 0.877 * Fe; return { P: (Fcr * s.A) / 1.67, slender: q, Fcr }; }

// a square or rectangular tube that is twisted, H3.1: the twist it may carry
export function tubeTwist(s, Fy) { const h = Math.max(s.hw ?? s.d - 3 * s.t, s.bw ?? s.b - 3 * s.t) / s.t, C = 2 * (s.b - s.t) * (s.d - s.t) * s.t - 4.5 * (4 - Math.PI) * s.t ** 3, F = h <= 2.45 * lam(Fy) ? 0.6 * Fy : h <= 3.07 * lam(Fy) ? (0.6 * Fy * 2.45 * lam(Fy)) / h : (0.458 * Math.PI ** 2 * ES) / (h * h); return { Ta: (F * C) / 1.67, C, F }; }

// ---------- concrete (ACI 318-19), strength: the loads are taken 1.2 dead + 1.6 live ----------
export const BARS = { 3: [0.375, 0.11], 4: [0.5, 0.2], 5: [0.625, 0.31], 6: [0.75, 0.44], 7: [0.875, 0.6], 8: [1, 0.79], 9: [1.128, 1], 10: [1.27, 1.27], 11: [1.41, 1.56] };      // ASTM A615: across, area
const beta1 = (fc) => Math.max(0.65, Math.min(0.85, 0.85 - (0.05 * (fc - 4000)) / 1000)), phiOf = (et, ey) => (et >= ey + 0.003 ? 0.9 : et <= ey ? 0.65 : 0.65 + (0.25 * (et - ey)) / 0.003);
// b wide, d down to the middle of the bars, As of them at the pulled side
export function concreteBending({ b, d, As, fc, fy }) { const a = (As * fy) / (0.85 * fc * b), c = a / beta1(fc), et = (0.003 * (d - c)) / c, ey = fy / 29e6, phi = phiOf(et, ey), Mn = As * fy * (d - a / 2); return { Mn, Ma: phi * Mn, phi, a, et, least: Math.max((3 * Math.sqrt(fc)) / fy, 200 / fy) * b * d, brittle: et < ey + 0.003 }; }
// Av: area of a stirrup's legs, s: how far apart. Without enough of them the depth itself counts against it (22.5.5.1)
export function concreteShear({ b, d, As, fc, fyt = 60000, Av = 0, s = 0 }) { const root = Math.min(100, Math.sqrt(fc)), need = Math.max(0.75 * root, 50) * (b / fyt), enough = s > 0 && Av / s >= need - 1e-9, size = Math.min(1, Math.sqrt(2 / (1 + d / 10))), Vc = Math.min(5 * root, enough ? Math.max(2 * root, 8 * (As / (b * d)) ** (1 / 3) * root) : 8 * size * (As / (b * d)) ** (1 / 3) * root) * b * d, Vs = s > 0 ? Math.min((Av * fyt * d) / s, 8 * root * b * d) : 0; return { Va: 0.75 * (Vc + Vs), Vc, Vs, enough, plain: 0.75 * 2 * root * b * d }; }
export const concreteE = (fc) => 57000 * Math.sqrt(fc);
// how stiff a cracked beam is, 24.2.3.5. Ma: the moment it is under
export function concreteI({ b, h, d, As, fc, Ma, Ec = concreteE(fc) }) { const n = 29e6 / Ec, Ig = (b * h ** 3) / 12, B = b / (n * As), kd = (Math.sqrt(2 * d * B + 1) - 1) / B, Icr = (b * kd ** 3) / 3 + n * As * (d - kd) ** 2, Mcr = (7.5 * Math.sqrt(fc) * Ig) / (h / 2), r = (2 / 3) * Mcr; return { Ig, Icr, Mcr, Ie: Ma <= r ? Ig : Math.min(Ig, Icr / (1 - (r / Ma) ** 2 * (1 - Icr / Ig))) }; }
// a short tied post pressed along its length, 22.4.2
export const concretePost = ({ Ag, As, fc, fy }) => ({ P: 0.65 * 0.8 * (0.85 * fc * (Ag - As) + fy * As) });
// What a column can take when it is pressed and bent at once (22.2, 22.4), with the pressed edge at y = 0 and the squashed part c deep. h: its size that way, wide(y): how wide it is there, rods: [{ y, As }]
// { P, M } as designed for (phi in them), and what steel does at the far bar. A cut 200 deep: exact for a rectangle to a part in a thousand
export function pressedBent({ h, wide, rods, fc, fy, c }) {
  const a = Math.min(h, beta1(fc) * c), n = 200; let P = 0, M = 0; for (let i = 0; i < n; i++) { const y = ((i + 0.5) * a) / n, f = (0.85 * fc * wide(y) * a) / n; P += f; M += f * (h / 2 - y); }
  let far = 0; for (const r of rods) { const e = (0.003 * (c - r.y)) / c, f = Math.max(-fy, Math.min(fy, e * 29e6)) - (r.y < a ? 0.85 * fc : 0); P += f * r.As; M += f * r.As * (h / 2 - r.y); far = Math.max(far, -e); } const phi = phiOf(far, fy / 29e6); return { P: phi * P, M: phi * M, Pn: P, Mn: M, phi, et: far };
}
// the most it can be bent while pressed by P: the depth c that balances P is searched for
export function bentAt(o, P) { const most = 0.8 * 0.65 * (0.85 * o.fc * (o.Ag - o.As) + o.fy * o.As); if (P > most) return 0; let lo = o.h * 0.01, hi = o.h * 4; if (pressedBent({ ...o, c: hi }).P < P) return 0; for (let i = 0; i < 50; i++) { const c = (lo + hi) / 2; if (pressedBent({ ...o, c }).P < P) lo = c; else hi = c; } return pressedBent({ ...o, c: hi }).M; }
// a slender tied post, free to turn at both ends and held from moving sideways: the moment it is never without, P (0.6 + 0.03 h), grows as it bows (6.6.4.5). lasting: how much of the load always lies on it
// { P: the most it can be pressed, factored, grows, slender }. Its bow may add at most 4 parts in 10 (6.2.5.3)
export function concreteSlender(o, { lu, Ig, Ise, lasting = 1 }) {
  const Ec = concreteE(o.fc), EI = (0.2 * Ec * Ig + 29e6 * Ise) / (1 + lasting), Pc = (Math.PI ** 2 * EI) / (lu * lu), d = (P) => (P < 0.75 * Pc ? Math.max(1, 1 / (1 - P / (0.75 * Pc))) : Infinity), good = (P) => { const g = d(P); return g <= 1.4 && g * P * (0.6 + 0.03 * o.h) <= bentAt(o, P); };
  let lo = 0, hi = concretePost(o).P; if (!good(hi)) { for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (good(m)) lo = m; else hi = m; } } else lo = hi; return { P: lo, Pc, EI, grows: d(lo) };
}

// ---------- bolts ----------
// A bolt through the middle of a wood beam with a steel plate at each side (NDS 2018 Table 12.3.1A, double shear): what it can carry across the grain. D: the bolt, lm: how wide the beam is, ls: how thick a plate
// Re, k3 and the reduction Rd as printed there; Fem = 6100 G^1.45 / sqrt(D) across the grain and 11200 G along it, to the nearest 50 (Table 12.3.3)
export function boltWood({ D, lm, ls = 0.25, G, across = true, Fes = 87000, Fyb = 45000 }) {
  const Fem = Math.round((across ? (6100 * G ** 1.45) / Math.sqrt(D) : 11200 * G) / 50) * 50, K = across ? 1.25 : 1, Re = Fem / Fes, k3 = -1 + Math.sqrt((2 * (1 + Re)) / Re + (2 * Fyb * (2 + Re) * D * D) / (3 * Fem * ls * ls));
  const Z = { crushes: (D * lm * Fem) / (4 * K), plate: (2 * D * ls * Fes) / (4 * K), bends: (2 * k3 * D * ls * Fem) / ((2 + Re) * 3.2 * K), folds: ((2 * D * D) / (3.2 * K)) * Math.sqrt((2 * Fem * Fyb) / (3 * (1 + Re))) }, how = Object.keys(Z).reduce((a, b) => (Z[b] < Z[a] ? b : a)); return { Z: Z[how], how };
}
// how near the edges bolts one above the other may be when they push across the grain: 4 D from the edge they push towards, 1.5 D from the other (Table 12.5.1C). apart: between them
export const boltRoom = (n, D, apart = 4 * D) => 5.5 * D + (n - 1) * apart;
// shear in a wood beam held by bolts near its end: only what is above the lowest of them counts, and less of that (3.4.3.3)
export const boltShear = ({ b, d, de, Fv }) => ((2 / 3) * Fv * b * de) * (de / d) ** 2;
// a bolt through the web of a steel beam to one plate (AISC 360-16 J3.6 and J3.10): cut off, or the web tears. A325, its thread in the cut
export const boltSteel = ({ D, tw, Fu }) => ({ Z: Math.min((54000 * Math.PI * D * D) / 4, 2.4 * D * tw * Fu) / 2 });
