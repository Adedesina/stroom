// finish.js: what a wall and a roof wear outside (2026-12-23). Paint and boards are a property of the wall, set by a step like any other; everything here is worked out from it.
//   wall.look = { face: 'lap' | 'board' | 'brick' | 'plain', color: '#rrggbb', course: inches between its lines, trim: '#rrggbb' or null, casing: inches }
//   shape.look = { color, trim, course: inches of each shingle showing }      on a sloped roof the trim is its edges and its underside; any other shape has one colour all over
// A colour is '#rrggbb' or one of the plan's own materials (materials.js). wall.look.inside is the paint of its faces that look into rooms; a wall can have that and nothing outside.
// It is worn on the side that faces outdoors only: a room inside keeps its plain walls. The white boards round the openings and at the corners are made from the openings and
// the corners, so they move with them and are never drawn. No product and no maker is meant by any of it.
import { CELL_IN, centerline, ringArea, builtTo } from './walls.js';
import { isCurved } from './curve.js';
import { frame } from './openings.js';
import { normals } from './loft.js';
import { DOOR_H, shapesOf } from './prisms.js';
import { isHue, hue, nameOf } from './materials.js';

export const FACES = { lap: { t: 'Lap siding', course: 6, way: 1 }, board: { t: 'Upright boards', course: 16, way: 2 }, brick: { t: 'Brick', course: 2.67, way: 3 }, tile: { t: 'Upright tiles', course: 10, way: 4 }, plain: { t: 'Smooth', course: 0, way: 0 } };      // course: a usual size, recalled, to verify
export const PAINTS = [['White', '#f4f3ee'], ['Cream', '#e9e4c9'], ['Pale green', '#cfd9c0'], ['Sage', '#9fb09a'], ['Pale blue', '#a9c4d6'], ['Blue', '#5f8fb4'], ['Deep blue', '#2f4f6f'], ['Pale grey', '#cfd2d1'], ['Grey', '#8f9698'], ['Charcoal', '#4a4f52'], ['Tan', '#cbb692'], ['Terracotta', '#b5654a'], ['Brick red', '#8f4336'], ['Black', '#26282a']];
export const ROOF_LOOK = { color: '#5b5f63', trim: '#f4f3ee', course: 5 }, WALL_LOOK = { face: 'lap', color: '#5f8fb4', course: 6, trim: '#f4f3ee', casing: 4 };
export const paintName = (c) => { const n = nameOf(c); if (n) return n; const h = isHue(c) ? hue(c) : String(c || ''); return PAINTS.find(([, x]) => x === h.toLowerCase())?.[0] || h.toUpperCase(); };
export const lookName = (k) => (k ? `${FACES[k.face]?.t || 'Smooth'}, ${paintName(k.color).toLowerCase()}` : 'Plain');
export const okLook = (k) => k && typeof k === 'object' && isHue(k.color);

const inRing = ([x, y], r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y) && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
export const isIn = (p, rings) => rings.reduce((c, r) => (inRing(p, r) ? !c : c), false);
const dressed = (geo, or = () => false) => [...geo.walls.values()].filter((g) => !glazed(g.w) && (okLook(g.w?.look) || or(g.w?.look))).map((g) => ({ g, P: centerline(g.w), t: g.t, look: g.w.look }));
// what is solid of a wall of glass (the post where two of them meet) and the edge of a floor behind it are its frame: { frame: a colour, or null for the usual dark one }
export const glazed = (w) => w?.kind === 'curtain' || w?.kind === 'glass', frameLook = (w) => ({ frame: isHue(w.glass?.paint) ? w.glass.paint : null }), framePaint = (w) => (glazed(w) ? frameLook(w).frame : null);
const framesOf = (geo) => [...geo.walls.values()].filter((g) => glazed(g.w)).map((g) => ({ g, P: centerline(g.w), t: g.t, look: frameLook(g.w), glass: true }));
// where a point stands beside a line of short pieces: how far off it, straight across, and whether it is past its ends by more than e
function across(P, [x, y], e) { let best = null; for (let i = 1; i < P.length; i++) { const [a, b] = [P[i - 1], P[i]], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], s = (x - a[0]) * u[0] + (y - a[1]) * u[1], d = (x - a[0]) * -u[1] + (y - a[1]) * u[0]; if (s < (i === 1 ? -e : -1e-6) || s > L + (i === P.length - 1 ? e : 1e-6)) continue; if (!best || Math.abs(d) < Math.abs(best)) best = d; } return best; }

const sub = (m, idx) => { const to = new Map(), v = [], t = idx.map((i) => { const T = m.t[i], q = T.map((k) => { if (!to.has(k)) to.set(k, v.push(m.v[k]) - 1); return to.get(k); }); q.s = T.s; return q; }); return { v, t }; };
// The sides of an opening with nothing in it are the wall itself, seen from the hole: they wear what its outside wears, smooth. One with glass keeps its plain sides, which the glass divides.
// on(corners of a face): does it lie in the thickness of the wall, at the edge of such a hole?
function holesIn(W, fp) {
  return W.filter(({ g }) => okLook(g.w.look)).flatMap(({ g, t }) => {
    const L = g.openings.filter((o) => o.fill === 'none' && o.kind === 'window'); if (!L.length) return [];
    const F = frame(g.w), m = F.at(F.L / 2), out = [1, -1].some((k) => !isIn([m.p[0] + m.n[0] * k * (t / 2 + 0.6), m.p[1] + m.n[1] * k * (t / 2 + 0.6)], fp)); if (!out) return [];
    const S = L.map((o) => [o, (o.cut || o.rings?.flat() || []).map((p) => F.along(p))]).filter(([, u]) => u.length).map(([o, u]) => [Math.min(...u) - 0.02, Math.max(...u) + 0.02, (o.sill ?? 0) - 0.1, (o.head ?? 0) + 0.1]); if (!S.length) return []; const lo = Math.min(...S.map((q) => q[0])), hi = Math.max(...S.map((q) => q[1])), look = { face: 'plain', color: g.w.look.color, course: 0 };
    return [{ look, on: (V) => { const P = V.map(([x, y]) => [x / CELL_IN, y / CELL_IN]); if (P.some((p) => F.off(p) > t / 2 + 0.03)) return false; const d = P.map((p) => { const c = F.at(F.along(p)); return (p[0] - c.p[0]) * c.n[0] + (p[1] - c.p[1]) * c.n[1]; }); if (d.every((x) => Math.abs(Math.abs(x) - t / 2) < 0.03) && Math.max(...d) - Math.min(...d) < 0.06) return false;
      const s = P.map((p) => F.along(p)), a = Math.min(...s), b = Math.max(...s), z0 = Math.min(...V.map((v) => v[2])), z1 = Math.max(...V.map((v) => v[2])); return b >= lo && a <= hi && S.some((q) => a >= q[0] && b <= q[1] && z0 >= q[2] && z1 <= q[3]); } }];
  });
}
// is a level face at c, z inches up, the sill or the head of an opening in this wall?
const spans = new WeakMap(), spanOf = (g) => { if (!spans.has(g)) { const F = frame(g.w); spans.set(g, { F, L: g.openings.map((o) => [(o.cut || o.rings?.flat() || []).map((p) => F.along(p)), o]).filter(([u]) => u.length).map(([u, o]) => [Math.min(...u) - 0.02, Math.max(...u) + 0.02, (o.sill ?? 0) - 0.1, (o.head ?? 0) + 0.1]) }); } return spans.get(g); };
const edgeOf = (g, c, z) => { const { F, L } = spanOf(g); if (!L.length) return false; const s = F.along(c); return L.some((q) => s >= q[0] && s <= q[1] && z >= q[2] && z <= q[3]); };
// a level's wall solid, sorted by what each face wears: [{ look, mesh }], look null for a plain face
export function dress(m, geo, fp) {
  const W = [...dressed(geo, (k) => isHue(k?.inside)), ...framesOf(geo)]; if (!W.length) return [{ look: null, mesh: m }]; const N = normals(m), by = new Map(), holes = holesIn(W.filter((q) => !q.glass), fp);
  m.t.forEach((T, i) => {
    const n = N[i]; let look = holes.length && n ? holes.find((h) => h.on(T.map((k) => m.v[k])))?.look || null : null; if (!look && n && Math.abs(n[2]) < 0.05) { const c = [0, 1].map((k) => (m.v[T[0]][k] + m.v[T[1]][k] + m.v[T[2]][k]) / 3 / CELL_IN); const room = isIn([c[0] + n[0] * 0.6, c[1] + n[1] * 0.6], fp); for (const { P, t, look: q, glass } of W) { if (!glass && !(room ? isHue(q.inside) : okLook(q))) continue; const d = across(P, c, t); if (d != null && Math.abs(Math.abs(d) - t / 2) < 0.12) { look = glass ? q : room ? { face: 'plain', color: q.inside, course: 0 } : q; break; } }
      if (!look && !room) { const e = W.find(({ P, t, look: q, glass }) => (glass || okLook(q)) && [[P[0], P[1]], [P.at(-1), P.at(-2)]].some(([p, q]) => { const l = Math.hypot(p[0] - q[0], p[1] - q[1]) || 1, u = [(p[0] - q[0]) / l, (p[1] - q[1]) / l]; return n[0] * u[0] + n[1] * u[1] > 0.99 && Math.abs((c[0] - p[0]) * u[0] + (c[1] - p[1]) * u[1]) < 0.1 && Math.hypot(c[0] - p[0], c[1] - p[1]) < t / 2; })); if (e) look = e.look; } }
    // its top and its foot (not the sill or the head of an opening) are the wall's own too: the top of a garden wall, and of one the next storey stands on
    if (!look && n && Math.abs(n[2]) > 0.99) { const c = [0, 1].map((k) => (m.v[T[0]][k] + m.v[T[1]][k] + m.v[T[2]][k]) / 3 / CELL_IN); const z = m.v[T[0]][2]; for (const { g, P, t, look: q, glass } of W) if (glass || okLook(q)) { const d = across(P, c, t); if (d != null && Math.abs(d) < t / 2 + 0.02 && !edgeOf(g, c, z)) { look = glass ? q : { face: 'plain', color: q.color, course: 0 }; break; } } }
    const k = look ? JSON.stringify(look) : ''; if (!by.has(k)) by.set(k, { look, idx: [] }); by.get(k).idx.push(i);
  });
  return [...by.values()].map(({ look, idx }) => ({ look, mesh: idx.length === m.t.length ? m : sub(m, idx) }));
}
// the solid of a shape, or of several that are joined, sorted by what each face wears: [{ color, rise, mesh }], color null where nobody painted it. rise: how much higher each course of
// shingles starts than the last, in inches; 0 where there are none. face, course: its boards, bricks or tiles, on what stands up; what lies flat is plain. root: whose faces they are where the solid does not say, and in a hole that another shape cuts: the sides of a cut are of what it is cut in
export function dressShape(m, shapes, root) {
  const N = normals(m), by = new Map(); m.t.forEach((T, i) => {
    const n = N[i]; if (!n) return; const own = shapes[m.faces?.[T.s]?.id], sh = own && !own.cut ? own : shapes[root], q = okLook(sh?.look) ? sh.look : null, top = n[2] > 0.02, color = !q ? null : sh.slope && !top ? q.trim || q.color : q.color, rise = q && sh.slope && top && n[2] < 0.9999 ? Math.round((q.course ?? ROOF_LOOK.course) * Math.sqrt(1 - n[2] * n[2]) * 100) / 100 : 0, face = q && !sh.slope && Math.abs(n[2]) < 0.72 && FACES[q.face]?.way ? q.face : null, k = `${color}|${rise}|${face}`;
    if (!by.has(k)) by.set(k, { color, rise, ...(face ? { face, course: q.course } : {}), idx: [] }); by.get(k).idx.push(i);
  }); return [...by.values()].map(({ idx, ...q }) => ({ ...q, mesh: sub(m, idx) }));
}

// ---------- the boards round the openings and at the corners ----------
const FACE = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]];
const PROUD = 0.9;      // inches a board stands off the siding
function bar(ring, z0, z1) { const v = [...ring.map((p) => [p[0], p[1], z0]), ...ring.map((p) => [p[0], p[1], z1])], turn = ringArea(ring) < 0, t = FACE.map((q, i) => { const T = turn ? [q[0], q[2], q[1]] : [...q]; T.s = i >> 1; return T; }); return { v, t }; }
// [{ color, mesh }], in inches from the level's floor. K: what roofs and cuts do to the walls of the level (carve.js, cutLevel)
export function trims(geo, fp, clear, K = null) {
  const out = [], W = dressed(geo).filter(({ g }) => g.w.look.trim), byWall = new Map(W.map((q) => [q.g.id, q])); const add = (color, m, id) => { const q = K ? K.piece(m, id) : m; if (q.t.length) out.push({ color, mesh: q }); }, high = (g, p) => K?.fit?.at(g, p) ?? builtTo(g, clear);
  for (const { g, t } of W) {
    if (isCurved(g.w)) continue; const F = frame(g.w), c = g.w.look.casing ?? 4, T = t * CELL_IN; if (!(c > 0)) continue;
    for (const o of g.openings) {
      const f = o.form?.o; if (o.kind === 'solid' || o.lift || o.shape || f?.shape || f?.outs?.length || o.mullions) continue; const q = [o.s0, o.s1 ?? (o.s0 ?? 0) + (o.width ?? 0)]; if (o.s0 == null || !(q[1] > q[0])) { const S = (o.cut || o.rings?.flat() || []).map((p) => F.along(p)); if (!S.length) continue; q[0] = Math.min(...S); q[1] = Math.max(...S); }
      const win = o.kind === 'window', z0 = win ? o.sill ?? 30 : 0, z1 = win ? o.head ?? 84 : DOOR_H * 12, a = q[0] * CELL_IN, b = q[1] * CELL_IN, mid = F.at((q[0] + q[1]) / 2);
      for (const sd of [1, -1]) {
        if (isIn([mid.p[0] + mid.n[0] * sd * (t / 2 + 0.6), mid.p[1] + mid.n[1] * sd * (t / 2 + 0.6)], fp)) continue; const at = (u, d) => { const p = F.at(0); return [p.p[0] * CELL_IN + p.t[0] * u + p.n[0] * sd * (T / 2 + d), p.p[1] * CELL_IN + p.t[1] * u + p.n[1] * sd * (T / 2 + d)]; }, put = (u0, u1, y0, y1, d = PROUD) => { if (y1 - y0 > 0.05) add(g.w.look.trim, bar([at(u0, -0.02), at(u1, -0.02), at(u1, d), at(u0, d)], y0, y1), g.id); };
        put(a - c, a, z0, z1); put(b, b + c, z0, z1); put(a - c - 0.5, b + c + 0.5, z1, z1 + c * 1.15, PROUD * 1.4); if (z0 > 1) put(a - c - 0.5, b + c + 0.5, z0 - 2, z0, PROUD * 2);
      }
    }
  }
  // corners: where two outside faces that both wear boards meet, turning away from the room
  for (const { outer } of shapesOf(fp)) {
    const R = outer.filter((p, i) => { const a = outer[(i + outer.length - 1) % outer.length], b = outer[(i + 1) % outer.length]; return Math.abs((p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0])) > 1e-3; }), sg = Math.sign(ringArea(R)), n = R.length;
    R.forEach((p, i) => {
      const a = R[(i + n - 1) % n], b = R[(i + 1) % n], u = [p[0] - a[0], p[1] - a[1]], v = [b[0] - p[0], b[1] - p[1]], lu = Math.hypot(...u), lv = Math.hypot(...v), x = (u[0] * v[1] - u[1] * v[0]) / lu / lv; if (x * sg < 0.5 || lu < 1.5 || lv < 1.5) return;
      const on = (d) => { const q = [p[0] + d[0] * 0.7, p[1] + d[1] * 0.7]; return W.find((w) => { const k = across(w.P, q, w.t); return k != null && Math.abs(Math.abs(k) - w.t / 2) < 0.15; }); }, du = [-u[0] / lu, -u[1] / lu], dv = [v[0] / lv, v[1] / lv], A = on(du), B = on(dv); if (!A || !B) return;
      const w = Math.max(A.g.w.look.casing ?? 4, 3.5), inn = [p[0] + (du[0] + dv[0]) * 0.1, p[1] + (du[1] + dv[1]) * 0.1], top = Math.min(high(A.g, inn), high(B.g, inn)), P = p.map((k) => k * CELL_IN), c = A.g.w.look.trim, e = PROUD, pt = (i, j) => [P[0] + du[0] * i + dv[0] * j, P[1] + du[1] * i + dv[1] * j];
      add(c, bar([pt(-e, -e), pt(w, -e), pt(w, 0.02), pt(-e, 0.02)], 0, top), A.g.id); add(c, bar([pt(-e, 0.02), pt(0.02, 0.02), pt(0.02, w), pt(-e, w)], 0, top), B.g.id);
    });
  }
  void byWall; return out;
}
