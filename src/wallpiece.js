// wallpiece.js: something made on a wall (a panel with its niches, grooves and shelves) kept as one piece, to be put on another wall and stretched there (2026-12-27).
// A piece is told as it looks to somebody who stands before it: from the left in inches, up from the floor. So it comes out the same on either side of any wall.
// What is less than `fine` wide or high keeps its size when all is stretched: a groove stays a groove and a shelf as thick as it was. Nothing here touches the page.
import { isSolid } from './form.js';
import { hostOf, riders, coverOf } from './niche.js';
import { winLook } from './edit.js';
import { frame, standing } from './openings.js';
import { CELL_IN } from './walls.js';
import { fitShape } from './rows.js';
import { RULES } from './rules.js';

export const FINE = 6, SHORT = 0.5;      // a piece is made no narrower than half of what it was by itself
const r4 = (v) => Math.round(v * 1e4) / 1e4, back = (o) => o.side === -1;
const flipped = (q) => ({ ...q, ...(q.outs ? { outs: q.outs.map((e) => ({ ...e, l: e.r, r: e.l })) } : {}), ...(q.shape?.k === 'free' ? { shape: { ...q.shape, v: q.shape.v.map((_, i, V) => { const n = V.length, c = V[n - 1 - i], m = V[(2 * n - 2 - i) % n].mid, x = ([a, b]) => [r4(1 - a), b], { mid, ...rest } = c; return { ...rest, p: x(c.p), ...(m ? { mid: x(m) } : {}) }; }) } } : {}) });
export const topOf = (s, o) => { let h = o; for (let i = 0, q; i < 20 && (q = hostOf(s, h)); i++) h = q; return h; };
// what is picked, with all that it lies on and in: { w, h, sill, parts: [{ u, v, w, h, ... }] }, the first being what carries the rest. null: nothing to keep
export function takePiece(s, o) {
  if (!o || !isSolid(o) || !s.walls[o.wall] || s.walls[o.wall].bulge) return null; const H = topOf(s, o), L = frame(s.walls[o.wall]).L * CELL_IN, left = (q) => (back(H) ? L - (q.s + q.width) * CELL_IN : q.s * CELL_IN), u0 = left(H), v0 = H.sill;
  return { w: r4(H.width * CELL_IN), h: r4(H.head - H.sill), sill: r4(H.sill), parts: [H, ...riders(s, H)].map((q) => { const { sill, head, side, ...look } = winLook(q); return { u: r4(left(q) - u0), v: r4(q.sill - v0), w: r4(q.width * CELL_IN), h: r4(q.head - q.sill), ...(back(H) ? flipped(look) : look) }; }) };
}
// one length on a line that is stretched from [a, a + l] to [A, A + l'] : [where it starts, how long it is]
const onto = (x, w, a, l, A, k) => (w < FINE && w < l - 1e-6 ? [A + (x + w / 2 - a) * k - w / 2, w] : [A + (x - a) * k, w * k]);
// the edits that put it on a wall: from the left at `at`, w wide, on the side one looks at. top: the height of the wall there
export function layPiece(s, P, { wall, side, at, w = P.w, top = Infinity }, id) {
  const L = frame(s.walls[wall]).L * CELL_IN, k = w / P.w, sill = Math.max(0, Math.min(P.sill, top - P.h)), h = Math.min(P.h, top - sill), kv = h / P.h;
  return P.parts.map((q, i) => { const { u, v, w: qw, h: qh, ...look } = structuredClone(q), [x, x1] = onto(u, qw, 0, P.w, at, k), [z, z1] = onto(v, qh, 0, P.h, sill, kv), sh = fitShape(look.shape, qw, x1); return { t: 'addWin', id: id(i), wall, s: r4((side === -1 ? L - x - x1 : x) / CELL_IN), width: r4(x1 / CELL_IN), sill: r4(z), head: r4(z + z1), ...(side === -1 ? flipped(look) : look), ...(sh ? { shape: sh } : {}), side }; });
}
// where there is room for it on a wall: the free stretch it fits best, [from, to] in inches from the left. span: the part of the wall one looks at
export function roomFor(s, P, { wall, side, spans, top = Infinity }) {
  const L = frame(s.walls[wall]).L * CELL_IN, sill = Math.max(0, Math.min(P.sill, top - P.h)), z = [sill, sill + Math.min(P.h, top - sill)], seen = ([a, b]) => (side === -1 ? [L - b, L - a] : [a, b]);
  const board = (q) => (isSolid(q) || q.make?.trim === false ? 0 : q.make?.trim?.w ?? RULES.casing.value), wider = (q, [a, b, c, d]) => ((m) => [a - m, b - m, c + m, d + m])(board(q));      // the boards round a door or a window stay in sight
  const inWay = [...standing(s, wall).map(([a, b]) => [a * CELL_IN, -Infinity, b * CELL_IN, Infinity]), ...Object.values(s.wins).filter((q) => q.wall === wall && q.s != null && (!isSolid(q) || (q.side === -1 ? -1 : 1) === side)).map((q) => wider(q, coverOf(q))), ...Object.values(s.doors).filter((q) => q.wall === wall && q.s != null).map((q) => wider(q, [q.s * CELL_IN, 0, (q.s + q.width) * CELL_IN, q.head ?? 80]))].filter((c) => c[1] < z[1] - 0.01 && c[3] > z[0] + 0.01).map((c) => seen([c[0], c[2]])).sort((a, b) => a[0] - b[0]);
  const free = []; for (const [a, b] of spans.map(seen)) { let x = a; for (const [p, q] of inWay) { if (p > x && p < b + 0.01) free.push([x, Math.min(p, b)]); x = Math.max(x, q); } if (x < b) free.push([x, b]); }
  return free.filter((f) => f[1] - f[0] > 1).reduce((m, f) => (!m || Math.min(f[1] - f[0], P.w) > Math.min(m[1] - m[0], P.w) + 0.01 || (f[1] - f[0] > m[1] - m[0] && m[1] - m[0] < P.w) ? f : m), null);
}
// A panel or a niche that gets another size takes what is in it along, stretched the same way. null: nothing is in it, or it is only moved another way
export function stretched(s, op) {
  const o = op?.t === 'setWin' && s.wins[op.id]; if (!o || o.row || !isSolid(o) || !['s', 'width', 'sill', 'head'].some((k) => op.set[k] != null && Math.abs(op.set[k] - o[k]) > 1e-6)) return null; const R = riders(s, o); if (!R.length) return null;
  const n = { ...o, ...op.set }, ku = n.width / o.width, kv = (n.head - n.sill) / (o.head - o.sill), rows = [...new Set(R.map((q) => q.row).filter((id) => s.rows?.[id] && Object.values(s.wins).every((q) => q.row !== id || R.includes(q))))], F = FINE / CELL_IN;
  const along = (x, w) => (w < F && w < o.width ? [n.s + (x + w / 2 - o.s) * ku - w / 2, w] : [n.s + (x - o.s) * ku, w * ku]), up = (q) => { const [z, h] = onto(q.sill, q.head - q.sill, o.sill, o.head - o.sill, n.sill, kv); return { sill: r4(z), head: r4(z + h) }; }, L = frame(s.walls[o.wall]).L;
  const ops = [op, ...rows.map((id) => { const r = s.rows[id], a = r.a, b = L - r.b, w = r.width; return { t: 'setRow', id, set: { a: r4(n.s + (a - o.s) * ku), b: r4(L - (n.s + (b - o.s) * ku)), ...(w < F ? {} : { width: r4(w * ku) }), ...up(r) } }; }), ...R.filter((q) => !rows.includes(q.row)).map((q) => { const [x, w] = along(q.s, q.width), sh = fitShape(q.shape, q.width, w); return { t: 'setWin', id: q.id, set: { s: r4(x), width: r4(w), ...up(q), ...(sh ? { shape: sh } : {}) } }; })];
  return { t: 'batch', ops, label: op.label };
}

// ---------- kept in the drawing (2026-12-28) ----------
//   project.pieces = { id: { name, w, h, sill, parts } }
// Like its materials (materials.js) they belong to the whole building, go wherever the drawing goes, and change only through a step of the open level,
//   { t: 'setPiece', set: { id: { field: value or null } }, was: { the same fields as they were }, shelf? }, alone or inside a batch.
// shelf: the list in this browser (studio/pieces.js) goes along with the step, and back with undo. A piece brought in from that list says nothing of it.
const ID = /^[a-z0-9][a-z0-9_-]*$/i, same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
export const NONE = { name: null, w: null, h: null, sill: null, parts: null };
/** Can it be drawn and put on a wall? A drawing may come from anywhere, so this is asked before anything is done with it. */
export const sound = (p) => !!p && [p.w, p.h].every((v) => Number.isFinite(v) && v > 0) && Number.isFinite(p.sill) && Array.isArray(p.parts) && p.parts.length > 0 && p.parts.length <= 400 && p.parts.every((q) => q && [q.u, q.v].every(Number.isFinite) && [q.w, q.h].every((v) => Number.isFinite(v) && v > 0) && isSolid(q));
/** The ones in a drawing, the newest first. */
export const piecesIn = (M) => Object.entries(M || {}).filter(([id, p]) => ID.test(id) && sound(p)).map(([id, p]) => ({ ...p, id, name: String(p.name || 'A piece').slice(0, 40) })).reverse();
/** The step that gives a piece these fields; null when they are what it has. */
export function pieceStep(M, id, set, label, shelf = false) {
  const m = M?.[id] || {}, to = {}, was = {}; for (const [k, v] of Object.entries(set)) if (k in NONE && !same(m[k], v)) { to[k] = v ?? null; was[k] = m[k] ?? null; }
  return Object.keys(to).length ? { t: 'setPiece', set: { [id]: to }, was: { [id]: was }, ...(shelf ? { shelf: true } : {}), label } : null;
}
export const pieceSteps = (op) => (op?.t === 'setPiece' ? [op] : op?.t === 'batch' ? (op.ops || []).flatMap(pieceSteps) : []);
// From what a step says (undo: was, redo: set). One that was changed since, from another level, is left as it is; the answer is how many fields
export function putPieces(p, to, from) {
  let kept = 0; const M = (p.pieces ||= {});
  for (const [id, v] of Object.entries(to || {})) { if (!ID.test(id)) continue; const m = Object.hasOwn(M, id) ? M[id] : (M[id] = {}); for (const [k, x] of Object.entries(v)) if (!same(m[k], from?.[id]?.[k])) kept++; else if (x == null) delete m[k]; else m[k] = x; if (!Object.keys(m).length) delete M[id]; }
  if (!Object.keys(M).length) delete p.pieces; return kept;
}
