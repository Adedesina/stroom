// Shells at scale (28 Dec 2026): many random houses under curved, folded and sloping shells, one to four levels high, turned any way, with walls anywhere. What the engine leaves of every wall, floor and flat roof is
// measured here in another way than it was made: not with solids, but point by point, against the outline of the shell itself. Three things have to hold for each house:
//   out:  nothing that stands over the ground of the shell sticks into its skin or out through it (deeper than 0.1 in)
//   in:   nothing under it was taken away that should have stayed (every wall is still there where it is under the skin)
//   away: what stands beside the shell is not touched
// run(n, seed, { broken }): broken: true leaves the rule out and 'greedy' takes 3 in too much. The checker has to find both in nearly every house, or it could not find anything
import { analyze } from '../../src/analyze.js';
import { OPEN_SITE, HOUSE, applyOp, stamp } from '../../src/model.js';
import { cutLevel, slabParts, slabMesh, shapesOf } from '../../src/carve.js';
import { builtLevel, raised } from '../../src/built.js';
import { footprint } from '../../src/levels.js';
import { closed } from '../../src/loft.js';
import { outlineOf } from '../../src/solids.js';

const blank = () => ({ shell: OPEN_SITE, site: {}, walls: {}, doors: {}, wins: {}, furn: {}, groups: {}, stairs: {}, rooms: {} });
export function house(rnd) {
  const R = (a, b) => a + (b - a) * rnd(), deep = R(16, 50) * 12, wide = R(16, 44) * 12, levels = 1 + Math.floor(rnd() * 4), each = Math.round(R(8.5, 13) * 12), H = levels * each * R(0.8, 1.15), t = R(4, 18), kind = Math.floor(rnd() * 5), a = kind < 5 && rnd() < 0.5 ? 0 : Math.floor(rnd() * 24) * 15, n = 1 + Math.floor(rnd() * 8);
  const arc = (cx, rx, rz, q0, q1, k) => Array.from({ length: k }, (_, i) => { const p = (q) => [cx + rx * Math.cos(q), rz * Math.sin(q)], s = (q1 - q0) / k; return { p: p(q0 + s * i), mid: p(q0 + s * (i + 0.5)) }; }), P = (x, z, more) => ({ p: [x, z], ...more });
  // whole vaults, half a vault beside a straight side with walls, a tent, a shed, and one that leans out
  const pts = [
    () => [P(0, 0, { open: true }), ...arc(wide / 2, wide / 2, H, 0, Math.PI, 8)],
    () => [P(0, 0, { open: true }), ...arc(0, wide, H, 0, Math.PI / 2, 6), P(0, H, { open: true })],
    () => [P(0, 0, { open: true }), P(wide, 0), P(wide * R(0.3, 0.7), H)],
    () => [P(0, 0, { open: true }), P(wide, 0), P(wide, H * R(0.4, 0.8)), P(0, H, { open: true })],
    () => [P(0, 0, { open: true }), P(wide * 0.8, 0), P(wide, H * 0.45), P(wide * 0.55, H), P(wide * 0.1, H * 0.8)],
  ][kind]().filter((c, i, L) => Math.hypot(c.p[0] - L[(i + 1) % L.length].p[0], c.p[1] - L[(i + 1) % L.length].p[1]) > 1e-3);
  const w = (a * Math.PI) / 180, u = [Math.cos(w), Math.sin(w), 0], o = [Math.round(R(-60, 60)) * 6, Math.round(R(-60, 60)) * 6, 0], v = [0, 0, 1], N = [u[1], -u[0], 0], step = deep / n;
  const shape = { make: 'extrude', as: 'wall', at: { o, u, v }, profile: { pts }, h: step, hollow: { t }, ...(n > 1 ? { repeat: { n, step: N.map((x) => x * step) } } : {}) };
  // the plan: s across the shell, d along it, both in inches
  const at = (s, d) => [(o[0] + u[0] * s + N[0] * d) / 6, (o[1] + u[1] * s + N[1] * d) / 6], S = [], on = Math.floor(rnd() * levels);
  for (let l = 0; l < levels; l++) {
    const s = blank(), put = (id, p, q, more = {}) => { const [x1, y1] = at(...p), [x2, y2] = at(...q); applyOp(s, stamp({ t: 'addWall', id, x1, y1, x2, y2, thick: 4.5, ...more })); }, e = rnd() < 0.5 ? 3 : R(3, 9), lo = kind === 4 ? wide * 0.1 : 0;
    // round the outside, right on the edge or a little in; then rooms; then one wall beside the house
    const c = [[lo + e, e], [wide - e, e], [wide - e, deep - e], [lo + e, deep - e]]; c.forEach((p, i) => put(`o${i}`, p, c[(i + 1) % 4], { thick: 6 }));
    for (let i = 0, k = 1 + Math.floor(rnd() * 6); i < k; i++) { if (rnd() < 0.5) { const d = R(0.1, 0.9) * deep; put(`i${i}`, [lo + e, d], [wide - e, d]); } else { const x = R(0.1, 0.9) * wide; put(`i${i}`, [Math.max(x, lo + e + 6), e], [Math.max(x, lo + e + 6), deep - e]); } }
    put('away', [-60, -120], [wide + 60, -120], { height: 72 }); if (rnd() < 0.5) applyOp(s, stamp({ t: 'addWin', id: 'w1', wall: 'o1', s: 4, width: 6, sill: 30, head: 80 }));
    s.clearH = each - 12; S.push(s);
  }
  applyOp(S[on], stamp({ t: 'addShape', id: 'sh', shape: { ...shape, at: { ...shape.at, o: [o[0], o[1], -on * each] } } }));
  S.forEach((s, i) => { s[HOUSE] = { levels: S.map((st, k) => ({ st, dz: (k - i) * each })).filter((_, k) => k !== i) }; });
  return { S, each, pts, wide, deep, H, t, kind, n, o, u, N, on };
}
// how deep a point of the outline's plane lies in the skin or beyond it: less than nothing in the room, by the plain distance to the nearest closed side
function measure(h) {
  const F = outlineOf({ pts: h.pts }), n = F.length, E = F.map((p, i) => ({ a: p, b: F[(i + 1) % n], open: !!h.pts[p.edge]?.open })), inside = (x, z) => { let c = false; for (const { a, b } of E) if ((a[1] > z) !== (b[1] > z) && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) c = !c; return c; };
  const far = (x, z, L) => { let m = Infinity; for (const { a, b } of L) { const dx = b[0] - a[0], dz = b[1] - a[1], k = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); m = Math.min(m, Math.hypot(x - a[0] - dx * k, z - a[1] - dz * k)); } return m; }, all = E;
  // beside an open edge that it leans over, the inner face of the skin runs on straight down to that edge: so that side is measured a little past its end
  const lean = (e, o, end) => { if (!o.open) return 0; const d = [e.b[0] - e.a[0], e.b[1] - e.a[1]], q = end ? [o.b[0] - o.a[0], o.b[1] - o.a[1]] : [o.a[0] - o.b[0], o.a[1] - o.b[1]], m = end ? [-d[0], -d[1]] : d, w = Math.acos(Math.max(-1, Math.min(1, (m[0] * q[0] + m[1] * q[1]) / (Math.hypot(...m) * Math.hypot(...q))))); return w > Math.PI / 2 + 1e-6 && w < 0.9 * Math.PI ? h.t * 4 : 0; };
  const shut = E.flatMap((e, i) => { if (e.open) return []; const l = Math.hypot(e.b[0] - e.a[0], e.b[1] - e.a[1]), x = [(e.b[0] - e.a[0]) / l, (e.b[1] - e.a[1]) / l], s0 = lean(e, E[(i + n - 1) % n], false), s1 = lean(e, E[(i + 1) % n], true); return [{ a: [e.a[0] - x[0] * s0, e.a[1] - x[1] * s0], b: [e.b[0] + x[0] * s1, e.b[1] + x[1] * s1] }]; });
  return { deepIn: (x, z) => (inside(x, z) || far(x, z, all) < 1e-3 ? h.t - far(x, z, shut) : h.t + far(x, z, all)), box: [Math.min(...F.map((p) => p[0])), Math.max(...F.map((p) => p[0]))] };
}
const flat = (h, p, z) => { const x = p[0] - h.o[0], y = p[1] - h.o[1]; return [x * h.u[0] + y * h.u[1], z, x * h.N[0] + y * h.N[1]]; };      // across, up, along
export function check(h, { broken = false, seed = 1 } = {}) {
  const M = measure(h), wrong = [], T = { walls: 0, points: 0, worst: 0 }; let q = seed; const rnd = () => (q = (q * 16807) % 2147483647) / 2147483647, over = ([x, , d]) => x > M.box[0] + 0.2 && x < M.box[1] - 0.2 && d > 0.2 && d < h.deep - 0.2;
  const look = (m, dz, what) => {      // points all over the surface of a solid, its corners too
    const one = (p) => { const f = flat(h, p, p[2] + dz); T.points++; if (!over(f) || f[1] < 0.2) return; const d = M.deepIn(f[0], f[1]); T.worst = Math.max(T.worst, d); if (d > 0.1) wrong.push(`out: ${what} by ${d.toFixed(2)} in`); };
    for (const p of m.v) one(p); for (const [i, j, k] of m.t) { const a = m.v[i], b = m.v[j], c = m.v[k]; for (let r = 0; r < 2; r++) { let x = rnd(), y = rnd(); if (x + y > 1) { x = 1 - x; y = 1 - y; } one([0, 1, 2].map((s) => a[s] + (b[s] - a[s]) * x + (c[s] - a[s]) * y)); } } if (m.t.length && !closed(m)) wrong.push(`open: ${what} is not closed`);
  }, has = (L, p) => L.some((m) => { let n = 0; for (const [i, j, k] of m.t) { const a = m.v[i], b = m.v[j], c = m.v[k], D = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); if (Math.abs(D) < 1e-9) continue; const u = ((p[0] - a[0]) * (c[1] - a[1]) - (p[1] - a[1]) * (c[0] - a[0])) / D, w = ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / D; if (u >= 0 && w >= 0 && u + w <= 1 && a[2] + (b[2] - a[2]) * u + (c[2] - a[2]) * w > p[2]) n++; } return n % 2 === 1; });
  // points inside what was drawn, most of them close under the skin: what the shell leaves of it has to hold them still
  const kept = (was, now, dz, what) => { let near = 0, any = 0; for (let r = 0; r < 4000 && (near < 60 || any < 40); r++) { const m = was[Math.floor(rnd() * was.length)], t = m.t[Math.floor(rnd() * m.t.length)]; let a = rnd(), b = rnd(); if (a + b > 1) { a = 1 - a; b = 1 - b; } const [A, B, C] = t.map((k) => m.v[k]), c = [0, 1, 2].map((k) => A[k] + (B[k] - A[k]) * a + (C[k] - A[k]) * b + (rnd() - 0.5) * 3), f = flat(h, c, c[2] + dz), out = f[0] < M.box[0] - 0.5 || f[0] > M.box[1] + 0.5 || f[2] < -0.5 || f[2] > h.deep + 0.5, d = out ? 0 : M.deepIn(f[0], f[1]); if (!out && !(over(f) && f[1] > 0 && d < -0.1)) continue; if (!out && d > -3 ? near++ > 60 : any++ > 40) continue; if (!has(was, c)) continue; T.points++; if (!has(now, c)) wrong.push(`${out ? 'away' : 'in'}: ${what}, ${f.map((x) => x.toFixed(2))}, ${d.toFixed(2)} in`); } };
  if (h.S.some((s) => shapesOf(s).wrong.length)) return { wrong: [`refused: ${h.S.flatMap((s) => shapesOf(s).wrong.map((x) => x.say))[0]}`], T };
  if (broken === 'greedy') { const s = h.S[h.on]; s.shapes = { sh: { ...s.shapes.sh, hollow: { t: h.t + 3 } } }; }
  h.S.forEach((s, i) => {
    const dz = i * h.each, A = analyze(s, {}), K = broken === true ? null : cutLevel(s, A.geo, s.clearH), B = builtLevel(A.geo, s.clearH, K?.fit); if (!B || B.say.length) { wrong.push(`walls not built: ${B?.say}`); return; } T.walls += A.geo.walls.size;
    const L = B.list.map((p) => (K ? K.wall(p.mesh, p.ids) : p.mesh)); for (const m of L) look(m, dz, `a wall on level ${i + 1}`);
    kept(B.list.map((p) => p.mesh), L, dz, `a piece of wall is gone on level ${i + 1}`);
    const F = footprint(A.geo); if (F.length) for (const [what, z0, z1] of [...(i ? [['slab', -12, 0]] : []), ...(i === h.S.length - 1 ? [['roof', s.clearH, s.clearH + 12]] : [])]) for (const m of (broken === true ? null : slabParts(s, F, z0, z1, what)) || slabMesh(F, z0, z1)) look(m, dz, what === 'slab' ? `the floor of level ${i + 1}` : 'the flat roof');
    if (F.length && i) { const was = slabMesh(F, -12, 0); kept(was, slabParts(s, F, -12, 0, 'slab') || was, dz, `a piece of the floor of level ${i + 1} is gone`); }
  });
  return { wrong, T };
}
export async function run(n = 300, seed = 7, o = {}) {
  let q = seed; const rnd = () => (q = (q * 16807) % 2147483647) / 2147483647, r = { houses: 0, good: 0, walls: 0, points: 0, levels: 0, worst: 0, wrong: {}, first: [], slowest: 0, bad: [] }, t0 = performance.now();
  for (let i = 0; i < n; i++) { const at = q, t = performance.now(); let w; try { const h = house(rnd); w = check(h, o); r.levels += h.S.length; r.walls += w.T.walls; r.points += w.T.points; r.worst = Math.max(r.worst, w.T.worst); if (w.wrong.length) r.bad.push([at, h.kind, h.S.length, Math.round(h.t), w.wrong[0], w.wrong.length]); } catch (e) { w = { wrong: [`stopped: ${e.message}`] }; r.first.push(e.stack); r.bad.push([at, w.wrong[0]]); } r.houses++; if (!w.wrong.length) r.good++; for (const k of new Set(w.wrong.map((x) => x.split(':')[0]))) r.wrong[k] = (r.wrong[k] || 0) + 1; r.slowest = Math.max(r.slowest, performance.now() - t); if (i % 10 === 9) await new Promise((f) => setTimeout(f)); }
  return { ...r, bad: r.bad.slice(0, 12), first: r.first.slice(0, 2), seconds: Math.round((performance.now() - t0) / 1000) };
}
