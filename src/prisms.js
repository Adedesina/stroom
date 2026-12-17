// Pure geometry shared by the 3D view and the 2D section drawing (no three.js).
import { ringArea } from './walls.js';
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
export function wallPrisms(geo, cut = false) {
  const out = [];
  for (const g of geo.walls.values()) {
    const top = cut ? Math.min(CUT, g.h / 12) : g.h / 12;
    out.push({ id: g.id, part: 'wall', rings: g.rings, y0: 0, y1: top, h: g.h });
    for (const o of g.openings) {
      const sill = (o.sill ?? SILL * 12) / 12, head = Math.min(g.h / 12, (o.head ?? HEAD * 12) / 12);
      const pieces = o.kind === 'window' ? [[0, sill, 'sill'], [head, g.h / 12, 'head'], [sill, head, 'glass']] : [[DOOR_H, g.h / 12, 'head']];
      for (const [a, b, part] of pieces) { const y1 = Math.min(b, top); if (y1 > a) out.push({ id: g.id, part, rings: part === 'glass' && o.glass ? o.glass : o.rings, y0: a, y1, kind: o.kind }); }
    }
  }
  return out;
}
