// groundifc.js: the garden in an IFC file (2026-12-24). Each piece of ground is an outside IfcSpace that carries its name, its area and what grows on it; what it is laid of lies inside that space, layer by layer,
// each a closed solid with its material and thickness: paving as IfcSlab, soil, mulch and stone as IfcGeographicElement, for IFC4 has no class for them. The plants of a bed are the same class and say VEGETATION,
// as the trees do (ifc.js); those that are alike share one shape (IfcMappedItem), so a hedge of a hundred is not a hundred meshes. The site edge is not written: IFC's own IfcSite is about the land, not the lot.
import { landOf, layersOf } from './ground.js';
import { bedPieces } from './planting.js';
import { quantities } from './solids.js';
import { treeOf, solidsOf } from './trees.js';
import { plantIn } from './plants.js';
import { CELL_IN } from './walls.js';

const IN = 25.4, SF = 92903.04;
// what goes in: the pieces of ground (all of them, or those that were chosen) and the plants of their beds
export function groundPlan(state, bodies, sel, say) {
  const land = landOf(state); if (!land) return null; const P = land.pieces.filter((q) => !sel || sel.has(q.id)), by = new Map(P.map((q) => [q.id, bodies.filter((b) => b.ground && b.id === q.id)])), plants = bedPieces(state).filter((p) => by.has(p.f.bed)); if (!P.length) return null;
  say(P.length, 'piece of ground', 'pieces of ground', 'an outside space with its area, and the layers it is laid of, each with its material', P.map((q) => q.id)); say(plants.length, 'plant in a bed', 'plants in beds', 'its stems, and its leaves as one soft body. Plants that are alike share one shape', plants.map((p) => p.f.id)); return { P, by, plants, ids: [...P.map((q) => q.id), ...plants.map((p) => p.f.id)] };
}
export async function writeGround({ E, I, G, L, N, R, place, mesh, faceted, facts, matOf, st, w, elev, lv, hSt, made, body, step }, plan, state) {
  const inch = ([x, y, z]) => [x / CELL_IN, y / CELL_IN, z], spaces = [], shapes = new Map(), pt = (...v) => E('IfcCartesianPoint', v.map(N)), dir = (...v) => E('IfcDirection', v.map(R)); let n = 0;
  // one plant shape, made once at 0,0,0 of its own
  const one = (p, q) => { const k = `${p.f.kind}|${p.f.plant}|${p.f.tall}|${p.f.w}`, m = shapes.get(q.T) || shapes.set(q.T, new Map()).get(q.T); if (m.has(k)) return m.get(k); const f = { o: [0, 0], d: [1, 0], z: 0 }, { wood, crown } = solidsOf(q.T), S = [...wood, ...(crown ? [crown] : [])], rep = E('IfcShapeRepresentation', body, L('Body'), L('Tessellation'), mesh(S, inch, f, 0)), map = E('IfcRepresentationMap', E('IfcAxis2Placement3D', pt(0, 0, 0), null, null), rep); m.set(k, map); return map; };
  for (const q of plan.P) {
    const key = `${lv}/ground/${q.id}`, B = q.rings[0], c = [0, 1].map((k) => B.reduce((a, p) => a + p[k], 0) / B.length), f = place(st, w(c), [1, 0], elev), inside = [], mine = plan.plants.filter((p) => p.f.bed === q.id), kinds = q.sh.ground.mix || [];
    const h = E('IfcSpace', await G(key), null, L(q.name), null, L(q.is.toUpperCase()), f.h, null, L(q.name), I.IfcElementCompositionEnum.ELEMENT, I.IfcSpaceTypeEnum.EXTERNAL, null); made.push({ cls: 'IfcSpace', id: q.id }); spaces.push(h);
    await facts(key, h, q.id, 'Qto_SpaceBaseQuantities', { NetFloorArea: q.sf * SF }, { Kind: q.is, Area: (q.sf * SF) / 1e6, ...(kinds.length ? { Plants: kinds.map((k) => `${mine.filter((p) => p.f.kind === k.id).length} ${plantIn({ plant: k.plant }).name}`).join(', ') } : {}), Borders: q.edges.map((e) => `${e.name || e.what} ${Math.round(e.ft)} ft`).join(', ') });
    for (const [i, b] of plan.by.get(q.id).entries()) {
      const layer = b.say ? [b.mat, b.say, b.in] : layersOf(q.sh).find((l) => l[0] === b.mat), slab = b.say ? ['asphalt', 'walk'].includes(b.mat) : ['paving', 'asphalt', 'concrete'].includes(q.is) && b.mat === layersOf(q.sh)[0][0], k = `${key}/${i}`, Q = quantities(b.mesh), nm = `${q.name}: ${layer?.[1] || b.mat}`, rep = faceted(mesh([b.mesh], inch, f, 0)), tag = new I.IfcIdentifier(q.id);
      const e = slab ? E('IfcSlab', await G(k), null, L(nm), null, L('PAVING'), f.h, rep, tag, I.IfcSlabTypeEnum.USERDEFINED) : E('IfcGeographicElement', await G(k), null, L(nm), null, L(b.mat.startsWith('line') ? 'MARKING' : q.is === 'bed' || q.is === 'lawn' || b.mat === 'grass' ? 'SOIL' : 'STONE'), f.h, rep, tag, I.IfcGeographicElementTypeEnum.USERDEFINED); made.push({ cls: slab ? 'IfcSlab' : 'IfcGeographicElement', id: q.id }); inside.push(e);
      await facts(k, e, q.id, slab ? 'Qto_SlabBaseQuantities' : null, slab ? { NetArea: Q.footprint * IN * IN, NetVolume: Q.volume * IN ** 3 } : null, { Kind: b.mat, Thickness: Q.height * IN, Volume: (Q.volume * IN ** 3) / 1e9, CoversArea: (Q.footprint * IN * IN) / 1e6 }); E('IfcRelAssociatesMaterial', await G(`${k}/material`), null, null, null, [e], matOf(b.mat));
    }
    for (const p of mine) {
      const t = treeOf(p, state), k = `${lv}/tree/${p.f.id}`, g = place(st, w([(t.at[0] * 12) / CELL_IN, (t.at[1] * 12) / CELL_IN]), [1, 0], elev + t.stand * IN), pl = plantIn(p.f), a = (t.turn * Math.PI) / 2, item = E('IfcMappedItem', one(p, t), E('IfcCartesianTransformationOperator3D', dir(Math.round(Math.cos(a)), -Math.round(Math.sin(a)), 0), dir(Math.round(Math.sin(a)), Math.round(Math.cos(a)), 0), pt(0, 0, 0), null, dir(0, 0, 1)));
      const e = E('IfcGeographicElement', await G(k), null, L(p.def.name), L(pl.name), L('VEGETATION'), g.h, E('IfcProductDefinitionShape', null, null, [E('IfcShapeRepresentation', body, L('Body'), L('MappedRepresentation'), [item])]), new I.IfcIdentifier(p.f.id), I.IfcGeographicElementTypeEnum.USERDEFINED); made.push({ cls: 'IfcGeographicElement', id: p.f.id }); inside.push(e);
      await facts(k, e, p.f.id, null, null, { Kind: 'plant', Species: pl.name, ...(pl.common ? { CommonName: pl.common } : {}), ...(pl.fam ? { Family: pl.fam } : {}), Bed: q.name, Height: p.f.tall * IN, Crown: p.win * IN, GrownHeight: pl.h * 12 * IN, GrownWidth: pl.w * 12 * IN, Placeholder: 'Typical size and habit of its kind: not a surveyed plant' }); if (++n % 40 === 0) await step();
    }
    if (inside.length) E('IfcRelContainedInSpatialStructure', await G(`${key}/holds`), null, null, null, inside, h);
  }
  if (spaces.length) E('IfcRelAggregates', await G(`${lv}/outside`), null, null, null, hSt, spaces);
}
