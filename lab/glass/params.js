// params.js: every number the glass has, in one place. The three implementations read the same values, so they can be compared.
// Saved presets and the one in use stay in this browser; the export is plain JSON plus CSS variables.
export const PARAMS = [
  { k: 'opacity', t: 'Background opacity', min: 0, max: 100, step: 1, u: '%' },
  { k: 'blur', t: 'Blur radius', min: 0, max: 60, step: 0.5, u: 'px' },
  { k: 'refraction', t: 'Refraction', min: 0, max: 30, step: 0.5, u: 'px' },
  { k: 'edge', t: 'Optical edge', min: 0, max: 40, step: 0.5, u: 'px' },
  { k: 'radius', t: 'Corner radius', min: 0, max: 64, step: 1, u: 'px' },
  { k: 'saturation', t: 'Saturation', min: 0, max: 200, step: 1, u: '%' },
  { k: 'brightness', t: 'Brightness', min: 50, max: 150, step: 1, u: '%' },
  { k: 'highlight', t: 'Highlight', min: 0, max: 100, step: 1, u: '%' },
  { k: 'reflection', t: 'Edge reflection', min: 0, max: 100, step: 1, u: '%' },
  { k: 'shadow', t: 'Ambient shadow', min: 0, max: 100, step: 1, u: '%' },
  { k: 'duration', t: 'Transition', min: 0, max: 600, step: 10, u: 'ms' },
  { k: 'dispersion', t: 'Dispersion', min: 0, max: 100, step: 1, u: '%' },
];
const base = { opacity: 30, blur: 5, refraction: 20, edge: 22, radius: 24, saturation: 125, brightness: 104, tint: '#f7f6f3', highlight: 60, reflection: 55, shadow: 38, duration: 200, dispersion: 0, guard: true, grow: true, mode: 'auto' };
export const PRESETS = {
  Stroom: base,
  Clear: { ...base, opacity: 10, blur: 1.5, refraction: 26, edge: 26, highlight: 85, reflection: 75 },
  Frosted: { ...base, opacity: 46, blur: 22, refraction: 12, edge: 18, highlight: 50, reflection: 35 },
  'Editor today': { ...base, opacity: 86, blur: 14, refraction: 0, edge: 0, radius: 14, saturation: 100, brightness: 100, highlight: 40, reflection: 0, shadow: 14, guard: false, grow: false, mode: 'light' },
};
const KEY = 'stroom-lab-glass', LIST = 'stroom-lab-presets';
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private window: it lasts until the page closes */ } };

const num = (v, p, d) => (Number.isFinite(+v) ? Math.max(p.min, Math.min(p.max, +v)) : d);
// anything read back is checked: a damaged or hand-edited file can never break the page
export function clean(o = {}) {
  const out = { ...base }; for (const p of PARAMS) if (o[p.k] != null) out[p.k] = num(o[p.k], p, base[p.k]);
  if (/^#[0-9a-f]{6}$/i.test(o.tint)) out.tint = o.tint; for (const k of ['guard', 'grow']) if (typeof o[k] === 'boolean') out[k] = o[k]; if (['auto', 'light', 'dark'].includes(o.mode)) out.mode = o.mode;
  return out;
}
export const current = clean(read(KEY, base));
export const keep = (p) => { Object.assign(current, clean(p)); write(KEY, current); };
export const saved = () => Object.fromEntries(Object.entries(read(LIST, {})).map(([n, p]) => [n, clean(p)]));
export const savePreset = (name, p) => { const all = read(LIST, {}); all[String(name).slice(0, 40)] = clean(p); write(LIST, all); };
export const dropPreset = (name) => { const all = read(LIST, {}); delete all[name]; write(LIST, all); };
export function exportText(p, impl) {
  const css = PARAMS.map((q) => `  --glass-${q.k}: ${p[q.k]}${q.u === '%' ? '%' : q.u};`).join('\n');
  return JSON.stringify({ stroomGlass: 1, impl, ...p }, null, 2) + `\n\n/* the same, as CSS variables */\n:root {\n${css}\n  --glass-tint: ${p.tint};\n}\n`;
}
