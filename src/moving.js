// What stands in the way of the things that move people and cars: garage doors, lifts and escalators (2026-12-25). All of it is worked out from
// the drawing and from the room their makers ask for (rules.js). It is said, in amber or red; nothing is stopped, moved or corrected.
import { RULES } from './rules.js';
import { CELL_IN, wallHs } from './walls.js';
import { overlapArea, overlapDepth, inPoly } from './stairs.js';
import { footOfMember } from './framing.js';
import { fmtIn } from './units.js';
import { tooBent } from './garage.js';

const KIND = { sectional: 'sectional', rollup: 'roll-up', swingup: 'swing-up', slider: 'side-sliding' }, GRAZE = 0.02, mid = (r) => ({ x: r.reduce((a, q) => a + q[0], 0) / r.length, y: r.reduce((a, q) => a + q[1], 0) / r.length });
const size = (i) => fmtIn(Math.round(i));
export function movingChecks(s, { add, doors, furn, ownSt, inSt, lifts, rings, walls, inside, opts }) {
  const columns = Object.keys(s.columns || {}).map((id) => ({ id, ring: footOfMember(s, id)[0] })).filter((c) => c.ring?.length > 2), posts = (r) => columns.some((c) => overlapDepth([c.ring], r) > GRAZE);
  // ---- garage doors ----
  const ups = doors.filter((g) => g.up && g.valid);
  ups.forEach((g, i) => {
    const w = s.walls[g.wall], kind = KIND[g.up], N = g.need, at = { x: g.mid[0], y: g.mid[1] }, say = (k, msg, level = 'soft') => add({ key: `garage:${g.id}:${k}`, level, rule: 'garageRoom', msg, at, door: g.id }), ceil = s.clearH ?? w?.height ?? null, free = ceil == null ? null : ceil - g.head;
    // from here up the open door hangs: what is lower stands clear of it
    const hangs = g.head + { sectional: 8, rollup: 2, swingup: 0 }[g.up], top = w ? wallHs(s, w) : null;
    if (top != null && g.head > top + 1e-6 && (free == null || free >= 0)) say('wall', `This garage door is ${size(g.head)} high and its wall only ${size(top)}`, 'hard');
    if (free != null && free < N.over - 1e-6) say('over', free < 0 ? `This garage door is ${size(-free)} higher than its room` : `A ${kind} garage door needs ${N.over} in over it: there is ${Math.round(free * 10) / 10} in`);
    if (g.up === 'slider') {
      const q = g.slide, R = RULES.garageSlide, what = [...new Set(g.covers.map((c) => c.what))];
      if (q.short > 0.05) say('short', `A side-sliding garage door runs on along the wall by its own width: here the wall ends ${size(Math.round(q.short * CELL_IN))} too soon, so it cannot open all the way`);
      else if (q.beside * CELL_IN < R.side - 0.05) say('side', `A side-sliding garage door needs about ${R.side} in of wall beside its opening, on the side it goes to: there is ${Math.max(0, Math.round(q.beside * CELL_IN * 10) / 10)} in`);
      if (what.length) say('covers', `When it is open, this garage door stands in front of ${what.join(' and ')}`);
      if (walls.some((x) => x.id !== g.wall && overlapDepth(x.rings, g.room) > GRAZE)) say('room', 'A wall stands where the side-sliding garage door runs', 'hard'); if (posts(g.swingPoly)) say('post', 'A column stands where the side-sliding garage door runs', 'hard');
      for (const o of ups) if (o !== g && (o.up !== 'slider' || ups.indexOf(o) > i) && overlapDepth([o.open], g.open) > GRAZE) say(`two:${o.id}`, 'Two garage doors open into the same place');
      for (const pl of ownSt) if ((pl.lift ? [pl.outline] : [...pl.steps, ...pl.landings].map((x) => x.poly)).some((r) => overlapDepth([r], g.swingPoly) > GRAZE)) say(`climb:${pl.id}`, `${pl.lift ? 'A lift' : pl.esc ? 'An escalator' : 'A stair'} stands where the garage door runs`, 'hard'); return;
    }
    if (walls.some((x) => x.id !== g.wall && !(x.w?.height != null && x.w.height < g.head) && overlapDepth(x.rings, g.room) > GRAZE)) say('room', `A wall stands where the ${kind} garage door opens: it needs ${N.side} in each side and ${Math.round(N.back)} in behind it`);
    if (posts(g.room)) say('post', `A column stands where the ${kind} garage door opens`);
    for (const p of furn) if (p.def.h > hangs && overlapDepth([p.ring], g.open) > GRAZE && !hitsStrip(g, p.ring)) say(`tall:${p.f.id}`, `${p.def.name} is ${size(p.def.h)} high: it stands under the garage door when that is open`);
    for (const o of ups.slice(i + 1)) if (o.up !== 'slider' && overlapDepth([o.open], g.open) > GRAZE && Math.abs(o.head - g.head) < 24) say(`two:${o.id}`, 'Two garage doors open into the same place');
    for (const pl of ownSt) if (pl.lift ? overlapDepth([pl.outline], g.room) > GRAZE : [...pl.steps, ...pl.landings].some((q) => q.top + (pl.esc ? RULES.escalatorDrawn.hand : 0) > g.head && overlapDepth([q.poly], g.open) > GRAZE)) say(`climb:${pl.id}`, `${pl.lift ? 'A lift' : pl.esc ? 'An escalator' : 'A stair'} stands where the garage door opens`);
    if (g.outward) {
      if (walls.some((x) => x.id !== g.wall && overlapDepth(x.rings, g.outward) > GRAZE) || posts(g.outward)) say('front', `The foot of this swing-up door comes out about ${Math.round(N.out)} in: a wall or a column stands in front of it`);
      const lot = opts.lots?.find((l) => inPoly(g.mid, l.P))?.P || opts.lot; if (lot?.length > 2 && g.A0 && inPoly(g.mid, lot) && g.outward.some((q) => !inPoly(q, lot))) say('lot', `The foot of this swing-up door comes out about ${Math.round(N.out)} in, over the lot line`);
    }
    if (tooBent(g.bow)) say('bent', g.into ? `A garage door is straight, and this wall curves ${Math.round(g.bow * CELL_IN)} in into its way: the wall over it stops it from opening. Make it side-sliding, or move it to a straight wall` : `A garage door is straight, and this wall curves ${Math.round(g.bow * CELL_IN)} in away from it. Make it side-sliding, or move it to a straight wall`, g.into ? 'hard' : 'soft');
    if (g.up === 'rollup' && g.head > RULES.garageRollup.steps.at(-1)[0]) say('most', `The room for a roll-up door is read for openings up to ${size(RULES.garageRollup.steps.at(-1)[0])}: ask the maker about one of ${size(g.head)}`);
  });
  // ---- lifts, on the level they start on ----
  for (const pl of lifts) {
    const own = ownSt.some((x) => x.id === pl.id), say = (k, msg, level = 'soft', r = pl.outline) => add({ key: `lift:${pl.id}:${k}`, level, rule: 'liftRoom', msg, at: mid(r), stair: pl.id });
    if (posts(pl.outline)) say('post', 'A column stands in the lift shaft', 'hard');
    if (!own) continue;
    if (pl.door > pl.width) say('wide', `The lift door is ${size(pl.door)} wide and its car only ${size(pl.width)}`, 'hard');
    if ((opts.tall || 1) > 1 && pl.stopsAt && pl.stopsAt.length < 2) say('stops', pl.stopsAt.length ? 'This lift opens at one level only' : 'This lift opens at no level');
    if (!pl.drive) continue;
    if (opts.upper) say('pit', `The pit of this lift hangs ${size(pl.pit)} into the level below`);
    if (pl.ends === false && pl.over > pl.storey) say('over', `This lift needs ${size(pl.over)} over its top floor, and that storey is ${size(pl.storey)} high: its shaft runs on into the level above`);
    if (pl.room && !pl.room.above) {
      const r = pl.room.poly; if (overlapDepth(rings, r) > 0.4) say('machine', 'A wall runs through the machine room of this lift', 'soft', r); else if (posts(r)) say('machine', 'A column stands in the machine room of this lift', 'soft', r);
      else if (ownSt.some((x) => x !== pl && overlapArea([x.outline], r) > 0.05)) say('machine', 'A stair, a lift or an escalator stands in the machine room of this lift', 'soft', r); else if (!inside(mid(r))) say('machine', 'The machine room of this lift is outside the building: turn the lift to its other side, or move it', 'soft', r);
    }
  }
  // ---- escalators ----
  for (const pl of ownSt) if (pl.esc) {
    const say = (k, msg, level = 'soft', rule = 'escalatorRoom', r = pl.outline) => add({ key: `esc:${pl.id}:${k}`, level, rule, msg, at: mid(r), stair: pl.id });
    if (posts(pl.outline)) say('post', 'A column stands in the escalator', 'hard');
    if (opts.above && opts.aboveRings?.length && overlapArea(opts.aboveRings, pl.wells[0]) > 0.15) say('well', `On ${opts.aboveName || 'the level above'}, a wall stands over the opening of the escalator`, 'hard', 'escalatorRoom', pl.wells[0]);
    // one over another: how high the lower side of this one hangs over the steps of the one that arrives here
    for (const q of inSt) if (q.esc) { const c = clearOver(pl, q); if (c == null) continue; if (c <= 0) say(`over:${q.id}`, 'This escalator runs into the one that comes up from below', 'hard'); else if (c < RULES.escalatorHead.value) say(`over:${q.id}`, `Only ${size(c)} clear over the steps of the escalator below: at least ${size(RULES.escalatorHead.value)}`, 'hard', 'escalatorHead'); }
  }
  // people have to get up and down again: escalators that all run one way take them only half the way
  const ways = inSt.filter((pl) => !pl.lift || pl.stop); if (ways.length && ways.every((pl) => pl.esc) && new Set(ways.map((pl) => pl.run)).size === 1) add({ key: 'level:oneway', level: 'soft', rule: 'escalatorWay', msg: ways[0].run === 'up' ? 'An escalator brings people up to this level, and nothing takes them down' : 'The only escalator to this level runs down: nothing brings people up', at: mid(ways[0].top), stair: ways[0].id });
}
const hitsStrip = (g, ring) => overlapDepth([ring], g.swingPoly) > 0.05;
// the least height between the steps of `low`, which arrives on this floor, and the underside of `up`, which starts here; null when they are not over each other
function clearOver(up, low) {
  let least = null; const half = up.truss / 2, w = low.width / 2;
  for (let a = low.line.cl; a <= low.line.cu; a += 6) for (const b of [-w, 0, w]) {
    const x = low.o[0] + (low.u[0] * a + low.v[0] * b) / CELL_IN - up.o[0], y = low.o[1] + (low.u[1] * a + low.v[1] * b) / CELL_IN - up.o[1], A = (x * up.u[0] + y * up.u[1]) * CELL_IN, B = (x * up.v[0] + y * up.v[1]) * CELL_IN;
    if (A < 0 || A > up.H || Math.abs(B) > half) continue; const c = low.rise + up.line.under(A) - low.line.z(a); if (least == null || c < least) least = c;
  }
  return least;
}
