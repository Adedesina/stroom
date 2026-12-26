// paper.js: what goes to paper. A drawing is saved with its size in the file, so that any program prints it to scale, and the browser's own Print
// (also ⌘P) gets that same sheet in place of the screen: the screen has panels, a grid and handles, and is at no scale.
export const PX = 96;      // to the inch, as a browser counts them

// ---- a PNG that says how large it is (the pHYs chunk): without it a viewer takes 96 pixels, or 72, for an inch ----
const crc = (b) => { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1; } return ~c >>> 0; };
export async function pngOf(canvas, dpi) {
  const file = await new Promise((r) => canvas.toBlob(r, 'image/png')); if (!file) return null;
  const n = Math.round(dpi / 0.0254), d = new DataView(new ArrayBuffer(21)); d.setUint32(0, 9); [0x70, 0x48, 0x59, 0x73].forEach((v, i) => d.setUint8(4 + i, v)); d.setUint32(8, n); d.setUint32(12, n); d.setUint8(16, 1); d.setUint32(17, crc(new Uint8Array(d.buffer, 4, 13)));
  return new Blob([file.slice(0, 33), d.buffer, file.slice(33)], { type: 'image/png' });      // the 33 first bytes are the mark and the size in pixels
}
export function give(blob, name) { const a = document.createElement('a'), u = URL.createObjectURL(blob); a.href = u; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 60000); }

// ---- what is written on it ----
// a scale bar that ends at x: 0, half and the whole of the shortest round length at least 70 px long. It stays true when a printer makes the sheet smaller
export function scaleBar(g, S, x, y, ink, face) {
  const full = [2, 10, 20, 50, 100, 200, 500, 1000, 2000].find((ft) => ft * 2 * S >= 70) || 5000, at = (ft) => x - (full - ft) * 2 * S, mark = (x0, y0, x1, y1) => { g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); };
  g.setLineDash([]); g.strokeStyle = g.fillStyle = ink; g.lineWidth = 1; mark(at(0), y, x, y); g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `400 10px ${face}`;
  for (const ft of [0, full / 2, full]) { mark(at(ft), y - 5, at(ft), y + 5); g.fillText(ft === full ? `${full} FT` : `${ft}`, at(ft), y + 18); }
}
// at the foot of a sheet: what it shows, its scale, and a bar to measure it by
export function foot(g, w, h, S, name, title, ink, face) {
  g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillStyle = ink; g.font = `600 12px ${face}`; g.fillText(name, 40, h - 42); g.font = `400 10px ${face}`; g.fillText(title, 40, h - 24); scaleBar(g, S, w - 56, h - 46, ink, face);
}
// some browsers make no picture this large and say nothing: it comes out empty. The paper is white, so an empty corner tells
export const isBlank = (canvas) => { try { return !canvas.getContext('2d').getImageData(1, 1, 1, 1).data[3]; } catch { return true; } };

// ---- the browser's own Print ----
const CSS = '#paper { display: none; } @media print { html, body { background: #fff !important; overflow: visible !important; height: auto !important; margin: 0 !important; } body > * { display: none !important; } body > #paper { display: flex !important; justify-content: center; } #paper > * { flex: none; max-width: 100%; } }';
// a picture that is no sheet yet, in the middle of one, with white round it
export function onSheet(pic, w, h, margin) {
  const k = PX * 2, c = document.createElement('canvas'); c.width = w * k; c.height = h * k; const g = c.getContext('2d'), s = Math.min((w - 2 * margin) * k / pic.width, (h - 2 * margin) * k / pic.height); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high';
  g.drawImage(pic, (c.width - pic.width * s) / 2, (c.height - pic.height * s) / 2, pic.width * s, pic.height * s); return c;
}
// make: () => { el, w, h: inches, margin: white round what is not a sheet already }. It is made when the browser is about to print, whoever asked it to
export function printing(make) {
  let at = 0, late = 0; const box = document.createElement('div'), css = document.createElement('style'), page = document.createElement('style'); box.id = 'paper'; css.textContent = CSS; document.head.append(css, page); document.body.append(box);
  const ready = () => {
    clearTimeout(late); if (performance.now() - at < 1500 && box.firstChild) return; const q = make(); if (!q) return;
    // the page has no margin of its own: in one, a browser prints its address and the date
    page.textContent = `@page { size: ${q.w}in ${q.h}in; margin: 0; }`; q.el.style.cssText = `width: ${q.w}in; height: auto; ${q.margin ? `box-sizing: border-box; height: ${q.h - 0.02}in; padding: ${q.margin}in;` : ''}`; box.replaceChildren(q.el); at = performance.now();
  };
  addEventListener('beforeprint', ready); addEventListener('afterprint', () => { clearTimeout(late); late = setTimeout(() => { box.replaceChildren(); at = 0; }, 60000); });      // on a tablet it says "after" while the page is still being looked at
  return () => { at = 0; ready(); print(); };
}
