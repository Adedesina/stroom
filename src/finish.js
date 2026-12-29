// finish.js: what a wall and a roof wear outside (2026-12-23). Paint and boards are a property of the wall, set by a step like any other; everything here is worked out from it.
//   wall.look = { face: 'lap' | 'board' | 'brick' | 'plain' | 'panel', color: '#rrggbb', course: inches between its lines, trim: '#rrggbb' or null, casing: inches }
//   roof.look = { color, trim, course: inches of each shingle showing }
// A colour is '#rrggbb' or one of the plan's own materials (materials.js). wall.look.inside is the paint of its faces that look into rooms; a wall can have that and nothing outside.
// It is worn on the side that faces outdoors only: a room inside keeps its plain walls. The white boards round the openings and at the corners are made from the openings and
// the corners, so they move with them and are never drawn. No product and no maker is meant by any of it.
import { CELL_IN, centerline, ringArea, builtTo } from './walls.js';
import { isCurved } from './curve.js';
import { bentRoof } from './shapes.js';
import { frame } from './openings.js';
import { normals, triangulate } from './loft.js';
import { doorTop, shapesOf } from './prisms.js';
import { piecesOf, hasPieces, openingsOf } from './bay.js';
import { solved, underAt } from './roof.js';
import { isHue, hue, nameOf } from './materials.js';

export const FACES = { lap: { t: 'Lap siding', course: 6, way: 1 }, board: { t: 'Upright boards', course: 16, way: 2 }, brick: { t: 'Brick', course: 2.67, way: 3 }, tile: { t: 'Upright tiles', course: 10, way: 9 }, plain: { t: 'Smooth', course: 0, way: 0 }, panel: { t: 'Fiber cement panels', course: 48, way: 4 } };      // course: a usual size, recalled, to verify
export const PAINTS = [['White', '#f4f3ee'], ['Cream', '#e9e4c9'], ['Pale green', '#cfd9c0'], ['Sage', '#9fb09a'], ['Pale blue', '#a9c4d6'], ['Blue', '#5f8fb4'], ['Deep blue', '#2f4f6f'], ['Pale grey', '#cfd2d1'], ['Grey', '#8f9698'], ['Charcoal', '#4a4f52'], ['Tan', '#cbb692'], ['Terracotta', '#b5654a'], ['Brick red', '#8f4336'], ['Black', '#26282a'], ['Oak', '#c9a77c'], ['Walnut', '#7a563c']];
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

// Does a face that looks along n belong to the side of this wall? A point of the wall round the corner can lie just as far off its line, and wore its paint (28 Dec 2026: a green flap beside a sliding door)
const nearest = (P, [x, y]) => { let best = null; for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], s = Math.max(0, Math.min(L, (x - a[0]) * u[0] + (y - a[1]) * u[1])), d = Math.hypot(a[0] + u[0] * s - x, a[1] + u[1] * s - y); if (!best || d < best.d) best = { d, u }; } return best?.u || [1, 0]; };
const faces = (P, c, n) => { const u = nearest(P, c); return Math.abs(n[0] * u[0] + n[1] * u[1]) < 0.7; };
// is this the end of that wall: square to it, within its thickness, at its first or last point (or half a wall past it, at a corner)?
const atEnd = (P, c, n, t) => [[P[0], P[1]], [P[P.length - 1], P[P.length - 2]]].some(([e, f]) => { const L = Math.hypot(e[0] - f[0], e[1] - f[1]) || 1, u = [(e[0] - f[0]) / L, (e[1] - f[1]) / L], s = (c[0] - e[0]) * u[0] + (c[1] - e[1]) * u[1], d = (c[0] - e[0]) * -u[1] + (c[1] - e[1]) * u[0]; return n[0] * u[0] + n[1] * u[1] > 0.7 && s > -t - 0.12 && s < t + 0.12 && Math.abs(d) < t / 2 + 0.12; });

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
// two walls in one straight line that wear different things (siding, then panels) are one surface in the solid, and its triangles run across the place where they meet: cut them there, or each would wear the face of the wall its middle happens to be on
const wears = (g) => JSON.stringify(g.w.look || null);
function meets(W) {
  const S = W.filter(({ g }) => !isCurved(g.w)).map(({ g, P, t }) => { const a = P[0], b = P[P.length - 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return { g, a, b, t, u: [(b[0] - a[0]) / L, (b[1] - a[1]) / L] }; }), out = [];
  S.forEach((p, i) => { for (const q of S.slice(i + 1)) if (Math.abs(p.u[0] * q.u[1] - p.u[1] * q.u[0]) < 1e-4 && wears(p.g) !== wears(q.g)) for (const e of [p.a, p.b]) for (const f of [q.a, q.b]) if (Math.hypot(e[0] - f[0], e[1] - f[1]) < 0.02) out.push({ e, u: p.u, t: Math.max(p.t, q.t) }); });
  // where a wall runs through to the outside, its end lies in the face of the wall that stops at it: one surface in the solid again, cut on the line of its two faces
  for (const { g } of W) if (!isCurved(g.w)) for (const k of [0, 1]) { const o = runsAt(g, k) && W.find((x) => x.g.id === g.ends[k].with[0]); if (!o || wears(o.g) === wears(g)) continue; const { p, u } = tip(g, k), n = [-u[1], u[0]]; for (const s of [1, -1]) out.push({ e: [p[0] + (n[0] * s * g.t) / 2, p[1] + (n[1] * s * g.t) / 2], u: n, t: o.t / 2 + 0.05, thru: true }); }
  return out;
}
const runsAt = (g, k) => g.ends?.[k]?.mode === 'butt' && g.ends[k].runs, tip = (g, k) => { const P = g.P, p = k ? P[P.length - 1] : P[0], q = k ? P[P.length - 2] : P[1], L = Math.hypot(p[0] - q[0], p[1] - q[1]) || 1; return { p, u: [(p[0] - q[0]) / L, (p[1] - q[1]) / L] }; };
// a face that is the end of a wall that runs through belongs to that wall, though it lies in the other one's face
const runEnd = (W, c, n) => W.find(({ g, t }) => [0, 1].some((k) => { if (isCurved(g.w) || !runsAt(g, k)) return false; const { p, u } = tip(g, k), s = (c[0] - p[0]) * u[0] + (c[1] - p[1]) * u[1], d = (c[1] - p[1]) * u[0] - (c[0] - p[0]) * u[1]; return n[0] * u[0] + n[1] * u[1] > 0.7 && s > 0 && s < 4 && Math.abs(d) < t / 2; }));
export function cutAtMeets(m, W) {
  const J = meets(W); if (!J.length) return m; const v = [...m.v]; let t = m.t;
  for (const { e, u, t: th } of J) {
    const s = (k) => (v[k][0] / CELL_IN - e[0]) * u[0] + (v[k][1] / CELL_IN - e[1]) * u[1], off = (k) => Math.abs((v[k][1] / CELL_IN - e[1]) * u[0] - (v[k][0] / CELL_IN - e[0]) * u[1]), next = [];
    for (const T of t) {
      const d = T.map(s); if (Math.min(...d) > -1e-3 || Math.max(...d) < 1e-3 || T.some((k) => off(k) > th)) { next.push(T); continue; }
      for (const side of [1, -1]) { const ring = []; for (let i = 0; i < 3; i++) { const j = (i + 1) % 3, a = d[i] * side, b = d[j] * side; if (a >= 0) ring.push(T[i]); if ((a > 0 && b < 0) || (a < 0 && b > 0)) { const f = a / (a - b); ring.push(v.push(v[T[i]].map((x, n) => x + (v[T[j]][n] - x) * f)) - 1); } }
        for (let i = 2; i < ring.length; i++) { const q = [ring[0], ring[i - 1], ring[i]]; q.s = T.s; next.push(q); } }
    } t = next;
  }
  return { ...m, v, t };
}
// a wall that goes on up past the ceiling to a slanted roof has a room beside it below and the sky above, over the flat roof of that room: cut its faces at the ceiling
export function cutAtHeight(m, z) {
  const v = [...m.v], t = []; for (const T of m.t) { const d = T.map((k) => v[k][2] - z); if (Math.min(...d) > -1e-3 || Math.max(...d) < 1e-3) { t.push(T); continue; }
    for (const side of [1, -1]) { const ring = []; for (let i = 0; i < 3; i++) { const j = (i + 1) % 3, a = d[i] * side, b = d[j] * side; if (a >= 0) ring.push(T[i]); if ((a > 0 && b < 0) || (a < 0 && b > 0)) { const f = a / (a - b); ring.push(v.push(v[T[i]].map((x, n) => x + (v[T[j]][n] - x) * f)) - 1); } } for (let i = 2; i < ring.length; i++) { const q = [ring[0], ring[i - 1], ring[i]]; q.s = T.s; t.push(q); } } }
  return t.length === m.t.length ? m : { ...m, v, t };
}
// high.on: the walls that go on up. Above the ceiling only they are there
// where the slanted roofs of a level cover it, without what stands out past the walls, in cells
export const slantsOver = (shapes) => Object.values(shapes || {}).filter((s) => (s.slope || bentRoof(s)) && s.profile?.pts?.length > 2 && !s.hide).map(({ at: { o, u, v }, profile }) => profile.pts.map(({ p }) => [0, 1].map((k) => (o[k] + u[k] * p[0] + v[k] * p[1]) / CELL_IN)));
// a level's wall solid, sorted by what each face wears: [{ look, mesh }], look null for a plain face. high: { top, under }, the ceiling in inches and what the slanted roofs cover
export function dress(m, geo, fp, high = null) {
  const W = [...dressed(geo, (k) => isHue(k?.inside)), ...framesOf(geo)], all = (geo.solids || []).filter((b) => b.body && b.foot && b.z), R = (geo.niches || []).filter((b) => b.body && b.foot && b.z), S = [...all, ...R].some((b) => b.look) || (W.length && R.length) ? all : []; if (!W.length && !S.length && !R.some((b) => b.look)) return [{ look: null, mesh: m }]; m = cutAtMeets(m, W.filter((q) => !q.glass)); if (high?.under.length) m = cutAtHeight(m, high.top); const N = normals(m), by = new Map(), holes = holesIn(W.filter((q) => !q.glass), fp);
  // a face of a body that stands on a wall: a hair's breadth behind it one is inside that body
  const worn = (T, n) => { const c = [0, 1, 2].map((k) => (m.v[T[0]][k] + m.v[T[1]][k] + m.v[T[2]][k]) / 3 - n[k] * 0.12), at = (L, c) => { const on = L.filter((b) => c[2] > b.z[0] - 1e-3 && c[2] < b.z[1] + 1e-3 && isIn([c[0] / CELL_IN, c[1] / CELL_IN], b.foot)); return on.find((b) => b.form.o.held) || on.find((b) => b.look) || on[0]; }, b = at(S, c);      // a shelf in a niche of a panel is within the outline of that panel too
    if (!R.length || b?.form.o.held) return b?.look || null;
    // and a hair's breadth before it one is in a niche: that wears its own, else that of the panel it is cut in, else that of its wall
    const q = at(R, c.map((v, k) => v + n[k] * 0.24)); if (!q || q.look || b?.look) return (q || b)?.look || b?.look || null; const w = geo.walls.get(q.wall)?.w?.look, sd = q.form.o.side === -1 ? -1 : 1; if (b || !w) return null; const room = isIn([q.mid[0] + q.n[0] * sd * 0.6, q.mid[1] + q.n[1] * sd * 0.6], fp); return room ? (isHue(w.inside) ? { face: 'plain', color: w.inside, course: 0 } : null) : okLook(w) ? { face: 'plain', color: w.color, course: 0 } : null; };
  m.t.forEach((T, i) => {
    const n = N[i]; let look = holes.length && n ? holes.find((h) => h.on(T.map((k) => m.v[k])))?.look || null : null; if (!look && n && (S.length || R.length)) look = worn(T, n); if (!look && n && Math.abs(n[2]) < 0.05) { const c = [0, 1].map((k) => (m.v[T[0]][k] + m.v[T[1]][k] + m.v[T[2]][k]) / 3 / CELL_IN); const up = high?.under.length && Math.min(...T.map((k) => m.v[k][2])) > high.top - 0.01, by1 = [c[0] + n[0] * 0.6, c[1] + n[1] * 0.6], room = isIn(by1, fp) && !(up && !high.under.some((r) => isIn(by1, [r]))); const thru = runEnd(W, c, n); for (const { g, P, t, look: q, glass } of thru ? [] : W) { if (up && high.on?.length && !high.on.includes(g.w.id)) continue; if (!glass && !(room ? isHue(q.inside) : okLook(q))) continue; const d = across(P, c, t); if (d != null && Math.abs(Math.abs(d) - t / 2) < 0.12 && faces(P, c, n)) { look = glass ? q : room ? { face: 'plain', color: q.inside, course: 0 } : q; break; } }
      // the end of a wall that stands free wears what its outside wears. Only where it is no other wall's face
      if (thru) look = thru.glass ? thru.look : room ? (isHue(thru.g.w.look?.inside) ? { face: 'plain', color: thru.g.w.look.inside, course: 0 } : null) : okLook(thru.g.w.look) ? thru.g.w.look : null; else if (!look) for (const { g, P, t, look: q, glass } of W) { if (up && high.on?.length && !high.on.includes(g.w.id) || !(glass || (room ? isHue(q.inside) : okLook(q))) || !atEnd(P, c, n, t)) continue; look = glass ? q : room ? { face: 'plain', color: q.inside, course: 0 } : q; break; } }
    // its top and its foot (not the sill or the head of an opening) are the wall's own too: the top of a garden wall, and of one the next storey stands on
    if (!look && n && Math.abs(n[2]) > 0.99) { const c = [0, 1].map((k) => (m.v[T[0]][k] + m.v[T[1]][k] + m.v[T[2]][k]) / 3 / CELL_IN); const z = m.v[T[0]][2]; for (const { g, P, t, look: q, glass } of W) if (glass || okLook(q)) { const d = across(P, c, t); if (d != null && Math.abs(d) < t / 2 + 0.02 && !edgeOf(g, c, z)) { look = glass ? q : { face: 'plain', color: q.color, course: 0 }; break; } } }
    const k = look ? JSON.stringify(look) : ''; if (!by.has(k)) by.set(k, { look, idx: [] }); by.get(k).idx.push(i);
  });
  return [...by.values()].map(({ look, idx }) => ({ look, mesh: idx.length === m.t.length ? m : sub(m, idx) }));
}
// the solid of the roofs, sorted the same way: { look, part: 'top' | 'edge' | 'under', rise }. rise: how much higher each course of shingles starts than the last, in inches
export function dressRoof(m, roofs, clear) {
  const N = normals(m), S = roofs.map((r) => solved(r, clear)), by = new Map(); m.t.forEach((T, i) => {
    const n = N[i]; if (!n) return; const c = [0, 1, 2].map((k) => (m.v[T[0]][k] + m.v[T[1]][k] + m.v[T[2]][k]) / 3), part = n[2] > 0.02 ? 'top' : n[2] < -0.02 ? 'under' : 'edge'; let best = 0, off = Infinity; S.forEach((q, k) => { const o = q.out; if (c[0] < o[0] - 1 || c[0] > o[2] + 1 || c[1] < o[1] - 1 || c[1] > o[3] + 1) return; const e = Math.abs(q.under(c[0], c[1]) + (part === 'under' ? 0 : q.up) - c[2]); if (e < off - 1e-3) { off = e; best = k; } });
    const look = { ...ROOF_LOOK, ...(roofs[best].look || {}) }, rise = part === 'top' ? look.course * Math.sin(Math.atan(S[best].p)) : 0, k = JSON.stringify([part, look, rise]); if (!by.has(k)) by.set(k, { look, part, rise, idx: [], roof: roofs[best].id }); by.get(k).idx.push(i);
  }); return [...by.values()].map(({ idx, ...q }) => ({ ...q, mesh: sub(m, idx) }));
}

// the solid of a shape, or of several that are joined, sorted by what each face wears: [{ color, rise, mesh }], color null where nobody painted it. rise: how much higher each course of
// shingles starts than the last, in inches; 0 where there are none. face, course: its boards, bricks or tiles, on what stands up; what lies flat is plain. root: whose faces they are where the solid does not say, and in a hole that another shape cuts: the sides of a cut are of what it is cut in
export function dressShape(m, shapes, root) {
  const N = normals(m), by = new Map(); m.t.forEach((T, i) => {
    const n = N[i]; if (!n) return; const own = shapes[m.faces?.[T.s]?.id], sh = own && !own.cut ? own : shapes[root], q = okLook(sh?.look) ? sh.look : null, top = n[2] > 0.02, color = !q ? null : sh.slope && !top ? q.trim || q.color : q.color, rise = q && sh.slope && top && n[2] < 0.9999 ? Math.round((q.course ?? ROOF_LOOK.course) * Math.sqrt(1 - n[2] * n[2]) * 100) / 100 : 0, face = q && !sh.slope && (sh.hollow || Math.abs(n[2]) < 0.72) && FACES[q.face]?.way ? q.face : null, k = `${color}|${rise}|${face}`;
    if (!by.has(k)) by.set(k, { color, rise, ...(face ? { face, course: q.course } : {}), idx: [] }); by.get(k).idx.push(i);
  }); return [...by.values()].map(({ idx, ...q }) => ({ ...q, mesh: sub(m, idx) }));
}
// a roof drawn as a shape, in the colors it was given: { look, part, rise, mesh } as above
export function dressSlope(m, look) {
  const N = normals(m), by = new Map(), L = { ...ROOF_LOOK, ...look }, far = (i) => { const n = N[i], p = m.v[m.t[i][0]]; return n[0] * p[0] + n[1] * p[1] + n[2] * p[2]; }, up = N.flatMap((n, i) => (n && n[2] > 0.02 ? [{ q: n, d: far(i) }] : [])), own = (n, i) => n[2] < -0.999 || up.some(({ q, d }) => q[0] * n[0] + q[1] * n[1] + q[2] * n[2] < -0.9995 && d + far(i) > 0.5);      // under: a thickness below a top of its own. meets: where it was cut to lie on another roof. It lies in that roof's face, so it is as dark, or it would show through as a pale line
  m.t.forEach((T, i) => { const n = N[i]; if (!n) return; const part = n[2] > 0.02 ? 'top' : n[2] < -0.02 ? (own(n, i) ? 'under' : 'meets') : 'edge', rise = part === 'top' ? Math.round(L.course * Math.sqrt(Math.max(0, 1 - n[2] * n[2])) * 100) / 100 : 0, k = `${part}${rise}`; if (!by.has(k)) by.set(k, { look: L, part, rise, idx: [] }); by.get(k).idx.push(i); });
  return [...by.values()].map(({ idx, ...q }) => ({ ...q, mesh: sub(m, idx) }));
}
// ---------- the cornice ----------
// wall.look.cornice = { h, out, wide }: how high it is, how far its top stands out, how wide a bracket is (inches). It hangs from the top of the wall on the side that faces outdoors. Its brackets are not placed
// by hand and not kept: a pair at each end and one over every pier between the windows of this wall, so they go along when a window moves; with no windows, evenly spaced.
const capped = (ring) => { const a = ringArea(ring) < 0 ? [...ring].reverse() : ring; return { a, n: a.length, f: triangulate(a.map(([d, z], i) => [d, z, i])) || [] }; };
export function bracketsOf(L, wide, mids) { const ends = [wide / 2 + 1, wide * 1.5 + 4], P = mids.length > 1 ? mids.slice(1).map((m, i) => (m + mids[i]) / 2) : Array.from({ length: Math.max(0, Math.round(L / 36) - 1) }, (_, i, A = Math.round(L / 36)) => (L * (i + 1)) / A); return [...ends, ...P, ...ends.map((x) => L - x)].filter((x, i, A) => x > 0 && x < L && !(i >= 2 && i < A.length - 2 && (x < ends[1] + wide * 1.5 || x > L - ends[1] - wide * 1.5))); }
function cornices(geo, fp, roofs, clear) {
  const out = []; for (const { g, t } of dressed(geo)) {
    const C = g.w.look.cornice; if (!C || isCurved(g.w)) continue; const F = frame(g.w), T = t * CELL_IN, m = F.at(F.L / 2), sd = [1, -1].find((e) => !isIn([m.p[0] + m.n[0] * e * (t / 2 + 0.6), m.p[1] + m.n[1] * e * (t / 2 + 0.6)], fp)); if (!sd) continue;
    const top = builtTo(g, clear), z = top - C.h, o = F.at(0), e = T / 2, U = [-e, F.L * CELL_IN + e], color = C.color || g.w.look.trim || g.w.look.color, at = (u, d) => [o.p[0] * CELL_IN + o.t[0] * u + o.n[0] * sd * (T / 2 + d), o.p[1] * CELL_IN + o.t[1] * u + o.n[1] * sd * (T / 2 + d)];
    // one run of a section, [out, up] corners, from u0 to u1. Where the wall round an outside corner has the same cornice, the two meet in a mitre (turn)
    const turn = [0, F.L].map((s) => { const p = F.at(s).p; return [...geo.walls.values()].some((q) => q.w && q.id !== g.id && !isCurved(q.w) && q.w.look?.cornice?.out === C.out && q.w.look.cornice.h === C.h && [[q.w.x1, q.w.y1], [q.w.x2, q.w.y2]].some((e, i) => { const G = [[q.w.x2, q.w.y2], [q.w.x1, q.w.y1]][i], l = Math.hypot(G[0] - e[0], G[1] - e[1]) || 1, v = [(G[0] - e[0]) / l, (G[1] - e[1]) / l], n = F.at(s).n, a = F.at(s).t; return Math.hypot(e[0] - p[0], e[1] - p[1]) < 0.05 && Math.abs(v[0] * a[0] + v[1] * a[1]) < 0.02 && (v[0] * n[0] + v[1] * n[1]) * sd < 0; })) ? 1 : 0; });
    const run = (ring, u0, u1, m0 = 0, m1 = 0) => { const { a, f, n } = capped(ring), v = [...a.map(([d, y]) => [...at(u0 - d * m0, d), z + y]), ...a.map(([d, y]) => [...at(u1 + d * m1, d), z + y])], T_ = []; for (const q of f) { const A = [q[0], q[1], q[2]], B = [q[0] + n, q[2] + n, q[1] + n]; A.s = 0; B.s = 1; T_.push(A, B); } for (let i = 0; i < n; i++) { const j = (i + 1) % n, A = [i, i + n, j + n], B = [i, j + n, j]; A.s = B.s = 2 + i; T_.push(A, B); }
      let vol = 0; for (const [i, j, k] of T_) { const [p, q, r] = [v[i], v[j], v[k]]; vol += p[0] * (q[1] * r[2] - q[2] * r[1]) - p[1] * (q[0] * r[2] - q[2] * r[0]) + p[2] * (q[0] * r[1] - q[1] * r[0]); } if (vol < 0) for (const q of T_) [q[1], q[2]] = [q[2], q[1]]; out.push({ color, mesh: { v, t: T_ } }); };
    const h = C.h, w = C.out, lid = h * 0.74; run([[-0.02, 0], [1.6, 0], [1.6, h * 0.08], [0.9, h * 0.1], [0.9, lid], [-0.02, lid]], ...U, ...turn);      // the board behind, with a bead at its foot
    run([[-0.02, lid], [w * 0.72, lid], [w * 0.72, lid + h * 0.08], [w * 0.86, h * 0.88], [w, h * 0.93], [w, h], [-0.02, h]], U[0] - (turn[0] ? 0 : w * 0.12), U[1] + (turn[1] ? 0 : w * 0.12), ...turn);      // what stands out
    const mids = [...new Set(openingsOf(g).filter((q) => q.sill != null).map((q) => Math.round(((q.s0 + q.s1) / 2) * CELL_IN + e)))].sort((a, b) => a - b), k = w * 0.64;      // a bracket: full at the top, drawn in like an S towards its foot
    for (const x of bracketsOf(U[1] - U[0], C.wide, mids)) run([[0.85, h * 0.14], [k * 0.3, h * 0.16], [k * 0.42, h * 0.27], [k * 0.4, h * 0.4], [k * 0.62, h * 0.5], [k * 0.95, h * 0.56], [k, h * 0.66], [k, lid + 0.02], [0.85, lid + 0.02]], U[0] + x - C.wide / 2, U[0] + x + C.wide / 2);
  } return out;
}
// ---------- the boards round the openings and at the corners ----------
const FACE = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]];
const PROUD = 0.9;      // inches a board stands off the siding
function bar(ring, z0, z1) { const v = [...ring.map((p) => [p[0], p[1], z0]), ...ring.map((p) => [p[0], p[1], z1])], turn = ringArea(ring) < 0, t = FACE.map((q, i) => { const T = turn ? [q[0], q[2], q[1]] : [...q]; T.s = i >> 1; return T; }); return { v, t }; }
// [{ color, mesh }], in inches from the level's floor
// piers, panels and bands of a front laid out by the bay (bay.js), on the face that looks outdoors
function pieces(geo, fp, clear, down) {
  const out = []; for (const g of geo.walls.values()) {
    if (!g.w || g.w.kind || isCurved(g.w) || !hasPieces(g)) continue; const F = frame(g.w), T = g.t * CELL_IN, m = F.at(F.L / 2), sd = [1, -1].find((e) => !isIn([m.p[0] + m.n[0] * e * (g.t / 2 + 0.6), m.p[1] + m.n[1] * e * (g.t / 2 + 0.6)], fp)); if (!sd) continue;
    const L = F.L * CELL_IN, ends = [0, F.L].map((s, i) => { const p = F.at(s), q = [p.p[0] + p.t[0] * (i ? 1 : -1) * (g.t / 2 + 0.6), p.p[1] + p.t[1] * (i ? 1 : -1) * (g.t / 2 + 0.6)]; return isIn(q, fp) ? 0 : T / 2; });      // to the outside corner, or to where the next wall starts
    const o = F.at(0), at = (u, d) => [o.p[0] * CELL_IN + o.t[0] * u + o.n[0] * sd * (T / 2 + d), o.p[1] * CELL_IN + o.t[1] * u + o.n[1] * sd * (T / 2 + d)], look = okLook(g.w.look) ? g.w.look : { color: '#e9e6df' };
    for (const p of piecesOf(openingsOf(g), [-ends[0], L + ends[1]], [-down, builtTo(g, clear)], look)) out.push({ color: p.color, mesh: bar([at(p.u[0], -0.02), at(p.u[1], -0.02), at(p.u[1], p.d), at(p.u[0], p.d)], ...p.z) });
  } return out;
}
export function trims(geo, fp, roofs, clear, down = 0) {      // down: how far corner boards run on under this floor, over the edge of it
  const out = [], W = dressed(geo).filter(({ g }) => g.w.look.trim), byWall = new Map(W.map((q) => [q.g.id, q])); const add = (color, m) => out.push({ color, mesh: m });
  for (const { g, t } of W) {
    if (isCurved(g.w)) continue; const F = frame(g.w), c = g.w.look.casing ?? 4, T = t * CELL_IN; if (!(c > 0)) continue;
    for (const o of g.openings) {
      const f = o.form?.o; if (o.kind === 'solid' || o.lift || o.shape || f?.shape || f?.outs?.length || o.mullions) continue; const q = [o.s0, o.s1 ?? (o.s0 ?? 0) + (o.width ?? 0)]; if (o.s0 == null || !(q[1] > q[0])) { const S = (o.cut || o.rings?.flat() || []).map((p) => F.along(p)); if (!S.length) continue; q[0] = Math.min(...S); q[1] = Math.max(...S); }
      const win = o.kind === 'window', z0 = win ? o.sill ?? 30 : -(o.low || 0), z1 = win ? o.head ?? 84 : doorTop(o) * 12, a = q[0] * CELL_IN, b = q[1] * CELL_IN, mid = F.at((q[0] + q[1]) / 2);
      for (const sd of [1, -1]) {
        if (isIn([mid.p[0] + mid.n[0] * sd * (t / 2 + 0.6), mid.p[1] + mid.n[1] * sd * (t / 2 + 0.6)], fp)) continue; const at = (u, d) => { const p = F.at(0); return [p.p[0] * CELL_IN + p.t[0] * u + p.n[0] * sd * (T / 2 + d), p.p[1] * CELL_IN + p.t[1] * u + p.n[1] * sd * (T / 2 + d)]; }, put = (u0, u1, y0, y1, d = PROUD) => { if (y1 - y0 > 0.05) add(g.w.look.trim, bar([at(u0, -0.02), at(u1, -0.02), at(u1, d), at(u0, d)], y0, y1)); };
        put(a - c, a, z0, z1); put(b, b + c, z0, z1); put(a - c - 0.5, b + c + 0.5, z1, z1 + c * 1.15, PROUD * 1.4); if (z0 > 1) put(a - c - 0.5, b + c + 0.5, z0 - 2, z0, PROUD * 2);
      }
    }
  }
  for (const c of cornices(geo, fp, roofs, clear)) out.push(c); for (const c of pieces(geo, fp, clear, down)) out.push(c);
  // corners: where two outside faces that both wear boards meet (brick turns its corner without one: casing 0), turning away from the room
  for (const { outer } of shapesOf(fp)) {
    const R = outer.filter((p, i) => { const a = outer[(i + outer.length - 1) % outer.length], b = outer[(i + 1) % outer.length]; return Math.abs((p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0])) > 1e-3; }), sg = Math.sign(ringArea(R)), n = R.length;
    R.forEach((p, i) => {
      const a = R[(i + n - 1) % n], b = R[(i + 1) % n], u = [p[0] - a[0], p[1] - a[1]], v = [b[0] - p[0], b[1] - p[1]], lu = Math.hypot(...u), lv = Math.hypot(...v), x = (u[0] * v[1] - u[1] * v[0]) / lu / lv; if (x * sg < 0.5 || lu < 1.5 || lv < 1.5) return;
      const on = (d) => { const q = [p[0] + d[0] * 0.7, p[1] + d[1] * 0.7]; return W.find((w) => { const k = across(w.P, q, w.t); return k != null && Math.abs(Math.abs(k) - w.t / 2) < 0.15; }); }, du = [-u[0] / lu, -u[1] / lu], dv = [v[0] / lv, v[1] / lv], A = on(du), B = on(dv); if (!A || !B || A.g.w.look.casing === 0) return;
      const w = Math.max(A.g.w.look.casing ?? 4, 3.5), top = Math.min(underAt(roofs, p[0], p[1], clear) ?? clear, ...[A, B].map((q) => q.g.w.height ?? Infinity)) + (roofs.length ? 0 : Math.min(A.g.up || 0, B.g.up || 0)), P = p.map((k) => k * CELL_IN), c = A.g.w.look.trim, e = PROUD, pt = (i, j) => [P[0] + du[0] * i + dv[0] * j, P[1] + du[1] * i + dv[1] * j];
      add(c, bar([pt(-e, -e), pt(w, -e), pt(w, 0.02), pt(-e, 0.02)], -down, top)); add(c, bar([pt(-e, 0.02), pt(0.02, 0.02), pt(0.02, w), pt(-e, w)], -down, top));
    });
  }
  void byWall; return out;
}
