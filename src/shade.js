// The neighbours' shadows. A point at height z is out of the sun when the line from it toward the sun runs into a neighbouring
// building below that building's top. On a level plane that is the same as: the point lies inside the building's footprint swept
// away from the sun by (height - z) / tan(altitude). Each edge of the footprint sweeps a parallelogram, so the test is exact for
// any footprint, convex or not. Plan units throughout, as the site is drawn: grid squares of half a foot, x right, y down; sun.dx, sun.dy
// point toward the sun (sun.js). Heights are in the same squares, so that a height over tan(altitude) is a length on the plan.
const M_SQ = 1 / (0.3048 * 0.5);

// the buildings around the lot that can cast a shadow: not the ones on the lot itself, nor ones drawn only as a ground outline
export function neighboursOf(G) {
  if (!G?.buildings) return [];
  if (G._nb) return G._nb;
  const out = [];
  for (const b of G.buildings) {
    if (b.onLot || b.way || !(b.height_m > 0) || !b.P || b.P.length < 3) continue;
    const X = b.P.map((p) => p[0]), Y = b.P.map((p) => p[1]);
    const lv = +(b.osm?.['building:levels'] || 0);
    out.push({ id: b.id, P: b.P, h: b.height_m * M_SQ, hFt: b.height_m / 0.3048, storeys: lv > 0 ? lv : null, x0: Math.min(...X), x1: Math.max(...X), y0: Math.min(...Y), y1: Math.max(...Y) });
  }
  Object.defineProperty(G, '_nb', { value: out, enumerable: false });
  return out;
}

// the shadows the buildings cast onto the plane at height z (squares) with the sun where it is; only those that reach the box [x0, y0, x1, y1]
export function shadowsOf(blds, sun, z = 0, box = null) {
  if (!sun?.up || !blds?.length) return [];
  const out = [];
  for (const b of blds) {
    const L = (b.h - z) / sun.tanAlt; if (!(L > 0)) continue;
    const ox = -sun.dx * L, oy = -sun.dy * L;
    const x0 = Math.min(b.x0, b.x0 + ox), x1 = Math.max(b.x1, b.x1 + ox), y0 = Math.min(b.y0, b.y0 + oy), y1 = Math.max(b.y1, b.y1 + oy);
    if (box && (x1 < box[0] || x0 > box[2] || y1 < box[1] || y0 > box[3])) continue;
    out.push({ b, P: b.P, ox, oy, x0, y0, x1, y1 });
  }
  return out;
}

// the building whose shadow the point (plan squares) is in, or null
export function shadedBy(S, x, y) {
  for (const s of S) if (x >= s.x0 && x <= s.x1 && y >= s.y0 && y <= s.y1 && inSwept(s, x, y)) return s.b;
  return null;
}

function inSwept(s, x, y) {
  const P = s.P, n = P.length;
  if (inPoly(P, x, y)) return true;
  for (let i = 0; i < n; i++) if (inPara(P[i], P[(i + 1) % n], s.ox, s.oy, x, y)) return true;
  return false;
}
// the parallelogram a, c, c + o, a + o: the point is a + u (c - a) + v o with u and v between 0 and 1
function inPara(a, c, ox, oy, x, y) {
  const ex = c[0] - a[0], ey = c[1] - a[1], det = ex * oy - ey * ox; if (Math.abs(det) < 1e-9) return false;
  const px = x - a[0], py = y - a[1], u = (px * oy - py * ox) / det, v = (ex * py - ey * px) / det;
  return u >= 0 && u <= 1 && v >= 0 && v <= 1;
}
function inPoly(P, x, y) {
  let k = false;
  for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, yi] = P[i], [xj, yj] = P[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) k = !k; }
  return k;
}
