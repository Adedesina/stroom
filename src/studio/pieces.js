// pieces.js: what one made on a wall and kept, in the tray of the wall square on: tap one and it stands on this wall (wallpiece.js).
// A piece is kept in the drawing, so it is there wherever the drawing is opened, and in this browser, so it is there for every other drawing made here.
import { h, read, write } from './dom.js';
import { tick } from './sound.js';
import { fmtIn } from '../units.js';
import { hue, isHue } from '../materials.js';
import { sound, NONE } from '../wallpiece.js';

const shelf = () => { const L = read('pieces', []); return Array.isArray(L) ? L.filter((p) => p?.id && sound(p)) : []; };
// this browser's list takes what a step says of a piece: { id: { field: value or null } }
export function shelve(set) {
  for (const [id, v] of Object.entries(set || {})) { const L = shelf(), i = L.findIndex((p) => p.id === id), p = Object.fromEntries(Object.entries({ ...L[i], ...v, id }).filter(([, x]) => x != null)); write('pieces', !sound(p) ? L.filter((q) => q.id !== id) : i < 0 ? [p, ...L] : L.map((q) => (q.id === id ? p : q))); }
}
const TONE = (q) => (isHue(q.look?.color) ? hue(q.look.color) : q.into ? '#b9b7b0' : '#dcdad4');
// from the front, as it was made
export function thumb(P) {
  const k = Math.min(66 / P.w, 40 / P.h), H = P.h * k, big = [...P.parts].sort((a, b) => b.w * b.h - a.w * a.h); return `<svg width="${Math.ceil(P.w * k) + 2}" height="44" viewBox="-1 ${H - 43} ${P.w * k + 2} 44" aria-hidden="true">${big.map((q) => `<rect x="${(q.u * k).toFixed(2)}" y="${((P.h - q.v - q.h) * k).toFixed(2)}" width="${Math.max(0.6, q.w * k).toFixed(2)}" height="${Math.max(0.6, q.h * k).toFixed(2)}" fill="${TONE(q)}" stroke="currentColor" stroke-width="${q.into ? 0.6 : 0.9}"/>`).join('')}</svg>`;
}
export class Pieces {
  constructor(tray) {
    this.T = tray; this.S = tray.S; this.list = h('div', { class: 'ty', role: 'group', 'aria-label': 'Your pieces' });
    this.save = h('button', { class: 'tx', id: 'sPieceSave', 'data-tip': 'Keep the panel with all that is in it, to put on another wall', onclick: () => { tick(); this.take(); } }, 'Save as a piece'); this.el = h('div', { class: 'made kept', role: 'group', 'aria-label': 'Your pieces' }, h('div', { class: 'ty-r' }, this.list, h('span', { class: 'ty-a' }, this.save)));
  }
  // the drawing's own first, then what else this browser knows
  get all() { const D = this.S.pieces, ids = new Set(D.map((p) => p.id)); return [...D.map((p) => ({ ...p, here: true })), ...shelf().filter((p) => !ids.has(p.id))]; }
  // a change to one: a step when the drawing has it, so undo knows it, and this browser's list goes along when it has it too
  change(p, set, label) { const known = shelf().some((q) => q.id === p.id); if (p.here) { const op = this.S.pieceStep(p.id, set, label, known); if (op) this.S.commit(op); } else shelve({ [p.id]: set }); this.sync(); }
  take() {
    const P = this.T.E.piece; if (!P) return; const L = this.all, taken = new Set(L.map((p) => p.name)); let n = L.length + 1; while (taken.has(`My piece ${n}`)) n++; const op = this.S.pieceStep(`p${Date.now().toString(36)}`, { name: `My piece ${n}`, ...P }, `Kept My piece ${n}`, true); if (this.S.commit(op) === false) return;
    this.sync(); this.list.scrollLeft = 0; this.S.toast('Kept with this drawing. Face another wall and tap it there. Tap its name to change it');
  }
  rename(p, b) { const i = h('input', { class: 'ty-n', value: p.name, maxlength: 40, 'aria-label': 'Name of this piece', onkeydown: (e) => { e.stopPropagation(); if (e.key === 'Enter') i.blur(); }, onblur: () => { const v = i.value.trim(); this.key = null; if (v && v !== p.name) this.change(p, { name: v }, `${p.name} is called ${v}`); else this.sync(); } }); b.replaceWith(i); i.focus(); i.select(); }
  // on a wide screen they share the row of window types, so that the wall keeps its height
  // there as soon as a wall is faced, and while something drawn on it is picked; not while a window or a door is
  sync() {
    const E = this.T.E, on = !E.put && !E.held && (!E.o || ['solid', 'shelf', 'niche'].includes(E.fill)), L = on ? this.all : [], P = on && E.piece, M = this.T.made, by = on && !P && !!L.length && !M.el.hidden && innerWidth >= 700, at = by ? M.typesEl.closest('.ty-r') : this.el.firstChild; if (this.list.parentElement !== at) at.prepend(this.list); this.list.hidden = !on; this.save.hidden = !P; this.el.hidden = !on || by || (!L.length && !P); const key = L.map((p) => `${p.id}${p.name}${!!p.here}`).join(); if (!on || this.key === key) return; this.key = key;
    this.list.replaceChildren(...L.map((p) => { const name = h('span', {}, p.name); return h('span', { class: 'ty-o' }, h('button', { class: 'ty-b', 'data-piece': p.id, 'data-tip': `${p.name}, ${fmtIn(p.w)} × ${fmtIn(p.h)}. Tap to put it on this wall${p.here ? '' : '. It is then kept with this drawing too'}`, onclick: (e) => { tick(); if (name.contains(e.target)) return this.rename(p, name); this.T.E.lay(p, p.here ? [] : [this.S.pieceStep(p.id, { name: p.name, w: p.w, h: p.h, sill: p.sill, parts: p.parts }, `Kept ${p.name}`)]); this.T.sync(); } }, h('i', { html: thumb(p) }), name), h('button', { class: 'ty-x', 'aria-label': `Forget ${p.name}`, 'data-tip': 'Forget this piece', onclick: () => { this.change(p, NONE, `Forgot ${p.name}`); this.S.toast(p.here ? `${p.name} is forgotten. Undo brings it back` : `${p.name} is forgotten`); } }, '×')); }));
  }
}
