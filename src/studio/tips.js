// tips.js: the name of a control, beside the glass it is on and never on it, so it cannot cover the tool next to it. If there is no such
// place, or another panel is open there, no tip is shown: the controls in an open family carry their names already.
import { h } from './dom.js';
import { held } from '../finger.js';
export function studioTips(stage, signal, rects) {
  const el = h('div', { class: 'tip', 'aria-hidden': 'true' }); stage.append(el); let on = null, wait = 0, last = 0;
  const hide = () => { if (on) last = performance.now(); on = null; clearTimeout(wait); el.classList.remove('on'); };
  const show = (b) => {
    if (!b.isConnected || b.closest('[data-named]')) return; const s = stage.getBoundingClientRect(), r = b.getBoundingClientRect(), p = (b.closest('.gl') || b).getBoundingClientRect(), key = b.dataset.key; el.replaceChildren(b.dataset.tip, ...(key ? [h('kbd', {}, key)] : [])); const w = el.offsetWidth, H = el.offsetHeight, c = Math.max(6, Math.min(s.width - w - 6, r.left - s.left + r.width / 2 - w / 2)), m = r.top - s.top + r.height / 2 - H / 2, g = 8;
    const at = [[c, p.top - s.top - H - g], [c, p.bottom - s.top + g], [p.left - s.left - w - g, m], [p.right - s.left + g, m]], all = rects(); const free = at.find(([x, y]) => x >= 4 && y >= 4 && x + w <= s.width - 4 && y + H <= s.height - 4 && !all.some((q) => x < q.x + q.w && x + w > q.x && y < q.y + q.h && y + H > q.y)); if (!free) return;
    on = b; el.style.left = `${free[0]}px`; el.style.top = `${free[1]}px`; el.classList.add('on');
  };
  const o = { signal }; stage.addEventListener('pointerover', (e) => { const b = e.target.closest?.('[data-tip]'); if (b === on) return; hide(); if (b && e.pointerType !== 'touch') { if (performance.now() - last < 300) show(b); else wait = setTimeout(() => show(b), 420); } }, o);
  // a finger held on a button: its name, and the button is not pressed when the finger goes
  let off = null, told = 0, t0 = 0; stage.addEventListener('pointerdown', (e) => { const b = e.pointerType === 'touch' && e.target.closest?.('[data-tip]'); off?.(); t0 = e.timeStamp; if (b) off = held(() => { hide(); show(b); told = performance.now(); setTimeout(() => { if (on === b) hide(); }, 2600); }); }, { ...o, capture: true });
  for (const k of ['pointerup', 'pointercancel', 'pointermove']) stage.addEventListener(k, (e) => { if (e.pointerType === 'touch' && (k !== 'pointermove' || Math.hypot(e.movementX, e.movementY) > 6)) { off?.(); if (told && k === 'pointerup' && e.timeStamp - t0 < 420) { told = 0; hide(); } if (told && k === 'pointerup') { told = performance.now(); setTimeout(() => (told = 0), 80); } } }, { ...o, capture: true });
  stage.addEventListener('click', (e) => { if (told) { told = 0; e.stopPropagation(); e.preventDefault(); } }, { ...o, capture: true });
  stage.addEventListener('focusin', (e) => { if (told) return; const b = e.target.closest?.('[data-tip]'); hide(); if (b?.matches(':focus-visible')) show(b); }, o); for (const k of ['pointerdown', 'pointerleave', 'focusout', 'keydown']) stage.addEventListener(k, (e) => { if ((k !== 'keydown' || e.key === 'Escape') && !((k === 'pointerleave' && e.pointerType === 'touch') || (k === 'focusout' && told))) hide(); }, o); return { hide, el };
}
