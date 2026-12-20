// overlay.js: handles and sizes that sit on the geometry. They are real buttons and fields, so the keyboard and a screen reader reach them;
// the drawing under them stays a canvas. Glass never covers or bends them, and nothing is ever measured from pixels that glass has moved.
import { parseLength } from '../../src/units.js';
export class Overlay {
  constructor(host) { this.el = document.createElement('div'); this.el.className = 'ov'; host.append(this.el); this.H = new Map(); this.C = new Map(); this.W = 1; this.Hh = 1; }
  // handles: [{ key, x, y, shape, cursor, label, value, start(), drag(p, e), drop(), cancel(), nudge(dx, dy, e) }]
  handles(list) {
    const seen = new Set(); for (const h of list) {
      seen.add(h.key); let b = this.H.get(h.key);
      if (!b) { b = document.createElement('button'); b.className = 'hd'; b.type = 'button'; this.H.set(h.key, b); this.el.append(b); this.wire(b); }
      b._h = h; b.dataset.shape = h.shape || 'dot'; b.style.transform = `translate(${h.x}px, ${h.y}px)`; b.style.cursor = h.cursor || 'move'; b.setAttribute('aria-label', h.value ? `${h.label}, ${h.value}. Arrow keys change it` : h.label); b.title = h.label;
    }
    for (const [k, b] of this.H) if (!seen.has(k)) { if (b === this.busy) continue; b.remove(); this.H.delete(k); }
  }
  wire(b) {
    const at = (e) => { const r = this.el.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    b.addEventListener('pointerdown', (e) => { if (e.button) return; e.preventDefault(); e.stopPropagation(); b.focus({ preventScroll: true }); try { b.setPointerCapture(e.pointerId); } catch (x) { /* a synthetic pointer */ } this.busy = b; const h = b._h; h.start?.(at(e)); b.classList.add('on'); });
    b.addEventListener('pointermove', (e) => { if (this.busy === b) b._h.drag?.(at(e), e); });
    const end = (ok) => () => { if (this.busy !== b) return; this.busy = null; b.classList.remove('on'); ok ? b._h.drop?.() : b._h.cancel?.(); }; b.addEventListener('pointerup', end(true)); b.addEventListener('pointercancel', end(false)); b._abort = end(false);
    b.addEventListener('keydown', (e) => { const s = e.shiftKey ? 12 : e.altKey ? 0.125 : 1, d = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, s], ArrowDown: [0, -s] }[e.key]; if (d && b._h.nudge) { e.preventDefault(); e.stopPropagation(); b._h.nudge(...d, e); } });
  }
  abort() { if (!this.busy) return false; this.busy._abort(); return true; }
  // sizes: [{ key, x, y, text, label, set(inches, text) -> false if refused, unit: 'len' | 'deg' | 'n' }]. Those that would touch another are moved out of its way.
  chips(list) {
    const seen = new Set(), placed = []; for (const c of list) {
      seen.add(c.key); let b = this.C.get(c.key); if (!b) { b = document.createElement('button'); b.type = 'button'; b.className = 'dim'; this.C.set(c.key, b); this.el.append(b); b.onpointerdown = (e) => e.stopPropagation(); b.onclick = () => this.type(b); }
      b._c = c; if (b.textContent !== c.text) b.textContent = c.text; b.disabled = !c.set; b.setAttribute('aria-label', `${c.label}: ${c.text}${c.set ? '. Press to type a size' : ''}`); b.title = c.set ? `${c.label}. Click to type` : c.label;
      const w = b.offsetWidth || 40, h = b.offsetHeight || 18; let y = c.y, x = Math.max(w / 2 + 4, Math.min(this.W - w / 2 - 4, c.x)); for (let t = 0; t < 4 && placed.some((p) => Math.abs(p.x - x) < (p.w + w) / 2 + 2 && Math.abs(p.y - y) < (p.h + h) / 2); t++) y += c.up ? -h : h; y = Math.max(h, Math.min(this.Hh - h, y)); b._at = { x, y, w, h }; placed.push(b._at); b.style.transform = `translate(${Math.round(x - w / 2)}px, ${Math.round(y - h / 2)}px)`;
    }
    for (const [k, b] of this.C) if (!seen.has(k)) { b.remove(); this.C.delete(k); } if (this.field && !seen.has(this.field._k)) this.shut(); this.settle();
  }
  // what lies under a panel is under it: a handle or a size never floats on the glass
  settle() {
    const R = this.cover?.() || [], under = (x, y) => R.some((r) => x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h), set = (b, v) => { const t = v && b !== this.busy && b !== document.activeElement ? 'hidden' : ''; if (b.style.visibility !== t) b.style.visibility = t; };
    for (const b of this.H.values()) set(b, under(b._h.x, b._h.y)); for (const b of this.C.values()) set(b, b._at && (under(b._at.x - b._at.w / 2, b._at.y) || under(b._at.x + b._at.w / 2, b._at.y)));
  }
  type(b) {
    const c = b._c; if (!c.set) return; this.shut(); const i = (this.field = document.createElement('input')); i._k = c.key; i.className = 'dim-in'; i.value = c.text; i.setAttribute('aria-label', c.label); i.style.transform = b.style.transform; i.style.width = `${Math.max(74, b.offsetWidth + 16)}px`; this.el.append(i); i.focus(); i.select(); i.onpointerdown = (e) => e.stopPropagation();
    i.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Escape') { this.shut(); b.focus(); } if (e.key === 'Enter') { const v = c.unit === 'n' || c.unit === 'deg' ? parseFloat(i.value) : parseLength(i.value)?.inches, ok = Number.isFinite(v) && c.set(v) !== false; if (ok) { this.shut(); b.focus(); } else { i.classList.remove('no'); void i.offsetWidth; i.classList.add('no'); i.setAttribute('aria-invalid', 'true'); } } }; i.onblur = () => this.shut();
  }
  shut() { const i = this.field; this.field = null; if (i) { i.onblur = null; i.remove(); } }
  clear() { this.handles([]); this.chips([]); this.shut(); }
}
