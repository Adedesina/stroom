// cased.js: a piece of furniture drawn on glass. It has no outline unless it lies across lines of its own colour (src/studio/gap.js finds out); then each
// line lies on a slightly wider one in the colour of the floor, as a road is drawn on a map. Both passes are the geometry of lab/scene/assets.js.
import { thumb } from '../scene/assets.js';
const under = document.createElement('canvas');
export function casedThumb(cv, id, w, h, o = {}) {
  cv._piece = [id, w, h, o]; cv._recase = () => recase(cv); const white = /^#f/i.test(o.ink || ''), k = thumb(cv, id, w, h, { ...o, weight: (o.weight || 1) * (white ? 1.2 : 1) }); if (!cv._gap || !cv.closest('[data-clear]')) return k;
  thumb(under, id, w, h, { ...o, ink: cv._gap, weight: (o.weight || 1) * 2.7 }); const g = cv.getContext('2d'); g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'destination-over'; g.drawImage(under, 0, 0); g.restore(); return k;
}
export const recase = (cv) => { if (cv._piece) casedThumb(cv, ...cv._piece); };
