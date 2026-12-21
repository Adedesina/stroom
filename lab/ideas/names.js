// names.js: where a room's name stands. The rule of a drawn plan: a name lies whole on clear floor, or it is left out. It is never cut by
// furniture and never crosses a wall. Name and area if both fit, else the name, else nothing (the lens still says which room it is).
const PAD = 0.7;
export const FONT = '500 11px "Helvetica Neue", Helvetica, Arial, sans-serif', AREA = '400 10px "Helvetica Neue", Helvetica, Arial, sans-serif';
const m = document.createElement('canvas').getContext('2d'), W = new Map(), wide = (t, f) => { const k = f + t; if (!W.has(k)) { m.font = f; W.set(k, m.measureText(t).width); } return W.get(k); };
export const areaOf = (r) => `${Math.round(r.area).toLocaleString('en-US')} SF`;
// which half-foot squares of a room are floor with nothing on them, summed so that any rectangle is one subtraction
function free(r, solid) {
  const [x0, y0, x1, y1] = r.box, w = x1 - x0, h = y1 - y0, F = new Uint8Array(w * h), T = new Int32Array((w + 1) * (h + 1)); for (const [x, y] of r.cells) if (!solid(x + 0.5, y + 0.5) && !(/^Open to below/.test(r.name) && Math.min(Math.abs((x + 0.5 - x0) / w - (y + 0.5 - y0) / h), Math.abs((x + 0.5 - x0) / w - 1 + (y + 0.5 - y0) / h)) < 1.2 / Math.min(w, h))) F[(y - y0) * w + x - x0] = 1;
  for (let y = 0; y < h; y++) for (let x = 0, s = 0; x < w; x++) { s += F[y * w + x]; T[(y + 1) * (w + 1) + x + 1] = T[y * (w + 1) + x + 1] + s; }
  return { x0, y0, w, h, T };
}
export class Names {
  plan(rooms, solid) { this.rooms = rooms.filter((r) => r.name).map((r) => ({ r, f: free(r, solid) })); this.at = null; }
  // the clear place nearest the middle of the room
  spot({ f }, tw, th) {
    const w = Math.ceil(tw + 2 * PAD), h = Math.ceil(th + PAD); if (w > f.w || h > f.h) return null; let best = null, n = f.w + 1;
    for (let y = 0; y + h <= f.h; y++) for (let x = 0; x + w <= f.w; x++) { if (f.T[(y + h) * n + x + w] - f.T[y * n + x + w] - f.T[(y + h) * n + x] + f.T[y * n + x] !== w * h) continue; const d = Math.hypot(x + w / 2 - f.w / 2, y + h / 2 - f.h / 2); if (!best || d < best.d) best = { d, x: f.x0 + x + w / 2, y: f.y0 + y + h / 2 }; }
    return best;
  }
  // rooms of one kind are told the same way: areas are given for all the bedrooms or for none of them
  lay(scale) {
    if (!this.rooms || this.at === scale) return false; this.at = scale; this.list = []; this.hid = 0; const kind = (r) => r.name.replace(/ \d+$/, ''), all = new Map(), two = new Map();
    for (const q of this.rooms) { const s = this.spot(q, Math.max(wide(q.r.name, FONT), wide(areaOf(q.r), AREA)) / scale, 26 / scale), k = kind(q.r); two.set(q, s); all.set(k, (all.get(k) ?? true) && !!s); }
    for (const q of this.rooms) {
      const { r } = q, w = r.name.split(' '), cut = w.length > 1 ? [w.slice(0, -1).join(' '), w.at(-1)] : null, a = all.get(kind(r)) && two.get(q), s = a || this.spot(q, wide(r.name, FONT) / scale, 11 / scale), b = !s && cut && this.spot(q, Math.max(...cut.map((t) => wide(t, FONT))) / scale, 24 / scale);
      if (s) this.list.push({ id: r.id, x: s.x, y: s.y, rows: a ? [r.name, areaOf(r)] : [r.name], area: !!a, w: wide(r.name, FONT) }); else if (b) this.list.push({ id: r.id, x: b.x, y: b.y, rows: cut, w: wide(cut[0], FONT) }); else {
        // a narrow room: the name is turned to run along it, as on a drawn plan
        const t = this.spot(q, 11 / scale, wide(r.name, FONT) / scale); if (t) this.list.push({ id: r.id, x: t.x, y: t.y, rows: [r.name], w: 13, up: wide(r.name, FONT) }); else this.hid++;
      }
    }
    return true;
  }
  // strength(id, box) lets a name step back: other rooms while one is looked at, or a name with a size line through it
  draw(g, v, ink, W_, H_, strength) {
    g.save(); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = ink;
    for (const q of this.list || []) {
      const x = v.ox + q.x * v.scale, y = v.oy + q.y * v.scale, n = q.rows.length, h = 13; if (x < -80 || y < -30 || x > W_ + 80 || y > H_ + 30) continue; const a = strength(q.id, q.up ? { x: x - 7, y: y - q.up / 2, w: 14, h: q.up } : { x: x - q.w / 2 - 3, y: y - n * 7, w: q.w + 6, h: n * 14 }); if (a < 0.02) continue;
      if (q.up) { g.save(); g.translate(x, y); g.rotate(-Math.PI / 2); g.font = FONT; g.globalAlpha = a; g.fillText(q.rows[0], 0, 0); g.restore(); continue; }
      q.rows.forEach((t, i) => { const small = q.area && i; g.font = small ? AREA : FONT; g.globalAlpha = small ? a * 0.66 : a; g.fillText(t, x, y + (i - (n - 1) / 2) * h); });
    } g.restore();
  }
}
