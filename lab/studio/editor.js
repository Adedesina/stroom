// editor.js: the lab's editor with the two slow things taken off the page, and furniture turned the way Stroom can store it.
//   checking the level   solver.js     (was 350 to 600 ms on the page after every wall)
//   drawing the level    painter.js    (was about 44 ms on the page, in the middle of a pan)
// What the hand is doing is still drawn on the page, in the same frame, over the last plate.
import { Editor } from '../scene/editor.js';
import { shownAs, pieceOf } from '../scene/assets.js';
import { centerline, closest, wallT, wallOutline } from '../../src/walls.js';
const LIGHT = { ink: '#111211', paper: '#ecebe8', floor: '#fbfbf9', wall: '#f8f7f4', deep: '#b9b5ac', mid: '#dad7d0', red: '#b93525', glass: 'rgba(150,172,184,.34)' };
export const DRAWINGS = [{ k: 'sediment', t: 'SEDIMENT', file: 'sediment-l8.json', elevation: true }, { k: 'rec', t: 'Recreation centre', note: 'Test drawing', file: 'rec-centre.json', elevation: false }];
const Q = Math.PI / 2, M = 300; const quarter = (a) => ((Math.round(a / Q) % 4) + 4) % 4; export const square = (a) => Math.abs(a / Q - Math.round(a / Q)) < 1e-6;
// a piece as the main engine stores it: its corner, and a quarter turn. exact is false when a free angle had to be rounded
export function toEngine(p, f = {}) { const r = quarter(p.ang), o = r % 2; return { furn: { ...f, id: p.id, x: +(p.x - (o ? p.d : p.w) / 12).toFixed(4), y: +(p.y - (o ? p.w : p.d) / 12).toFixed(4), rot: r }, exact: square(p.ang) }; }

export class StudioEditor extends Editor {
  constructor(stage, o = {}) {
    super(stage, o); this.project = o.project || DRAWINGS[0]; this.rev = 0; this.drawn = -1; this.ids = 0; this.seen = 0; this.notes = []; this.wet = new Map(); this.gone = new Map(); this.stat.gaps = 0;
    this.solver = new Worker(new URL('./solver.js', import.meta.url), { type: 'module' }); this.painter = new Worker(new URL('./painter.js', import.meta.url), { type: 'module' }); const c = new MessageChannel(); this.solver.postMessage({ k: 'port', port: c.port1 }, [c.port1]); this.painter.postMessage({ k: 'port', port: c.port2 }, [c.port2]);
    this.solver.onmessage = (e) => this.heard(e.data); this.painter.onmessage = (e) => this.heard(e.data); for (const w of [this.solver, this.painter]) w.onerror = (e) => console.error('worker:', e.message);
  }
  async open(project = this.project) {
    this.project = project; const d = await (await fetch(new URL(`../scene/${project.file}`, import.meta.url))).json(); if (this.dead) return this; this.about = d.about; this.state = structuredClone(d.state); this.level = d.level; this.sel = null; this.undoList = []; this.redoList = []; this.plateAt = null; this.asked = null; this.drawn = -1; this.known = -1; this.told = null; this.wet.clear(); this.gone.clear();
    this.pieces = Object.values(this.state.furn).map((f) => { const id = shownAs(f); if (!id) return null; const a = pieceOf(id), w = f.w ?? a.w, dd = f.d ?? a.d, r = ((f.rot % 4) + 4) % 4, W = r % 2 ? dd : w, H = r % 2 ? w : dd; return { id: f.id, asset: id, w, d: dd, x: f.x + W / 12, y: f.y + H / 12, ang: r * Q, flip: !!f.flip }; }).filter(Boolean);
    this.eng = this.state.furn; this.state.furn = {}; this.A = { doors: [], wins: [], rooms: [] }; const base = { ...this.state, furn: {} }; this.solver.postMessage({ k: 'base', state: base }); this.painter.postMessage({ k: 'base', state: base });
    const first = new Promise((ok) => { this.once = ok; }); this.solve(); this.resize(); this.fit(); await first; this.emit('ready'); return this;
  }
  heard(m) {
    if (this.dead) return;
    if (m.k === 'solved') { if (m.rev < this.rev) return; this.stat.solve = m.ms; this.A = { ...this.A, doors: m.doors, rooms: m.rooms }; this.notes = m.notes; this.emit('solved'); }
    if (m.k === 'failed') { console.warn('The engine could not check this:', m.why); this.emit('solved'); this.once?.(); this.once = null; }      // also when the first check stops: the page opens and says so
    if (m.k === 'ready') { this.known = m.rev; this.stale = true; this.paint(); }
    if (m.k === 'plate') {
      if (m.at.mode !== this.mode || m.at.dark !== this.dark) { m.bmp.close(); return; } this.plate.close?.(); this.plate = m.bmp; this.plateAt = m.at; if (m.names) this.names = m.names; this.stat.plate = m.ms; this.stat.plates++; this.seen = Math.max(this.seen, m.seen); this.drawn = m.rev; this.waiting = this.waiting === m.id ? 0 : this.waiting;
      for (const L of [this.wet, this.gone]) for (const [id, n] of L) if ((n.rev ?? n) <= m.rev) L.delete(id); this.once?.(); this.once = null; this.paint();
    }
  }
  // the engine is told what it can hold: quarter turns. A free angle is told as the nearest one, and the interface says so
  // Every wall the drawing does not know yet is drawn on the page until it does, whoever changed it: the hand, a typed size, undo
  solve() {
    const rev = ++this.rev, now = this.state.walls, was = this.told; this.told = { ...now }; if (was) { for (const [id, w] of Object.entries(now)) if (was[id] !== w && JSON.stringify(was[id]) !== JSON.stringify(w)) this.wet.set(id, { w, rev }); for (const id of Object.keys(was)) if (!now[id]) { this.wet.delete(id); this.gone.set(id, rev); } }
    const furn = {}; for (const p of this.pieces) { const f = this.eng[p.id]; if (f) furn[p.id] = toEngine(p, f).furn; } this.solver.postMessage({ k: 'solve', rev, walls: now, doors: this.state.doors, furn, sun: this.lens.sun ? this.sun : null }); this.stale = true;
  }
  touchPiece(id) { (this.young ||= new Map()).set(id, ++this.ids); }
  ask() {
    const hide = [...new Set([...(this.live ? [this.live.id] : []), ...[...this.wet].filter(([, q]) => q.rev > this.known).map(([id]) => id), ...[...this.gone].filter(([, r]) => r > this.known).map(([id]) => id)])]; this.stale = false; this.waiting = ++this.ids; this.asked = { ...this.view }; this.askedAt = performance.now();
    this.painter.postMessage({ k: 'plate', id: this.waiting, seen: this.ids, view: this.view, W: this.W, H: this.H, m: M, dpr: this.dpr, mode: this.mode, dark: this.dark, look: LIGHT, lens: { ...this.lens }, sun: this.sun, hide, doors: this.swung > this.known ? this.state.doors : null, pieces: this.pieces.filter((p) => p !== this.lift && p.id !== this.lift?.id) });
  }
  plateNow() { this.ask(); }
  frame() {
    const t = performance.now(), g = this.cv.getContext('2d'), d = this.dpr, L = this.look; g.setTransform(d, 0, 0, d, 0, 0);
    if (this.mode === 'elev') this.frameElev(g, L);
    else {
      const v = this.view, P = this.plateAt, a = this.asked, far = a && a.scale === v.scale ? Math.max(Math.abs(v.ox - a.ox), Math.abs(v.oy - a.oy)) : 0; if ((this.stale && !this.gliding) || !a || (far > M * 0.42 && !this.waiting)) this.ask();
      g.fillStyle = L.paper; g.fillRect(0, 0, this.W, this.H);
      if (P) { const s = v.scale / P.scale, x = v.ox - (P.ox + P.m) * s, y = v.oy - (P.oy + P.m) * s, w = (this.plate.width / P.d) * s, h = (this.plate.height / P.d) * s; g.drawImage(this.plate, x, y, w, h); if (s === 1 && (x > 0 || y > 0 || x + w < this.W || y + h < this.H)) this.stat.gaps++; }
      if (this.mode === 'plan') { for (const { w } of this.wet.values()) if (w.id !== this.live?.id) for (const r of wallOutline(centerline(w), wallT(w))) { this.path(g, r, true); g.fillStyle = L.ink; g.fill(); } if (this.young) for (const [id, n] of this.young) { const p = this.pieces.find((q) => q.id === id); if (n <= this.seen || !p) this.young.delete(id); else this.piece(g, p, v, L); } this.marks(g, L); } else this.ov.clear();
    }
    if (this.onink && (this.mode === 'elev' || this.plateAt?.dark === this.dark)) this.onink(); this.stat.frame = performance.now() - t; this.emit('frame');
  }
  pan(dx, dy) { if (this.mode === 'elev') this.ev = { ...this.ev, x0: this.ev.x0 + dx, y0: this.ev.y0 + dy }; else this.view = { ...this.view, ox: this.view.ox + dx, oy: this.view.oy + dy }; this.paint(); this.emit('view'); }
  settle() { this.gliding = true; clearTimeout(this.rest); this.rest = setTimeout(() => { this.gliding = false; this.stale = true; this.paint(); }, 90); }
  hideWall() { this.stale = true; this.paint(); }
  commitWall(w) { this.remember(); this.live = null; this.state.walls = { ...this.state.walls, [w.id]: w }; this.solve(); this.paint(); this.emit('change'); }
  set(id, o) { this.touchPiece(id); super.set(id, o); if (this.eng[id]) this.recheck(); }
  recheck() { clearTimeout(this.late); this.late = setTimeout(() => !this.dead && this.solve(), 250); }      // a moved piece: rooms keep their names, its clearances are asked again
  put(more) { const id = this.ghost?.id; if (id) this.touchPiece(id); super.put(more); }
  act(name) { const n = this.pieces.length, r = super.act(name); if (r && this.pieces.length > n) this.touchPiece(this.pieces.at(-1).id); return r; }
  // quarter turns, as Stroom stores them. Alt turns freely
  frameOf(g, p, halo, L, hs, cs) { const n = cs.length; super.frameOf(g, p, halo, L, hs, cs); if (Math.max(p.w, p.d) * this.k < 34) cs.length = n;      // too small on the screen for sizes round it: they would lie on the handle. The panel has them
    const h = hs.at(-1); if (h?.key !== 'turn') return; h.label = 'Turn. Alt turns freely'; h.drag = (e, ev) => { const c = this.cell(e), t = Math.atan2(c[1] - p.y, c[0] - p.x) + Q, st = ev.altKey ? Math.PI / 180 : Q; this.lift = { ...this.lift, ang: Math.round(t / st) * st }; this.paint(); }; h.nudge = (dx, dy) => this.set(p.id, { ang: (Math.round(p.ang / Q) + (dx + dy > 0 ? 1 : -1)) * Q }); }
  wheel(e) { if (this.ghost && e.shiftKey) { e.preventDefault(); const n = performance.now(); if (n - (this.turned || 0) < 160) return; this.turned = n; this.ghost.ang += Math.sign(e.deltaY || e.deltaX) * Q; this.emit('arm'); return this.paint(); } super.wheel(e); }
  door(id, o) { this.remember(); this.state.doors = { ...this.state.doors, [id]: { ...this.state.doors[id], ...o } }; this.solve(); this.swung = this.rev; this.paint(); this.emit('change'); }
  // what was pointed at may have been deleted since, by a key or by undo
  marks(g, L) { const gone = (q) => q && (q.kind === 'wall' ? !this.state.walls[q.id] : q.kind === 'door' ? !this.state.doors[q.id] : !this.pieces.some((p) => p.id === q.id) && this.lift?.id !== q.id); if (gone(this.hover)) this.hover = null; if (gone(this.sel)) { this.sel = null; queueMicrotask(() => this.emit('select')); } super.marks(g, L); }
  // the lines of 261 walls are kept, so pointing at things costs nothing that can be felt
  lined_() { if (this.lined !== this.state.walls || this.linedRev !== this.rev) { this.lined = this.state.walls; this.linedRev = this.rev; this.lines = Object.values(this.state.walls).map((w) => { const P = centerline(w), t = wallT(w) / 2; return { w, P, t, b: [Math.min(...P.map((q) => q[0])) - t, Math.min(...P.map((q) => q[1])) - t, Math.max(...P.map((q) => q[0])) + t, Math.max(...P.map((q) => q[1])) + t] }; }); } return this.lines; }
  hit(p) {
    this.lined_(); const c = this.cell(p), tol = 5 / this.view.scale; for (let i = this.pieces.length - 1; i >= 0; i--) { const q = this.pieces[i], x = c[0] - q.x, y = c[1] - q.y, r = (q.w + q.d) / 12; if (Math.abs(x) > r || Math.abs(y) > r) continue; const co = Math.cos(-q.ang), s = Math.sin(-q.ang); if (Math.abs(x * co - y * s) <= q.w / 12 && Math.abs(x * s + y * co) <= q.d / 12) return { kind: 'piece', id: q.id }; }
    for (const d of this.A.doors) { if (!this.state.doors[d.id]) continue; const m = d.mid || d.hingeP; if (Math.hypot(m[0] - c[0], m[1] - c[1]) < this.state.doors[d.id].width * 0.42) return { kind: 'door', id: d.id }; }
    let best = null, bd = tol; for (const { w, P, t, b } of this.lines) { if (c[0] < b[0] - tol || c[1] < b[1] - tol || c[0] > b[2] + tol || c[1] > b[3] + tol) continue; const e = Math.max(0, closest(P, c).d - t); if (e < bd) { bd = e; best = w; } } return best ? { kind: 'wall', id: best.id } : null;
  }
  go(mode) { if (mode !== this.mode) { this.plateAt = null; this.asked = null; } super.go(mode); }
  destroy() { super.destroy(); this.solver.terminate(); this.painter.terminate(); this.plate.close?.(); }
}
