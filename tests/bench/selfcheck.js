// selfcheck.js (tests/bench): does Stroom say so when a floor is wrong or a wall cannot be, and is it quiet when all is well? Random houses at any angle: L shapes, inside walls, curved sides, walls of several
// thicknesses, terraces with thin railings. Then a fault is put in, one at a time, and it has to be found.
import { solveWalls, centerline } from '../../src/walls.js';
import { OPEN_SITE } from '../../src/model.js';
import { footprint, deckOf } from '../../src/levels.js';
import { badWalls, floorFault, crossAt } from '../../src/selfcheck.js';

export function run(n = 300, seed = 5) {
  let s = seed >>> 0; const rnd = () => (s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32, R = (a, b) => a + (b - a) * rnd(), pick = (L) => L[Math.floor(rnd() * L.length)], bad = { quiet: [], deck: [], curve: [], loop: [] }, caught = { moved: 0, strip: 0, crossed: 0 }, asked = { moved: 0, strip: 0, crossed: 0, tight: 0 };
  const solve = (W) => solveWalls({ shell: OPEN_SITE, walls: Object.fromEntries(W.map((w, i) => [w.id || `w${i}`, { id: w.id || `w${i}`, thick: 6, ...w }])), doors: {}, wins: {}, rooms: {}, furn: {}, stairs: {}, site: {} });
  for (let i = 0; i < n; i++) {
    const q = i % 3 ? R(0, Math.PI * 2) : 0, c = Math.cos(q), d = Math.sin(q), at = ([x, y]) => [x * c - y * d, x * d + y * c], w = R(24, 80), h = R(24, 80), a = R(8, w - 8), b = R(8, h - 8), pts = rnd() < 0.5 ? [[0, 0], [w, 0], [w, h], [0, h]] : [[0, 0], [w, 0], [w, b], [a, b], [a, h], [0, h]], t = pick([4, 6, 8, 12]);
    const line = (p, r, more = {}) => { const [x1, y1] = at(p), [x2, y2] = at(r); return { x1, y1, x2, y2, thick: t, ...more }; }, W = pts.map((p, k) => line(p, pts[(k + 1) % pts.length], k === 0 && rnd() < 0.5 ? { bulge: R(-6, 6) } : {})); if (rnd() < 0.6) { const x = R(3, Math.min(a, w) - 3); W.push(line([x, 0], [x, h], { thick: pick([4, 6]) })); }
    const geo = solve(W), own = footprint(geo), f = floorFault(own, geo); if (f) bad.quiet.push([i, f.why, +f.by.toFixed(3)]);
    // a corner that is moved an inch, a strip that is missing, two corners that changed places
    const r = own[0], far = r.map((p, k) => [k, Math.min(...[1, r.length - 1].map((m) => { const o = r[(k + m) % r.length]; return Math.hypot(o[0] - p[0], o[1] - p[1]); }))]).filter(([k, l]) => { const p = r[k], o = r[(k + r.length - 1) % r.length], z = r[(k + 1) % r.length], u = [p[0] - o[0], p[1] - o[1]], v = [z[0] - p[0], z[1] - p[1]]; return l > 6 && Math.abs(u[0] * v[1] - u[1] * v[0]) > 0.3 * Math.hypot(...u) * Math.hypot(...v); }), hit = (ring, key) => { asked[key]++; if (floorFault([ring, ...own.slice(1)], geo)) caught[key]++; };
    if (far.length) { const [k] = pick(far), g = R(0, 7); hit(r.map((p, j) => (j === k ? [p[0] + Math.cos(g) / 6, p[1] + Math.sin(g) / 6] : p)), 'moved'); const u = far[0][0]; hit(r.map((p, j) => { const o = r[(u + 1) % r.length], z = r[u], L = Math.hypot(o[0] - z[0], o[1] - z[1]) || 1, m = [(o[1] - z[1]) / L / 3, -(o[0] - z[0]) / L / 3]; return j === u || j === (u + 1) % r.length ? [p[0] + m[0], p[1] + m[1]] : p; }), 'strip'); }
    const v = far.map((x) => x[0]); if (v.length > 3 && r.length < 9) { const z = r.slice(), [x, y] = [v[1], v[2]]; [z[x], z[y]] = [z[y], z[x]]; hit(z, 'crossed'); }
    // a terrace with a thin railing beside the house
    { const T = [line([0, 0], [w, 0]), line([w, 0], [w, h]), line([w, h], [0, h]), line([0, h], [0, 0]), line([w, h], [w, h + 16], { kind: 'guard', thick: 2 }), line([w, h + 16], [0, h + 16], { kind: 'guard', thick: 2 }), line([0, h + 16], [0, h], { kind: 'guard', thick: 2 })], G = solve(T), o = footprint(G), fp = deckOf(o, G, null), e = floorFault(o, G) || floorFault(fp, G, t / 6); if (e) bad.deck.push([i, e.why, +e.by.toFixed(3)]); }
    // a curve against the radius worked out here
    { const L = R(3, 40), g = R(0.3, L), T = R(3, 48), rad = (L * L / 4 + g * g) / (2 * g), z = solve([{ x1: 0, y1: 0, x2: L, y2: 0, bulge: g, thick: T }]), said = badWalls(z).length > 0, is = rad < T / 12; if (Math.abs(rad - T / 12) > 0.02 && said !== is) bad.curve.push([i, +rad.toFixed(2), T]); if (is) asked.tight++; }
    // one wall through many points: a wide curve is let be, one that goes through itself is not
    { const S = R(20, 60), fine = solve([{ x1: 0, y1: 0, x2: S, y2: 0, via: [[S / 3, S / 6], [S * 2 / 3, -S / 8]] }]), eight = solve([{ x1: 0, y1: 0, x2: 0, y2: S, via: [[S, S], [S * 1.2, S / 2], [S, 0]] }]), P = centerline([...eight.walls.values()][0].w); if (badWalls(fine).length || (crossAt([P], false) && !badWalls(eight).some((x) => x.why === 'crosses')) || !crossAt([P], false)) bad.loop.push([i, badWalls(fine).length, !!crossAt([P], false)]); }
  }
  return { n, bad, caught, asked };
}
