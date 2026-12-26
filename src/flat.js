// flat.js: joining, cutting and widening flat outlines by Manifold's 2D engine (vendor/manifold, 2026-12-26), for the streets. walls.js keeps the older Clipper port it was built on; that port cannot widen an outline
// (it takes the wrong neighbour at every corner, so a rectangle comes out skewed) and with many round corners it can go on for ever, so nothing here uses it. Cells in, cells out: outlines counterclockwise, holes the other way.
import { M } from './csg.js';

const EPS = 2e-4, areaOf = (r) => { let a = 0; for (let i = 0; i < r.length; i++) { const p = r[i], q = r[(i + 1) % r.length]; a += p[0] * q[1] - q[0] * p[1]; } return a / 2; };
const free = (...L) => L.forEach((x) => x?.delete?.()), take = (R) => new M.CrossSection(R.filter((r) => r.length > 2), 'Positive');
// what comes out: without points that say nothing, and without needles
const give = (x) => { const s = x.simplify(EPS), P = s.toPolygons().map((r) => r.map((p) => [p[0], p[1]])).filter((r) => r.length > 2 && Math.abs(areaOf(r)) > 1e-3); free(s, x); return P; };
export const READY = !!M?.CrossSection, area = (R) => R.reduce((s, r) => s + areaOf(r), 0);
export const union = (R) => (R.length ? give(take(R)) : []);
const two = (how) => (A, B) => { const a = take(A), b = take(B), r = a[how](b); free(a, b); return give(r); };
const sub = two('subtract'), and = two('intersect');
export const difference = (A, B) => (A.length && B.length ? sub(A, B) : A), intersect = (A, B) => (A.length && B.length ? and(A, B) : []);
// wider by d cells all round, narrower with d < 0. sharp: outward corners stay corners
export const grow = (R, d, sharp = false) => { if (!R.length || !d) return R; const a = take(R), r = a.offset(d, sharp ? 'Miter' : 'Round', 2, 64); free(a); return give(r); };
