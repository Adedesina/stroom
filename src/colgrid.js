// colgrid.js: grids for columns (docs/geometry/STRUCTURE.md, "Grids"). Two sets of lines that can stand uneven, turn, slant, fan out and bend. A column stands where two lines cross, a beam runs from
// column to column along a line. They are ordinary columns and beams, so everything that reads those (3D, loads, Simulate, IFC) reads these; after every step the grid puts them where its lines cross.
// Five patterns share those lines: a column at every crossing, at every second one (triangles, diagonals), those of a honeycomb, or spokes and rings about a middle.
// curve: its beams follow a bent line, and are not straight from column to column.
//   grid: { id, kind: 'square' | 'tri' | 'dia' | 'hex' | 'round', up, at, turn, flip, u: [[key, x]...], v: [[key, y]...], bend, fan, slant, col, beam, run: 'none' | 'u' | 'v' | 'both', off: { id: 1 }, push: { id: [dx, dy, turn] } }
// at: where its middle is, in cells. u: lines numbered 1, 2, 3 at x. v: lines lettered A, B, C at y. bend: 1 / radius. fan: how much wider for each cell of y. slant: how far x goes for each y.
// A round one: u are its spokes in degrees, v its rings by how far out; twist: degrees a spoke goes round for each cell out, squash: how much shorter it is one way.
// up: it stands on the levels above too. from: the level it comes up from (never saved, app.js levelState).
// off: columns and beams that were taken away, or go their own way. push: columns pulled out of line. Lines have keys, so that a column stays itself when another line comes or goes.
import { CELL_IN, centerline, closest, wallT } from './walls.js';
const r6 = (v) => (Math.abs(v - Math.round(v)) < 1e-6 ? Math.round(v) : Math.round(v * 1e6) / 1e6), DEG = 180 / Math.PI, dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), span = (L) => L.at(-1)[1] - L[0][1], turned = (a) => r6(((a % 360) + 360) % 360) % 360;
export const LEAST = 2, MOST = 400, SWEEP = 300;      // cells between two lines, columns in a grid, degrees it can bend round
export const colId = (g, a, b) => `${g.id}_${a}_${b}`, beamId = (g, way, line, from) => `${g.id}_${way}${line}_${from}`;
export const letter = (i) => (i >= 26 ? letter(Math.floor(i / 26) - 1) : '') + String.fromCharCode(65 + (i % 26));

// ---------- a beam along a curve ----------
// bow: how far the middle of the curve stands to the side of the straight way from a to b (cells), to the left of it as [-y, x]. An arc of a circle, less than half of one
export function arcOf(a, b, bow) { const d = [b[0] - a[0], b[1] - a[1]], c = Math.hypot(...d) || 1, k = (-8 * bow) / (c * c + 4 * bow * bow), L = (2 * Math.asin(Math.min(1, (c * Math.abs(k)) / 2))) / Math.abs(k); return { k, L, g: Math.atan2(d[1], d[0]) - (k * L) / 2, A: a }; }
export const arcAt = (q, x) => { const g = q.g + q.k * x; return { p: [q.A[0] + (Math.sin(g) - Math.sin(q.g)) / q.k, q.A[1] - (Math.cos(g) - Math.cos(q.g)) / q.k], t: [Math.cos(g), Math.sin(g)], n: [-Math.sin(g), Math.cos(g)] }; };
export const beamPath = (el, n = 24) => { if (!el.bow) return [el.a.at, el.b.at]; const q = arcOf(el.a.at, el.b.at, el.bow); return Array.from({ length: n + 1 }, (_, i) => arcAt(q, (q.L * i) / n).p); };

// ---------- from the flat grid to the plan and back ----------
const round = (g) => g.kind === 'round'; export const isRound = round, PATTERNS = { square: 'Square', tri: 'Triangles', dia: 'Diagonal', hex: 'Honeycomb', round: 'Round' };
const warp = (g, [x, y]) => { if (round(g)) { const a = (x + (g.twist || 0) * y) / DEG; return [y * Math.cos(a), y * Math.sin(a) * (g.squash || 1)]; } const X = x * (1 + (g.fan || 0) * y) + (g.slant || 0) * y, k = g.bend || 0; if (Math.abs(k) < 1e-9) return [X, y]; const R = 1 / k, r = R - y; return [r * Math.sin(X * k), R - r * Math.cos(X * k)]; };
const flat = (g, [px, py]) => { if (round(g)) { const q = py / (g.squash || 1), r = Math.hypot(px, q); return [turned(Math.atan2(q, px) * DEG - (g.twist || 0) * r), r]; } const k = g.bend || 0; let X = px, y = py; if (Math.abs(k) >= 1e-9) { const R = 1 / k, s = Math.sign(R); y = R - s * Math.hypot(px, R - py); X = Math.atan2(px * s, (R - py) * s) * R; } return [(X - (g.slant || 0) * y) / (1 + (g.fan || 0) * y), y]; };
const set_ = (g, [x, y]) => { const a = (g.turn || 0) / DEG, X = g.flip ? -x : x, c = Math.cos(a), s = Math.sin(a); return [g.at[0] + X * c - y * s, g.at[1] + X * s + y * c]; };
export const square = (g, p) => { const a = (g.turn || 0) / DEG, dx = p[0] - g.at[0], dy = p[1] - g.at[1], c = Math.cos(a), s = Math.sin(a), X = dx * c + dy * s; return [g.flip ? -X : X, dy * c - dx * s]; };      // on the plan -> turned back, still bent
export const toPlan = (g, p) => set_(g, warp(g, p)), toGrid = (g, p) => flat(g, square(g, p));
// a line as points on the plan: way 'u' runs through every y at one x, 'v' through every x at one y
export function lineOn(g, way, at) { const L = way === 'u' ? g.v : g.u, C = round(g), a = C ? 0 : L[0][1], b = C && way === 'v' ? 360 : L.at(-1)[1], n = C ? (way === 'v' ? 90 : g.twist ? 16 : 1) : way === 'v' && g.bend ? Math.max(2, Math.ceil(Math.abs(g.bend * (b - a) * DEG) / 3)) : 1; return Array.from({ length: n + 1 }, (_, i) => { const t = a + ((b - a) * i) / n; return toPlan(g, way === 'u' ? [at, t] : [t, at]); }); }
// Which crossings have a column. i, j: the places of the two lines. In a round grid the inner rings have every second or fourth spoke, so that columns do not crowd there
const every = (g, j) => { const n = g.u.length; let k = Math.min(4, 2 ** Math.floor(Math.log2(g.v.at(-1)[1] / g.v[j][1] + 1e-6))); while (n % k || n / k < 3) k /= 2; return k; };
const stands = (g, i, j) => { const k = g.kind; if (!k || k === 'square') return true; if (k === 'round') return i % every(g, j) === 0; if ((i + j) % 2) return false; return k !== 'hex' || ((i + 3 * j) / 2) % 3 !== 1; };
export function nodesOf(g) { const N = round(g) ? [{ a: 0, b: 0, i: -1, j: -1, id: colId(g, 0, 0) }] : []; g.v.forEach(([b], j) => g.u.forEach(([a], i) => { if (stands(g, i, j)) N.push({ a, b, i, j, id: colId(g, a, b) }); })); return N; }
// The lines beams run along: each a list of places from end to end, null where the pattern has none and the beam stops. shut: it comes back to where it began
function chains(g) {
  const out = [], run = g.run || 'none', H = run === 'v' || run === 'both', W = run === 'u' || run === 'both', n = g.u.length, m = g.v.length, at = (i, j) => (i < 0 || j < 0 || i >= n || j >= m ? undefined : stands(g, i, j) ? [g.u[i][0], g.v[j][0]] : null), walk = (way, i, j, di, dj) => { const L = []; for (let q; (q = at(i, j)) !== undefined; i += di, j += dj) L.push(q); if (L.length > 1) out.push({ way, L }); }, k = g.kind || 'square';
  if (k === 'square') { if (H) for (let j = 0; j < m; j++) walk('h', 0, j, 1, 0); if (W) for (let i = 0; i < n; i++) walk('w', i, 0, 0, 1); return out; }
  if (k === 'round') { if (H) for (let j = 0; j < m; j++) out.push({ way: 'h', shut: true, L: g.u.map((_, i) => at(i, j)).filter(Boolean) }); if (W) for (let i = 0; i < n; i++) { const L = g.v.map((_, j) => at(i, j)).filter(Boolean); out.push({ way: 'w', L: [...L.reverse(), ...(at(i, 0) ? [[0, 0]] : [])] }); } return out; }
  if (H) { if (k === 'dia') { for (const j of new Set([0, m - 1])) walk('h', j % 2, j, 2, 0); for (const i of new Set([0, n - 1])) walk('w', i, i % 2, 0, 2); } else for (let j = 0; j < m; j++) walk('h', j % 2, j, 2, 0); }
  if (W) { for (let i = 0; i < n; i += 2) { walk('d', i, 0, 1, 1); walk('e', i, 0, -1, 1); } for (let j = 1; j < m; j++) { if (j % 2 === 0) walk('d', 0, j, 1, 1); if ((n - 1 + j) % 2 === 0) walk('e', n - 1, j, -1, 1); } } return out;
}
// where a column stands: the crossing, and how far it was pulled from it
export function postAt(g, a, b) { if (!b && round(g)) { const p = g.push?.[colId(g, 0, 0)] || [0, 0, 0]; return { at: set_(g, [p[0], p[1]]).map(r6), turn: turned((g.turn || 0) + (g.flip ? -1 : 1) * (p[2] || 0)) }; } const x = g.u.find((q) => q[0] === a)?.[1], y = g.v.find((q) => q[0] === b)?.[1]; if (x == null || y == null) return null; const w = warp(g, [x, y]), p = g.push?.[colId(g, a, b)] || [0, 0, 0], k = g.bend || 0, face = round(g) ? x + (g.twist || 0) * y : (x * (1 + (g.fan || 0) * y) + (g.slant || 0) * y) * k * DEG; return { at: set_(g, [w[0] + p[0], w[1] + p[1]]).map(r6), turn: turned((g.turn || 0) + (g.flip ? -1 : 1) * (face + (p[2] || 0))) }; }
export const middleOf = (g) => { if (round(g)) return g.at; const P = g.v.flatMap(([, y]) => g.u.map(([, x]) => toPlan(g, [x, y]))); return [0, 1].map((i) => P.reduce((q, p) => q + p[i], 0) / P.length); };
// a change of shape about its own middle: what is left where it is
export const steady = (g, set, p = middleOf(g), q = null) => { const n = { ...g, ...set }, m = q ? q(n) : middleOf(n); return { ...set, at: [r6(g.at[0] + p[0] - m[0]), r6(g.at[1] + p[1] - m[1])] }; };

// ---------- making and changing ----------
export function gridSay(g) {
  if (!g.at?.every(Number.isFinite) || ![g.turn || 0, g.bend || 0, g.fan || 0, g.slant || 0, g.twist || 0, g.squash || 1, ...g.u.map((q) => q[1]), ...g.v.map((q) => q[1])].every(Number.isFinite) || (g.kind && !PATTERNS[g.kind])) return 'it has no place'; const C = round(g), many = `that is more than ${MOST} columns`; if (!g.u.length || !g.v.length) return 'a grid needs at least two columns'; if (g.u.length * g.v.length > MOST * 4) return many;
  for (const [L, least] of [[g.u, C ? 3 : LEAST / (g.kind && g.kind !== 'square' ? 2 : 1)], [g.v, LEAST / (g.kind === 'dia' ? 2 : 1)]]) for (let i = 1; i < L.length; i++) if (L[i][1] - L[i - 1][1] < least - 1e-6) return C && L === g.u ? 'its spokes are too close' : 'its lines have to be at least 1 ft apart';
  if (C) { if (g.u.length < 3) return 'a round grid needs at least 3 spokes'; if (g.v[0][1] < LEAST) return 'its inner ring is too small'; if (g.u.at(-1)[1] - g.u[0][1] > 357) return 'its spokes are too close'; if ((g.squash || 1) < 0.2 || g.squash > 5) return 'it would be too flat'; if (Math.abs(g.twist || 0) * g.v.at(-1)[1] > 360) return 'it is twisted too far'; }
  else { if (g.v.some(([, y]) => 1 + (g.fan || 0) * y < 0.05)) return 'its lines would meet: fan it out less'; if (g.v.some(([, y]) => 1 - (g.bend || 0) * y < 0.05)) return 'its lines would meet: bend it less'; if (Math.abs(sweepOf(g)) > SWEEP + 0.01) return 'it would run into itself: bend it less'; }
  const N = nodesOf(g).filter((q) => !g.off?.[q.id]); if (N.length > MOST) return many; if (nodesOf(g).length < 2) return 'a grid needs at least two columns'; const P = N.map((q) => postAt(g, q.a, q.b).at).sort((a, b) => a[0] - b[0]); for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length && P[j][0] - P[i][0] < LEAST; j++) if (dist(P[i], P[j]) < LEAST - 1e-5) return 'columns would stand less than 1 ft apart'; return null;
}
export const changedGrid = (g, set) => { const n = { ...g, ...structuredClone(set), id: g.id }; for (const k of Object.keys(n)) if (n[k] == null) delete n[k]; return n; };
export const nextKey = (L) => 1 + Math.max(0, ...L.map((q) => q[0])), keyed = (X) => X.map((x, i) => [i + 1, r6(x)]);
export const evenly = (L, n) => Array.from({ length: n + 1 }, (_, i) => -L / 2 + (L * i) / n);
// The lines of a pattern over so much ground (cells), its columns at most so far apart; or just so far, as many as there is room for
export function linesFor(kind, W, H, s, just = false) {
  const n = (L, q) => Math.max(1, just ? Math.floor(L / q + 1e-6) : Math.ceil(L / q - 1e-6)), step = (L, k, q) => (just ? q : L / k), of = (L, q, by = 1) => { if (L < LEAST) return [0]; const k = n(L, q); return evenly(step(L, k, q) * k, k * by); };
  if (kind === 'tri' || kind === 'hex') { const k = n(W, s), side = step(W, k, s); return { u: keyed(evenly(side * k, 2 * k)), v: keyed(of(H, side * Math.sqrt(0.75))) }; } if (kind === 'dia') { const q = s * Math.SQRT2, two = (L) => { const k = n(L, q); return keyed(evenly(step(L, k, q) * k, 2 * k)); }; return { u: two(W), v: two(H) }; }
  if (kind === 'round') { const R = W / 2, k = n(R, s), dr = step(R, k, s), m = Math.max(4, Math.min(64, 4 * n(2 * Math.PI * dr * k, 4 * s))); return { u: keyed(Array.from({ length: m }, (_, i) => (i * 360) / m)), v: keyed(Array.from({ length: k }, (_, i) => dr * (i + 1))) }; } return { u: keyed(of(W, s)), v: keyed(of(H, s)) };
}
export const sizeOf = (g) => (round(g) ? [2 * g.v.at(-1)[1], 2 * g.v.at(-1)[1] * (g.squash || 1)] : [span(g.u), span(g.v)]);
// a new grid over a rectangle, its columns at most so far apart (inches). Thinner than a foot it is one row
export function overBox(a, b, most, more = {}) { const W = Math.abs(b[0] - a[0]), H = Math.abs(b[1] - a[1]), k = more.kind || 'square', thin = Math.min(W, H) < LEAST; return { at: [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], ...linesFor(k, k === 'round' && thin ? Math.max(W, H) : k === 'square' ? W : Math.max(W, LEAST), H, most / CELL_IN), run: 'both', ...(k === 'round' && !thin && Math.abs(H / W - 1) > 0.02 ? { squash: r6(H / W) } : {}), ...more }; }
// the same ground in another pattern
export function inPattern(g, kind, most) { const [W, H] = sizeOf(g), was = round(g); return { kind: kind === 'square' ? null : kind, ...linesFor(kind, kind === 'round' ? Math.max(W, LEAST * 2) : W, H, most / CELL_IN), off: null, push: null, twist: null, squash: kind === 'round' && H >= LEAST && Math.abs(H / W - 1) > 0.02 ? r6(H / W) : null, ...(kind === 'round' || was ? { bend: null, fan: null, slant: null } : {}) }; }
export const halves = (g, w) => (g.kind === 'dia' || (w === 'u' && (g.kind === 'tri' || g.kind === 'hex')) ? 2 : 1);      // lines to a bay
// n bays, each so wide, about the same middle. Lines that stay keep their keys, so their columns stay who they are
export function bays(L, n, each = n && L.length > 1 ? span(L) / n : 0) { const mid = (L[0][1] + L.at(-1)[1]) / 2; let k = nextKey(L); return Array.from({ length: n + 1 }, (_, i) => [L[i]?.[0] ?? k++, r6(mid + (i - n / 2) * each)]); }
export const evenGap = (L) => { if (L.length < 2) return null; const e = span(L) / (L.length - 1); return L.every((q, i) => !i || Math.abs(q[1] - L[i - 1][1] - e) < 0.02) ? e : null; };
// what its shape is, in degrees: how far round it goes, how far its outer lines open, how far it leans
export const sweepOf = (g) => (g.bend || 0) * span(g.u) * DEG, fanOf = (g) => 2 * Math.atan(((g.fan || 0) * span(g.u)) / 2) * DEG, slantOf = (g) => Math.atan(g.slant || 0) * DEG;
export const bendFor = (g, deg) => (span(g.u) ? deg / DEG / span(g.u) : 0), fanFor = (g, deg) => (span(g.u) ? (2 * Math.tan(deg / DEG / 2)) / span(g.u) : 0);
// how far the middle of the line at y stands from between its ends, and the bend at which it stands so far (cells); or the most it can
export const sagOf = (g, y, k = g.bend || 0) => (Math.abs(k) < 1e-9 ? 0 : -(1 / k - y) * (1 - Math.cos((k * span(g.u)) / 2)));
export function bowed(g, y, by) { const W = span(g.u) / 2; if (!W || !by) return 0; const s = -Math.sign(by), far = Math.min(240 / DEG / (2 * W), 0.94 / Math.max(1e-6, ...g.v.map((q) => s * q[1]))), at = (i) => (s * far * i) / 200; let n = 1; while (n < 200 && Math.abs(sagOf(g, y, at(n))) < Math.abs(by) && Math.abs(sagOf(g, y, at(n + 1))) > Math.abs(sagOf(g, y, at(n)))) n++; let lo = at(n - 1), hi = at(n); if (Math.abs(sagOf(g, y, hi)) < Math.abs(by)) return hi; for (let i = 0; i < 40; i++) { const m = (lo + hi) / 2; if (Math.abs(sagOf(g, y, m)) < Math.abs(by)) lo = m; else hi = m; } return Math.abs(hi * W * 2 * DEG) < 1 ? 0 : hi; }
// a flat grid has its middle between its outer lines, so that it bends and fans the same to both sides
export function centred(g) { if (g.bend || g.fan || round(g)) return g; const c = [g.u, g.v].map((L) => (L[0][1] + L.at(-1)[1]) / 2); if (Math.hypot(...c) < 1e-6) return g; const at = toPlan(g, c).map(r6); return { ...g, at, u: g.u.map(([k, x]) => [k, r6(x - c[0])]), v: g.v.map(([k, y]) => [k, r6(y - c[1])]) }; }

// ---------- its columns and beams ----------
// Everything a grid wants to stand: columns by id, then beams from one column to the next along a line. Where a column was taken away the first beam runs on to the one after it, and those of
// the other lines stop at that beam and rest on it, so that no two go through each other
// posts: 'free': no column where a wall stands that can hold, the beams rest on the wall there; 'none': no columns at all but those asked for one by one (must). Not said: a column at every crossing.
// A beam that would lie in such a wall all along is left out, the wall carries there
const LOWWALL = 84;      // inches: a wall lower than a door is no place for a beam. One that stops a little under it is said by structure.js
const TOL = 0.5;      // cells: this near the side of a wall a crossing is on it
export const holders = (s, g) => (g.posts ? Object.values(s.walls || {}).filter((w) => !['glass', 'guard', 'rail', 'curtain'].includes(w.kind) && w.bears !== false && (w.height == null || w.height >= LOWWALL)).map((w) => ({ id: w.id, bears: !!w.bears, P: centerline(w), reach: wallT(w) / 2 + TOL })) : []);
const onWall = (walls, p) => { let best = null; for (const w of walls) { const c = closest(w.P, p); if (c.d <= w.reach && (!best || c.d < best.d - 1e-6)) best = { d: c.d, at: c.q.map(r6), on: w.id }; } return best; };
export function standing_(g, walls) { const cols = new Map(), rests = new Map(); for (const q of nodesOf(g)) if (!g.off?.[q.id]) { const p = postAt(g, q.a, q.b), w = g.must?.[q.id] ? null : onWall(walls, p.at); if (w) rests.set(q.id, { at: w.at, on: w.on }); else if (g.posts !== 'none' || g.must?.[q.id]) cols.set(q.id, p); } return { cols, rests }; }
function wanted(g, walls = []) {
  const { cols, rests } = standing_(g, walls), beams = new Map(), over = new Map(), off = g.off || {}, C = chains(g), F = ([a, b]) => [g.u.find((x) => x[0] === a)?.[1] ?? 0, g.v.find((y) => y[0] === b)?.[1] ?? 0];
  // with few columns the shorter way runs through, and the longer one rests on it
  if (g.posts === 'none') { const len = ({ L }) => { const P = L.filter(Boolean).map((q) => toPlan(g, F(q))); return P.length ? dist(P[0], P.at(-1)) : 0; }, D = C.map((c) => [c, len(c)]).sort((a, b) => a[1] - b[1]); C.splice(0, C.length, ...D.map((d) => d[0])); }
  for (const { way, L, shut } of C) {
    // the places along the line: { q: its crossing, f: where on the flat grid, k: its id, hold: what holds a beam there }
    const place = (q) => { const k = colId(g, ...q), c = cols.get(k); return { q, f: F(q), mid: round(g) && !q[1], k, hold: c ? { at: c.at, on: k } : rests.get(k) || null }; }, S = L.map((q) => q && place(q));
    // and where it goes through a wall between two of them: a wall that is said to hold, or the first or last one it meets
    if (walls.length) { const N = []; S.forEach((a, i) => { N.push(a); const b = S[i + 1] ?? (shut && i === S.length - 1 ? S[0] : null); if (!a || !b) return; const A = a.hold?.at || toPlan(g, a.f), B = b.hold?.at || toPlan(g, b.f), P = beamPath({ a: { at: A }, b: { at: B }, bow: bowOf(g, a, b) }), H = []; for (const w of walls) for (let m = 1; m < P.length; m++) for (let n = 1; n < w.P.length; n++) { const x = cross_(P[m - 1], P[m], w.P[n - 1], w.P[n], -1e-6); if (x && ![A, B].some((e) => dist(e, x) < 2) && !H.some((h) => dist(h.hold.at, x) < 2)) H.push({ q: a.q, f: toGrid(g, x), k: null, bears: w.bears, d: dist(A, x), hold: { at: x.map(r6), on: w.id } }); } H.sort((x, y) => x.d - y.d).forEach((h, n) => N.push({ ...h, n: n + 1 })); }); const met = N.filter((x) => x && (x.n || rests.has(x.k))), ends = [met[0], met.at(-1)]; S.splice(0, S.length, ...N.filter((x) => !x?.n || x.bears || shut || ends.includes(x))); }
    const put = (a, to, A, B) => { const id = (way === 'h' ? beamId(g, 'h', a.q[1], a.q[0]) : beamId(g, way, ...a.q)) + (a.n ? `x${a.n}` : ''), bow = bowOf(g, a, to); if (off[id] || dist(A.at, B.at) < 1) return null; if (walls.length) { const P = beamPath({ a: A, b: B, bow }, 4), at = (k) => (P.length > 2 ? P[k] : [0, 1].map((i) => A.at[i] + ((B.at[i] - A.at[i]) * k) / 4)); if ([1, 2, 3].every((k) => onWall(walls, at(k)))) return null; } beams.set(id, [A, B, bow]); return id; };
    // from one place that holds to the next, over the empty ones between: stopped by a beam that already runs there
    const run = (from, to, gone) => { let q = from, A = from.hold; const Z = to.hold; let free = []; const pass = (id) => { if (id) for (const k of free) over.set(k, id); free = []; }; for (const x of gone) { const under = over.get(x.k), at = under && crossed(A.at, Z.at, bowOf(g, q, to), beams.get(under)); if (!at) { free.push(x.k); continue; } const E = { at: at.map(r6), on: under }; pass(put(q, x, A, E)); q = x; A = E; } pass(put(q, to, A, Z)); };
    let last = null, gone = []; for (const q of S) { if (!q) { last = null; gone = []; } else if (!q.hold) { if (last) gone.push(q); } else { if (last) run(last, q, gone); last = q; gone = []; } } if (shut) { const live = S.filter((q) => q?.hold); if (live.length > 2) run(live.at(-1), live[0], [...gone, ...S.slice(0, S.indexOf(live[0]))]); }
  } return { cols, beams };
}
// how far a beam from one crossing to another bows, so that it follows the lines of the grid: read half way between them
function bowOf(g, p, q) { if (!g.curve || !(g.bend || round(g))) return 0; let a = p.f, b = q.f; if (round(g)) { if (p.mid) a = [b[0], 0]; if (q.mid) b = [a[0], 0]; if (Math.abs(a[1] - b[1]) < 1e-3 && b[0] <= a[0]) b = [b[0] + 360, b[1]]; } const A = toPlan(g, a), B = toPlan(g, b), m = toPlan(g, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]), d = [B[0] - A[0], B[1] - A[1]], l = Math.hypot(...d) || 1, w = ((m[1] - (A[1] + B[1]) / 2) * d[0] - (m[0] - (A[0] + B[0]) / 2) * d[1]) / l; return Math.abs(w) < 0.02 ? 0 : r6(Math.max(-0.45 * l, Math.min(0.45 * l, w))); }
const crossed = (a, z, bow, [A, B, bow2]) => { if (!bow && !bow2) return cross_(a, z, A.at, B.at); const P = beamPath({ a: { at: a }, b: { at: z }, bow }), Q = beamPath({ a: A, b: B, bow: bow2 }); for (let i = 1; i < P.length; i++) for (let j = 1; j < Q.length; j++) { const x = cross_(P[i - 1], P[i], Q[j - 1], Q[j], -1e-6); if (x && dist(x, a) > 0.5 && dist(x, z) > 0.5) return x; } return null; };
// where the way from a to b crosses the beam from p to q, between their ends
function cross_(a, b, p, q, e_ = 0.01) { const d = [b[0] - a[0], b[1] - a[1]], e = [q[0] - p[0], q[1] - p[1]], D = d[0] * e[1] - d[1] * e[0]; if (Math.abs(D) < 1e-9) return null; const k = ((p[0] - a[0]) * e[1] - (p[1] - a[1]) * e[0]) / D, u = ((p[0] - a[0]) * d[1] - (p[1] - a[1]) * d[0]) / D; return k > e_ && k < 1 - e_ && u > e_ && u < 1 - e_ ? [a[0] + d[0] * k, a[1] + d[1] * k] : null; }
// every id its lines can make: what was taken away on a line that is gone is forgotten
const known = (g) => { const S = new Set([colId(g, 0, 0)]); for (const [a] of g.u) { S.add(beamId(g, 'w', a, 0)); S.add(beamId(g, 'w', 0, 0)); for (const [b] of g.v) { S.add(colId(g, a, b)); S.add(beamId(g, 'h', b, a)); for (const w of ['w', 'd', 'e']) S.add(beamId(g, w, a, b)); } } return S; };
export function settleGrids(s) {
  if (!s.grids) return; const want = new Map(), all = { columns: s.columns || {}, beams: s.beams || {} }, same = (a, b) => a.length === b.length && a.every((x, i) => Math.abs(x - b[i]) < 1e-6);
  for (let g of Object.values(s.grids)) {
    if (g.off || g.push || g.must) { const K = known(g), trim = (o) => { const q = Object.fromEntries(Object.entries(o || {}).filter(([k]) => K.has(k.replace(/x\d+$/, '')))); return Object.keys(q).length ? q : undefined; }, n = changedGrid(g, { off: trim(g.off), push: trim(g.push), must: trim(g.must) }); if (JSON.stringify(n) !== JSON.stringify(g)) g = s.grids[g.id] = n; }
    const W = wanted(g, holders(s, g)); if (!W.cols.size && (!g.posts || nodesOf(g).every((q) => g.off?.[q.id]))) { delete s.grids[g.id]; continue; }      // the last of its columns was taken away
    for (const [id, p] of W.cols) { want.set(id, g.id); const e = all.columns[id]; if (e && e.grid === g.id && same(e.at, p.at) && (e.turn || 0) === p.turn) continue; const { turn, ...rest } = e || { sec: structuredClone(g.col) }; all.columns[id] = { ...rest, id, at: p.at, grid: g.id, ...(p.turn ? { turn: p.turn } : {}) }; }
    for (const [id, [A, B, bow]] of W.beams) { want.set(id, g.id); const e = all.beams[id]; if (e && e.grid === g.id && e.a.on === A.on && e.b.on === B.on && same(e.a.at, A.at) && same(e.b.at, B.at) && Math.abs((e.bow || 0) - bow) < 1e-6) continue; const { bow: _, ...was } = e || { role: 'beam', sec: structuredClone(g.beam) }; all.beams[id] = { ...was, id, a: A, b: B, ...(bow ? { bow } : {}), grid: g.id }; }
  }
  for (const S of Object.values(all)) for (const el of Object.values(S)) if (el.grid && want.get(el.id) !== el.grid) delete S[el.id];
  s.columns = all.columns; s.beams = all.beams; if (!Object.keys(s.grids).length) delete s.grids;
}
const loose = ({ grid, ...el }) => el, leave = (s, el) => { const g = s.grids?.[el.grid]; if (g) s.grids[g.id] = { ...g, off: { ...g.off, [el.id]: 1 } }; };
// one that is deleted stays away
export const goneFrom = (s, id) => { const el = s.columns?.[id] || s.beams?.[id]; if (el?.grid) leave(s, el); };
// one whose place is changed by itself: a column keeps how far it is from its crossing, a beam goes its own way
export function placedBy(s, id) {
  const c = s.columns?.[id]; if (!c?.grid) { const b = s.beams?.[id]; if (b?.grid) { leave(s, b); s.beams[id] = loose(b); } return; }
  const g = s.grids?.[c.grid]; if (!g) return; const [a, b] = id.slice(g.id.length + 1).split('_').map(Number), base = { ...g, push: null }, p = postAt(base, a, b), q = square(g, c.at), w = square(g, p.at), t = turned((g.flip ? -1 : 1) * ((c.turn || 0) - p.turn)), d = [r6(q[0] - w[0]), r6(q[1] - w[1]), t], { [id]: _, ...push } = g.push || {};
  s.grids[g.id] = changedGrid(g, { push: Math.hypot(d[0], d[1]) < 1e-4 && !t ? push : { ...push, [id]: d } });
}
// a move, turn or mirror of some of them (model.js xform, after they moved): with all its columns the grid itself goes; else those are pulled out of line
export function gridsMoved(s, ids, m) {
  if (!s.grids) return; const set = new Set(ids), [a, b, c, d, e, f] = m;
  for (const g of Object.values(s.grids)) {
    const of = (S) => Object.values(S || {}).filter((q) => q.grid === g.id), cols = of(s.columns), mine = cols.length ? cols : of(s.beams); if (mine.length && mine.every((q) => set.has(q.id))) { const L = (x, y) => { const p = set_({ ...g, at: [0, 0] }, [x, y]); return [a * p[0] + c * p[1], b * p[0] + d * p[1]]; }, flip = !!g.flip !== a * d - b * c < 0, x = L(1, 0); s.grids[g.id] = changedGrid(g, { at: [r6(a * g.at[0] + c * g.at[1] + e), r6(b * g.at[0] + d * g.at[1] + f)], turn: turned(Math.atan2(x[1], x[0]) * DEG + (flip ? 180 : 0)) || null, flip: flip || null }); continue; }
    for (const q of cols) if (set.has(q.id)) placedBy(s, q.id); for (const q of Object.values(s.beams || {})) if (q.grid === g.id && set.has(q.id) && !(set.has(q.a.on) && set.has(q.b.on))) placedBy(s, q.id);
  }
}
export function dropGrid(s, id, keep) { const g = s.grids?.[id]; if (!g) return; delete s.grids[id]; for (const S of [s.columns, s.beams]) for (const el of Object.values(S || {})) if (el.grid === id) { if (keep) S[el.id] = loose(el); else delete S[el.id]; } if (!Object.keys(s.grids).length) delete s.grids; }
// B2: the column where line B meets line 2. null: it is not on a grid
export function gridName(s, el) {
  const g = el && s.grids?.[el.grid]; if (!g) return null; if (el.a && !(s.columns?.[el.a.on] && s.columns?.[el.b.on]) && g.posts) { const m = el.id.slice(g.id.length + 1).match(/^([a-z])(\d+)_/), n = m?.[1] === 'h' ? `line ${letter(g.v.findIndex((q) => q[0] === +m[2]))}` : m?.[1] === 'w' ? `line ${g.u.findIndex((q) => q[0] === +m[2]) + 1}` : 'a diagonal'; if (m) { const L = Object.values(s.beams).filter((b) => b.grid === g.id && (/[hw]/.test(m[1]) ? b.id.startsWith(`${g.id}_${m[0]}`) : /^[de]/.test(b.id.slice(g.id.length + 1)))); return `Beam on ${n}${L.length > 1 ? `, ${L.findIndex((b) => b.id === el.id) + 1} of ${L.length}` : ''}${Object.keys(s.grids).length > 1 ? ` of grid ${Object.keys(s.grids).indexOf(g.id) + 1}` : ''}`; } } const all = Object.keys(s.grids), of = all.length > 1 ? ` of grid ${all.indexOf(g.id) + 1}` : '', nm = (id) => { if (s.beams?.[id]) { const q = gridName(s, s.beams[id]); return q ? q.replace(/^Beam/, 'beam') : 'a beam'; } if (s.walls?.[id]) return 'the wall'; const [a, b] = id.slice(g.id.length + 1).split('_').map(Number); if (!b) return 'the middle'; return `${letter(g.v.findIndex((q) => q[0] === b))}${g.u.findIndex((q) => q[0] === a) + 1}`; }; return el.at ? `${nm(el.id) === 'the middle' ? 'The middle column' : `Column ${nm(el.id)}`}${of}` : `Beam ${nm(el.a.on)} to ${nm(el.b.on)}${of}`;
}
// what goes on up from a level: each grid that stands on the levels above too, as the next level begins with it
export const comesUp = (s, from) => Object.fromEntries(Object.values(s?.grids || {}).filter((g) => g.up).map(({ walls, floors, ...g }) => [g.id, { ...g, from: g.from || from }]));
// the longest way from column to column along its beams, in inches
export const longest = (s, g) => Math.max(0, ...Object.values(s.beams || {}).filter((b) => b.grid === g.id).map((b) => (b.bow ? arcOf(b.a.at, b.b.at, b.bow).L : dist(b.a.at, b.b.at)) * CELL_IN));
// its lines as pieces from crossing to crossing, for what is drawn to snap to
export const pathsOf = (g) => ['u', 'v'].flatMap((way) => g[way].flatMap(([key, x], i) => { const other = way === 'u' ? 'v' : 'u', C = round(g), at = C && way === 'u' ? [0, ...g.v.map((q) => q[1])] : [...g[other].map((q) => q[1]), ...(C ? [g.u[0][1] + 360] : [])], N = C ? (way === 'v' ? 6 : g.twist ? 4 : 1) : way === 'v' && g.bend ? 6 : 1, name = way === 'u' ? `line ${i + 1}` : `line ${letter(i)}`; return at.slice(1).flatMap((b, j) => Array.from({ length: N }, (_, n) => { const P = [n, n + 1].map((m) => { const t = at[j] + ((b - at[j]) * m) / N; return toPlan(g, way === 'u' ? [x, t] : [t, x]); }); return { id: `${g.id}:${way}${key}:${j}:${n}`, kind: 'grid', name, P, ...(N > 1 ? { curve: true, cross: [n === 0, n === N - 1] } : {}) }; })); }));
