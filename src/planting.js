// planting.js: how a bed fills itself (2026-12-24). A bed holds its kinds of plant, not its plants: which, how large they are drawn, and, only when typed, how many. Where each stands is
// worked out from the bed as it lies now, so when the bed changes the planting follows, and the number is always the number in the drawing.
//   ground.mix  [{ id, plant (as a placed plant carries it, plants.js), h, w: feet as drawn, end: where its stretch stops along the bed, inches from the grid's point, n: only when typed, under }]
//   ground.grid [a, b] inches in the plane of the bed's outline: the point the rows are laid from. It goes with the bed, so what stands there stays when a wall is made longer
// Grown plants just touch: rows as deep as they are wide, half a plant off every edge (University of Florida, Placement of plants; to verify). Kinds have equal shares of the planted ground.
import { frameOf } from './shapes.js';
import { landOf, within, offEdge, levelOfGround } from './ground.js';
import { rulerOf } from './groundfollow.js';
import { ringArea, boxOf, CELL_IN } from './walls.js';
import { plantIn } from './plants.js';
import { place } from './catalog.js';

const FT = 12 / CELL_IN, r2 = (x) => Math.round(x * 100) / 100 + 0, BALL = 1 * FT, ROW = Math.sqrt(3) / 2;      // cells; the ball of a tree 2 in thick is 24 in across (Florida, from ANSI; to verify)
export const grownWide = (k) => { const p = plantIn({ plant: k.plant }); return Math.max(0.25, p?.w || k.w || 2) * FT; };
const flat = (sh, p) => { const F = frameOf(sh); return [(F.o[0] + F.u[0] * p[0] + F.v[0] * p[1]) / CELL_IN, (F.o[1] + F.u[1] * p[0] + F.v[1] * p[1]) / CELL_IN]; }, back = (sh, q) => { const F = frameOf(sh), d = [q[0] * CELL_IN - F.o[0], q[1] * CELL_IN - F.o[1]]; return [r2(d[0] * F.u[0] + d[1] * F.u[1]), r2(d[0] * F.v[0] + d[1] * F.v[1])]; };
export { flat as inCells, back as inBed };

// how far along a line a point stands: the wall, or the bed's own middle line
const along = (L) => { const S = [0]; for (let i = 1; i < L.length; i++) S.push(S[i - 1] + Math.hypot(L[i][0] - L[i - 1][0], L[i][1] - L[i - 1][1])); return (x, y) => { let m = Infinity, o = 0; for (let i = 1; i < L.length; i++) { const a = L[i - 1], b = L[i], dx = b[0] - a[0], dy = b[1] - a[1], q = dx * dx + dy * dy || 1, t = Math.max(i === 1 ? -Infinity : 0, Math.min(i === L.length - 1 ? Infinity : 1, ((x - a[0]) * dx + (y - a[1]) * dy) / q)), d = Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy); if (d < m - 1e-9) { m = d; o = S[i - 1] + t * (S[i] - S[i - 1]); } } return o; }; };
// the middle line of a long bent bed: its outline cut at the two points farthest apart, halfway between the two sides
function middle(r, N = 24) { let A = 0, B = 0, m = 0; for (let i = 0; i < r.length; i++) for (let j = 0; j < i; j++) { const d = Math.hypot(r[i][0] - r[j][0], r[i][1] - r[j][1]); if (d > m) [A, B, m] = [j, i, d]; } const s1 = r.slice(A, B + 1), s2 = [...r.slice(B), ...r.slice(0, A + 1)].reverse(), at = (s, f) => { const S = [0]; for (let i = 1; i < s.length; i++) S.push(S[i - 1] + Math.hypot(s[i][0] - s[i - 1][0], s[i][1] - s[i - 1][1])); const d = f * S[S.length - 1]; let i = 1; while (i < s.length - 1 && S[i] < d) i++; const u = (d - S[i - 1]) / (S[i] - S[i - 1] || 1); return [s[i - 1][0] + u * (s[i][0] - s[i - 1][0]), s[i - 1][1] + u * (s[i][1] - s[i - 1][1])]; }; return Array.from({ length: N + 1 }, (_, i) => { const p = at(s1, i / N), q = at(s2, i / N); return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; }); }

// the bed turned so that its rows run level: { to, from, R, t }. x along the wall it lies on, or along its longest side; y away from it
function laidOut(state, q) {
  const sh = q.sh, on = sh.ground.on, w = on?.wall && state.walls[on.wall], W = w && rulerOf(w, on.side); let u, n, o; if (W) { u = W.u; n = W.n; o = W.to(0, 0); } else { let m = 0; for (const r of q.rings) for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l > m + 1e-6) { m = l; u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; o = a; n = [-u[1], u[0]]; if (!within(q.rings, [(a[0] + b[0]) / 2 + n[0] * 0.05, (a[1] + b[1]) / 2 + n[1] * 0.05])) n = [u[1], -u[0]]; } } if (Math.abs(u[0]) > Math.abs(u[1]) ? u[0] < 0 : u[1] < 0) u = [-u[0], -u[1]]; }
  if (sh.ground.grid) o = flat(sh, sh.ground.grid); const to = (p) => [(p[0] - o[0]) * u[0] + (p[1] - o[1]) * u[1], (p[0] - o[0]) * n[0] + (p[1] - o[1]) * n[1]], from = ([x, y]) => [o[0] + u[0] * x + n[0] * y, o[1] + u[1] * x + n[1] * y], R = q.rings.map((r) => r.map(to)), big = R.reduce((a, r) => (Math.abs(ringArea(r)) > Math.abs(ringArea(a)) ? r : a), R[0]), B = boxOf(big), full = Math.abs(ringArea(big)) / Math.max(1e-6, (B[2] - B[0]) * (B[3] - B[1]));
  // a bed that bends has its shares along its own middle line; a straight one along its wall
  return { o, to, from, R, t: W || full > 0.62 ? (x) => x : along(middle(big)), start: W || full > 0.62 ? B[0] : 0, u };
}
// the lines between the kinds, so that each has an equal part of the ground (looked at every 3 in)
function shares(F, n) { const B = boxOf(F.R.flat()), T = [], s = Math.max(0.5, Math.sqrt(((B[2] - B[0]) * (B[3] - B[1])) / 12000)); for (let x = B[0] + s / 2; x < B[2]; x += s) for (let y = B[1] + s / 2; y < B[3]; y += s) if (within(F.R, [x, y])) T.push(F.t(x, y)); T.sort((a, b) => a - b); return Array.from({ length: n - 1 }, (_, i) => T[Math.min(T.length - 1, Math.round((T.length * (i + 1)) / n))] ?? 0); }

// every plant of a bed: { L: [{ k, i, at: [x, y] cells, r: half its grown width, over: it hangs over the edge }], notes }. held: what stands in the bed already, [{ at, r }]
// best: each kind looks for the start of its rows that lets most of them stand, and of those the one that leaves the same on either side; out.go says it, and the mix keeps it (k.go, cells), so
// that when the bed grows those that stand there stay where they are
export function fillBed(state, q, held = [], best = false) {
  const mix = q.sh.ground.mix || [], out = { L: [], notes: {}, wide: {}, go: {} }; if (!mix.length || !q.rings.length) return out; const F = laidOut(state, q), taken = held.map((h) => ({ p: F.to(h.at), r: h.r })), main = mix.filter((k) => !k.under), B = boxOf(F.R.flat()), cuts = main.map((k, i) => (i < main.length - 1 ? (k.end ?? 0) / CELL_IN : Infinity));
  const lay = (k, lo, hi, s, T, [gx, gy] = k.go || [0, 0]) => { const w = grownWide(k), r = Math.min(w, s) / 2, L = []; const free = (x, y) => !T.some((p) => Math.hypot(p.p[0] - x, p.p[1] - y) < p.r + r - 0.04); for (let j = Math.ceil((B[1] - r - gy) / (ROW * s) - 1e-9); ; j++) { const y = r + gy + j * ROW * s; if (y > B[3]) break; const off = r + gx + (((j % 2) + 2) % 2 ? s / 2 : 0); for (let m = Math.ceil((B[0] - off) / s - 1e-9); ; m++) { const x = off + m * s; if (x > B[2]) break; const c = F.t(x, y); if (c < lo || c >= hi || !within(F.R, [x, y]) || offEdge(F.R, [x, y]) < r - 2e-3 || !free(x, y)) continue; L.push({ x, y, r }); } }
    // where the rows leave a gap at a line or a corner that still holds a whole plant, it gets one; looked for from the same point, so these stay put as well
    const e = Math.max(0.5, s / 12), all = Math.abs(ringArea(F.R.reduce((a, q) => (Math.abs(ringArea(q)) > Math.abs(ringArea(a)) ? q : a), F.R[0]))); if (w > 1 && all / (e * e) < 40000) for (let i = Math.floor(B[0] / e); i * e <= B[2]; i++) for (let j = Math.floor(B[1] / e); j * e <= B[3]; j++) { const x = i * e, y = r + j * e, c = F.t(x, y); if (c < lo || c >= hi || L.some((p) => Math.hypot(p.x - x, p.y - y) < s - 0.04) || !free(x, y) || !within(F.R, [x, y]) || offEdge(F.R, [x, y]) < r - 2e-3) continue; L.push({ x, y, r }); }
    return L; };
  // too wide for its place: never nothing, one row down the middle of it
  const single = (k, lo, hi, s, T) => { const w = grownWide(k), M = [], L = [], e = 0.5; for (let x = B[0] + e / 2; x < B[2]; x += e) { let a = null; for (let y = B[1] + e / 4; y < B[3] + e; y += e / 2) { const c = F.t(x, y), yes = within(F.R, [x, y]) && c >= lo && c < hi; if (yes && a == null) a = y; if (!yes && a != null) { M.push([x, (a + y - e / 2) / 2]); a = null; } } } const runs = []; for (const p of M) { const g = runs[runs.length - 1]; if (g && p[0] - g[g.length - 1][0] < e * 1.2) g.push(p); else runs.push([p]); } for (const g of runs) { const l = g[g.length - 1][0] - g[0][0] + e, n = Math.max(1, Math.floor(l / s + 1e-6)); if (runs.length > 1 && l < s / 2) continue; for (let i = 0; i < n; i++) { const x = g[0][0] - e / 2 + l / 2 + (i - (n - 1) / 2) * s, p = g.reduce((a, b) => (Math.abs(b[0] - x) < Math.abs(a[0] - x) ? b : a)); if (!T.some((o) => Math.hypot(o.p[0] - x, o.p[1] - p[1]) < o.r + 0.3)) L.push({ x, y: p[1], r: w / 2, over: true }); } } return L; };
  const bestOf = (k, lo, hi, s, T) => {
    let n = 0, mx = 0, my = 0; const e = Math.max(0.5, Math.sqrt(((B[2] - B[0]) * (B[3] - B[1])) / 2000)); for (let x = B[0] + e / 2; x < B[2]; x += e) for (let y = B[1] + e / 2; y < B[3]; y += e) { const c = F.t(x, y); if (c >= lo && c < hi && within(F.R, [x, y])) { n++; mx += x; my += y; } } if (!n) return lay(k, lo, hi, s, T, [0, 0]);
    let top = null; for (let i = 0; i < 8; i++) for (let j = 0; j < 4; j++) { const go = [r2((i / 8) * s), r2((j / 4) * ROW * s)], L = lay(k, lo, hi, s, T, go), off = L.length ? Math.abs(L.reduce((a, p) => a + p.x, 0) / L.length - mx / n) + Math.abs(L.reduce((a, p) => a + p.y, 0) / L.length - my / n) : Infinity; if (!top || L.length > top.L.length || (L.length === top.L.length && off < top.off - 0.05)) top = { L, off, go }; }
    if (top.go[0] || top.go[1]) out.go[k.id] = top.go; return top.L; };
  const kind = (k, lo, hi, T) => {
    const w = grownWide(k); let s = w, L = lay(k, lo, hi, s, T); if (best && !k.under && !(k.n > 0) && L.length < 60) L = bestOf(k, lo, hi, s, T); if (k.n > 0) { if (L.length !== k.n) { let best = null; for (let f = 6; f > 0.24; f *= 0.97) { const M = lay(k, lo, hi, w * f, T); if (M.length >= k.n) { best = M; s = w * f; break; } } if (best) L = thin(best, k.n); else if (L.length > k.n) L = thin(L, k.n); } if (!L.length) L = single(k, lo, hi, w, T).slice(0, k.n); } else if (!L.length) { L = single(k, lo, hi, s, T); if (L.length) out.notes[k.id] = 'hangs'; }
    if (!L.length) out.notes[k.id] = 'none'; else if (k.n > 0 && L.length < k.n) out.notes[k.id] = 'fewer'; else if (s < w * 0.98) out.notes[k.id] = 'close'; out.wide[k.id] = s; return L; };
  // a row stands along the middle of its strip, end to end
  const inRow = (k) => { const w = grownWide(k), h = (B[3] - B[1]) / 2, y = (B[1] + B[3]) / 2, x0 = B[0] + h, l = Math.max(0, B[2] - B[0] - 2 * h), n = k.n > 0 ? k.n : Math.max(1, 1 + Math.floor(l / w + 0.02)), s = n > 1 ? l / (n - 1) : w; out.wide[k.id] = s; if (n > 1 && s < w * 0.98) out.notes[k.id] = 'close'; return Array.from({ length: n }, (_, i) => ({ x: n > 1 ? x0 + i * s : x0 + l / 2, y, r: Math.min(w, s) / 2 })).filter((p) => within(F.R, [p.x, p.y]) && !taken.some((t) => Math.hypot(t.p[0] - p.x, t.p[1] - p.y) < t.r + 0.3)); };
  if (q.sh.ground.row && main.length === 1) { inRow(main[0]).forEach((p, j) => out.L.push({ k: main[0].id, i: j, at: F.from([p.x, p.y]), r: p.r })); for (const p of out.L) taken.push({ p: F.to(p.at), r: 0.5 }); for (const k of mix) if (k.under) kind(k, -Infinity, Infinity, taken).forEach((p, j) => out.L.push({ k: k.id, i: j, at: F.from([p.x, p.y]), r: p.r, under: true })); return out; }
  const T = [...taken]; main.forEach((k, i) => { const L = kind(k, i ? cuts[i - 1] : -Infinity, cuts[i], T); for (const p of L) T.push({ p: [p.x, p.y], r: p.r }); L.forEach((p, j) => out.L.push({ k: k.id, i: j, at: F.from([p.x, p.y]), r: p.r, ...(p.over ? { over: true } : {}) })); });
  for (const k of mix) if (k.under) kind(k, -Infinity, Infinity, taken).forEach((p, j) => out.L.push({ k: k.id, i: j, at: F.from([p.x, p.y]), r: p.r, under: true }));
  return out;
}
// n of them, spread evenly over all there would be
const thin = (L, n) => (L.length <= n ? L : Array.from({ length: n }, (_, i) => L[Math.floor(((i + 0.5) * L.length) / n)]));

// ---------- in the drawing ----------
// the plants of all beds as placed pieces, like those put down one by one: [{ f, ...place(f) }], f.bed the bed it belongs to
const kept = new WeakMap(), treesIn = (state) => Object.values(state.furn || {}).filter((f) => f.grown && !f.hide).map((f) => { const p = place(f), pl = plantIn(f); return { id: f.id, at: [p.draw.x + p.draw.w / 2, p.draw.y + p.draw.h / 2], r: Math.min(BALL, (pl?.w ? pl.w * FT : Math.max(p.draw.w, p.draw.h)) / 2) }; });
export function plantingOf(state) {
  const land = landOf(state); if (!land || !land.pieces.some((q) => q.sh.ground.mix?.length)) return null; const T = treesIn(state), sig = `${levelOfGround(state)}|${T.map((t) => [t.at, t.r].flat().map((x) => x.toFixed(2)).join()).join(';')}`, had = kept.get(land); if (had?.sig === sig) return had;
  const beds = new Map(), L = []; for (const q of land.pieces) { const mix = q.sh.ground.mix; if (!mix?.length) continue; const r = fillBed(state, q, T.filter((t) => within(q.rings, t.at))), by = new Map(mix.map((k) => [k.id, k])); beds.set(q.id, { ...r, mix }); for (const p of r.L) { const k = by.get(p.k), w = Math.max(2, Math.round((k.w || 1) * 12)), f = { id: `${q.id}~${p.k}~${p.i}`, bed: q.id, kind: p.k, n: p.i, type: 'block', sym: 'shrub', w, d: w, h: 0, name: nameOf(k), grown: true, tall: Math.max(1, Math.round((k.h || 1) * 12)), plant: k.plant, x: p.at[0] - w / CELL_IN / 2, y: p.at[1] - w / CELL_IN / 2, rot: (p.i * 7 + 3) % 4, stand: (land.form ? land.form.at(p.at) : levelOfGround(state)) + (q.is === 'bed' ? 1.5 : 0) }; L.push({ f, ...place(f) }); } }
  const r = { sig, beds, L }; kept.set(land, r); return r;
}
// as it is written in a sentence (English lavender, red maple), and at the start of one
const said = (k) => { const p = plantIn({ plant: k.plant }); return p?.common || p?.name || 'plant'; }, nameOf = (k) => { const n = said(k); return n[0].toUpperCase() + n.slice(1); };
export { nameOf as nameOfKind, said as saidOfKind };
export const bedPieces = (state) => plantingOf(state)?.L || [];

// ---------- putting kinds in and out ----------
const fresh = (mix) => { for (let i = 0; ; i++) { const id = String.fromCharCode(97 + (i % 26)) + (i > 25 ? Math.floor(i / 26) : ''); if (!mix.some((k) => k.id === id)) return id; } };
// where the rows start: so that what is left over at the ends, and before and behind, is the same on both sides
const begin = (F, w) => { const B = boxOf(F.R.flat()), l = B[2] - B[0], d = B[3] - B[1], x = l > w ? (l - Math.floor(l / w + 1e-6) * w) / 2 : 0, y = d > w ? (d - w - Math.floor((d - w) / (ROW * w) + 1e-6) * ROW * w) / 2 : 0; return [B[0] + x, B[1] + y]; };
// the shares made again, and the point the rows are laid from said once
function shared(state, id, mix) { const land = landOf(state), q = land?.by.get(id); if (!q) return null; const g = q.sh.ground, F0 = laidOut(state, q), grid = g.grid || back(q.sh, F0.from(begin(F0, grownWide(mix[0])))), F = laidOut(state, { ...q, sh: { ...q.sh, ground: { ...g, grid } } }), main = mix.filter((k) => !k.under), cut = shares(F, Math.max(1, main.length)); let i = 0; const next = { ...g, grid, mix: mix.map(({ end, go, ...k }) => (k.under ? k : i < main.length - 1 ? { ...k, end: r2(cut[i++] * CELL_IN) } : k)) };
  const go = fillBed(state, { ...q, sh: { ...q.sh, ground: next } }, treesIn(state).filter((t) => within(q.rings, t.at)), true).go; return { ...next, mix: next.mix.map((k) => (go[k.id] ? { ...k, go: go[k.id] } : k)) }; }
const put = (id, ground, label) => ground && { t: 'setShape', id, set: { ground }, label };
// a plant dropped into a bed: a new kind with an equal share, where along the bed it was dropped; the same plant again changes nothing but its size
export function joinOp(state, id, piece, at = null) {
  const q = landOf(state)?.by.get(id); if (!q) return null; const mix = q.sh.ground.mix || [], k = { plant: piece.plant, h: r2(piece.tall / 12), w: r2(piece.w / 12) }, same = mix.findIndex((m) => m.plant.split('|')[0] === piece.plant.split('|')[0]), what = said(k); if (same >= 0) return mix[same].h === k.h && mix[same].w === k.w ? null : put(id, { ...q.sh.ground, mix: mix.map((m, i) => (i === same ? { ...m, ...k } : m)) }, `${nameOf(k)} another size`);
  let i = mix.length; if (at && mix.length) { const F = laidOut(state, q), t = F.t(...F.to(at)) * CELL_IN, main = mix.filter((m) => !m.under); i = main.findIndex((m) => t < (m.end ?? Infinity)); if (i < 0) i = main.length; const lo = i ? main[i - 1].end : F.start * CELL_IN, B = boxOf(F.R.flat()), hi = main[i]?.end ?? B[2] * CELL_IN; if (t > (lo + hi) / 2) i++; } const add = { id: fresh(mix), ...k }; return put(id, shared(state, id, [...mix.slice(0, i), add, ...mix.slice(i)]), `Planted ${what}`);
}
export const leaveOp = (state, id, kid) => { const g = state.shapes[id].ground, k = g.mix.find((m) => m.id === kid), mix = g.mix.filter((m) => m.id !== kid); return put(id, mix.length ? shared(state, id, mix) : (({ mix: _, grid, ...rest }) => rest)(g), `Took out ${said(k)}`); };
export const kindSet = (state, id, kid, set, label) => { const g = state.shapes[id].ground, mix = g.mix.map((m) => { if (m.id !== kid) return m; const o = { ...m, ...set }; for (const k of Object.keys(o)) if (o[k] == null || o[k] === false) delete o[k]; return o; }); return put(id, 'under' in set ? shared(state, id, mix) : { ...g, mix }, label); };

// what joins a bed when it is dropped there: everything smaller than a tree. A tree stands by itself, wherever it is put
const TREES = new Set('round oval spread vase column pyramid weep umbrella open spire pine flame cedar multi featherpalm fanpalm clumppalm treefern cycad banana yucca'.split(' '));
export const isTree = (piece) => TREES.has(String(piece.plant || '').split('|')[2]);
export const bedAtPoint = (state, piece, at) => (!piece?.plant || isTree(piece) ? null : landOf(state)?.pieces.find((q) => q.is === 'bed' && within(q.rings, at)) || null);
// a row: a bed one plant wide from a to b (cells), a plant at either end and as many between as grow without touching; of trees a strip 6 ft wide
export function rowOp(state, piece, a, b, id, z = 1) {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]), k = { id: 'a', plant: piece.plant, h: r2(piece.tall / 12), w: r2(piece.w / 12) }, w = grownWide(k); if (l < 0.5) return null;
  const u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], h = (isTree(piece) ? 6 * FT : w) / 2 + 0.01, c = (s, t) => [r2((a[0] + u[0] * s - u[1] * t) * CELL_IN), r2((a[1] + u[1] * s + u[0] * t) * CELL_IN)];
  return { t: 'addShape', id, label: `Planted a row of ${said(k)}`, shape: { make: 'extrude', as: 'floor', h: -27, profile: { pts: [c(-h, -h), c(l + h, -h), c(l + h, h), c(-h, h)].map((p) => ({ p })) }, ground: { is: 'bed', z, row: true, mix: [k] } } };
}
