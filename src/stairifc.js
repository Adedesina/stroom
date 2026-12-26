// stairifc.js: a stair made of real parts (stairparts.js) in an IFC4 file (2026-12-23). docs/geometry/STAIRS.md, section 8. Called by ifc.js, which hands over its own helpers.
//
//   IfcStair                              the whole, on the level it starts from
//     IfcStairFlight                      a flight: its waist, treads and risers are IfcBuildingElementParts of it
//     IfcSlab LANDING                     a landing: its structure and its floor are parts of it
//     IfcMember STRINGER / POST / MEMBER  a stringer, the pole of a spiral, the trimmer at the head
//     IfcRailing GUARDRAIL                a solid side wall. Not an IfcWall: it climbs with the steps, bounds no room and is there to keep people from falling, which is what
//                                         the standard calls a guardrail, and as a wall it would be counted among the walls of the building. A lining or a strip in its groove is a part of it
//     IfcRailing HANDRAIL                 a handrail with its brackets or posts
//     IfcLightFixture                     a light strip
// Nothing here is engineered: every element that carries says "engineer to check" in a property set of its own.
import { partsFor } from './stairdraw.js';
import { volume } from './loft.js';
import { ringArea } from './walls.js';

const IN = 25.4, CHECK = 'engineer to check', SIDE = { l: 'left', r: 'right' };
const KIND = { waist: 'Waist', tread: 'Tread', riser: 'Riser', slabedge: 'Joint', landing: 'Landing', cap: 'Lining' };
// how far it turns in all, in degrees
const turnOf = (pl) => { let a = 0; const W = pl.walk; for (let i = 2; i < W.length; i++) { const u = [W[i - 1][0] - W[i - 2][0], W[i - 1][1] - W[i - 2][1]], v = [W[i][0] - W[i - 1][0], W[i][1] - W[i - 1][1]]; if (Math.hypot(...u) < 1e-6 || Math.hypot(...v) < 1e-6) continue; a += Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1]); } return Math.abs(a) * 180 / Math.PI; };
// a free line drawn straight is a straight flight, whatever it was drawn with: no step of it turns by more than a tenth of a degree
const curves = (f, pl) => !!f.c || (!!f.line && pl.walk.some((p, i, W) => { if (i < 2) return false; const u = [W[i - 1][0] - W[i - 2][0], W[i - 1][1] - W[i - 2][1]], v = [p[0] - W[i - 1][0], p[1] - W[i - 1][1]], l = Math.hypot(...u) * Math.hypot(...v); return l > 1e-9 && Math.abs(u[0] * v[1] - u[1] * v[0]) / l > 0.0018; }));
export function stairType(pl) {
  const t = turnOf(pl), bent = pl.frames.some((f) => curves(f, pl)), n = pl.flights.length, lands = pl.landings.length; if (bent) return t > 270 && !lands ? 'SPIRAL_STAIR' : lands ? 'NOTDEFINED' : 'CURVED_RUN_STAIR';
  if (!lands) return 'STRAIGHT_RUN_STAIR'; if (n !== 2) return 'NOTDEFINED'; return Math.abs(t) < 5 ? 'TWO_STRAIGHT_RUN_STAIR' : Math.abs(t - 90) < 5 ? 'QUARTER_TURN_STAIR' : Math.abs(t - 180) < 5 ? 'HALF_TURN_STAIR' : 'NOTDEFINED';
}

// H: { E, I, G, L, P, std, place, mesh, faceted, facts, psets, matOf, st, w, wd, elev, lv }. Gives back the IfcStair
export async function writeStair(H, pl) {
  const { E, I, G, L, P, std, place, mesh, faceted, facts, psets, matOf } = H, { parts } = partsFor(pl), key = `${H.lv}/stair/${pl.id}`, fS = place(H.st, H.w(pl.path[0]), H.wd(pl.u), H.elev), at = () => place(fS, fS.o, fS.d, H.elev);
  const body = (list) => faceted(mesh(list, (p) => [p[0], p[1]], fS, 0)), vol = (list) => list.reduce((a, p) => a + Math.abs(volume(p)) * 36 * IN ** 3, 0), mats = new Map(), top = [];
  const made = (h, m) => { if (!mats.has(m)) mats.set(m, []); mats.get(m).push(h); return h; };
  const pset = async (k, h, name, o) => { const props = Object.entries(o).filter(([, v]) => v != null).map(([n, v]) => E('IfcPropertySingleValue', new I.IfcIdentifier(n), null, typeof v === 'string' ? L(v) : v, null)); psets.push([k, h, E('IfcPropertySet', await G(k), null, L(name), null, props)]); };
  const check = (k, h) => pset(`${k}/check`, h, 'Stroom_Engineering', { Status: CHECK, Loads: 'not calculated', Fixings: 'not designed', Reinforcement: 'not designed' });
  const amount = async (k, h, id, list, extra = {}, qto = 'Stroom_Quantities', q = {}) => facts(k, h, `${pl.id}:${id}`, qto, { ...q, NetVolume: vol(list) }, { Part: list[0].part, Material: [...new Set(list.map((p) => p.mat))].join(' '), ...extra });
  // an element with a body of its own, or one that is put together from its parts
  const one = async (cls, id, nm, list, tail, extra, qto, q) => { const k = `${key}/${id}`, h = await std(cls, k, `${pl.id}:${id}`, nm, at(), body(list), ...tail); made(h, list[0].mat); await amount(k, h, id, list, extra, qto, q); return h; };
  const part = async (p) => { const k = `${key}/${p.id}`, h = await std('IfcBuildingElementPart', k, `${pl.id}:${p.id}`, p.name, at(), body([p]), I.IfcBuildingElementPartTypeEnum.NOTDEFINED); made(h, p.mat); await amount(k, h, p.id, [p], { Kind: KIND[p.part] || p.part, ...(p.i ? { Step: p.i } : {}) }); return h; };
  const group = async (cls, id, nm, list, tail, extra, qto, q) => {
    const k = `${key}/${id}`, h = await std(cls, k, `${pl.id}:${id}`, nm, at(), null, ...tail), kids = []; for (const p of list) kids.push(await part(p)); E('IfcRelAggregates', await G(`${k}/parts`), null, null, null, h, kids);
    await facts(k, h, `${pl.id}:${id}`, qto || 'Stroom_Quantities', { ...q, NetVolume: vol(list) }, { Parts: list.length, ...extra }); return h;
  };
  const lands0 = pl.landings.length, R = pl.R * IN, used = new Set(), take = (f) => parts.filter((p) => !used.has(p) && f(p) && used.add(p));

  // ---- flights: runs that carry on into the next with no landing between are one ----
  const joined = new Set(pl.steps.filter((x) => x.join).map((x) => x.run)), flights = []; let cur = null; for (const f of pl.frames) { (cur ||= []).push(f); if (!joined.has(f.k)) { flights.push(cur); cur = null; } } if (cur) flights.push(cur);
  for (const [k, runs] of flights.entries()) {
    const ks = new Set(runs.map((f) => f.k)), n = runs.reduce((a, f) => a + f.n, 0), list = take((p) => ks.has(p.run) && ['waist', 'tread', 'riser'].includes(p.part)), last = k === flights.length - 1; if (last) list.push(...take((p) => p.id === 'joint'));
    // treads as the app counts them: the last riser comes up to the landing or the floor above, whose nosing piece is a part here but no tread
    const treads = pl.steps.filter((q) => ks.has(q.run)).length, T = (runs[0].T ? runs[0].T * 6 : pl.T) * IN, len = runs.reduce((a, f) => a + f.L, 0) * 6 * IN, bent = runs.some((f) => curves(f, pl)), wind = bent ? (!lands0 && turnOf(pl) > 270 ? 'SPIRAL' : 'CURVED') : 'STRAIGHT';
    if (!list.length) continue; const h = await group('IfcStairFlight', `flight/${k + 1}`, `Flight ${k + 1}`, list, [new I.IfcInteger(n), new I.IfcInteger(treads), P(R), P(T), I.IfcStairFlightTypeEnum[wind]], {}, 'Qto_StairFlightBaseQuantities', { Length: Math.hypot(len, n * R) });
    await pset(`${key}/flight/${k + 1}/common`, h, 'Pset_StairFlightCommon', { NumberOfRiser: new I.IfcCountMeasure(n), NumberOfTreads: new I.IfcCountMeasure(treads), RiserHeight: P(R), TreadLength: P(T), ...(pl.build.finish?.nose > 0 ? { NosingLength: new I.IfcLengthMeasure(pl.build.finish.nose * IN) } : {}) }); await check(`${key}/flight/${k + 1}`, h); top.push(h);
  }
  // ---- landings ----
  const lands = new Map(); for (const p of take((q) => q.part === 'landing')) { const k = p.id.match(/:(\d+)/)?.[1] ?? '0'; if (!lands.has(k)) lands.set(k, []); lands.get(k).push(p); }
  for (const [k, list] of lands) { const area = list.reduce((a, p) => Math.max(a, vol([p]) / (Math.max(...p.v.map((q) => q[2])) - Math.min(...p.v.map((q) => q[2]))) / IN), 0), h = await group('IfcSlab', `landing/${+k + 1}`, `Landing ${+k + 1}`, list, [I.IfcSlabTypeEnum.LANDING], {}, 'Qto_SlabBaseQuantities', { NetArea: area }); await check(`${key}/landing/${+k + 1}`, h); top.push(h); }
  // ---- a flat lining under stringers ----
  for (const p of take((q) => q.id.startsWith('lining:') && q.part === 'waist')) top.push(await one('IfcCovering', p.id, p.name, [p], [I.IfcCoveringTypeEnum.CLADDING], {}));
  // ---- stringers, the pole, the trimmer ----
  for (const p of take((q) => q.part === 'stringer')) { const h = await one('IfcMember', p.id, p.name, [p], [I.IfcMemberTypeEnum.STRINGER], {}); await check(`${key}/${p.id}`, h); top.push(h); }
  for (const p of take((q) => q.id.startsWith('pole:'))) { const h = await one('IfcMember', p.id, p.name, [p], [I.IfcMemberTypeEnum.POST], {}); await check(`${key}/${p.id}`, h); top.push(h); }
  for (const p of take((q) => q.id === 'trimmer')) { const h = await one('IfcMember', p.id, p.name, [p], [I.IfcMemberTypeEnum.MEMBER], {}); await check(`${key}/${p.id}`, h); top.push(h); }
  for (const x of ['l', 'r']) {
    // ---- a solid side, and what is fixed on it ----
    const side = take((p) => new RegExp(`^(side|lining|groove):${x}(\\.|$)`).test(p.id)); if (side.length) {
      const nm = `Side wall, ${SIDE[x]} going up`, up = +pl.build.side?.[x]?.up || 36, more = { HeightAboveNosingsIn: up }, h = side.length > 1 ? await group('IfcRailing', `wall/${x}`, nm, side, [I.IfcRailingTypeEnum.GUARDRAIL], more) : await one('IfcRailing', `wall/${x}`, nm, side, [I.IfcRailingTypeEnum.GUARDRAIL], more);
      await pset(`${key}/wall/${x}/common`, h, 'Pset_RailingCommon', { Height: P(up * IN) }); await check(`${key}/wall/${x}`, h); top.push(h);
    }
    // ---- a handrail, with what holds it ----
    const rail = take((p) => p.id === `rail:${x}` || p.id.startsWith(`bracket:${x}:`) || p.id.startsWith(`post:${x}:`)).sort((a, b) => (b.part === 'handrail') - (a.part === 'handrail')); if (rail.length) {
      const h = await one('IfcRailing', `rail/${x}`, `Handrail, ${SIDE[x]} going up`, rail, [I.IfcRailingTypeEnum.HANDRAIL], { HeldBy: rail.some((p) => p.part === 'bracket') ? 'brackets' : rail.some((p) => p.part === 'post') ? 'posts' : 'the side wall', Holders: rail.length - 1 }); await pset(`${key}/rail/${x}/common`, h, 'Pset_RailingCommon', { Height: P((+pl.build.rail?.[x]?.up || 36) * IN) }); await check(`${key}/rail/${x}`, h); top.push(h);
    }
  }
  // ---- light ----
  for (const p of take((q) => q.part === 'lightstrip')) { const h = await one('IfcLightFixture', p.id, p.name, [p], [I.IfcLightFixtureTypeEnum.NOTDEFINED], { ColourTemperatureK: p.warm || 2700 }); top.push(h); }
  // whatever is left goes too: nothing the app shows is missing in the file
  for (const p of take(() => true)) top.push(await one('IfcBuildingElementProxy', `other/${p.id}`, p.name, [p], [I.IfcBuildingElementProxyTypeEnum.ELEMENT], {}));

  const hs = await std('IfcStair', key, pl.id, `Stair ${pl.id}`, fS, null, I.IfcStairTypeEnum[stairType(pl)]); E('IfcRelAggregates', await G(`${key}/parts`), null, null, null, hs, top);
  for (const [m, list] of mats) E('IfcRelAssociatesMaterial', await G(`${key}/material/${m}`), null, null, null, list, matOf(m));
  await pset(`${key}/common`, hs, 'Pset_StairCommon', { NumberOfRiser: new I.IfcCountMeasure(pl.n), NumberOfTreads: new I.IfcCountMeasure(pl.steps.length), RiserHeight: P(R), TreadLength: P(pl.T * IN) }); await check(key, hs);
  await facts(key, hs, pl.id, 'Stroom_Quantities', { NetVolume: vol(parts), OpeningArea: Math.abs(pl.wells.reduce((a, r) => a + ringArea(r), 0)) * 152.4 ** 2 }, { Runs: pl.flights.length, Parts: parts.length, RiseIn: Math.round(pl.rise * 100) / 100, Made: pl.build.hold === 'strings' ? 'on strings' : 'slab', EngineerStatus: CHECK });
  return hs;
}
