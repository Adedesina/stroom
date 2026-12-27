// niche.js: a niche is a recess in one face of a wall that does not go through it (2026-12-27). It is kept as a solid on that face with `into: true`: d of its outlines is then
// how far in it goes. Drawn on a panel it starts at the front of that panel, and drawn into the wall behind when it is deeper than the panel. A solid that lies within a niche
// stands on the back of the niche, so a shelf in it is held by it. Nothing here touches the page.
import { isSolid } from './form.js';
import { CELL_IN, wallT } from './walls.js';
import { RULES } from './rules.js';

export const isNiche = (o) => isSolid(o) && !!o.into;
export const deepOf = (o) => Math.max(0, ...(o.outs || []).map((e) => e.d));
const sideOf = (o) => (o.side === -1 ? -1 : 1);
// what it covers of its wall at its widest, in inches: [along from, up from, along to, up to]
export const coverOf = (o) => { const a = o.s * CELL_IN, m = (k) => Math.max(0, ...(o.outs || []).map((e) => e[k] || 0)); return [a - m('l'), (o.sill ?? 0) - m('b'), a + o.width * CELL_IN + m('r'), (o.head ?? 0) + m('t')]; };
const area = ([a, b, c, d]) => (c - a) * (d - b), holds = (A, B) => A[0] <= B[0] + 0.01 && A[1] <= B[1] + 0.01 && A[2] >= B[2] - 0.01 && A[3] >= B[3] - 0.01, meets = (A, B) => A[0] < B[2] - 0.01 && B[0] < A[2] - 0.01 && A[1] < B[3] - 0.01 && B[1] < A[3] - 0.01;
const onFace = (s, o) => Object.values(s.wins || {}).filter((q) => q.id !== o.id && q.wall === o.wall && isSolid(q) && sideOf(q) === sideOf(o) && q.s != null);
// Where it starts, in inches out from the face of the wall: a niche at the front of the panel it is cut in, a solid in a niche at the back of it (less than nothing), all else at 0
export function faceOf(s, o) {
  if (!isSolid(o) || o.s == null) return 0; const C = coverOf(o), L = onFace(s, o).filter((q) => !!q.into !== !!o.into && holds(coverOf(q), C) && (o.into || area(coverOf(q)) > area(C) + 0.01)); if (!L.length) return 0;
  if (o.into) return Math.max(0, ...L.filter((q) => !within(s, q)).map(deepOf));
  const n = L.reduce((a, b) => (area(coverOf(b)) < area(coverOf(a)) ? b : a)); return faceOf(s, n) - deepOf(n);
}
// the niche a solid lies in, or null
export const within = (s, o) => { if (o.into) return null; const C = coverOf(o), L = onFace(s, o).filter((q) => q.into && holds(coverOf(q), C) && area(coverOf(q)) > area(C) + 0.01); return L.reduce((a, b) => (!a || area(coverOf(b)) < area(coverOf(a)) ? b : a), null); };
// what it lies on or in: the smallest solid on this face that is larger than it and holds it, or null
export const hostOf = (s, o) => onFace(s, o).filter((q) => holds(coverOf(q), coverOf(o)) && area(coverOf(q)) > area(coverOf(o)) + 0.01).reduce((a, b) => (!a || area(coverOf(b)) < area(coverOf(a)) ? b : a), null);
// what goes along when this one is moved: what lies within it
export const riders = (s, o) => onFace(s, o).filter((q) => holds(coverOf(o), coverOf(q)) && area(coverOf(q)) < area(coverOf(o)) - 0.01);
// the niches that are cut in a panel, and the solids that stand in a niche
export const dentsIn = (s, o) => (o.into ? [] : onFace(s, o).filter((q) => q.into && meets(coverOf(q), coverOf(o)) && holds(coverOf(o), coverOf(q))));
export const heldBy = (s, o) => (o.into ? onFace(s, o).filter((q) => !q.into && within(s, q)?.id === o.id) : []);
// the most it can go in, and why this one cannot be made, or null
export const mostIn = (s, o) => wallT(s.walls[o.wall]) * CELL_IN + faceOf(s, o) - RULES.wallNiche.back;
export function noNiche(s, o) {
  const T = wallT(s.walls[o.wall]) * CELL_IN, most = mostIn(s, o), d = deepOf(o), C = coverOf(o), n = (v) => `${Math.round(v * 100) / 100} in`; if (d > most + 1e-4) return `it goes ${n(d)} in, and ${n(Math.max(0, most))} is the most here: a niche leaves a back`;
  const hole = [...Object.values(s.wins || {}).filter((q) => !isSolid(q)), ...Object.values(s.doors || {}).map((q) => ({ ...q, sill: 0, head: q.head ?? 80 }))].find((q) => q.wall === o.wall && q.s != null && meets(coverOf({ ...q, outs: null }), C)); if (hole && d > faceOf(s, o) + 1e-4) return 'it runs into a window, a door or another opening';
  const other = Object.values(s.wins || {}).find((q) => q.id !== o.id && isNiche(q) && q.wall === o.wall && sideOf(q) !== sideOf(o) && meets(coverOf(q), C) && deepOf(q) - faceOf(s, q) + d - faceOf(s, o) > T - RULES.wallNiche.back + 1e-4); return other ? 'it meets the niche on the other side of this wall' : null;
}
