// pic.js: a piece of furniture as ink on glass. It is the drawing the plan makes (render.js), with its paper taken away: what is dark becomes ink, what is
// white becomes nothing, so the lines hidden under others stay hidden and the glass shows through the rest.
import { drawThumb } from '../render.js';
import { place } from '../catalog.js';
import { pieceOf } from '../assets.js';
const under = document.createElement('canvas');
// a plain piece of the engine is drawn as the plan draws it (artOf in render.js asks what it is)
const thumb = (id) => { const f = { id: 'thumb', x: 0, y: 0, rot: 0, ...pieceOf(id) }, p = place(f); return p.art ? p : { f, ...p }; };
export const sizeOf = (id) => { const p = place({ id: 'thumb', x: 0, y: 0, rot: 0, ...pieceOf(id) }); return [p.win, p.din]; };
export function picture(cv, id, w, h, ink = '#111211') {
  cv._piece = [id, w, h, ink]; cv._recase = () => picture(cv, ...cv._piece); drawThumb(cv, thumb(id), w, h, Math.min(2, devicePixelRatio || 1)); cv.style.width = `${w}px`; cv.style.height = `${h}px`;
  const g = cv.getContext('2d', { willReadFrequently: true }), I = g.getImageData(0, 0, cv.width, cv.height), d = I.data, white = /^#f/i.test(ink), c = white ? 255 : 17;
  for (let i = 0; i < d.length; i += 4) { const a = d[i + 3] / 255, dark = 1 - (0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]) / 255; d[i] = d[i + 1] = d[i + 2] = c; d[i + 3] = 255 * Math.min(1, a * dark * (white ? 1.35 : 1.15)); } g.putImageData(I, 0, 0);
  if (!cv._gap) return; under.width = cv.width; under.height = cv.height; const u = under.getContext('2d'); for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) u.drawImage(cv, x * 1.6, y * 1.6); u.globalCompositeOperation = 'source-in'; u.fillStyle = cv._gap; u.fillRect(0, 0, under.width, under.height);
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'destination-over'; g.drawImage(under, 0, 0); g.restore();
}
