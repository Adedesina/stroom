// shellwalls.js: the walls that stand on the straight side of a shell (28 Dec 2026).
// A curved shell can go straight down on one side, and there a wall stands with its windows: that side of the outline has no skin of its own (open). The wall is the shell there. So at both ends it runs through to
// the outside, and the wall across the end of the house stops at it: the rim of the shell goes on to the ground instead of ending where the side gets straight. Found from where they stand, each time: nothing is kept.
export const HOUSE = Symbol('house');      // state[HOUSE]: the other levels of the house (app.js, levelState)
const IN = 6, NEAR = 0.6;      // inches a wall may stand off the skin's own place
// the straight upright sides without skin: { a, n, d, len, t } in inches: a point, the way in, the way along, how far, how thick the skin is
function sidesOf(sh) {
  const P = sh.profile?.pts, t = sh.hollow?.t; if (!(t > 0) || sh.cut || sh.make !== 'extrude' || !P || !(Math.abs(sh.h) > 0)) return []; const { o, u, v } = { o: [0, 0, 0], u: [1, 0, 0], v: [0, 1, 0], ...sh.at }, N = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; if (Math.abs(N[2]) > 1e-6) return [];
  const at = (p) => [0, 1, 2].map((k) => o[k] + u[k] * p[0] + v[k] * p[1]), n = sh.repeat?.n || 1, step = sh.repeat?.step || [0, 0, 0], ends = [0, sh.h].flatMap((h) => [0, n - 1].map((k) => h + k * (step[0] * N[0] + step[1] * N[1]))), lo = Math.min(...ends), hi = Math.max(...ends), mid = [0, 1].map((k) => P.reduce((s, c) => s + at(c.p)[k], 0) / P.length);
  return P.flatMap((c, i) => { const q = P[(i + 1) % P.length]; if (!c.open || q.mid || c.mid && c.smooth) return []; const a = at(c.p), b = at(q.p); if (Math.hypot(a[0] - b[0], a[1] - b[1]) > 0.1 || Math.abs(a[2] - b[2]) < 12) return []; const w = [-N[1], N[0]], s = (mid[0] - a[0]) * w[0] + (mid[1] - a[1]) * w[1] < 0 ? -1 : 1; return [{ a: [a[0] + N[0] * lo, a[1] + N[1] * lo], n: [w[0] * s, w[1] * s], d: [N[0], N[1]], len: hi - lo, t }]; });
}
const kept = new WeakMap(), sides = (sh) => { let r = kept.get(sh); if (!r) kept.set(sh, (r = sidesOf(sh))); return r; };
const all = (s) => [s, ...(s[HOUSE]?.levels || []).map((l) => l.st)].flatMap((st) => Object.values(st?.shapes || {})).filter((sh) => sh.hollow).flatMap(sides);
// the ids of the walls that are the shell on its straight side
export function skinWalls(s) {
  const S = all(s), on = new Set(); if (!S.length) return on;
  for (const w of Object.values(s.walls || {})) { if (w.bulge || w.pts || w.path || w.kind === 'guard') continue; const p = [w.x1 * IN, w.y1 * IN], q = [w.x2 * IN, w.y2 * IN], L = Math.hypot(q[0] - p[0], q[1] - p[1]); if (!(L > 1)) continue;
    for (const e of S) { const off = (x) => (x[0] - e.a[0]) * e.n[0] + (x[1] - e.a[1]) * e.n[1], along = (x) => (x[0] - e.a[0]) * e.d[0] + (x[1] - e.a[1]) * e.d[1], a = along(p), b = along(q); if (Math.abs(off(p) - off(q)) > 0.1 || off(p) < -NEAR || off(p) > e.t + NEAR || Math.min(Math.max(a, b), e.len) - Math.max(Math.min(a, b), 0) < L / 2) continue; on.add(w.id); break; } }
  return on;
}
