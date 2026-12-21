// lift3d.js: a piece of furniture in 3D is its plan mark lifted (2026-12-21). The same marks.js drawing becomes a body: the outline is the seat,
// the top or the whole case; the bold stroke stands up as the back or the headboard; soft fills become cushions and pillows; dots become stool
// posts and trunks; a tree's crown floats, frosted, over its trunk. Hairlines stay on the plan. Heights come from the piece's own height.
import * as THREE from '../vendor/three.module.js';
import { markOf, seedOf } from './marks.js';

const BACKS = new Set(['bed', 'bunk', 'crib', 'sofa', 'armchair', 'lounge', 'seat', 'daybed', 'booth']);
const TOPS = new Set(['table', 'meeting', 'coffee', 'side', 'desk', 'deskL', 'deskPair', 'drafting', 'reception']);
const LOW = new Set(['shrub', 'hedge', 'grass', 'agave']);
const rnd = (s) => () => (s = (s * 16807) % 2147483647) / 2147483647;

// plan cells from the piece's own inches, the way render.js turns them
function framer(p) {
  const r = p.rot, R = p.draw, Wd = p.win / 6, Dd = p.din / 6;
  return (u0, v0) => { const u = (p.flip ? p.win - u0 : u0) / 6, v = v0 / 6, [a, b] = r === 0 ? [u, v] : r === 1 ? [Dd - v, u] : r === 2 ? [Wd - u, Dd - v] : [v, Wd - u]; return [R.x + a, R.y + b]; };
}
const centre = (P) => { let x = 0, y = 0; for (const q of P) { x += q[0]; y += q[1]; } return [x / P.length, y / P.length]; };

/** The meshes and edge segments of one placed piece. FT: feet a cell; y: the floor it stands on (ft); M: { body, soft, bold, crown }. */
export function liftPiece(p, art, y, M, FT) {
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
