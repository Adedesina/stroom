import { isLighting } from './lighting/lamps.js';
import { drawGround, nameGround, drawSiteEdge, drawFence, tagBeds, cutGround, drawLand } from './groundplan.js';
import { bedPieces, plantingOf, nameOfKind } from './planting.js';
import { landOf, levelOfGround } from './ground.js';
import { readOf, sizes, fmtIn } from './units.js';
import { runPoint } from './stairs.js';
import { drawPlan, isMade, cutFill, groundsOf } from './stairdraw.js';
import { DRIVES } from './lifts.js';
// Canvas drawing of the plan, lenses, bands and previews.
import { pointAt } from './walls.js';
import { drawSite, drawOthers, drawSizes, drawScale, drawAttribution, plainText } from './siterender.js';
import { hexStr, labMix, rgbaOf as rgba } from './style.js';
import { wallPrisms, boxes } from './prisms.js';
import { project } from './built.js';
import { upOf } from './dormer.js';
import { railOf, railPlan } from './railing.js';
import { endsUnder } from './stairwalls.js';
import { shapesOf as solidsOf, bodiesOf, planOf, sliceAt, footOf, cutLevel, slabCuts, PLAN_CUT } from './carve.js';
import { framed, footOfMember } from './framing.js';
import { joineryOf, planOf as planOfParts } from './joinery.js';
import { openOf, mostOpen, leafRoom, touching } from './doormove.js';
import { slideLine } from './sidedoor.js';
import { union, intersect, CELL_IN } from './walls.js';
import { frame } from './openings.js';
import { RULES } from './rules.js';
import { symbolOf, reachOf } from './symbols.js';
import { SYMBOLS } from './symbolset.js';
import { markOf, seedOf } from './marks.js';
import { planArt } from './planart.js';
import { layFloor, okFloor } from './floors.js';
import { marksOf as caseMarks, sidesOf } from './casework.js';
import { layoutRooms, layoutMarks, hits } from './labels.js';
import { scaleBar, foot } from './paper.js';
import { isGrown, treeOf, marksOf } from './trees.js';
export const midOf = (wg) => pointAt(wg.P, 0.5);

// Monochrome (Stroom design, 2026-12-17): rooms are near-white greys, walls ink. Colour only means something:
// amber = sun, red = breaks a rule, green = clear. Selection is shown with a soft ink halo, not a colour.
const TINT = { Bath: '#f1f1ef', 'Half bath': '#f1f1ef', Hall: '#efeeeb', Closet: '#e9e8e4' };
const tintFor = (tag) => TINT[tag] || '#f8f7f5';
let INK = '#111211';
// how strong the lines are (2026-12-26). The owner: "all the furniture and the walls kind of read as the same plane". Walls are the darkest thing; what is built in
// (closets, counters, stairs) is lighter; what can be moved is lighter still; a floor is only a whisper. Each is a share of full ink, 0 to 100, and the person can set it
export const WEIGHTS = { walls: 100, furniture: 40, floors: 100 };
let LW = WEIGHTS, WI = INK, FI = INK, BI = INK;
const faded = (ink, paper, k) => hexStr(labMix(parseInt(ink.slice(1), 16), parseInt(paper.slice(1), 16), Math.max(0, Math.min(0.9, k))));
const setWeights = (w, SH) => { LW = { ...WEIGHTS, ...(w || {}) }; const p = SH ? SHEET.paper : '#f8f7f5', f = LW.furniture / 100; WI = faded(INK, p, 0.75 * (1 - LW.walls / 100)); FI = faded(INK, p, 0.68 * (1 - f)); BI = faded(INK, p, 0.42 * (1 - f)); };
const RED = '#d24a3a', AMBER = '#e0a23a', GREEN = '#2f8a5b', MUT = '#8a8b86', SAID = '#55564f', HALO = 'rgba(17,18,17,0.16)';
// Sheet mode (presentation drawing, like a printed floor-plan sheet): warm paper, ONE ink colour (looks.js) for poché and
// monoline drawing, hatched living floors, tiled wet rooms. The ink is a choice; the method is the style.
let SHEET = null, SHEETMODE = false, SHEETF = { hatch: 0, shadows: false }, GRAIN = null;
const sheetPalette = (L) => ({ ink: hexStr(L.deep), paper: hexStr(L.paper), floor: hexStr(labMix(L.paper, 0xffffff, 0.3)), wet: hexStr(labMix(L.paper, L.accent, 0.12)), rule: rgba(L.deep, 0.24), soft: rgba(L.deep, 0.7), furn: hexStr(labMix(L.paper, 0xffffff, 0.55)) });
const SANS = '"Helvetica Neue", Helvetica, Arial, sans-serif', MONO = 'ui-monospace, "SF Mono", Menlo, monospace';
let FACE = MONO;      // the Studio writes everything in one face

let stateNow = null;      // what is being drawn: a tree stands on its shapes
export function draw(cv, view, s, A, ui) {
  stateNow = s;
  const g = cv.getContext('2d'), dpr = ui.print?.dpr || window.devicePixelRatio || 1;
  const Wpx = cv.clientWidth, Hpx = cv.clientHeight;
  if (cv.width !== Wpx * dpr || cv.height !== Hpx * dpr) { cv.width = Wpx * dpr; cv.height = Hpx * dpr; }
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, Wpx, Hpx);
  const SH = !!ui.sheet && !!ui.look; SHEETMODE = SH; SHEET = SH ? sheetPalette(ui.look) : null; if (SH) SHEETF = ui.look.F; INK = SH ? SHEET.ink : '#111211';
  setWeights(ui.weights, SH);
  if (ui.print && !SH) { g.fillStyle = '#ffffff'; g.fillRect(0, 0, Wpx, Hpx); }
  if (SH) { g.fillStyle = SHEET.paper; g.fillRect(0, 0, Wpx, Hpx); if (SHEETF.hatch > 0) paperGrain(g, Wpx, Hpx); }
  const S = view.scale, X = (x) => view.ox + x * S, Y = (y) => view.oy + y * S;
  const W = A.W, H = A.H;
  // every piece of text on the plan and the box it takes, from the plan's origin: nothing is laid over anything else
  const texts = (ui.texts = []), org = (b) => [b[0] - view.ox, b[1] - view.oy, b[2] - view.ox, b[3] - view.oy];
  const fixed = (t, x, y, size, color, weight, shifts = [0, 12, -12]) => {
    const w = textWidth(g, t, size, weight, MONO);
    for (const d of shifts) { const b = org([x - w / 2 - 1, y + d - size * 0.6, x + w / 2 + 1, y + d + size * 0.6]); if (texts.some((q) => hits(b, q.box))) continue; texts.push({ kind: 'fixed', text: t, size, box: b }); label(g, t, x, y + d, size, color, weight, MONO); return; }
  };
  const isSel = (id) => (ui.selSet ? ui.selSet.has(id) : ui.sel === id), many = ui.selSet && ui.selSet.size > 1;
  const Xg = (i) => X(i + (A.ox || 0)), Yg = (j) => Y(j + (A.oy || 0));      // grid cell -> screen (the grid starts at ox, oy)
  const rect = (R) => [X(R.x), Y(R.y), R.w * S, R.h * S];

  // the site (a reference compartment): roads, sidewalks, parcels, neighbours, the lot line
  if (ui.siteGeo) drawSite(g, ui.siteGeo, X, Y, S, ui);

  // neighbour ghost
  const nb = SH ? null : s.shell.neighbor;
  if (nb) {
    g.save(); g.setLineDash([4, 4]); g.strokeStyle = '#b9b8b2'; g.lineWidth = 1;
    g.strokeRect(X(W), Y(0), 18 * S, H * S);
    g.fillStyle = 'rgba(17,18,17,0.04)'; g.fillRect(X(W), Y(nb.wet.y0), 10 * S, (nb.wet.y1 - nb.wet.y0) * S);
    g.strokeRect(X(W), Y(nb.wet.y0), 10 * S, (nb.wet.y1 - nb.wet.y0) * S);
    g.restore();
    label(g, nb.name.toUpperCase(), X(W + 9), Y(4), 10, SAID, 400, MONO);
    label(g, 'THEIR BATH', X(W + 5), Y((nb.wet.y0 + nb.wet.y1) / 2), 10, SAID, 400, MONO);
  }

  // rooms
  for (const rm of A.rooms) {
    if (rm.open) {      // no floor here: a dashed cross, and whatever is drawn below shows through
      g.save(); g.beginPath(); eachStrip(g, rm.cells, W, Xg, Yg, S, (x, y, w) => g.rect(x, y, w + 0.4, S + 0.4)); g.clip();
      g.strokeStyle = MUT; g.lineWidth = 1; g.setLineDash([6, 5]); const x0 = Xg(rm.minI), x1 = Xg(rm.maxI + 1), y0 = Yg(rm.minJ), y1 = Yg(rm.maxJ + 1);
      line(g, x0, y0, x1, y1); line(g, x0, y1, x1, y0); g.restore(); continue;
    }
    g.fillStyle = SH ? (/Bath/.test(rm.tag) ? SHEET.wet : SHEET.floor) : tintFor(rm.tag);
    fillCells(g, rm.cells, W, Xg, Yg, S);
    const laid = okFloor(rm.said?.floor); if (laid) {      // what the person laid here (floors.js), from the inside of the walls
      g.save(); g.beginPath(); eachStrip(g, rm.cells, W, Xg, Yg, S, (x, y, w) => g.rect(x, y, w + 0.4, S + 0.4)); g.clip(); g.globalAlpha = 1; layFloor(g, laid, [Xg(rm.minI), Yg(rm.minJ), Xg(rm.maxI + 1), Yg(rm.maxJ + 1)], S / 6, [g.canvas.clientWidth || Wpx, g.canvas.clientHeight || Hpx], faded(INK, SH ? SHEET.paper : '#f8f7f5', 0.9 * (1 - LW.floors / 100)), !!rm.said.turn); g.restore();
    } else if (SH && !/Bedroom|Closet/.test(rm.tag)) {   // wood boards in living areas, a tile grid in wet rooms
      g.save(); g.beginPath(); eachStrip(g, rm.cells, W, Xg, Yg, S, (x, y, w) => g.rect(x, y, w + 0.4, S + 0.4)); g.clip();
      g.strokeStyle = SHEET.rule; g.lineWidth = 0.8; const x0 = Xg(rm.minI), x1 = Xg(rm.maxI + 1), y0 = Yg(rm.minJ), y1 = Yg(rm.maxJ + 1);
      if (/Bath/.test(rm.tag)) { const st = Math.max(5, S); for (let x = x0; x <= x1; x += st) line(g, x, y0, x, y1); for (let y = y0; y <= y1; y += st) line(g, x0, y, x1, y); }
      else { const st = Math.max(4, S * 0.7); for (let x = x0; x <= x1; x += st) line(g, x, y0, x, y1); }
      g.restore();
    }
  }

  // tracing paper (levels): the level below, faint, so walls can be lined up with it; and the edge of the slab this
  // level stands on (it covers this level's walls and the ones below, out to their outside faces)
  const rings = (L) => { for (const r of L) { r.forEach(([x, y], i) => (i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y)))); g.closePath(); } };
  // a floor is not glass: on paper the level below is seen only past the edge of this one and through its openings, as the lines one looks down on
  const paper = SH || !!ui.print, below = (fn) => { g.save(); if (paper && ui.floor?.rings.length) { g.beginPath(); g.rect(-10, -10, Wpx + 20, Hpx + 20); rings(ui.floor.rings); g.clip('evenodd'); } fn(); g.restore(); };
  if (ui.under) below(() => { g.beginPath(); if (paper) { rings(ui.under.fp || []); g.strokeStyle = MUT; g.lineWidth = 0.8; g.stroke(); } else { rings(ui.under.rings); g.fillStyle = 'rgba(17,18,17,0.13)'; g.fill('evenodd'); } });
  if (ui.slab && ui.slab.length) {
    g.save(); g.beginPath(); rings(ui.slab);
    if (paper) { g.strokeStyle = INK; g.lineWidth = 0.8; } else { g.strokeStyle = MUT; g.lineWidth = 1; g.setLineDash([7, 3, 1.5, 3]); } g.stroke(); g.restore();
  }

  // shapes (carve.js), as a plan cut 4 ft above the floor: here what of them lies below the cut, the lower ones first; the cut faces and what hangs over come with the walls
  const Q = solidsOf(s), editing = !SH && !ui.print, RP = (R) => { g.beginPath(); for (const r of R) { r.forEach(([x, y], i) => (i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y)))); g.closePath(); } };
  const holesOf = slabCuts(s, 'slab').map((c) => ({ id: c.id, R: ui.floor?.rings.length ? intersect(sliceAt(c.mesh, -0.01), ui.floor.rings) : [] })).filter((h) => h.R.length), bodies = Q.drawn.filter((b) => !b.draped && b.ground !== 'steps' && b.ground !== 'fence').map((b) => ({ b, p: planOf(b.mesh) })).sort((a, b) => Math.min(a.p.hi, PLAN_CUT) - Math.min(b.p.hi, PLAN_CUT));
  for (const { R } of holesOf) {      // the floor is open here
    g.save(); RP(R); g.fillStyle = SH ? SHEET.paper : '#ffffff'; g.fill('evenodd'); g.clip('evenodd'); g.strokeStyle = MUT; g.lineWidth = 1; g.setLineDash([6, 5]); const x = R.flat().map((q) => X(q[0])), y = R.flat().map((q) => Y(q[1])), [x0, x1, y0, y1] = [Math.min(...x), Math.max(...x), Math.min(...y), Math.max(...y)]; line(g, x0, y0, x1, y1); line(g, x0, y1, x1, y0); g.restore();
    RP(R); g.strokeStyle = INK; g.lineWidth = 1; g.stroke();
  }
  // those of other levels: what goes through this one is cut here too, in grey; what stands on the floor below is traced
  for (const { st, dz, next } of ui.around || []) for (const b of [...bodiesOf(st), ...(dz > 0 ? framed(st).filter((q) => q.el.thru) : [])]) { const R = sliceAt(b.mesh, dz + PLAN_CUT); if (R.length) { RP(R); g.fillStyle = SH ? SHEET.soft : 'rgba(17,18,17,0.42)'; g.fill('evenodd'); } else if (next) { const p = planOf(b.mesh, 1e6); if (p.hi <= dz + PLAN_CUT) below(() => { RP(p.low); if (paper) { g.strokeStyle = MUT; g.lineWidth = 0.8; g.stroke(); } else { g.fillStyle = 'rgba(17,18,17,0.07)'; g.fill('evenodd'); } }); } }
  for (const sh of Object.values(s.shapes || {})) if (isSel(sh.id) && !sh.hide) { RP(footOf(sh)); g.strokeStyle = HALO; g.lineWidth = 9; g.lineJoin = 'round'; g.stroke(); g.lineJoin = 'miter'; }
  if (Q.land) for (const q of Q.land.pieces) drawGround(g, q, { X, Y, S, paper: SH || !!ui.print, on: isSel(q.id) }); for (const q of Q.land?.fences || []) drawFence(g, q, { X, Y, S, paper: SH || !!ui.print, on: isSel(q.id) }); if (Q.land?.lot?.own) drawSiteEdge(g, Q.land.lot.rings, { X, Y, paper: SH || !!ui.print, on: isSel(Q.land.lot.own) }); if (Q.land?.form) drawLand(g, Q.land, s, { X, Y, S, paper: SH || !!ui.print, isSel });
  for (const { b, p } of bodies) {
    if (b.ground || (!p.low.length && !p.lines.length)) continue; if (p.low.length) { RP(p.low); g.fillStyle = b.look === 'glass' ? 'rgba(200,215,220,0.35)' : SH ? (b.look === 'furn' ? SHEET.furn : SHEET.paper) : '#ffffff'; g.fill('evenodd'); }
    g.strokeStyle = INK; g.lineCap = 'round'; for (const heavy of [false, true]) { g.lineWidth = heavy ? 1.3 : 0.7; g.beginPath(); for (const [u, v, h] of p.lines) if (h === heavy) { g.moveTo(X(u[0]), Y(u[1])); g.lineTo(X(v[0]), Y(v[1])); } g.stroke(); } g.lineCap = 'butt';
  }

  // columns and beams (framing.js): the same solids as in 3D, cut at the same height. A column is solid where it is cut, a beam overhead is dashed, a joist is one line
  const posts = framed(s).map((b) => ({ b, p: planOf(b.mesh) })); for (const id of [...Object.keys(s.columns || {}), ...Object.keys(s.beams || {})]) if (isSel(id)) { RP(footOfMember(s, id)); g.strokeStyle = HALO; g.lineWidth = 8; g.lineJoin = 'round'; g.stroke(); g.lineJoin = 'miter'; }
  for (const { p } of posts) if (p.low.length) { RP(p.low); g.fillStyle = SH ? SHEET.paper : '#ffffff'; g.fill('evenodd'); g.strokeStyle = INK; g.lineWidth = 1; g.beginPath(); for (const [u, v] of p.lines) { g.moveTo(X(u[0]), Y(u[1])); g.lineTo(X(v[0]), Y(v[1])); } g.stroke(); }
  // a pitched roof is overhead: its eaves dashed, and its ridges, hips and valleys in light lines, so that the room under it stays readable
  for (const r of ui.roofLines || []) { g.save(); g.strokeStyle = MUT; g.lineWidth = r.k === 'edge' ? 1.1 : 0.9; g.setLineDash(r.k === 'edge' ? [9, 5] : r.k === 'valley' ? [2, 3] : []); g.globalAlpha = r.k === 'edge' ? 0.9 : 0.55; line(g, X(r.a[0]), Y(r.a[1]), X(r.b[0]), Y(r.b[1])); g.restore(); }
  for (const r of ui.roofPicked || []) { g.save(); g.setLineDash([]); g.strokeStyle = HALO; g.lineWidth = 8; g.strokeRect(X(r.x), Y(r.y), r.w * S, r.d * S); g.strokeStyle = INK; g.lineWidth = 1.6; g.strokeRect(X(r.x), Y(r.y), r.w * S, r.d * S); g.restore(); }

  // stairs (stairs.js), drawn as a plan cut 4 ft above the floor: this level's own climb UP (treads above the cut dashed,
  // a break line where the cut crosses), the stairs arriving from the level below are seen DN through their well
  const stairPath = (P) => { g.beginPath(); P.forEach(([x, y], i) => (i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y)))); };
  // a lift with a drive: the shaft, the car with its cross, rails, counterweight or jacks, its doors, and dashed the room its machine needs:
  // beside a hydraulic one on its lowest level, over a traction one on its highest
  const drawDriven = (pl, ghost, own) => {
    g.save(); const ring = (r) => poly(g, r, X, Y), kind = DRIVES[pl.drive].toUpperCase(), wide = (r) => Math.max(...r.map((p) => X(p[0]))) - Math.min(...r.map((p) => X(p[0]))), mid = (r) => [X((r[0][0] + r[2][0]) / 2), Y((r[0][1] + r[2][1]) / 2)];
    ring(pl.outline); g.fillStyle = ghost ? 'rgba(255,255,255,0.55)' : SH ? SHEET.paper : '#fbfbf9'; g.fill(); if (!ghost && isSel(pl.id)) { g.strokeStyle = HALO; g.lineWidth = 9; g.stroke(); }
    g.strokeStyle = INK; g.lineWidth = 0.9; g.setLineDash(ghost ? [6, 4] : []); ring(pl.outline); g.stroke();
    g.lineWidth = 1.4; ring(pl.car); g.stroke(); const [a, b, c, d] = pl.car; g.lineWidth = 0.7; g.beginPath(); g.moveTo(X(a[0]), Y(a[1])); g.lineTo(X(c[0]), Y(c[1])); g.moveTo(X(b[0]), Y(b[1])); g.lineTo(X(d[0]), Y(d[1])); g.stroke();
    g.setLineDash([]); g.fillStyle = INK; for (const r of pl.guides) { ring(r); g.fill(); } if (pl.weight) { ring(pl.weight); g.lineWidth = 0.9; g.stroke(); const [p, q, r, s] = pl.weight; g.lineWidth = 0.6; g.beginPath(); g.moveTo(X(p[0]), Y(p[1])); g.lineTo(X(r[0]), Y(r[1])); g.moveTo(X(q[0]), Y(q[1])); g.lineTo(X(s[0]), Y(s[1])); g.stroke(); }
    for (const [x, y] of pl.jacks || []) { g.beginPath(); g.arc(X(x), Y(y), Math.max(1.5, S * 0.5), 0, 7); g.lineWidth = 1; g.stroke(); }
    if (pl.stop !== false) { const [p, q] = pl.doorLine; g.lineWidth = 3; g.beginPath(); g.moveTo(X(p[0]), Y(p[1])); g.lineTo(X(q[0]), Y(q[1])); g.stroke(); }
    if (pl.room && (pl.room.above ? pl.on == null || pl.on === pl.upTo : own)) { g.setLineDash([7, 4]); g.lineWidth = 1; ring(pl.room.poly); g.stroke(); g.setLineDash([]); const say = (pl.room.above ? ['MACHINE ROOM ABOVE', 'MACHINE ABOVE'] : ['MACHINE ROOM', 'MACHINE']).find((t) => textWidth(g, t, 8, 500, MONO) < wide(pl.room.poly) - 4), m = mid(pl.room.poly); if (say) fixed(say, m[0], pl.room.above ? Math.min(...pl.room.poly.map((p) => Y(p[1]))) + 9 : m[1], 8, INK, 500); }
    const w = wide(pl.car) - 4, L = pl.stop === false ? ['LIFT · NO STOP', 'LIFT'] : [`${kind} LIFT`, 'LIFT'], say = L.find((t) => textWidth(g, t, 9, 600, MONO) < w), m = mid(pl.car); if (say) fixed(say, m[0], m[1], 9, INK, 600);
    g.restore();
  };
  // a lift: the car with its cross, and the door line
  const drawLift = (pl, ghost, own = false) => {
    if (pl.drive) { drawDriven(pl, ghost, own); return; }
    g.save(); poly(g, pl.outline, X, Y); g.fillStyle = ghost ? 'rgba(255,255,255,0.55)' : SH ? SHEET.paper : '#fbfbf9'; g.fill();
    if (!ghost && isSel(pl.id)) { g.strokeStyle = HALO; g.lineWidth = 9; g.stroke(); }
    g.strokeStyle = INK; g.lineWidth = 1.4; g.setLineDash(ghost ? [6, 4] : []); poly(g, pl.outline, X, Y); g.stroke();
    const [a, b, c, d] = pl.outline; g.lineWidth = 0.8; g.beginPath(); g.moveTo(X(a[0]), Y(a[1])); g.lineTo(X(c[0]), Y(c[1])); g.moveTo(X(b[0]), Y(b[1])); g.lineTo(X(d[0]), Y(d[1])); g.stroke();
    if (pl.stop !== false) { const [p, q] = pl.doorLine; g.lineWidth = 3; g.beginPath(); g.moveTo(X(p[0]), Y(p[1])); g.lineTo(X(q[0]), Y(q[1])); g.stroke(); }
    const wide = Math.max(Math.abs(a[0] - c[0]), 0) * S - 4, say = (pl.stop === false ? ['LIFT · NO STOP', 'LIFT'] : ['LIFT']).find((t) => textWidth(g, t, 9, 600, MONO) < wide);
    if (say) fixed(say, X((a[0] + c[0]) / 2), Y((a[1] + c[1]) / 2), 9, INK, 600);
    g.restore();
  };
  const stairGrips = (pl) => { g.setLineDash([]); g.lineWidth = 1.4; g.strokeStyle = HALO; g.fillStyle = '#fff'; const F = pl.frames.filter((f) => !f.line); for (const f of F) for (const at of f.k ? [f.s, f.e] : [f.e]) { g.beginPath(); g.arc(X(at[0]), Y(at[1]), 5, 0, 7); g.fill(); g.strokeStyle = INK; g.stroke(); } for (const f of F) if (f.L > 0) { const m = runPoint(f, f.L / 2), x = X(m[0]), y = Y(m[1]); g.beginPath(); g.moveTo(x, y - 6); g.lineTo(x + 6, y); g.lineTo(x, y + 6); g.lineTo(x - 6, y); g.closePath(); g.fill(); g.strokeStyle = INK; g.stroke(); } for (const l of pl.landings) if (l.grip && !l.flow) { const [x, y] = [X(l.grip[0]), Y(l.grip[1])]; g.beginPath(); g.rect(x - 4.5, y - 4.5, 9, 9); g.fill(); g.strokeStyle = INK; g.stroke(); } };
  // an escalator: its truss, its floor plates and combs, its steps, and the two handrails; an arrow the way it carries people. On its own level
  // the part above the cut is dashed; the level above shows what its opening shows
  const drawEsc = (pl, up, ghost) => {
    const CUT = 48, ring = (r) => poly(g, r, X, Y), seg = ([a, b]) => { g.beginPath(); g.moveTo(X(a[0]), Y(a[1])); g.lineTo(X(b[0]), Y(b[1])); g.stroke(); }; g.save(); g.fillStyle = ghost ? 'rgba(255,255,255,0.55)' : SH ? SHEET.paper : '#fbfbf9'; const clip = up ? pl.outline : pl.wells[0]; ring(clip); g.fill();
    if (!ghost && isSel(pl.id)) { ring(clip); g.strokeStyle = HALO; g.lineWidth = 9; g.stroke(); } g.save(); if (!up) { ring(clip); g.clip(); } g.strokeStyle = INK;
    g.lineWidth = 0.7; for (const st of pl.steps) { g.setLineDash(up && st.top > CUT ? [3, 3] : []); ring(st.poly); g.stroke(); } g.setLineDash([]); g.lineWidth = 0.8; for (const r of pl.rails2) { ring(r); g.stroke(); } g.lineWidth = 1.8; for (const c of pl.combs) seg(c); g.restore();
    g.strokeStyle = INK; g.setLineDash(ghost ? [6, 4] : []); g.lineWidth = 1.1; ring(clip); g.stroke(); g.setLineDash([]);
    const cut = up && pl.steps.find((st) => st.top > CUT); if (cut) { const [a, b, c, d] = [pl.outline[0], pl.outline[3], cut.poly[0], cut.poly[1]], k = (q, w, m) => [q[0] + pl.u[0] * w + (m[0] - pl.o[0]), q[1] + pl.u[1] * w + (m[1] - pl.o[1])], at = (c[0] - pl.o[0]) * pl.u[0] + (c[1] - pl.o[1]) * pl.u[1]; void d; g.lineWidth = 1.3; seg([k(pl.o, at - 1.5, a), k(pl.o, at + 1.5, b)]); }
    // the arrow: on the steps this level sees, pointing the way it runs
    const [p, q] = up ? [pl.path[0], pl.path[1]] : [pl.wells[0][0].map((_, i) => (pl.wells[0][0][i] + pl.wells[0][3][i]) / 2), pl.path[1]], L = up ? 0.42 : 0.92, s = [p[0] + (q[0] - p[0]) * 0.06, p[1] + (q[1] - p[1]) * 0.06], e = [p[0] + (q[0] - p[0]) * L, p[1] + (q[1] - p[1]) * L], [f, t] = pl.run === 'down' ? [e, s] : [s, e], an = Math.atan2(t[1] - f[1], t[0] - f[0]), h = Math.max(6, Math.min(11, S * 1.4));
    g.lineWidth = 1.2; g.fillStyle = INK; seg([f, t]); g.beginPath(); g.moveTo(X(t[0]), Y(t[1])); g.lineTo(X(t[0]) - h * Math.cos(an - 0.4), Y(t[1]) - h * Math.sin(an - 0.4)); g.lineTo(X(t[0]) - h * Math.cos(an + 0.4), Y(t[1]) - h * Math.sin(an + 0.4)); g.closePath(); g.fill(); if (S > 2) { const o = up ? pl.outline[0].map((v, i) => (v + pl.outline[3][i]) / 2) : pl.arrive.mid, k = up ? -1.8 : 1.8; fixed(pl.run === 'down' ? 'DN' : 'UP', X(o[0] + pl.u[0] * k), Y(o[1] + pl.u[1] * k), 9, INK, 600); } g.restore();
  };
  const drawStair = (pl, up, ghost = false) => {
    if (pl.lift) { drawLift(pl, ghost, up); return; }
    if (!ghost && isMade(pl)) { drawPlan({ g, X, Y, S, ink: BI, cutInk: WI, halo: HALO, paper: SH ? SHEET.paper : ui.print ? '#ffffff' : '#fbfbf9', hatched, fixed, sheet: paper, sel: isSel(pl.id), floor: ui.floor?.rings, lw: SH ? ui.look.lw || 1 : 1, roomed: up && Object.values(s.walls || {}).some((q) => q.under && endsUnder(s, q.id, pl)) }, pl, up); if (up && isSel(pl.id)) stairGrips(pl); return; }
    if (pl.esc) { drawEsc(pl, up, ghost); return; }
    g.save();
    // a stair of several turns: its own level sees the first one, the level above only what its opening shows
    const many = pl.turns > 1, open = many && !up, steps = many ? pl.steps.filter((st) => (up ? st.turn === 1 : pl.wells.includes(st.poly))) : pl.steps, lands = many ? pl.landings.filter((l) => (up ? l.turn === 1 : pl.wells.includes(l.poly))) : pl.landings;
    g.fillStyle = ghost ? 'rgba(255,255,255,0.55)' : SH ? SHEET.paper : '#fbfbf9'; for (const r of open ? pl.wells : [pl.outline]) { poly(g, r, X, Y); g.fill(); }
    if (!ghost && isSel(pl.id)) { g.strokeStyle = HALO; g.lineWidth = 9; g.stroke(); }
    const CUT = 48, cutStep = up ? steps.find((st) => st.top > CUT) : null;
    g.lineWidth = 0.9; g.strokeStyle = BI;
    for (const st of steps) { g.setLineDash(up && st.top > CUT ? [3, 3] : []); poly(g, st.poly, X, Y); g.stroke(); }
    for (const ld of lands) { g.setLineDash(up && ld.top > CUT ? [3, 3] : []); poly(g, ld.poly, X, Y); g.stroke(); }
    g.setLineDash(ghost ? [6, 4] : []); g.lineWidth = 1.6; if (!open) { poly(g, pl.outline, X, Y); g.stroke(); }
    if (!ghost && up && pl.frames && isSel(pl.id)) stairGrips(pl);
    // railings (a stair drawn run by run): a thin double line just inside each side it has one on
    for (const r of up ? pl.rails || [] : []) { g.setLineDash([]); g.lineWidth = 0.7; g.strokeStyle = BI; stairPath(r.pts); g.stroke(); }
    if (cutStep) {   // the break line, slanted across the stair where the cut plane meets it
      const [a, b, c, d] = cutStep.poly, m1 = [(a[0] + d[0]) / 2, (a[1] + d[1]) / 2], k = 0.35;
      const p0 = [d[0] + (a[0] - d[0]) * -0.05, d[1] + (a[1] - d[1]) * -0.05], p1 = [b[0] + (c[0] - b[0]) * k + (b[0] - a[0]) * 0.6, b[1] + (c[1] - b[1]) * k + (b[1] - a[1]) * 0.6];
      g.setLineDash([]); g.lineWidth = 1.3; g.strokeStyle = BI; g.beginPath(); g.moveTo(X(p0[0]), Y(p0[1])); g.lineTo(X(p1[0]), Y(p1[1])); g.stroke(); void m1;
    }
    // the walking line: from the foot UP, or from the top DN
    const P = !many ? (up ? pl.path : [...pl.path].reverse()) : up ? [...pl.path.slice(0, 3), pl.arrive.mid] : pl.path.slice(-3).reverse();
    g.setLineDash([]); g.lineWidth = 1.1; g.strokeStyle = BI; g.fillStyle = BI; stairPath(P); g.stroke();
    const e = P[P.length - 1], f = P[P.length - 2], an = Math.atan2(e[1] - f[1], e[0] - f[0]), h = Math.max(6, Math.min(11, S * 1.4));
    g.beginPath(); g.moveTo(X(e[0]), Y(e[1])); g.lineTo(X(e[0]) - h * Math.cos(an - 0.4), Y(e[1]) - h * Math.sin(an - 0.4)); g.lineTo(X(e[0]) - h * Math.cos(an + 0.4), Y(e[1]) - h * Math.sin(an + 0.4)); g.closePath(); g.fill();
    g.beginPath(); g.arc(X(P[0][0]), Y(P[0][1]), 2.4, 0, 7); g.fill();
    if (S > 2) { const at = P[0], dv = [P[1][0] - at[0], P[1][1] - at[1]], L = Math.hypot(dv[0], dv[1]) || 1; fixed(up ? 'UP' : 'DN', X(at[0] - dv[0] / L * 1.6), Y(at[1] - dv[1] / L * 1.6), 9, INK, 600); }
    g.restore();
  };
  for (const pl of ui.stairsDown || []) drawStair(pl, false);
  for (const pl of A.stairs || []) drawStair(pl, true);
  if (ui.stairGhost) drawStair(ui.stairGhost, true, true);
  if (ui.stairTip && S > 0.5) { const x = X(ui.stairTip.at[0]), y = Y(ui.stairTip.at[1]) - 18 - (ui.lift || 0); if (ui.tool === 'case' || ui.stairTip.plate) { const w = textWidth(g, ui.stairTip.text, 11, 600, MONO) + 16; g.fillStyle = INK; g.beginPath(); g.roundRect(x - w / 2, y - 11, w, 20, 6); g.fill(); g.strokeStyle = '#fff'; g.lineWidth = 1.5; g.stroke(); label(g, ui.stairTip.text, x, y, 11, '#fff', 600, MONO); } else fixed(ui.stairTip.text, x, y + 2, 11, ui.stairTip.bad ? RED : INK, 600); }

  // daylight lens
  if (!SH && ui.lens.daylight) {
    for (let c = 0; c < W * H; c++) {
      if (A.open && A.roomOf[c] < 0) continue;     // outside the building
      const d = A.day[c];
      g.fillStyle = d === Infinity ? 'rgba(17,18,17,0.42)' : heat(d);
      g.fillRect(Xg(c % W), Yg((c / W) | 0), S + 0.5, S + 0.5);
    }
  }

  // sun lens: direct sun on the floor at the chosen moment
  if (!SH && ui.lens.sun && A.sunCells) {
    g.fillStyle = 'rgba(224,162,58,0.55)';
    for (let c = 0; c < W * H; c++) if (A.sunCells[c]) g.fillRect(Xg(c % W), Yg((c / W) | 0), S + 0.5, S + 0.5);
  }

  // grid
  g.lineWidth = 1;
  if (!paper) {
  if (!A.open) {
    for (let x = 0; x <= W; x += 2) { g.strokeStyle = x % 20 === 0 ? 'rgba(0,0,0,0.07)' : 'rgba(0,0,0,0.03)'; line(g, X(x), Y(0), X(x), Y(H)); }
    for (let y = 0; y <= H; y += 2) { g.strokeStyle = y % 20 === 0 ? 'rgba(0,0,0,0.07)' : 'rgba(0,0,0,0.03)'; line(g, X(0), Y(y), X(W), Y(y)); }
  } else if (S >= 2.5 && ui.cs && !ui.cs.plan) {   // the grid of the construction axes: 1 ft lines, 10 ft stronger, from their origin
    const cs = ui.cs, inv = ([px, py]) => { const x = (px - view.ox) / S - cs.o[0], y = (py - view.oy) / S - cs.o[1]; return [x * cs.u[0] + y * cs.u[1], x * cs.v[0] + y * cs.v[1]]; };
    const c = [inv([0, 0]), inv([Wpx, 0]), inv([0, Hpx]), inv([Wpx, Hpx])], lo = [Math.min(...c.map((q) => q[0])), Math.min(...c.map((q) => q[1]))], hi = [Math.max(...c.map((q) => q[0])), Math.max(...c.map((q) => q[1]))];
    const P = (lx, ly) => [X(cs.o[0] + cs.u[0] * lx + cs.v[0] * ly), Y(cs.o[1] + cs.u[1] * lx + cs.v[1] * ly)];
    const fade = cs.free ? 0.45 : 1;
    for (let x = Math.floor(lo[0] / 2) * 2; x <= hi[0]; x += 2) { g.strokeStyle = `rgba(0,0,0,${(x % 20 === 0 ? 0.065 : 0.028) * fade})`; const a = P(x, lo[1]), b = P(x, hi[1]); line(g, a[0], a[1], b[0], b[1]); }
    for (let y = Math.floor(lo[1] / 2) * 2; y <= hi[1]; y += 2) { g.strokeStyle = `rgba(0,0,0,${(y % 20 === 0 ? 0.065 : 0.028) * fade})`; const a = P(lo[0], y), b = P(hi[0], y); line(g, a[0], a[1], b[0], b[1]); }
  } else if (S >= 2.5) {     // on a real site the grid runs everywhere you can draw: 1 ft lines, 10 ft stronger
    const fade = ui.cs?.free ? 0.45 : 1;
    const x0 = Math.floor(-view.ox / S / 2) * 2, x1 = Math.ceil((Wpx - view.ox) / S), y0 = Math.floor(-view.oy / S / 2) * 2, y1 = Math.ceil((Hpx - view.oy) / S);
    for (let x = x0; x <= x1; x += 2) { g.strokeStyle = `rgba(0,0,0,${(x % 20 === 0 ? 0.06 : 0.025) * fade})`; line(g, X(x), 0, X(x), Hpx); }
    for (let y = y0; y <= y1; y += 2) { g.strokeStyle = `rgba(0,0,0,${(y % 20 === 0 ? 0.06 : 0.025) * fade})`; line(g, 0, Y(y), Wpx, Y(y)); }
  }
  }

  // walk lens
  if (!SH && ui.lens.walk && A.nav4) {
    g.fillStyle = 'rgba(17,18,17,0.07)';
    const nav = (ui.walkIn && A.navAt?.(ui.walkIn)) || A.nav4;
    for (let c = 0; c < W * H; c++) if (nav.cover[c] && (!fine || A.roomOf[c] >= 0)) g.fillRect(Xg(c % W), Yg((c / W) | 0), S + 0.5, S + 0.5);
    g.fillStyle = 'rgba(210,74,58,0.5)';
    for (let c = 0; c < W * H; c++) if (A.pinch[c]) g.fillRect(Xg(c % W), Yg((c / W) | 0), S + 0.5, S + 0.5);
    if (A.bathPath) {
      const k = A.nav4.k / 2;
      g.save(); g.strokeStyle = INK; g.lineWidth = 1.5; g.setLineDash([6, 5]); g.beginPath();
      A.bathPath.forEach((p, i) => (i ? g.lineTo : g.moveTo).call(g, X(p.i + k), Y(p.j + k)));
      g.stroke(); g.restore();
    }
  }
  if (!SH && ui.lens.access && A.navWC) {
    g.fillStyle = 'rgba(17,18,17,0.07)';
    for (let c = 0; c < W * H; c++) if (A.navWC.cover[c]) g.fillRect(Xg(c % W), Yg((c / W) | 0), S + 0.5, S + 0.5);
    for (const rm of A.rooms) if (rm.turn && rm.turnAt) {
      g.strokeStyle = INK; g.lineWidth = 1; g.beginPath(); g.arc(X(rm.turnAt.x), Y(rm.turnAt.y), rm.turnAt.r * S, 0, Math.PI * 2); g.stroke();
    }
  }

  // clearance zones
  if (!SH && ui.lens.clear) {
    for (const p of A.furn) for (const z of p.zones) {
      if (z.hard) { g.fillStyle = z.state === 'hard' ? 'rgba(224,162,58,0.34)' : 'rgba(47,138,91,0.10)'; g.fillRect(...rect(z.hard)); }
      if (z.soft && z.state === 'soft') { g.fillStyle = 'rgba(224,162,58,0.28)'; g.fillRect(...rect(z.soft)); }
    }
  }

  // door swings
  for (const d of A.doors) if (!SH && d.valid && !s.doors[d.id]?.hide) { g.fillStyle = 'rgba(0,0,0,0.025)'; poly(g, d.swingPoly, X, Y); g.fill(); }

  // furniture
  const soft = ui.look?.treeA ?? 1, faint = (p, f) => { if (soft > 0.995 || !isGrown(p.f)) return f(); const was = g.globalAlpha; g.save(); g.globalAlpha = was * soft; f(); g.restore(); };
  for (const p of bedPieces(s)) faint(p, () => drawFurn(g, p, X, Y, S, false, false));
  for (const p of [...byHeight(A.furn)].sort((a, b) => (b.flat && !isHung(b)) - (a.flat && !isHung(a)))) if (!p.f.hide && !(ui.lights?.on && isLighting(p.f))) faint(p, () => drawFurn(g, p, X, Y, S, isSel(p.f.id), !ui.unmarked && A.checks.some((c) => c.furn === p.f.id && c.level === 'hard' && c.rule === 'overlap')));

  // closets and cabinets drawn as one run, those that hang over the others last
  for (const p of [...(A.cases || [])].sort((a, b) => (a.c.z || 0) - (b.c.z || 0))) if (!p.c.hide) drawCase(g, p, X, Y, S, isSel(p.id), !ui.unmarked && A.checks.some((c) => c.case === p.id && c.kind === 'geometry'));
  if (ui.touch?.length && !paper) { g.save(); g.strokeStyle = GREEN; g.lineWidth = 2.5; g.lineCap = 'round'; for (const [a, b] of ui.touch) line(g, X(a[0]), Y(a[1]), X(b[0]), Y(b[1])); g.restore(); }      // the sides of the piece in hand that touch a wall
  if (ui.caseGhost) { g.save(); g.globalAlpha = 0.85; drawCase(g, ui.caseGhost, X, Y, S, false, !!ui.caseGhost.Q.say); g.restore(); }

  // sleepers: face and the way they look when sitting up
  if (!SH && (ui.lens.sun || A.furn.some((p) => p.face && ui.sel === p.f.id))) for (const p of A.furn) {
    if (!p.face || (!ui.lens.sun && ui.sel !== p.f.id)) continue;
    const st = A.sunNow?.beds.find((b) => b.id === p.f.id);
    const fx = X(p.face.x), fy = Y(p.face.y), L = Math.max(18, S * 5);
    if (st?.lit && A.sunNow) { g.save(); g.strokeStyle = AMBER; g.lineWidth = 2; g.setLineDash([5, 4]); const d = (st.d / 0.5) * S; line(g, fx, fy, fx + A.sunNow.dx * d, fy + A.sunNow.dy * d); g.restore(); }
    g.strokeStyle = INK; g.fillStyle = INK; g.lineWidth = 1.5; arrow(g, fx, fy, fx + p.face.gx * L, fy + p.face.gy * L);
    g.fillStyle = st?.eyes ? RED : st?.lit ? AMBER : '#fff'; g.strokeStyle = INK; g.lineWidth = 1;
    g.beginPath(); g.arc(fx, fy, Math.max(4, S * 0.9), 0, Math.PI * 2); g.fill(); g.stroke();
  }

  // long soft cast shadow of the walls across the floor (Illustration/Editorial with shadows on): many faint offsets, clipped to the rooms
  if (SH && SHEETF.shadows) {
    g.save(); g.beginPath(); for (const rm of A.rooms) eachStrip(g, rm.cells, W, X, Y, S, (x, y, w) => g.rect(x, y, w + 0.4, S + 0.4)); g.clip();
    g.fillStyle = rgba(ui.look.deep, 0.024);
    for (let k = 1; k <= 16; k++) { const o = (k / 16) * 7; g.beginPath(); for (const r of A.geo.plan) { r.forEach(([x, y], i) => (i ? g.lineTo(X(x + o), Y(y + o)) : g.moveTo(X(x + o), Y(y + o)))); g.closePath(); } g.fill('evenodd'); }
    g.restore();
  }
  // walls: the solved geometry from walls.js, never strokes. Joined walls are one poché with no line between them;
  // a wall with a join turned off is filled on its own with its outline kept, so the seam stays visible.
  const geo = A.geo;
  const ringPath = (rings) => { g.beginPath(); for (const r of rings) { r.forEach(([x, y], i) => (i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y)))); g.closePath(); } };
  const selG = !many && ui.sel && geo.walls.get(ui.sel);
  // what a cut takes out of the walls at this height is left out of all that is drawn of them, their glass too
  const carve = cutLevel(s, geo, s.clearH ?? null), gap = carve ? union(carve.cuts.flatMap((c) => sliceAt(c.mesh, PLAN_CUT))) : []; if (gap.length) { g.save(); RP(gap); g.rect(-1e4, -1e4, Wpx + 2e4, Hpx + 2e4); g.clip('evenodd'); }
  for (const wg of geo.walls.values()) if (isSel(wg.id)) { ringPath(wg.rings.length ? wg.rings : []); g.strokeStyle = HALO; g.lineWidth = 10; g.lineJoin = 'round'; g.stroke(); g.lineJoin = 'miter'; if (!wg.rings.length || s.walls[wg.id]?.kind) { g.lineCap = 'round'; g.beginPath(); wg.P.forEach(([x, y], i) => (i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y)))); g.stroke(); g.lineCap = 'butt'; } }
  g.fillStyle = WI; ringPath(geo.plan); g.fill('evenodd');
  // a railing is no wall: its handrail as two thin lines, and its posts
  for (const wg of geo.walls.values()) if (railOf(wg.w) && wg.rings.length) { const R = railPlan(wg, [...geo.walls.values()]); g.fillStyle = SH ? SHEET.paper : '#ffffff'; ringPath(wg.rings); g.fill('evenodd'); g.strokeStyle = WI; g.lineWidth = 0.6; g.globalAlpha = 0.35; g.stroke(); g.globalAlpha = 1; g.fillStyle = WI; ringPath(R.posts); g.fill('nonzero'); g.lineWidth = SH ? 0.8 : 1; ringPath(R.rail); g.stroke(); }
  // bodies on a wall's face: solid ink where the plan cuts through them, else their outline from above: dashed if they are overhead
  for (const b of A.solids || []) { if (isSel(b.id)) { ringPath(b.foot); g.strokeStyle = HALO; g.lineWidth = 8; g.stroke(); } if (b.cut.length) { g.fillStyle = INK; ringPath(b.cut); g.fill('evenodd'); } g.strokeStyle = b.valid ? INK : RED; g.lineWidth = 1; if (!b.z || b.z[0] >= 48) g.setLineDash([5, 4]); ringPath(b.foot); g.stroke(); g.setLineDash([]); }
  for (const b of A.niches || []) { if (isSel(b.id)) { ringPath(b.foot); g.strokeStyle = HALO; g.lineWidth = 8; g.stroke(); } if (b.valid && b.z[0] < PLAN_CUT && b.z[1] > PLAN_CUT) continue; ringPath(b.foot); g.strokeStyle = b.valid ? 'rgba(255,255,255,0.75)' : RED; g.lineWidth = 1; g.setLineDash([3, 3]); g.stroke(); g.setLineDash([]); }      // a niche that the plan does not cut through: dashed in the wall
  for (const a of geo.apart) { ringPath(a.rings); g.fillStyle = WI; g.fill('evenodd'); g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 1; g.stroke(); }
  // the walls of a dormer stand over the cut of the plan, on the roof: an outline, dashed like all that is overhead
  for (const u of upOf(s)) if (!u.hide) { const on = [...u.geo.walls.keys()].some(isSel); if (on) { ringPath(u.geo.plan); g.strokeStyle = HALO; g.lineWidth = 8; g.stroke(); } ringPath(u.geo.plan); g.strokeStyle = INK; g.lineWidth = 0.9; g.setLineDash([3, 3]); g.stroke(); g.setLineDash([]); }
  // windows and doors, from what they are made of (joinery.js): the faces of the wall under and over them, frame and sash where they are big enough to see, one line for the glass
  const inch = S / 6, white = SH ? SHEET.paper : '#ffffff', stroke = (P, w, dash = null) => { g.lineWidth = w; if (dash) g.setLineDash(dash); g.beginPath(); P.forEach(([x, y], i) => (i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y)))); g.stroke(); if (dash) g.setLineDash([]); };
  for (const wg of geo.walls.values()) for (const o of wg.openings) {
    const J = o.of && wg.w && !(s.doors[o.id]?.hide || s.wins?.[o.id]?.hide) ? joineryOf(geo, wg, o.of, frame(wg.w)) : null; g.strokeStyle = INK;
    if (J && J.sort !== 'own') {
      const P = planOfParts(J, frame(wg.w)), door = J.sort === 'door'; if (J.sort === 'hole') { for (const r of P.over) stroke([...r, r[0]], 0.7, [4, 3]); for (const { kind, ring } of P.cut) if (kind === 'cut') { ringPath([ring]); g.fillStyle = INK; g.fill(); stroke([...ring, ring[0]], 0.9); } continue; }
      if (inch >= 1.2) for (const r of P.below) { ringPath([r]); g.fillStyle = white; g.fill(); stroke([...r, r[0]], 0.8); }
      // over a door the wall runs on: its two faces, dashed as all that is overhead. Under a window it is seen, and drawn full
      for (const f of P.faces) stroke(f, door ? 0.7 : 0.8, door ? [4, 3] : null);
      if (inch >= 1.6) for (const { kind, ring } of P.cut) if (kind !== 'trim' || inch >= 3.2) { ringPath([ring]); g.fillStyle = white; g.fill(); stroke([...ring, ring[0]], kind === 'trim' ? 0.6 : 0.9); }
      for (const l of P.glass) stroke(l, inch >= 1.6 ? 1.1 : 1);
      if (!door) continue;
    }
    if (o.kind !== 'window' || !o.panes) continue;
    g.lineWidth = 1; const k = Math.min(wg.t * 0.22, o.form ? 0.17 : 9);
    for (const pn of o.panes) for (const side of [-1, 1]) stroke(offsetLine(pn, k * side), 1);
    if (o.bars) { g.fillStyle = INK; for (const r of o.bars) { ringPath([r]); g.fill(); } }
    if (o.panes.length > 1 && !o.form) for (let i = 1; i < o.panes.length; i++) { const q = o.panes[i][0], was = o.panes[i - 1], d = norm2(o.panes[i][1], was[was.length - 2]); line(g, X(q[0] - d[1] * wg.t / 2), Y(q[1] + d[0] * wg.t / 2), X(q[0] + d[1] * wg.t / 2), Y(q[1] - d[0] * wg.t / 2)); }
  }
  for (const wn of A.wins || []) if (!wn.valid) { g.strokeStyle = RED; g.lineWidth = 2; g.beginPath(); wn.P.forEach(([x, y], i) => (i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y)))); g.stroke(); }
  // curtain walls: a mullion square across the wall at every division; glass partitions: a thin frame line at each end
  for (const wn of A.wins || []) if (wn.mullions) { g.fillStyle = INK; const m = Math.max(2, (wn.mullW || 0.33) * S); wn.mullions.forEach((q, i) => { const t = wn.mullT[i]; if (Math.abs(t[0] * t[1]) < 1e-6) return g.fillRect(X(q[0]) - m / 2, Y(q[1]) - m / 2, m, m); g.save(); g.translate(X(q[0]), Y(q[1])); g.rotate(Math.atan2(t[1], t[0])); g.fillRect(-m / 2, -m / 2, m, m); g.restore(); }); }
  for (const wn of A.wins || []) if (isSel(wn.id) && !wn.virtual) { g.strokeStyle = HALO; g.lineWidth = 10; g.lineCap = 'round'; g.beginPath(); wn.P.forEach(([x, y], i) => (i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y)))); g.stroke(); g.lineCap = 'butt'; }
  if (gap.length) {      // where a cut starts above the floor, the wall under it is seen
    g.restore(); for (const c of carve.cuts) { const R = sliceAt(c.mesh, PLAN_CUT); if (!R.length || planOf(c.mesh, 1e6).lo < 0.5) continue; g.save(); RP(R); g.clip('evenodd'); ringPath(geo.plan); g.strokeStyle = INK; g.lineWidth = 0.9; g.stroke(); g.restore(); }
  }
  for (const { b, p } of bodies) {
    if (p.cut.length) { RP(p.cut); if (b.look === 'glass') g.fillStyle = 'rgba(120,150,165,0.45)'; else g.fillStyle = b.look === 'furn' || b.look === 'mass' ? (SH ? SHEET.paper : '#ffffff') : INK; g.fill('evenodd'); if (b.look === 'mass') hatched(g, () => RP(p.cut), p.cut, X, Y, INK); RP(p.cut); g.strokeStyle = INK; g.lineWidth = b.look === 'mass' ? 2 : 1.2; g.stroke(); }
    if (p.over.length) { RP(p.over); g.strokeStyle = INK; g.lineWidth = 1; g.setLineDash([6, 4]); g.stroke(); g.setLineDash([]); }
  }
  for (const { b, p } of posts) {
    if (p.cut.length) { RP(p.cut); g.fillStyle = b.part === 'out' ? (SH ? SHEET.paper : '#ffffff') : INK; g.fill('evenodd'); g.strokeStyle = INK; g.lineWidth = b.part === 'out' ? 1.2 : 0.8; g.stroke(); }
    if (!p.over.length || b.as === 'column') continue; g.strokeStyle = INK; g.lineWidth = b.el.role === 'joist' ? 0.7 : 1; const mid = b.el.role === 'joist' && b.part === 'core';
    if (mid) { const r = footOfMember(s, b.id)[+b.key.split(':')[1]]; g.setLineDash([12, 3, 3, 3]); line(g, X((r[0][0] + r[3][0]) / 2), Y((r[0][1] + r[3][1]) / 2), X((r[1][0] + r[2][0]) / 2), Y((r[1][1] + r[2][1]) / 2)); } else { g.setLineDash([6, 4]); RP(p.over); g.stroke(); } g.setLineDash([]);
  }
  if (editing) {      // the cuts themselves, and what cannot be made: seen while drawing, not on a sheet
    for (const c of Q.cuts) { const sh = s.shapes[c.id]; if (sh.hide) continue; RP(footOf(sh)); g.strokeStyle = isSel(c.id) ? INK : MUT; g.lineWidth = isSel(c.id) ? 1.4 : 1; g.setLineDash([3, 3]); g.stroke(); g.setLineDash([]); }
    for (const w of Q.wrong) if (!Q.bodies.some((b) => b.ids.includes(w.id)) && !s.shapes[w.id].hide) { RP(footOf(s.shapes[w.id])); g.strokeStyle = RED; g.lineWidth = 1.5; g.setLineDash([5, 4]); g.stroke(); g.setLineDash([]); }
  }
  const en = A.entry;
  for (const d of A.doors) if (!s.doors[d.id]?.hide) drawDoor(g, d, X, Y, S, isSel(d.id), d.inside || s.doors[d.id]?.glass, d.up && d.valid && !SH && openOf(d.id) ? touching(s, A, d) : []);
  // entry: the shell's entry, or on a real site the first door to the outside
  if (en && !A.open) {
    const ex = en.v ? X(en.c) : X((en.lo + en.hi) / 2), ey = en.v ? Y((en.lo + en.hi) / 2) : Y(en.c);
    g.fillStyle = INK; g.beginPath(); g.moveTo(ex, ey + 8); g.lineTo(ex - 6, ey + 18); g.lineTo(ex + 6, ey + 18); g.closePath(); g.fill();
    label(g, 'ENTRY', ex, ey + 30, 10, SAID, 400, MONO);
  } else if (en && A.entryMark) fixed('ENTRY', X(A.entryMark.x), Y(A.entryMark.y), 9, MUT, 400);

  // stacks
  for (const st of s.shell.stacks) {
    const cx = X(st.x), cy = Y(st.y), r = Math.max(5, S * 0.8);
    g.fillStyle = '#fff'; g.strokeStyle = INK; g.lineWidth = 1;
    g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill(); g.stroke();
    line(g, cx - r * 0.7, cy - r * 0.7, cx + r * 0.7, cy + r * 0.7); line(g, cx - r * 0.7, cy + r * 0.7, cx + r * 0.7, cy - r * 0.7);
  }

  // north arrow (always) and the sun's direction (sun lens)
  if (A.site) {
    const cx = A.open ? (ui.northAt ? ui.northAt[0] : Wpx - 120) : X(W + 9), cy = A.open ? (ui.northAt ? ui.northAt[1] : Hpx - 120) : Y(H + 4), r = 15, a = (-(A.site.north || 0) * Math.PI) / 180;
    g.strokeStyle = MUT; g.lineWidth = 1; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke();
    const nx = Math.sin(a), ny = -Math.cos(a);
    g.fillStyle = INK; g.beginPath(); g.moveTo(cx + nx * r, cy + ny * r); g.lineTo(cx - ny * 5, cy + nx * 5); g.lineTo(cx + ny * 5, cy - nx * 5); g.closePath(); g.fill();
    label(g, 'N', cx + nx * (r + 9), cy + ny * (r + 9), 10, INK, 500, MONO);
    if (ui.lens.sun && A.sunNow && A.sunNow.up) {
      const R = Math.max(W, H) * 0.5 * S + 34, mx = Xg(W / 2), my = Yg(H / 2);
      const sx = mx + A.sunNow.dx * R, sy = my + A.sunNow.dy * R;
      g.fillStyle = AMBER; g.beginPath(); g.arc(sx, sy, 11, 0, Math.PI * 2); g.fill();
      g.strokeStyle = AMBER; g.lineWidth = 1.5;
      for (let k = 0; k < 8; k++) { const t = (k * Math.PI) / 4; line(g, sx + Math.cos(t) * 14, sy + Math.sin(t) * 14, sx + Math.cos(t) * 19, sy + Math.sin(t) * 19); }
    }
  }

  // sightlines
  if (!SH && ui.lens.sight) for (const r of A.rays) {
    g.save(); g.strokeStyle = r.seen ? RED : 'rgba(0,0,0,0.18)'; g.lineWidth = r.seen ? 2 : 1; g.setLineDash(r.seen ? [] : [3, 4]);
    line(g, X(r.x1), Y(r.y1), X(r.x2), Y(r.y2)); g.restore();
  }

  // room labels
  // (labels.js says what fits where; live dimensions are laid out first and a label under one steps aside)
  const dims = layoutDims(g, [...(ui.dims || []), ...(ui.spacing || [])], X, Y), checks = SH || ui.print || ui.unmarked ? [] : A.checks.filter((c) => c.at && (c.tag !== 'access' || ui.lens.access));
  const at = ui.roomPt && !ui.print ? A.roomOf[(Math.floor(ui.roomPt[1]) - (A.oy || 0)) * W + Math.floor(ui.roomPt[0]) - (A.ox || 0)] ?? -1 : -1;
  // on paper nobody zooms in to read a name that a guard runs through
  const guards = paper ? [...A.geo.walls.values()].filter((q) => q.w.kind === 'guard').flatMap((q) => q.P.slice(1).map((b, i) => { const a = q.P[i], r = q.t / 2; return [(Math.min(a[0], b[0]) - r) * S, (Math.min(a[1], b[1]) - r) * S, (Math.max(a[0], b[0]) + r) * S, (Math.max(a[1], b[1]) + r) * S]; })) : [];
  const solid = SH ? [] : bodies.filter(({ b }) => !b.ground).flatMap(({ p }) => [...p.cut, ...p.low].filter((r) => r.length > 2));      // a name steps aside for a solid, as it does for a stair
  const halo = SH ? SHEET.floor : 'rgba(250,249,247,0.88)';
  const runs = (A.cases || []).flatMap((r) => (r.c.hide ? [] : sidesOf(r.Q)));      // closets and cabinets, side by side: a name keeps off them as it does off furniture
  if (ui.names && !SH && !ui.print) {
    ui.names.on(A, reachIn, [...groundsOf(A.stairs), ...(ui.stairsDown || []), ...[...solid, ...runs].map((outline) => ({ outline }))]); ui.names.lay(S); if (ui.density !== 'none') ui.names.draw(g, view, INK, Wpx, Hpx, (id, b) => (dims.some((d) => hits(d.box, [b.x, b.y, b.x + b.w, b.y + b.h])) ? 0 : 1));
    for (const q of ui.density === 'none' ? [] : ui.names.list) { const w = q.up ? 14 : q.w + 6, h = q.up || q.rows.length * 14, x = q.x * S, y = q.y * S; texts.push({ kind: 'room', id: q.id, rank: 0, text: q.rows.join(' / '), size: 11, box: [x - w / 2, y - h / 2, x + w / 2, y + h / 2] }); }
  } else for (const L of layoutRooms(A, S, { mode: ui.density || 'auto', sel: at, blocks: [...texts.map((t) => t.box), ...guards], soft: checks.map((c) => [c.at.x, c.at.y]), busy: [...[...groundsOf(A.stairs), ...(ui.stairsDown || [])].map((pl) => pl.outline), ...solid, ...runs], lines: SH ? bodies.filter(({ b }) => !b.ground).flatMap(({ p }) => [...p.cut, ...p.low].filter((r) => r.length > 2)) : [], measure: (t, size, kind) => textWidth(g, t, size, kind === 'area' ? 400 : 500, kind === 'area' ? MONO : SANS), was: ui.print ? new Map() : (ui.labelWas ||= new Map()), print: ui.print })) {
    const b = L.box; if (dims.some((d) => hits(org(d.box), b))) continue;
    const x = X(L.at[0]), y = Y(L.at[1]); if (x < -200 || y < -60 || x > Wpx + 200 || y > Hpx + 60) { texts.push({ kind: 'room', id: L.id, rank: L.rank, box: b, off: true }); continue; }
    if (L.sel) { g.fillStyle = SH ? SHEET.paper : 'rgba(255,255,255,0.94)'; g.beginPath(); g.roundRect(b[0] + view.ox - 1, b[1] + view.oy - 1, b[2] - b[0] + 2, b[3] - b[1] + 2, 4); g.fill(); }
    for (const r of L.rows) label(g, r.text, x, y + r.dy, r.size, r.kind === 'area' ? SAID : INK, r.kind === 'area' ? 400 : 500, r.kind === 'area' ? MONO : SANS, halo);
    texts.push({ kind: 'room', id: L.id, rank: L.rank, text: L.rows.map((r) => r.text).join(' / '), size: L.rows[0].size, box: b });
  }
  for (const d of dims) texts.push({ kind: 'dim', text: d.text, size: 10, box: org(d.box) });
  if (Q.land && ui.density !== 'none') { const o = { X, Y, S, paper: SH || !!ui.print, boxes: [] }; const bare = (q) => !q.sh.ground.mix?.length; for (const q of Q.land.pieces) if (bare(q) && !q.steps) nameGround(g, q, o); tagBeds(g, plantingOf(s), nameOfKind, o); for (const q of Q.land.pieces) if (!bare(q)) nameGround(g, q, o); }

  // issue markers
  ui.marks = layoutMarks(checks, S, texts.map((t) => t.box), { flash: ui.flash, A, seen: org([0, 0, Wpx, Hpx]) });
  for (const m of ui.marks) {
    const cx = m.x + view.ox, cy = m.y + view.oy;
    g.fillStyle = m.code ? '#fff' : m.hard ? RED : AMBER; g.beginPath(); g.arc(cx, cy, m.r, 0, Math.PI * 2); g.fill();
    if (m.code) { g.strokeStyle = AMBER; g.lineWidth = 1.5; g.stroke(); }      // code advice: an open ring, so it never reads as an error
    g.fillStyle = m.code ? '#8a5a10' : '#fff'; g.font = `500 ${m.n > 9 ? 9 : 10}px ${SANS}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(m.n > 1 ? String(m.n) : '!', cx, cy + 0.5);
  }

  // feasible band
  if (!SH && ui.band && (ui.state === 'drag:wall' || !ui.names)) {      // while the wall is in the hand
    const b = ui.band, h = Math.max(6, S * 0.9);
    for (const c of b.cells) {
      g.fillStyle = c.cls === 'red' ? RED : c.cls === 'amber' ? AMBER : GREEN; g.globalAlpha = 0.85;
      if (b.v) g.fillRect(X(c.pos - 0.5), Y(b.mid) - h / 2, S, h); else g.fillRect(X(b.mid) - h / 2, Y(c.pos - 0.5), h, S);
    }
    g.globalAlpha = 1;
  }

  // a piece that is short of walking room, looked at in Check: the wall or piece it is too close to, itself, and what is left between them
  const lit = !SH && !ui.print && ui.lit && A.checks.find((c) => c.key === ui.lit); if (lit?.gap) {
    const { line: [a, b], left, wall, piece, rings } = lit.gap, run = A.cases?.find((q) => q.id === lit.case), own = wall && geo.walls.get(wall); g.save(); g.lineJoin = 'round';
    const mark = (rings) => { ringPath(rings); g.globalAlpha = 0.45; g.fillStyle = AMBER; g.fill('evenodd'); g.globalAlpha = 1; g.strokeStyle = AMBER; g.lineWidth = 2; g.stroke(); }, box = (id) => { const p = A.furn.find((q) => q.f.id === id), R = p?.draw, c = A.cases?.find((q) => q.id === id); return R ? [[[R.x, R.y], [R.x + R.w, R.y], [R.x + R.w, R.y + R.h], [R.x, R.y + R.h]]] : c?.Q.built || []; };
    if (own) mark(own.rings); if (piece) mark(rings || box(piece)); g.strokeStyle = AMBER; g.lineWidth = 2; ringPath(run ? run.Q.built : box(lit.furn)); g.stroke();
    g.strokeStyle = g.fillStyle = INK; g.lineWidth = 1.5; line(g, X(a[0]), Y(a[1]), X(b[0]), Y(b[1])); const up = Math.abs(b[1] - a[1]) > Math.abs(b[0] - a[0]), mx = (X(a[0]) + X(b[0])) / 2, my = (Y(a[1]) + Y(b[1])) / 2; for (const q of [a, b]) line(g, X(q[0]) - (up ? 4 : 0), Y(q[1]) - (up ? 0 : 4), X(q[0]) + (up ? 4 : 0), Y(q[1]) + (up ? 0 : 4));
    const lx = mx + (up ? 30 : 0), ly = my + (up ? 0 : 20); g.font = `600 12px ${SANS}`; const lw = g.measureText(left).width + 10; g.fillStyle = '#fff'; g.beginPath(); g.roundRect(lx - lw / 2, ly - 9, lw, 18, 5); g.fill(); label(g, left, lx, ly, 12, INK, 600); g.restore();
  }

  // the selected wall's handles: ends (filled = joined, ring = join off) and the middle (drag to curve it)
  if (selG && !selG.shell) {
    const P = selG.P, ends = [P[0], P[P.length - 1]], mid = midOf(selG);
    ends.forEach((q, e) => { g.beginPath(); g.arc(X(q[0]), Y(q[1]), 5, 0, Math.PI * 2); g.fillStyle = selG.off[e] ? '#fff' : INK; g.fill(); g.strokeStyle = INK; g.lineWidth = 1.5; g.stroke(); });
    for (const h of ui.curvePts || []) {      // a curve through points: its points, and a small dot where a new one can be pulled out
      g.beginPath(); g.arc(X(h.p[0]), Y(h.p[1]), h.add ? 2.5 : 5, 0, Math.PI * 2); g.fillStyle = '#fff'; g.fill(); g.strokeStyle = h.add ? MUT : INK; g.lineWidth = h.add ? 1 : 1.5; g.stroke();
    }
    if (!ui.curvePts) { g.save(); g.translate(X(mid[0]), Y(mid[1])); g.rotate(Math.PI / 4); g.fillStyle = '#fff'; g.strokeStyle = INK; g.lineWidth = 1.5; g.fillRect(-4, -4, 8, 8); g.strokeRect(-4, -4, 8, 8); g.restore(); }
  }
  // a picked run of closets or cabinets: its two ends, and its corners. While one is drawn: where the pointer has taken hold
  const runNow = ui.sel && s.cases?.[ui.sel]; if (runNow && !SH && !runNow.lock) runNow.pts.forEach((q, i) => { g.beginPath(); g.arc(X(q[0]), Y(q[1]), i && i < runNow.pts.length - 1 ? 3 : 5, 0, Math.PI * 2); g.fillStyle = '#fff'; g.fill(); g.strokeStyle = INK; g.lineWidth = 1.5; g.stroke(); });
  // a picked door or window: its two sides, to be pulled along the wall
  const opNow = !SH && !many && ui.sel && (s.doors[ui.sel] || s.wins?.[ui.sel]); if (opNow && s.walls[opNow.wall] && !opNow.row && !opNow.lock && !opNow.hide) { const F = frame(s.walls[opNow.wall]); for (const at of [opNow.s, opNow.s + opNow.width]) { const q = F.at(at).p; g.beginPath(); g.arc(X(q[0]), Y(q[1]), 5, 0, Math.PI * 2); g.fillStyle = '#fff'; g.fill(); g.strokeStyle = INK; g.lineWidth = 1.5; g.stroke(); } }
  if (ui.caseAt) { g.beginPath(); g.arc(X(ui.caseAt.p[0]), Y(ui.caseAt.p[1]), ui.caseAt.r != null ? 5 : 3, 0, Math.PI * 2); g.fillStyle = ui.caseAt.r != null ? INK : '#fff'; g.fill(); g.strokeStyle = INK; g.lineWidth = 1.5; g.stroke(); }
  // construction axes: the line they follow (dash-dot), a small marker at their origin, and while picking, the line under the
  // pointer or the first of two points
  if (!SH && ui.cs && !ui.cs.plan) {
    const cs = ui.cs;
    if (cs.edge) { g.save(); g.setLineDash([10, 3, 2, 3]); g.strokeStyle = 'rgba(17,18,17,0.75)'; g.lineWidth = 2; line(g, X(cs.edge.a[0]), Y(cs.edge.a[1]), X(cs.edge.b[0]), Y(cs.edge.b[1])); g.restore(); }
    const ox = X(cs.o[0]), oy = Y(cs.o[1]), L = 46;
    g.save(); g.strokeStyle = INK; g.fillStyle = INK; g.lineWidth = 1.5;
    arrow(g, ox, oy, ox + cs.u[0] * L, oy + cs.u[1] * L); arrow(g, ox, oy, ox - cs.v[0] * L * 0.7, oy - cs.v[1] * L * 0.7);
    g.beginPath(); g.arc(ox, oy, 3, 0, 7); g.fill();
    label(g, 'X', ox + cs.u[0] * (L + 9), oy + cs.u[1] * (L + 9), 9, INK, 600, MONO); label(g, 'Y', ox - cs.v[0] * (L * 0.7 + 9), oy - cs.v[1] * (L * 0.7 + 9), 9, INK, 600, MONO);
    g.restore();
  }
  if (ui.axesPick === 'edge' && ui.axesHover) { const e = ui.axesHover; g.save(); g.strokeStyle = 'rgba(17,18,17,0.9)'; g.lineWidth = 4; g.globalAlpha = 0.5; line(g, X(e.a[0]), Y(e.a[1]), X(e.b[0]), Y(e.b[1])); g.restore(); }
  if (ui.axesPick === 'points' && ui.axesPts?.length && ui.snap) { const a = ui.axesPts[0]; g.save(); g.setLineDash([4, 4]); g.strokeStyle = INK; g.lineWidth = 1.2; line(g, X(a[0]), Y(a[1]), X(ui.snap.x), Y(ui.snap.y)); g.restore(); }
  // where the cursor snapped while drawing: square = an end, triangle = on a wall, x = a crossing, dot = the grid
  // acquired points (small plus signs) and the inference guides: dashed, running across the view like a drafting
  // tool's tracking lines; the marker says what was found: square = endpoint, triangle = midpoint, x = intersection,
  // circle = centre, small triangle on a line = on a wall, right-angle tick = perpendicular, plus = aligned
  if (ui.refs) for (const r of ui.refs) { const x = X(r[0]), y = Y(r[1]); g.strokeStyle = MUT; g.lineWidth = 1; line(g, x - 4, y, x + 4, y); line(g, x, y - 4, x, y + 4); }
  if (ui.snap) {
    const sn = ui.snap, x = X(sn.x), y = Y(sn.y);
    g.save(); g.setLineDash([2, 4]); g.lineWidth = 1;
    for (const gd of sn.guides || []) {
      g.strokeStyle = gd.kind === 'align' ? 'rgba(17,18,17,0.55)' : 'rgba(17,18,17,0.4)';
      let a = [X(gd.a[0]), Y(gd.a[1])], b = [X(gd.b[0]), Y(gd.b[1])];
      const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy);
      if (L > 1 && (gd.ext || gd.kind === 'align' || gd.kind === 'lock')) { const k = 4000 / L; b = [a[0] + dx * k, a[1] + dy * k]; if (gd.kind === 'align') a = [a[0] - dx * k, a[1] - dy * k]; }
      if (gd.kind === 'lock') { g.setLineDash([]); g.lineWidth = 1.5; g.strokeStyle = INK; }
      line(g, a[0], a[1], b[0], b[1]); g.setLineDash([2, 4]); g.lineWidth = 1;
    }
    g.restore();
    g.strokeStyle = INK; g.fillStyle = INK; g.lineWidth = 1.5; g.beginPath();
    const k = sn.kind;
    if (k === 'end' || k === 'ref') g.rect(x - 6, y - 6, 12, 12);
    else if (k === 'mid') { g.moveTo(x, y - 7); g.lineTo(x + 7, y + 5); g.lineTo(x - 7, y + 5); g.closePath(); }
    else if (k === 'on') { g.moveTo(x - 6, y + 4); g.lineTo(x + 6, y + 4); g.moveTo(x - 4, y + 4); g.lineTo(x, y - 3); g.lineTo(x + 4, y + 4); }
    else if (k === 'perp') { g.moveTo(x - 7, y + 6); g.lineTo(x + 7, y + 6); g.moveTo(x - 7, y + 6); g.lineTo(x - 7, y - 8); g.moveTo(x - 7, y); g.lineTo(x - 1, y); g.lineTo(x - 1, y + 6); }
    else if (k === 'cross') { g.moveTo(x - 6, y - 6); g.lineTo(x + 6, y + 6); g.moveTo(x + 6, y - 6); g.lineTo(x - 6, y + 6); }
    else if (k === 'center') g.arc(x, y, 6, 0, Math.PI * 2);
    else if (k === 'track') { g.moveTo(x - 7, y); g.lineTo(x + 7, y); g.moveTo(x, y - 7); g.lineTo(x, y + 7); }
    else g.arc(x, y, 3, 0, Math.PI * 2);
    g.stroke();
    if (sn.label) label(g, sn.label, x, y - 16, 9, INK, 400, MONO);
  }
  // a number being typed: the field next to the cursor (Enter applies, Esc clears)
  if (ui.numeric != null && ui.numAt) {
    const x = X(ui.numAt[0]) + 16, y = Y(ui.numAt[1]) + 18, t = (ui.numPrompt || 'Length') + ' ' + ui.numeric + '▏' + (ui.numPrompt === 'Turn' ? '' : ui.numPrompt === 'Room' && sizes(ui.numeric)?.length === 2 ? `  = ${sizes(ui.numeric).map(fmtIn).join(' × ')}` : `  ${readOf(ui.numeric, 'ft')}`);
    g.font = `400 11px ${FACE}`; const w = g.measureText(t).width + 14;
    g.fillStyle = '#fff'; g.strokeStyle = INK; g.lineWidth = 1; g.beginPath(); g.roundRect(x, y - 10, w, 20, 5); g.fill(); g.stroke();
    g.textAlign = 'left'; g.fillStyle = INK; g.textBaseline = 'middle'; g.fillText(t, x + 7, y); g.textAlign = 'center';
  }
  // the selection box: solid = window (only what is wholly inside), dashed = crossing (anything it touches)
  if (ui.box) {
    const b = ui.box, x0 = X(Math.min(b.x0, b.x1)), y0 = Y(Math.min(b.y0, b.y1)), w = Math.abs(b.x1 - b.x0) * S, h = Math.abs(b.y1 - b.y0) * S;
    g.save(); g.fillStyle = 'rgba(17,18,17,0.05)'; g.fillRect(x0, y0, w, h); g.strokeStyle = INK; g.lineWidth = 1; if (b.crossing) g.setLineDash([5, 4]); g.strokeRect(x0, y0, w, h); g.restore();
  }

  // live dimensions while an opening is moved: jamb to the face of the nearest wall each side
  for (const d of dims) dimLine(g, d);
  // round-a-corner handles on the selected wall's corners (a small quarter circle inside the corner)
  if (ui.rounds) for (const r of ui.rounds) {
    const x = X(r.at[0]), y = Y(r.at[1]); g.fillStyle = '#fff'; g.strokeStyle = INK; g.lineWidth = 1.5;
    g.beginPath(); g.arc(x, y, 5.5, 0, Math.PI * 2); g.fill(); g.stroke();
    const ang = Math.atan2(r.d[1], r.d[0]); g.lineWidth = 1.2; g.beginPath(); g.arc(x - r.d[0] * 5, y - r.d[1] * 5, 6, ang - 0.75, ang + 0.75); g.stroke();   // a rounded corner, in little
  }
  // (equal gaps while furniture is moved are dimensions too, drawn just above)
  // the rotate grip: a stem up from the selection and a small circle with a turning arrow
  if (ui.grip && !ui.turn) {
    const gp = ui.grip, x = X(gp.at[0]), y = Y(gp.at[1]);
    g.strokeStyle = INK; g.lineWidth = 1; line(g, X(gp.top[0]), Y(gp.top[1]) - 4, x, y + 7);
    g.fillStyle = '#fff'; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y, 7, 0, Math.PI * 2); g.fill(); g.stroke();
    g.lineWidth = 1.2; g.beginPath(); g.arc(x, y, 3.5, -Math.PI * 0.9, Math.PI * 0.45); g.stroke();
    const ax = x + Math.cos(Math.PI * 0.45) * 3.5, ay = y + Math.sin(Math.PI * 0.45) * 3.5;
    g.beginPath(); g.moveTo(ax - 2.5, ay - 0.5); g.lineTo(ax, ay); g.lineTo(ax + 0.5, ay - 2.5); g.stroke();
  }
  // turning: the centre, where it started, where it is now, and the arc between
  if (ui.turn) {
    const t = ui.turn, cx = X(t.c[0]), cy = Y(t.c[1]), R = 46, a1 = t.a0 + (t.deg * Math.PI) / 180;
    g.save(); g.strokeStyle = INK; g.lineWidth = 1;
    line(g, cx - 5, cy, cx + 5, cy); line(g, cx, cy - 5, cx, cy + 5);
    g.setLineDash([3, 3]); line(g, cx, cy, cx + Math.cos(t.a0) * R * 1.3, cy + Math.sin(t.a0) * R * 1.3); g.setLineDash([]);
    line(g, cx, cy, cx + Math.cos(a1) * R * 1.3, cy + Math.sin(a1) * R * 1.3);
    g.beginPath(); g.arc(cx, cy, R, t.a0, a1, t.deg < 0); g.stroke();
    g.restore();
  }
  // the chain being drawn: where the next wall starts
  if (ui.chainPts) for (const q of ui.chainPts) { g.fillStyle = '#fff'; g.strokeStyle = INK; g.lineWidth = 1.5; g.beginPath(); g.arc(X(q[0]), Y(q[1]), 4, 0, Math.PI * 2); g.fill(); g.stroke(); }
  if (ui.chain) { const x = X(ui.chain[0]), y = Y(ui.chain[1]); g.fillStyle = INK; g.beginPath(); g.arc(x, y, 3.5, 0, Math.PI * 2); g.fill(); }
  if (ui.hover) {
    const x = X(ui.hover.x) + 14, y = Y(ui.hover.y) - 14 - (ui.lift || 0); g.font = `400 10px ${FACE}`; g.letterSpacing = '0.08em';
    const w = g.measureText(ui.hover.text.toUpperCase()).width + 12; g.letterSpacing = '0px';
    g.fillStyle = ui.hover.bad ? RED : INK; g.beginPath(); g.roundRect(x, y - 9, w, 18, 5); g.fill();
    g.textAlign = 'left'; label(g, ui.hover.text.toUpperCase(), x + w / 2, y, 10, '#fff', 400, MONO);
  }

  if (ui.siteData) drawAttribution(g, ui.siteData, ui.attrAt || [Wpx - 14, Hpx - 64]);
  // sheet chrome: title rules, room count and area, scale bar. Honest label: the real site, or no site yet.
  if (SH) {
    const m = 40, top = 88, bot = Hpx - 44;
    g.strokeStyle = SHEET.ink; g.lineWidth = 1; line(g, m, top + 14, Wpx - m, top + 14); line(g, m, bot - 14, Wpx - m, bot - 14);
    g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillStyle = SHEET.ink; g.font = `500 13px ${SANS}`; g.letterSpacing = '0.04em';
    g.fillText((ui.siteData ? (ui.siteData.lot?.address || ui.siteData.query.matched) : 'NO SITE YET').toUpperCase().slice(0, 48), m, top); g.textAlign = 'right'; g.fillText(`INT ${Math.round(A.metrics.inside)} SF`, Wpx - m, top);
    g.font = `500 17px ${SANS}`; g.textAlign = 'left'; g.fillText(`${A.metrics.br} BED, ${A.metrics.ba} BATH`, m, bot + 6);
    g.font = `400 10px ${FACE}`; g.fillStyle = SHEET.soft; g.fillText((ui.siteData ? 'REAL SITE · SOURCES ON THE PLAN' : 'NO SITE YET · 6 IN GRID') + (ui.print ? ` · ${ui.print.title}` : ''), m, bot + 24);
    scaleBar(g, S, Wpx - m, bot + 4, SHEET.ink, FACE);
    g.letterSpacing = '0px';
  }

  // section A-A: cut at a line across the plan, drawn above the plan on the same scale (poché where cut, depth-faded beyond)
  const model = SH && ui.section ? ui.model?.(A) : null;
  if (model) drawView(g, A, ui.look, X, Y, S, ui, model, W, H); else if (SH && ui.section) drawSection(g, A, ui.look, X, Y, S, (ui.secPct / 100) * A.H + (A.oy || 0), W, s.clearH ?? null);

  // drawing preview
  if (ui.draft) {
    g.save(); g.strokeStyle = INK; g.lineWidth = Math.max(2.5, S * 0.75); g.setLineDash([8, 6]);
    line(g, X(ui.draft.x1), Y(ui.draft.y1), X(ui.draft.x2), Y(ui.draft.y2)); g.restore();
  }
  if (ui.siteGeo?.others.length) drawOthers(g, ui.siteGeo, X, Y, ui);
  if (ui.siteGeo?.lot) drawSizes(g, ui.siteGeo, X, Y, !!SH || ui.density === 'none', !!ui.lotOn || !Object.keys(s.walls).length, !!ui.print);
  if (A.open && ui.northAt && !SH && !ui.print) drawScale(g, S, ui.northAt[0] - 34, ui.northAt[1] + 12);
  if (ui.print?.title && !SH) foot(g, Wpx, Hpx, S, ui.print.level || '', ui.print.title, INK, FACE);
  if (ui.deleting) { label(g, 'Release to delete', X(W / 2), Y(-2), 13, RED, 500); }
}

// lines at 45 degrees within an outline: a solid cut through that is too big to be filled with ink
function hatched(g, path, R, X, Y, ink, step = 7) {
  const x = R.flat().map((q) => X(q[0])), y = R.flat().map((q) => Y(q[1])), x0 = Math.max(-50, Math.min(...x)), x1 = Math.min(6000, Math.max(...x)), y0 = Math.max(-3000, Math.min(...y)), y1 = Math.min(6000, Math.max(...y)); if (!(x1 > x0 && y1 > y0)) return;
  g.save(); path(); g.clip('evenodd'); g.strokeStyle = ink; g.globalAlpha = 0.55; g.lineWidth = 0.8; g.beginPath(); for (let c = Math.floor((x0 + y0) / step) * step; c < x1 + y1; c += step) { g.moveTo(c - y0, y0); g.lineTo(c - y1, y1); } g.stroke(); g.restore();
}
// a garage door: closed on its line, its tracks, and dashed the place it takes overhead when it is open; a swing-up one also comes out in front
// a garage door part way open: what still stands at the plan's height is inked, what hangs over the floor is an outline; what it touches is ringed in red
function drawOpened(g, d, t, X, Y, S, sel, hits) {
  const way = (P, shut) => { g.beginPath(); P.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](X(p[0]), Y(p[1]))); if (shut) g.closePath(); }, C = hits.length ? RED : INK; g.save(); g.lineJoin = 'round'; g.strokeStyle = INK; g.setLineDash([6, 4]); g.lineWidth = 1; way(d.open, true); g.stroke(); if (d.outward) { g.setLineDash([2, 3]); way(d.outward, true); g.stroke(); } g.setLineDash([]); g.strokeStyle = C;
  if (d.slide) { const P = slideLine(d, t * d.slide.shut); if (sel) { g.strokeStyle = HALO; g.lineWidth = 8; way(P); g.stroke(); g.strokeStyle = C; } g.lineWidth = Math.max(1.6, S * 0.2); way(P); g.stroke(); }
  else { const Q = leafRoom(d, t), low = Q.filter((q) => q.z[0] < RULES.garageMove.cut), up = Q.filter((q) => q.z[0] >= RULES.garageMove.cut), one = (L) => [L[0].ring[0], L[0].ring[1], L.at(-1).ring[2], L.at(-1).ring[3]]; if (up.length) { way(one(up), true); g.fillStyle = hits.length ? 'rgba(210,74,58,0.10)' : 'rgba(17,18,17,0.08)'; g.fill(); g.lineWidth = 1.2; g.stroke(); } if (low.length) { way(one(low), true); g.fillStyle = C; g.globalAlpha = low.some((q) => q.z[0] < 1) && low.length === Q.length && !d.outward ? 1 : 0.3; g.fill(); g.globalAlpha = 1; g.lineWidth = 1; g.stroke(); } }
  g.strokeStyle = RED; g.lineWidth = 2; for (const h of hits) for (const r of h.rings || []) { way(r, true); g.stroke(); } g.restore();
}
function drawGarage(g, d, X, Y, S, sel, hits = []) {
  const t = d.valid ? Math.min(openOf(d.id), mostOpen(d)) : 0; if (t > 0) return drawOpened(g, d, t, X, Y, S, sel, hits);
  if (d.up === 'slider') {      // shut, along its wall; dashed, where it stands when it is open
    const way = (P) => { g.beginPath(); P.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](X(p[0]), Y(p[1]))); g.stroke(); }; g.save(); g.lineJoin = 'round'; if (sel) { g.fillStyle = 'rgba(17,18,17,0.07)'; poly(g, d.open, X, Y); g.fill(); g.strokeStyle = HALO; g.lineWidth = 8; g.lineCap = 'round'; way(d.leafPts); g.lineCap = 'butt'; }
    g.strokeStyle = !d.valid ? RED : INK; g.lineWidth = Math.max(1.6, S * 0.2); way(d.leafPts); g.setLineDash([6, 4]); g.lineWidth = 1; poly(g, d.open, X, Y); g.stroke(); g.restore(); return;
  }
  const ring = (r) => poly(g, r, X, Y), [a, b] = d.leafLine; g.save(); if (sel) { g.fillStyle = 'rgba(17,18,17,0.07)'; ring(d.open); g.fill(); if (d.outward) { ring(d.outward); g.fill(); } g.strokeStyle = HALO; g.lineWidth = 8; g.lineCap = 'round'; line(g, X(a[0]), Y(a[1]), X(b[0]), Y(b[1])); g.lineCap = 'butt'; }
  g.strokeStyle = !d.valid ? RED : INK; g.lineWidth = Math.max(2, (S * 2) / 6); line(g, X(a[0]), Y(a[1]), X(b[0]), Y(b[1])); g.setLineDash([6, 4]); g.lineWidth = 1; ring(d.open); g.stroke(); if (d.up !== 'rollup') { g.lineWidth = 0.7; for (const r of d.guides) { const p = [(r[0][0] + r[1][0]) / 2, (r[0][1] + r[1][1]) / 2], q = [(r[2][0] + r[3][0]) / 2, (r[2][1] + r[3][1]) / 2]; line(g, X(p[0]), Y(p[1]), X(q[0]), Y(q[1])); } }
  if (d.outward) { g.setLineDash([2, 3]); ring(d.outward); g.stroke(); } g.restore();
}
// a door that does not swing: past itself, into its wall (dashed there), along its face on a rail, or folded
function drawStill(g, d, X, Y, S, sel) {
  const t = RULES.doorLeaf.value / CELL_IN, deep = d.t || 1, one = (q) => { const L = Math.hypot(q.otherP[0] - q.hingeP[0], q.otherP[1] - q.hingeP[1]) || 1, c = [(q.otherP[0] - q.hingeP[0]) / L, (q.otherP[1] - q.hingeP[1]) / L], m = Math.hypot(q.tip[0] - q.hingeP[0], q.tip[1] - q.hingeP[1]) || 1, n = [(q.tip[0] - q.hingeP[0]) / m, (q.tip[1] - q.hingeP[1]) / m]; return { L, P: (u, v) => [q.hingeP[0] + c[0] * u + n[0] * v, q.hingeP[1] + c[1] * u + n[1] * v] }; }, ink = !d.valid ? RED : INK;
  const bar = (F, a, b, v, dash = false) => { const R = [F.P(a, v - t / 2), F.P(b, v - t / 2), F.P(b, v + t / 2), F.P(a, v + t / 2)]; g.save(); if (sel) { g.strokeStyle = HALO; g.lineWidth = 6; poly(g, R, X, Y); g.stroke(); } g.strokeStyle = ink; g.lineWidth = 1; if (dash) g.setLineDash([3, 3]); poly(g, R, X, Y); if (!dash) { g.fillStyle = SHEETMODE ? SHEET.paper : '#ffffff'; g.fill(); } g.stroke(); g.restore(); };
  if (d.how === 'slide') { const F = one(d), k = t * 0.65; bar(F, 0, F.L / 2 + 0.17, k); bar(F, F.L / 2 - 0.17, F.L, -k); return; }
  for (const q of [d, d.twin]) { if (!q) continue; const F = one(q), L = F.L;
    if (d.how === 'pocket') { g.save(); g.fillStyle = SHEETMODE ? SHEET.paper : '#ffffff'; const w = t * 0.95; poly(g, [F.P(-L, -w), F.P(0, -w), F.P(0, w), F.P(-L, w)], X, Y); g.fill(); g.restore(); bar(F, -L + 0.6, 0, 0, true); bar(F, 0, 0.6, 0); g.save(); g.strokeStyle = ink; g.lineWidth = 0.7; g.setLineDash([3, 3]); for (const v of [-t / 2, t / 2]) { const a = F.P(0.6, v), b = F.P(L, v); line(g, X(a[0]), Y(a[1]), X(b[0]), Y(b[1])); } g.restore(); }
    if (d.how === 'barn') { const v = deep / 2 + t; bar(F, 0, L, v); bar(F, -L, 0, v, true); }
    if (d.how === 'fold') { const h = L / 2, a = F.P(0, 0), b = F.P(h * 0.25, h * 0.92), c = F.P(h * 0.5, 0); g.save(); for (const [w, s] of sel ? [[7, HALO], [Math.max(1.5, t * S * 0.8), ink]] : [[Math.max(1.5, t * S * 0.8), ink]]) { g.lineWidth = w; g.strokeStyle = s; g.lineJoin = 'round'; g.beginPath(); g.moveTo(X(a[0]), Y(a[1])); g.lineTo(X(b[0]), Y(b[1])); g.lineTo(X(c[0]), Y(c[1])); g.stroke(); } g.setLineDash([3, 3]); g.lineWidth = 0.7; const e = F.P(L, 0); line(g, X(c[0]), Y(c[1]), X(e[0]), Y(e[1])); g.restore(); } }
}
function drawDoor(g, d, X, Y, S, sel, glass, hits) {
  if (d.up) return drawGarage(g, d, X, Y, S, sel, hits);
  if (d.how && d.how !== 'swing') return drawStill(g, d, X, Y, S, sel);
  if (d.twin) drawDoor(g, { ...d, ...d.twin, twin: null }, X, Y, S, sel, glass);
  const h = d.hingeP, tip = d.tip;
  if (sel) { g.save(); g.fillStyle = 'rgba(17,18,17,0.07)'; g.beginPath(); g.moveTo(X(h[0]), Y(h[1])); d.arc.forEach(([x, y]) => g.lineTo(X(x), Y(y))); g.closePath(); g.fill(); g.restore(); g.strokeStyle = HALO; g.lineWidth = 8; g.lineCap = 'round'; line(g, X(h[0]), Y(h[1]), X(tip[0]), Y(tip[1])); g.lineCap = 'butt'; }
  g.strokeStyle = !d.valid ? RED : INK; g.lineWidth = glass ? 1 : 1.5;
  if (glass) { const dx = tip[0] - h[0], dy = tip[1] - h[1], L = Math.hypot(dx, dy) || 1, o = 1.2 / S; for (const k of [-o, o]) line(g, X(h[0] - dy / L * k), Y(h[1] + dx / L * k), X(tip[0] - dy / L * k), Y(tip[1] + dx / L * k)); }
  else {      // the leaf as thick as it is, where that can be seen
    const k = RULES.doorLeaf.value * S / 6, o = d.otherP, L = o && Math.hypot(o[0] - h[0], o[1] - h[1]); if (k < 2.6 || !L) line(g, X(h[0]), Y(h[1]), X(tip[0]), Y(tip[1])); else { const t = RULES.doorLeaf.value / CELL_IN, u = [((o[0] - h[0]) / L), ((o[1] - h[1]) / L)], j = RULES.doorLeaf.lining / CELL_IN, at = (p, k) => [p[0] + u[0] * k, p[1] + u[1] * k]; poly(g, [at(h, j), at(tip, j), at(tip, j + t), at(h, j + t)], X, Y); g.fillStyle = SHEETMODE ? SHEET.paper : '#ffffff'; g.fill(); g.lineWidth = 1; g.stroke(); }
  }
  g.save(); g.setLineDash([3, 3]); g.lineWidth = 1; g.beginPath(); d.arc.forEach(([x, y], i) => (i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y)))); g.stroke(); g.restore();
}
const norm2 = (a, b) => { const v = [a[0] - b[0], a[1] - b[1]], l = Math.hypot(v[0], v[1]) || 1; return [v[0] / l, v[1] / l]; };
// a polyline moved sideways by k (left of its direction); each corner on the bisector
function offsetLine(P, k) {
  return P.map((p, i) => {
    const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], d = norm2(b, a);
    return [p[0] - d[1] * k, p[1] + d[0] * k];
  });
}
function poly(g, pts, X, Y) { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y)))); g.closePath(); }

// A dimension along a wall: from a to b (plan points), drawn off to one side by `off` px, with its text.
// Laid out together first: where two texts would meet, the later one moves out, off its line.
function layoutDims(g, list, X, Y) {
  const out = [];
  for (const { a, b, n: nrm, text } of list) {
    const off = 16, ax = X(a[0]) + nrm[0] * off, ay = Y(a[1]) + nrm[1] * off, bx = X(b[0]) + nrm[0] * off, by = Y(b[1]) + nrm[1] * off, size = SHEETMODE ? 10 : 12, w = textWidth(g, text, size, 500, MONO) + 8;
    let mx, my, box;
    for (let k = 0; k < 6; k++) { const d = 11 + k * (Math.abs(nrm[0]) > 0.7 ? w + 2 : size + 6); mx = (ax + bx) / 2 + nrm[0] * d; my = (ay + by) / 2 + nrm[1] * d; box = [mx - w / 2, my - size * 0.7, mx + w / 2, my + size * 0.7]; if (!out.some((o) => hits(o.box, box))) break; }
    out.push({ nrm, text, size, ax, ay, bx, by, mx, my, w, box });
  }
  return out;
}
function dimLine(g, { nrm, text, size = 10, ax, ay, bx, by, mx, my, w }) {
  g.save(); g.strokeStyle = INK; g.lineWidth = 1;
  line(g, ax, ay, bx, by);
  for (const [x, y] of [[ax, ay], [bx, by]]) line(g, x - nrm[0] * 5 - nrm[1] * 3, y - nrm[1] * 5 + nrm[0] * 3, x + nrm[0] * 5 + nrm[1] * 3, y + nrm[1] * 5 - nrm[0] * 3);
  g.fillStyle = 'rgba(255,255,255,0.92)'; g.fillRect(mx - w / 2, my - size * 0.7, w, size * 1.4);
  g.restore(); label(g, text, mx, my, size, INK, 500, MONO);
}

// The engine's plain types stand in the plan as the detailed piece of the same kind (2026-12-21). What is stored and what the checks see stay as they were.
const FINE = { armchair: 'armchair', bed_queen: 'bed_queen_made', bed_twin: 'bed_twin_made', desk: 'desk_task', dining4: 'dine_rect6', vanity: 'sink_single', shower: 'shower_sq', sofa: 'sofa', tub: 'tub_alcove', wardrobe: 'closet_hotel', toilet: 'wc_tank', kitchen_run: 'counter', fridge: 'fridge', Dresser: 'dresser', Nightstand: 'nightstand' };
let fine = false; export const setFine = (on) => { fine = on; if (on) { FACE = SANS; plainText(); } };
export const artOf = (p) => p.art || (fine && p.f ? ((k) => (k ? SYMBOLS[k]?.art || [k] : null))(FINE[p.f.type] || (p.f.type === 'block' ? FINE[p.f.name] : null)) : null);
// the drawing of a piece: in the Studio the marks (marks.js), each tree grown from its own id; elsewhere the detailed symbol (symbols.js)
const seedFor = (p) => (p.f?.id && p.f.id !== 'thumb' ? seedOf(p.f.id) : 0);
const grownMarks = (p) => { const M = marksOf(treeOf(p, stateNow).T, p.win, p.din); return p.flip ? M.map((q) => ({ ...q, p: q.p.map(([u, v]) => [p.win - u, v]), ...(q.dot ? { dot: [p.win - q.dot[0], q.dot[1], q.dot[2]] } : {}) })) : M; };      // a tree is never the wrong way round
const linesOf = (p, art) => (fine && isGrown(p.f) ? grownMarks(p) : fine ? planArt(art, p.win, p.din, seedFor(p)) || markOf(art, p.win, p.din, seedFor(p)) : symbolOf(art, p.win, p.din));
/** In the Studio, the art a placed piece is drawn and lifted from; null when it is a plain box. */
export const furnArt = (p) => (fine ? artOf(p) : null);
// the box a piece takes up as it is drawn, chairs and all, in cells
export function reachIn(p) {
  const art = artOf(p), R = p.draw; if (!art) return [R.x, R.y, R.x + R.w, R.y + R.h]; const [a, b, c, d] = reachOf(linesOf(p, art)).map((v) => v / 6), W = p.win / 6, D = p.din / 6, r = p.rot;
  const Q = [[a, b], [c, d]].map(([u0, v]) => { const u = p.flip ? W - u0 : u0; return r === 0 ? [u, v] : r === 1 ? [D - v, u] : r === 2 ? [W - u, D - v] : [v, W - u]; }), x = Q.map((q) => q[0]), y = Q.map((q) => q[1]); return [R.x + Math.min(...x), R.y + Math.min(...y), R.x + Math.max(...x), R.y + Math.max(...y)];
}
function drawFurn(g, p, X, Y, S, sel, bad) {
  const R = p.draw, x = X(R.x), y = Y(R.y), w = R.w * S, h = R.h * S;
  if (sel) { g.strokeStyle = HALO; g.lineWidth = 8; g.strokeRect(x, y, w, h); }
  // a piece is as bright as the floor it stands on, never brighter: its lines say what it is (the owner, 2026-12-26)
  g.fillStyle = SHEETMODE ? SHEET.furn : fine ? tintFor(p.room?.tag) : '#fff'; g.strokeStyle = bad && !SHEETMODE ? RED : INK; g.lineWidth = sel ? 1.6 : 1;
  const art = artOf(p); if (art) { (fine ? drawMark : drawSymbol)(g, p, x, y, S, bad, art); return; }
  g.fillRect(x, y, w, h);
  if (SHEETMODE && SHEETF.hatch > 0 && w > 8 && h > 8) { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.strokeStyle = SHEET.rule; g.lineWidth = 0.7; for (let t = -h; t < w; t += 3.4) line(g, x + t, y + h, x + t + h, y); g.restore(); g.strokeStyle = bad && !SHEETMODE ? RED : INK; }
  g.lineWidth = SHEETMODE ? 0.9 : g.lineWidth; g.strokeRect(x, y, w, h);
  // local frame to sketch details: u along width, v along depth (back at v=0)
  const r = p.rot, Wd = p.win / 6, Dd = p.din / 6;
  const P = (u0, v) => { const u = p.flip ? Wd - u0 : u0; const [a, b] = r === 0 ? [u, v] : r === 1 ? [Dd - v, u] : r === 2 ? [Wd - u, Dd - v] : [v, Wd - u]; return [x + a * S, y + b * S]; };
  const poly = (pts) => { g.beginPath(); pts.forEach(([u, v], i) => { const [a, b] = P(u, v); i ? g.lineTo(a, b) : g.moveTo(a, b); }); g.closePath(); g.stroke(); };
  const box = (u, v, uw, vh) => poly([[u, v], [u + uw, v], [u + uw, v + vh], [u, v + vh]]);
  const circ = (u, v, rad) => { const [a, b] = P(u, v); g.beginPath(); g.arc(a, b, rad * S, 0, Math.PI * 2); g.stroke(); };
  g.lineWidth = 1;
  switch (p.def.tag) {
    case 'bed': { const pw = Wd > 7 ? Wd / 2 - 0.6 : Wd - 1.2; box(0.6, 0.6, pw, 2.6); if (Wd > 7) box(Wd / 2, 0.6, pw, 2.6); poly([[0, 4], [Wd, 4]]); break; }
    case 'toilet': box(0.3, 0, Wd - 0.6, 1.4); circ(Wd / 2, Dd - 1.6, Math.min(Wd, Dd) * 0.32); break;
    case 'vanity': circ(Wd / 2, Dd / 2, Math.min(Wd, Dd) * 0.3); break;
    case 'shower': poly([[0, 0], [Wd, Dd]]); poly([[Wd, 0], [0, Dd]]); break;
    case 'tub': box(0.6, 0.6, Wd - 1.2, Dd - 1.2); break;
    case 'kitchen': if (p.win > 40) { circ(Wd * 0.55, Dd * 0.35, 0.9); circ(Wd * 0.7, Dd * 0.35, 0.9); circ(Wd * 0.55, Dd * 0.7, 0.9); circ(Wd * 0.7, Dd * 0.7, 0.9); box(Wd * 0.12, Dd * 0.2, Wd * 0.22, Dd * 0.6); } else poly([[0, Dd - 0.6], [Wd, Dd - 0.6]]); break;
    case 'dining': for (const u of [Wd * 0.25, Wd * 0.65]) { box(u, -2.6, 3, 2.2); box(u, Dd + 0.4, 3, 2.2); } break;
    case 'sofa': box(0, 0, Wd, 1.6); box(0, 1.6, 1.4, Dd - 1.6); box(Wd - 1.4, 1.6, 1.4, Dd - 1.6); break;
    case 'storage': poly([[0, Dd], [Wd, 0]]); break;
    case 'desk': box(Wd / 2 - 1.5, Dd + 0.3, 3, 2.6); break;
  }
}

// A detailed piece (symbols.js). The finest lines go when the piece is small on screen; its outline never does
function drawSymbol(g, p, x, y, S, bad, art) {
  const r = p.rot, Wd = p.win / 6, Dd = p.din / 6, k = S / 6, big = Math.max(p.win, p.din) * k, lv = big > 58 ? 2 : big > 22 ? 1 : 0, out = bad && !SHEETMODE ? RED : INK, paper = g.fillStyle;
  const P = (u0, v0) => { const u = (p.flip ? p.win - u0 : u0) / 6, v = v0 / 6, [a, b] = r === 0 ? [u, v] : r === 1 ? [Dd - v, u] : r === 2 ? [Wd - u, Dd - v] : [v, Wd - u]; return [x + a * S, y + b * S]; };
  g.save(); g.lineJoin = 'round';
  for (const q of symbolOf(art, p.win, p.din)) {
    if (q.lv > lv) continue;
    if (q.t) { const size = Math.max(8, Math.min(13, 9 * k)), say = q.t.find((t) => textWidth(g, t, size, 600, MONO) < (r % 2 ? p.din - 6 : q.wide) * k); if (say) label(g, say, ...P(...q.at), size, out, 600, MONO); continue; }
    g.beginPath(); q.p.forEach(([u, v], i) => { const [a, b] = P(u, v); i ? g.lineTo(a, b) : g.moveTo(a, b); }); if (q.c) g.closePath();
    if (q.f) { g.fillStyle = paper; g.fill(); if (SHEETMODE && SHEETF.hatch > 0 && !q.lv && big > 20) { const b = [x - big, y - big, x + 2 * big, y + 2 * big]; g.save(); g.clip(); g.strokeStyle = SHEET.rule; g.lineWidth = 0.7; for (let t = b[0] - (b[3] - b[1]); t < b[2]; t += 3.4) line(g, t, b[3], t + b[3] - b[1], b[1]); g.restore(); g.beginPath(); q.p.forEach(([u, v], i) => { const [a, c] = P(u, v); i ? g.lineTo(a, c) : g.moveTo(a, c); }); g.closePath(); } }
    g.setLineDash(q.dash ? [5, 3] : []); g.strokeStyle = out; g.globalAlpha = [1, 0.8, 0.5][q.lv]; g.lineWidth = [1.1, 0.8, 0.7][q.lv]; g.stroke(); g.globalAlpha = 1;
  }
  g.restore();
}
// A run of closets or cabinets (casework.js), in the same lines as the furniture. One outline, whatever corners it turns
function drawCase(g, p, X, Y, S, sel, bad) {
  const L = p.marks || (p.marks = caseMarks(p.c, p.Q)), k = S / 6, z = Math.max(0.6, Math.min(1.2, (p.c.d * k) / 26)) * (SHEETMODE ? 0.8 : 1), out = bad && !SHEETMODE ? RED : BI, was = g.globalAlpha, path = (q) => { g.beginPath(); q.p.forEach(([x, y], i) => (i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y)))); if (q.c) g.closePath(); };
  g.save(); g.lineJoin = 'miter'; g.lineCap = 'butt'; if (sel && p.Q.outline.length) { path({ p: p.Q.outline, c: true }); g.strokeStyle = HALO; g.lineWidth = 8; g.stroke(); }
  for (const q of L) { if (q.k === 'h' && !q.heavy && p.c.d * k < 9) continue; path(q); if (q.f) { g.fillStyle = SHEETMODE ? SHEET.furn : fine ? tintFor() : '#fff'; g.fill(); } const [lw, al] = MK[q.k] || MK.o; g.setLineDash(q.dash ? [6, 4] : []); g.strokeStyle = out; g.globalAlpha = was * (q.heavy ? 0.9 : al); g.lineWidth = lw * z * (q.thin ? 0.7 : 1) * (sel && q.k === 'o' ? 1.15 : 1); g.stroke(); }
  g.restore();
}
// A piece in the Studio's language (marks.js), drawn thin (2026-12-26, after the owner's two reference plans: "pretty thick on the edges and ugly").
// The walls are the only heavy thing in a plan. A piece is one fine even line, the same width on screen at any zoom within reason; detail is finer still.
// What a body leans on or opens (marks.js: 's') is a slab with two sides, at its true thickness, not a black bar; cushions and pillows ('q') have an edge and
// the faintest tone; the crown of a tree keeps its soft fill. The 3D view reads the same marks and is not changed by any of this.
// [width in px, strength]: o outline, s a slab too small to show its two sides, h detail, q a cushion's edge
// what stands on something is drawn over it
const byHeight = (L) => (L.some((p) => p.z) ? L.map((p, i) => [p, i]).sort((a, b) => (a[0].z || 0) - (b[0].z || 0) || a[1] - b[1]).map((x) => x[0]) : L);
const MK = { o: [0.95, 1], s: [1.1, 1], h: [0.7, 0.55], q: [0.7, 0.62] }, SOFT = new Set(['tree']);
const isHung = (p) => p.art?.[0] === 'lantern', isRug = (art) => art[0] === 'rug';
function drawMark(g, p, x, y, S, bad, art) {
  const r = p.rot, Wd = p.win / 6, Dd = p.din / 6, k = S / 6, big = Math.max(p.win, p.din) * k, out = bad && !SHEETMODE ? RED : FI, paper = g.fillStyle, soft = SOFT.has(art[0]);
  const z = Math.max(0.65, Math.min(1.15, big / 70)) * (SHEETMODE ? 0.85 : 1) * (0.74 + 0.56 * (LW.furniture / 100)), detail = big > 30, tiny = big < 14;
  const P = (u0, v0) => { const u = (p.flip ? p.win - u0 : u0) / 6, v = v0 / 6, [a, b] = r === 0 ? [u, v] : r === 1 ? [Dd - v, u] : r === 2 ? [Wd - u, Dd - v] : [v, Wd - u]; return [x + a * S, y + b * S]; };
  const path = (q) => { g.beginPath(); q.p.forEach(([u, v], i) => { const [a, b] = P(u, v); i ? g.lineTo(a, b) : g.moveTo(a, b); }); if (q.c) g.closePath(); };
  const pen = (kind, dash) => { const [lw, al] = MK[kind] || MK.o; g.setLineDash(dash ? [4, 3] : []); g.strokeStyle = out; g.globalAlpha = al; g.lineWidth = lw * z; };
  g.save(); g.lineJoin = 'round'; g.lineCap = 'round';
  if (isRug(art)) { rugOf(g, p, P, k, paper, big); g.restore(); g.save(); g.lineJoin = 'miter'; g.lineCap = 'butt'; }
  for (const q of linesOf(p, art)) {
    if (q.t) { const size = Math.max(8, Math.min(13, 9 * k)), say = q.t.find((t) => textWidth(g, t, size, 600, MONO) < (r % 2 ? p.din - 6 : q.wide) * k); if (say) label(g, say, ...P(...q.at), size, out, 600, MONO); continue; }
    if (q.k === 'h' && !detail) continue; if (tiny && q.k !== 'o' && q.k !== 's') continue;
    if (q.k === 'd') { const [a, b] = P(q.dot[0], q.dot[1]); g.beginPath(); g.arc(a, b, Math.max(0.8, Math.min(q.dot[2], soft ? 99 : 0.9) * k), 0, 7); g.fillStyle = out; g.fill(); continue; }
    path(q);
    if (q.k === 'q') { if (soft) { g.fillStyle = out; g.globalAlpha = 0.09; g.fill(); } else { g.fillStyle = paper; g.fill(); g.fillStyle = out; g.globalAlpha = 0.03; g.fill(); if (detail) { pen('q'); g.stroke(); } } g.globalAlpha = 1; continue; }
    if (q.k === 's' && !q.c) { const w = (q.ch || /seat|armchair|lounge/.test(art[0]) ? 1.9 : 1.2) * k; g.setLineDash([]); g.lineCap = 'butt'; g.strokeStyle = out; const rim = !q.ch && (q.p.every((c) => c[1] > p.din - 0.7) || q.p.every((c) => c[1] < 0.7) || q.p.every((c) => c[0] < 0.7) || q.p.every((c) => c[0] > p.win - 0.7)); if (w < 3 * MK.o[0] * z) { if (!rim) { pen('s'); g.stroke(); } } else { g.lineCap = 'butt'; g.lineWidth = w; g.stroke(); g.strokeStyle = paper; g.lineWidth = w - 2 * MK.o[0] * z; slabCore(g, q, P, MK.o[0] * z); } g.lineCap = 'round'; g.globalAlpha = 1; continue; }
    if (q.f && !(p.z >= 48)) { g.fillStyle = paper; g.fill(); }      // overhead: dashed, and it hides nothing (the plan is cut 4 ft up)
    pen(q.k, q.dash || p.z >= 48); g.stroke(); g.globalAlpha = 1;
  }
  g.restore();
}
// the inside of a slab: the same stroke, narrower and shorter by one line at each end, so its two ends are closed
function slabCore(g, q, P, lw) {
  const L = q.p.map(([u, v]) => P(u, v)), n = L.length - 1, cut = (a, b) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, t = Math.min(0.45, lw / l); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; }, e = [cut(L[0], L[1]), cut(L[n], L[n - 1])]; L[0] = e[0]; L[n] = e[1];
  g.beginPath(); L.forEach(([a, b], i) => (i ? g.lineTo(a, b) : g.moveTo(a, b))); g.stroke();
}
// a rug lies on the floor: it hides the boards or tiles under it, and is stippled, denser to its edge
const STIPPLE = new Map();
function rugOf(g, p, P, k, paper, big) {
  const w = p.win, d = p.din, round = !!p.art?.[1]?.round, box = round ? Array.from({ length: 48 }, (_, i) => [w / 2 + (w / 2) * Math.cos((i / 48) * 2 * Math.PI), d / 2 + (d / 2) * Math.sin((i / 48) * 2 * Math.PI)]) : [[0, 2], [w, 2], [w, d - 2], [0, d - 2]];
  g.beginPath(); box.forEach(([u, v], i) => { const [a, b] = P(u, v); i ? g.lineTo(a, b) : g.moveTo(a, b); }); g.closePath(); g.fillStyle = paper; g.fill(); if (big < 40) return;
  const key = `${w}|${d}|${round}`; let D = STIPPLE.get(key); if (!D) { D = []; let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, n = Math.min(4200, (w * d) / 7); for (let i = 0; i < n; i++) { const u = rnd() * w, v = 2 + rnd() * (d - 4), e = round ? 1 - Math.hypot((u / w - 0.5) * 2, (v / d - 0.5) * 2) : Math.min(u, w - u, v - 2, d - 2 - v) / (Math.min(w, d) / 2); if (e > 0.02 && rnd() > e * 0.75) D.push([u, v]); } if (STIPPLE.size > 60) STIPPLE.clear(); STIPPLE.set(key, D); }
  const q = Math.max(0.7, Math.min(1.3, 0.32 * k)), step = k < 0.7 ? 3 : k < 1.4 ? 2 : 1; g.fillStyle = INK; g.globalAlpha = 0.34; g.beginPath(); for (let i = 0; i < D.length; i += step) { const [a, b] = P(D[i][0], D[i][1]); g.rect(a - q / 2, b - q / 2, q, q); } g.fill(); g.globalAlpha = 1;
}
// What a plain piece draws outside its own rectangle, in cells: the chairs at a table and at a desk
const OVER = { dining: [0, -2.6, 0, 2.6], desk: [0, 0, 0, 2.9] };
// A catalogue card's picture: the same drawing the plan makes, at the largest scale that fits. Returns that scale (pixels to a cell)
export function drawThumb(cv, p, w, h, dpr = window.devicePixelRatio || 1, scale = 0) {
  const keep = [INK, SHEETMODE, WI, FI, BI, LW]; INK = '#111211'; SHEETMODE = false; setWeights(null, false);
  cv.width = w * dpr; cv.height = h * dpr; const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
  const o = OVER[p.def.tag] || [0, 0, 0, 0], W = p.win / 6, D = p.din / 6, art = artOf(p), B = art ? reachOf(linesOf(p, art)).map((a) => a / 6) : [o[0], o[1], W + o[2], D + o[3]];
  const S = scale || Math.min((w - 10) / (B[2] - B[0]), (h - 10) / (B[3] - B[1])), ox = w / 2 - ((B[0] + B[2]) / 2) * S, oy = h / 2 - ((B[1] + B[3]) / 2) * S;
  drawFurn(g, p, (a) => ox + a * S, (b) => oy + b * S, S, false, false); [INK, SHEETMODE, WI, FI, BI, LW] = keep; return S;
}

// A room's cells as horizontal strips [column, row, length], worked out once for each room
const STRIPS = new WeakMap();
function stripsOf(cells, W) {
  let R = STRIPS.get(cells); if (R && R.W === W) return R;
  const a = Int32Array.from(cells).sort(); R = []; R.W = W;
  for (let i = 0; i < a.length;) { let k = i + 1; while (k < a.length && a[k] === a[k - 1] + 1 && a[k] % W !== 0) k++; R.push([a[i] % W, (a[i] / W) | 0, k - i]); i = k; }
  STRIPS.set(cells, R); return R;
}
// calls fn(x, y, w) for each strip that is on screen
function eachStrip(g, cells, W, X, Y, S, fn) {
  const w = g.canvas.clientWidth || g.canvas.width, h = g.canvas.clientHeight || g.canvas.height;
  for (const [c, r, n] of stripsOf(cells, W)) { const x = X(c), y = Y(r); if (y > h || y + S < -1 || x > w || x + n * S < -1) continue; fn(x, y, n * S); }
}
function fillCells(g, cells, W, X, Y, S) { eachStrip(g, cells, W, X, Y, S, (x, y, w) => g.fillRect(x, y, w + 0.5, S + 0.5)); }

function heat(d) {
  const t = Math.min(1, d / 26);
  const a = [224, 162, 58], b = [120, 121, 116];
  const m = a.map((v, i) => Math.round(v + (b[i] - v) * t));
  return `rgba(${m[0]},${m[1]},${m[2]},0.45)`;
}

function arrow(g, x1, y1, x2, y2) {
  line(g, x1, y1, x2, y2);
  const a = Math.atan2(y2 - y1, x2 - x1), h = 7;
  g.beginPath(); g.moveTo(x2, y2); g.lineTo(x2 - h * Math.cos(a - 0.45), y2 - h * Math.sin(a - 0.45)); g.lineTo(x2 - h * Math.cos(a + 0.45), y2 - h * Math.sin(a + 0.45)); g.closePath(); g.fill();
}
function line(g, x1, y1, x2, y2) { g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); }
const WIDTHS = new Map();      // measured once per text, size and face
function textWidth(g, t, size, weight, family) {
  if (fine) family = SANS;
  const k = `${t}|${size}|${weight}|${family === MONO}`; let w = WIDTHS.get(k);
  if (w == null) { g.letterSpacing = family === MONO ? '0.08em' : '0px'; g.font = `${weight} ${size}px ${family}`; w = g.measureText(t).width; g.letterSpacing = '0px'; if (WIDTHS.size > 4000) WIDTHS.clear(); WIDTHS.set(k, w); }
  return w;
}
function label(g, t, x, y, size, color, weight = 400, family = SANS, halo = null) {
  if (fine) { halo = null; if (family === MONO) family = SANS; }
  if (family === MONO) g.letterSpacing = '0.08em';
  g.font = `${weight} ${size}px ${family}`; g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle';
  if (halo) { g.strokeStyle = halo; g.lineWidth = 3; g.lineJoin = 'round'; g.strokeText(t, x, y); g.lineJoin = 'miter'; }
  g.fillText(t, x, y);
  g.letterSpacing = '0px';
}

// deterministic paper grain: a small seeded tile, so it never flickers between redraws
function paperGrain(g, w, h) {
  if (!GRAIN) { const c = document.createElement('canvas'); c.width = c.height = 160; const x = c.getContext('2d'); let sd = 7; const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647; for (let i = 0; i < 2800; i++) { x.fillStyle = `rgba(60,50,40,${0.02 + r() * 0.05})`; x.fillRect(r() * 160, r() * 160, 1, 1); } GRAIN = g.createPattern(c, 'repeat'); }
  g.fillStyle = GRAIN; g.fillRect(0, 0, w, h);
}

// where a plumb line at (x, y) goes in and out of a closed solid, from the bottom up
function upThrough(m, x, y) {
  const z = []; for (const [i, j, k] of m.t) { const a = m.v[i], b = m.v[j], c = m.v[k], d = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); if (Math.abs(d) < 1e-12) continue; const u = ((x - a[0]) * (c[1] - a[1]) - (y - a[1]) * (c[0] - a[0])) / d, v = ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / d; if (u >= 0 && v >= 0 && u + v < 1) z.push(a[2] + (b[2] - a[2]) * u + (c[2] - a[2]) * v); }
  return z.sort((p, q) => p - q);
}
// Section drawn from the real wall solids: each 0.25-cell column of the plan is scanned for the walls it crosses.
// Where the cut line passes through a solid it is filled ink (poché); solids beyond are pale and fade with distance.
function drawSection(g, A, L, X, Y, S, c, W, clearIn = null) {      // clearIn: up to the slab above, as 3D and IFC take it
  const P = SHEET, ox = A.ox || 0, oy = A.oy || 0, base = Y(oy) - 3 * S, hy = (ft) => base - (ft / 0.5) * S;
  const prisms = boxes(wallPrisms(A.geo, false, clearIn)), items = [], dx = 0.25, near = [];
  const whole = [...new Set(prisms.map((p) => p.whole).filter(Boolean))].map((p) => ({ ...p, box: [Math.min(...p.mesh.v.map((q) => q[0])), Math.max(...p.mesh.v.map((q) => q[0]))] }));
  let top = 0, x0 = 1e9, x1 = -1e9;
  for (const rm of A.rooms) { x0 = Math.min(x0, rm.minI + ox); x1 = Math.max(x1, rm.maxI + 1 + ox); }
  for (const pr of prisms) top = Math.max(top, pr.y1);
  for (let x = ox; x < ox + W; x += dx) {
    const xm = x + dx / 2; let best = null;
    for (const pr of prisms) {
      const ys = [];
      for (const r of pr.rings) for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length]; if ((a[0] <= xm) !== (b[0] <= xm)) ys.push(a[1] + ((xm - a[0]) * (b[1] - a[1])) / (b[0] - a[0])); }
      ys.sort((a, b) => a - b);
      for (let k = 0; k + 1 < ys.length; k += 2) {
        if (ys[k] >= c) continue; const hit = ys[k + 1] > c, d = hit ? 0 : c - ys[k + 1];
        if (hit && pr.whole) continue;      // a shaped solid: what the cut goes through is measured on the solid itself, below
        items.push({ x0: x, x1: x + dx, y0: pr.y0, y1: pr.y1, d, cut: hit, part: pr.part });
        if (pr.part !== 'glass' && (!best || d < best.d)) best = { d, y1: pr.y1 };
      }
    }
    for (const pr of whole) if (xm > pr.box[0] && xm < pr.box[1]) { const z = upThrough(pr.mesh, xm, c); for (let k = 0; k + 1 < z.length; k += 2) { items.push({ x0: x, x1: x + dx, y0: z[k], y1: z[k + 1], d: 0, cut: true, part: pr.part }); if (pr.part !== 'glass') best = { d: 0, y1: Math.max(best?.d === 0 ? best.y1 : 0, z[k + 1]) }; } }
    near.push({ x, ...(best || { d: -1, y1: 0 }) });
  }
  for (const p of A.furn) { const R = p.draw; if (R.y >= c) continue; const hit = R.y + R.h > c; items.push({ x0: R.x, x1: R.x + R.w, y0: (p.z || 0) / 12, y1: ((p.z || 0) + p.def.h) / 12, d: hit ? 0 : c - (R.y + R.h), cut: hit, part: 'furn' }); }
  for (const p of A.cases || []) { if (p.c.hide || !p.Q.n) continue; for (let i = 0; i < p.Q.n; i++) { const q = [p.Q.at(i, 0, 0), p.Q.at(i, p.Q.L[i], 0), p.Q.at(i, p.Q.L[i], p.Q.D), p.Q.at(i, 0, p.Q.D)], x = q.map((v) => v[0]), y = q.map((v) => v[1]), y0 = Math.min(...y), y1 = Math.max(...y); if (y0 >= c) continue; const hit = y1 > c; items.push({ x0: Math.min(...x), x1: Math.max(...x), y0: (p.c.z || 0) / 12, y1: p.def.h / 12, d: hit ? 0 : c - y1, cut: hit, part: 'furn' }); } }
  items.sort((a, b) => b.d - a.d || (a.cut ? 1 : 0) - (b.cut ? 1 : 0));
  const reach = Math.max(8, c);
  g.save();
  for (const it of items) {
    const rx = X(it.x0), ry = hy(it.y1), rw = (it.x1 - it.x0) * S + 0.6, rh = hy(it.y0) - ry, fade = Math.min(1, it.d / reach);
    if (it.part === 'glass') { g.fillStyle = rgba(L.accent, it.cut ? 0.22 : 0.1); g.fillRect(rx, ry, rw, rh); continue; }
    if (it.cut) { g.fillStyle = it.part === 'furn' ? P.furn : P.ink; g.fillRect(rx, ry, rw, rh); if (it.part === 'furn') { g.strokeStyle = P.ink; g.lineWidth = 1; g.strokeRect(rx, ry, rw, rh); } continue; }
    if (it.part === 'furn') { g.fillStyle = hexStr(labMix(L.paper, L.accent, 0.3 - 0.15 * fade)); g.fillRect(rx, ry, rw, rh); g.strokeStyle = rgba(L.deep, 0.5 - 0.25 * fade); g.lineWidth = 0.8; g.strokeRect(rx, ry, rw, rh); continue; }
    g.fillStyle = hexStr(labMix(L.paper, L.deep, 0.15 - 0.1 * fade)); g.fillRect(rx, ry, rw, rh);
    g.fillStyle = rgba(L.deep, 0.5 - 0.3 * fade); g.fillRect(rx, ry, rw, 0.9);   // head line, fainter with distance
  }
  // vertical edges where the nearest wall jumps in depth or height
  g.lineWidth = 0.8;
  for (let i = 1; i < near.length; i++) {
    const a = near[i - 1], b = near[i]; if (a.d < 0 && b.d < 0) continue;
    if (Math.abs(a.d - b.d) > 0.4 || Math.abs(a.y1 - b.y1) > 0.05) { const n = a.d >= 0 && (b.d < 0 || a.d < b.d) ? a : b; g.strokeStyle = rgba(L.deep, 0.45 - 0.25 * Math.min(1, Math.max(0, n.d) / reach)); line(g, X(b.x), hy(n.y1), X(b.x), base); }
  }
  // slab below, roof band above, ground line
  g.fillStyle = P.ink; g.fillRect(X(x0), base, (x1 - x0) * S, 0.6 / 0.5 * S); g.fillRect(X(x0), hy(top) - 0.5 / 0.5 * S, (x1 - x0) * S, 0.5 / 0.5 * S);
  g.strokeStyle = P.ink; g.lineWidth = 1.2; line(g, X(ox - 5), base, X(ox + W + 5), base);
  g.fillStyle = P.ink; g.font = `500 11px ${FACE}`; g.letterSpacing = '0.08em'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText('SECTION A–A', X(x0), hy(top) - 1.2 * S - 8); g.letterSpacing = '0px';
  // the cut line on the plan
  g.setLineDash([10, 5, 2, 5]); g.strokeStyle = P.ink; g.lineWidth = 1.1; line(g, X(ox - 2), Y(c), X(ox + W + 2), Y(c)); g.setLineDash([]);
  for (const xx of [X(ox - 2), X(ox + W + 2)]) { g.beginPath(); g.moveTo(xx, Y(c)); g.lineTo(xx, Y(c) - 10); g.stroke(); label(g, 'A', xx, Y(c) - 20, 11, P.ink, 500, MONO); }
  g.restore();
}

// ---------- section, elevation and axonometric, from the evaluated building (built.js) ----------
// Every line is computed, none is guessed: what the plane goes through is solid ink with the heaviest outline; beyond it, outlines against something further away are
// heavier than edges within a surface, and all get lighter with distance. Where two surfaces run on into each other there is no line.
const VIEWS = { up: { d: [0, -1, 0], r: [1, 0, 0] }, down: { d: [0, 1, 0], r: [-1, 0, 0] }, left: { d: [-1, 0, 0], r: [0, -1, 0] }, right: { d: [1, 0, 0], r: [0, 1, 0] } };
const viewsOf = new WeakMap();
export function viewOf(model, kind, look, at) {      // at: where the plane is, inches along the plan
  let by = viewsOf.get(model); if (!by) viewsOf.set(model, (by = new Map())); const key = `${kind}|${look}|${kind === 'section' ? at.toFixed(3) : ''}`; if (by.has(key)) return by.get(key);
  const V = VIEWS[look], up = kind === 'axon' ? (() => { const c = Math.SQRT1_2, e = 0.6154797086703874, s = Math.sin(e), k = Math.cos(e), d = [(V.d[0] + V.r[0]) * c * k, (V.d[1] + V.r[1]) * c * k, -s], r = [(V.r[0] - V.d[0]) * c, (V.r[1] - V.d[1]) * c, 0]; return { d, r, u: [d[0] * s / k, d[1] * s / k, k] }; })() : { ...V, u: [0, 0, 1] };
  const flat = Math.abs(V.d[0]) > 0.5 ? 0 : 1, o = [0, 0, 0]; if (kind === 'section') o[flat] = at; const r = project(model.parts, { ...up, o }, { cut: kind === 'section' }); if (by.size > 8) by.delete(by.keys().next().value); by.set(key, r); return r;
}
// one sheet of glass on a small canvas of its own: tinted, then what stands before it rubbed out
let sheet = null; function pane(g, { tris, over, box }, PX, PY, tint) {
  const M = g.getTransform(), k = Math.hypot(M.a, M.b) || 1, x0 = Math.floor(Math.min(PX(box[0]), PX(box[2]))) - 1, y0 = Math.floor(Math.min(PY(box[1]), PY(box[3]))) - 1, w = Math.ceil(Math.abs(PX(box[2]) - PX(box[0]))) + 3, h = Math.ceil(Math.abs(PY(box[3]) - PY(box[1]))) + 3, W = Math.ceil(w * k), H = Math.ceil(h * k); if (!(W > 0 && H > 0 && W < 9000 && H < 9000)) return;
  sheet ||= document.createElement('canvas'); sheet.width = W; sheet.height = H; const c = sheet.getContext('2d'), all = (L) => { c.beginPath(); for (const r of L) { const up = r.reduce((a, p, i) => { const q = r[(i + 1) % r.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0) < 0 ? [...r].reverse() : r; up.forEach((p, i) => (i ? c.lineTo(PX(p[0]), PY(p[1])) : c.moveTo(PX(p[0]), PY(p[1])))); c.closePath(); } };
  c.setTransform(k, 0, 0, k, -x0 * k, -y0 * k); c.fillStyle = '#000'; all(tris); c.fill('nonzero'); if (over.length) { c.globalCompositeOperation = 'destination-out'; c.lineWidth = 0.5; all(over); c.fill('nonzero'); c.stroke(); }
  c.globalCompositeOperation = 'source-in'; c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = tint; c.fillRect(0, 0, W, H); c.globalCompositeOperation = 'source-over'; g.drawImage(sheet, x0, y0, W / k, H / k);
}
function drawView(g, A, L, X, Y, S, ui, model, W, H) {
  const P = SHEET, kind = ui.secKind || 'section', look = ui.secLook || 'up', side = look === 'left' || look === 'right', ox = A.ox || 0, oy = A.oy || 0, box = model.box, [lo, hi] = side ? [Math.min(ox, box[0] / 6), Math.max(ox + W, box[2] / 6)] : [Math.min(oy, box[1] / 6), Math.max(oy + H, box[3] / 6)], at = (lo + (ui.secPct / 100) * (hi - lo)) * 6, R = viewOf(model, kind, look, at), k = S / 6;
  const V = VIEWS[look], ends = [box[0] * V.r[0] + box[1] * V.r[1], box[2] * V.r[0] + box[3] * V.r[1]], pts = [...R.lines.flatMap((l) => [l.a, l.b]), ...R.cut.flatMap((c) => c.rings.flat())], u0 = pts.reduce((m, p) => Math.min(m, p[0]), Infinity), u1 = pts.reduce((m, p) => Math.max(m, p[0]), -Infinity), z0 = pts.reduce((m, p) => Math.min(m, p[1]), kind === 'axon' ? Infinity : 0), z1 = pts.reduce((m, p) => Math.max(m, p[1]), 0);
  // looking up the page it stands right over the plan; the other ways over its middle
  const mid = X((box[0] + box[2]) / 12), PX = look === 'up' && kind !== 'axon' ? (u) => X(u / 6) : (u) => mid + (u - (kind === 'axon' ? (u0 + u1) / 2 : (ends[0] + ends[1]) / 2)) * k, base = Y(Math.min(oy, box[1] / 6)) - 3 * S + Math.min(0, z0) * k * (kind === 'axon' ? 1 : 0), PY = (z) => base - z * k + (kind === 'axon' ? 0 : Math.min(0, z0) * k);
  const path = (rings) => { g.beginPath(); for (const r of rings) { r.forEach((p, i) => (i ? g.lineTo(PX(p[0]), PY(p[1])) : g.moveTo(PX(p[0]), PY(p[1])))); g.closePath(); } }, far = Math.max(120, R.lines.reduce((m, l) => Math.max(m, l.w), 0));
  g.save(); g.lineJoin = 'round'; g.lineCap = 'round';
  // the surfaces beyond, one tone; over it what is seen of the glass
  const solid = R.faces.filter((f) => f.mat !== 'glass'), tone = hexStr(labMix(L.paper, L.deep, 0.06)), tint = rgba(L.accent, 0.16);
  const fill = (F, c) => { if (!F.length) return; g.fillStyle = c; g.strokeStyle = c; g.lineWidth = 0.7; g.beginPath(); for (const { p } of F) { g.moveTo(PX(p[0][0]), PY(p[0][1])); g.lineTo(PX(p[1][0]), PY(p[1][1])); g.lineTo(PX(p[2][0]), PY(p[2][1])); g.closePath(); } g.fill('nonzero'); g.stroke(); };
  fill(solid, tone); for (const q of R.glass) pane(g, q, PX, PY, tint);
  const wt = { outline: 1.05, silhouette: 1.05, sharp: 0.6 }, soft = { glass: 0.5, frame: 0.8, furn: 0.6, leaves: 0.55 };
  for (const cls of ['sharp', 'silhouette', 'outline']) for (let b = 0; b < 4; b++) {      // four steps of distance
    const Q = R.lines.filter((l) => l.cls === cls && Math.min(3, Math.max(0, Math.floor((l.w / far) * 4))) === b); for (const m of [...new Set(Q.map((l) => l.mat))]) { g.beginPath(); for (const l of Q) if (l.mat === m) { g.moveTo(PX(l.a[0]), PY(l.a[1])); g.lineTo(PX(l.b[0]), PY(l.b[1])); } g.lineWidth = wt[cls] * (L.lw || 1) * (soft[m] || 1); g.strokeStyle = rgba(L.deep, (kind === 'section' ? 0.72 : 0.9) - b * 0.13); g.stroke(); }
  }
  for (const c of R.cut) { path(c.rings); if (c.mat === 'leaves') continue; if (c.mat?.startsWith('ground-')) { cutGround(g, c, PX, PY, k, (t) => hexStr(labMix(L.paper, L.deep, t)), P.ink, () => path(c.rings)); continue; } if (c.mat === 'glass') { g.fillStyle = L.accent ? rgba(L.accent, 0.5) : P.ink; g.fill('evenodd'); g.strokeStyle = P.ink; g.lineWidth = 0.6; g.stroke(); continue; } const own = cutFill(c.mat); g.fillStyle = c.mat === 'furn' ? P.furn : c.mat === 'mass' || own ? P.paper : P.ink; g.fill('evenodd'); if (c.mat === 'mass' || own === 'hatch') { hatched(g, () => path(c.rings), c.rings, PX, PY, P.ink); path(c.rings); } g.strokeStyle = P.ink; g.lineWidth = c.mat === 'furn' || own ? 0.9 : 1.6 * (L.lw || 1); g.stroke(); }
  g.strokeStyle = P.ink; g.lineWidth = 1.2; const left = Math.min(PX(u0), PX(u1)), right = Math.max(PX(u0), PX(u1)); if (kind !== 'axon') { const zg = levelOfGround(stateNow), land = stateNow && landOf(stateNow); if (!land?.pieces.length && !land?.earth) line(g, left - 5 * S, PY(zg), right + 5 * S, PY(zg)); else { const [a, b] = side ? [1, 1] : [0, 0], own = [...land.pieces.flatMap((q) => q.rings.flat()), ...(land.earth?.rim.flat() || [])].map((p) => p[a] * 6 * V.r[b]), l = Math.min(...own.map(PX)), r = Math.max(...own.map(PX)); if (left - 5 * S < l) line(g, left - 5 * S, PY(zg), l, PY(zg)); if (right + 5 * S > r) line(g, r, PY(zg), right + 5 * S, PY(zg)); } }
  const way = { up: 'N', down: 'S', left: 'W', right: 'E' }, name = kind === 'section' ? 'SECTION A–A' : kind === 'axon' ? 'AXONOMETRIC' : `ELEVATION, LOOKING ${{ up: 'UP', down: 'DOWN', left: 'LEFT', right: 'RIGHT' }[look]} THE PLAN`; void way;
  g.fillStyle = P.ink; g.font = `500 11px ${MONO}`; g.letterSpacing = '0.08em'; g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText(name, left, PY(z1) - 1.2 * S - 8); g.letterSpacing = '0px';
  if (R.say) { g.font = `400 10px ${MONO}`; g.fillText(`Not drawn: ${R.say[0]}`, left, PY(z1) - 1.2 * S + 6); }
  if (kind === 'section') {      // the cut line on the plan, its arrows the way one looks
    const c = at / 6, x = [Math.min(ox, box[0] / 6) - 2, Math.max(ox + W, box[2] / 6) + 2], y = [Math.min(oy, box[1] / 6) - 2, Math.max(oy + H, box[3] / 6) + 2], a = side ? [X(c), Y(y[0])] : [X(x[0]), Y(c)], b = side ? [X(c), Y(y[1])] : [X(x[1]), Y(c)]; g.setLineDash([10, 5, 2, 5]); g.strokeStyle = P.ink; g.lineWidth = 1.1; line(g, ...a, ...b); g.setLineDash([]);
    for (const p of [a, b]) { g.beginPath(); g.moveTo(...p); g.lineTo(p[0] + V.d[0] * 10, p[1] + V.d[1] * 10); g.stroke(); label(g, 'A', p[0] + V.d[0] * 20, p[1] + V.d[1] * 20, 11, P.ink, 500, MONO); }
  }
  g.restore();
}
