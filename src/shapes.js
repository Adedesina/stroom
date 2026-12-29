// shapes.js: shapes as data (docs/geometry/SHAPES.md). What a shape may be, said in plain words when it may not; how one is moved, turned and
// mirrored; the ground it covers. No solids are made here (solids.js does that) and nothing here knows what a shape is for.
//
// A shape in a state is never changed in place: every edit puts a new object there. So the copy of a state that a preview works on can share the
// shapes nobody touched, and whatever was worked out for a shape can be kept by the object itself.
import { arcOf, facets } from './profile.js';
import { sideOf, sideSay } from './slope.js';

const CELL = 6, TAU = Math.PI * 2;
export const MAKES = ['extrude', 'loft', 'sweep', 'revolve'];
export const KINDS = ['mass', 'floor', 'roof', 'wall', 'column', 'beam', 'rail', 'trim', 'planter', 'bench', 'panel'];
const WORD = { mass: 'solid' };
export const wordOf = (sh) => (sh?.cut ? 'cut' : sh?.slope?.stands ? 'dormer' : WORD[sh?.as] || sh?.as || 'solid');
export const MAX_COPIES = 1000;      // as many as solids.js makes

const num = (x) => typeof x === 'number' && isFinite(x), list = (p, n) => Array.isArray(p) && p.length === n && p.every(num);
const tidy = (x) => { const r = Math.round(x); return (Math.abs(x - r) < 1e-6 ? r : Math.round(x * 1e6) / 1e6) + 0; }, fine = (x) => { const r = Math.round(x); return (Math.abs(x - r) < 1e-12 ? r : x) + 0; };
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = (a) => Math.sqrt(dot(a, a)), unit = (a) => { const l = len(a) || 1; return a.map((x) => fine(x / l)); };
export const crossed = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

// the plane a shape was drawn on, whole; n, the way it is pulled, is u x v (up, for a plane nobody turned)
export function frameOf(sh) {
  const o = sh.at?.o || [0, 0, 0], u = sh.at?.u || [1, 0, 0], v = sh.at?.v || [0, 1, 0]; return { o, u, v, n: crossed(u, v) };
}
export const inSpace = (F, a, b, d = 0) => [0, 1, 2].map((k) => F.o[k] + F.u[k] * a + F.v[k] * b + F.n[k] * d);

// ---------- what a shape may be ----------
// Only what can be told from its numbers. Whether the solid itself closes is for solids.js to say.
function outlineSay(P, what, revolve = false) {
  const pts = P?.pts; if (!Array.isArray(pts) || !pts.every((c) => c && list(c.p, 2) && (c.mid == null || list(c.mid, 2)))) return `${what} has a corner with no place`;
  if (pts.length < (pts.some((c) => c.mid) && !P.smooth ? 2 : 3)) return `${what} needs at least three corners`;
  for (let i = 0; i < pts.length; i++) { const a = pts[i].p, b = pts[(i + 1) % pts.length].p; if (Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-4) return `${what} has two corners in the same place`; }
  const F = flat(P); let area = 0; F.forEach((a, i) => { const b = F[(i + 1) % F.length]; area += a[0] * b[1] - b[0] * a[1]; });
  if (!P.smooth && Math.abs(area) / 2 < 1e-3) return `${what} has no area: its corners are in one line`;
  if (revolve && F.some((p) => p[0] < -1e-6)) return `${what} crosses the line it turns about`;
  return null;
}
export function shapeSay(sh) {
  if (!sh || typeof sh !== 'object') return 'There is no shape here';
  if (!MAKES.includes(sh.make)) return 'A shape is extruded, lofted, swept or turned';
  if (sh.as != null && !KINDS.includes(sh.as)) return `A shape cannot be a ${sh.as}`;
  if (sh.at) {
    const { o, u, v } = frameOf(sh); if (![o, u, v].every((x) => list(x, 3))) return 'The plane it was drawn on has no place';
    if (Math.abs(len(u) - 1) > 1e-3 || Math.abs(len(v) - 1) > 1e-3 || Math.abs(dot(u, v)) > 1e-3) return 'The two directions of its plane have to be at right angles';
  }
  if (sh.fill != null && (typeof sh.fill.mat !== 'string' || !sh.fill.mat || (sh.fill.down != null && (!num(sh.fill.down) || sh.fill.down < 0)))) return 'What a hollow holds needs a name, and how far below its rim it stays';
  // a loft may begin or end in a single point: an outline with one corner
  const tip = (P) => sh.make === 'loft' && Array.isArray(P?.pts) && P.pts.length === 1 && list(P.pts[0]?.p, 2);
  const say = tip(sh.profile) ? null : outlineSay(sh.profile, 'The outline', sh.make === 'revolve'); if (say) return say;
  if (sh.holes != null) { if (!Array.isArray(sh.holes)) return 'The holes have to be outlines'; for (const h of sh.holes) { const s = outlineSay(h, 'A hole', sh.make === 'revolve'); if (s) return s; } }
  if (sh.hollow != null && (sh.make !== 'extrude' || sh.slope || sh.cut || !num(sh.hollow.t) || sh.hollow.t < 0.1 || sh.holes?.length || (sh.taper ?? 1) !== 1 || sh.twist || sh.profile.pts?.some((c) => c.up || c.low))) return 'Only a shape pulled straight, with no holes, can be a shell, and it needs a thickness';
  if (sh.make === 'extrude' && sh.slope != null) {
    const q = sh.slope, ok = (x) => num(x) && x > 0; if (!num(q.pitch)) return 'The slope needs a pitch: how far it rises in 12';
    for (const x of Object.values(q.by || {})) { const say = sideSay(x); if (say) return say[0].toUpperCase() + say.slice(1); } if ([q.thick, q.over, q.rake].some((x) => x != null && (!num(x) || x < 0))) return 'The eaves and the thickness cannot be less than nothing';
    if (q.stands && (typeof q.stands.on !== 'string' || !ok(q.stands.h) || !num(q.stands.wall ?? 0) || q.stands.on === sh.id)) return 'A dormer has to say on which roof it stands, and how high its front is';
  } else if (sh.make === 'extrude') {
    if (!num(sh.h) || Math.abs(sh.h) < 0.01) return 'It has no height yet: pull it up or down';
    if (sh.profile.pts.some((c) => (c.up != null && !num(c.up)) || (c.low != null && !num(c.low)))) return 'A corner that is pulled up needs a height';
    if (sh.taper != null && (!num(sh.taper) || sh.taper < 0)) return 'The far end cannot be smaller than a point';
    if (sh.twist != null && !num(sh.twist)) return 'The twist has to be a number';
    // edge: { near, far: how round the edge at that end is, lean: how far in the near end stands; less than nothing, the far end }
    if (sh.edge != null) { const { near, far, lean } = sh.edge; if ([near, far].some((x) => x != null && (!num(x) || x < 0)) || (lean != null && !num(lean))) return 'A round edge needs a radius'; if ((sh.taper ?? 1) !== 1 || sh.twist) return 'A shape with round edges or leaning sides cannot also taper or twist'; if (Object.values(sh.edge).some(Boolean) && (sh.hollow || sh.profile.pts.some((c) => c.up || c.low))) return `A shape with round edges or leaning sides cannot also ${sh.hollow ? 'be a shell' : 'have a corner of its own height'} yet: set those to 0 first`; }
  }
  if (sh.make === 'loft') {
    if (!Array.isArray(sh.sections) || !sh.sections.length) return 'A loft needs two outlines or more';
    const at = [0]; for (const c of sh.sections) { if (!num(c?.d)) return 'An outline of the loft has no height'; if (at.some((d) => Math.abs(d - c.d) < 0.01)) return 'Two outlines of the loft are at the same height'; at.push(c.d); const s = tip(c.profile) ? null : outlineSay(c.profile, 'An outline of the loft'); if (s) return s; }
    if (Math.min(...at) < 0 && Math.max(...at) > 0) return 'The first outline of a loft has to be at one end of it';
  }
  if (sh.make === 'sweep') {
    const p = sh.path?.pts; if (!Array.isArray(p) || !p.every((c) => c && list(c.p, 3) && (c.mid == null || list(c.mid, 3)))) return 'A sweep needs a path';
    if (p.length < (sh.path.closed && !p.some((c) => c.mid) ? 3 : 2)) return sh.path.closed ? 'A closed path needs at least three points' : 'A path needs at least two points';
    for (let i = sh.path.closed ? 0 : 1; i < p.length; i++) if (len(p[i].p.map((x, k) => x - p[(i + p.length - 1) % p.length].p[k])) < 1e-4) return 'The path has two points in the same place';
  }
  if (sh.make === 'revolve' && sh.angle != null && (!num(sh.angle) || Math.abs(sh.angle) < 0.01 || Math.abs(sh.angle) > 360)) return 'It can turn by up to 360 degrees, and not by nothing';
  if (sh.wave && (!num(sh.wave.n) || sh.wave.n < 0 || !num(sh.wave.amp) || (sh.wave.phase != null && !num(sh.wave.phase)))) return 'A wave needs how many and how deep';
  if (sh.repeat) {
    const r = sh.repeat; if (!Number.isInteger(r.n) || r.n < 1) return 'The number of copies has to be a whole number, one or more';
    if (r.n > MAX_COPIES) return `That is more than ${MAX_COPIES} copies`; if (r.step != null && !list(r.step, 3)) return 'The step from copy to copy has no direction'; if (r.about != null && !list(r.about, 3)) return 'The point the copies turn about has no place';
    for (const k of ['turn', 'scale', 'phase']) if (r[k] != null && !num(r[k])) return `The ${k} from copy to copy has to be a number`;
    if (r.scale != null && r.scale <= 0) return 'A copy cannot be scaled to nothing';
    for (const o of [r.alt, ...Object.values(r.own || {})]) for (const [k, x] of Object.entries(o || {})) if (k !== 'off' && (!num(x) || (k === 'scale' && x <= 0))) return 'A copy that differs has a value that is not a number it can have';
  }
  if (sh.only != null && !Array.isArray(sh.only)) return 'What a cut reaches has to be a list';
  if (sh.join != null && sh.join === sh.id) return 'A shape cannot be joined to itself';
  return null;
}

// ---------- steps ----------
// a shape as a step gives it: its own copy, with "no value" left out
export function made(id, shape) { const out = { ...structuredClone(shape), id }; for (const k of Object.keys(out)) if (out[k] == null) delete out[k]; return out; }
export function changed(sh, set) { const { id: _, ...rest } = structuredClone(set); return made(sh.id, { ...sh, ...rest }); }
// Replaying a drawing asks for the same change of the same shape again and again: it gets the same object back, so its solid is still known.
const kept = new WeakMap();
export function once(op, id, prev, key, make) {
  let m = kept.get(op); if (!m) kept.set(op, m = new Map()); const k = JSON.stringify(key), had = m.get(id); if (had && had.prev === prev && had.k === k) return had.out;
  const out = make(); m.set(id, { prev, k, out }); return out;
}
// Why a step cannot be taken, or null: every shape it would make or change is looked at as it would be then.
// solid: solidOf of solids.js, when it is there; a shape whose solid cannot be made is refused with its reason.
export function shapeTrouble(s, op, solid = null) {
  const now = { ...(s.shapes || {}) }, touched = new Set();
  const walk = (o) => {
    if (o.t === 'batch') { for (const x of o.ops) { const w = walk(x); if (w) return w; } return null; }
    if (o.t === 'delShape') { delete now[o.id]; touched.delete(o.id); return null; }
    if (o.t === 'addShape') now[o.id] = o.shape && typeof o.shape === 'object' ? made(o.id, o.shape) : null; else if (o.t === 'setShape' && now[o.id]) now[o.id] = changed(now[o.id], o.set || {}); else return null;
    touched.add(o.id); return shapeSay(now[o.id]);
  };
  const say = walk(op); if (say) return say;
  for (const id of touched) {
    const sh = now[id]; for (let j = sh.join, n = 0; j && now[j]; j = now[j].join) if (j === id || ++n > 500) return 'These are one solid already: joining them round in a ring has no beginning';
    const r = solid?.(sh); if (r?.say) return r.say[0].toUpperCase() + r.say.slice(1);
  }
  return null;
}

// A solid that becomes a shell (hollow) stands open at its foot: the edges of its outline that lie level at the bottom get open: true, unless some were said to be open already
export function footOpen(sh) {
  const { u, v } = frameOf(sh), P = sh.profile.pts, z = (c) => u[2] * c.p[0] + v[2] * c.p[1], lo = Math.min(...P.map(z)); if (P.some((c) => c.open) || Math.max(...P.map(z)) - lo < 0.1) return sh.profile;
  return { ...sh.profile, pts: P.map((c, i) => (!c.mid && z(c) < lo + 0.01 && z(P[(i + 1) % P.length]) < lo + 0.01 ? { ...c, open: true } : c)) };
}

// ---------- moving, turning, mirroring ----------
// The same outline in a plane whose a runs the other way. The corners keep their order, so a wave still starts at the same one and goes the same way
// round; that the outline is now traced the other way does not matter, solids.js turns every outline the right way before it makes anything of it.
function flipped(P) {
  const neg = (q) => [tidy(-q[0]), q[1]]; return { ...P, pts: P.pts.map((c) => ({ ...c, p: neg(c.p), ...(c.mid ? { mid: neg(c.mid) } : {}) })) };
}
// One shape by a map of the plan m = [a, b, c, d, e, f] in cells (x' = a x + c y + e, y' = b x + d y + f): a move, a turn or a mirror. Heights stay.
// The origin goes by the map, the two axes by its turning part. A mirror would make u x v point the wrong way (what stands up would hang down),
// so u is turned back and the outlines are written the other way along it: every corner is still exactly where the mirror puts it, and the pull is the
// mirror image of the pull. A turned shape keeps its outline (a is the distance from the axis, never negative) and turns the other way instead.
export function moveShape(sh, m) {
  const [a, b, c, d, e, f] = m, flip = a * d - b * c < 0, lin = (q) => [a * q[0] + c * q[1], b * q[0] + d * q[1], q[2]], pt = (q) => { const r = lin(q); return [tidy(r[0] + e * CELL), tidy(r[1] + f * CELL), tidy(r[2])]; };
  const F = frameOf(sh), turned = sh.make === 'revolve', out = { ...sh }; let u = unit(lin(F.u)), v = lin(F.v); const s = dot(u, v); v = unit(v.map((x, i) => x - u[i] * s));
  if (flip && !turned) u = u.map((x) => fine(-x));
  out.at = { o: pt(F.o), u, v };
  if (flip && !turned && sh.ground?.grid) out.ground = { ...sh.ground, grid: [-sh.ground.grid[0], sh.ground.grid[1]] };      // the rows of a bed (planting.js) turn with its outline
  if (sh.path) out.path = { ...sh.path, pts: sh.path.pts.map((q) => ({ ...q, p: pt(q.p), ...(q.mid ? { mid: pt(q.mid) } : {}) })) };
  if (flip && turned) { if (Math.abs(sh.angle ?? 360) < 359.99) out.angle = -sh.angle; }
  else if (flip) {
    out.profile = flipped(sh.profile); if (sh.holes) out.holes = sh.holes.map(flipped); if (sh.twist) out.twist = -sh.twist;
    if (sh.sections) out.sections = sh.sections.map((q) => ({ ...q, profile: flipped(q.profile), ...(q.holes ? { holes: q.holes.map(flipped) } : {}) }));
  }
  if (sh.repeat) {
    const back = (q) => ({ ...q, ...(flip && q.turn ? { turn: -q.turn } : {}) }), r = back(sh.repeat); if (r.step) r.step = lin(r.step).map(tidy); if (r.about) r.about = pt(r.about);
    if (r.own) r.own = Object.fromEntries(Object.entries(r.own).map(([i, q]) => { const w = back(q); if (q.dx || q.dy) { const [x, y] = lin([q.dx || 0, q.dy || 0, 0]); w.dx = tidy(x); w.dy = tidy(y); } return [i, w]; }));
    out.repeat = r;
  }
  return out;
}

// ---------- what goes with what ----------
// What hangs on these shapes and walls, and so goes wherever they go: the pieces joined to them, the cuts made for them alone, and what hangs on those.
// A dormer (slope.stands) is one thing: its roof and its three walls, whichever of them was picked, and it goes with the roof it stands on. Gives the ids that come along
export function hangsOn(s, ids) {
  const on = new Set(ids), S = Object.values(s.shapes || {}); if (!S.length) return []; for (let more = true; more;) { more = false; for (const sh of S) if (!on.has(sh.id) && ((sh.join && on.has(sh.join)) || (sh.cut && sh.only?.length && sh.only.every((x) => on.has(x))) || (s.walls && sh.slope?.stands && (on.has(sh.slope.stands.on) || sh.slope.on?.some((x) => on.has(x)))))) { on.add(sh.id); more = true; } for (const sh of S) if (s.walls && sh.slope?.stands && on.has(sh.id)) for (const w of sh.slope.on || []) if (s.walls[w] && !on.has(w)) { on.add(w); more = true; } }
  for (const id of ids) on.delete(id); return [...on];
}
// the same shape, somewhere else (inches)
const shifted = (sh, v) => { const by = (p) => p.map((x, k) => tidy(x + v[k])), F = frameOf(sh); return { at: { o: by(F.o), u: F.u, v: F.v }, ...(sh.path ? { path: { ...sh.path, pts: sh.path.pts.map((c) => ({ ...c, p: by(c.p), ...(c.mid ? { mid: by(c.mid) } : {}) })) } } : {}), ...(sh.repeat?.about ? { repeat: { ...sh.repeat, about: by(sh.repeat.about) } } : {}) }; };
// The flat faces of a pulled shape, each with a name that stays the same when it is changed: { n: outwards, p: a point on it, on(point): is that point over it }. Its copies too, where they only step on
function facesOf(sh) {
  const F = frameOf(sh), r = sh.repeat, out = new Map(); let hi, P1 = sh.profile; if (sh.make === 'extrude' && !sh.slope) hi = sh.h; else if (sh.make === 'loft') { const top = sh.sections.reduce((m, q) => (Math.abs(q.d) > Math.abs(m.d) ? q : m)); hi = top.d; P1 = top.profile; } else return out;
  const w = Math.sign(hi), D = [[0, 0, 0]], S = r?.step || [0, 0, 0]; if (r && !r.turn && !r.own && !r.alt && (r.scale ?? 1) === 1) for (let i = 1; i < Math.min(r.n, 60); i++) D.push(S.map((x) => x * i));
  const inn = (P) => { const L = P.pts.length > 1 ? flat(P) : []; return (a, b) => { let c = false; for (let i = 0, j = L.length - 1; i < L.length; j = i++) if ((L[i][1] > b) !== (L[j][1] > b) && a < ((L[j][0] - L[i][0]) * (b - L[i][1])) / (L[j][1] - L[i][1]) + L[i][0]) c = !c; return c; }; }, lo_ = inn(sh.profile), hi_ = inn(P1), to = (q, d) => { const x = q.map((y, k) => y - F.o[k] - d[k]); return [dot(x, F.u), dot(x, F.v), dot(x, F.n)]; };
  D.forEach((d, i) => {
    const at = (a, b, z) => inSpace(F, a, b, z).map((x, k) => x + d[k]), C = sh.make === 'extrude' ? sh.profile.pts : []; if (!C.some((c) => c.up)) out.set(`far${i}`, { n: F.n.map((x) => x * w), p: at(0, 0, hi), on: (q) => { const [a, b] = to(q, d); return hi_(a, b) || (sh.taper != null && lo_(a, b)); } }); if (!C.some((c) => c.low)) out.set(`near${i}`, { n: F.n.map((x) => -x * w), p: at(0, 0, 0), on: (q) => { const [a, b] = to(q, d); return lo_(a, b); } });
    if (sh.make !== 'extrude' || sh.profile.smooth || sh.wave || sh.twist || sh.edge?.lean || (sh.taper ?? 1) !== 1) return; const L = sh.profile.pts, sg = (() => { const f = flat(sh.profile); let s = 0; f.forEach((a, k) => { const b = f[(k + 1) % f.length]; s += a[0] * b[1] - b[0] * a[1]; }); return s > 0 ? 1 : -1; })();
    L.forEach((c, e) => { if (c.mid) return; const a = c.p, b = L[(e + 1) % L.length].p, l = Math.hypot(b[0] - a[0], b[1] - a[1]), t = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], m = [t[1] * sg, -t[0] * sg]; out.set(`${e}/${L.length}:${i}`, { n: [0, 1, 2].map((k) => F.u[k] * m[0] + F.v[k] * m[1]), p: at(...a, 0), on: (q) => { const [x, y, z] = to(q, d), s = (x - a[0]) * t[0] + (y - a[1]) * t[1]; return s > -0.05 && s < l + 0.05 && z * w > -0.05 && z * w < Math.abs(hi) + 0.05; } }); });
  }); return out;
}
// What else changes when one shape does, whichever way that was asked for (a pull, a knob, a typed number). Moved whole, it takes along what hangs on it. A face that goes out or in takes along what was
// drawn on it; and a hole that went right through still does, because each of its two ends keeps to the face it is at. set: what changes. Gives more setShape steps, none for itself
export function carried(shapes, id, set) {
  const sh = shapes[id]; if (!sh || sh.cut || !Object.values(shapes).some((q) => q.id !== id && (q.join || q.only?.length))) return []; const next = changed(sh, set), out = new Map(); if (shapeSay(next)) return [];
  const rootOf = (x) => { const seen = new Set(); while (shapes[x]?.join && !seen.has(x)) { seen.add(x); x = shapes[x].join; } return x; }, put = (q, w) => out.set(q, { ...out.get(q), ...w });
  const move = (list, v) => { for (const q of list) if (q !== id && !out.has(q)) put(q, shifted(shapes[q], v)); };
  // moved whole?
  const A = frameOf(sh), B = frameOf(next), bare = ({ at, path, ...r }) => JSON.stringify(r), same = (a, b) => a.every((x, k) => Math.abs(x - b[k]) < 1e-9); if (bare(sh) === bare(next) && same(A.u, B.u) && same(A.v, B.v)) {
    let v = B.o.map((x, k) => x - A.o[k]); if (sh.path) { const p = sh.path.pts, q = next.path.pts; v = p.length === q.length ? q[0].p.map((x, k) => x - p[0].p[k]) : null; if (v && !p.every((c, i) => c.p.every((x, k) => Math.abs(q[i].p[k] - x - v[k]) < 1e-6))) v = null; }
    if (v) { if (len(v) > 1e-9) move(hangsOn({ shapes }, [id]), v); return [...out].map(([q, w]) => ({ t: 'setShape', id: q, set: w })); }
  }
  const was = facesOf(sh), now = facesOf(next), my = rootOf(id), kin = Object.values(shapes).filter((q) => q.id !== id && q.id !== my && !q.slope && (q.make === 'extrude' || q.make === 'loft') && (q.cut ? q.only?.length && q.only.every((x) => shapes[x] && rootOf(x) === my) : rootOf(q.id) === my)); if (!was.size) return [];
  for (const q of kin) {
    if (out.has(q.id)) continue; const G = frameOf(q), L = flat(q.profile), c = L.reduce((s, p) => [s[0] + p[0] / L.length, s[1] + p[1] / L.length], [0, 0]), e0 = inSpace(G, c[0], c[1]), end = q.cut && q.make === 'extrude' ? inSpace(G, c[0], c[1], q.h) : null;
    // how far the face at this end has gone, along the way the shape is pulled. through: the end may also stand out past the face
    const by = (e, through) => { for (const [k, f] of was) { const g = now.get(k), s = dot(f.n, G.n); if (!g || Math.abs(s) < 0.9999 || dot(f.n, g.n) < 0.9999) continue; const off = dot(e.map((x, i) => x - f.p[i]), f.n); if ((through ? off > -0.05 : Math.abs(off) < 0.05) && f.on(e)) return dot(g.p.map((x, i) => x - f.p[i]), G.n); } return null; };
    const s0 = by(e0, !!end), s1 = end && by(end, true); if (s0 == null && s1 == null) continue; const a = s0 ?? 0, b = s1 ?? a, h = end ? q.h + b - a : 0; if (Math.abs(a) < 1e-6 && Math.abs(b) < 1e-6) continue;
    const v = G.n.map((x) => x * a); put(q.id, { ...shifted(q, v), ...(end && Math.abs(b - a) > 1e-6 && Math.sign(h) === Math.sign(q.h) ? { h: tidy(h) } : {}) }); if (!q.cut) move(hangsOn({ shapes }, [q.id]), v);
  }
  return [...out].map(([q, w]) => ({ t: 'setShape', id: q, set: w }));
}
// a step with all of that in it. What the step says itself about a shape stands
export function withCarried(shapes, op) {
  if (!shapes || !op) return op; const L = op.t === 'batch' ? op.ops : [op]; if (!L.some((o) => o.t === 'setShape')) return op; const said = new Set(L.filter((o) => o.t === 'setShape' || o.t === 'delShape').map((o) => o.id)), more = [];
  for (const o of L) if (o.t === 'setShape') for (const x of carried(shapes, o.id, o.set || {})) if (!said.has(x.id)) { said.add(x.id); more.push(x); }
  return more.length ? { t: 'batch', ops: [...L, ...more], label: op.label || 'Changed a shape' } : op;
}

// ---------- the ground it covers ----------
// an outline as plain points: arcs in short pieces, a smooth one curved through its points
export function flat(P) {
  if (!P.smooth) return facets(P.pts, 0.25); const q = P.pts.map((c) => c.p), n = q.length;
  return q.flatMap((b, i) => { const a = q[(i + n - 1) % n], c = q[(i + 1) % n], d = q[(i + 2) % n]; return Array.from({ length: 8 }, (_, j) => { const t = j / 8; return [0, 1].map((k) => b[k] + 0.5 * t * (c[k] - a[k] + t * (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k] + t * (3 * (b[k] - c[k]) + d[k] - a[k])))); }); });
}
function hull(pts) {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]), side = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); if (p.length < 3) return p;
  const half = (l) => { const h = []; for (const q of l) { while (h.length > 1 && side(h[h.length - 2], h[h.length - 1], q) <= 1e-9) h.pop(); h.push(q); } h.pop(); return h; }; return [...half(p), ...half(p.reverse())];
}
// the path of a sweep as points in space, arcs in short pieces
function pathPts({ pts, smooth, closed }) {
  const n = pts.length, out = [], q = pts.map((c) => c.p), at = (i) => (closed ? q[(i + n) % n] : q[Math.max(0, Math.min(n - 1, i))]);
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const a = at(i), b = at(i + 1), mid = pts[i].mid; out.push(a);
    if (smooth) for (let j = 1; j < 8; j++) { const t = j / 8, p = at(i - 1), r = at(i + 2); out.push([0, 1, 2].map((k) => a[k] + 0.5 * t * (b[k] - p[k] + t * (2 * p[k] - 5 * a[k] + 4 * b[k] - r[k] + t * (3 * (a[k] - b[k]) + r[k] - p[k]))))); }
    else if (mid) {      // the circle through the three, in the plane they lie in
      const x = unit(b.map((w, k) => w - a[k])), m = mid.map((w, k) => w - a[k]), s = dot(m, x), h = m.map((w, k) => w - x[k] * s); if (len(h) < 1e-6) continue; const y = unit(h), L = dot(b.map((w, k) => w - a[k]), x), A = arcOf([0, 0], [s, len(h)], [L, 0]); if (!A) continue;
      const N = Math.max(4, Math.ceil(Math.abs(A.sw) / 0.2)); for (let j = 1; j < N; j++) { const t = A.t0 + (A.sw * j) / N, X = A.o[0] + A.R * Math.cos(t), Y = A.o[1] + A.R * Math.sin(t); out.push([0, 1, 2].map((k) => a[k] + x[k] * X + y[k] * Y)); }
    }
  }
  out.push(closed ? q[0] : q[n - 1]); return out;
}
// Seen from above: { rings: [[x, y]...] (cells; one or more a copy, they may overlap), z0, z1 (inches) }. Near enough to point at a shape, to box one in and
// to turn it about its middle. The solid's own mesh is the exact answer.
const feet = new WeakMap();
export function shapeFoot(sh) {
  let f = feet.get(sh); if (f) return f; const F = frameOf(sh), out = [], P = flat(sh.profile), wave = sh.wave ? Math.abs(sh.wave.amp) : 0; let z0 = Infinity, z1 = -Infinity;
  const put = (pts, own = null) => { for (const p of pts) { z0 = Math.min(z0, p[2]); z1 = Math.max(z1, p[2]); } out.push(own || hull(pts.map((p) => [p[0], p[1]]))); };
  const mid = (Q) => { const x = Q.map((p) => p[0]), y = Q.map((p) => p[1]); return [(Math.min(...x) + Math.max(...x)) / 2, (Math.min(...y) + Math.max(...y)) / 2]; };
  const along = (Q) => { let L = 0; const c = [0, 0]; for (let i = 1; i < Q.length; i++) { const l = len(Q[i].map((x, k) => x - Q[i - 1][k])); L += l; for (const k of [0, 1]) c[k] += ((Q[i][k] + Q[i - 1][k]) / 2) * l; } return L ? c.map((x) => x / L) : Q[0]; };      // the middle of a path by its length, as in solids.js
  if (sh.make === 'extrude') {
    if (sh.slope) { const { pitch } = sh.slope, S = [pitch, ...Object.keys(sh.slope.by || {})].map((k, i) => sideOf(sh.slope, i ? k : '')), over = Math.max(...S.map((q) => q.over)), foot = Math.min(...S.map((q) => q.eave ?? 0)), x = P.map((p) => p[0]), y = P.map((p) => p[1]), w = Math.min(Math.max(...x) - Math.min(...x), Math.max(...y) - Math.min(...y)) / 2, c = mid(P), far = P.map((p) => [p[0] + Math.sign(p[0] - c[0]) * over, p[1] + Math.sign(p[1] - c[1]) * over]); put([...far.map((p) => inSpace(F, p[0], p[1], foot)), inSpace(F, c[0], c[1], (w * Math.abs(pitch)) / 12)]); } else {
    const [ca, cb] = mid(P), k = sh.taper ?? 1, t = ((sh.twist || 0) * Math.PI) / 180, far = P.map(([x, y]) => { const X = (x - ca) * k, Y = (y - cb) * k; return [ca + X * Math.cos(t) - Y * Math.sin(t), cb + X * Math.sin(t) + Y * Math.cos(t)]; });
    const lo = P.map((p) => inSpace(F, p[0], p[1])), hi = far.map((p) => inSpace(F, p[0], p[1], sh.h)), C = sh.profile.pts; for (const c of C) for (const [v, z] of [[c.up, sh.h], [c.low, 0]]) if (v) { const q = inSpace(F, c.p[0], c.p[1], z + v); if (Math.abs(F.n[2]) > 0.99) { z0 = Math.min(z0, q[2]); z1 = Math.max(z1, q[2]); } else hi.push(q); } put([...lo, ...hi], k === 1 && !t && Math.abs(F.n[2]) > 1 - 1e-9 ? lo.map((p) => [p[0], p[1]]) : null); }
  } else if (sh.make === 'loft') put([...P.map((p) => inSpace(F, p[0], p[1])), ...sh.sections.flatMap((c) => flat(c.profile).map((p) => inSpace(F, p[0], p[1], c.d)))]);
  else if (sh.make === 'revolve') { const A = ((sh.angle ?? 360) * Math.PI) / 180, N = Math.max(2, Math.ceil(Math.abs(A) / (TAU / 48))), pts = []; for (let i = 0; i <= N; i++) for (const [x, y] of P) pts.push(inSpace(F, x * Math.cos((A * i) / N), y, x * Math.sin((A * i) / N))); put(pts); }
  else {
    const Q = pathPts(sh.path), aa = P.map((p) => p[0]), W = Math.max(...aa.map(Math.abs)), lo = Math.min(...P.map((p) => p[1])), hi = Math.max(...P.map((p) => p[1]));
    for (let i = 1; i < Q.length; i++) { const p = Q[i - 1], q = Q[i], L = Math.hypot(q[0] - p[0], q[1] - p[1]), t = L > 1e-6 ? [(q[0] - p[0]) / L, (q[1] - p[1]) / L] : null; put([p, q].flatMap((r) => [lo, hi].flatMap((h) => (t ? [[-t[1] * W, t[0] * W], [t[1] * W, -t[0] * W]] : [[-W, -W], [W, -W], [W, W], [-W, W]]).map(([x, y]) => [r[0] + x, r[1] + y, r[2] + h])))); }
  }
  // its copies, each set on by the step, turned and scaled about its own middle
  const r = sh.repeat; let bot = z0, top = z1;
  if (r && r.n > 1) {
    const [cx, cy] = r.about || (sh.make === 'sweep' ? along(pathPts(sh.path)) : mid(out.flat())), S = r.step || [0, 0, 0], first = out.splice(0);
    for (let i = 0; i < r.n; i++) { const o = r.own?.[i] || {}; if (o.off) continue; const g = (r.scale ?? 1) ** i * (i % 2 ? r.alt?.scale ?? 1 : 1) * (o.scale ?? 1), w = (((r.turn || 0) * i + (o.turn || 0)) * Math.PI) / 180, C = Math.cos(w) * g, D = Math.sin(w) * g, X = cx + S[0] * i + (o.dx || 0), Y = cy + S[1] * i + (o.dy || 0), Z = S[2] * i + (o.dz || 0); bot = Math.min(bot, z0 + Z); top = Math.max(top, z1 + Z); for (const q of first) out.push(q.map(([x, y]) => [X + (x - cx) * C - (y - cy) * D, Y + (x - cx) * D + (y - cy) * C])); }
  }
  f = { rings: out.map((q) => q.map(([x, y]) => [x / CELL, y / CELL])), z0: bot - (Math.abs(F.n[2]) > 0.99 ? 0 : wave), z1: top + (Math.abs(F.n[2]) > 0.99 ? 0 : wave) }; feet.set(sh, f); return f;
}
// how far a point in the plan (cells) is from the ground a shape covers: 0 inside, its distance outside
export function awayFrom(sh, [x, y]) {
  let best = Infinity;
  for (const r of shapeFoot(sh).rings) {
    let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
      const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
      const L = (xj - xi) ** 2 + (yj - yi) ** 2, t = L ? Math.max(0, Math.min(1, ((x - xi) * (xj - xi) + (y - yi) * (yj - yi)) / L)) : 0; best = Math.min(best, Math.hypot(x - xi - (xj - xi) * t, y - yi - (yj - yi) * t));
    }
    if (c) return 0;
  }
  return best;
}
// two sets of shapes as sentences, for comparing versions
export function shapeSentences(a = {}, b = {}) {
  const out = [], by = (l) => { const m = new Map(); for (const s of l) m.set(wordOf(s), (m.get(wordOf(s)) || 0) + 1); return [...m].map(([w, n]) => `${n} ${w}${n > 1 ? (w === 'bench' ? 'es' : 's') : ''}`).join(', '); };
  const add = Object.values(b).filter((s) => !a[s.id]), gone = Object.values(a).filter((s) => !b[s.id]), diff = Object.values(b).filter((s) => a[s.id] && JSON.stringify(sorted(a[s.id])) !== JSON.stringify(sorted(s)));
  if (add.length) out.push(`New shapes: ${by(add)}.`); if (gone.length) out.push(`Shapes gone: ${by(gone)}.`); if (diff.length) out.push(`Shapes changed: ${by(diff)}.`); return out;
}
const sorted = (x) => (Array.isArray(x) ? x.map(sorted) : x && typeof x === 'object' ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, sorted(x[k])])) : x);

// ---------- a bent roof ----------
// A roof plate with a corner pulled up or down (29 Dec 2026). The walls under it grow up to its underside or end at it (carve.js), and no flat roof is laid under it. That follows from the shape itself, each time.
// bend: { on: [wall ids] }: it was made with Bend it (rooftool.js) and is a roof also while it lies level; on: the walls it goes with (follow.js)
export const bentRoof = (sh) => !!sh && sh.as === 'roof' && sh.make === 'extrude' && !sh.slope && !sh.hollow && !sh.cut && !sh.wave && !sh.twist && (sh.taper ?? 1) === 1 && !((sh.repeat?.n ?? 1) > 1) && (!!sh.bend || sh.profile.pts.some((c) => c.up || c.low)) && Math.abs(frameOf(sh).n[2]) > 0.999;
// all that is under it, from the floor up, as a shape: its far end is the underside of the roof. Where the roof comes down to the floor or through it, it begins that much lower: the walls there end lower, or are gone
const belows = new WeakMap();
export function belowRoof(sh) {
  if (belows.has(sh)) return belows.get(sh); const F = frameOf(sh), up = F.n[2] > 0, z = F.o[2] + Math.min(0, sh.h * F.n[2]), near = sh.h * F.n[2] > 0, P = sh.profile.pts.map(({ up: a, low: b, ...c }) => { const v = (near ? b : a) || 0; return v ? { ...c, up: v } : c; }), low = z + Math.min(...P.map((c) => (c.up || 0) * F.n[2])), foot = low > 1 ? 0 : low - 12;
  // the plane keeps its two directions, so it is pulled along them: down from the underside is the same as up from the floor
  const r = { id: `${sh.id}~under`, make: 'extrude', as: 'mass', at: { o: [F.o[0], F.o[1], foot], u: F.u, v: F.v }, profile: { ...sh.profile, pts: P }, ...(sh.holes ? { holes: sh.holes } : {}), h: up ? z - foot : foot - z }; belows.set(sh, r); return r;
}
// the walls it stands over: those whose middle is under it
export function wallsBelow(s, sh, path) { const F = frameOf(sh), R = flat(sh.profile).map((p) => { const q = inSpace(F, p[0], p[1]); return [q[0] / 6, q[1] / 6]; }), inn = ([x, y]) => { let c = false; for (let i = 0, j = R.length - 1; i < R.length; j = i++) if ((R[i][1] > y) !== (R[j][1] > y) && x < ((R[j][0] - R[i][0]) * (y - R[i][1])) / (R[j][1] - R[i][1]) + R[i][0]) c = !c; return c; }; return Object.values(s.walls || {}).filter((w) => !w.kind && inn(path(w))).map((w) => w.id); }
