// assets.js: the lab's furniture. Everything that has a detailed symbol in Stroom (src/symbols.js) is used as it is. The engine's plain
// sofa, armchair, counter and fridge have none yet, so they are drawn here in the same format: lines in inches, from the piece's own size.
//   { p: [[u, v]...], c: closed, f: hides what is under it, lv: 0 outline | 1 parts | 2 fine, dash }
import { ASSETS as STROOM } from '../../src/assets.js';
import { SYMBOLS } from '../../src/symbolset.js';
import { symbolOf, reachOf } from '../../src/symbols.js';

const TAU = Math.PI * 2, ell = (x, y, rx, ry = rx, a = 0, b = TAU, n = 28) => { const k = Math.max(4, Math.ceil((n * Math.abs(b - a)) / TAU)), full = Math.abs(b - a) >= TAU - 1e-9; return Array.from({ length: full ? k : k + 1 }, (_, i) => { const t = a + ((b - a) * i) / k; return [x + rx * Math.cos(t), y + ry * Math.sin(t)]; }); };
const rr = (x, y, w, h, r = 0) => { const q = (Array.isArray(r) ? r : [r, r, r, r]).map((a) => Math.max(0, Math.min(a, w / 2, h / 2))), o = []; [[x + q[0], y + q[0], Math.PI], [x + w - q[1], y + q[1], -Math.PI / 2], [x + w - q[2], y + h - q[2], 0], [x + q[3], y + h - q[3], Math.PI / 2]].forEach(([a, b, t], i) => (q[i] > 0.01 ? o.push(...ell(a, b, q[i], q[i], t, t + Math.PI / 2, 24)) : o.push([a, b]))); return o; };
const S = (p, lv = 0) => ({ p, c: true, f: true, lv }), C = (p, lv = 1, dash) => ({ p, c: true, lv, dash }), L = (p, lv = 1, dash) => ({ p, lv, dash });
const spin = (P, x, y, a) => { const c = Math.cos(a), s = Math.sin(a); return P.map(([u, v]) => [x + u * c - v * s, y + u * s + v * c]); };
const burner = (x, y, r) => [C(ell(x, y, r), 1), C(ell(x, y, r * 0.55, r * 0.55, 0, TAU, 18), 2), L([[x - r * 1.25, y], [x - r * 0.75, y]], 2), L([[x + r * 0.75, y], [x + r * 1.25, y]], 2), L([[x, y - r * 1.25], [x, y - r * 0.75]], 2), L([[x, y + r * 0.75], [x, y + r * 1.25]], 2)];
const bowl = (x, y, w, h) => [C(rr(x, y, w, h, 2.4), 1), C(rr(x + 1.2, y + 1.2, w - 2.4, h - 2.4, 1.8), 2), C(ell(x + w / 2, y + h / 2, 1.2, 1.2, 0, TAU, 12), 2)];
const cushion = (x, y, w, h, a = 0) => { const q = [[-w / 2, -h / 2 + 1], [0, -h / 2 + 0.2], [w / 2, -h / 2 + 1], [w / 2 - 0.6, 0], [w / 2, h / 2 - 1], [0, h / 2 - 0.2], [-w / 2, h / 2 - 1], [-w / 2 + 0.6, 0]]; return S(spin(q, x, y, a), 2); };

const DRAW = {
  // chaise: the last seat runs on to the full depth, and the rest of the sofa is seat deep (inches)
  sofa(w, d, { seats = 3, chaise = 0 } = {}) {
    const arm = Math.min(7, w * 0.1), D = chaise ? 36 : d, back = Math.min(9, D * 0.27), q = (w - 2 * arm) / seats, o = [];
    if (chaise) { const x = w - arm - q - 1; o.push(S([[4, 0], [w - 4, 0], [w - 1.2, 1.2], [w, 4], [w, d - 4], [w - 1.2, d - 1.2], [w - 4, d], [x + 4, d], [x + 1.2, d - 1.2], [x, d - 4], [x, D], [3, D], [0.9, D - 0.9], [0, D - 3], [0, 4], [1.2, 1.2]])); } else o.push(S(rr(0, 0, w, d, [5, 5, 4, 4])));
    o.push(L([[arm, back], [arm, D - 0.6]], 1), L([[w - arm, back], [w - arm, d - 0.6]], 1));
    for (let i = 0; i < seats; i++) { const x = arm + q * i, deep = chaise && i === seats - 1 ? d : D; o.push(S(rr(x + 0.5, back - 1, q - 1, deep - back + 0.2, [1.5, 1.5, 3, 3]), 1), S(rr(x + 0.8, 2, q - 1.6, back - 1.2, 2.8), 1), L([[x + 4, back - 3.2], [x + q - 4, back - 3.2]], 2)); }
    o.push(cushion(arm + 6, back + 4.5, 13, 11, -0.35), cushion(w - arm - 6, back + 4.5, 13, 11, 0.3)); return o;
  },
  armchair(w, d) { const a = w * 0.17; return [S(rr(0, 0, w, d, [w * 0.3, w * 0.3, 4, 4])), S(rr(a, d * 0.24, w - 2 * a, d * 0.74, [3, 3, 4, 4]), 1), L(ell(w / 2, d * 0.34, w * 0.36, d * 0.22, Math.PI * 1.06, Math.PI * 1.94), 1), L([[a + 3, d * 0.82], [w - a - 3, d * 0.82]], 2)]; },
  lounge(w, d) { const c = w / 2; return [S(rr(w * 0.2, d * 0.72, w * 0.6, d * 0.27, 4)), L([[w * 0.26, d * 0.855], [w * 0.74, d * 0.855]], 2), S(rr(w * 0.02, d * 0.2, 4.6, d * 0.3, 2)), S(rr(w * 0.98 - 4.6, d * 0.2, 4.6, d * 0.3, 2)), S(rr(w * 0.12, d * 0.16, w * 0.76, d * 0.46, [6, 6, 7, 7])), S(rr(w * 0.14, d * 0.02, w * 0.72, d * 0.21, [8, 8, 4, 4]), 1), L([[w * 0.2, d * 0.135], [w * 0.8, d * 0.135]], 2), L([[w * 0.2, d * 0.39], [w * 0.8, d * 0.39]], 2), C(ell(c, d * 0.5, 0.7, 0.7, 0, TAU, 8), 2)]; },
  coffee(w, d, { round = false } = {}) { if (round) return [S(ell(w / 2, d / 2, w / 2, d / 2, 0, TAU, 56)), C(ell(w / 2, d / 2, w / 2 - 1.6, d / 2 - 1.6, 0, TAU, 52), 2), C(spin(rr(-5, -3.6, 10, 7.2, 0.4), w * 0.4, d * 0.42, 0.4), 1), C(ell(w * 0.66, d * 0.62, 3.4), 1), C(ell(w * 0.66, d * 0.62, 1.5, 1.5, 0, TAU, 12), 2)]; return [S(rr(0, 0, w, d, 2)), C(rr(1.6, 1.6, w - 3.2, d - 3.2, 1.2), 2), C(spin(rr(-6, -4, 12, 8, 0.4), w * 0.28, d * 0.5, 0.08), 1), C(spin(rr(-4.6, -3, 9.2, 6, 0.4), w * 0.28, d * 0.48, -0.18), 2), C(ell(w * 0.72, d * 0.5, 4.4), 1), C(ell(w * 0.72, d * 0.5, 2, 2, 0, TAU, 12), 2)]; },
  side(w, d) { return [S(ell(w / 2, d / 2, w / 2, d / 2, 0, TAU, 40)), C(ell(w / 2, d / 2, w / 2 - 1.2, d / 2 - 1.2, 0, TAU, 36), 2), C(ell(w * 0.42, d * 0.44, w * 0.2), 1), C(ell(w * 0.42, d * 0.44, w * 0.08, w * 0.08, 0, TAU, 12), 2)]; },
  run(w, d) { const o = [S(rr(0, 0, w, d)), L([[0, 1.2], [w, 1.2]], 2), L([[0, d - 1.4], [w, d - 1.4]], 1)], n = Math.max(2, Math.round(w / 24)); for (let i = 1; i < n; i++) o.push(L([[(w * i) / n, d - 1.4], [(w * i) / n, d]], 1)); const x = w * 0.08; o.push(...bowl(x, 5, 14, d - 9.5), ...bowl(x + 15.4, 5, 11, d - 9.5), C(rr(x + 13.6, 2, 2, 7.5, 0.9), 1)); for (let i = 0; i < 5; i++) o.push(L([[x + 29.4 + i * 1.9, 6], [x + 29.4 + i * 1.9, d - 5.5]], 2)); const h = w * 0.64; o.push(C(rr(h, 2.6, 29, d - 5.4, 0.8), 1), ...burner(h + 7.6, 7.2, 3.4), ...burner(h + 21.4, 7.2, 2.7), ...burner(h + 7.6, d - 8.6, 2.7), ...burner(h + 21.4, d - 8.6, 3.4)); return o; },
  range(w, d) { return [S(rr(0, 0, w, d)), L([[0, 2.2], [w, 2.2]], 1), L([[0, d - 2.2], [w, d - 2.2]], 1), L([[w * 0.14, d - 0.4], [w * 0.86, d - 0.4]], 1), ...burner(w * 0.27, d * 0.32, 3.6), ...burner(w * 0.73, d * 0.32, 2.8), ...burner(w * 0.27, d * 0.68, 2.8), ...burner(w * 0.73, d * 0.68, 3.6), ...[0.2, 0.4, 0.6, 0.8].map((k) => C(ell(w * k, d - 1.3, 0.55, 0.55, 0, TAU, 8), 2))]; },
  island(w, d, { n = 3 } = {}) { const o = []; for (let i = 0; i < n; i++) { const x = (w * (i + 0.5)) / n; o.push(S(ell(x, d + 5, 8)), C(ell(x, d + 5, 6.2), 2)); } o.push(S(rr(0, 0, w, d, 1.2)), L([[0, d * 0.7], [w, d * 0.7]], 1, true), ...bowl(w * 0.5 - 9, d * 0.14, 18, d * 0.42), C(rr(w * 0.5 - 0.9, 1.4, 1.8, 7, 0.8), 1), C(spin(rr(-7, -4.6, 14, 9.2, 0.8), w * 0.2, d * 0.36, 0.06), 2), C(ell(w * 0.82, d * 0.36, 5), 1), C(ell(w * 0.82, d * 0.36, 3.2), 2)); return o; },
  fridge(w, d) { return [S(rr(0, 0, w, d - 3)), S(rr(0.4, d - 3, w / 2 - 0.6, 3, 0.8), 1), S(rr(w / 2 + 0.2, d - 3, w / 2 - 0.6, 3, 0.8), 1), L([[0, 2], [w, 2]], 2), L([[w / 2 - 2, d + 0.9], [w / 2 - 2, d]], 1), L([[w / 2 + 2, d + 0.9], [w / 2 + 2, d]], 1), L([[1.5, 3.5], [w - 1.5, d - 4.5]], 2, true), L([[w - 1.5, 3.5], [1.5, d - 4.5]], 2, true)]; },
  plant(w, d) { const x = w / 2, y = d / 2, o = [S(ell(x, y, w * 0.3, d * 0.3))]; for (let ring = 0; ring < 2; ring++) for (let i = 0; i < 9 - ring * 2; i++) { const a = (i * TAU) / (9 - ring * 2) + ring * 0.4, R = (w / 2) * (ring ? 0.62 : 1), at = (t, s) => [x + R * t * Math.cos(a + s), y + R * t * Math.sin(a + s)]; o.push(S([at(0.08, 0), at(0.34, -0.3), at(0.66, -0.24), at(1, 0.05), at(0.7, 0.28), at(0.36, 0.3)], ring), L([at(0.1, 0), at(0.86, 0.04)], 2)); } return o; },
  rug(w, d) { const o = [C(rr(0, 2, w, d - 4), 0), C(rr(4, 6, w - 8, d - 12), 1), C(rr(6, 8, w - 12, d - 16), 2)]; for (let x = 1.5; x < w; x += 3) o.push(L([[x, 2], [x, 0]], 2), L([[x, d - 2], [x, d]], 2)); return o; },
};
const own = (id, name, w, d, rooms, kind, alias, draw, opt) => ({ id, name, w, d, rooms: rooms.split(','), kind, alias, draw, opt, lab: true });
const LAB = [
  own('sofa3', 'Sofa for 3', 84, 36, 'Living', 'Seating', 'couch settee', 'sofa'), own('sofa2', 'Sofa for 2', 62, 35, 'Living', 'Seating', 'loveseat couch', 'sofa', { seats: 2 }), own('sofa_l', 'Sofa with chaise', 104, 64, 'Living', 'Seating', 'sectional corner couch', 'sofa', { seats: 3, chaise: 1 }),
  own('armchair', 'Armchair', 32, 34, 'Living,Bedroom', 'Seating', 'easy chair', 'armchair'), own('lounge', 'Lounge chair and stool', 33, 58, 'Living', 'Seating', 'recliner ottoman footstool', 'lounge'),
  own('coffee', 'Coffee table', 48, 24, 'Living', 'Tables', 'low table', 'coffee'), own('coffee_r', 'Round coffee table', 36, 36, 'Living', 'Tables', 'low table', 'coffee', { round: true }), own('side', 'Side table with lamp', 20, 20, 'Living,Bedroom', 'Tables', 'end table', 'side'),
  own('kitchen', 'Counter, sink and hob', 120, 25, 'Kitchen', 'Kitchen', 'worktop cooktop stove run', 'run'), own('island', 'Island with 3 stools', 84, 38, 'Kitchen', 'Kitchen', 'breakfast bar', 'island'), own('range', 'Range', 30, 27, 'Kitchen', 'Kitchen', 'stove oven cooker hob', 'range'), own('fridge', 'Fridge, two doors', 36, 33, 'Kitchen', 'Kitchen', 'refrigerator freezer', 'fridge'),
  own('plant', 'Potted plant', 26, 26, 'Living,Office', 'Planting', 'pot houseplant', 'plant'), own('rug', 'Rug', 96, 66, 'Living,Bedroom', 'Rugs', 'carpet', 'rug'),
];
export const PIECES = [...LAB, ...STROOM.filter((a) => SYMBOLS[a.id])];
const ORDER = ['Seating', 'Beds', 'Tables', 'Dining tables', 'Kitchen', 'Desks']; const rank = (k) => (ORDER.indexOf(k) + 1 || 99);
PIECES.sort((a, b) => rank(a.kind) - rank(b.kind) || a.kind.localeCompare(b.kind));
const BY = new Map(PIECES.map((a) => [a.id, a])); export const pieceOf = (id) => BY.get(id);
export const ROOMS = [...new Set(PIECES.flatMap((a) => a.rooms))].filter((r) => r !== 'Any room'), KINDS = [...new Set(PIECES.map((a) => a.kind))];
const memo = new Map();
export function linesOf(id, w, d) { const a = BY.get(id), k = `${id}|${w}|${d}`; let s = memo.get(k); if (!s) { s = a.lab ? DRAW[a.draw](w, d, a.opt || {}) : symbolOf(SYMBOLS[id].art, w, d); if (memo.size > 800) memo.clear(); memo.set(k, s); } return s; }
export const boxOf = (id, w, d) => reachOf(linesOf(id, w, d));

// Draw a piece: (cx, cy) its middle in pixels, k pixels to the inch, ang in radians. paper: what hides the lines under it. With paper null the
// hidden lines are cut away instead (the canvas must hold nothing else), so the glass shows through everything that is not a line.
export function drawPiece(g, id, { w, d, cx, cy, ang = 0, flip = false, k, ink = '#111211', paper = null, detail = null, weight = 1, alpha = 1 }) {
  const c = Math.cos(ang), s = Math.sin(ang), big = Math.max(w, d) * k, lv = detail ?? (big > 58 ? 2 : big > 22 ? 1 : 0), A = [1, 0.86, 0.6], B = [1.25, 0.85, 0.65];
  g.save(); g.lineJoin = g.lineCap = 'round'; g.globalAlpha = alpha;
  for (const q of linesOf(id, w, d)) {
    if (q.lv > lv || !q.p) continue; g.beginPath(); q.p.forEach(([u0, v0], i) => { const u = ((flip ? w - u0 : u0) - w / 2) * k, v = (v0 - d / 2) * k, x = cx + u * c - v * s, y = cy + u * s + v * c; i ? g.lineTo(x, y) : g.moveTo(x, y); }); if (q.c) g.closePath();
    if (q.f) { if (paper) { g.fillStyle = paper; g.fill(); } else { g.globalCompositeOperation = 'destination-out'; g.globalAlpha = 1; g.fill(); g.globalCompositeOperation = 'source-over'; } }
    g.setLineDash(q.dash ? [4, 3] : []); g.strokeStyle = ink; g.globalAlpha = alpha * A[q.lv]; g.lineWidth = B[q.lv] * weight; g.stroke(); g.globalAlpha = alpha;
  }
  g.restore();
}
// a library picture: the same lines, on nothing
export function thumb(cv, id, w, h, { ink, detail = null, dpr = Math.min(2, devicePixelRatio || 1), scale = null, ang = 0, weight = 1 } = {}) {
  const a = BY.get(id), b = boxOf(id, a.w, a.d), bw = b[2] - b[0], bh = b[3] - b[1], k = scale || Math.min((w - 4) / bw, (h - 4) / bh); cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, h);
  drawPiece(g, id, { w: a.w, d: a.d, cx: w / 2 - ((b[0] + b[2]) / 2 - a.w / 2) * k, cy: h / 2 - ((b[1] + b[3]) / 2 - a.d / 2) * k, ang, k, ink, detail, weight }); return k;
}
const plainText = (t) => String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]+/g, ' ');
export function find(q = '', { room = '', kind = '', only = null } = {}) { const W = plainText(q).split(' ').filter(Boolean); return PIECES.filter((a) => (!room || a.rooms.includes(room)) && (!kind || a.kind === kind) && (!only || only.includes(a.id)) && W.every((w) => ` ${plainText([a.name, a.alias, a.kind, a.rooms.join(' ')].join(' '))}`.includes(` ${w}`))); }

// Level 8 stores the engine's plain types. In the lab each is shown by its detailed symbol, at the size it was drawn
const SHOWN = { armchair: 'armchair', bed_queen: 'bed_queen_made', bed_twin: 'bed_twin_made', desk: 'desk_task', dining4: 'dine_rect6', vanity: 'sink_single', shower: 'shower_sq', sofa: 'sofa3', tub: 'tub_alcove', wardrobe: 'closet_hotel', toilet: 'wc_tank', kitchen_run: 'kitchen', fridge: 'fridge', Dresser: 'dresser', Nightstand: 'nightstand' };
export const shownAs = (f) => f.sym || SHOWN[f.name] || SHOWN[f.type] || null;

// favourites and the last ones placed, in this browser
const KEY = 'stroom-lab-shelf'; export const shelf = { fav: [], recent: [], size: 96, names: false, sizes: false, detail: 2 };
try { Object.assign(shelf, JSON.parse(localStorage.getItem(KEY) || '{}')); shelf.fav = shelf.fav.filter((x) => BY.has(x)); shelf.recent = shelf.recent.filter((x) => BY.has(x)); } catch (e) { /* nothing kept */ }
export const keepShelf = () => { try { localStorage.setItem(KEY, JSON.stringify(shelf)); } catch (e) { /* private window */ } };
