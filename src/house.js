// house.js: the houses most of America lives in, laid out by the rhythm that makes them look right, from real parts: walls, windows, doors, a roof, columns. Nothing here is a picture of a house, and
// nothing remembers that a house was asked for: once it stands, every part is changed like any other. The rooms inside are the designer's to draw.
//
// Where the rhythm comes from is written in rules.js (rowHouse: the city's own guideline for Over-the-Rhine, read; houseKinds: the other styles, whose sizes are recalled, to verify).
// Plan in cells of 6 in, the street at the bottom. Sizes typed are those over the outside faces.
import { RULES } from './rules.js';
import { CELL_IN } from './walls.js';
import { dormerAt } from './dormer.js';
import { hoodOps } from './hood.js';
import { block, BLOCK } from './block.js';
import { frame } from './openings.js';

const R = RULES.rowHouse.value, SLAB = 12, r4 = (x) => Math.round(x * 1e4) / 1e4, up6 = (x) => Math.ceil(x / 6 - 1e-6) * 6;
const ROOF = { row: '#4a4f52', square: '#4a4f52', colonial: '#4a4f52', tudor: '#5b4d44', cape: '#6b6660', ranch: '#5b4d44', suburb: '#3c4043' };
const BRICK = '#8f4336', CREAM = '#e9e4c9', WHITE = '#f4f3ee';
export const STYLES = {
  row: { n: 'City brick row house', sub: 'Italianate, 1865 to 1890', w: 25, d: 50, wide: [14, 60], deep: [24, 90], floors: 3, most: 5, face: 'brick', color: BRICK, trim: CREAM },
  square: { n: 'Foursquare', sub: 'Early 1900s, hip roof and a full porch', w: 32, d: 32, wide: [24, 44], deep: [24, 44], floors: 2, least: 2, most: 3, face: 'brick', color: BRICK, trim: WHITE },
  colonial: { n: 'Brick Colonial', sub: 'Five windows wide, the door in the middle', w: 40, d: 28, wide: [26, 64], deep: [22, 44], floors: 2, most: 3, face: 'brick', color: BRICK, trim: WHITE },
  tudor: { n: 'Tudor', sub: '1890 to 1940, steep front gable', w: 38, d: 30, wide: [32, 60], deep: [24, 44], floors: 2, most: 3, face: 'brick', color: '#7a4a3a', trim: '#4a3a30' },
  cape: { n: 'Cape Cod', sub: 'One floor and two dormers', w: 36, d: 28, wide: [26, 50], deep: [22, 36], floors: 1, most: 1, face: 'lap', color: '#cfd2d1', trim: WHITE },
  ranch: { n: 'Brick ranch', sub: 'Long and low, wide eaves', w: 60, d: 28, wide: [44, 90], deep: [22, 40], floors: 1, most: 1, face: 'brick', color: '#a5654a', trim: WHITE },
  suburb: { n: 'New two-storey', sub: 'Front gable over the garage, siding', w: 46, d: 36, wide: [42, 70], deep: [28, 50], floors: 2, most: 2, face: 'lap', color: '#8f9698', trim: WHITE },
  block: BLOCK,
};
// wide, deep: between which sizes (feet) the rhythm of each kind still holds
// how many windows go across a front this wide (feet): the city's table, and the same rhythm on past its ends
export const across = (ft) => { for (const [least, n] of R.columns) if (ft >= least) return n + (least === R.columns[0][0] ? Math.max(0, Math.floor((ft - least - 10) / 8) + 1) : 0); return ft >= 12 ? 2 : 1; };

// the same steps somewhere else on the plan: dx, dy in whole cells
const moved = (q, dx, dy) => { const p = ([x, y]) => [r4(x + dx), r4(y + dy)], e = (k) => (k ? { ...k, at: p(k.at) } : k);
  if (q.t === 'addWall') return { ...q, x1: q.x1 + dx, x2: q.x2 + dx, y1: q.y1 + dy, y2: q.y2 + dy };
  if (q.t === 'addMember') return { ...q, el: { ...q.el, ...(q.el.at ? { at: p(q.el.at) } : {}), ...(q.el.a ? { a: e(q.el.a), b: e(q.el.b) } : {}) } };
  if (q.t === 'addShape') { const { o, ...f } = q.shape.at; return { ...q, shape: { ...q.shape, at: { ...f, o: [r4(o[0] + dx * CELL_IN), r4(o[1] + dy * CELL_IN), o[2]] } } }; } return q; };
export function houseAt(o, [x, y]) { const H = house(o), dx = Math.round(x - H.size[0]), dy = Math.round(y - H.size[1]); return { ...H, levels: H.levels.map((l) => ({ ...l, ops: l.ops.map((q) => moved(q, dx, dy)) })) }; }      // [x, y]: the middle of the house, in cells

export function house(o = {}) {
  if (o.style === 'block') return block(o);
  const S = STYLES[o.style] || STYLES.row, k = STYLES[o.style] ? o.style : 'row', ft = Math.min(S.wide[1], Math.max(S.wide[0], o.w || S.w)), fd = Math.min(S.deep[1], Math.max(S.deep[0], o.d || S.d)), N = Math.min(S.most, Math.max(S.least || 1, Math.round(o.floors || S.floors)));
  const thick = S.face === 'brick' ? 12 : 6, t = thick / CELL_IN, W = Math.round(ft * 2) - t, D = Math.round(fd * 2) - t, look = { face: S.face, color: o.color || S.color, course: S.face === 'brick' ? 2.67 : 6, trim: S.trim, casing: S.face === 'brick' ? 0 : 4 }, add = !!o.add, pre = o.id || 'h';
  const levels = [], facts = {}, out = (x) => x + t / 2;      // a place on a wall's line, as the distance from the outside corner
  const cols = (n, w) => Array.from({ length: n }, (_, i) => ((i + 0.5) * (w + t)) / n - t / 2);      // evenly over the whole front, corner to corner
  const wing = k === 'tudor' ? { x0: 0, x1: Math.round(W * 0.42), out: 4 } : k === 'suburb' ? { x0: W - Math.max(40, Math.round(W * 0.46)), x1: W, out: 8 } : null;
  const base = k === 'row' ? 24 : 30, win = k === 'row' ? { w: R.window.w, h: R.window.h, opens: 'hung', lights: [2, 1] } : k === 'colonial' || k === 'cape' ? { w: 36, h: 60, opens: 'hung', lights: [3, 2] } : k === 'tudor' ? { w: 60, h: 54, opens: 'pair', lights: [2, 3] } : { w: 36, h: 60, opens: 'hung', lights: k === 'square' ? [3, 1] : null };
  // the top of a row house: high enough for the cornice, and the space under it, over the windows of the top floor
  const storey = k === 'row' ? 132 : k === 'ranch' || k === 'cape' ? 108 : 114, topOf = (cor) => up6(base + win.h + R.lintel.h + R.underTop + cor), H = Array.from({ length: N }, () => storey); let cor = null;
  if (k === 'row') { let h = 0; for (let i = 0; i < 6; i++) { h = Math.round(R.cornice.h * ((N - 1) * storey + (H[N - 1] = Math.max(storey, topOf(h) + SLAB)))); } const all = H.reduce((a, b) => a + b, 0); cor = { h, out: Math.round(R.cornice.out * all), wide: R.cornice.bracket }; facts.cornice = h / all; }
  for (let f = 0; f < N; f++) {
    const ops = [], id = (x) => `${pre}${f}_${x}`, top = f === N - 1, plate = H[f] - SLAB, L = {}; let n = 0;
    const wall = (nm, x1, y1, x2, y2, more = {}) => { ops.push({ t: 'addWall', id: id(nm), x1, y1, x2, y2, thick, look: { ...look, ...(more.cornice ? { cornice: more.cornice } : {}) } }); const w = { id: id(nm), x1, y1, x2, y2, l: Math.hypot(x2 - x1, y2 - y1), taken: [] }; return (L[nm] = w); };
    const made = (q) => { const m = { opens: q.opens }; if (q.lights) m.lights = q.lights; if (k === 'row') { m.lintel = { h: R.lintel.h, past: R.lintel.past }; m.sill = { out: R.sill.out, h: R.sill.h, past: R.sill.past }; } return m; };
    // a window by its middle along the wall; what is in the way of another opening is left out
    const put = (w, at, q = win, sill = base) => { const wd = q.w / CELL_IN, s = r4(at - wd / 2); if (s < 1.5 || s + wd > w.l - 1.5 || w.taken.some(([a, b]) => s < b + 1.5 && s + wd > a - 1.5)) return; w.taken.push([s, s + wd]); const head = Math.min(sill + q.h, plate - 8); ops.push({ t: 'addWin', id: id(`n${n++}`), wall: w.id, s, width: r4(wd), sill, head, make: made(q) }); return (wd * CELL_IN * (head - sill)); };
    // the ground lies a floor's thickness below the floor: a door has a step before it, and a garage its own floor down there
    const step = (w, a, b, y0) => { const n = w.x2 > w.x1 ? 1 : -1, Y = y0 ?? w.y1 + n * t / 2, x = [a, b].map((q) => w.x1 + n * q).sort((p, q) => p - q), y = [Y, Y + n * 6].sort((p, q) => p - q); ops.push({ t: 'addShape', id: id(`step${w.id}`), shape: { make: 'extrude', as: 'floor', name: 'Step', look: { face: 'plain', color: '#cfd2d1' }, at: { o: [0, 0, -SLAB], u: [1, 0, 0], v: [0, 1, 0] }, profile: { pts: [[x[0], y[0]], [x[1], y[0]], [x[1], y[1]], [x[0], y[1]]].map((p) => ({ p: p.map((v) => r4(v * CELL_IN)) })) }, h: SLAB / 2 } }); };
    const door = (w, at, q = {}) => { const wd = (q.w || 36) / CELL_IN, s = r4(at - wd / 2); w.taken.push([s, s + wd]); ops.push({ t: 'addDoor', id: id(`d${n++}`), wall: w.id, s, width: r4(wd), head: q.head || 80, swing: q.swing ?? -1, hinge: 0, ...(q.up ? { up: q.up, low: SLAB } : {}), ...(q.glass ? { glass: true } : {}), ...(q.make ? { make: q.make } : {}) }); if (!q.up && !f && q.step !== false) step(w, s - 1, s + wd + 1); return (q.w || 36) * (q.head || 80); };
    // ---- the walls: the front from left to right, then round
    const fronts = []; if (wing) { const y = D + wing.out; if (wing.x0 > 0) fronts.push(wall('S1', 0, D, wing.x0, D)); if (wing.x0 > 0) wall('J1', wing.x0, D, wing.x0, y); fronts.push((L.wing = wall('SW', wing.x0, y, wing.x1, y))); if (wing.x1 < W) { wall('J2', wing.x1, y, wing.x1, D); fronts.push(wall('S2', wing.x1, D, W, D)); } } else fronts.push(wall('S', 0, D, W, D, top && cor ? { cornice: cor } : {}));
    wall('E', W, wing && wing.x1 === W ? D + wing.out : D, W, 0); wall('N', W, 0, 0, 0); wall('W', 0, 0, 0, wing && wing.x0 === 0 ? D + wing.out : D);
    // ---- the front
    let area = 0; const count = (a) => { area += a || 0; };
    if (k === 'row') { const C = cols(across(ft), W); if (!f) count(door(L.S, C.at(-1), { w: 36, head: base + win.h, make: { style: 'six', over: base + win.h - 86, lintel: { h: R.lintel.h, past: R.lintel.past } } })); for (const c of C) count(put(L.S, c)); facts.columns = C.length; }
    else if (k === 'square') { const C = [0.24, 0.76].map((q) => q * W); if (!f) { count(door(L.S, C[1], { w: 36 + 24, head: 80 + 12, step: false, make: { style: 'craftsman', sides: [12, 12], over: 12 } }));  count(put(L.S, C[0], { ...win, w: 72, opens: 'slide', lights: null })); } else for (const c of C) for (const s of [-1, 1]) count(put(L.S, c + s * 4)); }
    else if (k === 'colonial' || k === 'cape') { const C = cols(ft >= 34 ? 5 : 3, W), m = (C.length - 1) / 2; C.forEach((c, i) => { if (!f && i === m) count(door(L.S, c, k === 'colonial' ? { w: 36 + 24, head: 80 + 12, make: { style: 'six', sides: [12, 12], over: 12 } } : { w: 36, make: { style: 'six' } })); else count(put(L.S, c)); }); }
    else if (k === 'tudor') { count(put(L.wing, L.wing.l / 2, f ? win : { ...win, w: 84, lights: [3, 3] })); const S2 = L.S2; if (!f) { count(door(S2, 8, { w: 36, head: 84, make: { style: 'planks' } })); count(put(S2, S2.l * 0.68)); } else for (const q of [0.25, 0.72]) count(put(S2, S2.l * q, { ...win, w: 48 })); }
    else if (k === 'ranch') { count(door(L.S, W * 0.46, { w: 36, make: { style: 'craftsman' } })); count(put(L.S, W * 0.3, { w: 96, h: 60, opens: 'fixed' }, 24)); for (const q of [0.6, 0.74, 0.89]) count(put(L.S, W * q, { w: 48, h: 42, opens: 'slide' }, 42)); count(put(L.S, W * 0.1, { w: 48, h: 42, opens: 'slide' }, 42)); }
    else if (k === 'suburb') { if (!f) count(door(L.wing, L.wing.l / 2, { w: 192, head: 84, up: 'sectional' })); else for (const s of [-1, 1]) count(put(L.wing, L.wing.l / 2 + s * 6)); const S1 = L.S1; if (S1) { if (!f) { count(door(S1, S1.l - 7, { w: 36 + 14, head: 80, make: { style: 'craftsman', sides: [14, 0] } })); count(put(S1, (S1.l - 12) / 2, { ...win, w: 60, opens: 'slide' })); } else for (const c of cols(Math.max(2, Math.round(S1.l / 14)), S1.l)) count(put(S1, c)); } }
    if (f === Math.min(1, N - 1)) facts.share = area / ((W + t) * CELL_IN * H[f]);
    // ---- something new at the back: lower than the house, flat, of glass and another material, with a joint between the two, so that new work shows as new work
    if (add && !f) { const a0 = Math.round(W * 0.16), a1 = Math.round(W * 0.84), deep = 32, j = 4, nl = { face: 'board', color: '#26282a', course: 8, trim: '#26282a', casing: 0 }, nw = (nm, x1, y1, x2, y2, gl = true) => { ops.push({ t: 'addWall', id: id(nm), x1, y1, x2, y2, thick: 6, look: nl }); const l = Math.hypot(x2 - x1, y2 - y1); if (gl) { const s = 1.5, wd = l - 3; ops.push({ t: 'addWin', id: id(`n${n++}`), wall: id(nm), s, width: r4(wd), sill: 2, head: Math.min(100, plate - 8), make: { opens: 'fixed', lights: [Math.max(1, Math.round(wd / 8)), 1], lintel: false, trim: false, sill: false } }); } };
      const b0 = a0 + 3, b1 = a1 - 3; nw('j1', b0, 0, b0, -j, false); nw('a1', b0, -j, a0, -j, false); nw('a2', a0, -j, a0, -j - deep); nw('a3', a0, -j - deep, a1, -j - deep); nw('a4', a1, -j - deep, a1, -j); nw('a5', a1, -j, b1, -j, false); nw('j2', b1, -j, b1, 0, false);
      const s = W - b1 + 2, wd = b1 - b0 - 4; L.N.taken.push([W - a1 - 1, W - a0 + 1]); ops.push({ t: 'addWin', id: id(`n${n++}`), wall: L.N.id, s, width: wd, sill: 0, head: 96, fill: 'none' }); }
    // ---- the other sides
    const chim = ['colonial', 'cape', 'tudor'].includes(k) && o.chimney !== false; if (chim) L.E.taken.push([D / 2 - 7 + (wing?.x1 === W ? wing.out : 0), D / 2 + 7 + (wing?.x1 === W ? wing.out : 0)]);
    const back = k === 'ranch' ? 5 : Math.max(2, Math.round((W + t) / 16)), sides = Math.max(1, Math.round((D + t) / (k === 'row' ? 24 : 22)));
    if (!f && !add) door(L.N, W * 0.3, { w: 36, glass: true }); const plain = k === 'tudor' ? { ...win, w: 48 } : k === 'ranch' ? { w: 48, h: 42, opens: 'slide' } : win, sl = k === 'ranch' ? 42 : base; for (const c of cols(back, W)) put(L.N, c, plain, sl);
    if (!(k === 'row' && o.party !== false)) for (const q of ['E', 'W']) for (const c of cols(sides, D)) put(L[q], q === 'W' ? c : L.E.l - c, plain, sl);
    const over = (d, z) => r4(d.shape.at.o[2] - d.shape.slope.stands.h + z);      // heights in the front of a dormer are kept over the floor (dormer.js, footAt)
    const worn = (L_) => L_.map((q) => (q.t === 'addWall' ? { ...q, look: { ...look, face: 'lap', color: S.trim, course: 6, casing: 3 } } : { ...q, shape: { ...q.shape, look: { color: ROOF[k], trim: S.trim, course: 5 } } }));
    // ---- the roof, on the walls, out to their outside faces
    const e = t / 2, inch = (p) => p.map((x) => r4(x * CELL_IN)), roof = (nm, [x0, y0, x1, y1], on, sl_, z = plate) => { const sh = { make: 'extrude', as: 'roof', name: nm === 'roof' ? 'Roof' : nm === 'porch' ? 'Porch roof' : 'Front gable', at: { o: [0, 0, z], u: [1, 0, 0], v: [0, 1, 0] }, profile: { pts: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map((p) => ({ p: inch(p) })) }, look: { color: ROOF[k], trim: k === 'row' ? CREAM : S.trim, course: 5 }, slope: { thick: 9, ...(on ? { on: on.map((q) => L[q].id) } : {}), ...sl_ } }; ops.push({ t: 'addShape', id: id(nm), shape: sh }); return { ...sh, id: id(nm) }; };
    if (top) {
      const box = [-e, -e, W + e, D + e], ends = { 1: null, 3: null };
      if (k === 'row') roof('roof', box, ['N', 'E', 'S', 'W'], { pitch: R.pitch, over: cor.out, rake: 0, by: ends });
      else if (k === 'square') { const m = roof('roof', box, ['N', 'E', 'S', 'W'], { pitch: 6, over: 24 }); const d = dormerAt(m, [W * 3 - 48, (D + e) * 6 - 42], [W * 3 + 48, (D + e) * 6 - 42], { roof: id('dor'), walls: ['a', 'b', 'c'].map((x) => id(`dw${x}`)) }, { pitch: 5, over: 12, thick: 7, wall: 6, h: 42 }); if (d.ops) { ops.push(...worn(d.ops)); ops.push({ t: 'addWin', id: id(`n${n++}`), wall: id('dwa'), s: 4, width: 8, sill: over(d, 10), head: over(d, 36), make: { opens: 'slide', lights: null } }); } facts.dormer = d.say || true; }
      else if (k === 'colonial') roof('roof', box, ['N', 'E', 'S', 'W'], { pitch: 8, over: 10, rake: 4, by: ends });
      else if (k === 'cape') { const m = roof('roof', box, ['N', 'E', 'S', 'W'], { pitch: 12, over: 8, rake: 4, by: ends }); for (const [i, q] of [0.26, 0.74].entries()) { const y = (D + e) * 6 - 36, d = dormerAt(m, [W * 6 * q - 30, y], [W * 6 * q + 30, y], { roof: id(`dor${i}`), walls: ['a', 'b', 'c'].map((x) => id(`dw${i}${x}`)) }, { pitch: 10, over: 8, thick: 7, wall: 6, h: 60 }); facts.dormer = d.say || true; if (d.ops) { ops.push(...worn(d.ops)); ops.push({ t: 'addWin', id: id(`n${n++}`), wall: id(`dw${i}a`), s: 2.5, width: 5, sill: over(d, 14), head: over(d, 54), make: { opens: 'hung', lights: [3, 2] } }); } } }
      else if (k === 'ranch') roof('roof', box, ['N', 'E', 'S', 'W'], { pitch: 4, over: 24 });
      else if (wing) { const tu = k === 'tudor'; roof('roof', box, ['N', 'E', 'W', ...(L.S1 ? ['S1'] : []), ...(L.S2 ? ['S2'] : [])], { pitch: tu ? 12 : 7, over: 12, rake: tu ? 6 : 12, by: ends }); roof('front', [wing.x0 - e, D + e, wing.x1 + e, D + wing.out + e], ['SW'], { pitch: tu ? 14 : 8, over: 10, rake: tu ? 4 : 10, by: { 2: null, 0: { meets: true } } }); }
    }
    // ---- the full porch: a hip roof against the front on real columns
    if (k === 'square' && !f) { const y0 = D + e, y1 = y0 + 16; roof('porch', [-e, y0, W + e, y1], null, { pitch: 3, over: 12, by: { 0: { meets: true } } }, 96); const yc = y1 - 1.2, X = [0, 1, 2, 3].map((q) => r4(1 + ((W - 2) * q) / 3)); ops.push({ t: 'addShape', id: id('deck'), shape: { make: 'extrude', as: 'floor', name: 'Porch floor', at: { o: [0, 0, -SLAB], u: [1, 0, 0], v: [0, 1, 0] }, profile: { pts: [[-e, y0], [W + e, y0], [W + e, y1], [-e, y1]].map((p) => ({ p: inch(p) })) }, h: SLAB - 1 } }); step(L.S, 0.76 * W - 6, 0.76 * W + 6, y1);
      X.forEach((x, q) => ops.push({ t: 'addMember', kind: 'column', id: id(`c${q}`), el: { at: [x, yc], sec: { mat: 'timber', grade: 'TDF1', b: 7.5, d: 7.5 }, out: { k: 'wrap', t: 1 }, look: { face: 'plain', color: S.trim } } })); X.slice(1).forEach((x, q) => ops.push({ t: 'addMember', kind: 'beam', id: id(`b${q}`), el: { role: 'beam', a: { at: [X[q], yc], on: id(`c${q}`) }, b: { at: [x, yc], on: id(`c${q + 1}`) }, over: [0, 0], sec: { mat: 'built', grade: 'DF2', b: 1.5, d: 9.25, n: 3 }, top: 96, look: { face: 'plain', color: S.trim } } })); }
    // ---- a chimney on the outside of the gable end, with its flue: from the ground to two feet over the ridge beside it (rules.js, chimneyTop)
    if (chim && !f) { const pitch = { colonial: 8, cape: 12, tudor: 12 }[k], ridge = H.slice(0, -1).reduce((a, b) => a + b, 0) + H[N - 1] - SLAB + (pitch / 12) * (D + t) * 3 + 9 * Math.hypot(1, pitch / 12), top_ = Math.ceil(ridge + RULES.chimneyTop.value.near), x0 = (W + e) * 6, y0 = (D / 2) * 6 - 30, pr = (a, b, c, d) => ({ pts: [[a, b], [c, b], [c, d], [a, d]].map((p) => ({ p: p.map(r4) })) }), at = (z) => ({ o: [0, 0, z], u: [1, 0, 0], v: [0, 1, 0] });
      ops.push({ t: 'addShape', id: id('chimney'), shape: { make: 'extrude', as: 'mass', name: 'Chimney', chimney: true, look: { face: 'brick', color: S.face === 'brick' ? S.color : BRICK, course: 2.67 }, at: at(-SLAB), profile: pr(x0, y0, x0 + 30, y0 + 60), holes: [pr(x0 + 8, y0 + 12, x0 + 20, y0 + 24)], h: top_ + SLAB } });
      ops.push({ t: 'addShape', id: id('cap'), shape: { make: 'extrude', as: 'trim', name: 'Chimney cap', chimney: true, look: { face: 'plain', color: '#cfd2d1' }, at: at(top_), profile: pr(x0 - 2, y0 - 2, x0 + 32, y0 + 62), holes: [pr(x0 + 8, y0 + 12, x0 + 20, y0 + 24)], h: 3 } }); }
    if (!f) { ops.unshift({ t: 'setSite', set: { ground: -SLAB } }); const kind = { suburb: 'gable', tudor: 'gable', ranch: null }[k]; if (kind) { const M = { walls: {}, doors: {}, shapes: {} }; for (const q of ops) { if (q.t === 'addWall') M.walls[q.id] = q; if (q.t === 'addDoor') M.doors[q.id] = q; } const d = Object.values(M.doors).find((q) => !q.up && M.walls[q.wall].x2 > M.walls[q.wall].x1), w = d && M.walls[d.wall]; if (d) ops.push(...hoodOps(M, d.id, kind, frame(w).at(0).n[1] > 0 ? 1 : -1, (p) => id(`hood${p}`)).map((q) => (q.shape.hood.part === 'roof' ? { ...q, shape: { ...q.shape, look: { color: ROOF[k], trim: S.trim, course: 5 } } } : q))); } }
    levels.push({ name: f ? `Floor ${f + 1}` : 'Ground floor', height: H[f], ops });
  }
  const area = N * (W + t) * (D + t) / 4; return { style: k, name: S.n, levels, facts: { ...facts, ratio: win.h / win.w, sf: Math.round(area), high: H.reduce((a, b) => a + b, 0) }, size: [ft, fd, N] };
}
