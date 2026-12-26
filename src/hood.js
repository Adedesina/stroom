// hood.js: a small roof over a door. It belongs to the door: where the door goes it goes, and it is as much wider than the door as was asked for. It is a roof shape like any other (its pitch, eaves and
// color are changed on its own card), held by two brackets on the wall. shape.hood = { door, part: 'roof' | 'left' | 'right', side: which face of the wall, out, past, up: inches }
import { RULES, CELL_IN } from './rules.js';
import { frame } from './openings.js';
import { wallT } from './walls.js';

export const HOODS = { gable: 'A small gable', lean: 'A lean-to', flat: 'A flat canopy' };
const r4 = (x) => Math.round(x * 1e4) / 1e4, V = (p) => p.map(r4), knee = (L) => ({ profile: { pts: [[0, 0], [L, 0], [L, -3], [3, -L], [3, -L - 3], [0, -L - 3]].map((p) => ({ p })) }, holes: L > 14 ? [{ pts: [[3, -3], [L - 5, -3], [3, 5 - L]].map((p) => ({ p })) }] : undefined });
// where a part of it stands now: { at, profile, holes } of its shape, or null when its door is gone or its wall bends
export function hoodAt(s, h) {
  const d = s.doors[h.door], w = d && s.walls[d.wall]; if (!w) return null; const F = frame(w); if (F.arc || F.spline) return null; const q = F.at(d.s + d.width / 2), face = (wallT(w) / 2) * CELL_IN, n = q.n.map((x) => x * h.side), t = [n[1], -n[0]];      // t, n, up: a right-handed set of three, n away from the wall
  const at = (a, o, z) => V([q.p[0] * CELL_IN + t[0] * a + n[0] * (face + o), q.p[1] * CELL_IN + t[1] * a + n[1] * (face + o), z]), W = d.width * CELL_IN + 2 * h.past, z = (d.head ?? 80) + h.up;
  if (h.part === 'roof') return { at: { o: at(0, 0, z), u: V([...t, 0]), v: V([...n, 0]) }, profile: { pts: [[-W / 2, 0], [W / 2, 0], [W / 2, h.out], [-W / 2, h.out]].map((p) => ({ p: V(p) })) } };
  const L = Math.max(8, Math.min(h.out - 4, 28)); return { at: { o: at(h.part === 'left' ? -W / 2 + 2 : W / 2 - 5, 0, z), u: V([...n, 0]), v: [0, 0, 1] }, ...knee(L) };
}
export const hoodsOf = (s, door) => Object.values(s.shapes || {}).filter((sh) => sh.hood?.door === door);
export const hoodKind = (s, door) => { const sh = hoodsOf(s, door).find((q) => q.hood.part === 'roof'); return sh ? (!sh.slope ? 'flat' : sh.slope.by?.[2] === null ? 'gable' : 'lean') : null; };
// the steps that put one over a door, in place of the one it has. kind: null takes it away
export function hoodOps(s, door, kind, side, name, more = {}) {
  const R = RULES.hood.value, had = hoodsOf(s, door), was = had.find((q) => q.hood.part === 'roof'), ops = had.map((sh) => ({ t: 'delShape', id: sh.id })); if (!kind) return ops; const h = { door, side, out: R.out, past: R.past, up: R.up, ...(was ? { out: was.hood.out, past: was.hood.past, up: was.hood.up, side: was.hood.side } : {}), ...more }, w = s.walls[s.doors[door].wall], look = was?.look || { color: '#4a4f52', trim: w.look?.trim || '#f4f3ee', course: 5 };
  const put = (part, shape) => { const hood = { ...h, part }, P = hoodAt(s, hood); if (P) ops.push({ t: 'addShape', id: name(part), shape: { make: 'extrude', ...shape, ...P, hood } }); };
  put('roof', kind === 'flat' ? { as: 'roof', name: 'Canopy over a door', h: 5, look: { color: look.trim, trim: look.trim, course: 5 } } : { as: 'roof', name: 'Roof over a door', look, slope: { pitch: kind === 'gable' ? R.gable : R.lean, thick: 4, over: 4, rake: 4, by: kind === 'gable' ? { 0: { meets: true }, 2: null } : { 0: { meets: true }, 1: null, 3: null } } });
  for (const part of ['left', 'right']) put(part, { as: 'trim', name: 'Bracket', h: 3, look: { face: 'plain', color: look.trim } }); return ops;
}
// after every step: each part where its door is now. A door that is gone takes them along
export function settleHoods(s) {
  for (const sh of Object.values(s.shapes)) { if (!sh.hood) continue; const P = hoodAt(s, sh.hood); if (!P) { delete s.shapes[sh.id]; continue; } const same = (k) => JSON.stringify(P[k]) === JSON.stringify(sh[k]); if (!same('at') || !same('profile') || !same('holes')) { const { holes, ...q } = sh; s.shapes[sh.id] = { ...q, ...P, ...(P.holes ? {} : { holes: undefined }) }; if (!P.holes) delete s.shapes[sh.id].holes; } }
}
