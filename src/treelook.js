// treelook.js: a grown tree on the screen (2026-12-24): its limbs as tapered tubes, its leaves as leaves, each with a shape, a fold and a green of its own. trees.js says which tree.
import * as THREE from '../vendor/three.module.js';
import { hold, finishFrom } from './stairlook.js';
import { spun } from './trees.js';
import { leafShape, plainLeaf, flowerShape } from './plantleaf.js';
import { dress, barkOf, middleOf, PETALS } from './plantfacts.js';

// a leaf from its stalk (0) to its tip (1): u along it, v across, and how far it bends down
const lobes = (n, wide, deep, l) => { const p = [[0, 0, 0]], t = []; for (let i = 0; i < n; i++) { const k = n > 1 ? i / (n - 1) * 2 - 1 : 0, a = k * wide, r = l * (1 - 0.42 * k * k); if (i) { const b = (k - 1 / (n - 1)) * wide, q = deep * (1 - 0.3 * k * k); p.push([q * Math.cos(b), q * Math.sin(b), -0.02]); } p.push([r * Math.cos(a), r * Math.sin(a), -0.13 * r]); } const m = p.length - 1; for (let i = 1; i < m; i++) t.push([0, i, i + 1]); return { p, t }; };
const long = (half, bend = 0.1, n = 3) => { const p = [[0, 0, 0]], t = []; for (let i = 1; i < n; i++) { const u = i / n, w = half * Math.sin(Math.PI * Math.min(1, 0.12 + 0.88 * u)); p.push([u, -w, -bend * u * u - w * 0.25], [u, w, -bend * u * u - w * 0.25]); } p.push([1, 0, -bend]); t.push([0, 1, 2]); for (let i = 1; i < n - 1; i++) { const a = 2 * i - 1; t.push([a, a + 2, a + 1], [a + 1, a + 2, a + 3]); } const m = p.length - 1; t.push([m - 2, m, m - 1]); return { p, t }; };
const SHAPES = { palm7: lobes(7, 1.95, 0.3, 1), palm5: lobes(5, 1.7, 0.5, 1), oval: long(0.27, 0.12, 3), thin: long(0.09, 0.1, 2), blade: long(0.022, 0.42, 5), spear: long(0.09, 0.06, 4), needle: { p: [[0, 0, 0], [0.9, -0.34, -0.1], [0.42, -0.06, 0], [1, 0, -0.06], [0.42, 0.06, 0], [0.9, 0.34, -0.1]], t: [[0, 1, 2], [0, 2, 4], [2, 3, 4], [0, 4, 5]] }, flower: { p: [[0, 0, 0.1], ...Array.from({ length: 5 }, (_, i) => [0.5 * Math.cos(i * 1.2566), 0.5 * Math.sin(i * 1.2566), 0])], t: [[0, 1, 2], [0, 2, 3], [0, 3, 4], [0, 4, 5], [0, 5, 1]] } };
const PLAIN = { palm7: 'oval', palm5: 'oval', blade: 'thin', needle: 'thin', flower: 'oval' };      // in a wood of them the leaves are simpler, and fewer

// look: what a plant of the library wears at this time of the year (plantfacts.js): how many of its leaves, in which greens
function leavesOf(T, few, look = null) {
  const S = look ? (few || T.leaves.length > 2500 ? plainLeaf(T.leaf) : leafShape(T.leaf)) : SHAPES[few ? PLAIN[T.leaf] || T.leaf : T.leaf] || SHAPES.oval, thin = look && T.leaves.length < 400 ? false : few, L0 = thin ? T.leaves.filter((_, i) => i % 3 === 0) : T.leaves, L = look && look.leaf < 1 ? L0.filter((_, i) => (i * 0.618034) % 1 < look.leaf) : L0, big = thin ? 1.6 : 1, n = S.p.length, pos = new Float32Array(L.length * n * 3), nor = new Int8Array(L.length * n * 4), col = new Uint8Array(L.length * n * 4), idx = new Uint32Array(L.length * S.t.length * 3), a = new THREE.Color((look || T).tint[0]), b = new THREE.Color((look || T).tint[1]), c = new THREE.Color(); let q = 0, w = 0;
  L.forEach((l, i) => {
    const s = [l.d[1] * l.n[2] - l.d[2] * l.n[1], l.d[2] * l.n[0] - l.d[0] * l.n[2], l.d[0] * l.n[1] - l.d[1] * l.n[0]], k = l.s * big; c.copy(a).lerp(b, l.c); const C = [c.r, c.g, c.b].map((x) => Math.round(255 * x));
    for (const [u, v, h] of S.p) { for (let j = 0; j < 3; j++) pos[q * 3 + j] = l.p[j] + k * (u * l.d[j] + v * s[j] + h * l.n[j]); const o = [0, 1, 2].map((j) => l.n[j] + 0.5 * v * s[j] + 0.18 * u * l.d[j]), m = Math.hypot(...o) || 1; for (let j = 0; j < 3; j++) { nor[q * 4 + j] = Math.round((o[j] / m) * 127); col[q * 4 + j] = C[j]; } q++; }
    for (const t of S.t) for (const j of t) idx[w++] = i * n + j;
  });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setAttribute('color', new THREE.BufferAttribute(col, 4, true)); g.setIndex(new THREE.BufferAttribute(idx, 1)); return g;
}
// flowers: each faces the way it is held, its petals from the darker foot to the lighter edge
function flowersOf(T, few) {
  const most = few ? 9000 : 70000, G0 = flowerShape(T.flower), G = G0.t.length * T.flowers.length > (T.wood && !few ? 2.4 : 1) * most ? flowerShape(T.flower, true) : G0, step = Math.max(1, Math.ceil((G.t.length * T.flowers.length) / ((T.wood && !few ? 2.4 : 1) * most))), L = T.flowers.filter((_, i) => i % step === 0), k = Math.min(1.7, Math.sqrt(step)), n = G.p.length, pos = new Float32Array(L.length * n * 3), nor = new Int8Array(L.length * n * 4), col = new Uint8Array(L.length * n * 4), idx = new Uint32Array(L.length * G.t.length * 3), P = PETALS[T.F.colour] || PETALS.white, a = new THREE.Color(P[0]), b = new THREE.Color(P[1]), mid = new THREE.Color(middleOf(T.F)), green = new THREE.Color(0x7a9a50), c = new THREE.Color(), hi = Math.max(0.01, ...G.p.map((p) => Math.hypot(p[0], p[1], p[2] * 0.3))); let q = 0, w = 0;
  L.forEach((l, i) => { const d = l.d, x = Math.abs(d[1]) > 0.95 ? [1, 0, 0] : (() => { const m = Math.hypot(d[2], d[0]) || 1; return [d[2] / m, 0, -d[0] / m]; })(), y = [d[1] * x[2] - d[2] * x[1], d[2] * x[0] - d[0] * x[2], d[0] * x[1] - d[1] * x[0]], s = l.s * k;
    G.p.forEach(([u, v, h], j) => { const part = G.c?.[j] || 0; c.copy(part === 1 ? mid : part === 2 ? green : a); if (!part) c.lerp(b, Math.min(1, 0.25 + 0.75 * (Math.hypot(u, v, h * 0.3) / hi)) * (0.8 + 0.2 * l.c)); const o = [0, 1, 2].map((m) => d[m] + 0.5 * (u * x[m] + v * y[m])), r = Math.hypot(...o) || 1; for (let m = 0; m < 3; m++) { pos[q * 3 + m] = l.p[m] + s * (u * x[m] + v * y[m] + h * d[m]); nor[q * 4 + m] = Math.round((o[m] / r) * 127); } col[q * 4] = Math.round(255 * c.r); col[q * 4 + 1] = Math.round(255 * c.g); col[q * 4 + 2] = Math.round(255 * c.b); q++; }); for (const t of G.t) for (const j of t) idx[w++] = i * n + j; });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setAttribute('color', new THREE.BufferAttribute(col, 4, true)); g.setIndex(new THREE.BufferAttribute(idx, 1)); return g;
}
function limbsOf(T, few) {
  const pos = [], nor = [], idx = []; for (const L of T.limbs) {
    const top = Math.max(...L.map((p) => p[3])); if (few && top < (T.F ? Math.min(0.03, T.h * 0.0015) : 0.03)) continue; const n = T.ribs ? T.ribs * 2 : top > 0.16 ? 10 : top > 0.05 ? 6 : top > 0.02 ? 4 : 3, from = pos.length / 3; let u = null;
    L.forEach((p, i) => { const a = L[Math.max(0, i - 1)], b = L[Math.min(L.length - 1, i + 1)], d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1, w = d.map((x) => x / l); u ||= Math.abs(w[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]; const f = u[0] * w[0] + u[1] * w[1] + u[2] * w[2]; u = u.map((x, k) => x - f * w[k]); const m = Math.hypot(...u) || 1; u = u.map((x) => x / m); const s = [w[1] * u[2] - w[2] * u[1], w[2] * u[0] - w[0] * u[2], w[0] * u[1] - w[1] * u[0]];
      for (let k = 0; k < n; k++) { const q = (k / n) * Math.PI * 2, c = Math.cos(q), e = Math.sin(q), o = [0, 1, 2].map((x) => u[x] * c + s[x] * e); const r = T.ribs && k % 2 ? p[3] * 0.84 : p[3]; pos.push(p[0] + o[0] * r, p[1] + o[1] * r, p[2] + o[2] * r); nor.push(...o); if (i) { const g = from + (i - 1) * n, h = (k + 1) % n; idx.push(g + k, g + h, g + n + h, g + k, g + n + h, g + n + k); } } });
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); return g;
}
// light comes through a leaf: its dark side is never as dark as that of a solid thing
const leafM = (tint) => hold(`leaves|${tint ?? ''}`, () => {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide }); if (tint) m.color.lerp(new THREE.Color(tint), 0.3);
  m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight = mix(outgoingLight, diffuseColor.rgb * vec3(1.12, 1.16, 0.86), 0.32);\n#include <opaque_fragment>'); }; m.customProgramCacheKey = () => 'leaves'; return m;
}, 40);
// the meshes of one tree. y: its level's floor, feet; many: how many trees there are; tint: the colour of what is picked
// month: how a plant of the library stands at that time of the year; null: at its best
export function treeMeshes({ T, at, stand, turn }, y, { many = 1, tint = null, month = null } = {}) {
  const few = many > 8, M = new THREE.Matrix4(), [a, b] = spun(turn, 1, 0), [c, d] = spun(turn, 0, 1); M.set(a, 0, c, at[0], 0, 1, 0, y + stand / 12, b, 0, d, at[1], 0, 0, 0, 1); const out = [], put = (g, m, what) => { const q = new THREE.Mesh(g, m); q.matrixAutoUpdate = false; q.matrix.copy(M); q.castShadow = q.receiveShadow = true; q.userData.tree = what; out.push(q); };
  const of = (what, make) => { const had = shapes.get(T) || shapes.set(T, {}).get(T), k = `${what}${few}`; return hold((had[k] ||= { k }), make, 260); };
  if (T.F) { const D = dress(T.F, month), bark = barkOf(T.F, T.wood); if (D.gone) return out; if (T.limbs.length) put(of('limbs', () => limbsOf(T, few)), finishFrom(`bark${bark}|${T.wood}|${tint ?? ''}`, { color: bark, rough: T.wood ? 1 : 0.8, grit: T.wood ? 0.5 : 0.12, fine: 7 }, tint), 'limbs'); if (T.leaves.length && D.leaf > 0) put(of(`leaves${D.tint}${D.leaf}`, () => leavesOf(T, few, D)), leafM(tint), 'leaves'); if (D.flowers && T.flowers?.length) put(of('flowers', () => flowersOf(T, few)), leafM(tint), 'flowers'); return out; }
  if (T.limbs.length) put(of('limbs', () => limbsOf(T, few)), finishFrom(`bark${T.bark}|${tint ?? ''}`, { color: T.bark, rough: 1, grit: 0.5, fine: 7 }, tint), 'limbs'); if (T.leaves.length) put(of('leaves', () => leavesOf(T, few)), leafM(tint), 'leaves'); return out;
}
const shapes = new WeakMap();

// the plants of the beds (planting.js): a few grown shapes, each drawn once for all that stand alike. list: [{ q: treeOf(p), tint }]
export function bedMeshes(list, y, { month = null } = {}) {
  const by = new Map(), out = [], M = new THREE.Matrix4(), O = new THREE.Object3D(); for (const { q, tint, id } of list) { const k = `${tint ?? ''}|${id}`, m = by.get(q.T) || by.set(q.T, new Map()).get(q.T); if (!m.has(k)) m.set(k, []); m.get(k).push({ q, tint, id }); }
  for (const [, m] of by) for (const [, L] of m) for (const part of treeMeshes({ ...L[0].q, at: [0, 0], stand: 0, turn: 0 }, 0, { many: list.length, tint: L[0].tint, month })) {
    const I = new THREE.InstancedMesh(part.geometry, part.material, L.length); L.forEach(({ q }, i) => { const t = Math.sin(q.at[0] * 12.9898 + q.at[1] * 78.233) * 43758.5453, f = t - Math.floor(t); O.position.set(q.at[0], y + q.stand / 12, q.at[1]); O.rotation.set(0, f * Math.PI * 2, 0); O.scale.setScalar(0.94 + 0.12 * ((f * 7) % 1)); O.updateMatrix(); I.setMatrixAt(i, M.copy(O.matrix)); }); I.instanceMatrix.needsUpdate = true; I.computeBoundingSphere(); I.castShadow = I.receiveShadow = true; I.userData.bed = L[0].id; I.userData.tree = part.userData.tree; out.push(I);
  }
  return out;
}
