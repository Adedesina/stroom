// displace.js: implementation B. The browser's own backdrop filter, with an SVG displacement map in front of the blur.
//
// Same lens as the shader: a quarter circle over the optical edge. The map is painted at half size and only when a panel's size, radius or
// edge changes, because turning it into an image is the costly part (production's src/glass.js paints it full size on every resize step).
// Only Chromium accepts url() in backdrop-filter. Elsewhere the caller falls back to implementation A.
const NS = 'http://www.w3.org/2000/svg'; let defs = null, n = 0;
export const canDisplace = () => /Chrom(e|ium)\//.test(navigator.userAgent) && CSS.supports('backdrop-filter', 'url(#a) blur(1px)');
function home() { if (defs) return defs; const s = document.createElementNS(NS, 'svg'); s.setAttribute('aria-hidden', 'true'); s.style.cssText = 'position:absolute;width:0;height:0;pointer-events:none'; defs = document.createElementNS(NS, 'defs'); s.append(defs); document.body.append(s); return defs; }
const cv = document.createElement('canvas'), g = cv.getContext('2d', { willReadFrequently: true });
function map(w, h, rad, edge) {
  const W = Math.max(2, Math.round(w / 2)), H = Math.max(2, Math.round(h / 2)), k = w / W; cv.width = W; cv.height = H; const im = g.createImageData(W, H), D = im.data, hx = w / 2, hy = h / 2, small = Math.min(hx, hy), r = Math.min(rad, small), E = Math.min(edge, small * 0.92), ro = Math.min(Math.max(r, E * 1.25), small);
  for (let j = 0, i = 0; j < H; j++) for (let x = 0; x < W; x++, i += 4) {
    D[i] = D[i + 1] = D[i + 2] = 128; D[i + 3] = 255; if (!E) continue;
    const px = (x + 0.5) * k - hx, py = ((j + 0.5) * h) / H - hy, ax = Math.abs(px), ay = Math.abs(py); if (hx - ax > E && hy - ay > E && ax < hx - ro * 0.3 - E && ay < hy - ro * 0.3 - E) continue;
    const dist = (R) => { const u = ax - hx + R, v = ay - hy + R; return Math.min(Math.max(u, v), 0) + Math.hypot(Math.max(u, 0), Math.max(v, 0)) - R; }, d = -dist(r), t = Math.max(0, Math.min(1, 1 - Math.max(d, 0) / E)); if (!t) continue;
    const u = ax - hx + ro, v = ay - hy + ro; let nx, ny; if (u > 0 && v > 0) { const l = Math.hypot(u, v) || 1; nx = u / l; ny = v / l; } else if (u > v) { nx = 1; ny = 0; } else { nx = 0; ny = 1; }
    const bend = 1 - Math.sqrt(Math.max(0, 1 - t * t)); D[i] = 128 - 127 * nx * Math.sign(px) * bend; D[i + 1] = 128 - 127 * ny * Math.sign(py) * bend;
  }
  g.putImageData(im, 0, 0); return cv.toDataURL();
}
export const built = { n: 0, ms: 0 };
// returns the url(#...) to use, or '' when there is nothing to bend
export function lens(el, w, h, radius, p) {
  if (!p.refraction || !p.edge || w < 4 || h < 4) return '';
  const key = [w, h, radius, p.edge].map((v) => Math.round(v * 2)).join(); let f = el._lens;
  if (!f) { f = el._lens = document.createElementNS(NS, 'filter'); f.id = `lab-lens-${++n}`; f.setAttribute('color-interpolation-filters', 'sRGB'); f.setAttribute('filterUnits', 'userSpaceOnUse'); f.setAttribute('primitiveUnits', 'userSpaceOnUse'); home().append(f); }
  if (f._key !== key) { const t = performance.now(); f._key = key; for (const [k, v] of [['x', 0], ['y', 0], ['width', w], ['height', h]]) f.setAttribute(k, v); f.innerHTML = `<feImage href="${map(w, h, radius, p.edge)}" x="0" y="0" width="${w}" height="${h}" result="m" preserveAspectRatio="none"/><feDisplacementMap in="SourceGraphic" in2="m" xChannelSelector="R" yChannelSelector="G"/>`; built.n++; built.ms += performance.now() - t; }
  f.lastChild.setAttribute('scale', p.refraction * 2); return `url(#${f.id})`;
}
export const unlens = (el) => { el._lens?.remove(); el._lens = null; };
