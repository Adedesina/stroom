// stairparts.js: the solids a stair is made of (2026-12-22). docs/geometry/STAIRS.md, sections 1, 3, 4 and 10. Pure: numbers in, meshes out.
//
//   partsOfStair(pl, ctx) -> { parts: [{ id, part, group, name, mat, v, t, smooth, run, i, meets }], say?, notes }
//   v: plan cells across, inches up from the stair's floor. Every part is closed and faces outwards.
//   ctx: { slab, guards, walls, floor, draft }. All may be left out. draft: true makes a light version while something is being pulled (no brackets)
//
// stairline.js says where everything runs. A part is then a zone between two of its level lines (`bar`: steps, waist, risers) or a section taken along one of
// its sides (`skin`: walls, stringers, rails). Both stand on the same division of the line, so two parts that touch have the very same corners there.
// Only what is really let into something is cut out of it by csg.js: a tread's end in a stringer, a bracket's foot on a wall, its top under the rail.
import * as csg from './csg.js';
import { triangulate, volume, plate, mapped } from './loft.js';
import { CELL, WRAP, around, layoutOf, plan, noseLine, capRound, capAt, postsAt } from './stairline.js';

const { READY } = csg, minus = (a, l) => tidy(csg.minus(a, l)), joined = (l) => tidy(csg.joined(l));
const I = (x) => x / CELL, lerp = (a, b, k) => a + (b - a) * k, mix = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k)], clamp = (x, a, b) => Math.max(a, Math.min(b, x)), sub = (a, b) => [a[0] - b[0], a[1] - b[1]], len = (a) => Math.hypot(a[0], a[1]);
const outward = (m) => (volume(m) < 0 ? { v: m.v, t: m.t.map(([a, b, c]) => [a, c, b]) } : m);

// a ring in the plan from height a to height b
export const slabOf = (ring, a, b) => { const m = plate(ring, [], a, b); return m.say ? m : unslivered(mapped(m, ([x, d, y]) => [x, y, d])); };
// an outline with several corners in one straight line can come cut into triangles without area: each of those and the one along its long edge are cut the other way
function unslivered(m) {
  const v = m.v, t = m.t.map((q) => [...q]), flat = ([a, b, c]) => Math.abs(v[a][2] - v[b][2]) < 1e-9 && Math.abs(v[a][2] - v[c][2]) < 1e-9, L = (a, b) => Math.hypot(v[a][0] - v[b][0], v[a][1] - v[b][1]), slim = (q) => { const [a, b, c] = q.map((i) => v[i]), l = Math.max(L(q[0], q[1]), L(q[1], q[2]), L(q[2], q[0])); return Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) < 1e-5 * l; };
  for (let n = 0, more = true; more && n < 60; n++) { more = false; for (let i = 0; i < t.length; i++) { const q = t[i]; if (!flat(q) || !slim(q)) continue; const e = [0, 1, 2].map((k) => L(q[k], q[(k + 1) % 3])), k = e.indexOf(Math.max(...e)), a = q[k], b = q[(k + 1) % 3], c = q[(k + 2) % 3], j = t.findIndex((r) => flat(r) && [0, 1, 2].some((h) => r[h] === b && r[(h + 1) % 3] === a)); if (j < 0) continue; const o = t[j].find((x) => x !== a && x !== b); t[i] = [c, a, o]; t[j] = [b, c, o]; more = true; } }
  return { ...m, t };
}

// ---------- a zone between level lines ----------
// zones: [{ a, b, lo, hi, more? }] one after another along t; lo and hi are heights, or functions of t. edge: the two lines its ends lie on; st: the places it is divided at.
// ny: how many strips it is divided into across (its underside twists on a curve)
export function bar(edge, st, zones, ny = 1) {
  const eps = 2e-3, at = (z, t) => (typeof z === 'function' ? z(t) : z), S = [], snap = (t) => { const q = st.find((x) => Math.abs(x - t) < eps); return q ?? t; };
  for (const z of zones) { const a = snap(z.a), b = snap(z.b); if (b - a < eps) continue; const T = [a, ...st, ...(z.more || []), b].filter((t) => t >= a && t <= b).sort((x, y) => x - y).filter((t, i, l) => !i || t - l[i - 1] > eps); if (b - T[T.length - 1] > 1e-12) T[T.length - 1] = b;
    for (let i = 1; i < T.length; i++) { const e = (b - a) * 1e-9, p = [at(z.lo, T[i - 1] + (i === 1 ? e : 0)), at(z.hi, T[i - 1] + (i === 1 ? e : 0))], q = [at(z.lo, T[i] - (i === T.length - 1 ? e : 0)), at(z.hi, T[i] - (i === T.length - 1 ? e : 0))]; if (p[1] - p[0] < 1e-6 && q[1] - q[0] < 1e-6) continue; S.push({ a: T[i - 1], b: T[i], p: [p[0], Math.max(...p)], q: [q[0], Math.max(...q)] }); } }
  if (!S.length) return null; const v = [], t = [], ts = [S[0].a, ...S.map((s) => s.b)], tri = (a, b, c) => { if (a !== b && b !== c && c !== a) t.push([a, b, c]); };
  // the corners at every division: one for each height that ends there
  const J = ts.map((x, j) => { const l = S[j - 1], r = S[j], z = [...(l ? l.q : []), ...(r ? r.p : [])].sort((a, b) => a - b).filter((h, i, all) => !i || h - all[i - 1] > 1e-6), L = edge[0](x), R = edge[1](x); return { z, l: l && l.q, r: r && r.p, id: z.map((h) => Array.from({ length: ny + 1 }, (_, k) => { const p = mix(L, R, k / ny); return v.push([p[0], p[1], h]) - 1; })) }; });
  const no = (j, h) => { const Z = J[j].z; let k = 0; for (let i = 1; i < Z.length; i++) if (Math.abs(Z[i] - h) < Math.abs(Z[k] - h)) k = i; return k; };
  S.forEach((s, j) => {
    const A = J[j], B = J[j + 1], a0 = no(j, s.p[0]), a1 = no(j, s.p[1]), b0 = no(j + 1, s.q[0]), b1 = no(j + 1, s.q[1]);
    for (let k = 0; k < ny; k++) { const [p, q, r, w] = [A.id[a1][k], B.id[b1][k], B.id[b1][k + 1], A.id[a1][k + 1]]; tri(p, q, r); tri(p, r, w); const [e, f, g, h] = [A.id[a0][k], B.id[b0][k], B.id[b0][k + 1], A.id[a0][k + 1]]; tri(e, g, f); tri(e, h, g); }
    for (const [k, f] of [[0, 0], [ny, 1]]) { let i = a0, m = b0; const go = (x, y, z) => (f ? tri(x, y, z) : tri(x, z, y)); while (i < a1 || m < b1) { const up = m >= b1 || (i < a1 && A.z[i + 1] <= B.z[m + 1]); if (up) { go(A.id[i][k], A.id[i + 1][k], B.id[m][k]); i++; } else { go(A.id[i][k], B.id[m + 1][k], B.id[m][k]); m++; } } }
  });
  for (const j of J) for (let i = 1; i < j.z.length; i++) { const m = (j.z[i] + j.z[i - 1]) / 2, l = j.l && m > j.l[0] && m < j.l[1], r = j.r && m > j.r[0] && m < j.r[1]; if (!!l === !!r) continue; for (let k = 0; k < ny; k++) { const [a, b, c, d] = [j.id[i - 1][k], j.id[i - 1][k + 1], j.id[i][k + 1], j.id[i][k]]; if (l) { tri(a, b, c); tri(a, c, d); } else { tri(a, c, b); tri(a, d, c); } } }
  return outward({ v, t });
}

// ---------- a section taken along a line ----------
// rings: the section at each place, the same corners in the same order; corners that fall together are one. flat: [the section drawn flat at the first place, at the last], for its two ends;
// a section drawn in to a line or a point closes by itself (flat null)
function skin(rings, flat) {
  const v = [], t = [], m = rings[0].length, same = (a, b) => Math.abs(a[0] - b[0]) < 1e-8 && Math.abs(a[1] - b[1]) < 1e-8 && Math.abs(a[2] - b[2]) < 1e-6, id = rings.map((r) => { const o = []; r.forEach((p, i) => { o.push(i && same(p, r[i - 1]) ? o[i - 1] : v.push([...p]) - 1); }); if (same(r[m - 1], r[0])) for (let i = m - 1; i >= 0 && same(r[i], r[0]); i--) o[i] = o[0]; return o; });
  const tri = (a, b, c) => { if (a !== b && b !== c && c !== a) t.push([a, b, c]); }, d2 = (a, b) => { const p = v[a], q = v[b]; return ((p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2) * 36 + (p[2] - q[2]) ** 2; };
  for (let i = 1; i < rings.length; i++) for (let j = 0; j < m; j++) { const k = (j + 1) % m, a = id[i - 1][j], b = id[i - 1][k], c = id[i][k], d = id[i][j]; if (a === b && d === c) continue; if (d2(a, c) <= d2(b, d)) { tri(a, b, c); tri(a, c, d); } else { tri(a, b, d); tri(b, c, d); } }
  for (const [z, F] of [[0, flat[0]], [rings.length - 1, flat[1]]]) if (F) { let P = F.map((p, j) => [p[0], p[1], id[z][j]]).filter((p, j, l) => p[2] !== l[(j + l.length - 1) % l.length][2]); let a = 0; for (let i = 0; i < P.length; i++) { const q = P[(i + 1) % P.length]; a += P[i][0] * q[1] - q[0] * P[i][1]; } const turn = a < 0; if (turn) P = P.reverse(); const T = triangulate(P); if (!T) return { say: 'the end of a part could not be closed' }; for (const [x, y, w] of T) if (turn === (z === 0)) tri(x, y, w); else tri(x, w, y); }
  return outward({ v, t });
}

// ---------- side walls ----------
const cos = (k, n) => 1 - Math.cos(Math.PI / 2 * k / n);
// its underside at a share k of what is left of its thickness there: a round end draws both faces in to the middle, and the underside is measured where they stand then
const below = (w, q, k = 0) => w.under(q, q.h == null ? k : 0.5 + (k - 0.5) * q.h);
// one section of a side wall: [share of the thickness in inches, height]... and what is let into it there
function section(lay, w, q) {
  const s = w.spec, th = q.th * CELL, h = q.h ?? 1, U = below(w, q), Uo = below(w, q, 1), top = w.top(q.s), rho = Math.min(capAt(w, th, q.s), Math.max(0, (top - Math.max(U, Uo)) * 0.7)), x = (q.x || 0) * CELL, r = th / 2, xe = q.xe != null ? q.xe * CELL : Infinity, P = [];
  const warp = (y) => r + (y - r) * h, z = (y) => { if (!rho) return top; const d = x > 0 || h < 1 ? r - Math.hypot(x, warp(y) - r) : Math.min(y, th - y, xe); return top - rho + Math.sqrt(Math.max(0, rho * rho - (rho - clamp(d, 0, rho)) ** 2)); }, line = h < 1e-6;
  P.push([0, U]);
  if (w.lit) { const f = w.lit(q), y = w.litAt(q), a = line ? top - rho : Math.min(top - rho, y), b = line ? top - rho : Math.min(top - rho, y + w.litH), d = w.litD * f; P.push([0, a], [d, a], [d, b], [0, b]); }
  const g = w.groove, n = s.cap === 'round' || s.end === 'soft' ? 7 : 4, arc = Array.from({ length: n + 1 }, (_, k) => rho * cos(k, n)), T = []; P.push([0, top - rho]);
  if (g) { const f = w.grooved(q), y0 = Math.min(g.at, th - g.w - 0.1), y1 = y0 + g.w, z0 = z(y0), z1 = z(y1), b = Math.min(z0, z1) - g.d; for (const y of arc) T.push([Math.min(y, y0), null]); T.push([y0, z0], [y0, lerp(z0, b, f)], [y1, lerp(z1, b, f)], [y1, z1]); for (const y of [...arc].reverse()) T.push([Math.max(th - y, y1), null]); for (const p of T) if (p[1] == null) p[1] = p[0] === y0 ? z0 : p[0] === y1 ? z1 : z(p[0]); q.g = { y0, y1, b, f }; }
  else for (const y of [...arc, ...arc.map((v) => th - v).reverse()]) T.push([y, z(y)]);
  // the two arcs of a rounded top stop where they meet the groove, in order
  P.push(...T); const e = Math.min(rho, 1.5, Uo * 0.5) * (h < 1 ? 0 : 1) * clamp((q.xe ?? 9) * 2, 0, 1); q.eb = e; P.push([th, top - rho], ...[0, 1, 2, 3, 4].map((k) => [th - e * cos(k, 4), (w.under.fan ? below(w, q, 1 - e / th * cos(k, 4)) : Uo) + e * (1 - Math.sin(Math.PI / 2 * k / 4))]), ...(w.under.fan ? [0.75, 0.5, 0.25].map((k) => [lerp(0, th - e, k), below(w, q, k * (1 - e / th))]) : []));      // (its underside may climb across it beside a corner, where its sections are fanned out)
  return P.map(([y, zz]) => [warp(y), zz]);
}
const place = (q, y) => { const k = y / CELL / q.th; return [q.i[0] + (q.o[0] - q.i[0]) * k, q.i[1] + (q.o[1] - q.i[1]) * k]; }, lift = (q, P) => P.map(([y, z]) => { const p = place(q, y); return [p[0], p[1], z]; });
// a piece of a wall from node a to node b, whole
const wallSkin = (lay, w, N) => { const S = N.map((q) => section(lay, w, q)); return skin(N.map((q, i) => lift(q, S[i])), [(N[0].h ?? 1) < 1e-6 ? null : S[0], (N[N.length - 1].h ?? 1) < 1e-6 ? null : S[S.length - 1]]); };
// something of a steady section lying in or on a wall, over the nodes where it is: yz(q) -> [[y, z]...]
const along = (N, yz) => { if (N.length < 2) return null; const S = N.map(yz); return skin(N.map((q, i) => lift(q, S[i])), [S[0], S[S.length - 1]]); };
const runsOf = (N, ok) => { const out = []; let cur = null; for (const q of N) { if (ok(q)) { if (!cur) out.push(cur = []); cur.push(q); } else cur = null; } return out.filter((r) => r.length > 1); };

// ---------- handrails ----------
const outlineOf = (P) => (P.k === 'drawn' ? P.pts : P.k === 'flat' ? [[-P.w / 2, -P.h], [P.w / 2, -P.h], [P.w / 2, 0], [-P.w / 2, 0]] : Array.from({ length: 20 }, (_, i) => { const a = Math.PI * 2 * (i + 0.5) / 20; return [P.w / 2 * Math.cos(a), -P.h / 2 + P.h / 2 * Math.sin(a)]; }));
const v3 = { sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add: (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], unit: (a) => { const l = Math.hypot(...a) || 1; return a.map((x) => x / l); }, x: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2] };
const back = (p) => [p[0] / CELL, p[1] / CELL, p[2]], inch = (p) => [p[0] * CELL, p[1] * CELL, p[2]];
// an outline [[across, up]...] taken along a line in space (inches), square to it. side: which way `across` points where the line stands upright
// plumb: its sections stand upright, with mitres at its corners across each lies along its own .x, that of the wall it lies on
function tube(L, O, side0 = null, plumb = false) {
  const Q = L.filter((p, i) => !i || i === L.length - 1 || Math.hypot(...v3.sub(p, L[i - 1])) > (plumb ? 1e-3 : 0.04)); if (!plumb && Q.length > 2 && Math.hypot(...v3.sub(Q[Q.length - 1], Q[Q.length - 2])) < 0.04) Q.splice(Q.length - 2, 1); let side = side0;
  const D = Q.map((p, i) => { const a = i ? v3.unit(v3.sub(p, Q[i - 1])) : null, b = i < Q.length - 1 ? v3.unit(v3.sub(Q[i + 1], p)) : null; return !a ? b : !b ? a : v3.unit(v3.add(a, b)); });
  // where it stands upright `across` stays what it was where it lay
  if (plumb) return skin(Q.map((p) => O.map(([a, b]) => back([p[0] + p.x[0] * a, p[1] + p.x[1] * a, p[2] + b]))), [O, O]);
  const flat = D.map((d) => { const h = Math.hypot(d[0], d[1]); return h > 0.06 ? [-d[1] / h, d[0] / h, 0] : null; }), first = flat.find(Boolean); side ||= first || [1, 0, 0]; if (first && side0 && v3.dot(first, side) < 0) side = side.map((x) => -x);
  const rings = Q.map((p, i) => { const d = D[i]; if (flat[i]) side = flat[i]; const s = v3.unit(v3.add(side, d, -v3.dot(side, d))), up = v3.x(d, s); return O.map(([a, b]) => back(v3.add(v3.add(p, s, a), up, b))); });
  return skin(rings, [O, O]);
}
const disc = (c, n, r, a, b) => { const s = Math.abs(n[2]) > 0.9 ? [1, 0, 0] : v3.unit(v3.x([0, 0, 1], n)), u = v3.x(n, s), O = Array.from({ length: 20 }, (_, i) => [r * Math.cos(Math.PI * i / 10), r * Math.sin(Math.PI * i / 10)]); return skin([a, b].map((k) => O.map(([x, y]) => back(v3.add(v3.add(v3.add(c, n, k), s, x), u, y)))), [O, O]); };
const RODS = Array.from({ length: 10 }, (_, i) => [Math.cos(Math.PI * i / 5), Math.sin(Math.PI * i / 5)]), rod = (L, r, side) => tube(L, RODS.map(([a, b]) => [a * r, b * r]), side);
// corners of a line in the plan rounded off (inches), its height going on evenly
function filleted(P, r) {
  const out = [P[0]]; for (let i = 1; i < P.length - 1; i++) { const a = P[i - 1], p = P[i], b = P[i + 1], u = sub(p, a), w = sub(b, p), lu = len(u), lw = len(w), c = (u[0] * w[0] + u[1] * w[1]) / (lu * lw || 1), room = (k) => { let q = 0; for (let j = i; P[j + k] && q < 2 * r; j += k) q += len(sub(P[j + k], P[j])); return q; }; if (c > 0.97 || lu * lw < 1e-6) { out.push(p); continue; }
    const an = Math.acos(clamp(c, -1, 1)), d = Math.min(r * Math.tan(Math.min(an, 2.8) / 2), 0.98 * room(-1), 0.98 * room(1)), walk = (k) => { let left = d, j = i; for (;;) { const n = P[j + k]; if (!n) return [P[j], j]; const l = len(sub(n, P[j])); if (l >= left) { const f = left / l; return [[...mix(P[j], n, f), lerp(P[j][2], n[2], f)], j]; } left -= l; j += k; } }, [A] = walk(-1), [B] = walk(1);
    while (out.length > 1 && len(sub(out[out.length - 1], p)) < len(sub(A, p)) - 1e-6) out.pop(); const m = Math.max(3, Math.ceil(an / 0.2)); for (let k = 0; k <= m; k++) { const f = k / m, q = (1 - f) ** 2, h = 2 * f * (1 - f), g = f * f; out.push([A[0] * q + p[0] * h + B[0] * g, A[1] * q + p[1] * h + B[1] * g, lerp(A[2], B[2], f)]); } let far = len(sub(B, p)); while (i + 1 < P.length - 1 && len(sub(P[i + 1], p)) < far) i++; }
  out.push(P[P.length - 1]); return out;
}

// only the corners a line needs: what lies straight between two others (to 1/500 in) is left out, so that a long straight rail is light
function sparse(L) {
  const out = [L[0]]; let a = 0; const on = (i, j) => { const p = L[i], d = v3.sub(L[j], p), l = Math.hypot(...d); if (l < 1e-9 || l > 60) return false; for (let k = i + 1; k < j; k++) { const q = v3.sub(L[k], p), f = clamp(v3.dot(q, d) / (l * l), 0, 1); if (Math.hypot(q[0] - d[0] * f, q[1] - d[1] * f, q[2] - d[2] * f) > 0.002) return false; } return true; };
  while (a < L.length - 1) { let b = a + 1; while (b + 1 < L.length && on(a, b + 1)) b++; out.push(L[b]); a = b; } return out;
}
// a cut can leave triangles of no area: corners in one place become one, and one whose middle corner lies on its long side is turned with its neighbour there
function tidy(m) {
  if (m.say) return m; const V = m.v.map(inch), T = m.t.map((t) => [...t]), d2 = (p, q) => (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2, h = ([a, b, c]) => {
    const p = V[a], q = V[b], r = V[c], e0 = Math.sqrt(d2(p, q)), e1 = Math.sqrt(d2(q, r)), e2 = Math.sqrt(d2(r, p)), l = Math.max(e0, e1, e2), s = Math.min(e0, e1, e2), ux = q[0] - p[0], uy = q[1] - p[1], uz = q[2] - p[2], wx = r[0] - p[0], wy = r[1] - p[1], wz = r[2] - p[2], nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
    return { l, k: l === e0 ? 0 : l === e1 ? 1 : 2, s, j: s === e0 ? 0 : s === e1 ? 1 : 2, h: Math.sqrt(nx * nx + ny * ny + nz * nz) / (l || 1) }; };
  let any = false; for (let n = 0; n < 200; n++) {
    let i = -1, q; for (let j = 0; j < T.length; j++) { q = h(T[j]); if (q.h < 2e-6) { i = j; break; } } if (i < 0) break; any = true; const t = T[i];
    if (q.s < 1e-4) { const a = t[q.j], b = t[(q.j + 1) % 3]; for (let j = T.length - 1; j >= 0; j--) { T[j] = T[j].map((x) => (x === b ? a : x)); const [x, y, z] = T[j]; if (x === y || y === z || z === x) T.splice(j, 1); } continue; }
    const a = t[q.k], b = t[(q.k + 1) % 3], c = t[(q.k + 2) % 3], o = T.findIndex((x, j) => j !== i && [0, 1, 2].some((k) => x[k] === b && x[(k + 1) % 3] === a)); if (o < 0) return m; const d = T[o].find((x) => x !== a && x !== b); if (d === c) return m; T[i] = [a, d, c]; T[o] = [d, b, c];
  }
  if (!any) return m; const to = new Map(), v = [], t = T.map((x) => x.map((i) => { if (!to.has(i)) to.set(i, v.push(m.v[i]) - 1); return to.get(i); })); return { v, t };
}

// how high the underside of a flight is that goes up in steps like its top: at t along it
export const lowOf = ({ M, R }, fl) => (t) => { let h = fl.k ? fl.h0 - M.tt - M.waist : 0; for (let i = 0; i < fl.n; i++) if (t > fl.ts[i] + I(M.rt) + I(M.waist)) h = fl.h0 + (i + 1) * R - M.tt - M.waist; return Math.max(0, h); };
// ---------- the parts ----------
const made = new WeakMap();
export function partsOfStair(pl, ctx = {}) {
  if (!pl?.build) return { parts: [], notes: [], say: 'This stair has no make of its own: it is drawn as before' };
  const key = ctx.guards?.length ? null : pl, slot = ctx.draft ? 'draft' : 'full', had = key && made.get(key)?.[slot]; if (had) return had; let r; try { r = build(pl, ctx); } catch (e) { r = { parts: [], notes: [], say: 'This stair could not be made: its numbers contradict each other', error: String(e?.stack || e) }; }
  if (key) made.set(key, { ...(made.get(key) || {}), [slot]: r }); return r;
}
function build(pl, ctx) {
  const lay = layoutOf(pl, ctx), { M, R, notes } = lay; if (lay.say) return { parts: [], notes, say: lay.say };
  const B = pl.build, parts = [], bad = [], F = M.F, last = lay.flights[lay.flights.length - 1], own = pl.mat || (M.strings ? 'wood' : 'concrete'), stone = F?.mat || own, cap1 = (s) => s[0].toUpperCase() + s.slice(1);
  const put = (id, part, group, name, mat, m, more = {}, less = null) => { if (!m) return null; if (less && !m.say) { const c = minus(m, [less]); if (!c.say) m = c; } if (m.say || !m.t.length) { bad.push(`${name}: ${m.say || 'nothing left of it'}`); return null; } const p = { id, part, group, name, mat, v: m.v, t: m.t, meets: [], ...more }; parts.push(p); return p; }, meet = (a, ...ids) => { if (a) for (const id of ids) if (!a.meets.includes(id)) a.meets.push(id); };
  const { tt, rt, nose, round, gap } = M, nt = I(nose), curvy = (fl) => fl.bits.some((b) => b.f.c || b.f.line || b.f.half.same === false);

  // where the ends of the treads lie: on the faces of the walls, or let into the stringers beside them
  const strings = ['l', 'r'].map((x) => lay.side[`string-${x}`]);
  for (const fl of lay.flights) fl.let = strings.map((w, k) => { if (!w) return fl.edge[k]; const by = new Map(w.N.filter((q) => q.fl === fl).map((q) => [q.t, q])), P = fl.st.map((t, i) => { const e = (k ? fl.pr : fl.pl)[i], q = by.get(t) || (t < 0 ? by.get(fl.st.find((s) => s >= 0)) : null); if (!q || q.cor) return e; const f = (k ? fl.pl : fl.pr)[i], u = sub(e, f), l = len(u) || 1, d = sub(q.o, q.i).map((v) => v * M.house / M.ts), dn = d[0] * q.n[0] + d[1] * q.n[1], g = dn / Math.max((u[0] * q.n[0] + u[1] * q.n[1]) / l, 0.3); return [e[0] + u[0] / l * g, e[1] + u[1] / l * g]; });      // on, along the tread's own line, till it is let in as deep as it should be; at a corner of the stringer, not at all
    return (t) => { let a = 0, b = fl.st.length - 1; while (b - a > 1) { const c = (a + b) >> 1; if (fl.st[c] <= t) a = c; else b = c; } return mix(P[a], P[b], clamp((t - fl.st[a]) / (fl.st[b] - fl.st[a]), 0, 1)); }; });
  const housed = [];

  for (const fl of lay.flights) {
    const { L, e, ts, n, h0, k } = fl, z = (i) => h0 + (i + 1) * R, base = k ? h0 - tt : 0, run = (i) => { for (const b of fl.bits) if (ts[i] < b.a + b.len - 1e-6 || b === fl.bits[fl.bits.length - 1]) return b.f.k ?? fl.runs[0]; return fl.runs[0]; }, gd = gap ? I(gap.d) : 0, set = Math.max(I(rt), gd), no = (i) => fl.i0 + i + 1, Eof = (i) => (M.strings && (fl.last || i < n - 1) ? fl.let : fl.edge);
    const twist = curvy(fl) ? clamp(Math.ceil(Math.max(...fl.st.map((t, i) => (i ? Math.abs(len(sub(fl.pl[i], fl.pl[i - 1])) - len(sub(fl.pr[i], fl.pr[i - 1]))) : 0))) * CELL * 3.2), 1, 10) : 1;
    // ----- the waist: steps on top, one sheet or the same steps below -----
    if (!M.strings) {
      const X = new Set([0, L + e]), th = I(M.waist); for (let i = 0; i < n; i++) { X.add(ts[i] + I(rt)); X.add(ts[i] + set); if (M.stepped) X.add(ts[i] + I(rt) + th); } if (fl.off) X.add(fl.off);
      const T = [...X].filter((t) => t >= 0 && t <= L + e + 1e-9).sort((a, b) => a - b), top = (t) => { let h = base; for (let i = 0; i < n; i++) { if (t > ts[i] + set) h = z(i) - tt; else if (t > ts[i] + I(rt)) h = z(i) - tt - gap.h; } return h; }, low = lowOf(lay, fl);
      const Z = []; for (let i = 1; i < T.length; i++) { const m = (T[i] + T[i - 1]) / 2, hi = top(m); Z.push({ a: T[i - 1], b: T[i], hi, lo: M.stepped ? low(m) : (t) => Math.min(fl.under(t), hi) }); }
      const w = put(`waist:${k}`, 'waist', 'structure', lay.flights.length > 1 ? `Waist, flight ${k + 1}` : 'Waist', own, bar(fl.edge, fl.st, Z, M.stepped ? 1 : twist), { smooth: true, run: fl.runs[0] }); meet(w, ...(lay.lands[k] ? [`landing:${k}`] : []), ...(k ? [`landing:${k - 1}`] : []));
    }
    // the ends of something thin stop where it would run out to nothing, at the tip of a wedge. thin: the share of its depth that its thinnest part has
    const tipped = (E, a, b, thin = 1) => { const lim = Math.max(0.05, 0.018 / thin), w = [0, 1].map((q) => len(sub(E[q](b), E[q](a))) * CELL), f = [0, 1].map((q) => (w[q] < lim && w[1 - q] > lim * 1.2 ? (lim - w[q]) / (w[1 - q] - w[q]) : 0)); return [0, 1].map((q) => (f[q] ? (t) => mix(E[q](t), E[1 - q](t), f[q]) : E[q])); };
    // ----- risers, treads and the light under their nosings -----
    for (let i = 0; i < n; i++) {
      const at = ts[i], E = Eof(i), end = i === n - 1, s = no(i), hi = z(i), more = { run: run(i), i: s };
      if (rt > 0) { const a = at, b = at + I(rt), lo = i ? z(i - 1) - tt : base, Z = !gap ? [{ a, b, lo, hi: hi - tt }] : gd >= I(rt) - 1e-6 ? [{ a, b, lo, hi: hi - tt - gap.h }] : [{ a, b: a + gd, lo, hi: hi - tt - gap.h }, { a: a + gd, b, lo, hi: hi - tt }]; const p = put(`riser:${s}`, 'riser', 'finish', `Riser ${s}`, stone, bar(tipped(E, a, b, Z.length > 1 ? Math.min(gd, I(rt) - gd) / I(rt) : 1), fl.st, Z), more); if (p) { if (E !== fl.edge) housed.push(p); meet(p, `tread:${s}`, `tread:${s - 1}`, `waist:${k}`); } }
      if (tt > 0) {
        const a = at - nt, b = end ? L + e - (fl.last ? I(0.125) : 0) : ts[i + 1], N = M.notch, r1 = Math.min(round, tt / 2, (b - a) * CELL * 0.4), r0 = N ? Math.min(r1, N[0] + nose) : r1, u = 4, arc = (r) => Array.from({ length: u - 1 }, (_, j) => a + I(r * cos(j + 1, u))), rise = (r, t) => { const d = (t - a) * CELL; return d >= r ? r : Math.sqrt(Math.max(0, r * r - (r - d) ** 2)); };
        const cut = [a, a + I(r1), a + I(r0), ...(N ? [at + I(N[0]), at + I(N[0] + N[1])] : []), b].sort((x, y) => x - y), dn = Math.min(0.375, tt / 2), Z = []; for (let j = 1; j < cut.length; j++) { const m = (cut[j] + cut[j - 1]) / 2, inN = N && m > at + I(N[0]) && m < at + I(N[0] + N[1]); Z.push({ a: cut[j - 1], b: cut[j], lo: inN ? hi - tt + dn : (t) => hi - tt + r0 - rise(r0, t), hi: (t) => hi - r1 + rise(r1, t), more: [...arc(r1), ...arc(r0)] }); }
        const p = put(`tread:${s}`, 'tread', F ? 'finish' : 'structure', end ? (fl.last ? 'Top step, level with the floor' : `Step ${s}, onto the landing`) : `Tread ${s}`, stone, bar(E, fl.st, Z), { ...more, smooth: round > 0.05 }); if (p) { if (E !== fl.edge) housed.push(p); meet(p, `riser:${s}`, `riser:${s + 1}`, `waist:${k}`, 'side:l', 'side:r', 'string:l', 'string:r'); }
        if (M.under && (rt > 0 || !end)) { const [x0, x1, h] = N ? [at + I(N[0]), at + I(N[0] + N[1]), hi - tt + dn] : [at + gd - I(M.lw), at + gd, hi - tt]; const q = put(`light:${s}`, 'lightstrip', 'light', `Light under nosing ${s}`, 'light', bar(fl.edge, fl.st, [{ a: x0, b: x1, lo: h - (N ? 0.2 : 0.15), hi: h }]), { ...more, warm: B.light.warm || 2700 }); meet(q, `tread:${s}`); }
        if (end && fl.last) meet(put('joint', 'slabedge', 'finish', 'Joint against the floor', 'joint', bar(tipped(fl.edge, L + e - I(0.125), L + e), fl.st, [{ a: L + e - I(0.125), b: L + e, lo: hi - tt, hi: hi - 0.0625 }]), more), `tread:${s}`);
      }
    }
    if (M.strings && fl.last) put('trimmer', 'slabedge', 'structure', 'Trimmer at the head', own, bar(fl.edge, fl.st, [{ a: L + set, b: L + e, lo: fl.top - tt - 7.25, hi: fl.top - tt }]));
    if (M.lining) { let a = 0; while (a < L && fl.under(a) < 0.25) a += 0.05; put(`lining:${k}`, 'waist', 'finish', 'Lining under the steps', B.side?.l?.mat || B.side?.r?.mat || 'plaster', bar(fl.edge, fl.st, [{ a, b: L, lo: (t) => fl.under(t) + 0.5, hi: (t) => fl.under(t) + 0.5 + M.lining }], twist), { smooth: true, run: fl.runs[0] }); }
  }
  // ----- landings -----
  // a landing has a corner wherever a wall, a stringer or a flight beside it has one, in the very same place: else the edge between the two shows as a line of dots
  const pins = [...['l', 'r'].flatMap((x) => [lay.side[x], lay.side[`string-${x}`]].filter(Boolean).flatMap((w) => w.N.filter((q) => q.land != null || q.cor || q.t < 1e-6 || q.t > q.fl?.L - 1e-6).map((q) => q.i))), ...lay.lands.flatMap((l) => l.ring), ...lay.flights.flatMap((f) => [0, f.L, f.L + f.e].flatMap((t) => f.edge.map((e) => e(t))))];
  const pinned = (r) => { const R = r.map((p) => pins.find((q) => len(sub(p, q)) < 3e-4) || p); return R.flatMap((a, i) => { const b = R[(i + 1) % R.length], d = sub(b, a), l = len(d), on = l < 1e-6 ? [] : pins.map((q) => [((q[0] - a[0]) * d[0] + (q[1] - a[1]) * d[1]) / l, q]).filter(([u, q]) => u > 1e-3 && u < l - 1e-3 && Math.abs(d[0] * (q[1] - a[1]) - d[1] * (q[0] - a[0])) / l < 3e-4).sort((x, y) => x[0] - y[0]); return l < 1e-6 ? [] : [a, ...on.filter(([u], j) => !j || u - on[j - 1][0] > 1e-3).map(([, q]) => q)]; }); };
  for (const l of lay.lands) {
    const fl = lay.flights[l.k], low = M.strings ? l.top - tt - 6 : M.stepped ? Math.max(0, l.top - tt - M.waist) : Math.max(0, l.level);
    l.less(M.strings ? Math.max(I(rt), gap ? I(gap.d) : 0) : fl.e).forEach((r, i) => meet(put(`landing:${l.k}${i ? `.${i}` : ''}`, 'landing', 'structure', `Landing ${l.k + 1}`, own, slabOf(pinned(r), low, l.top - tt), { run: fl.runs[fl.runs.length - 1] }), `waist:${l.k}`, `waist:${l.k + 1}`));
    if (tt) l.less(fl.e).forEach((r, i) => put(`landtop:${l.k}${i ? `.${i}` : ''}`, 'landing', F ? 'finish' : 'structure', `Floor of landing ${l.k + 1}`, stone, slabOf(pinned(r), l.top - tt, l.top), { run: fl.runs[fl.runs.length - 1] }));
  }
  // ----- the pole a tight spiral turns round -----
  for (const [i, p] of lay.poles.entries()) { if (lay.wing[p.wall]) continue; const O = Array.from({ length: 48 }, (_, j) => [p.at[0] + p.r * Math.cos(Math.PI * j / 24), p.at[1] + p.r * Math.sin(Math.PI * j / 24)]); put(p.wall ? `side:${p.wall}` : `pole:${i}`, p.wall ? 'sidewall' : 'post', 'structure', p.wall ? `${p.wall === 'l' ? 'Left' : 'Right'} side wall, a solid round pole` : 'Pole', p.mat || own, slabOf(O, 0, p.top), { smooth: true }); }
  // ----- stringers: the treads and risers are let into them -----
  strings.forEach((w, k) => {
    if (!w) return; const x = 'lr'[k], N = w.N, NL = noseLine(lay, w.marks, w.soft * lay.flights[0].T), yz = (q) => { const b = NL(q.s) + 2; return [[0, w.under(q)], [M.ts, w.under(q, 1)], [M.ts, b], [0, b]]; };
    let m = along(N, yz); if (m && !m.say && housed.length && READY) { const c = minus(m, housed); if (!c.say) m = c; else bad.push(`stringer: ${c.say}`); } const p = put(`string:${x}`, 'stringer', 'structure', `${x === 'l' ? 'Left' : 'Right'} stringer`, own, m, { smooth: true }); meet(p, ...housed.map((h) => h.id));
  });

  // ----- side walls -----
  for (const x of ['l', 'r']) {
    const w = lay.side[x] || lay.wing[x]; if (!w) continue; const post = w.pole ? slabOf(Array.from({ length: 48 }, (_, j) => [w.pole.at[0] + w.pole.r * Math.cos(Math.PI * j / 24), w.pole.at[1] + w.pole.r * Math.sin(Math.PI * j / 24)]), 0, w.pole.top) : null, s = w.spec, sm = { smooth: true }, mat = s.mat || 'plaster', lit = M.lit.includes(x), last1 = lay.flights.length - 1;
    w.groove = s.groove && +s.groove.w > 0 ? { w: +s.groove.w, d: +s.groove.d || 0.5, at: +s.groove.at || 0 } : null; if (w.groove && w.groove.w + 0.4 > w.thick) { w.groove = null; notes.push(`The ${x === 'l' ? 'left' : 'right'} side wall is too thin for its groove: it is left out.`); }
    w.grooved = (q) => (w.round && (q.h != null || q.edge) ? 0 : 1);
    if (lit) { const NL = noseLine(lay, w.marks, 0.3 * lay.flights[0].T), a = lay.flights[0].ts[0], b = w.marks[last1].s1, up = nose * (R / (lay.flights[0].T * CELL)) + 0.45; w.litH = 0.75; w.litD = M.lw + 0.15; w.lit = (q) => (q.s >= a - 1e-6 && q.s <= b + 1e-6 && !q.out && q.h == null ? 1 : 0); const lit = w.lit; w.lit = (q) => (lit(q) && w.litAt(q) + w.litH < w.top(q.s) - capAt(w, q.th * CELL, q.s) - 0.2 ? 1 : 0); w.litAt = (q) => NL(clamp(q.s, a, b)) + up; }
    // where it runs into a guard its end is square over the floor above; through that floor it is as round as the opening that was left for it
    const soft = w.meet && !post && w.round ? { ...w, meet: null, plan: null } : null, through = (make, m) => { if (!soft || !m || m.say || !READY) return m; const o = make(soft, plan(soft)); if (!o || o.say) return m; const a = csg.trimmed(m, [0, 0, 1], pl.rise), b = csg.trimmed(o, [0, 0, -1], -pl.rise); if (a.say || b.say) return m; const j = joined([a, b]); return j.say ? m : j; };
    let N = plan(w), wallM = null; if (w.on?.closes) { // it comes back to a wall that stands: its end is cut to that wall's face, and joined to it
      const far = N[0].on, i = Math.max(2, N.findIndex((q) => (q.on ?? 0) < far - I(Math.max(30, 4 * w.thick)))), A = wallSkin(lay, w, N.slice(i - 1)), Z = wallSkin(lay, w, N.slice(0, i)); let m = A.say ? A : Z.say ? Z : null; const beside = parts.find((p) => p.id === `string:${x}`); if (!m) { const c = beside && w.thick < 4 ? minus(Z, [beside]) : Z; m = joined([A, c.say ? Z : c]); } if (m.say) { bad.push(`the end of a wall that closes on itself: ${m.say}`); m = A; } put(`side:${x}`, 'sidewall', 'structure', w.name, mat, m, sm); w.skipLining = far; wallM = m.say ? null : m; w.mesh = wallM; }
    else if (post) { const Z = wallSkin(lay, w, N), m = Z.say ? Z : joined([post, Z]); if (m.say) bad.push(`the wall that runs on from the pole: ${m.say}`); put(`side:${x}`, 'sidewall', 'structure', `${w.name}, a solid round pole that runs on as a wall`, mat, m.say ? post : m, sm); }
    else { w.mesh = through((q, n) => wallSkin(lay, q, n), wallSkin(lay, w, N)); put(`side:${x}`, 'sidewall', 'structure', w.name, mat, w.mesh, sm); if (w.mesh.say) w.mesh = null; }
    if (w.groove && s.groove.mat) for (const [i, Q] of runsOf(N, (q) => q.g?.f === 1).entries()) meet(put(`groove:${x}${i ? `.${i}` : ''}`, 'cap', 'finish', 'Strip in the groove', s.groove.mat, along(Q, (q) => [[q.g.y0, q.g.b], [q.g.y1, q.g.b], [q.g.y1, q.g.b + Math.min(0.2, w.groove.d / 2)], [q.g.y0, q.g.b + Math.min(0.2, w.groove.d / 2)]]), sm, post), `side:${x}`);
    // where a wall comes back to itself at a shallow angle, each lining ends before it touches the other stretch: it would run out in a sliver along its face. (At a square meeting it is cut to that face.)
    const mid = (q) => mix(q.i, q.o, 0.5), lt = +s.back?.thick || 0.5, ends = w.on?.closes && w.back ? [N.filter((q) => (q.on ?? 0) > w.skipLining - I(30)), N.filter((q) => (q.on ?? 0) < w.skipLining - I(Math.max(30, 4 * w.thick)))].map((L) => L.map(mid)) : null, runsInto = (q) => {
      if (!ends) return false; const L = ends[(q.on ?? 0) > w.skipLining - I(30) ? 1 : 0], v = sub(q.o, q.i), h = len(v), d = I(lt) / h, p = [q.o[0] + v[0] * d, q.o[1] + v[1] * d];
      return L.some((b, i) => { if (!i || toSeg(p, L[i - 1], b) > I(w.thick / 2 + lt + 0.5)) return false; const u = sub(b, L[i - 1]); return Math.abs(u[0] * v[0] + u[1] * v[1]) < 0.35 * h * len(u); }); };
    if (w.back) { const linings = (w, N) => runsOf(N, (q) => !runsInto(q) && (q.h == null || q.h > WRAP) && (q.xe == null || q.xe * CELL >= capRound(w, q.th * CELL) - 1e-6) && !(w.on?.closes && (q.on ?? 0) > w.skipLining - I(1.6 * w.thick + 2))).map((Q) => along(Q, (q) => { const th = q.th * CELL, a = below(w, q, 1) + (q.eb || 0), b = w.top(q.s) - Math.min(capAt(w, th, q.s), Math.max(0, (w.top(q.s) - Math.max(below(w, q), below(w, q, 1))) * 0.7)); const h = q.h ?? 1, y = th / 2 * (1 + h), y2 = y + around(w, th, h); return [[y, a], [y2, a], [y2, b], [y, b]]; })); linings(w, N).forEach((m, i) => meet(put(`lining:${x}${i ? `.${i}` : ''}`, 'cap', 'finish', `Lining of the ${x === 'l' ? 'left' : 'right'} side wall`, s.back.mat || 'steel', through((q, n) => linings(q, n)[i], m), sm, w.on?.closes ? wallM : post), `side:${x}`)); }
    if (lit) for (const [i, Q] of runsOf(N, (q) => w.lit(q) === 1).entries()) meet(put(`light:${x}${i ? `.${i}` : ''}`, 'lightstrip', 'light', `Light along the foot of the ${x === 'l' ? 'left' : 'right'} wall`, 'light', along(Q, (q) => { const z = w.litAt(q) + w.litH - 0.04, a = w.litD - M.lw - 0.04, b = w.litD - 0.04; return [[a, z - 0.15], [b, z - 0.15], [b, z], [a, z]]; }), { ...sm, warm: B.light.warm || 2700 }), `side:${x}`);
  }

  // ----- handrails, and what holds them -----
  for (const x of ['l', 'r']) {
    const r = lay.rail[x]; if (!r) continue; const P = r.P, O = outlineOf(P), q = r.spec, w = r.wall, mat = q.mat || 'steel', sg = x === 'l' ? -1 : 1, id = `rail:${x}`, over = (n) => (r.hold === 'top' && n.i ? [0, 1].map((j) => sg * (n.o[j] - n.i[j]) * 2 / n.th) : [0, 0]), T = lay.flights[0].T, D = +(q.off ?? 1.5) + P.w / 2, cut = w && w.round ? w.N[0].th / 2 + 0.05 : 0.05;
    // the line of the middle of its top, from the foot to the head, in inches
    let s0 = r.hold === 'top' ? w.s0 + cut + 0.1 + (w.on?.closes ? I(2.2 * w.thick + 4) : 0) : w ? Math.max(-T, w.on ? -1e9 : -w.past + cut + 0.1) : -I(M.lead), s1 = w ? w.s1 - (w.meet ? 0 : cut) : lay.flights[lay.flights.length - 1].e + r.marks[r.marks.length - 1].s1; if (r.steep && r.hold !== 'top') s1 = Math.min(s1, r.steep); if (q.end === 'wall' && w && r.hold !== 'top') { const back = I(Math.min(D * 0.75, 3) + P.w / 2 + 0.5); s0 += back; s1 -= back; }      // so far from the ends of the wall that the bend back to it, and all its width, meets the wall
    if (s0 < r.N[0].s) s0 = r.N[0].s; if (s1 > r.N[r.N.length - 1].s) s1 = r.N[r.N.length - 1].s;
    const V = r.N.filter((n) => n.s > s0 + 0.02 && n.s < s1 - 0.02), at = (s) => { let i = r.N.findIndex((n) => n.s > s); if (i < 0) i = r.N.length - 1; i = Math.max(1, i); const a = r.N[i - 1], b = r.N[i], f = clamp((s - a.s) / (b.s - a.s || 1), 0, 1); return { p: mix(a.o, b.o, f), over: mix(over(a), over(b), f), n: (f > 0.5 ? b : a).n, s, a: f > 0.5 ? b : a }; }; 
    const flat = [at(s0), ...V.map((n) => ({ p: n.o, over: over(n), n: n.n, s: n.s })), at(s1)].map((n) => Object.assign([n.p[0] * CELL, n.p[1] * CELL, r.z(n.s), n.s], { x: n.over })), up = flat.map((p, i) => { const a = flat[Math.max(0, i - 1)], b = flat[Math.min(flat.length - 1, i + 1)], h = len(sub(b, a)) || 1, k = (b[2] - a[2]) / h; return Object.assign([p[0], p[1], p[2], k], { x: p.x }); });
    const line = r.hold === 'top' ? up : sparse(filleted(up, 2.5));
    // its two ends
    for (const z of [0, 1]) {
      const A = z ? line[line.length - 1] : line[0], b = z ? line[line.length - 2] : line[1], h = len(sub(A, b)) || 1, d = [(A[0] - b[0]) / h, (A[1] - b[1]) / h], k = (A[2] - b[2]) / h, add = [];
      if (q.end === 'down' && r.hold !== 'top') { const rad = P.h / 2 + 1.5, a0 = Math.atan(k), m = 8, c = [A[0], A[1], A[2]]; let p = c, a = a0; const da = (-Math.PI / 2 - a0) / m; for (let j = 0; j < m; j++) { const e = a + da / 2, l = 2 * (rad + P.h / 2) * Math.sin(Math.abs(da) / 2); p = [p[0] + d[0] * l * Math.cos(e), p[1] + d[1] * l * Math.cos(e), p[2] + l * Math.sin(e)]; add.push(p); a += da; } add.push([p[0], p[1], p[2] - 1.5]); }
      else if (q.end === 'wall' && w && r.hold !== 'top' && Math.abs(k) < 1.1) { const nn = at(z ? s1 : s0).n, rad = Math.min(D * 0.75, 3), m = 7; let p = A; for (let j = 0; j < m; j++) { const e = Math.PI / 2 * (j + 0.5) / m, l = rad * 2 * Math.sin(Math.PI / 4 / m), y = [d[0] * Math.cos(e) + nn[0] * Math.sin(e), d[1] * Math.cos(e) + nn[1] * Math.sin(e)]; p = [p[0] + y[0] * l, p[1] + y[1] * l, p[2] + l * k * (1 - (j + 0.5) / m)]; add.push(p); } const go = D - rad + 0.12; add.push([p[0] + nn[0] * go, p[1] + nn[1] * go, p[2]]); }
      if (z) line.push(...add); else line.unshift(...add.reverse());
    }
    const local = (s, reach) => { const a = at(s).p, c = [a[0] * CELL, a[1] * CELL]; let i = 1, bd = 1e9; for (let j = 1; j < line.length; j++) { const p = line[j - 1], v = sub(line[j], p), h = len(v), u = h > 1e-9 ? clamp(((c[0] - p[0]) * v[0] + (c[1] - p[1]) * v[1]) / h / h, 0, 1) : 0, d = len(sub(mix(p, line[j], u), c)) + Math.abs(lerp(p[2], line[j][2], u) - r.z(s)) * 0.3; if (d < bd - 1e-9) { bd = d; i = j; } } let a0 = i - 1, a1 = i; while (a0 > 0 && len(sub(line[a0], c)) < reach) a0--; while (a1 < line.length - 1 && len(sub(line[a1], c)) < reach) a1++; return rail(line.slice(Math.max(0, a0 - 1), a1 + 2)); }, rail = (L) => tube(L, O, null, r.hold === 'top');
    let m = rail(line); if (q.end === 'wall' && w && r.hold !== 'top' && READY && !m.say) { const c = minus(m, [s0, s1].map((s) => piece(lay, { ...w, top: (t) => w.top(t) + 1 / 16 }, s, 9)).filter(Boolean)); if (!c.say) m = c; }      // a hair higher than the wall: where the rail is just as high, no film of it stays on top
    if (r.hold === 'top' && READY && !ctx.draft && w.mesh && !m.say) { const c = minus(m, [w.mesh]); if (!c.say) m = biggest(c); }      // it lies on the wall, warped as its top may be
    put(id, 'handrail', 'rail', r.name, mat, m, { smooth: true }); if (r.hold === 'top') { meet(parts[parts.length - 1], `side:${x}`); continue; } if (ctx.draft || !READY) continue;
    // ----- brackets off a wall, or posts on the steps -----
    const c = (s) => { const a = at(s), e = at(s + 0.05), f = at(s - 0.05), k = (r.z(s + 0.05) - r.z(s - 0.05)) / (len(sub(e.p, f.p)) * CELL || 1); return { ...a, k, x: a.p[0] * CELL, y: a.p[1] * CELL, top: r.z(s), mid: r.z(s) - P.h / 2 * Math.sqrt(1 + k * k), low: r.z(s) - P.h * Math.sqrt(1 + k * k) }; };
    const pole = lay.poles.find((p) => p.wall === x || p.side === x);
    const S = r.hold === 'brackets' ? [] : postsAt(lay, r, sg), slim = r.hold !== 'brackets' && S.length < 2;
    if (slim && !w && !pole) { parts.splice(parts.findIndex((p) => p.id === id), 1); notes.push(`${r.name} is left out: the steps are too narrow for posts there, and no wall stands beside them to hold it.`); continue; }
    if (r.hold === 'brackets' || slim || (pole && r.inn < I(6) && narrow(lay, r, sg) < 2.2)) {
      if (r.hold !== 'brackets') notes.push(`${r.name} is held off the ${pole ? 'pole' : 'wall'}: the steps are too narrow there for posts.`);
      const L0 = s0 + Math.min(I(9), (s1 - s0) * 0.12), L1 = s1 - Math.min(I(9), (s1 - s0) * 0.12), dist = flat.reduce((a, p, i) => a + (i ? len(sub(p, flat[i - 1])) : 0), 0), num = Math.max(2, Math.ceil(dist * 0.8 / clamp(+q.every || 36, 8, 96)) + 1);
      for (let i = 0; i < num; i++) {
        let s = lerp(L0, L1, i / (num - 1)); const near = r.N.find((n) => n.cor && Math.abs(n.s - s) < I(5)); if (near) s = near.s + (s < near.s ? -1 : 1) * I(5); const a = c(s), nn = [a.n[0], a.n[1], 0], zb = a.low - 1.9, host = pole ? null : piece(lay, w, s, 7), face = pole ? len(sub(a.p, pole.at)) * CELL - pole.r * CELL : D, topw = pole ? 1e9 : w.top(s) - capRound(w, w.thick); if (!pole && !host) continue; let L, foot, level = a.k > 1.2;      // level: it runs into the side of the rail, so it is thinner than that
        if (a.k > 1.2 && a.mid + 1.4 < topw) { L = [[a.x + nn[0] * (face + 0.25), a.y + nn[1] * (face + 0.25), a.mid], [a.x, a.y, a.mid]]; foot = disc([a.x + nn[0] * face, a.y + nn[1] * face, a.mid], nn.map((v) => -v), 1.25, -0.2, 0.25); }      // beside a pole it climbs steeply: straight out to it
        else if (zb + 1.4 < topw) { const rr = Math.min(1.25, face * 0.6), F0 = [a.x + nn[0] * (face + 0.25), a.y + nn[1] * (face + 0.25), zb], e = [a.x + nn[0] * rr, a.y + nn[1] * rr, zb]; L = [F0, e, ...[1, 2, 3, 4].map((j) => { const g = Math.PI / 8 * j; return [a.x + nn[0] * rr * (1 - Math.sin(g)), a.y + nn[1] * rr * (1 - Math.sin(g)), zb + rr * (1 - Math.cos(g))]; }), [a.x, a.y, a.mid]]; foot = disc([a.x + nn[0] * face, a.y + nn[1] * face, zb], nn.map((v) => -v), 1.25, -0.2, 0.25); }
        else { const wd = D + w.thick / 2, c0 = [a.x + nn[0] * wd, a.y + nn[1] * wd], zt = w.top(s), rr = Math.min(1.25, wd * 0.45, Math.max(0.3, (zb - zt) * 0.8)); if (zb < zt + 0.6) { level = true; L = [[c0[0], c0[1], zt - 1], [c0[0], c0[1], Math.max(zt + 0.4, a.mid)], [a.x, a.y, a.mid]]; } else L = [[c0[0], c0[1], zt - 1], [c0[0], c0[1], zb - rr], ...[1, 2, 3].map((j) => { const g = Math.PI / 8 * j; return [c0[0] - nn[0] * rr * (1 - Math.cos(g)), c0[1] - nn[1] * rr * (1 - Math.cos(g)), zb - rr + rr * Math.sin(g)]; }), [c0[0] - nn[0] * rr, c0[1] - nn[1] * rr, zb], [a.x + nn[0] * 0.8, a.y + nn[1] * 0.8, zb], [a.x + nn[0] * 0.23, a.y + nn[1] * 0.23, zb + 0.23], [a.x, a.y, zb + 0.8], [a.x, a.y, a.mid]]; foot = disc([c0[0], c0[1], zt], [0, 0, 1], Math.min(1.25, w.thick * 0.38), -1, 0.25); }
        const side = [-nn[1], nn[0], 0]; let g = joined([foot, rod(L, level ? Math.min(0.25, 0.3 * P.h) : 0.25, side)]); if (!g.say) g = minus(g, [local(s, 5), pole ? poleMesh(pole, a.k > 1.2 ? a.mid : zb) : host]); const b = put(`bracket:${x}:${i + 1}`, 'bracket', 'rail', `Bracket ${i + 1}`, mat, g.say ? g : biggest(g), { smooth: true }); meet(b, id, `side:${x}`); }
    } else {
      const rad = 0.5;
      const o = RODS.map(([a, b]) => [a * rad, b * rad]);
      S.forEach(([s, z0], i) => { const a = c(s), seg = [[a.x, a.y, z0], [a.x, a.y, a.mid]]; if (a.mid - z0 < 4) return; const g = minus(skin(seg.map((p) => o.map(([u, v]) => back([p[0] + u, p[1] + v, p[2]]))), [o, o]), [local(s, 5)]); meet(put(`post:${x}:${i + 1}`, 'post', 'rail', `Post ${i + 1}`, mat, g.say ? g : biggest(g), { smooth: true }), id); });
    }
  }
  if (bad.length) notes.push(...bad); return { parts, notes, ...(bad.length ? { bad } : {}) };
}
// how deep a step is where a rail stands (the least, inches)
const narrow = (lay, r, sg) => Math.min(...lay.flights.map((fl) => Math.min(...fl.ts.slice(0, -1).map((t, i) => { const h = fl.half(t)[sg < 0 ? 0 : 1] - r.inn; return (1 - sg * fl.bend(t) * h) * (fl.ts[i + 1] - t) * CELL; }))));
// how far p is from the line from a to b
const toSeg = (p, a, b) => { const v = sub(b, a), w = sub(p, a), q = v[0] * v[0] + v[1] * v[1], t = q ? clamp((v[0] * w[0] + v[1] * w[1]) / q, 0, 1) : 0; return len(sub(w, [v[0] * t, v[1] * t])); };
const poleMesh = (p, z) => slabOf(Array.from({ length: 48 }, (_, j) => [p.at[0] + p.r * Math.cos(Math.PI * j / 24), p.at[1] + p.r * Math.sin(Math.PI * j / 24)]), z - 6, z + 6);
// a short piece of a side wall round s, to cut a bracket's foot to: the same corners as the wall has
function piece(lay, w, s, reach) { const N = plan(w); let i = N.findIndex((q) => q.s > s); if (i < 0) i = N.length - 1; let a = Math.max(0, i - 1), b = i; const c = mix(mix(N[a].i, N[a].o, 0.5), mix(N[b].i, N[b].o, 0.5), clamp((s - N[a].s) / (N[b].s - N[a].s || 1), 0, 1)); const far = (q) => len(sub(mix(q.i, q.o, 0.5), c)) * CELL > reach; while (a > 0 && !far(N[a])) a--; while (b < N.length - 1 && !far(N[b])) b++; if (b - a < 1) return null; const m = wallSkin(lay, w, N.slice(a, b + 1)); return m.say ? null : m; }
// of what is left after a cut, the piece that counts: crumbs on the far side of a rail or a wall are dropped
function biggest(m) {
  const p = m.v.map((_, i) => i), find = (i) => { while (p[i] !== i) i = p[i] = p[p[i]]; return i; }; for (const [a, b, c] of m.t) { p[find(a)] = find(b); p[find(b)] = find(c); } const G = new Map(); for (const t of m.t) { const g = find(t[0]); if (!G.has(g)) G.set(g, []); G.get(g).push(t); } if (G.size < 2) return m;
  const best = [...G.values()].map((t) => ({ t, v: volume({ v: m.v, t }) })).sort((a, b) => b.v - a.v)[0].t, at = new Map(), v = []; return { t: best.map((t) => t.map((i) => { if (!at.has(i)) at.set(i, v.push(m.v[i]) - 1); return at.get(i); })), v };
}

// ---------- for whoever draws them ----------
// a normal for every corner of every triangle (9 numbers a triangle, in feet space: x, up, y as the 3D view has them), shared where the surface goes on, not where it turns by more than `deg`.
// With `positions` the same way, a part can go straight into a BufferGeometry: { pos, nor }, inches up and cells across turned into feet
export function shaded(part, deg = 32, FT = 0.5) {
  const V = part.v.map(([x, y, z]) => [x * FT, z / 12, y * FT]), T = part.t, N = [], C = Math.cos(deg * Math.PI / 180), pos = new Float32Array(T.length * 9), nor = new Float32Array(T.length * 9), at = V.map(() => []);
  T.forEach(([a, b, c], i) => { const p = V[a], q = V[b], r = V[c], n = v3.x(v3.sub(r, p), v3.sub(q, p)), l = Math.hypot(...n) || 1; N.push([n[0] / l, n[1] / l, n[2] / l]); at[a].push(i); at[b].push(i); at[c].push(i); });
  const ang = (i, k) => { const t = T[i], p = V[t[k]], u = v3.unit(v3.sub(V[t[(k + 1) % 3]], p)), w = v3.unit(v3.sub(V[t[(k + 2) % 3]], p)); return Math.acos(clamp(v3.dot(u, w), -1, 1)); }, A = T.map(([a, b, c], i) => { const w = Math.min(0.08, Math.hypot(...v3.x(v3.sub(V[b], V[a]), v3.sub(V[c], V[a])))) + 1e-9; return [ang(i, 0) * w, ang(i, 1) * w, ang(i, 2) * w]; });      // a face of less than 6 square inches counts for less: a small round at its edge does not darken a whole wall
  T.forEach((t, i) => { for (let k = 0; k < 3; k++) { let s = [0, 0, 0]; for (const j of at[t[k]]) if (v3.dot(N[i], N[j]) > C) s = v3.add(s, N[j], A[j][T[j].indexOf(t[k])]); s = v3.unit(s); const o = i * 9 + (2 - k) * 3; pos.set(V[t[k]], o); nor.set(s, o); } });
  return { pos, nor };
}
