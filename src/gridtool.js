// gridtool.js: a grid for columns under the hand (colgrid.js). Drag a rectangle and it is there, then type how far apart. Pull a line by its number or letter, the diamond to bend it, the square at a
// corner to fan it out, the round hold to turn it, a column to take it out of line. frametool.js owns this and offers it the pointer first. Every edit is one step of the planner's own.
import { toPlan, toGrid, square, lineOn, postAt, colId, middleOf, steady, gridSay, changedGrid, overBox, bays, nextKey, centred, bowed, sagOf, sweepOf, fanOf, slantOf, bendFor, fanFor, letter, LEAST } from './colgrid.js';
import { holderAt, feetIn } from './structure.js';
import { CELL_IN, closest } from './walls.js';
import { widthOf } from './sections.js';
import { parseLength, fmtIn } from './units.js';
const INK = '#111211', SOFT = 'rgba(17,18,17,0.34)', dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), clamp = (v, a, b) => Math.max(a, Math.min(b, v)), half = (v) => Math.round(v * 2) / 2, r4 = (v) => Math.round(v * 1e4) / 1e4, FACE = '"Helvetica Neue", Helvetica, Arial, sans-serif', deg = (v) => `${Math.round(v)}°`;
export class GridTool {
  constructor(F) { this.F = F; this.S = F.S; this.id = null; this.line = null; this.most = 144; this.run = 'both'; this.a = this.b = this.drag = this.op = null; this.typed = ''; this.just = false; }
  get on() { return this.F.kind === 'grid' && this.F.open; } get g() { return this.S.state.grids?.[this.id] || null; } get now() { return this.S.now.grids?.[this.id] || null; }
  // the line that is picked, while it is there: a step back can take it away
  get line() { const q = this.line_; return q && this.g?.[q.way].some((x) => x[0] === q.key) ? q : null; } set line(q) { this.line_ = q; }
  busy() { return !!(this.a || this.drag); }
  pick(id, line = null) { this.id = id; this.line = line; this.typed = ''; this.just = false; this.F.sync(); }
  drop() { this.id = this.line = this.a = this.b = this.drag = this.op = null; this.typed = ''; this.just = false; }
  // ---------- changing it ----------
  say(t) { this.F.say_ = t; }
  held(g) { return [...Object.values(this.S.state.columns || {}), ...Object.values(this.S.state.beams || {})].some((q) => q.grid === g.id && q.lock); }
  attempt(set, label) { const g = this.g; if (!g) return false; if (this.held(g)) { this.say('Something on this grid is locked. Unlock it to change the grid'); return false; } const no = gridSay(changedGrid(g, set)); if (no) { this.say(no[0].toUpperCase() + no.slice(1)); return false; } this.op = { t: 'setGrid', id: g.id, set, label }; this.S.tryOp(this.op); return true; }
  keep() { const op = this.op; this.op = null; this.S.drop3(); if (op) this.S.commit(op); this.F.sync(); return !!op; }
  set(set, label) { if (this.attempt(set, label)) this.keep(); else { this.op = null; this.F.sync(); } }
  shape(set, label) { return this.attempt(steady(this.g, set), label); }
  // the lines of one way, somewhere else; the middle of a flat grid stays between its outer lines
  lines(way, L, more = {}) { const c = centred({ ...this.g, [way]: L }); return { at: c.at, u: c.u, v: c.v, ...more }; }
  number(k, v) {      // what a knob turns (frametray.js)
    const g = this.g; if (k === 'nu' || k === 'nv') { const w = k[1], L = g[w]; return this.attempt(this.lines(w, bays(L, Math.round(v), L.length > 1 ? undefined : this.most / CELL_IN)), `${Math.round(v)} bays`); } if (k === 'du' || k === 'dv') { const w = k[1]; return this.attempt(this.lines(w, bays(g[w], g[w].length - 1, v / CELL_IN)), `Lines ${fmtIn(v)} apart`); }
    if (k === 'gap') return this.attempt(this.gapTo(v), `Lines ${fmtIn(v)} apart`); if (k === 'turn') return this.shape({ turn: ((v % 360) + 360) % 360 || null }, `Turned a grid to ${deg(v)}`);
    if (k === 'bend') return this.shape({ bend: r9(bendFor(g, v)) || null }, `Bent a grid ${deg(v)}`); if (k === 'fan') return this.shape({ fan: r9(fanFor(g, v)) || null }, `Fanned a grid out ${deg(v)}`); if (k === 'slant') return this.shape({ slant: r9(Math.tan((v * Math.PI) / 180)) || null }, `Slanted a grid ${deg(v)}`); return false;
  }
  shapes() { const g = this.g; return { turn: g.turn || 0, bend: sweepOf(g), fan: fanOf(g), slant: slantOf(g) }; }
  gapOf() { const g = this.g, q = this.line; if (!g || !q) return null; const L = g[q.way], i = L.findIndex((x) => x[0] === q.key); return i < 0 || L.length < 2 ? null : (i ? L[i][1] - L[i - 1][1] : L[1][1] - L[0][1]) * CELL_IN; }
  // so far from the line before it, and the lines after it come along; the first line, from the one after it
  gapTo(v) { const g = this.g, { way, key } = this.line, L = g[way], i = Math.max(1, L.findIndex((x) => x[0] === key)), by = v / CELL_IN - (L[i][1] - L[i - 1][1]); return this.lines(way, L.map(([k, x], j) => [k, r4(j >= i ? x + by : x)])); }
  add() { const g = this.g; let way = this.line?.way, i; if (way) i = Math.min(g[way].findIndex((q) => q[0] === this.line.key), g[way].length - 2); else { let best = -1; for (const w of ['u', 'v']) g[w].forEach((q, j) => { if (j && q[1] - g[w][j - 1][1] > best) { best = q[1] - g[w][j - 1][1]; way = w; i = j - 1; } }); } const L = g[way], k = nextKey(L), N = L.length < 2 ? [...L, [k, L[0][1] + this.most / CELL_IN]] : [...L.slice(0, i + 1), [k, r4((L[i][1] + L[i + 1][1]) / 2)], ...L.slice(i + 1)]; this.line = { way, key: k }; this.set(this.lines(way, N), 'Added a line to a grid'); }
  take() { const g = this.g, q = this.line; if (!g) return; if (!q) { this.S.commit({ t: 'delGrid', id: g.id }); this.drop(); return this.F.sync(); } const L = g[q.way].filter((x) => x[0] !== q.key); if (!L.length) return; this.line = null; this.set(this.lines(q.way, L), 'Took a line out of a grid'); }
  letGo() { const id = this.id; this.drop(); this.S.commit({ t: 'delGrid', id, keep: true }); this.F.sync(); }
  // every column, or every beam, of its grid like this one
  alike(id) { const s = this.S.state, el = s.columns?.[id] || s.beams?.[id], g = s.grids?.[el?.grid]; if (!g) return; const c = !!el.at, k = c ? 'col' : 'beam', L = Object.values(c ? s.columns : s.beams).filter((q) => q.grid === g.id); this.S.commit({ t: 'batch', ops: [{ t: 'setGrid', id: g.id, set: { [k]: el.sec } }, ...L.map((q) => ({ t: 'setMember', id: q.id, set: { sec: el.sec, out: el.out ?? null } }))], label: `Made all ${L.length} ${c ? 'columns' : 'beams'} of a grid alike` }); this.F.sync(); }
  // ---------- what can be taken hold of ----------
  get px() { return 1 / this.S.view.scale; }
  beyond(g, way, at, first, by) { const L = way === 'u' ? g.v : g.u, t = first ? L[0][1] : L.at(-1)[1], P = (d) => toPlan(g, way === 'u' ? [at, d] : [d, at]), p = P(t), q = P(t + (first ? 0.05 : -0.05)), l = dist(p, q) || 1; return [p[0] + ((p[0] - q[0]) / l) * by * this.px, p[1] + ((p[1] - q[1]) / l) * by * this.px]; }
  marks(g) { return [...g.u.map(([key, x], i) => ({ way: 'u', key, x, n: String(i + 1), p: this.beyond(g, 'u', x, true, 40), e: this.beyond(g, 'u', x, false, 0) })), ...g.v.map(([key, x], i) => ({ way: 'v', key, x, n: letter(i), p: this.beyond(g, 'v', x, true, 40), e: this.beyond(g, 'v', x, false, 0) }))]; }
  hands(g) {
    const [x0, x1] = [g.u[0][1], g.u.at(-1)[1]], [y0, y1] = [g.v[0][1], g.v.at(-1)[1]], out = [{ k: 'turn', p: this.beyond(g, 'v', (y0 + y1) / 2, false, 38) }]; if (x1 > x0) out.push({ k: 'bend', p: this.beyond(g, 'u', clamp(0, x0, x1), false, 30) });
    if (x1 > x0 && y1 - y0 > LEAST) for (const [x, first] of [[x0, true], [x1, false]]) { const a = this.beyond(g, 'u', x, false, 20), b = this.beyond(g, 'v', y1, first, 20), c = toPlan(g, [x, y1]); out.push({ k: 'fan', x, p: [a[0] + b[0] - c[0], a[1] + b[1] - c[1]] }); } return out;
  }
  crossings(g) { return g.v.flatMap(([b]) => g.u.map(([a]) => ({ id: colId(g, a, b), a, b, p: postAt(g, a, b).at }))); }
  hit(p) {
    const near = (q, r) => dist(q, p) <= r * this.px, G = Object.values(this.S.state.grids || {}), g = this.g; if (g) { const h = this.hands(g).find((q) => near(q.p, 11)); if (h) return { ...h, g }; }
    for (const q of g ? [g, ...G.filter((x) => x !== g)] : G) { const m = this.marks(q).find((x) => near(x.p, 13)); if (m) return { k: 'line', ...m, g: q }; } if (!this.on) return null;
    for (const q of G) { const c = this.crossings(q).find((x) => near(x.p, 9)); if (c) return { k: this.S.state.columns?.[c.id]?.grid ? 'post' : 'gap', ...c, g: q }; } if (g) for (const m of this.marks(g)) if (closest(lineOn(g, m.way, m.x), p).d <= 6 * this.px) return { k: 'line', ...m, g }; return null;
  }
  // the pointer kept to the drawing grid, or to the middle of a wall that is near
  spot(p) { const bare = { ...this.S.state, columns: {}, beams: {} }, h = holderAt(bare, p, 9 * this.px), g = p.map(half); if (!h) return g; const q = holderAt(bare, g, 9 * this.px + 0.5); return q?.id === h.id ? q.at : h.at; }
  // ---------- the plan ----------
  down(e, p) {
    if (this.S.ui.in3d || this.F.a || !(this.on || !this.F.kind || this.S.ui.tool !== 'frame')) return false; const h = this.hit(p); this.start = [e.clientX, e.clientY]; this.moved = false;
    if (h) { if (!this.F.open) { this.F.kind = 'grid'; this.S.openFrame(); } this.F.kind = 'grid'; if (h.g.id !== this.id) this.drop(); if (this.S.ids().length) this.S.select([]); this.id = h.g.id; this.just = false; this.typed = ''; this.line = h.k === 'line' ? { way: h.way, key: h.key } : null; this.drag = { ...h, g: this.g, from: p }; this.F.sync(); return true; }
    if (!this.on || this.S.ui.tool !== 'frame') return false; if (this.S.ids().length) this.S.select([]); this.drop(); this.a = this.b = this.spot(p); this.F.sync(); return true;
  }
  move(e, p) {
    if (this.a) { this.b = this.spot(p); this.F.sync(); return true; } if (!this.drag) { if (!this.on) return false; const h = this.hit(p), k = h && `${h.k}${h.id || h.n || ''}`; if (k !== this.over) { this.over = k; this.S.paintSoon(); } return true; } if (!this.moved && Math.hypot(e.clientX - this.start[0], e.clientY - this.start[1]) < 4) return true; this.moved = true; this.pull(p); this.F.sync(); return true;
  }
  pull(p) {
    const d = this.drag, g = d.g, k = d.k; if (k === 'gap') return;
    if (k === 'line') {
      const L = g[d.way], i = L.findIndex((q) => q[0] === d.key), ax = d.way === 'u' ? 0 : 1, flat_ = !g.bend && !g.fan && !g.slant, base = i ? L[i - 1][1] : L[1]?.[1] ?? 0, to = toGrid(g, p)[ax] - (toGrid(g, d.from)[ax] - d.x), snap = flat_ && !((g.turn || 0) % 90) ? this.spot(flat_ ? toPlan(g, ax ? [0, to] : [to, 0]) : p) : null; let x = snap ? toGrid(g, snap)[ax] : base + half(to - base);
      x = r4(clamp(x, i ? L[i - 1][1] + LEAST : -1e4, i < L.length - 1 ? L[i + 1][1] - LEAST : 1e4)); if (L.length === 1) return this.attempt({ at: this.spot([g.at[0] + p[0] - d.from[0], g.at[1] + p[1] - d.from[1]]) }, 'Moved a grid'); return this.attempt(this.lines(d.way, L.map((q, j) => (j === i ? [q[0], x] : q))), 'Pulled a line of a grid');
    }
    if (k === 'turn') { const c = middleOf(g), a = ((Math.atan2(p[1] - c[1], p[0] - c[0]) - Math.atan2(d.from[1] - c[1], d.from[0] - c[0])) * 180) / Math.PI, w = (((g.turn || 0) + a) % 360 + 360) % 360, n = Math.round(w / 15) * 15, t = (Math.abs(w - n) < 2.5 ? n : Math.round(w)) % 360; return this.shape({ turn: t || null }, `Turned a grid to ${deg(t)}`); }
    if (k === 'bend') { const y = (g.v[0][1] + g.v.at(-1)[1]) / 2, x0 = g.u[0][1], x1 = g.u.at(-1)[1], ends = (q) => { const a = toPlan(q, [x0, y]), b = toPlan(q, [x1, y]); return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; }, m = ends(g), b = bowed(g, y, sagOf(g, y) + square(g, p)[1] - square(g, d.from)[1]); return this.attempt(steady(g, { bend: r9(b) || null }, m, ends), b ? `Bent a grid ${deg(sweepOf({ ...g, bend: b }))}` : 'Straightened a grid'); }
    if (k === 'fan') { const y = g.v.at(-1)[1], q = toGrid({ ...g, fan: 0 }, p), q0 = toGrid({ ...g, fan: 0 }, d.from), was = d.x * (1 + (g.fan || 0) * y); let f = Math.abs(y) < 0.5 || Math.abs(d.x) < 0.5 ? 0 : ((was + q[0] - q0[0]) / d.x - 1) / y; if (Math.abs(fanOf({ ...g, fan: f })) < 1.5) f = 0; return this.shape({ fan: r9(f) || null }, f ? `Fanned a grid out ${deg(fanOf({ ...g, fan: f }))}` : 'Made its lines run side by side'); }
    if (k === 'post') { const at = this.spot(p), bare = postAt({ ...g, push: null }, d.a, d.b), q = square(g, at), w = square(g, bare.at), was = g.push?.[d.id]?.[2] || 0, v = Math.hypot(q[0] - w[0], q[1] - w[1]) < 8 * this.px ? [0, 0] : [q[0] - w[0], q[1] - w[1]], { [d.id]: _, ...rest } = g.push || {}, push = v[0] || v[1] || was ? { ...rest, [d.id]: [...v.map(r4), was] } : rest; return this.attempt({ push: Object.keys(push).length ? push : null }, v[0] || v[1] ? 'Pulled a column out of line' : 'Put a column back in line'); }
  }
  up(e, p) {
    if (this.a) { const a = this.a, b = this.spot(p); this.a = this.b = null; if (Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])) >= LEAST) this.make(a, b); this.F.sync(); return true; } const d = this.drag; if (!d) return false; this.drag = null; if (this.moved) { this.keep(); return true; }
    if (d.k === 'gap') { const { [d.id]: _, ...off } = this.g.off || {}; if (_) this.set({ off: Object.keys(off).length ? off : null }, 'Put a column back'); } else if (d.k === 'post') this.S.select([d.id]); this.F.sync(); return true;
  }
  make(a, b) { const n = this.F.next, g = overBox(a, b, this.most, { col: n.column, beam: n.beam, run: this.run }), no = gridSay(g); if (no) return this.say(no[0].toUpperCase() + no.slice(1)); const id = this.S.rid2('gr'); if (this.S.commit({ t: 'addGrid', id, grid: g })) { this.id = id; this.just = true; } }
  cancel() { if (this.a || this.drag) { this.a = this.b = this.drag = this.op = null; this.S.drop3(); this.F.sync(); return true; } return false; }
  key(e) {
    const k = e.key; if (!this.F.open || e.metaKey || e.ctrlKey || e.altKey || this.S.ids().length || this.F.kind !== 'grid') return false; if (k === 'Escape') { if (this.typed) this.typed = ''; else if (this.cancel()) return true; else if (this.line) this.line = null; else if (this.id) this.drop(); else return false; this.F.sync(); return true; } if (!this.g || this.S.ui.in3d) return false;
    if (/^[\d.'"]$/.test(k) || (k === ' ' && this.typed)) { this.typed += k; this.F.sync(); return true; } if (k === 'Backspace' && this.typed) { this.typed = this.typed.slice(0, -1); this.F.sync(); return true; } if (k === 'Delete' || k === 'Backspace') { this.take(); return true; }
    if (k === 'Enter' && this.typed) { const t = this.typed, v = /^\d+(\.\d+)?$/.test(t) ? +t * 12 : parseLength(t)?.inches; this.typed = ''; if (!(v >= 12 && v <= 2400)) { this.say('Lines can be 1 to 200 ft apart'); this.F.sync(); return true; } if (this.line && this.g[this.line.way].length > 1) this.set(this.gapTo(v), `Lines ${fmtIn(v)} apart`); else this.apart(v); return true; } return false;
  }
  apart(v) { const g = this.g, L = (w) => (g[w].length < 2 ? g[w] : bays(g[w], Math.max(1, Math.floor(((g[w].at(-1)[1] - g[w][0][1]) * CELL_IN) / v + 1e-6)), v / CELL_IN)); this.most = v; const c = centred({ ...g, u: L('u'), v: L('v') }); this.set({ at: c.at, u: c.u, v: c.v }, `Lines ${fmtIn(v)} apart`); }
  prompt() {
    if (this.typed) return [`${this.typed}  ↵  ${this.line ? 'from the line before' : 'apart, both ways'}`]; const g = this.now; if (this.a) return ['Let go at the opposite corner']; if (!g) return ['Drag across the plan, corner to corner. Columns stand where the lines cross'];
    if (this.drag && this.moved) return [{ line: 'The columns on it follow', turn: `Turned ${deg(g.turn || 0)}`, bend: `Bent ${deg(sweepOf(g))}. Beams run straight from column to column`, fan: `Fanned out ${deg(fanOf(g))}`, post: 'Its beams follow. Near its crossing it goes back in line' }[this.drag.k] || ''];
    return [this.just ? 'Type how far apart in feet, then Enter. Or pull a line by its number' : this.line ? 'Type how far from the line before, then Enter. Delete takes the line out' : 'Pull a number, the diamond to bend, a corner to fan out, the ring to turn, or a column'];
  }
  // ---------- how it is drawn on the plan ----------
  paint(g, X, Y) {
    const G = Object.values(this.S.now.grids || {}), P = (L, shut) => { g.beginPath(); L.forEach((p, i) => (i ? g.lineTo(X(p[0]), Y(p[1])) : g.moveTo(X(p[0]), Y(p[1])))); if (shut) g.closePath(); }; g.save(); g.textAlign = 'center';
    if (this.a && this.b) { const q = overBox(this.a, this.b, this.most), w = widthOf(this.F.next.column.sec || this.F.next.column) / CELL_IN / 2; g.strokeStyle = INK; g.lineWidth = 1; g.setLineDash([7, 4]); for (const way of ['u', 'v']) for (const [, x] of q[way]) { P(lineOn(q, way, x)); g.stroke(); } g.setLineDash([]); g.fillStyle = INK; if (q.u.length * q.v.length <= 400) for (const [, y] of q.v) for (const [, x] of q.u) { const p = toPlan(q, [x, y]); g.fillRect(X(p[0] - w), Y(p[1] - w), X(w) - X(-w), X(w) - X(-w)); } this.gaps(g, q, X, Y); }
    for (const q of G) {
      const on = q.id === this.id && this.F.open; g.strokeStyle = on ? 'rgba(17,18,17,0.6)' : SOFT; g.lineWidth = 1;
      for (const m of this.marks(q)) { const lit = on && this.line?.way === m.way && this.line.key === m.key, edge = this.beyond(q, m.way, m.x, true, 29); g.lineWidth = lit ? 2 : 1; g.setLineDash([12, 3, 2, 3]); P([edge, ...lineOn(q, m.way, m.x)]); g.stroke(); g.setLineDash([]); g.beginPath(); g.arc(X(m.p[0]), Y(m.p[1]), 11, 0, 7); g.fillStyle = lit ? INK : '#fff'; g.fill(); g.stroke(); g.fillStyle = lit ? '#fff' : on ? INK : 'rgba(17,18,17,0.6)'; g.font = `500 11.5px ${FACE}`; g.fillText(m.n, X(m.p[0]), Y(m.p[1]) + 4); }
      if (!on) continue; g.lineWidth = 1.2; for (const c of this.crossings(q)) if (q.off?.[c.id]) { g.setLineDash([3, 3]); g.strokeStyle = INK; g.beginPath(); g.arc(X(c.p[0]), Y(c.p[1]), 7, 0, 7); g.fillStyle = '#fff'; g.fill(); g.stroke(); g.setLineDash([]); }
      if (this.S.ids().length) continue; this.gaps(g, q, X, Y); g.strokeStyle = INK; g.fillStyle = '#fff'; g.lineWidth = 1.5;
      for (const h of this.hands(q)) { const x = X(h.p[0]), y = Y(h.p[1]); g.beginPath(); if (h.k === 'bend') { g.moveTo(x, y - 8); g.lineTo(x + 8, y); g.lineTo(x, y + 8); g.lineTo(x - 8, y); g.closePath(); } else if (h.k === 'fan') g.rect(x - 5.5, y - 5.5, 11, 11); else { g.arc(x, y, 7.5, 0, 7); } g.fill(); g.stroke(); if (h.k === 'turn') { g.beginPath(); g.arc(x, y, 3, 0.6, 5.4); g.stroke(); } }
    } g.restore();
  }
  gaps(g, q, X, Y) { g.font = `500 12px ${FACE}`; for (const way of ['u', 'v']) { const M = q[way].map(([, x]) => ({ p: this.beyond(q, way, x, true, 40), c: toPlan(q, way === 'u' ? [x, q.v[0][1]] : [q.u[0][1], x]) })); for (let i = 1; i < M.length; i++) { const a = M[i - 1], b = M[i], t = feetIn(Math.round(dist(a.c, b.c) * CELL_IN * 4) / 4), w = g.measureText(t).width + 8, x = (X(a.p[0]) + X(b.p[0])) / 2, y = (Y(a.p[1]) + Y(b.p[1])) / 2, far = Math.hypot(X(a.p[0]) - X(b.p[0]), Y(a.p[1]) - Y(b.p[1])); if (far < (Math.abs(X(a.p[0]) - X(b.p[0])) > far * 0.6 ? w + 24 : 42)) continue; g.fillStyle = 'rgba(255,255,255,0.88)'; g.fillRect(x - w / 2, y - 8, w, 16); g.fillStyle = INK; g.fillText(t, x, y + 4); } } }
}
const r9 = (v) => Math.round(v * 1e9) / 1e9;
