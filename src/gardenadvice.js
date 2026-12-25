// gardenadvice.js: advice on what is planted (2026-12-24). Off until asked for (the Garden switch among the checks), never red, never a refusal. Every number stands in rules.js with where it was
// read. A note may carry a fix: an op that is made only when somebody taps it.
import { RULES } from './rules.js';
import { landOf, houseOf, within, levelOfGround } from './ground.js';
import { plantingOf, isTree, saidOfKind } from './planting.js';
import { pieceOfGround } from './groundtool.js';
import { midOf, rulerOf } from './groundfollow.js';
import { ringArea, CELL_IN } from './walls.js';

const FT = CELL_IN / 12, cap = (t) => t.charAt(0).toUpperCase() + t.slice(1), ft = (v) => `${Math.round(v * 10) / 10} ft`.replace('.0 ', ' '), many = (n, one, more) => (n === 1 ? one : more);
const feetIn = (inches) => { const f = Math.floor(inches / 12 + 1e-6), i = Math.round(inches - f * 12); return f ? `${f} ft${i ? ` ${i} in` : ''}` : `${i} in`; };
const callOf = (f) => (f.name && f.name.toLowerCase() !== 'tree' ? f.name : 'This tree');
// the straight way from the nearest point of the house to a trunk, and how long it is, in cells
const nearest = (R, [x, y]) => { let b = null, d = Infinity; for (const P of R) for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [a, c] = P[j], [e, g] = P[i], l = (e - a) ** 2 + (g - c) ** 2 || 1, t = Math.max(0, Math.min(1, ((x - a) * (e - a) + (y - c) * (g - c)) / l)), q = [a + t * (e - a), c + t * (g - c)], D = Math.hypot(q[0] - x, q[1] - y); if (D < d) { d = D; b = q; } } return { at: b, d }; };
const roundAbout = (at, wide, n = 24) => Array.from({ length: n }, (_, i) => [at[0] + (Math.cos((i / n) * 2 * Math.PI) * wide) / 2 / FT, at[1] + (Math.sin((i / n) * 2 * Math.PI) * wide) / 2 / FT]);
const square = (at, wide) => { const h = wide / 2 / FT; return [[-h, -h], [h, -h], [h, h], [-h, h]].map(([a, b]) => [at[0] + a, at[1] + b]); };

// house: how far a tree of this height wants to stand from a house, in feet, or half its grown width if that is more
export const roomFor = (tall, wide) => { const T = RULES.treeHouse.table, v = T.find(([h]) => tall < h)?.[1] ?? T[T.length - 1][1]; return Math.max(v, wide / 2); };

export function gardenNotes(state) {
  const out = [], add = (rule, key, msg, at, o = {}) => out.push({ kind: 'garden', level: 'code', rule, key: `garden:${key}`, msg, at: at ? { x: at[0], y: at[1] } : null, ...o }), land = landOf(state), house = houseOf(state).rings, id = (k) => `${k}-${Object.keys(state.shapes || {}).length + 1}`;
  const trees = Object.values(state.furn || {}).filter((f) => f.grown && f.plant && isTree(f)).map((f) => ({ f, at: [f.x + f.w / CELL_IN / 2, f.y + f.d / CELL_IN / 2], wide: f.w / 12, tall: (f.tall || f.h || 0) / 12 })), z = 1 + Object.values(state.shapes || {}).reduce((m, sh) => Math.max(m, sh.ground?.z ?? 0), 0);
  const lawnless = [];
  for (const t of trees) {
    const { f, at } = t, who = callOf(f), q = land?.pieces.find((p) => within(p.rings, at));
    if (house.length && !within(house, at)) { const n = nearest(house, at), has = n.d * FT, want = roomFor(t.tall, t.wide); if (n.at && has < want - 0.05) { const u = n.d > 0.01 ? [(at[0] - n.at[0]) / n.d, (at[1] - n.at[1]) / n.d] : [0, 1], to = [n.at[0] + (u[0] * want) / FT, n.at[1] + (u[1] * want) / FT], free = !within(house, to) && nearest(house, to).d * FT > want - 0.1 && (!land?.lot || within(land.lot.rings, to)) && !trees.some((o) => o !== t && Math.hypot(o.at[0] - to[0], o.at[1] - to[1]) * FT < 3);
      add('treeHouse', `near:${f.id}`, `${who} stands ${ft(has)} from the house. It grows ${ft(t.tall)} high and ${ft(t.wide)} wide: give it ${ft(want)}`, at, { furn: f.id, ...(free ? { fix: { say: `Move it ${ft(want - has)} out`, op: { t: 'moveFurn', id: f.id, x: f.x + to[0] - at[0], y: f.y + to[1] - at[1], type: f.type } } } : {}) }); } }
    if (q?.is === 'paving') add('treePit', `pit:${f.id}`, `${who} stands in the paving: leave it an opening of ${RULES.treePit.value} by ${RULES.treePit.value} ft`, at, { furn: f.id, fix: { say: 'Open the paving round it', op: pieceOfGround(id('pit'), 'bed', square(at, RULES.treePit.value), { z: z + 1e4 }) } });
    if (q?.is === 'lawn') lawnless.push(t);
    if (q?.is === 'bed') { const e = q.edges.filter((x) => x.what !== 'house' && x.what !== 'wall' && !(x.what === 'ground' && land.by.get(x.id)?.is === 'paving')), open = e.reduce((s, x) => s + x.ft, 0); if (open < 0.5) { const has = (q.sf * RULES.treeSoil.deep) / 12, crown = Math.PI * (t.wide / 2) ** 2, least = crown * RULES.treeSoil.value; if (has < least * 0.98) add('treeSoil', `soil:${f.id}`, `${who} is closed in by paving. Its bed holds about ${Math.round(has)} cu ft of soil; grown, it wants ${Math.round(least)} at the least`, at, { furn: f.id }); } }
  }
  if (lawnless.length) { const w = RULES.mulchRing.value, one = lawnless[0]; add('mulchRing', `ring:${lawnless.map((t) => t.f.id).join()}`, lawnless.length === 1 ? `${callOf(one.f)} stands in the lawn: a ring of mulch ${w} ft across keeps grass and mower off its trunk` : `${lawnless.length} trees stand in the lawn: rings of mulch ${w} ft across keep grass and mower off their trunks`, one.at, { ...(lawnless.length === 1 ? { furn: one.f.id } : {}), n: lawnless.length, fix: { say: lawnless.length === 1 ? 'Lay the ring' : 'Lay the rings', op: { t: 'batch', label: `Laid ${many(lawnless.length, 'a ring', `${lawnless.length} rings`)} of mulch`, ops: lawnless.map((t, i) => pieceOfGround(`${id('ring')}-${i}`, 'bed', roundAbout(t.at, w), { z: z + i })) } } }); }
  // what grows over the sill of a window it stands before. Each kind once for each window
  const beds = plantingOf(state).beds, before = []; for (const o of Object.values(state.wins || {})) { const w = state.walls[o.wall]; if (!w || o.kind || o.s == null) continue; for (const side of [1, -1]) { const R = rulerOf(w, side); if (!R || within(house, R.to(midOf(o), 0.6)) || !within(house, R.to(midOf(o), -((w.thick ?? 4.5) / CELL_IN) - 0.6))) continue; before.push({ o, R, half: (o.width || 6) / 2, sill: (o.sill ?? RULES.windowSill.value) }); } }
  const ground = levelOfGround(state); for (const b of before) {
    const S = new Map(), see = (key, say, at, r, tall, x) => { const [a, off] = b.R.of(at); if (off < 0 || off - r > 1.5 / FT || Math.abs(a - midOf(b.o)) > b.half + r * 0.5 || tall * 12 + ground <= b.sill + 1) return; if (!S.has(key)) S.set(key, { say, tall, x }); };
    for (const [bid, B] of beds) for (const p of B.L) { const k = B.mix.find((m) => m.id === p.k); if (k) see(`${bid}:${p.k}`, k.plant, p.at, p.r, k.h || 0, { shape: bid }); }
    for (const f of Object.values(state.furn || {})) if (f.grown && f.plant && !isTree(f)) see(f.id, f.plant, [f.x + f.w / CELL_IN / 2, f.y + f.d / CELL_IN / 2], f.w / CELL_IN / 2, (f.tall || f.h || 0) / 12, { furn: f.id });
    for (const [key, s] of S) add('overSill', `sill:${b.o.id}:${key}`, `${cap(saidOfKind({ plant: s.say }))} grows ${ft(s.tall)} high, before a window with its sill at ${feetIn(b.sill - ground)}`, b.R.to(midOf(b.o), 0.2), s.x);
  }
  // the ground and the siding: silent until somebody has said how high the ground lies
  if (state.site?.ground != null && land) { const min = RULES.siding.value, q = land.pieces.find((p) => (p.is === 'lawn' || p.is === 'bed') && p.edges.some((e) => e.what === 'house')); if (q && ground > -min) add('siding', 'siding', `The ground lies ${ground < 0 ? `${feetIn(-ground)} below` : ground > 0 ? `${feetIn(ground)} above` : 'as high as'} the floor. ${min} in below keeps wet soil off the siding`, q.rings.length ? centreOf(q.rings) : null, { shape: q.id, fix: { say: `Ground ${min} in below the floor`, op: { t: 'setSite', set: { ground: -min }, label: 'Lowered the ground' } } }); }
  return out;
}
const centreOf = (R) => { const r = R.reduce((a, b) => (Math.abs(ringArea(b)) > Math.abs(ringArea(a)) ? b : a)); return [r.reduce((s, p) => s + p[0], 0) / r.length, r.reduce((s, p) => s + p[1], 0) / r.length]; };
