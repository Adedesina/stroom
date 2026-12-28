// street.js: roads and sidewalks as part of the drawing (2026-12-26). A street is a piece of ground (ground.js) that knows its own cross-section:
//   ground: { is: 'street', lanes, lane, park: [a, b], strip: [a, b], walk: [a, b], oneway }   inches; a and b are its two sides
// Its outline is a line down the middle with a width, corner i of the one side opposite corner 2n-1-i of the other; so the line can be read back from it wherever the street was moved, turned or mirrored to.
// Where streets meet nothing is drawn twice: the roads are one, the curb goes round the corner, sidewalks run up to it, and crosswalks lie where a sidewalk goes over a road. All of it is worked out here, never stored.
import { RULES } from './rules.js';
import { union, difference, intersect, grow, READY } from './flat.js';
import { ringArea, CELL_IN } from './walls.js';
import { frameOf } from './shapes.js';

const N = RULES.street.value, c = (i) => i / CELL_IN, two = (v, d = 0) => (Array.isArray(v) ? v : [v ?? d, v ?? d]), clean = (R) => R.filter((r) => Math.abs(ringArea(r)) > 0.02);
export const STREETS = {
  quiet: { n: 'Quiet street', lanes: 2, lane: 120, park: [0, 0], strip: [60, 60], walk: [60, 60] },
  main: { n: 'Main street', lanes: 2, lane: 120, park: [96, 96], strip: [0, 0], walk: [120, 120] },
  avenue: { n: 'Avenue', lanes: 4, lane: 120, park: [0, 0], strip: [72, 72], walk: [96, 96] },
  alley: { n: 'Alley', lanes: 1, lane: 144, park: [0, 0], strip: [0, 0], walk: [0, 0] },
};
// a street's own numbers, whole: { lanes, lane, park, strip, walk, road: carriageway, curb, half: from the middle to either edge }
export function crossOf(g) {
  if (g.is === 'fence') return { half: [2, 2] };      // a fence is a line as a street is one (fence.js), 4 in wide where it is taken hold of
  const lanes = Math.max(1, Math.min(8, Math.round(g.lanes || 2))), lane = g.lane || N.lane, park = two(g.park), strip = two(g.strip), walk = two(g.walk), road = lanes * lane + park[0] + park[1], curb = walk[0] || walk[1] || strip[0] || strip[1] ? N.curb : 0;
  return { lanes, lane, park, strip, walk, oneway: !!g.oneway, road, curb, half: [0, 1].map((k) => road / 2 + (walk[k] || strip[k] ? N.curb + strip[k] + walk[k] : 0)) };
}
// the line down the middle and the direction to its first side at every corner, from the outline as it lies now; cells
export function middleOf(sh, half = crossOf(sh.ground).half) {
  const F = frameOf(sh), P = (sh.profile?.pts || []).map(({ p }) => [0, 1].map((k) => (F.o[k] + F.u[k] * p[0] + F.v[k] * p[1]) / CELL_IN)); if (P.length < 4 || P.length % 2) return null; const L = lineFrom(P, half); return hand(P, L) > 0 ? L : L.reverse();      // a mirrored one runs the other way, so that its first side is still its first side
}
const hand = (P, L) => ((P[0][0] - L[0][0]) * (L[0][1] - L[1][1]) + (P[0][1] - L[0][1]) * (L[1][0] - L[0][0]) > 0 ? 1 : -1);
const lineFrom = (P, [a, b]) => { const n = P.length >> 1; if (n < 2) return null; return Array.from({ length: n }, (_, i) => { const p = P[i], q = P[2 * n - 1 - i]; return [(p[0] * b + q[0] * a) / (a + b), (p[1] * b + q[1] * a) / (a + b)]; }); };
// at each corner of a line: across it to its left, stretched so that both stretches keep their width
const across = (L) => L.map((p, i) => { const u = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; }, m = i ? u(L[i - 1], p) : null, n = i < L.length - 1 ? u(p, L[i + 1]) : null; if (!m || !n) return m || n; const s = [m[0] + n[0], m[1] + n[1]], k = 1 + m[0] * n[0] + m[1] * n[1]; return k < 0.2 ? n : [s[0] / k, s[1] / k]; });
const ccw = (r) => (ringArea(r) < 0 ? [...r].reverse() : r), at = (p, n, d) => [p[0] + n[0] * d, p[1] + n[1] * d];
// the band beside a line between two distances from it, inches to its left. Stretch by stretch, so a tight bend stays whole
export function band(L, u0, u1, V = across(L)) { const out = []; for (let i = 1; i < L.length; i++) { const q = [at(L[i - 1], V[i - 1], c(u0)), at(L[i], V[i], c(u0)), at(L[i], V[i], c(u1)), at(L[i - 1], V[i - 1], c(u1))]; if (Math.abs(ringArea(q)) > 1e-6) out.push(ccw(q)); } return clean(union(out)); }
// a part of a line, by its length
function cutLine(L, a, b) { const out = []; let s = 0; for (let i = 1; i < L.length; i++) { const l = Math.hypot(L[i][0] - L[i - 1][0], L[i][1] - L[i - 1][1]), p = (t) => [L[i - 1][0] + ((L[i][0] - L[i - 1][0]) * t) / l, L[i - 1][1] + ((L[i][1] - L[i - 1][1]) * t) / l]; if (l > 1e-9 && s + l > a && s < b) { if (!out.length) out.push(p(Math.max(0, a - s))); out.push(p(Math.min(l, b - s))); } s += l; } return out; }
// the same line, a hair longer at both ends
const longer = (L) => { const e = (p, q) => { const l = Math.hypot(p[0] - q[0], p[1] - q[1]) || 1; return [p[0] + ((p[0] - q[0]) * 0.1) / l, p[1] + ((p[1] - q[1]) * 0.1) / l]; }, n = L.length; return [e(L[0], L[1]), ...L.slice(1, -1), e(L[n - 1], L[n - 2])]; };
const lengthOf = (L) => L.reduce((s, p, i) => s + (i ? Math.hypot(p[0] - L[i - 1][0], p[1] - L[i - 1][1]) : 0), 0);
export const offLine = (L, q) => { let best = { d: Infinity }; for (let i = 1; i < L.length; i++) { const a = L[i - 1], b = L[i], l = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 || 1, t = Math.max(0, Math.min(1, ((q[0] - a[0]) * (b[0] - a[0]) + (q[1] - a[1]) * (b[1] - a[1])) / l)), p = [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])], d = Math.hypot(p[0] - q[0], p[1] - q[1]); if (d < best.d) best = { d, p }; } return best; };
// the outline a street has round a line, in inches: what is stored
export function outlineOf(L, half, sg = 1) { const V = across(L).map((v) => [v[0] * sg, v[1] * sg]), r = (p) => p.map((x) => Math.round(x * CELL_IN * 100) / 100 + 0); return [...L.map((p, i) => r(at(p, V[i], c(half[0])))), ...L.map((p, i) => r(at(p, V[i], -c(half[1])))).reverse()]; }
// A street after its outline was pulled at by hand: a corner takes the one across from it along, a side takes the whole stretch, an end makes it longer, a new corner on one side is a bend.
// was, now: the street before and after. What cannot be read as a street stays as it was
export function pulled(was, now) {
  // (its own plane, inches)
  const A = was?.profile?.pts, B = now?.profile?.pts; if (!A || !B || !['street', 'fence'].includes(was.ground?.is) || now.ground?.is !== was.ground.is || A === B) return now; const n = A.length >> 1, { half } = crossOf(now.ground), w0 = crossOf(was.ground).half, stay = { ...now, profile: was.profile }, L = lineFrom(A.map((c) => c.p), w0), sg = hand(A.map((q) => q.p), L), W = across(L).map((v) => [v[0] * sg, v[1] * sg]), far = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]); if (B.some((c) => c.mid)) return stay; let M;
  if (B.length === A.length) M = L.map((p, i) => { const D = [i, 2 * n - 1 - i].map((k) => [B[k].p[0] - A[k].p[0], B[k].p[1] - A[k].p[1]]).filter((d) => Math.hypot(...d) > 1e-6); return D.length ? [0, 1].map((k) => p[k] + D.reduce((s, d) => s + d[k], 0) / D.length) : p; });
  else if (B.length === A.length + 1) { const k = B.findIndex((c, i) => !A[i] || far(c.p, A[i].p) > 1e-6), i = k < n ? k : 2 * n - k; if (k < 1 || k === n || k >= 2 * n || i < 1 || i >= n) return stay; const v = W[i], s = k < n ? -w0[0] : w0[1]; M = [...L.slice(0, i), [B[k].p[0] + v[0] * s, B[k].p[1] + v[1] * s], ...L.slice(i)]; }
  else if (B.length === A.length - 1 && n > 2) { const k = A.findIndex((c, i) => !B[i] || far(c.p, B[i].p) > 1e-6), i = k < n ? k : 2 * n - 1 - k; M = L.filter((_, j) => j !== i); } else return stay;
  if (M.some((p, i) => i && far(p, M[i - 1]) < 12)) return stay; return { ...now, profile: { ...now.profile, pts: outlineOf(M.map((p) => p.map(c)), half, sg).map((p) => ({ p })) } };
}
// corners made round, as wide as there is room for
export function eased(L, R = N.bend / CELL_IN) {
  const out = [L[0]]; for (let i = 1; i < L.length - 1; i++) { const [a, b, d] = [L[i - 1], L[i], L[i + 1]], la = Math.hypot(a[0] - b[0], a[1] - b[1]), lb = Math.hypot(d[0] - b[0], d[1] - b[1]), u = [(a[0] - b[0]) / la, (a[1] - b[1]) / la], v = [(d[0] - b[0]) / lb, (d[1] - b[1]) / lb], half = Math.acos(Math.max(-1, Math.min(1, u[0] * v[0] + u[1] * v[1]))) / 2; if (!(half > 0.05) || half > Math.PI / 2 - 0.02) { out.push(b); continue; }
    const t = Math.min(R / Math.tan(half), la * 0.48, lb * 0.48), r = t * Math.tan(half), turn = Math.PI - 2 * half, n = Math.max(2, Math.ceil(turn / 0.13)), m = [u[0] + v[0], u[1] + v[1]], ml = Math.hypot(...m), o = [b[0] + (m[0] / ml) * (r / Math.sin(half)), b[1] + (m[1] / ml) * (r / Math.sin(half))], p = [b[0] + u[0] * t, b[1] + u[1] * t], a0 = Math.atan2(p[1] - o[1], p[0] - o[0]), way = Math.sign(-u[0] * v[1] + u[1] * v[0]) || 1; for (let k = 0; k <= n; k++) { const w = a0 + (way * turn * k) / n; out.push([o[0] + r * Math.cos(w), o[1] + r * Math.sin(w)]); } } out.push(L[L.length - 1]); return out;
}

// Every street of a level at once: Map id -> { rings: all of it, parts: [{ k, mat, say, rings, top, layers }], marks: [{ mat, rings }] }. top: inches over the ground beside it
let last = null;
export function streetsOf(list) {
  const sig = JSON.stringify(list.map((sh) => [sh.id, sh.ground, sh.profile, sh.at])); if (last?.sig === sig) return last.r; if (!READY) return new Map(list.map((sh) => { const x = crossOf(sh.ground), L = middleOf(sh, x.half), r = L && outlineOf(L, x.half).map((p) => p.map(c)); return [sh.id, { rings: r ? [ccw(r)] : [], middle: L, x, parts: [], marks: [] }]; })); const S = list.map((sh) => { const x = crossOf(sh.ground), L = middleOf(sh, x.half); return L && { id: sh.id, x, L0: L, L }; }).filter(Boolean);
  // a street that ends on another goes on to the middle of it, so that the two roads meet
  for (const s of S) { const L = [...s.L]; for (const e of [0, 1]) { const p = e ? L[L.length - 1] : L[0], q = e ? L[L.length - 2] : L[1], l = Math.hypot(p[0] - q[0], p[1] - q[1]) || 1, u = [(p[0] - q[0]) / l, (p[1] - q[1]) / l]; for (const o of S) { if (o === s) continue; const reach = c(Math.max(...o.x.half)), near = offLine(o.L0, p); if (near.d > reach + 0.5) continue; let best = null; for (let t = 0; t <= reach * 1.6; t += 0.25) { const z = offLine(o.L0, at(p, u, t)).d; if (best && z > best.d) break; best = { d: z, t }; } if (best.d < 1 && best.t > 0.01) { const z = at(p, u, best.t); if (e) L[L.length - 1] = z; else L[0] = z; } break; } } s.L = L; }
  // Every part is drawn from the middle outward, one over another, a little past the ends, and then cut once: two edges that only nearly coincide would leave needles between them, of which no solid can be made
  for (const s of S) { const { x, L } = s, V = (s.V = across(L)), X = longer(L), VX = across(X), h = x.road / 2, B = (k, a, b, l = L, v = V) => (k ? band(l, -b, -a, v) : band(l, a, b, v)); s.B = B; s.road = band(L, -h, h, V); s.wide = band(X, -h, h, VX); s.all = band(L, -x.half[1], x.half[0], V); s.strips = [0, 1].flatMap((k) => (x.strip[k] ? B(k, 0, h + N.curb + x.strip[k], X, VX) : [])); s.walks = [0, 1].flatMap((k) => (x.walk[k] ? B(k, h + N.curb + x.strip[k], x.half[k], X, VX) : [])); }
  const all = union(S.flatMap((s) => s.all)), R = c(N.corner), bare = union(S.flatMap((s) => s.wide)), some = (A, B) => (A.length && B.length ? intersect(A, B) : []), less = (A, B) => (A.length && B.length ? difference(A, B) : A);
  // the corners: the road widened and narrowed again by the same, which rounds what points inward and leaves the rest
  const road = S.length > 1 ? union([...bare, ...some(grow(grow(bare, R), -R), all)]) : bare, hard = S.some(x0) ? union([...road, ...grow(union(S.filter(x0).length === S.length ? road : S.filter(x0).flatMap((s) => some(road, s.all))), c(N.curb), true)]) : road, green = less(union(S.flatMap((s) => s.strips)), union(S.flatMap((s) => s.walks))), out = new Map(); let taken = [];
  // what is painted lies on the road of whichever street has that spot, whoever it was painted for
  const paint = S.flatMap((s) => marksOf(s, S)), ink = ['lineyellow', 'linewhite'].map((mat) => { const L = paint.filter((m) => m.mat === mat); return { mat, say: L[0]?.say, rings: union(L.flatMap((m) => m.rings)) }; });
  for (const s of S) {
    const own = less(s.all, taken); taken = union([...taken, ...s.all]); const mine = (A) => clean(some(A, own)), rd = mine(road), cb = x0(s) ? clean(less(some(own, hard), road)) : [], grass = s.strips.length ? clean(less(some(own, green), hard)) : [], st = grass.filter((r) => ringArea(r) > 60), wk = clean(less(own, [...(x0(s) ? hard : road), ...(st.length ? less(green, grass.filter((r) => ringArea(r) > 0 && ringArea(r) <= 60)) : [])]));
    const parts = [{ k: 'road', mat: 'asphalt', say: 'Asphalt', rings: rd, top: x0(s) ? -N.curb : 0, layers: [['asphalt', 'Asphalt', N.asphalt], ['base', 'Crushed stone', N.base]] }, { k: 'curb', mat: 'curb', say: 'Curb', rings: cb, top: 0, layers: [['curb', 'Curb', N.curbDeep]] }, { k: 'strip', mat: 'grass', say: 'Planting strip', rings: st, top: 0, layers: [['grass', 'Topsoil and grass', 6]] }, { k: 'walk', mat: 'walk', say: 'Sidewalk', rings: wk, top: 0, layers: [['walk', 'Sidewalk', N.slab], ['base', 'Crushed stone', 4]] }].filter((p) => p.rings.length);
    out.set(s.id, { rings: own, middle: s.L, x: s.x, parts, marks: ink.map((m) => ({ ...m, rings: mine(m.rings) })).filter((m) => m.rings.length) });
  }
  last = { sig, r: out }; return out;
}
const x0 = (s) => s.x.curb > 0;
// lines on the road: the middle, between lanes, beside parked cars; and a crosswalk wherever a sidewalk goes over it
function marksOf(s, S) {
  const { x, L, V } = s, h = x.road / 2, W = N.line / 2, len = lengthOf(L), white = [], yellow = [], dash = { white: [], yellow: [] }, solid = (to, u) => to.push(...band(L, u - W, u + W, V)), dashed = (to, u) => { const [on, off] = N.dash, step = c(on + off), n = Math.floor(len / step); for (let i = 0; i <= n; i++) { const a = i * step + c(off) / 2, P = cutLine(L, a, Math.min(len, a + c(on))); if (P.length > 1 && lengthOf(P) > 1) to.push(...band(P, u - W, u + W)); } };
  if (x.lanes > 1 || x.park[0] || x.park[1]) { const left = h - x.park[0], mid = x.oneway ? 0 : Math.floor(x.lanes / 2); for (let i = 1; i < x.lanes; i++) { const u = left - i * x.lane; if (i === mid) { if (x.lanes > 2) { solid(yellow, u - N.line); solid(yellow, u + N.line); } else dashed(dash.yellow, u); } else dashed(dash.white, u); } if (x.park[0]) solid(white, left); if (x.park[1]) solid(white, -h + x.park[1]); }
  const others = S.filter((o) => o !== s && intersect(o.all, s.road).length), zebra = []; let stop = [];
  for (const o of others) { stop.push(...grow(o.all, c(48))); for (const k of [0, 1]) { if (!o.x.walk[k]) continue; const a = o.x.road / 2 + N.curb + o.x.strip[k], z = o.B(k, a, a + Math.max(N.cross, o.x.walk[k] > N.cross * 1.5 ? N.cross : o.x.walk[k])), way = clean(difference(intersect(z, s.road), S.filter((q) => q !== s).flatMap((q) => q.road))); if (!way.length) continue; const m = Math.max(1, Math.floor((x.road - N.bar) / (2 * N.bar))), e = (x.road - (2 * m - 1) * N.bar) / 2, B = []; for (let i = 0; i < m; i++) B.push(...band(L, -h + e + 2 * i * N.bar, -h + e + (2 * i + 1) * N.bar, V)); zebra.push(...intersect(B, way)); } }
  stop = union(stop); const free = (A) => { const q = clean(A.length && stop.length ? difference(A, stop) : A); return q; }, whole = (A) => (stop.length ? A.filter((r) => !intersect([r], stop).length) : A);      // of a dash all or nothing
  return [{ mat: 'lineyellow', say: 'Yellow lines', rings: [...free(yellow), ...whole(dash.yellow)] }, { mat: 'linewhite', say: 'White lines', rings: [...free(white), ...whole(dash.white), ...clean(zebra)] }].filter((m) => m.rings.length);
}
