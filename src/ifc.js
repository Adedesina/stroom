// ifc.js: one level, or some of its walls, as an IFC4 file (2026-12-19, experimental).
//
// Two steps that share one list. ifcPlan() goes through everything on the level and puts each thing in exactly one place: in the file,
// in the file but simplified, or left out with the reason. The export window shows that list. writeIFC() then writes what the plan
// says and nothing else, and stops if the two do not agree, so the window cannot promise what the file does not hold.
//
// Walls go out as extruded outlines with an axis, true arcs as arcs, openings as voids in their host with the door or window in them,
// glass walls as an assembly of panes and members. Stroom measures in 6 in cells with y down the page; IFC here is in millimetres
// with y up, so y changes sign (a flip of the page, not a mirror of the building). Checked by tests/ifc/verify.py with another library.
import { INFILL, infillOf, rowsOf } from './infill.js';
import { plantIn } from './plants.js';
import { isGrown, treeOf, treeSolids } from './trees.js';
import { goodSolids } from './goods.js';
import { isLighting, isSwitch, plugged, lampOf } from './lighting/lamps.js';
import { upOf } from './dormer.js';
import { wallT, wallHs, builtTo, ringArea, CELL_IN, solveWalls, union, intersect } from './walls.js';
import { frame, subPath } from './openings.js';
import { DOOR_H, doorTop, shapedCut, wallPrisms, shapesOf } from './prisms.js';
import { joineryOf, solidsOf as partSolids, OPENS, DOORS } from './joinery.js';
import { doorOf } from './doors.js';
import { panelCut, doorCut, SHAPES } from './pattern.js';
import { plate, mapped } from './loft.js';
import { outline, shaped, widthIn, clip } from './profile.js';
import { isSpline, splineOf } from './curve.js';
import { cutSolid, paneOf, frameSolids, spanOf, bends as bendsAt, inWall } from './form.js';
import { shapesOf as solidsOf, cutLevel, roomOver, slabHits, slabParts, sliceAt, piecesOf, openLeft } from './carve.js';
import { quantities } from './solids.js';
import { groundPlan, writeGround } from './groundifc.js';
import { railOf, railPieces } from './railing.js';
import { raised, fillOf } from './built.js';
import { common } from './csg.js';
import { wordOf } from './shapes.js';
import { framingOf } from './framing.js';
import { madeOf } from './loads.js';
import { frameOf, spot, memberOf, nameOf, holds, propsOf } from './structure.js';
import { gradeOf, secName, outlineOf, widthOf, depthOf, STEEL, isWood } from './sections.js';
import { liftMesh } from './liftparts.js';
import { escMesh } from './escalator.js';
import { garageMesh, GARAGE } from './garage.js';
import { RULES } from './rules.js';
import { DRIVES } from './lifts.js';
import { stairPlan, asRuns, flightProfile, railMesh, stairMesh } from './stairs.js';
import { isMade } from './stairdraw.js';
import { writeStair } from './stairifc.js';

const MM = 152.4, IN = 25.4, C64 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_$';
const s_ = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
// A permanent IFC id: the same project, level and element always give the same one, so a second export updates, not duplicates.
export async function guid(key) {
  const b = new Uint8Array(await crypto.subtle.digest('SHA-1', new TextEncoder().encode('stroom-ifc/' + key))).slice(0, 16);
  b[6] = (b[6] & 15) | 0x50; b[8] = (b[8] & 63) | 128;
  let n = 0n, out = ''; for (const x of b) n = (n << 8n) | BigInt(x);
  for (let i = 0; i < 22; i++) { out = C64[Number(n & 63n)] + out; n >>= 6n; } return out;
}
// Which project this is, for those ids. The moment the drawing was begun is in every copy of it and no edit changes it, so nothing
// has to be added to the drawing.
export const projectKey = (p) => p.uid || (p.branches?.main?.created ? `begun-${p.branches.main.created}` : '');

// what each kind of shape is written as: [class, in words, predefined type, its set of quantities]
const AS = { mass: ['IfcBuildingElementProxy', 'a generic building element', 'ELEMENT', 'Qto_BuildingElementProxyQuantities'], floor: ['IfcSlab', 'a slab', 'FLOOR', 'Qto_SlabBaseQuantities'], roof: ['IfcSlab', 'a roof slab', 'ROOF', 'Qto_SlabBaseQuantities'], wall: ['IfcWall', 'a wall of its own shape', 'NOTDEFINED', 'Qto_WallBaseQuantities'], column: ['IfcColumn', 'a column', 'COLUMN', 'Qto_ColumnBaseQuantities'], beam: ['IfcBeam', 'a beam', 'BEAM', 'Qto_BeamBaseQuantities'], rail: ['IfcRailing', 'a railing', 'NOTDEFINED', 'Stroom_Quantities'], trim: ['IfcCovering', 'a covering', 'MOLDING', 'Stroom_Quantities'], planter: ['IfcFurniture', 'furniture', 'NOTDEFINED', 'Stroom_Quantities'], bench: ['IfcFurniture', 'furniture', 'NOTDEFINED', 'Stroom_Quantities'], panel: ['IfcPlate', 'a plate', 'NOTDEFINED', 'Qto_PlateBaseQuantities'] };
// The walls of the dormers are solved by themselves (dormer.js). Here they stand among the others: each question about a wall goes to the walls it was solved with
const among = (geo, ups, of) => ({ ...geo, walls: new Map([...geo.walls, ...ups.flatMap((u) => [...of(u).walls])]) });
function cutsAll(K, ups, state) {
  if (!ups.length) return K; const by = new Map(), U = ups.map((u) => [u, cutLevel(state, u.geo, null, { all: true })]); for (const [u, k] of U) for (const id of u.geo.walls.keys()) by.set(id, k); const of = (id) => (by.has(id) ? by.get(id) : K), F = (k, none) => (id, ...r) => of(id)?.fit?.[k](id, ...r) ?? none, C = new Map([K, ...U.map((q) => q[1])].flatMap((k) => (k?.cuts || []).map((c) => [c.id, c])));
  return { cuts: [...C.values()], hits: (id) => of(id)?.hits(id) || [], changed: (id) => !!of(id)?.changed(id), heads: (id) => of(id)?.heads(id) || [], piece: (m, id) => of(id)?.piece(m, id) ?? m, wall: (m, ids) => of([...(ids || [])][0])?.wall(m, ids) ?? m, fit: { key: 'all', own: F('own', false), taller: F('taller', false), top: F('top', 0), lost: F('lost', []), marks: F('marks', []), at: (g, p) => of(g.id)?.fit?.at(g, p) ?? Infinity, off: (m, id, ...r) => of(id)?.fit?.off(m, id, ...r) ?? m, piece: (m, id, ...r) => of(id)?.fit?.piece(m, id, ...r) ?? m } };
}
// ---------- the plan: what goes, what is simplified, what stays ----------
// level: { id, name, elev, slab, height, over } in inches · only: ids the person selected, or null for the whole level
// above: how many other levels there are · stairs, lifts: how many this level has
export function ifcPlan({ state, A, level, slabRings = [], uid, only = null, others = 0, stairs = 0, lifts = 0, curves = [] }) {
  const ups = upOf(state).filter((u) => !u.hide), onRoof = new Map(ups.flatMap((u) => [...u.geo.walls.keys()].map((id) => [id, u]))); if (ups.length) A = { ...A, geo: among(A.geo, ups, (u) => u.geo), wins: [...A.wins, ...ups.flatMap((u) => u.G.filter((g) => g.kind === 'window'))], solids: [...(A.solids || []), ...ups.flatMap((u) => u.G.filter((g) => g.kind === 'solid'))] };
  const plan = { up: onRoof, state, A, level, uid, part: !!only, walls: [], opens: [], slab: null, curves, inFile: [], simpler: [], out: [], stop: null, ready: new Set() };
  const say = (list, n, what, why = '', ids = []) => { if (n) list.push({ n, what, why, ids }); };
  if (!state.shell.open) { plan.stop = 'This is a built-in test room, not a drawing. Its outer walls are fixed, so it cannot be exported.'; return plan; }
  const sel = only && new Set([...only, ...ups.filter((u) => only.includes(u.para ? u.on : u.id)).flatMap((u) => [...u.geo.walls.keys()])]), all = Object.values(state.walls), gross = among(solveWalls(state, []), ups, (u) => solveWalls(u.state, [])), doorsAll = A.doors.filter((g) => !g.entry && !g.lift && state.doors[g.id]), winsAll = A.wins.filter((g) => !g.virtual || g.from), liftDoors = A.liftDoors || [];
  plan.net = among(solveWalls(state, [...A.doors, ...A.wins, ...liftDoors].filter((g) => g.valid && !g.inside && !onRoof.has(g.wall))), ups, (u) => u.geo); plan.gross = gross;
  const want = all.filter((w) => !sel || sel.has(w.id)), buried = [];
  for (const w of want) {
    const rings = gross.walls.get(w.id)?.rings.filter((r) => Math.abs(ringArea(r)) > 1e-3) || [];
    if (!rings.length) { buried.push(w.id); continue; }
    if (w.under) { const c = level.height - level.over, K = cutLevel(state, A.geo, c); if (K?.hits(w.id).length && !piecesOf(A.geo, w.id, c).some((m) => K.piece(m, w.id).t.length)) { say(plan.out, 1, 'wall', 'the stair over it leaves nothing of it', [w.id]); continue; } }
    plan.walls.push({ w, rings, as: w.kind === 'curtain' || w.kind === 'glass' ? 'glass' : w.kind === 'guard' ? 'guard' : 'wall' });
  }
  const has = new Map(plan.walls.map((x) => [x.w.id, x])), bad = [], far = [];
  for (const g of [...doorsAll, ...winsAll]) {
    const mine = !sel || sel.has(g.id) || sel.has(g.wall); if (!mine) continue;
    if (!g.valid) bad.push(g); else if (!has.has(g.wall)) far.push(g); else plan.opens.push({ g, as: has.get(g.wall).as === 'glass' ? 'part' : 'hole' });
  }
  plan.solids = (A.solids || []).filter((g) => g.valid && has.has(g.wall) && (!sel || sel.has(g.id) || sel.has(g.wall))); const notMade = (A.solids || []).filter((g) => !g.valid && (!sel || sel.has(g.id) || sel.has(g.wall)));
  const shafts = liftDoors.filter((g) => g.valid && has.has(g.wall)); for (const g of shafts) plan.opens.push({ g, as: has.get(g.wall).as === 'glass' ? 'gap' : 'hole', bare: true });
  const big = slabRings.filter((r) => Math.abs(ringArea(r)) > 0.01);
  if (!sel && big.length) plan.slab = big;
  plan.cut = cutsAll(cutLevel(state, ups.length ? { ...A.geo, walls: new Map([...A.geo.walls].filter(([id]) => !onRoof.has(id))) } : A.geo, level.height - level.over, { all: true }), ups, state); { const K = cutLevel(state, A.geo, level.height - level.over, { all: true }), L = openLeft(A.geo, K); if (L !== A.geo) { const ids = (G) => new Set([...G.walls.values()].flatMap((g) => g.openings.map((o) => o.id))), has = ids(L), was = ids(A.geo); plan.opens = plan.opens.filter((o) => !was.has(o.g.id) || has.has(o.g.id)); } } const above = []; if (plan.cut?.fit) plan.opens = plan.opens.filter((o) => { if (o.bare || o.g.from) return true; const low = (o.low = sunk(plan, o.g)); if (!low || low.list.length) return true; above.push(o.g); return false; });
  const kind = (k) => plan.walls.filter((x) => (k === 'curtain' || k === 'glass' ? x.w.kind === k : x.as === k)), ids = (l) => l.map((x) => x.w?.id || x.g?.id || x.id), dn = plan.opens.filter((o) => !o.bare && o.g.kind === 'door'), wn = plan.opens.filter((o) => o.g.kind === 'window' && o.g.fill !== 'none'), on = plan.opens.filter((o) => o.g.fill === 'none');
  plan.n = { walls: plan.walls.length, doors: dn.length, wins: wn.length };
  // shapes (carve.js): each body goes as what it is, with its joins and cuts made. A cut goes as an opening in each wall it goes through, and in the slab
  const Q = solidsOf(state); plan.shapes = Q.bodies.filter((b) => !b.ground && b.mesh.t.length && (!sel || b.ids.some((i) => sel.has(i)))); plan.gone = [];
  for (const { w, as } of [...plan.walls]) for (const id of plan.cut?.hits(w.id) || []) if ((state.stairs?.[id] || state.wins?.[id]) && as !== 'glass' && as !== 'guard') plan.ready.add(w.id); else if (!memberOf(state, id)) plan.gone.push({ id, wall: w.id, as });      // a wall that ends under a stair goes as what is left of it
  { const left = plan.slab && slabParts(state, plan.slab, -level.slab, 0); if (left && !left.length) { plan.slab = null; say(plan.out, 1, 'floor slab', 'a cut takes all of it away'); } }
  // a wall under a roof is written as it is fitted to it, with its holes already made (carve.js)
  plan.roofed = plan.walls.filter((x) => plan.cut?.fit?.own(x.w.id)); for (const { w, as } of plan.roofed) if (as !== 'glass') plan.ready.add(w.id);
  const slabCut = plan.slab ? slabHits(state, plan.slab, -level.slab, 0) : []; for (const c of slabCut) plan.gone.push({ id: c.id, wall: 'slab', as: 'slab', mesh: c.mesh });
  plan.railed = new Set(plan.walls.filter((x) => x.as === 'guard' && railOf(x.w)).map((x) => x.w.id)); for (const id of plan.railed) plan.ready.add(id);      // bars, wires, boards or glass: its gaps are gaps between them
  plan.ground = groundPlan(state, Q.bodies, sel, (n, what, many, why, ids) => n && plan.inFile.push({ n, what, many, why, ids }));
  if (!plan.walls.length && !plan.shapes.length && !plan.ground) { plan.stop = only ? 'Nothing you selected can go in an IFC file yet. Select at least one wall, shape, column or beam.' : 'There are no walls, shapes, columns or beams on this level yet.'; }
  for (const [k, [, what_]] of Object.entries(AS)) { const L = plan.shapes.filter((b) => (b.as || 'mass') === k); say(plan.inFile, L.length, k === 'mass' ? 'solid shape' : `${wordOf({ as: k })} drawn as a shape`, `${what_}, with its volume. Curves are flat faces`, L.flatMap((b) => b.ids)); }
  const real = plan.gone.filter((q) => q.as !== 'glass'), glassy = plan.gone.filter((q) => q.as === 'glass'), n = (L) => new Set(L.map((q) => q.id)).size, idsOf = (L) => [...new Set(L.map((q) => q.id))];
  say(plan.inFile, n(real), 'cut', 'an opening in each wall and slab it goes through', idsOf(real)); say(plan.simpler, n(glassy), 'cut through glass', 'the glass wall is written whole, without this cut', idsOf(glassy));
  for (const q of real) if (q.as !== 'slab' && ((F) => F.arc || F.spline)(frame(state.walls[q.wall]))) plan.ready.add(q.wall);
  for (const w of Q.wrong) if (!sel || sel.has(w.id)) say(plan.out, 1, 'shape', `it cannot be made: ${w.say}`, [w.id]);

  // columns and beams (framing.js): each joist is a beam of its own, as it is built. What is round a core goes as a covering
  { const B = framingOf(state).bodies.filter((b) => b.mesh.t.length && !b.hide && (!sel || sel.has(b.id))); plan.members = B; const of = (f) => [...new Set(B.filter((b) => b.part === 'core' && f(b)).map((b) => b.id))], n = (f) => B.filter((b) => b.part === 'core' && f(b)).length, one = (r) => (b) => b.el.role === r, col = (b) => b.as === 'column', wrap = (b) => b.part === 'out';
    const its = 'its section, what it is made of, its length and whether it carries'; say(plan.inFile, n(col), 'column', `written as a column: ${its}`, of(col)); say(plan.inFile, n(one('beam')), 'beam', `written as a beam: ${its}`, of(one('beam'))); say(plan.inFile, n(one('joist')), 'joist', 'each is a beam of its own', of(one('joist'))); say(plan.inFile, n(one('lintel')), 'lintel', 'written as a beam', of(one('lintel')));
    say(plan.inFile, B.filter(wrap).length, 'casing round a column or beam', 'a covering of its own', [...new Set(B.filter(wrap).map((b) => b.id))]); const bars = B.filter((b) => b.part === 'core' && b.el.sec.mat === 'concrete' && b.el.sec.bars); say(plan.simpler, bars.length, 'concrete column or beam', 'its bars are in the file as numbers, not as solids', [...new Set(bars.map((b) => b.id))]); const poc = B.some((b) => b.as === 'beam' && b.part === 'core' && frameOf(state).of(b.id).some((l) => l.props.some((p) => p.k === 'wall'))); if (poc) plan.simpler.push({ n: 0, what: 'Beam ends in walls', why: 'the wall is written whole, without a pocket: the beam and the wall share that place', ids: [] });
    if (B.length && plan.stop?.startsWith('There are no walls')) plan.stop = null; if (B.length && plan.stop?.startsWith('Nothing you selected')) plan.stop = null; }

  // in the file
  say(plan.inFile, kind('wall').length, 'solid wall', 'thickness, height and line', ids(kind('wall'))); say(plan.inFile, kind('curtain').length, 'curtain wall', 'glass, mullions and transoms', ids(kind('curtain')));
  say(plan.inFile, kind('glass').length, 'glass wall', 'written as a curtain wall', ids(kind('glass'))); say(plan.inFile, kind('guard').length, 'guard', 'written as a railing', ids(kind('guard')));
  say(plan.inFile, dn.filter((o) => o.as === 'hole').length, 'door', 'in a hole in its wall', ids(dn.filter((o) => o.as === 'hole'))); say(plan.inFile, wn.filter((o) => o.as === 'hole').length, 'window', 'in a hole in its wall', ids(wn.filter((o) => o.as === 'hole')));
  const up = [...wn, ...on].filter((o) => o.g.from), tall = [...wn, ...on].filter((o) => !o.g.from && o.g.head > level.height + 0.05 && !plan.cut?.fit?.taller(o.g.wall)); say(plan.inFile, up.length, 'opening from a level below', `the part that comes up through this level's walls. The rest is in the file of ${[...new Set(up.map((o) => o.g.from.name))].join(', ')}`, ids(up)); say(plan.simpler, tall.length, 'tall opening', 'the part on this level. What goes on above the floor is in the file of the next level', ids(tall));
  say(plan.inFile, on.length, 'opening', 'nothing in it: a hole in its wall, with its true outline', ids(on));
  const pt = plan.opens.filter((o) => o.as === 'part'); say(plan.inFile, pt.length, 'door in glass', 'a part of its glass wall', ids(pt));
  if (plan.slab) say(plan.inFile, 1, 'floor slab', 'the slab this level stands on, with its openings');

  // simplified
  const spl = plan.walls.filter((x) => isSpline(x.w)), stray = Math.max(0, ...spl.map((x) => bendOff(x.w))) * MM;
  const plainW = wn.filter((o) => !o.g.form?.o.frame && !o.g.form?.o.outs?.length && !inGlassDoor(A, o.g)); say(plan.simpler, dn.length + plainW.length, 'door or window', "with its frame, sash or leaf, sill, lintel and trim, in usual sizes: not a maker's product", ids([...dn, ...plainW]));
  const bare = wn.filter((o) => !o.g.form?.o.frame && !plainW.includes(o)), fr = wn.filter((o) => o.g.form?.o.frame); say(plan.simpler, bare.length, 'window', 'a plain pane: no frame', ids(bare)); say(plan.inFile, fr.length, 'window with a frame', 'frame, posts, rails and each pane as solids in one window', ids(fr));
  const din = wn.filter((o) => inGlassDoor(A, o.g)); say(plan.inFile, din.length, 'door in an arch or window', 'an object of its own, in the same hole as its glass', ids(din));
  const cutF = plan.opens.filter((o) => o.g.form?.ok && o.g.form.o.outs?.length); say(plan.simpler, cutF.length, 'opening with more than one outline', 'the hole runs between its outlines as drawn. Curves are flat faces, at most 0.05 in off', ids(cutF));
  for (const { g } of cutF) if (((F) => F.arc || F.spline)(frame(state.walls[g.wall]))) plan.ready.add(g.wall);
  { const under = new Set(plan.roofed.map((x) => x.w.id)), made = 'written with its holes already made, in flat faces. Its openings are in the file, but moving one there does not move the hole', L = [...plan.ready].filter((i) => !under.has(i) && !plan.railed.has(i)), solid = plan.roofed.filter((x) => x.as !== 'glass').map((x) => x.w.id); say(plan.simpler, L.length, 'wall under a stair, or curved wall with such an opening or cut', made, L); say(plan.simpler, solid.length, 'wall fitted to the roof over it', made, solid); }
  say(plan.inFile, plan.solids.length, 'solid on a wall', 'a generic building element: its true shape in flat faces', ids(plan.solids)); say(plan.out, notMade.length, 'solid on a wall', 'its shape cannot be made', ids(notMade));
  { const low = kind('guard').filter((x) => !railOf(x.w)); say(plan.simpler, low.length, 'guard', 'a plain solid panel, as Stroom draws it', ids(low)); }
  say(plan.simpler, spl.length, 'free curve', `short straight lines, up to ${Math.max(0.1, Math.ceil(stray * 10) / 10).toFixed(1)} mm off the curve. Circular arcs stay true arcs`, ids(spl));
  say(plan.simpler, kind('wall').filter((x) => !x.w?.made).length, 'solid wall', 'one layer, material "Unspecified": nobody said what it is made of');

  const thru = inGlass(plan.walls); if (thru.length) plan.simpler.push({ n: thru.length, what: 'wall or column in a glass wall', many: 'walls or columns in a glass wall', why: 'the glass runs on through, as drawn, so two solids share that place', ids: thru });

  // left out
  say(plan.out, above.length, 'door or window', 'all of it stands above the roof over its wall', ids(above));
  say(plan.out, bad.length, 'door or window', 'does not fit on its wall', ids(bad)); say(plan.out, far.length, 'door or window', 'its wall is not in the file', ids(far)); say(plan.out, buried.length, 'wall', 'hidden inside another wall: no shape of its own to write', buried);
  say(plan.out, shafts.length, 'lift door', 'its hole in the wall is in the file');
  if (sel) {
    const other = all.length - want.length; say(plan.out, other, 'other wall on this level', 'not selected'); say(plan.out, [...doorsAll, ...winsAll].filter((g) => !sel.has(g.id) && !sel.has(g.wall)).length, 'door or window', 'in walls that are not selected'); if (slabRings.length) say(plan.out, 1, 'floor slab', 'goes with a whole level only');
    if (plan.walls.length && other) plan.simpler.push({ n: 0, what: 'Corners', why: 'ends stay cut to fit the neighbours that are not in the file', ids: [] });
  }
  // grown trees (trees.js): the limbs and one soft body for the leaves
  plan.trees = A.furn.filter((p) => isGrown(p.f) && !p.f.hide && (!sel || sel.has(p.f.id))); say(plan.inFile, plan.trees.length, 'tree', 'its stems and limbs, and its crown as one soft body: single leaves are not written', plan.trees.map((p) => p.f.id));
  // lights that are wired, and switches (lighting/). A lamp with a plug is furniture
  plan.lights = A.furn.filter((p) => isLighting(p.f) && !plugged(p.f) && !p.f.hide && (!sel || sel.has(p.f.id))); { const S_ = plan.lights.filter((p) => isSwitch(p.f)), L_ = plan.lights.filter((p) => !isSwitch(p.f)); say(plan.inFile, L_.length, 'light', 'its shape, lumens, warmth, watts, beam and the letter of its switch', L_.map((p) => p.f.id)); say(plan.inFile, S_.length, 'light switch', 'with its letter. Which wires run where is not written', S_.map((p) => p.f.id)); plan.inFile.filter((o) => o.what === 'light switch' && o.n !== 1).forEach((o) => { o.many = 'light switches'; }); }
  const runs = Object.keys(state.cases || {}).filter((i) => !sel || sel.has(i)); say(plan.out, runs.length, 'closet or cabinet run', 'not supported yet', runs);
  const roofs = Object.keys(state.roofs || {}).filter((i) => !sel || sel.has(i)); say(plan.out, roofs.length, 'pitched roof', 'not supported yet. The walls under it are in the file at their flat height, without gables', roofs);
  const wired_ = new Set(plan.lights.map((p) => p.f.id)), furn = Object.keys(state.furn).filter((i) => !isGrown(state.furn[i]) && !wired_.has(i)); say(plan.out, sel ? furn.filter((i) => sel.has(i)).length : furn.length, 'piece of furniture', 'not supported yet', furn); plan.out.filter((o) => o.what === 'piece of furniture' && o.n !== 1).forEach((o) => { o.many = 'pieces of furniture'; });
  // stairs go in whole: the stair, its flights, landings and railings, on the level they start from (the opening they climb
  // through is in the slab of the level above, and so in that level's file)
  plan.stairs = (A.stairs || []).filter((p) => !p.lift && !p.esc && state.stairs?.[p.id] && (!sel || sel.has(p.id))); void stairs;
  const real_ = plan.stairs.filter((p) => isMade(p)), old_ = plan.stairs.filter((p) => !isMade(p)); say(plan.inFile, old_.length, 'stair', 'its flights, landings and railings, with what they are made of', old_.map((p) => p.id));
  say(plan.inFile, real_.length, 'stair', 'every part of it, with its material and volume. Solid sides are written as guards, not walls. Not engineered: engineer to check', real_.map((p) => p.id));
  plan.escs = (A.stairs || []).filter((p) => p.esc && state.stairs?.[p.id] && (!sel || sel.has(p.id)));
  say(plan.inFile, plan.escs.length, 'escalator', 'its truss, steps, floor plates, glass and handrails', plan.escs.map((p) => p.id)); if (level.elev === 0) say(plan.out, plan.escs.length, 'escalator pit', 'its sizes travel as numbers on the escalator');
  plan.lifts = (A.stairs || []).filter((p) => p.lift && state.stairs?.[p.id] && (!sel || sel.has(p.id)));
  say(plan.inFile, plan.lifts.length, 'lift', 'its car and doors, with its rails, weight or jacks when its kind is known', plan.lifts.map((p) => p.id));
  const shafted = plan.lifts.filter((p) => p.drive); say(plan.out, shafted.length, 'lift pit and shaft head', 'its sizes travel as numbers on the lift; walls round it are the ones you drew', shafted.map((p) => p.id)); plan.out.filter((o) => o.what === 'lift pit and shaft head').forEach((o) => { o.many = 'lift pits and shaft heads'; });
  if (!sel) say(plan.out, lifts - plan.lifts.length, 'lift', 'starts on a lower level, and goes in that level\'s file');
  if (!sel) { const rooms = A.rooms.filter((r) => r.area >= 6 && !r.out).length; say(plan.out, rooms, 'room', 'names, uses and areas: not supported yet'); }
  say(plan.out, others, 'other level', 'one level per file for now');
  plan.out.push({ n: 0, what: 'Dimension lines, the site and the lot', why: 'sizes travel as numbers on each element', ids: [] });
  if (!uid) plan.simpler.push({ n: 0, what: 'Ids', why: 'this old drawing has no start date, so ids for the project, level and slab may match those of another such drawing', ids: [] });
  return plan;
}
// of a section's rings: the outer less what is hollow. And how far a beam reaches between two things that hold it, at most
const area2 = (R) => Math.abs(R.reduce((a, r) => a + r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2, 0));
const longest = (l) => { const x = l.props.filter((p) => !p.bare).map((p) => p.x); return Math.max(...(x.length > 1 ? x.slice(1).map((q, i) => q - x[i]) : [l.x1 - l.x0])); };
// the door that stands in a glazed opening, as the plan solved it
const inGlassDoor = (A, g) => (g.fill === 'none' ? null : A.doors.find((d) => d.inside === g.id && d.valid) || null);
// more than one of a thing: the noun takes the s, not what is said about it ("2 walls fitted to the roof over them")
const manyOf = (t) => { const [, head, rest] = /^(.*?)( (?:in|on|of|with|from|through|drawn|fitted|over)\b.*)?$/.exec(t); return `${head.split(' or ').map((w) => `${w}s`).join(' or ')}${(rest || '').replace(/ as a shape$/, ' as shapes').replace(/ over it$/, ' over them')}`; };
export const lineOf = (o) => (o.n ? `${o.n} ${o.n === 1 ? o.what : o.many || manyOf(o.what)}` : o.what);
// how far the short straight pieces of a free curve stand off it, in cells: the middle of the longest, tightest piece, on the outer face
function bendOff(w) { const { P, K } = splineOf(w), h = (w.thick ?? 4.5) / CELL_IN / 2; let m = 0; for (let i = 1; i < P.length; i++) { const L = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]), k = Math.max(Math.abs(K[i]), Math.abs(K[i - 1])); m = Math.max(m, (L * L * k * (1 + h * k)) / 8); } return m; }
// solid walls that stand in the line of a glass wall: the glass is drawn, and written, right through them
const inRing = (p, r) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > p[1]) !== (r[j][1] > p[1]) && p[0] < ((r[j][0] - r[i][0]) * (p[1] - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
function inGlass(walls) { const hit = new Set(); for (const g of walls.filter((x) => x.as === 'glass')) { const F = frame(g.w), n = Math.max(2, Math.ceil(F.L * 2)); for (let i = 1; i < n; i++) { const p = F.at((F.L * i) / n).p; for (const x of walls) if (x.as !== 'glass' && !hit.has(x.w.id) && x.rings.some((r) => inRing(p, r))) hit.add(x.w.id); } } return [...hit]; }

// A door or window that stands out of the roof over it: its leaf or its glass, less what is over the roof, as 3D shows it (inches). null: all of it is under the roof
function sunk(plan, g) {
  const fit = plan.cut?.fit, G = plan.A.geo.walls.get(g.wall), door = g.kind === 'door', o = door ? { s: g.s0, width: g.s1 - g.s0, sill: 0, head: g.head ?? DOOR_H * 12 } : plan.state.wins[g.id]; if (!fit?.own(g.wall) || !G || !o || o.fill === 'none' || (roomOver(plan.cut, G, o) ?? 0) > -0.05) return null;
  const F = frame(G.w), k = 1.75 / CELL_IN / 2, all = door ? raised([[[g.s0, k], [g.s1, k], [g.s1, -k], [g.s0, -k]].map(([s, e]) => { const q = F.at(s); return [q.p[0] + q.n[0] * e, q.p[1] + q.n[1] * e]; })], 0, o.head).filter((m) => !m.say) : fillOf({ walls: new Map([[g.wall, { ...G, openings: G.openings.filter((q) => q.id === g.id) }]]) }, plan.up?.has(g.wall) ? null : plan.level.height - plan.level.over, fit).map((p) => p.mesh);
  return { list: all.map((m) => ({ id: 'pane', mesh: fit.piece(m, g.wall) })).filter((p) => p.mesh.t.length), to: ([a, b, z]) => [a / CELL_IN, b / CELL_IN, z] };
}

// ---------- the file ----------
// onStep(done, total) is called as it goes and may be async; signal (an AbortSignal) stops it and nothing is returned
let loading = null;
const library = () => (loading ||= import('../vendor/web-ifc/web-ifc-api.js').catch((e) => { loading = null; throw e; }));
export async function writeIFC(plan, { name = 'Stroom project', signal = null, onStep = null } = {}) {
  if (plan.stop) throw new Error(plan.stop);
  const W = await library(), { state, level, uid, net } = plan;
  const api = new W.IfcAPI(); api.SetWasmPath(new URL('../vendor/web-ifc/', import.meta.url).pathname, true); await api.Init(undefined, true);
  const m = api.CreateModel({ schema: W.Schemas.IFC4, name: `${name}.ifc`, description: ['ViewDefinition [notYetAssigned]'], authors: [''], organizations: [''], authorization: '' });
  try {
  const I = W.IFC4, ids = {}, made = [], total = plan.walls.length + plan.opens.length + (plan.stairs || []).length + (plan.shapes || []).length + (plan.trees || []).length + (plan.lights || []).length + Math.floor((plan.ground?.plants.length || 0) / 40) + (plan.members || []).length + (plan.lifts || []).length + (plan.escs || []).length + 1; let done = 0;
  const step = async () => { done++; if (onStep) await onStep(done, total); if (signal?.aborted) throw new DOMException('Cancelled', 'AbortError'); };
  const E = (cls, ...a) => { const o = new I[cls](...a); try { api.WriteLine(m, o); } catch (e) { throw new Error(`Could not write ${cls}: ${e.message}`); } return new W.Handle(o.expressID); };
  const L = (v) => new I.IfcLabel(v), T = (v) => (v ? new I.IfcText(v) : null), N = (v) => new I.IfcLengthMeasure(v), P = (v) => new I.IfcPositiveLengthMeasure(v), R = (v) => new I.IfcReal(v);
  const G = async (key) => { const full = `${uid}/${key}`; if (ids[key]) throw new Error('two elements share the key ' + key); return new I.IfcGloballyUniqueId(ids[key] = await guid(full)); };
  const pt = (...v) => E('IfcCartesianPoint', v.map(N)), dir = (...v) => E('IfcDirection', v.map(R));

  // ---- frames: each element has its own origin and x axis; w() takes a Stroom point (cells) to world millimetres ----
  const w = (p) => [p[0] * MM, -p[1] * MM], wd = (d) => [d[0], -d[1]], rot = (d) => [-d[1], d[0]];
  const into = (f) => (q) => { const a = [q[0] - f.o[0], q[1] - f.o[1]], n = rot(f.d); return [a[0] * f.d[0] + a[1] * f.d[1], a[0] * n[0] + a[1] * n[1]]; };
  const place = (parent, o, d, z) => {
    const q = parent ? into(parent)(o) : o, pd = parent ? parent.d : [1, 0], rd = [d[0] * pd[0] + d[1] * pd[1], d[1] * pd[0] - d[0] * pd[1]];
    return { o, d, z, h: E('IfcLocalPlacement', parent?.h || null, E('IfcAxis2Placement3D', pt(q[0], q[1], z - (parent?.z || 0)), dir(0, 0, 1), dir(rd[0], rd[1], 0))) };
  };
  const mm = new I.IfcSIUnit(I.IfcUnitEnum.LENGTHUNIT, I.IfcSIPrefix.MILLI, I.IfcSIUnitName.METRE); api.WriteLine(m, mm);
  const unit = (t, n) => E('IfcSIUnit', I.IfcUnitEnum[t], null, I.IfcSIUnitName[n]);
  const units = E('IfcUnitAssignment', [new W.Handle(mm.expressID), unit('AREAUNIT', 'SQUARE_METRE'), unit('VOLUMEUNIT', 'CUBIC_METRE'), unit('PLANEANGLEUNIT', 'RADIAN')]);
  const north = (state.site?.north || 0) * Math.PI / 180;      // plan up faces this many degrees east of north
  const ctx = E('IfcGeometricRepresentationContext', null, L('Model'), new I.IfcDimensionCount(3), R(1e-5), E('IfcAxis2Placement3D', pt(0, 0, 0), null, null), dir(-Math.sin(north), Math.cos(north)));
  const sub = (id, v) => E('IfcGeometricRepresentationSubContext', L(id), L('Model'), ctx, null, I.IfcGeometricProjectionEnum[v], null);
  const body = sub('Body', 'MODEL_VIEW'), axis = sub('Axis', 'GRAPH_VIEW');

  // ---- outlines ----
  // pts: [x, y] in mm, arcs: the points that are the middle of an arc from the point before to the point after
  const curve2 = (pts, mids, f, closed = true) => {
    const q = pts.map(into(f)); if (closed) { let a = 0; q.forEach((p, i) => { const b = q[(i + 1) % q.length]; a += p[0] * b[1] - b[0] * p[1]; }); if (a < 0) { q.reverse(); mids = new Set([...mids].map((i) => q.length - 1 - i)); } }
    // (web-ifc 0.0.81 cannot write IfcArcIndex, so arcs are trimmed circles in a composite curve, which older readers know too)
    const n = q.length, xy = (p) => pt(p[0], p[1]); if (!mids.size) return E('IfcPolyline', (closed ? [...q, q[0]] : q).map(xy).map((h, k, all) => (closed && k === n ? all[0] : h)));
    const start = [...q.keys()].find((i) => !mids.has(i)), at = (k) => q[(start + k) % n], seg = [], D = new I.IfcBoolean(true), add = (c) => seg.push(E('IfcCompositeCurveSegment', I.IfcTransitionCode.CONTINUOUS, D, c));
    for (let k = 0; k < (closed ? n : n - 1);) {
      if (!mids.has((start + k + 1) % n)) { add(E('IfcPolyline', [xy(at(k)), xy(at(k + 1))])); k++; continue; }
      const [a, b, c] = [at(k), at(k + 1), at(k + 2)], d = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1])), s = [a, b, c].map((p) => p[0] ** 2 + p[1] ** 2);
      const o = [(s[0] * (b[1] - c[1]) + s[1] * (c[1] - a[1]) + s[2] * (a[1] - b[1])) / d, (s[0] * (c[0] - b[0]) + s[1] * (a[0] - c[0]) + s[2] * (b[0] - a[0])) / d];
      const ang = (p) => (Math.atan2(p[1] - o[1], p[0] - o[0]) + 2 * Math.PI) % (2 * Math.PI), trim = (p) => [new I.IfcParameterValue(ang(p))];
      add(E('IfcTrimmedCurve', E('IfcCircle', E('IfcAxis2Placement2D', pt(o[0], o[1]), null), P(Math.hypot(a[0] - o[0], a[1] - o[1]))), trim(a), trim(c), new I.IfcBoolean(d > 0), I.IfcTrimmingPreference.PARAMETER)); k += 2;
    }
    return E('IfcCompositeCurve', seg, new I.IfcLogical("F"));
  };
  // the band along a wall's path from s0 to s1, half a thickness each side: a true arc stays an arc
  const strip = (F, s0, s1, half) => {
    const A = F.at(s0), B = F.at(s1), most = F.arc ? F.arc.R * 0.98 : Infinity, off = (f, k0) => { const k = Math.max(-most, Math.min(most, k0)); return w([f.p[0] + f.n[0] * k, f.p[1] + f.n[1] * k]); };      // never past the centre of a tight curve
    if (F.arc) { const M = F.at((s0 + s1) / 2); return [[off(A, half), off(M, half), off(B, half), off(B, -half), off(M, -half), off(A, -half)], new Set([1, 4])]; }
    if (F.spline) { const n = Math.max(8, Math.ceil((s1 - s0) * 2)), k = Array.from({ length: n + 1 }, (_, i) => F.at(s0 + ((s1 - s0) * i) / n)); return [[...k.map((f) => off(f, half)), ...k.reverse().map((f) => off(f, -half))], new Set()]; }
    return [[off(A, half), off(B, half), off(B, -half), off(A, -half)], new Set()];
  };
  // a solved outline (cells) came out of the plan as short chords: runs of points on a wall's own circle go back to one arc
  const circles = [...Object.values(state.walls), ...plan.curves].flatMap((x) => { const F = frame(x); return F.arc ? [1, -1].map((s) => ({ c: F.arc.ctr, r: F.arc.R + s * wallT(x) / 2 })) : []; });
  const refit = (ring) => {
    const n = ring.length, on = (p, k) => Math.abs(Math.hypot(p[0] - k.c[0], p[1] - k.c[1]) - k.r) < 0.004, out = [], mids = new Set();
    const runs = []; for (const k of circles) { const f = ring.map((p) => on(p, k)); if (f.every(Boolean)) continue; for (let i = 0; i < n; i++) if (f[i] && !f[(i + n - 1) % n]) { let e = 0; while (f[(i + e + 1) % n]) e++; if (e >= 3) runs.push({ i, e, k }); } }
    if (!runs.length) return tidy(ring.map(w), mids);
    const first = runs[0].i; let j = 0; const snap = (p, k) => { const d = Math.hypot(p[0] - k.c[0], p[1] - k.c[1]); return [k.c[0] + (p[0] - k.c[0]) * k.r / d, k.c[1] + (p[1] - k.c[1]) * k.r / d]; };
    while (j < n) {
      const i = (first + j) % n, r = runs.find((x) => x.i === i); if (!r) { out.push(w(ring[i])); j++; continue; }
      const a = snap(ring[i], r.k), b = snap(ring[(i + r.e) % n], r.k); out.push(w(a)); mids.add(out.length);
      out.push(w(snap(ring[(i + Math.floor(r.e / 2)) % n], r.k))); j += r.e;      // the middle: a point of the ring itself, on the arc (the chord's middle is the centre of a half circle); the end point is pushed on the next turn
      if (j < n && !runs.some((x) => x.i === (i + r.e) % n)) { out.push(w(b)); j++; }
    }
    return tidy(out, mids);
  };
  // points that only divide a straight edge (a joint between two walls) are dropped, so an edge is one line to edit
  const tidy = (P, mids) => {
    let q = P.map((p, i) => ({ p, mid: mids.has(i) })).filter((a, i, all) => { const b = all[(i + 1) % all.length]; return a.mid || b.mid || Math.hypot(a.p[0] - b.p[0], a.p[1] - b.p[1]) > 0.05; }), again = true;
    while (again && q.length > 3) { again = false; for (let i = 0; i < q.length; i++) { const a = q[(i + q.length - 1) % q.length], b = q[(i + 1) % q.length], c = q[i]; if (a.mid || b.mid || c.mid) continue; const d = [b.p[0] - a.p[0], b.p[1] - a.p[1]], n = Math.hypot(...d); if (n > 1e-9 && Math.abs(d[0] * (c.p[1] - a.p[1]) - d[1] * (c.p[0] - a.p[0])) / n < 0.02) { q.splice(i, 1); again = true; break; } } }
    return [q.map((x) => x.p), new Set(q.flatMap((x, i) => (x.mid ? [i] : [])))];
  };
  const profile = ([pts, mids], f) => E('IfcArbitraryClosedProfileDef', I.IfcProfileTypeEnum.AREA, null, curve2(pts, mids, f));
  const solid = (prof, z, h) => E('IfcExtrudedAreaSolid', prof, E('IfcAxis2Placement3D', pt(0, 0, z), null, null), dir(0, 0, 1), P(h));
  // an opening with a shaped top, seen square on: its true outline (arcs stay arcs) pushed through a straight wall, d mm thick about its middle
  const plane = { o: [0, 0], d: [1, 0] };
  const across = (g, z0, z1, back, d) => {
    const v = outline({ ...g, head: g.head }), W = widthIn(g), pts = [], mids = new Set(); for (const c of v) { pts.push(c.p); if (c.mid) { mids.add(pts.length); pts.push(c.mid); } }
    const q = pts.map(([u, z]) => [(back ? W - u : u) * IN, z * IN - z0]);
    return E('IfcExtrudedAreaSolid', E('IfcArbitraryClosedProfileDef', I.IfcProfileTypeEnum.AREA, null, curve2(q, mids, plane)), E('IfcAxis2Placement3D', pt(0, d / 2, 0), dir(0, -1, 0), dir(1, 0, 0)), dir(0, 0, 1), P(d));
  };
  // the same in a curved wall: a closed skin of flat faces that follows it, k cells each side of the wall's line
  const skin = (g, x, f, z0, k) => {
    const F = frame(x), sl = shapedCut(F, g, k), memo = new Map(), loc = into(f), at = (p, z) => { const q = loc(w(p)), key = [q[0], q[1], z * 12 * IN - z0].map((n) => n.toFixed(4)).join(); if (!memo.has(key)) memo.set(key, pt(q[0], q[1], z * 12 * IN - z0)); return { key, h: memo.get(key) }; }, out = [];
    const face = (...p) => { const u = p.filter((a, i) => a.key !== p[(i + 1) % p.length].key); if (u.length > 2) out.push(E('IfcFace', [E('IfcFaceOuterBound', E('IfcPolyLoop', u.map((a) => a.h)), new I.IfcBoolean(true))])); };
    sl.forEach(({ ring: [A, B, C, D], z: [a0, b0, a1, b1] }, i) => { face(at(A, a0), at(B, a1), at(B, b1), at(A, b0)); face(at(C, a1), at(D, a0), at(D, b0), at(C, b1)); face(at(A, b0), at(B, b1), at(C, b1), at(D, b0)); face(at(D, a0), at(C, a1), at(B, a1), at(A, a0)); if (!i) face(at(D, a0), at(A, a0), at(A, b0), at(D, b0)); if (i === sl.length - 1) face(at(B, a1), at(C, a1), at(C, b1), at(B, b1)); });
    return E('IfcFacetedBrep', E('IfcClosedShell', out));
  };
  const bends = (x) => { const F = frame(x); return !!(F.arc || F.spline); };
  const shape = (solids, ax = null, brep = false) => E('IfcProductDefinitionShape', null, null, [...(ax ? [E('IfcShapeRepresentation', axis, L('Axis'), L('Curve2D'), [ax])] : []), E('IfcShapeRepresentation', body, L('Body'), L(brep ? 'Brep' : 'SweptSolid'), solids)]);

  // solids that are not extrusions: closed meshes (loft.js) as triangles, in the element's own frame. Stroom's page runs down, IFC's up, so which way round
  // the triangles go is read from the volume and set outwards
  const mesh = (list, to, f, z0) => list.map((q) => {
    const loc = into(f), v = q.v.map((p) => { const a = to(p), b = loc(w(a)); return [b[0], b[1], p[2] * IN - z0]; }); let vol = 0; for (const [i, j, k] of q.t) { const a = v[i], b = v[j], c = v[k]; vol += a[0] * (b[1] * c[2] - b[2] * c[1]) + a[1] * (b[2] * c[0] - b[0] * c[2]) + a[2] * (b[0] * c[1] - b[1] * c[0]); }
    const n = (i) => new I.IfcPositiveInteger(i + 1); return E('IfcTriangulatedFaceSet', E('IfcCartesianPointList3D', v.map((p) => p.map((x) => N(Math.round(x * 1e4) / 1e4)))), null, new I.IfcBoolean(true), q.t.map(([i, j, k]) => (vol < 0 ? [n(i), n(k), n(j)] : [n(i), n(j), n(k)])), null);
  });
  // a wall with its holes already made: every piece the app itself shows of it. (Curved walls with a shaped cut: OpenCascade, which most IFC readers use, lost
  // about one such cut in three when it was left to make it.) What the shapes cut out of it is out of it too.
  const asBuilt = (x) => pieces0(x).map((m) => { const q = plan.cut?.changed(x.id) && plan.cut.piece(mapped(m, ([a, b, z]) => [a * CELL_IN, b * CELL_IN, z]), x.id); return q ? { v: q.v.map(([a, b, z]) => [a / CELL_IN, b / CELL_IN, z]), t: q.t } : m; }).filter((m) => m.t.length);
  const pieces0 = (x) => wallPrisms({ walls: new Map([[x.id, net.walls.get(x.id)]]) }, false, plan.up?.has(x.id) ? null : level.height - level.over, plan.cut?.fit).filter((q) => ['wall', 'sill', 'head'].includes(q.part)).flatMap((q) => {
    if (q.mesh) return [mapped(q.mesh, (p) => [p[0], p[1], p[2] * 12])]; if (q.slices) return q.slices.map(({ ring: R4, z: [a0, b0, a1, b1] }) => { const v = [...R4.map((p, i) => [...p, [a0, a1, a1, a0][i] * 12]), ...R4.map((p, i) => [...p, [b0, b1, b1, b0][i] * 12])], t = [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], ...[0, 1, 2, 3].flatMap((i) => { const n = (i + 1) % 4; return [[i, n, n + 4], [i, n + 4, i + 4]]; })].filter((T) => new Set(T.map((i) => v[i].join())).size === 3); return mapped({ v, t }, (p) => p); });
    return shapesOf(q.rings.filter((r) => Math.abs(ringArea(r)) > 1e-3)).map(({ outer, holes }) => { const m = plate(outer, holes, q.y0 * 12, q.y1 * 12); if (m.say) throw new Error(`Wall ${x.id}: ${m.say}`); return mapped(m, ([a, d, b]) => [a, b, d]); });
  });
  const faceted = (solids, ax = null) => E('IfcProductDefinitionShape', null, null, [...(ax ? [E('IfcShapeRepresentation', axis, L('Axis'), L('Curve2D'), [ax])] : []), E('IfcShapeRepresentation', body, L('Body'), L('Tessellation'), solids)]);
  // a straight pane or leaf between two points
  const chord = (a, b, k) => { const n = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u = [-(b[1] - a[1]) / n * k, (b[0] - a[0]) / n * k]; return [[[a[0] + u[0], a[1] + u[1]], [b[0] + u[0], b[1] + u[1]], [b[0] - u[0], b[1] - u[1]], [a[0] - u[0], a[1] - u[1]]].map(w), new Set()]; };
  // an outline with holes: each outer ring with the holes that lie in it
  const faces = (rings, f) => {
    const big = rings.reduce((a, r) => (Math.abs(ringArea(r)) > Math.abs(ringArea(a)) ? r : a)), sg = Math.sign(ringArea(big)), outer = rings.filter((r) => Math.sign(ringArea(r)) === sg).sort((a, b) => Math.abs(ringArea(a)) - Math.abs(ringArea(b))), hole = rings.filter((r) => Math.sign(ringArea(r)) !== sg);
    const of = new Map(outer.map((r) => [r, []])); for (const h of hole) (of.get(outer.find((r) => within(h, r))) || of.get(big)).push(h);
    return outer.map((r) => { const [p, mids] = refit(r), c = curve2(p, mids, f), hs = of.get(r); return hs.length ? E('IfcArbitraryProfileDefWithVoids', I.IfcProfileTypeEnum.AREA, null, c, hs.map((h) => { const [q, k] = refit(h); return curve2(q, k, f); })) : E('IfcArbitraryClosedProfileDef', I.IfcProfileTypeEnum.AREA, null, c); });
  };

  // ---- what travels with each element ----
  const lv = level.id, psets = [];
  const facts = async (key, h, id, qto, q, extra = {}) => {
    const val = (v) => (typeof v === 'number' ? R(v) : L(String(v))), props = Object.entries({ StroomId: id, StroomLevel: lv, ...extra }).map(([k, v]) => E('IfcPropertySingleValue', new I.IfcIdentifier(k), null, val(v), null));
    const ps = E('IfcPropertySet', await G(`${key}/pset`), null, L('Stroom_Source'), null, props); psets.push([`${key}/pset`, h, ps]);
    if (!qto) return; const Q = Object.entries(q).map(([k, v]) => (k.endsWith('Volume') ? E('IfcQuantityVolume', L(k), null, null, new I.IfcVolumeMeasure(v / 1e9), null) : k.endsWith('Area') ? E('IfcQuantityArea', L(k), null, null, new I.IfcAreaMeasure(v / 1e6), null) : E('IfcQuantityLength', L(k), null, null, N(v), null)));
    psets.push([`${key}/qto`, h, E('IfcElementQuantity', await G(`${key}/qto`), null, L(qto), null, null, Q)]);
  };
  const std = async (cls, key, id, nm, f, rep, ...tail) => { const h = E(cls, await G(key), null, L(nm), null, null, f.h, rep, new I.IfcIdentifier(id), ...tail); made.push({ cls, id }); return h; };

  // ---- project, site, building, level ----
  const what = plan.part ? `Part of ${level.name}: ${s_(plan.n.walls, 'wall')} chosen by hand. Not the whole level or building.` : `${level.name} only. Not the whole building.`;
  const site = place(null, [0, 0], [1, 0], 0), bld = place(site, [0, 0], [1, 0], 0), elev = level.elev * IN, st = place(bld, [0, 0], [1, 0], elev);
  const hProj = E('IfcProject', await G('project'), null, L(name), T(what), null, null, null, [ctx], units);
  const EL = I.IfcElementCompositionEnum.ELEMENT;
  const hSite = E('IfcSite', await G('site'), null, L('Site'), null, null, site.h, null, null, EL, null, null, null, null, null);
  const hBld = E('IfcBuilding', await G('building'), null, L(name), null, null, bld.h, null, null, EL, null, null, null);
  const hSt = E('IfcBuildingStorey', await G(`${lv}/storey`), null, L(level.name), null, null, st.h, null, null, EL, N(elev));
  for (const [k, a, b] of [['project', hProj, hSite], ['site', hSite, hBld], ['building', hBld, hSt]]) E('IfcRelAggregates', await G(`${k}/contains`), null, null, null, a, [b]);

  const clear = level.height - level.over, inStorey = [], railMats = [], mats = new Map(), usage = [], wallF = {}, wallH = {}, wallTop = {}, fit = plan.cut?.fit, topOf = (id, h) => (fit?.taller(id) ? Math.max(h, fit.top(id) * IN) : h);      // wallTop: as high as a roof takes it, at its highest
  const openRings = (g) => { for (const x of net.walls.values()) { const o = x.openings.find((q) => q.id === g.id); if (o) return o.rings.filter((r) => Math.abs(ringArea(r)) > 1e-3); } return []; };
  const heights = (g) => { const h = wallTop[g.wall], door = g.kind !== 'window'; return [door ? 0 : Math.min(h, g.sill * IN), Math.min(h, door ? doorTop(g) * 12 * IN : g.head * IN)]; };

  // ---- walls ----
  for (const { w: x, rings, as } of plan.walls) {
    const F = frame(x), own = plan.up?.get(x.id), h = (own ? x.height : builtTo({ w: x, up: net.walls.get(x.id)?.up }, clear)) * IN, t = wallT(x) * MM, a = F.at(0), key = `${lv}/wall/${x.id}`, f = place(st, w(a.p), wd(a.t), elev); wallF[x.id] = f; wallH[x.id] = h; wallTop[x.id] = topOf(x.id, h); const roofed = fit?.taller(x.id) ? { HighestPoint: wallTop[x.id] } : {};
    if (as === 'glass') { await glass(x, F, f, wallTop[x.id], t, key, roofed); await step(); continue; }
    const body = rings.map((r) => solid(profile(refit(r), f), 0, h)), q = { Length: F.L * MM, Width: t, Height: h - (own ? own.foot * IN : 0) };
    if (as === 'guard' && railOf(x)) {
      const part = (gl) => railPieces(net.walls.get(x.id), [...net.walls.values()], own ? x.height : Math.min(wallHs({ clearH: clear }, x), clear)).filter((q) => (q.part === 'glass') === gl).map((q) => ({ v: q.v.map(([a, b, z]) => [a, b, z * 12]), t: q.t })), bars = part(false), panes = part(true), hr = await std('IfcRailing', key, x.id, `Railing ${x.id}: ${railOf(x)}`, f, faceted(mesh(bars, (p) => p, f, 0)), I.IfcRailingTypeEnum[railOf(x) === 'glass' ? 'GUARDRAIL' : 'BALUSTRADE']); f.wall = hr; inStorey.push(hr); railMats.push([`${key}/material`, [hr], 'steel']);
      if (panes.length) { const hp = await std('IfcPlate', `${key}/glass`, `${x.id}:glass`, `Glass of railing ${x.id}`, f, faceted(mesh(panes, (p) => p, f, 0)), I.IfcPlateTypeEnum.NOTDEFINED); inStorey.push(hp); railMats.push([`${key}/glass/material`, [hp], 'glass']); }
      await facts(key, hr, x.id, 'Qto_RailingBaseQuantities', { Length: F.L * MM }, { Kind: railOf(x), Height: h }); await step(); continue; }
    if (as === 'guard') { const hr = await std('IfcRailing', key, x.id, `Guard ${x.id}`, f, plan.ready.has(x.id) ? faceted(mesh(asBuilt(x), (p) => p, f, 0)) : shape(body), I.IfcRailingTypeEnum.GUARDRAIL); f.wall = hr; inStorey.push(hr); await facts(key, hr, x.id, 'Qto_RailingBaseQuantities', { Length: F.L * MM }, { Thickness: t, Height: h }); await step(); continue; }
    const ends = [w([x.x1, x.y1]), w([x.x2, x.y2])], ax = F.arc ? curve2([ends[0], w(F.at(F.L / 2).p), ends[1]], new Set([1]), f, false) : curve2(F.spline ? subPath(F, 0, F.L).map(w) : ends, new Set(), f, false);
    const hw = await std('IfcWall', key, x.id, `Wall ${x.id}`, f, plan.ready.has(x.id) ? faceted(mesh(asBuilt(x), (p) => p, f, 0), ax) : shape(body, ax), I.IfcWallTypeEnum[x.para != null ? 'PARAPET' : F.arc || F.spline ? 'NOTDEFINED' : 'SOLIDWALL']);
    inStorey.push(hw); f.wall = hw; usage.push([key, hw, t, madeOf(x)?.say && x.made ? madeOf(x).say : 'Unspecified']);
    await facts(key, hw, x.id, 'Qto_WallBaseQuantities', q, roofed); await step();
  }

  // ---- a glass wall: the assembly carries the path and the sizes, its panes and members carry the geometry ----
  // under a roof each of them is fitted to it, as the wall is: at (cells, its outline in the plan) from z0 to z1 mm. null: nothing of it is left
  async function glass(x, F, f, h, t, key, roofed) {
    const own = fit?.own(x.id), geom = (at, z0, z1, plain) => { if (!own) return shape([plain()]); const M = raised([at], z0 / IN, z1 / IN).filter((m) => !m.say).map((m) => fit.piece(m, x.id)).filter((m) => m.t.length); return M.length ? faceted(mesh(M, ([a, b, z]) => [a / CELL_IN, b / CELL_IN, z], f, 0)) : null; };
    const along = (a, b, k, flat) => { const n = !flat && (F.arc || F.spline) ? Math.max(2, Math.ceil((b - a) * 2)) : 1, Q = Array.from({ length: n + 1 }, (_, i) => F.at(a + ((b - a) * i) / n)), side = (e) => Q.map((q) => [q.p[0] + q.n[0] * k * e, q.p[1] + q.n[1] * k * e]); return [...side(1), ...side(-1).reverse()]; };
    const gl = plan.A.wins.filter((g) => g.virtual && g.wall === x.id).sort((a, b) => a.s0 - b.s0), parts = [], half = t / 2 / MM, here = () => place(f, f.o, f.d, elev);
    for (const [gi, g] of gl.entries()) {
      const n = g.panes.length, at = (i) => g.s0 + ((g.s1 - g.s0) * i) / n, mull = g.mullW || 0, tr = (g.transoms || []).map((v) => v * IN).filter((v) => v < h), th = Math.max(mull || 0.2, 0.15) * 0.25 * 12 * IN, thin = Math.min(half * 2 * 0.3, 0.25) / 2;      // th: half a transom, as Stroom draws it
      const flat = g.glaze === 'flat' && (F.arc || F.spline), band = (i, k) => { const a = at(i) + mull / 2, b = at(i + 1) - mull / 2; return profile(flat ? chord(F.at(a).p, F.at(b).p, k) : strip(F, a, b, k), f); };
      for (let i = 0; i < n; i++) {
        const rows = [0, ...tr, h], what = g.infill ? rowsOf(g.infill, g.transoms, h / IN / 12) : [];
        for (let r = 0; r + 1 < rows.length; r++) {
          const z0 = rows[r] + (r ? th : 0), z1 = rows[r + 1] - (r + 2 < rows.length ? th : 0), k = `${key}/glass/${gi}.${i}.${r}`, id = `${x.id}:glass:${gi}.${i}.${r}`; if (z1 - z0 < 0.5 || (what[r] && what[r].fill !== 'glass')) continue; const rep = geom(along(at(i) + mull / 2, at(i + 1) - mull / 2, thin, flat), z0, z1, () => solid(band(i, thin), z0, z1 - z0)); if (!rep) continue;
          const hp = await std('IfcPlate', k, id, `Glass ${id}`, here(), rep, I.IfcPlateTypeEnum.CURTAIN_PANEL); parts.push(hp);
          await facts(k, hp, id, null, null, { GlassThickness: thin * 2 * MM, ...(F.arc && !flat ? { GlassRadius: F.arc.R * MM } : {}) });
        }
        for (const [r, z] of tr.entries()) { const k = `${key}/transom/${gi}.${i}.${r}`, id = `${x.id}:transom:${gi}.${i}.${r}`, rep = geom(along(at(i) + mull / 2, at(i + 1) - mull / 2, half * 0.7, flat), z - th, z + th, () => solid(band(i, half * 0.7), z - th, th * 2)); if (rep) parts.push(await std('IfcMember', k, id, `Transom ${id}`, here(), rep, I.IfcMemberTypeEnum.MEMBER)); }
      }
      // what is not glass between the members, and what stands before them (infill.js), piece by piece
      if (g.infill) for (const [j, q] of infillOf(g.infill, g.panes, g.transoms, h / IN / 12, t / MM).pieces.entries()) for (const [c, ring] of q.rings.entries()) { const k = `${key}/${q.fill}/${gi}.${j}${c || ''}`, id = `${x.id}:${q.fill}:${gi}.${j}${c || ''}`, z0 = q.y0 * 12 * IN, z1 = q.y1 * 12 * IN, flat_ = q.fill === 'panel' || q.fill === 'screen', rep = geom(ring, z0, z1, () => solid(profile([ring.map(w), new Set()], f), z0, z1 - z0)); if (rep) parts.push(await std(flat_ ? 'IfcPlate' : 'IfcMember', k, id, `${INFILL[q.fill]} ${id}`, here(), rep, flat_ ? I.IfcPlateTypeEnum.SHEET : I.IfcMemberTypeEnum.MEMBER)); }
      if (mull) for (let i = 0; i <= n; i++) {      // a mullion shared with the next wall is drawn once, by the wall Stroom gave it to, if that wall is in the file
        const q = F.at(at(i)), on = (o) => o.mullions?.some((p) => Math.hypot(p[0] - q.p[0], p[1] - q.p[1]) < 0.02); if (!on(g) && plan.walls.some((o) => o.w.id !== x.id && plan.A.wins.some((v) => v.virtual && v.wall === o.w.id && on(v)))) continue;
        const k = `${key}/mullion/${gi}.${i}`, id = `${x.id}:mullion:${gi}.${i}`, u = mull / 2, c = (a, v) => [q.p[0] + q.t[0] * a + q.n[0] * v, q.p[1] + q.t[1] * a + q.n[1] * v], post = [c(-u, half), c(u, half), c(u, -half), c(-u, -half)], rep = geom(post, 0, h, () => solid(profile([post.map(w), new Set()], f), 0, h));
        if (rep) parts.push(await std('IfcMember', k, id, `Mullion ${id}`, here(), rep, I.IfcMemberTypeEnum.MULLION));
      }
    }
    // what is left of the wall beside its glass: the solid corner where it is mitred into another wall
    const rest = net.walls.get(x.id).rings.filter((q) => Math.abs(ringArea(q)) > 0.002).map((q) => { const c = q.reduce((a, p) => [a[0] + p[0] / q.length, a[1] + p[1] / q.length], [0, 0]), d = (p) => Math.hypot(p[0] - c[0], p[1] - c[1]); return { q, end: d([x.x1, x.y1]) <= d([x.x2, x.y2]) ? 'start' : 'end' }; });
    for (const [i, { q, end }] of rest.entries()) { const j = rest.slice(0, i).filter((o) => o.end === end).length, n = `${end}${j || ''}`, k = `${key}/corner/${n}`, id = `${x.id}:corner:${n}`, rep = geom(q, 0, h, () => solid(profile(refit(q), f), 0, h)); if (rep) parts.push(await std('IfcMember', k, id, `Corner ${id}`, here(), rep, I.IfcMemberTypeEnum.POST)); }
    // doors in the glass, and the solid panel over each
    for (const { g, bare } of plan.opens.filter((o) => o.g.wall === x.id)) {
      const [z0, z1] = heights(g), rs = openRings(g); if (!bare) parts.push(await leaf(g, f, z0, z1));
      for (const [nm, a, b] of [['below', 0, z0], ['above', z1, h]]) if (b - a > 0.5) for (const [i, r] of rs.entries()) { const k = `${key}/${nm}/${g.id}${i || ''}`, id = `${x.id}:${nm}:${g.id}${i || ''}`, rep = geom(r, a, b, () => solid(profile(refit(r), f), a, b - a)); if (rep) parts.push(await std('IfcPlate', k, id, `Panel ${nm} ${g.id}`, here(), rep, I.IfcPlateTypeEnum.SHEET)); }
    }
    const hw = await std('IfcCurtainWall', key, x.id, `${x.kind === 'glass' ? 'Glass' : 'Curtain'} wall ${x.id}`, f, null, I.IfcCurtainWallTypeEnum.NOTDEFINED);
    if (!parts.length) throw new Error(`Glass wall ${x.id} has no glass to write`);
    E('IfcRelAggregates', await G(`${key}/parts`), null, null, null, hw, parts); inStorey.push(hw);
    await facts(key, hw, x.id, 'Qto_CurtainWallQuantities', { Length: F.L * MM, Height: wallH[x.id], Width: t }, { ...roofed, ...(F.arc ? { PathRadius: F.arc.R * MM, SweepDegrees: Math.abs(F.arc.sweep) * 180 / Math.PI } : {}) });
  }

  // ---- openings: a void in the host wall, and the door or window that fills it ----
  // IFC reads a door from its own frame: y is the way it opens, and the hinge is on the left or the right looking that way
  function setOut(g) {
    const F = frame(state.walls[g.wall]), [a, b] = [F.at(g.s0).p, F.at(g.s1).p].map(w), len = Math.hypot(b[0] - a[0], b[1] - a[1]), c = [(b[0] - a[0]) / len, (b[1] - a[1]) / len], n = wd(F.at((g.s0 + g.s1) / 2).n), s = g.kind === 'door' && g.swing < 0 ? -1 : 1;
    const y = [-c[1], c[0]], k = (y[0] * n[0] + y[1] * n[1]) * s < 0 ? -1 : 1, d = [c[0] * k, c[1] * k]; return { o: k > 0 ? a : b, d, len };
  }
  // an opening that is higher than its wall is written as far as the wall goes, with its true outline
  const within_ = (g, h) => (shaped(g) && g.head * IN > h + 0.05 ? { ...g, head: h / IN, shape: { k: 'cut', v: clip(outline(g), 1, h / IN, -1) } } : g);
  // the parts of a glazed opening that has a frame, a depth of its own or a door in it, as meshes about its wall
  function filled(g, x) {
    const F = frame(x), T = wallT(x) * CELL_IN, o = g.form?.o || { ...g, s: g.s0, s0: g.s0 }, d = inGlassDoor(plan.A, g), q = d ? { s: o.s + (d.s0 - g.s0), width: d.s1 - d.s0, head: g.door?.head ?? DOOR_H * 12 } : null, H = wallTop[g.wall] / IN, [a, b] = [0, widthIn(o)], more = bendsAt(F, o, a, b);
    const parts = o.frame || q ? frameSolids(o.frame ? o : { ...o, frame: { edge: 0, bar: 2, depth: 4, posts: [], rails: [] } }, T, H, q, more) : paneOf(o, T, H, more).map((m) => ({ kind: 'pane', id: 'pane', mesh: m })), mine = (p) => ['door', 'leaf'].includes(p.kind) || /^light/.test(p.id);
    return { to: inWall(F, o, T), window: parts.filter((p) => !mine(p)), door: q ? parts.filter(mine) : [], d };
  }
  // what it is made of (joinery.js), and a door's frame, leaf and handle (doors.js), as 3D shows them: { list, to }, or null where it brings its own
  function madeOf_(g) {
    const W0 = plan.A.geo.walls.get(g.wall); if (!W0?.w || g.up) return null; const F = frame(W0.w), H = wallTop[g.wall] / IN, J = joineryOf(plan.A.geo, W0, { ...g, valid: true }, F, H), to = ([x, y, z]) => [x / CELL_IN, y / CELL_IN, z], list = J ? partSolids(J, F, H) : [];
    if (g.kind === 'door' && g.tip) for (const q of doorOf({ ...g }, W0, { clearIn: H })) for (const mesh of q.mesh ? [q.mesh] : raised([q.ring], q.z0, q.z1)) if (!mesh.say) list.push({ id: q.m, kind: q.m, mesh });
    return list.length && (g.kind === 'door' ? g.tip : J?.sort !== 'own') ? { list, to } : null;
  }
  async function leaf(g, parent, z0, z1, own = null) {
    if (!own) { const m = madeOf_(g); if (m?.list) own = m; }
    const door = g.kind === 'door', x = state.walls[g.wall], F = frame(x), { o, d, len } = setOut(g), f = place(parent, o, d, elev + z0), key = `${lv}/${door ? 'door' : 'window'}/${g.id}`, half = (door ? 1.75 / CELL_IN : Math.min(wallT(x) * 0.3, 0.25)) / 2, D = I.IfcDoorTypeOperationEnum;
    const bent = !door && g.glaze !== 'flat' && (F.arc || F.spline), pcs = bent ? [strip(F, g.s0, g.s1, half)] : door ? [chord(F.at(g.s0).p, F.at(g.s1).p, half)] : g.panes.map(([p, q]) => chord(p, q, half));
    const back = Math.hypot(...[0, 1].map((q) => w(F.at(g.s0).p)[q] - o[q])) > 1, arch = !door && shaped(g), thin = half * 2 * MM;
    const rep = own ? faceted(mesh(own.list.map((p) => p.mesh), own.to, f, z0)) : arch ? (bends(x) ? shape([skin(g, x, f, z0, half)], null, true) : shape([across(g, z0, z1, back, thin)])) : shape(pcs.map((q) => solid(profile(q, f), 0, z1 - z0))), atLeft = door && Math.hypot(...[0, 1].map((q) => w(g.hingeP)[q] - o[q])) < 1;
    const h = door ? await std('IfcDoor', key, g.id, `Door ${g.id}`, f, rep, P(z1 - z0), P(len), I.IfcDoorTypeEnum.DOOR, g.up ? (g.up === 'rollup' ? D.ROLLINGUP : g.up === 'slider' ? (Math.hypot(...[0, 1].map((q) => w(g.hinge ? g.P.at(-1) : g.P[0])[q] - o[q])) < 1 ? D.SLIDING_TO_LEFT : D.SLIDING_TO_RIGHT) : D.USERDEFINED) : g.how === 'fold' ? (g.twin ? D.DOUBLE_DOOR_FOLDING : atLeft ? D.FOLDING_TO_LEFT : D.FOLDING_TO_RIGHT) : g.how && g.how !== 'swing' ? (g.twin || g.how === 'slide' ? D.DOUBLE_DOOR_SLIDING : atLeft ? D.SLIDING_TO_LEFT : D.SLIDING_TO_RIGHT) : g.twin ? D.DOUBLE_DOOR_SINGLE_SWING : atLeft ? D.SINGLE_SWING_LEFT : D.SINGLE_SWING_RIGHT, ['sectional', 'swingup'].includes(g.up) ? L(g.up === 'sectional' ? 'SECTIONAL_OVERHEAD' : 'SWING_UP') : null)
      : panelCut(g) ? await std('IfcPlate', key, g.id, `Patterned panel ${g.id}`, f, rep, I.IfcPlateTypeEnum.SHEET)
      : await std('IfcWindow', key, g.id, `Window ${g.id}`, f, rep, P(z1 - z0), P(len), I.IfcWindowTypeEnum.WINDOW, I.IfcWindowTypePartitioningEnum[{ hung: 'DOUBLE_PANEL_HORIZONTAL', slide: 'DOUBLE_PANEL_VERTICAL', pair: 'DOUBLE_PANEL_VERTICAL' }[g.make?.opens] || 'SINGLE_PANEL'], null);
    await facts(key, h, g.id, door ? 'Qto_DoorBaseQuantities' : panelCut(g) ? null : 'Qto_WindowBaseQuantities', panelCut(g) ? null : { Width: len, Height: z1 - z0 }, { HostWall: g.wall, AlongWall: g.s0 * MM, ...(g.up ? { Opens: GARAGE[g.up], RoomOverIn: g.need.over, RoomBesideIn: g.need.side, RoomBehindIn: g.need.back } : door ? (own && g.inside ? { InWindow: g.inside } : { Leaf: g.glazed ? 'Glass' : doorCut(g) ? `Cut through: ${SHAPES[doorCut(g).k] || 'own shape'}` : DOORS[g.make?.style || 'panels'], Sizes: 'Drawing sizes, not a product' }) : { SillHeight: z0, HeadHeight: z1, ...(panelCut(g) ? { Cut: SHAPES[panelCut(g).k] || 'Own shape', ThickIn: panelCut(g).thick } : {}), ...(g.fill !== 'none' ? { Opens: OPENS[g.make?.opens] || 'Not said' } : {}), ...(own && !door ? { Parts: own.list.map((p) => p.id).join(' ') } : {}), ...(g.from ? { PartOf: g.from.id, PartOfLevel: g.from.level } : {}) }) });
    return h;
  }
  for (const { g: g0, as, bare, low } of plan.opens) {
    const g = within_(g0, wallTop[g0.wall]), [z0, z1] = heights(g), { o, d } = setOut(g), key = `${lv}/${bare ? 'liftdoor' : g.kind}/${g.id}`;
    for (const [i, b] of [...(as === 'hole' ? [{ id: g.wall, s0: g.s0, s1: g.s1 }] : []), ...(g.also || [])].entries()) {
      const hb = wallF[b.id]?.wall; if (!hb) continue; const f = place(wallF[b.id], o, d, elev + z0), k = `${key}/opening${b.id === g.wall ? '' : '/' + b.id}`;
      const arch = shaped(g), hw = state.walls[b.id], far = arch && Math.hypot(...[0, 1].map((q) => w(frame(state.walls[g.wall]).at(g.s0).p)[q] - o[q])) > 1;
      const made_ = plan.ready.has(b.id), fm = !made_ && g.form?.ok && g.form.o.outs?.length ? g.form : null, hF = fm && frame(state.walls[g.wall]), solidCut = fm && cutSolid(fm.o, fm.T, bendsAt(hF, fm.o, ...spanOf(fm.o, fm.T)), b.id === g.wall ? 1 : wallT(hw) * CELL_IN); if (solidCut?.say) throw new Error(`Opening ${g.id}: ${solidCut.say}`);
      const cutter = fm ? faceted(mesh([solidCut], inWall(hF, fm.o, fm.T), f, z0)) : arch ? (bends(hw) ? shape([skin(g, hw, f, z0, wallT(hw) / 2 + 0.1)], null, true) : shape([across(g, z0, z1, far, (wallT(hw) + 0.2) * MM)])) : null;
      const op = await std('IfcOpeningElement', k, `${g.id}:opening${b.id === g.wall ? '' : ':' + b.id}`, `Opening ${g.id}`, f, made_ ? null : cutter || shape([solid(profile(strip(frame(state.walls[b.id]), b.s0, b.s1, wallT(state.walls[b.id]) / 2 + 0.1), f), 0, z1 - z0)]), I.IfcOpeningElementTypeEnum.OPENING);
      E('IfcRelVoidsElement', await G(`${k}/voids`), null, null, null, hb, op); if (i || bare || as !== 'hole' || (g.fill === 'none' && !panelCut(g))) continue;
      const full = g0.kind === 'window' && (g0.form || inGlassDoor(plan.A, g0)) ? filled(g0, state.walls[g.wall]) : null, h = await leaf(g, wallF[g.wall], z0, z1, low || (full && !(g0.form && !g0.form.o.outs?.length && !g0.form.o.frame && !g0.door) ? { list: full.window, to: full.to } : g.up ? { list: garageMesh(g).map((q) => ({ mesh: q })), to: (p) => [p[0], p[1]] } : null)); E('IfcRelFillsElement', await G(`${key}/fills`), null, null, null, op, h); inStorey.push(h);
      if (full?.door.length) { const dh = (g0.door?.head ?? DOOR_H * 12) * IN, e = await leaf(full.d, wallF[g.wall], 0, dh, { list: full.door, to: full.to }); E('IfcRelFillsElement', await G(`${lv}/door/${full.d.id}/fills`), null, null, null, op, e); inStorey.push(e); }
    }
    await step();
  }

  // ---- bodies on the faces of walls ----
  for (const g of plan.solids) {
    const x = state.walls[g.wall], F = frame(x), o = g.form.o, key = `${lv}/solid/${g.id}`, f = place(wallF[g.wall], w(g.P[0]), wd(F.at(o.s).t), elev);
    const h = await std('IfcBuildingElementProxy', key, g.id, `Solid ${g.id}`, f, faceted(mesh([g.body], ([x, y, z]) => [x / CELL_IN, y / CELL_IN, z], f, 0)), I.IfcBuildingElementProxyTypeEnum.ELEMENT); inStorey.push(h);
    await facts(key, h, g.id, null, null, { HostWall: g.wall, Outlines: o.outs.length + 1 });
  }

  // ---- shapes: each is a product of its own kind, in triangles; what a cut takes out is a void in its wall ----
  const stairMats = new Map(), matOf = (k) => { if (!stairMats.has(k)) stairMats.set(k, E('IfcMaterial', L(k[0].toUpperCase() + k.slice(1)), null, L(k))); return stairMats.get(k); };
  for (const [k, L_, m] of railMats) E('IfcRelAssociatesMaterial', await G(k), null, null, null, L_, matOf(m));
  const inchTo = ([x, y, z]) => [x / CELL_IN, y / CELL_IN, z];
  for (const b of plan.shapes) {
    const [cls, , type, qto] = AS[b.as] || AS.mass, sh = state.shapes[b.id], q = quantities(b.mesh), key = `${lv}/shape/${b.id}`, c = [0, 1].map((k) => (q.box.lo[k] + q.box.hi[k]) / 2 / CELL_IN), f = place(st, w(c), [1, 0], elev), word = wordOf({ as: b.as });
    const h = await std(cls, key, b.id, b.name || sh.name || `${word[0].toUpperCase()}${word.slice(1)} ${b.id}`, f, faceted(mesh([b.mesh], inchTo, f, 0)), I[`${cls}TypeEnum`][type]); inStorey.push(h);
    const vol = q.volume * IN ** 3, area = q.footprint * IN * IN, up = q.height * IN; await facts(key, h, b.id, qto, qto === 'Qto_SlabBaseQuantities' ? { NetArea: area, NetVolume: vol } : { ...(cls === 'IfcWall' ? { Height: up } : {}), NetVolume: vol }, { Made: sh.make, Kind: b.as || 'mass', Height: up, FootprintArea: area / 1e6, ...(b.ids.length > 1 ? { JoinedFrom: b.ids.join(' ') } : {}) });
    if (b.mat) E('IfcRelAssociatesMaterial', await G(`${key}/material`), null, null, null, [h], matOf(b.mat)); await step();
  }
  // ---- grown trees: IFC4 has no kind for a plant, so each is a geographic element that says VEGETATION, as IFC4.3 calls it ----
  for (const p of plan.trees || []) {
    const { at, stand, h: tall, T } = treeOf(p, state), key = `${lv}/tree/${p.f.id}`, f = place(st, w([at[0] * 12 / CELL_IN, at[1] * 12 / CELL_IN]), [1, 0], elev), S = treeSolids(p, state), of = (k) => S.filter((q) => q.what === k).map((q) => q.mesh);
    const h = E('IfcGeographicElement', await G(key), null, L(p.def.name), p.f.plant ? L(String(p.f.plant).split('|')[0]) : null, L('VEGETATION'), f.h, faceted([...mesh(of('wood'), inchTo, f, 0), ...mesh(of('leaves'), inchTo, f, 0)]), new I.IfcIdentifier(p.f.id), I.IfcGeographicElementTypeEnum.USERDEFINED); made.push({ cls: 'IfcGeographicElement', id: p.f.id }); inStorey.push(h);
    await facts(key, h, p.f.id, null, null, { Kind: p.f.plant ? 'plant' : 'tree', ...(plantIn(p.f) ? { Species: plantIn(p.f).name, ...(plantIn(p.f).common ? { CommonName: plantIn(p.f).common } : {}), ...(plantIn(p.f).fam ? { Family: plantIn(p.f).fam } : {}), GrownHeight: plantIn(p.f).h * 12 * IN, GrownWidth: plantIn(p.f).w * 12 * IN, FactsFrom: plantIn(p.f).from === 'own' ? 'its own' : `${plantIn(p.f).from} ${plantIn(p.f).of}`.trim() } : {}), Height: tall * 12 * IN, Crown: Math.min(p.win, p.din) * IN, StandsAbove: stand * IN, Leaves: T.leaves.length, Placeholder: 'Typical size and habit of its kind: not a surveyed tree' }); await step();
  }
  // ---- lights and switches ----
  for (const p of plan.lights || []) {
    const sw = isSwitch(p.f), l = sw ? null : lampOf(p.f, p.win), key = `${lv}/light/${p.f.id}`, m = [p.draw.x + p.draw.w / 2, p.draw.y + p.draw.h / 2], f = place(st, w(m), [1, 0], elev), cls = sw ? 'IfcSwitchingDevice' : 'IfcLightFixture', T = sw ? I.IfcSwitchingDeviceTypeEnum[p.f.sw === 'dim' ? 'DIMMERSWITCH' : p.f.sw === 'sensor' ? 'USERDEFINED' : 'TOGGLESWITCH'] : I.IfcLightFixtureTypeEnum[l.beam ? 'DIRECTIONSOURCE' : 'POINTSOURCE'];
    const h = E(cls, await G(key), null, L(p.def.name), null, sw && p.f.sw === 'sensor' ? L('OCCUPANCYSENSOR') : null, f.h, faceted(goodSolids(p).flatMap((q) => mesh([q.mesh], inchTo, f, 0))), new I.IfcIdentifier(p.f.id), T); made.push({ cls, id: p.f.id }); inStorey.push(h);
    await facts(key, h, p.f.id, null, null, { ...(p.f.leg ? { SwitchLeg: p.f.leg } : {}), Bottom: (p.z || 0) * IN, ...(sw ? { Dims: p.f.sw === 'dim' } : { Lumens: l.lm, ColorTemperatureK: l.k, Watts: l.w, ...(l.beam ? { BeamDegrees: l.beam } : {}), Dimmable: !!l.dim, LightFrom: 'typical figures or as typed: not a file of the maker' }) }); await step();
  }
  // ---- the garden: its pieces of ground, what they are laid of and the plants of its beds (groundifc.js) ----
  if (plan.ground) await writeGround({ E, I, G, L, N, R, place, mesh, faceted, facts, matOf, st, w, elev, lv, hSt, made, body, step }, plan.ground, state);
  // ---- columns, beams, joists and lintels: the real section run along the real line, as an extruded solid wherever it is one ----
  const sets = new Map(), plainD = (n) => E('IfcAxis2Placement2D', pt(...n), null), secKey = (el) => JSON.stringify([el.sec, !!el.at]);
  // the section with its middle top (a beam) or its middle (a column) at the origin, across to the right and up
  const sectionOf = (el) => {
    const s = el.sec, d = depthOf(s) * IN, b = widthOf(s) * IN, y = el.at ? 0 : -d / 2, at = plainD([0, y]), A = I.IfcProfileTypeEnum.AREA, nm = L(secName(s)), q = STEEL[s.name];
    if (s.mat !== 'steel') return s.round ? E('IfcCircleProfileDef', A, nm, at, P(d / 2)) : E('IfcRectangleProfileDef', A, nm, at, P(b), P(d)); if (q.k === 'W') return E('IfcIShapeProfileDef', A, nm, at, P(b), P(d), P(q.tw * IN), P(q.tf * IN), null, null, null); if (q.k === 'HSS') return E('IfcRectangleHollowProfileDef', A, nm, at, P(b), P(d), P(q.t * IN), null, null);
    const ring = outlineOf(s)[0].map(([u, v]) => pt(u * IN, v * IN + (el.at ? d / 2 : 0))); return E('IfcArbitraryClosedProfileDef', A, nm, E('IfcPolyline', [...ring, ring[0]]));
  };
  const setOf = (el) => { const k = secKey(el); if (!sets.has(k)) { const g = gradeOf(el.sec), M = E('IfcMaterial', L(g.name), null, L(isWood(el.sec) ? 'wood' : el.sec.mat)), p = sectionOf(el); sets.set(k, { p, set: E('IfcMaterialProfileSet', L(secName(el.sec)), null, [E('IfcMaterialProfile', L(secName(el.sec)), null, M, p, null, null)], null) }); } return sets.get(k); };
  for (const b of plan.members || []) {
    const el = b.el, i = +b.key.split(':')[1], col = b.as === 'column', l = col ? null : frameOf(state).of(b.id).find((q) => q.i === i), key = `${lv}/${col ? 'column' : 'beam'}/${b.id}${el.role === 'joist' ? `/${i}` : ''}${b.part === 'out' ? '/casing' : ''}`, tag = `${b.id}${el.role === 'joist' ? `:${i}` : ''}${b.part === 'out' ? ':casing' : ''}`, q = quantities(b.mesh), vol = q.volume * IN ** 3, g = ((el.turn || 0) * Math.PI) / 180, name_ = `${nameOf(state, b.id)}${el.role === 'joist' ? `, ${i + 1}` : ''}`;
    const f = col ? place(st, w(el.at), wd([Math.cos(g), Math.sin(g)]), elev) : place(st, w(spot(l, l.x0).p), wd(spot(l, l.x0).t), elev);
    if (b.part === 'out') { const h = await std('IfcCovering', key, tag, `Casing of ${name_}`, f, faceted(mesh([b.mesh], inchTo, f, 0)), I.IfcCoveringTypeEnum.CLADDING); inStorey.push(h); await facts(key, h, tag, null, null, { Around: b.id, NetVolume: vol / 1e9 }); E('IfcRelAssociatesMaterial', await G(`${key}/material`), null, null, null, [h], matOf(b.mat)); await step(); continue; }
    const z0 = q.box.lo[2] * IN, L_ = col ? (q.box.hi[2] - q.box.lo[2]) * IN : (l.x1 - l.x0) * IN, M = setOf(el), sec = propsOf(el.sec), straight = Math.abs(q.volume - (L_ / IN) * area2(outlineOf(el.sec))) < 1e-4 * q.volume;
    // a curved beam: its section turned about the middle of its circle, L: that way round. In the section, x is to its left and y is up
    const turned = l?.arc && E('IfcRevolvedAreaSolid', M.p, E('IfcAxis2Placement3D', pt(0, 0, l.top * IN), dir(1, 0, 0), dir(0, 1, 0)), E('IfcAxis1Placement', pt(IN / l.k, 0, 0), dir(0, Math.sign(l.k), 0)), new I.IfcPlaneAngleMeasure(Math.abs(l.k) * (l.x1 - l.x0)));
    // a column cut to a sloped roof, or with a step for a higher beam, is no longer an even run of its section: that one goes in faces
    const rep = turned ? E('IfcProductDefinitionShape', null, null, [E('IfcShapeRepresentation', body, L('Body'), L('SweptSolid'), [turned])]) : !straight ? faceted(mesh([b.mesh], inchTo, f, 0)) : E('IfcProductDefinitionShape', null, null, [E('IfcShapeRepresentation', body, L('Body'), L('SweptSolid'), [col ? E('IfcExtrudedAreaSolid', M.p, E('IfcAxis2Placement3D', pt(0, 0, z0), null, null), dir(0, 0, 1), P(L_)) : E('IfcExtrudedAreaSolid', M.p, E('IfcAxis2Placement3D', pt(0, 0, l.top * IN), dir(1, 0, 0), dir(0, 1, 0)), dir(0, 0, 1), P(L_))])]);
    const cls = col ? 'IfcColumn' : 'IfcBeam', h = await std(cls, key, tag, name_, f, rep, I[`${cls}TypeEnum`][{ joist: 'JOIST', lintel: 'LINTEL' }[el.role] || (col ? 'COLUMN' : 'BEAM')]); inStorey.push(h); const B = el.sec.bars || {}, bar = (k) => (B[k] ? `${B[k][0]} of size ${B[k][1]}` : 'none');
    await facts(key, h, tag, `Qto_${col ? 'Column' : 'Beam'}BaseQuantities`, { Length: L_, CrossSectionArea: sec.A * IN * IN, NetVolume: vol }, { Section: secName(el.sec), Grade: gradeOf(el.sec).name, ...(el.sec.mat === 'concrete' ? { BarsBelow: bar('bot'), BarsAbove: bar('top'), ...(B.tie ? { Ties: `size ${B.tie[0]} every ${B.tie[1]} in` } : {}) } : {}), ...(el.sec.n > 1 ? { Plies: el.sec.n } : {}) });
    psets.push([`${key}/common`, h, E('IfcPropertySet', await G(`${key}/common`), null, L(`Pset_${col ? 'Column' : 'Beam'}Common`), null, [E('IfcPropertySingleValue', new I.IfcIdentifier('LoadBearing'), null, new I.IfcBoolean(holds(el)), null), ...(col ? [] : [E('IfcPropertySingleValue', new I.IfcIdentifier('Span'), null, P(longest(l) * IN), null)])])]);
    E('IfcRelAssociatesMaterial', await G(`${key}/material`), null, null, null, [h], E('IfcMaterialProfileSetUsage', M.set, new I.IfcCardinalPointReference(col ? 5 : 8), null)); await step();
  }
  // the part of a cut that is near what it cuts, so that an opening does not reach across the building
  const nearTo = (m, rings, z0, z1) => { const B = raised(rings, z0, z1).filter((q) => !q.say); if (B.length !== 1) return m; const r = common(m, B[0]); return r.say || !r.t.length ? m : r; };
  const voidOf = async (q, host, m, f) => { const k = `${lv}/cut/${q.id}/${q.wall}`, id = `${q.id}:cut:${q.wall}`, o = await std('IfcOpeningElement', k, id, `Cut ${q.id}`, f, m && faceted(mesh([m], inchTo, f, 0)), I.IfcOpeningElementTypeEnum.OPENING); E('IfcRelVoidsElement', await G(`${k}/voids`), null, null, null, host, o); };
  for (const q of plan.gone) if (q.as !== 'glass' && q.as !== 'slab') {
    const x = state.walls[q.wall], F = frame(x), t = wallT(x) / 2 + 1, a = F.at(0), b = F.at(F.L), P = (p, s, n) => [p.p[0] + p.t[0] * s + p.n[0] * n, p.p[1] + p.t[1] * s + p.n[1] * n], c = plan.cut.cuts.find((k) => k.id === q.id);
    await voidOf(q, wallF[q.wall].wall, plan.ready.has(q.wall) ? null : nearTo(c.mesh, [[P(a, -2 * t, -t), P(b, 2 * t, -t), P(b, 2 * t, t), P(a, -2 * t, t)]], -6, wallH[q.wall] / IN + 6), wallF[q.wall]);
  }

  // ---- stairs: an IfcStair made of its flights (IfcStairFlight), landings (IfcSlab, LANDING) and railings (IfcRailing) ----
  // A flight is its true side view (treads, risers and a waist slab under them) pushed across its width; a stair of fixed shape
  // goes as the runs it is made of. A stair that goes round several times has no runs: its treads go as blocks, as the 3D view shows them.
  for (const pl0 of plan.stairs || []) {
    if (isMade(pl0)) { inStorey.push(await writeStair({ E, I, G, L, P, std, place, mesh, faceted, facts, psets, matOf, st, w, wd, elev, lv }, pl0)); await step(); continue; }      // made of real parts (stairdraw.js)
    const sst = state.stairs[pl0.id]; let pl = pl0;
    if (!pl.frames) { const r = asRuns(sst, pl.rise); if (r) pl = stairPlan({ ...sst, ...r, rail: { l: false, r: false } }, pl.rise); }
    const key = `${lv}/stair/${pl0.id}`, fS = place(st, w(pl.path[0]), wd(pl.u), elev), R = pl.R * IN, T = pl.T * IN, Wmm = pl.width * IN, waist = 6 * IN, body = [], rails = [];
    const blocks = (polys, top) => shape(polys.map((q) => solid(profile(refit(ringArea(q) < 0 ? [...q].reverse() : q), fS), Math.max(0, top - 10 * IN), Math.min(10 * IN, top))));
    // a bent run, a run the treads carry on from with no landing, or treads on a beam: the flight as the closed pieces the 3D view shows
    const pieces = pl.frames && pl.shape === 'runs' ? stairMesh(pl) : null, asMesh = (fr) => pieces && (fr.c || fr.line || fr.half?.same === false || pl.body === 'beam' || pl.steps.some((x) => x.join && x.run === fr.k));
    const meshShape = (list) => faceted(mesh(list, (p) => [p[0], p[1]], fS, 0));
    if (pl.frames) for (const fr of pl.frames) {
      if (asMesh(fr)) { body.push(await std('IfcStairFlight', `${key}/flight/${fr.k}`, `${pl0.id}:flight:${fr.k + 1}`, `Flight ${fr.k + 1}`, place(fS, fS.o, fS.d, elev), meshShape(pieces.filter((x) => x.kind === 'tread' && x.run === fr.k)), new I.IfcInteger(fr.n), new I.IfcInteger(fr.n - 1 + (pl.steps.some((x) => x.join && x.run === fr.k) ? 1 : 0)), P(R), P(T), I.IfcStairFlightTypeEnum[fr.c ? 'CURVED' : 'STRAIGHT'])); continue; }
      const ff = place(fS, w(fr.s), wd(fr.w), elev + fr.h0 * IN), q = flightProfile(fr.n, R, T, waist).reverse();
      const prof = E('IfcArbitraryClosedProfileDef', I.IfcProfileTypeEnum.AREA, null, E('IfcPolyline', [...q, q[0]].map((p) => pt(p[0], p[1]))));
      const sol = E('IfcExtrudedAreaSolid', prof, E('IfcAxis2Placement3D', pt(0, Wmm / 2, 0), dir(0, -1, 0), dir(1, 0, 0)), dir(0, 0, 1), P(Wmm));
      body.push(await std('IfcStairFlight', `${key}/flight/${fr.k}`, `${pl0.id}:flight:${fr.k + 1}`, `Flight ${fr.k + 1}`, ff, shape([sol]), new I.IfcInteger(fr.n), new I.IfcInteger(fr.n - 1), P(R), P(T), I.IfcStairFlightTypeEnum.STRAIGHT));
    } else {
      let i0 = 0; for (const [k, n] of pl.flights.entries()) { const mine = pl.steps.filter((x) => x.i > i0 && x.i < i0 + n); i0 += n; if (!mine.length) continue;
        body.push(await std('IfcStairFlight', `${key}/flight/${k}`, `${pl0.id}:flight:${k + 1}`, `Flight ${k + 1}`, place(fS, fS.o, fS.d, elev), shape(mine.map((x) => solid(profile(refit(ringArea(x.poly) < 0 ? [...x.poly].reverse() : x.poly), fS), x.top * IN - 10 * IN, 10 * IN))), new I.IfcInteger(n), new I.IfcInteger(n - 1), P(R), P(T), I.IfcStairFlightTypeEnum.STRAIGHT)); }
    }
    for (const [i, l] of pl.landings.entries()) body.push(await std('IfcSlab', `${key}/landing/${i}`, `${pl0.id}:landing:${i + 1}`, `Landing ${i + 1}`, place(fS, fS.o, fS.d, elev), pieces && pl.body !== 'blocks' ? meshShape(pieces.filter((x) => x.kind === 'landing' && x.i === i)) : blocks([l.poly], l.top * IN), I.IfcSlabTypeEnum.LANDING));
    const beam = pieces?.filter((x) => x.kind === 'beam') || [];
    if (beam.length) body.push(await std('IfcMember', `${key}/beam`, `${pl0.id}:beam`, 'Beam under the treads', place(fS, fS.o, fS.d, elev), meshShape(beam), I.IfcMemberTypeEnum.STRINGER));
    // a railing: its handrail, posts, slats or solid guard as one IfcRailing; glass panels as an IfcPlate of glass beside it
    const glass = [], panels = [];
    for (const r of pl.rails || []) {
      const parts = railMesh(r), side = r.side === 'l' ? 'left' : 'right', kind = r.kind || 'posts', gl = parts.filter((b) => b.part === 'glass'), rest = parts.filter((b) => b.part !== 'glass');
      const h = await std('IfcRailing', `${key}/rail/${r.side}`, `${pl0.id}:rail:${r.side}`, `Railing, ${side} going up${kind === 'posts' ? '' : `: ${kind}`}`, place(fS, fS.o, fS.d, elev), meshShape(rest), I.IfcRailingTypeEnum[kind === 'posts' ? 'HANDRAIL' : kind === 'glass' ? 'GUARDRAIL' : 'BALUSTRADE']);
      (kind === 'solid' ? panels : rails).push(h);
      if (gl.length) glass.push(await std('IfcPlate', `${key}/glass/${r.side}`, `${pl0.id}:glass:${r.side}`, `Glass panels, ${side} going up`, place(fS, fS.o, fS.d, elev), meshShape(gl), I.IfcPlateTypeEnum.NOTDEFINED));
    }
    const shapeType = pl.frames?.some((f) => f.c) ? (pl.frames.length === 1 && Math.abs(pl.frames[0].c * pl.frames[0].L) > 1.5 * Math.PI ? 'SPIRAL_STAIR' : 'CURVED_RUN_STAIR') : pl.frames?.length === 1 ? 'STRAIGHT_RUN_STAIR' : pl.frames?.length === 2 ? ({ 0: 'TWO_STRAIGHT_RUN_STAIR', 1: 'QUARTER_TURN_STAIR', 2: 'HALF_TURN_STAIR' }[Math.round(Math.abs(Math.atan2(pl.frames[0].w[0] * pl.frames[1].w[1] - pl.frames[0].w[1] * pl.frames[1].w[0], pl.frames[0].w[0] * pl.frames[1].w[0] + pl.frames[0].w[1] * pl.frames[1].w[1])) / (Math.PI / 2))] || 'NOTDEFINED') : 'NOTDEFINED';
    const hs = await std('IfcStair', key, pl0.id, `Stair ${pl0.id}`, fS, null, I.IfcStairTypeEnum[shapeType]); inStorey.push(hs);
    E('IfcRelAggregates', await G(`${key}/parts`), null, null, null, hs, [...body, ...rails, ...panels, ...glass]);
    E('IfcRelAssociatesMaterial', await G(`${key}/material`), null, null, null, [...body, ...panels], matOf(pl.mat || 'concrete'));
    if (glass.length) E('IfcRelAssociatesMaterial', await G(`${key}/glassmaterial`), null, null, null, glass, matOf('glass'));
    if (rails.length) E('IfcRelAssociatesMaterial', await G(`${key}/railmaterial`), null, null, null, rails, matOf(pl.railMat || 'steel'));
    const common = [['NumberOfRiser', new I.IfcCountMeasure(pl.n)], ['NumberOfTreads', new I.IfcCountMeasure(pl.steps.length)], ['RiserHeight', P(R)], ['TreadLength', P(T)]].map(([k, v]) => E('IfcPropertySingleValue', new I.IfcIdentifier(k), null, v, null));
    psets.push([`${key}/common`, hs, E('IfcPropertySet', await G(`${key}/common`), null, L('Pset_StairCommon'), null, common)]);
    await facts(key, hs, pl0.id, null, null, { Runs: pl.flights.length, Material: pl.mat || 'concrete', Railings: (pl.rails || []).map((r) => r.side).join('') || 'none', RailingKind: pl.railKind || 'posts', Body: pl.body || 'blocks', Turns: (pl.frames || []).map((f) => Math.round((f.c || 0) * f.L * 1800 / Math.PI) / 10).join(' '), RiseIn: Math.round(pl.rise * 100) / 100 });
    await step();
  }

  // ---- lifts: an IfcTransportElement ELEVATOR, standing on the lowest level it serves, made of the parts 3D shows ----
  for (const pl of plan.lifts || []) {
    const key = `${lv}/lift/${pl.id}`, f = place(st, w([(pl.doorLine[0][0] + pl.doorLine[1][0]) / 2, (pl.doorLine[0][1] + pl.doorLine[1][1]) / 2]), wd(pl.u), elev), own = liftMesh(pl).filter((q) => !['pit', 'head', 'room'].includes(q.part)), ring = ringArea(pl.outline) < 0 ? [...pl.outline].reverse() : pl.outline;
    const rep = own.length ? faceted(mesh(own, (p) => [p[0], p[1]], f, 0)) : shape([solid(profile(refit(ring), f), 0, 90 * IN)]);
    const h = await std('IfcTransportElement', key, pl.id, `Lift ${pl.id}`, f, rep, I.IfcTransportElementTypeEnum.ELEVATOR); inStorey.push(h);
    const vals = [['ClearWidth', P(pl.width * IN)], ['ClearDepth', P(pl.depth * IN)], ...(pl.drive ? [['ClearHeight', P(RULES.liftCarHeight.value * IN)]] : [])].map(([k, v]) => E('IfcPropertySingleValue', new I.IfcIdentifier(k), null, v, null));
    psets.push([`${key}/common`, h, E('IfcPropertySet', await G(`${key}/common`), null, L('Pset_TransportElementElevator'), null, vals)]);
    await facts(key, h, pl.id, null, null, { Drive: pl.drive ? DRIVES[pl.drive] : 'not picked', DoorIn: pl.door, TravelIn: Math.round((pl.rise || 0) * 100) / 100, Stops: pl.stopsAt?.length || 1, ...(pl.drive ? { PitIn: pl.pit, OverheadIn: pl.over } : {}) });
    await step();
  }

  // ---- escalators: an IfcTransportElement ESCALATOR on the level its lower end stands on, made of the parts 3D shows ----
  for (const pl of plan.escs || []) {
    const key = `${lv}/escalator/${pl.id}`, f = place(st, w(pl.o), wd(pl.u), elev), h = await std('IfcTransportElement', key, pl.id, `Escalator ${pl.id}`, f, faceted(mesh(escMesh(pl), (p) => [p[0], p[1]], f, 0)), I.IfcTransportElementTypeEnum.ESCALATOR); inStorey.push(h);
    await facts(key, h, pl.id, null, null, { StepWidthIn: pl.width, SlopeDegrees: pl.angle, Runs: pl.run, RiseIn: Math.round(pl.rise * 100) / 100, LengthIn: Math.round(pl.H * 100) / 100, PitLengthIn: RULES.escalator.pit, PitWidthIn: pl.pitW, PitDepthIn: RULES.escalator.pitDepth });
    await step();
  }

  // ---- the slab this level stands on ----
  if (plan.slab) {
    const d = level.slab * IN, f = place(st, [0, 0], [1, 0], elev), key = `${lv}/slab`;
    const hs = await std('IfcSlab', key, 'slab', `Slab of ${level.name}`, f, shape(faces(plan.slab, f).map((p) => solid(p, -d, d))), I.IfcSlabTypeEnum.FLOOR); inStorey.push(hs);
    const C = plan.gone.filter((q) => q.as === 'slab'), open = C.length ? intersect(union(C.flatMap((q) => sliceAt(q.mesh, -0.01))), plan.slab) : [], P = plan.slab.flat(), [x0, x1, y0, y1] = [0, 1].flatMap((k) => [Math.min(...P.map((p) => p[k])) - 2, Math.max(...P.map((p) => p[k])) + 2]);
    for (const q of C) await voidOf(q, hs, nearTo(q.mesh, [[[x0, y0], [x1, y0], [x1, y1], [x0, y1]]], -level.slab - 6, 6), f);
    await facts(key, hs, 'slab', 'Qto_SlabBaseQuantities', { Depth: d, NetArea: (Math.abs(plan.slab.reduce((a, r) => a + ringArea(r), 0)) - Math.abs(open.reduce((a, r) => a + ringArea(r), 0))) * MM * MM });
  }

  E('IfcRelContainedInSpatialStructure', await G(`${lv}/elements`), null, null, null, inStorey, hSt);
  for (const [k, h, p] of psets) E('IfcRelDefinesByProperties', await G(`${k}/rel`), null, null, null, [h], p);
  for (const [k, h, t, of] of usage) {
    const mk = `${of}|${t}`; if (!mats.has(mk)) mats.set(mk, E('IfcMaterialLayerSet', [E('IfcMaterialLayer', E('IfcMaterial', L(of[0].toUpperCase() + of.slice(1)), null, null), new I.IfcNonNegativeLengthMeasure(t), null, null, null, null, null)], L(`Wall ${Math.round(t * 100) / 100} mm`), null));
    E('IfcRelAssociatesMaterial', await G(`${k}/material`), null, null, null, [h], E('IfcMaterialLayerSetUsage', mats.get(mk), I.IfcLayerSetDirectionEnum.AXIS2, I.IfcDirectionSenseEnum.POSITIVE, N(-t / 2), null));
  }
  // the file must hold exactly what the plan said
  const there = new Set(made.map((x) => x.id)), lost = [...plan.walls.map((x) => x.w.id), ...(plan.members || []).map((b) => `${b.id}${b.el.role === 'joist' ? `:${b.key.split(':')[1]}` : ''}${b.part === 'out' ? ':casing' : ''}`), ...plan.opens.filter((o) => !o.bare).map((o) => (o.g.fill === 'none' ? `${o.g.id}:opening` : o.g.id)), ...plan.solids.map((g) => g.id), ...plan.opens.map((o) => inGlassDoor(plan.A, o.g)?.id).filter(Boolean), ...(plan.slab ? ['slab'] : []), ...plan.shapes.map((b) => b.id), ...plan.gone.filter((q) => q.as !== 'glass').map((q) => `${q.id}:cut:${q.wall}`), ...(plan.stairs || []).map((p) => p.id), ...(plan.trees || []).map((p) => p.f.id), ...(plan.lights || []).map((p) => p.f.id), ...(plan.ground?.ids || []), ...(plan.lifts || []).map((p) => p.id), ...(plan.escs || []).map((p) => p.id)].filter((id) => !there.has(id));
  if (lost.length) throw new Error(`${lost.length} of the promised elements did not get written (${lost.slice(0, 3).join(', ')})`);
  await step();
  // web-ifc 0.0.81 leaves the header's last field empty ($) where the standard wants text
  return new TextDecoder().decode(api.SaveModel(m)).replace(/^(FILE_NAME\(.*),\$\);$/m, "$1,'');");
  } finally { api.CloseModel(m); }
}
function within(h, r) { const [x, y] = h[0]; let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; }
