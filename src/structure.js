// structure.js: the columns, beams, joists and lintels of a level (docs/geometry/STRUCTURE.md): what they are, how they follow what holds them, what holds each end, what rests on them,
// and how hard each one works. Pure: no page, no drawing (framing.js makes their solids). Plan in cells of 6 in, heights and sizes in inches.
//
// state.columns[id]: { id, at: [x, y], turn, sec, h?, foot?, bears?: false, out? }            h: a typed height, or nothing: up to what it carries. foot: how far above the floor it starts
// state.beams[id]:   { id, role: 'beam' | 'joist' | 'lintel', a: { at, on? }, b: { at, on? }, over: [a, b], sec, top?, drop?, row?: { w, s }, of?, seat?, use?, wide?, more?, brace?, bears?: false, out? }
//   on: the column, wall or beam that end follows. over: inches it runs on past that. top: a typed height of its top, drop: inches under the ceiling. row: w cells to its left, a joist every s inches
//   of: the opening a lintel stands over. use: what the floor on it is for. wide: feet of floor it carries, typed. more: { dead, live } lb a foot besides. brace: 'ends' where nothing holds its top still
// An element is never changed in place: every change makes a new object, so copies of a state share them.
import { RULES } from './rules.js';
import { frame } from './openings.js';
import { shellWalls, wallT, CELL_IN, DEF_H_IN, centerline } from './walls.js';
import { isCurved } from './curve.js';
import { DOOR_H } from './prisms.js';
import { propsOf, secSay, widthOf, depthOf, secName, gradeOf, isWood, steelSteps, SIZES, STEEL, num } from './sections.js';
import * as M from './beammath.js';

const sub = (a, b) => [a[0] - b[0], a[1] - b[1]], dot = (a, b) => a[0] * b[0] + a[1] * b[1], cross = (a, b) => a[0] * b[1] - a[1] * b[0], len = (a) => Math.hypot(a[0], a[1]), along = (p, t, k) => [p[0] + t[0] * k, p[1] + t[1] * k];
const tidy = (v) => (Math.abs(v - Math.round(v)) < 1e-6 ? Math.round(v) : Math.round(v * 1e6) / 1e6), pt = (p) => [tidy(p[0]), tidy(p[1])];
export const memberOf = (s, id) => s?.columns?.[id] || s?.beams?.[id] || null, isColumn = (s, id) => !!s?.columns?.[id], hasFrame = (s) => !!(s && (Object.keys(s.columns || {}).length || Object.keys(s.beams || {}).length));
export const clearOf = (s) => s.clearH ?? DEF_H_IN, holds = (el) => el.bears !== false;
const WORD = { beam: 'Beam', joist: 'Joists', lintel: 'Lintel' };
export const wordFor = (s, id) => (s.columns?.[id] ? 'column' : s.beams?.[id]?.role === 'joist' ? 'row of joists' : s.beams?.[id]?.role || 'beam');
// Column 2, Beam 1, Joists 1: by the order they were drawn
export function nameOf(s, id) { const c = s.columns?.[id]; if (c) return `Column ${Object.keys(s.columns).indexOf(id) + 1}`; const b = s.beams?.[id]; if (!b) return s.walls?.[id] || String(id).startsWith('shell:') ? 'the wall' : 'what held it'; return `${WORD[b.role] || 'Beam'} ${Object.values(s.beams).filter((x) => x.role === b.role).findIndex((x) => x.id === id) + 1}`; }

// ---------- making and changing ----------
export function memberSay(kind, el) {
  const sec = secSay(el.sec); if (sec) return sec; const num_ = (v, lo, hi) => v == null || (Number.isFinite(v) && v >= lo && v <= hi), P = (p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite);
  if (el.out && !(el.out.k === 'wrap' ? el.out.t >= 0.25 && el.out.t <= 24 : el.out.k === 'drawn' && el.out.pts?.length > 2)) return 'its outside is not known'; if (el.out?.k === 'drawn' && !coreIn(el)) return 'the part that carries does not fit inside the drawn outline';
  if (kind === 'column') return !P(el.at) ? 'it has no place' : !num_(el.h, 6, 2400) ? 'a column has to be 6 in to 200 ft high' : !num_(el.foot, -240, 600) ? 'its foot is too far from the floor' : null;
  if (el.sec.round) return 'a beam cannot be round here yet'; if (el.role === 'lintel') return el.of ? (num_(el.seat, 0.5, 48) ? null : 'a lintel has to rest half an inch to 4 ft at each side') : 'it has no opening';
  if (!P(el.a?.at) || !P(el.b?.at)) return 'it has no place'; if (len(sub(el.b.at, el.a.at)) * CELL_IN < 6) return 'a beam has to be at least 6 in long'; if (el.row && !(el.row.s >= 4 && el.row.s <= 240)) return 'joists have to be 4 in to 20 ft apart'; if (el.row && Math.abs(el.row.w) * CELL_IN / el.row.s > 400) return 'that is more than 400 joists';
  return (el.over || []).every((x) => num_(x, 0, 1200)) && num_(el.top, 0, 2400) && num_(el.drop, -60, 600) && num_(el.wide, 0, 200) ? null : 'a size is out of range';
}
const bare = (o) => { const q = { ...o }; for (const k of Object.keys(q)) if (q[k] == null) delete q[k]; return q; };
export const madeMember = (id, el) => bare({ ...structuredClone(el), id }), changedMember = (el, set) => bare({ ...el, ...structuredClone(set), id: el.id });
// the outline round a core, corners in inches from the middle of its top (a beam) or its middle (a column)
export function coreIn(el) { const w = widthOf(el.sec) / 2, d = depthOf(el.sec), P = el.out.pts, y = el.at ? [-d / 2, d / 2] : [-d, 0]; return [[-w, y[0]], [w, y[0]], [w, y[1]], [-w, y[1]]].every((p) => inside(p, P)) && !P.some((p) => p[0] > -w + 1e-6 && p[0] < w - 1e-6 && p[1] > y[0] + 1e-6 && p[1] < y[1] - 1e-6); }
function inside([x, y], P) { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [a, b] = P[i], [p, q] = P[j], L = Math.hypot(p - a, q - b) || 1; if (Math.abs((p - a) * (y - b) - (q - b) * (x - a)) / L < 1e-6 && (x - a) * (x - p) + (y - b) * (y - q) <= 1e-6) return true; if ((b > y) !== (q > y) && x < ((p - a) * (y - b)) / (q - b) + a) c = !c; } return c; }
export function moveMember(el, m, own = () => true) {      // an affine map (model.js xform). own(id): does what it follows move with it?
  const [a, b, c, d, e, f] = m, T = ([x, y]) => pt([a * x + c * y + e, b * x + d * y + f]), det = a * d - b * c;
  if (el.at) { const g = ((el.turn || 0) * Math.PI) / 180, v = [a * Math.cos(g) + c * Math.sin(g), b * Math.cos(g) + d * Math.sin(g)]; return bare({ ...el, at: T(el.at), turn: tidy((((Math.atan2(v[1], v[0]) * 180) / Math.PI) % 360 + 360) % 360) || null }); }
  if (el.role === 'lintel') return el; const end = (q) => bare({ at: T(q.at), on: q.on && own(q.on) ? q.on : null }), A = end(el.a), B = end(el.b); return { ...el, a: A, b: B, ...(el.row ? { row: { ...el.row, w: tidy(det < 0 ? -el.row.w : el.row.w) } } : {}) };
}

// ---------- where they are ----------
const wallsOf = (s) => [...(s.shell && !s.shell.open ? shellWalls(s.shell) : []), ...Object.values(s.walls || {})];
const wallAt = (s, id) => s.walls?.[id] || (String(id).startsWith('shell:') && s.shell && !s.shell.open ? shellWalls(s.shell).find((w) => w.id === id) : null);
const solidWall = (w) => w && w.kind !== 'glass' && w.kind !== 'guard' && w.kind !== 'rail';
export const openingOf = (s, id) => s.doors?.[id] || s.wins?.[id];
export function openSize(s, o) { const door = !!s.doors?.[o.id]; return { s: o.s, e: o.s + o.width, sill: door ? 0 : o.sill ?? 30, head: door ? o.head ?? DOOR_H * 12 : o.head ?? 84 }; }
// Beams go where what they follow goes, in the same step. An end on a column is at the column; on a wall or a beam it is where the beam's own line meets it. What is gone leaves the end where it was.
// moved: (id) the point an end had on it, before; so a wall that slides takes the end square along with it
export function settleFrame(s) {
  if (s.columns && !Object.keys(s.columns).length) delete s.columns; if (s.beams && !Object.keys(s.beams).length) delete s.beams; if (!s.beams) return;
  for (let pass = 0; pass < 3; pass++) { let any = false;
    for (const el of Object.values(s.beams)) {
      if (el.role === 'lintel') { if (!openingOf(s, el.of)) { delete s.beams[el.id]; any = true; } continue; }
      let A = el.a.at, B = el.b.at; const to = (q, me, far) => { if (!q.on) return me; const c = s.columns?.[q.on]; if (c) return c.at; const L = lineOf(s, q.on); if (!L) return me; return meetLine(me, far, L) || me; };
      const A0 = to(el.a, A, B), B0 = to(el.b, B, A0), A1 = to(el.a, A0, B0); if (len(sub(A1, B0)) * CELL_IN < 6 || (len(sub(A1, A)) < 1e-6 && len(sub(B0, B)) < 1e-6)) continue; s.beams[el.id] = { ...el, a: { ...el.a, at: pt(A1) }, b: { ...el.b, at: pt(B0) } }; any = true;
    } if (!any) break; }
}
// the line a wall or a beam runs along: [p, q], or null
function lineOf(s, id) { const w = wallAt(s, id); if (w) return isCurved(w) ? null : [[w.x1, w.y1], [w.x2, w.y2]]; const b = s.beams?.[id]; return b && b.role !== 'lintel' ? [b.a.at, b.b.at] : null; }
// where the line from p to q crosses a line, no further than a little past its ends. null: it does not
function meetLine(p, q, [a, b]) { const d = sub(p, q), e = sub(b, a), D = cross(d, e), L = len(e); if (Math.abs(D) < 1e-9 * len(d) * L || Math.abs(D) < 0.05 * len(d) * L) return null; const k = cross(sub(a, q), e) / D, v = dot(sub(along(q, d, k), a), e) / (L * L); return v > -1 / L && v < 1 + 1 / L ? along(q, d, k) : null; }
// what an end put at p would rest on: { id, at }, or null. reach: cells
export function holderAt(s, p, reach = 1.5, skip = null, from = null) {
  let best = null; const near = (id, at, d, first) => { if (d <= reach && (!best || first < best.first || (first === best.first && d < best.d))) best = { id, at: pt(at), d, first }; };
  for (const c of Object.values(s.columns || {})) if (c.id !== skip && holds(c)) near(c.id, c.at, Math.max(0, len(sub(c.at, p)) - widthOf(c.sec) / 2 / CELL_IN), 0);
  for (const b of Object.values(s.beams || {})) if (b.id !== skip && b.role === 'beam' && holds(b)) { const t = sub(b.b.at, b.a.at), L = len(t), k = dot(sub(p, b.a.at), t) / L / L; if (k >= -0.001 && k <= 1.001) { const q = along(b.a.at, t, k); near(b.id, (from && meetLine(p, from, [b.a.at, b.b.at])) || q, len(sub(q, p)), 1); } }
  for (const w of wallsOf(s)) if (solidWall(w)) { const F = frame(w), k = Math.max(0, Math.min(F.L, F.along(p))), q = F.at(k).p; near(w.id, (from && !isCurved(w) && meetLine(p, from, [[w.x1, w.y1], [w.x2, w.y2]])) || q, Math.max(0, len(sub(q, p)) - wallT(w) / 2), 2); }
  return best;
}

// ---------- reading a level ----------
// Everything about the frame of a level that its drawings and its checks ask: { cols, lines, of(id), clear }.
//   line: { el, i, A, B, t, n, L, x0, x1, top, bot, w, props, gaps, clash } — x in inches from A; x0, x1 where the solid begins and ends
//   prop: { x, lb, k: 'column' | 'wall' | 'beam' | 'lintel', id, line?, how: 'on' | 'hung', half }   gap: { e, k, id, say }
const NEAR = 24, TOUCH = 0.5;      // inches: how far past its end a support is named as the one it stops short of; two heights that differ by less touch
export function topOf(s, el) { if (el.role === 'lintel') { const o = openingOf(s, el.of); return o ? openSize(s, o).head + depthOf(el.sec) : 0; } return el.top ?? clearOf(s) - (el.drop || 0); }
const memo = new Map();
const keyOf = (s) => JSON.stringify([s.columns, s.beams, clearOf(s), s.walls, s.doors, s.wins, s.shell && [s.shell.open, s.shell.w, s.shell.h]]);
export function frameOf(s) { if (!hasFrame(s)) return { cols: [], lines: [], of: () => [], clear: clearOf(s), names: {} }; const k = keyOf(s); let f = memo.get(k); if (!f) { f = read(s); if (memo.size > 40) memo.delete(memo.keys().next().value); memo.set(k, f); } return f; }
export const linesOf = (el) => {      // the middle of each beam of it, in the plan
  const d = sub(el.b.at, el.a.at), L = len(d) || 1, n = [-d[1] / L, d[0] / L], w = el.row ? Math.abs(el.row.w) * CELL_IN : 0, sg = Math.sign(el.row?.w || 1), at = [0]; if (el.row) { for (let x = el.row.s; x < w - 1.5; x += el.row.s) at.push(x); if (w > 1.5) at.push(w); } return at.map((k) => ({ off: k, A: along(el.a.at, n, (sg * k) / CELL_IN), B: along(el.b.at, n, (sg * k) / CELL_IN) }));
};
function read(s) {
  const clear = clearOf(s), walls = wallsOf(s).filter(solidWall).map((w) => ({ w, F: frame(w), t: wallT(w) * CELL_IN, top: Math.min(clear, w.height ?? clear), opens: [...Object.values(s.doors || {}), ...Object.values(s.wins || {})].filter((o) => o.wall === w.id && o.s != null).map((o) => ({ o, ...openSize(s, o) })) })), lines = [], over = Object.fromEntries(Object.values(s.beams || {}).filter((b) => b.role === 'lintel').map((b) => [b.of, b.id]));
  for (const el of Object.values(s.beams || {})) {
    const w = widthOf(el.sec), dep = depthOf(el.sec), top = topOf(s, el), put = (A, B, i, more = {}) => { const d = sub(B, A), l = len(d) || 1, t = [d[0] / l, d[1] / l]; lines.push({ el, id: el.id, i, A, B, t, n: [-t[1], t[0]], L: l * CELL_IN, x0: 0, x1: l * CELL_IN, top, bot: top - dep, w, props: [], gaps: [], clash: [], ...more }); };
    if (el.role === 'lintel') { const o = openingOf(s, el.of), W = o && walls.find((q) => q.w.id === o.wall); if (!W) continue; const z = openSize(s, o), seat = el.seat ?? RULES.lintelSeat.value * 2, a = Math.max(0, z.s - seat / CELL_IN), b = Math.min(W.F.L, z.e + seat / CELL_IN); put(W.F.at(a).p, W.F.at(b).p, 0, { host: W, seat: [(z.s - a) * CELL_IN, (b - z.e) * CELL_IN], bent: isCurved(W.w) }); continue; }
    const ends = [el.a, el.b].map((q) => q.on && !s.columns?.[q.on] && lineOf(s, q.on)); linesOf(el).forEach((q, i) => { const A = (ends[0] && i && meetLine(q.A, q.B, ends[0])) || q.A, B = (ends[1] && i && meetLine(q.B, q.A, ends[1])) || q.B; put(A, B, i, { off: q.off }); });
  }
  // a column goes up to the lowest beam over it, or to the ceiling. A roof cuts it off (framing.js)
  const cols = Object.values(s.columns || {}).map((c) => { const half = Math.min(widthOf(c.sec), depthOf(c.sec)) / 2, on = lines.filter((l) => l.el.role !== 'lintel' && offLine(l, c.at, half)), foot = c.foot || 0, low = Math.min(...on.map((l) => l.bot)); return { el: c, id: c.id, at: c.at, half, foot, top: c.h != null ? foot + c.h : on.length ? low : clear, auto: c.h == null, under: on.length > 0 }; });
  for (const l of lines) if (l.el.role === 'lintel') { l.props = [{ x: l.seat[0] / 2, lb: l.seat[0], k: 'wall', id: l.host.w.id, how: 'on', half: l.seat[0] / 2 }, { x: l.L - l.seat[1] / 2, lb: l.seat[1], k: 'wall', id: l.host.w.id, how: 'on', half: l.seat[1] / 2 }].filter((p) => p.lb > 0.4); }
  for (const l of lines) if (l.el.role !== 'lintel') supports(s, l, cols, walls, lines, over);
  return { s, cols, lines, walls, clear, of: (id) => lines.filter((l) => l.id === id), col: (id) => cols.find((c) => c.id === id) };
}
const xOn = (l, p) => dot(sub(p, l.A), l.t) * CELL_IN, yOn = (l, p) => dot(sub(p, l.A), l.n) * CELL_IN, offLine = (l, p, half) => { const x = xOn(l, p), o = l.el.over || [0, 0]; return Math.abs(yOn(l, p)) <= half + 0.25 && x >= -(o[0] || 0) - half - 0.25 && x <= l.L + (o[1] || 0) + half + 0.25; };
function supports(s, l, cols, walls, lines, over) {
  const o = l.el.over || [0, 0], lo = -(o[0] || 0), hi = l.L + (o[1] || 0), found = [], gap = (x, k, id, say) => l.gaps.push({ x, k, id, say });
  const short = (x) => (x < lo ? lo - x : x > hi ? x - hi : 0);      // how far past the drawn end
  for (const c of cols) {
    if (!holds(c.el) || Math.abs(yOn(l, c.at)) > c.half + 0.25) continue; const x = xOn(l, c.at), far = short(x); if (far > NEAR + c.half) continue;
    if (far > c.half + 0.25) { if (far - c.half > 0.25) gap(x, 'column', c.id, `stops ${num(far - c.half)} in short of ${nameOf(s, c.id)}`); continue; }
    if (c.top < l.bot - TOUCH) { gap(x, 'column', c.id, `is ${num(l.bot - c.top)} in above the top of ${nameOf(s, c.id)}`); continue; } if (c.foot > l.bot - 1) continue;
    found.push({ x, lb: 2 * c.half, k: 'column', id: c.id, how: 'on', half: c.half, b: widthOf(c.el.sec) });
  }
  for (const W of walls) {
    if (isCurved(W.w)) { const k = W.F.along(along(l.A, l.t, l.L / CELL_IN)), ends = [l.A, l.B].map((p, e) => [p, e]).filter(([p]) => W.F.off(p) * CELL_IN <= W.t / 2 + 0.25 && W.F.along(p) >= 0 && W.F.along(p) <= W.F.L); for (const [p, e] of ends) found.push({ x: e ? l.L : 0, lb: W.t, k: 'wall', id: W.w.id, how: 'on', half: W.t / 2 }); continue; }
    const a = [W.w.x1, W.w.y1], t = W.F.at(0).t, sin = Math.abs(cross(l.t, t)); if (sin < 0.17) continue; const x = (cross(sub(a, l.A), t) / cross(l.t, t)) * CELL_IN, p = along(l.A, l.t, x / CELL_IN), u = W.F.along(p), half = W.t / 2 / sin; if (u * CELL_IN < -W.t / 2 - 3 || (u - W.F.L) * CELL_IN > W.t / 2 + 3) continue; const far = short(x);
    if (far > NEAR + half) continue; const end = Math.abs(x - lo) <= half + 0.25 || Math.abs(x - hi) <= half + 0.25 || Math.abs(x) <= half + 0.25 || Math.abs(x - l.L) <= half + 0.25; if (far > half + 0.25) { if (![...cols].some((c) => found.some((f) => f.k === 'column' && Math.abs(f.x - (x < lo ? 0 : l.L)) < NEAR))) gap(x, 'wall', W.w.id, `stops ${num(far - half)} in short of the wall`); continue; }
    if (W.w.bears === false || (!end && !W.w.bears)) { l.through = [...(l.through || []), W.w.id]; continue; } if (W.top < l.bot - TOUCH) { gap(x, 'wall', W.w.id, `is ${num(l.bot - W.top)} in above the top of the wall`); continue; }
    const op = W.opens.find((q) => u > q.s - 1e-6 && u < q.e + 1e-6); if (op && op.head <= l.bot + 0.01 && over[op.o.id]) { found.push({ x, lb: 2 * half, k: 'lintel', id: over[op.o.id], how: 'on', half, wall: W.w.id, u }); continue; }
    if (op) { if (op.sill >= l.top || op.head <= l.bot + 0.01) { gap(x, 'open', op.o.id, `rests over ${s.doors?.[op.o.id] ? 'a door' : 'a window'} with no lintel`); l.bare = [...(l.bare || []), op.o.id]; } else gap(x, 'open', op.o.id, `runs into ${s.doors?.[op.o.id] ? 'a door' : 'a window'}`); found.push({ x, lb: 2 * half, k: 'wall', id: W.w.id, how: 'on', half, bare: true }); continue; }
    found.push({ x, lb: 2 * half, k: 'wall', id: W.w.id, how: 'on', half, u });
  }
  for (const h of lines) {
    if (h.id === l.id || h.el.role === 'lintel') continue; const sin = Math.abs(cross(l.t, h.t)); if (sin < 0.17) continue; const x = (cross(sub(h.A, l.A), h.t) / cross(l.t, h.t)) * CELL_IN, p = along(l.A, l.t, x / CELL_IN), u = xOn(h, p), hv = h.el.over || [0, 0], half = h.w / 2 / sin, mine = l.w / 2 / sin, far = short(x); if (u < -(hv[0] || 0) - mine - 0.25 || u > h.L + (hv[1] || 0) + mine + 0.25 || far > NEAR + half) continue;
    const myEnd = Math.abs(x) <= half + 0.3 || Math.abs(x - l.L) <= half + 0.3, itsEnd = Math.abs(u) <= mine + 0.3 || Math.abs(u - h.L) <= mine + 0.3, tells = [l.el.a.on, l.el.b.on].includes(h.id), told = [h.el.a.on, h.el.b.on].includes(l.id), below = h.top <= l.bot + TOUCH;
    if (h.bot >= l.top - TOUCH) continue; if (!holds(h.el)) continue;
    if (far > half + 0.3) { if (tells || h.el.role === 'beam') gap(x, 'beam', h.id, `stops ${num(far - half)} in short of ${nameOf(s, h.id)}`); continue; }
    if (below) { if (h.top < l.bot - TOUCH) { if (tells) gap(x, 'beam', h.id, `is ${num(l.bot - h.top)} in above ${nameOf(s, h.id)}`); continue; } found.push({ x, lb: 2 * half, k: 'beam', id: h.id, line: h.i, at: u, how: 'on', half }); continue; }
    if (told && !tells) continue; if (tells || (myEnd && !itsEnd)) found.push({ x, lb: 0, k: 'beam', id: h.id, line: h.i, at: u, how: 'hung', half }); else if (!itsEnd && !(l.el.role === 'joist' && h.el.role === 'joist')) l.clash.push({ x, k: 'beam', id: h.id });
  }
  // a column under a crossing, or beside a wall, holds it; a wall and a column in one place count once
  found.sort((a, b) => ({ column: 0, lintel: 1, wall: 2, beam: 3 }[a.k] - { column: 0, lintel: 1, wall: 2, beam: 3 }[b.k])); const P = []; for (const f of found) if (!P.some((q) => Math.abs(q.x - f.x) < Math.max(1, Math.min(q.half + f.half, 6)) && !(q.k === 'wall' && f.k === 'wall' && q.id === f.id))) P.push(f); P.sort((a, b) => a.x - b.x);
  l.gaps = l.gaps.filter((q) => !P.some((p) => !p.bare && Math.abs(p.x - Math.max(lo, Math.min(hi, q.x))) < p.half + 1)); l.props = P;
  // where the solid ends: on a support it runs to its far side (an inch less in a wall, or it would show outside), and it stops at the side of what it hangs on
  const at = (x) => P.find((p) => Math.abs(p.x - x) <= p.half + 0.3), reach = (p) => (!p ? 0 : p.how === 'hung' ? -p.half : p.k === 'wall' || p.k === 'lintel' ? Math.max(0, p.half - 1) : p.half), a = !o[0] && at(0), b = !o[1] && at(l.L); l.x0 = a ? a.x - reach(a) : lo; l.x1 = b ? b.x + reach(b) : hi; if (l.x1 - l.x0 < 3) { l.x0 = lo; l.x1 = hi; }
  for (const p of P) if (p.how === 'on') { const from = Math.max(l.x0, p.x - p.half), to = Math.min(l.x1, p.x + p.half); p.lb = Math.max(0, to - from); p.c = (from + to) / 2; } else p.c = Math.max(l.x0, Math.min(l.x1, p.x));
  l.ends = [0, 1].map((e) => { const x = e ? l.L : 0; return { p: at(x), over: o[e] || 0, gap: l.gaps.filter((q) => (e ? q.x > l.L / 2 : q.x <= l.L / 2))[0] }; });
}
// which end, in words, by the way it runs in the plan
export function endWord(l, e) { const t = e ? l.t : [-l.t[0], -l.t[1]]; return Math.abs(t[0]) >= Math.abs(t[1]) ? (t[0] > 0 ? 'right' : 'left') : t[1] > 0 ? 'lower' : 'upper'; }

// ---------- what is wrong with how it stands ----------
// [{ id, code: 'end' | 'short' | 'floats' | 'clash' | 'alone' | 'empty' | 'open', hard, say, at, x }] — whatever a column or beam contradicts by where it is
export function standing(s, below = null) {
  const f = frameOf(s), out = [], at = (l, x) => { const p = along(l.A, l.t, x / CELL_IN); return { x: p[0], y: p[1] }; };
  for (const id of new Set(f.lines.filter((l) => holds(l.el)).map((l) => l.id))) {
    const L = f.of(id), N = nameOf(s, id), many = L.length > 1, bad = new Map(), add = (key, l, x, hard, say, code) => { const q = bad.get(key); if (q) q.n++; else bad.set(key, { n: 1, id, code, hard, say, at: at(l, x), x }); };
    for (const l of L) {
      if (l.el.role === 'lintel') { l.props.length < 2 && add('seat', l, l.L / 2, true, 'has nothing to rest on at one side: the wall ends there', 'end'); continue; } const good = l.props.filter((p) => !p.bare);
      for (const g of l.gaps) if (g.k === 'open') add(`open${g.id}`, l, g.x, false, g.say, 'open');
      l.ends.forEach((q, e) => { if (q.over || (q.p && !q.p.bare) || q.p?.bare) return; const g = q.gap && q.gap.k !== 'open' ? q.gap : null, way = endWord(l, e); if (g) add(`gap${e}${g.id}`, l, e ? l.L : 0, true, `has nothing under its ${way} end: it ${g.say}`, 'short'); else { const lost = (e ? l.el.b : l.el.a).on, firm = good.length >= 2; add(`end${e}`, l, e ? l.L : 0, !firm, `has nothing under its ${way} end${lost && !memberOf(s, lost) && !wallAt(s, lost) ? ': what held it was taken away' : ''}`, 'end'); } });
      if (good.length < 2 && l.ends.every((q) => q.over || q.p)) add('one', l, l.L / 2, true, good.length ? 'is held at one place only' : 'has nothing under it', 'end');
      for (const c of l.clash) add(`x${c.id}`, l, c.x, true, `runs through ${nameOf(s, c.id)} at the same height`, 'clash');
    }
    for (const b of bad.values()) { const { n, ...q } = b; out.push({ ...q, say: many ? `${n} of the ${L.length} in ${N} ${n > 1 ? b.say.replace(/^\w+/, (w) => ({ is: 'are', has: 'have' })[w] || w.replace(/s$/, '')) : b.say}` : `${N} ${b.say}` }); }
  }
  const on = new Set(f.lines.filter((l) => holds(l.el)).flatMap((l) => l.props.map((p) => p.id)));
  for (const c of f.cols) { if (!holds(c.el)) continue; const N = nameOf(s, c.id), P = { x: c.at[0], y: c.at[1] }; if (!on.has(c.id) && !c.roof) out.push({ id: c.id, code: 'empty', hard: false, say: `Nothing rests on ${N}`, at: P }); if (c.foot > 0.5 && !f.lines.some((l) => offLine(l, c.at, l.w / 2) && Math.abs(l.top - c.foot) < 1)) out.push({ id: c.id, code: 'floats', hard: true, say: `${N} stands on nothing: its foot is ${num(c.foot)} in above the floor`, at: P }); if (below && !standsOn(below, c)) out.push({ id: c.id, code: 'below', hard: false, say: `${N} stands on the floor, with no column, beam or wall under it on the level below`, at: P }); }
  return out;
}
const standsOn = (f, c) => f.cols.some((q) => holds(q.el) && len(sub(q.at, c.at)) * CELL_IN <= q.half + c.half) || f.lines.some((l) => holds(l.el) && offLine(l, c.at, l.w / 2 + 1)) || f.walls.some((W) => W.F.off(c.at) * CELL_IN <= W.t / 2 + 1 && W.F.along(c.at) >= -0.1 && W.F.along(c.at) <= W.F.L + 0.1);

// ---------- openings that need a lintel ----------
// The walls of a level that hold weight: said to (bears), or a beam or a row of joists ends on them, or a roof rests on them. [{ o, wall, why }] for each opening in one without a lintel
export function needLintel(s) {
  const f = frameOf(s), has = new Set(Object.values(s.beams || {}).filter((b) => b.role === 'lintel').map((b) => b.of)), why = new Map(), framed = hasFrame(s); for (const w of Object.values(s.walls || {})) if (w.bears) why.set(w.id, 'holds weight');
  for (const l of f.lines) if (holds(l.el)) for (const p of l.props) { const w = p.k === 'wall' ? p.id : p.wall; if (w && !why.has(w) && l.el.role !== 'lintel') why.set(w, l.el.role === 'joist' ? 'holds joists' : 'holds a beam'); }
  if (framed || why.size) for (const sh of Object.values(s.shapes || {})) for (const w of sh.slope?.on || []) if (!why.has(w)) why.set(w, 'holds a roof'); const out = [];
  for (const o of [...Object.values(s.doors || {}), ...Object.values(s.wins || {})]) if (o.wall && why.has(o.wall) && !has.has(o.id) && o.fill !== 'solid' && s.walls[o.wall]?.bears !== false) { const w = s.walls[o.wall]; if (!w) continue; const F = frame(w), p = F.at(o.s + o.width / 2).p; out.push({ o: o.id, wall: o.wall, door: !!s.doors?.[o.id], why: why.get(o.wall), at: { x: p[0], y: p[1] } }); }
  return out;
}

// ---------- loads and checks ----------
const USES = { floor: 'loadFloor', sleep: 'loadSleep', deck: 'loadDeck', roof: 'loadRoof' }, FT2 = 144; export const USE = { floor: 'Floor', sleep: 'Bedroom', deck: 'Balcony', roof: 'Roof', none: 'Nothing' };
const psf = (el) => (el.use === 'none' ? [0, 0] : [RULES.loadDead.value, RULES[USES[el.use] || 'loadFloor'].value]);
// how much floor beside a beam is its to carry, at x along it: half way to the next beam or wall that holds, each side. [left, right] inches; null: nothing found there
function beside(f, l, x) {
  const p = along(l.A, l.t, x / CELL_IN), hit = (sg) => { let best = Infinity; const see = (a, b, half) => { const e = sub(b, a), D = cross(l.n, e); if (Math.abs(D) < 0.7 * len(e)) return; const k = (cross(sub(a, p), e) / D) * sg * CELL_IN, u = cross(sub(a, p), l.n) / D; if (k > 1 && u >= -0.02 && u <= 1.02) best = Math.min(best, k); }; for (const q of f.lines) if (q.id !== l.id && holds(q.el) && q.el.role === 'beam' && Math.abs(q.top - l.top) < 24) see(along(q.A, q.t, q.x0 / CELL_IN), along(q.A, q.t, q.x1 / CELL_IN)); for (const W of f.walls) if (!isCurved(W.w) && W.w.bears !== false && W.top >= l.bot - 1 && W !== l.host) see([W.w.x1, W.w.y1], [W.w.x2, W.w.y2]); return best < 720 ? best / 2 : null; }; return [hit(1), hit(-1)];
}
// Work out a level. above: the same for the level above it, whose columns stand on this one. times: how many times the live load (Play)
// { of(id): the result of an element, all: [...], feet: [what each column puts on the level below], first(): what reaches its limit first }
const solved = new Map();
export function workOut(s, { above = null, times = 1 } = {}) {
  const key = `${keyOf(s)}|${times}|${JSON.stringify(above?.feet || [])}`; let r = solved.get(key); if (!r) { r = work(s, above, times); if (solved.size > 60) solved.delete(solved.keys().next().value); solved.set(key, r); } return r;
}
function work(s, above, times) {
  const f = frameOf(s), done = new Map(), going = new Set(), key = (l) => `${l.id}#${l.i}`, rests = new Map(); for (const l of f.lines) if (holds(l.el)) for (const p of l.props) if (p.k === 'beam' || p.k === 'lintel') { const k = `${p.id}#${p.line || 0}`; rests.set(k, [...(rests.get(k) || []), { l, p }]); }
  const feet = above?.feet || [], onBeam = (l) => feet.filter((q) => l.el.role !== 'lintel' && l.el.role !== 'joist' && offLine(l, q.at, l.w / 2) && !f.cols.some((c) => len(sub(c.at, q.at)) * CELL_IN <= c.half + 1));
  const one = (l) => { const k = key(l); if (done.has(k)) return done.get(k); if (going.has(k)) return { say: 'they hold each other up in a ring' }; going.add(k); const r = beam(l); going.delete(k); done.set(k, r); return r; };
  function beam(l) {
    const el = l.el, sec = propsOf(el.sec); if (sec.say) return { say: sec.say }; const P = l.props.filter((p) => !p.bare), v = el.over || [0, 0], first = P[0], end = P.at(-1), c = (p) => p.c ?? p.x,
      // worked from the middle of one seat to the middle of the last: the inch or two beyond is not a cantilever
      s0 = first && !v[0] && c(first) - l.x0 <= first.half + 0.6 ? c(first) : l.x0, s1 = end && !v[1] && l.x1 - c(end) <= end.half + 0.6 ? c(end) : l.x1, Lx = Math.max(1, s1 - s0), dead = [{ w: sec.w, a: 0, b: Lx }], live = [], tells = [], [qd, ql] = psf(el), X = (x) => Math.max(0, Math.min(Lx, x - s0)), cut = [...new Set([0, ...P.map((p) => X(p.c ?? p.x)), Lx])].sort((a, b) => a - b), on = rests.get(key(l)) || []; let strip = null, joists = 0;
    const area = (a, b, inch) => { if (inch > 0) { dead.push({ w: (qd * inch) / FT2, a, b }); live.push({ w: (ql * inch) / FT2, a, b }); } };
    if (el.role === 'joist') { area(0, Lx, el.row?.s || 0); strip = [el.row?.s || 0, 0]; }
    for (const { l: g, p } of on) { const r = one(g); if (r.say) { tells.push(`${nameOf(s, g.id)} rests on it, but cannot be worked out: ${r.say}`); continue; } const R = r.R[g.props.filter((q) => !q.bare).indexOf(p)], at = X(p.k === 'lintel' ? xOn(l, along(g.A, g.t, p.x / CELL_IN)) : p.at); if (R) { dead.push({ P: R.dead, at }); live.push({ P: R.live, at }); } if (g.el.role === 'joist') joists++; }
    const wallBears = el.role === 'lintel' && (s.walls[l.host.w.id]?.bears || !on.length);
    if (el.role !== 'joist' && !joists && (el.role !== 'lintel' || wallBears) && el.use !== 'none') {
      if (el.wide != null) { area(0, Lx, el.wide * 12); strip = [el.wide * 12, 0]; } else { let none = 0; for (let i = 1; i < cut.length; i++) { const w = beside(f, l, s0 + (cut[i] + cut[i - 1]) / 2); if (!strip || w[0] + w[1] > strip[0] + strip[1]) strip = w; if (w[0] == null || w[1] == null) none++; area(cut[i - 1], cut[i], (w[0] || 0) + (w[1] || 0)); } if (none) tells.push(strip[0] == null && strip[1] == null ? 'No beam or wall was found beside it, so no floor is counted. Type how wide a strip of floor it carries' : 'Nothing was found beside it on one side, so no floor is counted there. Type how wide a strip it carries if there is'); }
    }
    for (const q of onBeam(l)) { const at = X(xOn(l, q.at)); dead.push({ P: q.dead, at }); live.push({ P: q.live, at }); tells.push(`${q.name} of the level above stands on it`); }
    if (el.more?.dead) dead.push({ w: el.more.dead / 12, a: 0, b: Lx }); if (el.more?.live) live.push({ w: el.more.live / 12, a: 0, b: Lx }); const X_ = P.map((p) => X(p.c ?? p.x)); if (l.bent) return { say: 'a lintel over an opening in a curved wall cannot be worked out yet' };
    const E = sec.kind === 'concrete' ? M.concreteE(sec.fc) : sec.E, opts = { L: Lx, props: X_, dead, live, faces: P.map((p) => (p.how === 'hung' ? 0 : p.lb / 2)) }; let EI = E * sec.I, W = M.worst({ ...opts, EI, k: [1, times] }); if (W.say) return { say: W.say }; const near = live.some((q) => q.P != null) || dead.some((q) => q.P != null && q.P);
    if (sec.kind === 'concrete') { const m = Math.max(W.Mmax, -W.Mmin), side = W.Mmax >= -W.Mmin ? sec.bot : sec.top; if (side) { EI = E * M.concreteI({ b: sec.b, h: sec.d, d: side.d, As: side.As, fc: sec.fc, Ma: m }).Ie; W = M.worst({ ...opts, EI, k: [1, times] }); } }
    const R = W.R.map((r) => ({ dead: r.dead, live: times > 0 ? Math.max(0, r.max - r.dead) / times : 0, max: r.max, min: r.min })), braced = el.brace ? el.brace !== 'ends' : joists > 1 || (strip && strip.some((x) => x > 0) && el.role !== 'joist') || el.role === 'joist' || el.role === 'lintel', gapJ = joists > 1 ? Math.max(...on.map((q) => X(q.p.at)).sort((a, b) => a - b).map((x, i, A) => (i ? x - A[i - 1] : 0))) : 0;
    const C = checks({ sec, W, P, l, s0, el, X_, braced, gapJ, near, opts, times, dead: live.every((q) => !(q.P || q.w)) }); if (l.ends?.some((q) => q.p?.bare) || l.props.some((p) => p.bare)) tells.push('One place it rests is over an opening with no lintel, and is not counted as holding it');
    if (P.some((p) => p.how === 'hung')) tells.push('Where it hangs on the side of a beam, the hanger is not checked'); return { R, W, EI, s0, checks: C, strip, joists, braced, tells, len: Lx, props: P, total: W.R.reduce((q, r) => q + r.max, 0) };
  }
  const all = []; for (const id of Object.keys(s.beams || {})) { if (!holds(s.beams[id])) { all.push({ id, idle: true, checks: [], tells: ['It holds nothing: it is there to be seen'] }); continue; } const L = f.of(id).map((l) => ({ l, r: one(l) })), bad = L.find((q) => q.r.say), good = L.filter((q) => !q.r.say); if (!good.length || (bad && L.length === 1)) { all.push({ id, say: bad?.r.say || 'its opening is gone', checks: [], tells: [] }); continue; } const top = good.map((q) => ({ ...q, use: worstOf(q.r.checks)?.use ?? 0 })).sort((a, b) => b.use - a.use)[0]; all.push({ id, line: top.l, ...top.r, ...(bad ? { some: bad.r.say } : {}), worst: worstOf(top.r.checks) }); }
  const posts = f.cols.map((c) => {
    const el = c.el, sec = propsOf(el.sec, true); if (!holds(el)) return { id: c.id, idle: true, checks: [], tells: ['It holds nothing: it is there to be seen'] }; if (sec.say) return { id: c.id, say: sec.say, checks: [], tells: [] }; const h = c.top - c.foot; let dead = (sec.w * h), live = 0, n = 0; const tells = [], self = dead;
    for (const l of f.lines) if (holds(l.el)) { const P = l.props.filter((p) => !p.bare), i = P.findIndex((p) => p.id === c.id); if (i < 0) continue; const r = one(l); if (r.say) { tells.push(`${nameOf(s, l.id)} rests on it, but cannot be worked out: ${r.say}`); continue; } dead += r.R[i].dead; live += r.R[i].live; n++; }
    for (const q of feet) if (len(sub(q.at, c.at)) * CELL_IN <= c.half + 1) { dead += q.dead; live += q.live; n++; tells.push(`${q.name} of the level above stands on it`); }
    const P = dead + live * times, checks = []; let slender = 0; if (sec.kind === 'wood') { const q = M.woodPost({ b: sec.b, d: sec.d, leB: h, leD: h, v: sec.v, f: { ...sec.f, CD: live ? 1 : 0.9 }, c: el.sec.round ? 0.85 : sec.sawn ? 0.8 : 0.9, A: sec.A }); slender = q.slender; checks.push(check('press', P, q.P, 'lb')); if (q.slender > 50) checks.push({ k: 'thin', use: q.slender / 50, got: q.slender, lim: 50, unit: '' }); }
    else if (sec.kind === 'steel') { const q = M.steelPost(sec.s.k === 'L' ? { ...sec.s, ry: sec.s.rz } : sec.s, { Fy: sec.Fy, KL: h }); slender = q.slender; checks.push(check('press', P, q.P, 'lb')); if (q.slender > 200) checks.push({ k: 'thin', use: q.slender / 200, got: q.slender, lim: 200, unit: '' }); }
    else { slender = h / (0.3 * Math.min(sec.b, sec.d)); const As = (sec.bot?.As || 0) + (el.sec.round ? 0 : sec.top?.As || 0); if (slender > 22) tells.push(`It is too slender for the check Stroom has for concrete columns (${Math.round(slender)}, at most 22)`); else if (As < 0.01 * sec.A) tells.push('It has fewer bars than 1 in 100 of its size, the least a concrete column may have'); else checks.push(check('press', 1.2 * dead + 1.6 * live * times, M.concretePost({ Ag: sec.A, As, fc: sec.fc, fy: sec.fy }).P, 'lb')); }
    if (n) tells.push('Counted as pressed straight down its middle, free to turn at both ends'); else tells.push('Nothing Stroom can count rests on it'); return { id: c.id, post: true, h, slender, dead, live, P, self, checks, tells, worst: worstOf(checks), at: c.at };
  });
  all.push(...posts); const byId = new Map(all.map((r) => [r.id, r])); return { of: (id) => byId.get(id) || null, at: (l) => done.get(key(l)) || null, all, frame: f, feet: posts.filter((p) => !p.idle && !p.say).map((p) => ({ at: p.at, dead: p.dead, live: p.live, name: nameOf(s, p.id) })) };
}
const check = (k, got, lim, unit, more = {}) => ({ k, use: lim > 0 ? got / lim : got > 1e-6 ? Infinity : 0, got, lim, unit, ...more }), worstOf = (C) => C.reduce((m, c) => (!m || c.use > m.use ? c : m), null);
function checks({ sec, W, P, l, s0, el, X_, braced, gapJ, near, opts, times, dead }) {
  const out = [], M_ = (x) => { const r = W.rows; let i = r.findIndex((q) => q.x >= x); if (i <= 0) return r[Math.max(0, i)].M; const a = r[i - 1], b = r[i]; return a.M + ((b.M - a.M) * (x - a.x)) / (b.x - a.x || 1); }, neg = -W.Mmin, pos = W.Mmax, at = (x) => s0 + x, mid = W.spans.find((s) => W.xMax >= s.a - 1e-6 && W.xMax <= s.b + 1e-6) || W.spans[0], arm = Math.max(...W.spans.filter((s) => Math.abs(s.a - W.xMin) < 1e-3 || Math.abs(s.b - W.xMin) < 1e-3 || (W.xMin >= s.a && W.xMin <= s.b)).map((s) => s.l), 0), Lp = braced ? gapJ : mid.l, hung = P.some((p) => p.how === 'hung');
  const big = (a, b) => (b && (!a || b.use > a.use) ? b : a); let bend = null, tip = null;
  if (sec.kind === 'wood') {
    const f = { ...sec.f, ...(el.role === 'joist' && (el.row?.s ?? 99) <= 24 && Math.abs(el.row?.w || 0) * CELL_IN / el.row.s >= 2 && sec.sawn ? { Cr: 1.15 } : {}), CD: dead ? 0.9 : 1 }, S = sec.S, CV = !sec.sawn && el.sec.mat === 'glulam' ? M.glulamCV({ b: sec.b, d: sec.d, L: zeros(W, mid) }) : null;
    for (const [m, x, lu, n] of [[pos, W.xMax, Lp, false], [neg, W.xMin, arm, true]]) if (m > 1) { const q = M.woodBending({ b: sec.b, d: sec.d, v: sec.v, f, CV, neg: n }), t = M.woodBending({ b: sec.b, d: sec.d, v: sec.v, f, CV: null, neg: n, le: lu && !(sec.sawn && sec.d <= 2 * sec.b) ? M.lengthE(lu, sec.d) : 0 });      // NDS 4.4.1, recalled, to verify: sawn wood no deeper than twice its width needs nothing to keep it from tipping
      bend = big(bend, check('bend', m, q.Fb * S, 'lb-in', { x: at(x), top: n })); if (lu && t.CL < 0.9999) tip = big(tip, check('tip', m, t.Fb * S, 'lb-in', { x: at(x), lu, top: n })); if (t.RB > 50) tip = big(tip, { k: 'tip', use: t.RB / 50, got: t.RB, lim: 50, unit: '', x: at(x), lu, top: n }); }
    const V = W.V(near || hung ? 0 : sec.d); out.push(check('shear', V, (M.woodShear(sec.v, f) * sec.A * 2) / 3 * (el.sec.round ? 9 / 8 : 1), 'lb'));
    P.forEach((p, i) => { if (p.how === 'hung') return; const w = Math.min(sec.b, p.b ?? Infinity), edge = Math.min(X_[i] - p.lb / 2, W.spans.at(-1).b - X_[i] - p.lb / 2); out.push(check('crush', W.R[i].max, sec.v.Fcp * M.seatCb(p.lb || 0.01, edge) * w * p.lb, 'lb', { x: p.x, on: p.id, lb: p.lb })); });
  } else if (sec.kind === 'steel') {
    const s = sec.s, F = (Lb, Cb, toe) => (s.k === 'HSS' ? M.tubeBending(s, { Fy: sec.Fy, Lb, Cb }) : s.k === 'L' ? M.angleBending(s, { Fy: sec.Fy, Lb, Cb, toe }) : M.steelBending(s, { Fy: sec.Fy, Lb, Cb }));
    for (const [m, x, lu, n] of [[pos, W.xMax, Lp, false], [neg, W.xMin, arm, true]]) if (m > 1) { const q = F(0, 1, n ? 'pulled' : 'pressed'), Cb = n || lu !== mid.l ? 1 : M.evenness(M_, mid.a, mid.b), t = F(lu, Cb, n ? 'pulled' : 'pressed'); bend = big(bend, check('bend', m, q.Ma, 'lb-in', { x: at(x), top: n })); if (lu && t.Ma < q.Ma - 1) tip = big(tip, check('tip', m, t.Ma, 'lb-in', { x: at(x), lu, top: n })); }
    out.push(check('shear', W.V(0), M.steelShear(s, sec.Fy).Va, 'lb')); if (s.k !== 'L') P.forEach((p, i) => { if (p.how === 'hung') return; const end = Math.min(X_[i], W.spans.at(-1).b - X_[i]) < s.d / 2, q = M.steelSeat(s, { Fy: sec.Fy, lb: Math.max(p.lb, 0.01), end }); out.push(check('crush', W.R[i].max, q.Ra, 'lb', { x: p.x, on: p.id, lb: p.lb })); });
  } else {
    const U = [[1.2, 1.6 * times], [1.4, 0]].map((k) => M.worst({ ...opts, EI: 1e9, k })), none = (m) => check('bend', m, 0, 'lb-in');
    for (const u of U) { for (const [m, side, n, x] of [[u.Mmax, sec.bot, false, u.xMax], [-u.Mmin, sec.top, true, u.xMin]]) if (m > 1) { if (!side) { bend = big(bend, { ...none(m), x: at(x), top: n, bars: n ? 'top' : 'bottom' }); continue; } const q = M.concreteBending({ b: sec.b, d: side.d, As: side.As, fc: sec.fc, fy: sec.fy }); bend = big(bend, check('bend', m, q.Ma, 'lb-in', { x: at(x), top: n, ...(q.brittle ? { brittle: true } : {}), ...(side.As < q.least ? { few: q.least } : {}) })); }
      const side = sec.bot || sec.top; if (side) { const q = M.concreteShear({ b: sec.b, d: side.d, As: side.As, fc: sec.fc, Av: sec.Av, s: sec.s }); out.push(check('shear', u.V(near || hung ? 0 : side.d), q.Va, 'lb')); }
      P.forEach((p, i) => { if (p.how !== 'hung') out.push(check('crush', u.R[i].max, 0.65 * 0.85 * sec.fc * Math.min(sec.b, p.b ?? Infinity) * p.lb, 'lb', { x: p.x, on: p.id, lb: p.lb })); }); }
  }
  if (bend) out.unshift(bend); if (tip) out.push(tip); let sag = null; for (const s of W.sag) { const L = s.end ? 2 * s.l : s.l; sag = big(sag, check('sag', Math.abs(s.live.y), L / RULES.sagLive.value, 'in', { x: at(s.live.x), over: L / Math.max(1e-9, Math.abs(s.live.y)), what: 'live' })); sag = big(sag, check('sag', Math.abs(s.all.y) , L / RULES.sagAll.value, 'in', { x: at(s.all.x), over: L / Math.max(1e-9, Math.abs(s.all.y)), what: 'all' })); } if (sag) out.push(sag);
  P.forEach((p, i) => { if (W.R[i].min < -1) out.push({ k: 'lift', use: 1.001, got: -W.R[i].min, lim: 0, unit: 'lb', x: p.x, on: p.id }); }); const best = new Map(); for (const c of out) best.set(c.k, big(best.get(c.k), c)); return ['bend', 'shear', 'sag', 'tip', 'crush', 'lift'].filter((k) => best.has(k)).map((k) => best.get(k));
}
// the longest piece of a stretch where it is bent one way only: between the places the moment is nought
const zeros = (W, s) => { const r = W.rows.filter((q) => q.x >= s.a - 1e-6 && q.x <= s.b + 1e-6 && q.Mp > 1); return r.length > 1 ? Math.max(12, r.at(-1).x - r[0].x) : s.l; };

// ---------- words ----------
const lbs = (x) => (Math.abs(x) >= 1e6 ? `${(x / 1e6).toFixed(1)} million` : Math.round(Math.abs(x) >= 1000 ? Math.round(x / 10) * 10 : x).toLocaleString('en-US')), ftlb = (x) => `${lbs(x / 12)} lb-ft`; export const pct = (u) => (u === Infinity ? 'no limit to compare' : `${u >= 9.995 ? 'over 999' : u > 1 ? Math.max(101, Math.round(u * 100)) : Math.max(u > 0 ? 1 : 0, Math.min(100, Math.round(u * 100)))}%`);
export const CHECK = { bend: 'Bending', shear: 'Shear', sag: 'Sag', tip: 'Tipping sideways', crush: 'Crushing where it rests', lift: 'Lifting off', press: 'Pressed along its length', thin: 'Slenderness' };
export function checkSay(s, c) {
  const of = (g, l) => `${g} of ${l}`; if (c.k === 'bend') return c.lim ? `${of(ftlb(c.got).replace(' lb-ft', ''), ftlb(c.lim))}${c.top ? ', pulled at its top over a support' : ''}${c.brittle ? '. It has so many bars that it would break without warning' : ''}${c.few ? `. It has fewer bars than the least a beam may have (${c.few.toFixed(2)} sq in)` : ''}` : `it has no bars at its ${c.bars}, where it is pulled`;
  if (c.k === 'tip') return c.unit ? `${of(ftlb(c.got).replace(' lb-ft', ''), ftlb(c.lim))}, with ${num(Math.round(c.lu))} in free between what holds it upright` : `too thin for its depth and length (${c.got.toFixed(0)}, at most ${c.lim})`; if (c.k === 'sag') return `${c.got.toFixed(2)} in, 1/${Math.round(c.over).toLocaleString('en-US')} of its length; at most ${c.lim.toFixed(2)} in ${c.what === 'live' ? 'under people and furniture' : 'under everything'}`;
  if (c.k === 'crush') return `${of(lbs(c.got), lbs(c.lim) + ' lb')} on ${s && c.on ? nameOf(s, c.on) : 'its support'}, over ${num(c.lb)} in`; if (c.k === 'lift') return `it pulls up ${lbs(c.got)} lb on ${s && c.on ? nameOf(s, c.on) : 'a support'}, and has to be tied down there`; if (c.k === 'thin') return `${c.got.toFixed(0)}, at most ${c.lim}`; return `${of(lbs(c.got), lbs(c.lim) + ' lb')}`;
}
export const feetIn = (x) => { const a = Math.round(x * 4) / 4, f = Math.floor(a / 12 + 1e-9), i = a - f * 12; return f && i ? `${f} ft ${num(i)} in` : f ? `${f} ft` : `${num(i)} in`; };
// what carries it, and what it carries, in a sentence each
export function tellOf(s, id) {
  const f = frameOf(s), out = []; if (s.columns?.[id]) { const L = [...new Set(f.lines.filter((l) => holds(l.el) && l.props.some((p) => p.id === id)).map((l) => nameOf(s, l.id)))]; return [L.length ? `Holds ${list(L)}` : 'Holds nothing yet']; }
  const L = f.of(id); if (!L.length) return []; const l = L[0], el = l.el; if (el.role === 'lintel') { out.push(`Over ${s.doors?.[el.of] ? 'a door' : 'a window'}, resting ${num(l.seat[0])} in on the wall at each side`); } else out.push(l.ends.map((q, e) => { const w = endWord(l, e); return q.over ? `${w} end runs ${feetIn(q.over)} past its support` : q.p ? `${w} end ${q.p.how === 'hung' ? 'hangs on' : 'rests on'} ${q.p.k === 'wall' || q.p.k === 'lintel' ? (q.p.k === 'lintel' ? nameOf(s, q.p.id) : 'a wall') : nameOf(s, q.p.id)}` : `nothing under the ${w} end`; }).join(', ').replace(/^./, (c) => c.toUpperCase()));
  const R = [...new Set(f.lines.filter((g) => holds(g.el) && g.id !== id && g.props.some((p) => p.id === id)).map((g) => nameOf(s, g.id)))]; if (R.length) out.push(`Carries ${list(R)}`); if (el.role !== 'lintel') out.push(`${feetIn(Math.min(...L.map((q) => q.bot)))} clear under it`); return out;
}
const list = (L) => (L.length < 2 ? L[0] || '' : `${L.slice(0, -1).join(', ')} and ${L.at(-1)}`);
// The hardest worked of the ways it could give way. Sag is left out: a beam that sags too much still stands
const STRONG = ['bend', 'shear', 'tip', 'crush', 'press'];
export const strongest = (r) => r.checks.filter((c) => STRONG.includes(c.k)).reduce((m, c) => (!m || c.use > m.use ? c : m), null);
// the least deep one of the same kind that would carry it: a section, or null. Offered, never put in by itself
export function enough(s, id, o = {}) {
  const el = memberOf(s, id); if (!el || !holds(el)) return null; const sec = el.sec, col = !!s.columns?.[id], fits = (q) => { const t = { ...s, [col ? 'columns' : 'beams']: { ...(col ? s.columns : s.beams), [id]: { ...el, sec: q } } }, r = workOut(t, o).of(id); return r && !r.say && r.checks.length && r.worst.use <= 1; };
  const opts = sec.mat === 'steel' ? steelSteps(sec.name).map((q) => ({ ...sec, name: q.name })) : (SIZES[sec.mat]?.d || []).map((d) => ({ ...sec, d })); for (const q of opts) if (depthOf(q) > depthOf(sec) - 1e-6 && !secSay(q) && fits(q)) return q; if (sec.mat === 'built' || sec.mat === 'lvl') for (let n = (sec.n || 1) + 1; n <= 4; n++) for (const d of SIZES[sec.mat].d) if (fits({ ...sec, n, d })) return { ...sec, n, d }; return null;
}
// ---------- the whole building ----------
// levels: their states from the ground up. What stands on a level comes down on the one below: [the result of each level]
export function workAll(levels, times = 1) { const out = Array(levels.length); let above = null; for (let i = levels.length - 1; i >= 0; i--) out[i] = above = workOut(levels[i], { above, times }); return out; }
// what reaches its limit first in all of it: { level, id, times, k } or null
export function firstOf(levels, most = 40) {
  const at = (t) => { let b = null; workAll(levels, t).forEach((w, level) => { for (const r of w.all) { const c = r.checks?.length && strongest(r); if (c && (!b || c.use > b.use)) b = { level, id: r.id, use: c.use, k: c.k }; } }); return b; }, z = at(0); if (z?.use >= 1) return { ...z, times: 0 }; if (!(at(most)?.use >= 1)) return null; let lo = 0, hi = most; for (let i = 0; i < 14; i++) { const m = (lo + hi) / 2; if (at(m).use >= 1) hi = m; else lo = m; } return { ...at(hi), times: hi };
}
export { secName, gradeOf, isWood, STEEL, propsOf };
