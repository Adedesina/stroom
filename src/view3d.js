// One-tap 2.5D cutaway: extrudes the same state into Three.js (1 unit = 1 ft).
import * as THREE from '../vendor/three.module.js';
import { OrbitControls } from '../vendor/OrbitControls.js';

const FT = 0.5; // cell -> ft
const WALL_H = 8, DOOR_H = 6.67, SILL = 2.5, HEAD = 7;

export function create3D(el) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(window.devicePixelRatio || 1);
  renderer.setClearColor(0xffffff);
  el.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(35, 1, 0.5, 500);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  scene.add(new THREE.HemisphereLight(0xffffff, 0xd8d4c8, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 1.4); sun.position.set(-20, 40, -10); scene.add(sun);
  let group = null, running = false, framed = false;

  function resize() {
    const w = el.clientWidth, h = el.clientHeight; if (!w || !h) return;
    renderer.setSize(w, h, false); renderer.domElement.style.width = w + 'px'; renderer.domElement.style.height = h + 'px';
    camera.aspect = w / h; camera.updateProjectionMatrix();
  }

  function update(s, A, cut) {
    if (group) { scene.remove(group); group.traverse((o) => { o.geometry?.dispose(); }); }
    group = new THREE.Group(); scene.add(group);
    const W = A.W, H = A.H, wallTop = cut ? 4 : WALL_H;
    const mat = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9, ...o });
    const wallM = mat(0xf2f0ea), capM = mat(0x2b2b28), glassM = mat(0x9cc7ee, { transparent: true, opacity: 0.35 }), furnM = mat(0xffffff), wetM = mat(0xdcebf8);
    const box = (x, z, w, d, y0, y1, m) => {
      if (w <= 0 || d <= 0 || y1 <= y0) return;
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, y1 - y0, d), m); b.position.set(x + w / 2, (y0 + y1) / 2, z + d / 2); group.add(b);
      const e = new THREE.LineSegments(new THREE.EdgesGeometry(b.geometry), new THREE.LineBasicMaterial({ color: 0x8a887f })); e.position.copy(b.position); group.add(e);
    };
    // floors
    const tint = { Bedroom: 0xeeedfe, Bath: 0xe6f1fb, 'Half bath': 0xe6f1fb, Hall: 0xf4f3ef, Closet: 0xeceae3 };
    for (const rm of A.rooms) {
      const m = mat(tint[rm.tag] || 0xfbf3e4);
      const set = new Set(rm.cells), done = new Set();
      for (const c of rm.cells) {
        if (done.has(c)) continue; let e = c; while (set.has(e + 1) && (e + 1) % W !== 0) { e++; done.add(e); } done.add(c);
        const f = new THREE.Mesh(new THREE.PlaneGeometry((e - c + 1) * FT, FT), m); f.rotation.x = -Math.PI / 2;
        f.position.set(((c % W) + (e - c + 1) / 2) * FT, 0, (((c / W) | 0) + 0.5) * FT); group.add(f);
      }
    }
    const t = 0.375; // wall thickness ft
    const seg = (v, c, lo, hi, y0, y1, m = wallM) => v ? box(c * FT - t / 2, lo * FT, t, (hi - lo) * FT, y0, y1, m) : box(lo * FT, c * FT - t / 2, (hi - lo) * FT, t, y0, y1, m);
    for (const sg of A.solids) seg(sg.v, sg.c, sg.lo, sg.hi, 0, wallTop);
    for (const d of A.doors) if (d.valid && !cut) seg(d.v, d.c, d.lo, d.hi, DOOR_H, WALL_H);
    // shell with window openings and the entry
    const sides = { N: [false, 0, W], S: [false, H, W], W: [true, 0, H], E: [true, W, H] };
    for (const [side, [v, c, len]] of Object.entries(sides)) {
      const holes = s.shell.windows.filter((w) => w.side === side).map((w) => [w.a, w.b, 'win']);
      if (s.shell.entry.side === side) holes.push([s.shell.entry.at, s.shell.entry.at + s.shell.entry.width, 'door']);
      holes.sort((a, b) => a[0] - b[0]);
      let cur = 0;
      for (const [a, b, kind] of holes) {
        seg(v, c, cur, a, 0, wallTop);
        if (kind === 'win') { seg(v, c, a, b, 0, Math.min(SILL, wallTop)); if (!cut) { seg(v, c, a, b, HEAD, WALL_H); seg(v, c, a, b, SILL, HEAD, glassM); } else seg(v, c, a, b, SILL, wallTop, glassM); }
        else if (!cut) seg(v, c, a, b, DOOR_H, WALL_H);
        cur = b;
      }
      seg(v, c, cur, len, 0, wallTop);
    }
    for (const p of A.furn) {
      const R = p.draw; box(R.x * FT, R.y * FT, R.w * FT, R.h * FT, 0, p.def.h / 12, p.def.wet ? wetM : furnM);
    }
    if (!framed) {
      controls.target.set(W * FT / 2, 0, H * FT / 2);
      camera.position.set(W * FT * 0.5, Math.max(W, H) * FT * 1.5, H * FT * 2.3);
      framed = true;
    }
    capM.dispose();
  }

  function loop() { if (!running) return; controls.update(); renderer.render(scene, camera); requestAnimationFrame(loop); }
  return {
    show(s, A, cut) { resize(); update(s, A, cut); if (!running) { running = true; loop(); } },
    hide() { running = false; },
    resize,
  };
}
