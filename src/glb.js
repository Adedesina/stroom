// glb.js: the building as a 3D model any other program opens (Blender, Rhino, a phone), in metres, y up, 1 to 1. What is seen in 3D is what is written, minus the ground, the lines and the marks. Every colour of every kind of thing is its own material with a plain name, so siding, glass or a
// floor can be given a real material there in one go. No library: a GLB is a list of numbers and a short description of them.
const FT = 0.3048, hex = (r, g, b) => [r, g, b].map((v) => Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055)).toString(16).padStart(2, '0')).join('');
export function glbOf(THREE, roots, title = 'Stroom') {
  const by = new Map(), v = new THREE.Vector3(), nm = new THREE.Matrix3(), im = new THREE.Matrix4(), M = new THREE.Matrix4(), seen = (o) => { for (let q = o; q; q = q.parent) if (!q.visible) return false; return true; };
  for (const [part, root] of roots) { root.updateMatrixWorld(true); root.traverse((o) => {
    if (!o.isMesh || !seen(o)) return; const G = o.geometry, P = G.attributes.position, N = G.attributes.normal, C = G.attributes.color, I = G.index, mats = [].concat(o.material), runs = Array.isArray(o.material) && G.groups.length ? G.groups : [{ start: 0, count: I ? I.count : P.count, materialIndex: 0 }], u = o.userData, name = u.stair ? 'stair' : u.door ? 'door' : u.shape ? 'shape' : u.garage ? 'garage door' : u.run ? 'casework' : part;
    for (let k = 0; k < (o.isInstancedMesh ? o.count : 1); k++) {
      M.copy(o.matrixWorld); if (o.isInstancedMesh) { o.getMatrixAt(k, im); M.multiply(im); } nm.getNormalMatrix(M); const flip = M.determinant() < 0;
      for (const g of runs) {
        const m = mats[g.materialIndex || 0]; if (!m?.color || m.isShadowMaterial || m.visible === false) continue; const end = Math.min(g.start + g.count, I ? I.count : P.count);
        for (let t = g.start; t + 2 < end; t += 3) {
          const id = [0, flip ? 2 : 1, flip ? 1 : 2].map((d) => (I ? I.getX(t + d) : t + d)), K = m.userData.tint || m.color, c = [K.r, K.g, K.b].map((w, n) => w * (C && m.vertexColors ? C.getComponent(id[0], n) : 1)), a = m.transparent ? m.opacity : 1, key = `${name} ${a < 0.99 ? 'glass ' : ''}#${hex(...c)}`;
          let q = by.get(key); if (!q) by.set(key, (q = { c, a, p: [], n: [] })); for (const i of id) { v.fromBufferAttribute(P, i).applyMatrix4(M).multiplyScalar(FT); q.p.push(v.x, v.y, v.z); if (N) v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); else v.set(0, 1, 0); q.n.push(v.x, v.y, v.z); }
        }
      }
    }
  }); }
  const J = { asset: { version: '2.0', generator: 'Stroom' }, scene: 0, scenes: [{ name: title, nodes: [] }], nodes: [], meshes: [], materials: [], accessors: [], bufferViews: [], buffers: [{ byteLength: 0 }] }, bins = []; let at = 0;
  const put = (L, box) => { const f = new Float32Array(L), n = L.length / 3, lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; if (box) for (let i = 0; i < f.length; i++) { const d = i % 3; if (f[i] < lo[d]) lo[d] = f[i]; if (f[i] > hi[d]) hi[d] = f[i]; } J.bufferViews.push({ buffer: 0, byteOffset: at, byteLength: f.byteLength, target: 34962 }); J.accessors.push({ bufferView: J.bufferViews.length - 1, componentType: 5126, count: n, type: 'VEC3', ...(box ? { min: lo, max: hi } : {}) }); bins.push(f); at += f.byteLength; return J.accessors.length - 1; };
  for (const [name, q] of [...by].sort((a, b) => (a[0] < b[0] ? -1 : 1))) { J.materials.push({ name, doubleSided: true, pbrMetallicRoughness: { baseColorFactor: [...q.c, q.a], metallicFactor: 0, roughnessFactor: q.a < 1 ? 0.05 : 0.7 }, ...(q.a < 1 ? { alphaMode: 'BLEND' } : {}) }); const i = J.materials.length - 1; J.meshes.push({ name, primitives: [{ attributes: { POSITION: put(q.p, true), NORMAL: put(q.n) }, material: i }] }); J.nodes.push({ name, mesh: i }); J.scenes[0].nodes.push(i); }
  J.buffers[0].byteLength = at; let t = new TextEncoder().encode(JSON.stringify(J)); if (t.length % 4) { const u = new Uint8Array(Math.ceil(t.length / 4) * 4).fill(32); u.set(t); t = u; }
  const w = (...L) => new Uint32Array(L); return new Blob([w(0x46546c67, 2, 28 + t.length + at, t.length, 0x4e4f534a), t, w(at, 0x004e4942), ...bins], { type: 'model/gltf-binary' });
}
