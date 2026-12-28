// layout.js: lights and switches laid out for a room (2026-12-27). It only offers: every function gives { ops, say, ids } or { no: why }, and nothing is placed until a person takes it.
import { isOpen } from '../pattern.js';
import { RULES, CELL_FT, CELL_IN } from '../rules.js';
import { rid, applyOp, cloneState } from '../model.js';
import { place } from '../catalog.js';
import { centerline, closest, floorOf, shellWalls, wallT } from '../walls.js';
import { inPoly } from '../stairs.js';
import { goodOf } from '../goods.js';
import { fmtIn } from '../units.js';
import { seat } from '../sits.js';
import { SWITCH, isLamp, isSwitch, midOf, wired, legsOf, legsUsed, nextLeg } from './lamps.js';
import { lightOf, aimOf } from './calc.js';

const tidy = (v) => Math.round(v * 1e4) / 1e4, cellOf = (A, x, y) => { const i = Math.floor(x) - (A.ox || 0), j = Math.floor(y) - (A.oy || 0); return i >= 0 && j >= 0 && i < A.W && j < A.H ? A.roomOf[j * A.W + i] : -1; };
export const roomAt = (A, x, y) => A.rooms[cellOf(A, x, y)] || null;
// a piece with its middle at a point
function put(sym, [w, d, h], mid, rot = 0, more = {}) { const W = rot % 2 ? d : w, D = rot % 2 ? w : d, id = rid('f'); return { t: 'addFurn', id, type: 'block', sym, name: goodOf(sym).n, w, d, h, rot, x: tidy(mid[0] - W / 12), y: tidy(mid[1] - D / 12), ...more }; }
// the plan with these steps taken, worked out only as far as light needs it
function tried(s, A, ops) { const t = cloneState(s); for (const o of ops) applyOp(t, structuredClone(o)); const had = new Set(A.furn.map((p) => p.f.id)), more = Object.values(t.furn).filter((f) => !had.has(f.id)).map((f) => { const p = { f, ...place(f) }; seat(p, A.tops || [], A.clearAt || (s.clearH ?? 96)); p.room = roomAt(A, ...midOf(p)); return p; }); return { t, A: Object.create(A, { furn: { value: [...A.furn, ...more] } }) }; }
export const fcWith = (s, A, rm, ops) => { const q = tried(s, A, ops); return lightOf(q.t, q.A, { rooms: new Set([rm.id]) }).rooms.get(rm.id); };
const letter = (s, S, own) => own || nextLeg(legsUsed(s, S.id, S.others)), count = (n, t) => `${n} ${t}${n === 1 ? '' : 's'}`;

// ---------- downlights at an even distance ----------
// what the walls of a room leave free: their inner faces round the box of the room, cells
function insideOf(s, A, rm) { const b = [rm.minI + A.ox, rm.minJ + A.oy, rm.maxI + 1 + A.ox, rm.maxJ + 1 + A.oy], t = 0.4; return { x0: b[0] + t, y0: b[1] + t, x1: b[2] - t, y1: b[3] - t }; }
// where they go: rows along both ways, half a distance from the walls, only where the room is, clear of tall closets and of lights that hang there already. apart: feet
export function spots(s, A, rm, apart) {
  const B = insideOf(s, A, rm), W = (B.x1 - B.x0) * CELL_FT, H = (B.y1 - B.y0) * CELL_FT, nx = Math.max(1, Math.round(W / apart)), ny = Math.max(1, Math.round(H / apart)), px = (B.x1 - B.x0) / nx, py = (B.y1 - B.y0) / ny, out = [];
  const tall = A.cases.filter((c) => !c.c.hide && (c.c.z || 0) + (c.c.h || 0) > 78 && c.Q.outline?.length > 2), up = A.furn.filter((p) => p.sits === 'ceiling' && !p.f.hide), inR = (x, y) => cellOf(A, x, y) === rm.id;
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const x = B.x0 + (i + 0.5) * px, y = B.y0 + (j + 0.5) * py; if (![[0, 0], [1.4, 0], [-1.4, 0], [0, 1.4], [0, -1.4]].every(([a, b]) => inR(x + a, y + b)) && !(inR(x, y) && (nx === 1 || ny === 1))) continue; if (!inR(x, y)) continue; if (tall.some((c) => inPoly([x, y], c.Q.outline)) || up.some((p) => Math.hypot(midOf(p)[0] - x, midOf(p)[1] - y) < 2 + Math.max(p.win, p.din) / 12)) continue; out.push([tidy(x), tidy(y)]); }
  return { at: out, nx, ny, apart: [px * CELL_FT, py * CELL_FT] };
}
// apart: feet between them, or null: the widest that still gives the room its light, from half the ceiling's height up to all of it
export function gridOps(s, A, rm, { apart = null, sym = 'light_can', S = {}, light = null } = {}) {
  if (!rm || rm.open || rm.out) return { no: 'Tap a room first' }; const g = goodOf(sym), size = g.sizes[0].slice(1), h = (s.clearH ?? 96) / 12, leg = letter(s, S, null), aim = aimOf(rm).fc;
  const make = (d) => { const q = spots(s, A, rm, d); return { ...q, d, ops: q.at.map((m) => put(sym, size, m, 0, { leg, ...(light ? { light } : {}) })) }; }; let q = null;
  if (apart != null) q = make(apart); else for (const k of [1, 0.9, 0.8, 0.7, 0.6, RULES.canSpacing.value]) { const t = make(Math.max(3, h * k)); if (!t.ops.length) continue; q = t; if (fcWith(s, A, rm, t.ops).fc >= aim) break; }
  if (!q?.ops.length) return { no: `No room for a row of downlights in ${rm.name}` }; const fc = fcWith(s, A, rm, q.ops).fc, a = q.apart.map((v) => fmtIn(Math.round(v * 12))), far = q.nx > 1 && q.ny > 1 ? (Math.abs(q.apart[0] - q.apart[1]) < 0.1 ? a[0] : `${a[0]} by ${a[1]}`) : q.nx > 1 ? a[0] : q.ny > 1 ? a[1] : null;
  return { ops: q.ops, ids: q.ops.map((o) => o.id), apart: q.nx > 1 || q.ny > 1 ? Math.max(q.nx > 1 ? q.apart[0] : 0, q.ny > 1 ? q.apart[1] : 0) : q.d, fc, aim, label: `${count(q.ops.length, 'downlight')} in ${rm.name}`, say: `${rm.name}: ${count(q.ops.length, 'downlight')}${far ? `, ${far} apart` : ''}. About ${sig(fc)} fc, aim ${aim}` };
}
export const sig = (v) => (v >= 10 ? Math.round(v) : Math.round(v * 10) / 10);
// ---------- pendants over an island or a table ----------
const isIsland = (p) => /island/.test(p.f.sym || '') || p.art?.[0] === 'island' || /island/i.test(p.f.name || ''), isTable = (p) => /Dining/.test(goodOf(p.f.sym)?.kind || '') || p.def.tag === 'dining' || /^dine_/.test(p.f.sym || '');
export function islandsOf(s, A, rm = null) {      // [{ id, x, y, w, h (cells), top (inches), name }]: islands first, then tables
  const L = A.furn.filter((p) => !p.f.hide && (!rm || p.room === rm)), box = (p, name) => ({ id: p.f.id, name, ...p.draw, top: p.def.h > 44 ? 36 : p.def.h }), out = L.filter(isIsland).map((p) => box(p, 'the island'));
  for (const c of A.cases) { if (c.c.hide || c.c.kind !== 'base' || (c.c.z || 0) > 6 || c.Q.n !== 1 || !c.Q.outline?.length) continue; const X = c.Q.outline.map((q) => q[0]), Y = c.Q.outline.map((q) => q[1]), b = { x: Math.min(...X), y: Math.min(...Y), w: Math.max(...X) - Math.min(...X), h: Math.max(...Y) - Math.min(...Y) }; const r = roomAt(A, b.x + b.w / 2, b.y + b.h / 2); if (rm && r !== rm) continue; const lines = [...(s.shell?.open ? [] : shellWalls(s.shell)), ...Object.values(floorOf(s).walls)]; if ([[0, 0], [1, 0], [1, 1], [0, 1], [0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]].some(([u, v]) => lines.some((w) => closest(centerline(w), [b.x + b.w * u, b.y + b.h * v]).d < wallT(w) / 2 + 2))) continue; out.push({ id: c.id, name: 'the island', ...b, top: (c.c.z || 0) + c.c.h }); }
  return [...out, ...L.filter((p) => isTable(p) && !isIsland(p)).map((p) => ({ ...box(p, 'the table'), top: 30, table: true }))];
}
export function islandOps(s, A, rm, { S = {}, sym = null, over = null, picked = null } = {}) {
  const all = islandsOf(s, A, rm), T = all.find((q) => q.id === picked) || all[0]; if (!T) return { no: `${rm ? rm.name : 'This level'} has no island and no table` };
  const long = Math.max(T.w, T.h) * CELL_IN, across = T.w >= T.h, clear = s.clearH ?? 96, g = goodOf(sym || (T.table ? 'lamp_pendant_linear' : 'lamp_pendant_dome')), leg = letter(s, S, null), low = T.top + (over ?? RULES.islandLight.value), size = g.sizes[0].slice(1), round = T.table && long < 60, n = T.table ? 1 : Math.max(1, Math.min(4, Math.round(long / (RULES.islandLight.apart + size[0] * 0.4)))), G = round ? goodOf('lamp_pendant_drum') : g, Z = G.sizes[0].slice(1);
  if (clear - low < 6) return { no: 'The ceiling is too low for a pendant here' }; if (T.table && !round) { const w = Math.min(long * 0.66, ...[long * 0.66]); Z[0] = Math.max(24, Math.round(w / 6) * 6); }
  const ops = Array.from({ length: n }, (_, i) => { const t = (i + 0.5) / n, m = [T.x + (across ? T.w * t : T.w / 2), T.y + (across ? T.h / 2 : T.h * t)]; return put(G.id, [Z[0], Z[1], tidy(clear - low)], m, across ? 0 : 1, { leg }); });
  return { ops, ids: ops.map((o) => o.id), label: `${count(n, 'pendant')} over ${T.name}`, say: `${n === 1 ? 'A pendant' : `${n} pendants ${fmtIn(Math.round(long / n))} apart`} over ${T.name}, ${fmtIn(low - T.top)} above its top`, over: low - T.top };
}
// ---------- beside a mirror, or over it ----------
const isMirror = (p) => /^mirror_(round|arched|cabinet)/.test(p.f.sym || '') || (/mirror/i.test(p.f.name || '') && p.sits === 'wall'), isBasin = (p) => /vanity|sink_(double|pedestal|vessel|single|round|oval)|^basin/.test(p.f.sym || p.f.type || '') || p.def.tag === 'vanity' || p.def.tag === 'sink';
const outOf = [[0, 1], [-1, 0], [0, -1], [1, 0]], alongOf = [[1, 0], [0, 1], [-1, 0], [0, -1]];
export function mirrorOps(s, A, rm, { S = {} } = {}) {
  if (!rm) return { no: 'Tap a room first' }; const leg = letter(s, S, null), clear = s.clearH ?? 96, mine = A.furn.filter((p) => p.room === rm && !p.f.hide), M = mine.filter(isMirror), basins = mine.filter(isBasin), ops = []; let side = 0, over = 0, window_ = 0;
  const wallAt = (m, r) => { const q = outOf[r], b = [m[0] - q[0] * 0.9, m[1] - q[1] * 0.9]; return [...(s.shell?.open ? [] : shellWalls(s.shell)), ...Object.values(floorOf(s).walls)].some((w) => closest(centerline(w), b).d < wallT(w) / 2 + 0.4); };
  const T = M.length ? M : basins; if (!T.length) return { no: `${rm.name} has no mirror and no basin` };
  for (const p of T) {
    const r = ((p.rot % 4) + 4) % 4, u = alongOf[r], o = outOf[r], c = midOf(p), back = [c[0] - (o[0] * p.din) / 12, c[1] - (o[1] * p.din) / 12], C = goodOf('lamp_sconce_shade').sizes[0].slice(1), half = Math.max(p.win / 2 + C[0] / 2 + 3, RULES.mirrorLight.apart / 2), out = M.length ? null : p;
    // a sconce each side where there is wall and nothing else hangs; between two mirrors one sconce serves both
    const spot = (k) => { const e = [back[0] + (u[0] * half * k) / 6, back[1] + (u[1] * half * k) / 6]; return { e, m: [e[0] + (o[0] * C[1]) / 12, e[1] + (o[1] * C[1]) / 12] }; }, two = [spot(-1), spot(1)], z = RULES.mirrorLight.value - C[2] / 2, glass = (e, w, z0, z1) => (A.wins || []).some((q) => q.P && q.fill !== 'none' && q.valid !== false && (q.sill ?? 30) < z1 && (q.head ?? 84) > z0 && [-1, 0, 1].some((k) => closest(q.P, [e[0] + (u[0] * k * w) / 12, e[1] + (u[1] * k * w) / 12]).d < 0.9)), clearOf = (e) => !glass(e, C[0], z, z + C[2]) && [-1, 0, 1].every((k) => { const q = [e[0] + (u[0] * k * C[0]) / 12 + o[0] * 0.3, e[1] + (u[1] * k * C[0]) / 12 + o[1] * 0.3]; return ![...(s.shell?.open ? [] : shellWalls(s.shell)), ...Object.values(floorOf(s).walls)].some((w) => closest(centerline(w), q).d < wallT(w) / 2); }), free = ({ m, e }) => cellOf(A, m[0] + o[0] * 0.5, m[1] + o[1] * 0.5) === rm.id && wallAt(m, r) && clearOf(e) && !mine.some((q) => q !== p && q.sits !== 'ceiling' && (q.z || 0) + q.def.h > z && (q.z || 0) < z + C[2] && Math.abs(midOf(q)[0] - m[0]) < q.draw.w / 2 + 0.6 && Math.abs(midOf(q)[1] - m[1]) < q.draw.h / 2 + 0.6);
    const had = (q) => ops.some((a) => { const m = [a.x + (a.rot % 2 ? a.d : a.w) / 12, a.y + (a.rot % 2 ? a.w : a.d) / 12]; return Math.hypot(m[0] - q.m[0], m[1] - q.m[1]) < 1.6; });
    if (!out && two.every((q) => free(q) || had(q))) { for (const q of two) if (!had(q)) { ops.push(put('lamp_sconce_shade', C, q.m, r, { leg, z: tidy(z) })); side++; } continue; }
    const Bz = goodOf('light_bar').sizes, top = out ? 75 : (p.z || 0) + p.def.h, best = Bz.map((q) => q.slice(1)).filter((q) => q[0] <= Math.max(18, p.win)).sort((a, b) => b[0] - a[0])[0] || Bz[2].slice(1), zz = Math.min(clear - best[2] - 4, top + 3), m = [back[0] + (o[0] * best[1]) / 12, back[1] + (o[1] * best[1]) / 12]; if (zz < top - 0.5 && !out) continue; if (!wallAt(m, r)) continue; if (glass(back, best[0], zz, zz + best[2])) { window_++; continue; } ops.push(put('light_bar', best, m, r, { leg, z: tidy(zz) })); over++;
  }
  if (!ops.length) return { no: window_ ? `A window is where the light over the mirror would go in ${rm.name}` : `No wall is free beside the mirror in ${rm.name}` };
  return { ops, ids: ops.map((o) => o.id), label: `Lights at the mirror in ${rm.name}`, say: `${rm.name}: ${[side && `${count(side, 'sconce')} beside the mirror, their middle ${fmtIn(RULES.mirrorLight.value)} up`, over && `${count(over, 'bar')} over the ${M.length ? 'mirror' : 'basin'}`].filter(Boolean).join(' and ')}` };
}
// ---------- the switch at the door ----------
// the place on the wall beside a door where the hand falls: past the side the handle is on, inside the room. n: how many side by side. [{ m, rot }] or null
export function besideDoor(s, A, rm, g, n = 1) {
  const w = floorOf(s).walls[g.wall]; if (!w || !g.P) return null; const a = g.P[0], b = g.P[g.P.length - 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; if (Math.abs(u[0]) > 1e-3 && Math.abs(u[1]) > 1e-3) return null;      // pieces turn in quarters: square walls only
  const mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], nn = [-u[1], u[0]], side = [1, -1].find((k) => cellOf(A, mid[0] + nn[0] * k * 1.1, mid[1] + nn[1] * k * 1.1) === rm.id); if (!side) return null; const o = [nn[0] * side, nn[1] * side], rot = outOf.findIndex((q) => Math.abs(q[0] - o[0]) < 0.01 && Math.abs(q[1] - o[1]) < 0.01), Z = goodOf(SWITCH).sizes[0].slice(1);
  const at = g.hingeP && Math.hypot(g.hingeP[0] - a[0], g.hingeP[1] - a[1]) < Math.hypot(g.hingeP[0] - b[0], g.hingeP[1] - b[1]) ? [1, -1] : [-1, 1], walls = [...(s.shell?.open ? [] : shellWalls(s.shell)), ...Object.values(floorOf(s).walls)], z = RULES.switchAt.value - Z[2] / 2, onStair = (m, n) => [...(A.stairs || []).flatMap((q) => (q.steps?.[0]?.poly ? q.steps.filter((x) => x.top < 60).map((x) => x.poly) : [q.outline])), ...(A.stairsIn || []).flatMap((q) => q.wells || [q.outline])].some((R) => R?.length > 2 && [0, 1.2, 2.4].some((k) => inPoly([m[0] + n[0] * k, m[1] + n[1] * k], R)));      // nobody reaches for a switch over the steps; under the high end of a stair one may stand
  for (const k of at) {      // the side of the handle first, beside the door or round the corner; then the other, which an open door hides
  if (!(g.how === 'pocket' || g.how === 'barn') || !(g.twin || (k > 0 ? 1 : 0) === (g.hinge ? 1 : 0))) for (const back of [0, 1]) {      // not where the leaf slides into the wall or along it: no box fits there
    const e = k > 0 ? b : a, out = []; for (let i = 0; i < n; i++) { const off = (RULES.switchAt.door + Z[0] / 2 + i * RULES.switchAt.apart + back * 8) / 6, f = [e[0] + u[0] * k * off, e[1] + u[1] * k * off], m = [f[0] + o[0] * (wallT(w) / 2 + Z[1] / 12), f[1] + o[1] * (wallT(w) / 2 + Z[1] / 12)]; out.push({ m, rot, f }); }
    const ok = out.every(({ m, f }) => !onStair(m, o) && cellOf(A, m[0] + o[0] * 0.5, m[1] + o[1] * 0.5) === rm.id && walls.some((q) => closest(centerline(q), f).d < 0.1) && !walls.some((q) => q !== w && closest(centerline(q), m).d < wallT(q) / 2 + 0.2) && ![...A.doors, ...(A.wins || []).filter((q) => (q.sill ?? 30) < z + Z[2] && (q.head ?? 84) > z)].some((q) => q !== g && q.P && q.wall === g.wall && closest(q.P, f).d < 0.25) && !A.furn.some((q) => !q.f.hide && !q.flat && (q.z || 0) < z + Z[2] && (q.z || 0) + q.def.h > z && m[0] > q.draw.x - 0.1 && m[0] < q.draw.x + q.draw.w + 0.1 && m[1] > q.draw.y - 0.1 && m[1] < q.draw.y + q.draw.h + 0.1) && !A.cases.some((c) => !c.c.hide && (c.c.z || 0) < z + Z[2] && (c.c.z || 0) + c.c.h > z && c.Q.outline?.length > 2 && inPoly(m, c.Q.outline)));
    if (ok) return out;
  }
  // no room beside the door: round the corner, on the wall that comes at it square, where the handle side ends in a corner
  for (const back of [0, 1]) {
    const e = k > 0 ? b : a, dir = [u[0] * k, u[1] * k], q0 = [e[0] + o[0] * (wallT(w) / 2 + 0.7), e[1] + o[1] * (wallT(w) / 2 + 0.7)]; let near = null;
    for (const q of walls) { if (q === w) continue; for (let t = 0; t < 3; t += 0.1) if (closest(centerline(q), [q0[0] + dir[0] * t, q0[1] + dir[1] * t]).d < wallT(q) / 2 + 0.05) { if (!near || t < near.t) near = { t, q }; break; } } if (!near) continue;
    const R = outOf.findIndex((q) => Math.abs(q[0] + dir[0]) < 0.01 && Math.abs(q[1] + dir[1]) < 0.01), C = centerline(near.q), H = Math.hypot(C[C.length - 1][0] - C[0][0], C[C.length - 1][1] - C[0][1]) || 1; if (C.length > 2 || Math.abs((C[1][0] - C[0][0]) * dir[0] + (C[1][1] - C[0][1]) * dir[1]) / H > 0.01) continue;
    const to = (C[0][0] - e[0]) * dir[0] + (C[0][1] - e[1]) * dir[1] - wallT(near.q) / 2, out = []; for (let i = 0; i < n; i++) { const up = wallT(w) / 2 + (6 + i * RULES.switchAt.apart + back * 8) / 6, f = [e[0] + dir[0] * to + o[0] * up, e[1] + dir[1] * to + o[1] * up]; out.push({ m: [f[0] - (dir[0] * Z[1]) / 12, f[1] - (dir[1] * Z[1]) / 12], rot: R, f }); }
    const ok = out.every(({ m, f }) => !onStair(m, [-dir[0], -dir[1]]) && cellOf(A, m[0] - dir[0] * 0.5, m[1] - dir[1] * 0.5) === rm.id && closest(C, f).d < wallT(near.q) / 2 + 0.05 && !walls.some((q) => q !== near.q && closest(centerline(q), m).d < wallT(q) / 2 + 0.2) && ![...A.doors, ...(A.wins || []).filter((q) => (q.sill ?? 30) < z + Z[2] && (q.head ?? 84) > z)].some((q) => q.P && q.wall === near.q.id && closest(q.P, f).d < wallT(near.q) / 2 + 0.3) && !A.furn.some((q) => !q.f.hide && !q.flat && (q.z || 0) < z + Z[2] && (q.z || 0) + q.def.h > z && m[0] > q.draw.x - 0.25 && m[0] < q.draw.x + q.draw.w + 0.25 && m[1] > q.draw.y - 0.25 && m[1] < q.draw.y + q.draw.h + 0.25) && !A.cases.some((c) => !c.c.hide && (c.c.z || 0) < z + Z[2] && (c.c.z || 0) + c.c.h > z && c.Q.outline?.length > 2 && inPoly(m, c.Q.outline)));
    if (ok) return out;
  }
  } return null;
}
// the doors and open ways into a room, the one people come through first: from outside, a hall or the largest room beyond
export function doorsInto(A, rm) {
  const side = (g) => { if (!g.P || g.entry || g.valid === false) return null; const a = g.P[0], b = g.P[g.P.length - 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, n = [-(b[1] - a[1]) / L, (b[0] - a[0]) / L], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], q = [1, -1].map((k) => cellOf(A, m[0] + n[0] * k * 1.1, m[1] + n[1] * k * 1.1)); return q.includes(rm.id) ? { g, m, to: A.rooms[q.find((r) => r !== rm.id)] || null } : null; }, rank = (q) => (/Hall|Corridor|Entry|Foyer|Living/.test(q.to?.tag || '') ? 0 : !q.to ? 1 : /Closet|Storage|Pantry|Bath|Shower|bath/.test(q.to.tag) ? 3 : 2);
  return [...A.doors, ...(A.wins || []).filter((g) => isOpen(g) && !(g.sill > 0.5))].map(side).filter(Boolean).map((q) => ({ ...q, rank: rank(q) })).sort((a, b) => a.rank - b.rank || (b.to?.span || 0) - (a.to?.span || 0));
}
// one switch for every leg of the room that has none, at the door nearest to its lights; the lights outside a door are switched inside it. both: at the second way in as well
export function switchOps(s, A, rm, { S = {}, both = false } = {}) {
  if (!rm) return { no: 'Tap a room first' }; const L = legsOf(s, S.id ?? null, S.others || []), D = doorsInto(A, rm), out = both ? [] : D.filter((d) => !d.to || d.to.out), my = A.furn.filter((p) => isLamp(p.f) && !p.f.hide && wired(p.f) && (p.room === rm || ((!p.room || p.room.out) && out.some((d) => Math.hypot(midOf(p)[0] - d.m[0], midOf(p)[1] - d.m[1]) < 14)))), here = new Set(my.map((p) => p.f.id)); if (!here.size) return { no: `${rm.name} has no light to switch yet` };
  const loose = A.furn.filter((p) => here.has(p.f.id) && !p.f.leg), mine = [...L.values()].filter((q) => q.lamps.some((f) => here.has(f.id))), bare = mine.filter((q) => !q.switches.length && !q.away.length); if (!D.length) return { no: `${rm.name} has no door yet` };
  const ops = [], fresh = loose.length ? nextLeg(legsUsed(s, S.id, S.others)) : null; for (const p of loose) ops.push({ t: 'setFurn', id: p.f.id, type: p.f.type, set: { leg: fresh } }); let legs = [...bare.map((q) => q.leg), ...(fresh ? [fresh] : [])], doors = D.slice(0, 1);
  if (both || !legs.length) { doors = legs.length ? D.slice(0, 2) : D.filter((d) => !A.furn.some((p) => isSwitch(p.f) && Math.hypot(midOf(p)[0] - d.m[0], midOf(p)[1] - d.m[1]) < 6)).slice(0, 1); if (!legs.length) legs = mine.map((q) => q.leg); if (!doors.length) return { no: `Every light in ${rm.name} has its switch` }; }
  const Z = goodOf(SWITCH).sizes[0].slice(1), z = tidy(RULES.switchAt.value - Z[2] / 2); let n = 0, used = 0; const main = D.filter((d) => d.rank === D[0].rank || d.rank < 3), plan = new Map();
  // which letters at which door. At both: all of them at each
  if (both || doors[0] !== D[0]) for (const d of doors) plan.set(d, legs); else for (const leg of legs) { const M = my.filter((p) => (p.f.leg || fresh) === leg).map(midOf), c = [0, 1].map((k) => M.reduce((a, m) => a + m[k], 0) / M.length), far = (d) => Math.hypot(d.m[0] - c[0], d.m[1] - c[1]) - (d === D[0] ? 6 : 0), d = main.reduce((a, b) => (far(b) < far(a) ? b : a)); (plan.get(d) || plan.set(d, []).get(d)).push(leg); }
  // whoever comes in has a light: if nothing fell to the main door, the group with the most lights goes there. A hall has no main door: one comes into it from everywhere
  if (!both && !/Hall|Corridor/.test(rm.tag || '') && doors[0] === D[0] && !plan.has(D[0])) { const size = (l) => my.filter((p) => (p.f.leg || fresh) === l).length, l = legs.reduce((a, b) => (size(b) > size(a) ? b : a)), d = [...plan].find(([, L]) => L.includes(l))[0], rest = plan.get(d).filter((q) => q !== l); if (rest.length) plan.set(d, rest); else plan.delete(d); plan.set(D[0], [l]); }
  // no wall free inside that door, as in a small bath with a pocket door: at another door as good as it, else outside it, on the way in; only then at the door of a closet
  let outer = 0; const away = (d) => (d.to && !d.to.out ? besideDoor(s, A, d.to, d.g, plan.get(d)?.length || 1) : null);
  for (const [d, set] of plan) for (const q of [d, ...D.filter((x) => x !== d && !plan.has(x) && x.rank === d.rank), null, ...D.filter((x) => !plan.has(x) && x.rank !== d.rank)]) { const P = q ? besideDoor(s, A, rm, q.g, set.length) : away(d); if (!P) continue; if (!q) outer++; P.forEach((p, i) => { ops.push(put(SWITCH, Z, p.m, p.rot, { leg: set[i], z })); n++; }); used++; break; }
  if (!n) for (const d of D) { const P = d.to && !d.to.out && besideDoor(s, A, d.to, d.g, legs.length); if (!P) continue; P.forEach((p, i) => { ops.push(put(SWITCH, Z, p.m, p.rot, { leg: legs[i], z })); n++; }); used = outer = 1; break; }
  if (!n) return { no: `No wall is free beside the door of ${rm.name}` };
  return { ops, ids: ops.filter((o) => o.t === 'addFurn').map((o) => o.id), label: `${count(n, 'switch').replace(/switchs$/, 'switches')} in ${rm.name}`, say: `${rm.name}: ${n === 1 ? 'a switch' : `${n} switches`} ${outer && outer === used ? 'outside its door, as no wall inside is free' : used > 1 ? (both ? 'at both doors' : `at ${used} doors, each by the one nearest to its lights`) : 'at the door'}, ${fmtIn(RULES.switchAt.value)} up` };
}
