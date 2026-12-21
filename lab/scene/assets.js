// assets.js: the lab's furniture. Everything that has a detailed symbol in Stroom (src/symbols.js) is used as it is. The engine's plain
// sofa, armchair, counter and fridge are shown by the ones drawn for the Studio, which live there too since 2026-12-21.
//   { p: [[u, v]...], c: closed, f: hides what is under it, lv: 0 outline | 1 parts | 2 fine, dash }
import { ASSETS as STROOM } from '../../src/assets.js';
import { SYMBOLS } from '../../src/symbolset.js';
import { symbolOf, reachOf } from '../../src/symbols.js';


const own = (id, name, w, d, rooms, kind, alias, draw, opt) => ({ id, name, w, d, rooms: rooms.split(','), kind, alias, draw, opt, lab: true });
const LAB = [
  own('sofa3', 'Sofa for 3', 84, 36, 'Living', 'Seating', 'couch settee', 'sofa'), own('sofa2', 'Sofa for 2', 62, 35, 'Living', 'Seating', 'loveseat couch', 'sofa', { seats: 2 }), own('sofa_l', 'Sofa with chaise', 104, 64, 'Living', 'Seating', 'sectional corner couch', 'sofa', { seats: 3, chaise: 1 }),
  own('armchair', 'Armchair', 32, 34, 'Living,Bedroom', 'Seating', 'easy chair', 'armchair'), own('lounge', 'Lounge chair and stool', 33, 58, 'Living', 'Seating', 'recliner ottoman footstool', 'lounge'),
  own('coffee', 'Coffee table', 48, 24, 'Living', 'Tables', 'low table', 'coffee'), own('coffee_r', 'Round coffee table', 36, 36, 'Living', 'Tables', 'low table', 'coffee', { round: true }), own('side', 'Side table with lamp', 20, 20, 'Living,Bedroom', 'Tables', 'end table', 'side'),
  own('kitchen', 'Counter, sink and hob', 120, 25, 'Kitchen', 'Kitchen', 'worktop cooktop stove run', 'counter'), own('island', 'Island with 3 stools', 84, 38, 'Kitchen', 'Kitchen', 'breakfast bar', 'island'), own('range', 'Range', 30, 27, 'Kitchen', 'Kitchen', 'stove oven cooker hob', 'range'), own('fridge', 'Fridge, two doors', 36, 33, 'Kitchen', 'Kitchen', 'refrigerator freezer', 'fridge'),
  own('plant', 'Potted plant', 26, 26, 'Living,Office', 'Planting', 'pot houseplant', 'plant'), own('rug', 'Rug', 96, 66, 'Living,Bedroom', 'Rugs', 'carpet', 'rug'),
];
export const PIECES = [...LAB, ...STROOM.filter((a) => SYMBOLS[a.id] && !LAB.some((b) => b.id === a.id))];
const ORDER = ['Seating', 'Beds', 'Tables', 'Dining tables', 'Kitchen', 'Desks']; const rank = (k) => (ORDER.indexOf(k) + 1 || 99);
PIECES.sort((a, b) => rank(a.kind) - rank(b.kind) || a.kind.localeCompare(b.kind));
const BY = new Map(PIECES.map((a) => [a.id, a])); export const pieceOf = (id) => BY.get(id);
export const ROOMS = [...new Set(PIECES.flatMap((a) => a.rooms))].filter((r) => r !== 'Any room'), KINDS = [...new Set(PIECES.map((a) => a.kind))];
const memo = new Map();
export function linesOf(id, w, d) { const a = BY.get(id), k = `${id}|${w}|${d}`; let s = memo.get(k); if (!s) { s = a.lab ? symbolOf([a.draw, a.opt], w, d) : symbolOf(SYMBOLS[id].art, w, d); if (memo.size > 800) memo.clear(); memo.set(k, s); } return s; }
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
