// shell.js: what the three concepts have in common: one editor, one glass, the same tools, keys and rules. A concept only decides which
// panels there are and where they stand. That keeps the comparison about the interface.
import { Editor } from '../scene/editor.js';
import { Glass } from '../glass/glass.js';
import { current } from '../glass/params.js';
import { h, tips, say, read, write } from '../ui/dom.js';
import { touches } from '../ui/place.js';
import { ICONS, LIVE, icon, nameOf } from '../icons/icons.js';
import * as M from '../elevation/model.js';
export const LENSES = ['daylight', 'sun', 'walk'];
export class Shell {
  constructor(host, { impl = read('impl', 'shader'), dark = read('dark', false), params = current } = {}) { this.impl = impl; this.params = params; this.dark = dark; this.ac = new AbortController(); this.stage = h('div', { class: `stage shell${dark ? ' dark' : ''}` }); host.append(this.stage); }
  async start() {
    this.stage.classList.add(this.name);
    const ed = (this.ed = this.makeEditor()), sig = { signal: this.ac.signal }; this.glass = this.makeGlass(ed); this.tip = this.makeTips(); ed.room = (m) => this.inset(m); ed.ov.cover = () => [...this.glass.panels.values()].filter((p) => !p.el.hidden && p.el !== this.ctx).map((p) => this.rect(p.el)); ed.inset = this.inset('plan'); ed.on('blank', () => { this.job.textContent = 'Untitled'; this.where.textContent = ed.level; }); ed.sun = read('sun', { season: 0, minutes: 960 });
    // glass follows the drawing in the same frame, so it never trails behind it
    ed.on('frame', () => { this.glass.fresh = true; this.glassNow(); clearTimeout(this.glass.rest); this.glass.rest = setTimeout(() => !this.glass.dead && this.glass.adapt(), 110); });
    await ed.open(); if (ed.dead) return this; this.build(); for (const [k, f] of Object.entries({ select: () => this.onselect(), arm: () => this.onselect(), unarm: () => this.onselect(), tool: () => { this.sync(); this.onselect(); }, change: () => { this.sync(); this.onselect(); }, solved: () => this.onselect(), mode: () => { this.sync(); this.onmode(); this.onselect(); }, row: (w) => { if (w !== 'live') this.onrow(); else this.onlive(); }, pick: () => { this.onrow(); this.onselect(); }, view: () => this.follow(), context: (p) => this.oncontext?.(p) })) ed.on(k, f);
    this.glass.onadapt = () => this.lib?.reink(); document.addEventListener('keydown', (e) => { if (e.key === 'Tab') this.stage.classList.add('tabbed'); this.key(e); }, sig); document.addEventListener('pointerdown', () => this.stage.classList.remove('tabbed'), sig); this.retreat(sig); this.sync(); this.onmode(); this.onselect(); ed.fit(); return this;
  }
  // ---- for a concept to fill in ---- the first four let lab/studio/ put its own editor and glass under the same shell
  makeEditor() { return new Editor(this.stage, { dark: this.dark }); } makeGlass(ed) { return new Glass(this.stage, () => ed.cv, { impl: this.impl, params: this.params }); } makeTips() { return tips(this.stage, this.ac.signal); } glassNow() { this.glass.touch(); }
  inset() { return { l: 40, r: 40, t: 70, b: 90 }; } build() {} onselect() {} onmode() {} onrow() {} onlive() {} follow() {} laid() {}
  // ---- parts ----
  panel(cls, role, kids = [], o = {}) { const el = h('div', { class: `panel ${cls}` }, ...[kids].flat()); if (o.label) { el.setAttribute('role', o.as || 'group'); el.setAttribute('aria-label', o.label); } this.stage.append(el); this.glass.add(el, { role, ...(o.radius != null ? { radius: o.radius } : {}) }); return el; }
  drop(el) { if (!el) return; this.glass.remove(el); el.remove(); }
  button(name, tip, f, { key = '', on = null, size = 24, cls = '' } = {}) { const b = h('button', { class: `b ${cls}`, html: icon(name, { size }), 'data-tip': tip, 'data-key': key, 'aria-label': tip, onclick: f }); if (on) { (this.lamps ||= []).push([b, on]); b.setAttribute('aria-pressed', 'false'); } return b; }
  tool(t, key = '') { return this.button(t, nameOf(t), () => this.run(t), { key, on: () => this.active(t) }); }
  undos() { const u = this.button('undo', 'Undo', () => this.ed.undo(), { key: '⌘Z' }), r = this.button('redo', 'Redo', () => this.ed.redo(), { key: '⇧⌘Z' }); return [u, r]; }
  sync() { for (const [b, on] of this.lamps || []) b.setAttribute('aria-pressed', `${!!on()}`); this.tools?.sync(); for (const t of this.more || []) t.sync(); }
  rect(el) { const s = this.stage.getBoundingClientRect(), r = el.getBoundingClientRect(); return { x: r.left - s.left, y: r.top - s.top, w: r.width, h: r.height }; }
  // ---- tools ----
  active(t) { const e = this.ed; if (['select', 'wall', 'arc'].includes(t)) return e.mode === 'plan' && e.tool === t; if (t === 'plan' || t === 'axon') return e.mode === t; if (t === 'elevation') return e.mode === 'elev'; if (LENSES.includes(t)) return !!e.lens[t] && e.mode === 'plan'; if (LIVE[t] === 'kind') return !!this.libOpen; return false; }
  run(t) {
    const e = this.ed; switch (LIVE[t]) {
      case 'tool': if (e.mode !== 'plan') e.go('plan'); e.setTool(t); if (t !== 'select') say(t === 'wall' ? 'Click two points. Hold Alt to leave the 6 in grid' : 'Click both ends, then pull the curve'); break;
      case 'act': if (!e.act(t)) say('Select a piece of furniture first'); break;
      case 'lens': if (e.mode !== 'plan') e.go('plan'); e.lens[t] = !e.lens[t]; if (t === 'sun') e.solve(); e.stale = true; e.paint(); this.onlens?.(); break;
      case 'kind': if (e.mode !== 'plan') e.go('plan'); this.furnish(t); break;
      case 'view': if (t === 'plan' || t === 'axon') e.go(t); else { if (e.mode !== 'elev') e.go('elev'); if (['arch', 'circle', 'custom'].includes(t)) { const base = e.staged || e.row, o = M.solve(base).list[e.pick]; if (o) e.stage_(M.change(base, e.pick, M.reshape(o, t === 'arch' ? 'semi' : t), e.one)); } if (t === 'array') this.distribute?.(); }
    } this.sync();
  }
  setDark(v) { this.dark = v; write('dark', v); this.stage.classList.toggle('dark', v); this.ed.dark = v; this.ed.stale = true; this.ed.paint(); this.sync(); }
  // ---- keys ----
  key(e) {
    if (e.defaultPrevented || e.target.closest?.('input, select, textarea')) { if (e.key === 'Escape') this.escape(e); return; } const ed = this.ed, cmd = e.metaKey || e.ctrlKey, k = e.key, done = () => e.preventDefault();
    if (k === 'Escape') return this.escape(e); if (cmd && k.toLowerCase() === 'z') { done(); return e.shiftKey ? ed.redo() : ed.undo(); } if (cmd && k.toLowerCase() === 'd') { done(); return ed.act('duplicate'); } if (cmd && k.toLowerCase() === 'k') { done(); return this.find?.(); } if (cmd || e.altKey && !k.startsWith('Arrow')) return;
    const onCanvas = document.activeElement === ed.cv || document.activeElement === document.body, A = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[k]; if (A && onCanvas) { const s = e.shiftKey ? 12 : 1; if (ed.mode === 'elev' && A[0]) { done(); return ed.next(A[0]); } if (ed.nudge(A[0] * s, A[1] * s)) return done(); }
    if (k === 'Enter') { if (ed.staged) { done(); return ed.keepRow(); } if (ed.ghost && onCanvas) { done(); if (!ed.ghost.seen) ed.nudge(0, 0); else ed.put(e.shiftKey); } return; } if (k === 'Backspace' || k === 'Delete') return ed.act('delete') && done(); if (k === '/') { done(); return this.find?.(); } if (k === '.' || k === ',') return ed.next(k === '.' ? 1 : -1); if (k === '0') return ed.fit(); if (k === '=' || k === '+') return ed.zoom(1.25); if (k === '-') return ed.zoom(0.8);
    const c = k.toLowerCase(); if (c === 'r' && ed.act('rotate')) return; if (c === 'f' && ed.act('mirror')) return; if (c === 'm' && ed.mode === 'elev') { ed.matching = !ed.matching; ed.paint(); return this.onrow(); } if (k === ' ' && this.oncontext && onCanvas) { done(); return this.oncontext(ed.ptr || { x: ed.W / 2, y: ed.H / 2 }, true); } if (k.length === 1 && /[a-z1-9]/i.test(k)) (this.tools?.letter(e) || this.letter?.(e)) && done();
  }
  escape(e) { if (this.tools?.shut(true) || this.close?.() || this.ed.escape()) e.preventDefault(); this.sync(); }
  // while the hand is on the drawing, the panels that have no part in it step back; they return when it lets go
  retreat(sig) { let t = 0; const ed = this.ed, off = () => { clearTimeout(t); this.stage.classList.remove('working'); this.glass.touch(); }; this.stage.addEventListener('pointerdown', (e) => { if (e.target === ed.cv || e.target.closest('.hd')) t = setTimeout(() => { if (ed.drag?.pan) return;      // moving the view is not work on the drawing: the glass stays, and shows what passes behind it
      this.stage.classList.add('working'); this.glass.touch(); }, 140); }, { ...sig, capture: true }); for (const k of ['pointerup', 'pointercancel']) addEventListener(k, off, sig); }
  // the view gives way when a fixed panel stands on what was just selected
  reveal(panels) {
    let b = this.ed.selBox(); const { W, H } = this.ed; if (!b || b.w > W * 0.7 || this.ed.drag) return; const R = panels.filter((p) => p && !p.hidden).map((p) => this.rect(p)), from = b;
    // clear of one panel may be under the next, as with the tray above the dock: so it goes on until it is clear of all of them
    for (let i = 0; i < 5; i++) { const r = R.find((q) => touches(b, q, 6)); if (!r) break; const up = b.y + b.h - r.y + 24, down = r.y + r.h - b.y + 24, left = b.x + b.w - r.x + 24, right = r.x + r.w - b.x + 24, m = Math.min(up, down, left, right); b = { ...b, x: b.x + (m === left && m !== up && m !== down ? -left : m === right && m !== up && m !== down && m !== left ? right : 0), y: b.y + (m === up ? -up : m === down ? down : 0) }; }
    const dx = b.x - from.x, dy = b.y - from.y; if (Math.abs(dx) < W * 0.6 && Math.abs(dy) < H * 0.6) this.ed.glidePan(dx, dy);
  }
  destroy() { this.ac.abort(); this.tools?.destroy(); for (const t of this.more || []) t.destroy(); this.glass?.destroy(); this.ed?.destroy(); this.stage.remove(); }
}
export const MARK = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M3 20V4h18v16h-6v-6a3 3 0 0 0-6 0v6z" fill="currentColor"/></svg>'; export { ICONS, M };
