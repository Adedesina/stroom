// gridwalls.js: walls that go along when a grid changes shape (docs/geometry/STRUCTURE.md, "Grids"). Off until it is asked for: for all walls (grid.walls) or for one (wall.follow: the grid's id, or false for one that stays).
// Nothing is remembered about where a wall was on the grid: with each change its two ends and its middle are read on the lines as they were, and put at the same place between the lines as they are.
import { toPlan, toGrid, isRound } from './colgrid.js';
import { frame } from './openings.js';
import { centerline, pathLength, pointAt, closest, wallT } from './walls.js';
import { isCurved, isSpline } from './curve.js';
import { moveShape, shapeFoot, frameOf, inSpace, shapeSay } from './shapes.js';
const r6 = (v) => (Math.abs(v - Math.round(v)) < 1e-5 ? Math.round(v) : Math.round(v * 1e6) / 1e6), dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), sub = (a, b) => [a[0] - b[0], a[1] - b[1]], cross = (a, b) => a[0] * b[1] - a[1] * b[0];
export const gridOfWall = (s, w) => (!s.grids || !w || w.follow === false ? null : w.follow ? s.grids[w.follow] || null : Object.values(s.grids).find((g) => g.walls) || null);
export const followers = (s, g) => Object.values(s.walls || {}).filter((w) => gridOfWall(s, w)?.id === g.id && !w.lock);
// floors and roofs somebody drew go along in the same way (grid.floors for all of them, shape.follow for one). The floor and flat roof of a storey come from its walls, and a roof on walls goes with those: neither is asked here
export const drawnFloor = (sh) => !!sh && ['floor', 'roof'].includes(sh.as) && sh.make === 'extrude' && !sh.cut && !sh.slope?.on?.length && !sh.repeat && Math.abs(Math.abs(frameOf(sh).n[2]) - 1) < 1e-6;
export const gridOfFloor = (s, sh) => (!s.grids || !drawnFloor(sh) || sh.follow === false ? null : sh.follow ? s.grids[sh.follow] || null : Object.values(s.grids).find((g) => g.floors) || null);
export const floorsOn = (s, g) => Object.values(s.shapes || {}).filter((sh) => !sh.lock && gridOfFloor(s, sh)?.id === g.id);
const SHAPE = ['at', 'turn', 'flip', 'u', 'v', 'bend', 'fan', 'slant', 'twist', 'squash', 'kind'];
export const shapeOf = (g) => Object.fromEntries(SHAPE.map((k) => [k, g[k] ?? null]));
// where x is, once each line has gone from its old place to its new one. Between two lines it keeps its share of the way; past the last one, how far past it
const slid = (A, B, x) => { let i = A.findIndex((q) => q[1] >= x); const n = A.length - 1; if (i < 0) return x + B[n][1] - A[n][1]; if (!i) return x + B[0][1] - A[0][1]; const a = A[i - 1][1], b = A[i][1], c = B[i - 1][1], d = B[i][1]; return c + ((x - a) * (d - c)) / (b - a || 1); };
// the same place on a grid that has changed: null when it has other lines than it had (one was added, or the pattern is another), and then no wall moves
export function carried(was, now) {
  if (isRound(was) !== isRound(now) || (was.kind || '') !== (now.kind || '') || ['u', 'v'].some((w) => was[w].length !== now[w].length || was[w].some((q, i) => q[0] !== now[w][i][0]))) return null; if (JSON.stringify(shapeOf(was)) === JSON.stringify(shapeOf(now))) return null; const C = isRound(was), wrap = (L) => (C ? [[0, L.at(-1)[1] - 360], ...L, [0, L[0][1] + 360]] : L), ring = (L) => (C ? [[0, 0], ...L] : L), U = [wrap(was.u), wrap(now.u)], V = [ring(was.v), ring(now.v)];
  return (p) => { const [x, y] = toGrid(was, p); return toPlan(now, [slid(U[0], U[1], x), slid(V[0], V[1], y)]); };
}
const end = (w, e) => (e ? [w.x2, w.y2] : [w.x1, w.y1]), put = (w, e, p) => { if (e) { w.x2 = r6(p[0]); w.y2 = r6(p[1]); } else { w.x1 = r6(p[0]); w.y1 = r6(p[1]); } };
// where the line through p along d meets a path, nearest to `near`; ends of the path reach on a little
const strikes = (p, d, P, near, more = 0) => { let best = null; P.slice(1).forEach((b, i) => { const a = P[i], e = sub(b, a), D = cross(d, e), l = Math.hypot(...e); if (Math.abs(D) < 0.05 * l * Math.hypot(...d)) return; const v = cross(sub(a, p), d) / D, m = more / l; if (v < (i ? -1e-6 : -m) || v > (i === P.length - 2 ? 1 + m : 1 + 1e-6)) return; const x = [a[0] + e[0] * v, a[1] + e[1] * v]; if (!best || dist(x, near) < dist(best, near)) best = x; }); return best; };
// The walls that follow, moved from one shape of the grid to another. One that stays keeps to its own line: only its length changes, so that it still meets those that moved
export function followGrid(s, was, now) {
  const go = carried(was, now); if (!go) return; followFloors(s, now, go); const F = followers(s, now); if (!F.length) return; const mine = new Set(F.map((w) => w.id)), stay = Object.values(s.walls).filter((w) => !mine.has(w.id)), old = new Map(F.map((w) => [w.id, structuredClone(w)])), P0 = new Map(Object.values(s.walls).map((w) => [w.id, centerline(w)]));
  const opens = [...Object.values(s.doors || {}), ...Object.values(s.wins || {})].filter((o) => o.s != null && s.walls[o.wall]).map((o) => { const f = frame(s.walls[o.wall]), m = o.s + o.width / 2; return { o, k: m / f.L, p: f.at(m).p }; });
  // the same for a lift on its wall, a row in chosen places, and a hole cut in one wall
  const mark = (id, at) => { const f = frame(s.walls[id]); return { k: at / f.L, p: f.at(at).p }; }, lifts = Object.values(s.stairs || {}).filter((q) => s.walls[q.host?.wall]).map((q) => ({ id: q.id, ...mark(q.host.wall, q.host.s) })), rows = Object.values(s.rows || {}).filter((q) => q.at && s.walls[q.wall]).map((r) => ({ id: r.id, M: r.at.map((m) => mark(r.wall, m)) }));
  const cuts = Object.values(s.shapes || {}).filter((h) => h.cut && s.walls[h.only?.[0]] && h.only.every((x) => s.walls[x])).map((h) => { const P = shapeFoot(h).rings.flat(), mid = (i) => (Math.min(...P.map((p) => p[i])) + Math.max(...P.map((p) => p[i]))) / 2, c = [mid(0), mid(1)], f = frame(s.walls[h.only[0]]), a = f.along(c), g = f.at(a); return { id: h.id, wall: h.only[0], c, k: a / f.L, g, d: (c[0] - g.p[0]) * g.n[0] + (c[1] - g.p[1]) * g.n[1] }; });
  // who meets whom, before anything moves
  const near = (w, e, v) => { const p = end(w, e), c = closest(P0.get(v.id), p); if (c.d > Math.max(0.05, wallT(v) / 2 + 0.05)) return null; const at = [0, 1].find((k) => dist(end(v, k), p) < 0.06); return { w: w.id, e, v: v.id, corner: at ?? null }; }, all = Object.values(s.walls), joins = all.flatMap((w) => [0, 1].flatMap((e) => all.filter((v) => v !== w && !(mine.has(w.id) === false && !mine.has(v.id))).map((v) => near(w, e, v)).filter(Boolean)));
  for (const w of F) {
    const m = pointAt(P0.get(w.id), 0.5), via = w.via?.map(go), a = go(end(w, 0)), b = go(end(w, 1)), q = go(m); if (![...a, ...b, ...q].every(Number.isFinite) || dist(a, b) < 1) { mine.delete(w.id); continue; }
    put(w, 0, a); put(w, 1, b); if (via) { w.via = via.map((p) => p.map(r6)); delete w.tan; } else bow(w, q);
  }
  for (const j of joins) {
    const w = s.walls[j.w], v = s.walls[j.v], a = mine.has(j.w), b = mine.has(j.v); if (a && b) { if (j.corner == null) { const c = closest(centerline(v), end(w, j.e)); if (c.d > 1e-5) reach(w, j.e, c.q); } continue; }      // both went: one that ends on the side of the other still does
    if (!a && b) { if (isCurved(w)) { if (j.corner != null) reach(v, j.corner, end(w, j.e)); continue; } const p = end(w, j.e), d = sub(end(w, 1), end(w, 0)), x = strikes(p, d, centerline(v), p, j.corner == null ? 0.5 : 40), far = end(w, 1 - j.e); if (x && dist(x, far) >= 1 && sub(x, far)[0] * sub(p, far)[0] + sub(x, far)[1] * sub(p, far)[1] > 0) { put(w, j.e, x); if (j.corner != null) reach(v, j.corner, x); } else if (j.corner != null) reach(v, j.corner, p); continue; }
    if (a && !b && j.corner == null) { const f = frame(w), t = f.at(j.e ? f.L : 0).t, p = end(w, j.e), P = centerline(v), c = closest(P, p).q; const x = strikes(p, t, P, p); reach(w, j.e, x && dist(x, p) < 40 ? x : c); }
  }
  for (const w of F) { const o = old.get(w.id); if (dist(end(w, 0), end(o, 0)) < 2e-5 && dist(end(w, 1), end(o, 1)) < 2e-5 && Math.abs((w.bulge || 0) - (o.bulge || 0)) < 2e-5 && !w.via) s.walls[w.id] = o; }
  // a door or window keeps its share of the way along a wall that went, and its place in the room on one that stayed
  for (const { o, k, p } of opens) { const w = s.walls[o.wall], f = frame(w); const m = mine.has(o.wall) ? k * f.L : f.along(p), at = r6(Math.max(0, Math.min(Math.max(0, f.L - o.width), m - o.width / 2))); if (Math.abs(at - o.s) > 2e-5) o.s = at; }
  const again = (id, q) => { const f = frame(s.walls[id]); return r6(Math.max(0, Math.min(f.L, mine.has(id) ? q.k * f.L : f.along(q.p)))); };
  for (const q of lifts) { const l = s.stairs[q.id]; s.stairs[q.id] = { ...l, host: { ...l.host, s: again(l.host.wall, q) } }; }
  for (const q of rows) { const r = s.rows[q.id]; s.rows[q.id] = { ...r, at: q.M.map((m) => again(r.wall, m)) }; }
  for (const q of cuts) { const f = frame(s.walls[q.wall]), g = f.at(mine.has(q.wall) ? q.k * f.L : f.along(q.c)), C = r9(q.g.t[0] * g.t[0] + q.g.t[1] * g.t[1]), S = r9(q.g.t[0] * g.t[1] - q.g.t[1] * g.t[0]), p = [g.p[0] + g.n[0] * q.d, g.p[1] + g.n[1] * q.d], m = [C, S, -S, C, r6(p[0] - C * q.c[0] + S * q.c[1]), r6(p[1] - S * q.c[0] - C * q.c[1])]; if (Math.abs(C - 1) > 1e-6 || Math.abs(S) > 1e-6 || Math.abs(m[4]) > 2e-5 || Math.abs(m[5]) > 2e-5) s.shapes[q.id] = moveShape(s.shapes[q.id], m); }
}
// an outline drawn on a level plane, each corner and the middle of each side carried: a side along a line that is bent is bent as much
const inches = (v) => { const r = Math.round(v); return (Math.abs(v - r) < 1e-4 ? r : Math.round(v * 1e5) / 1e5) + 0; };
function outline(P, F, go) {
  const out = ([a, b]) => { const q = inSpace(F, a, b); return [q[0] / 6, q[1] / 6]; }, back = ([x, y]) => { const a = x * 6 - F.o[0], b = y * 6 - F.o[1]; return [a * F.u[0] + b * F.u[1], a * F.v[0] + b * F.v[1]]; }, to = (p) => back(go(out(p))), Q = P.pts.map((c) => to(c.p)), n = Q.length;
  return { ...P, pts: P.pts.map((c, i) => { const { mid: m, ...rest } = c, e = P.pts[(i + 1) % n].p, a = Q[i], b = Q[(i + 1) % n], q = { ...rest, p: a.map(inches) }; if (P.smooth) return q; const k = to(m || [(c.p[0] + e[0]) / 2, (c.p[1] + e[1]) / 2]), d = sub(b, a); return Math.abs(cross(d, sub(k, a))) / (Math.hypot(...d) || 1) > 0.12 ? { ...q, mid: k.map(inches) } : q; }) };
}
function followFloors(s, now, go) {
  const L = floorsOn(s, now); if (!L.length) return; const went = new Map();
  for (const sh of L) {
    const F = frameOf(sh), n = { ...sh, profile: outline(sh.profile, F, go), ...(sh.holes ? { holes: sh.holes.map((h) => outline(h, F, go)) } : {}) }, all = [n.profile, ...(n.holes || [])].flatMap((p) => p.pts.flatMap((c) => [...c.p, ...(c.mid || [])]));
    if (!all.every(Number.isFinite) || shapeSay(n) || JSON.stringify(n) === JSON.stringify(sh)) continue; went.set(sh.id, 1); s.shapes[sh.id] = n;
  }
  // what is cut out of one, or joined to it, keeps its form and goes to the same place on the grid
  for (const q of Object.values(s.shapes)) { if (went.has(q.id) || L.includes(q) || q.lock || !(went.has(q.join) || (q.cut && q.only?.length && q.only.every((x) => went.has(x))))) continue; const P = shapeFoot(q).rings.flat(), mid = (i) => (Math.min(...P.map((p) => p[i])) + Math.max(...P.map((p) => p[i]))) / 2, c = [mid(0), mid(1)], d = sub(go(c), c); if (d.every(Number.isFinite) && Math.hypot(...d) > 2e-5) s.shapes[q.id] = moveShape(q, [1, 0, 0, 1, r6(d[0]), r6(d[1])]); }
}
const r9 = (v) => Math.round(v * 1e9) / 1e9;
// a wall made to pass as far to its side as q is
function bow(w, q) { const a = end(w, 0), b = end(w, 1), d = sub(b, a), l = Math.hypot(...d), y = cross(d, sub(q, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2])) / l; if (Math.abs(y) > 0.02) w.bulge = r6(y); else delete w.bulge; }
// an end taken a little further, with as much curve for its length as it had
function reach(w, e, p) { const l = dist(end(w, 0), end(w, 1)), o = end(w, e); put(w, e, p); const n = dist(end(w, 0), end(w, 1)); if (n < 1) return put(w, e, o); if (w.bulge && !isSpline(w)) w.bulge = r6((w.bulge * n * n) / (l * l)); }
// a level that stands on a grid from below: its walls were drawn, or moved, when that grid had the shape written with the step (op.under). shift takes them on to another
export function shift(s, shapes) { for (const [id, q] of Object.entries(shapes || {})) { const g = s.grids?.[id]; if (!g?.from) continue; const now = { ...g }; for (const k of SHAPE) if (q[k] == null) delete now[k]; else now[k] = q[k]; s.grids[id] = now; followGrid(s, g, now); } }
export const shapesUnder = (s) => { const G = Object.values(s.grids || {}).filter((g) => g.from && (followers(s, g).length || floorsOn(s, g).length)); return G.length ? Object.fromEntries(G.map((g) => [g.id, shapeOf(g)])) : null; };
