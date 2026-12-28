// advice.js: what the electrical code would say about the lights (2026-12-27). Advice, and only while code advice is on; nothing here ever blocks or moves anything. It speaks only of a level somebody has
// begun to light: on one without lights and switches it says nothing at all, and so its silence is no approval. What is known second hand says so in its source (RULES.lit...).
import { RULES, CELL_IN } from '../rules.js';
import { inPoly } from '../stairs.js';
import { closest } from '../walls.js';
import { isLamp, isSwitch, wired, plugged, recessed, hangs, legsOf, midOf } from './lamps.js';

const NEED = /Bedroom|Living|Family|Kitchen|Dining|Study|Office|Guest|Laundry|Hall|Corridor|Garage|Entry|Foyer/i, STANDIN = /Bedroom|Living|Family|Dining|Study|Office|Guest/i;
const need = (rm) => (NEED.test(rm.tag) || /bath|Toilets|Powder/i.test(rm.tag) || /laundry|garage|foyer|mud/i.test(rm.name || '')) && rm.tag !== 'Shower' && rm.tag !== 'Enclosure';
const off = (ring, q) => (inPoly(q, ring) ? 0 : closest([...ring, ring[0]], q).d * CELL_IN), corners = (R) => [[R.x, R.y], [R.x + R.w, R.y], [R.x + R.w, R.y + R.h], [R.x, R.y + R.h], [R.x + R.w / 2, R.y + R.h / 2]];
const apart = (a, b) => { const dx = Math.max(0, Math.max(a.x, b.x) - Math.min(a.x + a.w, b.x + b.w)), dy = Math.max(0, Math.max(a.y, b.y) - Math.min(a.y + a.h, b.y + b.h)); return Math.hypot(dx, dy) * CELL_IN; };
export const begun = (s) => Object.values(s.furn).some((f) => !f.hide && (f.leg || /^(light|switch)_/.test(f.sym || '')));
export function lightAdvice(s, A, opts = {}) {
  const id = opts.lights?.id ?? null, others = opts.lights?.others || [], out = []; if (!begun(s) && !others.some((o) => Object.values(o.s.furn).some((f) => isSwitch(f) && f.of === id))) return out;
  const L = legsOf(s, id, others), P = A.furn.filter((p) => isLamp(p.f) && !p.f.hide), worked = (f) => !!f.leg && (L.get(f.leg)?.switches.length || 0) + (L.get(f.leg)?.away.length || 0) > 0, add = (key, rule, msg, at, more = {}) => out.push({ key: `light:${key}`, level: 'soft', rule, kind: 'code', msg, at, ...more });
  const c = (rm) => (rm.label ? { x: rm.label.x, y: rm.label.y } : { x: (rm.minI + rm.maxI + 1) / 2 + A.ox, y: (rm.minJ + rm.maxJ + 1) / 2 + A.oy });
  for (const rm of A.rooms) {
    if (rm.open || rm.out || !need(rm) || rm.span < 9) continue; const mine = P.filter((p) => p.room === rm), fixed = mine.filter((p) => !plugged(p.f)); if (mine.some((p) => worked(p.f))) continue;
    const may = STANDIN.test(rm.tag) ? '. An outlet that is switched may stand in' : ''; add(`room:${rm.name}:${Math.round(rm.label?.x ?? rm.minI)}`, 'litRoom', fixed.length ? `The light${fixed.length > 1 ? 's' : ''} in ${rm.name} ha${fixed.length > 1 ? 've' : 's'} no wall switch yet` : `${rm.name} has no light on a wall switch${may}`, c(rm), fixed.length ? { furn: fixed[0].f.id } : {});
  }
  // a stair: a light at it whose leg has a switch on this floor and on the one above
  const up = opts.lights?.above; for (const pl of A.stairs || []) {
    if (pl.lift || pl.esc || !(pl.n >= RULES.litStair.value) || !pl.outline) continue; const near = (F) => F.filter((p) => wired(p.f) && !p.f.hide && off(pl.outline, midOf(p)) <= 48), m = pl.outline.reduce((a, q) => [a[0] + q[0] / pl.outline.length, a[1] + q[1] / pl.outline.length], [0, 0]), at = { x: m[0], y: m[1] };
    const here = near(P), both = (Q, a, b) => (Q?.switches.some(a) || Q?.away.some((q) => a(q.f, q.level))) && (Q?.switches.some(b) || Q?.away.some((q) => b(q.f, q.level))), U = up ? legsOf(up.s, up.id, [...others.filter((o) => o.id !== up.id), { id, s }]) : null, there = up ? near(opts.lights.aboveFurn || []) : [];
    if (!here.length && !there.length) { add(`stair:${pl.id}`, 'litStair', 'This stair has no light of its own', at, { stair: pl.id }); continue; } if (!up) continue;
    const ok = here.some((p) => both(L.get(p.f.leg), (f, l) => !l, (f, l) => l?.id === up.id)) || there.some((p) => both(U.get(p.f.leg), (f, l) => !l, (f, l) => l?.id === id)); if (!ok) add(`stair:${pl.id}`, 'litStair', 'The light of this stair is not switched both here and upstairs', at, { stair: pl.id });
  }
  if (opts.ground) for (const g of A.doors) {
    if (!g.front || s.doors[g.id]?.up || g.entry || !g.mid) continue; const lit = P.some((p) => (!p.room || p.room.out) && worked(p.f) && Math.hypot(midOf(p)[0] - g.mid[0], midOf(p)[1] - g.mid[1]) * CELL_IN <= RULES.litDoor.value); if (!lit) add(`door:${g.id}`, 'litDoor', 'No light on a wall switch outside this door', { x: g.mid[0], y: g.mid[1] }, { door: g.id });
  }
  for (const p of P) {
    const R = p.draw, at = { x: R.x + R.w / 2, y: R.y + R.h / 2 }, name = p.def.name; if (plugged(p.f)) continue;
    // a closet: what is stored in it is where the runs of closets stand
    if (/closet|wardrobe/i.test(`${p.room?.tag || ''} ${p.room?.name || ''}`) || A.cases.some((q) => q.c.kind === 'closet' && !q.c.hide && q.Q.outline?.length > 2 && inPoly([at.x, at.y], q.Q.outline))) {
      if (hangs(p.f)) add(`closet:${p.f.id}`, 'litCloset', `${name} hangs in a closet. There the light has to be closed and close to the ceiling`, at, { furn: p.f.id });
      else { const want = recessed(p.f) ? RULES.litCloset.recessed : RULES.litCloset.value, d = Math.min(Infinity, ...A.cases.filter((q) => (q.c.kind === 'closet' || q.c.kind === 'shelves') && !q.c.hide && q.Q.outline?.length > 2).map((q) => Math.min(...corners(R).map((k) => off(q.Q.outline, k)), ...q.Q.outline.map((k) => apart(R, { x: k[0], y: k[1], w: 0, h: 0 }))))); if (d < want - 0.05) add(`closet:${p.f.id}`, 'litCloset', `${name} is ${Math.round(d)} in from what is stored in this closet: ${want} in for ${recessed(p.f) ? 'a recessed' : 'this'} light`, at, { furn: p.f.id }); }
    }
    if (hangs(p.f) || p.f.sym === 'lamp_track') for (const t of A.furn) { if (!['tub', 'shower'].includes(t.def.tag) || t.f.hide) continue; const rim = t.def.tag === 'shower' ? 0 : t.def.h; if (apart(R, t.draw) < RULES.litTub.value - 0.05 && (p.z || 0) < rim + RULES.litTub.high) { add(`tub:${p.f.id}`, 'litTub', `${name} hangs within 3 ft of the ${t.def.tag}, lower than 8 ft over it`, at, { furn: p.f.id }); break; } }
  }
  return out;
}
