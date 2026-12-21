// editor.js (ideas): the Studio's editor with five things that can be switched on and off. Nothing in lab/studio/ is changed.
import { StudioEditor } from '../studio/editor.js';
import { pieceOf } from '../scene/assets.js';
import { centerline, wallT, wallOutline } from '../../src/walls.js';
import { fmtIn } from '../../src/units.js';
import { force, calm } from '../glass/glass.js';
import { cursor } from './cursors.js';
import { Names, areaOf } from './names.js';
const still = () => force.calm || calm.matches, LOOK = { ink: '#111211', paper: '#ecebe8', floor: '#fbfbf9' };
const soft = (t) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2), toward = (a, b, ms, tau) => b + (a - b) * Math.exp(-ms / tau);
export const R = 96;      // the lens, in pixels
const M = 260, POWER = 2.6;

export class IdeasEditor extends StudioEditor {
  constructor(stage, o) {
    super(stage, o); this.on_ = { pointer: true, lens: false, names: true, tape: false, step: true }; this.held = {}; this.names_ = new Names(); this.grip = { a: 0 }; this.lens_ = { z: 0 }; this.rooms = [];
    // the same solver, a painter that can leave names out, and a second painter for what the lens shows
    this.painter.terminate(); const own = (f) => { const w = new Worker(new URL('./painter.js', import.meta.url), { type: 'module' }); w.onmessage = (e) => f(e.data); w.onerror = (e) => console.error('worker:', e.message); return w; };
    this.painter = own((m) => (m.k === 'rooms' ? this.shaped(m.rooms) : this.heard(m))); this.loupe = own((m) => this.seenIn(m));
    const a = new MessageChannel(), b = new MessageChannel(); this.painter.postMessage({ k: 'next', port: b.port1 }, [b.port1]); this.loupe.postMessage({ k: 'port', port: b.port2 }, [b.port2]); this.solver.postMessage({ k: 'port', port: a.port1 }, [a.port1]); this.painter.postMessage({ k: 'port', port: a.port2 }, [a.port2]);
    this.painter.postMessage({ k: 'mute', on: true }); this.loupe.postMessage({ k: 'mute', on: true });
  }
  is(k) { return !this.before && (this.on_[k] || !!this.held[k]); }
  use(k, v, held = false) {
    const was = this.is(k); if (k === 'before') this.before = v; else (held ? this.held : this.on_)[k] = v; if (k !== 'before' && was === this.is(k)) return;
    if (k === 'names' || k === 'before') { this.painter.postMessage({ k: 'mute', on: this.is('names') }); this.stale = true; } if (k === 'step' && !v) this.leave(); if (this.before && this.focus) this.leave(); this.wear(); this.paint(); this.emit('ideas');
  }

  // ---- the shape of the rooms ----
  shaped(rooms) { this.rooms = rooms; this.at_ = new Map(); for (const r of rooms) for (const [x, y] of r.cells) this.at_.set(x * 4096 + y, r); this.spread(); }
  roomAt(c) { return this.at_?.get(Math.floor(c[0]) * 4096 + Math.floor(c[1])) || null; }
  // what stands on the floor, in half-foot squares: furniture, walls, and where doors swing
  spread() {
    const S = new Set(), put = (x, y) => S.add(Math.floor(x) * 4096 + Math.floor(y)), box = (P, f) => { const X = P.map((q) => q[0]), Y = P.map((q) => q[1]); for (let y = Math.floor(Math.min(...Y)); y < Math.max(...Y); y++) for (let x = Math.floor(Math.min(...X)); x < Math.max(...X); x++) if (f(x + 0.5, y + 0.5)) put(x, y); };
    for (const p of this.pieces) { const c = Math.cos(-p.ang), s = Math.sin(-p.ang), w = p.w / 12 + 0.45, d = p.d / 12 + 0.45; box(this.corners(p), (x, y) => { x -= p.x; y -= p.y; return Math.abs(x * c - y * s) < w && Math.abs(x * s + y * c) < d; }); if (/desk/.test(p.asset)) { const C = Math.cos(p.ang), S_ = Math.sin(p.ang), P = [[-2, 0], [2, 0], [2, p.d / 12 + 3], [-2, p.d / 12 + 3]].map(([u, v]) => [p.x + u * C - v * S_, p.y + u * S_ + v * C]); box(P, () => true); } }      // its chair stands out in front
    for (const w of Object.values(this.state.walls)) { const P = centerline(w), t = wallT(w) / 2 + 0.3; for (let i = 1; i < P.length; i++) { const [a, b] = [P[i - 1], P[i]], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) * 2)); for (let k = 0; k <= n; k++) { const x = a[0] + ((b[0] - a[0]) * k) / n, y = a[1] + ((b[1] - a[1]) * k) / n; for (const [u, v] of [[-t, -t], [t, -t], [t, t], [-t, t]]) put(x + u, y + v); } } }
    for (const d of this.A.doors) if (d.arc) box([d.hingeP, ...d.arc], () => true);
    this.names_.plan(this.rooms, (x, y) => S.has(Math.floor(x) * 4096 + Math.floor(y))); this.paint();
  }
  recheck() { super.recheck(); this.spread(); }

  // ---- the lens ---- a small plate at a larger scale, drawn afresh by its own painter, so what it shows is sharp and never a blown-up picture
  get power() { return Math.min(64, Math.max(this.view.scale * 1.5, Math.min(this.view.scale * POWER, 40))); }
  look_(c) {
    const s = this.power, now = this.lens_.asked; if (this.lens_.busy) return; if (now && now.scale === s && now.rev === this.known && now.dark === this.dark && now.n === this.pieces_() && Math.max(Math.abs(c[0] - now.c[0]), Math.abs(c[1] - now.c[1])) * s < M * 0.55) return;
    const D = 2 * R; this.lens_.busy = true; this.lens_.asked = { c, scale: s, rev: this.known, dark: this.dark, n: this.pieces_() };
    this.loupe.postMessage({ k: 'plate', id: 1, seen: 0, view: { scale: s, ox: R - c[0] * s, oy: R - c[1] * s }, W: D, H: D, m: M, dpr: this.dpr, mode: 'plan', dark: this.dark, look: LOOK, lens: { ...this.lens }, sun: this.sun, hide: [], doors: null, pieces: this.pieces });
  }
  pieces_() { return `${this.pieces.length}|${this.rev}|${this.undoList.length}|${this.redoList.length}`; }
  seenIn(m) { if (m.k !== 'plate') return; this.lens_.busy = false; this.lens_.plate?.close?.(); this.lens_.plate = m.bmp; this.lens_.at = m.at; this.stat.lens = m.ms; this.paint(); }
  get lensOn() { return this.is('lens') && this.mode === 'plan' && !!this.ptr && !this.drag && !this.ghost; }
  drawLens(g, L, ms) {
    const Z = this.lens_, on = this.lensOn; if (on) Z.p = this.ptr; Z.z = still() ? +on : toward(Z.z, +on, ms, 55); if (Math.abs(Z.z - +on) < 0.004) Z.z = +on; if (!Z.z || !Z.p) { this.emit('lens', null); return false; }
    const c = this.cell(Z.p), S = this.power, s = this.view.scale * (S / this.view.scale) ** Z.z, r = R * (0.55 + 0.45 * Z.z), { x, y } = Z.p; if (on) this.look_(c);
    g.save(); g.beginPath(); g.arc(x, y, r, 0, 7); g.clip(); g.fillStyle = L.paper; g.fillRect(x - r, y - r, 2 * r, 2 * r);
    const show = (bmp, P) => { const k = s / P.scale; g.drawImage(bmp, x - c[0] * s + (0 - (P.ox + P.m)) * k, y - c[1] * s + (0 - (P.oy + P.m)) * k, (bmp.width / P.d) * k, (bmp.height / P.d) * k); };
    if (this.plateAt) show(this.plate, this.plateAt); if (Z.plate && Z.at.dark === this.dark) show(Z.plate, Z.at);
    // what is pointed at, held in the lens too
    const q = this.is('pointer') && this.grab(); if (q) this.brackets(g, L, { x: x + (q.x - x) * (s / this.view.scale), y: y + (q.y - y) * (s / this.view.scale), w: q.w0 * s + 12, h: q.h0 * s + 12, ang: q.ang }, Z.z, 13, 1.8);
    g.restore(); this.emit('lens', { x, y, r, z: Z.z, text: this.told_(c) }); return on ? Z.z !== 1 : true;
  }
  // what is under the pointer, in words
  told_(c) {
    const h = this.hover, p = h?.kind === 'piece' && this.pieces.find((q) => q.id === h.id); if (p) return [pieceOf(p.asset).name, `${fmtIn(p.w)} × ${fmtIn(p.d)}`];
    if (h?.kind === 'wall' && this.state.walls[h.id]) return ['Wall', `${fmtIn(wallT(this.state.walls[h.id]) * 6)} thick`]; if (h?.kind === 'door' && this.state.doors[h.id]) return ['Door', fmtIn(this.state.doors[h.id].width * 6)];
    const r = this.roomAt(c); return r?.name ? [r.name, areaOf(r)] : null;
  }

  // ---- the pointer ----
  // what the brackets hold, in pixels, with its true size in plan units as w0 and h0
  grab() {
    const h = this.hover, k = this.view.scale; if (!h || this.drag?.on || this.tool !== 'select') return null;
    if (h.kind === 'piece') { const p = this.pieces.find((q) => q.id === h.id); if (!p) return null; const [x, y] = this.px([p.x, p.y]); return { id: p.id, x, y, w0: p.w / 6, h0: p.d / 6, w: (p.w / 6) * k + 10, h: (p.d / 6) * k + 10, ang: p.ang }; }
    if (h.kind === 'door') { const d = this.A.doors.find((q) => q.id === h.id); if (!d?.arc) return null; const P = [d.hingeP, ...d.arc], X = P.map((q) => q[0]), Y = P.map((q) => q[1]), a = Math.min(...X), b = Math.min(...Y), w = Math.max(...X) - a, t = Math.max(...Y) - b, [x, y] = this.px([a + w / 2, b + t / 2]); return { id: h.id, x, y, w0: w, h0: t, w: w * k + 10, h: t * k + 10, ang: 0 }; }
    // a wall is held where you are on it, across its true thickness, like a caliper
    const w = this.state.walls[h.id]; if (!w || !this.ptr) return null; const P = centerline(w), c = this.cell(this.ptr); let best = null; for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (!l) continue; const t = Math.max(0, Math.min(1, ((c[0] - a[0]) * (b[0] - a[0]) + (c[1] - a[1]) * (b[1] - a[1])) / l / l)), q = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], d = Math.hypot(q[0] - c[0], q[1] - c[1]); if (!best || d < best.d) best = { d, q, ang: Math.atan2(b[1] - a[1], b[0] - a[0]) }; }
    const [x, y] = this.px(best.q); return { id: w.id, wall: true, x, y, w0: 26 / k, h0: wallT(w), w: 26, h: Math.max(2, wallT(w) * k) + 11, ang: best.ang };
  }
  brackets(g, L, q, a, len = 9, lw = 1.6) {
    if (a <= 0.01) return; const w = q.w / 2, h = q.h / 2, e = Math.min(len, w, h); g.save(); g.translate(q.x, q.y); g.rotate(q.ang); g.globalAlpha = a; g.strokeStyle = L.ink; g.lineWidth = lw; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath();
    if (q.wall) for (const s of [-1, 1]) { g.moveTo(-w, s * h); g.lineTo(w, s * h); } else for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { g.moveTo(u * w, v * (h - e)); g.lineTo(u * w, v * h); g.lineTo(u * (w - e), v * h); } g.stroke(); g.restore();
  }
  drawGrip(g, L, ms) {
    const G = this.grip, q = this.grab(), k = still() ? 1 : 1 - Math.exp(-ms / 38); if (!q) { G.a = still() ? 0 : Math.max(0, G.a - ms / 90); if (G.a && G.q) this.brackets(g, L, G.q, G.a); if (!G.a) G.q = null; return G.a > 0; }
    const down = !!this.drag && !this.drag.on, to = { ...q, w: q.w - (down && !q.wall ? 6 : 0), h: q.h - (down ? 5 : 0) }; let f = G.q;
    // it opens from the pointer; from one thing to the next it travels
    if (!f) f = { ...to, x: this.ptr.x, y: this.ptr.y, w: 6, h: 6 }; if (f.id !== q.id) { let d = (to.ang - f.ang) % (Math.PI / 2); if (d > Math.PI / 4) d -= Math.PI / 2; if (d < -Math.PI / 4) d += Math.PI / 2; const turn = Math.abs(Math.round((to.ang - f.ang - d) / (Math.PI / 2))) % 2; f = { ...f, ang: to.ang - d, ...(turn ? { w: f.h, h: f.w } : {}) }; }
    const wasView = G.v && (G.v.scale !== this.view.scale || G.v.ox !== this.view.ox || G.v.oy !== this.view.oy), stay = wasView || (q.wall && f.id === q.id && G.home); G.v = this.view; const n = { ...to }; if (!stay) for (const z of ['x', 'y', 'w', 'h', 'ang']) n[z] = f[z] + (to[z] - f[z]) * k;
    const off = ['x', 'y', 'w', 'h'].some((z) => Math.abs(n[z] - to[z]) > 0.3) || Math.abs(n.ang - to.ang) > 0.01; G.home = !off; G.q = off ? n : to; G.a = still() ? 1 : Math.min(1, G.a + ms / 70); this.brackets(g, L, G.q, G.a); return off || G.a < 1;
  }
  // which picture the system pointer wears
  wear() {
    const own = this.is('pointer'), s = this.stage; s.classList.toggle('own', own); const D = this.drag, held = D?.on || this.cv.style.cursor === 'grabbing'; if (!own) { this.cv.style.cursor = held ? 'grabbing' : this.tool !== 'select' ? 'crosshair' : this.hover ? 'pointer' : 'default'; return; }
    for (const k of ['arrow', 'move']) { s.style.setProperty(`--c-${k}`, cursor(k, this.dark)); s.style.setProperty(`--c-${k}-on`, cursor(k, !this.dark)); }
    if (this.mode !== 'plan') { if (held) this.cv.style.cursor = cursor('move', this.dark); return; } const k = D?.on ? 'move' : this.tool === 'select' && this.hover ? 'dot' : 'cross', solid = this.hover?.kind === 'wall' && k === 'dot' && this.state.walls[this.hover.id] && this.view.scale * wallT(this.state.walls[this.hover.id]) > 7; this.cv.style.cursor = cursor(k, solid ? !this.dark : this.dark);
  }

  // ---- distances ---- from the pointer to the walls either side; from a piece, the clear space round it
  get tapeOn() { return this.is('tape') && this.mode === 'plan' && !!this.ptr && !this.drag && !this.ghost && !this.draft; }
  solids() { if (this.solidOf !== this.state.walls || this.solidRev !== this.rev) { this.solidOf = this.state.walls; this.solidRev = this.rev; this.solid = Object.values(this.state.walls).flatMap((w) => wallOutline(centerline(w), wallT(w)).map((P) => ({ P, b: [Math.min(...P.map((q) => q[0])), Math.min(...P.map((q) => q[1])), Math.max(...P.map((q) => q[0])), Math.max(...P.map((q) => q[1]))] }))); } return this.solid; }
  // the first face met from a point, going one way along an axis
  ray(c, ax, dir, skip) {
    const o = 1 - ax; let best = Infinity; const face = (P) => { for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; if (a[o] > c[o] === b[o] > c[o]) continue; const v = a[ax] + ((c[o] - a[o]) / (b[o] - a[o])) * (b[ax] - a[ax]), d = (v - c[ax]) * dir; if (d > 0.01 && d < best) best = d; } };
    for (const { P, b } of this.solids()) if (c[o] >= b[o] && c[o] <= b[o + 2] && (dir > 0 ? b[ax + 2] > c[ax] : b[ax] < c[ax])) face(P); if (skip) for (const p of this.pieces) if (p !== skip && Math.abs(p.x - c[0]) < 60 && Math.abs(p.y - c[1]) < 60) face(this.corners(p)); return best;
  }
  inside(c) { return this.solids().some(({ P, b }) => { if (c[0] < b[0] || c[1] < b[1] || c[0] > b[2] || c[1] > b[3]) return false; let r = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if (P[i][1] > c[1] !== P[j][1] > c[1] && c[0] < ((P[j][0] - P[i][0]) * (c[1] - P[i][1])) / (P[j][1] - P[i][1]) + P[i][0]) r = !r; return r; }); }
  spans() {
    const p = this.hover?.kind === 'piece' && this.pieces.find((q) => q.id === this.hover.id), c = this.cell(this.ptr), L = []; if (this.hover?.kind === 'wall') return L;
    if (p) { const C = this.corners(p), b = [0, 1].map((i) => [Math.min(...C.map((q) => q[i])), Math.max(...C.map((q) => q[i]))]); for (const ax of [0, 1]) for (const dir of [-1, 1]) { const a = [p.x, p.y]; a[ax] = b[ax][dir > 0 ? 1 : 0]; if (this.inside(a)) continue; const d = this.ray(a, ax, dir, p); if (d > 0.5 && d < 200) { const e = [...a]; e[ax] += d * dir; L.push({ a, b: e, ax, d }); } } return L; }
    for (const ax of [0, 1]) { const m = this.ray(c, ax, -1), n = this.ray(c, ax, 1); if (m > 400 || n > 400) continue; const a = [...c], b = [...c]; a[ax] -= m; b[ax] += n; L.push({ a, b, ax, d: m + n, far: m > n ? -m / 2 : n / 2 }); } return L;
  }
  drawTape(g, L) {
    if (!this.tapeOn) return; g.save(); g.strokeStyle = g.fillStyle = L.ink; g.lineWidth = 1; g.lineCap = 'butt'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '600 12px "Helvetica Neue", Helvetica, Arial, sans-serif';
    for (const s of this.spans()) {
      const a = this.px(s.a), b = this.px(s.b), t = fmtIn(s.d * 6), w = g.measureText(t).width + 10, long = Math.hypot(b[0] - a[0], b[1] - a[1]), m = s.far == null ? [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] : [this.ptr.x + (s.ax ? 0 : s.far * this.view.scale), this.ptr.y + (s.ax ? s.far * this.view.scale : 0)], fits = long > (s.ax ? 26 : w + 10), at = fits ? m : s.ax ? [m[0] + w / 2 + 6, m[1]] : [m[0], m[1] - 15];
      g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); g.lineWidth = 1.8; g.beginPath(); for (const q of [a, b]) { g.moveTo(q[0] - 4, q[1] + 4); g.lineTo(q[0] + 4, q[1] - 4); } g.stroke(); g.lineWidth = 1; g.fillStyle = L.floor; g.beginPath(); g.roundRect(at[0] - w / 2, at[1] - 9, w, 18, 5); g.fill(); g.fillStyle = L.ink; g.fillText(t, at[0], at[1] + 0.5);
    } g.restore();
  }

  // ---- stepping into a room ----
  enter(r) {
    if (this.focus?.r === r && !this.focus.out) return this.leave(); const [x0, y0, x1, y1] = r.box, p = { l: 260, r: 60, t: 84, b: 116 }, narrow = this.W < 900, l = narrow ? 40 : p.l, s = Math.min((this.W - l - p.r) / (x1 - x0), (this.H - p.t - p.b) / (y1 - y0), 46); const back = this.focus?.back || this.view;
    this.focus = { r, back, a: this.focus?.a || 0 }; this.fly({ scale: s, ox: l + (this.W - l - p.r) / 2 - ((x0 + x1) / 2) * s, oy: p.t + (this.H - p.t - p.b) / 2 - ((y0 + y1) / 2) * s }); this.emit('ideas');
  }
  leave() { const f = this.focus; if (!f || f.out) return false; f.out = true; this.fly(f.back); this.emit('ideas'); return true; }
  // one movement: the scale changes evenly to the eye, and the point that stays still stays still
  fly(to) {
    const from = this.view, id = (this.flight = {}); if (still()) { this.view = to; this.stale = true; this.paint(); this.emit('view'); return; } const t0 = performance.now(), ds = to.scale - from.scale, T = Math.min(620, 300 + 170 * Math.abs(Math.log(to.scale / from.scale)));
    const step = () => { if (this.dead || this.flight !== id) return; const t = Math.min(1, (performance.now() - t0) / T), u = soft(t), s = from.scale * (to.scale / from.scale) ** u, k = Math.abs(ds) < 0.01 ? u : (s - from.scale) / ds; this.view = t === 1 ? to : { scale: s, ox: from.ox + (to.ox - from.ox) * k, oy: from.oy + (to.oy - from.oy) * k }; this.settle(); this.paint(); this.emit('view'); if (t < 1) requestAnimationFrame(step); else this.flight = null; }; step();
  }
  drawFocus(g, L, ms) {
    const f = this.focus; if (!f) return false; const to = f.out ? 0 : 1; f.a = still() ? to : toward(f.a, to, ms, 110); if (Math.abs(f.a - to) < 0.01) f.a = to; if (!f.a && f.out) { this.focus = null; this.emit('ideas'); return false; }
    // the room and the walls that make it stay; the rest steps back
    f.shape ||= this.shapeOf(f.r); const c = (this.veil ||= document.createElement('canvas')), v = this.view, d = this.dpr, q = c.getContext('2d'), F = f.shape, k = v.scale * d; if (c.width !== this.cv.width || c.height !== this.cv.height) { c.width = this.cv.width; c.height = this.cv.height; }
    q.setTransform(1, 0, 0, 1, 0, 0); q.globalCompositeOperation = 'copy'; q.globalAlpha = 0.86 * f.a; q.fillStyle = L.paper; q.fillRect(0, 0, c.width, c.height); q.globalAlpha = 1; q.globalCompositeOperation = 'destination-out'; q.setTransform(k, 0, 0, k, v.ox * d, v.oy * d); q.drawImage(F.floor, F.x, F.y, F.w, F.h); q.save(); q.clip(F.near); q.fill(F.walls); q.restore(); g.drawImage(c, 0, 0, this.W, this.H); return f.a !== to;
  }
  // the floor of a room up to the middle of its walls, found by filling outwards from it, and the walls themselves
  shapeOf(r) {
    const N = 8, x0 = r.box[0] - 3, y0 = r.box[1] - 3, w = r.box[2] - r.box[0] + 6, h = r.box[3] - r.box[1] + 6, X = w * N, Y = h * N, set = new Set(r.cells.map(([x, y]) => x * 4096 + y)), near = new Path2D(), walls = new Path2D(), in_ = new Uint8Array(w * h);
    for (const [x, y] of r.cells) { near.rect(x - 1.5, y - 1.5, 4, 4); for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) in_[(y + j - y0) * w + x + i - x0] = 1; } for (const o of this.solids()) { o.P.forEach((q, i) => (i ? walls.lineTo(...q) : walls.moveTo(...q))); walls.closePath(); }
    const make = () => { const c = document.createElement('canvas'); c.width = X; c.height = Y; return c; }, m = make(), g = m.getContext('2d', { willReadFrequently: true }); g.setTransform(N, 0, 0, N, -x0 * N, -y0 * N); g.fill(walls); const B = g.getImageData(0, 0, X, Y), seen = new Uint8Array(X * Y), Q = [], A = new Uint8Array(X * Y); for (let i = X + 1; i < X * Y - X - 1; i++) if (B.data[i * 4 + 3] > 90) A[i] = A[i - 1] = A[i + 1] = A[i - X] = A[i + X] = 1;      // a hair's gap between two walls is no opening
    const go = (x, y) => { if (x < 0 || y < 0 || x >= X || y >= Y) return; const i = y * X + x; if (seen[i] || A[i] || !in_[((y / N) | 0) * w + ((x / N) | 0)]) return; seen[i] = 1; Q.push(i); }; for (const [x, y] of r.cells) { const u = (x - x0) * N + N / 2, v = (y - y0) * N + N / 2; if ([[-1, 0], [1, 0], [0, -1], [0, 1]].every(([a, b]) => set.has((x + a) * 4096 + y + b))) go(u, v); } while (Q.length) { const i = Q.pop(), x = i % X, y = (i / X) | 0; go(x + 1, y); go(x - 1, y); go(x, y + 1); go(x, y - 1); }
    const I = g.createImageData(X, Y); for (let y = 3; y < Y - 3; y++) for (let x = 3; x < X - 3; x++) { const i = y * X + x; if (seen[i] || [1, 3].some((n) => seen[i - n] || seen[i + n] || seen[i - n * X] || seen[i + n * X])) I.data[i * 4 + 3] = 255; } const floor = make(); floor.getContext('2d').putImageData(I, 0, 0); return { floor, x: x0, y: y0, w, h, near, walls };
  }
  dbl(e) { if (this.is('step') && this.mode === 'plan' && this.tool === 'select') { const p = this.at(e), h = this.hit(p), r = h?.kind === 'wall' || h?.kind === 'door' ? null : this.roomAt(this.cell(p)); if (r) { this.select(null); return this.enter(r); } } super.dbl(e); }
  escape(all) { if (!all && !this.sel && !this.ghost && !this.drag && this.tool === 'select' && this.mode === 'plan' && this.leave()) return true; return super.escape(all); }
  fit() { this.flight = null; if (this.focus) { this.focus.out = true; } super.fit(); }
  zoom(...a) { this.flight = null; super.zoom(...a); }

  strength() { const f = this.focus, T = this.tapeOn ? this.spans().map((s) => [this.px(s.a), this.px(s.b)]) : []; return (id, b) => (T.some(([p, q]) => Math.max(p[0], q[0]) > b.x && Math.min(p[0], q[0]) < b.x + b.w && Math.max(p[1], q[1]) > b.y && Math.min(p[1], q[1]) < b.y + b.h) ? 0 : 1) * (f && id !== f.r.id ? 1 - f.a : 1); }

  // ---- all of it, over the plan ----
  marks(g, L) {
    const t = performance.now(), ms = Math.min(50, t - (this.last || t)); this.last = t; let more = this.drawFocus(g, L, ms); if (this.is('names')) { if (!this.gliding || !this.names_.list) this.names_.lay(this.view.scale); this.names_.draw(g, this.view, L.ink, this.W, this.H, this.strength()); }
    const own = this.is('pointer'), h = this.hover; if (own && h?.kind === 'piece') this.hover = null; super.marks(g, L); if (own && h?.kind === 'piece' && this.pieces.some((p) => p.id === h.id)) this.hover = h;
    if (own) more = this.drawGrip(g, L, ms) || more; this.drawTape(g, L); more = this.drawLens(g, L, ms) || more; if (more) this.paint(); else this.last = 0;
  }
  move(e) { super.move(e); if (!!e.altKey !== !!this.held.tape && !this.drag && !this.ghost && !this.draft) this.use('tape', e.altKey, true); this.wear(); if (this.lensOn || this.tapeOn || (this.is('pointer') && this.hover?.kind === 'wall')) this.paint(); }
  down(e) { super.down(e); if (this.hover) this.paint(); } up(e) { super.up(e); this.wear(); this.paint(); }
  setTool(t) { super.setTool(t); this.wear(); }
  destroy() { super.destroy(); this.loupe.terminate(); }
}
