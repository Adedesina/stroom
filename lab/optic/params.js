// params.js: the numbers of Stroom's drafting glass, all in CSS pixels or per cent. The shader, the fallbacks and the Glass Lab read these.
// The material is a slab of clear glass lying on the drawing: it has a depth, a ground edge and an index, and the rest follows from those.
export const PARAMS = [
  { g: 'Optics', k: 'depth', t: 'Thickness of the glass', min: 0, max: 60, step: 1, u: 'px' },
  { g: 'Optics', k: 'bevel', t: 'Width of the ground edge', min: 0, max: 40, step: 1, u: 'px' },
  { g: 'Optics', k: 'index', t: 'Refractive index', min: 1, max: 2.4, step: 0.01, u: '' },
  { g: 'Optics', k: 'magnify', t: 'Magnification of the body', min: 0, max: 30, step: 1, u: '%' },
  { g: 'Optics', k: 'shift', t: 'Parallax through the slab', min: 0, max: 14, step: 0.5, u: 'px' },
  { g: 'Optics', k: 'dispersion', t: 'Dispersion', min: 0, max: 100, step: 1, u: '%' },
  { g: 'Body', k: 'frost', t: 'Scatter in the body', min: 0, max: 40, step: 0.5, u: 'px' },
  { g: 'Body', k: 'edgeFrost', t: 'Scatter at the edge', min: 0, max: 10, step: 0.25, u: 'px' },
  { g: 'Body', k: 'veil', t: 'Tint behind ink', min: 0, max: 100, step: 1, u: '%' },
  { g: 'Body', k: 'saturation', t: 'Saturation', min: 0, max: 250, step: 5, u: '%' },
  { g: 'Body', k: 'ambient', t: 'Tint taken from the drawing', min: 0, max: 100, step: 1, u: '%' },
  { g: 'Light', k: 'angle', t: 'Direction of the light', min: 0, max: 360, step: 5, u: '°' },
  { g: 'Light', k: 'specular', t: 'Highlight on the edge', min: 0, max: 100, step: 1, u: '%' },
  { g: 'Light', k: 'reflection', t: 'Internal reflection', min: 0, max: 100, step: 1, u: '%' },
  { g: 'Light', k: 'absorb', t: 'Shade of the thick edge', min: 0, max: 100, step: 1, u: '%' },
  { g: 'Light', k: 'glow', t: 'Light under the pointer', min: 0, max: 100, step: 1, u: '%' },
  { g: 'Below', k: 'shadow', t: 'Shadow', min: 0, max: 100, step: 1, u: '%' },
  { g: 'Below', k: 'caustic', t: 'Light thrown on the paper', min: 0, max: 100, step: 1, u: '%' },
  { g: 'Shape', k: 'radius', t: 'Corner radius', min: 0, max: 60, step: 1, u: 'px' },
];
const base = { depth: 26, bevel: 12, index: 1.52, magnify: 8, shift: 3, dispersion: 28, frost: 0.6, edgeFrost: 0, veil: 0, saturation: 100, ambient: 35, angle: 235, specular: 78, reflection: 60, absorb: 46, glow: 60, shadow: 46, caustic: 55, radius: 26, grow: true, mode: 'auto' };
export const PRESETS = {
  'Clear': base,
  'Black ink (the first drafting glass)': { ...base, frost: 2.5, edgeFrost: 0.25, veil: 100, saturation: 140, mode: 'auto' },
  'Smoked (white ink reads with no outline)': { ...base, frost: 1, veil: 100, mode: 'light' },
  'Ground glass': { ...base, frost: 16, edgeFrost: 1.5, depth: 20, dispersion: 10 },
  'Thick lens': { ...base, depth: 52, bevel: 24, magnify: 20, frost: 2, dispersion: 55, absorb: 60 },
  'Blur only (what the brief rejects)': { ...base, depth: 0, bevel: 0, magnify: 0, shift: 0, dispersion: 0, frost: 14, edgeFrost: 14, specular: 0, reflection: 0, absorb: 0, caustic: 0, glow: 0, shadow: 30, saturation: 100, ambient: 0 },
};
const KEY = 'stroom-lab-optic-4';
const num = (v, p, d) => (Number.isFinite(+v) ? Math.max(p.min, Math.min(p.max, +v)) : d);
// whatever is read back is checked, so a damaged file cannot break the page
export function clean(o = {}) {
  const out = { ...base }; for (const p of PARAMS) if (o[p.k] != null) out[p.k] = num(o[p.k], p, base[p.k]);
  if (typeof o.grow === 'boolean') out.grow = o.grow; if (['auto', 'dark', 'light'].includes(o.mode)) out.mode = o.mode; return out;
}
let kept = null; try { kept = JSON.parse(localStorage.getItem(KEY)); } catch (e) { /* nothing kept, or a private window */ }
export const current = clean(kept || base);
export const keep = (p) => { Object.assign(current, clean(p)); try { localStorage.setItem(KEY, JSON.stringify(current)); } catch (e) { /* lasts until the page closes */ } };
export const exportText = (p) => JSON.stringify({ stroomGlass: 2, ...clean(p) }, null, 2);
