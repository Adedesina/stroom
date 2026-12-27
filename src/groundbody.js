// groundbody.js: the ground as solids (2026-12-24): each piece in its layers, exactly where ground.js says it lies, so that a cut through the yard shows mulch, soil and stone at their heights.
// carve.js puts these in place of the plain slabs the pieces were drawn as.
import { raised } from './built.js';
import { landOf, levelOfGround, layersOf } from './ground.js';
import { surfaceOf } from './terrain.js';
import { stepsSolids } from './steps.js';
import { fenceMesh } from './fence.js';
import { intersect, ringArea, boxOf, CELL_IN } from './walls.js';
import { within } from './rings.js';

const RISE = { bed: 1.5 }, made = new WeakMap();      // mulch lies a little proud of the lawn
const solid = (q, ground) => {
  const L = layersOf(q.sh), key = `${ground}|${L.map((l) => l[2]).join()}`; let had = made.get(q.rings); if (!had) made.set(q.rings, (had = new Map())); if (had.has(key)) return had.get(key); let z = ground + (RISE[q.is] || 0); const out = [];
  for (const [mat, , inches] of L) { const z0 = z - inches; for (const m of raised(q.rings, z0, z)) if (m.say) out.say = m.say; else if (m.t.length) out.push({ mat, mesh: { v: m.v, t: m.t, faces: Object.fromEntries([...new Set(m.t.map((t) => t.s))].map((s) => [s, { id: q.id }])) } }); z = z0; } had.set(key, out); return out;
};
// a street: the road lies a curb's height below its sidewalks, the lines on it a hair over the asphalt
const street = (q, ground) => {
  let had = made.get(q.rings); if (had?.has(ground)) return had.get(ground); if (!had) made.set(q.rings, (had = new Map())); const out = [], put = (mat, say, R, z0, z1) => { for (const m of raised(R, z0, z1)) if (m.say) out.say = m.say; else if (m.t.length) out.push({ mat, say, in: z1 - z0, mesh: { v: m.v, t: m.t, faces: Object.fromEntries([...new Set(m.t.map((t) => t.s))].map((s) => [s, { id: q.id }])) } }); };
  for (const p of q.parts) { let z = ground + p.top; for (const [mat, say, inches] of p.layers) { put(mat, say, p.rings, z - inches, z); z -= inches; } } const top = ground + (q.parts.find((p) => p.k === 'road')?.top || 0); for (const m of q.marks) put(m.mat, m.say, m.rings, top, top + 0.12); had.set(ground, out); return out;
};
// ---------- on land that is not flat ----------
// A layer that lies on the land: its upper face as high as top([x, y]) says, its lower one as bot does (inches), over these rings (cells). Triangles about a foot and a half wide, closed all round
export function drape(rings, top, bot, step, id) {
  const R = rings.filter((r) => Math.abs(ringArea(r)) > 1e-4), v = [], t = [], at = new Map(), B = boxOf(R.flat()), n = (x) => Math.floor(x / step + 1e-9), i0 = n(B[0]), i1 = n(B[2]), j0 = n(B[1]), j1 = n(B[3]), on = new Set(), W = i1 - i0 + 3, k_ = (i, j) => (j - j0 + 1) * W + (i - i0 + 1); if (!R.length) return null;
  // one point for one place, also where two ways to it round to different numbers: two would leave a slit in the land
  const P = (x, y) => { const X = Math.round(x * 500), Y = Math.round(y * 500), had = at.get(`${X},${Y}`); if (had != null) return had; for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) { const n = at.get(`${X + a},${Y + b}`); if (n != null && Math.abs(v[n][0] - x) < 1e-3 && Math.abs(v[n][1] - y) < 1e-3) return n; } at.set(`${X},${Y}`, v.length); v.push([x, y]); return v.length - 1; };
  const tri = (a, b, c) => { if (a === b || b === c || a === c) return; const [p, q, r] = [v[a], v[b], v[c]], s = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); if (Math.abs(s) < 1e-7) return; t.push(s > 0 ? [a, b, c] : [a, c, b]); };
  // the squares its edge runs through: there it is cut to the outline
  for (const r of R) for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length], m = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / (step / 6))); for (let k = 0; k <= m; k++) { const x = a[0] + ((b[0] - a[0]) * k) / m, y = a[1] + ((b[1] - a[1]) * k) / m; for (const e of [-1e-3, 1e-3]) for (const f of [-1e-3, 1e-3]) on.add(k_(n(x + e), n(y + f))); } }
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    const q = [[i * step, j * step], [(i + 1) * step, j * step], [(i + 1) * step, (j + 1) * step], [i * step, (j + 1) * step]];
    if (!on.has(k_(i, j))) { if (within(R, [(i + 0.5) * step, (j + 0.5) * step])) { const [a, b, c, d] = q.map((p) => P(...p)); if ((i + j) % 2) { tri(a, b, c); tri(a, c, d); } else { tri(a, b, d); tri(b, c, d); } } continue; }
    const cut = intersect(R, [q]).filter((r) => Math.abs(ringArea(r)) > 1e-5); if (!cut.length) continue; for (const m of raised(cut, 0, 1)) if (!m.say) for (const T of m.t) if (T.s === 1) tri(...T.map((x) => P(m.v[x][0] / CELL_IN, m.v[x][1] / CELL_IN)));
  }
  if (!t.length) return null; const N = v.length, V = [...v.map((p) => [p[0] * CELL_IN, p[1] * CELL_IN, top(p)]), ...v.map((p) => [p[0] * CELL_IN, p[1] * CELL_IN, bot(p)])], out = [], put = (s, a, b, c) => { const T = [a, b, c]; T.s = s; out.push(T); }, edge = new Set(t.flatMap(([a, b, c]) => [a * N + b, b * N + c, c * N + a])), flat = [];      // flat: the faces its edge has. A short piece of one may be a hair off, and is of the same face all the same
  for (const [a, b, c] of t) { put(1, a, b, c); put(0, a + N, c + N, b + N); }
  for (const [a, b, c] of t) for (const [p, q] of [[a, b], [b, c], [c, a]]) if (!edge.has(q * N + p)) { const d = [v[q][0] - v[p][0], v[q][1] - v[p][1]], l = Math.hypot(...d) || 1, nx = d[1] / l, ny = -d[0] / l, o = nx * v[p][0] + ny * v[p][1]; let s = flat.find((f) => Math.abs(f.nx - nx) < 0.02 && Math.abs(f.ny - ny) < 0.02 && Math.abs(f.o - o) < 0.1)?.s; if (!s) flat.push({ nx, ny, o, s: (s = flat.length + 2) }); put(s, p, p + N, q); put(s, q, p + N, q + N); }
  return { v: V, t: out, faces: Object.fromEntries([0, 1, ...flat.map((f) => f.s)].map((s) => [s, { id }])) };
}
const laid = new WeakMap(), stepOf = (rings) => { const B = boxOf(rings.flat()); return Math.max(3, Math.min(10, Math.sqrt((B[2] - B[0]) * (B[3] - B[1])) / 48)); };
// the layers of a piece, or the bare earth, down to the foot of the block they are cut from: [{ mat, say, in, mesh }]
function onLand(form, id, rings, layers, up, low, step) {
  let by = laid.get(form); if (!by) laid.set(form, (by = new Map())); let m = by.get(rings); if (!m) by.set(rings, (m = new Map())); const k = `${layers.map((l) => l.join()).join('|')}|${up}|${low}`; if (m.has(k)) return m.get(k); const out = []; let z = up;
  for (const [mat, say, inches] of layers) { const a = z, b = inches == null ? null : z - inches, mesh = drape(rings, (p) => form.at(p) + a, b == null ? () => low : (p) => form.at(p) + b, step, id); if (mesh) out.push({ mat, say, in: inches ?? 0, mesh }); if (b != null) z = b; } m.set(k, out); return out;
}
const EARTH = ['earth', 'Earth', null];
function overLand(land) {
  const { form, earth } = land, step = stepOf(earth.rim), out = []; for (const q of land.pieces) {
    if (q.steps) continue; if (!q.parts) { onLand(form, q.id, q.rings, [...layersOf(q.sh), EARTH], RISE[q.is] || 0, earth.low, step).forEach((l, i) => out.push({ q, l, top: i === 0 })); continue; }
    for (const p of q.parts) onLand(form, q.id, p.rings, [...p.layers, EARTH], p.top, Math.min(earth.low, -60), step).forEach((l, i) => out.push({ q, l, top: i === 0 })); const up = (q.parts.find((p) => p.k === 'road')?.top || 0) + 0.12; for (const m of q.marks) onLand(form, q.id, m.rings, [[m.mat, m.say, 0.12]], up, earth.low, step).forEach((l) => out.push({ q, l, top: false }));
  }
  if (earth.bare.length) onLand(form, 'land', earth.bare, [EARTH], 0, earth.low, step).forEach((l) => out.push({ q: null, l, top: true })); return out;
}
const fenced = new WeakMap(), fenceBody = (q, form, z) => { const had = fenced.get(q.sh); if (had && had.form === form && had.z === z) return had.L; const at = form ? form.at : () => z, m = (o) => fenceMesh(q.fence, at, q.id, o), wire = m({ part: 'wire' }), L = [{ mesh: m({ part: 'frame' }) }, ...(wire.t.length ? [{ mesh: wire, fine: true, get drawn() { return (this.few ||= m({ part: 'wire', every: 2 })); } }] : [])]; fenced.set(q.sh, { form, z, L }); return L; };
export function grounded(state, r) {
  const G = Object.values(state.shapes).filter((sh) => sh.ground); if (!G.length) return r; const ids = new Set(G.map((sh) => sh.id)), land = landOf(state), z = levelOfGround(state), bodies = r.bodies.filter((b) => !ids.has(b.id));
  const wrong = [...r.wrong];      // a piece that cannot be drawn says so: it is never just missing
  for (const q of land?.pieces || []) if (q.steps) stepsSolids(q.steps, q.sh.ground, q.id).forEach((l, i) => bodies.push({ id: q.id, ids: [q.id], as: 'ground', mat: l.mat, mesh: l.mesh, ground: 'steps', top: i === 0, say: l.say, in: l.in }));
  for (const q of land?.fences || []) for (const [i, o] of fenceBody(q, surfaceOf(state), z).entries()) bodies.push({ id: q.id, ids: [q.id], as: 'ground', mat: q.fence.mat, mesh: o.mesh, ...(o.fine ? { fine: o } : {}), ground: 'fence', top: !i, say: 'Fence', in: q.fence.tall });
  if (land?.form) { for (const { q, l, top } of overLand(land)) bodies.push({ id: q?.id || 'land', ids: [q?.id || 'land'], as: 'ground', mat: l.mat, mesh: l.mesh, ground: q?.is || 'earth', draped: true, top, say: l.say, in: l.in }); return { ...r, bodies, wrong, land }; }
  for (const q of land?.pieces || []) if (!q.steps) { const L = (q.parts ? street : solid)(q, z); if (L.say) wrong.push({ id: q.id, say: L.say }); L.forEach(({ mat, mesh, say, in: inches }, i) => bodies.push({ id: q.id, ids: [q.id], as: 'ground', mat, mesh, ground: q.is, top: i === 0, ...(say ? { say, in: inches } : {}) })); }
  return { ...r, bodies, wrong, land };
}
