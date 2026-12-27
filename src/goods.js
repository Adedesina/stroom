// goods.js: the pieces a home is filled with (2026-12-25). A piece is not a model file. It is a few lines that say what it is made of, worked out for any size, so thousands of
// pieces weigh less than one photograph. One list of parts, and every view reads it: the plan from above, 3D, sections, square on, the cards of the shelf.
//
// A family (src/goods/*.js, plain data, nothing imported there):
//   { id, n: 'Track arm sofa', kind, rooms: 'Living,Office', alias: 'couch settee', base: 'sofa',
//     sits: 'floor' | 'top' | 'any' | 'wall' | 'ceiling'      floor; only on a table, shelf or counter; floor or table; hung on a wall; hung from the ceiling
//     z: 60                                                   sits 'wall': its lower edge over the floor, inches
//     sizes: [['2 seat', 60, 36, 33], ...]                    width, depth, height in inches, the usual one first
//     colors: { frame: 'oak', seat: 'linen' }                 the parts that have a color of their own, at most 5, each changed by itself
//     looks: [['Walnut and leather', { frame: 'walnut', seat: 'leather tan' }], ...]
//     make(p, w, d, h) }                                      its parts, with the builder below
// Frame: u from the left, 0 to w. v from the back (the side that goes to the wall), 0, to the front, d. z up from its own foot, 0 to h. Inches.
import LIVING from './goods/living.js';
import SLEEP from './goods/sleep.js';
import WET from './goods/wet.js';
import SMALL from './goods/small.js';
import PUBLIC from './goods/public.js';
import LIGHTS from './goods/lights.js';

// the materials: name, color, and glass where one looks through
export const MATS = {
  oak: '#c8a678', 'light oak': '#dcc6a0', walnut: '#6f4e37', ash: '#d9c9ae', birch: '#e3d2b0', pine: '#dcb880', cherry: '#8f4e33', mahogany: '#5c2e23', teak: '#a87443', 'black wood': '#2b2927', 'white wood': '#f1efea', rattan: '#c9a66b', cane: '#d8c08f', bamboo: '#cdb06d', plywood: '#d8bd90', cork: '#b98d5d',
  white: '#f5f4f1', cream: '#efe6d3', black: '#1e1e1e', charcoal: '#3a3b3d', grey: '#8f9092', 'light grey': '#c9cacb', beige: '#d8c9b0', taupe: '#a2917d', brown: '#6b4c39', navy: '#25344f', blue: '#4d739c', 'sky blue': '#a9c5d9', teal: '#2f6f73', green: '#4d6b4b', sage: '#a3ae93', olive: '#6d6b3e', mustard: '#c99a2e', yellow: '#e4c14c', orange: '#cf7237', terracotta: '#b9603f', red: '#a83232', burgundy: '#642433', pink: '#dfa9a9', blush: '#e6cbc1', purple: '#6a4f7d', lilac: '#bfb0cf',
  linen: '#ddd3c1', boucle: '#ebe5da', wool: '#b8b0a3', cotton: '#efece4', canvas: '#cfc4ad', velvet: '#36544c', 'leather tan': '#a5683b', 'leather brown': '#5a3a28', 'leather black': '#262423', 'leather white': '#eeeae2', jute: '#bfa274',
  steel: '#b9bdc0', chrome: '#d6dadd', nickel: '#b8b2a6', brass: '#b8944f', gold: '#c9a24a', copper: '#b06f4a', bronze: '#6d5438', iron: '#3a3937', aluminum: '#c6c9cb',
  marble: '#eceae6', 'black marble': '#2f3032', travertine: '#d9c8ae', granite: '#77777a', concrete: '#a9a7a2', terrazzo: '#dcd7cd', slate: '#4c5258', stone: '#b5ac9d', porcelain: '#fafaf8', ceramic: '#e6dfd3', clay: '#b4704e', plastic: '#e9e9e7', rubber: '#2d2d2d', paper: '#f7f1e3',
  glass: '#c7d9dc', 'smoked glass': '#6b7072', mirror: '#dbe4e6', leaf: '#5d7f4e', 'dark leaf': '#3d5a3c', 'dry leaf': '#b79c6a', soil: '#4a382b', screen: '#17191b', light: '#fff3d4', water: '#a8cbd6',
};
const SEE = new Set(['glass', 'smoked glass', 'water']);
export const colorOf = (m) => MATS[m] || (/^#[0-9a-f]{6}$/i.test(m || '') ? m : '#cfcac0'), seeThrough = (m) => SEE.has(m);

const TAU = Math.PI * 2, ringAt = (R, z) => R.map(([x, y]) => [x, y, z]);
function rounded(x0, y0, x1, y1, r) {
  const q = Math.max(0, Math.min(r, (x1 - x0) / 2, (y1 - y0) / 2)); if (q < 0.05) return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  const n = 4, out = []; for (const [cx, cy, a] of [[x0 + q, y0 + q, Math.PI], [x1 - q, y0 + q, 1.5 * Math.PI], [x1 - q, y1 - q, 0], [x0 + q, y1 - q, Math.PI / 2]]) for (let i = 0; i <= n; i++) { const b = a + (i / n) * (Math.PI / 2); out.push([cx + q * Math.cos(b), cy + q * Math.sin(b)]); } return out;
}
const circle = (u, v, r, n, ry = r) => Array.from({ length: n }, (_, i) => [u + r * Math.cos((i / n) * TAU), v + ry * Math.sin((i / n) * TAU)]);
// how many sides something round gets: a few where it was meant to have few, more the larger it is
const fine = (n, r) => (n < 8 ? n : Math.max(n, Math.min(48, Math.round((10 + r * 2) / 4) * 4)));
function hull(P) { const Q = [...P].sort((a, b) => a[0] - b[0] || a[1] - b[1]), half = (L) => { const h = []; for (const p of L) { while (h.length > 1 && (h.at(-1)[0] - h.at(-2)[0]) * (p[1] - h.at(-2)[1]) - (h.at(-1)[1] - h.at(-2)[1]) * (p[0] - h.at(-2)[0]) <= 1e-9) h.pop(); h.push(p); } h.pop(); return h; }; return [...half(Q), ...half(Q.reverse())]; }

export class Build {
  constructor(w, d, h) { Object.assign(this, { w, d, h, parts: [], tops: [], lines: [] }); }
  #add(slot, rings, outline = null, flat = null, loop = false) { const z = rings.flat().map((p) => p[2]); this.parts.push({ slot, rings, flat, ...(loop ? { loop } : {}), outline: outline || hull(rings.flat().map((p) => [p[0], p[1]])), z0: Math.min(...z), z1: Math.max(...z) }); return this; }
  // an upright block between two corners. r: rounded corners seen from above. soft: its edges over and under are rounded too, as of a cushion
  box(slot, u0, v0, z0, u1, v1, z1, { r = 0, soft = 0 } = {}) {
    const e = Math.min(soft, (z1 - z0) / 2 - 0.01, (u1 - u0) / 2 - 0.01, (v1 - v0) / 2 - 0.01), R = (k) => rounded(u0 + k, v0 + k, u1 - k, v1 - k, Math.max(r, e) - k * 0.5);
    return e > 0.05 ? this.#add(slot, [ringAt(R(e * 0.8), z0), ringAt(R(0), z0 + e), ringAt(R(0), z1 - e), ringAt(R(e * 0.8), z1)].map((q, i, L) => (q.length === L[0].length ? q : ringAt(rounded(u0, v0, u1, v1, e), q[0][2]))), R(0)) : this.#add(slot, [ringAt(R(0), z0), ringAt(R(0), z1)], R(0));
  }
  // a post, or a cone where r2 (at its top) is another
  cyl(slot, u, v, z0, z1, r, r2 = r, n = 12) { n = fine(n, Math.max(r, r2)); return this.#add(slot, [ringAt(circle(u, v, r, n), z0), ringAt(circle(u, v, r2, n), z1)], circle(u, v, Math.max(r, r2), n)); }
  // turned round an upright line: [[radius, height], ...] from below to above. sq: how deep for its width (1 round)
  turn(slot, u, v, profile, { n = 14, sq = 1 } = {}) { const P = profile.map(([r, z]) => [Math.max(r, 0.02), z]), m = Math.max(...P.map((p) => p[0])); n = fine(n, m); return this.#add(slot, P.map(([r, z]) => ringAt(circle(u, v, r, n, r * sq), z)), circle(u, v, m, n, m * sq)); }
  // any outline seen from above, [[u, v], ...], between two heights
  slab(slot, ring, z0, z1) { return this.#add(slot, [ringAt(ring, z0), ringAt(ring, z1)], ring, true); }
  // rings of as many points each, one after the other from its underside, over its rim and down to what lies inside: a tub, a bowl. rim: how the plan draws it
  loft(slot, rings, rim = null) { return this.#add(slot, rings, rim); }
  // the same with nothing in the middle: the last ring meets the first again
  hoop(slot, rings, rim = null) { return this.#add(slot, rings, rim, null, true); }
  // any outline seen from the front, [[u, z], ...], between two depths: a headboard, a frame, a leaf-shaped panel
  panel(slot, ring, v0, v1) { return this.#add(slot, [ring.map(([u, z]) => [u, v0, z]), ring.map(([u, z]) => [u, v1, z])], null, 'uz'); }
  // any outline seen from the side, [[v, z], ...], between two u: the side of a chair, a ramp, a sloping back
  side(slot, ring, u0, u1) { return this.#add(slot, [ring.map(([v, z]) => [u0, v, z]), ring.map(([v, z]) => [u1, v, z])], null, 'vz'); }
  // a straight bar between two points in space. r: its radius; r2: at its other end; n 4: square
  bar(slot, a, b, r = 0.5, r2 = r, n = 6) {
    const D = b.map((q, i) => q - a[i]), l = Math.hypot(...D) || 1, k = D.map((q) => q / l), s = Math.abs(k[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0], c = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]], x0 = c(k, s), xl = Math.hypot(...x0), x = x0.map((q) => q / xl), y = c(k, x);
    const at = (o, e) => Array.from({ length: n }, (_, i) => { const t = ((i + 0.5) / n) * TAU, f = n === 4 ? e * Math.SQRT2 : e; return o.map((q, j) => q + f * (Math.cos(t) * x[j] + Math.sin(t) * y[j])); }); return this.#add(slot, [at(a, r), at(b, r2)]);
  }
  // bars along a line of points: a tube that is bent
  tube(slot, P, r = 0.5, n = 6) { for (let i = 1; i < P.length; i++) this.bar(slot, P[i - 1], P[i], r, r, n); return this; }
  // four legs. in: from the edges, z: how high, r: their radius, splay: how far out the feet go, taper: how thin the foot is, square
  legs(slot, { inset = 2, z = 6, r = 0.9, splay = 0, taper = 0.7, square = false } = {}) { const { w, d } = this; for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { const u = a ? w - inset : inset, v = b ? d - inset : inset, i = a ? 1 : -1, j = b ? 1 : -1; this.bar(slot, [u + i * splay, v + j * splay, 0], [u, v, z], r * taper, r, square ? 4 : 6); } return this; }
  // where other things may stand on it: a rectangle, or an outline, at a height
  top(u0, v0, u1, v1, z) { this.tops.push({ ring: [[u0, v0], [u1, v0], [u1, v1], [u0, v1]], z }); return this; }
  topRing(ring, z) { this.tops.push({ ring, z }); return this; }
  // a thin line that only the plan shows
  line(pts, closed = false) { this.lines.push({ p: pts, c: closed }); return this; }
}

export const GOODS = [...LIVING, ...SLEEP, ...WET, ...SMALL, ...PUBLIC, ...LIGHTS];
const BY = new Map(GOODS.map((g) => [g.id, g])), MEMO = new Map(), empty = { parts: [], tops: [], lines: [], w: 1, d: 1, h: 1 };
export const goodOf = (id) => BY.get(id) || null;
export const sitsOf = (id) => BY.get(id)?.sits || 'floor';
// what a family is at a size: { parts, tops, lines }, worked out once for each
export function builtGood(id, w, d, h) {
  const k = `${id}|${w}|${d}|${h}`; let B = MEMO.get(k); if (B) return B; const g = BY.get(id); if (!g) return empty;
  B = new Build(w, d, h); try { g.make(B, w, d, h); } catch (e) { B = empty; } if (MEMO.size > 1200) MEMO.clear(); MEMO.set(k, B); return B;
}
// the colors of a placed piece: its own, over those it comes in
export const looksOf = (f) => ({ ...(BY.get(f.sym)?.colors || {}), ...(f.look || {}) });

// ---------- as solids ----------
// one part as { v, t } in its own frame, its faces turned outward
const meshes = new WeakMap();
export function meshOf(q) {
  const had = meshes.get(q); if (had) return had; const R = q.rings, n = R[0].length, v = R.flat(), t = [];
  for (let i = 1; i < R.length; i++) for (let j = 0; j < n; j++) { const a = (i - 1) * n + j, b = (i - 1) * n + ((j + 1) % n), c = i * n + j, e = i * n + ((j + 1) % n); t.push([a, b, e], [a, e, c]); }
  if (q.loop) for (let j = 0, i = R.length - 1; j < n; j++) { const a = i * n + j, b = i * n + ((j + 1) % n), c = j, e = (j + 1) % n; t.push([a, b, e], [a, e, c]); }
  const on = q.flat === 'uz' ? [0, 2] : q.flat === 'vz' ? [1, 2] : [0, 1], fan = () => Array.from({ length: n - 2 }, (_, i) => [0, i + 1, i + 2]), cap = q.flat && n > 4 ? capOf(R[0].map((p) => [p[on[0]], p[on[1]]])) || fan() : fan(), last = (R.length - 1) * n;
  if (!q.loop) for (const [a, b, c] of cap) t.push([a, c, b], [last + a, last + b, last + c]);
  let s = 0; for (const [a, b, c] of t) { const [p, r, u] = [v[a], v[b], v[c]]; s += p[0] * (r[1] * u[2] - r[2] * u[1]) - p[1] * (r[0] * u[2] - r[2] * u[0]) + p[2] * (r[0] * u[1] - r[1] * u[0]); }
  const m = { v, t: s < 0 ? t.map(([a, b, c]) => [a, c, b]) : t }; meshes.set(q, m); return m;
}
// the direction of its surface at each corner of each triangle, so that round things look round: faces that meet at less than 47 degrees are one surface. [[n, n, n], ...]
const smooth = new WeakMap();
export function normalsOf(m) {
  const had = smooth.get(m); if (had) return had; const { v, t } = m, at = v.map(() => []), N = t.map(([a, b, c], f) => { const u = v[b].map((x, i) => x - v[a][i]), w = v[c].map((x, i) => x - v[a][i]), n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n); if (l > 1e-9) for (const i of [a, b, c]) at[i].push(f); return { n: l > 1e-9 ? n.map((x) => x / l) : null, l }; });
  const out = t.map((T, f) => T.map((i) => { const k = N[f].n; if (!k) return [0, 0, 1]; const s = [0, 0, 0]; for (const g of at[i]) { const q = N[g].n; if (q[0] * k[0] + q[1] * k[1] + q[2] * k[2] > 0.68) for (let j = 0; j < 3; j++) s[j] += q[j] * N[g].l; } const l = Math.hypot(...s) || 1; return s.map((x) => x / l); })); smooth.set(m, out); return out;
}
// the triangles of an outline that may turn inward: ear by ear
function capOf(P) {
  const A = P.reduce((s, p, i) => { const q = P[(i + 1) % P.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0), I = P.map((_, i) => i), X = (a, b, c) => (P[b][0] - P[a][0]) * (P[c][1] - P[a][1]) - (P[b][1] - P[a][1]) * (P[c][0] - P[a][0]), out = []; if (A < 0) I.reverse();
  let guard = 0; while (I.length > 3 && guard++ < 2000) { let cut = false; for (let i = 0; i < I.length; i++) { const a = I[(i + I.length - 1) % I.length], b = I[i], c = I[(i + 1) % I.length]; if (X(a, b, c) <= 1e-9) continue; if (I.some((k) => k !== a && k !== b && k !== c && X(a, b, k) > 0 && X(b, c, k) > 0 && X(c, a, k) > 0)) continue; out.push([a, b, c]); I.splice(i, 1); cut = true; break; } if (!cut) return null; }
  out.push([...I]); return A < 0 ? out.map(([a, b, c]) => [a, c, b]) : out;
}
// from the frame of a piece to the plan, inches. p: a placed piece (catalog.js)
export const toPlan = (p) => { const W = p.win, D = p.din, r = p.rot, X = p.draw.x * 6, Y = p.draw.y * 6; return ([u0, v, z = 0]) => { const u = p.flip ? W - u0 : u0; const [a, b] = r === 0 ? [u, v] : r === 1 ? [D - v, u] : r === 2 ? [W - u, D - v] : [v, W - u]; return [X + a, Y + b, z + (p.z || 0)]; }; };
// a placed piece: [{ slot, mat, mesh }], one mesh for each of its colors, in inches in the plan
export function goodSolids(p) {
  const B = builtGood(p.f.sym, p.win, p.din, p.def.h), to = toPlan(p), C = looksOf(p.f), by = new Map(), turn = !!p.flip;
  for (const q of B.parts) { const m = meshOf(q), o = by.get(q.slot) || by.set(q.slot, { slot: q.slot, mat: C[q.slot], v: [], t: [] }).get(q.slot), n = o.v.length; for (const v of m.v) o.v.push(to(v)); for (const [a, b, c] of m.t) o.t.push(turn ? [a + n, c + n, b + n] : [a + n, b + n, c + n]); }
  return [...by.values()].map(({ slot, mat, v, t }) => ({ slot, mat, mesh: { v, t } }));
}
export const trianglesOf = (id, w, d, h) => builtGood(id, w, d, h).parts.reduce((n, q) => n + meshOf(q).t.length, 0);

// ---------- from above, for the plan and the cards ----------
// what lies higher is drawn later and hides what is under it. Glass hides nothing
export function goodMarks(id, w, d, h, look = {}) {
  const B = builtGood(id, w, d, h), C = { ...(BY.get(id)?.colors || {}), ...look }, out = [];
  for (const q of [...B.parts].sort((a, b) => a.z1 - b.z1 || a.z0 - b.z0)) out.push({ p: q.outline, c: true, k: 'o', ...(seeThrough(C[q.slot]) ? {} : { f: true }) });
  for (const l of B.lines) out.push({ p: l.p, c: l.c, k: 'h' }); return out;
}
