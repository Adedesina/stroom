// gap.js: ink on clear glass has no outline. Only a word or icon that crosses a line of its own colour gets a narrow gap round it, in the colour of the
// floor that lies there, so it looks as if the line stops short of the letter. Looked at when the drawing is at rest, as reading pixels back is slow.
import { lum } from './ink.js';
const K = 2, cv = document.createElement('canvas'), g = cv.getContext('2d', { willReadFrequently: true, alpha: false });
const WHAT = 'h3, b, p, small, kbd, .tx, .now, .fl, .fi, .quiet, .t > span, .find, .sel, .n, span, svg, .rg, .mk-more, canvas, .old :is(button, label, li, em, select, input, a)';
const LUT = new Float32Array(256).map((_, i) => lum(i, i, i)), Y = (d, i) => 0.2126 * LUT[d[i]] + 0.7152 * LUT[d[i + 1]] + 0.0722 * LUT[d[i + 2]];
export class Gaps {
  constructor(stage, source, panels) { Object.assign(this, { stage, source, panels, stale: true, d: null }); this.mo = new MutationObserver(() => this.soon()); this.mo.observe(stage, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'data-clear'] }); this.roll = () => this.soon(); stage.addEventListener('scroll', this.roll, true); }
  soon() { if (this.raf || this.dead) return; this.raf = requestAnimationFrame(() => { this.raf = 0; this.run(); }); }
  // the drawing has changed and come to rest
  fresh() { this.stale = true; this.soon(); }
  read() { const s = this.source(), b = this.stage.getBoundingClientRect(); if (!s?.width || !b.width) return; cv.width = this.w = Math.round(b.width / K); cv.height = this.h = Math.round(b.height / K); g.drawImage(s, 0, 0, this.w, this.h); this.d = g.getImageData(0, 0, this.w, this.h).data; this.stale = false; this.reads = (this.reads || 0) + 1; }
  // the colour of the gap, or nothing where the ink reads as it is
  under(r, b, white) {
    const { d, w, h } = this, x0 = Math.max(0, Math.floor((r.left - b.left - 3) / K)), y0 = Math.max(0, Math.floor((r.top - b.top - 3) / K)), x1 = Math.min(w, Math.ceil((r.right - b.left + 3) / K)), y1 = Math.min(h, Math.ceil((r.bottom - b.top + 3) / K)), I = white ? 1.05 : 0.054; let n = 0, good = 0, R = 0, G = 0, B = 0;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = (y * w + x) * 4, l = Y(d, i) + 0.05, c = white ? I / l : l / I; n++; if (c >= 7) { good++; R += d[i]; G += d[i + 1]; B += d[i + 2]; } }
    if (!n || (n - good) / n < 0.01) return null; return good / n > 0.2 ? `rgb(${Math.round(R / good)}, ${Math.round(G / good)}, ${Math.round(B / good)})` : white ? '#161716' : '#f4f3f0';
  }
  run() {
    if (this.dead) return; if (this.stale || !this.d) this.read(); if (!this.d) return; const b = this.stage.getBoundingClientRect(), L = [];
    for (const p of this.panels()) { const clear = p.hasAttribute('data-clear'), white = p.dataset.ink === 'light'; for (const e of p.querySelectorAll(WHAT)) { if (e.closest('.tip')) continue; const r = clear ? e.getBoundingClientRect() : null; L.push([e, r && r.width ? this.under(r, b, white) : null]); } }
    for (const [e, c] of L) { if (e._gap === c) continue; e._gap = c; if (e.tagName === 'CANVAS') e._recase?.(c); else { e.toggleAttribute('data-gap', !!c); c ? e.style.setProperty('--casing', c) : e.style.removeProperty('--casing'); } }
  }
  destroy() { this.dead = true; this.mo.disconnect(); this.stage.removeEventListener('scroll', this.roll, true); cancelAnimationFrame(this.raf); }
}
