// stairwalls.js: a wall that ends under a stair (2026-12-24). docs/geometry/STAIRS.md, section 5.
//
// A wall that says so (`under: true`, one tap on the card of the stair it stands in) ends half an inch under whatever stair of its level passes over it: under a sloping or stepped underside, a landing, a string, a side
// wall, a free line. As a wall under a roof rises to the roof's underside, only the other way round. Nothing is stored but that word: what is left of the wall is worked out from the stair as it stands, so the wall is whole
// again as soon as the stair moves away. carve.js takes the room over the underside out of those walls like any other cut, and so 3D, plan, section, elevation and IFC have the very same wall.
// Without that word a wall in a stair stays as it is drawn, and analyze.js says that it stands in the stair, as ever.
import { layoutOf, plan, CELL } from './stairline.js';
import { bar, slabOf, lowOf } from './stairparts.js';
import { stairMesh, overlapArea } from './stairs.js';
import { bodies } from './staircheck.js';
import { joined, READY } from './csg.js';
import { centerline, wallT } from './walls.js';
import { closedIn } from './clearfloor.js';

export const JOINT = 0.5, TALL = 12;      // in: the joint between the wall and the stair; a wall that would be lower than this everywhere does not end under the stair, it only stops at it
const TOP = 1200, mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k], keep = (m, k, v, most) => { if (m.size >= most) m.delete(m.keys().next().value); m.set(k, v); return v; };

// ---------- the stair as it was last planned ----------
// carve.js has the drawing, not how high the storey is: whoever plans a stair (stairdraw.js) leaves the plan here
const known = new WeakMap(), alike = new Map(), said = (st) => JSON.stringify(st);
export const planKept = (st, pl) => { known.set(st, pl); const k = said(st); alike.delete(k); keep(alike, k, pl, 200); return pl; };
const planOf = (st) => known.get(st) || alike.get(said(st));      // the same stair in a copy of the drawing

// ---------- all the room from the underside of a stair upwards ----------
// a run of sections, each upright: from the point a to b in the plan, its foot za to zb high
function strip(S) {
  const v = [], t = []; for (const { a, b, za, zb } of S) v.push([...a, za], [...a, TOP], [...b, TOP], [...b, zb]); const m = S.length - 1;
  for (let i = 0; i < m; i++) for (let j = 0; j < 4; j++) { const p = i * 4 + j, q = i * 4 + (j + 1) % 4; t.push([p, q, q + 4], [p, q + 4, p + 4]); } t.push([0, 2, 1], [0, 3, 2], [4 * m, 4 * m + 1, 4 * m + 2], [4 * m, 4 * m + 2, 4 * m + 3]); return { v, t };
}
const facing = (m) => { let q = 0; for (const [a, b, c] of m.t) { const [A, B, C] = [m.v[a], m.v[b], m.v[c]]; q += A[0] * (B[1] * C[2] - B[2] * C[1]) - A[1] * (B[0] * C[2] - B[2] * C[0]) + A[2] * (B[0] * C[1] - B[1] * C[0]); } return q < 0 ? { v: m.v, t: m.t.map(([a, b, c]) => [a, c, b]) } : m; };
const parted = (L, n) => { const out = []; for (let i = 0; i < L.length - 1; i += n) out.push(L.slice(i, i + n + 1)); return out; };      // in short pieces: a spiral comes round over itself
function pieces(pl) {
  // drawn in blocks in 3D, such a stair is a slab with a smooth underside in IFC: the wall ends under both
  if (!pl.build) return (pl.body === 'beam' || pl.body === 'solid' ? [pl.body] : pl.frames ? ['solid', 'blocks'] : ['blocks']).flatMap((body) => stairMesh({ ...pl, body })).map((p) => { const m = p.v.length / 2, more = JOINT + (pl.frames ? 0 : pl.R); return { v: p.v.map((q, i) => [q[0], q[1], i < m ? q[2] - more : TOP]), t: p.t }; });
  const lay = layoutOf(pl), { M } = lay, out = [];
  for (const fl of lay.flights) {
    const end = fl.L + fl.e, low = M.stepped ? lowOf(lay, fl) : fl.under, th = (M.rt + M.waist) / CELL, C = M.stepped ? [0, ...fl.ts.map((t) => t + th), end].filter((t) => t <= end) : [0, ...fl.ts.slice(1), end], twist = fl.bits.some((b) => b.f.c || b.f.line || b.f.half.same === false) ? 4 : 1;
    for (const q of parted(C.filter((t, i) => !i || t - C[i - 1] > 1e-6), 6)) out.push(bar(fl.edge, fl.st, q.slice(1).map((b, i) => { const a = q[i], z = low((a + b) / 2) - JOINT; return { a, b, lo: M.stepped ? z : (t) => low(t) - JOINT, hi: TOP }; }), M.stepped ? 1 : twist));
    if (M.strings && fl.last) out.push(bar(fl.edge, fl.st, [{ a: fl.L, b: end, lo: fl.top - M.tt - 7.25 - JOINT, hi: TOP }]));      // its trimmer
    if (!fl.k) out.push(bar(fl.edge, fl.st, [{ a: -M.nose / CELL - 0.01, b: 0.02, lo: -JOINT, hi: TOP }]));      // the first nosing stands out in front of the first riser
  }
  for (const l of lay.lands) out.push(slabOf(l.ring, (M.strings ? l.top - M.tt - 6 : M.stepped ? Math.max(0, l.top - M.tt - M.waist) : Math.max(0, l.level)) - JOINT, TOP));
  for (const p of lay.poles) out.push(slabOf(Array.from({ length: 48 }, (_, j) => [p.at[0] + p.r * Math.cos(Math.PI * j / 24), p.at[1] + p.r * Math.sin(Math.PI * j / 24)]), -JOINT, TOP));
  for (const w of [...'lr'].flatMap((x) => [lay.side[x], lay.wing[x], lay.side[`string-${x}`]]).filter(Boolean)) {
    const Q = (w.spec ? plan(w) : w.N.map((q) => ({ ...q, a: q.i, b: q.o }))).map((q) => { const d = [q.o[0] - q.i[0], q.o[1] - q.i[1]], l = Math.hypot(...d) || 1, wide = ((q.b[0] - q.a[0]) * d[0] + (q.b[1] - q.a[1]) * d[1]) / l, c = mix(q.a, q.b, 0.5), h = Math.max(wide, 0.01) / 2; return { q, a: [c[0] - d[0] / l * h, c[1] - d[1] / l * h], b: [c[0] + d[0] / l * h, c[1] + d[1] / l * h] }; }), m = w.under.fan ? 4 : 1;      // beside a corner it climbs across the wall too (stairline.js, squareUnder)
    for (let k = 0; k < m; k++) for (const S of parted(Q, 8)) out.push(strip(S.map(({ q, a, b }) => ({ a: mix(a, b, k / m), b: mix(a, b, (k + 1) / m), za: w.under(q, k / m) - JOINT, zb: w.under(q, (k + 1) / m) - JOINT }))));
  }
  // a handrail that hangs out over the edge of the steps, with what holds it
  for (const r of [...'lr'].map((x) => lay.rail[x]).filter((r) => r && (r.inn ?? 0) * CELL < r.P.w / 2 + 1)) { const f = (r.P.w / 2 + 1) / CELL, z = r.P.h + 5, L = r.hold === 'top' ? r.N : r.N.filter((n) => n.s >= r.marks[0].s0 - 1e-6 && n.s <= r.marks[r.marks.length - 1].s1 + 1e-6); for (const S of parted(L, 8)) out.push(strip(S.map((n) => ({ a: [n.o[0] - n.n[0] * f, n.o[1] - n.n[1] * f], b: [n.o[0] + n.n[0] * f, n.o[1] + n.n[1] * f], za: r.z(n.s) - z, zb: r.z(n.s) - z })))); }
  return out.filter(Boolean);
}
// that room as one solid, inches in the space of its level, where it is near these walls: only what a wall can touch is joined, so that a stair can be pulled about over it. null: it cannot be made, or none is near
const boxOf = (P, more = 0) => [0, 1].flatMap((k) => { let a = Infinity, b = -Infinity; for (const p of P) { if (p[k] < a) a = p[k]; if (p[k] > b) b = p[k]; } return [a - more, b + more]; }), near = (a, b) => a[0] < b[1] && b[0] < a[1] && a[2] < b[3] && b[2] < a[3], boxAt = (w) => boxOf(centerline(w), wallT(w) + 0.5);
// Where the edge of a stair is level with a face of such a wall, the cut would end on that face and leave a skin of no thickness standing there (27 Dec 2026). So what lies in the face goes a hair past it, out of the wall:
// a wall the stair stands over is cut right through, and one it only stands beside is not touched
const LEVEL = 0.02, HAIR = 0.06, facesOf = (W) => W.flatMap((w) => { const P = centerline(w); if (P.length !== 2) return []; const [a, b] = P, l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (!l) return []; const n = [(b[1] - a[1]) / l, (a[0] - b[0]) / l], d = (n[0] * a[0] + n[1] * a[1]) * CELL, h = wallT(w) * CELL / 2; return [{ n, d: d + h }, { n: [-n[0], -n[1]], d: h - d }]; });
const past = (v, F) => v.map((p) => { let q = p; for (const { n, d } of F) if (Math.abs(n[0] * p[0] + n[1] * p[1] - d) < LEVEL) q = [q[0] + n[0] * HAIR, q[1] + n[1] * HAIR, q[2]]; return q; });
const parts = new Map(), solids = new Map();
function roomOver(st, pl, W) {
  const k = `${said(st)}|${pl.n * pl.R}|${pl.slab}`, B = W.map(boxAt); let P = parts.get(k); if (!P) { P = []; try { P = pieces(pl).filter((p) => !p.say && p.t.length).map((p) => ({ m: facing({ v: p.v.map(([x, y, z]) => [x * CELL, y * CELL, z]), t: p.t }), box: boxOf(p.v) })); } catch (e) { console.warn(e); } keep(parts, k, P, 40); }
  const on = P.flatMap((p, i) => (B.some((b) => near(p.box, b)) ? [i] : [])), F = facesOf(W), at = `${k}|${on}|${JSON.stringify(F)}`; if (!on.length) return null; if (solids.has(at)) return solids.get(at);
  const j = joined(on.map((i) => P[i].m)), m = j.say ? null : { v: past(j.v, F), t: j.t.map((q) => { const r = [q[0], q[1], q[2]]; r.s = 1; return r; }), faces: {} }; if (!m) console.warn(j.say); return keep(solids, at, m, 80);
}
// Does a wall go under this stair, or does it only stand beside it? Under it, somewhere, lies the whole thickness of the wall; a wall beside it that the stair was put a few inches into never does, and is never cut (2026-12-27)
const inRing = ([x, y], r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [a, b] = r[i], [p, q] = r[j]; if ((b > y) !== (q > y) && x < ((p - a) * (y - b)) / (q - b) + a) c = !c; } return c; };
export function goesUnder(w, pl) {
  const P = centerline(w), t = wallT(w) / 2 - 0.02, R = pl.outline, B = boxOf(R); for (let i = 1; i < P.length; i++) { const a = P[i - 1], d = [P[i][0] - a[0], P[i][1] - a[1]], L = Math.hypot(...d); if (L < 1e-9) continue; const n = [-d[1] / L * t, d[0] / L * t], m = Math.max(1, Math.ceil(L * 2));
    for (let k = 0; k <= m; k++) { const x = a[0] + d[0] * k / m, y = a[1] + d[1] * k / m; if (x > B[0] && x < B[1] && y > B[2] && y < B[3] && inRing([x + n[0], y + n[1]], R) && inRing([x - n[0], y - n[1]], R)) return true; } } return false;
}
// ---------- for carve.js ----------
// what the stairs of a level take out of the walls that end under them, as cuts: [{ id: the stair, mesh, only: [those walls] }]
const NONE = [];
export function stairCuts(state) {
  const W = Object.values(state?.walls || {}).filter((w) => w.under); if (!W.length || !READY) return NONE;
  return Object.values(state.stairs || {}).flatMap((st) => { const pl = planOf(st); if (!pl || pl.lift || pl.say || pl.draft || !pl.steps) return []; const B = boxOf(pl.outline, 2), on = W.filter((w) => near(boxAt(w), B) && goesUnder(w, pl)), mesh = on.length && roomOver(st, pl, on); return mesh ? [{ id: st.id, mesh, only: on.map((w) => w.id) }] : []; });
}
// ---------- for the check and the card ----------
// a wall that ends under this stair does not stand in it, unless what is over the stair's underside could not be worked out
export const endsUnder = (state, id, pl) => !!state.walls?.[id]?.under && !pl.say && !pl.draft && stairCuts(state).some((c) => c.id === pl.id && c.only.includes(id));
// a wall with nothing but the open air along one of its sides holds the house up and keeps the rain out: it is not to end under a stair
function outer(geo, g) { const H = closedIn(geo).holes, P = g.P; if (!H.length) return false; let L = 0, out = [0, 0]; for (let i = 1; i < P.length; i++) { const a = P[i - 1], d = [P[i][0] - a[0], P[i][1] - a[1]], l = Math.hypot(...d); if (l < 1e-9) continue; const m = Math.max(1, Math.ceil(l)), o = g.t / 2 + 0.3; for (let k = 0; k < m; k++) { const s = (k + 0.5) / m, p = [a[0] + d[0] * s, a[1] + d[1] * s]; L++; [1, -1].forEach((z, j) => { const q = [p[0] - d[1] / l * o * z, p[1] + d[0] / l * o * z]; if (!H.some((h) => inRing(q, h.r))) out[j]++; }); } } return out.some((n, j) => n > L * 0.6 && out[1 - j] < L * 0.4); }
// what the card of a stair offers where walls stand in it: { t, op }, for those walls that have room under it somewhere and can be ended there, or null
export function underOffer(state, geo, pl) {
  if (!pl?.steps || pl.say || pl.lift || !geo || !READY) return null; const low = bodies(pl.build || pl.body === 'solid' ? pl : { ...pl, body: 'solid', soffit: pl.soffit ?? pl.R + 6 * Math.sqrt(1 + (pl.R / pl.T) ** 2) }).filter((b) => b.lo > TALL);
  let L = [...geo.walls].filter(([id, g]) => { const w = state.walls[id]; return w && !w.kind && !w.lock && !w.under && !outer(geo, g) && goesUnder(w, pl) && overlapArea(g.rings, pl.outline) > 0.02 && low.some((b) => overlapArea(g.rings, b.poly) > 0.02); }).map(([id]) => id);
  const then = { ...state, walls: { ...state.walls, ...Object.fromEntries(L.map((id) => [id, { ...state.walls[id], under: true }])) } }; L = L.length ? L.filter((id) => endsUnder(then, id, pl)) : L; if (!L.length) return null;
  const t = L.length > 1 ? 'End the walls under the stair' : 'End the wall under the stair', ops = L.map((id) => ({ t: 'editWall', id, set: { under: true }, carry: false, label: 'A wall ends under a stair' })); return { t, op: ops.length > 1 ? { t: 'batch', ops, label: 'Walls end under a stair' } : ops[0] };
}
// the height of a wall as its card says it, and what was typed there: "to the slab, or a stair" ends it under a stair, any other height does not
export const heightText = (w, say) => `${w.height == null ? 'to the slab' : say(w.height)}${w.under ? ', or a stair' : ''}`;
export const heightSet = (t) => (/stair/i.test(t) ? { t: t.replace(/,?\s*(or|under)?\s*(a|the)?\s*stairs?\s*$/i, ''), under: true } : { t, under: null });
