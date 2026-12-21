// search.js: one field for every tool, piece and command. The words are matched, then those used often come first.
import { h, read, write } from './dom.js';
import { FAMILIES, ICONS, LIVE, icon, nameOf } from '../icons/icons.js';
import { PIECES, thumb } from '../scene/assets.js';
import { fmtIn } from '../../src/units.js';
const used = read('used', {}), plain = (t) => t.toLowerCase().normalize('NFD').replace(/[^a-z0-9 ]+/g, ' ');
const ALSO = { arc: 'curve round', wall: 'draw', axon: '3d isometric model', plan: 'floor', elevation: 'facade front street arcade', array: 'repeat distribute row divide facade', daylight: 'light analysis', walk: 'path route', select: 'pointer arrow cursor', circle: 'round oculus', custom: 'pointed gothic profile' };
export class Search {
  // extra: [{ id, t, words, icon, run }]
  constructor(shell, { extra = [], onrun = null, placeholder = 'Tools, furniture, commands' } = {}) {
    this.shell = shell; this.onrun = onrun; this.all = [...FAMILIES.flatMap((f) => f.tools.filter((t) => LIVE[t]).map((t) => ({ id: t, t: nameOf(t), words: `${f.t} ${ALSO[t] || ''}`, icon: t, hint: f.t, run: () => shell.run(t) }))), ...extra, ...PIECES.map((a) => ({ id: `f:${a.id}`, t: a.name, words: `${a.alias || ''} ${a.kind} ${a.rooms.join(' ')} furniture`, piece: a, hint: `${fmtIn(a.w)} × ${fmtIn(a.d)}`, run: () => shell.ed.arm(a.id) }))];
    this.input = h('input', { class: 'find', placeholder, 'aria-label': placeholder, role: 'combobox', 'aria-expanded': 'true', 'aria-controls': 'hits', autocomplete: 'off', spellcheck: 'false', oninput: () => this.fill() }); this.hits = h('div', { class: 'hits', id: 'hits', role: 'listbox', 'aria-label': 'Results' }); this.el = h('div', { class: 'cmd' }, h('label', { class: 'search' }, h('span', { html: icon('search', { size: 20 }) }), this.input), this.hits);
    this.input.addEventListener('keydown', (e) => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); this.at = (this.at + (e.key === 'ArrowDown' ? 1 : -1) + this.L.length) % this.L.length; this.mark(); } else if (e.key === 'Enter') { e.preventDefault(); this.go(this.L[this.at]); } if (e.key !== 'Escape') e.stopPropagation(); }); this.fill();
  }
  rank(x, W) { const T = plain(x.t), S = `${T} ${plain(x.words || '')}`; let s = 0; for (const w of W) { const i = ` ${S}`.indexOf(` ${w}`); if (i < 0) return -1; s += i === 0 ? 6 : i < T.length ? 3 : 1; } return s + Math.min(3, (used[x.id] || 0) * 0.5) - T.length * 0.01; }
  fill() { const W = plain(this.input.value).split(' ').filter(Boolean); this.L = W.length ? this.all.map((x) => [this.rank(x, W), x]).filter((q) => q[0] >= 0).sort((a, b) => b[0] - a[0]).slice(0, 7).map((q) => q[1]) : this.all.filter((x) => !x.piece).sort((a, b) => (used[b.id] || 0) - (used[a.id] || 0)).slice(0, 6); this.at = 0; const ink = getComputedStyle(this.el).getPropertyValue('--ink').trim() || '#111211';
    this.hits.replaceChildren(...this.L.map((x, i) => { const c = x.piece ? h('canvas', { style: 'width:34px;height:34px' }) : h('span', { class: 'ic', html: ICONS[x.icon] ? icon(x.icon, { size: 24 }) : '' }); if (x.piece) thumb(c, x.piece.id, 34, 34, { ink, detail: 1 }); return h('button', { class: 'hit', role: 'option', id: `hit${i}`, tabindex: -1, onpointerenter: () => { this.at = i; this.mark(); }, onclick: () => this.go(x) }, c, h('span', {}, x.t), h('small', { class: 'quiet' }, x.hint || '')); })); if (!this.L.length) this.hits.replaceChildren(h('p', { class: 'none quiet' }, 'Nothing by that name. Try “arch”, “sofa” or “daylight”.')); this.mark(); this.shell.glass?.touch(); }
  mark() { [...this.hits.children].forEach((c, i) => c.setAttribute('aria-selected', `${i === this.at}`)); this.input.setAttribute('aria-activedescendant', `hit${this.at}`); }
  go(x) { if (!x) return; used[x.id] = (used[x.id] || 0) + 1; write('used', used); this.onrun?.(x); x.run(); }
}
