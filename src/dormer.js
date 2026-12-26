// dormer.js: roofs that stand on another roof (docs/geometry/ROOFS.md, 1.1 and step 6). There is no dormer element: it is a roof like any other, with one side that runs into the slope behind it, and three
// real walls under it that stand on that slope (wall.stands). Hipped, gabled or shed is what its sides are set to, and nothing here knows those words.
//
// What a person decides is kept in the roof: where its front is, how wide it is, how high its front stands over the slope (slope.stands.h), and how its sides go up. All the rest follows from the roof it
// stands on, and is worked out here: how deep it is (to where its cheeks come out on the slope), where its walls are, how high they reach. That is written into the step itself (settled), so a saved drawing
// plays back without any of this. A dormer that has no place where it would be put is not made, and the reason is given in words.
//
//   slope.stands = { on: the id of the roof it stands on, h: how high its front is over that slope (in), wall: how thick its walls are (in) }
//   slope.on = [front, cheek, cheek], and those three walls have stands: the id of the roof they stand on
import { frameOf, flat } from './shapes.js';
import { sideOf } from './slope.js';
import { linesUnder, slopeAt, under, roofsOf, joins } from './roofs.js';
import { solidOf, metOf, exactly, CUTS } from './solids.js';
import { solveWalls, intersect, ringArea, floorOf, CELL_IN } from './walls.js';
import { openingGeom } from './openings.js';
import { RULES } from './rules.js';
import { edgesOf, parapetsOf, footOf } from './parapet.js';
import { cutLevel, roomOver } from './carve.js';

const tidy = (x) => Math.round(x * 1e5) / 1e5 + 0, plus = (p, d, k) => [p[0] + d[0] * k, p[1] + d[1] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1], cross = (a, b) => a[0] * b[1] - a[1] * b[0], less = (a, b) => [a[0] - b[0], a[1] - b[1]], say_ = (p) => `${Math.round(p * 100) / 100}`;
const solid = (sh) => exactly(() => solidOf(sh)), cell = (p) => p.map((x) => Math.round((x / CELL_IN) * 1e6) / 1e6 + 0);
export const standsOn = (sh) => sh?.slope?.stands?.on || null;
export const dormersOf = (s, on = null) => Object.values(s?.shapes || {}).filter((sh) => (on ? standsOn(sh) === on : standsOn(sh)));
// the dormer one of whose walls this is
export const dormerOf = (s, wall) => (s?.walls[wall]?.stands ? dormersOf(s).find((sh) => sh.slope.on?.includes(wall)) || null : null);

export const TOO_HIGH = 'Its ridge would stand higher than the main roof. Make it lower or narrower.', AS_STEEP = (p) => `It is as steep as the roof behind it, so they never meet. Make it flatter than ${say_(p)} in 12.`;
const ONE_SLOPE = 'A dormer stands on one slope, and this one would reach past the end of it.', OUTSIDE = 'Its front would stand over the eaves. It has to stand over the house.', CLASH = 'Another dormer is in the way here.', COVERED = 'Another roof covers this part of the slope.', NARROW = `It is too narrow for a wall on each side. Make it at least ${RULES.dormerFront.width} in wide.`, LOW = `Its front is too low. Make it at least ${RULES.dormerFront.least} in high.`, NOT_HERE = 'A dormer stands on the slope of a roof, and there is none here.';

// The front of a dormer as it is drawn: { a, b: its two ends, M: its middle, w, d: along it, o: outwards, at: which corner of the outline a is, L: its sides }, in inches in the level's space. null: it is none
export function frontOf(sh) {
  const L = linesUnder(sh), k = L.findIndex((l) => l.meets); if (L.length !== 4 || k < 0) return null; const f = L[(k + 2) % 4], d = [(f.b[0] - f.a[0]) / f.l, (f.b[1] - f.a[1]) / f.l]; return { a: f.a, b: f.b, M: [(f.a[0] + f.b[0]) / 2, (f.a[1] + f.b[1]) / 2], w: f.l, d, o: f.o, at: f.i, L, front: f, cheeks: [L[(k + 1) % 4], L[(k + 3) % 4]] };
}
// The slope of a roof at a place: { l: its side (roofs.js, linesUnder), z: how high its upper face is there, f: how far in from the line of the wall, p: how steep it is }, or null
export function spotOn(main, p) { const m = solid(main), q = !m.say && slopeAt(m, ...p), l = q && linesUnder(main).find((x) => x.key === q.key); const up = l?.S.p[Math.min(q.step, l.S.p.length - 1)][1]; return up > 0 ? { l, z: q.z, f: -dot(less(p, l.a), l.o), p: up } : null; }

// Where a dormer stands on this roof as the roof is now: { P: its outline in the level's space, corner for corner as it was, z: how high its walls are, foot: how high the slope is under its front, depth, run: how far it goes on
// into the roof, walls: [[from, to] for the front and the two cheeks] in cells }, or { say } with the reason why it cannot stand there
const seats = new Map(), bare = (sh) => { const { id, name, lock, hide, mat, ...q } = sh; return q; };
export function seat(main, sh, front = frontOf(sh)) {
  const key = JSON.stringify([bare(main), sh.slope, front && [front.M, front.w, front.d, front.o, front.at], CUTS]); let r = seats.get(key); if (r) return r; r = seated(main, sh, front); if (seats.size > 400) seats.delete(seats.keys().next().value); seats.set(key, r); return r;
}
function seated(main, sh, q) {
  if (!q || !main?.slope || standsOn(main) || !joins(main)) return { say: NOT_HERE }; const { h, wall: t } = sh.slope.stands, at = spotOn(main, q.M); if (!at) return { say: NOT_HERE }; if (at.f < -0.01) return { say: OUTSIDE }; if (q.w < Math.max(RULES.dormerFront.width, 2 * t + 6) - 0.01) return { say: NARROW }; if (h < RULES.dormerFront.least - 0.01) return { say: LOW };
  // it is put square to the slope, whichever way it was before
  const m = solid(main), o = at.l.o, d = cross(q.d, q.o) > 0 ? [o[1], -o[0]] : [-o[1], o[0]], z = tidy(at.z + h), A = plus(q.M, d, -q.w / 2), B = plus(q.M, d, q.w / 2), ends = [B, A], [k1, k2] = q.cheeks, top = (p) => slopeAt(m, ...p), mine = (s) => s?.key === at.l.key;
  if (![A, B].every((p) => mine(top(p)))) return { say: ONE_SLOPE };
  const made = (D) => { const P = []; [A, B, plus(B, o, -D), plus(A, o, -D)].forEach((p, i) => { P[(q.at + i) % 4] = p; }); return P; }, asShape = (D) => ({ make: 'extrude', as: 'roof', at: { o: [0, 0, z], u: [1, 0, 0], v: [0, 1, 0] }, profile: { pts: made(D).map((p) => ({ p: p.map(tidy) })) }, slope: { ...sh.slope, on: ['a', 'b', 'c'] } });
  // How deep: each cheek goes back to where the underside of its own roof comes down to the slope
  const long = solid(asShape(900)); if (long.say) return { say: long.say[0].toUpperCase() + long.say.slice(1) }; let D = 0;
  for (const [i, c] of [k1, k2].entries()) {
    const e = ends[i], inn = plus([0, 0], d, i ? 0.02 : -0.02), low = (x) => (c.S.p[0][1] != null ? z + c.S.p[0][0] : under(long, ...plus(plus(e, o, -x), inn, 1)) ?? z), gap = (x) => { const s = top(plus(e, o, -x)); return mine(s) ? { v: low(x) - s.z, s } : { s }; };
    let x0 = 0.02, g0 = gap(x0), x1 = x0, g1 = g0; while (g1.v > 0 && x1 < 880) { x0 = x1; g0 = g1; x1 += 2; g1 = gap(x1); }
    if (g1.v == null || g1.v > 0) {      // it came to the end of the slope first
      let a = x0, b = x1; for (let n = 0; n < 30; n++) { const c_ = (a + b) / 2, g = gap(c_); if (g.v == null) b = c_; else a = c_; } const g = gap(a); if (g.v > 1e-3) { const y = Math.max(0.02, a - 6), rise = (low(a) - low(y)) / (a - y || 1), p = at.l.S.p[Math.min(g.s.step, at.l.S.p.length - 1)][1]; const over = top(plus(e, o, -(b + 0.1))); return { say: rise > 0.001 && rise * 12 >= p - 0.01 ? AS_STEEP(p) : over && Math.abs(over.z - g.s.z) < 1 && linesUnder(main).some((l) => l.key === over.key && dot(l.o, o) < -0.9) ? TOO_HIGH : over ? ONE_SLOPE : TOO_HIGH }; } D = Math.max(D, a); continue;
    }
    for (let n = 0; n < 60; n++) { const c_ = (x0 + x1) / 2; if (gap(c_).v > 0) x0 = c_; else x1 = c_; } D = Math.max(D, x1);
  }
  D = tidy(D); if (D < t + 1) return { say: LOW }; const P = made(D).map((p) => p.map(tidy)); let run = 0;
  // and further back its roof has to end in this one, not come out behind it
  if (CUTS) { const id = '~', o_ = { ...asShape(D), id, slope: { ...sh.slope, on: ['a', 'b', 'c'], stands: { ...sh.slope.stands, on: main.id } } }, R = exactly(() => roofsOf([main, o_], solidOf)); if (R.open.get(id)?.length) { const k = Math.max(k1.S.over, k2.S.over); return { say: [plus(A, d, -k), plus(B, d, k)].every((p) => mine(top(p))) ? TOO_HIGH : ONE_SLOPE }; } /* where its eaves hang past the end of the slope, that is the reason */ run = Math.max(0, ...Object.values(R.run.get(id) || {})); }
  const k_ = Math.max(k1.S.over, k2.S.over), kf = q.front.S.over, line = (p, q_) => [cell(p), cell(q_)], fa = plus(plus(A, d, t / 2), o, -t / 2), fb = plus(plus(B, d, -t / 2), o, -t / 2), back = (p) => plus(p, o, -(D - t / 2)); return { P, z, foot: at.z, depth: D, run, l: at.l, f: at.f, ring: made(D + run), eaves: [plus(plus(A, d, -k_), o, kf), plus(plus(B, d, k_), o, kf), plus(plus(B, d, k_), o, -D - run), plus(plus(A, d, -k_), o, -D - run)], walls: [line(fa, fb), line(fb, back(fb)), line(fa, back(fa))], d, o };
}
const same = (a, b, e = 1e-4) => a.length === b.length && a.every((x, i) => (Array.isArray(x) ? same(x, b[i], e) : Math.abs(x - b[i]) < e)), world = (sh) => { const F = frameOf(sh); return flat(sh.profile).map(([a, b]) => [F.o[0] + F.u[0] * a + F.v[0] * b, F.o[1] + F.u[1] * a + F.v[1] * b]); };

// what of the slope a dormer takes, in cells, and whether two are in each other's way
const roomOf = (r) => { const [ring, eaves] = [r.ring, r.eaves].map((R) => { const P = R.map((p) => p.map((x) => x / CELL_IN)); return ringArea(P) < 0 ? P.reverse() : P; }); return { ring, eaves }; }, hits = (a, b) => Math.abs(intersect([a], [b]).reduce((n, x) => n + ringArea(x), 0)) > 0.02, clash = (a, b) => hits(a.ring, b.eaves) || hits(a.eaves, b.ring);
// The nearest free place beside a dormer on the same slope, for a copy of it: how far to go in cells, or { say }. The space between two is as wide as one of them where there is that much, for a window's width of slope between two walls is what one sees most
export function beside(s, sh) {
  const main = s.shapes[standsOn(sh)], q = frontOf(sh), at = q && main && spotOn(main, q.M); if (!at) return { say: NOT_HERE }; const l = at.l, d = q.d, taken = dormersOf(s, main.id).map((o) => seat(main, o)).filter((r) => !r.say).map(roomOf), t = dot(less(q.M, l.a), d), ends = [0, dot(less(l.b, l.a), d)].sort((a, b) => a - b), k = Math.max(q.cheeks[0].S.over, q.cheeks[1].S.over);
  const free = (x) => { if (t + x - q.w / 2 < ends[0] || t + x + q.w / 2 > ends[1]) return false; const r = seat(main, sh, { ...q, M: plus(q.M, d, x) }); return !r.say && !taken.some((o) => clash(o, roomOf(r))); }, wide = Math.ceil((2 * q.w) / 6) * 6, least = Math.ceil((q.w + 2 * k) / 6) * 6, L = [wide]; for (let x = wide - 6; x >= least; x -= 6) L.push(x); for (let x = wide + 6; x <= ends[1] - ends[0]; x += 6) L.push(x);
  for (const x of L) for (const w of [1, -1]) if (free(x * w)) return { dx: (d[0] * x * w) / CELL_IN, dy: (d[1] * x * w) / CELL_IN }; return { say: 'There is no room for another dormer on this slope.' };
}
// Dormers and nothing else: the one that is picked, if all of this belongs to one
export const loneDormer = (s, ids) => { const L = new Set(ids.map((id) => (standsOn(s.shapes?.[id]) ? id : dormerOf(s, id)?.id || null))); return L.size === 1 && !L.has(null) ? s.shapes[[...L][0]] : null; };
// the roof with the highest slope at a place, in inches
export function mainAt(s, p) { let best = null; for (const sh of Object.values(s?.shapes || {})) { if (!sh.slope || standsOn(sh) || sh.hide || !joins(sh)) continue; const q = spotOn(sh, p); if (q && (!best || q.z > best.z)) best = { id: sh.id, z: q.z }; } return best?.id || null; }

// ---------- a step, with what it does to the dormers ----------
// t: the drawing as the step leaves it. s: as it was before. { ops: what has to be added so that every dormer stands on its roof as that is now, say, id: which one cannot }
export function settled(t, s = null) {
  const D = dormersOf(t), ops = [], gone = new Set(), done = []; if (!D.length && !Object.values(t.walls).some((w) => w.stands && w.para == null)) return { ops };
  const drop = (sh) => { for (const id of sh?.slope.on || []) if (t.walls[id]) { ops.push({ t: 'delWall', id }); gone.add(id); } if (sh) ops.push({ t: 'delShape', id: sh.id }); };
  // without its roof there is nothing it could stand on, and without one of its walls it is open: it goes as a whole
  const live = D.filter((sh) => { const ok = t.shapes[standsOn(sh)]?.slope && sh.slope.on?.length === 3 && sh.slope.on.every((id) => t.walls[id]); if (!ok) drop(sh); return ok; }), held = new Set(live.flatMap((sh) => sh.slope.on)); for (const w of Object.values(t.walls)) if (w.stands && w.para == null && !held.has(w.id) && !gone.has(w.id)) ops.push({ t: 'delWall', id: w.id });
  for (const sh of live) {
    const main = t.shapes[standsOn(sh)], W = sh.slope.on.map((id) => t.walls[id]), was = s?.shapes?.[sh.id], old = was && standsOn(was) ? was : null, F = frameOf(sh), H = sh.slope.stands; let h = H.h, wall = H.wall, q = frontOf(sh); if (!q) return { ops: [], say: 'The front and the cheeks of a dormer are three straight sides.', id: sh.id };
    // set on one of its walls, or on the whole of it: how high its front is, and how thick its walls are
    const thick = W.find((w) => (w.thick ?? wall) !== wall); if (thick) wall = thick.thick; if (old) { const up = tidy(F.o[2] - frameOf(old).o[2]); if (Math.abs(up) > 1e-4 && H.h === old.slope.stands.h) h = tidy(h + up); const w = W.find((x) => s.walls[x.id] && Math.abs((x.height ?? 0) - (s.walls[x.id].height ?? 0)) > 1e-4); if (w && Math.abs(up) < 1e-4) h = tidy(h + w.height - s.walls[w.id].height); }
    // the roof under it has moved: it keeps its distance to the line of the wall below it
    const main0 = old && s.shapes[standsOn(old)]; if (main0 && main0 !== main && same(world(old), world(sh))) {
      const a = spotOn(main0, q.M), L = linesUnder(main), l = a && (L.length === linesUnder(main0).length ? L.find((x) => x.key === a.l.key && dot(x.o, a.l.o) > 0.97) : null) || (a && L.filter((x) => dot(x.o, a.l.o) > 0.999 && !x.meets).sort((x, y) => Math.abs(dot(less(x.a, a.l.a), a.l.o)) - Math.abs(dot(less(y.a, a.l.a), a.l.o)))[0]);
      if (l) { const o = a.l.o, e = [o[1], -o[0]], [p0, p1] = [a.l.a, a.l.b].map((p) => dot(p, e)).sort((x, y) => x - y), [n0, n1] = [l.a, l.b].map((p) => dot(p, e)).sort((x, y) => x - y), al = Math.abs(n0 - p0 - (n1 - p1)) < 0.01 ? n0 - p0 : 0, M = plus(plus(q.M, o, dot(less(l.a, a.l.a), o)), e, al); q = { ...q, M }; }
    }
    if (Object.values(t.doors).some((o) => sh.slope.on.includes(o.wall))) return { ops: [], say: 'The walls of a dormer take windows, not doors.', id: sh.id };
    const slope = { ...sh.slope, stands: { ...H, h, wall } }, r = seat(main, { ...sh, slope }, q); if (r.say) return { ops: [], say: r.say, id: sh.id };
    // other roofs and other dormers on the same slope: eaves may touch, but none may hang into the walls or the roof of another
    const R = roomOf(r); if (done.some((o) => o.on === main.id && clash(o, R))) return { ops: [], say: CLASH, id: sh.id }; done.push({ on: main.id, ...R });
    const others = Object.values(t.shapes).filter((o) => !standsOn(o)); if (others.some((o) => o !== main && o.slope && joins(o))) { const m = metOf(Object.fromEntries(others.map((o) => [o.id, o])))?.parts.get(main.id), m0 = solid(main); if (m && m !== m0) for (const [i, a] of r.P.entries()) { const b = r.P[(i + 1) % 4]; for (let k = 0; k < 6; k++) { const p = [a[0] + ((b[0] - a[0]) * (k + 0.5)) / 6, a[1] + ((b[1] - a[1]) * (k + 0.5)) / 6], x = slopeAt(m, ...p), y = slopeAt(m0, ...p); if (y && (!x || Math.abs(x.z - y.z) > 0.05)) return { ops: [], say: COVERED, id: sh.id }; } } }
    const set = {}; if (!same(world(sh), r.P)) set.profile = { pts: r.P.map((p) => { const x = less(p, F.o); return { p: [tidy(dot(x, F.u)), tidy(dot(x, F.v))] }; }) }; if (Math.abs(F.o[2] - r.z) > 1e-4) set.at = { o: [F.o[0], F.o[1], r.z], u: [...F.u], v: [...F.v] }; if (h !== H.h || wall !== H.wall) set.slope = slope; if (Object.keys(set).length) ops.push({ t: 'setShape', id: sh.id, set });
    // The walls. The first runs from cheek to cheek; which of its ends is which may have changed in a mirror, so the ends nearest to where they were are kept
    const foot0 = old ? frameOf(old).o[2] - old.slope.stands.h : F.o[2] - H.h, dz = tidy(r.foot - foot0);
    for (const [i, w] of W.entries()) {
      let [a, b] = r.walls[i]; const wa = [w.x1, w.y1], wb = [w.x2, w.y2], u = less(wb, wa); if (dot(u, less(b, a)) < 0) [a, b] = [b, a]; const L0 = Math.hypot(...u), L1 = Math.hypot(...less(b, a)), dir = i ? r.o.map((x) => -x) : null, fromBack = dir && dot(less(b, a), dir) < 0, go = {};
      for (const [k, v] of Object.entries({ x1: a[0], y1: a[1], x2: b[0], y2: b[1] })) if (Math.abs(v - w[k]) > 1e-5) go[k] = v; if (w.height !== r.z) go.height = r.z; if ((w.thick ?? null) !== wall) go.thick = wall; if (Object.keys(go).length) ops.push({ t: 'editWall', id: w.id, set: go, carry: false });
      // an opening keeps its place in the wall: where an end of a wall goes, model.js would leave the opening where it was over the ground
      const ds = i === 0 ? (L1 - L0) / 2 : fromBack ? L1 - L0 : 0, went = ['x1', 'y1', 'x2', 'y2'].some((k) => k in go), moved = went || Math.abs(dz) > 1e-4, room = wall / 2 / CELL_IN;
      for (const [kind, list] of [['setWin', t.wins], ['setDoor', t.doors]]) for (const o of Object.values(list || {})) if (o.wall === w.id && !o.row) { const x = tidy(o.s + ds); if (x < room - 0.01 || x + o.width > L1 - room + 0.01) return { ops: [], say: 'The window in it would not fit any more. Make that smaller first.', id: sh.id }; if (!i && q.front.S.p[0][1] != null && (o.head ?? 0) + dz > r.z + 0.05) return { ops: [], say: 'The window in its front goes up into the gable. Make that lower first.', id: sh.id }; if (moved) ops.push({ t: kind, id: o.id, set: { ...(went ? { s: x } : {}), ...(kind === 'setWin' && Math.abs(dz) > 1e-4 ? { sill: tidy((o.sill ?? 30) + dz), head: tidy((o.head ?? 84) + dz) } : {}) } }); }
      if (Math.abs(dz) > 1e-4) for (const o of Object.values(t.rows || {})) if (o.wall === w.id && o.sill != null) ops.push({ t: 'setRow', id: o.id, set: { sill: tidy(o.sill + dz), head: tidy(o.head + dz) } });
    }
  }
  return { ops };
}
// the step with all of that in it: { op, say, id }
export function withDormers(s, op, after) {
  const L = op.t === 'batch' ? op.ops : [op], no = stray(s, L); if (no) return { op, say: no, own: true }; if (!dormersOf(s).length && !L.some((o) => o.t === 'addShape' && standsOn(o.shape))) return { op }; const t = after(op), r = settled(t, s); if (r.say) return { op, say: r.say, id: r.id };
  const to = r.ops.length ? { t: 'batch', ops: [...L, ...r.ops], ...(op.label ? { label: op.label } : {}) } : op, bad = spoiled(s, t, r.ops.length ? after(to) : t, steps(L)); return bad ? { op, ...bad } : { op: to };
}
const steps = (L) => L.flatMap((o) => (o.t === 'batch' ? steps(o.ops) : [o]));
// A wall that stands on a roof is known by its id: the front of that dormer, the parapet on that side. A step that would put another wall in its place, or a second one beside it (split, a copy of it alone, an offset),
// has no meaning there. It is refused, or the dormer would be found without its front and taken away
function stray(s, L) {
  const all = steps(L), born = all.filter((o) => o.t === 'addShape'); for (const o of all) { const w = o.t === 'splitWall' ? s.walls[o.id] : o.t === 'addWall' ? o : null; if (!w?.stands || (o.t === 'addWall' && born.some((b) => (w.para != null ? b.id === w.stands : b.shape.slope?.on?.includes(o.id))))) continue; if (w.para != null && o.t === 'addWall' && !s.shapes?.[w.stands]) continue; return w.para != null ? 'A parapet is one wall along its side of the roof. It cannot be split or copied by itself.' : 'The front and the cheeks of a dormer are one wall each. They cannot be split or copied by themselves.'; } return null;
}
// What was drawn in the walls of a dormer is still there and still whole. A row makes its windows anew for the width there is, and a lower roof would take the top off a window without a word: neither may happen by the way.
// s: before, t: with the step as it was asked for, u: with all that follows from it
function spoiled(s, t, u, all) {
  const count = (q, r) => Object.values(q.wins).filter((o) => o.row === r.id).length, stick = (q, r) => { const w = q.walls[r.wall]; return w && Object.values(q.wins).some((o) => { const L = Math.hypot(w.x2 - w.x1, w.y2 - w.y1), e = (w.thick ?? 0) / 2 / CELL_IN - 0.01; return o.row === r.id && (o.s < e || o.s + o.width > L - e); }); }, touched = new Set(all.flatMap((o) => (o.t === 'setWin' || o.t === 'setRow' || o.t === 'addWin' || o.t === 'addRow' ? [o.id] : [])));
  for (const sh of dormersOf(u)) {
    if (!s.shapes?.[sh.id] || s.shapes[sh.id] === sh) continue; const on = sh.slope.on || []; for (const r of Object.values(u.rows || {})) if (on.includes(r.wall) && !touched.has(r.id) && (count(u, r) < count(t, r) || (stick(u, r) && !stick(s, r)))) return { say: 'The windows in it would not fit any more. Make those fewer or smaller first.', id: sh.id };
    for (const o of Object.values(u.wins)) if (on.includes(o.wall) && s.wins[o.id] && !touched.has(o.id) && !touched.has(o.row) && overhead(u, o) < -0.1 && !(overhead(s, s.wins[o.id]) < -0.1)) return { say: 'It would cut off the top of the window in it. Make that lower first.', id: sh.id };
  } return null;
}
// how much higher an opening could go before it meets the roof over its wall (carve.js, roomOver); null: no roof changes that wall. A: the analysed level, for a wall that stands on the floor
export function overhead(s, o, A = null) { const w = s.walls[o.wall], G = w && wallsWith(s, A, w.id); if (!G?.geo) return null; const g = G.geo.walls.get(w.id), K = g && cutLevel(s, G.geo, G.clearIn, { all: true }); return K?.fit ? roomOver(K, g, o) : null; }

// ---------- a new one ----------
// A dormer across the slope at this place, from one end of its front to the other: { ops } or { say }. ids: of its roof and its three walls. how: { pitch, over, thick, wall, h }. A front height nobody asked for (h: null)
// is the usual one, or as much of it as there is room for
export function dormerAt(main, a, b, ids, how) {
  const M = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], at = spotOn(main, M); if (!at) return { say: NOT_HERE }; const o = at.l.o, d = [-o[1], o[0]], w = Math.abs(dot(less(b, a), d)), R = RULES.dormerFront, A = plus(M, d, -w / 2), P = [A, plus(M, d, w / 2)], profile = { pts: [...P, plus(P[1], o, -24), plus(P[0], o, -24)].map((p) => ({ p: p.map(tidy) })) };
  const make = (h) => { const sh = { id: ids.roof, make: 'extrude', as: 'roof', at: { o: [0, 0, tidy(at.z + h)], u: [1, 0, 0], v: [0, 1, 0] }, profile, slope: { pitch: how.pitch ?? at.p, over: how.over, thick: how.thick, by: { 0: null, 2: { meets: true } }, on: ids.walls, stands: { on: main.id, h, wall: how.wall } } }; return { sh, r: seat(main, sh) }; };
  let q = make(how.h ?? R.value); const first = q; if (how.h == null) for (let h = R.value - 3; [TOO_HIGH, ONE_SLOPE].includes(q.r.say) && h >= R.short; h -= 3) q = make(h); if (q.r.say) q = first; if (q.r.say) return { say: q.r.say }; const { sh: { id, ...shape }, r } = q;
  return { shape: { ...shape, at: { o: [0, 0, r.z], u: [1, 0, 0], v: [0, 1, 0] }, profile: { pts: r.P.map((p) => ({ p })) } }, r, ops: [{ t: 'addShape', id, shape: { ...shape, at: { o: [0, 0, r.z], u: [1, 0, 0], v: [0, 1, 0] }, profile: { pts: r.P.map((p) => ({ p })) } } }, ...r.walls.map(([p, q_], i) => ({ t: 'addWall', id: ids.walls[i], x1: p[0], y1: p[1], x2: q_[0], y2: q_[1], thick: how.wall, height: r.z, stands: main.id }))] };
}

// ---------- the walls of a dormer, worked out ----------
// They are solved by themselves, for nothing of the floor touches them, and so are the parapets of a flat roof (parapet.js): [{ id: the dormer, on: the roof it stands on, sh, state: only its walls and what is in them, geo: as analyze gives it, foot, hide }]
const ups = new Map();
export function upOf(s) {
  return [...edgesOf(s), ...dormersOf(s).flatMap((sh) => {
    const ids = (sh.slope.on || []).filter((id) => s.walls[id]?.stands); if (!ids.length) return []; const pick = (L) => Object.fromEntries(Object.entries(L || {}).filter(([, o]) => ids.includes(o.wall))), walls = Object.fromEntries(ids.map((id) => [id, s.walls[id]])), wins = pick(s.wins), doors = pick(s.doors), key = JSON.stringify([walls, wins, doors]), main = s.shapes[standsOn(sh)];
    let r = ups.get(key); if (!r) { const q = { ...s, up: true, shell: { ...s.shell, open: true }, walls, wins, doors, rows: {}, furn: {}, stairs: {}, shapes: {} }, G = [...Object.values(wins).map((o) => openingGeom(q, o, 'window')), ...Object.values(doors).map((o) => openingGeom(q, o, 'door'))].filter(Boolean); r = { state: q, geo: solveWalls(q, G), G }; if (ups.size > 200) ups.delete(ups.keys().next().value); ups.set(key, r); }
    return [{ id: sh.id, on: standsOn(sh), sh, ...r, foot: frameOf(sh).o[2] - sh.slope.stands.h, top: frameOf(sh).o[2], hide: !!(sh.hide || main?.hide) }];
  })];
}
// the solved walls among which this one is, and how high they may go (null: a wall on a roof has its own height, whatever the slab over the floor is)
export const wallsWith = (s, A, id) => { const u = s.walls[id]?.stands && upOf(s).find((q) => q.geo.walls.has(id)); return u ? { geo: u.geo, clearIn: null, up: u } : { geo: A?.geo, clearIn: s.clearH ?? null, up: null }; };
// ---------- heights over the slope ----------
// All heights are kept over the floor of the level. In front of one wall that stands on a roof they are read and typed over the slope at the foot of the front, or a window 14 ft up would have to be drawn in a wall 3 ft high.
// footAt: that height for a wall, 0 for one that stands on the floor
export const footAt = (s, id) => { const up = s?.walls[id]?.para != null && s.shapes?.[s.walls[id].stands]; if (up?.slope) return footOf(up); const sh = s && dormerOf(s, id); return sh ? frameOf(sh).o[2] - sh.slope.stands.h : 0; };
// the walls that stand on the roof with this one
const kin = (s, id) => (s.walls[id]?.para != null ? parapetsOf(s, s.walls[id].stands).map((w) => w.id) : dormerOf(s, id)?.slope.on || []), low = new WeakMap();
// the drawing as it is seen from there, and a step made there as it is over the floor
export function lowered(s, id) {
  if (!s) return s; let r = low.get(s); if (r?.id === id) return r.s; const z = footAt(s, id), on = new Set(kin(s, id)), by = (L, make) => Object.fromEntries(Object.entries(L || {}).map(([k, o]) => [k, on.has(o.wall ?? k) ? make(o) : o])), o_ = (o) => ({ ...o, sill: tidy((o.sill ?? 30) - z), head: tidy((o.head ?? 84) - z) });
  r = { id, s: { ...s, clearH: null, walls: by(s.walls, (w) => ({ ...w, height: tidy(w.height - z) })), wins: by(s.wins, o_), ...(s.rows ? { rows: by(s.rows, o_) } : {}) } }; low.set(s, r); return r.s;
}
export function lifted(op, s, id) {
  if (!op) return op; if (op.t === 'batch') return { ...op, ops: op.ops.map((o) => lifted(o, s, id)) }; const z = footAt(s, id), on = kin(s, id), up = (q) => ({ ...q, ...(q.sill != null ? { sill: tidy(q.sill + z) } : {}), ...(q.head != null ? { head: tidy(q.head + z) } : {}), ...(q.own ? { own: Object.fromEntries(Object.entries(q.own).map(([k, v]) => [k, up(v)])) } : {}) }), host = op.wall ?? op.row?.wall ?? s.wins[op.id]?.wall ?? s.rows?.[op.id]?.wall; if (!on.includes(host)) return op;
  return op.t === 'addWin' ? up(op) : op.t === 'addRow' ? { ...op, row: up(op.row) } : op.t === 'setWin' || op.t === 'setRow' ? { ...op, set: up(op.set) } : op;
}
export { floorOf };
