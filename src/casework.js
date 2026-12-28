// casework.js: closets and cabinets drawn as one line (2026-12-23). A run is the line of its back, along the walls or free on the floor, and which
// side of that line it stands on. Everything else is worked out from the line: the corners are mitred, so the case, its worktop, its shelf and its
// hanging rail go round them in one piece, and the doors are shared out between the corners. Nothing is placed piece by piece, so nothing can
// fail to line up. Lines are in plan cells (6 in), heights and depths in inches.
//
//   { id, kind, pts: [[x, y], ...], side: 1 | -1, d, h, z, front, unit?, two?, fit?: [{ k, at, w }], look?: { color, top }, lock?, hide? }
//   pts   the back, corner by corner        side  1: it stands to the right of the line as it was drawn (y points down), -1: to the left
//   d, h  depth and height                  z     how far off the floor it hangs
//   unit  the widest a door may be          two   two hanging rails, one over the other
//   fit   what is let into it: k 'sink' | 'hob' | 'dish' (a dishwasher, the counter runs on over it) | 'gap' (room for an appliance), at: its middle, in inches along the back from the start
import { RULES } from './rules.js';

const CELL = 6, EPS = 1e-6;
export const KINDS = {
  closet: { t: 'Closet', d: 24, h: 90, z: 0, front: 'slide', fronts: ['slide', 'doors', 'open'], tag: 'storage', clear: 'storageFront' },
  shelves: { t: 'Shelves', d: 12, h: 84, z: 0, front: 'open', fronts: ['open', 'doors'], tag: 'storage', clear: 'storageFront' },
  base: { t: 'Counter', d: 24, h: 36, z: 0, front: 'doors', fronts: ['doors', 'drawers', 'open'], tag: 'counter', clear: 'counterFront', top: true },
  upper: { t: 'Wall cabinets', d: 13, h: 36, z: 54, front: 'doors', fronts: ['doors', 'open'], tag: 'storage', clear: null },
  tall: { t: 'Tall cabinets', d: 24, h: 90, z: 0, front: 'doors', fronts: ['doors', 'open'], tag: 'storage', clear: 'storageFront' },
};
export const FRONTS = { slide: 'Sliding doors', doors: 'Doors', drawers: 'Drawers', open: 'No doors' };
export const FITS = { sink: { t: 'Sink', w: 33 }, hob: { t: 'Cooktop', w: 30 }, dish: { t: 'Dishwasher', w: 24 }, gap: { t: 'Gap for an appliance', w: 30 } };
export const LIMITS = { d: [6, 48], h: [6, 180], z: [0, 144], unit: [9, 60], w: [9, 96] };
export const START = (kind = 'closet') => { const k = KINDS[kind] || KINDS.closet; return { kind, d: k.d, h: k.h, z: k.z, front: k.front }; };
/** The same run as another kind: the sizes of its new kind, its line and its side kept. */
export const asKind = (c, kind) => ({ ...START(kind), two: null, unit: null, fit: kind === 'base' ? c.fit || null : null });

const sub = (a, b) => [a[0] - b[0], a[1] - b[1]], dot = (a, b) => a[0] * b[0] + a[1] * b[1], cross = (a, b) => a[0] * b[1] - a[1] * b[0], add = (p, u, k) => [p[0] + u[0] * k, p[1] + u[1] * k], len = (v) => Math.hypot(v[0], v[1]);
const tidy = (v) => Math.round(v * 1e6) / 1e6;
/** Points without doubles, and without ones that lie on a straight side. */
export function lineOf(pts) {
  const P = []; for (const p of pts) if (!P.length || len(sub(p, P[P.length - 1])) > 1e-4) P.push([tidy(p[0]), tidy(p[1])]);
  for (let i = P.length - 2; i > 0; i--) { const a = sub(P[i], P[i - 1]), b = sub(P[i + 1], P[i]); if (Math.abs(cross(a, b)) < 1e-5 * len(a) * len(b) && dot(a, b) > 0) P.splice(i, 1); }
  return P;
}
const cut = (a, b, c, d) => { const r = sub(b, a), s = sub(d, c), k = cross(r, s); if (Math.abs(k) < 1e-12) return false; const t = cross(sub(c, a), s) / k, u = cross(sub(c, a), r) / k; return t > EPS && t < 1 - EPS && u > EPS && u < 1 - EPS; };

/** The run worked out: its sides, its corners, its outline, its doors. say: why it cannot be built, if it cannot. */
export function solve(c) {
  const P = lineOf(c.pts || []), n = P.length - 1, s = c.side < 0 ? -1 : 1, D = c.d / CELL, U = [], N = [], L = [], S = [0], M = []; let say = null;
  if (n < 1) return { P, n: 0, D, U, N, L, S, M, outline: [], built: [], units: [], fits: [], spans: [], say: 'It has no length', length: 0 };
  for (let i = 0; i < n; i++) { const v = sub(P[i + 1], P[i]), l = len(v), u = [v[0] / l, v[1] / l]; U.push(u); N.push([-u[1] * s, u[0] * s]); L.push(l); S.push(S[i] + l); }
  // the corner at P[i], drawn out to one unit of depth along its mitre
  for (let i = 1; i < n; i++) { const k = 1 + dot(N[i - 1], N[i]); if (k < 0.12) say ||= 'It turns back on itself too sharply to be built'; M[i] = [(N[i - 1][0] + N[i][0]) / Math.max(k, 0.12), (N[i - 1][1] + N[i][1]) / Math.max(k, 0.12)]; }
  const lean = (i, j) => (M[j] ? dot(M[j], U[i]) : 0), lo = (i, t) => (i > 0 ? lean(i, i) * t : 0), hi = (i, t) => L[i] + (i < n - 1 ? lean(i, i + 1) * t : 0);      // where side i starts and ends, t deep
  const inner = (j) => j > 0 && j < n && lean(j, j) > 1e-6;      // the front is on the inside of this corner
  const at = (i, a, t) => add(add(P[i], U[i], a), N[i], t);
  // a strip of the run between two depths, from one place along it to another, round every corner between them
  const band = (t0, t1, from = [0, 0], to = [n - 1, L[n - 1]]) => { const go = (t) => [at(from[0], from[1], t), ...Array.from({ length: to[0] - from[0] }, (_, k) => add(P[from[0] + 1 + k], M[from[0] + 1 + k], t)), at(to[0], to[1], t)]; return [...go(t1), ...go(t0).reverse()]; };
  const fill = RULES.caseCorner.value / CELL;
  for (let i = 0; i < n && !say; i++) { const need = ((inner(i) ? 1 : 0) + (inner(i + 1) ? 1 : 0)) * fill + 1 / CELL; if (hi(i, D) - lo(i, D) < need - 1e-9) { const short = (need - (hi(i, D) - lo(i, D))) * CELL; say = n > 1 ? `One side is ${Math.ceil(short - 1e-6)} in too short to turn its corner at this depth` : 'It is too short to build'; } }
  const outline = band(0, D);
  if (!say) for (let i = 0; i < outline.length && !say; i++) for (let j = i + 2; j < outline.length; j++) { if (i === 0 && j === outline.length - 1) continue; if (cut(outline[i], outline[(i + 1) % outline.length], outline[j], outline[(j + 1) % outline.length])) { say = 'It crosses itself'; break; } }
  // what is let into it, each on one side and clear of the corners
  const fits = (c.fit || []).map((f, idx) => { const m = f.at / CELL, w = f.w / CELL, i = Math.max(0, S.findIndex((q, k) => k < n && m <= S[k + 1] + EPS)), a = m - S[i] - w / 2, b = a + w; return { ...f, idx, i, a, b, ok: m >= -EPS && m <= S[n] + EPS && a >= Math.max(0, lo(i, D)) - EPS && b <= Math.min(L[i], hi(i, D)) + EPS }; });
  for (const f of fits) if (f.ok && fits.some((g) => g !== f && g.ok && g.idx < f.idx && g.i === f.i && g.a < f.b - EPS && f.a < g.b - EPS)) f.ok = false;
  // the lengths that are built: all of it, less the gaps
  const gaps = fits.filter((f) => f.ok && f.k === 'gap').sort((p, q) => p.i - q.i || p.a - q.a), spans = []; let now = [0, 0]; const put = (to) => { if (now[0] < to[0] || to[1] - now[1] > 1e-4) spans.push([now, to]); }; for (const g of gaps) { put([g.i, g.a]); now = [g.i, g.b]; } put([n - 1, L[n - 1]]);
  // doors and drawers: every side is shared out between its corners, its ends and what is let into it
  const units = [], front = c.front || 'doors', most = c.unit || (front === 'open' ? RULES.caseSpan.value : front === 'slide' ? RULES.caseDoor.slide : front === 'drawers' ? RULES.caseDoor.drawer : RULES.caseDoor.value), end = 0.75 / CELL;
  if (!say) for (let i = 0; i < n; i++) {
    const a0 = lo(i, D) + (inner(i) ? (front === 'open' ? 0 : fill) : end), b0 = hi(i, D) - (inner(i + 1) ? (front === 'open' ? 0 : fill) : end); let a = a0; const free = [];
    for (const f of fits.filter((q) => q.ok && q.i === i).sort((p, q) => p.a - q.a)) { free.push([a, f.a - (f.k === 'gap' ? end : 0)]); if (f.k !== 'gap') units.push({ i, a: f.a, b: f.b, k: f.k }); a = f.b + (f.k === 'gap' ? end : 0); } free.push([a, b0]);
    for (const [p, q] of free) { const w = q - p; if (w * CELL < 5) { if (w * CELL > 0.3) units.push({ i, a: p, b: q, k: 'blank' }); continue; } const m = Math.max(front === 'slide' && w * CELL > 30 ? 2 : 1, Math.ceil((w * CELL) / most - 1e-6)); for (let k = 0; k < m; k++) units.push({ i, a: p + (w * k) / m, b: p + (w * (k + 1)) / m, k: front, no: k, of: m }); }
  }
  const built = say ? [] : spans.map(([p, q]) => band(0, D, p, q));      // its outlines, less the gaps: what really stands there
  return { P, n, s, D, U, N, L, S, M, lo, hi, at, band, inner, outline, built, units, fits, spans, gaps, say, length: S[n] * CELL, fill, corners: Array.from({ length: Math.max(0, n - 1) }, (_, k) => k + 1) };
}

/** Every piece of it, each an outline on the plan (cells) and the heights it stands between (inches): the same list makes the 3D view, the sections and the elevations. */
export function partsOf(c, Q = solve(c)) {
  if (Q.say || !Q.n) return []; const K = KINDS[c.kind] || KINDS.closet, z0 = c.z || 0, z1 = z0 + c.h, D = Q.D, e = (v) => v / CELL, out = [], put = (ring, a, b, m, more) => { if (b - a > 0.01 && ring.length > 2) out.push({ ring, z0: a, z1: b, m, ...more }); };
  const face = (i, a, b, t0, t1) => [Q.at(i, a, t1), Q.at(i, b, t1), Q.at(i, b, t0), Q.at(i, a, t0)], stands = z0 < 1, toe = stands ? RULES.caseToe.value : 0, thick = 0.75, top = K.top ? RULES.caseTop.value : 0, ends = Q.spans.flatMap(([p, q]) => [[p, 1], [q, -1]]);
  const strip = (t0, t1, a, b, m) => { for (const [p, q] of Q.spans) put(Q.band(t0, t1, p, q), a, b, m); };
  if (c.front === 'open') {      // no doors: boards at the ends and between, a shelf and a rail that run on round the corners
    const boards = []; for (const [p, k] of ends) boards.push([p[0], p[1] + (k > 0 ? 0 : -e(thick)), p[1] + (k > 0 ? e(thick) : 0)]);
    for (const u of Q.units) if (u.k === 'open' && u.no > 0) boards.push([u.i, u.a - e(thick / 2), u.a + e(thick / 2)]); for (const [i, a, b] of boards) put(face(i, a, b, 0, D), z0, z1 - top - thick, 'body');
    strip(0, D, z1 - top - thick, z1 - top, 'body'); if (stands) strip(0, D - e(1), 0, toe, 'body'); else strip(0, D, z0, z0 + thick, 'body');
    if (c.kind === 'closet' || c.kind === 'tall') {
      const rails = c.two ? RULES.caseRail.two : [RULES.caseRail.value], hi = z1 - thick; for (const r of rails.filter((r) => r < hi - 4)) { strip(D / 2 - e(0.6), D / 2 + e(0.6), z0 + r - 1.2, z0 + r, 'metal'); hung(c, Q, z0 + r, rails.length > 1 ? 30 : 40, put, face, e); }
      const s = Math.max(...rails) + 3; if (z0 + s < hi - 8) strip(0, D - e(2), z0 + s, z0 + s + thick, 'body');
    } else { const inner = z1 - top - thick - toe - z0, k = Math.max(1, Math.round(inner / 14)); for (let j = 1; j < k; j++) strip(0, D - e(0.5), z0 + toe + (inner * j) / k, z0 + toe + (inner * j) / k + thick, 'body'); }
  } else {
    if (stands) strip(0, D - e(RULES.caseToe.depth), 0, toe, 'dark'); const slide = c.front === 'slide', deep = e(slide ? 2 * thick + 0.25 : thick), a = z0 + toe, b = z1 - top, gap = 0.1;
    for (const [p, q] of Q.spans) put(Q.band(0, D - deep, p, q), a, b, 'body', { core: slide ? 2 * thick + 0.25 : thick });
    // the strips in the corners, mitred, and the ends: they close the front between the doors
    for (const j of Q.corners) if (Q.inner(j)) { const f = Q.fill, p = Q.hi(j - 1, D) - f, q = Q.lo(j, D) + f, m = (t) => add(Q.P[j], Q.M[j], t); put([Q.at(j - 1, p, D), m(D), Q.at(j, q, D), Q.at(j, q, D - deep), m(D - deep), Q.at(j - 1, p, D - deep)], a, b, 'body'); }
    for (const [p, k] of ends) put(face(p[0], p[1] + (k > 0 ? 0 : -e(thick)), p[1] + (k > 0 ? e(thick) : 0), D - deep, D), a, b, 'body');
    for (const j of Q.corners) if (!Q.inner(j)) { const f = e(thick), p = Q.hi(j - 1, D) - f, q = Q.lo(j, D) + f, m = (t) => add(Q.P[j], Q.M[j], t); put([Q.at(j - 1, p, D), m(D), Q.at(j, q, D), Q.at(j, q, D - deep), m(D - deep), Q.at(j - 1, p, D - deep)], a, b, 'body'); }
    const pull = (u, x, z, wide) => put(wide ? face(u.i, x - e(2.5), x + e(2.5), D, D + e(0.9)) : face(u.i, x - e(0.25), x + e(0.25), D, D + e(0.9)), z, z + (wide ? 0.5 : 6), 'metal');
    const door = (u, za, zb, t1 = D, hinge = 0) => { put(face(u.i, u.a + e(gap), u.b - e(gap), t1 - e(thick), t1), za + gap, zb - gap, 'front'); if (!slide) pull(u, hinge ? u.a + e(1.6) : u.b - e(1.6), c.kind === 'base' ? zb - 9 : c.kind === 'upper' ? za + 3 : Math.min(zb - 9, Math.max(za + 3, z0 + 38)), false); };
    const drawer = (u, za, zb) => { put(face(u.i, u.a + e(gap), u.b - e(gap), D - e(thick), D), za + gap, zb - gap, 'front'); pull(u, (u.a + u.b) / 2, zb - Math.min(3, (zb - za) / 2), true); };
    for (const u of Q.units) {
      if (u.k === 'gap') continue; if (u.k === 'blank') { put(face(u.i, u.a, u.b, D - deep, D), a, b, 'body'); continue; }
      if (u.k === 'slide') { const back = u.no % 2, o = e(0.5), w = { ...u, a: u.a - (u.no ? o : 0), b: u.b + (u.no < u.of - 1 ? o : 0) }; door(w, a, b, back ? D - e(thick + 0.25) : D); continue; }
      if (u.k === 'drawers') { const h = b - a, first = Math.min(6.5, h / 3), n = Math.max(1, Math.round((h - first) / 12)); drawer(u, b - first, b); for (let j = 0; j < n; j++) drawer(u, a + ((h - first) * j) / n, a + ((h - first) * (j + 1)) / n); continue; }
      if (u.k === 'dish') { put(face(u.i, u.a + e(gap), u.b - e(gap), D - e(thick), D), a + gap, b - gap, 'metal'); pull(u, (u.a + u.b) / 2, b - 4, true); continue; }
      const pair = u.k === 'sink' || u.k === 'hob', L = pair && (u.b - u.a) * CELL > 21 ? [{ ...u, b: (u.a + u.b) / 2, no: 0, of: 2 }, { ...u, a: (u.a + u.b) / 2, no: 1, of: 2 }] : [u];
      for (const q of L) { const h = q.of > 1 ? q.no % 2 : 0; if (c.kind === 'base' && !pair && b - a > 24) { drawer(q, b - 6.5, b); door(q, a, b - 6.5, D, h); } else if (c.h > 72) { const m = z0 + Math.min(84, c.h - 14) - (c.h > 96 ? 0 : 12); door(q, a, m, D, h); put(face(q.i, q.a + e(gap), q.b - e(gap), D - e(thick), D), m + gap, b - gap, 'front'); } else door(q, a, b, D, h); }
    }
  }
  if (K.top) { const o = RULES.caseTop.over / CELL; for (const [p, q] of Q.spans) put(Q.band(0, D + o, p, q), z1 - top, z1, 'top'); for (const f of Q.fits) if (f.ok && f.k !== 'gap' && f.k !== 'dish') { const m = f.k === 'sink' ? 2.5 : 1.5; put(face(f.i, f.a + e(m), f.b - e(m), e(3), D - e(2)), z1, z1 + (f.k === 'sink' ? 0.35 : 0.5), f.k === 'sink' ? 'metal' : 'dark'); if (f.k === 'sink') { const x = (f.a + f.b) / 2; put(face(f.i, x - e(0.6), x + e(0.6), e(1.4), e(2.6)), z1, z1 + 12, 'metal'); put(face(f.i, x - e(0.45), x + e(0.45), e(2), e(9)), z1 + 11, z1 + 12, 'metal'); } } }
  return out;
}
/** The run cut level at top (inches), as the walls are: what hangs above it is gone, and what goes through it ends there with a face of its own ('cut'). A closet or cabinet
 *  with doors is one block when it is whole; cut open it shows what is in it. */
export function cutParts(c, top, Q = solve(c)) {
  const all = partsOf(c, Q), core = all.find((q) => q.core && q.z0 < top - 0.01 && q.z1 > top + 0.01), out = []; let L = all;
  if (core) { const inside = { ...c, front: 'open', kind: c.kind === 'closet' ? 'closet' : 'shelves', d: c.d - core.core, fit: null }, q = solve(inside); if (!q.say) L = [...all.filter((x) => !x.core), ...partsOf(inside, q)]; }
  for (const q of L) {
    if (q.z0 >= top - 0.01) continue; if (q.z1 <= top + 0.01) { out.push(q); continue; }
    if (!['body', 'front'].includes(q.m)) { out.push({ ...q, z1: top }); continue; } const lid = Math.min(0.1, (top - q.z0) / 2); out.push({ ...q, z1: top - lid }, { ...q, z0: top - lid, z1: top, m: 'cut', bare: true });
  } return out;
}
// what hangs on the rail: thin and a little uneven, so that an open closet reads as one. The same every time for the same run
function hung(c, Q, top, drop, put, face, e) {
  let r = 7; for (const ch of String(c.id || 'x')) r = (r * 31 + ch.charCodeAt(0)) % 2147483647; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647, D = Q.D, w = Math.min(9.5, c.d / 2 - 1);
  for (let i = 0; i < Q.n; i++) { let a = Math.max(Q.lo(i, D), Q.lo(i, D / 2)) + e(3); const b = Math.min(Q.hi(i, D), Q.hi(i, D / 2)) - e(3); while (a < b - e(2)) { if (rnd() < 0.1) { a += e(6 + rnd() * 8); continue; } const t = e(0.8 + rnd() * 1.1); if (!Q.gaps.some((g) => g.i === i && a < g.b + e(2) && a + t > g.a - e(2))) put(face(i, a, a + t, D / 2 - e(w), D / 2 + e(w)), top - 3 - drop * (0.68 + rnd() * 0.32), top - 3, 'cloth', { bare: true }); a += t + e(1 + rnd() * 1.4); } }
}

/** How it is drawn on the plan, in cells. k as in marks.js: 'o' outline, 's' bold, 'h' hairline, 'q' soft. */
export function marksOf(c, Q = solve(c)) {
  if (!Q.n) return []; if (Q.say) return [{ p: Q.outline, c: true, k: 'o', f: true }, { p: Q.P, k: 's' }];
  const D = Q.D, e = (v) => v / CELL, out = [], over = (c.z || 0) >= 48, H = (p, dash) => out.push({ p, k: 'h', dash }), run = (t, p, q) => { const b = Q.band(t, t, p, q); return b.slice(0, b.length / 2); };
  for (const [p, q] of Q.spans) out.push({ p: Q.band(0, D + (c.kind === 'base' ? e(RULES.caseTop.over) : 0), p, q), c: true, k: 'o', f: !over, dash: over });
  if (c.kind === 'closet') {      // the rail, one line round the corners, and what hangs on it
    for (const [p, q] of Q.spans) out.push({ p: run(D / 2, p, q), k: 'h', heavy: true }); const w = e(Math.min(9, c.d / 2 - 1.5));
    for (let i = 0; i < Q.n; i++) { const a = Math.max(Q.lo(i, D), 0) + e(4), b = Math.min(Q.hi(i, D), Q.L[i]) - e(4), k = Math.max(0, Math.floor((b - a) / e(6))); for (let j = 0; j <= k && b > a; j++) { const x = a + ((b - a) * (j + 0.5)) / (k + 1); if (Q.gaps.some((g) => g.i === i && x > g.a - e(2) && x < g.b + e(2))) continue; const tilt = e(((j * 7) % 5) - 2) * 0.35; H([Q.at(i, x - tilt, D / 2 - w), Q.at(i, x + tilt, D / 2 + w)]); } }
  } else if (c.kind === 'tall') { for (const u of Q.units) { H([Q.at(u.i, u.a, 0), Q.at(u.i, u.b, D)]); H([Q.at(u.i, u.b, 0), Q.at(u.i, u.a, D)]); } } else if (c.kind === 'shelves') for (const [p, q] of Q.spans) H(run(D * 0.45, p, q));
  // its doors: where each ends, and which way each slides or swings
  for (const u of Q.units) {
    if (u.k === 'slide') { const t = u.no % 2 ? D - e(2.2) : D - e(0.7), o = e(1); out.push({ p: [Q.at(u.i, u.a - (u.no ? o : 0), t), Q.at(u.i, u.b + (u.no < u.of - 1 ? o : 0), t)], k: 's', thin: true }); }
    else if (u.k === 'doors' && c.kind !== 'base' && !over) out.push({ p: [Q.at(u.i, u.a + e(0.4), D - e(0.6)), Q.at(u.i, u.b - e(0.4), D - e(0.6))], k: 's', thin: true });
    else if (u.k === 'doors' || u.k === 'drawers') { if (u.no > 0) H([Q.at(u.i, u.a, D - e(3)), Q.at(u.i, u.a, D)]); }
  }
  for (const f of Q.fits) if (f.ok && f.k === 'dish') H([Q.at(f.i, f.a, 0), Q.at(f.i, f.a, D - e(1)), Q.at(f.i, f.b, D - e(1)), Q.at(f.i, f.b, 0)]);      // under the counter: dashed
  for (const f of Q.fits) if (f.ok && f.k !== 'gap' && f.k !== 'dish') { const q = (a, b, s, t) => [Q.at(f.i, a, s), Q.at(f.i, b, s), Q.at(f.i, b, t), Q.at(f.i, a, t)], m = (f.a + f.b) / 2; if (f.k === 'sink') { const b = e(1.5); for (const [x, y] of (f.b - f.a) * CELL > 27 ? [[f.a + b, m - b / 2], [m + b / 2, f.b - b]] : [[f.a + b, f.b - b]]) out.push({ p: q(x, y, e(4), D - e(3)), c: true, k: 'o', thin: true }); out.push({ p: [Q.at(f.i, m, e(1.5)), Q.at(f.i, m, e(8))], k: 's' }); } else { H([...q(f.a + e(1), f.b - e(1), e(2.5), D - e(2)), Q.at(f.i, f.a + e(1), e(2.5))]); for (const x of [0.28, 0.72]) for (const y of [0.33, 0.72]) { const o = Q.at(f.i, f.a + (f.b - f.a) * x, D * y), r = e(y < 0.5 ? 3 : 3.8); out.push({ p: Array.from({ length: 24 }, (_, j) => [o[0] + r * Math.cos((j * Math.PI) / 12), o[1] + r * Math.sin((j * Math.PI) / 12)]), c: true, k: 'o', thin: true }); } } }
  return out;
}

/** Each side of it on its own, corner to corner: for what has to keep off it side by side, not off all the floor it goes round. */
export const sidesOf = (Q) => (Q.say ? [] : Array.from({ length: Q.n }, (_, i) => [Q.at(i, 0, 0), Q.at(i, Q.L[i], 0), Q.at(i, Q.hi(i, Q.D), Q.D), Q.at(i, Q.lo(i, Q.D), Q.D)]));
/** The floor in front of each side, deep inches out, but not in front of a gap: what has to be clear to open and use it. */
export function before(Q, deep) {
  const out = []; if (Q.say) return out;
  for (let i = 0; i < Q.n; i++) { const t = Q.D + deep / CELL, end = Math.min(Q.hi(i, Q.D), Q.inner(i + 1) ? Q.hi(i, t) : Q.hi(i, Q.D)); let a = Math.max(Q.lo(i, Q.D), Q.inner(i) ? Q.lo(i, t) : Q.lo(i, Q.D)); for (const [p, q] of [...Q.gaps.filter((g) => g.i === i).map((g) => [g.a, g.b]), [end, end]]) { const b = Math.min(p, end); if (b - a > 0.2) out.push([Q.at(i, a, Q.D), Q.at(i, b, Q.D), Q.at(i, b, t), Q.at(i, a, t)]); a = Math.max(a, q); } }
  return out;
}

// ---------- drawing it along the walls ----------
/** The nearest place on the faces of the walls: a corner first, then the face in steps of `grid` from its corner. faces: closed rings, cells. */
export function onFace(faces, p, tol, grid = 0.5) {
  let best = null; faces.forEach((R, r) => { for (let i = 0; i < R.length; i++) { const a = R[i], b = R[(i + 1) % R.length], v = sub(b, a), l = len(v); if (l < 1e-6) continue; const t = Math.max(0, Math.min(l, dot(sub(p, a), v) / l)), q = add(a, v, t / l), d = len(sub(p, q)); if (d <= tol && (!best || d < best.d - 1e-9)) best = { r, i, t, l, d, a, v }; } });
  if (!best) return null; const { a, v, l } = best; let t = best.t; const near = Math.min(tol, l / 3); if (t < near) t = 0; else if (l - t < near) t = l; else if (grid) t = Math.min(l, Math.round(t / grid) * grid);
  return { p: add(a, v, t / l).map(tidy), r: best.r, i: best.i, t, corner: t === 0 || t === l };
}
const round = (R) => { const cum = [0]; R.forEach((q, i) => cum.push(cum[i] + len(sub(R[(i + 1) % R.length], q)))); return cum; };
/** Which way round a ring of faces from a to b, and how far (cells): { dir, len }. was: the same a moment ago; once it is a quarter of
 *  the way round it keeps to that way, however far it is led. Until then, and with no was, it takes the shorter way. */
export function wayRound(R, a, b, was = null) {
  const cum = round(R), T = cum[R.length], fwd = (((cum[b.i] + b.t - cum[a.i] - a.t) % T) + T) % T, of = (dir) => ({ dir, len: dir > 0 ? fwd : (T - fwd) % T }), F = of(1), B = of(-1), short = F.len <= B.len ? F : B;
  return !was?.dir || was.len < T / 4 ? short : of(was.dir);
}
/** The points of the way along a ring from a, this far, round every corner between. */
export function along(R, a, { dir, len: far }) {
  const n = R.length, cum = round(R), T = cum[n], sa = (cum[a.i] + a.t) % T, d = Math.min(far, T - 0.5), at = (((sa + dir * d) % T) + T) % T, turns = [];
  R.forEach((q, k) => { const e = (((dir * (cum[k] - sa)) % T) + T) % T; if (e > 1e-6 && e < d - 1e-6) turns.push([e, q]); });
  let k = 0; while (k < n - 1 && cum[k + 1] <= at) k++; const l = cum[k + 1] - cum[k] || 1; return lineOf([a.p, ...turns.sort((x, y) => x[0] - y[0]).map((x) => x[1]), add(R[k], sub(R[(k + 1) % n], R[k]), (at - cum[k]) / l).map(tidy)]);
}
const inRing = ([x, y], r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; };
/** Which side of a line is free of walls: 1 to its right, -1 to its left. toward: on open floor, the side this point is on. */
export function freeSide(pts, faces, toward = null) {
  const P = lineOf(pts); let r = 0; for (let i = 1; i < P.length; i++) { const v = sub(P[i], P[i - 1]), l = len(v), n = [-v[1] / l, v[0] / l], m = add(P[i - 1], v, 0.5), solid = (k) => faces.reduce((c, R) => c + (inRing(add(m, n, k), R) ? 1 : 0), 0) % 2 === 1; r += (solid(-0.12) ? l : 0) - (solid(0.12) ? l : 0); }
  if (Math.abs(r) > 1e-6) return r > 0 ? 1 : -1; if (toward && P.length > 1) return cross(sub(P[1], P[0]), sub(toward, P[0])) >= 0 ? 1 : -1; return 1;
}
/** The same run with every point through one map [a, b, c, d, e, f]; a mirror puts it on the other side of its line. */
export function mapped(c, [a, b, k, d, e, f]) { return { pts: c.pts.map(([x, y]) => [tidy(a * x + k * y + e), tidy(b * x + d * y + f)]), ...(a * d - b * k < 0 ? { side: -(c.side < 0 ? -1 : 1) } : {}) }; }
/** One side made another length, as { pts, fit? }. Its corners stay in the corners of the room: a first or last side grows at its open end; one between
 *  two corners takes what follows with it. */
export function stretched(c, i, inches) {
  const P = lineOf(c.pts), first = i === 0 && P.length > 2, v = sub(P[i + 1], P[i]), l = len(v), k = (inches / CELL - l) / l, m = [v[0] * k, v[1] * k];
  return { pts: P.map((p, j) => (first ? (j ? p : [tidy(p[0] - m[0]), tidy(p[1] - m[1])]) : j > i ? [tidy(p[0] + m[0]), tidy(p[1] + m[1])] : p)), ...(first ? shifted(c, inches - l * CELL) : {}) };
}
/** What is let into it is measured from its start: when the start moves, this keeps it where it is. */
export const shifted = (c, inches) => (c.fit?.length && Math.abs(inches) > 1e-6 ? { fit: c.fit.map((f) => ({ ...f, at: tidy(f.at + inches) })) } : {});
/** In words: how long, how many corners. */
export const nameOf = (c) => (c.kind === 'closet' && c.front === 'open' ? 'Open closet' : (KINDS[c.kind] || KINDS.closet).t);
