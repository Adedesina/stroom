// Floor edges at scale (28 Dec 2026): what one sees at the line between two storeys, and what lies on the ground under a shell. Many random boxes, any size, turned any way, walls drawn either way round.
//   edge:   the edge of a floor flush with its walls wears what they wear, all round, and with no paint on the walls it is still theirs (skin.js)
//   side:   where a floor goes on past its wall in one line, that stretch wears what the wall wears; round a corner it does not
//   joint:  two pieces of a shell on two levels, flush and alike, get no line between them, all round; in another colour, an inch off or with a gap they do
//   foot:   the ground a shell takes is where its skin stands, against the cut through the solid itself
// Each has a fault put in on purpose, and it has to be found
import { solveWalls } from '../../src/walls.js';
import { OPEN_SITE } from '../../src/model.js';
import { footprint } from '../../src/levels.js';
import { edgesWorn } from '../../src/skin.js';
import { flushJoins } from '../../src/view3d.js';
import { solidOf } from '../../src/solids.js';
import { planOf } from '../../src/carve.js';
import { skinFoot } from '../../src/ground.js';
import { ringArea, difference } from '../../src/walls.js';

const area = (R) => Math.abs(R.reduce((a, r) => a + ringArea(r), 0));
export function run(n = 200, seed = 11) {
  let s = seed >>> 0; const rnd = () => (s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32, R = (a, b) => a + (b - a) * rnd(), bad = { edge: [], side: [], joint: [], foot: [] }, caught = { edge: 0, side: 0, joint: 0, foot: 0 };
  for (let i = 0; i < n; i++) {
    const q = i % 4 ? R(0, Math.PI * 2) : (i % 8 ? Math.PI / 2 : 0), c = Math.cos(q), d = Math.sin(q), W = R(20, 60), D = R(20, 60), turn = ([x, y]) => [x * c - y * d, x * d + y * c], P = [[0, 0], [W, 0], [W, D], [0, D]].map(turn), mid = turn([W / 2, D / 2]);
    const look = { kind: 'panel', color: '#57614f' }, walls = Object.fromEntries(P.map((a, k) => { const b = P[(k + 1) % 4], [p, r] = rnd() < 0.5 ? [a, b] : [b, a]; return [`w${k}`, { id: `w${k}`, x1: p[0], y1: p[1], x2: r[0], y2: r[1], thick: 6, look }]; }));
    const geo = solveWalls({ shell: OPEN_SITE, walls, doors: {}, wins: {}, rooms: {}, furn: {}, stairs: {}, site: {} }), fp = footprint(geo);
    // the painted edge, once round
    const long = (x) => Math.hypot(x.b[0] - x.a[0], x.b[1] - x.a[1]), len = (E) => E.reduce((a, x) => a + long(x), 0), low = { geo, clear: 108 }, E = edgesWorn(fp, low, low), all = 2 * (W + D + 2); if (Math.abs(len(E.filter((x) => x.worn && x.low && x.high && x.look)) - all) > 0.1) bad.edge.push([i, +len(E.filter((x) => x.worn)).toFixed(2), all]); if (len(edgesWorn([fp[0].map(([x, y]) => [x + c * 2, y + d * 2])], low, low).filter((x) => x.worn && !x.side)) < all * 0.9) caught.edge++;
    // a floor that goes on past the wall on the right: out along the first side, across, and back along the third
    const o = 0.5, more = R(4, 14), ring = [[-o, -o], [W + more, -o], [W + more, D + o], [-o, D + o]].map(turn), L = edgesWorn([ring], null, low), sum = L.filter((x) => x.side).reduce((a, x) => a + long(x), 0), want = 2 * (more - o); if (Math.abs(sum - want) > 1.2) bad.side.push([i, +sum.toFixed(2), +want.toFixed(2)]); const un = { ...walls }; for (const k of Object.keys(un)) un[k] = { ...un[k], look: undefined }; if (!edgesWorn([ring], null, { geo: solveWalls({ shell: OPEN_SITE, walls: un, doors: {}, wins: {}, rooms: {}, furn: {}, stairs: {}, site: {} }), clear: 108 }).some((x) => x.side)) caught.side++;
    // two pieces, one over the other
    const h = Math.round(R(90, 180)), at = { o: [0, 0, 0], u: [c, d, 0], v: [-d, c, 0] }, box = (more) => solidOf({ make: 'extrude', profile: { pts: [[0, 0], [W * 6, 0], [W * 6, D * 6], [0, D * 6]].map(([x, y]) => ({ p: [x + (more?.off || 0), y] })) }, h: more?.h || h, at }), a = box(), b = box({ h: 100 }), round = (J) => J.filter((j) => Math.abs(j[4] - h / 12) < 0.05).reduce((t, j) => t + Math.hypot(j[2] - j[0], j[3] - j[1]), 0), per = W + D;      // cells are half feet: once round is W + D feet, reported by one side of the joint or by both
    const J = (y, m, fin = 'x') => round(flushJoins([{ y: 0, m: a, fin: 'x' }, { y, m, fin }])); const got = J(h / 12, b); if (Math.min(Math.abs(got - per), Math.abs(got - 2 * per)) > 0.2) bad.joint.push([i, +got.toFixed(2), +per.toFixed(2)]); if (!J(h / 12, b, 'y') && !J(h / 12 + 0.3, b) && J(h / 12, box({ h: 100, off: 1 })) < got * 0.75) caught.joint++;
    // a hood: two straight legs under a slope
    const t = R(4, 16), w = R(120, 400), e = R(60, 200), z = R(100, 260), hood = { make: 'extrude', hollow: { t }, h: e, at: { o: [R(-300, 300), R(-300, 300), 0], u: [c, d, 0], v: [0, 0, 1] }, profile: { pts: [{ p: [0, 0], open: true }, { p: [w, 0] }, { p: [w, z] }, { p: [0, z + R(0, 80)] }] } };
    const true_ = planOf(solidOf(hood), 40).cut, mine = skinFoot(hood) || [], off = area(difference(true_, mine)) + area(difference(mine, true_)); if (!(area(true_) > 0) || off > area(true_) * 0.02) bad.foot.push([i, +off.toFixed(2), +area(true_).toFixed(2)]); const wrong = skinFoot({ ...hood, at: { ...hood.at, u: [-c, -d, 0] } }) || []; if (area(difference(true_, wrong)) > area(true_) * 0.1) caught.foot++;
  }
  return { n, bad, caught };
}
