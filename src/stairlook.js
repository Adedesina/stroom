// stairlook.js: the parts of a stair on the screen (2026-12-23). One mesh a material, each with a colour and a finish of its own; a light strip that glows, and softly lights
// what lies next to it. The shapes come from stairdraw.js and are made once: moving or turning the stair only moves them.
import * as THREE from '../vendor/three.module.js';
import { bodiesFor, moveOf } from './stairdraw.js';

// 2700 K is warm, 4000 K nearly white
const warmth = (k) => { const u = Math.max(0, Math.min(1, ((k || 2700) - 2200) / 3300)); return new THREE.Color().setRGB(1, 0.72 + 0.24 * u, 0.4 + 0.52 * u, THREE.SRGBColorSpace); };
// what is on the graphics card stays there while the stair does not change: the view may let go of it at every edit, the last few are kept all the same
const kept = new Map(), hold = (k, make, most) => { let g = kept.get(k); if (g) { kept.delete(k); kept.set(k, g); return g; } g = make(); g.free = g.dispose; g.dispose = () => {}; g.most = most; kept.set(k, g); const L = [...kept].filter(([, q]) => q.most === most); if (L.length > most) { L[0][1].free(); kept.delete(L[0][0]); } return g; };
function geometryOf(B) {
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(B.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(B.nor, 3)); return g;
}
// veins of stone and the grain of wood are worked out in the stair's own space, so they stay where they are when it is moved
const NOISE = `
  float h3(vec3 p){ p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3)); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float n3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y), mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
  float fbm(vec3 p){ return 0.5 * n3(p) + 0.27 * n3(p * 2.1 + 7.3) + 0.15 * n3(p * 4.3 + 3.1) + 0.08 * n3(p * 8.7); }`;
function materialOf(B, tint) {
  const k = B.look, col = new THREE.Color(k.color); if (tint) col.lerp(new THREE.Color(tint), 0.22); if (k.glow) return new THREE.MeshBasicMaterial({ color: warmth(B.warm).lerp(new THREE.Color(0xffffff), 0.45), side: THREE.DoubleSide });
  const m = new THREE.MeshStandardMaterial({ color: col, roughness: k.rough, metalness: (k.metal || 0) * 0.35, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }), n = B.lit?.length || 0, kind = k.vein ? 1 : k.grain ? 2 : k.metal ? 3 : 0;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uWarm = { value: warmth(B.warm) }; sh.uniforms.uAmt = { value: k.vein || k.grain || k.metal || 0 };
    if (n) sh.uniforms.uLit = { value: B.lit.flat().map((q) => new THREE.Vector3(...q)) }; sh.vertexShader = `varying vec3 vP; varying vec3 vO;\n` + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n vP = position; vO = normal;`);
    sh.fragmentShader = `uniform vec3 uWarm; uniform float uAmt; varying vec3 vP; varying vec3 vO; ${n ? `uniform vec3 uLit[${n * 2}];` : ''}\n${NOISE}\n` + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      ${kind === 1 ? `{ float w = fbm(vP * 0.55); float v = 1.0 - abs(sin((dot(vP, vec3(0.62, 0.5, 0.86)) * 0.9 + w * 6.5))); float fine = 1.0 - abs(sin(dot(vP, vec3(-0.5, 0.7, 0.9)) * 2.3 + fbm(vP * 1.7) * 8.0)); float a = smoothstep(0.80, 1.0, v) * (0.35 + 0.65 * n3(vP * 0.8)) + 0.45 * smoothstep(0.90, 1.0, fine) * n3(vP * 1.3 + 4.0); diffuseColor.rgb *= 1.0 - uAmt * clamp(a, 0.0, 1.0) * vec3(0.42, 0.46, 0.50) - uAmt * 0.10 * w; }` : ''}
      ${kind === 2 ? `{ float g1 = fbm(vec3(vP.x * 1.1, vP.y * 9.0, vP.z * 9.0)); float g2 = n3(vec3(vP.x * 2.0, vP.y * 42.0, vP.z * 42.0)); diffuseColor.rgb *= 1.0 - uAmt * (0.42 * (g1 - 0.5) + 0.16 * g2); }` : ''}`)
      .replace('#include <opaque_fragment>', `${kind === 3 ? `{ vec3 N = normalize(normal); float r = pow(1.0 - abs(N.z), 2.0); float b = smoothstep(-0.2, 0.9, N.y) * 0.5 + 0.5 * smoothstep(0.25, 0.95, abs(N.x)); outgoingLight *= mix(1.0, 0.62 + 0.62 * b + 0.25 * r, uAmt); }` : ''}
      ${n ? `{ vec3 no = normalize(vO); float s = 0.0; for (int i = 0; i < ${n}; i++) { vec3 a = uLit[2 * i], e = uLit[2 * i + 1] - a; float q = dot(e, e); vec3 to = a + e * (q > 1e-8 ? clamp(dot(vP - a, e) / q, 0.0, 1.0) : 0.0) - vP; float d = length(to), f = dot(no, to) / max(d, 1e-4); s = max(s, (0.25 + 0.75 * f) * smoothstep(0.0, 0.12, f) * exp(-d * 2.6)); } outgoingLight += uWarm * s * 0.8; }` : ''}
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `stair${kind}/${n}`; return m;
}
const lights = new Map(), lightId = (L) => { const k = L.flat(2).map((x) => x.toFixed(2)).join(); if (!lights.has(k)) { if (lights.size > 200) lights.clear(); lights.set(k, `${++lightNo}`); } return lights.get(k); }; let lightNo = 0;
// the meshes of one stair, base feet up, and what its lines are drawn from: { meshes, lines: [{ m, matrix }] }. tint: the colour of what is picked
export function stairMeshes(pl, base, { tint = null } = {}) {
  const M = moveOf(pl), at = new THREE.Matrix4(); if (M) at.set(M.c, 0, -M.s, M.x / 2, 0, 1, 0, 0, M.s, 0, M.c, M.y / 2, 0, 0, 0, 1); at.elements[13] = base;
  const meshes = [], lines = [];
  for (const B of bodiesFor(pl)) {
    const key = `made|${B.mat}|${B.warm}|${B.lit ? lightId(B.lit) : ''}|${tint ?? ''}`, mesh = new THREE.Mesh(hold(B, () => geometryOf(B), 60), hold(key, () => materialOf(B, tint), 40)); mesh.matrixAutoUpdate = false; mesh.matrix.copy(at); mesh.castShadow = !B.look.glow; mesh.receiveShadow = !B.look.glow; mesh.userData.stair = pl.id; mesh.userData.mat = B.mat; meshes.push(mesh);
    if (B.ink.t.length) lines.push({ m: B.ink, matrix: at });
  }
  return { meshes, lines };
}
