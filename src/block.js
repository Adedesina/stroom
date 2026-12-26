// block.js: a corner building laid out by the bay (2026-12-25): a base, a shaft of floors that are all the same, and a crown, over two streets. Drawn after photographs of the Gwynne Building in Cincinnati (1913),
// now the Fidelity Hotel. No measurements of it were found: every size here is judged by eye from photographs, to verify. One bay is described per floor; the rest follows (bay.js).
import { CELL_IN } from './walls.js';
import { STREETS, crossOf } from './street.js';
import { RULES } from './rules.js';

const SLAB = 12, r4 = (x) => Math.round(x * 1e4) / 1e4;
export const BLOCK = { n: 'Downtown block, by the bay', sub: 'After the Gwynne Building, Cincinnati, 1913', w: 180, d: 60, wide: [30, 360], deep: [30, 240], floors: 11, least: 7, most: 30, face: 'plain', color: '#ddd4c0', trim: '#e8e1cf' };
const BRONZE = '#3f5a52', IRON = '#2c433d', COPPER = '#5f8d7c', arch = (head, rise) => ({ head, shape: { k: 'arch', rise } }), none = { lintel: false, trim: false, sill: false };
// one bay, floor by floor: h: floor to floor. W: its openings, at: how far its middle is from the middle of the bay; all in inches
const BAY = 180, FLOORS = [
  { id: 'street', name: 'Street', h: 180, look: { color: BRONZE, trim: BRONZE }, W: [{ w: 128, sill: 20, head: 138, make: { ...none, opens: 'fixed', bar: 2.5, lights: [3, 1], color: '#1f2b28', panel: true, pier: { w: 36, out: 4 }, belt: { h: 20, out: 12 } } }] },
  { id: 'arcade', name: 'Arcade', h: 204, W: [{ w: 116, sill: 12, ...arch(162, 58), deep: 11, make: { trim: false, sill: false, opens: 'fixed', bar: 2.5, lights: [4, 4], color: IRON, mold: { k: 'classic', w: 13, out: 5, key: 'plain' }, rail: { h: 32, out: 7 }, belt: { h: 18, out: 14 } } }] },
  { id: 'pediments', name: 'Pediments', h: 168, W: [{ w: 64, sill: 10, head: 114, make: { trim: false, lintel: { h: 6, past: 6 }, sill: { h: 6, out: 3, past: 6 }, opens: 'fixed', bar: 2.5, lights: [3, 4], color: IRON, cap: { h: 26, out: 13, past: 14 }, pier: { w: 78, out: 4 }, belt: { h: 8, out: 7 } } }] },
  { id: 'shaft', name: 'Bays', h: 144, same: true, W: [{ w: 118, sill: 6, head: 126, make: { ...none, opens: 'fixed', bar: 2.5, lights: [4, 3], color: IRON, panel: true, rail: { h: 34, out: 14, posts: 2 }, pier: { w: 44, out: 9 } } }] },
  { id: 'low', name: 'Low arches', h: 120, W: [{ w: 110, sill: 16, ...arch(92, 24), deep: 11, make: { trim: false, sill: false, opens: 'fixed', bar: 2.5, lights: [4, 2], color: IRON, mold: { k: 'steps', w: 8, out: 3 }, rail: { h: 22, out: 6 }, belt: { h: 14, out: 11, at: 'foot' } } }] },
  { id: 'attic', name: 'Attic', h: 96, W: [{ w: 60, sill: 26, head: 66, make: { trim: false, lintel: { h: 3, past: 0 }, sill: { h: 4, out: 2, past: 4 }, opens: 'fixed', bar: 2.5, lights: [3, 1], color: IRON, belt: { h: 16, out: 13, run: 'dentil' } } }, ...[-46, 46].map((at) => ({ at, w: 15, sill: 26, head: 66, make: { trim: false, lintel: { h: 3, past: 0 }, sill: { h: 4, out: 2, past: 0 }, opens: 'fixed', color: IRON } }))] },
  { id: 'crown', name: 'Crown', h: 228, cornice: { h: 52, out: 56, wide: 12, color: COPPER }, W: [{ w: 56, sill: 14, head: 62, make: { trim: false, lintel: false, mold: { k: 'steps', w: 7, out: 3, foot: 'sill' }, cap: { k: 'flat', h: 9, out: 8, past: 10 }, sill: { h: 4, out: 3, past: 5 }, opens: 'fixed', bar: 2.5, lights: [2, 2], color: IRON } }, { w: 104, sill: 82, ...arch(148, 52), deep: 11, make: { trim: false, sill: { h: 4, out: 3, past: 4 }, opens: 'fixed', bar: 2.5, lights: [4, 2], color: IRON, mold: { k: 'classic', w: 14, out: 6, key: 'scroll', ears: true } } }] }];

// the two streets it stands on, its walls at the back of their sidewalks. On a real lot they are the map's
function corner(W, D, t) { const road = STREETS.main, h = crossOf(road).half[0] / CELL_IN + t / 2, far = h * 2 + RULES.street.value.past / CELL_IN; return [{ road, L: [[-120, D + h], [W + far, D + h]] }, { road, L: [[W + h, D + far], [W + h, -120]] }]; }
export function block(o = {}) {
  const S = BLOCK, ft = Math.min(S.wide[1], Math.max(S.wide[0], o.w || S.w)), fd = Math.min(S.deep[1], Math.max(S.deep[0], o.d || S.d)), N = Math.min(S.most, Math.max(S.least, Math.round(o.floors || S.floors))), thick = 16, t = thick / CELL_IN, pre = o.id || 'k', look = { face: S.face, color: o.color || S.color, course: 0, trim: S.trim, casing: 0 };
  const n = Math.max(1, Math.round((ft * 12) / BAY)), m = Math.max(1, Math.round((fd * 12) / BAY)), W = r4(ft * 2 - t), D = r4(fd * 2 - t), levels = []; let share = 0;
  FLOORS.forEach((F, f) => {
    const id = (x) => `${pre}${f}_${x}`, ops = [], lk = { ...look, ...(F.look || {}) }, wall = (nm, x1, y1, x2, y2, street) => ops.push({ t: 'addWall', id: id(nm), x1, y1, x2, y2, thick, look: { ...lk, ...(street ? {} : { color: look.color }), ...(street && F.cornice ? { cornice: { ...F.cornice } } : {}) } });
    wall('S', 0, D, W, D, true); wall('E', W, D, W, 0, true); wall('N', W, 0, 0, 0); wall('W', 0, 0, 0, D);      // the two streets, then the two sides that meet the neighbours, with no windows
    F.W.forEach((q, i) => { const off = (q.at || 0) / CELL_IN, row = (wl, k, more) => ({ wall: id(wl), a: off, b: -off, n: k, width: r4(q.w / CELL_IN), ends: 'half', bay: id('bay'), ...more }); ops.push({ t: 'addRow', id: id(`r${i}`), row: row('S', n, { sill: q.sill, head: q.head, ...(q.deep ? { deep: q.deep } : {}), ...(q.shape ? { shape: q.shape } : {}), make: q.make }) }, { t: 'addRow', id: id(`q${i}`), row: row('E', m, { like: id(`r${i}`) }) }); });
    if (!f) { const k = Math.floor(n / 2), w = 84 / CELL_IN; ops.push({ t: 'setRow', id: id('r0'), set: { own: { [k]: { gone: true } } } }, { t: 'addDoor', id: id('door'), wall: id('S'), s: r4((W * (k + 0.5)) / n - w / 2), width: w, head: 126, swing: -1, hinge: 0, glass: true, make: { over: 36, lintel: false, trim: false } }); }
    if (f === FLOORS.length - 1) { const e = thick / 2, X = W * CELL_IN, Y = D * CELL_IN; ops.push({ t: 'addShape', id: id('roof'), shape: { make: 'extrude', as: 'roof', name: 'Roof', look: { face: 'plain', color: '#8f9698', trim: COPPER }, at: { o: [0, 0, F.h - SLAB], u: [1, 0, 0], v: [0, 1, 0] }, profile: { pts: [[-e - 1, -e - 1], [X + e + 1, -e - 1], [X + e + 1, Y + e + 1], [-e - 1, Y + e + 1]].map((p) => ({ p: p.map(r4) })) }, h: SLAB + 3 } }); }
    if (F.same) share = (n * F.W.reduce((a, q) => a + q.w * (q.head - q.sill), 0)) / (ft * 12 * F.h); levels.push({ name: F.name, height: F.h, ops, ...(F.same ? { times: N - FLOORS.length + 1 } : {}) });
  });
  const high = levels.reduce((a, l) => a + l.height * (l.times || 1), 0); return { style: 'block', name: S.n, levels, facts: { columns: n, share, sf: Math.round(N * ft * fd), high, bays: [n, m] }, size: [ft, fd, N], streets: corner(W, D, t) };
}
