// One-tap 2.5D cutaway (1 unit = 1 ft). Walls are not boxes: each wall is its solved plan outline
// (walls.js, the same polygons the plan draws) extruded to its own height. Joined walls touch face to face and
// never overlap, so the 3D is a set of separate, clean solids that agree with the plan exactly.
import * as THREE from '../vendor/three.module.js';
import { OrbitControls } from '../vendor/OrbitControls.js';
import { ringArea } from './walls.js';
import { buildLook, loadStyle, saveStyle, hexStr, LINE_PX, labMix } from './style.js';

const FT = 0.5;                    // cell -> ft
import { shapesOf, wallPrisms, DOOR_H, SILL, HEAD, CUT } from './prisms.js';
import { furnArt } from './render.js';
import { liftPiece } from './lift3d.js';
export { shapesOf, wallPrisms };

// ---------- pure geometry (tested in tests-walls.html) ----------
// slices side by side as one solid, without the faces they share
function sliceGeometry(sl) {
  const pos = [], tri = (...p) => p.forEach(([x, y, z]) => pos.push(x * FT, z, y * FT)), quad = (a, b, c, d) => { tri(a, b, c); tri(a, c, d); }, at = (p, z) => [p[0], p[1], z], near = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) < 1e-6;
  const area = (a, b) => b - a > 1e-6;
  for (const { ring: [A, B, C, D], z: [a0, b0, a1, b1] } of sl) {
    quad(at(A, a0), at(B, a1), at(B, b1), at(A, b0)); quad(at(C, a1), at(D, a0), at(D, b0), at(C, b1));      // the two faces of the wall
    quad(at(A, b0), at(B, b1), at(C, b1), at(D, b0)); quad(at(D, a0), at(C, a1), at(B, a1), at(A, a0));      // top and underside
    if (area(a0, b0) && !sl.some((s) => near(s.ring[1], A) && Math.abs(s.z[2] - a0) + Math.abs(s.z[3] - b0) < 1e-6)) quad(at(D, a0), at(A, a0), at(A, b0), at(D, b0));
    if (area(a1, b1) && !sl.some((s) => near(s.ring[0], B) && Math.abs(s.z[0] - a1) + Math.abs(s.z[1] - b1) < 1e-6)) quad(at(B, a1), at(C, a1), at(C, b1), at(B, b1));
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return g;
}
export function prismGeometry(pr) {
  if (pr.slices) return [sliceGeometry(pr.slices)];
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
  const count = new Map(), caps = prisms.filter((p) => p.corners);      // the wall over an arch runs on from the wall beside it: no line across its top
  const nearCap = (a, b, y) => caps.some((p) => Math.abs(p.y1 - y) < 1e-6 && [[1, 2], [3, 0]].some(([i, j]) => { const c = p.corners, d = (u, v) => Math.abs(u[0] - v[0]) + Math.abs(u[1] - v[1]); return Math.min(d(a, c[i]) + d(b, c[j]), d(a, c[j]) + d(b, c[i])) < 2 * p.near; }));
  for (const p of caps) for (const L of p.top) for (let i = 1; i < L.length; i++) segs.push([L[i - 1][0], p.y1, L[i - 1][1], L[i][0], p.y1, L[i][1], 'top']);
  for (const pr of walls) for (const r of pr.rings) for (let i = 0; i < r.length; i++) { const k = key(r[i], r[(i + 1) % r.length], pr.y1); count.set(k, (count.get(k) || 0) + 1); }
  for (const pr of walls) for (const r of pr.rings) for (let i = 0; i < r.length; i++) {
    const a = r[i], b = r[(i + 1) % r.length];
    if (count.get(key(a, b, pr.y1)) > 1 || (caps.length && nearCap(a, b, pr.y1))) continue;
    segs.push([a[0], pr.y1, a[1], b[0], pr.y1, b[1], 'top']);
  }
  // plan outline (the union) at the floor, and verticals at its corners up to the tallest wall there
  // (wall corners in a grid of 0.01 cells, so each is looked up instead of searched for among all of them)
  const grid = new Map(), G = 100; for (const pr of walls) for (const r of pr.rings) for (const q of r) { const k = `${Math.floor(q[0] * G)},${Math.floor(q[1] * G)}`, l = grid.get(k); if (l) l.push([q, pr.y1]); else grid.set(k, [[q, pr.y1]]); }
  const tops = (p) => { const i = Math.floor(p[0] * G), j = Math.floor(p[1] * G), out = []; for (let x = i - 1; x <= i + 1; x++) for (let y = j - 1; y <= j + 1; y++) for (const [q, t] of grid.get(`${x},${y}`) || []) if (Math.abs(q[0] - p[0]) < 1e-3 && Math.abs(q[1] - p[1]) < 1e-3) out.push(t); return out; };
  const topAt = (p) => Math.max(0, ...tops(p)), lowAt = (p) => Math.min(...tops(p));
  const outline = [...geo.plan, ...geo.apart.flatMap((g) => g.rings)];
  const openV = new Map();   // opening corners: a jamb runs from the sill (or the floor) to the head
  for (const pr of prisms) if (pr.part === 'sill' || pr.part === 'head') for (const r of pr.rings) for (const q of r) { const k = `${q[0].toFixed(3)},${q[1].toFixed(3)}`; const span = openV.get(k) || {}; span[pr.part] = pr; openV.set(k, span); }
  for (const pr of prisms) if (pr.corners) {      // an arch: its jambs run up to the spring line, then the curve itself on both faces
    for (const q of pr.corners) openV.set(`${q[0].toFixed(3)},${q[1].toFixed(3)}`, { done: true });
    pr.corners.forEach((q, i) => { if (pr.spring[i] > pr.from) segs.push([q[0], pr.from, q[1], q[0], pr.spring[i], q[1], 'opening']); });
    for (const L of pr.line) for (let i = 1; i < L.length; i++) segs.push([L[i - 1][0], L[i - 1][2], L[i - 1][1], L[i][0], L[i][2], L[i][1], 'opening']);
  }
  for (const r of outline) for (let i = 0; i < r.length; i++) {
    const a = r[i], b = r[(i + 1) % r.length];
    segs.push([a[0], 0, a[1], b[0], 0, b[1], 'base']);
    const k = `${a[0].toFixed(3)},${a[1].toFixed(3)}`;
    if (openV.get(k)?.done || caps.some((p) => p.corners.some((c) => Math.abs(c[0] - a[0]) + Math.abs(c[1] - a[1]) < p.near))) continue;
    if (openV.has(k)) { const sp = openV.get(k), y0 = sp.sill ? sp.sill.y1 : 0, y1 = sp.head ? sp.head.y0 : (sp.sill ? HEAD : DOOR_H); if (y1 > y0) segs.push([a[0], y0, a[1], a[0], y1, a[1], 'opening']); continue; }
    // a vertical only where the outline really turns: the facets of a curved wall (a few degrees each) stay smooth
    const z = r[(i - 1 + r.length) % r.length], u = [a[0] - z[0], a[1] - z[1]], w = [b[0] - a[0], b[1] - a[1]];
    const turn = Math.abs(Math.atan2(u[0] * w[1] - u[1] * w[0], u[0] * w[0] + u[1] * w[1]));
    const lo = lowAt(a);
    if (turn < 0.2 && lo >= topAt(a)) continue;
    segs.push([a[0], 0, a[1], a[0], topAt(a), a[1], 'crease']); if (lo < topAt(a)) segs.push([a[0], lo, a[1], a[0], topAt(a), a[1], 'crease']);
  }
  // the soffits and sills of openings
  for (const pr of prisms) if (pr.part !== 'wall' && pr.part !== 'glass' && !pr.slices) for (const r of pr.rings) for (let i = 0; i < r.length; i++) {
    const a = r[i], b = r[(i + 1) % r.length], y = pr.part === 'sill' ? pr.y1 : pr.y0;
    segs.push([a[0], y, a[1], b[0], y, b[1], 'opening']);
  }
  return segs;
}

// ---------- looks: pale surfaces + one ink colour (see looks.js) ----------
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

export function create3D(el, style = null) {      // style: the one chosen in the planner, so the first picture already has it
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  const PR = Math.min(window.devicePixelRatio || 1, 2); renderer.setPixelRatio(PR);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.VSMShadowMap;
  el.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  // Orthographic: parallel projection, no perspective shrink, so a 10 ft wall measures the same near and far.
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 8000);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true; controls.minZoom = 0.4; controls.maxZoom = 8;
  // true isometric: the eye always looks down at 35.26°, from one of the four corners. A drag turns it; let go and it settles on the
  // nearest corner, so every space is drawn at the same three equal axes. Off (setIso(false)): free to turn and tilt
  const ISO = Math.acos(1 / Math.sqrt(3)), QT = Math.PI / 2; let iso = true, aim = null, aimN = 0;
  const lockIso = (on) => { controls.minPolarAngle = on ? ISO : 0; controls.maxPolarAngle = on ? ISO : Math.PI; };
  const corner = (a) => Math.round((a - QT / 2) / QT) * QT + QT / 2;
  lockIso(true);
  controls.addEventListener('start', () => { aim = null; controls.enableDamping = true; });
  let aimTo = 0; controls.addEventListener('end', () => { if (iso && !kept) { controls.enableDamping = false; aim = corner(controls.getAzimuthalAngle()); aimTo = performance.now() + 300; } });      // no coasting: it settles straight onto the corner
  let reach = 20;
  const hemi = new THREE.HemisphereLight(0xffffff, 0xd8d4c8, 1.2); scene.add(hemi);
  const key = new THREE.DirectionalLight(0xffffff, 2.6); key.castShadow = true; scene.add(key, key.target);
  key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.03; key.shadow.radius = 9; key.shadow.blurSamples = 20;
  const fill = new THREE.DirectionalLight(0xffffff, 0.5); fill.position.set(-60, 40, 60); scene.add(fill);   // lifts the faces the camera sees
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShadowMaterial({ color: 0x1a1a18, opacity: 0.2 }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.02; ground.receiveShadow = true; scene.add(ground);
  const gFloor = new THREE.Group(), gFurn = new THREE.Group(), gWall = new THREE.Group(), gGuide = new THREE.Group(), gSite = new THREE.Group();
  scene.add(gFloor, gFurn, gWall, gGuide, gSite);
  const labels = ['01 · floor', '02 · furniture', '03 · walls'].map((t) => { const d = document.createElement('div'); d.textContent = t; d.style.cssText = 'position:absolute;pointer-events:none;font:11px ui-monospace,Menlo,monospace;letter-spacing:.06em;text-transform:uppercase;opacity:0;white-space:nowrap'; el.appendChild(d); return d; });
  let S = style || loadStyle(), L0 = buildLook(S), moving = false, calmT = 0;
  let site = {}, kept = null, last = null, running = false, framed = false, aspect = 1, bounds = { x0: 0, x1: 1, z0: 0, z1: 1 };
  let ex = 0, exV = 0, exTarget = 0;
  const lineMats = [], hatchU = { value: 0 }, spU = { value: 4.2 };
  const labMixHex = (a, b, t) => labMix(a, b, t);
  const lineMat = (hex, cls = 'crease') => {
    const m = new THREE.ShaderMaterial({
      uniforms: { uRes: { value: new THREE.Vector2(1, 1) }, uWidth: { value: 1 }, uColor: { value: new THREE.Vector3(...rgb(hex)) } },
      vertexShader: `uniform vec2 uRes; uniform float uWidth; attribute vec3 iA; attribute vec3 iB;
        void main(){ vec4 a = projectionMatrix*modelViewMatrix*vec4(iA,1.0); vec4 b = projectionMatrix*modelViewMatrix*vec4(iB,1.0);
          vec2 na = a.xy/a.w, nb = b.xy/b.w; vec2 d = (nb-na)*uRes; float L = length(d); vec2 dir = L>1e-4 ? d/L : vec2(1.0,0.0); vec2 nrm = vec2(-dir.y, dir.x);
          float t = position.x; vec2 px = mix(na,nb,t)*uRes*0.5; px += nrm*position.y*uWidth*0.5 + dir*(t*2.0-1.0)*uWidth*0.5;
          // pulled toward the eye by about a pixel and a half of real distance, never over 6 in: a share of the view depth
          // would be several feet with a large site loaded, and the walls would show through the roof
          float lift = clamp(3.0/(projectionMatrix[1][1]*uRes.y), 0.05, 0.5) * abs(projectionMatrix[2][2]);
          float z = mix(a.z/a.w, b.z/b.w, t) - min(lift, 0.0004); gl_Position = vec4(px*2.0/uRes, z, 1.0); }`,
      fragmentShader: `uniform vec3 uColor; void main(){ gl_FragColor = vec4(uColor, 1.0); }`,
    });
    m.userData.w = LINE_PX[cls];
    lineMats.push(m); return m;
  };
  // stroke widths are px at a 1600 px wide drawing, scaled by the real output width: the hierarchy survives any screen or export size
  const setWidths = () => { const v = new THREE.Vector2(); renderer.getDrawingBufferSize(v); const sc = (v.x / 1600) * L0.lw; for (const m of lineMats) { m.uniforms.uRes.value.copy(v); m.uniforms.uWidth.value = Math.max(0.7, m.userData.w * sc); } };

  function fitFrustum(a) {
    aspect = a;
    const halfH = Math.max(reach * 1.15, reach * 1.3 / a) * (1 + 0.7 * ex);
    camera.left = -halfH * a; camera.right = halfH * a; camera.top = halfH; camera.bottom = -halfH; camera.updateProjectionMatrix();
  }
  function resize() {
    const w = el.clientWidth, h = el.clientHeight; if (!w || !h) return;
    renderer.setSize(w, h, false); renderer.domElement.style.width = w + 'px'; renderer.domElement.style.height = h + 'px';
    setWidths(); fitFrustum(w / h);
  }
  const clear = (g) => { for (const c of [...g.children]) { g.remove(c); c.geometry?.dispose(); if (c.material && !lineMats.includes(c.material)) c.material.dispose(); } };

  function buildGuides() {
    clear(gGuide); if (ex < 0.01) return;
    const L = L0, top = 2 * GAP * ex + 8, pts = [];
    for (const x of [bounds.x0, bounds.x1]) for (const z of [bounds.z0, bounds.z1]) pts.push(x, 0, z, x, top, z);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const ln = new THREE.LineSegments(g, new THREE.LineDashedMaterial({ color: L.deep, dashSize: 0.7, gapSize: 0.6, transparent: true, opacity: Math.min(1, ex * 1.4) }));
    ln.computeLineDistances(); gGuide.add(ln);
  }

  function update(s, A, cut, sel, G, ST) {
    last = [s, A, cut, sel, G, ST];
    let topFt = 0;
    const L = L0; applyQuality();
    // the surroundings are only built again when they or the style change
    const sameSite = site.m && site.G === G && site.L === L; for (const g of [gFloor, gFurn, gWall]) clear(g); if (!sameSite) clear(gSite); lineMats.length = 0; const ox = A.ox || 0, oy = A.oy || 0;
    const W = A.W, H = A.H;
    renderer.setClearColor(L.bg); ground.material.color.setHex(L.dark ? 0x050a20 : 0x1a1a18); ground.material.opacity = L.shade * 0.75;
    key.castShadow = L.F.shadows; ground.visible = L.F.shadows; if (key.shadow.mapSize.x !== L.F.shadowRes) { key.shadow.mapSize.set(L.F.shadowRes, L.F.shadowRes); key.shadow.map?.dispose(); key.shadow.map = null; }
    hemi.intensity = L.amb * 1.5; hemi.groundColor.setHex(0xd8d4c8); key.intensity = L.sun * 1.7; fill.intensity = 1.7 * (1 - L.shade);
    for (const l of labels) l.style.color = hexStr(L.deep);
    // the sun lens, when on, becomes the key light; otherwise a fixed low light from the back-right so the shadows fall toward the camera
    const sn = A.sunNow, dir = sn && sn.up ? [sn.dx * Math.cos(sn.alt * Math.PI / 180), Math.sin(Math.max(8, sn.alt) * Math.PI / 180), sn.dy * Math.cos(sn.alt * Math.PI / 180)] : [0.5, 0.95, -0.4];
    const dl = Math.hypot(...dir); key.userData.dir = dir.map((v) => v / dl);
    const mk = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1, ...o });
    // tone shader: Lambert gives how lit a face is; the shader turns that into a tone between 'lit' and 'shade' of the paper/ink ramp
    // (OKLab, from style.js), and in Illustration adds engraved hatching whose density follows the tone.
    const toned = (light, dark, o = {}) => {
      const m = mk(0xffffff, o), u = { uLight: { value: new THREE.Color(light) }, uDark: { value: new THREE.Color(dark) }, uInk: { value: new THREE.Color(L.lines.crease) }, uHatch: hatchU, uSp: spU, uRef: { value: 1.9 } };
      m.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, u);
        sh.fragmentShader = 'uniform vec3 uLight; uniform vec3 uDark; uniform vec3 uInk; uniform float uHatch; uniform float uSp; uniform float uRef;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', `
          float tl = dot(outgoingLight, vec3(0.3333)); float tk = clamp(1.0 - tl / uRef, 0.0, 1.0);
          outgoingLight = mix(uLight, uDark, tk);
          if (uHatch > 0.001) {
            vec2 dir = normal.y > 0.6 ? vec2(0.0, 1.0) : (normal.x > 0.0 ? vec2(0.7071, -0.7071) : vec2(0.7071, 0.7071));
            float t1 = dot(gl_FragCoord.xy, dir) / uSp, t2 = dot(gl_FragCoord.xy, vec2(-dir.y, dir.x)) / uSp;
            float w1 = clamp((tk - 0.36) * 1.9, 0.0, 0.5), w2 = clamp((tk - 0.6) * 2.2, 0.0, 0.35);
            float a1 = fwidth(t1) + 0.001, a2 = fwidth(t2) + 0.001;
            float l1 = (1.0 - smoothstep(w1 - a1, w1 + a1, fract(t1))) * step(0.01, w1), l2 = (1.0 - smoothstep(w2 - a2, w2 + a2, fract(t2))) * step(0.01, w2);
            outgoingLight = mix(outgoingLight, uInk, max(l1, l2) * uHatch * 0.5);
          }
          #include <opaque_fragment>`);
      };
      m.customProgramCacheKey = () => 'toned';
      return m;
    };
    const wallM = toned(L.surfLit, L.surfShade), selM = toned(labMixHex(L.surfLit, L.accent, 0.22), labMixHex(L.surfShade, L.accent, 0.22)), glassM = mk(L.glass, { transparent: true, opacity: 0.5 }), floorM = toned(L.floor, L.surfLit), wetM = toned(L.wet, L.surfLit), furnM = toned(L.furnLight, L.furnDark);
    // the lifted pieces (lift3d.js): cushions and crowns are soft and see-through, the bold stroke is ink
    const liftM = { body: furnM, wet: wetM, soft: toned(L.furnLight, L.furnDark, { transparent: true, opacity: 0.78 }), bold: toned(labMixHex(L.furnDark, L.lines.crease, 0.7), L.lines.crease), crown: toned(L.furnLight, L.furnDark, { transparent: true, opacity: 0.42, depthWrite: false }) };
    const mullM = mk(L.lines.crease);
    const LM = {}; for (const c of ['section', 'silhouette', 'crease', 'opening', 'furniture']) LM[c] = lineMat(L.lines[c], c);
    const wallCls = { section: [], silhouette: [], crease: [], opening: [] }, furnSegs = [];
    const me = ST ? ST.levels[ST.cur] : null, meY = me ? me.elev / 12 : 0;
    // floors (flat, pale: the walls and furniture carry the colour); the level being edited shows its rooms, the others stand on their slabs
    const floorPos = new Map();      // one mesh per floor material, not one per strip: a big hall is thousands of strips
    for (const rm of A.rooms) {
      if (rm.open) continue;
      const m = /Bath|Half bath/.test(rm.tag) ? wetM : floorM;
      const set = new Set(rm.cells), done = new Set();
      for (const c of rm.cells) {
        if (done.has(c)) continue; let e = c; while (set.has(e + 1) && (e + 1) % W !== 0) { e++; done.add(e); } done.add(c);
        const x0 = ((c % W) + ox) * FT, x1 = x0 + (e - c + 1) * FT, z0 = (((c / W) | 0) + oy) * FT, z1 = z0 + FT, y = meY + 0.01;
        if (!floorPos.has(m)) floorPos.set(m, []); floorPos.get(m).push(x0, y, z0, x0, y, z1, x1, y, z1, x0, y, z0, x1, y, z1, x1, y, z0);
      }
    }
    for (const [m, pos] of floorPos) { const f = new THREE.Mesh(soup(pos), m); f.receiveShadow = true; gFloor.add(f); }
    // walls: the solved outlines, extruded; they cast the shadows. With levels, every level stands at its own floor, its
    // walls rising to the slab above; the slabs (derived from the walls, levels.js) sit between them. By default the view is
    // a cutaway into the level being edited: the levels below it, it, and no slab over it. "Whole building" (ST.whole) adds
    // the levels above and the roof. Cut at 4 ft cuts the level being edited (and never shows what is above it).
    const isSel = (id) => (sel instanceof Set ? sel.has(id) : id === sel);
    const addWalls = (LA, y, clearIn, active, cutHere) => {
      const prisms = wallPrisms(LA.geo, cutHere, clearIn);
      for (const pr of prisms) for (const g of prismGeometry(pr)) {
        g.translate(0, y, 0);
        const mesh = new THREE.Mesh(g, pr.part === 'glass' ? glassM : pr.part === 'mull' ? mullM : active && isSel(pr.id) ? selM : wallM);
        mesh.castShadow = pr.part !== 'glass'; mesh.receiveShadow = true; gWall.add(mesh);
      }
      // section poché: when the walls are cut, the cut faces are solid ink, like a drawn section
      if (cutHere) {
        const pocheM = new THREE.MeshBasicMaterial({ color: L.poche, side: THREE.DoubleSide });
        for (const pr of prisms) if (pr.part === 'wall') for (const { outer, holes } of shapesOf(pr.rings)) {
          const sh = new THREE.Shape(outer.map(([x, y]) => new THREE.Vector2(x * FT, -y * FT)));
          for (const h of holes) sh.holes.push(new THREE.Path(h.map(([x, y]) => new THREE.Vector2(x * FT, -y * FT))));
          const cap = new THREE.Mesh(new THREE.ShapeGeometry(sh), pocheM); cap.rotation.x = -Math.PI / 2; cap.position.y = y + pr.y1 + 0.02; gWall.add(cap);
        }
      }
      for (const [x0, y0, z0, x1, y1, z1, k] of wallEdges(LA.geo, prisms)) (wallCls[k === 'top' ? (cutHere ? 'section' : 'silhouette') : k === 'base' ? 'silhouette' : k] || wallCls.crease).push(x0 * FT, y0 + y, z0 * FT, x1 * FT, y1 + y, z1 * FT);
      for (const p of LA.furn) {
        if (p.f.hide) continue;
        const art = furnArt(p); if (art) { const o = liftPiece(p, art, y, liftM, FT); for (const m of o.meshes) gFurn.add(m); for (let i = 0; i < o.segs.length; i++) furnSegs.push(o.segs[i]); continue; }
        const R = p.draw, x = R.x * FT, z = R.y * FT, w = R.w * FT, d = R.h * FT, h = Math.max(0.04, p.def.h / 12);
        const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), p.def.wet ? wetM : furnM); b.position.set(x + w / 2, y + h / 2, z + d / 2); b.castShadow = true; b.receiveShadow = true; gFurn.add(b);
        furnSegs.push(...boxSegs(x, z, w, d, y, y + h));
      }
      topFt = Math.max(topFt, y + (clearIn ?? 96) / 12);
    };
    // a slab: the derived outline, extruded, with its outline drawn as silhouette
    const slabSegs = [];
    const addSlab = (rings, y0, y1) => {
      if (!rings || !rings.length || y1 <= y0) return;
      for (const geom of prismGeometry({ rings, y0, y1 })) {
        const m = new THREE.Mesh(geom, floorM); m.castShadow = true; m.receiveShadow = true; gFloor.add(m);
        const eg = new THREE.EdgesGeometry(geom, 20), p = eg.attributes.position.array; for (let k = 0; k < p.length; k++) slabSegs.push(p[k]); eg.dispose();
      }
      topFt = Math.max(topFt, y1);
    };
    // stairs (stairs.js): every tread and landing a solid block 10 in deep under its top, at its real height
    const addStairs = (plans, y) => {
      for (const pl of plans || []) for (const st of [...pl.steps, ...pl.landings]) {
        const top = y + st.top / 12, y0 = Math.max(y, top - 10 / 12);
        for (const geom of prismGeometry({ rings: [st.poly], y0, y1: top })) {
          const m = new THREE.Mesh(geom, active3dSel(pl.id) ? selM : floorM); m.castShadow = true; m.receiveShadow = true; gFloor.add(m);
          const eg = new THREE.EdgesGeometry(geom, 20), p = eg.attributes.position.array; for (let k = 0; k < p.length; k++) slabSegs.push(p[k]); eg.dispose();
        }
      }
    };
    const active3dSel = (id) => isSel(id);
    // a lift: its car standing at the lowest level; the shaft shows as the holes through the slabs and the walls around it
    const addLifts = (plans, y) => { for (const pl of plans || []) for (const geom of prismGeometry({ rings: [pl.outline], y0: y, y1: y + 7.5 })) {
      const m = new THREE.Mesh(geom, active3dSel(pl.id) ? selM : floorM); m.castShadow = true; m.receiveShadow = true; gFloor.add(m);
      const eg = new THREE.EdgesGeometry(geom, 20), p = eg.attributes.position.array; for (let k = 0; k < p.length; k++) slabSegs.push(p[k]); eg.dispose();
    } };
    if (!ST) { addWalls(A, 0, null, true, cut); addStairs(A.stairs, 0); addLifts((A.stairs || []).filter((p) => p.lift), 0); }
    else {
      ST.levels.forEach((l, i) => {
        if (i > ST.cur && (cut || !ST.whole && i > (ST.upto ?? 0))) return;
        const y = l.elev / 12, LA = i === ST.cur ? A : l.A;
        addSlab(ST.slabs[i], y - l.slab / 12, y);
        if (LA) addWalls(LA, y, l.clear, i === ST.cur, cut && i === ST.cur);
        addStairs(i === ST.cur ? A.stairs : l.stairs, y); addLifts(l.lifts, y);
      });
      const top = ST.levels[ST.levels.length - 1];
      if (ST.whole && !cut) addSlab(ST.roof, (top.elev + top.height - top.over) / 12, (top.elev + top.height) / 12);
      const sl = fatLines(slabSegs, LM.silhouette); if (sl) gFloor.add(sl);
    }
    // the unit's footprint, for the exploded guides and the ground
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (const rm of A.rooms) { x0 = Math.min(x0, (rm.minI + ox) * FT); x1 = Math.max(x1, (rm.maxI + 1 + ox) * FT); z0 = Math.min(z0, (rm.minJ + oy) * FT); z1 = Math.max(z1, (rm.maxJ + 1 + oy) * FT); }
    if (x1 > x0) bounds = { x0, x1, z0, z1 };
    // base slab (plinth) under the unit: gives the floor layer weight, and the exploded stack its bottom plate
    if (!ST && x1 > x0) {
      const sw = x1 - x0, sd = z1 - z0, slab = new THREE.Mesh(new THREE.BoxGeometry(sw, 0.6, sd), floorM); slab.position.set(x0 + sw / 2, -0.32, z0 + sd / 2); slab.castShadow = true; slab.receiveShadow = true; gFloor.add(slab);
      const sl = fatLines(boxSegs(x0, z0, sw, sd, -0.62, -0.02), LM.silhouette); if (sl) gFloor.add(sl);
    }
    for (const c of Object.keys(wallCls)) { const wl = fatLines(wallCls[c], LM[c]); if (wl) gWall.add(wl); }
    const fl = fatLines(furnSegs, LM.furniture); if (fl) gFurn.add(fl);
    if (!framed) {
      let cx0 = ox + W / 2, cz0 = oy + H / 2, w0 = W, h0 = H; const Lt = !A.rooms.length && G?.lot?.P;      // nothing built yet: the whole lot is what there is to look at
      if (Lt) { const X = Lt.map((q) => q[0]), Y = Lt.map((q) => q[1]), a = Math.min(...X), b = Math.max(...X), c = Math.min(...Y), d = Math.max(...Y); cx0 = (a + b) / 2; cz0 = (c + d) / 2; w0 = b - a; h0 = d - c; }
      controls.target.set(cx0 * FT, 0, cz0 * FT);
      reach = Math.max(Math.hypot(w0, h0) * FT / 2 * 1.05, topFt * 0.75); fitFrustum(aspect);
      const d = reach * 3; camera.position.set(cx0 * FT - d * 0.577, d * 0.577, cz0 * FT + d * 0.577); // true isometric
      camera.zoom = 1; camera.updateProjectionMatrix();
      ground.scale.set(reach * 9, reach * 9, 1); ground.position.x = cx0 * FT; ground.position.z = cz0 * FT;
      const sc = key.shadow.camera, r = reach * 1.8; sc.left = -r; sc.right = r; sc.top = r; sc.bottom = -r; sc.near = 1; sc.far = reach * 12; sc.updateProjectionMatrix();
      framed = true;
    }
    controls.minZoom = G ? 0.03 : 0.4;
    if (sameSite) lineMats.push(...site.m); else { const n = lineMats.length; if (G) addSite(G, mk, toned, L); site = { G, L, m: lineMats.slice(n) }; }
    if (G) {
      // orthographic: moving the camera back along its line changes nothing on screen, but keeps the whole site in front of it
      const need = G.radius * FT * 2.5, v = camera.position.clone().sub(controls.target), d = v.length();
      if (d < need) camera.position.copy(controls.target).add(v.multiplyScalar(need / d));
    }
    setWidths(); buildGuides();
  }

  // loose triangles as one geometry with flat normals
  const soup = (pos) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return g; };
  // The site in 3D: ground, streets and walks as flat ribbons (estimated widths), the lot line, and the neighbours extruded to
  // their heights. Assumed heights are see-through; buildings standing on the lot are ghosts (existing, to be replaced).
  // Tones come from the active style, so the context stays subordinate to the building.
  function addSite(G, mk, toned, L) {
    const M_FT = 1 / 0.3048, tone = (t) => labMix(L.paper, L.deep, t), group = gSite;
    // flat ground keeps the colour of the paper: under these lights a lit one goes white
    const plain = (c) => new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
    const groundM = plain(tone(0)), roadM = plain(tone(0.06)), walkM = plain(tone(0.03)), bM = toned(tone(0.03), tone(0.24)),
      bGuessM = toned(tone(0.03), tone(0.24), { transparent: true, opacity: 0.5, depthWrite: false }), exM = mk(0xffffff, { transparent: true, opacity: 0.22, depthWrite: false });
    const disc = new THREE.Mesh(new THREE.CircleGeometry(G.radius * FT * 1.02, 72), groundM);
    disc.rotation.x = -Math.PI / 2; disc.position.set(G.centre[0] * FT, -0.06, G.centre[1] * FT); group.add(disc);
    const ribbon = (P, w, y, m) => {
      const pos = [];
      for (let i = 0; i < P.length - 1; i++) {
        const [ax, ay] = P[i], [bx, by] = P[i + 1], Ln = Math.hypot(bx - ax, by - ay) || 1, nx = (-(by - ay) / Ln) * w / 2, ny = ((bx - ax) / Ln) * w / 2;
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
    lines(G.parcels.map((p) => p.P), true, tone(0.16), -0.01);
    lines(G.edges.map((e) => e.P), false, tone(0.28), -0.02);
    lines(G.buildings.filter((b) => b.way).map((b) => b.P), true, tone(0.3), 0.01);      // in the design's own place: an outline on the ground, no volume
    if (G.lot) lines([G.lot.P], true, L.deep, 0.02);
    // the neighbours in three meshes (known height, assumed height, on the lot), however many there are
    const solid = new Map(), edge = new Map(), into = (M, k, geom) => { if (!M.has(k)) M.set(k, []); const a = M.get(k), g = geom.index ? geom.toNonIndexed() : geom, p = g.attributes.position.array; for (let i = 0; i < p.length; i++) a.push(p[i]); if (g !== geom) g.dispose(); };
    for (const b of G.buildings) {
      if (b.way) continue;
      for (const geom of prismGeometry({ rings: [b.P], y0: 0, y1: b.height_m * M_FT })) {
        into(solid, b.onLot ? exM : b.height.basis === 'assumed' ? bGuessM : bM, geom);
        const eg = new THREE.EdgesGeometry(geom, 25); into(edge, b.onLot ? 0.2 : 0.34, eg); eg.dispose(); geom.dispose();
      }
    }
    for (const [m, pos] of solid) group.add(new THREE.Mesh(soup(pos), m));
    for (const [t, pos] of edge) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); group.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: tone(t) }))); }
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
  // adaptive quality: while the camera moves or the model is edited, drop to a light pass (no engraving, lower pixel ratio);
  // a moment after it stops, the full presentation quality returns. Geometry and analysis are never reduced.
  const applyQuality = () => {
    const full = !moving; hatchU.value = full ? L0.F.hatch : 0; spU.value = 4.2 * (full ? PR : 1);
    const want = full ? PR : 1; if (renderer.getPixelRatio() !== want) { renderer.setPixelRatio(want); resize(); }
  };
  const bump = () => { moving = true; applyQuality(); clearTimeout(calmT); calmT = setTimeout(() => { moving = false; applyQuality(); }, 220); };
  controls.addEventListener('change', () => { if (!api.noAdapt) bump(); });
  // whoever shows something over the view hears of a frame that differs from the one before it
  let seen = '', turn = 0;
  const told = () => { const k = `${turn}|${ex}|${moving}|${camera.zoom}|${camera.matrixWorld.elements.map((n) => n.toFixed(3))}|${el.clientWidth}x${el.clientHeight}`; if (k !== seen) { seen = k; api.onframe(renderer.domElement); } };
  function loop() {
    if (!running) return;
    // a lightly underdamped spring: the stack opens with a small settle, so it feels physical
    exV += (exTarget - ex) * 0.16; exV *= 0.78; ex += exV;
    if (Math.abs(exTarget - ex) < 0.0005 && Math.abs(exV) < 0.0005) { ex = exTarget; exV = 0; }
    if (loop.lastEx !== ex) { loop.lastEx = ex; fitFrustum(aspect); buildGuides(); }
    const kd = key.userData.dir || [0.6, 0.6, -0.5], t = controls.target;
    key.position.set(t.x + kd[0] * reach * 5, t.y + kd[1] * reach * 5, t.z + kd[2] * reach * 5); key.target.position.copy(t);
    if (aim != null) {      // settling onto the corner
      let d = aim - controls.getAzimuthalAngle(); d = Math.atan2(Math.sin(d), Math.cos(d));
      const q = Math.abs(d) < 0.002 ? d : d * 0.22, v = camera.position.clone().sub(t), c = Math.cos(q), sn = Math.sin(q);
      camera.position.set(t.x + v.x * c + v.z * sn, camera.position.y, t.z - v.x * sn + v.z * c); aimN = Math.abs(d) < 1e-5 ? aimN + 1 : 0; if (aimN > 12 && performance.now() > aimTo) aim = null; if (Math.abs(d) > 1e-5) bump();      // let go once the drag has stopped coasting
    }
    layout(); controls.update(); renderer.render(scene, camera); if (api.onframe) told(); requestAnimationFrame(loop);
  }
  const api = {
    show(s, A, cut, sel, G, ST) { turn++; resize(); update(s, A, cut, sel, G, ST); if (!running) { running = true; loop(); } },
    hide() { running = false; },
    resize,
    // look at one wall from its side n while its elevation is open, filling the view; null: back to where the camera was
    face(P, n, room, high = 0) {
      if (!P) { if (kept) { controls.target.copy(kept.t); camera.position.copy(kept.p); camera.zoom = kept.z; camera.clearViewOffset(); camera.updateProjectionMatrix(); kept = null; lockIso(iso); } return; }
      if (!framed) return; kept ||= { t: controls.target.clone(), p: camera.position.clone(), z: camera.zoom }; lockIso(false); aim = null;
      const a = P[0], b = P[P.length - 1], len = Math.hypot(b[0] - a[0], b[1] - a[1]) * FT || 1, t = new THREE.Vector3((a[0] + b[0]) / 2 * FT, Math.max(5, high / 2 - 2), (a[1] + b[1]) / 2 * FT), d = camera.position.distanceTo(controls.target);
      const along = [(b[0] - a[0]) * FT / len, (b[1] - a[1]) * FT / len], v = new THREE.Vector3(n[0] + along[0] * 0.32, 0.42, n[1] + along[1] * 0.32).normalize();
      controls.target.copy(t); camera.position.copy(t).add(v.multiplyScalar(d)); const w = el.clientWidth, h = el.clientHeight, [x0, y0, x1, y1] = room || [0, 0, w, h];      // the part of the view no panel covers
      camera.zoom = Math.min(8, (camera.right - camera.left) * ((x1 - x0) / w) * 0.82 / len, (camera.top - camera.bottom) * ((y1 - y0) / h) / (len * 0.2 + Math.max(18, high * 1.1 + 4))); camera.setViewOffset(w, h, (w - x0 - x1) / 2, (h - y0 - y1) / 2, w, h); camera.updateProjectionMatrix();
    },
    style: () => S,
    look: () => L0,
    setStyle(next) { turn++; S = next; L0 = buildLook(S); saveStyle(S); if (last) update(...last); return L0; },
    bump,
    setExploded(on) { exTarget = on ? 1 : 0; },
    exploded: () => exTarget === 1,
    iso: () => iso,
    eye: () => ({ az: (controls.getAzimuthalAngle() * 180) / Math.PI, tilt: 90 - (controls.getPolarAngle() * 180) / Math.PI }),      // which way the eye looks from, and how far down
    setIso(on) { iso = !!on; if (kept) return; lockIso(iso); if (iso) { const v = camera.position.clone().sub(controls.target), d = v.length(), a = controls.getAzimuthalAngle(); camera.position.set(controls.target.x + d * Math.sin(ISO) * Math.sin(a), controls.target.y + d * Math.cos(ISO), controls.target.z + d * Math.sin(ISO) * Math.cos(a)); controls.enableDamping = false; aim = corner(a); aimTo = performance.now() + 300; } bump(); },
    // a presentable PNG at 3x, with a small title line; the viewport is restored afterwards
    exportPNG(title = 'Stroom · test shell') {
      const w = el.clientWidth, h = el.clientHeight, old = renderer.getPixelRatio(), wasMoving = moving; moving = false; api.noAdapt = true;
      renderer.setPixelRatio(3); renderer.setSize(w, h, false); hatchU.value = L0.F.hatch; spU.value = 4.2 * 3; setWidths();
      layout(); renderer.render(scene, camera);
      const c = document.createElement('canvas'); c.width = renderer.domElement.width; c.height = renderer.domElement.height; const x = c.getContext('2d');
      x.drawImage(renderer.domElement, 0, 0);
      x.fillStyle = hexStr(L0.deep); x.font = `500 ${Math.round(c.height * 0.022)}px "Helvetica Neue", Arial, sans-serif`; x.fillText(title.toUpperCase(), c.width * 0.03, c.height * 0.965);
      renderer.setPixelRatio(old); renderer.setSize(w, h, false); moving = wasMoving; api.noAdapt = false; applyQuality(); setWidths();
      return c.toDataURL('image/png');
    },
  };
  return api;
}
