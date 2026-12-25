// The collapse that Simulate shows: what stand.js found, put in time. Pure: seconds in, inches down out. A slow drawing of what follows from what, not a physical model: the sag is drawn larger than it would be,
// what falls comes to rest on the floor below it, and what that floor does then is not worked out.
import { boxOf, union, intersect, difference, area, CELL_IN } from './walls.js';
export const SAG_S = 1.7, FALL_S = 1.25, WAIT = 0.5, SAG_IN = 18, PIECE = 8;      // seconds, seconds, seconds, inches, cells: a floor breaks into pieces of 4 ft
const cl = (x) => Math.max(0, Math.min(1, x)), chance = (a, b) => { const x = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return x - Math.floor(x) - 0.5; };

// R: what standUp gave; list: [{ elev, height, over }] from the ground up, inches; over: how deep the floor or roof over that level is
export function fallPlan(R, list) {
  const start = [], ends = []; let end = 0; R.levels.forEach((r, i) => { const after = i && (r.walls.length || r.members.some((m) => /fell/.test(m.why)) || r.shapes.length) && ends[i - 1]; start[i] = after ? ends[i - 1] - 0.45 : WAIT; ends[i] = r.patches.length || r.members.length || r.shapes.length ? start[i] + SAG_S + FALL_S + 0.5 : after || 0; end = Math.max(end, ends[i]); });
  // how far the floor of level i ends up under where it was, at p (0 where it stands)
  const rest = (i, p) => (i < 1 || !R.levels[i - 1].falls(p) ? 0 : list[i - 1].height - list[i - 1].over + rest(i - 1, p));
  // the floor or roof over level i, at p, after t seconds. hang: how far it hangs through there, 0 to 1; mid: that of the piece it is part of
  const over = (i, p, t, { hang = R.levels[i].hang(p), mid = hang, tip = 0, low = rest(i, p) } = {}) => { const u = t - start[i], s = cl(u / SAG_S) ** 2, f = cl((u - SAG_S - (1 - mid) * 0.45) / FALL_S) ** 2, sag = SAG_IN * hang * s, down = list[i].height - list[i].over + low; return sag * (1 - f) + (down - tip) * f; };
  // what stands on the floor of level i, at p. near: moved as the closest bit of floor that falls is, so that a wall goes down in one piece
  const on = (i, p, t) => { if (i < 1) return 0; const L = R.levels[i - 1], k = `${i},${p}`; let q = near.get(k); if (q === undefined) { const c = L.nearest(p); near.set(k, (q = c ? { c, hang: L.hang(c), low: rest(i - 1, c) } : null)); } return q ? over(i - 1, q.c, t, q) : 0; }, near = new Map();
  // a floor in pieces: [{ rings, at, mid, low, tip(p) }]
  const pieces = (i) => R.levels[i].patches.flatMap((P, n) => { const B = P.box, out = []; for (let x = B[0]; x < B[2] - 0.01; x += PIECE) for (let y = B[1]; y < B[3] - 0.01; y += PIECE) { const X = Math.min(B[2], x + PIECE), Y = Math.min(B[3], y + PIECE), rings = intersect([[[x, y], [X, y], [X, Y], [x, Y]]], P.rings); if (Math.abs(area(rings)) < 0.5) continue; const at = [(x + X) / 2, (y + Y) / 2], a = chance(x, y), b = chance(y, x + 3); out.push({ n, rings, at, mid: R.levels[i].hang(at), low: rest(i, at), tip: (p) => 6 + a * (p[0] - at[0]) * 1.4 + b * (p[1] - at[1]) * 1.4 }); } return out; });
  // a part or a roof of level i that comes down by itself: from so many inches over its floor
  const alone = (i, p, from, t) => cl((t - start[i] - SAG_S) / FALL_S) ** 2 * Math.max(0, from) + on(i, p, t);
  return { start, end, over, on, alone, pieces, rest, turned: (i, t) => cl((t - start[i] - SAG_S) / FALL_S) ** 2 };
}
// A level's state in two: what still stands, and what comes down. f: frameOf() of the state, so that a column keeps its height when the beam on it is gone
export function parted(s, r, f) {
  const W = new Set(r.walls), M = new Set(r.members.map((m) => m.id)), F = new Set(r.furn), H = new Set(r.shapes.map((q) => q.id)); if (!W.size && !M.size && !F.size && !H.size) return { stand: s, fall: null };
  const cols = Object.fromEntries(Object.entries(s.columns || {}).map(([id, c]) => { const q = f.col(id); return [id, q && c.h == null ? { ...c, h: q.top - q.foot } : c]; })), some = (o, is) => Object.fromEntries(Object.entries(o || {}).filter(([k, v]) => is(k, v)));
  const half = (down) => { const on = (id) => W.has(id) === down, open = (_, o) => on(o.wall); const doors = some(s.doors, open), wins = some(s.wins, open); return { ...s, ...(down ? { shell: { ...s.shell, open: true }, rooms: {}, stairs: {} } : {}), walls: some(s.walls, on), doors, wins, furn: some(s.furn, (id) => F.has(id) === down), shapes: some(s.shapes, (id) => H.has(id) === down), columns: some(cols, (id) => M.has(id) === down), beams: some(s.beams, (id, b) => (b.role === 'lintel' ? !!(doors[b.of] || wins[b.of]) : M.has(id) === down)) }; };
  return { stand: half(false), fall: half(true) };
}
export const without = (rings, patches) => (patches.length && rings?.length ? difference(rings, union(patches.flatMap((p) => p.rings))) : rings);
export { CELL_IN, boxOf };
