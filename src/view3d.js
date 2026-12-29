// One-tap 2.5D cutaway (1 unit = 1 ft). Walls are not boxes: each wall is its solved plan outline
// (walls.js, the same polygons the plan draws) extruded to its own height. Joined walls touch face to face and
// never overlap, so the 3D is a set of separate, clean solids that agree with the plan exactly.
import { resting } from './rest.js';
import { shadeKept } from './shadowkept.js';
import { dressNight, undress, setNight, halosOf, litColor } from './lighting/night.js';
import { isLamp, lampOf } from './lighting/lamps.js';
import * as THREE from '../vendor/three.module.js';
import { OrbitControls } from '../vendor/OrbitControls.js';
import { ringArea, closest, wallT, difference } from './walls.js';
import { frame } from './openings.js';
import { inLine } from './through.js';
import { edgesWorn, along, soffit, uid } from './skin.js';
import { drape } from './groundbody.js';
import { buildLook, loadStyle, saveStyle, hexStr, LINE_PX, labMix } from './style.js';

const FT = 0.5;                    // cell -> ft
// the joints between boards, bricks or shingles, darker under each course, fading out where they would be finer than the screen can show
const LINES = `
          float joint = 0.0; { vec3 nw = abs(vWay); float up = vAt.y / uStep, al = (nw.x > nw.z ? vAt.z : vAt.x);
            if (uWay < 1.5) { float a = fwidth(up), f = fract(up); joint = ((1.0 - smoothstep(0.0, a * 1.3 + 0.03, f)) * 0.34 + smoothstep(0.55, 1.0, f) * 0.05) * (1.0 - smoothstep(0.25, 0.7, a)); }
            else if (uWay < 2.5) { float q = al / uStep, a = fwidth(q), f = abs(fract(q) - 0.5); joint = (1.0 - smoothstep(0.04, 0.04 + a * 1.4, f)) * 0.3 * (1.0 - smoothstep(0.2, 0.6, a)); }
            else if (uWay > 3.5 && uWay < 4.5) { float q = al / uStep, r = vAt.y / (uStep * 2.0), a = fwidth(q), b = fwidth(r), f = 0.5 - abs(fract(q) - 0.5), e = 0.5 - abs(fract(r) - 0.5); joint = max(1.0 - smoothstep(0.006, 0.006 + a * 1.5, f), 1.0 - smoothstep(0.003, 0.003 + b * 1.5, e)) * 0.68 * (1.0 - smoothstep(0.12, 0.45, max(a, b))); }
            else if (uWay > 4.5 && uWay < 8.5) { if (nw.y > 0.5) { vec2 p = (uWay > 5.5 && uWay < 6.5 ? vAt.zx : vAt.xz) / uStep, id, e; float w;
                if (uWay < 6.5) { float row = floor(p.y), long_ = 14.0, sh = fract(sin(row * 12.9898) * 43758.5453) * long_, u = (p.x + sh) / long_; id = vec2(floor(u), row); e = vec2((0.5 - abs(fract(u) - 0.5)) * long_, 0.5 - abs(fract(p.y) - 0.5)); w = 0.26; }
                else if (uWay < 7.5) { p = vec2(p.x + p.y, p.y - p.x) * 0.70711; vec2 c = floor(p), f = fract(p), b = 0.5 - abs(f - 0.5); float m = mod(c.x - c.y, 10.0); if (m < 4.5) { id = vec2(c.x - m, c.y); e = vec2(min(m + f.x, 5.0 - m - f.x), b.y); } else { id = vec2(c.x + 0.5, c.y + m); float k = m - 5.0; e = vec2(b.x, min(k + 1.0 - f.y, 4.0 - k + f.y)); } w = 0.26; }
                else { id = floor(p); e = 0.5 - abs(fract(p) - 0.5); w = 0.03; }
                float a = max(fwidth(p.x), fwidth(p.y)), far = 1.0 - smoothstep(0.2, 0.7, a); joint = (1.0 - smoothstep(0.01, 0.01 + a * 1.2, min(e.x, e.y))) * 0.34 * far + (fract(sin(dot(id, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * w * far; } }
            else if (uWay > 8.5) { float a = fwidth(up), f = fract(up), q = al / 0.2222, b = fwidth(q), e = fract(q); joint = max((1.0 - smoothstep(0.03, 0.03 + a * 1.2, f)) * (1.0 - smoothstep(0.25, 0.8, a)), (1.0 - smoothstep(0.06, 0.06 + b * 1.2, e)) * (1.0 - smoothstep(0.3, 0.9, b))) * 0.3; }
            else { float a = fwidth(up), f = fract(up), q = al / 0.6667 + 0.5 * mod(floor(up), 2.0), b = fwidth(q), e = fract(q); joint = max((1.0 - smoothstep(0.08, 0.08 + a * 1.2, f)), (1.0 - smoothstep(0.03, 0.03 + b * 1.2, e))) * -0.22 * (1.0 - smoothstep(0.25, 0.8, a)); } }`;
import { shapesOf, wallPrisms, DOOR_H, SILL, HEAD, CUT } from './prisms.js';
import { doorPieces } from './doors.js';
import { furnArt } from './render.js';
import { isGrown, treeOf } from './trees.js';
import { treeMeshes, bedMeshes } from './treelook.js';
import { bedPieces } from './planting.js';
import { liftPiece } from './lift3d.js';
import { goodOf, goodSolids, colorOf, seeThrough, normalsOf } from './goods.js';
import { STUFF } from './furn3d.js';
import { builtSoon, edgesOf, fillOf, fittings } from './built.js';
import { upOf } from './dormer.js';
import { shapesOf as solidsOf, cutLevel, piecesOf, sheetLess, shellKey, openLeft, slabParts, slabMesh, solidOf, boxOf, seams } from './carve.js';
import { framed as members, framingOf, sagged } from './framing.js';
import { faceOf } from './solids.js';
import { hitMesh } from './ray.js';
import { clipMesh, normals, oneSurface } from './loft.js';
import { footprint } from './levels.js';
import { railMesh, stairMesh } from './stairs.js';
import { isMade, LOOKS } from './stairdraw.js';
import { stairMeshes, finishOf } from './stairlook.js';
import { createInside } from './inside.js';
import { partsOf as caseParts, cutParts } from './casework.js';
import { hue } from './materials.js';
import { roofOf } from './roofbuilt.js';
import { hasPieces } from './bay.js';
import { finishesOf } from './trimwork.js';
import { bentRoof, wallsBelow } from './shapes.js';
import { pointAt as midAt, centerline as lineOf } from './walls.js';
import { dressShape, dressSlope, dress, slantsOver, dressRoof, trims, okLook, framePaint, glazed, FACES } from './finish.js';
import { liftMesh } from './liftparts.js';
import { escMesh } from './escalator.js';
import { garagesOf, garageMesh } from './garage.js';
import { lowered } from './lowfloor.js';
import { levelOfGround } from './ground.js';
import { footOfHouse, contoursOf } from './terrain.js';
import { leafMesh, openOf, mostOpen, touching } from './doormove.js';
import { RULES } from './rules.js';
import { cutaway, EARTH } from './cutaway.js';
import { heightsOn, paint as paintHeights, paintBase, paintWidths } from './cutheights.js';
import { glbOf } from './glb.js';
export { shapesOf, wallPrisms };

// ---------- pure geometry (tested in tests-walls.html) ----------
// slices side by side as one solid, without the faces they share
function sliceGeometry(sl) {
  const pos = [], tri = (...p) => p.forEach(([x, y, z]) => pos.push(x * FT, z, y * FT)), quad = (a, b, c, d) => { tri(a, b, c); tri(a, c, d); }, at = (p, z) => [p[0], p[1], z], near = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) < 1e-6;
  const area = (a, b) => b - a > 1e-6;
  for (const { ring: [A, B, C, D], z: [a0, b0, a1, b1] } of sl) {
    quad(at(A, a0), at(B, a1), at(B, b1), at(A, b0)); quad(at(C, a1), at(D, a0), at(D, b0), at(C, b1));      // the two faces of the wall
    quad(at(A, b0), at(B, b1), at(C, b1), at(D, b0)); quad(at(D, a0), at(C, a1), at(B, a1), at(A, a0));      // top and underside
    if (area(a0, b0) && !sl.some((s) => near(s.ring[1], A) && Math.abs(s.z[2] - a0) + Math.abs(s.z[3] - b0) < 1e-6)) quad(at(D, a0), at(A, a0), at(A, b0), at(D, b0));
    if (area(a1, b1) && !sl.some((s) => near(s.ring[0], B) && Math.abs(s.z[0] - a1) + Math.abs(s.z[1] - b1) < 1e-6)) quad(at(B, a1), at(C, a1), at(C, b1), at(B, b1));
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return g;
}
// a closed mesh: smooth where its faces run on into each other, sharp where they turn
function meshGeometry({ v, t }) {
  const N = t.map(([i, j, k]) => { const a = v[i], b = v[j], c = v[k], u = [(b[0] - a[0]) * FT, (b[1] - a[1]) * FT, b[2] - a[2]], w = [(c[0] - a[0]) * FT, (c[1] - a[1]) * FT, c[2] - a[2]], n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; return n; }), L = N.map((n) => Math.hypot(...n) || 1), at = v.map(() => []); t.forEach((T, f) => T.forEach((i) => at[i].push(f)));
  const pos = [], nor = []; t.forEach((T, f) => { for (const i of [T[0], T[2], T[1]]) { const s = [0, 0, 0]; for (const g of at[i]) if ((N[f][0] * N[g][0] + N[f][1] * N[g][1] + N[f][2] * N[g][2]) / L[f] / L[g] > 0.82) for (let k = 0; k < 3; k++) s[k] += N[g][k]; const l = Math.hypot(...s) || 1; pos.push(v[i][0] * FT, v[i][2], v[i][1] * FT); nor.push(s[0] / l, s[2] / l, s[1] / l); } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); return g;
}
// The evaluated building (built.js, inches) for the screen. A curved surface is shaded as one, whatever flat pieces it is made of; an edge between two surfaces stays an edge
// its edges, sorted: along its top, along its foot, the others, and those within a curved surface with the ways its two sides face
// is a point in a box however it is turned (or on it)? Used for the hollow round a lintel: inside its wall nobody sees it, and its lines would show through
const within = (box, p) => box.t.every(([i, j, k]) => { const a = box.v[i], b = box.v[j], c = box.v[k], u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; return (n[0] * (p[0] - a[0]) + n[1] * (p[1] - a[1]) + n[2] * (p[2] - a[2])) / (Math.hypot(...n) || 1) < 0.02; });
// how much of the line from a to b lies in such a box: [from, to] of its length, or null
const inBox = (box, a, b) => { let t0 = 0, t1 = 1; for (const [i, j, k] of box.t) { const o = box.v[i], p = box.v[j], q = box.v[k], u = [p[0] - o[0], p[1] - o[1], p[2] - o[2]], w = [q[0] - o[0], q[1] - o[1], q[2] - o[2]], n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], f = (x) => n[0] * (x[0] - o[0]) + n[1] * (x[1] - o[1]) + n[2] * (x[2] - o[2]), A = f(a), B = f(b); if (A > 0 && B > 0) return null; if (A > 0) t0 = Math.max(t0, A / (A - B)); else if (B > 0) t1 = Math.min(t1, A / (A - B)); } return t0 < t1 ? [t0, t1] : null; };
const lined = new WeakMap(); function linesOf(m) {
  let K = lined.get(m); if (K && K.of === m.seam?.key) return K; const set = () => ({ p: [], nA: [], nB: [] }); K = { top: set(), foot: set(), other: set(), curve: set() }; Object.defineProperty(K, 'of', { value: m.seam?.key }); const top = m.v.reduce((a, p) => Math.max(a, p[2]), -Infinity), P = (p) => [(p[0] / 6) * FT, p[2] / 12, (p[1] / 6) * FT], { N, C, list } = edgesOf(m);
  for (const e of list) { if (e.cls === 'tangent' || (e.cls === 'curve' && e.turn < 0.05 && !e.wave)) continue; let a = m.v[e.a], b = m.v[e.b]; if (m.hollow?.some((h) => within(h, a) && within(h, b)) || m.seam?.on(a, b)) continue; let gone = false; for (const h of m.trim || []) { const q = inBox(h, a, b); if (!q) continue; const A = a, B = b, P_ = (t) => A.map((x, i) => x + (B[i] - x) * t); if (q[0] < 1e-6 && q[1] > 1 - 1e-6) gone = true; else if (q[0] < 1e-6) a = P_(q[1]); else if (q[1] > 1 - 1e-6) b = P_(q[0]); } if (gone) continue; const [n, k] = e.f.map((f) => (e.cls === 'curve' ? C : N)[f] || [0, 0, 1]), level = Math.abs(a[2] - b[2]) < 1e-3, G = e.cls === 'curve' ? K.curve : level && Math.abs(a[2] - top) < 1e-3 ? K.top : level && Math.abs(a[2]) < 1e-3 ? K.foot : K.other; G.p.push(...P(a), ...P(b)); G.nA.push(n[0], n[2], n[1]); G.nB.push(k[0], k[2], k[1]); }
  for (const G of Object.values(K)) { G.nA = Float32Array.from(G.nA); G.nB = Float32Array.from(G.nB); } lined.set(m, K); return K;
}
const shaded = new WeakMap();      // worked out once for each solid: picking a wall or another level changing does not do it again
// Where a wall that runs past the floor (walls.js, pastBy) meets the wall over it, face over face and in the same paint, they are one wall to look at: no line is drawn between them.
// pairs: those walls between two levels, [lower, upper] as frames with their thickness; seams: { up, down } of a level, up at its top, down at its foot
function runsOn(low, high) {
  const out = []; for (const g of low.A.geo.walls.values()) if (g.up > 0) for (const w of Object.values(high.st.walls)) if (!w.kind && JSON.stringify(w.look || 0) === JSON.stringify(g.w.look || 0) && Math.abs(wallT(w) - g.t) < 1e-6 && inLine(g.w, w)) out.push([{ F: frame(g.w), t: g.t }, { F: frame(w), t: g.t }, `${g.id}:${JSON.stringify([g.w.x1, g.w.y1, g.w.x2, g.w.y2, g.w.bulge, w.x1, w.y1, w.x2, w.y2, w.bulge, g.t])}`]); return out;
}
function seamOn(lvl, m) {
  const S = lvl?.seams; if (!S || !(S.up.length + S.down.length || S.top || S.foot)) return null; const run = (E, side, a, b) => !!E && along(E.list, side, [a[0] / 6, a[1] / 6], [b[0] / 6, b[1] / 6]); const top = m.v.reduce((a, p) => Math.max(a, p[2]), -Infinity), on = ({ F, t }, p) => { const q = [p[0] / 6, p[1] / 6], s = F.along(q); return F.off(q) < t / 2 + 0.02 || (s < 0.01 || s > F.L - 0.01) && F.off(q) < t * 0.75; }, both = (L, a, b) => L.some(([x, y]) => [a, b].every((p) => on(x, p) && on(y, p)));
  return { key: JSON.stringify([S.up.map((q) => q[2]), S.down.map((q) => q[2]), S.top?.key, S.foot?.key]), on: (a, b) => Math.abs(a[2] - b[2]) < 1e-3 && (Math.abs(a[2]) < 1e-3 ? both(S.down, a, b) || run(S.foot, 'high', a, b) : (Math.abs(a[2] - top) < 1e-3 && both(S.up, a, b)) || run(Math.abs(a[2] - lvl.clear) < 1e-3 && S.top, 'low', a, b)) };
}
// a slab without the upright faces that a wall's face takes the place of (skin.js), or null where there are none
function bareOf(g, E) {
  const g0 = g.index ? g.toNonIndexed() : g, p = g0.attributes.position.array, n = g0.attributes.normal.array, W = E.list.filter((e) => e.worn).map((e) => ({ ...e, is: true })), keep = []; for (let i = 0; i < p.length; i += 9) { const c = [0, 2].map((k) => (p[i + k] + p[i + 3 + k] + p[i + 6 + k]) / 3 / FT); if (Math.abs(n[i + 1]) > 0.1 || !along(W, 'is', c, c)) keep.push(i); }
  if (keep.length * 9 === p.length) return null; const out = new THREE.BufferGeometry(); for (const [k, a] of [['position', p], ['normal', n]]) { const r = new Float32Array(keep.length * 9); keep.forEach((i, j) => r.set(a.subarray(i, i + 9), j * 9)); out.setAttribute(k, new THREE.BufferAttribute(r, 3)); } return out;
}
// some: only the triangles whose surface number passes
// a piece of goods.js for 3D: its triangles by color, round where it is round, and the lines where its faces turn sharply. In feet, y up
function goodDrawn(p, y) {
  const segs = [], parts = goodSolids(p).map(({ mat, mesh: { v, t } }) => { const pos = new Float32Array(t.length * 9), nor = new Float32Array(t.length * 9), F = v.map(([a, b, c]) => [a / 12, y + c / 12, b / 12]), E = new Map(), big = p.win * p.din > 60, nn = normalsOf({ v, t });
    t.forEach(([a, c, b], i) => { const [A, B, C] = [F[a], F[b], F[c]], u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], w = [C[0] - A[0], C[1] - A[1], C[2] - A[2]], n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n) || 1; [A, B, C].forEach((q, j) => { pos.set(q, i * 9 + j * 3); const q_ = nn[i][[0, 2, 1][j]]; nor.set([q_[0], q_[2], q_[1]], i * 9 + j * 3); });
      if (big && l > 1e-7) for (const [r, s] of [[a, b], [b, c], [c, a]]) { const k = r < s ? r * 1e6 + s : s * 1e6 + r, had = E.get(k); if (!had) E.set(k, [n.map((q) => q / l), r, s]); else { E.delete(k); if (had[0][0] * n[0] / l + had[0][1] * n[1] / l + had[0][2] * n[2] / l < 0.55) segs.push(...F[r], ...F[s]); } } });
    return { mat, pos, nor }; }); return { parts, segs };
}
function builtGeometry(m, some = null) {
  const had = shaded.get(m) || shadeOf(m); shaded.set(m, had); let { pos, nor } = had; if (some) { const on = had.tri.flatMap((f, i) => (some(m.t[f].s) ? [i * 9] : [])), part = (a) => { const r = new Float32Array(on.length * 9); on.forEach((at, i) => r.set(a.subarray(at, at + 9), i * 9)); return r; }; pos = part(pos); nor = part(nor); } else pos = pos.slice();
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); return g;
}
// only what looks down of a thin plate: its rim would show as a hair of the wrong paint along the wall under it
function facingDown(g) { const G = g.index ? g.toNonIndexed() : g, p = G.attributes.position.array, out = []; for (let i = 0; i < p.length; i += 9) { const y = [p[i + 1], p[i + 4], p[i + 7]], up = (p[i + 5] - p[i + 2]) * (p[i + 6] - p[i]) - (p[i + 3] - p[i]) * (p[i + 8] - p[i + 2]); if (Math.max(...y) - Math.min(...y) < 1e-4 && up < 0) for (let k = 0; k < 9; k++) out.push(p[i + k]); } const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(out, 3)); q.computeVertexNormals(); return q; }
// its edges as lines for the screen, y feet up: [[geometry, which of linesOf's groups]...]
// stretches that no line is drawn on: { k, over(p, i): does the piece that starts at p[i] lie on one }
// the stretches near a line, from squares of 4 ft: a round tower has thousands of them, and a line meets a few
const NEAR_FT = 4, nearTo = (list) => {
  const at = new Map(), sq = (v) => Math.floor(v / NEAR_FT), span = (a, b) => [sq(Math.min(a, b) - 0.07), sq(Math.max(a, b) + 0.07)]; list.forEach((q, n) => { const [x0, x1] = span(q[0], q[2]), [z0, z1] = span(q[1], q[3]); for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) { const k = `${x},${z}`; if (!at.has(k)) at.set(k, []); at.get(k).push(n); } });
  return (p) => { const [x0, x1] = span(p[0], p[3]), [z0, z1] = span(p[2], p[5]), y0 = Math.min(p[1], p[4]) - 0.02, y1 = Math.max(p[1], p[4]) + 0.02; if ((x1 - x0 + 1) * (z1 - z0 + 1) > 400) return list; const on = new Set(); for (let x = x0; x <= x1; x++) for (let z = z0; z <= z1; z++) for (const n of at.get(`${x},${z}`) || []) on.add(n); return [...on].sort((a, b) => a - b).map((n) => list[n]).filter((q) => q[4] <= y1 && q[5] >= y0); };
};
const lapsOf = (list) => ({ list, k: list.map((q) => q.map((x) => x.toFixed(2)).join()).join('|'), over: (p, i, up = false) => list.some(([ax, az, bx, bz, y0, y1]) => { const l = Math.hypot(bx - ax, bz - az) || 1, tx = (bx - ax) / l, tz = (bz - az) / l; return (up || Math.abs(p[i + 1] - p[i + 4]) < 0.02) && [i, i + 3].every((j) => { const x = p[j] - ax, z = p[j + 2] - az, s = x * tx + z * tz; return p[j + 1] > y0 - 0.02 && p[j + 1] < y1 + 0.02 && Math.abs(x * tz - z * tx) < 0.06 && s > -0.06 && s < l + 0.06; }); }) });
// the pieces of a flat line, from point to point, that none of these stretches covers: [[x, y, z, x, y, z]...]
const leftOf = (p, list, up = false) => {
  let left = [[0, 1]]; const l = Math.hypot(p[3] - p[0], p[5] - p[2]); if (l < 1e-6) return lapsOf(list).over(p, 0, up) ? [] : [p]; if (!up && Math.abs(p[1] - p[4]) >= 0.02) return [p]; const d = [(p[3] - p[0]) / l, (p[5] - p[2]) / l];
  for (const [ax, az, bx, bz, y0, y1] of list) {
    if ([1, 4].some((k) => p[k] <= y0 - 0.02 || p[k] >= y1 + 0.02)) continue; const w = Math.hypot(bx - ax, bz - az) || 1, tx = (bx - ax) / w, tz = (bz - az) / w; if ([0, 3].some((k) => Math.abs((p[k] - ax) * tz - (p[k + 2] - az) * tx) >= 0.06)) continue;
    const s = [[ax, az], [bx, bz]].map(([x, z]) => (x - p[0]) * d[0] + (z - p[2]) * d[1]), a = (Math.min(...s) - 0.06) / l, b = (Math.max(...s) + 0.06) / l; left = left.flatMap(([m, n]) => (b <= m || a >= n ? [[m, n]] : [[m, a], [b, n]].filter(([x, y]) => (y - x) * l > 1e-3)));
  }
  return left.map(([a, b]) => [a, b].flatMap((k) => [0, 1, 2].map((i) => p[i] + (p[i + 3] - p[i]) * k)));
};
const leftNear = (s, near) => leftOf(s, near(s));
const bared = (G, laps, y) => { const near = (laps.near ||= nearTo(laps.list)), p = [], nA = [], nB = [], P = y ? G.p.map((x, i) => (i % 3 === 1 ? x + y : x)) : G.p; for (let i = 0, k = 0; i < P.length; i += 6, k += 3) for (const q of leftNear(P.slice(i, i + 6), near)) { for (let j = 0; j < 6; j++) p.push(q[j]); for (let j = 0; j < 3; j++) { nA.push(G.nA[k + j]); nB.push(G.nB[k + j]); } } return { p, nA: new Float32Array(nA), nB: new Float32Array(nB) }; };
// Two pieces that stand on different levels and meet flush, in the same finish, are one surface to whoever looks at the house: no line lies between them, or every floor would show on the outside.
// L: [{ y, m, fin }], fin the finish as text. Gives the stretches where that is so, as lapsOf takes them: [[ax, az, bx, bz, y0, y1]...]
// rims: the painted edges of the floors, [{ y, fin, h, n, p, l }], which a solid meets flush as it meets another solid
export function flushJoins(L, rims = []) {
  const at = new Map(), out = [];
  L.forEach(({ y, m, fin }, id) => { if (fin == null) return; for (const G of Object.values(linesOf(m))) for (let i = 0, k = 0; i < G.p.length; i += 6, k += 3) { if (Math.abs(G.p[i + 1] - G.p[i + 4]) > 0.002) continue; const h = G.p[i + 1] + y, l = Math.hypot(G.p[i + 3] - G.p[i], G.p[i + 5] - G.p[i + 2]); if (l < 0.02) continue;
    const n = [G.nA, G.nB].map((q) => [q[k], q[k + 1], q[k + 2]]).filter((q) => Math.abs(q[1]) < 0.98), key = Math.round(h * 50); if (n.length) { if (!at.has(key)) at.set(key, []); at.get(key).push({ id, y, fin, h, n, p: [G.p[i], G.p[i + 2], G.p[i + 3], G.p[i + 5]], l }); } } });
  rims.forEach((r) => { const key = Math.round(r.h * 50); if (!at.has(key)) at.set(key, []); at.get(key).push(r); });
  for (const [key, A] of at) for (const a of A) for (const b of [...A, ...(at.get(key + 1) || [])]) { if (a === b || a.y === b.y || (a.rim && b.rim) || a.fin !== b.fin || Math.abs(a.h - b.h) > 0.02 || !a.n.some((q) => b.n.some((w) => q[0] * w[0] + q[1] * w[1] + q[2] * w[2] > 0.985))) continue;
    const t = [(a.p[2] - a.p[0]) / a.l, (a.p[3] - a.p[1]) / a.l], s = [0, 2].map((j) => { const x = b.p[j] - a.p[0], z = b.p[j + 1] - a.p[1]; return [x * t[0] + z * t[1], Math.abs(x * t[1] - z * t[0])]; }); if (s.some((q) => q[1] > 0.02)) continue;
    const u = Math.max(0, Math.min(s[0][0], s[1][0])), v = Math.min(a.l, Math.max(s[0][0], s[1][0])); if (v - u > 0.02) out.push([a.p[0] + t[0] * u, a.p[1] + t[1] * u, a.p[0] + t[0] * v, a.p[1] + t[1] * v, Math.min(a.h, b.h), Math.max(a.h, b.h)]); }
  return out;
}
const lineGeoms = (m, y, laps = null) => { const cut = laps?.k ? laps : null; return keepMade(m, `lines${y}|${m.seam?.key || ''}|${cut?.k || ''}`, () => Object.entries(linesOf(m)).map(([k, G]) => [k, cut ? bared(G, cut, y) : { ...G, p: y ? G.p.map((x, i) => (i % 3 === 1 ? x + y : x)) : G.p }]).filter(([, G]) => G.p.length).map(([k, G]) => { const g = fatGeometry(G.p); for (const n of ['nA', 'nB']) g.setAttribute(n, new THREE.InstancedBufferAttribute(G[n], 3)); return [g, k]; })); };
// cut off at 4 ft, as the plan is: { m, caps: rings in cells }, or the whole of it where it is lower
const at4 = (m) => keepMade(m, 'at4', () => { const b = boxOf(m); if (b.hi[2] <= CUT * 12) return { m, caps: [] }; if (b.lo[2] >= CUT * 12) return { m: { v: [], t: [] }, caps: [] }; const c = clipMesh(m, 2, CUT * 12, -1); return c.mesh ? { m: { ...c.mesh, faces: m.faces, cut4: true }, caps: c.loops.map((r) => r.map(([a, d]) => [a / 6, d / 6])) } : { m, caps: [] }; });
// several meshes as one, for pointing at: L: [[mesh, id]...]
function gathered(L) { const v = [], t = [], faces = {}; let n = 0; for (const [m, id] of L) { const at = v.length, to = new Map(); for (const p of m.v) v.push(p); for (const T of m.t) { if (!to.has(T.s)) { to.set(T.s, n); faces[n++] = { ...m.faces?.[T.s], wall: id }; } const q = [T[0] + at, T[1] + at, T[2] + at]; q.s = to.get(T.s); t.push(q); } } return { v, t, faces }; }
function shadeOf(m) {
  const { v, t } = m, N = normals(m), at = v.map(() => []), pos = [], nor = [], tri = []; t.forEach((T, f) => { for (let i = 0; i < 3; i++) at[T[i]].push([f, i]); });
  const wide = t.map((T) => [0, 1, 2].map((i) => { const a = v[T[i]], b = v[T[(i + 1) % 3]], c = v[T[(i + 2) % 3]], u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]; return Math.acos(Math.max(-1, Math.min(1, (u[0] * w[0] + u[1] * w[1] + u[2] * w[2]) / (Math.hypot(...u) * Math.hypot(...w) || 1)))); }));
  t.forEach((T, f) => { if (!N[f]) return; tri.push(f); for (const i of [T[0], T[2], T[1]]) { const s = [0, 0, 0]; for (const [g, c] of at[i]) if (N[g]) { const dot = N[f][0] * N[g][0] + N[f][1] * N[g][1] + N[f][2] * N[g][2]; if ((dot > 0.3 && oneSurface(m, t[g].s, T.s)) || dot > 0.9997) for (let k = 0; k < 3; k++) s[k] += N[g][k] * wide[g][c]; } const l = Math.hypot(...s) || 1; pos.push((v[i][0] / 6) * FT, v[i][2] / 12, (v[i][1] / 6) * FT); nor.push(s[0] / l, s[2] / l, s[1] / l); } });
  return { pos: Float32Array.from(pos), nor: Float32Array.from(nor), tri };
}
// the outline of what stands on a level, holes filled: what is outside it is outdoors
const outs = new WeakMap(), fpOf = (LA) => { let f = outs.get(LA.geo); if (!f) { const g = new Set([...LA.geo.walls.values()].filter((q) => q.w?.kind === 'guard').map((q) => q.w.id)); f = g.size ? footprint(LA.geo, g) : []; if (!f.length) f = footprint(LA.geo); outs.set(LA.geo, f); } return f; };      // a terrace behind its railing is outdoors: the wall beside it wears what the outside wears
// thin boards as one mesh for each colour, with their edges
function boards(list, y, cutHere) {
  const by = new Map(); for (const { color, mesh } of list) { let m = mesh; if (cutHere && Math.max(...m.v.map((p) => p[2])) > CUT * 12) { m = clipMesh(m, 2, CUT * 12, -1).mesh; if (!m?.t.length) continue; } if (!by.has(color)) by.set(color, []); by.get(color).push(m); }
  return [...by].map(([color, L]) => { const pos = [], p = []; for (const m of L) { for (const T of m.t) for (const i of [T[0], T[2], T[1]]) pos.push((m.v[i][0] / 6) * FT, m.v[i][2] / 12 + y, (m.v[i][1] / 6) * FT); for (const e of edgesOf(m).list) if (e.cls === 'sharp') for (const i of [e.a, e.b]) p.push((m.v[i][0] / 6) * FT, m.v[i][2] / 12 + y, (m.v[i][1] / 6) * FT); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return { color, g, p }; });
}
// What was made for a floor stays as long as the thing it was made from: an edit on one floor makes that floor again, not the thirteen others. k: at which height, cut or not
const madeOf = new WeakMap();
function keepMade(from, k, make) { let by = madeOf.get(from); if (!by) madeOf.set(from, (by = new Map())); if (!by.has(k)) { if (by.size > 60) by.delete(by.keys().next().value); by.set(k, make()); } return by.get(k); }
// A slab in two groups: 0 what lies level, 1 its edge all round. The floor on it is as pale as the paper, and with an edge as pale it looked like an outline with nothing in it
function edged(g) { const p = g.index ? g.toNonIndexed() : g, P = p.attributes.position.array, N = p.attributes.normal.array, L = [[], []]; for (let i = 0; i < P.length; i += 9) L[Math.abs(N[i + 1]) > 0.5 ? 0 : 1].push(i); const all = L.flat(), of = (A) => { const r = new Float32Array(P.length); all.forEach((at, k) => r.set(A.subarray(at, at + 9), k * 9)); return r; }, q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.BufferAttribute(of(P), 3)); q.setAttribute('normal', new THREE.BufferAttribute(of(N), 3)); q.addGroup(0, L[0].length * 3, 0); q.addGroup(L[0].length * 3, L[1].length * 3, 1); return q; }
const lifted = (geoms, y) => { for (const g of geoms) g.translate(0, y, 0); return geoms; };
export function prismGeometry(pr) {
  if (pr.mesh) return [meshGeometry(pr.mesh)];
  if (pr.slices) return [sliceGeometry(pr.slices)];
  const geoms = [];
  for (const { outer, holes } of shapesOf(pr.rings)) {
    const sh = new THREE.Shape(outer.map(([x, y]) => new THREE.Vector2(x * FT, -y * FT)));
    for (const h of holes) sh.holes.push(new THREE.Path(h.map(([x, y]) => new THREE.Vector2(x * FT, -y * FT))));
    const g = new THREE.ExtrudeGeometry(sh, { depth: pr.y1 - pr.y0, bevelEnabled: false, curveSegments: 1 });
    g.rotateX(-Math.PI / 2); g.translate(0, pr.y0, 0);
    geoms.push(g);
  }
  return geoms;
}
// Outline edges without the seams between joined walls: top edges shared by two walls of the same height are inside
// one continuous wall top, so they are skipped; vertical edges stand only at the corners of the plan outline.
export function wallEdges(geo, prisms) {
  const segs = [], key = (a, b, y) => { const k = (p) => `${p[0].toFixed(3)},${p[1].toFixed(3)}`; const [m, n] = [k(a), k(b)].sort(); return `${m}|${n}|${y.toFixed(3)}`; };
  const walls = prisms.filter((p) => p.part === 'wall');
  const count = new Map(), caps = prisms.filter((p) => p.corners);      // the wall over an arch runs on from the wall beside it: no line across its top
  const nearCap = (a, b, y) => caps.some((p) => Math.abs(p.y1 - y) < 1e-6 && [[1, 2], [3, 0]].some(([i, j]) => { const c = p.corners, d = (u, v) => Math.abs(u[0] - v[0]) + Math.abs(u[1] - v[1]); return Math.min(d(a, c[i]) + d(b, c[j]), d(a, c[j]) + d(b, c[i])) < 2 * p.near; }));
  for (const p of caps) for (const L of p.top) for (let i = 1; i < L.length; i++) segs.push([L[i - 1][0], p.y1, L[i - 1][1], L[i][0], p.y1, L[i][1], 'top']);
  for (const pr of walls) for (const r of pr.rings) for (let i = 0; i < r.length; i++) { const k = key(r[i], r[(i + 1) % r.length], pr.y1); count.set(k, (count.get(k) || 0) + 1); }
  for (const pr of walls) for (const r of pr.rings) for (let i = 0; i < r.length; i++) {
    const a = r[i], b = r[(i + 1) % r.length];
    if (count.get(key(a, b, pr.y1)) > 1 || (caps.length && nearCap(a, b, pr.y1))) continue;
    segs.push([a[0], pr.y1, a[1], b[0], pr.y1, b[1], 'top']);
  }
  // plan outline (the union) at the floor, and verticals at its corners up to the tallest wall there
  // (wall corners in a grid of 0.01 cells, so each is looked up instead of searched for among all of them)
  const grid = new Map(), G = 100; for (const pr of walls) for (const r of pr.rings) for (const q of r) { const k = `${Math.floor(q[0] * G)},${Math.floor(q[1] * G)}`, l = grid.get(k); if (l) l.push([q, pr.y1]); else grid.set(k, [[q, pr.y1]]); }
  const tops = (p) => { const i = Math.floor(p[0] * G), j = Math.floor(p[1] * G), out = []; for (let x = i - 1; x <= i + 1; x++) for (let y = j - 1; y <= j + 1; y++) for (const [q, t] of grid.get(`${x},${y}`) || []) if (Math.abs(q[0] - p[0]) < 1e-3 && Math.abs(q[1] - p[1]) < 1e-3) out.push(t); return out; };
  const topAt = (p) => Math.max(0, ...tops(p)), lowAt = (p) => Math.min(...tops(p));
  for (const p of prisms) if (p.edges && p.part !== 'glass') for (const [a, b] of p.edges) segs.push([a[0], a[2], a[1], b[0], b[2], b[1], 'opening']);
  const outline = [...(geo.bare || geo.plan), ...geo.apart.flatMap((g) => g.rings)];
  const openV = new Map();   // opening corners: a jamb runs from the sill (or the floor) to the head
  for (const pr of prisms) if (pr.part === 'sill' || pr.part === 'head') for (const r of pr.rings) for (const q of r) { const k = `${q[0].toFixed(3)},${q[1].toFixed(3)}`; const span = openV.get(k) || {}; span[pr.part] = pr; openV.set(k, span); }
  for (const pr of prisms) if (pr.corners) {      // an arch: its jambs run up to the spring line, then the curve itself on both faces
    for (const q of pr.corners) openV.set(`${q[0].toFixed(3)},${q[1].toFixed(3)}`, { done: true });
    pr.corners.forEach((q, i) => { if (pr.spring[i] > pr.from) segs.push([q[0], pr.from, q[1], q[0], pr.spring[i], q[1], 'opening']); });
    for (const L of pr.line) for (let i = 1; i < L.length; i++) segs.push([L[i - 1][0], L[i - 1][2], L[i - 1][1], L[i][0], L[i][2], L[i][1], 'opening']);
  }
  for (const r of outline) for (let i = 0; i < r.length; i++) {
    const a = r[i], b = r[(i + 1) % r.length];
    segs.push([a[0], 0, a[1], b[0], 0, b[1], 'base']);
    const k = `${a[0].toFixed(3)},${a[1].toFixed(3)}`;
    if (openV.get(k)?.done || caps.some((p) => p.corners.some((c) => Math.abs(c[0] - a[0]) + Math.abs(c[1] - a[1]) < p.near))) continue;
    if (openV.has(k)) { const sp = openV.get(k), y0 = sp.sill ? sp.sill.y1 : 0, y1 = sp.head ? sp.head.y0 : (sp.sill ? HEAD : DOOR_H); if (y1 > y0) segs.push([a[0], y0, a[1], a[0], y1, a[1], 'opening']); continue; }
    // a vertical only where the outline really turns: the facets of a curved wall (a few degrees each) stay smooth
    const z = r[(i - 1 + r.length) % r.length], u = [a[0] - z[0], a[1] - z[1]], w = [b[0] - a[0], b[1] - a[1]];
    const turn = Math.abs(Math.atan2(u[0] * w[1] - u[1] * w[0], u[0] * w[0] + u[1] * w[1]));
    const lo = lowAt(a);
    if (turn < 0.2 && lo >= topAt(a)) continue;
    segs.push([a[0], 0, a[1], a[0], topAt(a), a[1], 'crease']); if (lo < topAt(a)) segs.push([a[0], lo, a[1], a[0], topAt(a), a[1], 'crease']);
  }
  // the soffits and sills of openings
  for (const pr of prisms) if (pr.part !== 'wall' && pr.part !== 'glass' && !pr.slices && !pr.mesh) for (const r of pr.rings) for (let i = 0; i < r.length; i++) {
    const a = r[i], b = r[(i + 1) % r.length], y = pr.part === 'sill' ? pr.y1 : pr.y0;
    segs.push([a[0], y, a[1], b[0], y, b[1], 'opening']);
  }
  return segs;
}

// ---------- looks: pale surfaces + one ink colour (see looks.js) ----------
const GAP = 11;   // ft between layers when exploded

const rgb = (hex) => [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];

// Constant-pixel-width lines: one instanced quad per segment, built in the vertex shader (WebGL lines are always 1px).
function fatLines(segs, mat) { if (!segs.length) return null; const m = new THREE.Mesh(fatGeometry(segs), mat); m.frustumCulled = false; return m; }
function fatGeometry(segs) {
  const n = segs.length / 6, g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const A = new Float32Array(n * 3), B = new Float32Array(n * 3);
  for (let k = 0; k < n; k++) { A.set(segs.slice(k * 6, k * 6 + 3), k * 3); B.set(segs.slice(k * 6 + 3, k * 6 + 6), k * 3); }
  g.setAttribute('iA', new THREE.InstancedBufferAttribute(A, 3)); g.setAttribute('iB', new THREE.InstancedBufferAttribute(B, 3));
  g.instanceCount = n; return g;
}
// upright pieces { ring in cells, z0, z1 in inches, bare?, lines? } at a floor y feet up, one geometry for each kind that `of` tells apart, and the lines on them
function merged(list, y, of) {
  const by = new Map(), segs = []; for (const q of list) {
    if (q.mesh) {      // a solid of its own, in the plan's inches (the curved top of a door)
      const k = of(q), to = by.get(k) || by.set(k, []).get(k), n = to.length; for (const [a, b, c] of q.mesh.t) for (const i of [a, c, b]) { const v = q.mesh.v[i]; to.push(v[0] / 12, y + v[2] / 12, v[1] / 12); }
      if (!q.bare) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(to.slice(n), 3)); const e = new THREE.EdgesGeometry(g, 20); for (const x of e.attributes.position.array) segs.push(x); e.dispose(); g.dispose(); }
      for (const [a, b] of q.lines || []) segs.push(a[0] * FT, y + a[2] / 12, a[1] * FT, b[0] * FT, y + b[2] / 12, b[1] * FT); continue;
    }
    const sh = new THREE.Shape(q.ring.map(([a, b]) => new THREE.Vector2(a * FT, -b * FT))), g = new THREE.ExtrudeGeometry(sh, { depth: (q.z1 - q.z0) / 12, bevelEnabled: false, curveSegments: 1 }); g.rotateX(-Math.PI / 2); g.translate(0, y + q.z0 / 12, 0);
    const k = of(q), to = by.get(k) || by.set(k, []).get(k), p = g.attributes.position.array; for (let i = 0; i < p.length; i++) to.push(p[i]);
    if (!q.bare) { const e = new THREE.EdgesGeometry(g, 20), a = e.attributes.position.array; for (let i = 0; i < a.length; i++) segs.push(a[i]); e.dispose(); } g.dispose();
    for (const [a, b] of q.lines || []) segs.push(a[0] * FT, y + a[2] / 12, a[1] * FT, b[0] * FT, y + b[2] / 12, b[1] * FT);
  }
  return { segs, by: [...by].map(([k, pos]) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return [k, g]; }) };
}
const boxSegs = (x, z, w, d, y0, y1) => {
  const X = [x, x + w], Z = [z, z + d], out = [];
  for (const y of [y0, y1]) { out.push(X[0], y, Z[0], X[1], y, Z[0], X[1], y, Z[0], X[1], y, Z[1], X[1], y, Z[1], X[0], y, Z[1], X[0], y, Z[1], X[0], y, Z[0]); }
  for (const a of X) for (const b of Z) out.push(a, y0, b, a, y1, b);
  return out;
};

export function create3D(el, style = null) {      // style: the one chosen in the planner, so the first picture already has it
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, stencil: true });
  const PR = Math.min(window.devicePixelRatio || 1, 2); renderer.setPixelRatio(PR);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.VSMShadowMap;
  el.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  // Orthographic: parallel projection, no perspective shrink, so a 10 ft wall measures the same near and far.
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 8000);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true; controls.minZoom = 0.4; controls.maxZoom = 8;
  // true isometric: the eye always looks down at 35.26°, from one of the four corners. A drag turns it; let go and it settles on the
  // nearest corner, so every space is drawn at the same three equal axes. Off (setIso(false)): free to turn and tilt
  const ISO = Math.acos(1 / Math.sqrt(3)), QT = Math.PI / 2; let iso = true, aim = null, aimN = 0;
  const lockIso = (on) => { controls.minPolarAngle = on ? ISO : 0; controls.maxPolarAngle = on ? ISO : Math.PI; };
  const corner = (a) => Math.round((a - QT / 2) / QT) * QT + QT / 2;
  lockIso(true);
  controls.addEventListener('start', () => { aim = null; controls.enableDamping = true; });
  let aimTo = 0; controls.addEventListener('end', () => { if (iso && !kept) settle(); });      // no coasting: it settles straight onto the corner
  // the view follows the hand a little behind, so when a quick drag is let go most of the turn is still to come: all of it counts for which corner is the nearest, and the view turns on from where it is seen now (a quarter turn at most, so it never comes round the other way)
  function settle() {
    const t = controls.target, a = controls.getAzimuthalAngle(); controls.enableDamping = false; controls.update();
    const b = controls.getAzimuthalAngle(), d = Math.max(-QT, Math.min(QT, a - b)), v = camera.position.clone().sub(t), c = Math.cos(d), s = Math.sin(d); aim = corner(b); aimTo = performance.now() + 300;
    if (d) { camera.position.set(t.x + v.x * c + v.z * s, camera.position.y, t.z - v.x * s + v.z * c); controls.update(); }
  }
  let reach = 20;
  // How far a surface is set back behind its lines grows with every step you zoom out: past 0.2 ft it is held there, or a wall no longer hides what stands behind it
  let backK = 1; scene.onBeforeRender = (R, sc, cam) => {
    const px = 2 / (cam.projectionMatrix.elements[5] * R.getDrawingBufferSize(bufV).y), k = cam.isOrthographicCamera ? Math.min(1, 0.2 / (1.42 * px)) : 1; if (k === 1 && backK === 1) return; backK = k;
    sc.traverse((m) => { for (const q of m.material ? [m.material].flat() : []) if (q.polygonOffset) { q.userData.back ??= q.polygonOffsetFactor; q.polygonOffsetFactor = q.userData.back * k; } });
  }; const bufV = new THREE.Vector2();
  const hemi = new THREE.HemisphereLight(0xffffff, 0xd8d4c8, 1.2); scene.add(hemi);
  const key = new THREE.DirectionalLight(0xffffff, 2.6); key.castShadow = true; scene.add(key, key.target);
  key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0004; key.shadow.normalBias = 0.03; key.shadow.radius = 9; key.shadow.blurSamples = 20;
  const fill = new THREE.DirectionalLight(0xffffff, 0.5); fill.position.set(-60, 40, 60); scene.add(fill);   // lifts the faces the camera sees
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShadowMaterial({ color: 0x1a1a18, opacity: 0.2 }));
  ground.rotation.x = -Math.PI / 2; ground.position.y = -0.02; ground.receiveShadow = true; scene.add(ground);
  // The slab of the ground floor reaches a foot under the floor, and this plane lies at the floor: painted after it, the shadow showed through its edge as through glass. So it is painted first, on the ground of the site
  // if there is one, and everything that is built comes over it. In the pass of the solid things a material is only blended if it says how
  Object.assign(ground.material, { transparent: false, depthWrite: false, blending: THREE.CustomBlending, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlpha }); ground.renderOrder = -1;
  const gFloor = new THREE.Group(), gFurn = new THREE.Group(), gWall = new THREE.Group(), gGuide = new THREE.Group(), gSite = new THREE.Group(), gTool = new THREE.Group();
  scene.add(gFloor, gFurn, gWall, gGuide, gSite, gTool);
  const mistU = { value: new THREE.Vector2(0, 0) }, paperU = { value: new THREE.Vector3(1, 1, 1) };      // where the lines and faces behind a cut begin to fade into the paper, and where they are gone (feet from the eye)
  const sec = cutaway(renderer, scene, { solid: [gFloor, gWall], loose: [gFurn] }, { mist: mistU, paper: paperU, sun: key });      // the whole building cut through (cutaway.js)
  // the heights on it (cutheights.js), on a sheet of their own over the picture. Measured when the building or the cut has changed, drawn where they are seen at every frame
  const over = document.createElement('canvas'); over.className = 'cut-heights'; over.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none'; over.hidden = true; el.appendChild(over); let HT = null, tall = true;
  const heights = (always = false) => { const o = sec.at; if (!o || !last || !(tall || always)) return null; const k = `${turn}|${o.look}|${o.at}`; if (HT?.k !== k) { const [s, A, , , , ST] = last, L = ST ? ST.levels.filter((l, i) => ST.whole || i === ST.cur).map((l) => ({ name: l.name || '', elev: l.elev / 12, A: l.A || A })) : [{ name: 'Floor', elev: 0, A }], sh = Object.assign({}, s.shapes, ...(ST ? ST.levels.map((l) => l.st?.shapes) : [])); HT = { k, H: heightsOn(L, [gFloor, gWall], { side: !!o.n[0], at: o.at, ground: o.ground, skip: (m) => !!m.userData.rail || (m.userData.shape && !['mass', 'floor', 'roof'].includes(sh[m.userData.shape]?.as || 'mass')) }) }; } return HT.H; };
  const drawHeights = (g, w, h, k) => { const o = sec.at, H = heights(), F = o?.base?.(o); if (!(H || F) || camera.position.x * o.n[0] + camera.position.z * o.n[1] <= o.at * (o.n[0] + o.n[1])) return; camera.updateMatrixWorld(); const v = new THREE.Vector3(), side = !!o.n[0], at = (u, y) => { v.set(side ? o.at : u, y, side ? u : o.at).project(camera); return [((v.x + 1) / 2) * w, ((1 - v.y) / 2) * h]; }, how = { ink: hexStr(L0.deep), paper: hexStr(L0.paper), k }; if (H) paintHeights(g, H, at, how); paintBase(g, F, at, how); paintWidths(g, H, F, at, how); };
  const showHeights = () => { const on = !!sec.at && (tall || !!sec.at.base?.(sec.at)); if (over.hidden === on) over.hidden = !on; if (!on) return; const d = Math.min(3, window.devicePixelRatio || 1), w = el.clientWidth, h = el.clientHeight; if (over.width !== Math.round(w * d) || over.height !== Math.round(h * d)) { over.width = Math.round(w * d); over.height = Math.round(h * d); } const g = over.getContext('2d'); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, over.width, over.height); drawHeights(g, over.width, over.height, d); };
  const labels = ['01 · floor', '02 · furniture', '03 · walls'].map((t) => { const d = document.createElement('div'); d.textContent = t; d.style.cssText = 'position:absolute;pointer-events:none;font:11px ui-monospace,Menlo,monospace;letter-spacing:.06em;text-transform:uppercase;opacity:0;white-space:nowrap'; el.appendChild(d); return d; });
  let S = style || loadStyle(), L0 = buildLook(S), moving = false, calmT = 0;
  let site = {}, kept = null, last = null, running = false, framed = false, eyeY = 0, aspect = 1, bounds = { x0: 0, x1: 1, z0: 0, z1: 1 }, near = null; const eyeV = new THREE.Vector3();
  let ex = 0, exV = 0, exTarget = 0, shot = null;      // shot: a clip being filmed (below)
  const lineMats = [], toolMats = [];      // toolMats: the lines a tool shows, which stay while the building is drawn again
  let targets = [], core = null, extent = null;      // what can be pointed at, and how far the building reaches (feet)
  const hatchU = { value: 0 }, spU = { value: 4.2 };
  const labMixHex = (a, b, t) => labMix(a, b, t);
  const lineMat = (hex, cls = 'crease', turn = '') => {      // turn: a line that knows its two faces. 'edge': seen unless both face away. 'curve': only where one faces the eye and the other does not
    const m = new THREE.ShaderMaterial({
      uniforms: { uRes: { value: new THREE.Vector2(1, 1) }, uWidth: { value: 1 }, uColor: { value: new THREE.Vector3(...rgb(hex)) }, uMist: mistU, uPaper: paperU },
      clipping: true, vertexShader: `#include <clipping_planes_pars_vertex>
        uniform vec2 uRes; uniform float uWidth; uniform vec2 uMist; varying float vMist; attribute vec3 iA; attribute vec3 iB; ${turn ? 'attribute vec3 nA; attribute vec3 nB;' : ''}
        void main(){ vec4 va = modelViewMatrix*vec4(iA,1.0), vb = modelViewMatrix*vec4(iB,1.0); bool eye = projectionMatrix[2][3] < -0.5; vec3 to = eye ? -0.5*(va.xyz+vb.xyz) : vec3(0.0,0.0,1.0);      // eye: seen from a place (inside.js), not from far away
          if (eye) { float n = -0.16; if (va.z > n && vb.z > n) { gl_Position = vec4(2.0,2.0,2.0,1.0); return; } if (va.z > n) va = mix(va, vb, (n-va.z)/(vb.z-va.z)); else if (vb.z > n) vb = mix(vb, va, (n-vb.z)/(va.z-vb.z)); }
          ${turn ? `float za = dot((modelViewMatrix*vec4(nA,0.0)).xyz, to), zb = dot((modelViewMatrix*vec4(nB,0.0)).xyz, to); if (${turn === 'edge' ? 'max(za, zb) < 1e-4' : 'za * zb > 0.0'}) { gl_Position = vec4(2.0,2.0,2.0,1.0); return; }` : ''} vec4 a = projectionMatrix*va; vec4 b = projectionMatrix*vb;
          vec2 na = a.xy/a.w, nb = b.xy/b.w; vec2 d = (nb-na)*uRes; float L = length(d); vec2 dir = L>1e-4 ? d/L : vec2(1.0,0.0); vec2 nrm = vec2(-dir.y, dir.x);
          float t = position.x; vMist = uMist.y > 0.0 ? smoothstep(uMist.x, uMist.y, -mix(va.z, vb.z, t)) : 0.0; float wide = max(0.7, uWidth*(uMist.y > 0.0 ? 1.25 - vMist : 1.0)); vec2 px = mix(na,nb,t)*uRes*0.5; px += nrm*position.y*wide*0.5 + dir*(t*2.0-1.0)*wide*0.5;
          // pulled toward the eye by about a pixel and a half of real distance, never over 6 in: a share of the view depth
          // would be several feet with a large site loaded, and the walls would show through the roof
          // The surfaces are set back too, by up to 1.42 px of real distance and never over 0.2 ft (backK below). The two together stay under the way through a 4½ in wall, or what stands behind it (shelves) shows through when you zoom out
          float px1 = 2.0/(projectionMatrix[1][1]*uRes.y), lift = clamp(1.5*px1, 0.05, max(0.05, 0.4 - min(1.42*px1, 0.2))) * abs(projectionMatrix[2][2]);
          float z = mix(a.z/a.w, b.z/b.w, t) - min(lift, 0.0004); if (eye) { vec2 d2 = -vec2(va.z, vb.z), l2 = min(min(vec2(0.02) + d2*3.0/(projectionMatrix[1][1]*uRes.y), vec2(0.5)), d2*0.3); vec2 q = -projectionMatrix[2][2] + projectionMatrix[3][2]/(d2-l2); z = mix(q.x, q.y, t); } gl_Position = vec4(px*2.0/uRes, z, 1.0);
          vec4 mvPosition = mix(va, vb, t);
          #include <clipping_planes_vertex>
        }`,
      fragmentShader: `#include <clipping_planes_pars_fragment>
        uniform vec3 uColor; uniform vec3 uPaper; varying float vMist; void main(){
          #include <clipping_planes_fragment>
          gl_FragColor = vec4(mix(uColor, uPaper, vMist), 1.0); }`,
    });
    m.userData.w = LINE_PX[cls];
    lineMats.push(m); return m;
  };
  // stroke widths are px at a 1600 px wide drawing, scaled by the real output width: the hierarchy survives any screen or export size
  let moving3 = [];      // the garage doors that are shown, each able to make its leaf again
  const setWidths = () => { const v = new THREE.Vector2(); renderer.getDrawingBufferSize(v); const sc = (v.x / 1600) * L0.lw; for (const m of [...lineMats, ...toolMats]) { m.uniforms.uRes.value.copy(v); m.uniforms.uWidth.value = Math.max(0.7, m.userData.w * sc); } };

  function fitFrustum(a) {
    aspect = a;
    const halfH = Math.max(reach * 1.15, reach * 1.3 / a) * (1 + 0.7 * ex);
    camera.left = -halfH * a; camera.right = halfH * a; camera.top = halfH; camera.bottom = -halfH; camera.updateProjectionMatrix();
  }
  function resize() {
    const W = el.clientWidth, H = el.clientHeight, cv = renderer.domElement; if (!W || !H) return;
    const [w, h] = shot?.size || [W, H], k = shot?.size ? Math.min(W / w, H / h) : 1;      // a clip has its own size, whatever the window's; it is shown whole, in the middle
    renderer.setSize(w, h, false); Object.assign(cv.style, { width: w * k + 'px', height: h * k + 'px', position: shot?.size ? 'absolute' : '', left: shot?.size ? (W - w * k) / 2 + 'px' : '', top: shot?.size ? (H - h * k) / 2 + 'px' : '' });
    setWidths(); fitFrustum(w / h); inside.size(w / h);
  }
  // What leaves the drawing is let go only after the next picture, and only if it has not come back: a wall that did not change is the same solid again. Letting go of it at once made
  // three.js believe its corners were still on the graphics card, and the wall was drawn without its surfaces (2026-12-24, tests SR111)
  const gone = new Set(), clear = (g) => { for (const c of [...g.children]) { g.remove(c); if (c.geometry) gone.add(c.geometry); if (c.material && !lineMats.includes(c.material)) for (const m of [c.material].flat()) m.dispose(); } };
  const letGo = () => { if (!gone.size) return; scene.traverse((m) => { if (m.geometry) gone.delete(m.geometry); }); for (const g of gone) g.dispose(); gone.clear(); };

  function buildGuides() {
    clear(gGuide); if (ex < 0.01) return;
    const L = L0, top = 2 * GAP * ex + 8, pts = [];
    for (const x of [bounds.x0, bounds.x1]) for (const z of [bounds.z0, bounds.z1]) pts.push(x, 0, z, x, top, z);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    const ln = new THREE.LineSegments(g, new THREE.LineDashedMaterial({ color: L.deep, dashSize: 0.7, gapSize: 0.6, transparent: true, opacity: Math.min(1, ex * 1.4) }));
    ln.computeLineDistances(); gGuide.add(ln);
  }

  let fall = null;      // what comes down while Simulate runs
  function update(s, A, cut, sel, G, ST) {
    last = [s, A, cut, sel, G, ST]; inside.stale(); const now = last, again = () => { if (last === now) update(...now); };
    let topFt = 0;
    const L = L0; applyQuality();
    // the surroundings are only built again when they or the style change
    const land_ = (ST ? ST.levels[0]?.st : s) && solidsOf(ST ? ST.levels[0].st : s).land, earth = land_?.earth || null, sameSite = site.m && site.G === G && site.L === L && site.earth === earth && (!earth || site.form === land_.form); for (const g of [gFloor, gFurn, gWall]) clear(g); if (!sameSite) { if (near) clear(near.group); clear(gSite); near = null; } lineMats.length = 0; const ox = A.ox || 0, oy = A.oy || 0;
    const W = A.W, H = A.H;
    renderer.setClearColor(L.bg); ground.material.color.setHex(L.dark ? 0x050a20 : 0x1a1a18); ground.material.opacity = L.shade * 0.75;
    key.castShadow = L.F.shadows; ground.visible = L.F.shadows; if (key.shadow.mapSize.x !== L.F.shadowRes) { key.shadow.mapSize.set(L.F.shadowRes, L.F.shadowRes); key.shadow.map?.dispose(); key.shadow.map = null; }
    hemi.intensity = L.amb * 1.5; hemi.groundColor.setHex(0xd8d4c8); key.intensity = L.sun * 1.7; fill.intensity = 1.7 * (1 - L.shade);
    // at night (lighting/night.js) no sun shines: the light of the lamps is worked out in the surfaces themselves
    const N_ = night && !ST?.fall?.any ? night : null; if (N_) { hemi.intensity = 6.2; hemi.groundColor.setHex(0xffffff); key.intensity = fill.intensity = 0; key.castShadow = ground.visible = false; }
    for (const l of labels) l.style.color = N_ ? '#8d96a8' : hexStr(L.deep);
    // the sun lens, when on, becomes the key light; otherwise a fixed low light from the back-right so the shadows fall toward the camera
    const sn = A.sunNow, dir = sn && sn.up ? [sn.dx * Math.cos(sn.alt * Math.PI / 180), Math.sin(Math.max(8, sn.alt) * Math.PI / 180), sn.dy * Math.cos(sn.alt * Math.PI / 180)] : [0.5, 0.95, -0.4];
    const dl = Math.hypot(...dir); key.userData.dir = dir.map((v) => v / dl);
    const mk = (c, o = {}) => new THREE.MeshLambertMaterial({ color: c, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1, ...o });
    // tone shader: Lambert gives how lit a face is; the shader turns that into a tone between 'lit' and 'shade' of the paper/ink ramp
    // (OKLab, from style.js), and in Illustration adds engraved hatching whose density follows the tone.
    // lines: { way: 1 courses, 2 upright boards, 3 bricks, 4 panels, 5 and 6 boards on a floor, 7 herringbone, 8 tiles, step: inches between them }, drawn on the surface at its real height, so they run on round corners and from floor to floor
    const toned = (light, dark, o = {}, slant = 0, lines = null) => {
      const m = mk(0xffffff, o), u = { uWay: { value: lines?.way || 0 }, uStep: { value: Math.max(0.5, lines?.step || 6) / 12 }, uLight: { value: new THREE.Color(light) }, uDark: { value: new THREE.Color(dark) }, uInk: { value: new THREE.Color(L.lines.crease) }, uHatch: hatchU, uSp: spU, uRef: { value: 1.9 }, uSlant: { value: slant } };
      m.userData.tint = u.uLight.value;      // what colour it is, for a program that knows nothing of these shaders (glb.js)
      m.onBeforeCompile = (sh) => {
        Object.assign(sh.uniforms, u);
        if (lines?.way) sh.vertexShader = 'varying vec3 vAt; varying vec3 vWay;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vAt = position; vWay = normal;');
        sh.fragmentShader = `${lines?.way ? 'varying vec3 vAt; varying vec3 vWay; uniform float uWay; uniform float uStep;\n' : ''}uniform vec3 uLight; uniform vec3 uDark; uniform vec3 uInk; uniform float uHatch; uniform float uSp; uniform float uRef; uniform float uSlant;\n` + sh.fragmentShader.replace('#include <opaque_fragment>', `${lines?.way ? LINES : ''}
          float tl = dot(outgoingLight, vec3(0.3333)); float tk = clamp(1.0 - tl / uRef + uSlant * (0.6 - normal.x * 0.8), 0.0, 1.0);
          outgoingLight = mix(uLight, uDark, tk)${lines?.way ? ' * (1.0 - joint)' : ''};
          if (uHatch > 0.001) {
            vec2 dir = normal.y > 0.6 ? vec2(0.0, 1.0) : (normal.x > 0.0 ? vec2(0.7071, -0.7071) : vec2(0.7071, 0.7071));
            float t1 = dot(gl_FragCoord.xy, dir) / uSp, t2 = dot(gl_FragCoord.xy, vec2(-dir.y, dir.x)) / uSp;
            float w1 = clamp((tk - 0.36) * 1.9, 0.0, 0.5), w2 = clamp((tk - 0.6) * 2.2, 0.0, 0.35);
            float a1 = fwidth(t1) + 0.001, a2 = fwidth(t2) + 0.001;
            float l1 = (1.0 - smoothstep(w1 - a1, w1 + a1, fract(t1))) * step(0.01, w1), l2 = (1.0 - smoothstep(w2 - a2, w2 + a2, fract(t2))) * step(0.01, w2);
            outgoingLight = mix(outgoingLight, uInk, max(l1, l2) * uHatch * 0.5);
          }
          #include <opaque_fragment>`);
      };
      m.customProgramCacheKey = () => (lines?.way ? 'toned-lines' : 'toned');
      return m;
    };
    // while Simulate runs (ST.fall) and something falls, what stands is seen through, so that nothing hides what comes down
    const F_ = ST?.fall || null, X_ = F_?.any ? { transparent: true, opacity: 0.2, depthWrite: false } : {}, thinM = F_?.any ? toned(L.floor, L.surfLit, { transparent: true, opacity: 0.3, depthWrite: false }) : null; fall = null;
    const wallX = L.wallA < 0.995 && !F_?.any ? { transparent: true, opacity: L.wallA, depthWrite: false } : X_, faint = (M) => { if (L.treeA < 0.995) for (const m of M) { m.material = m.material.clone(); Object.assign(m.material, { transparent: true, opacity: L.treeA, depthWrite: false }); } return M; };
    const wallM = toned(L.wallLit, L.wallShade, wallX), overM = mk(0xc4553f), selM = toned(labMixHex(L.surfLit, L.accent, 0.22), labMixHex(L.surfShade, L.accent, 0.22)), glassM = mk(L.glass, { transparent: true, opacity: 0.5 }), glassO = mk(0x5f6c72, { transparent: true, opacity: 0.78 }), screenM = mk(0x3d4245, { transparent: true, opacity: 0.42 }), floorM = toned(L.floor, L.surfLit), wetM = toned(L.wet, L.surfLit), furnM = toned(L.furnLight, L.furnDark);
    const backM = toned(L.floor, L.surfLit, { polygonOffsetFactor: 2, polygonOffsetUnits: 8 });      // a slab whose edge a wall covers: a hair behind that wall, where they meet
    selM.polygonOffsetFactor = selM.polygonOffsetUnits = 0.4;      // a picked wall is drawn over the solid it is part of: just in front of it, and behind the lines
    // the lifted pieces (lift3d.js): cushions and crowns are soft and see-through, the bold stroke is ink
    const liftM = { body: furnM, wet: wetM, soft: toned(L.furnLight, L.furnDark, { transparent: true, opacity: 0.78 }), bold: toned(labMixHex(L.furnDark, L.lines.crease, 0.7), L.lines.crease), crown: toned(L.furnLight, L.furnDark, { transparent: true, opacity: 0.42, depthWrite: false }), paint: toned(labMixHex(L.furnLight, L.paper, 0.62), labMixHex(L.furnLight, L.furnDark, 0.35)), pane: toned(L.furnDark, L.furnDark), tyre: toned(labMixHex(L.furnDark, L.deep, 0.6), labMixHex(L.furnDark, L.deep, 0.85)) };
    const earthM = toned(L.paper, labMix(L.paper, L.deep, 0.3));
    const slabM = [floorM, toned(labMixHex(L.surfLit, L.lines.crease, 0.1), labMixHex(L.surfShade, L.lines.crease, 0.12))];
    slabM[1].polygonOffsetFactor = slabM[1].polygonOffsetUnits = 2.5;      // behind whatever lies flush with it
    const caseCutM = new THREE.MeshBasicMaterial({ color: labMixHex(L.furnDark, L.poche, 0.45), side: THREE.DoubleSide }), mullM = mk(L.lines.crease), faceM = toned(labMixHex(L.surfLit, L.lines.crease, 0.1), labMixHex(L.surfShade, L.lines.crease, 0.24), X_), sashM = toned(labMixHex(L.surfLit, L.lines.crease, 0.38), labMixHex(L.surfShade, L.lines.crease, 0.5), X_), roofM = toned(labMixHex(L.surfLit, L.lines.crease, 0.06), labMixHex(L.surfShade, L.lines.crease, 0.16), X_, 0.42), leafM = toned(labMixHex(L.surfLit, L.lines.crease, 0.14), labMixHex(L.surfShade, L.lines.crease, 0.2), X_), doorM = toned(labMixHex(L.surfLit, 0xffffff, 0.4), labMixHex(L.surfShade, L.furnDark, 0.1));
    // paint (finish.js): the colour a person chose, in the light and the ink of the drawing style
    const tintOn = (v, on) => { const own = parseInt(hue(v).slice(1), 16); return on ? labMixHex(own, L.accent, 0.22) : own; }, paints = new Map(), paint = (v, lines = null, on = false) => { const c = hue(v), k = `${c}|${lines ? `${lines.way},${lines.step}` : ''}|${on ? 'on' : ''}`; if (!paints.has(k)) { const h = tintOn(c, on), m = toned(labMixHex(h, 0xffffff, 0.12), labMixHex(h, L.deep, 0.42), {}, 0, lines); m.userData.paint = [c, lines]; if (on) m.polygonOffsetFactor = m.polygonOffsetUnits = 0.4; paints.set(k, m); } return paints.get(k); };
    for (const [k, c] of Object.entries(STUFF)) liftM[k] = paint(c); liftM.glass = glassM;      // what furniture is made of (furn3d.js)
    const LM = {}; for (const c of ['section', 'silhouette', 'crease', 'opening', 'furniture']) LM[c] = lineMat(L.lines[c], c);
    const wallCls = { section: [], silhouette: [], crease: [], opening: [] }, furnSegs = [], doorSegs = [];
    const me = ST ? ST.levels[ST.cur] : null, meY = me ? me.elev / 12 : 0;
    // floors (flat, pale: the walls and furniture carry the colour); the level being edited shows its rooms, the others stand on their slabs
    const floorPos = new Map();      // one mesh per floor material, not one per strip: a big hall is thousands of strips
    for (const rm of A.rooms) {
      if (rm.open || F_?.any) continue;
      const m = /Bath|Half bath/.test(rm.tag) ? wetM : floorM;
      const set = new Set(rm.cells), done = new Set();
      for (const c of rm.cells) {
        if (done.has(c)) continue; let e = c; while (set.has(e + 1) && (e + 1) % W !== 0) { e++; done.add(e); } done.add(c);
        const x0 = ((c % W) + ox) * FT, x1 = x0 + (e - c + 1) * FT, z0 = (((c / W) | 0) + oy) * FT, z1 = z0 + FT, y = meY + 0.01;
        if (!floorPos.has(m)) floorPos.set(m, []); floorPos.get(m).push(x0, y, z0, x0, y, z1, x1, y, z1, x0, y, z0, x1, y, z1, x1, y, z0);
      }
    }
    for (const [m, pos] of floorPos) { const f = new THREE.Mesh(soup(pos), m); f.receiveShadow = true; gFloor.add(f); }
    // walls: the solved outlines, extruded; they cast the shadows. With levels, every level stands at its own floor, its
    // walls rising to the slab above; the slabs (derived from the walls, levels.js) sit between them. By default the view is
    // a cutaway into the level being edited: the levels below it, it, and no slab over it. "Whole building" (ST.whole) adds
    // the levels above and the roof. Cut at 4 ft cuts the level being edited (and never shows what is above it).
    const isSel = (id) => (sel instanceof Set ? sel.has(id) : id === sel); targets = []; const reached = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity };
    const caps4 = (caps, y) => { const pocheM = new THREE.MeshBasicMaterial({ color: L.poche, side: THREE.DoubleSide }); for (const { outer, holes } of shapesOf(caps)) { const sh = new THREE.Shape(outer.map(([x, z]) => new THREE.Vector2(x * FT, -z * FT))); for (const h of holes) sh.holes.push(new THREE.Path(h.map(([x, z]) => new THREE.Vector2(x * FT, -z * FT)))); const cap = new THREE.Mesh(new THREE.ShapeGeometry(sh), pocheM); cap.rotation.x = -Math.PI / 2; cap.position.y = y + CUT + 0.02; gWall.add(cap); } };
    ground.visible = !earth; gSite.position.y = levelOfGround(ST ? ST.levels[0]?.st : s) / 12; ground.position.y = gSite.position.y - 0.02;      // the ground lies where it was said to lie, under the floor or level with it
    const barM = (v) => (v ? paint(v) : mullM), mullOf = (LA, id) => barM(framePaint(LA.geo.walls.get(id)?.w));      // the frames of a wall of glass, in their paint
    const contourSegs = [[], []], turned = [];      // the edges of the finished solids, with the ways their faces look
    const addWalls = (LA, y, clearIn, active, cutHere, st, lvl) => {
      const K = st ? cutLevel(st, LA.geo, clearIn) : null, cut4 = (m) => (cutHere ? at4(m) : { m, caps: [] }), LEFT = openLeft(LA.geo, K);      // K: what the level's cuts take out of its walls (carve.js)
      const prisms = keepMade(LA.geo, `walls${!!cutHere},${clearIn}`, () => wallPrisms(LA.geo, cutHere, clearIn)), built = builtSoon(LA.geo, clearIn, again, K?.fit), one = built && !built.say.length && built.list.length ? built.list.map((p) => cut4(K ? K.wall(p.mesh, p.ids) : p.mesh)) : null;
      const solid = (m, mat, cls) => { if (!m.t.length) return; const [g] = keepMade(m, `solid${y}`, () => lifted([builtGeometry(m)], y)), mesh = new THREE.Mesh(g, mat); mesh.castShadow = mat !== glassM && mat !== glassO; mesh.receiveShadow = true; gWall.add(mesh); if (cls) turned.push({ y, cutHere, m, cls }); };
      // siding, brick and paint: the same solid, each face in what it wears. While it is seen through (Simulate) it is plain
      const high = { top: clearIn, under: slantsOver(st?.shapes), on: Object.values(st?.shapes || {}).flatMap((q) => (!q.hide && (q.slope?.on || (bentRoof(q) && wallsBelow(st, q, (w) => midAt(lineOf(w), 0.5))))) || []) }, looks = JSON.stringify([...LA.geo.walls.values()].flatMap((g) => (g.w?.look || glazed(g.w) ? [[g.id, g.w.look || 0, framePaint(g.w) || 0]] : [])).concat([...(LA.geo.solids || []), ...(LA.geo.niches || [])].map((b) => [b.id, b.look || 0]))), worn = !thinM && ([...LA.geo.walls.values()].some((g) => okLook(g.w?.look) || okLook({ color: g.w?.look?.inside }) || glazed(g.w)) || [...(LA.geo.solids || []), ...(LA.geo.niches || [])].some((b) => b.look)), wear = (m) => { if (!worn || !m.t.length) return solid(m, wallM, true); for (const { look, g } of keepMade(m, `worn${y}|${looks}|${JSON.stringify(high)}`, () => dress(m, LA.geo, fpOf(LA), high).map((q) => ({ look: q.look, g: lifted([builtGeometry(q.mesh)], y)[0] })))) { const f = look && FACES[look.face], mesh = new THREE.Mesh(g, look && 'frame' in look ? barM(look.frame) : look ? paint(look.color, f?.way ? { way: f.way, step: look.course || f.course } : null) : wallM); if (look && wallX !== X_) Object.assign(mesh.material, wallX); mesh.castShadow = mesh.receiveShadow = mesh.userData.shell = true; gWall.add(mesh); } turned.push({ y, cutHere, m, cls: true }); };
      const Fr = framingOf(st), hollow = [...Fr.pockets.filter((p) => p.inside), ...Fr.ends].map((p) => p.mesh);
      if (one) for (const { m, caps } of one) { if (!m.t.length) continue; if (hollow.length && !cutHere) { m.hollow = hollow; m.trim = Fr.ends.map((p) => p.deep); } m.seam = seamOn(lvl, m); wear(m); if (caps.length) caps4(caps, y); targets.push({ kind: 'wall', y, lvl, geo: LA.geo, mesh: m }); }
      else if (LA.geo.walls.size) targets.push({ kind: 'wall', y, lvl, geo: LA.geo, of: LA.geo, key: `pieces${clearIn}|${K?.fit?.key || ''}`, make: () => gathered([...LA.geo.walls.keys()].flatMap((id) => piecesOf(LA.geo, id, clearIn, K?.fit).map((m) => [K ? K.piece(m, id) : m, id]))) });
      if (prisms.some((p) => p.part === 'glass' || p.part === 'mull')) targets.push({ kind: 'wall', y, lvl, geo: LA.geo, of: LA.geo, key: `fill${clearIn}|${K ? K.cuts.map((c) => c.id) : ''}|${K?.fit?.key || ''}`, own: K, make: () => gathered(fillOf(LA.geo, clearIn, K?.fit).map((p) => [K ? K.piece(p.mesh, p.id) : p.mesh, p.id])) });
      // a painted wall that is picked keeps its paint, tinted like all that is picked, so that a colour shows while it is chosen
      const mine = one && worn && active ? [...LA.geo.walls.values()].filter((g) => isSel(g.id) && g.w?.look).map((g) => g.id) : [];
      for (const id of mine) for (const p of piecesOf(LA.geo, id, clearIn, K?.fit)) { const m = cut4(K ? K.piece(p, id) : p).m; if (m.t.length) for (const { look, mesh } of dress(m, LA.geo, fpOf(LA), high)) { const f = look && FACES[look.face], q = new THREE.Mesh(lifted([builtGeometry(mesh)], y)[0], look && !('frame' in look) ? paint(look.color, f?.way ? { way: f.way, step: look.course || f.course } : null, true) : selM); q.castShadow = q.receiveShadow = q.userData.shell = true; gWall.add(q); } }
      // a wall that is cut: its glass and frames less the cut, and itself when it is picked or while the whole solid is not ready
      const open = K ? new Set([...LA.geo.walls.keys()].filter((id) => K.changed(id))) : null;
      const paneOf = (id) => (worn && !cutHere && LA.geo.walls.get(id)?.w?.kind !== 'glass' ? glassO : glassM);      // the glass of a painted house, the same under a roof as under a floor
      if (open?.size) { for (const id of open) if (!one || (active && isSel(id) && !mine.includes(id))) for (const m of piecesOf(LA.geo, id, clearIn, K.fit).map((q) => K.piece(q, id))) solid(cut4(m).m, active && isSel(id) ? selM : wallM); for (const p of fillOf(LEFT, clearIn, K.fit)) if (open.has(p.id)) solid(cut4(K.piece(p.mesh, p.id)).m, p.mat === 'glass' ? paneOf(p.id) : mullOf(LA, p.id), p.mat === 'glass' ? null : 'opening'); }
      // the boards round the openings and at the corners
      if (one && worn && [...LA.geo.walls.values()].some((g) => okLook(g.w?.look) && (g.w.look.trim || g.w.look.cornice) || hasPieces(g))) for (const { color, g, p } of keepMade(LEFT, `trims${y},${!!cutHere},${clearIn}`, () => boards(trims(LEFT, fpOf(LA), LA.geo.roofs || [], clearIn ?? 96, lvl?.elev > 0 ? lvl.slab || 12 : 0), y, cutHere))) { const mesh = new THREE.Mesh(g, paint(color)); mesh.castShadow = false; mesh.receiveShadow = true; gWall.add(mesh); for (let i = 0; i < p.length; i++) wallCls.opening.push(p[i]); }
      const drawn = (pr) => !open?.has(pr.id) && (!one || pr.part === 'glass' || pr.part === 'mull' || (active && isSel(pr.id) && !mine.includes(pr.id)));      // with one solid, a single piece is only drawn over it to show that it is selected
      for (const pr of prisms) if (drawn(pr)) for (const g of keepMade(pr, `piece${y}`, () => lifted(prismGeometry(pr), y))) {
        const mesh = new THREE.Mesh(g, pr.part === 'glass' ? paneOf(pr.id) : pr.fill === 'screen' ? screenM : pr.rail && active && isSel(pr.id) ? selM : pr.fill ? paint(pr.color) : pr.part === 'mull' ? mullOf(LA, pr.id) : active && isSel(pr.id) ? (pr.look ? paint(pr.look.color, pr.look.face && FACES[pr.look.face]?.way ? { way: FACES[pr.look.face].way, step: pr.look.course || 6 } : null, true) : selM) : wallM);
        mesh.castShadow = pr.part !== 'glass'; mesh.receiveShadow = true; gWall.add(mesh);
      }
      // the frames of windows, and a threshold where a door leads outside (built.js). The doors themselves come below
      for (const { color, given, parts: f, face } of fittings(LEFT, clearIn, K).tints) { if (f.t.length) solid(cutHere ? cut4(f).m : f, color && (worn || given) ? paint(color) : sashM, 'opening'); if (face.t.length) solid(cutHere ? cut4(face).m : face, color && worn ? paint(color) : faceM, 'opening'); }
      // the floors that were laid and the boards round the rooms (trimwork.js)
      if (!thinM) for (const q of finishesOf(LA)) { solid(q.mesh, paint(q.color, q.lines || null)); if (q.part === 'floor') gWall.children[gWall.children.length - 1].castShadow = false; }
      // section poché: when the walls are cut, the cut faces are solid ink, like a drawn section
      if (cutHere && !one) {
        const pocheM = new THREE.MeshBasicMaterial({ color: L.poche, side: THREE.DoubleSide });
        for (const pr of prisms) if (pr.part === 'wall' || pr.caps?.length && pr.part !== 'glass') for (const { outer, holes } of shapesOf(pr.part === 'wall' ? pr.rings : pr.caps)) {
          const sh = new THREE.Shape(outer.map(([x, y]) => new THREE.Vector2(x * FT, -y * FT)));
          for (const h of holes) sh.holes.push(new THREE.Path(h.map(([x, y]) => new THREE.Vector2(x * FT, -y * FT))));
          const cap = new THREE.Mesh(new THREE.ShapeGeometry(sh), pocheM); cap.rotation.x = -Math.PI / 2; cap.position.y = y + pr.y1 + 0.02; gWall.add(cap);
        }
      }
      if (one) { for (const pr of prisms) if (pr.part === 'mull' && pr.edges && !open?.has(pr.id)) for (const [a, b] of pr.edges) wallCls.opening.push(a[0] * FT, a[2] + y, a[1] * FT, b[0] * FT, b[2] + y, b[1] * FT); }
      else for (const [x0, y0, z0, x1, y1, z1, k] of wallEdges(LA.geo, prisms)) (wallCls[k === 'top' ? (cutHere ? 'section' : 'silhouette') : k === 'base' ? 'silhouette' : k] || wallCls.crease).push(x0 * FT, y0 + y, z0 * FT, x1 * FT, y1 + y, z1 * FT);
      const trees = LA.furn.filter((p) => isGrown(p.f)).length, beds = bedPieces(st); if (beds.length) { const L_ = beds.map((p) => ({ q: treeOf(p, st), tint: active && isSel(p.f.bed) ? L.accent : null, id: p.f.bed })); gFurn.add(...faint(bedMeshes(L_, y, { month: st.site?.season ?? null }))); topFt = Math.max(topFt, ...L_.map(({ q }) => y + q.stand / 12 + q.h)); }
      // the doors (doors.js): shut in their frames; open, as on the plan, where the walls are cut. All the pieces of one colour are one mesh
      const lit = active ? [...LA.geo.walls.values()].flatMap((g) => g.openings).filter((o) => isSel(o.id)).map((o) => o.id) : [], D = keepMade(LEFT, `doors${y},${!!cutHere},${clearIn},${lit}`, () => merged(doorPieces(LEFT, { open: !!cutHere, cut: !!cutHere, clearIn }), y, (q) => `${q.m}|${q.color || ''}|${lit.includes(q.id) ? 1 : ''}`));
      for (const [k, g] of D.by) { const [m, color, on] = k.split('|'), mesh = new THREE.Mesh(g, m === 'glass' ? glassM : m === 'metal' ? liftM.bold : color ? paint(color, null, !!on) : on ? selM : doorM); mesh.castShadow = m !== 'glass'; mesh.receiveShadow = true; mesh.userData.door = m; gWall.add(mesh); }
      for (let i = 0; i < D.segs.length; i++) doorSegs.push(D.segs[i]);
      // closets and cabinets drawn as one run: all the pieces of one colour are one mesh. They are built in, so they are cut where the walls are: nothing hangs in the air above a cut wall
      for (const p of LA.cases || []) {
        if (p.c.hide || p.Q.say) continue; const sel = one && active3dSel(p.id), look = p.c.look || {}, o = keepMade(p, `case${y},${!!cutHere}`, () => merged(cutHere ? cutParts(p.c, CUT * 12, p.Q) : caseParts(p.c, p.Q), y, (q) => q.m));
        for (const [m, g] of o.by) { const tint = m === 'top' ? look.top : m === 'body' || m === 'front' ? look.color : null, mesh = new THREE.Mesh(g, tint ? toned(tintOn(tint, sel), labMixHex(tintOn(tint, sel), 0x000000, 0.25)) : sel && !['metal', 'dark', 'cut'].includes(m) ? selM : { body: liftM.cabinet, front: liftM.cabinet, top: liftM.stone, metal: liftM.steel, dark: liftM.black, cloth: liftM.linen, cut: caseCutM }[m] || furnM); mesh.castShadow = m !== 'cloth'; mesh.receiveShadow = true; mesh.userData.run = p.id; gFurn.add(mesh); } for (let i = 0; i < o.segs.length; i++) furnSegs.push(o.segs[i]);
      }
      const wares = new Map(); for (const p of LA.furn) {
        if (p.f.hide) continue;
        if (isGrown(p.f)) { const q = treeOf(p, st), M = treeMeshes(q, y, { many: trees, tint: active && isSel(p.f.id) ? L.accent : null, month: st.site?.season ?? null }); gFurn.add(...faint(M)); topFt = Math.max(topFt, y + q.stand / 12 + q.h); continue; }
        if (goodOf(p.f.sym)) { const o = keepMade(p, `good${y}`, () => goodDrawn(p, y)), on = active && isSel(p.f.id); for (const q of o.parts) { const k = `${on ? '*' : ''}${q.mat}${N_ && q.mat === 'light' && isLamp(p.f) ? `~${litColor(p, (f) => N_(f, lvl?.id), lampOf(p.f, p.win).k)}` : ''}`; (wares.get(k) || wares.set(k, []).get(k)).push(q); } for (let i = 0; i < o.segs.length; i++) furnSegs.push(o.segs[i]); topFt = Math.max(topFt, y + (p.z + p.def.h) / 12); continue; }
        const art = furnArt(p); if (art) { const o = keepMade(p, `lift${y}`, () => { const q = liftPiece(p, art, y, liftM, FT); return { segs: q.segs, parts: q.meshes.map((m) => ({ g: m.geometry, mat: Object.keys(liftM).find((n) => liftM[n] === m.material), cast: m.castShadow, takes: m.receiveShadow, order: m.renderOrder })) }; });
          for (const q of o.parts) { const m = new THREE.Mesh(q.g, liftM[q.mat]); m.castShadow = q.cast; m.receiveShadow = q.takes; m.renderOrder = q.order; gFurn.add(m); } for (let i = 0; i < o.segs.length; i++) furnSegs.push(o.segs[i]); continue; }
        const R = p.draw, x = R.x * FT, z = R.y * FT, w = R.w * FT, d = R.h * FT, h = Math.max(0.04, p.def.h / 12);
        const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), p.def.wet ? wetM : furnM); b.position.set(x + w / 2, y + h / 2, z + d / 2); b.castShadow = true; b.receiveShadow = true; gFurn.add(b);
        furnSegs.push(...boxSegs(x, z, w, d, y, y + h));
      }
      for (const [k, L_] of wares) { const on = k[0] === '*', [m, glow] = (on ? k.slice(1) : k).split('~'), c = parseInt(colorOf(m).slice(1), 16), g = new THREE.BufferGeometry(); for (const [a, n] of [['pos', 'position'], ['nor', 'normal']]) { const all = new Float32Array(L_.reduce((s, q) => s + q[a].length, 0)); let i = 0; for (const q of L_) { all.set(q[a], i); i += q[a].length; } g.setAttribute(n, new THREE.BufferAttribute(all, 3)); }
        const mesh = new THREE.Mesh(g, glow ? Object.assign(mk(c), { userData: { lit: glow.split(',').map(Number) } }) : on ? selM : seeThrough(m) ? glassM : m === 'light' ? mk(c, { emissive: 0x6a5a30 }) : toned(c, labMixHex(c, 0x000000, 0.38))); mesh.castShadow = !seeThrough(m); mesh.receiveShadow = true; gFurn.add(mesh); }
      topFt = Math.max(topFt, y + (clearIn ?? 96) / 12);
    };
    // the walls of the dormers: they stand on a roof, and have their own height whatever the slab over this floor is (dormer.js)
    const addUps = (st, y, active, cutHere, lvl) => { for (const u of upOf(st)) if (!u.hide) { const was = topFt; addWalls({ geo: u.geo, furn: [] }, y, null, active, cutHere, st, lvl); topFt = Math.max(was, cutHere ? 0 : y + u.top / 12); } };
    // shapes (solids.js): each body with its joins and cuts made, as it is in plan and section. A cut is seen as what it takes away; picked, it is shown itself, see-through
    const addShapes = (st, y, active, cutHere, lvl) => {
      const Q = solidsOf(st); for (const b of Q.drawn) {
        const { m, caps } = cutHere ? at4(b.mesh) : { m: b.mesh, caps: [] }, on = active && b.ids.some(isSel), all = on && b.ids.every(isSel), mat = b.look === 'glass' ? glassM : b.mat === 'earth' ? earthM : LOOKS[b.mat] ? finishOf(b.mat) : b.as === 'roof' ? roofM : b.look === 'slab' ? floorM : b.look === 'furn' ? furnM : wallM, B = boxOf(b.mesh);
        if (!b.draped) { reached.x0 = Math.min(reached.x0, B.lo[0] / 12); reached.x1 = Math.max(reached.x1, B.hi[0] / 12); reached.z0 = Math.min(reached.z0, B.lo[1] / 12); reached.z1 = Math.max(reached.z1, B.hi[1] / 12); topFt = Math.max(topFt, y + B.hi[2] / 12); } if (!m.t.length) continue;
        const put = (g, mt, whole = false) => { const mesh = new THREE.Mesh(g, mt); mesh.castShadow = mt !== glassM; mesh.receiveShadow = true; mesh.userData.shape = b.id; if (!whole) mesh.userData.shell = true; gWall.add(mesh); };      // drawn face by face, each in its paint: together they are the solid (cutaway.js)
        const ownLook = !b.ground && !LOOKS[b.mat] && !thinM && (!on || all) && b.ids.map((i) => st.shapes?.[i]?.look).find((k) => okLook(k));
        if (ownLook && b.as !== 'roof') { const looks = JSON.stringify(b.ids.map((i) => [i, st.shapes[i]?.look || 0])); for (const q of keepMade(m, `worn${y}|${looks}`, () => dressShape(m, st.shapes, b.id).map((q) => ({ ...q, g: lifted([builtGeometry(q.mesh)], y)[0] })))) { const f = FACES[q.face]; put(q.g, q.color ? paint(q.color, q.rise > 0.3 ? { way: 1, step: q.rise } : f?.way ? { way: f.way, step: q.course || f.course } : null, all) : all ? selM : mat); } }
        else if (ownLook) for (const { look, part, rise, g } of keepMade(m, `slope${y}|${JSON.stringify(ownLook)}`, () => dressSlope(m, ownLook).map((q) => ({ ...q, g: lifted([builtGeometry(q.mesh)], y)[0] })))) put(g, paint(part === 'top' || part === 'meets' ? look.color : look.trim || look.color, part === 'top' && rise > 0.3 ? { way: 1, step: rise } : null, all));
        else if (!on || all) put(keepMade(m, `solid${y}`, () => lifted([builtGeometry(m)], y))[0], on && !b.ground ? selM : mat, true);
        else { const ids = b.ids.filter(isSel), mine = (s) => ids.includes(m.faces?.[s]?.id); for (const [is, mt] of [[mine, selM], [(s) => !mine(s), mat]]) put(keepMade(m, `part${y}|${ids}|${mt === selM}`, () => lifted([builtGeometry(m, is)], y))[0], mt); }
        if (!b.fine && !(b.ground === 'street' && /^(line|asphalt|base)/.test(b.mat))) turned.push({ y, cutHere, m, cls: true, soft: true, fin: cutHere || b.ground ? null : ownLook ? [ownLook.color, ownLook.face, ownLook.course].join() : `${b.mat || ''}` }); if (caps.length) caps4(caps, y); if (b.ground !== 'earth') targets.push({ kind: 'shape', y, lvl, mesh: m, body: b });
      }
      // where separate ones stand in each other. A little at a time: the rest comes in the next picture
      if (Q.land?.earth) for (const l of contoursOf(Q.land.form, Q.land.earth.all).lines) for (let i = 1; i < l.pts.length; i++) (l.heavy ? contourSegs[1] : contourSegs[0]).push(l.pts[i - 1][0] * FT, y + l.z / 12 + 0.07, l.pts[i - 1][1] * FT, l.pts[i][0] * FT, y + l.z / 12 + 0.07, l.pts[i][1] * FT);
      if (!cutHere && Q.drawn.length > 1) { const t0 = performance.now(), w = seams(Q.drawn.filter((b) => !b.draped), () => performance.now() - t0 < 12); for (const [a, b] of w.lines) wallCls.crease.push(a[0] / 12, a[2] / 12 + y, a[1] / 12, b[0] / 12, b[2] / 12 + y, b[1] / 12); if (!w.all) setTimeout(again, 120); }
      // columns and beams (framing.js). While Play is on (st.play) the beams are drawn as they sag
      for (const b of st.play ? sagged(st, st.play) : members(st)) {
        const { m, caps } = cutHere ? at4(b.mesh) : { m: b.mesh, caps: [] }, on = active && isSel(b.id), B = boxOf(b.mesh); if (!m.t.length) continue; topFt = Math.max(topFt, y + B.hi[2] / 12); reached.x0 = Math.min(reached.x0, B.lo[0] / 12); reached.x1 = Math.max(reached.x1, B.hi[0] / 12); reached.z0 = Math.min(reached.z0, B.lo[1] / 12); reached.z1 = Math.max(reached.z1, B.hi[1] / 12);
        const mesh = new THREE.Mesh(keepMade(m, `solid${y}`, () => lifted([builtGeometry(m)], y))[0], st.play?.red?.(b.id) ? overM : on ? selM : okLook(b.el?.look) ? paint(b.el.look.color) : stairM(b.mat)); mesh.castShadow = mesh.receiveShadow = true; mesh.userData.member = b.id; gWall.add(mesh); const inWall = b.el.role === 'lintel' && !b.el.hide && st.walls[(st.doors[b.el.of] || st.wins?.[b.el.of])?.wall]; if (!inWall || inWall.hide || cutHere) { if (!cutHere) { const E = framingOf(st).ends.filter((p) => p.id === b.id); if (E.length) { m.hollow = E.map((p) => p.mesh); m.trim = E.map((p) => p.deep); } } turned.push({ y, cutHere, m, cls: true, soft: true }); } if (caps.length) caps4(caps, y);      // a lintel lies inside its wall: its lines would show through the thin cover
        targets.push({ kind: 'member', id: b.id, y, lvl, mesh: m });
      }
      if (active) for (const c of Q.cuts) if (isSel(c.id) && !st.shapes[c.id].hide) { const mesh = new THREE.Mesh(keepMade(c.mesh, `solid${y}`, () => lifted([builtGeometry(c.mesh)], y))[0], new THREE.MeshBasicMaterial({ color: L.lines.crease, transparent: true, opacity: 0.13, depthWrite: false, side: THREE.DoubleSide })); mesh.userData.shape = c.id; gWall.add(mesh); turned.push({ y, m: c.mesh, cls: true, soft: true }); }
    };
    // the pitched roofs of a level: shingles on the slopes, a painted edge, and a plain underside
    const addRoofs = (LA, y, clearIn, active) => {
      const R = roofOf(LA.geo.roofs, clearIn ?? 96); if (!R?.mesh) return; const parts = keepMade(R.mesh, `roof${y},${JSON.stringify(LA.geo.roofs.map((r) => r.look || 0))}`, () => dressRoof(R.mesh, LA.geo.roofs, clearIn ?? 96).map((q) => ({ ...q, g: lifted([builtGeometry(q.mesh)], y)[0] })));
      for (const q of parts) { const picked = active && isSel(q.roof), c = q.part === 'top' ? q.look.color : q.look.trim || q.look.color, mesh = new THREE.Mesh(q.g, thinM || (picked && q.part === 'top') ? thinM || selM : paint(c, q.part === 'top' && q.rise > 0.3 ? { way: 1, step: q.rise } : null)); mesh.castShadow = mesh.receiveShadow = mesh.userData.shell = true; gWall.add(mesh); }
      turned.push({ y, cutHere: false, m: R.mesh, cls: true }); topFt = Math.max(topFt, y + R.mesh.v.reduce((a, p) => Math.max(a, p[2]), 0) / 12);
    };
    // a slab: the derived outline, extruded, with its outline drawn as silhouette
    const slabSegs = [], cornerSegs = [], apartSegs = [], evenly = [], rims = []; let flat = null;      // apartSegs: the lines of a slab that a wall runs over, seen only while the layers are pulled apart
    const addRims = (E, y0, y1) => { if (E) for (const e of E.list) { if (e.low || e.high) evenly.push([e.a[0] * FT, e.a[1] * FT, e.b[0] * FT, e.b[1] * FT, e.low ? y0 : y1, e.high ? y1 : y0]); if (!e.worn || !okLook(e.look)) continue; const p = [e.a[0] * FT, e.a[1] * FT, e.b[0] * FT, e.b[1] * FT], l = Math.hypot(p[2] - p[0], p[3] - p[1]), s = (e.out > 0 ? 1 : -1) / l; if (l > 0.02) for (const h of [y0, y1]) rims.push({ rim: true, y: null, fin: [e.look.color, e.look.face, e.look.course].join(), h, n: [[(p[3] - p[1]) * s, 0, (p[0] - p[2]) * s]], p, l }); } };
    const addSlab = (rings, y0, y1, st, what, lvl) => {
      if (!rings || !rings.length || y1 <= y0) return; const over_ = thinM && (what === 'roof' || lvl.elev > 0) ? thinM : slabM, z = what === 'slab' ? [(y0 - y1) * 12, 0] : [(y0 - lvl.elev / 12) * 12, (y1 - lvl.elev / 12) * 12], base = lvl.elev / 12, less = st && slabParts(st, rings, ...z, what), E = what === 'roof' ? lvl.seams?.top : lvl.seams?.foot; if (E) wearEdge(rings, y0, y1, E, st, what, lvl.elev / 12); if (E && what === 'slab') wearUnder(rings, y0, E, st, lvl.elev / 12);
      topFt = Math.max(topFt, y1); if (less) { addRims(E, y0, y1); for (const m of less) { if (E) m.seam = { key: E.key, on: (a, b) => Math.abs(a[2] - b[2]) < 1e-3 && [[z[0], 'low'], [z[1], 'high']].some(([h, side]) => Math.abs(a[2] - h) < 1e-3 && along(E.list, side, [a[0] / 6, a[1] / 6], [b[0] / 6, b[1] / 6])) }; const mesh = new THREE.Mesh(keepMade(m, `solid${base}`, () => lifted([edged(builtGeometry(m))], base))[0], over_), bare = E ? keepMade(m, `bare${base}|${E.key}`, () => bareOf(mesh.geometry, E)) : null; if (bare) { const w = new THREE.Mesh(mesh.geometry, over_); w.userData.apart = true; gFloor.add(w); mesh.geometry = bare; mesh.material = backM; mesh.userData.shut = true; } mesh.userData.plate = true; mesh.castShadow = mesh.receiveShadow = true; gFloor.add(mesh); turned.push({ y: base, m, cls: 'slab' }); targets.push({ kind: 'slab', id: what, y: base, lvl, mesh: m }); } return; }
      targets.push({ kind: 'slab', id: what, y: base, lvl, of: rings, key: `pick${z}`, make: () => gathered(slabMesh(rings, ...z).map((m) => [m, null])) });
      for (const { geom, p } of keepMade(rings, `slab${y0},${y1}`, () => prismGeometry({ rings, y0, y1 }).map((geom) => { const eg = new THREE.EdgesGeometry(geom, 20), p = eg.attributes.position.array; eg.dispose(); return { geom: edged(geom), p }; }))) {
        const bare = E ? keepMade(geom, `bare${E.key}`, () => bareOf(geom, E)) : null, m = new THREE.Mesh(bare || geom, bare ? backM : over_); m.userData.plate = true; m.castShadow = true; m.receiveShadow = true; gFloor.add(m);
        if (bare) { m.userData.shut = true; const w = new THREE.Mesh(geom, over_); w.userData.apart = true; gFloor.add(w); }
        // upright lines are its corners; along its edge a line is left out where a wall's face runs on
        for (let k = 0; k < p.length; k += 6) if (!E || Math.abs(p[k + 1] - p[k + 4]) > 1e-4) { const at = [p[k] / FT, p[k + 2] / FT], C = E && E.list.some((e) => e.worn && [e.a, e.b].some((c) => Math.hypot(c[0] - at[0], c[1] - at[1]) < 0.02)) ? cornerSegs : slabSegs; for (let q = 0; q < 6; q++) C.push(p[k + q]); }
      }
      addRims(E, y0, y1);
      if (E) for (const e of E.list) for (const [y, off] of [[y0, e.low], [y1, e.high]]) (off ? apartSegs : slabSegs).push(e.a[0] * FT, y, e.a[1] * FT, e.b[0] * FT, y, e.b[1] * FT);
      topFt = Math.max(topFt, y1);
    };
    // the edge itself, in what the wall wears, where the slab's own is left out. It laps the walls' faces by a third of an inch, so that nothing shines through a joint
    function wearEdge(rings, y0, y1, E, st = null, what = 'slab', elev = 0) {
      for (const { look, g } of keepMade(rings, `edge${y0},${y1}|${E.key}|${st ? shellKey(st, what) : ''}`, () => {
        const by = new Map(); for (const e of E.list) { if (!e.worn) continue; const k = JSON.stringify(e.look || 0); if (!by.has(k)) by.set(k, { look: e.look, pos: [] }); const Y0 = y0 - (e.low ? 0.03 : 0), Y1 = y1 + (e.high ? 0.03 : 0), lap = (z) => (Math.abs(z - y0) < 1e-4 ? Y0 : Math.abs(z - y1) < 1e-4 ? Y1 : z), q = [e.a, e.b].map((p) => [p[0] * FT, p[1] * FT]), [a, b] = e.out > 0 ? q : [q[1], q[0]]; if (st) { /* cut at the true height of the floor, and lapped after: a lap left over outside a shell showed as a white dash */ const V = [[a, y0], [a, y1], [b, y1], [b, y0]].map(([c, z]) => [(c[0] / FT) * 6, (c[1] / FT) * 6, (z - elev) * 12]), whole = { v: V, t: [[0, 1, 2], [0, 2, 3]] }, m = sheetLess(st, whole, what); if (m !== whole) { for (const T of m.t) for (const i of T) by.get(k).pos.push((m.v[i][0] / 6) * FT, lap(elev + m.v[i][2] / 12), (m.v[i][1] / 6) * FT); continue; } } by.get(k).pos.push(a[0], Y0, a[1], a[0], Y1, a[1], b[0], Y1, b[1], a[0], Y0, a[1], b[0], Y1, b[1], b[0], Y0, b[1]); }
        return [...by.values()].map(({ look, pos }) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return { look: okLook(look) || (look && 'frame' in look) ? look : null, g }; });
      })) { const f = look && FACES[look.face], m = new THREE.Mesh(g, look && 'frame' in look ? barM(look.frame) : look ? paint(look.color, f?.way ? { way: f.way, step: look.course || f.course } : null) : wallM); m.receiveShadow = true; m.userData.shut = true; gFloor.add(m); }
    }
    // its underside where it stands out over the storey below, a hair under the slab
    function wearUnder(rings, y0, E, st = null, elev = 0) { const u = keepMade(rings, `under${y0}|${E.key}|${uid(E.foot)}`, () => soffit(rings, E.foot, E.list)); if (u && okLook(u.look)) for (const g of keepMade(u, `flat${y0}|${st ? shellKey(st) : ''}`, () => { const less = st && slabParts(st, u.rings, (y0 - 0.02 - elev) * 12, (y0 - 0.005 - elev) * 12, 'slab'); return (less ? less.flatMap((m) => lifted([builtGeometry(m)], elev)) : prismGeometry({ rings: u.rings, y0: y0 - 0.02, y1: y0 - 0.005 })).map(facingDown); })) { const m = new THREE.Mesh(g, paint(u.look.color)); m.receiveShadow = true; m.userData.shut = true; gFloor.add(m); } }
    // stairs (stairs.js): every tread and landing a solid block 10 in deep under its top, at its real height
    // a stair drawn run by run shows what it is made of, and its railings: a top rail and posts
    const stairMats = {}, stairM = (k) => (stairMats[k] ||= k === 'glass' ? mk(0xcfe3e6, { transparent: true, opacity: 0.32, depthWrite: false }) : mk({ concrete: 0xc9c5bc, wood: 0xb98a57, steel: 0x7d8287, stone: 0xe9e6e0, 'rail-steel': 0x4f5357, 'rail-wood': 0x8f6237 }[k] ?? 0xc9c5bc));
    // closed pieces (plan cells, z inches above the stair's floor) as one mesh, flat-shaded so each face reads
    const meshOf = (pieces, y) => { const pos = []; for (const b of pieces) for (const tri of b.t) for (const i of tri) { const [px, py, pz] = b.v[i]; pos.push(px * FT, y + pz / 12, py * FT); } const geom = new THREE.BufferGeometry(); geom.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geom.computeVertexNormals(); return geom; };
    const addRails = (pl, y) => {
      for (const r of pl.rails || []) {
        const parts = railMesh(r), by = {}; for (const b of parts) (by[b.part] ||= []).push(b);
        for (const [part, list] of Object.entries(by)) {
          const mat = active3dSel(pl.id) ? selM : part === 'glass' ? stairM('glass') : part === 'panel' ? stairM(pl.mat || 'concrete') : stairM('rail-' + (pl.railMat || 'steel'));
          const m = new THREE.Mesh(meshOf(list, y), mat); m.castShadow = part !== 'glass'; m.userData.rail = pl.id; m.userData.part = part; gFloor.add(m);
        }
      }
    };
    const addStairs = (plans, y) => {
      for (const pl of plans || []) { if (pl.rails) addRails(pl, y);
        if (isMade(pl)) { const q = stairMeshes(pl, y, { tint: active3dSel(pl.id) ? L.accent : null }); gFloor.add(...q.meshes); for (const l of q.lines) turned.push({ y: 0, m: l.m, cls: true, soft: true, at: l.matrix }); topFt = Math.max(topFt, y + pl.rise / 12 + 3); continue; }      // made of real parts (stairdraw.js)
        if (pl.esc) { const by = {}; for (const q of escMesh(pl, { ground: y === 0 })) (by[q.part] ||= []).push(q);
          for (const [part, list] of Object.entries(by)) { const geom = meshOf(list, y), m = new THREE.Mesh(geom, active3dSel(pl.id) ? selM : part === 'glass' ? stairM('glass') : part === 'pit' ? floorM : liftM3(part)); m.castShadow = part !== 'glass'; m.receiveShadow = true; m.userData.esc = pl.id; m.userData.part = part; gFloor.add(m); const eg = new THREE.EdgesGeometry(geom, 35), p = eg.attributes.position.array; for (let k = 0; k < p.length; k++) slabSegs.push(p[k]); eg.dispose(); } continue; }
        if (pl.shape === 'runs' && pl.body !== 'blocks') {   // a sculpted body, or treads floating on a beam
          const pieces = stairMesh(pl), geom = meshOf(pieces, y), m = new THREE.Mesh(geom, active3dSel(pl.id) ? selM : stairM(pl.mat)); m.castShadow = true; m.receiveShadow = true; m.userData.stair = pl.id; m.userData.body = pl.body; gFloor.add(m);
          const eg = new THREE.EdgesGeometry(geom, 35), p = eg.attributes.position.array; for (let k = 0; k < p.length; k++) slabSegs.push(p[k]); eg.dispose(); continue;
        }
        for (const st of [...pl.steps, ...pl.landings]) {
        const top = y + st.top / 12, y0 = Math.max(y, top - 10 / 12);
        for (const geom of prismGeometry({ rings: [st.poly], y0, y1: top })) {
          const m = new THREE.Mesh(geom, active3dSel(pl.id) ? selM : pl.shape === 'runs' ? stairM(pl.mat) : floorM); m.castShadow = true; m.receiveShadow = true; gFloor.add(m);
          const eg = new THREE.EdgesGeometry(geom, 20), p = eg.attributes.position.array; for (let k = 0; k < p.length; k++) slabSegs.push(p[k]); eg.dispose();
        }
      } }
    };
    const active3dSel = (id) => isSel(id);
    // a lift: its car standing at the lowest level; the shaft shows as the holes through the slabs and the walls around it
    const liftMats = { car: 0xe3e1db, door: 0xaeb3b6, steel: 0x7d8287, weight: 0x5f6468, machine: 0x4f5357, track: 0x8b9094, truss: 0xd9d7d0, plate: 0xaeb3b6, step: 0x8b9094, handrail: 0x26282a, spring: 0x5f6468 }, liftMt = {}, liftM3 = (k) => (liftMt[k] ||= mk(liftMats[k] ?? 0xc9c5bc));
    // a garage door: what stays where it is, and its leaf as far open as it is looked at (doormove.js). The leaf alone is made again while the door moves. mine: the level being edited, where what it touches is ringed in red
    const hitM = mk(0xd24a3a), hitL = lineMat(0xd24a3a, 'silhouette'); hitL.depthTest = false; hitL.transparent = true; moving3 = [];
    const addGarages = (geo, y, up, mine) => { for (const g of garagesOf(geo)) {
      const matOf = (part) => (part === 'leaf' || part === 'roll') && g.look?.color ? paint(g.look.color, null, active3dSel(g.id)) : active3dSel(g.id) ? selM : part === 'leaf' || part === 'roll' ? wallM : liftM3(part);
      const solid = (list, part, to, mat) => { const m = new THREE.Mesh(meshOf(list, y), mat || matOf(part)); m.castShadow = m.receiveShadow = true; m.userData.garage = g.id; m.userData.part = part; to.add(m); return m.geometry; }, edges = (geom) => { const eg = new THREE.EdgesGeometry(geom, 35), p = eg.attributes.position.array; eg.dispose(); return p; };
      const by = {}; for (const q of garageMesh(g, { top: up, still: true })) (by[q.part] ||= []).push(q); for (const [part, list] of Object.entries(by)) for (const p of edges(solid(list, part, gFloor))) slabSegs.push(p);
      const box = new THREE.Group(); gFloor.add(box); const fill = () => {
        clear(box); const t = g.valid ? Math.min(openOf(g.id), mostOpen(g)) : 0, hits = mine && t > 0 ? touching(s, A, g) : [], list = leafMesh(g, t, { top: up }); if (list.length) { const geom = solid(list, 'leaf', box, hits.length ? hitM : null), few = g.slide ? meshOf(leafMesh(g, t, { top: up, lath: RULES.garageSlide.lath * 4 }), y) : geom, l = fatLines([...edges(few)], LM.silhouette); if (l) box.add(l); if (few !== geom) few.dispose(); }      // of the many laths of a side-sliding door one line in four is inked
        const segs = []; for (const h of hits) for (const r of h.rings || []) for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length], z1 = Math.min(h.z[1], up ?? 1e9, g.head + 24); for (const z of [h.z[0], z1]) segs.push(a[0] * FT, y + z / 12, a[1] * FT, b[0] * FT, y + z / 12, b[1] * FT); segs.push(a[0] * FT, y + h.z[0] / 12, a[1] * FT, a[0] * FT, y + z1 / 12, a[1] * FT); }
        const ring = fatLines(segs, hitL); if (ring) { ring.userData.hit = g.id; ring.renderOrder = 15; box.add(ring); }
      }; fill(); moving3.push({ id: g.id, fill, box });
    } };
    // a lift with a drive: its real parts (liftparts.js); one from an older drawing: its car, as it always was. up: nothing higher than this
    const addLifts = (plans, y, up = null) => { for (const pl of (plans || []).filter((p) => p.drive)) { const by = {}; for (const q of liftMesh(pl, { top: up == null ? null : up - y * 12 })) (by[q.part] ||= []).push(q);
      for (const [part, list] of Object.entries(by)) { const geom = meshOf(list, y), m = new THREE.Mesh(geom, active3dSel(pl.id) ? selM : ['pit', 'head', 'room'].includes(part) ? floorM : liftM3(part)); if (up == null) topFt = Math.max(topFt, y + Math.max(...list.flatMap((q) => q.v.map((p) => p[2]))) / 12); m.castShadow = m.receiveShadow = true; m.userData.lift = pl.id; m.userData.part = part; gFloor.add(m); const eg = new THREE.EdgesGeometry(geom, 35), p = eg.attributes.position.array; for (let k = 0; k < p.length; k++) slabSegs.push(p[k]); eg.dispose(); } }
      for (const pl of (plans || []).filter((p) => !p.drive)) for (const geom of prismGeometry({ rings: [pl.outline], y0: y, y1: y + 7.5 })) {
      const m = new THREE.Mesh(geom, active3dSel(pl.id) ? selM : floorM); m.castShadow = true; m.receiveShadow = true; gFloor.add(m);
      const eg = new THREE.EdgesGeometry(geom, 20), p = eg.attributes.position.array; for (let k = 0; k < p.length; k++) slabSegs.push(p[k]); eg.dispose();
    } };
    if (!ST) { const lvl = { id: null, elev: 0 }; if (!cut) addRoofs(A, 0, null, true); addWalls(A, 0, null, true, cut, s, lvl); addUps(s, 0, true, cut, lvl); addShapes(s, 0, true, cut, lvl); addGarages(A.geo, 0, cut ? CUT * 12 : null, true); addStairs(A.stairs, 0); addLifts((A.stairs || []).filter((p) => p.lift), 0, cut ? 100 : null); }
    else {
      ST.levels.forEach((l, i) => { const A_ = i === ST.cur ? A : l.A, o = ST.levels[i + 1], B = i + 1 === ST.cur ? A : o?.A, shown = (k) => k <= ST.cur || (!cut && (ST.whole || k <= (ST.upto ?? 0))); const L = A_ && B && shown(i + 1) && !(cut && i === ST.cur) ? runsOn({ A: A_ }, o) : []; (l.seams ||= { up: [], down: [] }).up = L; if (o) (o.seams ||= { up: [], down: [] }).down = L;
        // the edges of the floor under this level and of the roof over the last one, where a wall's face runs on over them (skin.js)
        if (F_?.any) return; const under = ST.levels[i - 1], below = under && { geo: (i - 1 === ST.cur ? A : under.A)?.geo, clear: under.clear }, last = i === ST.levels.length - 1 && ST.whole && !cut, worn = (rings, lo, hi) => { if (!rings?.length) return null; lo = lo?.geo ? lo : null; hi = hi?.geo ? hi : null; const key = `${uid(lo?.geo)},${lo?.clear},${uid(hi?.geo)}`; return { key, foot: under?.fp, list: keepMade(rings, `worn${key}`, () => edgesWorn(rings, lo, hi)) }; };
        if (shown(i)) { l.seams.foot = worn(ST.slabs[i], below, A_ && { geo: A_.geo, clear: l.clear }); if (under) under.seams.top = l.seams.foot; } if (last) l.seams.top = worn(ST.roof, A_ && { geo: A_.geo, clear: l.clear }, null); });
      ST.levels.forEach((l, i) => {
        if (i > ST.cur && (cut || !ST.whole && i > (ST.upto ?? 0))) return;
        const y = l.elev / 12, LA = i === ST.cur ? A : l.A;
        const D_ = lowered(ST.slabs[i], LA?.geo), foot = i ? null : footOfHouse(l.st, D_.rings, l.slab); addSlab(D_.rings, foot != null ? foot / 12 : y - l.slab / 12, y, l.st, 'slab', l);      /* foot: a floor higher than the ground stands on a base that goes down to it, one body with the walls on it */ for (const q of D_.lows) addSlab(q.rings, y + q.z1 / 12 - 0.04, y + q.z1 / 12, l.st, 'low', l);      // only its top: the ground is drawn see-through, and what lies in it would show as a lip
        if (LA) addWalls(LA, y, l.clear, i === ST.cur, cut && i === ST.cur, l.st, l); if (LA) addGarages(LA.geo, y, cut && i === ST.cur ? CUT * 12 : null, i === ST.cur);
        addUps(l.st, y, i === ST.cur, cut && i === ST.cur, l); addShapes(l.st, y, i === ST.cur, cut && i === ST.cur, l);
        if (LA && !cut && (i < ST.cur || ST.whole)) addRoofs(LA, y, l.clear, i === ST.cur);      // the level being edited is open on top, unless the whole building is asked for
        addStairs(i === ST.cur ? A.stairs : l.stairs, y); addLifts(l.lifts, y, ST.whole && !cut ? null : ST.levels[cut ? ST.cur : Math.max(ST.cur, ST.upto ?? 0)].elev + (cut ? 100 : ST.levels[Math.max(ST.cur, ST.upto ?? 0)].clear));
      });
      const top = ST.levels[ST.levels.length - 1];
      if (ST.whole && !cut) addSlab(ST.roof, (top.elev + top.height - top.over) / 12, (top.elev + top.height) / 12, top.st, 'roof', top);
      flat = flushJoins(turned, rims); const flatNear = nearTo(flat), own = []; for (let k = 0; k < slabSegs.length; k += 6) for (const q of leftNear(slabSegs.slice(k, k + 6), flatNear)) own.push(...q); const sl = fatLines(own, LM.silhouette); if (sl) gFloor.add(sl); const ap = fatLines(apartSegs, LM.silhouette); if (ap) { ap.userData.apart = true; gFloor.add(ap); } const co = fatLines(cornerSegs, LM.crease || LM.silhouette); if (co) gFloor.add(co); together(); if (F_?.any) falling();
    }
    // what comes down (fall.js): the floors in pieces, and what stood on them, each point moved by the seconds that have gone by. fall.move(t) puts them where they are then
    function falling() {
      const P = F_.plan, moves = [], solidM = toned(L.surfLit, L.surfShade), roofS = toned(labMixHex(L.surfLit, L.lines.crease, 0.06), labMixHex(L.surfShade, L.lines.crease, 0.16), {}, 0.42), swap = new Map([[wallM, solidM], [roofM, roofS], [sashM, solidM], [faceM, solidM], [leafM, solidM]]), inkM = new THREE.LineBasicMaterial({ color: L.lines.crease }), redM = [];
      const red = (n) => (redM[n] ||= mk(0xe3b3a6)), cell = (x, z) => [x / FT, z / FT];
      const take = (mesh, group, f) => { const g = mesh.geometry.clone(), eg = new THREE.EdgesGeometry(mesh.geometry, 30), line = new THREE.LineSegments(eg, inkM); mesh.geometry = g; line.frustumCulled = mesh.frustumCulled = false; group.add(mesh, line); for (const q of [g, eg]) { const at = q.attributes.position; moves.push({ at, was: Float32Array.from(at.array), f }); } return mesh; };
      for (const l of F_.levels) {
        const i = l.i, y = l.elev / 12;
        for (const p of P.pieces(i)) { const top = (l.elev + l.height) / 12, R_ = F_.levels[i].hang; for (const geom of prismGeometry({ rings: p.rings, y0: top - l.over / 12, y1: top })) { const m = new THREE.Mesh(geom, red(F_.faultOf(i, p.n))); m.castShadow = m.receiveShadow = true; m.userData.fallen = `${i}:${p.n}`; const memo = new Map(); take(m, gFloor, (v, t) => { const k = `${v[0]},${v[2]}`; let q = memo.get(k); if (!q) { const c = cell(v[0], v[2]); memo.set(k, (q = { hang: R_(c), tip: p.tip(c), mid: p.mid, low: p.low })); } v[1] -= P.over(i, p.at, t, q) / 12; }); } }
        if (!l.st) continue; const n = [gWall.children.length, gFurn.children.length], len = Object.fromEntries(Object.entries(wallCls).map(([k, v]) => [k, v.length])), was = [furnSegs.length, turned.length, targets.length];
        if (l.A) addWalls(l.A, y, l.clear, false, false, l.st, l); addShapes(l.st, y, false, false, l); for (const k in len) wallCls[k].length = len[k]; furnSegs.length = was[0]; turned.length = was[1]; targets.length = was[2];
        for (const [group, k] of [[gWall, n[0]], [gFurn, n[1]]]) for (const m of group.children.slice(k)) {
          group.remove(m); if (!m.isMesh) continue; if (swap.has(m.material)) m.material = swap.get(m.material); const id = m.userData.member || m.userData.shape, own = l.own(id), B = new THREE.Box3().setFromBufferAttribute(m.geometry.attributes.position), c = cell((B.min.x + B.max.x) / 2, (B.min.z + B.max.z) / 2); if (own && m.userData.member) m.material = red(F_.faultOf(i, id));
          if (own === 'column') { const foot = B.min.y, cx = (B.min.x + B.max.x) / 2, a = 1.45; take(m, group, (v, t) => { const u = P.turned(i, t) * a, X = v[0] - cx, Y = v[1] - foot; v[0] = cx + X * Math.cos(u) + Y * Math.sin(u); v[1] = foot + Y * Math.cos(u) - X * Math.sin(u) * 0.2 - P.on(i, c, t) / 12; }); }
          else if (own) take(m, group, (v, t) => { v[1] -= P.alone(i, c, (B.min.y - y) * 12, t) / 12; }); else if (group === gFurn || id) take(m, group, (v, t) => { v[1] -= P.on(i, c, t) / 12; }); else take(m, group, (v, t) => { v[1] -= P.on(i, cell(v[0], v[2]), t) / 12; });
        }
      }
      let at_ = null; const v = [0, 0, 0]; fall = { end: P.end, lit: undefined, move(t) { t = Math.min(t, P.end); if (t === at_) return false; at_ = t; for (const q of moves) { const a = q.at.array, w = q.was; for (let k = 0; k < w.length; k += 3) { v[0] = w[k]; v[1] = w[k + 1]; v[2] = w[k + 2]; q.f(v, t); a[k] = v[0]; a[k + 1] = v[1]; a[k + 2] = v[2]; } q.at.needsUpdate = true; } return true; }, light(n) { if (fall.lit === n) return; fall.lit = n; redM.forEach((m, k) => m.color.setHex(k === n ? 0xd0503a : 0xe3b3a6)); turn++; } }; fall.move(F_.now(true)); fall.light(F_.lit());
    }
    // the unit's footprint, for the exploded guides and the ground
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (const rm of A.rooms) { x0 = Math.min(x0, (rm.minI + ox) * FT); x1 = Math.max(x1, (rm.maxI + 1 + ox) * FT); z0 = Math.min(z0, (rm.minJ + oy) * FT); z1 = Math.max(z1, (rm.maxJ + 1 + oy) * FT); }
    { const W = [...(A.geo?.walls.values() || [])].flatMap((g) => [[g.w.x1, g.w.y1], [g.w.x2, g.w.y2]]), x = W.map((p) => p[0] * FT), z = W.map((p) => p[1] * FT); core = W.length ? { x0: Math.min(...x), x1: Math.max(...x), z0: Math.min(...z), z1: Math.max(...z) } : null; }      // the walls alone, for a phone (frameUp)
    if (reached.x1 > reached.x0) bounds = { x0: Math.min(x0, reached.x0), x1: Math.max(x1, reached.x1), z0: Math.min(z0, reached.z0), z1: Math.max(z1, reached.z1) }; else if (x1 > x0) bounds = { x0, x1, z0, z1 };
    // base slab (plinth) under the unit: gives the floor layer weight, and the exploded stack its bottom plate
    if (!ST && x1 > x0) {
      const sw = x1 - x0, sd = z1 - z0, slab = new THREE.Mesh(edged(new THREE.BoxGeometry(sw, 0.6, sd)), slabM); slab.position.set(x0 + sw / 2, -0.32, z0 + sd / 2); slab.castShadow = true; slab.receiveShadow = true; gFloor.add(slab);
      const sl = fatLines(boxSegs(x0, z0, sw, sd, -0.62, -0.02), LM.silhouette); if (sl) gFloor.add(sl);
    }
    for (const c of Object.keys(wallCls)) { const wl = fatLines(wallCls[c], LM[c]); if (wl) gWall.add(wl); }
    const joints = lapsOf([...evenly, ...(flat || flushJoins(turned, rims))]); const lm = {}, way = (cls, turn) => (lm[cls + turn] ||= lineMat(L.lines[cls], cls, turn)); for (const { y, cutHere, m, cls, soft, at } of turned) for (const [g, k] of lineGeoms(m, y, at ? null : joints)) {
      const c = cls === 'opening' && k !== 'curve' ? 'opening' : cls === 'slab' && k !== 'curve' ? 'silhouette' : { top: cutHere ? 'section' : 'silhouette', foot: 'silhouette', other: 'crease', curve: 'crease' }[k], wl = new THREE.Mesh(g, way(soft && c === 'section' && !m.cut4 ? 'silhouette' : c, k === 'curve' ? 'curve' : 'edge')); wl.frustumCulled = false; if (at) { wl.matrixAutoUpdate = false; wl.matrix.copy(at); } (at ? gFloor : gWall).add(wl); }
    const fl = fatLines(furnSegs, LM.furniture); if (fl) gFurn.add(fl);
    const doorL = fatLines(doorSegs, LM.furniture); if (doorL) gWall.add(doorL); contourSegs.forEach((q, i) => { const m = fatLines(q, i ? LM.crease : LM.furniture); if (m) gWall.add(m); });
    // how far what is drawn reaches: the plan's grid where there are rooms, walls or furniture, and every shape; nothing built yet: the whole lot is what there is to look at
    const has = A.rooms.length || A.geo.walls.size || A.furn.length, lot = !has && !(reached.x1 > reached.x0) && G?.lot?.P, bare = !has && !lot && !(reached.x1 > reached.x0), E = bare ? { x0: -20, x1: 20, z0: -20, z1: 20 } : lot ? { x0: Math.min(...lot.map((q) => q[0])) * FT, x1: Math.max(...lot.map((q) => q[0])) * FT, z0: Math.min(...lot.map((q) => q[1])) * FT, z1: Math.max(...lot.map((q) => q[1])) * FT } : has || !(reached.x1 > reached.x0) ? { x0: Math.min(ox * FT, reached.x0), x1: Math.max((ox + W) * FT, reached.x1), z0: Math.min(oy * FT, reached.z0), z1: Math.max((oy + H) * FT, reached.z1) } : { x0: reached.x0 - 4, x1: reached.x1 + 4, z0: reached.z0 - 4, z1: reached.z1 + 4 };
    extent = { ...E, top: topFt, lot: !!lot, bare }; if (!framed) frameUp(); else deep(); gTool.position.y = toolY = meY;
    controls.minZoom = G ? 0.03 : 0.4;
    if (sameSite) lineMats.push(...site.m); else { const n = lineMats.length; if (G) addSite(G, mk, toned, L, earth && { rim: earth.rim, at: land_.form.at, zg: land_.form.zg }); site = { G, L, earth, form: land_?.form, m: lineMats.slice(n) }; }
    if (G) {
      // orthographic: moving the camera back along its line changes nothing on screen, but keeps the whole site in front of it
      const need = G.radius * FT * 2.5, v = camera.position.clone().sub(controls.target), d = v.length();
      if (d < need) camera.position.copy(controls.target).add(v.multiplyScalar(need / d));
    }
    nightFall(N_, s, A, ST, cut); setWidths(); buildGuides();
  }
  // The lights on, or the day again. Materials that are kept from one drawing to the next are dressed for the one and undressed for the other
  let night = null; const NIGHT_INK = new THREE.Vector3(0.012, 0.014, 0.022);
  function nightFall(N_, s, A, ST, cut) {
    for (const g of [gFloor, gFurn, gWall, gSite]) g.traverse((m) => { for (const q of [m.material].flat()) if (q) N_ ? dressNight(q) : undress(q); });
    for (const m of lineMats) { const c = m.uniforms.uColor; if (N_) { m.userData.day ||= c.value; c.value = NIGHT_INK; } else if (m.userData.day) { c.value = m.userData.day; delete m.userData.day; } }
    if (!N_) return; const L = ST ? ST.levels.map((l, i) => ({ A: i === ST.cur ? A : l.A, s: i === ST.cur ? s : l.st, y: l.elev / 12, dim: (f) => N_(f, l.id) })).filter((l, i) => l.A && (cut ? i <= ST.cur : ST.whole || i <= Math.max(ST.cur, ST.upto ?? 0))) : [{ A, s, y: 0, dim: (f) => N_(f, null) }]; const q = setNight(L); renderer.setClearColor(q.sky); gFurn.add(halosOf(q.halos));
  }

  // The building whole in the picture. again: from where one looks now, else from the front corner
  function frameUp(again = false) {
    if (!extent) return; const { x0, x1, z0, z1, top, lot } = innerWidth <= 620 && core && extent.x0 <= core.x0 + 1 && extent.x1 >= core.x1 - 1 ? { ...extent, ...core } : extent, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    // a building whose top would stand out of the picture is looked at with its whole height in the part of the picture above the tray: on paper a height is 0.816 of itself, the floor's diagonal 0.577
    const wide = Math.hypot(x1 - x0, z1 - z0) / 2, tall = extent.low || !lot && top * 0.816 + wide * 0.577 > Math.max(wide * 1.05, top * 0.75), half = top * 0.408 + wide * 0.577; reach = tall ? half * 1.35 : Math.max(wide * 1.05, top * 0.75);
    const eye = tall ? top / 2 - half * (innerWidth <= 620 ? 0.85 : 0.5) : 0, v = again ? camera.position.clone().sub(controls.target).normalize() : new THREE.Vector3(-1, 1, 1).normalize(); eyeY = eye; controls.target.set(cx, eye, cz); fitFrustum(aspect);
    camera.position.copy(controls.target).add(v.multiplyScalar(reach * 3)); camera.zoom = 1; camera.updateProjectionMatrix(); framed = true; deep();      // true isometric
    ground.scale.set(reach * 9, reach * 9, 1); ground.position.x = cx; ground.position.z = cz;
  }
  // a building that has grown stays whole: in front of the eye, and within what casts a shadow. Going back along the line of sight changes nothing on screen
  function deep() {
    const t = controls.target, { x0, x1, z0, z1, top } = extent, far = Math.hypot(Math.max(Math.abs(x0 - t.x), Math.abs(x1 - t.x)), Math.max(Math.abs(top - t.y), Math.abs(t.y)), Math.max(Math.abs(z0 - t.z), Math.abs(z1 - t.z)));
    const v = camera.position.clone().sub(t), d = v.length(); if (d < far * 1.3) camera.position.copy(t).add(v.multiplyScalar((far * 1.3) / d));
    const sc = key.shadow.camera, r = Math.max(reach * 1.8, far * 1.1); if (Math.abs(sc.right - r) > 0.01) { sc.left = -r; sc.right = r; sc.top = r; sc.bottom = -r; sc.near = 1; sc.far = r * 7; sc.updateProjectionMatrix(); shadeR = r; ground.scale.set(r * 5, r * 5, 1); }
  }
  let shadeR = 0, toolY = 0;

  // loose triangles as one geometry with flat normals
  const soup = (pos) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return g; };
  // The site in 3D: ground, streets and walks as flat ribbons (estimated widths), the lot line, and the neighbours extruded to
  // their heights. Assumed heights are see-through; buildings standing on the lot are ghosts (existing, to be replaced).
  // Tones come from the active style, so the context stays subordinate to the building.
  function addSite(G, mk, toned, L, cut = null) {      // cut: where the land is not flat it is a block of its own (groundbody.js), and the flat ground has a hole there
    const M_FT = 1 / 0.3048, tone = (t) => labMix(L.paper, L.deep, t), group = gSite;
    // flat ground keeps the colour of the paper: under these lights a lit one goes white
    const plain = (c) => new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
    const groundM = plain(tone(0)), roadM = plain(tone(0.06)), walkM = plain(tone(0.03)), bM = toned(tone(0.03), tone(0.24)),
      bGuessM = toned(tone(0.03), tone(0.24), { transparent: true, opacity: 0.5, depthWrite: false }), exM = mk(0xffffff, { transparent: true, opacity: 0.22, depthWrite: false });
    // where the land is not flat, all of it goes on as the lot does: the ground about it, the streets, and how high the neighbours stand. up: how much higher it is at a place of the plan than the flat ground, feet
    const up = cut ? (p) => (cut.at(p) - cut.zg) / 12 : () => 0, over = (rings, y, step = 12) => { const m = drape(rings, up, () => -1e3, step, 0), pos = []; for (const T of m?.t || []) if (T.s === 1) for (const k of [T[0], T[2], T[1]]) pos.push(m.v[k][0] / 12, m.v[k][2] + y, m.v[k][1] / 12); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); return g; };
    const round = cut && Array.from({ length: 72 }, (_, i) => [G.centre[0] + Math.cos((i / 36) * Math.PI) * G.radius * 1.02, G.centre[1] + Math.sin((i / 36) * Math.PI) * G.radius * 1.02]), whole = cut && over(difference([round], cut.rim), -0.06), disc = new THREE.Mesh(whole || new THREE.CircleGeometry(G.radius * FT * 1.02, 72), groundM);
    if (!cut) { disc.rotation.x = -Math.PI / 2; disc.position.set(G.centre[0] * FT, -0.06, G.centre[1] * FT); } group.add(disc); if (cut) { const sh = new THREE.Mesh(whole, ground.material); sh.receiveShadow = true; sh.position.y = 0.04; sh.renderOrder = -1; group.add(sh); }
    const first = (o) => { o.renderOrder = -2; return o; };      // the flat ground comes before the shadows on it
    const close = (P) => (cut ? P.flatMap((a, i) => { const b = P[i + 1]; if (!b) return [a]; const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 8)); return Array.from({ length: n }, (_, k) => [a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]); }) : P);
    const ribbon = (P0, w, y, m) => {
      const pos = [], P = close(P0);
      for (let i = 0; i < P.length - 1; i++) {
        const [ax, ay] = P[i], [bx, by] = P[i + 1], Ln = Math.hypot(bx - ax, by - ay) || 1, nx = (-(by - ay) / Ln) * w / 2, ny = ((bx - ax) / Ln) * w / 2;
        const q = [[ax + nx, ay + ny], [ax - nx, ay - ny], [bx - nx, by - ny], [bx + nx, by + ny]].map(([x, z]) => [x * FT, y + up([x, z]), z * FT]);
        pos.push(...q[0], ...q[1], ...q[2], ...q[0], ...q[2], ...q[3]);
      }
      if (!pos.length) return;
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals();
      group.add(first(new THREE.Mesh(g, m)));
    };
    const flat = (P, y, m) => {
      if (cut) return void group.add(first(new THREE.Mesh(over([P], y), m)));
      const sh = new THREE.Shape(P.map(([x, z]) => new THREE.Vector2(x * FT, -z * FT)));
      const g = new THREE.ShapeGeometry(sh); g.rotateX(-Math.PI / 2); g.translate(0, y, 0); group.add(first(new THREE.Mesh(g, m)));
    };
    first(disc);
    for (const f of G.surfaces) flat(f.P, f.kind === 'sidewalk' ? -0.03 : -0.04, f.kind === 'sidewalk' ? walkM : roadM);
    for (const r of G.roads) if (r.ribbon !== false) ribbon(r.P, r.w, -0.04, roadM);
    for (const r of G.walks) if (r.ribbon !== false) ribbon(r.P, r.w, -0.03, walkM);
    const lines = (rings, shut, color, y) => {
      const pos = [];
      for (const Q of rings) { const P = close(shut ? [...Q, Q[0]] : Q); for (let i = 0; i < P.length - 1; i++) { const a = P[i], b = P[i + 1]; pos.push(a[0] * FT, y + up(a), a[1] * FT, b[0] * FT, y + up(b), b[1] * FT); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      group.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color })));
    };
    lines(G.parcels.map((p) => p.P), true, tone(0.16), -0.01);
    lines(G.edges.map((e) => e.P), false, tone(0.28), -0.02);
    lines(G.buildings.filter((b) => b.way).map((b) => b.P), true, tone(0.3), 0.01);      // in the design's own place: an outline on the ground, no volume
    if (G.lot) lines([G.lot.P], true, L.deep, 0.02); if (G.build?.rings) lines(G.build.rings, true, tone(0.45), 0.02); if (G.others?.length) lines(G.others.map((o) => o.P), true, tone(0.3), 0.015);
    // the neighbours in a few meshes (known height, assumed height, on the lot, in front of the building), however many there are
    const flatOf = (geom) => { const g = geom.index ? geom.toNonIndexed() : geom, p = Array.from(g.attributes.position.array); if (g !== geom) g.dispose(); return p; }, list = [];
    for (const b of G.buildings) {
      if (b.way) continue; const q = { P: b.P.map(([x, y]) => [x * FT, y * FT]), h: b.height_m * M_FT, on: b.onLot, m: b.onLot ? exM : b.height.basis === 'assumed' ? bGuessM : bM, solid: [], edge: [] };
      const at0 = cut ? up([b.P.reduce((a, p) => a + p[0], 0) / b.P.length, b.P.reduce((a, p) => a + p[1], 0) / b.P.length]) : 0, dip = cut ? Math.min(at0, ...b.P.map(up)) : 0; for (const geom of prismGeometry({ rings: [b.P], y0: dip, y1: at0 + q.h })) { const eg = new THREE.EdgesGeometry(geom, 25); q.solid.push(...flatOf(geom)); q.edge.push(...flatOf(eg)); eg.dispose(); geom.dispose(); }
      list.push(q);
    }
    near = { list, group: new THREE.Group(), line: (t) => new THREE.LineBasicMaterial({ color: tone(t) }), key: '' }; group.add(near.group);
  }

  // A neighbour that stands between the eye and the building would hide it, so it is drawn as an outline there. Which ones do changes as the view turns. In a parallel
  // view the line of sight climbs by tan(tilt) a foot, so one of height h only hides what is less than h / tan(tilt) behind it, and what is level with it from side to side.
  function sortNear() {
    if (!near?.list.length) return; camera.getWorldDirection(eyeV); const flat = Math.hypot(eyeV.x, eyeV.z), up = -eyeV.y, step = Math.PI / 60, az = Math.round(Math.atan2(-eyeV.z, -eyeV.x) / step) * step, B = bounds, key = `${az.toFixed(3)}|${Math.round(Math.atan2(up, flat) / step)}|${B.x0},${B.x1},${B.z0},${B.z1}`; if (key === near.key) return; near.key = key;
    const e = [Math.cos(az), Math.sin(az)], far = (h) => (up < 0.02 ? Infinity : (h * flat) / up), span = (P) => { const a = P.map(([x, z]) => x * e[0] + z * e[1]), s = P.map(([x, z]) => x * e[1] - z * e[0]); return [Math.min(...a), Math.max(...a), Math.min(...s), Math.max(...s)]; };
    const D = span([[B.x0, B.z0], [B.x1, B.z0], [B.x1, B.z1], [B.x0, B.z1]]), hides = (q) => { const S = span(q.P); return !q.on && S[1] > D[0] + 1 && S[0] - D[1] < far(q.h) && S[3] > D[2] + 1 && S[2] < D[3] - 1; };
    for (const c of [...near.group.children]) { c.geometry.dispose(); near.group.remove(c); }
    const solid = new Map(), edge = new Map(), into = (M, k, L) => { if (!M.has(k)) M.set(k, []); const a = M.get(k); for (const x of L) a.push(x); };
    near.hidden = 0; for (const q of near.list) { const f = hides(q); if (f) near.hidden++; else into(solid, q.m, q.solid); into(edge, f || q.on ? 0.2 : 0.34, q.edge); }
    for (const [m, pos] of solid) near.group.add(new THREE.Mesh(soup(pos), m));
    for (const [t, pos] of edge) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); near.group.add(new THREE.LineSegments(g, near.line(t))); }
  }
  const proj = new THREE.Vector3();
  // what is only drawn while the floors, the furniture and the walls are together, or only while they are apart
  function together() { const open = ex > 0.01; for (const m of gFloor.children) if (m.userData.shut) m.visible = !open; else if (m.userData.apart) m.visible = open; }
  function layout() {
    sortNear();
    together(); gFloor.position.y = 0; gFurn.position.y = ex * GAP; gWall.position.y = ex * 2 * GAP;
    const t = controls.target, ny = eyeY + ex * GAP;  // keep the stack centred and the view angle unchanged while it opens
    if (Math.abs(t.y - ny) > 1e-4) { const dy = ny - t.y; t.y += dy; camera.position.y += dy; }
    const ty = [0, ex * GAP + 1, ex * 2 * GAP + 4];
    labels.forEach((l, i) => {
      proj.set(bounds.x1 + 5, ty[i], (bounds.z0 + bounds.z1) / 2).project(lens());
      l.style.opacity = String(Math.max(0, Math.min(1, (ex - 0.25) * 1.6)));
      l.style.left = ((proj.x * 0.5 + 0.5) * el.clientWidth + 8) + 'px'; l.style.top = ((-proj.y * 0.5 + 0.5) * el.clientHeight - 6) + 'px';
    });
  }
  // adaptive quality: while the camera moves or the model is edited, drop to a light pass (no engraving, lower pixel ratio);
  // a moment after it stops, the full presentation quality returns. Geometry and analysis are never reduced.
  const applyQuality = () => {
    const full = !moving; hatchU.value = full ? L0.F.hatch : 0; spU.value = 4.2 * (shot?.size ? shot.size[0] / 1440 : full ? PR : 1);
    const want = full && !shot?.size ? PR : 1; if (renderer.getPixelRatio() !== want) { renderer.setPixelRatio(want); resize(); }
  };
  // (where a frame takes long, the moment is counted from when the last one was there: else it is over before the hand's next step is seen, and every step pays for the full picture)
  const calm = () => { const ms = shade.slow ? 220 - shade.since() : 0; if (ms > 0) { calmT = setTimeout(calm, ms); return; } moving = false; applyQuality(); };
  const bump = () => { moving = true; applyQuality(); clearTimeout(calmT); calmT = setTimeout(calm, 220); };
  controls.addEventListener('change', () => { if (!api.noAdapt) bump(); });
  // whoever shows something over the view hears of a frame that differs from the one before it
  let seen = '', turn = 0; const rest = resting(scene, renderer.domElement), shade = shadeKept(renderer, scene, key);      // rest.js: a frame is drawn only when it differs from the last
  const told = () => { const k = `${turn}|${ex}|${moving}|${camera.zoom}|${lens().fov}|${lens().matrixWorld.elements.map((n) => n.toFixed(3))}|${el.clientWidth}x${el.clientHeight}`; if (k !== seen) { seen = k; api.onframe(renderer.domElement); } };
  // ---- filming: one steady turn round something, always framed ----
  // While a shot runs the camera is the shot's alone: the target stays out of it (layout keeps that at floor height, so a
  // shot aimed through it would slide off anything that stands higher), and so do the pointer and the damping.
  const filmed = (what) => {      // what to frame, as points in feet: stairs by id, a box [x0, y0, z0, x1, y1, z1], or 'all': everything drawn, without the land round it
    if (what === 'all') { const b = new THREE.Box3(), P = []; scene.updateMatrixWorld(true); for (const g of [gFloor, gFurn, gWall]) g.traverse((m) => { if (!m.isMesh || m.geometry.isInstancedBufferGeometry) return; b.setFromObject(m); if (b.isEmpty()) return; for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) P.push([x, y, z]); }); return P; }
    if (what?.box) { const [a, b, c, d, e, f] = what.box, P = []; for (const x of [a, d]) for (const y of [b, e]) for (const z of [c, f]) P.push([x, y, z]); return P.flat().every(Number.isFinite) ? P : []; }
    const ids = new Set([what].flat()), P = [], v = new THREE.Vector3(); scene.updateMatrixWorld(true);
    gFloor.traverse((m) => { if (!m.isMesh || !(ids.has(m.userData.stair) || ids.has(m.userData.rail))) return; const q = m.geometry.attributes.position; for (let i = 0; i < q.count; i++) { v.fromBufferAttribute(q, i).applyMatrix4(m.matrixWorld); P.push([v.x, v.y, v.z]); } });
    return P;
  };
  function aimShot(u) {
    const { C, el, from, turn, fill, ext, d } = shot, az = from + turn * u, sa = Math.sin(az), ca = Math.cos(az), se = Math.sin(el), ce = Math.cos(el), [x0, x1, y0, y1] = ext, mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
    camera.position.set(C[0] + ca * mx - se * sa * my + ce * sa * d, C[1] + ce * my + se * d, C[2] - sa * mx - se * ca * my + ce * ca * d);
    camera.up.set(0, 1, 0); camera.lookAt(camera.position.x - ce * sa, camera.position.y - se, camera.position.z - ce * ca);
    camera.zoom = fill * Math.min((camera.right - camera.left) / Math.max(x1 - x0, 0.1), (camera.top - camera.bottom) / Math.max(y1 - y0, 0.1)); camera.updateProjectionMatrix(); camera.updateMatrixWorld(true);
  }
  const endShot = () => { if (!shot) return; const { was, done, size } = shot; shot = null; if (size) { applyQuality(); resize(); } camera.position.copy(was.p); camera.quaternion.copy(was.q); camera.zoom = was.z; if (was.v) camera.view = was.v; camera.updateProjectionMatrix(); controls.enabled = was.on; api.noAdapt = was.n; done?.(false); };

  function loop() {
    shade.then(); if (!running) return;
    // a lightly underdamped spring: the stack opens with a small settle, so it feels physical
    exV += (exTarget - ex) * 0.16; exV *= 0.78; ex += exV;
    if (Math.abs(exTarget - ex) < 0.0005 && Math.abs(exV) < 0.0005) { ex = exTarget; exV = 0; }
    if (loop.lastEx !== ex) { loop.lastEx = ex; fitFrustum(aspect); buildGuides(); }
    const kd = key.userData.dir || [0.6, 0.6, -0.5], t = controls.target;
    const kr = Math.max(reach * 5, shadeR * 2.8), ka = shade.about(t, moving, shadeR); key.position.set(ka.x + kd[0] * kr, ka.y + kd[1] * kr, ka.z + kd[2] * kr); key.target.position.copy(ka);
    const was = loop.at ?? performance.now(), dt = Math.min(250, (loop.at = performance.now()) - was);
    if (aim != null) {      // settling onto the corner, as fast on a slow machine as on a quick one
      let d = aim - controls.getAzimuthalAngle(); d = Math.atan2(Math.sin(d), Math.cos(d));
      const q = Math.abs(d) < 0.002 ? d : d * (1 - 0.78 ** Math.max(1, dt / 16.7)), v = camera.position.clone().sub(t), c = Math.cos(q), sn = Math.sin(q);
      camera.position.set(t.x + v.x * c + v.z * sn, camera.position.y, t.z - v.x * sn + v.z * c); aimN = Math.abs(d) < 1e-5 ? aimN + 1 : 0; if (aimN > 12 && performance.now() > aimTo) aim = null; if (Math.abs(d) > 1e-5) bump();      // let go once the drag has stopped coasting
    }
    if (fall) { const F = last[5].fall; fall.light(F.lit()); if (fall.move(F.now())) { turn++; F.moved?.(); } }
    if (arrow) arrow.fit(); if (ups) ups.fit(); layout();
    if (shot) { if (shot.ms) shot.u = Math.min(1, (performance.now() - shot.t0) / shot.ms); aimShot(shot.ms ? shot.u * shot.u * (3 - 2 * shot.u) : shot.u); if (shot.ms && shot.u === 1) { const { done } = shot; shot.ms = 0; shot.done = null; done(true); } }
    else if (inside.on) { if (inside.frame()) bump(); } else controls.update(); const c = lens(), D = renderer.domElement; if (rest.due(c, `${turn}|${ex}|${moving}|${D.width}x${D.height}|${el.clientWidth}x${el.clientHeight}`)) { shade.look(moving);
    sec.draw(c); showHeights(); letGo(); if (api.onframe) told(); } requestAnimationFrame(loop);
  }
  // ---------- for a tool that draws and pulls in this view ----------
  // Everything here is in inches, in the space of the level being edited: x right, y down the plan, z up from its floor. clientX and clientY are the pointer's.
  const at3 = ([x, y, z]) => new THREE.Vector3(x / 12, z / 12, y / 12), S3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], D3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], on3 = (o, d, t) => [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t];
  const wallsUp = () => gWall.position.y;      // how far the walls and shapes are lifted off their floor, when the layers are drawn apart
  function rayAt(x, y) {      // the line of sight under the pointer: { o, d }, d one inch long
    const r = renderer.domElement.getBoundingClientRect(), a = ((x - r.left) / r.width) * 2 - 1, b = 1 - ((y - r.top) / r.height) * 2; const cam = lens(); cam.updateMatrixWorld(); const p = new THREE.Vector3(a, b, -1).unproject(cam), q = new THREE.Vector3(a, b, inside.on ? 0.5 : 1).unproject(cam).sub(p).normalize();
    return { o: [p.x * 12, p.z * 12, (p.y - toolY) * 12], d: [q.x, q.z, q.y] };
  }
  const meshOfT = (t) => t.mesh || (t.mesh = keepMade(t.of, t.key + (t.own ? `|${t.own.cuts.map((c) => c.mesh.t.length)}` : ''), t.make));
  // What the pointer is on: { kind: 'shape' | 'wall' | 'slab' | 'ground', id, body, copy, cut, level, mine, point, normal, face } or null.
  //   id: the shape whose surface it is (in a hole: the cut that made it, and cut is true); the wall; 'slab' or 'roof'. body: the solid it is joined into
  //   level, mine: which level it stands on, and whether that is the one being edited
  //   face: { frame: { o, u, v }, n, outline: [[a, b]...], holes, area, curved, of }, worked out when asked for; frame is ready to be a new shape's plane, n points out of the solid. null on the cut face of "Cut at 4 ft"
  // 'ground' is the plane of the level's own floor, where nothing drawn is under the pointer: what one sees comes first, even the edge of a slab below that plane. Furniture, stairs and the site are looked through
  function pick(x, y) {
    const { o, d } = rayAt(x, y); let best = null;
    for (const T of targets) { const dz = (T.y - toolY) * 12 + (T.kind === 'slab' ? 0 : wallsUp() * 12), hit = hitMesh(meshOfT(T), [o[0], o[1], o[2] - dz], d, best ? best.t : Infinity); if (hit) best = { ...hit, T, dz }; }
    const flat = d[2] < -1e-6 ? -o[2] / d[2] : Infinity; if (flat > 0 && flat < Infinity && !best) { const p = on3(o, d, flat); p[2] = 0; return { kind: 'ground', id: null, level: last?.[5]?.levels[last[5].cur]?.id ?? null, mine: true, point: p, normal: [0, 0, 1], face: { frame: { o: [0, 0, 0], u: [1, 0, 0], v: [0, 1, 0] }, n: [0, 0, 1], outline: [], holes: [], area: Infinity, curved: false, of: null } }; }
    if (!best) return null; const { T, dz, tri } = best, m = T.mesh, t = m.t[tri], [a, b, c] = t.map((i) => m.v[i]), e = S3(b, a), f = S3(c, a), n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], l = Math.hypot(...n) || 1, point = on3(o, d, best.t), of = m.faces?.[t.s] || null, lift = T.kind === 'slab' ? 0 : wallsUp() * 12, real = dz - lift; point[2] -= lift;
    const out = { kind: T.kind, id: T.id ?? null, level: T.lvl.id, mine: T.y === toolY, point, normal: n.map((q) => q / l) };
    if (of?.cut) Object.assign(out, { kind: 'shape', id: of.id, copy: of.i ?? 0, cut: true }, T.body ? { body: T.body.id } : {}); else if (T.kind === 'shape') Object.assign(out, { id: of?.id ?? T.body.id, body: T.body.id, copy: of?.i ?? 0 });
    else if (T.kind === 'wall') { let near = Infinity; out.id = of?.wall ?? null; if (!out.id) for (const g of T.geo.walls.values()) { const w = closest(g.P, [point[0] / 6, point[1] / 6]).d - g.t / 2; if (w < near - 1e-6) { near = w; out.id = g.id; } } }
    let face; Object.defineProperty(out, 'face', { enumerable: true, get() {
      if (face !== undefined) return face; const F = m.cut4 && Math.abs(n[2]) / l > 0.999 && Math.abs(a[2] - CUT * 12) < 1e-3 ? null : faceOf(m, tri); if (!F) return (face = null); let { o: q, u, v } = F.at, move = [0, 0];
      if (real) { const p = [q[0], q[1], q[2] + real], k = D3(p, F.n); q = F.n.map((w) => w * k); const s = S3(p, q); move = [D3(s, u), D3(s, v)]; } const set = (L) => (real ? L.map(([p, r]) => [p + move[0], r + move[1]]) : L);
      return (face = { frame: { o: q, u, v }, n: F.n, outline: set(F.outline), holes: F.holes.map(set), area: F.area, curved: F.curved, of: F.of });
    } }); return out;
  }
  const toClient = (p) => { const v = at3(p); v.y += toolY; const cam = lens(); if (cam !== camera && v.clone().applyMatrix4(cam.matrixWorldInverse).z > -0.15) return [-1e5, -1e5]; v.project(cam); const r = renderer.domElement.getBoundingClientRect(); return [r.left + ((v.x + 1) / 2) * r.width, r.top + ((1 - v.y) / 2) * r.height]; };
  // what a tool shows: one thing in each place, gone when set to null. It lies over the building and stays when the building is drawn again
  const shown = { ghost: null, face: null, draft: null, arrow: null }; let arrow = null, ups = null;
  function put(k, make) { const was = shown[k]; if (was) { gTool.remove(was); was.traverse((q) => { if (!q.userData.kept) q.geometry?.dispose(); if (q.material) { const i = toolMats.indexOf(q.material); if (i >= 0) toolMats.splice(i, 1); q.material.dispose(); } }); } shown[k] = make ? make() : null; if (shown[k]) { gTool.add(shown[k]); setWidths(); } turn++; }
  const toolLine = (segs, cls = 'silhouette', over = false, dir = '') => { const m = lineMat(L0.deep, cls, dir); lineMats.splice(lineMats.indexOf(m), 1); toolMats.push(m); if (over) { m.depthTest = false; m.transparent = true; } if (!segs) return m; const q = fatLines(segs, m); if (q) q.renderOrder = 20; return q; };
  // small arrows with a pale rim, as long as they were asked for (px) however near one looks
  function risers(U) {
    const g = new THREE.Group(), one = (r, h, y, top, look, order) => { const q = new THREE.Mesh(new THREE.CylinderGeometry(top, r, h, 14), ink({ color: look, depthTest: false, opacity: 1 })); q.position.y = y; q.renderOrder = order; q.frustumCulled = false; return q; }, wide = () => (inside.on ? 0 : (camera.right - camera.left) / camera.zoom / (el.clientWidth || 1)), w0 = wide() || 1;
    for (const q of U) { const a = at3(q.from), d = at3(q.at).sub(a), L = d.length() / w0, k = L / q.px, H = Math.min(13, q.px * 0.6) * k, R = (q.hot ? 8 : 6.5) * Math.min(1, q.px / 20 + 0.2), A = new THREE.Group(); A.add(one(R + 2.2, H + 4 * k, L - H / 2 + 0.4 * k, 0.4, L0.paper, 21), one(2.6, L - H, (L - H) / 2, 2.6, L0.paper, 21), one(1.3, L - H, (L - H) / 2, 1.3, L0.deep, 24), one(R, H, L - H / 2, 0, L0.deep, 24)); A.position.copy(a); A.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); g.add(A); }
    g.fit = () => { const s = wide() || w0; for (const A of g.children) A.scale.setScalar(s); }; g.fit(); return g;
  }
  const ink = (o) => new THREE.MeshBasicMaterial({ color: L0.deep, transparent: true, side: THREE.DoubleSide, depthWrite: false, ...o });
  const tool = {
    pick, ray: rayAt, toClient,
    // whether something drawn stands between the eye and a place (inches): a mark on the far side of a house is not shown through it
    covered: (p) => { const c = toClient(p), h = pick(...c); if (!h || h.kind === 'ground') return false; const { d } = rayAt(...c); return (p[0] - h.point[0]) * d[0] + (p[1] - h.point[1]) * d[1] + (p[2] - h.point[2]) * d[2] > 6; },
    // where the pointer is on a plane { o, u, v }: [a, b], or null when one looks along it
    onPlane(x, y, at) { const { o, d } = rayAt(x, y), u = at.u || [1, 0, 0], v = at.v || [0, 1, 0], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], k = D3(d, n), q = at.o || [0, 0, 0]; if (Math.abs(k) < 1e-3) return null; const p = S3(on3(o, d, D3(S3(q, o), n) / k), q); return [D3(p, u), D3(p, v)]; },
    // how far along a line (from o, the way dir) the pointer is, in inches: what a pull measures. null when one looks along that line
    along(x, y, from, dir) { const { o, d } = rayAt(x, y), l = Math.hypot(...dir), e = dir.map((q) => q / l), w = S3(from, o), b = D3(d, e), k = 1 - b * b; return k < 1e-4 ? null : (b * D3(w, d) - D3(w, e)) / k; },
    // a solid that is not there yet: a mesh of solids.js. cut: shown as something taken away
    ghost(m, { cut = false } = {}) { put('ghost', m?.t?.length && (() => { const g = new THREE.Group(), q = new THREE.Mesh(builtGeometry(m), cut ? ink({ opacity: 0.12 }) : new THREE.MeshLambertMaterial({ color: L0.surfLit, transparent: true, opacity: 0.72, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 })); q.renderOrder = 10; g.add(q); for (const [k, G] of Object.entries(linesOf(m))) { if (!G.p.length) continue; const l = fatLines(G.p, toolLine(null, k === 'curve' ? 'crease' : 'silhouette', false, k === 'curve' ? 'curve' : 'edge')); for (const n of ['nA', 'nB']) l.geometry.setAttribute(n, new THREE.InstancedBufferAttribute(G[n], 3)); g.add(l); } return g; })); },
    // a face as pick gives it, lit up
    markFace(F) { put('face', F?.outline?.length && (() => { const { o, u, v } = F.frame, P = ([a, b]) => at3([0, 1, 2].map((k) => o[k] + a * u[k] + b * v[k] + F.n[k] * 0.12)), g = new THREE.Group(), sh = new THREE.Shape(F.outline.map((p) => new THREE.Vector2(...p))); for (const h of F.holes || []) sh.holes.push(new THREE.Path(h.map((p) => new THREE.Vector2(...p))));
      const geo = new THREE.ShapeGeometry(sh), pos = geo.attributes.position; for (let i = 0; i < pos.count; i++) { const p = P([pos.getX(i), pos.getY(i)]); pos.setXYZ(i, p.x, p.y, p.z); } geo.computeBoundingSphere(); const q = new THREE.Mesh(geo, ink({ opacity: 0.16, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); q.renderOrder = 11; g.add(q);
      const segs = []; for (const r of [F.outline, ...(F.holes || [])]) r.forEach((p, i) => { const a = P(p), b = P(r[(i + 1) % r.length]); segs.push(a.x, a.y, a.z, b.x, b.y, b.z); }); g.add(toolLine(segs, 'silhouette')); return g; })); },
    // an outline or a path while it is drawn: points in space, dots on them. closed: joined up at the end; open: the points that carry a dot (all of them unless told)
    // more: other outlines beside it; small: lesser points, like the middles of its sides
    draft(P, { closed = false, dots = P, small = [], more = [], ups: U = [] } = {}) { ups = null; put('draft', P?.length && (() => { const g = new THREE.Group(), segs = []; for (const [L, shut] of [[P, closed], ...more.map((q) => [q.L, q.closed])]) { const Q = L.map(at3); Q.forEach((a, i) => { const b = Q[i + 1] || (shut && Q.length > 2 ? Q[0] : null); if (b) segs.push(a.x, a.y, a.z, b.x, b.y, b.z); }); } dots = [...(dots || []), ...more.flatMap((q) => q.dots || [])]; const l = toolLine(segs, 'section', true); if (l) g.add(l);
      for (const [size, color, L] of [[9, L0.deep, dots], [6, L0.paper, dots], [5, L0.deep, small]]) { if (!L.length) continue; const p = new THREE.Points(new THREE.BufferGeometry().setFromPoints(L.map(at3)), new THREE.PointsMaterial({ color, size: size * PR, sizeAttenuation: false, depthTest: false, transparent: true })); p.renderOrder = size > 8 ? 21 : 22; p.frustumCulled = false; g.add(p); } if (U.length) g.add((ups = risers(U))); return g; })); },
    // ups: an arrow over a corner that raises it, { from, at, px long, hot }
    // the arrow one takes hold of to pull: at a point, the way dir. It keeps its size on the screen
    arrow(at, dir) { arrow = null; put('arrow', at && (() => { const g = new THREE.Group(), v = at3(dir).normalize(), M = () => ink({ depthTest: false }), a = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.7, 10), M()), b = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.32, 20), M()); a.position.y = 0.35; b.position.y = 0.84; a.renderOrder = b.renderOrder = 23; g.add(a, b); g.position.copy(at3(at)); g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v); g.fit = () => g.scale.setScalar(inside.on ? (116 * Math.tan(lens().fov * Math.PI / 360) * lens().position.distanceTo(g.getWorldPosition(new THREE.Vector3()))) / (el.clientHeight || 1) : (58 * (camera.right - camera.left)) / camera.zoom / (el.clientWidth || 1)); g.fit(); g.at = at; g.dir = dir; arrow = g; return g; })); },
    // is the pointer on that arrow?
    onArrow(x, y, near = 12) { if (!arrow) return false; const a = toClient(arrow.at), l = Math.hypot(...arrow.dir) || 1, b = toClient(on3(arrow.at, arrow.dir, (arrow.scale.x * 12) / l)), w = [b[0] - a[0], b[1] - a[1]], q = w[0] ** 2 + w[1] ** 2, t = q ? Math.max(0, Math.min(1, ((x - a[0]) * w[0] + (y - a[1]) * w[1]) / q)) : 0; return Math.hypot(x - a[0] - w[0] * t, y - a[1] - w[1] * t) < near; },
    // false while something is dragged, so that the view keeps still. Say it before the view hears of the pointer going down (a listener that captures), or in the middle of a turn
    orbit(on) { controls.enabled = !!on && !inside.on; inside.hold(!on); if (!on) aim = null; },
    clear() { for (const k of Object.keys(shown)) put(k, null); arrow = ups = null; controls.enabled = !inside.on; inside.hold(false); },
  };
  // ---------- standing inside ----------
  const inside = createInside({
    canvas: renderer.domElement, groups: () => [gFloor, gFurn, gWall], ground: () => toolY, busy: () => !controls || !!api.busy?.(), moved: (say) => { bump(); api.inside?.(true, say ?? ''); }, out: () => api.letOut?.(), extent: () => extent,
    // the stairs of this level, the picked one first, then the longest
    stairs: () => { const sel = last?.[3], L = (last?.[1]?.stairs || []).filter((p) => !p.lift && p.path?.length > 1); return L.sort((a, b) => (sel?.has?.(b.id) ? 1 : 0) - (sel?.has?.(a.id) ? 1 : 0) || b.n - a.n).map((p) => { const [a, b] = p.path, l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, X = p.path.map((q) => q[0]), Z = p.path.map((q) => q[1]), mid = (Q) => (Math.min(...Q) + Math.max(...Q)) / 2; return { foot: new THREE.Vector3(a[0] * FT, toolY, a[1] * FT), way: new THREE.Vector3((b[0] - a[0]) / l, 0, (b[1] - a[1]) / l), mid: new THREE.Vector3(mid(X) * FT, toolY + p.rise / 24, mid(Z) * FT) }; }); },
  });
  let sq = null; const LOOK = { up: [0, 1], right: [-1, 0], down: [0, -1], left: [1, 0] };      // towards the eye, in plan
  const lens = () => (inside.on && !kept ? inside.cam : camera);
  const api = {
    ...tool,
    get scene() { return scene; }, get shade() { return shade; },
    // is all of the building in the picture?
    whole() { if (!extent || inside.on) return true; camera.updateMatrixWorld(); const { x0, x1, z0, z1, top } = extent; return [x0, x1].every((x) => [z0, z1].every((z) => [0, top].every((y) => { const v = new THREE.Vector3(x, y, z).project(camera); return Math.abs(v.x) < 1 && Math.abs(v.y) < 1; }))); },
    // more: points (inches) that have to be in the picture as well
    frame: (more) => { if (kept) return; if (inside.on) { inside.again(); return; } aim = null; const was = extent; if (extent && Array.isArray(more) && more.length) { const x = more.map((p) => p[0] / 12), z = more.map((p) => p[1] / 12), y = more.map((p) => p[2] / 12 + toolY), on = !extent.bare && !extent.lot; extent = { x0: Math.min(...x, ...(on ? [extent.x0] : [])), x1: Math.max(...x, ...(on ? [extent.x1] : [])), z0: Math.min(...z, ...(on ? [extent.z0] : [])), z1: Math.max(...z, ...(on ? [extent.z1] : [])), top: Math.max(...y, on ? extent.top : 0, 1), lot: false, low: true }; } frameUp(true); extent = was; bump(); },
    // garage doors: move them all to where they are looked at now; and which one is under the pointer, when nothing drawn stands before it
    doors() { for (const d of moving3) d.fill(); setWidths(); turn++; },
    doorAt(x, y) { const r = rayAt(x, y), c = new THREE.Raycaster(new THREE.Vector3(r.o[0] / 12, r.o[2] / 12 + toolY, r.o[1] / 12), new THREE.Vector3(r.d[0], r.d[2], r.d[1])), h = c.intersectObjects(gFloor.children, true).find((q) => q.object.userData.garage), p = h && pick(x, y); return h && (!p || p.kind === 'ground' || (p.point[0] - r.o[0]) * r.d[0] + (p.point[1] - r.o[1]) * r.d[1] + (p.point[2] - r.o[2]) * r.d[2] > h.distance * 12 - 2) ? h.object.userData.garage : null; },
    show(s, A, cut, sel, G, ST) { turn++; if (shade.slow) bump(); resize(); update(s, A, cut, sel, G, ST); if (!running) { running = true; loop(); } },
    // the house with its lights on: how bright each one is (f, level id) => 0..1. null: by day. It is seen at the next show
    night(f) { night = f || null; },
    hide() { endShot(); if (sq) this.square(null); running = false; },
    resize,
    // look at one wall from its side n while its elevation is open, filling the view; null: back to where the camera was
    face(P, n, room, high = 0) {
      endShot();
      if (sq) this.square(null); if (P) this.stand(false); if (!P) { if (kept) { controls.target.copy(kept.t); camera.position.copy(kept.p); camera.zoom = kept.z; camera.clearViewOffset(); camera.updateProjectionMatrix(); kept = null; lockIso(iso); } return; }
      if (!framed) return; kept ||= { t: controls.target.clone(), p: camera.position.clone(), z: camera.zoom }; lockIso(false); aim = null;
      const a = P[0], b = P[P.length - 1], len = Math.hypot(b[0] - a[0], b[1] - a[1]) * FT || 1, t = new THREE.Vector3((a[0] + b[0]) / 2 * FT, Math.max(5, high / 2 - 2), (a[1] + b[1]) / 2 * FT), d = camera.position.distanceTo(controls.target);
      const along = [(b[0] - a[0]) * FT / len, (b[1] - a[1]) * FT / len], v = new THREE.Vector3(n[0] + along[0] * 0.32, 0.42, n[1] + along[1] * 0.32).normalize();
      controls.target.copy(t); camera.position.copy(t).add(v.multiplyScalar(d)); const w = el.clientWidth, h = el.clientHeight, [x0, y0, x1, y1] = room || [0, 0, w, h];      // the part of the view no panel covers
      camera.zoom = Math.min(8, (camera.right - camera.left) * ((x1 - x0) / w) * 0.82 / len, (camera.top - camera.bottom) * ((y1 - y0) / h) / (len * 0.2 + Math.max(18, high * 1.1 + 4))); camera.setViewOffset(w, h, (w - x0 - x1) / 2, (h - y0 - y1) / 2, w, h); camera.updateProjectionMatrix();
    },
    // everything that is drawn seen square on from one side, nothing cut away: where a corner is pulled straight up. look as in section; null: back to where the camera was. It only slides and zooms until then
    square(look) {
      endShot(); if (inside.on) this.stand(false); if (sec.at) this.section(null); const unlock = () => { controls.enableRotate = true; sq = null; };
      if (!look || !extent || !framed) { if (sq && kept) { controls.target.copy(kept.t); camera.position.copy(kept.p); camera.zoom = kept.z; camera.updateProjectionMatrix(); eyeY = sq.eyeY; kept = null; lockIso(iso); } unlock(); controls.update(); camera.updateMatrixWorld(); bump(); return null; }      // where things are seen is asked for at once, before the next picture
      const { x0, x1, z0, z1, top } = extent, n = LOOK[look] || LOOK.up, wide = n[0] ? z1 - z0 : x1 - x0; if (!sq) { kept ||= { t: controls.target.clone(), p: camera.position.clone(), z: camera.zoom }; } sq = { look, eyeY: sq?.eyeY ?? eyeY }; lockIso(false); aim = null; controls.enableDamping = false; controls.enableRotate = false;
      const d = camera.position.distanceTo(controls.target); eyeY = top / 2 - top * 0.15; controls.target.set((x0 + x1) / 2, eyeY, (z0 + z1) / 2); camera.position.set(controls.target.x + n[0] * d, eyeY, controls.target.z + n[1] * d);
      camera.zoom = Math.min(8, ((camera.right - camera.left) * 0.6) / Math.max(wide, 1), ((camera.top - camera.bottom) * 0.4) / Math.max(top, 1)); camera.updateProjectionMatrix(); controls.update(); camera.updateMatrixWorld(); setWidths(); bump(); return look;
    },
    squared: () => sq?.look || null,
    // the building cut through from top to bottom, seen square on. o: { look: 'up' | 'right' | 'down' | 'left' as on the plan, at: where, in feet of the plan }; null: as it was. Moving the cut leaves the eye where it is
    section(o) {
      if (o && sq) this.square(null); const was = sec.at; endShot(); if (inside.on) this.stand(false); if (!o || !extent) { sec.set(null); if (was && kept) { eyeY = was.eyeY; controls.target.copy(kept.t); camera.position.copy(kept.p); camera.zoom = kept.z; camera.updateProjectionMatrix(); kept = null; lockIso(iso); } bump(); return null; }
      exTarget = ex = exV = 0; const { x0, x1, z0, z1, top } = extent, n = LOOK[o.look] || LOOK.up, side = !!n[0], a = side ? x0 : z0, b = side ? x1 : z1, at = Math.max(a, Math.min(b, o.at ?? (a + b) / 2));
      sec.set({ n, at, look: o.look, low: a, high: b, eyeY: was?.eyeY ?? eyeY, ink: L0.poche, soft: labMix(L0.poche, L0.surfLit, 0.78), paper: L0.paper, ground: o.ground || 0, base: o.base || null, span: Math.max(x1 - x0, z1 - z0) * 3, mid: [(x0 + x1) / 2, (z0 + z1) / 2] });
      if (was?.look !== o.look) { kept ||= { t: controls.target.clone(), p: camera.position.clone(), z: camera.zoom }; lockIso(false); aim = null; controls.enableDamping = false; const d = camera.position.distanceTo(controls.target), wide = side ? z1 - z0 : x1 - x0; eyeY = top / 2 - top * 0.15;
        // all of it stands between the bar at the top and the tray at the bottom: the building, the ground under it and the widths under that. clear: how much those two take, in pixels
        const hh = el.clientHeight, tall_ = camera.top - camera.bottom, up = o.clear?.top || 0, low = (o.clear?.bot || 0) + 78, deep = EARTH - (o.ground || 0); camera.zoom = Math.min(8, ((camera.right - camera.left) * 0.74) / wide, (tall_ * 0.52) / top, o.clear ? (tall_ * Math.max(0.2, (hh - up - low - 30) / hh)) / (top + deep) : 8); eyeY = o.clear ? Math.min(eyeY, ((hh / 2 - low) * tall_) / camera.zoom / hh - deep) : eyeY;
        controls.target.set((x0 + x1) / 2, eyeY, (z0 + z1) / 2); camera.position.set(controls.target.x + n[0] * d, eyeY, controls.target.z + n[1] * d); camera.updateProjectionMatrix(); controls.update(); }
      setWidths(); bump(); return { ...sec.at };
    },
    // the heights on a section: shown or not, and as they were measured
    tall(on) { if (on != null) { tall = !!on; bump(); } return tall; }, model: (title) => glbOf(THREE, [['floor', gFloor], ['furniture', gFurn], ['wall', gWall]], title), heights: (always) => heights(always),
    // the section for a sheet of paper: from u0 to u1 along the cut and from y0 to y1 up (feet), k inches to the foot, on white. Made in tiles, since a sheet has more points than a browser draws at once
    sectionPicture({ u0, u1, y0, y1, dpi, k }) {
      const o = sec.at; if (!o) return null; const W = Math.round(Math.abs(u1 - u0) * k * dpi), Hh = Math.round((y1 - y0) * k * dpi), c = document.createElement('canvas'); c.width = W; c.height = Hh; const g = c.getContext('2d', { willReadFrequently: true }), side = !!o.n[0], D = reach * 4 + 200, mu = (u0 + u1) / 2, my = (y0 + y1) / 2, a = Math.abs(u1 - u0) / 2, b = (y1 - y0) / 2;
      const cam = new THREE.OrthographicCamera(-a, a, b, -b, 0.1, 8000), old = renderer.getPixelRatio(), size = [el.clientWidth, el.clientHeight], paper = o.paper, bg = new THREE.Color(), al = renderer.getClearAlpha(), T = 2048; renderer.getClearColor(bg); cam.position.set(side ? o.at + o.n[0] * D : mu, my, side ? mu : o.at + o.n[1] * D); cam.lookAt(side ? o.at : mu, my, side ? mu : o.at);
      gTool.visible = false; api.noAdapt = true; try { o.paper = 0xffffff; renderer.setClearColor(0xffffff); renderer.setPixelRatio(1);
        for (let y = 0; y < Hh; y += T) for (let x = 0; x < W; x += T) { const w = Math.min(T, W - x), h = Math.min(T, Hh - y); renderer.setSize(w, h, false); cam.setViewOffset(W, Hh, x, y, w, h); cam.updateMatrixWorld(); for (const m of lineMats) { m.uniforms.uRes.value.set(w, h); m.uniforms.uWidth.value = Math.max(1, m.userData.w * L0.lw * (dpi / 130)); } sec.draw(cam); g.drawImage(renderer.domElement, x, y); }
      } finally { o.paper = paper; renderer.setClearColor(bg, al); renderer.setPixelRatio(old); renderer.setSize(...size, false); gTool.visible = true; api.noAdapt = !!shot; applyQuality(); setWidths(); turn++; bump(); }
      return c;
    },
    sectioned: () => (sec.at ? { ...sec.at } : null),
    // where the camera looks from now, in film()'s own degrees
    from() { const p = camera.position, t = controls.target, x = p.x - t.x, y = p.y - t.y, z = p.z - t.z; return { from: Math.atan2(x, z) * 180 / Math.PI, tilt: Math.max(10, Math.min(80, Math.atan2(y, Math.hypot(x, z)) * 180 / Math.PI)) }; },
    // film(what, { from, turn, tilt, fill, size }): degrees, how much of the picture it fills, and the picture's own size in pixels if not the window's. It is framed for the whole turn at once,
    // so it neither leaves the picture nor grows and shrinks. play(seconds) eases in and out; at(0..1) draws one exact picture,
    // for a recording made frame by frame; end() puts the camera back. null when there is nothing there to film
    film(what, { from = -30, turn = 70, tilt = 40, fill = 0.8, size = null } = {}) {
      if (inside.on) this.stand(false); if (!running || !framed || ![from, turn, tilt, fill].every(Number.isFinite) || !(tilt > 0 && tilt < 90) || !(fill > 0 && fill <= 1)) return null;
      const P = filmed(what); if (!P.length) return null; endShot();
      const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const q of P) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], q[i]); hi[i] = Math.max(hi[i], q[i]); }
      const C = lo.map((v, i) => (v + hi[i]) / 2), rad = Math.PI / 180, el = tilt * rad, ext = [1e9, -1e9, 1e9, -1e9], n = Math.max(1, Math.ceil(Math.abs(turn)));
      for (let k = 0; k <= n; k++) { const az = (from + turn * k / n) * rad, sa = Math.sin(az), ca = Math.cos(az), se = Math.sin(el), ce = Math.cos(el);
        for (const q of P) { const x = q[0] - C[0], y = q[1] - C[1], z = q[2] - C[2], X = x * ca - z * sa, Y = y * ce - (x * sa + z * ca) * se; ext[0] = Math.min(ext[0], X); ext[1] = Math.max(ext[1], X); ext[2] = Math.min(ext[2], Y); ext[3] = Math.max(ext[3], Y); } }
      const mine = shot = { C, el, from: from * rad, turn: turn * rad, fill, size, ext, u: 0, ms: 0, d: Math.max(reach * 3, camera.position.distanceTo(controls.target)), was: { p: camera.position.clone(), q: camera.quaternion.clone(), z: camera.zoom, v: camera.view && { ...camera.view }, on: controls.enabled, n: api.noAdapt } };
      controls.enabled = false; camera.clearViewOffset(); clearTimeout(calmT); moving = false; applyQuality(); if (size) resize(); api.noAdapt = true; aim = null; aimShot(0); renderer.render(scene, camera);
      return {
        at(u) { if (shot !== mine) return false; mine.done?.(false); mine.done = null; mine.ms = 0; mine.u = Math.max(0, Math.min(1, u)); aimShot(mine.u); renderer.render(scene, camera); return true; },
        play(seconds = 6) { if (shot !== mine) return Promise.resolve(false); mine.done?.(false); return new Promise((done) => { mine.done = done; mine.u = 0; mine.t0 = performance.now(); mine.ms = Math.max(1, seconds * 1000); }); },
        end() { if (shot === mine) endShot(); },
      };
    },
    canvas: renderer.domElement,
    // the same from inside the room: stand before it and look straight at it, seen as one would see it
    before(P, n, room, high = 0) {
      const a = P[0], b = P[P.length - 1], w = el.clientWidth || 1, h = el.clientHeight || 1, [x0, y0, x1, y1] = room; if (kept) this.face(null); this.stand(true); if (!inside.on) return;
      inside.before([(a[0] + b[0]) / 2 * FT, (a[1] + b[1]) / 2 * FT], n, Math.hypot(b[0] - a[0], b[1] - a[1]) * FT, Math.max(4, high), [0.5 - (x0 + x1) / 2 / w, 0.5 - (y0 + y1) / 2 / h]); bump();
    },
    style: () => S,
    look: () => L0,
    setStyle(next) { turn++; S = next; L0 = buildLook(S); saveStyle(S); if (last) update(...last); return L0; },
    bump,
    setExploded(on) { if (on) this.stand(false); exTarget = on ? 1 : 0; },
    // while Simulate runs: how many inches the pieces of a floor have gone down (its lowest point), for whoever asks
    fallen: () => (fall ? { end: fall.end, low: Object.fromEntries([...new Set(gFloor.children.map((m) => m.userData.fallen).filter(Boolean))].map((k) => [k, Math.min(...gFloor.children.filter((m) => m.userData.fallen === k).map((m) => { const a = m.geometry.attributes.position.array; let q = Infinity; for (let i = 1; i < a.length; i += 3) q = Math.min(q, a[i]); return q; })) * 12])) } : null),
    exploded: () => exTarget === 1,
    // stand in the building, seen in perspective (inside.js), or come out again. api.inside hears of every change: whether one is in, and what stands in the way
    stand(on, at = null) {      // at: a place of the plan, feet
      if (!!on === inside.on || (on && !extent)) return; if (on) { aim = null; exTarget = ex = exV = 0; layout(); controls.enabled = false; inside.enter(at); } else { inside.leave(); controls.enabled = true; } setWidths(); bump(); api.inside?.(inside.on, ''); },
    standing: () => inside.on, eyes: () => ({ wide: inside.wide, tall: inside.tall, ...inside.where() }), outside: () => inside.outside(), setLens: (v) => inside.lens(v), setEyes: (v) => inside.eyes(v),
    iso: () => iso,
    eye: () => ({ az: (controls.getAzimuthalAngle() * 180) / Math.PI, tilt: 90 - (controls.getPolarAngle() * 180) / Math.PI }),      // which way the eye looks from, and how far down
    setIso(on) { iso = !!on; if (kept) return; lockIso(iso); if (iso) { const v = camera.position.clone().sub(controls.target), d = v.length(), a = controls.getAzimuthalAngle(); camera.position.set(controls.target.x + d * Math.sin(ISO) * Math.sin(a), controls.target.y + d * Math.cos(ISO), controls.target.z + d * Math.sin(ISO) * Math.cos(a)); controls.enableDamping = false; aim = corner(a); aimTo = performance.now() + 300; } bump(); },
    // a presentable PNG at 3x, with a small title line; the viewport is restored afterwards
    near: () => near && { outlined: near.hidden, of: near.list.length },
    exportPNG: (title) => api.picture(title).toDataURL('image/png'),
    picture(title = 'Stroom · test shell') {
      gTool.visible = false;
      const w = el.clientWidth, h = el.clientHeight, old = renderer.getPixelRatio(), wasMoving = moving; moving = false; api.noAdapt = true;
      renderer.setPixelRatio(3); renderer.setSize(w, h, false); hatchU.value = L0.F.hatch; spU.value = 4.2 * 3; setWidths();
      // the picture goes to the building: what is empty round it is left out, where all of the building is in view
      let near = null; if (extent && bounds && !extent.lot && !extent.bare && this.whole()) { camera.updateMatrixWorld(); const { x0, x1, z0, z1 } = bounds, { top } = extent, P = [x0, x1].flatMap((X) => [z0, z1].flatMap((Z) => [0, top].map((Y) => { const v = new THREE.Vector3(X, Y, Z).project(camera); return [((v.x + 1) / 2) * w, ((1 - v.y) / 2) * h]; }))), a = [0, 1].map((k) => Math.min(...P.map((p) => p[k]))), b = [0, 1].map((k) => Math.max(...P.map((p) => p[k]))), k = Math.max((b[0] - a[0]) / w, (b[1] - a[1]) / h) * 1.5; if (k > 0.05 && k < 0.95) { near = [w * k, h * k]; camera.setViewOffset(w, h, (a[0] + b[0]) / 2 - near[0] / 2, (a[1] + b[1]) / 2 - near[1] / 2, near[0], near[1]); camera.updateProjectionMatrix(); } }
      layout(); inside.frame(); shade.look(); sec.draw(lens()); const cw = renderer.domElement.width, ch = renderer.domElement.height, tags = document.createElement('canvas'); tags.width = cw; tags.height = ch; if (sec.at) drawHeights(tags.getContext('2d'), cw, ch, near ? Math.max(2, (cw / 1500) * 1.1) : 3); if (near) { camera.clearViewOffset(); camera.updateProjectionMatrix(); }
      const c = document.createElement('canvas'); c.width = renderer.domElement.width; c.height = renderer.domElement.height; const x = c.getContext('2d');
      x.drawImage(renderer.domElement, 0, 0); x.drawImage(tags, 0, 0);
      x.fillStyle = hexStr(L0.deep); x.font = `500 ${Math.round(c.height * 0.022)}px "Helvetica Neue", Arial, sans-serif`; x.fillText(title.toUpperCase(), c.width * 0.03, c.height * 0.965);
      renderer.setPixelRatio(old); renderer.setSize(w, h, false); gTool.visible = true; moving = wasMoving; api.noAdapt = !!shot; applyQuality(); setWidths();
      return c;
    },
  };
  return rest.heard(api, ['whole', 'style', 'look', 'exploded', 'standing', 'eyes', 'iso', 'eye', 'pick', 'ray', 'toClient', 'onPlane', 'along']);
}
