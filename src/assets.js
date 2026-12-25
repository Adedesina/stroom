// The catalogue people browse (2026-12-20): every piece with its name, other names, rooms, kind, size and symbol.
// It adds nothing to the engine's own list (catalog.js): a piece here is one of those types with a size and, for the detailed ones,
// a symbol. Placed, it is { type, x, y, rot, w, d, h, name, sym }: the checks read the type, the drawing reads sym, and a Stroom from
// before 20 Dec 2026 ignores sym and shows the plain type at the right size.
// Sizes of the detailed pieces: typical sizes in inches, recalled, to verify against a maker's sheet before anything is ordered.
import { CATALOG } from './catalog.js';
import { SYMBOLS } from './symbolset.js';
import { GOODS } from './goods.js';

// the engine's own 14: rooms, kind and other names. Their records, ids and drawing are untouched
const OWN = {
  bed_queen: ['Bedroom', 'Beds', 'double bed'], bed_twin: ['Bedroom', 'Beds', 'single bed'], wardrobe: ['Bedroom', 'Storage', 'closet armoire'], desk: ['Bedroom,Office', 'Desks', 'writing table workstation'],
  toilet: ['Bath', 'Toilets', 'wc water closet loo'], vanity: ['Bath', 'Sinks', 'sink basin washbasin lavatory'], shower: ['Bath', 'Showers and tubs', 'shower stall'], tub: ['Bath', 'Showers and tubs', 'bath tub'],
  kitchen_run: ['Kitchen', 'Counters', 'worktop cooktop hob stove'], fridge: ['Kitchen', 'Appliances', 'refrigerator freezer'], dining4: ['Dining,Kitchen', 'Dining tables', 'kitchen table'],
  sofa: ['Living', 'Seating', 'couch settee'], armchair: ['Living,Bedroom', 'Seating', 'lounge chair easy chair'], block: ['Any room', 'Your own', 'custom box equipment machine vehicle rug'],
};
const entry = (id, base, rooms, kind, alias, x) => ({ id, type: base, name: x.name, rooms: rooms.split(','), kind, alias, w: x.w, d: x.d, h: x.h, own: id === base });
const ALL = [
  ...Object.entries(CATALOG).map(([id, c]) => entry(id, id, ...(OWN[id] || [c.group, c.group, '']), c)),
  ...Object.entries(SYMBOLS).map(([id, s]) => ({ ...entry(id, s.base, s.rooms, s.kind, s.alias || '', s), note: s.note, does: s.does })),
];
// the light 3D products (goods.js): one card for each, whatever sizes it comes in
const ROOM = { Bathroom: 'Bath', Basement: 'Living', Media: 'Living', Hall: 'Entry', Patio: 'Outdoor', Garden: 'Outdoor', Pool: 'Outdoor', Park: 'Outdoor', Street: 'Outdoor', Driveway: 'Outdoor', Studio: 'Gym', Salon: 'Shop' };
ALL.unshift(...GOODS.map((g) => { const [, w, d, h] = g.sizes[0]; return { id: g.id, type: g.base, name: g.n, rooms: [...new Set((g.rooms || 'Any room').split(',').map((r) => ROOM[r.trim()] || r.trim()))], kind: g.kind, alias: g.alias || '', w, d, h, own: false, good: true, n: g.sizes.length }; }));
// cards stand by kind, the detailed ones first in each
const KIND = [...new Set(ALL.map((a) => a.kind))];
export const ASSETS = ALL.map((a, i) => [a, KIND.indexOf(a.kind), a.own ? 1 : 0, i]).sort((a, b) => a[1] - b[1] || a[2] - b[2] || a[3] - b[3]).map((x) => x[0]);
const BY = new Map(ASSETS.map((a) => [a.id, a]));
export const assetOf = (id) => BY.get(id);
export const ROOMS = [...new Set(ASSETS.flatMap((a) => a.rooms))].filter((r) => r !== 'Any room'), KINDS = [...new Set(ASSETS.map((a) => a.kind))];

// what is stored for a new piece: only what differs from its type, so the engine's own pieces are stored exactly as before
export function pieceOf(id, last = {}) {
  const a = BY.get(id), c = CATALOG[a.type]; if (a.good) return { type: a.type, sym: id, w: a.w, d: a.d, h: a.h, ...last }; if (a.own) return { type: a.type, ...last };
  return { type: a.type, sym: id, ...(a.w !== c.w ? { w: a.w } : {}), ...(a.d !== c.d ? { d: a.d } : {}), ...(a.h !== c.h ? { h: a.h } : {}), ...(a.type === 'block' ? { name: a.name } : {}), ...(SYMBOLS[id]?.art?.[0] === 'tree' ? { grown: true } : {}), ...last };
}

const plain = (t) => String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]+/g, ' ');
const TEXT = new Map(ASSETS.map((a) => [a.id, { name: plain(a.name), head: plain(a.name.split(/,| (?:with|on|for|in) /)[0]).trim().split(' ').pop(), all: plain([a.name, a.alias, a.kind, a.rooms.join(' '), `${a.w}x${a.d}`].join(' ')) }]));
// every word typed must begin a word of the piece's names, kind or rooms. What the piece is comes first (a bed, not a bed end bench), then a whole word, then the start of one
export function search(q = '', { room = '', kind = '', fav = null } = {}) {
  const words = plain(q).split(' ').filter(Boolean), hit = (t, w) => (' ' + t).includes(' ' + w);
  return ASSETS.filter((a) => (!room || a.rooms.includes(room)) && (!kind || a.kind === kind) && (!fav || fav.includes(a.id)) && words.every((w) => hit(TEXT.get(a.id).all, w)))
    .map((a, i) => { const t = TEXT.get(a.id), at = (s, w) => ` ${s} `.includes(` ${w} `); return [a, words.reduce((n, w) => n + (t.head === w ? 0 : at(t.name, w) ? 1 : at(t.all, w) ? 2 : hit(t.name, w) ? 3 : 4), 0), i]; }).sort((x, y) => x[1] - y[1] || x[2] - y[2]).map((x) => x[0]);
}

// favourites and the last pieces placed: this browser's own list, never part of a drawing
const KEY = 'stroom-assets';
export const shelf = { fav: [], recent: [] };
try { const o = JSON.parse(localStorage.getItem(KEY) || '{}'); for (const k of ['fav', 'recent']) if (Array.isArray(o[k])) shelf[k] = o[k].filter((id) => BY.has(id)); } catch (e) { /* blocked or damaged: start empty */ }
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(shelf)); } catch (e) { /* it lasts until the page closes */ } };
export function star(id) { shelf.fav = shelf.fav.includes(id) ? shelf.fav.filter((x) => x !== id) : [...shelf.fav, id]; keep(); }
export function used(id) { shelf.recent = [id, ...shelf.recent.filter((x) => x !== id)].slice(0, 8); keep(); }
