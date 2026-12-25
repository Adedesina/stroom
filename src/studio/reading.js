// reading.js: beside a size that is being typed, what it is read as (units.js, readOf). For every field that carries data-len: 'in' or 'ft', what a bare number is in it.
import { h } from './dom.js';
import { readOf } from '../units.js';
export function reading(root) {
  const tag = h('div', { class: 'reads', 'aria-live': 'polite', hidden: true }); root.append(tag); let on = null;
  const put = (i) => { const t = i && i.isConnected && i.value !== i.defaultValue && i.value !== i.dataset.was ? readOf(i.value, i.dataset.len) : ''; tag.hidden = !t; on = t ? i : null; if (!t) return; tag.textContent = t; const r = i.getBoundingClientRect(), w = tag.getBoundingClientRect(); tag.style.left = `${Math.max(6, Math.min(innerWidth - w.width - 6, r.left + r.width / 2 - w.width / 2))}px`; tag.style.top = `${r.bottom + w.height + 4 > innerHeight ? r.top - w.height - 3 : r.bottom + 3}px`; };
  const mine = (e) => e.target?.dataset?.len && e.target; document.addEventListener('focusin', (e) => { const i = mine(e); if (i) i.dataset.was = i.value; }, true); document.addEventListener('input', (e) => { const i = mine(e); if (i) put(i); }, true);
  // gone with the field: a dial takes its field away without a word
  const gone = () => { if (on && (!on.isConnected || document.activeElement !== on)) put(null); }; document.addEventListener('focusout', () => requestAnimationFrame(gone), true); document.addEventListener('keydown', () => requestAnimationFrame(gone), true);
}
