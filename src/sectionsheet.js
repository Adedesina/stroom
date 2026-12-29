// sectionsheet.js: a section on paper, at a true scale (owner, 2026-12-27). The building is drawn anew for the page, square on, as large as the scale says and not as large as the window; the levels, heights and names go over it as real lines and words.
import { foot } from './paper.js';
import { paint, paintBase, paintWidths } from './cutheights.js';
import { Pen } from './pdf.js';
import { EARTH } from './cutaway.js';
export const SCALES = [[1 / 8, '⅛″', '1/8'], [1 / 4, '¼″', '1/4'], [1 / 2, '½″', '1/2']], SHEETS = [[11, 8.5], [17, 11], [24, 18], [36, 24]], PX = 96;
const EDGE = 0.4, LEFT = 0.5, RIGHT = 2.25, OVER = 0.55, WIDE = 0.75, soil = (F) => Math.max(EARTH, F?.runs.length ? Math.max(...F.runs.map((r) => r.d)) / 12 + 0.9 : 0), under = (k, F) => soil(F) * k + WIDE + 0.62;      // inches: white round the drawing, room for the marks beside it, for the top one, for the ground, the widths under it and the foot of the sheet
const WAYS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'];
// site.north is the bearing the top of the plan faces
export const wayOf = (look, north = 0) => WAYS[((Math.round((north + { up: 0, right: 90, down: 180, left: 270 }[look]) / 45) % 8) + 8) % 8];
export const sheetFor = (H, k, F = null) => { const w = (H.to - H.from) * k + LEFT + RIGHT + 2 * EDGE, h = (H.top - Math.min(0, H.ground)) * k + OVER + under(k, F) + EDGE; return SHEETS.find(([a, b]) => w <= a && h <= b) || null; };
// v: the 3D view, with a section on. Gives a page for pdfOf, or { say } where no sheet holds it
export function sectionPage(v, [k, , words], { name, north = 0 }) {
  const cut = v.sectioned(), H = v.heights(true); if (!cut || !H) return null; const F = cut.base?.(cut) || null, size = sheetFor(H, k, F); if (!size) return { say: `At ${words} in to the foot this is larger than a 36 × 24 in sheet. Pick a smaller scale` };
  const [w, h] = size, dpi = k > 0.3 ? 200 : 300, wide = w - 2 * EDGE, spare = wide / k - ((H.to - H.from) + (LEFT + RIGHT) / k), s = { up: 1, right: 1, down: -1, left: -1 }[cut.look];      // s: which way the plan runs from left to right on the page
  const low = s > 0 ? H.from : H.to, u0 = low - s * (LEFT / k + spare / 2), y1 = H.top + OVER / k, tall = (H.top - Math.min(0, H.ground)) * k + OVER + soil(F) * k, y0 = y1 - tall / k, free = h - under(k, F) - EDGE - ((H.top - Math.min(0, H.ground)) * k + OVER), top = EDGE + Math.max(0, free) / 2, at = (u, y) => [(EDGE + (u - u0) * s * k) * PX, (top + (y1 - y) * k) * PX];
  const canvas = v.sectionPicture({ u0, u1: u0 + (s * wide) / k, y0, y1, dpi, k }), pen = new Pen(w * PX, h * PX), ink = '#111211', opt = { ink, paper: '#ffffff', k: k < 0.2 ? 0.85 : 1 }, title = `Section, looking ${wayOf(cut.look, north)}`, line = `SCALE ${words} IN = 1 FT ON ${w} × ${h} IN · PRINT AT 100%`, face = 'Helvetica, Arial', all = (g) => { paint(g, H, at, opt); paintBase(g, F, at, opt); paintWidths(g, H, F, at, opt); foot(g, w * PX, h * PX, (k * PX) / 2, `${name} · ${title}`, line, ink, face); };
  all(pen); const page = { w, h, pics: [{ canvas, x: EDGE * PX, y: top * PX, w: wide * PX, h: tall * PX }], pen, title, way: wayOf(cut.look, north) };
  if (pen.missed) { const c = document.createElement('canvas'), q = dpi / PX; c.width = Math.round(w * dpi); c.height = Math.round(h * dpi); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(canvas, EDGE * dpi, top * dpi); g.scale(q, q); all(g); page.pics = [{ canvas: c, x: 0, y: 0, w: w * PX, h: h * PX }]; page.pen = null; }      // a name in another alphabet: then all of it is a picture
  return page;
}
