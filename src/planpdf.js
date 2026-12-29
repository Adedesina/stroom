// planpdf.js: the plan on paper as a PDF, at a true scale (pdf.js), with the outside sizes of the building along the bottom and the left side: every jog of its outline, and over all, wall face to wall face.
import { foot } from './paper.js';
import { Pen } from './pdf.js';
import { fmtIn } from './units.js';
import { CELL_IN } from './rules.js';
import { dimRow, rowTall } from './dimrow.js';
import { SHEETS } from './sectionsheet.js';
export { SHEETS };
const PX = 96;

// where an outline steps back or forward, seen from either side, and where it ends: the places along it, k: 0 along x, 1 along y. rings: in cells. A step is a straight piece square to the row;
// a bend or a slant has none and is measured from end to end
export function stopsOf(rings, k) {
  const V = rings.flat().map((p) => p[k]), e = 0.01, S = [Math.min(...V), Math.max(...V)], sides = rings.flatMap((R) => R.map((p, i) => [p, R[(i + 1) % R.length]]));
  const reach = (c) => { const X = sides.filter(([p, q]) => (p[k] > c) !== (q[k] > c)).map(([p, q]) => p[1 - k] + ((c - p[k]) / (q[k] - p[k])) * (q[1 - k] - p[1 - k])); return X.length ? [Math.min(...X), Math.max(...X)] : [1e9, -1e9]; };
  for (const [p, q] of sides) { const v = p[k]; if (Math.abs(q[k] - v) > 1e-3 || Math.abs(q[1 - k] - p[1 - k]) < 0.1 || S.some((s) => Math.abs(s - v) < e)) continue; const a = reach(v - e), b = reach(v + e), far = Math.min(0.09, Math.abs(q[1 - k] - p[1 - k]) / 2); if (Math.abs(a[0] - b[0]) > far || Math.abs(a[1] - b[1]) > far) S.push(v); }
  return S.sort((a, b) => a - b);
}
const spans = (S, at) => S.slice(1).map((v, i) => ({ a: at(S[i]), b: at(v), t: fmtIn((v - S[i]) * CELL_IN) }));
// rings: the outline of the walls; box: all that is drawn, which the rows keep clear of; X, Y: from the plan to the page
export function outside(g, rings, box, X, Y, o) {
  if (!rings.length) return; const [S, T] = [stopsOf(rings, 0), stopsOf(rings, 1)], whole = (L) => [L[0], L.at(-1)], thin = (x0, y0, x1, y1) => { g.strokeStyle = o.ink; g.lineWidth = 0.4; g.setLineDash([]); g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); };
  g.save(); let y = Y(Math.max(box[3], T.at(-1))) + 28; const end = y, M = S.length > 2 ? spans(S, X) : null; if (M) y += rowTall(g, M, o); for (const v of S) thin(X(v), end - 20, X(v), v === S[0] || v === S.at(-1) ? y : end); if (M) dimRow(g, end, M, o); dimRow(g, y, spans(whole(S), X), { ...o, bold: true });
  // the left side reads from the bottom up, with its rows going outward
  const up = [...T].reverse(), at = (v) => -Y(v), L = up.slice(1).map((v, i) => ({ a: at(up[i]), b: at(v), t: fmtIn((up[i] - v) * CELL_IN) })), low = T.length > 2 ? rowTall(g, L, o) - 24 : 0; let x = X(Math.min(box[0], S[0])) - 20 - low; const edge = X(Math.min(box[0], S[0])) - 8;
  const row = (M, q) => { g.save(); g.translate(x, 0); g.rotate(-Math.PI / 2); dimRow(g, 0, M, q); g.restore(); }, inner = x, out = T.length > 2 ? x - 24 : x; for (const v of T) thin(edge, Y(v), v === T[0] || v === T.at(-1) ? out : inner, Y(v)); if (T.length > 2) row(L, o); x = out; row([{ a: at(up[0]), b: at(up.at(-1)), t: fmtIn((up[0] - up.at(-1)) * CELL_IN) }], { ...o, bold: true }); g.restore();
}
// q: the plan as it is drawn for this sheet: { page: its canvas, w, h: inches, v: the view, k: inches to the foot, words }. rings, box: as above. Gives a page for pdfOf, and all of it as one picture to look at
export function planPage(q, { rings, box, name, sheet, ink = '#111211', paper = '#ffffff' }) {
  const { w, h, v } = q, X = (x) => v.ox + x * v.scale, Y = (y) => v.oy + y * v.scale, face = 'Helvetica, Arial', all = (g) => { outside(g, rings, box, X, Y, { ink, paper }); if (!sheet) foot(g, w * PX, h * PX, v.scale, name, `SCALE ${q.words} IN = 1 FT ON ${w} × ${h} IN · PRINT AT 100%`, ink, face); };
  const flat = () => { const d = q.page.width / (w * PX), g = q.page.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); all(g); return q.page; }, pen = new Pen(w * PX, h * PX); all(pen); if (pen.missed) flat();      // a name in another alphabet: then all of it is a picture
  return { w, h, pics: [{ canvas: q.page, x: 0, y: 0, w: w * PX, h: h * PX }], pen: pen.missed ? null : pen, flat };
}
