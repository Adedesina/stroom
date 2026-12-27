// stairseat.js: a stair between walls stands from the face of one to the face of the other (2026-12-27). docs/geometry/STAIRS.md, section 5b.
//
// Walls have a thickness, so their faces seldom lie on the 6 inch grid. A stair put down on the grid beside a wall stood a few inches in it, or left a gap. Here the faces that run along a stair are measured and the stair is
// put against them: with a wall on both sides it takes the room between them, with one it keeps its width. The run along the walls comes first; a flight that turns off it then moves the stair along, not across.
// Pure: a stair and its solved walls go in, the `set` of a setStair comes out, or null where nothing is to be done. A stair that bends or opens out is left as it is.
import { RULES } from './rules.js';
import { stairPlan, SIZES, overlapArea } from './stairs.js';

const CELL = 6, dot = (a, b) => a[0] * b[0] + a[1] * b[1], add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k], r6 = (v) => +v.toFixed(6), LOW = 34;      // in: a wall lower than a handrail is nothing to stand a stair against
const same = (a, b) => Math.abs(dot(a, b)) > 1 - 1e-7;

// every flight as it lies in the plan, with the landing it sets off from and the one it runs up to
function flightsOf(st) {
  const U = [Math.cos(st.a), Math.sin(st.a)], V = [-U[1], U[0]], W = st.width / CELL; if (st.shape !== 'runs') return null;
  if (st.runs.some((r) => r.c || r.wide || r.flow || (r.line && r.line.pts.some((p) => Math.abs(p[1]) > 1e-4)))) return null;
  const F = st.runs.map((r) => { const d = r.d || 0, w = add([U[0] * Math.cos(d), U[1] * Math.cos(d)], V, Math.sin(d)), L = r.line ? r.line.pts.at(-1)[0] : (r.n - 1) * st.tread / CELL; return { s: add(add([st.x, st.y], U, r.a), V, r.b), w, v: [-w[1], w[0]], L }; });
  return F.map((f, k) => ({ ...f, from: k && dot(F[k - 1].w, f.w) < 0.999 ? -W : 0, to: f.L + (F[k + 1] && dot(F[k + 1].w, f.w) < 0.999 ? W : 0) }));
}
// the outline of a stair, or null where it cannot be made. It is the same wherever the stair stands, so it is worked out once and slid along: while a stair is drawn the same one is asked for at every move of the pointer
const OUT = new Map();
function outlineOf(st, rise, slab) {
  const key = JSON.stringify([rise, slab, { ...st, id: 0, x: 0, y: 0 }]); let R = OUT.get(key); if (R === undefined) { const pl = stairPlan({ ...st, x: 0, y: 0 }, rise, slab); R = pl.say ? null : pl.outline; if (OUT.size >= 60) OUT.delete(OUT.keys().next().value); OUT.set(key, R); }
  return R && R.map((p) => [p[0] + st.x, p[1] + st.y]);
}
// what a stair with sides or strings of its own takes up beyond its steps, left and right (cells)
function beyond(st, rise, slab) {
  if (!st.build) return [0, 0]; const h = st.width / CELL / 2, R = outlineOf({ ...st, a: 0, x: 0, y: 0, runs: [{ a: 0, b: 0, d: 0, n: 8 }] }, rise, slab); if (!R) return null;
  const Y = R.filter((p) => p[0] > -0.01).map((p) => p[1]); return [Math.max(0, -Math.min(...Y) - h), Math.max(0, Math.max(...Y) - h)];
}
// the nearest face on each side of a strip that runs along f, from lo to hi across it: { l, r } as places across, or none
function facesBy(state, geo, f, lo, hi, reach) {
  let l = null, r = null; const need = Math.min(4, (f.to - f.from) / 3);
  for (const [id, g] of geo.walls) {
    const w = state.walls?.[id]; if (g.P.length !== 2 || (w?.height != null && w.height < LOW)) continue; const [a, b] = g.P, e = [b[0] - a[0], b[1] - a[1]], n = Math.hypot(...e); if (n < 1e-6 || !same([e[0] / n, e[1] / n], f.w)) continue;
    const at = [a, b].map((p) => dot(add(p, f.s, -1), f.w)), long = Math.min(Math.max(...at), f.to) - Math.max(Math.min(...at), f.from); if (long < need) continue;
    const y = dot(add(a, f.s, -1), f.v), t = g.t / 2;
    if (y < (lo + hi) / 2) { if (Math.abs(y + t - lo) <= reach && (!l || y + t > l.y)) l = { y: y + t, id }; } else if (Math.abs(y - t - hi) <= reach && (!r || y - t < r.y)) r = { y: y - t, id };
  }
  return { l, r };
}
// the runs of a stair that gets another width: every landing that turns grows by it, and what follows goes along
function wider(st, F, d) {
  let go = [0, 0]; const U = [Math.cos(st.a), Math.sin(st.a)], V = [-U[1], U[0]];
  return st.runs.map((r, k) => { if (k) { const p = F[k - 1], f = F[k], c = dot(p.w, f.w), z = Math.sign(p.w[0] * f.w[1] - p.w[1] * f.w[0]); if (Math.abs(c) < 1e-6) go = add(add(go, p.w, d / 2), p.v, z * d / 2); else if (c < -0.999) go = add(go, p.v, Math.sign(dot(add(f.s, p.s, -1), p.v)) * d); } return k ? { ...r, a: r6(r.a + dot(go, U)), b: r6(r.b + dot(go, V)) } : { ...r }; });
}
// the walls a stair is to keep out of: all but those that go across under it, far from any edge of it that runs their way
function besides(state, geo, O, reach) {
  const out = []; if (!O) return out; for (const [id, g] of geo.walls) {
    if (state.walls?.[id]?.height != null && state.walls[id].height < LOW) continue; const P = g.P, a = P[0], b = P[P.length - 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, d = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], n = [-d[1], d[0]], y = dot(a, n);
    const by = O.some((p, i) => { const q = O[(i + 1) % O.length], m = Math.hypot(q[0] - p[0], q[1] - p[1]); return m > 0.5 && same([(q[0] - p[0]) / m, (q[1] - p[1]) / m], d) && Math.abs(dot(p, n) - y) <= reach + g.t / 2 && Math.min(Math.max(dot(p, d), dot(q, d)), Math.max(dot(a, d), dot(b, d))) > Math.max(Math.min(dot(p, d), dot(q, d)), Math.min(dot(a, d), dot(b, d))); });
    if (by || overlapArea(g.rings, O) < 0.02) out.push(...g.rings); } return out;
}
// { set, sides: how many walls it stands against, width } or null. slide: it keeps its width. reach: how far a wall may be off (in)
export function wallSeat(state, geo, st0, rise, slab, { slide = false, reach = RULES.stairSeat.value } = {}) {
  if (!geo?.walls?.size || !st0 || st0.lock || st0.hide) return null; let st = st0;
  if (st.shape === 'straight') st = { ...st, shape: 'runs', runs: [{ a: 0, b: 0, d: 0, n: Math.max(2, Math.ceil(rise / (st.riser || RULES.stairRiser.value) - 1e-9)) }] };
  let F = flightsOf(st); if (!F) return null; const G = beyond(st, rise, slab); if (!G) return null; const R = reach / CELL + 1e-6, first = F.reduce((a, f) => (f.L > a.L ? f : a)), across = F.every((f) => same(f.w, first.w) || Math.abs(dot(f.w, first.w)) < 1e-6); if (!across) return null;
  const strip = (ax) => {      // the flights along ax as one strip, seen from the longest of them: from lo to hi across, and how many lie side by side
    const L = F.filter((f) => same(f.w, ax)); if (!L.length) return null; const z = L.reduce((a, f) => (f.L > a.L ? f : a)), h = st.width / CELL / 2, E = L.map((f) => { const y = dot(add(f.s, z.s, -1), z.v), sg = Math.sign(dot(f.w, z.w)); return { y, lo: y - h - (sg > 0 ? G[0] : G[1]), hi: y + h + (sg > 0 ? G[1] : G[0]) }; }), A = L.flatMap((f) => { const o = dot(add(f.s, z.s, -1), z.w), sg = Math.sign(dot(f.w, z.w)); return [o + sg * f.from, o + sg * f.to]; });
    return { z: { ...z, from: Math.min(...A), to: Math.max(...A) }, lo: Math.min(...E.map((e) => e.lo)), hi: Math.max(...E.map((e) => e.hi)), n: new Set(E.map((e) => Math.round(e.y * 4))).size };
  };
  // two flights side by side: the landing they turn on has an end, and a wall may stand there
  const endOf = () => { const f = F.find((x) => x.to > x.L); if (!f) return null; const s = strip(f.w), sg = Math.sign(dot(f.w, s.z.w)), w = [f.w[1], -f.w[0]], A = [s.lo, s.hi].map((y) => dot(add(add(s.z.s, s.z.v, y), f.s, -1), w)); return sg ? { z: { s: f.s, w, v: f.w, L: 0, from: Math.min(...A), to: Math.max(...A) }, lo: -1e9, hi: f.to + Math.max(...G) } : null; };
  // every way to stand it there is tried, and the one kept that leaves least of it in the walls beside it; of two as good the one that touches more of them, then the one that moves it less
  const W = besides(state, geo, outlineOf(st, rise, slab), R), sum = () => { const O = outlineOf(st, rise, slab); return O ? overlapArea(W, O) : Infinity; }, keep = () => [st, F], back = (k) => { [st, F] = k; };
  const move = (z, d) => { st = { ...st, x: r6(st.x + z.v[0] * d), y: r6(st.y + z.v[1] * d) }; F = flightsOf(st); }, zero = keep(), done = [];
  const turnedTo = [-first.w[1], first.w[0]], stripOn = (ax) => strip(ax) || (ax === turnedTo ? endOf() : null);
  // the ways to stand it on one axis: against either wall, or between both with the room there is
  const waysOn = (ax, more, fit) => { const s = stripOn(ax); if (!s) return []; const q = facesBy(state, geo, s.z, s.lo, s.hi, R + more), out = []; if (q.l) out.push([1, () => move(s.z, q.l.y - s.lo)]); if (q.r) out.push([1, () => move(s.z, q.r.y - s.hi)]);
    if (fit && q.l && q.r && s.n && !slide) { const w = (q.r.y - q.l.y - (s.hi - s.lo)) / s.n, width = r6(st.width + w * CELL); if (width >= SIZES.width[0] && width <= SIZES.width[1]) out.push([2, () => { if (Math.abs(w) > 1e-5) { st = { ...st, runs: wider(st, F, w), width }; F = flightsOf(st); } const t = stripOn(ax), y0 = dot(add(t.z.s, s.z.s, -1), s.z.v); move(s.z, q.l.y - t.lo - y0); }]); } return out; };
  done.push([0, sum(), zero]);
  for (const [a, b] of [[first.w, turnedTo], [turnedTo, first.w]]) for (const [n, go] of (back(zero), waysOn(a, 0, true))) {
    back(zero); go(); const one = keep(); done.push([n, sum(), one]); for (const [m, on] of waysOn(b, Math.abs(st.width - st0.width) / CELL, false)) { back(one); on(); done.push([n + m, sum(), keep()]); }
  }
  const far = ([, , [x]]) => Math.hypot(x.x - st0.x, x.y - st0.y) + Math.abs(x.width - st0.width) / CELL, best = done.reduce((a, b) => (b[1] < a[1] - 0.01 || (b[1] < a[1] + 0.01 && (b[0] > a[0] || (b[0] === a[0] && far(b) < far(a) - 1e-9))) ? b : a)), on = best[0]; back(best[2]);
  if (!on) return null; const off = Math.hypot(st.x - st0.x, st.y - st0.y), dw = Math.abs(st.width - st0.width); if (off * CELL < 0.01 && dw < 0.01) return null;
  return { set: { x: st.x, y: st.y, ...(dw > 1e-6 ? { width: st.width, ...(st0.shape === 'runs' ? { runs: st.runs } : {}) } : {}) }, sides: on, off: off * CELL, dw: st.width - st0.width };
}
// how much of a stair stands in walls, walls that end under it not counted (square cells)
const inside = (state, geo, pl) => overlapArea([...geo.walls].filter(([id]) => !state.walls?.[id]?.under).flatMap(([, g]) => g.rings), pl.outline);
// what the card of a stair offers when a wall runs along it, but not at its side: { t, op } or null. Only if it stands better there
export function seatOffer(state, geo, st, pl, rise, slab) {
  if (!pl || pl.lift || pl.esc || pl.say || !geo) return null; const q = wallSeat(state, geo, st, rise, slab, { reach: 2 * RULES.stairSeat.value }); if (!q || (q.off < 0.06 && Math.abs(q.dw) < 0.06)) return null;
  const to = stairPlan({ ...st, ...q.set }, rise, slab), all = { ...state, walls: Object.fromEntries(Object.entries(state.walls || {}).map(([k, w]) => [k, { ...w, under: false }])) }; if (to.say || inside(all, geo, to) > inside(all, geo, pl) + 0.02) return null;
  const t = q.sides > 1 ? 'Fit it between the walls' : 'Stand it against the wall'; return { t, op: { t: 'setStair', id: st.id, set: q.set, label: q.sides > 1 ? 'Fitted a stair between its walls' : 'Stood a stair against its wall' } };
}
