// patternbox.js: the design that is cut through a panel in a wall, a door or a gate (pattern.js), on one row of the Opening tray: the shape, or one drawn by hand,
// how big it is, how far apart and how wide the solid border is. It changes what is picked, however many, or the next one.
import { h } from './dom.js';
import { tick } from './sound.js';
import { svg, inches } from './trays.js';
import { fmtIn } from '../units.js';
import { outline, facets } from '../profile.js';
import { SHAPES, CUT, asCut, panelCut, doorCut, holesOf, shapeOf, drawnShape, tallyOf, nextCut } from '../pattern.js';
import { cutLeaf, isGate } from '../doors.js';
import { leafIn } from '../joinery.js';

const pathOf = (R, u, m, z) => R.map((r) => `M${r.map(([x, y]) => `${(m + x * u).toFixed(1)} ${(z - y * u).toFixed(1)}`).join('L')}Z`).join('');
const art = (P) => `<path d="${pathOf(shapeOf(P).rings, 25, 15, 14)}" fill="currentColor" stroke="none"/>`, PEN = '<path d="M8 21C4 13 10 5 15 9C20 3 27 11 21 17C19 22 12 25 8 21Z" stroke-dasharray="2.500 2"/>';
const FIELDS = [['size', 'Size', '', 1, 48, 'How far across one shape is'], ['gap', 'Gap', '', CUT.least, 48, 'The least that is left between two. It grows a little so that they come out even'], ['up', 'Between rows', '', CUT.least, 48, 'The least that is left between two rows. The same as the gap until it is typed'], ['edge', 'Border', '', 0.5, 48, 'What stays solid all round'], ['thick', 'Sheet', 'thick', 0.06, 12, 'How thick the panel is. A door has its own thickness']];

export class PatternBox {
  constructor(tray) {
    this.T = tray; this.S = tray.S; const T = tray, S = this.S;
    this.k = T.tiles('The shape that is cut out', [...Object.keys(SHAPES).map((k) => T.tile(k, SHAPES[k], svg(art({ k }), 30, 28), () => this.put({ k, own: null, turn: null }, SHAPES[k]))), T.tile('own', 'Draw', svg(PEN, 30, 28), () => this.draw(), { tip: 'Draw a shape of your own' })], 'mk mk-many');
    this.f = FIELDS.map(([k, t, say, lo, hi, tip]) => { const i = h('input', { class: 'sz', 'data-cut': k, 'aria-label': tip, 'data-tip': tip, spellcheck: 'false', onkeydown: (e) => { e.stopPropagation(); if (e.key === 'Enter') i.blur(); }, onchange: () => { let v = inches(i.value); if (!Number.isFinite(v)) v = inches(`${i.value}"`); if (!(v >= lo && v <= hi)) { S.toast(`Between ${fmtIn(lo)} and ${fmtIn(hi)}`); return this.sync(); } this.put({ [k]: v }, `${t} ${fmtIn(v)}`); } }); return { k, i, el: h('label', {}, t, i, say) }; });
    const on = (k, t, tip) => h('button', { class: 'tx', 'aria-pressed': 'false', 'data-cut': k, 'data-tip': tip, onclick: () => { tick(); this.put({ [k]: this.b[k].getAttribute('aria-pressed') === 'true' ? null : true }, t); } }, t); this.b = {}; this.b.shift = on('shift', 'Every other row shifted', 'The shapes of a row stand between those of the row under it'); this.b.band = on('band', 'Slots between the rows', 'A line of small slots between the rows');
    this.paint = h('input', { type: 'color', id: 'sCutColor', 'aria-label': 'Color', 'data-tip': 'Its color', onchange: () => this.color(this.paint.value) }); this.say = h('small', { id: 'sCutSay', 'aria-live': 'polite' });
    // the sheet it is drawn on: one line, closed when the pen is let go, and repeated round the middle as often as is asked for
    const c = (this.cv = h('canvas', { id: 'sCutDraw', 'aria-label': 'Draw the outline of one hole', 'data-tip': 'Draw the outline of one hole. Let go to close it. The cross is the middle', style: 'width:112px;height:112px;touch-action:none;cursor:crosshair;border:1px solid color-mix(in srgb, var(--ink) 25%, transparent);border-radius:6px' })); c.width = c.height = 224; let line = null;
    const at = (e) => { const r = c.getBoundingClientRect(); return [(e.clientX - r.left) / r.width - 0.5, 0.5 - (e.clientY - r.top) / r.height].map((v) => Math.max(-0.5, Math.min(0.5, v))); };
    c.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); c.setPointerCapture(e.pointerId); line = [at(e)]; this.sketch(line); }); c.addEventListener('pointermove', (e) => { if (line) { line.push(at(e)); this.sketch(line); } }); const end = (e) => { if (!line) return; const L = line; line = null; const own = e.type === 'pointercancel' ? null : drawnShape(L); if (!own) { if (e.type !== 'pointercancel') S.toast('Draw round the hole, a little bigger'); return this.sketch(); } this.drawing = false; this.put({ k: 'own', own, turn: this.turns }, 'A shape of your own'); }; c.addEventListener('pointerup', end); c.addEventListener('pointercancel', end);
    this.turns = 1; this.turn = h('select', { class: 'mk-s', id: 'sCutTurn', 'aria-label': 'How many times it is repeated round the middle', onchange: () => { this.turns = +this.turn.value; if (this.now?.k === 'own') this.put({ turn: this.turns }, `${this.turns} round the middle`); else this.sketch(); } }, ...[1, 2, 3, 4, 5, 6, 8, 10, 12].map((n) => h('option', { value: n }, n === 1 ? 'Once' : `${n} round the middle`)));
    this.pad = h('span', { class: 'mk-g', id: 'sCutPad' }, c, this.turn); this.el = h('div', { class: 'made', id: 'sCut', role: 'group', 'aria-label': 'The design cut through it' }, this.k, this.pad, h('div', { class: 'mk-l' }, ...this.f.map((q) => h('span', { class: 'mk-g' }, q.el)), this.b.shift, this.b.band, h('label', { class: 'mk-g' }, 'Color ', this.paint), this.say));
  }
  // what it changes: { door, L } or null
  get what() {
    const S = this.S, s = S.now, ids = S.ids(), D = ids.map((id) => s.doors[id]).filter(doorCut), W = ids.map((id) => s.wins[id]).filter(panelCut), E = this.T.E; if (D.length) return { door: true, L: D }; if (W.length) return { door: false, L: W };
    if (ids.some((id) => s.doors[id] || s.wins[id])) return null; if (E) return E.fill === 'pattern' ? { door: false, L: [] } : null; return !ids.length && S.ui.setIn === 'door' && S.ui.madeNext?.door?.cut ? { door: true, L: [] } : null;
  }
  get now() { const q = this.what; return q && asCut(q.L[0] ? q.L[0].make.cut : q.door ? this.S.ui.madeNext.door.cut : nextCut(this.S.ui)); }
  put(set, say) {
    const q = this.what, S = this.S; if (!q) return; tick(); if (set.k && set.k !== 'own') this.drawing = false; const mix = (was) => { const m = { ...was, ...set }; for (const k of Object.keys(m)) if (m[k] == null) delete m[k]; return m; }; S.ui.cutNext = mix(q.L[0]?.make.cut || (q.door ? S.ui.madeNext.door.cut : nextCut(S.ui)));
    if (!q.L.length) { if (q.door) S.ui.madeNext.door.cut = { ...S.ui.cutNext }; return this.T.sync(); } this.write(q, (o) => ({ ...o.make, cut: mix(o.make.cut) }), say);
  }
  color(c) { const q = this.what; if (!q) return; if (!q.L.length) { this.S.ui.cutColor = c; return; } if (q.door) return this.write(q, null, 'Colored a door', (o) => ({ look: { ...(o.look || {}), color: c } })); this.write(q, (o) => ({ ...o.make, color: c }), 'Colored a panel'); }
  write(q, make, say, more) {
    const S = this.S, free = q.L.filter((o) => !o.lock), rows = new Set(), ops = []; for (const o of free) { const set = make ? { make: make(o) } : more(o); if (o.row && !this.T.E?.only) { if (!rows.has(o.row)) { rows.add(o.row); ops.push({ t: 'setRow', id: o.row, set }); } } else ops.push({ t: q.door ? 'setDoor' : 'setWin', id: o.id, set }); }
    if (!ops.length) return S.toast('It is locked'); S.commit(ops.length > 1 ? { t: 'batch', ops, label: say } : { ...ops[0], label: say }); this.T.sync();
  }
  draw() { this.drawing = true; this.sync(); }
  sketch(line) {
    const c = this.cv, g = c.getContext('2d'), k = c.width, X = ([x, y]) => [(x + 0.5) * k, (0.5 - y) * k], P = this.now; g.clearRect(0, 0, k, k); g.strokeStyle = g.fillStyle = getComputedStyle(c).color; g.lineWidth = 1; g.globalAlpha = 0.35; g.beginPath(); g.moveTo(k / 2 - 8, k / 2); g.lineTo(k / 2 + 8, k / 2); g.moveTo(k / 2, k / 2 - 8); g.lineTo(k / 2, k / 2 + 8); g.stroke();
    const own = line || (P?.k === 'own' ? P.own : null), n = this.turns; if (!own) return; for (let i = 0; i < n; i++) { const a = (2 * Math.PI * i) / n, C = Math.cos(a), S = Math.sin(a); g.beginPath(); own.forEach(([x, y], j) => g[j ? 'lineTo' : 'moveTo'](...X([x * C - y * S, x * S + y * C]))); if (!line) g.closePath(); g.globalAlpha = i ? 0.3 : line ? 1 : 0.8; if (line) { g.lineWidth = 2.5; g.stroke(); } else g.fill(); } g.globalAlpha = 1;
  }
  // what it comes to, from the very holes that are drawn
  tally(q) {
    const o = q.L[0], S = this.S; if (!o) return q.door ? 'The next door is cut like this' : 'Draw on the wall: the panel fills what you draw'; if (!q.door) return tallyOf(holesOf(panelFace(o), o.make.cut));
    const s = S.now, w = s.walls[o.wall], P = cutLeaf(leafIn(o), isGate(o, w, s.clearH)); return P ? `${P.n > 1 ? 'Each leaf: ' : ''}${tallyOf(holesOf(P.ring, o.make.cut))}` : '';
  }
  sync() {
    const q = this.what; this.el.hidden = !q; if (!q) { this.drawing = false; return; } const P = this.now; if (P.k === 'own') this.turns = P.turn || 1; this.k.pick(this.drawing ? 'own' : P.k); this.pad.hidden = !(this.drawing || P.k === 'own'); this.turn.value = `${this.turns}`; if (!this.pad.hidden) this.sketch();
    for (const z of this.f) { z.el.parentNode.hidden = z.k === 'thick' && q.door; if (document.activeElement !== z.i) z.i.value = fmtIn(z.k === 'up' ? P.up ?? P.gap : P[z.k]).replace(/^0′-(?=\d)/, '').replace(/^0(?=[^\d.″"′'])/, ''); } for (const [k, b] of Object.entries(this.b)) b.setAttribute('aria-pressed', `${!!P[k]}`);
    const o = q.L[0], c = (q.door ? o?.look?.color : o ? o.make.color : this.S.ui.cutColor) || (q.door ? '#e8e6e1' : '#33353a'); this.paint.parentNode.hidden = q.door && !o; if (/^#[0-9a-f]{6}$/i.test(c)) this.paint.value = c; this.say.textContent = this.tally(q);
  }
}
const panelFace = (o) => facets(outline(o), 0.05);      // the very outline partsOf fills (joinery.js)
