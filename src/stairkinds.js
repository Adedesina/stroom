// stairkinds.js: the four ways to make a stair that the Make page offers (docs/geometry/STAIRS.md, section 6). Each is only a set of the values anybody can change afterwards:
// `build`, and how much the foot opens out. Sizes in inches. Pure
const copy = (x) => structuredClone(x), grip = (hold, end = 'wall') => ({ prof: { k: 'round', w: 1.5, h: 1.5 }, up: 36, off: 1.5, end, hold, every: 36, mat: 'steel' });
export const HAND = grip('brackets'), POSTS = grip('posts', 'straight');
export const WALL = { thick: 8, up: 38, mat: 'plaster', cap: 'soft', end: 'round', past: 14, thickEnd: 11, endUp: 34 };
// open: how much wider each side of the foot is than half the stair, as a share of that half
export const KINDS = {
  sculpted: { t: 'Sculpted', tip: 'One smooth body with a thick wall at each side, and steps that open out at the foot', open: 0.75, build: { hold: 'slab', under: 'smooth', waist: 8, finish: { mat: 'marble', tread: 1.25, riser: 0.75, nose: 1, round: 0.375, gap: { h: 0.5, d: 0.5 } }, side: { l: WALL, r: WALL }, rail: { l: null, r: null }, light: null } },
  strings: { t: 'On strings', tip: 'Wooden treads let into a board at each side, open underneath, with thin rails', open: 0, build: { hold: 'strings', under: 'open', waist: 8, finish: { mat: 'wood', tread: 1.5, riser: 0, nose: 1, round: 0.25 }, side: { l: null, r: null }, rail: { l: POSTS, r: POSTS }, light: null } },
  slab: { t: 'Slab', tip: 'A plain concrete slab, stepped on top and smooth underneath, with a thin rail', open: 0, build: { hold: 'slab', under: 'smooth', waist: 6, finish: { mat: 'stone', tread: 1.25, riser: 0.75, nose: 0.75, round: 0.125 }, side: { l: null, r: null }, rail: { l: POSTS, r: POSTS }, light: null } },
  before: { t: 'As before', tip: 'Plain steps, made of one material, with the railings on the Finish page', open: 0, build: null },
};
export const FIRST = 'sculpted';
// the widths of a run whose foot opens out: all of it in the first half of the climb, one step after the other
export const flared = (open, half, k = 1) => (Math.abs(open * k) > 0.01 ? [[0, 1], [0.18, 0.52], [0.36, 0.17], [0.55, 0], [1, 0]].map(([t, w]) => { const v = Math.round(half * (1 + open * k * w) * 8) / 8; return { t, l: v, r: v }; }) : null);
export const looksOf = (k) => ({ kind: k, build: copy(KINDS[k].build), flare: KINDS[k].open ? (half, j = 1) => flared(KINDS[k].open, half, j) : null });
// which of the four a stair was made as: what holds it up, and whether it has walls at its sides
export const kindOf = (st) => { const B = st?.build; return !B ? 'before' : B.hold === 'strings' ? 'strings' : B.side?.l || B.side?.r ? 'sculpted' : 'slab'; };
// what holds it up is of something it can be made of: boards at the sides of wood or steel, a slab of concrete or stone. mat: what was chosen, or what the last stair was of
export const bodyOf = (B, mat) => (B.hold === 'strings' ? (['wood', 'paint', 'steel'].includes(mat) ? mat : 'wood') : ['wood', 'paint', undefined].includes(mat) ? 'concrete' : mat);
