// framing.js: the solids of columns and beams (docs/geometry/STRUCTURE.md). Each is its real section run along its real line; nothing here stands in for anything. 3D, the section, the square-on
// views, the plan and IFC all ask here. Inches, in the level's space, as the meshes of carve.js.
import { frameOf, hasFrame, holds, clearOf, spot } from './structure.js';
import { outlineOf, widthOf, depthOf, isWood } from './sections.js';
import { raised } from './built.js';
import { solidOf, boxOf } from './solids.js';
import { mapped } from './form.js';
import { minus, READY } from './csg.js';
import { CELL_IN, wallT, intersect, difference } from './walls.js';

const cells = (R) => R.map((r) => r.map(([x, y]) => [x / CELL_IN, y / CELL_IN]));
// a ring [across, up] run from x0 to x1 along a line (inches). One mesh, its pieces side by side
export function run(rings, l, x0, x1, top) { if (l.arc) return sweep(rings, l, x0, x1, top); const o = [l.A[0] * CELL_IN, l.A[1] * CELL_IN]; return gather(raised(cells(rings), x0, x1).filter((m) => !m.say).map((m) => mapped(m, ([a, z, x]) => [o[0] + l.t[0] * x + l.n[0] * a, o[1] + l.t[1] * x + l.n[1] * a, top + z]))); }
// The same along a curve, or sagging: cut in short pieces that share their ends, each its real section. down(x): inches down
function sweep(rings, l, x0, x1, top, n = Math.max(3, Math.ceil((Math.abs(l.k) * (x1 - x0) * 57.3) / 3)), down = null) {
  const C = cells(rings), v = [], t = [], ix = new Map(), X = Array.from({ length: n + 1 }, (_, i) => x0 + ((x1 - x0) * i) / n), M = X.map((x) => spot(l, x)); for (let i = 0; i < n; i++) { const m = gather(raised(C, X[i], X[i + 1]).filter((q) => !q.say)), e = m.v.map((p) => (Math.abs(p[2] - X[i]) < 1e-6 ? i : i + 1)), to = m.v.map(([a, z], j) => { const key = `${a.toFixed(4)},${z.toFixed(4)},${e[j]}`; if (!ix.has(key)) { const q = M[e[j]]; ix.set(key, v.length); v.push([q.p[0] * CELL_IN + q.n[0] * a, q.p[1] * CELL_IN + q.n[1] * a, top + z - (down ? down(X[e[j]]) : 0)]); } return ix.get(key); }); for (const T of m.t) { const E = e[T[0]]; if (T.every((k) => e[k] === E) && E > 0 && E < n) continue; const q = T.map((k) => to[k]); q.s = T.s; t.push(q); } } return { v, t };
}
function gather(L) { const v = [], t = []; let k = 0; for (const m of L) { const at = v.length; v.push(...m.v); for (const T of m.t) { const q = T.map((i) => i + at); q.s = k + (T.s ?? 0); t.push(q); } k += 1000; } return { v, t }; }
const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], CCW = (r) => (r.reduce((a, p, i) => { const q = r[(i + 1) % r.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0) < 0 ? [...r].reverse() : r);
// what is put round a core: its rings, or null. mid: rings counted from the middle (a column) and not from the top
export function outRings(el, mid = false) { const O = el.out; if (!O) return null; const w = widthOf(el.sec) / 2, d = depthOf(el.sec), y = mid ? d / 2 : 0, core = el.sec.round ? outlineOf(el.sec)[0].map(([x, z]) => [x, z + y]) : rect(-w, y - d, w, y), out = O.k === 'wrap' ? (el.sec.round ? core.map(([x, z]) => [x * (1 + O.t / w), z * (1 + O.t / w)]) : rect(-w - O.t, y - d - O.t, w + O.t, mid ? y + O.t : y)) : O.pts; return [CCW(out), CCW(core).slice().reverse()]; }
const lookOf = (sec) => (sec.mat === 'steel' ? 'steel' : sec.mat === 'concrete' ? 'concrete' : 'wood');
// ---------- the level ----------
// { bodies: [{ id, key, as: 'column' | 'beam', part: 'core' | 'out', mat, look, mesh, el }], pockets: [{ id, mesh, only: [wall id] }] }
const seen = new Map(), made = new Map(), NONE = { bodies: [], pockets: [], ends: [] }, once = (k, make) => { let m = made.get(k); if (!m) { m = make(); if (made.size > 3000) for (const q of [...made.keys()].slice(0, 1000)) made.delete(q); made.set(k, m); } return m; };
export function framingOf(state) {
  if (!hasFrame(state)) return NONE; const f = frameOf(state), roofs = Object.values(state.shapes || {}).filter((sh) => (sh.slope || sh.as === 'roof') && !sh.cut), had = seen.get(f); if (had && had.roofs.length === roofs.length && had.roofs.every((x, i) => x === roofs[i])) return had.r; const bodies = [], pockets = [], ends = [];
  const R = roofs.map((sh) => solidOf(sh)).filter((m) => !m.say && m.t?.length && !m.rough), put = (el, as, part, key, make) => { const k = JSON.stringify([key, el.sec, el.out && part === 'out' ? el.out : 0]), mesh = once(k, make); if (mesh.t.length) bodies.push({ id: el.id, key: `${el.id}:${key[0]}:${part}`, as, part, mat: part === 'out' ? el.out.mat || 'wood' : lookOf(el.sec), look: 'shape', mesh, el, ...(el.hide ? { hide: true } : {}) }); };
  // the part of a column that carries on up to a higher beam (structure.js, share): its section where that beam lies on it, less the deeper beams beside it
  const more = (c, rings) => gather(c.steps.flatMap(({ l, x0, x1, z0, z1, off }) => { const R = (g, a, b, w) => { const o = g === l ? c.at : g.A, P = (x, y) => [o[0] + (g.t[0] * x + g.n[0] * y) / CELL_IN, o[1] + (g.t[1] * x + g.n[1] * y) / CELL_IN]; return [P(a, -w), P(b, -w), P(b, w), P(a, w)]; }; let q = intersect(rings, [R(l, Math.max(-200, x0), Math.min(200, x1), 200)]); if (off.length) q = difference(q, off.map((g) => R(g, g.x0, g.x1, g.w / 2))); return q.length && z1 - z0 > 0.05 ? raised(q, z0, z1).filter((m) => !m.say) : []; }));
  for (const c of f.cols) {
    const el = c.el, g = ((el.turn || 0) * Math.PI) / 180, d = depthOf(el.sec), l = { A: el.at, t: [0, 0], n: [Math.cos(g), Math.sin(g)] }, m = [-Math.sin(g), Math.cos(g)], reach = Math.hypot(widthOf(el.sec), d) / 2 + (el.out?.t || 0), over = c.auto && !c.under ? R.filter((q) => { const b = boxOf(q); return b.lo[0] < c.at[0] * CELL_IN + reach && b.hi[0] > c.at[0] * CELL_IN - reach && b.lo[1] < c.at[1] * CELL_IN + reach && b.hi[1] > c.at[1] * CELL_IN - reach; }) : [];
    const up = (rings, z1) => gather(raised(cells(rings), c.foot, z1).filter((q) => !q.say).map((q) => mapped(q, ([a, b, z]) => [el.at[0] * CELL_IN + l.n[0] * a + m[0] * b, el.at[1] * CELL_IN + l.n[1] * a + m[1] * b, z]))), fitted = (rings) => {      // under a roof it goes up to the slope and is cut to it
      if (!over.length || !READY) return up(rings, c.top); const hi = Math.max(...over.map((q) => boxOf(q).hi[2])); if (hi <= c.top) return up(rings, c.top);  const x = c.at[0] * CELL_IN, y = c.at[1] * CELL_IN, z = Math.min(...over.map((q) => under(q, x, y))); if (!Number.isFinite(z)) return up(rings, c.top); const m0 = up(rings, z + reach * 3), cut = minus(m0, over); if (cut.say) return up(rings, z); return lowest(cut);
    };
    const core = outlineOf(el.sec).map((r) => r.map(([x, z]) => [x, z + d / 2])), key = [0, 'col', el.at, el.turn || 0, c.foot, c.top, over.map((q) => boxOf(q)), c.steps.map((q) => [q.l.id, q.l.i, q.l.t, q.x0, q.x1, q.z0, q.z1, q.off.map((g) => [g.A, g.t, g.x0, g.x1, g.w])])], whole = (rings) => { const a = fitted(rings); if (!c.steps.length) return a; const b = more(c, rings.map((r) => r.map(([p, q]) => [el.at[0] + (l.n[0] * p + m[0] * q) / CELL_IN, el.at[1] + (l.n[1] * p + m[1] * q) / CELL_IN]))); return b.t.length ? gather([a, b]) : a; }; put(el, 'column', 'core', key, () => whole(core)); const o = outRings(el, true); if (o) put(el, 'column', 'out', key, () => whole(o)); const b = made.get(JSON.stringify([key, el.sec, 0])); if (over.length && b?.v.length) { c.top = Math.max(...b.v.map((p) => p[2])); c.roof = true; }
  }
  for (const l of f.lines) {
    if (l.bent) continue; const el = l.el, key = [l.i, 'beam', l.A, l.B, l.x0, l.x1, l.top, ...(l.arc ? [l.k] : [])]; put(el, 'beam', 'core', key, () => run(outlineOf(el.sec), l, l.x0, l.x1, l.top)); const o = outRings(el); if (o) put(el, 'beam', 'out', key, () => run(o, l, l.x0, l.x1, l.top));
    const walls = el.role === 'lintel' ? [l.host.w.id] : [...new Set([...l.props.map((p) => (p.k === 'wall' ? p.id : p.wall)), ...(l.through || [])].filter(Boolean))]; for (const w of walls) { const W = f.walls.find((q) => q.w.id === w); if (W && l.bot < W.top) pockets.push({ id: el.id, frame: true, inside: el.role === 'lintel' && l.w < wallT(W.w) * CELL_IN - 0.1, only: [w], mesh: once(JSON.stringify(['pocket', key, el.sec, el.out]), () => run([o ? o[0] : rect(-l.w / 2, l.bot - l.top, l.w / 2, 0)], l, l.x0, l.x1, l.top)) }); }
    // the ends that stop an inch short of the far side of a wall: nobody sees them, and their lines would show through as specks
    if (el.role !== 'lintel') for (const e of [0, 1]) { const x = e ? l.x1 : l.x0, p = l.props.find((q) => (q.k === 'wall' || q.k === 'lintel') && Math.abs(q.x - x) < q.half + 0.1); if (p) { const at = (deep) => once(JSON.stringify(['end', deep, e, key, el.sec, el.out]), () => { const R = o ? o[0] : rect(-l.w / 2, l.bot - l.top, l.w / 2, 0), xs = R.map((q) => q[0]), ys = R.map((q) => q[1]); const a = Math.min(...xs) - 0.1, b = Math.min(...ys) - 3, c = Math.max(...xs) + 0.1, d = Math.max(...ys); return deep ? run([rect(a, b, c, d - 0.1)], l, x - (e ? 2.5 : 0.3), x + (e ? 0.3 : 2.5), l.top) : run([rect(a, b, c, d + 0.1)], l, x - 0.3, x + 0.3, l.top); }); ends.push({ id: el.id, mesh: at(0), deep: at(1) }); } }
  }
  const r = { bodies, pockets, ends }; if (seen.size > 40) seen.delete(seen.keys().next().value); seen.set(f, { r, roofs }); return r;
}
// how high the underside of a solid is over a point of the plan (inches)
function under(m, x, y) { let z = Infinity; for (const [i, j, k] of m.t) { const a = m.v[i], b = m.v[j], c = m.v[k], d = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); if (Math.abs(d) < 1e-9) continue; const u = ((x - a[0]) * (c[1] - a[1]) - (y - a[1]) * (c[0] - a[0])) / d, v = ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / d; if (u >= -1e-9 && v >= -1e-9 && u + v <= 1 + 1e-9) z = Math.min(z, a[2] + (b[2] - a[2]) * u + (c[2] - a[2]) * v); } return z; }
// of a solid in pieces, the one that stands lowest
function lowest(m) { const p = m.v.map((_, i) => i), f = (i) => { while (p[i] !== i) i = p[i] = p[p[i]]; return i; }; for (const [a, b, c] of m.t) { p[f(a)] = f(b); p[f(b)] = f(c); } const low = new Map(); m.v.forEach((q, i) => low.set(f(i), Math.min(low.get(f(i)) ?? Infinity, q[2]))); const best = Math.min(...low.values()), t = m.t.filter((T) => low.get(f(T[0])) <= best + 0.01), ix = new Map(), v = []; return { t: t.map((T) => { const q = T.map((i) => { if (!ix.has(i)) { ix.set(i, v.length); v.push(m.v[i]); } return ix.get(i); }); q.s = T.s; return q; }), v }; }
export const framed = (state) => framingOf(state).bodies.filter((b) => !b.hide);
export { holds, clearOf, isWood };
// ---------- for the plan ----------
// what an element covers: rings in cells. of a row: one for each
export function footOfMember(state, id) {
  const f = frameOf(state), c = f.col(id); if (c) { const el = c.el, g = ((el.turn || 0) * Math.PI) / 180, d = depthOf(el.sec), n = [Math.cos(g), Math.sin(g)], o = outRings(el, true), R = o ? [o[0]] : el.sec.round ? outlineOf(el.sec).map((r) => r.map(([x, z]) => [x, z + d / 2])) : [rect(-widthOf(el.sec) / 2, -d / 2, widthOf(el.sec) / 2, d / 2)]; return R.map((r) => r.map(([a, b]) => [el.at[0] + (n[0] * a - n[1] * b) / CELL_IN, el.at[1] + (n[1] * a + n[0] * b) / CELL_IN])); }
  return f.of(id).map((l) => { const o = outRings(l.el), xs = (o ? o[0] : [[-l.w / 2, 0], [l.w / 2, 0]]).map((p) => p[0]), P = (x, y) => { const q = spot(l, x); return [q.p[0] + (q.n[0] * y) / CELL_IN, q.p[1] + (q.n[1] * y) / CELL_IN]; }, [a, b] = [Math.min(...xs), Math.max(...xs)]; if (l.arc) { const X = Array.from({ length: 25 }, (_, i) => l.x0 + ((l.x1 - l.x0) * i) / 24); return [...X.map((x) => P(x, a)), ...X.reverse().map((x) => P(x, b))]; } return [P(l.x0, a), P(l.x1, a), P(l.x1, b), P(l.x0, b)]; });
}
// ---------- Play: the same beams, sagging as they would, so many times larger than life ----------
// how: (line) -> null or { y(x inches from A): inches down, at?: where it has given way }. A drawing of its own, nothing of it is kept in the plan
export function sagged(state, how) {
  return framingOf(state).bodies.filter((b) => !b.hide).map((b) => { if (b.as !== 'beam') return b; const l = frameOf(state).of(b.id).find((q) => String(q.i) === b.key.split(':')[1]), h = l && how(l); if (!h) return b; const R = b.part === 'out' ? outRings(b.el) : outlineOf(b.el.sec), n = Math.max(8, Math.min(48, Math.round((l.x1 - l.x0) / 6))); return { ...b, mesh: sweep(R, l, l.x0, l.x1, l.top, n, h.y) }; });
}
