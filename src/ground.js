// ground.js: the land about a building, as pieces that know themselves (2026-12-24). A piece is a drawn shape (shapes.js) with one field more:
//   ground: { is: 'lawn' | 'bed' | 'paving' | 'gravel' | 'site', z, to: 'lot', on: { wall, side, pts }, mix: [...], own: [...], why }
// Everything else about it is worked out here and never stored: which part of its outline is really its own when pieces, the house and what stands there overlap; how big that is; what lies
// along every edge; what it is laid of and how much; what grows on it and what only reaches over it. carve.js asks here for its solids, so plan, 3D, section and IFC show the same ground.
import { shapeFoot } from './shapes.js';
import { union, shutOf, difference, intersect, ringArea, solveWalls, centerline, pathLength, pointAt, wallT, boxOf, CELL_IN } from './walls.js';
import { useOf } from './spaces.js';
import { streetsOf } from './street.js';
import * as flat from './flat.js';
import { throughAt, midOf, rulerOf, rulerAt, walkOf } from './groundfollow.js';
import { fenceOf } from './fence.js';
import { stackNow, siteNow } from './standing.js';
import { within, offEdge } from './rings.js';
import { formOf, surfaceOf, alongRings, innermost } from './terrain.js';
import { stepsOf } from './steps.js';

const joinFlat = union, lessFlat = difference, bothFlat = intersect;
const FT = CELL_IN / 12, SF = FT * FT;
// what each is laid of, from the top down, in inches. Typical numbers with where they were read, each to verify on the page itself before it is relied on
//   lawn    6 topsoil: Iowa DOT SP-155030            bed     3 mulch: University of Michigan MD 329300; 24 soil: Prince George's County 329110
//   paving  2 3/8 paver, 1 sand, 4 base: ICPI 16      gravel  3 stone, 4 base: a general guide, weak
export const GROUNDS = {
  lawn: { name: 'Lawn', mat: 'grass', layers: [['grass', 'Topsoil and grass', 6]] }, bed: { name: 'Bed', mat: 'mulch', layers: [['mulch', 'Mulch', 3], ['soil', 'Planting soil', 24]] },
  paving: { name: 'Paving', mat: 'paver', layers: [['paver', 'Pavers', 2.375], ['sand', 'Sand', 1], ['base', 'Crushed stone', 4]] }, gravel: { name: 'Gravel', mat: 'gravel', layers: [['gravel', 'Gravel', 3], ['base', 'Crushed stone', 4]] },
  asphalt: { name: 'Asphalt', mat: 'asphalt', layers: [['asphalt', 'Asphalt', 3], ['base', 'Crushed stone', 6]] }, concrete: { name: 'Concrete', mat: 'walk', layers: [['walk', 'Concrete', 4], ['base', 'Crushed stone', 4]] },      // both recalled, to verify
  street: { name: 'Street', layers: [['asphalt', 'Asphalt', 4], ['base', 'Crushed stone', 8]] }, site: { name: 'Site edge', layers: [] },
  // no pieces of the ground: what shapes it (terrain.js), and what leads down to it (steps.js)
  hill: { name: 'Hill', layers: [] }, fall: { name: 'Slope', layers: [] }, steps: { name: 'Steps', layers: [] }, real: { name: 'Heights', layers: [] },
  // what stands on it and takes none of it (fence.js)
  fence: { name: 'Fence', layers: [] },
};
export const KINDS_OF_GROUND = ['lawn', 'bed', 'paving', 'gravel', 'asphalt', 'concrete'], isGround = (sh) => !!(sh?.ground && GROUNDS[sh.ground.is]);
export const layersOf = (sh) => { const g = sh.ground, L = GROUNDS[g.is].layers.map((q) => [...q]); if (g.is === 'bed' && g.deep > 0) L[1][2] = g.deep; return L; };
export const depthOf = (is) => GROUNDS[is].layers.reduce((a, q) => a + q[2], 0) || 1;
export const levelOfGround = (state) => +state?.site?.ground || 0;      // inches, where the ground lies: below the floor it is less than nothing

export { within, offEdge };
const inside = within; export const sizeOf = (R) => Math.abs(R.reduce((a, r) => a + ringArea(r), 0)) * SF;
const solidRing = (r) => Math.abs(ringArea(r)) > 1e-3, few = (x) => (typeof x === 'number' ? +x.toFixed(4) : x ?? '');

// ---------- the house, as the ground sees it ----------
// The house is its rooms with a roof, and their walls. A courtyard, a terrace, a room open to the sky, or what lies behind a garden wall (typed 7 ft high or lower, or a guard, with open air
// beyond) is outside, and a garden can lie there: { rings: the house, walls: the walls that stand in the garden, courts: what they and the house close in }
const LOW = 84, wallSig = (state) => `${Object.values(state.walls || {}).map((w) => [w.id, w.x1, w.y1, w.x2, w.y2, w.bulge, w.thick, w.kind, w.height, w.hide ? 1 : 0, w.via ? JSON.stringify(w.via) : ''].map(few).join()).join(';')}|${JSON.stringify(state.rooms || {})}`, homes = new Map(), outUse = (u) => !!useOf(u)?.out;
export function houseOf(state) {
  const k = `${wallSig(state)}|${state.shell?.open ? 1 : 0}`; let r = homes.get(k); if (r) return r; try { r = homeOf(state); } catch { r = { rings: [], walls: [], courts: [] }; } if (homes.size > 30) homes.delete(homes.keys().next().value); homes.set(k, r); return r;
}
function homeOf(state) {
  const W = Object.fromEntries(Object.entries(state.walls || {}).filter(([, w]) => !w.hide)), geo = solveWalls({ ...state, walls: W }), of = new Map(), rings = []; for (const g of geo.walls.values()) { const L = shutOf(g); of.set(g.id, L); rings.push(...L); }
  if (!rings.length) return { rings: [], walls: [], courts: [] }; const solid = union([...rings, ...(geo.joins || []).flatMap((q) => (q.seal ? [q.seal] : []))]).filter(solidRing), big = solid.reduce((a, r) => (Math.abs(ringArea(r)) > Math.abs(ringArea(a)) ? r : a)), way = Math.sign(ringArea(big));
  const rooms = solid.filter((r) => Math.sign(ringArea(r)) !== way && Math.abs(ringArea(r)) * SF > 4), at = (q) => { let best = -1; rooms.forEach((r, i) => { if (inside([r], q) && (best < 0 || Math.abs(ringArea(r)) < Math.abs(ringArea(rooms[best])))) best = i; }); return best; };
  // which room lies on either side of each wall; -1 is the open air
  const by = Object.values(W).map((w) => { const P = centerline(w), L = pathLength(P) || 1, o = wallT(w) / 2 + 0.7, S = [new Set(), new Set()]; for (let i = 1; i < 20; i++) { const a = pointAt(P, i / 20), b = pointAt(P, i / 20 + 0.05 / L), l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, n = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; S[0].add(at([a[0] + n[0] * o, a[1] + n[1] * o])); S[1].add(at([a[0] - n[0] * o, a[1] - n[1] * o])); } return { w, S, low: w.kind === 'guard' || (w.height > 0 && w.height <= LOW) }; });
  const out = new Set([-1]); for (const t of Object.values(state.rooms || {})) if (t.sky || outUse(t.use)) { const i = at([t.x, t.y]); if (i >= 0) out.add(i); }
  for (let again = true; again;) { again = false; for (const { S, low } of by) if (low) for (const [a, b] of [S, [S[1], S[0]]]) if ([...a].some((i) => out.has(i))) for (const i of b) if (!out.has(i)) { out.add(i); again = true; } }
  const mine = by.filter(({ S }) => [...S[0], ...S[1]].some((i) => !out.has(i))).map(({ w }) => w.id), own = new Set(mine), free = solid.filter((r) => Math.sign(ringArea(r)) === way), roofed = rooms.filter((_, i) => !out.has(i)).flatMap((r) => difference([[...r].reverse()], free.filter((q) => inside([r], q[0]))));      // what stands free in a room may hold a court of its own
  const house = mine.length ? union([...mine.flatMap((id) => of.get(id) || []), ...(geo.joins || []).flatMap((q) => (q.seal && own.has(q.a) && own.has(q.b) ? [q.seal] : [])), ...roofed]).filter(solidRing) : [], rest = [...of].filter(([id]) => !own.has(id)).flatMap(([, L]) => L);
  return { rings: house, walls: rest.length ? difference(rest, house).filter(solidRing) : [], courts: rooms.filter((_, i) => out.has(i)).map((r) => [...r].reverse()) };
}
// the sides of the house one can go out by: [{ door, wall, at: the middle of the way on the outer face, n: straight out, width }], the widest first
export function waysOut(state) {
  const H = houseOf(state).rings, out = []; for (const d of Object.values(state.doors || {})) { const w = state.walls[d.wall]; if (!w || d.s == null) continue; for (const side of [1, -1]) { const m = midOf(d), R = rulerAt(w, side, m); if (!R) continue; const q = R.to(m, 0.6), i = R.to(m, -((w.thick ?? 4.5) / CELL_IN) - 0.6); if (!inside(H, q) && inside(H, i)) out.push({ door: d.id, wall: w.id, side, at: R.to(m, 0), u: R.u, n: R.n, width: d.width }); } } return out.sort((a, b) => b.width - a.width);
}

// the same for steps: also the gaps in the railing of a terrace, which lies outside the house but on its floor
export function waysDown(state) {
  const Q = houseOf(state), on = (p) => inside(Q.rings, p) || Q.courts.some((r) => inside([r], p)), out = []; for (const d of [...Object.values(state.doors || {}), ...Object.values(state.wins || {}).filter(throughAt)]) { const w = state.walls[d.wall]; if (!w || d.s == null || d.sill > 6) continue; for (const side of [1, -1]) { const m = midOf(d), R = rulerAt(w, side, m); if (!R) continue; if (!on(R.to(m, 0.6)) && on(R.to(m, -((w.thick ?? 4.5) / CELL_IN) - 0.6))) out.push({ door: d.id, wall: w.id, side, at: R.to(m, 0), u: R.u, n: R.n, width: d.width, open: w.kind === 'guard' }); } } return out.sort((a, b) => b.width - a.width);
}

// ---------- the lot ----------
export const lotOf = (state) => { const own = Object.values(state.shapes || {}).find((sh) => sh.ground?.is === 'site' && !sh.hide); if (own) return { rings: shapeFoot(own).rings, own: own.id }; const L = siteNow()?.lot; return L?.P?.length > 2 ? { rings: [L.P], lot: L } : null; };
const roadBy = (S, q) => { let best = null, d0 = Infinity; for (const r of S?.roads || []) for (let i = 1; i < r.P.length; i++) { const [a, b] = [r.P[i - 1], r.P[i]], l = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 || 1, t = Math.max(0, Math.min(1, ((q[0] - a[0]) * (b[0] - a[0]) + (q[1] - a[1]) * (b[1] - a[1])) / l)), d = Math.hypot(a[0] + t * (b[0] - a[0]) - q[0], a[1] + t * (b[1] - a[1]) - q[1]); if (d < d0) { d0 = d; best = r; } } return d0 < 80 ? best : null; };

// ---------- who lies on top, and what is left to each ----------
// a walk from a door ends where the lot ends; of a lot the strip crosses twice, the part at the door
const toEdge = (state, g, lot) => { const far = walkOf(state, g.on, 2400); if (!far) return null; const at = [(far[0][0] + far[1][0]) / 2 + (far[2][0] - far[1][0]) * 1e-3, (far[0][1] + far[1][1]) / 2 + (far[2][1] - far[1][1]) * 1e-3], R = intersect([far], lot.rings).filter((r) => inside([r], at)); return R.length ? R : null; };
// A vault or a hood pulled along the ground touches it only where its skin comes down: a strip as wide as the skin at each foot, for every copy. null: not such a shape
export function skinFoot(sh) {
  if (!sh.hollow || sh.make !== 'extrude' || sh.twist || sh.taper || sh.wave || sh.repeat?.phase) return null; const { o, u, v } = { o: [0, 0, 0], u: [1, 0, 0], v: [0, 1, 0], ...sh.at }; if (v[2] < 0.99 || Math.abs(u[2]) > 0.01) return null;
  const P = sh.profile.pts, n = P.length, lo = Math.min(...P.map((c) => c.p[1])), low = P.map((c, i) => ({ c, i })).filter(({ c }) => c.p[1] - lo < 0.05), mid = low.reduce((a, { c }) => a + c.p[0], 0) / low.length, W = [u[1] * v[2], -u[0] * v[2]], out = [];
  for (const { c, i } of low) { if (![[i, (i + 1) % n], [(i + n - 1) % n, (i + n - 1) % n]].some(([e, q]) => !P[e].open && Math.abs(P[q].p[1] - lo) > 0.05)) continue; const a = c.p[0], b = a + (a < mid ? 1 : -1) * sh.hollow.t;
    for (let k = 0; k < (sh.repeat?.n || 1); k++) { const s = (sh.repeat?.step || [0, 0]).map((x) => x * k), at = (x, d) => [(o[0] + s[0] + u[0] * x + W[0] * d) / 6, (o[1] + s[1] + u[1] * x + W[1] * d) / 6], R = [at(a, 0), at(b, 0), at(b, sh.h), at(a, sh.h)]; out.push(ringArea(R) < 0 ? R.reverse() : R); } }
  return out.length ? out : null;
}
const outline = (state, sh, lot) => { const g = sh.ground; return ((g.to === 'lot' && lot ? (g.on?.door ? toEdge(state, g, lot) : lot.rings) : null) || shapeFoot(sh).rings).filter(solidRing); }, kept = new WeakMap();
const swallowed = (a, b) => { const A = sizeOf(a); return A < sizeOf(b) * 0.98 && sizeOf(difference(a, b)) < Math.max(0.05, A * 0.01); };
export function landOf(state) {
  // with streets everything here is cut by the engine they are made by (flat.js)
  const { union, difference, intersect } = Object.values(state?.shapes || {}).some((sh) => sh.ground?.is === 'street') && flat.READY ? flat : { union: joinFlat, difference: lessFlat, intersect: bothFlat };
  const S = state?.shapes; if (!S) return null; const L = Object.values(S).filter((sh) => isGround(sh) && !sh.hide); if (!L.length) return null;
  const form = formOf(state), seen_ = surfaceOf(state), site = siteNow(), sig = `${+state.site?.ground || 0}|${wallSig(state)}|${[...Object.values(state.doors || {}), ...Object.values(state.wins || {}).filter(throughAt)].map((d) => [d.id, d.wall, d.s, d.width].map(few).join()).join(';')}|${site?.key ?? ''}`, all = Object.values(S), had = kept.get(S); if (had && had.sig === sig && had.site === site && had.form === form && had.seen === seen_ && had.all.length === all.length && had.all.every((x, i) => x === all[i])) return had.r;
  const { rings: house, walls, courts } = houseOf(state), lot = lotOf(state), streets = L.filter((sh) => sh.ground.is === 'street'), roads = streets.length ? streetsOf(streets) : new Map(), pieces = L.filter((sh) => !['site', 'hill', 'fall', 'real', 'fence'].includes(sh.ground.is)).map((sh, i) => { const steps = sh.ground.is === 'steps' ? stepsOf(state, sh) : null; return { id: sh.id, sh, is: sh.ground.is, i, z: (sh.ground.z ?? 1) + (steps ? 2e4 : sh.ground.on?.door ? 1e4 : 0), ...(steps ? { steps } : {}), out: steps ? steps.rings || [] : sh.ground.is === 'street' ? roads.get(sh.id)?.rings || [] : outline(state, sh, lot) }; }).filter((q) => q.out.length);
  // the higher z lies on top, of two alike the one drawn last; but a piece that lies wholly within another is seen on it, unless the larger was put on top by hand
  pieces.sort((a, b) => a.z - b.z || a.i - b.i); for (let n = 0, again = true; again && n < pieces.length; n++) { again = false; for (let i = 0; i < pieces.length; i++) for (let j = i + 1; j < pieces.length; j++) if (!pieces[j].sh.ground.top && swallowed(pieces[i].out, pieces[j].out)) { const [q] = pieces.splice(i, 1); pieces.splice(j, 0, q); again = true; } }
  // what stands on the ground and is no ground (a shell: only its skin, one walks and drives under the rest): a planter, a bench, a drawn wall. Its foot
  const stands = all.filter((sh) => !sh.ground && !sh.cut && !sh.hide && sh.as !== 'roof' && sh.as !== 'floor' && (sh.at?.o?.[2] ?? 0) < 6).flatMap((sh) => { try { return skinFoot(sh) || shapeFoot(sh).rings; } catch { return []; } }).filter(solidRing);
  let over = union([...house, ...walls, ...stands]); const ways = waysOut(state);
  for (let i = pieces.length - 1; i >= 0; i--) { const q = pieces[i]; let own = over.length ? difference(q.out, over) : union(q.out);
    if (q.is === 'bed' && q.sh.ground.on) for (const w of ways) if (w.wall === q.sh.ground.on.wall && w.side === q.sh.ground.on.side) { const h = w.width / 2 + 1, far = 400, P = [[-h, -1], [h, -1], [h, far], [-h, far]].map(([a, o]) => [w.at[0] + w.u[0] * a + w.n[0] * o, w.at[1] + w.u[1] * a + w.n[1] * o]); own = difference(own, [P]); }
    q.rings = own.filter((r) => Math.abs(ringArea(r)) * SF > 0.1); over = union([...over, ...q.rings]); q.sf = sizeOf(q.rings); if (q.is === 'street') { const r = roads.get(q.id), whole = Math.abs(sizeOf(r.rings) - q.sf) < 1e-3, mine = (R) => (whole ? R : intersect(R, q.rings).filter((x) => Math.abs(ringArea(x)) > 0.02)); q.cross = r.x; q.middle = r.middle; q.parts = r.parts.map((p) => ({ ...p, rings: mine(p.rings) })).filter((p) => p.rings.length); q.marks = r.marks.map((m) => ({ ...m, rings: mine(m.rings) })).filter((m) => m.rings.length); } }
  const seen = pieces.filter((q) => q.sf > 0.1), hid = pieces.filter((q) => !(q.sf > 0.1)).map((q) => q.id); name(seen, state, ways);
  const near = [{ what: 'house', name: 'house', rings: house }, ...(walls.length ? [{ what: 'wall', name: 'garden wall', rings: walls }] : []), ...(stands.length ? [{ what: 'thing', name: 'what stands on it', rings: union(stands) }] : []), ...seen.map((q) => ({ what: 'ground', id: q.id, name: q.name, rings: q.rings }))];
  for (const q of seen) { q.edges = edgesOf(q, near, lot, site); q.layers = q.parts ? q.parts.flatMap((p) => p.layers.map(([mat, say, inches]) => ({ mat, say: p.k === 'walk' && mat === 'base' ? 'Stone under the walk' : say, in: inches, cuyd: (sizeOf(p.rings) * inches) / 12 / 27 }))) : layersOf(q.sh).map(([mat, say, inches]) => ({ mat, say, in: inches, cuyd: (q.sf * inches) / 12 / 27 })); }
  const lotR = lot ? lot.rings : null, sum = (is) => seen.filter((q) => q.is === is).reduce((a, q) => a + (is === 'street' && lotR ? sizeOf(intersect(q.rings, lotR)) : q.sf), 0), r = { pieces: seen, hid, house, lot, by: new Map(seen.map((q) => [q.id, q])), sums: { site: lotR ? sizeOf(lotR) : 0, house: lotR ? sizeOf(intersect(house, lotR)) : sizeOf(house), walls: sizeOf(lotR ? intersect([...walls, ...stands], lotR) : [...walls, ...stands]), ...Object.fromEntries([...KINDS_OF_GROUND, 'street', 'steps'].map((k) => [k, sum(k)])) } };
  if (lotR) { const cover = union([...house, ...walls, ...stands, ...seen.flatMap((q) => q.rings)]); r.left = difference(lotR, cover).filter((q) => Math.abs(ringArea(q)) * SF > 0.5); r.sums.left = sizeOf(r.left); } else { r.left = null; r.sums.left = 0; }
  const F = L.filter((sh) => sh.ground.is === 'fence').map((sh) => ({ id: sh.id, sh, is: 'fence', fence: fenceOf(sh), name: sh.name || 'Fence', rings: shapeFoot(sh).rings.filter(solidRing), sf: 0, edges: [], layers: [] })).filter((q) => q.fence); r.fences = F; for (const q of F) r.by.set(q.id, q);
  r.form = form; if (form) r.earth = earthOf(form, r, { house, walls, courts, lot });
  kept.set(S, { all, sig, site, form, seen: seen_, r }); return r;
}
// Where the ground is not flat it is drawn as a block cut out of the land: the lot, or where none is known 20 ft about what stands and is drawn there.
// { bare: what of it no piece covers, all: all of it but the house, rim: its edge, low: how deep the block goes, inches }
function earthOf(form, r, { house, walls, courts, lot }) {
  const hills = form.hills.flatMap((h) => h.R); let rim; if (lot) rim = union([...lot.rings, ...hills].map(ccw)); else { const P = [...house, ...walls, ...courts, ...hills, ...[...r.pieces.filter((q) => q.is !== 'street'), ...r.fences].flatMap((q) => q.rings)].flat().concat(form.falls.flatMap((f) => [f.a, f.b]), form.hills.flatMap((h) => [[h.B[0], h.B[1]], [h.B[2], h.B[3]]])), x = P.map((p) => p[0]), y = P.map((p) => p[1]), m = 40; rim = [[[Math.min(...x) - m, Math.min(...y) - m], [Math.max(...x) + m, Math.min(...y) - m], [Math.max(...x) + m, Math.max(...y) + m], [Math.min(...x) - m, Math.max(...y) + m]]]; }
  const built = [...house, ...walls, ...courts], all = built.length ? difference(rim, built) : rim, laid = r.pieces.filter((q) => q.is !== 'steps').flatMap((q) => q.rings), low = Math.min(alongRings(form, rim).lo, ...form.hills.map((h) => form.at(innermost(h.R).p)), ...(form.real ? rim.flatMap((q) => { const B = boxOf(q), out = []; for (let i = 1; i < 16; i++) for (let j = 1; j < 16; j++) { const p = [B[0] + ((B[2] - B[0]) * i) / 16, B[1] + ((B[3] - B[1]) * j) / 16]; if (inside(rim, p)) out.push(form.at(p)); } return out; }) : [])) - 36; return { rim, all, bare: laid.length ? difference(all, laid) : all, low };
}
const ccw = (q) => (ringArea(q) < 0 ? [...q].reverse() : q);
// names write themselves: where it lies to the house, and what it is. A name typed by hand stays
function name(L, state, ways) {
  const front = ways[0]?.n, used = new Map(); for (const q of L) {
    if (!q.sh.name && q.sh.ground.row && q.sh.ground.mix?.length) { const a = q.sh.ground.mix[0].plant.split('|'), base = `Row of ${(a[1] || a[0]).toLowerCase()}`, n = (used.get(base) || 0) + 1; used.set(base, n); q.name = n > 1 ? `${base} ${n}` : base; continue; }
    if (q.sh.name) { q.name = q.sh.name; continue; } const on = q.sh.ground.on?.door ? { side: q.sh.ground.on.side, wall: state.doors[q.sh.ground.on.door]?.wall } : q.sh.ground.on, w = on && state.walls[on.wall], R = w && rulerAt(w, on.side, q.sh.ground.on?.door ? midOf(state.doors[q.sh.ground.on.door]) : 0), d = R && front ? R.n[0] * front[0] + R.n[1] * front[1] : null, word = q.sh.ground.on?.door && q.is === 'paving' ? 'Walk' : GROUNDS[q.is].name, base = d == null ? word : `${d > 0.7 ? 'Front' : d < -0.7 ? 'Back' : 'Side'} ${word.toLowerCase()}`, n = (used.get(base) || 0) + 1; used.set(base, n); q.name = n > 1 ? `${base} ${n}` : base;
  }
}
// what lies along its edges: [{ what: 'house' | 'wall' | 'ground' | 'thing' | 'lot' | 'street' | 'open', name, id, ft }], the longest first
function edgesOf(q, near, lot, site) {
  const out = new Map(), others = near.filter((o) => o.id !== q.id), corners = others.flatMap((o) => o.rings.flat()).concat(lot ? lot.rings.flat() : []), put = (o, l) => { const k = o.id || o.name; if (!out.has(k)) out.set(k, { ...o, ft: 0 }); out.get(k).ft += l * FT; };
  for (const r of q.rings) for (let i = 0; i < r.length; i++) {
    const a = r[i], b = r[(i + 1) % r.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 1e-4) continue; const u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], T = [0, l]; for (const p of corners) { const t = (p[0] - a[0]) * u[0] + (p[1] - a[1]) * u[1]; if (t > 0.05 && t < l - 0.05 && Math.abs((p[0] - a[0]) * u[1] - (p[1] - a[1]) * u[0]) < 0.06) T.push(t); } T.sort((x, y) => x - y);
    for (let k = 1; k < T.length; k++) { const d = T[k] - T[k - 1]; if (d < 0.02) continue; const m = (T[k] + T[k - 1]) / 2, at = (o) => [a[0] + u[0] * m - u[1] * o, a[1] + u[1] * m + u[0] * o], e = inside(q.rings, at(0.08)) ? -0.12 : 0.12, p = at(e), o = others.find((x) => inside(x.rings, p));
      if (o) put({ what: o.what, id: o.id, name: o.name }, d); else if (lot && !inside(lot.rings, p)) { const f = at(e * 25), road = !lot.own && !(site?.parcels || []).some((x) => x.P?.length > 2 && inside([x.P], f)) ? roadBy(site, f) : null; put(road ? { what: 'street', name: road.name || 'the street' } : { what: 'lot', name: lot.own ? 'site edge' : 'lot line' }, d); } else put({ what: 'open', name: 'open ground' }, d); }
  }
  return [...out.values()].filter((e) => e.ft > 0.15).sort((x, y) => y.ft - x.ft);
}

// ---------- what grows there ----------
// plants: [{ id, at: [x, y], r: half the grown crown }] in cells. on: { id of a plant: the piece its trunk stands on, or null }, over: { id of a piece: [{ id, ft: how far its crown reaches in }] }
export function growingOn(land, plants) {
  const on = {}, over = {}; for (const p of plants) { const q = land?.pieces.find((x) => inside(x.rings, p.at)); on[p.id] = q?.id || null; for (const x of land?.pieces || []) { if (x === q) continue; const d = offEdge(x.rings, p.at); if (d < p.r - 0.1) (over[x.id] ||= []).push({ id: p.id, ft: (p.r - d) * FT }); } } return { on, over };
}

// a garden laid in a courtyard: there the floor of the house stops, and the roof over it as well. Nothing where no piece lies inside
export const gardenWells = (state) => { if (!Object.values(state.shapes || {}).some((sh) => isGround(sh) && sh.ground.is !== 'site')) return []; const c = houseOf(state).courts; if (!c.length) return []; return landOf(state).pieces.flatMap((q) => { try { return intersect(q.rings, c); } catch { return []; } }).filter((r) => Math.abs(ringArea(r)) > 1); };
