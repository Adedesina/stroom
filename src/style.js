// Drawing style system, shared by the 3D view and the 2D sheet. Pure data + colour maths (no DOM, no three.js).
// Four independent choices: STYLE (how it is drawn), INK colour, PAPER colour, DETAIL level. Any can be changed alone.
// Tones are built in OKLab, so the same lightness steps hold whatever hue is picked: changing the ink never breaks the value order.

// ---- colour: sRGB <-> OKLab ----
const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const gam = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055);
export const toLab = (h) => {
  const r = lin(((h >> 16) & 255) / 255), g = lin(((h >> 8) & 255) / 255), b = lin((h & 255) / 255);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
};
export const fromLab = ([L, a, b]) => {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const c = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
  const q = c.map((v) => Math.round(Math.min(1, Math.max(0, gam(Math.min(1, Math.max(0, v))))) * 255));
  return (q[0] << 16) | (q[1] << 8) | q[2];
};
export const labMix = (a, b, t) => { const A = toLab(a), B = toLab(b); return fromLab(A.map((v, i) => v + (B[i] - v) * t)); };
export const lightness = (h) => toLab(h)[0];
export const hexStr = (h) => '#' + h.toString(16).padStart(6, '0');
export const rgbaOf = (h, a) => `rgba(${(h >> 16) & 255},${(h >> 8) & 255},${h & 255},${a})`;
// a light accent (sage, timber) is deepened so poché and lines stay dark; a dark one is kept
export const deepen = (h) => { const L = lightness(h); return L > 0.55 ? labMix(h, 0x000000, 0.55) : h; };

// ---- ink presets (just starting points; the picker takes any colour) ----
export const INKS = { sage: 0x80998a, teal: 0x1d4452, cobalt: 0x2a47c0, crimson: 0xc1213f, timber: 0xa77d61, graphite: 0x3a3b38, lavender: 0x4a4f86 };

// ---- styles: the fractions are how much ink (or accent) the paper takes on each kind of surface ----
// up = flat roofs/floors facing the sky, lit = sunlit verticals, shade = shaded verticals; the shader blends between lit and shade.
export const STYLES = {
  ink:       { label: 'Ink on Paper', ink: 0x111211, paper: 0xecebe8, surface: 'ink', fr: { lit: 0.0, shade: 0.13 }, furn: 'ink', lineScale: 0.9, detail: 'editorial' },      // the plan's own black on the plan's own paper
  editorial: { label: 'Editorial Monochrome', ink: 0x3a3b38, paper: 0xebe7e1, surface: 'ink', fr: { lit: 0.05, shade: 0.30 }, furn: 'accent', lineScale: 1.0, detail: 'editorial' },
  engraved:  { label: 'Engraved Illustration', ink: 0x2c3252, paper: 0xece8e0, surface: 'ink', fr: { lit: 0.03, shade: 0.26 }, furn: 'accent', lineScale: 0.85, detail: 'illustration' },
  chromatic: { label: 'Chromatic Massing', ink: 0x2a47c0, paper: 0xf2f1ee, surface: 'accent', fr: { lit: 0.18, shade: 0.62 }, furn: 'accent', lineScale: 1.0, detail: 'editorial' },
  graphite:  { label: 'Technical Graphite', ink: 0x3a3b38, paper: 0xe6e7e8, surface: 'ink', fr: { lit: 0.04, shade: 0.34 }, furn: 'ink', lineScale: 1.15, detail: 'working' },
  collage:   { label: 'Sectional Collage', ink: 0x4a4f86, paper: 0xe9e7ee, surface: 'ink', fr: { lit: 0.02, shade: 0.2 }, furn: 'accent', lineScale: 1.0, detail: 'illustration' },
};
export const STYLE_ORDER = ['ink', 'editorial', 'engraved', 'collage', 'chromatic', 'graphite'];

// ---- detail levels: what is drawn. Working stays light and fast; Illustration adds engraving. ----
export const DETAILS = {
  working:      { label: 'Working',      hatch: 0,    shadows: true, shadowRes: 1024, hairlines: false },
  editorial:    { label: 'Editorial',    hatch: 0,    shadows: true, shadowRes: 2048, hairlines: true },
  illustration: { label: 'Illustration', hatch: 0.85, shadows: true, shadowRes: 2048, hairlines: true },
};
export const DETAIL_ORDER = ['working', 'editorial', 'illustration'];

// semantic line weights in px at a 1600 px wide drawing; scaled by output width, so exports keep the same hierarchy
/** The strength the person gave the furniture's lines (render.js, WEIGHTS), 0 to 100, taken to the 3D view as well. */
export const furnitureLine = (f) => { LINE_PX.furniture = 0.55 * (0.5 + f / 80); };
export const LINE_PX = { section: 3.2, silhouette: 1.8, crease: 1.1, opening: 0.75, furniture: 0.55, context: 0.4, texture: 0.3 };

const KEY = 'stroom.style';
export const defaultStyle = () => ({ style: 'editorial', ink: null, paper: null, detail: 'editorial', lineScale: null, hatch: null, shadows: null, wall: null, wallA: 1, treeA: 1 });
export function loadStyle(first = 'engraved') {
  try {
    const o = JSON.parse(localStorage.getItem(KEY) || 'null'); if (o && STYLES[o.style]) return { ...defaultStyle(), ...o };
    const old = localStorage.getItem('stroom.ink'); if (old && INKS[old]) return { ...defaultStyle(), style: 'editorial', ink: INKS[old] };
  } catch (e) { /* storage blocked: defaults */ }
  return { ...defaultStyle(), style: first, detail: 'editorial' };
}
export function saveStyle(S) { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* ignore */ } }

// everything a renderer needs, from one style state
export function buildLook(S) {
  const st = STYLES[S.style], paper = S.paper ?? st.paper, accent = S.ink ?? st.ink, dark = !!st.dark;
  const deep = dark ? accent : deepen(accent), base = st.surface === 'accent' ? accent : deep;
  const F = { ...DETAILS[S.detail] }; if (S.hatch != null) F.hatch = S.hatch; if (S.shadows != null) F.shadows = S.shadows;
  const mixP = (c, t) => labMix(paper, c, t);
  const furnLight = st.furn === 'accent' ? mixP(accent, 0.62) : mixP(deep, 0.12), furnDark = st.furn === 'accent' ? labMix(accent, 0x000000, 0.12) : mixP(deep, 0.38);
  return {
    label: st.label, style: S.style, accent, deep, paper, bg: paper, dark,
    ground: mixP(deep, 0.02), glass: mixP(accent, dark ? 0.3 : 0.16),
    wallLit: S.wall ?? mixP(base, st.fr.lit), wallShade: S.wall != null ? labMix(S.wall, 0x000000, 0.16) : mixP(base, st.fr.shade), wallA: S.wallA ?? 1, treeA: S.treeA ?? 1,      // all walls, and all trees, at once
    surfLit: mixP(base, st.fr.lit), surfShade: mixP(base, st.fr.shade), furnLight, furnDark, floor: mixP(base, st.fr.lit * 0.6),
    wet: mixP(base, st.fr.lit * 0.6 + 0.02), poche: dark ? 0xeef3ff : deep,
    ink: mixP(deep, 0.5), lw: (S.lineScale ?? st.lineScale), F,
    lines: { section: deep, silhouette: mixP(deep, 0.62), crease: mixP(deep, 0.5), opening: mixP(deep, 0.42), furniture: mixP(st.furn === 'accent' ? accent : deep, 0.5), context: mixP(deep, 0.25) },
    sun: 1.7, amb: 1.9, shade: 0.3,
  };
}
