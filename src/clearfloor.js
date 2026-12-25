// clearfloor.js: how much floor a room really has, and where walls that look closed are not (2026-12-25).
//
// Rooms are found on a 6 inch grid (analyze.js): quick, and good enough to say which room is which. Their size was read off the same grid, from the middle of one
// wall to the middle of the next, so a room was as large with thick walls as with thin ones, and a corner left a few inches open still made a room, though no floor.
// Here the walls are taken as they are built (walls.js): a room is what is clear between their faces, doorways not counted, less what stands free in it. Curves are exact.
import { union, thickenSq, ringArea, closest, dist, centerline, CELL_IN, GEO_EPS } from './walls.js';
import { isCurved } from './curve.js';
import { inWords } from './units.js';

const SF = (CELL_IN / 12) ** 2, NEAR = 9 / CELL_IN;      // NEAR: the grid takes a gap for closed up to about this
const bbox = (r) => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const [x, y] of r) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); } return [x0, y0, x1, y1]; };
const holds = ({ r, b }, x, y) => { if (x < b[0] || x > b[2] || y < b[1] || y > b[3]) return false; let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; };

// every wall with its openings shut and its joins filled, as one: { holes: what they close in, body: the walls' own outlines }
const shut = (geo, more = []) => {
  const R = [...more]; for (const g of geo.walls.values()) { R.push(...g.rings); for (const o of g.openings || []) if (o.rings) R.push(...o.rings); } for (const j of geo.joins || []) if (j.seal) R.push(j.seal);
  if (!R.length) return { holes: [], body: [] }; const U = union(R), big = U.reduce((a, r) => (Math.abs(ringArea(r)) > Math.abs(ringArea(a)) ? r : a)), sg = Math.sign(ringArea(big)), of = (s) => U.filter((r) => Math.sign(ringArea(r)) === s).map((r) => ({ r, b: bbox(r), a: Math.abs(ringArea(r)) }));
  return { holes: of(-sg), body: of(sg) };
};
// which hole each room lies in, by the squares it is made of: { in: Map(hole -> squares), out: squares that lie outside every wall }
function match({ holes, body }, rooms, { W, ox, oy }) {
  return rooms.map((rm) => {
    const step = Math.max(1, Math.floor(rm.cells.length / 240)), into = new Map(); let out = 0;
    for (let k = 0; k < rm.cells.length; k += step) { const x = (rm.cells[k] % W) + 0.5 + ox, y = ((rm.cells[k] / W) | 0) + 0.5 + oy; let h = null; for (const q of holes) if ((!h || q.a < h.a) && holds(q, x, y)) h = q; if (h) { const isle = body.find((q) => q.a < h.a && holds(q, x, y)); if (!isle) into.set(h, (into.get(h) || 0) + 1); } else if (!body.some((q) => holds(q, x, y))) out++; }
    return { into, out };
  });
}
const main = (m) => [...m.into].sort((a, b) => b[1] - a[1])[0]?.[0] || null;
// rooms that are open to the outside, or to each other, once the walls are taken as they are
const leaking = (M) => { const by = new Map(), bad = new Set(); M.forEach((m, i) => { const h = main(m), n = h ? m.into.get(h) : 0; if (m.out > 2 && m.out > n) bad.add(i); else if (h) by.set(h, [...(by.get(h) || []), i]); }); for (const L of by.values()) if (L.length > 1) for (const i of L) bad.add(i); return bad; };

// how far two outlines are from each other (they do not overlap: walls.js gives each piece to one of them)
const apart = (A, B) => { let d = Infinity; for (const [X, Y] of [[A, B], [B, A]]) for (const r of X) for (const p of r) for (const q of Y) d = Math.min(d, closest([...q, q[0]], p).d); return d; };
// The ends of walls that stop a little short of another wall: [{ w, e, p: the end, c: the nearest point on the other's middle line, h: the other, gap: cells from face to face }], nearest first
function shorts(geo) {
  const L = [...geo.walls.values()].map((g) => ({ g, P: g.P, t: g.t, b: bbox(g.P) })), out = [];
  for (const a of L) if (a.g.w && !a.g.shell && dist(a.P[0], a.P[a.P.length - 1]) > GEO_EPS) for (const e of [0, 1]) {
    if (a.g.ends?.[e]) continue; const p = e ? a.P[a.P.length - 1] : a.P[0], q = e ? a.P[a.P.length - 2] : a.P[1], l = dist(p, q) || 1, d = [(p[0] - q[0]) / l, (p[1] - q[1]) / l]; let best = null;
    for (const h of L) { const r = h.t / 2 + a.t / 2 + NEAR; if (h === a || p[0] < h.b[0] - r || p[0] > h.b[2] + r || p[1] < h.b[1] - r || p[1] > h.b[3] + r) continue; const c = closest(h.P, p), gap = apart(a.g.rings, h.g.rings); if (gap > GEO_EPS && gap < NEAR && (!best || gap < best.gap)) best = { w: a.g, e, p, d, h: h.g, c: c.q, gap }; }
    if (best) out.push(best);
  }
  return out.sort((a, b) => a.gap - b.gap);
}
// What closes it: the wall made longer until it meets the other; both, where they would meet in a corner; else a short piece of wall between the two
export function closing(s, q) {
  const w = s.walls[q.w.id], h = s.walls[q.h.id]; if (!w || w.lock) return null; const end = (e, [x, y]) => (e ? { x2: x, y2: y } : { x1: x, y1: y }), r = (v) => Math.round(v * 1e6) / 1e6, edit = (id, e, p) => ({ t: 'editWall', id, set: end(e, p) }), say = 'Closed a gap between two walls';
  if (!isCurved(w) && h && !isCurved(h)) {
    const a = [h.x1, h.y1], b = [h.x2, h.y2], L = dist(a, b), u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], den = q.d[0] * u[1] - q.d[1] * u[0], most = q.gap + q.w.t + q.h.t + NEAR;
    if (Math.abs(den) > 0.05) {
      const k = ((a[0] - q.p[0]) * u[1] - (a[1] - q.p[1]) * u[0]) / den, X = [r(q.p[0] + q.d[0] * k), r(q.p[1] + q.d[1] * k)], v = (X[0] - a[0]) * u[0] + (X[1] - a[1]) * u[1];
      if (k > -q.w.t && k < most) { if (v > -GEO_EPS && v < L + GEO_EPS) return { ...edit(w.id, q.e, X), label: say }; const e = v > L ? 1 : 0; if (Math.min(Math.abs(v), Math.abs(v - L)) < most && !q.h.ends?.[e] && !h.lock) return { t: 'batch', ops: [edit(w.id, q.e, X), edit(h.id, e, X)], label: say }; }
    } else { const c = [a, b].sort((x, y) => dist(x, q.p) - dist(y, q.p))[0], off = Math.abs((c[0] - q.p[0]) * q.d[1] - (c[1] - q.p[1]) * q.d[0]); if (off < 0.02 && dist(c, q.p) < most) return { ...edit(w.id, q.e, c), label: say }; }
  }
  return q.c && dist(q.p, q.c) > 0.05 ? { t: 'addWall', id: `gap-${w.id}-${q.e}`, x1: q.p[0], y1: q.p[1], x2: r(q.c[0]), y2: r(q.c[1]), ...(w.thick != null ? { thick: w.thick } : {}), ...(w.height != null ? { height: w.height } : {}), ...(w.kind ? { kind: w.kind } : {}), label: say } : null;
}

// { area: [square feet clear, room by room], gaps: [{ ...shorts, rooms: [which look closed and leak there] }] }: only the gaps that keep a room from closing
const book = new WeakMap();
export function clearOf(geo, rooms, grid, may = false) {      // may: there may be gaps (maybeGap)
  const had = book.get(geo); if (had && had.may === may && had.n === rooms.length && had.W === grid.W && had.ox === grid.ox && had.oy === grid.oy) return had.r;
  let S = shut(geo), M = match(S, rooms, grid); const bad = leaking(M), gaps = [], L = may ? shorts(geo) : [];
  if (L.length) {
    const was = S.holes, plugs = L.map((q) => thickenSq([q.p, dist(q.p, q.c) > 0.05 ? q.c : [q.p[0] + q.d[0] * (q.gap + 0.1), q.p[1] + q.d[1] * (q.gap + 0.1)]], q.w.t)); S = shut(geo, plugs.flat()); M = match(S, rooms, grid);
    // what is closed only now, with every short end carried on to its neighbour: the ends beside it are the ones that let it out
    const same = (p, q) => Math.abs(p.a - q.a) < 0.04 * q.a && p.b.every((v, k) => Math.abs(v - q.b[k]) < 1), born = S.holes.filter((q) => q.a * SF >= 4 && !was.some((p) => same(p, q)));
    for (const q of L) {
      const m = [(q.p[0] + q.c[0]) / 2, (q.p[1] + q.c[1]) / 2], H = born.filter((h) => closest([...h.r, h.r[0]], m).d < Math.max(q.w.t, q.h.t) + q.gap); if (!H.length || gaps.some((g) => dist(g.p, q.p) < 2)) continue;
      gaps.push({ ...q, one: was.some((h) => holds(h, ...m)), rooms: rooms.map((rm, i) => i).filter((i) => bad.has(i) && H.includes(main(M[i]))) });
    }
  }
  const lost = leaking(M), area = rooms.map((rm, i) => { const H = [...M[i].into].filter(([, n]) => n > 1 || M[i].into.size === 1), h = main(M[i]); if (!h || lost.has(i)) return rm.cells.length * SF; const mine = H.filter(([q]) => q === h || !M.some((o, k) => k !== i && main(o) === q)).map(([q]) => q); return mine.reduce((a, q) => a + q.a - S.body.filter((b) => b.a < q.a && b.r.length && holds(q, b.r[0][0], b.r[0][1])).reduce((x, b) => x + b.a, 0), 0) * SF; });
  const r = { area, gaps }; book.set(geo, { may, n: rooms.length, W: grid.W, ox: grid.ox, oy: grid.oy, r }); return r;
}
// Could there be such a gap? Asked of the middle lines alone, without working the walls out: a plan that is drawn closed never pays for the rest
export function maybeGap(walls) {
  const L = walls.map((w) => { const P = centerline(w); return { P, t: (w.thick ?? 4.5) / CELL_IN, b: bbox(P) }; });
  for (const a of L) for (const p of [a.P[0], a.P[a.P.length - 1]]) { let joined = false, near = false; if (dist(a.P[0], a.P[a.P.length - 1]) < GEO_EPS) continue; for (const h of L) { const r = h.t / 2 + a.t / 2 + NEAR; if (h === a || p[0] < h.b[0] - r || p[0] > h.b[2] + r || p[1] < h.b[1] - r || p[1] > h.b[3] + r) continue; const d = closest(h.P, p).d; if (d <= h.t / 2 + 0.02) { joined = true; break; } if (d < r) near = true; } if (near && !joined) return true; }
  return false;
}
export const gapSay = (g, names) => { const n = names.length; return `A gap of ${inWords(g.gap * CELL_IN)} between two walls: ${g.one ? 'the rooms on either side of it are still one' : !n ? 'no room closes here, so there is no floor' : `${names.join(' and ')} ${n > 1 ? 'look closed and are not, so they get no floor of their own' : 'looks closed and is not, so it gets no floor'}`}`; };
