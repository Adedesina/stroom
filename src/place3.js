// place3.js: putting a piece down in 3D, and moving it there (2026-12-25). In a slanted view a thing in the air looks like a thing on the ground further off. So the pointer never says where in
// space: it says which surface it is on, a floor, a table, a shelf or a wall, and the piece goes there. Its outline is drawn on that surface, and a line goes down to the floor when it hangs.
import { goodOf, goodSolids } from './goods.js';
import { under } from './sits.js';
import { fmtIn } from './units.js';
const inside = ([x, y], r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [a, b] = r[i], [e, f] = r[j]; if (b > y !== f > y && x < ((e - a) * (y - b)) / (f - b) + a) c = !c; } return c; };
const along = (o, d, t) => [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t], flat = ({ o, d }, z) => { const t = Math.abs(d[2]) < 1e-4 ? -1 : (z - o[2]) / d[2]; return t > 0 ? { t, p: along(o, d, t) } : null; };
const reach = (R, h) => (h ? Math.hypot(h.point[0] - R.o[0], h.point[1] - R.o[1], h.point[2] - R.o[2]) : Infinity);
// where a piece that sits so would go: { at: [x, y] in cells, lv, z }, or null. clear: the height of the ceiling; h: of the piece; not: the ids that move, which carry nothing now
export function aim3(v3d, tops, sits, x, y, { clear = 96, h = 0, not = new Set() } = {}) {
  const R = v3d.ray(x, y), hit = v3d.pick(x, y), far = reach(R, hit), cell = (p) => [p[0] / 6, p[1] / 6];
  if (sits === 'ceiling') { const q = flat(R, Math.max(0, clear - h)); return q && { at: cell(q.p) }; }
  if (sits === 'wall' && hit?.kind === 'wall' && Math.abs(hit.normal[2]) < 0.3) { const n = hit.normal; return { at: cell([hit.point[0] + n[0] * 2, hit.point[1] + n[1] * 2]), z: Math.max(0, Math.min(Math.max(0, clear - h), Math.round(hit.point[2] - h / 2))) }; }
  if (sits === 'top' || sits === 'any') { let best = null; const T = tops.filter((t) => !not.has(t.id)); for (const t of T) { const q = flat(R, t.z); if (q && q.t < far + 1 && inside(q.p, t.ring) && (!best || q.t < best.t)) best = { ...q, top: t }; } if (best) { const L = under(T, best.p), i = L.indexOf(best.top); return { at: cell(best.p), lv: i > 0 ? i : null }; } }
  const q = flat(R, 0), p = hit && hit.kind !== 'ground' && far < (q?.t ?? Infinity) ? hit.point : q?.p; return p ? { at: cell(p), lv: sits === 'any' ? 'floor' : null } : null;
}
// the piece under the pointer and where it is touched, { p, at }, or null. What stands in front of it hides it
export function pieceAt3(v3d, furn, x, y) {
  const R = v3d.ray(x, y), far = reach(R, v3d.pick(x, y)); let best = null; for (const p of furn) { if (p.f.hide || p.f.plant) continue; const D = p.draw, z = p.z || 0, lo = [D.x * 6, D.y * 6, z], hi = [(D.x + D.w) * 6, (D.y + D.h) * 6, z + Math.max(1, p.def.h)]; let a = 0, b = Infinity;
    for (let k = 0; k < 3; k++) { if (Math.abs(R.d[k]) < 1e-9) { if (R.o[k] < lo[k] || R.o[k] > hi[k]) a = Infinity; continue; } const s = (lo[k] - R.o[k]) / R.d[k], t = (hi[k] - R.o[k]) / R.d[k]; a = Math.max(a, Math.min(s, t)); b = Math.min(b, Math.max(s, t)); }
    if (a > b || a > far + 2 || (best && a >= best.t)) continue; const t = goodOf(p.f.sym) ? through(p, R) : a; if (t < far + 2 && (!best || t < best.t)) best = { t, p }; } return best && { p: best.p, at: along(R.o, R.d, best.t) };
}
// where the place one took hold of is now, at the height it was taken
export const slide3 = (v3d, z, x, y) => flat(v3d.ray(x, y), z)?.p || null;
function through(p, { o, d }) { let best = Infinity; for (const { mesh: { v, t } } of goodSolids(p)) for (const [i, j, k] of t) { const a = v[i], e = [0, 1, 2].map((q) => v[j][q] - a[q]), f = [0, 1, 2].map((q) => v[k][q] - a[q]), h = [d[1] * f[2] - d[2] * f[1], d[2] * f[0] - d[0] * f[2], d[0] * f[1] - d[1] * f[0]], n = e[0] * h[0] + e[1] * h[1] + e[2] * h[2]; if (Math.abs(n) < 1e-9) continue; const s = [0, 1, 2].map((q) => o[q] - a[q]), u = (s[0] * h[0] + s[1] * h[1] + s[2] * h[2]) / n; if (u < 0 || u > 1) continue; const c = [s[1] * e[2] - s[2] * e[1], s[2] * e[0] - s[0] * e[2], s[0] * e[1] - s[1] * e[0]], w = (d[0] * c[0] + d[1] * c[1] + d[2] * c[2]) / n; if (w < 0 || u + w > 1) continue; const l = (f[0] * c[0] + f[1] * c[1] + f[2] * c[2]) / n; if (l > 0 && l < best) best = l; } return best; }
// its outline on what it stands on, and a line to the floor under what hangs
export function mark3(v3d, p) {
  if (!p) { v3d.draft(null); return; } const D = p.draw, x0 = D.x * 6, y0 = D.y * 6, x1 = x0 + D.w * 6, y1 = y0 + D.h * 6, z = (p.z || 0) + 0.4, ring = (k) => [[x0, y0, k], [x1, y0, k], [x1, y1, k], [x0, y1, k]], c = [(x0 + x1) / 2, (y0 + y1) / 2], hangs = !p.host && z > 1;
  v3d.draft(ring(z), { closed: true, dots: [], more: hangs ? [{ L: ring(0.4), closed: true }, { L: [[...c, 0.4], [...c, z]], dots: [] }] : [] });
}
export const standsSay = (p) => (p.host ? `on ${p.on === 'the cabinet' ? p.on : `the ${p.on.toLowerCase()}`}, ${fmtIn(Math.round(p.z * 4) / 4)} up` : p.sits === 'wall' ? `on the wall, ${fmtIn(Math.round(p.z))} up` : p.sits === 'ceiling' ? `from the ceiling, ${fmtIn(Math.round(p.z))} clear below` : 'on the floor');
