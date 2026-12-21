// model.js: the street wall of SEDIMENT, and the openings in it. Pure: no drawing, no page.
//
// What is known (docs/plan/opening-editor.md on feat/opening-editor, SED-15, and sediment-tower-corrected.json):
//   bay 4.1 m, pier 0.9 m, crown 7 m, semicircular, two storeys; Level 1 is 177 in and Level 2 138 in, with 19.75 in slabs.
//   Ten piers stand along the street, 26.9 cells (4.1 m) apart: nine bays. Four 23.5 in columns stand right behind that line.
// The wall here is those nine bays, from half a pier to half a pier. Lengths along the wall are in cells (6 in), heights in inches.
import { arrange, most } from '../engine/distribute.js';
import { outline, facets, riseOf, springOf, widthIn, nameOf, radiusOf } from '../engine/profile.js';
export { riseOf, springOf, widthIn, radiusOf };
const CELL = 6, M = 1 / 0.0254, r6 = (v) => Math.round(v * 1e6) / 1e6;
export const WALL = { L: (9 * 4.1 * M) / CELL, H: 177 + 138, slab: [177 - 19.75, 177], columns: [63.66, 117.51, 171.16, 225.01].map((c) => [c - 23.5 / 12, c + 23.5 / 12]), levels: [['Level 1', 0], ['Level 2', 177], ['Level 3', 315]], name: 'Street arcade, SEDIMENT' };
export const benchmark = () => ({ n: 9, width: r6((3.2 * M) / CELL), a: 0, b: 0, ends: 'half', gap: null, sill: 0, head: r6(7 * M), shape: { k: 'arch', rise: r6(1.6 * M) }, fill: 'none', own: {} });
export const MIN_W = 12;      // inches

// ---- shapes ----
// The engine's profile.js has the rectangle and the arch. The lab adds three it does not have yet: a true half ellipse of any rise, a circle,
// and a free head drawn through points. custom nodes: u 0..1 across, v 0..1 from the spring line to the crown.
export const POINTED = [[0, 0], [0.13, 0.52], [0.5, 1], [0.87, 0.52], [1, 0]];
export const KINDS = [
  { k: 'rect', t: 'Rectangle' }, { k: 'semi', t: 'Semicircular arch' }, { k: 'seg', t: 'Segmental arch' }, { k: 'ell', t: 'Elliptical arch' }, { k: 'circle', t: 'Circular opening' }, { k: 'custom', t: 'Custom profile' },
];
export function kindOf(o) { const s = o.shape; if (!s) return 'rect'; if (s.k === 'ellipse') return 'ell'; if (s.k !== 'arch') return s.k; if (riseOf(o) < 0.01) return 'rect'; return Math.abs(riseOf(o) - widthIn(o) / 2) < 0.06 ? 'semi' : riseOf(o) < widthIn(o) / 2 ? 'seg' : 'ell'; }
export const titleOf = (o) => KINDS.find((q) => q.k === kindOf(o)).t;
export const rise = (o) => (o.shape?.k === 'circle' ? (o.head - o.sill) / 2 : o.shape && o.shape.k !== 'arch' ? Math.min(o.shape.rise, o.head - o.sill) : riseOf(o));
export const spring = (o) => o.head - rise(o);
// the same opening as another shape, keeping its width, sill and, where it can, its crown
export function reshape(o, kind, H = WALL.H) {
  const W = widthIn(o), top = o.head, fit = (r) => Math.min(r, top - o.sill);
  if (kind === 'rect') return { shape: null, head: top, sill: o.sill }; if (kind === 'semi') { const r = W / 2, head = Math.max(top, o.sill + r); return head > H ? { shape: { k: 'arch', rise: fit(r) }, head: top, sill: o.sill } : { shape: { k: 'arch', rise: r6(r) }, head: r6(head), sill: o.sill }; }
  if (kind === 'seg') return { shape: { k: 'arch', rise: r6(fit(W * 0.18)) }, head: top, sill: o.sill }; if (kind === 'ell') return { shape: { k: 'ellipse', rise: r6(fit(W * 0.32)) }, head: top, sill: o.sill };
  if (kind === 'circle') { const c = Math.max(W / 2, Math.min(H - W / 2, Math.max((o.sill + top) / 2, W / 2 + 24))); return { shape: { k: 'circle' }, sill: r6(c - W / 2), head: r6(c + W / 2) }; }
  return { shape: { k: 'custom', rise: r6(fit(W * 0.62)), nodes: structuredClone(POINTED) }, head: top, sill: o.sill };
}
// through the nodes of one side, smooth, with the crown left as a point
function side(N, n = 7) { const at = (i) => N[Math.max(0, Math.min(N.length - 1, i))], o = []; for (let i = 0; i + 1 < N.length; i++) for (let j = 0; j < n; j++) { const t = j / n, [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)], f = (m) => 0.5 * (2 * b[m] + (c[m] - a[m]) * t + (2 * a[m] - 5 * b[m] + 4 * c[m] - d[m]) * t * t + (3 * b[m] - a[m] - 3 * c[m] + d[m]) * t * t * t); o.push([f(0), f(1)]); } o.push(N[N.length - 1]); return o; }
// the outline as points: u along the opening from its start, z above the floor, both in inches, going round from the bottom left
export function pointsOf(o, tol = 0.15) {
  const W = widthIn(o), s = o.shape; if (!s || s.k === 'arch') return facets(outline(o), tol); const R = rise(o), z0 = o.sill, zs = o.head - R;
  if (s.k === 'circle') { const r = W / 2, n = 72; return Array.from({ length: n }, (_, i) => { const a = (i * 2 * Math.PI) / n; return [r + r * Math.cos(a), z0 + r + r * Math.sin(a)]; }); }
  const foot = [[0, z0], [W, z0]]; if (s.k === 'ellipse') { const n = 48; return [...foot, ...Array.from({ length: n + 1 }, (_, i) => { const a = (Math.PI * i) / n; return [W / 2 + (W / 2) * Math.cos(a), zs + R * Math.sin(a)]; })]; }
  const N = s.nodes, top = N.reduce((b, p, i) => (p[1] > N[b][1] ? i : b), 0), L = [...side(N.slice(0, top + 1)), ...side(N.slice(top)).slice(1)]; return [...foot, ...L.map(([u, v]) => [u * W, zs + v * R]).reverse()];
}

// ---- the row ----
const LOOK = ['sill', 'head', 'shape', 'fill'];
const keepShape = (shape, w0, w1) => (shape?.k === 'arch' && Math.abs(shape.rise - w0 * 3) < 0.06 ? { ...shape, rise: r6(w1 * 3) } : shape);
// where the openings stand: { list, gap, end } or { clash } when they cannot fit
export function solve(r, L = WALL.L) {
  const run = L - r.a - r.b; let q;
  if (r.gap != null) { const need = r.n * r.width + (r.n - 1) * r.gap, end = (run - need) / 2; q = end < -1e-6 ? null : { gap: r.gap, end, at: Array.from({ length: r.n }, (_, i) => end + i * (r.width + r.gap)) }; if (!q) return { clash: { need, have: run }, list: [] }; }
  else q = arrange({ length: run, width: r.width, n: r.n, ends: r.ends }); if (!q) return { clash: { need: r.n * r.width, have: run }, list: [] };
  const list = q.at.map((at, i) => { const own = r.own?.[i] || {}, width = own.width ?? r.width, o = { i, s: r6(r.a + at + (r.width - width) / 2 + (own.ds || 0)), width, own: !!r.own?.[i] }; for (const k of LOOK) o[k] = own[k] !== undefined ? own[k] : r[k]; if (own.shape === undefined) o.shape = keepShape(o.shape, r.width, width); return o; });
  return { list, gap: q.gap, end: q.end };
}
// what each opening runs into. Told, never prevented
export function conflicts(list, wall = WALL) {
  const out = new Map(), say = (i, w) => out.set(i, [...(out.get(i) || []), w]);
  list.forEach((o, i) => { const a = o.s, b = o.s + o.width; if (a < -0.02 || b > wall.L + 0.02) say(i, 'end'); if (o.head > wall.H + 0.05) say(i, 'top'); if (wall.columns.some(([c, d]) => c < b - 0.05 && d > a + 0.05)) say(i, 'column'); if (list.some((q, j) => j !== i && q.s < b - 0.05 && q.s + q.width > a + 0.05 && Math.min(q.head, o.head) - Math.max(q.sill, o.sill) > 0.5)) say(i, 'opening'); });
  return out;
}
export function tell(map) { const n = { end: 0, top: 0, column: 0, opening: 0 }; for (const v of map.values()) for (const k of v) n[k]++; const s = (k, one, many) => (n[k] ? [`${n[k]} ${n[k] > 1 ? many : one}`] : []); return [...s('column', 'opening has a column behind it', 'openings have a column behind them'), ...s('opening', 'runs into its neighbour', 'run into a neighbour'), ...s('end', 'passes the end of the wall', 'pass the end of the wall'), ...s('top', 'is taller than the wall', 'are taller than the wall')].join(', '); }
// every number that fits, each with its gap and what it runs into
export function choices(r, L = WALL.L) { const out = [], base = { ...r, gap: null, own: {} }; for (let n = 1, m = Math.min(60, most({ length: L - r.a - r.b, width: r.width, ends: r.ends })); n <= m; n++) { const q = solve({ ...base, n }, L); if (!q.clash) out.push({ n, gap: q.gap, list: q.list, hits: conflicts(q.list) }); } return out; }

// ---- changes: each returns a new row, so cancelling is only keeping the old one ----
export function change(r, i, set, one = false) {
  const q = structuredClone(r), o = solve(r).list[i]; if (!o) return q;
  if (set.width != null && set.shape === undefined) { const k = keepShape(o.shape, o.width, set.width); if (k !== o.shape) { const was = rise(o); set = { ...set, shape: k, head: r6(o.head - was + k.rise) }; } if (o.shape?.k === 'circle') { const c = (o.sill + o.head) / 2, h = set.width * 3; set = { ...set, sill: r6(c - h), head: r6(c + h) }; } }
  if (one) { const own = ((q.own ||= {})[i] ||= {}); if (set.s != null) { const w = set.width ?? o.width, home = solve({ ...r, own: {} }).list[i]; own.ds = r6(set.s + w / 2 - (home.s + home.width / 2)); } for (const k of ['width', ...LOOK]) if (set[k] !== undefined) own[k] = set[k]; return q; }
  if (set.s != null && set.width == null) { const d = set.s - o.s; q.a = r6(r.a + d); q.b = r6(r.b - d); } for (const k of ['width', ...LOOK]) if (set[k] !== undefined) q[k] = set[k]; return q;
}
export { nameOf };
