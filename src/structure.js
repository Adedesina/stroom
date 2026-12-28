// structure.js: the columns, beams, joists and lintels of a level (docs/geometry/STRUCTURE.md): what they are, how they follow what holds them, what holds each end, what rests on them,
// and how hard each one works. Pure: no page, no drawing (framing.js makes their solids). Plan in cells of 6 in, heights and sizes in inches.
//
// state.columns[id]: { id, at: [x, y], turn, sec, h?, foot?, bears?: false, out? }            h: a typed height, or nothing: up to what it carries. foot: how far above the floor it starts
// state.beams[id]:   { id, role: 'beam' | 'joist' | 'lintel', a: { at, on? }, b: { at, on? }, over: [a, b], sec, top?, drop?, row?: { w, s }, of?, seat?, use?, wide?, more?, brace?, bears?: false, out? }
//   look: { color }: its paint, or nothing: the colour of what it is made of
//   thru: it runs on past so many floors, to the ceiling over the last (state.ups, app.js)
//   on: the column, wall or beam that end follows. over: inches it runs on past that. top: a typed height of its top, drop: inches under the ceiling. row: w cells to its left, a joist every s inches
//   of: the opening a lintel stands over. use: what the floor on it is for. wide: feet of floor it carries, typed. more: { dead, live } lb a foot besides. brace: 'ends' where nothing holds its top still
//   hang: what holds an end that hangs on the side of a beam: { k: 'rated', lb } (the load its maker gives) or { k: 'bolts', n, d } (n bolts d across through it, a ¼ in steel plate at each side). tie: lb its ends are tied down with
//   bow: how far the middle of a curved beam stands to its left, in cells: an arc in the plan. It is one span, held at its ends, and twists as well as it bends
// An element is never changed in place: every change makes a new object, so copies of a state share them.
import { gridName, arcOf, arcAt, beamPath } from './colgrid.js';
import { RULES } from './rules.js';
import { frame } from './openings.js';
import { closest } from './walls.js';
import { shellWalls, wallT, CELL_IN, DEF_H_IN, centerline, boxOf } from './walls.js';
import { isCurved } from './curve.js';
import { DOOR_H } from './prisms.js';
import { propsOf, bentProps, bends, secSay, widthOf, depthOf, secName, gradeOf, isWood, steelSteps, SIZES, STEEL, DENSITY, num } from './sections.js';
import * as M from './beammath.js';
import { land, roofDown, roofOver, wallLb, highOf, lowWall, chords, placeOf, airOf, driftsOf, zoneOf } from './loads.js';
import { wallsUnder } from './underbeam.js';
import { isHue } from './materials.js';

const sub = (a, b) => [a[0] - b[0], a[1] - b[1]], dot = (a, b) => a[0] * b[0] + a[1] * b[1], cross = (a, b) => a[0] * b[1] - a[1] * b[0], len = (a) => Math.hypot(a[0], a[1]), along = (p, t, k) => [p[0] + t[0] * k, p[1] + t[1] * k];
const tidy = (v) => (Math.abs(v - Math.round(v)) < 1e-6 ? Math.round(v) : Math.round(v * 1e6) / 1e6), pt = (p) => [tidy(p[0]), tidy(p[1])];
export const memberOf = (s, id) => s?.columns?.[id] || s?.beams?.[id] || null, isColumn = (s, id) => !!s?.columns?.[id], hasFrame = (s) => !!(s && (Object.keys(s.columns || {}).length || Object.keys(s.beams || {}).length));
export const clearOf = (s) => s.clearH ?? DEF_H_IN, holds = (el) => el.bears !== false;
const WORD = { beam: 'Beam', joist: 'Joists', lintel: 'Lintel' };
export const wordFor = (s, id) => (s.columns?.[id] ? 'column' : s.beams?.[id]?.role === 'joist' ? 'row of joists' : s.beams?.[id]?.role || 'beam');
// Column 2, Beam 1, Joists 1: by the order they were drawn
export function nameOf(s, id) { const on = gridName(s, s.columns?.[id] || s.beams?.[id]); if (on) return on; const c = s.columns?.[id]; if (c) return `Column ${Object.values(s.columns).filter((x) => !x.grid || !s.grids?.[x.grid]).findIndex((x) => x.id === id) + 1}`; const b = s.beams?.[id]; if (!b) return s.walls?.[id] || String(id).startsWith('shell:') ? 'the wall' : 'what held it'; return `${WORD[b.role] || 'Beam'} ${Object.values(s.beams).filter((x) => x.role === b.role && !(x.grid && s.grids?.[x.grid])).findIndex((x) => x.id === id) + 1}`; }

// ---------- making and changing ----------
export function memberSay(kind, el) {
  const sec = secSay(el.sec); if (sec) return sec; const num_ = (v, lo, hi) => v == null || (Number.isFinite(v) && v >= lo && v <= hi), P = (p) => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite);
  if (el.out && !(el.out.k === 'wrap' ? el.out.t >= 0.25 && el.out.t <= 24 : el.out.k === 'drawn' && el.out.pts?.length > 2)) return 'its outside is not known'; if (el.out?.k === 'drawn' && !coreIn(el)) return 'the part that carries does not fit inside the drawn outline';
  if (el.look != null && !isHue(el.look.color)) return 'its paint is not a colour'; if (kind === 'column') return !P(el.at) ? 'it has no place' : !num_(el.h, 6, 2400) ? 'a column has to be 6 in to 200 ft high' : !num_(el.thru, 1, 200) || (el.thru && el.thru !== Math.round(el.thru)) ? 'it can run past whole floors only' : !num_(el.foot, -240, 600) ? 'its foot is too far from the floor' : null;
  if (el.sec.round) return 'a beam cannot be round here yet'; if (el.role === 'lintel') return el.of ? (num_(el.seat, 0.5, 48) ? null : 'a lintel has to rest half an inch to 4 ft at each side') : 'it has no opening';
  if (!P(el.a?.at) || !P(el.b?.at)) return 'it has no place'; if (len(sub(el.b.at, el.a.at)) * CELL_IN < 6) return 'a beam has to be at least 6 in long'; if (el.bow && !(Number.isFinite(el.bow) && el.role === 'beam' && Math.abs(el.bow) <= 0.451 * len(sub(el.b.at, el.a.at)))) return 'it can curve to a little less than half a circle'; if (el.row && !(el.row.s >= 4 && el.row.s <= 240)) return 'joists have to be 4 in to 20 ft apart'; if (el.row && Math.abs(el.row.w) * CELL_IN / el.row.s > 400) return 'that is more than 400 joists';
  return (el.over || []).every((x) => num_(x, 0, 1200)) && num_(el.top, 0, 2400) && num_(el.drop, -60, 600) && num_(el.wide, 0, 200) && num_(el.tie, 0, 1e6) && Object.values(el.studs || {}).every((n) => Number.isInteger(n) && n >= 1 && n <= 20) && num_(el.more?.dead, 0, 1e5) && num_(el.more?.live, 0, 1e5) && num_(el.floor, 0, 400) && (!el.hang || (el.hang.k === 'rated' ? num_(el.hang.lb, 0, 1e6) : el.hang.k === 'bolts' && num_(el.hang.n, 1, 8) && num_(el.hang.d, 0.5, 1))) ? null : 'a size is out of range';
}
const bare = (o) => { const q = { ...o }; for (const k of Object.keys(q)) if (q[k] == null) delete q[k]; return q; };
export const madeMember = (id, el) => bare({ ...structuredClone(el), id }), changedMember = (el, set) => bare({ ...el, ...structuredClone(set), id: el.id });
// the outline round a core, corners in inches from the middle of its top (a beam) or its middle (a column)
export function coreIn(el) { const w = widthOf(el.sec) / 2, d = depthOf(el.sec), P = el.out.pts, y = el.at ? [-d / 2, d / 2] : [-d, 0]; return [[-w, y[0]], [w, y[0]], [w, y[1]], [-w, y[1]]].every((p) => inside(p, P)) && !P.some((p) => p[0] > -w + 1e-6 && p[0] < w - 1e-6 && p[1] > y[0] + 1e-6 && p[1] < y[1] - 1e-6); }
function inside([x, y], P) { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [a, b] = P[i], [p, q] = P[j], L = Math.hypot(p - a, q - b) || 1; if (Math.abs((p - a) * (y - b) - (q - b) * (x - a)) / L < 1e-6 && (x - a) * (x - p) + (y - b) * (y - q) <= 1e-6) return true; if ((b > y) !== (q > y) && x < ((p - a) * (y - b)) / (q - b) + a) c = !c; } return c; }
export function moveMember(el, m, own = () => true) {      // an affine map (model.js xform). own(id): does what it follows move with it?
  const [a, b, c, d, e, f] = m, T = ([x, y]) => pt([a * x + c * y + e, b * x + d * y + f]), det = a * d - b * c;
  if (el.at) { const g = ((el.turn || 0) * Math.PI) / 180, v = [a * Math.cos(g) + c * Math.sin(g), b * Math.cos(g) + d * Math.sin(g)]; return bare({ ...el, at: T(el.at), turn: tidy((((Math.atan2(v[1], v[0]) * 180) / Math.PI) % 360 + 360) % 360) || null }); }
  if (el.role === 'lintel') return el; const end = (q) => bare({ at: T(q.at), on: q.on && own(q.on) ? q.on : null }), A = end(el.a), B = end(el.b); return { ...el, a: A, b: B, ...(el.bow && det < 0 ? { bow: -el.bow } : {}), ...(el.row ? { row: { ...el.row, w: tidy(det < 0 ? -el.row.w : el.row.w) } } : {}) };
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
function lineOf(s, id) { const w = wallAt(s, id); if (w) return isCurved(w) ? null : [[w.x1, w.y1], [w.x2, w.y2]]; const b = s.beams?.[id]; return b && b.role !== 'lintel' && !b.bow ? [b.a.at, b.b.at] : null; }
// where the line from p to q crosses a line, no further than a little past its ends. null: it does not
function meetLine(p, q, [a, b]) { const d = sub(p, q), e = sub(b, a), D = cross(d, e), L = len(e); if (Math.abs(D) < 1e-9 * len(d) * L || Math.abs(D) < 0.05 * len(d) * L) return null; const k = cross(sub(a, q), e) / D, v = dot(sub(along(q, d, k), a), e) / (L * L); return v > -1 / L && v < 1 + 1 / L ? along(q, d, k) : null; }
// what an end put at p would rest on: { id, at }, or null. reach: cells
export function holderAt(s, p, reach = 1.5, skip = null, from = null) {
  let best = null; const near = (id, at, d, first) => { if (d <= reach && (!best || first < best.first || (first === best.first && d < best.d))) best = { id, at: pt(at), d, first }; };
  for (const c of Object.values(s.columns || {})) if (c.id !== skip && holds(c)) near(c.id, c.at, Math.max(0, len(sub(c.at, p)) - widthOf(c.sec) / 2 / CELL_IN), 0);
  for (const b of Object.values(s.beams || {})) if (b.id !== skip && b.role === 'beam' && holds(b)) { if (b.bow) { const c = closest(beamPath(b, 48), p); near(b.id, c.q, c.d, 1); continue; } const t = sub(b.b.at, b.a.at), L = len(t), k = dot(sub(p, b.a.at), t) / L / L; if (k >= -0.001 && k <= 1.001) { const q = along(b.a.at, t, k); near(b.id, (from && meetLine(p, from, [b.a.at, b.b.at])) || q, len(sub(q, p)), 1); } }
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
const keyOf = (s) => JSON.stringify([s.columns, s.beams, clearOf(s), Object.values(s.columns || {}).some((c) => c.thru) ? s.ups : 0, s.walls, s.doors, s.wins, s.shell && [s.shell.open, s.shell.w, s.shell.h]]);
export function frameOf(s, bare_ = false) { if (!hasFrame(s) && !bare_) return { cols: [], lines: [], walls: [], of: () => [], col: () => undefined, clear: clearOf(s), names: {} }; const k = keyOf(s); let f = memo.get(k); if (!f) { f = read(s); if (memo.size > 40) memo.delete(memo.keys().next().value); memo.set(k, f); } return f; }
export const linesOf = (el) => {      // the middle of each beam of it, in the plan
  const d = sub(el.b.at, el.a.at), L = len(d) || 1, n = [-d[1] / L, d[0] / L], w = el.row ? Math.abs(el.row.w) * CELL_IN : 0, sg = Math.sign(el.row?.w || 1), at = [0]; if (el.row) { for (let x = el.row.s; x < w - 1.5; x += el.row.s) at.push(x); if (w > 1.5) at.push(w); } return at.map((k) => ({ off: k, A: along(el.a.at, n, (sg * k) / CELL_IN), B: along(el.b.at, n, (sg * k) / CELL_IN) }));
};
function read(s) {
  const clear = clearOf(s), walls = wallsOf(s).filter(solidWall).map((w) => ({ w, F: frame(w), t: wallT(w) * CELL_IN, top: Math.min(clear, w.height ?? clear), opens: [...Object.values(s.doors || {}), ...Object.values(s.wins || {})].filter((o) => o.wall === w.id && o.s != null).map((o) => ({ o, ...openSize(s, o) })) })), lines = [], over = Object.fromEntries(Object.values(s.beams || {}).filter((b) => b.role === 'lintel').map((b) => [b.of, b.id]));
  for (const el of Object.values(s.beams || {})) {
    const w = widthOf(el.sec), dep = depthOf(el.sec), top = topOf(s, el), put = (A, B, i, more = {}) => { const d = sub(B, A), l = len(d) || 1, t = [d[0] / l, d[1] / l], arc = el.bow ? arcOf(A, B, el.bow) : null, L = (arc ? arc.L : l) * CELL_IN; lines.push({ el, id: el.id, i, A, B, t, n: [-t[1], t[0]], L, ...(arc ? { arc, k: arc.k / CELL_IN } : {}), x0: 0, x1: L, top, bot: top - dep, w, props: [], gaps: [], clash: [], ...more }); };
    if (el.role === 'lintel') { const o = openingOf(s, el.of), W = o && walls.find((q) => q.w.id === o.wall); if (!W) continue; const z = openSize(s, o), seat = el.seat ?? RULES.lintelSeat.value * 2, a = Math.max(0, z.s - seat / CELL_IN), b = Math.min(W.F.L, z.e + seat / CELL_IN); put(W.F.at(a).p, W.F.at(b).p, 0, { host: W, seat: [(z.s - a) * CELL_IN, (b - z.e) * CELL_IN], bent: isCurved(W.w) }); continue; }
    const ends = [el.a, el.b].map((q) => q.on && !s.columns?.[q.on] && lineOf(s, q.on)); linesOf(el).forEach((q, i) => { const A = (ends[0] && i && meetLine(q.A, q.B, ends[0])) || q.A, B = (ends[1] && i && meetLine(q.B, q.A, ends[1])) || q.B; put(A, B, i, { off: q.off }); });
  }
  // a column goes up to the lowest beam over it, or to the ceiling. A roof cuts it off (framing.js)
  // or on past so many floors, to the ceiling over the last of them
  const up = (c) => (c.thru && s.ups?.length ? s.ups[Math.min(c.thru, s.ups.length) - 1] : null), cols = Object.values(s.columns || {}).map((c) => { const half = Math.min(widthOf(c.sec), depthOf(c.sec)) / 2, on = lines.filter((l) => l.el.role !== 'lintel' && offLine(l, c.at, half)), foot = c.foot || 0, low = Math.min(...on.map((l) => l.bot)); return { el: c, id: c.id, at: c.at, half, foot, top: c.h != null ? foot + c.h : up(c) ?? (on.length ? low : clear), auto: c.h == null && up(c) == null, under: on.length > 0, steps: [] }; });
  for (const l of lines) if (l.el.role === 'lintel') { l.props = [{ x: l.seat[0] / 2, lb: l.seat[0], k: 'wall', id: l.host.w.id, how: 'on', half: l.seat[0] / 2 }, { x: l.L - l.seat[1] / 2, lb: l.seat[1], k: 'wall', id: l.host.w.id, how: 'on', half: l.seat[1] / 2 }].filter((p) => p.lb > 0.4); }
  for (const l of lines) if (l.el.role !== 'lintel') supports(s, l, cols, walls, lines, over);
  for (const c of cols) share(c, lines);
  return { s, cols, lines, walls, clear, of: (id) => lines.filter((l) => l.id === id), col: (id) => cols.find((c) => c.id === id) };
}
// Along a line and beside it, in inches, on a curve too. spot: the place x along it, which way it runs there, and its left
export const spot = (l, x) => (l.arc ? arcAt(l.arc, x / CELL_IN) : { p: along(l.A, l.t, x / CELL_IN), t: l.t, n: l.n });
const onArc = (l, p) => { const q = l.arc, R = 1 / q.k, c = [q.A[0] - Math.sin(q.g) * R, q.A[1] + Math.cos(q.g) * R], d = sub(p, c), r = len(d), s = Math.sign(q.k), m = q.g + (q.k * q.L) / 2, g = Math.atan2(s * d[0], -s * d[1]), w = Math.atan2(Math.sin(g - m), Math.cos(g - m)); return [(w / q.k + q.L / 2) * CELL_IN, (R - s * r) * CELL_IN]; };
export const xOn = (l, p) => (l.arc ? onArc(l, p)[0] : dot(sub(p, l.A), l.t) * CELL_IN), yOn = (l, p) => (l.arc ? onArc(l, p)[1] : dot(sub(p, l.A), l.n) * CELL_IN);
// where two lines meet: [{ x along l, u along h, sin of the way they cross }]. Straight ones as far as they run; a curve a little past its ends
const REACH = 30, pathOf = (l) => (l.path ||= l.arc ? Array.from({ length: 27 }, (_, i) => spot(l, -REACH + ((l.L + 2 * REACH) * i) / 26).p) : [along(l.A, l.t, -1e4), along(l.A, l.t, 1e4)]);
function meets(l, h) {
  if (!l.arc && !h.arc) { const D = cross(l.t, h.t); return Math.abs(D) < 0.17 ? [] : [{ x: (cross(sub(h.A, l.A), h.t) / D) * CELL_IN, sin: Math.abs(D) }].map((q) => ({ ...q, u: xOn(h, along(l.A, l.t, q.x / CELL_IN)) })); }
  const P = pathOf(l), Q = pathOf(h), out = [], B = (R) => (R.box ||= boxOf(R)), a = B(P), b = B(Q); if (a[0] > b[2] || b[0] > a[2] || a[1] > b[3] || b[1] > a[3]) return out;
  for (let i = 1; i < P.length; i++) for (let j = 1; j < Q.length; j++) { const d = sub(P[i], P[i - 1]), e = sub(Q[j], Q[j - 1]), D = cross(d, e); if (Math.abs(D) < 1e-12) continue; const w = sub(Q[j - 1], P[i - 1]), k = cross(w, e) / D, v = cross(w, d) / D; if (k < 0 || k > 1 || v < 0 || v > 1) continue; const p = along(P[i - 1], d, k), x = xOn(l, p), u = xOn(h, p), sin = Math.abs(cross(spot(l, x).t, spot(h, u).t)); if (sin >= 0.17 && !out.some((q) => Math.abs(q.x - x) < 0.5)) out.push({ x, u, sin }); } return out;
}
const offLine = (l, p, half) => { const x = xOn(l, p), o = l.el.over || [0, 0]; return Math.abs(yOn(l, p)) <= half + 0.25 && x >= -(o[0] || 0) - half - 0.25 && x <= l.L + (o[1] || 0) + half + 0.25; };
function supports(s, l, cols, walls, lines, over) {
  const o = l.el.over || [0, 0], lo = -(o[0] || 0), hi = l.L + (o[1] || 0), found = [], gap = (x, k, id, say) => l.gaps.push({ x, k, id, say });
  const short = (x) => (x < lo ? lo - x : x > hi ? x - hi : 0);      // how far past the drawn end
  for (const c of cols) {
    if (!holds(c.el) || Math.abs(yOn(l, c.at)) > c.half + 0.25) continue; const x = xOn(l, c.at), far = short(x); if (far > NEAR + c.half) continue;
    if (far > c.half + 0.25) { if (far - c.half > 0.25) gap(x, 'column', c.id, `stops ${num(far - c.half)} in short of ${nameOf(s, c.id)}`); continue; }
    if (!c.auto && c.top < l.bot - TOUCH) { gap(x, 'column', c.id, `is ${num(l.bot - c.top)} in above the top of ${nameOf(s, c.id)}`); continue; } if (c.foot > l.bot - 1) continue;
    found.push({ x, lb: 2 * c.half, k: 'column', id: c.id, how: 'on', half: c.half, b: widthOf(c.el.sec) });
  }
  for (const W of walls) {
    if (isCurved(W.w)) { const k = W.F.along(along(l.A, l.t, l.L / CELL_IN)), ends = [l.A, l.B].map((p, e) => [p, e]).filter(([p]) => W.F.off(p) * CELL_IN <= W.t / 2 + 0.25 && W.F.along(p) >= 0 && W.F.along(p) <= W.F.L); for (const [p, e] of ends) found.push({ x: e ? l.L : 0, lb: W.t, k: 'wall', id: W.w.id, how: 'on', half: W.t / 2 }); continue; }
    for (const m of meets(l, (W.line ||= { A: [W.w.x1, W.w.y1], t: W.F.at(0).t, n: W.F.at(0).n }))) { const { x, sin } = m, u = m.u / CELL_IN, half = W.t / 2 / sin; if (u * CELL_IN < -W.t / 2 - 3 || (u - W.F.L) * CELL_IN > W.t / 2 + 3) continue; const far = short(x);
    if (far > NEAR + half) continue; const end = Math.abs(x - lo) <= half + 0.25 || Math.abs(x - hi) <= half + 0.25 || Math.abs(x) <= half + 0.25 || Math.abs(x - l.L) <= half + 0.25; if (far > half + 0.25) { if (![...cols].some((c) => found.some((f) => f.k === 'column' && Math.abs(f.x - (x < lo ? 0 : l.L)) < NEAR))) gap(x, 'wall', W.w.id, `stops ${num(far - half)} in short of the wall`); continue; }
    if (W.w.bears === false || (!end && !W.w.bears)) { l.through = [...(l.through || []), W.w.id]; continue; } if (W.top < l.bot - TOUCH) { gap(x, 'wall', W.w.id, `is ${num(l.bot - W.top)} in above the top of the wall`); continue; }
    const op = W.opens.find((q) => u > q.s - 1e-6 && u < q.e + 1e-6); if (op && op.head <= l.bot + 0.01 && over[op.o.id]) { found.push({ x, lb: 2 * half, k: 'lintel', id: over[op.o.id], how: 'on', half, wall: W.w.id, u }); continue; }
    if (op) { if (op.sill >= l.top || op.head <= l.bot + 0.01) { gap(x, 'open', op.o.id, `rests over ${s.doors?.[op.o.id] ? 'a door' : 'a window'} with no lintel`); l.bare = [...(l.bare || []), op.o.id]; } else gap(x, 'open', op.o.id, `runs into ${s.doors?.[op.o.id] ? 'a door' : 'a window'}`); found.push({ x, lb: 2 * half, k: 'wall', id: W.w.id, how: 'on', half, bare: true }); continue; }
    found.push({ x, lb: 2 * half, k: 'wall', id: W.w.id, how: 'on', half, u }); }
  }
  // an end that was put on a wall which runs nearly the same way: it lies on it there
  for (const [q, x] of [[l.el.a, 0], [l.el.b, l.L]]) { const W = q.on && walls.find((w) => w.w.id === q.on); if (!W || W.w.bears === false || W.top < l.bot - TOUCH || found.some((f) => f.id === W.w.id && Math.abs(f.x - x) < 12)) continue; const u = W.F.along(q.at), op = W.opens.some((o) => u > o.s && u < o.e); if (W.F.off(q.at) * CELL_IN <= W.t / 2 + 0.25 && u >= -0.1 && u <= W.F.L + 0.1 && !op) found.push({ x, lb: W.t, k: 'wall', id: W.w.id, how: 'on', half: W.t / 2, u }); }
  for (const h of lines) {
    if (h.id === l.id || h.el.role === 'lintel') continue; for (const { x, u, sin } of meets(l, h)) { const hv = h.el.over || [0, 0], half = h.w / 2 / sin, mine = l.w / 2 / sin, far = short(x); if (u < -(hv[0] || 0) - mine - 0.25 || u > h.L + (hv[1] || 0) + mine + 0.25 || far > NEAR + half) continue;
    const myEnd = Math.abs(x) <= half + 0.3 || Math.abs(x - l.L) <= half + 0.3, itsEnd = Math.abs(u) <= mine + 0.3 || Math.abs(u - h.L) <= mine + 0.3, tells = [l.el.a.on, l.el.b.on].includes(h.id), told = [h.el.a.on, h.el.b.on].includes(l.id), below = h.top <= l.bot + TOUCH;
    if (h.bot >= l.top - TOUCH) continue; if (!holds(h.el)) continue;
    if (far > half + 0.3) { if (tells || h.el.role === 'beam') gap(x, 'beam', h.id, `stops ${num(far - half)} in short of ${nameOf(s, h.id)}`); continue; }
    if (below) { if (h.top < l.bot - TOUCH) { if (tells) gap(x, 'beam', h.id, `is ${num(l.bot - h.top)} in above ${nameOf(s, h.id)}`); continue; } found.push({ x, lb: 2 * half, k: 'beam', id: h.id, line: h.i, at: u, how: 'on', half }); continue; }
    if (told && !tells) continue; if (tells || (myEnd && !itsEnd)) found.push({ x, lb: 0, k: 'beam', id: h.id, line: h.i, at: u, how: 'hung', half }); else if (!itsEnd && !(l.el.role === 'joist' && h.el.role === 'joist')) l.clash.push({ x, k: 'beam', id: h.id }); }
  }
  // a column under a crossing, or beside a wall, holds it; a wall and a column in one place count once
  found.sort((a, b) => ({ column: 0, lintel: 1, wall: 2, beam: 3 }[a.k] - { column: 0, lintel: 1, wall: 2, beam: 3 }[b.k])); const P = []; for (const f of found) if (!P.some((q) => Math.abs(q.x - f.x) < Math.max(1, Math.min(q.half + f.half, 6)) && !(q.k === 'wall' && f.k === 'wall' && q.id === f.id))) P.push(f); P.sort((a, b) => a.x - b.x); if (l.arc) { const all_ = P.splice(0), end = [0, l.L].map((x) => all_.find((p) => Math.abs(p.x - x) <= p.half + 0.3)).filter(Boolean); P.push(...new Set(end)); l.passes = all_.length - P.length; }      // a curved beam is held at its two ends
  l.gaps = l.gaps.filter((q) => !P.some((p) => !p.bare && Math.abs(p.x - Math.max(lo, Math.min(hi, q.x))) < p.half + 1)); l.props = P;
  // where the solid ends: on a support it runs to its far side (an inch less in a wall, or it would show outside), and it stops at the side of what it hangs on
  const at = (x) => P.find((p) => Math.abs(p.x - x) <= p.half + 0.3), reach = (p) => (!p ? 0 : p.how === 'hung' ? -p.half : p.k === 'wall' || p.k === 'lintel' ? Math.max(0, p.half - 1) : p.half), a = !o[0] && at(0), b = !o[1] && at(l.L); l.x0 = a ? a.x - reach(a) : lo; l.x1 = b ? b.x + reach(b) : hi; if (l.x1 - l.x0 < 3) { l.x0 = lo; l.x1 = hi; }
  P.forEach((p) => seated(l, p));
  l.ends = [0, 1].map((e) => { const x = e ? l.L : 0; return { p: at(x), over: o[e] || 0, gap: l.gaps.filter((q) => (e ? q.x > l.L / 2 : q.x <= l.L / 2))[0] }; });
}
// how much of what is under it a beam covers, and the middle of that
function seated(l, p) { if (p.how === 'on') { const from = Math.max(l.x0, p.x - p.half), to = Math.min(l.x1, p.x + p.half); p.lb = Math.max(0, to - from); p.c = (from + to) / 2; } else p.c = Math.max(l.x0, Math.min(l.x1, p.x)); }
// Beams that meet on a column share its top. Two that end there from opposite ways stop at its middle. One that comes from the side stops at the one that runs over it (else the deeper one), and hangs
// on that where less than 1½ in of the column is left for it. A column that goes up to its beams goes to the lowest, and carries on up to a higher one with the part of it that one lies on: c.steps
const SEAT = 1.5;
function share(c, lines) {
  const on = lines.filter((l) => l.el.role !== 'lintel' && holds(l.el)).map((l) => ({ l, p: l.props.find((p) => p.k === 'column' && p.id === c.id) })).filter((q) => q.p).map((q) => { const o = q.l.el.over || [0, 0], e = !o[0] && Math.abs(q.p.x) <= c.half + 0.3 ? 0 : !o[1] && Math.abs(q.p.x - q.l.L) <= c.half + 0.3 ? 1 : null; return { ...q, e, t: spot(q.l, q.p.x).t, out: e == null ? null : e ? spot(q.l, q.p.x).t : spot(q.l, q.p.x).t.map((v) => -v) }; }); if (!on.length) return;
  on.sort((a, b) => (a.e == null ? 0 : 1) - (b.e == null ? 0 : 1) || (b.l.top - b.l.bot) - (a.l.top - a.l.bot)); const cut = (q, x) => { if (q.e) q.l.x1 = Math.min(q.l.x1, x); else q.l.x0 = Math.max(q.l.x0, x); };
  on.forEach((q, i) => { if (q.e == null) return; for (const g of on.slice(0, i)) { if (g.gone || Math.min(q.l.top, g.l.top) - Math.max(q.l.bot, g.l.bot) < 0.5) continue; const same = dot(q.t, g.t), sin = Math.abs(cross(q.t, g.t));
    if (Math.abs(same) > 0.9) { if (g.e != null && dot(q.out, g.out) < 0) { cut(q, q.p.x); cut(g, g.p.x); } continue; } const half = g.l.w / 2 / sin, left = c.half - half; if (left < SEAT - 0.01) { if (!g.l.props.some((p) => p.k === 'beam' && p.id === q.l.id)) { Object.assign(q.p, { k: 'beam', id: g.l.id, line: g.l.i, at: xOn(g.l, c.at), how: 'hung', half, lb: 0, onto: c.id }); delete q.p.b; q.gone = true; } } cut(q, q.e ? q.p.x - half : q.p.x + half); } });
  for (const q of on) { seated(q.l, q.p); if (c.auto && !q.gone && q.l.bot > c.top + 0.05) { const low = on.filter((g) => !g.gone && g !== q && g.l.bot < q.l.bot - 0.05), z = Math.max(c.top, ...low.filter((g) => g.l.top < q.l.bot + 0.05).map((g) => g.l.top)); const here = (g) => { if (!g.l.arc) return g.l; const m = spot(g.l, g.p.x); return { ...g.l, A: m.p, t: m.t, n: m.n, x0: g.l.x0 - g.p.x, x1: g.l.x1 - g.p.x }; }; c.steps.push({ l: here(q), x0: q.p.x - c.half * 2 > q.l.x0 ? -1e3 : q.l.x0 - q.p.x, x1: q.p.x + c.half * 2 < q.l.x1 ? 1e3 : q.l.x1 - q.p.x, z0: z, z1: q.l.bot, off: low.filter((g) => g.l.top > q.l.bot + 0.05).map(here) }); } }
}
// which end, in words, by the way it runs in the plan
export function endWord(l, e) { const t = e ? l.t : [-l.t[0], -l.t[1]]; return Math.abs(t[0]) >= Math.abs(t[1]) ? (t[0] > 0 ? 'right' : 'left') : t[1] > 0 ? 'lower' : 'upper'; }

// ---------- what is wrong with how it stands ----------
// [{ id, code: 'end' | 'short' | 'floats' | 'clash' | 'alone' | 'empty' | 'open', hard, say, at, x }] — whatever a column or beam contradicts by where it is
export function standing(s, below = null) {
  const f = frameOf(s), out = [], at = (l, x) => { const p = spot(l, x).p; return { x: p[0], y: p[1] }; };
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
  for (const c of f.cols) { if (!holds(c.el)) continue; const N = nameOf(s, c.id), P = { x: c.at[0], y: c.at[1] }; if (!on.has(c.id) && !c.roof && !(c.el.thru && !c.auto)) out.push({ id: c.id, code: 'empty', hard: false, say: `Nothing rests on ${N}`, at: P }); if (c.foot > 0.5 && !f.lines.some((l) => offLine(l, c.at, l.w / 2) && Math.abs(l.top - c.foot) < 1)) out.push({ id: c.id, code: 'floats', hard: true, say: `${N} stands on nothing: its foot is ${num(c.foot)} in above the floor`, at: P }); if (below && !standsOn(below, c)) out.push({ id: c.id, code: 'below', hard: false, say: `${N} stands on the floor, with no column, beam or wall under it on the level below`, at: P }); }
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
const psf = (el, air) => (el.use === 'none' ? { dead: 0, live: 0, roof: 0, wind: 0 } : el.use === 'roof' ? { dead: el.floor ?? RULES.loadDead.value, live: 0, roof: air.flat ?? air.roof, wind: -air.up } : { dead: el.floor ?? RULES.loadDead.value, live: RULES[USES[el.use] || 'loadFloor'].value, roof: 0, wind: 0 });
// how much floor beside a beam is its to carry, at x along it: half way to the next beam or wall that holds, each side. [left, right] inches; null: nothing found there
function beside(f, l, x) {
  if (l.arc) { const m = spot(l, x); l = { ...l, arc: null, A: m.p, t: m.t, n: m.n }; x = 0; } const p = along(l.A, l.t, x / CELL_IN), hit = (sg) => { let best = Infinity; const see = (a, b, half) => { const e = sub(b, a), D = cross(l.n, e); if (Math.abs(D) < 0.7 * len(e)) return; const k = (cross(sub(a, p), e) / D) * sg * CELL_IN, u = cross(sub(a, p), l.n) / D; if (k > 1 && u >= -0.02 && u <= 1.02) best = Math.min(best, k); }; for (const q of f.lines) if (q.id !== l.id && holds(q.el) && q.el.role === 'beam' && Math.abs(q.top - l.top) < 24) { if (!q.arc) see(along(q.A, q.t, q.x0 / CELL_IN), along(q.A, q.t, q.x1 / CELL_IN)); else for (let i = 1, R = beamPath(q.el, 12); i < R.length; i++) see(R[i - 1], R[i]); } for (const W of f.walls) if (!isCurved(W.w) && W.w.bears !== false && W.top >= l.bot - 1 && W !== l.host) see([W.w.x1, W.w.y1], [W.w.x2, W.w.y2]); return best < 720 ? best / 2 : null; }; return [hit(1), hit(-1)];
}
// how much floor a wall that was said to hold it carries at x along it, inches: half way to the next that holds, each side, a wall that was said so before one that was not. Joists lie the shorter way:
// where two others that hold are nearer to each other across, the floor there is theirs, so that none of it is counted twice. Under a slanted roof that goes from one to the next there is none: what that weighs comes down by itself. Under its overhang there is
function floorOn(f, W, x, roofed) {
  const line = (w, A, t) => ({ id: w?.id, A, t, n: [-t[1], t[0]], top: W.top, bot: W.top - 1 }), but = (is, w) => ({ ...f, walls: f.walls.filter((q) => q !== w && is(q)) }), said = (q) => q.w.bears === true, w = W.w, l = line(w, [w.x1, w.y1], W.F.at(0).t), M = beside(but(said, W), l, x), O = beside(but(() => true, W), l, x), p = along(l.A, l.t, x / CELL_IN), step = 12; let sum = 0;
  [1, -1].forEach((sg, i) => { const half = M[i] ?? O[i]; if (!half) return; const go = (d) => along(p, l.n, (sg * d) / CELL_IN); if ([12, half, 2 * half - 12].every((d) => roofed(go(d)))) return; const n = Math.max(1, Math.round(half / step)); for (let j = 0; j < n; j++) { const at = go(((j + 0.5) / n) * half), c = beside(but(said, W), line(null, at, l.n), 0), wide = c[0] && c[1] ? c[0] + c[1] : Infinity; if (wide < half - 0.5 || (wide < half + 0.5 && Math.abs(l.t[0]) > Math.abs(l.t[1]))) continue; sum += half / n; } }); return sum;
}
// Work out a level. above: the same for the level above it, whose columns and walls stand on this one. times: how many times the live load, and what lies on the roof (Play). air: what the place puts on it (loads.js placeOf)
// { of(id): the result of an element, all: [...], down: what comes down on the level below, lost: what stands on its floor over nothing that was found }
const solved = new Map(), shapeNo = new WeakMap(); let shapeN = 0; const roofKey = (s) => Object.values(s.shapes || {}).filter((sh) => sh.slope && !sh.cut).map((sh) => { if (!shapeNo.has(sh)) shapeNo.set(sh, ++shapeN); return shapeNo.get(sh); }).join();
export function workOut(s, { above = null, times = 1, air = null, lowest = false } = {}) {
  const A = air || airOf(s.site), drift = driftsOf(above?.frame, s, A), key = `${keyOf(s)}|${times}|${roofKey(s)}|${[A.roof, A.flat, A.pg, A.up, A.qh, A.a, A.CD, lowest && A.ground, A.unset.join()].join()}|${drift?.key || ''}|${above?.key || ''}`; let r = solved.get(key); if (!r) { r = work(s, above, times, A, drift, lowest); if (solved.size > 60) solved.delete(solved.keys().next().value); solved.set(key, r); } return r;
}
const KIND = ['dead', 'live', 'roof', 'wind'];
// What may be on it at once, and how much of each: [on dead, live, roof, wind]. Wood and steel by ASCE 7 2.4.1, with how long wood bears it (NDS Table 2.3.2); concrete by ACI 318-19 5.3.1. plain: the ones that sag is read under
export const together = (kind, has, air, t) => { const L = has.live && t > 0, R = has.roof && t > 0, W = has.wind, by = air.snowy ? 'snow' : 'roof', add = (on, k, CD, name, plain = true) => (on ? [{ k, CD, by: name, plain }] : []);
  return kind === 'concrete' ? [...add(true, [1.4, 0, 0, 0], 1, ''), ...add(L || R, [1.2, 1.6 * t, 0.5 * t, 0], 1, ''), ...add(R, [1.2, t, 1.6 * t, 0], 1, by), ...add(W, [0.9, 0, 0, 1], 1, 'wind', false)] : [...add(true, [1, 0, 0, 0], 0.9, ''), ...add(L, [1, t, 0, 0], 1, ''), ...add(R, [1, 0, t, 0], air.CD, by), ...add(L && R, [1, 0.75 * t, 0.75 * t, 0], air.CD, by), ...add(W, [0.6, 0, 0, 0.6], 1.6, 'wind', false)]; };
function work(s, above, times, air, drift, lowest) {
  const f = frameOf(s, true), done = new Map(), going = new Set(), key = (l) => `${l.id}#${l.i}`, rests = new Map(); for (const l of f.lines) if (holds(l.el)) for (const p of l.props) if (p.k === 'beam' || p.k === 'lintel') { const k = `${p.id}#${p.line || 0}`; rests.set(k, [...(rests.get(k) || []), { l, p }]); }
  const box = f.walls.length ? boxOf(f.walls.flatMap((W) => [[W.w.x1, W.w.y1], [W.w.x2, W.w.y2]])) : null, edge = box && [[box[0], box[1]], [box[2], box[1]], [box[2], box[3]], [box[0], box[3]]], roof = roofDown(s, f.walls, air, drift), roofs = [...roof.on].flatMap(([id, L]) => { const W = f.walls.find((q) => q.w.id === id); return L.flatMap((q, i) => { const a = i * 2, b = Math.min(W.F.L, a + 2), l = (b - a) * CELL_IN; return q && l > 0.01 ? [{ wall: id, a: W.F.at(a).p, b: W.F.at(b).p, half: W.t / 2, name: 'the roof', q: Object.fromEntries(KIND.map((k) => [k, q[k] / l])) }] : []; }); });
  const fall = land(f, [...(above?.down || []), ...roofs], { holds, xOn, yOn });
  const one = (l) => { const k = key(l); if (done.has(k)) return done.get(k); if (going.has(k)) return { say: 'they hold each other up in a ring' }; going.add(k); const r = beam(l); going.delete(k); done.set(k, r); return r; };
  function beam(l) {
    const el = l.el, sec = l.arc ? bentProps(el.sec, l.k) : propsOf(el.sec); if (sec.say) return { say: sec.say }; if (l.arc && l.props.filter((p) => !p.bare).length < 2) return { say: 'a curved beam has to be held at both its ends' }; const P = l.props.filter((p) => !p.bare), v = el.over || [0, 0], first = P[0], end = P.at(-1), c = (p) => p.c ?? p.x,
      // worked from the middle of one seat to the middle of the last: the inch or two beyond is not a cantilever
      s0 = first && !v[0] && c(first) - l.x0 <= first.half + 0.6 ? c(first) : l.x0, s1 = end && !v[1] && l.x1 - c(end) <= end.half + 0.6 ? c(end) : l.x1, Lx = Math.max(1, s1 - s0), Q = { dead: [{ w: sec.w, a: 0, b: Lx }], live: [], roof: [], wind: [] }, tells = [], q1 = psf(el, air), X = (x) => Math.max(0, Math.min(Lx, x - s0)), cut = [...new Set([0, ...P.map((p) => X(c(p))), Lx])].sort((a, b) => a - b), on = rests.get(key(l)) || []; let strip = null, joists = 0;
    const put = (q, o) => { for (const k of KIND) if (Math.abs(q[k] || 0) > 1e-9) Q[k].push('at' in o ? { P: q[k], at: o.at } : { w: q[k], a: o.a, b: o.b }); }, drifts = [], area = (a, b, inch, sides = [inch / 2, inch / 2]) => {
      if (!(inch > 0)) return; if (el.use !== 'roof' || !(drift || (air.qh && edge))) return put(Object.fromEntries(KIND.map((k) => [k, (q1[k] * inch) / FT2])), { a, b });
      // a flat roof: what the wind pulls and how deep the snow lies change along it. Read a foot at a time in the middle of the strip at each side; what is alike is put together again
      const n = Math.max(1, Math.round((b - a) / 12)), big = ((Lx / 12) * Math.max(inch, Lx / 3)) / 12, spots = [[sides[0] / 2, sides[0]], [-sides[1] / 2, sides[1]]].filter((q) => q[1] > 0); let run = null; const flush = () => { if (run) put(run.q, run); };
      for (let i = 0; i < n; i++) { const x0 = a + ((b - a) * i) / n, x1 = a + ((b - a) * (i + 1)) / n, { p, n: n_ } = spot(l, s0 + (x0 + x1) / 2), q = { dead: (q1.dead * inch) / FT2, live: 0, roof: 0, wind: 0 }; for (const [y, w] of spots) { const at = [p[0] + (n_[0] * y) / CELL_IN, p[1] + (n_[1] * y) / CELL_IN], more = drift ? drift.at(at) : 0; if (more) drifts.push(more); q.roof += (Math.max(RULES.loadRoof.value, (air.pg <= 20 ? Math.max(air.snow, RULES.snowFlat.value * air.pg + (air.pg ? 5 : 0)) : air.snow) + more) * w) / FT2; if (air.qh && edge) q.wind -= (air.pull(0, zoneOf(at, edge, air.a), big) * w) / FT2; }
        if (run && KIND.every((k) => Math.abs(run.q[k] - q[k]) < 1e-9)) run.b = x1; else { flush(); run = { q, a: x0, b: x1 }; } } flush();
    };
    if (el.role === 'joist') { area(0, Lx, el.row?.s || 0); strip = [el.row?.s || 0, 0]; }
    for (const { l: g, p } of on) { const r = one(g); if (r.say) { tells.push(`${nameOf(s, g.id)} rests on it, but cannot be worked out: ${r.say}`); continue; } const R = r.R[g.props.filter((q) => !q.bare).indexOf(p)]; if (R) put(R, { at: X(p.k === 'lintel' ? xOn(l, along(g.A, g.t, p.x / CELL_IN)) : p.at) }); if (g.el.role === 'joist') joists++; }
    const host = el.role === 'lintel' ? l.host : null, roofed = host && roof.on.has(host.w.id), wallBears = host && (s.walls[host.w.id]?.bears || !on.length) && !(roofed && el.use == null);
    if (el.role !== 'joist' && !joists && (!host || wallBears) && el.use !== 'none') {
      if (el.wide != null) { area(0, Lx, el.wide * 12); strip = [el.wide * 12, 0]; } else { let none = 0; if (l.arc) cut.splice(0, cut.length, ...Array.from({ length: 13 }, (_, i) => (Lx * i) / 12)); for (let i = 1; i < cut.length; i++) { const w = beside(f, l, s0 + (cut[i] + cut[i - 1]) / 2); if (!strip || w[0] + w[1] > strip[0] + strip[1]) strip = w; if (w[0] == null || w[1] == null) none++; const [a_, b_] = l.arc ? [(w[0] || 0) * Math.max(0, 1 - (l.k * (w[0] || 0)) / 2), (w[1] || 0) * Math.max(0, 1 + (l.k * (w[1] || 0)) / 2)] : [w[0] || 0, w[1] || 0]; area(cut[i - 1], cut[i], a_ + b_, [a_, b_]); } if (none) tells.push(strip[0] == null && strip[1] == null ? 'No beam or wall was found beside it, so no floor is counted. Type how wide a strip of floor it carries' : 'Nothing was found beside it on one side, so no floor is counted there. Type how wide a strip it carries if there is'); }
    }
    if (drifts.length) tells.push(`Snow that drifts against the higher walls is counted, up to ${Math.round(Math.max(...drifts))} lb on a square foot more`);
    if (roofed) tells.push(el.use == null ? 'The roof on the wall is counted, and no floor. Choose Floor under Load if there is one over it' : 'The roof on the wall is counted');
    if (host && host.top > l.top) put({ dead: (wallLb(host.w) * (host.top - l.top)) / FT2 }, { a: 0, b: Lx });      // the wall over the opening
    for (const q of fall.line(key(l))) if (q.P) put(q.P, { at: X(q.at) }); else { const a = X(q.a), b = X(q.b); if (b - a > 0.5) put(Object.fromEntries(KIND.map((k) => [k, ((q.w[k] || 0) * (q.b - q.a)) / (b - a)])), { a, b }); else put(Object.fromEntries(KIND.map((k) => [k, (q.w[k] || 0) * (q.b - q.a)])), { at: a }); }
    const stands = fall.names(key(l)).filter((n) => n !== 'the roof'); if (stands.length) tells.push(`On it from the level above: ${list(stands)}`);
    if (el.more?.dead) Q.dead.push({ w: el.more.dead / 12, a: 0, b: Lx }); if (el.more?.live) Q.live.push({ w: el.more.live / 12, a: 0, b: Lx }); const X_ = P.map((p) => X(c(p))); if (l.bent) return { say: 'a lintel over an opening in a curved wall cannot be worked out yet' };
    const E = sec.kind === 'concrete' ? M.concreteE(sec.fc) : sec.E, has = { live: Q.live.length > 0, roof: Q.roof.length > 0, wind: Q.wind.length > 0 }, C = together(sec.kind, has, air, times), plain = sec.kind === 'concrete' ? together('', { ...has, wind: false }, air, times) : C.filter((q) => q.plain), opts = { L: Lx, props: X_, ...Q, faces: P.map((p) => (p.how === 'hung' ? 0 : p.lb / 2)) }, most = (W) => Math.max(W.Mmax, -W.Mmin); let EI = E * sec.I, G = l.arc ? M.curved({ ...Q, L: Lx, k: l.k, EI, GJ: sec.GJ }) : M.loaded({ ...opts, EI }); if (G.say) return { say: G.say }; let sags = plain.map((q) => G.at(q.k)), W = sags.reduce((a, b) => (most(b) > most(a) + 1e-9 ? b : a)); const near = KIND.some((k) => Q[k].some((q) => q.P != null));
    if (sec.kind === 'concrete') { const side = W.Mmax >= -W.Mmin ? sec.bot : sec.top; if (side) { EI = E * M.concreteI({ b: sec.b, h: sec.d, d: side.d, As: side.As, fc: sec.fc, Ma: most(W) }).Ie; G = M.loaded({ ...opts, EI }); sags = plain.map((q) => G.at(q.k)); W = sags.reduce((a, b) => (most(b) > most(a) + 1e-9 ? b : a)); } }
    const cases = C.map((q, i) => ({ ...q, W: q.plain && sec.kind !== 'concrete' ? sags[plain.indexOf(q)] : G.at(q.k) })), lifts = [...sags, ...(has.wind ? [G.at([0.6, 0, 0, 0.6])] : [])], R = W.R.map((r, i) => ({ dead: r.dead, live: r.most.live, roof: r.most.roof, wind: r.most.wind, max: Math.max(...sags.map((q) => q.R[i].max)), min: Math.min(...lifts.map((q) => q.R[i].min)) }));
    const braced = l.arc ? false : el.brace ? el.brace !== 'ends' : joists > 1 || (strip && strip.some((x) => x > 0) && el.role !== 'joist') || el.role === 'joist' || el.role === 'lintel', gapJ = joists > 1 ? Math.max(...on.map((q) => X(q.p.at)).sort((a, b) => a - b).map((x, i, A) => (i ? x - A[i - 1] : 0))) : 0;
    const K = checks({ sec, cases, sags, R, P, l, s0, el, X_, braced, gapJ, near }); if (l.ends?.some((q) => q.p?.bare) || l.props.some((p) => p.bare)) tells.push('One place it rests is over an opening with no lintel, and is not counted as holding it');
    if (strip && el.role !== 'lintel' && el.use !== 'roof' && el.use !== 'none') { const y = Math.max(...G.at([1, 0, 0, 0]).sag.map((q) => Math.abs(q.all.y))), n = y > 1e-6 ? (Math.PI / 2) * Math.sqrt(5 / 384) * Math.sqrt(386.1 / y) : 0; if (n) tells.push(`With only its floor on it, it would shake about ${Math.round(n)} times a second${n < RULES.shakes.value ? `. Under ${RULES.shakes.value}, people can feel others walk` : ''}`); }
    const hung = P.map((p, i) => ({ p, i })).filter((q) => q.p.how === 'hung'); if (hung.length) { const need = Math.max(...hung.map((q) => R[q.i].max)); tells.push(!el.hang ? `Where it hangs on the side of a beam, what holds it there has to hold ${lbs(need)} lb. Say what it is under Ends` : sec.kind === 'concrete' && el.hang.k === 'bolts' ? 'Bolts through concrete are not checked' : el.hang.k === 'bolts' ? 'Only its own end is checked, not how the plates are fixed to the beam that holds it' : 'Its hanger holds what you typed. Look it up in the maker’s table for this size of beam'); }
    if (l.arc) { tells.push(`It is curved, so it twists as well. Each end has to be held from rolling over with ${ftlb(W.Tmax)}: that joint is not checked, nor what it does to the column`); if (l.passes) tells.push('Only what holds its two ends is counted'); } if (has.roof && air.unset.includes('snow')) tells.push('Snow is not set, so only people on the roof are counted'); if (has.roof && !has.wind) tells.push('Wind is not set, so its pull on the roof is not counted');
    return { R, W, EI, s0, checks: K, strip, joists, braced, tells, len: Lx, props: P, total: R.reduce((q, r) => q + r.max, 0) };
  }
  const all = []; for (const id of Object.keys(s.beams || {})) { if (!holds(s.beams[id])) { all.push({ id, idle: true, checks: [], tells: ['It holds nothing: it is there to be seen'] }); continue; } const L = f.of(id).map((l) => ({ l, r: one(l) })), bad = L.find((q) => q.r.say), good = L.filter((q) => !q.r.say); if (!good.length || (bad && L.length === 1)) { all.push({ id, say: bad?.r.say || 'its opening is gone', checks: [], tells: [] }); continue; } const top = good.map((q) => ({ ...q, use: worstOf(q.r.checks)?.use ?? 0 })).sort((a, b) => b.use - a.use)[0]; all.push({ id, line: top.l, ...top.r, tells: [...new Set([...top.r.tells, ...good.flatMap((q) => q.r.tells.filter((t) => t.startsWith('On it from')))])], ...(bad ? { some: bad.r.say } : {}), worst: worstOf(top.r.checks) }); }
  const posts = f.cols.map((c) => {
    const el = c.el, sec = propsOf(el.sec, true); if (!holds(el)) return { id: c.id, idle: true, checks: [], tells: ['It holds nothing: it is there to be seen'] }; if (sec.say) return { id: c.id, say: sec.say, checks: [], tells: [] }; const h = Math.max(c.top, ...c.steps.map((q) => q.z1)) - c.foot, self = sec.w * h, q = { dead: self, live: 0, roof: 0, wind: 0 }; let n = 0; const tells = [], put = (r) => { for (const k of KIND) q[k] += r[k] || 0; n++; };
    for (const l of f.lines) if (holds(l.el)) { const P = l.props.filter((p) => !p.bare), i = P.findIndex((p) => p.id === c.id); if (i < 0) continue; const r = one(l); if (r.say) { tells.push(`${nameOf(s, l.id)} rests on it, but cannot be worked out: ${r.say}`); continue; } put(r.R[i]); }
    for (const r of fall.col(c.id)) put(r); const stands = fall.names(`c${c.id}`); if (stands.length) tells.push(`On it from the level above: ${list(stands)}`);
    if (el.thru && !c.auto) tells.push('It runs on past the floor above. What rests on it up there is not counted here yet');
    const checks = [], C = together(sec.kind, { live: q.live > 0, roof: q.roof > 0, wind: q.wind < 0 }, air, times), sum = (k) => KIND.reduce((a, x, i) => a + q[x] * k[i], 0); let slender = 0, grows = 1; const press = (lim) => { let b = null; for (const x of C) { const k = check('press', Math.max(0, sum(x.k)), lim(x.CD), 'lb', x.by && x.by !== 'wind' ? { by: x.by } : {}); if (!b || k.use > b.use) b = k; } checks.push(b); };
    if (sec.kind === 'wood') { const at = (CD) => M.woodPost({ b: sec.b, d: sec.d, leB: h, leD: h, v: sec.v, f: { ...sec.f, CD }, c: el.sec.round ? 0.85 : sec.sawn ? 0.8 : 0.9, A: sec.A }); slender = at(1).slender; press((CD) => at(CD).P); if (slender > 50) checks.push({ k: 'thin', use: slender / 50, got: slender, lim: 50, unit: '' }); }
    else if (sec.kind === 'steel') { const r = M.steelPost(sec.s.k === 'L' ? { ...sec.s, ry: sec.s.rz } : sec.s, { Fy: sec.Fy, KL: h }); slender = r.slender; press(() => r.P); if (r.slender > 200) checks.push({ k: 'thin', use: r.slender / 200, got: r.slender, lim: 200, unit: '' }); }
    else { const As = sec.rods.reduce((a, r) => a + r.As, 0); slender = h / (0.3 * Math.min(sec.b, sec.d)); if (As < 0.01 * sec.A) tells.push('It has fewer bars than 1 in 100 of its size, the least a concrete column may have'); else if (slender <= 22) press(() => M.concretePost({ Ag: sec.A, As, fc: sec.fc, fy: sec.fy }).P);
      else { const all_ = sum([1.2, 1.6 * times, 0.5 * times, 0]), lasting = all_ > 0 ? Math.min(1, Math.max(...C.map((x) => (sum(x.k) > 0 ? (x.k[0] * q.dead) / sum(x.k) : 0)))) : 1, ways = [[sec.d, 1], [sec.b, 0]].map(([side, up]) => { const rods = sec.rods.map((r) => ({ y: up ? r.y : r.x, As: r.As })), R = side / 2; return M.concreteSlender({ h: side, wide: el.sec.round ? (y) => 2 * Math.sqrt(Math.max(0, R * R - (y - R) ** 2)) : () => (up ? sec.b : sec.d), rods, fc: sec.fc, fy: sec.fy, Ag: sec.A, As }, { lu: h, Ig: el.sec.round ? sec.I : ((up ? sec.b : sec.d) * side ** 3) / 12, Ise: rods.reduce((a, r) => a + r.As * (r.y - R) ** 2, 0), lasting }); }).sort((a, b) => a.P - b.P); press(() => ways[0].P); grows = ways[0].grows; tells.push(`It is slender, so what bends it is counted ${ways[0].grows.toFixed(2)} times at its limit, as it bows`); } if (slender > 100) checks.push({ k: 'thin', use: slender / 100, got: slender, lim: 100, unit: '' }); }
    if (q.wind * 0.6 + q.dead * 0.6 < -1) checks.push(lift(-0.6 * (q.wind + q.dead), 0));
    if (lowest && n && (c.foot || 0) < 1) { const P = q.dead + q.live + q.roof, net = air.ground - DENSITY.concrete, big = air.ground && net > 0 ? Math.sqrt(P / net) * 12 : 0; tells.push(!air.ground ? 'Say what the ground holds, under Ends, to see how big its footing has to be' : big ? `Its footing has to be at least ${feetIn(Math.ceil(big))} square, 1 ft thick, on ground that holds ${lbs(air.ground)} lb a square foot` : 'That ground does not hold a footing 1 ft thick'); }
    if (n) tells.push('Counted as pressed straight down its middle, free to turn at both ends'); else tells.push('Nothing Stroom can count rests on it'); return { id: c.id, post: true, h, slender, grows, ...q, P: Math.max(...C.filter((x) => x.plain).map((x) => (sec.kind === 'concrete' ? sum([1, times, times, 0]) : sum(x.k)))), self, checks, tells, worst: worstOf(checks), at: c.at };
  });
  // what goes on down to the level below: each column, each wall with all that rests on it, and the lintels in it at their two seats
  let sent = null, held_ = null, roofed = null; const send = () => {
    const D = posts.filter((p) => !p.idle && !p.say).map((p) => ({ at: p.at, half: f.col(p.id).half, name: nameOf(s, p.id), q: { dead: p.dead, live: p.live, roof: p.roof, wind: p.wind } })), full = new Map(f.walls.map((W) => [W.w.id, W])), lint = new Set(f.lines.filter((l) => l.el.role === 'lintel' && holds(l.el)).map((l) => l.el.of));
    for (const w of wallsOf(s)) { const W = full.get(w.id), F = W?.F || frame(w), name = lowWall(w) ? 'a low wall' : w.kind === 'glass' ? 'a glass wall' : 'a wall', half = (wallT(w) * CELL_IN) / 2, lb = wallLb(w) / FT2, high = highOf(s, w), run = (a, b, h) => { if (h > 0) for (const c of chords(F, a, b)) D.push({ ...c, half, name, q: { dead: lb * h } }); }; let at = 0; for (const o of (W?.opens || []).filter((o) => lint.has(o.o.id)).sort((a, b) => a.s - b.s)) { run(at, o.s, high); run(Math.max(at, o.s), o.e, o.head); at = Math.max(at, o.e); } run(at, F.L, high);
      if (W && w.bears && !f.lines.some((l) => holds(l.el) && l.el.role !== 'lintel' && l.props.some((p) => p.id === w.id || p.wall === w.id)) && !isCurved(w)) { const n = Math.max(1, Math.round(F.L / 4)), q1 = psf(above ? {} : { use: 'roof' }, air); for (let i = 0; i < n; i++) { const q = floorOn(f, W, ((i + 0.5) / n) * F.L * CELL_IN, (roofed ||= roofOver(s))); if (q) D.push({ a: F.at((i / n) * F.L).p, b: F.at(((i + 1) / n) * F.L).p, half, name, q: { dead: (q1.dead * q) / FT2, live: (q1.live * q) / FT2, roof: (q1.roof * q) / FT2, wind: (q1.wind * q) / FT2 } }); } } }
    for (const l of f.lines) if (holds(l.el)) { const r = one(l); if (!r.say) r.props.forEach((p, i) => { if (p.k === 'wall') D.push({ at: spot(l, p.c ?? p.x).p, half: Math.max(2, l.w / 2), name: 'a wall', q: { dead: r.R[i].dead, live: r.R[i].live, roof: r.R[i].roof, wind: r.R[i].wind } }); }); }
    for (const L of fall.walls.values()) D.push(...L.map(({ wall, ...q }) => ({ ...q, name: 'a wall' }))); return D;
  };
  all.push(...posts); const byId = new Map(all.map((r) => [r.id, r])), out = { of: (id) => byId.get(id) || null, at: (l) => done.get(key(l)) || null, all, frame: f, air, lost: fall.lost, roof, get down() { return (sent ||= send()); }, get under() { return (held_ ||= wallsUnder({ f, one, fall, air, times })); } }; let k_ = null; Object.defineProperty(out, 'key', { get: () => (k_ ??= JSON.stringify(out.down.map((d) => [d.at || [d.a, d.b], d.half, KIND.map((k) => Math.round((d.q[k] || 0) * 1e6))]))) }); return out;
}
const lift = (got, tie) => ({ k: 'lift', use: tie ? got / tie : 1.001, got, lim: tie, unit: 'lb' });
const check = (k, got, lim, unit, more = {}) => ({ k, use: lim > 0 ? got / lim : got > 1e-6 ? Infinity : 0, got, lim, unit, ...more }), worstOf = (C) => C.reduce((m, c) => (!m || c.use > m.use ? c : m), null);
function checks({ sec, cases, sags, R, P, l, s0, el, X_, braced, gapJ, near }) {
  const out = [], at = (x) => s0 + x, hung = P.some((p) => p.how === 'hung'), big = (a, b) => (b && (!a || b.use > a.use) ? b : a), len_ = sags[0].spans.at(-1).b; let bend = null, tip = null;
  for (const { W, CD, by, k } of cases) {
    const more = by ? { by } : {}, neg = -W.Mmin, pos = W.Mmax, mid = W.spans.find((s) => W.xMax >= s.a - 1e-6 && W.xMax <= s.b + 1e-6) || W.spans[0], arm = Math.max(...W.spans.filter((s) => Math.abs(s.a - W.xMin) < 1e-3 || Math.abs(s.b - W.xMin) < 1e-3 || (W.xMin >= s.a && W.xMin <= s.b)).map((s) => s.l), 0), Lp = braced ? gapJ : mid.l, M_ = (x) => { const r = W.rows; let i = r.findIndex((q) => q.x >= x); if (i <= 0) return r[Math.max(0, i)].M; const a = r[i - 1], b = r[i]; return a.M + ((b.M - a.M) * (x - a.x)) / (b.x - a.x || 1); };
    if (sec.kind === 'wood') {
      const f = { ...sec.f, ...(el.role === 'joist' && (el.row?.s ?? 99) <= 24 && Math.abs(el.row?.w || 0) * CELL_IN / el.row.s >= 2 && sec.sawn ? { Cr: 1.15 } : {}), CD }, S = sec.S, CV = !sec.sawn && el.sec.mat === 'glulam' && !sec.edge ? M.glulamCV({ b: sec.b, d: sec.d, L: zeros(W, mid) }) : null;
      for (const [m, x, lu, n] of [[pos, W.xMax, Lp, false], [neg, W.xMin, arm, true]]) if (m > 1) { const q = M.woodBending({ b: sec.b, d: sec.d, v: sec.v, f, CV, neg: n }), t = M.woodBending({ b: sec.b, d: sec.d, v: sec.v, f, CV: null, neg: n, le: lu && !(sec.sawn && sec.d <= 2 * sec.b) ? M.lengthE(lu, sec.d) : 0 });      // NDS 2018 4.4.1.2 (a): sawn wood no deeper than twice its width needs nothing to keep it from tipping
        bend = big(bend, check('bend', m, q.Fb * S, 'lb-in', { x: at(x), top: n, ...more })); if (lu && t.CL < 0.9999) tip = big(tip, check('tip', m, t.Fb * S, 'lb-in', { x: at(x), lu, top: n, ...more })); if (t.RB > 50) tip = big(tip, { k: 'tip', use: t.RB / 50, got: t.RB, lim: 50, unit: '', x: at(x), lu, top: n }); }
      const V = W.V(near || hung ? 0 : sec.d); if (l.arc) { const Va = (M.woodShear(sec.v, f) * sec.A * 2) / 3, h = Math.max(sec.b, sec.d), b = Math.min(sec.b, sec.d), Ta = (TWISTWOOD * M.woodShear(sec.v, f) * h * h * b * b) / (3 * h + 1.8 * b), q = W.rows.reduce((m, r) => { const use = r.T / Ta + r.V / Va; return use > m.use ? { use, r } : m; }, { use: 0, r: W.rows[0] }); out.push({ k: 'twist', use: q.use, got: q.r.T, lim: Math.max(0, Ta * (1 - q.r.V / Va)), unit: 'lb-in', x: at(q.r.x), ...more }); } out.push(check('shear', V, (M.woodShear(sec.v, f) * sec.A * 2) / 3 * (el.sec.round ? 9 / 8 : 1), 'lb', more));
      P.forEach((p, i) => { if (p.how === 'hung') { if (el.hang?.k === 'bolts') { const h = el.hang, z = M.boltWood({ D: h.d, lm: sec.b, G: sec.v.G }), need = W.R[i].max, de = sec.d - 1.5 * h.d; out.push(check('hang', need, h.n * z.Z * CD * (el.sec.wet ? RULES.wetBolt.value : 1), 'lb', { x: p.x, on: p.id, ...more })); out.push(check('hang', need, M.boltShear({ b: sec.b, d: sec.d, de, Fv: M.woodShear(sec.v, f) }), 'lb', { x: p.x, on: p.id, split: true, ...more })); const room = M.boltRoom(h.n, h.d); if (room > sec.d + 1e-6) out.push({ k: 'hang', use: room / sec.d, got: room, lim: sec.d, unit: 'in', on: p.id, x: p.x }); } return; }
        const w = Math.min(sec.b, p.b ?? Infinity), edge = Math.min(X_[i] - p.lb / 2, len_ - X_[i] - p.lb / 2); out.push(check('crush', W.R[i].max, sec.v.Fcp * M.seatCb(p.lb || 0.01, edge) * w * p.lb, 'lb', { x: p.x, on: p.id, lb: p.lb, ...more })); });
    } else if (sec.kind === 'steel') {
      const s = sec.s, F = (Lb, Cb, toe) => (s.k === 'HSS' ? M.tubeBending(s, { Fy: sec.Fy, Lb, Cb }) : s.k === 'L' ? M.angleBending(s, { Fy: sec.Fy, Lb, Cb, toe }) : M.steelBending(s, { Fy: sec.Fy, Lb, Cb }));
      for (const [m, x, lu, n] of [[pos, W.xMax, Lp, false], [neg, W.xMin, arm, true]]) if (m > 1) { const q = F(0, 1, n ? 'pulled' : 'pressed'), Cb = n || lu !== mid.l ? 1 : M.evenness(M_, mid.a, mid.b), t = F(lu, Cb, n ? 'pulled' : 'pressed'); bend = big(bend, check('bend', m, q.Ma, 'lb-in', { x: at(x), top: n, ...more })); if (lu && t.Ma < q.Ma - 1) tip = big(tip, check('tip', m, t.Ma, 'lb-in', { x: at(x), lu, top: n, ...more })); }
      if (l.arc) { const Ma = F(mid.l, 1, 'pressed').Ma, Va = M.steelShear(s, sec.Fy).Va, { Ta } = M.tubeTwist(s, sec.Fy), q = W.rows.reduce((m, r) => { const t = r.T / Ta, use = Math.max(t, t > 0.2 ? Math.max(r.Mp, -r.Mn) / Ma + (r.V / Va + t) ** 2 : 0); return use > m.use ? { use, r } : m; }, { use: 0, r: W.rows[0] }); out.push({ k: 'twist', use: q.use, got: q.r.T, lim: Ta, unit: 'lb-in', x: at(q.r.x), both: q.use > q.r.T / Ta + 1e-9, ...more }); } out.push(check('shear', W.V(0), M.steelShear(s, sec.Fy).Va, 'lb', more)); P.forEach((p, i) => { if (p.how === 'hung') { if (el.hang?.k === 'bolts') { const h = el.hang, room = (h.n - 1) * 3 * h.d + 3 * h.d; out.push(check('hang', W.R[i].max, h.n * M.boltSteel({ D: h.d, tw: s.tw ?? s.t, Fu: gradeOf(el.sec).Fu }).Z, 'lb', { x: p.x, on: p.id, ...more })); if (room > s.d - 2 * (s.kd ?? s.t * 1.5)) out.push({ k: 'hang', use: room / (s.d - 2 * (s.kd ?? s.t * 1.5)), got: room, lim: s.d - 2 * (s.kd ?? s.t * 1.5), unit: 'in', on: p.id, x: p.x }); } return; } if (s.k === 'L') return; const end = Math.min(X_[i], len_ - X_[i]) < s.d / 2, q = M.steelSeat(s, { Fy: sec.Fy, lb: Math.max(p.lb, 0.01), end }); out.push(check('crush', W.R[i].max, q.Ra, 'lb', { x: p.x, on: p.id, lb: p.lb, ...more })); });
    } else {
      for (const [m, side, n, x] of [[pos, sec.bot, false, W.xMax], [neg, sec.top, true, W.xMin]]) if (m > 1) { if (!side) { bend = big(bend, check('bend', m, 0, 'lb-in', { x: at(x), top: n, bars: n ? 'top' : 'bottom', ...more })); continue; } const q = M.concreteBending({ b: sec.b, d: side.d, As: side.As, fc: sec.fc, fy: sec.fy }); bend = big(bend, check('bend', m, q.Ma, 'lb-in', { x: at(x), top: n, ...more, ...(q.brittle ? { brittle: true } : {}), ...(side.As < q.least ? { few: q.least } : {}) })); }
      const side = sec.bot || sec.top; if (side) { const q = M.concreteShear({ b: sec.b, d: side.d, As: side.As, fc: sec.fc, Av: sec.Av, s: sec.s }); out.push(check('shear', W.V(near || hung ? 0 : side.d), q.Va, 'lb', more)); }
      P.forEach((p, i) => { if (p.how !== 'hung') out.push(check('crush', W.R[i].max, 0.65 * 0.85 * sec.fc * Math.min(sec.b, p.b ?? Infinity) * p.lb, 'lb', { x: p.x, on: p.id, lb: p.lb, ...more })); });
    }
  }
  if (el.hang?.k === 'rated') P.forEach((p, i) => { if (p.how === 'hung') out.push(check('hang', R[i].max, el.hang.lb, 'lb', { x: p.x, on: p.id })); });
  if (bend) out.unshift(bend); if (tip) out.push(tip); let sag = null; for (const W of sags) for (const s of W.sag) { const L = s.end ? 2 * s.l : s.l; sag = big(sag, check('sag', Math.abs(s.live.y), L / RULES.sagLive.value, 'in', { x: at(s.live.x), over: L / Math.max(1e-9, Math.abs(s.live.y)), what: 'live' })); sag = big(sag, check('sag', Math.abs(s.all.y), L / RULES.sagAll.value, 'in', { x: at(s.all.x), over: L / Math.max(1e-9, Math.abs(s.all.y)), what: 'all' })); } if (sag) out.push(sag);
  P.forEach((p, i) => { if (R[i].min < -1) out.push({ ...lift(-R[i].min, el.tie || 0), x: p.x, on: p.id }); }); const best = new Map(); for (const c of out) best.set(c.k, big(best.get(c.k), c)); return ['bend', 'shear', 'twist', 'sag', 'tip', 'crush', 'hang', 'lift'].filter((k) => best.has(k)).map((k) => best.get(k));
}
// the longest piece of a stretch where it is bent one way only: between the places the moment is nought
const zeros = (W, s) => { const r = W.rows.filter((q) => q.x >= s.a - 1e-6 && q.x <= s.b + 1e-6 && q.Mp > 1); return r.length > 1 ? Math.max(12, r.at(-1).x - r[0].x) : s.l; };

// ---------- words ----------
const lbs = (x) => (Math.abs(x) >= 1e6 ? `${(x / 1e6).toFixed(1)} million` : Math.round(Math.abs(x) >= 1000 ? Math.round(x / 10) * 10 : x).toLocaleString('en-US')), ftlb = (x) => `${lbs(x / 12)} lb-ft`; export const pct = (u) => (u === Infinity ? 'no limit to compare' : `${u >= 9.995 ? 'over 999' : u > 1 ? Math.max(101, Math.round(u * 100)) : Math.max(u > 0 ? 1 : 0, Math.min(100, Math.round(u * 100)))}%`);
export const CHECK = { bend: 'Bending', shear: 'Shear', twist: 'Twist', sag: 'Sag', tip: 'Tipping sideways', crush: 'Crushing where it rests', lift: 'Lifting off', hang: 'What it hangs by', press: 'Pressed along its length', thin: 'Slenderness', studs: 'Its studs, pressed down', plate: 'The plate its studs press into', wall: 'Pressed down', seat: 'Crushing where the beam rests', slim: 'Height beside its thickness', least: 'Thickness' };
export function checkSay(s, c) { const t = sayOf(s, c), by = { snow: ', with snow on the roof', roof: ', with people on the roof', wind: ', with the wind pulling up' }[c.by]; return by ? t.replace(/^[^.]*(?:\.\d[^.]*)*/, (x) => x + by) : t; }
function sayOf(s, c) {
  const of = (g, l) => `${g} of ${l}`; if (c.k === 'bend') return c.lim ? `${of(ftlb(c.got).replace(' lb-ft', ''), ftlb(c.lim))}${c.top ? ', pulled at its top over a support' : ''}${c.brittle ? '. It has so many bars that it would break without warning' : ''}${c.few ? `. It has fewer bars than the least a beam may have (${c.few.toFixed(2)} sq in)` : ''}` : `it has no bars at its ${c.bars}, where it is pulled`;
  if (c.k === 'twist') return `${of(ftlb(c.got).replace(' lb-ft', ''), ftlb(c.lim))}${c.both ? ', counted with its bending and shear there' : ''}`; if (c.k === 'tip') return c.unit ? `${of(ftlb(c.got).replace(' lb-ft', ''), ftlb(c.lim))}, with ${num(Math.round(c.lu))} in free between what holds it upright` : `too thin for its depth and length (${c.got.toFixed(0)}, at most ${c.lim})`; if (c.k === 'sag') return `${c.got.toFixed(2)} in, 1/${Math.round(c.over).toLocaleString('en-US')} of its length; at most ${c.lim.toFixed(2)} in ${c.what === 'live' ? 'under people and furniture' : 'under everything'}`;
  if (c.k === 'crush') return `${of(lbs(c.got), lbs(c.lim) + ' lb')} on ${s && c.on ? nameOf(s, c.on) : 'its support'}, over ${num(c.lb)} in`; if (c.k === 'lift') return `it pulls up ${lbs(c.got)} lb on ${s && c.on ? nameOf(s, c.on) : 'a support'}, and has to be tied down there${c.lim ? `; it is tied down with ${lbs(c.lim)} lb` : ''}`; if (c.k === 'hang') return c.unit === 'in' ? `its bolts need ${num(Math.ceil(c.got * 4) / 4)} in of its depth, and it has ${num(Math.floor(c.lim * 4) / 4)}` : `${of(lbs(c.got), lbs(c.lim) + ' lb')} on ${s && c.on ? nameOf(s, c.on) : 'its support'}${c.split ? ': the wood shears over the bolts' : ''}`; if (c.k === 'thin' || c.k === 'slim') return `${c.got.toFixed(0)}, at most ${c.lim}`; if (c.k === 'least') return `${num(c.lim)} in thick, and it takes ${num(c.got)} to hold a floor or a roof`; return `${of(lbs(c.got), lbs(c.lim) + ' lb')}`;
}
export const feetIn = (x) => { const a = Math.round(x * 4) / 4, f = Math.floor(a / 12 + 1e-9), i = a - f * 12; return f && i ? `${f} ft ${num(i)} in` : f ? `${f} ft` : `${num(i)} in`; };
// what carries it, and what it carries, in a sentence each
// its lowest point above the floor, with what is put round it
export const lowest = (l) => { const O = l.el.out; return !O ? l.bot : O.k === 'wrap' ? l.bot - O.t : Math.min(l.bot, l.top + Math.min(...O.pts.map((p) => p[1]))); };
export function tellOf(s, id) {
  const f = frameOf(s), out = []; if (s.columns?.[id]) { const L = [...new Set(f.lines.filter((l) => holds(l.el) && l.props.some((p) => p.id === id)).map((l) => nameOf(s, l.id)))]; return [L.length ? `Holds ${list(L)}` : 'Holds nothing yet']; }
  const L = f.of(id); if (!L.length) return []; const l = L[0], el = l.el; if (el.role === 'lintel') { out.push(`Over ${s.doors?.[el.of] ? 'a door' : 'a window'}, resting ${num(l.seat[0])} in on the wall at each side`); } else out.push(l.ends.map((q, e) => { const w = endWord(l, e); return q.over ? `${w} end runs ${feetIn(q.over)} past its support` : q.p ? `${w} end ${q.p.how === 'hung' ? 'hangs on' : 'rests on'} ${q.p.k === 'wall' || q.p.k === 'lintel' ? (q.p.k === 'lintel' ? nameOf(s, q.p.id) : 'a wall') : nameOf(s, q.p.id)}` : `nothing under the ${w} end`; }).join(', ').replace(/^./, (c) => c.toUpperCase()));
  const R = [...new Set(f.lines.filter((g) => holds(g.el) && g.id !== id && g.props.some((p) => p.id === id)).map((g) => nameOf(s, g.id)))]; if (R.length) out.push(`Carries ${list(R)}`); if (el.role !== 'lintel') out.push(`${feetIn(Math.min(...L.map((q) => lowest(q))))} clear under it`); return out;
}
const list = (L) => (L.length < 2 ? L[0] || '' : `${L.slice(0, -1).join(', ')} and ${L.at(-1)}`);
// of the shear a wood beam holds, how much counts against twist (Wood Handbook, chapter 5)
const TWISTWOOD = RULES.bentBeam.value;
// The hardest worked of the ways it could give way. Sag is left out: a beam that sags too much still stands
const STRONG = ['bend', 'shear', 'twist', 'tip', 'crush', 'press', 'hang'];
export const strongest = (r) => r.checks.filter((c) => STRONG.includes(c.k)).reduce((m, c) => (!m || c.use > m.use ? c : m), null);
// the least deep one of the same kind that would carry it: a section, or null. Offered, never put in by itself
// (a hanger, bolts and a tie do not get stronger with the beam: for those alone nothing is offered)
export const larger = (r) => !!r?.checks?.some((c) => c.use > 1 && c.k !== 'hang' && c.k !== 'lift');
// how full it is, in words: what is not tied down at all has no share of a limit
export const howFull = (c) => (c.k === 'lift' && !c.lim ? 'Not tied' : pct(c.use));
export function enough(s, id, o = {}) {
  const el = memberOf(s, id); if (!el || !holds(el)) return null; const sec = el.sec, col = !!s.columns?.[id], fits = (q) => { const t = { ...s, [col ? 'columns' : 'beams']: { ...(col ? s.columns : s.beams), [id]: { ...el, sec: q } } }, r = workOut(t, o).of(id); return r && !r.say && r.checks.length && r.checks.every((c) => c.use <= 1 || c.k === 'hang' || c.k === 'lift'); };
  const opts = sec.mat === 'steel' ? steelSteps(sec.name).map((q) => ({ ...sec, name: q.name })) : (SIZES[sec.mat]?.d || []).map((d) => ({ ...sec, d })); for (const q of opts) if (depthOf(q) > depthOf(sec) - 1e-6 && !secSay(q) && fits(q)) return q; if (sec.mat === 'built' || sec.mat === 'lvl') for (let n = (sec.n || 1) + 1; n <= 4; n++) for (const d of SIZES[sec.mat].d) if (fits({ ...sec, n, d })) return { ...sec, n, d }; return null;
}
// ---------- the whole building ----------
// levels: their states from the ground up. What stands on a level comes down on the one below: [the result of each level]
export function workAll(levels, times = 1, rise = null) { const out = Array(levels.length), air = placeOf(levels, rise); let above = null; for (let i = levels.length - 1; i >= 0; i--) out[i] = above = workOut(levels[i], { above, times, air, lowest: i === 0 }); return out; }
// what reaches its limit first in all of it: { level, id, times, k } or null
export function firstOf(levels, most = 40, rise = null) {
  const at = (t) => { let b = null; workAll(levels, t, rise).forEach((w, level) => { for (const r of w.all) { const c = r.checks?.length && strongest(r); if (c && (!b || c.use > b.use)) b = { level, id: r.id, use: c.use, k: c.k }; } }); return b; }, z = at(0); if (z?.use >= 1) return { ...z, times: 0 }; if (!(at(most)?.use >= 1)) return null; let lo = 0, hi = most; for (let i = 0; i < 14; i++) { const m = (lo + hi) / 2; if (at(m).use >= 1) hi = m; else lo = m; } return { ...at(hi), times: hi };
}
export { placeOf, secName, bends, gradeOf, isWood, STEEL, propsOf };
