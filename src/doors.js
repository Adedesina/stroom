// doors.js: what a door is made of, for the 3D view, the drawings and the 2D section (no three.js). A door used to be a hole in the wall there.
// It is made from the door the plan already has (openings.js, doorShape): the same jambs, the same hinge, the same way it opens, one leaf or a pair. Nothing is kept
// but what the door itself says: width, hinge, swing, glass, and a colour if a person chose one (look.color).
//   shut   it stands in its frame, flush with the side it opens to
//   open   square to the wall, where the plan draws it: used when the walls are cut open at 4 ft, so that the rooms still read as joined
// Pieces are { id, m, ring: four plan corners in cells, z0, z1 in inches, bare?, lines? }, the shape closets have too (casework.js):
//   m = 'frame' | 'leaf' | 'glass' | 'metal'; bare = drawn without its edges; lines = the panels on its two faces, [[x, y, z], [x, y, z]]
import { RULES, CELL_IN } from './rules.js';
import { DOOR_H, CUT } from './prisms.js';

const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];

export function doorPieces(geo, { open = false, cut = false, clearIn = null } = {}) {
  const out = []; for (const g of geo.walls.values()) for (const o of g.openings) if (o.leaf && !o.leaf.bare) out.push(...doorOf({ id: o.id, ...o.leaf }, g, { open, cut, clearIn }));
  return out;
}
export function doorOf(o, g, { open = false, cut = false, clearIn = null } = {}) {
  const R = RULES.doorLeaf, wall = Math.min(g.w?.height ?? clearIn ?? g.h, clearIn ?? Infinity), H = Math.min(DOOR_H * 12, wall), top = cut ? Math.min(H, CUT * 12) : H, T = g.t * CELL_IN, out = [];
  if (H < 12) return out;
  // u along the way from hinge to handle, d the way it opens, both in inches from the hinge on the wall's middle line
  const side = (hinge, other, way) => { const L = Math.hypot(other[0] - hinge[0], other[1] - hinge[1]), c = [(other[0] - hinge[0]) / L, (other[1] - hinge[1]) / L]; let n = [-c[1], c[0]]; if (n[0] * way[0] + n[1] * way[1] < 0) n = [-n[0], -n[1]]; return { L: L * CELL_IN, at: (u, d) => [hinge[0] + (c[0] * u + n[0] * d) / CELL_IN, hinge[1] + (c[1] * u + n[1] * d) / CELL_IN] }; };
  const put = (m, ring, z0, z1, x = {}) => { z1 = Math.min(z1, top); if (z1 - z0 > 0.01) out.push({ id: o.id, wall: g.id, m, ring, z0, z1, ...(o.look?.color && m === 'leaf' ? { color: o.look.color } : {}), ...x }); };
  const box = (F, m, u0, u1, d0, d1, z0, z1, x) => put(m, [F.at(u0, d0), F.at(u1, d0), F.at(u1, d1), F.at(u0, d1)], z0, z1, x), f = R.lining, half = T / 2;
  if (o.lift) {      // two panels that slide apart, in the middle of the wall
    const [a, b] = [o.P[0], o.P[o.P.length - 1]], F = side(a, b, [0, 1]), k = R.value / 2; box(F, 'metal', 0, F.L / 2, -k, k, 0, H); box(F, 'metal', F.L / 2, F.L, -k, k, 0, H); return out;
  }
  const way = [o.tip[0] - o.hingeP[0], o.tip[1] - o.hingeP[1]], pair = o.twin, A = side(o.hingeP, pair ? pair.hingeP : o.otherP, way);
  if (A.L < 4 * f + 6) return out;
  box(A, 'frame', 0, f, -half, half, 0, H); box(A, 'frame', A.L - f, A.L, -half, half, 0, H); if (!cut || top >= H) box(A, 'frame', f, A.L - f, -half, half, H - f, H);
  const leaf = (F, end) => {      // end: how far from the hinge the leaf reaches
    const w = end - f - 0.125, h = H - f - 0.125, t = R.value, d1 = Math.max(half - 0.25, t / 2), at = open ? (u, d) => F.at(f + (d1 - d), u) : (u, d) => F.at(f + u, d), L = { at }, d0 = d1 - t, glass = o.glazed;
    if (glass) {
      const s = Math.min(4, w / 4); box(L, 'leaf', 0, s, d0, d1, 0, h); box(L, 'leaf', w - s, w, d0, d1, 0, h); box(L, 'leaf', s, w - s, d0, d1, 0, Math.min(9, h / 4)); box(L, 'leaf', s, w - s, d0, d1, h - 4, h); box(L, 'glass', s, w - s, (d0 + d1) / 2 - 0.25, (d0 + d1) / 2 + 0.25, Math.min(9, h / 4), h - 4, { bare: true });
    } else {
      const lines = [], s = Math.min(4.5, w / 5); if (h > 60 && w > 15) for (const [z0, z1] of [[8, 34], [41, h - 5]]) for (const d of [d0 - 0.06, d1 + 0.06]) {
        const P = (u, z) => [...at(u, d), Math.min(z, top)], c = [P(s, z0), P(w - s, z0), P(w - s, z1), P(s, z1)]; for (let i = 0; i < 4; i++) if (!(i === 2 && z1 > top)) lines.push([c[i], c[(i + 1) % 4]]);
      }
      box(L, 'leaf', 0, w, d0, d1, 0, h, { lines });
    }
    for (const [a, b, c] of [[d1, d1 + 1.6, d1 + 2.2], [d0, d0 - 1.6, d0 - 2.2]]) { box(L, 'metal', w - 3.2, w - 2.3, Math.min(a, b), Math.max(a, b), R.handle - 0.45, R.handle + 0.45, { bare: true }); box(L, 'metal', w - 7, w - 2.3, Math.min(b, c), Math.max(b, c), R.handle - 0.45, R.handle + 0.45, { bare: true }); }
  };
  if (pair) { leaf(A, A.L / 2); leaf(side(pair.hingeP, mid(o.hingeP, pair.hingeP), way), A.L / 2); } else leaf(A, A.L - f);
  return out;
}
