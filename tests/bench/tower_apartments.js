// LABELLED TEST, not a real site: the wavy benchmark tower as an apartment building, one core with one stair and two lifts.
// Plan units are cells of 6 in; the middle of the tower is (80, 60). Up on the plan is taken as north.
// It returns the edits of one floor. kind: 'ground' | 'two' (two homes of 2 bedrooms) | 'one' (one home of 3 bedrooms)
import { frame } from '/src/openings.js';
import { centerline } from '/src/walls.js';
import { SYMBOLS } from '/src/symbolset.js';
import { CATALOG } from '/src/catalog.js';
const CX = 80, CY = 60;
const loop = (rx, ry, amp, ph, n = 16) => Array.from({ length: n }, (_, i) => { const t = 2 * Math.PI * i / n, c = Math.cos(t), s = Math.sin(t), k = (c ** 4 + s ** 4) ** -.25, w = 1 + amp * Math.sin(3 * t + ph); return [c, s].map((v, j) => Math.round(((j ? CY : CX) + (j ? ry : rx) * k * v * w) * 1000) / 1000); });
const closed = (id, P, o) => ({ t: 'addWall', id, x1: P[0][0], y1: P[0][1], x2: P[0][0], y2: P[0][1], via: P.slice(1), ...o });
export function floor(i, kind) {
  const out = [], W = {}, put = (o) => (out.push(o), W[o.id] = o), L = `${i}_`; let n = 0;
  const glass = put(closed(`${L}glass`, loop(58, 40, .02, 0), { kind: 'curtain', thick: 6 }));
  const edge = kind === 'ground' ? null : put(closed(`${L}edge`, loop(i % 2 ? 76 : 68, i % 2 ? 56 : 50, .05, i * .55), { kind: 'guard', height: 42, thick: 2 }));
  // where a straight line in x or y meets a loop, on the side asked for
  const meet = (w, ax, v, side) => { const P = centerline(w), o = 1 - ax, c = [CX, CY][o]; for (let k = 1; k < P.length; k++) { const a = P[k - 1], b = P[k]; if ((a[ax] - v) * (b[ax] - v) <= 0 && a[ax] !== b[ax]) { const q = a[o] + (b[o] - a[o]) * (v - a[ax]) / (b[ax] - a[ax]); if (Math.sign(q - c) === side) return q; } } };
  const N = (x) => meet(glass, 0, x, -1), S = (x) => meet(glass, 0, x, 1), Wt = (y) => meet(glass, 1, y, -1);
  const wall = (id, x1, y1, x2, y2, o = {}) => put({ t: 'addWall', id: L + id, x1, y1, x2, y2, thick: 4.5, ...o });
  // a door by its middle, where its hinge is and which way it opens (points on the plan)
  const door = (w, at, inches, hinge, to, o = {}) => { const F = frame(w), wd = inches / 6, s = F.along(at) - wd / 2, nn = F.at(s + wd / 2), d = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]); out.push({ t: 'addDoor', id: `${L}d${n++}`, wall: w.id, s: Math.round(s * 1e4) / 1e4, width: wd, swing: (to[0] - nn.p[0]) * nn.n[0] + (to[1] - nn.p[1]) * nn.n[1] > 0 ? 1 : -1, hinge: d(F.at(s).p, hinge) < d(F.at(s + wd).p, hinge) ? 0 : 1, ...o }); };
  const piece = (sym, x, y, rot = 0, o = {}) => { const q = SYMBOLS[sym], b = q || CATALOG[sym]; out.push({ t: 'addFurn', id: `${L}f${n++}`, type: q ? q.base : sym, ...(q ? { sym } : {}), x, y, rot, w: b.w, d: b.d, h: b.h, ...o }); };
  const room = (x, y, name, use) => out.push({ t: 'setRoom', id: `${L}r${n++}`, x, y, set: { name, use } });

  // ---- the core, the same on every floor ----
  const T = { thick: 8 }, cw = wall('coreW', 62, N(62), 62, 60.5, T), ce = wall('coreE', 98, N(98), 98, 60.5, T);
  const sw = wall('stairS', 62, 37.5, 98, 37.5, T); wall('liftN', 62, 50, 98, 50, T); wall('coreS', 62, 60.5, 98, 60.5, T); wall('lift2', 77, 50, 77, 60.5, T); wall('riser', 92, 50, 92, 60.5, T);
  door(sw, [92.5, 37.5], 36, [95.5, 37.5], [92.5, 30]); door(W[`${L}liftN`], [95, 50], 24, [96, 50], [95, 45]);
  if (i < 13) out.push({ t: 'addStair', id: `${L}stair`, x: i ? 89.3 : 89, y: 33, a: Math.PI, width: 44, tread: 11, shape: 'U', side: 1, riser: 7 });
  if (!i) for (const [k, x] of [[1, 69.5], [2, 84.5]]) out.push({ t: 'addStair', id: `lift${k}`, x, y: 50.7, a: Math.PI / 2, width: 80, depth: 54, door: 42, tread: 11, shape: 'lift', to: null, skip: [] });
  room(94, 27, 'Stair', 'Stair hall'); room(80, 43.5, i ? 'Landing' : 'Lift lobby', 'Corridor'); room(69.5, 55, 'Lift 1', 'Shaft'); room(84.5, 55, 'Lift 2', 'Shaft'); room(95, 55, 'Risers', 'Shaft');

  // ---- a home's west half, drawn once; m mirrors it to the east ----
  const side = (m) => {
    const X = (x) => (m ? 160 - x : x), k = m ? 'e' : 'w', core = m ? ce : cw, G = (y) => X(Wt(y));
    const w = (id, x1, y1, x2, y2, o) => wall(k + id, X(x1), y1, X(x2), y2, o), d = (wl, at, inches, h, to, o) => door(wl, [X(at[0]), at[1]], inches, [X(h[0]), h[1]], [X(to[0]), to[1]], o);
    const f = (sym, x, y, rot = 0, o = {}) => { const q = SYMBOLS[sym] || CATALOG[sym], wd = ((rot % 2 ? o.d ?? q.d : o.w ?? q.w)) / 6; piece(sym, m ? 160 - x - wd : x, y, m && rot % 2 ? 4 - rot : rot, m ? { ...o, flip: true } : o); };
    const r = (x, y, a, b) => room(X(x), y, a, b);
    return { X, k, core, G, w, d, f, r, m };
  };
  const bedsA = ({ w, d, f, r, G, X, m }) => {      // bedroom with its own bathroom, on the north corner
    const a = w('a', 49, m ? N(111) : N(49), 49, 45); w('aS', X(G(45)), 45, 49, 45); w('bath1', 49, 33, 62, 33);
    d(a, [49, 23.9], 28, [49, 21], [53, 23.9]); d(a, [49, 41.6], 30, [49, 44], [44, 41.6]);
    f('bed_queen_made', 30, 30, 2); f('side', 26, 40); f('wardrobe', 44.5, 26, 1, { w: 60 }); f('shower_sq', 55.2, 26.6); f('wc_tank', 56.6, 21.4, 1); f('sink_single', 49.7, 29.1, 2);
    r(37, 26, 'Bedroom 1', 'Bedroom'); r(52, 26, 'Bath 1', 'Bath');
  };
  const bedB = ({ w, d, f, r, G, X }) => {
    const b = w('b', 43, 45, 43, 65); w('bS', X(G(65)), 65, 43, 65); d(b, [43, 48.6], 30, [43, 46], [38, 48.6]);
    f('bed_queen_made', 29, 54, 1); f('wardrobe', 25, 46, 0, { w: 60 }); r(27, 50, 'Bedroom 2', 'Bedroom');
    const h = w('b2', 50.5, 49, 50.5, 66); w('b2N', 50.5, 49, 62, 49); w('b2S', 50.5, 66, 62, 66); w('b2E', 62, 60.5, 62, 66); d(h, [50.5, 52.6], 30, [50.5, 50], [55, 52.6]);
    f('tub_alcove', 50.95, 60.2, 2); f('wc_tank', 56.6, 55.6, 1); f('sink_single', 57.8, 49.6, 1); r(54, 57, 'Bath 2', 'Bath');
  };
  const hall = ({ w, d, f, r, core }) => {
    const l = w('lau', 49, 38, 62, 38); d(l, [52.6, 38], 28, [50, 38], [52.6, 42]); d(core, [62, 43.7], 36, [62, 46.7], [56, 43.7]);
    f('block', 57.2, 33.5, 0, { w: 27, d: 24, h: 72, name: 'Washer and dryer' }); r(54.5, 35.5, 'Laundry', 'Storage'); r(46.5, 46, 'Living', 'Living');
  };
  const out2 = (x) => [x, S(x) + 6];
  if (kind === 'two') {
    wall('party', 80, 60.5, 80, S(80), { thick: 8 });
    for (const m of [0, 1]) {
      const H = side(m), { f, X } = H; bedsA(H); bedB(H); hall(H);
      f('kitchen_run', 62.6, 61, 0, { w: 72 }); f('range', 74.65, 61); f('fridge', 55.6, 66.4); f('island', 64.5, 72.2, 0);
      f('dine_rect6', 61, 84.5); f('rug', 32, 72, 0, { w: 120, d: 108 }); f('sofa', 47, 74, 1); f('coffee_r', 39, 78); f('chair_club', 31, 74, 3); f('chair_club', 31, 81.5, 3); f('bookcase', 30, 65.45, 0, { w: 60 }); f('plant', 53, 92.5);
      door(glass, [X(57), S(57)], 72, [X(54), S(57)], out2(X(57)));
    }
  }
  if (kind === 'one') {
    const H = side(0), E = side(1); bedsA(H); bedB(H); hall(H);
    // the east half: one large bedroom suite with a dressing room, and a laundry off the living room
    const { w, d, f, r, G, X } = E, a = w('a', 46, N(114), 46, 60.5), s = w('aS', X(G(60.5)), 60.5, 62, 60.5); w('bath1', 46, 33, 62, 33); w('dress', 46, 49, 62, 49);
    d(a, [46, 24], 28, [46, 21], [50, 24]); d(a, [46, 45.5], 32, [46, 48.5], [41, 45.5]); d(s, [41, 60.5], 34, [44, 60.5], [41, 56]); d(s, [52, 60.5], 30, [54.5, 60.5], [52, 66]);
    f('bed_king_made', 32, 29, 1); f('chair_club', 24, 46, 3); f('desk', 26, 56.1, 2); f('shower_seat', 51.2, 26.6, 2); f('wc_tank', 56.6, 20.8, 1); f('sink_single', 46.5, 29.1, 2, { w: 27 });
    f('wardrobe', 49.5, 33.45, 0, { w: 66 }); f('wardrobe', 49.5, 44.6, 2, { w: 66 }); f('block', 56.5, 49.5, 0, { w: 30, d: 26, h: 72, name: 'Washer and dryer' });
    r(36, 47, 'Main bedroom', 'Bedroom'); r(50, 24, 'Main bath', 'Bath'); r(50, 41, 'Dressing', 'Closet'); r(50, 55, 'Utility', 'Storage');
    piece('kitchen_run', 62.7, 61, 0, { w: 96 }); piece('range', 78.75, 61); piece('kitchen_run', 83.8, 61, 0, { w: 42 }); piece('fridge', 91, 61); piece('island', 70, 72.5, 0, { w: 120 });
    piece('dine_rect8', 98, 80); piece('rug', 32, 72, 0, { w: 120, d: 108 }); piece('sofa', 47, 74, 1); piece('coffee_r', 39, 78); piece('chair_club', 31, 74, 3); piece('chair_club', 31, 81.5, 3); piece('bookcase', 30, 65.45, 0, { w: 60 }); piece('lounge', 120, 72, 3); piece('plant', 128, 84); piece('bookcase', 126, 61, 0, { w: 48 });
    for (const x of [57, 103]) door(glass, [x, S(x)], 72, [x - 3, S(x)], out2(x));
  }
  if (kind === 'ground') {
    const bk = wall('bikeE', 50, 34, 50, 60.5); wall('bikeN', 50, 34, 62, 34); const loS = wall('bikeS', Wt(60.5), 60.5, 50, 60.5), lw = wall('loungeE', 50, 60.5, 50, S(50), { kind: 'glass', thick: 2 }), le = wall('workW', 98, 60.5, 98, S(98), { kind: 'glass', thick: 2 }), ps = wall('plantS', 98, 60.5, 160 - Wt(60.5), 60.5); void loS;
    door(cw, [62, 43.7], 42, [62, 47.2], [56, 43.7]); door(bk, [50, 54], 36, [50, 57], [44, 54]); door(lw, [50, 70], 36, [50, 73], [44, 70]); door(le, [98, 70], 36, [98, 73], [104, 70]); door(ps, [108, 60.5], 42, [111.5, 60.5], [108, 66]);
    door(glass, [74, S(74)], 72, [71, S(74)], out2(74)); door(glass, [92, N(92)], 36, [95, N(92)], [92, 8]); door(glass, [Wt(44), 44], 42, [Wt(44), 47.5], [10, 44]); door(glass, [160 - Wt(44), 44], 42, [140, 47.5], [150, 44]);
    for (let q = 0; q < 5; q++) piece('block', 34, 28 + q * 4.4, 0, { w: 70, d: 22, h: 42, name: 'Bike rack' });
    piece('reception', 84, 74, 1); piece('sofa', 56, 84, 3); piece('coffee', 64, 86, 1); piece('plant', 91, 92);
    piece('sofa_l', 28, 74); piece('coffee_r', 33, 86); piece('chair_club', 43, 86, 1); piece('meet8', 105, 78); piece('bookcase', 112, 61, 0, { w: 72 });
    piece('block', 108, 28, 0, { w: 84, d: 48, h: 72, name: 'Plant' }); piece('block', 112, 48, 0, { w: 96, d: 36, h: 48, name: 'Refuse bins' });
    room(30, 45, 'Bikes', 'Storage'); room(120, 42, 'Plant and refuse', 'Plant room'); room(80, 80, 'Entrance lobby', 'Lobby'); room(35, 80, 'Residents lounge', 'Living'); room(118, 90, 'Shared work room', 'Meeting room');
  } else {
    // the balcony: one screen between neighbours, chairs and planting
    if (kind === 'two') wall('screen', 80, S(80), 80, meet(edge, 0, 80, 1), { kind: 'glass', thick: 2, height: 72 });
    room(80 + 12, meet(edge, 0, 92, 1) - 2, 'Balcony', 'Terrace');
    for (const [x, q] of [[34, 'tree_multi'], [44, 'chair_shell'], [68, 'chair_shell'], [88, 'chair_shell'], [122, 'tree_flowering']]) { const b = SYMBOLS[q], t = q[0] === 't', dp = Math.min(...[0, 4, 9].map((k) => meet(edge, 0, x + k, 1))) - Math.max(...[0, 4, 9].map((k) => S(x + k))) - 2, w = t ? Math.min(54, Math.floor(dp) * 6) : b.w, y0 = Math.max(...[0, 4, 9].map((k) => S(x + k))) + 1; piece(q, x, Math.round(y0 + (dp - (t ? w : b.d) / 6) / 2), 0, { w, d: t ? w : b.d, h: b.h }); }
  }
  return out;
}
