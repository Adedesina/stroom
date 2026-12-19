// Pure geometry shared by the 3D view and the 2D section drawing (no three.js).
import { ringArea, wallOutline } from './walls.js';
export const DOOR_H = 80 / 12, SILL = 30 / 12, HEAD = 84 / 12, CUT = 4;

// Group rings into outlines with holes: a ring is a hole of the smallest ring of the other sign that contains it.
export function shapesOf(rings) {
  if (!rings.length) return [];
  const big = rings.reduce((a, r) => (Math.abs(ringArea(r)) > Math.abs(ringArea(a)) ? r : a));
  const outSign = Math.sign(ringArea(big));
  const outers = rings.filter((r) => Math.sign(ringArea(r)) === outSign).map((r) => ({ outer: r, holes: [] }));
  for (const h of rings.filter((r) => Math.sign(ringArea(r)) !== outSign)) {
    const host = outers.filter((o) => inside(h[0], o.outer)).sort((a, b) => Math.abs(ringArea(a.outer)) - Math.abs(ringArea(b.outer)))[0];
    if (host) host.holes.push(h);
  }
  return outers;
}
function inside([x, y], r) { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; }

// Every solid piece to extrude: the walls, and the pieces that fill their openings (door heads, window sills and heads, glass)
// clearIn (levels): the height up to the slab above. A wall with no height of its own rises to it; a taller one stops
// under it; a lower one (a half wall, a counter wall) keeps its own height.
export function wallPrisms(geo, cut = false, clearIn = null) {
  const out = [];
  for (const g0 of geo.walls.values()) {
    const g = clearIn == null ? g0 : { ...g0, h: g0.w && g0.w.height != null ? Math.min(g0.w.height, clearIn) : clearIn };
    const top = cut ? Math.min(CUT, g.h / 12) : g.h / 12;
    out.push({ id: g.id, part: 'wall', rings: g.rings, y0: 0, y1: top, h: g.h });
    for (const o of g.openings) {
      const sill = (o.sill ?? SILL * 12) / 12, head = Math.min(g.h / 12, (o.head ?? HEAD * 12) / 12);
      const pieces = o.kind === 'window' ? [[0, sill, 'sill'], [head, g.h / 12, 'head'], [sill, head, 'glass']] : [[DOOR_H, g.h / 12, 'head']];
      for (const [a, b, part] of pieces) { const y1 = Math.min(b, top); if (y1 > a) out.push({ id: g.id, part, rings: part === 'glass' && o.glass ? o.glass : o.rings, y0: a, y1, kind: o.kind }); }
      // curtain wall mullions and frames (full height, square to the wall), and transoms along each pane
      const quad = (p, t, along, across) => { const n = [-t[1], t[0]]; return [[p[0] - t[0] * along - n[0] * across, p[1] - t[1] * along - n[1] * across], [p[0] + t[0] * along - n[0] * across, p[1] + t[1] * along - n[1] * across], [p[0] + t[0] * along + n[0] * across, p[1] + t[1] * along + n[1] * across], [p[0] - t[0] * along + n[0] * across, p[1] - t[1] * along + n[1] * across]]; };
      if (o.mullions) o.mullions.forEach((p, i) => { const mw = Math.max(o.mullW || 0, 0.15) / 2; out.push({ id: g.id, part: 'mull', rings: [quad(p, o.mullT[i], mw, g.t / 2)], y0: 0, y1: top, kind: 'mull' }); });
      if (o.transoms && o.panes) for (const h of o.transoms) for (const pn of o.panes) {
        const a = pn[0], b = pn[pn.length - 1];
        const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 1e-6) continue; const t = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        const y = h / 12, hw = Math.max(o.mullW || 0.2, 0.15) * 0.25; if (y < top) out.push({ id: g.id, part: 'mull', rings: pn.length > 2 ? wallOutline(pn, g.t * 0.7) : [quad(m, t, L / 2, g.t * 0.35)], y0: y - hw, y1: Math.min(top, y + hw), kind: 'mull' });
      }
    }
  }
  return out;
}
