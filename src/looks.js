// Shared look system for the 3D view and the 2D sheet.
// Surfaces are always pale warm white; ONE ink colour (the accent) carries the drawing: furniture and joinery in 3D,
// cut poché and linework on the sheet. Colour is a choice (a preset or any custom hex), never wall paint.
export const PAPER = 0xebe7e1;
export const hexStr = (h) => '#' + h.toString(16).padStart(6, '0');
const parts = (h) => [(h >> 16) & 255, (h >> 8) & 255, h & 255];
const pack = (r, g, b) => (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b);
export const mix = (a, b, t) => { const A = parts(a), B = parts(b); return pack(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t); };
const lum = (h) => { const [r, g, b] = parts(h); return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255; };
// a dark version of the accent for poché and plan linework (light accents like sage get deepened)
export const deep = (h) => (lum(h) > 0.33 ? mix(h, 0x000000, 0.55) : h);
export const rgba = (h, a) => { const [r, g, b] = parts(h); return `rgba(${r},${g},${b},${a})`; };

export const PRESETS = {
  sage:     { label: 'Sage',     accent: 0x80998a },
  teal:     { label: 'Teal',     accent: 0x1d4452 },
  cobalt:   { label: 'Cobalt',   accent: 0x2a47c0 },
  crimson:  { label: 'Crimson',  accent: 0xc1213f },
  timber:   { label: 'Timber',   accent: 0xa77d61 },
  graphite: { label: 'Graphite', accent: 0x3a3b38 },
};
export const ORDER = ['sage', 'teal', 'cobalt', 'crimson', 'timber', 'graphite'];

// the whole look from one accent
export function mkLook(label, accent) {
  return { label, accent, bg: PAPER, ground: 0xf4f1ec, wall: 0xf1eee8, floor: 0xf7f4ef, glass: 0xdde5e0, furn: accent,
    ink: mix(accent, PAPER, 0.55), deep: deep(accent), lw: 0.9, sun: 1.7, amb: 1.9, shade: 0.3 };
}
const KEY = 'stroom.ink';
export function loadChoice() {
  try { const v = localStorage.getItem(KEY); if (v && /^#[0-9a-f]{6}$/i.test(v)) return { name: 'custom', accent: parseInt(v.slice(1), 16) }; if (v && PRESETS[v]) return { name: v, accent: PRESETS[v].accent }; } catch (e) { /* storage blocked */ }
  return { name: 'sage', accent: PRESETS.sage.accent };
}
export function saveChoice(name, accent) { try { localStorage.setItem(KEY, name === 'custom' ? hexStr(accent) : name); } catch (e) { /* ignore */ } }
