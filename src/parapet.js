// parapet.js: the walls round a flat roof (docs/geometry/ROOFS.md, 1.6). A parapet is a real wall that stands on the edge of its roof (wall.stands, as the front of a dormer does) and not the wall below going on
// past it. Three reasons. It has a height and a thickness of its own, and one wall here has one thickness from its foot to its top. A side of a roof may lie over several walls, and one wall may go on past
// the corner of the roof, so "the wall below" is not one thing. And the roof lies on its walls to their outer face: what stands on that edge belongs to the roof, moves with it and goes with it.
//
// What a person decides is kept in the roof: slope.para for the whole of it, slope.by[side].para for one side, { h: how high over the highest place of the roof, t: how thick }, h 0: none. The walls follow
// from that and are written into the step itself, so a saved drawing plays back without any of this. A parapet that is changed as a wall (its height, its thickness, or taken away) changes the roof.
//   wall.stands = the roof, wall.para = the side it stands on
import { frameOf } from './shapes.js';
import { eaved, paraOf, sideKey, withPara, fallOf } from './slope.js';
import { RULES } from './rules.js';
import { linesUnder, joins } from './roofs.js';
import { solidOf, exactly, boxOf } from './solids.js';
import { solveWalls, ringArea, CELL_IN } from './walls.js';

const tidy = (x) => Math.round(x * 1e6) / 1e6 + 0, sub = (a, b) => [a[0] - b[0], a[1] - b[1]], dot = (a, b) => a[0] * b[0] + a[1] * b[1], cross = (a, b) => a[0] * b[1] - a[1] * b[0], len = (a) => Math.hypot(...a);
// in cells, to a hundredth of an inch: an outline found from walls is off by less than that here and there, and two walls that all but line up make no clean corner
const even = (x) => Math.round((x / CELL_IN) * 1000) / 1000 + 0;
export const parapetsOf = (s, roof = null) => Object.values(s?.walls || {}).filter((w) => w.para != null && w.stands && (!roof || w.stands === roof));
// only a flat roof has them: over a slope a level parapet would be as high as the slope climbs. What was asked for stays written in the roof, and is there again once it lies flatter
export const tooSteep = (sh) => Math.abs(fallOf(sh.slope)?.p || 0) > RULES.lowSlope.value;
export const canStand = (sh) => !!sh?.slope && !sh.slope.pitch && !tooSteep(sh) && !sh.slope.stands && joins(sh) && !!solid(sh).plane;
const solid = (sh) => exactly(() => solidOf(sh));

// The walls a roof asks for: [{ key, h, t, height (over the floor of the level, in), a, b, bulge } in cells]
const kept = new WeakMap();
export function wanted(sh) { let r = kept.get(sh); if (!r) kept.set(sh, (r = asked(sh))); return r; }
function asked(sh) {
  const lines = linesUnder(sh); if (!lines.some((l) => !l.meets && paraOf(sh.slope, l.key)) || !canStand(sh)) return []; const top = boxOf(solid(sh)).hi[2], out = [];
  // its outlines as the roof has them, eaves and all, the inside on the left
  const R = []; for (const l of lines) (R[l.ring] ||= []).push(l); const loops = R.map((L, h) => { const p = L.map((l) => l.a), n = L.length, on = (ringArea(p) > 0) === (h === 0); return { p: on ? p : [...p].reverse(), edge: p.map((_, i) => (on ? i : (2 * n - 2 - i) % n)) }; }), E = eaved(sh.slope, loops, true); if (E.say) return [];
  E.L.forEach((P, h) => {
    const n = P.length, S = P.map((a, i) => { const b = P[(i + 1) % n], l = len(sub(b, a)), d = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], key = sideKey(h, loops[h].edge[i]), line = lines.find((q) => q.key === key), q = line.meets ? null : paraOf(sh.slope, key), m = [-d[1], d[0]]; return { key, a, b, d, m, q, c: dot(m, a) + (q ? q.t / 2 : 0) }; });
    // where the middle line of one ends at the next side: at the middle line of the parapet there, or at the edge of the roof, and short enough that no corner of it stands out over a slanting edge
    const end = (s, o, at, sg) => { const k = cross(s.m, o.m); if (Math.abs(k) < 1e-4) return [at[0] + s.m[0] * (s.c - dot(s.m, at)), at[1] + s.m[1] * (s.c - dot(s.m, at))]; const x = [(s.c * o.m[1] - o.c * s.m[1]) / k, (o.c * s.m[0] - s.c * o.m[0]) / k], back = o.q ? 0 : (Math.abs(dot(s.d, o.d)) / Math.abs(k)) * (s.q.t / 2); return [x[0] + s.d[0] * back * sg, x[1] + s.d[1] * back * sg]; };
    const L = S.map((s, i) => s.q && { ...s, p: end(s, S[(i + n - 1) % n], s.a, 1), r: end(s, S[(i + 1) % n], s.b, -1) });
    // a curved edge comes as many short sides: those that lie on one circle are one curved wall
    const alike = (x, y) => x && y && x.q.h === y.q.h && x.q.t === y.q.t && dot(x.d, y.d) > 0.93 && dot(x.d, y.d) < 1 - 1e-7;
    const round = (a, b, c) => { const D = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1])); if (Math.abs(D) < 1e-6) return null; const A = dot(a, a), B = dot(b, b), C = dot(c, c), q = [(A * (b[1] - c[1]) + B * (c[1] - a[1]) + C * (a[1] - b[1])) / D, (A * (c[0] - b[0]) + B * (a[0] - c[0]) + C * (b[0] - a[0])) / D]; return { q, R: len(sub(a, q)) }; };
    // the circle that some of these sides lie on, through their two ends and the middle, or null: one of them is off it
    const circle = (L) => { const P = [...L.map((s) => s.p), L.at(-1).r], C = round(P[0], P[P.length >> 1], P.at(-1)); return C && P.every((p) => Math.abs(len(sub(p, C.q)) - C.R) < 0.12) ? C : null; };
    const from = Math.max(0, L.findIndex((s, i) => !alike(L[(i + n - 1) % n], s))), Q = L.map((_, i) => L[(from + i) % n]);
    for (let i = 0; i < n;) {
      const s = Q[i]; if (!s) { i++; continue; } let j = i, C = null, turn = 0; while (j + 1 < n && alike(Q[j], Q[j + 1])) { const w = Math.asin(Math.max(-1, Math.min(1, cross(Q[j].d, Q[j + 1].d)))), c = w * turn < 0 || Math.abs(turn + w) > 3.12 ? null : circle(Q.slice(i, j + 2)); if (!c) break; C = c; turn += w; j++; }
      const e = Q[j], put = (a, b, bulge) => out.push({ key: s.key, h: s.q.h, t: s.q.t, height: tidy(top + s.q.h), a: a.map(even), b: b.map(even), ...(bulge ? { bulge: tidy(bulge / CELL_IN) } : {}) });
      if (j - i > 1) { const a = s.p, b = e.r, c = len(sub(b, a)) / 2, mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], u = [(b[0] - a[0]) / c / 2, (b[1] - a[1]) / c / 2], sg = turn > 0 ? 1 : -1, h = Math.sqrt(Math.max(0, C.R * C.R - c * c)) * (Math.abs(turn) > Math.PI / 2 && dot(sub(C.q, mid), [-u[1], u[0]]) * sg < 0 ? -1 : 1); put(a, b, (h - C.R) * sg); i = j + 1; } else { put(s.p, s.r); i++; }
    }
  });
  return out.filter((w) => len(sub(w.a, w.b)) > 1e-3);
}

// ---------- a step, with what it does to them ----------
// s: before it, t: after it. The operations that have to be added so that each roof has the parapets it asks for, and no more
export function edged(s, t) {
  const ops = [], have = parapetsOf(t), old = parapetsOf(s); if (!have.length && !old.length && !Object.values(t.shapes || {}).some((q) => q.slope && (q.slope.para || Object.values(q.slope.by || {}).some((v) => v?.para)))) return ops;
  const taken = new Set(); for (const w of have) if (!t.shapes?.[w.stands]) { ops.push({ t: 'delWall', id: w.id }); taken.add(w.id); }
  for (let sh of Object.values(t.shapes || {})) {
    if (!sh.slope || sh.cut) continue; const mine = have.filter((w) => w.stands === sh.id), was = s.shapes?.[sh.id];
    // changed as a wall: the side it stands on is changed. Not while the roof itself is
    if (was && JSON.stringify(was.slope) === JSON.stringify(sh.slope) && canStand(sh)) { let slope = sh.slope; for (const o of old) { if (o.stands !== sh.id) continue; const w = t.walls[o.id], q = paraOf(slope, o.para); if (!q) continue; const now = w ? { h: Math.max(0, tidy(q.h + (w.height ?? o.height) - o.height)), t: w.thick ?? q.t } : { h: 0, t: q.t }; if (now.h !== q.h || now.t !== q.t) slope = withPara(slope, o.para, now); }
      if (slope !== sh.slope) { ops.push({ t: 'setShape', id: sh.id, set: { slope } }); sh = { ...sh, slope }; } }
    const left = new Set(mine), L = wanted(sh); for (const q of L) {
      const w = mine.find((x) => left.has(x) && x.para === q.key), to = { x1: q.a[0], y1: q.a[1], x2: q.b[0], y2: q.b[1], height: q.height, thick: q.t }; if (!w) { let id = `${sh.id}p${q.key.replace(':', '_')}`; while (t.walls[id] || taken.has(id)) id += '_'; taken.add(id); ops.push({ t: 'addWall', id, ...to, ...(q.bulge ? { bulge: q.bulge } : {}), stands: sh.id, para: q.key }); continue; }
      left.delete(w); const set = Object.fromEntries(Object.entries({ ...to, bulge: q.bulge || 0 }).filter(([k, v]) => Math.abs((w[k] ?? 0) - v) > 1e-5)); if (Object.keys(set).length) ops.push({ t: 'editWall', id: w.id, set, carry: false });
    }
    for (const w of left) ops.push({ t: 'delWall', id: w.id });
  }
  return ops;
}
export function withParapets(s, op, after) { const ops = edged(s, after(op)); return ops.length ? { t: 'batch', ops: [...(op.t === 'batch' ? op.ops : [op]), ...ops], ...(op.label ? { label: op.label } : {}) } : op; }

// The parapets of each roof, solved by themselves as the walls of a dormer are (dormer.js, upOf): [{ id, on, sh, state, geo, G, foot, top, hide }]
const ups = new Map();
export function edgesOf(s) {
  const by = new Map(); for (const w of parapetsOf(s)) { if (!by.has(w.stands)) by.set(w.stands, []); by.get(w.stands).push(w); } return [...by].flatMap(([id, L]) => { const sh = s.shapes?.[id]; if (!sh?.slope) return []; const walls = Object.fromEntries(L.map((w) => [w.id, w])), key = JSON.stringify(walls); let r = ups.get(key); if (!r) { const q = { ...s, up: true, shell: { ...s.shell, open: true }, walls, wins: {}, doors: {}, rows: {}, furn: {}, stairs: {}, shapes: {} }; r = { state: q, geo: solveWalls(q, []), G: [] }; if (ups.size > 200) ups.delete(ups.keys().next().value); ups.set(key, r); }
    return [{ id: `${id}+`, on: id, sh, ...r, foot: footOf(sh), top: Math.max(...L.map((w) => w.height)), para: true, hide: !!sh.hide }]; });
}
// how high the upper face of a flat roof is at its walls, where it is lowest
export const footOf = (sh) => frameOf(sh).o[2] + (sh.slope.thick || 0);
