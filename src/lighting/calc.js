// calc.js: how much light falls where (2026-12-27). All in feet and footcandles (lumens to the square foot).
// The straight light is worked out point by point: E = I cos(i) / d2, from every light to every point it can see. What it takes for granted, and says so (docs/lighting.md):
//   the light of a lamp is given by its lumens and its beam, not by a measured file of its maker; walls stop light, and so do doors, which are taken as closed; openings without a door, glass walls and railings let it
//   through; furniture stops nothing. What walls and ceiling send back is one figure for the whole room (Sumpner's rule), not a true picture of it.
import { isOpen } from '../pattern.js';
import { RULES, CELL_FT } from '../rules.js';
import { centerline, wallHs, shellWalls, floorOf } from '../walls.js';
import { lampOf, isLamp, midOf, headsOf } from './lamps.js';
import { toPlan } from '../goods.js';

const PI = Math.PI;
// how sharp a beam is: the light falls off as a power of the cosine, to half at half the beam's angle. lm lumens in it make I0 candela along its middle
export const powerOf = (beam) => Math.log(0.5) / Math.log(Math.cos((beam / 2) * PI / 180)), candela = (lm, m) => (lm * (m + 1)) / (2 * PI);
export const beamAcross = (beam, h) => 2 * h * Math.tan((beam / 2) * PI / 180);
// ---------- the points light comes from ----------
// { x, y, z, room, id, leg, k, r, parts: [{ I0, m, d: [x, y, z] } | { I }], down, up } feet. down, up: the lumens that go each way. r: how large it is, for a picture
export function sourcesOf(A, { dim = () => 1, all = false } = {}) {
  const out = [], roomAt = (x, y) => { const i = Math.floor(x) - (A.ox || 0), j = Math.floor(y) - (A.oy || 0); return i >= 0 && j >= 0 && i < A.W && j < A.H ? A.roomOf[j * A.W + i] : -1; };
  for (const p of A.furn) {
    if (!isLamp(p.f) || p.f.hide) continue; const on = dim(p.f); if (!(on > 0) && !all) continue;
    const l = lampOf(p.f, p.win), lm = l.lm * RULES.lampLoss.value * on, to = toPlan(p), h = p.def.h, k = p.f.sym, W = p.win, D = p.din, at = (u, v, z) => to([u, v, z]).map((q) => q / 12), way = (u, v) => { const a = to([0, 0, 0]), b = to([u, v, 0]), n = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [(b[0] - a[0]) / n, (b[1] - a[1]) / n]; };
    const long = k === 'lamp_track' ? headsOf(W) : W > 18 && (k === 'light_strip' || k === 'light_bar' || k === 'lamp_pendant_linear') ? Math.ceil(W / 12) : 1, m = powerOf(Math.max(5, l.beam || 120)), part = (q, m, d) => ({ I0: candela(q, m), m, d }), one = lm / long;
    let parts, down = 0, up = 0; const T = (l.tilt * PI) / 180, back = way(0, -1), front = way(0, 1), DOWN = [0, 0, -1];
    if (l.how === 'glow') { parts = [{ I: one / (4 * PI) }]; down = up = lm / 2; }
    else if (l.how === 'shade') { parts = [part(one * 0.45, 1, DOWN), part(one * 0.4, 1, [0, 0, 1]), { I: (one * 0.15) / (4 * PI) }]; down = lm * 0.525; up = lm * 0.475; }      // a cloth shade: most goes up and down, some through it
    else if (l.how === 'up') { parts = [part(one, 1, [0, 0, 1])]; up = lm; }
    else if (l.how === 'front') { parts = [part(one, 1, [...front, 0])]; down = up = lm / 2; }
    else { parts = [part(one, m, l.how === 'aim' && T ? [back[0] * Math.sin(T), back[1] * Math.sin(T), -Math.cos(T)] : DOWN)]; down = lm; }
    // where in the piece the light sits: low in what shines down, in the middle of what glows
    const z = l.how === 'glow' || l.how === 'front' ? h / 2 : l.how === 'shade' ? h * 0.75 : l.how === 'up' ? h - 2 : k === 'lamp_floor_arc' || k === 'lamp_floor_pharmacy' || k === 'lamp_table_desk' ? h * 0.75 : 0, mid = midOf(p), room = roomAt(...mid);
    for (let i = 0; i < long; i++) { const [x, y, zz] = at(((i + 0.5) * W) / long, k === 'light_lantern' ? D - W / 2 : D / 2, z); out.push({ x, y, z: zz, room, id: p.f.id, leg: p.f.leg || null, k: l.k, r: Math.max(0.12, Math.min(W / long, D, long > 1 ? 4 : 60) / 24), how: l.how, parts, down: down / long, up: up / long, on }); }
  }
  return out;
}
// how strong a source is toward a point, candela
export function candelaTo(s, dx, dy, dz, d) { let I = 0; for (const q of s.parts) { if (q.I != null) { I += q.I; continue; } const c = (dx * q.d[0] + dy * q.d[1] + dz * q.d[2]) / d; if (c > 0) I += q.I0 * c ** q.m; } return I; }
// footcandles on a level surface, seen from above, at a point
export function fcAt(s, x, y, z) { const dx = x - s.x, dy = y - s.y, dz = z - s.z, d2 = Math.max(0.09, dx * dx + dy * dy + dz * dz), d = Math.sqrt(d2); return dz >= 0 ? 0 : (candelaTo(s, dx, dy, dz, d) * (-dz / d)) / d2; }
// ---------- what stops light ----------
// the walls as lines in the plan, feet, with what is open in them left out: [[x1, y1, x2, y2]...]
export function blockers(s, A) {
  const st = floorOf(s), out = [], open = new Map(); for (const g of A.wins || []) if (g.valid !== false && isOpen(g) && !(g.sill > 12) && g.P) (open.get(g.wall) || open.set(g.wall, []).get(g.wall)).push(g.P);
  for (const w of [...(s.shell?.open ? [] : shellWalls(s.shell)), ...Object.values(st.walls)]) {
    if (w.hide || w.kind === 'guard' || w.kind === 'glass' || w.kind === 'curtain' || (st.walls[w.id] && wallHs(s, w) < 60)) continue; const P = centerline(w), gaps = open.get(w.id) || [];
    for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], L2 = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2; if (L2 < 1e-9) continue; const t = (q) => Math.max(0, Math.min(1, ((q[0] - a[0]) * (b[0] - a[0]) + (q[1] - a[1]) * (b[1] - a[1])) / L2)); let left = [[0, 1]];
      for (const G of gaps) { const u = [t(G[0]), t(G[G.length - 1])].sort((x, y) => x - y); if (u[1] - u[0] < 1e-6) continue; left = left.flatMap(([x, y]) => (u[1] <= x || u[0] >= y ? [[x, y]] : [[x, u[0]], [u[1], y]].filter(([p, q]) => q - p > 1e-6))); }
      for (const [x, y] of left) out.push([a[0] + (b[0] - a[0]) * x, a[1] + (b[1] - a[1]) * x, a[0] + (b[0] - a[0]) * y, a[1] + (b[1] - a[1]) * y].map((q) => q * CELL_FT)); }
  }
  return out;
}
export function sees(B, x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1; for (const [a, b, c, d] of B) { if (Math.max(a, c) < Math.min(x1, x2) || Math.min(a, c) > Math.max(x1, x2) || Math.max(b, d) < Math.min(y1, y2) || Math.min(b, d) > Math.max(y1, y2)) continue; const ex = c - a, ey = d - b, k = dx * ey - dy * ex; if (Math.abs(k) < 1e-12) continue; const t = ((a - x1) * ey - (b - y1) * ex) / k, u = ((a - x1) * dy - (b - y1) * dx) / k; if (t > 1e-6 && t < 1 - 1e-6 && u >= -1e-6 && u <= 1 + 1e-6) return false; } return true;
}
// ---------- the whole level ----------
// plane: inches over the floor. Gives { step, E: footcandles in every cell (bounced light included), rooms: Map room id -> { fc, low, high, lm, w, perSf, aim, back } }
export function lightOf(s, A, { plane = RULES.workPlane.value, dim = () => 1, rooms = null, points = true } = {}) {      // points: false, only what each room sends back
  const S = sourcesOf(A, { dim }), B = blockers(s, A), { W, H, roomOf } = A, ox = A.ox || 0, oy = A.oy || 0, z = plane / 12, E = new Float32Array(W * H), step = W * H > 9000 ? 2 : 1, out = new Map(), height = (s.clearH ?? 96) / 12;
  // a room without a corner that stands into it sees all of itself
  const plain = A.rooms.map((r) => r.cells.length === (r.maxI - r.minI + 1) * (r.maxJ - r.minJ + 1));
  const near = (q) => { const r = Math.sqrt(q.parts.reduce((a, p) => a + (p.I ?? p.I0), 0) / 0.03); return B.filter((b) => Math.min(b[0], b[2]) < q.x + r && Math.max(b[0], b[2]) > q.x - r && Math.min(b[1], b[3]) < q.y + r && Math.max(b[1], b[3]) > q.y - r); };
  if (points) for (const q of S) {
    const R = Math.min(60, Math.sqrt(q.parts.reduce((a, p) => a + (p.I ?? p.I0), 0) / 0.03)), my = near(q), i0 = Math.max(0, Math.floor((q.x - R) / CELL_FT) - ox), i1 = Math.min(W, Math.ceil((q.x + R) / CELL_FT) - ox), j0 = Math.max(0, Math.floor((q.y - R) / CELL_FT) - oy), j1 = Math.min(H, Math.ceil((q.y + R) / CELL_FT) - oy);
    for (let j = j0 - (j0 % step); j < j1; j += step) for (let i = i0 - (i0 % step); i < i1; i += step) { const c = j * W + i, r = roomOf[c], x = (i + ox + 0.5 * step) * CELL_FT, y = (j + oy + 0.5 * step) * CELL_FT, v = fcAt(q, x, y, z); if (v < 0.01) continue; if (rooms && !rooms.has(r)) continue; if (!(r >= 0 && r === q.room && plain[r]) && !sees(my, q.x, q.y, x, y)) continue; E[c] += v; }
  }
  if (step > 1) for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const c = j * W + i, k = (j - (j % 2)) * W + i - (i % 2); if (c !== k) E[c] = E[k]; }
  for (const rm of A.rooms) {
    if (rm.open || rm.out || (rooms && !rooms.has(rm.id))) continue; const mine = S.filter((q) => q.room === rm.id), sf = rm.cells.length * CELL_FT * CELL_FT; let edge = 0; for (const c of rm.cells) { const i = c % W, j = (c / W) | 0; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = i + a, y = j + b; if (x < 0 || y < 0 || x >= W || y >= H || roomOf[y * W + x] !== rm.id) edge += CELL_FT; } }
    const back = bounced({ down: mine.reduce((a, q) => a + q.down, 0), up: mine.reduce((a, q) => a + q.up, 0), floor: sf, walls: edge * height }); let sum = 0, low = Infinity, high = 0; const byWall = (c) => { const i = c % W, j = (c / W) | 0; return i === rm.minI || i === rm.maxI || j === rm.minJ || j === rm.maxJ; };
    for (const c of rm.cells) { const v = (E[c] += back); sum += v; if (v > high) high = v; if (v < low && !byWall(c)) low = v; }
    const L = new Map(mine.map((q) => [q.id, 1])), aim = aimOf(rm), lamps = A.furn.filter((p) => L.has(p.f.id)), full = lamps.map((p) => lampOf(p.f, p.win)); out.set(rm.id, { fc: rm.cells.length ? sum / rm.cells.length : 0, low: Number.isFinite(low) ? low : 0, high, back, sf, n: lamps.length, lm: full.reduce((a, l) => a + l.lm, 0), w: full.reduce((a, l) => a + l.w, 0), aim: aim.fc, book: aim.book });
  }
  return { step, E, rooms: out, sources: S, plane };
}
// What the room sends back, the same everywhere in it: light that falls on floor, walls and ceiling loses a part each time. Half of what shines down is taken to meet the floor, half the walls
export function bounced({ down, up, floor, walls }) { const R = RULES.lightBack, all = floor * 2 + walls, mean = (floor * (R.ceiling + R.floor) + walls * R.wall) / all, first = down * (R.floor + R.wall) / 2 + up * R.ceiling; return first / (all * (1 - mean)); }
// what a room is meant to have. A person may say it (rooms[].fc)
export function aimOf(rm) {
  const own = rm.said?.fc, V = RULES.litRooms.value, name = `${rm.given || ''} ${rm.name || ''}`, tag = rm.tag || '', bath = /bath|Powder|Toilet|Washroom/i.test(tag), hit = Object.keys(V).filter((k) => k !== 'bath').find((k) => tag.startsWith(k)) , named = tag === 'Hall' || !hit ? Object.keys(V).find((k) => new RegExp(`\\b${k}\\b`, 'i').test(name)) : null;
  const q = /Kitchen/.test(tag) ? V.Kitchen : bath || (named === 'bath') ? V.bath : V[named] || V[hit] || null; return { fc: own ?? q?.fc ?? RULES.litRooms.rest, book: q?.book || '', own: own != null };
}
// The average by the lumen method: lumens on the plane over its area. cu: how much of a lamp's light gets there. What Revit and hand calculation use (docs/lighting.md)
export const lumenMethod = ({ lm, llf, cu, sf }) => (lm * llf * cu) / sf, cavity = ({ h, edge, sf }) => (2.5 * h * edge) / sf;
