// dock.js: the one bar that is always there. A tool here is a drawing and its name. One control stands for a family: press it for the tool it
// shows, press it again (or hold it, or the mark above it, or the up arrow) for the rest. What is not built is not in the bar.
import { h, read, write, clamp, say } from '../ui/dom.js';
import { icon, nameOf, FAMILIES, LIVE } from '../icons/icons.js';
const last = read('studio-last', {});
export const GROUPS = [
  { k: 'select', t: 'Select', key: 'V', tools: ['select'] }, { k: 'walls', t: 'Wall', key: 'W', tools: ['wall', 'arc'] }, { k: 'openings', t: 'Opening', key: 'O', tools: ['arch', 'circle', 'custom', 'array'] },
  { k: 'furniture', t: 'Furniture', key: 'P', tools: ['sofa'] }, { k: 'modify', t: 'Turn', key: 'M', tools: ['rotate', 'mirror'] }, { k: 'light', t: 'Light', key: 'L', tools: ['daylight', 'sun', 'walk'] },
];
export const SHORT = { select: 'Select', wall: 'Wall', arc: 'Curve', arch: 'Arch', circle: 'Circle', custom: 'Profile', array: 'Row', sofa: 'Furniture', rotate: 'Turn', mirror: 'Mirror', daylight: 'Daylight', sun: 'Sun', walk: 'Routes', plan: 'Plan', elevation: 'Elevation', axon: 'Standing' };
export const UNBUILT = FAMILIES.map((f) => ({ ...f, tools: f.tools.filter((t) => !LIVE[t]) })).filter((f) => f.tools.length);
export const lastOf = (g) => (g.tools.includes(last[g.k]) ? last[g.k] : g.tools[0]);
export const tile = (t, o = {}) => h('button', { class: `t ${o.cls || ''}`, 'data-tool': t, 'aria-label': nameOf(t), 'aria-pressed': 'false', html: icon(t, { size: 25, stroke: 1.65 }) }, h('span', {}, o.label || SHORT[t] || nameOf(t)), o.key ? h('kbd', {}, o.key) : null);
export class Dock {
  constructor(shell, host) { Object.assign(this, { shell, host }); host.setAttribute('role', 'toolbar'); host.setAttribute('aria-label', 'Tools'); this.build(); host.addEventListener('keydown', (e) => this.keys(e)); this.ac = new AbortController(); shell.stage.addEventListener('pointerdown', (e) => { if (this.open && !this.fly.contains(e.target) && !this.host.contains(e.target)) this.shut(); }, { signal: this.ac.signal, capture: true }); }
  build() {
    const f = this.host.querySelector(':focus')?.closest('.g')?.dataset.g; this.host.replaceChildren(...GROUPS.map((g) => { const t = lastOf(g), many = g.tools.length > 1, b = tile(t, { label: g.tools.length > 1 || g.k === 'furniture' ? SHORT[t] : g.t }); b.dataset.tip = many ? `${nameOf(t)}. Hold for more` : nameOf(t); b.dataset.key = g.key; let hold = 0, held = false;
      b.addEventListener('pointerdown', (e) => { held = false; if (!e.button && many) hold = setTimeout(() => { held = true; this.show(g); }, 300); }); for (const k of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(k, () => clearTimeout(hold)); b.addEventListener('click', (e) => { if (held) return; this.use(t, g, e.detail === 0); });
      const box = h('div', { class: 'g', 'data-g': g.k }, b, many ? h('button', { class: 'mk-more', tabindex: -1, 'aria-label': `More of ${g.t}`, 'aria-haspopup': 'true', 'aria-expanded': 'false', onclick: (e) => (this.open === g.k ? this.shut() : this.show(g, e.detail === 0)) }) : null); if (many) box.addEventListener('contextmenu', (e) => { e.preventDefault(); this.show(g); }); return box; }));
    const L = [...this.host.querySelectorAll('.t')]; L.forEach((b, i) => (b.tabIndex = i ? -1 : 0)); if (f) this.host.querySelector(`[data-g=${f}] .t`)?.focus(); this.sync();
  }
  use(t, g, focus = false) { const why = this.shell.cannot(t); if (why) return say(why); const was = lastOf(g); if (this.open) this.shut(focus); last[g.k] = t; write('studio-last', last); if (was !== t) this.build(); this.shell.run(t); this.sync(); }
  sync() { for (const r of [this.host, this.fly]) for (const b of r?.querySelectorAll('.t') || []) { const t = b.dataset.tool, off = !!this.shell.cannot(t); b.setAttribute('aria-pressed', `${!off && !!this.shell.active(t)}`); off ? b.setAttribute('aria-disabled', 'true') : b.removeAttribute('aria-disabled'); } }
  show(g, focus = false) {
    this.shut(); this.shell.tip.hide(); const box = this.host.querySelector(`[data-g=${g.k}]`), s = this.shell.stage.getBoundingClientRect(), r = box.getBoundingClientRect(), d = this.host.getBoundingClientRect(); this.open = g.k; box.classList.add('out'); box.querySelector('.mk-more')?.setAttribute('aria-expanded', 'true');
    const L = g.tools.map((t, i) => { const b = tile(t, { key: `${i + 1}` }); b.addEventListener('click', (e) => this.use(t, g, e.detail === 0)); return b; }), fly = (this.fly = h('div', { class: 'fam-fly', role: 'group', 'aria-label': g.t, 'data-named': '' }, ...L)); this.shell.stage.append(fly); const w = fly.offsetWidth, x = clamp(r.left - s.left + r.width / 2 - w / 2, 8, s.width - w - 8); fly.style.left = `${Math.round(x)}px`; fly.style.top = `${Math.round(d.top - s.top - fly.offsetHeight - 10)}px`; this.shell.glass.add(fly, { role: 'text' });
    fly.addEventListener('keydown', (e) => { const i = L.indexOf(document.activeElement), k = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (k) { e.preventDefault(); e.stopPropagation(); L[(i + k + L.length) % L.length].focus(); } if (e.key === 'Escape' || e.key === 'ArrowDown') { e.preventDefault(); e.stopPropagation(); this.shut(true); } }); this.sync(); if (focus) (L.find((b) => b.getAttribute('aria-pressed') === 'true') || L[0]).focus(); this.shell.stood?.();
  }
  shut(focus = false) { if (!this.open) return false; const box = this.host.querySelector(`[data-g=${this.open}]`); box?.classList.remove('out'); box?.querySelector('.mk-more')?.setAttribute('aria-expanded', 'false'); this.shell.glass.remove(this.fly); this.fly.remove(); this.fly = this.open = null; if (focus) box?.querySelector('.t').focus(); this.shell.stood?.(); return true; }
  keys(e) { const L = [...this.host.querySelectorAll('.t')], i = L.indexOf(document.activeElement); if (i < 0) return; const k = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (k) { e.preventDefault(); e.stopPropagation(); L[i].tabIndex = -1; const b = L[(i + k + L.length) % L.length]; b.tabIndex = 0; b.focus(); } else if (e.key === 'ArrowUp') { const g = GROUPS.find((q) => q.k === L[i].closest('.g').dataset.g); if (g.tools.length > 1) { e.preventDefault(); e.stopPropagation(); this.show(g, true); } } }
  // a letter takes the family's tool, the same letter with Shift opens the family, a digit takes one from an open family
  letter(e) { if (this.open && /^[1-9]$/.test(e.key)) { const g = GROUPS.find((q) => q.k === this.open), t = g.tools[+e.key - 1]; if (t) this.use(t, g); return true; } const g = GROUPS.find((q) => q.key === e.key.toUpperCase()); if (!g) return false; if (e.shiftKey && g.tools.length > 1) this.show(g, true); else this.use(lastOf(g), g); return true; }
  destroy() { this.shut(); this.ac.abort(); }
}
