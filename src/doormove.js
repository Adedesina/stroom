// A garage door on its way (2026-12-26): where its leaf is when it is t open (0 shut, 1 all the way), and what it touches there. How far a door stands open is a way
// of looking, like the hour of the sun: it is no part of the drawing, is not saved, and undo does not know it. The section, IFC and the checks have every door shut.
// What it touches is shown and said. Nothing stops the door, and nothing is moved.
import { RULES } from './rules.js';
import { CELL_IN, wallHs } from './walls.js';
import { solidOf, BOX_T, overlapDepth } from './stairs.js';
import { slideLeaf, slideLaths } from './sidedoor.js';
import { footOfMember } from './framing.js';
import { frameOf } from './structure.js';
import { footOf } from './carve.js';
import { solidOf as shapeOf, boxOf } from './solids.js';

const open = new Map(), GRAZE = 0.02, add = (p, q, k) => [p[0] + q[0] * k, p[1] + q[1] * k];
export const openOf = (id) => open.get(id) || 0;
export const setOpen = (id, t) => { t = Math.max(0, Math.min(1, t)); if (t > 0) open.set(id, t); else open.delete(id); return t; };
// a side-sliding door with too little wall goes no further than its wall
export const mostOpen = (g) => (g.slide ? Math.max(0, 1 - g.slide.short / (g.slide.shut || 1)) : 1);

// The leaf seen from its side, in inches: pieces from their lower end to their upper end, [into the garage from the inside of the wall, up from the floor], and how thick it is
export function profile(g, t) {
  const D = RULES.garageDrawn, H = g.head;
  if (g.up === 'sectional') {      // the middle of the sections: up, round the bend of the track, and back under the ceiling
    const d = 0.5 + D.leaf / 2, R = RULES.garageSectional.radius, r = R - D.leaf / 2, z = H - 2, bend = (Math.PI * r) / 2, n = Math.max(3, Math.ceil(H / D.section)), h = H / n;
    const at = (s) => { if (s <= z) return [d, s]; if (s <= z + bend) { const q = (s - z) / r; return [d + r - r * Math.cos(q), z + r * Math.sin(q)]; } return [d + r + s - z - bend, z + r]; };
    // the sections are stiff: each hinge rides in the track, a section's height from the one below it, so a section cuts the corner
    const S = [t * H], far = (a, b) => { const p = at(a), q = at(b); return Math.hypot(q[0] - p[0], q[1] - p[1]); }; for (let i = 0; i < n; i++) { let a = S[i] + h, b = S[i] + 2 * h; if (far(S[i], a) < h - 1e-9) for (let k = 0; k < 40; k++) { const m = (a + b) / 2; if (far(S[i], m) < h) a = m; else b = m; } S.push(a); }
    const J = S.map(at), cut = (p, q, e) => [p[0] + ((q[0] - p[0]) * e) / h, p[1] + ((q[1] - p[1]) * e) / h]; return { half: D.leaf / 2, lap: 0, seg: Array.from({ length: n }, (_, i) => [i ? cut(J[i], J[i + 1], 0.125) : J[i], cut(J[i + 1], J[i], 0.125)]) };
  }
  if (g.up === 'rollup') return { half: D.curtain / 2, lap: 2, seg: [[[1 + D.curtain / 2, t * H], [1 + D.curtain / 2, H + 2 + g.need.r]]] };
  // swing-up: its top runs back along the track while its foot swings out, furthest half way, and comes in again
  const q = (t * Math.PI) / 2, d = 0.25 + D.leaf / 2, out = Math.min(H * Math.sin(q), (g.t * CELL_IN + g.need.out) * Math.sin(Math.PI * t)); return { half: D.leaf / 2, lap: D.lap, seg: [[[d - out, H - H * Math.cos(q)], [d - out + H * Math.sin(q), H]]] };
}
const place = (g, a, d) => add(add(g.A0, g.u, a / CELL_IN), g.inn, g.off + d / CELL_IN);
const corners = ([[d0, z0], [d1, z1]], half) => { const l = Math.hypot(d1 - d0, z1 - z0) || 1, m = [(-(z1 - z0) / l) * half, ((d1 - d0) / l) * half]; return [[d0 + m[0], z0 + m[1]], [d0 - m[0], z0 - m[1]], [d1 - m[0], z1 - m[1]], [d1 + m[0], z1 + m[1]]]; };
// its solid parts there, closed. top: nothing above this height
export function leafMesh(g, t, { top = null, lath } = {}) {
  if (g.slide) return slideLaths(g, t * g.slide.shut, { top, lath }); const { half, lap, seg } = profile(g, t), cap = top ?? Infinity;
  return seg.flatMap((s) => { if (g.up === 'rollup' && s[1][1] > cap && s[0][1] < cap) s = [s[0], [s[1][0], cap]]; const c = corners(s, half); if (Math.max(...c.map((q) => q[1])) > cap + 1e-6) return []; return [solidOf({ v: [-lap, g.W + lap].flatMap((a) => c.map(([d, z]) => [...place(g, a, d), z])), t: BOX_T, part: 'leaf' })]; });
}
// The room it takes there, in short pieces: { ring, z } with ring in plan cells and z the lowest and highest inch
export function leafRoom(g, t) {
  if (g.slide) return slideLeaf(g, t * g.slide.shut).map((ring) => ({ ring, z: [0, g.head] })); const { half, lap, seg } = profile(g, t), out = [];
  for (const [p, q] of seg) { const n = Math.max(1, Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]) / RULES.garageMove.piece)), at = (k) => [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k];
    for (let i = 0; i < n; i++) { const c = corners([at(i / n), at((i + 1) / n)], half), d = c.map((k) => k[0]), z = c.map((k) => k[1]), a = Math.min(...d), b = Math.max(...d); out.push({ ring: [place(g, -lap, a), place(g, g.W + lap, a), place(g, g.W + lap, b), place(g, -lap, b)], z: [Math.min(...z), Math.max(...z)] }); } }
  return out;
}
// Everything a door could touch on its level: { id, name, rings, z }. rings null: it lies over all of the floor
export function inTheWay(s, A, g) {
  const w = s.walls[g.wall], ceil = s.clearH ?? w?.height ?? null, out = [], put = (id, name, rings, z0, z1, own) => { if (rings?.length && z1 - z0 > 0.1) out.push({ id, name, rings, z: [z0, z1], own }); };
  if (ceil != null) out.push({ id: 'ceiling', name: 'The ceiling', rings: null, z: [ceil, Infinity] });
  for (const p of A.furn || []) if (!p.flat && !p.f.hide) put(p.f.id, p.def.name, [[[p.fp.x, p.fp.y], [p.fp.x + p.fp.w, p.fp.y], [p.fp.x + p.fp.w, p.fp.y + p.fp.h], [p.fp.x, p.fp.y + p.fp.h]]], 0, p.def.h);
  for (const p of A.cases || []) if (!p.c.hide && !p.Q.say) put(p.id, p.def.name, p.Q.built, p.c.z || 0, p.def.h);
  for (const x of A.geo.walls.values()) if (x.id !== g.wall && s.walls[x.id]) put(x.id, 'A wall', x.rings, 0, wallHs(s, s.walls[x.id]) ?? ceil ?? Infinity);
  const F = frameOf(s); for (const id of Object.keys(s.columns || {})) { const c = F.col(id), r = footOfMember(s, id)[0]; if (r?.length > 2) put(id, 'A column', [r], c?.foot ?? 0, c?.top ?? ceil ?? Infinity); }
  for (const l of F.lines) if (!l.bent && l.el.role !== 'lintel') { const h = l.w / 2, q = (x, y) => [l.A[0] + (l.t[0] * x + l.n[0] * y) / CELL_IN, l.A[1] + (l.t[1] * x + l.n[1] * y) / CELL_IN]; put(l.el.id, l.el.role === 'joist' ? 'A joist' : 'A beam', [[q(l.x0, -h), q(l.x1, -h), q(l.x1, h), q(l.x0, h)]], l.bot, l.top); }
  for (const pl of A.stairs || []) { if (pl.lift) put(pl.id, 'A lift', [pl.outline], 0, Infinity); else for (const q of [...(pl.steps || []), ...(pl.landings || [])]) put(pl.id, pl.esc ? 'An escalator' : 'A stair', [q.poly], 0, q.top + (pl.esc ? RULES.escalatorDrawn.hand : 0)); }
  for (const sh of Object.values(s.shapes || {})) { if (sh.cut || sh.hide || sh.slope || sh.as === 'roof' || sh.ground) continue; const m = shapeOf(sh); if (m.say || !m.v?.length) continue; const b = boxOf(m); put(sh.id, sh.name || 'A shape', footOf(sh), b.lo[2], b.hi[2]); }
  for (const o of A.doors || []) if (o.up && o.valid && o.id !== g.id) for (const q of leafRoom(o, Math.min(openOf(o.id), mostOpen(o)))) put(o.id, 'Another garage door', [q.ring], ...q.z);
  return out;
}
export function touched(room, things) { const by = new Map(); for (const h of things) if (!by.has(h.id) && room.some((q) => q.z[1] > h.z[0] + 0.1 && q.z[0] < h.z[1] - 0.1 && (!h.rings || overlapDepth(h.rings, q.ring) > GRAZE))) by.set(h.id, h); return [...by.values()]; }
// What it meets on its whole way, in the order it meets it: { id, name, from, to } as parts of the way
const kept = new WeakMap();
export function meets(s, A, g) {
  const key = (A.doors || []).filter((o) => o.up && o.id !== g.id).map((o) => o.id + openOf(o.id)).join(), had = kept.get(g); if (had && had.key === key && had.A === A) return had.way;
  const N = RULES.garageMove.steps, end = mostOpen(g), things = inTheWay(s, A, g), by = new Map(); for (let i = 0; i <= N; i++) { const t = i / N; if (t > end + 1e-9) break; for (const h of touched(leafRoom(g, t), things)) { const m = by.get(h.id); if (m) m.at.push(t); else by.set(h.id, { id: h.id, name: h.name, at: [t] }); } }
  const way = { end, hits: [...by.values()].map((m) => ({ ...m, from: m.at[0], to: m.at.at(-1) })).sort((a, b) => a.from - b.from), step: 1 / N }; kept.set(g, { key, A, way }); return way;
}
// what it touches where it stands now, with its outline and height
export function touching(s, A, g) { const t = Math.min(openOf(g.id), mostOpen(g)); return t > 0 ? touched(leafRoom(g, t), inTheWay(s, A, g)) : []; }
