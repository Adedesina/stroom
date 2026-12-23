// stairclash_faults.js: planted faults that src/stairclash.js must find, and sound joints it must leave alone (2026-12-22).
//   node tests/bench/stairclash_faults.js          every line must say PASS (exit code 1 if one does not)
//   import { faults } from it: faults() -> [{ name, ok, got }], for a page
// Nothing here is a real stair: only simple solids, so that what is planted is known to the thousandth of an inch. Sizes are written in inches and
// turned into plan cells (6 in) by `part`.
import { clashesOf, depthOf } from '../../src/stairclash.js';

const part = (id, kind, m, more = {}) => ({ id, part: kind, group: { handrail: 'rail', bracket: 'rail', tread: 'finish', riser: 'finish' }[kind] || 'structure', name: id, mat: 'stone', v: m.v.map(([x, y, z]) => [x / 6, y / 6, z]), t: m.t, meets: [], ...more });
const BT = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]];
const box = (x0, y0, z0, x1, y1, z1) => ({ v: [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], t: BT.map((t) => [...t]) });
const turn = (m, a, d = [0, 0, 0]) => ({ v: m.v.map(([x, y, z]) => [x * Math.cos(a) - y * Math.sin(a) + d[0], x * Math.sin(a) + y * Math.cos(a) + d[1], z + d[2]]), t: m.t });
const flip = (m) => ({ v: m.v, t: m.t.map(([a, b, c]) => [a, c, b]) }), both = (a, b) => ({ v: [...a.v, ...b.v], t: [...a.t, ...b.t.map((t) => t.map((i) => i + a.v.length))] });
// a section (r, z), anticlockwise and convex, taken along an arc that climbs: a piece of a curved wall, tread or soffit. n pieces from a0 to a1, climbing k inches per radian
function sweep(sec, a0, a1, n, k = 0) {
  const m = sec.length, v = [], t = []; for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n; for (const [r, z] of sec) v.push([r * Math.cos(a), r * Math.sin(a), z + k * (a - a0)]); }
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const p = i * m + j, q = i * m + (j + 1) % m; t.push([p, p + m, q + m], [p, q + m, q]); }
  for (let j = 1; j < m - 1; j++) t.push([0, j, j + 1], [n * m, n * m + j + 1, n * m + j]); const M = { v, t };
  let s = 0; for (const [i, j, l] of t) { const [a, b, c] = [v[i], v[j], v[l]]; s += a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]); } return s < 0 ? flip(M) : M;
}
const slant = (m, k) => ({ v: m.v.map(([x, y, z]) => [x, y, z + x * k]), t: m.t });
const rect = (r0, r1, z0, z1) => [[r0, z0], [r1, z0], [r1, z1], [r0, z1]];
// a plain flight along x: n risers of 7 in, treads of 11 in, 1 in stone with a 1 in nosing on blocks; and its nosing line
function flight(n, w = 40, side = false) {
  const P = [], R = 7, T = 11; for (let i = 1; i < n; i++) { const x = (i - 1) * T, z = i * R; P.push(part(`waist ${i}`, 'waist', box(x + 1, 0, 0, x + 1 + T, w, z - 1)), part(`riser ${i}`, 'riser', box(x, 0, z - R, x + 1, w, z - 1)), part(`tread ${i}`, 'tread', box(x - 1, 0, z - 1, x + T, w, z))); }
  for (const p of P) if (p.part === 'waist') for (const q of p.v) q[0] = Math.min(q[0], (((+p.id.slice(6)) * T)) / 6);      // each block ends where the next riser begins
  if (side) { const L = (n - 1) * T; P.push(part('side', 'sidewall', box(-1, w, 0, L, w + 4, n * R + 36)), part('rail', 'handrail', slant(box(0, w - 3, 34 + R, L, w - 1.5, 36 + R), R / T))); }
  return { parts: P, ctx: { floor: 0, walk: [[-1 / 6, w / 12, R], [((n - 1) * T - 1) / 6, w / 12, n * R]], width: w } };
}

export function faults() {
  const out = [], line = (name, ok, got) => out.push({ name, ok: !!ok, got }), brief = (r) => JSON.stringify({ c: r.clashes.map((c) => [c.a, c.b, c.volume, c.depth]), o: r.open.map((o) => [o.id, o.why]), f: r.flicker.map((f) => [f.a, f.b, f.width]), u: r.unsure.length, h: r.head && [r.head.value, r.head.over] });
  const run = (name, parts, ctx, want) => { let r; try { r = clashesOf(parts, ctx); } catch (e) { line(name, false, 'threw: ' + e.stack); return; } line(name, want(r), brief(r)); };
  const clean = (r) => r.ok && !r.clashes.length && !r.open.length && !r.flicker.length && !r.unsure.length, near = (a, b, e) => Math.abs(a - b) <= e;
  const one = (d, e = 0.002) => (r) => !r.ok && r.clashes.length === 1 && near(r.clashes[0].depth, d, e) && !r.open.length && !r.unsure.length;
  const why = (w) => (r) => !r.ok && r.open.length === 1 && r.open[0].why === w;
  const A = box(0, 0, 0, 12, 10, 4);

  // two solids
  run('two boxes 1/32 in into each other', [part('a', 'tread', A), part('b', 'riser', box(12 - 1 / 32, 2, 1, 14, 8, 3))], {}, (r) => one(1 / 32)(r) && near(r.clashes[0].volume, 6 * 2 / 32, 1e-3));
  run('the same, turned 33.7 degrees and far from the origin', [part('a', 'tread', turn(A, 0.588, [913.1, -402.7, 55.3])), part('b', 'riser', turn(box(12 - 1 / 32, 2, 1, 14, 8, 3), 0.588, [913.1, -402.7, 55.3]))], {}, one(1 / 32));
  run('`meets` does not excuse it', [part('a', 'tread', A, { meets: ['b'] }), part('b', 'riser', box(12 - 1 / 32, 2, 1, 14, 8, 3), { meets: ['a'] })], {}, one(1 / 32));
  run('a part said to meet one that is not there', [part('a', 'tread', A, { meets: ['ghost'] })], {}, (r) => clean(r) && r.notes.some((n) => n.includes('ghost')));
  run('1/100 in is under the limit, however big', [part('a', 'tread', A), part('b', 'riser', box(11.99, 1, 0.5, 14, 9, 3.5))], {}, clean);
  run('deep but under 0.02 cu in', [part('a', 'tread', A), part('b', 'bracket', box(11.8, 1, 1, 14, 1.3, 1.3))], {}, clean);
  run('one solid wholly inside another', [part('a', 'waist', A), part('b', 'bracket', box(5, 4, 1, 7, 6, 3))], {}, one(2, 0.01));
  run('the same solid twice', [part('a', 'waist', A), part('b', 'waist', box(0, 0, 0, 12, 10, 4))], {}, (r) => r.clashes.length === 1 && near(r.clashes[0].volume, 480, 0.01));
  run('a round pin through a plate', [part('a', 'sidewall', box(0, 0, 0, 20, 4, 20)), part('b', 'bracket', pin(10, 10, 0.25, -1, 5))], {}, one(0.5, 0.02));
  run('a clash among many good joints', [part('host', 'waist', box(0, 0, 0, 100, 40, 6)), ...Array.from({ length: 10 }, (_, i) => part(`t${i}`, 'tread', box(i * 10, 0, i === 6 ? 5.95 : 6, i * 10 + 10, 40, 7.5 + i * 0.01)))], {}, (r) => r.clashes.length === 1 && [r.clashes[0].a, r.clashes[0].b].includes('t6') && near(r.clashes[0].depth, 0.05, 0.002));
  // joints that touch
  run('faces that touch', [part('a', 'tread', A), part('b', 'riser', box(12, 0, 0, 14, 10, 4)), part('c', 'waist', box(3, 2, -5, 9, 8, 0))], {}, clean);
  for (const e of [1e-9, -1e-9, 1e-6]) run(`faces that touch up to rounding (${e})`, [part('a', 'tread', turn(A, 1.1, [300, 200, 90])), part('b', 'riser', turn(box(12 - e, 0, 0, 14, 10, 4), 1.1, [300, 200, 90]))], {}, clean);
  run('a peg let into a hole cut for it', [part('a', 'sidewall', hole(0, 20, 8, 12, 0, 6)), part('b', 'bracket', box(8, 8, -2, 12, 12, 6))], {}, clean);
  run('a peg 1/32 in too wide for its hole', [part('a', 'sidewall', hole(0, 20, 8, 12, 0, 6)), part('b', 'bracket', box(8, 8, -2, 12 + 1 / 32, 12, 6))], {}, one(1 / 32));

  // curved walls: the overlap is thin, its box is not
  const wall = part('wall', 'sidewall', sweep(rect(60, 64, -8, 40), 0, 3, 90, 30)), soffit = (d) => part('waist', 'waist', sweep(rect(64 - d, 100, -8, 2), 0, 3, 90, 30));
  run('a climbing curved wall and slab that share a side', [wall, soffit(0)], {}, clean);
  run('the same 1/32 in into each other', [wall, soffit(1 / 32)], {}, one(1 / 32, 0.003));
  run('the same 1/50 in', [wall, soffit(1 / 50)], {}, one(1 / 50, 0.003));
  run('the same 1/100 in, under the limit', [wall, soffit(1 / 100)], {}, clean);
  run('curved sides divided differently, chords 0.05 in into each other', [part('a', 'sidewall', sweep(rect(60, 64, 0, 40), 0, 3, 90)), part('b', 'waist', sweep(rect(64, 100, 0, 10), 0, 3, 37))], {}, (r) => r.clashes.length === 1 && r.clashes[0].depth < 0.06);
  run('a handrail along a curved wall, 1/2 in clear', [wall, part('r', 'handrail', sweep(rect(64.5, 66, 28, 29.5), 0, 3, 90, 30))], {}, clean);
  run('a spiral that climbs over itself, clear', [part('s', 'waist', sweep(rect(3, 40, 0, 6), 0, 11, 300, 15))], {}, clean);
  run('a spiral that runs into its own next turn', [part('s', 'waist', sweep(rect(3, 40, 0, 6), 0, 11, 300, 0.7))], {}, why('crosses itself'));

  // a whole curved stair: blocks, steps and risers between two climbing walls, one with its lining, a rail on it, in a round opening that follows it
  const C = (more) => curved(18, more), round = (r0, r1, a1) => [...Array.from({ length: 109 }, (_, i) => [r0, a1 * i / 108]), ...Array.from({ length: 109 }, (_, i) => [r1, a1 * (108 - i) / 108])].map(([r, a]) => [r * Math.cos(a) / 6, r * Math.sin(a) / 6]);
  const well = (r0, r1) => ({ slab: { z0: 116, z1: 126, rings: [round(r0, r1, 18 * 0.16)] } });
  run('a whole curved stair between two walls', C({}), { floor: 0, ...well(45, 112) }, clean);
  run('its outer wall 1/32 in too far in', C({ out: -1 / 32 }), { floor: 0 }, (r) => r.clashes.length > 30 && r.clashes.every((c) => near(c.depth, 1 / 32, 0.002) && [c.ka, c.kb].includes('sidewall')) && !r.open.length && !r.unsure.length);
  run('its lining 1/50 in too thick', C({ lining: 1 / 50 }), { floor: 0 }, one(1 / 50, 0.002));
  run('its round opening 1/32 in too tight', C({}), { floor: 0, ...well(45, 112 - 1 / 32) }, (r) => r.clashes.length === 1 && r.clashes[0].kb === 'slab' && near(r.clashes[0].depth, 1 / 32, 0.003));
  run('its round opening 1/100 in too tight, under the limit', C({}), { floor: 0, ...well(45, 112 - 1 / 100) }, (r) => !r.clashes.length && !r.unsure.length);

  // the limit itself, on sixty pairs of boxes thrown anywhere and turned every way: over 1/64 in is found and measured, touching and under it is left alone
  let sd = 7, wrong = []; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 60; i++) {
    const d = [0, 1e-9, -1e-7, 0.005, 0.015, 0.0165, 0.02, 1 / 32, 0.1, 1.5][i % 10], q = [rnd() * 6, rnd() * 6, rnd() * 6], o = [rnd() * 4000 - 2000, rnd() * 4000 - 2000, rnd() * 200], M = (m) => ({ v: m.v.map((p) => { let v = p; for (const [k, a] of q.entries()) { const [x, y] = [(k + 1) % 3, (k + 2) % 3], n = [...v]; n[x] = v[x] * Math.cos(a) - v[y] * Math.sin(a); n[y] = v[x] * Math.sin(a) + v[y] * Math.cos(a); v = n; } return v.map((x, k) => x + o[k]); }), t: m.t });
    const r = clashesOf([part('a', 'waist', M(box(0, 0, 0, 20, 10, 6))), part('b', 'sidewall', M(box(20 - d, 1 + rnd(), 1 + rnd(), 24, 8, 5)))], {}), g = r.clashes[0]?.depth || 0; if (r.open.length || r.unsure.length || r.flicker.length || Math.abs(g - (d > 1 / 64 ? d : 0)) > 1e-3) wrong.push([d, g, r.flicker.length, r.open.length]); }
  line('sixty pairs of boxes turned every way', !wrong.length, JSON.stringify(wrong));

  // one solid by itself
  run('a missing triangle', [part('a', 'tread', { v: A.v, t: A.t.slice(1) })], {}, why('open'));
  const slit = box(0, 0, 0, 12, 10, 4); slit.v.push([12, 10, 4.001]); slit.t = slit.t.map((t, i) => (i === 3 ? t.map((q) => (q === 6 ? 8 : q)) : t));
  run('a slit of 1/1000 in', [part('a', 'tread', slit)], {}, why('open'));
  run('corners written down for each face apart', [part('a', 'tread', { v: A.t.flatMap((t) => t.map((i) => A.v[i])), t: A.t.map((_, i) => [3 * i, 3 * i + 1, 3 * i + 2]) })], {}, clean);
  run('turned inside out', [part('a', 'tread', flip(A))], {}, why('inside out'));
  run('one triangle turned over', [part('a', 'tread', { v: A.v, t: A.t.map(([a, b, c], i) => (i ? [a, b, c] : [a, c, b])) })], {}, why('open'));
  run('one of its two pieces inside out', [part('a', 'tread', both(A, flip(turn(box(0, 0, 0, 3, 3, 3), 0, [30, 0, 0]))))], {}, why('inside out'));
  run('a hollow inside a solid is sound', [part('a', 'tread', both(A, flip(box(3, 3, 1, 6, 6, 3))))], {}, clean);
  run('flat, with no volume', [part('a', 'tread', box(0, 0, 0, 12, 10, 0))], {}, why('no volume'));
  run('nothing there', [part('a', 'tread', { v: [], t: [] })], {}, why('no volume'));
  run('a corner with no place', [part('a', 'tread', { v: A.v.map((p, i) => (i ? p : [NaN, 0, 0])), t: A.t })], {}, why('no volume'));
  run('two pieces of one part run into each other', [part('a', 'tread', both(A, turn(box(0, 0, 0, 5, 5, 5), 0.3, [8, 2, 1])))], {}, why('crosses itself'));
  run('the same with the same section, so that no edge shows it', [part('a', 'tread', both(A, box(11, 0, 0, 20, 10, 4)))], {}, why('crosses itself'));
  const bow = box(0, 0, 0, 12, 10, 4); bow.v[4] = [13, 5, 4]; bow.v[5] = [-1, 5, 4];
  run('a side that is twisted through itself', [part('a', 'tread', bow)], {}, (r) => !r.ok && r.open.length > 0);
  run('two pieces of one part that only touch', [part('a', 'tread', both(A, box(12, 0, 0, 20, 10, 4)))], {}, (r) => clean(r) && r.notes.length === 1);

  // flicker
  run('flicker: tops in one plane over 1/10 in', [part('a', 'tread', A), part('b', 'landing', box(11.9, 0, 0, 20, 10, 4))], {}, (r) => r.flicker.length === 1 && near(r.flicker[0].width, 0.1, 0.01));
  run('flicker: a thin sheet 0.0005 in proud', [part('a', 'landing', A), part('b', 'tread', box(2, 2, 3.9995, 8, 8, 4.0005))], {}, (r) => !r.ok && r.flicker.length === 1 && !r.clashes.length && !r.open.length);
  run('flicker: with a wall near by', [part('a', 'sidewall', A)], { walls: [part('w', 'wall', box(0, 9.9, 0, 12, 14, 4))] }, (r) => r.flicker.length === 1 && r.clashes.length === 1);
  run('no flicker: tops in one plane side by side', [part('a', 'tread', A), part('b', 'landing', box(12, 0, 0, 20, 10, 4))], {}, clean);
  run('no flicker: 1/32 in proud', [part('a', 'landing', A), part('b', 'tread', box(2, 2, 4, 8, 8, 4 + 1 / 32))], {}, clean);
  run('no flicker: both under a third part, only the clash', [part('a', 'waist', A), part('b', 'waist', box(11, 0, 0, 20, 10, 4)), part('c', 'landing', box(0, 0, 4, 20, 10, 6)), part('d', 'landing', box(0, 0, -2, 20, 10, 0)), part('e', 'riser', box(0, 10, -2, 20, 11, 6)), part('f', 'riser', box(0, -1, -2, 20, 0, 6))], {}, (r) => r.clashes.length === 1 && !r.flicker.length);

  // what stands around it
  const F = flight(10), S = flight(10, 40, true), slab = (ring) => ({ slab: { z0: 58, z1: 70, rings: [ring.map(([x, y]) => [x / 6, y / 6])] } });
  run('a whole flight on blocks', F.parts, F.ctx, (r) => clean(r) && r.head.value === null);
  run('its floor 1 in too high', F.parts, { ...F.ctx, floor: 1 }, (r) => r.clashes.some((c) => c.kb === 'floor' && near(c.depth, 1, 0.01)));
  run('a flight in an opening that follows it', F.parts, { ...F.ctx, ...slab([[-1, 0], [99, 0], [99, 40], [-1, 40]]) }, (r) => clean(r) && r.head.value === null);
  run('the opening run round the other way', F.parts, { ...F.ctx, ...slab([[-1, 0], [-1, 40], [99, 40], [99, 0]]) }, clean);
  run('an opening 1/4 in too narrow', F.parts, { ...F.ctx, ...slab([[-1, 0], [99, 0], [99, 39.75], [-1, 39.75]]) }, (r) => r.clashes.length > 0 && r.clashes.every((c) => c.kb === 'slab' && near(c.depth, 0.25, 0.01)) && r.head.blocks);
  run('an opening whose outline has a needle and a corner written twice', F.parts, { ...F.ctx, ...slab([[-1, 0], [50, 0], [50, 0.00001], [99, 0], [99, 40], [60, 40], [60.0003, 64], [59.9997, 40.0001], [-1, 40]]) }, clean);
  run('an opening that meets itself in one corner', F.parts, { ...F.ctx, ...slab([[-1, 0], [99, 0], [99, 40], [120, 40], [120, 60], [99, 60], [99, 40], [-1, 40]]) }, clean);
  run('a piece of floor left inside the opening', F.parts, { ...F.ctx, slab: { z0: 58, z1: 70, rings: [[[-1, 0], [99, 0], [99, 40], [-1, 40]], [[80, 10], [90, 10], [90, 20], [80, 20]]].map((r) => r.map(([x, y]) => [x / 6, y / 6])) } }, (r) => r.clashes.some((c) => c.kb === 'slab') && r.head.blocks);
  run('no opening at all', F.parts, { ...F.ctx, slab: { z0: 58, z1: 70, rings: [] } }, (r) => r.clashes.some((c) => c.kb === 'slab') && r.head.blocks);
  run('a guard that stands on the top step', F.parts, { ...F.ctx, guards: [{ ...part('g', 'guard', box(90, 0, 62.9, 92, 40, 100)) }] }, (r) => r.clashes.length === 1 && r.clashes[0].kb === 'guard' && near(r.clashes[0].depth, 0.1, 0.01));
  run('a wall that only touches', F.parts, { ...F.ctx, walls: [part('w', 'wall', box(-20, 40, -5, 140, 46, 110))] }, clean);

  // height over the head. The nosing line climbs 7 in 11 from (-1, 7); over x it stands at 7 + 7 (x + 1) / 11
  const nose = (x) => 7 + 7 * (x + 1) / 11, beam = (x0, x1, y0, y1, z) => ({ walls: [part('beam', 'wall', box(x0, y0, z, x1, y1, z + 8))] });
  run('a beam 70 in over a step', F.parts, { ...F.ctx, ...beam(40, 44, -5, 45, nose(44) + 70) }, (r) => r.ok && near(r.head.value, 70, 0.05) && r.head.low && !r.head.blocks && r.head.over === 'beam');
  run('a beam 60 in over a step stops a person', F.parts, { ...F.ctx, ...beam(40, 44, -5, 45, nose(44) + 60) }, (r) => !r.ok && near(r.head.value, 60, 0.05) && r.head.blocks);
  run('a beam 81 in over a step', F.parts, { ...F.ctx, ...beam(40, 44, -5, 45, nose(44) + 81) }, (r) => r.ok && near(r.head.value, 81, 0.05) && !r.head.low);
  run('a lamp 1/2 in wide over the very edge, far from the middle', F.parts, { ...F.ctx, ...beam(40, 40.5, 39, 45, nose(40.5) + 50) }, (r) => near(r.head.value, 50, 0.05) && r.head.blocks);
  run('a beam beside the stair is not over it', F.parts, { ...F.ctx, ...beam(40, 44, 40, 60, nose(44) + 30) }, (r) => clean(r) && r.head.value === null);
  run('the slab over the first steps', F.parts, { ...F.ctx, ...slab([[20, 0], [99, 0], [99, 40], [20, 40]]) }, (r) => r.head.over === 'slab' && near(r.head.value, 58 - nose(20), 0.05));
  run('its own side wall and handrail are not overhead', S.parts, S.ctx, (r) => clean(r) && r.head.value === null);
  const up = flight(24), over = { ...up.ctx }, next = part('next turn', 'waist', turn(box(0, 0, 0, 60, 40, 6), 0, [0, 0, nose(60) + 66]));
  run('its own next turn 66 in over it', [...up.parts.slice(0, 18), next], over, (r) => r.head.over === 'next turn' && near(r.head.value, 66, 0.05) && r.head.blocks);
  run('a spiral of treads two turns high', spiral(26, 12, 7.5), { floor: 0, walk: spiralWalk(26, 12, 7.5) }, (r) => clean(r) && near(r.head.value, 12 * 7.5 - 2 - 7.5, 0.6));
  run('no parts', [], {}, (r) => !r.ok && r.say);

  // the depth of a known overlap
  const d = (n, m, w, e) => { const g = depthOf(m).depth; line(n, near(g, w, e), g); };
  d('depth of a thin plate', box(0, 0, 0, 30, 20, 0.03), 0.03, 1e-6); d('depth of a wedge', { v: [[0, 0, 0], [10, 0, 0], [10, 0, 1], [0, 8, 0], [10, 8, 0], [10, 8, 1]], t: [[0, 1, 2], [3, 5, 4], [0, 3, 4], [0, 4, 1], [1, 4, 5], [1, 5, 2], [2, 5, 3], [2, 3, 0]] }, 2 * 5 / (10 + 1 + Math.hypot(10, 1)) * 2, 0.02);
  d('depth of a long thin strip beside a thicker lump', both(sweep(rect(60, 60.02, 0, 10), 0, 2, 40), turn(box(0, 0, 0, 1, 1, 0.5), 0, [200, 0, 0])), 0.5, 1e-3);
  return out;
}
// n steps of 7 in round an arc, 6 pieces to a step: each a block with a 1 in tread on it, between an inner and an outer wall that climb with them
function curved(n, { out = 0, lining = 0 }) {
  const P = [], a = 0.16, R = 7, w = (id, kind, r0, r1, z0, z1) => part(id, kind, sweep(rect(r0, r1, z0, z1), 0, n * a, n * 6, R / a));
  for (let i = 0; i < n; i++) { const z = (i + 1) * R, a0 = i * a, a1 = a0 + a; P.push(part(`waist ${i}`, 'waist', sweep(rect(50, 106, Math.max(0, z - 9), z - 1), a0, a1, 6)), part(`tread ${i}`, 'tread', sweep(rect(50, 106, z - 1, z), a0, a1, 6))); }
  P.push(w('inner', 'sidewall', 46, 50, 0, 50), w('lining', 'cap', 45, 46 + lining, 2, 48), w('outer', 'sidewall', 106 + out, 112, 0, 50), w('rail', 'handrail', 102, 103.5, 36, 37.5)); return P;
}
// a round pin along y at (x, z); a plate x, y with a square hole a..b right through z0..z1
function pin(x, z, r, y0, y1, n = 24) { const v = [], t = []; for (const y of [y0, y1]) for (let i = 0; i < n; i++) v.push([x + r * Math.cos(2 * Math.PI * i / n), y, z + r * Math.sin(2 * Math.PI * i / n)]); for (let i = 0; i < n; i++) { const j = (i + 1) % n; t.push([i, i + n, j + n], [i, j + n, j]); if (i > 1) t.push([0, i - 1, i], [n, n + i, n + i - 1]); } return { v, t }; }
function hole(o0, o1, a, b, z0, z1) { const q = (s, e, z) => [[s, s, z], [e, s, z], [e, e, z], [s, e, z]], v = [...q(o0, o1, z0), ...q(a, b, z0), ...q(o0, o1, z1), ...q(a, b, z1)], t = []; for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; t.push([i, j + 8, i + 8], [i, j, j + 8], [i + 4, i + 12, j + 12], [i + 4, j + 12, j + 4], [i, i + 4, j + 4], [i, j + 4, j], [i + 8, j + 12, i + 12], [i + 8, j + 8, j + 12]); } return { v, t }; }
function spiral(r, per, R) { const a = 2 * Math.PI / per, P = []; for (let i = 0; i < 2 * per; i++) P.push(part(`tread ${i + 1}`, 'tread', sweep(rect(2, 2 * r - 2, (i + 1) * R - 2, (i + 1) * R), i * a, (i + 1) * a, 6))); return P; }
function spiralWalk(r, per, R) { const a = 2 * Math.PI / per; return Array.from({ length: 2 * per * 6 + 1 }, (_, i) => [r * Math.cos(i * a / 6) / 6, r * Math.sin(i * a / 6) / 6, R + i / 6 * R]); }

if (typeof process !== 'undefined' && process.argv?.[1]?.endsWith('stairclash_faults.js')) {
  const t = performance.now(), r = faults(), bad = r.filter((x) => !x.ok); for (const x of r) console.log(`${x.ok ? 'PASS' : 'FAIL'}  ${x.name}${x.ok && !process.argv.includes('-v') ? '' : '   ' + x.got}`);
  console.log(`${r.length - bad.length} of ${r.length} passed, ${Math.round(performance.now() - t)} ms`); process.exit(bad.length ? 1 : 0);      // csg.js holds a clock of 15 s that would keep node waiting
}
