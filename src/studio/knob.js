// knob.js: a knob and a fader. Both know the rules: bad(v) says which values will not work, and the ring shows them before they are chosen.
//   drag up or right     more        Shift           finer
//   wheel, arrow keys    one notch   double-click    type the number        Command-click   back to where it started
// A jog (jog: true) is large and is turned round its middle, as a real one is.
import { h, clamp } from './dom.js';
import { force, calm } from './prefs.js';
import { drawCap } from './cap.js';
import { tick } from './sound.js';
import { finger } from '../finger.js';
import { fmtIn, asTyped } from '../units.js';
const still = () => force.calm || calm.matches, TAU = Math.PI * 2, RED = (d) => (d ? '#ff7a66' : '#c2301d');
class Control {
  constructor(o) {
    Object.assign(this, { min: 0, max: 100, step: 1, marks: [], format: (v) => `${v}`, parse: parseFloat, wrap: false, oninput() {}, onchange() {} }, o); this.v = this.first = this.at(o.value ?? this.min); this.raw = this.v; this.zones = [];
  }
  // sizes: a list of the only values there are (the depths that boards are sawn to). Then it stops at those, and a notch is the next one
  at(v) { if (this.sizes?.length) return this.sizes.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a)); if (this.wrap) { const n = this.max - this.min; v = ((((v - this.min) % n) + n) % n) + this.min; } const q = Math.round((v - this.min) / this.step) * this.step + this.min; return +(this.wrap && q >= this.max ? this.min : clamp(q, this.min, this.max)).toFixed(4); }
  near(v) { const m = this.marks.find((k) => Math.abs((k.v ?? k) - v) < (this.pull ?? this.step * 1.5)); return m == null ? v : m.v ?? m; }
  by(n) { const L = this.sizes, i = L.indexOf(this.at(this.v)); return L[clamp(i + n, 0, L.length - 1)]; }
  // take a value from the hand or the keyboard
  take(v, done = false, exact = false) { const q = exact && !this.sizes?.length ? +clamp(v, this.min, this.max).toFixed(4) : this.at(v); this.lit = performance.now() + 900; if (q !== this.v) { tick(this.marks.some((m) => (m.v ?? m) === q) ? 1 : 0.5); this.v = q; this.tell(); this.oninput(q); } if (done) this.onchange(this.v); }
  set(v) { const q = this.at(v); if (this.held || (q === this.v && this.told)) return; this.v = this.raw = q; this.tell(); }
  tell() { this.told = true; const e = this.el, t = this.off && this.dash ? '–' : this.format(this.v), b = this.isBad(this.v); e.setAttribute('aria-valuenow', this.v); e.setAttribute('aria-valuetext', `${t}${b ? `, ${b === true ? 'does not fit' : b}` : ''}`); if (this.out && !this.field) this.out.textContent = t; e.classList.toggle('bad', !!b); this.go(); }
  isBad(v) { return this.bad ? this.bad(v) : false; }
  // how bad a value is, 0 to 1. The band on the ring is as thick as that
  hurt(v) { return this.sev ? this.sev(v) : this.isBad(v) ? 1 : 0; }
  // which stretches will not work. Asked for when the thing it is about has changed, never while the hand turns
  map() { this.zones = []; if (!(this.bad || this.sev) || this.off) return this.go(); const n = Math.min(180, Math.round((this.max - this.min) / this.step)), s = (this.max - this.min) / n; let a = null, z = 0; const end = (to) => { if (a != null) this.zones.push([Math.max(this.min, a - s / 2), Math.min(this.max, to), z]); a = null; }; for (let i = 0; i <= n; i++) { const x = this.min + i * s, b = Math.round(this.hurt(this.at(x)) * 8) / 8; if (a != null && b !== z) end(x - s / 2); if (b && a == null) { a = x; z = b; } } end(this.max); this.tell(); }
  disable(v) { const was = !!this.off; this.off = v; if (this.dash && was !== !!v) this.tell(); this.el.setAttribute('aria-disabled', `${v}`); this.el.classList.toggle('off', v); this.go(); }
  wire(grab) {
    const e = this.el; grab.addEventListener('pointerdown', (ev) => { if (ev.button || this.off || this.field) return; ev.preventDefault(); e.focus({ preventScroll: true }); if (ev.metaKey || ev.ctrlKey) return this.take(this.first, true); grab.setPointerCapture(ev.pointerId); this.held = true; this.was = this.raw = this.v; this.start?.(ev); e.classList.add('held'); this.onhold?.(true); this.go(); });
    grab.addEventListener('pointermove', (ev) => { if (!this.held) return; this.raw = this.pullTo(ev); if (!this.wrap) this.raw = clamp(this.raw, this.min, this.max); this.take(ev.shiftKey ? this.raw : this.near(this.raw)); this.go(); });
    const end = () => { if (!this.held) return; this.held = false; this.raw = this.v; e.classList.remove('held'); this.onhold?.(false); this.onchange(this.v); this.go(); }; for (const k of ['pointerup', 'pointercancel', 'lostpointercapture']) grab.addEventListener(k, end);
    let rest = 0, sum = 0; e.addEventListener('wheel', (ev) => { if (this.off) return; ev.preventDefault(); ev.stopPropagation(); sum += Math.abs(ev.deltaY) >= Math.abs(ev.deltaX) ? -ev.deltaY : ev.deltaX; const n = Math.trunc(sum / 24); if (n) { sum -= n * 24; this.take(this.sizes?.length ? this.by(n) : this.v + n * (ev.shiftKey ? this.step : this.notch || this.step)); clearTimeout(rest); rest = setTimeout(() => this.onchange(this.v), 220); } }, { passive: false });
    e.addEventListener('focus', () => (this.done = false)); e.addEventListener('pointerdown', () => (this.done = false)); e.addEventListener('keydown', (ev) => { if (this.off || ev.target !== e) return; if (ev.key.startsWith('Arrow')) this.done = false; const n = this.notch || this.step, d = { ArrowUp: n, ArrowRight: n, ArrowDown: -n, ArrowLeft: -n, PageUp: n * 5, PageDown: -n * 5 }[ev.key]; const v = d ? this.sizes?.length ? this.by(Math.sign(d) * (ev.key.startsWith('Page') ? 5 : 1)) : this.v + (ev.shiftKey ? Math.sign(d) * this.step : d) : ev.key === 'Home' ? this.min : ev.key === 'End' ? this.max : null; if (v != null) { ev.preventDefault(); ev.stopPropagation(); this.take(v, true); } else if (ev.key === 'Enter') { ev.preventDefault(); ev.stopPropagation(); this.type(); } });
    e.addEventListener('dblclick', (ev) => { ev.preventDefault(); this.type(); }); this.out?.addEventListener('click', () => this.type());      // the number itself: one tap
  }
  // why a typed number was not taken, in words
  why(v) { const f = this.format, as = this.format === fmtIn || this.len ? asTyped() : ''; return Number.isFinite(v) ? `${this.label}: anything from ${f(this.min)} to ${f(this.max)}${this.also ? ` (${this.also(this.max)})` : ''}. Nothing has changed${as ? `.${as}` : ''}` : `${this.label}: type a number${this.like ? `, for example ${this.like}` : ''}. Nothing has changed`; }
  // a digit pressed while it has the keyboard starts its number
  typed(k) { if (this.done || !/^[0-9.−-]$/.test(k) || this.off || this.field || !this.out) return false; this.type(k); return true; }
  // Esc while it is held: back to where it was, and nothing is kept
  cancel() { if (!this.held) return; this.held = false; this.raw = this.was; this.el.classList.remove('held'); this.onhold?.(false); this.take(this.was); this.oncancel?.(); this.go(); }
  type(first = null) {
    if (this.off || this.field || !this.out) return; const i = (this.field = h('input', { class: 'kn-in', 'data-len': this.format === fmtIn || this.len ? 'in' : null, value: this.format(this.v), 'aria-label': `${this.label}, type a value`, spellcheck: 'false' })); this.out.replaceChildren(i); i.focus(); if (first == null) i.select(); else { i.value = first; i.dispatchEvent(new Event('input', { bubbles: true })); } const shut = (back) => { if (!this.field) return; this.field = null; i.remove(); this.tell(); if (back) this.el.focus({ preventScroll: true }); };
    i.addEventListener('pointerdown', (e) => e.stopPropagation()); i.addEventListener('blur', () => { const v = finger.on && this.field ? this.parse(i.value) : NaN; shut(false); if (v >= this.min - 1e-6 && v <= this.max + 1e-6 && this.at(v) !== this.v) this.take(v, true); }); i.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') shut(true); if (e.key === 'Enter') { const v = this.parse(i.value); if (!Number.isFinite(v) || v < this.min - 1e-6 || v > this.max + 1e-6) { i.classList.remove('no'); void i.offsetWidth; i.classList.add('no'); i.setAttribute('aria-invalid', 'true'); i.select(); this.onrefuse?.(this.why(v)); return; } shut(true); this.done = true; this.take(v, true, this.exact); this.ontyped?.(); } });      // a number was given: the next digit is a shortcut again (1, 2, 3), until the knob is taken up anew
  }
  go() { if (this.raf) return; this.last = 0; this.raf = requestAnimationFrame((t) => this.run(t)); }
  run(t) { this.raf = 0; if (!this.el.isConnected) return; const dt = this.last ? Math.min(40, t - this.last) : 16; this.last = t; if (this.frame(dt)) this.raf = requestAnimationFrame((n) => this.run(n)); }
}
export class Knob extends Control {
  constructor(o) {
    super(o); this.size = o.size || (this.jog ? 90 : 58); this.box = this.size + (this.jog ? 34 : 28); this.cv = h('canvas', { 'aria-hidden': 'true' }); this.out = h('span', { class: 'kn-v', title: 'Click to type it' });
    this.el = h('div', { class: `kn${this.jog ? ' jog' : ''}`, role: 'slider', tabindex: 0, 'aria-label': this.label, 'aria-valuemin': this.min, 'aria-valuemax': this.max }, h('span', { class: 'kn-l' }, this.label), this.cv, this.out); this.cv.style.width = this.cv.style.height = `${this.box}px`; this.wire(this.cv); this.th = this.to(); this.w = 0; this.dip = 0; this.b = 0; this.gw = 0; this.lit = 0; for (const k of ['focus', 'blur']) this.el.addEventListener(k, () => this.go()); this.tell();
  }
  angle(v) { const u = (v - this.min) / (this.max - this.min); return this.wrap ? u * TAU + (this.turn0 || 0) : (-0.75 + 1.5 * u) * Math.PI; }
  // while it is held the body leans a little towards the next notch before it falls into it
  to() { const a = this.angle(this.v); if (!this.held) return a; const n = this.angle(this.min + this.step) - this.angle(this.min), lean = clamp((this.raw - this.v) / this.step, -1.5, 1.5); return a + lean * Math.min(n, 0.12) * 0.35; }
  start(ev) { this.p0 = this.where(ev); this.v0 = this.v; this.acc = 0; }
  // per: what one pixel is worth to begin with. The farther it is pulled the more each one counts, so that a small pull is fine and a long one still reaches
  far(d) { return Math.sign(d) * (Math.abs(d) + (d * d) / 120) * this.per; }
  where(ev) { const r = this.cv.getBoundingClientRect(), x = ev.clientX - r.left - r.width / 2, y = ev.clientY - r.top - r.height / 2; return { x: ev.clientX, y: ev.clientY, a: Math.atan2(x, -y), r: Math.hypot(x, y) }; }
  pullTo(ev) { const q = this.where(ev), p = this.p0; this.p0 = q; const n = this.max - this.min, k = ev.shiftKey ? 0.18 : 1; if (this.jog) { let d = q.a - p.a; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return this.raw + (q.r < 9 ? 0 : (d / (this.wrap ? TAU : 1.5 * Math.PI)) * n * k); } if (this.per) { this.acc += ((q.x - p.x) - (q.y - p.y)) * k; return this.v0 + this.far(this.acc); } return this.raw + (((q.x - p.x) - (q.y - p.y)) / 170) * n * k; }
  frame(dt) {
    const to = this.to(); let d = to - this.th; if (this.wrap) d = ((((d + Math.PI) % TAU) + TAU) % TAU) - Math.PI; const bad = this.isBad(this.v) ? 1 : 0, dip = this.held ? 1 : 0, now = performance.now(), live = !this.off && (this.held || now < this.lit || this.el.matches(':focus-visible')) ? 1 : 0;
    if (still()) { this.th = to; this.w = 0; this.b = bad; this.dip = dip; this.gw = live; } else { for (let i = 0; i < 4; i++) { const s = dt / 4000; this.w += ((this.held ? 2600 : 900) * d - (this.held ? 88 : 44) * this.w) * s; this.th += this.w * s; d -= this.w * s; } const k = 1 - Math.exp(-dt / 45); this.b += (bad - this.b) * k; this.dip += (dip - this.dip) * k; this.gw += (live - this.gw) * (1 - Math.exp(-dt / (live ? 60 : 260))); }
    this.paint(); const on = Math.abs(d) > 0.0006 || Math.abs(this.w) > 0.01 || Math.abs(bad - this.b) > 0.01 || Math.abs(dip - this.dip) > 0.01 || Math.abs(live - this.gw) > 0.01 || now < this.lit; if (!on) { this.th = to; this.w = 0; this.b = bad; this.dip = dip; this.gw = live; this.paint(); } return on;
  }
  paint() {
    const B = this.box, d = Math.min(3, devicePixelRatio || 1), c = this.cv, dark = this.dark?.() ?? false; if (c.width !== Math.round(B * d)) c.width = c.height = Math.round(B * d); const g = c.getContext('2d'), m = B / 2, R = this.size / 2 + (this.jog ? 11 : 8), ink = dark ? '#fff' : '#111211'; g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, B, B); g.globalAlpha = this.off ? 0.45 : 1;
    const arc = (a, b, w, s, al = 1, r = R) => { g.globalAlpha = al * (this.off ? 0.45 : 1); g.strokeStyle = s; g.lineWidth = w; g.beginPath(); g.arc(m, m, r, a - Math.PI / 2, b - Math.PI / 2); g.stroke(); }, A = (v) => this.angle(v); g.lineCap = 'butt';
    // the ring: thin where any value will do, and a red band where it will not
    if (this.day) { arc(0, TAU, 1.1, ink, 0.32); arc(A(this.day[0]), A(this.day[1]), 3, ink, 1); } else if (this.wrap) arc(0, TAU, 1.3, ink, 0.4); else { arc(A(this.min), A(this.max), 1.3, ink, 0.4); g.lineCap = 'butt'; const to = Math.max(A(this.min), Math.min(A(this.max), this.th)); arc(A(this.min), to, 2.4, ink, 1); if (this.gw > 0.01 && dark) { g.save(); g.shadowColor = `rgba(255, 255, 255, ${0.95 * this.gw})`; g.shadowBlur = 7; g.lineCap = 'round'; arc(A(this.min), to, 2.4, '#ffffff', this.gw); g.restore(); } }
    if (!this.off) for (const [a, b, z] of this.zones) arc(A(a), A(b), 1.6 + 3 * z, RED(dark), 1);
    for (const k of this.marks) { if ((k.v ?? k) < this.min || (k.v ?? k) > this.max) continue; const a = A(k.v ?? k), s = Math.sin(a), q = -Math.cos(a), l = k.big ? 6 : 4; g.globalAlpha = this.off ? 0.3 : 0.85; g.strokeStyle = ink; g.lineWidth = k.big ? 1.6 : 1.1; g.beginPath(); g.moveTo(m + s * (R + 2), m + q * (R + 2)); g.lineTo(m + s * (R + 2 + l), m + q * (R + 2 + l)); g.stroke(); if (k.t) { g.fillStyle = ink; g.font = '600 9px "Helvetica Neue", Helvetica, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(k.t, m + s * (R + 12), m + q * (R + 12)); } }
    g.globalAlpha = this.off ? 0.5 : 1; drawCap(g, m, m, this.size - this.dip * 0.8, this.th, { jog: this.jog, dark, bad: this.b, dip: this.dip, glow: this.gw, dpr: d, lamp: this.lamp?.() }); g.globalAlpha = 1;
  }
}
// a fader: a cap in a slot. Its height is the height of the thing it sets, so it can stand beside a drawing of it
export class Fader extends Control {
  constructor(o) { super(o); this.len = o.len || 84; this.cap = h('span', { class: 'fd-c' }); this.band = h('span', { class: 'fd-b' }); this.slot = h('span', { class: 'fd-s' }, this.band, this.cap); this.slot.style.height = `${this.len}px`; this.out = o.quiet ? null : h('span', { class: 'kn-v' }); this.el = h('div', { class: 'fd', role: 'slider', tabindex: 0, 'aria-orientation': 'vertical', 'aria-label': this.label, 'aria-valuemin': this.min, 'aria-valuemax': this.max }, this.slot, this.out); this.wire(this.slot); this.y = this.v; this.tell(); }
  start(ev) { this.p0 = ev.clientY; if (!ev.target.closest('.fd-c')) { const r = this.slot.getBoundingClientRect(); this.raw = this.min + (1 - (ev.clientY - r.top) / r.height) * (this.max - this.min); this.take(this.near(this.raw)); } }
  pullTo(ev) { const d = this.p0 - ev.clientY; this.p0 = ev.clientY; return this.raw + (d / this.len) * (this.max - this.min) * (ev.shiftKey ? 0.18 : 1); }
  frame(dt) { const d = this.v - this.y; this.y = still() || Math.abs(d) < (this.max - this.min) / 800 ? this.v : this.y + d * (1 - Math.exp(-dt / 32)); const u = (this.y - this.min) / (this.max - this.min); this.cap.style.transform = `translateY(${((1 - u) * this.len).toFixed(2)}px)`; this.onframe?.(this.y); return this.y !== this.v; }
}
