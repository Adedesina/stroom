// shadowkept.js: the shadow in 3D is drawn again only when it has changed (2026-12-24). It is a picture of its own, 2,048 dots square and softened with twenty looks a dot each way, and it used to be made anew
// for every frame, also when only the eye went round a building that stood still. That was nearly the whole cost of a frame: 1,000 ms against 55 on a computer without a graphics card.
// Before a frame is drawn, whatever casts a shadow is gone through (which shapes, where they stand, the sun, how far its light reaches) and compared with the last time.
const N = (x) => Math.round((x || 0) * 1e4) | 0;
export function shadeKept(renderer, scene, sun) {
  let h = 0, was = NaN, at = null, drew = 0, there = 0, made = false, slow = false; const mix = (n) => { h = (Math.imul(h, 31) + n) | 0; }, vec = (v) => { mix(N(v.x)); mix(N(v.y)); mix(N(v.z)); if (v.w !== undefined) mix(N(v.w)); }, stuff = (m) => { mix(m.id); mix(m.side); mix(m.visible ? 1 : 2); };
  function cast(o) {
    const g = o.geometry; if (g && !o.castShadow && !o.children.length) return;      // it stands in nobody's light, and carries nothing that does
    mix(o.id); if (o.matrixAutoUpdate) { vec(o.position); vec(o.quaternion); vec(o.scale); } else for (const x of o.matrix.elements) mix(N(x));
    if (!g || !o.castShadow) return; mix(g.id); mix(g.drawRange.start); mix(g.drawRange.count === Infinity ? -1 : g.drawRange.count); if (g.index) mix(g.index.version); for (const k in g.attributes) { const a = g.attributes[k]; mix((a.isInterleavedBufferAttribute ? a.data.version : a.version) || 0); }
    if (o.instanceMatrix) { mix(o.count); mix(o.instanceMatrix.version); } if (Array.isArray(o.material)) o.material.forEach(stuff); else if (o.material) stuff(o.material);
  }
  renderer.shadowMap.autoUpdate = false; renderer.domElement.addEventListener('webglcontextrestored', () => { was = NaN; });
  return {
    // The place the sun shines on goes with the place looked at. While the view is being slid it waits, unless it is left far behind, and comes along when the view stands still
    about: (t, moving, reach) => { if (!at || !moving || at.distanceTo(t) > reach * 0.25) at = t.clone(); return at; },
    // Before a frame: has the shadow changed? Where making it takes long (told by how late the frame after it comes), it waits until what is being pulled is let go or stands still:
    // the shape follows the hand, and its shadow comes after it. It used to hold every step of a pull up for a second on a computer without a graphics card.
    look(moving) {
      drew = performance.now(); made = false; if (!sun.castShadow) { was = NaN; slow = false; return; }      // a style that has no shadows
      const s = sun.shadow, c = s.camera; h = 17; vec(sun.position); vec(sun.target.position); mix(sun.castShadow ? 1 : 2); for (const x of [c.left, c.right, c.top, c.bottom, c.near, c.far, s.mapSize.x, s.radius]) mix(N(x)); scene.traverseVisible(cast);
      if (h === was && s.map || moving && slow && s.map) return; was = h; renderer.shadowMap.needsUpdate = true; this.drawn++; made = true;
    },
    // the frame after one that was drawn has begun: the picture is there. How long since?
    then() { if (!drew) return; there = performance.now(); if (made) slow = there - drew > 90; drew = 0; },
    since: () => (drew ? 0 : performance.now() - there),
    get slow() { return slow; }, drawn: 0,
  };
}
