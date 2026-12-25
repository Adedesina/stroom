// slope.js: an outline that rises with every edge leaning in at a pitch, until the sides meet (2026-12-22). A hipped roof, a gable, a shed, a tent, a sloped
// heap of ground, a splayed base: the same thing. Nothing here knows which. Works for any outline, with inner courts, and a pitch of its own for each edge.
//
// The outline is moved in at the speed each edge asks for, and followed until nothing is left (a straight skeleton, weighted). Three things can happen on the
// way: an edge shrinks to nothing, an inward corner runs into an edge across from it and the outline parts in two, or an edge comes to the height where it takes another pitch. Where that happens, hips, valleys and
// ridges end. Lengths in inches; an outline is [[x, y]...]; heights go up in z.
import { areaOf, triangulate, closed, volume, simple } from './loft.js';

const dot = (a, b) => a[0] * b[0] + a[1] * b[1], cross = (a, b) => a[0] * b[1] - a[1] * b[0], sub = (a, b) => [a[0] - b[0], a[1] - b[1]], len = (a) => Math.hypot(a[0], a[1]);

// { nodes: [[x, y, z]...], faces, rings } or { say }. run(ring, i): how far edge i moves in for each inch it goes up (0: it stands upright, a gable end)
// or a list, [[height, run]...], for a side that changes its pitch on the way up: from each height on it goes in at the run beside it.
// faces: [{ e: which edge, step: which of its pitches, at: its number, ring: [node...], holes: [ring...], w: its run, d: along it, n: inwards, c: where its slope cuts the ground, set: it stands up
// in the middle of the roof }]
// Plans on a grid make many sides meet at one and the same moment. Where the order then matters and the plain run cannot tell it, the sides are let go at speeds a hair
// apart (a millionth, or more if that does not tell them apart), and every corner found is put back exactly where its own sides cross. What comes out is checked all the same.
const LET = [[0, 0], ...[1e-6, 1e-5, 1e-4, 1e-7, 1e-3].flatMap((off) => [1, 2, 3, 4].map((jog) => [jog, off]))];
// made(what was found): the solid of it. If that does not close, the next run is tried as well
export function slopes(outer, holes, run, made = (r) => r) {
  let first = null; for (const [jog, off] of LET) { const r = follow(outer, holes, run, jog, off); if (r.final) return r; const m = r.say ? r : made(r); if (!m.say) return m; first ||= m; } return first;
}
// how a side goes up, from the ground: [[height, run]...], without steps that change nothing
const steps = (g) => (Array.isArray(g) ? g : [[0, g]]).map(([z, w]) => [z, Math.max(0, w)]).reduce((L, q) => { const o = L.at(-1); if (o && q[0] <= o[0] + 1e-9) L.pop(); if (!L.length || Math.abs(L.at(-1)[1] - q[1]) > 1e-9) L.push(q); return L; }, []);
function follow(outer, holes, run, jog, off) {
  const rings = [outer, ...holes].map((r, k) => ((areaOf(r) > 0) === (k === 0) ? r : [...r].reverse())), size = Math.max(...outer.map((p) => len(sub(p, outer[0])))), EPS = size * 1e-7;
  if (!rings.every((r) => r.length > 2 && simple(areaOf(r) > 0 ? r : [...r].reverse()))) return { say: 'the outline crosses itself or has no area', final: true };
  if (rings.some((r, k) => k && (!holds(rings[0], r) || rings.some((o, j) => j !== k && ((j && holds(o, r)) || o.some((a, i) => r.some((c, q) => crosses(a, o[(i + 1) % o.length], c, r[(q + 1) % r.length])))))))) return { say: 'an inner court has to lie inside the outline, clear of the others', final: true };
  const nodes = [], E = [], node = (x, y, z) => { for (let i = nodes.length - 1; i >= 0; i--) { const n = nodes[i]; if (Math.abs(n[0] - x) < EPS * 20 && Math.abs(n[1] - y) < EPS * 20 && Math.abs(n[2] - z) < EPS * 20) return i; } return nodes.push([x, y, z]) - 1; };
  let loops = rings.map((r, k) => { const at = E.length, n = r.length; r.forEach((p, i) => { const q = r[(i + 1) % n], l = len(sub(q, p)), born = p.d && l < 1e-6, d = born ? p.d : [(q[0] - p[0]) / l, (q[1] - p[1]) / l], m = [-d[1], d[0]]; const g = steps(run(k, i, p, q)); E.push({ d, n: m, c: dot(m, p), c0: dot(m, p), w: g[0][1], later: g.slice(1), all: g.join(), a: node(p[0], p[1], 0), arcs: [], from: at + i, step: 0, lo: 0, hi: g[1]?.[0] ?? Infinity, born }); });
    r.forEach((_, i) => { E[at + i].b = E[at + (i + 1) % n].a; }); return r.map((p, i) => ({ l: at + (i + n - 1) % n, r: at + i, node: E[at + i].a, t: 0 })); });
  if (loops.some((L) => L.some((v) => Math.abs(cross(E[v.l].d, E[v.r].d)) < 1e-9 && E[v.l].all !== E[v.r].all))) return { say: 'two sides in one straight line have different slopes: there would be a gap between them. Give them the same, or put a corner between them', final: true };
  if (E.every((e) => e.w === 0 && !e.later.length)) return { say: 'at least one side has to lean in', final: true };
  E.forEach((e, i) => { e.w0 = e.w; e.j = jog ? 1 + off * (((i + 1) * 0.6180339887 * jog + jog * 0.37) % 1) : 1; e.w *= e.j; });
  // where a corner is at height t: the crossing of its two edges. Two edges in one line move as one; two that have met face to face stay
  const go = (v) => { const a = E[v.l], b = E[v.r], k = cross(a.n, b.n), s = nodes[v.node]; if (Math.abs(k) > 1e-7) return [(a.w * b.n[1] - b.w * a.n[1]) / k, (a.n[0] * b.w - b.n[0] * a.w) / k]; return dot(a.n, b.n) > 0 ? [a.n[0] * Math.min(a.w, b.w), a.n[1] * Math.min(a.w, b.w)] : null; };
  const pos = (v, t) => { const s = nodes[v.node], g = (v.go === undefined ? (v.go = go(v)) : v.go); return g ? [s[0] + g[0] * (t - s[2]), s[1] + g[1] * (t - s[2])] : [s[0], s[1]]; };
  const arc = (l, r, a, b) => { if (a !== b && l !== r) { E[l].arcs.push([a, b]); E[r].arcs.push([a, b]); } };      // a line with the same side on both its sides divides nothing
  let now = 0;
  // Two sides that have come into one line and move on at different speeds: the gentler slope carries on over the steeper one (or over an upright wall), which ends there, at this height
  const passed = (L) => {
    for (let i = 0; i < L.length && L.length > 2; i++) {
      const v = L[i], a = E[v.l], b = E[v.r]; if (Math.abs(cross(a.d, b.d)) > 1e-9 || dot(a.d, b.d) < 0 || Math.abs(a.w - b.w) < 1e-9) continue;
      const ahead = a.w > b.w, u = L[(i + (ahead ? 1 : L.length - 1)) % L.length], q = pos(u, now), p = pos(v, now), X = node(p[0], p[1], now), Y = node(q[0], q[1], now);
      arc(v.l, v.r, v.node, X); arc(u.l, u.r, u.node, Y); arc(v.l, v.r, X, Y);
      const w = ahead ? { l: v.l, r: u.r, node: Y } : { l: u.l, r: v.r, node: Y }; L = L.filter((x) => x !== u).map((x) => (x === v ? w : x)); i = -1;
    }
    return L;
  };
  // A side takes its next pitch at this height: a level line across it, and from there on it is a record of its own. c is where its slope would cut the ground: c0 with the speed
  // that was asked for, c with the one it was let go at
  const bent = (k) => {
    const e = E[k], [, w0] = e.later[0], w = w0 * e.j, k2 = E.push({ d: e.d, n: e.n, c: e.c + (e.w - w) * now, c0: e.c0 + (e.w0 - w0) * now, w, w0, j: e.j, later: e.later.slice(1), arcs: [], from: e.from, step: e.step + 1, set: e.set || e.w0 > 0, lo: e.hi, hi: e.later[1]?.[0] ?? Infinity }) - 1;
    loops = loops.map((L) => {
      if (!L.some((v) => v.r === k)) return L; const Q = L.map((v) => { if (v.l !== k && v.r !== k) return v; const p = pos(v, now), X = node(p[0], p[1], now); arc(v.l, v.r, v.node, X); return { l: v.l === k ? k2 : v.l, r: v.r === k ? k2 : v.r, node: X }; });
      Q.forEach((v, i) => { const u = Q[(i + 1) % Q.length]; if (v.r === k2 && u.node !== v.node) for (const x of [k, k2]) E[x].arcs.push([v.node, u.node]); }); return Q;
    });
  };
  for (let guard = 0; loops.length; guard++) {
    if (guard > E.length * 12 + 60) return { say: 'the sides could not be followed to where they meet' };
    loops = loops.filter((L) => { if (L.length > 2) return true; if (L.length === 2) arc(L[0].l, L[0].r, L[0].node, L[1].node); return false; }); if (!loops.length) break;
    let best = null; const take = (t, q) => { t = Math.max(t, now); if (!best || t < best.t - EPS || (t < best.t + EPS && q.kind < best.kind)) best = { t, ...q }; };
    for (const L of loops) L.forEach((v, i) => {
      const u = L[(i + 1) % L.length], e = E[v.r], at = (t) => dot(sub(pos(u, t), pos(v, t)), e.d), l0 = at(now), vel = at(now + 1) - l0;
      if (l0 < EPS * 4 && vel <= 1e-9) { if (!e.born || vel < -1e-9) take(now, { kind: 0, L, i }); } else if (vel < -1e-12) take(now - l0 / vel, { kind: 0, L, i });
      const a = E[v.l], b = E[v.r]; { const k = cross(a.d, b.d); if (k > 1e-9 || (k > -1e-9 && dot(a.d, b.d) < 0)) return; }      // only a corner that points inwards, or lies straight between two edges in one line, can run into something
      const g = go(v), p = pos(v, now); if (!g) return;
      for (const M of loops) M.forEach((x, j) => {
        const k = x.r; if (k === v.l || k === v.r) return; const f = E[k], gap = dot(f.n, p) - f.c - f.w * now, close = f.w - dot(f.n, g); if (gap < -EPS * 10 || close < 1e-9) return;
        const t = now + Math.max(0, gap) / close, X = pos(v, t), y = M[(j + 1) % M.length], s0 = dot(sub(X, pos(x, t)), f.d), s1 = dot(sub(pos(y, t), X), f.d); if (s0 > -EPS * 10 && s1 > -EPS * 10) take(t, { kind: s0 < EPS * 10 || s1 < EPS * 10 ? 2 : 1, L, i, M, j });      // a corner that meets a side at its very end waits for those that meet one in the middle
      });
    });
    const live = new Set(loops.flatMap((L) => L.map((v) => v.r))), turn = Math.min(...[...live].map((k) => E[k].later[0]?.[0] ?? Infinity));
    if (turn < Infinity && (!best || turn < best.t - EPS)) { now = Math.max(now, turn); for (const k of live) if (E[k].later.length && E[k].later[0][0] < now + EPS) bent(k); loops = loops.map(passed); continue; }
    if (!best || !Number.isFinite(best.t)) return loops.some((L) => L.every((v) => !E[v.l].w0)) ? { say: 'one part of it has upright sides all round, so no slope reaches over it: give one of those sides a slope', final: true } : { say: 'the sides never meet: give more of them a slope' };
    now = best.t; const { L, i } = best, v = L[i];
    if (best.kind === 0) {
      const u = L[(i + 1) % L.length], p = pos(v, now), q = pos(u, now), X = node((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, now); arc(v.l, v.r, v.node, X); arc(u.l, u.r, u.node, X);
      const w = { l: v.l, r: u.r, node: X }, rest = L.filter((x) => x !== v && x !== u); loops = loops.map((q2) => (q2 === L ? [w, ...rotate(L, i + 2).filter((x) => rest.includes(x))] : q2));
    } else {
      const { M, j } = best, k = M[j].r, p = pos(v, now), X = node(p[0], p[1], now); arc(v.l, v.r, v.node, X); const v1 = { l: v.l, r: k, node: X }, v2 = { l: k, r: v.r, node: X };
      if (M === L) { const R = rotate(L, i + 1).slice(0, -1), c = R.indexOf(M[j]); loops = [...loops.filter((q) => q !== L), [v2, ...R.slice(0, c + 1)], [v1, ...R.slice(c + 1)]]; }      // it parts in two
      else loops = [...loops.filter((q) => q !== L && q !== M), [v1, ...rotate(M, j + 1), v2, ...rotate(L, i + 1).slice(0, -1)]];      // an inner court's edge opens into the outer one
    }
    loops = loops.map(passed);
  }
  return sides(nodes, E, rings, jog ? size * off * 10 : EPS * 20, EPS);
}
const crosses = (a, b, c, d) => { const k = (p, q, r) => cross(sub(q, p), sub(r, p)); return k(a, b, c) * k(a, b, d) < 0 && k(c, d, a) * k(c, d, b) < 0; };
// does outline P go round Q? Asked at the middle of a side of Q that does not lie on P
const holds = (P, Q) => { let best = null; Q.forEach((a, i) => { const b = Q[(i + 1) % Q.length], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], d = Math.min(...P.map((p, j) => { const q = P[(j + 1) % P.length], v = sub(q, p), t = Math.max(0, Math.min(1, dot(sub(m, p), v) / (dot(v, v) || 1))); return len([m[0] - p[0] - v[0] * t, m[1] - p[1] - v[1] * t]); })); if (!best || d > best.d) best = { d, m }; }); const [x, y] = best.m; let odd = false; P.forEach((p, j) => { const q = P[(j + 1) % P.length]; if ((p[1] > y) !== (q[1] > y) && x < ((q[0] - p[0]) * (y - p[1])) / (q[1] - p[1]) + p[0]) odd = !odd; }); return odd; };
// does a face cross itself? Asked at one size, whatever its own: a face the size of a stamp is a face too
const sound = (R) => { const x = R.map((p) => p[0]), y = R.map((p) => p[1]), a = Math.min(...x), b = Math.min(...y), k = 1000 / Math.max(Math.max(...x) - a, Math.max(...y) - b); return simple(R.map((p) => [(p[0] - a) * k, (p[1] - b) * k])); };
// From the lines each side left behind to its faces: { nodes, faces, rings }, or { say } if anything about it is not exact
function sides(nodes, E, rings, near, EPS) {
  const N = [], to = nodes.map((p) => { let k = N.findIndex((q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < near); if (k < 0) k = N.push([...p]) - 1; return k; }), start = new Set(E.filter((e) => !e.step).map((e) => to[e.a])), of = N.map(() => new Set());
  const lines = E.map((e, i) => [...(e.step ? [] : [[e.a, e.b]]), ...e.arcs].map(([a, b]) => [to[a], to[b]]).filter(([a, b]) => { if (a === b) return false; of[a].add(i); of[b].add(i); return true; }));
  // each corner exactly where its sides cross: the smallest move that puts it on all of them
  N.forEach((p, k) => { if (start.has(k)) return; for (let r = 0; r < 3; r++) { const A = [[1e-9, 0, 0], [0, 1e-9, 0], [0, 0, 1e-9]], B = [0, 0, 0]; for (const i of of[k]) { const e = E[i], q = [e.n[0], e.n[1], -e.w0], g = e.c0 - dot(e.n, p) + e.w0 * p[2]; for (let x = 0; x < 3; x++) { B[x] += q[x] * g; for (let y = 0; y < 3; y++) A[x][y] += q[x] * q[y]; } } const m = solve(A, B); if (!m || Math.hypot(...m) > near * 4) return; for (let x = 0; x < 3; x++) p[x] += m[x]; } });
  const between = (a, b) => { const p = N[a], d = [0, 1, 2].map((x) => N[b][x] - p[x]), l = Math.hypot(...d), on = []; N.forEach((q, k) => { if (k === a || k === b) return; const u = [0, 1, 2].map((x) => q[x] - p[x]), t = (u[0] * d[0] + u[1] * d[1] + u[2] * d[2]) / l; if (t > 0 && t < l && Math.hypot(...u.map((x, y) => x - (d[y] * t) / l)) < EPS * 30) on.push([t, k]); }); return [a, ...on.sort((x, y) => x[0] - y[0]).map((x) => x[1]), b]; };
  const faces = [], bad = { say: 'the sides could not be closed' }; let sum = 0;
  for (const [i, e] of E.entries()) {
    const seg = new Map(); for (const [a, b] of lines[i]) { const c = between(a, b); for (let k = 0; k + 1 < c.length; k++) { const q = c[k] < c[k + 1] ? `${c[k]},${c[k + 1]}` : `${c[k + 1]},${c[k]}`; if (seg.has(q)) seg.delete(q); else seg.set(q, [c[k], c[k + 1]]); } }      // a line gone over twice is no edge of it
    const at = new Map(); for (const [q, [a, b]] of seg) for (const [x, y] of [[a, b], [b, a]]) at.set(x, [...(at.get(x) || []), [y, q]]); if ([...at.values()].some((x) => x.length % 2)) return bad;
    const used = new Set(), rings = [], flat = (q) => (e.w0 > 0 ? N[q] : [dot(N[q], e.d), N[q][2]]);
    for (const [q0, [a0]] of seg) { if (used.has(q0)) continue; const way = [a0]; for (let on = a0; ;) {
      const n = at.get(on).find(([, q]) => !used.has(q)); if (!n) break; used.add(n[1]); on = n[0]; const k = way.indexOf(on);
      if (k < 0) { way.push(on); continue; } let ring = way.splice(k); way.push(on); const A = areaOf(ring.map(flat)); if (Math.abs(A) < (EPS * 20) ** 2) return bad; if (A < 0) ring = ring.reverse();
      if (ring.some((q) => N[q][2] < e.lo - EPS * 100 || N[q][2] > e.hi + EPS * 100 || Math.abs(dot(e.n, N[q]) - e.c0 - e.w0 * N[q][2]) > EPS * 100) || !sound(ring.map(flat))) return { say: 'a side does not come out flat' }; rings.push({ ring, P: ring.map(flat), A: Math.abs(A) });
    } }
    // a court with upright sides may stand in the middle of a slope: that slope has a hole
    for (const q of rings) { q.in = rings.filter((o) => o !== q && o.A > q.A && holds(o.P, q.P)).sort((a, b) => a.A - b.A); q.f = { e: e.from, step: e.step, set: e.set, at: i, ring: q.ring, w: e.w0, d: e.d, n: e.n, c: e.c0, holes: [] }; }
    for (const q of rings) { const no = q.in.length % 2; if (no) q.in[0].f.holes.push([...q.ring].reverse()); else faces.push(q.f); if (e.w0 > 0) sum += no ? -q.A : q.A; }
  }
  // together the slopes cover the outline once, no more and no less
  const want = rings.reduce((a, r) => a + areaOf(r), 0); if (Math.abs(sum - want) > want * 1e-5) return { say: 'the slopes do not cover the outline once' };
  return { nodes: N, faces, rings: rings.map((r, k) => { const o = rings.slice(0, k).reduce((a, x) => a + x.length, 0); return r.map((_, i) => to[E[o + i].a]); }) };
}
function solve(A, B) { const M = A.map((r, i) => [...r, B[i]]); for (let c = 0; c < 3; c++) { let p = c; for (let r = c + 1; r < 3; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r; if (Math.abs(M[p][c]) < 1e-14) return null; [M[c], M[p]] = [M[p], M[c]]; for (let r = 0; r < 3; r++) if (r !== c) { const f = M[r][c] / M[c][c]; for (let k = c; k < 4; k++) M[r][k] -= f * M[c][k]; } } return M.map((r, i) => r[3] / r[i]); }
const rotate = (L, n) => { const k = n % L.length; return [...L.slice(k), ...L.slice(0, k)]; };

// The solid. pitch: rise in 12, one number or (ring, edge) => number, null for an upright side, or [[height, pitch]...] for one that changes on its way up. thick: only a
// sheet that thick, measured straight up (a roof); without it the whole body under the slopes. { v, t, sides } like loft.js, or { say }. A triangle's surface s: 10 + n is the
// top of side n and 1e5 more its underside, sides[n] = { e, step }: which edge of the outlines, counted through them all, and which of its pitches. From 2e5 on, a rim
export function sloped(outer, { holes = [], pitch = 6, thick = 0, walls = null } = {}) {
  const W = (y) => (y == null ? 0 : 12 / Math.max(0.01, y)), P = (k, i, p, q) => { const x = typeof pitch === 'function' ? pitch(k, i, p, q) : pitch; return Array.isArray(x) ? x.map(([z, y]) => [z, W(y)]) : W(x); }; return slopes(outer, holes, P, (S) => solid(S, thick, walls));
}
function solid(S, thick, walls) {
  const up = [], stand = [], sides = {}, lone = []; for (const f of S.faces) {
    const flat = (i) => (f.w > 0 ? [S.nodes[i][0], S.nodes[i][1], i] : [dot(S.nodes[i], f.d), S.nodes[i][2], i]), T = triangulate(f.ring.map(flat), f.holes.map((h) => h.map(flat)))?.filter(([a, b, c]) => a !== b && b !== c && c !== a); if (!T) return { say: 'a side could not be closed' };
    sides[f.at] = { e: f.e, step: f.step }; for (const t of T) { t.s = 10 + f.at; (f.w > 0 ? up : stand).push(t); } if (thick && f.w === 0) for (const q of f.set ? [f] : beyond(S, f, walls)) lone.push(q === f ? [f, T] : [q, triangulate(q.ring.map((i) => [dot(S.nodes[i], q.d), S.nodes[i][2], i]))]);
  }
  let m; if (!thick) { const flat = S.rings.map((r) => r.filter((i, k) => i !== r[(k + 1) % r.length]).map((i) => [S.nodes[i][0], S.nodes[i][1], i])), lo = triangulate(flat[0], flat.slice(1)); if (!lo) return { say: 'its underside could not be closed' }; m = { v: S.nodes, t: [...up, ...stand, ...lo.map((t) => Object.assign([t[0], t[2], t[1]], { s: 0 }))] }; }
  else {
    const n = S.nodes.length, v = [...S.nodes, ...S.nodes.map(([x, y, z]) => [x, y, z + thick])], t = [...up.map((q) => Object.assign(q.map((i) => i + n), { s: q.s })), ...up.map((q) => Object.assign([q[0], q[2], q[1]], { s: q.s + 1e5 }))];
    t.push(...rims(up, S.nodes, n));
    // where a side stands up in the middle of a roof, or past the end of its own edge, no wall can close it: it is closed by a panel as thick as the roof, fitted under the slopes beside it
    for (const [f, T] of lone) { const Q = T?.length && panel(S, f, T, thick); if (!Q) continue; const at = v.length; v.push(...Q.v); t.push(...Q.t.map((q) => Object.assign(q.map((i) => i + at), { s: q.s }))); }
    m = { v, t };
  }
  if (!closed(m)) return { say: 'the shape is not closed' }; const V = volume(m); if (Math.abs(V) < 1e-6) return { say: 'it has no volume' }; return V < 0 ? { v: m.v, t: m.t.map((q) => Object.assign([q[0], q[2], q[1]], { s: q.s })), sides } : { ...m, sides };
}
// the open edges of a set of triangles, in the direction they have there
function rimOf(T) { const open = new Map(); for (const q of T) for (let i = 0; i < 3; i++) { const a = q[i], b = q[(i + 1) % 3], r = `${b},${a}`; if (open.has(r)) open.delete(r); else open.set(`${a},${b}`, [a, b]); } return [...open.values()]; }
// The parts of an upright face past the ends of the edge it stands on. At an inner corner its plane goes on over the roof next to it, and there is no wall under it there. Each part is a
// face with a cut end. walls: the outlines without their eaves, so that a part begins in line with the wall next to it. near: which side of the roof lies along a line that was cut, or the plane it was cut at
function beyond(S, f, walls) {
  let e = f.e; const r = S.rings.find((q) => (e < q.length ? true : ((e -= q.length), false))), w = walls?.[S.rings.indexOf(r)], s = [...[r[e], r[(e + 1) % r.length]].map((i) => S.nodes[i]), ...(w ? [w[e], w[(e + 1) % w.length]] : [])].map((q) => dot(q, f.d)), lo = Math.min(...s), hi = Math.max(...s), out = []; if (f.holes.length) return out;
  const x = (i) => dot(S.nodes[i], f.d), side = besides(S, f);
  for (const [at, k] of [[lo, -1], [hi, 1]]) {
    const off = (i) => { const q = (x(i) - at) * k; return Math.abs(q) < 1e-3 ? 0 : q; }; if (!f.ring.some((i) => off(i) > 0.05)) continue; const end = { n: [f.d[0], f.d[1], 0], c: at }, L = [], cuts = [];
    f.ring.forEach((a, i) => { const b = f.ring[(i + 1) % f.ring.length], p = off(a), q = off(b), g = side(a, b); L.push([a, g]); if (p * q < 0) { const t = p / (p - q); S.nodes.push(S.nodes[a].map((v, j) => v + (S.nodes[b][j] - v) * t)); L.push([S.nodes.length - 1, g]); } });
    // where it goes over the line and where it comes back, from below: every two of them in a row are joined
    const n = L.length, runs = []; for (let i = 0; i < n; i++) if (off(L[i][0]) === 0 && off(L[(i + 1) % n][0]) > 0) { const run = [L[i]]; let j = (i + 1) % n; while (off(L[j][0]) > 0) { run.push(L[j]); j = (j + 1) % n; } run.push([L[j][0], null]); runs.push(run); }
    runs.forEach((run, i) => [run[0], run.at(-1)].forEach(([q], j) => cuts.push({ i, j, z: S.nodes[q][2] }))); cuts.sort((a, b) => a.z - b.z || a.i - b.i); const mate = new Map(); for (let i = 0; i + 1 < cuts.length; i += 2) { mate.set(cuts[i], cuts[i + 1]); mate.set(cuts[i + 1], cuts[i]); }
    const used = new Set(); for (let i = 0; i < runs.length; i++) { if (used.has(i)) continue; const way = []; let on = i, ok = true; while (!used.has(on)) { used.add(on); way.push(...runs[on].slice(0, -1), [runs[on].at(-1)[0], end]); const m = mate.get(cuts.find((c) => c.i === on && c.j === 1)); if (!m || m.j) { ok = false; break; } on = m.i; }
      if (!ok || on !== i) continue; const W = way.filter((q, h) => q[0] !== way[(h + 1) % way.length][0]); if (W.length > 2 && Math.abs(areaOf(W.map(([q]) => [x(q), S.nodes[q][2]]))) > 1e-3) out.push({ ...f, ring: W.map((q) => q[0]), holes: [], near: new Map(W.map(([q, g], h) => [`${q},${W[(h + 1) % W.length][0]}`, g])) }); }
  }
  return out;
}
// what lies on the other side of each edge of a face
const besides = (S, f) => { const next = new Map(); for (const g of S.faces) if (g !== f) for (const r of [g.ring, ...g.holes]) r.forEach((a, i) => next.set(`${r[(i + 1) % r.length]},${a}`, g)); return (a, b) => f.near?.get(`${a},${b}`) ?? next.get(`${a},${b}`); };
// An upright face, made t thick inwards. Each of its corners goes in along the two sides that meet there, so that the panel ends on their undersides. It gets thinner where there is no room for it, and at the
// last it is a straight sheet a 32nd as thick (1/4 in for 8), which the thickness of the roof hides: a hole is never left
function panel(S, f, T, thick) {
  const next = besides(S, f), of = (a, b) => { const g = next(a, b); return g && !g.ring ? g : !g || g.e === f.e ? { n: [0, 0, 1], c: S.nodes[a][2] } : { n: [g.n[0], g.n[1], -g.w], c: g.c }; }, d3 = (n, p) => n[0] * p[0] + n[1] * p[1] + n[2] * p[2];
  // how high the slopes are over a point of the plan
  const over = ([x, y]) => { let z = -Infinity; for (const g of S.faces) if (g.w > 0 && holds(g.ring.map((i) => S.nodes[i]), [[x, y], [x, y]])) z = Math.max(z, (g.n[0] * x + g.n[1] * y - g.c) / g.w); return z; };
  for (let t = thick, go = 0; go < 7; go++, t /= 2) {
    const last = go === 6; if (last) t = thick / 32;
    const to = new Map(); let ok = true; for (const r of [f.ring, ...f.holes]) r.forEach((q, i) => {
      const p = S.nodes[q], A = [{ n: [f.n[0], f.n[1], 0], c: f.c + t }, of(r[(i + r.length - 1) % r.length], q), of(q, r[(i + 1) % r.length])], X = solve3(A) || solve3([A[0], A[1], { n: [f.d[0], f.d[1], 0], c: dot(f.d, p) }]) || [p[0] + f.n[0] * t, p[1] + f.n[1] * t, p[2]]; if (last) { to.set(q, [p[0] + f.n[0] * t, p[1] + f.n[1] * t, p[2]]); return; } to.set(q, X); if (Math.hypot(...X.map((x, k) => x - p[k])) > t * 20) ok = false;
    });
    if (!ok) continue; const Q = f.ring.map((q) => to.get(q)), flat = Q.map((p) => [dot(p, f.d), p[2]]); if (!last && (areaOf(flat) <= 0 || !sound(flat))) continue; const mid = Q.reduce((s, p) => s.map((x, k) => x + p[k] / Q.length), [0, 0, 0]);
    if (!last && Q.some((p) => { const q = p.map((x, k) => x + (mid[k] - x) * 1e-3); return q[2] > over(q) + 1e-3; })) continue;
    const ids = [...to.keys()], at = new Map(ids.map((q, i) => [q, i])), n = ids.length, s = T[0].s, quads = rimOf(T).flatMap(([a, b]) => { const i = at.get(a), j = at.get(b); return [[j, i, i + n], [j, i + n, j + n]]; });
    return { v: [...ids.map((q) => [...S.nodes[q]]), ...ids.map((q) => to.get(q))], t: [...T.map((q) => Object.assign(q.map((i) => at.get(i)), { s })), ...[...T.map((q) => [at.get(q[0]) + n, at.get(q[2]) + n, at.get(q[1]) + n]), ...quads].map((q) => Object.assign(q, { s: s + 1e5 }))] };
  }
  return null;
}
const solve3 = (P) => { const n = P.map((q) => { const l = Math.hypot(...q.n); return { n: q.n.map((x) => x / l), c: q.c / l }; }), [a, b, c] = n.map((q) => q.n), det = a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]); return Math.abs(det) < 1e-6 ? null : solve(n.map((q) => q.n), n.map((q) => q.c)); };

// How far each edge of an outline can go out, if it was to go d[i] and some of them may go less: where an edge between two others would shrink to nothing, those two stop short of that. null: that does not help
function roomy(P, d, may) {
  if (areaOf(P) < 0) return null; const n = P.length, way = P.map((a, i) => { if (a.d) return a.d; const b = P[(i + 1) % n], l = len(sub(b, a)); return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; }), D = [...d], at = (i, D) => { const h = (i + n - 1) % n, a = [way[h][1], -way[h][0]], b = [way[i][1], -way[i][0]], c = cross(a, b), p = P[i]; return Math.abs(c) < 1e-6 ? [p[0] + b[0] * D[i], p[1] + b[1] * D[i]] : [p[0] + (D[h] * b[1] - D[i] * a[1]) / c, p[1] + (D[i] * a[0] - D[h] * b[0]) / c]; }, long = (i, D) => dot(sub(at((i + 1) % n, D), at(i, D)), way[i]);
  for (let go = 0; go < 24; go++) {
    let i = -1, least = 0; for (let k = 0; k < n; k++) { const l = long(k, D), no = P[k].d ? l < -1e-6 : l <= 1e-9; if (no && (i < 0 || l < least)) { i = k; least = l; } } if (i < 0) return D;
    // the two beside it; if that is not enough (beside a slanting wall), that edge as well
    let L, l0; const room = P[i].d ? 0 : 0.25, fits = (K) => { L = K.map((k) => (k + n) % n).filter((k) => may[k] && D[k] > 0); l0 = long(i, D.map((x, k) => (L.includes(k) ? 0 : x))); return L.length && (l0 > room || (P[i].d && l0 >= -1e-9)); }; if (!fits([i - 1, i + 1]) && !fits([i - 1, i, i + 1])) return null; const f = Math.max(0, Math.min(1, (l0 - room) / (l0 - least))); for (const k of L) D[k] *= f;
  }
  return null;
}
// An outline moved out by d, corners kept sharp: one distance, or one for each edge of it. null where it would run into itself
export function outward(P, d) {
  const turned = areaOf(P) < 0, p = turned ? round(P) : P, n = p.length, D = Array.isArray(d) ? (turned ? p.map((_, i) => d[(2 * n - 2 - i) % n]) : d) : p.map(() => d), N = p.map((a, i) => { const b = p[(i + 1) % n], l = len(sub(b, a)); return a.d ? [a.d[1], -a.d[0]] : [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; });
  const q = p.map((v, i) => {
    const h = (i + n - 1) % n, a = N[h], b = N[i], k = 1 + dot(a, b); if (k < 0.1) return null; if (Math.abs(D[h] - D[i]) < 1e-9) return [v[0] + ((a[0] + b[0]) * D[i]) / k, v[1] + ((a[1] + b[1]) * D[i]) / k];
    const c = cross(a, b); return Math.abs(c) < 1e-6 ? null : [v[0] + (D[h] * b[1] - D[i] * a[1]) / c, v[1] + (D[i] * a[0] - D[h] * b[0]) / c];
  });
  q.forEach((v, i) => { if (v && p[i].d) v.d = p[i].d; }); return q.every(Boolean) && simple(q) && q.every((v, i) => (v.d ? dot(sub(q[(i + 1) % n], v), v.d) > -1e-6 : dot(sub(q[(i + 1) % n], v), sub(p[(i + 1) % n], p[i])) > 0)) ? q : null;
}
// an outline the other way round. A side without length knows its way (below, returns), and that turns too
const round = (P) => { const n = P.length; return P.map((_, i) => { const q = [...P[n - 1 - i]], d = P[(2 * n - 2 - i) % n].d; if (d) q.d = [-d[0], -d[1]]; return q; }); };

// ---------- one side of a roof, as it was asked for (docs/geometry/ROOFS.md, 1.1) ----------
// slope.by[key] is a pitch, null (upright), or { p: a pitch, null or [[height over the plate, pitch or null]...] (a height alone: from there on at the main pitch), over: its own overhang }. key: the edge of the outline, or '2:3' for edge 3 of
// the second inner court. What is left out follows the main pitch and the main eaves.
// meets: true: this side has no wall of its own, it runs into another roof or against a wall (roofs.js). It stands up and has no overhang unless it says otherwise. That it meets is a matter of the
// walls and not of its slope, so changing its pitch never takes it away (withSide).
// Where one straight side stands up over a part of its length and slopes over the next, the part that stands up is a gable over a part of the wall. Such a gable needs a slope of its own at that
// end, which runs back from the wall to the valley. It has no length on the outline: it begins at the point where the two parts meet, and grows from there. Its key is that of the upright part with
// '+' (where that part ends, the way it was drawn) or '-' (where it begins), and it can have a pitch of its own like any side. R: [{ p, edge, tag }...] as solids.js has them -> the same, with those sides in it
// Where both parts stand up and one reaches further out than the other, the step between them is an upright side without length too: key '='.
export function returns(slope, R) {
  return R.map((r, h) => {
    const n = r.p.length, up = r.edge.map((e) => sideOf(slope, sideKey(h, e)).p[0][1] == null); if (!up.some((x) => x) || up.every((x) => x)) return r;
    const dir = r.p.map((a, i) => { const b = r.p[(i + 1) % n], l = len(sub(b, a)); return [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; }), k = r.edge.findIndex((e, i) => e !== r.edge[(i + 1) % n]), most = Math.max(...r.edge) + 1, along = k >= 0 && (r.edge[k] + 1) % most === r.edge[(k + 1) % n], out = { ...r, p: [], edge: [], tag: [] }; let some = false;
    r.p.forEach((a, i) => {
      const j = (i + n - 1) % n, u = dir[j], v = dir[i]; if (up[i] !== up[j] && r.edge[i] !== r.edge[j] && Math.abs(cross(u, v)) < 1e-6 && dot(u, v) > 0) { const q = [a[0], a[1]], g = up[j] ? j : i, edge = `${r.edge[g]}${(g === j) === along ? '+' : '-'}`; q.d = g === j ? [-v[1], v[0]] : [v[1], -v[0]]; out.p.push(q); out.edge.push(edge); out.tag?.push(edge); some = true; }
      else if (up[i] && up[j] && r.edge[i] !== r.edge[j] && Math.abs(cross(u, v)) < 1e-6 && dot(u, v) > 0) { const s = (Math.abs(sideOf(slope, sideKey(h, r.edge[i])).over) - Math.abs(sideOf(slope, sideKey(h, r.edge[j])).over)) * (h ? -1 : 1); if (Math.abs(s) > 1e-9) { const q = [a[0], a[1]], edge = `${r.edge[i]}=`; q.d = s > 0 ? [v[1], -v[0]] : [-v[1], v[0]]; out.p.push(q); out.edge.push(edge); out.tag?.push(edge); some = true; } }
      out.p.push(a); out.edge.push(r.edge[i]); out.tag?.push(r.tag?.[i]);
    }); return some ? out : r;
  });
}
export const sideKey = (ring, edge) => (ring ? `${ring}:${edge}` : `${edge}`);
// { p: [[height, pitch or null]...] without steps that change nothing, over: how far it reaches past the wall, own: is that its own number, eave: how high its eave is over the plate (null: it
// has none), rises: [[height, pitch]...] from the eave up }. The slope passes over the wall at the height it starts at, so its eave lies lower the further it reaches; and a steeper side
// reaches less far, so that all eaves are level
export function sideOf(slope, key) {
  if (`${key}`.endsWith('=')) return { p: [[0, null]], over: 0, own: true, eave: null, rises: [] };
  // Pitch 0: the whole roof lies level, so a side that says nothing of its own leans no way. Less than 0: it falls in from its wall, and has no eave
  const { by, over = 0, rake } = slope, pitch = slope.pitch || null, x = by && Object.hasOwn(by, key) ? by[key] : undefined, o = x && typeof x === 'object' ? x : { p: x }, p = (Array.isArray(o.p) ? o.p : [[0, o.p === undefined ? (o.meets ? null : pitch) : o.p]]).reduce((L, [z, q = pitch]) => (L.length && (L.at(-1)[1] ?? null) === (q ?? null) ? L : [...L, [z, q ?? null]]), []);
  const f = p.findIndex((q) => q[1] != null), own = o.over != null, out = own ? o.over : o.meets ? 0 : p[0][1] == null ? (pitch ? rake : null) ?? over : pitch ? over * Math.abs(pitch / p[0][1]) : over; if (f < 0 || p[f][1] < 0) return { p, over: out, own, eave: null, rises: [], ...(f < 0 ? {} : { inn: true }), ...(o.meets ? { meets: true } : {}) };
  const eave = p[f][0] - (out * p[f][1]) / 12; return { p, over: out, own, eave, rises: [[eave, p[f][1]], ...p.slice(f + 1)], ...(o.meets ? { meets: true } : {}) };
}
// the same, written as short as it goes: what to put in slope.by, or undefined where it is as the rest of the roof
export function sideFrom(p, over = null) { const one = p.length === 1 && !p[0][0] ? p[0][1] : p; return over == null ? (Array.isArray(one) ? { p: one } : one) : { p: one, over }; }
export function withSide(slope, key, v) { const { by, ...rest } = slope, { [key]: _, ...b } = by || {}; if (_?.meets) { const { meets, ...o } = v && typeof v === 'object' ? v : { p: v === undefined ? rest.pitch : v }; b[key] = o.p === null && o.over == null ? { meets: true } : { ...o, meets: true }; } else if (v !== undefined) b[key] = v; return Object.keys(b).length ? { ...rest, by: b } : rest; }
// ---------- a flat roof ----------
// The parapet of a side: { h, t }, or null where there is none. What a side says goes before what the whole roof says (parapet.js)
export function paraOf(slope, key) { const q = slope.by?.[key]?.para ?? slope.para; return q && q.h > 0 ? q : null; }
// one side set otherwise, all else it says kept. What is undefined is taken out of it
export function withOwn(slope, key, set) { const { by, ...rest } = slope, was = by?.[key], v = { ...(was && typeof was === 'object' ? was : was === undefined ? {} : { p: was }), ...set }, b = { ...(by || {}) }; for (const k of Object.keys(v)) if (v[k] === undefined) delete v[k]; if (Object.keys(v).length) b[key] = v; else delete b[key]; return Object.keys(b).length ? { ...rest, by: b } : rest; }
export const withPara = (slope, key, para) => withOwn(slope, key, { para });
// The whole roof laid level: no side keeps a slope of its own. Which ones stood up stays written, for when it slopes again
export function leveled(slope) { let s = { ...slope, pitch: 0 }; for (const [k, v] of Object.entries(slope.by || {})) { const p = v && typeof v === 'object' ? v.p : v, z = Array.isArray(p) ? p[0] : null; if (p != null) s = withOwn(s, k, { p: z && z[0] ? (z[1] === null ? [[z[0], null]] : [[z[0]]]) : z && z[1] === null ? null : undefined }); } return s; }
// A flat roof falls to one side at a time. key: that side, p: how steep (0 or null: none, it lies level)
export function fallTo(slope, key, p) { const s = leveled(slope); return p ? withOwn(s, key, { p }) : s; }
// the side a flat roof falls to: { key, p }, or null: it is dead level
export function fallOf(slope) { if (slope.pitch) return null; for (const [key, v] of Object.entries(slope.by || {})) { const S = sideOf(slope, key), q = S.p.find((x) => x[1] != null); if (q) return { key, p: q[1] }; } return null; }
// what is wrong with a side as it was written, or null
export function sideSay(v) {
  const num = Number.isFinite, ok = (x) => x == null || (num(x) && x !== 0 && Math.abs(x) <= 1200); if (v === 0 || v?.p === 0) return 'only a whole roof can lie level: set its pitch to 0 with no side picked'; if (v == null || typeof v !== 'object') return ok(v) ? null : 'one edge has a pitch it cannot have';
  if (Array.isArray(v)) return 'one edge has a slope that cannot be read'; if (v.meets != null && v.meets !== true) return 'one edge has a slope that cannot be read'; if (v.over != null && !(num(v.over) && v.over >= 0)) return 'the eaves and the thickness cannot be less than nothing'; if (!Array.isArray(v.p)) return ok(v.p) ? null : 'one edge has a pitch it cannot have';
  if (!v.p.length || v.p.some((q) => !Array.isArray(q) || !num(q[0]) || Math.abs(q[0]) > 1e5 || !ok(q[1]))) return 'one edge has a pitch it cannot have'; return v.p.every((q, i) => !i || q[0] > v.p[i - 1][0]) ? null : 'on one side the slope changes at heights that do not go up';
}
// The outlines of a roof with its eaves, and how each edge goes up from the lowest of them: { L: [outline...], z: how high that is, up(ring, edge) }, or { say }. R: [{ p: [[x, y]...], edge: [number...] }...],
// the first one round the way areaOf counts, the inner courts the other way
export function eaved(slope, R, lies = false) {
  const S = R.map((r, h) => r.edge.map((e) => sideOf(slope, sideKey(h, e))));
  // a gable over a part of a straight wall reaches out at least as far as the eave beside it
  R.forEach((r, h) => { const n = r.p.length; r.p.forEach((p, i) => { if (!p.d || `${r.edge[i]}`.endsWith('=')) return; const a = (i + n - 1) % n, b = (i + 1) % n, g = `${r.edge[i]}`.slice(0, -1) === `${r.edge[a]}` && S[h][a].p[0][1] == null ? a : b, s = S[h][g], o = S[h][g === a ? b : a].over; if (s.eave == null && s.over < o) S[h][g] = { ...s, over: o }; }); });
  // Between two walls that stand close together there is no room for the eaves of both: there they reach only as far as they can, and sit higher for it
  const D = roomy(R[0].p, S[0].map((s) => s.over), S[0].map((s) => s.eave != null || !s.own)), short = !!D && D.some((x, i) => Math.abs(x - S[0][i].over) > 1e-9); if (short) S[0] = S[0].map((s, i) => { if (D[i] === s.over) return s; if (s.eave == null) return { ...s, over: D[i] }; const [[a, p], ...more] = s.rises, eave = a + ((s.over - D[i]) * p) / 12; return { ...s, over: D[i], eave, rises: [[eave, p], ...more] }; });
  const z = Math.min(...S.flat().filter((s) => s.eave != null).map((s) => s.eave)); if (!Number.isFinite(z) && !lies) return { say: 'at least one side has to lean in' };
  const L = []; for (const [h, r] of R.entries()) { const d = S[h].map((s) => s.over); if (d.every((x) => !x)) { L.push(r.p); continue; } if (r.p.some((_, i) => { const j = (i + d.length - 1) % d.length; if (r.p[i].d || r.p[j].d) return false; const a = sub(r.p[(i + 1) % d.length], r.p[i]), b = sub(r.p[i], r.p[j]); return Math.abs(cross(a, b)) < 1e-6 * len(a) * len(b) && Math.abs(d[i] - d[j]) > 1e-9; })) return { say: 'one straight side can hold one slope: put a corner in it to give a part of it another' }; const q = moved(r.p, h ? d.map((x) => -x) : d, h > 0); if (!q) return { say: h ? 'the eaves close an inner court: make them shorter' : 'the eaves run into each other: make them shorter' }; L.push(q); }
  const up = (h, i) => { const s = S[h][i]; if (s.eave == null) return null; const [[a, p], ...more] = s.rises, low = a - z; return low > 1e-6 ? [[0, null], [low, p], ...more.map(([y, q]) => [y - z, q])] : more.length ? [[0, p], ...more.map(([y, q]) => [y - z, q])] : p; };
  // which number of the profile a step of the finished roof is: -1 is the upright bit under a side that starts higher
  const step = (h, i, k) => { const s = S[h][i]; if (s.eave == null) return 0; const f = s.p.length - s.rises.length; return s.eave - z > 1e-6 ? (k ? f + k - 1 : f ? f - 1 : -1) : f + k; }; return { L, z, up, step, S, short };
}
// ---------- what the sides together make ----------
// None leans and the whole roof lies level (pitch 0), or only one leans: then it is one plane, over any outline whatever. Water runs to the side that leans, or away from it if that one falls in. All lean in: the
// slopes above, up to where they meet. All fall in from their walls: the same turned over, a valley where there was a ridge. Both at once is refused: between a side that goes up and one that goes down
// there is no line they meet in.
// { v, t, sides, z: add this to every height, L: the outlines with eaves, R: those without, step, short, rise: how high the line of the walls is over the plate where the sides fall in }, or { say }.
// The lowest place over the walls of a plane, or of a roof that falls in, lies at the plate: no room gets lower than its walls were
export const BOTH = 'some of its sides go up and others fall in: make them all go one way, or stand the others up first';
export function laid(slope, R0, thick = 0) {
  const S = new Map(), at = []; R0.forEach((r, h) => r.edge.forEach((e, i) => { const k = sideKey(h, e); if (!S.has(k)) S.set(k, { ...sideOf(slope, k), k, on: [] }); S.get(k).on.push([h, i]); at.push(k); })); const lean = [...S.values()].filter((s) => s.p.some((q) => q[1] != null)), inn = lean.filter((s) => s.inn);
  if (lean.some((s) => s.p.length > 1 && s.p.some((q) => q[1] < 0))) return { say: 'a side that falls in has one pitch from its wall to where it ends' }; if (inn.length && inn.length < lean.length) return { say: BOTH };
  const way = (s) => { const W = s.on.map(([h, i]) => { const p = R0[h].p, a = p[i], b = p[(i + 1) % p.length], l = len(sub(b, a)); return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; }); return W.every((w) => dot(w, W[0]) > 1 - 1e-9) ? W[0] : null; }, one = lean.length === 1 && lean[0].p.length === 1 ? way(lean[0]) : null;
  if (!slope.pitch && !lean.length) return plane(slope, R0, thick, [1, 0], 0, 0); if (one && (!slope.pitch || inn.length)) return plane(slope, R0, thick, one, lean[0].p[0][1], at.indexOf(lean[0].k));
  const up = inn.length ? { ...slope, pitch: Math.abs(slope.pitch) || 1, by: Object.fromEntries(Object.entries(slope.by || {}).map(([k, v]) => { const o = v && typeof v === 'object' ? v : { p: v }, p = Array.isArray(o.p) ? o.p[0][1] : o.p; return [k, { ...o, p: p === undefined ? undefined : p && Math.abs(p) }]; })) } : slope;
  const R = returns(up, R0), E = eaved(up, R), m = E.say ? E : sloped(E.L[0], { holes: E.L.slice(1), pitch: E.up, thick, walls: R.map((l) => l.p) });
  if (m.say) return one ? plane(slope, R0, thick, one, lean[0].p[0][1], at.indexOf(lean[0].k)) : m; const more = { R, L: E.L, step: E.step, short: E.short }; if (!inn.length) return { ...m, z: E.z, ...more };
  const top = m.v.reduce((h, p) => Math.max(h, p[2]), -Infinity); return { v: m.v.map(([x, y, z]) => [x, y, top - z]), t: m.t.map((q) => Object.assign([q[0], q[2], q[1]], { s: q.s >= 10 && q.s < 2e5 ? (q.s >= 1e5 ? q.s - 1e5 : q.s + 1e5) : q.s })), sides: m.sides, z: 0, rise: top + E.z - thick, ...more };
}
// One plane over a whole outline. o: the way out of the side it leans from, pitch: how it goes up from there, e: which side that is, counted through all the outlines
function plane(slope, R, thick, o, pitch, e) {
  const E = eaved(slope, R, true); if (E.say) return E; const k = pitch / 12, D = R.flatMap((r) => r.p.map((p) => dot(p, o))), c = k > 0 ? Math.max(...D) : Math.min(...D), P = E.L.flat(), n = P.length, z = P.map((p) => (c - dot(p, o)) * k), foot = Math.min(...z) - 1; let i = 0;
  const T = triangulate(...((L) => [L[0], L.slice(1)])(E.L.map((r) => r.map(([x, y]) => [x, y, i++]))))?.filter(([a, b, d]) => a !== b && b !== d && d !== a); if (!T) return { say: 'the outline could not be closed' };
  // the body under it goes down to an inch below its lowest place: a level one would hold nothing otherwise
  const v = [...P.map(([x, y], j) => [x, y, thick ? z[j] : foot]), ...P.map(([x, y], j) => [x, y, z[j] + thick])], t = [...T.map((q) => Object.assign(q.map((j) => j + n), { s: 10 })), ...T.map((q) => Object.assign([q[0], q[2], q[1]], { s: thick ? 1e5 + 10 : 0 })), ...rims(T, P, n)];
  if (!closed({ v, t }) || volume({ v, t }) <= 0) return { say: 'the shape is not closed' }; return { v, t, sides: [{ e, step: 0 }], z: 0, L: E.L, R, step: () => 0, short: E.short, plane: true };
}
// the upright faces round a sheet: from its lower corners to those n further on. Those in one line are one face
function rims(T, P, n) {
  const dir = new Map(), t = []; for (const [a, b] of rimOf(T)) { const x = sub(P[b], P[a]), l = len(x) || 1, k = [x[0] / l, x[1] / l, dot(P[a], [-x[1] / l, x[0] / l])].map((q) => q.toFixed(4)).join(); if (!dir.has(k)) dir.set(k, 2e5 + dir.size); const s = dir.get(k); t.push(Object.assign([a, b, b + n], { s }), Object.assign([a, b + n, a + n], { s })); } return t;
}
// The outlines of a house that was turned come with their corners a hair off: rounded where they were stored. Sides that were meant to run in one line, or square to each other, or to come to one place, then
// miss by a thousandth, and nothing meets where it should. Here they are put back: directions, and the lines the sides lie on, that differ by less than a 50th of an inch are one. Outlines that lie square already stay as they are
const HAIR = 0.02;
export function trued(R) {
  const E = R.map((p) => p.map((a, i) => { const b = p[(i + 1) % p.length], v = sub(b, a), l = len(v); return { a, b, l, t: Math.atan2(v[1], v[0]) }; })), all = E.flat(), Q = Math.PI / 2, near = (x) => x - Q * Math.round(x / Q); if (all.some((e) => e.l < 1e-6) || all.every((e) => e.a[0] === e.b[0] || e.a[1] === e.b[1])) return R;
  const dirs = []; for (const e of [...all].sort((x, y) => y.l - x.l)) { let g = dirs.find((g) => Math.abs(near(e.t - g.t)) * e.l < HAIR); if (!g) dirs.push((g = { t: e.t, on: [[], []] })); const k = Math.round((e.t - g.t) / Q), t = g.t + k * Q; e.d = [Math.cos(t), Math.sin(t)]; e.n = [-e.d[1], e.d[0]]; e.g = g; e.f = Math.abs(k) % 2; const u = [-Math.sin(g.t + e.f * Q), Math.cos(g.t + e.f * Q)], c = dot(u, [(e.a[0] + e.b[0]) / 2, (e.a[1] + e.b[1]) / 2]), L = g.on[e.f]; let w = L.find((x) => Math.abs(x - c) < HAIR); if (w == null) L.push((w = c)); e.c = w * Math.sign(dot(u, e.n)); }
  const out = E.map((L) => L.map((e, i) => { const h = L[(i + L.length - 1) % L.length], c = cross(h.n, e.n); if (Math.abs(c) > 1e-3) return [(h.c * e.n[1] - e.c * h.n[1]) / c, (e.c * h.n[0] - h.c * e.n[0]) / c]; if (h.g !== e.g) return null;      // a corner within one straight side: on its line, and across from another corner if it was
    const u = [-Math.sin(e.g.t + (1 - e.f) * Q), Math.cos(e.g.t + (1 - e.f) * Q)], x = dot(u, e.a), w = e.g.on[1 - e.f].find((y) => Math.abs(x - y) < HAIR) ?? x; return [e.n[0] * e.c + u[0] * w, e.n[1] * e.c + u[1] * w]; }));
  return out.every((L, k) => L.every((q, i) => q && len(sub(q, R[k][i])) < HAIR * 5)) ? out : R;
}
// ---------- what is round ----------
// A curved wall comes as many flat pieces, each turned from the last by 4 degrees at most (walls.js, arcStep). Which sides of an outline are pieces of one curve: a number for each, or null. Three small turns or
// more on end are a curve; a house with one or two walls a little out of line is not, nor is an outline somebody drew with 40 sides, which turns by 9 degrees at each. as(i, j): do these two go up alike?
const BEND = (4.2 * Math.PI) / 180;
export function curves(P, as = () => true) {
  const n = P.length, way = P.map((a, i) => { const b = P[(i + 1) % n], l = len(sub(b, a)); return l > 1e-9 ? [(b[0] - a[0]) / l, (b[1] - a[1]) / l] : a.d || null; }), soft = way.map((d, i) => { const h = (i + n - 1) % n, u = way[h]; return !!u && !!d && !P[i].d && !P[h].d && dot(u, d) > 0 && Math.abs(cross(u, d)) < Math.sin(BEND) && as(h, i); }), out = P.map(() => null);
  if (n < 8) return out; const s0 = soft.findIndex((x) => !x); if (s0 < 0) return out.map(() => 0); let id = 0;
  for (let k = 0; k < n;) { const i = (s0 + k) % n; let m = 1, turns = 0; while (k + m < n && soft[(i + m) % n]) { if (Math.abs(cross(way[(i + m - 1) % n], way[(i + m) % n])) > 1e-4) turns++; m++; } if (turns > 2) { for (let q = 0; q < m; q++) out[(i + q) % n] = id; id++; } k += m; } return out;
}
// The points of a curve were stored rounded, and the pieces at its ends are shorter than the others. So the sides of a circle all but come to one point, and dozens of them meet in a thousand places a hair
// apart, which no rule can put in order. Here they are put back on their circle, at even steps: then they do come to one point, all at once. As many sides as before; nothing moves by more than such a piece stands off its curve
export function rounded(P) {
  const n = P.length, C = curves(P); if (C.every((c) => c == null)) return P; const out = P.map((p) => p), at = (i) => P[((i % n) + n) % n], OFF = 0.01;
  // the circle through three of the points from i to j, if all of them lie on it
  const ring = (i, j) => { const a = at(i), b = at(i + Math.round((j - i) / 2)), c = at(j), u = sub(b, a), v = sub(c, a), k = 2 * cross(u, v); if (Math.abs(k) < 1e-9) return null; const x = (v[1] * dot(u, u) - u[1] * dot(v, v)) / k, y = (u[0] * dot(v, v) - v[0] * dot(u, u)) / k, o = [a[0] + x, a[1] + y], R = Math.hypot(x, y); for (let q = i; q <= j; q++) if (Math.abs(len(sub(at(q), o)) - R) > OFF) return null; return { o, R }; };
  const put = (i, j) => { const k = j - i, r = ring(i, j); if (k < 4 || !r) return; const a = at(i), b = at(j), v = sub(b, a), l = len(v), way = Math.sign(cross(sub(at(i + 1), at(i)), sub(at(i + 2), at(i + 1)))) || 1, big = (() => { let s = 0; for (let q = i; q < j; q++) { const x = sub(at(q), r.o), y = sub(at(q + 1), r.o); s += Math.atan2(cross(x, y), dot(x, y)); } return s; })(), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], h = Math.sqrt(Math.max(0, r.R * r.R - (l * l) / 4)) * (Math.abs(big) > Math.PI ? -1 : 1) * way, o = [m[0] - (v[1] / l) * h, m[1] + (v[0] / l) * h], t0 = Math.atan2(a[1] - o[1], a[0] - o[0]); for (let q = 1; q < k; q++) { const t = t0 + (big * q) / k; out[(i + q) % n] = [o[0] + r.R * Math.cos(t), o[1] + r.R * Math.sin(t)]; } };
  if (C.every((c) => c === 0)) {      // round all the way
    let c = [0, 0]; for (const p of P) c = [c[0] + p[0] / n, c[1] + p[1] / n]; const third = Math.round(n / 3), r = (() => { const a = P[0], b = P[third], d = P[2 * third], u = sub(b, a), v = sub(d, a), k = 2 * cross(u, v); if (Math.abs(k) < 1e-9) return null; const x = (v[1] * dot(u, u) - u[1] * dot(v, v)) / k, y = (u[0] * dot(v, v) - v[0] * dot(u, u)) / k; return { o: [a[0] + x, a[1] + y], R: Math.hypot(x, y) }; })();
    if (r && P.every((p) => Math.abs(len(sub(p, r.o)) - r.R) < OFF)) { const s = Math.sign(areaOf(P)), t = P.map((p, i) => { const x = Math.atan2(p[1] - r.o[1], p[0] - r.o[0]) - (s * 2 * Math.PI * i) / n; return [Math.cos(x), Math.sin(x)]; }).reduce((m, x) => [m[0] + x[0], m[1] + x[1]], [0, 0]), t0 = Math.atan2(t[1], t[0]); return P.map((_, i) => [r.o[0] + r.R * Math.cos(t0 + (s * 2 * Math.PI * i) / n), r.o[1] + r.R * Math.sin(t0 + (s * 2 * Math.PI * i) / n)]); }
  }
  // each run of pieces, taken apart into its circles: as far on as one goes. A run all the way round begins where one circle gives way to the next
  const far = (i, end) => { let j = Math.min(i + 4, end); if (!ring(i, j)) return i; while (j < end && ring(i, j + 1)) j++; return j; }, runs = []; let s0 = C.findIndex((c, i) => c !== C[(i + n - 1) % n]); if (s0 < 0) { let k = 0; while (k < n && far(k, k + n) === k) k++; s0 = k < n ? far(k, k + n) : 0; }
  for (let k = 0; k < n;) { let m = 1; while (k + m < n && C[(s0 + k + m) % n] === C[(s0 + k) % n]) m++; if (C[(s0 + k) % n] != null) runs.push([s0 + k, s0 + k + m]); k += m; }
  for (const [i0, end] of runs) for (let i = i0; i < end;) { const j = far(i, end); if (j - i >= 4) { put(i, j); i = j; } else i++; }
  return out;
}
// a court is an outline seen from its other side: moved the other way, and handed back as it was given
const moved = (P, d, court) => { const q = outward(P, d); return q && court ? round(q) : q; };
// A roof over walls: its slopes pass over the walls' outline at height z and go on down past it by over. { v, t } or { say }
export function roofOver(walls, { z = 0, pitch = 6, over = 0, thick = 8 } = {}) {
  const edge = over ? outward(walls, over) : walls; if (!edge) return { say: 'the eaves run into each other: make them shorter' };
  const m = sloped(edge, { pitch, thick }); return m.say ? m : { v: m.v.map(([x, y, h]) => [x, y, h + z - (over * pitch) / 12]), t: m.t };
}
