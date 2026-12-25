// LABELLED MADE-UP DESIGNS on two real lots near Ohio State University, Columbus, Ohio (lot lines: county tax map, not a survey).
// Two student houses, each three floors, four bedrooms and gable roofs. The looks follow two photographs the owner sent; the rooms are made up.
// Plan units are cells of 6 in. The street is at the bottom of each plan. HOUSES says where each one stands; floor(house, k) returns the edits of one floor.
import { frame } from '/src/openings.js';
import { SYMBOLS } from '/src/symbolset.js';
import { CATALOG } from '/src/catalog.js';
import { M_PER_CELL } from '/src/site.js';
import { START } from '/src/casework.js';

export const H = 112;                                 // floor to floor, inches
const OUT = 8, IN = 4.5;                              // inches: outside walls, walls inside
const WHITE = '#f4f3ee', lap = (color) => ({ face: 'lap', color, course: 6, trim: WHITE, casing: 4 });
export const HOUSES = {
  blue: { name: 'Blue student house (made up), 318 Chittenden Ave', lot: '010-015063', site: 'chittenden-318', upFrom: 0, west: 16, back: 62, floors: ['Arrive', 'Share', 'Sleep'] },
  cream: { name: 'Cream student house (made up), 121 W Norwich Ave', lot: '010-056511', site: 'norwich-121', upFrom: 180, west: 9, back: 142, floors: ['Arrive', 'Share', 'Sleep'] },
  'blue-small': { name: 'Small blue student house (made up), 318 Chittenden Ave', lot: '010-015063', site: 'chittenden-318', upFrom: 0, west: 32, back: 72, floors: ['Arrive', 'Share', 'Sleep'] },
  'cream-small': { name: 'Small cream student house (made up), 121 W Norwich Ave', lot: '010-056511', site: 'norwich-121', upFrom: 180, west: 17, back: 154, floors: ['Arrive', 'Share', 'Sleep'] },
};
// Which way is up on the plan, and where the plan's corner stands: square to the lot's long side, `west` cells in from its left line and `back` cells from its rear line
export function stand(data, h) {
  const R = data.lot.outline.map((p) => [...p]), n = R.length, E = R.map((p, i) => [p, R[(i + 1) % n]]).sort((a, b) => len(b) - len(a));
  const side = E.filter(([a, b]) => Math.abs(b[1] - a[1]) > Math.abs(b[0] - a[0]))[0], d = side[1][1] > side[0][1] ? [side[1][0] - side[0][0], side[1][1] - side[0][1]] : [side[0][0] - side[1][0], side[0][1] - side[1][1]];
  const north = (Math.atan2(d[0], d[1]) * 180) / Math.PI + h.upFrom, b = (north * Math.PI) / 180, right = [Math.cos(b), -Math.sin(b)], up = [Math.sin(b), Math.cos(b)], dot = (p, q) => p[0] * q[0] + p[1] * q[1];
  const l = Math.max(...R.map((p) => dot(p, right)).sort((a, b) => a - b).slice(0, 2)), t = Math.min(...R.map((p) => dot(p, up)).sort((a, b) => b - a).slice(0, 2)), u = l + h.west * M_PER_CELL, v = t - h.back * M_PER_CELL;
  return { north: Math.round(north * 100) / 100, x: right[0] * u + up[0] * v, y: right[1] * u + up[1] * v };
}
const A = 2 / 3, WOOD = { color: '#e6e0d2', top: '#8d8f8e' };      // A: the inside face of an 8 in wall, cells from its line
const len = ([a, b]) => Math.hypot(b[0] - a[0], b[1] - a[1]);

function pen(k) {
  const out = [], W = {}, L = `h${k}_`; let n = 0;
  const wall = (id, x1, y1, x2, y2, o = {}) => { const w = { t: 'addWall', id: L + id, x1, y1, x2, y2, thick: IN, ...o }; out.push(w); return (W[id] = w); };
  // a door by its middle, its width in inches, a point at its hinge and a point it opens towards
  const door = (w, at, inches, hinge, to, o = {}) => { const F = frame(w), wd = inches / 6, s = F.along(at) - wd / 2, q = F.at(s + wd / 2), d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]); out.push({ t: 'addDoor', id: `${L}d${n++}`, wall: w.id, s: Math.round(s * 1e4) / 1e4, width: wd, swing: (to[0] - q.p[0]) * q.n[0] + (to[1] - q.p[1]) * q.n[1] > 0 ? 1 : -1, hinge: d(F.at(s).p, hinge) < d(F.at(s + wd).p, hinge) ? 0 : 1, ...o }); };
  const bars = (posts, rails, w) => ({ edge: 2.5, bar: 2, depth: 4, posts: Array.from({ length: posts }, (_, i) => ({ id: `p${i}`, u: Math.round(((i + 1) / (posts + 1) - 0.5) * w * 6 * 100) / 100 })), rails: rails.map((z, i) => ({ id: `r${i}`, z })) });
  // a window between two places on the plan's own axis (x on a wall that runs across, y on one that runs up)
  const along = (w, a, b) => { const c = w.y1 === w.y2 ? w.x1 : w.y1, S = [Math.abs(a - c), Math.abs(b - c)]; return [Math.min(...S), Math.max(...S)]; };
  const win = (w, a, b, sill, head, posts = 0, rails = [(sill + head) / 2]) => { const [s, e] = along(w, a, b); out.push({ t: 'addWin', id: `${L}n${n++}`, wall: w.id, s, width: e - s, sill, head, frame: bars(posts, rails, e - s) }); };
  const way = (w, a, b, head = 90) => { const [s, e] = along(w, a, b); out.push({ t: 'addWin', id: `${L}n${n++}`, wall: w.id, s, width: e - s, sill: 0, head, fill: 'none' }); };
  // a flat white board on the outside face of a wall, d inches out. more, on: how far it runs on round the corner at its start and end (cells). Outside walls run W to E along the street, then N: side 1 is outdoors
  const band = (w, z0, z1, more = 0, on = more, d = 1.5) => out.push({ t: 'addWin', id: `${L}n${n++}`, wall: w.id, s: -more, width: frame(w).L + more + on, sill: z0, head: z1, fill: 'solid', side: 1, outs: [{ id: 'e', d, l: 0, r: 0, b: 0, t: 0 }], ...(more || on ? { round: true } : {}) });
  const piece = (sym, x, y, rot = 0, o = {}) => { const q = SYMBOLS[sym], b = q || CATALOG[sym]; out.push({ t: 'addFurn', id: `${L}f${n++}`, type: q ? q.base : sym, ...(q ? { sym } : {}), x, y, rot, w: b.w, d: b.d, h: b.h, ...(q && (o.w ?? q.w) !== q.w ? { name: q.name } : {}), ...o }); };
  const block = (name, x, y, w, d, h, rot = 0) => piece('block', x, y, rot, { name, w, d, h });
  const room = (x, y, name, use, more = {}) => out.push({ t: 'setRoom', id: `${L}r${n++}`, x, y, set: { name, use, ...more } });
  const roof = (id, r) => out.push({ t: 'addRoof', id, roof: { kind: 'gable', pitch: 10, over: 10, rake: 10, thick: 9, look: { color: '#565b60', trim: WHITE, course: 5 }, ...r } });
  // the stair: two runs of eight steps and a landing against the back, the same on every floor. x: the middle of its box; y: its foot. It climbs up the page on the right and comes back on the left
  const stair = (x, y) => {
    if (k < 2) out.push({ t: 'addStair', id: `${L}stair`, x: x + 3.8, y, a: -Math.PI / 2, width: 42, tread: 11, shape: 'runs', riser: 7, mat: 'wood', body: 'solid', rail: { l: true, r: true, h: 36, mat: 'steel', kind: 'slats' }, runs: [{ a: 0, b: 0, d: 0, n: 8 }, { a: 12.8333, b: -7.6, d: Math.PI, n: 8 }] });
    else wall('guard', x + 0.2, y + 0.6, x + 7.6, y + 0.6, { kind: 'guard', height: 42, thick: 2 });
  };
  // closets, shelves and cabinets: one run along its back, corner by corner, on the faces of the walls
  const run = (kind, side, pts, o = {}) => out.push({ t: 'addCase', id: `${L}k${n++}`, run: { ...START(kind), side, pts, ...o } });
  const stairNarrow = (x, y) => {      // the same stair with runs 36 in wide
    if (k < 2) out.push({ t: 'addStair', id: `${L}stair`, x: x + 3.25, y, a: -Math.PI / 2, width: 36, tread: 11, shape: 'runs', riser: 7, mat: 'wood', body: 'solid', rail: { l: true, r: true, h: 36, mat: 'steel', kind: 'slats' }, runs: [{ a: 0, b: 0, d: 0, n: 8 }, { a: 12.8333, b: -6.5, d: Math.PI, n: 8 }] });
    else wall('guard', x + 0.1, y + 0.6, x + 6.6, y + 0.6, { kind: 'guard', height: 42, thick: 2 });
  };
  return { out, W, run, stairNarrow, wall, door, win, way, band, piece, block, room, roof, stair };
}

// ---------- 1, blue: two front gables, a valley between them, a cross ridge behind; a car between two front doors ----------
function blue(k) {
  const P = pen(k), { out, W, run, wall, door, win, way, band, piece, block, room, roof, stair } = P, F = 64, o = { thick: OUT, look: lap(k ? '#5f8fb4' : '#8f9698') };
  wall('S', 0, F, 72, F, o); wall('E', 72, F, 72, 0, o); wall('N', 72, 0, 0, 0, o); wall('W', 0, 0, 0, F, o);
  const back = k === 2 ? 22 : 21; wall('stW', 28, 0, 28, back); wall('stE', 44, 0, 44, back); stair(36, 20.6);
  if (k) band(W.S, 0, 9, F + 38.6);
  if (k < 2) win(W.N, 32, 40, 70, 98, 1, []); else win(W.N, 32, 40, 40, 92, 1);
  if (k === 0) {
    const c = { thick: 6 }; wall('carL', 25, 28, 25, F, c); wall('carR', 47, 28, 47, F, c); wall('carN', 25, 28, 47, 28, c); way(W.S, 26, 46, 94);
    wall('bL', 0, 21, 28, 21); wall('bR', 44, 21, 72, 21); wall('wcW', 17, 9, 17, 21); wall('wcN', 17, 9, 28, 9); wall('loN', 0, 28, 10, 28); wall('loE', 10, 28, 10, 46); wall('loS', 0, 46, 10, 46); wall('stN', 47, 28, 72, 28);
    door(W.S, [17.5, F], 38, [14.4, F], [17.5, F - 6], { look: { color: '#8a3b2f' } }); win(W.S, 11, 13.2, 4, 80, 0, []); win(W.S, 21.8, 24, 4, 80, 0, []); win(W.S, 2.2, 8.4, 30, 84, 1);
    door(W.S, [53.5, F], 38, [50.4, F], [53.5, F - 6], { look: { color: '#8a3b2f' } }); win(W.S, 57.8, 60, 4, 80, 0, []); win(W.S, 63.4, 70.6, 30, 84, 1); win(W.E, 55.4, 62.6, 30, 84, 1); win(W.E, 34, 44, 30, 84, 1);
    door(W.E, [72, 24.5], 36, [72, 21.6], [66, 24.5]); door(W.bR, [66, 21], 36, [63, 21], [66, 15]); door(W.stN, [51, 28], 34, [48.2, 28], [51, 34]); door(W.bL, [6, 21], 34, [3.2, 21], [6, 15]); door(W.bL, [24.3, 21], 30, [26.8, 21], [24.3, 27]); door(W.loE, [10, 33], 32, [10, 30.4], [16, 33]);
    door(W.carN, [44, 28], 34, [41.2, 28], [44, 24]);
    win(W.N, 4, 12, 40, 84, 1); win(W.N, 50, 66, 48, 84, 2, []); win(W.W, 4, 10, 40, 84, 0); win(W.W, 34, 40, 54, 84, 0, []);
    piece('car_hatch', 30.2, 34, 2);
    piece('bench_plain', 1, 47, 0, { w: 48, name: 'Bench for shoes' }); piece('plant', 1, 59); block('Coat hooks and shelf', 10.6, 36.4, 54, 10, 72, 3);
    for (let q = 0; q < 4; q++) block(`Locker ${q + 1}`, 0.7, 28.4 + q * 4, 24, 24, 78, 3); block('Suitcase shelf', 0.7, 44, 54, 9, 78);
    block('Washer 1', 1, 0.8, 27, 30, 38); block('Washer 2', 6, 0.8, 27, 30, 38); block('Dryer 1', 11, 0.8, 27, 30, 38); block('Dryer 2', 16, 0.8, 27, 30, 38); block('Folding table', 12.6, 10, 60, 24, 36, 1); block('Water heater', 22.8, 1.2, 24, 24, 60);
    piece('wc_tank', 17.4, 13.3, 3); piece('sink_pedestal', 23.6, 9.4, 0);
    for (let q = 0; q < 5; q++) piece('bike', 45 + q * 4.4, 1); block('Bike tools and pump', 67.2, 1, 24, 24, 72);
    piece('dine_round4', 52, 42, 0, { name: 'Table for group work' }); piece('desk_task', 66.4, 39, 1); piece('desk_task', 66.4, 28.6, 1); piece('bookcase', 47.6, 34, 3, { w: 60 }); piece('chair_barrel', 65, 58.4, 2); piece('rug', 50.6, 40.6, 0, { w: 60, d: 60 });
    room(17, 40, 'Hall', 'Corridor'); room(4, 36, 'Lockers and suitcases', 'Storage'); room(8, 14, 'Laundry', 'Storage'); room(22, 15, 'WC', 'Toilets'); room(58, 10, 'Bikes', 'Storage'); room(62, 50, 'Study room', 'Study'); room(36, 50, 'Carport', 'Parking');
    // outside, inside the lot: the drive, two paths, a table under a tree, two more cars off the alley
    block('Drive', 26, 65, 120, 222, 0); block('Path', 15, 65, 30, 222, 0); block('Path', 51, 65, 30, 222, 0); block('Path to the alley', 73, 22, 84, 30, 0); block('Parking off the alley', 42, -40, 270, 220, 0); piece('car_sedan', 53, -39, 1); piece('car_suv', 53, -22, 1);
    piece('dine_rect8', 6, -22, 0, { name: 'Garden table' }); piece('tree_maple', -13, -59, 0, { w: 210, d: 210 }); piece('tree_flowering', -15, 82, 0, { w: 114, d: 114 }); piece('tree_round', 62, 72, 0, { w: 150, d: 150 }); for (const x of [0, 5, 60, 65]) piece('shrub', x, 65.4, 0, { w: 28, d: 28 });
  }
  if (k === 1) {
    wall('bL', 0, 21, 28, 21); wall('bR', 44, 21, 72, 21); wall('wcW', 60, 0, 60, 21);
    for (const c of [18, 54]) win(W.S, c - 8, c + 8, 18, 90, 3); win(W.S, 32, 40, 18, 90, 1); win(W.S, 64.4, 70.8, 18, 90, 0); win(W.E, 56.4, 62.8, 18, 90, 0); win(W.E, 29, 37, 44, 84, 1); win(W.E, 44, 52, 44, 84, 1); win(W.W, 30, 40, 30, 90, 1); win(W.W, 48, 58, 30, 90, 1);
    win(W.N, 5, 21, 30, 90, 3); win(W.W, 6, 14, 30, 90, 1); win(W.N, 63, 68, 54, 90, 0); win(W.N, 48, 56, 54, 90, 1);
    door(W.bL, [23, 21], 34, [25.8, 21], [23, 15], { glass: true }); door(W.bR, [49, 21], 34, [46.2, 21], [49, 15]); door(W.bR, [63.3, 21], 32, [60.6, 21], [63.3, 15]);
    piece('desk_task', 0.8, 11.4, 3, { w: 42 }); piece('desk_task', 6.1, 0.8, 0); piece('desk_task', 17, 0.8, 0); piece('bookcase', 1, 18.6, 2, { w: 96 });
    run('shelves', 1, [[44.375, 14.5], [44.375, A], [59.625, A], [59.625, 20.6]], { h: 52 }); piece('wc_tank', 62, 0.9, 0); piece('sink_single', 67.7, 7, 1);
    // the kitchen: one counter down the east wall that turns a corner towards the table, a gap for the fridge and one for the range
    run('base', 1, [[72 - A, 21.375], [72 - A, 49], [64, 49]], { fit: [{ k: 'gap', at: 18.5, w: 37 }, { k: 'sink', at: 69.75, w: 33 }, { k: 'gap', at: 114.75, w: 30.5 }], look: WOOD });
    run('upper', 1, [[72 - A, 37.2], [72 - A, 43.8]], { z: 66, h: 24, look: WOOD }); piece('fridge', 66.3, 21.5, 1); piece('range', 66.8, 38, 1); piece('island', 52, 30, 1);
    piece('dine_rect8', 42, 51); piece('sofa', 22, 34, 1, { w: 108 }); piece('rug', 7, 32, 0, { w: 108, d: 132 }); piece('coffee', 13, 39, 1); piece('chair_club', 11, 27, 0); piece('chair_club', 11, 52, 2); piece('dresser', 0.8, 39, 3, { name: 'Screen on a low cabinet' }); piece('plant', 1.2, 58.4); piece('plant', 28, 58.4); piece('bookcase', 2, 21.5, 0, { w: 84 });
    room(14, 10, 'Quiet study', 'Study'); room(52, 10, 'Pantry', 'Storage'); room(66, 14, 'WC', 'Toilets'); room(36, 45, 'Living, dining and kitchen', 'Living');
  }
  if (k === 2) {
    wall('aS', 0, 22, 28, 22); wall('bS', 44, 22, 72, 22); wall('hS', 13, 29, 59, 29); wall('hW', 13, 22, 13, 38); wall('hE', 59, 22, 59, 38); wall('baS', 0, 38, 13, 38); wall('bbS', 59, 38, 72, 38); wall('mW', 27, 29, 27, 64); wall('mE', 45, 29, 45, 64); wall('mid', 27, 47, 45, 47);
    for (const c of [16, 56]) win(W.S, c - 7, c + 7, 24, 94, 2); win(W.S, 33, 39, 48, 90, 0); win(W.S, 65.4, 70.8, 24, 94, 0); win(W.E, 56.4, 62.8, 24, 94, 0);
    win(W.W, 44, 54, 30, 90, 1); win(W.E, 42, 50, 30, 90, 1); win(W.W, 26, 31, 54, 90, 0); win(W.E, 26, 31, 54, 90, 0); win(W.N, 8, 20, 30, 90, 2); win(W.N, 52, 64, 30, 90, 2); win(W.W, 6, 14, 30, 90, 1); win(W.E, 6, 14, 30, 90, 1);
    door(W.aS, [24.4, 22], 32, [27, 22], [24.4, 16]); door(W.aS, [8.6, 22], 32, [6, 22], [8.6, 16]); door(W.bS, [47.6, 22], 32, [45, 22], [47.6, 16]); door(W.bS, [63.4, 22], 32, [66, 22], [63.4, 16]);
    door(W.hS, [23.4, 29], 32, [26, 29], [23.4, 35]); door(W.hS, [48.6, 29], 32, [46, 29], [48.6, 35]); door(W.mW, [27, 54.4], 32, [27, 57], [21, 54.4]); door(W.mE, [45, 41.4], 32, [45, 44], [51, 41.4]);
    const sleeper = (n, bed, desk, more) => { piece('bed_full_made', ...bed); piece('desk_task', ...desk, n < 3 ? { w: 54 } : {}); more(); };
    sleeper(1, [0.8, 4.5, 3], [18.4, 0.8, 0], () => { piece('nightstand', 0.8, 0.8, 3); run('closet', 1, [[21.4, 21.625], [14.2, 21.625]]); piece('bookcase', 25.6, 11.9, 1, { w: 24 }); });
    sleeper(2, [58.6, 4.5, 1], [44.6, 0.8, 0], () => { piece('nightstand', 68.2, 0.8, 1); run('closet', 1, [[57.8, 21.625], [50.6, 21.625]]); piece('bookcase', 44.4, 11.9, 3, { w: 24 }); });
    sleeper(3, [0.8, 43, 3], [11, 58.2, 2], () => { piece('nightstand', 0.8, 39, 3); run('closet', -1, [[19.9, 29.375], [13.375, 29.375], [13.375, 38.375]], { front: 'doors' }); piece('bookcase', 24.6, 38, 1, { w: 48 }); piece('rug', 6, 42, 0, { w: 84, d: 72 }); });
    sleeper(4, [58.6, 43, 1], [51, 58.2, 2], () => { piece('nightstand', 68.2, 39, 1); run('closet', 1, [[52.1, 29.375], [58.625, 29.375], [58.625, 38.375]], { front: 'doors' }); piece('bookcase', 45.6, 47, 3, { w: 48 }); piece('rug', 52, 40, 0, { w: 96, d: 72 }); });
    piece('shower_sq', 0.8, 31.6, 2); piece('sink_single', 0.8, 22.5, 3, { w: 24 }); piece('wc_tank', 8.3, 32.9, 2); piece('shower_sq', 65.2, 31.6, 2); piece('sink_single', 67.7, 22.5, 1, { w: 24 }); piece('wc_tank', 60, 32.9, 2);
    piece('shower_seat', 38.6, 48, 1); piece('sink_double', 28, 59.6, 2, { w: 54 }); piece('wc_tank', 29, 47.5, 0); piece('shower_seat', 27.5, 29.4, 3); piece('sink_double', 34, 42.8, 2, { w: 48 }); piece('wc_tank', 40, 29.5, 0);
    room(14, 14, 'Bedroom 1', 'Bedroom'); room(58, 14, 'Bedroom 2', 'Bedroom'); room(18, 56, 'Bedroom 3', 'Bedroom'); room(54, 56, 'Bedroom 4', 'Bedroom'); room(6, 28, 'Bath 1', 'Bath'); room(66, 28, 'Bath 2', 'Bath'); room(36, 56, 'Bath 3', 'Bath'); room(40, 38, 'Bath 4', 'Bath'); room(36, 25, 'Landing', 'Corridor');
    const e = OUT / 12, w = 36 + e;      // half a wall out to the outside face; the three gables are equally wide, so their ridges are level
    roof('back', { dir: 'x', rake: 16, x: -e, y: -e, w: 72 + 2 * e, d: w }); roof('left', { dir: 'y', x: -e, y: 19.2, w, d: 64 + e - 19.2 }); roof('right', { dir: 'y', x: 36, y: 19.2, w, d: 64 + e - 19.2 });
  }
  return out;
}

// ---------- 2, cream: a tall cross gable, a wide front gable that reaches out over the drive, and a small one over the door ----------
function cream(k) {
  const P = pen(k), { out, W, run, wall, door, win, way, band, piece, block, room, roof, stair } = P, o = { thick: OUT, look: lap('#e9e4c9') };
  stair(44, 40.6); wall('stW', 36, 20, 36, 42); wall('stN', 36, 20, 52, 20);
  if (k === 0) {      // the ground floor stands under the floors above it, step and all
    wall('S', 0, 73, 30, 73, o); wall('step', 30, 73, 30, 69, o); wall('S2', 30, 69, 52, 69, o); wall('E', 52, 69, 52, 0, o); wall('N', 52, 0, 0, 0, o); wall('W', 0, 0, 0, 73, o); win(W.E, 24, 30, 70, 98, 0, []);
    const c = { thick: 6 }; wall('carE', 25, 38, 25, 73, c); wall('carN', 0, 38, 25, 38, c); way(W.S, 3, 23, 94);
    wall('biN', 0, 25, 30, 25); wall('corW', 30, 0, 30, 38); wall('laW', 24, 25, 24, 38); wall('laE', 30, 38, 25, 38); wall('stS', 38, 49, 52, 49); wall('stW2', 38, 49, 38, 69); wall('baW', 36, 0, 36, 20);
    door(W.S2, [33.95, 69], 36, [36.9, 69], [33.95, 63], { look: { color: '#3f5a4c' } }); win(W.S, 26.2, 28.8, 4, 80, 0, []); win(W.S2, 40.6, 50.6, 30, 84, 1); win(W.E, 59, 67.6, 30, 84, 1);
    door(W.N, [33, 0], 34, [30.6, 0], [33, 6]); door(W.stW2, [38, 54], 34, [38, 51.2], [32, 54]); door(W.corW, [30, 20], 32, [30, 23], [24, 20]); door(W.baW, [36, 15], 32, [36, 17.8], [42, 15]); way(W.corW, 26.4, 35.6, 84); door(W.carN, [20, 38], 36, [23, 38], [20, 32]); door(W.carE, [25, 44], 32, [25, 41.4], [31, 44]);
    win(W.N, 11, 23, 30, 84, 2); win(W.W, 8, 16, 30, 84, 1); win(W.N, 41, 47, 54, 84, 0, []); win(W.W, 28.6, 34, 60, 84, 0, []);
    piece('car_hatch', 6.8, 43, 2); for (let q = 0; q < 4; q++) piece('bike', 0.8, 25.4 + q * 3, 3, { w: 18 }); block('Bike tools and pump', 18.6, 25.4, 24, 18, 72);
    piece('bed_full_made', 0.8, 5, 3); piece('nightstand', 0.8, 1.2, 3); piece('desk_task', 17.5, 0.8, 0); piece('bookcase', 27.5, 8, 1, { w: 36 }); run('closet', 1, [[23.9, 24.625], [A, 24.625]]); piece('rug', 6, 5, 0, { w: 84, d: 78 });
    piece('shower_seat', 41, 0.8, 0); piece('wc_tank', 46.8, 13.4, 1); piece('sink_single', 36.6, 0.8, 0, { w: 24 }); block('Washer', 24.4, 26.4, 27, 27, 38, 3); block('Dryer', 24.4, 31.4, 27, 27, 38, 3);
    piece('desk_task', 46.3, 49.5, 1, { w: 42 }); piece('desk_task', 40.4, 63.3, 2); piece('bench_plain', 25.7, 47.4, 3, { w: 60, name: 'Bench for shoes' }); block('Coat hooks and shelf', 25.7, 57.6, 24, 10, 72, 3);
    room(16, 14, 'Bedroom 1', 'Bedroom'); room(44, 10, 'Bath 1', 'Bath'); room(33, 14, 'Hall', 'Corridor'); room(29, 37, 'Laundry', 'Storage'); room(12, 33, 'Bikes', 'Storage'); room(14, 60, 'Carport', 'Parking'); room(42, 60, 'Study room', 'Study');
    block('Drive', 3, 74, 120, 144, 0); block('Path', 31.4, 70, 30, 170, 0); block('Path to the garden', 30, -36, 36, 210, 0); block('Parking off the alley', -7, -140.6, 390, 240, 0); piece('car_sedan', -3, -134, 0); piece('car_pickup', 11, -140, 0, {}); piece('car_suv', 26, -134, 0); piece('car_hatch', 41, -133, 0);
    piece('dine_rect8', 8, -30, 0, { name: 'Garden table' }); piece('tree_oak', -8, -98, 0, { w: 330, d: 330 }); piece('tree_flowering', 38, -44, 0, { w: 132, d: 132 }); piece('tree_round', 38, 76, 0, { w: 120, d: 120 }); for (const x of [40, 45]) piece('shrub', x, 70.4, 0, { w: 28, d: 28 });
    return out;
  }
  // the upper floors: a front gable 15 ft wide, 2 ft further out than the rest
  wall('S', 0, 73, 30, 73, o); wall('step', 30, 73, 30, 69, o); wall('S2', 30, 69, 52, 69, o); wall('E', 52, 69, 52, 0, o); wall('N', 52, 0, 0, 0, o); wall('W', 0, 0, 0, 73, o);
  band(W.S, 0, 9, 73 + 28.7, 3); band(W.S2, 0, 9, 0, 69 + 28.7);
  win(W.S, 7, 23, 18, 90, 3); win(W.S2, 32.8, 40, 18, 90, 1); win(W.S2, 44.6, 50.8, 18, 90, 0); win(W.E, 61.4, 67.8, 18, 90, 0); win(W.E, 27, 33, 40, 92, 0);
  if (k === 1) {
    wall('panS', 36, 9, 52, 9); wall('corE', 36, 0, 36, 20);
    win(W.W, 50, 58, 18, 90, 1); win(W.W, 62, 70, 18, 90, 1); win(W.W, 26, 34, 44, 84, 1); win(W.W, 12, 20, 44, 84, 1); win(W.N, 6, 14, 44, 90, 1); win(W.N, 18, 26, 44, 90, 1); win(W.N, 42, 47, 54, 90, 0); win(W.E, 12, 16, 54, 90, 0, []);
    door(W.corE, [36, 4.6], 32, [36, 1.8], [42, 4.6]); door(W.corE, [36, 14.6], 30, [36, 12], [42, 14.6]);
    run('shelves', 1, [[42.3, A], [52 - A, A], [52 - A, 8.625], [42.3, 8.625]], { h: 52 }); piece('wc_tank', 46.8, 10.4, 1); piece('sink_pedestal', 48, 15.4, 1);
    // one counter along the back wall, round the corner and down the west wall
    run('base', -1, [[15.5, A], [A, A], [A, 41.07]], { fit: [{ k: 'sink', at: 181, w: 33 }, { k: 'gap', at: 223, w: 30.5 }, { k: 'gap', at: 312.8, w: 37 }], look: WOOD }); run('upper', -1, [[5.8, A], [A, A], [A, 11.7]], { look: WOOD }); run('upper', -1, [[A, 20.2], [A, 25.8]], { z: 66, h: 24, look: WOOD });
    piece('range', 0.8, 20.5, 3); piece('fridge', 0.8, 35, 3); piece('island', 12, 12, 3); piece('dine_rect8', 13, 32, 0);
    piece('sofa_l', 8, 45, 0); piece('coffee', 12, 61, 0); piece('rug', 6, 52, 0, { w: 132, d: 108 }); piece('chair_club', 3, 65, 2); piece('chair_club', 21, 65, 2); piece('dresser', 34, 65, 2, { w: 60, name: 'Screen on a low cabinet' }); piece('dine_round4', 42, 51.2, 0);  piece('bookcase', 33.6, 22, 1, { w: 96 });
    room(18, 60, 'Living, dining and kitchen', 'Living'); room(44, 5, 'Pantry', 'Storage'); room(42, 15, 'WC', 'Toilets');
  } else {
    wall('b4S', 0, 22, 36, 22); wall('b4E', 36, 0, 36, 20); wall('b4E2', 36, 20, 36, 22); wall('nookS', 0, 37, 20.7, 37); wall('baE', 20.7, 37, 20.7, 49); wall('fS', 0, 49, 52, 49); wall('mid', 30, 49, 30, 69);
    win(W.W, 25, 34, 30, 90, 1); win(W.W, 41, 46, 54, 90, 0); win(W.W, 5, 13, 30, 90, 1); win(W.W, 58, 68, 30, 90, 1); win(W.N, 6, 14, 30, 90, 1); win(W.N, 18, 26, 30, 90, 1); win(W.N, 41, 47, 54, 90, 0); win(W.E, 8, 14, 54, 90, 0);
    door(W.fS, [26, 49], 32, [28.8, 49], [26, 55]); door(W.fS, [34, 49], 32, [31.2, 49], [34, 55]); door(W.baE, [20.7, 45.4], 32, [20.7, 42.6], [26, 45.4]); door(W.b4S, [31, 22], 32, [28.2, 22], [31, 16]); door(W.b4E, [36, 8], 32, [36, 10.6], [42, 8]);
    piece('bed_full_made', 16, 0.8, 0); piece('nightstand', 25.4, 0.8); piece('desk_task', 0.8, 3.4, 3); run('closet', -1, [[A, 13.6], [A, 21.625], [12.8, 21.625]], { front: 'doors' }); piece('rug', 13, 6, 0, { w: 90, d: 60 });
    piece('shower_seat', 45.7, 9.55, 1, { d: 34 }); piece('sink_double', 40, 0.8, 0, { w: 54 }); piece('wc_tank', 37.25, 14.8, 2);
    piece('desk_dual', 0.8, 23, 3, { w: 66 }); piece('desk_task', 12, 22.4, 0, { w: 54 }); piece('chair_barrel', 23, 22.6, 0); piece('bookcase', 6, 34.6, 2, { w: 60 });
    piece('tub_alcove', 0.7, 38, 3); piece('wc_tank', 16.1, 37.5, 0); piece('sink_pedestal', 11.5, 37.4, 0, { w: 18 });
    piece('bed_full_made', 0.8, 54, 3); piece('nightstand', 0.8, 50.2, 3); piece('desk_task', 14.4, 67.2, 2); run('closet', 1, [[29.625, 56], [29.625, 66.6]]); piece('rug', 6, 53, 0, { w: 96, d: 72 });
    piece('bed_twin_made', 38.6, 49.6, 1); piece('nightstand', 48.2, 56.6, 1); piece('desk_task', 37.6, 63.2, 2); run('closet', -1, [[30.375, 56.9], [30.375, 63.1]]); piece('rug', 38, 54, 0, { w: 60, d: 48 });
    room(16, 12, 'Bedroom 4', 'Bedroom'); room(42, 11, 'Bath 3', 'Bath'); room(24, 40, 'Landing and study', 'Study'); room(12, 43, 'Bath 2', 'Bath'); room(16, 60, 'Bedroom 2', 'Bedroom'); room(38, 60, 'Bedroom 3', 'Bedroom');
    const e = OUT / 12;
    roof('cross', { dir: 'x', rake: 16, x: -e, y: -e, w: 52 + 2 * e, d: 48 + 2 * e }); roof('front', { dir: 'y', x: -e, y: 30, w: 30 + 2 * e, d: 43 + e }); roof('small', { dir: 'y', x: 30 - e, y: 34, w: 22 + 2 * e, d: 35 + e });
  }
  return out;
}

// ---------- 3 and 4, the small ones: 0.40 of the lot's area, outside face to outside face, all three floors counted. No carport: the cars stand off the alley ----------
// Both have one layout: a stair in the back corner, a room beside it, a landing across, two rooms at the street with a bath between them.
// w: how wide; L, R: how deep on the left and the right (cells); m: where left meets right; b: the bath's left wall; hall: the right wall of the bedroom on the ground floor; bk: the right wall of the bike room
function small(k, { w, L, R, m, b, hall, bk, blue }) {
  const P = pen(k), { out, W, run, stairNarrow, wall, door, win, band, piece, block, room, roof } = P, o = { thick: OUT, look: lap(blue ? (k ? '#5f8fb4' : '#8f9698') : '#e9e4c9') }, st = w - 14, step = L !== R, bed = (x, y, flip) => piece('bed_twin_made', x, y - 13.6, 2, flip ? { flip } : {}), desk = (x, y, w = 48) => piece('desk_task', x, y - 4.8, 2, { w, d: 24 }), red = { look: { color: blue ? '#8a3b2f' : '#3f5a4c' } };
  if (step) { wall('S', 0, L, m, L, o); wall('step', m, L, m, R, o); wall('S2', m, R, w, R, o); } else wall('S', 0, L, w, L, o);
  wall('E', w, R, w, 0, o); wall('N', w, 0, 0, 0, o); wall('W', 0, 0, 0, L, o); const SR = step ? W.S2 : W.S;
  wall('stW', st, 0, st, 20.4); stairNarrow(st + 6.85, 19.8);
  if (k) { if (step) { band(W.S, 0, 9, L + w / 2 + 2.7, 3); band(SR, 0, 9, 0, R + w / 2 + 2.7); } else band(W.S, 0, 9, L + w / 2 + 2.6); }
  win(W.N, st + 4, st + 10, k === 2 ? 40 : 70, k === 2 ? 92 : 98, 1, []);
  if (k === 0) {
    wall('biS', 0, 16, bk, 16); if (bk < 14) wall('baN', bk, 16, 14, 16); wall('biE', bk, 0, bk, 16); wall('baE', 14, 16, 14, 30); wall('b1N', 0, 30, hall, 30); wall('b1E', hall, 30, hall, L);
    door(W.biE, [bk, 12.7], 32, [bk, 10], [bk + 6, 12.7]); door(W.baE, [14, 20.4], 32, [14, 17.6], [20, 20.4]); door(W.b1E, [hall, 38.6], 32, [hall, 41.3], [hall - 6, 38.6]); door(W.E, [w, 23.2], 34, [w, 26.2], [w - 6, 23.2]);
    for (let q = 0; q < (blue ? 4 : 3); q++) piece('bike', 1 + q * 3.5, 0.9, 0, { w: 18 }); block('Washer', st - 9.7, 0.8, 27, 30, 38); block('Dryer', st - 5.1, 0.8, 27, 30, 38);
    piece('shower_sq', 0.7, 23.6, 2); piece('wc_tank', 7.7, 24.95, 2); piece('sink_single', 7.2, 16.45, 0, { w: 24, d: 18 });
    bed(0.8, L, true); desk(hall - 8.6, L); run('closet', -1, [[A, 30.375], [11.6, 30.375]].reverse());
    win(W.W, L - 12, L - 5, 30, 84, 1); win(W.S, 5, 15, 30, 84, 2); win(W.W, 20, 24, 56, 84, 0, []); win(W.W, 4, 10, 56, 84, 0, []); win(W.N, st - 8, st - 3, 48, 84, 0, []);
    room(8, L - 3, 'Bedroom 1', 'Bedroom'); room(11, 23, 'Bath 1', 'Bath'); room(3, 14.6, 'Bikes', 'Storage');
    if (blue) {
      wall('stuW', 26, 28, 26, R); wall('stuN', 26, 28, w, 28); door(W.stuW, [26, 36], 32, [26, 33.4], [32, 36]);
      door(W.S, [22, L], 36, [19, L], [22, L - 6], red); door(W.S, [30.2, L], 36, [27.2, L], [30.2, L - 6], red); win(W.S, 34.4, 38.8, 30, 84, 0); win(W.E, 46, 52.8, 30, 84, 1); win(W.E, 31, 39, 30, 84, 1);
      piece('desk_task', w - 5.8, 28.8, 1, { w: 48 }); piece('desk_task', w - 5.8, 37.4, 1, { w: 48 }); piece('bookcase', 26.4, 42, 3, { w: 36 }); block('Coat hooks and shelf', 18.5, 43, 30, 8, 72, 3);
      room(21, 24, 'Hall', 'Corridor'); room(30, 46, 'Study room', 'Study');
      block('Path', 19.5, 55, 30, 222, 0); block('Path', 27.7, 55, 30, 222, 0); block('Path to the alley', 41, 21, 180, 27, 0); block('Parking off the alley', 26, -50, 270, 220, 0); piece('car_sedan', 37, -49, 1); piece('car_suv', 37, -32, 1);
      piece('dine_rect8', -12, -26, 0, { name: 'Garden table' }); piece('tree_maple', -29, -69, 0, { w: 210, d: 210 }); piece('tree_flowering', -28, 72, 0, { w: 114, d: 114 }); piece('tree_round', 44, 62, 0, { w: 150, d: 150 }); for (const x of [2, 7, 12]) piece('shrub', x, 55.4, 0, { w: 28, d: 28 });
    } else {
      door(SR, [24.6, R], 36, [21.6, R], [24.6, R - 6], red); win(SR, 28.6, 34.8, 30, 84, 1); win(W.E, R - 8, R - 1.4, 30, 84, 0); win(W.E, 31, 39, 30, 84, 1);
      piece('desk_task', w - 5.8, 30, 1, { w: 48 }); piece('desk_task', w - 5.8, 39, 1, { w: 48 }); block('Coat hooks and shelf', hall + 0.5, 44.6, 36, 8, 72, 3);
      room(24, 26, 'Hall and study', 'Study');
      block('Path', 22.1, 58, 30, 176, 0); block('Path to the garden', 37.4, -32, 30, 348, 0); block('Parking off the alley', -15, -152.6, 390, 240, 0); piece('car_sedan', -11, -146, 0); piece('car_pickup', 3, -152, 0, {}); piece('car_suv', 18, -146, 0); piece('car_hatch', 33, -145, 0);
      piece('dine_rect8', -8, -30, 0, { name: 'Garden table' }); piece('tree_oak', -16, -110, 0, { w: 330, d: 330 }); piece('tree_flowering', 16, -44, 0, { w: 110, d: 110 }); piece('tree_round', 30, 62, 0, { w: 120, d: 120 }); for (const x of [2, 7, 12]) piece('shrub', x, 62.4, 0, { w: 28, d: 28 });
    }
  }
  if (k) {      // the street side is the same on both upper floors
    win(W.S, m / 2 - 6, m / 2 + 6, k === 1 ? 18 : 30, k === 1 ? 90 : 92, 2); if (blue) win(W.S, m + 2.4, m + 12, k === 1 ? 18 : 30, k === 1 ? 90 : 92, 2); else win(SR, m + 1.6, m + 8, k === 1 ? 18 : 30, k === 1 ? 90 : 92, 1);
    win(SR, w - 5.8, w - 1.2, k === 1 ? 18 : 30, k === 1 ? 90 : 92, 0); win(W.E, R - 7.8, R - 1.2, k === 1 ? 18 : 30, k === 1 ? 90 : 92, 0);
  }
  if (k === 1) {
    const x = st - 10, a = (x - 0.375 - A) * 6, at = (y) => a + (y - A) * 6; wall('wcW', x, 0, x, 11); wall('wcS', x, 11, st, 11); door(W.wcS, [st - 3.4, 11], 30, [st - 0.8, 11], [st - 3.4, 17]);
    piece('wc_tank', x + 0.45, 6.2, 3); piece('sink_pedestal', st - 5, 0.8, 0); win(W.N, st - 6, st - 2, 54, 90, 0, []);
    run('base', -1, [[x - 0.375, A], [A, A], [A, 30.6]], { fit: [{ k: 'sink', at: at(12), w: 33 }, { k: 'gap', at: at(20), w: 30.5 }, { k: 'gap', at: at(27.4), w: 37 }], look: WOOD }); run('upper', -1, [[x - 0.6, A], [A, A], [A, 7.6]], { look: WOOD }); run('upper', -1, [[A, 17.2], [A, 22.8]], { z: 66, h: 24, look: WOOD });
    piece('range', 0.8, 17.5, 3); piece('fridge', 0.8, 24.5, 3); win(W.W, 8, 16, 44, 84, 1); win(W.W, 34, 42, 30, 90, 1); win(W.W, 45, 53, 30, 90, 1); win(W.E, 24, 32, 30, 90, 1);
    piece('dine_rect6', blue ? 12 : 12.9, blue ? 19 : 21, 1); piece('dresser', 0.8, 38, 3, { name: 'Screen on a low cabinet' }); piece('rug', 5, 36, 0, { w: 84, d: 96 }); piece('coffee', 9, 40, 1); piece('sofa', 18, 37, 1, { w: 84 }); piece('desk_task', w - 5.8, 34, 1, { w: 48 });
    room(16, 34, 'Living, dining and kitchen', 'Living'); room(st - 5, 8, 'WC', 'Toilets');
  }
  if (k === 2) {
    const c = b + 14; wall('aS', 0, 20, st, 20); wall('hS', 0, 26, w, 26); wall('baW', b, 26, b, 40.5); wall('baE', c, 26, c, 40.5); wall('baS', b, 40.5, c, 40.5); wall('mid', m, 40.5, m, L === R ? L : R);
    door(W.aS, [blue ? 18 : 13.8, 20], 32, [blue ? 15 : 10.8, 20], [blue ? 18 : 13.8, 14]); door(W.hS, [3.7, 26], 32, [1, 26], [3.7, 32]); door(W.hS, [w - 3.7, 26], 32, [w - 1, 26], [w - 3.7, 32]); door(W.hS, [b + 3.6, 26], 30, [b + 1, 26], [b + 3.6, 32]);
    win(W.W, 4, 12, 30, 90, 1); win(W.N, blue ? 6 : 9, blue ? 13 : 19, 30, 90, blue ? 1 : 2); win(W.W, 21, 25, 40, 90, 0); win(W.W, L - 12, L - 4, 30, 90, 1); win(W.E, 28, 34, 40, 90, 0);
    // the back room
    if (blue) { piece('bed_full_made', 0.8, 5, 3); piece('nightstand', 0.8, 1.2, 3); piece('desk_task', 17.5, 0.8, 0, { w: 48 }); } else { piece('bed_twin_made', 0.8, 0.9, 0); piece('nightstand', 7.5, 0.8); piece('desk_task', 13.2, 0.8, 0, { w: 48 }); }
    run('closet', 1, [[st - 0.375, 12.1], [st - 0.375, 19.5]]);
    // the bath between the two front rooms
    piece('shower_sq', b + 0.5, 34.1, 2); piece('wc_tank', b + 7.9, 35.4, 2); piece('sink_single', c - 4.5, 26.6, 0, { w: 24, d: 18 });
    // left
    run('closet', 1, [[b - 0.375, 26.8], [b - 0.375, blue ? 36 : 38]]); bed(0.8, L, true); desk(11.3, L); if (!blue) piece('bookcase', m - 2.4, 42, 1, { w: 24 });
    // right
    run('closet', -1, [[c + 0.375, 26.8], [c + 0.375, blue ? 36 : 38]]);
    bed(w - 7.3, R); desk(m + 0.6, R, blue ? 48 : 42);
    room(9, 16, 'Bedroom 2', 'Bedroom'); room(10, 42, 'Bedroom 3', 'Bedroom'); room(w - 9, 42, 'Bedroom 4', 'Bedroom'); room(b + 9, 30, 'Bath 2', 'Bath'); room(b + 7, 23, 'Landing', 'Corridor');
    const e = OUT / 12;
    if (blue) { roof('back', { dir: 'x', rake: 16, x: -e, y: -e, w: w + 2 * e, d: 20 + e }); roof('left', { dir: 'y', x: -e, y: 11.2, w: 20 + e, d: L + e - 11.2 }); roof('right', { dir: 'y', x: 20, y: 11.2, w: 20 + e, d: L + e - 11.2 }); }
    else { roof('cross', { dir: 'x', rake: 16, x: -e, y: -e, w: w + 2 * e, d: 30 + e }); roof('front', { dir: 'y', x: -e, y: 18, w: m + 2 * e, d: L - 18 + e }); roof('small', { dir: 'y', x: m - e, y: 18, w: w - m + 2 * e, d: R - 18 + e }); }
  }
  return out;
}

export const floor = (house, k) => ({ blue, cream, 'blue-small': (q) => small(q, { w: 40, L: 54, R: 54, m: 20, b: 13, hall: 18, bk: 16, blue: true }), 'cream-small': (q) => small(q, { w: 36, L: 61, R: 57, m: 20, b: 11, hall: 20, bk: 12, blue: false }) })[house](k);
