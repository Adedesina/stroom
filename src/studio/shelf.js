// shelf.js: the furniture. One low row of ink drawings on the glass; the rest of the controls, and more rows, come only when asked for. A click picks a piece
// up and it follows the pointer; a drag takes it straight to the plan. The list, the favourites and the last ones used are the planner's own (assets.js).
import { h, read, write } from './dom.js';
import { icon } from './icons.js';
import { picture } from './pic.js';
import { ASSETS, ROOMS, KINDS, search, shelf, star } from '../assets.js';
import { fmtIn } from '../units.js';
// the engine's plain types that are drawn as a detailed piece already on the shelf: shown once
const TWIN = new Set(['bed_queen', 'bed_twin', 'wardrobe', 'desk', 'toilet', 'vanity', 'shower', 'tub', 'dining4']);
export class Shelf {
  constructor(studio) {
    this.s = studio; const S = studio.api, set = (this.set = { size: 66, names: false, ...read('shelf-look', {}) }), b = (n, t, f, on) => h('button', { class: 'b sm', html: icon(n, { size: 19 }), 'data-tip': t, 'aria-label': t, 'aria-pressed': on == null ? null : `${on}`, onclick: f }), keep = () => write('shelf-look', set); this.q = this.room = this.kind = this.only = '';
    this.input = h('input', { class: 'find', type: 'search', id: 'shQ', placeholder: 'Find', 'aria-label': 'Find a piece by name, room or kind', autocomplete: 'off', spellcheck: 'false', oninput: () => { this.q = this.input.value; if (this.q) { this.only = ''; this.lit(); } this.show(); }, onkeydown: (e) => { e.stopPropagation(); if (e.key === 'ArrowDown') { e.preventDefault(); this.list.querySelector('.pc')?.focus(); } if (e.key === 'Enter' && this.found[0]) S.arm(this.found[0].id); if (e.key === 'Escape') { if (this.q) { this.q = this.input.value = ''; this.show(); } else studio.shutShelf(); } } });
    this.star = b('star', 'Favorites', () => this.filter('fav'), false); this.late = h('button', { class: 'tx', 'aria-pressed': 'false', onclick: () => this.filter('recent') }, 'Recent'); this.rooms = h('div', { class: 'picks', role: 'radiogroup', 'aria-label': 'Room' });
    this.more = b('tune', 'More rows, kinds and sizes', () => this.grow(!this.tall), false); this.kinds = h('select', { class: 'sel', 'aria-label': 'Kind', onchange: () => { this.kind = this.kinds.value; this.show(); } }, h('option', { value: '' }, 'All kinds'), ...KINDS.map((k) => h('option', { value: k }, k)));
    this.size = h('input', { type: 'range', class: 'rg', min: 48, max: 120, step: 4, value: set.size, 'aria-label': 'Size of the drawings', oninput: () => { set.size = +this.size.value; keep(); this.show(); } }); this.bN = b('names', 'Names and sizes', () => { set.names = !set.names; keep(); this.bN.setAttribute('aria-pressed', set.names); this.show(); }, set.names);
    this.extra = h('div', { class: 'shelf-more', hidden: true }, this.kinds, h('span', { class: 'sp' }), h('span', { class: 'quiet' }, 'Size'), this.size, this.bN); this.list = h('div', { class: 'pieces', role: 'listbox', 'aria-label': 'Furniture' }); this.foot = h('div', { class: 'now' });
    this.el = h('div', { class: 'shelf row' }, h('div', { class: 'shelf-top' }, h('label', { class: 'search' }, h('span', { html: icon('search', { size: 18 }) }), this.input), this.star, this.late, this.rooms, h('span', { class: 'sp' }), this.more, b('close', 'Put away', () => studio.shutShelf())), this.extra, this.list, this.foot);
    this.list.addEventListener('keydown', (e) => this.keys(e)); this.list.addEventListener('wheel', (e) => { if (!this.tall && Math.abs(e.deltaY) > Math.abs(e.deltaX)) { this.list.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false }); this.chips();
  }
  fill(q = '') { this.q = this.input.value = q; this.show(); }
  chips() { const R = ['', 'Living', 'Bedroom', 'Kitchen', 'Bath', 'Dining', 'Office'].filter((r) => !r || ROOMS.includes(r)); this.rooms.replaceChildren(...R.map((r) => h('button', { class: 'tx', role: 'radio', 'aria-checked': `${this.room === r}`, onclick: () => { this.room = r; this.only = ''; this.lit(); this.chips(); this.show(); } }, r || 'All'))); }
  lit() { this.star.setAttribute('aria-pressed', this.only === 'fav'); this.late.setAttribute('aria-pressed', this.only === 'recent'); }
  filter(k) { this.only = this.only === k ? '' : k; this.lit(); this.show(); }
  grow(v) { this.tall = v; this.el.className = `shelf ${v ? 'grid' : 'row'}`; this.extra.hidden = !v; this.more.setAttribute('aria-pressed', `${v}`); this.show(); this.s.stood(); }
  ink() { return this.el.closest('.gl')?.dataset.ink === 'light' ? '#ffffff' : '#111211'; } reink() { if (this.inked !== this.ink()) this.paint(); }
  show() {
    const L = (this.only ? search(this.q, { fav: shelf[this.only] }) : search(this.q, { room: this.room, kind: this.kind })).filter((a) => !TWIN.has(a.id)); if (this.only === 'recent') L.sort((a, b) => shelf.recent.indexOf(a.id) - shelf.recent.indexOf(b.id)); this.found = L; this.el.style.setProperty('--pc', `${this.set.size}px`); this.list.replaceChildren(...L.map((a, i) => this.cell(a, i)));
    if (!L.length) this.list.replaceChildren(h('p', { class: 'none' }, this.only === 'fav' ? 'Nothing starred yet. Rest on a piece and press its star.' : this.only ? 'Nothing placed yet.' : `Nothing is called “${this.q}” here.`)); this.paint(); this.tell(null); this.s.glass.touch();
  }
  // only what is in sight is drawn, the rest when it comes into sight
  paint() { const Z = this.set.size, ink = (this.inked = this.ink()); this.io?.disconnect(); this.io = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { this.io.unobserve(e.target); const a = this.found.find((x) => x.id === e.target.dataset.asset); if (a) picture(e.target.querySelector('canvas'), a.id, Math.round(this.tall ? Z : Math.max(Z * 0.5, Math.min(Z * 2.1, (Z * 0.94 * a.w) / a.d))), Z, ink); } }, { root: this.list, rootMargin: '200px' }); for (const c of this.list.querySelectorAll('.pc')) this.io.observe(c); }
  cell(a, i) {
    const fav = shelf.fav.includes(a.id), c = h('div', { class: 'pc', role: 'option', tabindex: i ? -1 : 0, 'data-asset': a.id, 'aria-label': `${a.name}, ${fmtIn(a.w)} by ${fmtIn(a.d)}`, 'aria-selected': 'false' }, h('canvas', { 'aria-hidden': 'true', style: `width:${this.set.size}px;height:${this.set.size}px` }), this.set.names ? h('span', { class: 'nm' }, a.name, h('small', {}, `${fmtIn(a.w)} × ${fmtIn(a.d)}`)) : null, h('button', { class: 'fv', tabindex: -1, html: icon('star', { size: 16 }), 'aria-label': `Favorite: ${a.name}`, 'aria-pressed': `${fav}`, onclick: (e) => { e.stopPropagation(); this.love(a.id, e.currentTarget); } }));
    c.addEventListener('pointerenter', () => this.tell(a)); c.addEventListener('pointerleave', () => this.tell(null)); c.addEventListener('focus', () => this.tell(a)); c.addEventListener('pointerdown', (e) => { if (e.button || e.target.closest('.fv')) return; e.preventDefault(); this.s.api.arm(a.id, e); this.mark(a.id); }); return c;
  }
  mark(id) { for (const c of this.list.querySelectorAll('.pc')) c.setAttribute('aria-selected', `${c.dataset.asset === id}`); }
  love(id, b) { star(id); b.setAttribute('aria-pressed', `${shelf.fav.includes(id)}`); if (this.only === 'fav') this.show(); }
  tell(a) { this.foot.replaceChildren(...(a ? [h('b', {}, a.name), h('span', { class: 'quiet' }, `${fmtIn(a.w)} × ${fmtIn(a.d)}. Typical, check before you order`)] : [h('span', { class: 'quiet' }, this.found.length === ASSETS.length - TWIN.size ? `${this.found.length} pieces. Click one, or drag it onto the plan` : `${this.found.length} of ${ASSETS.length - TWIN.size}`)])); }
  keys(e) { const L = [...this.list.querySelectorAll('.pc')], i = L.indexOf(e.target.closest('.pc')); if (i < 0) return; const row = this.tall ? Math.max(1, L.filter((c) => c.offsetTop === L[0].offsetTop).length) : 1, d = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: row, ArrowUp: -row }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); const n = L[Math.max(0, Math.min(L.length - 1, i + d))]; L[i].tabIndex = -1; n.tabIndex = 0; n.focus(); n.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); this.s.api.arm(L[i].dataset.asset); this.mark(L[i].dataset.asset); } }
  close() { this.io?.disconnect(); }
}
