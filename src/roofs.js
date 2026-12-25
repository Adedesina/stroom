// roofs.js: roofs that touch are one roof (docs/geometry/ROOFS.md, 1.4). Every sloped roof of a level is worked out together with those beside it, so that nobody has to join two of them.
// Nothing here knows what a roof is for, and nothing here touches the page or knows of walls: a roof is a shape, and the room under it is its outline.
//
// For each roof two closed solids: its sheet (the roof itself, with eaves), and its room: all that is under its slopes inside its outline, and the house below that. Then
//     each roof = its sheet, less the rooms of the others, less the sheets of those that come before it
// That makes the valleys, takes away what of a lower roof would be hidden, opens a roof where another one comes out of it, and stops a low roof at the wall of the house beside it.
// The eaves do not belong to the room. If they did, a low roof would be cut where it goes on under the eaves of a higher one, and there would be a hole beside the wall.
//
// A side that meets (slope.by[e].meets) has no wall of its own. The roof goes on through it, in its own direction, until its end is hidden in the roofs it runs into, and not further: past the ridge of
// the other roof it would cut a hole in the slope behind. If it never is hidden, it ends there, over the wall, as any upright side does, and says why.
import { minus, common, shadow, READY } from './csg.js';
import { volume } from './loft.js';
import { outward, sideOf, sideKey } from './slope.js';
import { frameOf, flat } from './shapes.js';
import { union, difference, intersect, ringArea } from './walls.js';

const uids = new WeakMap(); let last = 0; const uid = (o) => { if (!uids.has(o)) uids.set(o, ++last); return uids.get(o); };
const kept = new WeakMap(), by = (o, k, make, most = 60) => { let m = kept.get(o); if (!m) kept.set(o, (m = new Map())); if (!m.has(k)) { if (m.size >= most) m.delete(m.keys().next().value); m.set(k, make()); } return m.get(k); };
const box = (m) => by(m, 'box', () => { const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; for (const p of m.v) for (let k = 0; k < 3; k++) { if (p[k] < lo[k]) lo[k] = p[k]; if (p[k] > hi[k]) hi[k] = p[k]; } return { lo, hi }; });
const meet = (a, b, e = 1e-3) => a.lo.every((x, k) => x < b.hi[k] - e && b.lo[k] < a.hi[k] - e), good = (m) => (m && !m.say && m.t.length ? m : null), HIGH = 2400, FINE = 1 / 16, STEP = 48, area = (R) => R.reduce((a, r) => a + ringArea(r), 0);
export const REACHES = 'This roof stands higher than the one it runs into, so it ends in a wall there. Make it lower or narrower and it runs in';

// can this shape be worked out with others? A sloped roof that lies level and is there once
export const joins = (sh) => !!sh?.slope && (sh.as === 'roof' || !!sh.slope.on) && !sh.cut && !(sh.repeat?.n > 1) && !sh.wave && frameOf(sh).n[2] > 1 - 1e-6;
// The sides of its outline in the level's space: [{ key, a, b, o: outward, l, S: as slope.js has it, meets }]
export const linesUnder = (sh) => by(sh, 'lines', () => {
  const F = frameOf(sh), all = []; [sh.profile, ...(sh.holes || [])].forEach((P, ring) => { if (P.smooth || P.pts.some((c) => c.mid)) return; const W = P.pts.map(({ p: [a, b] }) => [F.o[0] + F.u[0] * a + F.v[0] * b, F.o[1] + F.u[1] * a + F.v[1] * b]), g = Math.sign(ringArea(W)) * (ring ? -1 : 1) || 1;
    W.forEach((a, i) => { const b = W[(i + 1) % W.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, key = sideKey(ring, i), S = sideOf(sh.slope, key); all.push({ key, ring, i, a, b, l, o: [((b[1] - a[1]) / l) * g, (-(b[0] - a[0]) / l) * g], S, meets: !!S.meets }); }); }); return all;
});
// do two sides stand against each other, no further apart than a wall is thick, over more than so many inches?
export const facing = (l, m, over = 1) => { if (l.o[0] * m.o[0] + l.o[1] * m.o[1] > -0.9999) return false; const at = (p) => [(p[0] - l.a[0]) * l.o[0] + (p[1] - l.a[1]) * l.o[1], (p[0] - l.a[0]) * l.o[1] - (p[1] - l.a[1]) * l.o[0]], [a, b, e] = [m.a, m.b, l.b].map(at); return Math.abs(a[0]) < 16 && Math.min(Math.max(a[1], b[1]), Math.max(0, e[1])) - Math.max(Math.min(a[1], b[1]), Math.min(0, e[1])) > over; };
// does this one run into that one? against: either into the other
export const into = (a, b) => { const L = linesUnder(b); return linesUnder(a).some((l) => l.meets && L.some((m) => facing(l, m))); };
export const against = (a, b) => into(a, b) || into(b, a);
const plain = (sh, by_, more = {}) => { const { repeat, wave, hide, join, name, mat, id, slope, ...q } = sh, { on, by: b, ...s } = slope; return { ...q, as: 'roof', slope: { ...s, by: { ...(b || {}), ...by_ }, ...more } }; };
const column = (R, z0, z1, make) => { const P = R.filter((r) => Math.abs(ringArea(r)) > 1e-3); if (!P.length) return []; const big = P.reduce((a, r) => (Math.abs(ringArea(r)) > Math.abs(ringArea(a)) ? r : a)), g = Math.sign(ringArea(big)), hold = (o, p) => { let c = false; o.forEach((a, i) => { const b = o[(i + 1) % o.length]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) c = !c; }); return c; }, pts = (r) => ({ pts: r.map((p) => ({ p })) });
  return P.filter((r) => Math.sign(ringArea(r)) === g).map((r) => good(make({ make: 'extrude', at: { o: [0, 0, z0], u: [1, 0, 0], v: [0, 1, 0] }, profile: pts(r), holes: P.filter((h) => Math.sign(ringArea(h)) !== g && hold(r, h[0])).map(pts), h: z1 - z0 }))).filter(Boolean); };
// its outlines in the level's space, a side that meets carried on by its run
const outlines = (sh, run = {}) => by(sh, `rings${JSON.stringify(run)}`, () => {
  const F = frameOf(sh), to = ([a, b]) => [F.o[0] + F.u[0] * a + F.v[0] * b, F.o[1] + F.u[1] * a + F.v[1] * b]; return [sh.profile, ...(sh.holes || [])].map((P, k) => { const p = flat(P); if (k || P.smooth || P.pts.some((c) => c.mid) || !p.some((_, i) => run[i])) return p.map(to); const o = outward(p, p.map((_, i) => run[i] || 0)); if (o) return o.map((q) => to(q)); // only a part of a straight wall runs on: that strip is added
    const w = p.map(to), all = union([w, ...linesUnder(sh).filter((l) => !l.ring && run[l.key]).map((l) => strip(l, -0.01, run[l.key]))].map((r) => (ringArea(r) < 0 ? [...r].reverse() : r))); return all.reduce((a, r) => (Math.abs(ringArea(r)) > Math.abs(ringArea(a)) ? r : a), w); });
});
const sheetOf = (sh, run, make) => by(sh, `sheet${JSON.stringify(run)}`, () => make(plain(sh, Object.fromEntries(Object.entries(run).map(([k, over]) => [k, { p: null, over }])))));
// all that is under the slopes, eaves too. dry: nothing past the upright sides
const bellyOf = (sh, run, make, dry = false) => by(sh, `belly${dry}${JSON.stringify(run)}`, () => filled(make, make(plain(sh, { ...(dry ? Object.fromEntries(linesUnder(sh).filter((s) => !s.meets && s.S.eave == null).map((s) => [s.key, { p: s.S.p, over: 0 }])) : {}), ...Object.fromEntries(Object.entries(run).map(([k, over]) => [k, { p: null, over }])) }, { thick: 0, layers: undefined }))));
// a roof whose sides fall in is made upside down (slope.js, laid): what is solid of it lies over its slopes. Under them is all the rest, down to an inch below its valley
const filled = (make, m) => { if (!good(m) || !m.rise) return good(m); const B = box(m), all = column(shadow(m), B.lo[2] - 1, B.hi[2], make)[0], r = all && minus(all, [m]); if (!good(r)) return null; const faces = {}; for (const t of r.t) if (!(t.s in faces)) { const f = r.from?.[t.s]; faces[t.s] = f?.[0] ? { ...m.faces?.[f[1]] } : { k: 'near' }; } return { v: r.v, t: r.t, faces }; };
// The room of a roof: what is under its slopes inside its outline. Below that, where it rests on walls, the house down to the floor. Nothing below the slopes where it is carried on into another roof
// A roof that stands on another (slope.stands: a dormer) has no house below it. Its room starts at the top of its walls, and below that it is a well through the roof it stands on. Both only between its walls: under those the other roof goes on
const roomOf = (sh, run, make) => by(sh, `room${JSON.stringify(run)}`, () => {
  const m = bellyOf(sh, run, make); if (!m) return null; const B = box(m), R = outlines(sh, run), on = sh.slope.stands; if (on) { const z = frameOf(sh).o[2], a = column(union([...wellOf(sh), ...difference(R, outlines(sh))].map((r) => (ringArea(r) < 0 ? [...r].reverse() : r))), z, B.hi[2] + 1, make).map((c) => common(m, c)).filter(good); return a.length ? [...a, ...column(wellOf(sh), z - on.h - 50, z + 0.01, make)] : null; } const up = column(R, B.lo[2] - 1, B.hi[2] + 1, make)[0], a = up && good(common(m, up)); if (!a) return null; if (!sh.slope.on?.length || B.lo[2] < 0.5) return [a];
  return [a, ...column(outlines(sh), 0, B.lo[2] + 0.01, make)];
});
// between the walls of a dormer: its outline, in from every side but the one that runs into the slope
const wellOf = (sh) => { const L = linesUnder(sh).filter((l) => !l.ring), t = sh.slope.stands.wall || 0, r = outward(L.map((l) => l.a), L.map((l) => (l.meets ? 0 : -t))); return r ? [r] : []; };
const raise = (m, d) => (Math.abs(d) < 1e-9 ? m : by(m, `up${d}`, () => ({ v: m.v.map(([x, y, z]) => [x, y, z + d]), t: m.t })));

// A side that cannot be carried on: is there something of its end to be seen over the roofs beside it? Then it is an end of its own
function ends(sh, side, J, make) {
  const m = bellyOf(sh, {}, make), B = m && box(m); if (!m) return { run: 0 }; const cut = column([strip(side, -1, -0.01)], B.lo[2] - 1, B.hi[2] + 1, make).map((c) => common(c, m)).filter(good).map((q) => ({ v: q.v.map(([x, y, z]) => [x + side.o[0] * 1.02, y + side.o[1] * 1.02, z]), t: q.t })), rooms = J.flatMap((o) => roomOf(o, {}, make) || []);
  return cut.some((q) => { const D = minus(q, rooms); return good(D) && volume(D) > side.l; }) ? { run: 0, open: true, J } : { run: 0, J };
}
// How far a side that meets has to go on until its end is hidden: { run }, or { run: 0, open: true } if that never happens
function runIn(sh, side, others, make) {
  const near = strip(side, 0, 3), J = others.filter((o) => Math.abs(area(intersect([near], union(outlines(o))))) > side.l * 0.5); if (!J.length) return { run: 0 };
  // roofs on no walls of their own that lie higher than all of its end (a flat roof over an entrance): it ends under them, at the wall there. There is no slope for it to run into
  { const m = bellyOf(sh, {}, make), z = m ? Math.max(-Infinity, ...m.v.filter((p) => Math.abs((p[0] - side.a[0]) * side.o[0] + (p[1] - side.a[1]) * side.o[1]) < 0.5).map((p) => p[2])) : Infinity; if (J.every((o) => !o.slope.on?.length && !o.slope.stands && frameOf(o).o[2] >= z - 0.01)) return { run: 0, J }; }
  // as far as the farthest of them goes
  const out = (p) => (p[0] - side.a[0]) * side.o[0] + (p[1] - side.a[1]) * side.o[1], far = Math.max(...J.flatMap((o) => outlines(o)[0].map(out))) + 12; let L = far, ext = bellyOf(sh, { [side.key]: L }, make);
  // round a corner of the house it cannot go on for longer than the side beside it, or the outline would turn over
  if (!ext) { const A = linesUnder(sh).filter((l) => l.ring === side.ring), k = A.indexOf(side), n = A.length; L = Math.min(...[A[(k + 1) % n], A[(k + n - 1) % n]].map((l) => Math.max(out(l.a), out(l.b))).filter((x) => x > 1)) - 1; if (L > 24 && L < far) ext = bellyOf(sh, { [side.key]: L }, make); }
  if (!ext) return ends(sh, side, J, make);
  const all = union(J.flatMap((o) => outlines(o))), R = intersect(intersect(outlines(sh, { [side.key]: L }), [strip(side, 0, L)]), all), B = box(ext), col = column(R, B.lo[2] - 1, B.hi[2] + 1, make); if (!col.length) return { run: 0 };
  const thick = (o) => o.slope.thick || 0, rooms = J.flatMap((o) => roomOf(o, {}, make) || []), tops = J.flatMap((o) => (roomOf(o, {}, make) || []).map((m) => raise(m, thick(o)))), up = Math.max(0, thick(sh) - Math.min(...J.map(thick))) - FINE;
  // how far the slopes, moved up by this much, are seen from the side they come from
  const seen = (up) => {
    let run = 0; for (const c of col) {
      const E = common(raise(ext, up), c); if (!good(E)) continue; const D = minus(E, rooms); if (!good(D)) continue;
      const own = D.t.map((_, i) => i), top = (i) => { while (own[i] !== i) i = own[i] = own[own[i]]; return i; }, edge = new Map(); D.t.forEach((t, i) => { for (let k = 0; k < 3; k++) { const a = t[k], b = t[(k + 1) % 3], q = a < b ? `${a},${b}` : `${b},${a}`; if (edge.has(q)) own[top(i)] = top(edge.get(q)); else edge.set(q, i); } });
      const G = new Map(); D.t.forEach((t, i) => { const k = top(i); if (!G.has(k)) G.set(k, []); G.get(k).push(t); }); for (const T of G.values()) { const P = T.flat().map((i) => out(D.v[i])); if (Math.min(...P) <= 0.05 && Math.max(...P) > 0.05) run = Math.max(run, Math.max(...P)); }
    } return run;
  };
  // one that is thicker than the roof it runs into goes on until its top is hidden too, unless that is far away: then it ends in a step
  let run = seen(-FINE); if (up > 0) { const far = seen(up); if (far - run <= STEP) run = far; }
  if (run > L - 13) return { run: 0, open: true, J };      // it comes out on the other side
  // Past the side it may not stand free over the other roofs: an upright end of its own, or its eave, would be open there. What is further off than it goes (behind the ridge of a higher roof) is not built at all
  if (run > 0.5) for (const c of col) { const E = common(ext, c), D = good(E) && minus(E, tops); if (!good(D)) continue; for (const t of D.t) { const P = t.map((i) => D.v[i]), [a, b, q] = P, X = P.map(out), x = Math.max(...X); if (x < 0.5 || Math.min(...X) > run + 1 || D.from?.[t.s]?.[0] !== 0) continue; const n = (b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]), z = P.map((p) => p[2]); if (Math.abs(n) < 1e-6 ? Math.max(...z) - Math.min(...z) > 0.5 && P.some((p) => out(p) < run - 1) : n < -1) return { run: 0, open: true, J }; } }
  return { run: run ? run + 1 : 0, J };
}
const strip = (s, x0, x1, w = 0) => { const d = [(s.b[0] - s.a[0]) / s.l, (s.b[1] - s.a[1]) / s.l], P = (p, t, x) => [p[0] + d[0] * t + s.o[0] * x, p[1] + d[1] * t + s.o[1] * x], r = [P(s.a, -w, x0), P(s.b, w, x0), P(s.b, w, x1), P(s.a, -w, x1)]; return ringArea(r) < 0 ? r.reverse() : r; };

// ---------- all of them ----------
// list: shapes. make: solidOf (solids.js). { parts: Map(id -> its finished mesh), run: Map(id -> { side: how far it goes on }), rooms: Map(id -> [solid...]), open: Map(id -> [side...]), notes: [{ id, say }], wrong,
// underAt(x, y): how high the underside of the lowest roof over a point is, or null }. A roof that touches no other keeps the very mesh it has alone
const done = new Map();
export function roofsOf(list, make) {
  const L = list.filter(joins).map((sh) => ({ sh, id: sh.id, z: frameOf(sh).o[2] })), key = `${READY}|${L.map((q) => uid(q.sh))}`, had = done.get(key); if (had) return had; const r = solve(L, make); if (done.size > 60) done.delete(done.keys().next().value); done.set(key, r); return r;
}
function solve(L, make) {
  const out = { parts: new Map(), run: new Map(), rooms: new Map(), open: new Map(), notes: [], wrong: [], group: new Map() };
  for (const q of L) { q.solo = make(q.sh); if (!good(q.solo)) q.bad = true; } const live = L.filter((q) => !q.bad); out.underAt = (x, y) => { let z = null; for (const m of out.parts.values()) { const u = under(m, x, y); if (u != null && (z == null || u < z)) z = u; } return z; };
  for (const q of live) { out.parts.set(q.id, q.solo); q.run = {}; q.into = {}; } if (!READY || !live.length) { for (const q of live) { out.run.set(q.id, {}); out.rooms.set(q.id, []); } return out; }
  // who comes first where two sheets are in one place: the higher one, then the one that does not run into the other, then the larger
  const meets = (q) => linesUnder(q.sh).filter((s) => s.meets); for (const q of live) { q.M = meets(q); q.area = Math.abs(ringArea(outlines(q.sh)[0])); } live.sort((a, b) => b.z - a.z || a.M.length - b.M.length || b.area - a.area || (a.id < b.id ? -1 : 1));
  const wide = (q) => { const b = box(q.solo); return { lo: b.lo.map((x) => x - 1), hi: b.hi.map((x) => x + 1) }; };
  // a pair that runs into each other: only the later one is carried on
  live.forEach((q, i) => { const open = [], on = q.sh.slope.stands?.on, O = live.filter((o) => o !== q && o.sh.slope.stands?.on !== q.id && (o.id === on || !(o.M.length && live.indexOf(o) > i))).map((o) => o.sh); for (const s of q.M) { const r = by(q.sh, `run${s.key}|${O.map(uid)}`, () => runIn(q.sh, s, O, make)); if (r.open) open.push(s.key); q.run[s.key] = r.run; q.into[s.key] = r.J || []; }
    if (open.length) { out.open.set(q.id, open); out.notes.push({ id: q.id, say: REACHES }); } out.run.set(q.id, q.run); q.over = Object.fromEntries(q.M.map((s) => [s.key, open.includes(s.key) ? q.sh.slope.rake ?? (q.sh.slope.over || 0) : q.run[s.key]]));
    const far = q.M.filter((s) => q.run[s.key]), B = box(q.solo), key = `${JSON.stringify(q.over)}|${far.map((s) => q.into[s.key].map(uid))}`; q.room = [...(roomOf(q.sh, q.run, make) || [])];
    // Where it is carried on, it is there only over the roofs it runs into: its eaves end at the wall. What the roof has there anyway (a part of the wall that goes on past the house, another leg of it) stays. And what is under it there is opened through the whole thickness of those roofs
    for (const s of far) q.room.push(...by(q.sh, `under${s.key}|${key}`, () => { const J = q.into[s.key], t = Math.max(...J.map((o) => (o.slope.thick || 0) * 1.5)); return t && q.room.length ? column(intersect(intersect(outlines(q.sh, q.run), [strip(s, 0, q.run[s.key])]), union(J.flatMap((o) => outlines(o)))), box(q.room[0]).lo[2] - t, box(q.room[0]).lo[2] + 0.01, make) : []; }));
    q.sheet = !q.M.some((s) => q.over[s.key]) ? q.solo : by(q.sh, `whole|${key}`, () => { const m = good(sheetOf(q.sh, q.over, make)); if (!m) return q.solo; const no = far.flatMap((s) => column(difference([strip(s, 0, q.run[s.key] + 5, 600)], union([...far.flatMap((f) => q.into[f.key]).flatMap((o) => outlines(o)), ...shadow(q.solo)])), B.lo[2] - 1, box(m).hi[2] + 1, make)); if (!no.length) return m; const r = minus(m, no); if (r.say) return m; const faces = {}; for (const t of r.t) if (!(t.s in faces)) { const f = r.from[t.s]; faces[t.s] = f[0] ? { k: 'cut', by: null, of: 'end' } : { ...m.faces?.[f[1]] }; } return { v: r.v, t: r.t, faces }; });
    // A dormer runs into one slope. Past the hip or the ridge of that slope it is deep inside the roof, and nothing of it belongs there: without this a sliver of it would lie in the thickness of the next slope
    const base = q.sh.slope.stands && far.length && live.find((o) => o.id === q.sh.slope.stands.on); if (base) { const r = by(q.sh, `slope|${key}|${uid(base.sh)}`, () => { const s = far[0], f = [0, 1].map((k) => (s.a[k] + s.b[k]) / 2 - s.o[k]), at = slopeAt(base.solo, ...f), P = at && outlines(q.sh, q.run), own = at && union(upperOf(base.solo).filter((x) => x.key === at.key).map((x) => x.P)), past = at ? difference(P, own).filter((x) => Math.abs(ringArea(x)) > 1) : []; if (!past.length) return null; const A = column(difference([strip(far[0], 0, q.run[far[0].key] + 5, 600)], own), B.lo[2] - 60, box(q.sheet).hi[2] + 1, make), top = roomOf(base.sh, base.run || {}, make) || [];
      if (A.some((c) => { const E = good(common(q.sheet, c)), D = E && minus(E, [...top, base.solo]); return good(D) && volume(D) > 1; })) return null; const sheet = minus(q.sheet, A); if (!good(sheet)) return null; const faces = {}; for (const t of sheet.t) if (!(t.s in faces)) { const g = sheet.from[t.s]; faces[t.s] = g[0] ? { k: 'cut', by: null, of: 'end' } : { ...q.sheet.faces?.[g[1]] }; } return { sheet: { v: sheet.v, t: sheet.t, faces }, room: q.room.map((m) => (meet(box(m), box(A[0])) || A.length > 1 ? minus(m, A) : m)).filter(good) }; }); if (r) { q.sheet = r.sheet; q.room = r.room; } }
    out.rooms.set(q.id, q.room); });
  live.forEach((q, i) => {
    const B = box(q.sheet), O = live.filter((o) => o !== q && (o.room.some((m) => meet(box(m), B)) || meet(box(o.sheet), B))); if (!O.length) { out.parts.set(q.id, q.sheet); return; } out.group.set(q.id, O.map((o) => o.id));
    const k = `part|${JSON.stringify(q.over)}|${O.map((o) => `${uid(o.sh)}${JSON.stringify(o.over)}${live.indexOf(o) < i ? '<' : '>'}`)}`; const p = by(q.sh, k, () => {
      const cuts = [], put = (m, tell) => { if (m && meet(box(m), B)) cuts.push({ m, tell }); };
      for (const o of O) { for (const m of o.room) put(m, { k: 'cut', by: o.id, of: 'room' }); if (live.indexOf(o) < i) put(o.sheet, { k: 'cut', by: o.id, of: 'sheet' }); for (const m of [...eavesUnder(o, q, make), ...eaveCarried(o, q, make), ...eaveBeside(o, q, make)]) put(m, { k: 'cut', by: o.id, of: 'room' }); }
      if (!cuts.length) return q.sheet; const r = minus(q.sheet, cuts.map((c) => c.m)); if (r.say) return { say: r.say }; const faces = {}; for (const t of r.t) if (!(t.s in faces)) { const f = r.from[t.s]; faces[t.s] = f[0] ? { ...cuts[f[0] - 1].tell, top: cuts[f[0] - 1].m.faces?.[f[1]]?.part === 0 && cuts[f[0] - 1].m.faces?.[f[1]]?.edge != null, s: f[1] } : { ...q.sheet.faces?.[f[1]] }; } return { v: r.v, t: r.t, faces };
    }); if (p.say) out.wrong.push({ id: q.id, say: `it could not be fitted to the roofs beside it: ${p.say}` }); else out.parts.set(q.id, p);
  });
  return out;
}
// Where the eaves of two roofs run into each other at an inside corner, the one below ends at the other. Only where both are at one height, or the other one starts lower: under a higher eave a low roof goes on to the wall
function eavesUnder(o, q, make) {
  const E = (x) => { const L = linesUnder(x.sh).filter((s) => s.S.eave != null).map((s) => x.z + s.S.eave); return L.length ? [Math.min(...L), Math.max(...L)] : null; }, a = E(o), b = E(q); if (!a || !b || a[1] - a[0] > 0.01 || a[0] > b[0] + 0.5) return [];
  return by(o.sh, `eaves${JSON.stringify(o.run)}|${uid(q.sh)}${JSON.stringify(q.run)}`, () => { const m = bellyOf(o.sh, o.run, make, true); if (!m || !meet(box(m), box(q.sheet))) return []; const B = box(m), r = minus(m, [...column(union([...outlines(q.sh, q.run), ...outlines(o.sh, o.run)]), B.lo[2] - 1, B.hi[2] + 1, make)]); return good(r) ? [r] : []; });
}
// Where a roof carries on from the eave of another (a shed behind a house), that eave is not seen any more: under the gable overhang of the one that carries on there would be a stub of it left
function eaveCarried(o, q, make) {
  return o.M.flatMap((s) => { if (!(o.into[s.key] || []).includes(q.sh)) return []; return by(o.sh, `carried${s.key}|${JSON.stringify(o.run)}|${uid(q.sh)}`, () => {
    const m = bellyOf(o.sh, o.run, make); if (!m) return []; const top = Math.max(...m.v.filter((p) => Math.abs((p[0] - s.a[0]) * s.o[0] + (p[1] - s.a[1]) * s.o[1]) < 0.1 + (o.run[s.key] || 0)).map((p) => p[2])), l = linesUnder(q.sh).find((l) => l.S.eave != null && l.o[0] * s.o[0] + l.o[1] * s.o[1] < -0.999 && Math.abs((l.a[0] - s.a[0]) * s.o[0] + (l.a[1] - s.a[1]) * s.o[1]) < 1.5); if (!l || Math.abs(top - q.z - l.S.p.find((x) => x[1] != null)[0]) > 12) return [];
    const wide = Math.max(0, ...linesUnder(o.sh).filter((x) => !x.meets && x.S.eave == null).map((x) => x.S.over)); return wide ? column([strip(s, -l.S.over - 1, 0, wide)], box(m).lo[2] - 1, box(m).hi[2] + 1, make).map((c) => common(c, m)).filter(good) : []; }); });
}
// Where a roof is drawn on into the house, and one of its walls is there the gable wall of another roof, its eave would run on along that wall with no roof behind it: it ends where that wall begins
function eaveBeside(o, q, make) {
  return by(o.sh, `beside${JSON.stringify(o.run)}|${uid(q.sh)}`, () => linesUnder(q.sh).filter((l) => !l.ring && !l.meets && l.S.over > 0.05).flatMap((l) => linesUnder(o.sh).filter((m) => !m.ring && !m.meets && m.S.eave == null && l.o[0] * m.o[0] + l.o[1] * m.o[1] > 0.9999 && Math.abs((m.a[0] - l.a[0]) * l.o[0] + (m.a[1] - l.a[1]) * l.o[1]) < 1.5).flatMap((m) => {
    const d = [(l.b[0] - l.a[0]) / l.l, (l.b[1] - l.a[1]) / l.l], t = (p) => (p[0] - l.a[0]) * d[0] + (p[1] - l.a[1]) * d[1], P = [t(m.a), t(m.b)], a = Math.max(-(l.S.over + 60), Math.min(...P)), b = Math.min(l.l + l.S.over + 60, Math.max(...P)); if (Math.min(b, l.l) - Math.max(a, 0) < 1) return []; const at = (x) => [l.a[0] + d[0] * x, l.a[1] + d[1] * x], w = l.S.over + 1, S = strip({ a: at(a), b: at(b), l: b - a, o: l.o }, 0.01, w);
    return (o.room || []).flatMap((r) => { const B = box(r); return column([S], B.lo[2] - 1, B.hi[2] + 1, make).map((c) => common(c, { v: r.v.map(([x, y, z]) => [x + l.o[0] * w, y + l.o[1] * w, z]), t: r.t })).filter(good); }); })));
}
// how high the underside of a roof is over a point of the plan (inches), or null
export function under(m, x, y) {
  let z = null; for (const t of m.t) { const f = m.faces?.[t.s]; if (f?.k !== 'side' || f.part !== 1 || f.edge == null) continue; const [a, b, c] = t.map((i) => m.v[i]), D = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); if (Math.abs(D) < 1e-9) continue; const u = ((x - a[0]) * (c[1] - a[1]) - (y - a[1]) * (c[0] - a[0])) / D, v = ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / D; if (u < -1e-9 || v < -1e-9 || u + v > 1 + 1e-9) continue; const h = a[2] + u * (b[2] - a[2]) + v * (c[2] - a[2]); if (z == null || h < z) z = h; }
  return z;
}
// the slope over a point: { key: its side, step, z: how high its upper face is }, or null
export function slopeAt(m, x, y) {
  let best = null; for (const t of m.t) { const f = m.faces?.[t.s]; if (f?.k !== 'side' || f.part !== 0 || f.edge == null) continue; const [a, b, c] = t.map((i) => m.v[i]), D = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); if (D < 1e-6) continue; const u = ((x - a[0]) * (c[1] - a[1]) - (y - a[1]) * (c[0] - a[0])) / D, v = ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / D; if (u < -1e-7 || v < -1e-7 || u + v > 1 + 1e-7) continue; const z = a[2] + u * (b[2] - a[2]) + v * (c[2] - a[2]); if (!best || z > best.z) best = { key: sideKey(f.ring, f.edge), step: f.step || 0, z }; }
  return best;
}
// the triangles of its upper face, on the ground, each with the side it belongs to
const upperOf = (m) => by(m, 'upper', () => m.t.flatMap((t) => { const f = m.faces?.[t.s]; if (f?.k !== 'side' || f.part !== 0 || f.edge == null) return []; const P = t.map((i) => m.v[i].slice(0, 2)); return ringArea(P) > 1e-6 ? [{ key: sideKey(f.ring, f.edge), P }] : []; }));
export { bellyOf, outlines, column, strip, HIGH };
