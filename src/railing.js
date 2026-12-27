// railing.js: what a railing along a floor's edge is made of (2026-12-27).
// A railing is a wall of kind 'guard': it bounds a floor, makes a terrace and has a height like any wall. rail says what stands between its posts:
//   bars    upright bars       cables  level wires      slats  upright boards      glass  sheets of glass      solid (or nothing, as in older drawings)  a low wall
// Pieces { part: 'mull' | 'glass', mesh: { v: [[x, y, ft up]], t }, edges: [[p, q]] }: plan cells across, feet up, the same as every other piece of prisms.js, so 3D, sections and elevations all draw it.
// Gaps between bars are under 4 in: RULES.guardGap, though nothing here is held to a code.
import { RULES } from './rules.js';
import { CELL_IN, closest } from './walls.js';
import { volume } from './loft.js';
export const RAILS = { bars: 'Bars', cables: 'Cables', slats: 'Slats', glass: 'Glass', solid: 'Solid' };
export const railOf = (w) => (w?.kind === 'guard' && w.rail && w.rail !== 'solid' && RAILS[w.rail] ? w.rail : null);
const POST = 1.5, GAP = RULES.guardGap.value - 0.25, POSTS = 60, LOW = 3;      // inches: how thick a post is, the widest gap, the most between two posts, how high the lowest rail hangs
const QUADS = [[0, 3, 2], [0, 2, 1], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]];

// places along a line of points: { p, t } at s, both in cells
function along(P) {
  const S = [0]; for (let i = 1; i < P.length; i++) S.push(S[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const at = (s) => { let i = 1; while (i < P.length - 1 && s > S[i]) i++; const l = S[i] - S[i - 1] || 1, k = Math.max(0, Math.min(1, (s - S[i - 1]) / l)), a = P[i - 1], b = P[i]; return { p: [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k], t: [(b[0] - a[0]) / l, (b[1] - a[1]) / l] }; };
  // the line from one place to another, with its bends
  return { L: S.at(-1), at, line: (a, b) => [at(a).p, ...P.filter((_, i) => S[i] > a + 1e-6 && S[i] < b - 1e-6), at(b).p] };
}
// where the railing starts and ends: at the face of the wall it runs into, at the middle of a railing it turns the corner with
function span(g, all, A) {
  const into = (end) => { let go = 0; for (const o of all) { if (o.id === g.id || o.w?.kind === 'guard' || !o.P?.length) continue; const off = (s) => { return closest(o.P, A.at(end ? A.L - s : s).p).d; }; if (off(0) >= o.t / 2 - 1e-4) continue; let s = 0; while (s < Math.min(A.L, 24) && off(s) < o.t / 2) s += 0.02; go = Math.max(go, s); } return go; };
  return [into(0), A.L - into(1)];
}
// all: the walls of its floor, solved. h: inches
export function railPieces(g, all, h) {
  const kind = railOf(g.w), A = along(g.P), out = []; if (!kind || !(A.L > 0.1)) return out; const [from, to] = span(g, all, A), inch = 1 / CELL_IN;
  const put = (v, part = 'mull') => { const edges = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]].map(([a, b]) => [v[a], v[b]]); out.push({ part, v, t: QUADS, edges }); };
  // a box that stands at s, wide along the railing and deep across it
  const stand = (s, wide, deep, z0, z1, part) => { const { p, t } = A.at(s), a = (wide / 2) * inch, b = (deep / 2) * inch, c = [[-a, -b], [a, -b], [a, b], [-a, b]].map(([u, d]) => [p[0] + t[0] * u - t[1] * d, p[1] + t[1] * u + t[0] * d]); put([...c.map((q) => [...q, z0 / 12]), ...c.map((q) => [...q, z1 / 12])], part); };
  // a bar that runs along it, mitred where it bends
  const run = (a, b, deep, z0, z1, part) => {
    const P = A.line(a, b), k = (deep / 2) * inch, dir = P.slice(1).map((q, i) => { const d = [q[0] - P[i][0], q[1] - P[i][1]], l = Math.hypot(...d) || 1; return [d[0] / l, d[1] / l]; }), side = P.map((_, i) => { const u = dir[Math.max(0, i - 1)], w = dir[Math.min(dir.length - 1, i)], n = [-(u[1] + w[1]), u[0] + w[0]], l = Math.hypot(...n) || 1, c = Math.max(0.3, (n[0] * -u[1] + n[1] * u[0]) / l); return [(n[0] / l) * k / c, (n[1] / l) * k / c]; });
    const v = [], t = [], n = P.length; P.forEach((p, i) => { const [x, y] = side[i]; for (const [s, z] of [[-1, z0], [1, z0], [1, z1], [-1, z1]]) v.push([p[0] + x * s, p[1] + y * s, z / 12]); });
    for (let i = 0; i < n - 1; i++) for (let j = 0; j < 4; j++) { const a0 = i * 4 + j, a1 = i * 4 + ((j + 1) % 4), b0 = a0 + 4, b1 = a1 + 4; t.push([a0, b1, a1], [a0, b0, b1]); } t.push([0, 1, 2], [0, 2, 3]); const e = (n - 1) * 4; t.push([e, e + 2, e + 1], [e, e + 3, e + 2]);
    const edges = []; for (let j = 0; j < 4; j++) { for (let i = 0; i < n - 1; i++) edges.push([v[i * 4 + j], v[i * 4 + j + 4]]); edges.push([v[j], v[(j + 1) % 4]], [v[e + j], v[e + ((j + 1) % 4)]]); } out.push({ part, v, t, edges });
  };
  // the stretches between its gaps: an opening in it is a way through
  const gaps = (g.openings || []).filter((o) => !o.virtual).map((o) => { const q = o.of || o, a = q.s0 ?? q.s; return [a, q.s1 ?? a + (q.width ?? 0)]; }).filter(([a, b]) => Number.isFinite(a) && b > a).sort((a, b) => a[0] - b[0]), parts = []; let at = from; for (const [a, b] of gaps) { if (a > at + 0.05) parts.push([at, Math.min(a, to)]); at = Math.max(at, b); } if (at < to - 0.05) parts.push([at, to]);
  for (const [a, b] of parts) {
    const e = (POST / 2) * inch, L = (b - a) * CELL_IN, n = Math.max(1, Math.ceil((L - POST) / POSTS)), p0 = a + e, p1 = Math.max(p0, b - e), step = (p1 - p0) / n, top = h - 1.5;
    for (let i = 0; i <= n; i++) stand(p0 + step * i, POST, POST, 0, top, 'mull');
    run(a, b, kind === 'glass' ? 2 : 2.5, top, h, 'mull'); if (kind === 'bars' || kind === 'slats') run(a, b, 1, LOW, LOW + 1, 'mull');
    if (kind === 'cables') { const m = Math.ceil((top - 2) / 3.25); for (let i = 1; i < m; i++) { const z = (top * i) / m; run(a, b, 0.25, z - 0.125, z + 0.125, 'mull'); } continue; }
    for (let i = 0; i < n; i++) {
      const s0 = p0 + step * i + e, s1 = p0 + step * (i + 1) - e, clear = (s1 - s0) * CELL_IN; if (clear < 1) continue;
      if (kind === 'glass') { if (clear > 3) run(s0 + inch, s1 - inch, 0.5, LOW, top - 1.5, 'glass'); continue; }
      const wide = kind === 'bars' ? 0.625 : 3.5, gap = kind === 'bars' ? GAP : 1.5, m = Math.max(0, Math.ceil((clear - gap) / (wide + gap))), room = (clear - m * wide) / (m + 1); for (let j = 0; j < m; j++) stand(s0 + (room + wide / 2 + j * (wide + room)) * inch, wide, kind === 'bars' ? 0.625 : 0.75, LOW + 1, top, 'mull');
    }
  }
  return out;
}
// the same from above, for the plan: its handrail and its posts, as rings in cells
const plans = new WeakMap();
export function railPlan(g, all) {
  if (plans.has(g)) return plans.get(g); const L = railPieces(g, all, 42), top = Math.max(0, ...L.map((q) => Math.max(...q.v.map((p) => p[2])))), r = { rail: [], posts: [] };
  for (const q of L) { const lo = Math.min(...q.v.map((p) => p[2])), hi = Math.max(...q.v.map((p) => p[2])); if (hi > top - 1e-6 && lo > 1) { const A = [], B = []; for (let i = 0; i < q.v.length; i += 4) { A.push(q.v[i].slice(0, 2)); B.push(q.v[i + 1].slice(0, 2)); } r.rail.push([...A, ...B.reverse()]); } else if (lo < 1e-6) r.posts.push(q.v.slice(0, 4).map((p) => p.slice(0, 2))); } plans.set(g, r); return r;
}
// the same as one piece for each part, for the views
export function railDrawn(g, all, h, top) {
  const by = {}; for (const q of railPieces(g, all, h)) { const back = volume(q) < 0, m = (by[q.part] ||= { v: [], t: [], edges: [] }), n = m.v.length; m.v.push(...q.v); q.t.forEach((t) => { const r = (back ? [t[0], t[2], t[1]] : t).map((k) => k + n); r.s = m.t.length + 1; m.t.push(r); }); m.edges.push(...q.edges); }
  return Object.entries(by).map(([part, m]) => ({ id: g.id, part, kind: 'mull', rail: true, mesh: { v: m.v, t: m.t }, edges: m.edges, caps: [], rings: [], y0: 0, y1: Math.min(top, h / 12), ...(g.w.look?.color && part === 'mull' ? { fill: 'rail', color: g.w.look.color } : {}) }));
}
