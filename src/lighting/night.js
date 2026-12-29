// night.js: the house at night, with its lights on (2026-12-27). Every surface is given the light of the lamps in its own room, worked out in the shader at each point: I cos / d2, as calc.js does it, and
// what the room sends back as one figure. No lamp casts a shadow, and no light goes through a wall or a window: that is what makes it quick enough for a whole house, and it is a likeness, not a measurement.
// How it is done: the lamps stand in a small picture, sorted by room; a second one says for every half foot of every floor which room it is; so each point only asks the lamps of its own room.
import { isOpen } from '../pattern.js';
import * as THREE from '../../vendor/three.module.js';
import { sourcesOf, lightOf } from './calc.js';
import { tintOf, isLamp } from './lamps.js';

const MOST = 256, LEVELS = 8, WIDE = 1024, SKY = 0x1a1e28, lin = (k) => { const c = new THREE.Color().setRGB(...tintOf(k), THREE.SRGBColorSpace); const m = Math.max(c.r, c.g, c.b); return [c.r, c.g, c.b].map((v) => (v / m) ** 0.22); };      // the eye gets used to the colour of a lamp: only a little of it is left
const U = { nLamps: { value: null }, nRooms: { value: null }, nMap: { value: null }, nLv: { value: Array.from({ length: LEVELS }, () => new THREE.Vector4()) }, nLw: { value: Array.from({ length: LEVELS }, () => new THREE.Vector4()) }, nN: { value: 0 }, nExp: { value: 0.078 }, nMoon: { value: new THREE.Color(0.0095, 0.0125, 0.0215) } };
const DECL = `uniform sampler2D nLamps, nRooms, nMap; uniform vec4 nLv[${LEVELS}]; uniform vec4 nLw[${LEVELS}]; uniform int nN; uniform float nExp; uniform vec3 nMoon; varying vec3 vNight;
int nRoomAt(vec3 p, vec3 N) { int l = -1; for (int i = 0; i < ${LEVELS}; i++) { if (i >= nN) break; if (p.y >= nLv[i].x - 0.6) l = i; } if (l < 0) return 0; vec4 a = nLv[l], b = nLw[l]; if (N.y > 0.1 && p.y > a.x + a.w) return int(b.w);      // on top of the roof
  ivec2 q = ivec2(floor(p.x * 2.0) - a.y, floor(p.z * 2.0) - a.z); if (q.x < 0 || q.y < 0 || q.x >= int(b.x) || q.y >= int(b.y)) return int(b.w); int n = int(b.z) + q.y * int(b.x) + q.x; return int(texelFetch(nMap, ivec2(n % ${WIDE}, n / ${WIDE}), 0).r + 0.5); }
vec3 nightOf(vec3 base, vec3 N, float flat_) {
  int at = nRoomAt(vNight + N * 0.34, N); vec4 rm = texelFetch(nRooms, ivec2(at * 2, 0), 0), bk = texelFetch(nRooms, ivec2(at * 2 + 1, 0), 0); vec3 E = vec3(0.0);
  int a = int(rm.x + 0.5), n = int(rm.y + 0.5); for (int i = 0; i < ${MOST}; i++) { if (i >= n) break; vec4 p = texelFetch(nLamps, ivec2(a + i, 0), 0), c = texelFetch(nLamps, ivec2(a + i, 1), 0), d = texelFetch(nLamps, ivec2(a + i, 2), 0); vec3 v = p.xyz - vNight; float r2 = max(dot(v, v), 0.2), r = sqrt(r2); v /= r; float k = c.w; if (d.w > 0.0) { float q = max(0.0, -dot(v, d.xyz)); k = p.w * pow(q, d.w) + c.w; } float t = flat_ > 0.5 ? 0.35 : max(0.0, dot(v, N)); E += c.rgb * k * t / r2; }
  vec3 x = base * ((E + bk.rgb) * nExp + (rm.z > 0.5 ? nMoon * (0.6 + 0.4 * N.y) : vec3(0.006))); return vec3(1.0) - exp(-x * 1.25);
}
`;
// what a material has to be given to stand in the night. Taken off again by undress
const WRAP = new WeakMap();
export function dressNight(m) {
  if (!m || WRAP.has(m) || m.isShaderMaterial || m.isLineBasicMaterial || m.isSpriteMaterial || m.isPointsMaterial || !(m.isMeshLambertMaterial || m.isMeshBasicMaterial || m.isMeshStandardMaterial)) return; const was = { c: m.onBeforeCompile, k: m.customProgramCacheKey }, key = was.k.call(m), own = /^toned/.test(key), pane = m.isMeshLambertMaterial && m.transparent && m.opacity > 0.3 && m.opacity < 0.9 && !own, lit = m.userData.lit; WRAP.set(m, was);
  m.onBeforeCompile = (sh, r) => { was.c?.call(m, sh, r); Object.assign(sh.uniforms, U, { nLit: { value: new THREE.Color(...(lit || [0, 0, 0])) } });
    sh.vertexShader = 'varying vec3 vNight;\n' + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n { vec4 q = vec4(transformed, 1.0);\n#ifdef USE_INSTANCING\n q = instanceMatrix * q;\n#endif\n vNight = (modelMatrix * q).xyz; }');
    const i = sh.fragmentShader.lastIndexOf('#include <opaque_fragment>'), N = m.isMeshBasicMaterial ? 'vec3(0.0, 1.0, 0.0), 1.0' : 'inverseTransformDirection(normal, viewMatrix), 0.0'; sh.fragmentShader = `uniform vec3 nLit;\n${DECL}` + sh.fragmentShader.slice(0, i) + (lit ? 'outgoingLight = nLit;\n' : pane ? '{ vec3 nn = inverseTransformDirection(normal, viewMatrix); outgoingLight = nightOf(max(diffuseColor.rgb, vec3(0.55)), -nn, 1.0) + 0.12 * nightOf(diffuseColor.rgb, nn, 1.0); }      // a window shows what is behind it: from the street it glows, from inside it is dark. The dark glass a painted house has by day glows as much\n' : `outgoingLight = nightOf(${own ? 'min(outgoingLight, vec3(1.0))' : 'diffuseColor.rgb'}, ${N});\n`) + sh.fragmentShader.slice(i); };
  m.customProgramCacheKey = () => `${key}|night${lit ? 'lit' : pane ? 'pane' : own ? '1' : '0'}`; m.needsUpdate = true;
}
export function undress(m) { const w = m && WRAP.get(m); if (!w) return; WRAP.delete(m); m.onBeforeCompile = w.c; m.customProgramCacheKey = w.k; m.needsUpdate = true; }

const tex = (a, w, h, f, t) => { const q = new THREE.DataTexture(a, w, h, f, t); q.minFilter = q.magFilter = THREE.NearestFilter; q.needsUpdate = true; return q; }, set = (u, t) => { u.value?.dispose(); u.value = t; };
// rooms that are open to each other are lit as one: Int32Array room -> the first of its company
function company(A) { const P = A.rooms.map((_, i) => i), top = (i) => { while (P[i] !== i) i = P[i] = P[P[i]]; return i; }, { W, H, roomOf, vE, hE } = A, join = (a, b) => { if (a >= 0 && b >= 0 && a !== b && !A.rooms[a].out === !A.rooms[b].out) P[top(b)] = top(a); };
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const c = j * W + i, r = roomOf[c]; if (r < 0) continue; if (i + 1 < W && roomOf[c + 1] !== r && !vE?.[(i + 1) * H + j]) join(r, roomOf[c + 1]); if (j + 1 < H && roomOf[c + W] !== r && !hE?.[(j + 1) * W + i]) join(r, roomOf[c + W]); }
  for (const g of A.wins || []) if (g.valid !== false && isOpen(g) && g.P && !(g.sill > 12)) { const a = g.P[0], b = g.P[g.P.length - 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, n = [-(b[1] - a[1]) / L, (b[0] - a[0]) / L], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], at = (k) => { const x = Math.floor(m[0] + n[0] * k * 1.1) - (A.ox || 0), y = Math.floor(m[1] + n[1] * k * 1.1) - (A.oy || 0); return x >= 0 && y >= 0 && x < W && y < H ? roomOf[y * W + x] : -1; }; join(at(1), at(-1)); }
  return P.map((_, i) => top(i)); }
const backs = new WeakMap();
// levels: [{ A, s, y: feet, dim: (f) => 0..1 }]. Gives { sky, halos: [{ p, c, r, k }], on: how bright a lamp is, count }
export function setNight(levels) {
  const L = [], R = [[0, 0, 1, 0, 0, 0, 0, 0]], halos = []; let map = [], n = 0; U.nN.value = Math.min(LEVELS, levels.length);
  levels.slice(0, LEVELS).forEach((l, i) => {
    const { A, s, y } = l, dim = (f) => l.dim(f), S = sourcesOf(A, { dim }), C = company(A), by = new Map(), out = []; for (const q of S) { const k = q.room >= 0 && !A.rooms[q.room].out && !A.rooms[q.room].open ? C[q.room] : 'out'; k === 'out' ? out.push(q) : (by.get(k) || by.set(k, []).get(k)).push(q); }
    // what each room sends back: worked out once for full light, room by room, and kept
    let B = backs.get(A); if (!B) backs.set(A, (B = new Map())); const key = S.map((q) => `${q.id}${q.on}`).join(); let G = B.get(key); if (!G) { if (B.size > 24) B.clear(); B.set(key, (G = lightOf(s, A, { dim, points: false, plane: 0 }))); }
    const row = (Q, outside, ids) => { const a = L.length; let b = [0, 0, 0]; for (const q of Q) { if (L.length >= 1900) break; const c = lin(q.k), beam = q.parts.find((p) => p.I0 != null), more = q.parts.filter((p) => p !== beam), T = (p) => [p.d[0], p.d[2], p.d[1]]; const push = (I0, glow, d, m) => L.push([[q.x, q.z + y, q.y, I0], [...c, glow], [...d, m]]); push(beam?.I0 || 0, more.reduce((t, p) => t + (p.I || 0), 0), beam ? T(beam) : [0, -1, 0], beam?.m || 0); for (const p of more) if (p.I0 != null) push(p.I0, 0, T(p), p.m); } if (ids) { let area = 0, sum = 0; for (const r of ids) { const g = G.rooms.get(r); if (g) { area += g.sf; sum += g.back * g.sf; } } const t = Q.reduce((v, q) => { const c = lin(q.k), w = q.down + q.up; return [v[0] + c[0] * w, v[1] + c[1] * w, v[2] + c[2] * w, v[3] + w]; }, [0, 0, 0, 1e-9]); if (area) b = t.slice(0, 3).map((v) => (v / t[3]) * (sum / area)); } R.push([a, Math.min(MOST, L.length - a), outside ? 1 : 0, 0, ...b, 0]); return R.length - 1; };
    const o = row(out, true), rows = new Map(); for (const r of A.rooms) if (!r.out && !r.open && C[r.id] === r.id) rows.set(r.id, row(by.get(r.id) || [], false, A.rooms.filter((q) => C[q.id] === r.id).map((q) => q.id)));
    const at = map.length; for (let c = 0; c < A.roomOf.length; c++) { const r = A.roomOf[c]; map.push(r < 0 || A.rooms[r].out || A.rooms[r].open ? o : rows.get(C[r]) ?? o); } U.nLv.value[i].set(y, A.ox || 0, A.oy || 0, (s.clearH ?? 96) / 12 - 0.3); U.nLw.value[i].set(A.W, A.H, at, o);
    for (const q of S) halos.push({ p: [q.x, q.z + y - 0.03, q.y], c: lin(q.k), r: q.r, k: q.on }); n += S.length;
  });
  const N = Math.max(1, L.length), D = new Float32Array(N * 3 * 4); L.forEach((q, i) => q.forEach((v, j) => D.set(v, (j * N + i) * 4))); set(U.nLamps, tex(D, N, 3, THREE.RGBAFormat, THREE.FloatType));
  const Q = new Float32Array(R.length * 8); R.forEach((r, i) => Q.set(r, i * 8)); set(U.nRooms, tex(Q, R.length * 2, 1, THREE.RGBAFormat, THREE.FloatType)); const h = Math.max(1, Math.ceil(map.length / WIDE)), M = new Float32Array(WIDE * h); M.set(map); set(U.nMap, tex(M, WIDE, h, THREE.RedFormat, THREE.FloatType)); return { sky: SKY, halos, count: n };
}
let glow = null; const glowTex = () => { if (glow) return glow; const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.18, 'rgba(255,255,255,.55)'); r.addColorStop(0.45, 'rgba(255,255,255,.13)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return (glow = new THREE.CanvasTexture(c)); };
// a soft glow round every lamp that is on: small pictures that always face the eye
export function halosOf(H) { const g = new THREE.Group(); for (const q of H) { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color: new THREE.Color(...q.c), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.75 * Math.sqrt(q.k) })); m.position.set(...q.p); const r = Math.min(3.2, 0.9 + q.r * 2.2); m.scale.set(r, r, 1); m.renderOrder = 9; g.add(m); } return g; }
export const litColor = (p, dim, k) => { const v = isLamp(p.f) ? dim(p.f) : 0, c = lin(k); return v > 0 ? c.map((q) => q * (0.35 + 0.65 * v)) : [0.02, 0.02, 0.022]; };
