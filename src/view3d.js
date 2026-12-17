// One-tap 2.5D cutaway (1 unit = 1 ft). Walls are not boxes: each wall is its solved plan outline
// (walls.js, the same polygons the plan draws) extruded to its own height. Joined walls touch face to face and
// never overlap, so the 3D is a set of separate, clean solids that agree with the plan exactly.
import * as THREE from '../vendor/three.module.js';
import { OrbitControls } from '../vendor/OrbitControls.js';
import { ringArea } from './walls.js';

const FT = 0.5;                    // cell -> ft
const DOOR_H = 80 / 12, SILL = 30 / 12, HEAD = 84 / 12, CUT = 4;

// ---------- pure geometry (tested in tests-walls.html) ----------
// Group rings into outlines with holes: a ring is a hole of the smallest ring of the other sign that contains it.
export function shapesOf(rings) {
  if (!rings.length) return [];
  const big = rings.reduce((a, r) => (Math.abs(ringArea(r)) > Math.abs(ringArea(a)) ? r : a));
  const outSign = Math.sign(ringArea(big));
  const outers = rings.filter((r) => Math.sign(ringArea(r)) === outSign).map((r) => ({ outer: r, holes: [] }));
  for (const h of rings.filter((r) => Math.sign(ringArea(r)) !== outSign)) {
    const host = outers.filter((o) => inside(h[0], o.outer)).sort((a, b) => Math.abs(ringArea(a.outer)) - Math.abs(ringArea(b.outer)))[0];
    if (host) host.holes.push(h);
  }
  return outers;
}
function inside([x, y], r) { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; }

// Every solid piece to extrude: the walls, and the pieces that fill their openings (door heads, window sills and heads, glass)
// clearIn (levels): the height up to the slab above. A wall with no height of its own rises to it; a taller one stops
// under it; a lower one (a half wall, a counter wall) keeps its own height.
export function wallPrisms(geo, cut = false, clearIn = null) {
  const out = [];
  for (const g0 of geo.walls.values()) {
    const g = clearIn == null ? g0 : { ...g0, h: g0.w && g0.w.height != null ? Math.min(g0.w.height, clearIn) : clearIn };
    const top = cut ? Math.min(CUT, g.h / 12) : g.h / 12;
    out.push({ id: g.id, part: 'wall', rings: g.rings, y0: 0, y1: top, h: g.h });
    for (const o of g.openings) {
      const sill = (o.sill ?? SILL * 12) / 12, head = Math.min(g.h / 12, (o.head ?? HEAD * 12) / 12);
      const pieces = o.kind === 'window' ? [[0, sill, 'sill'], [head, g.h / 12, 'head'], [sill, head, 'glass']] : [[DOOR_H, g.h / 12, 'head']];
      for (const [a, b, part] of pieces) { const y1 = Math.min(b, top); if (y1 > a) out.push({ id: g.id, part, rings: part === 'glass' && o.glass ? o.glass : o.rings, y0: a, y1, kind: o.kind }); }
      // curtain wall mullions and frames (full height, square to the wall), and transoms along each pane
      const quad = (p, t, along, across) => { const n = [-t[1], t[0]]; return [[p[0] - t[0] * along - n[0] * across, p[1] - t[1] * along - n[1] * across], [p[0] + t[0] * along - n[0] * across, p[1] + t[1] * along - n[1] * across], [p[0] + t[0] * along + n[0] * across, p[1] + t[1] * along + n[1] * across], [p[0] - t[0] * along + n[0] * across, p[1] - t[1] * along + n[1] * across]]; };
      if (o.mullions) o.mullions.forEach((p, i) => { const mw = Math.max(o.mullW || 0, 0.15) / 2; out.push({ id: g.id, part: 'mull', rings: [quad(p, o.mullT[i], mw, g.t / 2)], y0: 0, y1: top, kind: 'mull' }); });
      if (o.transoms && o.panes) for (const h of o.transoms) for (const [a, b] of o.panes) {
        const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 1e-6) continue; const t = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        const y = h / 12, hw = Math.max(o.mullW || 0.2, 0.15) * 0.25; if (y < top) out.push({ id: g.id, part: 'mull', rings: [quad(m, t, L / 2, g.t * 0.35)], y0: y - hw, y1: Math.min(top, y + hw), kind: 'mull' });
      }
    }
  }
  return out;
}
export function prismGeometry(pr) {
  const geoms = [];
  for (const { outer, holes } of shapesOf(pr.rings)) {
    const sh = new THREE.Shape(outer.map(([x, y]) => new THREE.Vector2(x * FT, -y * FT)));
    for (const h of holes) sh.holes.push(new THREE.Path(h.map(([x, y]) => new THREE.Vector2(x * FT, -y * FT))));
    const g = new THREE.ExtrudeGeometry(sh, { depth: pr.y1 - pr.y0, bevelEnabled: false, curveSegments: 1 });
    g.rotateX(-Math.PI / 2); g.translate(0, pr.y0, 0);
    geoms.push(g);
  }
  return geoms;
}
// Outline edges without the seams between joined walls: top edges shared by two walls of the same height are inside
// one continuous wall top, so they are skipped; vertical edges stand only at the corners of the plan outline.
export function wallEdges(geo, prisms) {
  const segs = [], key = (a, b, y) => { const k = (p) => `${p[0].toFixed(3)},${p[1].toFixed(3)}`; const [m, n] = [k(a), k(b)].sort(); return `${m}|${n}|${y.toFixed(3)}`; };
  const walls = prisms.filter((p) => p.part === 'wall');
  const count = new Map();
  for (const pr of walls) for (const r of pr.rings) for (let i = 0; i < r.length; i++) { const k = key(r[i], r[(i + 1) % r.length], pr.y1); count.set(k, (count.get(k) || 0) + 1); }
  for (const pr of walls) for (const r of pr.rings) for (let i = 0; i < r.length; i++) {
    const a = r[i], b = r[(i + 1) % r.length];
    if (count.get(key(a, b, pr.y1)) > 1) continue;
    segs.push([a[0], pr.y1, a[1], b[0], pr.y1, b[1]]);
  }
  // plan outline (the union) at the floor, and verticals at its corners up to the tallest wall there
  const topAt = (p) => Math.max(0, ...walls.filter((pr) => pr.rings.some((r) => r.some((q) => Math.abs(q[0] - p[0]) < 1e-3 && Math.abs(q[1] - p[1]) < 1e-3))).map((pr) => pr.y1));
  const lowAt = (p) => Math.min(...walls.filter((pr) => pr.rings.some((r) => r.some((q) => Math.abs(q[0] - p[0]) < 1e-3 && Math.abs(q[1] - p[1]) < 1e-3))).map((pr) => pr.y1));
  const outline = [...geo.plan, ...geo.apart.flatMap((g) => g.rings)];
  const openV = new Map();   // opening corners: a jamb runs from the sill (or the floor) to the head
  for (const pr of prisms) if (pr.part === 'sill' || pr.part === 'head') for (const r of pr.rings) for (const q of r) { const k = `${q[0].toFixed(3)},${q[1].toFixed(3)}`; const span = openV.get(k) || {}; span[pr.part] = pr; openV.set(k, span); }
  for (const r of outline) for (let i = 0; i < r.length; i++) {
    const a = r[i], b = r[(i + 1) % r.length];
    segs.push([a[0], 0, a[1], b[0], 0, b[1]]);
    const k = `${a[0].toFixed(3)},${a[1].toFixed(3)}`;
    if (openV.has(k)) { const sp = openV.get(k), y0 = sp.sill ? sp.sill.y1 : 0, y1 = sp.head ? sp.head.y0 : (sp.sill ? HEAD : DOOR_H); if (y1 > y0) segs.push([a[0], y0, a[1], a[0], y1, a[1]]); continue; }
    // a vertical only where the outline really turns: the facets of a curved wall (a few degrees each) stay smooth
    const z = r[(i - 1 + r.length) % r.length], u = [a[0] - z[0], a[1] - z[1]], w = [b[0] - a[0], b[1] - a[1]];
    const turn = Math.abs(Math.atan2(u[0] * w[1] - u[1] * w[0], u[0] * w[0] + u[1] * w[1]));
    const lo = lowAt(a);
    if (turn < 0.2 && lo >= topAt(a)) continue;
    segs.push([a[0], 0, a[1], a[0], topAt(a), a[1]]); if (lo < topAt(a)) segs.push([a[0], lo, a[1], a[0], topAt(a), a[1]]);
  }
  // the soffits and sills of openings
  for (const pr of prisms) if (pr.part !== 'wall' && pr.part !== 'glass') for (const r of pr.rings) for (let i = 0; i < r.length; i++) {
    const a = r[i], b = r[(i + 1) % r.length], y = pr.part === 'sill' ? pr.y1 : pr.y0;
    segs.push([a[0], y, a[1], b[0], y, b[1]]);
  }
  return segs;
}

export function create3D(el) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(window.devicePixelRatio || 1);
  renderer.setClearColor(0xecebe8);
  el.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  // Orthographic: parallel projection, no perspective shrink, so a 10 ft wall measures the same near and far.
  // The frustum is sized in feet (half-height `halfH`); zooming changes camera.zoom, never the position.
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 8000);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true; controls.minZoom = 0.4; controls.maxZoom = 8;
  let reach = 20;   // radius (ft) of the plan, set when the plan is framed
  scene.add(new THREE.HemisphereLight(0xffffff, 0xd8d4c8, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 1.4); sun.position.set(-20, 40, -10); scene.add(sun);
  let group = null, running = false, framed = false;

  let aspect = 1;
  function fitFrustum(a) {
    aspect = a;
    const halfH = Math.max(reach * 1.15, reach * 1.3 / a);   // the whole plan fits whichever side is tighter
    camera.left = -halfH * a; camera.right = halfH * a; camera.top = halfH; camera.bottom = -halfH;
    camera.updateProjectionMatrix();
  }
  function resize() {
    const w = el.clientWidth, h = el.clientHeight; if (!w || !h) return;
    renderer.setSize(w, h, false); renderer.domElement.style.width = w + 'px'; renderer.domElement.style.height = h + 'px';
    fitFrustum(w / h);
  }

  function update(s, A, cut, sel, G, ST) {
    if (group) { scene.remove(group); group.traverse((o) => { o.geometry?.dispose(); }); }
    group = new THREE.Group(); scene.add(group);
    const W = A.W, H = A.H;
    let topFt = 0;
    const mat = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9, side: THREE.DoubleSide, ...o });
    const wallM = mat(0xf2f0ea), selM = mat(0xd9d8d3), mullM = mat(0x55564f), glassM = mat(0xd8dcde, { transparent: true, opacity: 0.35 }), furnM = mat(0xffffff), wetM = mat(0xe9e8e4);
    const box = (x, z, w, d, y0, y1, m) => {
      if (w <= 0 || d <= 0 || y1 <= y0) return;
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, y1 - y0, d), m); b.position.set(x + w / 2, (y0 + y1) / 2, z + d / 2); group.add(b);
      const e = new THREE.LineSegments(new THREE.EdgesGeometry(b.geometry), new THREE.LineBasicMaterial({ color: 0x8a887f })); e.position.copy(b.position); group.add(e);
    };
    const me = ST ? ST.levels[ST.cur] : null, meY = me ? me.elev / 12 : 0;
    // floors (the level being edited: its rooms; the other levels stand on their slabs)
    const tint = { Bath: 0xf1f1ef, 'Half bath': 0xf1f1ef, Hall: 0xefeeeb, Closet: 0xe9e8e4 };
    for (const rm of A.rooms) {
      const m = mat(tint[rm.tag] || 0xf8f7f5);
      const set = new Set(rm.cells), done = new Set();
      for (const c of rm.cells) {
        if (done.has(c)) continue; let e = c; while (set.has(e + 1) && (e + 1) % W !== 0) { e++; done.add(e); } done.add(c);
        const f = new THREE.Mesh(new THREE.PlaneGeometry((e - c + 1) * FT, FT), m); f.rotation.x = -Math.PI / 2;
        f.position.set(((c % W) + (A.ox || 0) + (e - c + 1) / 2) * FT, meY + 0.01, (((c / W) | 0) + (A.oy || 0) + 0.5) * FT); group.add(f);
      }
    }
    // walls: the solved outlines, extruded. With levels, every level stands at its own floor, its walls rising to the
    // slab above; the slabs (derived from the walls, levels.js) sit between them. By default the view is a cutaway into
    // the level being edited: the levels below it, it, and no slab over it. "Whole building" (ST.whole) adds the levels
    // above and the roof. Cut at 4 ft cuts the level being edited (and never shows what is above it).
    const slabM = mat(0xe4e2dc), edgeM = new THREE.LineBasicMaterial({ color: 0x55564f });
    const addWalls = (LA, y, clearIn, active, cutHere) => {
      const prisms = wallPrisms(LA.geo, cutHere, clearIn);
      for (const pr of prisms) for (const g of prismGeometry(pr)) { g.translate(0, y, 0); group.add(new THREE.Mesh(g, pr.part === 'glass' ? glassM : pr.part === 'mull' ? mullM : active && (sel instanceof Set ? sel.has(pr.id) : pr.id === sel) ? selM : wallM)); }
      const pos = wallEdges(LA.geo, prisms).flatMap(([x0, y0, z0, x1, y1, z1]) => [x0 * FT, y0 + y, z0 * FT, x1 * FT, y1 + y, z1 * FT]);
      const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      group.add(new THREE.LineSegments(eg, edgeM));
      for (const p of LA.furn) {
        if (p.f.hide) continue;
        const R = p.draw; box(R.x * FT, R.y * FT, R.w * FT, R.h * FT, y, y + p.def.h / 12, p.def.wet ? wetM : furnM);
      }
      topFt = Math.max(topFt, y + (clearIn ?? 96) / 12);
    };
    const addSlab = (rings, y0, y1) => {
      if (!rings || !rings.length || y1 <= y0) return;
      for (const geom of prismGeometry({ rings, y0, y1 })) {
        group.add(new THREE.Mesh(geom, slabM));
        group.add(new THREE.LineSegments(new THREE.EdgesGeometry(geom, 20), edgeM));
      }
      topFt = Math.max(topFt, y1);
    };
    if (!ST) addWalls(A, 0, null, true, cut);
    else {
      const sf = ST.slabIn / 12;
      ST.levels.forEach((l, i) => {
        if (i > ST.cur && (cut || !ST.whole)) return;
        const y = l.elev / 12, LA = i === ST.cur ? A : l.A;
        addSlab(ST.slabs[i], i === 0 ? -sf : y - sf, y);
        if (LA) addWalls(LA, y, l.clear, i === ST.cur, cut && i === ST.cur);
      });
      const top = ST.levels[ST.levels.length - 1];
      if (ST.whole && !cut) addSlab(ST.roof, (top.elev + top.height) / 12 - sf, (top.elev + top.height) / 12);
    }
    if (G) addSite(G, mat);
    controls.minZoom = G ? 0.03 : 0.4;
    if (!framed) {
      const cx0 = (A.ox || 0) + W / 2, cz0 = (A.oy || 0) + H / 2;
      controls.target.set(cx0 * FT, 0, cz0 * FT);
      reach = Math.max(Math.hypot(W, H) * FT / 2 * 1.05, topFt * 0.75); fitFrustum(aspect);
      const d = reach * 3; camera.position.set(cx0 * FT - d * 0.577, d * 0.577, cz0 * FT + d * 0.577); // true isometric: equal angles to all three axes
      camera.zoom = 1; camera.updateProjectionMatrix();
      framed = true;
    }
    if (G) {
      // orthographic: moving the camera back along its line changes nothing on screen, but keeps the whole site in
      // front of it (otherwise the near half of the neighbourhood is cut off)
      const need = G.radius * FT * 2.5, v = camera.position.clone().sub(controls.target), d = v.length();
      if (d < need) camera.position.copy(controls.target).add(v.multiplyScalar(need / d));
    }
  }

  // The site in 3D: ground, streets and walks as flat ribbons (estimated widths), the lot line, and the neighbours
  // extruded to their heights. Heights that were assumed are see-through; buildings standing on the lot are ghosts
  // (existing, to be replaced).
  function addSite(G, mat) {
    const M_FT = 1 / 0.3048, groundM = mat(0xe2e0da), roadM = mat(0xd3d1cb), walkM = mat(0xeceae6), bM = mat(0xdddbd5),
      bGuessM = mat(0xdddbd5, { transparent: true, opacity: 0.5, depthWrite: false }), exM = mat(0xffffff, { transparent: true, opacity: 0.22, depthWrite: false });
    const disc = new THREE.Mesh(new THREE.CircleGeometry(G.radius * FT * 1.02, 72), groundM);
    disc.rotation.x = -Math.PI / 2; disc.position.set(G.centre[0] * FT, -0.06, G.centre[1] * FT); group.add(disc);
    const ribbon = (P, w, y, m) => {
      const pos = [];
      for (let i = 0; i < P.length - 1; i++) {
        const [ax, ay] = P[i], [bx, by] = P[i + 1], L = Math.hypot(bx - ax, by - ay) || 1, nx = (-(by - ay) / L) * w / 2, ny = ((bx - ax) / L) * w / 2;
        const q = [[ax + nx, ay + ny], [ax - nx, ay - ny], [bx - nx, by - ny], [bx + nx, by + ny]].map(([x, z]) => [x * FT, y, z * FT]);
        pos.push(...q[0], ...q[1], ...q[2], ...q[0], ...q[2], ...q[3]);
      }
      if (!pos.length) return;
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
      group.add(new THREE.Mesh(g, m));
    };
    const flat = (P, y, m) => {
      const sh = new THREE.Shape(P.map(([x, z]) => new THREE.Vector2(x * FT, -z * FT)));
      const g = new THREE.ShapeGeometry(sh); g.rotateX(-Math.PI / 2); g.translate(0, y, 0); group.add(new THREE.Mesh(g, m));
    };
    for (const f of G.surfaces) flat(f.P, f.kind === 'sidewalk' ? -0.03 : -0.04, f.kind === 'sidewalk' ? walkM : roadM);
    for (const r of G.roads) if (r.ribbon !== false) ribbon(r.P, r.w, -0.04, roadM);
    for (const r of G.walks) if (r.ribbon !== false) ribbon(r.P, r.w, -0.03, walkM);
    const lines = (rings, close, color, y) => {
      const pos = [];
      for (const P of rings) for (let i = 0; i < P.length - (close ? 0 : 1); i++) { const a = P[i], b = P[(i + 1) % P.length]; pos.push(a[0] * FT, y, a[1] * FT, b[0] * FT, y, b[1] * FT); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      group.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color })));
    };
    lines(G.parcels.map((p) => p.P), true, 0xbdbbb4, -0.01);
    lines(G.edges.map((e) => e.P), false, 0xa09e97, -0.02);
    if (G.lot) lines([G.lot.P], true, 0x111211, 0.02);
    for (const b of G.buildings) {
      const h = b.height_m * M_FT;
      for (const geom of prismGeometry({ rings: [b.P], y0: 0, y1: h })) {
        group.add(new THREE.Mesh(geom, b.onLot ? exM : b.height.basis === 'assumed' ? bGuessM : bM));
        group.add(new THREE.LineSegments(new THREE.EdgesGeometry(geom, 25), new THREE.LineBasicMaterial({ color: b.onLot ? 0xb0aea7 : 0x96948d })));
      }
    }
  }

  function loop() { if (!running) return; controls.update(); renderer.render(scene, camera); requestAnimationFrame(loop); }
  return {
    show(s, A, cut, sel, G, ST) { resize(); update(s, A, cut, sel, G, ST); if (!running) { running = true; loop(); } },
    hide() { running = false; },
    resize,
  };
}
