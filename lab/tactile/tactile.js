// tactile.js: Floating Studio with trays. Every tool opens one, in the same place, and what is in it can be turned, slid or pressed.
// This is what the Studio page opens since 2026-12-21. The Studio as it was before is kept at #studio-before.
import { Ideas } from '../ideas/ideas.js';
import { h, say, clamp } from '../ui/dom.js';
import { icon, ICONS } from '../icons/icons.js';
import { tile } from '../studio/dock.js';
import { square } from '../studio/editor.js';
import { short } from './fit.js';
import { TactileEditor } from './editor.js';
import { SelectTray, WallTray, OpeningTray, TurnTray, LightTray, CheckTray } from './trays.js';
import { setSound, sounding, tick } from './sound.js';
Object.assign(ICONS, { check: { t: 'Check', s: 'M5.2 18a8.5 8.5 0 1 1 13.6 0M12 13.4l3.6-5', c: 'M10.4 14a1.6 1.6 0 1 0 3.2 0a1.6 1.6 0 1 0-3.2 0z', f: 1 }, back: { t: 'Back', c: 'M14.5 6l-6 6l6 6' }, next: { t: 'Next', c: 'M9.5 6l6 6l-6 6' }, sound: { t: 'Click sounds', c: 'M4 9.5h3.6L12 5.5v13l-4.4-4H4z', s: 'M15 9.2a4 4 0 0 1 0 5.6M17.6 6.8a7.4 7.4 0 0 1 0 10.4' }, way: { t: 'Move', c: 'M4 12h14M13 6.5l5.5 5.5l-5.5 5.5' } });
const TOOLS = [['select', 'Select', 'select', 'V'], ['wall', 'Wall', 'wall', 'W'], ['opening', 'Opening', 'arch', 'O'], ['furniture', 'Furniture', 'sofa', 'P'], ['turn', 'Turn', 'rotate', 'M'], ['light', 'Light', 'sun', 'L'], ['check', 'Check', 'check', 'C']];
const TRAY = { select: SelectTray, wall: WallTray, opening: OpeningTray, turn: TurnTray, light: LightTray, check: CheckTray }, WAY = { select: 'select', wall: 'wall', arc: 'wall', arch: 'opening', circle: 'opening', custom: 'opening', array: 'opening', elevation: 'opening', rotate: 'turn', daylight: 'light', sun: 'light', walk: 'light' };
class Bar {
  constructor(shell, host) { Object.assign(this, { shell, host }); this.B = TOOLS.map(([k, t, ic, key]) => { const b = tile(ic, { label: t }); b.dataset.k = k; b.dataset.key = key; b.setAttribute('aria-label', t); b.addEventListener('click', () => { tick(); shell.use(k); }); return b; }); this.n = h('span', { class: 'bdg', hidden: true }); this.B.at(-1).append(this.n); host.replaceChildren(...this.B.map((b) => h('div', { class: 'g' }, b))); this.B.forEach((b, i) => (b.tabIndex = i ? -1 : 0)); }
  at(k) { return this.B.find((b) => b.dataset.k === k); }
  sync() { const s = this.shell; for (const b of this.B) { const k = b.dataset.k, on = k === 'furniture' ? !!s.libOpen : s.trayK ? s.trayK === k : k === 'select' && !s.libOpen && s.ed.tool === 'select' && s.ed.mode === 'plan'; b.setAttribute('aria-pressed', `${on}`); b.setAttribute('aria-expanded', `${k === 'furniture' ? !!s.libOpen : s.trayK === k}`); const off = k === 'opening' && !s.project.elevation; off ? b.setAttribute('aria-disabled', 'true') : b.removeAttribute('aria-disabled'); } }
  keys(e) { const i = this.B.indexOf(document.activeElement), k = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (i < 0) return; if (k) { e.preventDefault(); e.stopPropagation(); this.B[i].tabIndex = -1; const b = this.B[(i + k + this.B.length) % this.B.length]; b.tabIndex = 0; b.focus(); } if (e.key === 'ArrowUp' && this.shell.trayP) { e.preventDefault(); e.stopPropagation(); this.shell.trayP.querySelector('[role=radio][tabindex="0"], [role=slider], button')?.focus(); } }
  letter(e) { const t = TOOLS.find((q) => q[3] === e.key.toUpperCase()); if (!t) return false; this.shell.use(t[0], true); return true; } shut() { return false; } show() {} destroy() {}
}
export class Tactile extends Ideas {
  name = 'studio';
  makeEditor() { return new TactileEditor(this.stage, { dark: this.dark, project: this.project }); }
  inset(m) { const i = super.inset(m); return m === 'elev' ? { ...i, t: 96, b: 300 } : this.trayP ? { ...i, t: 66, b: Math.min(this.ed.H * 0.45, this.trayP.offsetHeight + 104) } : i; }
  // the whole plan in sight makes room for a tray, and takes the room back. A view chosen by hand is left alone
  lift(f) { const e = this.ed; if (e.mode !== 'plan' || e.focus || !e.view) return f?.(); const at = (i) => { const [x0, y0, x1, y1] = e.bounds(), s = Math.min((e.W - i.l - i.r) / (x1 - x0), (e.H - i.t - i.b) / (y1 - y0)); return { scale: s, ox: i.l + (e.W - i.l - i.r) / 2 - ((x0 + x1) / 2) * s, oy: i.t + (e.H - i.t - i.b) / 2 - ((y0 + y1) / 2) * s }; }, same = (a, b) => Math.abs(a.scale - b.scale) < 0.02 && Math.hypot(a.ox - b.ox, a.oy - b.oy) < 6, now = e.flight?.to || e.view, whole = same(now, at(e.inset)); f?.(); e.inset = this.inset('plan'); if (whole && !same(now, at(e.inset))) { e.fly(at(e.inset)); if (e.flight) e.flight.to = at(e.inset); } }
  build() {
    super.build(); this.stage.classList.add('tactile'); this.dock.destroy(); this.tools = this.dock = new Bar(this, this.bar0); this.bar0.addEventListener('keydown', (e) => this.dock.keys(e)); this.drop(this.box); this.box = null; this.rows_ = []; const ed = this.ed;
    for (const k of ['issues', 'failed', 'checking']) ed.on(k, () => this.badge()); ed.on('issues', () => { if (ed.sel) this.onselect(); }); this.badge(); this.sync();
  }
  // ---- opening and closing ----
  use(k, keep = false, mode = null) {
    const ed = this.ed; if (k === 'furniture') { this.shutTray(); return this.furnish(); } if (k === 'opening' && !this.project.elevation) return say(this.cannot('arch')); if (this.trayK === k && !mode) { if (!keep) { this.shutTray(); if (k === 'wall') ed.setTool('select'); } this.sync(); return; }
    this.shutTray(true); this.shutShelf(); this.shutMenu(); this.shutFind(); this.dial.shut(); this.trayK = k; if (k === 'opening') { if (ed.mode !== 'elev') ed.go('elev'); if (ed.pick < 0) ed.pick = 0; } else if (ed.mode !== 'plan') ed.go('plan'); if (k === 'wall') { if (ed.sel?.kind !== 'wall') ed.setTool(mode === 'arc' ? 'arc' : 'wall'); } else if (ed.tool !== 'select') ed.setTool('select');
    const T = (this.tray_ = new TRAY[k](this, k === 'light' ? mode || this.lightMode : undefined)); this.trayP = this.panel(`tac tac-${k}`, 'text', [T.el], { label: TOOLS.find((t) => t[0] === k)[1], glass: { params: { frost: 6, magnify: 2, grow: false } } }); T.draw?.(); T.ink(); this.lift(); this.stand(); this.sync(); this.onselect(); this.stood();
  }
  // over its tool, and never farther out than the bar unless it is wider than the bar
  stand() { const p = this.trayP; if (!p) return; const W = this.ed.W, b = this.rect(this.bar0), t = this.rect(this.dock.at(this.trayK)), w = p.offsetWidth, c = b.x + b.w / 2, r = Math.max(0, (b.w - w) / 2); p.style.left = `${Math.round(clamp(clamp(t.x + t.w / 2, c - r, c + r) - w / 2, 10, Math.max(10, W - w - 10)))}px`; }
  shutTray(swap = false) { if (!this.trayP) return false; const go = () => { this.tray_.close(); this.drop(this.trayP); this.trayP = this.tray_ = this.trayK = null; }; swap ? go() : this.lift(go); this.ed.way = null; this.sync(); this.onselect(); this.stood(); return true; }
  run(t) { if (t === 'mirror') return this.ed.act('mirror') || say(this.cannot('mirror')); const k = WAY[t]; if (!k) return super.run(t); if (t === 'elevation' && this.ed.mode === 'elev') return this.use('opening', true); this.use(k, true, { daylight: 'day', sun: 'sun', walk: 'walk', arc: 'arc' }[t] || null); }
  distribute() { this.use('opening', true); }
  active(t) { if (['daylight', 'sun', 'walk'].includes(t)) return false; return super.active(t); }
  furnish(...a) { this.shutTray(); return super.furnish(...a); } take(d) { this.shutTray(); return super.take(d); }
  alone(v) { if (v) this.shutTray(); super.alone(v); }
  onmode() { if (this.box) this.box.hidden = this.ed.mode === 'elev'; if (this.trayP && (this.trayK === 'opening') !== (this.ed.mode === 'elev')) this.shutTray(); super.onmode(); if (this.ed.mode === 'elev' && !this.trayK) this.use('opening'); }
  escape(e) { const ed = this.ed, busy = ed.ov.busy || ed.drag || ed.ghost || ed.draft?.P.length || ed.sel || ed.focus; if (this.trayP && !busy && !this.dial.el && !this.menuP && !this.cmd) { e.preventDefault(); const k = this.trayK; this.shutTray(); if (ed.tool !== 'select') ed.setTool('select'); this.dock.at(k).focus({ preventScroll: true }); return this.sync(); } super.escape(e); }
  standing(all) { const L = super.standing(all); if (this.trayP) L.push(this.rect(this.trayP)); return L; }
  stood() { this.stand(); super.stood(); }
  revealSel() { const e = this.ed; if (!this.ctx.hidden && e.mode === 'plan' && !e.ghost && !e.drag && !e.flight) this.reveal([this.bar0, this.trayP, this.tray, this.home, this.view]); }
  setDark(v) { super.setDark(v); setTimeout(() => { this.tray_?.ink(); if (this.trayK === 'light') this.tray_.go(this.tray_.mode); }, 60); }
  turn() { super.turn(); this.tray_?.ink(); }
  badge() { const e = this.ed, n = e.issues.filter((q) => e.counts(q)).length, b = this.dock.n; if (!b) return; b.hidden = !e.failed && !n; b.textContent = e.failed ? '!' : n > 99 ? '99+' : n; b.classList.toggle('stop', !!e.failed); this.dock.B.at(-1).setAttribute('aria-label', e.failed ? 'Check. The last check stopped' : `Check. ${n} to look at`); }
  // ---- the card of the thing itself says what is wrong with it, and offers the way out ----
  onselect() {
    super.onselect(); const e = this.ed, el = this.ctx; if (!el) return; e.way = null; if (e.mode === 'elev') { el.hidden = true; return; } if (el.hidden || e.sel?.kind !== 'piece') return; const box = el.querySelector('.ins'), q = e.issueOf(e.sel.id), notes = e.issues.filter((x) => x.note && x.furn === e.sel.id); if (!box) return; el.classList.toggle('faulty', !!q);
    if (q && !el.querySelector('.fault')) { const p = e.pieces.find((x) => x.id === q.id), see = (v) => () => { e.way = v ? { p, fix: q.fix } : null; e.paint(); }; const a = q.fix && (q.fix.a * 180) / Math.PI;
      box.querySelector('h3').after(h('div', { class: 'fault' }, h('p', { class: 'fault-t' }, h('i', { class: 'hz' }), q.text), q.fix ? h('button', { class: 'go', onpointerenter: see(true), onpointerleave: see(false), onfocus: see(true), onblur: see(false), onclick: () => { e.way = null; tick(); e.set(q.id, { x: q.fix.x, y: q.fix.y }); say(`Moved ${short(q.fix.m)}. ⌘Z undoes it`); } }, h('span', { class: 'ar', style: `rotate:${a}deg`, html: icon('way', { size: 19 }) }), `Move it ${short(q.fix.m)}`) : h('p', { class: 'note' }, 'No clear place within 2 ft. Turn it, or choose a smaller one'), h('button', { class: 'ln', onclick: () => { e.left.add(q.id); this.badge(); e.emit('issues'); e.paint(); } }, 'Leave it'))); }
    for (const n of notes) box.querySelector('h3').after(h('p', { class: 'note' }, `${n.text[0].toUpperCase()}${n.text.slice(1)}`)); this.stood();
  }
  menu(k) {
    super.menu(k); if (this.menuK !== 'more') return; const on = sounding(), row = h('button', { class: 'mi', role: 'menuitemcheckbox', 'aria-checked': `${on}`, onclick: () => { this.shutMenu(); setSound(!on); tick(); } }, h('span', { html: icon('sound', { size: 21 }) }), h('span', {}, 'Click sounds'), on ? h('span', { html: icon('ok', { size: 17 }) }) : null);
    [...this.menuP.querySelectorAll('.hr')].at(-1).before(row); this.stood();
  }
}
// the same, with a small panel that brings about the two failures so that they can be looked at
export class Demo extends Tactile {
  build() { super.build(); this.box = this.panel('ideas-p show-p', 'text', [h('h3', {}, 'Show me'), h('button', { class: 'sm-r', onclick: () => this.demoBed() }, 'A bed that does not fit'), h('button', { class: 'sm-r', onclick: () => this.demoStop() }, 'The check stopping')], { label: 'Things to see', glass: { params: { frost: 6 } } }); }
  // ---- two things to see, made on purpose ----
  demoBed() {
    const e = this.ed; this.shutShelf(); if (e.mode !== 'plan') e.go('plan'); const bad = new Set(e.issues.map((q) => q.id));
    for (const p of e.pieces) if (/bed/.test(p.asset) && !bad.has(p.id) && square(p.ang)) for (const [u, v] of [[0, -1], [1, 0], [-1, 0], [0, 1]]) for (let m = 6; m < 48; m += 2) {
      const c = Math.cos(p.ang), s = Math.sin(p.ang), to = { x: p.x + ((c * u - s * v) * m) / 6, y: p.y + ((s * u + c * v) * m) / 6 }, q = e.fit_.look({ ...p, ...to, young: true }); if (q && q.kind !== 'wall') break; if (!q || q.need < 5) continue; if (q.need > 10) break; const f = e.fit_.way({ ...p, ...to, young: true }); if (!f || f.m > 14) continue;
      if (!this.trayK) this.use('check'); e.set(p.id, to); e.goTo({ id: p.id }); say('Bed pushed in. ⌘Z undoes it'); return p.id;
    } say('No bed here has room to be moved');
  }
  demoStop() { if (this.trayK !== 'check') this.use('check'); this.ed.breakIt(); }
}
