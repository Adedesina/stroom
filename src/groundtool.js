// groundtool.js: lawn, bed, paving, gravel, in the hand (2026-12-24). Pick one, then point: what a click there would give is shown first, with its square feet.
//   open ground: all that is left of the site       a wall, bed in hand: a strip along it, 8 ft deep, open at the doors       a door, paving in hand: a walk 4 ft wide to the lot line
//   a drag: just that part        a piece of another kind: it becomes what is in the hand
// The 8 and the 4 ft are ours. The site edge is drawn the same way where no lot line is known.
import { shapeFoot } from './shapes.js';
import { GROUNDS, landOf, lotOf, houseOf, waysOut, depthOf, within, offEdge, sizeOf } from './ground.js';
import { heldBy, rulerOf, walkOf } from './groundfollow.js';
import { difference, intersect, ringArea, boxOf, CELL_IN } from './walls.js';
import { sfSay } from './groundplan.js';

export const DEEP = 96, WIDE = 48, LEN = 120;      // inches: a bed at a wall, a walk, a walk where no lot is known
const r2 = (x) => Math.round(x * 100) / 100 + 0, pts = (P) => ({ pts: P.map(([x, y]) => ({ p: [r2(x * CELL_IN), r2(y * CELL_IN)] })) }), rect = (a, b) => [[a[0], a[1]], [b[0], a[1]], [b[0], b[1]], [a[0], b[1]]];
const upper = (t) => t[0].toUpperCase() + t.slice(1);
export const pieceOfGround = (id, is, P, g = {}, more = {}) => ({ t: 'addShape', id, label: is === 'site' ? 'Drew the edge of the site' : `Laid ${is === 'bed' ? 'a bed' : is}`, shape: { make: 'extrude', as: 'floor', h: -r2(depthOf(is)), profile: pts(P), ground: { is, ...g }, ...more } });
// the top of the heap: newest in front, a poured one under all
const nextZ = (state) => 1 + Object.values(state.shapes || {}).reduce((m, sh) => Math.max(m, sh.ground?.z ?? 0), 0);

// a bed along the whole of a straight wall, on the side the pointer is
export function bedAt(state, wid, side, deep = DEEP) { const w = state.walls[wid], R = w && rulerOf(w, side); if (!R) return null; const H = houseOf(state), all = [...H.rings, ...H.walls], reach = (a, d) => { let x = a, i = 0; for (; i < 40; i++) { const q = R.to(x + d * 0.05, -0.05); if (!within(all, q)) break; x += d * 0.05; } if (i > 38) return a; let lo = 0, hi = 0.05; for (let k = 0; k < 14; k++) { const m = (lo + hi) / 2; if (within(all, R.to(x + d * m, -0.05))) lo = m; else hi = m; } return Math.round((x + d * lo) * 1e3) / 1e3; };
  // from corner to corner of the house, not from middle to middle of its walls; where the house goes on, it stops
  let a = reach(0, -1), b = reach(R.L, 1); const o = deep / CELL_IN, free = (x) => !within(all, R.to(x, 0.3)); for (let i = 0; i < 80 && !free(a + 0.05) && a < b; i++) a += 0.05; for (let i = 0; i < 80 && !free(b - 0.05) && a < b; i++) b -= 0.05;
  return b - a < 1 ? null : [R.to(a, 0), R.to(b, 0), R.to(b, o), R.to(a, o)]; }

// a flat shape somebody drew out there, a green one as in other programs: one click and it knows what it is
const canBeGround = (sh) => !sh.ground && !sh.hide && !sh.cut && !sh.join && !sh.slope && !sh.repeat && sh.make === 'extrude' && Math.abs(sh.h) <= 24 && Math.abs(sh.at?.o?.[2] || 0) <= 24 && !(Math.abs(sh.at?.u?.[2] || 0) + Math.abs(sh.at?.v?.[2] || 0) > 1e-6);

// what lies under the pointer, for what is in the hand: { op, ids, say } or { no: why not }
export function offer(state, is, p, id, { px = 0.05 } = {}) {
  const q = [p.x, p.y], land = landOf(state), H = houseOf(state), lot = lotOf(state), z = nextZ(state), near = Math.max(3, 14 * px); if (is === 'site') return { no: 'Press and drag to draw the edge of your site' };
  if (is === 'paving') { const w = waysOut(state).map((d) => ({ d, off: Math.hypot(q[0] - d.at[0] - d.n[0] * 0.6, q[1] - d.at[1] - d.n[1] * 0.6) })).filter((o) => o.off < o.d.width / 2 + near).sort((a, b) => a.off - b.off)[0]?.d;
    if (w) { const had = land?.pieces.find((x) => x.sh.ground.on?.door === w.door); if (had) return { no: 'A walk starts at this door already', ids: [had.id] }; const on = { door: w.door, side: w.side, wide: WIDE, len: LEN }; if (lot) { const [f] = [walkOf(state, { ...on, len: 2400 })], far = Math.max(0, ...intersect([f], lot.rings).filter((r) => within([r], [w.at[0] + w.n[0] * 0.05, w.at[1] + w.n[1] * 0.05])).flat().map((c) => (c[0] - w.at[0]) * w.n[0] + (c[1] - w.at[1]) * w.n[1])); if (far > 1) on.len = Math.round(far * CELL_IN); } const P = walkOf(state, on); return { op: pieceOfGround(id, is, P, { on, z, ...(lot ? { to: 'lot' } : {}) }), what: 'a walk from the door' }; } }
  const walls = Object.values(state.walls).filter((w) => !w.hide).map((w) => { for (const side of [1, -1]) { const R = rulerOf(w, side); if (!R) return null; const [a, o] = R.of(q); if (a > -0.5 && a < R.L + 0.5 && o > -0.9 && o < near && !within(H.rings, R.to(Math.max(0.6, Math.min(R.L - 0.6, a)), 0.6))) return { w, side, o }; } return null; }).filter(Boolean).sort((a, b) => a.o - b.o);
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
export function part(state, is, a, b, id) {
  if (Math.abs(a[0] - b[0]) < 1 || Math.abs(a[1] - b[1]) < 1) return { no: 'Drag a little further' }; const lo = [Math.min(a[0], b[0]), Math.min(a[1], b[1])], hi = [Math.max(a[0], b[0]), Math.max(a[1], b[1])], P = rect(lo, hi), H = houseOf(state); if (is === 'site') return { op: pieceOfGround(id, is, P), what: 'the edge of your site', size: [hi[0] - lo[0], hi[1] - lo[1]] };
  if (sizeOf(difference([P], [...H.rings, ...H.walls])) < 0.3) return { no: 'This room has a roof. On its card, open it to the sky first' }; const op = pieceOfGround(id, is, P, { z: nextZ(state) }); if (is === 'bed') { let most = 1; for (const w of Object.values(state.walls)) for (const side of [1, -1]) { const R = !w.hide && rulerOf(w, side); if (!R || within(H.rings, R.to(R.L / 2, 0.5))) continue; const g = heldBy(op.shape, w, side); if (!g) continue; const A = P.map((q) => R.of(q)).filter((q) => Math.abs(q[1]) < 0.35).map((q) => Math.max(0, Math.min(R.L, q[0]))), l = Math.max(...A) - Math.min(...A); if (l > most) { most = l; op.shape.ground.on = g; } } }
  return { op, what: `a ${is === 'bed' ? 'bed' : `piece of ${is}`}`, size: [hi[0] - lo[0], hi[1] - lo[1]] };
}

export class GroundTool {
  // S: { state, commit, preview, clear, tip, toast, px, ftIn, rid, changed }
  constructor(S) { this.S = S; this.is = null; this.a = null; }
  take(is) { const went = this.S.ready() || ''; this.is = this.is === is ? null : is; this.a = this.o = null; this.id = this.S.rid(); this.S.clear(); this.S.changed(); if (this.is) this.S.toast(went + (is === 'site' ? 'Drag from one corner of your site to the other' : `${GROUNDS[is].name}: click where it goes, or drag just a part. Esc puts it down`)); }
  drop() { if (!this.is) return false; this.is = this.a = this.o = null; this.S.clear(); this.S.changed(); return true; }
  // the piece as it would come to lie, in words: its name and what is really its own of it
  words(o) { if (o.no) return o.no; const s = o.after, q = s && landOf(s)?.by.get(o.id || this.id), n = o.size ? `${this.S.ftIn(o.size[0] * CELL_IN)} by ${this.S.ftIn(o.size[1] * CELL_IN)}` : ''; return [upper(o.what), n, q && this.is !== 'site' ? sfSay(q.sf) : ''].filter(Boolean).join(' · '); }
  show(o, p) { this.o = o; if (o.op) o.after = this.S.preview(o.op); else this.S.clear(true); this.S.tip(p, this.words(o), o); }
  hover(p) { this.at = p; const { S } = this, st = S.state(), o = offer(st, this.is, p, this.id, { px: S.px() }), key = o.op ? JSON.stringify(o.op) : `no ${o.no}`; if (key === this.key && this.o) { S.tip(p, this.words(this.o), this.o); return; } this.key = key; this.show(o, p); }
  down(p, e) { this.a = stick(this.S.state(), p, Math.max(0.75, 9 * this.S.px())); this.from = p; this.moved = false; if (e.pointerType === 'touch') { this.key = null; this.hover(p); } }
  move(p, far) { if (!far && !this.moved) return; this.moved = true; const st = this.S.state(), b = stick(st, p, Math.max(0.75, 9 * this.S.px())); this.key = null; this.show(part(st, this.is, this.a, b, this.id), p); }
  up(p, again) { const { S } = this; if (!this.moved) { this.key = null; this.hover(p); } const o = this.o; this.a = null; this.moved = false; this.key = null; if (!o?.op) { S.clear(); if (o?.no) S.toast(o.no); return; } const id = o.id || this.id; this.id = S.rid(); this.o = null; if (!again) this.is = null; S.clear(true); S.commit(o.op, id); S.changed(); }
  back() { this.a = null; this.moved = false; this.key = null; this.o = null; this.S.clear(); }
}
