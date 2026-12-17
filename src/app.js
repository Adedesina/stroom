import { OPEN_SITE, applyOp, cloneState, rid, wallRange, describeOp } from './model.js';
import { STYLES, STYLE_ORDER, DETAILS, DETAIL_ORDER, buildLook, loadStyle, saveStyle, defaultStyle, hexStr } from './style.js';
import { analyze } from './analyze.js';
import { CATALOG } from './catalog.js';
import { RULES } from './rules.js';
import { draw } from './render.js';
import { SEASONS, sunTimes, clock, compass } from './sun.js';
import { feasibleBand, wallWhy, slideRange, ghostForks } from './suggest.js';
import * as hist from './history.js';
import { centerline, closest, dist, isAxis, wallT, wallH, pathLength, pointAt, SNAP_PX, DEF_T_IN, DEF_H_IN, CELL_IN, JOIN_EPS } from './walls.js';
import { frame, placeOn, tangentBulge, tangentOptions, travelAt, filletOps, filletLimit, STEP } from './openings.js';
import { midOf } from './render.js';
import { setSun } from './glass.js';
import * as siteC from './site.js';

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
// Every project starts on a real site: an empty lot, no template building. (A plan saved before v0.6 inside the
// made-up test shell stays in storage untouched; only a site found there is carried over.)
function newSiteProject() {
  const p = hist.newProject(OPEN_SITE, []), old = hist.loadOldSite();
  if (old) p.compartments = { site: old };
  return p;
}
let project = hist.load() || newSiteProject();
siteC.compartments(project);
let siteSt = { data: null, place: { x: 0, y: 0 } }, siteKey = '';
let state, A, preview = null, forks = [], cancelForks = null, forksTimer = null, compareWith = '';
const ui = { section: false, secPct: 50, look: null, sheet: false, hover: null, dims: null, rounds: null, chain: null, sel: null, sun: { season: 0, minutes: 540 }, lens: { clear: true, walk: false, daylight: false, sight: true, access: false, sun: false }, band: null, draft: null, flash: null, deleting: false, cut: false, in3d: false, tool: 'select', snap: null };
const view = { scale: 12, ox: 40, oy: 40 };
const names = Object.fromEntries(Object.entries(CATALOG).map(([k, v]) => [k, v.name]));
let v3d = null;

// ---------- core loop ----------
function recompute({ keepForks = false } = {}) {
  state = hist.stateAt(project);
  refreshSite();
  A = analyze(state, aopts());
  if (ui.sel && !state.walls[ui.sel] && !state.furn[ui.sel] && !state.doors[ui.sel] && !state.wins[ui.sel]) ui.sel = null;
  ui.band = ui.sel && state.walls[ui.sel] && isAxis(state.walls[ui.sel]) ? feasibleBand(state, ui.sel) : null;
  ui.rounds = roundHandles();
  hist.save(project);
  if (!keepForks) scheduleForks();
  renderAll();
}

function aopts() { return { access: ui.lens.access, sun: ui.lens.sun ? ui.sun : null, at: siteAt(), lot: ui.siteGeo?.lot?.P || null }; }

// ---------- the site compartment ----------
// Where the sun is comes from the looked-up site (its own lat/lon and time zone); which way the unit faces stays the unit's north.
function siteAt() {
  const d = siteSt.data; if (!d) return null;
  return { lat: d.origin.lat, lon: d.origin.lon, place: d.lot?.address || d.query.matched, ...(d.origin.tz ? { tz: d.origin.tz } : {}) };
}
function refreshSite(place) {
  siteSt = siteC.siteState(project);
  const pl = place || siteSt.place, north = state?.site?.north || 0;
  const key = siteSt.data ? `${siteSt.data.query.at}|${pl.x},${pl.y}|${north}|${state.shell.w},${state.shell.h}` : '';
  if (key !== siteKey) { siteKey = key; ui.siteGeo = siteSt.data ? siteC.siteGeometry(siteSt.data, state.shell, pl, north) : null; }
  ui.siteData = siteSt.data;
}
async function findSite(q) {
  q = (q || '').trim(); if (!q) return;
  ui.siteBusy = q; ui.siteErr = null; ui.sitePick = false; renderPanel();
  const msg = $('startMsg'), btn = $('startGo');
  if (msg) { msg.textContent = 'Looking up the lot, the buildings around it and the streets. This can take up to half a minute.'; btn.disabled = true; }
  try {
    const d = await siteC.lookupSite(q, 120);
    siteC.siteCommit(project, { t: 'loadSite', data: d, label: `Site: ${d.lot ? (d.lot.address || d.lot.id) : d.query.matched}` });
    ui.siteBusy = null; ui.hover = null; ui.siteHover = null; recompute(); fitSite(); paint();
    toast(d.lot ? `Lot ${d.lot.id} loaded with ${d.summary.buildings} buildings around it` : `Loaded the surroundings of ${d.query.matched}`);
  } catch (err) { ui.siteBusy = null; ui.siteErr = err.message; renderPanel(); if (msg) { msg.textContent = err.message; btn.disabled = false; } }
}
function siteOp(op) { siteC.siteCommit(project, op); recompute(); }
function parcelAt(p) {
  const G = ui.siteGeo; if (!G) return null;
  const q = [p.x, p.y];
  return G.parcels.find((x) => siteC.inRing(q, x.P)) || (G.lot && siteC.inRing(q, G.lot.P) ? G.lot : null);
}
function buildingAt(p) { const G = ui.siteGeo; if (!G) return null; const q = [p.x, p.y]; return G.buildings.find((b) => siteC.inRing(q, b.P)) || null; }
// frame a box of plan cells in the open area between the panels
function fitBox(x0, y0, x1, y1) {
  const css = getComputedStyle(document.documentElement), L = parseFloat(css.getPropertyValue('--L')) + 28 + 56, R = parseFloat(css.getPropertyValue('--R')) + 28;
  const top = Math.max(76, document.querySelector('.tc').getBoundingClientRect().bottom + 10), bot = 76, pad = 24;
  const aw = cv.clientWidth - L - R - pad * 2, ah = cv.clientHeight - top - bot - pad * 2;
  view.scale = Math.max(0.2, Math.min(aw / (x1 - x0), ah / (y1 - y0)));
  view.ox = L + pad + (aw - (x1 - x0) * view.scale) / 2 - x0 * view.scale;
  view.oy = top + pad + (ah - (y1 - y0) * view.scale) / 2 - y0 * view.scale;
}
function fitSite() {
  const G = ui.siteGeo; if (!G) { fit(); return; }
  const B = planBox(), pts = [...(G.lot ? G.lot.P : []), ...(B ? [[B[0], B[1]], [B[2], B[3]]] : [[0, 0], [state.shell.w, state.shell.h]])];
  let x0 = Math.min(...pts.map((p) => p[0])), x1 = Math.max(...pts.map((p) => p[0])), y0 = Math.min(...pts.map((p) => p[1])), y1 = Math.max(...pts.map((p) => p[1]));
  const m = Math.max(x1 - x0, y1 - y0) * 0.6;      // show the street and the neighbours around the lot
  fitBox(x0 - m, y0 - m, x1 + m, y1 + m);
}
function current() { return preview || { s: state, A }; }
function renderAll() { paint(); renderTop(); renderPanel(); renderTimeline(); renderSunBar(); if (ui.in3d && v3d) v3d.show(current().s, current().A, ui.cut, ui.sel, ui.siteGeo); }
function paint() {
  // the data credit sits in the open plan area, top right, clear of the panels
  const css = getComputedStyle(document.documentElement), tc = document.querySelector('.tc');
  ui.attrAt = [cv.clientWidth - parseFloat(css.getPropertyValue('--R')) - 40, (tc ? tc.getBoundingClientRect().bottom : 76) + 12];
  ui.northAt = [cv.clientWidth - parseFloat(css.getPropertyValue('--R')) - 64, cv.clientHeight - 118];
  const c = current(); draw(cv, view, c.s, c.A, ui); tintBars(c.A); }

function commit(op) {
  const forked = hist.commit(project, op);
  if (forked) toast(`You edited the past, so a new branch started: ${forked.name}`);
  preview = null;
  recompute();
}

function previewOp(op) {
  const s = cloneState(state); applyOp(s, op);
  preview = { s, A: analyze(s, aopts()) };
  paint(); renderTop();
}

function scheduleForks() {
  clearTimeout(forksTimer); if (cancelForks) cancelForks();
  forks = []; renderForks();
  if (project.head < hist.branch(project).ops.length) return;
  forksTimer = setTimeout(() => {
    const s = state, base = A;
    cancelForks = ghostForks(s, base, (res) => { forks = res; renderForks(); });
  }, 500);
}

// ---------- view ----------
// the box around what is drawn (walls and furniture), in plan cells; null if nothing is
function planBox() {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const at = (x, y) => { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); };
  for (const w of Object.values(state.walls)) for (const p of centerline(w)) at(p[0], p[1]);
  for (const f of A ? A.furn : []) { at(f.fp.x, f.fp.y); at(f.fp.x + f.fp.w, f.fp.y + f.fp.h); }
  return x0 === Infinity ? null : [x0, y0, x1, y1];
}
function fit() {
  if (state.shell.open) {      // a real site: frame what is drawn, else the lot, else a 32 ft square around the origin
    const B = planBox();
    if (B) { const m = Math.max(16, (B[2] - B[0]) * 0.15); fitBox(B[0] - m, B[1] - m, B[2] + m, B[3] + m); return; }
    if (ui.siteGeo) { fitSite(); return; }
    fitBox(-32, -32, 32, 32); return;
  }
  // fit into the open area between the floating panels (tray left, inspector right, bars top and bottom)
  const css = getComputedStyle(document.documentElement), L = parseFloat(css.getPropertyValue('--L')) + 28 + 56, R = parseFloat(css.getPropertyValue('--R')) + 28;
  const extra = ui.sheet && ui.section ? 24 : 0;
  const top = Math.max(76, document.querySelector('.tc').getBoundingClientRect().bottom + 10), bot = 76, pad = 24, W = state.shell.w + 20, H = state.shell.h + 8 + extra;
  const aw = cv.clientWidth - L - R - pad * 2, ah = cv.clientHeight - top - bot - pad * 2;
  view.scale = Math.max(4, Math.min(aw / W, ah / H));
  view.ox = L + pad + (aw - W * view.scale) / 2 + 2 * view.scale;
  view.oy = top + pad + (ah - H * view.scale) / 2 + 2 * view.scale + extra * view.scale;
}
const toCell = (e) => { const r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left - view.ox) / view.scale, y: (e.clientY - r.top - view.oy) / view.scale }; };

// ---------- hit tests ----------
function hitFurn(p) {
  for (let i = A.furn.length - 1; i >= 0; i--) { const f = A.furn[i], R = f.fp; if (p.x >= R.x && p.x <= R.x + R.w && p.y >= R.y && p.y <= R.y + R.h) return f; }
  return null;
}
// a door or window: the pointer is on its stretch of wall (or a few pixels off it)
function hitOpening(p) {
  const q = [p.x, p.y]; let best = null, bd = Infinity;
  for (const g of [...A.doors, ...(A.wins || [])]) {
    if (g.entry) continue;
    const tol = Math.max((g.t || 0.75) / 2 + 2 / view.scale, 8 / view.scale), c = closest(g.P, q);
    if (c.d < tol && c.d < bd) { bd = c.d; best = g; }
  }
  return best;
}
function hitWall(p) {
  // any wall, straight, angled or curved: the pointer is on it if it is within its thickness (or a few pixels)
  const tol = Math.max(0.6, 7 / view.scale); let best = null, bd = Infinity;
  for (const w of Object.values(state.walls)) {
    const c = closest(centerline(w), [p.x, p.y]);
    if (c.d <= Math.max(tol, wallT(w) / 2 + 2 / view.scale) && c.d < bd) { bd = c.d; best = w; }
  }
  return best;
}
// handles: the selected wall's middle ('mid'), its round-corner handles ('r0' / 'r1'), and the end of ANY wall
// (pressing an end with the select tool always stretches it; with the wall tool it starts a new wall there)
function hitHandle(p) {
  const tol = 9 / view.scale, q = [p.x, p.y], w = ui.sel && state.walls[ui.sel];
  for (const r of ui.rounds || []) if (dist(q, r.at) < tol) return { kind: 'round', r };
  if (w) {
    const P = centerline(w);
    if (dist(q, P[0]) < tol) return { kind: 'end', id: w.id, end: 0 };
    if (dist(q, P[P.length - 1]) < tol) return { kind: 'end', id: w.id, end: 1 };
    if (dist(q, pointAt(P, 0.5)) < tol) return { kind: 'mid', id: w.id };
  }
  const e = wallEndAt(q, tol); if (e) return { kind: 'end', ...e };
  return null;
}
function wallEndAt(q, tol) {
  let best = null;
  for (const o of Object.values(state.walls)) for (const e of [0, 1]) { const d = dist(q, e ? [o.x2, o.y2] : [o.x1, o.y1]); if (d < tol && (!best || d < best.d)) best = { id: o.id, end: e, d }; }
  if (!best) return null;
  const w = state.walls[best.id], at = best.end ? [w.x2, w.y2] : [w.x1, w.y1];
  const n = Object.values(state.walls).filter((o) => dist([o.x1, o.y1], at) < JOIN_EPS || dist([o.x2, o.y2], at) < JOIN_EPS).length;
  return { id: best.id, end: best.end, shared: n };
}
// Snapping (cursor tolerance SNAP_PX on screen; the geometry itself uses walls.js's much finer tolerances):
// a wall end, then a point on a wall (the foot of the perpendicular, for a clean T), then 15-degree angles, then the grid.
function snapPoint(p, from = null, { free = false, skip = null } = {}) {
  const tol = SNAP_PX / view.scale, q = [p.x, p.y], geo = A.geo;
  const walls = [...geo.walls.values()].filter((g) => g.id !== skip);
  let best = null;
  for (const g of walls) for (const e of [g.P[0], g.P[g.P.length - 1]]) { const d = dist(q, e); if (d < tol && (!best || d < best.d)) best = { x: e[0], y: e[1], kind: 'end', d }; }
  if (best) return best;
  for (const g of walls) {
    const c = closest(g.P, q); if (c.d >= tol || (best && c.d >= best.d)) continue;
    let pt = c.q;
    // drawing toward a straight wall: land square to it if that is close, else where the pointer is
    if (from && g.P.length === 2) { const a = g.P[0], b = g.P[1], ab = [b[0] - a[0], b[1] - a[1]], L2 = ab[0] ** 2 + ab[1] ** 2, t = ((from[0] - a[0]) * ab[0] + (from[1] - a[1]) * ab[1]) / L2; const foot = [a[0] + ab[0] * t, a[1] + ab[1] * t]; if (t > 0 && t < 1 && dist(foot, q) < tol) pt = foot; }
    best = { x: pt[0], y: pt[1], kind: 'on', d: c.d };
  }
  if (best) { best.x = tidy(best.x); best.y = tidy(best.y); return best; }
  if (from && !free) {
    const v = [q[0] - from[0], q[1] - from[1]], L = Math.hypot(v[0], v[1]), step = Math.PI / 12;
    const a = Math.round(Math.atan2(v[1], v[0]) / step) * step, square = Math.abs(Math.sin(2 * a)) < 1e-9;
    const Ls = square ? Math.round(L) : Math.round(L * 2) / 2;
    const deg = Math.round(((-a * 180) / Math.PI + 360) % 360);
    return { x: tidy(from[0] + Math.cos(a) * Ls), y: tidy(from[1] + Math.sin(a) * Ls), kind: 'angle', label: `${deg}° · ${ftIn(Math.round(Ls * CELL_IN))}` };
  }
  return { x: Math.round(q[0]), y: Math.round(q[1]), kind: 'grid' };
}
const tidy = (v) => (Math.abs(v - Math.round(v)) < 1e-6 ? Math.round(v) : Math.round(v * 1e6) / 1e6);
const onShellEdge = (p) => { if (state.shell.open) return false; const W = state.shell.w, H = state.shell.h, t = 0.6; return (Math.abs(p.x) < t || Math.abs(p.x - W) < t || Math.abs(p.y) < t || Math.abs(p.y - H) < t) && p.x > -t && p.y > -t && p.x < W + t && p.y < H + t; };

// the direction of travel of a wall that ends at point a, continued past it (for a tangent arc); null if none
function travelInto(a) {
  for (const o of Object.values(state.walls).reverse()) {
    if (dist([o.x2, o.y2], a) < JOIN_EPS) return travelAt(o, 1);
    if (dist([o.x1, o.y1], a) < JOIN_EPS) return travelAt(o, 0).map((v) => -v);
  }
  return null;
}
// a new wall from a to b: straight, or (arc tool) an arc that leaves a tangent to whatever it continues from
function newWallOp(id, a, b, arc, into) {
  const op = { t: 'addWall', id, x1: a[0], y1: a[1], x2: b[0], y2: b[1] };
  if (!arc) return { op, tangent: false };
  const L = dist(a, b), k = into ? tangentBulge(a, b, into) : null;
  if (k != null && Math.abs(k) > 0.05 && Math.abs(k) <= L * 2) return { op: { ...op, bulge: Math.round(k * 1e4) / 1e4 }, tangent: true };
  return { op: { ...op, bulge: Math.round(L * 0.25 * 2) / 2 }, tangent: false };
}

// ---------- opening placement ----------
// Where an opening being dragged lands: on the wall under the pointer (its own wall if it is still near it),
// snapped to the middle of the free stretch or to 2 in steps from the face before it. Returns the op and its dimensions.
function placeOpening(kind, id, p) {
  const o = kind === 'door' ? state.doors[id] : state.wins[id], q = [p.x, p.y], reach = Math.max(1.5, 16 / view.scale);
  let target = null, bd = Infinity;
  for (const w of Object.values(state.walls)) { const c = closest(centerline(w), q), d = c.d - (w.id === o.wall ? 0.5 : 0); if (c.d < reach && d < bd) { bd = d; target = w; } }
  if (!target) return null;
  const F = frame(target), pl = placeOn(state, target.id, F.along(q), o.width, { skip: id, tol: 8 / view.scale });
  if (!pl) return { none: target.id };
  const set = { wall: target.id, s: Math.round(pl.s * 1e6) / 1e6 };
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
function addOpening(kind, wallId, sc = null) {
  const w = state.walls[wallId]; if (!w) return;
  const F = frame(w), width = kind === 'door' ? 5 : 6;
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
  commit({ t: kind === 'door' ? 'setDoor' : 'setWin', id, set: { width, s: pl.s }, label: `${kind === 'door' ? 'Door' : 'Window'} width ${Math.round(width * CELL_IN)} in` });
}

// ---------- round a corner ----------
// For the selected straight wall: a handle inside each corner it makes with another straight wall (an L).
function roundHandles() {
  const w = ui.sel && state.walls[ui.sel]; if (!w || w.bulge) return [];
  const out = [];
  for (const e of [0, 1]) {
    const p = e ? [w.x2, w.y2] : [w.x1, w.y1], q = e ? [w.x1, w.y1] : [w.x2, w.y2];
    const ends = [];
    for (const o of Object.values(state.walls)) if (o.id !== w.id && !o.bulge) for (const oe of [0, 1]) if (dist(oe ? [o.x2, o.y2] : [o.x1, o.y1], p) < JOIN_EPS) ends.push({ o, oe });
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
let drag = null, spaceDown = false, chain = null;   // chain: click-click drawing { a, into }
cv.addEventListener('contextmenu', (e) => e.preventDefault());
cv.addEventListener('pointerdown', (e) => {
  if (ui.in3d) return;
  cv.setPointerCapture(e.pointerId);
  const p = toCell(e), start = { x: e.clientX, y: e.clientY };
  if (e.button === 2 && chain) { endChain(); return; }
  if (e.button === 1 || e.button === 2 || spaceDown) { drag = { mode: 'pan', start, ox: view.ox, oy: view.oy }; return; }
  if (ui.sitePick) { const pc = parcelAt(p); if (pc) findSite(pc.id); else toast('Click inside a parcel to use it as the lot'); return; }
  if (ui.siteMove && siteSt.data) { drag = { mode: 'siteMove', start, p0: p, place0: { ...siteSt.place } }; return; }
  if (project.head < hist.branch(project).ops.length) toast('Viewing the past: your next edit starts a new branch');
  ui.hover = null;
  if (ui.tool === 'wall' || ui.tool === 'arc') {
    if (chain) { drag = { mode: 'chainClick', start }; return; }
    const a = snapPoint(p); ui.snap = a;
    drag = { mode: 'wallDraw', start, a: [a.x, a.y], into: travelInto([a.x, a.y]), id: rid('w') }; paint(); return;
  }
  const hd = hitHandle(p);
  if (hd && hd.kind === 'round') { drag = { mode: 'round', r: hd.r, start, id: rid('w') }; return; }
  if (hd) {
    if (ui.sel !== hd.id) { ui.sel = hd.id; ui.band = null; ui.rounds = roundHandles(); renderPanel(); paint(); }
    drag = { mode: hd.kind === 'mid' ? 'mid' : 'end', end: hd.end, id: hd.id, start }; return;
  }
  const op = hitOpening(p);
  if (op) { drag = { mode: 'opening', kind: op.kind, id: op.id, start }; return; }
  const f = hitFurn(p);
  if (f) { drag = { mode: 'furn', id: f.f.id, type: f.f.type, dx: p.x - f.f.x, dy: p.y - f.f.y, start, rot: f.f.rot }; return; }
  const w = hitWall(p);
  if (w && !isAxis(w)) { if (ui.sel !== w.id) { ui.sel = w.id; ui.band = null; ui.rounds = roundHandles(); renderPanel(); paint(); } drag = { mode: 'translate', id: w.id, start, p0: p, w0: { ...w } }; return; }
  if (w) { if (ui.sel !== w.id) { ui.sel = w.id; ui.band = feasibleBand(state, w.id); ui.rounds = roundHandles(); renderPanel(); paint(); } drag = { mode: 'wall', id: w.id, start, range: slideRange(state, w.id) }; return; }
  if (onShellEdge(p)) { toast('Shell walls, windows, the entry and the stack are locked pins'); drag = null; return; }
  drag = { mode: 'draw', x0: p.x, y0: p.y, start, shift: e.shiftKey };
});
// what pressing here would do, shown next to the cursor before you press
function hoverHint(p) {
  const q = [p.x, p.y];
  if (ui.tool === 'wall' || ui.tool === 'arc') {
    if (chain) return null;
    const e = wallEndAt(q, SNAP_PX / view.scale);
    return e ? { x: p.x, y: p.y, text: ui.tool === 'arc' ? 'draw from here · tangent' : 'draw from here' } : null;
  }
  const hd = hitHandle(p);
  if (hd) return { x: p.x, y: p.y, text: hd.kind === 'round' ? 'drag to round the corner' : hd.kind === 'mid' ? 'drag to curve' : hd.shared > 1 ? 'drag to move the corner' : 'drag to stretch' };
  const op = hitOpening(p);
  if (op) return { x: p.x, y: p.y, text: op.kind === 'door' ? 'drag to move · tap to flip' : 'drag to move' };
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
  if (ui.sitePick) { const pc = parcelAt(p); ui.siteHover = pc?.id || null; return pc ? { x: p.x, y: p.y, text: `use ${pc.id}${pc.address ? ' · ' + pc.address : ''}` } : null; }
  if (ui.siteMove) { ui.siteHover = null; return { x: p.x, y: p.y, text: 'drag to move the plan on the lot' }; }
  if (inPlan(p)) { ui.siteHover = null; return null; }
  const b = buildingAt(p); ui.siteHover = b?.id || null;
  if (!b) return null;
  return { x: p.x, y: p.y, text: b.onLot ? `existing building on the lot · ${b.height_m.toFixed(1)} m` : `${b.name ? b.name + ' · ' : ''}${b.height_m.toFixed(1)} m · ${BASIS[b.height.basis]}` };
}
cv.addEventListener('pointermove', (e) => {
  if (!drag) {
    const p = toCell(e), h = ui.in3d ? null : hoverHint(p), was = ui.hover;
    ui.hover = h; cv.style.cursor = h ? (/drag/.test(h.text) ? 'grab' : 'cell') : ui.tool === 'select' ? 'crosshair' : 'cell';
    if (chain) { chainPreview(e); return; }
    if (ui.tool === 'wall' || ui.tool === 'arc') { ui.snap = snapPoint(p); paint(); return; }
    if (h || was) paint();
    return;
  }
  if (drag.mode === 'siteMove') {        // the site slides under the unit; the unit stays where it is on screen
    const p = toCell(e), T = siteC.toPlan(state.shell, drag.place0, state.site.north || 0), a = T.back([drag.p0.x, drag.p0.y]), b = T.back([p.x, p.y]);
    drag.place = { x: +(drag.place0.x - (b[0] - a[0])).toFixed(2), y: +(drag.place0.y - (b[1] - a[1])).toFixed(2) };
    refreshSite(drag.place); paint(); return;
  }
  if (drag.mode === 'wallDraw') {
    const b = snapPoint(toCell(e), drag.a, { free: e.shiftKey || ui.tool === 'arc' }); ui.snap = b;
    const L = dist(drag.a, [b.x, b.y]);
    if (L < 1) { preview = null; drag.op = null; paint(); return; }
    const nw = newWallOp(drag.id, drag.a, [b.x, b.y], ui.tool === 'arc', drag.into);
    drag.op = nw.op; if (nw.tangent) ui.snap = { ...b, label: (b.label ? b.label + ' · ' : '') + 'tangent' };
    previewOp(drag.op); return;    // the preview is fully solved: the junction shows resolved before you let go
  }
  const p = toCell(e), moved = Math.hypot(e.clientX - drag.start.x, e.clientY - drag.start.y) > 4;
  if (!moved && !drag.moved) return;
  drag.moved = true;
  const W = state.shell.w, H = state.shell.h;
  if (drag.mode === 'pan') { view.ox = drag.ox + e.clientX - drag.start.x; view.oy = drag.oy + e.clientY - drag.start.y; paint(); return; }
  if (drag.mode === 'chainClick') { chainPreview(e); return; }
  if (drag.mode === 'opening') {
    const r = placeOpening(drag.kind, drag.id, p); cv.style.cursor = 'grabbing';
    if (!r) return;
    if (r.none) { ui.hover = { x: p.x, y: p.y, text: `no room on this wall` }; paint(); return; }
    ui.hover = null; ui.sel = drag.id; ui.dims = r.dims; drag.op = r.op; previewOp(r.op); return;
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
    const x = Math.round(p.x - drag.dx), y = Math.round(p.y - drag.dy);
    ui.deleting = !state.shell.open && (p.x < -3 || p.y < -3 || p.x > W + 3 || p.y > H + 3); ui.sel = drag.id;
    drag.op = { t: 'moveFurn', id: drag.id, type: drag.type, x, y, rot: drag.rot };
    previewOp(drag.op); return;
  }
  if (drag.mode === 'end') {
    const w = state.walls[drag.id], other = drag.end ? [w.x1, w.y1] : [w.x2, w.y2];
    const b = snapPoint(p, other, { free: e.shiftKey, skip: drag.id }); ui.snap = b;
    drag.op = { t: 'editWall', id: drag.id, set: drag.end ? { x2: b.x, y2: b.y } : { x1: b.x, y1: b.y }, label: 'Moved a wall end' };
    previewOp(drag.op); return;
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
  if (drag.mode === 'translate') {
    const dx = Math.round(p.x - drag.p0.x), dy = Math.round(p.y - drag.p0.y), w0 = drag.w0;
    drag.op = { t: 'editWall', id: drag.id, set: { x1: w0.x1 + dx, y1: w0.y1 + dy, x2: w0.x2 + dx, y2: w0.y2 + dy }, label: 'Moved a wall' };
    previewOp(drag.op); return;
  }
  if (drag.mode === 'wall') {
    const R = drag.range, raw = Math.round(R.v ? p.x : p.y);
    ui.deleting = R.v ? (p.x < -2 || p.x > W + 2) : (p.y < -2 || p.y > H + 2);
    const to = Math.max(R.lo, Math.min(R.hi, raw));
    drag.op = { t: 'moveWall', id: drag.id, to };
    previewOp(drag.op); return;
  }
  if (drag.mode === 'draw') {
    const dx = p.x - drag.x0, dy = p.y - drag.y0;
    if (Math.abs(dx) >= Math.abs(dy)) { const y = Math.round(drag.y0); ui.draft = { x1: Math.round(Math.min(drag.x0, p.x)), x2: Math.round(Math.max(drag.x0, p.x)), y1: y, y2: y }; }
    else { const x = Math.round(drag.x0); ui.draft = { x1: x, x2: x, y1: Math.round(Math.min(drag.y0, p.y)), y2: Math.round(Math.max(drag.y0, p.y)) }; }
    paint();
  }
});
// click-click drawing: the next wall follows the pointer from where the last one ended
function chainPreview(e) {
  const b = snapPoint(toCell(e), chain.a, { free: e.shiftKey || ui.tool === 'arc' }); ui.snap = b;
  if (dist(chain.a, [b.x, b.y]) < 1) { preview = null; chain.op = null; paint(); return; }
  const nw = newWallOp(chain.id, chain.a, [b.x, b.y], ui.tool === 'arc', chain.into);
  chain.op = nw.op; chain.snap = b;
  if (nw.tangent) ui.snap = { ...b, label: (b.label ? b.label + ' · ' : '') + 'tangent' };
  previewOp(chain.op);
}
function endChain() { chain = null; ui.chain = null; preview = null; ui.snap = null; recompute({ keepForks: true }); }
cv.addEventListener('pointerup', (e) => {
  const d = drag; drag = null; if (!d) return;
  const del = ui.deleting; ui.deleting = false;
  if (d.mode === 'pan') return;
  if (d.mode === 'siteMove') { if (d.place) siteOp({ t: 'placeUnit', x: d.place.x, y: d.place.y, label: 'Moved the plan on the lot' }); return; }
  if (d.mode === 'wallDraw') {
    const clicked = Math.hypot(e.clientX - d.start.x, e.clientY - d.start.y) <= 4;
    if (clicked) {   // a click (no drag) starts a chain: each click ends one wall and starts the next; Esc, a double-click or a right-click ends it
      preview = null; chain = { a: d.a, into: d.into, id: rid('w'), first: d.a }; ui.chain = d.a; paint(); return;
    }
    preview = null; ui.snap = null;
    if (d.op) { ui.sel = d.op.id; commit(d.op); } else paint();
    return;
  }
  if (d.mode === 'chainClick') {
    if (!chain) return;
    chainPreview(e);      // the wall ends where you clicked, not where the pointer last hovered
    if (!chain.op) return;
    const op = chain.op, b = [op.x2, op.y2], snapKind = chain.snap?.kind;
    preview = null; commit(op);
    const done = snapKind === 'end' || snapKind === 'on' || dist(b, chain.first) < JOIN_EPS;   // landed on a wall: the chain is closed
    if (done) { endChain(); ui.sel = op.id; recompute({ keepForks: true }); return; }
    chain = { a: b, into: travelAt(state.walls[op.id], 1), id: rid('w'), first: chain.first }; ui.chain = b; paint();
    return;
  }
  if (d.mode === 'end' || d.mode === 'mid' || d.mode === 'translate' || d.mode === 'round') {
    preview = null; ui.snap = null; ui.hover = null;
    if (d.moved && d.op) { if (d.mode === 'round') ui.sel = d.id; commit(d.op); } else { if (d.id && d.mode !== 'round') ui.sel = d.id; recompute({ keepForks: true }); }
    return;
  }
  if (d.mode === 'opening') {
    preview = null; ui.dims = null; ui.hover = null;
    if (d.moved) { ui.sel = d.id; if (d.op) commit(d.op); else recompute({ keepForks: true }); return; }
  }
  if (!d.moved) { tap(d, toCell(e)); return; }
  if (d.mode === 'furn') { preview = null; if (del) { ui.sel = null; commit({ t: 'delFurn', id: d.id, type: d.type }); } else if (d.op) commit(d.op); else recompute(); return; }
  if (d.mode === 'wall') { preview = null; if (del) { ui.sel = null; commit({ t: 'delWall', id: d.id }); } else if (d.op && d.op.to !== d.range.cur) commit(d.op); else recompute(); return; }
  if (d.mode === 'draw') {
    const dr = ui.draft; ui.draft = null;
    if (!dr || Math.max(dr.x2 - dr.x1, dr.y2 - dr.y1) < 2) { ui.sel = null; recompute({ keepForks: true }); return; }
    const w = d.shift ? dr : extendToWalls(dr);
    commit({ t: 'addWall', id: rid('w'), ...w });
  }
});
cv.addEventListener('dblclick', (e) => {
  if (chain) { endChain(); return; }
  if (ui.tool !== 'select') return;
  const p = toCell(e); if (hitOpening(p)) return;
  const w = hitWall(p); if (!w) return;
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

function tap(d, p) {
  if (d.mode === 'furn' || d.mode === 'wall') { ui.sel = d.id; recompute({ keepForks: true }); return; }
  if (d.mode === 'opening' && d.kind === 'window') { ui.sel = d.id; recompute({ keepForks: true }); return; }
  if (d.mode === 'opening') {
    const dr = state.doors[d.id]; ui.sel = d.id;
    const seq = [[dr.swing, 1 - dr.hinge], [-dr.swing, dr.hinge]];
    const [swing, hinge] = dr.hinge === 0 ? seq[0] : seq[1];
    commit({ t: 'setDoor', id: d.id, set: { swing, hinge } }); return;
  }
  ui.sel = null; recompute({ keepForks: true });
}

// A swipe across a room splits it: extend the new wall to the walls it meets.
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
function buildTray() {
  const groups = {};
  for (const [type, def] of Object.entries(CATALOG)) (groups[def.group] ||= []).push([type, def]);
  $('tray').innerHTML = Object.entries(groups).map(([g, items]) => `<div class="tg">${g}</div>` + items.map(([t, d]) =>
    `<button class="ti-btn" data-type="${t}" title="Drag onto the plan">${d.name}<span>${Math.round(d.w)}×${Math.round(d.d)} in</span></button>`).join('')).join('');
  $('tray').querySelectorAll('.ti-btn').forEach((b) => b.addEventListener('pointerdown', (e) => startNew(e, b.dataset.type)));
}
function startNew(e, type) {
  e.preventDefault();
  const def = CATALOG[type], start = { x: e.clientX, y: e.clientY };
  let op = null;
  const move = (ev) => {
    const r = cv.getBoundingClientRect();
    if (ev.clientX < r.left || ev.clientX > r.right || ev.clientY < r.top || ev.clientY > r.bottom) { op = null; preview = null; paint(); return; }
    const p = toCell(ev);
    op = { t: 'addFurn', id: op?.id || rid('f'), type, x: Math.round(p.x - def.w / 12), y: Math.round(p.y - def.d / 12), rot: 0 };
    previewOp(op);
  };
  const up = (ev) => {
    window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up);
    if (Math.hypot(ev.clientX - start.x, ev.clientY - start.y) < 5) { placeFree(type); return; }
    preview = null;
    const W = state.shell.w, H = state.shell.h;
    if (op && (state.shell.open || (op.x > -2 && op.y > -2 && op.x < W && op.y < H))) { ui.sel = op.id; commit(op); } else paint();
  };
  window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
}
function placeFree(type) {
  // tap on a tray item: drop it at the first spot near the middle where it fits
  const W = state.shell.w, H = state.shell.h, def = CATALOG[type];
  // the middle of the biggest room (a real site), or of the shell
  const big = state.shell.open ? [...A.rooms].sort((a, b) => b.area - a.area)[0] : null;
  if (state.shell.open && !big) { toast('Draw the walls of a room first, then furnish it'); return; }
  const cx = big ? Math.round(big.label.x) : Math.round(W / 2), cy = big ? Math.round(big.label.y) : Math.round(H / 2), id = rid('f');
  for (let r = 0; r < 30; r++) for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
    const op = { t: 'addFurn', id, type, x: cx + dx - Math.round(def.w / 12), y: cy + dy - Math.round(def.d / 12), rot: 0 };
    const s = cloneState(state); applyOp(s, op);
    const a = analyze(s);
    if (!a.checks.some((c) => c.furn === id && c.level === 'hard')) { ui.sel = id; commit(op); return; }
  }
  toast(`No free spot for the ${def.name.toLowerCase()}; drag it in instead`);
}

// ---------- keyboard ----------
window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
  if (e.code === 'Space') { spaceDown = true; e.preventDefault(); }
  if ((e.metaKey || e.ctrlKey) && (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z'))) { e.preventDefault(); doRedo(); return; }
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); doUndo(); return; }
  if (e.metaKey || e.ctrlKey) return;
  if (e.key === 'Escape') { if (ui.sitePick || ui.siteMove) { ui.sitePick = ui.siteMove = false; renderPanel(); paint(); return; } if (chain) { endChain(); return; } if (drag && drag.mode === 'wallDraw') { drag = null; preview = null; ui.snap = null; paint(); return; } ui.sel = null; recompute({ keepForks: true }); }
  if (e.key === 'Enter' && chain) { endChain(); return; }
  if (e.key === 'v' || e.key === 'V') setTool('select');
  if (e.key === 'w' || e.key === 'W') setTool('wall');
  if (e.key === 'a' || e.key === 'A') setTool('arc');
  if (e.key === 'Delete' || e.key === 'Backspace') delSelected();
  if (e.key === 'r' || e.key === 'R') rotateSelected();
  if (e.key === '3') toggle3D();
  if (e.key === 'f' && !e.metaKey) doFork();
  const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  if (arrows[e.key] && ui.sel) {
    e.preventDefault(); const [dx, dy] = arrows[e.key];
    const f = state.furn[ui.sel], w = state.walls[ui.sel], od = state.doors[ui.sel] || state.wins[ui.sel];
    if (od) {   // a door or window steps 2 in along its wall
      const kind = state.doors[ui.sel] ? 'door' : 'window', step = (dx || dy) * STEP;
      const pl = placeOn(state, od.wall, od.s + od.width / 2 + step, od.width, { skip: od.id, free: true });
      if (pl && Math.abs(pl.s - od.s) > 1e-6) commit({ t: kind === 'door' ? 'setDoor' : 'setWin', id: od.id, set: { s: Math.round(pl.s * 1e6) / 1e6 }, label: `Moved a ${kind}` });
      return;
    }
    if (f) commit({ t: 'moveFurn', id: f.id, type: f.type, x: f.x + dx, y: f.y + dy, rot: f.rot });
    if (w && isAxis(w)) { const R = slideRange(state, w.id), to = R.cur + (R.v ? dx : dy); if (to !== R.cur && to >= R.lo && to <= R.hi) commit({ t: 'moveWall', id: w.id, to }); }
    else if (w) commit({ t: 'editWall', id: w.id, set: { x1: w.x1 + dx, y1: w.y1 + dy, x2: w.x2 + dx, y2: w.y2 + dy }, label: 'Moved a wall' });
  }
});
window.addEventListener('keyup', (e) => { if (e.code === 'Space') spaceDown = false; });

function delSelected() {
  const id = ui.sel; if (!id) return; ui.sel = null;
  if (state.furn[id]) commit({ t: 'delFurn', id, type: state.furn[id].type });
  else if (state.walls[id]) commit({ t: 'delWall', id });
  else if (state.doors[id]) commit({ t: 'delDoor', id });
  else if (state.wins[id]) commit({ t: 'delWin', id });
}
function rotateSelected() {
  const f = state.furn[ui.sel]; if (!f) return;
  const p = A.furn.find((x) => x.f.id === f.id), cx = p.cx, cy = p.cy;
  const s = cloneState(state); s.furn[f.id].rot = (f.rot + 1) % 4;
  const q = analyze(s).furn.find((x) => x.f.id === f.id);
  commit({ t: 'moveFurn', id: f.id, type: f.type, x: Math.round(f.x + cx - q.cx), y: Math.round(f.y + cy - q.cy), rot: (f.rot + 1) % 4 });
}
function doUndo() { hist.undo(project); preview = null; recompute(); }
function doRedo() { if (hist.redo(project)) { preview = null; recompute(); } else toast('Nothing to redo'); }
function setTool(t) {
  // switching between the wall and arc tools keeps a chain going (press A mid-chain for a tangent arc)
  if (chain && t === 'select') { chain = null; ui.chain = null; preview = null; }
  ui.tool = t; ui.snap = null; ui.hover = null; cv.style.cursor = t === 'select' ? 'crosshair' : 'cell';
  document.querySelectorAll('[data-tool]').forEach((b) => b.classList.toggle('on', b.dataset.tool === t));
  if (chain) { const ev = lastMove; if (ev) chainPreview(ev); }
  paint();
}
let lastMove = null; cv.addEventListener('pointermove', (e) => { lastMove = e; });
document.querySelectorAll('[data-tool]').forEach((b) => b.addEventListener('click', () => setTool(b.dataset.tool)));
function doFork() { const b = hist.fork(project); toast(`Forked: ${b.name}`); recompute(); }

// ---------- top bar ----------
function renderTop() {
  const a = current().A, m = a.metrics;
  $('unitHeader').textContent = a.header;
  // dots carry meaning: red = problems (break a rule), amber = warnings, grey = none
  $('hud').innerHTML = [
    [`${a.hard}`, a.hard ? 'red' : 'green', `${a.hard} problem${a.hard === 1 ? '' : 's'}: breaks a rule`],
    [`${a.soft}`, a.soft ? 'amber' : '', `${a.soft} warning${a.soft === 1 ? '' : 's'}`],
    [`${Math.round(m.gross)} sf`, '', 'Gross area'],
    [`${Math.round(m.efficiency * 100)}%`, '', `Efficiency · hall ${Math.round(m.circulation)} sf`],
    [`${m.newRisers} riser${m.newRisers === 1 ? '' : 's'}`, m.newRisers ? 'amber' : '', 'New plumbing risers'],
  ].map(([v, c, t], i) => `<span title="${t}">${i < 2 || c ? `<i class="${c}"></i>` : ''}${v}</span>`).join('');
}

// ---------- right panel ----------
function renderPanel() {
  renderForks(); renderBranches();
  const el = $('sel');
  const id = ui.sel;
  if (id && state.walls[id] && !isAxis(state.walls[id])) { el.innerHTML = wallProps(id) + `<div class="row"><button id="bDoor">Add door</button><button id="bWin">Add window</button><button id="bDelW">Delete</button></div>
      <p class="hint">Drag the wall to move it, its ends to stretch or turn it, the diamond to curve it (it snaps tangent to a joined wall). Drag the small circle in a corner to round it. Joined walls follow.</p>`;
    wireWallProps(id); $('bDelW').onclick = delSelected; $('bDoor').onclick = () => addOpening('door', id); $('bWin').onclick = () => addOpening('window', id); return; }
  if (id && state.walls[id]) {
    const w = state.walls[id], r = wallRange(w), len = (r.hi - r.lo) * 6, why = ui.band && wallWhy(ui.band);
    const list = (arr) => arr.length ? arr.map((c) => `<li class="${c.level}">${esc(c.msg)}</li>`).join('') : '';
    const dirs = r.v ? ['left', 'right'] : ['up', 'down'];
    const sideTxt = (sd, dir) => sd.blocked ? `<p class="muted">Can't move ${dir}: a joined wall stops it.</p>` :
      (sd.breaks.length ? `<p>Moving ${dir} 6 in breaks:</p><ul>${list(sd.breaks)}</ul>` : `<p class="muted">Moving ${dir} 6 in breaks nothing.</p>`) +
      (sd.fixes.length ? `<p>…and fixes:</p><ul>${list(sd.fixes.map((c) => ({ ...c, level: 'fix' })))}</ul>` : '');
    el.innerHTML = wallProps(id) + `
      <div class="legend"><i class="g"></i>works <i class="a"></i>works, worse <i class="r"></i>breaks something</div>
      <h4>Why is it here?</h4>${why ? sideTxt(why.minus, dirs[0]) + sideTxt(why.plus, dirs[1]) : ''}
      <div class="row"><button id="bDoor">Add door</button><button id="bWin">Add window</button><button id="bDelW">Delete</button></div>
      <p class="hint">Drag the wall to slide it, its ends to stretch it. Drag it off the plan to delete. Drag the small circle in a corner to round it. Double-click a wall for a door, Alt+double-click for a window.</p>`;
    wireWallProps(id);
    $('bDelW').onclick = delSelected;
    $('bDoor').onclick = () => addOpening('door', id); $('bWin').onclick = () => addOpening('window', id);
    return;
  }
  if (id && state.furn[id]) {
    const p = A.furn.find((x) => x.f.id === id), mine = A.checks.filter((c) => c.furn === id);
    el.innerHTML = `<h3>${p.def.name}</h3><p class="muted">${p.def.w} × ${p.def.d} in · in ${p.room ? p.room.name : 'no room'}</p>
      <h4>Clearances</h4><ul>${p.zones.map((z) => { const R = RULES[z.rule]; const st = z.state === 'hard' ? 'hard' : z.state === 'soft' ? 'soft' : 'fix';
        return `<li class="${st}">${esc(R.text)}: ${R.hard} in${R.soft > R.hard ? ` (comfortable ${R.soft})` : ''}<small>${esc(R.source)} · ${R.status}</small></li>`; }).join('')}</ul>
      ${mine.length ? `<h4>Issues</h4><ul>${mine.map((c) => `<li class="${c.level}">${esc(c.msg)}</li>`).join('')}</ul>` : ''}
      ${p.wake ? wakePanel(p) : ''}
      <div class="row"><button id="bRot">Rotate (R)</button><button id="bDelF">Delete</button></div>`;
    $('bRot').onclick = rotateSelected; $('bDelF').onclick = delSelected;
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
    el.innerHTML = `<h3>Door · ${wIn} in${w && w.bulge ? ' · in a curved wall' : w && !isAxis(w) ? ' · in an angled wall' : ''}</h3>
      ${g && !g.valid ? '<ul><li class="hard">It runs into a wall that joins this one, or off the end. Drag it clear.</li></ul>' : ''}
      <div class="row"><button id="bSw">Flip swing</button><button id="bHi">Flip hinge</button></div>
      <div class="row opts">${[24, 30, 32, 36].map((v) => `<button data-w="${v}" class="${v === wIn ? 'on' : ''}">${v} in</button>`).join('')}<button id="bDelD">Delete</button></div>
      <p class="hint">Drag the door along its wall, or onto another wall: it snaps to the middle of the clear stretch and to 2 in steps, with the distances shown. Arrow keys nudge it 2 in. Tap it to cycle the swing.${w && w.bulge ? ' The leaf is flat; the opening follows the curve, its jambs square to the wall.' : ''}</p>`;
    $('bSw').onclick = () => commit({ t: 'setDoor', id, set: { swing: -d.swing } });
    $('bHi').onclick = () => commit({ t: 'setDoor', id, set: { hinge: 1 - d.hinge } });
    el.querySelectorAll('[data-w]').forEach((b) => (b.onclick = () => resizeOpening('door', id, +b.dataset.w / CELL_IN)));
    $('bDelD').onclick = delSelected;
    return;
  }
  if (id && state.wins[id]) {
    const o = state.wins[id], g = (A.wins || []).find((x) => x.id === id), w = state.walls[o.wall], curved = w && w.bulge;
    el.innerHTML = `<h3>Window · ${Math.round(o.width * CELL_IN)} in${curved ? ' · in a curved wall' : ''}</h3>
      ${g && !g.valid ? '<ul><li class="hard">It runs into a wall that joins this one, or off the end. Drag it clear.</li></ul>' : ''}
      <div class="props">
        <label>Width<input id="nW" type="number" min="12" max="240" step="2" value="${Math.round(o.width * CELL_IN)}"><em>in</em></label>
        <label>Sill<input id="nS" type="number" min="0" max="90" step="1" value="${o.sill}"><em>in</em></label>
        <label>Head<input id="nH" type="number" min="24" max="${w ? wallH(w) : 96}" step="1" value="${o.head}"><em>in</em></label>
      </div>
      ${curved ? `<div class="row opts"><button id="gC" class="${o.glaze !== 'flat' ? 'on' : ''}">Curved glass</button><button id="gF" class="${o.glaze === 'flat' ? 'on' : ''}">Flat panes</button></div>` : ''}
      <div class="row"><button id="bDelN">Delete</button></div>
      <p class="hint">Drag the window along its wall, or onto another wall. Arrow keys nudge it 2 in.${curved ? ' Curved glass follows the wall; flat panes (36 in at most each) are cheaper to make.' : ''} ${state.shell.open ? 'A window in an outside wall gives the room its window, daylight and sun; one in an inside wall lets sight and sun through.' : 'A window in a drawn wall is glass inside the unit: it lets sight and sun through, but daylight depth still counts the shell\'s windows only.'}</p>`;
    const num = (el, f) => { el.onchange = () => { const v = parseFloat(el.value); if (!isNaN(v)) f(v); }; el.onkeydown = (e) => { if (e.key === 'Enter') el.blur(); }; };
    num($('nW'), (v) => resizeOpening('window', id, Math.max(12, Math.min(240, v)) / CELL_IN));
    num($('nS'), (v) => commit({ t: 'setWin', id, set: { sill: Math.max(0, Math.min(o.head - 12, v)) }, label: `Window sill ${v} in` }));
    num($('nH'), (v) => commit({ t: 'setWin', id, set: { head: Math.max(o.sill + 12, Math.min(w ? wallH(w) : 96, v)) }, label: `Window head ${v} in` }));
    if (curved) { $('gC').onclick = () => commit({ t: 'setWin', id, set: { glaze: 'curved' }, label: 'Curved glass' }); $('gF').onclick = () => commit({ t: 'setWin', id, set: { glaze: 'flat' }, label: 'Flat panes' }); }
    $('bDelN').onclick = delSelected;
    return;
  }
  // unit summary
  const issues = [...A.checks].filter((c) => c.tag !== 'access' || ui.lens.access).sort((a, b) => (a.level === 'hard' ? 0 : 1) - (b.level === 'hard' ? 0 : 1));
  const st = site();
  const sd = siteSt.data;
  el.innerHTML = `<h3>Site</h3>${sitePanel()}
    <div class="row">${sd || state.shell.open ? '' : `<select id="place" style="width:auto">${PLACES.map((pl, i) => `<option value="${i}" ${pl.place === st.place ? 'selected' : ''}>${pl.place}</option>`).join('')}</select>`}
    <button id="nL" class="rot" title="Turn north 45° anticlockwise" aria-label="Turn north 45° anticlockwise"><svg viewBox="0 0 20 20"><path d="M5 9a6 6 0 1 1 2 5M5 4v5h5"/></svg></button><span class="lab">${sd ? 'Turn the plan · ' : ''}Plan up faces ${compass(st.north)} (${Math.round(st.north)}°)</span><button id="nR" class="rot" title="Turn north 45° clockwise" aria-label="Turn north 45° clockwise"><svg viewBox="0 0 20 20"><path d="M15 9a6 6 0 1 0-2 5M15 4v5h-5"/></svg></button></div>
  <h3>Rooms</h3><ul class="rooms">${A.rooms.filter((r) => r.area >= 6).map((r) => `<li><span>${r.name}</span><b>${Math.round(r.area)} sf</b></li>`).join('')}</ul>
    <h3>Issues</h3>${issues.length ? `<ul class="issues">${issues.map((c) => `<li class="${c.level}" data-key="${c.key}">${esc(c.msg)}<small>${esc(RULES[c.rule]?.source || '')}${RULES[c.rule]?.status ? ' · ' + RULES[c.rule].status : ''}</small></li>`).join('')}</ul>` : '<p class="muted">No issues. Everything checks out.</p>'}`;
  if ($('place')) $('place').onchange = (e) => { const pl = PLACES[+e.target.value]; commit({ t: 'setSite', set: { ...pl }, label: `Location set to ${pl.place}` }); };
  wireSitePanel();
  const turn = (d) => { const n = (((st.north + d) % 360) + 360) % 360; commit({ t: 'setSite', set: { north: n }, label: `Set north: plan up faces ${compass(n)}` }); };
  $('nL').onclick = () => turn(-45); $('nR').onclick = () => turn(45);
  el.querySelectorAll('.issues li').forEach((li) => li.addEventListener('click', () => {
    const c = A.checks.find((x) => x.key === li.dataset.key); ui.flash = c.key; if (c.furn) ui.sel = c.furn; renderPanel(); paint();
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
  if (!d) return h + '<p class="muted">Find a real lot. Franklin and Hamilton Counties, Ohio (Columbus, Cincinnati) have parcels, building heights and pavement; anywhere else gets buildings and streets from OpenStreetMap.</p>';
  const L = d.lot, hb = d.summary.heights || {};
  const hTxt = ['measured', 'estimated', 'tagged', 'storeys', 'assumed'].filter((k) => hb[k]).map((k) => `${hb[k]} ${k === 'storeys' ? 'from storeys' : k}`).join(' · ');
  h += L ? `<div class="site-lot"><b>Lot ${esc(L.id)}</b><span>${esc(L.address || '')}</span><span>${fmt(L.area_m2)} m² · ${fmt(L.area_m2 * 10.7639)} sf${L.stated_acres ? ` · ${L.stated_acres.toFixed(3)} ac on record` : ''}</span><span class="muted">${esc(L.use || '')} · ${esc(L.basis)}</span></div>`
         : `<div class="site-lot"><b>No lot line</b><span>${esc(d.query.matched || '')}</span></div>`;
  h += `<ul class="rooms"><li><span>Buildings</span><b>${d.summary.buildings}</b></li><li class="sub"><span>${hTxt}</span></li><li><span>Streets · walks</span><b>${d.summary.roads} · ${d.summary.walks}</b></li>${d.summary.surfaces ? `<li><span>Mapped pavement areas</span><b>${d.summary.surfaces}</b></li>` : ''}<li><span>Parcels</span><b>${d.summary.parcels}</b></li></ul>`;
  h += `<div class="row opts site-act"><button id="siteFit">Fit the site</button><button id="siteMove" class="${ui.siteMove ? 'on' : ''}">${ui.siteMove ? 'Done moving' : 'Move the plan'}</button><button id="sitePick" class="${ui.sitePick ? 'on' : ''}">${ui.sitePick ? 'Click a parcel…' : 'Other lot'}</button><button id="siteClear">Remove</button></div>`;
  const notes = [...d.warnings, ...(ui.siteGeo?.notes || [])];
  if (notes.length) h += `<ul class="site-warn">${notes.map((w) => `<li>${esc(w)}</li>`).join('')}</ul>`;
  h += `<details class="site-src"><summary>Sources</summary><ul>${Object.values(d.sources).map((s) => `<li><b>${esc(s.name)}</b><small>${esc(s.licence)}${s.via ? ' · via ' + esc(s.via) : ''} · ${esc(s.accuracy)}</small></li>`).join('')}</ul><p class="muted">Heights: measured = county roof height; from storeys = storeys × ${d.assumptions.storey_m} m; assumed = no data (dashed outline, marked *). ${d.summary.surfaces ? 'Pavement, sidewalks and parking are the county’s mapped areas.' : 'Street widths are estimates' + (d.summary.pavement_edges ? '; the solid grey lines are the county’s real pavement edges.' : '.')}${d.origin.tz ? ` Sun: ${esc(d.origin.tz)} (${esc(d.origin.tz_basis || '')}).` : ''}</p></details>`;
  if (c.ops.length) h += `<div class="row site-hist"><button id="siteUndo" ${c.head ? '' : 'disabled'} title="Undo a site change">↶</button><button id="siteRedo" ${c.head < c.ops.length ? '' : 'disabled'} title="Redo a site change">↷</button><span class="muted">Site step ${c.head} / ${c.ops.length}${c.head ? ' · ' + esc(c.ops[c.head - 1].label || '') : ''}</span></div>`;
  return h;
}
function wireSitePanel() {
  const q = $('siteQ'); if (!q) return;
  $('siteGo').onclick = () => findSite(q.value);
  q.onkeydown = (e) => { if (e.key === 'Enter') findSite(q.value); e.stopPropagation(); };
  const on = (id, f) => { if ($(id)) $(id).onclick = f; };
  on('siteFit', () => { fitSite(); paint(); });
  on('siteMove', () => { ui.siteMove = !ui.siteMove; ui.sitePick = false; renderPanel(); });
  on('sitePick', () => { ui.sitePick = !ui.sitePick; ui.siteMove = false; renderPanel(); paint(); });
  on('siteClear', () => { ui.siteMove = ui.sitePick = false; siteOp({ t: 'clearSite', label: 'Removed the site' }); fit(); paint(); });
  on('siteUndo', () => { siteC.siteUndo(project); recompute(); });
  on('siteRedo', () => { siteC.siteRedo(project); recompute(); });
}

// The wall's own settings and how each of its ends is joined (read from the solved geometry).
const ENDTXT = (j, off, curved) => off ? 'join turned off: kept apart' : !j ? 'free end' : j.kind === 'T' ? 'tees into a wall' : j.kind === 'I' ? (curved ? 'runs on smoothly (tangent) into a wall' : 'runs straight on into a wall') :
  j.mode === 'miter' ? 'corner, mitred' : j.runs ? 'corner, butt: this wall runs through' : 'corner, butt: stops against the other wall';
function wallProps(id) {
  const w = state.walls[id], P = centerline(w), g = A.geo.walls.get(id), lenIn = Math.round(pathLength(P) * CELL_IN);
  const ang = Math.round(((-Math.atan2(w.y2 - w.y1, w.x2 - w.x1) * 180) / Math.PI + 360) % 180);
  const kind = w.bulge ? 'curved' : isAxis(w) ? '' : `${ang}°`;
  const sel = (e) => `<select data-end="${e}">${[['auto', 'Join: auto'], ['miter', 'Join: mitre'], ['butt', 'Join: butt (stop here)'], ['off', 'Join: off']].map(([v, t]) => `<option value="${v}" ${((w.join && w.join[e]) || 'auto') === v ? 'selected' : ''}>${t}</option>`).join('')}</select>`;
  return `<h3>Wall · ${ftIn(lenIn)}${kind ? ' · ' + kind : ''}</h3>
    <div class="props">
      <label>Thickness<input id="wT" type="number" min="2" max="24" step="0.5" value="${w.thick ?? DEF_T_IN}"><em>in</em></label>
      <label>Height<input id="wH" type="number" min="12" max="240" step="1" value="${w.height ?? DEF_H_IN}"><em>in</em></label>
      <label>Curve<input id="wB" type="number" step="1" value="${Math.round((w.bulge || 0) * CELL_IN)}"><em>in</em></label>
    </div>
    <div class="row"><button id="wRL" title="Turn 15° anticlockwise about its middle">Turn −15°</button><button id="wRR" title="Turn 15° clockwise about its middle">Turn +15°</button></div>
    <h4>Ends</h4><ul class="ends">${[0, 1].map((e) => `<li><span>${e ? 'End' : 'Start'} · ${ENDTXT(g?.ends[e], g?.off[e], !!(w.bulge || (g?.ends[e]?.with || []).some((x) => state.walls[x]?.bulge)))}</span>${sel(e)}</li>`).join('')}</ul>`;
}
function wireWallProps(id) {
  const w = state.walls[id], num = (el, f) => { el.onchange = () => { const v = parseFloat(el.value); if (!isNaN(v)) f(v); }; el.onkeydown = (e) => { if (e.key === 'Enter') el.blur(); }; };
  num($('wT'), (v) => commit({ t: 'editWall', id, set: { thick: Math.max(2, Math.min(24, v)) }, label: `Wall thickness ${v} in` }));
  num($('wH'), (v) => commit({ t: 'editWall', id, set: { height: Math.max(12, Math.min(240, v)) }, label: `Wall height ${v} in` }));
  num($('wB'), (v) => { const L = dist([w.x1, w.y1], [w.x2, w.y2]), b = Math.max(-L / 2, Math.min(L / 2, v / CELL_IN)); commit({ t: 'editWall', id, set: { bulge: b }, label: b ? 'Curved a wall' : 'Straightened a wall' }); });
  const turn = (deg) => {
    const m = [(w.x1 + w.x2) / 2, (w.y1 + w.y2) / 2], a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
    const r = (x, y) => [tidy(m[0] + (x - m[0]) * c - (y - m[1]) * s), tidy(m[1] + (x - m[0]) * s + (y - m[1]) * c)];
    const [x1, y1] = r(w.x1, w.y1), [x2, y2] = r(w.x2, w.y2);
    commit({ t: 'editWall', id, set: { x1, y1, x2, y2 }, label: `Turned a wall ${deg > 0 ? '+' : ''}${deg}°` });
  };
  $('wRL').onclick = () => turn(-15); $('wRR').onclick = () => turn(15);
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

function renderForks() {
  const el = $('forks'); if (!el) return;
  if (ui.sel) { el.innerHTML = ''; return; }
  const scrubbing = project.head < hist.branch(project).ops.length;
  el.innerHTML = `<h3>Ghost forks</h3>` + (scrubbing ? '<p class="muted">Suggestions appear at the latest step.</p>' :
    forks.length ? forks.map((f, i) => `<div class="fork"><b>${esc(f.label)}</b>
      ${f.fixes.slice(0, 2).map((x) => `<small class="fix">Fixes: ${esc(x)}</small>`).join('')}
      ${f.risers < 0 ? `<small class="fix">One riser fewer</small>` : ''}
      ${f.adds.slice(0, 1).map((x) => `<small class="soft">Costs: ${esc(x)}</small>`).join('')}
      <div class="row"><button data-apply="${i}">Apply</button><button data-forkwith="${i}">Fork with it</button></div></div>`).join('')
    : '<p class="muted">Looking for nearby moves that score better…</p>');
  el.querySelectorAll('[data-apply]').forEach((b) => (b.onclick = () => commit(forks[+b.dataset.apply].op)));
  el.querySelectorAll('[data-forkwith]').forEach((b) => (b.onclick = () => { const f = forks[+b.dataset.forkwith]; hist.fork(project, f.label); commit(f.op); }));
}

const metricCache = new Map();
function branchSummary(b) {
  const key = b.id + ':' + b.ops.length;
  if (!metricCache.has(key)) {
    const p = { ...project, current: b.id, head: b.ops.length };
    metricCache.set(key, analyze(hist.stateAt(p)));
  }
  return metricCache.get(key);
}
function renderBranches() {
  const el = $('branches'); if (!el) return;
  const rows = hist.tree(project);
  el.innerHTML = `<h3>Branches</h3><ul class="tree">${rows.map(({ b, depth }) => { const a = branchSummary(b);
      return `<li class="${b.id === project.current ? 'cur' : ''}" data-b="${b.id}" style="padding-left:${8 + depth * 14}px">
        <span>${depth ? '└ ' : ''}${esc(b.name)}</span><small>${a.header} · ${a.hard} problems · ${Math.round(a.metrics.efficiency * 100)}%</small>
        ${b.id !== 'main' ? `<button class="x" data-del="${b.id}" aria-label="Delete branch">×</button>` : ''}</li>`; }).join('')}</ul>
    <div class="row"><button id="bFork2">Fork here</button><button id="bBlank">Blank branch</button></div>
    <h3>Compare</h3><select id="cmp"><option value="">Compare this branch with…</option>${rows.filter(({ b }) => b.id !== project.current).map(({ b }) => `<option value="${b.id}" ${compareWith === b.id ? 'selected' : ''}>${esc(b.name)}</option>`).join('')}</select>
    <ul id="diff" class="diff"></ul>`;
  el.querySelectorAll('.tree li').forEach((li) => li.addEventListener('click', (e) => {
    if (e.target.dataset.del) { hist.removeBranch(project, e.target.dataset.del); recompute(); return; }
    hist.switchTo(project, li.dataset.b); ui.sel = null; recompute();
  }));
  $('bFork2').onclick = doFork;
  $('bBlank').onclick = () => { project.head = 0; hist.fork(project, 'blank'); recompute(); toast('A blank branch: the empty lot. Your other branches are kept.'); };
  $('cmp').onchange = (e) => { compareWith = e.target.value; renderDiff(); };
  renderDiff();
}
function renderDiff() {
  const el = $('diff'); if (!el) return;
  const other = project.branches[compareWith];
  if (!other) { el.innerHTML = ''; return; }
  el.innerHTML = hist.diffSentences(A, branchSummary(other)).map((t) => `<li>${esc(t)}</li>`).join('');
}

// ---------- timeline ----------
let playTimer = null;
function renderTimeline() {
  const b = hist.branch(project), n = b.ops.length, h = project.head;
  const t = $('scrub'); t.max = n; t.value = h;
  const open = state.shell.open, d = siteSt.data, where = !open ? 'test shell' : d ? (d.lot ? `lot ${d.lot.id}` : d.query.matched) : 'no site yet';
  const last = h > 0 ? describeOp(b.ops[h - 1], names) : open ? 'Empty lot' : 'Empty shell';
  $('stepLabel').textContent = `${h} / ${n} · ${last}`;
  $('crumb').textContent = `${where} / ${b.name} · step ${h}`;
  $('shellTag').textContent = !open ? 'Test shell, not a real site · 32′ × 26′ · 6 in grid' : d ? `${d.lot ? `Lot ${d.lot.id}${d.lot.address ? ' · ' + d.lot.address : ''}` : d.query.matched} · 6 in grid` : 'No site yet · 6 in grid';
  // no plan without a real site: the start card until a site is found (or something is already drawn)
  $('start').hidden = !open || !!d || b.ops.length > 0 || ui.in3d;
  $('pastHint').hidden = h >= n;
}
$('scrub').addEventListener('input', (e) => { project.head = +e.target.value; preview = null; recompute(); });
$('play').addEventListener('click', () => {
  if (playTimer) { stopPlay(); return; }
  if (project.head >= hist.branch(project).ops.length) project.head = 0;
  playIcon(true);
  playTimer = setInterval(() => {
    if (project.head >= hist.branch(project).ops.length) { stopPlay(); return; }
    project.head++; recompute();
  }, 450);
});

const PLAY = '<svg viewBox="0 0 20 20"><path d="M6 4l10 6-10 6z"/></svg>', PAUSE = '<svg viewBox="0 0 20 20"><path d="M5 4h3v12H5zM12 4h3v12h-3z"/></svg>';
function playIcon(on) { const b = $('play'); b.innerHTML = on ? PAUSE : PLAY; b.title = on ? 'Pause' : 'Play the story'; }
function stopPlay() { clearInterval(playTimer); playTimer = null; playIcon(false); }

// ---------- lenses & buttons ----------
function setLens(k, on) { ui.lens[k] = on; document.querySelector(`[data-lens="${k}"]`)?.classList.toggle('on', on); recompute({ keepForks: true }); }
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
  $('view3d').hidden = !ui.in3d; $('b3d').classList.toggle('on', ui.in3d); $('bCut').hidden = !ui.in3d; $('bExp').hidden = !ui.in3d; showInk();
  if (ui.in3d) { v3d ||= create3DLazy(); if (!v3d) { ui.in3d = false; $('view3d').hidden = true; $('b3d').classList.remove('on'); $('bCut').hidden = true; $('bExp').hidden = true; showInk(); toast('3D is still loading, try again'); return; } } else v3d?.hide();
  renderAll(); showInk();
}
let create3DLazy = () => null;
$('b3d').onclick = toggle3D;
$('bCut').onclick = () => { ui.cut = !ui.cut; $('bCut').classList.toggle('on', ui.cut); renderAll(); };
// drawing style: style + ink + paper + detail are independent choices (style.js); the 3D view and the 2D sheet share them
let SS = loadStyle(); ui.look = buildLook(SS);
const applyStyle = (patch) => { SS = { ...SS, ...patch }; ui.look = buildLook(SS); saveStyle(SS); v3d?.setStyle(SS); syncStyle(); renderAll(); };
const fillSel = (id, order, table) => { $(id).innerHTML = order.map((k) => `<option value="${k}">${table[k].label}</option>`).join(''); };
fillSel('stStyle', STYLE_ORDER, STYLES); fillSel('stDetail', DETAIL_ORDER, DETAILS);
function syncStyle() {
  const L = ui.look; $('stStyle').value = SS.style; $('stDetail').value = SS.detail; $('stInk').value = hexStr(L.accent); $('stPaper').value = hexStr(L.paper);
  $('stLine').value = Math.round(L.lw * 100); $('stHatch').value = Math.round(L.F.hatch * 100); $('stShadow').checked = !!L.F.shadows; $('stSecRow').hidden = $('stSec2').hidden = !ui.sheet; $('stSecOn').checked = ui.section; $('bStyle').textContent = 'Style · ' + L.label.split(' ')[0];
}
const showInk = () => { const on = ui.in3d || ui.sheet; $('bStyle').hidden = !on; if (!on) $('sty').hidden = true; syncStyle(); };
$('bStyle').onclick = () => { $('sty').hidden = !$('sty').hidden; $('bStyle').classList.toggle('on', !$('sty').hidden); };
$('stStyle').onchange = (e) => applyStyle({ style: e.target.value });
$('stDetail').onchange = (e) => applyStyle({ detail: e.target.value, hatch: null });
$('stInk').oninput = (e) => applyStyle({ ink: parseInt(e.target.value.slice(1), 16) });
$('stPaper').oninput = (e) => applyStyle({ paper: parseInt(e.target.value.slice(1), 16) });
$('stLine').oninput = (e) => applyStyle({ lineScale: e.target.value / 100 });
$('stHatch').oninput = (e) => applyStyle({ hatch: e.target.value / 100 });
$('stShadow').onchange = (e) => applyStyle({ shadows: e.target.checked });
$('stSecOn').onchange = (e) => { ui.section = e.target.checked; fit(); renderAll(); };
$('stSec').oninput = (e) => { ui.secPct = +e.target.value; renderAll(); };
$('stReset').onclick = () => applyStyle({ ...defaultStyle(), style: SS.style, detail: STYLES[SS.style].detail });
$('bExp').onclick = () => { if (!v3d) return; const on = !v3d.exploded(); v3d.setExploded(on); $('bExp').classList.toggle('on', on); };
$('bSheet').onclick = () => {
  ui.sheet = !ui.sheet; document.body.classList.toggle('sheet', ui.sheet); $('bSheet').classList.toggle('on', ui.sheet);
  const r = document.documentElement.style; if (ui.sheet) { r.setProperty('--L', '0px'); r.setProperty('--R', '0px'); } else { r.removeProperty('--L'); r.removeProperty('--R'); }
  placeLenses(); fit(); showInk(); renderAll();
};
$('bShot').onclick = () => { if (!ui.in3d) { const a = document.createElement('a'); a.href = cv.toDataURL('image/png'); a.download = 'stroom-plan.png'; a.click(); return; } if (!v3d) return; const a = document.createElement('a'); a.href = v3d.exportPNG('Stroom · test shell'); a.download = 'stroom-render.png'; a.click(); };
$('bUndo').onclick = doUndo;
$('bRedo').onclick = doRedo;
$('bFit').onclick = () => { fit(); paint(); };
$('bExport').onclick = () => {
  const blob = new Blob([JSON.stringify({ graph: state, project }, null, 2)], { type: 'application/json' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `stroom-${hist.branch(project).name.replace(/\W+/g, '-')}.json`; a.click();
};
$('bImport').onclick = () => $('file').click();
$('file').onchange = async (e) => {
  const f = e.target.files[0]; if (!f) return;
  try {
    const data = JSON.parse(await f.text()); const p = data.project || data;
    if (!p.branches || !p.shell || !p.branches.main) throw new Error('shape');
    project = p; siteC.compartments(project); siteKey = ''; ui.sel = null; recompute(); toast('Project imported');
  } catch { toast("That file isn't a Stroom project"); }
};

// ---------- misc ----------
function toast(t) { const el = $('toast'); el.textContent = t; el.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('show'), 2600); }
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

import('./view3d.js').then((m) => { create3DLazy = () => m.create3D($('view3d')); }).catch(() => { create3DLazy = () => null; });

buildTray();
state = hist.stateAt(project);
recompute(); fit(); paint();
// the start card: find the site first
{
  const go = () => { const v = $('startQ').value.trim(); if (v) findSite(v); };
  $('startGo').onclick = go;
  $('startQ').onkeydown = (e) => { if (e.key === 'Enter') go(); e.stopPropagation(); };
}
window.__rg = { get project() { return project; }, set project(p) { project = p; }, get A() { return A; }, get state() { return state; }, ui, view, commit, recompute, undo: doUndo, redo: doRedo, setTool, toCell, snapPoint };
