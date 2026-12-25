// joinery.js: what a window and a door are made of (2026-12-25). One list of parts, and every view reads it: the plan, the wall square on, 3D, the section, IFC.
//
// make, on a window or a door: { opens, hand, lights, sill, lintel, trim, style }. Left out: as below, in ink on every drawing and never judged.
//   opens    'fixed' | 'casement' | 'pair' | 'hung' | 'slide' | 'awning'. Left out: fixed, for nobody has said that it opens
//   hand     0 hinged (or sliding away) at the jamb nearer the wall's start, 1 at the other
//   lights   [across, up]: bars in each sash
//   sill     false, or { out, h, past }: how far it stands out of the wall, how high it is, how far it goes past the opening. Inches, as all here
//   lintel   false, or { h, past }: what is seen over the opening on its outer face. What carries is a member of its own (structure.js) and engineered there
//   trim     false, or { w }: the boards round it, on the faces that are indoors
//   style    doors: 'panels' | 'six' | 'flush'
// Parts are flat, in the plane of the opening: { id, kind, outer, holes, d: [from, to] }. u from the opening's start, z over the floor, d into the wall from its
// first face (the one on the left, walking along it), below 0 or over its thickness where a part stands out of it. The sizes are drawing sizes, not a product's.
import { CELL_IN, difference, intersect, ringArea, union, shutRings } from './walls.js';
import { RULES } from './rules.js';
import { outline, facets, riseOf, springOf, widthIn } from './profile.js';
import { inset, boxIn, mapped, plate, split, areaOf } from './loft.js';
import { endOutline, glassAt, inWall, bends, kept, isSolid } from './form.js';

export const OPENS = { fixed: 'Fixed', casement: 'Casement', pair: 'Pair', hung: 'Double hung', slide: 'Sliding', awning: 'Awning' };
export const DOORS = { panels: 'Two panels', six: 'Six panels', flush: 'Flush' };
export const DRAWN = { frame: 1.5, sash: 2, depth: 4.5, thick: 1.375, bar: 0.875, sill: { out: 1.5, h: 2, past: 2 }, lintel: { h: 6, past: 4 }, trim: { w: 2.5 }, board: 0.75, proud: 0.5 };
const LINING = RULES.doorLeaf.lining, BIG = 1e4, strip = (a, b, c, d) => [[a, c], [b, c], [b, d], [a, d]], good = (v, d) => (v === false ? null : { ...d, ...(v || {}) });

// Which side of its wall is outdoors: 1 the first face, -1 the other, 0 neither. A wall that closes nothing in yet is taken to have it on its first face
const foots = new WeakMap(), holds = (r, [x, y]) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [a, b] = r[i], [e, f] = r[j]; if (b > y !== f > y && x < ((e - a) * (y - b)) / (f - b) + a) c = !c; } return c; };
export function footprintOf(geo) { if (foots.has(geo)) return foots.get(geo); const R = union(shutRings(geo)), sign = R.length ? Math.sign(ringArea(R.reduce((m, r) => (Math.abs(ringArea(r)) > Math.abs(ringArea(m)) ? r : m)))) : 1, q = R.filter((r) => Math.sign(ringArea(r)) === sign); foots.set(geo, q); return q; }
export function outOf(geo, F, t, s) { const m = F.at(s), R = footprintOf(geo), [l, r] = [1, -1].map((k) => { const p = [m.p[0] + m.n[0] * k * (t / 2 + 0.6), m.p[1] + m.n[1] * k * (t / 2 + 0.6)]; return !R.some((q) => holds(q, p)); }); return l ? 1 : r ? -1 : 0; }

// what an opening of a wall is drawn with: null where it brings its own (a flare, bars placed by hand), or is a part of a glass wall or of an opening from below
export function sortOf(g, o) {
  if (!g?.w || g.w.kind || o.virtual || o.mullions || o.from || isSolid(o) || o.form?.o?.lift || o.up || o.bare || o.lift || !o.valid) return null;
  if (o.kind === 'door') return 'door'; if (o.kind !== 'window') return null;
  if (o.fill === 'none') return o.make ? 'hole' : null; if (o.form && !o.form.ok) return null; if (o.form?.o?.outs?.length) return null; return o.form?.o?.frame || o.door ? 'own' : 'window';
}

// ---------- the parts ----------
// q: { width (cells), sill, head, shape, make, deep }. T: the wall's thickness, inches. c: { sort, out, room: [before, after] free beside it, free: the same on the outer face, top: the wall's own top, bare: boards are on the wall already }
export function partsOf(q, T, c) {
  const key = JSON.stringify([q.width, q.sill, q.head, q.shape, q.make, q.deep, q.glazed, q.pair, q.hinge, T, c.sort, c.out, c.room, c.free, c.top, c.bare]);
  return kept(`j${key}`, () => {
    const M = q.make || {}, D = DRAWN, W = widthIn(q), lo = q.sill ?? 0, hi = q.head, door = c.sort === 'door', free = q.shape?.k === 'free' || q.shape?.k === 'cut', list = [], put = (id, kind, rings, d) => solids(rings).forEach((p, i) => list.push({ id: i ? `${id}~${i}` : id, kind, ...p, d }));
    const P0 = facets(outline(q), 0.05), P = areaOf(P0) < 0 ? [...P0].reverse() : P0, cut = (p, b) => difference([p], b), into = (R, n) => R.flatMap((r) => inset(r, n, cut)), mid = glassAt(q, T), dep = Math.min(D.depth, T) / 2, way = c.out === -1 ? -1 : 1, x = (a, b) => (way > 0 ? [a, b] : [T - b, T - a]), at = (a, b) => (way > 0 ? [mid + a, mid + b] : [mid - b, mid - a]);      // x: in from the outer face. at: about the glass, less than 0 towards outdoors
    const k = Math.min(1, W / 18, (hi - lo) / 18), f = D.frame * k, s = D.sash * k, h = D.thick / 2;
    if (c.sort === 'window') {
      const I = into([P], f); put('frame', 'frame', difference([P], I), at(-dep, dep)); const B = I.length ? boxIn(I.flat()) : null, opens = M.opens || 'fixed';
      if (B) {
        const m = (B[0] + B[2]) / 2, n = (B[1] + B[3]) / 2, half = s / 2, cells = { hung: [['lower', strip(-BIG, BIG, -BIG, n + half), at(0, 2 * h)], ['upper', strip(-BIG, BIG, n - half, BIG), at(-2 * h, 0)]], slide: [['near', strip(-BIG, m + half, -BIG, BIG), M.hand ? at(-2 * h, 0) : at(0, 2 * h)], ['far', strip(m - half, BIG, -BIG, BIG), M.hand ? at(0, 2 * h) : at(-2 * h, 0)]], pair: [['near', strip(-BIG, m - 0.06, -BIG, BIG), at(-h, h)], ['far', strip(m + 0.06, BIG, -BIG, BIG), at(-h, h)]] }[opens] || [['sash', null, at(-h, h)]];
        for (const [id, cell, d] of cells) {
          const R = cell ? intersect(I, [cell]) : I, L = into(R, opens === 'fixed' ? s * 0.5 : s); put(id, 'sash', difference(R, L), d); if (!L.length) continue; const b = boxIn(L.flat()), [nx, ny] = M.lights || [1, 1], g = (d[0] + d[1]) / 2, bars = [];
          for (let i = 1; i < nx; i++) { const u = b[0] + ((b[2] - b[0]) * i) / nx; bars.push(strip(u - D.bar / 2, u + D.bar / 2, -BIG, BIG)); } for (let i = 1; i < ny; i++) { const z = b[1] + ((b[3] - b[1]) * i) / ny; bars.push(strip(-BIG, BIG, z - D.bar / 2, z + D.bar / 2)); }
          if (bars.length) put(`${id}-bars`, 'bar', intersect(L, union(bars)), [g - 0.5, g + 0.5]); put(`${id}-glass`, 'glass', bars.length ? difference(L, bars) : L, [g - 0.25, g + 0.25]);
        }
      }
    }
    // what stands on the faces: never past the next opening, the next wall, or the top of its own wall
    const [r0, r1] = c.room || [99, 99], side = Math.min(...(c.free || [99, 99])), up = Math.max(0, (c.top ?? 1e4) - hi), ring = (w, below = 0) => endOutline({ ...q, sill: lo }, { l: w, r: w, b: below, t: w }), rim = (w, z0) => { const o = facets(ring(w), 0.05), R = difference([areaOf(o) < 0 ? [...o].reverse() : o], [P]); return intersect(R, [strip(-BIG, BIG, z0, BIG)]); };
    const flat = P.filter((p) => p[1] < lo + 0.05).reduce((b, p) => [Math.min(b[0], p[0]), Math.max(b[1], p[0])], [Infinity, -Infinity]), level = flat[0] < 0.05 && flat[1] > W - 0.05;
    const sill = !door && c.out && lo > 1 && level && (c.sort !== 'hole' || M.sill) && !(c.bare && !M.sill) ? good(M.sill, D.sill) : null, lintel = c.out && !free && !(c.bare && !M.lintel) && (c.sort !== 'hole' || M.lintel) ? good(M.lintel, D.lintel) : null, trim = !free && (c.sort !== 'hole' || M.trim) && c.sort !== 'own' ? good(M.trim, D.trim) : null;
    if (sill) { const h0 = Math.min(sill.h, lo), a = -Math.min(sill.past, side), b = W - a, back = way > 0 ? mid - dep : T - mid - dep; put('sill', 'sill', [strip(a, b, lo - h0, lo + 0.5)], x(-sill.out, 0)); if (back > 0.3) put('sill-in', 'sill', [strip(0.02, W - 0.02, lo, lo + 0.5)], x(0, back)); }
    if (lintel && up > 1) { const h0 = Math.min(lintel.h, up), a = Math.min(lintel.past, side), arch = riseOf(q) > 0.01; put('lintel', 'lintel', arch ? rim(Math.min(h0, side), springOf(q)) : [strip(-a, W + a, hi, hi + h0)], x(-D.proud, 0)); }
    if (trim) { const w = Math.min(trim.w, r0, r1, up || 0); if (w > 0.6) for (const [n, on] of [[1, c.out !== 1], [-1, c.out !== -1]]) if (on) { const d = n > 0 ? [-D.board, 0] : [T, T + D.board], stool = !door && lo > 1 && level; put(`trim${n > 0 ? 'A' : 'B'}`, 'trim', stool ? rim(w, lo) : rim(w, lo > 1 ? -BIG : lo), d); if (stool) { put(`stool${n > 0 ? 'A' : 'B'}`, 'trim', [strip(-w - 0.5 * (w < r0 - 0.5), W + w + 0.5 * (w < r1 - 0.5), lo - 1, lo)], n > 0 ? [-1.75, 0] : [T, T + 1.75]); } } }
    return list;
  });
}
const solids = (rings) => { const out = rings.filter((r) => ringArea(r) > 0.01).map((outer) => ({ outer, holes: [] })); for (const h of rings.filter((r) => ringArea(r) < -0.01)) { const o = out.filter((p) => intersect([p.outer], [[...h].reverse()]).length).sort((a, b) => ringArea(a.outer) - ringArea(b.outer))[0]; if (o) o.holes.push(h); } return out; };

// the same for an opening as the plan has it (openings.js, openingGeom), in the wall g of geo. top: how high its wall is, inches
export function joineryOf(geo, g, o, F, top = null) {
  const sort = sortOf(g, o); if (!sort || o.s0 == null || !(o.wall === g.w.id)) return null; const T = g.t * CELL_IN, out = outOf(geo, F, g.t, (o.s0 + o.s1) / 2), door = sort === 'door', W = { width: o.s1 - o.s0, make: o.make }, q = door ? { ...W, sill: 0, head: o.head ?? 80 } : { ...W, sill: o.sill, head: o.head, shape: o.shape, deep: o.form?.o?.deep };
  const list = partsOf(q, T, { sort, out, room: o.room || null, free: o.free || null, top: Math.min(g.w.height ?? Infinity, top ?? (g.h || Infinity), q.head + (o.over ?? Infinity)), bare: !!g.w.look?.trim }); return { id: o.id, sort, out, T, q, list, place: { s: o.s0, s0: o.s0 } };
}
// as solids in the plan, inches: [{ id, kind, mesh }], not over top. off: how far what stands on a face is kept from it, so that on a screen its back edge is not in the wall
export function solidsOf(J, F, top = Infinity, off = 0) {
  const W = widthIn(J.q), to = inWall(F, J.place, J.T), more = bends(F, J.place, -24, W + 24);
  return J.list.flatMap((p) => { const c = p.outer.every((r) => r[1] <= top + 1e-6) ? [p] : solids(intersect([p.outer, ...p.holes], [strip(-BIG, BIG, -BIG, top)])); return c.flatMap((r) => { const [a, b_] = p.d, m = plate(r.outer, r.holes, a >= J.T - 1e-6 ? a + off : a, b_ <= 1e-6 ? b_ - off : b_); if (m.say) return []; const b = more.length ? split(m, 0, more) : m; return [{ id: p.id, kind: p.kind, mesh: mapped(b, (v) => { const w = to(v); return [w[0] * CELL_IN, w[1] * CELL_IN, w[2]]; }) }]; }); });
}
// where a level line crosses flat rings: [from, to] pairs
const across = (rings, z) => { const x = []; for (const r of rings) r.forEach(([a, b], i) => { const [c, d] = r[(i + 1) % r.length]; if (b > z !== d > z) x.push(a + ((c - a) * (z - b)) / (d - b)); }); x.sort((a, b) => a - b); return Array.from({ length: x.length >> 1 }, (_, i) => [x[2 * i], x[2 * i + 1]]); };
// The plan of it, cut 4 ft up or where it is: { cut: [{ kind, ring }], glass: [lines], below: [rings], over: [lines] } in cells
export function planOf(J, F) {
  const { q, T } = J, W = widthIn(q), to = inWall(F, J.place, T), more = bends(F, J.place, -24, W + 24), run = (a, b, d) => [a, ...more.filter((u) => u > a && u < b), b].map((u) => to([u, d, 0]).slice(0, 2)), ring = (a, b, c, d) => [...run(a, b, c), ...run(a, b, d).reverse()], lo = q.sill ?? 0;
  const in_ = Math.min(6, (q.head - lo) / 3); let z = Math.max(lo + in_, Math.min(48, q.head - in_)); const rail = J.list.find((p) => p.id === 'upper'); if (rail && z > boxIn(rail.outer)[1] - 1) z = Math.max(lo + 4, boxIn(rail.outer)[1] - 3);      // a cut through the meeting rail would hide the glass
  const out = { cut: [], glass: [], below: [], over: [] };
  for (const p of J.list) { if (p.kind === 'lintel') { const b = boxIn(p.outer); out.over.push(ring(b[0], b[2], ...p.d)); continue; } const I = across([p.outer, ...p.holes], z); if (p.kind === 'sill') { if (p.id === 'sill') { const b = boxIn(p.outer); out.below.push(ring(b[0], b[2], ...p.d)); } } else if (p.kind === 'glass') for (const [a, b] of I) out.glass.push(run(a, b, (p.d[0] + p.d[1]) / 2)); else if (p.kind !== 'bar' || I.length < 4) for (const [a, b] of I) out.cut.push({ kind: p.kind, ring: ring(a, b, ...p.d) }); }
  if (J.sort === 'door') for (const [a, b] of [[0, LINING], [W - LINING, W]]) out.cut.push({ kind: 'frame', ring: ring(a, b, 0, T) });
  out.faces = [run(0, W, 0), run(0, W, T)]; return out;
}
// how it opens, square on, as is usual: dashed lines that meet at the hinge, an arrow for what slides. [[[u, z], [u, z]], ...]
export function marksOf(J) {
  const o = J.q.make?.opens, box = (id) => { const p = J.list.find((x) => x.id === `${id}-glass`); return p && boxIn(J.list.filter((x) => x.id.startsWith(`${id}-glass`)).flatMap((x) => x.outer)); }, V = (b, hinge) => { const [a, c, d, e] = b, n = (c + e) / 2, m = (a + d) / 2; return hinge === 'top' ? [[[a, c], [m, e]], [[m, e], [d, c]]] : hinge ? [[[a, c], [d, n]], [[d, n], [a, e]]] : [[[d, c], [a, n]], [[a, n], [d, e]]]; };
  if (o === 'casement') { const b = box('sash'); return b ? { dash: V(b, J.q.make.hand ? 1 : 0), line: [] } : null; } if (o === 'awning') { const b = box('sash'); return b ? { dash: V(b, 'top'), line: [] } : null; } if (o === 'pair') { const [a, b] = [box('near'), box('far')]; return a && b ? { dash: [...V(a, 0), ...V(b, 1)], line: [] } : null; }
  const arrow = (x0, z0, x1, z1) => { const L = Math.hypot(x1 - x0, z1 - z0), u = [(x1 - x0) / L, (z1 - z0) / L], h = 2.2; return [[[x0, z0], [x1, z1]], ...[1, -1].map((k) => [[x1, z1], [x1 - u[0] * h - u[1] * h * 0.6 * k, z1 - u[1] * h + u[0] * h * 0.6 * k]])]; };
  if (o === 'hung') { const b = box('lower'); if (!b) return null; const m = (b[0] + b[2]) / 2, n = (b[1] + b[3]) / 2, l = Math.min(5, (b[3] - b[1]) / 4); return { dash: [], line: arrow(m, n - l, m, n + l) }; }
  if (o === 'slide') { const b = box(J.q.make.hand ? 'far' : 'near'); if (!b) return null; const m = (b[0] + b[2]) / 2, n = (b[1] + b[3]) / 2, l = Math.min(5, (b[2] - b[0]) / 4), w = J.q.make.hand ? -1 : 1; return { dash: [], line: arrow(m - l * w, n, m + l * w, n) }; } return null;
}
// the lines of a door's leaf, flat, in inches from the hinge: rectangles [u0, z0, u1, z1]
export function panelsOf(style, w, h) {
  if (style === 'flush' || h < 60 || w < 15) return []; const s = Math.min(4.5, w / 5); if (style !== 'six') return [[s, 8, w - s, 34], [s, 41, w - s, h - 5]];
  const m = w / 2, g = Math.min(2, w / 14); return [[8, 32], [38, h - 21], [h - 16, h - 5]].flatMap(([a, b]) => [[s, a, m - g, b], [m + g, a, w - s, b]]);
}
