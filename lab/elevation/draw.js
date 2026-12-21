// draw.js: the elevation, in ink. The wall itself is paper; what is cut or solid is dark, what lies behind is light.
import { WALL, pointsOf, solve, conflicts, spring, rise, widthIn } from './model.js';
const CELL = 6;
export const X = (v, s) => v.x0 + s * CELL * v.k, Z = (v, z) => v.y0 - z * v.k;
const trace = (g, v, o) => { pointsOf(o, 0.3).forEach(([u, z], i) => g[i ? 'lineTo' : 'moveTo'](X(v, o.s) + u * v.k, Z(v, z))); g.closePath(); };

export function fitElevation(w, h, inset) { const aw = w - inset.l - inset.r, ah = h - inset.t - inset.b, k = Math.max(0.2, Math.min(aw / (WALL.L * CELL), ah / (WALL.H + 8))); return { k, x0: inset.l + (aw - WALL.L * CELL * k) / 2, y0: inset.t + (ah + WALL.H * k) / 2, w, h }; }

// look: { ink, paper, wall, deep, mid, red }. list: what is shown now. base: the committed openings, when something else is shown. sel: index
export function drawElevation(g, v, look, { list, base = null, sel = -1, one = false, hits = null }) {
  const { ink, paper, wall, deep, mid, red } = look, x0 = X(v, 0), x1 = X(v, WALL.L), y = Z(v, 0), yt = Z(v, WALL.H), px = Math.max(0.8, Math.min(1.4, v.k * 1.3));
  g.save(); g.fillStyle = paper; g.fillRect(0, 0, v.w, v.h); g.lineJoin = 'round';
  // the storey above goes on, only hinted at: it is the hotel and not part of this exercise
  g.fillStyle = wall; g.fillRect(x0, yt, x1 - x0, y - yt);
  // inside: shade, the edge of the floor slab set back, and the columns right behind the wall
  for (const o of list) {
    g.save(); g.beginPath(); trace(g, v, o); g.clip(); const a = X(v, o.s), b = X(v, o.s + o.width), hi = Z(v, o.head), lo = Z(v, o.sill), sh = g.createLinearGradient(a, hi, b, lo); sh.addColorStop(0, deep); sh.addColorStop(1, mid); g.fillStyle = sh; g.fillRect(a - 1, hi - 1, b - a + 2, lo - hi + 2);
    g.fillStyle = wall; g.globalAlpha = 0.5; g.fillRect(a, Z(v, WALL.slab[1]), b - a, (WALL.slab[1] - WALL.slab[0]) * v.k); g.globalAlpha = 1; g.strokeStyle = ink; g.lineWidth = 0.6; g.globalAlpha = 0.45; for (const z of WALL.slab) { g.beginPath(); g.moveTo(a, Z(v, z)); g.lineTo(b, Z(v, z)); g.stroke(); } g.globalAlpha = 1;
    for (const [c, d] of WALL.columns) { const p = X(v, c), q = X(v, d); if (q < a || p > b) continue; g.fillStyle = wall; g.fillRect(p, yt, q - p, y - yt); const t = g.createLinearGradient(p, 0, q, 0); t.addColorStop(0, 'rgba(0,0,0,0)'); t.addColorStop(1, 'rgba(0,0,0,.16)'); g.fillStyle = t; g.fillRect(p, yt, q - p, y - yt); g.lineWidth = 0.8; g.strokeRect(p, yt, q - p, y - yt); }
    // the wall has a depth: its shade falls from the upper left
    g.strokeStyle = 'rgba(0,0,0,.2)'; g.lineWidth = Math.max(3, 16 * v.k); g.beginPath(); g.save(); g.translate(g.lineWidth * 0.28, g.lineWidth * 0.28); trace(g, v, o); g.restore(); g.stroke();
    if (o.fill === 'glass') { g.fillStyle = look.glass; g.fillRect(a, hi, b - a, lo - hi); g.strokeStyle = ink; g.lineWidth = Math.max(0.8, 2.2 * v.k); const m = (a + b) / 2, zs = Z(v, spring(o)); g.beginPath(); g.moveTo(m, hi); g.lineTo(m, lo); if (rise(o) > 1 && o.shape?.k !== 'circle') { g.moveTo(a, zs); g.lineTo(b, zs); } g.stroke(); g.lineWidth = 0.7; g.globalAlpha = 0.5; const u = (b - a) * 0.16; for (const [f, e] of [[0.12, 0.3], [0.2, 0.46], [0.62, 0.36]]) { g.beginPath(); g.moveTo(a + (b - a) * f, lo + (hi - lo) * e); g.lineTo(a + (b - a) * f + u, lo + (hi - lo) * e - u); g.stroke(); } g.globalAlpha = 1; }
    g.restore();
  }
  // what something runs into: hatched, and only where they meet
  if (hits) for (const [i, why] of hits) { const o = list[i]; if (!o) continue; g.save(); g.beginPath(); trace(g, v, o); g.clip(); g.strokeStyle = red; g.lineWidth = 1; const zones = why.includes('column') ? WALL.columns.filter(([c, d]) => c < o.s + o.width && d > o.s) : [[o.s, o.s + o.width]]; for (const [c, d] of zones) { g.save(); g.beginPath(); g.rect(X(v, c), Z(v, o.head), X(v, d) - X(v, c), Z(v, o.sill) - Z(v, o.head)); g.clip(); g.globalAlpha = 0.75; for (let t = Z(v, o.head) - 400; t < Z(v, o.sill) + 400; t += 6) { g.beginPath(); g.moveTo(X(v, c) - 4, t); g.lineTo(X(v, c) + 120, t - 124); g.stroke(); } g.restore(); } g.restore(); }
  g.strokeStyle = ink;
  list.forEach((o, i) => { const on = i === sel || (sel >= 0 && !one); g.beginPath(); trace(g, v, o); g.lineWidth = i === sel ? 2.4 : on ? 1.5 * px : 1.15 * px; g.stroke(); });
  // what is really committed stays on the wall, dashed, while something else is tried
  if (base) { g.save(); g.setLineDash([5, 4]); g.lineWidth = 1; g.globalAlpha = 0.5; for (const o of base) { g.beginPath(); trace(g, v, o); g.stroke(); } g.restore(); }
  g.lineWidth = 1.3 * px; g.strokeRect(x0, yt, x1 - x0, y - yt);
  // the ground is cut: the heaviest line on the sheet
  const gx0 = Math.max(0, x0 - 90), gx1 = Math.min(v.w, x1 + 90); g.lineWidth = 3; g.beginPath(); g.moveTo(gx0, y + 1.5); g.lineTo(gx1, y + 1.5); g.stroke(); g.save(); g.beginPath(); g.rect(gx0, y + 3, gx1 - gx0, 9); g.clip(); g.lineWidth = 0.6; g.globalAlpha = 0.5; for (let x = gx0; x < gx1 + 10; x += 7) { g.beginPath(); g.moveTo(x, y + 3); g.lineTo(x - 9, y + 12); g.stroke(); } g.restore();
  // heights, as datum marks at the right
  g.font = '500 11px "Helvetica Neue", Helvetica, Arial, sans-serif'; g.textBaseline = 'alphabetic'; g.textAlign = 'left'; g.fillStyle = ink;
  for (const [t, z] of WALL.levels) { const q = Z(v, z), p = x1 + 14; g.lineWidth = 0.8; g.globalAlpha = 0.65; g.beginPath(); g.moveTo(x1 + 3, q); g.lineTo(p + 66, q); g.stroke(); g.globalAlpha = 1; g.beginPath(); g.moveTo(p + 2, q - 6); g.lineTo(p + 10, q - 6); g.lineTo(p + 6, q); g.closePath(); z ? g.stroke() : g.fill(); g.fillText(t, p + 15, q - 4); }
  person(g, X(v, WALL.L) - 64 * v.k, y, v.k, ink); person(g, X(v, 0) + 40 * v.k, y, v.k * 0.97, ink, true);
  g.restore();
}
// somebody 5 ft 8 in tall, for the scale
function person(g, x, y, k, ink, back) { const h = 68 * k, u = h / 68, f = back ? -1 : 1; g.save(); g.fillStyle = ink; g.strokeStyle = ink; g.beginPath(); g.arc(x, y - h + 4.4 * u, 4.2 * u, 0, 7); g.fill(); g.beginPath(); g.moveTo(x - 4.5 * u, y - 57 * u); g.quadraticCurveTo(x, y - 60 * u, x + 4.5 * u, y - 57 * u); g.lineTo(x + 5.4 * u, y - 30 * u); g.lineTo(x + 6.5 * u * f, y); g.lineTo(x + 2.6 * u * f, y); g.lineTo(x, y - 27 * u); g.lineTo(x - 5 * u * f, y); g.lineTo(x - 8.6 * u * f, y); g.lineTo(x - 5 * u, y - 30 * u); g.closePath(); g.fill(); g.restore(); }

// ---- small drawings, as SVG in the colour of the text around them ----
const path = (o, k, dx, dy, tol = 1.5) => pointsOf(o, tol).map(([u, z], i) => `${i ? 'L' : 'M'}${(dx + (o.s * CELL + u) * k).toFixed(1)} ${(dy - z * k).toFixed(1)}`).join('') + 'Z';
// a whole arrangement, w wide
export function miniature(q, w, pad = 2) {
  const k = (w - pad * 2) / (WALL.L * CELL), h = Math.ceil(WALL.H * k) + 7, y = h - 4, bad = q.hits || conflicts(q.list), all = (f) => q.list.filter((o, i) => f(i)).map((o) => path(o, k, pad, y)).join('');
  const marks = [...bad.keys()].flatMap((i) => { const o = q.list[i]; return WALL.columns.filter(([c, d]) => c < o.s + o.width && d > o.s).map(([c, d]) => { const x = pad + ((c + d) / 2) * CELL * k; return `M${x.toFixed(1)} ${y}V${(y - o.head * k * 0.62).toFixed(1)}`; }); }).join('');
  return `<svg class="mini" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true"><path class="m-wall" d="M${pad} ${y}V${(y - WALL.H * k).toFixed(1)}H${w - pad}V${y}"/><path class="m-open" d="${all(() => true)}"/>${marks ? `<path class="m-bad" d="${marks}"/>` : ''}<path class="m-ground" d="M0 ${y}H${w}"/></svg>`;
}
// one opening in its piece of wall: what the shape is, at a glance. fill: 'glass' | 'none'
export function glyph(o, { w = 34, h = 34, fill = null } = {}) {
  const span = Math.max(widthIn(o) * 1.5, (o.head + 26) * (w / h) * 0.92), k = (w - 2) / span, y = h - 4, x = w / 2 - (widthIn(o) * k) / 2, d = path({ ...o, s: 0 }, k, x, y, 0.6), f = fill || o.fill; const c = w / 2, zs = y - spring(o) * k, b = x + widthIn(o) * k;
  return `<svg class="glyph" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true"><path class="g-seen" d="M2 ${y}V4H${w - 2}V${y}"/><path class="g-hole" d="${d}"/>${f === 'glass' ? `<path class="g-seen" d="M${c} ${(y - o.head * k).toFixed(1)}V${(y - o.sill * k).toFixed(1)}M${x.toFixed(1)} ${zs.toFixed(1)}H${b.toFixed(1)}"/>` : ''}<path class="g-cut" d="${d}"/><path class="g-cut" d="M1 ${y}H${w - 1}"/></svg>`;
}
export { solve };
