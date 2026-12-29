// cutheights.js: the heights on a section (cutaway.js): from floor to floor beside the building, and in every room the cut goes through its name and how high its ceiling is (owner, 2026-12-27). A height is measured on the solids that are
// drawn, at the cut, never taken from a level's settings: under a slanted roof, below a slab that was moved or beside a stair it is what is really there.
import * as THREE from '../vendor/three.module.js';
import { insideOf } from './trimwork.js';
import { fmtIn } from './units.js';
import { lowWall } from './loads.js';
import { LOW } from './levels.js';
import { EARTH } from './cutaway.js';
import { dimRow, rowTall, joined } from './dimrow.js';

const FT = 0.5, signs = new WeakMap(), say = (ft) => fmtIn(Math.round(ft * 12)), med = (L) => { const s = [...L].sort((a, b) => a - b), n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };
// The undersides that an upright plane goes through, as [u0, y0, u1, y1] in feet. side: the plane stands at one x (else at one y of the plan). A solid drawn inside out is read the right way round
export function undersides(roots, side, at, skip = () => false) {
  const out = [], P = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()], e = new THREE.Vector3(), f = new THREE.Vector3(); let top = -Infinity, from = Infinity, to = -Infinity;
  // Which way out is, from the volume. A shape whose faces have colours of their own is drawn as one mesh for each colour: none of them is closed alone, so their volumes are added up first
  const parts = new Map(); for (const r of roots) { r.updateMatrixWorld(true); r.traverse((m) => {
    const p = m.isMesh && m.userData.shape && m.geometry.attributes.position; if (!p) return; const ix = m.geometry.index, n = ix ? ix.count : p.count, get = (i, v) => v.fromBufferAttribute(p, ix ? ix.getX(i) : i).applyMatrix4(m.matrixWorld);
    const q = parts.get(m.userData.shape) || { vol: 0, geos: [] }; if (!q.geos.length) parts.set(m.userData.shape, q); for (let i = 0; i + 2 < n; i += 3) { get(i, P[0]); get(i + 1, P[1]); get(i + 2, P[2]); q.vol += P[0].dot(e.crossVectors(P[1], P[2])); } q.geos.push(m.geometry);
  }); }
  for (const q of parts.values()) for (const g of q.geos) signs.set(g, q.vol < 0 ? -1 : 1);
  for (const r of roots) { r.traverse((m) => {
    const mt = [m.material].flat()[0], p = m.isMesh && m.geometry.attributes.position; if (!p || !mt || mt.isShaderMaterial || mt.transparent || skip(m)) return;
    const ix = m.geometry.index, n = ix ? ix.count : p.count, get = (i, v) => v.fromBufferAttribute(p, ix ? ix.getX(i) : i);
    if (!signs.has(m.geometry)) { let vol = 0; if (!m.userData.shell) for (let i = 0; i + 2 < n; i += 3) { get(i, P[0]); get(i + 1, P[1]); get(i + 2, P[2]); vol += P[0].dot(e.crossVectors(P[1], P[2])); } signs.set(m.geometry, vol < 0 ? -1 : 1); }
    if (!m.geometry.boundingBox) m.geometry.computeBoundingBox(); const box = m.geometry.boundingBox.clone().applyMatrix4(m.matrixWorld); top = Math.max(top, box.max.y); from = Math.min(from, side ? box.min.z : box.min.x); to = Math.max(to, side ? box.max.z : box.max.x); if (at < (side ? box.min.x : box.min.z) || at > (side ? box.max.x : box.max.z)) return;
    for (let i = 0; i + 2 < n; i += 3) {
      for (const k of [0, 1, 2]) get(i + k, P[k]).applyMatrix4(m.matrixWorld); const w = P.map((q) => (side ? q.x : q.z) - at); if (w.every((x) => x > 0) || w.every((x) => x <= 0)) continue;
      e.subVectors(P[1], P[0]); f.subVectors(P[2], P[0]); e.cross(f); if (e.y * signs.get(m.geometry) >= -1e-9 * e.length()) continue;      // only what faces down is a ceiling
      const q = []; for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) if ((w[a] > 0) !== (w[b] > 0)) { const t = w[a] / (w[a] - w[b]); q.push((side ? P[a].z + (P[b].z - P[a].z) * t : P[a].x + (P[b].x - P[a].x) * t), P[a].y + (P[b].y - P[a].y) * t); } if (q.length === 4) out.push(q);
    } }); }
  return { list: out, top, from, to };
}
export function ceilingAt(list, u, from) { let y = Infinity; for (const [a, h, b, k] of list) if ((u >= a && u <= b) || (u >= b && u <= a)) { const v = Math.abs(b - a) < 1e-9 ? Math.min(h, k) : h + ((u - a) / (b - a)) * (k - h); if (v > from + 0.08 && v < y) y = v; } return y; }
// How high the ceiling is from a to b: one height, or the two ends of a slope, or the lowest and the highest where it is neither. null: open to the sky
export function heightOf(list, a, b, floor) {
  const n = 25, S = Array.from({ length: n }, (_, i) => a + ((b - a) * (i + 0.5)) / n).map((u) => [u, ceilingAt(list, u, floor) - floor]).filter((q) => Number.isFinite(q[1])); if (S.length < n / 2) return null;
  const near = (h) => S.filter((q) => Math.abs(q[1] - h) < 1 / 24).length, best = S.reduce((m, q) => (near(q[1]) > near(m) ? q[1] : m), S[0][1]); if (near(best) >= S.length * 0.4) return { ends: [best, best] };
  const sl = []; for (let i = 0; i < S.length; i++) for (let j = i + 1; j < S.length; j++) sl.push((S[j][1] - S[i][1]) / (S[j][0] - S[i][0])); const k = med(sl), c = med(S.map((q) => q[1] - k * q[0])), on = S.filter((q) => Math.abs(q[1] - k * q[0] - c) < 1 / 12).length;
  if (on >= S.length * 0.6) return { ends: [k * a + c, k * b + c] }; const h = S.map((q) => q[1]); return { ends: [Math.min(...h), Math.max(...h)], mixed: true };
}
// The rooms of a level that the plane goes through, wall face to wall face
export function roomsOn(A, side, at) {
  const c = at / FT, k = side ? 0 : 1, out = [];
  for (const rm of A?.rooms || []) { if (rm.out || !rm.label) continue; const X = []; for (const R of insideOf(A.geo, rm)) R.forEach((p, i) => { const q = R[(i + 1) % R.length]; if ((p[k] > c) !== (q[k] > c)) X.push((p[1 - k] + ((c - p[k]) / (q[k] - p[k])) * (q[1 - k] - p[1 - k])) * FT); }); X.sort((a, b) => a - b); for (let i = 0; i + 1 < X.length; i += 2) if (X[i + 1] - X[i] > 0.5) out.push({ name: rm.name || '', a: X[i], b: X[i + 1] }); }
  return out;
}
// The widths along the lowest floor that the plane goes through: the walls it meets there, one after the other, [[a, b]] in feet, and all of the building's walls together, on every level that is drawn.
// Taken from the walls themselves, so a room that is open at one side has its width too. A low wall in the garden, outside of all the others, is not the building's. null: no wall is cut
export function widthsOn(levels, side, at) {
  const c = at / FT, k = side ? 0 : 1, cut = (l, ok) => joined([...(l.A?.geo?.walls.values() || [])].filter((g) => g.w && !lowWall(g.w) && ok(g.w)).flatMap((g) => { const X = []; for (const R of g.rings || []) R.forEach((p, i) => { const q = R[(i + 1) % R.length]; if ((p[k] > c) !== (q[k] > c)) X.push((p[1 - k] + ((c - p[k]) / (q[k] - p[k])) * (q[1 - k] - p[1 - k])) * FT); }); X.sort((a, b) => a - b); return X.flatMap((x, i) => (i % 2 ? [[X[i - 1], x]] : [])); }));
  const ends = (f) => { const E = levels.flatMap((l) => cut(l, f).flat()); return E.length ? [Math.min(...E), Math.max(...E)] : null; }, [lo, hi] = ends((w) => !((w.height ?? LOW) < LOW)) || [-Infinity, Infinity], all = levels.map((l) => ({ name: l.name, walls: cut(l, () => true).filter(([a, b]) => b > lo && a < hi) })).filter((l) => l.walls.length); if (!all.length) return null; const E = all.flatMap((l) => l.walls.flat());
  return { ...all[0], many: levels.length > 1, from: Math.min(...E), to: Math.max(...E) };
}
// levels: [{ name, elev in feet, A }]
export function heightsOn(levels, roots, { side, at, ground = 0, skip }) {
  const { list, top, from, to } = undersides(roots, side, at, skip);
  return { list, top, from, to, ground, wide: widthsOn(levels, side, at), floors: levels.map((l) => ({ name: l.name, y: l.elev })), rooms: levels.flatMap((l) => roomsOn(l.A, side, at).map((r) => ({ ...r, y: l.elev, h: heightOf(list, r.a, r.b, l.elev) }))) };
}
export const words = (h) => (!h ? 'open to the sky' : say(h.ends[0]) === say(h.ends[1]) ? say(h.ends[0]) : `${say(Math.min(...h.ends))} to ${say(Math.max(...h.ends))}`);
// the middle of a room as it is cut: of a slanted one, the middle of what is under the slope
function middle(r) { if (!r.h || r.h.mixed) return [(r.a + r.b) / 2, r.y + (r.h ? r.h.ends[0] : 9) / 2]; const [p, q] = r.h.ends, n = 3 * (p + q); return [r.a + ((r.b - r.a) * (p + 2 * q)) / n, r.y + (p * p + p * q + q * q) / n]; }
const wrap = (g, t, w) => { if (g.measureText(t).width <= w) return [t]; const W = t.split(' '); for (let i = Math.ceil(W.length / 2); i > 0; i--) { const L = [W.slice(0, i).join(' '), W.slice(i).join(' ')]; if (L[1] && L.every((q) => g.measureText(q).width <= w)) return L; } return []; };
// what the foundation is, under the longest stretch of it: always there while it is drawn, since a guess has to say that it is one
export function paintBase(g, F, at, { ink, paper, k = 1 }) {
  if (!F?.runs.length) return; const a = Math.min(...F.runs.map((r) => r.a)), b = Math.max(...F.runs.map((r) => r.b)), low = Math.max(...F.runs.map((r) => r.d)) / 12, [x0, y] = at(a, F.y - low), [x1] = at(b, F.y - low);
  g.save(); g.font = `500 ${11 * k}px "Helvetica Neue", Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; const t = F.say.find((q) => g.measureText(q).width < Math.abs(x1 - x0) * 1.3) || F.say.at(-1); g.lineWidth = 4 * k; g.strokeStyle = paper; g.lineJoin = 'round'; g.strokeText(t, (x0 + x1) / 2, y + 15 * k); g.fillStyle = ink; g.fillText(t, (x0 + x1) / 2, y + 15 * k); g.restore();
}
// under the ground and the foundation: from wall face to wall face on the lowest floor, and over all. H, F: the heights and the foundation, either may be missing
export function paintWidths(g, H, F, at, o) {
  const W = H?.wide; if (!W) return; const k = o.k || 1, d = F?.runs.length ? Math.max(...F.runs.map((r) => r.d)) / 12 : 0, X = (u) => at(u, 0)[0], row = (a, b, t) => { const [p, q] = [X(a), X(b)].sort((m, n) => m - n); return { a: p, b: q, t }; }, by = (L) => L.sort((p, q) => p.a - q.a);
  let y = Math.max(at(0, H.ground - EARTH)[1], d ? at(0, F.y - d)[1] + 18 * k : 0) + 22 * k; const L = by(W.walls.flatMap(([a, b], i) => [row(a, b, b - a > 2 ? fmtIn((b - a) * 12) : ''), ...(W.walls[i + 1] ? [row(b, W.walls[i + 1][0], fmtIn((W.walls[i + 1][0] - b) * 12))] : [])]));
  if (W.walls.length > 1) { if (W.many) { g.save(); g.font = `500 ${11 * k}px "Helvetica Neue", Arial, sans-serif`; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillStyle = o.ink; g.fillText(W.name, L.at(-1).b + 12 * k, y + 4 * k); g.restore(); } dimRow(g, y, L, o); y += rowTall(g, L, o); }
  dimRow(g, y, [row(W.from, W.to, fmtIn((W.to - W.from) * 12))], { ...o, bold: true });
}
// g: a 2D canvas; at(u, y): where a point of the cut is on it, in its own pixels; k: how large a pixel of the screen is on it
export function paint(g, H, at, { ink, paper, k = 1 }) {
  const font = (n, w = 500) => { g.font = `${w} ${n * k}px "Helvetica Neue", Arial, sans-serif`; }, put = (t, x, y) => { g.lineWidth = 3 * k; g.strokeStyle = paper; g.lineJoin = 'round'; g.strokeText(t, x, y); g.fillStyle = ink; g.fillText(t, x, y); };
  const line = (w, ...L) => { g.strokeStyle = ink; g.lineWidth = w * k; g.beginPath(); for (let i = 0; i < L.length; i += 4) { g.moveTo(L[i], L[i + 1]); g.lineTo(L[i + 2], L[i + 3]); } g.stroke(); }, tick = (x, y) => line(1.6, x - 4 * k, y + 4 * k, x + 4 * k, y - 4 * k), up = (t, x, y0, y1) => { g.save(); g.translate(x - 5 * k, (y0 + y1) / 2); g.rotate(-Math.PI / 2); g.textAlign = 'center'; put(t, 0, 0); g.restore(); };
  g.save(); g.textBaseline = 'alphabetic'; g.textAlign = 'center';
  // every room: its name and its ceiling, in the middle of it
  for (const r of H.rooms) {
    if (r.h && Math.max(...r.h.ends) < 3) continue;      // the low space under the first steps of a stair is no room with a ceiling
    const w = Math.abs(at(r.b, r.y)[0] - at(r.a, r.y)[0]) - 8 * k, t = words(r.h), [u, h] = middle(r), [x, y] = at(u, h); font(11); if (g.measureText(t).width > w || Math.abs(at(u, r.y)[1] - y) < 9 * k) continue; font(11, 600); const L = H.rooms.some((o) => o !== r && o.y === r.y && o.name === r.name && (o.b - o.a > r.b - r.a || (o.b - o.a === r.b - r.a && o.a < r.a))) ? [] : wrap(g, r.name, w), n = L.length + 1, y0 = y - ((n - 1) * 14 * k) / 2 + 4 * k; L.forEach((q, i) => put(q, x, y0 + i * 14 * k)); font(11); put(t, x, y0 + L.length * 14 * k);
  }
  // the levels: a line out from each floor to its mark, with how high it is over the lowest floor; between them how far it is from floor to floor, and beyond that the whole height from the ground up
  const [p, q] = [at(H.from, 0)[0], at(H.to, 0)[0]], e = Math.max(p, q), w = Math.min(p, q), a = e + 34 * k, b = a + 32 * k, m = b + 34 * k, base = H.floors[0]?.y || 0, L = [...(Math.abs(H.ground - base) > 0.04 ? [{ name: 'Ground', y: H.ground }] : []), ...H.floors, { name: 'Top of roof', y: H.top }], Y = (v) => at(H.to, v)[1];
  let over = Infinity;      // the words of a level keep clear of those of the one under it: a floor a step above the ground
  for (const l of L) {
    const y = Y(l.y), R = 7 * k, d = Math.round((l.y - base) * 12), z = d ? `${d > 0 ? '+' : '−'}${fmtIn(Math.abs(d))}` : '0'; g.setLineDash([9 * k, 3 * k, 1.5 * k, 3 * k]); line(0.8, e + 8 * k, y, m - R, y, ...(l.y === H.top ? [] : [w - 40 * k, y, w - 8 * k, y])); g.setLineDash([]);
    g.beginPath(); g.arc(m, y, R, 0, 7); g.fillStyle = paper; g.fill(); g.fillStyle = ink; for (const s of [0, Math.PI]) { g.beginPath(); g.moveTo(m, y); g.arc(m, y, R, s, s + Math.PI / 2); g.fill(); } g.beginPath(); g.arc(m, y, R, 0, 7); g.lineWidth = k; g.strokeStyle = ink; g.stroke(); line(1, m - R - 3 * k, y, m + R + 3 * k, y, m, y - R - 3 * k, m, y + R + 3 * k);
    g.textAlign = 'left'; const v = Math.min(y - 5 * k, over - 14 * k); over = v - 13 * k; font(11.5, 700); put(l.name, m + 14 * k, over); font(11); put(z, m + 14 * k, v);
  }
  const F = [...H.floors.map((f) => f.y), H.top]; font(11); F.forEach((v, i) => { tick(a, Y(v)); if (i) { line(0.8, a, Y(F[i - 1]), a, Y(v)); up(say(v - F[i - 1]), a, Y(F[i - 1]), Y(v)); } }); line(0.8, b, Y(H.ground), b, Y(H.top)); tick(b, Y(H.ground)); tick(b, Y(H.top)); font(11, 700); up(say(H.top - H.ground), b, Y(H.ground), Y(H.top)); g.restore();
}
