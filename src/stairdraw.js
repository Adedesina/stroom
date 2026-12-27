// stairdraw.js: a stair that is made of real parts (stairparts.js), as the drawings show it (2026-12-23). docs/geometry/STAIRS.md, section 3: everything reads the same solids.
//
//   planned(st, rise, slab, up)   its plan, kept while nothing about it changes (up: the state of the level above, for the guard its side walls meet)
//   partsFor(pl)                  its parts, the same ones for plan, section, 3D and IFC
//   solidsFor(pl)                 those parts in inches with numbered surfaces, for project() (built.js)
//   planOf(pl), drawPlan(...)     the plan: cut 4 ft up, what is below the cut, what is above it, and what the level above sees through its opening
//   bodiesFor(pl)                 one mesh a material, for 3D
//
// A stair that is only moved or turned keeps all that was worked out for it: that is kept where it first stood, and carried over.
import { stairPlan, made } from './stairs.js';
import { partsOfStair } from './stairparts.js';
import { layoutOf, plan as wallPlan } from './stairline.js';
import { project } from './built.js';
import { frame } from './openings.js';
import { wallHs, union } from './walls.js';
import { PLAN_CUT } from './carve.js';
import { planKept } from './stairwalls.js';
import { bodies } from './staircheck.js';
import { RULES } from './rules.js';
import { READY, trimmed, shadow } from './csg.js';

const CELL = 6, HARD = Math.cos(32 * Math.PI / 180);
// what each material is in a drawing. cut: how its cut face is filled ('ink', 'hatch' or 'paper'); the colours and finish are those of 3D
export const LOOKS = {
  plaster: { cut: 'ink', color: 0xdddcd9, rough: 0.92 }, concrete: { cut: 'hatch', color: 0xc3bfb6, rough: 0.9 }, marble: { cut: 'paper', color: 0xe6e4e1, rough: 0.34, vein: 0.5 }, stone: { cut: 'paper', color: 0x4d4b49, rough: 0.55, vein: 0.16 },
  wood: { cut: 'paper', color: 0xb09372, rough: 0.6, grain: 0.5 }, paint: { cut: 'paper', color: 0xefede8, rough: 0.55 }, steel: { cut: 'ink', color: 0xc6cacc, rough: 0.36, metal: 0.55 }, brass: { cut: 'ink', color: 0xb9985a, rough: 0.34, metal: 0.55 }, black: { cut: 'ink', color: 0x2a2b2c, rough: 0.5 }, glass: { cut: 'paper', color: 0xcfe3e6, rough: 0.1 }, joint: { cut: 'ink', color: 0x3a3835, rough: 1 }, light: { cut: 'paper', color: 0xffe2b8, glow: true },
  // what a hollow can be filled with
  soil: { cut: 'hatch', color: 0x4a4038, rough: 1, grit: 0.75, fine: 5 }, gravel: { cut: 'hatch', color: 0xa39d92, rough: 1, grit: 0.6, fine: 9 }, water: { cut: 'paper', color: 0x7f9aa0, rough: 0.12 },
  // what the ground is laid of (ground.js)
  grass: { cut: 'hatch', color: 0x66824a, rough: 1, turf: 0.8 }, mulch: { cut: 'hatch', color: 0x5d4334, rough: 1, grit: 0.95, fine: 7 }, paver: { cut: 'paper', color: 0xb9b4a9, rough: 0.9, slabs: 1 }, sand: { cut: 'hatch', color: 0xc9b78f, rough: 1, grit: 0.3, fine: 14 }, base: { cut: 'hatch', color: 0x8f8b84, rough: 1, grit: 0.6, fine: 7 },
  earth: { cut: 'hatch', color: 0xdcd8cd, rough: 1, grit: 0.12, fine: 8 }, asphalt: { cut: 'hatch', color: 0x55565a, rough: 1, grit: 0.28, fine: 16 }, curb: { cut: 'hatch', color: 0xb4b1a9, rough: 0.95, grit: 0.08, fine: 9 }, walk: { cut: 'hatch', color: 0xc6c3bb, rough: 0.95, scored: 0.5 }, linewhite: { cut: 'paper', color: 0xeeeeea, rough: 0.8 }, lineyellow: { cut: 'paper', color: 0xd9a520, rough: 0.8 },
};
const ALIAS = { oak: 'wood', walnut: 'wood', metal: 'steel', satin: 'steel', darkstone: 'stone', white: 'plaster', bronze: 'brass' };
export const lookOf = (mat) => LOOKS[mat] || LOOKS[ALIAS[mat]] || LOOKS.concrete;

// ---------- its plan, kept ----------
const plans = new Map(), keep = (map, k, make, most) => { if (map.has(k)) { const v = map.get(k); map.delete(k); map.set(k, v); return v; } const v = make(); map.set(k, v); if (map.size > most) map.delete(map.keys().next().value); return v; };
// the plan of a stair for whoever does not know its level (fitted.js): the last one made of it, if it is still that stair
const latest = new Map(), lookNow = ({ id, lock, hide, ...st }) => JSON.stringify(st);
export function planOn(st) { const L = latest.get(st.id); return L && L.look === lookNow(st) ? L.pl : planned(st, L?.rise ?? 120, L?.slab ?? 12); }
export function planned(st, rise, slab, up = null) { const pl = planKept(st, plannedNow(st, rise, slab, up)); latest.set(st.id, { look: lookNow(st), rise, slab, pl }); if (latest.size > 300) latest.delete(latest.keys().next().value); return pl; }      // (planKept: stairwalls.js, the walls that end under it)
function plannedNow(st, rise, slab, up) {
  if (st.shape !== 'runs' || !made(st)) return stairPlan(st, rise, slab); const { x, y, a, id, lock, hide, ...rest } = st, guards = st.build ? guardsOf(up, rise) : [], own = JSON.stringify([rest, rise, slab]), at = JSON.stringify([x, y, a, guards]);
  return keep(plans, `${id}|${own}|${at}`, () => { const pl = stairPlan(st, rise, slab); if (st.build) { pl.same = guards.length ? `${own}|${at}` : own; pl.guards = guards; } return pl; }, 80);
}
// the guards that stand on the floor above, as points along their tops, in the stair's own heights
const railed = new WeakMap();
function guardsOf(up, rise) {
  if (!up?.walls) return []; let L = railed.get(up); if (!L) railed.set(up, L = Object.values(up.walls).filter((w) => w.kind === 'guard' && !w.hide).map((w) => { const F = frame(w), n = Math.max(1, Math.ceil(F.L)); return { id: w.id, h: wallHs(up, w), P: Array.from({ length: n + 1 }, (_, i) => F.at(F.L * i / n).p) }; }));
  return L.map((g) => ({ id: g.id, v: g.P.map((p) => [p[0], p[1], rise + g.h]) }));
}
const ctxOf = (pl) => (pl.guards?.length ? { guards: pl.guards } : {});

// ---------- kept where it first stood ----------
const first = new Map(), own = new WeakMap();
function home(pl) { if (!pl.same) { let h = own.get(pl); if (!h) own.set(pl, h = { pl, by: new Map() }); return h; } return keep(first, pl.same, () => ({ pl, by: new Map() }), 40); }
const worked = (pl, k, make) => { const h = home(pl); if (!h.by.has(k)) h.by.set(k, make(h.pl)); return h.by.get(k); };
const has = (pl, k) => home(pl).by.has(k);
// how a point of where it first stood comes to where it stands now, in cells; null: it has not moved
export function moveOf(pl) {
  const A = home(pl).pl.at0, B = pl.at0; if (!A || !B || (A.x === B.x && A.y === B.y && A.u[0] === B.u[0] && A.u[1] === B.u[1])) return null;
  const c = A.u[0] * B.u[0] + A.u[1] * B.u[1], s = A.u[0] * B.u[1] - A.u[1] * B.u[0]; return { c, s, x: B.x - (A.x * c - A.y * s), y: B.y - (A.x * s + A.y * c) };
}
const mover = (pl) => { const M = moveOf(pl); return M ? (p) => { const q = [p[0] * M.c - p[1] * M.s + M.x, p[0] * M.s + p[1] * M.c + M.y]; if (p.length > 2) q.push(p[2]); return q; } : null; };

// the parts of it as they are made; the risers may be of another material than the treads (finish.front: painted boards under oak)
const partsOf = (pl) => { const r = partsOfStair(pl, ctxOf(pl)), m = pl.build?.finish?.front; return m ? { ...r, parts: r.parts.map((p) => (p.part === 'riser' ? { ...p, mat: m } : p)) } : r; };
const placed = new WeakMap();
export function partsFor(pl) {
  if (!pl?.build) return { parts: [], notes: [] }; let r = placed.get(pl); if (r) return r;
  r = worked(pl, 'parts', partsOf); const f = mover(pl); if (f) r = { ...r, parts: r.parts.map((p) => ({ ...p, v: p.v.map(f) })) }; placed.set(pl, r); return r;
}
// the ground it covers, for what steps aside for it
export const groundsOf = (list) => (list || []).flatMap((pl) => (pl.build && !pl.draft ? planOf(pl, { exact: false }).ground.map((outline) => ({ outline })) : [pl]));
export const isMade = (pl) => !!pl?.build && !pl.draft && partsFor(pl).parts.length > 0;

// ---------- numbered surfaces ----------
// a part in inches; its triangles that run on into each other without an edge are one surface (s), so that only true edges are drawn and only those stay hard in 3D
function surfaced(p) {
  const v = p.v.map(([x, y, z]) => [x * CELL, y * CELL, z]), N = p.t.map(([a, b, c]) => { const A = v[a], u = [v[b][0] - A[0], v[b][1] - A[1], v[b][2] - A[2]], w = [v[c][0] - A[0], v[c][1] - A[1], v[c][2] - A[2]], n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...n); return l > 1e-9 ? [n[0] / l, n[1] / l, n[2] / l] : null; });
  const up = p.t.map((_, i) => i), top = (i) => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, at = new Map(), n = v.length;
  p.t.forEach((T, f) => { for (let i = 0; i < 3; i++) { const a = T[i], b = T[(i + 1) % 3], k = a < b ? a * n + b : b * n + a, g = at.get(k); if (g === undefined) { at.set(k, f); continue; } if (!N[f] || !N[g] || N[f][0] * N[g][0] + N[f][1] * N[g][1] + N[f][2] * N[g][2] > HARD) up[top(f)] = top(g); } });
  const no = new Map(); return { v, t: p.t.map((T, f) => { const r = top(f), q = [T[0], T[1], T[2]]; if (!no.has(r)) no.set(r, no.size); q.s = no.get(r); return q; }) };
}
const code = (p) => ({ ink: 'stair', hatch: 'stair-hatch', paper: 'stair-paper' })[p.part === 'lightstrip' ? 'paper' : lookOf(p.mat).cut];
// for project(): [{ mesh, mat, id, part, group, look }]. mat says how a section fills it (render.js)
export function solidsFor(pl) {
  const L = worked(pl, 'solids', (p) => worked(p, 'parts', partsOf).parts.map((q) => ({ mesh: surfaced(q), mat: code(q), id: q.id, part: q.part, group: q.group, look: q.mat }))), M = moveOf(pl); if (!M) return L;
  return L.map((q) => ({ ...q, mesh: { v: q.mesh.v.map(([x, y, z]) => [x * M.c - y * M.s + M.x * CELL, x * M.s + y * M.c + M.y * CELL, z]), t: q.mesh.t } }));
}
export const cutFill = (mat) => ({ 'stair-hatch': 'hatch', 'stair-paper': 'paper' })[mat] || null;

// ---------- the plan ----------
const inside = ([x, y], r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [a, b] = r[i], [d, e] = r[j]; if ((b > y) !== (e > y) && x < (d - a) * (y - b) / (e - b) + a) c = !c; } return c; };
const DOWN = (z) => ({ o: [0, 0, z], r: [1, 0, 0], u: [0, 1, 0], d: [0, 0, -1] }), mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
const HEAVY = { outline: true, silhouette: true };
// the ground it covers: the stair, and each side wall by itself, which may run on past the foot
const wallsOf = (pl) => { const lay = layoutOf(pl); return ['l', 'r'].map((x) => lay.side[x]).filter((w) => w?.spec).map((w) => { const N = wallPlan(w); return [...N.map((q) => q.a), ...N.map((q) => q.b).reverse()]; }); };
const groundOf = (pl) => [...pl.wells, ...wallsOf(pl)];
const stepsOf = (pl) => [...pl.steps, ...pl.landings.map((l) => ({ ...l, land: true }))].sort((a, b) => a.top - b.top);
// what a plan needs that is quick to say: ground, walking line, step numbers, the place of the break line
function frameOf(pl) {
  const S = stepsOf(pl), i = S.findIndex((s) => s.top > PLAN_CUT + 1e-6), low = i < 0 ? S : S.slice(0, i), up = i < 0 ? [] : S.slice(i), B = pl.build, wide = (x) => Math.max(+B.side?.[x]?.thick || 0, B.hold === 'strings' ? 2 : 0) / CELL;
  let brk = null; if (i > 0) { const s = S[i].land ? S[i - 1] : S[i], [l0, l1, r1, r0] = s.poly, k = S[i].land ? 1 : 0.5, L = mix(l0, l1, k - 0.42), R = mix(r0, r1, k + 0.42), d = [R[0] - L[0], R[1] - L[1]], n = Math.hypot(...d) || 1, u = [d[0] / n, d[1] / n], e = 0.7; brk = [[L[0] - u[0] * (wide('l') + e), L[1] - u[1] * (wide('l') + e)], [R[0] + u[0] * (wide('r') + e), R[1] + u[1] * (wide('r') + e)]]; }
  const W = pl.walk, cut = []; if (brk) { const end = S[i].top - (S[i].land ? 0 : pl.R * 0.35); for (let j = 0; j < W.length; j++) { const q = W[j], b = W[j - 1]; if (q[2] > end) { if (b && q[2] > b[2]) cut.push(mix(b, q, (end - b[2]) / (q[2] - b[2]))); break; } cut.push([q[0], q[1]]); } } const num = pl.steps.map((s) => { const [l0, l1, r1, r0] = s.poly; return { n: s.i, z: s.top, at: mix(mix(l0, l1, 0.5), mix(r0, r1, 0.5), 0.2), gap: Math.min(Math.hypot(l1[0] - l0[0], l1[1] - l0[1]), Math.hypot(r1[0] - r0[0], r1[1] - r0[1])) }; });
  return { ground: groundOf(pl), low: low.map((s) => s.ring || s.poly), brk, walk: W.map((q) => [q[0], q[1]]), way: cut.length > 1 ? cut : W.map((q) => [q[0], q[1]]), num, S, up };
}
const quick = (pl) => worked(pl, 'frame', frameOf);
const shown = (pl) => solidsFor(home(pl).pl).map((q) => (q.part === 'sidewall' || q.part === 'cap' ? { ...q, mat: 'side', was: q.mat } : q.part === 'handrail' ? { ...q, mat: 'rail', was: q.mat, own: 1.5 } : q)).filter((q) => !['lightstrip', 'bracket', 'post'].includes(q.part) || /^(pole|side)/.test(q.id));
// a joint in the floor of a landing is not a step: it is left to the detail
const joint = (pl, l) => pl.landings.some((q) => Math.abs(l.z - q.top) < 0.05 && ((m) => inside(m, q.poly) && q.poly.every((a, i) => { const b = q.poly[(i + 1) % q.poly.length], d = [b[0] - a[0], b[1] - a[1]], n = Math.hypot(...d); return n < 1e-6 || Math.abs((m[0] - a[0]) * d[1] - (m[1] - a[1]) * d[0]) / n > 0.12; }))(mix(l.a, l.b, 0.5)));
const lines = (pl, r, z) => r.lines.map((l) => ({ side: l.mat === 'side', rail: l.mat === 'rail', a: [l.a[0] / CELL, l.a[1] / CELL], b: [l.b[0] / CELL, l.b[1] / CELL], heavy: !!HEAVY[l.cls], z: z - l.w })).filter((l) => !joint(pl, l));
// short pieces that run on into each other become one line, so that a dashed one keeps its rhythm round a curve: [[p, p, ...]...]. Ends a quarter of an inch apart are one, and a
// piece no longer than that is left out: the outline of a round bar that climbs goes from one of its flat pieces to the next by a step that small, back the way it came
function chained(L) {
  const E = 0.04, by = new Map(), node = (p) => { const i = Math.floor(p[0] / E), j = Math.floor(p[1] / E); for (let x = i - 1; x <= i + 1; x++) for (let y = j - 1; y <= j + 1; y++) for (const n of by.get(`${x},${y}`) || []) if (Math.hypot(n.p[0] - p[0], n.p[1] - p[1]) < E) return n; const n = { p, on: [] }, k = `${i},${j}`; if (by.has(k)) by.get(k).push(n); else by.set(k, [n]); return n; };
  const used = new Set(), Q = []; for (const q of L) { const l = { a: node(q.a), b: node(q.b) }; if (l.a === l.b || l.a.on.some((o) => o.a === l.b || o.b === l.b)) continue; Q.push(l); l.a.on.push(l); l.b.on.push(l); }      // one on top of another would fill its gaps
  const go = (l, p) => { const out = []; for (;;) { const from = p === l.a ? l.b : l.a, d = [p.p[0] - from.p[0], p.p[1] - from.p[1]], dl = Math.hypot(...d) || 1; let best = null, bc = 0.8; for (const q of p.on) { if (used.has(q)) continue; const e = q.a === p ? q.b : q.a, v = [e.p[0] - p.p[0], e.p[1] - p.p[1]], c = (v[0] * d[0] + v[1] * d[1]) / dl / (Math.hypot(...v) || 1); if (c > bc) { bc = c; best = [q, e]; } } if (!best) return out; used.add(best[0]); out.push(best[1].p); [l, p] = best; } };
  return Q.flatMap((l) => { if (used.has(l)) return []; used.add(l); return [[...go(l, l.a).reverse(), l.a.p, l.b.p, ...go(l, l.b)]]; });
}
// a dashed line on top of another fills its gaps and reads as a heavy one: the nose of a step and its underside, one above the other, or the two edges of a rounded nose. Where a line lies on a longer one, or closer to it than 0.42 in, it is left out (the faces of a pane of 1/2 in stay two)
function once(L) {
  const E = 0.07, len = (l) => l.reduce((n, p, i) => (i ? n + Math.hypot(p[0] - l[i - 1][0], p[1] - l[i - 1][1]) : 0), 0), kept = [], out = [];
  const on = (p, [a, b]) => { const dx = b[0] - a[0], dy = b[1] - a[1], q = dx * dx + dy * dy, u = q ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / q)) : 0; return Math.hypot(a[0] + dx * u - p[0], a[1] + dy * u - p[1]) < E; };
  for (const l of [...L].sort((a, b) => len(b) - len(a))) {
    let run = []; const mine = [], end = () => { if (run.length > 1) out.push(run); run = []; };
    l.forEach((p, i) => { if (!i) return; const o = l[i - 1], m = [(o[0] + p[0]) / 2, (o[1] + p[1]) / 2]; if ([o, m, p].every((q) => kept.some((s) => on(q, s)))) return end(); if (!run.length) run = [o]; run.push(p); mine.push([o, p]); }); end(); kept.push(...mine);
  }
  return out;
}
// from right above, whole: what the opening in the floor above shows of it
const topOf = (pl) => worked(pl, 'top', (p) => { const Z = 1e4; return lines(p, project(shown(p), DOWN(Z), { cut: false, faces: false }), Z); });
// cut 4 ft up: the cut faces by material, what is seen below, and what lies above the cut
const cutOf = (pl) => worked(pl, 'cut', (p) => {
  const L = shown(p), by = new Map(L.map((q) => [q.id, q])), r = project(L, DOWN(PLAN_CUT), { cut: true, faces: false }), F = quick(p), W = wallsOf(p), ring = (R) => R.map((l) => l.map(([x, y]) => [x / CELL, y / CELL]));
  // dashed: only where nothing of the stair is seen below it, so that a stair that comes over itself can be read
  // of a side wall only its two faces, not the groove along its top. A handrail over the steps it belongs to is always seen: it is above the cut from the second step on
  const rim = (l) => { const m = mix(l.a, l.b, 0.5); return W.some((w) => w.some((a, i) => { const b = w[(i + 1) % w.length], d = [b[0] - a[0], b[1] - a[1]], q = d[0] ** 2 + d[1] ** 2, u = q ? Math.max(0, Math.min(1, ((m[0] - a[0]) * d[0] + (m[1] - a[1]) * d[1]) / q)) : 0; return Math.hypot(a[0] + d[0] * u - m[0], a[1] + d[1] * u - m[1]) < 0.03; })); };
  const over = once(chained(topOf(p).filter((l) => l.z > PLAN_CUT + 0.05 && (!l.side || rim(l)) && !F.low.some((s, i) => inside(mix(l.a, l.b, 0.5), s) && !(l.rail && l.z - F.S[i].top < 54)))));
  return { cut: r.cut.map((c) => ({ rings: ring(c.rings), fill: by.get(c.id)?.part === 'waist' || by.get(c.id)?.part === 'landing' ? 'hatch' : cutFill(by.get(c.id)?.was || c.mat) || 'ink', id: c.id, look: by.get(c.id)?.look })), low: lines(p, r, PLAN_CUT), over, say: r.say || null };
});
// while it is being pulled its solids are not looked at: its steps and walls stand in, and the true plan comes a moment later
const seen = new Map(); let timer = 0, tell = null; export const whenReady = (f) => { tell = f; };
function soonOf(pl, k) { if (has(pl, k)) return true; const t = performance.now(), was = seen.get(pl.id); seen.set(pl.id, t); if (seen.size > 200) seen.clear(); if (was === undefined || t - was > 450) return true; clearTimeout(timer); timer = setTimeout(() => { seen.clear(); tell?.(); }, 180); return false; }
const stand = (pl) => { const F = quick(pl), E = (R) => R.flatMap((s) => { const P = s.poly, m = P.length; return P.map((a, i) => ({ a, b: P[(i + 1) % m], heavy: false, z: 0 })); }), G = F.ground.flatMap((r) => r.map((a, i) => ({ a, b: r[(i + 1) % r.length], heavy: true, z: 0 }))); return { cut: [], low: [...E(F.S.filter((s) => s.top <= PLAN_CUT)), ...G], over: F.up.map((s) => [...s.poly, s.poly[0]]) }; };
// what of it stands on the floor, up to z inches: { rings, exact }, in inches where it stands now. While it is being pulled its walls and its first step stand in
export function footAt(pl, z) {
  if (!pl.build || !READY) return { rings: [(pl.body === 'blocks' || !pl.steps?.length) && pl.outline ? pl.outline : pl.steps[0].ring || pl.steps[0].poly].map((r) => r.map(([x, y]) => [x * CELL, y * CELL])), exact: true };
  const k = `foot${z}`, ok = has(pl, k) || soonOf(pl, 'solids'), f = mover(pl), L = ok ? worked(pl, k, (p) => { const R = solidsFor(p).flatMap((q) => { if (!q.mesh.v.some((v) => v[2] < z - 1e-3)) return []; const m = trimmed(q.mesh, [0, 0, -1], -z); return m.say || !m.t.length ? [] : shadow(m); }); return union(R.map((r) => r.map(([x, y]) => [x / CELL, y / CELL]))); }) : [...wallsOf(home(pl).pl).map(ccw), ccw(home(pl).pl.steps[0].poly)];
  return { rings: L.map((r) => (f ? r.map(f) : r).map(([x, y]) => [x * CELL, y * CELL])), exact: ok };
}
// { cut, low, over, top, ... } where it stands now. up: seen from its own level; else from the one above. exact: never the quick one
export function planOf(pl, { up = true, exact = true } = {}) {
  const ok = exact || soonOf(pl, up ? 'cut' : 'top'), F = quick(pl), q = ok ? (up ? cutOf(pl) : { cut: [], low: topOf(pl), over: [] }) : stand(home(pl).pl), f = mover(pl), k = `at${up}${ok}`, by = placedPlan.get(pl) || placedPlan.set(pl, new Map()).get(pl); if (by.has(k)) return by.get(k);
  const ln = (L) => (f ? L.map((l) => ({ ...l, a: f(l.a), b: f(l.b) })) : L), P = (L) => (f ? L.map(f) : L); const r = { ...F, exact: ok, cut: f ? q.cut.map((c) => ({ ...c, rings: c.rings.map(P) })) : q.cut, low: ln(q.low), over: q.over.map(P), ground: F.ground.map(P), brk: F.brk && P(F.brk), walk: P(F.walk), way: P(F.way), num: f ? F.num.map((n) => ({ ...n, at: f(n.at) })) : F.num, say: q.say }; by.set(k, r); return r;
}
const placedPlan = new WeakMap();

function underLines(pl, D) {
  const B = bodies(pl), need = RULES.stairHead.value, out = [[...pl.outline, pl.outline[0]]], k = B.findIndex((b, i) => i && b.lo >= need && B[i - 1].lo < need); if (k > 0 && pl.steps[k]) { const [l0, , , r0] = pl.steps[k].poly; out.push([l0, r0]); } return out;
}
// draws it. roomed: there is a room under it. T: { g, X, Y, S, ink, cutInk: of what is cut solid, as dark as the walls, halo, paper, hatched, fixed, sheet, sel, floor: the floor this level stands on, for what its opening shows }
export function drawPlan(T, pl, up) {
  const { g, X, Y, S, ink } = T, D = planOf(pl, { up, exact: !!T.sheet }), path = (R) => { g.beginPath(); for (const r of R) { r.forEach((p, i) => (i ? g.lineTo(X(p[0]), Y(p[1])) : g.moveTo(X(p[0]), Y(p[1])))); g.closePath(); } }, w = T.lw || 1;
  const put = (L, width, dash = []) => { if (!L.length) return; g.setLineDash(dash); g.lineWidth = width * w; g.beginPath(); for (const l of L) { g.moveTo(X(l.a[0]), Y(l.a[1])); g.lineTo(X(l.b[0]), Y(l.b[1])); } g.stroke(); g.setLineDash([]); };
  g.save(); g.lineJoin = 'round'; g.lineCap = 'round';
  if (T.sel) { g.strokeStyle = T.halo; g.lineWidth = 9; path(D.ground.length > 1 ? union(D.ground.map(ccw)) : D.ground); g.stroke(); }
  if (!up && T.floor?.length) { path(T.floor); const e = 1e5; g.rect(-e, -e, 2 * e, 2 * e); g.clip('evenodd'); }      // through the opening only
  g.fillStyle = T.paper; for (const r of up && T.roomed ? stepsOf(pl).filter((s) => s.top <= PLAN_CUT + pl.R).map((s) => s.poly) : D.ground) { path([r]); g.fill(); }      // a room under it keeps its floor
  // a room under it: a dashed line for every step over one's head would hide the room. Then only where the stair runs, and where the ceiling comes down to less than a person needs
  const over = up && T.roomed ? underLines(pl, D) : D.over;
  g.strokeStyle = ink; g.fillStyle = ink; g.lineCap = 'butt'; g.lineWidth = 0.7 * w; g.setLineDash([5, 3.5]); for (const l of over) { g.beginPath(); l.forEach((p, i) => (i ? g.lineTo(X(p[0]), Y(p[1])) : g.moveTo(X(p[0]), Y(p[1])))); g.stroke(); } g.setLineDash([]); g.lineCap = 'round'; put(D.low.filter((l) => !l.heavy), 0.6); put(D.low.filter((l) => l.heavy), 1);
  for (const c of D.cut) { path(c.rings); g.fillStyle = c.fill === 'ink' ? T.cutInk || ink : T.paper; g.fill('evenodd'); if (c.fill === 'hatch') T.hatched(g, () => path(c.rings), c.rings, X, Y, ink, 5); path(c.rings); g.strokeStyle = c.fill === 'ink' ? T.cutInk || ink : ink; g.lineWidth = (c.fill === 'paper' ? 0.9 : 1.4) * w; g.stroke(); }
  if (up && D.brk) breakLine(T, D.brk);
  // the walking line: from the foot up to the break, or from the top down
  let say = null; const P = (up ? D.way : [...D.walk].reverse()).map((p) => [X(p[0]), Y(p[1])]); if (P.length > 1) {
    const h = Math.max(6, Math.min(11, S * 1.4)), e = P[P.length - 1]; let k = P.length - 2; while (k > 0 && Math.hypot(P[k][0] - e[0], P[k][1] - e[1]) < h) k--; const f = P[k], an = Math.atan2(e[1] - f[1], e[0] - f[0]);
    g.lineWidth = 0.9 * w; g.strokeStyle = g.fillStyle = ink; g.beginPath(); P.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p))); g.stroke(); g.beginPath(); g.moveTo(...e); g.lineTo(e[0] - h * Math.cos(an - 0.32), e[1] - h * Math.sin(an - 0.32)); g.lineTo(e[0] - h * Math.cos(an + 0.32), e[1] - h * Math.sin(an + 0.32)); g.closePath(); g.fill(); g.beginPath(); g.arc(...P[0], 2.2, 0, 7); g.fill();
    // UP or DN stands behind the start, on the floor; further back where the gate of a guard or another line is in its way
    if (S > 2) say = () => { const d = [P[1][0] - P[0][0], P[1][1] - P[0][1]], l = Math.hypot(...d) || 1, off = Math.max(13, 1.6 * S), px = (p) => [X(p[0]), Y(p[1])], L = [...D.low.map((q) => [px(q.a), px(q.b)]), ...(pl.guards || []).flatMap((G) => G.v.slice(1).map((v, i) => [px(G.v[i]), px(v), 0.35 * S]))], at = (o) => [P[0][0] - d[0] / l * o, P[0][1] - d[1] / l * o], free = (o) => !L.some(([p, q, r = 0]) => nearLine(p, q, at(o)) < 10 + r);
      const A = at([0, 6, 12, 18, 24, 30, 36, 48, 60].map((k) => off + k).find(free) ?? off); if (D.over.some((L) => L.some((p, i) => i && nearLine(px(L[i - 1]), px(p), A) < 12))) { g.fillStyle = T.paper; g.beginPath(); g.roundRect(A[0] - 10, A[1] - 7, 20, 14, 3); g.fill(); } T.fixed(up ? 'UP' : 'DN', ...A, 9, ink, 600); };
    if (up) say?.();
  }
  // numbers on the steps, as soon as they fit
  if (S * Math.min(...D.num.map((n) => n.gap)) > 9) for (const n of D.num) if (!up || n.z <= PLAN_CUT) T.fixed(String(n.n), X(n.at[0]), Y(n.at[1]), 7, ink, 400, [0]);
  g.restore(); if (!up) say?.(); return D;      // not cut off at the edge of the opening
}
const ccw = (r) => (r.reduce((a, p, i) => { const q = r[(i + 1) % r.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0) < 0 ? [...r].reverse() : r);
// a long thin line across the stair with one kink in the middle
const nearLine = (a, b, p) => { const d = [b[0] - a[0], b[1] - a[1]], q = d[0] ** 2 + d[1] ** 2, u = q ? Math.max(0, Math.min(1, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]) / q)) : 0; return Math.hypot(a[0] + d[0] * u - p[0], a[1] + d[1] * u - p[1]); };
function breakLine({ g, X, Y, S, ink, paper, lw = 1 }, [a, b]) {
  const p = [X(a[0]), Y(a[1])], q = [X(b[0]), Y(b[1])], d = [q[0] - p[0], q[1] - p[1]], l = Math.hypot(...d) || 1, u = [d[0] / l, d[1] / l], n = [-u[1], u[0]], h = Math.max(4, Math.min(9, S * 0.8)), at = (s, y) => [p[0] + u[0] * s + n[0] * y, p[1] + u[1] * s + n[1] * y];
  g.lineJoin = 'miter'; g.beginPath(); [p, at(l * 0.5 - h * 0.7, 0), at(l * 0.5 - h * 0.2, -h), at(l * 0.5 + h * 0.2, h), at(l * 0.5 + h * 0.7, 0), q].forEach((c, i) => (i ? g.lineTo(...c) : g.moveTo(...c))); g.strokeStyle = paper; g.lineWidth = 4.5 * lw; g.stroke(); g.strokeStyle = ink; g.lineWidth = 1.1 * lw; g.stroke();
}

// ---------- for 3D ----------
// ink: the part of it whose edges are drawn (not what lies deep in a groove or a joint: its lines would only flicker). One mesh a material, in inches where the stair first stood, surfaces numbered on: [{ mat, look, m, ink, pos, nor, lit, warm }]. pos and nor in feet (x, up, y); lit: the light strips as straight pieces [a, b], for the light they throw on what is next to them
// a post thinner than 1 3/4 in: its two edges on the screen would cover all of it, and a post of oak would look grey
const slim = (q) => q.part === 'post' && [0, 1].every((k) => { let a = Infinity, b = -Infinity; for (const p of q.mesh.v) { if (p[k] < a) a = p[k]; if (p[k] > b) b = p[k]; } return b - a < 1.75; });
export const bodiesFor = (pl) => worked(pl, 'bodies', (p) => {
  const L = solidsFor(p), by = new Map(), parts = new Map(partsFor(p).parts.map((q) => [q.id, q])); let warm = 2700;
  const add = (to, m) => { const at = to.v.length, n = to.n || 0; let hi = -1; for (const v of m.v) to.v.push(v); for (const T of m.t) { const t = [T[0] + at, T[1] + at, T[2] + at]; t.s = T.s + n; hi = Math.max(hi, T.s); to.t.push(t); } to.n = n + hi + 1; };
  for (const q of L) { const k = q.part === 'lightstrip' ? 'light' : q.look; if (!by.has(k)) by.set(k, { mat: k, look: lookOf(k), m: { v: [], t: [] }, ink: { v: [], t: [] } }); const B = by.get(k); add(B.m, q.mesh); if (k !== 'light' && k !== 'joint' && !q.id.startsWith('groove:') && !slim(q)) add(B.ink, q.mesh); if (k === 'light') warm = parts.get(q.id)?.warm || warm; }
  let tol = 0.3, lit; do { lit = L.filter((q) => q.part === 'lightstrip').flatMap((q) => stripOf(q.mesh, tol)); tol *= 2; } while (lit.length > 56 && tol < 40); lit = lit.slice(0, 56).map((q) => q.map(([x, y, z]) => [x / 12, z / 12, y / 12]));
  return [...by.values()].map((B) => ({ ...B, warm, lit: lit.length ? lit : null, ...shadedOf(B.m) }));
});
// the middle line of a light strip as few straight pieces, none further than tol from it. The strip is a tube: each slice of it is a ring of corners that lie together, and its flat
// ends are found by going from corner to corner, so that it may wind past itself
function stripOf(m, tol) {
  const by = m.v.map(() => []); for (const T of m.t) for (let k = 0; k < 3; k++) { by[T[k]].push(T[(k + 1) % 3], T[(k + 2) % 3]); }
  // steps along the edges from one end: corners equally many steps away are about one slice
  const walk = (s) => { const d = new Map([[s, 0]]), q = [s]; for (const i of q) for (const j of by[i]) if (!d.has(j)) { d.set(j, d.get(i) + Math.hypot(...[0, 1, 2].map((k) => m.v[i][k] - m.v[j][k]))); q.push(j); } return d; }, first = walk(0), far = [...first].reduce((a, b) => (b[1] > a[1] ? b : a))[0], D = walk(far), at = new Map();
  for (const [i, d] of D) { const k = Math.round(d / 4), q = at.get(k) || [0, 0, 0, 0], p = m.v[i]; at.set(k, [q[0] + p[0], q[1] + p[1], q[2] + p[2], q[3] + 1]); }
  const P = [...at].sort((a, b) => a[0] - b[0]).map(([, q]) => [q[0] / q[3], q[1] / q[3], q[2] / q[3]]), off = (p, a, b) => { const e = [0, 1, 2].map((k) => b[k] - a[k]), q = e[0] ** 2 + e[1] ** 2 + e[2] ** 2, u = q ? Math.max(0, Math.min(1, e.reduce((s, x, k) => s + x * (p[k] - a[k]), 0) / q)) : 0; return Math.hypot(...[0, 1, 2].map((k) => a[k] + e[k] * u - p[k])); };
  const thin = (i, j) => { let w = 0, at = -1; for (let k = i + 1; k < j; k++) { const d = off(P[k], P[i], P[j]); if (d > w) { w = d; at = k; } } return w > tol ? [...thin(i, at), ...thin(at, j)] : [[P[i], P[j]]]; }; return P.length < 2 ? [[P[0], P[0]]] : thin(0, P.length - 1);
}
// normals shared within a surface, the larger face counting for more, so that a flat side stays flat right up to its rounded edge
function shadedOf(m) {
  const { v, t } = m, n = t.length, N = t.map(([a, b, c]) => { const A = v[a], B = v[b], C = v[c], u = [B[0] - A[0], B[1] - A[1], B[2] - A[2]], w = [C[0] - A[0], C[1] - A[1], C[2] - A[2]]; return [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; }), at = v.map(() => []); t.forEach((T, f) => { for (const i of T) at[i].push(f); });
  // how much a face counts at a corner: its angle there times the size of the flat piece it is half of, so that how a piece is cut into triangles is never seen. What turns away by more than 44 degrees counts for nothing: a crease that runs out into a round stays a crease
  const size = N.map((q) => Math.hypot(...q)), edge = new Map(), ek = (a, b) => (a < b ? a * v.length + b : b * v.length + a), D = (a, b) => Math.hypot(v[a][0] - v[b][0], v[a][1] - v[b][1], v[a][2] - v[b][2]), long = t.map((T, f) => { const d = [D(T[0], T[1]), D(T[1], T[2]), D(T[2], T[0])], i = d.indexOf(Math.max(...d)), k = ek(T[i], T[(i + 1) % 3]); if (!edge.has(k)) edge.set(k, []); edge.get(k).push(f); return k; });
  const wt = t.map((T, f) => { const g = edge.get(long[f]).find((q) => q !== f), pair = g !== undefined && N[f][0] * N[g][0] + N[f][1] * N[g][1] + N[f][2] * N[g][2] > 0.998 * size[f] * size[g] ? size[g] : 0; return [0, 1, 2].map((i) => { const a = v[T[i]], b = v[T[(i + 1) % 3]], c = v[T[(i + 2) % 3]], u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]; return Math.acos(Math.max(-1, Math.min(1, (u[0] * w[0] + u[1] * w[1] + u[2] * w[2]) / (Math.hypot(...u) * Math.hypot(...w) || 1)))) * (size[f] + pair) / (size[f] || 1); }); });
  const pos = new Float32Array(n * 9), nor = new Float32Array(n * 9), F = ([x, y, z]) => [x / 12, z / 12, y / 12];
  t.forEach((T, f) => {
    [T[0], T[2], T[1]].forEach((i, k) => { const s = [0, 0, 0]; for (const g of at[i]) if (t[g].s === T.s && N[f][0] * N[g][0] + N[f][1] * N[g][1] + N[f][2] * N[g][2] > 0.72 * size[f] * size[g]) { const q = wt[g][t[g].indexOf(i)]; for (let j = 0; j < 3; j++) s[j] += N[g][j] * q; } const l = Math.hypot(...s) || 1; pos.set(F(v[i]), f * 9 + k * 3); nor.set([s[0] / l, s[2] / l, s[1] / l], f * 9 + k * 3); });
  });
  return { pos, nor };
}

// the edge of a floor round such a stair: which of its corners are only the flat pieces of a curve (built.js, raised). was: what else is known of the corners
export function wellSmooth(stairs, was) {
  const W = (stairs || []).filter(isMade).flatMap((pl) => pl.wells.map((r) => ({ r, b: r.reduce((q, p) => [Math.min(q[0], p[0]), Math.min(q[1], p[1]), Math.max(q[2], p[0]), Math.max(q[3], p[1])], [Infinity, Infinity, -Infinity, -Infinity]) }))); if (!W.length) return was;
  const on = (p) => W.some(({ r, b }) => p[0] > b[0] - 0.05 && p[0] < b[2] + 0.05 && p[1] > b[1] - 0.05 && p[1] < b[3] + 0.05 && r.some((a, i) => { const c = r[(i + 1) % r.length], d = [c[0] - a[0], c[1] - a[1]], q = d[0] ** 2 + d[1] ** 2, u = q ? Math.max(0, Math.min(1, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]) / q)) : 0; return Math.hypot(a[0] + d[0] * u - p[0], a[1] + d[1] * u - p[1]) < 0.02; }));
  return (p, turn) => was(p, turn) || (turn < 20 && on(p));
}
// the parts for a section, an elevation or an axonometric, base inches up; null: it is not made of parts, and goes as it always did
export const inView = (pl, base) => (isMade(pl) ? solidsFor(pl).map((q) => ({ mesh: base ? { v: q.mesh.v.map(([x, y, z]) => [x, y, z + base]), t: q.mesh.t } : q.mesh, mat: q.mat, id: pl.id })) : null);
