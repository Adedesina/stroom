// facade.js: the opening and the row. Shapes are small elevations, not words; arrangements are whole small façades. What is pointed at
// shows on the real wall at once, what is picked stays staged until it is kept, and the wall underneath is never changed before that.
import { h, roving } from './dom.js';
import { icon } from '../icons/icons.js';
import { field } from './inspector.js';
import * as M from '../elevation/model.js';
import { miniature, glyph } from '../elevation/draw.js';
import { fmtIn } from '../../src/units.js';
const b = (n, tip, f, o = {}) => h('button', { class: `b ${o.cls || ''}`, html: icon(n, { size: 22 }), 'data-tip': tip, 'data-key': o.key, 'aria-label': tip, 'aria-pressed': o.on == null ? null : `${!!o.on}`, onclick: f });

// ---- one opening ----
export class OpeningBar {
  constructor(shell, { fields = false } = {}) { this.shell = shell; this.more = fields; this.el = h('div', { class: 'open-bar' }); this.render(); }
  render() {
    const ed = this.shell.ed, o = ed.shown().list[ed.pick], key = JSON.stringify([o, ed.pick, ed.one, ed.matching, this.more]); if (key === this.key) return !!o; this.key = key; const foc = document.activeElement?.closest?.('.open-bar') === this.el ? document.activeElement.getAttribute('aria-label') : null; if (!o) { this.el.replaceChildren(h('p', { class: 'quiet hint' }, 'Select an opening')); return false; }
    const k = M.kindOf(o), R = M.rise(o), arc = M.radiusOf && o.shape?.k === 'arch' ? (M.widthIn(o) ** 2 / 4 + R * R) / (2 * R) : null;
    const shapes = h('div', { class: 'shapes', role: 'radiogroup', 'aria-label': 'Shape of the opening' }, ...M.KINDS.map((q) => { const t = { ...o, ...M.reshape(o, q.k), s: 0 }; return h('button', { class: 'b big', role: 'radio', 'aria-checked': `${q.k === k}`, 'data-tip': q.t, 'aria-label': q.t, html: glyph(t, { w: 36, h: 36, fill: 'none' }), onpointerenter: () => this.peek(q.k), onpointerleave: () => this.peek(null), onclick: () => { ed.trial = null; if (q.k !== k) ed.edit(M.reshape(o, q.k)); } }); }));
    const side = h('div', { class: 'side', role: 'group', 'aria-label': 'Opening' }, b('empty', 'Open, no glass', () => ed.edit({ fill: 'none' }), { on: o.fill !== 'glass' }), b('glazed', 'Glazed', () => ed.edit({ fill: 'glass' }), { on: o.fill === 'glass' }), h('i', { class: 'rule' }), b('all', 'Change the whole row', () => { ed.one = false; ed.paint(); ed.emit('row'); }, { on: !ed.one }), b('one', 'Change only this opening', () => { ed.one = true; ed.paint(); ed.emit('row'); }, { on: ed.one }), b('match', 'Copy another opening', () => { ed.matching = !ed.matching; ed.paint(); ed.emit('row'); }, { on: ed.matching, key: 'M' }), h('i', { class: 'rule' }), b('tune', 'Exact sizes', () => { this.more = !this.more; this.render(); this.shell.laid?.(); }, { on: this.more }));
    const H = M.WALL.H, circle = k === 'circle', zs = M.spring(o), fs = this.more ? h('div', { class: 'fs' }, field('Width', M.widthIn(o), (v) => (v < M.MIN_W || v > M.WALL.L * 6 ? false : ed.edit({ width: v / 6 }))), field(R > 0.01 && !circle ? 'Crown' : 'Head', o.head, (v) => (v > H || v - R < o.sill ? false : ed.edit(circle ? { head: v, sill: v - M.widthIn(o) } : { head: v }))), R > 0.01 && !circle ? field('Spring line', zs, (v) => (v < o.sill || v + R > H ? false : ed.edit({ head: v + R }))) : null, R > 0.01 && !circle ? field('Rise', R, (v) => (v < 0 || zs + v > H ? false : ed.edit({ shape: v < 0.01 ? null : { ...o.shape, rise: v }, head: zs + v }))) : null, field('Sill', o.sill, (v) => (v < 0 || v > (circle ? H - M.widthIn(o) : zs - 6) ? false : ed.edit(circle ? { sill: v, head: v + M.widthIn(o) } : { sill: v }))), arc ? field('Radius', arc, null) : null, field('From the left', o.s * 6, ed.one ? (v) => (v < 0 || v / 6 + o.width > M.WALL.L ? false : ed.edit({ s: v / 6 })) : null)) : null;
    this.el.replaceChildren(h('h3', { class: 'vh' }, M.titleOf(o)), shapes, side, ...(fs ? [fs] : [])); roving(shapes, '[role=radio]', { onto: (e) => e.click() }); if (foc) this.el.querySelector(`[aria-label="${CSS.escape(foc)}"]`)?.focus(); return true;
  }
  // pointing at a shape shows it on the wall; leaving puts everything back
  peek(kind) { const ed = this.shell.ed, from = ed.staged || ed.row, o = M.solve(from).list[ed.pick]; if (!o) return; if (kind && kind !== M.kindOf(o)) ed.tryRow(M.change(from, ed.pick, M.reshape(o, kind), ed.one)); else if (ed.trial) ed.tryRow(null); }
}

// ---- the row ----
export class RowTray {
  constructor(shell) {
    this.shell = shell; this.list = h('div', { class: 'ways', role: 'radiogroup', 'aria-label': 'How many openings' }); this.state = h('p', { class: 'state', role: 'status' }); this.ends = h('div', { class: 'ends', role: 'radiogroup', 'aria-label': 'At the ends' }); this.nums = h('div', { class: 'fs' });
    this.slide = h('input', { type: 'range', class: 'rg', step: 0.5, 'aria-label': 'Distance between openings', 'data-tip': 'Distance between openings', oninput: () => { const r = { ...this.base(), gap: +this.slide.value / 6 }; if (!M.solve(r).clash) { shell.ed.trial = r; shell.ed.tween = null; shell.ed.paint(); this.tell(); } }, onchange: () => { const t = shell.ed.trial; if (t) shell.ed.stage_(t); } });
    this.ok = h('button', { class: 'b ok', html: icon('ok', { size: 22 }), 'data-tip': 'Keep this', 'data-key': '↵', 'aria-label': 'Keep this arrangement', onclick: () => shell.ed.keepRow() }); this.no = h('button', { class: 'b', html: icon('close', { size: 22 }), 'data-tip': 'Back to what it was', 'data-key': 'Esc', 'aria-label': 'Cancel: back to what it was', onclick: () => shell.ed.cancelRow() });
    this.el = h('div', { class: 'row-tray' }, this.list, h('div', { class: 'row-foot' }, this.state, this.ends, this.nums, this.slide, h('div', { class: 'acts' }, this.no, this.ok))); this.list.addEventListener('wheel', (e) => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) { this.list.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });
    this.list.addEventListener('pointerleave', () => this.peek(null)); this.list.addEventListener('keydown', (e) => { if (e.key === 'Enter' && shell.ed.staged) { e.preventDefault(); e.stopPropagation(); shell.ed.keepRow(); } }); this.build();
  }
  base() { return this.shell.ed.staged || this.shell.ed.row; }
  // the small façades are drawn again only when the opening itself changed
  build() {
    const ed = this.shell.ed, r = this.base(), key = JSON.stringify([r.width, r.ends, r.sill, r.head, r.shape, r.a, r.b]); if (key !== this.key) { this.key = key; this.L = M.choices(r); const n = this.L.length; this.list.replaceChildren(...this.L.map((q) => { const bad = q.hits.size, label = `${q.n} ${q.n > 1 ? 'openings' : 'opening'}, ${fmtIn(q.gap * 6)} apart${bad ? `, ${M.tell(q.hits)}` : ', all clear'}`; return h('button', { class: `way${bad ? ' bad' : ''}`, role: 'radio', 'data-n': q.n, 'aria-label': label, html: miniature(q, n > 9 ? 128 : 148), onpointerenter: () => this.peek(q.n), onfocus: () => {}, onclick: () => this.pick(q.n) }, h('span', {}, `${q.n}`)); })); roving(this.list, '.way', { onto: (e) => e.click() }); }
    this.ends.replaceChildren(...[['half', 'Half a gap at the ends'], ['full', 'A whole gap at the ends'], ['none', 'Openings to the very ends']].map(([k, t]) => h('button', { class: 'b sm', role: 'radio', 'aria-checked': `${r.ends === k && r.gap == null}`, 'data-tip': t, 'aria-label': t, html: icon(`ends-${k}`, { size: 22 }), onclick: () => ed.stage_({ ...structuredClone(r), ends: k, gap: null }) }))); this.tell(); this.reachIt();
  }
  peek(n) { const ed = this.shell.ed; if (n == null) { if (ed.trial && !ed.drag) ed.tryRow(null); return; } ed.tryRow({ ...structuredClone(this.base()), n, gap: null, own: {} }); }
  pick(n) { const ed = this.shell.ed; if (ed.staged?.n === n && ed.staged.gap == null) return ed.keepRow(); if (ed.row.n === n && ed.row.gap == null && !ed.staged) return ed.tryRow(null); ed.stage_({ ...structuredClone(this.base()), n, gap: null, own: {} }); }
  // committed, pointed at, picked, conflicting: each has a mark of its own besides its tone
  tell() {
    const ed = this.shell.ed, now = ed.now(), q = M.solve(now), hits = M.conflicts(q.list), st = ed.trial ? 'trial' : ed.staged ? 'staged' : 'kept'; for (const w of this.list.children) { const n = +w.dataset.n; w.classList.toggle('kept', ed.row.n === n && ed.row.gap == null); w.classList.toggle('seen', !!ed.trial && ed.trial.n === n); w.setAttribute('aria-checked', `${(ed.staged || ed.row).n === n && (ed.staged || ed.row).gap == null}`); }
    this.state.dataset.st = st; this.state.replaceChildren(h('b', {}, `${now.n} ${now.n > 1 ? 'openings' : 'opening'}${q.gap != null && now.n > 1 ? `, ${fmtIn(q.gap * 6)} apart` : ''}`), h('span', { class: hits.size ? 'warn' : 'quiet' }, hits.size ? M.tell(hits) : 'Nothing in the way')); this.ok.hidden = this.no.hidden = st === 'kept'; const run = (M.WALL.L - now.a - now.b - now.n * now.width) / Math.max(1, now.n - 1); this.slide.max = Math.floor(run * 6 * 2) / 2; this.slide.min = 0; if (document.activeElement !== this.slide || !ed.trial) this.slide.value = (q.gap || 0) * 6; this.slide.disabled = now.n < 2;
    if (!this.nums.contains(document.activeElement)) this.nums.replaceChildren(field('Number', now.n, (v) => { const n = Math.round(v); if (n < 1 || M.solve({ ...this.base(), n, gap: null, own: {} }).clash) return false; ed.stage_({ ...structuredClone(this.base()), n, gap: null, own: {} }); }, { unit: 'n' }), field('Apart', (q.gap || 0) * 6, now.n > 1 ? (v) => { const r = { ...structuredClone(this.base()), gap: v / 6 }; if (v < 0 || M.solve(r).clash) return false; ed.stage_(r); } : null));
  }
  // the picked one is brought into sight, without moving the page under a pointer that is on it
  reachIt() { const w = this.list.querySelector('[aria-checked=true]'); if (w && !this.list.matches(':hover') && (w.offsetLeft < this.list.scrollLeft + 20 || w.offsetLeft + w.offsetWidth > this.list.scrollLeft + this.list.clientWidth)) this.center(); }
  center() { const w = this.list.querySelector('[aria-checked=true]'); if (w) this.list.scrollLeft = w.offsetLeft - this.list.clientWidth / 2 + w.offsetWidth / 2; }
}
