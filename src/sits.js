// sits.js: what a piece stands on (2026-12-25). Its height is not kept in the drawing, it is worked out from what is under it: so nothing can hang in the air by mistake. What stands on a
// table goes up when the table is made higher, and comes down to the floor when the table is taken away.
//   sits (goods.js): 'floor' | 'top' only on something | 'any' on something or on the floor | 'wall' hung, its lower edge at z | 'ceiling' its top at the ceiling
//   f.lv, on 'top' and 'any': left out, the highest there; 0, 1...: that shelf from above; 'floor'
//   f.z, on 'wall': its lower edge over the floor, inches
import { place } from './catalog.js';
import { centerline, shellWalls, wallT } from './walls.js';
import { goodOf, builtGood, sitsOf, toPlan } from './goods.js';
const TOPS = new Set(['table', 'meeting', 'coffee', 'side', 'desk', 'deskL', 'deskPair', 'drafting', 'reception', 'nightstand', 'dresser', 'bookcase', 'island', 'counter', 'vanity', 'bench']), BASE = new Set(['desk', 'dining4', 'kitchen_run', 'vanity']);
const inside = ([x, y], r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [a, b] = r[i], [e, f] = r[j]; if (b > y !== f > y && x < ((e - a) * (y - b)) / (f - b) + a) c = !c; } return c; };
const middle = (p) => [(p.draw.x + p.draw.w / 2) * 6, (p.draw.y + p.draw.h / 2) * 6];
// where things may stand on a placed piece: [{ id, name, ring in inches in the plan, z }]
export function topsOf(p) {
  if (p.f.hide) return []; const z = p.z || 0, name = p.def.name; if (goodOf(p.f.sym)) { const to = toPlan(p); return builtGood(p.f.sym, p.win, p.din, p.def.h).tops.map((t) => ({ id: p.f.id, name, ring: t.ring.map((q) => to([...q, 0]).slice(0, 2)), z: z + t.z })); }
  if (!(TOPS.has(p.art?.[0]) || (!p.art && BASE.has(p.f.type)))) return []; const R = p.draw; return [{ id: p.f.id, name, ring: [[R.x, R.y], [R.x + R.w, R.y], [R.x + R.w, R.y + R.h], [R.x, R.y + R.h]].map((q) => q.map((v) => v * 6)), z: z + p.def.h }];
}
const caseTops = (c) => (c.c.hide || c.Q.say ? [] : c.Q.built.map((r) => ({ id: c.id, name: 'the cabinet', ring: r.map((q) => q.map((v) => v * 6)), z: (c.c.z || 0) + (c.c.h || 0) }))).filter((t) => t.z < 66);
// all that is under a point, from above to below
export const under = (tops, at, not = null) => tops.filter((t) => t.id !== not && inside(at, t.ring)).sort((a, b) => b.z - a.z);
// gives every piece its height, p.z, and p.host, the id of what it stands on. Large ones first, so that a tray on a table can carry a cup. Returns all the tops
export function seat(p, T, clear = 96) {
  const s = (p.sits = sitsOf(p.f.sym)); p.z = 0; p.host = null; p.on = null; if (s === 'wall') p.z = p.f.z ?? goodOf(p.f.sym).z ?? 48; if (s === 'ceiling') p.z = Math.max(0, (typeof clear === 'function' ? clear(p) : clear) - p.def.h);      // clear: how high the ceiling is, or what says so for this piece (lighting/ceiling.js)
  if ((s === 'top' || s === 'any') && p.f.lv !== 'floor') { const L = under(T, middle(p), p.f.id), t = L[Math.min(p.f.lv || 0, L.length - 1)]; if (t) { p.z = t.z; p.host = t.id; p.on = t.name; } } return p;
}
export function seatAll(furn, cases = [], clear = 96) {
  const T = cases.flatMap(caseTops), late = []; for (const p of furn) { const s = sitsOf(p.f.sym); if (s === 'top' || s === 'any') { late.push(p); continue; } seat(p, T, clear); T.push(...topsOf(p)); }
  for (const p of late.sort((a, b) => b.win * b.din - a.win * a.din)) { seat(p, T, clear); T.push(...topsOf(p)); } return T;
}
// A piece put on something stays whole on it: moved in from the edge if it hangs over and there is room. x, y, w, h in cells
export function keptOn(ring, x, y, w, h) {
  const c = ring.reduce((a, q) => [a[0] + q[0] / ring.length, a[1] + q[1] / ring.length], [0, 0]), mid = [(x + w / 2) * 6, (y + h / 2) * 6], ok = (m) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].every(([a, b]) => inside([m[0] + a * w * 2.99, m[1] + b * h * 2.99], ring));
  for (const [kx, ky] of [[1, 0], [0, 1], [1, 1]]) for (let t = 0; t <= 1.0001; t += 0.04) { const m = [mid[0] + (c[0] - mid[0]) * t * kx, mid[1] + (c[1] - mid[1]) * t * ky]; if (ok(m)) return { x: m[0] / 6 - w / 2, y: m[1] / 6 - h / 2 }; } return { x, y };
}
// A piece that hangs on a wall goes to the wall nearest the pointer, its back flat on the face on the side the pointer is. at: cells; win, din: inches. null when no wall is near
export function hangAt(s, at, win, din, far = 8) {
  let best = null; for (const w of [...(s.shell.open ? [] : shellWalls(s.shell)), ...Object.values(s.walls)]) { if (w.hide) continue; const P = centerline(w); for (let i = 0; i + 1 < P.length; i++) { const [a, b] = [P[i], P[i + 1]], d = [b[0] - a[0], b[1] - a[1]], L = Math.hypot(...d); if (L < 0.5 || (Math.abs(d[0]) > 1e-3 && Math.abs(d[1]) > 1e-3)) continue;
    const t = ((at[0] - a[0]) * d[0] + (at[1] - a[1]) * d[1]) / L, half = Math.min(win / 12, L / 2), k = Math.max(half, Math.min(L - half, t)), q = [a[0] + (d[0] / L) * k, a[1] + (d[1] / L) * k], off = Math.hypot(at[0] - a[0] - (d[0] / L) * Math.max(0, Math.min(L, t)), at[1] - a[1] - (d[1] / L) * Math.max(0, Math.min(L, t))); if (off - wallT(w) / 2 > far || (best && off >= best.off)) continue;
    const up = Math.abs(d[1]) < 1e-3, side = (up ? at[1] - a[1] : at[0] - a[0]) >= 0 ? 1 : -1, o = side * (wallT(w) / 2 + din / 12), c = up ? [q[0], q[1] + o] : [q[0] + o, q[1]], rot = up ? (side > 0 ? 0 : 2) : side > 0 ? 3 : 1, W = (up ? win : din) / 6, H = (up ? din : win) / 6; best = { off, rot, wall: w.id, x: c[0] - W / 2, y: c[1] - H / 2 }; } } return best;
}
// what goes along when a piece is moved: what stands on it, and on that
export function ridersOf(furn, id) { const out = [], seen = new Set([id]); for (let i = 0; i < 4; i++) for (const p of furn) if (p.host && seen.has(p.host) && !seen.has(p.f.id)) { seen.add(p.f.id); out.push(p); } return out; }
// a chair pushed in under a table is not in its way: up to two thirds of its depth
const TABLE = new Set(['Tables', 'Office', 'Outdoor', 'Shop and restaurant']), seatIn = (p, q) => { const g = goodOf(p.f.sym), t = goodOf(q.f.sym); if (!g || g.kind !== 'Seating' || p.win > 28 || q.def.h < 26 || q.def.h > 44 || !(t ? TABLE.has(t.kind) || t.base === 'desk' : q.f.type === 'desk' || q.f.type === 'dining4' || ['table', 'desk', 'deskL', 'meeting', 'island'].includes(q.art?.[0]))) return false; const a = p.draw, b = q.draw; return Math.min(Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)) * 6 <= p.din * 0.67; };
// do two pieces share some height? What stands on a thing does not
export const sameHeight = (p, q) => !seatIn(p, q) && !seatIn(q, p) && p.host !== q.f.id && q.host !== p.f.id && Math.min((p.z || 0) + p.def.h, (q.z || 0) + q.def.h) - Math.max(p.z || 0, q.z || 0) > 0.25;

// an edit that moves or turns something takes along what stands on it. had: the pieces before it; s: the plan after it. Gives the steps to add
export function riding(had, s) {
  const out = [], by = new Map(had.map((p) => [p.f.id, p])), base = (p) => { for (let i = 0, h = p; i < 4; i++) { h = by.get(h.host); if (!h) return null; const n = s.furn[h.f.id]; if (!n) return null; if (n.x !== h.f.x || n.y !== h.f.y || n.rot !== h.f.rot) return [h, n]; } return null; };
  for (const p of had) { const f = p.f, n = s.furn[f.id]; if (!p.host || !n || n.x !== f.x || n.y !== f.y || n.rot !== f.rot) continue; const b = base(p); if (!b) continue;
    const [h, m] = b, q = place(m), turn = (((m.rot - h.f.rot) % 4) + 4) % 4, c = (r) => [r.x + r.w / 2, r.y + r.h / 2], C = c(h.draw), N = c(q.draw), me = c(p.draw); let v = [me[0] - C[0], me[1] - C[1]]; for (let i = 0; i < turn; i++) v = [-v[1], v[0]];
    const rot = (f.rot + turn) % 4, z = place({ ...f, rot }).draw; out.push({ t: 'moveFurn', id: f.id, type: f.type, x: +(N[0] + v[0] - z.w / 2).toFixed(6), y: +(N[1] + v[1] - z.h / 2).toFixed(6), rot }); } return out;
}
