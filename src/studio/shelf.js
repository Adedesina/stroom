// shelf.js: the furniture (2026-12-21). A grid of cards on the glass, each piece drawn in the Studio's own language (marks.js) with its name and
// size, sorted by what it is: seating, beds, tables, bath, kitchen, storage, trees, planting, lights. A click picks a piece up and it follows the
// pointer; a drag takes it straight to the plan. A smaller single row is one press away. The list, the favourites and the last ones used are the
// planner's own (assets.js).
// Once something is put down the shelf comes back as a low bar, so that the plan is in sight: the last five pieces, and the box to find the next (2026-12-26).
import { say as said } from '../finger.js';
import { h, read, write } from './dom.js';
import { icon } from './icons.js';
import { picture } from './pic.js';
import { ASSETS, ROOMS, assetOf, search, shelf, star } from '../assets.js';
import { fmtIn } from '../units.js';
import { goodOf } from '../goods.js';
import { goodPicture } from './goodpic.js';
import { Flora } from './flora.js';
// the engine's plain types that are drawn as a detailed piece already on the shelf: shown once
export const TWIN = new Set(['bed_queen', 'bed_twin', 'wardrobe', 'desk', 'toilet', 'vanity', 'shower', 'tub', 'dining4',
  // an older drawing of a product that is there in color (goods.js); drawings that have it keep it
  'chair_windsor', 'chair_rocking', 'chair_slipper', 'stool_round', 'chair_wishbone', 'chair_shell', 'stool_bar', 'bed_bunk', 'desk_l', 'chair_task', 'sink_pedestal', 'tub_alcove', 'daybed', 'chair_club', 'chair_barrel', 'pouf', 'bed_bench', 'bookcase', 'crib', 'reception', 'wc_wall', 'bidet']);
// what a piece is, in the words of the chips, from the kinds the list already has
export const GROUPS = [
  ['Seating', ['Seating']], ['Beds', ['Beds']], ['Tables', ['Tables', 'Dining tables', 'Meeting tables', 'Desks']], ['Bath', ['Bath', 'Toilets', 'Sinks', 'Showers and tubs', 'Laundry']],
  ['Kitchen', ['Kitchen', 'Appliances', 'Counters']], ['Storage', ['Storage']], ['Lights', ['Lighting', 'Switches', 'Lanterns']], ['Decor', ['Decor', 'On the table', 'Plants in pots']], ['On the wall', ['Wall']], ['Rugs', ['Rugs']], ['Electronics', ['Electronics']], ['Kids', ['Kids']], ['Office', ['Office']], ['Outdoor', ['Outdoor']], ['Gym and play', ['Gym and play']], ['Shop', ['Shop and restaurant']], ['Health', ['Health']], ['Pets', ['Pets']], ['Trees', ['Trees']], ['Planting', ['Planting']], ['Cars', ['Cars and bikes']], ['Signs', ['Lift signs']],
];
const groupOf = (kind) => GROUPS.find(([, k]) => k.includes(kind))?.[0] || 'Other';
const STANDS = { top: 'Stands on a table, a shelf or a counter', any: 'Stands on the floor or on something', wall: 'Hangs on a wall', ceiling: 'Hangs from the ceiling' };
const SAY = { Trees: 'Every tree grows from its own seed, so no two you place are alike. Crowns are typical sizes, not surveyed.' };
export class Shelf {
  constructor(studio) {
    this.s = studio; const S = studio.api, set = (this.set = { size: 74, tall: true, ...read('shelf-look', {}) }), b = (n, t, f, on) => h('button', { class: 'b sm', html: icon(n, { size: 19 }), 'data-tip': t, 'aria-label': t, 'aria-pressed': on == null ? null : `${on}`, onclick: f }), keep = (this.keep = () => write('shelf-look', set)); this.q = this.room = this.group = this.only = '';
    this.input = h('input', { class: 'find', type: 'search', id: 'shQ', placeholder: 'Find', 'aria-label': 'Find a piece by name, room or kind', autocomplete: 'off', spellcheck: 'false', oninput: () => { this.q = this.input.value; if (this.q) { this.only = ''; this.lit(); } this.show(); }, onkeydown: (e) => { e.stopPropagation(); if (e.key === 'ArrowDown') { e.preventDefault(); this.list.querySelector('.pc')?.focus(); } if (e.key === 'Enter' && !this.stale) { const p = this.list.querySelector('.pc'); if (p?._p) this.flora.open(p._p); else if (this.found[0]) { S.arm(this.found[0].id); this.hold(); } } if (e.key === 'Escape') { if (this.q) { this.q = this.input.value = ''; this.show(); } else studio.shutShelf(); } } });
    this.star = b('star', 'Favorites', () => this.filter('fav'), false); this.late = h('button', { class: 'tx', 'aria-pressed': 'false', onclick: () => this.filter('recent') }, 'Recent'); this.groups = h('div', { class: 'picks', role: 'radiogroup', 'aria-label': 'What it is' });
    this.more = b('tune', 'Rooms and sizes', () => { this.extra.hidden = !this.extra.hidden; this.more.setAttribute('aria-pressed', `${!this.extra.hidden}`); this.s.stood(); }, false);
    this.rooms = h('select', { class: 'sel', 'aria-label': 'Room', onchange: () => { this.room = this.rooms.value; this.show(); } }, h('option', { value: '' }, 'Any room'), ...ROOMS.map((k) => h('option', { value: k }, k)));
    this.size = h('input', { type: 'range', class: 'rg', min: 52, max: 120, step: 4, value: set.size, 'aria-label': 'Size of the drawings', oninput: () => { set.size = +this.size.value; keep(); this.show(); } });
    this.bT = b('cards', 'Cards, or one small row', () => this.grow(!this.tall), set.tall);
    this.extra = h('div', { class: 'shelf-more', hidden: true }, this.rooms, h('span', { class: 'sp' }), h('span', { class: 'quiet' }, 'Size'), this.size); this.list = h('div', { class: 'pieces', role: 'listbox', 'aria-label': 'Furniture' }); this.foot = h('div', { class: 'now' }); this.last = h('div', { class: 'again', role: 'group', 'aria-label': 'Placed last', hidden: true }); this.what = 'furniture';
    this.el = h('div', { class: 'shelf' }, this.last, h('div', { class: 'shelf-top' }, h('label', { class: 'search' }, h('span', { html: icon('search', { size: 18 }) }), this.input), this.star, this.late, h('span', { class: 'sp' }), this.bT, this.more, b('close', 'Put away', () => studio.shutShelf())), this.groups, this.extra, this.list, this.foot);
    this.list.addEventListener('keydown', (e) => this.keys(e)); this.list.addEventListener('wheel', (e) => { if (!this.tall && Math.abs(e.deltaY) > Math.abs(e.deltaX)) { this.list.scrollLeft += e.deltaY; e.preventDefault(); } }, { passive: false });
    this.input.addEventListener('input', () => this.rise()); this.input.addEventListener('click', () => { if (this.low) { this.rise(); this.input.select(); } });
    this.flora = new Flora(this); this.tall = set.tall; this.el.classList.add(this.tall ? 'grid' : 'row'); this.chips();
  }
  fill(q = '') { this.q = this.input.value = q; this.show(); }
  chips() { const have = new Set(ASSETS.map((a) => groupOf(a.kind))), G = ['', ...GROUPS.map((g) => g[0]).filter((g) => have.has(g))]; this.groups.replaceChildren(...G.map((r) => h('button', { class: 'tx', role: 'radio', 'aria-checked': `${this.group === r}`, onclick: () => { this.group = r; this.only = ''; this.lit(); this.chips(); this.show(); this.list.scrollTo(0, 0); } }, r || 'All'))); }
  lit() { this.star.setAttribute('aria-pressed', this.only === 'fav'); this.late.setAttribute('aria-pressed', this.only === 'recent'); }
  filter(k) { this.only = this.only === k ? '' : k; this.lit(); this.show(); }
  grow(v) { if (this.low) { this.rise(); return this.input.focus({ preventScroll: true }); } this.tall = this.set.tall = v; this.keep(); this.el.classList.toggle('grid', v); this.el.classList.toggle('row', !v); this.bT.setAttribute('aria-pressed', `${v}`); this.show(); this.s.stood(); }
  ink() { return this.el.closest('.gl')?.dataset.ink === 'light' ? '#ffffff' : '#111211'; } reink() { if (this.inked !== this.ink()) this.paint(); }
  show() {
    let L = (this.only ? search(this.q, { fav: shelf[this.only] }) : search(this.q, { room: this.room })).filter((a) => !TWIN.has(a.id) && (!this.group || this.only || groupOf(a.kind) === this.group));
    if (this.only === 'recent') L.sort((a, b) => shelf.recent.indexOf(a.id) - shelf.recent.indexOf(b.id));
    // in the grid, all of them come sorted under a heading for what they are
    const heads = this.tall && !this.only && !this.q && !this.group, order = [...GROUPS.map((g) => g[0]), 'Other'];
    if (heads) L = L.map((a, i) => [a, i]).sort((x, y) => order.indexOf(groupOf(x[0].kind)) - order.indexOf(groupOf(y[0].kind)) || x[1] - y[1]).map((x) => x[0]);
    this.found = L; this.el.style.setProperty('--pc', `${this.set.size}px`); const out = []; let last = null;
    L.forEach((a, i) => { const g = groupOf(a.kind); if (heads && g !== last) { last = g; out.push(h('h3', { class: 'gh' }, g, h('small', {}, `${L.filter((x) => groupOf(x.kind) === g).length}`))); } out.push(this.cell(a, i)); });
    this.list.replaceChildren(...out);
    if (!L.length) this.list.replaceChildren(h('p', { class: 'none' }, this.only === 'fav' ? 'Nothing starred yet. Rest on a piece and press its star.' : this.only ? 'Nothing placed yet.' : this.q ? `Nothing is called “${this.q}” here.` : 'Nothing of this kind for this room.')); this.paint(); this.tell(null); this.s.glass.touch(); this.flora.shut(false); this.flora.add();
  }
  // only what is in sight is drawn, the rest when it comes into sight. A card's drawing fills the card; the row keeps each piece's own proportions
  paint() { const Z = this.set.size, ink = (this.inked = this.ink()); this.io?.disconnect(); this.io = new IntersectionObserver((es) => { for (const e of es) if (e.isIntersecting) { this.io.unobserve(e.target); const a = this.found.find((x) => x.id === e.target.dataset.asset); if (a?.good) goodPicture(e.target.querySelector('canvas'), a.id, this.tall ? Math.round(Z * 1.3) : Z, Z, { look: this.s.api.ui.furnLast?.[a.id]?.look }); else if (a) picture(e.target.querySelector('canvas'), a.id, Math.round(this.tall ? Z * 1.3 : Math.max(Z * 0.5, Math.min(Z * 2.1, (Z * 0.94 * a.w) / a.d))), Z, ink); } }, { root: this.list, rootMargin: '200px' }); for (const c of this.list.querySelectorAll('.pc[data-asset]')) this.io.observe(c); this.small(); }
  cell(a, i) {
    const fav = shelf.fav.includes(a.id), W = this.tall ? Math.round(this.set.size * 1.3) : this.set.size, c = h('div', { class: 'pc', role: 'option', tabindex: i ? -1 : 0, 'data-asset': a.id, 'aria-label': `${a.name}, ${fmtIn(a.w)} by ${fmtIn(a.d)}`, 'aria-selected': 'false' }, h('canvas', { 'aria-hidden': 'true', style: `width:${W}px;height:${this.set.size}px` }), this.tall ? h('span', { class: 'nm' }, a.name, h('small', {}, `${fmtIn(a.w)} × ${fmtIn(a.d)}${a.n > 1 ? ` · ${a.n} sizes` : ''}`)) : null, h('button', { class: 'fv', tabindex: -1, html: icon('star', { size: 16 }), 'aria-label': `Favorite: ${a.name}`, 'aria-pressed': `${fav}`, onclick: (e) => { e.stopPropagation(); this.love(a.id, e.currentTarget); } }));
    c.addEventListener('pointerenter', () => this.tell(a)); c.addEventListener('pointerleave', () => this.tell(null)); c.addEventListener('focus', () => this.tell(a)); c.addEventListener('pointerdown', (e) => { if (e.button || e.target.closest('.fv')) return; e.preventDefault(); this.s.api.arm(a.id, e); this.mark(a.id); this.hold(); }); return c;
  }
  // a piece in the hand: the cards step aside so the whole plan is free to put it down, and come back once it is down or let go
  hold() { const P = this.s.libP; if (!P) return; const S = this.s.api, was = S.state, whole = this.s.mode === 'plan' && S.whole(this.s.inset(false)), had = S.placing?.asset; this.asked = false; const G = this.s.glass, g = G.panels.get(P), draw = () => { G.fresh = true; G.touch(); }; if (g) g.fades = true;      // its glass goes with it
    P.classList.add('aside'); draw(); for (const t of [120, 300]) setTimeout(draw, t); const back = () => { if (this.s.libP !== P) return; if (S.placing || S.ground?.is) return requestAnimationFrame(back); if (S.state !== was) this.note(had); if (!this.asked && (this.low || S.state !== was)) this.rest(whole); P.classList.remove('aside'); draw(); for (const t of [120, 300]) setTimeout(draw, t); this.s.stood(); }; requestAnimationFrame(back); }      // whoever is typing the next name by then keeps the cards
  // Something was put down: the low bar. Click its box, or type, and the cards are there again as they were left. Whoever had the whole plan in sight before still has it, with what was put
  // down; a part chosen by hand stays where it is
  rest(whole) { const S = this.s; this.low = true; this.flora.shut(false); this.last.replaceChildren(...this.again(5)); this.last.hidden = !this.last.childElementCount; this.wear(); this.small(); S.think = true; S.stood(); if (whole && !S.api.clear(S.inset())) S.lift(true); }
  rise() { this.asked = true; if (!this.low) return; this.low = false; this.last.hidden = true; this.wear(); this.s.stood(); }
  wear() { const v = this.low, t = v ? `Show the ${this.what}` : 'Cards, or one small row'; this.el.classList.toggle('low', v); for (const b of [this.star, this.late, this.more]) b.hidden = v; this.bT.dataset.tip = t; this.bT.setAttribute('aria-label', t); this.bT.setAttribute('aria-pressed', `${!v && this.tall}`); this.s.api.paint(); }
  // what was put down from here, the newest first; a plant is kept by its name, and what was placed in another way comes after
  note(a) { const k = typeof a === 'string' ? a : a?.key; if (k) write('shelf-had', [k, ...read('shelf-had', []).filter((x) => x !== k)].slice(0, 12)); }
  again(n) { return [...new Set([...read('shelf-had', []), ...shelf.recent])].map((k) => (k.startsWith('plant:') ? this.flora.again(1, k.slice(6))[0] : assetOf(k) && this.bit(assetOf(k)))).filter(Boolean).slice(0, n); }
  bit(a) { const take = (e) => { this.s.api.arm(a.id, e); this.mark(a.id); this.hold(); }, b = h('button', { class: 'ag', 'data-asset': a.id, 'data-tip': a.name, 'aria-label': `Another ${a.name}`, onclick: (e) => { if (!e.detail) take(); } }, h('canvas', { 'aria-hidden': 'true' })); b.addEventListener('pointerdown', (e) => { if (e.button) return; e.preventDefault(); take(e); }); return b; }
  small() { for (const b of this.last.querySelectorAll('[data-asset]')) picture(b.firstChild, b.dataset.asset, 88, 80, this.ink()); }
  mark(id) { for (const c of this.list.querySelectorAll('.pc')) c.setAttribute('aria-selected', `${c.dataset.asset === id}`); }
  love(id, b) { star(id); b.setAttribute('aria-pressed', `${shelf.fav.includes(id)}`); if (this.only === 'fav') this.show(); }
  tell(a) {
    const all = ASSETS.length - TWIN.size, n = this.found.length;
    this.foot.replaceChildren(...(a ? [h('b', {}, a.name), h('span', { class: 'quiet' }, `${fmtIn(a.w)} × ${fmtIn(a.d)}. ${SAY[groupOf(a.kind)] || (a.good ? `${a.n > 1 ? `${a.n} sizes, and y` : 'Y'}our own colors once it is placed. ${STANDS[goodOf(a.id).sits] || 'Typical size, check before you order'}` : 'Typical size, check before you order')}`)] : [h('span', { class: 'quiet' }, this.flora?.note ? this.flora.note : SAY[this.group] && !this.only ? `${n} kinds. ${SAY[this.group]}` : n === all ? said(`${n} pieces. Click one, or drag it onto the plan`) : `${n} of ${all}`)]));
  }
  keys(e) { const L = [...this.list.querySelectorAll('.pc')], i = L.indexOf(e.target.closest('.pc')); if (i < 0) return; const row = this.tall ? Math.max(1, L.filter((c) => c.offsetTop === L[i].offsetTop).length) : 1, d = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: row, ArrowUp: -row }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); const n = L[Math.max(0, Math.min(L.length - 1, i + d))]; L[i].tabIndex = -1; n.tabIndex = 0; n.focus(); n.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); if (L[i]._p) return this.flora.open(L[i]._p); this.s.api.arm(L[i].dataset.asset); this.mark(L[i].dataset.asset); this.hold(); } }
  close() { this.io?.disconnect(); this.flora.close(); }
}
