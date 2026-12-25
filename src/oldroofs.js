// oldroofs.js: drawings made with the first pitched roofs (23 to 25 Dec 2026, never released) held a roof as a rectangle: addRoof, setRoof, delRoof. The Roof tool draws a roof as a shape
// (roofs.js). When such a drawing is opened, its steps are written again as the same steps on shapes, so undo, versions and replay go on as they were.
import { baseState, applyOp } from './model.js';
import { levelList, storeOf } from './levels.js';
import { CELL_IN, centerline } from './walls.js';
import { ROOF_LOOK } from './finish.js';

const START = { kind: 'gable', dir: 'x', pitch: 8, over: 12, rake: 8, thick: 10 }, SIDES = 'nesw', t6 = (v) => Math.round(v * 1e6) / 1e6;
// the sides that slope; the others stand up. A side is an edge of the outline: n 0, e 1, s 2, w 3
const eaves = (r) => (r.kind === 'hip' ? 'nesw' : r.kind === 'shed' ? (SIDES.includes(r.dir) ? r.dir : 's') : r.dir === 'y' ? 'ew' : 'ns');
/** An old roof on a level whose walls are clear inches high, as a shape. on: the walls it stands over. */
export function asShape(r, clear, on) {
  const [x0, y0, x1, y1] = [r.x, r.y, r.x + r.w, r.y + r.d].map((v) => t6(v * CELL_IN)), low = eaves(r), by = Object.fromEntries([...SIDES].flatMap((k, i) => (low.includes(k) ? [] : [[i, null]])));
  return { make: 'extrude', as: 'roof', at: { o: [0, 0, r.plate ?? clear], u: [1, 0, 0], v: [0, 1, 0] }, profile: { pts: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].map((p) => ({ p })) },
    slope: { pitch: r.pitch, over: r.over, rake: r.rake, thick: t6(r.thick * Math.hypot(1, r.pitch / 12)), ...(on.length ? { on } : {}), ...(Object.keys(by).length ? { by } : {}) }, look: { ...ROOF_LOOK, ...(r.look || {}) } };      // its thickness was measured square to the slope, a shape's straight up
}
// moved, turned a quarter or mirrored by the map m of a selection
function moved(r, [a, b, c, d, e, f]) {
  const T = (x, y) => [a * x + c * y + e, b * x + d * y + f], mid = T(r.x + r.w / 2, r.y + r.d / 2), turned = Math.abs(a) < 0.5, w = turned ? r.d : r.w, h = turned ? r.w : r.d, q = { x: t6(mid[0] - w / 2), y: t6(mid[1] - h / 2), w, d: h, dir: r.dir };
  if (r.kind === 'gable' && turned) q.dir = r.dir === 'x' ? 'y' : 'x'; if (r.kind !== 'shed') return q;
  const V = { n: [0, -1], e: [1, 0], s: [0, 1], w: [-1, 0] }, v = V[r.dir] || V.s, u = [a * v[0] + c * v[1], b * v[0] + d * v[1]], far = (k) => V[k][0] * u[0] + V[k][1] * u[1]; return { ...q, dir: Object.keys(V).reduce((p, k) => (far(k) > far(p) ? k : p)) };
}
const has = (op) => /^(add|set|del)Roof$/.test(op?.t) || !!op?.roofs || !!op?.ops?.some(has);
function stream(shell, B, clear) {
  // what was undone lies in redo, the last step first
  const all = [...(B.ops || []), ...(B.redo || []).toReversed()]; if (!all.some(has)) return false; const s = baseState(shell), R = new Map(); s.clearH = clear;
  // the walls with 1 ft or more of their length under it: a wall that goes on past it may be under the next one too
  const inside = (r, x, y) => x > r.x - 0.5 && x < r.x + r.w + 0.5 && y > r.y - 0.5 && y < r.y + r.d + 0.5;
  const under = (r) => Object.values(s.walls).filter((w) => { if (w.height != null) return false; const P = centerline(w); let n = 0; for (let i = 1; i < P.length; i++) { const [p, q] = [P[i - 1], P[i]], L = Math.hypot(q[0] - p[0], q[1] - p[1]), k = Math.max(1, Math.round(L * 2)); for (let j = 0; j < k; j++) { const f = (j + 0.5) / k; if (inside(r, p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f)) n += L / k; } } return n > 1.99; }).map((w) => w.id);
  const put = (id, r, label) => { const had = R.has(id), sh = asShape(r, clear, under(r)); R.set(id, r); return had ? { t: 'setShape', id, set: sh, ...(label ? { label } : {}) } : { t: 'addShape', id, shape: sh, ...(label ? { label } : {}) }; };
  const one = (op) => {
    let out = op; const r = R.get(op.id);
    if (op.t === 'batch') return { ...op, ops: op.ops.map(one) };      // its steps, in their order: a wall drawn earlier in it is there already
    if (op.t === 'addRoof') out = put(op.id, { ...START, ...structuredClone(op.roof) }, op.label || 'Put on a pitched roof'); else if (op.t === 'setRoof' && r) out = put(op.id, { ...r, ...structuredClone(op.set) }, op.label || 'Changed a roof');
    else if (op.t === 'delRoof') { R.delete(op.id); out = { t: 'delShape', id: op.id, label: 'Removed a roof' }; }
    else if (op.t === 'xform' && op.roofs) { const { roofs, ...rest } = op; applyOp(s, rest); const L = roofs.filter((id) => R.has(id)).map((id) => put(id, { ...R.get(id), ...moved(R.get(id), op.m) })); L.forEach((q) => applyOp(s, q)); return { t: 'batch', ops: [rest, ...L], label: op.label || 'Moved a selection' }; }
    applyOp(s, out); return out;
  };
  const n = (B.ops || []).length, made = all.map(one); B.ops = made.slice(0, n); if (B.redo) B.redo = made.slice(n).reverse(); return true;
}
/** Every level and version of a drawing, in place. How many were written again. */
export function withoutOldRoofs(p) {
  let n = 0; for (const l of levelList(p)) { const q = storeOf(p, l.id); for (const B of Object.values(q.branches)) if (stream(q.shell, B, l.height - l.over)) n++; } return n;
}
