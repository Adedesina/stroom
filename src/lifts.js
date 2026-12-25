// Lifts (v0.13, 2026-12-18). One lift is one thing, however many floors it passes: it belongs to the level it starts on
// and every other level derives its shaft, its door and the hole in its slab from it, so nothing can drift apart.
// It lives with the stairs (state.stairs, shape 'lift') because a lift moves, turns, mirrors, locks and undoes as one:
//
//   { id, shape: 'lift', x, y, a, width, depth, door, to, skip }
//   x, y    the middle of the door, on the shaft's inside face     a   the direction you walk in (radians, plan)
//   width, depth   the car's inside size (inches)      door   its clear opening (inches)
//   to      the id of the last level it serves, null = the top of the building, however many levels are added
//   skip    ids of levels it passes without a door
//   drive   how it is driven: 'mrl', 'traction' or 'hydraulic' (rules.js). Older drawings have none: those are drawn as they always
//           were, the shaft being the car's own size, until a kind is picked. With a kind the shaft is as much bigger as its maker asks
//   host    the wall it is on, { wall, s, face } (liftwall.js): x, y and a then follow from it. None: it stands free
//   side    which side of the car its counterweight or machine room is on (1 right, -1 left, looking in)
import { RULES } from './rules.js';
import { frame, openingGeom } from './openings.js';

const CELL = 6;
export const isLift = (st) => st.shape === 'lift';
export const liftDefaults = () => ({ shape: 'lift', width: RULES.liftCar.value, depth: RULES.liftCar.depth, door: RULES.liftDoor.value, to: null, skip: [] });

export const DRIVES = { mrl: 'Machine-room-less', traction: 'Traction', hydraulic: 'Hydraulic' };
const NEEDS = { mrl: RULES.liftMrl, traction: RULES.liftTraction, hydraulic: RULES.liftHydraulic };
// what a kind of lift adds round its car, in plan cells; along a (into the car) and b (to its side)
function driven(st, P, rect) {
  const N = NEEDS[st.drive]; if (!N) return null;
  const D = RULES.liftDrawn, q = (i) => i / CELL, s = st.side < 0 ? -1 : 1, cw = st.width / 2, f = D.front, rear = f + st.depth, deep = st.depth + N.deep, R = (a0, a1, b0, b1) => rect(q(a0), q(a1), q(Math.min(b0, b1)), q(Math.max(b0, b1)));
  // the shaft stands even about the car, except where the counterweight runs beside it
  const near = st.drive === 'mrl' ? D.shell + 3 : N.wide / 2, far = N.wide - near, lo = -cw - (s > 0 ? near : far), hi = cw + (s > 0 ? far : near), edge = s > 0 ? hi : lo, mid = f + st.depth / 2;
  const out = { drive: st.drive, side: s, pit: N.pit, over: N.over, outline: R(0, deep, lo, hi), car: R(f, rear, -cw, cw), at: { lo, hi, deep, front: f, rear, cw, mid, s },
    guides: [-1, 1].map((k) => R(mid - D.railD / 2, mid + D.railD / 2, k * (cw + D.shell + 0.25), k * (cw + D.shell + 0.25 + D.railW))) };
  if (st.drive === 'mrl') { const c = s * (cw + D.shell + 5 + D.weight / 2), half = Math.min(st.depth / 2, 24); out.weight = R(mid - half, mid + half, c - D.weight / 2, c + D.weight / 2); }
  if (st.drive === 'traction') { const a = rear + D.shell + 5, half = Math.min(cw, 30); out.weight = R(a, a + D.weight, -half, half); const m = N.room / 2, y = (lo + hi) / 2; out.room = { above: true, h: N.roomH, floor: N.over, poly: R(deep / 2 - m, deep / 2 + m, y - m, y + m), at: [deep / 2 - m, deep / 2 + m, y - m, y + m] }; }
  if (st.drive === 'hydraulic') { const K = RULES.liftHydraulicRoom; out.jacks = [-1, 1].map((k) => P(q(mid + D.railD / 2 + D.jack / 2 + 1), q(k * (cw + D.shell + D.jack / 2 + 0.5)))); out.room = { above: false, h: K.h, floor: 0, poly: R(0, deep, edge + s * K.wall, edge + s * (K.wall + K.value)) }; }
  return out;
}

export function liftPlan(st) {
  const hw = st.width / CELL / 2, D = st.depth / CELL, hd = st.door / CELL / 2;
  const u = [Math.cos(st.a), Math.sin(st.a)], v = [-u[1], u[0]], P = (a, b) => [st.x + u[0] * a + v[0] * b, st.y + u[1] * a + v[1] * b];
  const rect = (a0, a1, b0, b1) => [P(a0, b0), P(a1, b0), P(a1, b1), P(a0, b1)];
  const L = RULES.liftLanding.value / CELL, back = 1.5;      // people wait in front of the wall the door is in, up to 9 in thick
  const foot = rect(-back - L, -back, -hw, hw);
  const more = driven(st, P, rect);
  return { id: st.id, lift: true, shape: 'lift', steps: [], landings: [], outline: rect(0, D, -hw, hw), ...(more || {}), foot, top: foot, u, v, width: st.width, depth: st.depth, door: st.door,
    ...(st.host ? { host: st.host } : {}), to: st.to || null, skip: st.skip || [], doorLine: [P(0, -hd), P(0, hd)], arrive: { a: P(-back, -hd), b: P(-back, hd), dir: [-u[0], -u[1]], mid: P(-back, 0) }, path: [P(-back - 1, 0), P(D / 2, 0)] };
}

// Every lift of a building against its levels: where it starts, how far up it goes, where it stops.
// levels: [{ id, state, elev, height, over }] from the ground up (heights in inches; without them a lift knows its plan only). A floor repeated on several levels holds one lift, not one per level: it
// starts on the lowest of them.
export function liftsOf(levels) {
  const seen = new Set(), out = [];
  levels.forEach((l, i) => { for (const st of Object.values(l.state.stairs || {})) if (isLift(st) && !seen.has(st.id)) {
    seen.add(st.id); const pl = liftPlan(st), k = st.to ? levels.findIndex((x) => x.id === st.to) : -1;
    const to = k >= i ? k : levels.length - 1, L = levels[i], T = levels[to];
    // how far it travels, the floors it opens at (inches above its lowest), and how high the storey it ends in is
    if (L.elev != null) { pl.rise = T.elev - L.elev; pl.stopsAt = levels.slice(i, to + 1).filter((l) => !pl.skip.includes(l.id)).map((l) => l.elev - L.elev); pl.storey = T.height; pl.ends = to === levels.length - 1; pl.slab = L.slab; }
    out.push({ pl, from: i, to, stops: (n) => !pl.skip.includes(levels[n].id) });
  } });
  return out;
}
export const liftsAt = (lifts, i) => lifts.filter((l) => i >= l.from && i <= l.to).map((l) => ({ ...l.pl, stop: l.stops(i), from: l.from, upTo: l.to, on: i }));
// does its shaft rise through the roof of the building?
export const headOut = (pl) => !!(pl.drive && pl.ends && pl.over > pl.storey + 1e-6);

// The door a lift cuts in the wall standing in front of it: parallel to the door, within 18 in of it. Not stored.
export function liftDoor(s, pl) {
  if (!pl.stop) return null;
  // on a wall: that wall, on every level that has it in the same place, straight or bent
  const own = pl.host && s.walls[pl.host.wall]; if (own && own.kind !== 'guard') { const F = frame(own), m = [pl.doorLine[0][0] / 2 + pl.doorLine[1][0] / 2, pl.doorLine[0][1] / 2 + pl.doorLine[1][1] / 2], a = F.along(m), h = pl.door / CELL / 2, q = F.at(a); if (a - h > -1e-6 && a + h < F.L + 1e-6 && Math.hypot(m[0] - q.p[0], m[1] - q.p[1]) < 6 && Math.abs(q.n[0] * pl.u[0] + q.n[1] * pl.u[1]) > 0.9) return cutFor(s, pl, own.id, Math.max(0, a - h)); }
  const [a, b] = pl.doorLine, m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], w2 = pl.door / CELL / 2; let best = null;
  for (const w of Object.values(s.walls)) {
    const F = frame(w), d = [w.x2 - w.x1, w.y2 - w.y1], L = Math.hypot(...d); if (!L || w.bulge || w.via || w.kind === 'guard') continue;
    const t = [d[0] / L, d[1] / L]; if (Math.abs(t[0] * pl.u[0] + t[1] * pl.u[1]) > 0.05) continue;
    const r = [m[0] - w.x1, m[1] - w.y1], along = r[0] * t[0] + r[1] * t[1], off = r[0] * t[1] - r[1] * t[0];
    const front = (w.x1 + t[0] * along - m[0]) * pl.u[0] + (w.y1 + t[1] * along - m[1]) * pl.u[1];      // < 0: in front of the car
    if (Math.abs(off) > 3 || front > 0.75 || along - w2 < 0 || along + w2 > F.L) continue;
    if (!best || Math.abs(off) < best.off) best = { w, s: along - w2, off: Math.abs(off) };
  }
  if (!best) return null;
  return cutFor(s, pl, best.w.id, best.s);
}
const cutFor = (s, pl, wall, at) => ({ ...openingGeom(s, { id: 'lift:' + pl.id, wall, s: at, width: pl.door / CELL, swing: 1, hinge: 0 }, 'door'), kind: 'lift', virtual: true, lift: true, ...(pl.drive ? { bare: true } : {}) });      // bare: a lift with a drive brings its own doors (liftparts.js)
// does an l × w stretcher lie flat in the car, turned any way?
export function holds(W, D, l, w) {
  for (let k = 0; k <= 90; k++) { const a = (k * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a); if (l * c + w * s <= W + 1e-6 && l * s + w * c <= D + 1e-6) return true; }
  return false;
}
export const liftSummary = (pl) => `${pl.drive ? DRIVES[pl.drive] + '. ' : ''}Car ${pl.width} × ${pl.depth} in, door ${pl.door} in`;
