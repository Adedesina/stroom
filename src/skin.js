// skin.js: the edge of a floor, seen from outside (2026-12-26). Where a floor or a roof ends at the outer face of a wall, that wall is what one sees: the edge is drawn as part of the wall,
// in its paint, with no line above or below it. A floor that goes on past the wall (a balcony, an eave) keeps an edge of its own; where it runs on in one line with the wall it wears the wall's paint too. Only a way of drawing: the slab, its size and the IFC
// file are what they were. Behind a wall of glass it is the dark band between two storeys of it, in the paint of its frames. A wall that really runs past the floor is another matter: walls.js, pastBy.
import { frame } from './openings.js';
import { glazed, frameLook } from './finish.js';
import { builtTo, ringArea, difference, area } from './walls.js';

const NEAR = 0.06;      // cells: a third of an inch, for the flat pieces a curve is made of
const own = new WeakMap(); let made = 0; export const uid = (o) => { if (!o) return 0; let n = own.get(o); if (!n) own.set(o, (n = ++made)); return n; };
const framed = new WeakMap(), walls = (geo) => { let L = framed.get(geo); if (!L) framed.set(geo, (L = [...geo.walls.values()].filter((g) => g.w && !g.w.stands && (!g.w.kind || glazed(g.w))).map((g) => ({ g, F: frame(g.w), t: g.t, look: glazed(g.w) ? frameLook(g.w) : g.w.look || null })))); return L; };
const tall = (geo, clear) => walls(geo).filter(({ g }) => builtTo(g, clear) > clear - 0.1);
// the wall of L that a stretch from a to b is the face of, or null. First the wall whose end it is, where one runs through a corner to the outside; then one that really stands along it; then, no further past
// its end than a corner is deep, one that runs the same way. A wall is not the face of what lies in line with it but beyond it: that wore the paint of a wall 40 ft away (9832, 29 Dec 2026)
function faceOf(L, a, b) {
  const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], deep = Math.max(0, ...L.map((w) => w.t)); let end = null, past = null;
  for (const w of L) { if (l > w.t + NEAR || w.F.arc || w.F.spline) continue; for (const k of [0, 1]) { const E = w.g.ends?.[k]; if (E?.mode !== 'butt' || !E.runs) continue; const s = w.F.along(m), x = k ? s - w.F.L : -s; if (x > NEAR && x < deep + NEAR && w.F.off(m) < w.t / 2 && Math.abs(u[0] * w.F.at(0).t[0] + u[1] * w.F.at(0).t[1]) < 0.3) return w; } }
  for (const w of L) {
    const { F, t } = w, off = F.off(m); if (off > t * 0.75 + NEAR) continue; const s = F.along(m), d = F.at(s).t, bent = F.arc || F.spline; if (off < t / 2 - NEAR) { if (off < NEAR && l < t + NEAR && (s < 0.01 || s > F.L - 0.01) && s > -t && s < F.L + t && Math.abs(u[0] * d[0] + u[1] * d[1]) < 0.1) return w; continue; }
    if (!bent && (s < -deep / 2 - NEAR || s > F.L + deep / 2 + NEAR)) continue; const same = Math.abs(u[0] * d[0] + u[1] * d[1]) > 0.99;
    if (same && Math.abs(off - t / 2) < NEAR) { if (bent || (s > -NEAR && s < F.L + NEAR)) return w; past ||= w; } if (s < 0.01 || s > F.L - 0.01) end = !end || same ? w : end;
  }
  return past || end;
}
// where an edge passes from one wall to the next
function split(L, a, b) {
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / (l || 1), (b[1] - a[1]) / (l || 1)], at = [0, l];
  if (l > 1) for (const { F, t } of L) for (const s of [0, F.L]) { const p = F.at(s).p, x = (p[0] - a[0]) * u[0] + (p[1] - a[1]) * u[1], y = Math.abs((p[0] - a[0]) * u[1] - (p[1] - a[1]) * u[0]); if (x > 0.02 && x < l - 0.02 && y < t) at.push(x); }
  // a wall that runs through a corner shows its whole end there, from the one face to the other
  if (l > 1) for (const { g, F, t } of L) if (!F.arc && !F.spline) for (const k of [0, 1]) if (g.ends?.[k]?.mode === 'butt' && g.ends[k].runs) { const { p, t: d } = F.at(k ? F.L : 0); if (Math.abs(d[0] * u[0] + d[1] * u[1]) > 0.3) continue; for (const f of [-t / 2, t / 2]) { const q = [p[0] - d[1] * f, p[1] + d[0] * f], x = (q[0] - a[0]) * u[0] + (q[1] - a[1]) * u[1], y = Math.abs((q[0] - a[0]) * u[1] - (q[1] - a[1]) * u[0]); if (x > 0.02 && x < l - 0.02 && y < t) at.push(x); } }
  return [...new Set(at.sort((p, q) => p - q))].filter((x, i, X) => !i || x - X[i - 1] > 0.01).map((x) => [a[0] + u[0] * x, a[1] + u[1] * x]);
}
// rings: a slab. low, high: { geo, clear } of the level under it and of the one that stands on it, or null
// [{ a, b, out, look, worn, low, high }]: its edge in stretches. out: 1 or -1, the side that is outside, right of a to b or left. worn: does it wear anything? low, high: is a wall's face flush with it below, above? look: what it wears; two that differ: the one below
export function edgesWorn(rings, low, high) {
  const A = low ? tall(low.geo, low.clear) : [], B = high ? walls(high.geo) : [], all = [...A, ...B], out = [], k = (w) => JSON.stringify(w?.look || 0);
  for (const r of rings) { const turn = Math.sign(ringArea(r)), from = out.length; r.forEach((a, i) => { const P = split(all, a, r[(i + 1) % r.length]); for (let j = 1; j < P.length; j++) { const p = faceOf(A, P[j - 1], P[j]), q = faceOf(B, P[j - 1], P[j]); out.push({ out: turn, a: P[j - 1], b: P[j], look: (p || q)?.look || null, worn: !!(p || q), low: !!p, high: !!q && (!p || k(p) === k(q)) }); } });
    // the little steps an outline makes where a thick wall meets a thin railing, no longer than a wall is thick, are of the wall beside them
    const R = out.slice(from), n = R.length, len = (e) => Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]), deep = Math.max(0, ...all.map((w) => w.t)); for (let i = 0; i < n; i++) { if (R[i].worn || !R[(i + n - 1) % n].worn) continue; let j = i, sum = 0; while (!R[j % n].worn && j < i + n) sum += len(R[j++ % n]); if (sum > deep + NEAR || !R[j % n].worn) continue; const o = [R[(i + n - 1) % n], R[j % n]].find((e) => e.look) || R[j % n]; for (let k = i; k < j; k++) Object.assign(R[k % n], { worn: true, look: o.look, low: o.low, high: o.high }); } }
  // a stretch with no wall over or under it, in one line with one that has: the terrace or the porch beside a wall. It is the same face of the house, so it wears the same, and keeps its own two lines
  const inLine = (a, b) => { const u = [a.b[0] - a.a[0], a.b[1] - a.a[1]], w = [b.b[0] - b.a[0], b.b[1] - b.a[1]], l = Math.hypot(...u) * Math.hypot(...w) || 1, touch = [[a.a, b.b], [a.b, b.a]].some(([p, q]) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.02); return touch && Math.abs(u[0] * w[1] - u[1] * w[0]) / l < 0.002 && u[0] * w[0] + u[1] * w[1] > 0; };
  const own = out.filter((e) => e.worn && (e.low || e.high) && e.look); for (const e of out) if (!e.worn) { const o = own.find((q) => inLine(e, q)); if (o) Object.assign(e, { worn: true, side: true, look: o.look }); }
  return out;
}
// The underside of a floor where it stands out over the storey below: { rings, look }, or null. It wears the paint of the walls that stand out with it, the longest of them when they differ;
// a floor that goes on past its walls, or stands out under glass, keeps its own. E: its edgesWorn, foot: the outline of the storey below
export function soffit(rings, foot, E) {
  const by = new Map(); for (const e of E) if (e.high && !e.low && e.look?.color) { const k = JSON.stringify(e.look), l = Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]); by.set(k, { look: e.look, l: (by.get(k)?.l || 0) + l }); }
  const most = [...by.values()].sort((a, b) => b.l - a.l)[0]; if (!most || !foot?.length) return null;
  const out = difference(rings, foot); return area(out) > 1 ? { rings: out, look: most.look } : null;
}
// does a line of a wall lie along such an edge, all of it, where side ('low' or 'high') is covered?
export function along(E, side, a, b) {
  const on = (p) => E.some((e) => { if (!e[side]) return false; const u = [e.b[0] - e.a[0], e.b[1] - e.a[1]], l2 = u[0] * u[0] + u[1] * u[1] || 1, t = Math.max(0, Math.min(1, ((p[0] - e.a[0]) * u[0] + (p[1] - e.a[1]) * u[1]) / l2)); return Math.hypot(e.a[0] + u[0] * t - p[0], e.a[1] + u[1] * t - p[1]) < NEAR; });
  return on(a) && on(b) && on([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
}
