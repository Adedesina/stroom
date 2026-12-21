// tips.js: the name of a control, beside the glass it is on and never on it, so it cannot cover the tool next to it. If there is no such
// place, or another panel is open there, no tip is shown: the controls in an open family carry their names already.
import { h } from '../ui/dom.js';
export function studioTips(stage, signal, rects) {
  const el = h('div', { class: 'tip', 'aria-hidden': 'true' }); stage.append(el); let on = null, wait = 0, last = 0;
  const hide = () => { if (on) last = performance.now(); on = null; clearTimeout(wait); el.classList.remove('on'); };
  const show = (b) => {
    if (!b.isConnected || b.closest('[data-named]')) return; const s = stage.getBoundingClientRect(), r = b.getBoundingClientRect(), p = (b.closest('.gl') || b).getBoundingClientRect(), key = b.dataset.key; el.replaceChildren(b.dataset.tip, ...(key ? [h('kbd', {}, key)] : [])); const w = el.offsetWidth, H = el.offsetHeight, c = Math.max(6, Math.min(s.width - w - 6, r.left - s.left + r.width / 2 - w / 2)), m = r.top - s.top + r.height / 2 - H / 2, g = 8;
    const at = [[c, p.top - s.top - H - g], [c, p.bottom - s.top + g], [p.left - s.left - w - g, m], [p.right - s.left + g, m]], all = rects(); const free = at.find(([x, y]) => x >= 4 && y >= 4 && x + w <= s.width - 4 && y + H <= s.height - 4 && !all.some((q) => x < q.x + q.w && x + w > q.x && y < q.y + q.h && y + H > q.y)); if (!free) return;
    on = b; el.style.left = `${free[0]}px`; el.style.top = `${free[1]}px`; el.classList.add('on');
  };
  const o = { signal }; stage.addEventListener('pointerover', (e) => { const b = e.target.closest?.('[data-tip]'); if (b === on) return; hide(); if (b && e.pointerType !== 'touch') { if (performance.now() - last < 300) show(b); else wait = setTimeout(() => show(b), 420); } }, o);
  stage.addEventListener('focusin', (e) => { const b = e.target.closest?.('[data-tip]'); hide(); if (b?.matches(':focus-visible')) show(b); }, o); for (const k of ['pointerdown', 'pointerleave', 'focusout', 'keydown']) stage.addEventListener(k, (e) => { if (k !== 'keydown' || e.key === 'Escape') hide(); }, o); return { hide, el };
}
