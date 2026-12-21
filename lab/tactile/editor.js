// editor.js (tactile): the drawing under the trays. It adds what the knobs ask of it: settings for the next wall, a value tried before it is
// kept, light and routes laid over the plan, and problems marked where they are, with the way out of them drawn before it is taken.
import { IdeasEditor } from '../ideas/editor.js';
import { WALL_KINDS } from '../../src/spaces.js';
import { centerline } from '../../src/walls.js';
import { fmtIn } from '../../src/units.js';
import { Fit, deep, SLACK } from './fit.js';
export const WARM = [255, 196, 92];
export class TactileEditor extends IdeasEditor {
  constructor(stage, o) {
    super(stage, o); this.on_ = { pointer: true, lens: false, names: true, tape: false, step: true }; this.fit_ = new Fit(this); this.issues = []; this.left = new Set(); this.under_ = 1; this.next_ = { kind: 'wall', thick: 4.5, height: null }; this.pickOnly = 'all'; this.grid = 6; this.lines_ = true; this.lay = null;
    this.solver.terminate(); const own = (f, g) => { const w = new Worker(new URL(f, import.meta.url), { type: 'module' }); w.onmessage = (e) => !this.dead && g(e.data); w.onerror = (e) => console.error('worker:', e.message); return w; };
    this.solver = own('./solver.js', (m) => this.heard(m)); this.light = own('./light.js', (m) => this.shone(m)); for (const w of [this.painter, this.light]) { const c = new MessageChannel(); this.solver.postMessage({ k: 'port', port: c.port1 }, [c.port1]); w.postMessage({ k: 'port', port: c.port2 }, [c.port2]); }
  }
  // ---- checking ----
  solve() { this.busy = true; super.solve(); this.emit('checking'); }
  heard(m) {
    if (m.k === 'failed') { this.busy = false; this.failed = m.why; this.emit('failed'); this.once?.(); this.once = null; return; } super.heard(m); if (m.k !== 'solved' || m.rev < this.rev) return; this.busy = false; this.failed = null; this.found = m.found; this.fit_.swings = m.swings; this.solvedN = (this.solvedN || 0) + 1; this.weigh();
  }
  weigh() { const t = performance.now(), r = this.fit_.all(this.found || []); this.issues = r.list; this.cleared = r.clear; this.missed = r.missed; this.asked_ = r.asked; this.stat.weigh = performance.now() - t; this.emit('issues'); this.paint(); }
  // a stop on purpose, through the same road a real one takes
  breakIt() { this.busy = true; this.emit('checking'); const f = {}; this.solver.postMessage({ k: 'solve', rev: this.rev, walls: this.state.walls, doors: this.state.doors, furn: f, fail: true }); }
  counts(q) { return !this.left.has(q.id) && (q.note || q.need > this.under_); }
  issueOf(id) { const p = this.pieces.find((q) => q.id === id); const q = p && !this.left.has(id) ? this.fit_.look(p) : null; if (q) q.fix = this.fit_.way(p); return q; }
  blocked(p) { return this.fit_.worst(p, undefined, p === this.ghost ? null : this.fit_.meant(p)) ? 'wall' : null; }
  // ---- light and routes ----
  shone(m) {
    if (m.k === 'floor') { this.floor = m; this.lay = null; this.sums(); this.emit('floor'); return; } if (m.gen !== this.floor?.gen) return; if (m.k === 'sun') { this.sunny = m; if (this.show?.k === 'sun') this.cast('sun', m); } if (m.k === 'walk') { this.walked = m; if (this.show?.k === 'walk') this.cast('walk', m); } this.emit(m.k, m);
  }
  ask_(q) { this.light.postMessage(q); }
  // how much floor lies within each foot of glass
  sums() { const { day, inn } = this.floor, n = new Float32Array(61); let all = 0, dark = 0; for (let c = 0; c < day.length; c++) if (inn[c]) { all++; if (day[c] === Infinity) dark++; else n[Math.min(60, Math.ceil(day[c]))]++; } this.reach_ = { n, all, dark }; }
  within(ft) { const { n, all } = this.reach_; let s = 0; for (let i = 0; i <= Math.min(60, Math.floor(ft)); i++) s += n[i]; return s / all; }
  start_() { if (this.from && this.roomAt(this.from)) return this.from; const L = this.rooms.filter((r) => /Corridor|Hall/.test(r.name || '')).sort((a, b) => b.area - a.area), r = L[0] || [...this.rooms].sort((a, b) => b.area - a.area)[0]; if (!r) return null; const c = r.box, m = [(c[0] + c[2]) / 2, (c[1] + c[3]) / 2], free = new Set(); for (const p of this.pieces) for (const q of r.cells) { if (Math.hypot(q[0] - p.x, q[1] - p.y) < Math.max(p.w, p.d) / 12 + 3) free.add(q); } const q = r.cells.filter((x) => !free.has(x)).sort((a, b) => Math.hypot(a[0] - m[0], a[1] - m[1]) - Math.hypot(b[0] - m[0], b[1] - m[1]))[0] || r.cells[0]; return (this.from = [q[0] + 0.5, q[1] + 0.5]); }
  showing(s) { this.show = s; if (!s) this.lay = null; this.paint(); }
  // one point for each square of the floor, laid over the plan and smoothed, so the edge of the light is soft
  cast(k, m) {
    const F = this.floor; if (!F) return; const { W, H, roomOf, inn, day } = F, c = (this.lay?.cv || document.createElement('canvas')); if (c.width !== W || c.height !== H) { c.width = W; c.height = H; } const g = c.getContext('2d'), I = g.createImageData(W, H), D = I.data, dark = this.dark, put = (i, r, gg, b, a) => { D[i] = r; D[i + 1] = gg; D[i + 2] = b; D[i + 3] = a; };
    const got = k === 'walk' ? new Set(m.got) : null; for (let i = 0; i < W * H; i++) { const r = roomOf[i]; if (!inn[i]) continue; const q = i * 4;
      if (k === 'sun') m.on[i] ? put(q, ...WARM, dark ? 150 : 215) : put(q, 17, 18, 24, dark ? 0 : 34);
      else if (k === 'day') { const d = day[i], ft = m.ft; if (d <= ft) put(q, ...(dark ? [255, 255, 255] : [17, 18, 17]), dark ? 92 - 62 * (d / ft) : 4 + 26 * (d / ft)); else put(q, 17, 18, 17, dark ? 0 : d === Infinity ? 92 : 74); }
      else if (m.cover[i]) put(q, ...(dark ? [255, 255, 255] : [17, 18, 17]), dark ? 44 : 26); else if (!got.has(r)) put(q, 214, 58, 36, dark ? 120 : 74); }
    g.putImageData(I, 0, 0); this.lay = { cv: c, x: F.ox, y: F.oy, w: W, h: H }; this.paint();
  }
  // ---- the next wall, and the hand ----
  addWall(w) { const n = this.next_, k = WALL_KINDS[n.kind]; return super.addWall({ ...w, ...k.set, thick: n.thick, ...(n.height ? { height: n.height } : {}) }); }
  near(c, e) { if (e?.altKey) return c; const q = super.near(c, e), g = this.grid / 6; if (this.grid === 6) return q; const hit = Object.values(this.state.walls).some((w) => (w.x1 === q[0] && w.y1 === q[1]) || (w.x2 === q[0] && w.y2 === q[1])); if (hit) return q; const a = this.draft?.P.at(-1), r = (v) => (g ? Math.round(v / g) * g : v); return [a && q[0] === a[0] ? q[0] : r(c[0]), a && q[1] === a[1] ? q[1] : r(c[1])]; }
  align(G) { if (this.lines_) super.align(G); if (this.grid && this.grid !== 6 && !this.guides.length) { const g = this.grid / 6; G.x = Math.round(G.x / g) * g; G.y = Math.round(G.y / g) * g; } }
  hit(p) { const h = super.hit(p); return this.pickOnly === 'all' || !h || h.kind === this.pickOnly ? h : null; }
  tryWall(set) { const w = this.sel?.kind === 'wall' && this.state.walls[this.sel.id]; if (!w) return; if (!this.live) { this.live = { ...w }; this.hideWall(w.id); } this.live = { ...this.live, ...set }; this.paint(); }
  tryTurn(ang) { const p = this.sel?.kind === 'piece' && this.pieces.find((q) => q.id === this.sel.id); if (!p) return; if (!this.lift) { this.lift = { ...p }; this.stale = true; } this.lift = { ...this.lift, ang }; this.paint(); }
  keepTurn() { const l = this.lift; this.lift = null; if (l) this.set(l.id, { ang: l.ang }); }
  down(e) { const p = this.at(e); if (!e.button && this.show?.k === 'walk' && this.pin_ && Math.hypot(p.x - this.pin_[0], p.y - this.pin_[1] + 12) < 22) { this.cv.setPointerCapture?.(e.pointerId); this.drag = { pin: true }; return; } super.down(e); }
  move(e) { if (this.drag?.pin) { const c = this.cell(this.at(e)); if (this.roomAt(c)) { this.from = c; this.emit('from'); this.paint(); } return; } super.move(e); }
  up(e) { if (this.drag?.pin) { this.drag = null; this.emit('from', true); return; } super.up(e); }
  // ---- over the plan ----
  marks(g, L) {
    if (this.lay && this.show) { const v = this.view, l = this.lay; g.save(); g.globalCompositeOperation = this.dark ? 'screen' : 'multiply'; g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(l.cv, v.ox + l.x * v.scale, v.oy + l.y * v.scale, l.w * v.scale, l.h * v.scale); g.restore(); }
    super.marks(g, L); if (this.show?.k === 'walk') this.pin(g, L); else this.pin_ = null; this.faults(g, L);
  }
  pin(g, L) { const c = this.start_(); if (!c) return; const [x, y] = (this.pin_ = this.px(c)); g.save(); g.fillStyle = L.ink; g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x - 3, y - 9, x - 9, y - 12, x - 9, y - 19); g.arc(x, y - 19, 9, Math.PI, 0); g.bezierCurveTo(x + 9, y - 12, x + 3, y - 9, x, y); g.fill(); g.fillStyle = L.paper; g.beginPath(); g.arc(x, y - 19, 3.4, 0, 7); g.fill(); g.restore(); }
  // what is wrong is hatched exactly where it is wrong
  hatch(g, L, S, T, w = 1.3) { g.save(); this.path(g, S, true); g.clip(); this.path(g, T, true); g.globalAlpha = 0.2; g.fillStyle = L.red; g.fill(); g.globalAlpha = 1; g.clip(); const P = S.map((c) => this.px(c)), x0 = Math.min(...P.map((q) => q[0])), x1 = Math.max(...P.map((q) => q[0])), y0 = Math.min(...P.map((q) => q[1])), y1 = Math.max(...P.map((q) => q[1])), h = y1 - y0; g.strokeStyle = L.red; g.lineWidth = w; g.beginPath(); for (let x = x0 - h; x < x1; x += 4.5) { g.moveTo(x, y1); g.lineTo(x + h, y0); } g.stroke(); g.restore(); }
  faults(g, L) {
    const S = this.sel, now = this.lift || this.ghost || (S?.kind === 'piece' && this.pieces.find((p) => p.id === S.id)); this.badPiece = null;
    const mark = (p, near) => { const C = this.corners(p); for (const o of near) if (deep(C, o.S) > SLACK) this.hatch(g, L, o.S, C); };
    if (now && !(this.ghost && !this.ghost.seen) && !this.left.has(now.id)) { const but = this.fit_.meant(now), N = this.fit_.around(now).filter((o) => !but.has(o.id)), bad = N.filter((o) => deep(this.corners(now), o.S) > SLACK); if (bad.length) { mark(now, bad); this.path(g, this.corners(now), true); g.strokeStyle = L.red; g.lineWidth = 1.8; g.stroke(); this.badPiece = now.id; } }
    if (this.checks_) for (const q of this.issues) { if (!q.piece) continue; const p = this.pieces.find((x) => x.id === (q.note ? q.furn : q.id)); if (!p || p.id === S?.id) continue; const on = this.counts(q), [x, y] = this.px([p.x, p.y]); if (x < -40 || y < -40 || x > this.W + 40 || y > this.H + 40 || !on) continue; const hot = this.hot === q.id, r = hot ? 7 : 4; if (!q.note && this.view.scale > 3.2) { this.path(g, this.corners(p), true); g.strokeStyle = L.red; g.lineWidth = hot ? 2.4 : 1.4; g.stroke(); } g.fillStyle = L.red; g.beginPath(); g.arc(x, y, r, 0, 7); q.note ? (g.strokeStyle = L.red, g.lineWidth = 1.6, g.stroke()) : g.fill(); if (hot) { g.strokeStyle = L.red; g.lineWidth = 1.4; g.beginPath(); g.arc(x, y, 13, 0, 7); g.stroke(); } }
    if (this.way) { const { p, fix } = this.way, a = this.px([p.x, p.y]), b = this.px([fix.x, fix.y]), q = { ...p, x: fix.x, y: fix.y }; g.save(); this.path(g, this.corners(q), true); g.fillStyle = L.paper; g.globalAlpha = 0.72; g.fill(); g.globalAlpha = 1; this.piece(g, q, this.view, L); this.path(g, this.corners(q, 2 / this.k), true); g.strokeStyle = L.ink; g.lineWidth = 1.6; g.setLineDash([5, 4]); g.stroke(); g.setLineDash([]); const l = Math.hypot(b[0] - a[0], b[1] - a[1]), ux = (b[0] - a[0]) / l, uy = (b[1] - a[1]) / l, R = Math.max(26, l) ; const e = [a[0] + ux * R, a[1] + uy * R]; g.fillStyle = L.ink; g.strokeStyle = L.ink; g.lineWidth = 2.2; g.beginPath(); g.moveTo(...a); g.lineTo(e[0] - ux * 6, e[1] - uy * 6); g.stroke(); g.beginPath(); g.moveTo(...e); g.lineTo(e[0] - ux * 11 - uy * 6, e[1] - uy * 11 + ux * 6); g.lineTo(e[0] - ux * 11 + uy * 6, e[1] - uy * 11 - ux * 6); g.closePath(); g.fill(); g.restore(); }
  }
  // go to one problem and hold it
  goTo(q) { const p = this.pieces.find((x) => x.id === (q.note ? q.furn : q.id)), c = p ? [p.x, p.y] : q.at; if (!c) return; if (this.mode !== 'plan') this.go('plan'); const s = Math.max(this.view.scale, Math.min(13, 230 / (Math.max(p?.w || 60, p?.d || 60) / 6))); this.fly({ scale: s, ox: this.W / 2 - c[0] * s, oy: (this.H - 170) / 2 - c[1] * s }); this.select(p ? { kind: 'piece', id: p.id } : null); }
  wallHits(w, thick) { const L = []; const t = thick / 12, P = centerline(w); for (let i = 1; i < P.length; i++) { const p = P[i - 1], q = P[i], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l < 1e-6) continue; const nx = (-(q[1] - p[1]) / l) * t, ny = ((q[0] - p[0]) / l) * t; L.push([[p[0] + nx, p[1] + ny], [q[0] + nx, q[1] + ny], [q[0] - nx, q[1] - ny], [p[0] - nx, p[1] - ny]]); } const x0 = Math.min(...P.map((q) => q[0])) - 14, x1 = Math.max(...P.map((q) => q[0])) + 14, y0 = Math.min(...P.map((q) => q[1])) - 14, y1 = Math.max(...P.map((q) => q[1])) + 14; this.near_ = this.near_?.id === w.id && this.near_.rev === this.solvedN ? this.near_ : { id: w.id, rev: this.solvedN, L: this.pieces.filter((p) => p.x > x0 && p.x < x1 && p.y > y0 && p.y < y1 && !/rug|tree|lantern|shrub/.test(p.asset)) }; return this.near_.L.find((p) => { const C = this.corners(p); return L.some((S) => deep(C, S) > SLACK); }) || null; }
  destroy() { super.destroy(); this.light.terminate(); }
}
export { fmtIn };
