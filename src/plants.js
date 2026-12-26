// plants.js: a plant that has been put in a drawing (2026-12-24). It is a piece like any other tree (trees.js) with one thing more: `plant`, all that is known of it in one line,
//   'Acer palmatum|Japanese maple|multi|lacemaple|3|D|green|red||||grey|20|20|30|slow|own||Sapindaceae'
//   botanical name | everyday name | the ten facts plantfacts.js reads | usual height, width and full height in feet | pace | whose facts they are | of which genus or family | family
// so the drawing carries its own plants and opens the same whatever the library says later. A Stroom from before this shows the nearest of its own trees (`sym`).
import { facts } from './plantfacts.js';
import { growPlant, isWood } from './plantgrow.js';
import { shapeOfPlan } from './plantplan.js';

const SYM = { spire: 'tree_conifer', pine: 'tree_conifer', cedar: 'tree_conifer', flame: 'tree_cypress', column: 'tree_cypress', featherpalm: 'tree_palm', fanpalm: 'tree_palm', clumppalm: 'tree_palm', treefern: 'tree_palm', cycad: 'tree_palm', banana: 'tree_palm', weep: 'tree_willow', multi: 'tree_multi', fountain: 'grass', erect: 'grass', turf: 'grass', reed: 'grass', bamboo: 'grass', aloe: 'agave', yucca: 'agave', cactus: 'agave', candelabra: 'agave', barrel: 'agave', pads: 'agave', pebbles: 'agave', rosette: 'agave' }, TREES = new Set('round oval spread vase pyramid umbrella open'.split(' '));
const clean = (s) => String(s || '').replace(/[|\n]/g, ' ').trim(), had = new Map();
// what is known of a placed plant: { name, common, F } or null when the piece is not one
export function plantIn(f) { if (!f?.plant) return null; let q = had.get(f.plant); if (!q) { const a = String(f.plant).split('|'); const line = a.slice(2, 12).join('|'); q = { name: a[0], common: a[1] || '', line, F: facts(line), h: +a[12] || 0, w: +a[13] || 0, most: +a[14] || 0, pace: a[15] || '', from: a[16] || 'own', of: a[17] || '', fam: a[18] || '', use: [] }; if (had.size > 2000) had.clear(); had.set(f.plant, q); } return q; }
export const callIt = (p) => p.common || p.name, cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);
// the piece to put down: a plant of the library (plantbook.js) at one of its sizes { h, w } in feet
export function pieceOfPlant(p, size) {
  const form = p.line.split('|')[0], w = Math.max(2, Math.round(size.w * 12)); return { type: 'block', sym: SYM[form] || (TREES.has(form) ? 'tree_round' : 'shrub'), w, d: w, h: 0, name: cap(callIt(p)).slice(0, 60), grown: true, tall: Math.max(1, Math.round(size.h * 12)), plant: [clean(p.name), clean(p.common), ...p.line.split('|').concat(Array(10).fill('')).slice(0, 10), p.h, p.w, p.most || p.h, p.pace, p.from, p.of, p.fam].map((x) => clean(x ?? '')).join('|') };
}
// several of one plant stand in the same few shapes, turned about: a bed of forty is not forty plants to grow
const VARIANTS = 6, same = new Map();
export function grownPlant(F, { r, h, seed, free = null, light = false }) {
  if (free) return Object.assign(growPlant(F, { r, h, seed, free, light }), { F }); const v = seed % (isWood(F.form) && h > 12 ? 24 : VARIANTS), k = `${F.line}|${r.toFixed(2)}|${h.toFixed(2)}|${v}|${light}`; let T = same.get(k); if (T) { same.delete(k); same.set(k, T); return T; }
  T = Object.assign(growPlant(F, { r, h, seed: v * 7919 + 13, light }), { F }); same.set(k, T); if (same.size > 260) same.delete(same.keys().next().value); return T;
}
export { shapeOfPlan };
