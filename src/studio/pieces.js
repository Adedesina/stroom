// pieces.js: what one made on a wall and kept, in the tray of the wall square on: tap one and it stands on this wall (wallpiece.js). Kept in this browser, for every drawing.
import { h, read, write } from './dom.js';
import { tick } from './sound.js';
import { fmtIn } from '../units.js';

export const pieces = () => read('pieces', []).filter((p) => p?.parts?.length && p.w > 0 && p.h > 0), keep = (L) => write('pieces', L);
const TONE = (q) => (typeof q.look?.color === 'string' && /^#/.test(q.look.color) ? q.look.color : q.into ? '#b9b7b0' : '#dcdad4');
// from the front, as it was made
export function thumb(P) {
  const k = Math.min(66 / P.w, 40 / P.h), H = P.h * k, big = [...P.parts].sort((a, b) => b.w * b.h - a.w * a.h); return `<svg width="${Math.ceil(P.w * k) + 2}" height="44" viewBox="-1 ${H - 43} ${P.w * k + 2} 44" aria-hidden="true">${big.map((q) => `<rect x="${(q.u * k).toFixed(2)}" y="${((P.h - q.v - q.h) * k).toFixed(2)}" width="${Math.max(0.6, q.w * k).toFixed(2)}" height="${Math.max(0.6, q.h * k).toFixed(2)}" fill="${TONE(q)}" stroke="currentColor" stroke-width="${q.into ? 0.6 : 0.9}"/>`).join('')}</svg>`;
}
export class Pieces {
  constructor(tray) {
    this.T = tray; this.S = tray.S; this.list = h('div', { class: 'ty', role: 'group', 'aria-label': 'Your pieces' });
    this.save = h('button', { class: 'tx', id: 'sPieceSave', 'data-tip': 'Keep the panel with all that is in it, to put on another wall', onclick: () => { tick(); this.take(); } }, 'Save as a piece'); this.el = h('div', { class: 'made kept', role: 'group', 'aria-label': 'Your pieces' }, h('div', { class: 'ty-r' }, this.list, h('span', { class: 'ty-a' }, this.save)));
  }
  take() { const P = this.T.E.piece; if (!P) return; const L = pieces(), n = L.length + 1; keep([{ id: `p${Date.now().toString(36)}`, name: `My piece ${n}`, ...P }, ...L]); this.key = null; this.sync(); this.list.scrollLeft = 0; this.S.toast('Kept. Face another wall and tap it there. Tap its name to change it'); }
  rename(p, b) { const i = h('input', { class: 'ty-n', value: p.name, maxlength: 40, 'aria-label': 'Name of this piece', onkeydown: (e) => { e.stopPropagation(); if (e.key === 'Enter') i.blur(); }, onblur: () => { keep(pieces().map((x) => (x.id === p.id ? { ...x, name: i.value.trim() || x.name } : x))); this.key = null; this.sync(); } }); b.replaceWith(i); i.focus(); i.select(); }
  // shown while something is drawn on the wall, not while a window is
  sync() {
    const E = this.T.E, on = ['solid', 'shelf', 'niche'].includes(E.fill) && !E.put && !E.held, L = on ? pieces() : [], P = on && E.piece; this.save.hidden = !P; this.el.hidden = !on || (!L.length && !P); const key = L.map((p) => p.id + p.name).join(); if (!on || this.key === key) return; this.key = key;
    this.list.replaceChildren(...L.map((p) => { const name = h('span', {}, p.name); return h('span', { class: 'ty-o' }, h('button', { class: 'ty-b', 'data-piece': p.id, 'data-tip': `${p.name}, ${fmtIn(p.w)} × ${fmtIn(p.h)}. Tap to put it on this wall`, onclick: (e) => { tick(); if (name.contains(e.target)) return this.rename(p, name); this.T.E.lay(p); this.T.sync(); } }, h('i', { html: thumb(p) }), name), h('button', { class: 'ty-x', 'aria-label': `Forget ${p.name}`, 'data-tip': 'Forget this piece', onclick: () => { keep(pieces().filter((x) => x.id !== p.id)); this.key = null; this.sync(); } }, '×')); }));
  }
}
