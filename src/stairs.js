// Stairs (v0.10, 2026-12-17). A stair belongs to the level it starts on (its compartment) and climbs to the level above.
// It is stored as where its foot is and which way it climbs; everything else is derived from the code and the
// floor-to-floor height, so changing a level's height re-plans its stairs and nothing can drift apart:
//
//   { id, x, y, a, width, tread, shape, side }
//   x, y    the middle of the first riser (plan cells)        a      the direction of travel up (radians, plan)
//   width   inches (36 min)    tread   inches (10 min)        shape  'straight' | 'L' | 'U'    side  +1 turns right, -1 left
//   turns   a U stair only: how many times it goes round (1 unless said). A tall storey needs more, so that no flight
//           rises further than the code allows: 2 turns = 4 flights and 3 landings on the same footprint, plus the near landing
//
// Risers: as few as the code allows, all equal: n = ceil(rise / 7¾ in), riser = rise / n. Treads: n - 1 (the top
// riser lands on the floor above). L and U split the risers into two flights with a square landing between.
// The opening in the slab above is the stair's whole outline (the stairwell), so the headroom over every tread is the
// full height of the level above it.
import { common } from './overlap.js';
import { RULES } from './rules.js';
import { intersect, ringArea, union } from './walls.js';
import { liftPlan } from './lifts.js';
import { runPoint, halfAt, widthsOf, lineRun, outsideOf, layoutOf, nearest } from './stairline.js';
import { flowOf, onArc } from './stairflow.js';
import { KINDS } from './stairkinds.js';
export { runPoint, nearest };
export { pointAt, halfAt, wayAt, lineFrom, stretched } from './stairline.js';
import { escPlan } from './escalator.js';

const CELL = 6;
export const SHAPES = [['straight', 'Straight'], ['L', 'L, quarter landing'], ['U', 'U, half landing']];
// the range the knobs turn a stair or lift through, inches
export const SIZES = { width: [24, 144], tread: [8, 18], depth: [36, 120], door: [24, 72] };
// a typed width or tread is refused only where no stair can be built (rules.js stairSize); a narrow or steep one that
// breaks the code is kept, and the code advice says so
const TYPED = { width: RULES.stairSize.width, tread: RULES.stairSize.tread, riser: RULES.stairSize.riser };
export const sizeOk = (k, v) => !TYPED[k] || (Number.isFinite(v) && v >= TYPED[k][0] && v <= TYPED[k][1]);
export const sizeSay = (k) => `A stair ${k} has to be between ${TYPED[k][0]} and ${TYPED[k][1]} in`;
export const stairDefaults = () => ({ width: RULES.stairWidth.value, tread: RULES.stairTreadDefault.value, shape: 'straight', side: 1 });

// turns a U stair needs so that no flight rises too far
export const turnsFor = (rise, maxR = RULES.stairRiser.value) => { const n = Math.max(2, Math.ceil(rise / maxR - 1e-9)), R = rise / n; let k = 1; while (k < 12 && (n - (2 * k - 1) * Math.floor(n / (2 * k))) * R > RULES.stairFlight.value + 1e-9) k++; return k; };

// slab: how thick the floor above is (in)
export function stairPlan(st, rise, slab = RULES.slabDepth.value, opts = {}) {
  if (st.shape === 'lift') return liftPlan(st);
  if (st.shape === 'escalator') return escPlan(st, rise, slab);
  if (st.shape === 'runs') return runsPlan(st, rise, opts, slab);
  const maxR = st.riser || RULES.stairRiser.value, n = Math.max(2, Math.ceil(rise / maxR - 1e-9)), R = rise / n;
  const T = st.tread / CELL, Wd = st.width / CELL, hw = Wd / 2, s = st.side < 0 ? -1 : 1;
  const u = [Math.cos(st.a), Math.sin(st.a)], v = [-u[1], u[0]];
  const P = (a, b) => [st.x + u[0] * a + v[0] * b, st.y + u[1] * a + v[1] * b];
  const rect = (a0, a1, b0, b1) => [P(a0, b0), P(a1, b0), P(a1, b1), P(a0, b1)];
  const steps = [], landings = [];
  let outline, arrive, path, flights, shape = st.shape, wells = null, near = null, clear = null;
  if (shape !== 'L' && shape !== 'U' || n < 4) shape = 'straight';
  const turns = shape === 'U' ? Math.max(1, Math.min(12, Math.round(st.turns || 1), Math.floor(n / 4))) : 1;
  if (turns > 1) {
    // every flight but the first has the same risers, so the flights stack and the landings line up, turn over turn
    const m = 2 * turns, r = Math.floor(n / m), r1 = n - (m - 1) * r, F = (r1 - 1) * T, N = F - (r - 1) * T;
    const runs = [[-s * hw, s * hw], [s * hw, s * 3 * hw]], both = [-s * hw, s * 3 * hw]; path = [P(0, 0)]; flights = [];
    for (let f = 0, done = 0; f < m; f++) {
      const k = f ? r : r1, out = f % 2 === 0, from = out ? (f ? N : 0) : F, d = out ? 1 : -1, [b0, b1] = runs[f % 2], turn = (f >> 1) + 1;
      for (let j = 1; j < k; j++) steps.push({ poly: rect(from + d * (j - 1) * T, from + d * j * T, b0, b1), top: (done + j) * R, i: done + j, turn });
      done += k; flights.push(k);
      if (f < m - 1) landings.push({ poly: out ? rect(F, F + Wd, ...both) : rect(N - Wd, N, ...both), top: done * R, turn, near: !out });
      if (out) path.push(P(F + hw, 0), P(F + hw, s * Wd)); else if (f < m - 1) path.push(P(N - hw, s * Wd), P(N - hw, 0));
    }
    path.push(P(N, s * Wd));
    near = rect(N - Wd, N, ...both);
    outline = [P(0, -s * hw), P(F + Wd, -s * hw), P(F + Wd, s * 3 * hw), P(N, s * 3 * hw), P(N, s * hw), P(0, s * hw)];
    arrive = { a: P(N, s * hw), b: P(N, s * 3 * hw), dir: [-u[0], -u[1]], mid: P(N, s * Wd) };
    // the floor above opens only where a person on the stair would not have headroom under it: the rest stays floor
    const low = (x) => rise - slab - x.top < RULES.stairHead.value, part = [...steps, ...landings];
    wells = part.filter(low).map((x) => x.poly); clear = Math.min(...part.filter((x) => !low(x)).map((x) => rise - slab - x.top), 2 * r * R - 10);
  } else if (shape === 'straight') {
    for (let i = 1; i < n; i++) steps.push({ poly: rect((i - 1) * T, i * T, -hw, hw), top: i * R, i });
    const L = (n - 1) * T;
    outline = rect(0, L, -hw, hw);
    arrive = { a: P(L, -hw), b: P(L, hw), dir: u, mid: P(L, 0) };
    path = [P(0, 0), P(L, 0)];
    flights = [n];
  } else {
    const r1 = Math.ceil(n / 2), r2 = n - r1, L1 = (r1 - 1) * T, L2 = (r2 - 1) * T;
    for (let i = 1; i < r1; i++) steps.push({ poly: rect((i - 1) * T, i * T, -hw, hw), top: i * R, i });
    if (shape === 'L') {
      landings.push({ poly: rect(L1, L1 + Wd, -hw, hw), top: r1 * R });
      for (let j = 1; j < r2; j++) steps.push({ poly: rect(L1, L1 + Wd, s * (hw + (j - 1) * T), s * (hw + j * T)), top: (r1 + j) * R, i: r1 + j });
      const bE = s * (hw + L2);
      outline = [P(0, -s * hw), P(L1 + Wd, -s * hw), P(L1 + Wd, bE), P(L1, bE), P(L1, s * hw), P(0, s * hw)];
      arrive = { a: P(L1, bE), b: P(L1 + Wd, bE), dir: [v[0] * s, v[1] * s], mid: P(L1 + hw, bE) };
      path = [P(0, 0), P(L1 + hw, 0), P(L1 + hw, bE)];
    } else {
      landings.push({ poly: rect(L1, L1 + Wd, -s * hw, s * 3 * hw), top: r1 * R });
      for (let j = 1; j < r2; j++) steps.push({ poly: rect(L1 - (j - 1) * T, L1 - j * T, s * hw, s * 3 * hw), top: (r1 + j) * R, i: r1 + j });
      const aE = L1 - L2;
      outline = [P(0, -s * hw), P(L1 + Wd, -s * hw), P(L1 + Wd, s * 3 * hw), P(aE, s * 3 * hw), P(aE, s * hw), P(0, s * hw)];
      arrive = { a: P(aE, s * hw), b: P(aE, s * 3 * hw), dir: [-u[0], -u[1]], mid: P(aE, s * Wd) };
      path = [P(0, 0), P(L1 + hw, 0), P(L1 + hw, s * Wd), P(aE, s * Wd)];
    }
    flights = [r1, r2];
  }
  for (const r of [outline, ...(wells || [])]) if (ringArea(r) < 0) r.reverse();
  const D = RULES.stairLanding.value / CELL, d = arrive.dir;
  const foot = rect(-D, 0, -hw, hw);
  const top = [arrive.a, arrive.b, [arrive.b[0] + d[0] * D, arrive.b[1] + d[1] * D], [arrive.a[0] + d[0] * D, arrive.a[1] + d[1] * D]];
  return { id: st.id, n, R, T: st.tread, width: st.width, shape, rise, steps, landings, outline, arrive, path, foot, top, flights, u, v, turns, near, clear, wells: wells || [outline],
    run: (steps.length + 0) * st.tread, flightRise: Math.max(...flights) * R };
}

// how much of a set of rings a polygon covers (sq cells): walls over the stair, the landings, the opening
const boxR = (r) => { let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity; for (const [x, y] of r) { if (x < a) a = x; if (y < b) b = y; if (x > c) c = x; if (y > d) d = y; } return [a, b, c, d]; };
const near = (rings, poly) => { const p = boxR(poly); return rings.filter((r) => { const q = boxR(r); return q[0] < p[2] && p[0] < q[2] && q[1] < p[3] && p[1] < q[3]; }); };
export const overlapArea = (all, poly, rings = near(all, poly)) => (rings.length ? common(rings, poly).reduce((a, r) => a + Math.abs(ringArea(r)), 0) : 0);
// how far a polygon reaches into a set of rings (cells): the narrow side of the widest piece they share, so a sliver along an edge counts as its thickness
export const overlapDepth = (all, poly, rings = near(all, poly)) => (rings.length ? common(rings, poly).reduce((a, r) => { const b = boxR(r); return Math.abs(ringArea(r)) > 1e-9 ? Math.max(a, Math.min(b[2] - b[0], b[3] - b[1])) : a; }, 0) : 0);

// a short description for the inspector and the label: "16 risers of 7½ in, 15 treads of 11 in"
export function stairSummary(pl) {
  const f = (x) => (Math.round(x * 8) / 8).toString().replace(/\.125$/, '⅛').replace(/\.25$/, '¼').replace(/\.375$/, '⅜').replace(/\.5$/, '½').replace(/\.625$/, '⅝').replace(/\.75$/, '¾').replace(/\.875$/, '⅞');
  return `${pl.n} risers of ${f(pl.R)} in, ${pl.steps.length} treads of ${f(pl.T)} in`;
}

// point inside a polygon
export function inPoly([x, y], r) { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; }

// ---------- a stair drawn run by run (v0.11, 2026-12-21) ----------
// No template: the person draws each run (flight) from where its first riser stands to where its last tread ends, the way
// a straight run is drawn in other tools, and a landing forms between one run and the next. Stored in the stair's own frame
// (its foot x, y and the way the first run climbs, a), so moving, turning and mirroring the stair carry every run with it:
//
//   { shape: 'runs', x, y, a, width, tread, riser?, runs: [{ a, b, d, n }], mat, rail: { l, r, h, mat } }
//   runs[k]  a, b: where its first riser's middle is (cells, along and across the first run; b > 0 is to the right going up)
//            d: the way it climbs (radians, from the first run's way)    n: how many risers it has
//            c: how much it bends (1 / radius of its walking line, in 1/cells; > 0 turns right going up; absent: straight)
//   body     'solid' (a sculpted body with a smooth underside), 'beam' (treads floating on one beam under the walking line),
//            or 'blocks' (each tread a block, how stairs looked before)
//   rail.kind 'posts' (a top rail on posts), 'glass' (glass panels under a handrail), 'solid' (a solid guard from the
//            underside up), 'slats' (upright slats from the underside up, with a cap)
// A run that carries straight on from the end of the one before, one tread further on, makes no landing: the treads go on.
//   mat      what the flights and landings are made of: 'concrete' | 'wood' | 'steel'
//   rail     a railing on the left (l) and right (r) going up, h inches above the nosings, of mat 'steel' | 'wood'
//
// The level's height decides how many risers there are in all (as few as the riser limit allows, all equal). The runs keep

// The most risers climbed with no landing to rest on: runs that carry on into the next (a join step, no landing) are one flight.
function unbroken(counts, steps) {
  const joined = new Set(steps.filter((x) => x.join).map((x) => x.run)); let best = 0, cur = 0;
  counts.forEach((n, k) => { cur += n; if (!joined.has(k)) { best = Math.max(best, cur); cur = 0; } }); return Math.max(best, cur);
}

// the counts they were drawn with, and the last run takes what is left over, so a taller level makes the last run longer and
// nothing drifts apart. A landing is the smallest shape that joins the end of one run to the start of the next: where the
// way turns it also reaches a stair's width past the end, so an L or a U landing is square to the runs.
export const MATS = { concrete: 'Concrete', wood: 'Wood', steel: 'Steel', stone: 'Stone' }, RAIL_MATS = { steel: 'Steel', wood: 'Wood' };
export const BODIES = { solid: 'Solid', beam: 'On a beam', blocks: 'Blocks' }, RAIL_KINDS = { posts: 'Posts', bars: 'Bars', glass: 'Glass', solid: 'Solid side', slats: 'Slats' };
export const runsDefaults = () => ({ mat: 'concrete', body: 'solid', rail: { l: true, r: true, h: 36, mat: 'steel', kind: 'posts' } });
// how many risers each run gets: the drawn counts, the last one taking the rest (at least 2 per run)
export function fitRuns(counts, N) {
  const c = counts.map((n) => Math.max(2, Math.round(n) || 2)); if (!c.length) return [N];
  while (c.length > 1 && 2 * c.length > N) c.pop();
  let rest = N - c.slice(0, -1).reduce((a, b) => a + b, 0);
  for (let k = c.length - 2; rest < 2 && k >= 0; k--) { const give = Math.min(c[k] - 2, 2 - rest); c[k] -= give; rest += give; }
  c[c.length - 1] = rest; return c;
}
const hull = (pts) => {
  const P = pts.map((p) => [+p[0].toFixed(9), +p[1].toFixed(9)]).sort((a, b) => a[0] - b[0] || a[1] - b[1]), cr = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), lo = [], hi = [];
  for (const p of P) { while (lo.length > 1 && cr(lo[lo.length - 2], lo[lo.length - 1], p) <= 1e-12) lo.pop(); lo.push(p); }
  for (const p of [...P].reverse()) { while (hi.length > 1 && cr(hi[hi.length - 2], hi[hi.length - 1], p) <= 1e-12) hi.pop(); hi.push(p); }
  return [...lo.slice(0, -1), ...hi.slice(0, -1)];
};
// has it anything of STAIRS.md section 1: a line of its own, widths that change, or a way it is made? Without, it is planned as it always was
export const made = (st) => !!st.build || (st.runs || []).some((r) => r.line || r.wide || r.flow);
// how wide a straight run is that is as wide all along, both sides of its line alike (in), or null
export const evenWide = (st, k) => { const r = st.runs[k], W = r.wide, h = st.width / 2; if (r.c || r.flow || (r.line && r.line.pts.some((p) => Math.abs(p[1]) > 1e-4))) return null; if (!W?.length) return st.width; const w = W[0].l ?? h; return W.every((q) => Math.abs((q.l ?? h) - w) < 1e-6 && Math.abs((q.r ?? h) - w) < 1e-6) ? 2 * w : null; };
// the frame of each run, in plan cells: start s, way w, right-hand side v, length L, risers n, height of its floor h0
export function runFrames(st, counts, R) {
  const U = [Math.cos(st.a), Math.sin(st.a)], V = [-U[1], U[0]], T = st.tread / CELL; let done = 0;
  return st.runs.slice(0, counts.length).map((r, k) => {
    const s = [st.x + U[0] * r.a + V[0] * r.b, st.y + U[1] * r.a + V[1] * r.b], c = Math.cos(r.d || 0), sn = Math.sin(r.d || 0), w = [U[0] * c + V[0] * sn, U[1] * c + V[1] * sn], v = [-w[1], w[0]];
    const n = counts[k]; let f = { k, s, w, v, n, c: r.c || 0, L: (n - 1) * T, h0: done * R, i0: done }; done += n;
    // its half widths, when they can change; and on a line of its own a run keeps the line, and its treads share it out
    if (made(st)) { f.T = T; f.half = widthsOf(r.wide, st.width / CELL / 2); if (r.line?.pts?.length > 1) { f = lineRun(f, r); f.T = f.L / (n - 1); return f; } } Object.assign(f, runEnd(s, w, f.c, f.L)); return f;
  });
}
const rot = (u, a) => [u[0] * Math.cos(a) - u[1] * Math.sin(a), u[0] * Math.sin(a) + u[1] * Math.cos(a)];      // a point of a run (runPoint) and its pole: stairline.js
// where a run (start s, way w, bend c, length L) ends, and its way there
export function runEnd(s, w, c, L) { const v = [-w[1], w[0]], f = { s, w, v, c }, we = rot(w, (c || 0) * L); return { e: runPoint(f, L), we, ve: [-we[1], we[0]] }; }
// a stair's runs with run k bent to c (1 / radius; 0 straight), its risers kept: the runs after it move and turn with its end
export function bendRun(st, f, k, c) {
  const U = [Math.cos(st.a), Math.sin(st.a)], V = [-U[1], U[0]], e0 = f.line ? f : runEnd(f.s, f.w, f.c, f.L), e1 = runEnd(f.s, f.w, c, f.L), dA = Math.atan2(e1.we[1], e1.we[0]) - Math.atan2(e0.we[1], e0.we[0]);
  return st.runs.map((r, j) => {
    if (j === k) { const o = { ...r }; if (Math.abs(c) > 1e-9) o.c = +c.toFixed(9); else delete o.c; if (f.line) { delete o.line; o.d = +(Math.atan2(f.w[1], f.w[0]) - st.a).toFixed(9); } return o; }      // one with a line of its own gives it up, and sets off as it did
    if (j < k) return { ...r };
    const s0 = [st.x + U[0] * r.a + V[0] * r.b, st.y + U[1] * r.a + V[1] * r.b], rel = [s0[0] - e0.e[0], s0[1] - e0.e[1]], cs = Math.cos(dA), sn = Math.sin(dA), s1 = [e1.e[0] + rel[0] * cs - rel[1] * sn, e1.e[1] + rel[0] * sn + rel[1] * cs], dd = [s1[0] - st.x, s1[1] - st.y];
    return { ...r, a: +(dd[0] * U[0] + dd[1] * U[1]).toFixed(6), b: +(dd[0] * V[0] + dd[1] * V[1]).toFixed(6), d: +((r.d || 0) + dA).toFixed(9) };
  });
}
// how far along a run's walking line the point nearest p is (cells; a bent run measured round its arc)
export function alongRun(f, p) {
  if (f.line) return nearest({ frames: [f] }, p).t;
  if (Math.abs(f.c || 0) < 1e-9) return (p[0] - f.s[0]) * f.w[0] + (p[1] - f.s[1]) * f.w[1];
  const r = 1 / f.c, O = [f.s[0] + f.v[0] * r, f.s[1] + f.v[1] * r], a0 = Math.atan2(f.s[1] - O[1], f.s[0] - O[0]), a1 = Math.atan2(p[1] - O[1], p[0] - O[0]);
  let d = (a1 - a0) * Math.sign(f.c); d = ((d % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI); if (d > 1.875 * Math.PI) d -= 2 * Math.PI; return d * Math.abs(r);
}
// the bend that leaves s along w and reaches e (a tangent arc, so a run carried on from the one before needs no landing)
export function tangentArc(s, w, e) {
  const d = [e[0] - s[0], e[1] - s[1]], dl = Math.hypot(...d); if (dl < 1e-9) return null;
  const al = Math.atan2(w[0] * d[1] - w[1] * d[0], w[0] * d[0] + w[1] * d[1]); if (Math.abs(al) < 1e-4) return { w, c: 0, L: dl };
  if (Math.abs(al) > Math.PI * 0.97) return null; return { w, c: 2 * Math.sin(al) / dl, L: dl * al / Math.sin(al) };
}
// the bend that takes a run from s to e through the side point m (a three-point arc): its way at s, bend and length
export function arcRun(s, e, m) {
  const ch = [e[0] - s[0], e[1] - s[1]], cl = Math.hypot(...ch); if (cl < 1e-9) return null; const u = [ch[0] / cl, ch[1] / cl], vv = [-u[1], u[0]];
  const h = (m[0] - s[0]) * vv[0] + (m[1] - s[1]) * vv[1]; if (Math.abs(h) < 1e-3 * cl) return { w: u, c: 0, L: cl };
  const th = 4 * Math.atan(2 * h / cl), r = cl / (2 * Math.sin(Math.abs(th) / 2)), w = rot(u, th / 2);
  return { w, c: -Math.sign(th) / r, L: r * Math.abs(th) };
}
// how shallow the landing after run k may be (in): one that turns takes the width of what lies across it. Round a square corner that is the next flight, else the one that arrives
export function landingLeast(st, pl, k) {
  const l = pl.landings.find((x) => x.run === k), f = pl.frames[k], g = pl.frames[k + 1]; if (!l?.turn) return 0; const square = g && Math.abs(f.we[0] * g.w[0] + f.we[1] * g.w[1]) < 1e-6, h = square ? g.half : f.half, e = square ? 0 : 1;
  return h ? (h.l(e) + h.r(e)) * CELL : st.width;
}
// the runs of a stair whose landing after run k is to be so many inches deep. Where the way turns or goes on, what follows moves with it; between two flights side by side the landing alone grows, and they stay where they are
export function landingRuns(st, pl, k, inches) {
  const f = pl.frames[k], g = pl.frames[k + 1], l = pl.landings.find((x) => x.run === k), w = f.we, back = w[0] * g.w[0] + w[1] * g.w[1] < -0.999, plain = ({ deep, ...r }) => r;
  if (back && made(st)) return st.runs.map((r, j) => (j === k ? { ...plain(r), deep: +inches.toFixed(4) } : { ...r }));
  if (l.flow) { const q = onArc(f.e, w, l.flow.th / l.flow.L, inches / CELL); return movedRuns(st, k + 1, g.s, g.w, q.p, q.d); }      // it bends on as much as it did
  const hs = g.half ? halfAt(g, 0) : [st.width / CELL / 2, st.width / CELL / 2], W = hs[0] + hs[1], P = [[-hs[0], 0], [hs[1], 0], ...(l.turn ? [[-hs[0], W], [hs[1], W]] : [])].map(([y, b]) => [g.s[0] + g.v[0] * y - g.w[0] * b, g.s[1] + g.v[1] * y - g.w[1] * b]), far = Math.max(...P.map((p) => (p[0] - f.e[0]) * w[0] + (p[1] - f.e[1]) * w[1]));      // how far the next run reaches over it
  const dd = inches / CELL - far, a = (st.runs[k].d || 0) + (st.runs[k].c || 0) * f.L; return st.runs.map((r, j) => (j > k ? { ...r, a: +(r.a + Math.cos(a) * dd).toFixed(6), b: +(r.b + Math.sin(a) * dd).toFixed(6) } : { ...r }));
}
function runsPlan(st, rise, opts = {}, slab = RULES.slabDepth.value) {
  const maxR = st.riser || RULES.stairRiser.value, N = Math.max(2, Math.ceil(rise / maxR - 1e-9)), R = rise / N, T = st.tread / CELL, hw = st.width / CELL / 2, Wd = 2 * hw;
  const drawn = (st.runs || []).map((r) => r.n), counts = opts.draft ? drawn.map((n) => Math.max(2, n)) : fitRuns(drawn, N), F = runFrames(st, counts, R);
  const at = (f, x, y) => runPoint(f, x, y), own = made(st), half = (f, x) => (own ? halfAt(f, x) : [hw, hw]);
  const rect = (f, a0, a1) => { const [l0, r0] = half(f, a0), [l1, r1] = half(f, a1); return [at(f, a0, -l0), at(f, a1, -l1), at(f, a1, r1), at(f, a0, r0)]; };
  // the same with its long sides as curved as they are
  const strip = (f, a0, a1) => { const m = f.line || f.c || f.half?.same === false ? 6 : 1, S = Array.from({ length: m + 1 }, (_, i) => a0 + (a1 - a0) * i / m); return [...S.map((x) => at(f, x, -half(f, x)[0])), ...S.reverse().map((x) => at(f, x, half(f, x)[1]))]; };
  const steps = [], landings = [], path = [], line = [];   // line: the walking line with the height of the nosing line at each point
  for (const f of F) {
    // a bent run's treads are wedges, its walking line a polyline of short pieces (8 to a tread) so railings follow the curve
    const T1 = f.T ?? T; for (let j = 1; j < f.n; j++) steps.push({ poly: rect(f, (j - 1) * T1, j * T1), top: f.h0 + j * R, i: f.i0 + j, run: f.k, t0: (j - 1) * T1, t1: j * T1, ...(own ? { ring: strip(f, (j - 1) * T1, j * T1) } : {}) });
    const sub = f.c || f.line ? Math.max(1, (f.n - 1) * 8) : 1; for (let q = 0; q <= sub; q++) { const t = f.L * q / sub; line.push({ p: at(f, t, 0), z: f.h0 + R + (f.L ? (f.n - 1) * R * q / sub : 0), run: f.k, f, t }); }
    const g = F[f.k + 1]; if (!g) continue;
    const fw = f.we, fv = f.ve, top = f.h0 + f.n * R, dot = fw[0] * g.w[0] + fw[1] * g.w[1], hE = half(f, f.L), hS = half(g, 0), E = [at(f, f.L, -hE[0]), at(f, f.L, hE[1])], S = [at(g, 0, -hS[0]), at(g, 0, hS[1])], WE = own ? hE[0] + hE[1] : Wd, WS = own ? hS[0] + hS[1] : Wd;
    // carrying on: the next run starts one tread on, the same way, so the treads simply go on with no landing between
    const on = [f.e[0] + fw[0] * T, f.e[1] + fw[1] * T];
    if (dot > 0.9999 && Math.hypot(g.s[0] - on[0], g.s[1] - on[1]) < 0.02) {
      const fe = { s: f.e, w: fw, v: fv, c: 0, ...(own ? { L: T, half: { l: (u) => hE[0] + (hS[0] - hE[0]) * u, r: (u) => hE[1] + (hS[1] - hE[1]) * u } } : {}) }; steps.push({ poly: rect(fe, 0, T), top, i: f.i0 + f.n, run: f.k, join: true }); continue;
    }
    // a landing that goes on with the line (stairflow.js)
    const flow = own && st.runs[f.k].flow ? flowOf(f.e, fw, hE, g.s, g.w, hS, ...[[f, f.L - 1e-3, f.L], [g, 0, 1e-3]].map(([q, a, b]) => [0, 1].map((x) => (q.half.same || q.L < 1 ? 0 : (halfAt(q, b)[x] - halfAt(q, a)[x]) / 1e-3)))) : null;
    if (flow) { const poly = [...flow.l, ...[...flow.r].reverse()].map((p) => [...p]); if (ringArea(poly) < 0) poly.reverse(); landings.push({ poly, top, run: f.k, depth: flow.L * CELL, turn: false, flow, grip: [...g.s] }); for (const p of flow.pts.slice(1, -1)) line.push({ p, z: top, run: f.k, land: true }); continue; }
    const turn = dot < 0.999, pts = [...E, ...S, ...(turn ? [...E.map((p) => [p[0] + fw[0] * WE, p[1] + fw[1] * WE]), ...S.map((p) => [p[0] - g.w[0] * WS, p[1] - g.w[1] * WS])] : [])];
    // round a square corner into a flight of another width the landing is as deep as that flight is wide, and as wide as the one that arrives: no more, or it would stand out past one of the two
    if (own && turn && Math.abs(dot) < 1e-6 && Math.abs(WE - WS) > 1e-6 && evenWide(st, f.k) && evenWide(st, g.k)) { const far = Math.max(...S.map((p) => (p[0] - f.e[0]) * fw[0] + (p[1] - f.e[1]) * fw[1])), out = Math.max(...E.map((p) => (g.s[0] - p[0]) * g.w[0] + (g.s[1] - p[1]) * g.w[1])); if (far > 1e-6 && out > 1e-6) pts.splice(4, 4, ...E.map((p) => [p[0] + fw[0] * far, p[1] + fw[1] * far]), ...S.map((p) => [p[0] - g.w[0] * out, p[1] - g.w[1] * out])); }
    let poly = hull(pts); if (ringArea(poly) < 0) poly.reverse();
    // two flights side by side, the second one back the other way and not starting level with the end of the first: each lane reaches to its own flight
    if (own && dot < -0.999) { const along = (p) => (p[0] - f.e[0]) * fw[0] + (p[1] - f.e[1]) * fw[1], over = (p) => (p[0] - f.e[0]) * fv[0] + (p[1] - f.e[1]) * fv[1], z = over(S[0]) + over(S[1]) > over(E[0]) + over(E[1]) ? 1 : 0, mine = Math.max(...pts.map(along)), far = Math.max(mine, (st.runs[f.k].deep || 0) / CELL), to = (p) => [p[0] + fw[0] * (far - along(p)), p[1] + fw[1] * (far - along(p))], gap = (over(S[z]) - over(E[z])) * (z ? 1 : -1);
      if ((Math.abs(along(S[0]) - along(E[0])) > 1e-3 || far > mine + 1e-3 || (Math.abs(WE - WS) > 1e-6 && evenWide(st, f.k) && evenWide(st, g.k))) && gap > -1e-6 && far > along(S[0]) + 1e-3) { poly = [E[z], E[1 - z], to(E[1 - z]), to(S[1 - z]), S[1 - z], ...(gap > 1e-6 ? [S[z]] : [])].map((p) => [...p]); if (ringArea(poly) < 0) poly.reverse(); } }
    const depth = Math.max(...poly.map((p) => (p[0] - f.e[0]) * fw[0] + (p[1] - f.e[1]) * fw[1]));
    // the middle of its far edge (the side the incoming run heads for): dragging it makes the landing deeper
    const acr = poly.map((p) => (p[0] - f.e[0]) * fv[0] + (p[1] - f.e[1]) * fv[1]), mc = (Math.min(...acr) + Math.max(...acr)) / 2;
    landings.push({ poly, top, run: f.k, depth: depth * CELL, turn, grip: [f.e[0] + fw[0] * depth + fv[0] * mc, f.e[1] + fw[1] * depth + fv[1] * mc] });
    // the walking line crosses the landing through its middle: straight on, round one corner, or round two
    if (turn) {
      const cr = fw[0] * g.w[1] - fw[1] * g.w[0];
      if (Math.abs(cr) > 1e-6 && dot > -0.999) { const t = ((g.s[0] - f.e[0]) * g.w[1] - (g.s[1] - f.e[1]) * g.w[0]) / cr; line.push({ p: [f.e[0] + fw[0] * t, f.e[1] + fw[1] * t], z: top, run: f.k, land: true }); }
      else { const far = Math.max(0, depth - hw), pg = (g.s[0] - f.e[0]) * fw[0] + (g.s[1] - f.e[1]) * fw[1], t = (far - pg) / -(g.w[0] * fw[0] + g.w[1] * fw[1]); line.push({ p: [f.e[0] + fw[0] * far, f.e[1] + fw[1] * far], z: top, run: f.k, land: true }, { p: [g.s[0] - g.w[0] * t, g.s[1] - g.w[1] * t], z: top, run: f.k, land: true }); }
    }
  }
  for (const q of line) if (!path.length || Math.hypot(q.p[0] - path[path.length - 1][0], q.p[1] - path[path.length - 1][1]) > 1e-6) path.push(q.p);
  const last = F[F.length - 1], first = F[0];
  const even = own && st.runs.some((r) => r.wide) && st.runs.every((r, k) => evenWide(st, k));      // straight flights, each as wide all along: whole rectangles, joined as they lie along the first of them. At an odd angle edges that lie on each other are a hair apart, and the join now and then lost a piece
  const parts = [...(even ? [...F.filter((f) => f.L > 1e-9).map((f) => rect(f, 0, f.L)), ...steps.filter((x) => x.join).map((x) => x.ring || x.poly)] : steps.map((x) => x.ring || x.poly)), ...landings.map((x) => x.poly), rect(last, Math.max(0, last.L - (last.T ?? T)), last.L)].map((r) => (ringArea(r) < 0 ? [...r].reverse() : r));
  const spin = (r, k) => r.map(([x, y]) => [x * first.w[0] + k * y * first.w[1], y * first.w[0] - k * x * first.w[1]]);
  const u = (even ? union(parts.map((r) => spin(r, 1))).map((r) => spin(r, -1)) : union(parts)).filter((r) => Math.abs(ringArea(r)) > 1e-6), outer = u.filter((r) => ringArea(r) > 0).sort((a, b) => ringArea(b) - ringArea(a));
  const outline = outer[0] || rect(first, 0, Math.max(T, first.L)), pieces = outer.length;
  const hL = half(last, last.L), hF = half(first, 0), arrive = { a: at(last, last.L, -hL[0]), b: at(last, last.L, hL[1]), dir: last.we, mid: last.e };
  const D = RULES.stairLanding.value / CELL, d = arrive.dir;
  const foot = own ? [[-D, -hF[0]], [0, -hF[0]], [0, hF[1]], [-D, hF[1]]].map(([a, b]) => [first.s[0] + first.w[0] * a + first.v[0] * b, first.s[1] + first.w[1] * a + first.v[1] * b]) : [at(first, -D, -hw), at(first, 0, -hw), at(first, 0, hw), at(first, -D, hw)];
  const topPad = [arrive.a, arrive.b, [arrive.b[0] + d[0] * D, arrive.b[1] + d[1] * D], [arrive.a[0] + d[0] * D, arrive.a[1] + d[1] * D]];
  const rail = { ...runsDefaults().rail, kind: 'posts', ...(st.rail || {}) }, rails = [], kR = R / st.tread, H = R + 6 * Math.sqrt(1 + kR * kR);
  // a solid or slatted guard stands at the very edge, from the underside up; a handrail or glass sits 2 in in from it
  const inset = (rail.kind === 'solid' || rail.kind === 'slats' ? 2 : 2) / CELL;
  for (const [side, on, k] of [['l', rail.l, -1], ['r', rail.r, 1]]) if (on) { const pts = offsetLine(line, k * (hw - inset), own && st.runs.some((r) => r.wide) && st.runs.every((r, j) => evenWide(st, j)) ? (q) => k * (evenWide(st, q.run) / CELL / 2 - inset) : null); if (pts.length > 1) rails.push({ side, pts, h: rail.h, kind: rail.kind, low: H }); }
  const pl = { id: st.id, n: N, R, T: st.tread, width: st.width, shape: 'runs', rise, steps, landings, outline, arrive, path, foot, top: topPad, flights: counts, u: first.w, v: first.v, turns: 1, near: null, clear: null, wells: [outline],
    walk: line.reduce((a, q) => { const l = a[a.length - 1]; if (l && Math.hypot(q.p[0] - l[0], q.p[1] - l[1]) < 1e-6) l[2] = Math.max(l[2], q.z); else a.push([q.p[0], q.p[1], q.z]); return a; }, []),
    run: steps.length * st.tread, flightRise: unbroken(counts, steps) * R, frames: F, rails, mat: st.mat || 'concrete', railMat: rail.mat, railKind: rail.kind, body: st.body || 'blocks', soffit: H, pieces, short: !opts.draft && drawn.reduce((a, b) => a + b, 0) !== N, draft: !!opts.draft };
  return own ? finished(pl, st, slab) : pl;
}
// what a stair with a line, widths or a make of its own adds to its plan: each run's own tread, why it can't be built (say), and, when it is made of real
// parts (build), its whole outside: the opening it needs in the floor above, and an arrival past the end it leaves in that opening
function finished(pl, st, slab) {
  const lines = pl.frames.filter((f) => f.line); if (lines.length) { pl.T = lines[0].T * CELL; pl.run = pl.steps.reduce((a, x) => a + (pl.frames[x.run].T ?? pl.T / CELL) * CELL, 0); const k = pl.R / pl.T; pl.soffit = pl.R + 6 * Math.sqrt(1 + k * k); for (const r of pl.rails) r.low = pl.soffit; }
  pl.slab = slab; pl.at0 = { x: st.x, y: st.y, u: [Math.cos(st.a), Math.sin(st.a)], v: [-Math.sin(st.a), Math.cos(st.a)] }; if (st.build) { pl.build = st.build; pl.rails = []; }
  const lay = layoutOf(pl); pl.say = lay.say || null; if (!st.build) return pl; for (const l of lay.lands) if (l.l.cut) l.l.poly = l.l.cut;
  const big = (R) => R.filter((r) => ringArea(r) > 0).sort((a, b) => ringArea(b) - ringArea(a)), all = outsideOf(pl), o = big(all); if (o.length) { pl.outline = o[0]; pl.wells = o; pl.pieces = o.length; }
  const z = lay.flights[lay.flights.length - 1], t = z.L + z.e, a = z.edge[0](t), b = z.edge[1](t), d = z.way(t), D = RULES.stairLanding.value / CELL; pl.arrive = { a, b, dir: d, mid: z.at(t) }; pl.top = [a, b, [b[0] + d[0] * D, b[1] + d[1] * D], [a[0] + d[0] * D, a[1] + d[1] * D]];
  // a stair that goes all the way round comes up over its own foot. There the floor stays wherever a person below has the headroom under it: it is what one steps off on. (It opens as far before the first step without as a nosing stands out)
  // over: the same, asked for: the floor above goes on over the first steps, so there can be a room over them
  if (o.length && (st.over || onto(pl, o))) {
    const low = [...pl.steps, ...pl.landings].filter((x) => pl.rise - slab - x.top < RULES.stairHead.value).sort((p, q) => p.top - q.top)[0], fl = low && lay.flights.find((f) => (low.i ? low.i > f.i0 && low.i <= f.i0 + f.n : f.land === low)), t = fl && Math.max(0, (low.i ? fl.ts[low.i - fl.i0 - 1] : fl.L) - ((st.build.finish?.nose ?? 1) + 0.25) / CELL);
    if (fl && (fl.k || t)) { const w = big(outsideOf(pl, 0, { run: fl.k, t })); if (w.length && onto(pl, w, [0.05, 0.15, 0.3]) < 0.3) { pl.wells = w; pl.from = { run: fl.k, t }; } }
    if (onto(pl, pl.wells, [0.05, 0.15, 0.3]) >= 0.3) pl.noFloor = true;      // staircheck.js says it
  }
  return pl;
}
const inRing = (p, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > p[1]) !== (r[j][1] > p[1]) && p[0] < (r[j][0] - r[i][0]) * (p[1] - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
// how much of the floor past the head is opening, so that there is nothing to step off on (0 to 1)
const onto = (pl, W, far = [0.1, 0.5, 1]) => { const { a, b, dir: d } = pl.arrive, D = RULES.stairLanding.value / CELL, X = far.flatMap((k) => [0.2, 0.5, 0.8].map((u) => [a[0] + (b[0] - a[0]) * u + d[0] * D * k, a[1] + (b[1] - a[1]) * u + d[1] * D * k])); return X.filter((p) => W.some((r) => inRing(p, r))).length / X.length; };
// ---------- the four looks ----------
// each is only a set of the values anybody can change afterwards (stairkinds.js); As before is none
export const LOOKS = Object.entries(KINDS).map(([k, q]) => [k, q.t, q.build]);
// why a stair cannot be built, in plain words, or null
export const sayBuild = (st, rise, slab) => (st.shape === 'runs' && made(st) ? stairPlan(st, rise, slab).say || null : null);
// the values of a look for this very stair. Where the whole of it does not fit: thinner walls, then none on the inside of its turn (a tight spiral), then rails on posts
export function buildDefaults(look, st, rise, slab) {
  const B = structuredClone(KINDS[look]?.build ?? null); if (!B || !st || !rise) return B; const fits = (b) => !sayBuild({ ...st, build: b }, rise, slab), but = (f) => { const b = structuredClone(B); f(b); return b; };
  const F = runFrames(st, fitRuns(st.runs.map((r) => r.n), stairPlan({ ...st, build: null }, rise, slab).n), 1), turn = F.reduce((a, f) => { const w = Math.atan2(f.w[0] * f.we[1] - f.w[1] * f.we[0], f.w[0] * f.we[0] + f.w[1] * f.we[1]); return a + (f.c ? f.c * f.L : w); }, 0), inn = turn > 0 ? 'r' : 'l', out = inn === 'r' ? 'l' : 'r', tight = F.some((f) => f.c && 1 / Math.abs(f.c) - st.width / CELL / 2 < 2);
  const thin = (b) => { for (const x of ['l', 'r']) if (b.side[x]) { b.side[x].thick = Math.min(b.side[x].thick, 5); if (b.side[x].thickEnd) b.side[x].thickEnd = Math.min(b.side[x].thickEnd, 6); } }, one = (b) => { b.side[inn] = null; }, posts = (b) => { b.side = { l: null, r: null }; b.rail = { l: null, r: null, [out]: structuredClone(KINDS.slab.build.rail.l) }; };
  const tries = [...(tight ? [] : [B, but(thin)]), but(one), but((b) => { thin(b); one(b); }), but(posts)]; if (!B.side.l && !B.side.r) tries.unshift(...(tight ? [but((b) => { b.rail[inn] = null; })] : [B])); return tries.find(fits) || B;
}
// the runs from the j-th on, moved as one piece from where p and the way w are to q and the way z
export function movedRuns(st, j0, p, w, q, z) {
  const U = [Math.cos(st.a), Math.sin(st.a)], V = [-U[1], U[0]], a = Math.atan2(w[0] * z[1] - w[1] * z[0], w[0] * z[0] + w[1] * z[1]), C = Math.cos(a), D = Math.sin(a);
  return st.runs.map((r, j) => { if (j < j0) return { ...r }; const s = [st.x + U[0] * r.a + V[0] * r.b - p[0], st.y + U[1] * r.a + V[1] * r.b - p[1]], d = [q[0] + s[0] * C - s[1] * D - st.x, q[1] + s[0] * D + s[1] * C - st.y]; return { ...r, a: +(d[0] * U[0] + d[1] * U[1]).toFixed(6), b: +(d[0] * V[0] + d[1] * V[1]).toFixed(6), d: +((r.d || 0) + a).toFixed(9) }; });
}
// The opening in the floor above follows the stair's whole outside, and joins the ones that are there already (a round one, a free one).
// clear: so many inches more along the sides
export function wellOf(pl, openings = [], clear = 0) { const W = pl.build ? (clear ? outsideOf(pl, clear, pl.from) : pl.wells) : pl.wells || [pl.outline]; return union([...W, ...openings].map((r) => (ringArea(r) < 0 ? [...r].reverse() : r))).filter((r) => ringArea(r) > 1e-6); }
// the walking line moved sideways by o cells (o > 0 to the right going up), corners mitred; each point keeps its height
// by: how far for each piece of the line, where the flights of a stair are not all as wide
function offsetLine(line, o, by = null) {
  const P = [];
  for (const q of line) { const l = P[P.length - 1]; if (l && Math.hypot(q.p[0] - l.p[0], q.p[1] - l.p[1]) < 1e-6) { l.z = Math.max(l.z, q.z); continue; } P.push({ ...q }); }
  const out = [], dir = (a, b) => { const x = b.p[0] - a.p[0], y = b.p[1] - a.p[1], n = Math.hypot(x, y) || 1; return [x / n, y / n]; };
  for (let i = 0; i < P.length; i++) {
    const a = i > 0 ? dir(P[i - 1], P[i]) : null, b = i < P.length - 1 ? dir(P[i], P[i + 1]) : null, na = a && [-a[1], a[0]], nb = b && [-b[1], b[0]];
    let m; if (!a) m = nb; else if (!b) m = na; else { const s = [na[0] + nb[0], na[1] + nb[1]], c = (s[0] * na[0] + s[1] * na[1]); m = Math.abs(c) < 1e-6 ? na : [s[0] / c, s[1] / c]; }
    if (by) { const oa = by(P[i]), ob = by(P[Math.min(i + 1, P.length - 1)]), x = a && b ? na[0] * nb[1] - na[1] * nb[0] : 0; m = Math.abs(x) > 1e-6 ? [(oa * nb[1] - ob * na[1]) / x / o, (ob * na[0] - oa * nb[0]) / x / o] : (na || nb).map((v) => (v * (a ? oa : ob)) / o); }
    const p = P[i].f?.c ? runPoint(P[i].f, P[i].t, o) : [P[i].p[0] + m[0] * o, P[i].p[1] + m[1] * o], l = out[out.length - 1];   // on a bent run: square off its own arc
    if (l && Math.hypot(p[0] - l[0], p[1] - l[1]) < 1e-6) { l[2] = Math.max(l[2], P[i].z); continue; } out.push([p[0], p[1], P[i].z]);
  }
  // where the inside of a turn is tighter than the offset, a piece would run backwards: drop the point before it
  for (let i = 1, again = true; again;) { again = false; for (i = 1; i < out.length; i++) { const a = out[i - 1], b = out[i], j = Math.min(i, P.length - 1), c = P[j - 1] && P[j] ? [P[j].p[0] - P[j - 1].p[0], P[j].p[1] - P[j - 1].p[1]] : null; if (c && out.length === P.length && !(P[j - 1].f?.c && P[j].f?.c) && (b[0] - a[0]) * c[0] + (b[1] - a[1]) * c[1] < -1e-9) { b[2] = Math.max(a[2], b[2]); out.splice(i - 1, 1); P.splice(i - 1, 1); again = true; break; } } }
  return out;
}
// a railing as closed boxes for the 3D view and IFC: a top rail along its line, and posts at its corners and at most 4 ft
// apart. Each box is { v, t }: points in plan cells with z in inches above the stair's floor, and its triangles
// A railing of another kind: 'glass' panels (part 'glass') between 3 in above the nosings and the handrail; a 'solid' guard
// (part 'panel', what the stair is made of) or upright 'slats' (part 'slat', every 4 in) from the stair's underside (r.low
// below the nosings, never below its floor) to the top, under a cap. Every piece is a closed solid.
export function railMesh(r, size = 1.5) {
  const e = size / 2 / CELL, ez = size / 2, out = [], kind = r.kind || 'posts';
  const box = (ring, z0, z1, part = 'rail') => { const v = [...ring.map((p) => [p[0], p[1], Math.max(0, p[2] + z0)]), ...ring.map((p) => [p[0], p[1], p[2] + z1])]; out.push(solidOf({ v, t: [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], ...[0, 1, 2, 3].flatMap((i) => { const n = (i + 1) % 4; return [[i, n, n + 4], [i, n + 4, i + 4]]; })], part })); };
  const along = (th, z0, z1, part, low = false) => { for (let i = 1; i < r.pts.length; i++) {   // a thin wall along the railing, th inches thick
    const A = r.pts[i - 1], B = r.pts[i], d = [B[0] - A[0], B[1] - A[1]], n = Math.hypot(...d); if (n < 1e-9) continue; const s = [-d[1] / n * th / 2 / CELL, d[0] / n * th / 2 / CELL];
    const ring = [[A[0] - s[0], A[1] - s[1], A[2]], [B[0] - s[0], B[1] - s[1], B[2]], [B[0] + s[0], B[1] + s[1], B[2]], [A[0] + s[0], A[1] + s[1], A[2]]];
    if (low) { const v = [...ring.map((p) => [p[0], p[1], Math.max(0, p[2] - r.low)]), ...ring.map((p) => [p[0], p[1], p[2] + z1])]; out.push(solidOf({ v, t: BOX_T, part })); } else box(ring, z0, z1, part);
  } };
  if (kind === 'glass') { along(0.5, 3, r.h - 2, 'glass'); along(2, r.h - 1, r.h + 1, 'rail'); return out; }
  if (kind === 'solid') { along(3, 0, r.h - 1, 'panel', true); along(3.5, r.h - 1, r.h + 1, 'rail'); return out; }   // a cap rail along its top, of the railing's material
  if (kind === 'slats' || kind === 'bars') {      // bars: thin ones from a lower rail to the handrail, closer than 4 in
    const bars = kind === 'bars'; along(bars ? 2 : 2.5, r.h - 0.75, r.h + 0.75, 'rail'); if (bars) along(1, 3, 4, 'rail'); const se = (bars ? 0.3125 : 0.75) / CELL;
    let acc = 0; for (let i = 1; i < r.pts.length; i++) { const A = r.pts[i - 1], B = r.pts[i], L = Math.hypot(B[0] - A[0], B[1] - A[1]) * CELL; let t = acc === 0 && i === 1 ? 0 : 4 - acc;
      for (; t <= L + 1e-9; t += 4) { const k = L ? t / L : 0, x = A[0] + (B[0] - A[0]) * k, y = A[1] + (B[1] - A[1]) * k, z = A[2] + (B[2] - A[2]) * k; const v = [[x - se, y - se], [x + se, y - se], [x + se, y + se], [x - se, y + se]]; out.push(solidOf({ v: [...v.map((p) => [...p, bars ? z + 3.5 : Math.max(0, z - r.low)]), ...v.map((p) => [...p, z + r.h - 0.75])], t: BOX_T, part: 'slat' })); }
      acc = (acc + L) % 4; }
    if (!bars) return out;
  }
  if (kind !== 'bars') for (let i = 1; i < r.pts.length; i++) {   // the top rail, a square bar following the slope
    const A = r.pts[i - 1], B = r.pts[i], d = [B[0] - A[0], B[1] - A[1]], n = Math.hypot(...d); if (n < 1e-9) continue; const s = [-d[1] / n * e, d[0] / n * e];
    box([[A[0] - s[0], A[1] - s[1], A[2]], [B[0] - s[0], B[1] - s[1], B[2]], [B[0] + s[0], B[1] + s[1], B[2]], [A[0] + s[0], A[1] + s[1], A[2]]], r.h - ez, r.h + ez);
  }
  const posts = []; for (let i = 0; i < r.pts.length; i++) { const a = r.pts[i], b = r.pts[i + 1]; posts.push(a); if (!b) break; const L = Math.hypot(b[0] - a[0], b[1] - a[1]) * CELL, k = Math.ceil(L / 48 - 1e-9); for (let j = 1; j < k; j++) posts.push([a[0] + (b[0] - a[0]) * j / k, a[1] + (b[1] - a[1]) * j / k, a[2] + (b[2] - a[2]) * j / k]); }
  for (const [x, y, z] of posts) box([[x - e, y - e, z], [x + e, y - e, z], [x + e, y + e, z], [x - e, y + e, z]], 0, r.h - ez);
  return out;
}
export const BOX_T = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], ...[0, 1, 2, 3].flatMap((i) => { const n = (i + 1) % 4; return [[i, n, n + 4], [i, n + 4, i + 4]]; })];
// a closed piece turned so its faces look out (its signed volume, in plan cells and inches, comes out positive)
export function solidOf(q) {
  let vol = 0; for (const [a, b, c] of q.t) { const A = q.v[a], B = q.v[b], C = q.v[c]; vol += A[0] * (B[1] * C[2] - B[2] * C[1]) - A[1] * (B[0] * C[2] - B[2] * C[0]) + A[2] * (B[0] * C[1] - B[1] * C[0]); }
  if (vol < 0) q.t = q.t.map(([a, b, c]) => [a, c, b]); return q;
}
// a convex ring pushed up from a bottom (one height, or one per corner) to a top: a closed piece
function prism(ring, bot, top) {
  const m = ring.length, B = (i) => (Array.isArray(bot) ? bot[i] : bot), v = [...ring.map((p, i) => [p[0], p[1], Math.min(B(i), top - 0.5)]), ...ring.map((p) => [p[0], p[1], top])], t = [];
  for (let i = 1; i < m - 1; i++) t.push([0, i + 1, i], [m, m + i, m + i + 1]);
  for (let i = 0; i < m; i++) { const n = (i + 1) % m; t.push([i, n, n + m], [i, n + m, i + m]); }
  return solidOf({ v, t });
}
// what a stair drawn run by run is built of, for the 3D view and IFC: pieces { kind, run, v, t } in plan cells, z inches
// above the stair's floor. 'solid': each tread reaches down to one smooth underside, pl.soffit below the nosing line, so the
// treads together make a sculpted body; landings as thick. 'beam': 2 in treads (3 in landings) floating on one 8 by 10 in
// beam that follows the walking line under them. 'blocks': each tread a 10 in block.
export function stairMesh(pl) {
  const out = [], H = pl.soffit, R = pl.R, body = pl.body || 'blocks';
  for (const x of pl.steps) {
    const bot = body === 'solid' ? [x.top - H, x.top + R - H, x.top + R - H, x.top - H].map((z) => Math.max(0, z)) : body === 'beam' ? x.top - 2 : Math.max(0, x.top - 10);
    out.push({ ...prism(x.poly, bot, x.top), kind: 'tread', run: x.run });
  }
  for (const [i, l] of pl.landings.entries()) out.push({ ...prism(l.poly, Math.max(0, l.top - (body === 'solid' ? H : body === 'beam' ? 3 : 10)), l.top), kind: 'landing', run: l.run, i });
  if (body === 'beam') {
    const W = pl.walk, e = 4 / CELL;
    for (let i = 1; i < W.length; i++) { const A = W[i - 1], B = W[i], d = [B[0] - A[0], B[1] - A[1]], n = Math.hypot(...d); if (n < 1e-9) continue; const s = [-d[1] / n * e, d[0] / n * e];
      const ring = [[A[0] - s[0], A[1] - s[1], A[2]], [B[0] - s[0], B[1] - s[1], B[2]], [B[0] + s[0], B[1] + s[1], B[2]], [A[0] + s[0], A[1] + s[1], A[2]]];
      out.push({ ...solidOf({ v: [...ring.map((p) => [p[0], p[1], Math.max(0, p[2] - R - 12)]), ...ring.map((p) => [p[0], p[1], Math.max(0.5, p[2] - R - 2)])], t: BOX_T }), kind: 'beam' }); }
  }
  return out;
}
// a flight seen from the side: the saw-tooth of its treads and risers over a waist slab, as (along, up) inches from its first riser
export function flightProfile(n, R, T, waist = 6) {
  const p = [[0, 0]]; for (let j = 1; j < n; j++) p.push([(j - 1) * T, j * R], [j * T, j * R]);
  const L = (n - 1) * T, k = R / T, h = waist * Math.sqrt(1 + k * k), zEnd = (n - 1) * R - h, xs = L - zEnd / k;
  p.pop(); p.push([L, (n - 1) * R]);   // the last tread ends at the landing's edge
  if (zEnd <= 0) p.push([L, 0]); else if (xs >= 0) p.push([L, zEnd], [xs, 0]); else p.push([L, zEnd], [0, zEnd - L * k]);
  return p.filter((q, i) => i === 0 || Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) > 1e-9);
}
// an existing stair of fixed shape as runs, so it can be edited run by run (the shape it had stays the same)
export function asRuns(st, rise) {
  if (['runs', 'lift', 'escalator'].includes(st.shape)) return null; const pl = stairPlan(st, rise); if (pl.turns > 1) return null;
  const U = [Math.cos(st.a), Math.sin(st.a)], V = [-U[1], U[0]], loc = (p) => { const d = [p[0] - st.x, p[1] - st.y]; return [d[0] * U[0] + d[1] * U[1], d[0] * V[0] + d[1] * V[1]]; };
  const runs = [{ a: 0, b: 0, d: 0, n: pl.flights[0] }];
  if (pl.flights.length > 1) {
    const s = st.side < 0 ? -1 : 1, hw = st.width / CELL / 2, L1 = (pl.flights[0] - 1) * st.tread / CELL;
    const start = pl.shape === 'L' ? [L1 + hw, s * hw] : [L1, s * 2 * hw], d = pl.shape === 'L' ? s * Math.PI / 2 : Math.PI;
    runs.push({ a: start[0], b: start[1], d, n: pl.flights[1] }); void loc;
  }
  return { shape: 'runs', runs, ...runsDefaults() };
}
