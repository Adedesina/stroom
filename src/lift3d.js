// lift3d.js: a piece of furniture in 3D is its plan mark lifted (2026-12-21). The same marks.js drawing becomes a body: the outline is the seat,
// the top or the whole case; the bold stroke stands up as the back or the headboard; soft fills become cushions and pillows; dots become stool
// posts and trunks; a tree's crown floats, frosted, over its trunk. Hairlines stay on the plan. Heights come from the piece's own height.
import * as THREE from '../vendor/three.module.js';
import { CARS, carHalf, markOf, seedOf } from './marks.js';
import { planArt } from './planart.js';
import { bodyOf } from './furn3d.js';

const BACKS = new Set(['bed', 'bunk', 'crib', 'sofa', 'armchair', 'lounge', 'seat', 'daybed', 'booth']);
const TOPS = new Set(['table', 'meeting', 'coffee', 'side', 'desk', 'deskL', 'deskPair', 'drafting', 'reception']);
// what the pieces that are still lifted from their plan are made of
const LIKE = { bunk: 'wood', crib: 'wood', daybed: 'cloth', luggage: 'wood', booth: 'leather', deskL: 'wood', deskPair: 'wood', drafting: 'wood', reception: 'wood', bidet: 'ceramic', seat: 'cloth', lantern: 'lamp' };
const LOW = new Set(['shrub', 'hedge', 'grass', 'agave']);
const rnd = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647;

// plan cells from the piece's own inches, the way render.js turns them
function framer(p) {
  const r = p.rot, R = p.draw, Wd = p.win / 6, Dd = p.din / 6;
  return (u0, v0) => { const u = (p.flip ? p.win - u0 : u0) / 6, v = v0 / 6, [a, b] = r === 0 ? [u, v] : r === 1 ? [Dd - v, u] : r === 2 ? [Wd - u, Dd - v] : [v, Wd - u]; return [R.x + a, R.y + b]; };
}
const centre = (P) => { let x = 0, y = 0; for (const q of P) { x += q[0]; y += q[1]; } return [x / P.length, y / P.length]; };

/** The same body for a drawing: closed meshes in inches, x and y in plan, z up, for project() (built.js). */
export function bodiesOf(p, art) {
  const out = []; for (const { geometry: g } of liftPiece(p, art, 0, {}, 1, true).meshes) {
    const P = g.attributes.position, I = g.index, v = [], at = new Map(), t = [], n = I ? I.count : P.count;
    const id = (i) => { const q = [P.getX(i) * 6, P.getZ(i) * 6, P.getY(i) * 12], k = q.map((x) => Math.round(x * 500)).join(); if (!at.has(k)) { at.set(k, v.length); v.push(q); } return at.get(k); };
    for (let i = 0; i < n; i += 3) { const f = [0, 1, 2].map((j) => id(I ? I.getX(i + j) : i + j)); if (new Set(f).size === 3) t.push(f); } g.dispose(); if (t.length) out.push({ v, t });
  } return out;
}
/** The meshes and edge segments of one placed piece. FT: feet a cell; y: the floor it stands on (ft); M: { body, soft, bold, crown, and for cars paint, pane, tyre }. */
export function liftPiece(p, art, y, M, FT, plain = false) {
  const [fam, opt = {}] = art, at = framer(p), H = Math.max(0.05, (p.f?.h ?? p.def.h) / 12), meshes = [], segs = [], seed = p.f?.id ? seedOf(p.f.id) : 0;
  const marks = markOf(art, p.win, p.din, seed), W = (u, v) => { const [x, z] = at(u, v); return [x * FT, z * FT]; };
  const edge = (g) => { const e = new THREE.EdgesGeometry(g, 28).attributes.position.array; for (let i = 0; i < e.length; i++) segs.push(e[i]); };
  // an outline raised from y0 to y1 (ft above the floor)
  const slab = (pts, y0, y1, mat, lined = true) => {
    if (pts.length < 3 || y1 - y0 < 0.005) return; const sh = new THREE.Shape(pts.map(([u, v]) => { const [x, z] = W(u, v); return new THREE.Vector2(x, -z); }));
    const g = new THREE.ExtrudeGeometry(sh, { depth: y1 - y0, bevelEnabled: false, curveSegments: 1 }); g.rotateX(-Math.PI / 2); g.translate(0, y + y0, 0);
    const m = new THREE.Mesh(g, mat); m.castShadow = mat !== M.crown; m.receiveShadow = true; meshes.push(m); if (lined) edge(g);
  };
  // a bold stroke stood up: a thin wall along it
  const fence = (pts, y0, y1, t = 0.11) => { for (let i = 0; i < pts.length - 1; i++) { const [ax, az] = W(...pts[i]), [bx, bz] = W(...pts[i + 1]), l = Math.hypot(bx - ax, bz - az); if (l < 0.01) continue; const g = new THREE.BoxGeometry(l + t * 0.6, y1 - y0, t); g.rotateY(-Math.atan2(bz - az, bx - ax)); g.translate((ax + bx) / 2, y + (y0 + y1) / 2, (az + bz) / 2); const m = new THREE.Mesh(g, M.bold); m.castShadow = true; meshes.push(m); } };
  const post = ([u, v], r, y0, y1, mat = M.bold) => { const [x, z] = W(u, v), g = new THREE.CylinderGeometry(r, r, y1 - y0, 18); g.translate(x, y + (y0 + y1) / 2, z); const m = new THREE.Mesh(g, mat); m.castShadow = true; m.receiveShadow = true; meshes.push(m); return g; };

  // made the way it is made (furn3d.js): one mesh for each material. plain: the simple body, for the drawings that work out every hidden line
  const made = plain ? null : bodyOf(art, p.win, p.din, H * 12, seed, planArt(art, p.win, p.din, seed) || marks);
  if (made) {
    const at3 = ([u, v, z]) => { const [x, q] = W(u, v); return [x, y + z / 12, q]; }, o = W(0, 0), a = W(1, 0), b = W(0, 1), turn = (b[0] - o[0]) * (a[1] - o[1]) - (a[0] - o[0]) * (b[1] - o[1]) < 0;
    for (const { m, smooth, V, F } of Object.values(made.by)) {
      const g = new THREE.BufferGeometry(), T = turn ? F.map(([i, j, k]) => [i, k, j]) : F, Q = V.map(at3); if (smooth) { g.setAttribute('position', new THREE.Float32BufferAttribute(Q.flat(), 3)); g.setIndex(T.flat()); } else g.setAttribute('position', new THREE.Float32BufferAttribute(T.flatMap((t) => t.flatMap((i) => Q[i])), 3)); g.computeVertexNormals();
      const e = new THREE.Mesh(g, M[m] || M.body); e.castShadow = m !== 'glass' && m !== 'rug'; e.receiveShadow = true; meshes.push(e);
    }
    for (const q of made.lines) segs.push(...at3(q)); return { meshes, segs };
  }
  if (LIKE[fam] && M[LIKE[fam]]) M = { ...M, body: M[LIKE[fam]] };
  if (fam === 'car') return car(p, opt, W, y, H, M, meshes, segs);
  if (fam === 'bike') return bike(p, W, y, H, M, meshes, segs);
  if (fam === 'tree') return tree(p, opt, marks, W, y, M, post, fence, meshes, segs, seed);
  if (fam === 'rug') { slab(marks[0].p, 0, 0.03, M.soft, false); return { meshes, segs }; }
  if (fam === 'liftMark') { slab(marks[0].p, 0, 0.03, M.soft); return { meshes, segs }; }
  if (fam === 'lantern' && opt.hung) { const [u, v] = centre(marks[0].p), [x, z] = W(u, v), r = (Math.min(p.win, p.din) / 24), g = new THREE.SphereGeometry(r, 24, 16); g.translate(x, y + 6.6, z); const m = new THREE.Mesh(g, M.soft); m.castShadow = true; meshes.push(m); post([u, v], 0.015, 6.6 + r, 8, M.bold); return { meshes, segs }; }

  const kind = opt.kind, bed = fam === 'bed' || fam === 'bunk' || fam === 'crib', seatLike = BACKS.has(fam) && !bed, top = TOPS.has(fam);
  const hb = bed ? Math.min(H, 2) : fam === 'seat' ? (kind === 'pouf' || kind === 'stool' ? H : kind === 'bar' ? H : Math.min(H, 1.5)) : seatLike ? Math.min(H, 1.45) : H;
  let body = false;
  for (const q of marks) {
    if (q.t) continue;
    if (q.ch) {                                     // the chairs at a table or desk, and the stools at a counter
      const sh = q.ch === 2 ? Math.min(2.5, Math.max(1.5, H - 0.55)) : 1.5;
      if (q.k === 'o' && q.f) slab(q.p, sh - 0.14, sh, M.body);
      else if (q.k === 's') fence(q.p, sh - 0.05, 2.9);
      else if (q.seat) { const [u, v, r] = q.seat; post([u, v], r / 12, sh - 0.12, sh, M.body); }
      else if (q.k === 'd' && q.ch === 2) post(q.dot.slice(0, 2), 0.04, 0, sh - 0.12);
      continue;
    }
    if (q.k === 'o' && q.f && !body) {
      body = true;
      if (top) { slab(q.p, H - 0.12, H, M.body); post(centre(q.p), Math.max(0.08, Math.min(p.win, p.din) / 140), 0, H - 0.12, M.bold); }
      else if (fam === 'seat' && kind === 'bar') slab(q.p, H - 0.14, H, M.body);
      else slab(q.p, 0, hb, p.def.wet ? M.wet || M.body : M.body);
      continue;
    }
    if (q.k === 's') {
      if (bed) fence(q.p, 0, Math.max(H + 1.3, 3.4), 0.16);
      else if (seatLike) { const runner = kind === 'rocking' && q.p.length === 2 && Math.abs(q.p[0][0] - q.p[1][0]) < 1; fence(q.p, 0, runner ? 0.25 : H, 0.12); }
      else fence(q.p, Math.max(0, hb - 0.08), hb + 0.03, 0.09);
      continue;
    }
    if (q.k === 'q') {
      if (top) slab(q.p, H, H + 0.06, M.soft, false);
      else if (fam === 'nightstand' || fam === 'side' || fam === 'dresser') { const [u, v] = centre(q.p), r = Math.min(p.win, p.din) / 70; post([u, v], 0.03, hb, hb + 1, M.bold); const [x, z] = W(u, v), g = new THREE.SphereGeometry(r * 1.6, 20, 14); g.translate(x, y + hb + 1.1, z); const m = new THREE.Mesh(g, M.soft); meshes.push(m); }
      else if (fam === 'plant') { const [u, v] = centre(q.p), [x, z] = W(u, v), r = p.win / 24; for (let i = 0; i < 3; i++) { const g = new THREE.SphereGeometry(r * (1 - i * 0.22), 22, 16); g.translate(x + Math.cos(i * 2.1) * r * 0.2, y + 1.4 + r * (0.8 + i * 0.6), z + Math.sin(i * 2.1) * r * 0.2); const m = new THREE.Mesh(g, M.crown); m.castShadow = true; meshes.push(m); } }
      else if (fam === 'lantern') { /* the light itself is in the body */ }
      else slab(q.p, hb, hb + (bed ? 0.38 : 0.32), M.soft, false);
      continue;
    }
    if (q.k === 'd') {
      if (fam === 'seat' && (kind === 'bar' || kind === 'pouf')) post(q.dot.slice(0, 2), 0.05, 0, H - 0.1);
      else if (fam === 'seat' && kind === 'windsor') post(q.dot.slice(0, 2), 0.03, hb, H);
      else if (fam === 'plant') post(q.dot.slice(0, 2), p.win / 60, 0, 1.4, M.bold);
    }
  }
  return { meshes, segs };
}

// triangles in the piece's own inches (u across, v along, z up) as one closed body, turned the right way out
function body(tris, W, y, mat, meshes, segs, crease = 0) {
  const at = ([u, v, z]) => { const [x, q] = W(u, v); return [x, y + z / 12, q]; }, T = tris.map((t) => t.map(at)); let vol = 0;
  for (const [a, b, c] of T) vol += a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(T.flatMap(([a, b, c]) => (vol < 0 ? [...a, ...c, ...b] : [...a, ...b, ...c])), 3)); g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat); m.castShadow = true; m.receiveShadow = true; meshes.push(m); if (crease) { const e = new THREE.EdgesGeometry(g, crease).attributes.position.array; for (let i = 0; i < e.length; i++) segs.push(e[i]); } return m;
}
// rings of the same number of points joined into a skin, the first and last closed
function skin(rings) {
  const o = [], n = rings[0].length; for (let k = 0; k + 1 < rings.length; k++) for (let i = 0; i < n; i++) { const j = (i + 1) % n, [a, b, c, d] = [rings[k][i], rings[k][j], rings[k + 1][j], rings[k + 1][i]]; o.push([a, b, c], [a, c, d]); }
  for (const [r, s] of [[rings[0], 1], [rings[rings.length - 1], 0]]) for (let i = 1; i + 1 < n; i++) o.push(s ? [r[0], r[i + 1], r[i]] : [r[0], r[i], r[i + 1]]); return o;
}
const boxOf = (u0, u1, v0, v1, z0, z1) => skin([z0, z1].map((z) => [[u0, v0, z], [u1, v0, z], [u1, v1, z], [u0, v1, z]]));
// a round bar from a to b, r inches thick
const bar = (a, b, r, n = 10) => { const d = [0, 1, 2].map((i) => b[i] - a[i]), l = Math.hypot(...d) || 1, q = d.map((x) => x / l), s = Math.abs(q[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0], X = (p, o) => [p[1] * o[2] - p[2] * o[1], p[2] * o[0] - p[0] * o[2], p[0] * o[1] - p[1] * o[0]], e = X(q, s), k = Math.hypot(...e), f = e.map((x) => x / k), g = X(q, f); return skin([a, b].map((c) => Array.from({ length: n }, (_, i) => { const t = (i / n) * Math.PI * 2; return c.map((x, j) => x + r * (Math.cos(t) * f[j] + Math.sin(t) * g[j])); }))); };

// A car: the body is one skin through sections from nose to tail, the glass a smaller one above the belt line, the roof a panel on posts, and four wheels
function car(p, { kind = 'sedan' }, W, y, Hft, M, meshes, segs) {
  const K = CARS[kind] || CARS.sedan, w = p.win, d = p.din, H = Hft * 12, v = (t) => d * (1 - t), c = w / 2, half = (t) => carHalf(w, d, t), lerp = (a, b, t) => a + (b - a) * Math.max(0, Math.min(1, t)), ease = (t) => { const q = Math.max(0, Math.min(1, t)); return q * q * (3 - 2 * q); };
  const sill = H * 0.15, belt = K.belt * H, top = (t) => (t < K.cowl ? lerp(K.nose * H * 0.86, K.nose * H, ease(t / 0.045)) + (belt - K.nose * H) * Math.max(0, (t - 0.03) / (K.cowl - 0.03)) : t > K.deck ? lerp(belt, K.tail * H * 0.94, ease((t - K.deck) / Math.max(0.01, 1 - K.deck))) : belt);
  const S = [0, 0.004, 0.012, 0.025, 0.045, 0.08, 0.13, 0.2, K.cowl, 0.36, 0.5, 0.64, 0.76, K.deck, ...[0.89, 0.93, 0.96, 0.975, 0.988, 0.996, 1].filter((t) => t > K.deck + 0.004)];
  // one section, from under the left side over the top to under the right: the sides lean in above the shoulder
  const ring = (t) => { const h = half(t), z = top(t), end = Math.min(t, 1 - t) < 0.01 ? 1.5 : 0, L = [[-h * 0.93, sill + end * 2], [-h, sill + (z - sill) * 0.2 + end], [-h, sill + (z - sill) * 0.66], [-(h - 1.6), z - 2.2 - end], [-(h - 6), z - end], [-h * 0.45, z + 0.7 - end]]; return [...L, ...L.map(([a, b]) => [-a, b]).reverse()].map(([u, z1]) => [c + u, v(t), z1]); };
  body(skin(S.map(ring)), W, y, (M.paint || M.body), meshes, segs, 34);
  // the glass: a ring at the belt line and one under the roof, both a little round at the corners
  const loop = (t0, t1, k0, k1, z) => [[t0, -k0 * 0.8], [t0, k0 * 0.8], [t0 + (t1 - t0) * 0.05, k0], [t1 - (t1 - t0) * 0.05, k1], [t1, k1 * 0.8], [t1, -k1 * 0.8], [t1 - (t1 - t0) * 0.05, -k1], [t0 + (t1 - t0) * 0.05, -k0]].map(([t, q]) => [c + q, v(t), z]);
  const kb = half(0.5) - 2.6, kr = half(0.5) * 0.79, low = loop(K.cowl, K.deck, kb - 1.5, kb - 1.5, belt - 0.5), high = loop(K.r0, K.r1, kr, kr * 0.98, H - 2.6); body(skin([low, high]), W, y, M.pane || M.soft, meshes, segs, 0);
  body(skin([high, loop(K.r0 + 0.006, K.r1 - 0.006, kr - 0.6, kr * 0.98 - 0.6, H - 0.7), loop(K.r0 + 0.05, K.r1 - 0.05, kr * 0.8, kr * 0.8, H)]), W, y, (M.paint || M.body), meshes, segs, 0); for (let i = 0; i < 8; i++) for (const q of [high, low]) for (const [u, s, z] of [q[i], q[(i + 1) % 8]]) { const [x, k] = W(u, s); segs.push(x, y + z / 12, k); }
  const mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t), post = (a, b, r = 1.1) => body(bar(a, b, r, 6), W, y, (M.paint || M.body), meshes, segs, 0);
  for (const [i, j] of [[1, 2], [0, 7], [3, 4], [6, 5]]) post(mix(low[i], low[j], 0.5), mix(high[i], high[j], 0.5));
  for (const t of K.posts) for (const [i, j] of [[2, 3], [7, 6]]) { const at = (q) => { const s = (v(t) - q[i][1]) / (q[j][1] - q[i][1]); return mix(q[i], q[j], s); }; post(at(low), at(high), 0.9); }
  // doors: the lines where they open; lights, mirrors and wheels
  const say = (a, b) => { for (const [u, s, z] of [a, b]) { const [x, k] = W(u, s); segs.push(x, y + z / 12, k); } }, doors = [K.cowl + 0.045, ...K.posts.filter((t) => t < K.r1), Math.min(0.74, K.deck - 0.02)].slice(0, kind === 'pickup' ? 3 : 4), h1 = half(0.5) + 0.15;
  for (const s of [-1, 1]) {
    for (const t of doors) say([c + s * h1, v(t), sill + 2], [c + s * h1, v(t), belt - 3]); say([c + s * h1, v(doors[0]), sill + 2], [c + s * h1, v(doors[doors.length - 1]), sill + 2]);
    body(boxOf(...(s < 0 ? [c - w / 2 - 6, c - w / 2 + 2] : [c + w / 2 - 2, c + w / 2 + 6]), v(K.cowl + 0.085), v(K.cowl + 0.05), belt - 1, belt + 5), W, y, (M.paint || M.body), meshes, segs, 30);
    const hl = half(0.012), ht = half(0.99); body(boxOf(...(s < 0 ? [c - hl * 0.98, c - hl * 0.58] : [c + hl * 0.58, c + hl * 0.98]), v(0.03), v(-0.003), K.nose * H * 0.68, K.nose * H * 0.84), W, y, M.soft, meshes, segs, 30); body(boxOf(...(s < 0 ? [c - ht, c - ht * 0.7] : [c + ht * 0.7, c + ht]), v(1.003), v(0.975), K.tail * H * 0.66, K.tail * H * 0.88), W, y, M.bold, meshes, segs, 30);
    for (const t of [0.185, 0.815]) { const r = H * 0.225, q = v(t), a = c + s * (w / 2 - 9), b = c + s * (w / 2 - 0.4); body(bar([a, q, r], [b, q, r], r, 28), W, y, M.tyre || M.bold, meshes, segs, 40); body(bar([b, q, r], [b + s * 0.3, q, r], r * 0.62, 20), W, y, M.soft, meshes, segs, 40); }
  }
  if (K.bed) body(boxOf(5, w - 5, 4, v(K.deck) - 4, belt - 1, belt + 1), W, y, M.tyre || M.bold, meshes, segs, 30);
  return { meshes, segs };
}
// a bicycle: two wheels, its frame, the bars and the saddle, all thin round bars
function bike(p, W, y, Hft, M, meshes, segs) {
  const w = p.win, d = p.din, H = Hft * 12, x = w / 2, r = d * 0.2, b = [x, r, r], f = [x, d - r, r], seat = [x, d * 0.35, H * 0.88], pedal = [x, d * 0.46, r * 0.85], head = [x, d - r * 1.55, H * 0.82], tube = (a, q, k = 0.7) => body(bar(a, q, k, 8), W, y, M.bold, meshes, segs, 0);
  for (const h of [b, f]) { const P = Array.from({ length: 24 }, (_, i) => { const t = (i / 24) * Math.PI * 2; return [x, h[1] + r * Math.cos(t), r + (r - 0.6) * Math.sin(t)]; }); P.forEach((q, i) => tube(q, P[(i + 1) % 24], 0.8)); for (let i = 0; i < 6; i++) tube(P[i * 2], P[i * 2 + 12], 0.18); }
  for (const [a, q] of [[b, pedal], [b, seat], [seat, pedal], [pedal, head], [[x, d * 0.36, H * 0.76], head], [f, [x, d - r * 1.7, H]]]) tube(a, q); tube([1, d - r * 1.8, H], [w - 1, d - r * 1.8, H]); body(boxOf(x - 3, x + 3, d * 0.27, d * 0.42, H * 0.88, H * 0.93), W, y, M.bold, meshes, segs, 30); return { meshes, segs };
}

// a tree: its trunk where the plan has the dot, its crown a frosted body at the height its kind grows to (typical, not surveyed)
function tree(p, opt, marks, W, y, M, post, fence, meshes, segs, seed) {
  const kind = opt.kind || 'broad', R = Math.min(p.win, p.din) / 24, r = rnd(seed || opt.seed || 7), low = LOW.has(kind);
  const tall = kind === 'cypress' ? Math.max(8, R * 8) : kind === 'palm' ? R * 2.6 : kind === 'conifer' ? R * 2.8 : low ? R * 1.3 : R * 1.75, base = low ? 0 : tall * (kind === 'conifer' ? 0.18 : kind === 'palm' ? 0.92 : 0.38);
  const dots = marks.filter((q) => q.k === 'd'), [cx, cz] = W(p.win / 2, p.din / 2), crown = (g, X, Y, Z) => { g.translate(X, Y, Z); const m = new THREE.Mesh(g, M.crown); m.castShadow = true; m.renderOrder = 2; meshes.push(m); };
  if (!low) for (const q of kind === 'flowering' ? dots.slice(-1) : dots.slice(0, 3)) post(q.dot.slice(0, 2), Math.max(0.12, Math.min(0.4, q.dot[2] / 12)), 0, base + (kind === 'palm' ? 0 : tall * 0.25), M.bold);
  if (kind === 'conifer') return crown(new THREE.ConeGeometry(R, tall - base, 32, 1), cx, y + base + (tall - base) / 2, cz), { meshes, segs };
  if (kind === 'cypress') { const g = new THREE.SphereGeometry(R, 24, 18); g.scale(1, (tall - base) / (2 * R), 1); crown(g, cx, y + base + (tall - base) / 2, cz); return { meshes, segs }; }
  if (kind === 'palm' || kind === 'bare') { for (const q of marks.filter((m) => m.crown)) fence(q.p, base + tall * 0.02, base + tall * 0.06, 0.12); if (kind === 'palm') { const g = new THREE.SphereGeometry(R * 0.95, 26, 10); g.scale(1, 0.12, 1); crown(g, cx, y + base, cz); } return { meshes, segs }; }
  if (kind === 'hedge') { const [x0, z0] = W(0, 0), [x1, z1] = W(p.win, p.din), hh = Math.max(2.5, p.din / 12); crown(new THREE.BoxGeometry(Math.abs(x1 - x0), hh, Math.abs(z1 - z0)), (x0 + x1) / 2, y + hh / 2, (z0 + z1) / 2); return { meshes, segs }; }
  const n = kind === 'multi' ? 3 : low ? 2 : 3 + Math.floor(r() * 3), lift = low ? R * 0.7 : base + (tall - base) * 0.55;
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2, d = i ? R * (0.25 + r() * 0.3) : 0, s = R * (i ? 0.55 + r() * 0.3 : 0.82), g = new THREE.SphereGeometry(s, 26, 18);
    g.scale(1, kind === 'willow' ? 0.85 : low ? 0.7 : 0.6 + r() * 0.15, 1); crown(g, cx + Math.cos(a) * d, y + lift + (r() - 0.5) * R * 0.3, cz + Math.sin(a) * d);
  }
  return { meshes, segs };
}
