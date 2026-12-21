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
import { RULES } from './rules.js';
import { intersect, ringArea } from './walls.js';
import { liftPlan } from './lifts.js';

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
export function stairPlan(st, rise, slab = RULES.slabDepth.value) {
  if (st.shape === 'lift') return liftPlan(st);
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
export const overlapArea = (all, poly, rings = near(all, poly)) => (rings.length ? intersect(rings, [poly]).reduce((a, r) => a + Math.abs(ringArea(r)), 0) : 0);
// how far a polygon reaches into a set of rings (cells): the narrow side of the widest piece they share, so a sliver along an edge counts as its thickness
export const overlapDepth = (all, poly, rings = near(all, poly)) => (rings.length ? intersect(rings, [poly]).reduce((a, r) => { const b = boxR(r); return Math.abs(ringArea(r)) > 1e-9 ? Math.max(a, Math.min(b[2] - b[0], b[3] - b[1])) : a; }, 0) : 0);

// a short description for the inspector and the label: "16 risers of 7½ in, 15 treads of 11 in"
export function stairSummary(pl) {
  const f = (x) => (Math.round(x * 8) / 8).toString().replace(/\.125$/, '⅛').replace(/\.25$/, '¼').replace(/\.375$/, '⅜').replace(/\.5$/, '½').replace(/\.625$/, '⅝').replace(/\.75$/, '¾').replace(/\.875$/, '⅞');
  return `${pl.n} risers of ${f(pl.R)} in, ${pl.steps.length} treads of ${f(pl.T)} in`;
}

// point inside a polygon
export function inPoly([x, y], r) { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; }
