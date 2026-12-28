// joinery.js: what a window and a door are made of (2026-12-25). One list of parts, and every view reads it: the plan, the wall square on, 3D, the section, IFC.
//
// make, on a window or a door: { opens, hand, lights, sill, lintel, trim, style }. Left out: as below, in ink on every drawing and never judged.
//   opens    'fixed' | 'casement' | 'pair' | 'hung' | 'slide' | 'awning'. Left out: fixed, for nobody has said that it opens
//   hand     0 hinged (or sliding away) at the jamb nearer the wall's start, 1 at the other
//   lights   [across, up]: bars in each sash
//   sill     false, or { out, h, past }: how far it stands out of the wall, how high it is, how far it goes past the opening. Inches, as all here
//   lintel   false, or { h, past }: what is seen over the opening on its outer face. What carries is a member of its own (structure.js) and engineered there
//   trim     false, or { w, head, out }: the boards round it, on the faces that are indoors, and with out: true on the outside as well. head: { h, past }, a tall flat board over a straight opening that stands out past the ones at its sides, with a thin cap on it
//   style    doors: a name of DOORS
//   opens    doors: a name of WAYS. slide: two leaves, one past the other. pocket, barn: towards the hinge side. fold: each leaf in two
//   sides, over   doors: glass beside the leaf, [left, right], and over it
// Parts are flat, in the plane of the opening: { id, kind, outer, holes, d: [from, to] }. u from the opening's start, z over the floor, d into the wall from its
// first face (the one on the left, walking along it), below 0 or over its thickness where a part stands out of it. The sizes are drawing sizes, not a product's.
import { CELL_IN, difference, intersect, ringArea, union, shutRings } from './walls.js';
import { RULES } from './rules.js';
import { fmtIn } from './units.js';
import { outline, facets, riseOf, springOf, widthIn } from './profile.js';
import { inset, boxIn, mapped, plate, split, areaOf } from './loft.js';
import { moldParts } from './molding.js';
import { holesOf, asCut } from './pattern.js';
import { pierced } from './csg.js';
import { endOutline, glassAt, inWall, bends, kept, isSolid } from './form.js';

export const OPENS = { fixed: 'Fixed', casement: 'Casement', pair: 'Pair', hung: 'Double hung', slide: 'Sliding', awning: 'Awning' };
export const DOORS = { panels: 'Two panels', six: 'Six panels', flush: 'Flush', shaker: 'One panel', three: 'Three panels', five: 'Five panels', tall: 'Tall panels', planks: 'Planks', barn: 'Framed planks', louver: 'Louvers', half: 'Half glass', craftsman: 'Three lights', slot: 'Slot of glass', modern: 'Four lights', french: 'Ten lights', tenlight: 'Fifteen lights' };
// how a door opens. Left out: it swings
export const WAYS = { swing: 'Swings', slide: 'Slides past', pocket: 'Into the wall', barn: 'On a rail', fold: 'Folds' };
export const DRAWN = RULES.joinery.value;
const LINING = RULES.doorLeaf.lining, BIG = 1e4, strip = (a, b, c, d) => [[a, c], [b, c], [b, d], [a, d]], good = (v, d) => (v === false ? null : { ...d, ...(v || {}) });

// Which side of its wall is outdoors: 1 the first face, -1 the other, 0 neither. A wall that closes nothing in yet is taken to have it on its first face
const foots = new WeakMap(), holds = (r, [x, y]) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [a, b] = r[i], [e, f] = r[j]; if (b > y !== f > y && x < ((e - a) * (y - b)) / (f - b) + a) c = !c; } return c; };
export function footprintOf(geo) { if (foots.has(geo)) return foots.get(geo); const R = union(shutRings(geo)), sign = R.length ? Math.sign(ringArea(R.reduce((m, r) => (Math.abs(ringArea(r)) > Math.abs(ringArea(m)) ? r : m)))) : 1, q = R.filter((r) => Math.sign(ringArea(r)) === sign); foots.set(geo, q); return q; }
export function outOf(geo, F, t, s) { const m = F.at(s), R = footprintOf(geo), [l, r] = [1, -1].map((k) => { const p = [m.p[0] + m.n[0] * k * (t / 2 + 0.6), m.p[1] + m.n[1] * k * (t / 2 + 0.6)]; return !R.some((q) => holds(q, p)); }); return l ? 1 : r ? -1 : 0; }

// what an opening of a wall is drawn with: null where it brings its own (a flare, bars placed by hand), or is a part of a glass wall or of an opening from below
export function sortOf(g, o) {
  if (!g?.w || g.w.kind || o.virtual || o.mullions || o.from || isSolid(o) || o.form?.o?.lift || o.up || o.bare || o.lift || !o.valid) return null;
  if (o.kind === 'door') return 'door'; if (o.kind !== 'window') return null;
  if (o.fill === 'none') return o.make ? 'hole' : null; if (o.form?.why) return null;      // it could not be made. One that is only set deeper is well
  if (o.form?.o?.outs?.length) return null; return o.form?.o?.frame || o.door ? 'own' : 'window';
}

// ---------- the parts ----------
// q: { width (cells), sill, head, shape, make, deep }. T: the wall's thickness, inches. c: { sort, out, room: [before, after] free beside it, free: the same on the outer face, top: the wall's own top, bare: boards are on the wall already }
export function partsOf(q, T, c) {
  const key = JSON.stringify([q.width, q.sill, q.head, q.shape, q.make, q.deep, q.glazed, q.pair, q.hinge, T, c.sort, c.out, c.room, c.free, c.top, c.bare]);
  return kept(`j${key}`, () => {
    const M = q.make || {}, D = DRAWN, W = widthIn(q), lo = q.sill ?? 0, hi = q.head, door = c.sort === 'door', free = q.shape?.k === 'free' || q.shape?.k === 'cut', list = [], put = (id, kind, rings, d) => solids(rings).forEach((p, i) => list.push({ id: i ? `${id}~${i}` : id, kind, ...p, d }));
    const P0 = facets(outline(q), 0.05), P = areaOf(P0) < 0 ? [...P0].reverse() : P0, cut = (p, b) => difference([p], b), into = (R, n) => R.flatMap((r) => inset(r, n, cut)), mid = glassAt(q, T), dep = Math.min(D.depth, T) / 2, way = c.out === -1 ? -1 : 1, x = (a, b) => (way > 0 ? [a, b] : [T - b, T - a]), at = (a, b) => (way > 0 ? [mid + a, mid + b] : [mid - b, mid - a]);      // x: in from the outer face. at: about the glass, less than 0 towards outdoors
    const k = Math.min(1, W / 18, (hi - lo) / 18), f = D.frame * k, s = D.sash * k, h = D.thick / 2, bw = M.bar || D.bar;
    if (c.sort === 'window') {
      const I = into([P], f); put('frame', 'frame', difference([P], I), at(-dep, dep)); const B = I.length ? boxIn(I.flat()) : null, opens = M.opens || 'fixed';
      if (B) {
        const m = (B[0] + B[2]) / 2, n = (B[1] + B[3]) / 2, half = s / 2, cells = { hung: [['lower', strip(-BIG, BIG, -BIG, n + half), at(0, 2 * h)], ['upper', strip(-BIG, BIG, n - half, BIG), at(-2 * h, 0)]], slide: [['near', strip(-BIG, m + half, -BIG, BIG), M.hand ? at(-2 * h, 0) : at(0, 2 * h)], ['far', strip(m - half, BIG, -BIG, BIG), M.hand ? at(0, 2 * h) : at(-2 * h, 0)]], pair: [['near', strip(-BIG, m - 0.06, -BIG, BIG), at(-h, h)], ['far', strip(m + 0.06, BIG, -BIG, BIG), at(-h, h)]] }[opens] || [['sash', null, at(-h, h)]];
        for (const [id, cell, d] of cells) {
          const R = cell ? intersect(I, [cell]) : I, L = into(R, opens === 'fixed' ? s * 0.5 : s); put(id, 'sash', difference(R, L), d); if (!L.length) continue; const b = boxIn(L.flat()), [nx, ny] = M.lights || [1, 1], g = (d[0] + d[1]) / 2, bars = [];
          for (let i = 1; i < nx; i++) { const u = b[0] + ((b[2] - b[0]) * i) / nx; bars.push(strip(u - bw / 2, u + bw / 2, -BIG, BIG)); } for (let i = 1; i < ny; i++) { const z = b[1] + ((b[3] - b[1]) * i) / ny; bars.push(strip(-BIG, BIG, z - bw / 2, z + bw / 2)); }
          if (bars.length) put(`${id}-bars`, 'bar', intersect(L, union(bars)), [g - Math.max(0.5, bw * 0.45), g + Math.max(0.5, bw * 0.45)]); put(`${id}-glass`, 'glass', bars.length ? difference(L, bars) : L, [g - 0.25, g + 0.25]);
        }
      }
    }
    if (M.cut && c.sort === 'hole') { const h = Math.min(asCut(M.cut).thick, T) / 2; list.push({ id: 'cut', kind: 'cut', outer: P, holes: holesOf(P, M.cut).holes.map((r) => [...r].reverse()), d: [T / 2 - h, T / 2 + h] }); }      // a patterned panel fills it (pattern.js)
    if (door) {      // glass beside the leaf and over it, each in a frame of its own
      const [l, r, over] = besideOf(q), top = hi - over, pane = (id, a, b, z0, z1) => { const R = [strip(a, b, z0, z1)], I = [strip(a + f, b - f, z0 + f * (z0 > 1 ? 1 : 2.5), z1 - f)]; if (b - a < 3 * f || z1 - z0 < 4 * f) return; put(`${id}-frame`, 'frame', difference(R, I), at(-dep, dep)); put(`${id}-glass`, 'glass', I, at(-0.25, 0.25)); };
      if (l) pane('left', 0, l, 0, top); if (r) pane('right', W - r, W, 0, top); if (over) pane('over', 0, W, top, hi);
    }
    // what stands on the faces: never past the next opening, the next wall, or the top of its own wall
    const [r0, r1] = c.room || [99, 99], side = Math.min(...(c.free || [99, 99])), up = Math.max(0, (c.top ?? 1e4) - hi), ring = (w, below = 0) => endOutline({ ...q, sill: lo }, { l: w, r: w, b: below, t: w }), rim = (w, z0) => { const o = facets(ring(w), 0.05), R = difference([areaOf(o) < 0 ? [...o].reverse() : o], [P]); return intersect(R, [strip(-BIG, BIG, z0, BIG)]); };
    const flat = P.filter((p) => p[1] < lo + 0.05).reduce((b, p) => [Math.min(b[0], p[0]), Math.max(b[1], p[0])], [Infinity, -Infinity]), level = flat[0] < 0.05 && flat[1] > W - 0.05;
    const sill = !door && c.out && lo > 1 && level && (c.sort !== 'hole' || M.sill) && !(c.bare && !M.sill) ? good(M.sill, D.sill) : null, lintel = c.out && !free && !(M.mold && !M.lintel) && !(c.bare && !M.lintel) && (c.sort !== 'hole' || M.lintel) ? good(M.lintel, D.lintel) : null, trim = !free && (c.sort !== 'hole' || M.trim) && c.sort !== 'own' ? good(M.trim, D.trim) : null;
    if (sill) { const h0 = Math.min(sill.h, lo), a = -Math.min(sill.past, side), b = W - a, back = way > 0 ? mid - dep : T - mid - dep; put('sill', 'sill', [strip(a, b, lo - h0, lo + 0.5)], x(-sill.out, 0)); if (back > 0.3) put('sill-in', 'sill', [strip(0.02, W - 0.02, lo, lo + 0.5)], x(0, back)); }
    // an iron balcony before a window, and a pediment over it (rules.js, bay): only where they are asked for
    const V = RULES.bay.value;
    if (M.rail && c.out && !door) { const r = { ...V.rail, ...M.rail }, o = r.out, top = Math.min(lo + r.h, hi), e = Math.min(1.5, side), a = -e, b = W + e, H = top - lo, face = x(-o, 1 - o), b0 = lo + H * 0.14, b1 = top - 2, z = (b0 + b1) / 2, R = Math.min((b1 - b0) / 2 - 0.5, (b - a) / 6), n = Math.max(1, Math.floor((b - a - 3) / (2 * R + 2.5))), step = (b - a) / n;
      put('rail-floor', 'iron', [strip(a, b, lo - Math.min(4, lo + 4), lo)], x(-o, 0));
      const S = [strip(a, b, top - 2, top), strip(a, b, b0 - 1, b0), strip(a, a + 1.2, lo - 0.05, top), strip(b - 1.2, b, lo - 0.05, top)]; if (r.style === 'bars') for (let i = 1, m = Math.round((b - a) / 4.5); i < m; i++) { const u = a + ((b - a) * i) / m; S.push(strip(u - 0.35, u + 0.35, lo, top)); }
      else for (let i = 0; i < n; i++) { const m = a + step * (i + 0.5), arc = (q, up) => Array.from({ length: 9 }, (_, k) => [m + q * Math.cos((k * Math.PI) / 8 + up * Math.PI), z + q * Math.sin((k * Math.PI) / 8 + up * Math.PI)]); for (const up of [0, 1]) S.push([...arc(R + 0.6, up), ...arc(R - 0.5, up).reverse()]); S.push( strip(m - R, m + R, z - 0.35, z + 0.35), strip(m - 0.35, m + 0.35, z - R, z + R)); if (i) S.push(strip(a + step * i - 0.5, a + step * i + 0.5, lo, top)); }
      for (let i = 0, m = r.posts || 0; i < m; i++) { const u = W * (m > 1 ? 0.22 + (0.56 * i) / (m - 1) : 0.5); S.push(strip(u - 1.1, u + 1.1, lo, c.top != null ? Math.min(c.top, hi + 6) : hi)); }
      put('rail', 'iron', union(S), face); for (const [i, u] of [[0, a], [1, b - 1]]) for (const [j, z0] of [[0, top - 2], [1, b0 - 1]]) put(`rail-side${i}${j}`, 'iron', [strip(u, u + 1, z0, z0 + 1.2 + !j * 0.8)], x(1 - o, 0)); }
    if (M.cap && c.out && up > 8) { const k = { ...V.cap, ...M.cap }, p = Math.min(k.past, side), h = Math.min(k.h, up - 1), a = -p, b = W + p, m = W / 2, foot = hi + h * 0.18, base = hi + h * 0.34, lip = h * 0.14;
      put('cap-base', 'lintel', [strip(a + 1, b - 1, foot, base)], x(-k.out * 0.8, 0)); for (const [i, u] of [[0, a + 1], [1, b - 5]]) if (p > 4) put(`cap-foot${i}`, 'lintel', [strip(u, u + 4, foot - h * 0.7, foot)], x(-k.out * 0.6, 0));
      if (k.k === 'flat') put('cap', 'lintel', [strip(a, b, base, hi + h * 0.55)], x(-k.out, 0)); else { const T0 = [[a, base], [b, base], [m, hi + h]], t = lip * Math.hypot(1, (hi + h - base) / (m - a)), T1 = [[a, base - 1], [b, base - 1], [m, hi + h - t]].map(([u, v]) => [u, v]); put('cap', 'lintel', difference([T0], [T1]), x(-k.out, 0)); put('cap-in', 'lintel', intersect([T0], [T1]), x(-k.out * 0.35, 0)); } }
    if (lintel && up > 1) { const h0 = Math.min(lintel.h, up), a = Math.min(lintel.past, side), arch = riseOf(q) > 0.01; put('lintel', 'lintel', arch ? rim(Math.min(h0, side), springOf(q)) : [strip(-a, W + a, hi, hi + h0)], x(-D.proud, 0)); }
    if (M.mold && c.out && !free) { const at = (u) => { if (u < 0.01) return P; const o = facets(ring(u), 0.05); return areaOf(o) < 0 ? [...o].reverse() : o; }, arch = riseOf(q) > 0.01; for (const m of moldParts(M.mold, { W, lo, hi, z0: arch ? springOf(q) : hi }, { side, up: up - 0.2 }, { ringAt: at, cut: difference, keep: intersect, join: union })) put(m.id, 'mold', m.rings, x(-m.d, 0)); }
    if (trim) { const w = Math.min(trim.w, r0, r1, up || 0); if (w > 0.6) for (const [n, on] of [[1, c.out !== 1 || trim.out], [-1, c.out !== -1 || trim.out]]) if (on) { const d = n > 0 ? [-D.board, 0] : [T, T + D.board], stool = !door && lo > 1 && level, all = stool ? rim(w, lo) : rim(w, lo > 1 ? -BIG : lo), X = trim.head && riseOf(q) < 0.01 ? { ...D.header, ...(trim.head === true ? {} : trim.head) } : null, hh = X ? Math.min(X.h, up - X.cap - 0.25) : 0, id = `trim${n > 0 ? 'A' : 'B'}`;
      put(id, 'trim', hh > w ? intersect(all, [strip(-BIG, BIG, -BIG, hi)]) : all, d); if (hh > w) { const [p, e] = [X.past, X.past + 0.9].map((k) => [r0, r1].map((r) => w + Math.max(0, Math.min(k, r - w)))), deep = (k) => (n > 0 ? [-k, 0] : [T, T + k]); put(`${id}-head`, 'trim', [strip(-p[0], W + p[1], hi, hi + hh)], deep(D.board + 0.25)); put(`${id}-cap`, 'trim', [strip(-e[0], W + e[1], hi + hh, hi + hh + X.cap)], deep(X.out)); } if (stool) { put(`stool${n > 0 ? 'A' : 'B'}`, 'trim', [strip(-w - 0.5 * (w < r0 - 0.5), W + w + 0.5 * (w < r1 - 0.5), lo - 1, lo)], n > 0 ? [-1.75, 0] : [T, T + 1.75]); } } }
    return list;
  });
}
export const solids = (rings) => { const out = rings.filter((r) => ringArea(r) > 0.01).map((outer) => ({ outer, holes: [] })); for (const h of rings.filter((r) => ringArea(r) < -0.01)) { const o = out.filter((p) => ringArea(p.outer) > -ringArea(h) && intersect([p.outer], [[...h].reverse()]).length).sort((a, b) => ringArea(a.outer) - ringArea(b.outer))[0]; if (o) o.holes.push(h); } return out; };

// the same for an opening as the plan has it (openings.js, openingGeom), in the wall g of geo. top: how high its wall is, inches
export function joineryOf(geo, g, o, F, top = null) {
  const sort = sortOf(g, o); if (!sort || o.s0 == null || !(o.wall === g.w.id)) return null; const T = g.t * CELL_IN, out = outOf(geo, F, g.t, (o.s0 + o.s1) / 2), door = sort === 'door', W = { width: o.s1 - o.s0, make: o.make }, q = door ? { ...W, sill: 0, head: o.head ?? 80, ...(o.shape ? { shape: o.shape } : {}) } : { ...W, sill: o.sill, head: o.head, shape: o.shape, deep: o.form?.o?.deep };
  const list = partsOf(q, T, { sort, out, room: o.room || null, free: o.free || null, top: Math.min(g.w.height ?? Infinity, top ?? (g.h || Infinity), q.head + (o.over ?? Infinity)), bare: !!g.w.look?.trim }); return { id: o.id, sort, out, T, q, list, place: { s: o.s0, s0: o.s0 } };
}
// the sides of the opening from the face outdoors to the frame, as a thin lining: what a wall with a color of its own shows there
export function revealOf(J) { if (J.sort === 'door' || !J.out) return null; const P0 = facets(outline(J.q), 0.05), P = areaOf(P0) < 0 ? [...P0].reverse() : P0, d = J.out > 0 ? glassAt(J.q, J.T) - Math.min(DRAWN.depth, J.T) / 2 : J.T - glassAt(J.q, J.T) - Math.min(DRAWN.depth, J.T) / 2; return d > 0.5 ? { ...J, list: solids(difference([P], inset(P, 0.12, (p, b) => difference([p], b)))).map((p) => ({ id: 'reveal', kind: 'reveal', ...p, d: J.out > 0 ? [0.05, d] : [J.T - d, J.T - 0.05] })) } : null; }
// as solids in the plan, inches: [{ id, kind, mesh }], not over top. off: how far what stands on a face is kept from it, so that on a screen its back edge is not in the wall
export function solidsOf(J, F, top = Infinity, off = 0) {
  const W = widthIn(J.q), to = inWall(F, J.place, J.T), more = bends(F, J.place, -24, W + 24);
  return J.list.flatMap((p) => { const c = p.outer.every((r) => r[1] <= top + 1e-6) ? [p] : solids(intersect([p.outer, ...p.holes], [strip(-BIG, BIG, -BIG, top)])); return c.flatMap((r) => { const [a, b_] = p.d, m = (p.kind === 'cut' ? pierced : plate)(r.outer, r.holes, a >= J.T - 1e-6 ? a + off : a, b_ <= 1e-6 ? b_ - off : b_); if (m.say) return []; const b = more.length ? split(m, 0, more) : m; return [{ id: p.id, kind: p.kind, mesh: mapped(b, (v) => { const w = to(v); return [w[0] * CELL_IN, w[1] * CELL_IN, w[2]]; }) }]; }); });
}
// where a level line crosses flat rings: [from, to] pairs
const across = (rings, z) => { const x = []; for (const r of rings) r.forEach(([a, b], i) => { const [c, d] = r[(i + 1) % r.length]; if (b > z !== d > z) x.push(a + ((c - a) * (z - b)) / (d - b)); }); x.sort((a, b) => a - b); return Array.from({ length: x.length >> 1 }, (_, i) => [x[2 * i], x[2 * i + 1]]); };
// The plan of it, cut 4 ft up or where it is: { cut: [{ kind, ring }], glass: [lines], below: [rings], over: [lines] } in cells
export function planOf(J, F) {
  const { q, T } = J, W = widthIn(q), to = inWall(F, J.place, T), more = bends(F, J.place, -24, W + 24), run = (a, b, d) => [a, ...more.filter((u) => u > a && u < b), b].map((u) => to([u, d, 0]).slice(0, 2)), ring = (a, b, c, d) => [...run(a, b, c), ...run(a, b, d).reverse()], lo = q.sill ?? 0;
  const in_ = Math.min(6, (q.head - lo) / 3); let z = Math.max(lo + in_, Math.min(48, q.head - in_)); const rail = J.list.find((p) => p.id === 'upper'); if (rail && z > boxIn(rail.outer)[1] - 1) z = Math.max(lo + 4, boxIn(rail.outer)[1] - 3);      // a cut through the meeting rail would hide the glass
  const out = { cut: [], glass: [], below: [], over: [] };
  for (const p of J.list) { if (p.kind === 'iron') { if (p.id === 'rail-floor') { const b = boxIn(p.outer); out.below.push(ring(b[0], b[2], ...p.d)); } continue; } if (p.kind === 'mold') { if (/^mold\d*$|^mold-stones$/.test(p.id) && p.d) { const b = boxIn(p.outer); out.over.push(ring(b[0], b[2], ...p.d)); } continue; } if (p.kind === 'lintel') { const b = boxIn(p.outer); out.over.push(ring(b[0], b[2], ...p.d)); continue; } const I = across(p.kind === 'cut' ? [p.outer] : [p.outer, ...p.holes], z); if (p.kind === 'sill') { if (p.id === 'sill') { const b = boxIn(p.outer); out.below.push(ring(b[0], b[2], ...p.d)); } } else if (p.kind === 'glass') for (const [a, b] of I) out.glass.push(run(a, b, (p.d[0] + p.d[1]) / 2)); else if (p.kind !== 'bar' || I.length < 4) for (const [a, b] of I) out.cut.push({ kind: p.kind, ring: ring(a, b, ...p.d) }); }
  if (J.sort === 'door') for (const [a, b] of (([l, r]) => [[l, l + LINING], [W - r - LINING, W - r]])(besideOf(q))) out.cut.push({ kind: 'frame', ring: ring(a, b, 0, T) });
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
// ---------- a door ----------
// What is glass beside its leaf and over it, in inches: [left, right, over], from the wall's start. The door's width and height are those of the whole
export const besideOf = (d) => { const m = d?.make || {}, [l, r] = m.sides || [0, 0]; return d?.up ? [0, 0, 0] : [l || 0, r || 0, m.over || 0]; };
// A door with a curved top: one that swings, with no glass beside or over it. Any other keeps its shape in the drawing and is made square
export const archDoor = (d) => d?.shape?.k === 'arch' && !d.up && !d.lift && !(d.make?.opens && d.make.opens !== 'swing') && !besideOf(d).some((x) => x) && riseOf({ ...d, head: d.head ?? 80 }) > 0.01;
// how far the top of a door curves up, in inches: 0 flat, null a half circle whatever its width. The edit that does it, or { say } why not
export function doorTopOp(d, i = null) {
  const half = widthIn(d) / 2, head = d.head ?? 80; if (i !== 0 && (d.up || besideOf(d).some((x) => x) || (d.make?.opens && d.make.opens !== 'swing'))) return { say: 'Only a door that swings, with no glass beside or over it, can have a round top' };
  const r = i == null ? half : Math.max(0, Math.min(Math.max(half, head - 42), i)), full = Math.abs(r - half) < 0.05; if (r > head - 24) return { say: 'This door is too low for that curve. Make it higher, or type a smaller curve' };
  return { t: 'setDoor', id: d.id, set: { shape: r < 0.5 ? null : full ? { k: 'arch', half: true } : { k: 'arch', rise: r } }, label: r < 0.5 ? 'Flat top on a door' : full ? 'Round top on a door' : `Curve of a door ${fmtIn(r)}` };
}
export const leafIn = (d) => { const [l, r] = besideOf(d); return l || r ? { ...d, s: d.s + l / CELL_IN, width: d.width - (l + r) / CELL_IN } : d; };
// The design of a leaf, flat, in inches from the hinge: { lines: rectangles [u0, z0, u1, z1], panes: the ones that are glass }
const grid = (u0, z0, u1, z1, nx, ny, g) => Array.from({ length: nx * ny }, (_, k) => { const i = k % nx, j = Math.floor(k / nx), w = (u1 - u0 + g) / nx, h = (z1 - z0 + g) / ny; return [u0 + i * w, z0 + j * h, u0 + (i + 1) * w - g, z0 + (j + 1) * h - g]; });
export function designOf(style, w, h) {
  if (style === 'flush' || h < 60 || w < 15) return { lines: [], panes: [] }; const s = Math.min(4.5, w / 5), a = 8, b = h - 5, e = w - s, G = Math.min(3.5, w / 9), n = h * 0.45;
  const L = { shaker: { lines: [[s, a, e, b]] }, three: { lines: grid(s, a, e, b, 1, 3, G) }, five: { lines: grid(s, a, e, b, 1, 5, G) }, tall: { lines: grid(s, a, e, b, 2, 1, G) }, planks: { lines: grid(0.4, 0.4, w - 0.4, h - 0.4, Math.max(3, Math.round(w / 6)), 1, 0.25) }, barn: { lines: [[s, a, e, n], [s, n + G, e, b], ...grid(s, a, e, n, Math.max(2, Math.round(w / 8)), 1, 0.3), ...grid(s, n + G, e, b, Math.max(2, Math.round(w / 8)), 1, 0.3)] },
    louver: { lines: [...grid(s, a, e, n, 1, 14, 0.5), ...grid(s, n + G, e, b, 1, 14, 0.5)] }, full: { panes: [[s, a, e, b]] }, french: { panes: grid(s, a, e, b, 2, 5, 1) }, tenlight: { panes: grid(s, a, e, b, 3, 5, 1) }, half: { lines: grid(s, a, e, n - G, 2, 1, G), panes: [[s, n, e, b]] }, craftsman: { lines: grid(s, a, e, h * 0.68, 2, 1, G), panes: grid(s, h * 0.68 + G, e, b, 3, 1, 1) }, slot: { panes: [[e - Math.min(5, w / 6), a, e, b]] }, modern: { panes: grid(w * 0.3, a + 4, w * 0.7, b - 2, 1, 4, 5) } }[style];
  if (L) return { lines: L.lines || [], panes: L.panes || [] }; if (style !== 'six') return { lines: [[s, 8, e, 34], [s, 41, e, h - 5]], panes: [] };
  const m = w / 2, g = Math.min(2, w / 14); return { lines: [[8, 32], [38, h - 21], [h - 16, h - 5]].flatMap(([p, q]) => [[s, p, m - g, q], [m + g, p, e, q]]), panes: [] };
}
// A door with a curved top, flat, in inches from its hinge and over the floor: { frame, body, panels, panes }, each a list of outlines. L: how wide it is, two: a leaf goes to its middle.
// Its frame, its leaf and what is on the leaf all follow the same curve
export function archParts({ L, head, shape, two = false, glazed = false, style = null }) {
  const f = RULES.doorLeaf.lining, e = f + 0.125, turn = (r) => (areaOf(r) < 0 ? [...r].reverse() : r), cut = (p, b) => difference([p], b), into = (R, n) => R.flatMap((r) => inset(turn(r), n, cut)), at = (drop) => turn(facets(outline({ width: L / CELL_IN, sill: -drop, head, shape: { k: 'arch', rise: riseOf({ width: L / CELL_IN, head, shape }) } }), 0.05));
  const frame = intersect(difference([at(0)], into([at(f)], f)), [strip(-BIG, BIG, 0, BIG)]), body = intersect(into([at(e)], e), [strip(-BIG, two ? L / 2 - 0.06 : BIG, 0, BIG)]), w = (two ? L / 2 : L - f) - e, h = head - e, D = glazed ? { lines: [], panes: [[0, Math.min(9, h / 4), w, h]] } : designOf(style, w, h);
  const inner = into(body, glazed ? Math.min(4, w / 4) : style === 'planks' ? 0.4 : Math.min(4.5, w / 5)), on = (L_) => L_.map(([a, b, c, d]) => intersect(inner, [strip(a + f, c + f, b, d)])).filter((R) => R.length);
  return { frame, body, panels: on(D.lines), panes: on(D.panes), w };
}
export const panelsOf = (style, w, h) => designOf(style, w, h).lines;
