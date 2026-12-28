// inside.js: standing in the building (2026-12-23). A perspective camera at the height of somebody's eyes, inside the 3D view (view3d.js), which draws through it while it is on.
// One stands on a floor or a step that is really there: every step taken is measured on the solids that are drawn, so stairs are climbed riser by riser, walls stop you, and so do a
// drop of more than a step and a ceiling lower than your head.
//   drag: look round     a click on a floor or a step: go there     wheel, arrow keys: walk and turn
// Feet, in the space of the view: x right, y up, z down the plan.
import * as THREE from '../vendor/three.module.js';

export const EYE = 64, TALL = 68, WIDE = 75;      // inches: the eyes and the head of somebody of 5 ft 8 in. How many degrees of the room are in the picture, side to side
const STEP = 1, NEAR = 0.15, BODY = 0.7, STRIDE = 0.35, HEAD = (TALL - EYE) / 12;      // feet: the highest step up or down, the nearest that is drawn, half a body
const RAD = Math.PI / 180, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), typing = (t) => t?.closest?.('input, select, textarea, [role=slider], [role=dialog], [role=menu], [role=radio], [role=toolbar]');

// el: the view. groups(): what is solid. ground(): how high the floor of the level being edited is. stairs(): its stairs [{ foot, way, mid }], the picked one first. extent(): the box of the building
// busy(): a tool has the pointer. moved(): the eye is somewhere else. out(): asked to be let out
export function createInside({ canvas, groups, ground, stairs, extent, busy, moved, out }) {
  const cam = new THREE.PerspectiveCamera(50, 1, NEAR, 4000), ray = new THREE.Raycaster(), V = (x, y, z) => new THREE.Vector3(x, y, z), down = V(0, -1, 0), up = V(0, 1, 0);
  let on = false, been = false, corner = -1, wide = WIDE, tall = EYE, yaw = 0, tilt = 0, aspect = 1, feet = V(0, 0, 0), eye = V(0, 0, 0), go = null, held = new Set(), grab = null, hold = false, then = 0, why = '';
  let off = null, last = false, wideWas = 0; addEventListener('pointerdown', (e) => { last = e.target === canvas; }, true); const beside = () => document.body.classList.contains('elev-on');      // off: how much of the picture lies under panels. last: the last press was in this view
  const earth = () => ground() < 0.01 || (on && feet.y < 0.5);      // the ground is there to walk on: from a floor higher up it is not, until one stands on it
  const height = () => tall / 12, way = (a = yaw) => V(Math.sin(a), 0, -Math.cos(a)), gaze = () => V(Math.sin(yaw) * Math.cos(tilt), Math.sin(tilt), -Math.cos(yaw) * Math.cos(tilt));
  const solid = () => groups().flatMap((g) => { const L = []; g.updateMatrixWorld(); g.traverseVisible((m) => { if (m.isMesh && !m.geometry.isInstancedBufferGeometry && m.geometry.attributes.position?.count && !m.material.isShadowMaterial) L.push(m); }); return L; });
  let body = null; const things = () => (body ||= solid());      // until the building is drawn again
  const first = (o, d, far = 500) => { ray.set(o, d); ray.near = 0; ray.far = far; return ray.intersectObjects(things(), false)[0] || null; };
  // the same for the short looks a step takes (straight up or down, or level), many at a time: the triangles are sorted into squares of 2 ft of the plan
  let grid = null; const SQ = 2;
  function squares() {
    const G = new Map(), T = [], a = V(), b = V(), c = V(); for (const m of things()) { const p = m.geometry.attributes.position, ix = m.geometry.index, n = ix ? ix.count : p.count, M = m.matrixWorld;
      for (let i = 0; i + 2 < n; i += 3) { [a, b, c].forEach((q, k) => q.fromBufferAttribute(p, ix ? ix.getX(i + k) : i + k).applyMatrix4(M)); const t = T.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z) - 9, x1 = Math.floor(Math.max(a.x, b.x, c.x) / SQ), z1 = Math.floor(Math.max(a.z, b.z, c.z) / SQ), x0 = Math.floor(Math.min(a.x, b.x, c.x) / SQ), z0 = Math.floor(Math.min(a.z, b.z, c.z) / SQ); if ((x1 - x0) * (z1 - z0) > 1e4) { (G.big ||= []).push(t); continue; }
        for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) { const k = x * 65536 + z, L = G.get(k); L ? L.push(t) : G.set(k, [t]); } } } return { G, T };
  }
  // how far along the line from o, the way d, the first solid is, up to far; Infinity: nothing
  function near(o, d, far) {
    const { G, T } = (grid ||= squares()), seen = new Set(); let best = far, hit = false;
    const test = (t) => { const ax = T[t], ay = T[t + 1], az = T[t + 2], ex = T[t + 3] - ax, ey = T[t + 4] - ay, ez = T[t + 5] - az, fx = T[t + 6] - ax, fy = T[t + 7] - ay, fz = T[t + 8] - az, hx = d.y * fz - d.z * fy, hy = d.z * fx - d.x * fz, hz = d.x * fy - d.y * fx, D = ex * hx + ey * hy + ez * hz; if (Math.abs(D) < 1e-10) return; const wx = o.x - ax, wy = o.y - ay, wz = o.z - az, u = (wx * hx + wy * hy + wz * hz) / D; if (u < -1e-6 || u > 1 + 1e-6) return; const qx = wy * ez - wz * ey, qy = wz * ex - wx * ez, qz = wx * ey - wy * ex, v = (d.x * qx + d.y * qy + d.z * qz) / D; if (v < -1e-6 || u + v > 1 + 1e-6) return; const s = (fx * qx + fy * qy + fz * qz) / D; if (s >= 0 && s < best) { best = s; hit = true; } };
    const l = Math.hypot(d.x, d.z) * far, n = Math.ceil(l) + 1; for (let i = 0; i <= n; i++) { const k = Math.floor((o.x + d.x * far * i / n) / SQ) * 65536 + Math.floor((o.z + d.z * far * i / n) / SQ); if (seen.has(k)) continue; seen.add(k); for (const t of G.get(k) || []) test(t); } for (const t of G.big || []) test(t); return hit ? best : Infinity;
  }
  // the floor under a place, from no higher than somebody's hips: its height, or null
  const floorAt = (x, z, y, from = 2.4) => { const h = near(V(x, y + from, z), down, from + 40); return h < Infinity ? y + from - h : earth() ? (y + from > 0 ? 0 : null) : null; };
  const headroom = (x, z, y) => near(V(x, y + 4.1, z), up, Math.max(0.1, height() + HEAD - 4.1)) === Infinity;      // what is lower than the chest is in the way of the body, not of the head: a handrail beside you
  function place() {
    if (off) cam.setViewOffset(aspect, 1, off[0] * aspect, off[1], aspect, 1); else if (cam.view) cam.clearViewOffset();
    cam.fov = 2 * Math.atan(Math.tan(wide * RAD / 2) / Math.max(aspect, 0.4)) / RAD; cam.aspect = aspect; cam.position.copy(eye); cam.up.set(0, 1, 0); cam.lookAt(eye.clone().add(gaze())); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  }
  // one short stride: where the feet are after it, or null and why
  function stride(p, a, l) {
    const d = way(a), h = V(p.x, p.y + 3, p.z); if (near(h, d, l + BODY) < Infinity) return void (why = 'wall'); const x = p.x + d.x * l, z = p.z + d.z * l, y = floorAt(x, z, p.y);
    if (y == null || y < p.y - STEP) return void (why = 'A drop: this is an edge without a guard'); if (y > p.y + STEP) return void (why = 'Too high to step on'); if (!headroom(x, z, y)) return void (why = 'Too low to pass under');
    const q = V(x, y, z); for (const s of [1, -1]) { const e = way(a + s * Math.PI / 2), g = near(V(x, y + 3, z), e, BODY); if (g < BODY) { const u = V(x - e.x * (BODY - g), y, z - e.z * (BODY - g)), f = floorAt(u.x, u.z, y); if (f != null && Math.abs(f - y) < 0.1 && near(V(x, y + 3, z), e.clone().negate(), BODY * 2 - g) === Infinity) q.copy(u); } } return q;      // a hand's breadth off the wall beside one
  }
  // walk so many feet; along a wall one slides
  function walk(dist, turn = 0) { let p = feet.clone(), left = Math.abs(dist), s = Math.sign(dist); why = ''; const a = yaw + turn + (s < 0 ? Math.PI : 0); while (left > 1e-3) { const l = Math.min(STRIDE, left); left -= l; let q = null; for (const [t, k] of [[0, 1], [0.5, 0.85], [-0.5, 0.85], [1.1, 0.45], [-1.1, 0.45]]) if ((q = stride(p, a + t, l * k)) || why !== 'wall') break; if (!q) break; p = q; } const did = p.distanceTo(feet); feet.copy(p); return did; }
  const goTo = (p) => { go = { from: eye.clone(), to: V(p.x, p.y + height(), p.z), t: 0 }; feet.copy(p); };
  // a click: the floor or the step under the pointer, or as near to what stands there as one can get
  function click(x, y) {
    const r = canvas.getBoundingClientRect(); ray.setFromCamera(new THREE.Vector2(((x - r.left) / r.width) * 2 - 1, 1 - ((y - r.top) / r.height) * 2), cam); ray.near = 0; ray.far = 2000; const hit = ray.intersectObjects(things(), false)[0], d = ray.ray.direction; let p = null; why = '';
    const flat = d.y < -1e-3 ? -cam.position.y / d.y : Infinity;
    if (hit && hit.distance < flat + 0.5) { const n = hit.face.normal.clone().transformDirection(hit.object.matrixWorld); if (Math.abs(n.y) > 0.7 && d.y < 0) p = hit.point.clone(); else { const w = way(Math.atan2(d.x, -d.z)), k = Math.max(0, Math.hypot(hit.point.x - eye.x, hit.point.z - eye.z) - 3); const q = V(eye.x + w.x * k, 0, eye.z + w.z * k), f = floorAt(q.x, q.z, feet.y); if (f != null && Math.abs(f - feet.y) <= STEP) p = V(q.x, f, q.z); } }
    else if (flat < 400 && earth()) p = V(cam.position.x + d.x * flat, 0, cam.position.z + d.z * flat); if (!p) return; if (!headroom(p.x, p.z, p.y)) { why = 'Too low to stand there'; moved(why); return; } goTo(p); moved();
  }
  // where one is put first: a few paces before the foot of the stair, facing it, else across the longest view of the floor
  function choose() {
    const y = ground(), S = stairs()[0], E = extent(), C = [], T = S ? S.mid : V((E.x0 + E.x1) / 2, y + 4, (E.z0 + E.z1) / 2); let best = null;
    for (let x = E.x0 + 1; x < E.x1; x += 1.5) for (let z = E.z0 + 1; z < E.z1; z += 1.5) { let s; if (S) { const v = V(x - S.foot.x, 0, z - S.foot.z), d = v.length(); s = (v.dot(S.way) / -(d || 1)) * 1.6 - Math.abs(d - 13) / 7; } else s = Math.hypot(x - T.x, z - T.z); C.push({ x, z, s }); }
    C.sort((a, b) => b.s - a.s); const free = (c) => { const f = floorAt(c.x, c.z, y); if (f == null || Math.abs(f - y) > 0.3) return false; const h = V(c.x, y + 3, c.z), over = near(V(c.x, y + 1, c.z), up, 60); if (over === Infinity || over < 6) return false; for (let k = 0; k < 8; k++) if (near(h, way(k * Math.PI / 4), 1.6) < Infinity) return false; return true; };
    const sees = (c, p) => { const o = V(c.x, y + height(), c.z), d = p.clone().sub(o), l = d.length(); return !first(o, d.normalize(), l - 1.5); }; let tried = 0;
    for (const c of C) { if (++tried > 160) break; if (!free(c)) continue; best ||= c; if (!S || sees(c, V(S.foot.x, y + 1, S.foot.z))) { best = c; break; } }
    if (!best) best = { x: T.x, z: Math.max(E.z1, T.z) + Math.max(10, (E.x1 - E.x0) * 0.7) };      // nowhere inside: before the building
    feet.set(best.x, floorAt(best.x, best.z, y) ?? y, best.z); face(T);
  }
  // in a room somebody tapped (feet, plan): as near to that place as there is room to stand, looking the longest way
  function near_(at) {
    const y = ground(), ok = (x, z) => { const f = floorAt(x, z, y); if (f == null || Math.abs(f - y) > 0.3 || !headroom(x, z, f)) return null; for (let k = 0; k < 8; k++) if (near(V(x, f + 3, z), way(k * Math.PI / 4), 1.3) < Infinity || near(V(x, f + 1.2, z), way(k * Math.PI / 4), 1.1) < Infinity) return null; return V(x, f, z); };
    for (let r = 0; r <= 12; r += 0.75) for (let k = 0; k < (r ? 16 : 1); k++) { const p = ok(at[0] + Math.cos(k * Math.PI / 8) * r, at[1] + Math.sin(k * Math.PI / 8) * r); if (!p || (r && near(V(at[0], y + 7, at[1]), V(p.x - at[0], 0, p.z - at[1]).normalize(), r) < Infinity)) continue; feet.copy(p); let best = 0; for (let j = 0; j < 24; j++) { const a = j * Math.PI / 12, l = near(V(p.x, p.y + height(), p.z), way(a), 80); if (l < Infinity && l > best) { best = l; yaw = a; } } tilt = 0; return true; } return false;
  }
  const face = (T) => { const d = T.clone().sub(V(feet.x, feet.y + height(), feet.z)); yaw = Math.atan2(d.x, -d.z); tilt = clamp(Math.atan2(d.y, Math.hypot(d.x, d.z)), -0.35, 0.35); };
  // out in the open, looking at the building from off one of its corners, as far away as the lens needs to take it in: the front one first, then on round it
  function outside() {
    const E = extent(), n = (corner = (corner + 1) % 4), sx = n === 0 || n === 3 ? 1 : -1, sz = n < 2 ? 1 : -1, cx = (E.x0 + E.x1) / 2, cz = (E.z0 + E.z1) / 2, R = Math.hypot(E.x1 - E.x0, E.z1 - E.z0) / 2, half = wide * RAD / 2, up_ = Math.atan(Math.tan(half) / Math.max(aspect, 0.4)), d = Math.max(R + 6, (R * 1.05) / Math.sin(half)), k = d / Math.hypot(1, 1);
    feet.set(cx + sx * k, 0, cz + sz * k); yaw = Math.atan2(cx - feet.x, feet.z - cz); tilt = clamp(Math.atan2(E.top - height(), d) - up_ * 0.75, 0, 0.6);
  }
  const settle = () => { go = null; eye.set(feet.x, feet.y + height(), feet.z); place(); moved(); };
  const mine = (e) => on && !hold && !busy() && e.target === canvas;
  canvas.addEventListener('pointerdown', (e) => { if (!mine(e) || e.button) return; grab = { id: e.pointerId, x: e.clientX, y: e.clientY, far: 0 }; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', (e) => { if (!grab || grab.id !== e.pointerId || !on) return; const dx = e.clientX - grab.x, dy = e.clientY - grab.y, k = (wide * RAD) / (canvas.clientWidth || 1); grab.far += Math.hypot(dx, dy); grab.x = e.clientX; grab.y = e.clientY; if (grab.far < 5) return; yaw -= dx * k; tilt = clamp(tilt + dy * k, -1.4, 1.4); place(); moved(); });
  const drop = (e) => { if (!grab || grab.id !== e.pointerId) return; const g = grab; grab = null; if (e.type === 'pointerup' && g.far < 5 && on) click(e.clientX, e.clientY); }; canvas.addEventListener('pointerup', drop); canvas.addEventListener('pointercancel', drop);
  canvas.addEventListener('wheel', (e) => { if (!on || busy()) return; e.preventDefault(); const l = clamp(-e.deltaY * (e.deltaMode ? 16 : 1) / 80, -2.5, 2.5); if (walk(l)) moved(); else moved(why === 'wall' ? '' : why); }, { passive: false });
  addEventListener('keydown', (e) => { if (!on || !canvas.offsetParent || e.metaKey || e.ctrlKey || e.altKey || typing(e.target)) return; if (beside() && (!last || e.key === 'Escape')) return; if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); e.stopImmediatePropagation(); return out(); } if (!/^Arrow/.test(e.key)) return; e.preventDefault(); e.stopImmediatePropagation(); if (!held.has(e.key)) { held.add(e.key); press(e.key, 0.12); } }, true);
  addEventListener('keyup', (e) => held.delete(e.key), true); addEventListener('blur', () => held.clear());
  const press = (k, dt) => { if (k === 'ArrowLeft' || k === 'ArrowRight') { yaw += (k === 'ArrowLeft' ? -1 : 1) * 1.1 * dt; place(); moved(); } else if (walk((k === 'ArrowUp' ? 1 : -1) * 5 * dt)) moved(); else moved(why === 'wall' ? '' : why); };
  return {
    cam, get on() { return on; }, get wide() { return wide; }, get tall() { return tall; },
    enter(at = null) { on = true; if (!(at && near_(at)) && !been) choose(); been = true; settle(); },
    leave() { on = false; held.clear(); grab = go = null; off = null; if (wideWas) { wide = wideWas; wideWas = 0; } },
    // stand before a piece of a wall and look straight at it: m the middle of its foot, n the way out of it, len and high its size, in feet; sh: how much of the picture lies under panels.
    // As far back as it takes to see all of it, but never through what stands behind one
    before(m, n, len, high, sh) {
      const y = ground(), d = V(n[0], 0, n[1]), from = (a, h) => V(m[0] + n[0] * a, y + h, m[1] + n[1] * a), top = Math.min(6.2, high - 1), back = Math.min(60, near(from(0.4, top), d, 60) + 0.4), clear = (a) => { const o = from(a, height()); for (let k = 0; k < 8; k++) if (near(o, way(k * Math.PI / 4), 0.8) < Infinity) return false; return true; };
      wideWas ||= wide; off = sh; const want = Math.max(6, len / 2 / Math.tan(32 * RAD), high * 1.05); let a = Math.min(want, back - 1.2); for (let i = 0; i < 12 && a > 3 && !clear(a); i++) a -= 0.5; a = Math.max(2, a);
      wide = clamp(2 * Math.atan((len / 2 + 0.6) / a) / RAD, 58, 96); feet.copy(from(a, 0)); yaw = Math.atan2(-n[0], n[1]); tilt = 0; been = true; settle();
    },
    again() { choose(); settle(); },      // back to where one was put first
    outside() { if (!extent()) return; been = true; why = ''; outside(); settle(); },
    lens(v) { wide = clamp(v, 25, 110); place(); moved(); }, eyes(v) { tall = clamp(v, 24, 120); settle(); },
    hold(v) { hold = v; if (v) grab = null; }, stale() { body = grid = null; }, size(a) { aspect = a; if (on) place(); },
    // before every picture: true while something still moves
    frame() {
      const now = performance.now(), dt = Math.min(0.25, (now - then) / 1000); then = now; if (!on) return false; for (const k of held) press(k, dt); const to = V(feet.x, feet.y + height(), feet.z);
      if (go) { go.t = Math.min(1, go.t + dt / 0.55); const k = go.t * go.t * (3 - 2 * go.t); eye.lerpVectors(go.from, go.to, k); if (go.t >= 1) go = null; place(); return true; }
      const far = eye.distanceTo(to); if (far < 1e-3) return held.size > 0; eye.lerp(to, far < 0.02 ? 1 : 1 - 0.000001 ** dt); place(); return true;
    },
    where: () => ({ x: feet.x * 12, y: feet.z * 12, z: feet.y * 12, eye: [eye.x * 12, eye.z * 12, eye.y * 12], yaw: yaw / RAD, tilt: tilt / RAD, wide, why }),      // inches
  };
}
