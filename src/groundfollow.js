// groundfollow.js: a bed laid along a wall goes with that wall (2026-12-24). The bed keeps its corners as the wall sees them: how far off its face, and how far from the nearer of its
// two ends. Move the wall, turn it, make it longer, and the bed is written anew inside the same step (model.js), so undo and replay need nothing of their own.
//   ground.on = { wall, side: 1 | -1, pts: [[end: 0 | 1, along, off]...] }   cells; side is the hand of the wall it lies on, looking from its first end to its second
// A walk starts at a door and goes with it:
//   ground.on = { door, side, wide, len }   inches; with to: 'lot' it runs as far as the lot does (ground.js), len is how far that was when it was laid
import { isOpen } from './pattern.js';
import { frameOf } from './shapes.js';
import { wallT, CELL_IN } from './walls.js';
import { isCurved } from './curve.js';
import { frame } from './openings.js';

const r6 = (x) => Math.round(x * 1e6) / 1e6 + 0, NEAR = 0.35;
// a straight wall as a ruler: along it, and off the face on this side
export function rulerOf(w, side) { const L = Math.hypot(w.x2 - w.x1, w.y2 - w.y1); if (!(L > 1e-6) || isCurved(w)) return null; const u = [(w.x2 - w.x1) / L, (w.y2 - w.y1) / L], n = [-u[1] * side, u[0] * side], t = wallT(w) / 2; return { L, u, n, to: (a, o) => [w.x1 + u[0] * a + n[0] * (t + o), w.y1 + u[1] * a + n[1] * (t + o)], of: ([x, y]) => { const d = [x - w.x1, y - w.y1]; return [d[0] * u[0] + d[1] * u[1], d[0] * n[0] + d[1] * n[1] - t]; } }; }
// the same at one place s of any wall: for a curved one the line that touches its face there. face(a): how far the face itself lies out from that line, a cells along it (less than nothing where the wall bends away)
export function rulerAt(w, side, s) {
  const R = rulerOf(w, side); if (R || !isCurved(w)) return R; const F = frame(w), t = wallT(w) / 2, { p, t: u } = F.at(s), n = [-u[1] * side, u[0] * side], to = (a, o) => [p[0] + u[0] * (a - s) + n[0] * (t + o), p[1] + u[1] * (a - s) + n[1] * (t + o)], of = ([x, y]) => { const d = [x - p[0], y - p[1]]; return [d[0] * u[0] + d[1] * u[1] + s, d[0] * n[0] + d[1] * n[1] - t]; };
  const face = (a) => { let k = s + a, o = 0; for (let i = 0; i < 6; i++) { const q = F.at(Math.max(0, Math.min(F.L, k))), h = of([q.p[0] - q.t[1] * side * t, q.p[1] + q.t[0] * side * t]); o = h[1]; k += a - (h[0] - s); } return o; }; return { L: F.L, u, n, to, of, face };
}
// the middle of a door or window along its wall, in cells. What is kept of it (s) is where it begins
export const midOf = (o) => o.s + (o.width || 6) / 2;
// the four corners of a walk that starts at a door, in cells: along the face, then out. off: how far its middle lies from the door's
// a way through a wall at its foot: a door, or an opening with nothing in it, such as a gap in a railing
export const throughAt = (o) => isOpen(o) && !((o.sill || 0) > 6), wayBy = (state, id) => state.doors?.[id] || (throughAt(state.wins?.[id]) ? state.wins[id] : null);
// how far behind that line a strip h cells wide to either side has to begin, so that no gap is left at a wall that bends away
export const backOf = (R, h) => (R.face ? Math.min(0, R.face(-h), R.face(h)) : 0);
export function walkOf(state, on, len = on.len) { const d = wayBy(state, on.door), w = d && state.walls[d.wall], R = w && rulerAt(w, on.side, midOf(d)); if (!R) return null; const s = midOf(d) + (on.off || 0), h = on.wide / CELL_IN / 2, l = len / CELL_IN, b = backOf(R, h); return [R.to(s - h, b), R.to(s + h, b), R.to(s + h, l), R.to(s - h, l)]; }
const inPlan = (sh, p) => { const F = frameOf(sh); return [(F.o[0] + F.u[0] * p[0] + F.v[0] * p[1]) / CELL_IN, (F.o[1] + F.u[1] * p[0] + F.v[1] * p[1]) / CELL_IN]; };
const spots = (sh) => sh.profile.pts.flatMap((c) => (c.mid ? [c.p, c.mid] : [c.p])), corner = (R, q) => { const [a, o] = R.of(q); return a <= R.L - a ? [0, r6(a), r6(o)] : [1, r6(R.L - a), r6(o)]; };
// what a bed is to that wall: null where no side of it lies on the wall's face
export function heldBy(sh, w, side) { const R = rulerOf(w, side); if (!R || !sh?.profile?.pts) return null; const P = spots(sh).map((p) => R.of(inPlan(sh, p))), on = P.filter(([a, o]) => Math.abs(o) < NEAR && a > -R.L && a < 2 * R.L); if (on.length < 2 || Math.max(...on.map((p) => p[0])) - Math.min(...on.map((p) => p[0])) < 1) return null; return { wall: w.id, side, pts: spots(sh).map((p) => corner(R, inPlan(sh, p))) }; }
const laid = (sh, w, was) => {
  const { on } = sh.ground, R = rulerOf(w, on.side); if (!R) return null; let i = 0; const F = frameOf(sh), into = (q) => { const d = [q[0] * CELL_IN - F.o[0], q[1] * CELL_IN - F.o[1]]; return [r6(d[0] * F.u[0] + d[1] * F.u[1]), r6(d[0] * F.v[0] + d[1] * F.v[1])]; };
  // the point its rows are laid from stays where the wall stays: measured from the end that did not move
  let { grid } = sh.ground; const R0 = grid && was && rulerOf(was, on.side); if (R0) { const [a, o] = R0.of(inPlan(sh, grid)), still = Math.hypot(w.x1 - was.x1, w.y1 - was.y1) > 1e-6 && Math.hypot(w.x2 - was.x2, w.y2 - was.y2) < 1e-6; grid = into(R.to(still ? R.L - R0.L + a : a, o)); }
  const at = () => { const [e, a, o] = on.pts[i++], q = R.to(e ? R.L - a : a, o), d = [q[0] * CELL_IN - F.o[0], q[1] * CELL_IN - F.o[1]]; return [r6(d[0] * F.u[0] + d[1] * F.u[1]), r6(d[0] * F.v[0] + d[1] * F.v[1])]; };
  if (on.pts.length !== spots(sh).length) return null; const pts = sh.profile.pts.map((c) => ({ ...c, p: at(), ...(c.mid ? { mid: at() } : {}) })); return pts.every((c, k) => { const b = sh.profile.pts[k]; return Math.hypot(c.p[0] - b.p[0], c.p[1] - b.p[1]) < 1e-3 && (!c.mid || Math.hypot(c.mid[0] - b.mid[0], c.mid[1] - b.mid[1]) < 1e-3); }) ? sh : { ...sh, profile: { ...sh.profile, pts }, ...(grid ? { ground: { ...sh.ground, grid } } : {}) };
};
// a wall that was cut in two or taken away: the longest one now lying on the same face
function heir(s, was, side) { const R = rulerOf(was, side); if (!R) return null; let best = null, most = 1; for (const w of Object.values(s.walls)) { const Q = rulerOf(w, 1); if (!Q) continue; const a = R.of([w.x1, w.y1]), b = R.of([w.x2, w.y2]), t = wallT(was) / 2; if (Math.abs(a[1] + t) > NEAR || Math.abs(b[1] + t) > NEAR) continue; const l = Math.min(R.L, Math.max(a[0], b[0])) - Math.max(0, Math.min(a[0], b[0])); if (l > most) { most = l; best = [w, a[0] < b[0] ? side : -side]; } } return best; }

// a walk that is new, copied, moved or mirrored: the door it starts from where it lies now, or null. One from a drawing made when walks began at the edge of the door stays there, and goes on following it
function ofDoor(s, sh) { const { on } = sh.ground, P = spots(sh).map((p) => inPlan(sh, p)), first = wayBy(s, on.door); for (const d of [...(first ? [first] : []), ...Object.values(s.doors || {}).filter((q) => q !== first), ...(sh.ground.is === 'steps' ? Object.values(s.wins || {}).filter((q) => q !== first && throughAt(q)) : [])]) for (const [side, off] of [[on.side, on.off], [-on.side, on.off], [on.side, -(d.width || 6) / 2]]) { const q = { ...on, door: d.id, side, ...(off ? { off } : {}) }, W = walkOf(s, q); if (W && [0, 1].every((i) => P.some((p) => Math.hypot(p[0] - W[i][0], p[1] - W[i][1]) < NEAR)) && W.slice(2).every((c) => P.some((p) => Math.hypot(p[0] - c[0], p[1] - c[1]) < 0.5))) return q; } return null; }
// the wall a bed holds on to where it lies now: the one it held, on either side, or any other that lies along it
function ofWall(s, sh, on) { const first = s.walls[on.wall]; let best = null, most = 1; for (const w of [...(first ? [first] : []), ...Object.values(s.walls).filter((q) => q !== first)]) for (const side of [on.side, -on.side]) { const g = heldBy(sh, w, side); if (!g) continue; const L = rulerOf(w, side).L, a = g.pts.filter((q) => Math.abs(q[2]) < NEAR).map((q) => Math.max(0, Math.min(L, q[0] ? L - q[1] : q[1]))), l = a.length > 1 ? Math.max(...a) - Math.min(...a) : 0; if (l > most + 1e-6) { most = l; best = g; } } return best; }

// a walk: written anew when its door or the wall of it changed; let go when the walk itself was moved, or its door is gone (it lay over the beds, and goes on lying there)
function walk(s, sh, was) {
  const g = sh.ground, d = wayBy(s, g.on.door), w = d && s.walls[d.wall], old = was?.shapes[sh.id], free = () => { if (g.is === 'steps') { if (!w) delete s.shapes[sh.id]; else if (old) s.shapes[sh.id] = { ...sh, profile: old.profile, at: old.at }; return; } const { on, to, ...rest } = g; s.shapes[sh.id] = { ...sh, ground: { ...rest, z: 1 + Math.max(0, ...Object.values(s.shapes).map((x) => x.ground?.z ?? 0)) } }; }; if (!old || (old !== sh && (JSON.stringify(old.profile) !== JSON.stringify(sh.profile) || JSON.stringify(old.at) !== JSON.stringify(sh.at)))) { const on = ofDoor(s, sh); if (!on) return free(); if (JSON.stringify(on) !== JSON.stringify(g.on)) s.shapes[sh.id] = { ...sh, ground: { ...g, on } }; return; } if (!w) return free();
  if (old && JSON.stringify(old.ground) === JSON.stringify(g) && alike(was.doors[d.id] || was.wins?.[d.id], d) && alike(was.walls[w.id], w)) return; const P = walkOf(s, g.on), F = frameOf(sh); if (!P) return free(); const pts = P.map(([x, y]) => { const e = [x * CELL_IN - F.o[0], y * CELL_IN - F.o[1]]; return { p: [r6(e[0] * F.u[0] + e[1] * F.u[1]), r6(e[0] * F.v[0] + e[1] * F.v[1])] }; });
  if (JSON.stringify(pts) !== JSON.stringify(sh.profile.pts)) s.shapes[sh.id] = { ...sh, profile: { ...sh.profile, pts } };
}
// the wall was cut in two in this step (a new one now runs on where the old one did): the bed stays where it is and holds on to the longer part
function split(s, was, on) { const old = was.walls[on.wall], R = rulerOf(old, on.side); if (!R) return null; const t = wallT(old) / 2, on1 = (p) => { const [a, o] = R.of(p); return Math.abs(o + t) < 0.02 && a > -0.02 && a < R.L + 0.02; }; return Object.values(s.walls).some((w) => !was.walls[w.id] && on1([w.x1, w.y1]) && on1([w.x2, w.y2])) ? heir(s, old, on.side) : null; }
// what the model remembers before a step, and puts right after it
const copies = (o) => Object.fromEntries(Object.entries(o || {}).map(([k, v]) => [k, { ...v }])), alike = (a, b) => !!a && !!b && ['x1', 'y1', 'x2', 'y2', 'thick', 'bulge', 'wall', 's'].every((k) => a[k] === b[k]) && JSON.stringify(a.via) === JSON.stringify(b.via);
export const beds = (s) => (Object.values(s.shapes || {}).some((sh) => sh.ground?.on) ? { walls: copies(s.walls), doors: copies(s.doors), wins: copies(Object.fromEntries(Object.entries(s.wins || {}).filter(([, o]) => throughAt(o)))), shapes: { ...s.shapes } } : null);
export function settleBeds(s, was) {
  for (const sh of Object.values(s.shapes || {})) {
    const on = sh.ground?.on; if (!on) continue; if (on.door) { walk(s, sh, was); continue; } const w = s.walls[on.wall], old = was?.shapes[sh.id], same = old === sh, set = (g) => { const { on: _, ...rest } = sh.ground; s.shapes[sh.id] = { ...sh, ground: g ? { ...rest, on: g } : rest }; };
    if (!w) { const gone = was?.walls[on.wall], h = gone && heir(s, gone, on.side); set(h ? heldBy(sh, h[0], h[1]) : ofWall(s, sh, on)); continue; }
    if (same) { if (alike(was.walls[on.wall], w)) continue; const cut = split(s, was, on); if (cut) { set(heldBy(sh, cut[0], cut[1])); continue; } const q = laid(sh, w, was.walls[on.wall]); if (q && q !== sh) s.shapes[sh.id] = q; else if (!q) set(null); continue; }
    // drawn by hand, moved, copied, or new: it says itself where it lies now
    if (old && JSON.stringify(old.profile) === JSON.stringify(sh.profile) && JSON.stringify(old.at) === JSON.stringify(sh.at)) continue; const g = ofWall(s, sh, on); if (JSON.stringify(g) !== JSON.stringify(on)) set(g);
  }
}
