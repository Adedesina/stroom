// solids.js: a drawn outline becomes a solid: pulled up, lofted, swept along a path or turned about a line, repeated, joined and cut (2026-12-22).
// The contract is docs/geometry/SHAPES.md. Nothing here knows what a shape is for, and nothing here touches the page.
//
// SPACE. Inches, in the level's own space: x to the right, y DOWN the plan (south), z up from the floor. A shape's plane has an origin o and two axes u, v.
// The pull direction is ALWAYS n = u x v, worked out on the numbers: [u1 v2 - u2 v1, u2 v0 - u0 v2, u0 v1 - u1 v0]. So the default plane (u = +x, v = +y) pulls UP.
// Because y runs down the plan, that is a left hand and not a right one: looking at a face with v upwards, u runs to the LEFT when n points at you.
// Positive turns go from u towards v, which on the floor is clockwise as you see the plan (the way furniture turns).
// "Outward" is on the numbers too: loft.js volume(mesh) > 0. A viewer that swaps two axes mirrors the space, and has to turn the triangles over.
//
// WHAT IS WHERE. extrude, loft: a point of an outline is o + a u + b v + d n. revolve: o + (a cos t) u + b v + (a sin t) n, so it turns about v, from u towards n.
// sweep: the path is in level space. Seen by someone walking along it, a is to their right and b is up. at is not used, except that where the whole path is upright b is v.
//
// COPIES. Copy i is moved by step * i (the steps are not turned), and turned by turn * i and sized by scale^i about the shape's own centre (centreOf), or about
// repeat.about: [x, y, z] if that is given, which makes a ring of them. alt is for copies 1, 3, 5...; own[i] adds its move, turn and phase, multiplies its scale, and its
// amp is the amp. The axis is n for extrude and loft, and straight up for revolve and sweep. A size changes the outline and not the height (a floor stays as thick);
// for a sweep the path and not its cross-section; for a turned shape all of it.
//
// A mesh here is loft.js's { v, t }, every t with its surface number t.s, and also faces: { [s]: { k, ring, edge, part, i, id } }, what that surface is: k 'near' (the drawn end),
// 'far' (the pulled end) or 'side'; ring 0 the outline, 1... the holes; edge: which edge of the outline (its place in pts); part: which stretch; i: which copy; id: whose.
// Nothing is returned that was not checked: closed, a positive volume, every number a number. Otherwise { say }: why not, in plain words.
import { arcOf } from './profile.js';
import { splineOf } from './curve.js';
import { loft, matched, curved, triangulate, areaOf, closed } from './loft.js';
import { minus, joined, shadow, READY } from './csg.js';
import { laid, sideSay, trued, rounded, curves, sideOf, sideKey } from './slope.js';
import { roofsOf, joins } from './roofs.js';
import * as FL from './flat.js';

let TOL = 0.04, STEP = (7.5 * Math.PI) / 180, FIT = 0.05, WAVE = 48, COARSE = false;      // how fine; coarsely() makes them loose for as long as it runs
const RAD = Math.PI / 180, HARD = 1 * RAD, BIG = 1e6, MOST = 150000;      // TOL: how far a flat piece may stand off a curve; STEP: how far it may turn; MOST: points in one solid
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len = (a) => Math.hypot(a[0], a[1], a[2]);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (a) => { const l = len(a); return l > 1e-12 ? [a[0] / l, a[1] / l, a[2] / l] : null; };
const num = (x) => typeof x === 'number' && Number.isFinite(x) && Math.abs(x) <= BIG, vec = (p, n) => Array.isArray(p) && p.length >= n && p.slice(0, n).every(num), lerp = (a, b, t) => a + (b - a) * t;
const turnOf = (x) => { x %= 2 * Math.PI; return x > Math.PI ? x - 2 * Math.PI : x <= -Math.PI ? x + 2 * Math.PI : x; };
class Say extends Error {}
const no = (say) => { throw new Say(say); };

// ---------- the plane ----------
export const normalOf = (at) => cross(at?.u || [1, 0, 0], at?.v || [0, 1, 0]);
function planeOf(at = {}) {
  const o = at.o || [0, 0, 0], u0 = at.u || [1, 0, 0], v0 = at.v || [0, 1, 0]; if (!vec(o, 3) || !vec(u0, 3) || !vec(v0, 3)) no('the plane it is drawn on is missing a number');
  const u = unit(u0), v = u && unit(add(v0, u, -dot(v0, u))); if (!u || !v || Math.abs(dot(u, unit(v0))) > 0.999) no('the plane it is drawn on has no direction'); return { o: o.slice(0, 3), u, v, n: cross(u, v) };
}
const inPlane = (P, a, b, d) => [P.o[0] + a * P.u[0] + b * P.v[0] + d * P.n[0], P.o[1] + a * P.u[1] + b * P.v[1] + d * P.n[1], P.o[2] + a * P.u[2] + b * P.v[2] + d * P.n[2]];

// ---------- outlines ----------
// An outline as plain points, arcs and curves cut into flat pieces: { p, hard, edge }. hard[i]: a real corner. edge[i]: which edge of the outline the piece from i to i + 1 is part of
function flat(profile, what = 'the outline') {
  const src = profile?.pts; if (!Array.isArray(src) || !src.length) no(`${what} has no points`); if (src.some((c) => !vec(c?.p, 2) || (c.mid && !profile.smooth && !vec(c.mid, 2)))) no(`${what} has a point that is not a number`);
  const n0 = src.length, apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) > 1e-4, C = src.map((c, i) => ({ p: c.p, mid: profile.smooth ? null : c.mid, i })).filter((c, i) => n0 === 1 || apart(c.p, src[(i + 1) % n0].p)), n = C.length, out = { p: [], hard: [], edge: [] }, put = (p, h, e) => { out.p.push([p[0], p[1]]); out.hard.push(h); out.edge.push(e); };
  if (profile.smooth) {
    if (n < 3) no(`${what} needs at least three points for a curve`); const k = 0.4 / 152.4 / TOL, q = C.map((c) => [c.p[0] * k, c.p[1] * k]), S = splineOf({ x1: q[0][0], y1: q[0][1], via: q.slice(1), x2: q[0][0], y2: q[0][1] });      // curve.js keeps within 0.4 mm in its own units: scaled so that is TOL here
    const Q = S.P.map(([x, y]) => [x / k, y / k]), size = Math.max(...Q.map((p) => Math.hypot(p[0] - Q[0][0], p[1] - Q[0][1]))) / 2, off = Math.max(TOL, Math.min(0.25, size / 1500)), turn = (i, j) => Math.abs(turnOf(Math.atan2(S.T[j][1], S.T[j][0]) - Math.atan2(S.T[i][1], S.T[i][0])));
    // it comes in more pieces than are needed: from each point as far on as one flat piece can go. The points it was drawn through all stay
    for (let e = 0; e < n; e++) for (let i = S.at[e]; i < S.at[e + 1];) { put(Q[i], false, C[e].i); let j = i + 1; for (; j < S.at[e + 1]; j++) { const a = Q[i], b = Q[j + 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; let far = turn(i, j + 1) > STEP; for (let q = i + 1; q <= j && !far; q++) far = turn(i, q) > STEP || Math.abs((b[0] - a[0]) * (Q[q][1] - a[1]) - (b[1] - a[1]) * (Q[q][0] - a[0])) / l > off; if (far) break; } i = j; }
  } else {
    const E = C.map((c, i) => { const a = c.p, b = C[(i + 1) % n].p, l = Math.hypot(b[0] - a[0], b[1] - a[1]), off = c.mid ? Math.abs((b[0] - a[0]) * (c.mid[1] - a[1]) - (b[1] - a[1]) * (c.mid[0] - a[0])) / (l || 1) : 0, A = off > 1e-3 ? arcOf(a, c.mid, b) : null, w = Math.atan2(b[1] - a[1], b[0] - a[0]), q = A ? (Math.sign(A.sw) * Math.PI) / 2 : 0; return { a, i: c.i, A, w0: A ? A.t0 + q : w, w1: A ? A.t0 + A.sw + q : w }; });
    if (n < 3 && !E.some((e) => e.A)) no(`${what} needs at least three corners`);
    E.forEach((e, i) => { put(e.a, Math.abs(turnOf(e.w0 - E[(i + n - 1) % n].w1)) > HARD, e.i); if (!e.A) return; const { o, R, t0, sw } = e.A, m = Math.min(720, pieces(sw, R)); for (let k = 1; k < m; k++) put([o[0] + R * Math.cos(t0 + (sw * k) / m), o[1] + R * Math.sin(t0 + (sw * k) / m)], false, e.i); });
  }
  if (out.p.some((p) => !vec(p, 2))) no(`${what} is too large`); return out;
}
// a bigger curve may stand a little further off, up to a quarter of an inch: it looks as round, and does not cost thousands of faces
const fine = (R) => Math.min(STEP, Math.sqrt((8 * Math.max(TOL, Math.min(0.25, R / 1500))) / Math.max(R, 1e-6))), pieces = (sw, R) => 2 * Math.max(1, Math.ceil(Math.abs(sw) / fine(R) / 2 - 1e-9));
const back = (F) => { const n = F.p.length, r = (i) => n - 1 - i; return { p: F.p.map((_, i) => F.p[r(i)]), hard: F.p.map((_, i) => F.hard[r(i)]), edge: F.p.map((_, i) => F.edge[(2 * n - 2 - i) % n]) }; };
// which surface each piece's side is part of: a new one at every real corner
function tagsOf(hard) { const t = []; let id = 0; hard.forEach((h, i) => { if (i && h) id++; t.push(id); }); if (id && !hard[0]) for (let i = 0; i < t.length; i++) if (t[i] === id) t[i] = 0; return t; }
const inside = ([x, y], l) => { let c = false; for (let i = 0, j = l.length - 1; i < l.length; j = i++) if ((l[i][1] > y) !== (l[j][1] > y) && x < ((l[j][0] - l[i][0]) * (y - l[i][1])) / (l[j][1] - l[i][1]) + l[i][0]) c = !c; return c; };
// Do any two edges of these closed loops cross or touch, neighbours apart? Gives the two loops they are on, or null
function clash(loops) {
  const E = []; loops.forEach((l, k) => { const q = l.filter((p, i) => { const r = l[(i + l.length - 1) % l.length]; return Math.hypot(p[0] - r[0], p[1] - r[1]) > 1e-7; }), n = q.length; q.forEach((a, i) => { const b = q[(i + 1) % n]; E.push({ a, b, k, i, n, x0: Math.min(a[0], b[0]), x1: Math.max(a[0], b[0]), y0: Math.min(a[1], b[1]), y1: Math.max(a[1], b[1]) }); }); });
  E.sort((a, b) => a.x0 - b.x0); const side = (a, b, c) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / l; }, z = 1e-7;
  for (let i = 0; i < E.length; i++) { const e = E[i]; for (let j = i + 1; j < E.length && E[j].x0 <= e.x1 + z; j++) {
    const f = E[j]; if (f.y0 > e.y1 + z || f.y1 < e.y0 - z) continue;
    if (e.k === f.k) { const d = (f.i - e.i + e.n) % e.n; if (d === 1 || d === e.n - 1) { const [p, q] = d === 1 ? [e, f] : [f, e], ux = p.b[0] - p.a[0], uy = p.b[1] - p.a[1], wx = q.b[0] - q.a[0], wy = q.b[1] - q.a[1]; if (e.n > 2 && ux * wx + uy * wy < 0 && Math.abs(ux * wy - uy * wx) < 1e-7 * Math.hypot(ux, uy) * Math.hypot(wx, wy)) return [e.k, f.k]; continue; } }
    const s = side(e.a, e.b, f.a), t = side(e.a, e.b, f.b), u = side(f.a, f.b, e.a), v = side(f.a, f.b, e.b); if (Math.min(s, t) <= z && Math.max(s, t) >= -z && Math.min(u, v) <= z && Math.max(u, v) >= -z) return [e.k, f.k];
  } }
  return null;
}
// An outline and its holes, ready: the outline first, anticlockwise (from u to v), holes the other way. c: the middle of its area, before any wave
function ready(profile, holes, wave, axis = false) {
  let O = flat(profile), a = areaOf(O.p); if (Math.abs(a) < 0.01) no(clash([O.p]) ? 'the outline crosses itself' : 'the outline holds no area'); if (clash([O.p])) no('the outline crosses itself');
  const c = middle(O.p, a); if (wave) { O = waved(O, wave, axis); a = areaOf(O.p); if (Math.abs(a) < 0.01 || clash([O.p])) no('the wave is too deep for this outline: it would cross itself. Make it shallower, or use fewer waves'); }
  const H = (holes || []).map((h, i) => { const F = flat(h, holes.length > 1 ? `hole ${i + 1}` : 'the hole'), x = areaOf(F.p); if (Math.abs(x) < 0.01) no('a hole holds no area'); if (clash([F.p])) no('the outline of a hole crosses itself'); return x > 0 ? back(F) : F; }), L = [a < 0 ? back(O) : O, ...H];
  if (H.length) nested(L.map((l) => l.p)); return { loops: L.map((l) => ({ ...l, tag: tagsOf(l.hard) })), c, area: L.reduce((s, l) => s + areaOf(l.p), 0) };
}
function nested(l) { const x = clash(l); if (x) no(x.includes(0) ? 'a hole reaches the edge of the outline' : 'two holes touch each other'); l.slice(1).forEach((h, i) => { if (!inside(h[0], l[0])) no('a hole is outside the outline'); if (l.some((g, j) => j && j !== i + 1 && inside(h[0], g))) no('one hole is inside another'); }); }
function middle(p, A) { const [x0, y0] = p[0]; let x = 0, y = 0; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], k = (a[0] - x0) * (b[1] - y0) - (b[0] - x0) * (a[1] - y0); x += (a[0] + b[0] - 2 * x0) * k; y += (a[1] + b[1] - 2 * y0) * k; } return [x0 + x / (6 * A), y0 + y / (6 * A)]; }
// The outline moved along its own outward normal by amp * sin(2 pi n t + phase), t the share of its length from its first point, in the order it was drawn. Real corners keep both
// their sides at that distance (a mitre), and each side is stretched to reach them
function waved(F, { n, amp, phase }, axis) {
  const P = F.p, N = P.length, out = { p: [], hard: [], edge: [] }, sg = areaOf(P) > 0 ? 1 : -1, l = P.map((p, i) => { const q = P[(i + 1) % N]; return Math.hypot(q[0] - p[0], q[1] - p[1]); }), S = [0]; l.forEach((x, i) => S.push(S[i] + x)); const L = S[N], w = L / n;
  const T = P.map((p, i) => { const q = P[(i + 1) % N]; return [(q[0] - p[0]) / l[i], (q[1] - p[1]) / l[i]]; }), out90 = ([x, y]) => [y * sg, -x * sg], off = (s) => amp * Math.sin((2 * Math.PI * n * s) / L + phase), bend = Math.abs(amp) * ((2 * Math.PI) / w) ** 2, ds = Math.max(w / WAVE, Math.min(w / 12, Math.sqrt((8 * TOL) / bend), 0.17 / bend));
  if (L / ds > 20000) no('there are too many waves to draw'); const first = Math.max(0, F.hard.findIndex((h) => h)), starts = []; for (let k = 0; k < N; k++) { const i = (first + k) % N; if (!k || F.hard[i]) starts.push(k); }
  const both = (a, b) => { const x = a[0] + b[0], y = a[1] + b[1], m = Math.hypot(x, y) || 1; return [x / m, y / m]; };
  starts.forEach((k0, r) => {
    const k1 = starts[r + 1] ?? N, m = k1 - k0, I = (k) => (first + k0 + k) % N, soft = !F.hard[I(0)], run = [0]; for (let k = 0; k < m; k++) run.push(run[k] + l[I(k)]); const R = run[m], s0 = S[I(0)], cnt = Math.max(m, Math.ceil(R / ds - 1e-6));
    const dir = (k) => (k === 0 ? (soft ? both(T[I(N - 1)], T[I(0)]) : T[I(0)]) : k === m ? (soft ? both(T[I(m - 1)], T[I(m)]) : T[I(m - 1)]) : both(T[I(k - 1)], T[I(k)]));
    const slide = (A, B, t) => { const a = out90(A), b = out90(B), c = Math.max(0.15, 1 + a[0] * b[0] + a[1] * b[1]); return ((a[0] + b[0]) * t[0] + (a[1] + b[1]) * t[1]) / c; }, kA = soft ? 0 : slide(T[I(N - 1)], T[I(0)], T[I(0)]), kB = soft ? 0 : slide(T[I(m - 1)], T[I(m)], T[I(m - 1)]);
    for (let q = 0, k = 0; q < cnt; q++) { const s = (R * q) / cnt; while (k < m - 1 && run[k + 1] <= s) k++; const f = (s - run[k]) / (run[k + 1] - run[k]), a = P[I(k)], b = P[I(k + 1)], d0 = dir(k), d1 = dir(k + 1), t = both([d0[0] * (1 - f), d0[1] * (1 - f)], [d1[0] * f, d1[1] * f]), o = out90(t), h = off(s0 + s), g = h * lerp(kA, kB, s / R), z = [lerp(a[0], b[0], f) + o[0] * h + t[0] * g, lerp(a[1], b[1], f) + o[1] * h + t[1] * g];
      if (axis && Math.abs(lerp(a[0], b[0], f)) < 1e-4) z[0] = 0; out.p.push(z); out.hard.push(!q && !soft); out.edge.push(F.edge[I(k)]); }
  });
  return out;
}
const waveOf = (w) => { if (!w) return null; const n = w.n ?? 0, amp = w.amp ?? 0, phase = w.phase ?? 0; if (![n, amp, phase].every(num)) no('the wave has a number missing'); if (n < 0 || Math.abs(n - Math.round(n)) > 1e-6) no('a wave goes round the outline a whole number of times'); return n && Math.abs(amp) > 1e-6 ? { n: Math.round(n), amp, phase: phase * RAD } : null; };
// an outline as points, for drawing: [[a, b]...] in the order it was drawn, the wave on it if there is one. Empty if it cannot be drawn. Each point has edge and hard
export function outlineOf(profile, wave) { try { let F = flat(profile); const w = waveOf(wave); if (w) F = waved(F, w, false); return F.p.map((p, i) => Object.assign(p, { edge: F.edge[i], hard: F.hard[i] })); } catch (e) { if (e instanceof Say) return []; throw e; } }

// ---------- building a mesh ----------
// put(point) gives its number; surf(what) gives a surface's number, the same for the same words
function builder() {
  const v = [], t = [], faces = {}, by = new Map(); let n = 0;
  const surf = (k, ring = 0, edge = null, part = 0, tag = 0, step = 0) => { const key = `${k},${ring},${part},${tag},${step}`; if (!by.has(key)) { by.set(key, n); faces[n++] = { k, ring, edge, part, ...(step ? { step } : {}) }; } return by.get(key); }, tri = (a, b, c, s) => { if (a === b || b === c || c === a) return; const T = [a, b, c]; T.s = s; t.push(T); };
  const put = (p) => { if (v.length > MOST) no('this has too many small faces to draw. Use fewer waves, less twist or a shorter path'); return v.push(p) - 1; }, far = (i, j) => { const a = v[i], b = v[j]; return (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2; };
  // the skin between two rings of point numbers, the shorter way across each piece. S[i]: its surface
  const skin = (A, B, S) => { const m = A.length; for (let i = 0; i < m; i++) { const j = (i + 1) % m; if (far(A[i], B[j]) <= far(A[j], B[i]) + 1e-9) { tri(A[i], A[j], B[j], S[i]); tri(A[i], B[j], B[i], S[i]); } else { tri(A[i], A[j], B[i], S[i]); tri(A[j], B[j], B[i], S[i]); } } };
  const cap = (T, idx, s, up) => { for (const [a, b, c] of T) if (up) tri(idx[a], idx[b], idx[c], s); else tri(idx[a], idx[c], idx[b], s); };
  // checked: every number a number, closed, facing outwards. Measured from one of its own points, so that far from the origin nothing is lost
  const done = () => { if (v.some((p) => !vec(p, 3))) no('it is too large, or a number in it is not a number'); const m = { v, t, faces }; if (!closed(m)) no('its surface could not be closed'); const V = bulk(m), size = boxOf(m), big = Math.max(...size.hi.map((x, i) => x - size.lo[i])); if (Math.abs(V) < Math.max(1e-6, big ** 3 * 1e-12)) no('it holds no volume'); if (V < 0) turned(m); return m; };
  return { v, t, faces, put, surf, skin, cap, done };
}
const turned = (m) => { m.t = m.t.map((q) => { const r = [q[0], q[2], q[1]]; r.s = q.s; return r; }); return m; };
function bulk(m) { const o = m.v[0] || [0, 0, 0]; let s = 0; for (const [i, j, k] of m.t) { const a = m.v[i], b = m.v[j], c = m.v[k], ax = a[0] - o[0], ay = a[1] - o[1], az = a[2] - o[2], bx = b[0] - o[0], by = b[1] - o[1], bz = b[2] - o[2], cx = c[0] - o[0], cy = c[1] - o[1], cz = c[2] - o[2]; s += ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx); } return s / 6; }
export function boxOf(m) { const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; for (const p of m.v) for (let k = 0; k < 3; k++) { if (p[k] < lo[k]) lo[k] = p[k]; if (p[k] > hi[k]) hi[k] = p[k]; } return { lo, hi }; }
// an end, as triangles between point numbers counted through all its loops
function lid(loops) { let n = 0; const L = loops.map((p) => p.map(([x, y]) => [x, y, n++])), T = triangulate(L[0], L.slice(1)); return T || no('an end of it could not be closed'); }
const surfaces = (b, loops, part) => loops.map((l, h) => l.p.map((_, i) => b.surf('side', h, l.edge[l.tag.indexOf(l.tag[i])] ?? l.edge[i], part, l.tag[i])));

// ---------- the four ways to make one ----------
// A side that twists is not flat. Where the outline turns by step (radians) from one ring to the next, its edges are cut into pieces, so that none stands off the true
// surface by more than a quarter of an inch, or less on a small or a thin one
function divide(R, step, grow = 1) {
  const P = R.loops[0].p, c = R.c, size = Math.max(...P.map((p) => Math.hypot(p[0] - c[0], p[1] - c[1]))), round = P.reduce((s, p, i) => s + Math.hypot(P[(i + 1) % P.length][0] - p[0], P[(i + 1) % P.length][1] - p[1]), 0), slack = Math.max(0.005, Math.min(0.25, size * 0.006, (0.012 * R.area) / round));
  R.loops = R.loops.map((l) => { const o = { p: [], hard: [], edge: [], tag: [] }; l.p.forEach((a, i) => { const q = l.p[(i + 1) % l.p.length], n = Math.min(60, Math.max(1, Math.ceil((Math.hypot(q[0] - a[0], q[1] - a[1]) * grow * step) / (4 * slack)))); for (let k = 0; k < n; k++) { o.p.push([lerp(a[0], q[0], k / n), lerp(a[1], q[1], k / n)]); o.hard.push(!k && l.hard[i]); o.edge.push(l.edge[i]); o.tag.push(l.tag[i]); } }); return o; });
}
const grown = (k) => { if (!num(k) || k < 0) no('a size cannot be less than nothing'); return k; };
// Every edge leans in at a pitch until the sides meet (slope.js does that, on the outline as flat points). over: eaves past the outline, going on down, so that each slope passes over
// the drawn outline at the plane it was drawn on. by: { [edge of the outline]: how that side goes up, if not like the rest: sideOf in slope.js }
function slope(sh, wave) {
  const { pitch, by, thick = 0, over = 0, rake } = sh.slope, P = planeOf(sh.at), fit = (x) => num(x) && Math.abs(x) <= 1200; if (!fit(pitch)) no('the slope needs a pitch: how far it rises in 12'); if ([thick, over, rake ?? 0].some((x) => !num(x) || x < 0)) no('the eaves and the thickness cannot be less than nothing');
  if (sh.taper != null && sh.taper !== 1 || sh.twist) no('a slope cannot also taper or twist'); for (const x of Object.values(by || {})) { const say = sideSay(x); if (say) no(say); }
  // the outline put right where it was stored a hair off: its curves back on their circles, its straight sides in line. The first of these that closes is the roof
  const Q = ready(sh.profile, sh.holes, wave).loops, drawn = [sh.profile, ...(sh.holes || [])].some((q) => q.smooth || q.pts.some((c) => c.mid)) || wave, P0 = Q.map((l) => l.p), B = P0.map(rounded), bent = B.some((p, i) => p !== P0[i]);
  let m = null; for (const f of bent ? [() => B, () => trued(B), () => trued(P0), () => null] : [() => (drawn ? null : trued(P0))]) { const T = f(), x = laid(sh.slope, T ? Q.map((l, i) => ({ ...l, p: T[i] })) : Q, thick); if (!m || !x.say) m = x; if (!x.say) break; } if (m.say) no(m.say);
  // The sides over one curved wall are one curved surface, above, below and round its rim (loft.js, oneSurface). A curve drawn as one says so itself; one that comes from a wall is told by its many small turns
  const alike = (k, r) => (i, j) => { const f = (x) => JSON.stringify({ ...sideOf(sh.slope, sideKey(k, r.edge[x])) }); return m.plane || r.edge[i] === r.edge[j] || f(i) === f(j); }, ways = m.R.map((r) => r.p.map((a, i) => { const b = r.p[(i + 1) % r.p.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); return l > 1e-9 ? [(b[0] - a[0]) / l, (b[1] - a[1]) / l] : a.d || [0, 0]; }));
  const bends = m.R.map((r, k) => { const C = curves(r.p, alike(k, r)); return r.p.map((_, i) => (r.tag && r.tag.indexOf(r.tag[i]) !== r.tag.lastIndexOf(r.tag[i]) ? { of: `${k}~${r.tag[i]}`, d: ways[k][i] } : C[i] == null ? null : { of: `${k}:${C[i]}`, d: ways[k][i] })); });
  const rimAt = (t) => { const [a, b] = [m.v[t[0]], m.v[t.find((i) => Math.hypot(m.v[i][0] - m.v[t[0]][0], m.v[i][1] - m.v[t[0]][1]) > 1e-6) ?? t[1]]], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (!(l > 1e-6)) return null; const x = (a[0] + b[0]) / 2, y = (a[1] + b[1]) / 2; let best = null; m.L.forEach((L, k) => { if (bends[k].some((q) => q)) L.forEach((p, i) => { const q = L[(i + 1) % L.length], d = ways[k][i], s = (x - p[0]) * d[0] + (y - p[1]) * d[1], e = Math.abs((x - p[0]) * d[1] - (y - p[1]) * d[0]); if (bends[k][i] && e < 0.02 && s > -0.01 && s < Math.hypot(q[0] - p[0], q[1] - p[1]) + 0.01 && Math.abs(((b[0] - a[0]) * d[1] - (b[1] - a[1]) * d[0]) / l) < 1e-3 && (!best || e < best.e)) best = { e, b: bends[k][i] }; }); }); return best?.b || null; };
  // slope.js counts its sides through all the loops. Here a side is known by its loop, its edge and which of its pitches it is
  const at = m.L.flatMap((l, k) => l.map((_, i) => [k, i])), b = builder(), idx = m.v.map(([x, y, z]) => b.put(inPlane(P, x, y, z + m.z)));
  for (const t of m.t) { const q = t.map((i) => idx[i]); if (t.s >= 10 && t.s < 2e5) { const under = t.s >= 1e5, { e, step } = m.sides[(under ? t.s - 1e5 : t.s) - 10], [k, i] = at[e]; q.s = b.surf('side', k, m.R[k].edge[i], under ? 1 : 0, m.R[k].tag[i], m.step(k, i, step)); if (bends[k][i]) b.faces[q.s].bend ||= bends[k][i]; } else { q.s = t.s ? b.surf('side', 0, null, 2, t.s) : b.surf('near'); if (t.s && b.faces[q.s].bend === undefined) { const g = rimAt(t); if (g) b.faces[q.s].bend = g; } } b.t.push(q); }
  const M = b.done(); if (m.short) M.short = true; if (m.rise) M.rise = m.rise; if (m.plane) M.plane = true; return M;      // short: its eaves had no room somewhere
}
// How far in the outside stands at each height of a pulled shape whose sides lean or whose edges are round: [[inches in, share of the height]...], from the near end to the far one.
// edge: { near, far: the radius of the edge at that end, lean: how far in the near end stands (less than nothing: the far one) }
function sideLine(h, { near = 0, far = 0, lean = 0 }) {
  const H = Math.abs(h), a = [Math.max(0, lean), 0], b = [Math.max(0, -lean), H], l = Math.hypot(b[0] - a[0], H), u = [(b[0] - a[0]) / l, H / l];
  // a corner between the side and the level face at an end: from where the round leaves the side to where it reaches the face
  const round = (c, w, r) => { if (!(r > 0)) return { t: 0, L: [c] }; const g = Math.acos(clampOne(w[0])), t = r / Math.tan(g / 2), p = [c[0] + w[0] * t, c[1] + w[1] * t], q = [c[0] + t, c[1]], o = [q[0], c[1] + Math.sign(w[1]) * r], A = Math.atan2(p[1] - o[1], p[0] - o[0]), s = turnOf(Math.atan2(q[1] - o[1], q[0] - o[0]) - A), n = Math.max(2, Math.ceil(Math.abs(s) / (15 * RAD) - 1e-9)); return { t, L: Array.from({ length: n + 1 }, (_, i) => (i === 0 ? p : i === n ? q : [o[0] + r * Math.cos(A + (s * i) / n), o[1] + r * Math.sin(A + (s * i) / n)])) }; };
  const N = round(a, u, near), F = round(b, [-u[0], -u[1]], far); if (N.t + F.t > l + 1e-6) no(`edges this round do not fit in a side ${Math.round(l * 10) / 10} in high`);
  const out = []; for (const [d, z] of [...N.L.reverse(), ...F.L]) if (!out.length || Math.hypot(d - out.at(-1)[0], z / H - out.at(-1)[1]) > 1e-6) out.push([d, z / H]); return out;
}
const clampOne = (x) => Math.max(-1, Math.min(1, x));
// an outline moved in by d all round, corner for corner, so that every ring has the same corners. It says so where a side would be gone
function movedIn(L, d) {
  if (Math.abs(d) < 1e-9) return L; const n = L.length, s = Math.sign(areaOf(L)) || 1, E = L.map((a, i) => { const b = L[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; });
  const out = L.map((p, i) => { const e = E[(i + n - 1) % n], f = E[i], k = 1 + e[0] * f[0] + e[1] * f[1]; if (k < 0.05) no('a corner is too sharp for an edge like this'); return [p[0] + (s * d * -(e[1] + f[1])) / k, p[1] + (s * d * (e[0] + f[0])) / k]; });
  if (out.some((p, i) => { const q = out[(i + 1) % n]; return (q[0] - p[0]) * E[i][0] + (q[1] - p[1]) * E[i][1] < 1e-6; })) no('the outline has a corner or a side too small for an edge this round'); return out;
}
function edged(sh, wave) {
  const h = sh.h, P = planeOf(sh.at); if (!num(h) || Math.abs(h) < 0.02) no('it has no height'); const R = ready(sh.profile, sh.holes, wave), b = builder(), S = surfaces(b, R.loops, 0), Z = sideLine(h, sh.edge); let was = null;
  Z.forEach(([d, t], r) => {
    const loops = R.loops.map((l, i) => (i ? l.p : movedIn(l.p, d))); if (d > 1e-9 && clash(loops)) no('the edge would run into itself or into a hole. Make it less round'); const ring = loops.map((l) => l.map(([x, y]) => b.put(inPlane(P, x, y, h * t))));
    if (was) ring.forEach((q, i) => b.skin(was[i], q, S[i])); if (!r) b.cap(lid(loops), ring.flat(), b.surf('near'), false); if (r === Z.length - 1) b.cap(lid(loops), ring.flat(), b.surf('far'), true); was = ring;
  });
  return b.done();
}
function extrude(sh, wave) {
  if (sh.slope) return slope(sh, wave); if (sh.hollow) return hollowed(sh, wave); if (raised(sh.profile)) return bent(sh, wave); if (sh.edge) return edged(sh, wave);
  const h = sh.h, P = planeOf(sh.at), k1 = grown(sh.taper ?? 1), tw = sh.twist ?? 0; if (!num(h)) no('it has no height yet'); if (Math.abs(h) < 0.02) no('it has no height'); if (!num(tw) || Math.abs(tw) > 7200) no('the twist is not a number it can have');
  const R = ready(sh.profile, sh.holes, wave), c = R.c, size = Math.max(...R.loops[0].p.map((p) => Math.hypot(p[0] - c[0], p[1] - c[1]))), tip = k1 * size < 0.002, m = Math.max(1, Math.ceil(Math.abs(tw) / 5 - 1e-9));
  if (tw) divide(R, (Math.abs(tw) * RAD) / m, Math.max(1, k1));
  const b = builder(), S = surfaces(b, R.loops, 0), T = lid(R.loops.map((l) => l.p)); let was = null;
  for (let r = 0; r <= m; r++) {
    const t = r / m, k = lerp(1, k1, t), a = tw * RAD * t, C = Math.cos(a) * k, D = Math.sin(a) * k, end = r === m && tip, ring = R.loops.map((l) => { if (end) { const q = b.put(inPlane(P, c[0], c[1], h)); return l.p.map(() => q); } return l.p.map(([x, y]) => b.put(inPlane(P, c[0] + (x - c[0]) * C - (y - c[1]) * D, c[1] + (x - c[0]) * D + (y - c[1]) * C, h * t))); });
    if (was) ring.forEach((q, i) => b.skin(was[i], q, S[i])); else b.cap(T, ring.flat(), b.surf('near'), false); if (r === m && !tip) b.cap(T, ring.flat(), b.surf('far'), true); was = ring;
  }
  return b.done();
}

// ---------- corners pulled up or down ----------
// A corner of the outline may carry up: how much further than the rest the far end goes there, and low: the same at the drawn end, both along the pull (29 Dec 2026). The edges between two corners stay straight and
// the sides stay flat; the end between them bends. With four straight sides it is the surface that straight boards laid across it make, in both directions (a hyperbolic paraboloid), so it can be built of them.
// With any other outline it is the smooth surface the edges ask for (mean value coordinates, Floater 2003): flat where the corners lie in one plane, and never folded
export const raised = (P) => !!P?.pts?.some((c) => c.up || c.low);
function overEdge(P, key, F) {      // the height at any point inside, from those at the corners. F: the outline as short straight pieces
  const n = F.p.length, C = P.pts, at = C.map((c) => { let j = 0, d = Infinity; F.p.forEach((p, i) => { const l = Math.hypot(p[0] - c.p[0], p[1] - c.p[1]); if (l < d) { d = l; j = i; } }); return j; }), mark = new Map(at.map((j, i) => [j, C[i][key] || 0])), stops = [...mark.keys()].sort((a, b) => a - b), H = new Array(n);
  stops.forEach((a, q) => { const b = stops[(q + 1) % stops.length], m = (b - a + n) % n || n, l = [0]; for (let k = 0; k < m; k++) { const x = F.p[(a + k) % n], y = F.p[(a + k + 1) % n]; l.push(l[k] + Math.hypot(y[0] - x[0], y[1] - x[1])); } for (let k = 0; k < m; k++) H[(a + k) % n] = lerp(mark.get(a), mark.get(b), l[k] / l[m]); });
  if (H.every((h) => Math.abs(h) < 1e-9)) return { H, of: () => 0 };
  const Q = C.length === 4 && !P.smooth && C.every((c) => !c.mid) && C.map((c) => c.p), way = Q && Q.map((a, i) => { const b = Q[(i + 1) % 4], c = Q[(i + 2) % 4]; return Math.sign((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0])); });
  if (Q && way[0] && way.every((w) => w === way[0])) {
    const [a, b, c, d] = Q, h = C.map((x) => x[key] || 0), u = [b[0] - a[0], b[1] - a[1]], v = [d[0] - a[0], d[1] - a[1]], w = [a[0] - b[0] + c[0] - d[0], a[1] - b[1] + c[1] - d[1]];
    return { H, of: ([x, y]) => { let s = 0.5, t = 0.5; for (let k = 0; k < 30; k++) { const ex = a[0] + s * u[0] + t * v[0] + s * t * w[0] - x, ey = a[1] + s * u[1] + t * v[1] + s * t * w[1] - y, A = u[0] + t * w[0], B = v[0] + s * w[0], D = u[1] + t * w[1], E = v[1] + s * w[1], J = A * E - B * D; if (Math.abs(J) < 1e-12) break; const ds = (ex * E - ey * B) / J, dt = (A * ey - D * ex) / J; s = Math.max(-0.2, Math.min(1.2, s - ds)); t = Math.max(-0.2, Math.min(1.2, t - dt)); if (Math.abs(ds) + Math.abs(dt) < 1e-12) break; } return h[0] * (1 - s) * (1 - t) + h[1] * s * (1 - t) + h[2] * s * t + h[3] * (1 - s) * t; } };
  }
  return { H, of: ([x, y]) => {
    const D = F.p.map((p) => [p[0] - x, p[1] - y]), R = D.map((d) => Math.hypot(d[0], d[1])), hit = R.findIndex((q) => q < 1e-7); if (hit >= 0) return H[hit]; const T = new Array(n);
    for (let i = 0; i < n; i++) { const j = (i + 1) % n, k = D[i][0] * D[j][1] - D[i][1] * D[j][0], q = D[i][0] * D[j][0] + D[i][1] * D[j][1]; if (Math.abs(k) < 1e-9 * R[i] * R[j] && q < 0) return (H[i] * R[j] + H[j] * R[i]) / (R[i] + R[j]); T[i] = k ? (R[i] * R[j] - q) / k : 0; }
    let sum = 0, W = 0; for (let i = 0; i < n; i++) { const w = (T[(i + n - 1) % n] + T[i]) / R[i]; W += w; sum += w * H[i]; } return sum / W; } };
}
const LOW = 0.02;      // how much has to be left between the two ends, at the thinnest place
function bent(sh, wave) {
  const h = sh.h, P = planeOf(sh.at), k1 = grown(sh.taper ?? 1), tw = sh.twist ?? 0; if (wave) no('a shape with a corner pulled up cannot also have a wave'); if (!num(h)) no('it has no height yet'); if (Math.abs(h) < 0.02) no('it has no height'); if (!num(tw) || Math.abs(tw) > 7200) no('the twist is not a number it can have'); if (sh.profile.pts.some((c) => !num(c.up ?? 0) || !num(c.low ?? 0))) no('a corner has no height');
  const R = ready(sh.profile, sh.holes, null), c = R.c, size = Math.max(...R.loops[0].p.map((p) => Math.hypot(p[0] - c[0], p[1] - c[1]))), m = Math.max(1, Math.ceil(Math.abs(tw) / 5 - 1e-9)); if (k1 * size < 0.002) no('a shape that ends in a point cannot have a corner pulled up there'); if (tw) divide(R, (Math.abs(tw) * RAD) / m, Math.max(1, k1));
  const up = overEdge(sh.profile, 'up', R.loops[0]), low = overEdge(sh.profile, 'low', R.loops[0]); let V = R.loops.flatMap((l, k) => l.p.map((p, i) => ({ p, out: !k, u: k ? up.of(p) : up.H[i], d: k ? low.of(p) : low.H[i] }))), T = lid(R.loops.map((l) => l.p)), n0 = 0, loops = R.loops.map((l) => ({ ...l, i: l.p.map(() => n0++) }));
  // both ends are cut into smaller pieces, all alike, until none stands further off the true surface than an eighth of an inch (less on a small thing), or there are very many
  const fine = Math.max(0.01, Math.min(COARSE ? 1 : 0.12, size * 0.002)), rim = new Set(loops[0].i.map((a, i, L) => { const b = L[(i + 1) % L.length]; return a < b ? `${a},${b}` : `${b},${a}`; }));
  for (let r = 0; r < 6 && T.length < (COARSE ? 600 : 2300); r++) {
    const mids = new Map(), add_ = []; let off = 0; const mid = (a, b) => { const k = a < b ? `${a},${b}` : `${b},${a}`; if (mids.has(k)) return mids.get(k); const A = V[a], B = V[b], p = [(A.p[0] + B.p[0]) / 2, (A.p[1] + B.p[1]) / 2], u = (A.u + B.u) / 2, d = (A.d + B.d) / 2, on = rim.has(k), q = { p, u: on ? u : up.of(p), d: on ? d : low.of(p) }; off = Math.max(off, Math.abs(q.u - u), Math.abs(q.d - d)); const i = V.length + add_.push(q) - 1; mids.set(k, i); return i; };
    const N = T.flatMap(([a, b, e]) => { const x = mid(a, b), y = mid(b, e), z = mid(e, a); return [[a, x, z], [x, b, y], [z, y, e], [x, y, z]]; }); if (off < fine) break;
    const was = new Set(rim); rim.clear(); V = V.concat(add_); T = N; loops = loops.map((l, k) => { const o = { ...l, i: [], p: [], hard: [], edge: [], tag: [] }; l.i.forEach((a, i) => { const b = l.i[(i + 1) % l.i.length], key = a < b ? `${a},${b}` : `${b},${a}`, x = mids.get(key); for (const [q, hard] of [[a, l.hard[i]], [x, false]]) { o.i.push(q); o.p.push(V[q].p); o.hard.push(hard); o.edge.push(l.edge[i]); o.tag.push(l.tag[i]); } }); if (!k) o.i.forEach((a, i) => { const b = o.i[(i + 1) % o.i.length]; rim.add(a < b ? `${a},${b}` : `${b},${a}`); }); return o; });
  }
  const g = Math.sign(h); if (V.some((q) => (h + q.u - q.d) * g < LOW)) no(raisedSay);
  const b = builder(), S = surfaces(b, loops, 0), place = (q, t) => { const k = lerp(1, k1, t), a = tw * RAD * t, C = Math.cos(a) * k, D = Math.sin(a) * k, x = q.p[0] - c[0], y = q.p[1] - c[1]; return b.put(inPlane(P, c[0] + x * C - y * D, c[1] + x * D + y * C, lerp(q.d, h + q.u, t))); }; let was = null;
  const near = V.map((q) => place(q, 0)), far = V.map((q) => place(q, 1)); for (let r = 0; r <= m; r++) { const ring = loops.map((l) => l.i.map((i) => (r === 0 ? near[i] : r === m ? far[i] : place(V[i], r / m)))); if (was) ring.forEach((q, i) => b.skin(was[i], q, S[i])); was = ring; }
  const ends = [b.surf('near'), b.surf('far')]; for (const s of ends) b.faces[s].wave = true; b.cap(T, near, ends[0], false); b.cap(T, far, ends[1], true); return b.done();
}
const raisedSay = 'a corner is pulled so far that the two ends would meet. Leave some height there';

// ---------- a shell ----------
// hollow: { t }: only a skin t thick is left along the outline, measured inwards, and what it goes over is open (28 Dec 2026). An edge whose corner says open: true has no skin: the ground under a vault, or a
// side where walls stand. part: 'in' gives the room inside instead and 'whole' all of it, both a hair longer at each end; carve.js makes from them what is taken off the walls and floors that reach through the skin
const FREE = 0.02, ROOMY = 1;      // the room is longer than the whole at each end, or the whole would keep a skin over its own open ends
function skinOf(F, src, t) {      // the outline, anticlockwise -> { band, room }: rings, holes the other way round
  const n = F.p.length, open = (i) => !!src[F.edge[i]]?.open, D = F.p.map((a, i) => { const b = F.p[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; }), S = [];
  if (D.every((_, i) => open(i))) no('a shell needs a side that is not open');
  // beside an open edge the inner face goes on until it meets that edge; where the two run on in one line it ends square
  const on = (i, j) => { if (!open(j)) return 0; const w = Math.PI - turnOf(Math.atan2(D[j][1], D[j][0]) - Math.atan2(D[i][1], D[i][0])) * (j === (i + 1) % n ? 1 : -1); return w > Math.PI / 2 && w < 0.9 * Math.PI ? -t / Math.tan(w) : 0; };
  F.p.forEach((a, i) => { if (open(i)) return; const j = (i + 1) % n, h = (i + n - 1) % n, b = F.p[j], [x, y] = D[i], s = on(i, h), e = on(i, j), A = [a[0] - x * s, a[1] - y * s], B = [b[0] + x * e, b[1] + y * e]; S.push([[A[0] + y * t, A[1] - x * t], [B[0] + y * t, B[1] - x * t], [B[0] - y * t, B[1] + x * t], [A[0] - y * t, A[1] + x * t]]); if (!open(h) && D[h][0] * y - D[h][1] * x < -1e-6) S.push(Array.from({ length: 96 }, (_, k) => [a[0] + t * Math.cos((k * Math.PI) / 48), a[1] + t * Math.sin((k * Math.PI) / 48)])); });
  // the room goes on a hand's width past an open edge, so that what stands exactly on that line is inside it and not on it
  const past = F.p.flatMap((a, i) => { if (!open(i)) return []; const b = F.p[(i + 1) % n], [x, y] = D[i], w = 2; return [[a, [a[0] + y * w, a[1] - x * w], [b[0] + y * w, b[1] - x * w], b]]; }), skin = FL.union(S); return { band: FL.intersect([F.p], skin), room: FL.difference([F.p], skin), past };
}
function hollowed(sh, wave) {
  const { t, part } = sh.hollow, h = sh.h; if (!FL.READY) no('a shell needs the part of Stroom that cuts solids, and it could not be loaded'); if (!num(t) || t < 0.1) no('a shell needs a thickness'); if (!num(h)) no('it has no height yet'); if (Math.abs(h) < 0.02) no('it has no height'); if (sh.holes?.length || (sh.taper ?? 1) !== 1 || sh.twist || raised(sh.profile)) no('a shell cannot also have holes, taper, twist or a corner pulled up. Cut into it instead');
  const R = ready(sh.profile, null, wave), F = R.loops[0], { band, room, past } = skinOf(F, sh.profile.pts, t); if (!room.length) no('it is too thick: nothing is left open inside'); if (part === 'whole') return prism(sh, [{ ...R, ex: FREE }]);
  // which face each piece belongs to: the outline's own, the one t inside it, or an end of the skin. A curve stays one face on both sides
  const n = F.p.length, near = (m) => { let best = null; for (let i = 0; i < n; i++) { const a = F.p[i], b = F.p[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, x = (b[0] - a[0]) / l, y = (b[1] - a[1]) / l, s = (m[0] - a[0]) * x + (m[1] - a[1]) * y, d = Math.abs((m[1] - a[1]) * x - (m[0] - a[0]) * y); if (s < -t || s > l + t) continue; for (const [k, w] of [[0, d], [1, Math.abs(d - t)]]) if (!best || w < best.w) best = { i, k, w }; } return best; };
  const loop = (p) => { const q = p.map((a, i) => { const b = p[(i + 1) % p.length], m = near([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]); return m && m.w < 0.1 ? { of: `${m.k}:${F.tag[m.i]}`, e: F.edge[m.i] } : { of: `end${i}`, e: null }; }), d = p.map((a, i) => { const b = p[(i + 1) % p.length]; return Math.atan2(b[1] - a[1], b[0] - a[0]); }), hard = p.map((_, i) => q[i].of !== q[(i + p.length - 1) % p.length].of || Math.abs(turnOf(d[i] - d[(i + p.length - 1) % p.length])) > 20 * RAD); return { p, hard, edge: q.map((x) => x.e), tag: tagsOf(hard) }; };
  const L = part === 'in' ? FL.union([...room, ...past]) : band, out = L.filter((r) => areaOf(r) > 0).map((r) => ({ loops: [loop(r), ...L.filter((q) => areaOf(q) < 0 && inside(q[0], r)).map(loop)], c: R.c, ex: part ? ROOMY : 0 })); return prism(sh, out);
}
function prism(sh, L) {
  const P = planeOf(sh.at), up = Math.sign(sh.h), M = L.map((R) => { const b = builder(), S = surfaces(b, R.loops, 0), T = lid(R.loops.map((l) => l.p)), at = (d) => R.loops.map((l) => l.p.map(([x, y]) => b.put(inPlane(P, x, y, d)))), A = at(-up * R.ex), B = at(sh.h + up * R.ex); b.cap(T, A.flat(), b.surf('near'), false); A.forEach((q, i) => b.skin(q, B[i], S[i])); b.cap(T, B.flat(), b.surf('far'), true); return b.done(); }); return M.length > 1 ? gather(M.map((mesh) => ({ mesh, tell: {} }))) : M[0];
}

// An outline for loft.js: its real corners, and the points of its curves marked soft. An outline that is smooth all round has nowhere to begin: it is given places that
// face the corners of the outline with the most of them (a circle meets a square at its diagonals)
function starts(F, lead) {
  const n = F.p.length, soft = (p, i) => ({ p, soft: !F.hard[i] }); if (F.hard.some((x) => x)) return F.p.map(soft);
  const B = (q) => { let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const [x, y] of q) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); } return (p) => [(2 * p[0] - x0 - x1) / (x1 - x0), (2 * p[1] - y0 - y1) / (y1 - y0)]; }, N = B(F.p), Q = F.p.map(N);
  const near = (w) => { let j = 0, lo = Infinity; Q.forEach((q, i) => { const d = Math.abs(turnOf(Math.atan2(q[1], q[0]) - w)); if (d < lo) { lo = d; j = i; } }); return j; };
  const M = B(lead.p), W = lead.p.filter((_, i) => lead.hard[i]).map(M).map(([x, y]) => Math.atan2(y, x)), at = [];
  for (const w of W) { const c = Math.cos(w), s = Math.sin(w), hit = []; Q.forEach((a, i) => { const q = Q[(i + 1) % n], da = c * a[1] - s * a[0], db = c * q[1] - s * q[0]; if (da > 1e-12 || db <= 1e-12 || !(db - da > 0)) return; const f = -da / (db - da); if (c * lerp(a[0], q[0], f) + s * lerp(a[1], q[1], f) > 0) hit.push(i + Math.min(0.999999, f)); }); if (hit.length !== 1) { at.length = 0; break; } at.push(hit[0]); }
  const turns = at.filter((x, i) => at[(i + 1) % at.length] <= x).length; if (at.length !== W.length || (at.length > 1 && turns !== 1)) { const j = near(W[0]); return F.p.map((p, i) => ({ p, soft: i !== j })); }
  const out = []; for (let i = 0; i < n; i++) {
    const here = at.filter((x) => Math.floor(x) === i).map((x) => x - i).sort((x, y) => x - y), a = F.p[i]; if (!here.length || here[0] > 0.02) out.push({ p: a, soft: true });
    for (const f of here) out.push({ p: f <= 0.02 ? a : onCurve(F, i, f) });
  }
  return out;
}
// the place a share f along piece i of a smooth outline: on the curve, not on the flat piece, so moved out by what an arc through its ends stands off it there
function onCurve(F, i, f) {
  const n = F.p.length, a = F.p[i], q = F.p[(i + 1) % n], z = F.p[(i + n - 1) % n], y = F.p[(i + 2) % n], g = Math.hypot(q[0] - a[0], q[1] - a[1]), th = (p, r) => Math.atan2(r[1] - p[1], r[0] - p[0]), bend = (turnOf(th(a, q) - th(z, a)) + turnOf(th(q, y) - th(a, q))) / 2, h = (g * f * (1 - f) * bend) / 2, e = [(q[1] - a[1]) / g, -(q[0] - a[0]) / g];
  return [lerp(a[0], q[0], f) + e[0] * h, lerp(a[1], q[1], f) + e[1] * h];
}
// Outlines that are all smooth all round have no corner to go by. Each is begun where, gone round by its length, it lies nearest to the one before it: that goes by the outlines
// alone, so a loft turned or mirrored is the same loft
function aligned(Fs) {
  const N = 96, about = (F) => { const c = middle(F.p, areaOf(F.p)), n = F.p.length, S = [0]; F.p.forEach((p, i) => { const q = F.p[(i + 1) % n]; S.push(S[i] + Math.hypot(q[0] - p[0], q[1] - p[1])); }); return { F, n, S, at(u) { const s = (((u % 1) + 1) % 1) * S[n]; let a = 0, b = n; while (b - a > 1) { const m = (a + b) >> 1; if (S[m] <= s) a = m; else b = m; } return [a, (s - S[a]) / (S[a + 1] - S[a] || 1)]; }, p(u) { const [i, f] = this.at(u), a = F.p[i], q = F.p[(i + 1) % n]; return [lerp(a[0], q[0], f) - c[0], lerp(a[1], q[1], f) - c[1]]; } }; };
  let was = null; return Fs.map((F) => {
    if (!F) return null; const G = about(F); let go = 0;
    if (was) { const A = Array.from({ length: N }, (_, k) => was.G.p(was.go + k / N)), sum = (g) => A.reduce((s, a, k) => { const b = G.p(g + k / N); return s + a[0] * b[0] + a[1] * b[1]; }, 0); let hi = -Infinity; for (let k = 0; k < N; k++) { const x = sum(k / N); if (x > hi) { hi = x; go = k / N; } } let a = go - 1 / N, b = go + 1 / N; for (let r = 0; r < 24; r++) { const x = a + (b - a) / 3, y = b - (b - a) / 3; if (sum(x) < sum(y)) a = x; else b = y; } go = (a + b) / 2; }
    was = { G, go }; const [i, f] = G.at(go), out = [], n = G.n; if (f > 0.02 && f < 0.98) out.push({ p: onCurve(F, i, f) }); const j = f < 0.02 ? i : i + 1; for (let k = 0; k < n; k++) out.push({ p: F.p[(j + k) % n], soft: out.length > 0 }); return out;
  });
}
const WHY = { 'two outlines are at the same depth': 'two outlines are at the same height. Move one of them', 'an outline crosses itself or has no area': 'an outline between two of them would cross itself or shrink to nothing' };
function lofted(sh, wave) {
  const P = planeOf(sh.at), more = sh.sections; if (!Array.isArray(more) || !more.length) no('a loft needs at least two outlines'); if (more.some((s) => !num(s?.d))) no('an outline has no height');
  const S = [{ d: 0, profile: sh.profile, holes: sh.holes }, ...more].map((s) => ({ d: s.d, sharp: !!s.sharp, tip: s.profile?.pts?.length === 1 ? s.profile.pts[0].p : null, profile: s.profile, holes: s.holes || s.profile?.holes || [] })).sort((a, b) => a.d - b.d), n = S.length;
  if (S.some((s) => s.tip && !vec(s.tip, 2))) no('an outline has a point that is not a number'); if (S.some((s, i) => s.tip && i && i < n - 1)) no('only the first or the last outline of a loft can be a point'); if (S.every((s) => s.tip)) no('a loft needs an outline that is not a point');
  const H = S[0].holes.length, tips = S.some((s) => s.tip); if (tips && S.some((s) => s.holes.length)) no('an outline with a hole cannot be lofted to a point'); const odd = S.find((s) => s.holes.length !== H); if (odd) no('to loft a hole, every outline needs the same number of holes'); if (S.some((s, i) => i && s.d - S[i - 1].d < 0.05)) no(WHY['two outlines are at the same depth']);
  S.forEach((s) => { if (!s.tip) { s.R = ready(s.profile, s.holes, wave); s.L = s.R.loops.map((l, i) => (i ? back(l) : l)); if (areaOf(s.L[0].p) < 0.6) no('an outline is too small to loft'); } });
  // each hole goes to the nearest one on the next outline
  for (let i = 1; i < n && H > 1; i++) { const c = (l) => middle(l.p, areaOf(l.p)), left = S[i].L.slice(1); S[i].L = [S[i].L[0], ...S[i - 1].L.slice(1).map((l) => { const a = c(l); let j = 0, lo = Infinity; left.forEach((q, x) => { const b = c(q), d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (d < lo) { lo = d; j = x; } }); return left.splice(j, 1)[0]; })]; }
  const b = builder(), ends = [[], []], Ls = [];
  for (let h = 0; h <= H; h++) {
    const F = S.map((s) => s.L?.[h]), lead = F.reduce((a, f) => { const c = f ? f.hard.filter((x) => x).length : 0; return c > (a ? a.hard.filter((x) => x).length : 0) ? f : a; }, null), vs = lead ? F.map((f) => f && starts(f, lead)) : aligned(F); let L;
    if (!tips) { L = loft(S.map((s, i) => ({ d: s.d, v: vs[i], sharp: s.sharp })), FIT, !!sh.smooth); if (L.say) no(WHY[L.say] || L.say); if (h && L.list.some((s) => areaOf(s.p) < 0.01)) no('a hole shrinks to nothing on the way'); }
    else {      // one that ends in a point: every point of the other outlines runs to it
      const real = S.flatMap((s, i) => (s.tip ? [] : [i])), M = matched(real.map((i) => vs[i]), FIT); let list = S.map((s, i) => ({ d: s.d, g: i, p: s.tip ? M[0].map(() => s.tip.slice(0, 2)) : M[real.indexOf(i)] })); if (sh.smooth && n > 2) { list = curved(list, S.map((s) => s.sharp), FIT); if (list.say) no(list.say); }
      const mid = (a, q) => a.p.map((p, k) => [(p[0] + q.p[k][0]) / 2, (p[1] + q.p[k][1]) / 2]); for (let i = 0; i < list.length; i++) for (const p of [list[i].p, ...(i ? [mid(list[i - 1], list[i])] : [])]) { const same = Math.max(...p.map((q) => Math.hypot(q[0] - p[0][0], q[1] - p[0][1]))) < 1e-6; if (!same && (areaOf(p) <= 0 || clash([p]))) no('the surface between two outlines would cross itself'); }
      L = { list, tag: M.tag, side: M.side, part: (d) => { const i = list.findIndex((s) => s.d > d); return i < 0 ? list[list.length - 1].g : i ? list[i - 1].g : 0; }, tips: true };
    }
    Ls.push(L); let was = null; const straight = lead?.edge.filter((_, i) => lead.hard[i]) || [];
    L.list.forEach((s, r) => {
      const last = r === L.list.length - 1, one = L.tips && ((!r && S[0].tip) || (last && S[n - 1].tip)), only = one ? b.put(inPlane(P, ...s.p[0], s.d)) : -1; let ring = s.p.map((p) => (one ? only : b.put(inPlane(P, p[0], p[1], s.d)))); const pts = s.p.map((p) => [p[0], p[1]]);
      if (was) { const part = L.part((L.list[r - 1].d + s.d) / 2), sf = L.tag.map((t, i) => b.surf('side', h, straight[L.side[i]] ?? null, part, t)); if (h) b.skin(ring, was, sf); else b.skin(was, ring, sf); }
      if ((!r || last) && !one) ends[r ? 1 : 0].push({ pts, ring }); was = ring;
    });
  }
  // holes stay inside all the way up, and apart
  if (H) { const D = [...new Set(Ls.flatMap((L) => L.list.map((s) => s.d)))].sort((x, y) => x - y), all = D.flatMap((d, i) => (i ? [(D[i - 1] + d) / 2, d] : [d])); for (const d of all) try { nested(Ls.map((L) => L.at(d))); } catch (e) { if (e instanceof Say) no('on the way from one outline to the next a hole reaches the edge or another hole'); throw e; } }
  ends.forEach((E, k) => { if (!E.length) return; const dir = E.map((e, h) => (h ? { pts: [...e.pts].reverse(), ring: [...e.ring].reverse() } : e)); b.cap(lid(dir.map((e) => e.pts)), dir.flatMap((e) => e.ring), b.surf(k ? 'far' : 'near'), !!k); });
  return b.done();
}

function revolve(sh, wave) {
  const P = planeOf(sh.at), deg = sh.angle ?? 360; if (!num(deg) || Math.abs(deg) < 0.1) no('it has no angle to turn through'); if (Math.abs(deg) > 360.001) no('it cannot turn more than once round'); const full = Math.abs(deg) > 359.99, W = Math.sign(deg) * (full ? 360 : Math.abs(deg)) * RAD;
  const F0 = flat(sh.profile); if (F0.p.some((p) => p[0] < -1e-3)) no('the outline crosses the line it turns about. Keep it on one side'); const R = ready(sh.profile, sh.holes, wave, true); for (const l of R.loops) for (const p of l.p) { if (p[0] < -1e-3) no(wave ? 'the wave takes the outline across the line it turns about' : 'the outline crosses the line it turns about. Keep it on one side'); if (p[0] < 1e-3) p[0] = 0; }
  const far = Math.max(...R.loops[0].p.map((p) => p[0])); let m = Math.ceil(Math.abs(W) / fine(far) - 1e-9); if (full) m = 4 * Math.ceil(Math.max(8, m) / 4);
  const b = builder(), S = surfaces(b, R.loops, 0), pin = R.loops.map((l) => l.p.map((p) => (p[0] ? -1 : b.put(inPlane(P, 0, p[1], 0))))), T = full ? null : lid(R.loops.map((l) => l.p)); let was = null, first = null;
  for (let r = 0; r <= m; r++) { const a = (W * r) / m, C = Math.cos(a), D = Math.sin(a), ring = r === m && full ? first : R.loops.map((l, h) => l.p.map(([x, y], i) => (pin[h][i] >= 0 ? pin[h][i] : b.put(inPlane(P, x * C, y, x * D))))); if (was) ring.forEach((q, i) => b.skin(was[i], q, S[i])); else { first = ring; if (T) b.cap(T, ring.flat(), b.surf('near'), false); } if (r === m && T) b.cap(T, ring.flat(), b.surf('far'), true); was = ring; }
  return b.done();
}

// ---------- a path in space ----------
// Straight pieces along it: { P: points, hard: a real corner, t0, t1: the true direction at its two ends, shut }
function pathOf(path) {
  const src = path?.pts; if (!Array.isArray(src) || src.some((c) => !vec(c?.p, 3) || (c.mid && !path.smooth && !vec(c.mid, 3)))) no(src?.length ? 'the path has a point that is not a number' : 'it has no path yet'); let shut = !!path.closed; const apart = (a, b) => len(sub(a, b)) > 1e-3;
  const C = src.filter((c, i) => (i < src.length - 1 ? apart(c.p, src[i + 1].p) : !shut || src.length < 2 || apart(c.p, src[0].p))).map((c) => ({ p: c.p.slice(0, 3), mid: path.smooth ? null : c.mid })), n = C.length; if (n < 2) no('the path needs at least two points'); if (shut && n < 3 && !C.some((c) => c.mid)) no('a closed path needs at least three points');
  const P = [], hard = [];
  if (path.smooth && n > 2) {      // a smooth curve through the points (a cubic spline, measured by the distance between them): the same bend on both sides of every point
    const at = (i) => C[(i + n) % n].p, m = shut ? n : n - 1, h = Array.from({ length: m }, (_, i) => len(sub(at(i + 1), at(i)))), D = C.map((c, i) => { const a = at(i - 1), q = at(i + 1), j = (i + n - 1) % n; return !shut && (!i || i === n - 1) ? null : add([0, 0, 0], add(sub(c.p, a), [0, 0, 0]), h[i] / (h[j] * (h[j] + h[i]))).map((x, k) => x + ((q[k] - c.p[k]) * h[j]) / (h[i] * (h[j] + h[i]))); }), V = D.map((d) => d);
    const end = () => { if (shut) return; const s0 = sub(at(1), at(0)), s1 = sub(at(n - 1), at(n - 2)); V[0] = s0.map((x, k) => (2 * x) / h[0] - V[1][k]); V[n - 1] = s1.map((x, k) => (2 * x) / h[n - 2] - V[n - 2][k]); }; end();
    for (let q = 0; q < 80; q++) { for (let i = shut ? 0 : 1; i < (shut ? n : n - 1); i++) { const j = (i + n - 1) % n, a = h[j], c = h[i], p = at(i - 1), o = at(i), r = at(i + 1), v0 = V[j], v1 = V[(i + 1) % n]; V[i] = o.map((x, k) => (3 * ((c * (x - p[k])) / a + (a * (r[k] - x)) / c) - c * v0[k] - a * v1[k]) / (2 * (a + c))); } end(); }
    const get = (i, u) => { const a = at(i), q = at(i + 1), A = V[i], B = V[(i + 1) % n], H = h[i], u2 = u * u, u3 = u2 * u; return a.map((x, k) => x * (2 * u3 - 3 * u2 + 1) + A[k] * H * (u3 - 2 * u2 + u) + q[k] * (3 * u2 - 2 * u3) + B[k] * H * (u3 - u2)); };
    for (let i = 0; i < m; i++) { let k = 2; for (; k < 128; k *= 2) { let bad = false, was = get(i, 0); for (let q = 0; q < k && !bad; q++) { const c = get(i, (q + 0.5) / k), e = get(i, (q + 1) / k), x = sub(c, was), y = sub(e, c), l = len(x) * len(y); if (len(sub(c, add(was, e).map((z) => z / 2))) > TOL || (l && Math.acos(Math.max(-1, Math.min(1, dot(x, y) / l))) > STEP / 2)) bad = true; was = e; } if (!bad) break; } for (let q = 0; q < k; q++) { P.push(q ? get(i, q / k) : at(i)); hard.push(false); } }
    if (!shut) { P.push(at(n - 1)); hard.push(true); hard[0] = true; } return { P, hard, t0: shut ? null : unit(V[0]), t1: shut ? null : unit(V[n - 1]), shut };
  }
  const m = shut ? n : n - 1, E = Array.from({ length: m }, (_, i) => {      // an arc in space is an arc in its own plane
    const a = C[i].p, b = C[(i + 1) % n].p, c = C[i].mid, line = unit(sub(b, a)); if (!c) return { a, w0: line, w1: line }; const x = sub(b, a), e1 = line, y = sub(c, a), off = add(y, e1, -dot(y, e1)), e2 = len(off) > 1e-3 ? unit(off) : null; if (!e2) return { a, w0: line, w1: line };
    const A = arcOf([0, 0], [dot(y, e1), dot(y, e2)], [len(x), 0]); if (!A) return { a, w0: line, w1: line }; const g = (t) => add(add(a, e1, A.o[0] + A.R * Math.cos(t)), e2, A.o[1] + A.R * Math.sin(t)), w = (t) => unit(add(add([0, 0, 0], e1, -Math.sin(t) * Math.sign(A.sw)), e2, Math.cos(t) * Math.sign(A.sw))), k = Math.min(720, pieces(A.sw, A.R)); return { a, w0: w(A.t0), w1: w(A.t0 + A.sw), via: Array.from({ length: k - 1 }, (_, q) => g(A.t0 + (A.sw * (q + 1)) / k)) };
  });
  E.forEach((e, i) => { const was = i ? E[i - 1] : shut ? E[m - 1] : null; P.push(e.a); hard.push(!was || dot(was.w1, e.w0) < Math.cos(HARD)); for (const q of e.via || []) { P.push(q); hard.push(false); } }); if (!shut) { P.push(C[n - 1].p); hard.push(true); } return { P, hard, t0: shut ? null : E[0].w0, t1: shut ? null : E[m - 1].w1, shut };
}
export function pathPoints(path) { try { const Q = pathOf(path); return Q.shut ? [...Q.P, Q.P[0]] : Q.P; } catch (e) { if (e instanceof Say) return []; throw e; } }
const TIGHT = 'the path bends too tightly for a cross-section this wide: it would fold over itself. Make the bend wider, or the section narrower';
function sweep(sh, wave, size = 1) {
  const R = ready(sh.profile, sh.holes, wave), W = pathOf(sh.path), shut = W.shut; let { P } = W; if (size !== 1) { const c = pathMiddle(P, shut); P = P.map((p) => [c[0] + (p[0] - c[0]) * size, c[1] + (p[1] - c[1]) * size, p[2]]); if (W.t0) for (const k of ['t0', 't1']) W[k] = unit([W[k][0] * size, W[k][1] * size, W[k][2]]); }
  const n = P.length, m = shut ? n : n - 1, next = (i) => (i + 1) % n, l = [], d = []; for (let i = 0; i < m; i++) { const x = sub(P[next(i)], P[i]); l.push(len(x)); d.push(unit(x) || no('the path has two points in one place')); }
  // Which way is up along each piece. b leans to +z as far as the path lets it; a stretch that goes straight up has no such way, so it carries on from its neighbours,
  // and what is left over between them is turned along it. carry: a direction taken round a bend with no roll
  const carry = (B, a, c) => { const k = dot(B, c) / (1 + dot(a, c)); return unit(sub(B, [(a[0] + c[0]) * k, (a[1] + c[1]) * k, (a[2] + c[2]) * k])); }, slant = d.map((x) => Math.abs(x[2]) < 0.99966), up = (x) => unit([-x[0] * x[2], -x[1] * x[2], 1 - x[2] * x[2]]), B = new Array(m), r0 = new Array(m).fill(0), r1 = new Array(m).fill(0), roll = (a, c, x) => Math.atan2(dot(x, cross(a, c)), dot(a, c));
  for (let i = 0; i < (shut ? m : m - 1); i++) if (dot(d[i], d[(i + 1) % m]) < -0.985) no('the path turns straight back on itself');
  const f = slant.indexOf(true); if (f < 0) { const v = planeOf(sh.at).v, g = add(v, d[0], -dot(v, d[0])); B[0] = len(g) > 0.1 ? unit(g) : unit(add([0, 1, 0], d[0], -d[0][1])); for (let i = 1; i < m; i++) B[i] = carry(B[i - 1], d[i - 1], d[i]); }
  else {
    B[f] = up(d[f]); for (let i = f - 1; i >= 0 && !shut; i--) B[i] = carry(B[i + 1], d[i + 1], d[i]); let free = [];
    for (let q = 1; q <= (shut ? m : m - 1 - f); q++) {
      const i = (f + q) % m, j = (f + q - 1) % m, c = carry(B[j], d[j], d[i]); if (!slant[i]) { B[i] = c; free.push(i); continue; }
      let want = up(d[i]); if (dot(want, c) < -0.2) want = want.map((x) => -x); if (i === f && q === m) { if (dot(want, B[f]) < 0) no('the cross-section cannot stay upright all the way round this path'); } else B[i] = want; const a = roll(c, B[i], d[i]);
      if (free.length) { const T = free.reduce((s, k) => s + l[k], 0); let s = 0; for (const k of free) { r0[k] += (a * s) / T; s += l[k]; r1[k] += (a * s) / T; } free = []; } else { r1[j] += a / 2; r0[i] -= a / 2; }
    }
  }
  const steps = r0.map((x, i) => Math.max(1, Math.ceil(Math.abs(r1[i] - x) / (5 * RAD) - 1e-6))), most = Math.max(...steps.map((k, i) => Math.abs(r1[i] - r0[i]) / k)); if (most > 0.002) divide(R, most);
  const A = B.map((b, i) => cross(b, d[i])), plane = P.map((_, i) => (shut || (i && i < n - 1) ? unit(add(d[(i + m - 1) % m], d[i % m])) : i ? W.t1 : W.t0)), pts = R.loops.map((x) => x.p), b = builder(), T = shut ? null : lid(pts);
  const slab = [], lay = (i, g) => { const w = lerp(r0[i], r1[i], g), C = Math.cos(w), D = Math.sin(w), N0 = plane[i], N1 = plane[next(i)], k0 = dot(d[i], N0), k1 = dot(d[i], N1); return R.loops.map((x) => x.p.map(([a, c]) => { const q = add([(a * C - c * D) * A[i][0], (a * C - c * D) * A[i][1], (a * C - c * D) * A[i][2]], B[i], a * D + c * C), s = lerp(-dot(q, N0) / k0, l[i] - dot(q, N1) / k1, g); return b.put(add(add(P[i], q), d[i], s)); })); };
  if (W.t0 && (dot(d[0], W.t0) < 0.5 || dot(d[m - 1], W.t1) < 0.5)) no(TIGHT);
  const skins = []; let was = lay(0, 0), part = 0; const first = was, wrap = shut && !W.hard[0] ? W.hard.filter((x) => x).length : -1; if (T) b.cap(T, was.flat(), b.surf('near'), false);
  for (let i = 0; i < m; i++) {
    if (i && W.hard[i]) part++; const S = (skins[part] ||= surfaces(b, R.loops, part === wrap ? 0 : part)), k = steps[i], t0 = b.t.length, rings = [was];
    for (let q = 1; q <= k; q++) { const ring = q === k && shut && i === m - 1 ? first : lay(i, q / k); ring.forEach((x, h) => { x.forEach((y, j) => { if (dot(sub(b.v[y], b.v[was[h][j]]), d[i]) < 1e-3) no(TIGHT); }); b.skin(was[h], x, S[h]); }); rings.push(ring); was = ring; }
    slab.push({ t: b.t.slice(t0), p: rings.flatMap((r) => r[0]) });
  }
  if (T) b.cap(T, was.flat(), b.surf('far'), true); if (meets(slab, b.v, plane, P, shut)) no('the path crosses itself, or comes back so close that the shape would run into itself'); return b.done();
}
// Do two stretches of a sweep run into each other? Neighbours cannot: a plane lies between them. Others are asked triangle by triangle, where no such plane tells them apart
function meets(slab, v, N, P, shut) {
  const m = slab.length, n = P.length; for (const s of slab) { const b = boxOf({ v: s.p.map((i) => v[i]) }); s.lo = b.lo; s.hi = b.hi; }
  const side = (s, k, w) => s.p.every((i) => (dot(v[i], N[k]) - dot(P[k], N[k])) * w >= -1e-6), apart = (a, b) => a.lo.some((x, k) => x > b.hi[k] - 1e-6 || b.lo[k] > a.hi[k] - 1e-6);
  for (let i = 0; i < m; i++) for (let j = i + 2; j < m; j++) { if (shut && !i && j === m - 1) continue; const a = slab[i], b = slab[j]; if (apart(a, b) || side(a, j, -1) || side(b, i + 1, 1) || side(a, (j + 1) % n, 1) || side(b, i, -1)) continue;
    for (const s of [a, b]) s.x ||= s.t.map((t) => ({ t, ...boxOf({ v: t.map((q) => v[q]) }) })); const near = b.x.filter((q) => !apart(q, a)); for (const p of a.x) { if (apart(p, b)) continue; for (const q of near) if (!apart(p, q) && (pierce(p.t, q.t, v) || pierce(q.t, p.t, v))) return true; } }
  return false;
}
function pierce(S, T, v) {      // an edge of S goes through T
  const a = v[T[0]], e = sub(v[T[1]], a), f = sub(v[T[2]], a), N = cross(e, f), l = len(N); if (l < 1e-12) return false; const h = S.map((i) => dot(sub(v[i], a), N) / l);
  for (let i = 0; i < 3; i++) { const j = (i + 1) % 3; if (!(Math.min(h[i], h[j]) < -1e-5 && Math.max(h[i], h[j]) > 1e-5)) continue; const p = add(v[S[i]], sub(v[S[j]], v[S[i]]), h[i] / (h[i] - h[j])), q = sub(p, a), x = dot(cross(q, f), N) / (l * l), y = dot(cross(e, q), N) / (l * l); if (x > -1e-9 && y > -1e-9 && x + y < 1 + 1e-9) return true; }
  return false;
}
// the middle of a path, by its length: it turns and mirrors with the path, which the middle of a box around it does not
export function pathMiddle(P, shut = false) { let L = 0; const c = [0, 0, 0]; for (let i = shut ? 0 : 1; i < P.length; i++) { const a = P[(i + P.length - 1) % P.length], b = P[i], l = len(sub(b, a)); L += l; for (let k = 0; k < 3; k++) c[k] += ((a[k] + b[k]) / 2) * l; } return L > 1e-9 ? c.map((x) => x / L) : [...P[0]]; }

// ---------- copies ----------
// where a shape turns and grows from, in level space, and the axis it turns about
export function centreOf(sh) { try { return spin(sh).c; } catch (e) { if (e instanceof Say) return null; throw e; } }
function spin(sh) { if (sh.make === 'sweep') { const W = pathOf(sh.path); return { c: pathMiddle(W.P, W.shut), n: [0, 0, 1] }; } const P = planeOf(sh.at); if (sh.make === 'revolve') return { c: P.o, n: [0, 0, 1] }; const F = flat(sh.profile), A = areaOf(F.p); return { c: Math.abs(A) < 1e-9 ? inPlane(P, ...F.p[0], 0) : inPlane(P, ...middle(F.p, A), 0), n: P.n }; }
// every copy, worked out: [{ i, d: [x, y, z], turn (degrees), scale, phase (degrees), amp }]. The first is copy 0
export function copiesOf(sh) {
  const w = sh.wave || {}, r = sh.repeat; if (!r) return [{ i: 0, d: [0, 0, 0], turn: 0, scale: 1, phase: w.phase ?? 0, amp: w.amp ?? 0 }]; const n = r.n ?? 1, step = r.step || [0, 0, 0], out = [];
  if (!num(n) || n < 1 || Math.abs(n - Math.round(n)) > 1e-6) no('the number of copies is a whole number, at least 1'); if (n > 1000) no('that is more than 1000 copies'); if (!vec(step, 3) || ![r.turn ?? 0, r.scale ?? 1, r.phase ?? 0, r.alt?.scale ?? 1, r.alt?.amp ?? 0].every(num)) no('the copies have a number missing');
  for (let i = 0; i < Math.round(n); i++) { const o = r.own?.[i] || {}, odd = i % 2 === 1; if (o.off) continue; const c = { i, d: [step[0] * i + (o.dx ?? 0), step[1] * i + (o.dy ?? 0), step[2] * i + (o.dz ?? 0)], turn: (r.turn ?? 0) * i + (o.turn ?? 0), scale: (r.scale ?? 1) ** i * (odd ? (r.alt?.scale ?? 1) : 1) * (o.scale ?? 1), phase: (w.phase ?? 0) + (r.phase ?? 0) * i + (o.phase ?? 0), amp: o.amp ?? (odd ? r.alt?.amp : null) ?? w.amp ?? 0 };
    if (!vec(c.d, 3) || ![c.turn, c.phase, c.amp].every(num)) no(`copy ${i + 1} has a number missing`); if (!num(c.scale) || c.scale <= 0) no(`copy ${i + 1} has no size`); if (c.scale < 1e-3) no(`copy ${i + 1} has shrunk to nothing`); out.push(c); }
  return out.length ? out : no('every copy is switched off');
}
// What has been made is kept, up to a number of triangles, the oldest let go first
function store(most) { const M = new Map(); let sum = 0; return { get(k) { const x = M.get(k); if (x) { M.delete(k); M.set(k, x); } return x?.q; }, set(k, q, w) { if (M.has(k)) { sum -= M.get(k).w; M.delete(k); } M.set(k, { q, w }); sum += w; for (const [i, x] of M) { if (sum <= most || i === k) break; M.delete(i); sum -= x.w; } return q; } }; }
const bases = store(3e6), whole = store(3e6), bodies = store(3e6), MAKE = { extrude, loft: lofted, sweep, revolve };
const plain = (sh) => JSON.stringify([sh.make, sh.at, sh.profile, sh.holes, sh.h, sh.taper, sh.twist, sh.slope, sh.sections, sh.smooth, sh.path, sh.angle, sh.wave, ...(sh.hollow ? [sh.hollow] : []), ...(sh.edge ? [sh.edge] : [])]), keyOf = (sh) => plain(sh) + JSON.stringify(sh.repeat ?? null);
const guard = (fn) => { try { return fn(); } catch (e) { if (e instanceof Say) return { say: e.message }; console.error(e); return { say: 'this shape could not be made', error: String(e?.stack || e) }; } };
function base(sh, key, amp, phase, size) {
  const w = waveOf(sh.wave ? { ...sh.wave, amp, phase } : null), k = `${key}|${w ? `${amp},${phase}` : ''}|${size}${COARSE ? '~' : ''}`, had = bases.get(k); if (had) return had; const make = Object.hasOwn(MAKE, sh.make) ? MAKE[sh.make] : no('there is no such way to make a shape'), m = make(sh, w, size); return bases.set(k, m, m.t.length);
}
// The copies as solids of their own: [{ i, mesh }], or { say }
export const partsOfShape = (sh) => guard(() => parts(sh));
function parts(sh) {
  if (!sh || typeof sh !== 'object') no('there is no shape'); const L = copiesOf(sh), key = plain(sh), about = sh.repeat?.about, S = L.some((c) => c.scale !== 1 || c.turn) ? spin(sh) : null; if (about && !vec(about, 3)) no('the point the copies turn about is missing a number'); if (S && about) S.c = about.slice(0, 3); let sum = 0;
  return L.map((c) => {
    let m; try { const sw = sh.make === 'sweep', k = c.scale, own = sw ? k : 1; m = base(sh, key, sw ? c.amp : c.amp / k, c.phase, own); sum += m.v.length; if (sum > MOST * 2) no('all the copies together have too many small faces to draw'); const move = placing(S, c, sh.make); if (move) { m = { v: m.v.map(move), t: m.t, faces: m.faces }; if (m.v.some((p) => !vec(p, 3))) no('it is too far away or too large'); if (!(bulk(m) > 1e-7)) no('it is too small'); } } catch (e) { if (e instanceof Say && c.i) no(`copy ${c.i + 1}: ${e.message}`); throw e; }
    return { i: c.i, mesh: m };
  });
}
function placing(S, c, make) {
  const { d, turn, scale } = c; if (!turn && scale === 1) return d.some((x) => x) ? (p) => [p[0] + d[0], p[1] + d[1], p[2] + d[2]] : null; const a = turn * RAD, C = Math.cos(a), D = Math.sin(a), { n } = S, o = S.c, kn = make === 'revolve' ? scale : 1, k = make === 'sweep' ? 1 : scale;
  // a sweep grows in its own plan about the middle of its path. Where it turns about another point, that growth has moved nothing else
  return (p) => { const q = sub(p, o), h = dot(q, n), w = add(q, n, -h), s = cross(n, w); return [0, 1, 2].map((i) => o[i] + (w[i] * C + s[i] * D) * k + n[i] * h * kn + d[i]); };
}
// Several solids as one mesh, their surfaces numbered apart. L: [{ mesh, tell }]; tell is added to what is known of every surface
function gather(L) {
  const v = [], t = [], faces = {}; let n = 0; for (const { mesh: m, tell } of L) { const at = v.length, to = new Map(); for (const p of m.v) v.push(p); for (const T of m.t) { if (!to.has(T.s)) { to.set(T.s, n); faces[n++] = { ...m.faces?.[T.s], ...tell }; } const q = [T[0] + at, T[1] + at, T[2] + at]; q.s = to.get(T.s); t.push(q); } } return Object.assign({ v, t, faces }, L.length === 1 ? Object.fromEntries(['short', 'rise', 'plane'].flatMap((k) => (L[0].mesh[k] ? [[k, L[0].mesh[k]]] : []))) : {});
}
// after a cut or a join, every surface still says what it was
const traced = (m, from) => { if (m.say || !m.from) return m; const faces = {}; for (const T of m.t) if (!(T.s in faces)) { const q = m.from[T.s]; faces[T.s] = (q && from[q[0]].faces?.[q[1]]) || {}; } return { v: m.v, t: m.t, faces }; };
const hit = (a, b, e = 1e-4) => a.lo.every((x, k) => x < b.hi[k] - e && b.lo[k] < a.hi[k] - e);
// Solids put together. Those whose boxes overlap are truly joined, so that nothing is counted twice; the others only stand side by side
function together(L) {
  if (L.length === 1) return gather(L); const B = L.map((x) => boxOf(x.mesh)), on = new Set(), order = B.map((_, i) => i).sort((a, b) => B[a].lo[2] - B[b].lo[2]); for (let a = 0; a < order.length; a++) for (let c = a + 1; c < order.length && B[order[c]].lo[2] < B[order[a]].hi[2]; c++) if (hit(B[order[a]], B[order[c]])) { on.add(order[a]); on.add(order[c]); }
  if (!on.size || !READY) { const m = gather(L); if (on.size) m.overlap = true; return m; } const named = L.map((x) => gather([x])), near = named.filter((_, i) => on.has(i)), j = traced(joined(near), near); if (j.say) no(j.say); return gather([{ mesh: j }, ...named.filter((_, i) => !on.has(i)).map((mesh) => ({ mesh }))]);
}
// ---------- slow ones, on another core ----------
// Making and joining solids of many small faces takes up to seconds. A page that has asked for it (later) gets such a shape at once, made of fewer faces and with its copies only standing in each other, marked rough: true, and is
// told when the exact one is there; it then asks again and gets that. Everything that counts or is saved asks inside exactly(), which waits. Without later() every answer is exact.
const HEAVY = 3000, LIGHT = 900;      // points: more than HEAVY are not joined here, and a shape that has more than LIGHT even when made coarsely is not made finely here
function coarsely(fn) { const was = [TOL, STEP, FIT, WAVE]; [TOL, STEP, FIT, WAVE] = [0.4, 20 * RAD, 0.6, 12]; COARSE = true; try { return fn(); } catch (e) { if (e instanceof Say) return null; throw e; } finally { [TOL, STEP, FIT, WAVE] = was; COARSE = false; } }
let tell = null, helper = null, strict = 0, turnNo = 0, jobNo = 0, running = null, queue = [];
export const turn = () => turnNo;      // goes up each time an exact solid takes the place of a rough one, and each time one that was asked for is put off
export const isExact = () => !tell || strict > 0, waitingFor = () => queue.length + (running ? 1 : 0);
export function later(fn) { tell = typeof Worker === 'undefined' ? null : fn; }
export function exactly(fn) { strict++; try { return fn(); } finally { strict--; } }
export function packed(m) { return { v: Float64Array.from(m.v.flat()), t: Uint32Array.from(m.t.flat()), s: Float64Array.from(m.t, (t) => t.s), faces: m.faces }; }
function unpacked(q) { const v = [], t = []; for (let i = 0; i < q.v.length; i += 3) v.push([q.v[i], q.v[i + 1], q.v[i + 2]]); for (let i = 0; i < q.t.length; i += 3) { const T = [q.t[i], q.t[i + 1], q.t[i + 2]]; T.s = q.s[i / 3]; t.push(T); } return { v, t, faces: q.faces }; }
// The newest question first: while a hand is dragging, the older ones are out of date, and those that waited longest are dropped. THE RULE that makes this safe: whoever is handed a
// rough solid has asked for the exact one in the same breath (solidOf, shapesOn), kept or not. So whatever is still in the picture when the queue runs dry is asked for again.
function ask(key, job, done) {
  if (running?.key === key || queue.some((q) => q.key === key)) return; queue.push({ key, job: job(), done, n: ++jobNo }); if (queue.length > 24) { queue.shift(); turnNo++; } queueMicrotask(step);
}
// only the newest state of a shape is worth the work: what was asked for an older one is dropped
function claim(id, key) { const q = queue.find((x) => x.key === key), n = queue.length; if (q) q.of = id; queue = queue.filter((x) => x.of !== id || x === q); if (queue.length < n) turnNo++; }
function step() {
  if (running || !queue.length) return; running = queue.pop();
  try {
    if (!helper) { helper = new Worker(new URL('./solids-work.js', import.meta.url), { type: 'module' }); helper.onmessage = ({ data }) => { const q = running; if (!q || data.n !== q.n) return; running = null; q.done(data); turnNo++; if (!queue.length) tell?.(); step(); }; helper.onerror = (e) => { console.warn('Solids are worked out on the page itself:', e.message || e); helper?.terminate(); helper = null; tell = null; const fn = heard; running = null; queue = []; turnNo++; fn?.(); }; }
    heard = tell; helper.postMessage({ n: running.n, ...running.job });
  } catch (e) { console.warn(e); tell = null; running = null; queue = []; }
}
let heard = null;
const many = (L) => L.reduce((a, m) => a + m.v.length, 0);
function touching(M) { const B = M.map(boxOf); return M.filter((_, i) => B.some((b, k) => k !== i && hit(B[i], b))); }

// The whole shape, all its copies in one mesh: { v, t, faces }, or { say }. join and cut are not looked at here (shapesOn does those)
export function solidOf(sh) { return guard(() => { if (!sh || typeof sh !== 'object') no('there is no shape'); const k = keyOf(sh), had = whole.get(k); if (had && !(had.rough && isExact())) { if (had.rough) wanted(k, sh, had); return had; } const D = !had && READY && !isExact() ? coarsely(() => parts(sh)) : null;
    if (D && many(D.map((x) => x.mesh)) > LIGHT) { const m = gather(D.map(({ i, mesh }) => ({ mesh, tell: { i } }))); m.overlap = D.length > 1; m.rough = true; whole.set(k, m, m.t.length); wanted(k, sh, m); return m; }
    const L = had ? null : parts(sh);
    if (L && L.length > 1 && READY && !isExact() && many(touching(L.map((x) => x.mesh))) > HEAVY) { const m = gather(L.map(({ i, mesh }) => ({ mesh, tell: { i } }))); m.overlap = m.rough = true; whole.set(k, m, m.t.length); wanted(k, sh, m); return m; }
    const m = together((L || parts(sh)).map(({ i, mesh }) => ({ mesh, tell: { i } }))); return whole.set(k, m, m.t.length); }); }
// the exact one takes its place; if it cannot be made, the rough one stays, and says so (unjoined)
const wanted = (k, sh, m) => ask(k, () => ({ sh: JSON.parse(JSON.stringify(sh)) }), (d) => { const x = d.say ? { v: m.v, t: m.t, faces: m.faces, overlap: true, unjoined: d.say } : unpacked(d.m); x.pre = d.pre; whole.set(k, x, x.t.length); });      // pre: its plan, worked out over there too (carve.js)

// ---------- all the shapes of a level ----------
// { bodies: [{ id, ids, as, mat, hide, mesh }], cuts: [{ id, only, mesh }], wrong: [{ id, say }] }. The same mesh object comes back as long as nothing that made it changed.
// A hidden shape is still there (hide: true on it): it can cut and be cut. Whoever draws leaves it out
export const HIDDEN = 'it lies wholly under another roof';
export function shapesOn(state) {
  const all = state?.shapes || {}, ids = Object.keys(all), wrong = [], cuts = [], out = [], made = new Map(), key = new Map();
  for (const id of ids) { const m = solidOf(all[id]); if (m.say) { wrong.push({ id, say: m.say }); continue; } if (m.unjoined) wrong.push({ id, say: m.unjoined }); if (m.rough) claim(id, keyOf(all[id])); made.set(id, m); key.set(id, id + keyOf(all[id]) + (m.rough ? '~' : '')); if (all[id].cut) cuts.push({ id, only: all[id].only?.length ? [...all[id].only] : null, mesh: m }); }
  // roofs that touch are one roof (roofs.js): each is there as what is left of it beside the others. What was joined by hand to something else is left as it was asked for
  const met = metOf(all, made); for (const id of met?.ids || []) { const m = met.parts.get(id); if (m && m !== made.get(id)) { made.set(id, m); key.set(id, `${key.get(id)}^${numberOf(m)}`); } } if (met) wrong.push(...met.wrong);
  // who is joined to whom: a shape goes with the one it names, and that one with the one it names
  const isBody = (id) => made.has(id) && !all[id].cut, root = (id) => { const seen = [id]; let at = id; for (;;) { const to = all[at].join; if (!to || !isBody(to)) return at; if (seen.includes(to)) return seen.slice(seen.indexOf(to)).sort()[0]; seen.push(to); at = to; } }, sets = new Map(); for (const id of ids) if (isBody(id)) { const r = root(id); if (!sets.has(r)) sets.set(r, []); sets.get(r).push(id); }
  // what is hidden is a body apart from what it is joined to: hiding one shape never takes the others with it
  for (const [r, set] of [...sets]) { const see = set.filter((x) => !all[x].hide), hid = set.filter((x) => all[x].hide); if (!see.length || !hid.length) continue; sets.delete(r); for (const L of [see, hid]) sets.set(L.includes(r) ? r : L[0], L); }
  // the holes in walls and slabs are made by whoever draws them; what stops all of them is said here
  if (!READY) for (const c of cuts) wrong.push({ id: c.id, say: 'the hole is not made: the part of Stroom that cuts solids could not be loaded' });
  const boxes = new Map(cuts.map((c) => [c.id, boxOf(c.mesh)]));
  for (const [r, set] of sets) {
    const body = (list, mesh) => { const a = all[r]; out.push({ id: r, ids: list, as: a.as || 'mass', ...(a.mat != null ? { mat: a.mat } : {}), ...(a.hide ? { hide: true } : {}), ...(a.name ? { name: a.name } : {}), ...(met?.ids.includes(r) ? { met: true } : {}), mesh }); }, list = [r, ...set.filter((x) => x !== r)];
    const B = list.map((id) => boxOf(made.get(id))), mine = cuts.filter((c) => (!c.only || c.only.some((x) => set.includes(x))) && B.some((b) => hit(b, boxes.get(c.id)))), k = `${list.map((x) => key.get(x)).join('+')}-${mine.map((c) => key.get(c.id)).join('-')}`; let q = bodies.get(k);
    if (q?.rough && isExact()) q = null;
    if ((!q || q.rough) && !isExact() && READY) {
      const rough = [...list, ...mine.map((c) => c.id)].some((id) => made.get(id).rough);
      if (rough || ((list.length > 1 || mine.length) && many([...list, ...mine.map((c) => c.id)].map((id) => made.get(id))) > HEAVY)) {
        if (!q) { const m = gather(list.map((id) => ({ mesh: made.get(id), tell: { id } }))); m.rough = true; q = { m, w: [], rough: true }; bodies.set(k, q, m.t.length); }
        if (!rough) { ask(k, () => ({ shapes: Object.fromEntries([...new Set([...list, ...mine.map((c) => c.id), ...(list.some((id) => met?.ids.includes(id)) ? met.ids : [])])].map((id) => [id, JSON.parse(JSON.stringify(all[id]))])), id: r }), (d) => { const x = unpacked(d.m); x.pre = d.pre; bodies.set(k, { m: x, w: d.w }, x.t.length); }); claim(`body ${r}`, k); }
      }
    }
    if (!q) {
      q = guard(() => { const w = []; let m = null; const named = list.map((id) => ({ mesh: made.get(id), tell: { id } })); if (list.length > 1) { if (READY) m = guard(() => together(named)); if (!m || m.say) { w.push(m?.say || 'joining solids could not be loaded, so they are drawn apart'); m = gather(named); } } else m = gather(named);
        if (mine.length) { const from = [m, ...mine.map((c) => gather([{ mesh: c.mesh, tell: { id: c.id } }]))], x = traced(minus(m, from.slice(1)), from); if (x.say) w.push(`the cut could not be made: ${x.say}`); else m = x; } return { m, w }; });
      if (q.say) q = { m: made.get(r), w: [q.say] }; if (list.length === 1 && !mine.length && made.get(r).pre) q.m.pre = made.get(r).pre; bodies.set(k, q, q.m.t.length);
    }
    for (const say of q.w) wrong.push({ id: r, say }); if (q.m.t.length) body(list, q.m); else wrong.push({ id: r, say: !mine.length && met?.group.has(r) ? HIDDEN : 'a cut takes all of it away' });
  }
  return { bodies: out, cuts, wrong, notes: met?.notes || [] };
}
// The roofs of a level, worked out together (roofs.js): { ids, parts, run, rooms, open, notes, wrong, underAt }, or null where there is none. A roof that is not exact yet, or that was joined to
// another shape by hand, stays as it is
const numbers = new WeakMap(); let answers = 0; const numberOf = (m) => { if (!numbers.has(m)) numbers.set(m, ++answers); return numbers.get(m); };
export function metOf(shapes, made = null) {
  const named = new Set(Object.values(shapes || {}).map((s) => s.join).filter(Boolean)), L = Object.values(shapes || {}).filter((sh) => joins(sh) && !sh.join && !named.has(sh.id) && ((m) => m && !m.say && !m.rough)(made ? made.get(sh.id) : solidOf(sh))); if (!L.length) return null;
  const r = exactly(() => roofsOf(L, solidOf)); r.ids ??= L.map((q) => q.id); return r;
}

// ---------- reading a solid ----------
const nets = new WeakMap();
function netOf(m) {      // who is next to whom, and which way every triangle faces: worked out once for a mesh
  let q = nets.get(m); if (q) return q; const by = new Map(), N = m.t.map(([i, j, k]) => { const a = m.v[i], n = cross(sub(m.v[j], a), sub(m.v[k], a)), l = len(n); return l > 1e-9 ? n.map((x) => x / l) : null; }); m.t.forEach((T, f) => { for (let i = 0; i < 3; i++) { const a = T[i], b = T[(i + 1) % 3], k = a < b ? a * 1e6 + b : b * 1e6 + a, e = by.get(k); if (e) e.push(f); else by.set(k, [f]); } }); nets.set(m, (q = { by, N })); return q;
}
// The flat surface a triangle is part of: { at: { o, u, v }, n, outline, holes, area, tris, s, of, curved }. at is ready to be a new shape's plane, its pull direction n pointing OUT of the
// solid. o is where the level's own origin falls on the plane, and v is as near up as it can be (on a level face u = +x), so a point's numbers are its real places: on a wall b is its height, on a
// floor a and b are x and y, and a grid is the same grid on every face. outline and holes: [[a, b]...]. of: what is known of that surface (mesh.faces). curved: a flat piece of a curved one
export function faceOf(m, tri) {
  const { by, N } = netOf(m), T0 = m.t[tri]; if (!T0) return null; let n = N[tri]; const go = [tri], in_ = new Set(go), next = (f) => { const T = m.t[f], r = []; for (let i = 0; i < 3; i++) { const a = T[i], b = T[(i + 1) % 3]; for (const g of by.get(a < b ? a * 1e6 + b : b * 1e6 + a)) if (g !== f) r.push(g); } return r; };
  if (!n) { const s = new Set(go), q = [...go]; while (q.length && !n) { const f = q.shift(); if (N[f] && m.t[f].s === T0.s) n = N[f]; else for (const g of next(f)) if (!s.has(g) && !N[f]) { s.add(g); q.push(g); } } if (!n) return null; }
  const p0 = m.v[T0[0]], c0 = dot(p0, n), on = (f) => (!N[f] || dot(N[f], n) > 0.99996) && m.t[f].every((i) => Math.abs(dot(m.v[i], n) - c0) < 0.02); let curved = false; while (go.length) { const f = go.pop(); for (const g of next(f)) { if (in_.has(g)) continue; if (on(g)) { in_.add(g); go.push(g); } else if (m.t[g].s === T0.s && N[g] && dot(N[g], n) < 0.99996) curved = true; } }
  const flat_ = Math.abs(n[2]) > 0.9999, clean = (x) => x.map((q) => (Math.abs(q) < 1e-9 ? 0 : q)), v = clean(flat_ ? unit(cross(n, unit(sub([1, 0, 0], n.map((x) => x * n[0]))))) : unit(sub([0, 0, 1], n.map((x) => x * n[2])))), u = clean(cross(v, n)), o = clean(n.map((x) => x * c0)), open = new Map();
  let area = 0; for (const f of in_) { const T = m.t[f]; area += len(cross(sub(m.v[T[1]], m.v[T[0]]), sub(m.v[T[2]], m.v[T[0]]))) / 2; for (let i = 0; i < 3; i++) { const a = T[i], b = T[(i + 1) % 3], F = by.get(a < b ? a * 1e6 + b : b * 1e6 + a); if (!F.some((g) => g !== f && in_.has(g))) { if (!open.has(a)) open.set(a, []); open.get(a).push(b); } } }
  const P = (i) => { const q = sub(m.v[i], o); return [dot(q, u), dot(q, v)]; }, loops = []; while (open.size) { const s = open.keys().next().value, L = []; let at = s, was = null; do { const to = open.get(at); if (!to) break; let j = 0; if (to.length > 1 && was != null) { const a = P(was), b = P(at), w = Math.atan2(b[1] - a[1], b[0] - a[0]); let hi = -Infinity; to.forEach((q, i) => { const p = P(q), g = turnOf(Math.atan2(p[1] - b[1], p[0] - b[0]) - w); if (g > hi) { hi = g; j = i; } }); } const q = to.splice(j, 1)[0]; if (!to.length) open.delete(at); L.push(P(at)); was = at; at = q; } while (at !== s); loops.push(L); }
  const thin = (l) => { let p = l; for (let r = 0; r < 2; r++) p = p.filter((q, i) => { const a = p[(i + p.length - 1) % p.length], b = p[(i + 1) % p.length], w = Math.hypot(b[0] - a[0], b[1] - a[1]); return w < 1e-9 || Math.abs((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0])) / w > 1e-5; }); return p; }, R = loops.map(thin).filter((l) => l.length > 2 && Math.abs(areaOf(l)) > 1e-6).sort((a, b) => Math.abs(areaOf(b)) - Math.abs(areaOf(a)));
  return { at: { o, u, v }, n: [...n], outline: R[0] || [], holes: R.slice(1), area, tris: [...in_], s: T0.s, of: m.faces?.[T0.s] || null, curved };
}
// { volume (cubic inches), area: all its surface, footprint: the ground it covers seen from above (square inches), height, box: { lo, hi } }
export function quantities(m) {
  if (!m?.t?.length) return { volume: 0, area: 0, footprint: 0, height: 0, box: null }; let area = 0, down = 0; for (const [i, j, k] of m.t) { const a = m.v[i], n = cross(sub(m.v[j], a), sub(m.v[k], a)); area += len(n) / 2; if (n[2] > 0) down += n[2] / 2; }
  // without the cutting library: the sum of what faces up, right unless one part stands over another
  const box = boxOf(m), S = READY ? shadow(m) : [], footprint = S.length ? Math.abs(S.reduce((s, r) => s + areaOf(r), 0)) : down; return { volume: bulk(m), area, footprint, height: box.hi[2] - box.lo[2], box };
}
// moving, turning and mirroring a shape: moveShape in shapes.js
export { READY as CUTS };
