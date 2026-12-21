// dial.js: the tools at the pointer. One ring of glass round the thing that was clicked, which stays in sight in the middle, instead of
// twelve loose buttons. It holds only what can be done there, and only what works. Press, move towards a tool and let go; or click one.
import { h } from '../ui/dom.js';
import { icon } from '../icons/icons.js';
const R = 92, BAND = 25, TAU = Math.PI * 2;
export class Dial {
  constructor(shell) { this.shell = shell; }
  show(p, items, title, focus = false) {
    this.shut(); const s = this.shell, W = s.ed.W, H = s.ed.H, L = items.slice(0, 8), keep = s.standing().filter((r) => r.y > H / 2), x = Math.max(R + 8, Math.min(W - R - 8, p.x)); let y = Math.max(R + 8, Math.min(H - R - 8, p.y)); for (const r of [...keep, ...s.standing().filter((q) => q.y <= H / 2)]) if (x + R > r.x - 6 && x - R < r.x + r.w + 6 && y + R > r.y - 6 && y - R < r.y + r.h + 6) y = r.y > H / 2 ? r.y - R - 8 : r.y + r.h + R + 8;
    this.at = { x, y }; this.L = L; this.p = p; this.name = h('span', { class: 'dial-name' }, title); this.title = title; this.el = h('div', { class: 'dial', role: 'menu', 'aria-label': title, 'data-named': '' }); this.el.style.cssText = `left:${x - R}px;top:${y - R}px;width:${2 * R}px;height:${2 * R}px`;
    this.B = L.map((q, i) => { const a = -Math.PI / 2 + (i * TAU) / L.length, b = h('button', { class: 'b', role: 'menuitem', tabindex: i ? -1 : 0, html: icon(q.icon, { size: 24, stroke: 1.65 }), 'aria-label': q.t, onclick: () => this.take(i), onpointerenter: () => this.mark(i), onfocus: () => this.mark(i) }); b.style.left = `${R - 21 + (R - BAND) * Math.cos(a)}px`; b.style.top = `${R - 21 + (R - BAND) * Math.sin(a)}px`; return b; }); this.el.append(...this.B, this.name); s.stage.append(this.el); s.glass.add(this.el, { role: 'icon', band: BAND }); if (focus) this.B[0].focus();
    this.ac = new AbortController(); const o = { signal: this.ac.signal, capture: true }, st = s.stage.getBoundingClientRect(); let far = false;
    addEventListener('pointermove', (e) => { if (!(e.buttons & 2)) return; const dx = e.clientX - st.left - x, dy = e.clientY - st.top - y, d = Math.hypot(e.clientX - st.left - p.x, e.clientY - st.top - p.y); far ||= d > 16; if (Math.hypot(dx, dy) > 30) this.mark(Math.round((Math.atan2(dy, dx) + Math.PI / 2) / (TAU / L.length) + L.length * 2) % L.length); else this.mark(-1); }, o);
    addEventListener('pointerup', (e) => { if (e.button === 2 && far && this.i >= 0) { e.preventDefault(); this.take(this.i); } }, o); addEventListener('pointerdown', (e) => { if (!this.el?.contains(e.target) || e.target === this.el) this.shut(); }, o);
    this.el.addEventListener('keydown', (e) => { const k = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (k) { e.preventDefault(); e.stopPropagation(); this.B[(Math.max(0, this.i) + k + L.length) % L.length].focus(); } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); this.shut(); s.ed.cv.focus({ preventScroll: true }); } }); this.el.addEventListener('pointerleave', (e) => { if (!e.buttons) this.mark(-1); }); s.stood();
  }
  mark(i) { if (i === this.i) return; this.i = i; this.B.forEach((b, j) => b.classList.toggle('near', j === i)); this.name.textContent = i >= 0 ? this.L[i].t : this.title; }
  take(i) { const q = this.L[i]; this.shut(); q.run(); this.shell.sync(); }
  shut() { if (!this.el) return false; this.ac.abort(); this.shell.glass.remove(this.el); this.el.remove(); this.el = null; this.i = -1; this.shell.stood(); return true; }
}
