// units.js: typed lengths and angles (2026-12-17).
// Lengths come back in inches. A bare number is feet, as in Revit's imperial templates:
//   12      -> 12 ft          12'6  12'6"  12' 6 1/2"  -> feet and inches
//   150"  150in              -> inches            3.2m  320cm  3200mm -> metric
// A length can carry an angle after '<' (AutoCAD polar form): 12'6<30 = 12 ft 6 in at 30 degrees (anticlockwise from east).
// Returns { inches, angle|null } or null if it can't be read.
// what fmtIn writes is read back too, and the curly quotes of a phone: 12′-6½″, 12’6”
const FRAC = { '⅛': '1/8', '¼': '1/4', '⅜': '3/8', '½': '1/2', '⅝': '5/8', '¾': '3/4', '⅞': '7/8' };
const plain = (t) => t.replace(/[′’‘]/g, "'").replace(/[″”“]/g, '"').replace(/−/g, '-').replace(/[⅛¼⅜½⅝¾⅞]/g, (c) => ` ${FRAC[c]}`);
export function parseLength(text) {
  const t = plain(String(text || '')).trim().toLowerCase().replace(/\s+/g, ' ');
  if (!t) return null;
  const [lenPart, angPart] = t.split('<');
  let angle = null;
  if (angPart != null) { angle = parseFloat(angPart); if (!isFinite(angle)) return null; }
  const inches = lengthInches(lenPart.trim());
  if (inches == null || !isFinite(inches)) return null;
  return { inches, angle };
}
function frac(s) {
  // "6", "6.5", "6 1/2", "1/2"
  s = s.trim(); if (!s) return 0;
  const m = s.match(/^(\d+(?:\.\d+)?)?\s*(?:(\d+)\/(\d+))?$/);
  if (!m || (!m[1] && !m[2])) return NaN;
  return (m[1] ? parseFloat(m[1]) : 0) + (m[2] ? +m[2] / +m[3] : 0);
}
function lengthInches(s) {
  if (!s) return null;
  const neg = s.startsWith('-'); if (neg) s = s.slice(1).trim();
  let v = null, m;
  if ((m = s.match(/^([\d.]+)\s*mm$/))) v = parseFloat(m[1]) / 25.4;
  else if ((m = s.match(/^([\d.]+)\s*cm$/))) v = parseFloat(m[1]) / 2.54;
  else if ((m = s.match(/^([\d.]+)\s*m$/))) v = parseFloat(m[1]) / 0.0254;
  else if ((m = s.match(/^(.*?)\s*(?:"|in|inch|inches)$/)) && !/'|ft/.test(m[1])) v = frac(m[1]);
  else if ((m = s.match(/^([\d.]+)\s*(?:'|ft|feet)\s*-?\s*(.*?)\s*(?:"|in)?$/))) v = parseFloat(m[1]) * 12 + frac(m[2]);
  else if (/^[\d.]+$/.test(s)) v = parseFloat(s) * 12;
  if (v == null || isNaN(v)) return null;
  return neg ? -v : v;
}
// both sides of something, each in any way a length is written: 40 x 30, 40' x 30'6. null where one of them cannot be read. In 12 x 8 m both are metres: the unit is said once
export const sizes = (t) => { const L = String(t).trim().split(/\s*[x×*,]\s*/i).filter(Boolean), u = /[\d.]\s*(mm|cm|m)$/i.exec(L[L.length - 1] || '')?.[1] || '', m = L.map((q) => parseLength(/^[\d.]+$/.test(q) ? q + u : q)?.inches); return m.length && m.every((v) => v > 0) ? m : null; };
// inches -> 12′-6½″ (to the nearest 1/8 in)
export function fmtIn(inches) {
  const neg = inches < 0; inches = Math.abs(Math.round(inches * 8) / 8);
  let f = Math.floor(inches / 12), i = inches - f * 12;
  if (i >= 12 - 1e-9) { f += 1; i = 0; }
  const w = Math.floor(i + 1e-9), r = Math.round((i - w) * 8);
  const fr = r ? ({ 1: '⅛', 2: '¼', 3: '⅜', 4: '½', 5: '⅝', 6: '¾', 7: '⅞' })[r] : '';
  return (neg ? '−' : '') + (w || fr ? `${f}′-${w}${fr}″` : `${f}′`);
}

// ---------- what a number was taken for ----------
// A bare number is feet where one draws and inches in a card or on a dial. That is a habit of the trade and it stays, but nobody can see it: so what it is read as stands beside it while it is typed, and is said again
// when it is refused. unit: 'in' or 'ft', what a bare number is there
export const bareNo = (t) => /^\s*[-−]?\d+(\.\d+)?\s*$/.test(String(t));
export function readOf(t, unit = 'in') { const s = String(t || '').trim(); if (!s) return ''; if (bareNo(s)) return `= ${s.replace('-', '−')} ${unit}`; const neg = /^[-−]/.test(s), v = parseLength(s.replace(/^[-−]/, ''))?.inches; return v == null ? '' : `= ${neg ? '−' : ''}${fmtIn(v)}`; }
let bare = null;
export function taken(t) { bare = bareNo(t) ? { t: String(t).trim(), at: Date.now() } : null; return t; }      // a card or a dial has read this just now, in inches
export const asTyped = (within = 60) => (bare && Date.now() - bare.at <= within ? ` ${bare.t} was read as ${bare.t} in. For feet type ${bare.t}'` : '');
// a small distance in words: 2¼ in, and feet from one foot up
export const inWords = (inches) => { const e = Math.round(Math.abs(inches) * 8); return e < 1 ? 'less than ⅛ in' : e < 96 ? `${fmtIn(e / 8).replace(/^0′-|″$/g, '').replace(/^0(?=\D)/, '')} in` : fmtIn(inches); };
