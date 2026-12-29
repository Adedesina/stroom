// sharing.js: solids that take up the same space (28 Dec 2026). A panel laid over a wall, a deck laid into a floor that is there already: each is right by itself, but where they go through one another two faces lie in one
// place and lines cross on the surface. Nothing is moved or trimmed here: it is found, measured and said, and the person decides which of the two ends. Pure.
import { shapesOf, piecesOf, cutLevel, slabParts, slabMesh, boxOf, READY } from './carve.js';
import { common } from './csg.js';
import { volume } from './loft.js';
import { HOUSE } from './shellwalls.js';

const LEAST = 16, THIN = 0.12;      // cubic inches and inches: what is less is two faces that touch. Stroom's own judgement, not a code value
const ON = new Set(['ground', 'fill']), WHAT = { mass: 'A solid', wall: 'A wall shape', column: 'A column', beam: 'A beam', floor: 'A floor shape', roof: 'A roof', rail: 'A rail', trim: 'A trim', planter: 'A planter', bench: 'A bench', panel: 'A panel' };
const pairs = new WeakMap(), boxes = new WeakMap(), ups = new WeakMap(), box = (m) => { let b = boxes.get(m); if (!b) boxes.set(m, (b = boxOf(m))); return b; };
const area = (m) => m.t.reduce((s, [i, j, k]) => { const a = m.v[i], u = m.v[j].map((x, q) => x - a[q]), w = m.v[k].map((x, q) => x - a[q]); return s + Math.hypot(u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]) / 2; }, 0);
// how much two solids share: null, or { vol, deep: how thick what they share is, at }. The same two solids are asked once
function shared(a, b) {
  const A = box(a), B = box(b); if ([0, 1, 2].some((k) => A.hi[k] <= B.lo[k] + THIN || B.hi[k] <= A.lo[k] + THIN)) return null; let m = pairs.get(a); if (!m) pairs.set(a, (m = new WeakMap())); if (m.has(b)) return m.get(b);
  const c = common(a, b); let r = null; if (!c.say && c.t.length) { const vol = volume(c), deep = (2 * vol) / area(c), q = box(c); if (vol > LEAST && deep > THIN) r = { vol, deep, at: [0, 1, 2].map((k) => (q.lo[k] + q.hi[k]) / 2) }; } m.set(b, r); return r;
}
const lift = (m, dz) => { if (!dz) return m; let r = ups.get(m); if (!r || r.dz !== dz) ups.set(m, (r = { dz, m: { v: m.v.map((p) => [p[0], p[1], p[2] + dz]), t: m.t } })); return r.m; };
// All of them on a level, the biggest first: [{ a, b: { id, what, kind }, vol, deep, at }]. foot: the outline of its floor, slab: how thick that is (0: it lies on the ground)
export function sharing(s, geo, { foot = null, slab = 0 } = {}) {
  if (!READY) return []; const sh = (st, id) => st.shapes[id], of = (st, dz) => shapesOf(st).bodies.filter((b) => !b.ground && !b.hide && !b.mesh.rough && !ON.has(b.as) && b.mesh.t.length && !sh(st, b.id)?.chimney).map((b) => ({ id: b.id, kind: 'shape', as: b.as, shell: !!sh(st, b.id)?.hollow, what: sh(st, b.id)?.name || WHAT[b.as] || 'A solid', meshes: [lift(b.mesh, dz)], here: !dz }));
  const own = of(s, 0), up = slab > 0, far = up ? (s[HOUSE]?.levels || []).filter((l) => l.dz < 0).flatMap((l) => of(l.st, l.dz)).filter((q) => box(q.meshes[0]).hi[2] > -slab + THIN) : []; if (!own.length && !far.length) return [];
  const out = [], test = (a, b) => { let vol = 0, deep = 0, at = null; for (const x of a.meshes) for (const y of b.meshes) { const r = shared(x, y); if (r) { vol += r.vol; if (r.deep > deep) { deep = r.deep; at = r.at; } } } if (at) out.push({ a, b, vol, deep, at }); };
  own.forEach((a, i) => own.slice(i + 1).forEach((b) => test(a, b)));
  // a shell and a roof take away what goes through them by themselves (carve.js, roof.js): what is asked is only what a person laid over a wall or a floor
  const loose = own.filter((q) => !q.shell && q.as !== 'roof');
  if (loose.length) { let K = null, asked = false; for (const [id, g] of geo.walls) { if (g.w.kind === 'guard') continue; const P = g.P, m = g.t * 3 + 6, lo = [0, 1].map((k) => (Math.min(...P.map((p) => p[k])) - m) * 6), hi = [0, 1].map((k) => (Math.max(...P.map((p) => p[k])) + m) * 6), near = loose.filter((q) => { const b = box(q.meshes[0]); return b.lo[0] < hi[0] && b.hi[0] > lo[0] && b.lo[1] < hi[1] && b.hi[1] > lo[1]; }); if (!near.length) continue; if (!asked) { K = cutLevel(s, geo, s.clearH ?? null); asked = true; } const w = { id, kind: 'wall', what: 'a wall', meshes: piecesOf(geo, id, s.clearH ?? null, K?.fit).map((q) => (K ? K.piece(q, id) : q)).filter((q) => q.t?.length) }; for (const q of near) test(q, w); } }
  const floor = [...loose, ...far.filter((q) => !q.shell && q.as !== 'roof')].filter((q) => { const b = box(q.meshes[0]); return b.lo[2] < -THIN && b.hi[2] > -slab + THIN; });
  if (up && foot?.length && floor.length) { const f = { id: 'floor', kind: 'floor', what: 'the floor', meshes: slabParts(s, foot, -slab, 0, 'slab') || slabMesh(foot, -slab, 0) }; for (const q of floor) test(q, f); }
  return out.sort((a, b) => b.vol - a.vol);
}
export const shareSay = (L) => { const { a, b, deep } = L[0], n = L.length - 1, d = deep >= 0.95 ? `about ${Math.round(deep)} in` : 'less than an inch'; const low = (x) => (/^A /.test(x) ? x[0].toLowerCase() + x.slice(1) : x); return `${a.what} and ${low(b.what)} take up the same space, ${d} deep: lines cross where they meet. End one where the other begins${n ? `. The same in ${n} more place${n > 1 ? 's' : ''}` : ''}`; };
// those where a floor that was drawn goes through a wall, and the rest
export const goesThrough = (L) => { const on = (q) => q.a.as === 'floor' && q.b.kind === 'wall'; return [L.filter(on), L.filter((q) => !on(q))]; };
