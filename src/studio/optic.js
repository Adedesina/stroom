// optic.js: the drafting glass over a drawing. The same calls as the first glass of the design lab (add, remove, touch, changed, adapt), so either can stand
// under an interface. A panel is shown as
//   'optic'   WebGL 2: the material itself (shader.js)
//   'css'     no WebGL: the browser's blur and a veil dense enough for the ink, and no claim to be more
//   'solid'   asked for by the person (less transparency, more contrast), or by the lab's own switch
import { OpticShader } from './shader.js';
import { sample, mood, busy, look } from './ink.js';
import { calm, plain, strong, force } from './prefs.js';
export { calm, plain, strong, force };
const ease = (t) => 1 - (1 - t) ** 3, still = () => force.calm || calm.matches;

export class Optic {
  // paper: the colour of the page the drawing lies on, now: [r, g, b]. A panel with page (0 to 1) takes it on
  constructor(stage, source, { params, impl = 'optic', paper = () => [255, 255, 255] } = {}) {
    Object.assign(this, { stage, source, params, impl, paper, panels: new Map(), ptr: { x: -999, y: -999 }, frames: 0, uploads: 0, press: 0, live: 0, fresh: true });
    this.cv = document.createElement('canvas'); this.cv.className = 'gl-canvas'; this.cv.setAttribute('aria-hidden', 'true'); source().after(this.cv);
    try { this.sh = new OpticShader(this.cv); this.sh.onlost = () => this.refresh(); this.sh.onback = () => { this.fresh = true; this.refresh(); }; } catch (e) { console.warn('The drafting glass is not available:', e.message); this.sh = { ok: false }; }
    this.ro = new ResizeObserver(() => { this.fresh = true; this.touch(); }); this.ro.observe(stage); this.off = new AbortController(); const s = { signal: this.off.signal, passive: true };
    stage.addEventListener('pointermove', (e) => this.moved(e), s); stage.addEventListener('pointerleave', () => { this.over = null; this.go(); }, s);
    stage.addEventListener('pointerdown', (e) => { if (!e.target.closest?.('.gl')) return; this.moved(e); this.down = true; this.go(); }, { ...s, capture: true }); for (const k of ['pointerup', 'pointercancel']) addEventListener(k, () => { if (this.down) { this.down = false; this.go(); } }, s);
    // a panel moved by a CSS transition: its glass is drawn where it is now, until the transition ends
    this.moving = 0; for (const [k, d] of [['transitionrun', 1], ['transitionend', -1], ['transitioncancel', -1]]) stage.addEventListener(k, (e) => { if (!/transform|translate|scale|width|height|left|top|bottom|opacity/.test(e.propertyName) || !e.target.matches?.('.gl, .gl *')) return; this.moving = Math.max(0, this.moving + d); this.fresh = true; this.go(); }, s);
    for (const q of [plain, strong]) q.addEventListener('change', () => this.refresh(), s);
    // in a tab one does not look at, nothing is drawn: what stands under the glass may be half of an older picture. Back in view it is taken again
    document.addEventListener('visibilitychange', () => { if (!document.hidden) this.changed(); }, s); addEventListener('focus', () => this.changed(), s);
  }
  moved(e) { const r = this.stage.getBoundingClientRect(), on = e.target.closest?.('.gl') || null; this.ptr = { x: e.clientX - r.left, y: e.clientY - r.top }; if (on !== this.over) { this.over = on; this.go(); } else if (on) this.touch(); }
  kind(P) { if (force.solid || plain.matches || strong.matches) return 'solid'; const k = P.impl || this.impl; return k === 'optic' && !this.sh.ok ? 'css' : k; }
  add(el, o = {}) { const P = this.panels.get(el) || { el, role: 'text', born: performance.now() }; Object.assign(P, o); el.classList.add('gl'); this.panels.set(el, P); this.ro.observe(el); this.dress(P); this.fresh = true; this.go(); return el; }
  remove(el) { const P = this.panels.get(el); if (!P) return; this.ro.unobserve(el); this.panels.delete(el); el.classList.remove('gl'); for (const k of ['background', 'backdropFilter', 'boxShadow']) el.style[k] = ''; delete el.dataset.glass; if (this.over === el) this.over = null; this.fresh = true; this.touch(); }
  set(params) { this.params = params; this.refresh(); } use(impl) { this.impl = impl; this.refresh(); }
  refresh() { for (const P of this.panels.values()) this.dress(P); this.fresh = true; this.touch(); }
  changed() { this.fresh = true; this.touch(); clearTimeout(this.rest); this.rest = setTimeout(() => !this.dead && this.adapt(), 140); }
  // looked at only when the drawing has come to rest: reading pixels back makes the GPU wait
  adapt() { const b = this.stage.getBoundingClientRect(); if (!b.width) return; sample(this.source(), b.width, b.height, this.paper()); this.reads = (this.reads || 0) + 1; const was = this.mode; this.mode = mood(this.params.mode, was); for (const P of this.panels.values()) this.dress(P, b); this.touch(); if (this.mode !== was) this.onmode?.(this.mode); this.onadapt?.(); }
  // larger glass is thicker: it bends more and scatters more
  of(P) { const p = P.params ? { ...this.params, ...P.params } : this.params; if (!p.grow) return p; const s = Math.max(0, Math.min(1, (Math.min(P.el.offsetWidth, P.el.offsetHeight) - 64) / 120)); return s ? { ...p, frost: p.frost * (1 + 1.2 * s), depth: p.depth * (1 + 0.35 * s), bevel: p.bevel * (1 + 0.15 * s) } : p; }
  dress(P, b = this.stage.getBoundingClientRect()) {
    const { el } = P, r = el.getBoundingClientRect(), kind = this.kind(P); P.p = this.of(P); P.size = [el.offsetWidth, el.offsetHeight]; const L = (P.look = look(this.mode || (this.params.mode === 'light' ? 'light' : 'dark'), P.role, P.p.veil, busy(r.left - b.left, r.top - b.top, r.width, r.height))), S = el.style; P.kind = kind;
    el.dataset.ink = L.mode; el.dataset.glass = kind; el.toggleAttribute('data-clear', kind === 'optic' && (L.mode === 'light' ? L.hi > 0.3 : L.lo < 0.1)); S.setProperty('--ink', L.ink); S.setProperty('--quiet', L.quiet); S.setProperty('--bad', L.red); P.radius = P.round ?? Math.min(P.p.radius, P.size[0] / 2, P.size[1] / 2); S.borderRadius = P.band ? '50%' : `${P.radius}px`;
    const night = L.mode === 'light', base = P.p.page ? this.paper().join() : night ? '24,25,26' : '250,250,249';
    if (kind === 'optic') { S.background = S.backdropFilter = S.boxShadow = ''; return; }
    S.backdropFilter = kind === 'css' ? `blur(${P.p.frost + 6}px) saturate(${P.p.saturation}%)` : 'none'; S.background = `rgba(${base},${kind === 'css' ? Math.min(0.95, L.css + 0.06) : 1})`; S.boxShadow = `inset 0 0 0 ${kind === 'solid' ? 1.5 : 1}px ${kind === 'solid' ? L.ink : night ? 'rgba(255,255,255,.3)' : 'rgba(255,255,255,.9)'}, 0 8px 26px rgba(0,0,0,.16)`;
  }
  touch() { if (this.raf || this.dead) return; this.raf = requestAnimationFrame(() => { this.raf = 0; this.paint(); }); }
  // light and pressure take a moment to come and go; while they do, and only then, one frame asks for the next
  go() { if (this.busyGo) return; this.busyGo = true; let t0 = performance.now(); const step = () => { const t = performance.now(), k = still() ? 1 : 1 - Math.exp(-(t - t0) / 55); t0 = t; const A = this.over ? 1 : 0, B = this.down ? 1 : 0; this.live += (A - this.live) * k; this.press += (B * (still() ? 0 : 1) - this.press) * k; const born = !still() && [...this.panels.values()].some((P) => t - P.born < 230), on = born || this.moving > 0 || Math.abs(A - this.live) > 0.01 || Math.abs(B * (still() ? 0 : 1) - this.press) > 0.01; if (this.moving > 0 || born) this.fresh = true; if (!on) { this.live = A; this.press = still() ? 0 : B; } this.touch(); if (on && !this.dead) requestAnimationFrame(step); else this.busyGo = false; }; step(); }
  paint() {
    const t0 = performance.now(), b = this.stage.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1), list = []; if (!b.width) return; this.frames++;
    for (const P of this.panels.values()) { if (P.kind !== 'optic' || P.el.hidden) continue; const r = P.el.getBoundingClientRect(); if (!r.width || r.right < b.left || r.bottom < b.top || r.left > b.right || r.top > b.bottom) continue; if (P.el.offsetWidth !== P.size[0] || P.el.offsetHeight !== P.size[1]) this.dress(P, b);
      const fade = P.fades ? +getComputedStyle(P.el).opacity : 1; if (fade <= 0.01) continue; const k = r.width / P.size[0]; list.push({ P, r: { x: r.left - b.left, y: r.top - b.top, w: r.width, h: r.height }, p: P.p, look: P.look, radius: P.radius * k, band: (P.band || 0) * k, live: this.over === P.el ? this.live : 0, press: this.over === P.el ? this.press : 0, form: (still() ? 1 : ease(Math.min(1, (t0 - P.born) / 220))) * fade }); }
    if (this.sh.ok) { const set = list.map((q) => `${q.r.x | 0},${q.r.y | 0},${q.r.w | 0},${q.r.h | 0}`).join(); if (this.fresh || set !== this.placed) { if (list.length) { this.sh.source(list, this.source(), dpr, b.width, this.paper()); this.uploads++; for (const q of list) q.P.s = q.s; } this.fresh = false; this.placed = set; } else for (const q of list) q.s = q.P.s; if (list.length || this.drawn) { const a = (this.params.angle * Math.PI) / 180; this.sh.draw(list, b.width, b.height, dpr, this.ptr, [Math.cos(a), Math.sin(a)], this.paper()); } this.drawn = list.length; }
    this.cpu = performance.now() - t0; this.onpaint?.(this.cpu);
  }
  destroy() { this.dead = true; this.off.abort(); this.ro.disconnect(); clearTimeout(this.rest); cancelAnimationFrame(this.raf); for (const el of [...this.panels.keys()]) this.remove(el); this.sh.gl?.getExtension('WEBGL_lose_context')?.loseContext(); this.cv.remove(); }
}
