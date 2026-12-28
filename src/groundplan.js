// groundplan.js: the ground in plan (2026-12-24). Each kind has its own hand, as in a landscape drawing: grass a scatter of short strokes, a bed fine bark, paving its joints in real feet, gravel
// small rounds. The pattern lies on the plan, not on the screen, so it stays with the ground when the plan is moved. The name and the square feet stand in the middle of the piece.
import { within, offEdge } from './ground.js';
import { boxOf } from './walls.js';
import { fmtIn } from './units.js';
import { contoursOf, endsOf } from './terrain.js';
import { shapeFoot } from './shapes.js';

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
  if (!q.rings.length) return; if (q.steps) return drawSteps(g, q, { X, Y, S, paper, on }); if (q.parts) return drawStreet(g, q, { X, Y, S, paper, ghost, on }); const [tone, ink] = (paper ? INKED : TONE)[q.is], T = g.getTransform(), k = Math.max(1, Math.min(3, Math.hypot(T.a, T.b))); g.save(); pathOf(g, q.rings, X, Y); if (!paper) { g.fillStyle = '#ffffff'; if (!ghost) g.fill('evenodd'); } g.fillStyle = tone; g.fill('evenodd');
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
// steps to the ground: their treads, and an arrow the way they go down
function drawSteps(g, q, { X, Y, S, paper, on }) {
  const T = q.steps, h = T.wide / 2, P = (a, o) => { const [x, y] = T.to(a, o); return [X(x), Y(y)]; }, ln = (a, b) => { g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); }; g.save(); pathOf(g, q.rings, X, Y); g.fillStyle = '#ffffff'; g.fill('evenodd'); g.strokeStyle = '#111211'; g.lineWidth = on ? 1.8 : 1; g.stroke(); g.lineWidth = 0.8;
  for (let j = 0; j < T.n; j++) { const o = T.land + j * T.tread; if (o > 0.5 && o < T.len - 0.5) ln(P(-h, o), P(h, o)); }
  if (T.n > 1 && T.tread * S / 6 > 4) { const a = P(0, Math.max(4, T.land * 0.55)), b = P(0, T.len - 3), d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = [(b[0] - a[0]) / d, (b[1] - a[1]) / d]; g.beginPath(); g.arc(...a, 2, 0, 7); g.stroke(); ln(a, b); for (const s of [1, -1]) ln(b, [b[0] - u[0] * 6 - u[1] * 3 * s, b[1] - u[1] * 6 + u[0] * 3 * s]); if (T.wide * S / 6 > 34) { g.font = '500 9.5px Helvetica Neue, Helvetica, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; const t = `Down ${T.n}`, m = P(-h / 2, T.land + ((T.n - 1) * T.tread) / 2); halo(g, t, m[0], m[1], paper); } } g.restore();
}
const halo = (g, t, x, y, paper) => { g.lineJoin = 'round'; g.lineWidth = 3.5; g.strokeStyle = paper ? '#ffffff' : 'rgba(250,250,247,0.92)'; g.strokeText(t, x, y); g.fillStyle = '#111211'; g.fillText(t, x, y); };
export const signed = (i) => (Math.abs(i) < 0.25 ? '0' : `${i > 0 ? '+' : '\u2212'}${fmtIn(Math.abs(i))}`);
// land that is not flat: its contour lines with how high each lies from the floor, the arrow of each slope, and the outline of a hill that is picked
export function drawLand(g, land, state, { X, Y, S, paper = false, isSel = () => false }) {
  const C = contoursOf(land.form, land.earth.all), ink = paper ? 'rgba(17,18,17,' : 'rgba(92,70,44,', boxes = []; g.save(); g.lineJoin = g.lineCap = 'round'; for (const l of C.lines) { g.beginPath(); l.pts.forEach(([x, y], i) => (i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y)))); g.strokeStyle = `${ink}${l.heavy ? 0.85 : 0.5})`; g.lineWidth = l.heavy ? 1.2 : 0.75; g.stroke(); }
  g.font = '500 9.5px Helvetica Neue, Helvetica, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const l of [...C.lines].sort((a, b) => b.heavy - a.heavy || b.pts.length - a.pts.length)) { const L = l.pts.reduce((s, p, i) => s + (i ? Math.hypot(p[0] - l.pts[i - 1][0], p[1] - l.pts[i - 1][1]) : 0), 0) * S; if (L < 70) continue; const t = signed(l.z), w = g.measureText(t).width / 2 + 3; for (const k of [0.5, 0.3, 0.7, 0.15, 0.85]) { const p = l.pts[Math.round((l.pts.length - 1) * k)], b = [X(p[0]) - w, Y(p[1]) - 7, X(p[0]) + w, Y(p[1]) + 7]; if (boxes.some((o) => o[0] < b[2] && o[2] > b[0] && o[1] < b[3] && o[3] > b[1])) continue; boxes.push(b); halo(g, t, X(p[0]), Y(p[1]), paper); break; } }
  for (const sh of Object.values(state.shapes || {})) {
    if (sh.hide) continue; if (sh.ground?.is === 'fall') { const E = endsOf(sh); if (!E) continue; const at = (k) => [E[0][0] + (E[1][0] - E[0][0]) * k, E[0][1] + (E[1][1] - E[0][1]) * k], n = 120, runs = [];
      // drawn where the land is bare, so that it does not run through the rooms; all of it while it is in the hand, or where none of it is
      if (!isSel(sh.id)) for (let i = 0; i <= n; i++) if (within(land.earth.all, at(i / n))) { const r = runs[runs.length - 1]; if (r && r[1] === i - 1) r[1] = i; else runs.push([i, i]); }
      const R = runs.filter((r) => r[1] > r[0]); if (!R.length) R.push([0, n]); const px = (i) => { const p = at(i / n); return [X(p[0]), Y(p[1])]; }, A = px(0), B = px(n), d = Math.hypot(B[0] - A[0], B[1] - A[1]) || 1, u = [(B[0] - A[0]) / d, (B[1] - A[1]) / d];
      g.strokeStyle = g.fillStyle = '#111211'; g.lineWidth = isSel(sh.id) ? 2.2 : 1.1; for (const [i, j] of R) { const a = px(i), b = px(j); g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); g.beginPath(); g.moveTo(...b); g.lineTo(b[0] - u[0] * 11 - u[1] * 4, b[1] - u[1] * 11 + u[0] * 4); g.lineTo(b[0] - u[0] * 11 + u[1] * 4, b[1] - u[1] * 11 - u[0] * 4); g.closePath(); g.fill(); }
      const [i, j] = R.reduce((m, r) => (r[1] - r[0] > m[1] - m[0] ? r : m)), m = px((i + j) / 2); halo(g, `Falls ${fmtIn(sh.ground.by || 0)}`, m[0], m[1] - 11, paper); }
    else if (sh.ground?.is === 'hill' && isSel(sh.id)) { pathOf(g, shapeFoot(sh).rings, X, Y); g.setLineDash([5, 4]); g.strokeStyle = '#111211'; g.lineWidth = 1.3; g.stroke(); g.setLineDash([]); }
  } g.restore();
}
// a fence: a line with its posts on it, a gate as the open space between two of them with the leaf drawn thin
export function drawFence(g, q, { X, Y, S, paper = false, on = false }) {
  const F = q.fence, k = S / 6, P = (s, i, c = 0) => { const { p, u } = F.at(s, i); return [X((p[0] - u[1] * c) / 6), Y((p[1] + u[0] * c) / 6)]; }; g.save(); g.lineCap = 'butt'; g.lineJoin = 'miter'; if (on) { g.strokeStyle = 'rgba(217,164,65,0.55)'; g.lineWidth = 9; g.beginPath(); F.P.forEach((p, i) => (i ? g.lineTo(X(p[0] / 6), Y(p[1] / 6)) : g.moveTo(X(p[0] / 6), Y(p[1] / 6)))); g.stroke(); }
  g.strokeStyle = g.fillStyle = '#111211'; for (const r of F.runs) { const a = P(r.a, r.seg), b = P(r.b, r.seg); if (!r.gate) { g.lineWidth = paper ? 1 : 1.3; g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); } else { g.lineWidth = 0.7; for (const c of [-1, 1]) { g.beginPath(); g.moveTo(...P(r.a, r.seg, c)); g.lineTo(...P(r.b, r.seg, c)); g.stroke(); } if ((r.b - r.a) * k > 34 && !paper) halo(g, 'Gate', (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, paper); } }
  const w = Math.max(3, F.K.post * k); for (const s of F.posts) { const i = F.seg(s), [x, y] = P(s, i), { u } = F.at(s, i); g.save(); g.translate(x, y); g.rotate(Math.atan2(u[1], u[0])); g.fillRect(-w / 2, -w / 2, w, w); g.restore(); } g.restore();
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
