// A lift on a wall (2026-12-25). A lift is placed on a wall as a door is: the wall is its host, its doors are cut in it, and its shaft stands on one side of it.
//   state.stairs[id].host = { wall, s, face }     s: the middle of its door along the wall (cells)   face: the side the shaft stands on, 1 for the wall's own normal, -1 for the other
// Where it stands (x, y, a) follows from that after every edit, so it goes along when its wall is moved, thickened, split or bent. A lift without a host stands free, as all did before.
import { frame, placeOn } from './openings.js';
import { centerline, closest, wallT, CELL_IN } from './walls.js';
import { isCurved } from './curve.js';
import { isLift, liftPlan } from './lifts.js';

const REACH = 4, CROSS = 1.5, EPS = 1e-6, tidy = (v) => Math.round(v * 1e6) / 1e6, dot = (a, b) => a[0] * b[0] + a[1] * b[1], sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
export const canHost = (w) => !!w && w.kind !== 'guard';
const lay = (F, h) => { const q = F.at(h.s), u = [q.n[0] * h.face, q.n[1] * h.face]; return { p: q.p, t: q.t, u, v: [-u[1], u[0]] }; };
// how far the shaft reaches to its two sides and back, from the middle of its door (cells)
const sizeOf = (st) => { const r = liftPlan({ ...st, x: 0, y: 0, a: 0 }).outline, b = r.map((q) => q[1]); return { lo: Math.min(...b), hi: Math.max(...b), deep: Math.max(...r.map((q) => q[0])) }; };
// where a lift stands on its wall: its door on the wall's face, and clear of a wall that bends towards it
export function seatOf(s, st, h) {
  const w = s.walls[h.wall], L = lay(frame(w), h); let bow = 0;
  if (isCurved(w)) { const Z = sizeOf(st), P = centerline(w); for (let i = 1; i < P.length; i++) for (let k = 0; k <= 4; k++) { const r = sub([P[i - 1][0] + ((P[i][0] - P[i - 1][0]) * k) / 4, P[i - 1][1] + ((P[i][1] - P[i - 1][1]) * k) / 4], L.p), b = dot(r, L.v), a = dot(r, L.u); if (b > Z.lo && b < Z.hi && a < Z.deep) bow = Math.max(bow, a); } }
  const k = wallT(w) / 2 + bow; return { x: tidy(L.p[0] + L.u[0] * k), y: tidy(L.p[1] + L.u[1] * k), a: Math.atan2(L.u[1], L.u[0]) };
}
// what stands where the shaft would: stretches to its sides (cells, from the middle of its door)
function taken(s, st, h, Z) {
  const w = s.walls[h.wall], L = lay(frame(w), h), o = [L.p[0] + (L.u[0] * wallT(w)) / 2, L.p[1] + (L.u[1] * wallT(w)) / 2], loc = (p) => { const r = sub(p, o); return [dot(r, L.u), dot(r, L.v)]; }, out = [], D = Z.deep - 0.01;
  for (const x of Object.values(s.walls)) if (x.id !== w.id) { const P = centerline(x).map(loc), t = wallT(x) / 2; for (let i = 1; i < P.length; i++) {
    const [p, q] = [P[i - 1], P[i]], d = q[0] - p[0], flat = Math.abs(d) < EPS, lo = 0.01 - (flat ? t : 0), hi = D + (flat ? t : 0); let a = 0, b = 1;
    if (flat) { if (p[0] <= lo || p[0] >= hi) continue; } else { const c = [(lo - p[0]) / d, (hi - p[0]) / d].sort((m, n) => m - n); a = Math.max(0, c[0]); b = Math.min(1, c[1]); if (a >= b) continue; }
    const y = [a, b].map((k) => p[1] + (q[1] - p[1]) * k); out.push([Math.min(...y) - t, Math.max(...y) + t]); } }
  for (const x of Object.values(s.stairs || {})) if (x.id !== st.id && isLift(x)) { const r = liftPlan(x).outline.map(loc), a = r.map((q) => q[0]), b = r.map((q) => q[1]); if (Math.max(...a) > 0.01 && Math.min(...a) < D) out.push([Math.min(...b), Math.max(...b)]); }
  return out;
}
const clear = (T, Z, d) => T.every(([a, b]) => b <= Z.lo + d + 1e-4 || a >= Z.hi + d - 1e-4);
// A place on a wall with its door as near sc along it as there is room. Its shaft slides clear of a corner or of the lift beside it, when it can. null: the wall is too short for its door
export function hostAt(s, st, wallId, face, sc, { skip = st.id, tol = 0 } = {}) {
  const w = s.walls[wallId]; if (!canHost(w)) return null; const width = st.door / CELL_IN, at = (m, more) => { const p = placeOn(s, wallId, m, width, { skip, ...more }); return p && tidy(p.s + width / 2); }, s0 = at(sc, { tol }); if (s0 == null) return null;
  const h = { wall: wallId, s: s0, face }; if (isCurved(w)) return { host: h, free: true }; const Z = sizeOf(st), T = taken(s, st, h, Z); if (clear(T, Z, 0)) return { host: h, free: true };
  const L = lay(frame(w), h), sg = Math.sign(dot(L.t, L.v)) || 1;
  for (const d of T.flatMap(([a, b]) => [a - Z.hi, b - Z.lo]).filter((d) => Math.abs(d) <= Z.hi - Z.lo && clear(T, Z, d)).sort((p, q) => Math.abs(p) - Math.abs(q))) { const m = at(s0 + d * sg, { free: true }); if (m != null && Math.abs(m - (s0 + d * sg)) < 1e-3) return { host: { ...h, s: m }, free: true }; }
  return { host: h, free: false };
}
// the way from a wall to the next one on a side, or Infinity
function depthTo(s, h) { const w = s.walls[h.wall], L = lay(frame(w), h); let best = Infinity; for (const x of Object.values(s.walls)) if (x.id !== w.id) { const P = centerline(x).map((p) => { const r = sub(p, L.p); return [dot(r, L.u), dot(r, L.v)]; }); for (let i = 1; i < P.length; i++) { const [p, q] = [P[i - 1], P[i]]; if (p[1] * q[1] > 0 || Math.abs(p[1] - q[1]) < EPS) continue; const a = p[0] - (p[1] * (q[0] - p[0])) / (q[1] - p[1]); if (a > 0.5) best = Math.min(best, a); } } return best; }
// A lift under the pointer: the wall it points at, on the side of the wall it points to. On the very middle of the wall: the side with room for the shaft, and of two such the one that is walled off nearer
export function aimAt(s, st, wallId, p, opts = {}) {
  const w = s.walls[wallId]; if (!canHost(w)) return null; const F = frame(w), sc = F.along(p), q = F.at(Math.max(0, Math.min(F.L, sc))), off = dot(sub(p, q.p), q.n);
  if (Math.abs(off) > Math.min(0.25, wallT(w) / 4)) return hostAt(s, st, wallId, Math.sign(off), sc, opts);
  const two = [1, -1].map((f) => hostAt(s, st, wallId, f, sc, opts)).filter(Boolean); if (two.length < 2) return two[0] || null; if (two[0].free !== two[1].free) return two.find((x) => x.free); return depthTo(s, two[1].host) < depthTo(s, two[0].host) ? two[1] : two[0];
}
const put = (s, st, h) => { st.host = h; Object.assign(st, seatOf(s, st, h)); };
// A lift that was moved by itself: it goes to the wall it was brought to, or along its own. Pulled across its own wall it changes sides
export function land(s, st, rode) {
  const h = st.host, own = s.walls[h.wall], P = [st.x, st.y], u = [Math.cos(st.a), Math.sin(st.a)];
  if (own && rode) { const F = frame(own); return put(s, st, { ...h, face: dot(F.at(h.s).n, u) >= 0 ? 1 : -1 }); }
  let best = null; for (const w of Object.values(s.walls)) if (canHost(w)) { const d = Math.max(0, closest(centerline(w), P).d - wallT(w) / 2) - (w.id === h.wall ? 0.01 : 0); if (d < REACH && (!best || d < best.d)) best = { w, d }; }
  const w = best?.w || own; if (!w) return delete st.host; const F = frame(w), sc = F.along(P), q = F.at(Math.max(0, Math.min(F.L, sc))), off = dot(sub(P, q.p), q.n), over = off * h.face < -(wallT(w) / 2 + CROSS);
  const r = hostAt(s, st, w.id, w === own ? (over ? -h.face : h.face) : Math.sign(off) || 1, sc); if (r) put(s, st, r.host); else if (own) put(s, st, h); else delete st.host;
}
// after every edit: a lift stands where its wall has it. A wall that was split or joined is found again where the lift stands; when it is gone the lift stays, free
export function settleLifts(s) {
  for (const st of Object.values(s.stairs || {})) if (st.host) {
    let w = s.walls[st.host.wall];
    if (!canHost(w)) { const u = [Math.cos(st.a), Math.sin(st.a)]; let best = null; for (const x of Object.values(s.walls)) if (canHost(x)) { const c = closest(centerline(x), [st.x, st.y]); if (c.d > wallT(x) / 2 + 0.6 || (best && c.d >= best.d)) continue; const F = frame(x), a = F.along([st.x, st.y]), n = dot(F.at(a).n, u); if (Math.abs(n) > 0.9 && a > 0 && a < F.L) best = { d: c.d, h: { wall: x.id, s: tidy(a), face: Math.sign(n) } }; } if (!best) { delete st.host; continue; } st.host = best.h; w = s.walls[best.h.wall]; }
    const L = frame(w).L, half = Math.min(L / 2, st.door / CELL_IN / 2), m = Math.max(half, Math.min(L - half, st.host.s)); put(s, st, m === st.host.s ? st.host : { ...st.host, s: tidy(m) });
  }
}
export const settled = (s) => Object.values(s.stairs || {}).some((st) => st.host);
// a copy beside it on the same wall: null when there is no room on either side
export function nextTo(s, st, k) { const h = st.host; for (const d of [k, -k]) { const r = hostAt(s, { ...st, id: null }, h.wall, h.face, h.s + d); if (r?.free && Math.abs(r.host.s - h.s) > k - 0.6) return r.host; } return null; }
