// seat.js: where the card of a selected thing stands. Three rules, in this order:
// near:  never farther off than REACH, and never on the thing itself, its sizes, its handle or another panel.
// clear: of the places left, the one that hides least of the furniture next to it, then least of the room names, then least wall.
// still: the side it had last time is kept unless another is clearly better. While the view moves the card travels with its thing.
import { touches } from './place.js';
export const REACH = 64; const PAD = 14, NEAR = [14, 26, 40, 52, REACH], SIDES = ['right', 'left', 'above', 'below'];
const common = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
const clip = (b, W, H) => { const x = Math.max(0, b.x), y = Math.max(0, b.y); return { x, y, w: Math.max(1, Math.min(W, b.x + b.w) - x), h: Math.max(1, Math.min(H, b.y + b.h) - y) }; };
// a seat is a side, a distance and a shift along that side, so it holds while the view slides or the scale changes
export function at(seat, box, w, h, W, H) {
  const b = clip(box, W, H), cx = b.x + b.w / 2 + seat.slide, cy = b.y + b.h / 2 + seat.slide, g = seat.gap;
  const [x, y] = { right: [b.x + b.w + g, cy - h / 2], left: [b.x - g - w, cy - h / 2], above: [cx - w / 2, b.y - g - h], below: [cx - w / 2, b.y + b.h + g] }[seat.side];
  return { x: Math.max(PAD, Math.min(Math.max(PAD, W - w - PAD), x)), y: Math.max(PAD, Math.min(Math.max(PAD, H - h - PAD), y)), w, h };
}
// own: the thing with its sizes and handle. taken: the other panels
export const free = (r, own, taken) => !own.some((o) => touches(r, o, 5)) && !taken.some((t) => touches(r, t, 8));
export function cost(r, near) {
  let hid = 0, names = 0, wall = 0; for (const p of near.pieces) { const c = common(r, p); if (c) hid += 0.5 * c / (r.w * r.h) + 0.2 * c / (p.w * p.h); } for (const n of near.names) names += common(r, n) / (n.w * n.h); let run = 0; for (const s of near.walls) { const c = common(r, s); wall += c; if (c) run += Math.max(Math.min(r.x + r.w, s.x + s.w) - Math.max(r.x, s.x), Math.min(r.y + r.h, s.y + s.h) - Math.max(r.y, s.y)); }
  // a wall is thin but black: what counts is how far it runs under the words, most of all under a card opened in full
  return hid + names * 0.35 + (wall / (r.w * r.h)) * 1.2 + Math.min(0.9, (run / Math.max(r.w, r.h)) * (near.full ? 0.6 : 0.25));
}
export function choose(box, w, h, W, H, own, taken, near, last = null, hold = 0.4) {      // hold: how much the side it had is worth. Less for a new thing than for the same one
  const b = clip(box, W, H); let best = null; for (const side of SIDES) { const flat = side === 'above' || side === 'below', span = (flat ? b.w + w : b.h + h) / 2 - 18, reach = Math.min(span, (flat ? w : h) / 2 + 150), step = Math.max(8, reach / 9);
    for (const gap of NEAR) for (let i = -9; i <= 9; i++) { const slide = Math.round(i * step); if (Math.abs(slide) > reach + 1) continue; const seat = { side, gap, slide }, r = at(seat, box, w, h, W, H); if (!free(r, own, taken)) continue; const away = Math.max(b.x - r.x - w, r.x - b.x - b.w, b.y - r.y - h, r.y - b.y - b.h); if (away > REACH + 1) continue;
      const c = cost(r, near) + (Math.max(0, away) / REACH) * 0.06 + (Math.abs(slide) / reach) * 0.06 + (last && last !== side ? hold : 0) + SIDES.indexOf(side) * 0.004; if (!best || c < best.c) best = { ...seat, c }; } }
  return best;
}
// what lies round the thing, in pixels of the window
export function around(e, own, box, w, h) {
  const k = e.view.scale, M = REACH + 8, R = { x: box.x - w - M, y: box.y - h - M, w: box.w + 2 * (w + M), h: box.h + 2 * (h + M) }, px = (p) => e.px(p), bb = (P) => { const q = P.map(px), x = Math.min(...q.map((a) => a[0])), y = Math.min(...q.map((a) => a[1])); return { x, y, w: Math.max(...q.map((a) => a[0])) - x, h: Math.max(...q.map((a) => a[1])) - y }; };
  const pieces = e.pieces.filter((p) => p.id !== e.sel?.id).map((p) => bb(e.corners(p))).filter((r) => touches(r, R)), names = (e.names || []).map(([x0, y0, x1, y1]) => { const [x, y] = px([x0, y0]); return { x, y, w: (x1 - x0) * k, h: (y1 - y0) * k }; }).filter((r) => touches(r, R)), walls = [];
  for (const l of e.lined_()) { for (let i = 1; i < l.P.length; i++) { const r = bb([l.P[i - 1], l.P[i]]), t = Math.max(1, l.t * k); r.x -= t; r.y -= t; r.w += 2 * t; r.h += 2 * t; if (!touches(r, R)) continue; const n = Math.ceil(Math.min(r.w, r.h) / (2 * t + 6)); if (n < 2) { walls.push(r); continue; } const a = px(l.P[i - 1]), z = px(l.P[i]); for (let j = 0; j < n; j++) { const f = (v) => [a[0] + (z[0] - a[0]) * v, a[1] + (z[1] - a[1]) * v], p = f(j / n), q = f((j + 1) / n); walls.push({ x: Math.min(p[0], q[0]), y: Math.min(p[1], q[1]), w: Math.abs(p[0] - q[0]) + 2 * t, h: Math.abs(p[1] - q[1]) + 2 * t }); } } }
  return { pieces, names, walls };
}
// the thing, its sizes and its turning handle, which stand where frameOf() in scene/editor.js draws them
export function ownOf(e, box) {
  const L = [{ x: box.x - 4, y: box.y - 4, w: box.w + 8, h: box.h + 8 }], S = e.sel, p = S?.kind === 'piece' && e.pieces.find((q) => q.id === S.id); if (!p) { if (S?.kind === 'wall') for (const b of e.ov.H.values()) if (b._h) L.push({ x: b._h.x - 9, y: b._h.y - 9, w: 18, h: 18 }); return L; }
  const q = e.corners(p, 4 / e.k).map((c) => e.px(c)), o = e.px([p.x, p.y]), out = (a, b, d) => { const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], l = Math.hypot(m[0] - o[0], m[1] - o[1]) || 1; return [m[0] + ((m[0] - o[0]) / l) * d, m[1] + ((m[1] - o[1]) / l) * d]; }, up = out(q[0], q[1], 24), tag = ([x, y], w = 46) => L.push({ x: x - w / 2, y: y - 10, w, h: 20 }); L.push({ x: up[0] - 12, y: up[1] - 12, w: 24, h: 24 });
  if (Math.max(p.w, p.d) * e.k >= 34) { tag(out(q[2], q[3], 15)); tag(out(q[1], q[2], 28)); if (Math.round((p.ang * 180) / Math.PI) % 360) tag([up[0], up[1] - 20], 38); } return L;
}
