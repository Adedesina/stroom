// beammath.js: what a beam or a post does under load, and what it can take (docs/geometry/STRUCTURE.md). Pure numbers: no drawing, no page, no state.
// Units: pounds and inches throughout (psi, lb, lb-in, lb/in). Down is positive for loads and sag; a moment that sags the beam is positive.
// Wood and steel by allowable stress (NDS 2018, AISC 360-16 ASD), concrete by strength (ACI 318-19). Every result is a demand beside a limit. None of it says that anything is safe.

// ---------- statics ----------
// A straight beam of one section on any number of props. L: its length; props: [x...] from its start; fix: [left, right], an end built in; loads: [{ w, a, b }] (lb/in from a to b) or [{ P, at }]
// Gives { R: [at each prop], M0: [moment held at a built-in end], at(x) -> { V, M, y }, xs } or { say } when it would fall or turn over
export function solve({ L, props, loads = [], EI = 1, fix = [false, false] }) {
  const P = [...new Set(props.map((x) => +x.toFixed(6)))].sort((a, b) => a - b); if (!(L > 0)) return { say: 'it has no length' };
  if (!P.length) return { say: 'nothing holds it' }; if (P.length < 2 && !((fix[0] && P[0] === 0) || (fix[1] && Math.abs(P[0] - L) < 1e-6))) return { say: 'it is held at one place only' };
  const X = [...new Set([0, L, ...P, ...loads.flatMap((q) => (q.P != null ? [q.at] : [q.a, q.b]))].map((x) => +Math.max(0, Math.min(L, x)).toFixed(6)))].sort((a, b) => a - b), n = X.length, N = 2 * n, K = Array.from({ length: N }, () => new Float64Array(N)), F = new Float64Array(N), ix = (x) => X.findIndex((q) => Math.abs(q - x) < 2e-6);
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
// The worst of all the ways the live load can lie: on each stretch between props, or past the last one, or not. dead, live: loads as above. k: [on dead, on live]
// { Mmax, Mmin, V(skip): the most shear farther than skip from any prop's face, y: the most sag under live alone and under all, R: [{ max, min }], spans, sag(x) } or { say }
export function worst({ L, props, dead = [], live = [], EI, fix, k = [1, 1], faces = null }) {
  const D = solve({ L, props, loads: dead, EI, fix }); if (D.say) return D; const P = D.props, cut = [...new Set([0, ...P, L])].sort((a, b) => a - b).filter((x, i, A) => !i || x - A[i - 1] > 1e-6), spans = cut.slice(1).map((b, i) => ({ a: cut[i], b, l: b - cut[i], end: !(P.some((p) => Math.abs(p - cut[i]) < 1e-6) && P.some((p) => Math.abs(p - b) < 1e-6)) }));
  const C = spans.map((s, i) => { const q = live.flatMap((o) => (o.P != null ? (o.at >= s.a && (o.at < s.b || (i === spans.length - 1 && o.at <= s.b)) ? [o] : []) : Math.min(o.b, s.b) - Math.max(o.a, s.a) > 1e-6 ? [{ ...o, a: Math.max(o.a, s.a), b: Math.min(o.b, s.b) }] : [])); return q.length ? solve({ L, props, loads: q, EI, fix }) : null; }).filter(Boolean);
  const xs = [...new Set([...D.X, ...C.flatMap((c) => c.X), ...spans.flatMap((s) => Array.from({ length: 49 }, (_, i) => s.a + (s.l * i) / 48))])].sort((a, b) => a - b), pos = (x) => Math.max(0, x), neg = (x) => Math.min(0, x);
  const rows = xs.map((x) => { const d = D.at(x), c = C.map((q) => q.at(x)), sum = (key, f) => k[0] * d[key] + k[1] * c.reduce((s, q) => s + f(q[key]), 0); return { x, Mp: sum('M', pos), Mn: sum('M', neg), Vp: sum('V', pos), Vn: sum('V', neg), yl: [k[1] * c.reduce((s, q) => s + pos(q.y), 0), k[1] * c.reduce((s, q) => s + neg(q.y), 0)], yt: [k[0] * d.y + k[1] * c.reduce((s, q) => s + pos(q.y), 0), k[0] * d.y + k[1] * c.reduce((s, q) => s + neg(q.y), 0)], M: k[0] * d.M + k[1] * c.reduce((s, q) => s + q.M, 0) }; });
  // on each side of a prop or a point load the shear jumps: both sides are read
  const near = (x, e) => { const d = D.at(x + e), c = C.map((q) => q.at(x + e)); return Math.max(Math.abs(k[0] * d.V + k[1] * c.reduce((s, q) => s + pos(q.V), 0)), Math.abs(k[0] * d.V + k[1] * c.reduce((s, q) => s + neg(q.V), 0))); };
  const V = (skip = 0) => { let v = 0; const off = (x) => P.every((p, i) => Math.abs(x - p) >= skip + (faces?.[i] || 0) - 1e-6); for (const x of [...D.X, ...C.flatMap((c) => c.X), ...P.flatMap((p, i) => [p - skip - (faces?.[i] || 0), p + skip + (faces?.[i] || 0)])]) if (x > -1e-6 && x < L + 1e-6 && off(x)) for (const e of [-1e-5, 1e-5]) if (x + e > 0 && x + e < L) v = Math.max(v, near(x, e)); return v; };
  const sag = spans.map((s) => { const r = rows.filter((q) => q.x >= s.a - 1e-6 && q.x <= s.b + 1e-6), most = (key) => r.reduce((m, q) => { for (const y of q[key]) if (Math.abs(y) > Math.abs(m.y)) m = { y, x: q.x }; return m; }, { y: 0, x: s.a }); return { ...s, live: most('yl'), all: most('yt') }; });
  const top = rows.reduce((m, q) => (q.Mp > m.Mp ? q : m)), low = rows.reduce((m, q) => (q.Mn < m.Mn ? q : m));
  return { Mmax: top.Mp, xMax: top.x, Mmin: low.Mn, xMin: low.x, V, sag, spans, rows, R: P.map((_, i) => ({ max: k[0] * D.R[i] + k[1] * C.reduce((s, c) => s + pos(c.R[i]), 0), min: k[0] * D.R[i] + k[1] * C.reduce((s, c) => s + neg(c.R[i]), 0), dead: D.R[i], live: C.reduce((s, c) => s + c.R[i], 0) })), props: P, y: (x) => k[0] * D.at(x).y + k[1] * C.reduce((s, c) => s + c.at(x).y, 0) };
}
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
