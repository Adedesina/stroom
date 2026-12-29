// dimrow.js: rows of sizes along a line, with a tick at every face, as a builder reads them: under a section (cutheights.js) and beside a plan on paper (planpdf.js).
// One pen draws them on the screen and on a page (pdf.js). No size is left out for want of room: one that is wider than its place stands under the line, with a thin line back to it.
const FONT = (k, bold) => `${bold ? 700 : 500} ${11 * k}px "Helvetica Neue", Arial, sans-serif`, wide = (g, { a, b, t }, k) => !!t && g.measureText(t).width + 8 * k > b - a;

// L: [{ a, b, t }] from left to right, in the pen's own units; t: the size in words, '' for what needs none
// how far under this row the next one may stand: farther when a size stands under the line
export function rowTall(g, L, { k = 1, bold = false } = {}) { g.save(); g.font = FONT(k, bold); const low = L.some((q) => wide(g, q, k)); g.restore(); return (low ? 38 : 24) * k; }
export function dimRow(g, y, L, { ink, paper, k = 1, bold = false }) {
  if (!L.length) return; const line = (w, x0, y0, x1, y1) => { g.strokeStyle = ink; g.lineWidth = w * k; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); }, put = (t, x, v) => { g.lineWidth = 3 * k; g.strokeStyle = paper; g.lineJoin = 'round'; g.strokeText(t, x, v); g.fillStyle = ink; g.fillText(t, x, v); };
  g.save(); g.setLineDash([]); g.font = FONT(k, bold); g.textAlign = 'center'; g.textBaseline = 'alphabetic'; line(0.8, L[0].a, y, L.at(-1).b, y); let end = -Infinity;
  for (const x of new Set(L.flatMap((q) => [q.a, q.b]))) line(1.6, x - 4 * k, y + 4 * k, x + 4 * k, y - 4 * k);
  for (const q of L) {
    if (!q.t) continue; const m = (q.a + q.b) / 2; if (!wide(g, q, k)) { put(q.t, m, y - 5 * k); continue; }
    const w = g.measureText(q.t).width, x = Math.max(m, end + 6 * k + w / 2); end = x + w / 2; line(0.5, m, y, x, y + 8 * k); put(q.t, x, y + 18 * k);
  }
  g.restore();
}
// stretches that overlap or touch, as one: [[a, b]]
export function joined(L, eps = 0.02) { const out = []; for (const [a, b] of [...L].sort((p, q) => p[0] - q[0])) { const l = out.at(-1); if (l && a <= l[1] + eps) l[1] = Math.max(l[1], b); else out.push([a, b]); } return out; }
