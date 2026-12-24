// fitted.js: shapes that answer to what stands about them (2026-12-24). Two things, both worked out and never stored, so they follow every edit:
//   fit: true on a floor       it is laid up to whatever stands on it: the foot of a stair with its side walls, walls (not across a doorway), a planter, a bench. No tracing round them
//   fill: { mat, down }         a hollow (a cut) that holds something: soil in a bed, water in a basin. It fills the hollow to `down` inches below the rim
// carve.js asks here, and everything that draws asks carve.js: plan, 3D, section, elevation and IFC show the same floor and the same soil.
import { minus, trimmed, shadow, READY } from './csg.js';
import { raised } from './built.js';
import { boxOf } from './solids.js';
import { solveWalls, union, wallT, CELL_IN } from './walls.js';
import { frame } from './openings.js';
import { footAt, planOn } from './stairdraw.js';

export const FILLS = ['soil', 'gravel', 'water'];
const E = 0.01, over = (a, b) => [0, 1, 2].every((k) => a.lo[k] < b.hi[k] - E && b.lo[k] < a.hi[k] - E), cells = (R) => R.map((r) => r.map(([x, y]) => [x / CELL_IN, y / CELL_IN]));
const kept = new Map(), keep = (k, make) => { if (kept.has(k)) { const v = kept.get(k); kept.delete(k); kept.set(k, v); return v; } const v = make(); kept.set(k, v); if (kept.size > 60) kept.delete(kept.keys().next().value); return v; };
const uids = new WeakMap(); let last = 0; const uid = (o) => { if (!uids.has(o)) uids.set(o, ++last); return uids.get(o); };

// ---------- what is asked for, and what it depends on ----------
const fits = (sh) => sh.fit && sh.as === 'floor' && !sh.cut && !sh.hide, few = (...L) => L.map((x) => (x == null ? '' : typeof x === 'number' ? +x.toFixed(4) : typeof x === 'object' ? JSON.stringify(x) : x)).join();
// '' where nothing is asked: then nothing here costs anything, and an older drawing is just as it was
export function askedOf(state) {
  const S = Object.values(state?.shapes || {}); if (!S.some((sh) => fits(sh) || (sh.cut && sh.fill))) return ''; if (!S.some(fits)) return 'fill';
  return ['fit', ...Object.values(state.walls || {}).map((w) => few(w.id, w.x1, w.y1, w.x2, w.y2, w.bulge, w.thick, w.kind, w.hide ? 1 : 0, w.via)), ...[...Object.values(state.doors || {}), ...Object.values(state.wins || {})].map((o) => few(o.id, o.wall, o.s, o.width, o.sill)), ...stairsOn(state).map((q) => `${JSON.stringify(q.st)}${q.rise},${q.foot(1).exact}`)].join('|');
}

// ---------- what stands on a floor, up to z inches: rings in inches ----------
const stairsOn = (state) => Object.values(state.stairs || {}).filter((st) => st.kind !== 'lift' && !st.hide && st.shape).map((st) => { let pl = null; try { pl = planOn(st); } catch { /* it cannot be made: nothing stands there */ } return { st, rise: pl?.rise, foot: (z) => (pl?.steps?.length ? footAt(pl, z) : { rings: [], exact: true }) }; });
function wallsOn(state) {
  const doors = [...Object.values(state.doors || {}), ...Object.values(state.wins || {}).filter((o) => !(o.sill > 0))].filter((o) => state.walls[o.wall] && o.s != null && o.width > 0);
  const way = doors.flatMap((o) => { try { const F = frame(state.walls[o.wall]), t = wallT(state.walls[o.wall]) / 2 + 0.02, n = Math.max(1, Math.ceil(o.width / 2)), S = Array.from({ length: n + 1 }, (_, i) => F.at(o.s - o.width / 2 + (o.width * i) / n)); return [[...S.map((q) => [q.p[0] + q.n[0] * t, q.p[1] + q.n[1] * t]), ...S.map((q) => [q.p[0] - q.n[0] * t, q.p[1] - q.n[1] * t]).reverse()]]; } catch { return []; } });
  const walls = Object.fromEntries(Object.entries(state.walls || {}).filter(([, w]) => !w.hide)); return { rings: union([...solveWalls({ ...state, walls, shell: { ...state.shell, open: true } }).walls.values()].flatMap((g) => g.rings)), way };
}
// pieces of a mesh that do not hang together, the crumbs left out: a hair of stone between two walls is not laid
function lasting(m, least) {
  const up = m.v.map((_, i) => i), top = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }; for (const [a, b, c] of m.t) { up[top(a)] = top(b); up[top(b)] = top(c); }
  const vol = new Map(); for (const [i, j, k] of m.t) { const [a, b, c] = [m.v[i], m.v[j], m.v[k]], r = top(i); vol.set(r, (vol.get(r) || 0) + (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6); }
  const gone = [...vol].filter(([, v]) => Math.abs(v) < least).map(([r]) => r); if (!gone.length || gone.length === vol.size) return m; const t = m.t.filter((T) => !gone.includes(top(T[0]))); return { ...m, t };
}
const boxed = (rings) => { const b = { lo: [Infinity, Infinity], hi: [-Infinity, -Infinity] }; for (const r of rings) for (const p of r) for (const k of [0, 1]) { b.lo[k] = Math.min(b.lo[k], p[k]); b.hi[k] = Math.max(b.hi[k], p[k]); } return b; }, meets = (a, b) => [0, 1].every((k) => a.lo[k] < b.hi[k] && b.lo[k] < a.hi[k]);

// ---------- the two of them, put into the bodies of a level (carve.js) ----------
export function answered(state, r) {
  if (!READY) return r; const S = state.shapes, bodies = [...r.bodies], wrong = [...r.wrong];
  for (const c of r.cuts) {
    const sh = S[c.id]; if (!sh?.fill?.mat || sh.hide || c.mesh.rough) continue; const B = boxOf(c.mesh), on = r.bodies.filter((b) => (!c.only || b.ids.some((id) => c.only.includes(id))) && over(boxOf(b.mesh), B)), rim = Math.min(B.hi[2], on.length ? Math.max(...on.map((b) => boxOf(b.mesh).hi[2])) : B.lo[2] < -E ? 0 : B.hi[2]), low = Math.max(B.lo[2], on.length ? Math.min(...on.map((b) => boxOf(b.mesh).lo[2])) : -Infinity), z = rim - (sh.fill.down ?? 1);
    if (z - low < 0.25) { wrong.push({ id: c.id, say: `it is filled to ${sh.fill.down} in below its rim, and it is not that deep` }); continue; }
    const m = keep(`fill|${uid(c.mesh)}|${z}|${low}`, () => { let q = trimmed(c.mesh, [0, 0, -1], -z); if (!q.say && low > B.lo[2] + E) q = trimmed(q, [0, 0, 1], low); return q.say || !q.t.length ? null : { v: q.v, t: q.t, faces: Object.fromEntries([...new Set(q.t.map((t) => t.s))].map((s) => [s, { id: c.id }])) }; });
    if (m) bodies.push({ id: c.id, ids: [c.id], as: 'fill', mat: sh.fill.mat, mesh: m });
  }
  const F = bodies.filter((b) => S[b.id] && b.as === 'floor' && b.ids.some((id) => fits(S[id])) && !b.mesh.rough); if (!F.length) return { ...r, bodies, wrong };
  const stairs = stairsOn(state); let W = null;
  for (const b of F) {
    const B = boxOf(b.mesh), hi = B.hi[2], flat = { lo: B.lo.slice(0, 2), hi: B.hi.slice(0, 2) }, no = [], sig = [];
    const put = (rings, way = []) => { const L = rings.filter((q) => q.length > 2); if (!L.length || !meets(boxed(L), flat)) return; sig.push(few(L.flat(2).reduce((a, x, i) => a + x * ((i % 97) + 1), 0), L.flat().length)); let M = raised(cells(L), B.lo[2] - 1, hi + 1).filter((q) => !q.say); if (way.length) { const D = raised(cells(way), B.lo[2] - 2, hi + 2).filter((q) => !q.say); M = M.map((q) => minus(q, D)).filter((q) => !q.say && q.t.length); } no.push(...M); };
    if (B.lo[2] < 1 && hi > 0) for (const q of stairs) put(q.foot(hi).rings);
    if (hi > 0) { W ||= wallsOn(state); const inch = (R) => R.map((r_) => r_.map(([x, y]) => [x * CELL_IN, y * CELL_IN])), way = inch(W.way).filter((q) => meets(boxed([q]), flat)); put(inch(W.rings), way); if (way.length) sig.push(few(way.flat(2).reduce((a, x) => a + x, 0))); }
    for (const o of bodies) { if (o === b || o.hide || o.as === 'fill' || (o.as === 'floor' && F.includes(o)) || o.mesh.rough || !over(boxOf(o.mesh), B)) continue; const under = trimmed(o.mesh, [0, 0, -1], -hi), cut = under.say ? under : trimmed(under, [0, 0, 1], B.lo[2]); if (!cut.say && cut.t.length) put(shadow(cut)); }
    if (!no.length) continue;
    const m = keep(`fit|${uid(b.mesh)}|${sig.join('/')}`, () => { const q = minus(b.mesh, no); if (q.say) return { say: q.say }; const T = lasting(q, 4 * (hi - B.lo[2])); return { v: T.v, t: T.t, faces: Object.fromEntries([...new Set(T.t.map((t) => t.s))].map((s) => { const f = q.from?.[s]; return [s, f && f[0] === 0 ? { ...b.mesh.faces?.[f[1]] } : { id: b.id }]; })) }; });
    if (m.say || !m.t.length) wrong.push({ id: b.id, say: m.say ? 'it could not be laid round what stands on it' : 'what stands on it covers all of it' }); else bodies[bodies.indexOf(b)] = { ...b, mesh: m };
  }
  return { ...r, bodies, wrong };
}
