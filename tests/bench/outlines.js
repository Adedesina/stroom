// The engine that joins and cuts outlines (walls.js solve) against a judge that is neither engine: points close beside every edge, inside or not by counting how the outlines wind round them (28 Dec 2026).
// What it is asked is what random houses ask (shells.js), one operation after another. run(n, seed, old): old asks the Clipper port it replaced, which has to come out wrong now and then or the judge sees nothing
import { solve, shutRings } from '../../src/walls.js';
import { analyze } from '../../src/analyze.js';
import { house } from './shells.js';

const winds = (R, x, y) => { let w = 0; for (const r of R) for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length]; if ((a[1] > y) !== (b[1] > y) && a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) > x) w += b[1] > a[1] ? 1 : -1; } return w !== 0; };
const off = (R, x, y) => { let m = Infinity; for (const r of R) for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length], dx = b[0] - a[0], dy = b[1] - a[1], k = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1))); m = Math.min(m, Math.hypot(x - a[0] - dx * k, y - a[1] - dy * k)); } return m; };
// how many of the points it gets wrong
export function judge(how, a, b, r) {
  let bad = 0; const want = (x, y) => { const i = winds(a, x, y), j = winds(b, x, y); return how === 'Union' ? i || j : how === 'Difference' ? i && !j : i && j; };
  for (const g of [...a, ...b, ...r]) for (let i = 0; i < g.length; i++) { const p = g[i], q = g[(i + 1) % g.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l < 0.02) continue; for (const f of [0.13, 0.5, 0.71]) for (const e of [-0.05, -0.004, 0.004, 0.05]) { const x = p[0] + (q[0] - p[0]) * f - ((q[1] - p[1]) / l) * e, y = p[1] + (q[1] - p[1]) * f + ((q[0] - p[0]) / l) * e; if (off(a, x, y) < 0.0015 || (b.length && off(b, x, y) < 0.0015)) continue; if (winds(r, x, y) !== want(x, y)) bad++; } }
  return bad;
}
export function run(n = 40, seed = 11, old = false) {
  let q = seed; const rnd = () => (q = (q * 16807) % 2147483647) / 2147483647, R = { asked: 0, wrong: 0, first: null }, ask = (how, a, b) => { const r = solve(how, a, b, old), bad = judge(how, a, b, r); R.asked++; if (bad) { R.wrong++; R.first ||= [how, a, b, bad]; } return r; };
  // walls as they are built share whole faces with each other: joined into one outline, all of them and as many as there are up to each, and the same with every other ring the other way round
  for (let i = 0; i < n; i++) for (const s of house(rnd).S) { const geo = analyze(s, {}).geo, all = shutRings(geo), W = [...geo.walls.values()].map((g) => g.rings); ask('Union', all, []); W.forEach((a, k) => { const some = W.slice(0, k + 1).flat(); ask('Union', some, []); ask('Difference', all, a); ask('Intersect', all, a); ask('Difference', a, W.filter((_, j) => j !== k).flat()); }); ask('Union', all.map((r, k) => (k % 2 ? [...r].reverse() : r)), []); }
  return R;
}
