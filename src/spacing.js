// spacing.js: equal spacing (2026-12-17).
//
// spacingSnap: while a piece of furniture is dragged, it lines up its gaps with what is around it in the same row,
// the way Figma does: it centres itself between its two neighbours (equal gaps either side), or makes its gap to a
// neighbour equal to a gap already in the row. Neighbours are other pieces and the faces of square walls. Furniture
// sits on whole 6 in cells, so when an exact centre falls between cells the gaps differ by 6 in and the mark says so.
//
// distributeOp: three or more selected things (furniture, walls) get equal gaps between them along the direction they
// are spread out in; the first and the last stay where they are.
import { isCurved } from './curve.js';
import { place } from './catalog.js';
import { centerline, wallT, CELL_IN, floorOf } from './walls.js';
import { bounds, moveOp, standing } from './edit.js';
import { fmtIn } from './units.js';

const overlap = (a0, a1, b0, b1) => Math.min(a1, b1) - Math.max(a0, b0);

// everything a piece can space itself against: other pieces' footprints and square walls (by their faces)
function obstacles(s, A, skip) {
  const out = [];
  for (const p of A.furn) if (p.f.id !== skip && !p.f.hide) { const R = standing(p); out.push({ x: R.x, y: R.y, w: R.w, h: R.h, kind: 'furn' }); }
  for (const w of Object.values(floorOf(s).walls)) {
    if (isCurved(w)) continue; const t = wallT(w) / 2;
    if (w.x1 === w.x2) out.push({ x: w.x1 - t, y: Math.min(w.y1, w.y2), w: 2 * t, h: Math.abs(w.y2 - w.y1), kind: 'wall' });
    else if (w.y1 === w.y2) out.push({ x: Math.min(w.x1, w.x2), y: w.y1 - t, w: Math.abs(w.x2 - w.x1), h: 2 * t, kind: 'wall' });
  }
  return out;
}

// one axis: ax 'x' or 'y'. M = the moving footprint at the proposed place. Returns { d (cells to shift), marks } or null.
function axisSnap(M, obs, ax, tol) {
  const P = ax === 'x' ? { lo: 'x', len: 'w', clo: 'y', clen: 'h' } : { lo: 'y', len: 'h', clo: 'x', clen: 'w' };
  const lo = (r) => r[P.lo], hi = (r) => r[P.lo] + r[P.len];
  const row = obs.filter((o) => overlap(M[P.clo], M[P.clo] + M[P.clen], o[P.clo], o[P.clo] + o[P.clen]) > 0.01);
  const mid = lo(M) + M[P.len] / 2;
  const left = row.filter((o) => hi(o) <= mid).sort((a, b) => hi(b) - hi(a))[0];
  const right = row.filter((o) => lo(o) >= mid).sort((a, b) => lo(a) - lo(b))[0];
  const cands = [];
  if (left && right) {
    const exact = (hi(left) + lo(right) - M[P.len]) / 2;
    if (exact >= hi(left) && exact + M[P.len] <= lo(right)) cands.push({ at: exact, kind: 'centre' });
  }
  // gaps already in the row (between two pieces, or a piece and a wall), each matched from either side
  const sorted = [...row].sort((a, b) => lo(a) - lo(b)), gaps = [];
  for (let i = 1; i < sorted.length; i++) { const g = lo(sorted[i]) - hi(sorted[i - 1]); if (g > 0.5 && g < 40 && (sorted[i].kind === 'furn' || sorted[i - 1].kind === 'furn')) gaps.push({ g, a: sorted[i - 1], b: sorted[i] }); }
  for (const G of gaps) {
    if (left && G.a !== left) cands.push({ at: hi(left) + G.g, kind: 'gap', G });
    if (right && G.b !== right) cands.push({ at: lo(right) - G.g - M[P.len], kind: 'gap', G });
  }
  let best = null;
  // an exact match (it lands on whole cells) beats a near one; then the nearer; then centring
  const rank = (c) => [Math.abs(c.at - Math.round(c.at)) < 1e-6 ? 0 : 1, c.e, c.kind === 'centre' ? 0 : 1];
  const better = (a, b) => { const ra = rank(a), rb = rank(b); for (let i = 0; i < 3; i++) if (ra[i] !== rb[i]) return ra[i] < rb[i]; return false; };
  for (const c0 of cands) { const r = Math.round(c0.at), c = { ...c0, r, e: Math.abs(r - lo(M)) }; if (c.e <= tol && (!best || better(c, best))) best = c; }
  if (!best) return null;
  const d = best.r - lo(M), Mlo = best.r, Mhi = best.r + M[P.len], cm = M[P.clo] + M[P.clen] / 2;
  const pt = (along, across) => (ax === 'x' ? [along, across] : [across, along]), n = ax === 'x' ? [0, -1] : [-1, 0];
  const mk = (a, b, across, text) => ({ a: pt(a, across), b: pt(b, across), n, text });
  const marks = [];
  if (best.kind === 'centre') {
    const g1 = Mlo - hi(left), g2 = lo(right) - Mhi, same = Math.abs(g1 - g2) < 1e-6;
    marks.push(mk(hi(left), Mlo, cm, fmtIn(g1 * CELL_IN) + (same ? ' =' : '')), mk(Mhi, lo(right), cm, fmtIn(g2 * CELL_IN) + (same ? ' =' : ` · ${fmtIn(Math.abs(g1 - g2) * CELL_IN)} off`)));
  } else {
    const G = best.G, gm = (Math.max(G.a[P.clo], G.b[P.clo]) + Math.min(G.a[P.clo] + G.a[P.clen], G.b[P.clo] + G.b[P.clen])) / 2;
    const mine = left && Math.abs(Mlo - hi(left) - G.g) < 0.51 ? [hi(left), Mlo] : [Mhi, lo(right)], same = Math.abs(mine[1] - mine[0] - G.g) < 1e-6;
    marks.push(mk(mine[0], mine[1], cm, fmtIn((mine[1] - mine[0]) * CELL_IN) + (same ? ' =' : ' ≈')), mk(hi(G.a), lo(G.b), gm, fmtIn(G.g * CELL_IN) + ' ='));
  }
  return { d, marks };
}

// f: the piece, x, y: where the drag puts it (its op coordinates). Returns the snapped x, y and the marks to draw.
export function spacingSnap(s, A, f, x, y, scale) {
  const M = place({ ...f, x, y }).fp, obs = obstacles(s, A, f.id), tol = Math.max(1, Math.round(10 / scale));
  const sx = axisSnap(M, obs, 'x', tol), sy = axisSnap(M, obs, 'y', tol);
  return { x: x + (sx ? sx.d : 0), y: y + (sy ? sy.d : 0), marks: [...(sx ? sx.marks : []), ...(sy ? sy.marks : [])] };
}

// equal gaps between three or more selected things, along the direction they spread; the two ends stay put
export function distributeOp(s, A, ids) {
  const items = [];
  for (const id of ids) {
    if (s.furn[id]) { const p = A.furn.find((q) => q.f.id === id); if (p) { const R = standing(p); items.push({ id, x0: R.x, y0: R.y, x1: R.x + R.w, y1: R.y + R.h }); } }
    else if (s.walls[id] && !isCurved(s.walls[id])) { const b = bounds(s, [id]); items.push({ id, x0: b.x0, y0: b.y0, x1: b.x1, y1: b.y1 }); }
  }
  if (items.length < 3) return { error: 'Select three or more pieces or walls to space them evenly' };
  const c = (it, a) => (a === 'x' ? (it.x0 + it.x1) / 2 : (it.y0 + it.y1) / 2);
  const spread = (a) => Math.max(...items.map((it) => c(it, a))) - Math.min(...items.map((it) => c(it, a)));
  const ax = spread('x') >= spread('y') ? 'x' : 'y', lo = (it) => (ax === 'x' ? it.x0 : it.y0), size = (it) => (ax === 'x' ? it.x1 - it.x0 : it.y1 - it.y0);
  items.sort((a, b) => c(a, ax) - c(b, ax));
  const first = items[0], last = items[items.length - 1], mid = items.slice(1, -1);
  const free = lo(last) - (lo(first) + size(first)) - mid.reduce((a, it) => a + size(it), 0);
  if (free < 0) return { error: 'They overlap along that line: there is no room to space them evenly' };
  const g = free / (items.length - 1), ops = [];
  let at = lo(first) + size(first) + g;
  for (const it of mid) {
    const d = at - lo(it), r = moveOp(s, [it.id], ax === 'x' ? d : 0, ax === 'y' ? d : 0);
    if (!r.error && Math.abs(d) > 1e-6) ops.push(r.op);
    at += size(it) + g;
  }
  if (!ops.length) return { error: 'Already evenly spaced' };
  return { op: { t: 'batch', ops, label: `Spaced ${items.length} items evenly, ${fmtIn(g * CELL_IN)} apart` } };
}
