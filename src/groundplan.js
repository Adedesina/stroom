// groundplan.js: the ground in plan (2026-12-24). Each kind has its own hand, as in a landscape drawing: grass a scatter of short strokes, a bed fine bark, paving its joints in real feet, gravel
// small rounds. The pattern lies on the plan, not on the screen, so it stays with the ground when the plan is moved. The name and the square feet stand in the middle of the piece.
import { within, offEdge } from './ground.js';
import { boxOf } from './walls.js';

const TONE = { lawn: ['rgba(126,152,88,0.20)', 'rgba(86,112,52,0.55)'], bed: ['rgba(139,104,74,0.20)', 'rgba(104,72,46,0.55)'], paving: ['rgba(255,255,255,0.75)', 'rgba(60,60,58,0.34)'], gravel: ['rgba(190,184,172,0.26)', 'rgba(94,88,78,0.55)'], asphalt: ['rgba(70,72,78,0.24)', 'rgba(40,42,46,0.3)'], concrete: ['rgba(150,148,140,0.16)', 'rgba(60,60,58,0.26)'] }, INKED = { lawn: ['#ffffff', 'rgba(17,18,17,0.42)'], bed: ['#ffffff', 'rgba(17,18,17,0.5)'], paving: ['#ffffff', 'rgba(17,18,17,0.4)'], gravel: ['#ffffff', 'rgba(17,18,17,0.5)'], asphalt: ['#ececec', 'rgba(17,18,17,0.3)'], concrete: ['#ffffff', 'rgba(17,18,17,0.3)'] };
// a street: its road, its planting strip and its sidewalk each in its own hand, the curb as two lines, and what is painted on it
const PARTS = { road: 'asphalt', strip: 'lawn', walk: 'concrete' };
function drawStreet(g, q, o) {
  for (const p of q.parts) if (PARTS[p.k]) drawGround(g, { is: PARTS[p.k], rings: p.rings }, { ...o, on: false, thin: true, bare: p.k === 'road' && q.parts.some((x) => x.k === 'curb') }); const { X, Y } = o; g.save(); for (const p of q.parts) if (p.k === 'curb') { pathOf(g, p.rings, X, Y); g.fillStyle = '#ffffff'; g.fill('evenodd'); g.strokeStyle = 'rgba(17,18,17,0.8)'; g.lineWidth = 0.7; g.stroke(); }
  for (const m of q.marks) { pathOf(g, m.rings, X, Y); g.fillStyle = m.mat === 'linewhite' ? '#ffffff' : o.paper ? '#ffffff' : '#c99a1c'; g.fill('evenodd'); if (o.paper) { g.strokeStyle = 'rgba(17,18,17,0.5)'; g.lineWidth = 0.4; g.stroke(); } }
  if (o.on) { pathOf(g, q.rings, X, Y); g.strokeStyle = '#111211'; g.lineWidth = 1.8; g.stroke(); } g.restore();
}
const tiles = new Map(), dice = (n) => { let s = n; return () => (s = (s * 16807) % 2147483647) / 2147483647; };
// one tile of a pattern, drawn sharp for this screen. size: its side in screen pixels
function tile(is, size, ink, k) {
  const key = `${is}|${size.toFixed(2)}|${ink}|${k}`; if (tiles.has(key)) return tiles.get(key); const c = document.createElement('canvas'), n = Math.max(8, Math.round(size * k)); c.width = c.height = n; const g = c.getContext('2d'), r = dice(is.length * 977 + 7); g.scale(n / size, n / size); g.strokeStyle = g.fillStyle = ink; g.lineCap = 'round';
  const all = (x, y, f) => { for (const a of [-size, 0, size]) for (const b of [-size, 0, size]) f(x + a, y + b); };
  if (is === 'lawn') { g.lineWidth = 0.75; for (let i = 0; i < 20; i++) { const x = r() * size, y = r() * size, a = (r() - 0.5) * 0.9, l = 2.2 + r() * 1.8; all(x, y, (p, q) => { g.beginPath(); g.moveTo(p, q); g.lineTo(p + Math.sin(a) * l, q - Math.cos(a) * l); g.stroke(); }); } }
  else if (is === 'bed') { g.lineWidth = 1; for (let i = 0; i < 30; i++) { const x = r() * size, y = r() * size, a = r() * Math.PI, l = 1.2 + r() * 2.4; all(x, y, (p, q) => { g.beginPath(); g.moveTo(p, q); g.lineTo(p + Math.cos(a) * l, q + Math.sin(a) * l); g.stroke(); }); } }
  else if (is === 'gravel') { g.lineWidth = 0.6; for (let i = 0; i < 26; i++) { const x = r() * size, y = r() * size, q0 = 0.7 + r() * 1.1; all(x, y, (p, q) => { g.beginPath(); g.ellipse(p, q, q0 * 1.25, q0, r() * 3, 0, 6.3); g.stroke(); }); } }
  else if (is === 'asphalt') { for (let i = 0; i < 26; i++) { const x = r() * size, y = r() * size; g.fillRect(x, y, 0.9, 0.9); } }
  else if (is === 'concrete') { g.lineWidth = 0.7; g.beginPath(); g.moveTo(0, 0.35); g.lineTo(size, 0.35); g.moveTo(0.35, 0); g.lineTo(0.35, size); g.stroke(); }
  else { g.lineWidth = 0.7; const h = size / 2; g.beginPath(); g.moveTo(0, 0.35); g.lineTo(size, 0.35); g.moveTo(0, h + 0.35); g.lineTo(size, h + 0.35); g.moveTo(0.35, 0); g.lineTo(0.35, h); g.moveTo(h + 0.35, h); g.lineTo(h + 0.35, size); g.stroke(); }
  if (tiles.size > 40) tiles.delete(tiles.keys().next().value); tiles.set(key, c); return c;
}
const pathOf = (g, R, X, Y) => { g.beginPath(); for (const r of R) { r.forEach(([x, y], i) => (i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y)))); g.closePath(); } };
// the way paving is laid: along the longest straight edge it has
const layOf = (R) => { let a = 0, m = 0; for (const r of R) for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l > m + 1e-6) { m = l; a = Math.atan2(q[1] - p[1], q[0] - p[0]); } } a = ((a % (Math.PI / 2)) + Math.PI / 2) % (Math.PI / 2); return a > Math.PI / 4 ? a - Math.PI / 2 : a; };
// S: pixels to a cell. paper: a printed sheet, in ink alone
export function drawGround(g, q, { X, Y, S, paper = false, ghost = false, on = false, thin = false, bare = false }) {
  if (!q.rings.length) return; if (q.parts) return drawStreet(g, q, { X, Y, S, paper, ghost, on }); const [tone, ink] = (paper ? INKED : TONE)[q.is], T = g.getTransform(), k = Math.max(1, Math.min(3, Math.hypot(T.a, T.b))); g.save(); pathOf(g, q.rings, X, Y); if (!paper) { g.fillStyle = '#ffffff'; if (!ghost) g.fill('evenodd'); } g.fillStyle = tone; g.fill('evenodd');
  let size = 44, turn = 0, at = [X(0), Y(0)]; if (q.is === 'paving') { let ft = 4; while (ft * 2 * S < 13) ft *= 2; size = ft * 2 * S; turn = layOf(q.rings); const p = q.rings[0][0]; at = [X(p[0]), Y(p[1])]; } if (q.is === 'concrete') { let ft = 5; while (ft * 2 * S < 9) ft *= 2; size = ft * 2 * S; turn = layOf(q.rings); const p = q.rings[0][0]; at = [X(p[0]), Y(p[1])]; }
  const c = tile(q.is, size, ink, k), P = g.createPattern(c, 'repeat'); P.setTransform(new DOMMatrix().translate(at[0], at[1]).rotate((turn * 180) / Math.PI).scale(size / c.width)); g.fillStyle = P; g.fill('evenodd'); g.strokeStyle = on ? '#111211' : paper ? 'rgba(17,18,17,0.9)' : 'rgba(40,42,38,0.62)'; g.lineWidth = on ? 1.8 : thin ? 0.6 : 0.9; g.lineJoin = 'round'; if (!bare) g.stroke(); g.restore();
}
// the roomiest point of a piece, for its name: [x, y, how far to its edge]
const spots = new WeakMap();
export function roomiest(R) { if (spots.has(R)) return spots.get(R); const B = boxOf(R.flat()), w = B[2] - B[0], h = B[3] - B[1]; let best = [(B[0] + B[2]) / 2, (B[1] + B[3]) / 2, -1], s = Math.max(w, h) / 24; const look = (x0, y0, x1, y1, st) => { for (let y = y0 + st / 2; y < y1; y += st) for (let x = x0 + st / 2; x < x1; x += st) if (within(R, [x, y])) { const d = offEdge(R, [x, y]); if (d > best[2] + 1e-6) best = [x, y, d]; } }; look(B[0], B[1], B[2], B[3], s); if (best[2] < 0) look(B[0], B[1], B[2], B[3], s / 4); for (let i = 0; i < 3; i++) { const [x, y] = best; look(x - s, y - s, x + s, y + s, (s *= 0.4)); } spots.set(R, best); return best; }
export const sfSay = (n) => `${n < 10 ? n.toFixed(1) : Math.round(n).toLocaleString('en-US')} sq ft`;
export function nameGround(g, q, { X, Y, S, paper = false, boxes = null, font = 'Helvetica Neue, Helvetica, Arial, sans-serif' }) {
  let [x, y, d] = roomiest(q.rings); const room = d * S * 2, a = q.name, b = sfSay(q.sf); if (d < 0) return; g.save(); g.font = `500 11px ${font}`; const w = Math.max(g.measureText(a).width, g.measureText(b).width); let l = -Infinity, r = Infinity; for (const R of q.rings) for (let i = 0, j = R.length - 1; i < R.length; j = i++) { const [a, b] = [R[i], R[j]]; if (a[1] > y !== b[1] > y) { const c = a[0] + ((y - a[1]) * (b[0] - a[0])) / (b[1] - a[1]); if (c <= x) l = Math.max(l, c); else r = Math.min(r, c); } } const wide = (r - l) * S; x = Math.max(l + (w / 2 + 5) / S, Math.min(r - (w / 2 + 5) / S, x)); if (room < 26 || wide < w + 10) { g.restore(); return; } g.textAlign = 'center'; g.textBaseline = 'middle';
  const box = [X(x) - w / 2 - 3, Y(y) - 14, X(x) + w / 2 + 3, Y(y) + 14]; if (boxes?.some((o) => o[0] < box[2] && o[2] > box[0] && o[1] < box[3] && o[3] > box[1])) { g.restore(); return; } boxes?.push(box); if (q.sh.ground.mix?.length) plate(g, box, paper); g.lineJoin = 'round'; g.lineWidth = 4; g.strokeStyle = paper ? '#ffffff' : 'rgba(250,250,247,0.86)'; for (const [t, dy, f] of [[a, -6.5, 500], [b, 6.5, 400]]) { g.font = `${f} ${f === 500 ? 11 : 10}px ${font}`; g.strokeText(t, X(x), Y(y) + dy); g.fillStyle = f === 500 ? '#111211' : 'rgba(17,18,17,0.62)'; g.fillText(t, X(x), Y(y) + dy); } g.restore();
}
// the edge of a site drawn by hand: the long and short dashes of a boundary
export function drawSiteEdge(g, R, { X, Y, on = false, paper = false }) { g.save(); pathOf(g, R, X, Y); g.setLineDash([16, 5, 3, 5]); g.strokeStyle = on ? '#111211' : paper ? '#111211' : 'rgba(17,18,17,0.72)'; g.lineWidth = on ? 1.9 : 1.2; g.stroke(); g.restore(); }
// one tag for each kind of plant in a bed: how many there are and what they are, on a small plate over the plants themselves
const plate = (g, b, paper) => { g.fillStyle = paper ? 'rgba(255,255,255,0.92)' : 'rgba(250,250,247,0.9)'; g.beginPath(); g.roundRect(b[0], b[1], b[2] - b[0], b[3] - b[1], 4); g.fill(); };
export function tagBeds(g, P, nameOf, { X, Y, S, paper = false, boxes = [], font = 'Helvetica Neue, Helvetica, Arial, sans-serif' }) {
  if (!P) return; g.save(); g.font = `400 10px ${font}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const [, b] of P.beds) for (const k of b.mix) {
    const L = b.L.filter((p) => p.k === k.id); if (!L.length) continue; const t = `${L.length} ${nameOf(k)}`, w = g.measureText(t).width / 2 + 4, n = L.length, cx = L.reduce((a, p) => a + p.at[0], 0) / n, cy = L.reduce((a, p) => a + p.at[1], 0) / n; if (n > 1 && Math.sqrt(n) * L[0].r * S < 11) continue;
    // over its own plants from end to end where that can be, as near their middle as it goes
    const on = (x, y) => L.some((p) => Math.hypot(X(p.at[0]) - x, Y(p.at[1]) - y) < p.r * S * 1.2), at = L.map((p) => { const x = X(p.at[0]), y = Y(p.at[1]) + (n === 1 && p.r * S > 18 ? 11 : 0); return { x, y, off: (on(x - w, y) ? 0 : 1) + (on(x + w, y) ? 0 : 1), d: Math.hypot(p.at[0] - cx, p.at[1] - cy) }; }).sort((p, q) => p.off - q.off || p.d - q.d).slice(0, 40);
    for (const { x, y } of at) { const B = [x - w, y - 7, x + w, y + 7]; if (boxes.some((o) => o[0] < B[2] && o[2] > B[0] && o[1] < B[3] && o[3] > B[1])) continue; boxes.push(B); plate(g, B, paper); g.fillStyle = '#111211'; g.fillText(t, x, y + 0.5); break; }
  } g.restore();
}
// the ground where a section goes through it: each layer in its own tone, earth with its short strokes, stone with its grains
const CUT = { grass: 0.3, soil: 0.13, mulch: 0.46, paver: 0.02, sand: 0.05, base: 0.09, gravel: 0.12, asphalt: 0.5, curb: 0.06, walk: 0.06 };
export function cutGround(g, c, PX, PY, k, tone, ink, path) {
  const m = c.mat.slice(7); g.save(); g.fillStyle = tone(CUT[m] ?? 0.1); path(); g.fill('evenodd'); const P = c.rings.flat(), x0 = Math.min(...P.map((p) => p[0])), x1 = Math.max(...P.map((p) => p[0])), z0 = Math.min(...P.map((p) => p[1])), z1 = Math.max(...P.map((p) => p[1]));
  if ((m === 'soil' || m === 'base' || m === 'gravel') && (z1 - z0) * k > 5) { path(); g.clip('evenodd'); g.strokeStyle = g.fillStyle = tone(0.55); g.lineWidth = 0.6; const s = Math.max(6 / k, m === 'soil' ? 9 : 3), r = (i, j) => { const v = Math.sin(i * 12.9898 + j * 78.233) * 43758.5453; return v - Math.floor(v); }; g.beginPath(); for (let i = Math.floor(x0 / s); i * s < x1; i++) for (let j = Math.floor(z0 / s); j * s < z1; j++) { const x = PX((i + r(i, j)) * s), y = PY((j + r(j, i)) * s); if (m === 'soil') { for (const d of [0, 2, 4]) { g.moveTo(x + d, y); g.lineTo(x + d + 3, y - 3); } } else { g.moveTo(x + 1, y); g.arc(x, y, 1 + r(i, j + 9), 0, 7); } } g.stroke(); g.restore(); g.save(); }
  path(); g.strokeStyle = ink; g.lineWidth = 0.7; g.stroke(); g.restore();
}
