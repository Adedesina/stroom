// LABELLED DESIGN, not a real site: a five-storey house made from a hand sketch (signed "Terasak", seen on Pinterest). The rooms are made up.
// Plan units are cells of 6 in. Up on the plan is north: the street with the long front is west, the one with the entrance south, the round corner south-west.
// level(k) returns the edits of one floor. LEVELS says what each is called and how high it is.
import { frame } from '/src/openings.js';
import { SYMBOLS } from '/src/symbolset.js';
import { CATALOG } from '/src/catalog.js';

export const LEVELS = [
  { name: 'Arrive', height: 126 }, { name: 'Gather', height: 126 }, { name: 'Children', height: 126 },
  { name: 'King and queen', height: 126 }, { name: 'Gym and terrace', height: 126 }, { name: 'Roof', height: 84 },
];
const E = 80, S = 108, R = 20, CX = 20, CY = 88;      // the east and south faces, the round corner: its radius and middle
const OUT = 8, IN = 4.5;                             // inches: outside walls and the core, walls inside

export function level(k) {
  const out = [], W = {}, L = `h${k}_`; let n = 0;
  const wall = (id, x1, y1, x2, y2, o = {}) => { const w = { t: 'addWall', id: L + id, x1, y1, x2, y2, thick: IN, ...o }; out.push(w); return (W[id] = w); };
  const curtain = (id, x1, y1, x2, y2, o = {}) => wall(id, x1, y1, x2, y2, { kind: 'curtain', thick: 6, glass: { div: 42, transoms: [36], mull: 2.5 }, ...o });
  // the glass round the corner, r cells from its middle: bowed out to the south-west
  const bow = (r) => ({ bulge: Math.round(r * (1 - Math.SQRT1_2) * 1e6) / 1e6 });
  const corner = (id, r, o = {}) => curtain(id, CX - r, CY, CX, CY + r, { ...bow(r), glass: { div: 30, transoms: [36], mull: 2.5 }, ...o });
  // a door by its middle, where its hinge is and which way it opens (points on the plan)
  const door = (w, at, inches, hinge, to, o = {}) => { const F = frame(w), wd = inches / 6, s = F.along(at) - wd / 2, q = F.at(s + wd / 2), d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]); out.push({ t: 'addDoor', id: `${L}d${n++}`, wall: w.id, s: Math.round(s * 1e4) / 1e4, width: wd, swing: (to[0] - q.p[0]) * q.n[0] + (to[1] - q.p[1]) * q.n[1] > 0 ? 1 : -1, hinge: d(F.at(s).p, hinge) < d(F.at(s + wd).p, hinge) ? 0 : 1, ...o }); };
  // a window from a to b along the wall's own direction (cells from its start); posts and rails in inches
  const bars = (posts, rails, w) => ({ edge: 2.5, bar: 2.5, depth: 4, posts: Array.from({ length: posts }, (_, i) => ({ id: `p${i}`, u: Math.round(((i + 1) / (posts + 1) - 0.5) * w * 6 * 100) / 100 })), rails: rails.map((z, i) => ({ id: `r${i}`, z })) });
  const win = (w, a, b, sill, head, posts = 0, rails = []) => out.push({ t: 'addWin', id: `${L}n${n++}`, wall: w.id, s: a, width: b - a, sill, head, frame: bars(posts, rails, b - a) });
  const way = (w, a, b, head = 102) => out.push({ t: 'addWin', id: `${L}n${n++}`, wall: w.id, s: a, width: b - a, sill: 0, head, fill: 'none' });      // a wide opening with no door
  // a body standing on a wall's face, d inches out; round: it goes on along the walls that join there
  const body = (w, a, b, sill, head, d, side, o = {}) => out.push({ t: 'addWin', id: `${L}n${n++}`, wall: w.id, s: a, width: b - a, sill, head, fill: 'solid', side, outs: [{ id: 'e', d, l: 0, r: 0, b: 0, t: 0 }], ...o });
  const piece = (sym, x, y, rot = 0, o = {}) => { const q = SYMBOLS[sym], b = q || CATALOG[sym]; out.push({ t: 'addFurn', id: `${L}f${n++}`, type: q ? q.base : sym, ...(q ? { sym } : {}), x, y, rot, w: b.w, d: b.d, h: b.h, ...(q && (o.w ?? q.w) !== q.w ? { name: q.name } : {}), ...o }); };
  const block = (name, x, y, w, d, h, rot = 0) => piece('block', x, y, rot, { name, w, d, h });
  const room = (x, y, name, use, more = {}) => out.push({ t: 'setRoom', id: `${L}r${n++}`, x, y, set: { name, use, ...more } });

  // ---------- the core at the south-east: one stair, one lift, the same on every floor ----------
  function core(hall) {
    const c = { thick: OUT };
    wall('coreS', 52, 104, E, 104, c); wall('stairW', 62, 82, 62, 104, c); wall('liftN', 52, 93.5, 62, 93.5, c); wall('liftW', 52, 82, 52, 104, c);
    win(W.coreS, 18, 26, 64, 112, 1, [88]);      // the window over the half landing
    if (k < 4) out.push({ t: 'addStair', id: `${L}stair`, x: 66.6, y: 81.1, a: Math.PI / 2, width: 44, tread: 11, shape: 'runs', riser: 7, mat: 'wood', body: 'beam', rail: { l: true, r: true, h: 36, mat: 'steel', kind: 'glass' }, runs: [{ a: 0, b: 0, d: 0, n: 9 }, { a: 14.6667, b: -8.8, d: Math.PI, n: 9 }] });
    if (!k) out.push({ t: 'addStair', id: 'lift', x: 57, y: 94.4, a: Math.PI / 2, width: 50, depth: 50, door: 36, tread: 11, shape: 'lift', to: null, skip: [] });
    room(57, 99, 'Lift', 'Shaft'); if (hall) room(70, 74, hall, 'Stair hall');
  }
  // the outside walls that stand on every full floor (2, 3 and 4), from the pier beside the glass round to the north
  function shell(box) {
    const o = { thick: OUT };
    // plain walls, each one great framed window: the wall left above and below it is the white band at every floor
    wall('gW', 0, 62, 0, CY, o); wall('gC', 0, CY, CX, S, { ...o, ...bow(R) }); wall('gS', CX, S, 28, S, o);
    win(W.gW, 0.9, 25.6, 6, 110, 4, [36]); win(W.gC, 0.4, frame(W.gC).L - 0.4, 6, 110, 6, [36]); win(W.gS, 0.4, 7.4, 6, 110, 1, [36]);
    wall('sS', 28, S, 52, S, o); wall('sR', 52, S, 52, 104, o); wall('eE', E, 104, E, 0, o); wall('nN', E, 0, box ? -8 : 0, 0, o);
    for (let i = 0; i < 13; i++) body(W.sS, 0.4, 15.6, 3 + i * 8.6, 7 + i * 8.6, 2, 1);      // the dark boards beside the glass
    win(W.sS, 16.6, 22.8, 22, 112, 1, [48]);
    for (let i = 0; i < 6; i++) body(W.coreS, 1.4 + i * 2.8, 1.75 + i * 2.8, 0, 125, 2, 1);      // the upright battens on the stair tower
  }
  return { out, W, wall, curtain, corner, door, win, way, body, piece, block, room, core, shell, bow };
}

export function floor(k) {
  const H = level(k), { out, W, wall, curtain, corner, door, win, way, body, piece, block, room, core, shell, bow } = H, o = { thick: OUT };
  if (k === 0) {      // ---------- 1: arrive. Cars under the house, a hall, and the way up ----------
    core();      // the stair stands in the hall itself
    // the hall's glass stands 3 ft back under the floor above
    const r = 14; wall('gate', 6, 60, 6, 72, o); curtain('gW', 6, 72, 6, CY); corner('gC', r); curtain('gS', CX, CY + r, 30, CY + r); wall('sL', 30, CY + r, 40, CY + r, o); curtain('gS2', 40, CY + r, 52, CY + r);
    wall('hallN', 6, 60, E, 60, o); wall('backW', 26, 0, 26, 60, o); wall('nN', 26, 0, E, 0, o); wall('eE', E, 0, E, 104, o);
    for (let i = 0; i < 11; i++) { body(W.gate, 0.6, 11.6, 4 + i * 9.4, 8.5 + i * 9.4, 2, 1); body(W.sL, 0.4, 9.6, 4 + i * 9.4, 8.5 + i * 9.4, 2, 1); }
    for (const [x, y] of [[-7, 1], [-7, 25], [1, 41], [1, 57]]) wall(`post${y}`, x, y - 1, x, y + 1, { thick: 12 });      // each stands under a corner of the floor above
    // behind the cars
    wall('store', 26, 36, 54, 36); wall('mid', 54, 0, 54, 60); wall('wc', 54, 44, E, 44); wall('wcW', 66, 44, 66, 60);
    win(W.backW, 6, 30, 12, 102, 4, [36]); win(W.eE, 8, 16, 60, 96, 1);
    door(W.hallN, [16, 60], 42, [19.5, 60], [16, 66]); door(W.hallN, [40, 60], 34, [43, 60], [40, 54]); door(W.store, [47, 36], 36, [50, 36], [47, 30]); door(W.hallN, [60, 60], 34, [57, 60], [60, 54]); door(W.wcW, [66, 52], 34, [66, 49], [72, 52]);
    door(W.gS2, [46, CY + r], 60, [43, CY + r], [46, 96]); door(W.backW, [26, 54], 36, [26, 57], [32, 54]);
    door(W.mid, [54, 40], 34, [54, 43], [60, 40]);
    piece('car_suv', -7, 7, 1); piece('car_hatch', -6, 27, 1); piece('car_sedan', -7, 43, 1);
    piece('bench_plain', 27, 62, 0, { w: 72 }); piece('rug', 30, 74, 0, { w: 108, d: 84 }); piece('chair_barrel', 32, 76, 3); piece('chair_barrel', 40, 80, 1); piece('coffee_r', 34, 84, 0, { w: 30, d: 30 }); piece('plant', 8, 74); piece('plant', 47, 62); block('Console table', 10, 92, 60, 14, 32); piece('plant', 24, 95, 0);
    piece('bookcase', 51.2, 40, 1, { w: 96, name: 'Coats' }); piece('bookcase', 27, 37, 0, { w: 84, name: 'Shoes' }); piece('bench_plain', 30, 46, 0, { w: 72 });
    for (let q = 0; q < 5; q++) piece('bike', 28 + q * 4, 1.5, 0); block('Workbench', 27, 30.8, 90, 26, 36); block('Garden tools', 49, 8, 24, 72, 72, 0);
    block('Boiler and tanks', 58, 2, 96, 36, 72); block('Battery and solar panel board', 74, 14, 24, 72, 72); block('Bins', 57, 30, 60, 30, 42);
    piece('wc_tank', 74, 45, 0); piece('sink_single', 75.6, 53, 1);
    room(28, 82, 'Entrance hall', 'Lobby'); room(40, 48, 'Coats and shoes', 'Closet'); room(38, 20, 'Bikes and workshop', 'Workshop'); room(66, 24, 'Machines', 'Plant room'); room(73, 55, 'Guest WC', 'Toilets'); room(60, 52, 'Lobby to WC', 'Corridor');
    // the street side: planting along the two pavements
    for (let q = 0; q < 6; q++) piece('shrub', 56 + q * 8.4, 116, 0, { w: 46, d: 46 }); piece('tree_round', 82, 104, 0, { w: 150, d: 150 }); piece('tree_multi', 66, 108, 0, { w: 100, d: 100 });
  }
  if (k === 1) {      // ---------- 2: gather. Living, kitchen, dining and the stores ----------
    core('Landing'); shell(true);
    wall('boxW', -8, 0, -8, 26, o); wall('boxS', -8, 26, 0, 26, o); curtain('kitG', 0, 26, 0, 56, { glass: { div: 45, transoms: [36], mull: 2.5 } }); wall('pier', 0, 56, 0, 62, o);
    win(W.boxW, 3, 23, 8, 106, 3, [36]);
    wall('livS', 0, 30, 52, 30); wall('kitS', 0, 62, 52, 62); wall('midE', 52, 0, 52, 82); wall('stoS', 52, 22, E, 22); wall('panS', 52, 44, E, 44); wall('wcS', 52, 58, E, 58); wall('wcW', 66, 44, 66, 58);
    way(W.livS, 12, 40); way(W.kitS, 8, 40); way(W.midE, 66, 80); door(W.midE, [52, 37], 34, [52, 40], [58, 37]); door(W.midE, [52, 14], 34, [52, 17], [58, 14]); door(W.wcS, [72.4, 58], 30, [70, 58], [72.4, 52]); door(W.wcS, [59, 58], 32, [61.8, 58], [59, 52]);
    win(W.nN, 34, 48, 24, 102, 2); win(W.nN, 58, 76, 24, 102, 3); win(W.eE, 70, 78, 60, 100, 1); win(W.eE, 26, 40, 24, 102, 2);
    piece('sofa', 16, 4, 0, { w: 108 }); piece('rug', 2, 9, 0, { w: 168, d: 90 }); piece('coffee', 21, 14, 0, { w: 54, d: 30 }); piece('chair_club', 12, 21.5, 2); piece('chair_club', 30, 21.5, 2); piece('sofa2', 2, 9.5, 3); piece('bookcase', 48.5, 3, 1, { w: 54 }); piece('side', 35, 4); piece('plant', -5, 2);
    piece('fridge', 46.6, 41, 1); piece('kitchen_run', 47.6, 47.2, 1, { w: 54 }); piece('range', 47.2, 56.4, 1);
    piece('island', 18, 41, 0, { w: 132, d: 44 }); piece('dine_sq2', 4, 44, 0, { w: 36, d: 36 });
    piece('dine_rect10', 16, 80, 0); piece('dresser', 30, 63, 0, { w: 84, name: 'Sideboard' }); piece('plant', 4, 64); piece('plant', 44, 102);
    piece('bookcase', 53, 23, 0, { w: 150, name: 'Pantry shelves' }); piece('bookcase', 57, 41.4, 2, { w: 132, name: 'Pantry shelves' }); piece('fridge', 73.6, 32, 1, { name: 'Second fridge' });
    piece('bookcase', 77.4, 3, 1, { w: 108, name: 'Store shelves' }); piece('bookcase', 57, 1, 0, { w: 108, name: 'Store shelves' }); block('Boxes', 58, 12, 60, 36, 40);
    piece('wc_tank', 75.6, 45, 0); piece('sink_pedestal', 67, 45, 0); piece('bookcase', 53, 45, 0, { w: 54, name: 'Linen and cleaning' });
    room(20, 16, 'Living room', 'Living'); room(20, 50, 'Kitchen', 'Kitchen'); room(24, 86, 'Dining room', 'Dining'); room(66, 12, 'Store room', 'Storage'); room(66, 33, 'Pantry', 'Storage'); room(74, 52, 'Guest WC', 'Toilets'); room(58, 52, 'Linen', 'Storage');
    // the canopy over the entrance: a thin slab that follows the glass round the corner
    body(W.gC, -29, frame(W.gC).L + 31.5, -10, -2, 54, 1, { round: true });
  }
  if (k === 2) {      // ---------- 3: the children. Three bedrooms, two baths, a den in the round corner ----------
    core('Landing'); shell(true);
    wall('boxW', -8, 0, -8, 56, o); wall('boxS', -8, 56, 0, 56, o); wall('pier', 0, 56, 0, 62, o);
    win(W.boxW, 29.4, 54, 10, 106, 3, [36]); win(W.boxS, 1.2, 7, 10, 106, 0, [36]);
    wall('denN', 0, 62, 52, 62); wall('midE', 52, 62, 52, 82); wall('corN', 20, 28, 52, 28); wall('aE', 32, 0, 32, 28); wall('aS', -8, 28, 20, 28); wall('bE1', 20, 28, 20, 35); wall('corS', 20, 35, 50, 35); wall('bE', 28, 35, 28, 62);
    wall('pasW', 50, 35, 50, 62); wall('cW', 52, 0, 52, 28); wall('cS', 52, 28, E, 28); wall('pasE', 58, 35, 58, 58); wall('lauN', 58, 35, E, 35); wall('lauS', 58, 58, E, 58); wall('corE', E - 14, 28, E - 14, 35);
    way(W.midE, 4, 18); door(W.corE, [E - 14, 31.5], 30, [E - 14, 34], [60, 31.5]); door(W.corN, [28.6, 28], 32, [31, 28], [28.6, 22]); door(W.corS, [24, 35], 32, [21, 35], [24, 41]); door(W.aE, [32, 16], 30, [32, 13], [38, 16]); door(W.cS, [56, 28], 32, [53, 28], [56, 22]); door(W.corS, [44, 35], 32, [47, 35], [44, 41]); door(W.pasE, [58, 46], 32, [58, 43], [64, 46]);
    win(W.nN, 58, 78, 24, 102, 3); win(W.nN, 4, 22, 24, 102, 2); win(W.eE, 82, 96, 24, 102, 2); win(W.eE, 52, 62, 40, 102, 1); win(W.nN, 34, 42, 60, 102, 1);
    piece('bed_full_made', 1, 0.8, 0); piece('nightstand', -3, 1); piece('nightstand', 10.6, 1); piece('desk_task', -7, 14, 3); piece('wardrobe_slide', 13, 23.4, 2); piece('bookcase', 29.6, 1, 1, { w: 48 }); piece('rug', 2, 16, 0, { w: 84, d: 60 });
    piece('bed_twin_made', -7, 44, 3); piece('desk_pair', 6, 33, 0, { name: 'Homework table' }); piece('wardrobe_slide', 7, 57.6, 2); piece('bookcase', -6, 28.8, 0, { w: 72, name: 'Books and toys' }); piece('rug', 6, 46, 0, { w: 72, d: 60 }); piece('pouf', 14, 50);
    piece('bed_full_made', 66, 1, 0); piece('nightstand', 62.4, 1); piece('nightstand', 75.6, 1); piece('wardrobe_slide', 52.7, 8, 3); piece('desk_task', 68, 22.4, 2); piece('rug', 63, 10, 0, { w: 84, d: 60 });
    piece('tub_alcove', 46.3, 2, 1); piece('sink_double', 36, 1, 0); piece('wc_tank', 38, 22.8, 2);
    piece('tub_alcove', 28.6, 36, 3); piece('sink_double', 31, 58, 2); piece('wc_tank', 44, 57, 2);
    block('Washer', 60, 36, 28, 30, 38); block('Dryer', 65, 36, 28, 30, 38); block('Folding counter', 60, 53.6, 108, 24, 36); piece('bookcase', 77.4, 37, 1, { w: 60, name: 'Linen' });
    piece('sofa_l', 8, 70, 0, { w: 120 }); piece('coffee_r', 15, 82); piece('chair_barrel', 28, 82, 1); piece('chair_barrel', 27, 91, 1); piece('pouf', 10, 91); block('Screen', 30, 105, 72, 10, 48, 0); piece('dine_sq2', 38, 70, 0, { name: 'Games table' }); piece('plant', 45, 100); piece('bookcase', 2, 63, 0, { w: 72 }); piece('rug', 8, 78, 0, { w: 150, d: 100 });
    room(6, 10, "Prince's room", 'Bedroom'); room(4, 48, "Princess's room", 'Bedroom'); room(66, 14, "Grandmother's room", 'Bedroom'); room(42, 14, "Prince's bath", 'Bath'); room(40, 48, 'Bath', 'Bath'); room(68, 46, 'Laundry', 'Storage'); room(73, 31, 'Toys and suitcases', 'Closet'); room(40, 31, 'Passage', 'Corridor'); room(24, 90, 'Family den', 'Living');
  }
  if (k === 3) {      // ---------- 4: the king and queen ----------
    core('Landing'); shell(false);
    wall('wW', 0, 0, 0, 62, o); win(W.wW, 2, 6, 6, 104, 0, [80]); win(W.wW, 28, 32, 6, 114, 0, [86]); win(W.wW, 37, 48, 88, 110, 1); win(W.wW, 49, 60, 88, 110, 1);
    wall('bedN', 0, 62, 52, 62); wall('midE', 52, 40, 52, 82); wall('dreN', 0, 36, 52, 36); wall('dreM', 26, 36, 26, 62); wall('batE', 34, 0, 34, 36); wall('wc', 24, 0, 24, 11); wall('wcS', 24, 11, 34, 11); wall('libS', 52, 40, E, 40); wall('libW', 52, 36, 52, 40); wall('linS', 52, 58, E, 58);
    door(W.midE, [52, 73], 40, [52, 76.5], [46, 73], {}); door(W.bedN, [6, 62], 32, [3, 62], [6, 56]); door(W.bedN, [46, 62], 32, [49, 62], [46, 56]); door(W.dreN, [21, 36], 32, [18, 36], [21, 30]); door(W.dreN, [30, 36], 30, [27.4, 36], [30, 42]); door(W.wcS, [29, 11], 28, [26.6, 11], [29, 6]); door(W.linS, [66, 58], 32, [69, 58], [66, 52]);
    way(W.libS, 2, 10);
    win(W.nN, 4, 40, 24, 102, 6); win(W.nN, 62, 74, 40, 102, 2); win(W.eE, 70, 98, 24, 102, 5); win(W.eE, 50, 60, 40, 102, 1);
    piece('bed_king_made', 20, 62.6, 0); piece('nightstand', 16, 63); piece('nightstand', 33.4, 63); piece('bed_bench', 22, 77, 0, { w: 60 }); piece('rug', 12, 66, 0, { w: 192, d: 96 }); piece('chair_wing', 10, 94, 2); piece('chair_wing', 20, 97, 2); piece('coffee_r', 15.5, 90, 0, { w: 28, d: 28 }); piece('plant', 3, 78); piece('lounge', 36, 92, 2); block('Screen', 30, 105, 72, 10, 48); piece('sofa2', 41, 80, 1);
    piece('wardrobe', 0.8, 37, 3, { w: 108 }); piece('wardrobe', 7, 37, 0, { w: 54 }); piece('wardrobe', 21.6, 42, 1, { w: 108 }); block('Dressing table', 9, 48, 60, 24, 32); piece('pouf', 12, 53);
    piece('wardrobe', 47.6, 38, 1, { w: 108 }); piece('wardrobe', 34, 37, 0, { w: 72 }); piece('wardrobe', 26.6, 46, 3, { w: 90 }); block('Watches and ties', 36, 48, 60, 26, 36); 
    piece('tub_free', 1.5, 12, 0, { w: 72, d: 36 }); piece('shower_seat', 1, 1, 0, { w: 84, d: 42 }); piece('sink_double', 1, 31.4, 2, { w: 84 }); piece('wc_tank', 27, 1, 0); piece('sink_double', 29.9, 16, 1, { w: 72 }); piece('plant', 12, 20);
    piece('bookcase', 34.8, 34, 2, { w: 96 }); piece('bookcase', 34.6, 4, 3, { w: 144 }); piece('desk_l', 64, 3, 0); piece('sofa', 55, 25, 0, { w: 96 }); piece('chair_wing', 42, 10, 0); piece('chair_wing', 50, 10, 0); piece('coffee_r', 47, 17); piece('rug', 41, 9, 0, { w: 120, d: 96 }); piece('bookcase', 62, 37.6, 2, { w: 96 });
    piece('bookcase', 54, 41, 0, { w: 144, name: 'Linen' }); piece('kitchen_run', 52.6, 53.6, 2, { w: 54, name: 'Coffee counter' });
    room(24, 84, 'King and queen’s bedroom', 'Bedroom'); room(12, 46, 'Queen’s dressing', 'Closet'); room(40, 46, 'King’s dressing', 'Closet'); room(14, 24, 'Royal bath', 'Bath'); room(29, 7, 'WC', 'Toilets'); room(56, 18, 'Library', 'Study'); room(66, 48, 'Linen and coffee', 'Storage');
  }
  if (k === 4) {      // ---------- 5: the gym under the round roof, and the terrace ----------
    core('Stair and lift'); const r = 14, y0 = 60;
    curtain('gW', 6, y0, 6, CY); corner('gC', r); curtain('gS', CX, CY + r, 40, CY + r); wall('sL', 40, CY + r, 52, CY + r, o); wall('sN', 52, CY + r, 52, 104, o); curtain('gN', 6, y0, 52, y0, { glass: { div: 48, transoms: [84], mull: 2.5 } });
    wall('cN', 52, y0, E, y0, o); wall('eE', E, y0, E, 104, o); wall('midE', 52, y0, 52, 82); wall('shW', 63, y0, 63, 70); wall('shS', 63, 70, E, 70);
    door(W.gN, [30, y0], 72, [27, y0], [30, 54]); door(W.midE, [52, 76], 36, [52, 79], [46, 76]); door(W.cN, [57.5, y0], 36, [60.5, y0], [57.5, 54]); door(W.shS, [70.5, 70], 30, [73, 70], [70.5, 76]);
    for (let i = 0; i < 6; i++) body(W.coreS, 1.4 + i * 2.8, 1.75 + i * 2.8, 0, 125, 2, 1);
    // the terrace's edge: glass to the street, and the white band with planting round the corner
    const g = { kind: 'glass', height: 42, thick: 1, glass: { frame: 1.5 } }, p = { kind: 'guard', height: 42, thick: 8 };
    wall('tN', E, 0, 0, 0, g); wall('tW', 0, 0, 0, 56, g); wall('tE', E, y0, E, 0, g); wall('bW', 0, 56, 0, CY, p); wall('bC', 0, CY, CX, S, { ...p, ...bow(R) }); wall('bS', CX, S, 52, S, p); wall('bR', 52, S, 52, 104, p);
    block('Treadmill', 9, 74, 78, 34, 55, 0); block('Treadmill', 9, 82, 78, 34, 55, 0); block('Exercise bike', 13, 90.5, 46, 22, 48, 0); block('Weights rack', 33, 97.4, 100, 24, 40, 0); block('Bench', 32, 86, 50, 22, 18, 0); block('Squat rack', 42, 84, 52, 50, 84, 0); block('Yoga mat', 26, 68, 26, 70, 0, 0); block('Yoga mat', 32, 68, 26, 70, 0, 0); block('Yoga mat', 38, 68, 26, 70, 0, 0); piece('plant', 8, 63); block('Water and towels', 48.6, 62, 48, 18, 40, 1);
    piece('shower_sq', 73.4, 60.8); piece('wc_tank', 64.2, 60.8, 0); piece('sink_single', 68.6, 60.8, 0, { w: 24, d: 18 });
    piece('dine_rect10', 46, 28, 0); block('Grill and sink', 64, 55, 84, 26, 36, 0); piece('sofa_l', 8, 6, 0); piece('sofa2', 28, 14, 1); piece('coffee', 13, 18); piece('rug', 7, 5, 0, { w: 160, d: 130 }); piece('daybed', 58, 6, 0); piece('daybed', 58, 15, 0);
    for (let q = 0; q < 6; q++) piece('hedge', 2 + q * 13, 1, 0, { w: 72, d: 18 }); piece('tree_multi', 1, 40, 0, { w: 84, d: 84 }); piece('tree_round', 5, 47, 0, { w: 72, d: 72 }); piece('tree_olive', 64, 36, 0, { w: 84, d: 84 });
    const planted = [...[62, 67, 72, 77, 82].map((y) => [3, y + 2]), ...[8, 24, 40, 56, 72, 88].map((a) => [CX - 16.9 * Math.cos(a * Math.PI / 180), CY + 16.9 * Math.sin(a * Math.PI / 180)]), ...[25.5, 31, 36.5, 42, 47.5].map((x) => [x, 105])];
    for (const [x, y] of planted) piece('plant', Math.round(x - 2), Math.round(y - 2), 0, { w: 24, d: 24 });
    room(26, 80, 'Gym', 'Exercise room'); room(30, 30, 'Terrace', 'Terrace'); room(68, 65, 'Shower room', 'Bath');
  }
  if (k === 5) {      // ---------- the roof: a thin slab that runs 4 ft past the glass, with a round rooflight ----------
    const e = { thick: 6, height: 5 }, r = 22;
    wall('rW', -2, 56, -2, CY, e); wall('rC', -2, CY, CX, CY + r, { ...e, ...bow(r) }); wall('rS', CX, CY + r, 54, CY + r, e); wall('rR', 54, CY + r, 54, 106, e); wall('rS2', 54, 106, 82, 106, e); wall('rE', 82, 106, 82, 56, e); wall('rN', 82, 56, -2, 56, e);
    const q = 7, u = { kind: 'curtain', height: 20, thick: 4, glass: { div: 44, transoms: [], mull: 2 } }; wall('ro1', CX + 2 - q, 82, CX + 2 + q, 82, { ...u, bulge: q }); wall('ro2', CX + 2 + q, 82, CX + 2 - q, 82, { ...u, bulge: q });
    for (const [x, y] of [[34, 60], [34, 72], [34, 84]]) block('Solar panels', x, y, 90, 60, 6);
    room(30, 100, 'Roof', 'Terrace'); room(CX + 2, 82, 'Rooflight over the gym', 'Shaft', { open: true });
  }
  return out;
}
