// takeoff.js: what to order to build the drawing, counted from the drawing itself (owner, 2026-12-27: "everybody gives you something to draw lines, but they never show you how this gets built").
// Drywall first. Nothing here is typed in or guessed from the floor area: every wall of every room is measured on its inside face, up to the ceiling that is really over it (a slab, or the
// slope of a roof, place by place), less its doors and windows. What cannot be known from a drawing is said in `not`, never left out in silence.
// Plan lengths are in cells (6 in), heights in inches; what comes out is in square feet.
import { insideOf } from './trimwork.js';
import { centerline, closest, CELL_IN } from './walls.js';
import { carving } from './carve.js';
import { TAKEOFF as R } from './takeoffrules.js';

const FT = CELL_IN / 12; export const odd = (rings, x, y) => { let c = false; for (const r of rings) for (let i = 0, j = r.length - 1; i < r.length; j = i++) if (r[i][1] > y !== r[j][1] > y && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
export const area = (rings) => Math.abs(rings.reduce((a, r) => a + r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2, 0));
// what hangs over a level as a roof or a floor that was drawn: its triangles that face down, [a, b, c] in inches
function undersides(L, only = ['roof', 'floor', 'mass']) {
  const K = carving(L.st, L.geo, L.clear), out = []; for (const b of K?.bodies || []) {
    const as = L.st.shapes?.[b.id]?.as || 'mass'; if (!only.includes(as) || b.hide) continue; const m = b.mesh; let vol = 0; const tri = m.t.map((t) => [m.v[t[0]], m.v[t[1]], m.v[t[2]]]);
    const nz = ([p, q, r]) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]); for (const [p, q, r] of tri) vol += p[0] * (q[1] * r[2] - q[2] * r[1]) - p[1] * (q[0] * r[2] - q[2] * r[0]) + p[2] * (q[0] * r[1] - q[1] * r[0]);
    for (const t of tri) if (nz(t) * Math.sign(vol) < -1e-6) out.push({ t, nz: nz(t), x: [Math.min(...t.map((p) => p[0])), Math.max(...t.map((p) => p[0]))], y: [Math.min(...t.map((p) => p[1])), Math.max(...t.map((p) => p[1]))] });
  }
  return out;
}
// the ceiling over a place, in inches over the floor, and how much longer it is than the floor under it (1 where it is level). null: open to above
export function ceilingOver(L) {
  const T = undersides(L); return (x, y) => {
    let h = L.over?.length && odd(L.over, x, y) ? L.clear : Infinity, k = 1; const X = x * CELL_IN, Y = y * CELL_IN;
    for (const { t: [a, b, c], nz, x: bx, y: by } of T) { if (X < bx[0] || X > bx[1] || Y < by[0] || Y > by[1]) continue; const u = ((b[0] - X) * (c[1] - Y) - (b[1] - Y) * (c[0] - X)) / nz, v = ((c[0] - X) * (a[1] - Y) - (c[1] - Y) * (a[0] - X)) / nz, w = 1 - u - v; if (u < -1e-9 || v < -1e-9 || w < -1e-9) continue; const z = u * a[2] + v * b[2] + w * c[2]; if (z > 48 && z < h) { h = z; const p = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], q = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]; k = Math.hypot(p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], nz) / Math.abs(nz); } }
    return h === Infinity ? null : { h, k };
  };
}
// how many square feet of roof were drawn as roofs of their own, along their slope
export const roofSkin = (L) => undersides(L, ['roof']).reduce((s, { t: [a, b, c] }) => { const p = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], q = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]; return s + Math.hypot(p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]) / 2; }, 0) / 144;
// a room under a stair has the stair for a ceiling. The room the stair climbs from has not: its walls go on up beside the steps. 10 in: what the steps are drawn deep (built.js)
const FLIGHT = 10;
export function underStair(L, P) {
  const S = (L.stairs || []).filter((pl) => !pl.lift && !pl.esc && pl.steps?.length).filter((pl) => { const a = [...pl.steps].sort((p, q) => p.top - q.top)[0].poly; return !odd(P, a.reduce((s, p) => s + p[0], 0) / a.length, a.reduce((s, p) => s + p[1], 0) / a.length); }).flatMap((pl) => [...pl.steps.map((q) => ({ ...q, k: pl.R && pl.T ? Math.hypot(1, pl.R / pl.T) : 1 })), ...(pl.landings || []).map((q) => ({ ...q, k: 1 }))]);
  return S.length ? (x, y) => { let c = null; for (const q of S) if (odd([q.poly], x, y) && (!c || q.top - FLIGHT < c.h)) c = { h: Math.max(0, q.top - FLIGHT), k: q.k }; return c; } : null;
}
const boardFor = (rm, above) => (rm.tag === 'Parking' ? { walls: 'plain', ceiling: above ? 'fire' : 'plain' } : rm.tag === 'Bath' ? { walls: 'damp', ceiling: 'damp' } : { walls: 'plain', ceiling: 'plain' });
// levels: [{ id, name, clear, height, geo, rooms, st, over: the rings of the slab or the flat roof above it }], the lowest first
export function drywall(levels) {
  const rooms = [], say = new Set(); let wall = 0;
  levels.forEach((L, n) => {
    if (!L.geo || !L.rooms) return; const over = ceilingOver(L), W = [...L.geo.walls.values()].filter((g) => g.w), glass = W.filter((g) => g.w.kind).map((g) => [centerline(g.w), g.t / 2 + 0.15]);
    for (const rm of L.rooms) {
      if (rm.out || rm.tag === 'Shaft' || rm.area < 4) continue; const P = insideOf(L.geo, rm); if (!P.length) continue; const low = underStair(L, P), up = low ? (x, y) => { const c = over(x, y), s = low(x, y); return s && (!c || s.h < c.h) ? s : c; } : over; const rec = { level: L.name, id: rm.id, name: rm.name || rm.tag || 'Room', tag: rm.tag, floor: area(P) * FT * FT, wall: 0, open: 0, ceiling: 0, openings: 0, low: Infinity, high: 0, board: boardFor(rm, n < levels.length - 1) };
      const top = (x, y) => { const c = up(x, y); if (!c) { rec.above = true; return n < levels.length - 1 ? L.height : L.clear; } rec.low = Math.min(rec.low, c.h); rec.high = Math.max(rec.high, c.h); return c.h; };
      for (const r of P) r.forEach((a, i) => { const b = r[(i + 1) % r.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 1e-6) return; const m = Math.max(1, Math.ceil(l / 0.5)), t = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], s = [-t[1], t[0]], mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], in_ = odd(P, mid[0] + s[0] * 0.05, mid[1] + s[1] * 0.05) ? 1 : -1;
        for (let j = 0; j < m; j++) { const e = ((j + 0.5) / m) * l, p = [a[0] + t[0] * e, a[1] + t[1] * e]; if (glass.some(([c, d]) => closest(c, p).d < d)) { rec.glass = true; continue; } rec.wall += (l / m) * FT * (top(p[0] + s[0] * in_ * 0.2, p[1] + s[1] * in_ * 0.2) / 12); } });
      for (const g of W) for (const { of: o } of g.openings || []) {      // a door between two rooms comes off both
        if (!o || o.s0 == null || o.valid === false || g.w.kind) continue; const n_ = o.n, c = o.mid; if (!n_ || !c) continue; for (const q of [1, -1]) { const x = c[0] + n_[0] * q * (g.t / 2 + 0.2), y = c[1] + n_[1] * q * (g.t / 2 + 0.2); if (!odd(P, x, y)) continue; const z0 = o.kind === 'window' ? o.sill || 0 : 0, z1 = Math.min(o.head ?? 80, up(x, y)?.h ?? L.height); if (z1 > z0) { rec.open += (o.s1 - o.s0) * FT * ((z1 - z0) / 12); rec.openings++; } }
      }
      const X = P.flat().map((p) => p[0]), Y = P.flat().map((p) => p[1]), d = 0.5; let all = 0, on = 0; for (let x = Math.min(...X) + d / 2; x < Math.max(...X); x += d) for (let y = Math.min(...Y) + d / 2; y < Math.max(...Y); y += d) if (odd(P, x, y)) { all++; const c = up(x, y); if (c) { on += c.k; rec.low = Math.min(rec.low, c.h); rec.high = Math.max(rec.high, c.h); } else rec.above = true; }
      rec.ceiling = all ? (rec.floor * on) / all : 0; rec.net = Math.max(0, rec.wall - rec.open); wall += rec.net; rooms.push(rec);
    }
  });
  const by = {}; for (const q of rooms) { by[q.board.walls] = (by[q.board.walls] || 0) + q.net; by[q.board.ceiling] = (by[q.board.ceiling] || 0) + q.ceiling; }
  const kinds = Object.keys(R.boards).filter((k) => by[k] > 0).map((k) => ({ k, ...R.boards[k], sf: by[k] }));
  if (rooms.some((q) => q.tag === 'Bath')) say.add('Behind the tile of a shower goes tile backer board, not drywall. Those walls are counted here as damp-room board.');
  if (rooms.some((q) => q.above)) say.add('Where a stair goes through a floor, the walls are counted up to the next floor and there is no ceiling.');
  if (levels.some((L) => Object.keys(L.st?.stairs || {}).length)) say.add('The underside of a stair that stands in the open, and boxes built round pipes, ducts and beams, are not counted.');
  return { rooms, kinds, wall, ceiling: rooms.reduce((a, q) => a + q.ceiling, 0), sf: kinds.reduce((a, q) => a + q.sf, 0), not: [...say] };
}
// what the drywall may cost, [low, likely, high]: the boards by what was seen, or by the price typed, and the work. A board nobody gave a price for has none, and is not in the sum
export function spread(O, W, mine = {}) {
  const rows = O.rows.map((r) => ({ ...r, n: r.sheets, unit: `sheet, ${O.size.name}`, cost: r.each == null ? null : [0, 1, 2].map((i) => r.sheets * (mine[r.k] || [R.price[r.k].seen[0], r.each, R.price[r.k].seen[1]][i])) })), extra = [['Screws', O.extra.screws, 'piece'], ['Joint compound', O.extra.mud, 'gallon'], ['Tape', O.extra.tape, 'ft']].map(([name, n, unit]) => ({ name, n, unit, where: 'to put the boards up, rough', cost: null }));
  return { rows: [...rows, ...extra], cost: [0, 1, 2].map((i) => rows.reduce((a, r) => a + (r.cost?.[i] || 0), 0)), labor: [W.cost[0], (W.cost[0] + W.cost[1]) / 2, W.cost[1]] };
}
// what has no price yet, said wherever a sum is shown. rows: from any of the trades. '' when all have one
export const unpriced = (rows) => { const L = rows.filter((r) => !r.cost && r.n > 0).map((r) => r.name[0].toLowerCase() + r.name.slice(1)); return L.length ? `${L.length} ${L.length === 1 ? 'line has' : 'lines have'} no price: ${L.join('; ')}. The total leaves ${L.length === 1 ? 'it' : 'them'} out.` : ''; };
// how long it takes and what the work costs, as ranges: [least, most]. Days are the working days of n people, without the days the compound dries
export function work(D, n = R.crew.value) { const hours = R.hours.value.map((v) => (D.sf / 1000) * v); return { hours, days: hours.map((v) => Math.ceil(v / (n * R.crew.day))), cost: R.labor.value.map((v) => v * D.sf) }; }
// all of it for a spreadsheet, one line for each thing to order. trades: [{ name, rows, cost, labor, not }]; D: the rooms
export function csvAll(trades, D) {
  const q = (v) => (/[",\n]/.test(`${v}`) ? `"${`${v}`.replace(/"/g, '""')}"` : `${v}`), r = Math.round, c = (x) => (x == null ? '' : x.toFixed(2)), three = (f) => [0, 1, 2].map(f), sum = (t) => three((i) => t.cost[i] + t.labor[i]), bare = unpriced(trades.flatMap((t) => t.rows));
  const L = [['Trade', 'To order', 'How many', 'Unit', 'For', 'Each', 'Low', 'Likely', 'High', 'Note'],
    ...trades.flatMap((t) => [...t.rows.map((x) => [t.name, x.name, x.n, x.unit, x.where, c(x.each), ...three((i) => c(x.cost?.[i])), x.cost ? '' : 'No price, not in the total']), [t.name, 'Labor', '', '', '', '', ...t.labor.map(c), ''], [t.name, `${t.name}, material and labor`, '', '', '', '', ...sum(t).map(c), 'Sum of the lines above']]),
    ['All', 'Total', '', '', '', '', ...three((i) => c(trades.reduce((a, t) => a + sum(t)[i], 0))), bare || 'Every line has a price'], [], ['These trades only, not the whole house. Sales tax is not in it.'], [],
    ['Level', 'Room', 'Walls sq ft', 'Doors and windows sq ft', 'Ceiling sq ft', 'Board sq ft'], ...D.rooms.map((x) => [x.level, x.name, r(x.wall), r(x.open), r(x.ceiling), r(x.net + x.ceiling)]), [], ...trades.flatMap((t) => t.not.map((s) => [t.name, s]))];
  return '\ufeff' + L.map((x) => x.map(q).join(',')).join('\r\n');
}
// from square feet to what is bought. size: 'eight' or 'twelve' ft long; price: { plain, damp, fire } for a sheet of that size, null where none is known
export function order(D, { size = 'eight', waste = R.waste.value, price = {} } = {}) {
  const S = R.sizes[size], rows = D.kinds.map((q) => { const n = Math.ceil((q.sf * (1 + waste)) / S.sf - 1e-9), p = price[q.k]; return { ...q, sheets: n, each: p ?? null, cost: p == null ? null : n * p }; });
  return { size: S, waste, rows, sheets: rows.reduce((a, r) => a + r.sheets, 0), cost: rows.some((r) => r.cost == null) ? null : rows.reduce((a, r) => a + r.cost, 0), extra: { screws: Math.ceil((D.sf * R.screws.value) / 100) * 100, mud: Math.ceil((D.sf * R.mud.value) / 100), tape: Math.ceil((D.sf * R.tape.value) / 1000 / 10) * 10 } };
}
