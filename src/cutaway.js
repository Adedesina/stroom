// cutaway.js: the whole building cut through by one upright plane, in the 3D view (owner, 2026-12-27: "I want to see a section of this building"). Nothing of the drawing changes: what stands in front of the plane is not drawn, and
// what the plane goes through is filled, as in a section on paper. Everything seen is the model itself, so a section is never out of date.
//
// How it is filled: for every point of the picture, count the backs of the solids behind the plane, less their fronts. Outside every solid that is nothing; inside one it is one, where two overlap it is two. So the plane is painted
// where the count is not nothing. It needs solids that are closed: a rug or a sheet of floor finish has no inside, and is left out (closed()). A wall with a facing is drawn
// face by face, each a sheet, which together are closed: those say so themselves (userData.shell). A floor whose edge is painted as part of the walls (skin.js) is drawn without its sides: the whole one, which is there but not shown, is counted for it.
import * as THREE from '../vendor/three.module.js';

const LAYER = { solid: 21, loose: 22 }, known = new WeakMap();
// The faces of a closed solid, as arrows as long as their area, add up to nothing
export function closed(g) {
  if (known.has(g)) return known.get(g); const p = g.attributes.position, ix = g.index, n = ix ? ix.count : p?.count || 0, s = [0, 0, 0]; let all = 0; const at = (i) => { const k = ix ? ix.getX(i) : i; return [p.getX(k), p.getY(k), p.getZ(k)]; };
  for (let i = 0; i + 2 < n; i += 3) { const a = at(i), b = at(i + 1), c = at(i + 2), u = b.map((x, k) => x - a[k]), v = c.map((x, k) => x - a[k]), q = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; q.forEach((x, k) => { s[k] += x; }); all += Math.hypot(...q); }
  const is = all > 1e-9 && Math.hypot(...s) < all * 1e-3; known.set(g, is); return is;
}
export const EARTH = 3.4, LINE = 0.55;      // feet: how deep the ground is drawn, and how heavy its line
// The ground: a heavy line, the heaviest of the drawing, and under it earth, hatched at 45 degrees and fading out downward, since nobody knows where it ends
const soil = () => new THREE.ShaderMaterial({ side: THREE.DoubleSide, depthTest: false, depthWrite: false, uniforms: { uInk: { value: new THREE.Color() }, uBack: { value: new THREE.Color() }, uTop: { value: 0 }, uSide: { value: 0 } }, vertexShader: 'varying vec3 vP; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
  fragmentShader: `uniform vec3 uInk; uniform vec3 uBack; uniform float uTop; uniform float uSide; varying vec3 vP; void main(){ float u = uSide > 0.5 ? vP.z : vP.x, d = uTop - vP.y, t = (u + vP.y) / 0.9, w = max(fwidth(t), 0.0001), f = abs(fract(t) - 0.5), on = 1.0 - smoothstep(0.045, 0.045 + w, 0.5 - f), fade = 1.0 - smoothstep(0.35, 1.0, d / ${EARTH.toFixed(1)}); gl_FragColor = vec4(mix(uBack, uInk, fade * (0.13 + 0.6 * on)), 1.0); }` });
export function cutaway(renderer, scene, groups, { mist, paper, sun }) {
  const fog = new THREE.Fog(0xffffff, 0, 1), v = new THREE.Vector3(), w = new THREE.Vector3();
  const plane = new THREE.Plane(), none = [], cutBy = [plane], count = (side, op) => new THREE.MeshBasicMaterial({ side, colorWrite: false, depthWrite: false, depthTest: false, stencilWrite: true, stencilFunc: THREE.AlwaysStencilFunc, stencilFail: op, stencilZFail: op, stencilZPass: op });
  const backs = count(THREE.BackSide, THREE.IncrementWrapStencilOp), fronts = count(THREE.FrontSide, THREE.DecrementWrapStencilOp), sheet = new THREE.PlaneGeometry(1, 1);
  const flat = (o = {}) => new THREE.Mesh(sheet, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, depthTest: false, depthWrite: false, ...o })), filled = flat({ stencilWrite: true, stencilRef: 0, stencilFunc: THREE.NotEqualStencilFunc }), line = flat(), earth = new THREE.Mesh(sheet, soil()), page = new THREE.Group(); page.add(filled, earth, line); const under = new THREE.Mesh(new THREE.BufferGeometry(), earth.material), base = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, depthTest: false, depthWrite: false })); page.add(under, base); under.frustumCulled = base.frustumCulled = false;
  // upright pieces in the plane of the cut, [u0, y0, u1, y1] in feet
  const pieces = (m, L, o) => { const P = []; for (const [a, y0, b, y1] of L) for (const [u, y] of [[a, y0], [b, y0], [b, y1], [a, y0], [b, y1], [a, y1]]) P.push(o.n[0] ? o.at : u, y, o.n[0] ? u : o.at); m.geometry.dispose(); m.geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); };
  const me = { at: null,
    // n: towards the eye, in plan. at: where the plane stands along it, feet
    set(o) { me.at = o; if (!o) return; const n = new THREE.Vector3(o.n[0], 0, o.n[1]), d = o.at * (o.n[0] + o.n[1]); plane.set(n.clone().negate(), d); for (const m of [filled, earth, line]) { m.position.set(o.n[0] ? o.at : o.mid[0], 0, o.n[1] ? o.at : o.mid[1]); m.rotation.y = o.n[0] ? Math.PI / 2 : 0; } filled.scale.set(o.span * 2, 800, 1); earth.scale.set(o.span, EARTH, 1); earth.position.y = o.ground - EARTH / 2; earth.material.uniforms.uTop.value = o.ground; earth.material.uniforms.uSide.value = o.n[0] ? 1 : 0; line.scale.set(o.span, LINE, 1); line.position.y = o.ground - LINE / 2; line.material.color.set(o.ink); },
    draw(cam) {
      const o = me.at; if (!o) return renderer.render(scene, cam);
      const back = scene.background, auto = renderer.autoClear, shadows = renderer.shadowMap.autoUpdate, shone = sun.castShadow, seen = cam.layers.mask, front = cam.position.x * o.n[0] + cam.position.z * o.n[1] > o.at * (o.n[0] + o.n[1]);
      const lent = [];
      try {
        // What is cut is the heaviest. Behind it lines get thinner and everything gets paler, the farther back the more, so that the eye reads the cut first. No sun in it: a patch of light on a far wall says nothing in a section
        if (front) { cam.getWorldDirection(w); v.set(o.n[0] ? o.at : o.mid[0], cam.position.y, o.n[1] ? o.at : o.mid[1]).sub(cam.position); const D = v.dot(w), deep = Math.max(12, (o.n[0] + o.n[1] > 0 ? o.at - o.low : o.high - o.at)); fog.near = D - deep * 0.55; fog.far = D + deep * 1.45; fog.color.set(o.paper); scene.fog = fog; mist.value.set(fog.near, fog.far); paper.value.set(...[16, 8, 0].map((k) => ((o.paper >> k) & 255) / 255)); sun.castShadow = false; }
        renderer.clippingPlanes = cutBy; renderer.render(scene, cam); if (!front) return;      // from behind, there is no cut face to be seen
        renderer.autoClear = false; renderer.shadowMap.autoUpdate = false; scene.background = null; const paint = (m) => { filled.visible = m === filled; earth.visible = m === earth; line.visible = m === line; under.visible = m === under; base.visible = m === base; renderer.clippingPlanes = none; cam.layers.mask = seen; renderer.render(page, cam); };
        scene.fog = null; for (const [q, c] of [['uInk', o.ink], ['uBack', o.paper]]) earth.material.uniforms[q].value.set(...[16, 8, 0].map((k) => ((c >> k) & 255) / 255)); paint(earth); paint(line);
        for (const k of ['loose', 'solid']) {
          for (const g of groups[k]) g.traverse((m) => { if (!m.isMesh) return; if (m.userData.apart && !m.visible) { m.visible = true; lent.push(m); } const q = [m.material].flat()[0]; if (q && !q.isShaderMaterial && !q.transparent && m.geometry.attributes.position && !m.userData.shut && (m.userData.shell || closed(m.geometry))) m.layers.enable(LAYER[k]); else m.layers.disable(LAYER[k]); });
          renderer.clearStencil(); renderer.clippingPlanes = cutBy; cam.layers.set(LAYER[k]); for (const m of [backs, fronts]) { scene.overrideMaterial = m; renderer.render(scene, cam); } scene.overrideMaterial = null; for (const m of lent.splice(0)) m.visible = false;
          filled.material.color.set(k === 'solid' ? o.ink : o.soft); paint(filled);
        }
        // the foundation under it all (takeoffslab.js): earth where the lowest floor was only drawn as thick as a floor, and in it the concrete as deep as it is counted
        const F = o.base?.(o); if (F?.runs.length) { const low = Math.min(F.y - F.drawn, o.ground - LINE) - 0.02; pieces(under, F.runs.map((r) => [r.a, low, r.b, F.y]), o); paint(under); pieces(base, F.runs.map((r) => [r.a, F.y - r.d / 12, r.b, F.y]), o); base.material.color.set(o.ink); paint(base); }
      } finally { for (const m of lent) m.visible = false; scene.fog = null; mist.value.set(0, 0); sun.castShadow = shone; scene.overrideMaterial = null; scene.background = back; renderer.autoClear = auto; renderer.shadowMap.autoUpdate = shadows; renderer.clippingPlanes = none; cam.layers.mask = seen; }
    } };
  return me;
}
