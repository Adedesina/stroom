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
export function wallPrisms(geo, cut = false) {
  const out = [];
  for (const g of geo.walls.values()) {
    const top = cut ? Math.min(CUT, g.h / 12) : g.h / 12;
    out.push({ id: g.id, part: 'wall', rings: g.rings, y0: 0, y1: top, h: g.h });
    for (const o of g.openings) {
      const sill = (o.sill ?? SILL * 12) / 12, head = Math.min(g.h / 12, (o.head ?? HEAD * 12) / 12);
      const pieces = o.kind === 'window' ? [[0, sill, 'sill'], [head, g.h / 12, 'head'], [sill, head, 'glass']] : [[DOOR_H, g.h / 12, 'head']];
      for (const [a, b, part] of pieces) { const y1 = Math.min(b, top); if (y1 > a) out.push({ id: g.id, part, rings: part === 'glass' && o.glass ? o.glass : o.rings, y0: a, y1, kind: o.kind }); }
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

// ---------- looks (study-model palettes) ----------
// Reference language: pale massing, ONE strong colour for the subject, crisp ink outlines, soft cast shadows on a paper ground.
// `wall` is the subject colour; `ink` draws the outlines; `sun`/`amb` set how strong the shadows read (contrast).
export const LOOKS = {
  cobalt:    { label: 'Cobalt',    bg: 0xecebe8, ground: 0xf4f3f0, wall: 0x1f3fbf, floor: 0xf7f6f3, furn: 0xe2e7f7, glass: 0xaebbe8, ink: 0x0c1330, sun: 1.7, amb: 1.9, shade: 0.34 },
  crimson:   { label: 'Crimson',   bg: 0xecebe8, ground: 0xf4f3f0, wall: 0xc1213f, floor: 0xf7f6f3, furn: 0xf2e1e4, glass: 0xe3b9c1, ink: 0x1a0a0e, sun: 1.7, amb: 1.9, shade: 0.34 },
  timber:    { label: 'Timber',    bg: 0xf3f0ea, ground: 0xfaf8f4, wall: 0xf2efe8, floor: 0xfbfaf6, furn: 0xa77d61, glass: 0xd9ddde, ink: 0x2a2320, sun: 1.6, amb: 2.0, shade: 0.28 },
  blueprint: { label: 'Blueprint', bg: 0x213f88, ground: 0x2a4a9a, wall: 0x4a73c4, floor: 0x2f539f, furn: 0x6f93d8, glass: 0x8fb0e6, ink: 0xeaf1ff, sun: 1.1, amb: 2.0, shade: 0.5 },
  mono:      { label: 'Mono',      bg: 0xecebe8, ground: 0xf4f3f0, wall: 0xffffff, floor: 0xf7f6f3, furn: 0xffffff, glass: 0xd8dcde, ink: 0x111211, sun: 1.6, amb: 1.95, shade: 0.3 },
};
export const LOOK_ORDER = ['cobalt', 'crimson', 'timber', 'blueprint', 'mono'];
const GAP = 11;   // ft between layers when exploded

const rgb = (hex) => [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];

// Constant-pixel-width lines: one instanced quad per segment, built in the vertex shader (WebGL lines are always 1px).
function fatLines(segs, mat) {
  const n = segs.length / 6; if (!n) return null;
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const A = new Float32Array(n * 3), B = new Float32Array(n * 3);
  for (let k = 0; k < n; k++) { A.set(segs.slice(k * 6, k * 6 + 3), k * 3); B.set(segs.slice(k * 6 + 3, k * 6 + 6), k * 3); }
  g.setAttribute('iA', new THREE.InstancedBufferAttribute(A, 3)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(B, 3));
  g.instanceCount = n;
  const m = new THREE.Mesh(g, mat); m.frustumCulled = false; return m;
}
const boxSegs = (x, z, w, d, y0, y1) => {
  const X = [x, x + w], Z = [z, z + d], out = [];
  for (const y of [y0, y1]) { out.push(X[0], y, Z[0], X[1], y, Z[0], X[1], y, Z[0], X[1], y, Z[1], X[1], y, Z[1], X[0], y, Z[1], X[0], y, Z[1], X[0], y, Z[0]); }
  for (const a of X) for (const b of Z) out.push(a, y0, b, a, y1, b);
  return out;
};

export function create3D(el) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  const PR = Math.min(window.devicePixelRatio || 1, 2); renderer.setPixelRatio(PR);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.VSMShadowMap;
  el.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  // Orthographic: parallel projection, no perspective shrink, so a 10 ft wall measures the same near and far.
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 600);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true; controls.minZoom = 0.4; controls.maxZoom = 8;
  let reach = 20;
  const hemi = new THREE.HemisphereLight(0xffffff, 0xd8d4c8, 1.2); scene.add(hemi);
  const key = new THREE.DirectionalLight(0xffffff, 2.6); key.castShadow = true; scene.add(key, key.target);
  key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.03; key.shadow.radius = 9; key.shadow.blurSamples = 20;
  const fill = new THREE.DirectionalLight(0xffffff, 0.5); fill.position.set(-60, 40, 60); scene.add(fill);   // lifts the faces the camera sees
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShadowMaterial({ color: 0x1a1a18, opacity: 0.2 }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.02; ground.receiveShadow = true; scene.add(ground);
  const gFloor = new THREE.Group(), gFurn = new THREE.Group(), gWall = new THREE.Group(), gGuide = new THREE.Group();
  scene.add(gFloor, gFurn, gWall, gGuide);
  const labels = ['01 · floor', '02 · furniture', '03 · walls'].map((t) => { const d = document.createElement('div'); d.textContent = t; d.style.cssText = 'position:absolute;pointer-events:none;font:11px ui-monospace,Menlo,monospace;letter-spacing:.06em;text-transform:uppercase;opacity:0;white-space:nowrap'; el.appendChild(d); return d; });
  let look = LOOKS[localStorage.getItem('stroom.look')] ? localStorage.getItem('stroom.look') : 'cobalt';
  let last = null, running = false, framed = false, aspect = 1, bounds = { x0: 0, x1: 1, z0: 0, z1: 1 };
  let ex = 0, exV = 0, exTarget = 0;
  const lineMats = [];
  const lineMat = (hex) => {
    const m = new THREE.ShaderMaterial({
      uniforms: { uRes: { value: new THREE.Vector2(1, 1) }, uWidth: { value: 1.7 * PR }, uColor: { value: new THREE.Vector3(...rgb(hex)) } },
      vertexShader: `uniform vec2 uRes; uniform float uWidth; attribute vec3 iA; attribute vec3 iB;
        void main(){ vec4 a = projectionMatrix*modelViewMatrix*vec4(iA,1.0); vec4 b = projectionMatrix*modelViewMatrix*vec4(iB,1.0);
          vec2 na = a.xy/a.w, nb = b.xy/b.w; vec2 d = (nb-na)*uRes; float L = length(d); vec2 dir = L>1e-4 ? d/L : vec2(1.0,0.0); vec2 nrm = vec2(-dir.y, dir.x);
          float t = position.x; vec2 px = mix(na,nb,t)*uRes*0.5; px += nrm*position.y*uWidth*0.5 + dir*(t*2.0-1.0)*uWidth*0.5;
          float z = mix(a.z/a.w, b.z/b.w, t) - 0.0004; gl_Position = vec4(px*2.0/uRes, z, 1.0); }`,
      fragmentShader: `uniform vec3 uColor; void main(){ gl_FragColor = vec4(uColor, 1.0); }`,
    });
    lineMats.push(m); return m;
  };

  function fitFrustum(a) {
    aspect = a;
    const halfH = Math.max(reach * 1.15, reach * 1.3 / a) * (1 + 0.7 * ex);
    camera.left = -halfH * a; camera.right = halfH * a; camera.top = halfH; camera.bottom = -halfH; camera.updateProjectionMatrix();
  }
  function resize() {
    const w = el.clientWidth, h = el.clientHeight; if (!w || !h) return;
    renderer.setSize(w, h, false); renderer.domElement.style.width = w + 'px'; renderer.domElement.style.height = h + 'px';
    const v = new THREE.Vector2(); renderer.getDrawingBufferSize(v); for (const m of lineMats) m.uniforms.uRes.value.copy(v);
    fitFrustum(w / h);
  }
  const clear = (g) => { for (const c of [...g.children]) { g.remove(c); c.geometry?.dispose(); if (c.material && !lineMats.includes(c.material)) c.material.dispose(); } };

  function buildGuides() {
    clear(gGuide); if (ex < 0.01) return;
    const L = LOOKS[look], top = 2 * GAP * ex + 8, pts = [];
    for (const x of [bounds.x0, bounds.x1]) for (const z of [bounds.z0, bounds.z1]) pts.push(x, 0, z, x, top, z);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const ln = new THREE.LineSegments(g, new THREE.LineDashedMaterial({ color: L.ink, dashSize: 0.7, gapSize: 0.6, transparent: true, opacity: Math.min(1, ex * 1.4) }));
    ln.computeLineDistances(); gGuide.add(ln);
  }

  function update(s, A, cut, sel) {
    last = [s, A, cut, sel];
    const L = LOOKS[look];
    for (const g of [gFloor, gFurn, gWall]) clear(g); lineMats.length = 0;
    const W = A.W, H = A.H;
    renderer.setClearColor(L.bg); ground.material.color.setHex(look === 'blueprint' ? 0x0a1a45 : 0x1a1a18); ground.material.opacity = L.shade * 0.75;
    hemi.intensity = L.amb * 1.5; hemi.groundColor.setHex(L.bg === 0x213f88 ? 0x1a3270 : 0xd8d4c8); key.intensity = L.sun * 1.7; fill.intensity = 1.7 * (1 - L.shade);
    for (const l of labels) l.style.color = '#' + (look === 'blueprint' ? 'eaf1ff' : '3a3b38');
    // the sun lens, when on, becomes the key light; otherwise a fixed low light from the back-right so the shadows fall toward the camera
    const sn = A.sunNow, dir = sn && sn.up ? [sn.dx * Math.cos(sn.alt * Math.PI / 180), Math.sin(Math.max(8, sn.alt) * Math.PI / 180), sn.dy * Math.cos(sn.alt * Math.PI / 180)] : [0.5, 0.95, -0.4];
    const dl = Math.hypot(...dir); key.userData.dir = dir.map((v) => v / dl);
    const mk = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1, ...o });
    const wallM = mk(L.wall), selM = mk(new THREE.Color(L.wall).lerp(new THREE.Color(0xffffff), 0.4)), glassM = mk(L.glass, { transparent: true, opacity: 0.5 }), floorM = mk(L.floor), wetM = mk(new THREE.Color(L.floor).lerp(new THREE.Color(L.wall), 0.08)), furnM = mk(L.furn);
    const inkM = lineMat(L.ink);
    const wallSegs = [], furnSegs = [];
    // floors (flat, pale: the walls and furniture carry the colour)
    for (const rm of A.rooms) {
      const m = /Bath|Half bath/.test(rm.tag) ? wetM : floorM;
      const set = new Set(rm.cells), done = new Set();
      for (const c of rm.cells) {
        if (done.has(c)) continue; let e = c; while (set.has(e + 1) && (e + 1) % W !== 0) { e++; done.add(e); } done.add(c);
        const f = new THREE.Mesh(new THREE.PlaneGeometry((e - c + 1) * FT, FT), m); f.rotation.x = -Math.PI / 2; f.receiveShadow = true;
        f.position.set(((c % W) + (e - c + 1) / 2) * FT, 0, (((c / W) | 0) + 0.5) * FT); gFloor.add(f);
      }
    }
    // walls: the solved outlines, extruded; they cast the shadows
    const prisms = wallPrisms(A.geo, cut);
    for (const pr of prisms) for (const g of prismGeometry(pr)) { const mesh = new THREE.Mesh(g, pr.part === 'glass' ? glassM : pr.id === sel ? selM : wallM); mesh.castShadow = pr.part !== 'glass'; mesh.receiveShadow = true; gWall.add(mesh); }
    // section poché: when the walls are cut, the cut faces are solid ink, like a drawn section
    if (cut) {
      const pocheM = new THREE.MeshBasicMaterial({ color: L.ink, side: THREE.DoubleSide });
      for (const pr of prisms) if (pr.part === 'wall') for (const { outer, holes } of shapesOf(pr.rings)) {
        const sh = new THREE.Shape(outer.map(([x, y]) => new THREE.Vector2(x * FT, -y * FT)));
        for (const h of holes) sh.holes.push(new THREE.Path(h.map(([x, y]) => new THREE.Vector2(x * FT, -y * FT))));
        const cap = new THREE.Mesh(new THREE.ShapeGeometry(sh), pocheM); cap.rotation.x = -Math.PI / 2; cap.position.y = pr.y1 + 0.02; gWall.add(cap);
      }
    }
    for (const [x0, y0, z0, x1, y1, z1] of wallEdges(A.geo, prisms)) wallSegs.push(x0 * FT, y0, z0 * FT, x1 * FT, y1, z1 * FT);
    for (const p of A.furn) {
      const R = p.draw, x = R.x * FT, z = R.y * FT, w = R.w * FT, d = R.h * FT, h = p.def.h / 12;
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), p.def.wet ? wetM : furnM); b.position.set(x + w / 2, h / 2, z + d / 2); b.castShadow = true; b.receiveShadow = true; gFurn.add(b);
      furnSegs.push(...boxSegs(x, z, w, d, 0, h));
    }
    // the unit's footprint, for the exploded guides and the ground
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (const rm of A.rooms) { x0 = Math.min(x0, rm.minI * FT); x1 = Math.max(x1, (rm.maxI + 1) * FT); z0 = Math.min(z0, rm.minJ * FT); z1 = Math.max(z1, (rm.maxJ + 1) * FT); }
    if (x1 > x0) bounds = { x0, x1, z0, z1 };
    // base slab (plinth) under the unit: gives the floor layer weight, and the exploded stack its bottom plate
    if (x1 > x0) {
      const sw = x1 - x0, sd = z1 - z0, slab = new THREE.Mesh(new THREE.BoxGeometry(sw, 0.6, sd), floorM); slab.position.set(x0 + sw / 2, -0.32, z0 + sd / 2); slab.castShadow = true; slab.receiveShadow = true; gFloor.add(slab);
      const sl = fatLines(boxSegs(x0, z0, sw, sd, -0.62, -0.02), inkM); if (sl) gFloor.add(sl);
    }
    const wl = fatLines(wallSegs, inkM); if (wl) gWall.add(wl);
    const fl = fatLines(furnSegs, inkM); if (fl) gFurn.add(fl);
    if (!framed) {
      controls.target.set(W * FT / 2, 0, H * FT / 2);
      reach = Math.hypot(W, H) * FT / 2 * 1.05; fitFrustum(aspect);
      const d = reach * 3; camera.position.set(W * FT / 2 - d * 0.577, d * 0.577, H * FT / 2 + d * 0.577); // true isometric
      camera.zoom = 1; camera.updateProjectionMatrix();
      ground.scale.set(reach * 9, reach * 9, 1); ground.position.x = W * FT / 2; ground.position.z = H * FT / 2;
      const sc = key.shadow.camera, r = reach * 1.8; sc.left = -r; sc.right = r; sc.top = r; sc.bottom = -r; sc.near = 1; sc.far = reach * 12; sc.updateProjectionMatrix();
      framed = true;
    }
    for (const m of lineMats) { const v = new THREE.Vector2(); renderer.getDrawingBufferSize(v); m.uniforms.uRes.value.copy(v); }
    buildGuides();
  }

  const proj = new THREE.Vector3();
  function layout() {
    gFloor.position.y = 0; gFurn.position.y = ex * GAP; gWall.position.y = ex * 2 * GAP;
    const t = controls.target, ny = ex * GAP;  // keep the stack centred and the view angle unchanged while it opens
    if (Math.abs(t.y - ny) > 1e-4) { const dy = ny - t.y; t.y += dy; camera.position.y += dy; }
    const ty = [0, ex * GAP + 1, ex * 2 * GAP + 4];
    labels.forEach((l, i) => {
      proj.set(bounds.x1 + 5, ty[i], (bounds.z0 + bounds.z1) / 2).project(camera);
      l.style.opacity = String(Math.max(0, Math.min(1, (ex - 0.25) * 1.6)));
      l.style.left = ((proj.x * 0.5 + 0.5) * el.clientWidth + 8) + 'px'; l.style.top = ((-proj.y * 0.5 + 0.5) * el.clientHeight - 6) + 'px';
    });
  }
  function loop() {
    if (!running) return;
    // a lightly underdamped spring: the stack opens with a small settle, so it feels physical
    exV += (exTarget - ex) * 0.16; exV *= 0.78; ex += exV;
    if (Math.abs(exTarget - ex) < 0.0005 && Math.abs(exV) < 0.0005) { ex = exTarget; exV = 0; }
    if (loop.lastEx !== ex) { loop.lastEx = ex; fitFrustum(aspect); buildGuides(); }
    const kd = key.userData.dir || [0.6, 0.6, -0.5], t = controls.target;
    key.position.set(t.x + kd[0] * reach * 5, t.y + kd[1] * reach * 5, t.z + kd[2] * reach * 5); key.target.position.copy(t);
    layout(); controls.update(); renderer.render(scene, camera); requestAnimationFrame(loop);
  }
  const api = {
    show(s, A, cut, sel) { resize(); update(s, A, cut, sel); if (!running) { running = true; loop(); } },
    hide() { running = false; },
    resize,
    look: () => look,
    lookLabel: () => LOOKS[look].label,
    setLook(name) { if (!LOOKS[name]) return look; look = name; localStorage.setItem('stroom.look', name); if (last) update(...last); return look; },
    cycleLook() { return api.setLook(LOOK_ORDER[(LOOK_ORDER.indexOf(look) + 1) % LOOK_ORDER.length]); },
    setExploded(on) { exTarget = on ? 1 : 0; },
    exploded: () => exTarget === 1,
    // a presentable PNG at 3x, with a small title line; the viewport is restored afterwards
    exportPNG(title = 'Stroom · test shell') {
      const w = el.clientWidth, h = el.clientHeight, old = renderer.getPixelRatio();
      renderer.setPixelRatio(3); renderer.setSize(w, h, false);
      const v = new THREE.Vector2(); renderer.getDrawingBufferSize(v); for (const m of lineMats) { m.uniforms.uRes.value.copy(v); m.uniforms.uWidth.value = 1.7 * 3; }
      layout(); renderer.render(scene, camera);
      const c = document.createElement('canvas'); c.width = renderer.domElement.width; c.height = renderer.domElement.height; const x = c.getContext('2d');
      x.drawImage(renderer.domElement, 0, 0);
      x.fillStyle = look === 'blueprint' ? '#eaf1ff' : '#1a1a18'; x.font = `500 ${Math.round(c.height * 0.022)}px "Helvetica Neue", Arial, sans-serif`; x.fillText(title.toUpperCase(), c.width * 0.03, c.height * 0.965);
      renderer.setPixelRatio(old); renderer.setSize(w, h, false);
      renderer.getDrawingBufferSize(v); for (const m of lineMats) { m.uniforms.uRes.value.copy(v); m.uniforms.uWidth.value = 1.7 * old; }
      return c.toDataURL('image/png');
    },
  };
  return api;
}
