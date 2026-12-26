// stairlook.js: the parts of a stair on the screen (2026-12-23). One mesh a material, each with a colour and a finish of its own; a light strip that glows, and softly lights
// what lies next to it. The shapes come from stairdraw.js and are made once: moving or turning the stair only moves them.
import * as THREE from '../vendor/three.module.js';
import { bodiesFor, moveOf, lookOf } from './stairdraw.js';

// 2700 K is warm, 4000 K nearly white
const warmth = (k) => { const u = Math.max(0, Math.min(1, ((k || 2700) - 2200) / 3300)); return new THREE.Color().setRGB(1, 0.72 + 0.24 * u, 0.4 + 0.52 * u, THREE.SRGBColorSpace); };
// what is on the graphics card stays there while the stair does not change: the view may let go of it at every edit, the last few are kept all the same
const kept = new Map(); export const hold = (k, make, most) => { let g = kept.get(k); if (g) { kept.delete(k); kept.set(k, g); return g; } g = make(); g.free = g.dispose; g.dispose = () => {}; g.most = most; kept.set(k, g); const L = [...kept].filter(([, q]) => q.most === most); if (L.length > most) { L[0][1].free(); kept.delete(L[0][0]); } return g; };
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
  const m = new THREE.MeshStandardMaterial({ color: col, roughness: k.rough, metalness: (k.metal || 0) * 0.35, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 }), n = B.lit?.length || 0, kind = k.vein ? 1 : k.grain ? 2 : k.metal ? 3 : k.grit ? 4 : k.turf ? 5 : k.slabs ? 6 : k.scored ? 7 : 0;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uWarm = { value: warmth(B.warm) }; sh.uniforms.uAmt = { value: k.vein || k.grain || k.metal || k.grit || k.turf || k.slabs || k.scored || 0 }; sh.uniforms.uFine = { value: k.fine || 1 };
    if (n) sh.uniforms.uLit = { value: B.lit.flat().map((q) => new THREE.Vector3(...q)) }; sh.vertexShader = `varying vec3 vP; varying vec3 vO;\n` + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n vP = position; vO = normal;`);
    sh.fragmentShader = `uniform vec3 uWarm; uniform float uAmt; uniform float uFine; varying vec3 vP; varying vec3 vO; ${n ? `uniform vec3 uLit[${n * 2}];` : ''}\n${NOISE}\n` + sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      ${kind === 1 ? `{ // thin slanted streaks, as in a sawn slab: noise drawn out along the bed of the stone, and its ridges; some broad and soft, most fine
        vec3 t = vec3(0.86, 0.17, 0.48), nn = vec3(-0.44, 0.63, 0.64); vec3 bb = cross(t, nn); float w = fbm(vP * 0.33 + 3.0);
        vec3 q = vec3(dot(vP, t) * 0.24, dot(vP, nn) + 1.7 * (w - 0.5), dot(vP, bb) * 0.34);
        float a1 = 1.0 - abs(2.0 * fbm(q * vec3(1.0, 1.15, 1.0)) - 1.0), a2 = 1.0 - abs(2.0 * fbm(q * vec3(1.5, 3.1, 1.6) + 11.0) - 1.0), a3 = fbm(q * vec3(1.2, 5.5, 1.4) + 23.0), cloud = fbm(q * vec3(0.7, 0.8, 0.7) + 31.0);
        float px = clamp(1.6 * length(fwidth(q)), 0.0, 1.0), here = smoothstep(0.40, 0.66, cloud);
        float a = 0.62 * smoothstep(0.80, 1.0, a1) * (0.25 + 0.75 * here) + 0.55 * smoothstep(0.90 - 0.06 * px, 1.0, a2) * here + 0.34 * (a3 - 0.42) * (0.4 + here); diffuseColor.rgb *= 1.0 - uAmt * clamp(a, 0.0, 1.0) * vec3(0.62, 0.64, 0.66) - uAmt * 0.14 * max(cloud - 0.42, 0.0); }` : ''}
      ${kind === 5 ? `{ // mown grass: broad soft patches, and close by the fine blades; from afar the blades run together and only the patches stay
        float px = clamp(1.4 * length(fwidth(vP * 16.0)), 0.0, 1.0), broad = fbm(vP * 0.16 + 4.0) - 0.5, patchy = fbm(vP * 0.9 + 9.0) - 0.5, blade = n3(vP * vec3(22.0, 9.0, 13.0)) - 0.5; diffuseColor.rgb *= 1.0 + uAmt * (0.42 * broad + 0.22 * patchy + 0.55 * blade * (1.0 - px)); diffuseColor.rgb += uAmt * 0.05 * broad * vec3(1.0, 0.7, 0.1); }` : ''}
      ${kind === 6 ? `{ // pavers two feet by one and a third, half over: a dark joint, and no two quite the same tone
        vec2 s = vec2(2.0, 1.3333), q = vP.xz / s; float row = floor(q.y); q.x += 0.5 * mod(row, 2.0); vec2 f = fract(q), w = fwidth(vP.xz / s) + 0.012, e = min(f, 1.0 - f); float j = 1.0 - smoothstep(0.0, 1.0, min(e.x / (w.x * 1.2), e.y / (w.y * 1.2))), far = clamp(1.0 - 2.4 * max(w.x, w.y), 0.0, 1.0);
        float one = n3(vec3(floor(q.x) * 7.31, 1.7, row * 5.17)) - 0.5; diffuseColor.rgb *= 1.0 + uAmt * (0.2 * one + 0.1 * (fbm(vP * 2.2) - 0.5)); if (vO.y > 0.5) diffuseColor.rgb *= 1.0 - uAmt * 0.42 * j * far; }` : ''}
      ${kind === 7 ? `{ // a sidewalk: poured in one, scored every five feet
        vec2 q = vP.xz / 5.0, f = fract(q), w = fwidth(q) + 0.004, e = min(f, 1.0 - f); float j = 1.0 - smoothstep(0.0, 1.0, min(e.x / (w.x * 1.2), e.y / (w.y * 1.2))), far = clamp(1.0 - 2.4 * max(w.x, w.y), 0.0, 1.0); diffuseColor.rgb *= 1.0 + 0.09 * (fbm(vP * 1.3) - 0.5); if (vO.y > 0.5) diffuseColor.rgb *= 1.0 - uAmt * 0.4 * j * far; }` : ''}
      ${kind === 4 ? `{ vec3 q = vP * uFine; float g1 = n3(q), g2 = n3(q * 2.7 + 5.0), g3 = n3(vP * 0.7 + 2.0); diffuseColor.rgb *= 1.0 + uAmt * (0.75 * (g1 - 0.5) + 0.55 * (g2 - 0.5) + 0.3 * (g3 - 0.5)); }` : ''}
      ${kind === 2 ? `{ float g1 = fbm(vec3(vP.x * 1.1, vP.y * 9.0, vP.z * 9.0)); float g2 = n3(vec3(vP.x * 2.0, vP.y * 42.0, vP.z * 42.0)); diffuseColor.rgb *= 1.0 - uAmt * (0.42 * (g1 - 0.5) + 0.16 * g2); }` : ''}`)
      .replace('#include <opaque_fragment>', `${kind === 3 ? `{ vec3 N = normalize(normal); float r = pow(1.0 - abs(N.z), 2.0); float b = smoothstep(-0.2, 0.9, N.y) * 0.5 + 0.5 * smoothstep(0.25, 0.95, abs(N.x)); outgoingLight *= mix(1.0, 0.62 + 0.62 * b + 0.25 * r, uAmt); }` : ''}
      ${n ? `{ vec3 no = normalize(vO); float s = 0.0; for (int i = 0; i < ${n}; i++) { vec3 a = uLit[2 * i], e = uLit[2 * i + 1] - a; float q = dot(e, e); vec3 to = a + e * (q > 1e-8 ? clamp(dot(vP - a, e) / q, 0.0, 1.0) : 0.0) - vP; float d = length(to), f = dot(no, to) / max(d, 1e-4); s = max(s, (0.25 + 0.75 * f) * smoothstep(0.0, 0.12, f) * exp(-d * 2.6)); } outgoingLight += uWarm * s * 0.8; }` : ''}
      #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => `stair${kind}/${n}`; return m;
}
// the finish of anything else that is made of one of these (a drawn shape)
export const finishOf = (mat, tint = null) => hold(`solid|${mat}|${tint ?? ''}`, () => { const m = materialOf({ look: lookOf(mat) }, tint); if (mat === 'water') { m.transparent = true; m.opacity = 0.8; } return m; }, 40);
// the finish of something that is not made of one of them: the bark of a tree
export const finishFrom = (key, look, tint = null) => hold(`solid|${key}`, () => materialOf({ look }, tint), 40);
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
