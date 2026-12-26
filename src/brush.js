// brush.js: painting on the ground (2026-12-25). Hold a plant, or a kind of ground, and drag: trees come up along the stroke as far apart as they grow, everything smaller becomes a bed in the
// shape of the stroke that fills itself (planting.js), lawn, paving and gravel lie where they were painted. Several plants can be in the brush at once. One stroke is one step back.
// It keeps off the house, off paving and gravel, and off the trees that stand already. A stroke that begins on a painted piece of the same kind makes that piece larger.
import { union, ringArea, CELL_IN } from './walls.js';
import { landOf, houseOf, within, offEdge, GROUNDS } from './ground.js';
import { pieceOfGround } from './groundtool.js';
import { grownWide, joinOp, isTree } from './planting.js';
import { cloneState, applyOp } from './model.js';

export const REACH = { open: 1.5, touch: 1, close: 0.72 };      // how far apart, in grown widths: a small gap, crowns that just touch, crowns in one another
export const SIZES = [2, 100];      // feet across
const FT = 12 / CELL_IN, SKIN = 3 * FT, r2 = (x) => Math.round(x * 100) / 100 + 0;      // a trunk stays 3 ft off a wall: ours, not a rule
const noise = (a, b, c = 0) => { let h = (a * 374761393 + b * 668265263 + c * 1274126177) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const capsule = (a, b, r, n = 9) => { const t = Math.atan2(b[1] - a[1], b[0] - a[0]), at = (p, w) => [p[0] + Math.cos(w) * r, p[1] + Math.sin(w) * r], P = []; for (let i = 0; i <= n; i++) P.push(at(b, t - Math.PI / 2 + (i / n) * Math.PI)); for (let i = 0; i <= n; i++) P.push(at(a, t + Math.PI / 2 + (i / n) * Math.PI)); return P; };
// fewer points, none of them moved, no part of the line farther off than e
function simpler(P, e) { const go = (a, b) => { const A = P[a], B = P[b % P.length], l = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1; let m = 0, k = -1; for (let i = a + 1; i < b; i++) { const d = l > 1e-6 && Math.abs((P[i][0] - A[0]) * (B[1] - A[1]) - (P[i][1] - A[1]) * (B[0] - A[0])) / l; if (d > m) { m = d; k = i; } } return m > e ? [...go(a, k), ...go(k, b)] : [A]; }; const h = P.length >> 1; return h < 2 ? P : [...go(0, h), ...go(h, P.length)]; }
const outer = (R) => R.reduce((a, r) => (!a || Math.abs(ringArea(r)) > Math.abs(ringArea(a)) ? r : a), null);

export class Stroke {
  // pieces: what a plant is as a placed piece (plants.js), or none with is: a kind of ground. r: half the brush, cells
  constructor(state, { pieces = [], is = null, r, near = 'touch', seed = 1 }) {
    this.s = state; this.is = is; this.r = r; this.seed = seed; this.path = []; this.rings = []; this.trees = []; this.seen = new Set(); this.kinds = pieces.filter(isTree).map((p) => ({ p, w: grownWide({ plant: p.plant, w: p.w / 12 }) * REACH[near] })); this.low = pieces.filter((p) => !isTree(p));
    const land = landOf(state); this.house = houseOf(state); this.hard = (land?.pieces || []).filter((q) => !['lawn', 'bed'].includes(q.is)).flatMap((q) => (q.parts ? q.parts.filter((p) => p.k !== 'strip').map((p) => p.rings) : q.rings.length ? [q.rings] : [])); this.stood = Object.values(state.furn || {}).filter((f) => f.grown && !f.hide && f.plant && isTree(f)).map((f) => ({ x: f.x + f.w / CELL_IN / 2, y: f.y + (f.d || f.w) / CELL_IN / 2, w: grownWide({ plant: f.plant, w: f.w / 12 }) * REACH[near] }));
    this.step = this.kinds.length ? Math.max(1, Math.min(...this.kinds.map((k) => k.w)) * 0.34) : 1;
  }
  free(x, y, w) {
    const { house: H, s } = this, p = [x, y]; if (!s.shell?.open && !(x > 0 && y > 0 && x < s.shell.w && y < s.shell.h)) return false; for (const R of [H.rings, H.walls]) if (R.length && (within(R, p) || offEdge(R, p) < SKIN)) return false; for (const R of this.hard) if (within(R, p) || offEdge(R, p) < 1) return false;
    return ![...this.stood, ...this.trees].some((t) => Math.hypot(t.x - x, t.y - y) < (t.w + w) / 2 - 0.02);
  }
  to(q) {
    const a = this.path[this.path.length - 1] || q; if (this.path.length && Math.hypot(q[0] - a[0], q[1] - a[1]) < Math.min(1, this.r / 4)) return false; this.path.push(q); if (this.is || this.low.length) this.rings = union([...this.rings, capsule(a, q, this.r)]); if (!this.kinds.length) return true;
    // places on a loose grid that is the same wherever a stroke begins, so that nothing jumps while it is painted
    const e = this.step, L = [], n = this.path.length === 1; for (let i = Math.floor((Math.min(a[0], q[0]) - this.r) / e); i * e <= Math.max(a[0], q[0]) + this.r; i++) for (let j = Math.floor((Math.min(a[1], q[1]) - this.r) / e); j * e <= Math.max(a[1], q[1]) + this.r; j++) {
      const k = `${i},${j}`; if (this.seen.has(k)) continue; const x = (i + noise(i, j, this.seed)) * e, y = (j + noise(i, j, this.seed + 7)) * e, dx = q[0] - a[0], dy = q[1] - a[1], l = dx * dx + dy * dy, t = l ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l)) : 0; if (Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t) > this.r) continue; this.seen.add(k); L.push([noise(i, j, this.seed + 3), x, y, i, j]);
    }
    if (n) L.unshift([-1, q[0], q[1], 0, this.seed]);      // the first stands where the pointer went down
    for (const [, x, y, i, j] of L.sort((a, b) => a[0] - b[0])) { const k = this.kinds[Math.floor(noise(i, j, this.seed + 11) * this.kinds.length)]; if (this.free(x, y, k.w)) this.trees.push({ x, y, w: k.w, p: k.p }); } return true;
  }
  // what it makes, as one step: { op, ids } or { no }
  done(rid) {
    const ops = this.trees.map((t) => { const { x: _, y: __, ...p } = t.p, id = rid('f'); return { t: 'addFurn', id, ...p, x: r2(t.x - p.w / CELL_IN / 2), y: r2(t.y - (p.d || p.w) / CELL_IN / 2), rot: 0 }; }), ids = ops.map((o) => o.id), is = this.is || (this.low.length ? 'bed' : null), kids = [];
    if (is && this.rings.length) {
      const s = cloneState(this.s), P = outer(this.rings), at = this.path[0], had = landOf(this.s)?.pieces.filter((q) => { const g = q.sh.ground; return q.is === is && !g.on && !g.to && !g.row && !q.sh.at && q.sh.profile?.pts?.every((v) => !v.c && !v.b) && within(q.rings, at); }).pop(), z = 1 + Object.values(this.s.shapes || {}).reduce((m, x) => Math.max(m, x.ground?.z ?? 0), 0);
      const full = simpler(had ? outer(union([...had.out, P])) : P, 0.25).map((p) => p.map((v) => Math.round(v * 12) / 12)), id = had?.id || rid('g'), make = pieceOfGround(id, is, full, { z }), op = had ? { t: 'setShape', id, set: { profile: make.shape.profile } } : make; applyOp(s, op); let ground = null; for (const p of this.low) { const o = joinOp(s, id, p); if (o) { applyOp(s, o); ground = o.set.ground; } }
      if (ground) { if (had) op.set.ground = ground; else op.shape.ground = ground; } if (landOf(s)?.by.get(id)) { ops.push(op); ids.push(id); kids.push(had ? 'larger' : 'new'); }
    }
    if (!ops.length) return { no: this.kinds.length ? 'No room for a tree there: it keeps off the house, off paving, and as far from others as it grows wide' : 'Nothing of it is on open ground' };
    const n = this.trees.length, what = [n ? `${n} tree${n > 1 ? 's' : ''}` : '', kids.length ? (is === 'bed' ? 'a bed' : GROUNDS[is].name.toLowerCase()) : ''].filter(Boolean).join(' and '); return { op: { t: 'batch', ops, label: `Painted ${what}` }, ids };
  }
}
