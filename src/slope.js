// slope.js: an outline that rises with every edge leaning in at a pitch, until the sides meet (2026-12-22). A hipped roof, a gable, a shed, a tent, a sloped
// heap of ground, a splayed base: the same thing. Nothing here knows which. Works for any outline, with inner courts, and a pitch of its own for each edge.
//
// The outline is moved in at the speed each edge asks for, and followed until nothing is left (a straight skeleton, weighted). Two things can happen on the
// way: an edge shrinks to nothing, or an inward corner runs into an edge across from it and the outline parts in two. Where that happens, hips, valleys and
// ridges end. Lengths in inches; an outline is [[x, y]...]; heights go up in z.
import { areaOf, triangulate, closed, volume, simple } from './loft.js';

const dot = (a, b) => a[0] * b[0] + a[1] * b[1], cross = (a, b) => a[0] * b[1] - a[1] * b[0], sub = (a, b) => [a[0] - b[0], a[1] - b[1]], len = (a) => Math.hypot(a[0], a[1]);

// { nodes: [[x, y, z]...], faces: [{ e, ring: [node...], up }] } or { say }. run(i): how far edge i moves in for each inch it goes up (0: it stands upright, a gable end)
// Plans on a grid make many sides meet at one and the same moment. Where the order then matters and the plain run cannot tell it, the sides are let go at speeds a hair
// apart (a tenth of a thousandth), and every corner found is put back exactly where its own sides cross. What comes out is checked all the same.
export function slopes(outer, holes, run) {
  let first = null; for (const jog of [0, 1, 2, 3, 4, 5, 6]) { const r = follow(outer, holes, run, jog); if (!r.say) return r; first ||= r; if (r.final) return r; } return first;
}
function follow(outer, holes, run, jog) {
  const rings = [outer, ...holes].map((r, k) => ((areaOf(r) > 0) === (k === 0) ? r : [...r].reverse())), size = Math.max(...outer.map((p) => len(sub(p, outer[0])))), EPS = size * 1e-7;
  if (!rings.every((r) => r.length > 2 && simple(areaOf(r) > 0 ? r : [...r].reverse()))) return { say: 'the outline crosses itself or has no area', final: true };
  const nodes = [], E = [], node = (x, y, z) => { for (let i = nodes.length - 1; i >= 0; i--) { const n = nodes[i]; if (Math.abs(n[0] - x) < EPS * 20 && Math.abs(n[1] - y) < EPS * 20 && Math.abs(n[2] - z) < EPS * 20) return i; } return nodes.push([x, y, z]) - 1; };
  let loops = rings.map((r, k) => { const at = E.length, n = r.length; r.forEach((p, i) => { const q = r[(i + 1) % n], l = len(sub(q, p)), d = [(q[0] - p[0]) / l, (q[1] - p[1]) / l], m = [-d[1], d[0]]; E.push({ d, n: m, c: dot(m, p), w: Math.max(0, run(k, i, p, q)), a: node(p[0], p[1], 0), arcs: [] }); });
    r.forEach((_, i) => { E[at + i].b = E[at + (i + 1) % n].a; }); return r.map((p, i) => ({ l: at + (i + n - 1) % n, r: at + i, node: E[at + i].a, t: 0 })); });
  if (loops.some((L) => L.some((v) => Math.abs(cross(E[v.l].d, E[v.r].d)) < 1e-9 && Math.abs(E[v.l].w - E[v.r].w) > 1e-9))) return { say: 'two sides in one straight line have different slopes: there would be a gap between them. Give them the same, or put a corner between them', final: true };
  if (E.every((e) => e.w === 0)) return { say: 'at least one side has to lean in', final: true };
  E.forEach((e, i) => { e.w0 = e.w; if (jog) e.w *= 1 + 1e-4 * (((i + 1) * 0.6180339887 * jog + jog * 0.37) % 1); });
  // where a corner is at height t: the crossing of its two edges. Two edges in one line move as one; two that have met face to face stay
  const go = (v) => { const a = E[v.l], b = E[v.r], k = cross(a.n, b.n), s = nodes[v.node]; if (Math.abs(k) > 1e-7) return [(a.w * b.n[1] - b.w * a.n[1]) / k, (a.n[0] * b.w - b.n[0] * a.w) / k]; return dot(a.n, b.n) > 0 ? [a.n[0] * Math.min(a.w, b.w), a.n[1] * Math.min(a.w, b.w)] : null; };
  const pos = (v, t) => { const s = nodes[v.node], g = (v.go === undefined ? (v.go = go(v)) : v.go); return g ? [s[0] + g[0] * (t - s[2]), s[1] + g[1] * (t - s[2])] : [s[0], s[1]]; };
  const arc = (l, r, a, b) => { if (a !== b) { E[l].arcs.push([a, b]); if (l !== r) E[r].arcs.push([a, b]); } };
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
  for (let guard = 0; loops.length; guard++) {
    if (guard > E.length * 12 + 60) return { say: 'the sides could not be followed to where they meet' };
    loops = loops.filter((L) => { if (L.length > 2) return true; if (L.length === 2) arc(L[0].l, L[0].r, L[0].node, L[1].node); return false; }); if (!loops.length) break;
    let best = null; const take = (t, q) => { t = Math.max(t, now); if (!best || t < best.t - EPS || (t < best.t + EPS && q.kind < best.kind)) best = { t, ...q }; };
    for (const L of loops) L.forEach((v, i) => {
      const u = L[(i + 1) % L.length], e = E[v.r], at = (t) => dot(sub(pos(u, t), pos(v, t)), e.d), l0 = at(now), vel = at(now + 1) - l0;
      if (l0 < EPS * 4 && vel <= 1e-9) take(now, { kind: 0, L, i }); else if (vel < -1e-12) take(now - l0 / vel, { kind: 0, L, i });
      const a = E[v.l], b = E[v.r]; { const k = cross(a.d, b.d); if (k > 1e-9 || (k > -1e-9 && dot(a.d, b.d) < 0)) return; }      // only a corner that points inwards, or lies straight between two edges in one line, can run into something
      const g = go(v), p = pos(v, now); if (!g) return;
      for (const M of loops) M.forEach((x, j) => {
        const k = x.r; if (k === v.l || k === v.r) return; const f = E[k], gap = dot(f.n, p) - f.c - f.w * now, close = f.w - dot(f.n, g); if (gap < -EPS * 10 || close < 1e-9) return;
        const t = now + Math.max(0, gap) / close, X = pos(v, t), y = M[(j + 1) % M.length], s0 = dot(sub(X, pos(x, t)), f.d), s1 = dot(sub(pos(y, t), X), f.d); if (s0 > -EPS * 10 && s1 > -EPS * 10) take(t, { kind: 1, L, i, M, j });
      });
    });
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
  return sides(nodes, E, rings, jog ? size * 1e-3 : EPS * 20, EPS);
}
// From the lines each side left behind to its faces: { nodes, faces, rings }, or { say } if anything about it is not exact
function sides(nodes, E, rings, near, EPS) {
  const N = [], to = nodes.map((p) => { let k = N.findIndex((q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) < near); if (k < 0) k = N.push([...p]) - 1; return k; }), start = new Set(E.map((e) => to[e.a])), of = N.map(() => new Set());
  const lines = E.map((e, i) => [[e.a, e.b], ...e.arcs].map(([a, b]) => [to[a], to[b]]).filter(([a, b]) => { if (a === b) return false; of[a].add(i); of[b].add(i); return true; }));
  // each corner exactly where its sides cross: the smallest move that puts it on all of them
  N.forEach((p, k) => { if (start.has(k)) return; for (let r = 0; r < 3; r++) { const A = [[1e-9, 0, 0], [0, 1e-9, 0], [0, 0, 1e-9]], B = [0, 0, 0]; for (const i of of[k]) { const e = E[i], q = [e.n[0], e.n[1], -e.w0], g = e.c - dot(e.n, p) + e.w0 * p[2]; for (let x = 0; x < 3; x++) { B[x] += q[x] * g; for (let y = 0; y < 3; y++) A[x][y] += q[x] * q[y]; } } const m = solve(A, B); if (!m || Math.hypot(...m) > near * 4) return; for (let x = 0; x < 3; x++) p[x] += m[x]; } });
  const between = (a, b) => { const p = N[a], d = [0, 1, 2].map((x) => N[b][x] - p[x]), l = Math.hypot(...d), on = []; N.forEach((q, k) => { if (k === a || k === b) return; const u = [0, 1, 2].map((x) => q[x] - p[x]), t = (u[0] * d[0] + u[1] * d[1] + u[2] * d[2]) / l; if (t > 0 && t < l && Math.hypot(...u.map((x, y) => x - (d[y] * t) / l)) < EPS * 30) on.push([t, k]); }); return [a, ...on.sort((x, y) => x[0] - y[0]).map((x) => x[1]), b]; };
  const faces = [], bad = { say: 'the sides could not be closed' }; let sum = 0;
  for (const [i, e] of E.entries()) {
    const seg = new Map(); for (const [a, b] of lines[i]) { const c = between(a, b); for (let k = 0; k + 1 < c.length; k++) { const q = c[k] < c[k + 1] ? `${c[k]},${c[k + 1]}` : `${c[k + 1]},${c[k]}`; if (seg.has(q)) seg.delete(q); else seg.set(q, [c[k], c[k + 1]]); } }      // a line gone over twice is no edge of it
    const at = new Map(); for (const [q, [a, b]] of seg) for (const [x, y] of [[a, b], [b, a]]) at.set(x, [...(at.get(x) || []), [y, q]]); if ([...at.values()].some((x) => x.length % 2)) return bad;
    const used = new Set(), flat = (q) => (e.w0 > 0 ? N[q] : [dot(N[q], e.d), N[q][2]]);
    for (const [q0, [a0]] of seg) { if (used.has(q0)) continue; const way = [a0]; for (let on = a0; ;) {
      const n = at.get(on).find(([, q]) => !used.has(q)); if (!n) break; used.add(n[1]); on = n[0]; const k = way.indexOf(on);
      if (k < 0) { way.push(on); continue; } let ring = way.splice(k); way.push(on); const A = areaOf(ring.map(flat)); if (Math.abs(A) < EPS * 30) return bad; if (A < 0) ring = ring.reverse();
      if (ring.some((q) => Math.abs(dot(e.n, N[q]) - e.c - e.w0 * N[q][2]) > EPS * 100) || !simple(ring.map(flat))) return { say: 'a side does not come out flat' }; if (e.w0 > 0) sum += Math.abs(A); faces.push({ e: i, ring, w: e.w0, d: e.d });
    } }
  }
  // together the slopes cover the outline once, no more and no less
  const want = rings.reduce((a, r) => a + areaOf(r), 0); if (Math.abs(sum - want) > want * 1e-5) return { say: 'the slopes do not cover the outline once' };
  return { nodes: N, faces, rings: rings.map((r, k) => { const o = rings.slice(0, k).reduce((a, x) => a + x.length, 0); return r.map((_, i) => to[E[o + i].a]); }) };
}
function solve(A, B) { const M = A.map((r, i) => [...r, B[i]]); for (let c = 0; c < 3; c++) { let p = c; for (let r = c + 1; r < 3; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r; if (Math.abs(M[p][c]) < 1e-14) return null; [M[c], M[p]] = [M[p], M[c]]; for (let r = 0; r < 3; r++) if (r !== c) { const f = M[r][c] / M[c][c]; for (let k = c; k < 4; k++) M[r][k] -= f * M[c][k]; } } return M.map((r, i) => r[3] / r[i]); }
const rotate = (L, n) => { const k = n % L.length; return [...L.slice(k), ...L.slice(0, k)]; };

// The solid. pitch: rise in 12, one number or (ring, edge) => number, null for an upright side. thick: only a sheet that thick, measured straight up (a roof); without it the
// whole body under the slopes.  { v, t } like loft.js, or { say }
export function sloped(outer, { holes = [], pitch = 6, thick = 0 } = {}) {
  const P = (k, i, p, q) => { const x = typeof pitch === 'function' ? pitch(k, i, p, q) : pitch; return x == null ? 0 : 12 / Math.max(0.01, x); }, S = slopes(outer, holes, P); if (S.say) return S;
  const up = [], stand = []; for (const f of S.faces) {
    const flat = f.ring.map((i) => (f.w > 0 ? [S.nodes[i][0], S.nodes[i][1], i] : [dot(S.nodes[i], f.d), S.nodes[i][2], i])); const T = triangulate(flat); if (!T) return { say: 'a side could not be closed' };
    for (const t of T) { t.s = 10 + f.e; (f.w > 0 ? up : stand).push(t); }
  }
  let m; if (!thick) { const flat = S.rings.map((r) => r.map((i) => [S.nodes[i][0], S.nodes[i][1], i])), lo = triangulate(flat[0], flat.slice(1)); if (!lo) return { say: 'its underside could not be closed' }; m = { v: S.nodes, t: [...up, ...stand, ...lo.map((t) => Object.assign([t[0], t[2], t[1]], { s: 0 }))] }; }
  else {
    const n = S.nodes.length, v = [...S.nodes, ...S.nodes.map(([x, y, z]) => [x, y, z + thick])], t = [...up.map((q) => Object.assign(q.map((i) => i + n), { s: q.s })), ...up.map((q) => Object.assign([q[0], q[2], q[1]], { s: q.s + 1e5 }))], open = new Map();
    for (const q of up) for (let i = 0; i < 3; i++) { const a = q[i], b = q[(i + 1) % 3], r = `${b},${a}`; if (open.has(r)) open.delete(r); else open.set(`${a},${b}`, [a, b]); }
    const dir = new Map(); for (const [a, b] of open.values()) { const x = sub(S.nodes[b], S.nodes[a]), l = len(x) || 1, k = [x[0] / l, x[1] / l, dot(S.nodes[a], [-x[1] / l, x[0] / l])].map((q) => q.toFixed(4)).join(); if (!dir.has(k)) dir.set(k, 2e5 + dir.size); const s = dir.get(k); t.push(Object.assign([a, b, b + n], { s }), Object.assign([a, b + n, a + n], { s })); }
    m = { v, t };
  }
  if (!closed(m)) return { say: 'the shape is not closed' }; const V = volume(m); if (Math.abs(V) < 1e-6) return { say: 'it has no volume' }; return V < 0 ? { v: m.v, t: m.t.map((q) => Object.assign([q[0], q[2], q[1]], { s: q.s })) } : m;
}

// An outline moved out by d, corners kept sharp. null where it would run into itself
export function outward(P, d) {
  const p = areaOf(P) < 0 ? [...P].reverse() : P, n = p.length, N = p.map((a, i) => { const b = p[(i + 1) % n], l = len(sub(b, a)); return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; });
  const q = p.map((v, i) => { const a = N[(i + n - 1) % n], b = N[i], k = 1 + dot(a, b); return k < 0.1 ? null : [v[0] + ((a[0] + b[0]) * d) / k, v[1] + ((a[1] + b[1]) * d) / k]; });
  return q.every(Boolean) && simple(q) && q.every((v, i) => dot(sub(q[(i + 1) % n], v), sub(p[(i + 1) % n], p[i])) > 0) ? q : null;
}
// A roof over walls: its slopes pass over the walls' outline at height z and go on down past it by over. { v, t } or { say }
export function roofOver(walls, { z = 0, pitch = 6, over = 0, thick = 8 } = {}) {
  const edge = over ? outward(walls, over) : walls; if (!edge) return { say: 'the eaves run into each other: make them shorter' };
  const m = sloped(edge, { pitch, thick }); return m.say ? m : { v: m.v.map(([x, y, h]) => [x, y, h + z - (over * pitch) / 12]), t: m.t };
}
