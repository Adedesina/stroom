// rest.js: a 3D view that draws only when there is something new to see (2026-12-24). It used to draw sixty times a second with nobody touching it, which empties a battery and slows everything else down.
// Nothing has to announce a change: before each frame the scene is gone through (what is seen, where it stands, which geometry and material it has, how the light and the camera stand) and compared with the frame before.
// For what that cannot see, such as a value deep inside a shader, the view also stays awake a moment after every press, key and move, and after every call that shows something.
const MOMENT = 500, N = (x) => Math.round((x || 0) * 1e4) | 0;
export function resting(scene, dom) {
  let awake = 0, was = NaN; const poke = (ms = MOMENT) => { awake = Math.max(awake, performance.now() + ms); };
  for (const e of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'wheel', 'keydown', 'keyup', 'focus', 'resize']) window.addEventListener(e, () => poke(), { capture: true, passive: true }); document.addEventListener('visibilitychange', () => poke()); dom.addEventListener('webglcontextrestored', () => poke());
  let h = 0; const mix = (n) => { h = (Math.imul(h, 31) + n) | 0; }, vec = (v) => { mix(N(v.x)); mix(N(v.y)); mix(N(v.z)); if (v.w !== undefined) mix(N(v.w)); };
  // glass is drawn in two goes, its back and then its front, and three.js counts that as a new version of the material each time: a drawing with a window in it was never at rest
  function made(m) { mix(m.id); if (!(m.transparent && m.side === 2 && !m.forceSinglePass)) mix(m.version); mix(N(m.opacity)); mix(m.visible ? 1 : 2); if (m.color) mix(m.color.getHex()); if (m.emissive) mix(m.emissive.getHex()); if (m.linewidth) mix(N(m.linewidth)); if (m.map) mix(m.map.version); if (m.uniforms) for (const k in m.uniforms) { const v = m.uniforms[k].value; if (typeof v === 'number') mix(N(v)); else if (typeof v === 'boolean') mix(v ? 1 : 2); else if (v?.isColor) mix(v.getHex()); else if (v?.isVector2 || v?.isVector3 || v?.isVector4) { mix(N(v.x)); mix(N(v.y)); mix(N(v.z)); } } }
  function seen(o) {
    mix(o.id); if (o.matrixAutoUpdate) { vec(o.position); vec(o.quaternion); vec(o.scale); } else for (const x of o.matrix.elements) mix(N(x));
    const g = o.geometry; if (g) { mix(g.id); mix(g.drawRange.start); mix(g.drawRange.count === Infinity ? -1 : g.drawRange.count); mix(N(g.instanceCount === Infinity ? -1 : g.instanceCount)); if (g.index) mix(g.index.version); for (const k in g.attributes) { const a = g.attributes[k]; mix((a.isInterleavedBufferAttribute ? a.data.version : a.version) || 0); } if (o.instanceMatrix) mix(o.instanceMatrix.version); if (Array.isArray(o.material)) o.material.forEach(made); else if (o.material) made(o.material); }
    if (o.isLight) { mix(N(o.intensity)); mix(o.color.getHex()); mix(o.castShadow ? 1 : 2); }
  }
  // is there something new? more: whatever else the picture hangs on
  function due(camera, more) {
    h = 17; for (let i = 0; i < more.length; i++) mix(more.charCodeAt(i)); vec(camera.position); vec(camera.quaternion); for (const x of camera.projectionMatrix.elements) mix(N(x)); if (scene.background?.isColor) mix(scene.background.getHex()); scene.traverseVisible(seen);
    if (h !== was) { was = h; poke(150); return true; } return performance.now() < awake;
  }
  // every call of these that is not only a question keeps the view awake
  const heard = (api, asks) => { for (const k of Object.keys(api)) { const d = Object.getOwnPropertyDescriptor(api, k); if (typeof d.value !== 'function' || asks.includes(k)) continue; const f = d.value; api[k] = function (...a) { poke(); return f.apply(this, a); }; } return api; };
  return { due, poke, heard };
}
