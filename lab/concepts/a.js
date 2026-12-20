// a.js: Floating Studio. One dock at the bottom, two small pills at the top, and everything else appears only when it has a subject.
import { Shell, MARK, M } from './shell.js';
import { h } from '../ui/dom.js';
import { Tools } from '../ui/tools.js';
import { Library } from '../ui/library.js';
import { inspect } from '../ui/inspector.js';
import { OpeningBar, RowTray } from '../ui/facade.js';
import { Search } from '../ui/search.js';
import { beside } from '../ui/place.js';
export class Floating extends Shell {
  name = 'floating'; inset(m) { return m === 'elev' ? { l: 90, r: 130, t: 250, b: 300 } : { l: 60, r: 60, t: 74, b: 100 }; }
  build() {
    this.home = this.panel('home', 'text', [h('span', { class: 'mk', html: MARK }), this.job = h('b', {}, 'SEDIMENT'), this.where = h('span', { class: 'quiet' }, 'Level 8'), h('i', { class: 'rule' }), ...this.undos()], { label: 'Project' });
    this.view = this.panel('views', 'icon', [this.tool('plan'), this.tool('elevation'), this.tool('axon'), h('i', { class: 'rule' }), this.button('search', 'Find', () => this.find(), { key: '/', on: () => !!this.cmd }), this.button('night', 'Dark drawing', () => this.setDark(!this.dark), { on: () => this.dark }), this.button('fit', 'Fit the view', () => this.ed.fit(), { key: '0' })], { label: 'View' });
    this.dock = this.panel('dock', 'icon', [], {}); this.tools = new Tools(this, this.dock, { axis: 'x', side: 'up', way: 'row', families: ['selection', 'walls', 'openings', 'structure', 'circulation', 'floors', 'furniture', 'modify', 'analysis', 'documents', 'site'] });
    this.ctx = this.panel('ctx', 'text', [], { label: 'Properties' }); this.ctx.hidden = true; this.bar = new OpeningBar(this); this.tray = null;
  }
  furnish(t) { if (this.libOpen && this.lastKind === t) return this.close(); this.lastKind = t; if (!this.libOpen) { this.lib = new Library(this, { shape: 'row', onclose: () => this.close() }); this.tray = this.panel('tray', 'text', [this.lib.el], { label: 'Furniture' }); this.libOpen = true; } this.lib.show(t); this.sync(); this.laid(); }
  close() { if (this.cmd) { this.drop(this.cmd); this.cmd = null; this.sync(); return true; } if (this.libOpen && !this.ed.ghost) { this.drop(this.tray); this.tray = this.lib = null; this.libOpen = false; this.sync(); this.laid(); return true; } return false; }
  find() { if (this.cmd) return this.close(); const s = new Search(this, { onrun: () => this.close() }); this.cmd = this.panel('cmdp', 'text', [s.el], { label: 'Find' }); this.sync(); s.input.focus(); }
  distribute() { this.row?.center(); this.row?.list.querySelector('[aria-checked=true]')?.focus(); }
  opened(open) { this.stage.classList.toggle('fam-open', !!open); }
  onmode() { const e = this.ed.mode === 'elev'; if (this.libOpen) { this.ed.ghost = null; this.close(); } this.where.textContent = e ? 'Street arcade' : this.ed.level; if (e && !this.rowP) { this.row = new RowTray(this); this.rowP = this.panel('tray rows', 'text', [this.row.el], { label: 'The row of openings' }); this.row.center(); } else if (!e && this.rowP) { this.drop(this.rowP); this.rowP = this.row = null; } this.mounted = null; }
  onrow() { this.row?.build(); if (!this.ed.trial) { this.bar.render(); this.laid(); } } onlive() { this.row?.tell(); }
  onselect() {
    const e = this.ed, el = this.ctx; if (e.mode === 'elev') { if (this.mounted !== 'bar') { el.replaceChildren(...[...el.children].filter((c) => c.matches('.gl-bg, .gl-rim')), this.bar.el); this.mounted = 'bar'; } el.hidden = e.pick < 0; this.bar.render(); } else { this.mounted = null; el.hidden = e.mode !== 'plan' || !inspect(e, el); } el.classList.toggle('wide', e.mode === 'elev');
    this.laid(); if (!el.hidden && e.mode === 'plan' && !e.ghost) this.reveal([this.dock, this.tray, this.home, this.view]); this.glass.touch();
  }
  follow() { this.laid(); }
  // the properties stand beside what is selected and keep off the other panels
  laid() {      // properties have no place yet while an unselected piece is in the hand
    const el = this.ctx; if (!el || el.hidden) { this.spot = null; return; } const e = this.ed, b = e.ghost ? null : e.selBox(), w = el.offsetWidth, H = el.offsetHeight, key = e.mode === 'elev' ? `o${e.pick}` : e.sel?.id; if (e.drag && e.mode !== 'elev') { el.style.visibility = this.spot ? '' : 'hidden'; if (e.drag.on || !this.spot) return; } el.style.visibility = ''; let q; if (!b) q = { x: e.W - w - 18, y: 80 }; else q = beside(b, w, H, e.W, e.H, [this.dock, this.tray, this.rowP, this.home, this.view].filter(Boolean).map((p) => this.rect(p)), { was: this.spot?.key === key ? this.spot : null, soft: e.wallBox(), gap: e.mode === 'elev' ? 34 : 56, order: e.mode === 'elev' ? ['above', 'right', 'left', 'below'] : ['right', 'left', 'above', 'below'] });
    this.spot = { x: q.x, y: q.y, k: q.k, key }; el.style.transform = `translate(${Math.round(q.x)}px, ${Math.round(q.y)}px)`;
  }
}
void M;
