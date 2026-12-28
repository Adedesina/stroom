// sharing.js (tests/bench): is what Stroom says about solids that take up the same space right? Boxes at random places beside and through one another and through walls and a floor: how much two boxes share is plain
// arithmetic, worked out here and not asked of the solids library. broken: the rule is not asked, so the test has to fail.
import { applyOp, stamp, OPEN_SITE } from '../../src/model.js';
import { analyze } from '../../src/analyze.js';
import { sharing } from '../../src/sharing.js';

const LEAST = 16, THIN = 0.12, ov = (a, b) => [0, 1, 2].map((k) => Math.min(a[k + 3], b[k + 3]) - Math.max(a[k], b[k]));
const shares = (a, b) => { const d = ov(a, b); if (d.some((x) => x <= THIN)) return null; const v = d[0] * d[1] * d[2], deep = v / (d[0] * d[1] + d[1] * d[2] + d[0] * d[2]); return { v, deep, on: v > LEAST && deep > THIN, near: Math.abs(v - LEAST) < 0.5 || Math.abs(deep - THIN) < 0.01 }; };
export function run(n, seed, { broken = false } = {}) {
  let x = seed; const rnd = () => (x = (x * 48271) % 2147483647) / 2147483647, pick = (a, b, s = 1) => a + Math.floor(rnd() * ((b - a) / s + 1)) * s, bad = []; let asked = 0, found = 0;
  for (let i = 0; i < n; i++) {
    const s = { shell: OPEN_SITE, site: {}, walls: {}, doors: {}, wins: {}, furn: {}, groups: {}, stairs: {}, rooms: {}, shapes: {} }, W = [[0, 0, 40, 0], [40, 0, 40, 30], [40, 30, 0, 30], [0, 30, 0, 0]], T = 6, H = 108, put = (op) => applyOp(s, stamp(op)); s.clearH = H;
    W.forEach(([x1, y1, x2, y2], k) => put({ t: 'addWall', id: `w${k}`, x1, y1, x2, y2, thick: T })); const B = {}; const m = pick(3, 7);
    for (let k = 0; k < m; k++) { const o = [pick(-20, 240), pick(-20, 180), pick(-20, 90)], d = [pick(2, 90), pick(2, 90), pick(2, 80)]; B[`b${k}`] = [...o, ...o.map((q, j) => q + d[j])]; put({ t: 'addShape', id: `b${k}`, shape: { make: 'extrude', as: 'mass', at: { o, u: [1, 0, 0], v: [0, 1, 0] }, profile: { pts: [[0, 0], [d[0], 0], [d[0], d[1]], [0, d[1]]].map((p) => ({ p })) }, h: d[2] } }); }
    const A = analyze(s), got = broken ? [] : sharing(s, A.geo, { foot: [[[-0.5, -0.5], [40.5, -0.5], [40.5, 30.5], [-0.5, 30.5]]], slab: 12 }), has = (a, b) => got.find((q) => (q.a.id === a && q.b.id === b) || (q.a.id === b && q.b.id === a)), ids = Object.keys(B), say = (p, q, r, g) => { asked++; if (r?.near) return; if (!!r?.on !== !!g || (g && Math.abs(g.vol - r.v) > 0.5 + r.v * 1e-3)) bad.push([i, p, q, r?.v ?? 0, g?.vol ?? 0]); else if (g) found++; };
    ids.forEach((p, a) => ids.slice(a + 1).forEach((q) => say(p, q, shares(B[p], B[q]), has(p, q)))); for (const p of ids) say(p, 'floor', shares(B[p], [-3, -3, -12, 243, 183, 0]), has(p, 'floor'));
    // the walls meet at the corners in a line of 45 degrees, so the ring they make is asked about as a whole: the outside less the room
    for (const p of ids) { const vol = (r) => { const d = ov(B[p], r); return d.every((k) => k > 0) ? d[0] * d[1] * d[2] : 0; }, v = vol([-3, -3, 0, 243, 183, H]) - vol([3, 3, 0, 237, 177, H]), g = got.filter((q) => q.b.kind === 'wall' && q.a.id === p).reduce((a, q) => a + q.vol, 0); asked++; if (Math.abs(g - v) > 4 * LEAST + v * 1e-3) bad.push([i, p, 'walls', v, g]); else if (g) found++; }
  }
  return { asked, found, bad };
}
