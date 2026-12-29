// Floor edges at scale (28 Dec 2026): what one sees at the line between two storeys, and what lies on the ground under a shell. Many random boxes, any size, turned any way, walls drawn either way round.
//   apron:  the siding that goes on over the edge of a floor faces outwards on every side, all round (measured from the middle of the house, not from how it was made)
//   side:   where a floor goes on past its wall in one line, that stretch wears what the wall wears; round a corner it does not
//   joint:  two pieces of a shell on two levels, flush and alike, get no line between them, all round; in another colour, an inch off or with a gap they do
//   tuck:   a floor goes in behind the siding just where a wall stands over its edge, whole sides and parts of one, on outlines with corners at any angle: its size against plain arithmetic, nothing folded over, and every open side still on its own line
//   foot:   the ground a shell takes is where its skin stands, against the cut through the solid itself
// Each has a fault put in on purpose, and it has to be found
import { solveWalls } from '../../src/walls.js';
import { OPEN_SITE } from '../../src/model.js';
import { footprint } from '../../src/levels.js';
import { aprons } from '../../src/finish.js';
import { flush } from '../../src/flooredge.js';
import { flushJoins, prismGeometry, tuck } from '../../src/view3d.js';
import { solidOf } from '../../src/solids.js';
import { planOf } from '../../src/carve.js';
import { skinFoot } from '../../src/ground.js';
import { ringArea, difference } from '../../src/walls.js';

const area = (R) => Math.abs(R.reduce((a, r) => a + ringArea(r), 0));
export function run(n = 200, seed = 11) {
  let s = seed >>> 0; const rnd = () => (s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32, R = (a, b) => a + (b - a) * rnd(), bad = { apron: [], side: [], joint: [], tuck: [], foot: [] }, caught = { apron: 0, side: 0, joint: 0, tuck: 0, foot: 0 };
  for (let i = 0; i < n; i++) {
    const q = i % 4 ? R(0, Math.PI * 2) : (i % 8 ? Math.PI / 2 : 0), c = Math.cos(q), d = Math.sin(q), W = R(20, 60), D = R(20, 60), turn = ([x, y]) => [x * c - y * d, x * d + y * c], P = [[0, 0], [W, 0], [W, D], [0, D]].map(turn), mid = turn([W / 2, D / 2]);
    const look = { kind: 'panel', color: '#57614f' }, walls = Object.fromEntries(P.map((a, k) => { const b = P[(k + 1) % 4], [p, r] = rnd() < 0.5 ? [a, b] : [b, a]; return [`w${k}`, { id: `w${k}`, x1: p[0], y1: p[1], x2: r[0], y2: r[1], thick: 6, look }]; }));
    const geo = solveWalls({ shell: OPEN_SITE, walls, doors: {}, wins: {}, rooms: {}, furn: {}, stairs: {}, site: {} }), fp = footprint(geo);
    // aprons
    const faces = (A, flip) => A.flatMap(({ mesh: m }) => m.t.map((T) => { const [a, b, e] = (flip ? [T[0], T[2], T[1]] : T).map((k) => m.v[k]), u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [e[0] - a[0], e[1] - a[1], e[2] - a[2]], x = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2]]; return x[0] * ((a[0] + b[0] + e[0]) / 3 - mid[0] * 6) + x[1] * ((a[1] + b[1] + e[1]) / 3 - mid[1] * 6) > 0; }));
    const A = aprons(geo, fp, 12), F = faces(A); if (F.length < 8 || F.some((f) => !f)) bad.apron.push([i, F.length, F.filter((f) => !f).length]); if (faces(A, true).some((f) => !f)) caught.apron++;
    // a floor that goes on past the wall on the right: out along the first side, across, and back along the third
    const o = 0.5, more = R(4, 14), ring = [[-o, -o], [W + more, -o], [W + more, D + o], [-o, D + o]].map(turn), L = flush([ring], geo, null), long = (x) => Math.hypot(x.b[0] - x.a[0], x.b[1] - x.a[1]), sum = L.filter((x) => x.side).reduce((a, x) => a + long(x), 0), want = 2 * (more - o); if (Math.abs(sum - want) > 1.2) bad.side.push([i, +sum.toFixed(2), +want.toFixed(2)]); const un = { ...walls }; for (const k of Object.keys(un)) un[k] = { ...un[k], look: undefined }; if (!flush([ring], solveWalls({ shell: OPEN_SITE, walls: un, doors: {}, wins: {}, rooms: {}, furn: {}, stairs: {}, site: {} }), null).some((x) => x.side)) caught.side++;
    // two pieces, one over the other
    const h = Math.round(R(90, 180)), at = { o: [0, 0, 0], u: [c, d, 0], v: [-d, c, 0] }, box = (more) => solidOf({ make: 'extrude', profile: { pts: [[0, 0], [W * 6, 0], [W * 6, D * 6], [0, D * 6]].map(([x, y]) => ({ p: [x + (more?.off || 0), y] })) }, h: more?.h || h, at }), a = box(), b = box({ h: 100 }), round = (J) => J.filter((j) => Math.abs(j[4] - h / 12) < 0.05).reduce((t, j) => t + Math.hypot(j[2] - j[0], j[3] - j[1]), 0), per = W + D;      // cells are half feet: once round is W + D feet, reported by one side of the joint or by both
    const J = (y, m, fin = 'x') => round(flushJoins([{ y: 0, m: a, fin: 'x' }, { y, m, fin }])); const got = J(h / 12, b); if (Math.min(Math.abs(got - per), Math.abs(got - 2 * per)) > 0.2) bad.joint.push([i, +got.toFixed(2), +per.toFixed(2)]); if (!J(h / 12, b, 'y') && !J(h / 12 + 0.3, b) && J(h / 12, box({ h: 100, off: 1 })) < got * 0.75) caught.joint++;
    // a floor of four sides at any angle: a wall over the whole of the first side, over a part of the third, nothing over the others
    { const T = [[R(-6, 6), R(-6, 6)], [W + R(-6, 6), R(-6, 6)], [W + R(-6, 6), D + R(-6, 6)], [R(-6, 6), D + R(-6, 6)]].map(turn).map(([x, y]) => [x / 2, y / 2]), by = 0.3, cut = R(0.2, 0.8), at_ = (a, b, f) => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f], of = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); return [...a, ...b, 9, 10, (b[1] - a[1]) / l, -(b[0] - a[0]) / l]; };
      const stretch = [of(T[0], T[1]), of(T[2], at_(T[2], T[3], cut))], cross = (a, b, p) => ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0])) / Math.hypot(b[0] - a[0], b[1] - a[1]);
      const slide = (a, n, p) => { const l = Math.hypot(p[0] - a[0], p[1] - a[1]), t = [(p[0] - a[0]) / l, (p[1] - a[1]) / l], f = -by / (t[0] * n[0] + t[1] * n[1]); return [a[0] + t[0] * f, a[1] + t[1] * f]; }, n1 = stretch[0].slice(6), n3 = stretch[1].slice(6), m = at_(T[2], T[3], cut), want = Math.abs(ringArea([slide(T[0], n1, T[3]), slide(T[1], n1, T[2]), slide(T[2], n3, T[1]), [m[0] - n3[0] * by, m[1] - n3[1] * by], m, T[3]]));
      const look = (g) => { const P = g.attributes.position, N = g.attributes.normal; let sum = 0, back = 0, off = 0; for (let i = 0; i < P.count; i += 3) { const [a, b, c] = [0, 1, 2].map((k) => [P.getX(i + k), P.getZ(i + k), P.getY(i + k)]); if (N.getY(i) > 0.5) { const s = ((b[1] - a[1]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[1] - a[1])) / 2; sum += s; if (s < -1e-4) back++; } else if (Math.abs(N.getY(i)) < 0.5) for (const p of [a, b, c]) { const f = ((p[0] - m[0]) * (T[3][0] - m[0]) + (p[1] - m[1]) * (T[3][1] - m[1])) / Math.hypot(T[3][0] - m[0], T[3][1] - m[1]) ** 2, free = [Math.abs(cross(T[1], T[2], p)), Math.abs(cross(T[3], T[0], p)), f > 0 ? Math.abs(cross(T[2], T[3], p)) : 9, Math.abs(cross(T[0], T[1], p) - by), Math.abs(cross(T[2], T[3], p) - by)]; if (Math.min(...free) > 0.004) off++; } } return { sum, back, off }; };
      const flat = prismGeometry({ rings: [T.map(([x, y]) => [x * 2, y * 2])], y0: 9, y1: 10 }).map((g) => (g.index ? g.toNonIndexed() : g))[0], q = look(tuck(flat, stretch, by)), wrong = flat.clone(), P = wrong.attributes.position; if (Math.abs(q.sum - want) > 0.02 || q.back || q.off) bad.tuck.push([i, +q.sum.toFixed(3), +want.toFixed(3), q.back, q.off]);
      for (let k = 0; k < P.count; k++) if (Math.hypot(P.getX(k) - T[2][0], P.getZ(k) - T[2][1]) < 0.01) P.setXYZ(k, P.getX(k) - n3[0] * by, P.getY(k), P.getZ(k) - n3[1] * by); const w = look(wrong); if (Math.abs(w.sum - want) > 0.02) caught.tuck++; }      // the old way: the corner alone
    // a hood: two straight legs under a slope
    const t = R(4, 16), w = R(120, 400), e = R(60, 200), z = R(100, 260), hood = { make: 'extrude', hollow: { t }, h: e, at: { o: [R(-300, 300), R(-300, 300), 0], u: [c, d, 0], v: [0, 0, 1] }, profile: { pts: [{ p: [0, 0], open: true }, { p: [w, 0] }, { p: [w, z] }, { p: [0, z + R(0, 80)] }] } };
    const true_ = planOf(solidOf(hood), 40).cut, mine = skinFoot(hood) || [], off = area(difference(true_, mine)) + area(difference(mine, true_)); if (!(area(true_) > 0) || off > area(true_) * 0.02) bad.foot.push([i, +off.toFixed(2), +area(true_).toFixed(2)]); const wrong = skinFoot({ ...hood, at: { ...hood.at, u: [-c, -d, 0] } }) || []; if (area(difference(true_, wrong)) > area(true_) * 0.1) caught.foot++;
  }
  return { n, bad, caught };
}
