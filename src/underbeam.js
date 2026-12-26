// underbeam.js: the wall under a beam. Where a beam, a joist or a lintel rests on a wall, what comes down there is put beside what that piece of wall can take, and what would help is offered: a thicker wall, or a post in it.
// A drawn wall says what it is made of (loads.js MADE) and how thick it is, and nothing of its studs or its concrete. What is taken for those is said each time, and is the least that is usual. Never a verdict: an engineer has to check it.
import { CELL_IN } from './walls.js';
import { RULES } from './rules.js';
import * as M from './beammath.js';
import { GRADES, SIZES, steelList, widthOf, depthOf, secSay, secName } from './sections.js';
import { madeOf, wallLb } from './loads.js';
import { spot, together, workOut, nameOf, frameOf } from './structure.js';
import { nodesOf, postAt } from './colgrid.js';

const sub = (a, b) => [a[0] - b[0], a[1] - b[1]], cross = (a, b) => a[0] * b[1] - a[1] * b[0];
const KIND = ['dead', 'live', 'roof', 'wind'], FT2 = 144, U = RULES, num = (x) => String(Math.round(x * 100) / 100);
const check = (k, got, lim, unit, more = {}) => ({ k, use: lim > 0 ? got / lim : got > 1e-6 ? Infinity : 0, got, lim, unit, ...more });
// ---------- what a piece of wall can take ----------
// studs: how deep they are in a wall that is t thick: half an inch of board at each side. null: too thin for any
export const studDeep = (t) => [7.25, 5.5, 3.5].find((d) => d <= t - 1 + 0.01) ?? (t >= 3.5 ? 3.5 : null);
// n studs h high, held sideways by what is nailed to them, so they bow only out of the wall: NDS 3.7.1. And the plate they press into, across its grain: 3.10.2 and 3.10.4
// side: they stand side by side, so the plate has less wood beside each of them to help it (3.10.4)
export function studsTake({ n, d, h, CD = 1, side = false, room = 99 }) { const v = GRADES.sawn.SPF2, r = M.woodPost({ b: 1.5, d, leB: 0, leD: h, v, f: { CD, CFc: d <= 3.5 ? 1.15 : d <= 5.5 ? 1.1 : 1.05 } }); return { P: r.P * n, slender: r.slender, plate: v.Fcp * M.seatCb(side ? 1.5 * n : 1.5, room) * 1.5 * d * n }; }
// a solid concrete wall, pressed within its middle third: ACI 318 11.5.3. k: 0.8 where an end cannot turn, 1 where both can
export const concreteWall = ({ fc, t, E, h, k = 1 }) => 0.55 * 0.65 * fc * E * t * Math.max(0, 1 - ((k * h) / (32 * t)) ** 2);
// how long a piece of wall works for one load: as wide as what presses, and more to each side, up to where the wall ends or opens
const masonry = { brick: { F: U.wallBrick.value, thin: 20 }, block: { F: U.wallBrick.block, thin: 18 }, filled: { F: U.wallBrick.filled, thin: 20 } };

// Studs put side by side under a beam: el.studs = { a: n, b: n, [wall id]: n }, at its first end, its last, and where it crosses a wall between. They go along with the beam. Only as many count as stand right under it
export const studsMost = (wide) => Math.max(1, Math.ceil(wide / 1.5 - 0.05));
const whichEnd = (l, p, w) => (Math.abs(p.x) <= p.half + 6 ? 'a' : Math.abs(p.x - l.L) <= p.half + 6 ? 'b' : w.id);

// ---------- each place a beam rests on a wall ----------
// Map(wall id -> { id, spots: [{ wall, at, u, on: [members], made, checks, worst, say?, tells, lb }], worst }). what: what structure.js worked out: { f, one, fall, air, times }
export function wallsUnder({ f, one, fall, air, times }) {
  const by = new Map(), put = (id, q) => { const L = by.get(id); if (L) L.push(q); else by.set(id, [q]); };
  for (const l of f.lines) { if (l.el.bears === false || !l.props.some((p) => p.k === 'wall')) continue; const r = one(l); if (r.say) { for (const p of l.props) if (p.k === 'wall' && !p.bare) put(p.id, { l, p, unsure: r.say }); continue; } r.props.forEach((p, i) => { if (p.k === 'wall') put(p.id, { l, p, R: r.R[i] }); }); }
  const out = new Map(); for (const W of f.walls) { const L = by.get(W.w.id); if (!L) continue; const spots = [], loads = fall.wall(W.w.id).map((q) => ({ q: q.q, u: q.at ? W.F.along(q.at) * CELL_IN : null, a: q.a && W.F.along(q.a) * CELL_IN, b: q.b && W.F.along(q.b) * CELL_IN }));
    for (const o of L) { const s = spot(o.l, o.p.c ?? o.p.x); o.u = W.F.along(s.p) * CELL_IN; o.sin = Math.abs(cross(s.t, W.F.at(W.F.along(s.p)).t)); }
    for (const o of L) spots.push(place(W, o, L, loads, { air, times }));
    spots.sort((a, b) => (b.worst?.use ?? -1) - (a.worst?.use ?? -1)); out.set(W.w.id, { id: W.w.id, spots, worst: spots[0]?.worst || null }); }
  return out;
}
function place(W, o, all, loads, { air, times }) {
  const w = W.w, m = madeOf(w), t = W.t, h = W.top, { l, p, u } = o, at = W.F.at(Math.max(0, Math.min(W.F.L, u / CELL_IN))).p, base = { wall: w.id, u, at, on: [l.id], checks: [], worst: null, tells: [], lb: 0 }, no = (say) => ({ ...base, say });
  if (o.unsure) return no(`what rests on it was not worked out: ${o.unsure}`); if (!m) return no('it is a glass wall, and how much its frame holds is not known');
  // what the beam lies on: along the wall, and across it
  const over = l.el.role !== 'lintel' && o.sin >= 0.3, wide = over ? l.w : p.lb, deep = over ? Math.min(p.lb, t) : Math.min(l.w, t), kind = m.studs ? 'studs' : w.made === 'concrete' ? 'concrete' : 'masonry', T = base.tells;
  const lo = Math.max(0, ...W.opens.map((q) => q.e * CELL_IN).filter((x) => x <= u + 0.01)), hi = Math.min(W.F.L * CELL_IN, ...W.opens.map((q) => q.s * CELL_IN).filter((x) => x >= u - 0.01)), n = kind !== 'studs' ? 0 : l.el.role === 'lintel' ? Math.max(1, Math.floor(p.lb / 1.5 + 0.01)) : 1 + Math.floor(wide / U.wallStud.value), M_ = masonry[w.made], can = kind === 'studs' && over && l.el.role === 'beam' ? studsMost(l.w) : 0, end = can ? whichEnd(l, p, w) : null, put = can ? Math.min(can, l.el.studs?.[end] || 0) : 0, side = put > 1 || l.el.role === 'lintel', count = Math.max(n, put); if (can) Object.assign(base, { end, can, put, line: l, p });
  const E = kind === 'studs' ? n * U.wallStud.value : kind === 'concrete' ? wide + U.wallSpread.value * t : Math.min(wide + U.wallSpread.value * t, wide + h / 2), a = Math.max(lo, u - E / 2), b = Math.min(hi, u + E / 2), strip = Math.max(b - a, 1);
  // all that comes down on that piece: this beam, those beside it, what stands on it from above, and the wall itself
  const q = { dead: (wallLb(w) / FT2) * h * strip, live: 0, roof: 0, wind: 0 }, seat = { dead: 0, live: 0, roof: 0, wind: 0 }, add = (Q, r, k = 1) => { for (const x of KIND) Q[x] += (r[x] || 0) * k; };
  for (const g of all) if (g.R && Math.abs(g.u - u) < E / 2) { add(q, g.R); if (g !== o && !base.on.includes(g.l.id)) base.on.push(g.l.id); } add(seat, o.R);
  for (const g of loads) if (g.u != null) { if (Math.abs(g.u - u) < E / 2) add(q, g.q); } else { const [x, y] = g.a < g.b ? [g.a, g.b] : [g.b, g.a], z = Math.min(b, y) - Math.max(a, x); if (z > 0) add(q, g.q, z); }
  const C = together(kind === 'concrete' ? 'concrete' : 'wood', { live: q.live > 0, roof: q.roof > 0, wind: false }, air, times), sum = (Q, k) => Math.max(0, KIND.reduce((s, x, i) => s + Q[x] * k[i], 0)), most = (k, Q, lim) => C.map((c) => check(k, sum(Q, c.k), lim(c.CD), 'lb', c.by ? { by: c.by } : {})).reduce((x, y) => (y.use > x.use ? y : x)), K = base.checks; base.lb = sum(q, [1, 1, 1, 0]);
  if (kind === 'studs') {
    const d = studDeep(t); if (!d) return no(`it is ${num(t)} in thick, too thin for studs`); const at_ = (CD) => studsTake({ n: count, d, h, CD, side, room: side ? Math.min(u - lo, hi - u) - (l.el.role === 'lintel' ? 0 : 0.75 * count) : 99 }); K.push(most('studs', q, (CD) => at_(CD).P), most('plate', q, () => at_(1).plate)); if (at_(1).slender > 50) K.push(check('thin', at_(1).slender, 50, ''));
    T.push(`${count === 1 ? 'One stud' : `${count} studs`} counted under it, 1½ × ${d === 3.5 ? '3½' : d === 5.5 ? '5½' : '7¼'} in, spruce-pine-fir No. 2${l.el.role === 'lintel' ? ', as many as fit under its end' : put > 1 ? ', side by side' : ', with one each 16 in along the wall'}`); if (can && (l.el.studs?.[end] || 0) > can) T.push(`${l.el.studs[end]} were asked for, but only ${can} stand right under a beam this wide`);
  } else {
    const off = over ? Math.abs((p.c ?? p.x) - p.x) * o.sin : 0; if (kind === 'concrete') K.push(check('least', 4, t, 'in')); else K.push(check('least', U.wallBrick.least, t, 'in')); if (off > t / 6 + 0.01) return { ...no('the beam rests near one face of it, which bends the wall, and that is not worked out'), checks: K, worst: K[0] };
    if (kind === 'concrete') { const fc = U.wallConcrete.value; K.push(most('wall', q, () => concreteWall({ fc, t, E: strip, h })), most('seat', seat, () => 0.65 * 0.85 * fc * wide * deep), check('slim', h / t, 25, '')); T.push(`Concrete of ${fc.toLocaleString('en-US')} psi, with the least bars a wall may have. ${num(strip)} in of its length is counted as holding this`); }
    else { K.push(most('wall', q, () => M_.F * strip * t), most('seat', seat, () => U.wallSeat.value * wide * deep), check('slim', h / t, M_.thin, '')); T.push(`${{ brick: 'Bricks of 2,500 psi', block: 'Blocks of 1,000 psi over their whole face', filled: 'Filled blocks of 1,500 psi' }[w.made]}, in ordinary mortar. ${num(strip)} in of its length is counted as holding this${w.made === 'block' ? '. The top row under the beam has to be filled' : ''}`); }
  }
  T.push('Pressed straight down: wind on the wall is not counted'); base.worst = K.filter((c) => c.use > 1 || !['least', 'slim'].includes(c.k)).reduce((x, y) => (y.use > x.use ? y : x)); return base;      // how thick and how high it is has nothing to do with the load: said only where it is past its limit
}
// the places of a member on walls, the hardest worked first
export const placesOf = (W, id) => [...W.under.values()].flatMap((q) => q.spots).filter((q) => q.on[0] === id).sort((a, b) => (b.worst?.use ?? -1) - (a.worst?.use ?? -1));
// what to say on the list: the worst place of each wall, and others on it that are not beside a worse one
export function wallsOver(W) { const out = []; for (const q of W.under.values()) { const had = []; for (const s of q.spots) if (s.worst?.use > 1 && !had.some((x) => Math.abs(x.u - s.u) < 48 || x.on[0] === s.on[0])) { had.push(s); out.push(s); } } return out; }

// ---------- what would help ----------
// The next real thickness of each kind of wall. Studs: 2×4, 2×6, 2×8 with a board at each side; brick and block as they are sold, by their name; concrete by its forms
const NEXT = { wood: [4.5, 6.5, 8.25], face: [4.5, 6.5, 8.25], brick: [8, 12, 16], block: [8, 10, 12], filled: [8, 10, 12], concrete: [6, 8, 10, 12, 14, 16] };
const fine = (r) => r && !r.say && r.checks.length && r.checks.every((c) => c.use <= 1);
// posts to try, from the least: wood in a wall of studs, a steel tube else. Those that stay inside the wall come first
function postsFor(w, t) {
  const m = madeOf(w), inside = m?.studs ? studDeep(t) || t : t, tube = steelList('HSS').filter((s) => Math.abs(s.b - s.d) < 0.01 && s.d >= 3 && s.d <= 8).sort((a, b) => a.wt - b.wt).map((s) => ({ mat: 'steel', grade: 'A500C', name: s.name })), wood = [...SIZES.sawn.d.slice(0, 3).map((d) => ({ mat: 'sawn', grade: 'DF2', b: 3.5, d })), ...[5.5, 7.5].map((d) => ({ mat: 'timber', grade: 'TDF1', b: 5.5, d }))];
  const L = [...(m?.studs ? wood : []), ...tube].filter((q) => !secSay(q)), fits = (q) => Math.min(widthOf(q), depthOf(q)) <= inside + 0.01; return [...L.filter(fits).map((sec) => ({ sec })), ...L.filter((q) => !fits(q)).map((sec) => ({ sec, out: true }))];
}
// What to offer for one place: [{ t, op, why }], each tried on a copy first and offered only if it holds. o: { above, air, apply(state, op), id(): a new id }. Nothing is put in by itself. all: for the card of the beam, not of one wall
export function wallHelp(s, q, o) {
  const w = s.walls[q.wall], out = []; if (!w || !(q.worst?.use > 1)) return out; const how = { above: o.above, air: o.air }, member = q.on[0], T0 = w.thick ?? 4.5, el = s.beams[member];
  // studs side by side under it: the fewest that hold. all: at every wall of studs it rests on that is over, in one tap
  if (q.can > 1) {
    const P = (o.all ? placesOf(workOut(s, how), member) : [q]).filter((x) => x.can > 1 && x.worst?.use > 1), set = { ...el.studs }, done = [];
    for (const x of P) for (let n = Math.max(2, (x.put || 1) + 1); n <= x.can; n++) { const r = workOut(o.apply(s, { t: 'setMember', id: member, set: { studs: { ...set, [x.end]: n } } }), how), y = placesOf(r, member).find((z) => z.end === x.end && Math.abs(z.u - x.u) < 1); if (y && !y.say && y.worst.use <= 1) { set[x.end] = n; done.push(n); break; } }
    if (done.length && (o.all ? done.length === P.length : true)) { const same = done.every((n) => n === done[0]), where = done.length === 1 ? 'under it' : done.length === 2 ? 'under it at both walls' : `under it at ${done.length} walls`; out.push({ k: 'studs', t: `Put ${same ? done[0] : `${Math.min(...done)} and ${Math.max(...done)}`} studs ${where}`, op: { t: 'setMember', id: member, set: { studs: set }, label: `Put ${same ? done[0] : 'more'} studs under a beam` } }); }
  }
  const near = (r) => (r.under.get(q.wall)?.spots || []).filter((x) => Math.abs(x.u - q.u) < 24), L = NEXT[w.made] || NEXT.wood;
  for (const t of L) if (t > T0 + 0.01) { const op = { t: 'editWall', id: q.wall, set: { thick: t } }, r = workOut(o.apply(s, op), how), all = r.under.get(q.wall)?.spots || []; if (all.length && all.every((x) => !x.say && x.worst.use <= 1)) { out.push({ k: 'thick', t: `Make the wall ${num(t)} in thick`, op: { ...op, label: `Made a wall ${num(t)} in thick, to hold what rests on it` } }); break; } }
  if (el?.role === 'lintel') { const was = el.seat ?? 3; for (const seat of [3, 4.5, 6, 7.5, 9]) if (seat > was + 0.01) { const op = { t: 'setMember', id: member, set: { seat }, label: `A lintel rests ${num(seat)} in on the wall` }, r = workOut(o.apply(s, op), how), P = placesOf(r, member); if (P.length && P.every((x) => !x.say && x.worst.use <= 1) && P.length >= placesOf(workOut(s, how), member).length) { out.push({ k: 'seat', t: `Rest it on ${num(seat)} in of wall at each side`, op }); break; } } return out; }
  if (el?.role !== 'beam') return out;
  // a post under the beam, in the line of the wall. On a crossing of a grid it is the grid's own column, so that it goes along with it
  const F = frameOf(s).walls.find((x) => x.w.id === q.wall)?.F; if (!F) return out; const T = F.at(q.u / CELL_IN).t, turn = Math.round((((Math.atan2(T[1], T[0]) * 180) / Math.PI - 90 + 360) % 180) * 1000) / 1000, g = Object.values(s.grids || {}).find((x) => !x.from && x.id === el.grid), node = g && nodesOf(g).map((x) => ({ ...x, d: Math.hypot(...sub(postAt(g, x.a, x.b).at, q.at)) })).sort((a, b) => a.d - b.d)[0], id = node?.d < 1 ? node.id : o.id();
  for (const { sec, out: past } of postsFor(w, T0)) { if (node?.d < 1 && Math.abs(widthOf(sec) - depthOf(sec)) > 0.01) continue;      // a grid turns its columns its own way: only square ones there
    const put = node?.d < 1 ? [{ t: 'setGrid', id: g.id, set: { must: { ...g.must, [node.id]: 1 } } }, { t: 'addMember', kind: 'column', id, el: { at: q.at, sec } }] : [{ t: 'addMember', kind: 'column', id, el: { at: q.at.map((v) => Math.round(v * 1e4) / 1e4), turn, sec } }], op = { t: 'batch', ops: put, label: 'Put a post in a wall, under a beam' }, st = o.apply(s, op); if (!st.columns?.[id]) break; const r = workOut(st, how), l = r.frame.of(member).find((x) => x.props.some((p) => p.id === id)); if (!l) break; if (!fine(r.of(id)) || near(r).some((x) => x.on.includes(member) && x.worst?.use > 1)) continue;
    out.push({ k: 'post', t: `Put a post in the wall: ${secName(sec)}${past ? ', which shows past it' : ''}`, op, id }); break;
  }
  return out;
}
export const whoRests = (s, q) => q.on.slice(0, 2).map((id) => nameOf(s, id)).join(' and ') + (q.on.length > 2 ? ` and ${q.on.length - 2} more` : '');
// where they stand: for each wall under a line of beam, the outline of each stud, in plan squares
export function studsAt(s, l) {
  const f = frameOf(s); return l.props.filter((p) => p.k === 'wall').flatMap((p) => { const W = f.walls.find((q) => q.w.id === p.id), n = W && madeOf(W.w)?.studs ? Math.min(studsMost(l.w), l.el.studs?.[whichEnd(l, p, W.w)] || 0) : 0, d = W && studDeep(W.t); if (!(n > 1) || !d) return []; const c = W.F.at(W.F.along(spot(l, p.x).p)), at = (x, y) => [c.p[0] + (c.t[0] * x - c.t[1] * y) / CELL_IN, c.p[1] + (c.t[1] * x + c.t[0] * y) / CELL_IN]; return [Array.from({ length: n }, (_, i) => { const x = (i - n / 2) * 1.5; return [at(x, -d / 2), at(x + 1.5, -d / 2), at(x + 1.5, d / 2), at(x, d / 2)]; })]; });
}
