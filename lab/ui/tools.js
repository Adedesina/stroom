// tools.js: the tools, in families. One control stands for a whole family and shows the tool that was used last.
//   click             the tool it shows                       the small mark, a right click, a long press, or the arrow key: the family
//   a digit            the first, second ... tool of the open family      Escape     closes it
//   the pin            keeps a family open inside the bar, for tools in constant use
// way: how a family comes out: 'row', 'column' or 'ring'. lab/pages/toolbar.js compares the three.
import { h, read, write, clamp, say } from './dom.js';
import { FAMILIES, LIVE, icon, nameOf } from '../icons/icons.js';
const last = read('last', {}), pins = new Set(read('pins', [])); export const family = (k) => FAMILIES.find((f) => f.k === k), familyOf = (tool) => FAMILIES.find((f) => f.tools.includes(tool));
export const lastOf = (f) => (f.tools.includes(last[f.k]) ? last[f.k] : f.tools.find((t) => LIVE[t]) || f.tools[0]);
export const toolButton = (t, { key = '', size = 24, cls = '' } = {}) => h('button', { class: `b ${cls}`, html: icon(t, { size }), 'data-tool': t, 'data-tip': LIVE[t] ? nameOf(t) : `${nameOf(t)}: not in the lab yet`, 'data-key': LIVE[t] ? key : '', 'aria-label': nameOf(t), 'aria-disabled': LIVE[t] ? null : 'true' });

export class Tools {
  // shell: { stage, glass, run(tool), active(tool) }. axis 'x' a bar, 'y' a rail
  constructor(shell, host, { axis = 'x', way = 'row', side = axis === 'x' ? 'up' : 'right', families = FAMILIES.map((f) => f.k), canPin = true } = {}) {
    Object.assign(this, { shell, host, axis, way, side, families, canPin }); host.classList.add('tools'); host.dataset.axis = axis; host.setAttribute('role', 'toolbar'); host.setAttribute('aria-label', 'Tools'); host.setAttribute('aria-orientation', axis === 'x' ? 'horizontal' : 'vertical'); if (side === 'right') host.dataset.tips = 'right'; this.travel = 0; this.build();
    host.addEventListener('keydown', (e) => this.keys(e)); this.ac = new AbortController(); shell.stage.addEventListener('pointerdown', (e) => { if (this.open && !e.target.closest('.fly') && !this.host.contains(e.target)) this.shut(); }, { signal: this.ac.signal, capture: true });
  }
  build() {
    const back = this.host.contains(document.activeElement) ? document.activeElement.closest('.fam')?.dataset.f : null; for (const e of [...this.host.children]) if (e.matches('.fam')) e.remove();
    for (const k of this.families) {
      const f = family(k), pinned = this.canPin && pins.has(k), box = h('div', { class: `fam${pinned ? ' pinned' : ''}`, 'data-f': k });
      if (pinned) { box.setAttribute('role', 'group'); box.setAttribute('aria-label', f.t); for (const t of f.tools) box.append(this.tool(t, f)); box.append(h('button', { class: 'mark un', 'data-tip': `Unpin ${f.t}`, 'aria-label': `Unpin ${f.t}`, onclick: () => this.pin(k) })); }
      else { const t = lastOf(f), b = this.tool(t, f); box.append(b, h('button', { class: 'mark', 'data-tip': `All of ${f.t}`, 'aria-label': `${f.t}: ${f.tools.length} tools`, 'aria-haspopup': 'true', 'aria-expanded': 'false', tabindex: -1, onclick: (e) => { e.stopPropagation(); this.toggle(k, e.detail === 0); } })); let hold = 0; b.addEventListener('pointerdown', (e) => { if (!e.button) hold = setTimeout(() => { b._held = true; this.show(k); }, 320); }); for (const q of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(q, () => clearTimeout(hold)); box.addEventListener('contextmenu', (e) => { e.preventDefault(); this.show(k); }); }
      this.host.append(box);
    }
    const L = [...this.host.querySelectorAll('.b')]; L.forEach((b, i) => (b.tabIndex = i ? -1 : 0)); if (back) this.host.querySelector(`[data-f=${back}] .b`)?.focus(); this.sync();
  }
  tool(t, f, key = f.key) { const b = toolButton(t, { key }); b.addEventListener('click', () => { if (b._held) { b._held = false; return; } this.use(t, f); }); return b; }
  use(t, f = familyOf(t)) { if (!LIVE[t]) { say(`${nameOf(t)} is drawn, but does nothing in the lab yet`); return; } const was = lastOf(f); last[f.k] = t; write('last', last); const open = this.open === f.k; if (open) this.shut(true); if (was !== t && !pins.has(f.k)) this.build(); this.shell.run(t); this.sync(); }
  sync() { for (const r of [this.host, this.fly]) for (const b of r?.querySelectorAll('[data-tool]') || []) { const on = !!this.shell.active(b.dataset.tool); b.setAttribute('aria-pressed', on); } }
  pin(k) { pins.has(k) ? pins.delete(k) : pins.add(k); write('pins', [...pins]); this.shut(); this.build(); this.shell.laid?.(); }
  toggle(k, focus) { this.open === k ? this.shut(focus) : this.show(k, focus); }
  show(k, focus = false) {
    this.shut(); const f = family(k), box = this.host.querySelector(`[data-f=${k}]`), st = this.shell.stage.getBoundingClientRect(), r = box.getBoundingClientRect(), at = [r.left - st.left + r.width / 2, r.top - st.top + r.height / 2]; this.open = k; this.opener = box.querySelector('.b'); box.classList.add('out'); box.querySelector('.mark')?.setAttribute('aria-expanded', 'true');
    const L = f.tools.map((t, i) => { const b = this.tool(t, f, `${i + 1}`); return b; }), out = { up: [0, -1], down: [0, 1], right: [1, 0], left: [-1, 0] }[this.side];
    if (this.way === 'ring') {
      // each tool is its own small lens on an arc around the control, all at one distance from the hand
      const fly = (this.fly = h('div', { class: 'fly ring', role: 'group', 'aria-label': f.t })); this.shell.stage.append(fly); const n = L.length, R = Math.max(74, (n - 1) * 50 / 2.5), mid = Math.atan2(out[1], out[0]), step = Math.min(50 / R, Math.PI / Math.max(1, n - 1)); L.forEach((b, i) => { const a = mid + (i - (n - 1) / 2) * step * (this.side === 'left' || this.side === 'down' ? -1 : 1), q = h('div', { class: 'lens-b' }, b); q.style.left = `${clamp(at[0] + R * Math.cos(a), 26, st.width - 26) - 22}px`; q.style.top = `${clamp(at[1] + R * Math.sin(a), 26, st.height - 26) - 22}px`; q.style.setProperty('--fx', `${-R * Math.cos(a)}px`); q.style.setProperty('--fy', `${-R * Math.sin(a)}px`); fly.append(q); this.shell.glass.add(q, { role: 'icon', radius: 22 }); });
    } else {
      const column = this.way === 'column', fly = (this.fly = h('div', { class: `fly ${column ? 'col' : 'row'}`, role: 'group', 'aria-label': f.t }, ...L, this.canPin ? h('button', { class: 'b pin', html: icon('pin', { size: 18 }), 'data-tip': `Keep ${f.t} open`, 'aria-label': `Keep ${f.t} open in the bar`, onclick: () => this.pin(k) }) : null)); if (this.side === 'right' || column) fly.dataset.tips = 'right'; this.shell.stage.append(fly); const w = fly.offsetWidth, H = fly.offsetHeight, gap = 12; const hr = this.host.getBoundingClientRect(); let x, y; if (this.side === 'up' || this.side === 'down') { x = clamp(at[0] - w / 2, 8, st.width - w - 8); y = this.side === 'up' ? hr.top - st.top - H - gap : hr.bottom - st.top + gap; } else { x = this.side === 'right' ? hr.right - st.left + gap : hr.left - st.left - w - gap; y = clamp(column ? at[1] - 24 : at[1] - H / 2, 8, st.height - H - 8); }
      fly.style.left = `${x}px`; fly.style.top = `${y}px`; fly.style.transformOrigin = `${at[0] - x}px ${at[1] - y}px`; this.shell.glass.add(fly, { role: 'icon' });
    }
    this.fly.addEventListener('keydown', (e) => this.flyKeys(e)); this.sync(); if (focus) (L.find((b) => b.getAttribute('aria-pressed') === 'true') || L[0]).focus(); this.shell.opened?.(this);
  }
  shut(focus = false) { if (!this.open) return false; const f = this.fly; this.host.querySelector('.out')?.classList.remove('out'); this.host.querySelector('[aria-expanded=true]')?.setAttribute('aria-expanded', 'false'); for (const p of [f, ...f.querySelectorAll('.gl')]) this.shell.glass.remove(p); f.remove(); this.fly = null; this.open = null; if (focus) this.opener?.focus(); this.shell.opened?.(null); return true; }
  flyKeys(e) { const L = [...this.fly.querySelectorAll('.b')], i = L.indexOf(document.activeElement), d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (d) { e.preventDefault(); e.stopPropagation(); L[(i + d + L.length) % L.length].focus(); } if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); this.shut(true); } }
  keys(e) { const B = [...this.host.querySelectorAll('.b')], i = B.indexOf(document.activeElement); if (i < 0) return; const x = this.axis === 'x', go = { [x ? 'ArrowRight' : 'ArrowDown']: 1, [x ? 'ArrowLeft' : 'ArrowUp']: -1 }[e.key]; if (go) { e.preventDefault(); e.stopPropagation(); B.forEach((b) => (b.tabIndex = -1)); const b = B[(i + go + B.length) % B.length]; b.tabIndex = 0; b.focus(); } else if (e.key === { up: 'ArrowUp', down: 'ArrowDown', right: 'ArrowRight', left: 'ArrowLeft' }[this.side]) { e.preventDefault(); e.stopPropagation(); const k = B[i].closest('.fam'); if (!k.classList.contains('pinned')) this.show(k.dataset.f, true); } else if (e.key === 'Escape' && this.open) { e.stopPropagation(); this.shut(true); } }
  // a letter takes the family's last tool; with Shift it opens the family; a digit takes one from the open family
  letter(e) { if (this.open && /^[1-9]$/.test(e.key)) { const t = family(this.open).tools[+e.key - 1]; if (t) this.use(t); return true; } const f = FAMILIES.find((q) => q.key === e.key.toUpperCase()); if (!f) return false; if (e.shiftKey && this.families.includes(f.k) && !pins.has(f.k)) this.show(f.k, true); else this.use(lastOf(f), f); return true; }
  destroy() { this.shut(); this.ac.abort(); }
}
