// plan.js: the lighting plan (2026-12-27). The floor plan goes pale and what hangs on the ceiling is drawn over it as an electrician draws it: a symbol for each kind of light, its type letter, and a dashed curve
// from every switch to the lights it works. The marks follow common North American practice (docs/lighting.md); offices differ, so the legend on the sheet is what counts.
import { RULES, CELL_FT } from '../rules.js';
import { fmtIn } from '../units.js';
import { isLamp, isSwitch, isLighting, kindOf, lampOf, legsOf, sayOf, midOf, tagsOf, plugged, headsOf, warmth, wattsOf, lumensOf, SAYS } from './lamps.js';
import { beamAcross } from './calc.js';
import { sig } from './layout.js';

const FACE = '"Helvetica Neue", Helvetica, Arial, sans-serif', PI = Math.PI, OUT = [[0, 1], [-1, 0], [0, -1], [1, 0]];
// footcandles, from dark to bright. Each step is about half as much again
export const BANDS = [[0, '#39415f'], [1, '#5a6a94'], [3, '#8fa1bd'], [5, '#d3d0b8'], [10, '#efd07e'], [20, '#f0b340'], [30, '#e88c2c'], [50, '#d5602b']];
export const bandOf = (v) => { let i = 0; while (i + 1 < BANDS.length && v >= BANDS[i + 1][0]) i++; return i; };
const rgb = (t) => [1, 3, 5].map((i) => parseInt(t.slice(i, i + 2), 16));
// on a dark drawing the page is turned over at the end (studio.js, dress): colors that have to stay as they are, are turned over before
const over = (c) => { const k = 255 - 2 * (0.3 * c[0] + 0.59 * c[1] + 0.11 * c[2]); return c.map((v) => Math.max(0, Math.min(255, v + k))); };
// how large, in few words: across for a round one
export const sizeText = (r) => { const i = (v) => (v < 24 ? `${fmtIn(v).replace(/^0′-/, '').replace('″', '')}` : null), a = i(r.w0), b = i(r.d0); return r.w0 === r.d0 ? (a ? `${a} in across` : `${fmtIn(r.w0)} across`) : a && b ? `${a} × ${b} in` : `${fmtIn(r.w0)} long`; };

// ---------- the symbols ----------
// one symbol with its middle at x, y (pixels). r: half its size. o: { a: which way it faces (0: down the page), long, wide: its real size in pixels, heads }
export function symbol(g, kind, x, y, r, o = {}) {
  const ink = o.ink || '#111211', fill = o.fill || '#ffffff', C = (q, f) => { g.beginPath(); g.arc(0, 0, q, 0, 2 * PI); if (f) { g.fillStyle = f; g.fill(); } }, L = (...p) => { g.beginPath(); for (const [a, b, c, d] of p) { g.moveTo(a, b); g.lineTo(c, d); } g.stroke(); };
  g.save(); g.translate(x, y); g.rotate(o.a || 0); g.strokeStyle = ink; g.lineWidth = o.lw || 1.2; g.setLineDash([]); g.lineCap = 'butt'; const spokes = (n, a, b, off = 0) => L(...Array.from({ length: n }, (_, i) => { const t = off + (i * 2 * PI) / n; return [Math.cos(t) * a, Math.sin(t) * a, Math.cos(t) * b, Math.sin(t) * b]; }));
  if (kind === 'can') { C(r, fill); g.stroke(); C(r * 0.5); g.stroke(); }
  else if (kind === 'aim') { C(r, fill); g.stroke(); g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, r, -PI / 2 - 0.75, -PI / 2 + 0.75); g.closePath(); g.fillStyle = ink; g.fill(); }
  else if (kind === 'flush') { C(r, fill); g.stroke(); spokes(4, 0, r, PI / 4); }
  else if (kind === 'pendant') { C(r, fill); g.stroke(); C(r * 0.42, ink); }
  else if (kind === 'chandelier') { spokes(8, r * 0.8, r * 1.35); C(r * 0.8, fill); g.stroke(); C(r * 0.3, ink); }
  else if (kind === 'fan') { for (let i = 0; i < 4; i++) { g.save(); g.rotate((i * PI) / 2 + PI / 4); g.beginPath(); g.ellipse(r * 1.25, 0, r * 0.85, r * 0.3, 0, 0, 2 * PI); g.fillStyle = fill; g.fill(); g.stroke(); g.restore(); } C(r * 0.6, fill); g.stroke(); C(r * 0.24, ink); }
  else if (kind === 'strip' || kind === 'bar') { const w = Math.max(r * 2.4, o.long || 0), h = Math.max(r * 0.75, kind === 'bar' ? r * 0.9 : 0); g.fillStyle = fill; g.fillRect(-w / 2, -h / 2, w, h); g.strokeRect(-w / 2, -h / 2, w, h); if (kind === 'strip') { g.setLineDash([3, 2.5]); L([-w / 2 + 2, 0, w / 2 - 2, 0]); } else { const n = Math.max(2, Math.round(w / (r * 1.6))); for (let i = 0; i < n; i++) { g.beginPath(); g.arc(-w / 2 + ((i + 0.5) * w) / n, 0, h * 0.26, 0, 2 * PI); g.fillStyle = ink; g.fill(); } } }
  else if (kind === 'track') { const w = Math.max(r * 4, o.long || 0), n = o.heads || 3; g.lineWidth = 2; L([-w / 2, 0, w / 2, 0]); g.lineWidth = 1.2; for (let i = 0; i < n; i++) { g.save(); g.translate(-w / 2 + ((i + 0.5) * w) / n, 0); C(r * 0.52, fill); g.stroke(); g.restore(); } }
  else if (kind === 'sconce') { g.beginPath(); g.arc(0, 0, r, 0, PI); g.closePath(); g.fillStyle = fill; g.fill(); g.stroke(); L(...[0.25, 0.5, 0.75].map((t) => [Math.cos(t * PI) * r, Math.sin(t * PI) * r, Math.cos(t * PI) * r * 1.45, Math.sin(t * PI) * r * 1.45])); }
  else if (kind === 'step') { g.beginPath(); g.moveTo(-r * 0.7, 0); g.lineTo(r * 0.7, 0); g.lineTo(0, r); g.closePath(); g.fillStyle = ink; g.fill(); }
  else if (kind === 'lamp') { g.setLineDash([2.5, 2]); C(r, fill); g.stroke(); g.setLineDash([]); C(r * 0.3, ink); }
  g.restore();
}
export const SYMBOLS = [['can', 'Recessed downlight'], ['aim', 'Downlight, aimed'], ['flush', 'On the ceiling'], ['pendant', 'Pendant'], ['chandelier', 'Chandelier'], ['fan', 'Ceiling fan with light'], ['track', 'Track'], ['strip', 'Strip or linear'], ['sconce', 'On the wall'], ['bar', 'Bath bar'], ['step', 'Step light'], ['lamp', 'Table or floor lamp']];
// the S of a switch, with its small 3, 4 or D, its middle at x, y
export function switchMark(g, say, x, y, size, ink = '#111211') {
  g.save(); g.fillStyle = ink; g.textBaseline = 'alphabetic'; g.textAlign = 'left'; const tail = `${say.way > 1 ? say.way : ''}${say.tail}`; g.font = `500 ${size}px ${FACE}`; const w = g.measureText('S').width; g.font = `500 ${size * 0.62}px ${FACE}`; const t = tail ? g.measureText(tail).width + 0.5 : 0, x0 = x - (w + t) / 2; g.font = `500 ${size}px ${FACE}`; g.fillText('S', x0, y + size * 0.36); if (tail) { g.font = `500 ${size * 0.62}px ${FACE}`; g.fillText(tail, x0 + w + 0.5, y + size * 0.52); } g.restore(); return w + t;
}
// ---------- how much light, in color ----------
const pictures = new WeakMap();
// four points to a cell, smoothed only inside one room
function picture(A, G, dark) {
  const key = dark ? 1 : 0, had = pictures.get(G.E); if (had?.[key]) return had[key]; const { W, H, roomOf } = A, n = W * H > 40000 ? 2 : 4, cv = document.createElement('canvas'); cv.width = W * n; cv.height = H * n; const g = cv.getContext('2d'), im = g.createImageData(cv.width, cv.height), D = im.data, C = BANDS.map(([, c]) => (dark ? over(rgb(c)) : rgb(c))), E = G.E;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const c = j * W + i, r = roomOf[c]; if (r < 0 && E[c] < 0.1) continue; const rm = A.rooms[r]; if ((!rm || rm.out || rm.open) && E[c] < 0.1) continue; const at = (a, b) => (a >= 0 && b >= 0 && a < W && b < H && roomOf[b * W + a] === r ? E[b * W + a] : E[c]);
    for (let v = 0; v < n; v++) for (let u = 0; u < n; u++) { const fx = (u + 0.5) / n - 0.5, fy = (v + 0.5) / n - 0.5, a = fx < 0 ? -1 : 1, b = fy < 0 ? -1 : 1, x = Math.abs(fx), y = Math.abs(fy), q = E[c] * (1 - x) * (1 - y) + at(i + a, j) * x * (1 - y) + at(i, j + b) * (1 - x) * y + at(i + a, j + b) * x * y, col = C[bandOf(q)], k = ((j * n + v) * cv.width + i * n + u) * 4; D[k] = col[0]; D[k + 1] = col[1]; D[k + 2] = col[2]; D[k + 3] = 255; }
  }
  g.putImageData(im, 0, 0); const out = had || {}; out[key] = cv; pictures.set(G.E, out); return cv;
}
// ---------- the legs ----------
// the shortest set of lines that joins them all, from the switches out
function tree(N) {
  const lamps = N.filter((q) => !q.sw), sw = N.filter((q) => q.sw), d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y), out = [], live = [sw[0] || lamps[0]], rest = lamps.filter((q) => q !== live[0]);
  while (rest.length) { let b = null; rest.forEach((q, i) => live.forEach((p) => { if (p.sw && live.length > 1 && lamps.length > 1) return; const k = d(p, q); if (!b || k < b.k) b = { k, p, i }; })); const q = rest.splice(b.i, 1)[0]; out.push([b.p, q]); live.push(q); }
  for (const s of sw.slice(1)) if (lamps.length) out.push([s, lamps.reduce((a, q) => (d(q, s) < d(a, s) ? q : a))]);      // each further switch to the light nearest to it
  return out;
}
function curve(g, a, b, ra, rb) { const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy); if (d < ra + rb + 3) return; const k = Math.min(0.2 * d, 46), c = [(a.x + b.x) / 2 - (dy / d) * k, (a.y + b.y) / 2 + (dx / d) * k], cut = (p, r) => { const l = Math.hypot(c[0] - p.x, c[1] - p.y) || 1; return [p.x + ((c[0] - p.x) / l) * r, p.y + ((c[1] - p.y) / l) * r]; }, s = cut(a, ra), e = cut(b, rb); g.beginPath(); g.moveTo(...s); g.quadraticCurveTo(c[0], c[1], ...e); g.stroke(); }

// ---------- the plan ----------
// o: { X, Y, S: pixels to a cell, s, A, id, others, rows, map: what lightOf gives, or null, sel: Set, dark, print, off: letters that are switched off, name: with room names }
export function paintLights(g, o) {
  const { X, Y, S, s, A } = o, cv = g.canvas, L = legsOf(s, o.id, o.others || []), tag = tagsOf(o.rows || []), at = (p) => { const [x, y] = midOf(p); return { x: X(x), y: Y(y) }; }, ink = '#111211', boxes = [], small = S < 5;
  // the plan goes pale: whatever is drawn so far, thinned out
  g.save(); g.globalCompositeOperation = 'destination-out'; g.globalAlpha = o.map ? 0.25 : 0.55; g.setTransform(1, 0, 0, 1, 0, 0); g.fillRect(0, 0, cv.width, cv.height); g.restore(); if (o.print) { g.save(); g.globalCompositeOperation = 'destination-over'; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.restore(); }
  if (o.map) { g.save(); g.globalCompositeOperation = 'multiply'; g.globalAlpha = 0.92; g.imageSmoothingEnabled = true; g.drawImage(picture(A, o.map, o.dark), X(A.ox || 0), Y(A.oy || 0), A.W * S, A.H * S); g.restore(); }
  const P = A.furn.filter((p) => isLighting(p.f) && !p.f.hide), lamps = P.filter((p) => isLamp(p.f)), r = Math.max(4.6, Math.min(9.5, S * 0.62)), N = new Map();
  for (const p of P) { const q = at(p), rot = ((p.rot % 4) + 4) % 4, d = OUT[rot]; if (isSwitch(p.f)) { N.set(p.f.id, { ...q, x: q.x + d[0] * r * 1.55, y: q.y + d[1] * r * 1.55, wall: q, sw: true, p }); } else { const k = kindOf(p.f), off = k === 'sconce' || k === 'step' ? -(p.din / 12) * S : 0; N.set(p.f.id, { x: q.x + d[0] * off, y: q.y + d[1] * off, p, k, a: (rot * PI) / 2 }); } }
  // switches side by side in one box: their marks stand far enough apart to be read
  { const Q = [...N.values()].filter((n) => n.sw), done = new Set(); for (const n of Q) { if (done.has(n)) continue; const d = OUT[((n.p.rot % 4) + 4) % 4], u = [-d[1], d[0]], near = Q.filter((m) => !done.has(m) && m.p.rot === n.p.rot && Math.hypot(m.wall.x - n.wall.x, m.wall.y - n.wall.y) < (r * 2.4) * Q.length && Math.abs((m.wall.x - n.wall.x) * d[0] + (m.wall.y - n.wall.y) * d[1]) < 3).sort((a, b) => a.wall.x * u[0] + a.wall.y * u[1] - b.wall.x * u[0] - b.wall.y * u[1]); const run = []; for (const m of near) { if (run.length && Math.hypot(m.wall.x - run.at(-1).wall.x, m.wall.y - run.at(-1).wall.y) > r * 2.4) { if (run.includes(n)) break; run.length = 0; } run.push(m); } for (const m of run) done.add(m); if (run.length < 2) continue; const c = run.reduce((a, m) => [a[0] + m.x / run.length, a[1] + m.y / run.length], [0, 0]); run.forEach((m, i) => { const k = (i - (run.length - 1) / 2) * r * 2.3; m.x = c[0] + u[0] * k + d[0] * r * 0.4; m.y = c[1] + u[1] * k + d[1] * r * 0.4; }); } }
  // the pool of a light that is picked, on the plane the light is worked out for
  for (const p of lamps) { if (!o.sel?.has(p.f.id) || o.print) continue; const l = lampOf(p.f, p.win), h = (p.z - RULES.workPlane.value) / 12; if (!l.beam || h <= 0) continue; const R = beamAcross(l.beam, h) / 2 / CELL_FT * S, n = N.get(p.f.id), t = Math.tan((l.tilt * PI) / 180) * h / CELL_FT * S, rot = ((p.rot % 4) + 4) % 4; g.save(); g.strokeStyle = ink; g.globalAlpha = 0.55; g.lineWidth = 1; g.setLineDash([2, 3]); g.beginPath(); g.arc(n.x - OUT[rot][0] * t, n.y - OUT[rot][1] * t, R, 0, 2 * PI); g.stroke(); g.restore(); }
  // the legs, under the symbols
  const sel = new Set([...(o.sel || [])].map((id) => s.furn[id]?.leg).filter(Boolean)); const rad = (n) => (n.sw ? r * 0.95 : r + 1.5);
  for (const q of L.values()) { const M = [...q.switches, ...q.lamps].map((f) => N.get(f.id)).filter(Boolean); if (M.length < 1) continue; g.save(); g.strokeStyle = ink; g.lineWidth = sel.has(q.leg) ? 1.8 : 1; g.globalAlpha = sel.size && !sel.has(q.leg) ? 0.3 : o.map ? 0.6 : 0.85; g.setLineDash([5, 3.5]); for (const [a, b] of tree(M)) curve(g, a, b, rad(a), rad(b)); g.restore(); }
  // the symbols
  const text = (t, x, y, size, w = 400, al = 'center') => { g.font = `${w} ${size}px ${FACE}`; g.textAlign = al; g.textBaseline = 'middle'; g.save(); g.globalCompositeOperation = 'source-over'; if (!o.map) { g.strokeStyle = '#ffffff'; g.globalAlpha = 0.85; g.lineWidth = 3; g.lineJoin = 'round'; g.strokeText(t, x, y); g.globalAlpha = 1; } g.fillStyle = ink; g.fillText(t, x, y); g.restore(); }, size = o.print ? 7.5 : Math.max(9, Math.min(11, S * 0.75));
  for (const [id, n] of N) {
    const on = o.sel?.has(id); if (n.sw) { const L0 = L.get(n.p.f.leg), say = sayOf(n.p.f, n.p.f.of && n.p.f.of !== o.id ? o.legOf?.(n.p.f) : L0); g.save(); g.strokeStyle = ink; g.lineWidth = 1; g.beginPath(); g.moveTo(n.wall.x, n.wall.y); g.lineTo(n.x - (n.x - n.wall.x) * 0.45, n.y - (n.y - n.wall.y) * 0.45); g.stroke(); if (on) { g.beginPath(); g.arc(n.x, n.y, r * 1.25, 0, 2 * PI); g.fillStyle = 'rgba(17,18,17,.12)'; g.fill(); } g.restore(); const w = switchMark(g, say, n.x, n.y, r * 1.9, ink), d = OUT[((n.p.rot % 4) + 4) % 4]; if (n.p.f.leg && !small) text(n.p.f.leg, n.x + (d[0] ? d[0] * (r * 1.05 + size * 0.3) : w / 2 + size * 0.45), n.y - (d[0] ? 0 : r * 0.75), size * 0.92); boxes.push([n.x - r * 1.6, n.y - r * 1.4, n.x + r * 2, n.y + r * 1.4]); continue; }
    if (on) { g.save(); g.beginPath(); g.arc(n.x, n.y, r * 1.75, 0, 2 * PI); g.fillStyle = 'rgba(17,18,17,.12)'; g.fill(); g.restore(); }
    const dark = n.p.f.leg && o.off?.has(n.p.f.leg); g.save(); if (dark) g.globalAlpha = 0.4; symbol(g, n.k, n.x, n.y, plugged(n.p.f) ? r * 0.75 : r, { a: n.a, ink, long: (n.p.win / 6) * S, heads: headsOf(n.p.win), fill: '#ffffff' }); g.restore();
    const wide = n.k === 'strip' || n.k === 'bar' || n.k === 'track' ? Math.max(r * 1.2, ((n.p.rot % 2 ? 0 : n.p.win) / 12) * S) : r, B = [n.x - wide - 2, n.y - r * 1.5, n.x + wide + 12, n.y + r * 1.5]; boxes.push(B); if (small) continue; const t = tag(n.p) || ''; const x = n.x + (n.k === 'fan' ? r * 1.75 : n.k === 'chandelier' ? r * 1.4 : Math.min(wide, r * 1.6)) + 3, ty = n.y + (n.k === 'sconce' || n.k === 'step' ? OUT[((n.p.rot % 4) + 4) % 4][1] * r * 0.9 : 0); if (t) text(t, x, ty - r * 0.75, size, 600, 'left'); if (n.p.f.leg) text(n.p.f.leg, x, ty + r * 0.8, size * 0.92, 400, 'left');
  }
  // a leg that a switch of another floor works too
  for (const q of L.values()) if (q.away.length && q.lamps.length && !small) { const n = N.get(q.lamps[0].id); if (n) text(`also from ${[...new Set(q.away.map((a) => a.level.name))].join(', ')}`, n.x, n.y + r * 2.4, size * 0.9); }
  // the rooms: what they are called, and with the light map how much light they have
  if (o.map && S >= 7) { const step = Math.round(4 / CELL_FT); g.save(); g.globalAlpha = 0.75; for (const rm of A.rooms) { if (rm.out || rm.open) continue; const w = rm.maxI - rm.minI + 1, h = rm.maxJ - rm.minJ + 1, nx = Math.max(1, Math.floor(w / step)), ny = Math.max(1, Math.floor(h / step)); for (let a = 0; a < nx; a++) for (let b = 0; b < ny; b++) { const i = Math.floor(rm.minI + ((a + 0.5) * w) / nx), j = Math.floor(rm.minJ + ((b + 0.5) * h) / ny), c = j * A.W + i; if (A.roomOf[c] !== rm.id) continue; const x = X(i + 0.5 + A.ox), y = Y(j + 0.5 + A.oy); if (boxes.some((q) => x > q[0] - 9 && x < q[2] + 5 && y > q[1] - 5 && y < q[3] + 5)) continue; const v = o.map.E[c]; g.font = `400 9px ${FACE}`; g.textAlign = 'center'; g.textBaseline = 'middle'; const lum = bandOf(v) < 2; g.fillStyle = lum !== !!o.dark ? '#ffffff' : '#111211'; g.fillText(`${sig(v)}`, x, y); } } g.restore(); }
  if (o.name !== false) for (const rm of A.rooms) {
    if (rm.open || (rm.cells?.length || 0) < 30) continue; const q = o.map?.rooms.get(rm.id), rows = [rm.name, ...(q ? [`${sig(q.fc)} fc · aim ${q.aim}`] : [])], fs = o.print ? 8 : 11, w = Math.max(...rows.map((t, i) => { g.font = `${i ? 400 : 600} ${fs}px ${FACE}`; return g.measureText(t).width; })) + 10, h = rows.length * (fs + 3) + 5; if (w > (rm.maxI - rm.minI + 1) * S + 14 && !q) continue;
    const cx = X((rm.minI + rm.maxI + 1) / 2 + A.ox), cy = Y((rm.minJ + rm.maxJ + 1) / 2 + A.oy), cand = [[X(rm.label?.x ?? 0), Y(rm.label?.y ?? 0)], [cx, cy], ...[-2.6, 2.6, -4.6, 4.6, -7, 7].flatMap((d) => [[cx, cy + d * S], [cx + d * S, cy]])].filter(([x, y]) => A.roomOf[Math.floor((y - Y(A.oy)) / S) * A.W + Math.floor((x - X(A.ox)) / S)] === rm.id), hit = ([x, y]) => boxes.reduce((n, b) => n + Math.max(0, Math.min(x + w / 2, b[2]) - Math.max(x - w / 2, b[0])) * Math.max(0, Math.min(y + h / 2, b[3]) - Math.max(y - h / 2, b[1])), 0); if (!cand.length) continue; const [x, y] = cand.reduce((a, c) => (hit(c) < hit(a) - 1 ? c : a)); boxes.push([x - w / 2, y - h / 2, x + w / 2, y + h / 2]);
    if (q) { g.save(); g.globalAlpha = 0.88; g.fillStyle = '#ffffff'; g.beginPath(); g.roundRect(x - w / 2, y - h / 2, w, h, 4); g.fill(); g.restore(); } rows.forEach((t, i) => { g.font = `${i ? 400 : 600} ${fs}px ${FACE}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = ink; g.globalAlpha = q ? 1 : 0.62; g.fillText(t, x, y - h / 2 + 3 + (i + 0.5) * (fs + 3)); g.globalAlpha = 1; });
  }
  return { N, r };
}
// ---------- the list beside a printed plan ----------
// at x, y, w wide (pixels of the page, 96 to the inch). Gives how far down it goes
export function paintList(g, rows, { x, y, w, s, id, others, map = null, plane = 30 }) {
  const ink = '#111211', T = (t, a, b, size = 8.5, wt = 400, al = 'left') => { g.font = `${wt} ${size}px ${FACE}`; g.textAlign = al; g.textBaseline = 'middle'; g.fillStyle = ink; g.fillText(t, a, b); }, line = (b, a = 1) => { g.save(); g.globalAlpha = a; g.fillStyle = ink; g.fillRect(x, b, w, a === 1 ? 1 : 0.7); g.restore(); }, fit = (t, m, size, wt = 400) => { g.font = `${wt} ${size}px ${FACE}`; while (t.length > 3 && g.measureText(t).width > m) t = `${t.slice(0, -2).trimEnd()}…`; return t; }, here = rows.filter((r) => r.here);
  T('LIGHTS ON THIS LEVEL', x, y, 10, 700); y += 14; line(y - 4); const C = [0, 26, 46, w - 112, w - 72, w - 38, w]; [['', 0], ['', 1], ['Type', 2]].forEach(([t, i]) => T(t, x + C[i], y + 5, 7.5)); for (const [t, i] of [['Count', 3], ['Lumens', 4], ['Watts', 5], ['Kelvin', 6]]) T(t, x + C[i], y + 5, 7.5, 400, 'right'); y += 15; line(y - 3, 0.35);
  for (const q of here) { symbol(g, kindOf(q.f), x + 9, y + 10, 5.5, { long: 14, heads: 2 }); T(q.tag, x + C[1], y + 10, 9.5, 700); T(fit(q.name, C[3] - C[2] - 30, 8.5, 600), x + C[2], y + 6, 8.5, 600); T(fit([sizeText(q), q.beam ? `${q.beam}° beam` : '', q.dim ? '' : 'does not dim'].filter(Boolean).join(', '), C[3] - C[2] - 30, 7.5), x + C[2], y + 16, 7.5); for (const [t, i] of [[q.here, 3], [q.lm.toLocaleString('en-US'), 4], [q.w, 5], [q.k, 6]]) T(`${t}`, x + C[i], y + 10, 8.5, 400, 'right'); y += 24; line(y - 1, 0.18); }
  y += 8; T(`${here.reduce((a, q) => a + q.here, 0)} lights`, x + C[2], y, 8.5, 700); T(Math.round(lumensOf(here, 'here')).toLocaleString('en-US'), x + C[4], y, 8.5, 700, 'right'); T(`${Math.round(wattsOf(here, 'here'))}`, x + C[5], y, 8.5, 700, 'right'); y += 26;
  const L = legsOf(s, id, others), used = new Set([...L.values()].flatMap((q) => q.switches.flatMap((f) => { const a = sayOf(f, q); return [a.way > 1 ? `S${a.way}` : 'S', a.tail].filter(Boolean); }))); if (used.size) { T('SWITCHES', x, y, 10, 700); y += 14; line(y - 4); for (const k of ['S', 'S3', 'S4', 'D', 'OS']) if (used.has(k)) { switchMark(g, k === 'D' || k === 'OS' ? { way: 1, tail: k } : { way: +k[1] || 1, tail: '' }, x + 9, y + 7, 11); T(SAYS[k], x + C[1], y + 7); y += 16; } g.save(); g.strokeStyle = ink; g.setLineDash([5, 3.5]); g.beginPath(); g.moveTo(x, y + 12); g.quadraticCurveTo(x + 9, y + 2, x + 18, y + 12); g.stroke(); g.restore(); T('From a switch to its lights: they share its letter', x + C[1], y + 8); y += 30; }
  if (map) { T('LIGHT, IN FOOTCANDLES', x, y, 10, 700); y += 14; line(y - 4); BANDS.forEach(([v, c], i) => { g.fillStyle = c; g.fillRect(x, y + 2, 16, 11); T(i + 1 < BANDS.length ? `${v} to ${BANDS[i + 1][0]}` : `${v} and more`, x + C[1], y + 8); y += 14; }); y += 6; for (const t of wrap(g, assume(plane), w, 7.5)) { T(t, x, y, 7.5); y += 10; } }
  else for (const t of wrap(g, 'Marks and sizes for design. Circuits, boxes and wiring are for the electrician.', w, 7.5)) { T(t, x, y, 7.5); y += 10; }
  return y;
}
export const assume = (plane) => `Worked out ${plane ? `${plane} in above the floor` : 'on the floor'}, all lights on, at ${Math.round(RULES.lampLoss.value * 100)}% of their lumens. Beams are typical, not measured files of a maker. Doors count as closed, furniture is left out, and what walls and ceiling send back is one figure for a room. For design, not for approval.`;
function wrap(g, t, w, size) { g.font = `400 ${size}px ${FACE}`; const out = []; let l = ''; for (const q of t.split(' ')) { if (l && g.measureText(`${l} ${q}`).width > w) { out.push(l); l = q; } else l = l ? `${l} ${q}` : q; } return [...out, l]; }
export const saysOf = (l) => `${l.lm.toLocaleString('en-US')} lm · ${l.w} W · ${l.k} K, ${warmth(l.k)}${l.beam ? ` · ${l.beam}° beam` : ''}`;
