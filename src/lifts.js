// Lifts (v0.13, 2026-12-18). One lift is one thing, however many floors it passes: it belongs to the level it starts on
// and every other level derives its shaft, its door and the hole in its slab from it, so nothing can drift apart.
// It lives with the stairs (state.stairs, shape 'lift') because a lift moves, turns, mirrors, locks and undoes as one:
//
//   { id, shape: 'lift', x, y, a, width, depth, door, to, skip }
//   x, y    the middle of the door, on the shaft's inside face     a   the direction you walk in (radians, plan)
//   width, depth   the car's inside size (inches)      door   its clear opening (inches)
//   to      the id of the last level it serves, null = the top of the building, however many levels are added
//   skip    ids of levels it passes without a door
import { floorOf } from './walls.js';
import { RULES } from './rules.js';
import { frame, openingGeom } from './openings.js';

const CELL = 6;
export const isLift = (st) => st.shape === 'lift';
export const liftDefaults = () => ({ shape: 'lift', width: RULES.liftCar.value, depth: RULES.liftCar.depth, door: RULES.liftDoor.value, to: null, skip: [] });

export function liftPlan(st) {
  const hw = st.width / CELL / 2, D = st.depth / CELL, hd = st.door / CELL / 2;
  const u = [Math.cos(st.a), Math.sin(st.a)], v = [-u[1], u[0]], P = (a, b) => [st.x + u[0] * a + v[0] * b, st.y + u[1] * a + v[1] * b];
  const rect = (a0, a1, b0, b1) => [P(a0, b0), P(a1, b0), P(a1, b1), P(a0, b1)];
  const L = RULES.liftLanding.value / CELL, back = 1.5;      // people wait in front of the wall the door is in, up to 9 in thick
  const foot = rect(-back - L, -back, -hw, hw);
  return { id: st.id, lift: true, shape: 'lift', steps: [], landings: [], outline: rect(0, D, -hw, hw), foot, top: foot, u, v, width: st.width, depth: st.depth, door: st.door,
    to: st.to || null, skip: st.skip || [], doorLine: [P(0, -hd), P(0, hd)], arrive: { a: P(-back, -hd), b: P(-back, hd), dir: [-u[0], -u[1]], mid: P(-back, 0) }, path: [P(-back - 1, 0), P(D / 2, 0)] };
}

// Every lift of a building against its levels: where it starts, how far up it goes, where it stops.
// levels: [{ id, state }] from the ground up. A floor repeated on several levels holds one lift, not one per level: it
// starts on the lowest of them.
export function liftsOf(levels) {
  const seen = new Set(), out = [];
  levels.forEach((l, i) => { for (const st of Object.values(l.state.stairs || {})) if (isLift(st) && !seen.has(st.id)) {
    seen.add(st.id); const pl = liftPlan(st), k = st.to ? levels.findIndex((x) => x.id === st.to) : -1;
    out.push({ pl, from: i, to: k >= i ? k : levels.length - 1, stops: (n) => !pl.skip.includes(levels[n].id) });
  } });
  return out;
}
export const liftsAt = (lifts, i) => lifts.filter((l) => i >= l.from && i <= l.to).map((l) => ({ ...l.pl, stop: l.stops(i), from: l.from, upTo: l.to }));

// The door a lift cuts in the wall standing in front of it: parallel to the door, within 18 in of it. Not stored.
export function liftDoor(s, pl) {
  if (!pl.stop) return null;
  const [a, b] = pl.doorLine, m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], w2 = pl.door / CELL / 2; let best = null;
  for (const w of Object.values(floorOf(s).walls)) {
    const F = frame(w), d = [w.x2 - w.x1, w.y2 - w.y1], L = Math.hypot(...d); if (!L || w.bulge || w.via || w.kind === 'guard') continue;
    const t = [d[0] / L, d[1] / L]; if (Math.abs(t[0] * pl.u[0] + t[1] * pl.u[1]) > 0.05) continue;
    const r = [m[0] - w.x1, m[1] - w.y1], along = r[0] * t[0] + r[1] * t[1], off = r[0] * t[1] - r[1] * t[0];
    const front = (w.x1 + t[0] * along - m[0]) * pl.u[0] + (w.y1 + t[1] * along - m[1]) * pl.u[1];      // < 0: in front of the car
    if (Math.abs(off) > 3 || front > 0.75 || along - w2 < 0 || along + w2 > F.L) continue;
    if (!best || Math.abs(off) < best.off) best = { w, s: along - w2, off: Math.abs(off) };
  }
  if (!best) return null;
  const g = openingGeom(s, { id: 'lift:' + pl.id, wall: best.w.id, s: best.s, width: pl.door / CELL, swing: 1, hinge: 0 }, 'door');
  return { ...g, kind: 'lift', virtual: true };
}
// does an l × w stretcher lie flat in the car, turned any way?
export function holds(W, D, l, w) {
  for (let k = 0; k <= 90; k++) { const a = (k * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a); if (l * c + w * s <= W + 1e-6 && l * s + w * c <= D + 1e-6) return true; }
  return false;
}
export const liftSummary = (pl) => `Car ${pl.width} × ${pl.depth} in, door ${pl.door} in`;
