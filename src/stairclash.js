// stairclash.js: does a stair hold together? (2026-12-22) The check of docs/geometry/STAIRS.md section 5, written from that page alone and never from
// how the parts are made. It knows nothing of stairs but what the page says a part is: { id, part, group, name, mat, v, t }.
//
//   clashesOf(parts, ctx) -> { clashes, open, flicker, head, unsure, thin, notes, ok, say? }
//
// v is in plan cells across (6 in) and inches up, in the parts and in everything in ctx. All the work is done in inches; every place handed back
// (`at`) is in cells and inches again, like the parts, so it can be drawn as it is.
//   ctx  slab    { z0, z1, rings, outer? }   the floor above. rings: its OPENING, any way round; a ring inside a ring is a piece of floor in it. outer: the slab's own edge (absent: it goes on for ever)
//        guards, walls   [mesh]              what stands near by, { v, t, id?, name? }
//        floor   0                           its height; absent or null: no floor
//        walk    [[x, y, z]...]              the nosing line, z on the line through the nosings (stairPlan's `walk`)
//        width                               inches; used only when no part has a top to walk on
//   clashes  [{ a, b, ka, kb, volume, depth, at, say }]   two solids share more than 0.02 cu in AND more than 1/64 in deep. `meets` excuses nothing. ka, kb: tread, sidewall... or slab, guard, wall, floor
//            depth = the biggest ball that fits in what they share, so a thin overlap along a curve is as deep as it is thin, not as its box is wide
//   open     [{ id, part, why, at?, n?, say }]   why: 'open' | 'inside out' | 'crosses itself' | 'no volume' | 'not a solid'
//   flicker  [{ a, b, ka, kb, area, width, at, say }]     faces of two parts within 1/64 in of one plane, looking the same way, over more than 1/64 in, not buried in or behind another solid
//   head     { value, at, over, on, low, blocks, say } | null      the least height, square up from the nosing line, over every place walked on; null: there is nothing to walk on. value null: nothing above.
//            low: under 80 in (advice). blocks: under 68 in, somebody of 5 ft 8 in cannot pass (geometry). A stair's own guard, handrail and light, up to 48 in above its nosings, are not overhead.
//   unsure   pairs that could not be decided. Never counted as good.     thin: parts with triangles of no area (section 3 forbids them; they do not make a clash)     notes: faces buried in a part, ids used twice, `meets` that name nothing
//   ok       no clash, nothing open, no flicker, nothing unsure, and nobody of 5 ft 8 in is stopped
import { minus, common, joined, trimmed, READY } from './csg.js';
import { closed, volume, plate, mapped } from './loft.js';

const CELL = 6;
export const TOL = { volume: 0.02, depth: 1 / 64, flicker: 1 / 64, head: 80, pass: 68, own: 48 };
const CROSS = 1e-4, WELD = 1e-5;      // inches: less than this through a face is rounding; corners nearer than this are one corner
const DIRS = [[0.2113, 0.3371, 0.9174], [-0.5423, 0.6137, 0.5739], [0.8017, -0.3259, 0.5011], [0.1379, -0.8803, 0.4539], [-0.7331, -0.4027, -0.5481]];

// ---------- small things in space ----------
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len = (a) => Math.hypot(a[0], a[1], a[2]);
const none = () => [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
const grow = (b, p) => { for (let k = 0; k < 3; k++) { if (p[k] < b[k]) b[k] = p[k]; if (p[k] > b[k + 3]) b[k + 3] = p[k]; } return b; };
const boxOf = (pts) => pts.reduce(grow, none()), wide = (b, e) => [b[0] - e, b[1] - e, b[2] - e, b[3] + e, b[4] + e, b[5] + e];
const meet = (a, b, e = 0) => a[0] <= b[3] + e && b[0] <= a[3] + e && a[1] <= b[4] + e && b[1] <= a[4] + e && a[2] <= b[5] + e && b[2] <= a[5] + e;
const back = (p) => [+(p[0] / CELL).toFixed(5), +(p[1] / CELL).toFixed(5), +p[2].toFixed(4)];

// boxes in boxes: find(box, fn) calls fn(i) for each triangle whose box touches; ray(p, d, fn) for each whose box the line from p meets
function tree(B) {
  const make = (I) => { const b = none(); for (const i of I) for (let k = 0; k < 3; k++) { if (B[i][k] < b[k]) b[k] = B[i][k]; if (B[i][k + 3] > b[k + 3]) b[k + 3] = B[i][k + 3]; }
    if (I.length <= 6) return { b, I }; let k = 0; for (const j of [1, 2]) if (b[j + 3] - b[j] > b[k + 3] - b[k]) k = j;
    I.sort((x, y) => B[x][k] + B[x][k + 3] - B[y][k] - B[y][k + 3]); const h = I.length >> 1; return { b, l: make(I.slice(0, h)), r: make(I.slice(h)) }; };
  const top = make(B.map((_, i) => i));
  const find = (q, fn, n = top) => { if (!meet(n.b, q)) return; if (n.I) { for (const i of n.I) if (meet(B[i], q)) fn(i); } else { find(q, fn, n.l); find(q, fn, n.r); } };
  const ray = (p, d, fn, n = top) => { let a = 0, z = Infinity; for (let k = 0; k < 3; k++) { if (Math.abs(d[k]) < 1e-14) { if (p[k] < n.b[k] || p[k] > n.b[k + 3]) return; continue; } let s = (n.b[k] - 1e-9 - p[k]) / d[k], e = (n.b[k + 3] + 1e-9 - p[k]) / d[k]; if (s > e) [s, e] = [e, s]; if (s > a) a = s; if (e < z) z = e; if (a > z) return; } if (n.I) for (const i of n.I) fn(i); else { ray(p, d, fn, n.l); ray(p, d, fn, n.r); } };
  return { find, ray };
}
// a mesh in inches, with what is asked of it again and again: normals (null where a triangle has no area), boxes, the tree
function body(v, t, more = {}) {
  const N = [], H = [], B = [];
  for (const [i, j, k] of t) { const a = v[i], b = v[j], c = v[k], n = crs(sub(b, a), sub(c, a)), l = len(n), e = Math.max(len(sub(b, a)), len(sub(c, a)), len(sub(c, b))); N.push(l > 1e-9 && l / e > 1e-7 ? [n[0] / l, n[1] / l, n[2] / l] : null); H.push(e ? l / e : 0); B.push(boxOf([a, b, c])); }
  let T = null; return { v, t, N, H, B, box: boxOf(v), get tree() { return T || (T = tree(B)); }, tri: (i) => t[i].map((q) => v[q]), ...more };
}
// where the line p + s d meets triangle i: { s, near (it ran along an edge, so the count can't be trusted) } or null
function strike(m, i, p, d) {
  const [a, b, c] = m.tri(i), e = sub(b, a), f = sub(c, a), h = crs(d, f), D = dot(e, h); if (!m.N[i] || Math.abs(D) < 1e-13) return null;
  const w = sub(p, a), u = dot(w, h) / D, q = crs(w, e), y = dot(d, q) / D; if (u < -1e-9 || y < -1e-9 || u + y > 1 + 1e-9) return null;
  return { s: dot(f, q) / D, out: dot(m.N[i], d) > 0, near: u < 1e-9 || y < 1e-9 || u + y > 1 - 1e-9 };
}
// how many times a mesh goes round a point: 1 in a sound solid, 0 outside it, 2 where it overlaps itself, below 0 where it is inside out
function winding(m, p) {
  for (const d of DIRS) { let n = 0, bad = false; m.tree.ray(p, d, (i) => { if (bad) return; const h = strike(m, i, p, d); if (!h || h.s < 0) return; if (h.near) bad = true; else n += h.out ? 1 : -1; }); if (!bad) return n; }
  return null;
}
const inside = (m, p) => p[0] > m.box[0] && p[0] < m.box[3] && p[1] > m.box[1] && p[1] < m.box[4] && p[2] > m.box[2] && p[2] < m.box[5] && winding(m, p) > 0;
function onTri(p, a, b, c) {      // the point of a triangle nearest to p
  const n = crs(sub(b, a), sub(c, a)), l = len(n), big = Math.max(dot(sub(b, a), sub(b, a)), dot(sub(c, a), sub(c, a)), dot(sub(c, b), sub(c, b))); if (l > 1e-7 * big) { const f = (u, v) => dot(crs(sub(v, u), sub(p, u)), n) >= 0; if (f(a, b) && f(b, c) && f(c, a)) return add(p, n, -dot(sub(p, a), n) / (l * l)); }
  let best = Infinity, at = a; for (const [u, v] of [[a, b], [b, c], [c, a]]) { const d = sub(v, u), k = dot(d, d), q = add(u, d, k ? Math.max(0, Math.min(1, dot(sub(p, u), d) / k)) : 0), e = len(sub(p, q)); if (e < best) { best = e; at = q; } } return at;
}

// ---------- one part by itself ----------
// Corners that were written down twice are made one, only when the mesh is not closed as it stands (two faces that do not share corners, for sharp edges in 3D)
function weld(m) {
  const at = new Map(), v = [], to = m.v.map((p) => { const c = p.map((x) => Math.floor(x / WELD)); for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) for (let k = -1; k < 2; k++) for (const q of at.get(`${c[0] + i},${c[1] + j},${c[2] + k}`) || []) if (len(sub(v[q], p)) <= WELD) return q; v.push(p); const k = c.join(), l = at.get(k); if (l) l.push(v.length - 1); else at.set(k, [v.length - 1]); return v.length - 1; });
  return { v, t: m.t.map((q) => q.map((i) => to[i])).filter(([a, b, c]) => a !== b && b !== c && c !== a) };
}
// an edge from p to q that goes right through triangle i, further than rounding on both sides and away from the triangle's own edges: where, or null
function pierces(m, p, q, i) {
  const n = m.N[i]; if (!n) return null; const [a, b, c] = m.tri(i), x = dot(sub(p, a), n), y = dot(sub(q, a), n); if (!(x > CROSS && y < -CROSS) && !(x < -CROSS && y > CROSS)) return null;
  const h = add(p, sub(q, p), x / (x - y)); for (const [u, w] of [[a, b], [b, c], [c, a]]) { const e = sub(w, u), l = len(e); if (dot(crs(e, sub(h, u)), n) < CROSS * l) return null; } return h;
}
function crossing(m) {
  let at = null; const n = m.t.length;
  for (let i = 0; i < n && !at; i++) if (m.N[i]) m.tree.find(m.B[i], (j) => {
    if (at || j <= i || !m.N[j]) return; const A = m.t[i], B = m.t[j], c = A.filter((x) => B.includes(x)); if (c.length === 3) return;
    if (c.length === 2) {      // folded flat back over its neighbour
      if (dot(m.N[i], m.N[j]) > -0.9999995) return; const [p, q] = c.map((x) => m.v[x]), a = m.v[A.find((x) => !c.includes(x))], b = m.v[B.find((x) => !c.includes(x))], e = sub(q, p), l = len(e), k = crs(m.N[i], e).map((x) => x / l), ha = dot(sub(a, p), k), hb = dot(sub(b, p), k);
      if (ha * hb > 0 && Math.min(Math.abs(ha), Math.abs(hb)) > TOL.depth) at = add(p, e, 0.5); return;
    }
    for (const [X, Y, y] of [[A, B, j], [B, A, i]]) for (let k = 0; k < 3 && !at; k++) { const p = X[k], q = X[(k + 1) % 3]; if (Y.includes(p) || Y.includes(q)) continue; at = pierces(m, m.v[p], m.v[q], y); }
  });
  return at;
}
function alone(part, k) {
  const id = part.id ?? `part ${k + 1}`, me = { id, part: part.part || 'part', group: part.group, name: part.name || part.part || id }, faults = [], bad = (why, say, at, n) => faults.push({ id, part: me.part, why, ...(at ? { at: back(at) } : {}), ...(n ? { n } : {}), say: `${me.name}: ${say}` });
  const v0 = (part.v || []).map((p) => [p[0] * CELL, p[1] * CELL, +p[2]]), t0 = (part.t || []).map((q) => [q[0], q[1], q[2]]);
  if (!t0.length || v0.some((p) => !p.every(Number.isFinite)) || t0.some((q) => q.some((i) => !v0[i]))) { bad('no volume', 'there is nothing there, or a corner has no place'); return { ...body([], []), ...me, faults, sound: false, thin: 0 }; }
  let r = { v: v0, t: t0 }; if (!closed(r)) r = weld(r);
  let m = body(r.v, r.t, me); m.faults = faults; m.sound = false; m.thin = m.N.filter((n) => !n).length; m.buried = 0;
  if (!closed(r)) { const c = new Map(); for (const [a, b, d] of r.t) for (const [p, q] of [[a, b], [b, d], [d, a]]) { const k = p < q ? `${p},${q}` : `${q},${p}`; c.set(k, (c.get(k) || 0) + (p < q ? 1 : -1)); } const E = [...c].filter(([, n]) => n), [p, q] = E[0][0].split(',').map(Number); bad('open', `it is not closed: ${E.length} edges have a face on one side only`, add(m.v[p], sub(m.v[q], m.v[p]), 0.5), E.length); return m; }
  const vol = volume(r); m.volume = vol;
  if (Math.abs(vol) < 1e-6) { bad('no volume', 'it has no volume'); return m; }
  if (vol < 0) { bad('inside out', 'its faces look inwards', m.v[0]); m = Object.assign(body(r.v, r.t.map(([a, b, c]) => [a, c, b]), me), { faults, sound: false, thin: m.thin, buried: 0, volume: -vol }); }
  let x = crossing(m); const step = Math.max(1, Math.ceil(m.t.length / 6000));
  // just under every face the part is there once; just over it, not at all. Finds what no edge shows: two pieces of the same section run into each other
  for (let i = 0; i < m.t.length && !x; i += step) { const n = m.N[i]; if (!n || m.H[i] < 2e-3) continue; const [a, b, c] = m.tri(i), g = [0, 1, 2].map((k) => (a[k] + b[k] + c[k]) / 3), e = Math.min(1e-5, m.H[i] * 0.02), w = winding(m, add(g, n, -e)); if (w === null || w === 1) { if (w === 1 && winding(m, add(g, n, e)) === 1) m.buried++; continue; } if (w > 1) x = g; else { bad('inside out', 'a piece of it looks inwards', g); break; } }
  if (x) bad('crosses itself', 'it runs through itself', x);
  // the same solid by the library: if that can't read it, no answer about it would mean anything
  m.t.forEach((q, i) => { q.s = i; }); const all = trimmed(m, [0, 0, 1], m.box[2] - 1); m.sound = !all.say && all.t.length > 0;
  if (!m.sound) bad('not a solid', 'it could not be read as a solid'); else if (!faults.length && Math.abs(volume(all) - m.volume) > 1e-6 * m.volume + 1e-4) { bad('crosses itself', 'its volume is not what its faces say'); }
  return m;
}

// ---------- two parts ----------
// the shortest arrow in the hull of some arrows of length 1: the way out of a corner, nothing when they pull all round
function outOf(U) { let w = U[0]; for (let k = 0; k < 80; k++) { let i = 0, m = Infinity; U.forEach((u, j) => { const d = dot(u, w); if (d < m) { m = d; i = j; } }); if (dot(w, w) - m < 1e-9) break; const d = sub(U[i], w), t = Math.min(1, -dot(w, d) / dot(d, d)); w = add(w, d, t); } return w; }
// The biggest ball that fits in a mesh: twice its radius is how deep a clash is, and its middle is where to point
export function depthOf(m0) {
  const m = body(m0.v, m0.t), S = []; if (!m.t.length) return { depth: 0, at: null };
  const step = Math.max(1, Math.ceil(m.t.length / 1500)), small = Math.min(1e-4, 0.01 * Math.max(1e-4, Math.min(...[0, 1, 2].map((k) => m.box[k + 3] - m.box[k]))));
  for (let i = 0; i < m.t.length; i += step) { if (!m.N[i]) continue; const T = m.tri(i), g = [0, 1, 2].map((k) => (T[0][k] + T[1][k] + T[2][k]) / 3), d = m.N[i].map((x) => -x);
    for (const p of [g, ...T.map((c) => add(g, sub(c, g), 0.6))]) { let s = Infinity; m.tree.ray(p, d, (j) => { const h = j === i ? null : strike(m, j, p, d); if (h && h.out && h.s > small * 0.01 && h.s < s) s = h.s; }); if (s < Infinity) S.push([s, add(p, d, s / 2)]); } }
  S.sort((a, b) => b[0] - a[0]); let best = 0, at = null;
  // the radius of the biggest ball round p, and (slack given) where it touches or nearly does
  const room = (p, slack = null) => { let r = Infinity; const C = []; for (let i = 0; i < m.t.length; i++) { const b = m.B[i], q = Math.hypot(Math.max(b[0] - p[0], 0, p[0] - b[3]), Math.max(b[1] - p[1], 0, p[1] - b[4]), Math.max(b[2] - p[2], 0, p[2] - b[5])); if (q < r * (1 + (slack || 0))) { const c = onTri(p, ...m.tri(i)), d = len(sub(p, c)); if (d < r) r = d; if (slack != null) C.push([d, c]); } } return slack == null ? r : C.filter(([d]) => d > 0 && d <= r * (1 + slack)).map(([d, c]) => sub(p, c).map((x) => x / d)); };
  // looked for both among the deepest places and all over, so that a lot of long thin ones can't hide a wider one
  const pick = S.length > 300 ? S.filter((_, i) => i < 100 || i % Math.ceil(S.length / 200) === 0) : S;
  const from = []; for (const [s, p] of pick) { if (s / 2 <= best) break; const r = room(p); if (r > best && winding(m, p) === 1) { best = r; at = p; from.push([r, p]); } }
  // then the ball is let grow: away from all it touches at once, never further than it reaches, so it can't leave the solid
  for (const [r0, p0] of from.slice(-3)) { let r = r0, p = p0; for (let slack = 0.3, n = 0; slack > 1e-3 && n < 150; n++) { const U = room(p, slack), w = U.length ? outOf(U) : [0, 0, 0], l = len(w); let up = false; if (l > 0.01) for (let t = 0.9 * r; t > 1e-4 * r; t /= 3) { const q = add(p, w, t / l), z = room(q); if (z > r * 1.00001 && winding(m, q) === 1) { r = z; p = q; up = true; break; } } if (!up) slack /= 3; } if (r > best) { best = r; at = p; } }
  return { depth: 2 * best, at };
}
// what two solids share: { volume, depth, at }, null when that is nothing that counts, or { say } when it can't be told
function shared(a, b) {
  let q = common(a, b);
  if (q.say) { const left = minus(a, [b]); if (left.say) return left; const v = a.volume - volume(left); if (v <= TOL.volume) return null; q = left.t.length ? minus(a, [left]) : a; if (q.say) return { volume: v, say: q.say }; }
  const v = q.t.length ? volume(q) : 0; if (v <= TOL.volume) return null; const d = depthOf(q); return d.depth > TOL.depth ? { volume: v, ...d } : null;
}
// A big part less everything that touches it: if it lost next to nothing, none of them clash, and that is one cut in place of many
function pairs(bodies, own) {
  const L = bodies.map((m, i) => i).filter((i) => bodies[i].sound).sort((a, b) => bodies[b].t.length - bodies[a].t.length), hits = [], unsure = [];
  L.forEach((i, n) => {
    const a = bodies[i], near = L.slice(n + 1).filter((j) => (own(i) || own(j)) && meet(a.box, bodies[j].box, -1e-7)); if (!near.length) return;
    const test = (list) => { if (list.length > 1) { const r = minus(a, list.map((j) => bodies[j])); if (!r.say && a.volume - volume(r) <= TOL.volume) return; if (list.length > 3) { const h = list.length >> 1; test(list.slice(0, h)); test(list.slice(h)); return; } }
      for (const j of list) { const s = shared(a, bodies[j]); if (s) (s.say ? unsure : hits).push([i, j, s]); } };
    test(near);
  });
  return { hits, unsure };
}
// convex ring p kept where f >= 0, f straight over the plane of the ring
const keep = (P, f) => { const out = []; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], x = f(a), y = f(b); if (x >= 0) out.push(a); if ((x >= 0) !== (y >= 0)) { const s = x / (x - y); out.push(a.map((q, k) => q + (b[k] - q) * s)); } } return out; };
const ringBig = (P) => { let n = [0, 0, 0], L = 0; for (let i = 0; i < P.length; i++) { if (i > 1) n = add(n, crs(sub(P[i - 1], P[0]), sub(P[i], P[0]))); for (let j = 0; j < i; j++) L = Math.max(L, len(sub(P[i], P[j]))); } const area = len(n) / 2; return { area, width: L ? area / L : 0 }; };
const midOf = (P) => P[0].map((_, k) => P.reduce((s, p) => s + p[k], 0) / P.length);
const over = (A, B, n) => { let P = A; for (let k = 0; k < 3 && P.length > 2; k++) { const u = B[k], e = crs(n, sub(B[(k + 1) % 3], u)); P = keep(P, (p) => dot(sub(p, u), e)); } return P; };
function flickers(a, b, hidden) {
  const [s, o] = a.t.length < b.t.length ? [a, b] : [b, a], e = TOL.flicker, zone = wide(o.box, e); let area = 0, best = null; const by = new Map();      // by the way the faces look, so that a thin box's top, bottom and ends are not added up as one wide face
  for (let i = 0; i < s.t.length; i++) { const n = s.N[i]; if (!n || !meet(s.B[i], zone)) continue;
    o.tree.find(wide(s.B[i], e), (j) => { const k = o.N[j]; if (!k || dot(n, k) < 0.9985) return;
      const c = o.v[o.t[j][0]], T = o.tri(j).map((p) => add(p, k, 0)); let P = over(s.tri(i), T, k); if (P.length < 3) return; const far = (p) => dot(sub(p, c), k); P = keep(P, (p) => e - far(p)); if (P.length > 2) P = keep(P, (p) => e + far(p)); if (P.length < 3) return;
      const q = ringBig(P), at = midOf(P); if (q.area < 1e-7 || hidden(add(at, n, e + 0.005))) return; area += q.area; const m = n.map(Math.abs), x = m.indexOf(Math.max(...m)), w = x * 2 + (n[x] > 0 ? 1 : 0), g = by.get(w) || { area: 0, B: none() }; by.set(w, g); g.area += q.area; for (const p of P) grow(g.B, p); if (!best || q.width > best.width) best = { ...q, at }; }); }
  if (!best) return null; const w = Math.max(best.width, ...[...by.values()].map(({ area: a, B }) => a / (len([B[3] - B[0], B[4] - B[1], B[5] - B[2]]) || 1))); return w > e ? { area, width: w, at: best.at } : null;
}

// ---------- what stands around ----------
const inRing = ([x, y], r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y) && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
const block = (ring, z0, z1) => { const r = ring.filter((p, i) => { const q = ring[(i + 1) % ring.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-7; }); const m = plate(r, [], z0, z1); return m.say ? m : mapped(m, ([x, d, y]) => [x, y, d]); };
// an outline without its needles: a corner the outline runs out to and straight back from, less than 0.005 in wide, is rounding and no opening
function unspiked(ring) { const r = ring.map((p) => [...p]); for (let i = 0, still = 0; r.length > 3 && still < r.length;) { const n = r.length; i %= n; const a = r[(i + n - 1) % n], p = r[i], b = r[(i + 1) % n], u = [a[0] - p[0], a[1] - p[1]], w = [b[0] - p[0], b[1] - p[1]], l = Math.max(Math.hypot(...u), Math.hypot(...w)); if (Math.hypot(...w) < 1e-4 || (u[0] * w[0] + u[1] * w[1] > 0 && Math.abs(u[0] * w[1] - u[1] * w[0]) < 0.005 * l)) { r.splice(i, 1); still = 0; i = Math.max(0, i - 1); } else { still++; i++; } } return r; }
// and an outline that comes back to one of its own corners is two outlines that meet there
function apart(r) { for (let i = 0; i < r.length; i++) for (let j = i + 2; j < r.length; j++) if (i + r.length - j > 1 && Math.hypot(r[i][0] - r[j][0], r[i][1] - r[j][1]) < 1e-3) return [...apart(r.slice(i, j)), ...apart([...r.slice(0, i), ...r.slice(j)])]; return r.length > 2 ? [r] : []; }
// the floor above, round its opening, as one solid
function slabOf(s, box) {
  const inch = (r) => r.map((p) => [p[0] * CELL, p[1] * CELL]), R = (s.rings || []).filter((r) => r?.length > 2).flatMap((r) => apart(unspiked(inch(r))).map(unspiked)), e = 24, bx = [Math.min(box[0], ...R.flat().map((p) => p[0])) - e, Math.min(box[1], ...R.flat().map((p) => p[1])) - e, Math.max(box[3], ...R.flat().map((p) => p[0])) + e, Math.max(box[4], ...R.flat().map((p) => p[1])) + e];
  let m = block(s.outer ? inch(s.outer) : [[bx[0], bx[1]], [bx[2], bx[1]], [bx[2], bx[3]], [bx[0], bx[3]]], s.z0, s.z1); if (m.say) return m;
  const deep = R.map((r) => R.filter((q) => q !== r && r.filter((p, i) => inRing([(p[0] + r[(i + 1) % r.length][0]) / 2, (p[1] + r[(i + 1) % r.length][1]) / 2], q)).length > r.length / 2).length);
  for (let d = 0; d <= Math.max(-1, ...deep); d++) { const P = R.filter((_, i) => deep[i] === d).map((r) => (d % 2 ? block(r, s.z0, s.z1) : block(r, s.z0 - 1, s.z1 + 1))), no = P.find((p) => p.say); if (no) return no; m = d % 2 ? joined([m, ...P]) : minus(m, P); if (m.say) return m; }
  return m;
}

// ---------- height over the head ----------
const WALKED = ['tread', 'landing', 'waist', 'slabedge'], NEXT = ['tread', 'riser', 'landing', 'waist', 'slabedge', 'lightstrip'], BESIDE = ['cap', 'handrail', 'bracket', 'post', 'glass', 'lightstrip'];
function headroom(own, around, ctx) {
  const walk = (ctx.walk || []).map((p) => [p[0] * CELL, p[1] * CELL, p[2]]), F = [];
  for (const m of own) if (WALKED.includes(m.part)) m.t.forEach((_, i) => { if (m.N[i] && m.N[i][2] > 0.9 && m.H[i] > 1e-3) F.push({ T: m.tri(i), m }); });
  if (!F.length && walk.length > 1) { const h = (ctx.width || 36) / 2; for (let i = 1; i < walk.length; i++) { const a = walk[i - 1], b = walk[i], d = [b[0] - a[0], b[1] - a[1]], l = Math.hypot(...d); if (l < 1e-6) continue; const s = [-d[1] / l * h, d[0] / l * h, 0]; const q = [add(a, s, -1), add(b, s, -1), add(b, s), add(a, s)]; F.push({ T: [q[0], q[1], q[2]] }, { T: [q[0], q[2], q[3]] }); } }
  if (!F.length) return null;
  const steps = F.filter((f) => f.m?.part === 'tread'), tops = [...new Set((steps.length > 1 ? steps : F).map((f) => Math.round(f.T[0][2] * 100) / 100))].sort((a, b) => a - b), gaps = tops.slice(1).map((z, i) => z - tops[i]).filter((d) => d > 3).sort((a, b) => a - b), R = Math.max(4, Math.min(13, gaps[gaps.length >> 1] || 8));
  // the height of the nosing line at a place walked on: from the nearest piece of the line that climbs past this step, not another turn's
  const near = (p, z) => { let d = Infinity, h = z; for (let i = 1; i < walk.length; i++) { const a = walk[i - 1], b = walk[i], u = b[2] - a[2]; let s0 = 0, s1 = 1; if (Math.abs(u) < 1e-9) { if (a[2] < z - 0.5 || a[2] > z + R + 0.5) continue; } else { s0 = (z - 0.5 - a[2]) / u; s1 = (z + R + 0.5 - a[2]) / u; if (s0 > s1) [s0, s1] = [s1, s0]; s0 = Math.max(0, s0); s1 = Math.min(1, s1); if (s0 > s1) continue; }
    const e = [b[0] - a[0], b[1] - a[1]], l = e[0] * e[0] + e[1] * e[1], s = Math.max(s0, Math.min(s1, l ? ((p[0] - a[0]) * e[0] + (p[1] - a[1]) * e[1]) / l : 0)), q = Math.hypot(a[0] + e[0] * s - p[0], a[1] + e[1] * s - p[1]); if (q < d - 1e-9) { d = q; h = a[2] + u * s; } } return Math.max(z, Math.min(z + R, h)); };
  // a place is walked on unless another part of the stair lies on it or stands there (the finish on a step, a side wall, the riser behind)
  const free = (p) => { const q = [p[0], p[1], p[2] + 0.02]; return !own.some((m) => inside(m, q)); };
  const G = []; let up = -Infinity; for (const m of [...own, ...around]) up = Math.max(up, m.box[5]);
  for (const f of F) {
    const [a, b, c] = f.T, g = midOf(f.T); if (f.m && f.m.part !== 'tread' && ![g, a, b, c].some((p) => free(add(p, sub(g, p), 0.02)))) { f.off = true; continue; }
    const B = boxOf(f.T), zone = [B[0], B[1], B[2] + 0.05, B[3], B[4], up + 1], T = f.T.map((p) => [p[0], p[1]]), s = Math.sign((T[1][0] - T[0][0]) * (T[2][1] - T[0][1]) - (T[1][1] - T[0][1]) * (T[2][0] - T[0][0])) || 1;
    const zAt = (x, y) => { const n = crs(sub(b, a), sub(c, a)); return a[2] - ((x - a[0]) * n[0] + (y - a[1]) * n[1]) / n[2]; };
    for (const m of [...own, ...around]) if (meet(m.box, zone)) m.tree.find(zone, (i) => {
      const n = m.N[i]; if (!n || n[2] > -1e-3) return; const O = m.tri(i); let P = O.map((p) => [p[0], p[1], 0]);
      for (let k = 0; k < 3 && P.length > 2; k++) { const u = T[k], w = T[(k + 1) % 3]; P = keep(P, (p) => s * ((w[0] - u[0]) * (p[1] - u[1]) - (w[1] - u[1]) * (p[0] - u[0]))); }
      if (P.length < 3 || ringBig(P).width < TOL.depth) return; const q = midOf(P);
      for (const p0 of [q, ...P]) { const d = [q[0] - p0[0], q[1] - p0[1]], l = Math.hypot(...d), e = l ? Math.min(0.3, TOL.depth / l) : 0, p = [p0[0] + d[0] * e, p0[1] + d[1] * e], z = zAt(...p), zo = O[0][2] - ((p[0] - O[0][0]) * n[0] + (p[1] - O[0][1]) * n[1]) / n[2]; if (zo < z + 0.02) continue;
        const h = near(p, z), gap = zo - h; if (!m.around && ((NEXT.includes(m.part) && zo < z + R + 1) || (gap < TOL.own && (BESIDE.includes(m.part) || m.group === 'rail' || m.group === 'light')))) continue; G.push([Math.max(0, gap), [p[0], p[1], z], m, f, h]); }
    });
  }
  // a solid that is around the place itself (a wall through a step) leaves no height at all
  if (F.every((f) => f.off)) return null; G.sort((a, b) => a[0] - b[0]); let tries = 0;
  for (const m of around) if (m.kind !== 'slab') for (const f of F) if (!f.off && meet(m.box, boxOf(f.T), 0)) { const g = midOf(f.T); if (inside(m, [g[0], g[1], g[2] + 0.02]) && free(g)) { G.unshift([0, g, m, f, g[2]]); break; } }
  for (const [gap, p, m, f, h] of G) { if (tries++ > 4e4) break; if (f.m && !free(p)) continue; const v = +gap.toFixed(3); return { value: v, at: back([p[0], p[1], h]), over: m.id, on: f.m ? f.m.id : null, low: v < TOL.head - 1e-6, blocks: v < TOL.pass - 1e-6, say: `${Math.round(v * 8) / 8} in of clear height under ${m.name.toLowerCase()}` }; }
  return { value: null, at: null, over: null, on: null, low: false, blocks: false, say: 'nothing overhead', ...(tries > 4e4 ? { unsure: true } : {}) };
}

// ---------- the check ----------
export function clashesOf(parts, ctx = {}) {
  const out = { clashes: [], open: [], flicker: [], head: null, unsure: [], thin: [], notes: [], ok: false }; if (!READY) return { ...out, say: 'The check could not be loaded' }; if (!parts?.length) return { ...out, say: 'There are no parts to check' };
  const own = parts.map(alone), ids = new Set(); for (const m of own) { out.open.push(...m.faults); if (m.thin) out.thin.push({ id: m.id, part: m.part, n: m.thin }); if (m.buried) out.notes.push(`${m.name}: ${m.buried} faces are buried inside it`); if (ids.has(m.id)) out.notes.push(`${m.id} is the id of two parts`); ids.add(m.id); }
  parts.forEach((p, i) => (p.meets || []).forEach((x) => { if (!ids.has(x)) out.notes.push(`${own[i].name} is said to meet ${x}, which is not there`); }));
  const box = own.filter((m) => m.t.length).reduce((b, m) => grow(grow(b, m.box.slice(0, 3)), m.box.slice(3)), none()), around = [];
  const stand = (x, kind, i, name) => { const m = alone({ ...x, id: x.id ?? (i == null ? kind : `${kind} ${i + 1}`), part: kind, name: x.name || name }, i || 0); m.kind = kind; m.around = true; if (!m.sound || m.faults.length) out.unsure.push({ a: m.id, b: null, say: `${m.name} could not be read as a solid: ${m.faults[0]?.why || ''}` }); if (m.t.length) around.push(m); };
  if (ctx.slab && box[0] < Infinity) { const s = slabOf(ctx.slab, box); if (s.say) out.unsure.push({ a: 'slab', b: null, say: `The slab above could not be made: ${s.say}` }); else if (s.t.length) stand({ v: s.v.map((p) => [p[0] / CELL, p[1] / CELL, p[2]]), t: s.t }, 'slab', null, 'The slab above'); }
  (ctx.guards || []).forEach((g, i) => stand(g, 'guard', i, 'A guard')); (ctx.walls || []).forEach((w, i) => stand(w, 'wall', i, 'A wall'));
  const all = [...own, ...around], { hits, unsure } = pairs(all, (i) => i < own.length), nm = (m) => (m.around ? m.name.toLowerCase() : m.name);
  const inch = (d) => (d < 1 ? `${+d.toFixed(3)}` : `${+d.toFixed(2)}`), clash = (a, b, s) => out.clashes.push({ a: a.id, b: b.id, ka: a.part, kb: b.part, volume: +s.volume.toFixed(4), depth: +s.depth.toFixed(4), at: s.at && back(s.at), say: `${a.name} passes through ${nm(b)}, ${inch(s.depth)} in deep` });
  for (const [i, j, s] of hits) { const [a, b] = all[i].around ? [all[j], all[i]] : [all[i], all[j]]; clash(a, b, s); }
  for (const [i, j, s] of unsure) out.unsure.push({ a: all[i].id, b: all[j].id, say: s.say });
  if (ctx.floor != null) for (const m of own) if (m.sound && m.box[2] < ctx.floor - TOL.depth) { const q = trimmed(m, [0, 0, -1], -ctx.floor); if (q.say) { out.unsure.push({ a: m.id, b: 'floor', say: q.say }); continue; } const v = q.t.length ? volume(q) : 0, d = v > TOL.volume ? depthOf(q) : null; if (d && d.depth > TOL.depth) clash(m, { id: 'floor', part: 'floor', name: 'the floor' }, { volume: v, ...d }); }
  const hidden = (p) => (ctx.floor != null && p[2] < ctx.floor) || all.some((m) => m.t.length && inside(m, p));
  for (let i = 0; i < own.length; i++) for (let j = i + 1; j < all.length; j++) { const a = all[i], b = all[j]; if (!a.t.length || !b.t.length || !meet(a.box, b.box, TOL.flicker)) continue; const f = flickers(a, b, hidden); if (f) out.flicker.push({ a: a.id, b: b.id, ka: a.part, kb: b.part, area: +f.area.toFixed(4), width: +f.width.toFixed(4), at: back(f.at), say: `${a.name} and ${nm(b)} show two faces in one plane` }); }
  out.head = headroom(own.filter((m) => m.t.length), around, ctx); if (out.head?.unsure) out.unsure.push({ a: 'head', b: null, say: 'The clear height could not be found' });
  out.clashes.sort((a, b) => b.volume - a.volume); out.ok = !out.clashes.length && !out.open.length && !out.flicker.length && !out.unsure.length && !out.head?.blocks; return out;
}
