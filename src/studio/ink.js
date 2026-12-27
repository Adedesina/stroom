// ink.js: which ink the interface uses, and the range of light the glass must keep behind it.
//
// The owner's choice (20 December 2026): the glass is clear; ink on it is black in light mode and white in dark mode.
//
// One ink for the whole interface, not one for each panel: with a choice for each, some tools turned dark over a wall while their neighbours
// stayed light. The glass makes every pixel behind ink fall in a range on which that ink is known to read, so one choice is enough.
const W = 96, H = 60, cv = document.createElement('canvas'), g = cv.getContext('2d', { willReadFrequently: true, alpha: false }), mid = document.createElement('canvas'), mg = mid.getContext('2d', { alpha: false });
cv.width = W; cv.height = H; let data = null, bw = 1, bh = 1;
const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }, enc = (v) => Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055));
export const lum = (r, b, c) => 0.2126 * lin(r) + 0.7152 * lin(b) + 0.0722 * lin(c); const hex = (h) => lum(...[1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)));
export const INKS = { dark: { ink: '#0f100f', quiet: '#3a3b37', red: '#8f1d10' }, light: { ink: '#ffffff', quiet: '#ffffff', red: '#ffffff' } };
const NEED = 4.5 * 1.025;      // a little over, for rounding to 8 bits
// role 'text': the quiet ink must read too. role 'icon': only the ink itself is used there
export function range(mode, role) {
  const I = INKS[mode], a = role === 'icon' ? hex(I.ink) : mode === 'dark' ? Math.max(hex(I.quiet), hex(I.red)) : Math.min(hex(I.quiet), hex(I.red));
  return mode === 'dark' ? { lo: NEED * (a + 0.05) - 0.05, hi: 1 } : { lo: 0.018, hi: (a + 0.05) / NEED - 0.05 - 0.012 };      // what is left out leaves room for the light under the pointer
}
export function sample(src, w, h, under = [255, 255, 255]) {
  if (!src.width) return; mid.width = Math.ceil(src.width / 5); mid.height = Math.ceil(src.height / 5); mg.fillStyle = `rgb(${under.slice(0, 3).map(Math.round).join()})`; mg.fillRect(0, 0, mid.width, mid.height); mg.imageSmoothingQuality = 'medium'; mg.drawImage(src, 0, 0, mid.width, mid.height); g.imageSmoothingQuality = 'medium'; g.drawImage(mid, 0, 0, W, H); data = g.getImageData(0, 0, W, H).data; bw = w; bh = h;
}
const at = (i, j) => { const k = (j * W + i) * 4; return lum(data[k], data[k + 1], data[k + 2]); };
export function mood(mode, was) { if (mode !== 'auto') return mode; if (!data) return was || 'dark'; let s = 0, n = 0; for (let j = 0; j < H; j += 2) for (let i = 0; i < W; i += 2) { s += at(i, j); n++; } s /= n; return s < (was === 'light' ? 0.2 : 0.13) ? 'light' : 'dark'; }
// how much goes on behind a panel, 0 to 1: the shadow is stronger there, and weaker over plain paper
export function busy(x, y, w, h) { if (!data) return 0.5; const a = Math.max(0, Math.floor((x / bw) * W)), b = Math.min(W - 1, Math.ceil(((x + w) / bw) * W)), c = Math.max(0, Math.floor((y / bh) * H)), d = Math.min(H - 1, Math.ceil(((y + h) / bh) * H)); let s = 0, q = 0, n = 0; for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) { const v = Math.sqrt(at(i, j)); s += v; q += v * v; n++; } if (!n) return 0.5; return Math.min(1, Math.sqrt(Math.max(0, q / n - (s / n) ** 2)) * 5); }
export function look(mode, role, veil, b) { const R = range(mode, role), v = veil / 100, lo = mode === 'dark' ? R.lo * v : R.lo, hi = mode === 'dark' ? 1 : 1 - (1 - R.hi) * v, I = INKS[mode], worst = role === 'icon' ? hex(I.ink) : mode === 'dark' ? Math.max(hex(I.quiet), hex(I.red)) : Math.min(hex(I.quiet), hex(I.red)), L = mode === 'dark' ? lo : hi + 0.012; return { mode, lo, hi, busy: b, ink: I.ink, quiet: I.quiet, red: I.red, contrast: (Math.max(L, worst) + 0.05) / (Math.min(L, worst) + 0.05), css: enc(mode === 'dark' ? lo : 1 - hi) / 255 }; }
