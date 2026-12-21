// ideas.js: a page to try five ideas for Stroom's editor on the real plan, each with its own switch. The Studio itself is not changed.
import { Studio } from '../studio/studio.js';
import { h, read, write } from '../ui/dom.js';
import { IdeasEditor, R } from './editor.js';
const mac = /Mac|iPhone|iPad/.test(navigator.platform), IDEAS = [
  ['pointer', 'Pointer', 'Point at a bed or a wall'],
  ['lens', 'Lens', 'Or hold Z'],
  ['names', 'Room names', 'Never cut by furniture'],
  ['tape', 'Distances', `Or hold ${mac ? 'Option' : 'Alt'}`],
  ['step', 'Step into a room', 'Double-click a room'],
];
export class Ideas extends Studio {
  makeEditor() { const e = new IdeasEditor(this.stage, { dark: this.dark, project: this.project }), k = read('ideas', null); if (k) for (const [i] of IDEAS) if (typeof k[i] === 'boolean') e.on_[i] = k[i]; return e; }
  build() {
    super.build(); const ed = this.ed;
    this.rows_ = IDEAS.map(([k, t, s]) => h('button', { class: 'idea', role: 'switch', 'data-k': k, onclick: () => { ed.use(k, !ed.on_[k]); write('ideas', ed.on_); this.lit(); } }, h('span', { class: 'sw' }), h('span', {}, h('b', {}, t), h('small', {}, s))));
    const hold = (v) => () => { if (!!ed.before !== v) { ed.use('before', v); this.lit(); } }, cmp = h('button', { class: 'cmp', onpointerdown: hold(true), onpointerup: hold(false), onpointerleave: hold(false), onpointercancel: hold(false), onkeydown: (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); hold(true)(); } }, onkeyup: hold(false), onblur: hold(false) }, 'Hold to see it without');
    this.box = this.panel('ideas-p', 'text', [h('h3', {}, 'Try these'), ...this.rows_, cmp], { label: 'Ideas to try' });
    this.glassLens = h('div', { class: 'panel lens-p', 'aria-hidden': 'true', hidden: true }); this.glassLens.style.width = this.glassLens.style.height = `${2 * R}px`; this.stage.append(this.glassLens); this.glass.add(this.glassLens, { role: 'icon', round: R, params: { magnify: 0, shift: 0, frost: 0, depth: 20, bevel: 13, grow: false, ambient: 0 } });
    this.word = h('div', { class: 'tip lens-t', 'aria-hidden': 'true' }); this.stage.append(this.word); ed.on('lens', (q) => this.lens(q)); ed.on('ideas', () => this.lit()); this.lit();
    // a control passed over on the way to the drawing does not leave its name behind
    this.stage.addEventListener('pointerover', (e) => { if (!e.target.closest?.('[data-tip]')) this.tip.hide(); }, { signal: this.ac.signal });
    const off = () => { ed.use('lens', false, true); ed.use('tape', false, true); }; addEventListener('blur', off, { signal: this.ac.signal }); document.addEventListener('keyup', (e) => { if (e.key.toLowerCase() === 'z') ed.use('lens', false, true); if (e.key === 'Alt') ed.use('tape', false, true); }, { signal: this.ac.signal });
  }
  lit() { for (const b of this.rows_ || []) b.setAttribute('aria-checked', `${this.ed.is(b.dataset.k)}`); }
  lens(q) {
    const el = this.glassLens; if (!el) return; if (!q) { if (!el.hidden) { el.hidden = true; this.word.classList.remove('on'); this.glass.fresh = true; } return; } if (el.hidden) { el.hidden = false; this.glass.dress(this.glass.panels.get(el)); }
    el.style.transform = `translate(${q.x - R}px, ${q.y - R}px) scale(${q.r / R})`; this.glass.fresh = true; const T = q.z > 0.6 && q.text, w = this.word; w.classList.toggle('on', !!T); if (!T) return; const s = T.join('|'); if (w._s !== s) { w._s = s; w.replaceChildren(h('b', {}, T[0]), h('span', {}, T[1])); w._w = w.offsetWidth; } const y = q.y + R + 12 + 28 > this.ed.H ? q.y - R - 40 : q.y + R + 12; w.style.left = `${Math.max(6, Math.min(this.ed.W - w._w - 6, q.x - w._w / 2))}px`; w.style.top = `${y}px`;
  }
  standing(all) { const L = super.standing(all); if (this.box && !this.box.hidden) L.push(this.rect(this.box)); return L; }
  setDark(v) { super.setDark(v); this.ed.wear(); }
  key(e) {
    const typing = e.target.closest?.('input, select, textarea'); if (!typing && !e.metaKey && !e.ctrlKey && e.key.toLowerCase() === 'z') { e.preventDefault(); return this.ed.use('lens', true, true); }
    if (!typing && e.key === 'Alt' && !this.ed.drag && !this.ed.ghost && !this.ed.draft) { e.preventDefault(); return this.ed.use('tape', true, true); } super.key(e);
  }
  alone(v) { super.alone(v); if (this.box) { this.box.hidden = v; this.stood(); } }
}
