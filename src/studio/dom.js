// dom.js: making elements, the name that appears at a control, and the short message. Nothing else.
export function h(tag, o = {}, ...kids) {
  const e = document.createElement(tag); if (tag === 'button') e.type = 'button';
  for (const [k, v] of Object.entries(o)) { if (v == null || v === false) continue; if (k === 'class') e.className = v; else if (k === 'html') e.innerHTML = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k in e && typeof v !== 'string' && k !== 'style') e[k] = v; else e.setAttribute(k, v === true ? '' : v); }
  e.append(...kids.flat().filter((x) => x != null && x !== false)); return e;
}
export const read = (k, d) => { try { return JSON.parse(localStorage.getItem(`stroom-lab-${k}`)) ?? d; } catch (e) { return d; } };
export const write = (k, v) => { try { localStorage.setItem(`stroom-lab-${k}`, JSON.stringify(v)); } catch (e) { /* a private window: it lasts until the page closes */ } };
let t = 0; export function say(text) { const s = document.getElementById('say'); if (!s) return; s.textContent = text; s.classList.add('on'); clearTimeout(t); t = setTimeout(() => s.classList.remove('on'), Math.max(1800, text.length * 55)); }

// One tip for a whole stage. A control says what it is with data-tip, and its key with data-key. It comes after a moment's rest, and at
// once when another was just up, so moving along a bar reads every name. The keyboard brings it too.
export function tips(stage, signal) {
  const el = h('div', { class: 'tip', 'aria-hidden': 'true' }); stage.append(el); let on = null, wait = 0, last = 0;
  const show = (b) => { if (!b.isConnected) return; on = b; el.replaceChildren(b.dataset.tip, ...(b.dataset.key ? [h('kbd', {}, b.dataset.key)] : [])); const s = stage.getBoundingClientRect(), r = b.getBoundingClientRect(), w = el.offsetWidth, H = el.offsetHeight, side = b.closest('[data-tips=right]'); let x = side ? r.right - s.left + 10 : r.left - s.left + r.width / 2 - w / 2, y = side ? r.top - s.top + r.height / 2 - H / 2 : r.top - s.top - H - 10; if (y < 4) y = r.bottom - s.top + 10; if (side && x + w > s.width - 6) x = r.left - s.left - w - 10; el.style.left = `${Math.max(6, Math.min(s.width - w - 6, x))}px`; el.style.top = `${y}px`; el.classList.add('on'); };
  const hide = () => { if (on) last = performance.now(); on = null; clearTimeout(wait); el.classList.remove('on'); };
  stage.addEventListener('pointerover', (e) => { const b = e.target.closest?.('[data-tip]'); if (b === on) return; hide(); if (b && e.pointerType !== 'touch') { if (performance.now() - last < 300) show(b); else wait = setTimeout(() => show(b), 380); } }, { signal });
  stage.addEventListener('focusin', (e) => { const b = e.target.closest?.('[data-tip]'); hide(); if (b?.matches(':focus-visible')) show(b); }, { signal }); for (const k of ['pointerdown', 'pointerleave', 'focusout', 'keydown']) stage.addEventListener(k, (e) => { if (k !== 'keydown' || e.key === 'Escape') hide(); }, { signal }); return { hide };
}
// Arrow keys inside a group: one Tab stop, the arrows move. ok(el) tells which children take part
export function roving(box, sel, { both = true, onto = null } = {}) {
  const all = () => [...box.querySelectorAll(sel)].filter((b) => b.offsetParent !== null); const reset = () => { const L = all(), cur = L.find((b) => b === document.activeElement) || L.find((b) => b.matches('[aria-checked=true], [aria-pressed=true]')) || L[0]; for (const b of L) b.tabIndex = b === cur ? 0 : -1; };
  box.addEventListener('keydown', (e) => { const L = all(), i = L.indexOf(e.target.closest(sel)); if (i < 0) return; const d = { ArrowRight: 1, ArrowLeft: -1, ...(both ? { ArrowDown: 1, ArrowUp: -1 } : {}) }[e.key], j = e.key === 'Home' ? 0 : e.key === 'End' ? L.length - 1 : d ? (i + d + L.length) % L.length : -1; if (j < 0) return; e.preventDefault(); e.stopPropagation(); for (const b of L) b.tabIndex = -1; L[j].tabIndex = 0; L[j].focus(); onto?.(L[j]); });
  box.addEventListener('focusin', reset); reset(); return reset;
}
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// a number in a panel that is pressed is typed over, not added to: 4 in a field that says 1 is 4, not 14
{
  let fresh = null; addEventListener('focusin', (e) => { fresh = e.target.matches?.(':is(.sheet-b, .ctx, .tac) input:is([type=number], [type=text], :not([type]))') ? e.target : null; }, true);
  addEventListener('click', (e) => { const i = fresh; fresh = null; if (i && i === e.target && /^[\d\s'"′″⅛¼⅜½⅝¾⅞.,−-]+$/.test(i.value) && (i.type === 'number' || i.selectionStart === i.selectionEnd)) i.select(); }, true);
}
