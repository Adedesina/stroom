// csg.js: joining and cutting closed solids (2026-12-21), by Manifold 4.0.0 (vendor/manifold, Apache-2.0). Everything else in the app is our own geometry;
// this is asked only where one solid has to be cut by, joined to or trimmed against another one. Meshes are those of loft.js: { v: [[x, y, z]...], t: [[i, j, k]...] }.
// Nothing comes back unchecked: a result that is not closed is { say }. If the library could not be loaded, READY is false and callers say what they can't do.
import Module from '../vendor/manifold/manifold.js';
import { closed, volume, named, plate, areaOf } from './loft.js';

let M = null;
try { M = await Promise.race([Module({ locateFile: () => new URL('../vendor/manifold/manifold.wasm', import.meta.url).href }), new Promise((_, no) => setTimeout(() => no(new Error('timed out')), 15000))]); M.setup(); } catch (e) { M = null; console.warn('Joining and cutting solids is not available:', e?.message || e); }
export const READY = !!M;
export { M };      // for flat.js: the same library, flat

// solids of the library, made from meshes of ours, for as long as fn runs. fn(solids, lib) gives one back, which is read out as a mesh: closed, or { say }
function run(meshes, fn) {
  if (!M) return { say: 'joining and cutting solids could not be loaded' };
  const bin = [], keep = (x) => { bin.push(x); return x; };
  try {
    // every surface of every mesh gets a number of its own, so that afterwards each triangle still says where it came from
    let n = 1; const from = [null], S = meshes.map((m0, k) => { const m = named(m0), at = new Map(), id = m.t.map((t) => { if (!at.has(t.s)) { at.set(t.s, n++); from.push([k, t.s]); } return at.get(t.s); }), g = new M.Mesh64({ numProp: 3, vertProperties: Float64Array.from(m.v.flat()), triVerts: Uint32Array.from(m.t.flat()), faceID: Uint32Array.from(id) }); return keep(new M.Manifold(g)); });
    const r = out(keep(fn(S, keep))); if (!r.say) r.from = from; return r;      // from[s]: [which mesh, the number that surface had there]
  } catch (e) { return { say: 'a solid could not be joined or cut' }; }
  finally { for (const x of new Set(bin)) x.delete(); }
}
function out(s) {
  if (s.isEmpty()) return { v: [], t: [] };
  const g = s.getMesh64(), n = g.numProp, to = new Map(), v = [], t = []; const F = g.mergeFromVert || [], T = g.mergeToVert || [], join = new Map(Array.from(F, (a, i) => [a, T[i]]));
  const at = (i) => { while (join.has(i)) i = join.get(i); if (!to.has(i)) to.set(i, v.push([...g.vertProperties.subarray(i * n, i * n + 3)]) - 1); return to.get(i); };
  for (let i = 0; i < g.triVerts.length; i += 3) { const q = [at(g.triVerts[i]), at(g.triVerts[i + 1]), at(g.triVerts[i + 2])]; q.s = g.faceID[i / 3]; t.push(q); }
  const m = { v, t }; return closed(m) && volume(m) > 0 ? m : { say: 'a solid that was joined or cut is not closed' };
}
// a less all of the others
export const minus = (a, list) => (list.length ? run([a, ...list], (S, keep) => { const c = S.length > 2 ? keep(M.Manifold.union(S.slice(1))) : S[1]; return S[0].subtract(c); }) : a);
export const joined = (list) => (list.length > 1 ? run(list, (S) => M.Manifold.union(S)) : list[0]);
export const common = (a, b) => run([a, b], (S) => S[0].intersect(S[1]));
// what lies on the side the arrow n points to of the plane n . p = c
export const trimmed = (m, n, c) => { const l = Math.hypot(...n); return run([m], (S) => S[0].trimByPlane(n.map((x) => x / l), c / l)); };
// what it covers seen from above: rings of [x, y]
export function shadow(m) { let r = []; run([m], (S, keep) => { r = keep(S[0].project()).toPolygons().map((p) => p.map(([x, y]) => [x, y])); return S[0].translate(0, 0, 0); }); return r; }
// an outline (one ring, anticlockwise) a distance d further out, or in (d < 0): the rings that leaves, holes the other way round. round: its outer corners are, else they stay sharp. null: no solver
export function further(ring, d, round) { if (!M) return null; let C = null, D = null; try { C = new M.CrossSection([ring], 'Positive'); D = C.offset(d, round ? 'Round' : 'Miter', 12, 96); return D.toPolygons().map((p) => p.map(([x, y]) => [x, y])); } finally { C?.delete(); D?.delete(); } }
// the closed surface where fn(p) is 0, solid where it is above, inside a box, in faces about e long
export function blobOf(fn, box, e) { if (!M) return null; let s = null; try { s = M.Manifold.levelSet(fn, box, e, 0); return out(s); } catch { return null; } finally { s?.delete(); } }
// The same as plate (loft.js), for a sheet with hundreds of holes: the library fills the two flat faces, from the very points of the outlines. Closed, or { say }
export function pierced(outer, holes, a, b) {
  if (!M || holes.length < 12) return plate(outer, holes, a, b);
  const turn = (r, s) => (areaOf(r) * s < 0 ? [...r].reverse() : r), R = [turn(outer, 1), ...holes.map((h) => turn(h, -1))], v = [], t = [], tag = (q, s) => { q.s = s; t.push(q); }; let F; try { F = M.triangulate(R, 1e-7); } catch { return { say: 'a sheet with holes could not be closed' }; }
  for (const d of [a, b]) for (const r of R) for (const [u, z] of r) v.push([u, d, z]); const n = v.length / 2;
  for (const [i, j, k] of F) { tag([i, j, k], 0); tag([k + n, j + n, i + n], 1); }
  let at = 0; R.forEach((r, h) => { const m = r.length, bend = (i) => { const p = r[(i + m - 1) % m], q = r[i], o = r[(i + 1) % m]; return Math.abs(Math.atan2((q[0] - p[0]) * (o[1] - q[1]) - (q[1] - p[1]) * (o[0] - q[0]), (q[0] - p[0]) * (o[0] - q[0]) + (q[1] - p[1]) * (o[1] - q[1]))) > 0.6; }, id = []; let s = 0;
    for (let i = 0; i < m; i++) { if (i && bend(i)) s++; id.push(s); } if (s && !bend(0)) for (let i = 0; i < m; i++) if (id[i] === s) id[i] = 0;
    for (let i = 0; i < m; i++) { const p = at + i, q = at + ((i + 1) % m); tag([q, p, p + n], 10 + h * 40 + id[i]); tag([q, p + n, q + n], 10 + h * 40 + id[i]); } at += m; });
  const w = { v, t }, V = closed(w) ? volume(w) : 0; if (!V) return { say: 'a sheet with holes could not be closed' }; if (V < 0) for (const q of t) q.reverse(); return w;
}
