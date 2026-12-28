// takeoffslab.js: the concrete a house stands on, counted from the ground floor's own outline: a slab with deeper beams under its edge and across it (a stiffened slab on the ground, the common way in Houston).
// Three cases are counted, [low, likely, high], since nobody knows the soil from a drawing. A size typed from the engineer's sheet takes the place of all three.
// This is a budget, never a design. What the ground bears, how it moves, and so how deep the beams go, is for a soil test and an engineer: `not` says where that matters in this very house.
// What comes down on the ground is asked of structure.js, the same count Simulate uses. Plan lengths are in cells (6 in); what comes out is in feet, cubic yards and pounds.
import { CELL_IN, centerline, closest } from './walls.js';
import { workAll } from './structure.js';
import { wallLb, highOf, lowWall } from './loads.js';
import { odd, area } from './takeoff.js';
import { SLAB as R } from './takeoffrules.js';

const FT = CELL_IN / 12, dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const toEdge = (rings, p) => Math.min(...rings.map((r) => closest([...r, r[0]], p).d)) * FT;
// the beams across: lines square to the longest side, first one under each inside wall that carries weight from above, the heaviest first, then more between them until no clear slab is wider than `apart` ft. All in feet, in the turned frame of that side
function layout(rings, walls, wide, apart) {
  let u = [1, 0], best = 0; for (const r of rings) r.forEach((a, i) => { const b = r[(i + 1) % r.length], l = dist(a, b); if (l > best + 1e-6) { best = l; u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l]; } });
  const v = [-u[1], u[0]], to = (p) => [(p[0] * u[0] + p[1] * u[1]) * FT, (p[0] * v[0] + p[1] * v[1]) * FT], from = ([x, y]) => [(x * u[0] + y * v[0]) / FT, (x * u[1] + y * v[1]) / FT], P = rings.flat().map(to), b = wide / 12, step = apart + b, lines = [];
  const lo = [0, 1].map((k) => Math.min(...P.map((p) => p[k]))), hi = [0, 1].map((k) => Math.max(...P.map((p) => p[k])));
  for (const k of [0, 1]) {
    const at = [], stands = walls.map((w) => ({ a: to(w.a), b: to(w.b), lb: w.over })).filter((w) => Math.abs(w.a[k] - w.b[k]) < 0.1 && Math.abs(w.a[1 - k] - w.b[1 - k]) > 4 && w.lb > R.heavy.value).sort((p, q) => q.lb - p.lb), first = lo[k] + b / 2, end = hi[k] - b / 2, must = [first, end];
    for (const w of stands) if (must.every((x) => Math.abs(x - w.a[k]) > R.near.value)) must.push(w.a[k]);
    must.sort((p, q) => p - q).forEach((x, i) => { if (!i) return; const x0 = must[i - 1], n = Math.ceil((x - x0) / step - 1e-6); for (let j = 1; j < n; j++) at.push(x0 + ((x - x0) * j) / n); if (x < end) at.push(x); });
    for (const c of at) { const d = 0.25, n = Math.ceil((hi[1 - k] - lo[1 - k]) / d); let s = null; const put = (e) => { if (s != null && e - s > 1) lines.push({ k, at: c, s, e }); s = null; }; for (let i = 0; i < n; i++) { const t = lo[1 - k] + (i + 0.5) * d, p = from(k ? [t, c] : [c, t]), on = odd(rings, ...p) && toEdge(rings, p) > b - d / 2; if (on && s == null) s = t - d / 2; if (!on) put(t - d / 2); } put(hi[1 - k]); }
  }
  let cross = 0; for (const p of lines) if (!p.k) for (const q of lines) if (q.k && q.at > p.s && q.at < p.e && p.at > q.s && p.at < q.e) cross++;
  return { cross, across: lines.reduce((a, l) => a + l.e - l.s, 0), lines: lines.map((l) => (l.k ? [from([l.s, l.at]), from([l.e, l.at])] : [from([l.at, l.s]), from([l.at, l.e])])) };
}
// levels: as in takeoff.js, the lowest first, with `own`: the outline of its floor. typed: { slab, wide, deep, apart } in inches, inches, inches, feet. loose: ft of wall upstairs with nothing under it (takeoffframe.js)
export function foundation(levels, { typed = {}, loose = 0 } = {}) {
  const L = levels[0], rings = L?.own || []; if (!L?.geo || !rings.length) return null; const FL = area(rings) * FT * FT, edge = rings.reduce((t, r) => t + r.reduce((a, p, i) => a + dist(p, r[(i + 1) % r.length]), 0), 0) * FT, not = [];
  const W = workAll(levels.map((l) => l.st), 1, levels.map((l) => l.height))[0], lbOf = (q) => (q.dead || 0) + (q.live || 0) + (q.roof || 0);
  const walls = [...L.geo.walls.values()].filter((g) => g.w && !lowWall(g.w)).map((g) => { const c = centerline(g.w); return { id: g.w.id, c, a: c[0], b: c.at(-1), t: g.t, ft: c.reduce((s, p, i) => (i ? s + dist(p, c[i - 1]) : 0), 0) * FT, own: wallLb(g.w) * (highOf(L.st, g.w) / 12), lb: 0, straight: c.length === 2 }; }).filter((w) => w.ft > 0.5);
  let weight = 0; for (const d of W?.down || []) { const lb = d.at ? lbOf(d.q) : lbOf(d.q) * dist(d.a, d.b) * CELL_IN, p = d.at || [(d.a[0] + d.b[0]) / 2, (d.a[1] + d.b[1]) / 2]; weight += lb; let near = null; for (const w of walls) { const e = closest(w.c, p).d; if (e < w.t / 2 + 0.6 && (!near || e < near.e)) near = { w, e }; } if (near) near.w.lb += lb; }
  for (const w of walls) { w.lb /= w.ft; w.over = Math.max(0, w.lb - w.own); w.mid = [(w.a[0] + w.b[0]) / 2, (w.a[1] + w.b[1]) / 2]; w.inside = w.straight && toEdge(rings, w.mid) > 1.5; }
  const cases = [0, 1, 2].map((i) => {
    const z = Object.fromEntries(['slab', 'wide', 'deep', 'apart'].map((k) => [k, typed[k] || R[k].value[i]])), b = z.wide / 12, d = Math.max(0, z.deep - z.slab) / 12, G = layout(rings, walls.filter((w) => w.inside), z.wide, z.apart), beams = edge + G.across, plan = Math.max(0, edge * b - 4 * b * b + G.across * b - G.cross * b * b), dug = (plan * d) / 27, yards = (FL * z.slab) / 12 / 27 + dug;
    const hoops = (beams * 12) / R.hoop.value, hoop = (2 * (Math.max(4, z.wide - 6) + Math.max(6, z.deep - 6))) / 12, bars = beams * R.bars.value * R.lb.value[6], ties = hoops * hoop * R.lb.value[3], mesh = ((2 * FL * 12) / R.mesh.value[i]) * R.lb.value[3]; return { ...z, ...G, beams, dug, yards, steel: bars + ties + mesh };
  });
  const M = cases[1], reach = M.wide / 24 + 0.35, held = (p) => toEdge(rings, p) < M.wide / 12 + 0.6 || M.lines.some((l) => closest(l, p).d * FT < reach), bare = walls.filter((w) => w.inside && w.over > R.heavy.value).map((w) => { const n = Math.max(2, Math.ceil(w.ft)); let off = 0; for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; if (!held([w.a[0] + (w.b[0] - w.a[0]) * t, w.a[1] + (w.b[1] - w.a[1]) * t])) off += w.ft / n; } return { w, off }; }).filter((q) => q.off > 3);
  const posts = (W?.all || []).filter((r) => r.post && r.P > 0 && !held(r.at)), n = (x) => Math.round(x).toLocaleString('en-US');
  if (bare.length) not.push(`${n(bare.reduce((a, q) => a + q.off, 0))} ft of inside wall carry weight from above with no foundation beam right under them in this layout, up to ${n(Math.max(...bare.map((q) => q.w.lb)))} lb on a foot. Ask the engineer about a beam there.`);
  if (loose >= 1) not.push(`${n(loose)} ft of outside wall upstairs have no wall under them. The posts that will hold them bring their weight down in a few spots, and the foundation has to be thicker there. Not counted.`);
  if (posts.length) not.push(`${posts.length} ${posts.length === 1 ? 'column stands' : 'columns stand'} away from a foundation beam, with up to ${n(Math.max(...posts.map((p) => p.P)))} lb. Each needs a footing of its own. Not counted.`);
  const free = levels.filter((l) => l.over?.length && !Object.values(l.st.walls || {}).some((w) => w.bears === true) && !Object.keys(l.st.beams || {}).length).map((l) => l.name || 'the only level');
  if (free.length) not.push(`What lies over ${free.join(' and ')} is not in the weight yet: no wall there is marked as holding it up. Mark them above, under What holds the floors up.`); else if (levels.length > 1) not.push('The weight comes from the same count as Simulate: walls, roofs, columns, beams, and the floors on the walls that are marked.');
  not.push('How deep the beams go, and whether piers are needed, is for a soil test and an engineer. Big trees nearby matter too.', 'Not counted: the soil test, the engineer, the permit, soil brought in to raise the lot, hauling soil away, a concrete pump, pipes under the slab, a step down to a garage, patios, walks and the driveway.');
  return { area: FL, edge, rings, cases, weight, walls, not };
}
// what is bought and what it may cost: [low, likely, high]. price: what was typed for one yard, pound or square foot; piers: { n, each }
export function orderSlab(D, { price = {}, piers = {} } = {}) {
  const row = (k, name, where, unit, need) => { const more = R.waste.value[k], n = need.map((x, i) => Math.ceil(x * (1 + more[i]) - 1e-9)), p = price[k] ? [price[k], price[k], price[k]] : R.price[k]; return { k, name, where, unit, need, n: n[1], span: n, each: p[1], mine: !!price[k], cost: n.map((x, i) => x * p[i]) }; }, C = D.cases, a = [D.area, D.area, D.area];
  const rows = [row('concrete', 'Concrete, by the cubic yard', 'slab and beams', 'yard', C.map((c) => c.yards)), row('steel', 'Steel bars, by the pound', 'four ¾ in bars along each beam, hoops round them, ⅜ in bars both ways in the slab', 'pound', C.map((c) => c.steel)), row('poly', 'Plastic sheet, by the sq ft', 'under the slab, against damp', 'sq ft', a)];
  if (piers.n > 0) rows.push({ k: 'pier', name: 'Piers', where: 'as your engineer says', unit: 'pier', n: piers.n, span: [piers.n, piers.n, piers.n], each: piers.each || null, mine: true, cost: piers.each ? [1, 1, 1].map(() => piers.n * piers.each) : null });
  return { rows, cost: [0, 1, 2].map((i) => rows.reduce((t, r) => t + (r.cost?.[i] || 0), 0)), labor: R.labor.value.map((v) => v * D.area) };
}
// the foundation as an upright cut goes through it: stretches [{ a, b, d }] along the cut in feet, d: how deep the concrete goes there under the top of the slab, inches. side: the plane stands at one x of the plan, else at one y; at: feet
export function slabCut(D, side, at) {
  const M = D.cases[1], k = side ? 1 : 0, P = D.rings.flat().map((p) => p[k] * FT), lo = Math.min(...P), n = Math.ceil((Math.max(...P) - lo) * 12), out = []; let now = null;
  for (let i = 0; i <= n; i++) { const u = lo + (i + 0.5) / 12, p = side ? [at / FT, u / FT] : [u / FT, at / FT], on = i < n && odd(D.rings, ...p), d = !on ? 0 : toEdge(D.rings, p) < M.wide / 12 || M.lines.some((l) => closest(l, p).d * FT < M.wide / 24) ? Math.max(M.deep, M.slab) : M.slab; if (d === (now?.d || 0)) continue; if (now) { now.b = lo + i / 12; out.push(now); } now = d ? { a: lo + i / 12, d } : null; }
  return out;
}
// the foundation from above: its edge, its beams, and the walls over them, thin
export function slabPlan(D) {
  const M = D.cases[1], P = D.rings.flat(), x0 = Math.min(...P.map((p) => p[0])), x1 = Math.max(...P.map((p) => p[0])), y0 = Math.min(...P.map((p) => p[1])), y1 = Math.max(...P.map((p) => p[1])), w = M.wide / CELL_IN, f = (v) => v.toFixed(2), path = D.rings.map((r) => `M${r.map((p) => `${f(p[0])} ${f(p[1])}`).join('L')}Z`).join('');
  return `<svg class="to-plan" viewBox="${f(x0 - 1)} ${f(y0 - 1)} ${f(x1 - x0 + 2)} ${f(y1 - y0 + 2)}" role="img" aria-label="The foundation from above: ${Math.round(M.beams)} ft of beams"><defs><clipPath id="toSlab"><path d="${path}" clip-rule="evenodd"/></clipPath></defs><path d="${path}" fill="currentColor" fill-opacity=".07" fill-rule="evenodd"/><g clip-path="url(#toSlab)" fill="none" stroke="currentColor" stroke-opacity=".38"><path d="${path}" stroke-width="${f(2 * w)}"/>${M.lines.map(([a, b]) => `<path d="M${f(a[0])} ${f(a[1])}L${f(b[0])} ${f(b[1])}" stroke-width="${f(w)}"/>`).join('')}</g><g fill="none" stroke="currentColor" stroke-width=".22">${D.walls.map((q) => `<path d="M${q.c.map((p) => `${f(p[0])} ${f(p[1])}`).join('L')}"/>`).join('')}</g></svg>`;
}
