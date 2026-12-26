// Will it stand? Goes up through a building and finds the floors, roofs, walls, beams and columns that nothing carries (the Simulate button). Pure: states and outlines in, a list of what falls and why out.
// Units: plan in cells of 6 in, reaches in inches. What it takes for granted, and says: where no joists are drawn a floor is made of ordinary wood joists, the deepest one buys; they lie the shorter way
// between what holds; a floor may stick out half as far as it reaches. A roof drawn as a shape is taken to reach from wall to wall. It is a first look, never a verdict.
import { RULES } from './rules.js';
import { CELL_IN, boxOf, union, intersect, area } from './walls.js';
import { insideAny, outersOf } from './levels.js';
import { frameOf, spot, standing, workOut, workAll, strongest, enough, nameOf, holds, placeOf, feetIn, pct, CHECK, hasFrame, needLintel } from './structure.js';
import { chords, lowWall } from './loads.js';
import { propsOf } from './sections.js';
import { isRoof } from './rooftool.js';
import { shapeFoot } from './shapes.js';

const sub = (a, b) => [a[0] - b[0], a[1] - b[1]], dot = (a, b) => a[0] * b[0] + a[1] * b[1], cross = (a, b) => a[0] * b[1] - a[1] * b[0], len = (a) => Math.hypot(a[0], a[1]), go = (p, d, k) => [p[0] + d[0] * k, p[1] + d[1] * k];
// the joist a floor is taken to be made of where none is drawn
export const PLAIN = { mat: 'sawn', grade: 'DF2', b: 1.5, d: 11.25 }, PLAIN_APART = 16;
// How far it reaches before it is at its limit in bending or shear, inches. live: people or snow on it, lb a square foot; CD: how much more wood carries for a short time
export function plainReach(live, CD = 1) {
  const P = propsOf(PLAIN), w = (((RULES.loadDead.value + live) * PLAIN_APART) / 12) / 12 + P.w, S = (P.b * P.d ** 2) / 6, M = P.v.Fb * (P.f.CF || 1) * 1.15 * CD * S; return Math.min(Math.sqrt((8 * M) / w), (4 / 3) * ((P.v.Fv * CD * P.b * P.d) / w));
}
// how far a ray from p goes to the first of some lines [{ a, b, half }], cells, and which: null when it meets none
function hit(p, d, L) {
  let k0 = Infinity, s = null; for (const q of L) { const e = sub(q.b, q.a), D = cross(d, e); if (Math.abs(D) < 0.17 * len(e)) continue; const w = sub(q.a, p), k = cross(w, e) / D, u = cross(w, d) / D, h = q.half ? q.half / Math.abs(D / len(e)) : 0; if (k > -h - 1e-9 && u >= -1e-3 - (q.half || 0) / len(e) && u <= 1 + 1e-3 + (q.half || 0) / len(e) && Math.max(0, k - h) < k0) { k0 = Math.max(0, k - h); s = { ...q, k }; } }
  return s && { k: k0, s };
}
// The ways joists may lie: along and across the walls that carry, the longest first
function waysOf(L) { const w = new Map(); for (const q of L) { const e = sub(q.b, q.a), t = ((Math.atan2(e[1], e[0]) * 180) / Math.PI + 360) % 90, k = Math.round(t / 5) * 5 % 90; const o = w.get(k) || { n: 0, t }; o.n += len(e); w.set(k, o); } const T = [...w.values()].sort((a, b) => b.n - a.n).slice(0, 3); return (T.length ? T : [{ t: 0 }]).flatMap(({ t }) => { const r = (t * Math.PI) / 180; return [[Math.cos(r), Math.sin(r)], [-Math.sin(r), Math.cos(r)]]; }); }

// One level: s its state, rings the floor or flat roof over it. low: the same for the level below it, or null on the ground. o: { reach (in), above: the work of the level above, air, lowest }
function levelOf(s, rings, low, o) {
  const f0 = frameOf(s, true), gone = new Map(), loose = new Set(), out = { s, walls: [], loose, members: [], furn: [], shapes: [], patches: [], unsure: [] };
  // walls and columns that stand on a floor that falls go with it; those with nothing right under them stand, but hold nothing up
  const under = (P) => { if (!low) return 'ok'; const n = P.length, down = P.filter((p) => !low.near(p) && low.falls(p)).length; if (down > n / 2) return 'falls'; return P.filter((p) => low.near(p)).length >= n / 2 ? 'ok' : 'loose'; };
  const all = new Set(); for (const W of f0.walls) { all.add(W.w.id); const P = Array.from({ length: 9 }, (_, i) => W.F.at((W.F.L * (i + 0.5)) / 9).p), k = under(P); if (k === 'falls') { out.walls.push(W.w.id); gone.set(W.w.id, 'it stood on a floor that fell'); } else if (k === 'loose') loose.add(W.w.id); }
  for (const w of Object.values(s.walls)) if (!all.has(w.id) && low) { const P = Array.from({ length: 5 }, (_, i) => [w.x1 + ((w.x2 - w.x1) * (i + 0.5)) / 5, w.y1 + ((w.y2 - w.y1) * (i + 0.5)) / 5]); if (under(P) === 'falls') out.walls.push(w.id); }
  for (const c of f0.cols) if (holds(c.el)) { const k = under([c.at]); if (k === 'falls') gone.set(c.id, 'it stood on a floor that fell'); else if (k === 'loose') gone.set(c.id, 'it stands on a floor, with nothing under it on the level below'); }
  // beams, joists and columns: what is past its limit, or has nothing under it, falls; and then what rested on that
  let now = s; if (hasFrame(s)) for (let n = 0; n < 12; n++) {
    const less = (o_) => Object.fromEntries(Object.entries(o_ || {}).filter(([id]) => !gone.has(id) && !loose.has(id))); now = { ...s, walls: less(s.walls), beams: less(s.beams), columns: less(s.columns), doors: Object.fromEntries(Object.entries(s.doors || {}).filter(([, d]) => !gone.has(d.wall) && !loose.has(d.wall))), wins: Object.fromEntries(Object.entries(s.wins || {}).filter(([, d]) => !gone.has(d.wall) && !loose.has(d.wall))) };
    for (const b of Object.values(now.beams)) if (b.role === 'lintel' && !now.doors[b.of] && !now.wins[b.of]) delete now.beams[b.id]; const more = new Map(), w = workOut(now, { above: o.above, air: o.air, lowest: o.lowest });
    const few = (q) => { const m = /^(\d+) of the (\d+) /.exec(q.say); return !!m && +m[1] <= +m[2] / 2; };      // a joist or two without a seat do not take the row with them
    for (const q of standing(now)) if (q.hard && !few(q) && ['end', 'short', 'floats'].includes(q.code)) more.set(q.id, n ? 'what held it is gone' : q.say.replace(nameOf(now, q.id), 'it').replace(/^it /, 'it ')); for (const r of w.all) { if (more.has(r.id)) continue; const el = s.beams?.[r.id] || s.columns?.[r.id]; if (!el || !holds(el)) continue; if (r.say) { if (!n) out.unsure.push(r.id); continue; } const c = r.checks?.length && strongest(r); if (c && c.use > 1) more.set(r.id, `${CHECK[c.k].toLowerCase()} is at ${pct(c.use)} of its limit`); }
    if (!more.size) break; for (const [k, v] of more) gone.set(k, v);
  }
  for (const [id, why] of gone) if (s.beams?.[id] || s.columns?.[id]) out.members.push({ id, why });
  // what carries: whole walls, and beams and joists that hold
  const f = hasFrame(s) ? frameOf(now, true) : f0, L = []; for (const W of f.walls) if (!gone.has(W.w.id) && !loose.has(W.w.id) && W.w.bears !== false && !lowWall(W.w) && W.top >= f.clear - 1) for (const c of chords(W.F)) L.push({ a: c.a, b: c.b, half: W.t / 2 / CELL_IN, id: W.w.id });
  for (const l of f.lines) if (l.el.role !== 'lintel' && holds(l.el) && l.top >= f.clear - 24) { const n = l.arc ? 6 : 1, P = Array.from({ length: n + 1 }, (_, i) => spot(l, l.x0 + ((l.x1 - l.x0) * i) / n).p); for (let i = 0; i < n; i++) L.push({ a: P[i], b: P[i + 1], half: l.w / 2 / CELL_IN, id: l.id }); }
  const pts = f.cols.filter((c) => holds(c.el)); out.near = (p) => L.some((q) => { const e = sub(q.b, q.a), k = Math.max(0, Math.min(1, dot(sub(p, q.a), e) / (dot(e, e) || 1))); return len(sub(p, go(q.a, e, k))) <= q.half + RULES.wallSet.value / CELL_IN; }) || pts.some((c) => len(sub(p, c.at)) * CELL_IN <= c.half + 6); out.lines = L;
  // the floor over it, a square at a time
  const wide = o.reach / CELL_IN, cells = new Map(); let st = 2, B = null; if (rings?.length) {
    B = boxOf(rings.flat()); const a = Math.abs(area(rings)); while (a / st / st > 2600) st++; const outer = outersOf(rings), E = outer.flatMap((r) => r.map((p, i) => ({ a: p, b: r[(i + 1) % r.length] }))), D = waysOf(L), nx = Math.ceil((B[2] - B[0]) / st), ny = Math.ceil((B[3] - B[1]) / st); out.st = st; out.B = B; out.nx = nx;
    out.look = (p) => {      // { m: the shortest clear way across it that something holds at both sides, d } — carried when m is no more than it reaches
      let best = { m: Infinity, d: null }; for (const d of D) { const n = [-d[0], -d[1]], a_ = hit(p, d, L), b_ = hit(p, n, L), ea = hit(p, d, E)?.k ?? 0, eb = hit(p, n, E)?.k ?? 0, A = a_ && a_.k <= ea + 0.6 ? a_ : null, C = b_ && b_.k <= eb + 0.6 ? b_ : null;
        if (A && C) { const m = A.k + C.k; if (m < best.m) best = { m, d, A, C }; } else if (A || C) { const [h, past, e] = A ? [A, eb, ea] : [C, ea, eb], out_ = h.k + past; if (out_ <= wide / 2 && e - h.k >= out_) return { m: 0, d }; if (!best.d) best = { m: Infinity, d, A, C, out: out_ }; } } return best;
    };
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const p = [B[0] + (i + 0.5) * st, B[1] + (j + 0.5) * st]; if (!insideAny(p, rings)) continue; const q = out.look(p); if (q.m > wide + 1 / CELL_IN) cells.set(j * nx + i, { p, ...q }); }
  }
  const left = new Set(cells.keys()); while (left.size) {
    const k0 = left.values().next().value, C = [], todo = [k0]; left.delete(k0); while (todo.length) { const k = todo.pop(); C.push(k); for (const q of [k % out.nx ? k - 1 : -1, (k + 1) % out.nx ? k + 1 : -1, k - out.nx, k + out.nx]) if (left.has(q)) { left.delete(q); todo.push(q); } }
    const sq = C.length * st * st / 4; if (sq < 9) { for (const k of C) cells.delete(k); continue; } const rows = []; { const S = new Set(C); for (const k of C) if (!(k % out.nx) || !S.has(k - 1)) { let e = k; while ((e + 1) % out.nx && S.has(e + 1)) e++; const x0 = B[0] + (k % out.nx) * st, x1 = B[0] + ((e % out.nx) + 1) * st, y0 = B[1] + ((k / out.nx) | 0) * st; rows.push([[x0, y0], [x1, y0], [x1, y0 + st], [x0, y0 + st]]); } }
    const mid = C.reduce((a, k) => [a[0] + cells.get(k).p[0] / C.length, a[1] + cells.get(k).p[1] / C.length], [0, 0]), worst = C.map((k) => cells.get(k)).reduce((a, b) => (b.m > a.m + 0.1 && Number.isFinite(b.m) || !Number.isFinite(a.m) && Number.isFinite(b.m) || Math.abs(b.m - a.m) <= 0.1 && len(sub(b.p, mid)) < len(sub(a.p, mid)) ? b : a)), box = boxOf(rows.flat()), open = C.every((k) => !Number.isFinite(cells.get(k).m));
    out.patches.push({ rings: intersect(union(rows), rings), sq, span: open ? null : worst.m * CELL_IN, at: worst.p, d: worst.d, A: worst.A, C: worst.C, box, none: !L.length, n: C.length });
  }
  out.falls = (p) => { if (!cells.size || !B) return false; const i = Math.floor((p[0] - B[0]) / st), j = Math.floor((p[1] - B[1]) / st); return i >= 0 && i < out.nx && j >= 0 && cells.has(j * out.nx + i); }; out.area = out.patches.reduce((a, p) => a + p.sq, 0);
  // how far it hangs through there: 0 beside what holds, 1 where that is farthest away
  const off = (p) => L.reduce((m, q) => { const e = sub(q.b, q.a), k = Math.max(0, Math.min(1, dot(sub(p, q.a), e) / (dot(e, e) || 1))); return Math.min(m, len(sub(p, go(q.a, e, k)))); }, Infinity), ALL = [...cells.values()].map((c) => c.p); const most = Math.max(...ALL.map(off).filter(Number.isFinite), 1); out.hang = (p) => { const m = off(p); return Number.isFinite(m) ? 1 - (1 - Math.min(1, m / most)) ** 2 : 1; };
  out.nearest = (p) => (out.falls(p) ? p : ALL.reduce((a, q) => (len(sub(q, p)) < len(sub(a, p)) ? q : a), ALL[0] || p));
  // why, in words
  for (const p of out.patches) {
    const inBox = (id) => f0.lines.some((l) => l.id === id && [0.2, 0.5, 0.8].some((k) => { const q = spot(l, l.L * k).p; return q[0] >= p.box[0] - 2 && q[0] <= p.box[2] + 2 && q[1] >= p.box[1] - 2 && q[1] <= p.box[3] + 2; })), fell = out.members.filter((m) => s.beams?.[m.id] && inBox(m.id)), broke = fell[0]; p.by = fell.map((m) => m.id);
    const nearBox = (id) => { const w = s.walls[id]; return w && Math.max(w.x1, w.x2) >= p.box[0] - 3 && Math.min(w.x1, w.x2) <= p.box[2] + 3 && Math.max(w.y1, w.y2) >= p.box[1] - 3 && Math.min(w.y1, w.y2) <= p.box[3] + 3; };
    p.why = broke ? `${nameOf(s, broke.id)} gives way: ${broke.why}${fell.length > 1 ? `. So ${fell.length > 2 ? 'do' : 'does'} ${fell.length - 1} more` : ''}` : out.walls.some(nearBox) ? 'The walls that held it stood on the floor that fell' : p.none && pts.length ? 'It has columns under it and no beams. A flat concrete slab on columns alone is not worked out here' : p.none ? 'Nothing under it holds weight. Glass and low walls do not' : [...loose].some((id) => nearBox(id) && s.walls[id].bears !== false && !lowWall(s.walls[id]) && [0.3, 0.5, 0.7].some((k) => { const w = s.walls[id], q = [w.x1 + (w.x2 - w.x1) * k, w.y1 + (w.y2 - w.y1) * k]; return cells.size && out.falls(q); })) ? 'The walls under it stand on a floor, with no wall or beam under them on the level below' : p.span == null ? 'One side of it has nothing to rest on' : `It reaches ${feetIn(Math.round(p.span))} with nothing under it. Ordinary joists reach ${feetIn(Math.floor(o.reach))}`;
  }
  // what stands on the floor that falls, and roofs whose walls fell
  if (low) { for (const q of Object.values(s.furn || {})) if (low.falls([q.x, q.y])) out.furn.push(q.id); }
  for (const sh of Object.values(s.shapes || {})) { if (sh.cut) continue; const on = (sh.slope?.on || []).filter((id) => s.walls[id]); if (isRoof(sh) && on.length) { const lost = on.filter((id) => gone.has(id) || loose.has(id) || !L.some((q) => q.id === id)); if (lost.length > on.length / 2) out.shapes.push({ id: sh.id, roof: true, why: lost.some((id) => gone.has(id)) ? 'The walls under this roof fell' : lost.some((id) => loose.has(id)) ? 'The walls under this roof stand on a floor, with nothing under them on the level below' : 'The walls under this roof do not hold weight' }); } else if (low && !isRoof(sh)) { const F = shapeFoot(sh)?.rings?.flat(); if (F?.length) { const b = boxOf(F); if (low.falls([(b[0] + b[2]) / 2, (b[1] + b[3]) / 2])) out.shapes.push({ id: sh.id }); } } }
  return out;
}

// The whole building. levels: their states from the ground up; over[i]: the outline of the floor or flat roof over level i; reach: how far a floor reaches, inches (null: ordinary joists)
// { levels, faults: [{ level, kind: 'floor' | 'roof' | 'member' | 'shape', why, at, ... }], reach, roofReach, plain, notes }
export function standUp(levels, over, { rise = null, reach = null } = {}) {
  const air = placeOf(levels, rise), work = workAll(levels, 1, rise), plain = plainReach(RULES.loadFloor.value), roofs = plainReach(air.flat ?? air.roof, air.CD), out = [], faults = [], opt = (i) => ({ reach: i === levels.length - 1 ? Math.max(roofs, reach || 0) : reach || plain, above: work[i + 1] || null, air, lowest: i === 0 });
  levels.forEach((s, i) => {
    const r = levelOf(s, over[i] || [], out[i - 1] || null, opt(i)), top = i === levels.length - 1; out.push(r); r.patches.forEach((p, n) => faults.push({ level: i, kind: top ? 'roof' : 'floor', n, why: p.why, at: p.at, sq: p.sq, span: p.span, by: p.by }));
    for (const m of r.members) if (!r.patches.some((p) => p.by.includes(m.id))) { const l = frameOf(s).of(m.id)[0], c = s.columns?.[m.id]; faults.push({ level: i, kind: 'member', id: m.id, why: `${nameOf(s, m.id)} gives way: ${m.why}`, at: c ? c.at : l ? go(l.A, l.t, l.L / 2 / CELL_IN) : [0, 0] }); } for (const q of r.shapes) if (q.roof) { const b = boxOf(shapeFoot(s.shapes[q.id]).rings.flat()); faults.push({ level: i, kind: 'shape', id: q.id, why: q.why, at: [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2] }); }
  });
  return { levels: out, faults, reach: reach || plain, roofReach: opt(levels.length - 1).reach, plain, typed: !!reach, over, opt, notes: { lintels: levels.reduce((a, s) => a + needLintel(s).length, 0), unsure: out.reduce((a, r) => a + r.unsure.length, 0), slopes: levels.some((s) => Object.values(s.shapes || {}).some((sh) => !sh.cut && isRoof(sh))), unset: air.unset, framed: levels.some(hasFrame) } };
}

// ---------- what to put under it ----------
const BAY = 144;      // inches: a beam that is offered has something under it at least this often, so that its size is an ordinary one
// Beams across the middle of a patch, with columns where they are long: { ops, beams, columns, left: how much still falls, sq ft } or null. apply(s, op): the state with it. id(k): a new id
export function offerFor(R, fault, first, { apply, id, inMat }) {
  const r = R.levels[fault.level], p = r?.patches[fault.n], low = R.levels[fault.level - 1] || null; if (p?.by.length) return larger_(R, fault, first, { apply, id, inMat }); if (p?.none) return frameUnder(R, fault, first, { apply, id, inMat }); if (!p?.A || !p.C || p.span == null) return null; const s = r.s, o = R.opt(fault.level), wide = o.reach / CELL_IN, d = p.d, e = [-d[1], d[0]], span = p.span / CELL_IN, E = outersOf(R.over[fault.level]).flatMap((q) => q.map((a, i) => ({ a, b: q[(i + 1) % q.length] }))); let best = null;
  const round = (q) => q.map((x) => Math.round(x * 1e4) / 1e4), try_ = (n, shift) => {
    const cols = [], beams = []; for (let j = 1; j <= n; j++) {
      const q = go(go(p.at, d, p.A.k), d, -(span * j) / (n + 1) + shift), ends = [1, -1].map((g) => { const w = [e[0] * g, e[1] * g], h = hit(q, w, r.lines), edge = hit(q, w, E); if (h && h.k <= (edge?.k ?? 1e9) + 0.6) return { at: round(go(q, w, h.s.k)), on: h.s.id }; return edge ? { at: round(go(q, w, Math.max(0, edge.k - 0.6))), on: null } : null; }); if (ends.some((x) => !x)) return null;
      const T = sub(ends[1].at, ends[0].at), l = len(T); if (l < 4) return null; const m = Math.ceil((l * CELL_IN) / BAY - 1e-6), S = Array.from({ length: m + 1 }, (_, i) => (i === 0 ? ends[0] : i === m ? ends[1] : { at: round(go(ends[0].at, T, i / m)), on: null }));
      for (const x of S) if (!x.on) { x.on = id('co'); cols.push({ t: 'addMember', kind: 'column', id: x.on, el: { at: x.at, sec: first.column } }); } for (let i = 0; i < m; i++) beams.push({ t: 'addMember', kind: 'beam', id: id('be'), el: { role: 'beam', a: { at: S[i].at, on: S[i].on }, b: { at: S[i + 1].at, on: S[i + 1].on }, sec: first.beam } });
    }
    if (low && cols.some((c) => !low.near(c.el.at))) return null; const ops = [...cols, ...beams]; const t = sizeAll(apply(s, { t: 'batch', ops }), beams, cols, o, inMat); if (!t) return null; const again = levelOf(t, R.over[fault.level], low, o); return { ops, beams: beams.length, columns: cols.length, left: again.area, bad: again.members.length };
  };
  const n0 = Math.max(1, Math.ceil(span / wide - 1e-6) - 1), had = r.members.length; for (const n of [n0, n0 + 1]) for (const shift of [0, 2, -2, 4, -4]) { if (span / (n + 1) + Math.abs(shift) > wide + 0.1) continue; const q = try_(n, shift); if (!q || q.bad > had) continue; if (r.area - q.left < Math.min(p.sq * 0.5, r.area * 0.5)) continue; if (!best || q.left < best.left - 1) best = q; if (best.left <= r.area - p.sq + 1) return best; } return best;
}
// a beam under it gives way: a larger one in its place, or the largest and a column under its middle where no size there is carries it
function larger_(R, fault, first, how) {
  const r = R.levels[fault.level], p = r.patches[fault.n], o = R.opt(fault.level), low = R.levels[fault.level - 1] || null, more = { above: o.above, air: o.air, lowest: o.lowest }, mine = r.members.filter((m) => p.by.includes(m.id)), bad = mine.filter((m) => /of its limit$/.test(m.why)), round = (q) => q.map((x) => Math.round(x * 1e4) / 1e4); if (!bad.length || mine.some((m) => !bad.includes(m) && m.why !== 'what held it is gone')) return null;
  let t = r.s; const ops = []; let cols = 0, big = 0; const put = (op) => { ops.push(op); t = how.apply(t, op); }, fit = (id) => { for (const mat of [t.beams[id].sec.mat, 'glulam', 'steel']) { const was = t.beams[id].sec, z = enough(mat === was.mat ? t : { ...t, beams: { ...t.beams, [id]: { ...t.beams[id], sec: how.inMat(was, mat) } } }, id, more); if (z) return z; } return null; };
  for (const { id } of bad) { const z = fit(id); if (z) { big++; put({ t: 'setMember', kind: 'beam', id, set: { sec: z } }); continue; } const l = frameOf(t).of(id)[0], at = round(spot(l, l.L / 2).p); if (l.arc || l.el.role !== 'beam' || l.L < 96 || (low && !low.near(at))) return null; const c = how.id('co'); put({ t: 'addMember', kind: 'column', id: c, el: { at, sec: first.column } }); const z2 = fit(id); if (!z2) return null; big++; cols++; put({ t: 'setMember', kind: 'beam', id, set: { sec: z2 } }); const zc = ['timber', 'steel'].map((m) => enough(m === 'timber' ? t : { ...t, columns: { ...t.columns, [c]: { ...t.columns[c], sec: how.inMat(first.column, m, true) } } }, c, more)).find(Boolean); if (!zc) return null; put({ t: 'setMember', kind: 'column', id: c, set: { sec: zc } }); }
  const again = levelOf(t, R.over[fault.level], low, o); return again.members.length > r.members.length - mine.length || r.area - again.area < p.sq * 0.5 ? null : { ops, beams: big, columns: cols, left: again.area, bad: again.members.length, larger: true };
}
// the least deep size that carries what Stroom can count, for each part that is offered; the state with them, or null when one has none
function sizeAll(t, beams, cols, o, inMat) {
  const more = { above: o.above, air: o.air, lowest: o.lowest }; for (const op of [...beams, ...cols]) { const col = op.kind === 'column', key = col ? 'columns' : 'beams', was = op.el.sec; let z = null; for (const mat of col ? ['timber', 'steel'] : ['built', 'glulam', 'steel']) { const u = { ...t, [key]: { ...t[key], [op.id]: { ...t[key][op.id], sec: mat === was.mat ? was : inMat(was, mat, col) } } }; if ((z = enough(u, op.id, more))) break; } if (!z) return null; op.el = { ...op.el, sec: z }; t = { ...t, [key]: { ...t[key], [op.id]: { ...t[key][op.id], sec: z } } }; } return t;
}
// Nothing under it holds weight at all (a glass house): columns and beams along its edges, a foot inside, and across the middle where that is still too far
function frameUnder(R, fault, first, how) {
  const r = R.levels[fault.level], p = r.patches[fault.n], o = R.opt(fault.level), low = R.levels[fault.level - 1] || null, all = outersOf(R.over[fault.level]); if (r.members.length || Object.keys(r.s.columns || {}).length || all.length !== 1) return null; let P = all[0].filter((q, i, L) => { const a = L[(i - 1 + L.length) % L.length], b = L[(i + 1) % L.length]; return Math.abs(cross(sub(q, a), sub(b, q))) > 1e-3 * len(sub(q, a)) * len(sub(b, q)); }); if (P.length < 3 || P.length > 12 || P.some((q, i) => len(sub(P[(i + 1) % P.length], q)) < 8)) return null;
  const g = Math.sign(area([P])), L = P.map((a, i) => { const b = P[(i + 1) % P.length], d = sub(b, a), l = len(d), n = [(-d[1] / l) * g, (d[0] / l) * g]; return { p: go(a, n, 2), d: [d[0] / l, d[1] / l] }; }), C = L.map((q, i) => { const u = L[(i - 1 + L.length) % L.length], D = cross(u.d, q.d); return D ? go(u.p, u.d, cross(sub(q.p, u.p), q.d) / D) : q.p; }).map((q) => q.map((x) => Math.round(x * 1e4) / 1e4));
  const cols = C.map((at) => ({ t: 'addMember', kind: 'column', id: how.id('co'), el: { at, sec: first.column } })), beams = []; C.forEach((a, i) => { const j = (i + 1) % C.length, b = C[j], T = sub(b, a), m = Math.ceil((len(T) * CELL_IN) / BAY - 1e-6); let last = { at: a, on: cols[i].id }; for (let k = 1; k <= m; k++) { let to = { at: b, on: cols[j].id }; if (k < m) { const at = go(a, T, k / m).map((x) => Math.round(x * 1e4) / 1e4), c = { t: 'addMember', kind: 'column', id: how.id('co'), el: { at, sec: first.column } }; cols.push(c); to = { at, on: c.id }; } beams.push({ t: 'addMember', kind: 'beam', id: how.id('be'), el: { role: 'beam', a: last, b: to, sec: first.beam } }); last = to; } });
  if (low && cols.some((c) => !low.near(c.el.at))) return null; const t = sizeAll(how.apply(r.s, { t: 'batch', ops: [...cols, ...beams] }), beams, cols, o, how.inMat); if (!t) return null; const again = levelOf(t, R.over[fault.level], low, o); if (again.members.length) return null; const out = { ops: [...cols, ...beams], beams: beams.length, columns: cols.length, left: again.area, bad: 0 }; if (!again.patches.length) return out;
  const n = again.patches.reduce((a, q, i, A) => (q.sq > A[a].sq ? i : a), 0), more = offerFor({ ...R, levels: R.levels.map((q, i) => (i === fault.level ? again : q)) }, { ...fault, n }, first, how); if (!more) return null; const ops = [...out.ops, ...more.ops], t2 = sizeAll(how.apply(r.s, { t: 'batch', ops }), ops.filter((q) => q.kind === 'beam'), ops.filter((q) => q.kind === 'column'), o, how.inMat); if (!t2) return null; const end = levelOf(t2, R.over[fault.level], low, o); return end.members.length ? null : { ops, beams: out.beams + more.beams, columns: out.columns + more.columns, left: end.area, bad: 0 };
}
