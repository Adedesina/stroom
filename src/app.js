import { landOf, within, offEdge, gardenWells, levelOfGround, houseOf } from './ground.js';
import { fetchHeights, realGround, reachOf, middleOfHouse } from './landheights.js';
import { signed } from './groundplan.js';
import { footOfHouse, isLand, contoursOf, UNDER } from './terrain.js';
import { shapesUnder } from './gridwalls.js';
import { gardenNotes } from './gardenadvice.js';
import { GroundTool } from './groundtool.js';
import { Stroke, SIZES as BRUSH } from './brush.js';
import { joinOp, bedAtPoint, rowOp, plantingOf, bedPieces, saidOfKind } from './planting.js';
import { outsideOp } from './face.js';
import { neighboursOf } from './shade.js';
import { sharing, shareSay, goesThrough } from './sharing.js';
import { selfChecks } from './selfcheck.js';
import { ABOVE, HOUSE, OPEN_SITE, applyOp, stamp, cloneState, rid, wallRange, describeOp } from './model.js';
import { STYLES, STYLE_ORDER, DETAILS, DETAIL_ORDER, buildLook, loadStyle, saveStyle, defaultStyle, hexStr } from './style.js';
import { analyze } from './analyze.js';
import { CATALOG, place } from './catalog.js';
import { ASSETS, assetOf, pieceOf, used } from './assets.js';
import { catalogPanel } from './catalogui.js';
import { RULES } from './rules.js';
import { draw } from './render.js';
import { SEASONS, sunTimes, clock, compass } from './sun.js';
import { bandLater, wallWhy, slideRange, ghostForks } from './suggest.js';
import { hold, IN_WAY } from './field.js';
import { goodOf } from './goods.js';
import { lightDesk } from './lighting/desk.js';
import { isLighting, isSwitch } from './lighting/lamps.js';
import { paintList } from './lighting/plan.js';
import { seat, seatAll, topsOf, under as standsOver, keptOn, hangAt, riding, ridersOf } from './sits.js';
import { aim3, slide3, pieceAt3, mark3, standsSay } from './place3.js';
import * as chg from './changes.js';
import * as hist from './history.js';
import { keepRound } from './profile.js';
import { centerline, closest, dist, isAxis, wallT, wallH, wallHs, pastBy, pathLength, pointAt, SNAP_PX, DEF_T_IN, DEF_H_IN, CELL_IN, JOIN_EPS, difference, floorOf, peers, area as ringsArea, union, ringArea } from './walls.js';
import { withDormers, dormersOf, upOf, wallsWith, dormerOf, standsOn, footAt } from './dormer.js';
import { withParapets, parapetsOf } from './parapet.js';
import { isSolid } from './form.js';
import { frame, placeOn, stretchTo, upTo, stretches as stretchesOf, tangentBulge, tangentOptions, travelAt, filletOps, filletLimit, cornerOf, cornerRadiusOp, STEP } from './openings.js';
import { midOf, reachIn, furnArt } from './render.js';
import { FLOORS, everyFloor } from './floors.js';
import { WOOD, okBase, everyBase } from './trimwork.js';
import { against, boxFor, hasBack, inWalls, touching, turnTo, sideOf } from './against.js';
import { setSun } from './glass.js';
import * as siteC from './site.js';
import { doubted } from './heights.js';
import { openLotMap } from './lotmap.js';
import * as ax from './axes.js';
import { GARAGE, bowAt, tooBent } from './garage.js';
import { lowered, lowsOf } from './lowfloor.js';
import { isIn } from './finish.js';
import { HOODS, hoodOps, hoodKind } from './hood.js';
import { bestWay } from './sidedoor.js';
import { openOf, setOpen, meets } from './doormove.js';
import { isEsc, escDefaults, escPlan, escSummary } from './escalator.js';
import { aimAt, canHost, hostAt, seatOf } from './liftwall.js';
import { isLift, liftDefaults, liftPlan, liftsOf, liftsAt, liftDoor, liftSummary, headOut, DRIVES } from './lifts.js';
import { planned, whenReady } from './stairdraw.js';
import { wallSeat } from './stairseat.js';
import { StairPull, treadSet, widthSet, shapesNear } from './stairpull.js';
import { stairPlan, turnsFor, stairDefaults, stairSummary, sizeOk, sizeSay, SHAPES as STAIR_SHAPES, runsDefaults, fitRuns, asRuns, MATS, RAIL_MATS, runEnd, arcRun, tangentArc, alongRun, runPoint, bendRun, landingRuns, BODIES, RAIL_KINDS } from './stairs.js';
import { infer, atLength, TOL } from './infer.js';
import { parseLength, sizes, fmtIn, asTyped } from './units.js';
import * as lv from './levels.js';
import { KINDS as ROOFS, DIRS as ROOF_DIRS, LIMITS as ROOF_LIMITS, START as ROOF_START, over as roofOver, coverRings, asKind, nextDir, pitchName, slopeDeg, solved as roofNumbers } from './roof.js';
import { roofOf } from './roofbuilt.js';
import { KINDS as CASES, FRONTS, FITS, LIMITS as CASE_LIMITS, START as caseStart, asKind as caseKind, solve as solveCase, lineOf as caseLine, onFace, along as alongFace, wayRound, freeSide, stretched as caseStretched, shifted as caseShifted, nameOf as caseName, sidesOf as caseSides } from './casework.js';
import { FACES, PAINTS, WALL_LOOK, ROOF_LOOK, lookName, paintName, okLook } from './finish.js';
import * as mt from './materials.js';
import { piecesIn, pieceStep, pieceSteps, putPieces } from './wallpiece.js';
import { shelve } from './studio/pieces.js';
import { comingUp, storeys, atGlass } from './through.js';
import { DENSITIES } from './labels.js';
import { READY as BUILT, partsOf, builtLevel } from './built.js';
import { isSpline, isCurved, isLoop, splineOf, splineFrame, tightest } from './curve.js';
import { USES, USE_GROUPS, useOf, WALL_KINDS, enclosure } from './spaces.js';
import { amount, forWhom, rush, PARTS } from './bath.js';
import { distributeOp, spacingSnap } from './spacing.js';
import { openElevation } from './elevation.js';
import { upset, keepPlaces, freshIds } from './rows.js';
import { bayOps, baysOf, guess, hasPieces } from './bay.js';
import { shaped, nameOf } from './profile.js';
import { Studio } from './studio/studio.js';
import { read } from './studio/dom.js';
import { foundation, slabCut } from './takeoffslab.js';
import { around as seatRound } from './studio/seat.js';
import { moveOp, rotateOp, mirrorOp, duplicateOp, openingCopyOp, copyOf, pasteOp, splitOp, extendOp, offsetOp, thickOp, setInOf, setInOp, lengthAngleOp, stretchOp, alignToWallOp, groupOf, locked, what, bounds, kindOf } from './edit.js';
import { shapeTrouble, wordOf, shapeFoot, hangsOn, withCarried, bentRoof } from './shapes.js';
import { roofUp } from './roofup.js';
import { leftBehind, withRoofs, outlinesOf as wallOutlines, straight, under, topOf, restarted, roofedOver, drawnOver } from './follow.js';
import { middleOf } from './shapetool.js';
import { withOffset } from './shapeoffset.js';
import { PX, pngOf, give, isBlank, onSheet, printing } from './paper.js';
import { sectionPage, SCALES as SECTION_SCALES } from './sectionsheet.js';
import { pdfOf } from './pdf.js';
import { planPage, SHEETS as PDF_SHEETS } from './planpdf.js';
import { finger, reach, slop, held, say as said } from './finger.js';
import { RoofTool, isRoof } from './rooftool.js';
import { comesUp, pathsOf } from './colgrid.js';
import { fitGrid, fullest } from './gridfit.js';
import { FrameTool, lintelFor, offerLintel } from './frametool.js';
import { wallHelp, wallsOver, whoRests } from './underbeam.js';
import { sideways } from './sideways.js';
import { memberOf, isColumn, frameOf, workOut, workAll, firstOf, placeOf, nameOf as memberName, wordFor, CHECK, pct, needLintel, hasFrame } from './structure.js';
import { footOfMember } from './framing.js';
import { standUp, offerFor } from './stand.js';
import { fallPlan, parted, without } from './fall.js';
import { FIRST, inMat } from './frametool.js';
import { footOf, offFoot, carving, cutLevel, roomOver, shapesOf, slabParts, slabMesh, slabCuts, bodiesOf } from './carve.js';
import { isGrown, treeSolids, treeOf } from './trees.js';
import { stackIs, siteIs } from './standing.js';
import { SOFT } from './softedge.js';

// A glass bar takes the colour of the worst result in the room(s) it floats over: red = breaks a rule, amber = works but worse,
// no tint = nothing wrong. Never green: absence of a problem is not proof of a good plan (the soft rules are still marked recalled, to verify).
const roomLevels = new WeakMap();
function levelsOf(A) {
  let m = roomLevels.get(A); if (m) return m; m = new Map();
  for (const c of A.checks) { if (!c.at) continue; const i = Math.floor(c.at.x) - A.ox, j = Math.floor(c.at.y) - A.oy; if (i < 0 || j < 0 || i >= A.W || j >= A.H) continue;
    const id = A.roomOf[j * A.W + i]; if (id < 0) continue; if (c.level === 'hard') m.set(id, 'hard'); else if (!m.has(id)) m.set(id, 'soft'); }
  roomLevels.set(A, m); return m;
}
function tintBars(A) {
  const lv = levelsOf(A);
  for (const el of document.querySelectorAll('.tools, .time')) {
    const r = el.getBoundingClientRect(); let worst = '';
    for (let a = 0; a <= 8; a++) for (let b = 0; b <= 2; b++) {
      const i = Math.floor((r.left + r.width * a / 8 - view.ox) / view.scale) - A.ox, j = Math.floor((r.top + r.height * b / 2 - view.oy) / view.scale) - A.oy;
      if (i < 0 || j < 0 || i >= A.W || j >= A.H) continue;
      const id = A.roomOf[j * A.W + i]; const l = id >= 0 ? lv.get(id) : ''; if (l === 'hard') worst = 'hard'; else if (l === 'soft' && !worst) worst = 'soft';
    }
    if (worst) el.dataset.tint = worst; else delete el.dataset.tint;
  }
}

const $ = (id) => document.getElementById(id);
const cv = $('plan');
// The Studio is the planner's screen. The one before it is kept only for the tests that still press its buttons (?old).
const STUDIO = !new URLSearchParams(location.search).has('old'); document.body.classList.toggle('studio-on', STUDIO);
let studio = null;
// Every project starts on a real site: an empty lot, no template building. (A plan saved before v0.6 inside the
// made-up test shell stays in storage untouched; only a site found there is carried over.)
function newSiteProject() {
  const p = hist.newProject(OPEN_SITE, []), old = hist.loadOldSite();
  if (old) p.compartments = { site: old };
  return p;
}
let project = (await hist.load()) || newSiteProject();
siteC.compartments(project); lv.ensureLevels(project);
// the history store of the level being edited (Level 1: the project's own branches; above: the level's compartment)
const L = () => lv.storeOf(project, project.activeLevel);
let siteSt = { data: null, place: { x: 0, y: 0 } }, siteKey = '';
let state, A, preview = null, forks = [], cancelForks = null, forksTimer = null, compareWith = '';
const ui = { section: false, secPct: 50, look: null, sheet: false, hover: null, dims: null, rounds: null, chain: null, sel: null, sun: { season: 0, minutes: 540 }, lens: { clear: false, code: false, garden: false, walk: false, daylight: false, sight: true, access: false, sun: false }, band: null, draft: null, flash: null, deleting: false, cut: false, in3d: false, tool: 'select', snap: null };
// the lights: what the Lights tool keeps, and the steps it makes (lighting/desk.js)
const lights = lightDesk({ ui, state: () => state, A: () => A, now: () => current(), level: () => project.activeLevel, levels: () => lv.levelList(project).map((l) => ({ id: l.id, name: l.name, s: l.id === project.activeLevel ? state : levelState(l.id) })), commit: (op) => commit(op), previewOp: (op) => previewOp(op), drop: () => { preview = null; paint(); renderTop(); }, paint: () => { if (A) { paint(); if (ui.in3d) soon(); } }, show: () => { if (ui.in3d) soon(); }, arm: (a) => arm(a), select: (ids) => selectIds(ids), toast: (t) => toast(t), dark: () => !!studio?.dark, rid: (k) => rid(k) });
// the selection is a set; ui.sel reads the one selected thing (null when none or several), so every single-entity
// panel and drag keeps working, and writing ui.sel replaces the selection
ui.selSet = new Set();
Object.defineProperty(ui, 'sel', { get() { return ui.selSet.size === 1 ? [...ui.selSet][0] : null; }, set(v) { ui.selSet.clear(); if (v) ui.selSet.add(v); }, enumerable: true });
const view = { scale: 12, ox: 40, oy: 40 };
const names = Object.fromEntries(ASSETS.map((a) => [a.id, a.name]));
let v3d = null, filming = null;      // filming: the clip being recorded (film3)

hist.onSave((ok) => {
  let b = $('unsaved'); if (ok) { b?.remove(); return; }
  if (b) return; b = document.createElement('div'); b.id = 'unsaved'; b.setAttribute('role', 'alert');
  b.innerHTML = 'Not saved: this browser has no room left. Your last changes are only on screen. <button>Save to a file</button>'; b.querySelector('button').onclick = exportProject; document.body.append(b);
});
// Two windows on one drawing: an idle one follows; one with edits of its own keeps them as a separate copy, and both are offered.
function openProject(p, at = p.activeLevel) {
  project = p; siteC.compartments(project); lv.ensureLevels(project); if (project.levelOrder.includes(at)) project.activeLevel = at;
  lvCache.clear(); siteKey = null; preview = null;      // null: work the surroundings out again, also when the new file has none
}
let following = false, again = false;
async function followOther() {
  if (following) { again = true; return; } following = true;      // news during a read: read once more after it
  try {
    const r = await hist.news(() => project);
    if (r) { if (drag || chain || ui.numeric != null) setTimeout(followOther, 400); else { openProject(r.p, project.activeLevel); hist.follow(r, project); renderLevels(); recompute(); } }
  } finally { following = false; }
  if (again) { again = false; followOther(); return; }
  versionsBar();
}
const bar = (id, html, acts) => { let b = $(id); if (!html) { b?.remove(); return; } if (!b) { b = document.createElement('div'); b.id = id; b.className = 'vbar'; b.setAttribute('role', 'alert'); document.body.append(b); } b.innerHTML = html; b.querySelectorAll('button').forEach((x, i) => (x.onclick = () => acts[i](x))); };
const shutKeys = new Set();      // the kept drawings one has seen and put away. They stay kept, and the drawing's menu has them
const sameStart = (text) => { try { const a = JSON.parse(text).branches.main.ops[0], b = project.branches.main.ops[0]; return JSON.stringify(a) === JSON.stringify(b); } catch (e) { return false; } };
async function versionsBar(all = false) {
  if (hist.isSplit()) {
    bar('versions', '<span>This drawing was also changed in another window. Nothing was overwritten: your edits here are kept as their own copy.</span><button>Open the other one</button><button>Use this one</button>', [
      async () => { const p = await hist.leaveSplit(); if (p) { openProject(p); renderLevels(); recompute(); } versionsBar(); },
      async () => { if (!(await hist.swapIn(JSON.stringify(project)))) toast('Not switched: no room to keep the other version'); versionsBar(); }]); return;
  }
  if (all === true) shutKeys.clear(); const c = (await hist.copies()).filter((q) => !shutKeys.has(q.key)), k = c[0]; if (!k) { bar('versions'); if (all === true) toast('No other drawing is kept in this browser'); return; }
  const when = new Date(k.at).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  bar('versions', `<span>${sameStart(k.text) ? 'Another version of this drawing' : `Another drawing${nameIn(k.text)}`} is kept in this browser, last changed ${when}${c.length > 1 ? ` (and ${c.length - 1} more)` : ''}.</span><button>Open it</button><button>Save it to a file</button><button>Delete it</button><button>Not now</button>`, [
    async () => { const p = await hist.swapIn(k.text, k.key); if (!p) { toast('Not switched: no room to keep both'); return; } openProject(p); renderLevels(); recompute(); fit(); renderAll(); toast('Opened. The version you had open is kept'); versionsBar(); },
    () => download(new Blob([JSON.stringify({ project: JSON.parse(k.text) }, null, 2)], { type: 'application/json' }), 'stroom-other-version.json'),
    async (b) => { if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Delete for good?'; return; } await hist.dropCopy(k.key); versionsBar(); },
    () => { for (const q of c) shutKeys.add(q.key); bar('versions'); }]);
}
const nameIn = (text) => { try { const n = JSON.parse(text).name; return n ? `, ${String(n).replace(/[&<>"]/g, '')},` : ''; } catch (e) { return ''; } };
const download = (blob, name) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; a.click(); };
hist.onOther((what) => (what === 'split' ? versionsBar() : followOther()));
document.addEventListener('visibilitychange', () => { if (!document.hidden) followOther(); });
window.addEventListener('pageshow', (e) => { if (e.persisted) followOther(); });
setTimeout(versionsBar, 0);
// ---------- core loop ----------
function recompute({ keepForks = false } = {}) {
  if (asking && !stay(asking)) closeAsk();      // undone, another level, another version: the question was about a plan that is not the one here
  mt.wear(project.materials); state = levelState(project.activeLevel);
  refreshSite();
  refreshAxes();
  stack = levelStack(); state[ABOVE] = stack.levels[stack.cur + 1]?.fp || null;      // a roof here covers only what no floor covers (follow.js)
  const t0 = performance.now(); A = analyze(state, aopts()); ui.slow = performance.now() - t0;
  finishStack(); passing(); sharingNow(); selfNow(); ui.rev = (ui.rev || 0) + 1;
  for (const id of [...ui.selSet]) if (!entity(id)) ui.selSet.delete(id);
  startBand();
  ui.rounds = roundHandles();
  hist.save(project);
  if (!keepForks) scheduleForks();
  renderAll();
}

// solids that take up the same space (sharing.js): asked when the floor under this level is known, after an edit and not while one is drawn
function sharingNow() {
  const all = sharing(state, A.geo, { foot: ui.floor?.rings, slab: stack?.cur > 0 ? ui.floor?.slab || 0 : 0 }), [T, L] = goesThrough(all);
  // a floor that was drawn and goes through a wall is broken, not just untidy
  if (T.length) { const q = T[0], at = q.at; addHard([{ key: `slabWall:${q.a.id}`, level: 'hard', rule: 'slabWall', kind: 'geometry', n: T.length, msg: `A floor goes through a wall, ${q.deep >= 0.95 ? `about ${Math.round(q.deep)} in` : 'less than an inch'} deep. End it at the face of the wall${T.length > 1 ? `. The same at ${T.length - 1} more` : ''}`, at: { x: at[0] / 6, y: at[1] / 6 }, shape: q.a.id, shapes: [...new Set(T.map((x) => x.a.id))] }]); }
  if (!L.length) return; const { a, at } = L[0], own = L.flatMap((q) => [q.a, q.b]).filter((q) => q.kind === 'shape' && q.here).map((q) => q.id);
  A.checks = [...A.checks, { key: `sharing:${a.id}`, level: 'soft', rule: 'sharing', kind: 'note', n: L.length, msg: shareSay(L), at: { x: at[0] / 6, y: at[1] / 6 }, ...(own.length ? { shape: own[0], shapes: [...new Set(own)] } : {}) }]; A.counts.note = (A.counts.note || 0) + 1; A.soft += 1;
}
const addHard = (C) => { if (!C.length) return; A.checks = [...C, ...A.checks]; A.counts.geometry = (A.counts.geometry || 0) + C.length; A.hard += C.length; };
// a broken state says so at once (selfcheck.js): walls that cannot be, and whether the floors Stroom worked out end where their walls do, on every level
function selfNow() { if (stack) addHard(selfChecks(stack.levels.map((l, i) => ({ id: l.id, name: l.name, own: l.own, fp: l.fp, geo: l.geo, slab: stack.slabs?.[i] })), stack.cur)); }
// what a stair passes through (stairpull.js, stairwork.js): worked out on another processor core after an edit, and put with the other checks when it is known
let passingT = 0; const passingLater = () => { clearTimeout(passingT); if (api.busy() || pull.p3 || studio?.tray?.knobs?.some((k) => k.held)) { passingT = setTimeout(passingLater, 300); return; } passing(); renderAll(); };
function passing() {
  if (!pull) return; const was = A.checks.filter((c) => c.made), i = stack ? stack.cur + 1 : 0, up = stack?.levels[i]; let open = null;
  // each stair with the floor above it, the guards and walls there, and the shapes drawn on both levels. The stairs of the other levels are asked about as well
  const near = (st, j) => { const up = stack?.levels[j + 1], S = [...shapesNear(st), ...(up ? shapesNear(up.id === project.activeLevel ? state : levelState(up.id), stack.levels[j].height) : [])]; return (pl) => StairPull.around(pl, up && { fp: up.fp, geo: up.geo, clear: up.height - up.over, openings: (open ||= wellsOf(stack.levels))[j + 1], kind: (id) => (up.id === project.activeLevel ? state : levelState(up.id)).walls[id]?.kind }, stack ? stack.levels[j].over : curOver(), S); };
  const more = (stack?.levels || []).flatMap((l, j) => (j === stack.cur || !(l.stairPlans || []).some((p) => p.build) ? [] : [{ level: { id: l.id, name: l.name }, stairs: l.stairPlans.filter((p) => !p.lift && p.from == null), state: levelState(l.id), ctxOf: near(levelState(l.id), j), over: l.over }]));
  const W = pull.warnings((A.stairs || []).filter((p) => !p.lift), state, near(state, stack ? stack.cur : 0), passingLater, more);
  if (!W.length && !was.length) return; A.checks = [...A.checks.filter((c) => !c.made), ...W]; A.hard += W.length - was.length; A.counts.geometry += W.length - was.length;
}

// "Where could this wall go?" re-analyses the plan once per position, so it never runs inside a click: it is worked out
// in small slices after the selection settles, nearest positions first, and dropped when the plan or the selection
// changes. ui.band is null until every position is known; ui.why fills as soon as the two neighbours are.
let cancelBand = null;
function startBand() {
  if (cancelBand) cancelBand();
  ui.band = null; ui.why = null; cancelBand = null;
  const w = ui.sel && state.walls[ui.sel]; if (!w || !isAxis(w)) return;
  const id = w.id;
  cancelBand = bandLater(state, id, aopts(), { near: (b) => { if (ui.sel !== id) return; ui.why = wallWhy(b); const el = $('wallWhy'); if (el) el.innerHTML = whyHtml(state.walls[id]); },
    done: (b) => { if (ui.sel !== id) return; ui.band = b; paint(); } });
}
function whyHtml(w) {
  const why = ui.why, r = wallRange(w); if (!why) return '<p class="muted">Working it out…</p>';
  const dirs = r.v ? ['left', 'right'] : ['up', 'down'];
  const list = (arr) => arr.map((c) => `<li class="${c.level}">${esc(c.msg)}</li>`).join('');
  const side = (sd, dir) => sd.blocked ? `<p class="muted">Can't move ${dir}: a joined wall stops it.</p>` :
    (sd.breaks.length ? `<p>Moving ${dir} 6 in breaks:</p><ul>${list(sd.breaks)}</ul>` : `<p class="muted">Moving ${dir} 6 in breaks nothing.</p>`) +
    (sd.fixes.length ? `<p>…and fixes:</p><ul>${list(sd.fixes.map((c) => ({ ...c, level: 'fix' })))}</ul>` : '');
  return side(why.minus, dirs[0]) + side(why.plus, dirs[1]);
}

// what comes down on this level from those above it, and what the place puts on the building (loads.js). now: also where no level has a column or a beam yet
const risesOf = () => (stack?.levels || []).map((l) => project.compartments[l.id]?.height || lv.levelHeightDefault());
const aboveWork = (now = false) => { const Ls = stack?.levels || [], up = Ls.slice((stack?.cur ?? 0) + 1).map((l) => levelState(l.id)); if (!up.length || !(now || hasFrame(state) || up.some(hasFrame))) return null; const air = placeOf(frameLevels(), risesOf()); let above = null; for (const s of up.reverse()) above = workOut(s, { above, air }); return above; };
const pushed = () => { const f = sideways(frameLevels(), risesOf(), (stack?.levels || []).map((l) => (l.fp?.length ? Math.abs(ringsArea(l.fp)) / 4 : null))); return { ...f, now: f.levels[curLevel()] || null }; };
function aopts(sx = state) {
  const below = stack && stack.cur > 0 ? stack.levels[stack.cur - 1].fp : null;
  const Ls = stack?.levels || [], cur = stack?.cur ?? 0, up = Ls[cur + 1];
  // the lifts as this state (it may be a preview of an edit) and the other levels have them
  let lf = null; const lifts = () => (lf ||= liftsAt(liftsOf(Ls.length ? Ls.map((l, i) => ({ id: l.id, elev: l.elev, height: l.height, slab: l.slab, state: i === cur ? sx : levelState(l.id) })) : [{ id: project.activeLevel, state: sx }]), cur));
  const near = stack ? { id: project.activeLevel, others: Ls.filter((l) => l.id !== project.activeLevel).map((l) => ({ id: l.id, name: l.name, s: levelState(l.id) })) } : null; if (near && up) { near.above = near.others.find((o) => o.id === up.id); near.aboveFurn = up.A?.furn || []; }      // the switches of other floors (lighting/lamps.js)
  return { lights: near, code: ui.lens.code, clear: ui.lens.clear, garden: ui.lens.garden ? gardenNotes : null, access: ui.lens.access, sun: ui.lens.sun || (STUDIO && ui.in3d) ? ui.sun : null, shade: neighboursOf(ui.siteGeo), baseFt: (lv.activeLevel(project)?.elev || 0) / 12, at: siteAt(), lot: ui.siteGeo?.lot?.P || null, build: ui.siteGeo?.build?.rings || null, lots: ui.siteGeo?.others.length ? [ui.siteGeo.lot, ...ui.siteGeo.others].map((l, i) => ({ P: l.P, build: (i ? l.build : ui.siteGeo.build).rings })) : null, upper: !!(stack && stack.cur > 0), ground: !!stack && stack.cur === 0, below,
    stairs: [...plansOf(sx, curHeight(), curOver(), up ? levelState(up.id) : null), ...lifts().filter((l) => l.from === cur)], stairsIn: [...(cur > 0 ? Ls[cur - 1].stairPlans || [] : []), ...lifts().filter((l) => l.from < cur)], lifts: lifts(), through: Ls[cur]?.through, tall: Ls.length, above: !!up, aboveName: up?.name, lid: Ls[cur]?.over || 0,
    aboveRings: up?.geo ? [...up.geo.walls.values()].flatMap((g) => g.rings) : [], aboveFp: up?.fp || [], belowCover: cur > 0 ? Ls[cur - 1].cover || [] : [],
    // the columns of the level above stand on this one, and those of this one on what holds below (structure.js)
    frameAbove: aboveWork(), frameAir: hasFrame(sx) ? placeOf(frameLevels(), risesOf()) : null, pushed: ui.lens.code && frameLevels()[0]?.site?.loads ? pushed() : null, frameBelow: cur > 0 ? frameOf(levelState(Ls[cur - 1].id), true) : null };
}
// stairs (stairs.js): each level's stairs re-planned from its own floor-to-floor height
const curHeight = () => project.compartments[project.activeLevel]?.height || lv.levelHeightDefault();
const plansOf = (s, h, over, up = null) => Object.values(s.stairs || {}).filter((st) => !isLift(st)).map((st) => planned(st, h, over, up));      // up: the level above, for the guard a side wall runs into
whenReady(() => paint());
const curOver = () => lv.activeLevel(project).over;
// the stairwells cut in each slab: slab i is opened by the stairs climbing from level i - 1
// and by the rooms on level i that are open to below
// and by tall openings: the floor stops at their glass (through.js)
const wellsOf = (levels) => levels.map((l, i) => (i > 0 ? lv.holesOf([...(levels[i - 1].stairPlans || []).map((pl) => pl.wells || [pl.outline]), ...(l.lifts || []).filter((x) => x.from < i).map((x) => [x.outline]), l.opens || [], atGlass(l.id === project.activeLevel ? state : levelState(l.id), l.through, [levels[i - 1].cover || [], l.fp || []]), ...lv.pastWells(levels[i - 1].geo), ...postWells(levels, i), ...pitsAt(l, i)]) : lv.holesOf([...pitsAt(l, i), gardenWells(l.id === project.activeLevel ? state : levelState(l.id))])));
// a lift with a pit under it opens the slab it starts on too
const pitsAt = (l, i) => (l.lifts || []).filter((x) => x.pit && x.from === i).map((x) => [x.outline]).concat((l.stairPlans || []).filter((x) => x.pits).map((x) => x.pits));
// What of a level the slab above it has to cover: not its terraces, nor what a sloped roof of its own covers. The floor above still has its own walls' outline (slabsOf)
// is there a floor over all that the walls of this level close round?
const lidded = () => { const up = state[ABOVE]; if (!up?.length || !A?.geo) return false; const fp = lv.footprint(A.geo); return !fp.length || lv.slabArea(difference(fp, up)) < 0.02 * lv.slabArea(fp); };
// what a level needs a flat slab over: all of it that stands under cover, less what a pitched roof covers
const coverOf = (s, geo, fp) => { const all = lv.underCover(s, geo, fp), own = roofedOver(s), open = own.length && all.length ? difference(all, own) : all, R = coverRings(geo.roofs); return R.length && BUILT ? difference(open, R).filter((r) => Math.abs(ringArea(r)) > 0.5) : open; };
const opensOf = (s, geo) => enclosure(geo, Object.values(s.rooms || {}).filter((t) => t.open).map((t) => [t.x, t.y]));

// ---------- levels ----------
// Each level's state is the replay of its own ops. North and location belong to the building: they are Level 1's
// (the site compartment places the building; Level 1 says which way it faces), and every level reads them from there.
const lvCache = new Map();
const lvKey = (id) => lv.sourceOf(project, id);      // linked levels share one solved floor
// the column grids that go on up into a level from the one below it (colgrid.js)
const gridsUnder = (id) => { const at = project.levelOrder ? project.levelOrder.indexOf(lvKey(id)) : -1; if (at < 1) return {}; const b = project.levelOrder[at - 1]; return comesUp(levelState(b), b); };
// the ceilings of the levels above this one, in inches over its own floor: how high a column goes that runs on past so many floors (structure.js, thru)
const upsOf = (at) => { const O = project.levelOrder || [], out = []; if (at < 0) return out; let z = 0; const H = (i) => project.compartments[O[i]]?.height || lv.levelHeightDefault(); for (let i = at + 1; i < O.length; i++) { z += H(i - 1); out.push(z + H(i) - ((project.compartments[O[i + 1]] || project.compartments[O[i]])?.slab || lv.slabDefault())); } return out; };
// the floors a column runs past are cut to its outline
const postWells = (levels, i) => levels.slice(0, i).flatMap((l, j) => { const s = l.id === project.activeLevel ? state : levelState(l.id); return Object.values(s.columns || {}).filter((c) => (c.thru || 0) >= i - j).map((c) => footOfMember(s, c.id)); });
function levelState(id) {
  const key = lvKey(id), st = lv.storeOf(project, id), b = hist.branch(st), last = b.ops[st.head - 1] || null, c = lvCache.get(key), up = gridsUnder(id), rise = Object.keys(up).length ? JSON.stringify(up) : '';
  let s;
  if (c && c.b === b.id && c.head === st.head && c.n === b.ops.length && c.last === last && c.rise === rise) s = c.s;
  else { s = hist.stateAt(st, st.head, up); lvCache.set(key, { rise, b: b.id, head: st.head, n: b.ops.length, last, s }); }
  if (id !== lv.L1) { s = { ...s, site: levelState(lv.L1).site, [UNDER]: { get up() { return lv.levelList(project).find((q) => q.id === id)?.elev || 0; }, get land() { return levelState(lv.L1); } } }; }
  // walls with no height of their own rise to the slab above: the level's floor-to-floor less the slab
  const at = project.levelOrder ? project.levelOrder.indexOf(id) : -1, over = project.compartments[project.levelOrder?.[at + 1]] || project.compartments[id];
  s.clearH = (project.compartments[id]?.height || lv.levelHeightDefault()) - (over?.slab || lv.slabDefault());
  s.overH = project.compartments[project.levelOrder?.[at + 1]] ? over.slab || lv.slabDefault() : 0;      // what a wall that runs past the floor goes on up by (walls.js, pastBy)
  s.ups = upsOf(at);
  { const k = stack ? stack.levels.findIndex((l) => l.id === id) : -1; s[ABOVE] = (k >= 0 && stack.levels[k + 1]?.fp) || null; }      // the floor over it, as it was solved last: a bent roof and the walls under it end there (carve.js)
  s[HOUSE] = { get levels() { const L = lv.levelList(project), me = L.find((q) => q.id === id)?.elev || 0; return L.filter((q) => q.id !== id).map((q) => ({ st: q.id === project.activeLevel ? state : levelState(q.id), dz: q.elev - me })); } };
  return s;
}
// the solved geometry of a level that is not being edited (cached with its state)
function levelGeo(id, lifts = []) {
  // by the height its walls have and by the lifts that cut doors here: linked levels can differ in both
  const { clearH, overH } = levelState(id), c = lvCache.get(lvKey(id)), k = `${clearH}+${overH}` + (lifts.length ? JSON.stringify(lifts.map((l) => [l.id, l.doorLine, l.stop])) : ''), m = (c.by ||= new Map());
  if (!m.has(k)) { if (m.size > 7) m.delete(m.keys().next().value); m.set(k, { A: analyze({ ...c.s, clearH, overH }, { lifts }), cut: new Map() }); } return m.get(k);
}
// the same with what comes up from the levels below cut out of its walls (through.js). The last few are kept, so pointing to and fro is quick
function levelCut(id, lifts, through) {
  const { A, cut: m } = levelGeo(id, lifts); if (!through.length) return A;
  const k = JSON.stringify(through); if (!m.has(k)) { if (m.size > 5) m.delete(m.keys().next().value); m.set(k, A.through(through)); } return m.get(k);
}
const withStates = (levels, sx = state) => levels.map((l) => ({ id: l.id, name: l.name, elev: l.elev, clear: l.height - l.over, state: l.id === project.activeLevel ? sx : levelState(l.id) }));
let stack = null;
// What a floor that is not being edited covers, kept as long as its solved walls are the same ones: an edit on Level 3 asks nothing new of Level 9
const outlines = new WeakMap();
function outlinesOf(s, geo) {
  const k = JSON.stringify([geo.roofs || 0, [...lv.openAbove(s)], s.clearH, Object.values(s.rooms || {}).filter((t) => t.open).map((t) => [t.x, t.y]), roofedOver(s)]), had = outlines.get(geo); if (had?.k === k) return had;
  const fp = lv.footprint(geo), o = { k, fp, cover: coverOf(s, geo, fp), opens: opensOf(s, geo) }; outlines.set(geo, o); return o;
}
// The whole stack: every level's elevation, height, geometry and footprint, and the slabs between them.
function levelStack() {
  const list = lv.levelList(project), cur = list.findIndex((l) => l.id === project.activeLevel);
  const levels = list.map((l) => ({ ...l, geo: null, fp: [] }));
  const lifts = liftsOf(levels.map((l) => ({ id: l.id, elev: l.elev, height: l.height, slab: l.slab, state: levelState(l.id) })));
  levels.forEach((l, i) => { l.lifts = liftsAt(lifts, i); });
  const all = withStates(levels); levels.forEach((l, i) => { l.through = comingUp(all, i); });
  for (const l of levels) { l.A = l.id === project.activeLevel ? null : levelCut(l.id, l.lifts, l.through); l.geo = l.A?.geo || null; const o = l.geo ? outlinesOf(levelState(l.id), l.geo) : null; l.own = o?.fp || []; l.cover = o?.cover || []; l.opens = o?.opens || []; const over = levels[levels.indexOf(l) + 1]; l.stairPlans = plansOf(levelState(l.id), l.height, l.over, over ? levelState(over.id) : null); }
  decked(levels, cur, stack?.levels.find((l) => l.id === project.activeLevel)?.geo); return { levels, cur: Math.max(0, cur) };      // the level being edited is solved after this: until then, its walls as they last were
}
// The floor of each level, out to the walls its railings stand in line with, on the level itself and under it (levels.js, deckOf)
function decked(levels, k = -1, geo = null) { const G = (i) => (i === k ? geo : levels[i]?.geo) || null; levels.forEach((l, i) => { l.fp = lv.deckOf(l.own, G(i), G(i - 1)); }); }
// after the active level is analysed: its own footprint, and the slabs (they depend on it)
function finishStack() {
  if (!stack) return;
  const me = stack.levels[stack.cur]; me.geo = A.geo; me.own = lv.footprint(A.geo); decked(stack.levels); me.cover = coverOf(state, A.geo, me.own); me.opens = opensOf(state, A.geo);
  me.stairPlans = (A.stairs || []).filter((p) => !p.lift);
  const sl = lv.slabsOf(stack.levels.map((l) => l.fp), wellsOf(stack.levels), stack.levels.map((l) => l.cover)); stack.slabs = sl.slabs; stack.roof = sl.roof; if (stack.levels.length === 1 && stack.roof.length) { const g = gardenWells(state); if (g.length) stack.roof = difference(stack.roof, g); }
  // a shaft that needs more height than the top storey has goes up through the roof
  { const up = (stack.levels.at(-1)?.lifts || []).filter(headOut).map((x) => [x.outline]); if (up.length && stack.roof.length) stack.roof = difference(stack.roof, lv.holesOf(up)); }
  // a room of the top level open to the sky: the roof has a hole the room's shape (a skylight, an open court)
  { const top = stack.levels[stack.levels.length - 1], ts = top && (top.id === project.activeLevel ? state : levelState(top.id)), sky = top?.geo && ts ? enclosure(top.geo, Object.values(ts.rooms || {}).filter((t) => t.sky).map((t) => [t.x, t.y])) : []; stack.sky = sky; if (sky.length && stack.roof.length) stack.roof = difference(stack.roof, sky); }
  const way = siteC.inTheWay(ui.siteGeo, stack.levels[0].fp), wk = [...way].sort().join();
  if (ui.siteGeo && wk !== (ui.siteGeo.way || '')) ui.siteGeo = { ...ui.siteGeo, way: wk, buildings: ui.siteGeo.buildings.map((b) => (!!b.way === way.has(b.id) ? b : { ...b, way: way.has(b.id) })) };
  ui.stairsDown = A.stairsIn || [];
  const below = stack.cur > 0 ? stack.levels[stack.cur - 1] : null;
  ui.under = below ? { rings: [...below.geo.plan, ...below.geo.apart.flatMap((g) => g.rings)], fp: below.fp, name: below.name } : null;
  ui.slab = stack.cur > 0 ? stack.slabs[stack.cur] : null;
  // the shapes of the other levels that stand in this one, or that this one stands on: [{ st, dz: how much higher this floor is, name }]
  ui.around = stack.levels.flatMap((l, i) => { if (i === stack.cur) return []; const s = levelState(l.id), dz = me.elev - l.elev; return bodiesOf(s).length || (i < stack.cur && Object.values(s.columns || {}).some((c) => c.thru)) ? [{ st: s, dz, name: l.name, next: i === stack.cur - 1 }] : []; });
  ui.floor = { rings: stack.slabs[stack.cur] || [], slab: me.slab };
}
// what the 3D view stacks: every level at its floor with its walls' clear height, and the slabs between them
// Play (frametool.js): what each line sags under so many times the load, and which part has reached its limit first. A drawing only; nothing of it is kept
const SAG = 25; let firstKey = '', firstIs = null;
const frameLevels = () => (stack?.levels?.length ? stack.levels.map((l, i) => (i === stack.cur ? current().s : levelState(l.id))) : [current().s]);
const curLevel = () => (stack?.levels?.length ? stack.cur : 0);
const firstOut = () => { const L = frameLevels(), k = L.map((s) => JSON.stringify([s.columns, s.beams, s.walls, s.doors, s.wins, s.clearH, s.site?.loads, Object.values(s.shapes || {}).filter((sh) => sh.slope)])).join(); if (k !== firstKey) { firstKey = k; firstIs = firstOf(L, 40, risesOf()); } return firstIs; };
function played(s, i) {
  if (!ui.play || !hasFrame(s)) return s; const w = workAll(frameLevels(), ui.play.times, risesOf())[i], f = firstOut(), gone = (id) => !!f && f.level === i && f.id === id && ui.play.times >= f.times - 1e-9;
  // how far down a line is at x: its own sag, and that of the beams its ends stand on. What has reached its limit is bent on at that place, so that it is seen
  const down = (l, x, n = 0) => { const r = w.at(l); if (!r || r.say || n > 6) return 0; const P = r.props.map((p) => { const h = p.k === 'beam' ? w.frame.of(p.id)[p.line || 0] : null; return [p.x, h ? down(h, p.at, n + 1) : 0]; }), [a, b] = [P[0], P.at(-1)], base = !a ? 0 : a === b ? a[1] : a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]); let kink = 0; if (gone(l.id)) { const c = r.checks.reduce((m, q) => (q.k !== 'sag' && (!m || q.use > m.use) ? q : m), null), m = r.checks.find((q) => q.k === 'bend')?.x ?? c?.x ?? l.L / 2, end = x < m ? (a && a[0] < m ? a[0] : l.x0) : b && b[0] > m ? b[0] : l.x1; kink = 10 * Math.max(0, Math.min(1, (x - end) / (m - end || 1))); } return base + SAG * r.W.y(Math.max(0, Math.min(r.len, x - r.s0))) + kink; };
  const how = (l) => { const r = w.at(l); return !r || r.say ? null : { y: (x) => down(l, x) }; }; how.red = gone; return { ...s, play: how };
}
function stack3d() {
  if (!stack || !stack.slabs) return null;
  // while an edit is only tried, the levels above follow it too
  const sx = current().s, all = sx !== state && stack.cur < stack.levels.length - 1 ? withStates(stack.levels, sx) : null, up = all?.map((_, i) => (i > stack.cur ? comingUp(all, i) : null)), cutOf = (l, i) => (up?.[i] ? levelCut(l.id, l.lifts, up[i]) : l.A);
  const tried = up?.some((u, i) => u && (u.length || stack.levels[i].through?.length)) ? stack.levels.map((l, i) => (up[i] ? { ...l, through: up[i] } : l)) : null, slabs = tried ? lv.slabsOf(tried.map((l) => l.fp), wellsOf(tried), tried.map((l) => l.cover)).slabs : stack.slabs;
  return { cur: stack.cur, upto: stack.cur + (elev?.floors() || 0), whole: !!ui.whole, slabs, roof: stack.roof,
    levels: stack.levels.map((l, i) => ({ id: l.id, name: l.name, fp: l.fp, elev: l.elev, height: l.height, slab: l.slab, over: l.over, clear: l.height - l.over, st: played(i === stack.cur ? sx : levelState(l.id), i), A: i === stack.cur ? null : cutOf(l, i), stairs: l.stairPlans || [], lifts: (l.lifts || []).filter((x) => x.from === i) })) };
}
// Simulate (stand.js says what nothing carries, fall.js puts it in time): the whole building with what stands and what comes down apart. A look only: nothing of it is kept, and an edit starts it again
let simIs = null, simN = 0;
function simNow() {
  const L = frameLevels(), key = JSON.stringify([L, ui.sim?.reach, project.activeLevel, stack?.levels.map((l) => [l.elev, l.height, l.over])]); if (simIs?.key === key) return simIs; const list = stack.levels, n = list.length, over = list.map((_, i) => (i < n - 1 ? stack.slabs[i + 1] : stack.roof)), t0 = performance.now(), R = standUp(L, over, { rise: risesOf(), reach: ui.sim?.reach || null }), plan = fallPlan(R, list), any = R.faults.length > 0; simIs = { key, id: ++simN, R, plan, any, list, over, t0: null, offers: new Map(), ms: 0 };
  if (any) { const halves = L.map((s, i) => parted(s, R.levels[i], frameOf(s))), solve = (s, l, i) => analyze({ ...s, clearH: l.height - l.over }, i === stack.cur ? aopts() : { lifts: l.lifts }); simIs.parts = halves.map((h, i) => { const l = list[i], r = R.levels[i], bare = !h.fall || !(Object.keys(h.fall.walls).length || Object.keys(h.fall.furn).length); return { stand: h.stand, A: h.fall ? solve(h.stand, l, i) : i === stack.cur ? A : l.A, fall: { i, elev: l.elev, height: l.height, over: l.over, clear: l.height - l.over, hang: r.hang, st: h.fall, A: bare ? null : solve(h.fall, l, i), own: (id) => (r.members.some((m) => m.id === id && !/stood on a floor that fell/.test(m.why)) ? (L[i].columns?.[id] ? 'column' : 'beam') : r.shapes.some((q) => q.id === id && q.roof) ? 'roof' : null) } }; }); }
  simIs.ms = performance.now() - t0; return simIs;
}
const simTime = () => (!simIs ? 0 : ui.sim?.still != null ? ui.sim.still : ui.sim?.calm ? simIs.plan.end : simIs.t0 == null ? 0 : (performance.now() - simIs.t0) / 1000);      // it runs from the first picture on, not from the click
function show3() {
  v3d.night?.(ui.lights?.night && !filming ? (f, id) => lights.dimOf(f, id ?? project.activeLevel) : null);
  if (!ui.sim || !stack?.slabs) return v3d.show(played(current().s, curLevel()), current().A, ui.cut || !!filming?.open, new Set(filming ? [] : ui.changed ? (changedHere()?.L || []).filter((c) => c.to).map((c) => c.id) : ui.selSet), ui.siteGeo, stack3d());
  const Q = simNow(), ST = stack3d(), F = { any: Q.any, plan: Q.plan, now: (only) => { if (!only && Q.t0 == null) Q.t0 = performance.now(); return simTime(); }, lit: () => ui.sim?.at ?? 0, levels: Q.parts?.map((p) => p.fall), faultOf: (i, k) => Math.max(0, Q.R.faults.findIndex((f) => f.level === i && (typeof k === 'number' ? f.n === k : f.id === k || f.by?.includes(k)))), moved: () => studio?.tray?.live?.() }; ST.whole = true; ST.fall = F;
  if (Q.any) { ST.levels = ST.levels.map((l, i) => ({ ...l, st: Q.parts[i].stand, A: i === ST.cur ? null : Q.parts[i].A })); ST.slabs = ST.slabs.map((r, i) => (i ? without(r, Q.R.levels[i - 1].patches) : r)); ST.roof = without(ST.roof, Q.R.levels.at(-1).patches); }
  v3d.show(Q.any ? Q.parts[ST.cur].stand : state, Q.any ? Q.parts[ST.cur].A : A, false, new Set(), ui.siteGeo, ST);
}
// what to put under a floor that falls, worked out when it is asked for
function simOffer(n) { const Q = simNow(), f = Q.R.faults[n]; if (!f) return null; if (!Q.offers.has(n)) Q.offers.set(n, f.kind === 'floor' || f.kind === 'roof' ? offerFor(Q.R, f, FIRST(), { apply: (s, op) => { const c = cloneState(s); c.clearH = s.clearH; applyOp(c, stamp(op)); return c; }, id: rid, inMat }) : null); return Q.offers.get(n); }
const simApi = {
  get on() { return !!ui.sim; }, get now() { return ui.sim ? simNow() : null; }, time: simTime, get done() { return !!ui.sim && simTime() >= simNow().plan.end - 1e-9 && (simNow().any ? simIs.t0 != null || ui.sim.calm || ui.sim.still != null : true); }, get at() { return ui.sim?.at || 0; },
  start(o = {}) { ui.sim = { reach: null, at: 0, still: null, calm: matchMedia('(prefers-reduced-motion: reduce)').matches, ...o }; simIs = null; if (preview) preview = null; ui.play = null; ui.selSet.clear(); renderAll(); if (v3d && !v3d.whole()) v3d.frame(); }, stop() { if (!ui.sim) return; ui.sim = null; simIs = null; renderAll(); },
  again() { if (!simIs) return; ui.sim.still = null; ui.sim.calm = false; simIs.t0 = null; soon(true); }, still(t) { ui.sim.still = t; soon(); }, look(n) { ui.sim.at = n; soon(true); }, reach(v) { ui.sim.reach = v; ui.sim.at = 0; soon(); }, offer: simOffer,
  levelName: (i) => lv.levelList(project)[i]?.name || '', many: () => (stack?.levels?.length || 1) > 1,
  take(n) { const f = simNow().R.faults[n], q = simOffer(n); if (!q) return false; const id = lv.levelList(project)[f.level].id, beams = `${q.beams} beam${q.beams > 1 ? 's' : ''}`, cols = q.columns ? ` and ${q.columns} column${q.columns > 1 ? 's' : ''}` : ''; if (id !== project.activeLevel) switchLevel(id); return commit({ t: 'batch', ops: q.ops, label: q.larger ? `Made ${beams} larger${q.columns ? `, with ${cols.slice(5)}` : ''}` : `Put ${beams}${cols} under the ${f.kind}` }); },
};
// What the drawings on the sheet are made from (built.js): this level, or all of them, each on its slab. Kept until something changes
const models = new WeakMap(), treeIn = (st) => (p) => (isGrown(p.f) ? treeSolids(p, st) : null);
// what stands over and under each level: for the trees and for soft edges (standing.js)
siteIs(() => (ui.siteGeo?.others.length ? { ...ui.siteGeo, parcels: [...ui.siteGeo.parcels, ...ui.siteGeo.others] } : ui.siteGeo || null));
stackIs(() => { if (!stack?.slabs) return null; const now = current(); return { cur: stack.cur, slabs: stack.slabs, roof: stack.roof, levels: stack.levels.map((l, i) => { const st = i === stack.cur ? now.s : levelState(l.id); return { st, elev: l.elev, height: l.height, clear: l.height - l.over, slab: l.slab, geo: i === stack.cur ? now.A?.geo : l.geo || l.A?.geo, stairs: i === stack.cur ? now.A?.stairs : l.stairPlans, furn: st.furn }; }) }; });
// a level's walls and what is in them, and those of its dormers, each fitted to its roof
const partsAll = (st, LA, o) => { const q = partsOf(LA, { ...o, carve: carving(st, LA.geo, o.clearIn) }); if (!q) return null; for (const u of upOf(st)) { if (u.hide) continue; const K = carving(st, u.geo, null), p = partsOf({ geo: u.geo }, { base: o.base, furn: false, carve: K && { ...K, bodies: [] } }); if (!p) return null; q.push(...p); } return q; };
ui.model = (LA) => {
  const sx = current().s; if (!BUILT || !LA?.geo || (!LA.geo.walls.size && !bodiesOf(sx).length)) return null; const all = !!ui.secAll && !!stack?.slabs, key = `${all}`, by = models.get(LA) || models.set(LA, new Map()).get(LA), ids = stack?.slabs || null; const had = by.get(key); if (had && had.slabs === ids) return had;
  const parts = []; let whole = true; if (!stack?.slabs) { const q = partsAll(sx, { ...LA, ground: true }, { clearIn: sx.clearH ?? null, tree: treeIn(sx), more: bedPieces(sx) }); if (!q) return null; parts.push(...q); }
  else { const S = stack3d(), n = S.levels.length, floor = all ? 0 : S.levels[S.cur].elev; S.levels.forEach((l, i) => { if (!all && i !== S.cur) return; const L_ = i === S.cur ? LA : l.A; if (!L_) return; const D_ = lowered(S.slabs[i] || [], L_.geo), slab = [[D_.rings, -l.slab, 0, 'slab'], ...D_.lows.map((q) => [q.rings, q.z0, q.z1])], foot = i ? null : footOfHouse(l.st, D_.rings, l.slab); if (foot != null) slab.push([D_.rings, foot, -l.slab, 'base']); if (i === n - 1) slab.push([S.roof || [], l.clear, l.height, 'roof']); else if (!all) slab.push([S.slabs[i + 1] || [], l.clear, l.height]); const q = partsAll(l.st, { ...L_, ...(i === S.cur ? {} : { stairs: l.stairs, stairsIn: S.levels[i - 1]?.stairs || [] }), ground: i === 0, lifts: l.lifts, liftTop: all ? null : l.height }, { base: l.elev - floor, clearIn: l.clear, slab: slab.filter((q) => q[0].length && q[2] > q[1]), tree: treeIn(l.st), more: bedPieces(l.st) }); if (!q) { whole = false; return; } parts.push(...q); }); }
  if (!parts.length || !whole) return null; const box = parts.reduce((b, p) => p.mesh.v.reduce((q, [x, y]) => [Math.min(q[0], x), Math.min(q[1], y), Math.max(q[2], x), Math.max(q[3], y)], b), [Infinity, Infinity, -Infinity, -Infinity]), m = { parts, box, slabs: ids, tall: Math.max(...parts.map((p) => p.mesh.v.reduce((a, v) => Math.max(a, v[2]), 0))) }; by.set(key, m); return m;
};
function switchLevel(id) {
  if (id === project.activeLevel) return;
  cancelDrag(); if (chain) endChain(); if (ui.room) roomDrop();
  project.activeLevel = id; ui.selSet.clear(); preview = null; forks = [];
  recompute(); renderLevels();
}
// a step about the building, put on the floor one stands on: undo there takes it back
const onLevel = (at, op) => hist.commit(lv.storeOf(project, at), stamp(op));
function addLevelAbove() {
  const list = lv.levelList(project), top = list[list.length - 1];
  const was = project.activeLevel, s = levelState(top.id), a = top.id === project.activeLevel ? A : analyze(s);
  const r = lv.outsideWallOps(s, a, top.height), id = lv.addLevel(project, r.ops, r.ops.length ? `Copied the outside walls of ${top.name}` : 'New level');
  // the roof goes up with it, on the copies of its walls (roofup.js). The step then lies on the level the roof was on, so that one undo takes back both
  const t = levelState(id), roof = r.ops.length ? roofUp(s, t, r.map, lv.footprint(analyze(t).geo)) : null, st = lv.storeOf(project, id), b = hist.branch(st); if (roof) { b.ops[0] = { ...b.ops[0], ops: [...b.ops[0].ops, ...roof.up] }; lvCache.clear(); }
  const from = roof ? top.id : was; onLevel(from, lv.addedStep(project, [id], from, true, `Added ${lv.activeLevel(project).name}${roof ? ', and the roof went up on it' : ''}`, roof?.down));
  ui.selSet.clear(); preview = null;
  recompute(); renderLevels();
  toast(r.ops.length ? `${lv.activeLevel(project).name}: ${r.walls} ${r.all ? '' : 'outside '}wall${r.walls === 1 ? '' : 's'} copied from ${top.name}, with their windows${roof ? `. The roof${roof.n > 1 ? 's' : ''} went up on top${roof.stay ? `; ${roof.stay > 1 ? 'those' : 'the one'} over a part it does not cover stay${roof.stay > 1 ? '' : 's'}` : ''}` : ''}` : `${lv.activeLevel(project).name} added`);
}
function renderLevels() {
  const el = $('levels'); if (!el) return;
  const list = lv.levelList(project);
  el.innerHTML = `<button class="lvAdd" id="lvAdd" title="Add a level above (copies the outside walls of the top level)" aria-label="Add a level above"><svg viewBox="0 0 20 20"><path d="M10 4v12M4 10h12"/></svg></button>` +
    [...list].reverse().map((l) => `<button class="lv ${l.id === project.activeLevel ? 'on' : ''}${lv.twinsOf(project, l.id).length > 1 && lv.sourceOf(project, l.id) === lv.sourceOf(project, project.activeLevel) ? ' twin' : ''}" data-level="${l.id}" title="${esc(l.name)} · floor at ${ftIn(l.elev)} · ${ftIn(l.height)} floor to floor"><b>${String(l.index + 1).padStart(2, '0')}</b><span>${esc(l.name)}</span></button>`).join('');
  el.querySelectorAll('[data-level]').forEach((b) => (b.onclick = () => switchLevel(b.dataset.level)));
  $('lvAdd').onclick = addLevelAbove; if (state && A) studio?.sync();
}
// square feet of a floor slab, less what the level's cuts take out of its top
function slabSF(s, rings, thick) { const cut = slabParts(s, rings, -thick, 0, 'slab'); if (!cut) return lv.slabArea(rings) / 4; return cut.reduce((a, m) => a + m.t.reduce((q, [i, j, k]) => { const [A_, B, C] = [m.v[i], m.v[j], m.v[k]]; return A_[2] > -1e-3 && B[2] > -1e-3 && C[2] > -1e-3 ? q + ((B[0] - A_[0]) * (C[1] - A_[1]) - (B[1] - A_[1]) * (C[0] - A_[0])) / 288 : q; }, 0), 0); }
function levelPanel() {
  const l = lv.activeLevel(project), list = lv.levelList(project), sl = stack?.slabs?.[stack.cur], clear = l.height - l.over;
  return `<h3>${esc(l.name)}<span class="muted"> · ${list.length} level${list.length > 1 ? 's' : ''}</span></h3>
    <div class="props">
      <label>Name<input id="lvName" type="text" value="${esc(l.name)}"></label>
      <label>Floor to floor<input id="lvH" data-len="ft" type="text" value="${fmtIn(l.height)}"></label>
      <label title="How thick this level's own floor is. The walls of the level below stop under it.">Slab<input id="lvS" data-len="ft" type="text" value="${fmtIn(l.slab)}"></label>${l.index ? '' : `
      <label title="How far the ground outside lies below this floor">Ground below<input id="lvG" data-len="ft" type="text" value="${fmtIn(-levelOfGround(state))}"></label>`}
    </div>${list.some((x) => x.slab !== l.slab) ? `<div class="row">${btn('lvSAll', `${fmtIn(l.slab)} slab on every level`)}</div>` : ''}
    <ul class="rooms"><li><span>Floor at</span><b>${ftIn(l.elev)}</b></li><li><span>Walls rise to the slab above</span><b>${ftIn(clear)}</b></li>
    ${sl && sl.length ? `<li><span>${l.index ? 'Floor slab' : 'Ground slab'} (follows the walls)</span><b>${Math.round(slabSF(state, sl, l.slab))} SF</b></li>` : ''}</ul>
    ${twinNote(l)}<div class="row">${btn('lvUp', 'Add level above', 'Copies the outside walls (and their windows) of the top level')}${l.index ? btn('lvDel', 'Delete level') : ''}</div>
    <div class="row rep"><span class="lab">Repeat this floor</span><input id="repN" type="number" min="1" max="60" step="1" value="${ui.repN || 1}" aria-label="How many times"><select id="repL" aria-label="Linked or separate"><option value="1">linked</option><option value="" ${ui.repSep ? 'selected' : ''}>separate</option></select>${btn('repGo', 'Repeat', 'Everything on this floor, straight above it. Linked: one floor shown many times, so an edit on any of them changes them all. Separate: each is its own.')}</div>
    <p class="hint">Each level is its own compartment: its own walls, furniture, undo and branches. The slab under a level covers both its walls and the ones below, out to their outside faces, so it follows every change on either level.</p>`;
}
function twinNote(l) {
  const n = lv.twinsOf(project, l.id).length; if (n < 2) return '';
  return `<p class="note">The same floor on ${n} levels: an edit here changes all ${n}.</p><div class="row">${btn('lvOwn', 'Make this level its own', 'It keeps a copy; the others stay linked')}</div>`;
}
// one step in the open level's history, so undo takes back this and not the drawing edit before it
// Deleting a level is a step on the level you land on, holding the whole level: undo puts it back, redo deletes it again
function dropLevel(l) {
  const on = levelState(l.id), roof = Object.values(on.shapes || {}).some((sh) => !sh.cut && sh.as === 'roof') || Object.keys(on.roofs || {}).length > 0, back = lv.levelBack(project, l.id); if (!lv.removeLevel(project, l.id)) return; lvCache.clear(); ui.selSet.clear();
  commit({ t: 'dropLevel', id: l.id, back, label: `Deleted ${l.name}` }); renderLevels(); toast(`${l.name} deleted${roof ? ', with the roof on it. Undo brings both back' : '. Undo brings it back'}`);
}
// The walls of a level get higher or lower with it: the roofs that rest on them go along
const restsOn = (sh) => sh.slope?.on || (bentRoof(sh) && sh.bend?.on) || null;
function seated(change) {
  const seats = Object.values(state.shapes || {}).filter((sh) => sh.at && !standsOn(sh) && restsOn(sh)?.some((w) => state.walls[w])).map((sh) => { const z = () => Math.max(...restsOn(sh).filter((w) => state.walls[w]).map((w) => topOf(state, state.walls[w]))); return [sh.id, z, z()]; }), s0 = cloneState(state);
  change(); const up = seats.map(([id, z, was]) => [state.shapes?.[id], z() - was]).filter(([sh]) => sh).flatMap(([sh, d]) => { const slope = sh.slope && restarted(s0, state, sh), set = { ...(Math.abs(d) > 0.01 ? { at: { ...sh.at, o: [sh.at.o[0], sh.at.o[1], sh.at.o[2] + d] } } : {}), ...(slope ? { slope } : {}) }; return Object.keys(set).length ? [{ t: 'setShape', id: sh.id, set }] : []; }); if (up.length) commit({ t: 'batch', ops: up, label: 'The roof went with its walls' });
}
function changeLevel(change, label) { const op = lv.levelStep(project, change, label); if (op) commit(op); return op; }
function repeatFloor(n, linked) {
  const l = lv.activeLevel(project); if (!Object.keys(state.walls).length && !Object.keys(state.shapes || {}).length) return toast('Draw this floor first'); const ids = lv.repeatLevel(project, l.id, n, linked); onLevel(l.id, lv.addedStep(project, ids, l.id, false, `Repeated ${l.name}${n > 1 ? ` ${n} times` : ''}`)); recompute(); renderLevels(); toast(`${l.name} repeated ${n} time${n > 1 ? 's' : ''}${linked ? ': edit one and all of them change' : ', each its own'}`);
}
function ownFloor() { const l = lv.activeLevel(project), op = lv.ownStep(project, l.id, `${l.name} is now its own floor`); if (op) onLevel(l.id, op); lvCache.clear(); recompute(); renderLevels(); toast(`${l.name} is now its own floor`); }
function wireLevelPanel() {
  $('repN').onchange = () => { ui.repN = Math.max(1, Math.min(60, Math.round(+$('repN').value) || 1)); $('repN').value = ui.repN; };
  $('repN').onkeydown = (e) => e.stopPropagation(); $('repL').onchange = () => { ui.repSep = !$('repL').value; };
  $('repGo').onclick = () => repeatFloor(Math.max(1, Math.min(60, Math.round(+$('repN').value) || 1)), !!$('repL').value);
  if ($('lvOwn')) $('lvOwn').onclick = ownFloor;
  const l = lv.activeLevel(project);
  num2($('lvName'), (v) => { if (changeLevel(() => lv.renameLevel(project, l.id, v), 'Renamed a level')) renderLevels(); });
  num2($('lvH'), (v) => { const i = lenIn(v); if (i == null || i < lv.MIN_H || i > lv.MAX_H) return toast(`Type a height between ${lv.MIN_H / 12} and ${lv.MAX_H / 12} ft, like 10' or 9'6`); seated(() => changeLevel(() => lv.setLevelHeight(project, l.id, i), `${l.name}: ${ftIn(Math.round(i))} floor to floor`)); renderLevels(); toast(`${l.name}: ${ftIn(Math.round(i))} floor to floor`); });
  const slab = (ids, i) => { const L_ = lv.levelList(project), tight = L_.find((x, k) => x.height - (ids.includes(L_[k + 1]?.id || x.id) ? i : x.over) < 72); if (tight) return toast(`${fmtIn(i)} leaves under 6 ft of wall on ${tight.name}`); seated(() => changeLevel(() => lv.setLevelSlab(project, ids, i), ids.length > 1 ? `Slabs ${fmtIn(i)} thick` : `${l.name}: slab ${fmtIn(i)} thick`)); renderLevels(); toast(ids.length > 1 ? `Slabs ${fmtIn(i)} thick on every level` : `${l.name}: slab ${fmtIn(i)} thick`); };
  if ($('lvG')) num2($('lvG'), (v) => { const i = lenIn(v); if (i == null || i < 0 || i > 240) return toast('Type how far the ground lies below this floor, 0 to 20 ft'); commit({ t: 'setSite', set: { ground: i ? -i : undefined }, label: `Ground ${fmtIn(i)} below the floor` }); });
  num2($('lvS'), (v) => { const i = lenIn(v); if (i == null || i < lv.MIN_SLAB || i > lv.MAX_SLAB) return toast('Type a slab thickness between 2 in and 10 ft, like 8" or 19.75"'); slab([l.id], i); });
  if ($('lvSAll')) $('lvSAll').onclick = () => slab(lv.levelList(project).map((x) => x.id), l.slab);
  $('lvUp').onclick = addLevelAbove;
  if ($('lvDel')) $('lvDel').onclick = () => { if (!confirm(`Delete ${l.name} and everything drawn on it? Undo brings it back.`)) return; dropLevel(l); };
}

// ---------- construction axes (axes.js): a preference, never geometry ----------
// ui.cs: the axes in force (resolved from the stored reference every time, so they follow the lot line or the wall)
// ui.ctxLines: the site's lot and parcel lines as read-only lines for snapping; ui.refLines: lines the pointer rested on
let ctxLinesFor = null;
function refreshAxes() {
  ui.cs = ax.resolve(ax.axesPref(project), { G: ui.siteGeo, state, north: state?.site?.north || 0 });
  if (ctxLinesFor !== ui.siteGeo) {
    ctxLinesFor = ui.siteGeo; ui.refLines = [];
    const G = ui.siteGeo, L = [];
    const edges = (P, id, kind) => { const curve = siteC.curveFacets(P); P.forEach((a, i) => L.push({ id: `${id}:${i}`, kind, P: [a, P[(i + 1) % P.length]], ...(curve[i] ? { curve: true } : {}) })); };
    if (G?.lot) edges(G.lot.P, 'lot', 'lot');
    for (const [k, r] of (G?.build?.rings || []).entries()) edges(r, `setback:${k}`, 'setback');
    for (const o of G?.others || []) { edges(o.P, `lot:${o.id}`, 'lot'); for (const [k, r] of (o.build.rings || []).entries()) edges(r, `setback:${o.id}:${k}`, 'setback'); }
    for (const pc of G?.parcels || []) edges(pc.P, `pc:${pc.id}`, 'parcel');
    ui.ctxLines = L.filter((l) => Math.hypot(l.P[1][0] - l.P[0][0], l.P[1][1] - l.P[0][1]) > 0.2);
    ui.lotLines = ui.ctxLines.filter((l) => l.kind === 'lot' || l.kind === 'setback');
  }
}
function setAxes(patch, label) {
  const P = ax.axesPref(project); Object.assign(P, patch);
  refreshAxes(); hist.save(project); renderAxes(); paint();
  if (label) toast(label);
}
// picking the axes on the plan: a line (lot, parcel or wall), or two points (with all the usual snapping)
const axTol = () => 12 / view.scale * (lastPointerType === 'touch' ? 1.8 : 1);
function axesHover(p) {
  if (ui.axesPick === 'edge') { ui.axesHover = ax.nearestEdge([p.x, p.y], ax.edgesOf(ui.siteGeo, state), axTol()); cv.style.cursor = ui.axesHover ? 'pointer' : 'crosshair'; }
  else { ui.snap = snapPoint(p, ui.axesPts?.[0] || null); cv.style.cursor = 'crosshair'; }
  paint();
}
function axesClick(p) {
  if (ui.axesPick === 'edge') {
    const e = ax.nearestEdge([p.x, p.y], ax.edgesOf(ui.siteGeo, state), axTol());
    if (!e) { toast('Click a lot line, a parcel line or a straight wall'); return; }
    ui.axesPick = null; ui.axesHover = null;
    const a = Math.atan2(e.b[1] - e.a[1], e.b[0] - e.a[0]);
    setAxes({ mode: e.kind === 'wall' ? 'building' : 'site', ref: { kind: e.kind, id: e.id, i: e.i }, a, o: e.a });
    toast(`Axes along ${e.kind === 'lot' ? 'the lot line' : e.kind === 'parcel' ? 'a parcel line' : 'the wall'}: ${ax.readAngle(ui.cs)}°. The plan did not move.`);
    return;
  }
  const sn = snapPoint(p, ui.axesPts?.[0] || null), q = [sn.x, sn.y];
  if (!ui.axesPts?.length) { ui.axesPts = [q]; toast('Now click the second point: the x axis runs from the first to it'); paint(); return; }
  const o = ui.axesPts[0]; if (Math.hypot(q[0] - o[0], q[1] - o[1]) < 1e-6) return;
  ui.axesPick = null; ui.axesPts = null; ui.snap = null;
  setAxes({ mode: 'custom', ref: null, a: Math.atan2(q[1] - o[1], q[0] - o[0]), o });
  toast(`Custom axes: ${ax.readAngle(ui.cs)}°. The plan did not move.`);
}
function longestLotEdge() {
  const P = ui.siteGeo?.lot?.P; if (!P) return null;
  let bi = 0, bl = -1; P.forEach((a, i) => { const b = P[(i + 1) % P.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l > bl) { bl = l; bi = i; } });
  return { kind: 'lot', id: ui.siteGeo.lot.id, i: bi };
}
function chooseMode(mode) {
  ui.axesPick = null; ui.axesPts = null;
  if (mode === 'site') {
    const ref = ax.axesPref(project).ref?.kind === 'lot' || ax.axesPref(project).ref?.kind === 'parcel' ? ax.axesPref(project).ref : longestLotEdge();
    if (!ref) { toast('There is no lot line yet: find a site first, or pick any line'); return; }
    return setAxes({ mode, ref }, 'Axes along the lot line (the longest unless you pick another): the plan did not move');
  }
  if (mode === 'building') return setAxes({ mode, ref: null }, Object.values(state.walls).some((w) => !isCurved(w)) ? 'Axes along the main direction of the walls' : 'No straight walls yet: the axes stay where they were');
  if (mode === 'custom') { const cs = ui.cs; return setAxes({ mode, ref: null, a: cs.a, o: cs.o }, 'Custom axes: type an angle, or pick two points'); }
  setAxes({ mode, ref: null });
}
function toggleAxesPanel(on) { const el = $('axesPop'); el.hidden = on == null ? !el.hidden : !on; $('bAxes').classList.toggle('on', !el.hidden); if (!el.hidden) renderAxes(); }
function renderAxes() {
  const el = $('axesPop'); if (!el || el.hidden) { $('bAxes')?.classList.toggle('on', false); return; }
  const P = ax.axesPref(project), cs = ui.cs;
  el.innerHTML = `<div class="ax-h"><b>Construction axes</b><span class="mut">${esc(cs.name)} · ${ax.readAngle(cs)}°${cs.stale ? ' · its line is gone' : ''}</span></div>
    <div class="ax-modes">${ax.MODES.map((m) => `<button data-ax="${m.id}" class="${P.mode === m.id ? 'on' : ''}" title="${esc(m.hint)}">${m.label}</button>`).join('')}</div>
    <div class="ax-row"><button id="axPick" class="${ui.axesPick === 'edge' ? 'on' : ''}">${ui.axesPick === 'edge' ? 'Click a line…' : 'Pick a line'}</button><button id="axPts" class="${ui.axesPick === 'points' ? 'on' : ''}">${ui.axesPick === 'points' ? (ui.axesPts?.length ? 'Second point…' : 'First point…') : 'Two points'}</button></div>
    <label class="ax-row">Angle<input id="axAngle" type="text" value="${ax.readAngle(cs)}" ${P.mode === 'free' ? 'disabled' : ''} aria-label="Axes angle in degrees, anticlockwise from plan east"><em>°</em></label>
    <label class="ax-row">Angle step<select id="axStep">${ax.STEPS.map((x) => `<option value="${x}" ${+P.step === x ? 'selected' : ''}>${x}°</option>`).join('')}</select></label>
    <label class="ax-row ax-chk"><input id="axSnap" type="checkbox" ${P.snap !== false ? 'checked' : ''} ${P.mode === 'free' ? 'disabled' : ''}> Angle snapping <small>(hold Alt to draw free for a moment)</small></label>
    <p class="mut">The axes turn the grid, the wall tool's angles, the guides, typed angles (12'<30), the rotate grip and the arrow keys. They never move the plan, the site or north. Lot lines snap in every mode.</p>`;
  el.querySelectorAll('[data-ax]').forEach((b) => b.onclick = () => chooseMode(b.dataset.ax));
  $('axPick').onclick = () => { ui.axesPick = ui.axesPick === 'edge' ? null : 'edge'; ui.axesPts = null; ui.axesHover = null; setTool('select'); renderAxes(); paint(); };
  $('axPts').onclick = () => { ui.axesPick = ui.axesPick === 'points' ? null : 'points'; ui.axesPts = null; setTool('select'); renderAxes(); paint(); };
  const ang = $('axAngle');
  ang.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') ang.blur(); };
  ang.onchange = () => { const d = parseFloat(ang.value); if (!isFinite(d)) { renderAxes(); return; } setAxes({ mode: 'custom', ref: null, a: (-d * Math.PI) / 180, o: ui.cs.o }, `Axes at ${d}° exactly: the plan did not move`); };
  $('axStep').onchange = (e) => setAxes({ step: +e.target.value });
  $('axSnap').onchange = (e) => setAxes({ snap: e.target.checked });
}

// the lines whose directions take part in parallel / perpendicular: the lot's own lines and the ones rested on
const lineDirs = () => (ui.ctxLines || []).filter((l) => l.kind === 'lot' && !l.curve).concat(ui.refLines || []);

// ---------- the site compartment ----------
// Where the sun is comes from the looked-up site (its own lat/lon and time zone); which way the unit faces stays the unit's north.
function siteAt() {
  const d = siteSt.data; if (!d) return null;
  return { lat: d.origin.lat, lon: d.origin.lon, place: d.lot?.address || d.query.matched, ...(d.origin.tz ? { tz: d.origin.tz } : {}) };
}
function refreshSite(place) {
  siteSt = siteC.siteState(project);
  const pl = place || siteSt.place, north = state?.site?.north || 0;
  const key = siteSt.data ? `${siteSt.data.query.at}|${pl.x},${pl.y}|${north}|${state.shell.w},${state.shell.h}|${siteSt.data.lot?.id}|${JSON.stringify([siteSt.setbacks, siteSt.others.map((o) => [o.lot.id, o.setbacks])])}` : '';
  if (key !== siteKey) { siteKey = key; ui.siteGeo = siteSt.data ? siteC.siteGeometry(siteSt.data, state.shell, pl, north, siteSt.setbacks, siteSt.others) : null; if (ui.siteGeo) ui.siteGeo.key = key; }
  ui.siteData = siteSt.data;
}
async function findSite(q, src = null, { quiet = false } = {}) {
  q = (q || '').trim(); if (!q) return;
  ui.siteBusy = q; ui.siteErr = null; ui.sitePick = false; renderPanel();
  const msg = $('startMsg'), btn = $('startGo');
  if (msg) { msg.textContent = 'Looking up the lot, the buildings around it and the streets. This can take up to half a minute.'; btn.disabled = true; }
  try {
    const d = await siteC.lookupSite(q, null, src);
    siteC.siteCommit(project, { t: 'loadSite', data: d, label: `Site: ${d.lot ? (d.lot.address || d.lot.id) : d.query.matched}` });
    ui.siteBusy = null; ui.hover = null; ui.siteHover = null; recompute(); fitSite(); if (d.lot) { lotPicked(true); renderAll(); } paint();
    toast(d.lot ? `Lot ${d.lot.id} loaded with ${d.summary.buildings} buildings around it` : `Loaded the surroundings of ${d.query.matched}`);
  } catch (err) { ui.siteBusy = null; ui.siteErr = err.message; renderPanel(); studio?.lost(err.message); if (msg) { msg.textContent = err.message; btn.disabled = false; } if (quiet) throw err; }
}
// the lot picker: a map of the lots, vacant land and where parcel data exists; picking a lot loads it as the site
function openMap(then = null) {
  const o = siteSt.data?.origin;
  openLotMap({
    at: o && o.lat != null ? { lat: o.lat, lon: o.lon } : null,
    onPick: typeof then === 'function' ? then : (pick) => pick.kind === 'parcel' ? findSite(pick.id, pick.src, { quiet: true }) : findSite(`${pick.lat.toFixed(6)}, ${pick.lon.toFixed(6)}`, null, { quiet: true }),
  });
}
function siteOp(op) { siteC.siteCommit(project, { ...op, after: whereIn() }); recompute(); }
const whereIn = () => `${project.activeLevel}:${L().head}`;      // how far the plan was drawn: undo takes back what was done last, on the lot or in the plan
// ---------- your lot, and its setbacks: pick Setback, choose a distance, click a side. Or pull a side in by hand ----------
function lotPicked(on) { if (!on && ui.setback) ui.setback = null; if (!on) ui.addLot = null; ui.lotOn = !!(on && ui.siteGeo?.lot); }
function setbackMode(on = true) {
  if (on && !ui.siteGeo?.lot) return toast('Find your lot first: a setback is measured from its sides'); if (on && ui.in3d) toggle3D();
  if (on) { setTool('select'); selectIds([]); ui.roomPt = null; ui.sitePick = ui.siteMove = false; ui.lotOn = true; ui.setback = { inches: ui.setbackLast ?? 60, hot: -1 }; } else ui.setback = null; ui.hover = null; renderAll();
}
const setbackBy = (inches) => { ui.setbackLast = inches; if (ui.setback) ui.setback.inches = inches; renderAll(); };
const sideSaid = (d) => (d ? `Setback ${fmtIn(d)}` : 'Took a setback off');
function setSide(i, d) { const s = ui.siteGeo.build.sides[i]; if (s && s.d !== d) siteOp({ t: 'setbacks', lot: siteSt.data.lot.id, d: siteC.withSide(siteSt.setbacks, s, d), label: sideSaid(d) }); }
const hotSide = (p) => { const q = siteC.sideAt(ui.siteGeo.build, [p.x, p.y]); return q && (q.far * view.scale < 60 || siteC.inRing([p.x, p.y], ui.siteGeo.lot.P)) ? q : null; };
// a side being pulled: 6 in steps, 1 in with Shift, and never past the other side of the lot
function pullSide(d, p, fine) {
  const was = ui.siteGeo.build.sides[d.i], step = fine ? 1 : 6, inches = Math.max(0, Math.min(2400, Math.round((d.d0 + siteC.deepIn(was, [p.x, p.y]) - d.at0) / step) * step)); if (inches === d.d) return; d.d = inches;
  siteKey = null; ui.siteGeo = siteC.siteGeometry(siteSt.data, state.shell, siteSt.place, state?.site?.north || 0, siteC.withSide(siteSt.setbacks, was, inches), siteSt.others); ui.hover = { x: p.x, y: p.y, text: inches ? fmtIn(inches) : 'no setback' }; paint();
}
const clearOfSizes = (P) => { const m = 40 / view.scale, X = P.map((p) => p[0]), Y = P.map((p) => p[1]), x0 = Math.min(...X) - m, x1 = Math.max(...X) + m, y0 = Math.min(...Y) - m, y1 = Math.max(...Y) + m; return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]; };      // the card stands off the lot's dimensions too
const lastSite = (k) => { const c = siteC.compartments(project).site; const op = c.ops[c.head - (k ? 0 : 1)]; return ['setbacks', 'addLot', 'useLot', 'dropLot'].includes(op?.t) && (op.after ? op.after === whereIn() : !L().head); };
// ---------- several lots of yours in one drawing: one is worked on, the others are faint. A click goes to another ----------
const otherLot = (p) => ui.siteGeo?.others.find((l) => siteC.inRing([p.x, p.y], l.P)) || null, lotSaid = (l) => (l.address || `Lot ${l.id}`).split(',')[0];
function useLot(l) { selectIds([]); ui.roomPt = null; ui.hover = null; ui.lotHover = null; siteOp({ t: 'useLot', id: l.id, label: `Works on ${lotSaid(l)}` }); lotPicked(true); renderAll(); if (ui.near && studio && !ui.in3d) studio.fly(api.fitted(studio.inset())); }
function putLot(lot) {
  if (lot.id === siteSt.data.lot?.id) return toast('That is the lot you are on'); const was = siteSt.others.find((o) => o.lot.id === lot.id); if (was) { useLot(was.lot); return toast('That lot was here already'); }
  const over = [siteSt.data.lot, ...siteSt.others.map((o) => o.lot)].find((l) => l && siteC.lotsOverlap(l.outline, lot.outline)); if (over) return toast(`${lotSaid(lot)} lies over ${lotSaid(over)}. It is probably a street or a common area, so it was not added`);
  siteOp({ t: 'addLot', lot, label: `Added ${lotSaid(lot)}` }); lotPicked(true); ui.addLot = true; ui.near = false; fitSite(true); renderAll(); toast(`Added ${lotSaid(lot)}`);
}
async function addLot(q, src = null) {
  q = (q || '').trim(); if (!q || ui.addLot === 'busy') return; const at = project, S = src || Object.keys(siteSt.data?.sources || {}).find((k) => k.endsWith(':parcels'))?.split(':')[0] || null, id = /^[\d-]{6,}$/.test(q), point = /^-?[\d.]+\s*,\s*-?[\d.]+$/.test(q); ui.addLot = 'busy'; renderAll();
  try {
    let d, l; for (const r of [60, 140]) { d = await siteC.lookupSite(q, r, src || (id ? S : null)); if (project !== at || !siteSt.data) return; l = id || point ? d.lot : siteC.lotCalled(d, q); if (l || id || point) break; }      // the map's point for an address can lie well away from its lot: then a wider look
    if (!l) throw new Error(`The county shows no lot ${id || point ? 'there' : 'with that address'}. Try its parcel ID, or pick it on the map`); const lot = siteC.lotFrom({ ...d, lot: l }, siteSt.data.origin);
    ui.addLot = true; if (!lot) throw new Error('That lot is too far away for this drawing. Start a new drawing for it'); putLot(lot);
  } catch (err) { if (project === at) { ui.addLot = true; renderAll(); } toast(err.message); }
}
function dropLot() { const l = siteSt.data.lot; siteOp({ t: 'dropLot', id: l.id, label: `Took ${lotSaid(l)} out` }); lotPicked(true); renderAll(); toast(`${lotSaid(l)} is out of this drawing. What you drew on it stays`); }
function parcelAt(p) {
  const G = ui.siteGeo; if (!G) return null;
  const q = [p.x, p.y];
  return G.parcels.find((x) => siteC.inRing(q, x.P)) || (G.lot && siteC.inRing(q, G.lot.P) ? G.lot : null);
}
function buildingAt(p) { const G = ui.siteGeo; if (!G) return null; const q = [p.x, p.y]; return G.buildings.find((b) => siteC.inRing(q, b.P)) || null; }
// frame a box of plan cells in the open area between the panels
let edgeWith = null;      // the room to fit in while fitted() asks how it would look
function edges() {
  if (studio) return edgeWith || studio.inset(true, false);
  const css = getComputedStyle(document.documentElement);
  return { L: parseFloat(css.getPropertyValue('--L')) + 28 + 56, R: parseFloat(css.getPropertyValue('--R')) + 28, top: Math.max(76, document.querySelector('.tc').getBoundingClientRect().bottom + 10), bot: 76, pad: 24 };
}
const edgesNow = () => edges();
function fitBox(x0, y0, x1, y1) {
  const { L, R, top, bot, pad } = edges();
  const aw = Math.max(80, cv.clientWidth - L - R - pad * 2), ah = Math.max(80, cv.clientHeight - top - bot - pad * 2);
  // whatever is framed, the view stays usable: a point or an empty box is framed as a 32 ft square around it
  if (!(x1 - x0 >= 1 || y1 - y0 >= 1)) { const cx = isFinite(x0 + x1) ? (x0 + x1) / 2 : 0, cy = isFinite(y0 + y1) ? (y0 + y1) / 2 : 0; x0 = cx - 32; x1 = cx + 32; y0 = cy - 32; y1 = cy + 32; }
  view.scale = Math.max(0.2, Math.min(aw / Math.max(1, x1 - x0), ah / Math.max(1, y1 - y0)));
  view.ox = L + pad + (aw - (x1 - x0) * view.scale) / 2 - x0 * view.scale;
  view.oy = top + pad + (ah - (y1 - y0) * view.scale) / 2 - y0 * view.scale;
}
function fitSite(all = false) {
  const G = ui.siteGeo; if (!G) { fit(); return; }
  const many = G.others.length > 0, B = many ? null : planBox(); if (many) { const L = all ? [G.lot, ...G.others].flatMap((l) => l.P) : G.lot.P, X = L.map((p) => p[0]), Y = L.map((p) => p[1]), m = (Math.max(...X) - Math.min(...X)) * (all ? 0.12 : 0.3); fitBox(Math.min(...X) - m, Math.min(...Y) - m, Math.max(...X) + m, Math.max(...Y) + m); return; }
  const pts = [...(G.lot ? G.lot.P : []), ...(B ? [[B[0], B[1]], [B[2], B[3]]] : [[0, 0], [state.shell.w, state.shell.h]])];
  if (!G.lot && !B) {      // no lot line and nothing drawn: the searched point and the 100 ft around it
    const [cx, cy] = G.centre; pts.push([cx - 200, cy - 200], [cx + 200, cy + 200]);
  }
  let x0 = Math.min(...pts.map((p) => p[0])), x1 = Math.max(...pts.map((p) => p[0])), y0 = Math.min(...pts.map((p) => p[1])), y1 = Math.max(...pts.map((p) => p[1]));
  const m = Math.max(x1 - x0, y1 - y0) * 0.6;      // show the street and the neighbours around the lot
  fitBox(x0 - m, y0 - m, x1 + m, y1 + m);
}
function current() { return preview || { s: state, A }; }
function renderAll() { elev?.refresh(); renderAxes(); paint(); renderTop(); renderPanel(); renderTimeline(); renderSunBar(); studio?.sync(); if (ui.in3d && v3d) { show3(); pull?.show3(); } }
function paint() {
  // the data credit sits in the open plan area, top right, clear of the panels
  const css = getComputedStyle(document.documentElement), tc = document.querySelector('.tc');
  if (studio) { studio.places(); studio.fing?.sync(); } else {
  ui.attrAt = [cv.clientWidth - parseFloat(css.getPropertyValue('--R')) - 40, (tc ? tc.getBoundingClientRect().bottom : 76) + 12];
  ui.northAt = [cv.clientWidth - parseFloat(css.getPropertyValue('--R')) - 64, cv.clientHeight - 118]; }
  ui.lift = finger.on ? 26 : 0; if (finger.on) { for (const q of [ui.stairTip, ui.hover]) if (q?.text) q.text = said(q.text); if (ui.snap?.label) ui.snap.label = said(ui.snap.label); }      // in the words of a finger, and clear of it
  if (ui.sizing) { ui.grip = null; ui.rounds = []; } else if (!drag || drag.mode !== 'rotate') ui.grip = gripOf();      // while a size is typed the thing changes under its handles: none are shown
  const past = ui.changed?.was && !preview && changedHere(), c = past ? past.was : current(), cw = c.s.walls[ui.sel]; ui.curvePts = cw && isSpline(cw) ? curveHandles(cw) : null; roofLines(c); if (ui.lights.on) { const d = ui.density; ui.density = 'none'; draw(cv, view, c.s, c.A, ui); ui.density = d; overPlan((g, X, Y) => lights.paint(g, X, Y, view.scale, c)); } else draw(cv, view, c.s, c.A, ui); if (ui.changed && !preview && !drag) drawMarks(); if (ui.went) drawWent(ui.went); if (shaping()) drawShapes(); if (framing()) drawFrames(); if (pull) overPlan((...q) => pull.paint(...q)); if (ui.brush?.on) drawBrush(); if (elev && ui.beside === 'plan') drawSight(); if (elev && ui.beside === 'plan') drawSight(); if (studio) studio.painted(); else tintBars(c.A); }
// ---------- the brush (brush.js) ----------
// ui.brush: { on, ft: across, near, mix: [{ key, name, piece }], at }
function brushSize(ft) { ui.brush.ft = Math.round(Math.max(BRUSH[0], Math.min(BRUSH[1], ft)) * 2) / 2; paint(); studio?.lib?.brushed?.(); }
function brushTo(p) { const B = drag.B; ui.brush.at = p; B.to([p.x, p.y]); const n = B.trees.length, low = B.low.length || B.is; ui.hover = { x: p.x, y: p.y, text: [B.kinds.length ? `${n} tree${n === 1 ? '' : 's'}` : '', low ? (B.is || 'bed') : ''].filter(Boolean).join(' and ') }; paint(); }
function drawBrush() {
  const S = drag?.mode === 'brush' ? drag.B : null, p = ui.brush.at; if (!S && !(p && (placing?.piece.plant || ground.is))) return; const g = cv.getContext('2d'), d = cv.width / cv.clientWidth, X = (q) => [view.ox + q[0] * view.scale, view.oy + q[1] * view.scale]; g.save(); g.setTransform(d, 0, 0, d, 0, 0); const ink = studio?.dark ? '#f4f3ef' : '#141414';
  if (S?.rings.length) { g.beginPath(); for (const r of S.rings) { r.forEach((q, i) => g[i ? 'lineTo' : 'moveTo'](...X(q))); g.closePath(); } g.fillStyle = 'rgba(96,120,72,.22)'; g.fill(); g.strokeStyle = 'rgba(66,88,48,.8)'; g.lineWidth = 1; g.stroke(); }
  for (const t of S?.trees || []) { const [x, y] = X([t.x, t.y]); g.beginPath(); g.arc(x, y, Math.max(2, (t.p.w / CELL_IN / 2) * view.scale), 0, 7); g.fillStyle = 'rgba(96,120,72,.35)'; g.fill(); g.strokeStyle = 'rgba(66,88,48,.9)'; g.lineWidth = 1; g.stroke(); g.beginPath(); g.arc(x, y, 1.6, 0, 7); g.fillStyle = 'rgba(66,88,48,1)'; g.fill(); }
  if (p) { const [x, y] = X([p.x, p.y]); g.beginPath(); g.arc(x, y, ui.brush.ft * view.scale, 0, 7); g.strokeStyle = ink; g.globalAlpha = 0.75; g.lineWidth = 1.2; g.setLineDash([5, 4]); g.stroke(); } g.restore();
}
// the lines of the pitched roofs over the level being drawn, in cells; and the ones that are picked
function roofLines(c) {
  const R = Object.values(c.s.roofs || {}).filter((r) => !r.hide); ui.roofPicked = R.filter((r) => ui.selSet.has(r.id)); ui.roofLines = null; if (!R.length) return;
  const m = roofOf(R, c.s.clearH ?? 96); ui.roofLines = m && !m.say ? m.lines.map(({ a, b, k }) => ({ k, a: [a[0] / CELL_IN, a[1] / CELL_IN], b: [b[0] / CELL_IN, b[1] / CELL_IN] })) : R.flatMap((r) => { const q = [[r.x, r.y], [r.x + r.w, r.y], [r.x + r.w, r.y + r.d], [r.x, r.y + r.d]]; return q.map((p, i) => ({ k: 'edge', a: p, b: q[(i + 1) % 4] })); });
}
// where an entrance stands now, and where the edit that is asked about would take it; a cross on an opening it would take away
const overPlan = (f) => { const g = cv.getContext('2d'), d = cv.width / cv.clientWidth; g.save(); g.setTransform(d, 0, 0, d, 0, 0); f(g, (x) => view.ox + x * view.scale, (y) => view.oy + y * view.scale); g.restore(); }, drawShapes = () => overPlan((...q) => shapes.paint(...q));
const drawFrames = () => { const g = cv.getContext('2d'), d = cv.width / cv.clientWidth; g.save(); g.setTransform(d, 0, 0, d, 0, 0); frames.paint(g, (x) => view.ox + x * view.scale, (y) => view.oy + y * view.scale); g.restore(); };
function drawMarks() { const l = changedHere(); if (!l) return; const g = cv.getContext('2d'), d = cv.width / cv.clientWidth; g.save(); g.setTransform(d, 0, 0, d, 0, 0); chg.mark(g, l.L, (x) => view.ox + x * view.scale, (y) => view.oy + y * view.scale, { now: !ui.changed.was, size: 10 }); g.restore(); }
function drawWent(list) {
  const g = cv.getContext('2d'), d = cv.width / cv.clientWidth, at = ([x, y]) => [view.ox + x * view.scale, view.oy + y * view.scale]; g.save(); g.setTransform(d, 0, 0, d, 0, 0); g.strokeStyle = g.fillStyle = '#c8402f'; g.lineWidth = 2;
  for (const { from, to } of list) { const p = at(from); if (!to) { g.setLineDash([]); g.beginPath(); for (const k of [-1, 1]) { g.moveTo(p[0] - 7, p[1] - 7 * k); g.lineTo(p[0] + 7, p[1] + 7 * k); } g.stroke(); continue; } const q = at(to), L = dist(p, q) || 1, u = [(q[0] - p[0]) / L, (q[1] - p[1]) / L], h = Math.min(9, L); g.setLineDash([4, 3]); g.beginPath(); g.arc(...p, 7, 0, 7); g.stroke(); g.setLineDash([]); g.beginPath(); g.moveTo(...p); g.lineTo(...q); g.stroke(); g.beginPath(); g.moveTo(...q); g.lineTo(q[0] - u[0] * h - u[1] * 5, q[1] - u[1] * h + u[0] * 5); g.lineTo(q[0] - u[0] * h + u[1] * 5, q[1] - u[1] * h - u[0] * 5); g.fill(); }
  g.restore();
}

// ---------- the rotate grip ----------
// A small circle above the selection: drag it to turn the selection about its middle, with a live preview. The turn
// snaps to whole degrees, to 15 degree steps and to square or parallel with a wall that is not selected; furniture on
// its own turns in quarter turns (its clearances are checked on the 6 in grid). Alt: no snapping. Type an angle while
// dragging, then Enter. Esc puts it back.
function gripOf() {
  if (ui.tool !== 'select' || ui.in3d || !ui.selSet.size || chain) return null;
  const ids = selIds(); if (!ids.length || ids.every((id) => state.doors[id] || state.wins[id])) return null;
  const b = bounds(state, ids); if (!b) return null;
  const one = ids.length === 1 && state.furn[ids[0]] ? A.furn.find((x) => x.f.id === ids[0]) : null;
  const c = one ? [one.cx, one.cy] : [Math.round(b.cx * 2) / 2, Math.round(b.cy * 2) / 2];
  return { c, at: [b.cx, b.y0 - 30 / view.scale], top: [b.cx, b.y0], ids, furnOnly: ids.every((id) => state.furn[id]) };
}
const wallAngle = (w) => Math.atan2(w.y2 - w.y1, w.x2 - w.x1) * 180 / Math.PI;
function turnSnap(d, raw) {
  if (altDown) return { deg: Math.round(raw * 2) / 2, label: 'snapping off' };
  if (d.furnOnly) return { deg: Math.round(raw / 90) * 90, label: 'quarter turns' };
  const near = (a, b) => Math.abs(((a - b + 540) % 360) - 180);
  // square or parallel to a wall that is not turning (a selected straight wall lined up with it)
  const mine = d.ids.map((id) => state.walls[id]).filter((w) => w && !isCurved(w)).slice(0, 20);
  let best = null;
  if (mine.length) for (const o of Object.values(floorOf(state).walls)) {
    if (isCurved(o) || d.ids.includes(o.id)) continue;
    for (const w of mine) for (let k = -4; k <= 4; k++) {
      const t = wallAngle(o) - wallAngle(w) + k * 90, e = near(t, raw);
      if (e < 2.5 && (!best || e < best.e)) best = { e, deg: ((t + 540) % 360) - 180, label: k % 2 ? 'square to a wall' : 'parallel to a wall' };
    }
  }
  // square or parallel to the lot lines (and the parcel lines rested on)
  if (mine.length) for (const l of lineDirs()) {
    const la = Math.atan2(l.P[1][1] - l.P[0][1], l.P[1][0] - l.P[0][0]) * 180 / Math.PI;
    for (const w of mine) for (let k = -4; k <= 4; k++) {
      const t = la - wallAngle(w) + k * 90, e = near(t, raw);
      if (e < 2.5 && (!best || e < best.e)) best = { e, deg: ((t + 540) % 360) - 180, label: k % 2 ? 'square to a lot line' : 'parallel to a lot line' };
    }
  }
  // square or parallel to the construction axes (when they are not the plan's own). The axes are the user's stated
  // intent: a line within half a degree of them gives way to them (there is no Tab on the grip to choose)
  let axB = null;
  if (mine.length && ui.cs && !ui.cs.plan && !ui.cs.free) for (const w of mine) for (let k = -4; k <= 4; k++) {
    const t = ax.degOf(ui.cs.a) - wallAngle(w) + k * 90, e = near(t, raw);
    if (e < 2.5 && (!axB || e < axB.e)) axB = { e, deg: ((t + 540) % 360) - 180, label: k % 2 ? `square to the ${ui.cs.name.toLowerCase()} axes` : `along the ${ui.cs.name.toLowerCase()} axes` };
  }
  if (axB && (!best || axB.e < best.e || near(axB.deg, best.deg) < 0.5)) best = axB;
  if (best) return best;
  const step = Math.round(raw / 15) * 15;
  if (near(step, raw) < 2.5) return { deg: step, label: '' };
  return { deg: Math.round(raw), label: '' };
}
// the op that turns the selection by deg (screen clockwise); one piece of furniture turns in place
function turnOp(ids, deg, c = null) {
  if (!deg) return { error: 'Not turned' };
  if (ids.length === 1 && state.furn[ids[0]]) {
    const f = state.furn[ids[0]], q = (((Math.round(deg / 90) % 4) + 4) % 4); if (!q) return { error: 'Not turned' };
    const p = A.furn.find((x) => x.f.id === f.id), r = place({ ...f, rot: (f.rot + q) % 4 });
    return { op: { t: 'moveFurn', id: f.id, type: f.type, ...(f.x % 1 || f.y % 1 ? { x: f.x + (p.draw.w - r.draw.w) / 2, y: f.y + (p.draw.h - r.draw.h) / 2 } : { x: Math.round(f.x + p.cx - r.cx), y: Math.round(f.y + p.cy - r.cy) }), rot: (f.rot + q) % 4 } };
  }
  return rotateOp(state, ids, deg, c);
}
const fmtDeg = (d) => `${d > 0 ? '+' : ''}${Math.round(d * 10) / 10}°`;

// A wall can slide past the point a room's name hangs on. When an edit would leave a tag in another room (or in none),
// the same edit also moves the tag back into its room.
function keepTags(op) {
  const tagged = A.rooms.filter((r) => r.said); if (!tagged.length || ['setRoom', 'addFurn', 'moveFurn', 'setFurn', 'setDoor', 'addDoor', 'setSite', 'addShape', 'setShape', 'delShape', 'setMat', 'setPiece'].includes(op.t)) return op;
  const s = cloneState(state); applyOp(s, op); const B = analyze(s), fix = [];
  const at = (x, y) => { const i = Math.floor(x) - B.ox, j = Math.floor(y) - B.oy; return i >= 0 && j >= 0 && i < B.W && j < B.H ? B.roomOf[j * B.W + i] : -1; };
  for (const r of tagged) {
    const t = s.rooms[r.said.id]; if (!t || t.x !== r.said.x || t.y !== r.said.y) continue;      // gone, or carried along by the edit
    const n = new Map(); for (const c of r.cells) { const id = at((c % A.W) + A.ox + 0.5, ((c / A.W) | 0) + A.oy + 0.5); if (id >= 0) n.set(id, (n.get(id) || 0) + 1); }
    // the same room is the one made of its old floor (however small it has become); between two halves of a split, the larger
    const own = ([id, k]) => Math.round((k / B.rooms[id].cells.length) * 10), best = [...n].sort((a, b) => own(b) - own(a) || b[1] - a[1])[0]; if (!best || at(t.x, t.y) === best[0]) continue;
    const q = B.rooms[best[0]].label; fix.push({ t: 'xform', rooms: [t.id], m: [1, 0, 0, 1, q.x - t.x, q.y - t.y] });
  }
  return fix.length ? { t: 'batch', ops: [op, ...fix], label: describeOp(op, names) } : op;
}
// Every edit comes through here. One that would take an entrance away, put it in another opening or move it along its wall, or take an ordinary opening away, without saying so itself, is asked about first
// (rows.js, upset): until the answer nothing is in the plan, its history or the browser's storage. first: what has to happen just before it is kept.
// True: it is in. False: it waits for the answer.
let asking = null;
const spot = () => [L(), L().current, L().head, hist.branch(L()).ops.length], stay = (a) => a.spot.every((x, i) => x === spot()[i]);
// the solid of a shape, to ask whether it can be made at all (solids.js); until that is loaded only the numbers are looked at
let solidOf = null; let exactly = (fn) => fn(); import('./solids.js').then((m) => { ({ solidOf, exactly } = m); m.later(() => { lvCache.clear(); recompute(); }); }, () => {});      // a slow join is shown rough at first; when the exact solid is there, all is drawn again
const solidFor = (sh) => { if (!solidOf) return null; try { return solidOf(sh); } catch (e) { console.warn(e); return { say: 'this solid could not be made' }; } };
// a step with all it brings along: what hangs on a shape (shapes.js, carried), and the roofs that rest on walls (follow.js)
// and the dormers that stand on those (dormer.js). whole.no: one of them cannot stand where this would put it, and why
const whole = (op, lost) => { const after = (o) => { const s = cloneState(state); applyOp(s, stamp(o)); return s; }, r = withDormers(state, withRoofs(state, withCarried(state.shapes, op), after, lost), after), q = r.say ? r.op : withParapets(state, r.op, after), own = (o) => (o.t === 'batch' ? o.ops.some(own) : o.id === r.id || o.shapes?.includes(r.id) || state.shapes?.[r.id]?.slope.on.includes(o.id)); whole.no = r.say ? (r.own || own(op) ? r.say : `The dormer on this roof cannot stay as it is. ${r.say}`) : null; if (q !== op && !q.label) q.label = describeOp(op, names); return q; };
// Furniture never ends up in a wall (field.js): the edit is kept with the moves that takes. False too when there is no place for the piece: then nothing changes.
// What stands on a piece goes along with it (sits.js).
const gated = (op, how) => { const h = hold(state, op, { opts: aopts, names, ...how }); if (h.error || h.same || !A?.furn) return h; const more = riding(A.furn, h.s); if (!more.length) return h; for (const q of more) applyOp(h.s, q); return { ...h, op: h.op.t === 'batch' ? { ...h.op, ops: [...h.op.ops, ...more] } : { t: 'batch', ops: [h.op, ...more], label: describeOp(h.op, names) } }; };
// an edit tried without being made: what the card or a tool would do, and what it would say (studio/typed.js, and the card for several things)
let trying = null; const dry = (fn) => { const was = trying, d = (trying = { op: null, say: null }); try { fn(); } finally { trying = was; } return d; };
// a round window that gets a new size or height stays a circle inside its wall: worked out here, where the ceiling is known, and written into the op
function roundIn(op) {
  if (op?.t === 'batch') { const ops = op.ops.map(roundIn); return ops.some((q, i) => q !== op.ops[i]) ? { ...op, ops } : op; }
  const o = op?.t === 'setWin' && state.wins[op.id]; if (!o || o.row || !['width', 'sill', 'head'].some((k) => op.set[k] != null) || !(op.set.shape === undefined ? o.shape : op.set.shape)?.round) return op;
  const q = keepRound({ ...o, ...op.set }, op.set, headMost({ ...o, ...op.set })), low = footAt(state, o.wall); if (q.sill < low) { q.head += low - q.sill; q.sill = low; } return { ...op, set: { ...op.set, sill: q.sill, head: q.head } };
}
function commit(op, first = null, how = null) {
  if (trying) { trying.op ||= op; return true; }
  op = roundIn(op);
  const lost = []; op = whole(op, lost); const no = whole.no || (op.t === 'setStair' && locked(state, op.id) && 'Locked. Press L to unlock it.') || shapeTrouble(state, op, solidFor) || pull?.refuse(op); if (no) { if (preview) { preview = null; recompute({ keepForks: true }); } toast(no); return false; }      // a shape that cannot exist: said, and the last good one stays
  op = keepTags(stamp(op)); closeAsk();
  const h = gated(op, how); if (h.error || h.same) { preview = null; ui.spacing = null; toast(h.error || IN_WAY); recompute({ keepForks: true }); return false; }
  const u = upset(state, h.s, op); if (u) { ask(op, u, h.s, first); return false; }
  const was_ = state.shapes && Object.keys(state.shapes).length ? cloneState(state) : null; first?.(); put(op, h); if (was_ && !lost.length) { const n = leftBehind(was_, state).length; if (n) toast(`${n > 1 ? 'The roofs' : 'The roof'} beside this wall stand${n > 1 ? '' : 's'} on no walls, so ${n > 1 ? 'they stay' : 'it stays'} where ${n > 1 ? 'they were' : 'it was'} drawn. Drag ${n > 1 ? 'their edges' : 'its edge'} to follow`); } if (lost.length) { const n = lost.reduce((a, q) => a + q.n, 0); toast(n > 1 ? `${n} sides of the roof had settings of their own and no longer exist` : 'One side of the roof had a setting of its own and no longer exists'); } return true;
}
// the pieces kept with the building (wallpiece.js), and this browser's own list where the step says so
const putKept = (op, to, from) => pieceSteps(op).reduce((n, q) => { const k = putPieces(project, q[to], q[from]); if (q.shelf && !k) shelve(q[to]); return n + k; }, 0);
function put(op, h = gated(op)) {
  op = h.op;
  const born = state.rows ? freshIds(state, applyOp(cloneState(state), op)) : []; if (born.length) op = { t: 'batch', ops: [op, ...born], label: describeOp(op, names) };
  for (const q of mt.matSteps(op)) mt.putMats(project, q.set, q.was);      // the building's materials change with the step that says so
  putKept(op, 'set', 'was');
  if (state.grids) { const t = cloneState(state); applyOp(t, structuredClone(op)); const u = shapesUnder(t); if (u) op.grids = u; }      // walls that follow a grid from the level below: which shape it has now
  const forked = hist.commit(L(), op);
  if (forked) toast(`You edited the past, so a new branch started: ${forked.name}`);
  preview = null;
  recompute();
}
function closeAsk() { if (!asking) return false; asking = null; ui.went = null; bar('ask'); return true; }
const leaveIt = () => { if (closeAsk()) { preview = null; recompute({ keepForks: true }); elev?.refresh?.(); } };
function ask(op, { lost, moved, slid, gone, smaller }, after, first) {
  const many = (n) => (n > 1 ? `${n} entrances` : 'an entrance'), far = moved.map((m) => fmtIn(m.by * CELL_IN)), it = (n, a, b) => (n > 1 ? b : a), out = [];
  if (lost.length) out.push(`take away ${many(lost.length)}: ${lost.every((o) => op.t === 'setRow' && op.id === o.row && after.rows?.[o.row]) ? `the row would have ${Object.values(after.wins).filter((o) => o.row === op.id && o.door).length} of them` : lost.every((o) => after.walls[o.wall]) ? `no room is left where ${it(lost.length, 'it stands', 'they stand')}` : `the wall ${it(lost.length, 'it is', 'they are')} in would go`}`);
  if (moved.length) out.push(`put ${many(moved.length)} in another opening, ${[...new Set(far)].join(' and ')} along the wall`);
  if (slid.length) out.push(`move ${many(slid.length)} ${[...new Set(slid.map((m) => fmtIn(m.by * CELL_IN)))].join(' and ')} along the wall`);
  if (gone.length) out.push(`take away ${gone.length > 1 ? `${gone.length} openings` : 'an opening'}: ${gone.every((o) => after.walls[o.wall]) ? `the spaces between the columns no longer have a place for ${it(gone.length, 'it', 'them')}` : `the wall ${it(gone.length, 'it is', 'they are')} in would go`}`);
  if (smaller.length) out.push(smaller.some((m) => m.by === Infinity) ? `leave ${many(smaller.length)} too small for a door` : `make the door of ${many(smaller.length)} up to ${fmtIn(Math.max(...smaller.map((m) => m.by)))} smaller`);
  const kept = slid.length && !lost.length && !moved.length ? keepPlaces(state, after, slid) : null, stuck = slid.length && !kept && !lost.length && !moved.length ? ` There is no room for ${it(slid.length, 'it', 'them')} to stay.` : '';
  const a = asking = { spot: spot(), show: () => previewOp(op) };
  bar('ask', `<span>This would ${out.join(', and ')}.${stuck} Nothing has changed yet.</span><button>Leave it as it was</button><button>Do it anyway</button>${kept ? `<button>Do it, but keep ${it(slid.length, 'the entrance where it stands', 'the entrances where they stand')}</button>` : ''}`, [leaveIt, () => go(op), () => go({ t: 'batch', ops: [op, ...kept], label: describeOp(op, names) })]);
  const go = (q) => { if (asking !== a || !stay(a)) return leaveIt(); closeAsk(); first?.(); put(q); elev?.refresh?.(); };
  ui.went = [...slid.map((m) => ({ from: m.from, to: m.to })), ...gone.map((o) => ({ from: frame(state.walls[o.wall]).at(o.s + o.width / 2).p }))];
  a.show();
}
window.addEventListener('keydown', (e) => { if (!filming) return; e.preventDefault(); e.stopImmediatePropagation(); if (e.key === 'Escape') filming.stop(); }, true);
window.addEventListener('keydown', (e) => { if (asking && e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); leaveIt(); } }, true);

// A drag of furniture: the pointer, the spot it took hold of, and where each piece stands now, so that it stops at a wall until the pointer has gone through
const dragAt = (h) => { if (drag.at && !h.error) for (const id of Object.keys(drag.at)) drag.at[id] = { x: h.s.furn[id].x, y: h.s.furn[id].y }; };
const dragHow = (p) => { const at = (drag.at ||= Object.fromEntries((drag.ids || [drag.id]).filter((id) => state.furn[id]).map((id) => [id, { x: state.furn[id].x, y: state.furn[id].y }]))), id = Object.keys(at)[0], f = state.furn[id]; if (!f) return null;
  const from = drag.p0 ? [drag.p0.x, drag.p0.y] : [f.x + drag.dx, f.y + drag.dy]; return { drag: { p: sideNow(p), grab: [from[0] + at[id].x - f.x, from[1] + at[id].y - f.y], last: at } }; };
// Returns what would be kept: { op, ... } or { error }, with the plan drawn as it is when there is no place for the piece
function previewOp(op, how = null) {
  op = roundIn(op);
  op = whole(op); if (whole.no) return toast(whole.no); const h = gated(stamp(op), how); preview = h.error ? { s: state, A } : { s: h.s, A: analyze(h.s, aopts(h.s)) };
  if (h.error || h.shifted) ui.spacing = null;      // it stands on a wall's face, not where the gaps are equal
  if (stack && stack.cur > 0) { const now = stack.levels.map((l, i) => (i === stack.cur ? { own: lv.footprint(preview.A.geo) } : { own: l.own, geo: l.geo })); decked(now, stack.cur, preview.A.geo); const fps = now.map((l) => l.fp); ui.slab = lv.slabsOf(fps, wellsOf(stack.levels), stack.levels.map((l) => l.cover)).slabs[stack.cur]; }
  paint(); renderTop(); return h;
}

// ---------- the elevation of one wall (elevation.js) ----------
let elev = null, elevFace = null;
function showElevation(id = ui.sel) {
  const o = state.wins[id] || state.doors[id], w = state.walls[o ? o.wall : id]; if (!w) return toast('Select a wall first, then look at it square on');
  if (w.kind) return toast('This one is glass or a guard. Openings are drawn in solid walls for now');
  if (elev) elev.close(); if (chain) endChain(); setTool('select');
  // the plan and the 3D view move up into the room above the dock, and go back when it closes
  const was = { ...view }, m = frame(w).at(frame(w).L / 2).p; document.body.classList.add('elev-on'); syncInsp();
  if (studio && ui.in3d) toggle3D();
  const top = 70, room = innerHeight * 0.46 - top - 24, x0 = 14, x1 = innerWidth - parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--R')) - 28, P = centerline(w), bw = Math.max(...P.map((p) => p[0])) - Math.min(...P.map((p) => p[0])), bh = Math.max(...P.map((p) => p[1])) - Math.min(...P.map((p) => p[1]));
  if (!studio) { view.scale = Math.min(view.scale, (x1 - x0 - 330) / Math.max(bw, 1), (room - 30) / Math.max(bh, 1)); view.ox = (x0 + x1) / 2 - m[0] * view.scale; view.oy = top + room * (bh > bw ? 0.5 : 0.62) - m[1] * view.scale; v3d?.resize(); }
  let late = 0; const show3d = () => { if (!ui.in3d || !v3d) return; if (!studio) return show3(); clearTimeout(late); late = setTimeout(() => { if (elev && ui.in3d && v3d) show3(); }, 60); };      // beside the wall 3D follows a moment later, so a pull stays light
  elev = openElevation({ ui, nextMade: () => (studio ? nextMade('window') : {}), studio: studio?.facade, house: (LA) => ui.model(LA), lift: (p) => { const art = furnArt(p); return art && ui.pieceBodies ? ui.pieceBodies(p, art) : null; }, state: () => state, A: () => A, sel: () => ui.sel, toast, commit,
    // quiet: the op that makes it comes next, so nothing is redrawn yet
    select: (x, quiet) => { if (quiet) { ui.selSet.clear(); if (x) { ui.selSet.add(x); ui.sel = x; } else ui.sel = null; } else selectIds(x ? [x] : []); },
    preview: (op) => { if (op) { previewOp(op); show3d(); return preview.s; } if (preview) { preview = null; paint(); renderTop(); show3d(); } return null; },
    look: (id) => showElevation(id),
    paints: (now, f) => paintMenu(now, 'None', f), put: putIn, slide: slideIn, twin: twinIn, openOp: (id, k, v) => studio?.api.openOp(id, k, v), headMost: (o) => headMost(o),
    above: () => (stack ? storeys(withStates(stack.levels), stack.cur, state.walls[w.id] || w) : []), floorsChanged: show3d,
    trial: (op) => { const s = cloneState(state); applyOp(s, stamp(op)); return s; },
    face: (P, n, high, within) => { elevFace = P && [P, n, studio ? null : [14, 124, x1, innerHeight * 0.46 - 14], high, within]; if (studio) return aimBeside(); if (ui.in3d && v3d) v3d.face(...elevFace.slice(0, 4)); },
    closed: () => { elev = null; elevFace = null; clearTimeout(late); if (studio && ui.in3d) { standIn(false); v3d?.face(null); toggle3D(); } document.body.classList.remove('beside', 'by-plan', 'by-3d'); v3d?.face(null); document.body.classList.remove('elev-on'); studio?.opened(null); syncInsp(); Object.assign(view, was); v3d?.resize(); renderAll(); } }, w.id, state.wins[id] || state.doors[id]?.up ? id : null);
  if (studio) setBeside(ui.beside);
  show3d();      // now that it is open, the levels it reaches stand in the 3D view
  studio?.opened(elev);
}

// what stands beside that wall, in the other half of the window: nothing (''), the plan, or 3D (the room as one sees it, or the building from outside). Each edit shows in both at once
const besideRect = () => { const t = innerWidth < innerHeight, low = studio.inset(true, true).b - 30; return t ? [0, 96, innerWidth, innerHeight * 0.36] : [innerWidth / 2, 92, innerWidth, innerHeight - low]; };
function setBeside(k) {
  ui.beside = k = ['plan', '3d'].includes(k) ? k : ''; if (!elev || !studio) return; const c = document.body.classList; c.toggle('beside', !!k); c.toggle('by-plan', k === 'plan'); c.toggle('by-3d', k === '3d');
  if ((k === '3d') !== !!ui.in3d) { if (ui.in3d) standIn(false); toggle3D(); if (ui.in3d && v3d) v3d.onframe = (q) => studio.frame(q); } if (k === '3d') v3d?.resize(); aimBeside(); elev.paint(); studio.sync(); if (!ui.in3d) paint();
}
function aimBeside() {
  if (!elev || !elevFace || !ui.beside) return; const [P, n, , high, within] = elevFace, [x0, y0, x1, y1] = besideRect();
  if (ui.beside === '3d') { if (!ui.in3d || !v3d) return; const r = $('view3d').getBoundingClientRect(), R = [x0 - r.left, y0 - r.top, x1 - r.left, y1 - r.top]; if (within) { const T = wallT(state.walls[elev.wallId]) / 2, Q = P.map((p) => [p[0] + n[0] * T, p[1] + n[1] * T]); if (!v3d.standing()) standIn(true); v3d.before(Q, n, R, high); } else { standIn(false); if (ui.whole || ui.cut) { ui.whole = ui.cut = false; renderAll(); } v3d.face(P, n, R, high); } return; }
  // the plan: this piece of the wall and what lies before it
  const a = P[0], b = P[P.length - 1], L = Math.max(8, Math.hypot(b[0] - a[0], b[1] - a[1])), deep = Math.min(28, Math.max(12, L * 0.8)), c = [(a[0] + b[0]) / 2 + n[0] * deep / 2, (a[1] + b[1]) / 2 + n[1] * deep / 2], w = Math.abs(b[0] - a[0]) + Math.abs(n[0]) * deep + 5, h = Math.abs(b[1] - a[1]) + Math.abs(n[1]) * deep + 5;
  view.scale = Math.min(60, (x1 - x0 - 24) / w, (y1 - y0 - 12) / h); view.ox = (x0 + x1) / 2 - c[0] * view.scale; view.oy = (y0 + y1) / 2 - c[1] * view.scale; paint();
}
// on the plan beside it: which face of which wall one looks at
const drawSight = () => { const q = elev.sight(); overPlan((g, X, Y) => { const at = (p, k = 0) => [X(p.p[0] + p.n[0] * k), Y(p.p[1] + p.n[1] * k)], [a, m, b] = q; g.lineCap = 'butt'; g.strokeStyle = g.fillStyle = '#c8402f'; g.lineWidth = 3; g.beginPath(); g.moveTo(...at(a, 0.12)); g.lineTo(...at(m, 0.12)); g.lineTo(...at(b, 0.12)); g.stroke(); const t = at(m, 0.5), e = at(m, 2.6), u = [(e[0] - t[0]) / 2.1, (e[1] - t[1]) / 2.1]; g.lineWidth = 1.4; g.beginPath(); g.moveTo(...e); g.lineTo(...t); g.stroke(); g.beginPath(); g.moveTo(...at(m, 0.25)); g.lineTo(t[0] + u[0] * 0.35 - u[1] * 0.28, t[1] + u[1] * 0.35 + u[0] * 0.28); g.lineTo(t[0] + u[0] * 0.35 + u[1] * 0.28, t[1] + u[1] * 0.35 - u[0] * 0.28); g.fill(); }); };

function scheduleForks() {
  clearTimeout(forksTimer); if (cancelForks) cancelForks();
  forks = []; renderForks();
  // each suggestion costs a whole analysis: on a floor where that is slow, looking for them would freeze the drawing
  if (L().head < hist.branch(L()).ops.length || ui.slow > 80) return;
  forksTimer = setTimeout(() => {
    const s = state, base = A;
    const o = aopts(); cancelForks = ghostForks(s, base, (res) => { forks = res; renderForks(); }, 8, { code: o.code, upper: o.upper, below: o.below, lot: o.lot, build: o.build, lots: o.lots });
  }, 500);
}

// ---------- view ----------
// the box around what is drawn (walls, furniture and shapes), in plan cells; null if nothing is
const wallBox = () => { const P = Object.values(state.walls).flatMap((w) => centerline(w)), x = P.map((p) => p[0]), y = P.map((p) => p[1]); return P.length ? [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)] : null; };
function planBox() {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const at = (x, y) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); };
  for (const w of Object.values(state.walls)) for (const p of centerline(w)) at(p[0], p[1]);
  for (const f of A ? A.furn : []) { at(f.fp.x, f.fp.y); at(f.fp.x + f.fp.w, f.fp.y + f.fp.h); }
  for (const sh of Object.values(state.shapes || {})) for (const r of footOf(sh)) for (const p of r) at(p[0], p[1]);
  for (const id of frameIds()) for (const r of footOfMember(state, id)) for (const p of r) at(p[0], p[1]);
  for (const [x, y] of shapes?.spread() || []) at(x / CELL_IN, y / CELL_IN);      // what is being drawn too
  for (const r of A?.cases || []) for (const q of r.Q.outline) at(q[0], q[1]);
  return x0 === Infinity ? null : [x0, y0, x1, y1];
}
// how far above the drawing area the section on the sheet reaches, in cells: 3 of gap, the walls it cuts, its title (see drawSection)
const secRoom = () => { if (!ui.sheet || !ui.section) return 0; const m = ui.model(current().A), h = Math.max(state.clearH, ...Object.values(state.walls).map((w) => w.height || 0)); return Math.max(24, (m ? Math.max(h, m.tall) * (ui.secKind === 'axon' ? 0.82 : 1) + (ui.secKind === 'axon' ? (m.box[2] - m.box[0] + m.box[3] - m.box[1]) * 0.41 : 0) : h) / 6 + 12); };
function fit() {
  if (state.shell.open) {      // a real site: frame what is drawn, else the lot, else a 32 ft square around the origin
    const B = (studio?.slim && !ui.sheet && wallBox()) || planBox();
    if (ui.siteGeo?.others.length) { fitSite(!ui.near); return; }      // several lots: all of them, or the one you are drawing on
    if (B) { const m = STUDIO ? 3 : Math.max(16, (B[2] - B[0]) * 0.15); fitBox(B[0] - m, Math.min(B[1] - m, secRoom() ? Math.min(A.oy || 0, B[1]) - secRoom() : Infinity), B[2] + m, B[3] + m); return; }
    if (ui.siteGeo) { fitSite(); return; }
    fitBox(-32, -32, 32, 32); return;
  }
  // fit into the open area between the floating panels (tool rail left, inspector right, bars top and bottom)
  const { L, R, top, bot, pad } = edges(), extra = secRoom(), W = state.shell.w + 20, H = state.shell.h + 8 + extra;
  const aw = cv.clientWidth - L - R - pad * 2, ah = cv.clientHeight - top - bot - pad * 2;
  view.scale = Math.max(4, Math.min(aw / W, ah / H));
  view.ox = L + pad + (aw - W * view.scale) / 2 + 2 * view.scale;
  view.oy = top + pad + (ah - H * view.scale) / 2 + 2 * view.scale + extra * view.scale;
}
const toCell = (e) => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left - view.ox) / view.scale, y: (e.clientY - r.top - view.oy) / view.scale }; };

// ---------- hit tests ----------
function hitFurn(p) {
  for (const f of upFirst(A.furn)) { const R = goodOf(f.f.sym) ? f.draw : f.fp; if (p.x >= R.x && p.x <= R.x + R.w && p.y >= R.y && p.y <= R.y + R.h) return f; }
  return null;
}
// a door or window: the pointer is on its stretch of wall (or a few pixels off it)
function hitOpening(p) {
  const q = [p.x, p.y]; let best = null, bd = Infinity;
  for (const g of [...A.doors, ...(A.wins || [])]) {
    if (g.entry || g.inside) continue;
    const tol = Math.max((g.t || 0.75) / 2 + 2 / view.scale, 8 / view.scale), c = closest(g.P, q);
    if (c.d < tol && c.d < bd) { bd = c.d; best = g; }
  }
  const inside = (r) => r.reduce((c, a, i) => { const b = r[(i + 1) % r.length]; return a[1] > q[1] !== b[1] > q[1] && q[0] < a[0] + ((b[0] - a[0]) * (q[1] - a[1])) / (b[1] - a[1]) ? !c : c; }, false);
  return best || [...(A.solids || []), ...(A.niches || [])].find((g) => g.foot.some(inside)) || null;
}
function hitWall(p) {
  // any wall, straight, angled or curved: the pointer is on it if it is within its thickness (or a few pixels)
  const tol = Math.max(0.6, 7 / view.scale); let best = null, bd = Infinity;
  for (const w of Object.values(floorOf(state).walls)) {
    const c = closest(centerline(w), [p.x, p.y]);
    if (c.d <= Math.max(tol, wallT(w) / 2 + 2 / view.scale) && c.d < bd) { bd = c.d; best = w; }
  }
  return best;
}
// handles: the selected wall's middle ('mid'), its round-corner handles ('r0' / 'r1'), and the end of ANY wall
// (pressing an end with the select tool always stretches it; with the wall tool it starts a new wall there)
function hitHandle(p) {
  const tol = 9 * reach() / view.scale, q = [p.x, p.y], w = ui.sel && state.walls[ui.sel];
  // a stair drawn run by run: the end of each run (drag it to add or take away risers) and the start of every run after the first (drag it to move that run and those after it)
  const sst = ui.sel && state.stairs?.[ui.sel], spl = sst?.shape === 'runs' && (A.stairs || []).find((x) => x.id === sst.id);
  if (spl) for (const l of spl.landings) if (dist(q, l.grip) < tol) return { kind: 'landing', id: sst.id, k: l.run };
  if (spl) for (const f of spl.frames) if (f.L > 0 && !f.line && dist(q, runPoint(f, f.L / 2)) < tol) return { kind: 'runBend', id: sst.id, k: f.k };
  if (spl) for (const f of spl.frames) { if (f.line) continue; if (dist(q, f.e) < tol) return { kind: 'runEnd', id: sst.id, k: f.k }; if (f.k > 0 && dist(q, f.s) < tol) return { kind: 'runStart', id: sst.id, k: f.k }; }
  const run = ui.sel && state.cases?.[ui.sel]; if (run) { const P = caseLine(run.pts); for (let i = 0; i < P.length; i++) if (dist(q, P[i]) < tol * 1.2) return { kind: 'casePt', id: run.id, i }; }
  const J = jambsOf(ui.sel); if (J) for (const e of [0, 1]) if (dist(q, J[e]) < Math.min(tol, dist(J[0], J[1]) * 0.35)) return { kind: 'jamb', id: ui.sel, end: e };
  for (const r of ui.rounds || []) if (dist(q, r.at) < tol) return { kind: 'round', r };
  if (w) {
    const P = centerline(w);
    if (dist(q, P[0]) < tol) return { kind: 'end', id: w.id, end: 0 };
    if (dist(q, P[P.length - 1]) < tol) return { kind: 'end', id: w.id, end: 1 };
    if (isSpline(w)) { const h = curveHandles(w).find((h) => dist(q, h.p) < tol); if (h) return { kind: 'via', id: w.id, i: h.i, add: h.add }; }
    else if (dist(q, pointAt(P, 0.5)) < tol) return { kind: 'mid', id: w.id };
  }
  const e = wallEndAt(q, tol); if (e) return { kind: 'end', ...e };
  return null;
}
// the points a curve runs through, and between each two a small one to pull out a new point (hidden when too close to grab)
function curveHandles(w) {
  const c = splineOf(w), n = c.at.length - 1, F = splineFrame(w), out = [], gap = 16 / view.scale;
  for (let i = 1; i < n; i++) out.push({ p: c.P[c.at[i]], i: i - 1 });
  for (let i = 0; i < n; i++) { const a = c.S[c.at[i]], b = c.S[c.at[i + 1]]; if (b - a > gap * 2) out.push({ p: F.at((a + b) / 2).p, i, add: true }); }
  return out;
}
function wallEndAt(q, tol) {
  let best = null;
  for (const o of Object.values(floorOf(state).walls)) for (const e of [0, 1]) { const d = dist(q, e ? [o.x2, o.y2] : [o.x1, o.y1]); if (d < tol && (!best || d < best.d)) best = { id: o.id, end: e, d }; }
  if (!best) return null;
  const w = state.walls[best.id], at = best.end ? [w.x2, w.y2] : [w.x1, w.y1];
  const n = Object.values(floorOf(state).walls).filter((o) => dist([o.x1, o.y1], at) < JOIN_EPS || dist([o.x2, o.y2], at) < JOIN_EPS).length;
  return { id: best.id, end: best.end, shared: n };
}
const tidy = (v) => (Math.abs(v - Math.round(v)) < 1e-6 ? Math.round(v) : Math.round(v * 1e6) / 1e6);
const onShellEdge = (p) => { if (state.shell.open) return false; const W = state.shell.w, H = state.shell.h, t = 0.6; return (Math.abs(p.x) < t || Math.abs(p.x - W) < t || Math.abs(p.y) < t || Math.abs(p.y - H) < t) && p.x > -t && p.y > -t && p.x < W + t && p.y < H + t; };

// the direction of travel of a wall that ends at point a, continued past it (for a tangent arc); null if none
function travelInto(a) {
  for (const o of Object.values(floorOf(state).walls).reverse()) {
    if (dist([o.x2, o.y2], a) < JOIN_EPS) return travelAt(o, 1);
    if (dist([o.x1, o.y1], a) < JOIN_EPS) return travelAt(o, 0).map((v) => -v);
  }
  return null;
}
// a new wall from a to b: straight, or (arc tool) an arc that leaves a tangent to whatever it continues from
function newWallOp(id, a, b, arc, into) {
  // a wall meant to be square is exactly square: a typed angle or a snap can leave one end a millionth of a cell off the other
  if (!arc) for (const k of [0, 1]) if (Math.abs(a[k] - b[k]) < 1e-4) { const on = Math.abs(a[k] - Math.round(a[k])) < 1e-4 ? Math.round(a[k]) : a[k]; a = [...a]; b = [...b]; a[k] = b[k] = on; }
  const op = { t: 'addWall', id, x1: a[0], y1: a[1], x2: b[0], y2: b[1], ...WALL_KINDS[ui.wallKind || 'wall'].set, ...drawThick(), ...(ui.drawH ? { height: ui.drawH } : {}) };
  if (!arc) return { op, tangent: false };
  const L = dist(a, b), k = into ? tangentBulge(a, b, into) : null;
  if (k != null && Math.abs(k) > 0.05 && Math.abs(k) <= L * 2) return { op: { ...op, bulge: Math.round(k * 1e4) / 1e4 }, tangent: true };
  return { op: { ...op, bulge: Math.round(L * 0.25 * 2) / 2 }, tangent: false };
}

// ---------- opening placement ----------
// Where an opening being dragged lands: on the wall under the pointer (its own wall if it is still near it),
// snapped to the middle of the free stretch or to 2 in steps from the face before it. Returns the op and its dimensions.
// the two sides of a picked door or window, in the middle of its wall: pulled, they make it wider or narrower
function jambsOf(id, s = state) { const o = id && (s.doors[id] || s.wins[id]), w = o && s.walls[o.wall]; if (!w || o.row || o.lock || o.hide) return null; const F = frame(w); return [F.at(o.s).p, F.at(o.s + o.width).p]; }
function pullOpening(kind, id, end, p) {
  const door = kind === 'door', o = door ? state.doors[id] : state.wins[id], F = frame(state.walls[o.wall]), to = F.along([p.x, p.y]), r = stretchTo(state, id, end, door ? caught(o, end, to) : to, { min: (door ? (o.up ? 60 : 18) : 6) / CELL_IN, max: 480 / CELL_IN, step: (altDown ? 0.25 : 2) / CELL_IN }); if (!r) return null;
  if (o.up && o.up !== 'slider' && bentIn(o.wall, r.s, r.width)) return { none: o.wall, why: BENT };
  const mk = (s0, s1) => { const a = F.at(s0), b = F.at(s1); return { a: a.p, b: b.p, n: [-a.n[0], -a.n[1]], text: ftInFrac((s1 - s0) * CELL_IN) }; }, dims = [[r.a, r.s], [r.s, r.s + r.width], [r.s + r.width, r.b]].filter(([a, b]) => b - a > 1e-6).map(([a, b]) => mk(a, b)), what = door ? (o.up ? 'Garage door' : 'Door') : 'Window';
  return { op: { t: door ? 'setDoor' : 'setWin', id, set: { s: Math.round(r.s * 1e6) / 1e6, width: Math.round(r.width * 1e6) / 1e6 }, label: `${what} ${fmtIn(Math.round(r.width * CELL_IN * 8) / 8)} wide` }, dims };
}
// where it is pulled to, caught lightly by a width doors come in: 9 and 16 ft for a car, 3 ft for a person
const CATCH = [28, 30, 32, 36, 60, 72], CATCH_UP = [96, 108, 120, 192, 216];
function caught(o, end, t) { const still = end ? o.s : o.s + o.width, w = Math.abs(t - still) * CELL_IN, c = (o.up ? CATCH_UP : CATCH).find((x) => Math.abs(x - w) <= (o.up ? 4 : 1.5)); return c && !altDown ? still + (end ? 1 : -1) * c / CELL_IN : t; }
// copy: the id of the copy that is carried, while the first stays where it is
function placeOpening(kind, id, p, copy = null) {
  const o = kind === 'door' ? state.doors[id] : state.wins[id], q = [p.x, p.y], reach = Math.max(1.5, 16 / view.scale);
  let target = null, bd = Infinity;
  for (const w of Object.values(floorOf(state).walls)) { const c = closest(centerline(w), q), d = c.d - (w.id === o.wall ? 0.5 : 0); if (c.d < reach && d < bd) { bd = d; target = w; } }
  if (!target) return null;
  const F = frame(target), pl = placeOn(state, target.id, F.along(q), o.width, { skip: copy ? null : id, tol: 8 / view.scale });
  if (!pl) return { none: target.id, ...(copy ? { why: 'no room for the copy here' } : {}) }; if (o.up && o.up !== 'slider' && target.id !== o.wall && bentIn(target.id, pl.s, o.width)) return { none: target.id, why: BENT };
  const set = { wall: target.id, s: Math.round(pl.s * 1e6) / 1e6 }; if (copy) return { op: openingCopyOp(state, id, set, copy), dims: dimsFor(F, pl, o.width) };
  return { op: { t: kind === 'door' ? 'setDoor' : 'setWin', id, set, label: `Moved a ${kind}` }, dims: dimsFor(F, pl, o.width) };
}
function dimsFor(F, pl, width) {
  const mk = (s0, s1) => { const a = F.at(s0), b = F.at(s1); return { a: a.p, b: b.p, n: [-a.n[0], -a.n[1]], text: ftInFrac((s1 - s0) * CELL_IN) }; };
  const out = [];
  if (pl.dims[0] > 1e-6) out.push(mk(pl.a, pl.s));
  if (pl.dims[1] > 1e-6) out.push(mk(pl.s + width, pl.b));
  if (pl.centred) out.forEach((d) => (d.text += ' · centred'));
  return out;
}
// how high the head of an opening can be: the top of its wall, or where it would meet the roof over it. At the least what it is, for one that already stands out of it
function headMost(o, s = state) {
  const w = s.walls[o.wall], G = w && wallsWith(s, A, w.id), H = w ? Math.min(wallHs(s, w), (G.clearIn ?? 1e4) + (G.up ? 0 : pastBy(s, w))) : 96; if (!w) return H; const K = cutLevel(s, G.geo, G.clearIn, { all: true }), r = K?.fit ? roomOver(K, G.geo.walls.get(w.id), o) : null; if (G.up) return r == null ? H : Math.min(H, Math.floor((o.head + r) * 8 + 1e-3) / 8); return r == null ? H : Math.floor((o.head + r) * 8 + 1e-3) / 8;
}
// how the next window or door is made, as the Opening tray says (studio/made.js)
const nextMade = (kind) => { const m = (ui.madeNext ||= { door: {}, window: { opens: 'hung' } })[kind]; return { ...(m && Object.keys(m).length ? { make: structuredClone(m) } : {}), ...(kind === 'door' && ui.madeGlass ? { glass: true } : {}), ...(kind === 'window' && ui.madeShape ? { shape: { ...ui.madeShape } } : {}), ...(kind === 'door' && ui.madeTop ? { shape: { ...ui.madeTop } } : {}) }; };
// what the Opening tray holds, as the edit that puts it at sc along a wall. null: no room there
const bentIn = (wallId, s, width) => { const w = state.walls[wallId]; return isCurved(w) && tooBent(bowAt(frame(w), s, width)); }, BENT = 'This garage door is straight and the wall curves. Pick Side-sliding, which follows the wall';
function inOp(kind, wallId, sc, id, tol = 8 / view.scale) {
  const w = state.walls[wallId], n = ui.openNext?.[kind]; if (!w || !n) return null; const foot = footAt(state, wallId), width = Math.min(n.width / CELL_IN, w.stands ? Math.max(1, frame(w).L - 2 * wallT(w) - 1) : Infinity), pl = placeOn(state, wallId, sc, width, { tol, z: w.stands ? null : upTo(kind === 'door' ? { head: n.head } : { sill: n.sill, head: n.head }) }); if (!pl || (kind === 'garage' && n.up !== 'slider' && bentIn(wallId, pl.s, width))) return null;
  if (kind === 'door') { const top = Math.min(n.head ?? 80, wallHs(state, w), state.clearH ?? 1e4); return { t: 'addDoor', id, wall: wallId, s: pl.s, width, swing: 1, hinge: 0, ...(n.head != null && Math.abs(n.head - 80) > 0.05 ? { head: top } : {}), ...nextMade('door') }; }
  if (kind === 'garage') {      // it opens into the room: the side of the wall that has one, when only one side does
    const F = frame(w), f = F.at(pl.s + width / 2), k = wallT(w) / 2 + 2, has = [1, -1].map((e) => { const r = roomUnder({ x: f.p[0] + f.n[0] * k * e, y: f.p[1] + f.n[1] * k * e }); return !!r && !r.out; });
    const d = { t: 'addDoor', id, wall: wallId, s: pl.s, width, swing: has[1] && !has[0] ? -1 : 1, hinge: 0, up: n.up, head: Math.min(n.head, wallHs(state, w), state.clearH ?? 1e4) }; if (n.up === 'slider') d.hinge = bestWay(state, d); return d;
  }
  // an opening in a guard or another wall lower than a person is a gap: there is no wall over it for an arch to spring in
  // in a wall that stands on a roof: as high as it is meant to be if there is room, and from the slope up
  if (w.para != null) { if (ui.noPara !== wallId) toast('A parapet takes no openings yet'); ui.noPara = wallId; return null; }
  if (w.stands) { if (kind === 'door') return null; const top = headMost({ wall: wallId, s: pl.s, width, sill: foot + 3, head: foot + 9 }) - 3, h = Math.max(6, Math.min(n.head - n.sill, top - foot - 6)); return { t: 'addWin', id, wall: wallId, s: pl.s, width, sill: top - h, head: top, glaze: 'curved', ...(kind === 'arch' ? { fill: 'none' } : nextMade('window')) }; }
  const head = Math.max(n.sill + 6, Math.min(n.head, headMost({ wall: wallId, s: pl.s, width, sill: n.sill, head: n.head }))), gap = w.kind === 'guard' || wallHs(state, w) < lv.COVER_MIN;
  return { t: 'addWin', id, wall: wallId, s: pl.s, width, sill: n.sill, head, glaze: 'curved', ...(kind === 'arch' ? { fill: 'none', ...(gap ? {} : { shape: { k: 'arch', rise: Math.min(n.width / 2, head - n.sill) } }) } : nextMade('window')) };
}
// why there is none
function noIn(kind, wallId, sc) { const width = ui.openNext[kind].width / CELL_IN, pl = placeOn(state, wallId, sc, width, { tol: 0 }); return kind === 'garage' && ui.openNext.garage.up !== 'slider' && pl && bentIn(wallId, pl.s, width) ? BENT : `No room for ${kind === 'arch' ? 'an arch' : kind === 'garage' ? 'a garage door' : `a ${kind}`} ${fmtIn(ui.openNext[kind].width)} wide on this wall`; }
const noLift = () => `No room for a lift door ${fmtIn(ui.liftLast?.door || liftDefaults().door)} wide on this wall`;
// The same two, square on (elevation.js): from is the side one looks from, 1 for the wall's own normal. A lift opens to whoever looks, so its shaft stands behind the wall
function putIn(kind, wallId, sc, id, from, tol) {
  if (kind === 'garage') return inOp(kind, wallId, sc, id, tol) || { say: noIn(kind, wallId, sc) };
  const st = { ...liftDefaults(), ...(ui.liftLast || {}), id }, r = hostAt(state, st, wallId, -from, sc, { tol }); return r ? { t: 'addStair', ...st, host: r.host, ...seatOf(state, st, r.host) } : { say: noLift() };
}
// a door or a lift slid along its wall, its middle near sc
function slideIn(id, sc, tol) {
  const o = state.doors[id], q = state.stairs?.[id]; if (locked(state, id)) return { say: 'Locked items stay. Press L to unlock them first.' };
  if (o) { const pl = placeOn(state, o.wall, sc, o.width, { skip: id, tol }); return pl && { t: 'setDoor', id, set: { s: Math.round(pl.s * 1e6) / 1e6 }, label: 'Moved a door' }; }
  if (!q?.host) return { say: 'This lift stands free of the wall. Move it on the plan' }; const r = hostAt(state, q, q.host.wall, q.host.face, sc, { tol }); return r && { t: 'setStair', id, set: { host: r.host, ...seatOf(state, q, r.host) }, label: 'Moved a lift' };
}
// a copy of a door or a window on the same wall, its middle near sc; null where there is no room for it
function twinIn(id, sc, nid, tol) { const o = state.doors[id] || state.wins[id], pl = o && placeOn(state, o.wall, sc, o.width, { tol }); return pl ? openingCopyOp(state, id, { wall: o.wall, s: Math.round(pl.s * 1e6) / 1e6 }, nid) : null; }
function placeIn(wallId, sc) {
  const kind = ui.setIn, id = rid(kind === 'door' || kind === 'garage' ? 'd' : 'n'), op = inOp(kind, wallId, sc, id); if (!op) { paint(); if (kind === 'door' && state.walls[wallId]?.stands) return toast('The walls of a dormer take windows, not doors'); return toast(noIn(kind, wallId, sc)); }
  if (kind === 'door') ui.doorW = op.width; ui.selSet.clear(); ui.sel = id; commit(op);
}
// what lies under the pointer while the Opening tool holds something: an opening wholly over or under what it holds is not in its way, so there the wall is meant
function underIn(p) { const n = ui.openNext?.[ui.setIn], z = n && upTo(ui.setIn === 'door' ? { head: n.head } : { sill: n.sill, head: n.head }), clear = (x) => { const o = state.doors[x.id] || state.wins[x.id]; if (!o || !z || isSolid(o)) return false; const q = upTo(o); return q[0] >= z[1] - 0.01 || q[1] <= z[0] + 0.01; }; return pickAll(p).filter((x) => !clear(x)); }
let tryingIn = '';
function hoverIn(p) {
  const L = underIn(p), c = !L[0] || L[0].kind === 'wall' ? L.find((x) => x.kind === 'wall') : null, op = c && ui.slow < 60 ? inOp(ui.setIn, c.id, frame(state.walls[c.id]).along([p.x, p.y]), 'tryin') : null, key = op ? JSON.stringify(op) : '';
  ui.hover = L[0] && L[0].kind !== 'wall' ? hoverHint(p) : null; cv.style.cursor = cursorFor(); if (key === tryingIn && (!key || preview)) return; tryingIn = key; if (op) previewOp(op); else { preview = null; paint(); renderTop(); }
}
function addOpening(kind, wallId, sc = null) {
  const w = state.walls[wallId]; if (!w) return;
  const F = frame(w), width = kind === 'door' ? ui.doorW || 5 : 6;
  const pl = placeOn(state, wallId, sc ?? F.L / 2, width, { tol: Infinity });
  if (!pl) return toast(`No room for a ${width * CELL_IN} in ${kind} on this wall`);
  const id = rid(kind === 'door' ? 'd' : 'n'); ui.sel = id;
  commit(kind === 'door' ? { t: 'addDoor', id, wall: wallId, s: pl.s, width, swing: 1, hinge: 0 } : { t: 'addWin', id, wall: wallId, s: pl.s, width, sill: 30, head: 84, glaze: 'curved' });
}
// a new width, kept centred where the opening was (or as near as the wall allows)
function resizeOpening(kind, id, width) {
  const o = kind === 'door' ? state.doors[id] : state.wins[id];
  const pl = placeOn(state, o.wall, o.s + o.width / 2, width, { skip: id, tol: 0, free: true });
  if (!pl) return toast(`A ${Math.round(width * CELL_IN)} in ${kind} doesn't fit on this wall`);
  if (kind === 'door' && !trying && !state.doors[id].up) ui.doorW = width;      // the next door is the same size
  const set = { width, s: pl.s };
  if (o.shape?.round) {      // it grows from its middle, and moves down where the wall ends over it
    const d = width * CELL_IN, base = footAt(state, o.wall), top = headMost(o), sill = Math.max(base, Math.min(top - d, (o.sill + o.head - d) / 2)); if (d > top - base + 0.01) return toast(`${fmtIn(d)} across is higher than this wall`); Object.assign(set, { sill, head: sill + d });
  }
  commit({ t: kind === 'door' ? 'setDoor' : 'setWin', id, set, label: `${kind === 'door' ? 'Door' : 'Window'} width ${Math.round(width * CELL_IN)} in` });
}

// the same size, or type, for many openings in one step. set: { width, sill, head } in inches, more: what else each gets. What does not fit stays as it was, and is said
function sizeAll(ids, set, more = null, label = null) {
  const s = structuredClone(state), ops = [], no = []; let locked = 0, rows = 0;
  for (const id of ids) {
    const door = !!s.doors[id], o = s.doors[id] || s.wins[id]; if (!o) continue; if (o.lock) { locked++; continue; } if (o.row) { rows++; if (more?.make !== undefined) ops.push({ t: 'setRow', id: o.row, set: { make: more.make } }); continue; }
    const w = s.walls[o.wall], put = { ...(more || {}) }, sill = door ? 0 : set.sill ?? o.sill, head = set.head ?? o.head ?? 80, top = door ? Math.min(wallHs(s, w), s.clearH ?? 1e4) : headMost({ ...o, sill, head }, s); if (head > top + 0.05 || head - sill < (door ? 60 : 6) || sill < 0) { no.push(id); continue; }
    if (set.width != null && Math.abs(set.width / CELL_IN - o.width) > 1e-6) { const pl = set.width >= (door ? 18 : 6) && placeOn(s, o.wall, o.s + o.width / 2 + (set.shift || 0) / CELL_IN, set.width / CELL_IN, { skip: id, tol: 0, free: true, z: upTo(door ? { head } : { sill, head }) }); if (!pl) { no.push(id); continue; } put.width = set.width / CELL_IN; put.s = pl.s; }
    if (!door && set.sill != null) put.sill = sill; if (set.head != null) put.head = head; Object.assign(o, put); ops.push({ t: door ? 'setDoor' : 'setWin', id, set: put });
  }
  const n = ops.length, say = [no.length && `${no.length} left as ${no.length > 1 ? 'they were: there is' : 'it was: there is'} no room for that size`, locked && `${locked} locked`, rows && set.width != null | set.sill != null | set.head != null && `${rows} in a row: change ${rows > 1 ? 'their' : 'its'} size square on`].filter(Boolean).join('. ');
  if (n) commit(n > 1 ? { t: 'batch', ops, label: label || `Same size for ${n}` } : { ...ops[0], label: label || 'Changed its size' }); if (say) toast(say); return n;
}

// ---------- round a corner ----------
// For the selected straight wall: a handle inside each corner it makes with another straight wall (an L).
function roundHandles() {
  const w = ui.sel && state.walls[ui.sel]; if (!w || isCurved(w)) return [];
  const out = [];
  for (const e of [0, 1]) {
    const p = e ? [w.x2, w.y2] : [w.x1, w.y1], q = e ? [w.x1, w.y1] : [w.x2, w.y2];
    const ends = [];
    for (const o of Object.values(floorOf(state).walls)) if (o.id !== w.id && !isCurved(o)) for (const oe of [0, 1]) if (dist(oe ? [o.x2, o.y2] : [o.x1, o.y1], p) < JOIN_EPS) ends.push({ o, oe });
    if (ends.length !== 1) continue;    // only a plain corner of two walls
    const { o, oe } = ends[0], qo = oe ? [o.x1, o.y1] : [o.x2, o.y2];
    const ua = unit(sub2(q, p)), ub = unit(sub2(qo, p)), c = ua[0] * ub[0] + ua[1] * ub[1];
    if (c < -0.996 || c > 0.94) continue;
    const d = unit([ua[0] + ub[0], ua[1] + ub[1]]), off = 16 / view.scale;
    out.push({ at: [p[0] + d[0] * off, p[1] + d[1] * off], d, corner: p, ua, ub, half: Math.acos(c) / 2, a: w.id, ea: e, b: o.id, eb: oe });
  }
  return out;
}
const sub2 = (a, b) => [a[0] - b[0], a[1] - b[1]], unit = (v) => { const l = Math.hypot(v[0], v[1]) || 1; return [v[0] / l, v[1] / l]; };

// ---------- pointer ----------
// The pointer is an explicit state machine; ui.state names the state for the cursor, the tests and the status line:
//   idle · hover · drawing (a drag that draws a wall) · chain (click-click drawing) · box (selection rectangle) ·
//   drag:<what> (moving an end, a wall, an opening, furniture, a selection, a handle) · pan · pinch (two fingers)
// Rules: the select tool never draws; pressing a handle edits it and starts nothing else; Esc cancels whatever is not
// committed and puts the model back; Enter applies a typed number; keys typed into a field never reach the plan.
const DRAWS = new Set(['wall', 'arc', 'curve']);
// shapes under the hand (shapetool.js). The plan's pointer is offered to it first while its tray is open or a shape is picked
// columns and beams under the hand (frametool.js): offered the pointer in the same way
let frames = null; const framing = () => !!frames && !ui.in3d && (ui.tool === 'frame' || (ui.tool === 'select' && (frames.open || !!frames.id)) || hasFrame(state) || !!state.grids);      // an end with nothing under it is marked whatever tool is open
let ground = null, shapes = null, pull = null; const shaping = () => !!shapes && !ui.in3d && (shapes.open ? ui.tool === 'shape' || ui.tool === 'select' : ui.tool === 'select' && !!shapes.id);
let drag = null, spaceDown = false, altDown = false, lockDir = null, chain = null;   // chain: click-click drawing { a, into, lastLen }
let lastPointerType = 'mouse';
const touches = new Map();      // active touch pointers, for pinch and two-finger pan
let pinch = null;
const setState = (s) => { ui.state = s; cv.dataset.state = s; if (s === 'drawing' || s === 'chain') queueMicrotask(() => studio?.start()); };
setState('idle');
const CURSOR = { idle: 'default', hover: 'pointer', drawing: 'crosshair', chain: 'crosshair', box: 'crosshair', pan: 'grabbing', pinch: 'grabbing' };
function cursorFor() {
  if (ui.state && ui.state.startsWith('drag')) return 'grabbing';
  if (spaceDown) return 'grab';
  if (ui.tool !== 'select') return 'crosshair'; if (ui.setIn && !ui.hover) return 'crosshair';
  if (ui.hover) return /drag|move/.test(ui.hover.text) ? 'grab' : 'pointer';
  return CURSOR[ui.state] || 'default';
}
// Neighbours' parcel lines pull on the pointer only when the view is close enough to tell them apart (the snap reach is
// 2 ft or less on the ground). Zoomed out over a whole block they would drag every click onto someone else's corner.
const snapLines = () => { const L = (TOL.point / view.scale <= 4 ? ui.ctxLines : ui.lotLines) || [], G = state.grids; if (!G) return L; if (ui.gridSnap?.L !== L || ui.gridSnap.G !== JSON.stringify(G)) ui.gridSnap = { L, G: JSON.stringify(G), all: [...L, ...Object.values(G).flatMap(pathsOf)] }; return ui.gridSnap.all; };
// the grid is 6 in; zoomed in close enough to see them, 3 in and then 1 in steps
const snapTo = (v, g) => Math.round(Math.round(v / g) * g * 1e6) / 1e6;
const gridStep = (k = view.scale) => (ui.gridIn > 0 ? ui.gridIn / CELL_IN : k >= 40 ? 1 / 6 : k >= 20 ? 0.5 : 1);
function snapPoint(p, from = null, { free = false, skip = null, skipPt = null, also = null, scale = view.scale } = {}) {
  if (also && !altDown) for (const q of also) if (dist(q, [p.x, p.y]) < SNAP_PX / view.scale) return { x: q[0], y: q[1], kind: 'end', label: 'First point' };
  return infer(p, { geo: A.geo.walls, walls: floorOf(state).walls, scale, grid: gridStep(scale), from, refs: ui.refs || [], lastLen: chain?.lastLen ?? null,
    skip, skipPt, free: free || altDown, lock: lockDir && from ? { d: lockDir } : null, touch: lastPointerType === 'touch',
    cs: ui.cs, lines: snapLines(), lineDirs: lineDirs(), dirPick: from ? ui.dirPick || 0 : 0 });
}
// points a drawing remembers (AutoCAD's acquired points, SketchUp's hovered inference points): every vertex of the
// chain, and wall ends, midpoints and crossings the pointer rests on. Guides run through them.
function acquire(pt) { if (!pt) return; const r = ui.refs || (ui.refs = []); if (r.some((q) => dist(q, pt) < 1e-6)) return; r.push(pt); if (r.length > 8) r.shift(); }
let dwell = null;
function noteHover(sn) {
  if (sn && sn.kind === 'online') {     // resting on a parcel line acquires its direction (parallel, perpendicular, its extension)
    const q = [sn.x, sn.y], ln = (ui.ctxLines || []).find((l) => closest(l.P, q).d < 1e-6);
    if (ln && ln.kind === 'parcel' && !ln.curve && !(ui.refLines || []).includes(ln)) { clearTimeout(dwell?.t); dwell = { pt: q, t: setTimeout(() => { ui.refLines = [...(ui.refLines || []), ln].slice(-3); paint(); }, 300) }; }
    return;
  }
  if (!sn || !['end', 'mid', 'cross', 'center'].includes(sn.kind)) { clearTimeout(dwell?.t); dwell = null; return; }
  const pt = [sn.x, sn.y]; if (dwell && dist(dwell.pt, pt) < 1e-6) return;
  clearTimeout(dwell?.t); dwell = { pt, t: setTimeout(() => { acquire(pt); paint(); }, 250) };
}

// ---------- picking ----------
// Everything under the pointer, best first: openings (a door by its opening, leaf or swing; a window by its symbol),
// then furniture, then walls. Tolerances are screen pixels: thin things stay easy to hit, big things don't grow.
// ---------- the stair tool (T) ----------
// Click where the stair starts (the middle of its first riser), then click the way it climbs. Both clicks go through
// the inference engine, so the foot snaps to walls and lot lines and the direction runs along a wall, a lot line or the
// construction axes. The ghost is the whole stair, planned from the code and this level's floor-to-floor height.
// a lift's door clicked onto a wall: the car stands against that wall's inside face
function liftSeat([x, y], a) {
  for (const g of A.geo.walls.values()) { const c = closest(g.P, [x, y]); if (c.d < g.t / 2 - 1e-6) { const k = g.t / 2 - c.d; return [x + Math.cos(a) * k, y + Math.sin(a) * k]; } }
  return [x, y];
}
const lifting = () => ui.tool === 'lift' || ui.tool === 'escalator';
function stairGhostAt(foot, a) {
  if (ui.tool === 'escalator') return escPlan({ id: 'ghost', ...escDefaults(), ...(ui.escLast || {}), x: foot[0], y: foot[1], a }, curHeight(), curOver());
  return liftPlan({ id: 'ghost', ...liftDefaults(), ...(ui.liftLast || {}), x: liftSeat(foot, a)[0], y: liftSeat(foot, a)[1], a });
}
// ---- the stair tool: a stair is drawn run by run (stairs.js runsPlan) ----
// Click where a run's first riser stands, then where its last tread ends: it gets as many risers as fit, never more than are
// left. Then click where the next run starts (a landing forms between) and where it ends, and so on. When every riser the
// level's height needs is drawn the stair is made; Enter makes it sooner (the last run takes the rest), Backspace takes the
// last run back, Esc drops it all. ui.stairDraft = { runs: [{ s, w, n }], start, hint } in plan cells.
const stairLook = () => ({ ...stairDefaults(), ...runsDefaults(), ...(ui.stairLast || {}), ...(ui.stairDraft?.width ? { width: ui.stairDraft.width } : {}) });
// a stair drawn run by run beside a wall, or between two, stands against their faces (stairseat.js). Alt: just where it is drawn. With sides of its own, those stand against them
function wallFit(st) {
  if (!st || altDown || !A?.geo) return st; const full = { id: 'ghost', ...(ui.stairLast?.build && !st.build ? pull.dressed(st).st : st) }, q = wallSeat(state, A.geo, full, curHeight(), curOver()); if (!q) return st;
  const { runs, ...set } = q.set; return { ...st, ...set, ...(runs ? { runs: st.runs.map((r, k) => ({ ...r, a: runs[k].a, b: runs[k].b })) } : {}), fits: q.sides };
}
const fitSay = (st) => (st?.fits ? `, ${st.fits > 1 ? `${fmtIn(st.width)} between the walls` : 'against the wall'}` : '');
const levelOver = () => stack?.levels[stack.cur + 1]?.name || 'the level you add above';
const stairNeed = () => { const d = stairLook(); return Math.max(2, Math.ceil(curHeight() / (d.riser || RULES.stairRiser.value) - 1e-9)); };
function draftStair(runs, extra = null, fit = false) {
  const all = extra ? [...runs, extra] : runs; if (!all.length) return null; const d = stairLook(), o = all[0].s, a = Math.atan2(all[0].w[1], all[0].w[0]), U = all[0].w, V = [-U[1], U[0]];
  const loc = all.map((r) => { const q = [r.s[0] - o[0], r.s[1] - o[1]]; return { a: +(q[0] * U[0] + q[1] * U[1]).toFixed(6), b: +(q[0] * V[0] + q[1] * V[1]).toFixed(6), d: +Math.atan2(r.w[0] * V[0] + r.w[1] * V[1], r.w[0] * U[0] + r.w[1] * U[1]).toFixed(9), n: r.n, ...(r.c ? { c: +r.c.toFixed(9) } : {}), ...(r.line ? { line: r.line } : {}) }; });
  return { shape: 'runs', x: +o[0].toFixed(6), y: +o[1].toFixed(6), a, width: d.width, tread: d.tread, ...(d.riser ? { riser: d.riser } : {}), runs: loc, mat: d.mat, body: d.body || 'solid', rail: { ...d.rail } };
}
const runsLeft = () => stairNeed() - (ui.stairDraft?.runs || []).reduce((a, r) => a + r.n, 0);
// a way to climb: straight on, square to the first run, or at 15° steps when it is clearly not
function runWay(from, p) {
  const r0 = ui.stairDraft.runs[0], base = r0 ? Math.atan2(r0.w[1], r0.w[0]) : (ui.cs?.a || 0), raw = Math.atan2(p[1] - from[1], p[0] - from[0]);
  const rel = raw - base, q = Math.round(rel / (Math.PI / 2)) * (Math.PI / 2), k = Math.abs(Math.atan2(Math.sin(rel - q), Math.cos(rel - q))) < 0.21 || altDown ? q : Math.round(rel / (Math.PI / 12)) * (Math.PI / 12), an = base + k;
  return [Math.cos(an), Math.sin(an)];
}
// where the next run can start: the places that make a square landing, beside the last run or straight on from it
function nextStarts() {
  const r = ui.stairDraft.runs.at(-1); if (!r) return []; const d = stairLook(), W = d.width / CELL_IN, hw = W / 2, T = d.tread / CELL_IN, L = (r.n - 1) * T, { e, we: rw, ve: v } = runEnd(r.s, r.w, r.c || 0, L), B = W + (pull.look().build ? 1 : 0);      // side by side, a stair with sides or a rail of its own keeps 6 in between its runs
  const P = (a, b) => [e[0] + rw[0] * a + v[0] * b, e[1] + rw[1] * a + v[1] * b];
  return [{ p: P(T, 0), w: rw, say: 'Carry on, no landing' }, { p: P(hw, hw), w: v, say: 'Turn right' }, { p: P(hw, -hw), w: [-v[0], -v[1]], say: 'Turn left' }, { p: P(0, B), w: [-rw[0], -rw[1]], say: 'Turn back, right' }, { p: P(0, -B), w: [-rw[0], -rw[1]], say: 'Turn back, left' }, { p: P(W, 0), w: rw, say: 'Straight on' }];
}
// a lift goes on a wall as a door does: the wall the pointer is at, the shaft on the side it points to. null: no wall there. room: false when its door does not fit on it
function liftOn(p, id) {
  if (ui.tool !== 'lift' || ui.stairDraft) return null; let best = null; const reach = (lastPointerType === 'touch' ? 24 : 14) / view.scale;
  for (const g of A.geo.walls.values()) { if (!canHost(state.walls[g.id])) continue; const d = closest(g.P, [p.x, p.y]).d - g.t / 2; if (d < reach && (!best || d < best.d)) best = { id: g.id, d }; } if (!best) return null;
  const st = { ...liftDefaults(), ...(ui.liftLast || {}), id }, r = aimAt(state, st, best.id, [p.x, p.y], { tol: 8 / view.scale }); return r ? { room: true, op: { t: 'addStair', ...st, host: r.host, ...seatOf(state, st, r.host) } } : { room: false };
}
let liftKey = '';
function stairHover(p) {
  if (ui.tool === 'lift' && !ui.stairDraft) {
    const on = liftOn(p, 'tryin'), key = on?.op ? JSON.stringify(on.op) : ''; ui.liftWall = !!on; if (on) { ui.snap = null; ui.stairGhost = on.op && ui.slow >= 60 ? liftPlan(on.op) : null; if (on.op && ui.slow < 60) { if (key !== liftKey || !preview) { liftKey = key; previewOp(on.op); } } else { preview = null; paint(); } return; }
    if (preview) { preview = null; renderTop(); } liftKey = '';
  }
  if (lifting()) { if (!ui.stairDraft) { const sn = snapPoint(p); ui.snap = sn; ui.stairGhost = stairGhostAt([sn.x, sn.y], ui.cs?.a || 0); } else { const f = ui.stairDraft.foot, sn = snapPoint(p, f); ui.snap = sn; if (dist(f, [sn.x, sn.y]) > 0.5) ui.stairDraft.a = Math.atan2(sn.y - f[1], sn.x - f[0]); ui.stairGhost = stairGhostAt(f, ui.stairDraft.a); } paint(); return; }
  if (ui.stairFree) { pull.soon(() => { if (pull.free) pull.hover(p); }); return; }      // along a free line (stairpull.js)
  const D = ui.stairDraft, d = stairLook(), T = d.tread / CELL_IN, q = [p.x, p.y]; ui.stairTip = null;
  if (!D || !D.start) {
    let at = null;
    if (D) { const near = nextStarts().map((c) => ({ ...c, k: dist(c.p, q) })).sort((a, b) => a.k - b.k)[0]; if (near && near.k < Math.max(d.width / CELL_IN * 0.45, 10 / view.scale)) { at = near; ui.snap = { x: near.p[0], y: near.p[1], kind: 'end', label: near.say }; } }
    if (!at) { const sn = snapPoint(p); ui.snap = sn; at = { p: [sn.x, sn.y] }; }
    if (D) D.next = at;
    ui.stairGhost = D?.runs.length ? stairPlan({ id: 'ghost', ...draftStair(D.runs) }, curHeight(), curOver(), { draft: true }) : null;
    ui.stairTip = { at: at.p, text: D ? `${runsLeft()} risers to go: click where the next run starts` : `${stairNeed()} risers up to ${levelOver()}: click where the first riser stands` };
    paint(); return;
  }
  const left = runsLeft();
  if (D.end || (ui.stairBent && D.hint && dist(D.start, q) > 0.75)) {   // a bent run: from its start to the end clicked, bowing out through the pointer (a three-point arc); carried on from a run, it leaves the way that run ends (a tangent arc to the pointer)
    const arc = D.end ? arcRun(D.start, D.end, q) : tangentArc(D.start, D.hint, q); let c = arc?.c || 0;
    const n = Math.max(2, Math.min(left, Math.round((arc?.L || 0) / T) + 1)), Lr = (n - 1) * T;
    if (arc && c && !altDown) { const snapTo = Math.round((c * Lr) / (Math.PI / 12)) * (Math.PI / 12); if (snapTo) c = snapTo / Lr; }   // the turn of the risers it gets, in 15° steps (Alt: free)
    D.cur = { s: D.start, w: arc?.w || [1, 0], n, ...(c ? { c } : {}) }; ui.snap = null;
    ui.stairGhost = stairPlan({ id: 'ghost', ...wallFit(draftStair(D.runs, D.cur)) }, curHeight(), curOver(), { draft: true });
    const end = runEnd(D.start, D.cur.w, c, (n - 1) * T).e;
    ui.stairTip = { at: end, text: `${n} risers turning ${Math.round(Math.abs(c * (n - 1) * T) * 180 / Math.PI)}°${left - n > 0 ? `, ${left - n} to go` : ': the top'}` };
    paint(); return;
  }
  const w = dist(D.start, q) < 0.75 ? D.hint || D.runs.at(-1)?.w || [Math.cos(ui.cs?.a || 0), Math.sin(ui.cs?.a || 0)] : runWay(D.start, q), L = Math.max(0, (q[0] - D.start[0]) * w[0] + (q[1] - D.start[1]) * w[1]), n = Math.max(2, Math.min(left, Math.round(L / T) + 1));
  D.cur = { s: D.start, w, n }; ui.snap = null;
  const fit = wallFit(draftStair(D.runs, D.cur)); ui.stairGhost = stairPlan({ id: 'ghost', ...fit }, curHeight(), curOver(), { draft: true });
  const e = [D.start[0] + w[0] * (n - 1) * T, D.start[1] + w[1] * (n - 1) * T];
  ui.stairTip = { at: e, text: ui.stairBent ? `${n} risers: click where the run ends, then bow it out` : `${n} risers${left - n > 0 ? `, ${left - n} to go` : ': the top'}${fitSay(fit)}` };
  paint();
}
function stairClick(p) {
  if (ui.tool === 'escalator' && ui.stairDraft) {
    const { foot, a } = ui.stairDraft, id = rid('es'); ui.stairDraft = null; ui.stairGhost = null; ui.snap = null; commit({ t: 'addStair', id, ...escDefaults(), ...(ui.escLast || {}), x: +foot[0].toFixed(6), y: +foot[1].toFixed(6), a });
    setTool('select'); selectIds([id]); toast(stack.levels[stack.cur + 1] ? `Escalator to ${stack.levels[stack.cur + 1].name}` : 'Escalator drawn: it arrives at the level you add above'); return;
  }
  if (lifting()) {
    const on = liftOn(p, rid('lf')); if (on) {
      preview = null; liftKey = ''; ui.stairGhost = null; ui.snap = null; if (!on.room) { paint(); return toast(noLift()); }
      commit(on.op); setTool('select'); selectIds([on.op.id]); const n = stack.levels.length - stack.cur; toast(n > 1 ? `Lift to the top: ${n} levels` : 'Lift drawn: it serves every level you add above'); return;
    }
    if (!ui.stairDraft) { const sn = snapPoint(p); ui.stairDraft = { foot: [sn.x, sn.y], a: ui.cs?.a || 0 }; stairHover(p); return; }
    const { foot: f0, a } = ui.stairDraft, foot = liftSeat(f0, a), id = rid('lf'); ui.stairDraft = null; ui.stairGhost = null; ui.snap = null;
    commit({ t: 'addStair', id, ...liftDefaults(), ...(ui.liftLast || {}), x: +foot[0].toFixed(6), y: +foot[1].toFixed(6), a });
    setTool('select'); selectIds([id]); const n = stack.levels.length - stack.cur; toast(n > 1 ? `Lift to the top: ${n} levels` : 'Lift drawn: it serves every level you add above'); return;
  }
  if (ui.stairFree) { pull.click(p); return; }
  if (!ui.stairDraft) ui.stairDraft = { runs: [] };
  const D = ui.stairDraft;
  if (!D.start) { stairHover(p); D.start = ui.snap ? [ui.snap.x, ui.snap.y] : [p.x, p.y]; D.hint = D.next?.w || null; stairHover(p); return; }
  stairHover(p); if (!D.cur) return;
  if (ui.stairBent && !D.end && !D.hint) { const sn = snapPoint(p); D.end = [sn.x, sn.y]; stairHover(p); return; }   // a bent run: its end, then how far it bows
  D.runs.push(D.cur); D.start = null; D.cur = null; D.end = null;
  if (D.runs.length === 1) { const q = wallFit(draftStair(D.runs)); if (q.fits) { D.runs[0] = { ...D.runs[0], s: [q.x, q.y] }; D.width = q.width; } }      // what comes next goes on from where it stands
  const left = runsLeft(); if (left < 2) { D.runs.at(-1).n += left; finishStair(); return; }
  stairHover(p);
}
// a round wall, for a round atrium, room or column: click its centre, then how far out it goes. It is made of two half
// circles that meet end to end (a wall is one arc), of the kind and thickness the wall tool has in hand. The radius keeps to
// the grid (Alt: free).
function circleOp(c, r) {
  const id1 = rid('w'), id2 = rid('w'), a = [c[0] - r, c[1]], b = [c[0] + r, c[1]], k = { ...WALL_KINDS[ui.wallKind || 'wall'].set, ...drawThick(), ...(ui.drawH ? { height: ui.drawH } : {}) };
  return { t: 'batch', ops: [{ t: 'addWall', id: id1, x1: a[0], y1: a[1], x2: b[0], y2: b[1], bulge: r, ...k }, { t: 'addWall', id: id2, x1: b[0], y1: b[1], x2: a[0], y2: a[1], bulge: r, ...k }], label: `Drew a circle ${ftIn(Math.round(r * 2 * CELL_IN))} across` };
}
function circleRadius(p) { const c = ui.circle.c, raw = dist(c, [p.x, p.y]), g = gridStep(); return altDown ? +raw.toFixed(4) : Math.max(g, Math.round(raw / g) * g); }
function circleHover(p) {
  if (!ui.circle) { ui.snap = snapPoint(p); ui.hover = { x: ui.snap.x, y: ui.snap.y, text: 'click the middle of the circle' }; paint(); return; }
  const r = circleRadius(p); ui.snap = null; ui.hover = { x: p.x, y: p.y, text: `${ftIn(Math.round(r * 2 * CELL_IN))} across` }; previewOp(circleOp(ui.circle.c, r));
}
function circleClick(p) {
  if (!ui.circle) { const sn = snapPoint(p); ui.circle = { c: [sn.x, sn.y] }; circleHover(p); return; }
  const r = circleRadius(p); if (r < 0.5) return; const op = circleOp(ui.circle.c, r); ui.circle = null; preview = null; ui.hover = null; commit(op); studio?.tray?.say?.();
}
// a room in one go: click a corner and the one across from it, drag from one to the other, or type both sides (40 x 30). Its sides run along the axes, so it is square however the hand goes.
// Where a side lies on a wall that stands there already, that wall is the side. ui.room = { a, w, h }: the first corner, and how far it goes along each axis (cells)
function roomOp(a, w, h) {
  const u = ui.cs?.u || [1, 0], v = ui.cs?.v || [0, 1], at = (i, j) => [a[0] + u[0] * i + v[0] * j, a[1] + u[1] * i + v[1] * j], P = [a, at(w, 0), at(w, h), at(0, h)], ops = [];
  P.forEach((p, i) => {
    const q = P[(i + 1) % 4], L = dist(p, q), t = unit(sub2(q, p)), along = (e) => (e[0] - p[0]) * t[0] + (e[1] - p[1]) * t[1], off = (e) => Math.abs((e[0] - p[0]) * t[1] - (e[1] - p[1]) * t[0]);
    const there = Object.values(floorOf(state).walls).filter((o) => !isCurved(o) && !o.stands && o.para == null && off([o.x1, o.y1]) < 0.02 && off([o.x2, o.y2]) < 0.02).map((o) => [along([o.x1, o.y1]), along([o.x2, o.y2])].sort((x, y) => x - y)).sort((x, y) => x[0] - y[0]);
    let from = 0; const draw = (to) => { if (to - from > 0.05) ops.push(newWallOp(rid('w'), [p[0] + t[0] * from, p[1] + t[1] * from], to === L ? q : [p[0] + t[0] * to, p[1] + t[1] * to], false).op); };
    for (const [x, y] of there) { if (y <= from || x >= L) continue; draw(x); from = Math.max(from, y); } draw(L);
  });
  if (!ops.length) return { say: 'Walls stand on all four sides already' }; let say = null;
  if (ui.drawOn === 'out') { const s = cloneState(state); for (const o of ops) applyOp(s, o); const r = outsideOp(s, analyze(s, aopts(s)), ops.map((o) => o.id)); say = r?.say || null; for (const q of r?.op?.ops || []) Object.assign(ops.find((o) => o.id === q.id), q.set); }      // the outline is the outside of the house: the walls go in at once, so it is one step
  return { op: { t: 'batch', ops, label: `Drew a room ${fmtIn(Math.abs(w) * CELL_IN)} × ${fmtIn(Math.abs(h) * CELL_IN)}` }, say };
}
const ROOM_MIN = 2;      // cells: a room is at least a foot each way
function roomHover(p) {
  const R = ui.room, sn = snapPoint(p); ui.snap = sn; noteHover(sn); if (!R) { ui.hover = null; paint(); return; }
  const u = ui.cs?.u || [1, 0], v = ui.cs?.v || [0, 1], d = [sn.x - R.a[0], sn.y - R.a[1]], g = gridStep(), step = (n) => (sn.kind === 'grid' ? Math.round(n / g) * g : n); R.w = step(d[0] * u[0] + d[1] * u[1]); R.h = step(d[0] * v[0] + d[1] * v[1]);
  R.op = null; ui.hover = { x: p.x, y: p.y, text: `${fmtIn(Math.abs(R.w) * CELL_IN)} × ${fmtIn(Math.abs(R.h) * CELL_IN)}` }; if (Math.min(Math.abs(R.w), Math.abs(R.h)) < ROOM_MIN) { preview = null; paint(); return; }
  const r = roomOp(R.a, R.w, R.h); R.op = r.op; R.say = r.say; if (r.op) previewOp(r.op); else { preview = null; ui.hover.text = r.say; paint(); }
}
// the walls are made and the hand goes on with a straight wall, to divide the room. again (Shift): another room
function roomMake(op, say, again) {
  ui.room = null; ui.numeric = null; preview = null; ui.hover = null; ui.snap = null; ui.refs = null; setState('idle'); if (!commit(op)) return; if (say) toast(say); if (!again) setTool('wall'); studio?.tray?.sync?.();
  const r = cv.getBoundingClientRect(); if (op.ops.some((o) => [[o.x1, o.y1], [o.x2, o.y2]].some(([x, y]) => document.elementFromPoint(r.left + x * view.scale + view.ox, r.top + y * view.scale + view.oy) !== cv))) { fit(); paint(); }      // typed, it can run on under the tray or off the page: then all of it is brought into view
}
function roomDrop() { ui.room = null; ui.numeric = null; preview = null; ui.hover = null; ui.refs = null; paint(); studio?.sync(); }
// the stair as drawn so far becomes the stair: the last run takes any risers not drawn yet
function finishStair() {
  const D = ui.stairDraft; if (!D?.runs.length) { ui.stairDraft = null; ui.stairGhost = null; ui.stairTip = null; paint(); return false; }
  const st = draftStair(D.runs), id = rid('st'); st.runs = st.runs.map((r, k, all) => (k === all.length - 1 ? { ...r, n: fitRuns(all.map((x) => x.n), stairNeed()).at(-1) } : r)); const { fits, ...at } = wallFit(st); Object.assign(st, at);
  ui.stairDraft = null; ui.stairGhost = null; ui.snap = null; ui.stairTip = null;
  commit(ui.stairLast?.build ? pull.added(pull.dressed(st).st, id) : { t: 'addStair', id, ...st }); setTool('select'); selectIds([id]);
  const pl = (A.stairs || []).find((x) => x.id === id); const no = pl && pull.saying(pl); if (no) toast(no); else if (pl && !pl.esc) toast(`Stair: ${stairSummary(pl)}, climbing ${Math.round(pl.rise)} in to ${levelOver()}`);
  studio?.tray?.say?.(); return true;
}
function stairBack() { const D = ui.stairDraft; if (!D) return false; if (D.end) D.end = null; else if (D.start) D.start = null; else D.runs.pop(); D.cur = null; if (!D.runs.length) D.width = null; if (!D.runs.length && !D.start) ui.stairDraft = null; ui.stairGhost = null; ui.stairTip = null; paint(); studio?.tray?.say?.(); return true; }
// ---- closets and cabinets, drawn as one line along the walls (casework.js) ----
// Press on a wall and drag, or click where it starts and where it ends: it follows the faces of the walls and turns every corner between them.
// On open floor every click adds a side, and Enter, a double-click or a second click in the same place ends it. ui.caseDraft = { pts, on, was }: the
// line so far, the place on a wall its last point stands on, and the steps before it, for Backspace. Nothing is added to the drawing until it ends.
const caseLook = (kind = ui.caseKind || 'closet') => ({ ...caseStart(kind), ...(ui.caseLast?.[kind] || {}) });
let faceSet = null;
function wallFaces() { const geo = A.geo; if (faceSet?.geo !== geo) { const W = [...geo.walls.values()]; faceSet = { geo, R: W.length ? union(W.flatMap((w) => [...w.rings, ...w.openings.flatMap((o) => o.rings)].map((r) => (ringArea(r) < 0 ? [...r].reverse() : r)))) : [] }; } return faceSet.R; }
function caseSpot(p, from = null) {
  const q = [p.x, p.y], f = altDown ? null : onFace(wallFaces(), q, (lastPointerType === 'touch' ? 24 : 16) / view.scale, gridStep()); if (f) return f; if (altDown) return { p: q };
  const g = gridStep(); if (!from) return { p: q.map((v) => snapTo(v, g)) }; const a = ui.cs?.a || 0, raw = Math.atan2(q[1] - from[1], q[0] - from[0]) - a, sq = Math.round(raw / (Math.PI / 4)) * (Math.PI / 4), an = Math.abs(raw - sq) < 0.2 ? sq + a : raw + a, L = snapTo((q[0] - from[0]) * Math.cos(an) + (q[1] - from[1]) * Math.sin(an), g); return { p: [from[0] + Math.cos(an) * L, from[1] + Math.sin(an) * L] };
}
const lengthOf = (P) => P.reduce((a, q, i) => (i ? a + dist(P[i - 1], q) : 0), 0);
function caseLeg(D, h, exact = null) {
  const R = D.on && h.r === D.on.r ? wallFaces()[h.r] : null, a = D.pts[D.pts.length - 1]; if (R) { const w = wayRound(R, D.on, h, D.way); if (exact == null) D.way = w; return alongFace(R, D.on, exact == null ? w : { ...w, len: exact }); }
  D.way = null; if (exact == null) return [a, h.p]; const l = dist(a, h.p) || 1; return [a, [a[0] + ((h.p[0] - a[0]) * exact) / l, a[1] + ((h.p[1] - a[1]) * exact) / l]];
}
function caseRun(D, leg) { const pts = caseLine([...D.pts, ...leg.slice(1)]), free = pts.length > 1 ? freeSide(pts, wallFaces(), D.toward) : 1; return { ...caseLook(), pts, side: D.flip ? -free : free }; }
const caseSays = (c, Q) => (Q.say ? Q.say : `${fmtIn(Math.round(Q.length * 2) / 2)}${Q.corners.length ? ` · ${Q.corners.length} corner${Q.corners.length > 1 ? 's' : ''}` : ''}`);
function caseHover(p) {
  const D = ui.caseDraft, h = caseSpot(p, D?.pts.at(-1)); ui.snap = null; if (!D) { ui.caseGhost = null; ui.stairTip = { at: h.p, text: h.r != null ? (h.corner ? 'Start in this corner' : 'Start on this wall') : 'Start here' }; ui.caseAt = h; paint(); return; }
  const leg = caseLeg(D, h); D.here = h; D.leg = lengthOf(leg); const c = caseRun(D, leg); if (c.pts.length < 2) { ui.caseGhost = null; ui.stairTip = { at: h.p, text: 'Now where it ends: it turns the corners by itself' }; paint(); return; }
  const Q = solveCase(c); ui.caseGhost = { id: 'ghost', c, Q }; ui.caseAt = h; ui.stairTip = { at: h.p, text: caseSays(c, Q) }; paint();
}
function caseTake(p, { more = false, end = false } = {}) {
  const D = ui.caseDraft, h = caseSpot(p, D.pts.at(-1)), leg = caseLeg(D, h); if (lengthOf(leg) < 0.25) { if (D.pts.length > 1) return caseFinish(); return caseHover(p); }
  D.was.push({ pts: D.pts, on: D.on }); const same = D.on && h.r === D.on.r; D.pts = caseLine([...D.pts, ...leg.slice(1)]); D.on = h.r != null ? h : null; D.way = null; D.leg = 0; if ((same && !more) || end) return caseFinish(); caseHover(p); studio?.tray?.say?.();
}
function caseDrop() { ui.caseDraft = null; ui.caseGhost = null; ui.caseAt = null; ui.stairTip = null; paint(); studio?.tray?.say?.(); }
function caseBack() { const D = ui.caseDraft; if (!D) return false; const w = D.was.pop(); if (!w) { caseDrop(); return true; } D.pts = w.pts; D.on = w.on; D.way = null; D.leg = 0; if (lastMove) caseHover(toCell(lastMove)); else paint(); return true; }
function caseFinish() {
  const D = ui.caseDraft; if (!D || D.pts.length < 2) { caseDrop(); return false; } const c = caseRun({ ...D, pts: D.pts }, [D.pts.at(-1)]), Q = solveCase(c); if (Q.say) { toast(`Not drawn: ${Q.say[0].toLowerCase()}${Q.say.slice(1)}`); caseDrop(); return false; }
  const id = rid('cs'); ui.caseDraft = null; ui.caseGhost = null; ui.caseAt = null; ui.stairTip = null; commit({ t: 'addCase', id, run: c, label: `Drew ${/^[aeiou]/i.test(caseName(c)) ? 'an' : 'a'} ${caseName(c).toLowerCase()}` }); if (!state.cases?.[id]) return false; setTool('select'); selectIds([id]); return true;
}
// one end of a run dragged along the walls: it turns on round the next corner, or back. A corner, or an end on open floor (or with Alt), goes where it is put
function casePoint(D, c, p) {
  const P = caseLine(c.pts), n = P.length - 1, i = D.i, last = i === n, F = wallFaces(), E = last ? P[0] : P[n], free = () => ({ pts: P.map((q, j) => (j === i ? caseSpot(p, P[i ? i - 1 : 1]).p : q)), side: c.side }); if (altDown || (i && !last)) return free();
  const e = onFace(F, E, 0.02, 0); if (!e || !P.every((q) => onFace([F[e.r]], q, 0.02, 0))) return free(); const R = F[e.r], g = gridStep(); let h = onFace([R], [p.x, p.y], 1e6, 0); const v = R[(h.i + 1) % R.length], l = dist(R[h.i], v) || 1, near = Math.min(l / 3, 16 / view.scale), t = h.t < near ? 0 : l - h.t < near ? l : Math.round(h.t / g) * g; h = { ...h, t };
  D.way = wayRound(R, e, h, D.way || wayOf(R, e, P, last)); const pts = alongFace(R, e, D.way); return pts.length < 2 ? null : { pts: last ? pts : pts.reverse(), side: freeSide(pts, F) };
}
// which way round the walls a run goes now, from its still end: the way that passes through its own corners
const wayOf = (R, e, P, last) => { const o = onFace([R], last ? P[P.length - 1] : P[0], 0.02, 0), L = lengthOf(P); if (!o) return null; const a = wayRound(R, e, o), b = wayRound(R, e, o, { dir: -a.dir, len: 1e9 }); return Math.abs(a.len - L) <= Math.abs(b.len - L) ? a : b; };
function caseSet(id, set, label) {
  const c = state.cases?.[id]; if (!c) return false; if (c.lock) { toast('Locked. Press L to unlock it.'); return false; } for (const [k, v] of Object.entries(set)) { const L = CASE_LIMITS[k]; if (L && v != null && !(v >= L[0] && v <= L[1])) { toast(`${{ d: 'A depth', h: 'A height', z: 'A height off the floor', unit: 'A door width' }[k] || 'A size'} from ${fmtIn(L[0])} to ${fmtIn(L[1])} can be built`); return false; } }
  const next = { ...c, ...set }, Q = solveCase(next); if (Q.say && !solveCase(c).say) { toast(`Not changed: ${Q.say[0].toLowerCase()}${Q.say.slice(1)}`); return false; } if (!set.pts && !set.fit) { const keep = Object.fromEntries(['d', 'h', 'z', 'front', 'unit', 'two', 'look'].filter((k) => k in set).map((k) => [k, set[k]])); if (set.kind) ui.caseKind = set.kind; else (ui.caseLast ||= {})[c.kind] = { ...(ui.caseLast[c.kind] || {}), ...keep }; } return commit({ t: 'setCase', id, set, label });
}
// a sink, a cooktop or a gap let into a run: in the middle of the longest free stretch of its front
function caseFit(id, k) {
  const c = state.cases[id], Q = solveCase(c), w = FITS[k].w, free = [], over = (f) => f.w / CELL_IN / 2; for (let i = 0; i < Q.n; i++) { let a = Math.max(0, Q.lo(i, Q.D)); for (const f of Q.fits.filter((f) => f.i === i && f.ok).sort((p, q) => p.a - q.a)) { free.push([i, a, f.a]); a = f.b; } free.push([i, a, Math.min(Q.L[i], Q.hi(i, Q.D))]); } void over;
  const best = free.sort((a, b) => b[2] - b[1] - (a[2] - a[1]))[0]; if (!best || (best[2] - best[1]) * CELL_IN < w + 0.01) return toast(`No free stretch of ${fmtIn(w)} for ${k === 'gap' ? 'a gap' : `a ${FITS[k].t.toLowerCase()}`}`); const at = Math.round((Q.S[best[0]] + (best[1] + best[2]) / 2) * CELL_IN * 2) / 2; caseSet(id, { fit: [...(c.fit || []), { k, at, w }] }, k === 'gap' ? 'Left a gap for an appliance' : `Let in a ${FITS[k].t.toLowerCase()}`);
}
const caseText = (id) => { const c = state.cases[id], Q = A.cases.find((x) => x.id === id)?.Q || solveCase(c), n = Q.units.filter((u) => ['doors', 'slide', 'drawers'].includes(u.k)).length; return `${caseSays(c, Q)}${n && !Q.say ? ` · ${n} ${c.front === 'drawers' ? (n > 1 ? 'drawer stacks' : 'drawer stack') : n > 1 ? 'doors' : 'door'}` : ''}`; };
function casePanel(el, id) {
  const c = state.cases[id], K = CASES[c.kind], Q = solveCase(c), mine = A.checks.filter((x) => x.case === id && (x.kind !== 'code' || ui.lens.code)), look = c.look || {}, opt = (L, now) => L.map(([k, t]) => `<option value="${k}" ${k === (now ?? '') ? 'selected' : ''}>${esc(t)}</option>`).join(''), paint = (i, now) => paintPick(i, now, 'As drawn');
  el.innerHTML = `<h3>${esc(caseName(c))}</h3><p class="muted">${esc(caseText(id))}</p><div class="props">
      <label>Kind<select id="csK">${opt(Object.entries(CASES).map(([k, v]) => [k, v.t]), c.kind)}</select></label><label>Front<select id="csF">${opt(K.fronts.map((k) => [k, FRONTS[k]]), c.front)}</select></label>
      <label>Depth<input id="csD" type="text" value="${fmtIn(c.d)}"></label><label>Height<input id="csH" type="text" value="${fmtIn(c.h)}"></label><label title="How far off the floor it hangs">Off the floor<input id="csZ" type="text" value="${fmtIn(c.z || 0)}"></label>
      <label title="No door, drawer or shelf is wider than this. Empty: what is usual">${c.front === 'open' ? 'Bays up to' : 'Doors up to'}<input id="csU" type="text" value="${c.unit ? fmtIn(c.unit) : ''}" placeholder="usual"></label>
      ${c.kind === 'closet' ? `<label>Hanging rails<select id="csT">${opt([['', 'One'], ['2', 'Two, one over the other']], c.two ? '2' : '')}</select></label>` : ''}<label>Paint${paint('csC', look.color)}</label>${K.top ? `<label>Worktop${paint('csW', look.top)}</label>` : ''}</div>
    <h4>Its sides, along the back</h4><div class="props">${Q.L.map((l, i) => `<label>Side ${i + 1}<input data-side="${i}" type="text" value="${fmtIn(Math.round(l * CELL_IN * 8) / 8)}"></label>`).join('')}</div>
    ${(c.fit || []).length ? `<h4>Let into it</h4><div class="props">${c.fit.map((f, i) => `<label title="From the start of the run to its middle">${FITS[f.k].t} at<input data-at="${i}" type="text" value="${fmtIn(f.at)}"></label><label>${FITS[f.k].t} width<input data-wide="${i}" type="text" value="${fmtIn(f.w)}"></label><button data-out="${i}">Take it out</button>`).join('')}</div>` : ''}
    ${c.kind === 'base' ? `<div class="row">${Object.entries(FITS).map(([k, v]) => btn(`csAdd_${k}`, `+ ${v.t}`)).join('')}</div>` : ''}<div class="row">${btn('csFlip', 'Other side of its line')}${btn('csDel', 'Delete')}</div>
    ${mine.length ? `<h4>Issues</h4><ul>${mine.map((x) => `<li class="${x.level}">${esc(x.msg)}</li>`).join('')}</ul>` : ''}<p class="hint">One piece from end to end. Drag either end along the wall and it turns the next corner by itself; the doors are shared out again every time.</p>`;
  const size = (i, k, t, zero = false) => num2($(i), (v) => { if (k === 'unit' && !String(v).trim()) return caseSet(id, { unit: null }, 'Doors of the usual width'); const n = /^\s*0\s*$/.test(v) && zero ? 0 : /^\s*\d+(\.\d+)?\s*$/.test(v) ? parseFloat(v) : lenIn(v); if (n == null) return toast('Type a size like 24, 2\'6 or 60cm'); caseSet(id, { [k]: n }, `${t} ${fmtIn(n)}`); });
  $('csK').onchange = (e) => caseSet(id, { kind: e.target.value, ...caseKind(c, e.target.value) }, `Made it ${CASES[e.target.value].t.toLowerCase()}`); $('csF').onchange = (e) => caseSet(id, { front: e.target.value }, `Front: ${FRONTS[e.target.value].toLowerCase()}`); size('csD', 'd', 'Depth'); size('csH', 'h', 'Height'); size('csZ', 'z', 'Off the floor', true); size('csU', 'unit', 'Doors up to'); if ($('csT')) $('csT').onchange = (e) => caseSet(id, { two: e.target.value ? true : null }, e.target.value ? 'Two hanging rails' : 'One hanging rail');
  for (const [i, k] of [['csC', 'color'], ['csW', 'top']]) onPaint(i, look[k], (v) => { const n = { ...look, [k]: v }; if (!n[k]) delete n[k]; caseSet(id, { look: Object.keys(n).length ? n : null }, v ? `${paintName(v)} on ${k === 'top' ? 'a worktop' : 'a closet or cabinet'}` : 'Took the paint off'); });
  el.querySelectorAll('[data-side]').forEach((b) => num2(b, (v) => caseSide(id, +b.dataset.side, lenIn(v)))); el.querySelectorAll('[data-at]').forEach((b) => num2(b, (v) => { const n = lenIn(v); if (n != null) caseSet(id, { fit: c.fit.map((f, i) => (i === +b.dataset.at ? { ...f, at: n } : f)) }, `Moved a ${FITS[c.fit[+b.dataset.at].k].t.toLowerCase()}`); })); el.querySelectorAll('[data-wide]').forEach((b) => num2(b, (v) => { const n = /^\s*\d+(\.\d+)?\s*$/.test(v) ? parseFloat(v) : lenIn(v); if (!(n >= CASE_LIMITS.w[0] && n <= CASE_LIMITS.w[1])) return toast('Type a width from 9 in to 8 ft'); caseSet(id, { fit: c.fit.map((f, i) => (i === +b.dataset.wide ? { ...f, w: n } : f)) }, 'Changed a width'); })); el.querySelectorAll('[data-out]').forEach((b) => (b.onclick = () => caseSet(id, { fit: c.fit.filter((_, i) => i !== +b.dataset.out) }, `Took out a ${FITS[c.fit[+b.dataset.out].k].t.toLowerCase()}`)));
  for (const k of Object.keys(FITS)) if ($(`csAdd_${k}`)) $(`csAdd_${k}`).onclick = () => caseFit(id, k); $('csFlip').onclick = () => caseSet(id, { side: -(c.side || 1) }, 'Put it on the other side of its line'); $('csDel').onclick = delSelected;
}
function caseSide(id, i, inches) { if (!(inches >= 6 && inches <= 12000)) return toast('Type a length like 8, 8\'6 or 2.4m'); caseSet(id, caseStretched(state.cases[id], i, inches), `Side ${i + 1} of it ${fmtIn(inches)}`); }
function stairPanel(el, id) {
  if (isLift(state.stairs[id])) { liftPanel(el, id); return; }
  if (isEsc(state.stairs[id])) {
    const q = state.stairs[id], me = (A.stairs || []).find((x) => x.id === id), bad = A.checks.filter((c) => c.stair === id);
    el.innerHTML = `<h3>Escalator</h3><p class="muted">${me ? esc(escSummary(me, fmtIn)) : ''}</p>${bad.length ? `<h4>Issues</h4><ul>${bad.map((c) => `<li class="${c.level}">${esc(c.msg)}</li>`).join('')}</ul>` : ''}<p class="hint">${esc(RULES.escalator.text)}<small>${esc(RULES.escalator.source)} · ${RULES.escalator.status}</small></p><div class="row"><button id="esRun">Run it ${q.run === 'down' ? 'up' : 'down'}</button><button id="stRot">Rotate (R)</button><button id="stDel">Delete</button></div>`;
    $('esRun').onclick = () => { const run = q.run === 'down' ? 'up' : 'down'; commit({ t: 'setStair', id, set: { run }, label: `Escalator runs ${run}` }); }; $('stRot').onclick = () => rotateSelected(1); $('stDel').onclick = delSelected; return;
  }
  const st = state.stairs[id], pl = (A.stairs || []).find((x) => x.id === id), mine = A.checks.filter((c) => c.stair === id);
  const lvls = lv.levelList(project), i = lvls.findIndex((l) => l.id === project.activeLevel), up = lvls[i + 1];
  const R = (k) => `<small>${esc(RULES[k].source)} · ${RULES[k].status}</small>`;
  el.innerHTML = `<h3>Stair</h3><p class="muted">${pl ? esc(stairSummary(pl)) : ''} · ${up ? `up to ${esc(up.name)}` : 'no level above yet'}</p>
    ${st.shape === 'runs' ? `<p class="muted">${pl ? `${pl.flights.length} run${pl.flights.length > 1 ? 's' : ''}: ${pl.flights.join(' + ')} risers. Drag the dots on the plan to change a run` : ''}</p>
    <div class="row"><label>Made of <select id="stMat">${Object.entries(MATS).map(([k, t]) => `<option value="${k}" ${st.mat === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label><label>Built as <select id="stBody">${Object.entries(BODIES).map(([k, t]) => `<option value="${k}" ${(st.body || 'blocks') === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label></div>
    <div class="row"><label>Railing <select id="stRk">${Object.entries(RAIL_KINDS).map(([k, t]) => `<option value="${k}" ${(st.rail?.kind || 'posts') === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label></div>
    <div class="row"><label><input type="checkbox" id="stRl" ${st.rail?.l ? 'checked' : ''}> Railing left</label><label><input type="checkbox" id="stRr" ${st.rail?.r ? 'checked' : ''}> Railing right</label><label>of <select id="stRm">${Object.entries(RAIL_MATS).map(([k, t]) => `<option value="${k}" ${st.rail?.mat === k ? 'selected' : ''}>${t}</option>`).join('')}</select></label></div>` : `
    <div class="row stair-shapes">${STAIR_SHAPES.map(([k, t]) => `<button data-shape="${k}" class="${st.shape === k ? 'on' : ''}" title="${esc(t)}">${t.split(',')[0]}</button>`).join('')}</div>
    ${st.shape !== 'straight' && pl?.shape !== 'straight' ? `<div class="row"><button id="stSide">Turn ${st.side < 0 ? 'right' : 'left'} instead</button></div>` : ''}
    ${st.shape !== 'straight' && pl?.shape === 'straight' ? '<p class="muted">Too few risers to turn: drawn straight</p>' : ''}
    ${asRuns(st, curHeight()) ? '<div class="row"><button id="stRuns">Draw it as runs, to change each run</button></div>' : ''}`}
    <div class="props"><label>Width<input id="stW" type="text" value="${st.width}"><em>in</em></label><label>Tread<input id="stT" type="text" value="${st.tread}"><em>in</em></label><label>Rise<input type="text" value="${pl ? Math.round(pl.rise) : ''}" disabled title="The level's floor-to-floor height (set it in the level panel)"><em>in</em></label>${st.shape === 'U' ? `<label title="How many times the stair goes round. Each turn is two flights and a landing.">Turns<input id="stN" type="number" min="1" max="12" step="1" value="${pl?.turns || 1}"></label>` : ''}</div>
    ${ui.lens.code ? `<h4>Code (advice)</h4><ul>
      <li class="${pl && pl.R <= RULES.stairRiser.value + 1e-9 ? 'fix' : 'code'}">${esc(RULES.stairRiser.text)}: ${pl ? (Math.round(pl.R * 100) / 100) : '–'} in${R('stairRiser')}</li>
      <li class="${st.tread >= RULES.stairTread.value ? 'fix' : 'code'}">${esc(RULES.stairTread.text)}: ${st.tread} in${R('stairTread')}</li>
      <li class="${st.width >= RULES.stairWidth.value ? 'fix' : 'code'}">${esc(RULES.stairWidth.text)}: ${st.width} in${R('stairWidth')}</li>
      <li class="${pl && pl.flightRise <= RULES.stairFlight.ohio ? 'fix' : 'code'}">${esc(RULES.stairFlight.text)}: ${pl ? Math.round(pl.flightRise) : '–'} in${R('stairFlight')}</li>
      <li class="${pl?.clear != null && pl.clear < RULES.stairHead.value ? 'code' : 'fix'}">${esc(RULES.stairHead.text)}: ${pl?.clear != null ? `${Math.floor(pl.clear)} in at the lowest point; the slab above opens over the last part of the climb` : 'the slab above is open over the whole stair'}${R('stairHead')}</li>
      <li class="${mine.some((c) => c.rule === 'stairLanding') ? 'code' : 'fix'}">${esc(RULES.stairLanding.text)}${R('stairLanding')}</li></ul>` : ''}
    ${mine.length ? `<h4>Issues</h4><ul>${mine.map((c) => `<li class="${c.level}">${esc(c.msg)}</li>`).join('')}</ul>` : ''}
    <div class="row"><button id="stRot">Rotate (R)</button><button id="stDel">Delete</button></div>`;
  const set = (patch, label) => { ui.stairLast = { ...(ui.stairLast || {}), ...patch }; commit({ t: 'setStair', id, set: patch, label }); };
  el.querySelectorAll('[data-shape]').forEach((b) => b.onclick = () => set({ shape: b.dataset.shape, ...(b.dataset.shape === 'U' && turnsFor(curHeight()) > 1 ? { turns: turnsFor(curHeight()) } : {}) }, `Made the stair ${b.dataset.shape === 'straight' ? 'straight' : b.dataset.shape + '-shaped'}`));
  if ($('stSide')) $('stSide').onclick = () => set({ side: -(st.side || 1) }, 'Turned the stair the other way');
  if ($('stRuns')) $('stRuns').onclick = () => commit({ t: 'setStair', id, set: asRuns(st, curHeight()), label: 'Made a stair editable run by run' });
  if ($('stMat')) $('stMat').onchange = (e) => set({ mat: e.target.value }, `Stair of ${e.target.value}`);
  for (const [k, side] of [['stRl', 'l'], ['stRr', 'r']]) if ($(k)) $(k).onchange = (e) => set({ rail: { ...(st.rail || runsDefaults().rail), [side]: e.target.checked } }, e.target.checked ? 'Added a railing' : 'Took a railing off');
  if ($('stBody')) $('stBody').onchange = (e) => set({ body: e.target.value }, `Stair built as ${BODIES[e.target.value].toLowerCase()}`);
  if ($('stRk')) $('stRk').onchange = (e) => set({ rail: { ...(st.rail || runsDefaults().rail), kind: e.target.value } }, `Railing of ${RAIL_KINDS[e.target.value].toLowerCase()}`);
  if ($('stRm')) $('stRm').onchange = (e) => set({ rail: { ...(st.rail || runsDefaults().rail), mat: e.target.value } }, `Railings of ${e.target.value}`);
  const sized = (k, v, label) => { ui.stairLast = { ...(ui.stairLast || {}), [k]: v }; commit({ t: 'setStair', id, set: api.stairSet(st, k, v), label }); };
  const inch = (v) => (/^\s*\d+(\.\d+)?\s*$/.test(v) ? parseFloat(v) : lenIn(v));   // a bare number here is inches
  num2($('stW'), (v) => { const i = inch(v); if (i == null) return toast('Type a width like 36 or 3\'6'); if (!sizeOk('width', i)) return toast(sizeSay('width')); sized('width', Math.round(i * 4) / 4, `Stair ${Math.round(i * 4) / 4} in wide`); });
  num2($('stN'), (v) => { const k = Math.max(1, Math.min(12, Math.round(+v) || 1)); set({ turns: k }, `Stair: ${k} turn${k > 1 ? 's' : ''}`); });
  num2($('stT'), (v) => { const i = inch(v); if (i == null) return toast('Type a tread like 11'); if (!sizeOk('tread', i)) return toast(sizeSay('tread')); sized('tread', Math.round(i * 8) / 8, `Treads ${Math.round(i * 8) / 8} in deep`); });
  $('stRot').onclick = () => rotateSelected(1); $('stDel').onclick = delSelected;
}

// a lift: how far it goes, where it stops, its size
function liftPanel(el, id) {
  const st = state.stairs[id], pl = (A.stairs || []).find((x) => x.id === id), mine = A.checks.filter((c) => c.stair === id), Ls = stack.levels, from = pl?.from ?? stack.cur;
  const R = (k) => `<small>${esc(RULES[k].source)} · ${RULES[k].status}</small>`, up = Ls.slice(from);
  el.innerHTML = `<h3>Lift</h3><p class="muted">${esc(liftSummary(st))}</p>
    <div class="props"><label>Width<input id="lfW" type="text" value="${st.width}"><em>in</em></label><label>Depth<input id="lfD" type="text" value="${st.depth}"><em>in</em></label><label>Door<input id="lfO" type="text" value="${st.door}"><em>in</em></label>
      <label>Goes up to<select id="lfTo"><option value="">The top</option>${up.slice(1).map((l) => `<option value="${l.id}" ${st.to === l.id ? 'selected' : ''}>${esc(l.name)}</option>`).join('')}</select></label></div>
    <h4>Stops</h4><div class="lift-stops">${up.map((l) => `<button data-stop="${l.id}" class="${st.skip.includes(l.id) ? '' : 'on'}" title="${esc(l.name)}: ${st.skip.includes(l.id) ? 'passes without a door' : 'stops here'}">${l.index + 1}</button>`).join('')}</div>
    <p class="hint">The shaft opens every floor it passes, and the lift cuts its own door in the wall it is on. Drag it along the wall, or to another. R puts it on the other side.</p>
    ${mine.length ? `<h4>Issues</h4><ul>${mine.map((c) => `<li class="${c.level}">${esc(c.msg)}</li>`).join('')}</ul>` : ''}
    ${ui.lens.code ? `<h4>Code (advice)</h4><ul><li>${esc(RULES.liftCar.text)}${R('liftCar')}</li><li>${esc(RULES.liftDoor.text)}${R('liftDoor')}</li><li>${esc(RULES.liftStretcher.text)}${R('liftStretcher')}</li></ul>` : ''}
    <div class="row"><button id="stRot">Rotate (R)</button><button id="stDel">Delete</button></div>`;
  const set = (patch, label, keep = true) => { if (keep) ui.liftLast = { ...(ui.liftLast || {}), ...patch }; commit({ t: 'setStair', id, set: patch, label }); };
  const inch = (v) => (/^\s*\d+(\.\d+)?\s*$/.test(v) ? parseFloat(v) : lenIn(v));
  for (const [f, k, n] of [['lfW', 'width', 'wide'], ['lfD', 'depth', 'deep'], ['lfO', 'door', 'door']]) num2($(f), (v) => { const i = inch(v); if (!(i >= 24 && i <= 360)) return toast('Type a size from 24 in to 30 ft'); set({ [k]: Math.round(i * 4) / 4 }, `Lift ${Math.round(i * 4) / 4} in ${n}`); });
  $('lfTo').onchange = (e) => set({ to: e.target.value || null }, 'Changed how far a lift goes', false);
  el.querySelectorAll('[data-stop]').forEach((b) => b.onclick = () => { const l = b.dataset.stop, off = st.skip.includes(l); set({ skip: off ? st.skip.filter((x) => x !== l) : [...st.skip, l] }, off ? 'Lift stops here' : 'Lift passes a level', false); });
  $('stRot').onclick = () => rotateSelected(1); $('stDel').onclick = delSelected;
}

function pickAll(p) {
  const q = [p.x, p.y], px = 1 / view.scale * (lastPointerType === 'touch' ? 1.8 : 1), out = [];
  for (const g of A.doors) {
    if (g.entry || g.inside || state.doors[g.id]?.hide) continue;
    const c = closest(g.P, q), tol = Math.max(Math.min(g.t / 2 + 2 * px, g.t / 2 + 6 * px), 7 * px);
    if (c.d < tol) out.push({ id: g.id, kind: 'door', part: 'opening', pri: 0, d: c.d });
    else if (g.tip) {
      const l = closest([g.hingeP, g.tip], q);
      if (l.d < 6 * px) out.push({ id: g.id, kind: 'door', part: 'leaf', pri: 0, d: l.d });
      else if (inPoly(q, [g.hingeP, ...g.arc])) out.push({ id: g.id, kind: 'door', part: 'swing', pri: 3, d: dist(q, g.hingeP) });
    }
  }
  for (const g of A.wins || []) {
    if (g.virtual) continue;
    const c = closest(g.P, q), tol = Math.max(g.t / 2 + 2 * px, 7 * px);
    if (c.d < tol) out.push({ id: g.id, kind: 'window', part: 'opening', pri: 0, d: c.d });
  }
  // overlapping pieces: the selected one first (so a fresh copy can be dragged off its original), then the one drawn on top
  // with the lighting plan open, lights and switches come first, and a small one is as easy to hit as its symbol
  if (ui.lights.on) for (const f of A.furn) { if (f.f.hide || !isLighting(f.f)) continue; const m = [f.draw.x + f.draw.w / 2, f.draw.y + f.draw.h / 2], d = Math.hypot(Math.max(0, Math.abs(q[0] - m[0]) - f.draw.w / 2), Math.max(0, Math.abs(q[1] - m[1]) - f.draw.h / 2)), out_ = isSwitch(f.f) ? 1.6 : 0, n = [[0, 1], [-1, 0], [0, -1], [1, 0]][((f.rot % 4) + 4) % 4], far = isSwitch(f.f) ? Math.min(d, Math.hypot(q[0] - m[0] - n[0] * out_ * 7 * px, q[1] - m[1] - n[1] * out_ * 7 * px)) : d; if (far < 11 * px) out.push({ id: f.f.id, kind: 'furniture', pri: -1, d: far - (ui.selSet.has(f.f.id) ? 0.01 : 0) }); }
  for (const f of upFirst(A.furn)) { const R = goodOf(f.f.sym) ? f.draw : f.fp; if (f.f.hide || (ui.lights.on && isLighting(f.f))) continue; if (p.x >= R.x && p.x <= R.x + R.w && p.y >= R.y && p.y <= R.y + R.h) out.push({ id: f.f.id, kind: 'furniture', pri: 1, d: (ui.selSet.has(f.f.id) ? 0 : 1) + out.length * 1e-4 }); }
  for (const r of A.cases || []) if (!r.c.hide && (r.Q.built.length ? r.Q.built : [r.Q.outline]).some((R) => R.length && inPoly(q, R))) out.push({ id: r.id, kind: 'case', pri: 1, d: 1.5 - ((r.c.z || 0) > 40 ? 0.1 : 0) - (ui.selSet.has(r.id) ? 1 : 0) });
  for (const w of Object.values(floorOf(state).walls)) {
    const c = closest(centerline(w), q), tol = Math.max(wallT(w) / 2 + 2 * px, 6 * px);
    if (c.d <= tol) out.push({ id: w.id, kind: 'wall', pri: 2, d: c.d });
  }
  for (const pl of A.stairs || []) if (inPoly(q, pl.outline)) out.push({ id: pl.id, kind: 'stair', pri: 2.5, d: 0 });
  // with something for the wall in hand: the walls that stand on a roof as well. They are not in the plan otherwise, for they stand higher than it is cut
  if (ui.setIn) for (const w of Object.values(state.walls)) if (w.stands && w.para == null && !state.shapes?.[w.stands]?.hide) { const c = closest(centerline(w), q); if (c.d <= Math.max(wallT(w) / 2 + 2 * px, 6 * px)) out.push({ id: w.id, kind: 'wall', pri: 1.9, d: c.d }); }
  // columns before what stands about, a beam overhead under it; a row of joists where one of them is. While the Structure tray is open they come first
  const first = frames?.open ? 3 : 0, inR = (R) => (inPoly(q, R) ? 0 : closest([...R, R[0]], q).d);
  for (const id of frameIds()) { const el = memberOf(state, id); if (el.hide) continue; const d = Math.min(...footOfMember(state, id).map(inR)); if (d <= 4 * px) out.push({ id, kind: isColumn(state, id) ? 'column' : 'beam', pri: (isColumn(state, id) ? 0.5 : el.role === 'joist' ? 2.7 : el.role === 'lintel' ? 1.8 : 1.5) - first, d: ui.selSet.has(id) ? -1 : d }); }
  // under everything that stands on it: a floor or a canopy covers a lot of the plan. Of two, the smaller; the one picked already first
  // the ground lies under all of them, and answers where it is really its own; the edge of a site only at its line
  const G = landOf(state); for (const sh of Object.values(state.shapes || {})) { if (sh.hide) continue; if (sh.ground) { const g = G?.by.get(sh.id), at = (sh.ground.is === 'real' ? !!G?.earth && within(G.earth.all, q) : isLand(sh) ? within(footOf(sh), q) || offEdge(footOf(sh), q) <= 5 * px : sh.ground.is === 'site' ? Math.abs(offEdge(footOf(sh), q)) <= 5 * px : !!g && (within(g.rings, q) || offEdge(g.rings, q) <= 3 * px)); if (at) out.push({ id: sh.id, kind: 'shape', ground: true, pri: 9, d: isLand(sh) ? (sh.ground.is === 'real' ? 2 : offEdge(footOf(sh), q) <= 5 * px || sh.ground.is === 'fall' ? -1 : 1) : sh.ground.is === 'site' || sh.ground.is === 'fence' ? -1 : 0 }); continue; } const d = offFoot(sh, q); if (d <= 4 * px) out.push({ id: sh.id, kind: 'shape', pri: 3, d: ui.selSet.has(sh.id) ? -1 : sh.slope?.stands && ui.selSet.has(sh.slope.stands.on) ? -2 : d + footSize(sh) * 1e-6 }); /* what stands on the one that is picked lies before it */ }
  // a roof is picked by its ridge or by its eaves, a little outside the walls: the middle of the plan belongs to what stands in it
  for (const r of Object.values(state.roofs || {})) { if (r.hide) continue; const n = roofNumbers(r, state.clearH ?? 96), [a, b, c2, d2] = n.out.map((v) => v / CELL_IN), S = [[[a, b], [c2, b]], [[c2, b], [c2, d2]], [[c2, d2], [a, d2]], [[a, d2], [a, b]]]; if (r.kind !== 'shed') S.push(r.dir === 'y' ? [[r.x + r.w / 2, b], [r.x + r.w / 2, d2]] : [[a, r.y + r.d / 2], [c2, r.y + r.d / 2]]); const d = Math.min(...S.map((P) => closest(P, q).d)); if (d <= 6 * px) out.push({ id: r.id, kind: 'roof', pri: 2.7, d }); }
  // "Only walls" and the like is for picking, never for a tool that puts something on a wall. Where a click finds nothing else, what is there is meant after all: the press takes the limit off again
  const L = out.sort((a, b) => a.pri - b.pri || a.d - b.d), on = ui.pickOnly && ui.tool === 'select' && !ui.setIn && !placing ? L.filter((c) => mayPick(c.id)) : L; return on.length ? on : L;
}
const footSize = (sh) => { const p = footOf(sh).flat(), x = p.map((q) => q[0]), y = p.map((q) => q[1]); return (Math.max(...x) - Math.min(...x)) * (Math.max(...y) - Math.min(...y)); };
// only furniture, only walls: what the Select tray was set to
const frameIds = (s = state) => [...Object.keys(s.columns || {}), ...Object.keys(s.beams || {})];
const PICKS = { frame: (id) => memberOf(state, id), furniture: (id) => state.furn[id], wall: (id) => state.walls[id], opening: (id) => state.doors[id] || state.wins[id], stair: (id) => state.stairs?.[id], shape: (id) => state.shapes?.[id], roof: (id) => state.roofs?.[id], case: (id) => state.cases?.[id] };
const mayPick = (id) => !PICKS[ui.pickOnly] || !!PICKS[ui.pickOnly](id);
function inPoly([x, y], r) { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; } return c; }
const withGroup = (id) => { const g = groupOf(state, id); return g ? state.groups[g].filter((x) => entity(x)) : [id]; };
const entity = (id) => state.walls[id] || state.doors[id] || state.wins[id] || state.furn[id] || state.stairs?.[id] || state.shapes?.[id] || memberOf(state, id) || state.roofs?.[id] || state.cases?.[id];
function selectIds(ids, how = 'replace') {
  lotPicked(false);
  if (how === 'replace') ui.selSet.clear();
  for (const id of ids) { if (how === 'remove') ui.selSet.delete(id); else if (how === 'toggle' && ui.selSet.has(id)) ui.selSet.delete(id); else ui.selSet.add(id); }
  afterSelect();
}
// what is picked is another, the plan is the same: nothing in it is worked out again. (A tap used to solve every wall and analyse the whole floor anew, a sixth of a second in a plan of 480 walls)
function pickIn(ids) { lotPicked(false); if (asking && !stay(asking)) closeAsk(); ui.selSet.clear(); for (const id of ids) if (entity(id)) ui.selSet.add(id); startBand(); ui.rounds = roundHandles(); renderAll(); }
function afterSelect() {
  startBand(); ui.rounds = roundHandles(); renderPanel(); paint(); if (ui.in3d && v3d) renderAll();
}
// the selection box: dragged rightward = window (wholly inside), leftward = crossing (anything it touches)
function boxPick(b) {
  const x0 = Math.min(b.x0, b.x1), x1 = Math.max(b.x0, b.x1), y0 = Math.min(b.y0, b.y1), y1 = Math.max(b.y0, b.y1);
  const inside = (p) => p[0] >= x0 && p[0] <= x1 && p[1] >= y0 && p[1] <= y1;
  const R = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
  const touches = (P) => P.some(inside) || P.some((p, i) => i && R.some((r, k) => segHit(P[i - 1], p, r, R[(k + 1) % 4])));
  const ids = [];
  for (const w of Object.values(floorOf(state).walls)) { const P = centerline(w); if (b.crossing ? touches(P) : P.every(inside)) ids.push(w.id); }
  for (const g of [...A.doors, ...(A.wins || [])]) { if (g.entry || g.virtual) continue; if (b.crossing ? touches(g.P) : g.P.every(inside)) ids.push(g.id); }
  for (const f of A.furn) { if (f.f.hide) continue; const F = f.fp, C = [[F.x, F.y], [F.x + F.w, F.y], [F.x + F.w, F.y + F.h], [F.x, F.y + F.h]]; if (b.crossing ? (C.some(inside) || (F.x <= x0 && F.x + F.w >= x1 && F.y <= y0 && F.y + F.h >= y1) || touches([...C, C[0]])) : C.every(inside)) ids.push(f.f.id); }
  for (const sh of Object.values(state.shapes || {})) { if (sh.hide) continue; const R = footOf(sh); if (b.crossing ? R.some((r) => touches([...r, r[0]])) || offFoot(sh, [x0, y0]) === 0 : R.every((r) => r.every(inside))) ids.push(sh.id); }
  for (const id of frameIds()) { const el = memberOf(state, id); if (el.hide || el.role === 'lintel') continue; const R = footOfMember(state, id); if (R.length && (b.crossing ? R.some((r) => touches([...r, r[0]])) : R.every((r) => r.every(inside)))) ids.push(id); }
  for (const r of A.cases || []) { if (r.c.hide || !r.Q.n) continue; const O = r.Q.outline; if (b.crossing ? touches([...O, O[0]]) : O.every(inside)) ids.push(r.id); }
  return [...new Set(ids.filter(mayPick).flatMap(withGroup))];
}
function segHit(a, b, c, d) { const r = [b[0] - a[0], b[1] - a[1]], s = [d[0] - c[0], d[1] - c[1]], den = r[0] * s[1] - r[1] * s[0]; if (Math.abs(den) < 1e-12) return false; const t = ((c[0] - a[0]) * s[1] - (c[1] - a[1]) * s[0]) / den, u = ((c[0] - a[0]) * r[1] - (c[1] - a[1]) * r[0]) / den; return t >= 0 && t <= 1 && u >= 0 && u <= 1; }

cv.addEventListener('contextmenu', (e) => e.preventDefault());
cv.addEventListener('pointerdown', (e) => {
  if (ui.in3d) return;
  // pressing on the plan hands the keyboard back to the plan (a field used in the inspector keeps it otherwise)
  if (typing(document.activeElement) || document.activeElement?.closest?.('#studio')) document.activeElement.blur();
  lastPointerType = e.pointerType || 'mouse';
  if (e.pointerType === 'touch') {
    touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touches.size === 2) { cancelDrag(); if (shapes.fresh) { shapes.pressed = false; shapes.back(); } const [a, b] = [...touches.values()]; pinch = { d0: Math.hypot(a.x - b.x, a.y - b.y), m0: [(a.x + b.x) / 2, (a.y + b.y) / 2], s0: view.scale, ox: view.ox, oy: view.oy }; setState('pinch'); return; }
    if (touches.size > 2) return;
  }
  cv.setPointerCapture(e.pointerId);
  const p = toCell(e), start = { x: e.clientX, y: e.clientY };
  // what one click puts down goes down where a finger is lifted; until then it slides, and a second finger calls it off (finger.js)
  const put = (f, seen) => { if (e.pointerType !== 'touch') return f(p, e); drag = { mode: 'put', start, f, seen }; seen?.(p, e); };
  if (e.button === 2 && chain) { endChain(); return; } if (e.button === 2 && ui.room) { cancelDrag(); if (ui.room) roomDrop(); return; }
  // Control on a Mac makes a press a right click: over a door or a window it is still a press on it, to pull a copy off
  const twin = !spaceDown && e.button !== 1 && (e.ctrlKey || e.metaKey) && ui.tool === 'select' && !placing && !framing() && !shaping() && ['door', 'window'].includes((ui.setIn ? underIn(p) : pickAll(p))[0]?.kind);
  if (e.button === 1 || (e.button === 2 && !twin) || spaceDown) { drag = { mode: 'pan', start, ox: view.ox, oy: view.oy }; setState('pan'); return; }
  if (ui.brush?.on && !e.button && (placing?.piece.plant && !placing.start || ground.is && !['site', 'street', 'fence', 'steps', 'hill', 'fall'].includes(ground.is))) { const B = ui.brush; drag = { mode: 'brush', start, B: new Stroke(state, { pieces: ground.is ? [] : B.mix.length ? B.mix.map((m) => m.piece) : [placing.piece], is: ground.is || null, r: B.ft, near: B.near, seed: hist.branch(L()).ops.length + 1 }) }; preview = null; brushTo(p); return; }
  if (placing?.piece.plant && !placing.start && e.pointerType !== 'touch') { drag = { mode: 'row', start, a: [Math.round(p.x), Math.round(p.y)], id: rid('g') }; placing.at = p; ghost(); return; }
  if (placing) { const see = (p) => { if (placing) { placing.at = p; ghost(); } }; put((p) => { see(p); putDown(e.shiftKey); }, see); return; }
  if (ground.is) { drag = { mode: 'ground', start }; ground.down(p, e); return; }
  if (ui.axesPick) { put(axesClick, axesHover); return; }
  if (ui.sitePick) { put((p) => { const pc = parcelAt(p), sk = Object.keys(siteSt.data?.sources || {}).find((k) => k.endsWith(':parcels'))?.split(':')[0] || null; if (pc) findSite(pc.id, sk); else toast('Click inside a parcel to use it as the lot'); }); return; }
  if (ui.setback) { const q = hotSide(p); if (!q) { setbackMode(false); return; } const s = ui.siteGeo.build.sides[q.i]; ui.setback.hot = q.i; drag = { mode: 'setback', start, i: q.i, d0: s.d, d: s.d, at0: siteC.deepIn(s, [p.x, p.y]) }; setState('drag:setback'); return; }
  if (ui.tool === 'select' && !ui.setIn && !e.button) {
    const l = otherLot(p); if (l) { put(() => useLot(l)); return; }
    if (ui.addLot === true) { const pc = ui.siteGeo?.parcels.find((x) => siteC.inRing([p.x, p.y], x.P)); if (pc && pc.id !== ui.siteGeo.lot?.id) { put(() => { const { P, ...lot } = pc; putLot(lot); }); return; } }
  }
  if (ui.siteMove && siteSt.data) { drag = { mode: 'siteMove', start, p0: p, place0: { ...siteSt.place } }; setState('drag:site'); return; }
  if (L().head < hist.branch(L()).ops.length) toast('Viewing the past: your next edit starts a new branch');
  ui.hover = null;
  if (framing() && !e.shiftKey && frames.down(e, p)) { drag = { mode: 'frame', start }; setState(frames.drag ? 'drag:beam' : 'drawing'); return; }
  if (shaping() && shapes.down(e)) { drag = { mode: 'shape', start }; setState(shapes.drag ? 'drag:shape' : 'drawing'); return; }
  if (pull.down(p, e)) { drag = { mode: 'pull', start }; setState('drag:stair'); return; }
  if (ui.tool === 'stair' || lifting()) { put((p) => { stairClick(p); studio?.tray?.say?.(); }, stairHover); return; }
  if (ui.tool === 'circle') { put(circleClick, circleHover); return; }
  if (ui.tool === 'room') { const first = !ui.room; if (first) { const a = snapPoint(p); ui.room = { a: [a.x, a.y], w: 0, h: 0 }; ui.snap = a; acquire([a.x, a.y]); } drag = { mode: 'room', start, first }; if (!first) roomHover(p); setState('drawing'); paint(); studio?.sync(); return; }
  if (ui.tool === 'case') { if (!ui.caseDraft) { const h = caseSpot(p); ui.caseDraft = { pts: [h.p], on: h.r != null ? h : null, was: [], leg: 0, toward: null }; drag = { mode: 'caseDraw', start }; caseHover(p); studio?.tray?.say?.(); } else { drag = { mode: 'caseDraw', start, next: true }; caseHover(p); } return; }
  if (ui.setIn) { const L = underIn(p); if (!L[0] || L[0].kind === 'wall') { put((p) => { const c = pickAll(p).find((x) => x.kind === 'wall'); preview = null; if (c) placeIn(c.id, frame(state.walls[c.id]).along([p.x, p.y])); else { paint(); toast('Click on a wall'); } }, hoverIn); return; } }
  if (DRAWS.has(ui.tool)) {
    if (chain) { drag = { mode: 'chainClick', start }; return; }
    const a = snapPoint(p); ui.snap = a; acquire([a.x, a.y]);
    drag = { mode: 'wallDraw', start, a: [a.x, a.y], into: travelInto([a.x, a.y]), id: rid('w') }; setState('drawing'); paint(); return;
  }
  // the select tool: handles first (they edit, they never start a tool), then what is under the pointer
  const gp = ui.grip;
  if (gp && dist([p.x, p.y], gp.at) < 10 * reach() / view.scale) {
    if (gp.ids.some((id) => locked(state, id))) { toast('Locked. Press L to unlock it.'); return; }
    drag = { mode: 'rotate', start, ids: gp.ids, c: gp.c, furnOnly: gp.furnOnly, a0: Math.atan2(gp.at[1] - gp.c[1], gp.at[0] - gp.c[0]) }; setState('drag:rotate'); return;
  }
  const hd = twin ? null : hitHandle(p);
  if (hd && hd.kind === 'casePt') { if (locked(state, hd.id)) { toast('Locked. Press L to unlock it.'); return; } drag = { mode: 'casePt', id: hd.id, i: hd.i, start }; setState('drag:end'); return; }
  if (hd && hd.kind === 'jamb') { drag = { mode: 'opening', kind: state.doors[hd.id] ? 'door' : 'window', id: hd.id, jamb: hd.end, wasSel: true, start }; setState('drag:opening'); return; }
  if (hd && hd.kind === 'round') { drag = { mode: 'round', r: hd.r, start, id: rid('w') }; setState('drag:round'); return; }
  if (hd) {
    if (locked(state, hd.id)) { selectIds([hd.id]); toast('The wall is locked. Press L to unlock it.'); return; }
    if (ui.sel !== hd.id) selectIds([hd.id]);
    drag = { mode: hd.kind === 'end' ? 'end' : hd.kind, end: hd.end, i: hd.i, add: hd.add, id: hd.id, k: hd.k, start }; setState('drag:' + drag.mode); return;
  }
  const list = pickAll(p); if (ui.pickOnly && list[0] && !list[0].ground && !mayPick(list[0].id)) { ui.pickOnly = null; toast('Everything can be picked again'); studio?.tray?.sync?.(); }
  // Tab cycles through what is under the pointer; a press in the same spot keeps the cycled choice
  let top = list[0];
  if (ui.cycle && Math.hypot(e.clientX - ui.cycle.sx, e.clientY - ui.cycle.sy) < 5 && list.some((c) => c.id === ui.cycle.list[ui.cycle.i]?.id)) top = list.find((c) => c.id === ui.cycle.list[ui.cycle.i].id);
  ui.cycle = { sx: e.clientX, sy: e.clientY, list, i: Math.max(0, list.indexOf(top)) };
  // ground is a floor to walk on: a press on it that moves draws a selection box, one that does not picks it. Once picked it can be moved, but not one that is poured over the site or starts at a door
  if (top?.ground && !e.shiftKey && !(ui.sel === top.id && !state.shapes[top.id].ground.to && state.shapes[top.id].ground.is !== 'site')) { drag = { mode: 'box', start, x0: p.x, y0: p.y, how: 'replace', pick: top.id }; setState('box'); return; }
  if (!top) {   // empty floor: a selection box (the select tool never draws)
    drag = { mode: 'box', start, x0: p.x, y0: p.y, how: e.shiftKey ? 'add' : e.altKey ? 'remove' : 'replace' }; setState('box'); return;
  }
  const ids = withGroup(top.id);
  if (e.shiftKey) { selectIds(ids, 'toggle'); return; }
  if (e.altKey && ui.selSet.has(top.id)) { selectIds(ids, 'remove'); return; }
  const wasSel = ui.selSet.has(top.id), had = [...ui.selSet];
  // a finger held still: this one more, or this one less (Shift-click)
  if (e.pointerType === 'touch') held(() => { if (drag?.start !== start || drag.moved) return; cancelDrag(); navigator.vibrate?.(12); selectIds(wasSel ? had.filter((id) => !ids.includes(id)) : [...had, ...ids]); });
  if (!wasSel) selectIds(ids);
  if (ui.selSet.size > 1) { drag = { mode: 'moveSel', start, p0: p, ids: [...ui.selSet] }; setState('drag:selection'); return; }
  if (locked(state, top.id)) { toast('Locked. Press L to unlock it.'); return; }
  if (top.kind === 'door' || top.kind === 'window') { drag = { mode: 'opening', kind: top.kind === 'door' ? 'door' : 'window', id: top.id, part: top.part, wasSel, twin, start }; setState('drag:opening'); return; }
  if (top.kind === 'case') { drag = { mode: 'moveSel', start, p0: p, ids: [top.id] }; setState('drag:case'); return; }
  if (top.kind === 'roof') { drag = { mode: 'moveSel', start, p0: p, ids: [top.id] }; setState('drag:roof'); return; }
  if (state.beams?.[top.id]?.role === 'lintel') { drag = { mode: 'frame', start }; return; }      // it goes where its opening goes
  if (['stair', 'shape', 'column', 'beam'].includes(top.kind)) { drag = { mode: 'moveSel', start, p0: p, ids: [top.id] }; setState('drag:' + top.kind); return; }
  if (top.kind === 'furniture') { const f = state.furn[top.id]; drag = { mode: 'furn', id: f.id, type: f.type, dx: p.x - f.x, dy: p.y - f.y, start, rot: f.rot }; setState('drag:furniture'); return; }
  const w = state.walls[top.id];
  if (!isAxis(w)) { drag = { mode: 'translate', id: w.id, start, p0: p, w0: { ...w } }; setState('drag:wall'); return; }
  drag = { mode: 'wall', id: w.id, start, range: slideRange(state, w.id) }; setState('drag:wall');
});
// what pressing here would do, shown next to the cursor before you press
function hoverHint(p) {
  if (ui.setback) return siteHint(p);
  if (ui.tool === 'select' && !ui.setIn) { const l = otherLot(p), was = ui.lotHover; ui.lotHover = l?.id || null; if (was !== ui.lotHover) paint(); if (l) return { x: p.x, y: p.y, text: `work on ${lotSaid(l)}` }; }
  const q = [p.x, p.y];
  if (DRAWS.has(ui.tool)) {
    if (chain) return null;
    const e = wallEndAt(q, SNAP_PX / view.scale);
    return e ? { x: p.x, y: p.y, text: ui.tool !== 'wall' ? 'draw from here · tangent' : 'draw from here' } : null;
  }
  if (ui.grip && dist([p.x, p.y], ui.grip.at) < 10 / view.scale) return { x: p.x, y: p.y, text: ui.grip.furnOnly ? 'drag to turn · quarter turns' : 'drag to turn · 15° steps, walls · Alt free' };
  const mine = pull.hint(p); if (mine) return mine; const hd = hitHandle(p);
  if (hd) return { x: p.x, y: p.y, text: hd.kind === 'jamb' ? `drag to make it wider or narrower · ${fmtIn(Math.round((state.doors[hd.id] || state.wins[hd.id]).width * CELL_IN * 8) / 8)}` : hd.kind === 'casePt' ? 'drag along the wall: it turns the corners' : hd.kind === 'round' ? 'drag to round the corner' : hd.kind === 'mid' ? 'drag to curve' : hd.kind === 'via' ? (hd.add ? 'drag to add a point' : 'drag to reshape · double-click to remove') : hd.shared > 1 ? 'drag to move the corner' : 'drag to stretch' };
  const list = pickAll(p), top = list[0];
  ui.hoverId = top?.id || null;
  if (top) {
    const more = list.length > 1 ? ` · Tab: ${list.length} here` : '';
    if (top.kind === 'door') return { x: p.x, y: p.y, text: (top.part === 'swing' ? 'door · click to select' : `door · drag to move, with ${/Mac/.test(navigator.platform) ? 'Control' : 'Ctrl'} for a copy · click to flip`) + more };
    if (top.kind === 'window') return { x: p.x, y: p.y, text: `window · drag to move, with ${/Mac/.test(navigator.platform) ? 'Control' : 'Ctrl'} for a copy` + more };
    if (top.kind === 'case') return { x: p.x, y: p.y, text: `${caseName(state.cases[top.id]).toLowerCase()} · drag to move, or drag an end` + more };
    if (top.kind === 'roof') return { x: p.x, y: p.y, text: `${ROOFS[state.roofs[top.id]?.kind] || 'roof'} · drag to move, R turns it` + more };
    if (top.kind === 'stair') return { x: p.x, y: p.y, text: (isLift(state.stairs[top.id] || {}) ? 'lift' : isEsc(state.stairs[top.id]) ? 'escalator' : 'stair') + ' · drag to move · R turns, M mirrors' + more };
    if (top.kind === 'column' || top.kind === 'beam') return { x: p.x, y: p.y, text: `${memberName(state, top.id)} · ${state.beams?.[top.id]?.role === 'lintel' ? 'goes with its opening' : top.kind === 'column' ? 'drag to move: its beams follow' : 'drag to move'}${more}` };
    if (top.kind === 'shape') return { x: p.x, y: p.y, text: (state.shapes[top.id].ground ? `${(landOf(state)?.by.get(top.id)?.name || 'site edge').toLowerCase()} · click to see what it is` : wordOf(state.shapes[top.id]) + ' · drag to move · R turns, M mirrors') + more };
    if (top.kind === 'furniture') return { x: p.x, y: p.y, text: (names[state.furn[top.id].sym] || CATALOG[state.furn[top.id].type]?.name || 'furniture').toLowerCase() + ' · drag to move · R turns' + more };
    if (more) return { x: p.x, y: p.y, text: (state.walls[top.id]?.kind === 'curtain' ? 'curtain wall' : state.walls[top.id]?.kind === 'glass' ? 'glass wall' : 'wall') + more };
  }
  return siteHint(p);
}
// is the point inside the building (a room on a real site, the shell in a test)
function inPlan(p) {
  if (!state.shell.open) return p.x >= 0 && p.y >= 0 && p.x <= state.shell.w && p.y <= state.shell.h;
  const i = Math.floor(p.x) - A.ox, j = Math.floor(p.y) - A.oy;
  return i >= 0 && j >= 0 && i < A.W && j < A.H && A.roomOf[j * A.W + i] >= 0;
}
// the site under the cursor: a neighbour's height and where it comes from, or the parcel to pick
const BASIS = { measured: 'measured (county)', estimated: 'county estimate', tagged: 'tagged (OpenStreetMap)', storeys: 'from storeys', assumed: 'assumed, no data' };
function siteHint(p) {
  if (!ui.siteGeo) { ui.siteHover = null; return null; }
  if (ui.setback) { const q = hotSide(p), s = q && ui.siteGeo.build.sides[q.i], was = ui.setback.hot; ui.setback.hot = q ? q.i : -1; if (was !== ui.setback.hot) paint(); return s ? { x: p.x, y: p.y, text: s.d === ui.setback.inches ? `${fmtIn(s.d)} · click to take it off, or drag` : `click: ${fmtIn(ui.setback.inches)} · or drag` } : null; }
  if (ui.sitePick) { const pc = parcelAt(p); ui.siteHover = pc?.id || null; return pc ? { x: p.x, y: p.y, text: `use ${pc.id}${pc.address ? ' · ' + pc.address : ''}` } : null; }
  if (ui.siteMove) { ui.siteHover = null; return { x: p.x, y: p.y, text: 'drag to move the plan on the lot' }; }
  if (inPlan(p)) { ui.siteHover = null; return null; }
  const b = buildingAt(p); ui.siteHover = b?.id || null;
  if (!b) return null;
  return { x: p.x, y: p.y, text: b.way ? `${b.name ? b.name + ': t' : 'T'}here today, where your building stands` : b.onLot ? `existing building on the lot · ${b.height_m.toFixed(1)} m` : `${b.name ? b.name + ' · ' : ''}${b.height_m.toFixed(1)} m · ${b.height.said ? b.height.note : BASIS[b.height.basis]}` };
}
cv.addEventListener('pointermove', (e) => {
  if (e.pointerType === 'touch' && touches.has(e.pointerId)) touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pinch && touches.size >= 2) {      // two fingers: pinch to zoom about their middle, move them to pan
    const [a, b] = [...touches.values()], d = Math.hypot(a.x - b.x, a.y - b.y), m = [(a.x + b.x) / 2, (a.y + b.y) / 2], r = cv.getBoundingClientRect();
    const ns = Math.max(ui.siteGeo ? 0.2 : 3, Math.min(60, pinch.s0 * d / Math.max(1, pinch.d0)));
    const mx = pinch.m0[0] - r.left, my = pinch.m0[1] - r.top;
    view.scale = ns; view.ox = mx - (mx - pinch.ox) * (ns / pinch.s0) + (m[0] - pinch.m0[0]); view.oy = my - (my - pinch.oy) * (ns / pinch.s0) + (m[1] - pinch.m0[1]);
    ui.rounds = roundHandles(); paint(); return;
  }
  if (drag?.mode === 'put') { drag.seen?.(toCell(e), e); return; }
  if (drag?.mode === 'setback') { if (!drag.moved && Math.hypot(e.clientX - drag.start.x, e.clientY - drag.start.y) <= slop(e)) return; drag.moved = ui.setback.pulling = true; pullSide(drag, toCell(e), e.shiftKey); return; }
  if (drag?.mode === 'brush') { brushTo(toCell(e)); return; } if (ui.brush?.on && !drag && ground.is && ground.is !== 'site') { ui.brush.at = toCell(e); ui.hover = null; if (preview) preview = null; paint(); return; }
  if (placing && !drag) return;      // the picked piece follows the pointer (see arm)
  if (drag?.mode === 'row') { const q = toCell(e); if (!drag.moved && Math.hypot(e.clientX - drag.start.x, e.clientY - drag.start.y) < 6) return; drag.moved = true; let b = [q.x, q.y]; if (!e.altKey) { const d = [b[0] - drag.a[0], b[1] - drag.a[1]], g = Math.PI / 12, t = Math.round(Math.atan2(d[1], d[0]) / g) * g, l = d[0] * Math.cos(t) + d[1] * Math.sin(t); b = [drag.a[0] + l * Math.cos(t), drag.a[1] + l * Math.sin(t)]; } drag.op = placing && rowOp(state, placing.piece, drag.a, b, drag.id, 1 + Object.values(state.shapes || {}).reduce((m, x) => Math.max(m, x.ground?.z ?? 0), 0)); if (drag.op) { previewOp(drag.op); const n = plantingOf(preview.s)?.beds.get(drag.id)?.L.length || 0; ui.hover = { x: q.x, y: q.y, text: `${n} ${saidOfKind(placing.piece)} in a row` }; paint(); } return; }
  if (drag?.mode === 'ground') { ground.move(toCell(e), Math.hypot(e.clientX - drag.start.x, e.clientY - drag.start.y) > 5); return; } if (!drag && ground.is) { ground.hover(toCell(e)); return; }
  if (drag?.mode === 'frame') { frames.move(e, toCell(e)); return; } if (!drag && ui.tool === 'frame' && !ui.in3d && !ui.axesPick && frames.move(e, toCell(e))) return;
  if (drag?.mode === 'shape') { shapes.move(e); return; } if (!drag && shaping() && shapes.move(e)) return;
  ui.numAt = [toCell(e).x, toCell(e).y];
  if (drag?.mode === 'pull') { drag.moved ||= Math.hypot(e.clientX - drag.start.x, e.clientY - drag.start.y) > slop(e) - 1; if (drag.moved) pull.move(toCell(e), e); return; }
  if (!drag && ui.axesPick) { axesHover(toCell(e)); return; }
  if (!drag) {
    const p = toCell(e); if (ui.setIn && !ui.in3d) { hoverIn(p); return; }
    const h = ui.in3d ? null : hoverHint(p), was = ui.hover;
    ui.hover = h; if (!chain) setState(h ? 'hover' : 'idle'); cv.style.cursor = cursorFor();
    if (chain) { chainPreview(e); return; }
    if (DRAWS.has(ui.tool)) { ui.snap = snapPoint(p); noteHover(ui.snap); paint(); return; }
    if (ui.tool === 'stair' || lifting()) { stairHover(p); return; }
    if (ui.tool === 'circle') { circleHover(p); return; }
    if (ui.tool === 'room') { roomHover(p); return; }
    if (ui.tool === 'case') { caseHover(p); return; }
    if (h || was) paint();
    return;
  }
  cv.style.cursor = cursorFor();
  if (drag.mode === 'siteMove') {        // the site slides under the unit; the unit stays where it is on screen
    const p = toCell(e), T = siteC.toPlan(state.shell, drag.place0, state.site.north || 0), a = T.back([drag.p0.x, drag.p0.y]), b = T.back([p.x, p.y]);
    drag.place = { x: +(drag.place0.x - (b[0] - a[0])).toFixed(2), y: +(drag.place0.y - (b[1] - a[1])).toFixed(2) };
    refreshSite(drag.place); paint(); return;
  }
  if (drag.mode === 'wallDraw') {
    const b = snapPoint(toCell(e), drag.a); ui.snap = b; noteHover(b);
    const L = dist(drag.a, [b.x, b.y]);
    if (L < 1) { preview = null; drag.op = null; paint(); return; }
    const nw = newWallOp(drag.id, drag.a, [b.x, b.y], ui.tool === 'arc', drag.into);
    drag.op = nw.op; if (nw.tangent) ui.snap = { ...b, label: (b.label ? b.label + ' · ' : '') + 'tangent' };
    previewOp(drag.op); return;    // the preview is fully solved: the junction shows resolved before you let go
  }
  const p = toCell(e), moved = Math.hypot(e.clientX - drag.start.x, e.clientY - drag.start.y) > slop(e);
  if (!moved && !drag.moved) return;
  drag.moved = true; drag.last = p;
  const W = state.shell.w, H = state.shell.h;
  if (drag.mode === 'pan') { view.ox = drag.ox + e.clientX - drag.start.x; view.oy = drag.oy + e.clientY - drag.start.y; ui.rounds = roundHandles(); paint(); return; }
  if (drag.mode === 'chainClick') { chainPreview(e); return; }
  if (drag.mode === 'room') { roomHover(p); return; }
  if (drag.mode === 'caseDraw') { if (ui.caseDraft) caseHover(toCell(e)); return; }
  if (drag.mode === 'casePt') { const c = state.cases[drag.id], q = casePoint(drag, c, toCell(e)); if (!q) return; if (drag.i === 0) Object.assign(q, caseShifted(c, (lengthOf(q.pts) - lengthOf(c.pts)) * CELL_IN)); const Q = solveCase({ ...c, ...q }); ui.stairTip = { plate: true, at: q.pts[drag.i === 0 ? 0 : q.pts.length - 1], text: caseSays({ ...c, ...q }, Q) }; drag.op = Q.say ? null : { t: 'setCase', id: drag.id, set: q, label: 'Drew it longer or shorter' }; if (drag.op) previewOp(drag.op); else { ui.hover = { x: p.x, y: p.y, text: Q.say }; paint(); } return; }
  if (drag.mode === 'box') {
    ui.box = { x0: drag.x0, y0: drag.y0, x1: p.x, y1: p.y, crossing: p.x < drag.x0 };
    ui.hover = { x: p.x, y: p.y, text: ui.box.crossing ? 'crossing · touches' : 'window · wholly inside' }; paint(); return;
  }
  if (drag.mode === 'moveSel') {
    // the move follows the pointer through the inference engine, so it snaps to points and directions too
    const b = snapPoint(p, [drag.p0.x, drag.p0.y]); ui.snap = b;
    let dx = b.x - drag.p0.x, dy = b.y - drag.p0.y; ui.touch = null;
    if (!drag.ids.some((i) => state.walls[i])) {      // several pieces move as one, and no wall lets any of them through
      const B = drag.boxes ||= drag.ids.flatMap((i) => { const f = state.furn[i], q = f && boxFor(f, reachIn); return q ? [[q[0] + f.x, q[1] + f.y, q[2] + f.x, q[3] + f.y]] : []; });
      if (B.length) { const at = near2(B, dx, dy, [p.x, p.y]); dx = at.x; dy = at.y; }
    }
    drag.dv = [dx, dy];
    const r = moveOp(state, drag.ids, dx, dy); if (r.error) { ui.hover = { x: p.x, y: p.y, text: r.error }; paint(); return; }
    const h = previewOp(r.op, dragHow(p)); drag.op = h.error || h.same ? null : h.op; dragAt(h); if (!h.error) { ui.touch = sidesOn(h.s, drag.ids); if (ui.touch) paint(); } return;
  }
  if (drag.mode === 'rotate') {
    const a = Math.atan2(p.y - drag.c[1], p.x - drag.c[0]), raw = ((((a - drag.a0) * 180) / Math.PI + 540) % 360) - 180;
    const r = turnSnap(drag, raw); drag.deg = r.deg; drag.dv = [1, 0];
    ui.turn = { c: drag.c, a0: drag.a0, deg: r.deg, p: [p.x, p.y] };
    ui.hover = { x: p.x, y: p.y, text: `turn ${fmtDeg(r.deg)}${r.label ? ' · ' + r.label : ''}` };
    const res = turnOp(drag.ids, r.deg, drag.c);
    if (res.error) { drag.op = null; preview = null; paint(); return; }
    const h = previewOp(res.op); drag.op = h.error ? null : h.op; if (h.error) ui.hover.text += ' · no room'; return;
  }
  if (drag.mode === 'opening') {
    // with Control or Command held it leaves the first where it is and carries a copy; let go of the key and it is the first again
    const copy = drag.jamb == null && (e.ctrlKey || e.metaKey) ? (drag.nid ||= rid(drag.kind === 'door' ? 'd' : 'n')) : null; if (copy !== (drag.copy || null)) { drag.copy = copy; drag.op = null; preview = null; ui.dims = null; paint(); }
    const r = drag.jamb != null ? pullOpening(drag.kind, drag.id, drag.jamb, p) : placeOpening(drag.kind, drag.id, p, copy);
    if (!r) return;
    if (r.none) { ui.hover = { x: p.x, y: p.y, text: r.why || 'no room on this wall' }; paint(); return; }
    ui.hover = null; ui.selSet.clear(); ui.selSet.add(drag.id); ui.dims = r.dims; drag.op = r.op; previewOp(r.op); return;
  }
  if (drag.mode === 'round') {
    const r = drag.r, m = Math.max(0, (p.x - r.corner[0]) * r.d[0] + (p.y - r.corner[1]) * r.d[1]);
    // the arc's middle follows the pointer along the corner's bisector; the radius snaps to 3 in
    const k = Math.tan(r.half) * (1 / Math.sin(r.half) - 1), T0 = k > 1e-9 ? m / k : 0;
    let R = Math.round(T0 * Math.tan(r.half) * 2) / 2, T = R / Math.tan(r.half), stop = '';
    // the round can't eat a door or window: it stops 2 in short of the nearest one (and short of the walls' far ends)
    const lim = Math.min(filletLimit(state, r.a, r.ea, r.b, r.eb), dist(r.corner, [state.walls[r.a][r.ea ? 'x1' : 'x2'], state.walls[r.a][r.ea ? 'y1' : 'y2']]) - 0.5, dist(r.corner, [state.walls[r.b][r.eb ? 'x1' : 'x2'], state.walls[r.b][r.eb ? 'y1' : 'y2']]) - 0.5);
    if (T > lim) { R = Math.floor(lim * Math.tan(r.half) * 2) / 2; T = R / Math.tan(r.half); stop = filletLimit(state, r.a, r.ea, r.b, r.eb) <= lim + 1e-9 ? ' · stops at the opening' : ' · as far as the walls go'; }
    const res = R > 0 ? filletOps(state, r.a, r.ea, r.b, r.eb, T, drag.id) : null;
    if (!res) { preview = null; drag.op = null; ui.hover = { x: p.x, y: p.y, text: R > 0 || stop ? 'no room to round this corner' : 'drag into the room' }; paint(); return; }
    drag.op = res.op; ui.hover = { x: p.x, y: p.y, text: `radius ${ftIn(Math.round(res.R * CELL_IN))}${stop}` }; previewOp(res.op); return;
  }
  if (drag.mode === 'furn') {
    let x = snapTo(p.x - drag.dx, gridStep()), y = snapTo(p.y - drag.dy, gridStep());
    // equal spacing: centred between its neighbours, or a gap matching one already in the row (Alt: off)
    ui.spacing = null;
    if (!altDown) { const sp = spacingSnap(state, A, state.furn[drag.id], x, y, view.scale); x = sp.x; y = sp.y; ui.spacing = sp.marks.length ? sp.marks : null; }
    ui.deleting = !state.shell.open && (p.x < -3 || p.y < -3 || p.x > W + 3 || p.y > H + 3);
    const at = ui.deleting ? { x, y } : byWalls(state.furn[drag.id], x, y, [p.x, p.y], sideNow(p)); if (at.moved) { x = at.x; y = at.y; const sp = altDown ? null : spacingSnap(state, A, state.furn[drag.id], x, y, view.scale); ui.spacing = sp?.marks.length && sp.x === x && sp.y === y ? sp.marks : null; }
    drag.dv = [x - state.furn[drag.id].x, y - state.furn[drag.id].y];
    const op = { t: 'moveFurn', id: drag.id, type: drag.type, x, y, rot: drag.rot };
    if (ui.deleting) { drag.op = op; const s = cloneState(state); applyOp(s, op); preview = { s, A: analyze(s, aopts(s)) }; paint(); renderTop(); return; }      // taken off the plan: nothing is in its way
    const h = previewOp(op, dragHow(p)); drag.op = h.error || h.same ? null : h.op; dragAt(h); ui.touch = h.error ? null : sidesOn(h.s, [drag.id]); if (ui.touch) paint(); if (h.error) { ui.hover = { x: p.x, y: p.y, text: 'no room here' }; paint(); }
    return;
  }
  if (drag.mode === 'end') {
    const w = state.walls[drag.id], other = drag.end ? [w.x1, w.y1] : [w.x2, w.y2], own = drag.end ? [w.x2, w.y2] : [w.x1, w.y1];
    const b = snapPoint(p, other, { skip: drag.id, skipPt: own }); ui.snap = b;
    drag.op = { t: 'editWall', id: drag.id, set: isLoop(w) ? { x1: b.x, y1: b.y, x2: b.x, y2: b.y } : drag.end ? { x2: b.x, y2: b.y } : { x1: b.x, y1: b.y }, label: 'Moved a wall end' };
    previewOp(drag.op); return;
  }
  if (drag.mode === 'landing') {     // the far edge of a landing: deeper or shallower along the way in, the runs after it follow
    const st = state.stairs[drag.id], pl = (A.stairs || []).find((x) => x.id === drag.id), f = pl?.frames[drag.k], l = pl?.landings.find((x) => x.run === drag.k); if (!l) return;
    const g = gridStep() * CELL_IN, raw = l.depth + ((p.x - l.grip[0]) * f.we[0] + (p.y - l.grip[1]) * f.we[1]) * CELL_IN, want = Math.max(l.turn ? st.width : 12, altDown ? raw : Math.round(raw / g) * g);
    const runs = landingRuns(st, pl, drag.k, want);
    ui.hover = { x: l.grip[0], y: l.grip[1], text: `landing ${ftIn(Math.round(want))} deep` };
    drag.op = { t: 'setStair', id: drag.id, set: { runs }, label: `Landing ${drag.k + 1} of a stair ${Math.round(want)} in deep` }; previewOp(drag.op); return;
  }
  if (drag.mode === 'runBend') {   // the middle of a run: drag it sideways to bend the run (its risers stay); the runs after it follow its end
    const st = state.stairs[drag.id], pl = (A.stairs || []).find((x) => x.id === drag.id), f = pl?.frames[drag.k]; if (!f) return;
    const q = [p.x, p.y], mid = (c) => runPoint({ s: f.s, w: f.w, v: f.v, c }, f.L / 2), lim = 1.9 * Math.PI / f.L;
    let best = 0, bd = Infinity; for (let i = -200; i <= 200; i++) { const c = lim * i / 200, m = mid(c), dd = Math.hypot(m[0] - q[0], m[1] - q[1]); if (dd < bd) { bd = dd; best = c; } }
    for (let h = lim / 200; h > 1e-7; h /= 2) for (const c of [best - h, best + h]) { const m = mid(c), dd = Math.hypot(m[0] - q[0], m[1] - q[1]); if (dd < bd) { bd = dd; best = c; } }
    if (!altDown) { const step = Math.PI / 12, sw = Math.round(best * f.L / step) * step; best = sw / f.L; }   // the whole turn in 15° steps
    const runs = bendRun(st, f, drag.k, best);
    const deg = Math.round(best * f.L * 180 / Math.PI), m = mid(best); ui.hover = { x: m[0], y: m[1], text: deg ? `run ${drag.k + 1} turns ${Math.abs(deg)}° ${deg > 0 ? 'right' : 'left'}` : `run ${drag.k + 1} straight` };
    drag.op = { t: 'setStair', id: drag.id, set: { runs }, label: `Run ${drag.k + 1} of a stair bent ${Math.abs(deg)}°` }; previewOp(drag.op); return;
  }
  if (drag.mode === 'runEnd' || drag.mode === 'runStart') {
    const st = state.stairs[drag.id], pl = (A.stairs || []).find((x) => x.id === drag.id), f = pl?.frames[drag.k]; if (!f) return;
    const runs = st.runs.map((r) => ({ ...r })), U = [Math.cos(st.a), Math.sin(st.a)], V = [-U[1], U[0]];
    if (drag.mode === 'runEnd') {
      const T = st.tread / CELL_IN, L = alongRun(f, [p.x, p.y]), last = drag.k === runs.length - 1, room = pl.n - 2 * (runs.length - 1);
      const n = Math.max(2, Math.min(room, Math.round(L / T) + 1)); runs.forEach((r, k) => { r.n = pl.flights[k]; });
      if (last && runs.length > 1) { const prev = runs[drag.k - 1]; prev.n = Math.max(2, prev.n - (n - f.n)); }
      runs[drag.k].n = n; const left = pl.n - runs.reduce((a, r) => a + r.n, 0);
      ui.hover = { x: f.e[0], y: f.e[1], text: `run ${drag.k + 1}: ${n} risers${runs.length > 1 ? `, ${last ? `run ${drag.k}` : 'the last run'} takes the rest` : ''}` }; void left;
      drag.op = { t: 'setStair', id: drag.id, set: { runs }, label: `Run ${drag.k + 1} of a stair: ${n} risers` };
    } else {
      const b = snapPoint(p); ui.snap = b; const d = [b.x - f.s[0], b.y - f.s[1]], da = d[0] * U[0] + d[1] * U[1], db = d[0] * V[0] + d[1] * V[1];
      for (let k = drag.k; k < runs.length; k++) { runs[k].a = +(runs[k].a + da).toFixed(6); runs[k].b = +(runs[k].b + db).toFixed(6); }
      drag.op = { t: 'setStair', id: drag.id, set: { runs }, label: `Moved run ${drag.k + 1} of a stair` };
    }
    previewOp(drag.op); return;
  }
  if (drag.mode === 'via') {     // one point of a curve: the others stay where they are
    const w = state.walls[drag.id], via = w.via.map((q) => [...q]), b = snapPoint(p, null, { skip: drag.id }); ui.snap = b; ui.hover = null;
    if (drag.add) via.splice(drag.i, 0, [b.x, b.y]); else via[drag.i] = [b.x, b.y];
    drag.op = { t: 'editWall', id: drag.id, set: { via }, label: drag.add ? 'Added a point to a curve' : 'Reshaped a curve' }; previewOp(drag.op); return;
  }
  if (drag.mode === 'mid') {
    const w = state.walls[drag.id], a = [w.x1, w.y1], b = [w.x2, w.y2], L = dist(a, b), d = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], n = [-d[1], d[0]];
    const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], raw = (p.x - m[0]) * n[0] + (p.y - m[1]) * n[1];
    let bulge = Math.abs(raw) < 6 / view.scale ? 0 : Math.max(-L / 2, Math.min(L / 2, Math.round(raw * 2) / 2)), tan = '';
    // tangent snap: the curve that leaves (or meets) a joined wall without a kink
    const opts = tangentOptions(state, w).filter((o) => Math.abs(o.bulge) <= L / 2 + 1e-9), tol = 10 / view.scale;
    const near = opts.filter((o) => Math.abs(raw - o.bulge) < tol).sort((x, y) => Math.abs(raw - x.bulge) - Math.abs(raw - y.bulge))[0];
    if (near) { bulge = near.bulge; const both = opts.filter((o) => Math.abs(o.bulge - near.bulge) < 1e-3).map((o) => o.end); tan = new Set(both).size > 1 ? 'tangent at both ends' : `tangent at the ${near.end ? 'end' : 'start'}`; }
    ui.hover = tan ? { x: p.x, y: p.y, text: tan } : null;
    drag.op = { t: 'editWall', id: drag.id, set: { bulge }, label: bulge ? (tan ? 'Curved a wall, ' + tan : 'Curved a wall') : 'Straightened a wall' };
    previewOp(drag.op); return;
  }
  if (drag.mode === 'translate') {     // an angled or curved wall moves whole: its doors and windows ride with it
    const dx = Math.round(p.x - drag.p0.x), dy = Math.round(p.y - drag.p0.y); drag.dv = [dx, dy];
    const r = moveOp(state, [drag.id], dx, dy); if (r.error) return;
    drag.op = r.op; previewOp(drag.op); return;
  }
  if (drag.mode === 'wall') {
    const R = drag.range, raw = Math.round(R.v ? p.x : p.y);
    ui.deleting = !state.shell.open && (R.v ? (p.x < -2 || p.x > W + 2) : (p.y < -2 || p.y > H + 2));
    const to = Math.max(R.lo, Math.min(R.hi, raw)); drag.dv = R.v ? [to - R.cur, 0] : [0, to - R.cur];
    drag.op = { t: 'moveWall', id: drag.id, to };
    previewOp(drag.op); return;
  }
});
// click-click drawing: the next wall follows the pointer from where the last one ended
function chainPreview(e) {
  // a curve's points land where they are put: the grid, walls and corners still catch them, straight-line angles do not
  const b = snapPoint(toCell(e), chain.pts && !lockDir ? null : chain.a, chain.pts?.length > 2 ? { also: [chain.first] } : {}); ui.snap = b; noteHover(b);
  if (chain.pts) {
    const near = dist(chain.a, [b.x, b.y]) < Math.max(0.25, 5 / view.scale), c = curveOp(near ? null : [b.x, b.y], b.kind); chain.op = near ? null : c?.op || null; chain.snap = b;
    if (c?.note) ui.snap = { ...b, label: (b.label ? b.label + ' · ' : '') + c.note };
    if (c) previewOp(c.op); else { preview = null; paint(); } return;
  }
  if (dist(chain.a, [b.x, b.y]) < 1) { preview = null; chain.op = null; paint(); return; }
  const nw = newWallOp(chain.id, chain.a, [b.x, b.y], ui.tool === 'arc', chain.into);
  chain.op = nw.op; chain.snap = b;
  if (nw.tangent) ui.snap = { ...b, label: (b.label ? b.label + ' · ' : '') + 'tangent' };
  previewOp(chain.op);
}
// The curve tool: every click is a point the curve runs through, and the whole curve is one wall, committed when it ends.
// It leaves and arrives smoothly where it meets the end of a wall that lies roughly ahead; at a sharper angle it makes a
// corner. Back on its first point it closes into a loop.
function curveOp(to, kind) {
  const Q = [...chain.pts, ...(to ? [to] : [])], n = Q.length - 1; if (n < 1) return null;
  const op = { t: 'addWall', id: chain.id, x1: Q[0][0], y1: Q[0][1], x2: Q[n][0], y2: Q[n][1], ...WALL_KINDS[ui.wallKind || 'wall'].set, ...drawThick(), ...(ui.drawH ? { height: ui.drawH } : {}) };
  const loop = n > 2 && dist(Q[0], Q[n]) < JOIN_EPS; if (loop) { op.x2 = op.x1; op.y2 = op.y1; }
  if (n > 1) op.via = Q.slice(1, n); if (loop) return { op, note: 'close the loop' };
  const from = chain.into, ahead = (t, d) => t && t[0] * d[0] + t[1] * d[1] > 0.5;      // within 60 degrees
  const back = to && kind === 'end' ? travelInto(to)?.map((v) => -v) : null, tan = [null, null];
  if (n === 1) {      // two points: straight, or the arc that leaves smoothly
    const k = ahead(from, unit(sub2(Q[1], Q[0]))) ? tangentBulge(Q[0], Q[1], from) : null; if (k != null && Math.abs(k) > 0.05) return { op: { ...op, bulge: Math.round(k * 1e4) / 1e4 }, note: 'tangent' }; return { op };
  }
  const c = splineOf(op); if (ahead(from, c.T[0])) tan[0] = from; if (ahead(back, c.T[c.T.length - 1])) tan[1] = back;
  if (tan[0] || tan[1]) op.tan = tan; return { op, note: tan[1] ? 'tangent' : '' };
}
function curveClick(b, kind) {
  const closed = chain.pts.length > 2 && dist(b, chain.first) < JOIN_EPS;
  if (closed || kind === 'end' || kind === 'on' || kind === 'perp') { const c = curveOp(b, kind); finishCurve(c.op); return; }
  chain.lastLen = dist(chain.a, b); chain.pts.push(b); chain.a = b; ui.chain = b; ui.chainPts = chain.pts; ui.dirPick = 0; acquire(b); setState('chain'); paint();
}
function curveBack() {      // take the last point back
  if (chain.pts.length < 2) { endChain(); return; }
  chain.pts.pop(); chain.a = chain.pts[chain.pts.length - 1]; ui.chain = chain.a; if (lastMove) chainPreview(lastMove); else paint();
}
function finishCurve(op) {
  if (chain) chain.pts = null;
  endChain(); if (!op) return; ui.selSet.clear(); ui.selSet.add(op.id); commit(op);
}
function endChain() {
  if (chain?.pts?.length > 1) { const c = curveOp(null); chain.pts = null; finishCurve(c.op); return; }      // the points clicked so far stay
  ui.chainPts = null;  ui.dirPick = 0; const drawn = chain?.ids; chain = null; ui.chain = null; preview = null; ui.snap = null; ui.refs = null; ui.numeric = null; lockDir = null; setState('idle'); recompute({ keepForks: true }); lineOutside(drawn); }
// The line somebody draws can be the outside of the walls (wall tray, Your line is): once the walls stand, and it is known which side is outside, their middles go in by half the thickness
function lineOutside(ids) { if (!ids?.length || ui.drawOn !== 'out') return; const r = outsideOp(state, A, ids); if (r?.say) toast(r.say); else if (r?.op) commit(r.op); }
// commit one wall of the chain ending at b; close the chain if it landed on a wall or back at its start
function chainCommit(op, snapKind) {
  const b = [op.x2, op.y2]; ui.dirPick = 0;
  preview = null; if (!commit(op)) { endChain(); asking?.show(); return; } acquire(b); (chain.ids ||= []).push(op.id);
  const done = snapKind === 'end' || snapKind === 'on' || snapKind === 'perp' || dist(b, chain.first) < JOIN_EPS;
  if (done) { endChain(); ui.selSet.clear(); ui.selSet.add(op.id); recompute({ keepForks: true }); return; }
  chain = { a: b, into: travelAt(state.walls[op.id], 1), id: rid('w'), first: chain.first, was: chain, ids: chain.ids, lastLen: dist([op.x1, op.y1], b) }; ui.chain = b; setState('chain'); paint();
}
cv.addEventListener('pointerup', (e) => {
  if (e.pointerType === 'touch') { touches.delete(e.pointerId); if (pinch) { if (touches.size < 2) { pinch = null; setState('idle'); } return; } }
  if (ui.numeric != null && drag?.mode === 'opening' && numericTarget()) { applyNumeric(); if (!drag) return; }      // let go with a number typed: the number is what is meant
  if (ui.numeric != null && ['room', 'chainClick', 'wallDraw'].includes(drag?.mode)) {      // so it is with a wall or a room: a click or letting go keeps what was typed, not where the hand happens to be
    if (drag.mode === 'chainClick') { drag = null; if (chain) chainPreview(e); } else if (drag.mode === 'room') roomHover(toCell(e)); if (numericTarget()) applyNumeric(e.shiftKey); if (drag) { drag = null; preview = null; } if (!chain && !ui.room) setState('idle'); studio?.sync(); paint(); return;
  }
  const d = drag; drag = null; if (!d) return; if (d.mode === 'put') { d.f(toCell(e), e); return; }
  const del = ui.deleting; ui.deleting = false;
  setState(chain ? 'chain' : 'idle');
  if (d.mode === 'brush') { const r = d.B.done(rid); ui.hover = null; if (r.no) { toast(r.no); paint(); return; } placing?.asset.put?.(r.op); commit(r.op); if (placing) { placing.id = rid('f'); placing.op = null; } ui.brush.last = r.ids; renderTop(); return; }
  if (d.mode === 'pan') return; if (d.mode === 'row') { if (!placing) return; if (!d.moved || !d.op) { putDown(e.shiftKey); return; } const { asset } = placing; disarm(); asset.put?.(d.op); commit(d.op); selectIds([d.id]); if (e.shiftKey) arm(asset); return; } if (d.mode === 'ground') { ground.up(toCell(e), e.shiftKey); return; } if (d.mode === 'shape') { shapes.up(e); return; } if (d.mode === 'pull') { pull.up(); return; } if (d.mode === 'frame') { frames.up(e, toCell(e)); return; }
  if (d.mode === 'setback') { ui.hover = null; if (ui.setback) ui.setback.pulling = false; if (!d.moved) { setSide(d.i, d.d0 === ui.setback.inches ? 0 : ui.setback.inches); return; } siteKey = null; refreshSite(); if (d.d !== d.d0) setSide(d.i, d.d); else renderAll(); return; }
  if (d.mode === 'siteMove') { if (d.place) siteOp({ t: 'placeUnit', x: d.place.x, y: d.place.y, label: 'Moved the plan on the lot' }); return; }
  if (d.mode === 'wallDraw') {
    const clicked = Math.hypot(e.clientX - d.start.x, e.clientY - d.start.y) <= slop(e);
    if (clicked) {   // a click (no drag) starts a chain: each click ends one wall and starts the next; Esc, a double-click or a right-click ends it
      preview = null; chain = { a: d.a, into: d.into, id: rid('w'), first: d.a, ...(ui.tool === 'curve' ? { pts: [d.a] } : {}) }; ui.chain = d.a; ui.chainPts = chain.pts || null; setState('chain'); paint(); return;
    }
    preview = null; ui.snap = null; ui.refs = null;
    if (d.op && ui.tool === 'curve') {      // dragged with the curve tool: its first two points
      const b = [d.op.x2, d.op.y2]; chain = { a: b, into: d.into, id: rid('w'), first: d.a, pts: [d.a, b] }; ui.chain = b; ui.chainPts = chain.pts; setState('chain'); paint(); return;
    }
    if (d.op) { ui.selSet.clear(); ui.selSet.add(d.op.id); if (commit(d.op) && d.op.t === 'addWall') lineOutside([d.op.id]); } else paint();
    return;
  }
  if (d.mode === 'room') { if (d.first && !d.moved) { studio?.sync(); return; } roomHover(toCell(e)); if (ui.room.op) roomMake(ui.room.op, ui.room.say, e.shiftKey); return; }
  if (d.mode === 'caseDraw') { setState('idle'); if (!ui.caseDraft) return; const far = Math.hypot(e.clientX - d.start.x, e.clientY - d.start.y) > 8; if (d.next || far) caseTake(toCell(e), { more: e.shiftKey, end: far && !d.next }); return; }
  if (d.mode === 'casePt') { ui.stairTip = null; preview = null; if (d.moved && d.op) commit(d.op); else recompute({ keepForks: true }); return; }
  if (d.mode === 'chainClick') {
    if (!chain) return;
    chainPreview(e);      // the wall ends where you clicked, not where the pointer last hovered
    if (!chain.op) return;
    if (chain.pts) { curveClick([chain.snap.x, chain.snap.y], chain.snap.kind); return; }
    chainCommit(chain.op, chain.snap?.kind);
    return;
  }
  if (d.mode === 'box') {
    ui.box = null; ui.hover = null;
    if (!d.moved && d.pick) { selectIds([d.pick]); return; }
    if (!d.moved) { if (d.how === 'replace') { openCard({ x: d.x0, y: d.y0 }); selectIds([]); if (!ui.roomPt && ui.siteGeo?.lot && siteC.inRing([d.x0, d.y0], ui.siteGeo.lot.P)) { lotPicked(true); renderAll(); } } return; }
    const b = { x0: d.x0, y0: d.y0, x1: d.last.x, y1: d.last.y, crossing: d.last.x < d.x0 };
    selectIds(boxPick(b), d.how === 'replace' ? 'replace' : d.how); return;
  }
  if (d.mode === 'rotate') { preview = null; ui.turn = null; ui.hover = null; if (d.moved && d.op) commit(d.op); else recompute({ keepForks: true }); return; }
  if (d.mode === 'moveSel') { preview = null; ui.snap = null; if (d.moved && d.op) commit(d.op); else recompute({ keepForks: true }); return; }
  if (d.mode === 'end' || d.mode === 'mid' || d.mode === 'via' || d.mode === 'translate' || d.mode === 'round' || d.mode === 'runEnd' || d.mode === 'runStart' || d.mode === 'landing' || d.mode === 'runBend') {
    preview = null; ui.snap = null; ui.hover = null;
    if (d.moved && d.op) { if (d.mode === 'round') { ui.selSet.clear(); ui.selSet.add(d.id); } commit(d.op); } else { if (d.id && d.mode !== 'round') { ui.selSet.clear(); ui.selSet.add(d.id); } recompute({ keepForks: true }); }
    return;
  }
  if (d.mode === 'opening') {
    preview = null; ui.dims = null; ui.hover = null;
    if (d.moved) { if (d.op) { if (d.copy) { ui.selSet.clear(); ui.selSet.add(d.copy); } commit(d.op); } else recompute({ keepForks: true }); return; }
  }
  if (!d.moved) { tap(d, toCell(e)); return; }
  if (d.mode === 'furn') { preview = null; ui.spacing = null; ui.touch = null; if (del) { ui.selSet.clear(); commit({ t: 'delFurn', id: d.id, type: d.type }); } else if (d.op) commit(d.op); else recompute(); return; }
  if (d.mode === 'wall') { preview = null; if (del) { ui.selSet.clear(); commit({ t: 'delWall', id: d.id }); } else if (d.op && d.op.to !== d.range.cur) commit(d.op); else recompute(); return; }
});
cv.addEventListener('pointercancel', (e) => { touches.delete(e.pointerId); if (touches.size < 2) pinch = null; cancelDrag(); });
// Esc, a second finger, or a lost pointer: drop what is not committed and show the model as it was
function cancelDrag() {
  if (!drag) return false; if (drag.mode === 'setback') { siteKey = null; if (ui.setback) ui.setback.pulling = false; } if (drag.mode === 'frame') { drag = null; frames.cancel(); setState('idle'); return true; } if (drag.mode === 'shape' && !shapes.cancel()) { drag = null; shapes.pressed = false; setState('idle'); return true; }
  if (drag.mode === 'room' && drag.first) ui.room = null; if (drag.mode === 'pull') pull.cancel(); if (drag.mode === 'ground') ground.back(); drag = null; preview = null; ui.touch = null; ui.box = null; ui.dims = null; ui.snap = null; ui.hover = null; ui.deleting = false; ui.numeric = null; ui.turn = null; ui.spacing = null;
  setState(chain ? 'chain' : 'idle'); recompute({ keepForks: true }); return true;
}
cv.addEventListener('dblclick', (e) => {
  if (ground.lines || Date.now() - ground.ended < 600) return; if (chain) { endChain(); return; } if (ui.caseDraft) { caseFinish(); return; } if (shaping() && shapes.dbl()) return;
  if (ui.tool !== 'select' || pull.dbl(toCell(e))) return;
  const p = toCell(e), hd = hitHandle(p);
  if (hd?.kind === 'via') {      // a point of a curve: a double-click takes it out
    const w = state.walls[hd.id]; if (hd.add || locked(state, hd.id)) return; if (isLoop(w) && w.via.length < 3) { toast('A loop needs at least three points'); return; }
    commit({ t: 'editWall', id: hd.id, set: { via: w.via.filter((_, i) => i !== hd.i) }, label: 'Removed a point from a curve' }); return;
  }
  const top = pickAll(p)[0]; if (!top || top.kind !== 'wall') return;
  if (locked(state, top.id)) { toast('The wall is locked'); return; }
  const w = state.walls[top.id];
  addOpening(e.altKey ? 'window' : 'door', w.id, frame(w).along([p.x, p.y]));
});
cv.addEventListener('pointerleave', () => { if (ui.hover && !drag) { ui.hover = null; paint(); } });
cv.addEventListener('wheel', (e) => {
  e.preventDefault();
  const zoom = e.ctrlKey || (Math.abs(e.deltaY) >= 40 && e.deltaX === 0);
  if (zoom) {
    const r = cv.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
    const k = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015)), ns = Math.max(ui.siteGeo ? 0.2 : 3, Math.min(60, view.scale * k));
    view.ox = mx - (mx - view.ox) * (ns / view.scale); view.oy = my - (my - view.oy) * (ns / view.scale); view.scale = ns;
  } else { view.ox -= e.deltaX; view.oy -= e.deltaY; }
  ui.rounds = roundHandles(); paint();
}, { passive: false });

// a tap on a floor opens that room's card; outside, it closes
function openCard(p) { const rm = p && roomUnder(p); ui.roomPt = rm ? [rm.label.x, rm.label.y] : null; }
function tap(d, p) {
  if (d.jamb != null) return;
  if (d.mode === 'furn' || d.mode === 'wall') { pickIn(withGroup(d.id)); return; }
  if (d.mode === 'opening' && (d.kind === 'window' || d.part === 'swing' || d.twin)) { pickIn([d.id]); return; }
  if (d.mode === 'opening') {    // one click on a door's opening or leaf flips it (the swing cycles); a click on its swing only selects it
    const dr = state.doors[d.id], held = d.wasSel; pickIn([d.id]); if (dr.up || (STUDIO && !held)) return;      // in the Studio the first click only picks it
    const seq = [[dr.swing, 1 - dr.hinge], [-dr.swing, 0]];      // all four ways a door can hang, then round again
    const [swing, hinge] = dr.hinge === 0 ? seq[0] : seq[1];
    commit({ t: 'setDoor', id: d.id, set: { swing, hinge } }); return;
  }
  openCard(p); pickIn([]);
}


// Extend a drawn line to the walls it meets (grid form; the room-split swipe that used it is replaced by drawing wall to wall).
function extendToWalls(d0) {
  const ox = A.ox, oy = A.oy, r = extendLocal({ x1: d0.x1 - ox, y1: d0.y1 - oy, x2: d0.x2 - ox, y2: d0.y2 - oy });
  return { x1: r.x1 + ox, y1: r.y1 + oy, x2: r.x2 + ox, y2: r.y2 + oy };
}
function extendLocal(dr) {
  const W = A.W, H = A.H, { vE, hE } = A;
  if (dr.y1 === dr.y2) {
    const y = dr.y1; if (y <= 0 || y >= H) return dr;
    const blocked = (x) => (y - 1 >= 0 && vE[x * H + y - 1]) || (y < H && vE[x * H + y]);
    let a = dr.x1, b = dr.x2;
    while (a > 0 && !blocked(a)) a--; while (b < W && !blocked(b)) b++;
    return { x1: a, y1: y, x2: b, y2: y };
  }
  const x = dr.x1; if (x <= 0 || x >= W) return dr;
  const blocked = (y) => (x - 1 >= 0 && hE[y * W + x - 1]) || (x < W && hE[y * W + x]);
  let a = dr.y1, b = dr.y2;
  while (a > 0 && !blocked(a)) a--; while (b < H && !blocked(b)) b++;
  return { x1: x, y1: a, x2: x, y2: b };
}

// ---------- tray ----------
// where a piece lands with its middle at x, y: on the grid, which gets finer as you zoom in
// the piece that lies highest first, but a lamp at the ceiling and a rug last: a click means the thing in the room
function upFirst(furn) { const k = (p) => (p.flat ? -1 : p.sits === 'ceiling' ? -0.5 : p.z || 0); return furn.map((p, i) => [p, i]).sort((a, b) => k(b[0]) - k(a[0]) || b[1] - a[1]).map((x) => x[0]); }
function dropAt(x, y, b) { const g = gridStep(), R = g < 1 ? b.draw : b.fp; return { x: snapTo(x - R.w / 2, g), y: snapTo(y - R.h / 2, g) }; }
// Near a wall a piece in hand goes to it, and into a corner (against.js; Alt: it does not). That it never ends up in one is the work of field.js. ui.touch: the sides that touch, for the plan
const WALL_PULL = () => (altDown ? 0 : Math.max(0.5, Math.min(2.5, (lastPointerType === 'touch' ? 22 : 15) / view.scale)));
const near2 = (boxes, x, y, hold) => { const pull = WALL_PULL(); return !pull || inWalls(state, boxes, x, y) ? { x, y, moved: false } : against(state, boxes, x, y, { pull, hold }); };
// a table with chairs drawn round it: they are no part of what stands on the floor, so field.js does not know them. from: a spot on the side of the walls it belongs on
function byChairs(f, x, y, hold, from = null) { const b = boxFor(f, reachIn); return b && boxFor(f).some((v, i) => Math.abs(v - b[i]) > 1e-3) && inWalls(state, [b], x, y) ? against(state, [b], x, y, { hold, from }) : null; }
function byWalls(f, x, y, hold, from = null) { const b = boxFor(f, reachIn); return b ? byChairs(f, x, y, hold, from) || near2([b], x, y, hold) : { x, y, moved: false }; }
// The side of the walls the pointer holds a piece on: it is the other one only when the pointer is well clear of the wall between, not when it goes a little too far
const sideNow = (p) => (drag.side = sideOf(state, drag.side || (drag.p0 ? [drag.p0.x, drag.p0.y] : [drag.dx + state.furn[drag.id].x, drag.dy + state.furn[drag.id].y]), [p.x, p.y]));
const sidesOn = (s, ids) => { const L = ids.flatMap((i) => { const f = s.furn[i], b = f && !f.host && !(f.z > 0) && boxFor(f, reachIn); return b ? touching(s, b, f.x, f.y) : []; }); return L.length ? L : null; };
// A picked piece follows the pointer, drawn and checked as if it stood there, and is placed only by a click (or by letting go, when it was
// dragged from the panel). R turns it, Esc puts it back, Shift+click places it and keeps going, Enter without a spot finds a free one.
let placing = null, catalog = null;
const sizeKey = (f) => f.sym || f.type;
// asset: the id of a piece of the catalogue, or a piece ready made: { key, name, piece, put(op) }: a plant of the library (studio/flora.js)
const armed = (a) => (typeof a === 'string' ? { name: assetOf(a).name, w: assetOf(a).w, d: assetOf(a).d, piece: (last) => pieceOf(a, last), key: a } : { ...a, w: a.piece.w, d: a.piece.d, piece: () => ({ ...a.piece }) });
function arm(asset, e) {
  if (asking) leaveIt();      // an open question counts as answered 'Leave it as it was': its preview and this one cannot share the plan
  if (ui.in3d && armed(asset).piece().plant) toast('Plants are placed on the plan: press 1, or Enter for the first free spot');
  cancelDrag(); ground.drop(); if (ui.tool !== 'select') setTool('select'); disarm(); if (catalog.open) catalog.show(false); document.activeElement?.blur?.();
  const { rot = 0, ...last } = (ui.furnLast || {})[armed(asset).key] || {};      // the next one is the same size, turned the same way
  placing = { asset, id: rid('f'), piece: armed(asset).piece(last), rot, op: null, at: null, start: e ? { x: e.clientX, y: e.clientY } : null, moved: false, frame: 0 };
  syncInsp(); cv.style.cursor = 'copy'; if (!ui.in3d || !placing.piece.plant) toast(`${armed(asset).name}: ${ui.in3d ? 'click where it should stand' : 'click on the plan to place it'} · R turns · Esc cancels`); if (finger.on) paint();
}
function disarm() { if (!placing) return false; cancelAnimationFrame(placing.frame); placing = null; if (ui.in3d && v3d) { mark3(v3d, null); shapes.number(''); $('view3d').style.cursor = ''; soon(); } preview = null; ui.hover = null; ui.touch = null; cv.style.cursor = 'default'; syncInsp(); paint(); renderTop(); return true; }
const onPlan = (ev) => { const r = cv.getBoundingClientRect(); return ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom; };
function ghost() {
  if (ui.brush?.on && placing.piece.plant) { ui.brush.at = placing.at; preview = null; ui.hover = null; paint(); return; }
  const P = placing, back = !P.turned && !altDown && hasBack(furnArt({ ...place({ ...P.piece, x: 0, y: 0 }), f: P.piece })) ? turnTo(state, P.piece, [P.at.x, P.at.y]) : null; if (back != null) P.rot = back;      // near a wall it turns its back to it, until you turn it yourself (R)
  const b = place({ ...P.piece, x: 0, y: 0, rot: P.rot }), to = dropAt(P.at.x, P.at.y, b), at = byWalls({ ...P.piece, id: P.id, rot: P.rot, ...to }, to.x, to.y, [P.at.x, P.at.y]);
  P.op = { t: 'addFurn', id: P.id, ...P.piece, x: at.x, y: at.y, rot: P.rot }; P.into = null; const Q = goodOf(P.piece.sym) && standAt(P.piece, P.at, P.rot, b, A.tops, P); if (Q?.no) { P.no = Q.no; preview = null; ui.hover = { x: P.at.x, y: P.at.y, text: Q.no }; if (ui.in3d) { mark3(v3d, null); shapes.number(Q.no, P.ev); soon(); } else paint(); return; } if (Q) Object.assign(P.op, Q);
  const bed = bedAtPoint(state, P.piece, [P.at.x, P.at.y]); if (bed) { P.into = bed.id; P.op = joinOp(state, bed.id, P.piece, [P.at.x, P.at.y]); if (!P.op) { if (preview) preview = null; ui.hover = { x: P.at.x, y: P.at.y, text: `${armed(P.asset).name} grows in this bed already` }; paint(); return; } previewOp(P.op); const L = plantingOf(preview.s)?.beds.get(bed.id), k = P.op.set.ground.mix.find((m) => m.plant === P.piece.plant), n = L?.L.filter((q) => q.k === k?.id).length || 0; ui.hover = { x: P.at.x, y: P.at.y, text: `${n} ${saidOfKind(P.piece)} · ${bed.name.toLowerCase()} · click to plant` }; paint(); return; }
  const h = gated(P.op); P.no = h.error || null; if (!P.no) P.op = h.op; ui.touch = P.no ? null : sidesOn(h.s, [P.id]);      // against a wall it stands on the wall's face
  const me = P.no ? null : seat({ f: P.op.t === 'batch' ? h.s.furn[P.id] : { ...P.op, ...h.s.furn[P.id] }, ...place(h.s.furn[P.id]) }, A.tops, A.clearAt), on = me && goodOf(P.piece.sym) && (me.host || me.z) ? ` · ${standsSay(me)}` : '';
  ui.hover = { x: P.at.x, y: P.at.y, text: `${armed(P.asset).name.toLowerCase()}${on} · ${P.no ? 'no room here' : 'click to place'}` };
  if (ui.in3d) { preview = P.no ? null : { s: h.s, A: Object.create(A, { furn: { value: [...A.furn, me] } }) }; mark3(v3d, me); shapes.number(P.no ? 'No room here' : standsSay(me), P.ev); soon(); return; }
  if (P.no) { preview = null; paint(); return; }
  if (ui.slow < 40) { previewOp(P.op); return; }
  // on a floor that takes long to check, the piece is drawn at once over the floor as it was checked last; placing it checks it
  preview = { s: state, A: Object.create(A, { furn: { value: [...A.furn, me] } }) }; paint();
}
// Where a product may go when the pointer is there: on a wall, on what is under it, on the floor. { no } when there is nothing for it to stand on. how: { lv, z } as the pointer in 3D says
function standAt(f, at, rot, b, tops, how = {}) {
  const s = goodOf(f.sym).sits || 'floor'; if (s === 'wall') { const H = hangAt(state, [at.x, at.y], b.win, b.din); return H ? { x: H.x, y: H.y, rot: H.rot, z: how.z ?? f.z } : { no: 'It hangs on a wall: go to one' }; }
  if (s !== 'top' && s !== 'any') return null; const L = how.lv === 'floor' ? [] : standsOver(tops, [at.x * 6, at.y * 6]), t = L[Math.min(how.lv || 0, L.length - 1)]; if (!t) return s === 'top' ? { no: 'It stands on something: a table, a shelf, a counter' } : { lv: how.lv === 'floor' && standsOver(tops, [at.x * 6, at.y * 6]).length ? 'floor' : undefined };
  const R = b.draw, k = (v) => snapTo(v, 1 / 6); return { ...keptOn(t.ring, k(at.x - R.w / 2), k(at.y - R.h / 2), R.w, R.h), lv: how.lv || undefined };
}
// ---------- the same in 3D ----------
// a click puts it down, a drag still turns the view; with nothing in the hand a piece is picked by a click and moved by a drag
let hand3 = null; const in3 = (e) => ui.in3d && v3d && e.target?.tagName === 'CANVAS' && $('view3d').contains(e.target);
function ghost3(ev) { const P = placing; P.ev = ev; if (P.frame) return; P.frame = requestAnimationFrame(() => { if (placing !== P) return; P.frame = 0; const b = place({ ...P.piece, x: 0, y: 0, rot: P.rot }), q = aim3(v3d, A.tops, goodOf(P.piece.sym)?.sits || 'floor', P.ev.clientX, P.ev.clientY, { clear: state.clearH ?? 96, h: b.def.h }); if (!q) return; P.at = { x: q.at[0], y: q.at[1] }; P.lv = q.lv ?? null; P.z = q.z; ghost(); }); }
window.addEventListener('pointerdown', (e) => {
  if (!in3(e) || e.button || spaceDown || shapes?.open || frames?.open || ui.tool !== 'select' || elev || filming) return; if (placing) { placing.down = [e.clientX, e.clientY]; return; }
  const got = pieceAt3(v3d, current().A.furn, e.clientX, e.clientY); if (!got) return; hand3 = { ...got, x: e.clientX, y: e.clientY, id: e.pointerId, op: null, live: false }; v3d.orbit(false); e.stopImmediatePropagation(); document.activeElement?.blur?.();
}, true);
window.addEventListener('pointermove', (e) => {
  if (hand3 && e.pointerId === hand3.id) { const H = hand3; if (!H.live && Math.hypot(e.clientX - H.x, e.clientY - H.y) < 5) return; if (H.p.f.lock) { if (!H.live) toast('Locked. Press L to unlock it.'); H.live = true; return; } H.live = true; H.ev = e; e.stopImmediatePropagation(); H.frame ||= requestAnimationFrame(() => { H.frame = 0; if (hand3 === H) move3(H); }); return; }
  if (placing && ui.in3d && v3d) { if (in3(e)) { if (!e.buttons || placing.start) ghost3(e); $('view3d').style.cursor = 'copy'; } else if (placing.op && !placing.start) { placing.op = placing.at = null; preview = null; mark3(v3d, null); shapes.number(''); soon(); } }
}, true);
window.addEventListener('pointerup', (e) => {
  if (hand3 && e.pointerId === hand3.id) { const H = hand3; hand3 = null; cancelAnimationFrame(H.frame); v3d.orbit(true); mark3(v3d, null); shapes.number(''); e.stopImmediatePropagation(); if (!H.live) { selectIds(e.shiftKey ? [...new Set([...selIds(), H.p.f.id])] : [H.p.f.id]); renderAll(); return; } preview = null; if (H.op) { commit(H.op); selectIds([H.p.f.id]); } renderAll(); return; }
  if (placing && ui.in3d && in3(e) && (placing.down ? Math.hypot(e.clientX - placing.down[0], e.clientY - placing.down[1]) < 5 : placing.moved)) { const P = placing; P.start = P.down = null; cancelAnimationFrame(P.frame); P.frame = 0; if (P.op && !P.piece.plant) { e.stopImmediatePropagation(); putDown(e.shiftKey); renderAll(); } } else if (placing) placing.down = null;
}, true);
window.addEventListener('pointercancel', () => { if (!hand3) return; hand3 = null; v3d.orbit(true); preview = null; mark3(v3d, null); shapes.number(''); renderAll(); }, true);
function move3(H) {
  const f = state.furn[H.p.f.id]; if (!f) return; const p = H.p, s = goodOf(f.sym)?.sits || 'floor', along = ridersOf(A.furn, f.id).map((q) => q.f.id), not = new Set([f.id, ...along]), D = p.draw, g = s === 'floor' || s === 'ceiling' ? slide3(v3d, H.at[2], H.ev.clientX, H.ev.clientY) : null, q = s === 'floor' || s === 'ceiling' ? g && { at: [D.x + D.w / 2 + (g[0] - H.at[0]) / 6, D.y + D.h / 2 + (g[1] - H.at[1]) / 6] } : aim3(v3d, A.tops, s, H.ev.clientX, H.ev.clientY, { clear: state.clearH ?? 96, h: p.def.h, not }); if (!q) return;
  const tops = A.tops.filter((t) => !not.has(t.id)), at = { x: q.at[0], y: q.at[1] }, b = p, Q = goodOf(f.sym) ? standAt(f, at, f.rot, b, tops, q) : null; if (Q?.no) { H.op = null; preview = null; mark3(v3d, null); shapes.number(Q.no, H.ev); soon(); return; }
  const to = { ...dropAt(at.x, at.y, b), rot: f.rot, ...Q }, set = {}; for (const k of ['lv', 'z']) if ((to[k] ?? null) !== (f[k] ?? null)) set[k] = to[k] ?? null; const mv = { t: 'moveFurn', id: f.id, type: f.type, x: to.x, y: to.y, rot: to.rot }, label = `Moved the ${p.def.name.toLowerCase()}`, h = gated(stamp(Object.keys(set).length ? { t: 'batch', ops: [mv, { t: 'setFurn', id: f.id, type: f.type, set, label }], label } : mv));
  if (h.error) { H.op = null; preview = null; mark3(v3d, null); shapes.number('No room here', H.ev); soon(); return; } H.op = h.same ? null : h.op; const clear = A.clearAt, me = seat({ f: h.s.furn[f.id], ...place(h.s.furn[f.id]) }, tops, clear), T = [...tops, ...topsOf(me)], moved = new Map([[f.id, me]]); for (const id of along) { const r = seat({ f: h.s.furn[id], ...place(h.s.furn[id]) }, T, clear); moved.set(id, r); T.push(...topsOf(r)); }
  preview = { s: h.s, A: Object.create(A, { furn: { value: A.furn.map((x) => moved.get(x.f.id) || x) } }) }; mark3(v3d, me); shapes.number(standsSay(me), H.ev); soon();
}
function ghostTo(ev) { placing.at = toCell(ev); if (!placing.frame) placing.frame = requestAnimationFrame(() => { if (placing) { placing.frame = 0; if (placing.at) ghost(); } }); }      // once a frame, however fast the pointer moves
function putDown(again) {
  const P = placing, W = state.shell.w, H = state.shell.h, op = P.op; if (!op) return;
  if (P.into) { disarm(); P.asset.put?.(op); commit(op); selectIds([P.into]); if (again) { arm(P.asset); placing.rot = P.rot; } return; }
  if (P.no) { toast(P.no); return; }      // still in the hand: it can be put somewhere else
  if (!(state.shell.open || (op.x > -2 && op.y > -2 && op.x < W && op.y < H))) { if (!again) disarm(); return; }
  if (P.turned) (ui.furnLast ||= {})[armed(P.asset).key] = { ...(ui.furnLast[armed(P.asset).key] || {}), rot: P.rot };
  disarm(); ui.sel = op.id; let made = null; if (typeof P.asset === 'string') used(P.asset); else made = P.asset.put?.(op); commit(made || op); catalog.paint(); if (again || P.asset.again) { arm(P.asset); placing.rot = P.rot; }
}
window.addEventListener('pointermove', (ev) => {
  if (!placing || drag || ui.in3d) return; if (placing.start && Math.hypot(ev.clientX - placing.start.x, ev.clientY - placing.start.y) >= 5) placing.moved = true;
  if (placing.start && !placing.moved) return;
  if (onPlan(ev) && (ev.target === cv || placing.start)) ghostTo(ev); else if (placing.op) { placing.op = placing.at = null; preview = null; ui.hover = null; ui.touch = null; paint(); }
});
window.addEventListener('pointerup', (ev) => {
  if (!placing?.start) return; const { moved } = placing; placing.start = null; if (!moved) return;      // a click on the panel: it now follows the pointer
  if (ui.in3d || document.elementFromPoint(ev.clientX, ev.clientY) !== cv) { disarm(); return; }      // let go over a panel: nothing is placed
  placing.at = toCell(ev); ghost(); putDown(false);
});
function placeFree() {
  // Enter with the pointer off the plan: the first spot near the middle where it fits
  const { asset } = placing, piece = armed(asset).piece(), a0 = armed(asset); disarm();
  const W = state.shell.w, H = state.shell.h;
  // the middle of the biggest room (a real site), or of the shell
  const big = state.shell.open ? [...A.rooms].sort((a, b) => b.area - a.area)[0] : null;
  if (state.shell.open && !big) { toast('Draw the walls of a room first, then furnish it'); return; }
  const cx = big ? Math.round(big.label.x) : Math.round(W / 2), cy = big ? Math.round(big.label.y) : Math.round(H / 2), id = rid('f');
  for (let r = 0; r < 30; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
    const op = { t: 'addFurn', id, ...piece, x: cx + dx - Math.round(a0.w / 12), y: cy + dy - Math.round(a0.d / 12), rot: 0 };
    const h = gated(op, { reach: 1 }); if (h.error) continue;
    const a = analyze(h.s, aopts(h.s));      // geometry alone decides where a piece can stand: a clearance rule never skips a spot
    if (!a.checks.some((c) => c.furn === id && c.kind === 'geometry')) { ui.sel = id; used(asset); commit(h.op); catalog.paint(); return; }
  }
  toast(`No free spot for the ${a0.name.toLowerCase()}; place it with the pointer instead`);
}

// ---------- keyboard ----------
const typing = (t) => t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
let clip = null;
// a number typed while drawing or moving (no field to click first): Enter applies it, Esc clears it
const NUMKEY = /^[0-9.'"\-\/<a-z ×*,]$/i;   // (a turn takes degrees: 30, -45)
function numericTarget() {
  if (ui.room) return 'Room'; if (chain || ui.caseDraft) return 'Length'; const own = pull.asks(); if (own) return own;
  if (drag && (drag.mode === 'wallDraw')) return 'Length';
  if (drag && drag.mode === 'rotate') return 'Turn';
  if (drag?.mode === 'opening' && drag.jamb == null && drag.moved) return 'Move';
  if (drag && ['moveSel', 'furn', 'translate', 'wall'].includes(drag.mode) && drag.dv) return 'Move';
  if (ui.numPrompt === 'Offset' && ui.sel && state.walls[ui.sel]) return 'Offset';
  return null;
}
// A typed wall that stops within an inch of another wall's end is meant to meet it: it runs on (or stops short) to that
// end, keeping its own direction, and says so. Otherwise a sliver is left open and the corner never joins.
function meetEnd(a, b) {
  const L = dist(a, b), d = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; let best = null;
  for (const w of Object.values(floorOf(state).walls)) for (const q of [[w.x1, w.y1], [w.x2, w.y2]]) { const g = dist(q, b); if (g <= 1 / CELL_IN && g > 1e-6 && dist(q, a) > 1 && (!best || g < best.g)) best = { q, g }; }
  if (!best) return b;
  const t = (best.q[0] - a[0]) * d[0] + (best.q[1] - a[1]) * d[1], off = (t - L) * CELL_IN; if (Math.abs(off) < 0.01) return b;
  toast(`Joined to the wall end: ${Math.abs(off).toFixed(2)} in ${off > 0 ? 'longer' : 'shorter'} than typed`);
  return [a[0] + d[0] * t, a[1] + d[1] * t];
}
// The way a typed wall goes. Pointed within 5 degrees of level or plumb it is meant to be just that, and a hand is seldom exact; unless it was pointed with Alt or Shift held (a Mac types other signs than numbers with Alt, so one may let go of it first), or the snap has given it a direction or a point of its own
const POINTS = new Set(['end', 'mid', 'cross', 'center', 'ref', 'corner', 'gcross', 'perp']);
function squarely(from, to) {
  if (altDown || lastMove?.altKey || lockDir || !ui.snap || ui.snap.d || POINTS.has(ui.snap.kind) || ui.cs?.free) return to;
  const u = ui.cs?.u || [1, 0], v = ui.cs?.v || [0, 1], d = [to[0] - from[0], to[1] - from[1]], a = d[0] * u[0] + d[1] * u[1], b = d[0] * v[0] + d[1] * v[1], K = Math.tan((5 * Math.PI) / 180);
  if (Math.abs(b) <= Math.abs(a) * K) return [from[0] + u[0] * a, from[1] + u[1] * a]; if (Math.abs(a) <= Math.abs(b) * K) return [from[0] + v[0] * b, from[1] + v[1] * b]; return to;
}
// an opening moved by a typed distance along its wall, the way it was being dragged. A minus sign: the other way
function openingBy(inches) {
  const D = drag, o = D.kind === 'door' ? state.doors[D.id] : state.wins[D.id], F = frame(state.walls[o.wall]), p0 = toCell({ clientX: D.start.x, clientY: D.start.y }), gone = F.along([D.last.x, D.last.y]) - F.along([p0.x, p0.y]);
  if (D.op?.t !== 'batch' && (D.op?.set?.wall ?? D.op?.wall ?? o.wall) !== o.wall) return { error: 'A typed distance goes along its own wall. Drag it back there first' };
  const s = o.s + ((gone < 0 ? -1 : 1) * inches) / CELL_IN, pl = placeOn(state, o.wall, s + o.width / 2, o.width, { skip: D.copy ? null : D.id, free: true }); if (!pl || Math.abs(pl.s - s) > 1e-3) return { error: `No room to move it ${fmtIn(Math.abs(inches))} along this wall` };
  const set = { wall: o.wall, s }; return { op: D.copy ? openingCopyOp(state, D.id, set, D.copy) : { t: D.kind === 'door' ? 'setDoor' : 'setWin', id: D.id, set, label: `Moved a ${D.kind} ${fmtIn(Math.abs(inches))}` } };
}
function applyNumeric(again = false) {
  if (!chain && pull.asks()) { const t = ui.numeric; ui.numeric = null; if (pull.typed(t) === null && drag?.mode === 'pull') { drag = null; setState('idle'); } paint(); return; }
  if (numericTarget() === 'Turn') {
    const deg = parseFloat(ui.numeric); ui.numeric = null;
    if (!isFinite(deg)) { toast('Type an angle in degrees, like 30 or -45'); paint(); return; }
    const d0 = drag; drag = null; preview = null; ui.turn = null; ui.hover = null; setState('idle');
    const r = turnOp(d0.ids, d0.furnOnly ? Math.round(deg / 90) * 90 : deg, d0.c);
    if (r.error) { toast(r.error); recompute(); return; } commit(r.op); return;
  }
  if (numericTarget() === 'Room') {      // the way the hand points; right and down when it has not moved yet
    const m = sizes(ui.numeric), [w, h] = m || []; if (m?.length !== 2) { toast('Type both sides, like 40 x 30'); paint(); return; } if (Math.min(w, h) < ROOM_MIN * CELL_IN) { toast('A room is at least 1 ft each way'); return; }
    drag = null; const R = ui.room, r = roomOp(R.a, (w / CELL_IN) * (R.w < 0 ? -1 : 1), (h / CELL_IN) * (R.h < 0 ? -1 : 1)); if (!r.op) { toast(r.say); return; } roomMake(r.op, r.say, again); return;
  }
  const v = parseLength(ui.numeric), kind = numericTarget(); ui.numeric = null;
  if (!v) { toast('Type a length like 12, 12\'6, 150", 3.2m (add <45 for an angle)'); paint(); return; }
  if (kind === 'Length' && ui.caseDraft) { const D = ui.caseDraft, far = v.inches / CELL_IN; if (!D.here || !(D.leg > 0.05)) { toast('Point the way it goes, then type its length'); return; } const leg = caseLeg(D, D.here, far), same = D.on && D.here.r === D.on.r; D.was.push({ pts: D.pts, on: D.on }); D.pts = caseLine([...D.pts, ...leg.slice(1)]); D.on = null; D.way = null; D.leg = 0; if (drag?.mode === 'caseDraw') drag = null; if (same) caseFinish(); else if (lastMove) caseHover(toCell(lastMove)); return; }
  if (kind === 'Length') {
    const from = chain ? chain.a : drag.a, toward = ui.snap ? [ui.snap.x, ui.snap.y] : [from[0] + 1, from[1]];
    const b0 = atLength(from, chain?.pts ? toward : squarely(from, toward), v.inches, v.angle, ui.cs);
    if (chain?.pts) { curveClick(b0, 'typed'); return; }
    const b = ui.tool === 'arc' ? b0 : meetEnd(from, b0);
    if (chain) { const nw = newWallOp(chain.id, chain.a, b, ui.tool === 'arc', chain.into); chainCommit(nw.op, 'typed'); return; }
    const nw = newWallOp(drag.id, drag.a, b, ui.tool === 'arc', drag.into); drag = null; preview = null; ui.snap = null; ui.refs = null; setState('idle');
    ui.selSet.clear(); ui.selSet.add(nw.op.id); if (commit(nw.op)) lineOutside([nw.op.id]); return;
  }
  if (kind === 'Move' && drag.mode === 'opening') {
    const r = openingBy(v.inches), nid = drag.copy; drag = null; preview = null; ui.dims = null; ui.hover = null; setState('idle'); if (r.error) { toast(r.error); recompute({ keepForks: true }); return; }
    if (nid) { ui.selSet.clear(); ui.selSet.add(nid); } commit(r.op); return;
  }
  if (kind === 'Move') {
    const [dx, dy] = drag.dv, L = Math.hypot(dx, dy) || 1, k = v.inches / CELL_IN / L, ids = drag.mode === 'moveSel' ? drag.ids : [drag.id];
    const ux = dx * k, uy = dy * k; drag = null; preview = null; ui.snap = null; setState('idle');
    const r = moveOp(state, ids, ux, uy); if (r.error) { toast(r.error); recompute(); return; } commit(r.op); return;
  }
  if (kind === 'Offset') { ui.numPrompt = null; const r = offsetOp(state, ui.sel, v.inches / CELL_IN); run(r); return; }
}
// commit an edit.js result, or say why not
// Where a paste goes: under the pointer. In 3D that is what one sees there, a slope or the floor; with the pointer nowhere on the drawing, beside where it was copied
function pasteAt() {
  if (ui.in3d) { const e = seen3, h = e && v3d?.pick?.(e[0], e[1]); return h?.point ? [h.point[0] / CELL_IN, h.point[1] / CELL_IN] : [clip.cx + 4, clip.cy + 4]; } return ui.numAt || [clip.cx + 4, clip.cy + 4];
}
let seen3 = null; document.addEventListener('pointermove', (e) => { seen3 = e.target?.closest?.('#v3d, .v3d') || e.target?.tagName === 'CANVAS' ? [e.clientX, e.clientY] : seen3; }, true);
function run(r, select = true, how = null) { if (!r) return; if (r.error) { toast(r.error); return false; } if (trying) return commit(r.op); const was = select && r.ids ? [...ui.selSet] : null, pick = (ids) => { ui.selSet.clear(); ids.forEach((id) => ui.selSet.add(id)); }; if (was) pick(r.ids); const ok = commit(r.op, null, how || (r.from && { from: r.from })); if (!ok && was) { pick(was); recompute({ keepForks: true }); } if (ok && r.say) { toast(r.say); inSight(r.ids); } return ok; }
// what was set beside something has to be seen: where it lies past the window, the plan is fitted anew
function inSight(ids) { if (ui.in3d || !ids?.length) return; const B = bounds(state, ids), { L, R, top, bot } = edges(), x = (v) => v * view.scale + view.ox, y = (v) => v * view.scale + view.oy; if (!B || (x(B.x0) >= L && x(B.x1) <= cv.clientWidth - R && y(B.y0) >= top && y(B.y1) <= cv.clientHeight - bot)) return; fit(); paint(); }
const selIds = () => [...ui.selSet].filter(entity);
window.addEventListener('keydown', (e) => {
  if (typing(e.target)) return;
  if (e.key === 'Alt') altDown = true;
  if (e.key === 'Shift' && !lockDir && (chain || drag?.mode === 'wallDraw') && ui.snap) {     // Shift locks the current direction
    const from = chain ? chain.a : drag.a, v = [ui.snap.x - from[0], ui.snap.y - from[1]], L = Math.hypot(v[0], v[1]);
    if (L > 1e-6) { lockDir = [v[0] / L, v[1] / L]; if (lastMove) (chain ? chainPreview(lastMove) : null); paint(); }
  }
  if (e.code === 'Space' && ui.numeric == null) { spaceDown = true; e.preventDefault(); return; }
  const mod = e.metaKey || e.ctrlKey, k = e.key.toLowerCase();
  if (ground.lines && ground.L.length && (e.key === 'Enter' || e.key === 'Backspace')) { e.preventDefault(); if (e.key === 'Enter') ground.end(); else ground.less(); return; }
  if (e.key === 'Escape' && ground.is) { e.preventDefault(); if (drag?.mode === 'ground') cancelDrag(); else ground.drop(); return; }
  if (ui.brush?.on && (placing?.piece.plant || ground.is)) { if (e.key === '[' || e.key === ']') { e.preventDefault(); return brushSize(ui.brush.ft * (e.key === ']' ? 1.25 : 0.8)); } if (mod && k === 'z') { e.preventDefault(); if (drag?.mode === 'brush') { drag = null; paint(); } else (e.shiftKey ? doRedo : backOne)(); return; } if (e.key === 'Enter') { e.preventDefault(); return; } }
  if (placing) {
    if (e.key === 'Escape' || (mod && k === 'z')) { e.preventDefault(); disarm(); return; }
    if (k === 'r' && !mod) { placing.rot = (placing.rot + (e.shiftKey ? 3 : 1)) % 4; placing.turned = true; if (placing.at) ghost(); return; }
    if (e.key === 'Tab' && placing.at && goodOf(placing.piece.sym)) { e.preventDefault(); const n = standsOver(A.tops, [placing.at.x * 6, placing.at.y * 6]).length, any = goodOf(placing.piece.sym).sits === 'any', L = [...Array(n).keys(), ...(any ? ['floor'] : [])]; if (L.length > 1) { placing.lv = L[(L.indexOf(placing.lv || 0) + 1) % L.length]; ghost(); } return; }
    if (e.key === 'Enter') { e.preventDefault(); if (placing.op) putDown(e.shiftKey); else placeFree(); return; }
    if (!mod && e.key.length > 1) return;      // arrows, Delete and Tab have nothing to act on yet
  }
  if (e.key === 'Escape' && !$('help').hidden) { toggleHelp(false); return; }
  if (e.key === 'Escape' && catalog.open) { catalog.show(false); return; }
  if (e.key === 'Escape' && ui.axesPick) { ui.axesPick = null; ui.axesPts = null; ui.axesHover = null; ui.snap = null; renderAxes(); paint(); return; }
  if (mod && (k === 'y' || (e.shiftKey && k === 'z'))) { e.preventDefault(); doRedo(); return; }
  if (mod && k === 'z') { e.preventDefault(); backOne(); return; }
  if (mod && k === 'a') { e.preventDefault(); selectIds([...Object.keys(floorOf(state).walls), ...Object.keys(floorOf(state).doors), ...Object.keys(floorOf(state).wins), ...Object.keys(state.furn), ...Object.keys(state.stairs || {}), ...Object.keys(state.shapes || {}), ...frameIds(), ...Object.keys(state.cases || {})].filter((id) => !entity(id).hide)); return; }
  if (mod && k === 'd') { e.preventDefault(); run(duplicateOp(state, selIds())); return; }
  if (mod && k === 'c') { const c = copyOf(state, selIds()); if (c) { clip = c; toast(`Copied ${what(state, selIds())}`); } return; }
  if (mod && k === 'x') { const c = copyOf(state, selIds()); if (c) { clip = c; delSelected(); } return; }
  if (mod && k === 'v') { e.preventDefault(); if (!clip) { toast('Nothing copied yet'); return; } run(pasteOp(clip, pasteAt(), state)); return; }
  if (mod && k === 'g') { e.preventDefault(); e.shiftKey ? ungroupSel() : groupSel(); return; }
  if (mod) return;
  // a number being typed
  const nt = numericTarget(), ch = e.altKey && !e.shiftKey && /^(Digit|Numpad)\d$/.test(e.code) ? e.code.slice(-1) : e.key;      // with Alt held a Mac makes ™ of a 2: the key is what is meant
  if (ui.numeric != null || (nt && /^[0-9.]$/.test(ch))) {
    if (e.key === 'Enter') { e.preventDefault(); applyNumeric(e.shiftKey); return; }
    if (e.key === 'Escape') { ui.numeric = null; if (ui.numPrompt === 'Offset') ui.numPrompt = null; paint(); return; }
    if (e.key === 'Backspace') { e.preventDefault(); ui.numeric = ui.numeric.slice(0, -1); if (!ui.numeric && ui.numPrompt !== 'Offset') ui.numeric = null; paint(); return; }
    if (ch.length === 1 && NUMKEY.test(ch)) { e.preventDefault(); ui.numeric = (ui.numeric || '') + ch; ui.numPrompt = nt || ui.numPrompt; paint(); return; }
  }
  if (e.key === 'Escape') {
    if (ui.room) { cancelDrag(); if (ui.room) roomDrop(); return; }
    if (ui.tool === 'circle' && ui.circle) { ui.circle = null; preview = null; ui.hover = null; paint(); return; }
    if ((ui.tool === 'stair' || lifting()) && ui.stairDraft) { ui.stairDraft = null; ui.stairGhost = null; ui.snap = null; ui.stairTip = null; pull.why = null; paint(); studio?.tray?.say?.(); return; }
    if (ui.caseDraft) { if (drag?.mode === 'caseDraw') { drag = null; setState('idle'); } caseDrop(); return; }
    if (ui.setback && !drag) { setbackMode(false); return; }
    if (ui.addLot && !drag) { ui.addLot = null; renderAll(); return; }
    if (ui.sitePick || ui.siteMove) { ui.sitePick = ui.siteMove = false; renderPanel(); paint(); return; }
    if (cancelDrag()) return;
    if (chain) { endChain(); return; }
    ui.cycle = null; ui.roomPt = null; selectIds([]); return;      // the card of a room goes too: it may lie over what is wanted next
  }
  if (e.key === 'Enter' && chain) { endChain(); return; }
  if (ui.caseDraft) { if (e.key === 'Enter') { e.preventDefault(); if (ui.caseDraft.pts.length < 2 && ui.caseGhost && lastMove) caseTake(toCell(lastMove), { end: true }); else caseFinish(); return; } if (e.key === 'Backspace') { e.preventDefault(); caseBack(); return; } if (e.key === 'Tab') { e.preventDefault(); ui.caseDraft.flip = !ui.caseDraft.flip; if (lastMove) caseHover(toCell(lastMove)); return; } }
  if (ui.tool === 'stair' && ui.stairDraft) { if (e.key === 'Enter') { e.preventDefault(); if (!ui.stairFree || !pull.finish()) finishStair(); return; } if (e.key === 'Backspace') { e.preventDefault(); if (!ui.stairFree || !pull.back()) stairBack(); return; } }
  if (e.key === 'Backspace' && chain?.pts) { e.preventDefault(); curveBack(); return; }
  if (e.key === 'Tab' && chain && ui.snap?.alt > 1) {   // while drawing: the next of several directions a hair apart
    e.preventDefault(); ui.dirPick = (ui.dirPick || 0) + 1; if (lastMove) chainPreview(lastMove); return;
  }
  if (e.key === 'Tab') {      // cycle what is under the pointer
    const c = ui.cycle; if (!c || c.list.length < 2) return;
    e.preventDefault(); c.i = (c.i + 1) % c.list.length; const top = c.list[c.i];
    selectIds(withGroup(top.id)); ui.hover = { x: ui.numAt?.[0] ?? 0, y: ui.numAt?.[1] ?? 0, text: `${c.i + 1} of ${c.list.length} · ${top.kind}${top.part && top.part !== 'opening' ? ' ' + top.part : ''}` }; paint(); return;
  }
  if (k === 'v') setTool('select');
  if (k === 'p') { e.preventDefault(); elev?.close(); catalog.show(!catalog.open); return; }      // pieces go on the plan, so an open elevation closes first
  if (e.key === '?') { if (!elev) toggleHelp(); return; }      // the list is out of sight under an elevation
  if (k === 'w') setTool('wall');
  if (k === 'a') setTool('arc');
  if (k === 'c') setTool('curve');
  if (k === 't' && !mod) setTool('stair');
  if (k === 'q' && !mod) setTool('case');
  if (k === 'u' && !mod) setTool('lift');
  if (k === 'i' && !mod) { showElevation(); return; }
  if (e.key === 'Delete' || e.key === 'Backspace') delSelected();
  if (k === 'r') rotateSelected(e.shiftKey ? -1 : 1);
  if (k === 'm') run(mirrorOp(state, selIds(), e.shiftKey ? 'y' : 'x'), false);
  if (k === 'e' && ui.sel && state.walls[ui.sel]) run(extendOp(state, ui.sel, e.shiftKey ? 'trim' : 'extend'), false);
  if (k === 's' && ui.sel && state.walls[ui.sel]) { const w = state.walls[ui.sel], at = ui.numAt ? frame(w).along(ui.numAt) : null, F = frame(w); run(splitOp(state, ui.sel, at != null && at > 0.5 && at < F.L - 0.5 && closest(centerline(w), ui.numAt).d < 2 ? Math.round(at * 2) / 2 : null)); }
  if (k === 'o' && ui.sel && state.walls[ui.sel]) { ui.numPrompt = 'Offset'; ui.numeric = ''; toast('Type the offset distance, then Enter (negative for the other side)'); paint(); }
  if (k === 'l') toggleFlag('lock');
  if (k === 'g' && !mod) { toggleAxesPanel(); return; }
  if (k === 'h') { if (e.shiftKey) showAll(); else toggleFlag('hide'); }
  if (e.key === '3') toggle3D();
  if (k === 'f') doFork();
  const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  if (arrows[e.key] && ui.selSet.size) {
    e.preventDefault(); const [dx, dy] = arrows[e.key];
    const ids0 = selIds(), cs = ui.cs;
    if (cs && !cs.plan && !cs.free && ids0.length && ids0.every((id) => state.walls[id])) {   // nudge along the construction axes
      const m = [cs.u[0] * dx + cs.v[0] * dy, cs.u[1] * dx + cs.v[1] * dy].map((x) => Math.round(x * 1e6) / 1e6);
      run(moveOp(state, ids0, m[0], m[1]), false); return;
    }
    if (ui.selSet.size > 1) { run(moveOp(state, selIds(), dx, dy), false, { stay: true }); return; }
    const f = state.furn[ui.sel], w = state.walls[ui.sel], od = state.doors[ui.sel] || state.wins[ui.sel];
    if (ui.sel && locked(state, ui.sel)) { toast('Locked. Press L to unlock it.'); return; }
    if (od) {   // a door or window steps 2 in along its wall
      const kind = state.doors[ui.sel] ? 'door' : 'window', step = (dx || dy) * STEP;
      const pl = placeOn(state, od.wall, od.s + od.width / 2 + step, od.width, { skip: od.id, free: true });
      if (pl && Math.abs(pl.s - od.s) > 1e-6) commit({ t: kind === 'door' ? 'setDoor' : 'setWin', id: od.id, set: { s: Math.round(pl.s * 1e6) / 1e6 }, label: `Moved a ${kind}` });
      return;
    }
    if (f) { const c = place(f), was = [c.cx, c.cy], to = byChairs(f, f.x + dx, f.y + dy, was, was) || { x: f.x + dx, y: f.y + dy }; if (Math.hypot(to.x - f.x, to.y - f.y) < 1e-3) { toast('It stands against the wall'); return; } commit({ t: 'moveFurn', id: f.id, type: f.type, x: to.x, y: to.y, rot: f.rot }, null, { stay: true }); }
    if (state.shapes?.[ui.sel] || state.stairs?.[ui.sel] || (memberOf(state, ui.sel) && state.beams?.[ui.sel]?.role !== 'lintel')) run(moveOp(state, [ui.sel], dx, dy), false);
    if (w && isAxis(w)) { const R = slideRange(state, w.id), to = R.cur + (R.v ? dx : dy); if (to !== R.cur && to >= R.lo && to <= R.hi) commit({ t: 'moveWall', id: w.id, to }); }
    else if (w) run(moveOp(state, [w.id], dx, dy), false);
  }
});
window.addEventListener('keyup', (e) => {
  if (e.code === 'Space') spaceDown = false;
  if (e.key === 'Alt') altDown = false;
  if (e.key === 'Shift' && lockDir) { lockDir = null; if (chain && lastMove) chainPreview(lastMove); paint(); }
});
window.addEventListener('blur', () => { altDown = false; spaceDown = false; lockDir = null; });
function groupSel() {
  const ids = selIds(); if (ids.length < 2) { toast('Select two or more things to group'); return; }
  const gid = rid('g'), old = new Set(ids.map((id) => groupOf(state, id)).filter(Boolean));
  commit({ t: 'batch', ops: [...[...old].map((id) => ({ t: 'ungroup', id })), { t: 'group', id: gid, ids }], label: `Grouped ${ids.length} items` });
}
function ungroupSel() { const g = new Set(selIds().map((id) => groupOf(state, id)).filter(Boolean)); if (!g.size) { toast('Nothing grouped here'); return; } commit({ t: 'batch', ops: [...g].map((id) => ({ t: 'ungroup', id })), label: 'Ungrouped' }); }
function toggleFlag(flag) {
  const ids = selIds(); if (!ids.length) { toast(flag === 'lock' ? 'Select something to lock' : 'Select something to hide'); return; }
  if (flag === 'hide' && ids.some((id) => state.walls[id] || state.wins[id])) { toast('Walls and windows bound the rooms, so they can be locked but not hidden; hide furniture, doors and shapes'); return; }
  const on = !ids.every((id) => entity(id)[flag]);
  const all = flag === 'hide' ? [...new Set([...ids, ...ids.flatMap((id) => dormersOf(state, id).map((d) => d.id))])] : ids;      // a roof is hidden with the dormers on it
  commit({ t: 'setFlags', ids: all, set: { [flag]: on }, label: `${on ? (flag === 'lock' ? 'Locked' : 'Hid') : (flag === 'lock' ? 'Unlocked' : 'Showed')} ${what(state, ids)}` });
  if (flag === 'hide' && on) { selectIds([]); if (all.some((id) => state.shapes?.[id]?.hide && standsOn(state.shapes[id]))) toast('Hidden, not taken away: the opening under it stays in the roof. Shift+H shows it again'); }
}
// the one exception to the walls' force field: a piece truly built into the wall. Switched off, it comes out to the wall's face
function builtIn(id) { const f = state.furn[id]; if (f.lock) return toast('Locked. Press L to unlock it.'); commit({ t: 'setFlags', ids: [id], set: { built: !f.built }, label: f.built ? 'No longer built into the wall' : 'Built into the wall' }); }
function showAll() { const ids = [...Object.values(state.furn), ...Object.values(state.doors), ...Object.values(state.shapes || {}), ...Object.values(state.columns || {}), ...Object.values(state.beams || {}), ...Object.values(state.roofs || {}), ...Object.values(state.cases || {})].filter((x) => x.hide).map((x) => x.id); if (!ids.length) { toast('Nothing is hidden'); return; } commit({ t: 'setFlags', ids, set: { hide: false }, label: `Showed ${ids.length} hidden item${ids.length > 1 ? 's' : ''}` }); }

function delSelected() {
  const ids = selIds(); if (!ids.length) return;
  const L = ids.filter((id) => locked(state, id)); if (L.length) { toast('Locked items stay. Press L to unlock them first.'); return; }
  if (elev?.knobs?.pattern && ids.length === 1) return elev.knobs.out();      // one hole of a block wall stands for all of them, unless Only this one is ticked
  ui.selSet.clear(); const come = hangsOn(state, ids);      // the holes in it and the pieces on it
  const ops = [...ids, ...come].map((id) => state.furn[id] ? { t: 'delFurn', id, type: state.furn[id].type } : state.walls[id] ? { t: 'delWall', id } : state.doors[id] ? { t: 'delDoor', id } : state.stairs?.[id] ? { t: 'delStair', id, lift: isLift(state.stairs[id]), ...(isEsc(state.stairs[id]) ? { esc: true } : {}) } : state.shapes?.[id] ? { t: 'delShape', id } : memberOf(state, id) ? { t: 'delMember', id } : state.roofs?.[id] ? { t: 'delRoof', id } : state.cases?.[id] ? { t: 'delCase', id, label: `Removed a ${caseName(state.cases[id]).toLowerCase()}` } : { t: 'delWin', id });
  const up = [...new Set([...ids, ...come].map((id) => (standsOn(state.shapes?.[id]) ? id : dormerOf(state, state.wins[id] ? null : id)?.id)).filter(Boolean))], only = up.length && ids.every((id) => up.includes(id) || state.walls[id]?.stands), mine = come.filter((id) => state.shapes?.[id] && !up.includes(id)), n = mine.filter((id) => state.shapes[id].cut).length, k = mine.length - n, with_ = [n && `${n > 1 ? `${n} holes` : 'its hole'}`, k && `${k > 1 ? `${k} pieces` : 'the piece'} joined to it`, !only && up.length && (up.length > 1 ? `${up.length} dormers` : 'its dormer')].filter(Boolean).join(' and '), label = only ? `Deleted ${up.length > 1 ? `${up.length} dormers` : 'a dormer'}${with_ ? ` with ${with_}` : ''}` : come.length ? `Deleted ${what(state, ids)} with ${with_}` : `Deleted ${ids.length} items`;
  if (commit(ops.length === 1 ? ops[0] : { t: 'batch', ops, label }) && come.length) toast(label);
}
// R turns one piece of furniture a quarter turn in place (as before); anything else turns 90 degrees about its middle
function rotateSelected(dir = 1) {
  const ids = selIds(); if (!ids.length) return;
  const f = ids.length === 1 && state.furn[ids[0]];
  if (f) {
    if (f.lock) { toast('Locked. Press L to unlock it.'); return; }
    const p = A.furn.find((x) => x.f.id === f.id), cx = p.cx, cy = p.cy, r = (f.rot + (dir > 0 ? 1 : 3)) % 4;
    const q = place({ ...f, rot: r });
    ui.furnLast = { ...(ui.furnLast || {}), [sizeKey(f)]: { ...(f.name ? { name: f.name } : {}), ...(f.h != null ? { h: f.h } : {}), ...(f.w != null ? { w: f.w } : {}), ...(f.d != null ? { d: f.d } : {}), rot: r } };
    commit({ t: 'moveFurn', id: f.id, type: f.type, ...(f.x % 1 || f.y % 1 ? { x: f.x + (p.draw.w - q.draw.w) / 2, y: f.y + (p.draw.h - q.draw.h) / 2 } : { x: Math.round(f.x + cx - q.cx), y: Math.round(f.y + cy - q.cy) }), rot: r });
    return;
  }
  if (ids.every((id) => state.doors[id] || state.wins[id])) { toast('Doors and windows turn with their wall; click a door to flip it'); return; }
  run(rotateOp(state, ids, dir > 0 ? -90 : 90), false);
}

// what a finger ends with a button (finger.js): Enter while a line, a stair or a curve is under way, Esc for what is only being held
function underWay() {
  if (ui.in3d || drag || elev) return null; if (ui.numPrompt === 'Offset' && ui.sel && state.walls[ui.sel]) return { t: 'Done', field: 'How far, like 12 or 3\'6', go: (v) => { if (!v.trim()) { ui.numeric = null; ui.numPrompt = null; paint(); studio.sync(); return; } ui.numeric = v; applyNumeric(); studio.sync(); } };
  if (ui.room) return { t: 'Done', field: 'Like 40 x 30', quiet: true, go: (v) => { ui.numeric = v; applyNumeric(); if (ui.room) ui.numeric = null; studio.sync(); } };
  if (placing) return { t: 'Cancel', go: disarm }; if (shapes?.ring && !shapes.ring.pick) return { t: 'Done', field: 'How far, like 4', quiet: true, go: (v) => { for (const c of v.trim()) shapes.type(c); shapes.enter(); } }; if (chain) return { t: chain.was || chain.pts?.length > 1 ? 'Done' : 'Cancel', go: endChain };
  const D = ui.stairDraft, end = () => { ui.stairDraft = null; ui.stairGhost = null; ui.snap = null; ui.stairTip = null; pull.why = null; paint(); studio?.tray?.say?.(); };
  if (D && ui.tool === 'stair') return D.pts?.length > 1 || D.runs?.length ? { t: 'Done', go: () => { if (!ui.stairFree || !pull.finish()) finishStair(); } } : { t: 'Cancel', go: end };
  if (D && ui.tool === 'lift') return { t: 'Cancel', go: end }; if (ui.circle) return { t: 'Cancel', go: backOne }; return null;
}
// Undo while something is being drawn takes the last point of it back
function backOne() { if (shapes?.open && !elev && (shapes.busy() || shapes.ring) && shapes.back()) return; if (cancelDrag()) return; if (ui.room) return roomDrop(); if (chain?.pts) { curveBack(); return; } if (ui.tool === 'stair' && ui.stairDraft) { if (!ui.stairFree || !pull.back()) stairBack(); return; } if (ui.circle) { ui.circle = null; preview = null; ui.hover = null; paint(); return; }
  if (chain) { const { was } = chain; if (!was) { endChain(); return; } doUndo(); chain = { ...was, id: rid('w'), op: null }; ui.chain = was.a; ui.snap = null; setState('chain'); paint(); return; } doUndo(); }
function doUndo() {
  if (ui.lotOn && lastSite(0)) { siteC.siteUndo(project); recompute(); return; }      // with the lot picked, what is undone is its last setback
  if (asking) { leaveIt(); return; } const by = lv.bornBy(project, project.activeLevel); if (by) project.activeLevel = by.from;      // nothing was drawn on this level yet: what there is to undo is the level
  const op = tipOf();
  // the roof went up with that level, and the level was drawn on since, so it would stay: taken back here, the house would have the roof twice
  if (op?.t === 'addLevels' && op.ops) { const on = op.ids.find((id) => project.compartments[id] && !lv.untouched(project, op, id)); if (on) { const n = project.compartments[on].levelName; toast(`The roof went up to ${n}, and ${n} was changed since. Undo that first, on ${n}`); return; } }
  hist.undo(L()); settle(op, 'was', 'set');
}
function doRedo() {
  if (ui.lotOn && lastSite(1)) { siteC.siteRedo(project); recompute(); return; }
  const b = hist.branch(L()), op = L().head === b.ops.length ? b.redo?.[b.redo.length - 1] : null;
  if (op?.t === 'ownLevel' && op.to) {      // the level had its drawing back in common with this one, so the step waited here (settle)
    b.redo.pop(); if (!project.compartments[op.id]?.sameAs || !lv.unlinkLevel(project, op.id)) return doRedo(); project.activeLevel = op.id; const c = hist.branch(L()); c.ops.push(op); c.redo = []; L().head = c.ops.length; return levelsMoved(op.label);
  }
  const n = hist.branch(L()).ops.length; if (hist.redo(L())) settle(hist.branch(L()).ops.length > n ? tipOf() : null, 'set', 'was'); else toast('Nothing to redo');
}
function levelsMoved(say) { lvCache.clear(); ui.selSet.clear(); recompute(); renderLevels(); toast(say); }
// the newest step, when that is where we stand; and a level's height, slab or name put back or done again with its step
const tipOf = () => { const b = hist.branch(L()); return L().head === b.ops.length ? b.ops[b.ops.length - 1] : null; };
function settle(op, to, from) {
  preview = null; const names = (ids) => ids.map((id) => project.compartments[id]?.levelName || 'A level').join(', ');
  if (op?.t === 'addLevels') {
    if (to !== 'was') { lv.giveAdded(project, op); return levelsMoved(op.label); } const r = lv.takeAdded(project, op), n = r.gone.length, k = r.kept.length;
    return levelsMoved(k ? `${names(r.kept)} ${k > 1 ? 'stay: they were' : 'stays: it was'} drawn on since` : n > 1 ? `${n} levels taken away. Redo brings them back` : 'The level is taken away. Redo brings it back');
  }
  if (op?.t === 'ownLevel') {
    if (to !== 'was') { const again = lv.ownStep(project, op.id, op.label); if (again) op.mark = again.mark; return levelsMoved(op.label); }
    const ok = lv.relink(project, op); if (ok && op.to) (hist.branch(L()).redo ||= []).push(op);      // its own history went with its own drawing: the step waits with the one they share
    return levelsMoved(ok ? `${names([op.id])} shows the same floor again` : `${names([op.id])} stays its own: the other was drawn on since`);
  }
  if (op?.t === 'setName') { if ((project.name || '') === (op[from] || '')) { if (op[to]) project.name = op[to]; else delete project.name; } recompute(); studio?.sync(); return; }
  if (op?.t === 'dropLevel') { if (to === 'was') lv.putLevelBack(project, op.back); else lv.removeLevel(project, op.id); lvCache.clear(); ui.selSet.clear(); recompute(); renderLevels(); toast(to === 'was' ? `${op.label.replace(/^Deleted /, '')} is back` : op.label); return; } const kept = op?.t === 'setLevel' ? lv.putLevels(project, op[to], op[from]) : mt.matSteps(op).reduce((n, q) => n + mt.putMats(project, q[to], q[from]), putKept(op, to, from)); recompute(); if (op?.t === 'setLevel') renderLevels(); if (kept) toast('Left as it is: it was changed again from another level since');
}
// The stairs tool on the top level, with no stair up to it yet: the stair that is wanted starts on the level below, so that level is opened, and said. Put away with nothing drawn, one is back up
let cameUp = null;
function stairsFrom(t) {
  const L = lv.levelList(project), i = L.findIndex((l) => l.id === project.activeLevel), none = (id) => !Object.values(levelState(id).stairs || {}).some((q) => !isLift(q)), on = (x) => x === 'stair' || x === 'escalator';
  if (on(t)) { if (i < 1 || i < L.length - 1 || !none(L[i - 1].id)) return; const up = L[i], from = L[i - 1]; cameUp = null; switchLevel(from.id); cameUp = { up: up.id, from: from.id }; toast(`${from.name} is open: ${t === 'stair' ? 'the stair' : 'the escalator'} climbs from here up to ${up.name}`); return; }
  const c = cameUp; cameUp = null; if (on(ui.tool) && c && c.from === project.activeLevel && none(c.from) && L.some((l) => l.id === c.up)) switchLevel(c.up);
}
function setTool(t) {
  disarm(); ground?.drop(); if (catalog?.open) catalog.show(false);
  // switching between the wall and arc tools keeps a chain going (press A mid-chain for a tangent arc)
  if (chain && (t === 'curve' || chain.pts) && t !== ui.tool) endChain();      // a curve is one wall: it ends when the tool changes
  if (chain && t === 'select') { chain = null; ui.chain = null; preview = null; ui.refs = null; ui.numeric = null; setState('idle'); }
  if (drag && drag.mode === 'wallDraw' && t === 'select') cancelDrag();
  if (ui.tool === 'lift' && preview) { preview = null; liftKey = ''; renderTop(); }
  if (t !== ui.tool) stairsFrom(t);
  ui.tool = t; ui.snap = null; ui.circle = null; if (ui.room) { ui.room = null; ui.numeric = null; preview = null; } if (t !== 'select') ui.roomPt = null; ui.hover = null; ui.stairDraft = null; ui.stairGhost = null; ui.stairTip = null; ui.caseDraft = null; ui.caseGhost = null; ui.caseAt = null; if (t === 'select') ui.refs = null; cv.style.cursor = t === 'select' ? 'default' : 'crosshair';
  document.querySelectorAll('[data-tool]').forEach((b) => b.classList.toggle('on', b.dataset.tool === t));
  if (chain) { const ev = lastMove; if (ev) chainPreview(ev); }
  renderDraw(); syncInsp(); paint();
}
let lastMove = null; cv.addEventListener('pointermove', (e) => { lastMove = e; });
document.querySelectorAll('[data-tool]').forEach((b) => b.addEventListener('click', () => setTool(b.dataset.tool)));
function doFork() { const b = hist.fork(L()); toast(`Forked: ${b.name}`); recompute(); }

// ---------- top bar ----------
function renderTop() {
  const a = current().A, m = a.metrics, n = a.counts;
  $('unitHeader').textContent = a.header;
  // dots carry meaning: red = problems (break a rule), amber = warnings, grey = none
  $('hud').innerHTML = [
    [`${n.geometry}`, a.hard ? 'red' : n.geometry ? 'amber' : 'green', `${n.geometry} geometry issue${n.geometry === 1 ? '' : 's'}`],
    [`${n.note}`, n.note ? 'amber' : '', `${n.note} design note${n.note === 1 ? '' : 's'}`],
    ...(ui.lens.code || ui.lens.access ? [[`${n.code} code`, n.code ? 'ring' : '', `${n.code} building-code note${n.code === 1 ? '' : 's'}: advice only`]] : []),
    [`${Math.round(m.gross)} SF`, '', 'Gross area'],
    [`${Math.round(m.efficiency * 100)}%`, '', `Efficiency · hall ${Math.round(m.circulation)} SF`],
    [`${m.newRisers} riser${m.newRisers === 1 ? '' : 's'}`, m.newRisers ? 'amber' : '', 'New plumbing risers'],
  ].map(([v, c, t], i) => `<span title="${t}">${i < 2 || c ? `<i class="${c}"></i>` : ''}${v}</span>`).join('');
}

// ---------- right panel ----------
// What the inspector is for right now. Nothing in hand: closed, and the drawing has the room. Project (site, levels, rooms, checks,
// suggestions, branches) opens from its button and stays open until it is closed; this browser remembers which.
function inspMode() {
  if (placing) return 'off';
  if (ui.selSet.size) return 'sel';
  if (ui.project || ui.sitePick || ui.siteMove) return 'project';
  return DRAWS.has(ui.tool) ? 'draw' : cardRoom() ? 'room' : 'off';
}
function syncInsp() {
  if (!state || !A) return;
  if (studio) { studio.held(); return; }
  const m = inspMode(), el = $('insp'), was = el.dataset.mode, root = document.documentElement.style; el.hidden = m === 'off'; el.dataset.mode = m;
  $('bProj').hidden = m !== 'off'; $('bProj').setAttribute('aria-expanded', m === 'project');
  $('inspTips').hidden = !$('sel').querySelector('.hint') || m === 'draw' || m === 'room';
  if (ui.sheet) return;
  // an elevation keeps the panel's room while it is open, also when nothing is held: the drawing never moves under the hand
  const free = m === 'off' && !document.body.classList.contains('elev-on'), had = root.getPropertyValue('--R') !== '';
  if (free) root.setProperty('--R', '-14px'); else root.removeProperty('--R');
  if ((was === 'off') !== (m === 'off') || free !== had) { placeLenses(); paint(); }      // the north arrow and the data credit stay clear of the panel
}
function setProject(on) { ui.project = on; try { localStorage.setItem('stroom-project', on ? 'open' : ''); } catch (e) { /* until the page closes */ } if (!on) ui.siteMove = ui.sitePick = false; renderPanel(); paint(); }
function closeInsp() {
  const m = inspMode(); if (m === 'sel') { selectIds([]); if (ui.project) setProject(false); } else if (m === 'draw') setTool('select'); else { ui.roomPt = null; setProject(false); }
  $('bProj').focus();
}
function toggleHelp(on = $('help').hidden) { $('help').hidden = !on; $('bHelp').setAttribute('aria-expanded', on); $('bHelp').classList.toggle('on', on); }
function renderPanel() { panelBody(); if (studio?.showing) projectBody($('projAll')); syncInsp(); }
function panelBody() {
  renderForks(); renderBranches();
  const el = $('sel');
  const id = ui.sel;
  if (ui.selSet.size > 1) { multiPanel(el); return; }
  if (id && state.walls[id] && !isAxis(state.walls[id])) { el.innerHTML = wallProps(id) + `<div class="row"><button id="bDoor">Add door</button><button id="bWin">Add window</button><button id="bDelW">Delete</button></div>
      <p class="hint">Drag the wall to move it, its ends to stretch or turn it, ${isSpline(state.walls[id]) ? 'a round point to reshape it' : 'the diamond to curve it'} (it snaps tangent to a joined wall). Drag the small circle in a corner to round it. Joined walls follow.</p>`;
    wireWallProps(id); $('bDelW').onclick = delSelected; $('bDoor').onclick = () => addOpening('door', id); $('bWin').onclick = () => addOpening('window', id); return; }
  if (id && state.walls[id]) {
    const w = state.walls[id], r = wallRange(w), len = (r.hi - r.lo) * 6;
    el.innerHTML = wallProps(id) + `
      <div class="legend"><i class="g"></i>works <i class="a"></i>works, worse <i class="r"></i>breaks something</div>
      <h4>Why is it here?</h4><div id="wallWhy">${whyHtml(w)}</div>
      <div class="row"><button id="bDoor">Add door</button><button id="bWin">Add window</button><button id="bDelW">Delete</button></div>
      <p class="hint">Drag the wall to slide it, its ends to stretch it. Drag it off the plan to delete. Drag the small circle in a corner to round it. Double-click a wall for a door, Alt+double-click for a window.</p>`;
    wireWallProps(id);
    $('bDelW').onclick = delSelected;
    $('bDoor').onclick = () => addOpening('door', id); $('bWin').onclick = () => addOpening('window', id);
    return;
  }
  if (id && state.stairs?.[id]) { stairPanel(el, id); return; }
  if (id && state.roofs?.[id]) { roofPanel(el, id); return; }
  if (id && state.cases?.[id]) { casePanel(el, id); return; }
  if (id && state.furn[id]) {
    const p = A.furn.find((x) => x.f.id === id), mine = A.checks.filter((c) => c.furn === id);
    el.innerHTML = `<h3>${esc(p.def.name)}</h3><p class="muted">${p.win} × ${p.din} in · in ${p.room ? p.room.name : 'no room'}</p>
      ${ui.lens.code ? `<h4>Clearances (advice)</h4><ul>${p.zones.map((z) => { const R = RULES[z.rule]; const st = z.state === 'ok' ? 'fix' : 'code';
        return `<li class="${st}">${esc(R.text)}: ${R.hard} in${R.soft > R.hard ? ` (comfortable ${R.soft})` : ''}<small>${esc(R.source)} · ${R.status}</small></li>`; }).join('')}</ul>` : ''}
      ${mine.length ? `<h4>Issues</h4><ul>${mine.map((c) => `<li class="${c.level}">${esc(c.msg)}</li>`).join('')}</ul>` : ''}
      ${p.wake ? wakePanel(p) : ''}
      ${furnExtra(id, p)}
      <div class="row"><button id="bRot">Rotate (R)</button><button id="bDelF">Delete</button></div>`;
    $('bRot').onclick = () => rotateSelected(1); $('bDelF').onclick = delSelected; wireFurnExtra(id, p);
    if (p.wake) {
      const f = state.furn[id];
      $('wakeT').onchange = (e) => { const [h, m] = e.target.value.split(':').map(Number); if (!isNaN(h)) commit({ t: 'setFurn', id, type: f.type, set: { wake: h * 60 + (m || 0) }, label: `Wake time set to ${clock(h * 60 + (m || 0))}` }); };
      $('wakeP').onchange = (e) => commit({ t: 'setFurn', id, type: f.type, set: { sun: e.target.value }, label: e.target.value === 'avoid' ? 'Sleeper avoids morning sun' : 'Sleeper wants morning sun' });
      el.querySelectorAll('[data-seek]').forEach((b) => (b.onclick = () => { const [se, m] = b.dataset.seek.split(':').map(Number); ui.sun = { season: se, minutes: m }; if (!ui.lens.sun) setLens('sun', true); else recompute({ keepForks: true }); }));
    }
    return;
  }
  if (id && state.doors[id]) {
    const d = state.doors[id], g = A.doors.find((x) => x.id === id), w = state.walls[d.wall], wIn = Math.round(d.width * CELL_IN);
    el.innerHTML = `<h3>${d.up ? `${GARAGE[d.up]} garage door` : 'Door'} · ${wIn} in${w && isCurved(w) ? ' · in a curved wall' : w && !isAxis(w) ? ' · in an angled wall' : ''}</h3>
      ${g && !g.valid ? '<ul><li class="hard">It runs into a wall that joins this one, or off the end. Drag it clear.</li></ul>' : ''}
      <div class="row"><button id="bSw">Flip swing</button><button id="bHi">Flip hinge</button></div>
      ${openExtra(id, 'door')}
      <div class="row opts"><label class="dw">Width<input id="dW" data-len="in" type="text" value="${fmtIn(wIn)}" title="Any width; over 48 in it is a pair"></label>${[30, 36, 42, 72].map((v) => `<button data-w="${v}" class="${v === wIn ? 'on' : ''}">${v} in${v > 48 ? ' pair' : ''}</button>`).join('')}<button id="bDelD">Delete</button></div>
      <p class="hint">Drag the door along its wall, or onto another wall: it snaps to the middle of the clear stretch and to 2 in steps, with the distances shown. Arrow keys nudge it 2 in. Tap it to cycle the swing.${w && w.bulge ? ' The leaf is flat; the opening follows the curve, its jambs square to the wall.' : ''}</p>`;
    $('bSw').onclick = () => commit({ t: 'setDoor', id, set: { swing: -d.swing } });
    $('bHi').onclick = () => commit({ t: 'setDoor', id, set: { hinge: 1 - d.hinge } });
    el.querySelectorAll('[data-w]').forEach((b) => (b.onclick = () => resizeOpening('door', id, +b.dataset.w / CELL_IN)));
    num2($('dW'), (v) => { const i = /^\s*\d+(\.\d+)?\s*$/.test(v) ? parseFloat(v) : lenIn(v); if (!i || i < 18 || i > 480) return toast('Type a width between 18 in and 40 ft, like 36 or 6\''); resizeOpening('door', id, i / CELL_IN); });
    $('bDelD').onclick = delSelected; wireOpenExtra(id, 'door');
    return;
  }
  if (id && state.wins[id]) {
    const o = state.wins[id], g = (A.wins || []).find((x) => x.id === id), w = state.walls[o.wall], curved = w && isCurved(w);
    el.innerHTML = `<h3>${o.into ? 'Niche' : o.fill === 'solid' ? 'Solid on a wall' : shaped(o) ? nameOf(o) : o.fill === 'none' ? (o.make?.cut ? 'Patterned panel' : 'Opening') : 'Window'} · ${Math.round(o.width * CELL_IN)} in${curved ? ' · in a curved wall' : ''}</h3>
      ${g && !g.valid ? '<ul><li class="hard">It runs into a wall that joins this one, or off the end. Drag it clear.</li></ul>' : ''}
      <div class="props">
        <label>Width<input id="nW" type="number" min="12" max="240" step="2" value="${Math.round(o.width * CELL_IN)}"><em>in</em></label>
        <label>Sill<input id="nS" type="number" min="0" max="90" step="1" value="${o.sill}"><em>in</em></label>
        <label>Head<input id="nH" type="number" min="24" max="${headMost(o)}" step="1" value="${Math.round(o.head * 100) / 100}"><em>in</em></label>
      </div>
      ${curved ? `<div class="row opts"><button id="gC" class="${o.glaze !== 'flat' ? 'on' : ''}">Curved glass</button><button id="gF" class="${o.glaze === 'flat' ? 'on' : ''}">Flat panes</button></div>` : ''}
      ${openExtra(id, 'window')}
      <div class="row"><button id="bElN" title="I">Open its elevation</button><button id="bWaN" title="The wall it stands in. Tab does the same">Select its wall</button><button id="bDelN">Delete</button></div>
      <p class="hint">Drag the window along its wall, or onto another wall. Arrow keys nudge it 2 in.${curved ? ' Curved glass follows the wall; flat panes (36 in at most each) are cheaper to make.' : ''} ${state.shell.open ? 'A window in an outside wall gives the room its window, daylight and sun; one in an inside wall lets sight and sun through.' : 'A window in a drawn wall is glass inside the unit: it lets sight and sun through, but daylight depth still counts the shell\'s windows only.'}</p>`;
    const num = (el, f) => { el.onchange = () => { const v = parseFloat(el.value); if (!isNaN(v)) f(v); }; el.onkeydown = (e) => { if (e.key === 'Enter') el.blur(); }; };
    num($('nW'), (v) => resizeOpening('window', id, Math.max(12, Math.min(240, v)) / CELL_IN));
    num($('nS'), (v) => commit({ t: 'setWin', id, set: { sill: Math.max(0, Math.min(o.head - 12, v)) }, label: `Window sill ${v} in` }));
    num($('nH'), (v) => commit({ t: 'setWin', id, set: { head: Math.max(o.sill + 12, Math.min(Math.max(headMost(o), o.head), v)) }, label: `Window head ${v} in` }));
    if (curved) { $('gC').onclick = () => commit({ t: 'setWin', id, set: { glaze: 'curved' }, label: 'Curved glass' }); $('gF').onclick = () => commit({ t: 'setWin', id, set: { glaze: 'flat' }, label: 'Flat panes' }); }
    $('bElN').onclick = () => showElevation(id); $('bWaN').onclick = () => selectIds([o.wall]); $('bDelN').onclick = delSelected; wireOpenExtra(id, 'window');
    return;
  }
  if (studio) { el.innerHTML = cardRoom() ? `<div id="roomCard">${roomCard()}</div>` : ''; wireRoomCard(el); return; }
  projectBody(el);
}
// the unit: its level, site, rooms and checks
function projectBody(el) {
  const rank = (c) => (c.level === 'hard' || c.below ? 0 : 1), list = (kind) => A.checks.filter((c) => c.kind === kind && (c.tag !== 'access' || ui.lens.access)).sort((a, b) => rank(a) - rank(b));
  const geom = list('geometry'), noted = list('note'), walk = list('code').filter((c) => c.tag === 'clear'), code = list('code').filter((c) => c.tag !== 'clear'), planted = list('garden');
  const rows = (L) => `<ul class="issues">${L.map((c) => `<li class="${c.level}" data-key="${c.key}">${esc(c.msg)}<small>${esc(RULES[c.rule]?.source || '')}${RULES[c.rule]?.status && RULES[c.rule].status !== RULES[c.rule].source?.toLowerCase() ? ' · ' + RULES[c.rule].status : ''}</small></li>`).join('')}</ul>`;
  const st = site();
  const sd = siteSt.data;
  el.innerHTML = `${studio ? '' : `<div id="roomCard">${roomCard()}</div>`}<div id="proj"><section data-sec="level">` + levelPanel() + `</section><section data-sec="site"><h3>Site</h3>${sitePanel()}
    <div class="row">${sd || state.shell.open ? '' : `<select id="place" style="width:auto">${PLACES.map((pl, i) => `<option value="${i}" ${pl.place === st.place ? 'selected' : ''}>${pl.place}</option>`).join('')}</select>`}
    <button id="nL" class="rot" title="Turn north 45° anticlockwise" aria-label="Turn north 45° anticlockwise"><svg viewBox="0 0 20 20"><path d="M5 9a6 6 0 1 1 2 5M5 4v5h5"/></svg></button><span class="lab">${sd ? 'Turn the plan · ' : ''}Plan up faces ${compass(st.north)} (${Math.round(st.north)}°)</span><button id="nR" class="rot" title="Turn north 45° clockwise" aria-label="Turn north 45° clockwise"><svg viewBox="0 0 20 20"><path d="M15 9a6 6 0 1 0-2 5M15 4v5h-5"/></svg></button></div>
  </section><section data-sec="rooms"><h3>Rooms</h3><ul class="rooms">${A.rooms.filter((r) => r.area >= 6).map((r) => `<li data-room="${r.id}" title="Name it, say what it is for, or open its floor"><span>${esc(r.name)}</span><b>${r.open ? 'open' : Math.round(r.area) + ' sf' + highOf(r)}</b></li>`).join('')}</ul></section>
    <section data-sec="checks"><h3>Geometry · ${geom.length}</h3>${geom.length ? rows(geom) : `<p class="muted">No geometry issues found${lv.levelList(project).length > 1 ? ' on this level' : ''}.</p>`}
    ${noted.length ? `<h3>Design notes · ${noted.length}</h3>${rows(noted)}` : ''}
    ${ui.lens.garden ? `<h3>Garden · ${planted.length}</h3>${planted.length ? rows(planted) : '<p class="muted">Nothing to say about the garden.</p>'}` : ''}
    <h3>Walking room${ui.lens.clear || ui.lens.code ? ` · ${walk.length}` : ''}</h3>${walk.length ? rows(walk) : `<p class="muted">${ui.lens.clear || ui.lens.code ? 'No piece was found short of room.' : 'Not checked. Turn on Clearances to measure the room round each piece.'}</p>`}
    <h3>Building code${ui.lens.code || ui.lens.access ? ` · ${code.length}` : ''}</h3>
    <p class="muted">${ui.lens.code ? 'Advice only: it never blocks or changes your drawing. Mostly US house rules, not verified; a hotel, office or other building has its own.' : 'Not checked. Turn it on for advice on building code and clearances.'}</p>
    <div class="row"><button id="codeOn" role="switch" aria-checked="${ui.lens.code}" class="${ui.lens.code ? 'on' : ''}">${ui.lens.code ? 'Turn code checks off' : 'Turn code checks on'}</button></div>
    ${code.length ? rows(code) : ui.lens.code ? '<p class="muted">Nothing flagged. That is not proof of compliance.</p>' : ''}</section><section data-sec="materials">${matPanel()}</section></div>`;
  if ($('place')) $('place').onchange = (e) => { const pl = PLACES[+e.target.value]; commit({ t: 'setSite', set: { ...pl }, label: `Location set to ${pl.place}` }); };
  $('codeOn').onclick = () => { setLens('code', !ui.lens.code); localStorage.setItem('stroom-code', ui.lens.code ? 'on' : 'off'); };
  wireSitePanel(); wireLevelPanel(); wireRoomCard(el); wireMatPanel(el);
  const turn = (d) => { if (project.activeLevel !== lv.L1) return toast('North belongs to the whole building: turn it on Level 1'); const n = (((st.north + d) % 360) + 360) % 360; commit({ t: 'setSite', set: { north: n }, label: `Set north: plan up faces ${compass(n)}` }); };
  $('nL').onclick = () => turn(-45); $('nR').onclick = () => turn(45);
  el.querySelectorAll('.issues li').forEach((li) => li.addEventListener('click', () => {
    const c = A.checks.find((x) => x.key === li.dataset.key); ui.flash = c.key; if (c.furn) ui.sel = c.furn; else if (c.shape && entity(c.shape)) selectIds([c.shape]); renderPanel(); paint();
    setTimeout(() => { ui.flash = null; paint(); }, 1400);
  }));
}

// ---------- site panel ----------
const fmt = (n) => Math.round(n).toLocaleString('en-US');
function sitePanel() {
  const d = siteSt.data, c = siteC.compartments(project).site, busy = ui.siteBusy;
  const box = `<div class="row site-q"><input id="siteQ" type="text" placeholder="Address, parcel ID or lat, lon" value="${esc(busy || d?.query.text || '')}" ${busy ? 'disabled' : ''}><button id="siteGo" ${busy ? 'disabled' : ''}>${busy ? 'Looking…' : 'Find'}</button></div>`;
  if (busy) return box + '<p class="muted">Looking up the lot, the buildings around it and the streets. The county and OpenStreetMap can take up to half a minute.</p>';
  let h = box + (ui.siteErr ? `<p class="site-err">${esc(ui.siteErr)}</p>` : '');
  if (!d) return h + '<div class="row opts"><button id="siteMap">Browse the map</button></div><p class="muted">Find a real lot. Lots are on the map for Franklin and Hamilton Counties, Ohio (Columbus, Cincinnati, with building heights and pavement), Cook County, Illinois (Chicago) and Harris County, Texas (Houston); anywhere else gets buildings and streets from OpenStreetMap.</p>';
  const L = d.lot, hb = { ...(d.summary.heights || {}) }; for (const q of doubted(d).values()) { hb[q.height.was]--; hb.assumed = (hb.assumed || 0) + 1; }
  const hTxt = ['measured', 'estimated', 'tagged', 'storeys', 'assumed'].filter((k) => hb[k]).map((k) => `${hb[k]} ${k === 'storeys' ? 'from storeys' : k}`).join(' · ');
  h += L ? `<div class="site-lot"><b>Lot ${esc(L.id)}</b><span>${esc(L.address || '')}</span><span>${fmt(L.area_m2)} m² · ${fmt(L.area_m2 * 10.7639)} sf${L.stated_acres ? ` · ${L.stated_acres.toFixed(3)} ac on record` : ''}</span><span class="muted">${esc(L.use || '')} · ${esc(L.basis)}</span></div>`
         : `<div class="site-lot"><b>No lot line</b><span>${esc(d.query.matched || '')}</span></div>`;
  h += `<ul class="rooms"><li><span>Buildings</span><b>${d.summary.buildings}</b></li><li class="sub"><span>${hTxt}</span></li><li><span>Streets · walks</span><b>${d.summary.roads} · ${d.summary.walks}</b></li>${d.summary.surfaces ? `<li><span>Mapped pavement areas</span><b>${d.summary.surfaces}</b></li>` : ''}<li><span>Parcels</span><b>${d.summary.parcels}</b></li></ul>`;
  h += `<div class="row opts site-act">${L ? '<button id="siteSet">Setback</button>' : ''}<button id="siteFit">Fit the site</button><button id="siteMove" class="${ui.siteMove ? 'on' : ''}">${ui.siteMove ? 'Done moving' : 'Move the plan'}</button><button id="siteMap">Map</button><button id="sitePick" class="${ui.sitePick ? 'on' : ''}">${ui.sitePick ? 'Click a parcel…' : 'Next door'}</button><button id="siteClear">Remove</button></div>`;
  const inWay = (ui.siteGeo?.buildings || []).filter((b) => b.way), notes = [...(inWay.length ? [`${inWay.length === 1 ? 'One building' : `${inWay.length} buildings`} on the map ${inWay.length === 1 ? 'stands' : 'stand'} where yours does${inWay.some((b) => b.name) ? ` (${inWay.map((b) => b.name).filter(Boolean).join(', ')})` : ''}. Shown as a dashed outline only. If the place is wrong, use Move the plan.`] : []), ...d.warnings, ...(ui.siteGeo?.notes || [])];
  if (notes.length) h += `<ul class="site-warn">${notes.map((w) => `<li>${esc(w)}</li>`).join('')}</ul>`;
  h += `<details class="site-src"><summary>Sources</summary><ul>${Object.values(d.sources).map((s) => `<li><b>${esc(s.name)}</b><small>${esc(s.licence)}${s.via ? ' · via ' + esc(s.via) : ''} · ${esc(s.accuracy)}</small></li>`).join('')}</ul><p class="muted">Heights: measured = county roof height; from storeys = storeys × ${d.assumptions.storey_m} m; assumed = no data, or a mapped height no such building can have (dashed outline, marked *). ${d.summary.surfaces ? 'Pavement, sidewalks and parking are the county’s mapped areas.' : 'Street widths are estimates' + (d.summary.pavement_edges ? '; the solid grey lines are the county’s real pavement edges.' : '.')}${d.origin.tz ? ` Sun: ${esc(d.origin.tz)} (${esc(d.origin.tz_basis || '')}).` : ''}</p></details>`;
  if (c.ops.length) h += `<div class="row site-hist"><button id="siteUndo" ${c.head ? '' : 'disabled'} title="Undo a site change">↶</button><button id="siteRedo" ${c.head < c.ops.length ? '' : 'disabled'} title="Redo a site change">↷</button><span class="muted">Site step ${c.head} / ${c.ops.length}${c.head ? ' · ' + esc(c.ops[c.head - 1].label || '') : ''}</span></div>`;
  return h;
}
function wireSitePanel() {
  const q = $('siteQ'); if (!q) return;
  $('siteGo').onclick = () => findSite(q.value);
  q.onkeydown = (e) => { if (e.key === 'Enter') findSite(q.value); e.stopPropagation(); };
  const on = (id, f) => { if ($(id)) $(id).onclick = f; };
  on('siteSet', () => { studio?.shutSheet?.(); setbackMode(true); });
  on('siteFit', () => { fitSite(); paint(); });
  on('siteMap', () => openMap());
  on('siteMove', () => { ui.siteMove = !ui.siteMove; ui.sitePick = false; renderPanel(); });
  on('sitePick', () => { ui.sitePick = !ui.sitePick; ui.siteMove = false; renderPanel(); paint(); });
  on('siteClear', () => { ui.siteMove = ui.sitePick = false; siteOp({ t: 'clearSite', label: 'Removed the site' }); fit(); paint(); });
  on('siteUndo', () => { siteC.siteUndo(project); recompute(); });
  on('siteRedo', () => { siteC.siteRedo(project); recompute(); });
}

// The wall's own settings and how each of its ends is joined (read from the solved geometry).
const ENDTXT = (j, off, curved) => off ? 'join turned off: kept apart' : !j ? 'free end' : j.kind === 'T' ? 'tees into a wall' : j.kind === 'I' ? (curved ? 'runs on smoothly (tangent) into a wall' : 'runs straight on into a wall') :
  j.mode === 'miter' ? 'corner, mitred' : j.runs ? 'corner, butt: this wall runs through' : 'corner, butt: stops against the other wall';
// a curve's own lines: what it runs through, its tightest bend, and whether it meets its neighbours smoothly
function curvePanel(w) {
  if (!isSpline(w)) return `<div class="row">${btn('cvOn', 'Curve through points', 'Puts a point in the middle to pull; drag the small dots to add more')}</div>`;
  const R = tightest(w) * CELL_IN, half = (w.thick ?? DEF_T_IN) / 2, loop = isLoop(w), smooth = loop ? [] : [0, 1].filter((e) => smoothDir(w, e));
  return `<p class="muted">${w.via.length + (loop ? 1 : 2)} points${loop ? ', closed' : ''} · tightest bend ${R > 12000 ? 'none' : 'radius ' + ftIn(Math.round(R))}<small>Drag a point to reshape, a small dot to add one, double-click a point to remove it.</small></p>${R <= half ? '<p class="note">One bend is tighter than the wall is thick: its inside face folds.</p>' : ''}
    <div class="row opts">${smooth.map((e) => `<button data-smooth="${e}" class="${w.tan?.[e] ? 'on' : ''}" title="On: runs on from the wall it meets without a kink. Off: makes a corner">Smooth ${e ? 'end' : 'start'}</button>`).join('')}</div>`;
}
// the direction that would carry the curve smoothly on from (or into) the wall it meets at an end
function smoothDir(w, e) {
  const p = e ? [w.x2, w.y2] : [w.x1, w.y1];
  for (const o of Object.values(floorOf(state).walls)) if (o.id !== w.id) for (const k of [0, 1]) if (dist(k ? [o.x2, o.y2] : [o.x1, o.y1], p) < JOIN_EPS) { const into = travelAt(o, k).map((v) => (k ? v : -v)); return e ? into.map((v) => -v) : into; }
  return null;
}
function wallProps(id) {
  const w = state.walls[id], P = centerline(w), g = A.geo.walls.get(id), lenIn = Math.round(pathLength(P) * CELL_IN);
  const ang = Math.round(((-Math.atan2(w.y2 - w.y1, w.x2 - w.x1) * 180) / Math.PI + 360) % 180);
  const cr = cornerOf(state, id), kind = isLoop(w) ? 'loop' : isCurved(w) ? 'curved' : isAxis(w) ? '' : `${ang}°`;
  const sel = (e) => `<select data-end="${e}">${[['auto', 'Join: auto'], ['miter', 'Join: mitre'], ['butt', 'Join: butt (stop here)'], ['off', 'Join: off']].map(([v, t]) => `<option value="${v}" ${((w.join && w.join[e]) || 'auto') === v ? 'selected' : ''}>${t}</option>`).join('')}</select>`;
  return `<h3>Wall · ${ftIn(lenIn)}${kind ? ' · ' + kind : ''}</h3>
    <div class="props">
      <label>Thickness<input id="wT" type="number" min="2" max="60" step="0.5" value="${w.thick ?? DEF_T_IN}"><em>in</em></label>
      <label>Height<input id="wH" type="number" min="12" max="240" step="1" value="${w.height ?? ''}" placeholder="${wallHs(state, w)}" title="Empty: the wall rises to the slab above (${wallHs(state, w)} in on this level)"><em>in</em></label>
      ${isSpline(w) ? '' : `<label>Curve<input id="wB" type="number" step="1" value="${Math.round((w.bulge || 0) * CELL_IN)}"><em>in</em></label>`}
      ${cr ? `<label title="The radius of the arc that meets both walls smoothly">Corner radius<input id="wR" data-len="ft" type="text" value="${cr.exact ? fmtIn(Math.round(cr.R * CELL_IN * 100) / 100) : ''}" placeholder="about ${fmtIn(Math.round(cr.R * CELL_IN))}"></label>` : ''}
    </div>${cr && !cr.exact ? '<p class="muted">This curve is close to a rounded corner but not a true arc. Type a radius to make it one, smooth into both walls.</p>' : ''}
    ${curvePanel(w)}
    <div class="row"><button id="wRL" title="Turn 15° anticlockwise about its middle">Turn −15°</button><button id="wRR" title="Turn 15° clockwise about its middle">Turn +15°</button></div>
    ${wallExtra(id)}
    <h4>Ends</h4><ul class="ends">${[0, 1].map((e) => `<li><span>${e ? 'End' : 'Start'} · ${ENDTXT(g?.ends[e], g?.off[e], !!(isCurved(w) || (g?.ends[e]?.with || []).some((x) => state.walls[x] && isCurved(state.walls[x]))))}</span>${sel(e)}</li>`).join('')}</ul>`;
}
// ---------- inspector: the same operations for every entity ----------
const num2 = (el, f) => { if (!el) return; el.onchange = () => f(el.value); el.onkeydown = (e) => { if (e.key === 'Enter') el.blur(); e.stopPropagation(); }; };
const lenIn = (v) => { const r = parseLength(v); return r ? r.inches : null; };
const btn = (id, t, title = '') => `<button id="${id}"${title ? ` title="${esc(title)}"` : ''}>${t}</button>`;
// ---------- rooms: what the person says about them (spaces.js) ----------
function roomUnder(p) { const i = Math.floor(p.x) - A.ox, j = Math.floor(p.y) - A.oy; return i >= 0 && j >= 0 && i < A.W && j < A.H ? A.rooms[A.roomOf[j * A.W + i]] || null : null; }
const cardRoom = () => (ui.roomPt ? roomUnder({ x: ui.roomPt[0], y: ui.roomPt[1] }) : null);
// a bathroom asks for two numbers, answers each rule for them, and shows what the clock says (bath.js)
const asked = (v) => (v == null ? '' : v), wholeIn = (el, max, lo) => { const v = el.value.trim(), n = +v; if (!v && !el.validity?.badInput) return null; if (v && Number.isInteger(n) && n >= lo && n <= max) return n; toast(`A whole number from ${lo} to ${max}, or empty`); return undefined; };
const ONCE_MAX = 20;      // the most that can be typed for the same time
const mins = (id, name, lo, hi, v, hint) => `<label>${name}<input id="${id}" type="number" min="${lo}" max="${hi}" inputmode="numeric" value="${asked(v)}" placeholder="${hint}"></label>`, both = (L) => L.join(' and ');
// which piece runs out first: its minutes against what as many as are drawn can give. Words only, and no tick: the minutes may still be examples
function pieces(c) {
  if (c.lump) return `<p>You typed ${c.mins} minutes for everything. Type them piece by piece to see which one runs out first.</p>`;
  const short = c.parts.filter((q) => q.short), say = short.length ? `<b>Not enough: add ${both(short.map((q) => amount(q.of, q.short)))}.</b>` : c.first.length ? `By the clock, the pieces you drew can take it${c.need > 1 ? `, with ${c.need} people in at once` : ''}. Busiest: ${both(c.first.map((q) => q.name.toLowerCase()))}.` : '';
  return `<div id="rmFirst"><h4>Which piece runs out first</h4>${say ? `<p>${say}</p>` : ''}<ul>${c.parts.filter((q) => q.total).map((q) => `<li data-part="${q.of}">${q.short ? '<b>' : ''}${q.name}: ${q.total}${q.has ? ` of ${q.has * c.busy} minutes` : ' minutes, none drawn'}${q.short ? `. Takes ${q.need}, has ${q.has}</b>` : ''}</li>`).join('')}</ul></div>`;
}
function bathCard(r) {
  if (!r.bath) return ''; const t = r.said || {}, c = rush(t, r.tag, r.bath.has), from = (by) => esc(RULES[r.bath.rows.find((q) => q.by === by).rule].source), say = { met: 'Met', 'not met': 'Not met', 'could not check': 'Could not check' }, css = { met: 'fix', 'not met': 'code', 'could not check': 'unk' };
  return `<div id="rmBath"><h4>How many people?</h4>
    <div class="props"><label title="Over a day, taking turns">Share it<input id="rmShare" type="number" min="1" max="99" inputmode="numeric" value="${asked(t.share)}" placeholder="not said"></label>
      <label title="At one moment. Two basins do not say how many may share the room">At the same time<input id="rmOnce" type="number" min="1" max="${ONCE_MAX}" inputmode="numeric" value="${asked(t.once)}" placeholder="not said"></label></div>
    ${t.once > t.share ? '<p>More at the same time than share it. Is one of these the wrong way round?</p>' : ''}
    ${t.share ? `<h4>What the clock says</h4><p class="muted">Minutes each person needs</p><div class="props">${c.parts.map((q) => mins(`rm_${q.of}`, q.name, 0, 240, t[q.key], c.lump ? '' : q.mins)).join('')}${mins('rmBusy', 'Busy time, minutes', 1, 1440, t.busy, c.busy)}</div>
    <p id="rmClock">${t.share} × ${c.mins} = ${c.total} minutes of use, in ${c.busy}. ${c.need === 1 ? 'One at a time is enough, if they take turns.' : `One at a time is not enough: at least ${c.need} at the same time.`}${t.once < c.need ? ` You said ${t.once}.` : ''}</p>
    ${c.need <= ONCE_MAX && (t.once == null || t.once < c.need) ? `<div class="row"><button id="rmUse">Use ${c.need} at the same time</button></div>` : ''}
    ${pieces(c)}
    <p class="muted">${c.own || c.lump ? '' : 'The grey minutes are examples, not measured: type your own. '}The least it takes, if people spread out evenly.</p>` : ''}
    ${t.share || t.once ? `<h4>What the rules say (advice)</h4><ul>${r.bath.rows.map((q) => `<li class="${css[q.state]}" data-bath="${q.rule}"><b>${say[q.state]}:</b> ${amount(q.of, q.has)}${q.need == null ? `, but ${esc(q.why)}` : ` for ${forWhom(q)}${q.state === 'met' ? '' : `. ${q.by === 'once' ? 'Stroom’s rule asks for' : 'The guide says'} ${q.need}`}`}</li>`).join('')}</ul>
    <p class="muted"><small>Sharing: ${from('share')}.</small> <small>Same time: ${from('once')}.</small></p>` : '<p class="muted">Two different questions: ten people can share a bathroom that one uses at a time, if they take turns.</p>'}</div>`;
}
// where a bathroom is on the screen, for its card (a tall one) to stand beside it. Null when there is no room beside it: then the card goes by the name
function bathBox() {
  const r = cardRoom(); if (!r?.bath) return null; const b = (r.box ||= r.cells.reduce((q, c) => { const i = c % A.W, j = (c / A.W) | 0; return [Math.min(q[0], i), Math.min(q[1], j), Math.max(q[2], i + 1), Math.max(q[3], j + 1)]; }, [Infinity, Infinity, 0, 0]));
  const [x0, y0] = px([b[0] + A.ox, b[1] + A.oy]), [x1, y1] = px([b[2] + A.ox, b[3] + A.oy]), side = 330; return x0 > side || cv.clientWidth - x1 > side ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null;
}
// how much of a room under a low roof is high enough (analyze.js)
const highOf = (r) => (r.head && !r.open ? `, ${Math.round(r.head.five)} over 5 ft, ${Math.round(r.head.seven)} over 7 ft` : '');
function roomCard() {
  const r = cardRoom(); if (!r) return '';
  const t = r.said || {}, u = useOf(t.use), ground = lv.activeLevel(project).index === 0;
  return `<h3>${esc(r.name)}<span class="muted"> · ${Math.round(r.area)} SF${highOf(r)}</span></h3>
    <div class="props"><label>Name<input id="rmN" type="text" maxlength="40" value="${esc(t.name || '')}" placeholder="${esc(r.name)}"></label>
      <label class="wide">Use<select id="rmU"><option value="">From what is in it</option>${USE_GROUPS.map((g) => `<optgroup label="${g}">${USES.filter((x) => x.group === g).map((x) => `<option ${x.name === t.use ? 'selected' : ''}>${x.name}</option>`).join('')}</optgroup>`).join('')}</select></label></div>
    ${r.open ? '' : `<div class="props"><label class="wide">Floor<select id="rmF"><option value="">Bare</option>${Object.entries(FLOORS).map(([k, v]) => `<option value="${k}" ${k === t.floor ? 'selected' : ''}>${v.t}</option>`).join('')}</select></label></div><div class="row opts">${['boards'].includes(t.floor) ? `<button id="rmFt" title="Lays the boards the other way">Turn the boards</button>` : ''}<button id="rmFa" title="Boards in the rooms, tiles in the baths and kitchens. Rooms that have a floor keep it">Floors in every room</button></div>
    <div class="props"><label class="wide">Baseboard<select id="rmB"><option value="">None</option><option value="plain" ${t.base && !okBase(t.base).shoe ? 'selected' : ''}>Painted</option><option value="shoe" ${okBase(t.base)?.shoe ? 'selected' : ''}>Painted, wood strip at the floor</option></select></label>${t.base ? `<label>High<input id="rmBh" type="text" value="${esc(fmtIn(okBase(t.base).h))}"></label>` : ''}</div>${t.base ? '<div class="row opts"><button id="rmBa" title="The same boards in every room of this level, but not in a garage">Baseboards in every room</button></div>' : ''}`}
    ${r.people && !r.open ? `<p class="muted">${r.people} people at ${u.load} sf each<small>${esc(u.basis)}. Counted on the area inside the walls.</small></p>` : ''}
    ${r.under ? `<p class="muted" id="rmLow">Under the stair: ${fmtIn(Math.floor(r.under.lo))} to ${fmtIn(Math.floor(r.under.hi))} high<small>${r.under.high.toFixed(0)} of ${r.under.under.toFixed(0)} sf under it ${Math.round(r.under.high) === 1 ? 'is' : 'are'} 5 ft high or more.</small></p>` : ''}
    ${bathCard(r)}
    ${ground ? '' : `<div class="row opts"><button id="rmO" class="${t.open ? 'on' : ''}" title="Takes the floor out of this room: an atrium, a stair hall, a double-height room, a shaft">Open to below</button>`}${lv.activeLevel(project).index === lv.levelList(project).length - 1 ? `${ground ? '<div class="row opts">' : ''}<button id="rmS" class="${t.sky ? 'on' : ''}" title="Takes the roof off over this room: a skylight, an open court">Open to the sky</button></div>` : ground ? '' : '</div>'}${t.open && !ground ? `<div class="props"><label class="wide" title="The ceiling below turns up into the opening in a round this big. Empty: a square edge">Soft edge<input id="rmE" type="text" value="${t.soft ? esc(fmtIn(t.soft)) : ''}" placeholder="none"></label></div>` : ''}`;
}
// the usual floor in every room of this level that has none yet: one step, one undo
function floorsAll() { const ops = everyFloor(A.rooms, rid); if (!ops.length) return toast(A.rooms.length ? 'Every room here has its floor already' : 'Draw the walls of a room first'); commit({ t: 'batch', ops, label: `Floors in ${ops.length} room${ops.length > 1 ? 's' : ''}` }); }
function wireRoomCard(el) {
  el.querySelectorAll('[data-room]').forEach((b) => (b.onclick = () => { const r = A.rooms[+b.dataset.room]; ui.roomPt = [r.label.x, r.label.y]; renderPanel(); $('rmN')?.focus(); }));
  const r = cardRoom(); if (!r) return;
  const set = (patch, label) => { const id = r.said?.id || rid('rm'); commit({ t: 'setRoom', id, x: r.label.x, y: r.label.y, set: patch, label }); };
  num2($('rmN'), (v) => set({ name: v.trim().slice(0, 40) }, v.trim() ? `Named a room ${v.trim().slice(0, 40)}` : 'Cleared a room name'));
  $('rmU').onchange = (e) => set({ use: e.target.value }, e.target.value ? `${r.name}: use set to ${e.target.value}` : `${r.name}: use cleared`);
  const count = (id, key, max, label, lo = 1) => { const el = $(id); if (el) num2(el, () => { const n = wholeIn(el, max, lo), was = r.said?.[key] ?? null; if (n === undefined || n === was) { el.value = asked(was); return; }
    setTimeout(() => { const to = document.activeElement?.id; set({ [key]: n, ...(r.said?.mins != null && /Mins$/.test(key) ? { mins: null } : {}) }, n == null ? `${r.name}: ${label} cleared` : `${r.name}: ${label} ${n}`); if (/^rm/.test(to)) $(to)?.focus(); }, 0); }); };      // the card is written again: the field the person went on to keeps its place
  count('rmShare', 'share', 99, 'people who share it'); count('rmOnce', 'once', ONCE_MAX, 'people at the same time'); for (const [of, key, name] of PARTS) count(`rm_${of}`, key, 240, `minutes each at the ${name.toLowerCase()}`, 0); count('rmBusy', 'busy', 1440, 'minutes of busy time');
  if ($('rmUse')) $('rmUse').onclick = () => { const n = rush(r.said, r.tag).need; set({ once: n }, `${r.name}: people at the same time ${n}`); };
  if ($('rmF')) $('rmF').onchange = (e) => set({ floor: e.target.value }, e.target.value ? `${r.name}: ${FLOORS[e.target.value].t.toLowerCase()}` : `${r.name}: bare floor`);
  if ($('rmB')) $('rmB').onchange = (e) => { const v = e.target.value; set({ base: v ? { ...(r.said?.base || {}), shoe: v === 'shoe' ? WOOD : null } : null }, v ? `${r.name}: baseboard` : `${r.name}: no baseboard`); };
  num2($('rmBh'), (v) => { const n = lenIn(v); if (!(n >= 2 && n <= 24)) return toast('Type how high the baseboard is, from 2 in to 24 in'); set({ base: { ...r.said.base, h: n } }, `${r.name}: baseboard ${fmtIn(n)}`); });
  if ($('rmBa')) $('rmBa').onclick = () => { const ops = everyBase(A.rooms, rid, { ...r.said.base }); commit({ t: 'batch', ops, label: `Baseboards in ${ops.length} rooms` }); };
  if ($('rmFt')) $('rmFt').onclick = () => set({ turn: !r.said?.turn }, `${r.name}: boards turned`); if ($('rmFa')) $('rmFa').onclick = floorsAll;
  if ($('rmO')) $('rmO').onclick = () => set({ open: !r.said?.open }, r.said?.open ? `${r.name}: floor put back` : `${r.name}: open to below`);
  num2($('rmE'), (v) => { const n = v.trim() ? lenIn(v) : 0; if (n == null || (n && (n < SOFT[0] || n > SOFT[1]))) return toast('Type how big the round is, from 1/2 in to 24 in'); set({ soft: n || null }, n ? `${r.name}: soft edge, ${fmtIn(n)}` : `${r.name}: square edge`); });
  if ($('rmS')) $('rmS').onclick = () => set({ sky: !r.said?.sky }, r.said?.sky ? `${r.name}: roof put back` : `${r.name}: open to the sky`);
}
// what the wall and arc tools draw: shown only while one of them is in hand
// the thickness the next walls are drawn with (per kind), until it is changed
const drawThick = () => { const t = (ui.drawT || {})[ui.wallKind || 'wall']; return { ...(t ? { thick: t } : {}), ...(ui.wallKind === 'guard' && ui.drawRail ? { rail: ui.drawRail } : {}), ...(ui.drawMade && (ui.wallKind || 'wall') === 'wall' ? { made: ui.drawMade } : {}) }; };
function renderDraw() {
  const el = $('drawKind'); if (!el) return; el.hidden = !(DRAWS.has(ui.tool)); if (el.hidden) return;
  el.innerHTML = Object.entries(WALL_KINDS).map(([k, v]) => `<button data-dk="${k}" class="${(ui.wallKind || 'wall') === k ? 'on' : ''}">${v.name}</button>`).join('') + `<label title="The thickness of the next walls you draw. Empty: the usual one for this kind.">Thick<input id="dkT" type="number" min="2" max="60" step="0.5" value="${(ui.drawT || {})[ui.wallKind || 'wall'] ?? ''}" placeholder="${WALL_KINDS[ui.wallKind || 'wall'].set?.thick ?? DEF_T_IN}"><em>in</em></label>`;
  num2($('dkT'), (v) => { const n = Math.max(2, Math.min(60, Math.round(+v * 4) / 4)); (ui.drawT ||= {})[ui.wallKind || 'wall'] = +v > 0 ? n : null; });
  el.querySelectorAll('[data-dk]').forEach((b) => (b.onclick = () => { ui.wallKind = b.dataset.dk; renderDraw(); if (chain && lastMove) chainPreview(lastMove); }));
}
const common = () => `<div class="row">${btn('xDup', 'Duplicate', 'Cmd+D')}${btn('xMir', 'Mirror', 'M · Shift+M top to bottom')}${btn('xLock', ui.selSet.size && [...ui.selSet].every((i) => entity(i)?.lock) ? 'Unlock' : 'Lock', 'L')}</div>`;
function wireCommon() {
  if ($('xDup')) $('xDup').onclick = () => run(duplicateOp(state, selIds()));
  if ($('xMir')) $('xMir').onclick = () => run(mirrorOp(state, selIds(), 'x'), false);
  if ($('xLock')) $('xLock').onclick = () => toggleFlag('lock');
}
function wallExtra(id) {
  const w = state.walls[id], g = (A.wins || []).filter((x) => x.virtual && x.host === id), kind = w.kind || 'wall', gl = w.glass || {};
  const L = Math.round(pathLength(centerline(w)) * CELL_IN * 8) / 8, ang = Math.round(((-Math.atan2(w.y2 - w.y1, w.x2 - w.x1) * 180) / Math.PI + 360) % 360 * 10) / 10;
  const qty = g.length ? `<p class="muted">Glass ${g.reduce((a, x) => a + x.areaSf, 0).toFixed(1)} sf · ${g.reduce((a, x) => a + x.panesN, 0)} panel${g.reduce((a, x) => a + x.panesN, 0) === 1 ? '' : 's'}${kind === 'curtain' ? ` · ${g.reduce((a, x) => a + (x.mullions?.length || 0), 0)} mullions` : ''}${kind === 'glass' ? (gl.frame ? ` · ${gl.frame} in frame` : ' · frameless') : ''}</p>` : '';
  const stray = Math.max(0, ...g.map((x) => x.strays || 0));
  return `<div class="props">
      <label>Type<select id="wKind">${Object.entries(WALL_KINDS).map(([k, v]) => `<option value="${k}" ${kind === k ? 'selected' : ''}>${v.name}</option>`).join('')}</select></label>
      ${isCurved(w) ? '' : `<label>Length<input id="wLen" data-len="ft" type="text" value="${fmtIn(L)}"></label><label>Angle<input id="wAng" type="number" step="0.5" value="${ang}"><em>°</em></label>`}
      <label>Keep<select id="wKeep"><option value="center">centre line</option><option value="left">left face</option><option value="right">right face</option></select></label>
      ${kind === 'glass' ? `<label>Frame<input id="gFr" type="number" min="0" max="6" step="0.25" value="${gl.frame ?? 0}"><em>in</em></label>` : ''}
      ${kind === 'curtain' ? `<label>Mullions every<input id="gDiv" type="number" min="12" max="240" step="1" value="${gl.div ?? 60}"><em>in</em></label><label>Mullion<input id="gMw" type="number" min="1" max="12" step="0.5" value="${gl.mull ?? 2.5}"><em>in</em></label><label>Transoms at<input id="gTr" type="text" value="${(gl.transoms ?? [84]).join(', ')}"><em>in</em></label>` : ''}
      ${kind === 'curtain' || kind === 'glass' ? `<label title="The bars that hold the glass, and the edge of the floor behind it">Frames${paintPick('gPt', gl.paint, 'As drawn')}</label>` : ''}
    </div>${qty}${(kind === 'curtain' || kind === 'glass') && isCurved(w) ? `<div class="row opts"><button id="gCv" class="${gl.glaze !== 'flat' ? 'on' : ''}">Curved glass</button><button id="gFl" class="${gl.glaze === 'flat' ? 'on' : ''}">Flat panes</button></div>${stray >= 0.05 ? `<p class="muted">The flat panes leave the drawn curve by up to ${stray.toFixed(1)} in. Closer mullions follow it better; the curve itself is kept.</p>` : ''}` : ''}
    <div class="row">${btn('wSplit', 'Split', 'S: at the pointer, else the middle')}${btn('wExt', 'Extend', 'E')}${btn('wTrim', 'Trim', 'Shift+E')}${btn('wOff', 'Offset…', 'O, then type a distance')}</div>${w.kind ? '' : `<div class="row">${btn('wElev', 'Open its elevation', 'I: see this wall square on, and draw arches and other openings in it')}</div>`}${['wall', undefined].includes(w.kind) ? lookRows(w) : ''}${common()}`;
}
// ---------- pitched roofs (roof.js) and what the outside wears (finish.js) ----------
// A new roof stands over everything on this level that has a slab over it now, with its ridge along the long side
function addRoof(kind = 'gable') {
  const cover = lv.outersOf(coverOf(state, A.geo, lv.footprint(A.geo))); if (!cover.length) { toast(Object.keys(state.roofs || {}).length ? 'Every part of this level already has a pitched roof' : 'Draw the walls of this level first: the roof stands on them'); return null; }
  const big = cover.reduce((a, r) => (Math.abs(ringArea(r)) > Math.abs(ringArea(a)) ? r : a)), o = roofOver([big]), id = rid('rf'), was = Object.values(state.roofs || {}).at(-1), r = { ...ROOF_START, ...(was ? { pitch: was.pitch, over: was.over, rake: was.rake, thick: was.thick, ...(was.look ? { look: was.look } : {}) } : {}), kind, ...o }; r.dir = asKind(r, kind).dir;
  commit({ t: 'addRoof', id, roof: r, label: `Put on a ${ROOFS[kind].toLowerCase()}` }); if (!state.roofs?.[id]) return null; setTool('select'); selectIds([id]); if (stack && stack.cur < stack.levels.length - 1) toast('This roof is on a level with others above it. It covers the parts they do not stand on'); return id;
}
function roofSet(id, set, label) { const r = state.roofs?.[id]; if (!r) return; if (r.lock) return toast('Locked. Press L to unlock it.'); for (const [k, v] of Object.entries(set)) { const L = ROOF_LIMITS[k]; if (L && v != null && !(v >= L[0] && v <= L[1])) return toast(`${{ pitch: 'A pitch', over: 'An eave overhang', rake: 'A gable overhang', thick: 'A thickness', plate: 'An eave height' }[k]} from ${L[0]} to ${L[1]} can be drawn`); } commit({ t: 'setRoof', id, set, label }); }
const roofText = (id) => { const r = state.roofs[id], n = roofNumbers(r, state.clearH ?? 96); return `${pitchName(r.pitch)}, ${Math.round(slopeDeg(r.pitch))}° · ${fmtIn(Math.round(n.peak))} high inside at the top`; };
// A paint menu, the same one everywhere: the plan's own materials, then plain colours, then a way to make a new material from the colour that is on it now
const paintPick = (id, now, none = null) => { const o = (v, t, on) => `<option value="${esc(v)}" ${on ? 'selected' : ''}>${esc(t)}</option>`, L = mt.list(), m = mt.matOf(now); return `<select id="${id}">${none ? o('', none, !now) : ''}${L.length ? `<optgroup label="Your materials">${L.map((q) => o(mt.put(q.id), q.name, q.id === m)).join('')}</optgroup>` : ''}<optgroup label="Colours">${PAINTS.map(([t, c]) => o(c, t, c === now)).join('')}</optgroup>${!now || L.some((q) => q.id === m) || PAINTS.some(([, c]) => c === now) ? '' : o(now, paintName(now), true)}${o('+', 'New material…')}</select>`; };
// the same menu as an element, for the card
function paintMenu(now, none, f) { const d = document.createElement('span'); d.innerHTML = paintPick('', now, none); const el = d.firstElementChild; el.removeAttribute('id'); wirePaint(el, now, f); return el; }
function onPaint(id, now, f) { const el = $(id); if (el) wirePaint(el, now, f); }
function wirePaint(el, now, f) { el.onchange = () => { if (el.value !== '+') return f(el.value); const m = newMaterial(now ? mt.hue(now) : mt.NEW_COLOR); f(mt.put(m)); openMaterials(true); }; }
// the paint of a shape, or of a roof: k 'color' (a roof's shingles) or 'trim' (a roof's edges and underside). No value takes it off
// brick, tiles or boards on the upright faces of a shape. One without a paint gets the usual one
function shapeFace(id, face) { const q = state.shapes[id].look || {}, n = { ...q, color: q.color || PAINTS.find(([t]) => t === 'Terracotta')[1], face, course: FACES[face]?.course }; if (!face) { delete n.face; delete n.course; } commit({ t: 'setShape', id, set: { look: n }, label: face ? `${FACES[face].t} on a shape` : 'A smooth shape' }); }
function shapeFaces(now, f) { const el = document.createElement('select'); el.innerHTML = `<option value="">Smooth</option>${Object.entries(FACES).filter(([, q]) => q.way).map(([k, q]) => `<option value="${k}" ${k === now ? 'selected' : ''}>${q.t}</option>`).join('')}`; el.onchange = () => f(el.value || null); return el; }
function shapeLook(id, k, v) { const sh = state.shapes[id], roof = !!sh.slope, n = { ...(sh.look || {}), [k]: v }; if (!v) delete n[k]; if (roof && k === 'trim' && v && !n.color) n.color = ROOF_LOOK.color; commit({ t: 'setShape', id, set: { look: n.color ? n : null }, label: v ? `${paintName(v)} ${roof ? (k === 'trim' ? 'roof edges' : 'shingles') : 'on a shape'}` : `Took the paint off ${roof ? 'a roof' : 'a shape'}` }); }
function roofPanel(el, id) {
  const r = state.roofs[id], look = { ...ROOF_LOOK, ...(r.look || {}) }, mine = A.checks.filter((c) => c.roof === id), dirs = ROOF_DIRS[r.kind], n = roofNumbers(r, state.clearH ?? 96);
  el.innerHTML = `<h3>${ROOFS[r.kind]}</h3><p class="muted">${roofText(id)}</p><div class="props">
      <label>Shape<select id="rfK">${Object.entries(ROOFS).map(([k, t]) => `<option value="${k}" ${k === r.kind ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
      ${dirs.length > 1 ? `<label>${r.kind === 'shed' ? 'Low side' : 'Ridge runs'}<select id="rfD">${dirs.map((k) => `<option value="${k}" ${k === r.dir ? 'selected' : ''}>${{ x: 'left to right', y: 'up and down', n: 'top', e: 'right', s: 'bottom', w: 'left' }[k]}</option>`).join('')}</select></label>` : ''}
      <label>Pitch<input id="rfP" type="number" step="0.5" value="${r.pitch}"><em>in 12</em></label>
      <label title="From this floor to the underside of the roof over the outside face of the wall. Empty: the height of this level's walls">Eave height<input id="rfH" type="text" value="${r.plate == null ? '' : fmtIn(r.plate)}" placeholder="${fmtIn(n.plate)}"></label>
      <label>Out past the eaves<input id="rfO" type="text" value="${fmtIn(r.over)}"></label><label>Out past the gables<input id="rfR" type="text" value="${fmtIn(r.rake)}"></label>
      <label>Thickness<input id="rfT" type="text" value="${fmtIn(r.thick)}"></label>
      <label>Width<input id="rfW" type="text" value="${fmtIn(r.w * CELL_IN)}"></label><label>Depth<input id="rfE" type="text" value="${fmtIn(r.d * CELL_IN)}"></label>
      <label>Shingles${paintPick('rfC', look.color)}</label><label>Edges${paintPick('rfE2', look.trim)}</label></div>
    <div class="row">${btn('rfFit', 'Fit to the walls', 'Over the whole level, to the outside faces of its walls')}${btn('rfDel', 'Delete')}</div>
    ${mine.length ? `<h4>Issues</h4><ul>${mine.map((c) => `<li class="${c.level}">${esc(c.msg)}</li>`).join('')}</ul>` : ''}
    <p class="hint">Walls with no height of their own rise to the roof, so the gable ends are made for you. Where two roofs cross they join in a valley.${BUILT ? '' : ' The part that joins solids could not be loaded, so roofs are drawn on the plan only.'}</p>`;
  const len = (k, key, label) => num2($(k), (v) => { if (key === 'plate' && !String(v).trim()) return roofSet(id, { plate: null }, 'Roof eaves back on top of the walls'); const i = lenIn(v); if (i == null) return toast('Type a size like 12, 1\'6 or 30cm'); roofSet(id, { [key]: i }, `${label} ${fmtIn(i)}`); });
  $('rfK').onchange = (e) => roofSet(id, asKind(r, e.target.value), `Made it a ${ROOFS[e.target.value].toLowerCase()}`); if ($('rfD')) $('rfD').onchange = (e) => roofSet(id, { dir: e.target.value }, r.kind === 'shed' ? 'Turned the slope' : 'Turned the ridge');
  num2($('rfP'), (v) => { const p = parseFloat(v); if (Number.isFinite(p)) roofSet(id, { pitch: p }, `Roof pitch ${pitchName(p)}`); }); len('rfH', 'plate', 'Eave height'); len('rfO', 'over', 'Eave overhang'); len('rfR', 'rake', 'Gable overhang'); len('rfT', 'thick', 'Roof thickness');
  for (const [k, key] of [['rfW', 'w'], ['rfE', 'd']]) num2($(k), (v) => { const i = lenIn(v); if (!(i >= 12 && i <= 24000)) return toast('Type a size of 1 ft or more'); roofSet(id, { [key]: i / CELL_IN }, `Roof ${key === 'w' ? 'width' : 'depth'} ${fmtIn(i)}`); });
  onPaint('rfC', look.color, (v) => roofSet(id, { look: { ...look, color: v } }, `${paintName(v)} shingles`)); onPaint('rfE2', look.trim, (v) => roofSet(id, { look: { ...look, trim: v } }, `${paintName(v)} roof edges`));
  $('rfFit').onclick = () => { const o = roofOver(lv.outersOf(lv.footprint(A.geo))); if (o) roofSet(id, { x: o.x, y: o.y, w: o.w, d: o.d }, 'Fitted a roof to the walls'); }; $('rfDel').onclick = delSelected;
}
// paint and siding on one wall, or on every wall of this level that faces outdoors. What a wall wears inside is its own and stays
const withInside = (look, w) => { const k = { ...(look || {}) }; delete k.inside; if (w.look?.inside) k.inside = w.look.inside; return Object.keys(k).length ? k : null; };
const wallLook = (id, look) => commit({ t: 'editWall', id, set: { look: withInside(look, state.walls[id]) }, carry: false, label: look ? `${lookName(look)} on a wall` : 'Took the siding off a wall' });
function levelLook(look) { const r = lv.outsideWalls(state, A).filter((id) => ['wall', undefined].includes(state.walls[id]?.kind)); if (!r.length) return toast('No wall here faces outdoors yet'); commit({ t: 'batch', ops: r.map((id) => ({ t: 'editWall', id, set: { look: withInside(look, state.walls[id]) }, carry: false })), label: look ? `${lookName(look)} on the outside walls` : 'Took the siding off the outside walls' }); }
function lookRows(w) { const k = okLook(w.look) ? w.look : null; return `<h4>Outside</h4><div class="props"><label>Siding<select id="wlF"><option value="">None</option>${Object.entries(FACES).map(([v, f]) => `<option value="${v}" ${k?.face === v ? 'selected' : ''}>${f.t}</option>`).join('')}</select></label>${k ? `<label>Paint${paintPick('wlC', k.color)}</label><label>Boards round openings${paintPick('wlT', k.trim, 'None')}</label>` : ''}</div>${k ? `<div class="row">${btn('wlAll', 'The same on every outside wall here')}</div>` : ''}
    <h4>Inside</h4><div class="props"><label title="Every face of this wall that looks into a room">Paint${paintPick('wlI', w.look?.inside, 'As drawn')}</label></div>`; }
function wireLook(id) {
  const w = state.walls[id], k = okLook(w.look) ? w.look : WALL_LOOK; if (!$('wlF')) return; $('wlF').onchange = (e) => wallLook(id, e.target.value ? { ...k, face: e.target.value, course: FACES[e.target.value].course } : null); if ($('wlAll')) $('wlAll').onclick = () => levelLook(k);
  onPaint('wlC', k.color, (v) => wallLook(id, { ...k, color: v })); onPaint('wlT', k.trim, (v) => wallLook(id, { ...k, trim: v || null }));
  onPaint('wlI', w.look?.inside, (v) => { const n = { ...(state.walls[id].look || {}), inside: v }; if (!v) delete n.inside; commit({ t: 'editWall', id, set: { look: Object.keys(n).length ? n : null }, carry: false, label: v ? `${paintName(v)} on a wall, inside` : 'Took the paint off a wall, inside' }); });
}
// ---------- materials: a name and a colour, set once for the whole building (materials.js) ----------
function matSet(id, set, label) { const op = mt.matStep(project.materials, id, set, label); if (op) commit(op); return !!op; }
function newMaterial(color = mt.NEW_COLOR, name = 'New material') { const id = rid('m'), n = mt.freeName(name); matSet(id, { name: n, color }, `Made a material: ${n}`); ui.mat = id; return id; }
function openMaterials(typing = false) { if (studio && studio.sheetK !== 'materials') studio.sheet('materials'); else renderPanel(); if (typing) { $('mtN')?.focus(); $('mtN')?.select(); } }
// how many things wear each, on every level: walls, doors, closets and roofs
function matCounts(id) { const n = {}; for (const l of project.levelOrder) for (const [k, L] of Object.entries(mt.wornBy(l === project.activeLevel ? state : levelState(l), id))) n[k] = (n[k] || 0) + L.length; return n; }
const matSpots = () => mt.places(state, selIds(), lv.outsideWalls(state, A), WALL_LOOK, (c) => !!CASES[c.kind]?.top, { color: ROOF_LOOK.color });
function matPanel() {
  if (studio && studio.showing !== 'materials') return ''; const L = mt.list(), at = L.find((m) => m.id === ui.mat), ids = selIds(), spots = at ? matSpots() : [], more = mt.FIRST.filter(([n]) => !mt.taken(n));
  const open = (m) => `<div class="props"><label class="wide">Name<input id="mtN" type="text" maxlength="${mt.NAME_MAX}" value="${esc(m.name)}"></label></div>
      <div class="dots" role="radiogroup" aria-label="Colour">${PAINTS.map(([t, c]) => `<button role="radio" data-hue="${c}" aria-checked="${c === m.color.toLowerCase()}" aria-label="${t}" title="${t}" style="--c:${c}"></button>`).join('')}<label class="any" title="Any other colour" style="--c:${m.color}"><input id="mtC" type="color" value="${m.color}" aria-label="Any other colour"></label></div>
      ${spots.length ? `<h4>Put it on</h4><div class="row">${spots.map((q) => `<button data-spot="${q.k}">${esc(q.t[0].toUpperCase() + q.t.slice(1))}</button>`).join('')}</div>` : `<p class="muted">${ids.length ? 'What is picked now cannot wear a material, or it is locked. Walls, doors, closets, cabinets, roofs, shapes, columns and beams can.' : 'Pick walls, doors, closets or a roof on the plan, then put it on them here.'}</p>`}
      <div class="row">${Object.values(mt.wornBy(state, m.id)).some((x) => x.length) ? btn('mtPick', 'Pick what wears it here') : ''}${btn('mtDel', 'Take it off the list', 'What wears it keeps its colour')}</div>`;
  return `<h3>Materials</h3><p class="muted">Set once for the whole building. Change one and everything that wears it changes, on every level. Paint shows in 3D.</p>
    ${L.length ? `<ul class="mats">${L.map((m) => `<li class="${m === at ? 'open' : ''}"><button class="mat" data-mat="${m.id}" aria-expanded="${m === at}"><i style="--c:${m.color}"></i><span>${esc(m.name)}<small>${mt.countText(matCounts(m.id))}</small></span></button>${m === at ? open(m) : ''}</li>`).join('')}</ul>` : ''}
    <div class="row">${btn('mtNew', 'New material')}</div>${more.length ? `<p class="muted">Or begin with</p><div class="row">${more.map(([n, c]) => `<button class="first" data-first="${n}"><i style="--c:${c}"></i>${n}</button>`).join('')}</div>` : ''}`;
}
let tryAt = 0;
function wireMatPanel(el) {
  if (!$('mtNew')) return; $('mtNew').onclick = () => { newMaterial(); openMaterials(true); };
  el.querySelectorAll('[data-first]').forEach((b) => (b.onclick = () => { const [n, c] = mt.FIRST.find(([n]) => n === b.dataset.first); newMaterial(c, n); renderPanel(); }));
  el.querySelectorAll('[data-mat]').forEach((b) => (b.onclick = () => { ui.mat = ui.mat === b.dataset.mat ? null : b.dataset.mat; renderPanel(); }));
  const m = mt.list().find((q) => q.id === ui.mat); if (!m || !$('mtN')) return;
  num2($('mtN'), (v) => { const n = v.trim().slice(0, mt.NAME_MAX); if (!n || (n !== m.name && mt.taken(n, undefined, m.id))) { toast(n ? `There is already one called ${n}` : 'A material needs a name'); return renderPanel(); } matSet(m.id, { name: n }, `Renamed ${m.name}: ${n}`); });
  const say = (c) => { if (matSet(m.id, { color: c }, `${m.name}: ${paintName(c).toLowerCase()}`)) { const n = mt.countText(matCounts(m.id)); toast(`${m.name} is now ${paintName(c).toLowerCase()}: ${n}`); } };
  el.querySelectorAll('[data-hue]').forEach((b) => (b.onclick = () => say(b.dataset.hue)));
  // while a colour is being tried the 3D view wears it; it is a step only once it is chosen
  $('mtC').oninput = (e) => { mt.wear({ ...project.materials, [m.id]: { ...m, color: e.target.value } }); cancelAnimationFrame(tryAt); tryAt = requestAnimationFrame(show3); }; $('mtC').onchange = (e) => { cancelAnimationFrame(tryAt); mt.wear(project.materials); say(e.target.value); }; $('mtC').onblur = () => { mt.wear(project.materials); };
  el.querySelectorAll('[data-spot]').forEach((b) => (b.onclick = () => { const q = matSpots().find((x) => x.k === b.dataset.spot); if (!q) return; const ops = q.ops(mt.put(m.id)), label = `${m.name} on ${q.t}`; commit(ops.length > 1 ? { t: 'batch', ops, label } : { ...ops[0], label }); toast(ui.in3d ? label : `${label}. It shows in 3D`); }));
  if ($('mtPick')) $('mtPick').onclick = () => selectIds(Object.values(mt.wornBy(state, m.id)).flat()); $('mtDel').onclick = () => { matSet(m.id, { gone: true }, `Took ${m.name} off the list`); ui.mat = null; renderPanel(); toast(`${m.name} is off the list. What wears it keeps its colour. Undo brings it back`); };
}
// which face of a wall looks outdoors, at a place along it: 1, -1, or 0 for neither
function outSideOf(id, at = null) { const w = state.walls[id], F = frame(w), q = F.at(at ?? F.L / 2), fp = lv.footprint(A.geo), d = wallT(w) / 2 + 0.6, away = (k) => !isIn([q.p[0] + q.n[0] * k * d, q.p[1] + q.n[1] * k * d], fp); return away(1) ? 1 : away(-1) ? -1 : 0; }
function wallKind(id, k) { const w = state.walls[id], kindNow = w.kind || 'wall', set = { kind: k === 'wall' ? undefined : k }; if (k === 'guard') { set.height = 42; set.thick = 2; set.rail = ui.drawRail || 'bars'; } else if (kindNow === 'guard') { set.rail = undefined; set.height = undefined; set.thick = DEF_T_IN; } if (k === 'glass' && (w.thick ?? DEF_T_IN) > 2) set.thick = 0.5; if (k === 'curtain' && (w.thick ?? DEF_T_IN) < 4) set.thick = 6; if (k === 'wall' && (w.thick ?? DEF_T_IN) < 2) set.thick = DEF_T_IN; commit({ t: 'editWall', id, set, carry: false, label: k === 'wall' ? 'Made a solid wall' : k === 'glass' ? 'Made a glass partition' : k === 'guard' ? 'Made a railing' : 'Made a curtain wall' }); }
function wireWallExtra(id) {
  const w = state.walls[id]; wireLook(id);
  $('wKind').onchange = (e) => wallKind(id, e.target.value);
  num2($('wR'), (v) => { const i = lenIn(v), r = i == null ? { why: 'Type a radius like 4\' or 46.7"' } : cornerRadiusOp(state, id, i / CELL_IN); if (!r.op) return toast(r.why); commit(r.op); });
  num2($('wLen'), (v) => { const i = lenIn(v); if (i == null) return toast('Type a length like 12\'6 or 150"'); run(stretchOp(state, id, i), false); });
  num2($('wAng'), (v) => run(lengthAngleOp(state, id, { angle: parseFloat(v) }), false));
  const gset = (k, v) => commit({ t: 'editWall', id, set: { glass: { ...(w.glass || {}), [k]: v } }, carry: false, label: 'Changed the glazing' });
  if ($('gCv')) { $('gCv').onclick = () => gset('glaze', 'curved'); $('gFl').onclick = () => gset('glaze', 'flat'); }
  num2($('gFr'), (v) => gset('frame', Math.max(0, +v || 0)));
  num2($('gDiv'), (v) => gset('div', Math.max(12, +v || 60)));
  num2($('gMw'), (v) => gset('mull', Math.max(1, +v || 2.5)));
  onPaint('gPt', state.walls[id]?.glass?.paint, (v) => gset('paint', v || undefined));
  num2($('gTr'), (v) => gset('transoms', String(v).split(/[ ,]+/).map(Number).filter((x) => x > 0)));
  if ($('wElev')) $('wElev').onclick = () => showElevation(id);
  $('wSplit').onclick = () => run(splitOp(state, id));
  $('wExt').onclick = () => run(extendOp(state, id, 'extend'), false);
  $('wTrim').onclick = () => run(extendOp(state, id, 'trim'), false);
  $('wOff').onclick = () => { ui.numPrompt = 'Offset'; ui.numeric = ''; ui.numAt = midOf(A.geo.walls.get(id)); toast('Type the offset distance, then Enter (negative for the other side)'); paint(); };
  wireCommon();
}
function furnSize(id, k, v) { const f = state.furn[id]; if (k === 'all') { const { label, ...set } = v; commit({ t: 'batch', ops: [{ t: 'delFurn', id, type: f.type }, { t: 'addFurn', ...structuredClone(f), ...set, id }], label }); return; } const n = goodOf(f.sym) ? Math.max(1, Math.min(6000, Math.round(+v * 4) / 4)) : Math.max(6, Math.min(6000, Math.round(+v))); if (!n) return; const def = CATALOG[f.type], set = { [k]: n === def[k] ? undefined : n }; if (!trying) (ui.furnLast ||= {})[sizeKey(f)] = { ...(ui.furnLast[sizeKey(f)] || {}), rot: f.rot, [k]: f.sym ? n : set[k] }; commit({ t: 'batch', ops: [{ t: 'delFurn', id, type: f.type }, { t: 'addFurn', ...structuredClone(f), ...set, id }], label: `${names[f.sym] || def.name} ${{ w: 'width', d: 'depth', h: 'height' }[k]} ${n} in` }); }
function furnExtra(id, p) {
  const f = state.furn[id], cat = assetOf(f.sym) || p.def;
  return `<div class="props">
      <label>X<input id="fX" data-len="ft" type="text" value="${fmtIn(p.draw.x * CELL_IN)}"></label><label>Y<input id="fY" data-len="ft" type="text" value="${fmtIn(p.draw.y * CELL_IN)}"></label>
      <label>Width<input id="fW" type="number" min="6" max="6000" step="1" value="${p.win}"><em>in</em></label><label>Depth<input id="fD" type="number" min="6" max="6000" step="1" value="${p.din}"><em>in</em></label>${f.type === 'block' ? `<label>Height<input id="fH" type="number" min="0" max="${isGrown(f) ? 1800 : 1200}" step="1" value="${isGrown(f) ? f.tall ?? Math.round(treeOf(p, state).h * 12) : p.def.h}" title="${isGrown(f) ? 'How high it stands' : '0: a mark on the floor (a court, a parking bay, a rug)'}"><em>in</em></label><label>Name<input id="fNm" type="text" maxlength="40" value="${esc(f.name || '')}" placeholder="What is it?"></label>` : ''}
    </div>${f.type !== 'block' && (p.win !== cat.w || p.din !== cat.d) ? '<p class="muted">Custom size (catalogue ' + cat.w + ' × ' + cat.d + ' in)</p>' : ''}${cat.note ? `<p class="muted">${cat.note}</p>` : ''}${cat.does === 'lift' ? `<div class="row">${btn('fLift', 'Draw a working lift', 'U: one lift that opens every level from here up')}</div>` : ''}
    <div class="row">${btn('fAl', 'Back onto wall', 'Turns it to face the room, backed onto the nearest wall')}${btn('fHide', 'Hide', 'H · Shift+H shows all')}<button id="fIn" aria-pressed="${!!f.built}" class="${f.built ? 'on' : ''}" title="For a recessed cabinet or a niche: only then may a piece overlap a wall">Built into the wall</button></div>${common()}`;
}
function wireFurnExtra(id, p) {
  const f = state.furn[id];
  const pos = (axis, v) => { const i = lenIn(v); if (i == null) return toast('Type a position like 12\'6'); const d = Math.round(i / CELL_IN * 1e6) / 1e6 - (axis === 'x' ? f.x : f.y); commit({ t: 'moveFurn', id, type: f.type, x: f.x + (axis === 'x' ? d : 0), y: f.y + (axis === 'y' ? d : 0), rot: f.rot }); };
  num2($('fX'), (v) => pos('x', v)); num2($('fY'), (v) => pos('y', v));
  const size = (k, v) => furnSize(id, k, v);
  const same = (set, label) => { if (f.type === 'block') (ui.furnLast ||= {})[sizeKey(f)] = { ...(ui.furnLast[sizeKey(f)] || {}), rot: f.rot, ...set }; commit({ t: 'setFurn', id, type: f.type, set, label }); };
  num2($('fH'), (v) => { const n = Math.round(+v); if (!(n >= 0)) return; if (isGrown(f)) return same({ tall: Math.max(6, Math.min(1800, n)) }, `${n} in high`); same({ h: Math.min(1200, n) }, n ? `Height ${n} in` : 'A mark on the floor'); });
  num2($('fNm'), (v) => same({ name: v.trim().slice(0, 40) || undefined }, v.trim() ? `Named it ${v.trim().slice(0, 40)}` : 'Cleared a name'));
  num2($('fW'), (v) => size('w', v)); num2($('fD'), (v) => size('d', v));
  $('fAl').onclick = () => run(alignToWallOp(state, A, id), false);
  $('fIn').onclick = () => builtIn(id); $('fHide').onclick = () => toggleFlag('hide'); if ($('fLift')) $('fLift').onclick = () => setTool('lift');
  wireCommon();
}
function openExtra(id, kind) {
  const o = kind === 'door' ? state.doors[id] : state.wins[id], F = frame(state.walls[o.wall]), fc = stretchOf(o);
  const a = fc ? (o.s - fc[0]) * CELL_IN : o.s * CELL_IN, b = fc ? (fc[1] - o.s - o.width) * CELL_IN : (F.L - o.s - o.width) * CELL_IN;
  return `<div class="props"><label>From start<input id="oA" data-len="ft" type="text" value="${fmtIn(a)}"></label><label>From end<input id="oB" data-len="ft" type="text" value="${fmtIn(b)}"></label>
    ${kind === 'door' ? `<label>Leaf<select id="oGl"><option value="" ${o.glass ? '' : 'selected'}>Solid</option><option value="1" ${o.glass ? 'selected' : ''}>Glass</option></select></label><label>Paint${paintPick('oPt', o.look?.color, 'As drawn')}</label>` : ''}</div>
    <p class="muted">Measured to the face of the wall or opening each side.</p>
    <div class="row">${btn('xDup', 'Duplicate', 'Cmd+D: the next free spot on this wall')}${kind === 'door' ? btn('xMir', 'Mirror', 'M: hinge to the other jamb') : ''}${btn('xLock', o.lock ? 'Unlock' : 'Lock', 'L')}${kind === 'door' ? btn('oHide', 'Hide', 'H') : ''}</div>`;
}
// the free stretch an opening sits in, face to face (without itself)
function stretchOf(o) { const r = stretchesOf(state, o.wall, o.id).find(([a, b]) => o.s >= a - 1e-6 && o.s + o.width <= b + 1e-6); return (o.fill === 'solid' ? null : r) || null; }
function wireOpenExtra(id, kind) {
  const o = kind === 'door' ? state.doors[id] : state.wins[id], fc = stretchOf(o), t = kind === 'door' ? 'setDoor' : 'setWin';
  const put = (sNew) => { if (!fc) return loose(sNew); const pl = placeOn(state, o.wall, sNew + o.width / 2, o.width, { skip: id, free: true }); if (!pl || !fc || Math.abs(pl.a - fc[0]) > 1e-3) return toast('That distance doesn’t fit on this wall');
    const off = Math.abs(pl.s - sNew) > 1e-3; commit({ t, id, set: { s: Math.round(pl.s * 1e6) / 1e6 }, label: `Placed a ${kind} by distance` });
    if (off) toast(`As close as it fits: ${fmtIn((pl.s - pl.a) * CELL_IN)} from the start, ${fmtIn((pl.b - pl.s - o.width) * CELL_IN)} from the end`); };
  // it overlaps another opening, so it has no clear stretch of its own: the two distances are from the wall's ends, and it goes where it is told
  const end = frame(state.walls[o.wall]).L, loose = (sNew) => { if (!o.round && (sNew < -1e-6 || sNew + o.width > end + 1e-6)) return toast('That distance doesn’t fit on this wall'); commit({ t, id, set: { s: Math.round(sNew * 1e6) / 1e6 }, label: `Placed a ${kind} by distance` }); if (o.fill !== 'solid' && !stretchOf(state.wins[id] || state.doors[id] || o)) toast('It still overlaps another opening'); };
  num2($('oA'), (v) => { const i = lenIn(v); if (i == null) return toast('Type a length, like 10\'6 or 126"'); put((fc ? fc[0] : 0) + i / CELL_IN); });
  num2($('oB'), (v) => { const i = lenIn(v); if (i == null) return toast('Type a length, like 10\'6 or 126"'); put((fc ? fc[1] : end) - o.width - i / CELL_IN); });
  if ($('oGl')) $('oGl').onchange = (e) => commit({ t: 'setDoor', id, set: { glass: e.target.value ? true : undefined }, label: e.target.value ? 'Glass door' : 'Solid door' });
  onPaint('oPt', o.look?.color, (v) => commit({ t: 'setDoor', id, set: { look: v ? { color: v } : undefined }, label: v ? `${paintName(v)} on a door` : 'Took the paint off a door' }));
  if ($('oHide')) $('oHide').onclick = () => toggleFlag('hide');
  wireCommon();
}
function multiPanel(el) {
  const ids = selIds(), by = { wall: [], door: [], window: [], furniture: [], shape: [], column: [], beam: [] };
  for (const id of ids) by[kindOf(state, id)]?.push(id);
  const g = new Set(ids.map((id) => groupOf(state, id)).filter(Boolean));
  el.innerHTML = `<h3>${ids.length} selected</h3>
    <div class="row opts">${Object.entries(by).filter(([, v]) => v.length).map(([k, v]) => `<button data-only="${k}" title="Keep only these">${v.length} ${k === 'furniture' ? 'furniture' : k + (v.length > 1 ? 's' : '')}</button>`).join('')}</div>
    <div class="props"><label>Move X<input id="mX" data-len="ft" type="text" placeholder="0"></label><label>Move Y<input id="mY" data-len="ft" type="text" placeholder="0"></label><label>Turn<input id="mR" type="number" step="15" placeholder="90"><em>°</em></label></div>
    <div class="row">${btn('xDup', 'Duplicate', 'Cmd+D')}${btn('xMir', 'Mirror ↔', 'M')}${btn('xMirY', 'Mirror ↕', 'Shift+M')}</div>
    ${by.furniture.length + by.wall.length >= 3 ? `<div class="row">${btn('xDist', 'Space evenly', 'Equal gaps along the line they spread out on; the two ends stay')}</div>` : ''}
    <div class="row">${btn('xGrp', g.size ? 'Ungroup' : 'Group', 'Cmd+G · Cmd+Shift+G')}${btn('xLock', ids.every((i) => entity(i).lock) ? 'Unlock' : 'Lock', 'L')}${by.wall.length ? btn('xCon', 'Connected walls', 'Add every wall joined to these') : ''}${btn('xMat', 'Material…', 'Put one material on all of them')}${btn('xDel', 'Delete')}</div>
    <p class="hint">Drag any of them to move them all (they snap like a drawing). Type a distance while dragging, then Enter. Shift+click adds or removes; drag on empty floor to box-select (rightward: wholly inside; leftward: touching). Tab cycles overlapping things.</p>`;
  el.querySelectorAll('[data-only]').forEach((b) => (b.onclick = () => selectIds(by[b.dataset.only])));
  const mv = () => { const x = $('mX').value ? lenIn($('mX').value) : 0, y = $('mY').value ? lenIn($('mY').value) : 0; if (x == null || y == null) return toast('Type distances like 4\'6'); if (x || y) run(moveOp(state, ids, x / CELL_IN, y / CELL_IN), false); };
  $('xMat').onclick = () => openMaterials(); num2($('mX'), mv); num2($('mY'), mv);
  num2($('mR'), (v) => { const d = parseFloat(v); if (d) run(rotateOp(state, ids, -d), false); });
  $('xMirY').onclick = () => run(mirrorOp(state, ids, 'y'), false);
  if ($('xDist')) $('xDist').onclick = () => run(distributeOp(state, A, ids), false);
  $('xGrp').onclick = () => (g.size ? ungroupSel() : groupSel());
  if ($('xCon')) $('xCon').onclick = () => selectIds(connectedWalls(by.wall), 'add');
  $('xDel').onclick = delSelected;
  wireCommon();
}
// every wall joined to these, end to end or into their bodies, as far as the joins go
function connectedWalls(start) {
  const seen = new Set(start), todo = [...start];
  while (todo.length) {
    const id = todo.pop(), w = state.walls[id]; if (!w) continue;
    for (const o of peers(state, w)) {
      if (seen.has(o.id)) continue;
      const P = centerline(w), Q = centerline(o);
      const touch = [[o.x1, o.y1], [o.x2, o.y2]].some((p) => closest(P, p).d < wallT(w) / 2 + JOIN_EPS) || [[w.x1, w.y1], [w.x2, w.y2]].some((p) => closest(Q, p).d < wallT(o) / 2 + JOIN_EPS);
      if (touch) { seen.add(o.id); todo.push(o.id); }
    }
  }
  return [...seen];
}
function wireWallProps(id) {
  const w = state.walls[id], num = (el, f) => { el.onchange = () => { const v = parseFloat(el.value); if (!isNaN(v)) f(v); }; el.onkeydown = (e) => { if (e.key === 'Enter') el.blur(); }; };
  num($('wT'), (v) => run(thickOp(state, id, v, $('wKeep')?.value || 'center'), false));
  num($('wH'), (v) => commit({ t: 'editWall', id, set: { height: Math.max(12, Math.min(240, v)) }, label: `Wall height ${v} in` }));
  $('wH').addEventListener('change', () => { if ($('wH').value.trim() === '' && w.height != null) commit({ t: 'editWall', id, set: { height: null }, carry: false, label: 'Wall rises to the slab above' }); });
  if ($('cvOn')) $('cvOn').onclick = () => commit({ t: 'editWall', id, set: { via: [pointAt(centerline(w), 0.5).map(tidy)] }, label: 'Made a wall a curve through points' });
  document.querySelectorAll('#sel [data-smooth]').forEach((b) => (b.onclick = () => { const e = +b.dataset.smooth, tan = [w.tan?.[0] || null, w.tan?.[1] || null]; tan[e] = tan[e] ? null : smoothDir(w, e); commit({ t: 'editWall', id, set: { tan }, label: tan[e] ? 'Smoothed the end of a curve' : 'Made a corner at the end of a curve' }); }));
  if ($('wB')) num($('wB'), (v) => { const L = dist([w.x1, w.y1], [w.x2, w.y2]), b = Math.max(-L / 2, Math.min(L / 2, v / CELL_IN)); commit({ t: 'editWall', id, set: { bulge: b }, label: b ? 'Curved a wall' : 'Straightened a wall' }); });
  const turn = (deg) => {
    if (isSpline(w)) { run(turnOp([id], deg), false); return; }
    const m = [(w.x1 + w.x2) / 2, (w.y1 + w.y2) / 2], a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
    const r = (x, y) => [tidy(m[0] + (x - m[0]) * c - (y - m[1]) * s), tidy(m[1] + (x - m[0]) * s + (y - m[1]) * c)];
    const [x1, y1] = r(w.x1, w.y1), [x2, y2] = r(w.x2, w.y2);
    commit({ t: 'editWall', id, set: { x1, y1, x2, y2 }, label: `Turned a wall ${deg > 0 ? '+' : ''}${deg}°` });
  };
  $('wRL').onclick = () => turn(-15); $('wRR').onclick = () => turn(15);
  wireWallExtra(id);
  document.querySelectorAll('#sel [data-end]').forEach((s) => (s.onchange = () => {
    const j = [...(w.join || ['auto', 'auto'])]; j[+s.dataset.end] = s.value;
    commit({ t: 'editWall', id, set: { join: j }, carry: false, label: `${+s.dataset.end ? 'End' : 'Start'} join: ${s.value}` });
  }));
}

function wakePanel(p) {
  const w = p.wake, hh = String(Math.floor(w.wake / 60)).padStart(2, '0'), mm = String(w.wake % 60).padStart(2, '0');
  const strip = (se, si) => `<div class="strip"><span>${se.label}</span><div>${se.slots.map((sl) => `<i class="${!sl.up ? 'dark' : sl.eyes ? 'eyes' : sl.lit ? 'lit' : sl.room ? 'room' : ''}" data-seek="${si}:${sl.m}" title="${clock(sl.m)}${sl.eyes ? ': sun in your eyes' : sl.lit ? ': sun on you' : sl.room ? ': sun in the room' : !sl.up ? ': before sunrise' : ''}"></i>`).join('')}</div><b class="${se.eyes ? 'r' : ''}">${se.eyes ? se.eyes + ' min' : '0'}</b></div>`;
  return `<h4>Who sleeps here</h4>
    <div class="row"><label class="lab">Wakes at <input id="wakeT" type="time" value="${hh}:${mm}" step="600"></label>
    <select id="wakeP" style="width:auto"><option value="avoid" ${w.pref === 'avoid' ? 'selected' : ''}>Avoids morning sun</option><option value="welcome" ${w.pref === 'welcome' ? 'selected' : ''}>Wants morning sun</option></select></div>
    <h4>Sun in your eyes, an hour either side of waking</h4>
    <div class="strips">${w.seasons.map(strip).join('')}<div class="strip ax"><span></span><div><em>${clock(w.wake - 60)}</em><em>${clock(w.wake)}</em><em>${clock(w.wake + 60)}</em></div><b></b></div></div>
    <div class="legend"><i class="e"></i>in your eyes <i class="l"></i>on you <i class="m"></i>in the room</div>
    <p class="hint">Tap a slot to see that moment on the plan. ${site().place} · eye ${RULES.eyeInBed.value} in · window ${RULES.windowSill.value}–${RULES.windowHead.value} in (assumed). An occupant rule, not code.</p>`;
}
function site() { return A.site; }

function renderForks() { forkList(); studio?.forked(); }
function forkList() {
  const el = $('forks'); if (!el) return;
  if (ui.sel) { el.innerHTML = ''; return; }
  const scrubbing = L().head < hist.branch(L()).ops.length;
  el.innerHTML = `<h3>Ghost forks</h3>` + (scrubbing ? '<p class="muted">Suggestions appear at the latest step.</p>' :
    forks.length ? forks.map((f, i) => `<div class="fork"><b>${esc(f.label)}</b>
      ${f.fixes.slice(0, 2).map((x) => `<small class="fix">Fixes: ${esc(x)}</small>`).join('')}
      ${f.risers < 0 ? `<small class="fix">One riser fewer</small>` : ''}
      ${f.adds.slice(0, 1).map((x) => `<small class="soft">Costs: ${esc(x)}</small>`).join('')}
      <div class="row"><button data-apply="${i}">Apply</button><button data-forkwith="${i}">Fork with it</button></div></div>`).join('')
    : `<p class="muted">${ui.slow > 80 ? 'Suggestions rest on a floor this large.' : 'Looking for nearby moves that score better…'}</p>`);
  el.querySelectorAll('[data-apply]').forEach((b) => (b.onclick = () => commit(forks[+b.dataset.apply].op)));
  el.querySelectorAll('[data-forkwith]').forEach((b) => (b.onclick = () => { const f = forks[+b.dataset.forkwith]; commit(f.op, () => hist.fork(L(), f.label)); }));
}

const metricCache = new Map();
function branchSummary(b) {
  if (b.id === L().current && L().head === b.ops.length && !preview) return A;      // the floor on screen is already worked out
  const key = project.activeLevel + ':' + b.id + ':' + b.ops.length + (ui.lens.code ? ':code' : '') + JSON.stringify(gridsUnder(project.activeLevel)), had = metricCache.get(key);
  if (had && had.ops.every((op, i) => op === b.ops[i])) return had.A;      // as many steps are not the same steps: one may have been undone and another made
  const r = analyze(hist.stateAt({ ...L(), current: b.id, head: b.ops.length }, b.ops.length, gridsUnder(project.activeLevel)), { code: ui.lens.code }); metricCache.set(key, { ops: [...b.ops], A: r }); return r;
}
function renderBranches() {
  const el = $('branches'); if (!el) return;
  const rows = hist.tree(L()); if (compareWith === L().current) compareWith = '';
  el.innerHTML = `<h3>Versions</h3><ul class="tree">${rows.map(({ b, depth }) => { const a = branchSummary(b);
      return `<li class="${b.id === L().current ? 'cur' : ''}" data-b="${b.id}" style="padding-left:${8 + depth * 14}px">
        <span>${depth ? '└ ' : ''}${esc(b.name)}</span><small>${STUDIO ? `${Math.round(a.metrics.inside).toLocaleString('en-US')} sq ft${a.counts.geometry ? `, ${a.counts.geometry} to look at` : ''}` : `${a.header} · ${a.counts.geometry} geometry${ui.lens.code ? ` · ${a.counts.code} code` : ''} · ${Math.round(a.metrics.efficiency * 100)}%`}</small>
        ${b.id !== 'main' ? `<button class="x" data-del="${b.id}" aria-label="Delete branch">×</button>` : ''}</li>`; }).join('')}</ul>
    <div class="row"><button id="bFork2">New version from here</button><button id="bBlank">Empty version</button></div>
    <h3>Compare</h3><select id="cmp"><option value="">Compare this version with…</option>${rows.filter(({ b }) => b.id !== L().current).map(({ b }) => `<option value="${b.id}" ${compareWith === b.id ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}</select>
    <div class="row"><button id="bOnPlan" ${L().branches[compareWith] ? '' : 'hidden'}>Show it on the plan</button></div><ul id="diff" class="diff"></ul>`;
  el.querySelectorAll('.tree li').forEach((li) => li.addEventListener('click', (e) => {
    if (e.target.dataset.del) { hist.removeBranch(L(), e.target.dataset.del); recompute(); return; }
    hist.switchTo(L(), li.dataset.b); ui.sel = null; recompute();
  }));
  $('bFork2').onclick = doFork;
  $('bBlank').onclick = () => { L().head = 0; hist.fork(L(), 'blank'); recompute(); toast('An empty version. Your other versions are kept.'); };
  $('cmp').onchange = (e) => { compareWith = e.target.value; $('bOnPlan').hidden = !compareWith; renderDiff(); studio?.compare(compareWith); }; $('bOnPlan').onclick = () => studio?.compare(compareWith);
  renderDiff();
}
let diffIs = {};
function renderDiff() {
  const el = $('diff'); if (!el) return;
  const other = L().branches[compareWith];
  if (!other) { el.innerHTML = ''; return; }
  // from the other version to the one that is open, both looked at the same way: what is new here is new, what is not here is gone
  const key = `${ui.rev}|${project.activeLevel}|${other.id}|${other.ops.length}`; if (diffIs.key !== key) { const s = hist.stateAt({ ...L(), current: other.id, head: other.ops.length }, other.ops.length, gridsUnder(project.activeLevel)); s.clearH = state.clearH; diffIs = { key, L: hist.diffSentences(analyze(s, aopts(s)), analyze(state, aopts()), s, state, true) }; }
  el.innerHTML = diffIs.L.map((t) => `<li>${esc(t)}</li>`).join('');
}

// ---------- timeline ----------
let playTimer = null;
function renderTimeline() {
  const b = hist.branch(L()), n = b.ops.length, h = L().head;
  const t = $('scrub'); t.max = n; t.value = h;
  const open = state.shell.open, d = siteSt.data, where = !open ? 'test shell' : d ? (d.lot ? `lot ${d.lot.id}` : d.query.matched) : 'no site yet';
  const last = h > 0 ? describeOp(b.ops[h - 1], names) : open ? 'Empty lot' : 'Empty shell';
  $('stepLabel').textContent = `${h} / ${n} · ${last}`;
  $('crumb').textContent = `${where} / ${lv.activeLevel(project).name} / ${b.name} · step ${h}`;
  $('shellTag').textContent = !open ? 'Test shell, not a real site · 32′ × 26′ · 6 in grid' : d ? `${d.lot ? `Lot ${d.lot.id}${d.lot.address ? ' · ' + d.lot.address : ''}` : d.query.matched} · 6 in grid` : 'No site yet · 6 in grid';
  // no plan without a real site: the start card until a site is found (or something is already drawn)
  $('start').hidden = !open || !!d || b.ops.length > 0 || ui.in3d || project.activeLevel !== lv.L1;
  $('pastHint').hidden = h >= n;
}
$('scrub').addEventListener('input', (e) => { L().head = +e.target.value; preview = null; recompute(); });
$('play').addEventListener('click', () => {
  if (playTimer) { stopPlay(); return; }
  if (L().head >= hist.branch(L()).ops.length) L().head = 0;
  playIcon(true);
  playTimer = setInterval(() => {
    if (L().head >= hist.branch(L()).ops.length) { stopPlay(); return; }
    L().head++; recompute();
  }, 450);
});

const PLAY = '<svg viewBox="0 0 20 20"><path d="M6 4l10 6-10 6z"/></svg>', PAUSE = '<svg viewBox="0 0 20 20"><path d="M5 4h3v12H5zM12 4h3v12h-3z"/></svg>';
function playIcon(on) { const b = $('play'); b.innerHTML = on ? PAUSE : PLAY; b.title = on ? 'Pause' : 'Play the story'; }
function stopPlay() { clearInterval(playTimer); playTimer = null; playIcon(false); }

// ---------- lenses & buttons ----------
function setLens(k, on) { ui.lens[k] = on; document.querySelector(`[data-lens="${k}"]`)?.classList.toggle('on', on); recompute({ keepForks: k !== 'code' }); }
document.querySelectorAll('[data-lens]').forEach((b) => {
  b.classList.toggle('on', ui.lens[b.dataset.lens]);
  b.addEventListener('click', () => setLens(b.dataset.lens, !ui.lens[b.dataset.lens]));
});

// ---------- sun bar ----------
const PLACES = [
  { place: 'Columbus, Ohio', lat: 39.9612, lon: -82.9988, tz: 'America/New_York' },
  { place: 'Cincinnati, Ohio', lat: 39.1031, lon: -84.512, tz: 'America/New_York' },
  { place: 'Lagos, Nigeria', lat: 6.5244, lon: 3.3792, tz: 'Africa/Lagos' },
  { place: 'Bangui, Central African Republic', lat: 4.3947, lon: 18.5582, tz: 'Africa/Bangui' },
  { place: 'London, UK', lat: 51.5072, lon: -0.1276, tz: 'Europe/London' },
];
let sunPlay = null;
function renderSunBar() {
  const bar = $('sunbar'); bar.hidden = !ui.lens.sun || ui.in3d; if (bar.hidden) { setSun(null); return; }
  const n = current().A.sunNow; if (!n) return;
  setSun(n); // the glass panels catch the sun on the edge that faces it
  const t = sunTimes(site(), n.season);
  $('sunSeasons').querySelectorAll('button').forEach((b) => b.classList.toggle('on', +b.dataset.se === ui.sun.season));
  $('sunT').value = ui.sun.minutes;
  $('sunLab').textContent = clock(ui.sun.minutes);
  $('sunInfo').textContent = n.up ? `Sun ${Math.round(n.alt)}° up, from the ${compass(n.az)} · rises ${t.rise != null ? clock(t.rise) : '–'}` : `Sun is down · rises ${t.rise != null ? clock(t.rise) : '–'}, sets ${t.set != null ? clock(t.set) : '–'}`;
}
$('sunSeasons').innerHTML = SEASONS.map((se, i) => `<button data-se="${i}">${se.label}</button>`).join('');
$('sunSeasons').querySelectorAll('button').forEach((b) => (b.onclick = () => { ui.sun.season = +b.dataset.se; recompute({ keepForks: true }); }));
$('sunT').addEventListener('input', (e) => { ui.sun.minutes = +e.target.value; A = analyze(state, aopts()); paint(); renderSunBar(); });
$('sunPlay').onclick = () => {
  if (sunPlay) { clearInterval(sunPlay); sunPlay = null; $('sunPlay').textContent = 'Play the day'; return; }
  $('sunPlay').textContent = 'Pause'; if (ui.sun.minutes >= 1200) ui.sun.minutes = 300;
  sunPlay = setInterval(() => { ui.sun.minutes += 10; if (ui.sun.minutes > 1200) { clearInterval(sunPlay); sunPlay = null; $('sunPlay').textContent = 'Play the day'; return; } A = analyze(state, aopts()); paint(); renderSunBar(); }, 120);
};
function toggle3D() {
  ui.in3d = !ui.in3d;
  $('view3d').hidden = !ui.in3d; $('b3d').classList.toggle('on', ui.in3d); $('bCut').hidden = !ui.in3d; $('bWhole').hidden = !ui.in3d; $('bExp').hidden = !ui.in3d; showInk();
  if (STUDIO) A = analyze(state, aopts());      // the model stands in one light, that of the sun, whatever tool is in the hand
  shapes.number(''); if (ui.in3d) { v3d ||= create3DLazy(); if (!v3d) { ui.in3d = false; $('view3d').hidden = true; $('b3d').classList.remove('on'); $('bCut').hidden = true; $('bWhole').hidden = true; $('bExp').hidden = true; showInk(); toast(soon3D ? '3D is loading. It opens by itself' : '3D could not be loaded. Open this page again'); if (soon3D) soon3D = 'wanted'; return; } } else { v3d?.clear(); v3d?.hide(); } if (ui.in3d) { frames.mount($('view3d')); shapes.mount($('view3d')); pull.mount($('view3d')); }
  renderAll(); if (ui.in3d && elevFace && !studio) v3d.face(...elevFace.slice(0, 4)); showInk();
}
// standing inside (inside.js): the building whole and not cut open while one is in it, and as it was when one comes out
let wasSeen = null;
function standIn(on) {
  if (!v3d || !ui.in3d) return; v3d.busy = () => !!shapes.open; v3d.letOut = () => standIn(false); v3d.inside = (is, say) => { if (!is && wasSeen) { [ui.whole, ui.cut] = wasSeen; wasSeen = null; for (const [b, k] of [['bWhole', 'whole'], ['bCut', 'cut']]) $(b).classList.toggle('on', ui[k]); setTimeout(renderAll); } if (v3d.says !== say || !is) { v3d.says = say; studio?.sync(); } };
  if (on) { wasSeen ||= [ui.whole, ui.cut]; ui.whole = true; ui.cut = false; $('bWhole').classList.add('on'); $('bCut').classList.remove('on'); renderAll(); } v3d.stand(on, on && ui.roomPt ? ui.roomPt.map((v) => v / 2) : null);      // in the room that is tapped, if one is. Cells of 6 in, in feet
}
let create3DLazy = () => null, soon3D = 'loading';      // asked for before it is there, 3D opens as soon as it is
$('b3d').onclick = toggle3D;
$('bCut').onclick = () => { ui.cut = !ui.cut; $('bCut').classList.toggle('on', ui.cut); renderAll(); };
$('bWhole').onclick = () => { ui.whole = !ui.whole; $('bWhole').classList.toggle('on', ui.whole); renderAll(); if (ui.whole && ui.in3d && v3d && !v3d.whole()) v3d.frame(); };
// drawing style: style + ink + paper + detail are independent choices (style.js); the 3D view and the 2D sheet share them
let SS = loadStyle(STUDIO ? 'ink' : 'engraved'); ui.look = buildLook(SS);
const applyStyle = (patch) => { SS = { ...SS, ...patch }; ui.look = buildLook(SS); saveStyle(SS); v3d?.setStyle(SS); syncStyle(); renderAll(); };
const fillSel = (id, order, table) => { $(id).innerHTML = order.map((k) => `<option value="${k}">${table[k].label}</option>`).join(''); };
fillSel('stStyle', STYLE_ORDER, STYLES); fillSel('stDetail', DETAIL_ORDER, DETAILS);
function syncStyle() {
  const L = ui.look; $('stStyle').value = SS.style; $('stDetail').value = SS.detail; $('stInk').value = hexStr(L.accent); $('stPaper').value = hexStr(L.paper);
  $('stWall').value = hexStr(L.wallLit); $('stWallA').value = Math.round(L.wallA * 100); $('stTreeA').value = Math.round(L.treeA * 100);
  $('stLine').value = Math.round(L.lw * 100); $('stHatch').value = Math.round(L.F.hatch * 100); $('stShadow').checked = !!L.F.shadows; $('stSecRow').hidden = $('stSec2').hidden = !ui.sheet; $('stSec3').hidden = $('stSec4').hidden = !ui.sheet || !BUILT; $('stSec5').hidden = !ui.sheet || !BUILT || !(stack?.levels.length > 1); $('stSec').disabled = (ui.secKind || 'section') !== 'section'; $('stSecOn').checked = ui.section; $('bStyle').textContent = 'Style · ' + L.label.split(' ')[0];
}
const showInk = () => { const on = ui.in3d || ui.sheet; $('bLab').hidden = ui.in3d; $('bStyle').hidden = !on; if (!on) $('sty').hidden = true; syncStyle(); };
$('bStyle').onclick = () => { $('sty').hidden = !$('sty').hidden; $('bStyle').classList.toggle('on', !$('sty').hidden); };
$('stStyle').onchange = (e) => applyStyle({ style: e.target.value });
$('stDetail').onchange = (e) => applyStyle({ detail: e.target.value, hatch: null });
$('stInk').oninput = (e) => applyStyle({ ink: parseInt(e.target.value.slice(1), 16) });
$('stPaper').oninput = (e) => applyStyle({ paper: parseInt(e.target.value.slice(1), 16) });
$('stLine').oninput = (e) => applyStyle({ lineScale: e.target.value / 100 });
$('stHatch').oninput = (e) => applyStyle({ hatch: e.target.value / 100 });
$('stWall').oninput = (e) => applyStyle({ wall: parseInt(e.target.value.slice(1), 16) }); $('stWallA').oninput = (e) => applyStyle({ wallA: e.target.value / 100 }); $('stTreeA').oninput = (e) => applyStyle({ treeA: e.target.value / 100 });
$('stShadow').onchange = (e) => applyStyle({ shadows: e.target.checked });
$('stSecOn').onchange = (e) => { ui.section = e.target.checked; fit(); renderAll(); };
let secT = 0; $('stSec').oninput = (e) => { ui.secPct = +e.target.value; cancelAnimationFrame(secT); secT = requestAnimationFrame(paint); };
$('stKind').onchange = (e) => { ui.secKind = e.target.value; ui.section = true; syncStyle(); fit(); renderAll(); };
$('stLook').onchange = (e) => { ui.secLook = e.target.value; ui.section = true; syncStyle(); fit(); renderAll(); };
$('stAll').onchange = (e) => { ui.secAll = e.target.checked; ui.section = true; syncStyle(); fit(); renderAll(); };
$('stReset').onclick = () => applyStyle({ ...defaultStyle(), style: SS.style, detail: STYLES[SS.style].detail });
$('bExp').onclick = () => { if (!v3d) return; const on = !v3d.exploded(); v3d.setExploded(on); $('bExp').classList.toggle('on', on); };
$('bSheet').onclick = () => {
  ui.sheet = !ui.sheet; document.body.classList.toggle('sheet', ui.sheet); $('bSheet').classList.toggle('on', ui.sheet);
  const r = document.documentElement.style; if (ui.sheet) { r.setProperty('--L', '0px'); r.setProperty('--R', '0px'); } else { r.removeProperty('--L'); r.removeProperty('--R'); syncInsp(); }
  placeLenses(); fit(); showInk(); renderAll();
};
// The plan on paper: the whole floor at an architect's scale on the smallest of two sheets that holds it at 1/8 in or
// larger, else the largest scale the big sheet holds. Text is a set size on the paper, whatever the zoom on screen.
const SCALES = [[1 / 4, '1/4'], [3 / 16, '3/16'], [1 / 8, '1/8'], [3 / 32, '3/32'], [1 / 16, '1/16'], [1 / 32, '1/32'], [1 / 64, '1/64'], [1 / 128, '1/128']], PAPER = [[17, 11], [36, 24]], LETTER = [11, 8.5];      // a lot with nothing drawn on it yet goes on a letter sheet if it fits: to sketch on, from any printer
const printPlan = (papers) => exactly(() => printNow(papers));      // with every solid as it really is, however long that takes
// what goes on the sheet and which sheet and scale it asks for. sized: with the outside sizes beside it, which take room
function planFit(papers, sized = false) {
  const c = current(); const plot = state.shell.open && ui.siteGeo?.lot?.P; const many = plot && ui.siteGeo.others.length, here = many && Object.values(state.walls).some((w) => siteC.inRing([(w.x1 + w.x2) / 2, (w.y1 + w.y2) / 2], plot)), drawn = many ? here && [0, 1].map((k) => Math.min(...plot.map((p) => p[k]))).concat([0, 1].map((k) => Math.max(...plot.map((p) => p[k])))) : state.shell.open ? planBox() : null, bare = !!(plot && !drawn), P = papers || (bare ? [LETTER, ...PAPER] : PAPER); let B = drawn || (plot ? [0, 1].map((k) => Math.min(...plot.map((p) => p[k]))).concat([0, 1].map((k) => Math.max(...plot.map((p) => p[k])))) : null) || [0, 0, state.shell.w || 64, state.shell.h || 64]; if (secRoom()) B = [B[0], Math.min(c.A.oy || 0, B[1]) - secRoom(), B[2], B[3]]; const w = B[2] - B[0], h = B[3] - B[1];      // with the section or elevation that stands over the plan on a drawing sheet
  const side = ui.lights.on ? 3.7 : 0;      // the lighting plan: its list stands at the right
  const fits = ([pw, ph], k) => w / 2 * k <= pw - side - (sized ? 2.2 : pw < 12 ? 1.2 : 1.6) && h / 2 * k <= ph - 2.6;      // a cell is half a foot
  const pick = SCALES.filter(([k]) => k >= 1 / 8).map((s) => [P[0], s]).concat(P.slice(1).flatMap((p, i) => SCALES.filter(([k]) => i === P.length - 2 || k >= 1 / 8).map((s) => [p, s]))).find(([p, s]) => fits(p, s[0])) || [P.at(-1), SCALES[SCALES.length - 1]];
  return { c, plot, many, bare, B, side, fits, pick };
}
// want: [the paper, the scale, how fine] for a PDF, which says its scale itself (planpdf.js)
function printNow(papers, want = null) {
  const { c, many, bare, B, side, pick } = planFit(papers), [[pw, ph], [k, name]] = want || pick, S = (k * PX) / 2, W = pw * PX, H = ph * PX, page = document.createElement('canvas');
  Object.defineProperty(page, 'clientWidth', { value: W }); Object.defineProperty(page, 'clientHeight', { value: H });
  const v = { scale: S, ox: (W - side * PX) / 2 - ((B[0] + B[2]) / 2) * S, oy: H / 2 - ((B[1] + B[3]) / 2) * S }, print = { dpr: want?.[2] || 2, title: want && !ui.sheet ? '' : `SCALE ${name} IN = 1 FT ON ${pw} × ${ph} IN`, scale: k, level: bare ? (ui.siteGeo.lot.address || 'The lot').split(',')[0] : many ? `${lotSaid(ui.siteGeo.lot)} · ${lv.activeLevel(project).name}` : lv.activeLevel(project).name };
  const paper = { ...ui, print, lotOn: false, setback: null, sel: null, selSet: new Set(), roomPt: null, hover: null, grip: null, curvePts: null, dims: null, spacing: null, rounds: null, snap: null, refs: null, band: null, box: null, flash: null, chain: null, chainPts: null, draft: null, numeric: null, lens: {}, northAt: [W - 64 - side * PX, bare ? 64 : 176], attrAt: [W - 40 - side * PX, 116], ...(side ? { density: 'none' } : {}) };
  const put = () => { draw(page, v, c.s, c.A, paper); if (!side) return; const g = page.getContext('2d'), d = print.dpr, X = (x) => v.ox + x * S, Y = (y) => v.oy + y * S; g.save(); g.setTransform(d, 0, 0, d, 0, 0); lights.paint(g, X, Y, S, c, { print: true, sel: new Set(), dark: false }); const on = lights.S(), list = () => paintList(g, lights.rows(c.s), { x: W - (side - 0.1) * PX, y: 0.7 * PX, w: (side - 0.6) * PX, s: c.s, id: on.id, others: on.others, map: lights.D.look === 'map' ? lights.map(c) : null, plane: lights.D.plane }), end = list(); g.fillStyle = '#fff'; g.fillRect(W - side * PX, 0, side * PX, end + 0.15 * PX); list(); g.restore(); };      // once to see how long it is, then on white, so that no line of the lot runs through it
  put(); for (const d of [1.5, 1]) if (isBlank(page)) { print.dpr = d; put(); }      // a tablet holds no picture as large as the big sheet: coarser then, never empty
  return { page, print, texts: paper.texts, w: pw, h: ph, v, k, words: name };
}
// the plan as a PDF: on the sheet and at the scale that Print would take, a letter sheet where a quarter inch fits on it, or as one chooses
const PDF_SCALES = [[1 / 2, '1/2'], ...SCALES], planPdf = {
  choices() { const { fits, pick } = planFit([[17, 11], [24, 18], [36, 24]], true), scales = PDF_SCALES.filter(([k]) => PDF_SHEETS.some((p) => fits(p, k))).slice(0, 5); if (!scales.length) scales.push(pick[1]);
    const F = PDF_SHEETS.map((p) => scales.map(([k]) => fits(p, k))), at = (p) => PDF_SHEETS.findIndex((q) => q[0] === p[0]), letter = scales.findIndex(([k]) => k === 1 / 4), small = letter >= 0 && F[0][letter]; if (!F.some((f) => f.some(Boolean))) F.at(-1)[0] = true; this.scales = scales;
    return { sheets: PDF_SHEETS, scales, fits: F, paper: small ? 0 : at(pick[0]), scale: small ? letter : Math.max(0, scales.findIndex(([k]) => k === pick[1][0])), sized: !!stack.levels[stack.cur].own.length }; },
  page(i, j, dpr) { return exactly(() => { const q = printNow(null, [PDF_SHEETS[i], this.scales[j], dpr]), name = `${drawingName() || 'New drawing'} · ${q.print.level}`, b = planBox(); return { name, ...planPage(q, { rings: lv.housePart(A.geo, stack.levels[stack.cur].own), box: b || [0, 0, 0, 0], name, sheet: ui.sheet, ...(ui.sheet ? { ink: hexStr(ui.look.deep), paper: hexStr(ui.look.paper) } : {}) }) }; }); },
  look(i, j) { return this.page(i, j, 0.75).flat(); },
  async save(i, j) { const q = this.page(i, j, PDF_SHEETS[i][0] > 18 ? 2 : 3), f = `${project.name ? fileName('-plan') : 'stroom-plan'}.pdf`; give(await pdfOf([q], q.name), f); toast(`Saved ${f}: ${this.scales[j][1]} in to the foot, on ${q.w} × ${q.h} in. Print it at 100%`); },
};
$('bLab').onclick = () => { const k = Object.keys(DENSITIES); ui.density = k[(k.indexOf(ui.density || 'auto') + 1) % k.length]; localStorage.setItem('stroom-labels', ui.density); showDensity(); paint(); };
function showDensity() { $('bLab').textContent = `Labels · ${DENSITIES[ui.density || 'auto']}`; }
ui.lens.code = localStorage.getItem('stroom-code') === 'on'; ui.lens.garden = localStorage.getItem('stroom-garden') === 'on';
ui.density = DENSITIES[localStorage.getItem('stroom-labels')] ? localStorage.getItem('stroom-labels') : 'auto'; showDensity();
// what is looked at, as it goes to paper: a wall square on, the building in 3D, or the plan
const sheetNow = () => {
  if (elev) return { ...elev.onPaper(PAPER, SCALES, lv.activeLevel(project).name), name: project.name ? fileName('-wall') : 'stroom-wall' };
  if (ui.in3d && v3d) { const d = siteSt.data, where = d ? (d.lot?.address || (d.lot ? `lot ${d.lot.id}` : d.query.matched)) : '', name = [project.name, where].filter(Boolean).join(' · ') || 'New drawing'; return { page: exactly(() => { renderAll(); return v3d.picture(`${name} · ${lv.activeLevel(project).name}`); }), w: PAPER[0][0], h: PAPER[0][1], margin: 0.5, name: project.name ? fileName('-3d') : 'stroom-render' }; }
  const q = printPlan(); return { ...q, name: project.name ? fileName('-plan') : 'stroom-plan' };
};
$('bShot').onclick = async () => { const q = sheetNow(), b = await pngOf(q.page, q.page.width / (q.w - 2 * (q.margin || 0))); if (b) give(b, `${q.name}.png`); else toast('The picture could not be made'); };
const printSheet = printing(() => { const d = studio?.detail?.sheet(); if (d) return d; const q = sheetNow(); return { ...q, margin: 0, el: q.margin ? onSheet(q.page, q.w, q.h, q.margin) : q.page }; });
// a clip of the 3D view: a quarter turn round the stairs that are held, or round everything drawn, from the way you look now (film.js).
// A stair is filmed with the building cut open, or the roof and the walls would stand in front of it. What is held is not marked in it, and the tools stand aside until it is saved or stopped
const filmed = () => [...ui.selSet].filter((id) => state.stairs?.[id]);
async function film3() {
  if (filming || !ui.in3d || !v3d) return; const ids = filmed(); filming = { stop() {}, open: !!ids.length }; let bar = null;
  try {
    const { record } = await import('./film.js'); if (!ui.in3d) return; renderAll();
    const r = record(v3d, ids.length ? ids : 'all'); if (!r) return toast(ids.length ? 'That stair is not in the picture. Show its level, then film again' : 'There is nothing here to film yet');
    filming = Object.assign(r, { open: !!ids.length }); const stop = document.createElement('button'); stop.type = 'button'; stop.textContent = 'Stop'; stop.onclick = () => r.stop(); bar = document.createElement('div'); bar.className = 'film-bar'; bar.setAttribute('role', 'status'); bar.append(ids.length ? 'Filming the stair' : 'Filming the building', stop); document.body.append(bar); document.body.classList.add('filming');
    const got = await r.done; if (got.blob) { download(got.blob, `stroom-film.${got.ext}`); return toast(`Film saved as stroom-film.${got.ext}`); }
    toast({ none: 'This browser cannot save a film. Try Chrome, Edge or Safari', hidden: 'Filming stopped because the window was out of sight. Nothing was saved', failed: 'The film could not be recorded. Nothing was saved' }[got.why] || 'Filming stopped. Nothing was saved');
  } catch (e) { console.error(e); toast('The film could not be made. Check the connection and press it again'); }
  finally { filming = null; bar?.remove(); document.body.classList.remove('filming'); renderAll(); }
}
$('bUndo').onclick = doUndo;
$('bRedo').onclick = doRedo;
$('bFit').onclick = () => { fit(); if (ui.in3d) v3d?.frame(shapes.spread()); paint(); };
// the name of the drawing: what one called it, or else the lot it stands on
const drawingName = () => { const d = siteSt.data; return project.name || (d ? d.lot?.address || (d.lot ? `Lot ${d.lot.id}` : d.query?.matched) : '') || ''; }, fileName = (what) => `${(drawingName() || 'stroom').normalize('NFKD').replace(/[^\w\s-]+/g, '').trim().replace(/\s+/g, '-').slice(0, 60) || 'stroom'}${what}`;
function rename(t) { const n = t.trim().slice(0, 80); const was = project.name || ''; if (n === was) return; if (!blankNow()) onLevel(project.activeLevel, { t: 'setName', set: n, was }); if (n) project.name = n; else delete project.name; hist.save(project); studio?.sync(); renderAll(); }
const blankNow = () => project.levelOrder.length === 1 && !hist.branch(L()).ops.length && Object.keys(project.branches).length === 1;
// an empty drawing. The one that was open is put aside first and offered again, as when a file is opened
// A house of a known kind (house.js) in an empty drawing: its floors, each an own level, from real parts. A drawing that has something in it is put aside first and offered again
async function layHouse(o) {
  const M = await import('./house.js'), { streetOp } = await import('./groundtool.js'); let H = M.house(o); if (project.levelOrder.length > 1 || Object.keys(state.walls).length || Object.keys(state.shapes || {}).length || Object.keys(state.furn).length) { const p = hist.newProject(OPEN_SITE, []); lv.ensureLevels(p); hist.save(project); if (!(await hist.swapIn(JSON.stringify(p)))) { toast('Not started: no room to keep the drawing you have'); return null; } openProject(p); }
  const plot = ui.siteGeo?.lot?.P; if (plot?.length > 2) { const c = [0, 1].map((k) => (Math.min(...plot.map((p) => p[k])) + Math.max(...plot.map((p) => p[k]))) / 2); H = { ...M.houseAt(o, c), onLot: true, streets: null }; }      // on a real lot: in the middle of it, square with the plan. Where it goes is the designer's to say
  const first = project.levelOrder[0]; project.activeLevel = first; if (!project.name) project.name = H.name; lv.setLevelHeight(project, first, H.levels[0].height); lv.renameLevel(project, first, H.levels[0].name); recompute(); commit({ t: 'batch', ops: [...H.levels[0].ops, ...(H.streets || []).map((q, i) => streetOp(rid('g'), q.L, q.road, i + 1))], label: `Laid out a house: ${H.name}` }, null, { free: true });
  const ids = H.levels.slice(1).flatMap((l) => { const id = lv.addLevel(project, l.ops, `${H.name}: ${l.name}`); lv.setLevelHeight(project, id, l.height); lv.renameLevel(project, id, l.name); return [id, ...(l.times > 1 ? lv.repeatLevel(project, id, l.times - 1, true) : [])]; }); if (ids.length) { project.activeLevel = first; onLevel(first, lv.addedStep(project, ids, first, false, `Added the ${ids.length} floor${ids.length > 1 ? 's' : ''} over it`)); }
  lvCache.clear(); ui.selSet.clear(); ui.sel = null; recompute(); fit(); renderLevels(); renderAll(); return H;
}
async function newDrawing() {
  if (blankNow() && !siteSt.data) { toast('This is an empty drawing already'); return; } const p = hist.newProject(OPEN_SITE, []); lv.ensureLevels(p); hist.save(project); if (!(await hist.swapIn(JSON.stringify(p)))) { toast('Not started: no room to keep the drawing you have'); return; }
  openProject(p); renderLevels(); ui.sel = null; recompute(); fit(); renderAll(); if (ui.in3d && studio) studio.go('plan'); toast('A new drawing. The one you had is kept'); versionsBar();
}
function exportProject() {
  const blob = new Blob([JSON.stringify({ graph: state, project }, null, 2)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); { const b = hist.branch(L()).name; a.download = drawingName() ? fileName(`${b === 'main' ? '' : `-${b.replace(/\W+/g, '-')}`}.json`) : `stroom-${b.replace(/\W+/g, '-')}.json`; } a.click();
}
$('bExport').onclick = exportProject;
// IFC (ifc.js): loaded only when asked for. The window shows what goes, what is simplified and what stays, and saves nothing until told to.
$('bIfc').onclick = async () => {
  let got; try { got = await Promise.all([import('./ifcdialog.js'), import('./ifc.js')]); } catch (e) { return toast('The IFC export could not be loaded. Check the connection and press it again'); }
  const [{ openIFC }, { ifcPlan, projectKey }] = got, lev = stack.levels[stack.cur], b = hist.branch(L()), below = stack.cur > 0 ? Object.values(levelState(stack.levels[stack.cur - 1].id).walls) : [];
  const st = state, an = A, rings = stack.slabs[stack.cur] || [], uid = projectKey(project), notes = [];
  if (lowsOf(an.geo).length) notes.push('The lower floor of the garage goes into the file level with the rest of this floor.');
  if ([...an.geo.walls.values()].some((g) => g.w && (g.w.look?.cornice || hasPieces(g)))) notes.push('Piers, panels, bands and cornices are not in the file yet. Balconies and pediments are.');
  if (L().head < b.ops.length) notes.push('You are looking at an earlier step. The file holds that step, not the newest one.');
  if (an.counts.geometry) notes.push(an.counts.geometry === 1 ? 'This level has 1 geometry issue (see the panel). It goes into the file as drawn.' : `This level has ${an.counts.geometry} geometry issues (see the panel). They go into the file as drawn.`);
  openIFC({ picked: selIds(), levelName: lev.name, notes, toast, save: download, state: st, A: an,
    plan: (only) => exactly(() => ifcPlan({ state: st, A: an, level: { id: lev.id, name: lev.name, elev: lev.elev, slab: lev.slab, height: lev.height, over: lev.over }, slabRings: rings, uid, only, curves: below, others: stack.levels.length - 1, stairs: (an.stairs || []).filter((x) => !x.lift).length, lifts: (lev.lifts || []).length })) });
};
$('bImport').onclick = () => $('file').click();
$('file').onchange = async (e) => {
  const f = e.target.files[0]; if (!f) return; e.target.value = '';
  try {
    const data = JSON.parse(await f.text()); const p = data.project || data;
    if (!p.branches || !p.shell || !p.branches.main) throw new Error('shape');
    // the drawing that was open is put aside first, and offered again: opening a file never replaces work
    const blank = blankNow(); if (!p.name) { const n = f.name.replace(/(\.stroom)?\.json$/i, '').replace(/-/g, ' ').trim(); if (!/^(stroom|x$)/i.test(n)) p.name = n; }
    if (!blank) { hist.save(project); if (!(await hist.swapIn(JSON.stringify(p)))) { toast('Not opened: no room to keep the drawing you have'); return; } }
    hist.fromFile(); openProject(p); for (const c of Object.values(project.compartments || {})) if (c.branches) hist.countFrom(c, false); hist.countFrom(project, false);      // what is changed is counted from the file as it came
    renderLevels(); ui.sel = null; recompute(); fit(); paint(); fit(); renderAll(); toast(blank ? 'Project opened' : 'Project opened. The drawing you had is kept'); versionsBar();
  } catch { toast("That file isn't a Stroom project"); }
};

// ---------- what was changed since the drawing was opened, or since the person said so (changes.js) ----------
// or since yesterday, or against another version of this level: ui.changed.from is 'open', 'day' or the id of that version
const changing = { key: '', L: [], unknown: [] }, otherNow = () => { const id = ui.changed?.from; return id && id !== L().current && L().branches[id] || null; };
function levelsChanged() {
  const other = otherNow(), day = !other && ui.changed?.from === 'day';
  const O = other ? [lvKey(project.activeLevel)] : [...new Set((project.levelOrder || [lv.L1]).map((id) => lvKey(id)))], key = `${other ? `${other.id}:${other.ops.length}` : day ? new Date().toDateString() : ''}|${ui.rev}|${project.activeLevel}|${O.map((id) => { const q = lv.storeOf(project, id), b = hist.branch(q); return [id, b.id, b.ops.length, q.head, q.since?.n, q.since?.b].join(); })}`; if (changing.key === key) return changing.L; changing.key = key; const L = [], called = (id) => project.compartments[id]?.levelName || project.compartments[id]?.name || lv.activeLevel(project).name; changing.unknown = [];
  for (const id of O) {
    const st = lv.storeOf(project, id), old = other ? { ...st, current: other.id, head: other.ops.length } : day ? hist.yesterday(st) : hist.before(st); if (!old) { if (day) changing.unknown.push(called(id)); continue; } const now = levelState(id), was = { ...hist.stateAt(old, old.head, gridsUnder(id)), clearH: now.clearH, overH: now.overH, ups: now.ups, [HOUSE]: now[HOUSE], ...(id === lv.L1 ? {} : { site: now.site }) };
    const here = id === lvKey(project.activeLevel), i = stack.levels.findIndex((l) => lvKey(l.id) === id), l = stack.levels[i], up = stack.levels[i + 1], fit = (s) => (here ? aopts(s) : { lifts: l?.lifts || [], stairs: plansOf(s, l.height, l.over, up ? levelState(up.id) : null), stairsIn: stack.levels[i - 1]?.stairPlans || [], upper: i > 0 });
    const A0 = analyze(was, fit(was)), A1 = here ? A : analyze(now, fit(now)), rest = here ? {} : { stairsDown: A1.stairsIn || [], floor: { rings: stack.slabs?.[i] || [], slab: l?.slab }, around: [], under: null, slab: null }, is = { s: now, A: A1, rest }, before = { s: was, A: A0, rest }, C = chg.changesOf(before, is, outlineOf, !!other), rooms = chg.roomsOf(A0, A1); if (!C.length && !rooms.length) continue;
    const P = [...[was, now].flatMap((s) => Object.values(s.walls).flatMap((w) => centerline(w))), ...C.flatMap((c) => [...(c.from || []), ...(c.to || [])])], x = P.map((p) => p[0]), y = P.map((p) => p[1]), m = 3;
    L.push({ id, name: called(id), L: C, rooms, was: before, is, box: P.length ? [Math.min(...x) - m, Math.min(...y) - m, Math.max(...x) + m, Math.max(...y) + m] : [0, 0, 64, 64] });
  }
  return (changing.L = L);
}
const changedHere = () => levelsChanged().find((l) => l.id === lvKey(project.activeLevel));
const bare = (print) => ({ ...ui, print, sheet: false, sel: null, selSet: new Set(), roomPt: null, hover: null, grip: null, curvePts: null, dims: null, spacing: null, rounds: null, snap: null, refs: null, band: null, box: null, flash: null, chain: null, chainPts: null, draft: null, numeric: null, names: null, siteGeo: null, siteData: null, lens: {}, northAt: null, attrAt: null });
const changesSaid = () => ({ title: `${drawingName() || 'New drawing'}${otherNow() ? ` · ${hist.branch(L()).name} against ${otherNow().name}` : ui.changed?.from === 'day' ? ' since yesterday' : ''}`, ...(otherNow() ? { names: [otherNow().name, hist.branch(L()).name] } : {}), when: new Date().toLocaleDateString('en-US', { day: 'numeric', month: 'long', year: 'numeric' }), levels: levelsChanged() });
const changesPicture = () => { const q = exactly(() => chg.picture({ ...changesSaid(), face: "'Inter', system-ui, sans-serif", plan: (page, v, c, k) => { draw(page, v, c.s, c.A, { ...bare({ dpr: k }), ...c.rest, northAt: [page.clientWidth - 26, page.clientHeight - 38] }); } })); paint(); return q; };

// ---------- what the Studio (src/studio/) can see and do. It has no other way in, and every edit it makes is one of these ----------
const pick = (id) => $(id).click(), one = () => { const i = selIds(); return i.length === 1 ? i[0] : null; };
const px = ([x, y]) => [view.ox + x * view.scale, view.oy + y * view.scale];
const around = (P) => { const q = P.map(px), xs = q.map((a) => a[0]), ys = q.map((a) => a[1]), x = Math.min(...xs), y = Math.min(...ys); return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }; };
// what stands on the floor and was drawn, for the card to keep off: closets and cabinets side by side, and shapes that are no roof and no floor
const drawnRound = (on) => [...(A.cases || []).filter((r) => !on.has(r.id) && !r.c.hide).flatMap((r) => caseSides(r.Q).map((P) => ({ id: r.id, P }))),
  ...Object.values(state.shapes || {}).filter((s) => !on.has(s.id) && !s.hide && !s.cut && !s.slope && !['roof', 'floor'].includes(s.as)).flatMap((s) => (shapeFoot(s)?.rings || []).slice(0, 1).filter((P) => P.length > 2).map((P) => ({ id: s.id, P })))];
const rectOf = (r) => [[r.x, r.y], [r.x + r.w, r.y], [r.x + r.w, r.y + r.h], [r.x, r.y + r.h]];
const outlineOf = (id, a = current().A, s = current().s) => { const f = a.furn.find((q) => q.f.id === id), up = !a.geo.walls.has(id) && upOf(s), g = a.geo.walls.get(id) || (up || []).map((u) => u.geo.walls.get(id)).find(Boolean), o = [...a.doors, ...(a.wins || []), ...(up || []).flatMap((u) => u.G)].find((q) => q.id === id), t = (a.stairs || []).find((q) => q.id === id), h = s.shapes?.[id]; const rf = s.roofs?.[id], cs = (a.cases || []).find((q) => q.id === id); return memberOf(s, id) ? footOfMember(s, id).flat() : h ? footOf(h).flat() : cs ? cs.Q.outline : rf ? rectOf({ x: rf.x, y: rf.y, w: rf.w, h: rf.d }) : f ? rectOf(f.draw) : g ? g.P : o ? (s.doors[id] && o.leaf ? o.P : o.P) : t ? t.outline : null; };
const flashFor = (key) => { ui.flash = key; paint(); };
const turned = (ids, d) => { const r = turnOp(ids, d); return r.op || null; };
const turnWhy = { rev: -1, id: null, by: {} };
const pointIn = (r, x, y) => { let c = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y) && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };

let soonAt = 0, soonFlat = true; const soon = (flat = false) => { if (!flat) soonFlat = false; soonAt ||= requestAnimationFrame(() => { const only = soonFlat; soonAt = 0; soonFlat = true; if (ui.in3d) { if (!only && v3d) show3(); } else paint(); if (!only) studio?.tray?.live?.(); }); };
const outs = { A: null, ids: new Set() };
const api = {
  building: () => buildingNow(), lights, soon: () => soon(), stateOf: (id) => (id === project.activeLevel ? state : levelState(id)),
  cv, ui, view, get A() { return A; }, get state() { return state; }, get now() { return current().s; }, get solved() { return A && current().A; }, get rev() { return ui.rev; }, get elev() { return elev; }, get v3d() { return v3d; }, get placing() { return placing; }, get chain() { return chain; }, get drawingNow() { return !!chain || !!ui.room || drag?.mode === 'wallDraw'; }, get project() { return project; },
  get site() { return siteSt.data; }, get called() { return project.name; }, get level() { return lv.activeLevel(project); }, get canUndo() { return (ui.lotOn && lastSite(0)) || L().head > 0 || !!lv.bornBy(project, project.activeLevel); }, get canRedo() { return (ui.lotOn && lastSite(1)) || L().head < hist.branch(L()).ops.length || !!hist.branch(L()).redo?.length; }, get steps() { return [L().head, hist.branch(L()).ops.length]; }, get versions() { return { name: hist.branch(L()).name, n: Object.keys(L().branches).length }; }, get forks() { return forks; }, get playing() { return !!playTimer; },
  see: (p) => { const e = edgesNow(), r = cv.getBoundingClientRect(), x = view.ox + p[0] * view.scale, y = view.oy + p[1] * view.scale, X0 = e.L, X1 = r.width - e.R, Y0 = e.top, Y1 = r.height - e.bot; if (x > X0 && x < X1 && y > Y0 && y < Y1) return; view.ox += (X0 + X1) / 2 - x; view.oy += (Y0 + Y1) / 2 - y; paint(); },
  changes: { get L() { return levelsChanged(); }, get here() { return changedHere(); }, get against() { const b = otherNow(); return b && { name: b.name, own: hist.branch(L()).name }; }, get unknown() { levelsChanged(); return changing.unknown; }, said: changesSaid, words: () => chg.wordsOf(changesSaid()), picture: changesPicture, file: () => `${drawingName() ? fileName('-changes') : 'stroom-changes'}.png`, count: () => { for (const id of project.levelOrder || [lv.L1]) hist.countFrom(lv.storeOf(project, id)); changing.key = ''; hist.save(project); paint(); } },
  problems: () => { const rank = (c) => (c.level === 'hard' ? 0 : c.kind === 'geometry' ? 1 : c.kind === 'note' ? 2 : 3); return A.checks.filter((c) => (c.kind !== 'code' || ui.lens.code || c.tag === 'access' || c.tag === 'clear') && (c.tag !== 'access' || ui.lens.access)).map((c, i) => [rank(c), i, c]).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((q) => q[2]); },
  wayIn: (inches) => A.wayIn(inches), light: (c) => { const k = c?.gap ? c.key : null; if (ui.lit !== k) { ui.lit = k; paint(); } },
  rooms: () => A.rooms.filter((r) => r.area >= 6 && !r.out), levels: () => lv.levelList(project).map((l) => ({ id: l.id, name: l.name, height: l.height, index: l.index, up: l.elev ? `+${ftIn(l.elev)}` : '0', twin: lv.twinsOf(project, l.id).length > 1 && l.id !== project.activeLevel && lv.sourceOf(project, l.id) === lv.sourceOf(project, project.activeLevel) })),
  lot: () => (ui.lotOn && ui.siteGeo?.lot ? { ...ui.siteGeo.lot, build: ui.siteGeo.build, set: ui.setback, inches: ui.setback?.inches ?? ui.setbackLast ?? 60, others: ui.siteGeo.others.length, adding: ui.addLot || null } : null), addLot, dropLot, addingLot: (on) => { if (ui.setback) setbackMode(false); ui.addLot = on || null; if (on) { ui.near = false; fitSite(true); } renderAll(); }, addLotOnMap: () => openMap((pick) => addLot(pick.kind === 'parcel' ? pick.id : `${pick.lat.toFixed(6)}, ${pick.lon.toFixed(6)}`, pick.src || null)), setbackMode, setbackBy, clearSetbacks: () => siteOp({ t: 'setbacks', lot: siteSt.data.lot.id, d: null, label: 'Took all setbacks off' }), fitLot: () => { fitSite(); paint(); },
  pickLot: () => { setTool('select'); selectIds([]); ui.roomPt = null; lotPicked(true); renderAll(); },
  undo: backOne, redo: doRedo, underWay, get reach() { return reach(); }, disarm, toggle3D, showElevation, setTool, arm, run, commit, dry, previewOp, drop: () => { preview = null; paint(); renderTop(); },
  // what the checks would say after an op, without making it: for the suggestions the card offers
  after: (op) => { const h = gated(stamp(op)); return h.error ? A : analyze(h.s, aopts(h.s)); }, paint, renderAll, toast, nearLot: () => { ui.near = true; }, fit: () => { ui.near = !ui.near; fit();      // asked again, it goes between your lot and all of them
    if (ui.in3d) { v3d?.resize(); v3d?.frame(shapes.spread()); } paint(); }, settled: () => { ui.rounds = roundHandles(); paint(); },
  // all of the plan is in the window, at about the size it would be shown at: nobody zoomed in on a part of it, or far out
  whole: (inset, v = view) => { const B = planBox(); if (!B) return false; const x0 = v.ox + B[0] * v.scale, x1 = v.ox + B[2] * v.scale, y0 = v.oy + B[1] * v.scale, y1 = v.oy + B[3] * v.scale, k = v.scale / api.fitted(inset).scale; return x0 > -2 && y0 > -2 && x1 < cv.clientWidth + 2 && y1 < cv.clientHeight + 2 && k > 0.55 && k < 1.6; },
  clear: ({ L, R, top, bot }) => { const B = planBox(); return !B || (view.ox + B[0] * view.scale > L - 2 && view.oy + B[1] * view.scale > top - 2 && view.ox + B[2] * view.scale < cv.clientWidth - R + 2 && view.oy + B[3] * view.scale < cv.clientHeight - bot + 2); },      // nothing of it lies under what stands at the edges
  fitted: (inset) => { const was = { ...view }; edgeWith = inset; fit(); const to = { scale: view.scale, ox: view.ox, oy: view.oy }; edgeWith = null; Object.assign(view, was); return to; },
  // a dormer: the wall of the side that is picked, else its front
  setBeside, get beside() { return ui.beside || ''; },
  facing: () => { const up = state.shapes?.[one()]; if (standsOn(up)) return shapes.wallOf?.() || up.slope.on[0]; const w = state.walls[one()], o = state.wins[one()] || state.doors[one()], ok = (x) => x && !x.kind; return ok(w) ? w.id : o && ok(state.walls[o.wall]) ? o.id : Object.values(floorOf(state).walls).filter(ok).map((x) => [pathLength(centerline(x)), x.id]).sort((a, b) => b[0] - a[0])[0]?.[1] || null; },
  floorsAll, caseSet, caseFit, caseSide, caseText, caseLook, caseKindTo: (c, k) => caseKind(c, k), addRoof, roofSet, roofText: (id) => roofText(id), wallLook, levelLook, materials: () => mt.list(), get pieces() { return piecesIn(project.pieces); }, pieceStep: (id, set, label, shelf) => pieceStep(project.pieces, id, set, label, shelf), newMaterial, matSet, openMaterials, paintMenu, paintName, shapeLook, shapeFace, shapeFaces,
  sizeAll, brush: (set) => { ui.brush = { on: false, ft: 20, near: 'touch', mix: [], ...(ui.brush || {}), ...(set || {}) }; if (set) { if (set.ft) brushSize(ui.brush.ft); preview = null; ui.hover = null; paint(); } return ui.brush; }, ids: selIds, entity, select: selectIds, held: (k) => { const id = one(); return id && PICKS[k](id) ? id : null; }, flag: toggleFlag, builtIn, showAll, hidden: () => [...Object.values(state.furn), ...Object.values(state.doors), ...Object.values(state.shapes || {}), ...Object.values(state.columns || {}), ...Object.values(state.beams || {}), ...Object.values(state.roofs || {}), ...Object.values(state.cases || {})].some((x) => x.hide), del: delSelected, spin: rotateSelected, group: (on) => (on ? groupSel() : ungroupSel()), furnSize, wallKind, connected: connectedWalls, resize: resizeOpening,
  offset: () => { const id = one(); if (!state.walls[id]) return; ui.numPrompt = 'Offset'; ui.numeric = ''; ui.numAt = midOf(A.geo.walls.get(id)); paint(); studio.sync(); },
  chainAgain: () => { renderDraw(); if (chain && lastMove) chainPreview(lastMove); paint(); }, hand: () => { preview = null; tryingIn = ''; cv.style.cursor = cursorFor(); paint(); }, turnOp: turned,
  // would the piece fit at this angle? The whole floor is checked once for each quarter, and kept until something changes
  turnBad: (id, v) => { if (ui.slow > 40) return false; const m = turnWhy; if (m.rev !== ui.rev || m.id !== id) Object.assign(m, { rev: ui.rev, id, by: {} }); const f = state.furn[id], q = (((Math.round(v / 90) % 4) + 4) % 4); if (!f || q === f.rot) return false; if (m.by[q] === undefined) { const op = turned([id], (q - f.rot) * 90), h = op && gated(stamp(op)), old = new Set(A.checks.map((c) => c.key)), c = h && (h.error || analyze(h.s, aopts(h.s)).checks.find((x) => x.level === 'hard' && x.furn === id && !old.has(x.key))); m.by[q] = c ? 'does not fit' : false; } return m.by[q]; },
  axes: () => ax.axesPref(project), chooseMode, setAxes, pickAxes: (k) => { ui.axesPick = !k || ui.axesPick === k ? null : k; ui.axesPts = null; ui.axesHover = null; if (k) setTool('select'); paint(); },
  wallGaps: (id) => { const P = centerline(state.walls[id]), near = (a, b, n = 6) => Math.min(...Array.from({ length: n + 1 }, (_, i) => closest(P, [a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n]).d)); return A.furn.map((f) => { const R = rectOf(f.draw); return { name: names[f.f.sym] || f.def.name, d: Math.min(...R.map((a, i) => near(a, R[(i + 1) % 4]))) * CELL_IN }; }); },
  bestWay: (o) => bestWay(state, o),
  // a garage door on its way: how far open it is looked at, and what it meets. No op: the drawing does not change
  doorOpen: openOf, doorWay: (id) => { const g = A.doors.find((q) => q.id === id); return g?.up && g.valid ? meets(state, A, g) : null; },
  openDoor: (id, t) => { setOpen(id, t); if (ui.in3d && v3d) v3d.doors(); else paint(); },
  openOp: (id, k, v) => { const door = !!state.doors[id], o = state.doors[id] || state.wins[id]; if (k !== 'width') { if (door) return k === 'head' && v >= 60 ? { t: 'setDoor', id, set: { head: v }, label: `${o.up ? 'Garage door' : 'Door'} height ${fmtIn(v)}` } : null; const n = { sill: o.sill, head: o.head, [k]: v }; if (n.head - n.sill < 6) return null; return { t: 'setWin', id, set: { [k]: v, ...(o.shape?.rise > n.head - n.sill ? { shape: { ...o.shape, rise: n.head - n.sill } } : {}) }, label: `Changed a ${k}` }; } const w = v / CELL_IN, pl = placeOn(state, o.wall, o.s + o.width / 2, w, { skip: id, tol: 0, free: true }); return pl && { t: door ? 'setDoor' : 'setWin', id, set: { width: w, s: pl.s, ...(o.shape?.rise ? { shape: { ...o.shape, rise: Math.min(o.head - o.sill, (o.shape.rise * w) / o.width) } } : {}) }, label: `${door ? 'Door' : 'Opening'} width ${fmtIn(v)}` }; },
  headMost: (o) => headMost(o), footAt: (id) => footAt(state, id),
  openBad: (id, v) => { const o = state.doors[id] || state.wins[id]; return o && !placeOn(state, o.wall, o.s + o.width / 2, v / CELL_IN, { skip: id, tol: 0, free: true }) ? 'does not fit on this wall' : false; },
  turns: (k) => (k === 'U' && turnsFor(curHeight()) > 1 ? { turns: turnsFor(curHeight()) } : {}), rise: curHeight, above: () => { const L = lv.levelList(project); return L[L.findIndex((l) => l.id === project.activeLevel) + 1]?.name || null; }, stairPlan: (q, set) => { const own = q && (q.build || q.runs?.some((r) => r.line)) && current().A.stairs?.find((x) => x.id === q.id), pl = own || stairPlan({ ...stairDefaults(), ...(ui.stairLast || {}), turns: turnsFor(curHeight()), x: 0, y: 0, a: 0, ...(q || {}), id: 'section', ...set }, curHeight(), curOver()); return { risers: pl.n, R: pl.R }; }, stairText: (id) => { const pl = (current().A.stairs || []).find((x) => x.id === id); return pl ? `${pl.n} steps, ${Math.round(pl.R * 100) / 100}″ up${pl.shape === 'runs' ? `, ${pl.flights.length} run${pl.flights.length > 1 ? 's' : ''}` : ''}` : ''; }, liftText: (q) => liftSummary(q), escPlan: (q) => escPlan({ x: 0, y: 0, a: 0, ...q, id: 'section' }, curHeight(), curOver()), escText: (id) => { const pl = (current().A.stairs || []).find((x) => x.id === id); return pl ? escSummary(pl, fmtIn) : ''; },
  // a lift as it stands in this building: how far it travels and where it stops, for its section in the tray
  liftPlan: (q) => { const me = { x: 0, y: 0, a: 0, ...q, id: 'section' }, L = stack.levels; return liftsOf(L.map((l, i) => ({ id: l.id, elev: l.elev, height: l.height, slab: l.slab, state: { stairs: i === stack.cur ? { section: me } : {} } })))[0].pl; },
  lens: (set) => { if (Object.entries(set).every(([k, v]) => !!ui.lens[k] === !!v)) return; for (const [k, v] of Object.entries(set)) { ui.lens[k] = v; document.querySelector(`[data-lens="${k}"]`)?.classList.toggle('on', v); } recompute({ keepForks: !('code' in set) }); }, keepCode: () => { localStorage.setItem('stroom-code', ui.lens.code ? 'on' : 'off'); localStorage.setItem('stroom-garden', ui.lens.garden ? 'on' : 'off'); }, sunMoved: () => { A = analyze(state, aopts()); paint(); },
  reached: (inches) => { const n = A.navAt(inches), R = A.rooms.filter((r) => !r.out && r.area >= 6 && !r.open && r.tag !== 'Shaft'); if (!n || !n.order.length) return null; const on = new Set(), in_ = new Map(); for (let c = 0; c < n.cover.length; c++) if (n.cover[c]) in_.set(A.roomOf[c], (in_.get(A.roomOf[c]) || 0) + 1);
    // to stand in the door is not to be in the room: the middle of the body is, or half of a small room's floor is under it. A closet with no place in it to stand at all is used from its door
    const midst = (q, P, set) => { const k = q.k >> 1, odd = q.k & 1; for (const p of P) { const c = (((p / q.PW) | 0) + k) * A.W + (p % q.PW) + k, r = A.roomOf[c]; if (odd || (A.roomOf[c - 1] === r && A.roomOf[c - A.W] === r)) set.add(r); } return set; }; midst(n, n.order, on);
    const left = R.filter((r) => !on.has(r.id) && in_.get(r.id)); if (left.length) { const b = A.navAt(RULES.body.value), P = []; b?.ok.forEach((v, p) => { if (v) P.push(p); }); const stand = b ? midst(b, P, new Set()) : on; for (const r of left) if (in_.get(r.id) >= r.cells.length / 2 || !stand.has(r.id)) on.add(r.id); }
    const miss = R.filter((r) => !on.has(r.id)).map((r) => r.name); return { n: R.length - miss.length, of: R.length, miss }; },
  goTo: (c) => { if (c.elsewhere && c.elsewhere !== project.activeLevel) { switchLevel(c.elsewhere); return; } const id = c.furn || c.stair || c.shape || c.win || c.member || c.opening; if (id && entity(id)) selectIds([id]); else selectIds([]); const at = c.at && px([c.at.x, c.at.y]), E = edges(); if (at && (at[0] < E.L || at[1] < E.top || at[0] > cv.clientWidth - E.R || at[1] > cv.clientHeight - E.bot)) { view.ox += (E.L + cv.clientWidth - E.R) / 2 - at[0]; view.oy += (E.top + cv.clientHeight - E.bot) / 2 - at[1]; } flashFor(c.key); clearTimeout(api.fl); api.fl = setTimeout(() => flashFor(null), 1600); }, flash: (k) => { if (ui.flash !== k) { clearTimeout(api.fl); flashFor(k); } },
  footprint: () => (stack?.levels?.[0]?.fp?.length ? stack.levels[0].fp : A?.geo ? lv.footprint(A.geo) : []),      // the ground floor's outline, plan squares
  // one bay, repeated over the walls picked, and up (bay.js)
  bays: (id) => baysOf(state, id), bayGuess: (id) => guess(state, id), bay: (ids, wide, up = 0) => { const q = bayOps(state, ids, wide, (id) => outSideOf(id)); if (q.say && !(q.say === 'It is so already' && up)) { toast(q.say); return false; } if (q.ops && !commit({ t: 'batch', ops: q.ops, label: `One bay, ${q.n.join(' and ')} times across` })) return false; if (up > 0) repeatFloor(up, true); else toast(`${q.n.join(' and ')} bays. Change one opening and all of them change${q.left.length ? `. ${q.left.length > 1 ? `${q.left.length} walls have` : 'One wall has'} openings of ${q.left.length > 1 ? 'their' : 'its'} own and ${q.left.length > 1 ? 'were' : 'was'} left` : ''}`); return true; },
  outSide: (id) => outSideOf(id),
  // a door set back in its wall: how far it stands, the step that sets it, the door under the pointer in 3D, and where it is there (inches)
  setIn: (id) => { const d = state.doors[id]; return d ? setInOf(state, id, outSideOf(d.wall, d.s + d.width / 2)) : null; }, setInOp: (id, i) => { const d = state.doors[id]; return setInOp(state, id, i, outSideOf(d.wall, d.s + d.width / 2)); },
  door3: (id) => { const s = preview?.s || state, d = s.doors[id], w = d && s.walls[d.wall]; if (!w || isCurved(w)) return null; const F = frame(w), a = F.at(d.s), out = outSideOf(d.wall, state.doors[id].s + state.doors[id].width / 2) || 1, n = [a.n[0] * out, a.n[1] * out, 0], T = wallT(w) * CELL_IN, q = setInOf(s, id, out), k = T / 2 - (q ? q.inches : T / 2), W = d.width * CELL_IN, H = d.head ?? 80; return { o: [a.p[0] * CELL_IN + n[0] * k, a.p[1] * CELL_IN + n[1] * k, 0], u: [a.t[0], a.t[1], 0], v: [0, 0, 1], n, W, H, T, mid: [a.p[0] * CELL_IN + n[0] * k + (a.t[0] * W) / 2, a.p[1] * CELL_IN + n[1] * k + (a.t[1] * W) / 2, H / 2] }; },
  doorAt3(x, y) { let best = null; const r = v3d.ray(x, y), far = (p) => (p[0] - r.o[0]) * r.d[0] + (p[1] - r.o[1]) * r.d[1] + (p[2] - r.o[2]) * r.d[2]; for (const id of Object.keys(state.doors)) { const D = this.door3(id), q = D && v3d.onPlane(x, y, D); if (!q || q[0] < 0 || q[0] > D.W || q[1] < 0 || q[1] > D.H) continue; const t = far([0, 1, 2].map((k) => D.o[k] + D.u[k] * q[0] + D.v[k] * q[1])); if (t > 0 && (!best || t < best.t)) best = { id, t, T: D.T }; } if (!best) return null; const h = v3d.pick(x, y); return h && h.kind !== 'ground' && far(h.point) < best.t - best.T - 4 ? null : best.id; },
  infill: (id, set, label) => { const w = state.walls[id], gl = { ...(w.glass || {}), ...set }; if (gl.front && !gl.side) gl.side = outSideOf(id) || 1; for (const k of Object.keys(gl)) if (gl[k] == null) delete gl[k]; commit({ t: 'editWall', id, set: { glass: gl }, carry: false, label }); },
  layHouse, hoodKind: (id) => hoodKind(state, id), hood: (id, kind, more) => { const d = state.doors[id], w = state.walls[d.wall], F = frame(w), side = outSideOf(w.id, d.s + d.width / 2); if (!side) return toast('This door does not lead outside'); if (F.arc || F.spline) return toast('A roof over a door needs a straight wall'); const n = Date.now().toString(36); commit({ t: 'batch', ops: hoodOps(state, id, kind, side, (p) => `hood${n}${p}`, more), label: kind ? `${HOODS[kind]} over a door` : 'Took the roof over a door away' }); }, section: (o) => { if (!v3d || !ui.in3d) return; if (o && !ui.whole) { ui.whole = true; $('bWhole').classList.add('on'); renderAll(); } if (o && ui.cut) { ui.cut = false; $('bCut').classList.remove('on'); renderAll(); } return v3d.section(o && { ...o, base: baseCut, ground: levelOfGround(state) / 12, clear: studio?.inset() }); }, model3d: async () => { if (!v3d) return; const q = exactly(() => { renderAll(); return v3d.model(project.name || 'Stroom'); }), f = `${project.name ? fileName('-3d') : 'stroom-3d'}.glb`; give(q, f); toast(`Saved ${f}, at its true size: open it in Blender or Rhino`); }, sectionPdf: async (i) => { const q = v3d?.sectioned() && exactly(() => { renderAll(); return sectionPage(v3d, SECTION_SCALES[i], { name: project.name || 'New drawing', north: state?.site?.north || 0 }); }); if (!q) return toast('Turn Section on first'); if (q.say) return toast(q.say); const f = `${project.name ? fileName('-section') : 'stroom-section'}-${q.way}.pdf`; give(await pdfOf([q], `${project.name || 'New drawing'} · ${q.title}`), f); toast(`Saved ${f}: ${SECTION_SCALES[i][2]} in to the foot, on ${q.w} × ${q.h} in. Print it at 100%`); }, see3: (k) => { if (k !== 'whole' && v3d?.sectioned()) v3d.section(null); if (k === 'inside') standIn(!v3d?.standing()); else pick({ whole: 'bWhole', cut: 'bCut', apart: 'bExp' }[k]); studio.sync(); }, applyStyle, styleKey: () => SS.style, styleName: () => ui.look.label, syncStyle, shot: () => pick('bShot'), print: printSheet, planPdf, film: film3, filmed: () => filmed().length, ifc: () => pick('bIfc'), sheet: () => pick('bSheet'), openFile: () => pick('bImport'), exportProject, newDrawing, rename, kept: () => versionsBar(true), drawingName, density: () => pick('bLab'), densityName: () => DENSITIES[ui.density || 'auto'],
  stepTo: (n) => { stopPlay(); L().head = n; preview = null; recompute(); }, stepName: () => { const b = hist.branch(L()), n = L().head; return n > 0 ? describeOp(b.ops[n - 1], names) : state.shell.open ? 'Empty lot' : 'Empty shell'; }, stepWhen: () => { const n = L().head; return n > 0 ? hist.whenOf(hist.branch(L()).ops[n - 1]) || 'Time not known' : ''; }, play: () => pick('play'), fork: doFork,
  roofOpen: () => !!stack?.sky?.length, switchLevel, addLevel: addLevelAbove, projectBody: () => projectBody($('projAll')), findSite, openMap,
  empty: () => state.shell.open && !siteSt.data && !hist.branch(L()).ops.length && project.activeLevel === lv.L1, busy: () => !!(placing || frames.busy() || shapes.busy() || drag || chain || ui.room || ui.stairDraft || ui.caseDraft || ui.numeric != null || ui.sitePick || ui.siteMove || ui.setback || ui.addLot || ui.axesPick || asking), typed: () => !!numericTarget() || ui.numeric != null,
  // where the card may stand: the thing itself, what belongs to it, and what lies round it, in pixels
  box: () => { if (ui.in3d || elev) return null; const ids = selIds(); if (!ids.length) { if (!ui.roomPt) return ui.lotOn && ui.siteGeo?.lot ? around(clearOfSizes(ui.siteGeo.others.length && !ui.setback && !ui.near ? [ui.siteGeo.lot, ...ui.siteGeo.others].flatMap((l) => l.P) : ui.siteGeo.lot.P)) : null; const [x, y] = px(ui.roomPt); return bathBox() || { x: x - 44, y: y - 16, w: 88, h: 32 }; } const P = ids.flatMap((id) => outlineOf(id) || []); return P.length ? around(P) : null; },
  sizing: (on) => { ui.sizing = on; if (!on) ui.rounds = roundHandles(); paint(); },
  // the middle of what is picked, as it is shown now, for a size typed beside it
  spotOf: () => { const P = selIds().flatMap((id) => outlineOf(id) || []); if (!P.length) return null; if (!ui.in3d) return around(P); const at = v3d?.toClient, z = (state.clearH ?? 96) / 2; if (!at) return null; const Q = P.map((p) => at([p[0] * CELL_IN, p[1] * CELL_IN, z])).filter((q) => q[0] > -9e4); if (!Q.length) return null; const X = Q.map((q) => q[0]), Y = Q.map((q) => q[1]), x = Math.min(...X), y = Math.min(...Y); return { x, y, w: Math.max(...X) - x, h: Math.max(...Y) - y }; },
  nameOf: (id) => { const f = state.furn[id]; return f ? names[f.sym] || f.name || CATALOG[f.type]?.name : null; }, outside: () => { if (outs.A !== A) { outs.A = A; outs.ids = new Set(A ? lv.outsideWalls(state, A) : []); } return outs.ids; },
  dragging: () => !!(drag && drag.moved && drag.mode !== 'pan') || !!placing || !!shapes.drag?.live,
  // for columns and beams (frametool.js)
  sim: simApi, holdUp: (id, op) => { if (id !== project.activeLevel) switchLevel(id); return commit(op); }, get frames() { return frames; }, rid2: (k) => rid(k), playing_: (p) => { ui.play = p; soon(); }, firstOut, work: (times = 1) => workAll(frameLevels(), times, risesOf())[curLevel()], air_: () => placeOf(frameLevels(), risesOf()), pushed, place_: (set, label) => { if (project.levelOrder?.length && project.activeLevel !== lv.L1) { toast('Snow, wind and earthquake belong to the whole building: set them on Level 1'); return false; } const loads = { ...(state.site?.loads || {}), ...set }; for (const k of Object.keys(loads)) if (loads[k] == null) delete loads[k]; commit({ t: 'setSite', set: { loads }, label }); return true; }, wallHelp: (q, all = false) => wallHelp(state, q, { all, above: aboveWork(true), air: placeOf(frameLevels(), risesOf()), id: () => rid('co'), apply: (s, op) => { const c = cloneState(s); c.clearH = s.clearH; applyOp(c, stamp(op)); return c; } }), offerLintel: (o) => offerLintel(state, o, { above: aboveWork(true), air: placeOf(frameLevels(), risesOf()) }), lintelFor: (o) => lintelFor(state, o), needs: (o) => (o ? needLintel(state).find((n) => n.o === o) || null : needLintel(state)), above_: () => aboveWork(true),
  playSays: () => { const f = firstOut(), t = ui.play.times, L = frameLevels(), wall = wallsOver(workAll(L, t, risesOf())[curLevel()] || { under: new Map() })[0], more = wall ? `. The wall under ${whoRests(state, wall)} is at ${pct(wall.worst.use)} of its limit: walls are not in this count` : '', lvl = f && stack?.levels?.length > 1 && f.level !== curLevel() ? ` (${lv.levelList(project)[f.level]?.name})` : ''; if (!L.some(hasFrame)) return ['Nothing to load yet: draw a beam']; if (!f) return [`No part reaches its limit at up to 40 times the load Stroom counts. Sag is drawn ${SAG} times larger${more}`]; const n = memberName(L[f.level], f.id) + lvl, how = CHECK[f.k].toLowerCase(), at = f.times === 0 ? 'under its own weight and the floor alone' : `at ${f.times.toFixed(2)} times the load of people and furniture`; return t >= f.times - 1e-9 ? [`${n} reaches its limit first: ${how}, ${at}. Sag is drawn ${SAG} times larger${more}`, true] : [`${n} would be the first to reach its limit, ${at}. Sag is drawn ${SAG} times larger${more}`]; },
  // for the shape tool (shapetool.js)
  get shapes() { return shapes; }, get ground() { return ground; }, get space() { return spaceDown; }, rid: () => rid('sh'), moving: () => !!(drag && drag.moved && drag.mode !== 'shape'), snap: (p, from, scale) => snapPoint(p, from, { scale }), why: (op) => shapeTrouble(state, op, solidFor), under: (e) => pickAll(toCell(e)), wallPath: (id) => centerline(state.walls[id]),
  // an edit tried in the plan and in 3D at once, drawn once a frame. Only shapes change, so the rooms and the checks are left for when it is kept. Gives the reason if it cannot be
  tryOp: (op) => { op = whole(op); const no = whole.no || shapeTrouble(state, op, solidFor); if (no) return no; const s = cloneState(state); applyOp(s, stamp(op)); preview = { s, A }; soon(); return null; }, drop3: () => { if (!preview) return; preview = null; soon(); }, paintSoon: () => soon(true),
  // the same for a stair (stairpull.js): only its own plan is worked out again. Gives that plan
  over: curOver, aboveRings: () => aopts().aboveRings, planFor: (st) => { const L = lv.levelList(project), up = L[L.findIndex((l) => l.id === project.activeLevel) + 1]; return planned(st, curHeight(), curOver(), up ? levelState(up.id) : null); }, tryStair: (op) => { const s = cloneState(state); applyOp(s, stamp(op)); const pl = api.planFor(s.stairs[op.id]); preview = { s, A: { ...A, stairs: A.stairs.map((x) => (x.id === op.id ? pl : x)) } }; soon(); return pl; },
  stairSet: (q, k, v) => { const pl = q.shape === 'runs' && (A.stairs || []).find((x) => x.id === q.id); return k === 'tread' && pl ? treadSet(q, pl, v) : k === 'width' && pl ? widthSet(q, v) : { [k]: v }; }, snapOn: (p, from, o) => snapPoint(p, from, o), paintNow: () => paint(), trayStair: () => studio?.tray?.say?.(), get pull() { return pull; },
  // where a roof goes: on top of the walls of this level. rings: what they stand round, or their own outline where they stand round nothing
  roofSeat: () => { const L = Object.values(floorOf(state).walls).filter((w) => w.kind !== 'guard').map((w) => topOf(state, w)).filter(Number.isFinite); return { z: L.length ? Math.max(...L) : curHeight() }; }, roofRings: (free = false) => { const over = free ? drawnOver(state) : [], L = A?.geo ? wallOutlines(over.length ? { ...state, [ABOVE]: [...(state[ABOVE] || []), ...over] } : state, A.geo) : []; return L.length || over.length || lidded() ? L : (A?.geo ? lv.footprint(A.geo) : []).filter((r) => r.length > 2).map((r) => ({ ring: straight(r).map(([x, y]) => [x * CELL_IN, y * CELL_IN]) })); }, wallsUnder: (P) => (A?.geo ? under(wallOutlines(state, A.geo), P) : null), onSlab: (P, F) => { const c = middleOf(P), x = (F.o[0] + F.u[0] * c[0] + F.v[0] * c[1]) / CELL_IN, y = (F.o[1] + F.u[1] * c[0] + F.v[1] * c[1]) / CELL_IN; return Math.abs(F.o[2]) < 1 && !!A?.geo && lv.footprint(A.geo).some((r) => pointIn(r, x, y)); },
  heights: (skip) => { const L = [[state.clearH, 'the top of the walls'], [curHeight(), 'the top of this storey']].filter(([z]) => z > 0); for (const sh of Object.values(state.shapes || {})) if (sh.id !== skip && !sh.hide && !sh.cut) { const f = shapeFoot(sh), n = sh.name || wordOf(sh); L.push([f.z1, `the top of the ${n}`], [f.z0, `the foot of the ${n}`]); } for (const w of Object.values(floorOf(state).walls)) if (w.height) L.push([w.height, 'the top of a wall']); return L; }, gridFit: (g) => fitGrid(state, g, { above: aboveWork(true), air: placeOf(frameLevels(), risesOf()), lowest: curLevel() === 0 }, inMat), gridFull: (g) => fullest(state, g, workAll(frameLevels(), 1, risesOf())[curLevel()]), floorRings: () => (A?.geo ? lv.footprint(A.geo) : []), levelName_: (id) => lv.levelList(project).find((l) => l.id === id)?.name || 'the level below', openFrame: () => studio?.use('frame', true), openShape: () => studio?.use(isRoof(shapes.sh) ? 'roof' : 'shape', true), stamp: () => `${ui.rev}|${ui.selSet.size}|${ui.roomPt}`,
  own: (b) => { const g = ui.grip && px(ui.grip.at); return [{ x: b.x - 5, y: b.y - 5, w: b.w + 10, h: b.h + 10 }, ...(g ? [{ x: g[0] - 12, y: g[1] - 12, w: 24, h: 24 }] : []), ...(ui.texts || []).filter((t) => t.kind === 'dim').map((t) => ({ x: t.box[0] + view.ox, y: t.box[1] + view.oy, w: t.box[2] - t.box[0], h: t.box[3] - t.box[1] }))]; },
  near: (b, w, h) => { const on = new Set(selIds()); return seatRound({ view, px, sel: null, pieces: A.furn.filter((f) => !on.has(f.f.id) && !f.f.hide).map((f) => ({ id: f.f.id, r: f.draw })).concat(drawnRound(on)), corners: (p) => p.P || rectOf(p.r), names: (ui.texts || []).filter((t) => t.kind === 'room' && !t.off).map(({ box: [x0, y0, x1, y1] }) => [x0 / view.scale, y0 / view.scale, x1 / view.scale, y1 / view.scale]), lined_: () => [...A.geo.walls.entries()].filter(([id]) => !on.has(id)).map(([, g]) => ({ P: g.P, t: g.t })) }, null, b, w, h); },
};

// ---------- misc ----------
function toast(t) { if (trying) { trying.say ||= said(t); return; } t = said(t); const as = asTyped(); if (as && !/was read as/.test(t)) t = `${t}${/[.!?]$/.test(t) ? '' : '.'}${as}`; if (studio) return studio.say(t); const el = $('toast'); el.textContent = t; el.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('show'), 2600); }
function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
function ftIn(inches) { const f = Math.floor(inches / 12), i = inches % 12; return i ? `${f}′-${i}″` : `${f}′`; }
// to the nearest quarter inch: 2′-7½″
function ftInFrac(inches) {
  const q = Math.round(inches * 4) / 4, f = Math.floor(q / 12 + 1e-9), r = q - f * 12, whole = Math.floor(r + 1e-9), fr = { 0: '', 0.25: '¼', 0.5: '½', 0.75: '¾' }[Math.round((r - whole) * 4) / 4] ?? '';
  return f ? (whole || fr ? `${f}′-${whole || ''}${fr}″`.replace('-″', '') : `${f}′`) : `${whole}${fr}″`;
}

// the lens bar sits centred at the top; when it would run into the logo or the status bar it drops below them
function placeLenses() {
  const b = document.body; b.classList.remove('lensDown');
  const r = (q) => document.querySelector(q).getBoundingClientRect(), tc = r('.tc');
  if (tc.left < r('.tl').right + 12 || tc.right > r('.tr').left - 12) b.classList.add('lensDown');
  b.style.setProperty('--tcb', Math.round(r('.tc').bottom + 10) + 'px');   // what sits below the lenses starts under them
}
window.addEventListener('resize', () => { placeLenses(); fit(); renderAll(); v3d?.resize(); });
placeLenses(); new ResizeObserver(placeLenses).observe(document.querySelector('.tr'));

import('./lift3d.js').then((m) => { ui.pieceBodies = m.bodiesOf; }, () => {});      // the flat view of a wall shows what stands against it
import('./view3d.js').then((m) => { create3DLazy = () => m.create3D($('view3d'), SS); const wanted = soon3D === 'wanted'; soon3D = null; if (wanted && !ui.in3d && !elev) { if (studio) studio.go('axon'); else toggle3D(); } else if (elev && ui.beside === '3d') setBeside('3d'); }).catch(() => { create3DLazy = () => null; soon3D = null; });

catalog = catalogPanel(arm);
try { ui.project = localStorage.getItem('stroom-project') === 'open'; } catch (e) { /* closed */ }
$('bProj').onclick = () => { setProject(true); $('inspX').focus(); };
$('inspX').onclick = closeInsp; $('bHelp').onclick = () => toggleHelp();
$('inspTips').onclick = () => { const on = $('insp').classList.toggle('tips'); $('inspTips').setAttribute('aria-pressed', on); };
// the history bar ends where the render bar begins, however wide that is
new ResizeObserver(() => document.documentElement.style.setProperty('--rb', $('rbar').offsetWidth + 'px')).observe($('rbar'));
// the measured heights of the lot (landheights.js): fetched once, then kept in the drawing
let fetching = false;
async function realHeights() {
  const S = ui.siteGeo, d = siteSt.data; if (!S?.T || !d) return toast('Find your lot by its address first: Menu, Site. Its real heights come after that'); if (fetching) return; fetching = true; toast('Asking the US Geological Survey how high the ground lies');
  const from = project.activeLevel, key = S.key; try {
    const H = houseOf(state), a = await fetchHeights(d.origin, reachOf(S, H.rings)); if (project.activeLevel !== from || !ui.siteGeo || ui.siteGeo.key !== key) return toast('The drawing changed meanwhile. Ask for the heights again');
    const had = Object.values(state.shapes || {}).filter((sh) => sh.ground?.is === 'real').map((sh) => sh.id), id = rid('g'), op = realGround(id, a, ui.siteGeo, H.rings.length ? middleOfHouse(H.rings) : [state.shell.w / 2, state.shell.h / 2]); commit(had.length ? { t: 'batch', ops: [...had.map((q) => ({ t: 'delShape', id: q })), op], label: op.label } : op); selectIds([id]);
    const L = landOf(state), { lo, hi } = contoursOf(L.form, L.earth.all); toast(`Real heights are in: the ground on your lot lies ${signed(Math.round(lo))} to ${signed(Math.round(hi))} from the floor`);
  } catch (e) { toast(e.message); } finally { fetching = false; }
}
ground = new GroundTool({ real: realHeights, get state() { return () => state; }, rid: () => rid('g'), px: () => 1 / view.scale, ftIn: (i) => fmtIn(Math.round(i)), toast, ready: () => { if (elev) elev.close(); if (ui.in3d) toggle3D(); cancelDrag(); const k = ground?.is; if (ui.tool !== 'select') setTool('select'); disarm(); selectIds([]); if (ground) ground.is = k; if (stack && stack.cur > 0) { const g = stack.levels[0]; switchLevel(g.id); return `The yard is on ${g.name}, so you are there now. `; } return ''; },
  preview: (op) => { previewOp(op); return preview.s; }, clear: (soft) => { if (preview) { preview = null; } ui.hover = null; ui.landOn = null; if (!soft) cv.style.cursor = ground?.is ? 'crosshair' : 'default'; paint(); renderTop(); }, tip: (p, t, o) => { ui.hover = { x: p.x, y: p.y, text: t }; ui.landOn = o.no ? o.ids || null : null; cv.style.cursor = o.no && !o.ids ? 'crosshair' : 'copy'; paint(); }, commit: (op, id) => { commit(op); if (entity(id)) selectIds([id]); }, changed: () => studio?.lib?.lay?.() });
frames = new FrameTool(api, () => { if (studio?.trayK === 'frame') studio.tray.sync(); });
shapes = new (withOffset(RoofTool))(api, () => { if (studio?.trayK === 'shape' || studio?.trayK === 'roof') studio.tray.sync(); }); document.body.append(shapes.chip);
pull = new StairPull(api, { look: stairLook, need: stairNeed, left: runsLeft, draft: (runs) => draftStair(runs), starts: nextStarts });
if (STUDIO) studio = new Studio(api);
renderLevels();
recompute(); fit(); paint();
// the start card: find the site first
{
  const go = () => { const v = $('startQ').value.trim(); if (v) findSite(v); };
  $('startGo').onclick = go;
  $('startMap').onclick = () => openMap();
  $('bAxes').onclick = () => toggleAxesPanel();
  $('startQ').onkeydown = (e) => { if (e.key === 'Enter') go(); e.stopPropagation(); };
}
// the foundation where a section cuts it (takeoffslab.js), with the sizes typed on the Foundation sheet; counted again when the building or a size changes, read again when the cut moves. null: hidden, or no closed outline yet
let baseIs = null;
function baseCut(o) {
  if (!(read('cutBase', true) && stack?.levels?.length)) return null; const P = read('takeoff', {}) || {}, typed = Object.fromEntries(['slab', 'wide', 'deep', 'apart'].filter((k) => P[`eng-${k}`]).map((k) => [k, P[`eng-${k}`]])), L = stack.levels, S = L.map((l, i) => (i === stack.cur ? state : levelState(l.id))), key = JSON.stringify([typed, stack.cur, L.map((l) => [l.id, l.elev, l.height, l.over, l.slab]), stack.slabs?.[0]]);
  if (!(baseIs?.key === key && baseIs.S.length === S.length && S.every((s, i) => s === baseIs.S[i]))) baseIs = { key, S, D: foundation(buildingNow(), { typed }), cuts: new Map() }; const D = baseIs.D; if (!D) return null;
  const side = !!o.n[0], k = `${side}|${o.at}`; let F = baseIs.cuts.get(k); if (!F) { const M = D.cases[1], n = Object.keys(typed).length, z = `${M.slab} in slab, beams ${M.wide} × ${M.deep} in`; if (baseIs.cuts.size > 60) baseIs.cuts.clear(); baseIs.cuts.set(k, (F = { runs: slabCut(D, side, o.at), y: L[0].elev / 12, drawn: (L[0].slab || 0) / 12, say: [n ? `Foundation: ${z}. ${n === 4 ? 'Sizes you typed' : 'Partly sizes you typed, the rest a guess'}; where the beams lie is a guess` : `Foundation, a guess until an engineer draws it: ${z}`, n ? 'Foundation, partly a guess' : 'Foundation, a guess'] })); }
  return F;
}
// the whole building, level by level, as the materials list reads it (takeoff.js): over is the slab or the flat roof that a level's ceiling hangs under
const buildingNow = () => (stack?.levels || []).map((l, i) => { const me = i === stack.cur, LA = me ? A : l.A; return { id: l.id, name: l.name, height: l.height, clear: l.height - l.over, geo: LA?.geo || l.geo, rooms: LA?.rooms || [], stairs: (me ? A?.stairs : l.stairPlans) || [], st: me ? state : levelState(l.id), own: stack.slabs?.[i] || [], over: i < stack.levels.length - 1 ? stack.slabs?.[i + 1] || [] : stack.roof || [] }; });
window.__rg = { get studio() { return studio; }, api, openMap, printPlan, ax, setAxes, chooseMode, toggleAxesPanel, refreshAxes, lv, switchLevel, addLevelAbove, repeatFloor, ownFloor, dropLevel: () => dropLevel(lv.activeLevel(project)), get stack() { return stack; }, levelState, get project() { return project; }, set project(p) { project = p; }, get A() { return A; }, get state() { return state; }, get preview() { return preview; }, get placing() { return placing; }, get catalog() { return catalog; }, ui, view, commit, recompute, undo: doUndo, redo: doRedo, setTool, toCell, snapPoint, fit, get v3d() { return v3d; },
  toScreen: (x, y) => { const r = cv.getBoundingClientRect(); return [r.left + view.ox + x * view.scale, r.top + view.oy + y * view.scale]; } };
