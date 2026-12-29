// bentroofs.js (tests/bench): a corner pulled up or down by itself (solids.js, bent; carve.js, fitOf). Random houses at any angle, square, L shaped and many sided, inner walls, a door and a window, a roof plate with and
// without an overhang, one or more of its corners pulled. Is every solid closed, does every wall end exactly at the underside of the roof (worked out here, not asked of the program), and does none stand in it?
import { applyOp, stamp, OPEN_SITE } from '../../src/model.js';
import { analyze } from '../../src/analyze.js';
import { cutLevel, shapesOf } from '../../src/carve.js';
import { builtLevel } from '../../src/built.js';
import { solidOf, exactly, boxOf } from '../../src/solids.js';
import { shapeSay } from '../../src/shapes.js';
import { closed, volume } from '../../src/loft.js';
import { common } from '../../src/csg.js';
import { grow } from '../../src/flat.js';
import { centerline, pointAt } from '../../src/walls.js';

const ray = (m, x, y) => { const z = []; for (const [i, j, k] of m.t) { const a = m.v[i], b = m.v[j], c = m.v[k], d = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); if (Math.abs(d) < 1e-9) continue; const u = ((x - a[0]) * (c[1] - a[1]) - (y - a[1]) * (c[0] - a[0])) / d, v = ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / d; if (u >= -1e-9 && v >= -1e-9 && u + v <= 1 + 1e-9) z.push(a[2] + (b[2] - a[2]) * u + (c[2] - a[2]) * v); } return z.sort((p, q) => p - q); };
export function run(n = 120, seed = 7, { broken = false } = {}) {
  let s = seed >>> 0; const rnd = () => (s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32, R = (a, b) => a + (b - a) * rnd(), pick = (L) => L[Math.floor(rnd() * L.length)], bad = []; let asked = 0, walls = 0, made = 0, refused = 0, slow = 0, low = 0;
  for (let i = 0; i < n; i++) {
    const q = i % 3 ? R(0, Math.PI * 2) : 0, C = Math.cos(q), D = Math.sin(q), at = ([x, y]) => [x * C - y * D, x * D + y * C], back = ([x, y]) => [x * C + y * D, y * C - x * D], w = R(24, 80), h = R(24, 80), kind = i % 4, H = 108, T = pick([4, 6, 8, 12]), over = pick([0, 0, 6, 18, 36]), thick = pick([4, 8, 14]);
    const P = kind < 2 ? [[0, 0], [w, 0], [w, h], [0, h]] : kind === 2 ? ((a, b) => [[0, 0], [w, 0], [w, b], [a, b], [a, h], [0, h]])(R(10, w - 10), R(10, h - 10)) : Array.from({ length: 5 + (i % 3) }, (_, k, m = 5 + (i % 3)) => [w / 2 + (w / 2) * Math.cos((2 * Math.PI * k) / m), h / 2 + (h / 2) * Math.sin((2 * Math.PI * k) / m)]);
    const st = { shell: OPEN_SITE, site: {}, walls: {}, doors: {}, wins: {}, furn: {}, groups: {}, stairs: {}, rooms: {}, shapes: {}, clearH: H }, put = (op) => applyOp(st, stamp(op)), wall = (id, a, b) => { const [x1, y1] = at(a), [x2, y2] = at(b); put({ t: 'addWall', id, x1, y1, x2, y2, thick: T }); };
    P.forEach((p, k) => wall(`w${k}`, p, P[(k + 1) % P.length])); if (kind < 2) { const x = R(6, w - 6); wall('in', [x, 0], [x, h]); } put({ t: 'addWin', id: 'g', wall: 'w0', s: 2, width: 5, sill: 30, head: 80 });
    const ring = grow([P.map(at).map((p) => p.map((x) => x * 6))], T / 2 + over, true)[0], pts = ring.map((p) => ({ p: p.map((x) => Math.round(x * 100) / 100) })), k = 1 + Math.floor(rnd() * Math.min(3, pts.length)); for (let j = 0; j < k; j++) { const c = pick(pts), v = Math.round(rnd() < 0.8 ? R(2, 180) : R(-50, -2)); c.up = v; c.low = v; }
    const roof = { id: 'r', make: 'extrude', as: 'roof', h: thick, at: { o: [0, 0, H], u: [1, 0, 0], v: [0, 1, 0] }, profile: { pts } }, say = shapeSay(roof); if (say) { bad.push([i, say]); continue; } const m = exactly(() => solidOf(roof)); if (m.say) { refused++; if (!/crosses|two ends/.test(m.say)) bad.push([i, m.say]); continue; } if (!closed(m)) bad.push([i, 'roof not closed']);
    put({ t: 'addShape', id: 'r', shape: broken ? { ...roof, as: 'mass' } : roof }); const t0 = performance.now(); const A = analyze(st), L = exactly(() => { const K = cutLevel(st, A.geo, H), b = builtLevel(A.geo, H, K?.fit); return b.list ? b.list.map((x) => (K ? K.wall(x.mesh, x.ids) : x.mesh)) : null; }); slow = Math.max(slow, performance.now() - t0); if (!L) { bad.push([i, 'no walls']); continue; } made++;
    for (const x of L) { if (!closed(x)) bad.push([i, 'a wall is not closed']); const c = common(x, m); if (!c.say && c.t.length && volume(c) > 5) bad.push([i, 'a wall stands in the roof', Math.round(volume(c))]); }
    // the underside, worked out here: over a rectangle from its own corners; else read off the roof
    const B = kind < 2 ? pts.map((c) => ({ p: back(c.p.map((x) => x / 6)), z: c.low || 0 })) : null, lo = B && [0, 1].map((a) => Math.min(...B.map((c) => c.p[a]))), hi = B && [0, 1].map((a) => Math.max(...B.map((c) => c.p[a]))), under = (p) => { if (!B) return ray(m, p[0], p[1])[0]; const c = back(p.map((x) => x / 6)), u = (c[0] - lo[0]) / (hi[0] - lo[0]), v = (c[1] - lo[1]) / (hi[1] - lo[1]); return H + B.reduce((a, c) => a + c.z * (Math.abs(c.p[0] - lo[0]) < 1 ? 1 - u : u) * (Math.abs(c.p[1] - lo[1]) < 1 ? 1 - v : v), 0); };
    for (const x of Object.values(st.walls)) { walls++; for (let j = 0; j < 7; j++) { const p = pointAt(centerline(x), (j + 0.5) / 7).map((v) => v * 6 + 0.013), want = under(p), top = Math.max(-1, ...L.flatMap((y) => ray(y, p[0], p[1]).slice(-1))); asked++; if (x.id === 'w0' && want != null && want <= 80.3 && Math.abs(top - 30) < 0.3) { low++; continue; } /* the roof comes down below the top of the window there: only the sill is left */ if (want == null || Math.abs(top - want) > 0.3) { bad.push([i, 'top of a wall', x.id, +top.toFixed(2), want == null ? null : +want.toFixed(2)]); break; } } }
  }
  return { n, made, refused, walls, asked, low, bad, slow: Math.round(slow) };
}
// solids alone: boxes of any outline with corners pulled at either end, holes and twists. Over a parallelogram how much it holds is plain arithmetic
export function solids(n = 300, seed = 3) {
  let s = seed >>> 0; const rnd = () => (s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32, R = (a, b) => a + (b - a) * rnd(), bad = []; let made = 0, refused = 0, most = 0;
  for (let i = 0; i < n; i++) {
    const w = R(40, 600), d = R(40, 600), k = R(-0.5, 0.5) * d, box = i % 2 === 0, m = 3 + Math.floor(rnd() * 7), pts = (box ? [[0, 0], [w, 0], [w + k, d], [k, d]] : Array.from({ length: m }, (_, j) => { const a = (2 * Math.PI * (j + R(-0.25, 0.25))) / m, r = R(0.35, 1); return [(w * r * Math.cos(a)) / 2, (d * r * Math.sin(a)) / 2]; })).map((p) => ({ p })), h = R(60, 400) * (i % 5 === 0 ? -1 : 1);
    for (const c of pts) { if (rnd() < 0.5) c.up = R(-0.4, 0.9) * Math.abs(h) * Math.sign(h); if (rnd() < 0.15) c.low = R(-0.4, 0.4) * Math.abs(h) * Math.sign(h); } const sh = { id: 'a', make: 'extrude', as: 'mass', h, profile: { pts }, ...(i % 7 === 3 ? { twist: R(-60, 60) } : {}), ...(i % 7 === 5 ? { taper: R(0.4, 1.4) } : {}), ...(box && i % 6 === 2 ? { holes: [{ pts: [[0.3, 0.3], [0.6, 0.3], [0.6, 0.6], [0.3, 0.6]].map(([a, b]) => ({ p: [w * a + k * b, d * b] })) }] } : {}) };
    const q = exactly(() => solidOf(sh)); if (q.say) { refused++; if (!/two ends|crosses/.test(q.say)) bad.push([i, q.say]); continue; } made++; most = Math.max(most, q.t.length); if (!closed(q)) bad.push([i, 'not closed']); const V = volume(q); if (!(V > 0)) bad.push([i, 'inside out']);
    if (box && !sh.holes && !sh.taper && !sh.twist) { const want = w * d * (Math.abs(h) + pts.reduce((a, c) => a + ((c.up || 0) - (c.low || 0)) * Math.sign(h), 0) / 4); if (Math.abs(V - want) > want * 1e-3 + 1) bad.push([i, 'holds', Math.round(V), Math.round(want)]); }
    if (!sh.taper && !sh.twist) for (const c of pts) { const z = h + (c.up || 0); if (!q.v.some((v) => Math.hypot(v[0] - c.p[0], v[1] - c.p[1], v[2] - z) < 1e-3)) bad.push([i, 'a corner is not where it was pulled to']); }
    const hi = Math.max(...pts.map((c) => Math.max(h + (c.up || 0), c.low || 0))), lo = Math.min(...pts.map((c) => Math.min(h + (c.up || 0), c.low || 0))), B = boxOf(q); if (B.hi[2] > hi + 0.5 || B.lo[2] < lo - 0.5) bad.push([i, 'it swells past its own corners', +(B.hi[2] - hi).toFixed(2), +(lo - B.lo[2]).toFixed(2)]);
  }
  return { n, made, refused, most, bad };
}
// the horizon of a bent top, from many directions: how long the line is beside the size of the thing, and how many separate bits it comes in. A clean horizon is one or two lines, a scribble is dozens
import { edgesOf } from '../../src/built.js';
export function horizons(n = 60, seed = 5) {
  let s = seed >>> 0; const rnd = () => (s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32, R = (a, b) => a + (b - a) * rnd(), out = { views: 0, was: 0, now: 0, wasBits: 0, nowBits: 0, wasMany: 0, nowMany: 0, worst: 0 };
  for (let i = 0; i < n; i++) {
    const w = R(200, 500), d = R(200, 500), a = R(60, w - 60), b = R(60, d - 60), pts = (i % 2 ? [[0, 0], [w, 0], [w, b], [a, b], [a, d], [0, d]] : [[0, 0], [w, 0], [w, d], [0, d]]).map((p) => ({ p, up: rnd() < 0.6 ? R(-40, 180) : 0 })), m = exactly(() => solidOf({ id: 'a', make: 'extrude', as: 'mass', h: 120, profile: { pts } })); if (m.say) continue; const { N, C, list } = edgesOf(m), size = Math.hypot(w, d);
    for (let k = 0; k < 12; k++) { const t = k < 4 ? (k * Math.PI) / 2 : R(0, 7), e = k < 4 ? 0 : R(0, 0.9), to = [Math.cos(t) * Math.cos(e), Math.sin(t) * Math.cos(e), Math.sin(e)], see = (q) => q && q[0] * to[0] + q[1] * to[1] + q[2] * to[2] > 0; out.views++;
      for (const [Q, L, B] of [[N, 'was', 'wasBits'], [C, 'now', 'nowBits']]) { const E = list.filter((x) => x.cls === 'curve' && (x.wave || x.turn >= 0.05) && see(Q[x.f[0]]) !== see(Q[x.f[1]])), len = E.reduce((z, x) => z + Math.hypot(...[0, 1, 2].map((j) => m.v[x.a][j] - m.v[x.b][j])), 0) / size, up = new Map(), root = (x) => { while (up.has(x) && up.get(x) !== x) x = up.get(x); return x; }; for (const x of E) { for (const v of [x.a, x.b]) if (!up.has(v)) up.set(v, v); up.set(root(x.a), root(x.b)); } const bits = new Set([...up.keys()].map(root)).size; out[L] += len; out[B] = Math.max(out[B], bits); if (bits > 3) out[L === 'now' ? 'nowMany' : 'wasMany']++; if (L === 'now') out.worst = Math.max(out.worst, len); } }
  }
  out.was = +out.was.toFixed(1); out.now = +out.now.toFixed(1); out.worst = +out.worst.toFixed(2); return out;
}
