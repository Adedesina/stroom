// staircheck.js: what a staircase has to be so that a body can climb it, measured on the stair as it is drawn (docs/geometry/STAIRS.md): every tread where it is narrowest, the
// stair where it is narrowest, the handrails and the open sides, the going from step to step, and the floor one steps off on. The code's numbers are advice (rules.js); what cannot
// be built or walked at all is kind 'geometry'. analyze.js asks, and says it.
import { RULES } from './rules.js';
import { CELL, halfAt, bendAt, runPoint, layoutOf, noseLine, betweenPosts } from './stairline.js';
import { overlapArea } from './stairs.js';

const nice = (x) => `${Math.floor(x * 10 + 1e-6) / 10}`, SIDE = { l: 'left', r: 'right' }, DROP = 30;      // in: an edge higher than this over the floor needs a guard
export const PASS = 68;      // in: under this nobody of 5 ft 8 in gets through (as in stairclash.js)
const mids = (f) => Array.from({ length: Math.max(0, f.n - 1) }, (_, j) => (f.n > 1 ? (j + 0.5) * f.L / (f.n - 1) : 0));

// every step and landing as a place in the plan with the heights it is solid between
export function bodies(pl) {
  const lay = pl.build && !pl.say ? layoutOf(pl) : null, out = [];
  for (const x of pl.steps) { const f = lay?.flights.find((q) => x.i > q.i0 && x.i <= q.i0 + q.n), t = f && f.ts[x.i - f.i0 - 1]; out.push({ poly: x.poly, hi: x.top, lo: f ? Math.min(f.under(t), f.under(Math.min(t + f.T, f.L + f.e - 1e-3))) : pl.soffit && pl.body !== 'blocks' ? Math.max(0, x.top - pl.soffit) : 0 }); }
  for (const l of pl.landings) { const q = lay?.lands.find((z) => z.l === l); out.push({ poly: l.poly, hi: l.top, lo: q ? q.level : pl.soffit && pl.body !== 'blocks' ? Math.max(0, l.top - pl.soffit) : 0 }); }
  return out;
}
// does a wall of this height stand in the stair, or does it end under it?
export const under = (pl, rings, height) => !overlapArea(rings, pl.outline) || !bodies(pl).some((b) => b.lo < height - 1e-6 && overlapArea(rings, b.poly) > 0.02);
// two stairs over the same place: null, they are clear of each other; else the least height between them (less than 0: they run into each other)
export function between(a, b) { let h = null; const A = bodies(a), B = bodies(b); for (const p of A) for (const q of B) if (overlapArea([p.poly], q.poly) > 0.02) { const g = Math.max(p.lo - q.hi, q.lo - p.hi); if (h == null || g < h) h = g; } return h; }

// one run round a pole is a spiral stair, and the code has numbers of its own for it
export const isSpiral = (pl) => pl.frames?.length === 1 && !pl.say && !!pl.frames[0].half && !!layoutOf(pl).poles.length;
// risers higher than this are spoken of
export const riserMost = (pl) => (isSpiral(pl) ? RULES.stairSpiral.riser : RULES.stairRiserAll.value);
// walled(p): does something stand along this edge of the stair (a wall, a guard, a shape)?
export function stairSense(pl, walled = () => false) {
  const out = [], F = pl.frames; if (!F || pl.say) return out; const say = (key, rule, level, msg, at, kind) => out.push({ key, rule, level, msg, at, ...(kind ? { kind } : {}) }), place = (f, t, y = 0) => runPoint(f, t, y), first = place(F[0], 0);
  const lay = F.every((f) => f.half) ? layoutOf(pl) : null, hw = pl.width / 2 / CELL, half = (f, t) => halfAt(f.half ? f : { ...f, half: { l: () => hw, r: () => hw } }, t);
  const spiral = isSpiral(pl), least = spiral ? RULES.stairSpiral.width : RULES.stairWidth.value, deep = spiral ? RULES.stairSpiral.all : RULES.stairWinderWalk.value, of = spiral ? 'stairSpiral' : null;
  // ----- treads and width, where they are narrowest -----
  let thin = null, slim = null;
  for (const f of F) {
    const T = f.n > 1 ? f.L / (f.n - 1) : pl.T / CELL, turned = f.c || f.line; let narrow = null, walk = null;
    if (f.n > 1 && (!slim || T < slim.T - 1e-6)) slim = { T, f };
    for (const t of mids(f)) { const [l, r] = half(f, t), w = l + r, k = bendAt(f, t); if (!thin || w < thin.w - 1e-6) thin = { w, at: place(f, t) }; if (!turned || Math.abs(k) < 1e-6) continue;
      const y = k > 0 ? r : l, a = T * (1 - Math.abs(k) * y), b = T * (1 - Math.abs(k) * (y - 2)); if (narrow == null || a < narrow.v) narrow = { v: a, at: place(f, t) }; if (walk == null || b < walk.v) walk = { v: b, at: place(f, t) }; }
    if (!spiral && narrow && narrow.v * CELL < RULES.stairWinderNarrow.value - 1e-6) say(`narrow:${f.k}`, 'stairWinderNarrow', 'hard', `Run ${f.k + 1} turns so tightly its treads are ${nice(narrow.v * CELL)} in at the narrow end: at least ${RULES.stairWinderNarrow.value} in`, narrow.at);
    if (walk && walk.v * CELL < deep - 1e-6) say(`walk:${f.k}`, of || 'stairWinderWalk', spiral && walk.v * CELL > RULES.stairSpiral.value - 1e-6 ? 'soft' : 'hard', `Run ${f.k + 1}: treads ${nice(walk.v * CELL)} in deep 12 in from the narrow end: at least ${deep} in${spiral ? ` for a spiral stair, ${RULES.stairSpiral.value} in in houses and inside flats` : ''}`, walk.at);
  }
  if (thin && thin.w * CELL < least - 1e-6) say('width', of || 'stairWidth', 'hard', `Stair ${nice(thin.w * CELL)} in wide${thin.w * CELL < pl.width - 0.05 ? ' where it is narrowest' : ''}: at least ${least} in${spiral ? ' for a spiral stair' : ''}`, thin.at);
  const T = slim ? slim.T * CELL : pl.T; if (!spiral && T < RULES.stairTread.value - 1e-6) say('tread', 'stairTread', 'hard', `Treads ${nice(T)} in deep${F.length > 1 && T < pl.T - 0.05 ? ` in run ${slim.f.k + 1}` : ''}: at least ${RULES.stairTread.value} in`, slim ? place(slim.f, slim.f.L / 2) : first);
  const G = 2 * pl.R + T; if (!spiral && (G < RULES.stairPace.value - 1e-6 || G > RULES.stairPace.max + 1e-6)) say('pace', 'stairPace', 'soft', `Two risers and a tread come to ${nice(G)} in: ${RULES.stairPace.value} to ${RULES.stairPace.max} in is a natural step`, first);
  for (const fl of lay?.flights || []) { const g = fl.bits.filter((b) => b.len > 0).map((b) => b.T * CELL), d = Math.max(...g) - Math.min(...g); if (g.length > 1 && d > RULES.stairEven.value + 1e-6) { say(`even:${fl.k}`, 'stairEven', 'hard', `The treads change from ${nice(Math.min(...g))} to ${nice(Math.max(...g))} in deep within one climb: no more than ⅜ in apart. Make the runs alike, or put a landing between them`, fl.at(fl.bits.find((b, i) => i && Math.abs(b.T - fl.bits[i - 1].T) > 1e-6)?.a ?? 0)); } }
  // ----- handrails and open sides -----
  if (!lay) { if (!pl.rails?.length && Math.max(...pl.flights) >= RULES.stairRail.value) say('norail', 'stairRail', 'soft', 'The stair has no handrail: one along at least one side', first); return out; }
  const B = pl.build, rise = pl.n * pl.R, bare = B ? !lay.rail.l && !lay.rail.r : !pl.rails?.length;
  if (bare && Math.max(...lay.flights.map((f) => f.n)) >= RULES.stairRail.value) say('norail', 'stairRail', 'soft', 'The stair has no handrail: one along at least one side', first);
  for (const x of ['l', 'r']) {
    const sg = x === 'l' ? -1 : 1, r = B ? lay.rail[x] : pl.rails?.find((q) => q.side === x), w = B && lay.side[x], pole = lay.poles.some((p) => p.side === x || p.wall === x), name = `${SIDE[x]} side`; let rail = null, wall = null;
    const over = (N, marks, z) => { const h = noseLine(lay, marks, 2.6 * lay.flights[0].T); let lo = Infinity, hi = -Infinity; for (const q of N) if (q.fl && !q.out && !q.foot && q.land == null && q.t >= 0 && q.t <= q.fl.L) { const v = z(q.s) - h(q.s); lo = Math.min(lo, v); hi = Math.max(hi, v); } return lo < Infinity ? { lo, hi } : null; };
    if (B && r) { rail = over(r.N, r.marks, r.z); if (rail && r.hold !== 'top') rail = { lo: r.up, hi: r.up }; } if (w) wall = over(w.N, w.marks, w.top);
    if (rail && (rail.lo < RULES.stairRailH.value - 0.05 || rail.hi > RULES.stairRailH.max + 0.05)) say(`railh:${x}`, 'stairRailH', 'soft', `The ${SIDE[x]} handrail is ${nice(rail.lo < RULES.stairRailH.value - 0.05 ? rail.lo : rail.hi)} in above the nosings: ${RULES.stairRailH.value} to ${RULES.stairRailH.max} in`, first);
    if (!B && r) continue;      // (analyze.js speaks of the railings a stair without a make of its own can have)
    if (pole || rise <= DROP || (wall && wall.lo >= RULES.stairRailH.value - 0.05)) continue;
    // where one could fall more than 30 in: the edge of the steps that high up, unless something stands along it
    let open = null; for (const fl of lay.flights) for (let i = 0; i < fl.n; i++) { const z = fl.h0 + (i + 1) * pl.R, t = fl.ts[i]; if (z <= DROP || z > pl.rise - 1e-6 || t > fl.L) continue; const h = fl.half(t)[sg < 0 ? 0 : 1], p = fl.at(t, sg * (h + 0.5)); if (!walled(p)) { open = p; break; } } if (!open) continue;
    const under = rail ? rail.lo - r.P.h - (wall ? wall.hi : 0) : null, gap = rail && r.hold === 'posts' ? Math.min(under, betweenPosts(lay, r, sg)) : under;
    if (rail && gap <= RULES.guardGap.value + 0.05) continue;
    if (rail) say(`gap:${x}`, 'guardGap', 'soft', `Under the ${SIDE[x]} handrail it is open by ${nice(gap)} in, more than ${DROP} in up: no more than ${RULES.guardGap.value} in. ${r.hold === 'posts' && (+r.spec.every || 36) > RULES.guardGap.value + 1 ? `Posts ${RULES.guardGap.value + 1} in apart close it` : `A side wall ${RULES.stairRailH.value} in high closes it`}`, open);
    else say(`open:${x}`, 'guard', 'soft', wall ? `The wall on the ${name} is ${nice(wall.lo)} in above the nosings, where one can fall more than ${DROP} in: ${RULES.stairRailH.value} in or more` : `The ${name} is open where one can fall more than ${DROP} in: ${B ? 'put up a side wall there' : 'give it a railing there'}`, open);
  }
  const M = lay.M; if (B && M.strings && !M.rt && !M.lining && rise > DROP && pl.R - M.tt > RULES.guardGap.value + 0.05) say('risers', 'guardGap', 'soft', `Between the treads it is open by ${nice(pl.R - M.tt)} in, more than ${DROP} in up: no more than ${RULES.guardGap.value} in. Close the risers, or make the treads thicker`, place(F[F.length - 1], F[F.length - 1].L));
  // ----- something to step off on -----
  if (pl.noFloor) say('off', 'stairRest', 'hard', 'The stair comes out over its own steps, where the floor above has to stay open for the head: there is nothing to step off on. Let it turn a little less or more', pl.arrive.mid, 'geometry');
  return out;
}
