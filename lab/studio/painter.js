// painter.js: Stroom's own drawing (src/render.js, unchanged) in a thread of its own. It makes the plate: the level, larger than the window,
// at one scale. The page slides and scales the last plate until the next one is ready, so moving the view never waits for a redraw.
import './worker-env.js';
import { draw } from '../../src/render.js';
import { solveWalls } from '../../src/walls.js';
import { doorGeom } from '../../src/analyze.js';
import { drawPiece } from '../scene/assets.js';
import { drawAxon } from '../scene/axon.js';
let base = null, A = null, state = null, rev = -1, want = null, timer = 0, cv = null, hidden = null;
const corners = (p) => { const c = Math.cos(p.ang), s = Math.sin(p.ang), w = p.w / 12, d = p.d / 12; return [[-w, -d], [w, -d], [w, d], [-w, d]].map(([u, v]) => [p.x + u * c - v * s, p.y + u * s + v * c]); };
const places = (L) => L.map((p) => { const C = corners(p), x = C.map((c) => c[0]), y = C.map((c) => c[1]), X = Math.min(...x), Y = Math.min(...y); return { f: { id: p.id, hide: true }, draw: { x: X, y: Y, w: Math.max(...x) - X, h: Math.max(...y) - Y }, zones: [] }; });
// while a wall is in the hand it is taken out, and only the joints around it are worked out again
const without = (ids) => { const out = new Set(ids), walls = { ...state.walls }; for (const id of ids) delete walls[id]; const doors = A.doors.filter((d) => !out.has(d.wall) && !out.has(state.doors[d.id]?.wall)), wins = A.wins.filter((w) => !out.has(w.host) && !out.has(w.wall)); return { ...A, doors, wins, geo: solveWalls({ ...state, walls }, [...doors, ...wins]) }; };
function paint() {
  timer = 0; const q = want; want = null; if (!q || !A) return; const t = performance.now(), { W, H, m, dpr: d, view, look } = q, w = W + 2 * m, h = H + 2 * m; devicePixelRatio = d; let names = null;      // where the room names stand, so that the card can keep off them
  if (!cv || cv.width !== Math.round(w * d) || cv.height !== Math.round(h * d)) cv = new OffscreenCanvas(Math.round(w * d), Math.round(h * d)); const g = cv.getContext('2d'); g.strokeText = () => {};      // Stroom puts a white outline round room names; here there is none
  const v = { scale: view.scale, ox: view.ox + m, oy: view.oy + m }; g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, cv.width, cv.height);
  const stand = { getContext: () => g, clientWidth: w, clientHeight: h, get width() { return w * d; }, set width(x) { /* set above */ }, get height() { return h * d; }, set height(x) { /* set above */ } };
  let B = A; const off = q.hide.filter((id) => state.walls[id]), key = off.sort().join(); if (key) { if (hidden?.key !== key || hidden.A !== A) hidden = { key, A, B: without(off) }; B = hidden.B; } else hidden = null;
  if (q.doors) { const all = { ...state, doors: q.doors }, off2 = new Set(off); B = { ...B, doors: [...A.doors.filter((x) => !state.doors[x.id]), ...Object.values(q.doors).filter((x) => !off2.has(x.wall)).map((x) => doorGeom(all, x)).filter(Boolean)] }; }
  if (q.mode === 'axon') { g.setTransform(d, 0, 0, d, 0, 0); drawAxon(g, w, h, state, v, look); }
  else { const ui = { selSet: new Set(), lens: q.lens, sun: q.sun, northAt: [-900, -900], density: 'auto' }; draw(stand, v, state, { ...B, furn: places(q.pieces) }, ui); names = ui.texts.filter((t) => t.kind === 'room' && !t.off).map((t) => t.box.map((n) => n / v.scale)); g.setTransform(d, 0, 0, d, 0, 0); const k = v.scale / 6; for (const p of q.pieces) { const x = v.ox + p.x * v.scale, y = v.oy + p.y * v.scale, r = Math.max(p.w, p.d) * k; if (x < -r || y < -r || x > w + r || y > h + r) continue; drawPiece(g, p.asset, { w: p.w, d: p.d, cx: x, cy: y, ang: p.ang, flip: p.flip, k, ink: look.ink, paper: look.floor }); } }
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'destination-over'; g.fillStyle = look.paper; g.fillRect(0, 0, cv.width, cv.height);
  if (q.dark) { const lit = q.mode === 'plan' && Object.values(q.lens).some(Boolean); let was = null; if (lit) { was = new OffscreenCanvas(cv.width, cv.height); was.getContext('2d').drawImage(cv, 0, 0); } g.globalCompositeOperation = 'difference'; g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); if (lit) { g.globalCompositeOperation = 'hue'; g.drawImage(was, 0, 0); } }
  const bmp = cv.transferToImageBitmap(); postMessage({ k: 'plate', id: q.id, rev, seen: q.seen, at: { ...view, m, d, mode: q.mode, dark: q.dark }, bmp, names, ms: performance.now() - t }, [bmp]);
}
const soon = () => { if (!timer) timer = setTimeout(paint, 0); };
const hear = ({ data: m }) => {
  if (m.k === 'port') { m.port.onmessage = hear; return; } if (m.k === 'base') { base = m.state; A = null; return; }
  if (m.k === 'solved') { if (m.rev < rev || !base) return; rev = m.rev; A = m.A; state = { ...base, furn: {}, walls: m.walls, doors: m.doors }; postMessage({ k: 'ready', rev }); }
  if (m.k === 'plate') { want = m; soon(); }
};
onmessage = hear;
