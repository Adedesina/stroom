// shelf.js: the furniture. One low row of ink drawings on the glass; the rest of the controls, and more rows, come only when asked for. The
// drawing on the shelf and the piece on the plan are made by the same function from the same lines (lab/scene/assets.js).
import { h } from '../ui/dom.js';
import { icon } from '../icons/icons.js';
import { Library } from '../ui/library.js';
import { PIECES, shelf, pieceOf, boxOf } from '../scene/assets.js';
import { casedThumb } from './cased.js';
import { fmtIn } from '../../src/units.js';
export class Shelf extends Library {
  constructor(shell, o = {}) {
    super(shell, { shape: 'row', search: true }); this.tall = false; shelf.size = 66; this.size.min = 48; this.size.max = 120; this.size.value = 66; this.el.className = 'shelf row'; const bt = (n, t, f) => h('button', { class: 'b sm', html: icon(n, { size: 19 }), 'data-tip': t, 'aria-label': t, onclick: f });
    this.more = bt('tune', 'More rows, sizes and detail', () => this.grow(!this.tall)); this.more.setAttribute('aria-expanded', 'false'); this.extra = h('div', { class: 'shelf-more', hidden: true }, this.kinds, h('span', { class: 'sp' }), h('span', { class: 'quiet' }, 'Size'), this.size, this.bN, this.bD); this.input.placeholder = 'Find';
    this.el.replaceChildren(h('div', { class: 'shelf-top' }, h('label', { class: 'search' }, h('span', { html: icon('search', { size: 18 }) }), this.input), this.star, this.late, this.rooms, h('span', { class: 'sp' }), this.more, bt('close', 'Put away', o.onclose)), this.extra, this.list, this.foot); this.chips(); this.fill();
  }
  grow(v) { this.tall = v; this.el.className = `shelf ${v ? 'grid' : 'row'}`; this.extra.hidden = !v; this.more.setAttribute('aria-expanded', `${v}`); this.more.setAttribute('aria-pressed', `${v}`); this.el.parentElement?.classList.toggle('tall', v); this.fill(); this.shell.stood(); }
  // Every line the plan shows up close is shown here. Less detail is the person's choice
  paint() {
    const S = shelf.size, ink = this.ink(); this.io?.disconnect(); this.io = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { const cv = e.target.querySelector('canvas'), a = pieceOf(e.target.dataset.id), b = boxOf(a.id, a.w, a.d), r = (b[2] - b[0]) / (b[3] - b[1]), w = Math.round(this.tall ? S : Math.max(S * 0.5, Math.min(S * 2.1, S * 0.94 * r))); cv.style.width = `${w}px`; cv.style.height = `${S}px`; casedThumb(cv, a.id, w, S, { ink, detail: shelf.detail === 2 ? 2 : 0, weight: 0.94 }); this.io.unobserve(e.target); } }, { root: this.list, rootMargin: '200px' }); for (const c of this.list.querySelectorAll('.pc')) this.io.observe(c);
  }
  tell(a) { this.foot.replaceChildren(...(a ? [h('b', {}, a.name), h('span', { class: 'quiet' }, `${fmtIn(a.w)} × ${fmtIn(a.d)}`)] : [h('span', { class: 'quiet' }, this.found.length === PIECES.length ? `${PIECES.length} pieces. Click one, or drag it onto the plan` : `${this.found.length} of ${PIECES.length}`)])); }
}
