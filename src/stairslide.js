// stairslide.js: a landing slid on from the run it lies in to the next one (docs/geometry/STAIRS.md, section 6). Runs that carry on into each other are one climb to the person who walks it, so a landing in it
// may come after any riser but the first and the last. What lies below the climb and above it stays, and so do its foot, its top and the way it goes: the same treads and the same landing are only laid out along it anew.
// Pure: a stair goes in, the `set` of a setStair comes out.
import { stairPlan, made, movedRuns } from './stairs.js';
import { curveOf, runPoint, wayAt, widthsOf } from './stairline.js';
import { onArc } from './stairflow.js';
import { placed, stored } from './stairpull.js';
import { bends, bent, clean, divided, eased, lacks, narrower, swept } from './stairfix.js';

const CELL = 6, sub = (a, b) => [a[0] - b[0], a[1] - b[1]], add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1], len = (a) => Math.hypot(a[0], a[1]), turnBy = (a, b) => Math.atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1]), mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], r8 = (x) => Math.round(x * 8) / 8;

// the climb the landing after run k lies in: its runs first..last (up to the next landing below and above), i0 and i1 the risers below its foot and below its top, i the riser the landing comes after (all counted from the foot of the stair). null: a landing where the way turns
export function climbOf(pl, k) {
  const l = pl.landings.find((x) => x.run === k), g = pl.frames[k + 1]; if (!l || !g || !(l.flow || (!l.turn && straightOn(pl, k)))) return null; const land = new Set(pl.landings.map((x) => x.run)); let a = k, b = k + 1; while (a > 0 && !land.has(a - 1)) a--; while (b < pl.frames.length - 1 && !land.has(b)) b++;
  const z = pl.frames[b]; return { k, first: a, last: b, i0: pl.frames[a].i0, i1: z.i0 + z.n, i: g.i0, D: l.depth / CELL };
}
const straightOn = (pl, k) => { const f = pl.frames[k], g = pl.frames[k + 1], d = sub(g.s, f.e); return dot(f.we, g.w) > 0.9999 && Math.abs(d[0] * f.we[1] - d[1] * f.we[0]) < 0.02; };

// the riser of that climb after which the landing would lie with its middle nearest p, and how far p is past the landing's near edge (cells)
export function onClimb(st, pl, q, p) {
  const P = piecesOf(st, pl, q), L = P.reduce((a, x) => a + x.len, 0), T = (L - q.D) / (q.i1 - q.i0 - 2), M = Math.max(120, Math.ceil(L * 3)); let s = 0, m = Infinity, i = 0; for (let j = 0; j <= M; j++) { const u = (L * j) / M; while (i < P.length - 1 && u > P[i].s + P[i].len) i++; const d = len(sub(P[i].at(Math.min(P[i].len, u - P[i].s)).p, p)); if (d < m) { m = d; s = u; } }
  return { riser: q.i0 + Math.round((s - q.D / 2) / T) + 1, past: s - P.find((x) => x.land).s };
}
// the way through the climb as pieces, one after the other: a run, the straight tread between two runs, the landing. Each: len, c its bend where it is an even one, or at(s) in the plan; hw: half its width there
function piecesOf(st, pl, q) {
  const out = []; for (let j = q.first; j <= q.last; j++) {
    const f = pl.frames[j], g = pl.frames[j + 1], h = f.half || widthsOf(null, st.width / 2 / CELL); if (f.L > 1e-6) out.push({ len: f.L, c: f.line ? null : f.c || 0, T: f.L / (f.n - 1), at: (s) => ({ p: runPoint(f, s), d: wayAt(f, s) }), W: (st.runs[j].wide || [{ t: 0 }, { t: 1 }]).map((w) => [w.t * f.L, h.l(w.t), h.r(w.t)]) }); if (j === q.last) break;
    const e = f.e, w = f.we, l = pl.landings.find((x) => x.run === j), L = l?.flow ? l.flow.L : len(sub(g.s, e)); out.push({ len: L, c: l?.flow && Math.abs(l.flow.th) > 1e-6 ? undefined : 0, land: !!l, at: l?.flow ? l.flow.at : (s) => ({ p: mix(e, g.s, s / L), d: w }), W: [] });
    // a landing between two even bends is a piece of the one and a piece of the other, or with the straight tread between them that it took
    if (l?.flow && out[out.length - 1].c === undefined && !f.line && !g.line) { const P = out.pop(), sp = split(f, g, P, st.tread / CELL); if (sp) out.push(...sp.map((x) => ({ ...x, land: true, W: [] }))); else out.push({ ...P, c: null }); }
  } let s = 0; for (const p of out) { p.s = s; s += p.len; } return out;
}
function split(f, g, P, T) {
  const c = f.c || 0, d = g.c || 0, th = turnBy(f.we, g.w), go = (L) => { let p = f.e, w = f.we; const out = []; for (const [k, x] of L) { if (x < 1e-4) { if (x < -1e-3) return null; continue; } const s = p, z = w, q = onArc(p, w, k, x); out.push({ len: x, c: k, at: (u) => onArc(s, z, k, u) }); p = q.p; w = q.d; } return len(sub(p, g.s)) < 0.02 && Math.abs(turnBy(w, g.w)) < 2e-3 ? out : null; };
  for (const D of [P.len]) { if (Math.abs(c - d) < 1e-9) { const o = go([[c, D]]); if (o) return o; continue; } for (const t of [0, T]) { const x = (th - d * (D - t)) / (c - d), o = go(t ? [[c, x], [0, t], [d, D - t - x]] : [[c, x], [d, D - x]]); if (o) return o; } } return null;
}
// widths along the way from x to y, for the run that lies there
function wideOver(st, P, x, y) { const h = st.width / 2 / CELL, K = P.flatMap((p) => p.W.map(([s, l, r]) => [p.s + s, l, r])); if (K.every(([, l, r]) => Math.abs(l - h) < 0.01 && Math.abs(r - h) < 0.01)) return null; const at = (s) => { let i = 1; while (i < K.length - 1 && K[i][0] < s) i++; const [a, b] = [K[i - 1], K[i]], u = Math.max(0, Math.min(1, (s - a[0]) / (b[0] - a[0] || 1))); return [a[1] + (b[1] - a[1]) * u, a[2] + (b[2] - a[2]) * u]; }, W = [[x, ...at(x)], ...K.filter(([s]) => s > x + 0.5 && s < y - 0.5), [y, ...at(y)]].map(([s, l, r]) => ({ t: +((s - x) / (y - x)).toFixed(4), l: r8(l * CELL), r: r8(r * CELL) })); return W.every((w) => Math.abs(w.l - h * CELL) < 0.07 && Math.abs(w.r - h * CELL) < 0.07) ? null : W; }

// the same runs with the landing after another riser: every tread lies wholly in one bend or in a straight, as a run needs it. null where one lies half in the one and half in the other
function byRuns(st, pl, q, P, i, D) {
  const T = st.tread / CELL; if (P.some((p) => p.c == null)) return null; const a = i - q.i0, b = q.i1 - i, L = P.reduce((x, p) => x + p.len, 0), y = (a - 1) * T + D; if (Math.abs(y + (b - 1) * T - L) > 0.02) return null; const cOf = (x) => { const m = x + T / 2; for (const p of P) if (m < p.s + p.len + 1e-9) return x > p.s - 0.004 && x + T < p.s + p.len + 0.004 ? p.c : same(P, p, x, T); return null; };
  // one flight: its treads' bends, and those shared out over runs with one straight tread between two of them
  const flight = (from, n) => { const C = Array.from({ length: n - 1 }, (_, j) => cOf(from + j * T)); if (C.some((c) => c == null)) return null; const B = []; C.forEach((c, j) => { const z = B[B.length - 1]; if (z && Math.abs(z.c - c) < 1e-9) z.m++; else B.push({ c, m: 1, from: from + j * T }); });
    const out = []; for (let j = 0; j < B.length; j++) { const z = B[j]; if (!out.length || out.open) { if (z.m < 1) return null; out.push({ ...z }); out.open = false; } if (j === B.length - 1) break; const nx = B[j + 1]; if (nx.c === 0) { nx.m--; nx.from += T; if (!nx.m) { if (j + 2 >= B.length) return null; j++; } out.open = true; } else if (z.c === 0) { out[out.length - 1].m--; if (!out[out.length - 1].m) return null; out.open = true; } else return null; } return out; };
  const lo = flight(0, a), hi = lo && flight(y, b); return hi && { lo, hi, y, D };
}
const same = (P, p, x, T) => (P.every((z) => z.s + z.len < x + 0.004 || z.s > x + T - 0.004 || Math.abs(z.c - p.c) < 1e-9) ? p.c : null);
function laidOut(st, pl, q, P, F) {
  const T = st.tread / CELL, W = placed({ ...st, runs: st.runs.map((r, j) => ({ ...r, n: pl.flights[j] ?? r.n })) }), at = (s) => { let i = 0; while (i < P.length - 1 && s > P[i].s + P[i].len - 1e-6) i++; return P[i].at(s - P[i].s); }, flow = made(st) || P.some((p) => p.c) ? true : null, last = st.runs[q.last], mk = (z, end) => { const { p, d } = at(z.from), r = clean(st.runs[q.first], { n: z.m + 1, c: z.c ? +z.c.toFixed(9) : null, flow: end === 'land' ? flow : end ? last.flow : null, deep: end === true ? last.deep : null, wide: wideOver(st, P, z.from, z.from + z.m * T) }); return { r, s: p, ang: Math.atan2(d[1], d[0]) }; };
  return stored(st, [...W.slice(0, q.first), ...F.lo.map((z, j) => mk(z, j === F.lo.length - 1 && 'land')), ...F.hi.map((z, j) => mk(z, j === F.hi.length - 1)), ...W.slice(q.last + 1)]);
}
// the stair with the whole climb as one line and no landing in it: { st, pl, m: its run }
function asLine(st, pl, q, C, P) {
  const W = placed({ ...st, runs: st.runs.map((r, j) => ({ ...r, n: pl.flights[j] ?? r.n })) }), N = Math.max(3, Math.ceil(C.L / 4)), pts = Array.from({ length: N + 1 }, (_, j) => C.at((C.L * j) / N).p), r = clean(st.runs[q.first], { n: q.i1 - q.i0, line: {}, flow: st.runs[q.last].flow, deep: st.runs[q.last].deep, wide: wideOver(st, P, 0, C.L) }), z = { ...st, ...stored(st, [...W.slice(0, q.first), { ...W[q.first], r, P: pts, new: true }, ...W.slice(q.last + 1)]) }; return { st: z, pl: stairPlan(z, pl.rise, pl.slab), m: q.first };
}

// the landing after run k taken out where the runs beside it are not one: the second run carries on from the first with a tread between them, and what follows goes along
export function joined(st, pl, k) { const f = pl.frames[k], g = pl.frames[k + 1]; if (!climbOf(pl, k)) return null; const full = { ...st, runs: st.runs.map((r, j) => ({ ...r, n: pl.flights[j] ?? r.n })) }; return { runs: movedRuns(full, k + 1, g.s, g.w, add(f.e, f.we, st.tread / CELL), f.we).map((r, j) => (j === k ? clean(st.runs[k], { n: full.runs[k].n, line: r.line, c: r.c, wide: r.wide }) : r)) }; }
// the landing after run k put after another riser of its climb (i, counted from the foot of the stair) or made D cells deep. First the runs as they are, where they come out even; else the climb becomes a free line along the same way;
// and where its steps would be too narrow there, a line that lets the landing take the bend. null: it cannot be done
export function across(st, pl, k, { i = null, D = null } = {}) {
  const q = climbOf(pl, k); if (!q) return null; const to = { i: i ?? q.i, D: D ?? q.D }; if (to.i - q.i0 < 2 || q.i1 - to.i < 2) return null; const P = piecesOf(st, pl, q), was = lacks(pl), good = (set) => { const z = stairPlan({ ...st, ...set }, pl.rise, pl.slab); if (z.say) return false; if (!narrower(was, z)) return true; worst ||= set; return false; }; let worst = null;
  const F = byRuns(st, pl, q, P, to.i, to.D); if (F) { const set = laidOut(st, pl, q, P, F); if (good(set)) return set; }
  const E = [0, ...P.map((p) => p.s + p.len)], C = bent((s) => { let j = 0; while (j < P.length - 1 && s > P[j].s + P[j].len) j++; return P[j].at(Math.max(0, Math.min(P[j].len, s - P[j].s))); }, E), u = asLine(st, pl, q, C, P); if (!u.pl.frames || u.pl.frames.length <= u.m) return worst; const f = u.pl.frames[u.m], n = f.n, T = (C.L - to.D) / (n - 2), it = { i: to.i - q.i0, D: to.D, give: D == null }; if (!(T > 0.1)) return worst;
  const w = placed({ ...u.st, runs: u.st.runs.map((r, j) => ({ ...r, n: u.pl.flights[j] ?? r.n })) }), lim = bends(u.st, u.st.runs[u.m], T, 0.995, 1.1 * Math.max(...P.map((p) => Math.abs(p.c || 0)))), _ = (lim.joints = true), all = (s) => ({ x: u.st.x, y: u.st.y, a: u.st.a, ...(u.st.build ? { build: u.st.build } : {}), ...s });
  for (const soft of [0, 2, 4]) { const c = soft ? eased(C, C.L, null, null, null, null, soft) : C, two = c && divided(u.st, w[u.m], u.st.runs[u.m], n, c, [], T, [it], lim, true), set = two && stored(u.st, [...w.slice(0, u.m), ...two, ...w.slice(u.m + 1)]); if (set && good(all(set))) return all(set); }
  const land = P.filter((p) => p.land), one = swept(st, pl, u, u.m, u.m, it, { C, La: land[0].s, Lb: land[land.length - 1].s + land[land.length - 1].len, own: [] }); return one && good(all(one)) ? all(one) : worst;
}
