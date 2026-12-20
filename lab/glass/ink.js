// ink.js: what stands behind a panel, which ink reads on it, and how much veil the glass needs so that it does.
//
// The scene is drawn small (about one sample for every 14 px, so fine lines average out the way the blur averages them) and read back
// once, after the drawing has come to rest. It is never read during a drag: a read-back makes the GPU wait.
const W = 112, H = 70, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
const g = cv.getContext('2d', { willReadFrequently: false }); g.imageSmoothingQuality = 'high';
const mid = document.createElement('canvas'), mg = mid.getContext('2d');
const lin = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
export const lum = (r, gr, b) => 0.2126 * lin(r) + 0.7152 * lin(gr) + 0.0722 * lin(b);
export const ratio = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
export const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));

// two kinds of ink, each with its quiet companion; both must pass
export const INKS = {
  dark: { ink: '#111211', quiet: '#42433f', tint: null },
  light: { ink: '#ffffff', quiet: '#d4d4cf', tint: '#1a1b1a' },
};
let data = null, boxW = 1, boxH = 1;
export function sample(source, w, h) {
  if (!source.width || !source.height) return;
  // halved in steps, so that a thin black wall counts for what it covers and is not skipped
  let sw = source.width, sh = source.height, from = source;
  mid.width = Math.ceil(sw / 4); mid.height = Math.ceil(sh / 4); mg.imageSmoothingQuality = 'high'; mg.drawImage(from, 0, 0, mid.width, mid.height); from = mid;
  g.clearRect(0, 0, W, H); g.drawImage(from, 0, 0, W, H); data = g.getImageData(0, 0, W, H).data; boxW = w; boxH = h;
}
// the colours behind a rectangle, about the darkest and the lightest, and the mean, in 0..255 channels
export function behind(x, y, w, h) {
  if (!data) return null;
  const i0 = Math.max(0, Math.floor((x / boxW) * W)), i1 = Math.min(W - 1, Math.ceil(((x + w) / boxW) * W)), j0 = Math.max(0, Math.floor((y / boxH) * H)), j1 = Math.min(H - 1, Math.ceil(((y + h) / boxH) * H)), px = [];
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const k = (j * W + i) * 4; px.push([data[k], data[k + 1], data[k + 2]]); }
  if (!px.length) return null; px.sort((a, b) => lum(...a) - lum(...b)); const n = px.length, at = (f) => px[Math.min(n - 1, Math.floor(n * f))];
  return { lo: at(0.015), hi: at(0.985), mean: [0, 1, 2].map((c) => px.reduce((s, p) => s + p[c], 0) / n) };
}
const through = (c, p) => { const l = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; return c.map((v) => Math.max(0, Math.min(255, (l + (v - l) * (p.saturation / 100)) * (p.brightness / 100)))); };
const over = (c, t, a) => c.map((v, i) => v + (t[i] - v) * a);

// p: the glass. role: 'text' needs 4.5 : 1 for its quiet ink too, 'icon' needs 3 : 1. was: the ink it has now, so it does not flicker.
export function choose(b, p, role = 'text', was = null) {
  let mode = p.mode;
  if (mode === 'auto') { const m = over(through(b.mean, p), rgb(p.tint), p.opacity / 100), l = lum(...b.mean), edge = was === 'light' ? 0.3 : 0.2; void m; mode = l < edge ? 'light' : 'dark'; }
  const I = INKS[mode], tint = rgb(mode === 'light' ? I.tint : p.tint), inks = role === 'icon' ? [[I.ink, 4.5]] : [[I.ink, 4.5], [I.quiet, 4.5]];
  const worst = (a) => { let w = Infinity; for (const c of [b.lo, b.hi]) { const s = lum(...over(through(c, p), tint, a)); for (const [ink, need] of inks) w = Math.min(w, ratio(s, lum(...rgb(ink))) / need); } return w; };
  let a = p.opacity / 100; const asked = a; if (p.guard) while (worst(a) < 1.04 && a < 0.96) a += 0.02;
  return { mode, ink: I.ink, quiet: I.quiet, tint, opacity: Math.min(1, a), asked, scatter: 1 + Math.max(0, a - asked) * 3, contrast: worst(a) * 4.5 };
}
