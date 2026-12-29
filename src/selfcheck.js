// selfcheck.js: a broken state says so at once (29 Dec 2026). Asked after every edit. Two kinds, and the words keep them apart:
//   what was DRAWN cannot exist: a wall thicker than its own curve allows, a curved wall that crosses itself
//   what STROOM worked out is wrong: a floor that does not end where its walls do, an outline of a floor that crosses itself. That is Stroom's mistake, not the drawing's
// The second kind is asked of the finished outline with plain distances, never with the library that made it. Nothing is moved or refused: it is found and said. Pure. Lengths in cells of 6 in
import { arcInfo, shutOf } from './walls.js';
import { isSpline, isLoop, splineOf } from './curve.js';

export const OFF = 0.03;      // under a fifth of an inch: rounding and the flat pieces of a curve. Stroom's own judgement
const HAIR = 1e-6, cross = (a, b, p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
const toLine = (p, a, b) => { const x = b[0] - a[0], y = b[1] - a[1], l = x * x + y * y, t = l ? Math.max(0, Math.min(1, ((p[0] - a[0]) * x + (p[1] - a[1]) * y) / l)) : 0; return Math.hypot(p[0] - a[0] - x * t, p[1] - a[1] - y * t); };
const meet = (a, b, c, d) => { const u = cross(a, b, c), v = cross(a, b, d), k = u / (u - v); return [c[0] + (d[0] - c[0]) * k, c[1] + (d[1] - c[1]) * k]; };
// Where two pieces of these paths go right through each other: a point, or null. Pieces that only touch are left alone. shut: each path comes back to its first point
export function crossAt(paths, shut = true) {
  const E = []; paths.forEach((P, k) => { const n = shut ? P.length : P.length - 1; for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % P.length]; if (![...a, ...b].every(Number.isFinite)) return void E.push({ bad: true, x0: -Infinity }); E.push({ a, b, k, i, n, x0: Math.min(a[0], b[0]), x1: Math.max(a[0], b[0]), y0: Math.min(a[1], b[1]), y1: Math.max(a[1], b[1]) }); } });
  if (E.some((e) => e.bad)) return [0, 0]; E.sort((p, q) => p.x0 - q.x0);
  for (let i = 0; i < E.length; i++) for (let j = i + 1; j < E.length && E[j].x0 <= E[i].x1; j++) {
    const e = E[i], f = E[j]; if (f.y0 > e.y1 || f.y1 < e.y0) continue; if (e.k === f.k && (Math.abs(e.i - f.i) === 1 || (shut && Math.abs(e.i - f.i) === e.n - 1))) continue;
    const le = Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]), lf = Math.hypot(f.b[0] - f.a[0], f.b[1] - f.a[1]), z = 1e-3, s = cross(e.a, e.b, f.a) / le, t = cross(e.a, e.b, f.b) / le, u = cross(f.a, f.b, e.a) / lf, v = cross(f.a, f.b, e.b) / lf;      // z: they pass by more than a hair on both sides, on both lines
    if (((s > z && t < -z) || (s < -z && t > z)) && ((u > z && v < -z) || (u < -z && v > z))) return meet(e.a, e.b, f.a, f.b);
  }
  return null;
}
// The walls that cannot be built as drawn: [{ id, why: 'tight' | 'crosses', at, r, t }]. tight: half the wall is more than the radius it bends with, so its inside face folds over
const drawn = new WeakMap();
export function badWalls(geo) {
  const had = drawn.get(geo); if (had) return had; const out = [];
  for (const g of geo?.walls?.values() || []) { const w = g.w; if (!w || !(w.bulge || isSpline(w))) continue; const h = g.t / 2;
    if (isSpline(w)) { const c = splineOf(w); let k = 0; c.K.forEach((x, i) => { if (Math.abs(x) > Math.abs(c.K[k])) k = i; }); const r = 1 / Math.max(1e-9, Math.abs(c.K[k])); if (r < h - 0.01) out.push({ id: g.id, why: 'tight', at: c.P[k], r, t: g.t });
      const P = isLoop(w) ? c.P.slice(0, -1) : c.P, x = crossAt([P], isLoop(w)); if (x) out.push({ id: g.id, why: 'crosses', at: x, r, t: g.t }); }
    else { const A = arcInfo(w); if (A && A.R < h - 0.01) out.push({ id: g.id, why: 'tight', at: g.P[g.P.length >> 1], r: A.R, t: g.t }); } }
  drawn.set(geo, out); return out;
}
// Does the floor worked out for these walls end where they do? null, or { why: 'off' | 'out' | 'crosses', at, by }
//   off: its edge lies where no wall has a face, by so many cells     out: a wall stands out past it
// own: the outline; geo: the walls it was made from. loose: how far it may go past a railing (levels.js deckOf takes it out to the face of the wall the railing is in line with)
const asked = new WeakMap(), slabs = new WeakMap(), slabCross = (R) => { if (!slabs.has(R)) slabs.set(R, crossAt(R)); return slabs.get(R); };
export function floorFault(own, geo, loose = 0) {
  if (!own?.length || !geo) return null; const had = asked.get(own); if (had && had.geo === geo && had.loose === loose) return had.r; const r = fault(own, geo, loose); asked.set(own, { geo, loose, r }); return r;
}
function fault(own, geo, loose) {
  const x = crossAt(own); if (x) return { why: 'crosses', at: x, by: 0 };
  const B = [...geo.walls.values()].flatMap((g) => shutOf(g).filter((r) => r.length > 2).map((r) => ({ r, id: g.id, more: g.w?.kind === 'guard' ? loose : 0 }))); for (const j of geo.joins || []) if (j.seal) B.push({ r: j.seal, id: j.a, more: 0 });
  // is a face right beside this point? The faces are sorted into squares first, so only those near it are asked. How far off it is, when it is off, is asked of all of them
  const sorted = (L) => { const G = new Map(), Z = 2; for (const q of L) for (let i = 0; i < q.r.length; i++) { const a = q.r[i], b = q.r[(i + 1) % q.r.length], m = q.more + OFF, e = { a, b, more: q.more }; const x0 = Math.floor((Math.min(a[0], b[0]) - m) / Z), x1 = Math.floor((Math.max(a[0], b[0]) + m) / Z), y0 = Math.floor((Math.min(a[1], b[1]) - m) / Z), y1 = Math.floor((Math.max(a[1], b[1]) + m) / Z), slant = a[0] !== b[0] && a[1] !== b[1];
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) { if (slant && toLine([(x + 0.5) * Z, (y + 0.5) * Z], a, b) > Z * 0.7072 + m) continue; const k = `${x},${y}`; if (G.has(k)) G.get(k).push(e); else G.set(k, [e]); } }
    return { by: (p) => (G.get(`${Math.floor(p[0] / Z)},${Math.floor(p[1] / Z)}`) || []).some((e) => toLine(p, e.a, e.b) - e.more < OFF), far: (p) => { let d = Infinity; for (const q of L) for (let i = 0; i < q.r.length; i++) d = Math.min(d, toLine(p, q.r[i], q.r[(i + 1) % q.r.length]) - q.more); return d; } }; };
  let worst = null; const say = (why, at, by, id) => { if (by > OFF && by > (worst?.by || 0)) worst = { why, at, by, id }; };
  const faces = sorted(B); for (const r of own) for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.min(200, Math.ceil(l))); for (let k = 0; k < n; k++) { const f = (k + 0.5) / n, p = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]; if (!faces.by(p)) say('off', p, faces.far(p)); } }
  const edge = sorted(own.map((r) => ({ r, more: 0 }))), inside = (p) => { let c = false; for (const r of own) for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > p[1]) !== (r[j][1] > p[1]) && p[0] < ((r[j][0] - r[i][0]) * (p[1] - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
  for (const q of B) for (const p of q.r) if (!edge.by(p) && !inside(p)) say('out', p, edge.far(p), q.id);
  return worst;
}
const inches = (c) => { const v = c * 6; return v < 1 ? 'less than an inch' : `about ${Math.round(v)} in`; };
// All of it as remarks for the list of checks. levels: [{ name, own, fp, geo, slab: rings }], cur: the one that is open
export function selfChecks(levels, cur) {
  const out = [], P = (p) => ({ x: p[0], y: p[1] }), hard = (c) => out.push({ level: 'hard', kind: 'geometry', ...c });
  levels.forEach((l, i) => { const here = i === cur, on = here ? '' : `${l.name}: `;
    if (here) for (const b of badWalls(l.geo)) hard({ key: `wallCurve:${b.id}:${b.why}`, rule: 'wallCurve', wall: b.id, at: P(b.at), msg: b.why === 'crosses' ? 'This curved wall crosses itself' : `This wall is too thick for its curve: it bends round ${inches(b.r).replace('about ', '')} and half the wall is ${Math.round(b.t * 3 * 10) / 10} in, so its inside face folds over. Make it thinner or the curve wider` });
    const widest = Math.max(1, ...[l.geo, levels[i - 1]?.geo].flatMap((g) => [...(g?.walls?.values() || [])].map((q) => q.t))), f = floorFault(l.own, l.geo) || (l.fp !== l.own ? floorFault(l.fp, l.geo, widest) : null), x = !f && l.slab?.length ? slabCross(l.slab) : null;
    if (f || x) hard({ key: `floorEdge:${l.id ?? i}`, rule: 'floorEdge', at: here ? P(f?.at || x) : null, msg: `${on}Stroom got the floor wrong here: ${x || f.why === 'crosses' ? 'its outline crosses itself' : f.why === 'off' ? `its edge is ${inches(f.by)} away from the nearest wall face` : `a wall stands ${inches(f.by)} out past it`}. This is Stroom's mistake, not your drawing's` }); });
  return out;
}
