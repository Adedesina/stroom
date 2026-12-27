// rows.js: openings spread along a wall by one rule (2026-12-20). The sums are in distribute.js; this keeps the rule with its openings.
//
// Row: { id, wall, a, b, n, width, ends, sill, head, shape, fill, glaze, lock, gap, own }
//   a, b   where the run starts and stops: cells in from the wall's two ends (below 0 reaches past the end, to an outside corner)
//   width  cells, as on every opening · ends 'half' | 'full' | 'none': the two end gaps against the gaps between
//   lock   what is kept when the wall changes length: { n, width, gap }. Two of them, and the third gives way. Not set: n and width
//   gap    the clear gap to keep (cells), when gap is locked
//   between  so many in each clear space between the columns and walls that stand there (openings.js, bays), instead of one even spacing.
//          A space too narrow for them is left empty. n, ends, lock and gap then say nothing
//   at     [middle, ...]: chosen places, cells from the wall's start, first to last, instead of a rule. They stay where they are in the room when the wall or a
//          column changes (model.js, pinOpenings); what then runs into something is told, not moved. ends, lock, gap and between then say nothing
//   place  { index: [x, y, s, column before, column after, which one in the space] }, between only: where each one stands, so that it keeps its number (and what is its own) when a column comes or goes
//   nums   the number of each opening along the wall, first to last, even spacing only. Not set: 0, 1, 2 ... (as in every file before 2026-12-20)
//   names  { index: id }: an opening that was there before the row and became part of it keeps its own id, and one that came to the row later has a new id of its own
//          (freshIds, 2026-12-21). The others are row id-index
//   door   the door every opening of the row has: a row made by repeating an entrance (2026-12-21). Not set: a door belongs to the one it was put in (own)
//   own    { index: { width, sill, head, shape, fill, glaze, ds, gone } }: what one opening has of its own. ds: cells off its place
// The openings themselves are ordinary ones in state.wins, each with row and i. Nothing here knows Sediment, or arches.
//   up     { id, k, m, z0, z1 }: it is one of m rows, one over the other, that share what up.id names: a pattern (2026-12-26), as in a wall of blocks. k: which one, from the lowest;
//          z0, z1: the band they share out evenly, in inches. Each stays an ordinary row, so one hole can still be changed or closed by itself; the editor changes them together
import { frame, bays, standing, openingGeom, doorIn } from './openings.js';
import { arrange, options, ENDS } from './distribute.js';

const LOOK = ['sill', 'head', 'shape', 'fill', 'glaze', 'door', 'deep', 'outs', 'frame', 'side', 'make', 'look', 'into'], r6 = (v) => Math.round(v * 1e6) / 1e6, EPS = 1e-6;
export const locksOf = (r) => r.lock || { n: true, width: true };
// the rows of one pattern, lowest first, and where row k of it stands for holes h inches high
export const patternOf = (s, id) => (id ? Object.values(s.rows || {}).filter((r) => r.up?.id === id).sort((a, b) => a.up.k - b.up.k) : []);
export const tierAt = ({ k, m, z0, z1 }, h) => { const p = (z1 - z0) / m, sill = r6(z0 + p * k + (p - h) / 2); return { sill, head: r6(sill + h) }; };
export const runOf = (r, L) => L - r.a - r.b;
// a semicircle stays one when its width changes: the rise goes with it, the crown stays where it is
export const fitShape = (shape, w0, w1) => (shape?.k === 'arch' && Math.abs(shape.rise - w0 * 3) < 0.05 ? { ...shape, rise: r6(w1 * 3) } : shape);

// Where everything goes on a wall L cells long: { n, width, gap, end, at } or { clash: { why, need, have } }, lengths in cells
export function solveRow(r, L, spaces = []) {
  if (r.at) return { n: r.at.length, width: r.width, at: r.at.map((m) => m - r.width / 2 - r.a) };
  if (r.between) {
    const at = [], key = []; let empty = 0; for (const [a, b, p, n] of spaces) { const q = arrange({ length: b - a, width: r.width, n: r.between }); if (q) { at.push(...q.at.map((x) => a + x - r.a)); key.push(...q.at.map((_, i) => [p, n, i])); } else empty++; }
    return at.length ? { n: at.length, width: r.width, at, key, empty } : { clash: { why: 'between', need: r.width * r.between, have: Math.max(0, ...spaces.map(([a, b]) => b - a)) } };
  }
  const length = runOf(r, L), k = locksOf(r), ends = r.ends || 'half', g = r.gap ?? 0, out = (n, width, gap) => { const end = (length - n * width - (n - 1) * gap) / 2; return { n, width, gap, end, at: Array.from({ length: n }, (_, i) => end + i * (width + gap)) }; };
  if (k.gap && k.width && !k.n) { const n = Math.floor((length + g - g * ENDS[ends] + EPS) / (r.width + g)); return n >= 1 ? out(n, r.width, g) : { clash: { why: 'gap', need: r.width + g * ENDS[ends], have: length } }; }
  if (k.gap && k.n && !k.width) { const w = (length - g * (r.n - 1 + ENDS[ends])) / r.n; return w > 1 ? { ...out(r.n, w, g), end: (g * ENDS[ends]) / 2 } : { clash: { why: 'gap', need: r.n + g * (r.n - 1 + ENDS[ends]), have: length } }; }
  if (k.gap && k.n && k.width) { const need = r.n * r.width + g * (r.n - 1 + ENDS[ends]); return Math.abs(need - length) < 0.01 ? out(r.n, r.width, g) : { clash: { why: 'all', need, have: length } }; }
  return arrange({ length, width: r.width, n: r.n, ends }) || { clash: { why: 'width', need: r.n * r.width, have: length } };
}
// every number of openings that fits, with its gap: what the editor shows as small pictures
export const rowOptions = (r, L) => options({ length: runOf(r, L), width: r.width, ends: r.ends || 'half' });

// Which number each opening of a 'between' row has. As many as before: the same ones, in order. More or fewer: each keeps the number of the one
// in the same space, known by the columns either side of it, then by where it stood; a new one gets a new number. Back to even spacing: numbered from the start again, each with what was its own.
function numbers(r, F, a) {
  const mid = a.at.map((x, k) => { const u = r.a + x + a.width / 2; return [...F.at(u).p.map(r6), r6(u), ...(a.key?.[k] || [])]; }), old = Object.entries(r.place || {}).map(([i, p]) => [+i, p]).sort((p, q) => p[1][2] - q[1][2]);
  if (!r.between) { if (r.place) { if (r.own) { const own = {}; old.forEach(([i], k) => { if (r.own[i]) own[k] = r.own[i]; }); r.own = own; } delete r.place; } if (!r.nums) return mid.map((_, i) => i); let next = Math.max(-1, ...r.nums, ...Object.keys(r.own || {}).map(Number)) + 1; while (r.nums.length < mid.length) r.nums.push(next++); return r.nums.slice(0, mid.length); }
  const got = new Array(mid.length).fill(null);
  if (old.length === mid.length) old.forEach(([i], k) => (got[k] = i));
  else {
    // pairs in order, as many as can be kept, and of those the pairing with most columns in common, then the one that moves least: one opening never takes the place of its neighbour's
    const n = old.length, m = mid.length, best = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(null)); best[n].fill([0, 0, 0, 0]); for (const row of best) row[m] = [0, 0, 0, 0];
    const more = (p, q) => p[0] - q[0] || p[1] - q[1] || q[2] - p[2], same = (p, q) => (p[5] !== q[5] ? 0 : (p[3] && p[3] === q[3] ? 1 : 0) + (p[4] && p[4] === q[4] ? 1 : 0));
    for (let x = n - 1; x >= 0; x--) for (let k = m - 1; k >= 0; k--) {
      const c = same(old[x][1], mid[k]), d = Math.hypot(old[x][1][0] - mid[k][0], old[x][1][1] - mid[k][1]), a1 = best[x + 1][k], a2 = best[x][k + 1], z = best[x + 1][k + 1]; let b = more(a1, a2) >= 0 ? [a1[0], a1[1], a1[2], 1] : [a2[0], a2[1], a2[2], 2];
      const t = [z[0] + 1, z[1] + c, z[2] + d, 3]; if ((d < a.width || c === 2) && more(t, b) >= 0) b = t; best[x][k] = b;
    }
    for (let x = 0, k = 0; x < n && k < m;) { const s = best[x][k][3]; if (s === 3) got[k++] = old[x++][0]; else if (s === 1) x++; else k++; }
    let next = Math.max(-1, ...old.map(([i]) => i), ...Object.keys(r.own || {}).map(Number)) + 1; got.forEach((i, k) => { if (i == null) got[k] = next++; });
    for (const i of Object.keys(r.own || {})) if (!got.includes(+i)) delete r.own[i];
  }
  r.place = Object.fromEntries(got.map((i, k) => [i, mid[k]])); return got;
}
// A row that is `like` another has its size and its make from it: how wide, how high, what shape, what of. How many, and where along its wall, are its own (bay.js, 2026-12-25)
const SAME = ['width', ...LOOK];
const rootOf = (s, r) => { const seen = new Set(); while (r?.like && s.rows[r.like] && !seen.has(r.id)) { seen.add(r.id); r = s.rows[r.like]; } return r; };
// an edit to such a row: what is shared goes to the one it is like, the rest stays with it. [[id, set], ...]
export function shareSet(s, id, set) { const r = s.rows?.[id]; if (!r?.like || !s.rows[r.like]) return [[id, set]]; const a = {}, b = {}; for (const k in set) (SAME.includes(k) ? a : b)[k] = set[k]; return [[rootOf(s, r).id, a], [id, b]].filter(([, q]) => Object.keys(q).length); }
function settleLike(s) {
  for (const r of Object.values(s.rows)) { if (!r.like) continue; const q = rootOf(s, r), lost = !s.walls[s.rows[r.like]?.wall];
    if (lost || q === r || q.like) { const heirs = Object.values(s.rows).filter((x) => x !== r && x.like === r.like && s.walls[x.wall]); delete r.like; for (const x of heirs) x.like = r.id; continue; }      // the one it was like is gone: the first of the others takes its place, as it was
    r.like = q.id; for (const k of SAME) if (q[k] != null) r[k] = structuredClone(q[k]); else delete r[k]; }
}
export function settleRows(s) {
  settleLike(s);
  for (const r of Object.values(s.rows)) {
    const w = s.walls[r.wall]; if (!w) { dropRow(s, r.id, true); continue; }
    const a = solveRow(r, frame(w).L, r.between ? bays(s, r.wall) : []); if (a.clash) continue;      // it can't be kept: the openings stay where they were, and the editor says why
    const num = numbers(r, frame(w), a);
    for (const o of Object.values(s.wins)) if (o.row === r.id && !num.includes(o.i)) delete s.wins[o.id];
    for (const [k, i] of num.entries()) {
      const id = r.names?.[i] ?? `${r.id}-${i}`, own = r.own?.[i] || {}, was = s.wins[id]; if (own.gone) { if (was?.row === r.id) delete s.wins[id]; continue; }
      const width = own.width ?? a.width, o = { id, wall: r.wall, s: r6(r.a + a.at[k] + (a.width - width) / 2 + (own.ds || 0)), width: r6(width), row: r.id, i };
      for (const k of LOOK) { const v = own[k] !== undefined ? own[k] : r[k]; if (v != null) o[k] = structuredClone(v); }
      if (o.shape && own.shape === undefined) o.shape = fitShape(o.shape, r.width, width);
      for (const q of ['lock', 'hide']) if (was?.[q]) o[q] = was[q];
      s.wins[id] = o;
    }
  }
  if (!Object.keys(s.rows).length) delete s.rows;
}
// ---- another arrangement, and nothing that belongs to an opening lost ----
// Which opening becomes which is worked out here, once, when the arrangement is picked, and goes into the edit itself (place, nums): a file replays as it
// was made, and files from before replay as they always did. An entrance goes to the opening nearest to it, in the same space where columns divide the
// wall. Where that is not one clear answer nothing is worked out and the reason comes back: { say }.
const TIE = 1 / 6 + EPS, spaceOf = (B, u) => B.findIndex(([a, b]) => u > a + EPS && u < b - EPS);
export const NONE = 'an entrance would be left with no opening', TWO = 'it is not clear which opening an entrance should go to', WAY = 'Move the entrance or take its door out first.';
export const refusal = (why) => `Not changed: ${why}. ${WAY}`;
// A row of entrances (r.door) is another matter: every opening it has is one, so none can be left without. There the pairing alone decides, by w: one that was
// changed by itself is never dropped, the one that was repeated rather than a copy of it.
// was: the openings there are, [{ i, u (middle, cells), door, w }]; r: the rule they go to. Gives the number of each new opening, first to last
function carry(s, was, r, back = false, lone = false) {      // back: an opening that comes back takes the first number that is missing, as in every evenly spaced row. lone: an entrance on its own that is repeated: where it goes itself has to be clear
  const F = frame(s.walls[r.wall]), B = bays(s, r.wall), a = solveRow(r, F.L, r.between ? B : []); if (a.clash) return { clash: a.clash };
  const at = a.at.map((x) => r.a + x + a.width / 2), old = [...was].sort((p, q) => p.u - q.u), home = at.map((u) => spaceOf(B, u)), want = new Map();
  const may = (o, k) => { if (!r.between) return true; const h = spaceOf(B, o.u); return h >= 0 ? home[k] === h : Math.abs(at[k] - o.u) < a.width; };      // one that stands on a column may go to either side of it
  const all = !!r.door && !lone, n = old.length, m = at.length, sure = (o) => all && o.w >= SURE, worth = (o) => (all ? (o.w >= SURE ? n * 2 + 1 : o.w) : o.door ? n + 1 : 1);
  if (!all) for (const o of old) if (o.door) {
    const c = at.map((u, k) => [Math.abs(u - o.u), k]).filter(([, k]) => may(o, k)).sort((p, q) => p[0] - q[0]);
    if (!c.length) return { say: refusal(NONE) }; if (c.length > 1 && c[1][0] - c[0][0] < TIE) return { say: refusal(TWO) };
    if ([...want.values()].includes(c[0][1])) return { say: refusal(at.length < old.length ? NONE : TWO) }; want.set(o, c[0][1]);
  }
  // the others in order, as many as can be kept, and of those pairings the one that moves least; none takes an entrance's place
  const taken = new Set(want.values()), best = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(null)); for (const row of best) row[m] = [0, 0]; best[n].fill([0, 0]);
  const more = (p, q) => p[0] - q[0] || q[1] - p[1];
  for (let x = n - 1; x >= 0; x--) for (let k = m - 1; k >= 0; k--) {
    const o = old[x], a1 = best[x + 1][k], a2 = best[x][k + 1], z = best[x + 1][k + 1]; let b = more(a1, a2) >= 0 ? [a1[0], a1[1], 1] : [a2[0], a2[1], 2];
    if (!all && o.door ? want.get(o) === k : !taken.has(k) && may(o, k)) { const t = [z[0] + worth(o), z[1] + Math.abs(at[k] - o.u), 3]; if (more(t, b) >= 0) b = t; } best[x][k] = b;
  }
  const got = new Array(m).fill(null); for (let x = 0, k = 0; x < n && k < m;) { const q = best[x][k][2]; if (q === 3) got[k++] = old[x++].i; else if (q === 1) x++; else k++; }
  if (old.some((o) => sure(o) && !got.includes(o.i))) return { say: refusal(NONE) };
  let next = Math.max(-1, ...old.map((o) => o.i), ...Object.keys(r.own || {}).map(Number)) + 1; const free = back ? Array.from({ length: next }, (_, i) => i).filter((i) => !got.includes(i)) : []; got.forEach((i, k) => { if (i == null) got[k] = free.shift() ?? next++; });
  return { nums: got, place: Object.fromEntries(got.map((i, k) => { const u = at[k]; return [i, [...F.at(u).p.map(r6), r6(u), ...(a.key?.[k] || [])]]; })) };
}
const told = (r, c) => (r.between ? { place: c.place, nums: null } : { place: null, nums: c.nums.every((i, k) => i === k) ? null : c.nums });
// In a row of entrances: does this one have something of its own (a door turned or sized by itself, a place, a width)?
const SURE = 9, edited = (r, i) => { const v = r.own?.[i]; return !!v && !v.gone && Object.keys(v).length > 0; };
const shared = (s, o) => !!(o.row && s.rows?.[o.row]?.door && !edited(s.rows[o.row], o.i));
const weight = (r, i, door) => (r.own?.[i]?.gone ? 0.5 : door && edited(r, i) ? SURE : r.names?.[i] && +i === 0 ? 1.5 : 1);      // 0: the one that was repeated
// The openings of a row as the rule sets them, with what stands there: also the numbers whose opening was taken away, so that it stays away
function slots(s, r) { return r.door ? stood(s, r).map((x) => ({ ...x, w: weight(r, x.i, x.door) })) : stood(s, r); }
function stood(s, r) {
  const W = Object.values(s.wins).filter((o) => o.row === r.id), door = (i) => W.some((o) => o.i === i && o.door), F = frame(s.walls[r.wall]);
  const a = solveRow(r, F.L, r.between ? bays(s, r.wall) : []); if (a.clash) return W.map((o) => ({ i: o.i, u: o.s + o.width / 2 - (r.own?.[o.i]?.ds || 0), door: !!o.door }));
  if (r.between) return Object.entries(r.place || {}).map(([i, p]) => ({ i: +i, u: p[2], door: door(+i) }));
  return a.at.map((x, k) => ({ i: r.nums?.[k] ?? k, u: r.a + x + a.width / 2, door: door(r.nums?.[k] ?? k) }));
}
// setRow to another arrangement: { set } with the numbers in it, or { say }. From even to even a row without an entrance is numbered from the first, as it
// always was. An entrance goes to the nearest opening there too; where that is not one clear answer it keeps its number, and the edit is asked about (upset)
// An opening that was not standing is a new one: a number no opening of the row has had, so nothing left over from one that was taken away, and an id of its own
export function rearranged(s, id, set) {
  const c = paired(s, id, set), r = s.rows[id]; if (c.say) return c;
  const q = structuredClone({ ...r, ...c.set }); for (const k in c.set) if (c.set[k] === null) delete q[k];
  const t = { ...s, rows: { [id]: q }, wins: { ...s.wins } }; settleRows(t); if (!t.rows?.[id]) return c;
  const there = new Set(slots(s, r).map((o) => o.i)), now = slots(t, q).map((o) => o.i), used = [...there, ...now, ...Object.keys(r.own || {}).map(Number), ...Object.keys(r.names || {}).map(Number)];
  const to = new Map(); let next = Math.max(-1, ...used) + 1; for (const i of now) if (!there.has(i)) to.set(i, next++); if (!to.size) return c;
  const m = (i) => to.get(+i) ?? +i, names = Object.fromEntries([...Object.entries(r.names || {}).filter(([i]) => now.includes(+i) && !to.has(+i)), ...[...to.values()].map((i) => [i, newId()])]);
  return { set: { ...c.set, names, ...(q.place ? { place: Object.fromEntries(Object.entries(q.place).map(([i, p]) => [m(i), p])) } : { nums: now.map(m) }) } };
}
const newId = () => 'n' + Math.random().toString(36).slice(2, 8);
// A row also gets openings back by itself, when its wall gets longer or a column goes. a: the state now; b: as the edit would leave it. The edits that give each opening
// that was not there an id of its own, to go into the same step: what pointed at one that was taken away (a group, an id in an IFC file) never finds another in its place.
// Written into the plan's own history, so it replays the same everywhere, and a plan from before replays as it did
export function freshIds(a, b) {
  const out = [];
  for (const r of Object.values(b.rows || {})) {
    const was = a.rows?.[r.id]; if (!was) continue;
    const W = Object.values(b.wins).filter((o) => o.row === r.id), come = W.filter((o) => !a.wins[o.id] && (o.id === `${r.id}-${o.i}` || was.names?.[o.i] === o.id)); if (!come.length) continue;
    const stay = Object.entries(r.names || {}).filter(([i]) => r.own?.[i]?.gone || W.some((o) => o.i === +i));
    out.push({ t: 'setRow', id: r.id, set: { names: Object.fromEntries([...stay, ...come.map((o) => [o.i, newId()])]) } });
  }
  return out;
}
function paired(s, id, set) {
  const r = s.rows[id], to = { ...r, ...set }; for (const k in set) if (set[k] === null) delete to[k];
  const was = slots(s, r), even = !r.between && !to.between && !r.at && !to.at && set.a == null && set.b == null;      // chosen places, or another stretch of the wall: each entrance to the opening nearest to it
  if (even && !was.some((o) => o.door)) return { set };
  if (even && !r.door) {
    const a = solveRow(to, frame(s.walls[r.wall]).L); if (!a.clash && was.some((o, k) => o.door && k >= a.n)) return { say: refusal(NONE) };
    // the numbers run on as they always have wherever that leaves every entrance in the opening nearest to it, or start from the first again where that does
    // (and no two change places): so 10, 8 and 10 again is the row it was
    const at = a.clash ? [] : a.at.map((x) => to.a + x + a.width / 2), near = (o, k) => k < at.length && at.every((u, x) => x === k || Math.abs(u - o.u) - Math.abs(at[k] - o.u) >= TIE);
    if (a.clash || was.every((o, k) => !o.door || near(o, k))) return { set };
    if (r.nums && r.nums.every((v, k) => !k || v > r.nums[k - 1]) && was.every((o) => !o.door || near(o, o.i))) return { set: { ...set, nums: null } };
  }
  const c = carry(s, was, to, even); if (even && c.say && !r.door) return { set };
  return c.say ? c : { set: c.clash ? set : { ...set, ...(r.nums && !told(to, c).nums ? { nums: null } : {}), ...told(to, c) } };
}
// One opening on its own becomes a row: it keeps its id and its door. Repeating an entrance repeats its door: the door is the row's, and each opening has one of its
// own from the start (its size and the way it opens can be changed one at a time, see own). { row } or { say }
export function rowFrom(s, o, row) {
  if (o.door) row = { ...row, door: structuredClone(o.door) };
  const c = carry(s, [{ i: 0, u: o.s + o.width / 2, door: !!o.door }], row, false, true); if (c.say) return c; if (c.clash) return { row };
  const q = { ...row, ...told(row, c), names: { 0: o.id } }; for (const k of ['place', 'nums']) if (q[k] === null) delete q[k];
  return { row: q };
}
// The entrances a row lost because it was worked out again, not because anyone took them away
// Not the plain copies of a row of entrances: fewer of those is what was asked for, and the app asks once more before one goes (upset)
export const lostDoors = (a, b) => Object.values(a.wins).filter((o) => o.door && o.row && !shared(a, o) && !b.wins[o.id] && b.rows?.[o.row] && !b.rows[o.row].own?.[o.i]?.gone);

// ---- before an edit is kept: would it take an entrance away, or put it in another opening, without anyone asking for that? ----
// a: the state now; b: the state as the edit would leave it. { lost: [door or opening], moved: [{ o, by (cells) }], slid: the same, gone: [ordinary opening] }, or null. Any edit, whatever
// made it. moved: into another opening. slid: in its own opening, which goes along the wall because of something else (a column, the wall's length)
// smaller: [{ o, by (inches) }], a door that would be drawn smaller than it is because its opening gets too small for it
const named = (op, out = { gone: new Set(), rows: new Map(), own: new Set() }) => {      // what the edit itself says to take away
  if (['setWin', 'setRow', 'addWin', 'addRow'].includes(op.t)) out.own.add(op.id);      // an edit to the opening itself, or to its row
  if (op.t === 'batch') op.ops.forEach((q) => named(q, out));
  else if (['delWin', 'delDoor', 'delWall'].includes(op.t) || (op.t === 'delRow' && !op.keep) || (op.t === 'setWin' && op.set.door === null)) out.gone.add(op.id);
  else if (op.t === 'setRow' && (op.set.own !== undefined || op.set.door === null)) out.rows.set(op.id, op.set.own || {});
  return out;
};
export function upset(a, b, op) {
  const N = named(op), lost = [], moved = [], asked = (o) => N.gone.has(o.id) || N.gone.has(o.wall) || N.gone.has(o.row) || (N.rows.has(o.row) && !N.rows.get(o.row)[o.i]?.door);
  for (const o of Object.values(a.doors)) if (!b.doors[o.id] && !asked(o)) lost.push(o);
  for (const o of Object.values(a.wins)) if (o.door && !asked(o)) { if (!b.wins[o.id]?.door) lost.push(o); else if (!(shared(a, o) && N.own.has(o.row))) { const by = elsewhere(a, b, o); if (by != null) moved.push({ o, by }); } }      // plain copies are spread again by an edit to their own row: how far each goes is drawn, and told after
  const slid = slides(a, b).filter(({ o }) => !N.own.has(o.id) && !N.own.has(b.wins[o.id].row) && !moved.some((m) => m.o === o));
  const gone = without(a, b, N, asked), smaller = shrunk(a, b);
  return lost.length || moved.length || slid.length || gone.length || smaller.length ? { lost, moved, slid, gone, smaller } : null;
}
// Doors keep the size they were given; one that no longer fits is drawn as large as its opening lets it, and that is never done without a word
export function shrunk(a, b) {
  const out = []; for (const o of Object.values(a.wins)) { const q = o.door && b.wins[o.id]; if (!q?.door || q.door.width !== o.door.width || q.door.head !== o.door.head) continue; const x = doorIn(o), y = doorIn(q); if (!x) continue; const by = y ? Math.max((x.width - y.width) * 6, x.head - y.head) : Infinity; if (by > 1 / 16) out.push({ o, by }); }
  return out;
}
// The openings with no entrance that would go. In a row between columns: when it is left with fewer than it had; one that was changed by itself also when
// another comes in elsewhere. An evenly spaced row only gets another number by its own rule or by a number picked for it: that is not asked about.
function without(a, b, N, asked) {
  const out = [], made = {}; for (const o of Object.values(b.wins)) if (!a.wins[o.id]) made[o.row] = (made[o.row] || 0) + 1;
  const off = Object.values(a.wins).filter((o) => !o.door && !b.wins[o.id] && !asked(o)), n = {}; for (const o of off) n[o.row] = (n[o.row] || 0) + 1;
  for (const o of off) {
    const r = o.row && a.rows?.[o.row]; if (!r) { out.push(o); continue; }
    if (b.rows?.[r.id] && (!r.between || N.own.has(r.id))) continue;
    if (n[r.id] > (made[r.id] || 0) || Object.keys(r.own?.[o.i] || {}).length) out.push(o);
  }
  return out;
}
// How far each entrance goes along its wall, from where it stands in the room: [{ o, by (cells), from, to (points) }]. Less than 1/16 in is not a move.
// A wall that goes somewhere whole takes its openings along: that is no move along the wall.
const SEEN = 1 / 96, midOf = (o) => o.s + o.width / 2;
const carried = (F, G) => (u) => (Math.abs(F.L - G.L) < EPS ? u : G.along(F.at(u).p));
export function slides(a, b) {
  const out = [];
  for (const o of Object.values(a.wins)) {
    const q = b.wins[o.id]; if (!o.door || !q?.door || !a.walls[o.wall] || !b.walls[q.wall]) continue;
    const F = frame(a.walls[o.wall]), G = frame(b.walls[q.wall]), from = F.at(midOf(o)).p, to = G.at(midOf(q)).p, by = o.wall === q.wall ? Math.abs(carried(F, G)(midOf(o)) - midOf(q)) : Math.hypot(to[0] - from[0], to[1] - from[1]);
    if (by > SEEN) out.push({ o, by, from, to });
  }
  return out;
}
// The same edit with those entrances kept where they stand: the edits to add to it, or null where that can't be. It can only if each opening is still cut,
// and stands no deeper in a column, another opening or past the wall's end than it did.
export function keepPlaces(a, b, slid) {
  const c = structuredClone(b), ids = new Set();
  for (const { o } of slid) {
    const q = b.wins[o.id], r = c.rows?.[q.row]; if (!r || q.wall !== o.wall) return null;
    const own = ((r.own ||= {})[q.i] ||= {}), ds = r6((own.ds || 0) + carried(frame(a.walls[o.wall]), frame(b.walls[q.wall]))(midOf(o)) - midOf(q)); if (Math.abs(ds) > EPS) own.ds = ds; else delete own.ds; ids.add(r.id);
  }
  if (!ids.size) return null; settleRows(c);
  if (slides(a, c).length || slid.some(({ o }) => !c.wins[o.id] || (cuts(a, o) && !cuts(c, c.wins[o.id])) || inWay(c, c.wins[o.id]) > inWay(a, o) + SEEN)) return null;
  return [...ids].map((id) => ({ t: 'setRow', id, set: { own: c.rows[id].own } }));
}
const cuts = (s, o) => !!openingGeom(s, o, 'window')?.valid;
function inWay(s, o) {      // cells of an opening that something else takes
  const L = frame(s.walls[o.wall]).L, x = [o.s, o.s + o.width], others = [...Object.values(s.wins), ...Object.values(s.doors)].filter((q) => q.wall === o.wall && q.id !== o.id && q.s != null).map((q) => [q.s, q.s + q.width]);
  return [...standing(s, o.wall), ...others, [-1e6, 0], [L, 1e6]].reduce((n, [p, q]) => n + Math.max(0, Math.min(x[1], q) - Math.max(x[0], p)), 0);
}
// How far an entrance goes if it ends up in another opening of its row than the one that stands where it stood; null if it does not. In the same space
// between the same columns, or the same one of as many, it is the same opening, however far the wall or the columns took it.
function elsewhere(a, b, o) {
  const p = a.rows?.[o.row], q = b.rows?.[o.row]; if (!p || !q || !a.walls[p.wall] || !b.walls[q.wall]) return null;
  const P = p.place?.[o.i], Q = q.place?.[o.i]; if (p.between && p.between === q.between && P && Q && [3, 4, 5].every((k) => P[k] === Q[k])) return null;
  const now = slots(b, q); if (!p.between && !q.between && slots(a, p).length === now.length) return null;
  const F = frame(a.walls[p.wall]), G = frame(b.walls[q.wall]), to = carried(F, G), real = (s, x) => { const w = Object.values(s.wins).find((k) => k.row === o.row && k.i === x.i); return w ? { ...x, u: midOf(w) } : x; }, e = real(a, { i: o.i }), all = now.map((x) => real(b, x)), f = all.find((x) => x.i === o.i); if (!f) return null;
  const u = to(e.u), far = Math.abs(f.u - u), S = q.between ? bays(a, p.wall).find(([x, y]) => e.u > x + EPS && e.u < y - EPS) || [e.u - o.width, e.u + o.width] : null, [lo, hi] = S ? [to(S[0]), to(S[1])].sort((x, y) => x - y) : [-Infinity, Infinity];
  const there = (x) => x.u > lo && x.u < hi, stands = new Set(Object.values(b.wins).filter((x) => x.row === o.row).map((x) => x.i));
  return !there(f) || all.some((x) => x !== f && stands.has(x.i) && there(x) && Math.abs(x.u - u) - far < TIE) ? far : null;
}

// One opening of a row is changed by hand: it keeps that as its own, and the others keep to the rule. set null: it is taken away.
export function ownChange(s, id, set) {
  const o = s.wins[id], r = o && o.row && s.rows?.[o.row]; if (!r) return;
  const own = ((r.own ||= {})[o.i] ||= {});
  if (!set || (set.wall && set.wall !== o.wall)) { r.own[o.i] = { gone: true }; if (set) { delete o.row; delete o.i; } return; }      // onto another wall: it leaves the row
  if (set.s != null || set.width != null) { const ds = r6((set.s ?? o.s) + (set.width ?? o.width) / 2 - (o.s + o.width / 2) + (own.ds || 0)); if (Math.abs(ds) > EPS) own.ds = ds; else delete own.ds; }
  if (set.width != null) own.width = set.width;
  for (const k of LOOK) if (set[k] !== undefined) own[k] = structuredClone(set[k]);
}
export function dropRow(s, id, keep) {
  for (const o of Object.values(s.wins)) if (o.row === id) { if (keep) { delete o.row; delete o.i; } else delete s.wins[o.id]; }
  if (s.rows) { delete s.rows[id]; if (!Object.keys(s.rows).length) delete s.rows; }
}
