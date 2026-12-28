// takeoffframe.js: the wood that holds the drawing up, counted from the drawing (takeoff.js is the drywall on it). Every wall made of studs is walked from end to end: a stud every 16 in, as long as
// the ceiling, slab or roof over that very place asks, whole ones beside each opening, short ones over and under it. Floors and roofs are counted by their area.
// This is a list to order by, never a design: what a beam, a header or a joist must be is an engineer's to say, and `not` says where that matters in this very house.
// Plan lengths are in cells (6 in), heights in inches; what comes out is in feet, square feet and pieces.
import { insideOf } from './trimwork.js';
import { frame } from './openings.js';
import { CELL_IN, centerline, closest } from './walls.js';
import { madeOf, lowWall } from './loads.js';
import { studDeep } from './underbeam.js';
import { ceilingOver, roofSkin, underStair, odd, area } from './takeoff.js';
import { FRAMING as R } from './takeoffrules.js';

const FT = CELL_IN / 12, PLATES = 4.5, HEAD = 9.25;      // three plates of 1.5 in; a header of 2 x 10
export const buyLength = (inches) => Math.max(8, 2 * Math.ceil(inches / 24 - 1e-6));      // lumber is sold every 2 ft, from 8 ft
const plus = (o, k, v) => { o[k] = (o[k] || 0) + v; };

export function framing(levels) {
  const studs = {}, flat = {}, not = new Set(), P_ = levels.map((L) => (L.geo && L.rooms ? L.rooms.filter((r) => !r.out && r.tag !== 'Shaft' && r.area >= 4).map((r) => insideOf(L.geo, r)).filter((p) => p.length) : []));
  let header = 0, beam = 0, skin = 0, length = 0, count = 0, tall = 0, thin = false, wide = 0, other = 0, loose = 0, inside = 0; const inRoom = (n, x, y) => P_[n].some((P) => odd(P, x, y));
  levels.forEach((L, n) => {
    if (!L.geo) return; const over = ceilingOver(L), low = underStair(L, []), band = n < levels.length - 1 ? Math.max(0, L.height - L.clear) : 0;
    const below = n ? [...levels[n - 1].geo.walls.values()].filter((g) => g.w && !lowWall(g.w) && !g.w.under).map((g) => [centerline(g.w), g.t / 2 + 0.1]) : null;
    const all = [...L.geo.walls.values()].filter((g) => g.w).map((g) => [g, centerline(g.w), g.t / 2 + 0.05]);
    for (const g of L.geo.walls.values()) {
      const w = g.w; if (!w || lowWall(w)) continue; const made = madeOf(w), F = frame(w); if (!made?.studs) { if (F.L > 0) other += F.L * FT; continue; } if (!(F.L > 0.5)) continue;
      const beside = (s, e) => { const q = F.at(Math.max(0, Math.min(F.L, s))); return [q.p[0] + q.n[0] * e, q.p[1] + q.n[1] * e]; }, e = g.t / 2 + 0.2;
      const high = (s) => { const c = over(...beside(s, 0)) || over(...beside(s, e)) || over(...beside(s, -e)); let z = w.height ?? c?.h ?? (n < levels.length - 1 ? L.height : L.clear); if (w.under && low) for (const d of [0, e, -e]) { const u = low(...beside(s, d)); if (u) z = Math.min(z, u.h); } return z; };
      const m = Math.max(1, Math.ceil(F.L / 0.5)), dl = (F.L / m) * FT; let out = 0, top = 0, bare = 0, up = 0, was = null; const face = [];
      // which side is outside, asked where no other wall runs into this one: there, the place next to it answers for it
      const says = Array.from({ length: m }, (_, j) => { const s = ((j + 0.5) / m) * F.L, S = [e, -e].map((d) => beside(s, d)); return S.some((p) => all.some(([o, c, d]) => o !== g && closest(c, p).d < d)) ? null : S.map((p) => inRoom(n, ...p)).filter(Boolean).length < 2; }), first = says.find((x) => x != null) ?? false;
      for (let j = 0; j < m; j++) { const s = ((j + 0.5) / m) * F.L, H = high(s), o = says[j] ?? was ?? first; was = o; top = Math.max(top, H); if (H > R.tall.value + 1) up += dl;
        if (o) { out += dl; face.push((dl * (H + band)) / 12); if (below && !below.some(([c, d]) => closest(c, beside(s, 0)).d < d)) bare += dl; }
        else { const c = Math.min(...[e, -e].map((d) => over(...beside(s, d))?.h ?? Infinity)); if (says[j] != null && !w.under && c + 12 < H - 1) face.push((dl * (H - c - 12)) / 12); } }      // the part of a wall that stands up over a lower roof beside it
      skin += face.reduce((a, x) => a + x, 0);
      const outside = out > (F.L * FT) / 2, fits = studDeep(g.t * CELL_IN) ?? 3.5, high_ = outside && up > Math.min(2, (F.L * FT) / 2), inner = !outside && top > R.inside.value + 1, deep = high_ || inner ? Math.max(5.5, fits) : fits, k = deep > 6 ? '2x8' : deep > 4 ? '2x6' : '2x4'; if (inner) inside += F.L * FT; if (high_) { tall += up; if (deep > fits) thin = true; } loose += bare;
      const stud = (inches, q = 1) => { if (inches < 3) return; if (inches < 60) { plus(flat, k, (inches / 12) * q); return; } plus(studs, `${k}-${buyLength(inches)}`, q); };
      const O = (g.openings || []).map((x) => x.of).filter((o) => o && o.valid !== false && o.s0 != null && o.s1 > o.s0).map((o) => ({ a: o.s0 * CELL_IN, b: o.s1 * CELL_IN, sill: o.kind === 'window' ? o.sill || 0 : 0, head: o.head ?? 80 })), len = F.L * CELL_IN; let whole = 0;
      const at = Array.from({ length: Math.floor(len / R.every.value + 1e-6) + 1 }, (_, i) => i * R.every.value); if (len - at.at(-1) > 1) at.push(len);
      for (const x of at) { const o = O.find((q) => x > q.a + 0.1 && x < q.b - 0.1), H = high(x / CELL_IN); if (!o) { stud(H - PLATES); whole++; } else { stud(H - PLATES - o.head - (outside ? HEAD : 3)); if (o.sill > 6) stud(o.sill - 3); } }
      for (const s of [0, F.L]) { stud(high(s) - PLATES); whole++; }      // one more at each end: a corner, or the wall it runs into, needs something to nail to
      for (const o of O) { const W = o.b - o.a, big = W > R.wide.value, jacks = big ? 4 : 2, l = (W + jacks * 1.5) / 12; for (const s of [o.a, o.b]) { stud(high(s / CELL_IN) - PLATES); whole++; } stud(o.head - 1.5, jacks); if (o.sill > 6) plus(flat, k, W / 12); skin -= outside ? ((W / 12) * Math.max(0, Math.min(o.head, high((o.a + o.b) / 2 / CELL_IN)) - o.sill)) / 12 : 0; if (big && outside) { beam += 2 * l; wide++; } else if (outside) header += 2 * l; else plus(flat, k, 2 * l); }
      plus(flat, k, (3 * len) / 12); if (up > 2) plus(flat, k, len / 12); length += len / 12; count += whole;
    }
  });
  let floor = 0, roof = 0, rim = 0; levels.forEach((L, n) => { const a = L.over?.length ? area(L.over) * FT * FT : 0; if (n < levels.length - 1) { floor += a; rim += (L.over || []).reduce((t, r) => t + r.reduce((q, p, i) => { const b = r[(i + 1) % r.length]; return q + Math.hypot(b[0] - p[0], b[1] - p[1]); }, 0), 0) * FT; } else roof += a; roof += L.geo ? roofSkin(L) : 0; });
  beam += 2 * loose; const joist = ((floor + roof) * 12) / R.every.value + rim;
  const name = (k) => k.replace('x', ' × '), rows = [];
  for (const k of ['2x4', '2x6', '2x8']) { for (const key of Object.keys(studs).filter((q) => q.startsWith(`${k}-`)).sort((a, b) => a.split('-')[1] - b.split('-')[1])) { const l = +key.split('-')[1]; rows.push({ k: `stud-${key}`, name: `${name(k)} stud, ${l} ft`, where: 'walls', unit: 'piece', need: studs[key], per: R.price[k]?.map((p) => p * l) || null }); } if (flat[k]) rows.push({ k: `flat-${k}`, name: `${name(k)}, by the foot`, where: 'plates, sills, blocking and short studs', unit: 'ft', need: flat[k], per: R.price[k] }); }
  const more = (k, need, name_, where, unit) => { if (need > 0) rows.push({ k, name: name_, where, unit, need, per: R.price[k] }); };
  more('2x10', header, '2 × 10, by the foot', 'headers over outside openings up to 6 ft wide, two side by side', 'ft'); more('lvl', beam, '1¾ × 11⅞ in LVL, by the foot', 'an allowance for beams and wide openings, two side by side', 'ft'); more('joist', joist, '11⅞ in I-joist, by the foot', 'an allowance for floors and roofs, 16 in apart', 'ft');
  more('sub', floor / 32, '23⁄32 in floor panel, 4 × 8 ft', 'upper floors', 'sheet'); more('osb', (Math.max(0, skin) + roof) / 32, '7⁄16 in wall and roof panel, 4 × 8 ft', 'outside walls and roofs', 'sheet');
  if (loose >= 1) not.add(`${Math.round(loose)} ft of outside wall on an upper floor have no wall right under them. They need a beam and posts. An engineer sizes them; here is only an allowance.`);
  if (wide) not.add(`${wide} outside ${wide === 1 ? 'opening is' : 'openings are'} wider than 6 ft. An engineer sizes the beam over ${wide === 1 ? 'it' : 'each'}.`);
  if (tall) not.add(`${Math.round(tall)} ft of outside wall stand taller than 10 ft. They are counted with 2 × 6 studs at least, and an engineer decides.${thin ? ' They are drawn too thin for that: with its boards on both sides such a wall is about 6½ in.' : ''}`);
  if (inside) not.add(`${Math.round(inside)} ft of inside wall reach higher than 14 ft, under the slanted roof. They are counted with 2 × 6 studs, thicker than some of them are drawn.`);
  if (other) not.add(`${Math.round(other)} ft of wall are not made of studs (glass, brick, block or concrete) and are not counted here.`);
  if (rows.length) { not.add('Which inside walls carry the floor is not known from the drawing. Their doors are counted without a real header.'); not.add('Not counted: nails, metal straps and anchors, posts, stairs, columns and beams drawn by themselves, wood treated against rot under the ground floor walls, and the braces a tall frame needs.'); }
  return { rows, length, count, rule: R.rule.value.map((v) => v * length), floor, roof, skin: Math.max(0, skin), loose, tall, wide, not: [...not] };
}
// what is bought, and what it may cost: [low, likely, high]. A price that was typed is all three. sf: the floor area the crew is paid by
export function csvFrame(O) {
  const q = (v) => (/[",\n]/.test(`${v}`) ? `"${`${v}`.replace(/"/g, '""')}"` : `${v}`), c = (x) => (x == null ? '' : x.toFixed(2));
  return '\ufeff' + [['To order', 'How many', 'Unit', 'For', 'Each', 'Low', 'Likely', 'High'], ...O.rows.map((r) => [r.name, r.n, r.unit, r.where, c(r.each), ...[0, 1, 2].map((i) => c(r.cost?.[i]))]), ['Labor', '', '', '', '', ...O.labor.map(c)]].map((l) => l.map(q).join(',')).join('\r\n');
}
export function orderFrame(D, { price = {}, sf = 0 } = {}) {
  const rows = D.rows.map((q) => { const n = R.waste.value.map((x) => Math.ceil(q.need * (1 + x) - 1e-9)), p = price[q.k] ? [price[q.k], price[q.k], price[q.k]] : q.per; return { ...q, n: n[1], each: p ? p[1] : null, mine: !!price[q.k], cost: p ? p.map((v, i) => v * n[i]) : null }; });
  return { rows, cost: [0, 1, 2].map((i) => rows.reduce((a, r) => a + (r.cost?.[i] || 0), 0)), open: rows.some((r) => !r.cost), labor: R.labor.value.map((v) => v * sf) };
}
