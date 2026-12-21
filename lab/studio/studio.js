// studio.js: Floating Studio. The drawing has the window; one bar stands below it and two small pills above. Everything else comes to the
// thing it is about and goes when that is done. From Canvas First it takes the tools at the pointer, the one search field and a view with
// nothing on it at all.
import { Shell, MARK } from '../concepts/shell.js';
import { Gaps } from './gap.js';
import { h, say, read, write } from '../ui/dom.js';
import { inspect, actions } from '../ui/inspector.js';
import { OpeningBar, RowTray } from '../ui/facade.js';
import { Search } from '../ui/search.js';
import { beside } from '../ui/place.js'; import { at, around, choose, cost, free, ownOf } from './seat.js';
import { icon, nameOf, LIVE } from '../icons/icons.js';
import { shelf, keepShelf, pieceOf } from '../scene/assets.js';
import { Optic } from '../optic/optic.js';
import { force } from '../glass/glass.js';
import { current } from '../optic/params.js';
import { StudioEditor, DRAWINGS, square } from './editor.js';
import { studioTips } from './tips.js';
import { Dock, UNBUILT } from './dock.js';
import { Dial } from './dial.js';
import { Shelf } from './shelf.js';
import './icons.js';

// a message that has done its work goes at once
const hush = () => document.getElementById('say')?.classList.remove('on');

export class Studio extends Shell {
  name = 'studio';
  constructor(host, o = {}) { super(host, { params: current, ...o }); this.project = DRAWINGS.find((d) => d.k === (o.drawing || read('drawing', 'sediment'))) || DRAWINGS[0]; this.sizes = new WeakMap(); }
  makeEditor() { return new StudioEditor(this.stage, { dark: this.dark, project: this.project }); }
  makeGlass(ed) { return new Optic(this.stage, () => ed.cv, { params: { ...this.params, mode: this.dark ? 'light' : 'dark' }, impl: this.impl === 'css' ? 'css' : 'optic' }); }
  // black ink in light mode, white ink in dark mode: the mode decides, not what happens to lie under the glass
  // The ink changes in the frame the turned drawing arrives from its thread, not before: for a moment it would otherwise be white on white.
  setDark(v) { this.dark = v; write('dark', v); const { ed } = this; ed.dark = v; ed.stale = true; ed.onink = () => this.turn(); clearTimeout(this.late); this.late = setTimeout(() => this.turn(), 800); ed.paint(); this.sync(); }
  turn() { clearTimeout(this.late); const mode = this.dark ? 'light' : 'dark', { stage, glass } = this; if (!stage.isConnected) return; this.ed.onink = null; stage.classList.add('turning'); stage.classList.toggle('dark', this.dark); glass.mode = mode; glass.set({ ...glass.params, mode }); this.lib?.reink(); if (this.gaps) { this.gaps.stale = true; this.gaps.run(); } setTimeout(() => stage.classList.remove('turning'), 60); }
  makeTips() { return studioTips(this.stage, this.ac.signal, () => this.standing(true)); }
  async start() { await super.start(); if (this.ed.dead) return this; this.gaps = new Gaps(this.stage, () => this.ed.cv, () => [...this.glass.panels.keys()]); const was = this.glass.onadapt; this.glass.onadapt = () => { was?.(); this.gaps.fresh(); this.rested(); }; this.gaps.fresh(); return this; }
  glassNow() { this.glass.paint(); }      // in the same frame as the drawing, so the glass never trails behind it
  inset(m) { return m === 'elev' ? { l: 90, r: 130, t: 190, b: 210 } : { l: 56, r: 56, t: 76, b: 108 }; }
  panel(cls, role, kids = [], o = {}) { const el = h('div', { class: `panel ${cls}` }, ...[kids].flat()); if (o.label) { el.setAttribute('role', o.as || 'group'); el.setAttribute('aria-label', o.label); } this.stage.append(el); this.glass.add(el, { role, ...(o.glass || {}) }); this.ro ||= new ResizeObserver(() => this.stood()); this.ro.observe(el); return el; }
  drop(el) { if (!el) return; this.ro?.unobserve(el); super.drop(el); }
  build() {
    const b = (n, t, f, o) => this.button(n, t, f, o); this.undoB = b('undo', 'Undo', () => this.ed.undo(), { key: '⌘Z', size: 21 }); this.redoB = b('redo', 'Redo', () => this.ed.redo(), { key: '⇧⌘Z', size: 21 });
    this.home = this.panel('home', 'text', [h('button', { class: 'job', 'aria-haspopup': 'menu', 'data-tip': 'Choose a drawing', 'aria-label': 'Choose a drawing', onclick: () => this.menu('job') }, h('span', { class: 'mk', html: MARK }), this.job = h('b', {}, this.project.t), this.where = h('span', { class: 'quiet' }, this.ed.level)), this.undoB, this.redoB], { label: 'Drawing' });
    this.view = this.panel('views', 'icon', [this.tool('plan', '1'), this.elevB = this.tool('elevation', '2'), this.tool('axon', '3'), h('i', { class: 'rule' }), b('search', 'Find a tool, a piece or a command', () => this.find(), { key: '/', on: () => !!this.cmd, size: 22 }), b('more', 'View and settings', () => this.menu('more'), { on: () => this.menuK === 'more', size: 22 })], { label: 'View' });
    this.bar0 = this.panel('dock', 'icon', []); this.tools = this.dock = new Dock(this, this.bar0); this.ctx = this.panel('ctx', 'text', [], { label: 'Properties' }); this.ctx.hidden = true; this.bar = new OpeningBar(this); this.dial = new Dial(this);
    this.bead = h('button', { class: 'bead', hidden: true, 'data-tip': 'Bring the tools back', 'data-key': '\\', 'aria-label': 'Bring the tools back', html: MARK, onclick: () => this.alone(false) }); this.stage.append(this.bead);
  }
  // ---- what can be done, and why not ----
  cannot(t) { const e = this.ed; if (['rotate', 'mirror'].includes(t)) return e.ghost || e.sel?.kind === 'piece' ? '' : 'Select a piece of furniture first'; if (['arch', 'circle', 'custom', 'array', 'elevation'].includes(t) && !this.project.elevation) return `${this.project.t} has no elevation to work on`; return ''; }
  run(t) { const why = this.cannot(t); if (why) return say(why); if (t === 'sofa') return this.furnish(''); this.closeAll(t === 'array'); super.run(t); }
  active(t) { if (t === 'sofa') return !!this.libOpen; if (t === 'select' && this.libOpen) return false; if (t === 'array') return !!this.rowP; if (['arch', 'circle', 'custom', 'rotate', 'mirror'].includes(t)) return false; return super.active(t); }
  sync() { super.sync(); const U = this.ed.undoList.some((s) => this.ed.like(s)), V = this.ed.redoList.some((s) => this.ed.like(s)); if (this.undoB) { this.undoB.hidden = !U && !V; this.redoB.hidden = !V; this.undoB.toggleAttribute('disabled', !U); this.elevB.hidden = !this.project.elevation; } }
  // ---- panels that come and go ----
  closeAll(keepRow = false) { this.dock.shut(); this.dial.shut(); this.shutMenu(); this.shutFind(); if (!keepRow) this.shutRow(); }
  shutFind() { if (!this.cmd) return false; this.drop(this.cmd); this.cmd = null; this.sync(); this.stood(); return true; }
  shutRow() { if (!this.rowP || this.ed.staged) return false; this.drop(this.rowP); this.rowP = this.row = null; this.sync(); this.stood(); return true; }
  shutShelf() { if (!this.libOpen) return false; this.drop(this.tray); this.tray = this.lib = null; this.libOpen = false; this.sync(); this.stood(); return true; }
  shutMenu() { if (!this.menuP) return false; this.drop(this.menuP); this.menuP = this.menuK = null; this.sync(); this.stood(); return true; }
  close() { return this.dial.shut() || this.shutFind() || this.shutMenu() || (!this.ed.ghost && !this.ed.sel && !this.ed.staged && !this.ed.trial && (this.shutShelf() || this.shutRow())); }
  furnish() { if (this.libOpen) return this.shutShelf(); this.closeAll(); if (this.ed.mode !== 'plan') this.ed.go('plan'); this.lib = new Shelf(this, { onclose: () => this.shutShelf() }); this.tray = this.panel('shelf-p', 'text', [this.lib.el], { label: 'Furniture', glass: { params: { frost: 1.4, magnify: 3 } } }); this.lib.reink(); this.libOpen = true; this.sync(); this.stood(); this.revealSel(); }
  distribute() { if (!this.rowP) { this.row = new RowTray(this); this.rowP = this.panel('rows', 'text', [this.row.el], { label: 'The row of openings' }); } this.row.center(); this.sync(); this.stood(); }
  find() {
    if (this.cmd) return this.shutFind(); this.closeAll(true); const X = (id, t, ic, run, o = {}) => ({ id, t, icon: ic, run, hint: o.hint || '', words: o.words || '' });
    const s = new Search(this, { onrun: () => this.shutFind(), placeholder: 'Find a tool, a piece or a command', extra: [X('c:lib', 'Furniture', 'sofa', () => this.furnish(), { words: 'library shelf browse', hint: 'P' }), X('c:dark', 'Dark drawing', 'night', () => this.setDark(!this.dark), { words: 'night invert light' }), X('c:fit', 'Fit the view', 'fit', () => this.ed.fit(), { hint: '0', words: 'zoom all' }), X('c:alone', 'Only the drawing', 'alone', () => this.alone(true), { hint: '\\', words: 'focus hide interface distraction free' }), X('c:undo', 'Undo', 'undo', () => this.ed.undo(), { hint: '⌘Z' }), X('c:redo', 'Redo', 'redo', () => this.ed.redo(), { hint: '⇧⌘Z' }), ...UNBUILT.flatMap((f) => f.tools.map((t) => ({ id: `x:${t}`, t: nameOf(t), icon: t, hint: 'Not built', words: f.t, no: true, run: () => say(`${nameOf(t)} is drawn, but not built yet`) })))] });
    s.all = s.all.filter((x) => !['bed', 'chair', 'table', 'sofa', 'desk', 'storage'].includes(x.id)); const fill = s.fill.bind(s); s.fill = () => { fill(); s.L.forEach((x, i) => s.hits.children[i].classList.toggle('no', !!x.no)); }; const rank = s.rank.bind(s); s.rank = (x, W) => { const r = rank(x, W); return r < 0 ? r : x.no ? r * 0.2 : r; };
    s.input.addEventListener('input', () => s.fill()); this.cmd = this.panel('find-p', 'text', [s.el], { label: 'Find', glass: { params: { frost: 2.4 } } }); s.all = s.all.sort((a, b) => !!a.no - !!b.no); s.fill(); this.sync(); this.stood(); s.input.focus();
  }
  menu(k) {
    if (this.menuK === k) return this.shutMenu(); this.closeAll(true); const row = (ic, t, f, o = {}) => h('button', { class: 'mi', role: o.on == null ? 'menuitem' : 'menuitemcheckbox', 'aria-checked': o.on == null ? null : `${!!o.on}`, onclick: () => { this.shutMenu(); f(); } }, h('span', { html: ic ? icon(ic, { size: 21 }) : '' }), h('span', {}, t, o.sub ? h('small', { class: 'quiet' }, o.sub) : null), o.on ? h('span', { html: icon('ok', { size: 17 }) }) : o.key ? h('kbd', { class: 'quiet' }, o.key) : null);
    const L = k === 'job' ? DRAWINGS.map((d) => row(null, d.t, () => this.take(d), { sub: d.note || 'The hotel, level 8', on: d === this.project })) : [row('fit', 'Fit the view', () => this.ed.fit(), { key: '0' }), row('alone', 'Only the drawing', () => this.alone(true), { key: '\\' }), row('night', 'Dark drawing', () => this.setDark(!this.dark), { on: this.dark }), h('i', { class: 'hr' }), row('solid', 'Solid panels', () => this.set('solid'), { on: force.solid }), row('still', 'No motion', () => this.set('calm'), { on: force.calm }), h('i', { class: 'hr' }), row('planned', 'What is not built yet', () => this.unbuilt(), { sub: `${UNBUILT.reduce((n, f) => n + f.tools.length, 0)} tools are only drawn` })];
    this.menuP = this.panel(`menu-p m-${k}`, 'text', L, { label: k === 'job' ? 'Drawings' : 'View and settings', as: 'menu' }); this.menuK = k; const B = [...this.menuP.querySelectorAll('.mi')]; this.menuP.addEventListener('keydown', (e) => { const d = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); B[(B.indexOf(document.activeElement) + d + B.length) % B.length].focus(); } }); if (this.stage.classList.contains('tabbed')) B[0].focus(); this.sync(); this.stood();
  }
  unbuilt() { this.closeAll(); this.menuK = 'unbuilt'; this.menuP = this.panel('menu-p m-unbuilt', 'text', [h('h3', {}, 'Drawn, not built'), h('p', { class: 'quiet' }, 'These have an icon and nothing behind it. They are kept out of the bar so that everything in the bar works.'), ...UNBUILT.map((f) => h('div', { class: 'uf' }, h('span', { class: 'quiet' }, f.t), h('div', {}, ...f.tools.map((t) => h('span', { class: 'un' }, h('span', { html: icon(t, { size: 21 }) }), nameOf(t))))))], { label: 'What is not built yet', as: 'dialog', glass: { params: { frost: 4 } } }); this.stood(); }
  set(k) { force[k] = !force[k]; write(`force-${k}`, force[k]); document.documentElement.classList.toggle('calm', force.calm); dispatchEvent(new CustomEvent('lab-force')); }
  async take(d) { if (d === this.project) return; this.closeAll(); this.shutShelf(); if (this.ed.mode !== 'plan') this.ed.go('plan'); this.project = d; write('drawing', d.k); this.ed.select(null); await this.ed.open(d); this.job.textContent = d.t; this.where.textContent = this.ed.level; this.sync(); this.onselect(); if (d.note) say(`${d.note}: ${d.t}. The rooms inside were made up to test the interface`); }
  // ---- nothing but the drawing ----
  alone(v) { if (v === !!this.solo) return; this.closeAll(); this.shutShelf(); this.solo = v; this.stage.classList.toggle('alone', v); for (const p of [this.home, this.view, this.bar0]) p.hidden = v; if (v) this.ctx.hidden = true; this.bead.hidden = !v; this.glass.refresh(); this.onselect(); this.stood(); if (!v) hush(); else say('Only the drawing. Press \\ for the tools, right-click for what you can do here'); }
  key(e) { const typing = e.target.closest?.('input, select, textarea'); if (!typing && e.key === '\\') { e.preventDefault(); return this.alone(!this.solo); } if (!typing && !e.metaKey && !e.ctrlKey && !this.dock?.open && /^[123]$/.test(e.key)) { e.preventDefault(); return this.run(['plan', 'elevation', 'axon'][e.key - 1]); } super.key(e); }
  escape(e) { if (this.solo && !this.ed.sel && !this.ed.ghost && !this.dial.el) { e.preventDefault(); return this.alone(false); } super.escape(e); this.sync(); }
  // ---- at the pointer ----
  oncontext(p, keys = false) {
    const e = this.ed; if (e.ghost) return e.act('rotate'); if (e.mode === 'axon') return; if (e.draft?.P.length) return e.escape(); if (e.draft) e.setTool('select'); if (keys && e.selBox()) { const b = e.selBox(); p = { x: b.x + b.w / 2, y: b.y + b.h / 2 }; } if (e.mode === 'elev') { const i = e.under(p); if (i >= 0) { e.pick = i; e.paint(); e.emit('pick', i); } } else if (!keys) e.select(e.hit(p)); this.closeAll(true);
    const S = e.sel, I = (ic, t, run) => ({ icon: ic, t, run }), open = [I('wall', 'Wall', () => this.run('wall')), I('arc', 'Curved wall', () => this.run('arc')), I('sofa', 'Furniture', () => this.furnish()), I('search', 'Find', () => this.find()), I('fit', 'Fit the view', () => e.fit()), I('daylight', 'Daylight', () => this.run('daylight'))]; let L = open, t = 'Here';
    if (e.mode === 'elev') { const o = e.pick >= 0; t = o ? 'Opening' : 'Street wall'; L = o ? [I('arch', 'Arch', () => super.run('arch')), I('circle', 'Circle', () => super.run('circle')), I('custom', 'Custom profile', () => super.run('custom')), I('match', 'Copy another opening', () => { e.matching = true; e.paint(); e.emit('row'); }), I(e.one ? 'all' : 'one', e.one ? 'Change the whole row' : 'Change only this one', () => { e.one = !e.one; e.paint(); e.emit('row'); }), I('array', 'Divide the row', () => this.distribute())] : [I('array', 'Divide the row', () => this.distribute()), I('fit', 'Fit the view', () => e.fit()), I('plan', 'Back to the plan', () => e.go('plan'))]; }
    else if (S?.kind === 'piece') { const q = e.pieces.find((x) => x.id === S.id), fav = shelf.fav.includes(q.asset); t = pieceOf(q.asset).name; L = [I('rotate', 'Turn a quarter', () => e.act('rotate')), I('mirror', 'Mirror', () => e.act('mirror')), I('copy', 'Duplicate', () => e.act('duplicate')), I('sofa', 'Place another', () => e.arm(q.asset)), I('star', fav ? 'Not a favourite' : 'Favourite', () => { shelf.fav = fav ? shelf.fav.filter((x) => x !== q.asset) : [q.asset, ...shelf.fav]; keepShelf(); this.lib?.fill(); say(fav ? 'Taken off your favourites' : 'Added to your favourites'); }), I('trash', 'Delete', () => e.act('delete'))]; }
    else if (S?.kind === 'wall') { const w = e.state.walls[S.id], c = w.bulge; t = e.info().title; L = [w.pts ? null : c ? I('wall', 'Straighten', () => e.commitWall({ ...w, bulge: 0 })) : I('arc', 'Bend', () => { const l = Math.hypot(w.x2 - w.x1, w.y2 - w.y1); e.commitWall({ ...w, bulge: Math.round(l * 12) / 100 }); }), c ? I('mirror', 'Bend the other way', () => e.commitWall({ ...w, bulge: -c })) : null, I('wall', 'Wall from this end', () => { this.run('wall'); const a = e.cell(p), q = Math.hypot(a[0] - w.x1, a[1] - w.y1) < Math.hypot(a[0] - w.x2, a[1] - w.y2) ? [w.x1, w.y1] : [w.x2, w.y2]; e.draft.P = [q]; e.paint(); }), I('trash', 'Delete', () => e.act('delete'))].filter(Boolean); }
    else if (S?.kind === 'door') { const d = e.state.doors[S.id]; t = 'Door'; L = [I('door', 'Open the other way', () => e.door(S.id, { swing: -d.swing })), I('mirror', 'Hinge on the other side', () => e.door(S.id, { hinge: d.hinge ? 0 : 1 })), I('trash', 'Delete', () => e.act('delete'))]; }
    this.dial.show(p, L, t, keys);
  }
  // ---- events ----
  onmode() { const e = this.ed.mode === 'elev'; if (this.libOpen && this.ed.mode !== 'plan') { this.ed.ghost = null; this.shutShelf(); } this.where.textContent = e ? 'Street arcade' : this.ed.level; if (!e) this.shutRow(); this.mounted = null; this.dial.shut(); }
  onrow() { if (this.ed.staged && !this.rowP) this.distribute(); this.row?.build(); if (!this.ed.trial) { this.bar.render(); this.stood(); } } onlive() { this.row?.tell(); }
  onselect() {
    const e = this.ed, el = this.ctx; if (!el) return; if (this.solo) { el.hidden = true; return this.aside(); }
    if (e.mode === 'elev') { if (this.mounted !== 'bar') { el.replaceChildren(this.bar.el); this.mounted = 'bar'; } el.hidden = e.pick < 0; this.bar.render(); }
    else { this.mounted = null; el.hidden = e.mode !== 'plan' || !!e.ghost || !inspect(e, el); if (!el.hidden) this.checked(el); } el.classList.toggle('wide', e.mode === 'elev'); this.glass.dress(this.glass.panels.get(el)); this.aside(); this.stood(); this.dock.sync(); this.revealSel();
  }
  // what Stroom itself would store and what it found, said where the angle is set
  checked(el) { const e = this.ed, p = e.sel?.kind === 'piece' && e.pieces.find((q) => q.id === e.sel.id); if (!p) return; const box = el.querySelector('.ins'); if (!square(p.ang)) { const a = ((Math.round(p.ang / (Math.PI / 2)) * 90) % 360 + 360) % 360; box.querySelector('.fs').after(h('p', { class: 'note' }, `Stroom stores quarter turns. Until it can store this angle, the piece is checked and saved as ${a}°. `, h('button', { class: 'ln', onclick: () => e.set(p.id, { ang: (a * Math.PI) / 180 }) }, `Use ${a}°`))); } }
  revealSel() { const e = this.ed; if (!this.ctx.hidden && e.mode === 'plan' && !e.ghost && !e.drag) this.reveal([this.bar0, this.tray, this.home, this.view]); }
  // a piece in the hand, over the plan: the shelf steps out of the way until it is put down
  aside() { const e = this.ed, out = !!(this.tray && e.ghost?.seen && !this.over); if (this.tray && this.tray.hidden !== out) { this.tray.hidden = out; this.stood(); } }
  retreat(sig) { const s = this.stage; s.addEventListener('pointermove', (ev) => { this.over = !!ev.target.closest?.('.shelf-p'); if (this.libOpen) { const r = this.trayAt; if (this.tray.hidden && r && !this.ed.ghost) this.tray.hidden = false; this.aside(); } }, { ...sig, passive: true }); this.ed.on('placed', () => { if (this.tray && !this.ed.ghost) { this.tray.hidden = false; this.stood(); } }); this.ed.on('unarm', () => { if (this.tray) { this.tray.hidden = false; this.stood(); } }); }
  // ---- where panels stand ----
  // sizes are read when a panel changes, never while the view moves
  standing(all = false) { return [this.home, this.view, this.bar0, this.tray, this.rowP, this.cmd, this.menuP, this.dock?.fly, ...(all ? [this.ctx, this.dial?.el] : [])].filter((p) => p && !p.hidden).map((p) => this.rect(p)); }
  stood() { if (!this.ctx || this.dead) return; this.kept = this.standing(); this.cw = this.ctx.offsetWidth; this.ch = this.ctx.offsetHeight; this.wb = null; this.laid(); this.glass.fresh = true; this.glass.touch(); this.ed.ov.settle(); }
  follow() { this.laid(); }
  laid() {
    const el = this.ctx; if (!el || el.hidden) { this.spot = null; return; } const e = this.ed, b = e.selBox(), busy = this.dial.el || (e.mode === 'plan' && (e.drag?.on && e.drag.piece || e.ov.busy)); if (el.classList.contains('out') !== !!busy) { el.classList.toggle('out', !!busy); this.glass.panels.get(el).fades = true; this.glass.fresh = true; } if (!b || busy) return;
    const key = e.mode === 'elev' ? `o${e.pick}` : e.sel?.id, gone = b.x > e.W || b.y > e.H || b.x + b.w < 0 || b.y + b.h < 0; el.style.visibility = gone ? 'hidden' : ''; if (gone) return;
    const q = (e.mode === 'plan' && this.seated(e, b, key)) || beside(b, this.cw, this.ch, e.W, e.H, this.kept || [], { was: this.spot?.key === key ? this.spot : null, soft: e.wallBox(), gap: e.mode === 'elev' ? 34 : 56, order: e.mode === 'elev' ? ['above', 'right', 'left', 'below'] : ['right', 'left', 'above', 'below'] });
    const x = Math.round(q.x), y = Math.round(q.y); if (this.spot?.x !== x || this.spot?.y !== y) { el.style.transform = `translate(${x}px, ${y}px)`; this.glass.fresh = true; } this.spot = { x, y, k: q.k, key };
  }
  // beside the selected thing, by the rules in seat.js. Chosen when something is selected, moved or turned; held while the view moves; chosen again only if it
  // no longer fits, or if at a new scale another place is clearly better
  seated(e, b, key) {
    const S = e.sel, p = S.kind === 'piece' && e.pieces.find((q) => q.id === S.id), sig = p ? `${key}|${p.x}|${p.y}|${p.ang}|${p.w}|${p.d}` : `${key}|${e.linedRev}`, { cw: w, ch: h } = this, { W, H } = e, taken = this.kept || [], own = ownOf(e, b), s = this.seat, put = (q) => ({ ...at(q, b, w, h, W, H), k: q.side });
    if (s?.sig === sig && !this.think) { const r = put(s); if (free(r, own, taken)) return r; }
    this.think = false; const near = around(e, own, b, w, h), q = choose(b, w, h, W, H, own, taken, near, this.side); if (!q) { this.seat = null; return null; }
    if (s?.key === key) { const r = put(s); if (free(r, own, taken) && cost(r, near) < q.c + 0.12) { this.seat = { ...s, sig, scale: e.view.scale }; return r; } }
    this.seat = { ...q, sig, key, scale: e.view.scale }; this.side = q.side; return put(q);
  }
  rested() { const z = this.seat?.scale; if (z && Math.abs(Math.log(this.ed.view.scale / z)) > 0.25) { this.think = true; this.laid(); this.glass.touch(); } }
  destroy() { this.dead = true; this.ro?.disconnect(); this.gaps?.destroy(); super.destroy(); }
}
void LIVE; void actions;
