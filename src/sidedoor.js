// A garage door that slides to the side (2026-12-26): upright laths on a track that runs along the inside of the wall. It follows the wall it closes, straight or
// bent, and when it opens it runs on along that wall, and round the corner along the next one when the wall ends. The only kind that can close an opening in a curved wall.
// A door like any other in state.doors, with up: 'slider'. Its `swing` says which side of the wall it hangs on, its `hinge` which way it goes: 0 past the jamb nearer
// the wall's start, 1 past the other. Its sizes are in rules.js (garageSlide).
import { RULES } from './rules.js';
import { frame } from './openings.js';
import { wallT, CELL_IN } from './walls.js';
import { solidOf, BOX_T } from './stairs.js';

const dot = (a, b) => a[0] * b[0] + a[1] * b[1], sub = (a, b) => [a[0] - b[0], a[1] - b[1]], add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k], far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const slideNeeds = () => { const R = RULES.garageSlide; return { over: R.value, side: R.side, back: R.stand, near: R.stand, out: 0 }; };

const lens = (P) => { const L = [0]; for (let i = 1; i < P.length; i++) L.push(L[i - 1] + far(P[i - 1], P[i])); return L; };
const spot = (P, L, d) => { if (d <= 0) return P[0]; for (let i = 1; i < P.length; i++) if (d <= L[i]) { const k = (d - L[i - 1]) / (L[i] - L[i - 1] || 1); return add(P[i - 1], sub(P[i], P[i - 1]), k); } return P[P.length - 1]; };
// the piece of a line from a to b along it
const piece = (P, L, a, b) => [spot(P, L, a), ...P.filter((_, i) => L[i] > a + 1e-6 && L[i] < b - 1e-6), spot(P, L, b)];
// where two lines cross: the last crossing along the first one
function crossing(P, Q) {
  for (let i = P.length - 1; i > 0; i--) for (let j = 1; j < Q.length; j++) { const a = P[i - 1], b = sub(P[i], a), c = Q[j - 1], d = sub(Q[j], c), D = b[0] * d[1] - b[1] * d[0]; if (Math.abs(D) < 1e-9) continue; const e = sub(c, a), u = (e[0] * d[1] - e[1] * d[0]) / D, v = (e[0] * b[1] - e[1] * b[0]) / D; if (u > -1e-9 && u < 1 + 1e-9 && v > -1e-9 && v < 1 + 1e-9) return { i, j, p: add(a, b, u) }; }
  return null;
}
// what the track meets first, going from `at` along a wall: the walls that leave it on the side the door hangs on, or, at its end, the one that turns in most
function nextWall(s, w, F, at, e, hand) {
  const end = e > 0 ? F.L : 0, t0 = wallT(w) / 2 + 0.3, out = [];
  const seen = (x, sx, ex, c, atEnd) => { const f = F.at(c), G = frame(x), q = G.at(sx), t = [f.t[0] * e, f.t[1] * e], N = [f.n[0] * hand * e, f.n[1] * hand * e], u = [q.t[0] * ex, q.t[1] * ex], in_ = dot(u, N); if (!atEnd && in_ < 0.05) return; let a = Math.atan2(in_, -dot(u, t)); if (a < 1e-6) a += 2 * Math.PI; out.push({ x, G, s: sx, e: ex, c, d: (c - at) * e, a }); };
  for (const x of Object.values(s.walls)) if (x.id !== w.id) {
    const G = frame(x), tol = t0 + wallT(x) / 2; let hit = false;
    for (const [sx, ex] of [[0, 1], [G.L, -1]]) { const p = G.at(sx).p, c = Math.max(0, Math.min(F.L, F.along(p))), q = F.at(c).p; if (far(p, q) > t0) continue; const atEnd = Math.abs(c - end) < tol; if ((c - at) * e < -1e-6 && !atEnd) continue; hit = true; seen(x, sx, ex, atEnd ? end : c, atEnd); }
    if (!hit) { const p = F.at(end).p, sx = G.along(p); if (sx > 0.05 && sx < G.L - 0.05 && far(G.at(sx).p, p) < wallT(x) / 2 + 0.3) { seen(x, sx, 1, end, true); seen(x, sx, -1, end, true); } }
  }
  const ahead = out.filter((q) => q.d > -1e-6).sort((p, q) => (Math.abs(p.d - q.d) > 0.3 ? p.d - q.d : p.a - q.a)); return ahead[0] || null;
}
// The way of the door: from its closing jamb across the opening, and on along the walls. pts: the middle of its laths. shut: how much of it closes the opening; short: what is missing for it to open all the way (cells)
export function slideWay(s, o) {
  const R = RULES.garageSlide, w0 = s.walls[o.wall], F0 = frame(w0), e0 = o.hinge ? 1 : -1, side = (o.swing ?? 1) >= 0 ? 1 : -1, hand = side * e0, lap = R.lap / CELL_IN, shutAt = o.hinge ? o.s : o.s + o.width, openAt = o.hinge ? o.s + o.width : o.s;
  const off = (x) => wallT(x) / 2 + R.stand / 2 / CELL_IN, line = (F, x, a, b, m) => { const n = F.arc || F.spline ? Math.max(1, Math.ceil(Math.abs(b - a) / 0.5)) : 1; return Array.from({ length: n + 1 }, (_, i) => { const q = F.at(a + ((b - a) * i) / n); return add(q.p, q.n, m * off(x)); }); };
  const start = Math.max(0, Math.min(F0.L, shutAt - e0 * lap)); let P = line(F0, w0, start, openAt, side), shut = lens(P).at(-1); const corners = [], runs = []; let w = w0, F = F0, at = openAt, e = e0, total = shut, first = null;
  const L0 = shut + lap, need = shut + L0;      // the leaf laps the jamb it parks at, too
  for (let k = 0; k < 10 && total < need - 1e-6; k++) {
    const N = nextWall(s, w, F, at, e, hand), to = N ? N.c : e > 0 ? F.L : 0, Q = line(F, w, at, to, hand * e); runs.push({ wall: w.id, a: Math.min(at, to), b: Math.max(at, to), from: total, e }); if (k === 0) first = Math.abs(to - at) - (N ? wallT(N.x) / 2 : 0);
    if (Math.abs(to - at) > 1e-6) { P = [...P, ...Q.slice(far(P.at(-1), Q[0]) < 1e-6 ? 1 : 0)]; total = lens(P).at(-1); } if (!N || total > need + 3 || N.a > Math.PI * 1.25) break;      // it does not go round an outside corner
    // turned in: the two lines cross, and both stop there. Turned out: a straight piece joins them
    const T = N.e > 0 ? N.G.L : 0, next = line(N.G, N.x, N.s, T, hand * N.e), X = crossing(P, next); if (X) { P = [...P.slice(0, X.i), X.p]; corners.push(X.p); } else { corners.push(P.at(-1), next[0]); P = [...P, next[0]]; } total = lens(P).at(-1);
    w = N.x; F = N.G; e = N.e; at = X ? Math.max(0, Math.min(F.L, F.along(X.p))) : N.s;
  }
  // round every corner it turns, as far as there is track for it before the opening and between two corners
  for (const c of corners) { const i = P.findIndex((p) => far(p, c) < 1e-6); if (i < 1 || i >= P.length - 1) continue; const L = lens(P), a = sub(P[i], P[i - 1]), b = sub(P[i + 1], P[i]), th = Math.abs(Math.atan2(a[0] * b[1] - a[1] * b[0], dot(a, b))); if (th < 0.03) continue;
    const gap = (j) => Math.min(...corners.filter((q) => q !== c).map((q) => far(q, c) / 2), j), r = Math.min((R.bend / CELL_IN) * Math.tan(Math.min(th, 2.8) / 2), gap(Math.max(0, L[i] - shut)), gap(L.at(-1) - L[i])); if (r < 0.02) continue; const p = spot(P, L, L[i] - r), q = spot(P, L, L[i] + r), m = 8;
    P = [...P.filter((_, j) => L[j] < L[i] - r - 1e-6), ...Array.from({ length: m + 1 }, (_, j) => { const u = j / m; return [0, 1].map((k) => (1 - u) ** 2 * p[k] + 2 * u * (1 - u) * c[k] + u * u * q[k]); }), ...P.filter((_, j) => L[j] > L[i] + r + 1e-6)]; }
  const L = lens(P), len = L0, got = L.at(-1); return { pts: piece(P, L, 0, Math.min(got, need)), shut, len, short: Math.max(0, need - got), runs: runs.filter((r) => r.from < need).map((r) => ({ ...r, ...(r.e > 0 ? { b: Math.min(r.b, r.a + need - r.from) } : { a: Math.max(r.a, r.b - need + r.from) }) })), beside: first };
}
// which way it had best go: the one where it can open all the way, over no window or door
export function bestWay(s, o) { const bad = (h) => { const q = slideWay(s, { ...o, hinge: h }); return q.short * 10 + (covers(s, q, o).length ? 1 : 0); }; return bad(1) < bad(0) - 1e-6 ? 1 : 0; }
// the openings it stands before when it is open
export function covers(s, way, o) { const out = []; for (const r of way.runs) { const on = (q, a, b, what) => { if (Math.min(b, r.b) - Math.max(a, r.a) > 0.05) out.push({ id: q, what }); };
  for (const q of Object.values(s.wins || {})) if (q.wall === r.wall && q.fill !== 'solid' && (q.sill ?? 0) < o.head) on(q.id, q.s, q.s + q.width, q.fill === 'none' ? 'an opening' : 'a window'); for (const q of Object.values(s.doors || {})) if (q.wall === r.wall && q.id !== o.id) on(q.id, q.s, q.s + q.width, q.up ? 'another garage door' : 'a door'); for (const q of Object.values(s.stairs || {})) if (q.host?.wall === r.wall) on(q.id, q.host.s - q.door / CELL_IN / 2, q.host.s + q.door / CELL_IN / 2, 'a lift door'); } return out; }
const band = (P, h) => { const n = P.map((p, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], l = far(a, b) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; }); return [P.map((p, i) => add(p, n[i], h)), P.map((p, i) => add(p, n[i], -h))]; };
// what the plan and the checks need, on the solved opening g
export function slideShape(s, g, o, side) {
  const q = slideWay(s, o), h = RULES.garageSlide.stand / 2 / CELL_IN, L = lens(q.pts), ring = (P, k = h) => { const [a, b] = band(P, k); return [...a, ...b.reverse()]; }, end = L.at(-1), leaf = piece(q.pts, L, 0, Math.min(q.len, end)), park = piece(q.pts, L, Math.min(q.shut, end), end), [a, b] = band(q.pts, h);
  Object.assign(g, { up: 'slider', head: o.head, need: slideNeeds(), slide: q, inn: side, A0: g.P[0], W: o.width * CELL_IN, open: ring(park), room: ring(park, h - 0.03) /* a hair inside: it does not count as touching the wall it hangs on */, guides: [], leafPts: leaf, track: q.pts, covers: covers(s, q, o) });
  g.swingPoly = [...a, ...b.reverse()]; g.sweeps = q.pts.slice(1).map((_, i) => [a[i], a[i + 1], b[q.pts.length - 2 - i], b[q.pts.length - 1 - i]]); g.hingeP = g.swingPoly[0]; g.arc = g.swingPoly.slice(1); g.otherP = leaf[0]; g.tip = leaf.at(-1); g.leaf = o.width; g.leafLine = [leaf[0], leaf.at(-1)];
  const x = g.swingPoly.map((p) => p[0]), y = g.swingPoly.map((p) => p[1]); g.swingRect = { x: Math.min(...x), y: Math.min(...y), w: Math.max(...x) - Math.min(...x), h: Math.max(...y) - Math.min(...y) }; return g;
}
// its solid parts, closed: upright laths, each flat, and the track over them
// its laths when it has gone `from` cells along its way, and the ground they stand on, one convex piece after another
const leafEnd = (g, from) => { const L = lens(g.track); return [L, Math.max(0, Math.min(g.slide.len, L.at(-1) - from))]; };
export const slideLaths = (g, from, o = {}) => slideMesh(g, { ...o, from }).filter((q) => q.part === 'leaf');
export function slideLeaf(g, from) { const [L, end] = leafEnd(g, from), P = piece(g.track, L, from, from + end), [a, b] = band(P, RULES.garageSlide.leaf / 2 / CELL_IN); return P.slice(1).map((_, i) => [a[i], a[i + 1], b[i + 1], b[i]]); }
export const slideLine = (g, from) => { const [L, end] = leafEnd(g, from); return piece(g.track, L, from, from + end); };
// track: only the track
export function slideMesh(g, { top = null, lath = RULES.garageSlide.lath, from = 0, track = false } = {}) {
  const R = RULES.garageSlide, out = [], cap = top ?? Infinity, P = g.track, [L, end] = leafEnd(g, from), n = Math.max(1, Math.round((end * CELL_IN) / lath)), H = Math.min(g.head, cap);
  const box = (a, b, half, z0, z1, part) => { const l = far(a, b) || 1, m = [(-(b[1] - a[1]) / l) * half, ((b[0] - a[0]) / l) * half], r = [add(a, m), add(b, m), add(b, m, -1), add(a, m, -1)]; if (z1 - z0 > 1e-6) out.push(solidOf({ v: [...r.map((p) => [...p, z0]), ...r.map((p) => [...p, z1])], t: BOX_T, part })); };
  for (let i = 0; !track && i < n; i++) box(spot(P, L, from + (end * i) / n), spot(P, L, from + (end * (i + 1)) / n), R.leaf / 2 / CELL_IN, 0, H, 'leaf');
  if (g.head + R.value <= cap) { const [a, b] = band(g.track, 1 / CELL_IN), k = a.length, v = [], t = []; for (const z of [g.head, g.head + R.value]) for (const S of [a, b]) for (const p of S) v.push([...p, z]); const id = (i, z, q) => z * 2 * k + q * k + i, quad = (p, q, r, u) => t.push([p, q, r], [p, r, u]);
    for (let i = 0; i < k - 1; i++) { quad(id(i, 0, 0), id(i, 0, 1), id(i + 1, 0, 1), id(i + 1, 0, 0)); quad(id(i, 1, 0), id(i + 1, 1, 0), id(i + 1, 1, 1), id(i, 1, 1)); quad(id(i, 0, 0), id(i + 1, 0, 0), id(i + 1, 1, 0), id(i, 1, 0)); quad(id(i, 0, 1), id(i, 1, 1), id(i + 1, 1, 1), id(i + 1, 0, 1)); } quad(id(0, 0, 0), id(0, 1, 0), id(0, 1, 1), id(0, 0, 1)); quad(id(k - 1, 0, 0), id(k - 1, 0, 1), id(k - 1, 1, 1), id(k - 1, 1, 0)); out.push(solidOf({ v, t, part: 'track' })); }
  return out;
}
