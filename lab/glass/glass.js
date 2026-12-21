// glass.js: the one interface to the material. A stage has a drawing (a canvas) and panels over it; each panel can be shown as
//   'css'       A  the browser's backdrop filter, a tint and painted highlights
//   'displace'  B  the same with an SVG displacement map, so the edge bends (Chromium only)
//   'shader'    C  WebGL: the drawing as a texture, a lens at the edge (needs the drawing to be a canvas)
//   'solid'        no transparency at all: for people who ask for that, and the last fallback
// A panel may never lie on another one, so glass is never seen through glass. What opens inside a panel uses .veil (lab.css), which is paint.
import { ShaderGlass } from './shader.js';
import { lens, unlens, canDisplace } from './displace.js';
import { sample, behind, choose } from './ink.js';

export const calm = matchMedia('(prefers-reduced-motion: reduce)'), plain = matchMedia('(prefers-reduced-transparency: reduce)'), strong = matchMedia('(prefers-contrast: more)');
export const IMPLS = { css: ['A', 'CSS'], displace: ['B', 'Displacement'], shader: ['C', 'Shader'], solid: ['', 'Solid'] };
export const force = { solid: false, calm: false };      // the lab's own switches, to try these settings without changing the computer's

export class Glass {
  // source(): the canvas that is behind everything
  constructor(stage, source, { impl = 'shader', params, samplesBehind = true } = {}) {
    this.stage = stage; this.source = source; this.impl = impl; this.params = params; this.panels = new Map(); this.ptr = { x: -999, y: -999 }; this.frames = 0; this.samples = samplesBehind;
    this.cv = document.createElement('canvas'); this.cv.className = 'gl-canvas'; this.cv.setAttribute('aria-hidden', 'true'); source().after(this.cv);
    this.ro = new ResizeObserver((es) => { for (const e of es) this.panels.get(e.target) && (this.panels.get(e.target).sized = false); this.touch(); }); this.ro.observe(stage);
    const move = (e) => { const r = stage.getBoundingClientRect(); this.ptr = { x: e.clientX - r.left, y: e.clientY - r.top }; const on = e.target.closest?.('.gl'); if (on !== this.over) { this.over = on; this.touch(); } else if (on) this.touch(); if (on && this.panels.has(on)) { const q = on.getBoundingClientRect(); on.style.setProperty('--gx', `${e.clientX - q.left}px`); on.style.setProperty('--gy', `${e.clientY - q.top}px`); } };
    this.off = new AbortController(); const s = { signal: this.off.signal }; stage.addEventListener('pointermove', move, { ...s, passive: true }); stage.addEventListener('pointerleave', () => { this.over = null; this.touch(); }, s);
    // while a panel is moved by a CSS transition, its glass has to be drawn where it is now
    let n = 0; const run = () => { if (n <= 0) return; this.touch(); requestAnimationFrame(run); }; for (const [a, d] of [['transitionrun', 1], ['transitionend', -1], ['transitioncancel', -1]]) stage.addEventListener(a, (e) => { if (!/transform|width|height|left|top|opacity/.test(e.propertyName)) return; const was = n; n = Math.max(0, n + d); if (!was && n) run(); else this.touch(); }, s);
    for (const q of [plain, strong]) q.addEventListener('change', () => this.refresh(), s);
  }
  // what a panel is really drawn with, after what the browser can do and what the person asked for
  kind(P) { const k = P.impl || this.impl; if (force.solid || plain.matches || strong.matches) return 'solid'; if (k === 'shader') { this.sh ||= this.start(); if (!this.sh.ok) return canDisplace() ? 'displace' : 'css'; } if (k === 'displace' && !canDisplace()) return 'css'; return k; }
  start() { try { const s = new ShaderGlass(this.cv); s.measure = this.measure; s.onback = () => { this.changed(); }; if (s.ok) s.source(this.source()); return s; } catch (e) { console.warn('Shader glass is not available:', e.message); return { ok: false }; } }
  add(el, o = {}) {
    if (this.panels.has(el)) { Object.assign(this.panels.get(el), o); this.refresh(); return el; } el.classList.add('gl'); const bg = document.createElement('i'), rim = document.createElement('i'); bg.className = 'gl-bg'; rim.className = 'gl-rim'; for (const x of [bg, rim]) x.setAttribute('aria-hidden', 'true'); el.prepend(bg, rim);
    this.panels.set(el, { el, bg, rim, role: 'text', ...o }); this.ro.observe(el); this.adapt(); this.touch(); return el;
  }
  remove(el) { const P = this.panels.get(el); if (!P) return; this.ro.unobserve(el); unlens(el); P.bg.remove(); P.rim.remove(); el.classList.remove('gl'); this.panels.delete(el); this.touch(); }
  set(params) { this.params = params; this.refresh(); }
  use(impl) { this.impl = impl; this.refresh(); }
  refresh() { for (const P of this.panels.values()) P.sized = false; this.adapt(); this.touch(); }
  // the drawing has new pixels. The ink is looked at again once it has come to rest
  changed() { this.fresh = true; this.touch(); clearTimeout(this.rest); this.rest = setTimeout(() => this.adapt(true), 110); }
  adapt(look = true) {
    const b = this.stage.getBoundingClientRect(); if (!b.width) return; const cv = this.source(); if (look) { sample(cv, b.width, b.height); this.reads = (this.reads || 0) + 1; }
    for (const P of this.panels.values()) { const r = P.el.getBoundingClientRect(); if (!r.width) continue; const q = behind(r.left - b.left, r.top - b.top, r.width, r.height); if (!q) continue; const L = choose(q, this.of(P), P.role, P.look?.mode); P.look = L; P.el.dataset.ink = L.mode; P.el.style.setProperty('--ink', L.ink); P.el.style.setProperty('--quiet', L.quiet); P.sized = false; }
    this.touch(); this.onadapt?.();
  }
  // a larger panel is thicker glass: it scatters more and bends no more, so a page of furniture is calmer than a bar of icons
  of(P) { const p = P.params ? { ...this.params, ...P.params } : this.params; if (!p.grow) return p; const s = Math.max(0, Math.min(1, (Math.min(P.el.offsetWidth, P.el.offsetHeight) - 60) / 130)); return s ? { ...p, blur: p.blur * (1 + 1.5 * s), opacity: p.opacity + (100 - p.opacity) * 0.14 * s } : p; }
  touch() { if (this.raf || this.dead) return; this.raf = requestAnimationFrame(() => { this.raf = 0; this.paint(); }); }
  paint() {
    const b = this.stage.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1), quads = []; if (!b.width) return; this.frames++; const t0 = performance.now();
    for (const P of this.panels.values()) {
      const r = P.el.getBoundingClientRect(), p0 = this.of(P), kind = this.kind(P); if (!r.width || !P.look || P.el.hidden) continue;
      const p = P.look.scatter > 1 ? { ...p0, blur: Math.min(60, p0.blur * P.look.scatter) } : p0;      // where it has to be denser it also scatters more
      const radius = P.radius != null ? P.radius : Math.min(p.radius, P.el.offsetHeight / 2, P.el.offsetWidth / 2);
      if (!P.sized || P.kind !== kind) { this.dress(P, p, kind, radius); P.sized = true; P.kind = kind; }
      if (kind === 'shader') { const s = r.width / (P.el.offsetWidth || 1); quads.push({ r: { x: r.left - b.left, y: r.top - b.top, w: r.width, h: r.height }, p, look: P.look, radius: radius * s, live: this.over === P.el, fade: +getComputedStyle(P.el).opacity }); }
    }
    if (this.sh?.ok) { if (quads.length) { const half = dpr > 1 && quads.every((q) => q.p.blur >= 3); if (this.fresh || half !== this.halved) { this.sh.source(this.source(), half); this.fresh = false; this.halved = half; } this.sh.draw(quads, b.width, b.height, dpr, this.ptr); this.blank = false; } else if (!this.blank) { this.sh.draw([], b.width, b.height, dpr, this.ptr); this.blank = true; } }
    this.cv.hidden = !quads.length; this.cpu = performance.now() - t0;
  }
  // the parts that are CSS: everything for A and B, only the shadow and the corner for C
  dress(P, p, kind, radius) {
    const { el, bg, rim, look: L } = P, s = bg.style, a = L.opacity, night = L.mode === 'light', sh = p.shadow / 100, hi = p.highlight / 100; el.dataset.glass = kind; el.style.borderRadius = `${radius}px`; el.style.setProperty('--dur', `${force.calm || calm.matches ? 0 : p.duration}ms`);
    el.style.boxShadow = kind === 'solid' ? `0 0 0 1px ${night ? 'rgba(255,255,255,.35)' : 'rgba(17,18,17,.4)'}, 0 8px 24px rgba(0,0,0,${0.16 * sh})` : `0 0 0 .5px rgba(0,0,0,${night ? 0.45 : 0.1}), 0 ${(1 + 2 * sh).toFixed(1)}px ${(3 + 4 * sh).toFixed(1)}px rgba(0,0,0,${(0.1 * sh).toFixed(3)}), 0 ${(14 * sh).toFixed(1)}px ${(44 * sh + 6).toFixed(1)}px rgba(0,0,0,${((night ? 0.5 : 0.26) * sh).toFixed(3)})`;
    if (kind === 'shader') { s.background = 'none'; s.backdropFilter = s.webkitBackdropFilter = 'none'; rim.style.display = 'none'; return; }
    if (kind === 'solid') { s.background = `rgb(${L.tint})`; s.backdropFilter = s.webkitBackdropFilter = 'none'; rim.style.display = 'none'; return; }
    const bend = kind === 'displace' ? lens(el, Math.round(el.offsetWidth), Math.round(el.offsetHeight), radius, p) : '', f = `blur(${p.blur}px) saturate(${p.saturation}%) brightness(${p.brightness}%) ${bend}`.trim();      // the map comes last: Chromium drops a blur that follows url()
    s.backdropFilter = f; s.webkitBackdropFilter = bend ? '' : f; s.background = `radial-gradient(150px circle at var(--gx, -999px) var(--gy, -999px), rgba(255,255,255,${0.16 * hi}), transparent), linear-gradient(150deg, rgba(255,255,255,${(night ? 0.1 : 0.26) * hi}) 0%, rgba(255,255,255,0) 38%), rgba(${L.tint.map(Math.round)},${a})`;
    const k = p.reflection / 100, w = Math.max(0, p.edge) * 0.8, up = night ? 0.45 : 0.95; rim.style.display = ''; rim.style.background = `linear-gradient(146deg, rgba(255,255,255,${up * hi}) 0%, rgba(255,255,255,${0.18 * hi}) 34%, rgba(255,255,255,${0.1 * hi}) 62%, rgba(255,255,255,${0.62 * up * hi}) 100%)`;
    s.boxShadow = `inset 0 0 ${w}px rgba(255,255,255,${(night ? 0.1 : 0.42) * k}), inset 0 ${w / 4}px ${w / 2}px rgba(255,255,255,${(night ? 0.08 : 0.3) * k}), inset 0 -${w / 5}px ${w / 2}px rgba(17,18,17,${0.07 * k})`;
  }
  destroy() { this.dead = true; this.off.abort(); this.ro.disconnect(); clearTimeout(this.rest); cancelAnimationFrame(this.raf); for (const el of [...this.panels.keys()]) this.remove(el); this.sh?.gl?.getExtension('WEBGL_lose_context')?.loseContext(); this.cv.remove(); }
}
