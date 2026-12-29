// doors.js: what a door is made of, for the 3D view, the drawings and the 2D section (no three.js). A door used to be a hole in the wall there.
// It is made from the door the plan already has (openings.js, doorShape): the same jambs, the same hinge, the same way it opens, one leaf or a pair. Nothing is kept
// but what the door itself says: width, hinge, swing, glass, and a colour if a person chose one (look.color).
//   shut   it stands in its frame, flush with the side it opens to
//   open   square to the wall, where the plan draws it: used when the walls are cut open at 4 ft, so that the rooms still read as joined
// Pieces are { id, m, ring: four plan corners in cells, z0, z1 in inches, bare?, lines? }, the shape closets have too (casework.js):
// A piece of a door with a curved top also has mesh: the solid itself, in the plan's inches (ring, z0 and z1 are then the box round it)
//   m = 'frame' | 'leaf' | 'glass' | 'metal'; bare = drawn without its edges; lines = the panels on its two faces, [[x, y, z], [x, y, z]]
import { LEAF_MAX } from './openings.js';
import { RULES, CELL_IN } from './rules.js';
import { DOOR_H, CUT } from './prisms.js';
import { designOf, archParts, solids } from './joinery.js';
import { holesOf, doorCut } from './pattern.js';
import { pierced } from './csg.js';
import { riseOf } from './profile.js';
import { plate, mapped } from './loft.js';
import { difference, intersect } from './walls.js';

const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];

export function doorPieces(geo, { open = false, cut = false, clearIn = null } = {}) {
  const out = []; for (const g of geo.walls.values()) for (const o of g.openings) if (o.leaf && !o.leaf.bare) out.push(...doorOf({ id: o.id, ...o.leaf }, g, { open, cut, clearIn }));
  return out;
}
// A door as high as a wall with nothing over it is a gate: two posts and no head
export const isGate = (d, w, clearIn) => !!doorCut(d) && w?.height != null && (d.head ?? DOOR_H * 12) >= w.height - 0.5 && (clearIn == null || w.height < clearIn - 1);
// The leaf that is cut, as it is made below: its outline, how many there are and where each starts along the opening, inches. d: the part of a door its leaves are in
export function cutLeaf(d, gate) {
  const f = RULES.doorLeaf.lining, L = d.width * CELL_IN, H = d.head ?? DOOR_H * 12, how = d.make?.opens || 'swing', two = L > LEAF_MAX || how === 'slide'; if (L < 4 * f + 6) return null;
  if (how === 'swing' && d.shape && riseOf({ width: d.width, head: H, shape: d.shape }) > 0.01) { const Q = archParts({ L, head: H, shape: d.shape, two: L > LEAF_MAX, style: 'flush' }); return Q.body.length === 1 ? { ring: Q.body[0], n: L > LEAF_MAX ? 2 : 1, from: [0, 0], arch: true } : null; }
  const end = how === 'slide' ? (L - 2 * f) / 2 + 1 + f : two ? L / 2 : L - f, m = how === 'fold' ? (end - f - 0.125) / 2 + f : how === 'barn' ? end + 2 : end, w = m - f - 0.125, h = H - (gate ? 0 : f + 0.125), n = (two ? 2 : 1) * (how === 'fold' ? 2 : 1), a = how === 'barn' ? f - 1 : f;
  return { ring: [[0, 0], [w, 0], [w, h], [0, h]], n, from: how === 'fold' ? [a, a + w + 0.125] : [a] };
}
export function doorOf(o, g, { open = false, cut = false, clearIn = null } = {}) {
  const R = RULES.doorLeaf, wall = Math.min(g.w?.height ?? clearIn ?? g.h, clearIn ?? Infinity), H = Math.min(o.top ?? o.head ?? DOOR_H * 12, wall), top = cut ? Math.min(H, CUT * 12) : H, T = g.t * CELL_IN, out = [];
  if (H < 12) return out; const tint = doorCut(o) && (o.make.color || o.look?.color);      // the frame of a leaf that is cut goes with it, unless it has a color of its own
  // u along the way from hinge to handle, d the way it opens, both in inches from the hinge on the wall's middle line
  const side = (hinge, other, way) => { const L = Math.hypot(other[0] - hinge[0], other[1] - hinge[1]), c = [(other[0] - hinge[0]) / L, (other[1] - hinge[1]) / L]; let n = [-c[1], c[0]]; if (n[0] * way[0] + n[1] * way[1] < 0) n = [-n[0], -n[1]]; return { L: L * CELL_IN, at: (u, d) => [hinge[0] + (c[0] * u + n[0] * d) / CELL_IN, hinge[1] + (c[1] * u + n[1] * d) / CELL_IN] }; };
  const put = (m, ring, z0, z1, x = {}) => { z1 = Math.min(z1, x.high && !cut ? wall : top); if (z1 - z0 > 0.01) out.push({ id: o.id, m, ring, z0, z1, ...(tint && m === 'frame' ? { color: tint } : o.look?.color && m === 'leaf' ? { color: o.look.color } : {}), ...x }); };
  const box = (F, m, u0, u1, d0, d1, z0, z1, x) => put(m, [F.at(u0, d0), F.at(u1, d0), F.at(u1, d1), F.at(u0, d1)], z0, z1, x), f = R.lining, half = T / 2;
  if (o.lift) {      // two panels that slide apart, in the middle of the wall
    const [a, b] = [o.P[0], o.P[o.P.length - 1]], F = side(a, b, [0, 1]), k = R.value / 2; box(F, 'metal', 0, F.L / 2, -k, k, 0, H); box(F, 'metal', F.L / 2, F.L, -k, k, 0, H); return out;
  }
  const way = [o.tip[0] - o.hingeP[0], o.tip[1] - o.hingeP[1]], pair = o.twin, A = side(o.hingeP, pair ? pair.hingeP : o.otherP, way);
  if (A.L < 4 * f + 6) return out;
  const H0 = o.head ?? DOOR_H * 12, round = o.shape && !o.how?.match(/^(slide|pocket|barn|fold)$/) ? riseOf({ width: A.L / CELL_IN, head: H0, shape: o.shape }) : 0;
  if (round > 0.01 && top > H0 - round + 0.05) return arched(o, { A, B: pair && side(pair.hingeP, o.hingeP, way), H0, top, half, open, out, tint });
  const P0 = doorCut(o), gate = isGate(o, g.w, clearIn);
  box(A, 'frame', 0, f, -half, half, 0, H); box(A, 'frame', A.L - f, A.L, -half, half, 0, H); if (!gate && (!cut || top >= H)) box(A, 'frame', f, A.L - f, -half, half, H - f, H);
  // where the leaf is that slides: from: its start along the opening, deep: the middle of it across the wall
  const how = o.how && o.how !== 'swing' ? o.how : null, leaf = (F, end, { from = f, deep = null, start = 0, bent = null, plain = false } = {}) => {      // end: how far from the hinge the leaf reaches
    const w = end - f - 0.125 - start, h = H - (gate ? 0 : f + 0.125), t = R.value, d1 = deep != null ? deep + t / 2 : Math.max(half - 0.25, t / 2), at = bent || (how ? (u, d) => F.at(from + u, d) : open ? (u, d) => F.at(f + (d1 - d), u) : (u, d) => F.at(f + u, d)), L = { at }, d0 = d1 - t, glass = o.glazed, D = glass || P0 ? null : designOf(o.make?.style, w, h);
    if (P0) {      // a design cut through it (pattern.js): one solid, and the walls of its holes are part of it
      const R0 = [[0, 0], [w, 0], [w, h], [0, h]], Hs = holesOf(R0, P0).holes, bits = h > top ? solids(intersect([R0, ...Hs.map((r) => [...r].reverse())], [[[-9, -9], [w + 9, -9], [w + 9, top], [-9, top]]])) : [{ outer: R0, holes: Hs }];
      for (const b of bits) { const q = pierced(b.outer, b.holes, d0, d1); if (!q.say) out.push({ id: o.id, m: 'leaf', mesh: mapped(q, ([u, d, z]) => { const p = at(u, d); return [p[0] * CELL_IN, p[1] * CELL_IN, z]; }), ring: [at(0, d0), at(w, d0), at(w, d1), at(0, d1)], z0: 0, z1: Math.min(h, top), ...(o.look?.color ? { color: o.look.color } : {}) }); }
    } else if (glass) {
      const s = Math.min(4, w / 4); box(L, 'leaf', 0, s, d0, d1, 0, h); box(L, 'leaf', w - s, w, d0, d1, 0, h); box(L, 'leaf', s, w - s, d0, d1, 0, Math.min(9, h / 4)); box(L, 'leaf', s, w - s, d0, d1, h - 4, h); box(L, 'glass', s, w - s, (d0 + d1) / 2 - 0.25, (d0 + d1) / 2 + 0.25, Math.min(9, h / 4), h - 4, { bare: true });
    } else {
      const lines = []; for (const [s, z0, e, z1] of [...D.lines, ...D.panes]) for (const d of [d0 - 0.06, d1 + 0.06]) {
        const P = (u, z) => [...at(u, d), Math.min(z, top)], c = [P(s, z0), P(e, z0), P(e, z1), P(s, z1)]; for (let i = 0; i < 4; i++) if (!(i === 2 && z1 > top)) lines.push([c[i], c[(i + 1) % 4]]);
      }
      if (!D.panes.length) box(L, 'leaf', 0, w, d0, d1, 0, h, { lines });
      else {      // solid all round its glass, in bands from pane to pane
        const Z = [...new Set([0, h, ...D.panes.flatMap((p) => [p[1], p[3]])])].sort((a, b) => a - b); let first = true; for (let i = 0; i + 1 < Z.length; i++) { const m = (Z[i] + Z[i + 1]) / 2, row = D.panes.filter((p) => p[1] < m && p[3] > m).sort((a, b) => a[0] - b[0]); let u = 0; for (const p of [...row, [w]]) { if (p[0] - u > 0.02) { box(L, 'leaf', u, p[0], d0, d1, Z[i], Z[i + 1], first ? { lines, bare: true } : { bare: true }); first = false; } u = p[2]; } }
        for (const p of D.panes) box(L, 'glass', p[0], p[2], (d0 + d1) / 2 - 0.25, (d0 + d1) / 2 + 0.25, p[1], p[3], { bare: true });
      }
    }
    if (plain) return; if (how === 'slide' || how === 'pocket') { box(L, 'metal', w - 3, w - 2, d0 - 0.08, d1 + 0.08, R.handle - 3, R.handle + 3, { bare: true }); return; }
    for (const [a, b, c] of [[d1, d1 + 1.6, d1 + 2.2], [d0, d0 - 1.6, d0 - 2.2]]) { box(L, 'metal', w - 3.2, w - 2.3, Math.min(a, b), Math.max(a, b), R.handle - 0.45, R.handle + 0.45, { bare: true }); box(L, 'metal', w - 7, w - 2.3, Math.min(b, c), Math.max(b, c), R.handle - 0.45, R.handle + 0.45, { bare: true }); }
  };
  if (how) {      // it does not swing. open: as the plan draws it
    const both = pair ? [[A, A.L / 2], [side(pair.hingeP, mid(o.hingeP, pair.hingeP), way), A.L / 2]] : [[A, A.L - f]];
    if (how === 'slide') { const w = (A.L - 2 * f) / 2 + 1; leaf(A, w + f, { deep: 1.1 }); leaf(A, w + f, { from: A.L - f - w + 0.125, deep: -1.1, plain: true }); return out; }
    for (const [F, end] of both) { const w = end - f - 0.125;
      if (how === 'pocket') leaf(F, end, { from: open ? f - w + 4 : f, deep: 0 });
      if (how === 'barn') { leaf(F, end + 2, { from: open ? f - w - 2 : f - 1, deep: half + 1.9 }); box(F, 'metal', -w - 1, end + 1, half + 0.85, half + 1.25, H + 1.5, H + 3.5, { bare: true, high: true }); }
      if (how === 'fold') { const m = w / 2, c = Math.max(half - 1.2, 1), S = Math.sin(open ? 1.35 : 0), C = Math.cos(open ? 1.35 : 0); leaf(F, m + f, { plain: true, bent: (u, d) => F.at(f + 1 * S + u * C - (d - c) * S, c + u * S + (d - c) * C) }); leaf(F, m + f, { bent: (u, d) => F.at(f + 1 * S + m * C + u * C + (d - c) * S + 2 * S, c + (m - u) * S + (d - c) * C) }); } } return out;
  }
  if (pair) { leaf(A, A.L / 2); leaf(side(pair.hingeP, mid(o.hingeP, pair.hingeP), way), A.L / 2); } else leaf(A, A.L - f);
  return out;
}

// a door with a curved top: its frame, its leaf or its pair, and what is on them
function arched(o, { A, B, H0, top, half, open, out, tint }) {
  const R = RULES.doorLeaf, f = R.lining, t = R.value, Q = archParts({ L: A.L, head: H0, shape: o.shape, two: !!B, glazed: o.glazed, style: doorCut(o) ? 'flush' : o.make?.style }), low = [[-1e4, -1e4], [1e4, -1e4], [1e4, top], [-1e4, top]], d1 = Math.max(half - 0.25, t / 2), d0 = d1 - t, dm = (d0 + d1) / 2;
  const put = (at, m, rings, a, b, x = {}) => { for (const r of solids(intersect(rings, [low]))) { const p = plate(r.outer, r.holes, a, b); if (p.say) continue; const U = r.outer.map((q) => q[0]), Z = r.outer.map((q) => q[1]), u0 = Math.min(...U), u1 = Math.max(...U); out.push({ id: o.id, m, mesh: mapped(p, ([u, d, z]) => { const q = at(u, d); return [q[0] * CELL_IN, q[1] * CELL_IN, z]; }), ring: [at(u0, a), at(u1, a), at(u1, b), at(u0, b)], z0: Math.min(...Z), z1: Math.max(...Z), ...(tint && m === 'frame' ? { color: tint } : o.look?.color && m === 'leaf' ? { color: o.look.color } : {}), ...x }); x = { ...x, lines: undefined }; } };
  put(A.at, 'frame', Q.frame, -half, half);
  for (const F of B ? [A, B] : [A]) {
    const at = open ? (u, d) => F.at(f + (d1 - d), u - f) : F.at, lines = [], end = f + Q.w, k = R.handle; for (const P of [...Q.panels, ...Q.panes]) for (const r of intersect(P, [low])) r.forEach((p, i) => { const q = r[(i + 1) % r.length]; if (p[1] > top - 1e-6 && q[1] > top - 1e-6) return; for (const d of [d0 - 0.06, d1 + 0.06]) lines.push([[...at(p[0], d), p[1]], [...at(q[0], d), q[1]]]); });
    const P0 = doorCut(o); if (P0 && Q.body.length === 1 && top > H0 - 0.05) { const b = Q.body[0], q = pierced(b, holesOf(b, P0).holes, d0, d1); if (!q.say) out.push({ id: o.id, m: 'leaf', mesh: mapped(q, ([u, d, z]) => { const p = at(u, d); return [p[0] * CELL_IN, p[1] * CELL_IN, z]; }), ring: [at(f, d0), at(end, d0), at(end, d1), at(f, d1)], z0: 0, z1: H0, ...(o.look?.color ? { color: o.look.color } : {}) }); }
    else put(at, 'leaf', Q.panes.length ? difference(Q.body, Q.panes.flat()) : Q.body, d0, d1, { lines }); for (const P of Q.panes) put(at, 'glass', P, dm - 0.25, dm + 0.25, { bare: true });
    const box = (u0, u1, a, b) => { if (k + 0.45 < top) out.push({ id: o.id, m: 'metal', ring: [at(u0, a), at(u1, a), at(u1, b), at(u0, b)], z0: k - 0.45, z1: k + 0.45, bare: true }); };
    for (const [a, b, c] of [[d1, d1 + 1.6, d1 + 2.2], [d0, d0 - 1.6, d0 - 2.2]]) { box(end - 3.2, end - 2.3, Math.min(a, b), Math.max(a, b)); box(end - 7, end - 2.3, Math.min(b, c), Math.max(b, c)); }
  }
  return out;
}
