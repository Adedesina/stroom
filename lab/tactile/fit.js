// fit.js: does it fit, how deep is it in the way, and what is the shortest move that clears it. Measured on the real shapes: walls by the thickness they
// have, curved ones in short straight parts, furniture at the angle it stands. (Stroom's engine asks the same on a 6 in grid.)
import { fmtIn } from '../../src/units.js';
import { pieceOf } from '../scene/assets.js';
export const SLACK = 0.5 / 6;      // half an inch: standing against a wall is not a problem
const box = (P) => { let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const [x, y] of P) { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); } return [a, b, c, d]; };
// how deep two convex shapes are in each other, 0 when they are apart
export function deep(A, B) { let m = Infinity; for (const P of [A, B]) for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l < 1e-6) continue; const nx = -(q[1] - p[1]) / l, ny = (q[0] - p[0]) / l; let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity; for (const v of A) { const d = v[0] * nx + v[1] * ny; if (d < a0) a0 = d; if (d > a1) a1 = d; } for (const v of B) { const d = v[0] * nx + v[1] * ny; if (d < b0) b0 = d; if (d > b1) b1 = d; } const o = Math.min(a1, b1) - Math.max(a0, b0); if (o <= 0) return 0; if (o < m) m = o; } return m; }
// 7½″ rather than 0′-7½″
export const short = (v) => { const q = Math.max(0.25, Math.round(v * 4) / 4); return q < 12 ? fmtIn(q).replace(/^0′-?(0(?=[¼½¾]))?/, '') : fmtIn(q); };
const FLAT = /rug|tree|lantern|shrub/;
export class Fit {
  constructor(ed) { this.ed = ed; this.swings = []; this.pairs = new Set(); }
  // the solid things on the plan, each as convex parts
  solids(but = null) {
    const e = this.ed, W = e.lined_(); if (this.W !== W) { this.W = W; this.parts = []; for (const { w, P, t } of W) for (let i = 1; i < P.length; i++) { const p = P[i - 1], q = P[i], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l < 1e-6) continue; const nx = (-(q[1] - p[1]) / l) * t, ny = ((q[0] - p[0]) / l) * t, S = [[p[0] + nx, p[1] + ny], [q[0] + nx, q[1] + ny], [q[0] - nx, q[1] - ny], [p[0] - nx, p[1] - ny]]; this.parts.push({ kind: 'wall', id: w.id, S, b: box(S) }); } }
    void but; return this.parts;
  }
  // everything p could run into within reach of it
  around(p, reach = 0) {
    const e = this.ed, C = box(e.corners(p)), R = [C[0] - reach, C[1] - reach, C[2] + reach, C[3] + reach], near = (b) => b[0] < R[2] && b[2] > R[0] && b[1] < R[3] && b[3] > R[1], out = this.solids().filter((o) => near(o.b)); if (FLAT.test(p.asset)) return [];
    for (const q of e.pieces) { if (q.id === p.id || q === e.lift || q.id === e.lift?.id || FLAT.test(q.asset)) continue; const S = e.corners(q), b = box(S); if (near(b)) out.push({ kind: 'piece', id: q.id, S, b, asset: q.asset }); } for (const d of this.swings) { const b = (d.b ||= box(d.P)); if (near(b)) out.push({ kind: 'door', id: d.id, S: d.P, b }); } return out;
  }
  // chairs stand under tables and lamps on nightstands: what the engine did not object to is meant
  meant(p) { const S = this.ed.corners(p), E = this.ed.eng?.[p.id], out = new Set(); if (E && !p.young) for (const o of this.around(p)) if (o.kind === 'piece' && deep(S, o.S) > SLACK && !this.pairs.has(p.id) && !this.pairs.has(o.id)) out.add(o.id); return out; }
  worst(p, N = this.around(p), but = null) { const S = this.ed.corners(p); let w = null; for (const o of N) { if (but?.has(o.id)) continue; const d = deep(S, o.S); if (d > SLACK && (!w || d > w.d)) w = { d, o }; } return w; }
  // what is wrong with it: what it runs into, and how deep
  look(p) {
    const w = this.worst(p, undefined, this.meant(p)); if (!w) return null; const kind = w.o.kind, what = pieceOf(w.o.asset || '')?.name.toLowerCase() || 'other piece';
    return { id: p.id, piece: true, kind, hit: w.o, need: w.d * 6, name: pieceOf(p.asset).name, text: kind === 'door' ? `${short(w.d * 6)} into the way of a door` : `${short(w.d * 6)} into the ${kind === 'wall' ? 'wall' : what}` };
  }
  // the shortest move, up to 2 ft, that leaves it clear of everything: straight, or a little of both ways. Worked out for one piece, when it is picked
  way(p) {
    const but = this.meant(p), N = this.around(p, 4.2), c = Math.cos(p.ang), s = Math.sin(p.ang), at = (u, v) => ({ x: p.x + (u * c - v * s) / 6, y: p.y + (u * s + v * c) / 6 }), free = (u, v) => !this.worst({ ...p, ...at(u, v) }, N, but);
    if (!this.steps) { this.steps = []; for (let u = -24; u <= 24; u++) for (let v = -24; v <= 24; v++) if (u || v) this.steps.push([u, v, Math.hypot(u, v) * (u && v ? 1.12 : 1)]); this.steps.sort((a, b) => a[2] - b[2]); }
    for (const [u, v] of this.steps) if (free(u, v)) { let k = 1; for (let q = 0.75; q > 0 && Math.hypot(u, v) * (1 - q) < 1.01; q -= 0.25) { const f = 1 - (1 - q) / Math.max(1, Math.hypot(u, v)); if (f > 0 && free(u * f, v * f)) k = f; else break; } const q = at(u * k, v * k), m = Math.hypot(u, v) * k; return { ...q, m, a: Math.atan2(q.y - p.y, q.x - p.x) }; } return null;
  }
  // the whole floor: what the engine objected to, measured. What stands clear after all is let go
  all(found) {
    const e = this.ed, ids = new Map(); for (const c of found) if (c.furn && ['overlap', 'doorSwing'].includes(c.rule)) ids.set(c.furn, c); this.pairs = new Set(found.filter((c) => c.rule === 'overlap' && / overlaps /.test(c.msg)).map((c) => c.furn)); const L = []; let clear = 0, missed = 0; for (const p of e.pieces) { const q = this.look(p); if (q) { L.push(q); if (!ids.has(p.id)) missed++; } else if (ids.has(p.id)) clear++; }
    for (const c of found) if (!['overlap', 'doorSwing'].includes(c.rule)) L.push({ id: c.key, note: true, piece: !!c.furn, furn: c.furn, kind: 'note', need: 0, at: [c.at.x, c.at.y], name: c.msg.split(':')[0], text: c.msg.includes(':') ? c.msg.slice(c.msg.indexOf(':') + 1).trim() : c.msg }); return { list: L.sort((a, b) => (b.note ? -1 : b.need) - (a.note ? -1 : a.need)), clear, missed, asked: ids.size };
  }
}
