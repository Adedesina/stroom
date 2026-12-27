// groundtool.js: lawn, bed, paving, gravel, in the hand (2026-12-24). Pick one, then point: what a click there would give is shown first, with its square feet.
//   open ground: all that is left of the site       a wall, bed in hand: a strip along it, 8 ft deep, open at the doors       a door, paving in hand: a walk 4 ft wide to the lot line
//   a drag: just that part        a piece of another kind: it becomes what is in the hand
// The 8 and the 4 ft are ours. The site edge is drawn the same way where no lot line is known.
import { shapeFoot } from './shapes.js';
import { GROUNDS, landOf, lotOf, houseOf, waysOut, waysDown, depthOf, within, offEdge, sizeOf } from './ground.js';
import { formOf, groundAt } from './terrain.js';
import { STEP } from './steps.js';
import { heldBy, rulerOf, walkOf } from './groundfollow.js';
import { STREETS, crossOf, outlineOf, eased, offLine, middleOf } from './street.js';
import { RULES } from './rules.js';
import { FENCES, GATE, fenceOf, onFence } from './fence.js';
import { difference, intersect, ringArea, boxOf, CELL_IN } from './walls.js';
import { sfSay } from './groundplan.js';
import { fmtIn } from './units.js';

export const DEEP = 96, WIDE = 48, LEN = 120;      // inches: a bed at a wall, a walk, a walk where no lot is known
const r2 = (x) => Math.round(x * 100) / 100 + 0, pts = (P) => ({ pts: P.map(([x, y]) => ({ p: [r2(x * CELL_IN), r2(y * CELL_IN)] })) }), rect = (a, b) => [[a[0], a[1]], [b[0], a[1]], [b[0], b[1]], [a[0], b[1]]];
const feet_ = (c) => fmtIn(Math.round(c * CELL_IN)), upper = (t) => t[0].toUpperCase() + t.slice(1);
export const pieceOfGround = (id, is, P, g = {}, more = {}) => ({ t: 'addShape', id, label: is === 'site' ? 'Drew the edge of the site' : `Laid ${is === 'bed' ? 'a bed' : is}`, shape: { make: 'extrude', as: 'floor', h: -r2(depthOf(is)), profile: pts(P), ground: { is, ...g }, ...more } });
// the top of the heap: newest in front, a poured one under all
const nextZ = (state) => 1 + Object.values(state.shapes || {}).reduce((m, sh) => Math.max(m, sh.ground?.z ?? 0), 0);

// a street round a line (cells): its outline is worked out from its own numbers
export const streetOp = (id, L, g, z = 1) => { const { half } = crossOf(g); return { t: 'addShape', id, label: `Drew a street`, shape: { make: 'extrude', as: 'floor', h: -r2(depthOf('street')), profile: { pts: outlineOf(L, half).map((p) => ({ p })) }, ground: { is: 'street', lanes: g.lanes, lane: g.lane, park: [...g.park], strip: [...g.strip], walk: [...g.walk], ...(g.oneway ? { oneway: true } : {}), z } } }; };
// the same street with other numbers: the line down its middle stays
export function streetSet(sh, set, label) { const L = middleOf(sh), g = { ...sh.ground, ...set }; if (!L) return null; const op = streetOp(sh.id, L, { ...crossOf(sh.ground), ...g }); return { t: 'setShape', id: sh.id, set: { profile: op.shape.profile, at: null, ground: { ...g } }, label }; }
// along the side of the house a wall belongs to, its sidewalk up to the wall, and on past both corners
function streetAt(state, { w, side }, g) { const R = rulerOf(w, side), H = houseOf(state).rings.flat().map((p) => R.of(p)[0]), past = RULES.street.value.past / CELL_IN, half = crossOf(g).half[0] / CELL_IN; return [R.to(Math.min(0, ...H) - past, half), R.to(Math.max(R.L, ...H) + past, half)].map((p) => p.map((x) => Math.round(x * 1e4) / 1e4)); }

// a bed along the whole of a straight wall, on the side the pointer is
export function bedAt(state, wid, side, deep = DEEP) { const w = state.walls[wid], R = w && rulerOf(w, side); if (!R) return null; const H = houseOf(state), all = [...H.rings, ...H.walls], reach = (a, d) => { let x = a, i = 0; for (; i < 40; i++) { const q = R.to(x + d * 0.05, -0.05); if (!within(all, q)) break; x += d * 0.05; } if (i > 38) return a; let lo = 0, hi = 0.05; for (let k = 0; k < 14; k++) { const m = (lo + hi) / 2; if (within(all, R.to(x + d * m, -0.05))) lo = m; else hi = m; } return Math.round((x + d * lo) * 1e3) / 1e3; };
  // from corner to corner of the house, not from middle to middle of its walls; where the house goes on, it stops
  let a = reach(0, -1), b = reach(R.L, 1); const o = deep / CELL_IN, free = (x) => !within(all, R.to(x, 0.3)); for (let i = 0; i < 80 && !free(a + 0.05) && a < b; i++) a += 0.05; for (let i = 0; i < 80 && !free(b - 0.05) && a < b; i++) b -= 0.05;
  return b - a < 1 ? null : [R.to(a, 0), R.to(b, 0), R.to(b, o), R.to(a, o)]; }

// a flat shape somebody drew out there, a green one as in other programs: one click and it knows what it is
const canBeGround = (sh) => !sh.ground && !sh.hide && !sh.cut && !sh.join && !sh.slope && !sh.repeat && sh.make === 'extrude' && Math.abs(sh.h) <= 24 && Math.abs(sh.at?.o?.[2] || 0) <= 24 && !(Math.abs(sh.at?.u?.[2] || 0) + Math.abs(sh.at?.v?.[2] || 0) > 1e-6);

// ---------- what shapes the land (terrain.js), and steps down to it (steps.js) ----------
const round = (c, r) => ({ pts: [{ p: [r2(c[0] - r), r2(c[1])], mid: [r2(c[0]), r2(c[1] - r)] }, { p: [r2(c[0] + r), r2(c[1])], mid: [r2(c[0]), r2(c[1] + r)] }] }), flatOp = (id, label, profile, ground) => ({ t: 'addShape', id, label, shape: { make: 'extrude', as: 'floor', h: -1, profile, ground } });
export const MAKE = { hill: { way: 'hill', rise: 24 }, fall: { by: 24 }, steps: { rail: 'bars' }, fence: { kind: 'mesh', tall: FENCES.mesh.tall, mat: FENCES.mesh.mat, gate: GATE } };
// a fence along a line (cells)
export const fenceOp = (id, L, make = MAKE.fence, z = 1) => ({ t: 'addShape', id, label: 'Drew a fence', shape: { make: 'extrude', as: 'floor', h: -1, profile: { pts: outlineOf(L, [2, 2]).map((p) => ({ p })) }, ground: { is: 'fence', kind: make.kind, tall: make.tall, mat: make.mat, gates: [], z } } });
// a gate where a fence was clicked, or the one that is there taken away
export function gateOp(sh, p, wide = GATE) {
  const F = fenceOf(sh); if (!F) return null; const { s } = onFence(F, p), had = F.gates.find((q) => s >= q.a && s <= q.b), L = sh.ground.gates || []; if (had) return { op: { t: 'setShape', id: sh.id, set: { ground: { ...sh.ground, gates: L.filter((_, i) => i !== had.k) } }, label: 'Took a gate out of the fence' }, id: sh.id, what: '', note: 'Click to take this gate away' };
  const op = { t: 'setShape', id: sh.id, set: { ground: { ...sh.ground, gates: [...L, { at: Math.round(s), wide }] } }, label: `Gate ${fmtIn(wide)} wide` }, room = fenceOf({ ...sh, ground: op.set.ground }); return room.gates.length > F.gates.length ? { op, id: sh.id, what: '', note: `A gate here, ${fmtIn(Math.round(room.gates.find((q) => q.k === L.length)?.wide || wide))} wide` } : { no: 'No room for a gate here' };
}
const fenceNear = (state, q, near) => Object.values(state.shapes || {}).filter((sh) => sh.ground?.is === 'fence' && !sh.hide).map((sh) => { const F = fenceOf(sh), o = F && onFence(F, q); return o ? { sh, F, ...o } : null; }).filter((o) => o && o.d < near * CELL_IN).sort((a, b) => a.d - b.d)[0] || null;
// a hill round a point of the plan, r cells wide from there
export function hillOp(state, id, c, r, make = MAKE.hill, z = 1) { const g = make.way === 'level' ? { is: 'hill', way: 'level', top: Math.round(groundAt(state, c)), z } : { is: 'hill', rise: make.rise, z }; return flatOp(id, make.way === 'level' ? 'Made the ground level' : make.rise < 0 ? 'Made a hollow' : 'Made a hill', round(c.map((x) => x * CELL_IN), r * CELL_IN), g); }
// the ground falls from a to b
export function fallOp(id, a, b, by = 24, z = 1) { const d = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(...d) || 1, n = [-d[1] / l * 2, d[0] / l * 2], P = [[a[0] - n[0], a[1] - n[1]], [b[0] - n[0], b[1] - n[1]], [b[0] + n[0], b[1] + n[1]], [a[0] + n[0], a[1] + n[1]]]; return flatOp(id, 'The ground falls', { pts: P.map(([x, y]) => ({ p: [Math.round(x * CELL_IN * 1e3) / 1e3, Math.round(y * CELL_IN * 1e3) / 1e3] })) }, { is: 'fall', by, z }); }
function stepsAt(state, q, near, id, z, make) {
  const w = waysDown(state).map((d) => ({ d, a: (q[0] - d.at[0]) * d.u[0] + (q[1] - d.at[1]) * d.u[1], o: (q[0] - d.at[0]) * d.n[0] + (q[1] - d.at[1]) * d.n[1] })).filter((o) => Math.abs(o.a) < o.d.width / 2 + near / 2 && o.o > -near && o.o < 14).sort((a, b) => Math.abs(a.o) - Math.abs(b.o))[0]?.d;
  if (!w) return { no: waysDown(state).length ? 'Click a door that leads outside, or a gap in a railing' : 'Steps start at a door that leads outside. There is none yet' };
  const had = Object.values(state.shapes || {}).find((sh) => sh.ground?.is === 'steps' && sh.ground.on?.door === w.door); if (had) return { no: 'This door has its steps already', ids: [had.id] };
  if (!formOf(state) && groundAt(state, w.at) > -0.5) return { no: 'The ground is level with the floor. Type how far it lies below, under the tiles' };
  const on = { door: w.door, side: w.side, wide: Math.max(36, Math.round(w.width * CELL_IN + (w.open ? 0 : 12))), len: 60 }, P = walkOf(state, on); if (!P) return { no: 'Click a door that leads outside, or a gap in a railing' }; return { op: { ...pieceOfGround(id, 'steps', P, { on, land: w.open ? 0 : STEP.land, tread: STEP.tread, rail: make.rail, z }), label: 'Steps from a door' }, what: 'steps from the door' };
}

// what lies under the pointer, for what is in the hand: { op, ids, say } or { no: why not }
export function offer(state, is, p, id, { px = 0.05, road = STREETS.quiet, make = MAKE } = {}) {
  if (is === 'steps') return stepsAt(state, [p.x, p.y], Math.max(3, 14 * px), id, nextZ(state), make.steps); if (is === 'fall') return { no: 'Drag from where it is high to where it is low' }; if (is === 'hill') return { op: hillOp(state, id, [Math.round(p.x), Math.round(p.y)], 20, make.hill, nextZ(state)), what: '', note: `Click for one ${feet_(40)} across, or drag from its middle` };
  if (is === 'fence') { const o = fenceNear(state, [p.x, p.y], Math.max(1, 8 * px)); return o ? gateOp(o.sh, [p.x, p.y], make.fence.gate) : { no: 'Click where the fence begins, or drag it. Click a fence for a gate' }; }
  const q = [p.x, p.y], land = landOf(state), H = houseOf(state), lot = lotOf(state), z = nextZ(state), near = Math.max(3, 14 * px); if (is === 'site') return { no: 'Press and drag to draw the edge of your site' };
  if (is === 'paving') { const w = waysOut(state).map((d) => ({ d, off: Math.hypot(q[0] - d.at[0] - d.n[0] * 0.6, q[1] - d.at[1] - d.n[1] * 0.6) })).filter((o) => o.off < o.d.width / 2 + near).sort((a, b) => a.off - b.off)[0]?.d;
    if (w) { const had = land?.pieces.find((x) => x.sh.ground.on?.door === w.door); if (had) return { no: 'A walk starts at this door already', ids: [had.id] }; const on = { door: w.door, side: w.side, wide: WIDE, len: LEN }; if (lot) { const [f] = [walkOf(state, { ...on, len: 2400 })], far = Math.max(0, ...intersect([f], lot.rings).filter((r) => within([r], [w.at[0] + w.n[0] * 0.05, w.at[1] + w.n[1] * 0.05])).flat().map((c) => (c[0] - w.at[0]) * w.n[0] + (c[1] - w.at[1]) * w.n[1])); if (far > 1) on.len = Math.round(far * CELL_IN); } const P = walkOf(state, on); return { op: pieceOfGround(id, is, P, { on, z, ...(lot ? { to: 'lot' } : {}) }), what: 'a walk from the door' }; } }
  const walls = Object.values(state.walls).filter((w) => !w.hide).map((w) => { for (const side of [1, -1]) { const R = rulerOf(w, side); if (!R) return null; const [a, o] = R.of(q); if (a > -0.5 && a < R.L + 0.5 && o > -0.9 && o < near && !within(H.rings, R.to(Math.max(0.6, Math.min(R.L - 0.6, a)), 0.6))) return { w, side, o }; } return null; }).filter(Boolean).sort((a, b) => a.o - b.o);
  if (is === 'street') return walls[0] ? { op: streetOp(id, streetAt(state, walls[0], road), road, z), what: 'a street along the house' } : within(H.rings, q) ? { no: 'Point outside the house' } : { no: 'Click where the street begins, or drag it' };
  if (is === 'bed' && walls[0]) { const { w, side } = walls[0], had = land?.pieces.find((x) => x.sh.ground.on?.wall === w.id && x.sh.ground.on.side === side); if (had) return { no: 'A bed lies along this wall already', ids: [had.id] }; const P = bedAt(state, w.id, side); if (P) return { op: pieceOfGround(id, is, P, { z, on: { wall: w.id, side, pts: [] } }), what: 'a bed along the wall' }; }
  if (within(H.rings, q)) return { no: 'This room has a roof. On its card, open it to the sky first' };
  const drawn = Object.values(state.shapes || {}).filter((sh) => canBeGround(sh) && within(shapeFoot(sh).rings, q)).pop(); if (drawn) return { op: { t: 'setShape', id: drawn.id, set: { ground: { is, z }, as: 'floor', h: -r2(depthOf(is)), mat: null, ...(drawn.at ? { at: { ...drawn.at, o: [drawn.at.o[0], drawn.at.o[1], 0] } } : {}) }, label: `The drawn shape becomes ${is === 'bed' ? 'a bed' : is}` }, id: drawn.id, what: `this shape becomes ${is === 'bed' ? 'a bed' : is}` };
  const on = land?.pieces.find((x) => within(x.rings, q)); if (on) { if (on.is === is) return { no: `This is ${is === 'bed' ? 'a bed' : is} already`, ids: [on.id] }; return { op: { t: 'setShape', id: on.id, set: { ground: { ...on.sh.ground, is }, h: -r2(depthOf(is)) }, label: `${on.name} becomes ${is}` }, id: on.id, what: `${on.name.toLowerCase()} becomes ${is}` }; }
  const court = H.courts.filter((r) => within([r], q)).sort((a, b) => Math.abs(ringArea(a)) - Math.abs(ringArea(b)))[0]; if (court) return { op: pieceOfGround(id, is, court, { z: 0 }), what: 'the whole yard within its walls' };
  if (!lot) return { no: 'Press and drag to draw it. With an address, or the edge of your site, one click fills it' }; if (!within(lot.rings, q)) return { no: 'This is outside the site' };
  // what is left may lie in parts, as before and behind the house: poured, it is one piece that keeps clear of all there is
  return { op: pieceOfGround(id, is, lot.rings.reduce((a, b) => (Math.abs(ringArea(b)) > Math.abs(ringArea(a)) ? b : a)), { to: 'lot', z: 0 }), what: 'all that is left' };
}
// a corner that comes near a wall's face, the lot line or another piece goes onto it; else the 6-inch grid
export function stick(state, p, reach) {
  const H = houseOf(state), land = landOf(state), lot = lotOf(state), X = [], Y = [], take = (R, w) => { for (const r of R) for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length]; if (Math.abs(a[0] - b[0]) < 1e-6 && Math.min(a[1], b[1]) - reach < p.y && p.y < Math.max(a[1], b[1]) + reach) X.push([a[0], w]); if (Math.abs(a[1] - b[1]) < 1e-6 && Math.min(a[0], b[0]) - reach < p.x && p.x < Math.max(a[0], b[0]) + reach) Y.push([a[1], w]); } };
  take(H.rings, 0); take(H.walls, 0); if (lot) take(lot.rings, 1); for (const q of land?.pieces || []) take(q.rings, 2); const best = (L, v) => { const o = L.filter(([x]) => Math.abs(x - v) < reach).sort((a, b) => Math.abs(a[0] - v) - Math.abs(b[0] - v) || a[1] - b[1])[0]; return o ? o[0] : Math.round(v); }; return [best(X, p.x), best(Y, p.y)];
}
// just that part, dragged from a to b. A bed with a side on a wall's face goes with that wall
export function part(state, is, a, b, id, make = MAKE) {
  if (is === 'steps') return stepsAt(state, b, 3, id, nextZ(state), make.steps); if (is === 'hill' || is === 'fall') { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 3) return { no: 'Drag a little further' }; return is === 'hill' ? { op: hillOp(state, id, a, l, make.hill, nextZ(state)), what: '', note: `${feet_(l * 2)} across` } : { op: fallOp(id, a, b, make.fall.by, nextZ(state)), what: '', note: `Falls ${fmtIn(make.fall.by)} over ${feet_(l)}, ${Math.round((make.fall.by / (l * CELL_IN)) * 1000) / 10}%` }; }
  if (Math.abs(a[0] - b[0]) < 1 || Math.abs(a[1] - b[1]) < 1) return { no: 'Drag a little further' }; const lo = [Math.min(a[0], b[0]), Math.min(a[1], b[1])], hi = [Math.max(a[0], b[0]), Math.max(a[1], b[1])], P = rect(lo, hi), H = houseOf(state); if (is === 'site') return { op: pieceOfGround(id, is, P), what: 'the edge of your site', size: [hi[0] - lo[0], hi[1] - lo[1]] };
  if (sizeOf(difference([P], [...H.rings, ...H.walls])) < 0.3) return { no: 'This room has a roof. On its card, open it to the sky first' }; const op = pieceOfGround(id, is, P, { z: nextZ(state) }); if (is === 'bed') { let most = 1; for (const w of Object.values(state.walls)) for (const side of [1, -1]) { const R = !w.hide && rulerOf(w, side); if (!R || within(H.rings, R.to(R.L / 2, 0.5))) continue; const g = heldBy(op.shape, w, side); if (!g) continue; const A = P.map((q) => R.of(q)).filter((q) => Math.abs(q[1]) < 0.35).map((q) => Math.max(0, Math.min(R.L, q[0]))), l = Math.max(...A) - Math.min(...A); if (l > most) { most = l; op.shape.ground.on = g; } } }
  return { op, what: `a ${is === 'bed' ? 'bed' : `piece of ${is}`}`, size: [hi[0] - lo[0], hi[1] - lo[1]] };
}

export class GroundTool {
  // S: { state, commit, preview, clear, tip, toast, px, ftIn, rid, changed }
  constructor(S) { this.S = S; this.is = null; this.a = null; this.L = []; this.road = { ...STREETS.quiet }; this.make = structuredClone(MAKE); this.ended = 0; }
  take(is) { if (is === 'real') { this.S.ready(); this.is = null; this.S.changed(); return void this.S.real(); } const went = this.S.ready() || ''; this.is = this.is === is ? null : is; this.a = this.o = null; this.L = []; this.id = this.S.rid(); this.S.clear(); this.S.changed(); if (this.is) this.S.toast(went + (is === 'site' ? 'Drag from one corner of your site to the other' : is === 'hill' ? 'Drag from the middle of it outward, or click. Esc puts it down' : is === 'fall' ? 'Drag from where the ground is high to where it is low' : is === 'steps' ? 'Click a door that leads outside, or a gap in a railing' : is === 'fence' ? 'Fence: click where it goes, point by point. Click the last point again, or press Enter, to end it. Click a fence for a gate' : is === 'street' ? 'Street: click a wall for one along it, or click where it goes, point by point. Click the last point again, or press Enter, to end it' : `${GROUNDS[is].name}: click where it goes, or drag just a part. Esc puts it down`)); }
  // a street and a fence are drawn as a line, point by point
  get lines() { return this.is === 'street' || this.is === 'fence'; }
  drop() { if (!this.is) return false; if (this.L.length) { this.back(); return true; } this.is = this.a = this.o = null; this.S.clear(); this.S.changed(); return true; }
  // ---- a street: point by point, or dragged straight ----
  // where a corner of it goes: onto the middle of a street that is there, else the 6-inch grid; close to square with what was drawn before, square
  spot(p, from) {
    const st = this.S.state(), reach = Math.max(2, 12 * this.S.px()); if (this.is === 'fence') { const e = this.edge(st, [p.x, p.y], Math.max(1, 9 * this.S.px())); if (e) return e; } else for (const sh of Object.values(st.shapes || {})) if (sh.ground?.is === 'street' && !sh.hide) { const L = middleOf(sh), z = L && offLine(L, [p.x, p.y]); if (z && z.d < reach) return z.p; } let q = [Math.round(p.x), Math.round(p.y)]; if (!from) return q;
    const d = [q[0] - from[0], q[1] - from[1]], l = Math.hypot(...d), b = this.L[this.L.length - 2], a0 = b ? Math.atan2(from[1] - b[1], from[0] - b[0]) : 0; if (l < 1) return q; for (const base of [0, a0]) { const a = Math.atan2(d[1], d[0]) - base, k = Math.round(a / (Math.PI / 4)) * (Math.PI / 4); if (Math.abs(a - k) < 0.06) { q = [from[0] + Math.cos(base + k) * l, from[1] + Math.sin(base + k) * l]; break; } } return q.map((x) => Math.round(x * 1e4) / 1e4);
  }
  // a fence: onto its own first point, the end of another, a corner of the lot or its line, the face of the house
  edge(st, q, reach) {
    const far = (a) => Math.hypot(a[0] - q[0], a[1] - q[1]), lot = lotOf(st), H = houseOf(st), ends = Object.values(st.shapes || {}).filter((sh) => sh.ground?.is === 'fence' && !sh.hide).flatMap((sh) => { const L = middleOf(sh); return L ? [L[0], L[L.length - 1]] : []; }), pts = [...(this.L.length > 2 ? [this.L[0]] : []), ...ends, ...(lot?.rings.flat() || [])].filter((a) => far(a) < reach).sort((a, b) => far(a) - far(b)); if (pts[0]) return pts[0]; const l = this.L[this.L.length - 1]; let best = null;
    for (const r of [...(lot?.rings || []), ...H.rings, ...H.walls]) for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length], d = [b[0] - a[0], b[1] - a[1]], m = d[0] ** 2 + d[1] ** 2; if (m < 1e-6) continue; let t = Math.max(0, Math.min(1, ((q[0] - a[0]) * d[0] + (q[1] - a[1]) * d[1]) / m)); if (l) { const s = Math.max(0, Math.min(1, ((l[0] - a[0]) * d[0] + (l[1] - a[1]) * d[1]) / m)), c = [a[0] + d[0] * s, a[1] + d[1] * s]; if (far(c) < reach) t = s; } const c = [a[0] + d[0] * t, a[1] + d[1] * t]; if (far(c) < reach && (!best || far(c) < far(best))) best = c; } return best?.map((x) => Math.round(x * 1e4) / 1e4);
  }
  way(L) { if (this.is === 'fence') { const P = L.filter((p, i) => !i || Math.hypot(p[0] - L[i - 1][0], p[1] - L[i - 1][1]) > 0.5), len = P.reduce((s, p, i) => s + (i ? Math.hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1]) : 0), 0); return P.length < 2 || len < 2 ? { no: 'A little further' } : { op: fenceOp(this.id, P, this.make.fence, nextZ(this.S.state())), what: '', note: `Fence, ${this.S.ftIn(len * CELL_IN)} long, ${fmtIn(this.make.fence.tall)} high` }; }
    const P = L.filter((p, i) => !i || Math.hypot(p[0] - L[i - 1][0], p[1] - L[i - 1][1]) > 0.5), len = P.reduce((s, p, i) => s + (i ? Math.hypot(p[0] - P[i - 1][0], p[1] - P[i - 1][1]) : 0), 0); return P.length < 2 || len < 16 ? { no: 'A little further' } : { op: streetOp(this.id, eased(P), this.road, nextZ(this.S.state())), what: `a street, ${this.S.ftIn(len * CELL_IN)} long` }; }
  end() { if (!this.L.length) return false; const o = this.way(this.L); if (o.no) { this.back(); return true; } this.put(o); return true; }
  // a fence goes on from the end of another one: there a click is a beginning, not a gate
  atEnd(q) { return Object.values(this.S.state().shapes || {}).some((sh) => { const L = sh.ground?.is === 'fence' && !sh.hide && middleOf(sh); return L && [L[0], L[L.length - 1]].some((a) => Math.hypot(a[0] - q[0], a[1] - q[1]) < 0.01); }); }
  less() { if (!this.L.length) return false; this.L.pop(); this.key = null; if (this.at) this.hover(this.at); return true; }
  put(o, again) { const { S } = this, id = o.id || this.id; this.id = S.rid(); this.o = null; this.L = []; this.ended = Date.now(); if (!again) this.is = null; S.clear(true); S.commit(o.op, id); S.changed(); }
  // the piece as it would come to lie, in words: its name and what is really its own of it
  words(o) { if (o.no) return o.no; if (o.note) return o.note; const T = o.after && this.is === 'steps' && landOf(o.after)?.by.get(o.id || this.id)?.steps; if (T) return T.n ? `${T.n} riser${T.n > 1 ? 's' : ''} of ${fmtIn(Math.round(T.R * 8) / 8)}, down ${fmtIn(Math.round(T.drop))}` : T.say; const s = o.after, q = s && landOf(s)?.by.get(o.id || this.id), n = o.size ? `${this.S.ftIn(o.size[0] * CELL_IN)} by ${this.S.ftIn(o.size[1] * CELL_IN)}` : ''; return [upper(o.what), n, q && this.is !== 'site' ? sfSay(q.sf) : ''].filter(Boolean).join(' · '); }
  show(o, p) { this.o = o; if (o.op) o.after = this.S.preview(o.op); else this.S.clear(true); this.S.tip(p, this.words(o), o); }
  hover(p) { this.at = p; if (this.is === 'fence' && !this.L.length && this.atEnd(this.spot(p))) { this.key = null; return this.show({ no: 'Click to go on from this end' }, p); } if (this.L.length) { this.key = null; return this.show(this.way([...this.L, this.spot(p, this.L[this.L.length - 1])]), p); } const { S } = this, st = S.state(), o = offer(st, this.is, p, this.id, { px: S.px(), road: this.road, make: this.make }), key = o.op ? JSON.stringify(o.op) : `no ${o.no}`; if (key === this.key && this.o) { S.tip(p, this.words(this.o), this.o); return; } this.key = key; this.show(o, p); }
  down(p, e) { if (this.lines) { this.a = this.spot(p, this.L[this.L.length - 1]); this.moved = false; if (e.pointerType === 'touch') { this.key = null; this.hover(p); } return; } this.a = stick(this.S.state(), p, Math.max(0.75, 9 * this.S.px())); this.from = p; this.moved = false; if (e.pointerType === 'touch') { this.key = null; this.hover(p); } }
  move(p, far) { if (!far && !this.moved) return; if (this.lines) { if (this.L.length) { this.a = this.spot(p, this.L[this.L.length - 1]); return this.hover(p); } this.moved = true; this.key = null; return this.show(this.way([this.a, this.spot(p, this.a)]), p); } this.moved = true; const st = this.S.state(), b = stick(st, p, Math.max(0.75, 9 * this.S.px())); this.key = null; this.show(part(st, this.is, this.a, b, this.id, this.make), p); }
  up(p, again) {
    const { S } = this; if (this.lines && !this.moved) {
      const l = this.L[this.L.length - 1], q = this.a || this.spot(p, l); this.a = null; if (l) { if (Math.hypot(q[0] - l[0], q[1] - l[1]) < Math.max(1, 6 * S.px())) return void this.end(); this.L.push(q); if (this.is === 'fence' && this.L.length > 3 && Math.hypot(q[0] - this.L[0][0], q[1] - this.L[0][1]) < 0.01) return void this.end(); this.hover(p); return; }
      const o = offer(S.state(), this.is, p, this.id, { px: S.px(), road: this.road, make: this.make }); if (o.op && !(this.is === 'fence' && this.atEnd(q))) return this.put(o, again); if (within(houseOf(S.state()).rings, [p.x, p.y]) && !(this.is === 'fence' && !within(houseOf(S.state()).rings, q))) return S.toast(o.no || 'Point outside the house'); this.L = [q]; this.key = null; this.hover(p); return;
    }
    if (!this.moved) { this.key = null; this.hover(p); } const o = this.o; this.a = null; this.moved = false; this.key = null; if (!o?.op) { S.clear(); if (o?.no) S.toast(o.no); return; } const id = o.id || this.id; this.id = S.rid(); this.o = null; if (!again) this.is = null; S.clear(true); S.commit(o.op, id); S.changed(); }
  back() { this.a = null; this.L = []; this.moved = false; this.key = null; this.o = null; this.S.clear(); }
}
