// Turns a state into everything the editor shows: rooms, tags, checks, walking reach,
// daylight and metrics. Pure function of the state; fast enough to run on every drag frame.
import { nearestOf } from './nearest.js';
import { clearShare, glassShare, rowsOf } from './infill.js';
import { underAt, eavesOf } from './roof.js';
import { useOf, occupants } from './spaces.js';
import { RULES, CELL_FT, cellsFor, kindOf, inOhio } from './rules.js';
import { CATALOG, place } from './catalog.js';
import { seatAll, sameHeight } from './sits.js';
import { besideOf, leafIn } from './joinery.js';
import { isOpen } from './pattern.js';
import { wallRange } from './model.js';
import { skinWalls } from './shellwalls.js';
import { boxOf, intersect, isAxis, wallOutline, centerline, solveWalls, ringArea, pathLength, pointAt, closest, wallT, wallH, wallHs, shellWalls, JOIN_EPS, CELL_IN, floorOf } from './walls.js';
import { doorClear, openingGeom, doorShape, facetPiece, polyHitsRect, stretches, frame, subPath, doorIn } from './openings.js';
import { glassAt } from './form.js';
import { sunAt, SEASONS, DEFAULT_SITE } from './sun.js';
import { shadowsOf, shadedBy } from './shade.js';
import { overhangAt, footprint, guardsOf } from './levels.js';
import { solidsInWay, leftOf } from './inway.js';
import { clearOf, closedIn, maybeGap, closing, gapSay } from './clearfloor.js';
import { overlapArea, overlapDepth, inPoly } from './stairs.js';
import { stairSense, between, bodies, under, isSpiral, PASS } from './staircheck.js';
import { endsUnder } from './stairwalls.js';
import { heightAt, heightOver, leftIn, lowOf } from './understair.js';
import { bodiesOf, standsIn, depthIn, TOL } from './solid.js';
import { inWords } from './units.js';
import { isBath, fixtures, judge, amount, forWhom } from './bath.js';
import { liftDoor, holds } from './lifts.js';
import { shapesOf } from './carve.js';
import { openUnder } from './roofgap.js';
import { roofsOver, openBeside, over as overAt } from './underroof.js';
import { goodOf } from './goods.js';
import { under as roofUnder } from './roofs.js';
import { sideSay } from './sideways.js';
import { ceilingFor, underside } from './lighting/ceiling.js';
import { lightAdvice } from './lighting/advice.js';
import { isLighting } from './lighting/lamps.js';
import { hasFrame, standing, needLintel, workOut, frameOf as membersOf, spot, nameOf, checkSay, pct, lowest, CHECK } from './structure.js';
import { wallsOver, whoRests } from './underbeam.js';
import { movingChecks } from './moving.js';
import { footOfMember, framingOf } from './framing.js';
import { shapeFoot, bentRoof } from './shapes.js';
import { standIns } from './standin.js';
import { overhead } from './dormer.js';
import { underFloor } from './follow.js';
import { ABOVE } from './model.js';
import { isIn } from './finish.js';
import { fmtIn } from './units.js';
import { solve as solveCase, KINDS as CASES, before, nameOf as caseName } from './casework.js';

// ---------- doors ----------
export function entryDoor(s) {
  const { w: W, h: H, entry: e } = s.shell;
  const m = { N: [false, 0, 1], S: [false, H, -1], W: [true, 0, 1], E: [true, W, -1] }[e.side];
  const g = { id: 'entry', kind: 'entry', entry: true, v: m[0], c: m[1], lo: e.at, hi: e.at + e.width, swing: m[2], hinge: 0, width: e.width, valid: true };
  const a = g.v ? [g.c, g.lo] : [g.lo, g.c], b = g.v ? [g.c, g.hi] : [g.hi, g.c];
  g.P = [a, b]; g.mid = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; g.n = g.v ? [1, 0] : [0, 1];
  return doorShape(g, a, b, g.v ? [g.swing, 0] : [0, g.swing]);
}

// doors and windows on any wall (openings.js); null if the host wall is gone
export const doorGeom = (s, d) => openingGeom(s, d, 'door');
export const winGeom = (s, d) => openingGeom(s, d, 'window');

// Glazed walls (2026-12-17). A wall of kind 'glass' (a glass partition, framed or frameless, a shower screen) or
// 'curtain' (a curtain wall: mullions at a set spacing, transoms at set heights) is glass from face to face, around
// any doors in it. It is still a wall: it bounds rooms, hosts doors and joins like any other; the analysis reads its
// glass as windows (sight and sun pass, an outside one gives daylight). Settings live on the wall: glass =
// { frame (in, 0 = frameless), div (in along the wall, curtain mullion spacing), transoms ([in above the floor]), mull (in, mullion
// width), glaze ('curved', the usual, or 'flat': straight panes on a curved wall) }.
// how far a straight pane from s0 to s1 leaves the path it stands on (cells)
function paneStray(F, s0, s1) {
  const p = F.at(s0).p, q = F.at(s1).p, L = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1; let d = 0;
  for (let k = 1; k < 16; k++) { const m = F.at(s0 + ((s1 - s0) * k) / 16).p; d = Math.max(d, Math.abs((q[0] - p[0]) * (m[1] - p[1]) - (q[1] - p[1]) * (m[0] - p[0])) / L); }
  return d;
}
export function glazing(s) {
  const out = [];
  for (const w of Object.values(s.walls)) {
    if (w.kind !== 'glass' && w.kind !== 'curtain') continue;
    const gl = w.glass || {}, curtain = w.kind === 'curtain', F = frame(w);
    for (const [a, b] of stretches(s, w.id, null, true)) {
      const o = { id: `gl:${w.id}:${Math.round(a * 1000)}`, wall: w.id, s: a, width: b - a, sill: 0, head: wallHs(s, w), glaze: gl.glaze || 'curved' };
      const g = winGeom(s, o); if (!g) continue;
      g.virtual = true; g.host = w.id; g.kindOf = w.kind;
      const frameIn = curtain ? (gl.mull ?? 2.5) : (gl.frame ?? 0);
      // mullions: the ends of the glass (a frame or a curtain wall), and every 'div' along a curtain wall
      const at = [];
      if (frameIn > 0) at.push(a, b);
      if (curtain) { const div = Math.max(12, gl.div ?? 60) / CELL_IN, n = Math.max(1, Math.round((b - a) / div)); for (let i = 1; i < n; i++) at.push(a + ((b - a) * i) / n); }
      at.sort((x, y) => x - y);
      if (at.length) { g.mullions = at.map((u) => F.at(u).p); g.mullT = at.map((u) => F.at(u).t); g.mullW = frameIn / CELL_IN; }
      if (curtain) {
        const cuts = [a, ...at.filter((u) => u > a + 1e-6 && u < b - 1e-6), b];
        // The wall's path is the design; the panels only divide it. Curved glass (the usual) follows the path from mullion to
        // mullion. Flat panes, when asked for, run straight between mullions, and strays says how far they leave the path.
        const flat = gl.glaze === 'flat' || !(F.arc || F.spline);
        g.panes = cuts.slice(1).map((u, i) => (flat ? [F.at(cuts[i]).p, F.at(u).p] : subPath(F, cuts[i], u, 1.5)));
        g.strays = flat && (F.arc || F.spline) ? Math.max(...cuts.slice(1).map((u, i) => paneStray(F, cuts[i], u))) * CELL_IN : 0;
        g.step = ((b - a) / (cuts.length - 1)) * CELL_IN;
        g.transoms = (gl.transoms ?? [84]).filter((h) => h > 0 && h < wallHs(s, w)); g.infill = gl; g.blind = clearShare(gl, g.transoms, wallHs(s, w) / 12) < 1e-6;
      }
      g.frameIn = frameIn;
      g.panesN = (g.panes?.length || 1) * ((g.transoms?.length || 0) + 1);
      g.areaSf = (((b - a) * CELL_IN * wallHs(s, w)) / 144) * (curtain ? glassShare(gl, g.transoms, wallHs(s, w) / 12) : 1);
      out.push(g);
    }
  }
  // where glass runs on from one wall into the next there is one mullion, not two on the same spot
  const ends = [];
  for (const g of out) if (g.mullions) {
    const keep = g.mullions.map((p, i) => {
      if (i && i < g.mullions.length - 1) return true;
      const t = g.mullT[i], twin = ends.some((e) => e.host !== g.host && Math.hypot(e.p[0] - p[0], e.p[1] - p[1]) < JOIN_EPS && Math.abs(e.t[0] * t[1] - e.t[1] * t[0]) < 0.05 && e.w >= g.mullW);
      if (!twin) ends.push({ p, t, host: g.host, w: g.mullW }); return !twin;
    });
    g.mullions = g.mullions.filter((_, i) => keep[i]); g.mullT = g.mullT.filter((_, i) => keep[i]);
  }
  return out;
}

// ---------- helpers ----------
function prefix2(cols, rows, get, ox = 0, oy = 0) {
  const P = new Int32Array((cols + 1) * (rows + 1)), C = cols + 1;
  for (let r = 0; r < rows; r++) {
    let run = 0;
    for (let c = 0; c < cols; c++) { run += get(c, r); P[(r + 1) * C + c + 1] = P[r * C + c + 1] + run; }
  }
  return (c0, r0, c1, r1) => {
    c0 -= ox; c1 -= ox; r0 -= oy; r1 -= oy;
    c0 = Math.max(0, c0); r0 = Math.max(0, r0); c1 = Math.min(cols, c1); r1 = Math.min(rows, r1);
    if (c1 <= c0 || r1 <= r0) return 0;
    return P[r1 * C + c1] - P[r0 * C + c1] - P[r1 * C + c0] + P[r0 * C + c0];
  };
}
const hits = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
const meets = (a, b) => a.x < b.x + b.w - TOL && a.x + a.w > b.x + TOL && a.y < b.y + b.h - TOL && a.y + a.h > b.y + TOL;      // true rectangles that share more than a rounding error
const bbox = (a, b) => { const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y); return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y }; };

function segRect(px, py, qx, qy, R) {
  let t0 = 0, t1 = 1; const dx = qx - px, dy = qy - py;
  for (const [p, q] of [[-dx, px - R.x], [dx, R.x + R.w - px], [-dy, py - R.y], [dy, R.y + R.h - py]]) {
    if (p === 0) { if (q < 0) return false; continue; }
    const t = q / p;
    if (p < 0) { if (t > t1) return false; if (t > t0) t0 = t; } else { if (t < t0) return false; if (t < t1) t1 = t; }
  }
  return t1 - t0 > 1e-6;
}

// ---------- the grid ----------
// The analysis runs on a grid of 6 in cells. In a test shell the grid is the shell. On a real site there is no shell:
// the building is whatever walls are drawn, and the grid is just big enough to hold them and the furniture, with room
// around them for the outside. Plan coordinates never change; ox, oy say where the grid starts.
const MARGIN = 16;
export function frameOf(s) {
  if (!s.shell.open) return { ox: 0, oy: 0, W: s.shell.w, H: s.shell.h };
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const at = (x, y, r = 0) => { x0 = Math.min(x0, x - r); y0 = Math.min(y0, y - r); x1 = Math.max(x1, x + r); y1 = Math.max(y1, y + r); };
  for (const w of Object.values(s.walls)) { const r = wallT(w) / 2 + 1; for (const p of centerline(w)) at(p[0], p[1], r); }
  const built = x0 !== Infinity; for (const f of Object.values(s.furn)) { if (f.grown && built) continue; const R = place(f).fp; at(R.x, R.y); at(R.x + R.w, R.y + R.h); }      // a tree in the yard is not part of the building: a wood round a house would make every step slow
  for (const c of Object.values(s.cases || {})) for (const p of c.pts) at(p[0], p[1], c.d / CELL_IN);
  if (x0 === Infinity) { x0 = -32; y0 = -26; x1 = 32; y1 = 26; }
  const ox = Math.floor(x0) - MARGIN, oy = Math.floor(y0) - MARGIN;
  return { ox, oy, W: Math.ceil(x1) + MARGIN - ox, H: Math.ceil(y1) + MARGIN - oy };
}

// the sun rays already followed, for the last few plans of walls asked about: [numbers that must match, room cells, rays]
const rayBooks = [];
function raysFor(solids, roomOf, size) {
  const nums = Float64Array.from([...size, ...solids.flat(2)]), same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
  let i = rayBooks.findIndex((b) => same(b.nums, nums) && same(b.rooms, roomOf));
  const book = i < 0 ? { nums, rooms: roomOf.slice(), rays: new Map() } : rayBooks.splice(i, 1)[0];
  if (book.rays.size > 400000) book.rays.clear();
  rayBooks.unshift(book); rayBooks.length = Math.min(rayBooks.length, 3); return book.rays;
}
const hostsOf = (s) => [...shellWalls(s.shell), ...Object.values(s.walls)].map((o) => ({ id: o.id, P: centerline(o), t: wallT(o) }));
// Could a piece stand in a wall? Quick, and never no when it does: its rectangle against each wall as a plain band, run on past an end as far as the wall
// it meets there can ask for. Only for the pieces it says yes to are the walls worked out in full. band: against the plain bands alone, ends as drawn.
function mayStandIn(p, hosts, solids, band = false) {
  const e = TOL / 2, R = p.stands || p.draw, x0 = R.x + e, y0 = R.y + e, x1 = R.x + R.w - e, y1 = R.y + R.h - e;
  for (const g of solids) if (g.foot?.length) { const b = (g.footBox ||= boxOf(g.foot.flat())); if (b[0] < x1 && b[2] > x0 && b[1] < y1 && b[3] > y0) return true; }
  const thick = (hosts.thick ||= Math.max(0, ...hosts.map((h) => h.t)));
  for (const h of hosts) {
    const b = (h.box ||= boxOf(h.P)), far = h.t / 2 + (band ? 0 : 4 * (h.t + thick)); if (b[0] - far > x1 || b[2] + far < x0 || b[1] - far > y1 || b[3] + far < y0) continue;
    for (let i = 1, n = h.P.length; i < n; i++) {
      const a = h.P[i - 1], c = h.P[i], m = i === 1 || i === n - 1 ? far : 0.6 * h.t; if ((a[0] < c[0] ? a[0] : c[0]) - m > x1 || (a[0] > c[0] ? a[0] : c[0]) + m < x0 || (a[1] < c[1] ? a[1] : c[1]) - m > y1 || (a[1] > c[1] ? a[1] : c[1]) + m < y0) continue;
      const L = Math.hypot(c[0] - a[0], c[1] - a[1]); if (L < 1e-9) continue;
      const d = [(c[0] - a[0]) / L, (c[1] - a[1]) / L], k = h.t / 2, bend = 0.05 * h.t, run = band ? [0, 0] : endRun(h, hosts), s0 = band ? 0 : i > 1 ? -bend : -run[0], s1 = band ? L : L + (i < n - 1 ? bend : run[1]);
      const along = [], off = []; for (const [x, y] of [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]) { along.push((x - a[0]) * d[0] + (y - a[1]) * d[1]); off.push((y - a[1]) * d[0] - (x - a[0]) * d[1]); }
      if (Math.max(...along) <= s0 || Math.min(...along) >= s1 || Math.max(...off) <= -k || Math.min(...off) >= k) continue;
      const q = [[s0, -k], [s1, -k], [s1, k], [s0, k]].map(([u, v]) => [a[0] + d[0] * u - d[1] * v, a[1] + d[1] * u + d[0] * v]), Q = boxOf(q); if (Q[0] < x1 && Q[2] > x0 && Q[1] < y1 && Q[3] > y0) return true;
    }
  }
  return false;
}
// how far past each of its ends a wall can reach: half of a wall it meets squarely, more where they meet at an angle
function endRun(h, hosts) {
  const n = h.P.length;
  return (h.run ||= [0, 1].map((e) => {
    const p = e ? h.P[n - 1] : h.P[0], q = e ? h.P[n - 2] : h.P[1], L = Math.hypot(p[0] - q[0], p[1] - q[1]) || 1, d = [(p[0] - q[0]) / L, (p[1] - q[1]) / L]; let run = 0;
    for (const o of hosts) {
      if (o === h) continue; const b = (o.box ||= boxOf(o.P)), k = o.t / 2 + JOIN_EPS + 1e-6; if (p[0] < b[0] - k || p[0] > b[2] + k || p[1] < b[1] - k || p[1] > b[3] + k) continue;
      const c = closest(o.P, p); if (c.d > k) continue; const a = o.P[c.seg], z = o.P[c.seg + 1], l = Math.hypot(z[0] - a[0], z[1] - a[1]) || 1, turn = Math.abs(d[0] * (z[1] - a[1]) - d[1] * (z[0] - a[0])) / l;
      run = Math.max(run, turn > 0.9999 ? o.t / 2 : turn < 0.05 ? 0.05 : 4 * (h.t + o.t));
    }
    return run;
  }));
}

// ---------- the walls, solved ----------
const upGeoms = (s, list = []) => list.map((o) => { const g = winGeom(s, o.base ? { ...o, mates: list } : o); if (g) { g.virtual = true; g.from = o.from; } return g; }).filter(Boolean);
// every opening in the walls of a level, and what is built on them
function openingsOf(s, opts = {}) {
  const doors = s.shell.open ? [] : [entryDoor(s)];
  for (const d of Object.values(s.doors)) { const g = doorGeom(s, d); if (g) doors.push(g); }
  // the doors the lifts cut on this level (lifts.js): openings in the walls, not doors a person placed
  const liftDoors = (opts.lifts || []).map((pl) => liftDoor(s, pl)).filter(Boolean);
  const wins = [], solids = [], niches = [];      // niches: recesses in a wall's face (niche.js), taken out of the wall by carve.js.
  // solids: bodies that stand on a wall's face. They cut nothing and bound no room
  for (const d of Object.values(s.wins || {})) { const g = winGeom(s, d); if (g) (g.kind === 'solid' ? solids : g.kind === 'niche' ? niches : wins).push(g); }
  wins.push(...glazing(s), ...upGeoms(s, opts.through));      // and the openings that come up from the levels below (through.js)
  // the doors in glazed openings (openings.js, doorIn): a way through like any door, but the wall is already open there
  // It is a way through only where its opening is really cut: an opening a wall runs across is not cut (openings.js), and the door in it
  // stands in solid wall. It keeps its place and its id, and comes back by itself when the opening is cut again.
  const cutHere = new Map(wins.filter((g) => !g.virtual).map((g) => [g.id, g.valid]));
  for (const o of Object.values(s.wins || {})) { const d = doorIn(o), T = d && d.deep != null ? wallT(s.walls[o.wall]) * CELL_IN : 0, g = d && doorGeom(s, T ? { ...d, off: (T / 2 - glassAt(o, T)) / CELL_IN } : d); if (g) { g.inside = o.id; g.virtual = true; if (!cutHere.get(o.id)) { g.valid = false; g.shut = true; } doors.push(g); } }
  return { doors, liftDoors, wins, solids, niches, all: [...doors.filter((g) => !g.inside), ...wins, ...solids, ...niches, ...liftDoors] };      // all: what the walls are cut by
}
// The walls worked out once (walls.js) and kept for the last few plans asked about, so moving furniture never works them out again. boxes: only what
// stands near these places is needed; then, if the whole plan is not at hand, just the walls around them are worked out.
const solvedBook = [], partBook = [];
function keptAt(book, key, make, most = 6) {
  const i = book.findIndex((b) => b.key === key), b = i < 0 ? { key, ...make() } : book.splice(i, 1)[0];
  book.unshift(b); book.length = Math.min(book.length, most); return b;
}
const wallKey = (s, opts) => JSON.stringify([s.shell, s.walls, s.doors, s.wins, s.clearH ?? null, opts.through || 0, opts.lifts || 0, s.roofs || 0, [...skinWalls(s)]]);      // the pitched roofs go along in what the walls solve to (walls.js)
const whole = (s, O, key) => keptAt(solvedBook, key, () => { const q = O(); return { geo: solveWalls(s, q.all), doors: q.doors }; });
// What stands in the way of a piece (solid.js), as a function of the places looked at. Without places: the whole plan. The walls round a place are kept
// by what they are themselves, so when one wall moves, only what is near that one is worked out again. ready(places): all of these at once, which is
// quicker than one after the other.
export function solidsOf(level, opts = {}, O = null, key = null) {
  const s = floorOf(level); O ||= () => openingsOf(s, opts); key ||= wallKey(s, opts);      // a dormer's walls stand on the roof: nothing on the floor meets them
  const full = () => { const b = whole(s, O, key); return (b.S ||= bodiesOf(b.geo, b.doors)); }, solved = () => solvedBook.some((b) => b.key === key); let L = null, m = 0;
  // A wall's shape hangs on the walls it meets, so those that meet just out of reach come along
  const round = (boxes) => {
    if (!L) { L = Object.values(s.walls).map((w) => [w, boxOf(centerline(w))]); m = 3 + 6 * Math.max(0.75, ...L.map(([w]) => wallT(w))); }
    const on = L.filter(([, b]) => boxes.some((q) => b[0] < q[2] + m && b[2] > q[0] - m && b[1] < q[3] + m && b[3] > q[1] - m)).map(([w]) => w), ids = new Set(on.map((w) => w.id)), its = (k) => Object.values(s[k] || {}).filter((o) => ids.has(o.wall));
    return { on, ids, key: JSON.stringify([s.shell, on, its('doors'), its('wins'), s.clearH ?? null, opts.through || 0, opts.lifts || 0, [...skinWalls(s)].filter((id) => ids.has(id))]) };
  };
  const part = ({ on, ids }) => { const q = O(); return { plan: key, ids, S: bodiesOf(solveWalls({ ...s, walls: Object.fromEntries(on.map((w) => [w.id, w])) }, q.all.filter((g) => g.entry || ids.has(g.wall))), q.doors) }; };
  const known = (a) => { const b = partBook.find((b) => b.key === a.key || (b.plan === key && [...a.ids].every((id) => b.ids.has(id)))); if (!b) return null; return keptAt(partBook, b.key, null, 48); };      // the same walls, or more of the same plan
  const at = (boxes = null) => { if (!boxes || solved()) return full(); const a = round(boxes); return a.on.length === L.length ? full() : (known(a) || keptAt(partBook, a.key, () => part(a), 48)).S; };
  at.ready = (boxes) => {
    if (solved()) return; const todo = boxes.map((b) => [b, round([b])]).filter(([, a]) => !known(a)); if (todo.length < 2) return;
    const all = round(todo.map(([b]) => b)); if (all.on.length === L.length) { full(); return; } const got = part(all); for (const [, a] of todo) keptAt(partBook, a.key, () => got, 48);
  };
  return at;
}
export const solidsNear = (s, opts = {}, boxes = null) => solidsOf(s, opts)(boxes);
// which pieces of a plan have to be looked at: (its place) => could it stand in a wall?
export function suspects(level, opts = {}) {
  const s = floorOf(level), hosts = hostsOf(s), solids = Object.values(s.wins || {}).some((o) => o.fill === 'solid') ? openingsOf(s, opts).solids : []; return (p) => mayStandIn(p, hosts, solids);
}

// ---------- main ----------
export function analyze(s, opts = {}) {
  const drawing = s; let solved = null; s = floorOf(s);      // the walls that stand on a roof bound no room and stand on no floor: they are worked out by themselves (dormer.js, upOf)
  const F = frameOf(s), { ox, oy } = F, W = F.W, H = F.H, N = W * H, open = !!s.shell.open;
  const vE = new Uint8Array((W + 1) * H), hE = new Uint8Array((H + 1) * W);
  for (let j = 0; j < H; j++) { vE[j] = 1; vE[W * H + j] = 1; }
  for (let i = 0; i < W; i++) { hE[i] = 1; hE[H * W + i] = 1; }
  const setSeg = (v, c, lo, hi, val) => {
    if (v) { c -= ox; lo -= oy; hi -= oy; } else { c -= oy; lo -= ox; hi -= ox; }
    lo = Math.max(0, lo);
    if (v) { if (c < 0 || c > W) return; hi = Math.min(H, hi); for (let j = lo; j < hi; j++) vE[c * H + j] = val; }
    else { if (c < 0 || c > H) return; hi = Math.min(W, hi); for (let i = lo; i < hi; i++) hE[c * W + i] = val; }
  };
  const walls = Object.values(s.walls);
  // square walls block the grid edges they sit on; angled and curved walls block every grid edge their path crosses
  const block = (k, arr) => { if (arr[k] === 0) arr[k] = 1; };
  const blockSeg = (a, b) => rasterSeg(a, b, block);
  // An angled or curved wall facet a-b separates two neighbouring cells when their centres lie on opposite sides of it
  // (a centre exactly on the line counts as the left side, so nothing leaks and no one-cell pockets are made) and the
  // line between the centres meets the facet itself. Then the grid edge between those cells is set.
  function rasterSeg(a, b, set) {
    a = [a[0] - ox, a[1] - oy]; b = [b[0] - ox, b[1] - oy];
    const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy; if (L2 < 1e-12) return;
    const sd = (x, y) => dx * (y - a[1]) - dy * (x - a[0]), side = (v) => (v >= -1e-9 ? 1 : -1);
    const cut = (px, py, qx, qy) => {
      const sp = sd(px, py), sq = sd(qx, qy); if (side(sp) === side(sq)) return false;
      const t = sp / (sp - sq), cx = px + (qx - px) * t, cy = py + (qy - py) * t, u = ((cx - a[0]) * dx + (cy - a[1]) * dy) / L2;
      return u >= -1e-9 && u <= 1 + 1e-9;
    };
    const x0 = Math.min(a[0], b[0]), x1 = Math.max(a[0], b[0]), y0 = Math.min(a[1], b[1]), y1 = Math.max(a[1], b[1]);
    for (let i = Math.max(1, Math.ceil(x0 - 0.5)); i <= Math.min(W - 1, Math.floor(x1 + 0.5)); i++)
      for (let j = Math.max(0, Math.floor(y0 - 0.5)); j <= Math.min(H - 1, Math.floor(y1 + 0.5)); j++)
        if (cut(i - 0.5, j + 0.5, i + 0.5, j + 0.5)) set(i * H + j, vE);
    for (let j = Math.max(1, Math.ceil(y0 - 0.5)); j <= Math.min(H - 1, Math.floor(y1 + 0.5)); j++)
      for (let i = Math.max(0, Math.floor(x0 - 0.5)); i <= Math.min(W - 1, Math.floor(x1 + 0.5)); i++)
        if (cut(i + 0.5, j - 0.5, i + 0.5, j + 0.5)) set(j * W + i, hE);
  }
  const hostsAll = hostsOf(s);
  for (const w of walls) {
    if (isAxis(w)) { const r = wallRange(w); setSeg(r.v, r.c, r.lo, r.hi, 1); }
    else { const P = reachJoins(w); for (let k = 1; k < P.length; k++) blockSeg(P[k - 1], P[k]); }
  }
  // An end drawn to another wall's face (inside its thickness) is run on to that wall's centreline, as walls.js does
  // for the drawing, so no slot is left between them for a room to leak through.
  function reachJoins(w) {
    const P = centerline(w).map((q) => q.slice()), n = P.length;
    for (const e of [0, 1]) {
      const p = e ? P[n - 1] : P[0], q = e ? P[n - 2] : P[1], L = Math.hypot(p[0] - q[0], p[1] - q[1]) || 1, d = [(p[0] - q[0]) / L, (p[1] - q[1]) / L];
      let ext = 0;
      for (const h of hostsAll) {
        if (h.id === w.id) continue;
        const b = (h.box ||= boxOf(h.P)), k0 = h.t / 2 + 0.1; if (p[0] < b[0] - k0 || p[0] > b[2] + k0 || p[1] < b[1] - k0 || p[1] > b[3] + k0) continue;
        const c = closest(h.P, p); if (c.d > h.t / 2 + JOIN_EPS || c.d < 1e-9) continue;
        const a0 = h.P[c.seg], b0 = h.P[c.seg + 1], ev = [b0[0] - a0[0], b0[1] - a0[1]], den = d[0] * ev[1] - d[1] * ev[0]; if (Math.abs(den) < 1e-9) continue;
        const k = ((a0[0] - p[0]) * ev[1] - (a0[1] - p[1]) * ev[0]) / den;
        if (k > 0 && k <= h.t / 2 + JOIN_EPS + 1e-6) ext = Math.max(ext, k);
      }
      if (ext) { p[0] += d[0] * ext; p[1] += d[1] * ext; }
    }
    return P;
  }
  const lifts = opts.lifts || [], O = openingsOf(s, opts), { doors, liftDoors, wins, solids, niches } = O;
  // a door opens the grid edges its wall blocked: on a square wall the edges it spans (rounded to whole cells),
  // on an angled or curved wall every edge its stretch of the path crosses
  const walkThrough = (g, val = 2) => {
    const force = (k, arr) => { arr[k] = val; };
    if (g.v != null && g.c === Math.round(g.c)) { const lo = Math.round(g.lo), hi = Math.round(g.hi); setSeg(g.v, g.c, lo, Math.max(hi, lo + 1), val); }
    else for (let k = 1; k < g.Pg.length; k++) rasterSeg(g.Pg[k - 1], g.Pg[k], force);
    for (const b of g.also || []) for (let k = 1; k < b.P.length; k++) rasterSeg(b.P[k - 1], b.P[k], force);
  };
  for (const g of doors) if (g.valid) walkThrough(g);

  // ---- rooms by flood fill ----
  // span: square feet of the grid it covers, from the middle of one wall to the middle of the next: enough to tell a closet from a hall. area: what is clear between the walls (clearfloor.js)
  const roomOf = new Int16Array(N).fill(-1), rooms = [], may = maybeGap(walls), clear = () => clearOf(whole(s, () => O, wallKeyed).geo, rooms, { W, ox, oy }, may);
  for (let start = 0; start < N; start++) {
    if (roomOf[start] >= 0) continue;
    const id = rooms.length, cells = [start]; roomOf[start] = id;
    let minI = W, maxI = 0, minJ = H, maxJ = 0;
    for (let h = 0; h < cells.length; h++) {
      const c = cells[h], i = c % W, j = (c / W) | 0;
      if (i < minI) minI = i; if (i > maxI) maxI = i; if (j < minJ) minJ = j; if (j > maxJ) maxJ = j;
      if (i + 1 < W && vE[(i + 1) * H + j] === 0 && roomOf[c + 1] < 0) { roomOf[c + 1] = id; cells.push(c + 1); }
      if (i > 0 && vE[i * H + j] === 0 && roomOf[c - 1] < 0) { roomOf[c - 1] = id; cells.push(c - 1); }
      if (j + 1 < H && hE[(j + 1) * W + i] === 0 && roomOf[c + W] < 0) { roomOf[c + W] = id; cells.push(c + W); }
      if (j > 0 && hE[j * W + i] === 0 && roomOf[c - W] < 0) { roomOf[c - W] = id; cells.push(c - W); }
    }
    rooms.push({ id, cells, span: cells.length * CELL_FT * CELL_FT, get area() { return clear().area[this.id]; }, minI, maxI, minJ, maxJ, windowCells: [], furn: [], tag: '', name: '', label: null });
  }
  // on a real site, any space that reaches the edge of the grid is outside, not a room
  if (open) {
    const keep = [], map = new Int16Array(rooms.length).fill(-1);
    for (const rm of rooms) if (!(rm.minI === 0 || rm.minJ === 0 || rm.maxI === W - 1 || rm.maxJ === H - 1)) { map[rm.id] = keep.length; rm.id = keep.length; keep.push(rm); }
    for (let c = 0; c < N; c++) roomOf[c] = map[roomOf[c]];
    rooms.length = 0; rooms.push(...keep);
  }
  const cellAt = (x, y) => { const i = Math.floor(x) - ox, j = Math.floor(y) - oy; return i >= 0 && j >= 0 && i < W && j < H ? j * W + i : -1; };
  const roomAt = (c) => (c >= 0 ? roomOf[c] : -1);
  // Which rooms an opening joins: the cells just either side of it, every half cell along it.
  // Calls back with (room on the n side, room on the other side, the point on the opening).
  const across = (g, cb) => {
    const L = pathLength(g.P), n = Math.max(2, Math.ceil(L * 2)), k = g.v != null ? 0.5 : Math.max(0.75, g.t / 2 + 0.5);
    for (let i = 0; i <= n; i++) {
      const u = Math.min(L - 0.25, Math.max(0.25, (L * i) / n)); let acc = 0, q = g.P[0];
      for (let m = 1; m < g.P.length; m++) { const l = Math.hypot(g.P[m][0] - g.P[m - 1][0], g.P[m][1] - g.P[m - 1][1]); if (acc + l >= u) { const f = (u - acc) / (l || 1); q = [g.P[m - 1][0] + (g.P[m][0] - g.P[m - 1][0]) * f, g.P[m - 1][1] + (g.P[m][1] - g.P[m - 1][1]) * f]; break; } acc += l; }
      const a = cellAt(q[0] + g.n[0] * k, q[1] + g.n[1] * k), b = cellAt(q[0] - g.n[0] * k, q[1] - g.n[1] * k);
      cb(roomAt(a), roomAt(b), q, a, b);
    }
  };
  // An arch or a wide opening with no glass, standing on the floor between two rooms, is a way from one to the other, as a door is. One in an outside
  // wall is left as it was: the entrance is the door a person places.
  const walkable = (g) => g.valid && isOpen(g) && !g.from && g.sill <= 0.05 && g.head >= RULES.wayTall.value;
  const ways = wins.filter((g) => { if (!walkable(g)) return false; let two = false; across(g, (ra, rb) => { if (ra >= 0 && rb >= 0 && ra !== rb) two = true; }); return two; });
  ways.forEach((g) => walkThrough(g));
  const windowPts = [];
  for (const win of s.shell.windows) for (let a = win.a; a < win.b; a++) {
    const [i, j, px, py] = win.side === 'N' ? [a, 0, a + 0.5, 0] : win.side === 'S' ? [a, H - 1, a + 0.5, H] : win.side === 'W' ? [0, a, 0, a + 0.5] : [W - 1, a, W, a + 0.5];
    const rm = rooms[roomOf[j * W + i]]; rm.windowCells.push(j * W + i); windowPts.push({ room: rm.id, x: px, y: py });
  }

  // ---- furniture ----
  const furn = Object.values(s.furn).map((f) => ({ f, ...place(f) }));
  const cases = Object.values(s.cases || {}).map((c) => ({ c, id: c.id, Q: solveCase(c), k: CASES[c.kind] || CASES.closet }));
  const clearAt = ceilingFor(s, (x, y) => rooms[roomAt(cellAt(x, y))] || null), tops = seatAll(furn, cases, clearAt);      // how high each piece stands, and on what (sits.js)
  const occ = new Int16Array(N).fill(-1);
  const checks = [];
  const add = (c) => checks.push(c);
  const walledV = () => prefix2(W + 1, H, (x, j) => (vE[x * H + j] === 1 ? 1 : 0), ox, oy), PV = walledV();
  const walledH = () => prefix2(W, H + 1, (i, y) => (hE[y * W + i] === 1 ? 1 : 0), ox, oy), PH = walledH();
  const wallInside = (R) => PV(R.x + 1, R.y, R.x + R.w, R.y + R.h) + PH(R.x, R.y + 1, R.x + R.w, R.y + R.h) > 0;
  const inBounds = (R) => R.x >= ox && R.y >= oy && R.x + R.w <= ox + W && R.y + R.h <= oy + H;

  furn.forEach((p, k) => {
    const R = p.foot || p.fp, D = p.stands;
    if (!p.flat && !p.host && !(p.z >= 48) && !(p.sits === 'wall' && p.din <= 2)) for (let j = Math.max(0, R.y - oy); j < Math.min(H, R.y + R.h - oy); j++) for (let i = Math.max(0, R.x - ox); i < Math.min(W, R.x + R.w - ox); i++) { const c = j * W + i; if (occ[c] < 0) occ[c] = k; }
    const clash = p.flat ? null : furn.find((q, i) => i < k && !q.flat && meets(q.stands, D) && sameHeight(p, q));      // by their true sizes: two pieces side by side may share a 6 in square and still not touch
    p.room = rooms[roomOf[Math.min(H - 1, Math.max(0, Math.floor(p.cy) - oy)) * W + Math.min(W - 1, Math.max(0, Math.floor(p.cx) - ox))]];
    if (p.room) p.room.furn.push(p);
    const at = { x: p.cx, y: p.cy };
    if (p.f.grown && s.shell.open && !inBounds(R)) { const x = Math.max(R.x, ox), y = Math.max(R.y, oy), w = Math.min(R.x + R.w, ox + W) - x, h = Math.min(R.y + R.h, oy + H) - y; if (w > 0 && h > 0 && wallInside({ x, y, w, h })) add({ key: `fp:${p.f.id}:wall`, level: 'hard', rule: 'overlap', msg: `${p.def.name} cuts through a wall`, at, furn: p.f.id }); }
    else if (!inBounds(R)) add({ key: `fp:${p.f.id}:out`, level: 'hard', rule: 'overlap', msg: `${p.def.name} sits outside the unit`, at, furn: p.f.id });
    if (clash) add({ key: `fp:${p.f.id}:clash`, level: 'hard', rule: 'overlap', msg: `${p.def.name} overlaps ${clash.def.name}`, at, furn: p.f.id });
  });
  // No part of a piece may be inside a wall (solid.js): its true size against the walls as they are drawn. A piece that is built into the wall says so itself.
  const nearWall = furn.filter((p) => !p.f.built && inBounds(p.foot || p.fp) && mayStandIn(p, hostsAll, solids)), wallKeyed = wallKey(s, opts), sizeOf = (p) => [p.stands.x, p.stands.y, p.stands.x + p.stands.w, p.stands.y + p.stands.h];
  if (nearWall.length) { const near = solidsOf(s, opts, () => O, wallKeyed); near.ready(nearWall.map((p) => sizeOf(p))); for (const p of nearWall) { const S = near([sizeOf(p)]); if (standsIn(S, p.stands, p.def.h)) add({ key: `fp:${p.f.id}:wall`, level: 'hard', rule: 'overlap', msg: `${p.def.name} stands ${inWords(depthIn(S, p.stands, p.def.h) * CELL_IN)} inside a wall`, at: { x: p.cx, y: p.cy }, furn: p.f.id }); } }
  // ---- stairs (stairs.js): this level's own (climbing up) and the ones arriving from the level below (their well) ----
  // Both are taken out of the floor a body walks on; furniture standing on them is a problem.
  const ownSt = opts.stairs || [], inSt = opts.stairsIn || [];
  const stairCell = new Uint8Array(N);
  for (const ring of [...ownSt.map((pl) => pl.outline), ...inSt.flatMap((pl) => pl.wells || [pl.outline])]) {
    const xs = ring.map((q) => q[0]), ys = ring.map((q) => q[1]);
    for (let j = Math.max(0, Math.floor(Math.min(...ys)) - oy); j < Math.min(H, Math.ceil(Math.max(...ys)) - oy); j++)
      for (let i = Math.max(0, Math.floor(Math.min(...xs)) - ox); i < Math.min(W, Math.ceil(Math.max(...xs)) - ox); i++)
        if (inPoly([i + ox + 0.5, j + oy + 0.5], ring)) stairCell[j * W + i] = 1;
  }
  // under a stair that climbs from here there is floor as well, where one can stand up under it (understair.js)
  const wellCell = Uint8Array.from(stairCell); for (const pl of inSt) for (const ring of pl.wells || [pl.outline]) { const [x0, y0, x1, y1] = boxOf(ring); for (let j = Math.max(0, Math.floor(y0) - oy); j < Math.min(H, Math.ceil(y1) - oy); j++) for (let i = Math.max(0, Math.floor(x0) - ox); i < Math.min(W, Math.ceil(x1) - ox); i++) if (inPoly([i + ox + 0.5, j + oy + 0.5], ring)) wellCell[j * W + i] = 2; }
  if (ownSt.length) for (let c = 0; c < N; c++) if (wellCell[c] === 1) { const h = heightAt(ownSt, (c % W) + 0.5 + ox, ((c / W) | 0) + 0.5 + oy); if (h != null && h >= PASS) stairCell[c] = 0; }
  // what stands under a stair and is not higher than it is there: null. Else how high it is there
  const feetIn = (v) => `${Math.floor(v / 12)} ft ${Math.max(0, Math.floor(v % 12))} in`, tooLow = (rings, z, top) => { let h = null; for (const r of rings) { const q = heightOver(ownSt, r, { over: z + 0.5 }); if (q && (h == null || q.h < h)) h = q.h; } return h == null || top <= h + 0.5 ? null : h; };
  furn.forEach((p) => {
    // a light on the wall beside a stair, and what hangs from the ceiling over a stair that comes up from below, stand on nothing here
    if (isLighting(p.f) && p.sits === 'wall' || p.sits === 'ceiling' && !ownSt.length) return;
    const S = p.stands, say = (rule, what) => add({ key: `fp:${p.f.id}:stair`, level: 'hard', rule, msg: `${p.def.name} ${what}`, at: { x: p.cx, y: p.cy }, furn: p.f.id }), R = p.foot || p.fp, exact = S && p.sits !== 'ceiling'; let on = false;
    if (exact && ownSt.length) { const z = p.z || 0, top = z + p.def.h, h = tooLow([[[S.x, S.y], [S.x + S.w, S.y], [S.x + S.w, S.y + S.h], [S.x, S.y + S.h]]], z, top); if (h > 12) return say('underStair', `is ${feetIn(top)} high, and the stair over it leaves ${feetIn(h)}`); on = h != null; }
    for (let j = Math.max(0, R.y - oy); j < Math.min(H, R.y + R.h - oy) && !on; j++) for (let i = Math.max(0, R.x - ox); i < Math.min(W, R.x + R.w - ox); i++) if (wellCell[j * W + i] > (exact ? 1 : 0)) { on = true; break; }
    if (on) say('overlap', `stands ${lifts.length && !(ownSt.length + inSt.length - lifts.length) ? 'in the lift shaft' : inSt.length && !ownSt.length ? 'over the stairwell' : 'on the stair'}`);
  });

  // ---- closets and cabinets drawn as one run (casework.js) ----
  // A run is taken out of the floor a body walks on, unless it hangs above head height. What it touches is measured on its true outline
  const thing = (o) => furn[o] || cases[o - furn.length], cellsOf = (ring, on) => { const [x0, y0, x1, y1] = boxOf(ring); for (let j = Math.max(0, Math.floor(y0) - oy); j < Math.min(H, Math.ceil(y1) - oy); j++) for (let i = Math.max(0, Math.floor(x0) - ox); i < Math.min(W, Math.ceil(x1) - ox); i++) if (inPoly([i + ox + 0.5, j + oy + 0.5], ring)) on(j * W + i); };
  if (cases.length) {
    const wallRings = [...(open ? [] : shellWalls(s.shell)), ...walls].flatMap((w) => wallOutline(centerline(w), wallT(w)));
    cases.forEach((p, k) => {
      const { c, Q } = p, name = caseName(c), top = (c.z || 0) + c.h, hob = c.fit?.some((f) => f.k === 'hob'), low = name.toLowerCase(), say = (key, level, rule, msg, at = p, more = {}) => add({ key: `case:${c.id}:${key}`, level, rule, msg, at: { x: at.cx, y: at.cy }, case: c.id, ...more });
      p.def = { name, h: top, tag: hob ? 'kitchen' : p.k.tag, wet: !!c.fit?.some((f) => f.k === 'sink') }; let far = 0; for (let i = 1; i < Q.n; i++) if (Q.L[i] > Q.L[far]) far = i;
      const mid = Q.n ? Q.at(far, Q.L[far] / 2, Q.D / 2) : c.pts[0] || [0, 0]; p.cx = mid[0]; p.cy = mid[1]; const B = Q.outline.length ? boxOf(Q.outline) : [mid[0], mid[1], mid[0], mid[1]]; p.fp = { x: Math.floor(B[0]), y: Math.floor(B[1]), w: Math.ceil(B[2]) - Math.floor(B[0]), h: Math.ceil(B[3]) - Math.floor(B[1]) };
      if (Q.say) { say('shape', 'hard', 'caseShape', `${name}: ${Q.say[0].toLowerCase()}${Q.say.slice(1)}`); p.cells = []; if (!Q.n) return; }
      const cells = (p.cells = []); if (!Q.say) for (const [p0, p1] of Q.spans) cellsOf(Q.band(-0.3, Q.D - 0.05, p0, p1), (i) => cells.push(i)); const hits = (R, deep) => Q.built.some((b) => overlapDepth(R, b) > deep); const ci = Math.floor(mid[0]) - ox, cj = Math.floor(mid[1]) - oy; p.room = ci >= 0 && cj >= 0 && ci < W && cj < H ? rooms[roomOf[cj * W + ci]] : undefined;
      if (p.room) { (p.room.cases ||= []).push(p); const inside = cells.filter((i) => roomOf[i] === p.room.id).length; p.share = inside / Math.max(1, p.room.cells.length); p.niche = p.share > 0.6; }
      { const h = ownSt.length && !Q.say ? tooLow(Q.built, c.z || 0, top) : null; if (h > 12) say('stair', 'hard', 'underStair', `${name} is ${feetIn(top)} high, and the stair over it leaves ${feetIn(h)}`); else if (h != null || cells.some((i) => wellCell[i] === 2)) say('stair', 'hard', 'overlap', `${name} stands on the stair or over its opening`); }
      if (hits(wallRings, 0.2)) say('wall', 'hard', 'overlap', `${name} cuts through a wall`);
      const Z = [c.z || 0, top]; for (const f of furn) { if (f.flat || f.f.hide || f.def.h <= Z[0] + 0.5 || Q.say) continue; const R = f.draw; if (hits([[[R.x, R.y], [R.x + R.w, R.y], [R.x + R.w, R.y + R.h], [R.x, R.y + R.h]]], 0.2)) say(f.f.id, 'hard', 'overlap', `${f.def.name} stands in the ${low}`, f, { furn: f.f.id }); }
      for (const o of cases.slice(0, k)) if (!Q.say && !o.Q.say && o.def.h > Z[0] + 0.1 && Z[1] > (o.c.z || 0) + 0.1 && hits(o.Q.built, 0.15)) say(o.id, 'hard', 'overlap', `${name} overlaps ${o.def.name === name ? 'another one' : `the ${o.def.name.toLowerCase()}`}`);
      for (const f of Q.fits) if (!f.ok) say(`fit${f.idx}`, 'hard', 'caseShape', `${{ sink: 'A sink', hob: 'A cooktop', gap: 'A gap for an appliance' }[f.k]} does not fit where it is on the ${low}`, p, { fit: f.idx });
      // across a door or an open doorway, in the way of a door leaf, in front of a window
      const facing = (g, deep) => { const a = g.P[0], b = g.P[g.P.length - 1], n = g.n || [-(b[1] - a[1]) / (Math.hypot(b[0] - a[0], b[1] - a[1]) || 1), (b[0] - a[0]) / (Math.hypot(b[0] - a[0], b[1] - a[1]) || 1)], t = g.t / 2; return [1, -1].map((k) => [[a[0] + n[0] * t * k, a[1] + n[1] * t * k], [b[0] + n[0] * t * k, b[1] + n[1] * t * k], [b[0] + n[0] * (t + deep) * k, b[1] + n[1] * (t + deep) * k], [a[0] + n[0] * (t + deep) * k, a[1] + n[1] * (t + deep) * k]]); };
      if (!Q.say) for (const g of [...doors, ...ways]) { if (!g.valid || !g.P || g.t == null || Z[0] >= (g.head || RULES.doorTall.value)) continue; const at = { cx: g.P[0][0] / 2 + g.P[g.P.length - 1][0] / 2, cy: g.P[0][1] / 2 + g.P[g.P.length - 1][1] / 2 }; if (!p.niche && facing(g, 1).some((q) => hits([q], 0.35))) say(`way:${g.id}`, 'hard', 'caseDoorway', `${name} stands across ${g.kind === 'window' || g.fill === 'none' ? 'an open doorway' : 'a door'}`, at); else if (g.arc && g.hingeP && hits([[g.hingeP, ...g.arc]], 0.2)) say(`swing:${g.id}`, 'hard', 'doorSwing', `A door swings into the ${low}`, at, { door: g.id }); }
      if (!Q.say) for (const g of wins) if (g.valid && g.P && g.fill !== 'none' && g.fill !== 'solid' && Z[0] < (g.head ?? 84) - 1 && Z[1] > (g.sill ?? 30) + 2 && facing(g, 1).some((q) => hits([q], 0.5))) say(`win:${g.id}`, 'soft', 'caseWindow', `${name} stands in front of a window`, { cx: g.P[0][0], cy: g.P[0][1] });
    });
    cases.forEach((p, k) => { if ((p.c.z || 0) < 78) for (const i of p.cells) if (occ[i] < 0) occ[i] = furn.length + k; });
  }

  // ---- room tags ----
  // A small room entered through a door in a glass partition (a shower enclosure, a glazed WC) belongs to the room
  // it opens into: its fixtures count for that room's name (a bath with a glass shower is a full bath).
  const encl = new Map();
  for (const g of doors) if (g.valid && !g.entry && s.walls[g.wall]?.kind === 'glass') across(g, (ra, rb) => {
    if (ra < 0 || rb < 0 || ra === rb) return;
    const [a, b] = rooms[ra].span <= rooms[rb].span ? [ra, rb] : [rb, ra];
    if (rooms[a].span <= 40) encl.set(a, b);
  });
  const own = (rm, tag) => rm.furn.some((p) => p.def.tag === tag) || !!rm.cases?.some((p) => p.def.tag === tag);
  const has = (rm, tag) => own(rm, tag) || [...encl].some(([a, b]) => b === rm.id && own(rooms[a], tag));
  for (const rm of rooms) {
    let tag;
    if (encl.has(rm.id)) tag = own(rm, 'shower') || own(rm, 'tub') || has(rooms[encl.get(rm.id)], 'toilet') ? 'Shower' : 'Enclosure';
    else if (has(rm, 'toilet')) tag = has(rm, 'shower') || has(rm, 'tub') || [...encl.values()].includes(rm.id) ? 'Bath' : 'Half bath';
    else if (has(rm, 'bed')) tag = 'Bedroom';
    else if (has(rm, 'kitchen')) tag = has(rm, 'sofa') ? 'Living + kitchen' : has(rm, 'dining') ? 'Kitchen + dining' : 'Kitchen';
    else if (has(rm, 'sofa')) tag = has(rm, 'dining') ? 'Living + dining' : 'Living';
    else if (has(rm, 'dining')) tag = 'Dining';
    else if (has(rm, 'desk')) tag = 'Study';
    else if (rm.span <= 30 || !rm.furn.length && rm.cases?.some((p) => p.c.kind === 'closet') && rm.cases.reduce((a, p) => a + (p.share || 0), 0) >= 0.25) tag = 'Closet';
    else tag = 'Hall';
    rm.tag = tag;
    rm.habitable = /Bedroom|Living|Kitchen|Dining|Study/.test(tag);
  }
  // what a person said about a room wins over what its furniture suggests (spaces.js)
  const tagFor = new Map();
  for (const t of Object.values(s.rooms || {})) { const id = roomAt(cellAt(t.x, t.y)); if (id >= 0 && !tagFor.has(id)) tagFor.set(id, t); }
  for (const rm of rooms) {
    const t = tagFor.get(rm.id); if (!t) continue;
    rm.said = t; rm.given = t.name || null;
    if (t.use) { rm.tag = t.use; rm.out = !!useOf(t.use)?.out; rm.people = occupants(rm.area, t.use); }
    if (t.open && !opts.ground) { rm.open = true; for (const c of rm.cells) stairCell[c] = 2; if (!t.use) rm.tag = 'Open to below'; }
    rm.habitable = !rm.open && /^(Bedroom|Living|Living \+ kitchen|Kitchen|Kitchen \+ dining|Living \+ dining|Dining|Study)$/.test(rm.tag);
  }
  // a guard with the outside behind it bounds a terrace or a balcony: outdoors, unless the person says otherwise
  for (let more = walls.some((w) => w.kind === 'guard'); more;) {
    more = false;
    for (const w of walls) {
      if (w.kind !== 'guard') continue; const P = centerline(w), T = pathLength(P);
      for (let m = 1; m < 8; m++) {
        const q = pointAt(P, m / 8), i = closest(P, q).seg + 1, a = P[i - 1], b = P[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, n = [-(b[1] - a[1]) / L, (b[0] - a[0]) / L];
        const R = [1.2, -1.2].map((k) => rooms[roomAt(cellAt(q[0] + n[0] * k, q[1] + n[1] * k))]);
        for (const [r, o] of [R, [R[1], R[0]]]) if (r && !r.out && !r.open && !r.said?.use && (!o || o.out)) { r.out = true; r.habitable = false; if (r.tag === 'Hall' || r.tag === 'Closet') r.tag = 'Terrace'; more = true; }
      }
    }
  }
  // now that it is known what is outdoors: a light on a porch or a terrace is on the underside of what is over it
  for (const p of furn) if (p.sits === 'ceiling' && isLighting(p.f) && p.room?.out) p.z = Math.max(0, clearAt(p) - p.def.h);
  // glass in an exterior wall gives a room its window and its daylight. Outside is off the plan, or a terrace, balcony or
  // courtyard: an outdoor space is not an indoor room because a guard runs round it
  if (open) for (const g of wins) if (g.valid && !g.blind) across(g, (ra, rb, q, a, b) => {
    const oa = ra < 0 || rooms[ra].out, ob = rb < 0 || rooms[rb].out; if (oa === ob) return;
    const r = oa ? rb : ra, c = oa ? b : a; if (rooms[r].open) return;
    rooms[r].windowCells.push(c); windowPts.push({ room: r, x: q[0], y: q[1] });
  });
  const counts = {}, seen = {};
  for (const rm of rooms) if (!rm.given) counts[rm.tag] = (counts[rm.tag] || 0) + 1;
  for (const rm of [...rooms].sort((a, b) => a.minJ - b.minJ || a.minI - b.minI)) {
    if (rm.given) { rm.name = rm.given; continue; }
    seen[rm.tag] = (seen[rm.tag] || 0) + 1;
    rm.name = counts[rm.tag] > 1 ? `${rm.tag} ${seen[rm.tag]}` : rm.tag;
  }

  // ---- rooms under a stair: how high they are there (understair.js) ----
  if (ownSt.length) for (const rm of rooms) if (!rm.open && !rm.out) { const q = lowOf(ownSt.filter((x) => !x.lift && !x.esc), rm.cells.filter((c) => wellCell[c] === 1), (c) => [(c % W) + 0.5 + ox, ((c / W) | 0) + 0.5 + oy], RULES.slopeCeil.low); if (q) rm.under = { ...q, share: q.share * rm.cells.filter((c) => wellCell[c] === 1).length / rm.cells.length }; }

  // ---- solids that stand in a door, or in an opening one walks through (inway.js): it is then no way in ----
  const inWay = solidsInWay(s), barred = new Map();
  if (inWay.length) for (const g of [...doors, ...ways]) if (g.valid && !g.entry) {
    const q = leftOf(g, inWay); if (!q || q.wide - q.free <= RULES.doorSolid.value) continue; const none = q.free < RULES.doorSolid.least; if (none) barred.set(g, q.by.what);
    add({ key: `door:${g.id}:solid`, level: none ? 'hard' : 'soft', rule: 'doorSolid', msg: `${q.by.what} stands in ${g.kind === 'window' ? 'an opening' : 'a door'}: ${none ? 'no way through' : `${Math.round(q.free)} of ${Math.round(q.wide)} in left`}`, at: { x: g.mid[0], y: g.mid[1] }, [g.kind === 'window' ? 'win' : 'door']: g.id, shape: q.by.id });
  }

  // ---- door graph & sealed rooms ----
  const adj = rooms.map(() => new Set());
  let entryRoom = -1;
  const front = [];          // on a real site: doors between a room and the outside, with the side they open into
  for (const g of doors) {
    if (!g.valid || barred.has(g)) continue;
    if (g.entry) {
      for (let t = g.lo; t < g.hi; t++) { const c = g.v ? cellAt(g.c === 0 ? 0.5 : g.c - 0.5, t + 0.5) : cellAt(t + 0.5, g.c === 0 ? 0.5 : g.c - 0.5); if (c >= 0) entryRoom = roomOf[c]; }
      continue;
    }
    let ext = null;
    across(g, (ra, rb) => {
      if (ra === rb) return;
      if (ra >= 0 && rb >= 0) { adj[ra].add(rb); adj[rb].add(ra); }
      else if (open && !ext) ext = { g, room: ra >= 0 ? ra : rb, inward: ra >= 0 ? 1 : -1 };
    });
    if (ext) { g.front = true; front.push(ext); }
  }
  for (const g of ways) if (!barred.has(g)) across(g, (ra, rb) => { if (ra >= 0 && rb >= 0 && ra !== rb && !rooms[ra].open && !rooms[rb].open) { adj[ra].add(rb); adj[rb].add(ra); } });
  if (open && front.length) entryRoom = front[0].room;
  const linked = new Set(entryRoom >= 0 ? [entryRoom] : []);
  for (const f of front) linked.add(f.room);
  const q = [...linked];
  while (q.length) { const r = q.shift(); for (const n of adj[r]) if (!linked.has(n)) { linked.add(n); q.push(n); } }
  // an upper level (opts.upper) is reached by a stair, not by a door to the outside. A stair arriving from below
  // (opts.stairsIn) is its way in: the rooms are reached from where it lands. With none yet, that is said once, softly,
  // and the rooms are counted as reached.
  const arrivals = inSt.filter((pl) => !pl.lift || pl.stop).map((pl) => {
    const q = [pl.arrive.mid[0] + pl.arrive.dir[0] * 0.75, pl.arrive.mid[1] + pl.arrive.dir[1] * 0.75], c = cellAt(q[0], q[1]);
    return { pl, q, room: c >= 0 ? roomOf[c] : -1 };
  });
  if (opts.upper && arrivals.length) {
    for (const a of arrivals) if (a.room >= 0 && !linked.has(a.room)) { linked.add(a.room); q.push(a.room); }
    while (q.length) { const r = q.shift(); for (const n of adj[r]) if (!linked.has(n)) { linked.add(n); q.push(n); } }
  } else if (opts.upper) {
    for (const rm of rooms) linked.add(rm.id);
    if (rooms.some((rm) => rm.span >= 4)) add({ key: 'level:stair', level: 'soft', rule: 'stairUp', msg: 'No stair reaches this level yet: draw one on the level below (T)', at: centre(rooms.reduce((a, b) => (b.span > a.span ? b : a)), F) });
  }
  for (const rm of rooms) {
    rm.doorCount = adj[rm.id].size + (open ? front.filter((f) => f.room === rm.id).length : rm.id === entryRoom ? 1 : 0);
    if (!linked.has(rm.id) && rm.span >= 4 && !rm.open && rm.tag !== 'Shaft') add({ key: `room:${rm.name}:door`, level: 'hard', rule: 'roomDoor', msg: open && !front.length && !opts.upper && !barred.size ? `${rm.name}: no door to the outside yet` : `${rm.name} has no way in`, at: centre(rm, F) });
  }

  // ---- a gap between two walls that the grid takes for closed: the room is there by name, but its floor runs out through it (clearfloor.js) ----
  if (may) for (const g of clear().gaps) { const op = closing(s, g); add({ key: `gap:${g.w.id}:${g.e}`, level: g.rooms.length ? 'hard' : 'soft', rule: 'wallGap', msg: gapSay(g, g.rooms.map((i) => rooms[i].name).filter(Boolean)), at: { x: (g.p[0] + g.c[0]) / 2, y: (g.p[1] + g.c[1]) / 2 }, wall: g.w.id, ...(op ? { fix: { say: 'Close the gap', op } } : {}) }); }

  // ---- a wall standing in a door: measured over whole footprints, because 'valid' only asks whether a centreline crosses it ----
  // (an entrance in an opening too: doorIn gives its own place and width)
  for (const g of doors) {
    const d = !g.entry && !g.shut && (g.inside ? doorIn(s.wins[g.inside]) : g.kind === 'door' && s.doors[g.id] && leafIn(s.doors[g.id])), c = d && doorClear(s, d); if (!c || !c.by.length || (d.width - c.clear) * CELL_IN <= RULES.doorWall.value) continue;
    const left = g.valid ? Math.round(c.clear * CELL_IN) : 0;      // a door that is not valid is not cut at all
    add({ key: `door:${g.id}:wall`, level: left < 1 ? 'hard' : 'soft', rule: 'doorWall', msg: left < 1 ? 'A wall stands in a door: no way through' : `A wall stands in a door: ${left} of ${Math.round(d.width * CELL_IN)} in left`, at: { x: g.mid[0], y: g.mid[1] }, door: g.id });
  }

  // ---- an entrance in an opening that is not cut ----
  for (const g of doors) if (g.shut) add({ key: `shut:${g.id}`, level: 'hard', rule: 'openClash', msg: 'An entrance stands in an opening that is not cut: there is no way through it', at: { x: g.mid[0], y: g.mid[1] }, win: g.inside });

  // ---- a shape between outlines that can't be made: the opening is cut plain meanwhile ----
  for (const g of [...wins, ...solids, ...niches]) if (g.form?.why && g.valid !== (g.kind === 'solid' || g.kind === 'niche')) add({ key: `form:${g.id}`, level: 'hard', rule: 'openClash', msg: g.kind === 'niche' ? `A niche is not cut: ${g.form.why}` : g.kind === 'solid' ? `A solid on a wall is not made: ${g.form.why}` : `An opening's other outline is not used: ${g.form.why}. It is cut plain`, at: { x: g.mid[0], y: g.mid[1] }, win: g.id });

  // ---- openings that run into each other, or a window across a wall that meets its own (it is then not cut) ----
  {
    const by = new Map(), span = (g) => (g.from ? [g.sill, g.head] : g.kind === 'window' ? [s.wins[g.id].sill ?? 0, s.wins[g.id].head] : [0, 80]);
    for (const g of [...doors, ...wins]) if (g.from || !g.entry && !g.virtual && (s.doors[g.id] || s.wins[g.id])) { if (!by.has(g.wall)) by.set(g.wall, []); by.get(g.wall).push(g); }
    for (const G of by.values()) {
      G.sort((a, b) => a.s0 - b.s0);
      for (let i = 0; i < G.length; i++) {
        const a = G[i], A0 = span(a); if (a.from && !a.valid) add({ key: `cross:${a.id}`, level: 'hard', rule: 'openClash', msg: `A tall opening from ${a.from.name} meets a wall that crosses it here: this wall is not cut`, at: { x: a.mid[0], y: a.mid[1] } }); else if (a.kind === 'window' && !a.valid) add({ key: `cross:${a.id}`, level: 'hard', rule: 'openClash', msg: 'A window runs across a wall or past the end of its own: it is not cut', at: { x: a.mid[0], y: a.mid[1] }, win: a.id });
        for (let j = i + 1; j < G.length && G[j].s0 < a.s1 - 0.05; j++) { const b = G[j], B0 = span(b); if (Math.min(A0[1], B0[1]) - Math.max(A0[0], B0[0]) > 0.5) add({ key: `clash:${a.id}:${b.id}`, level: 'hard', rule: 'openClash', msg: `Two openings overlap in one wall: ${[a, b].map((q) => (q.from ? `one from ${q.from.name}` : q.kind === 'window' ? 'a window' : 'a door')).join(' and ')}`, at: { x: b.mid[0], y: b.mid[1] }, win: a.id }); }
      }
    }
  }

  // ---- rooms with no floor (open to below): nothing stands there, and no door may lead into the drop ----
  if (rooms.some((r) => r.open)) {
    for (const g of doors) if (g.valid && !g.entry) { let into = null; across(g, (ra, rb) => { if (ra !== rb) into ||= [ra, rb].map((r) => rooms[r]).find((r) => r?.open); }); if (into) add({ key: `open:${g.id}`, level: 'hard', rule: 'openEdge', msg: `A door leads into ${into.name}, where there is no floor`, at: { x: g.mid[0], y: g.mid[1] } }); }
    for (const p of furn) if (p.room?.open) add({ key: `open:${p.f.id}`, level: 'hard', rule: 'openEdge', msg: `${p.def.name} stands where there is no floor`, at: { x: p.cx, y: p.cy }, furn: p.f.id });
    for (const w of walls) if (w.kind === 'guard' && (w.height ?? 42) < RULES.guard.value) add({ key: `guard:${w.id}`, level: 'hard', rule: 'guard', msg: `Guard ${w.height} in high: at least ${RULES.guard.value} in${inOhio('guard')}`, at: { x: (w.x1 + w.x2) / 2, y: (w.y1 + w.y2) / 2 } });
  }

  // ---- clearance zones ----
  // a low piece standing beside the head of a bed (a nightstand) is where it belongs: the walkway runs past the rest of the bed
  const byHead = (bed, o) => {
    if (!bed.face || !(o.def.h > 0 && o.def.h <= RULES.bedHead.height)) return false;
    const { gx, gy } = bed.face, B = bed.draw, R = o.draw, d = cellsFor(RULES.bedHead.value) + TOL;
    return (gy > 0 ? R.y + R.h - B.y : gy < 0 ? B.y + B.h - R.y : gx > 0 ? R.x + R.w - B.x : B.x + B.w - R.x) <= d;
  };
  // What stands nearest in the strip of floor in front of an edge from a to b, deep inches out along n, and how many inches are left to it: measured from the piece as it stands
  // to the face of the wall as it is drawn, never by squares or by a wall's middle. What the inches are kept for may stand in them: the chair at a table
  const asked = opts.clear || opts.code, wallsNear = asked && solidsOf(s, opts, () => O, wallKeyed), SEAT = /^(chair|stool)_/, seats = { tableChairs: 1, deskFront: 1 };
  const stairRings = asked ? [...ownSt.map((pl) => ({ ring: pl.outline, pl, own: true })), ...inSt.flatMap((pl) => (pl.wells || [pl.outline]).map((ring) => ({ ring, pl })))] : [], underLow = (x, y) => { const h = heightAt(ownSt, x, y); return !(h >= PASS); };
  const nextTo = (a, b, n, deep, rule, mine, inset = 0.1) => {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), t = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], d = deep / CELL_IN, e = Math.min(inset, L / 4), at = (u, v) => [a[0] + t[0] * u + n[0] * v, a[1] + t[1] * u + n[1] * v], strip = [at(e, 0.01), at(L - e, 0.01), at(L - e, d), at(e, d)], B = boxOf(strip); let best = null;
    const put = (rings, name, of) => { const R = rings.flat(), box = R.length && boxOf(R); if (!box || box[0] > B[2] || box[2] < B[0] || box[1] > B[3] || box[3] < B[1]) return; for (const r of intersect(rings, [strip])) if (Math.abs(ringArea(r)) > 1e-3) { const V = r.map((p) => (p[0] - a[0]) * n[0] + (p[1] - a[1]) * n[1]), v = Math.min(...V), U = r.filter((_, i) => V[i] < v + 0.02).map((p) => (p[0] - a[0]) * t[0] + (p[1] - a[1]) * t[1]), u0 = Math.min(...U), u1 = Math.max(...U); if (!best || v < best.v - 1e-6) best = { v, name, of, U: [u0, u1] }; else if (v < best.v + 1e-6 && of.piece && of.piece === best.of.piece) best.U = [Math.min(best.U[0], u0), Math.max(best.U[1], u1)]; } };
    for (const w of wallsNear([B]).list) if (!(w.lo > 0)) put(w.rings, `${Math.abs(n[0]) >= Math.abs(n[1]) ? (n[0] > 0 ? 'Right' : 'Left') : n[1] > 0 ? 'Lower' : 'Upper'} ${w.w?.kind === 'guard' || s.walls[w.id]?.kind === 'guard' ? 'railing' : 'wall'}`, { wall: w.id });
    for (const o of furn) if (!o.flat && !o.host && !(o.z >= 48) && !(o.sits === 'wall' && o.din <= 2) && !mine(o) && !(seats[rule] && SEAT.test(o.f.sym))) { const R = o.stands; put([[[R.x, R.y], [R.x + R.w, R.y], [R.x + R.w, R.y + R.h], [R.x, R.y + R.h]]], o.def.name, { piece: o.f.id }); }
    for (const o of cases) if ((o.c.z || 0) < 78 && !o.Q.say && !mine(o)) put(o.Q.built, o.def.name, { piece: o.id });
    for (const q of inWay) put(q.rings, q.what.replace(/^An? (.)/, (_, c) => c.toUpperCase()), { piece: q.id, rings: q.rings });
    // a stair is in the way as far as nobody can stand up under it; the opening of one that comes up from below is in the way whole
    for (const { ring, pl, own } of stairRings) { const Q = boxOf(ring); if (Q[0] > B[2] || Q[2] < B[0] || Q[1] > B[3] || Q[3] < B[1]) continue; const name = pl.lift ? 'Lift' : pl.esc ? 'Escalator' : 'Stair', of = { piece: pl.id, rings: [ring] }; if (!own) { put([ring], name, of); continue; }
      for (let y = Math.floor(Math.max(B[1], Q[1])); y < Math.min(B[3], Q[3]); y++) for (let x = Math.floor(Math.max(B[0], Q[0])); x < Math.min(B[2], Q[2]); x++) { const c = cellAt(x, y); if (c >= 0 && underLow(x + 0.5, y + 0.5)) put(intersect([ring], [[[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1]]]), name, of); } }
    const mid = best && (best.U[0] + best.U[1]) / 2; return best && { ...best, line: [at(mid, 0), at(mid, best.v)], left: Math.max(0, Math.round(best.v * CELL_IN * 4) / 4) };
  };
  const quarter = (v) => `${Math.floor(v) || (v % 1 ? '' : 0)}${{ 0.25: '¼', 0.5: '½', 0.75: '¾' }[v % 1] || ''} in`;
  const tight = (key, q, rule, name, more) => { const R = RULES[rule], lvl = q && q.left < R.hard ? 'hard' : q && q.left < R.soft ? 'soft' : 'ok'; if (lvl !== 'ok') add({ key: `${key}:${lvl}`, level: lvl, tag: 'clear', rule, msg: `${q.name}: ${quarter(q.left)} left, ${lvl === 'hard' ? `${R.hard} in wanted` : `${R.soft} in is comfortable`} for the ${name.replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase())}`, at: { x: (q.line[0][0] + q.line[1][0]) / 2, y: (q.line[0][1] + q.line[1][1]) / 2 }, gap: { line: q.line, left: quarter(q.left), ...q.of }, ...more }); return lvl; };
  furn.forEach((p) => {
    if (!p.flat && !p.host && !(p.z >= 80) && !(isLighting(p.f) && p.din <= 1)) for (const g of doors) if (g.valid && (g.sweeps || [g.swingPoly]).some((q) => polyHitsRect(q, p.f.grown && p.foot && String(p.f.sym).startsWith('tree') ? p.foot : p.whole ? p.fp : p.draw))) add({ key: `swing:${p.f.id}:${g.id}`, level: 'hard', rule: 'doorSwing', msg: g.up ? `${p.def.name} stands where the garage door moves` : `${p.def.name} blocks a door swing`, at: { x: p.cx, y: p.cy }, furn: p.f.id });
    if (asked) for (const z of p.zones) {
      const R = z.hard || z.soft, D = p.draw, F = p.fp; z.state = 'ok'; if (!R) continue;
      const [a, b, n] = R.y >= F.y + F.h ? [[D.x, D.y + D.h], [D.x + D.w, D.y + D.h], [0, 1]] : R.y + R.h <= F.y ? [[D.x, D.y], [D.x + D.w, D.y], [0, -1]] : R.x >= F.x + F.w ? [[D.x + D.w, D.y], [D.x + D.w, D.y + D.h], [1, 0]] : [[D.x, D.y], [D.x, D.y + D.h], [-1, 0]];
      z.state = tight(`zone:${p.f.id}:${z.side}`, nextTo(a, b, n, Math.max(z.hardIn, z.softIn), z.rule, (o) => o === p || (p.host && (o.f?.id ?? o.id) === p.host) || (z.rule === 'bedSide' && o.f && byHead(p, o))), z.rule, p.def.name, { furn: p.f.id });
    }
  });

  // ---- walking body ----
  const solidAt = new Uint8Array(N); for (const { rings } of inWay) { const [x0, y0, x1, y1] = boxOf(rings.flat()); for (let j = Math.max(0, Math.floor(y0 - oy)); j < Math.min(H, Math.ceil(y1 - oy)); j++) for (let i = Math.max(0, Math.floor(x0 - ox)); i < Math.min(W, Math.ceil(x1 - ox)); i++) if (rings.reduce((n, r) => n + (inPoly([i + ox + 0.5, j + oy + 0.5], r) ? 1 : 0), 0) % 2) solidAt[j * W + i] = 1; }
  const PO = prefix2(W, H, (i, j) => (occ[j * W + i] >= 0 || stairCell[j * W + i] || solidAt[j * W + i] ? 1 : 0), ox, oy);
  const ctx = { W, H, PO, PV, PH, ox, oy };
  // where a walking body starts: just inside the front door (a real site) or the shell's entry (a test shell)
  const doorStarts = ({ g, inward }, k) => {
    const out = [];
    const L = pathLength(g.P), off = g.t / 2 + k / 2 + 0.25;
    for (let u = 0.5; u < L; u += 0.5) {
      const p = facetPiece(g.P, Math.max(0, u - 0.01), Math.min(L, u + 0.01))[0];
      const cx = p[0] + g.n[0] * inward * off - ox, cy = p[1] + g.n[1] * inward * off - oy;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) out.push([Math.round(cx - k / 2) + di, Math.round(cy - k / 2) + dj]);
    }
    return out;
  };
  // on an upper level a body starts where the stairs arrive
  const landStarts = ({ pl }, k) => {
    const c = [pl.arrive.mid[0] + pl.arrive.dir[0] * (k / 2 + 0.5) - ox, pl.arrive.mid[1] + pl.arrive.dir[1] * (k / 2 + 0.5) - oy], out = [];
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) out.push([Math.round(c[0] - k / 2) + di, Math.round(c[1] - k / 2) + dj]);
    return out;
  };
  // every door to the outside is a way in, not only the one that was drawn first
  const startsFor = (k, F = front) => (opts.upper && arrivals.length ? arrivals.flatMap((a) => landStarts(a, k)) : open ? F.flatMap((f) => doorStarts(f, k)) : startSquares(s, k));
  // an open arch in an outside wall is walked through as well. The rest of the drawing starts at a door a person placed; Routes counts both
  const gates = [...front]; if (open && !opts.upper) for (const g of wins) if (!ways.includes(g) && walkable(g) && !barred.has(g)) { let ext = null; across(g, (ra, rb) => { if ((ra < 0) !== (rb < 0)) ext ||= { g, room: ra >= 0 ? ra : rb, inward: ra >= 0 ? 1 : -1, arch: true }; }); if (ext) gates.push(ext); }
  // how wide the way through really is, in inches: glass that stands beside a door is not walked through
  const wide = (g) => { const d = g.kind === 'window' ? null : s.doors[g.id]; return (d ? Math.min(pathLength(g.P), leafIn(d).width) : pathLength(g.P)) * CELL_IN; }, fits = (g, inches) => wide(g) > inches - 0.13;
  // where somebody this wide can go. By 6 in squares a door of 33 in would pass for one of 36, so a door that is narrower than that is closed first, inside the house too
  const navs = new Map(), navAt = (inches) => {
    if (navs.has(inches)) return navs.get(inches); const k = cellsFor(inches), slim = [...doors, ...ways, ...gates.filter((q) => q.arch).map((q) => q.g)].filter((g) => g.valid && !g.entry && !fits(g, inches)); let c = ctx;
    if (slim.length) { const v = vE.slice(), h = hE.slice(); for (const g of slim) walkThrough(g, 1); c = { ...ctx, PV: walledV(), PH: walledH() }; vE.set(v); hE.set(h); }
    const n = navigate(c, k, startsFor(k, gates.filter((f) => fits(f.g, inches)))); navs.set(inches, n); return n;
  };
  // Why nobody this wide gets in: null if somebody does. It names what is in the way and where; that there is no door is only said when there is none
  const wayIn = (inches) => {
    const k = cellsFor(inches), called = (g) => (g.kind === 'window' ? 'opening' : 'door'), nobody = `Nobody ${inches} in wide gets in`, doorAt = (g, d) => `the ${called(g)} in the ${Math.abs(g.n[0]) >= Math.abs(g.n[1]) ? (g.n[0] * d > 0 ? 'left' : 'right') : g.n[1] * d > 0 ? 'upper' : 'lower'} wall`; if (navAt(inches)?.order.length) return null;
    const why = (starts, at) => {
      const by = new Map(), W2 = (i, j) => i >= 0 && j >= 0 && i + k <= W && j + k <= H && !PV(i + 1 + ox, j + oy, i + k + ox, j + k + oy) && !PH(i + ox, j + 1 + oy, i + k + ox, j + k + oy);
      for (const [i, j] of starts) if (W2(i, j)) { const on = new Set(); for (let y = j; y < j + k; y++) for (let x = i; x < i + k; x++) { const c = y * W + x; if (occ[c] >= 0) on.add(thing(occ[c]).def.name); else if (stairCell[c]) on.add(stairCell[c] === 2 ? 'The open floor' : 'A stair'); else if (solidAt[c]) on.add(inWay.find((q) => q.rings.reduce((m, r) => m + (inPoly([x + ox + 0.5, y + oy + 0.5], r) ? 1 : 0), 0) % 2)?.what || 'A solid'); } for (const n of on) by.set(n, (by.get(n) || 0) + 1); }
      const most = [...by].sort((a, b) => b[1] - a[1])[0]; if (opts.upper && (!most || most[0] === 'A stair')) return `There is too little room where the stair arrives. ${nobody}`; return most ? `${most[0]} blocks ${at}. ${nobody}` : `A wall stands too close to ${at}. ${nobody}`;
    };
    if (opts.upper) return arrivals.length ? why(startsFor(k), 'the place where the stair arrives') : 'No stair reaches this level yet. Draw one on the level below';
    if (!open) return why(startsFor(k), 'the front door');
    const shut = []; for (const g of doors) if (barred.has(g) || !g.valid) across(g, (ra, rb) => { if ((ra < 0) !== (rb < 0) && !shut.some((q) => q.g === g)) shut.push({ g, inward: ra >= 0 ? 1 : -1 }); });
    let onto = null; if (!gates.length && !shut.length) for (const g of doors) if (g.valid) across(g, (ra, rb) => { if (ra >= 0 && rb >= 0 && !rooms[ra].out !== !rooms[rb].out) onto ||= `${doorAt(g, rooms[ra].out ? -1 : 1).replace('the', 'The')} leads to ${rooms[rooms[ra].out ? ra : rb].name}, and nothing leads there from outside`; });
    const all = [...gates, ...shut]; if (!all.length) return onto || 'There is no way in yet. Draw a door in an outside wall';
    const say = all.map(({ g, inward }) => (barred.has(g) ? `${barred.get(g)} blocks ${doorAt(g, inward)}. ${nobody}` : !g.valid ? `${doorAt(g, inward).replace('the', 'The')} does not fit where it is. Drag it clear` : !fits(g, inches) ? `${doorAt(g, inward).replace('the', 'The')} is ${quarter(Math.floor(wide(g) * 4 + 0.05) / 4)} wide. ${nobody}` : why(doorStarts({ g, inward }, k), doorAt(g, inward))));
    return all.length > 1 ? `None of the ${all.length} ways in lets anybody ${inches} in wide in. ${say[0].replace(`. ${nobody}`, '')}` : say[0];
  };
  const nav4 = navigate(ctx, cellsFor(RULES.body.value), startsFor(cellsFor(RULES.body.value)));
  const nav3 = navigate(ctx, cellsFor(RULES.squeeze.value), startsFor(cellsFor(RULES.squeeze.value)));
  const covered = (nav, R) => {
    if (!nav) return false;
    for (let j = Math.max(0, R.y - oy); j < Math.min(H, R.y + R.h - oy); j++) for (let i = Math.max(0, R.x - ox); i < Math.min(W, R.x + R.w - ox); i++) if (nav.cover[j * W + i]) return true;
    return false;
  };
  const reachRect = (p, z) => z.hard || z.soft || null;
  for (const p of furn) {
    const zs = p.zones.filter((z) => z.reach !== 'none' && reachRect(p, z));
    const each = zs.filter((z) => z.reach === 'each'), any = zs.filter((z) => z.reach === 'any');
    const test = (list, label, keySuffix) => {
      if (!list.length) return;
      if (list.some((z) => covered(nav4, reachRect(p, z)))) return;
      const squeeze = list.some((z) => covered(nav3, reachRect(p, z)));
      const R = reachRect(p, list[0]);
      add({ key: `reach:${p.f.id}:${keySuffix}`, level: squeeze ? 'soft' : 'hard', tag: 'clear', rule: squeeze ? 'squeeze' : 'body',
        msg: squeeze ? `${p.def.name}${label}: only reachable sideways (under 24 in)` : `${p.def.name}${label}: a person can't reach it from ${opts.upper ? 'the stair' : 'the front door'}`,
        at: { x: R.x + R.w / 2, y: R.y + R.h / 2 }, furn: p.f.id });
    };
    if ((open && !front.length && !opts.upper) || (opts.upper && !arrivals.length)) continue;     // no way in yet: said once
    for (const z of each) test([z], ` (${z.side} side)`, z.side);
    test(any, '', 'any');
  }
  // a run needs the floor in front of it, and somebody has to get there. A closet that fills its own small room is used from outside its door
  if (asked) cases.forEach((p) => {
    if (p.Q.say || !p.k.clear || p.niche) return; const rule = RULES[p.k.clear], near = [], Z = before(p.Q, Math.max(rule.hard, rule.soft)); for (const quad of before(p.Q, rule.hard - 1)) cellsOf(quad, (i) => near.push(i));
    const q = Z.map(([a, b, c]) => { const l = Math.hypot(c[0] - b[0], c[1] - b[1]); return nextTo(a, b, [(c[0] - b[0]) / l, (c[1] - b[1]) / l], Math.max(rule.hard, rule.soft), p.k.clear, (o) => o === p, 0.25); }).filter(Boolean).sort((a, b) => a.left - b.left)[0]; if (q) tight(`case:${p.id}:clear`, q, p.k.clear, p.def.name, { case: p.id });
    if ((open && !front.length && !opts.upper) || (opts.upper && !arrivals.length) || !nav4 || !near.length) return; if (!near.some((i) => nav4.cover[i])) add({ key: `case:${p.id}:reach`, level: 'hard', tag: 'clear', rule: 'body', msg: `${p.def.name}: a person can't reach it from ${opts.upper ? 'the stair' : 'the front door'}`, at: { x: p.cx, y: p.cy }, case: p.id });
  });
  const pinch = new Uint8Array(N);
  if (nav3 && nav4) for (let c = 0; c < N; c++) pinch[c] = roomOf[c] >= 0 && nav3.cover[c] && !nav4.cover[c] && occ[c] < 0 ? 1 : 0;

  // ---- room rules ----
  for (const rm of rooms) {
    const at = centre(rm, F);
    if (rm.tag === 'Bedroom') {
      if (!rm.windowCells.length) add({ key: `room:${rm.name}:window`, level: 'hard', rule: 'bedroomWindow', msg: `${rm.name} has no exterior window`, at });
      if (rm.area < RULES.roomArea.value) add({ key: `room:${rm.name}:area`, level: 'hard', rule: 'roomArea', msg: `${rm.name} is ${Math.round(rm.area)} sf (needs 70)`, at });
    }
    if (rm.habitable) {
      const side = cellsFor(RULES.roomDim.value * 12);
      if (rm.tag !== 'Kitchen' && !fitsSquare(rm, roomOf, occ, F, side, false)) add({ key: `room:${rm.name}:dim`, level: rm.tag === 'Bedroom' ? 'hard' : 'soft', rule: 'roomDim', msg: `${rm.name} is narrower than 7 ft somewhere it matters`, at });
      if (!rm.windowCells.length && rm.tag !== 'Bedroom') add({ key: `room:${rm.name}:window`, level: 'soft', rule: 'livingWindow', msg: `${rm.name} has no window`, at });
    }
  }

  // ---- how many people a bathroom is for (bath.js) ----
  // Its own pieces, those behind its glass, and those in a room that opens only into it (a toilet with a door of its own)
  const opensTo = new Map(); for (const g of doors) if (g.valid) across(g, (ra, rb) => { for (const [a, b] of [[ra, rb], [rb, ra]]) if (a >= 0 && a !== b) (opensTo.get(a) || opensTo.set(a, new Set()).get(a)).add(b); });
  for (const rm of rooms) {
    if (!isBath(rm, own(rm, 'shower') || own(rm, 'tub'), encl.has(rm.id))) continue;
    const part = rooms.filter((r) => r === rm || encl.get(r.id) === rm.id || (opensTo.get(r.id)?.size === 1 && opensTo.get(r.id).has(rm.id) && !r.said?.share && !r.said?.once)), has = fixtures(part.flatMap((r) => r.furn));
    rm.bath = { has, rows: judge(rm.tag, has, rm.said) };
    for (const q of rm.bath.rows) if (q.state === 'not met') add({ key: `bath:${rm.said.id}:${q.rule}`, level: 'soft', rule: q.rule, msg: `${rm.name} has ${amount(q.of, q.has)} for ${forWhom(q)} (${RULES[q.rule].by === 'once' ? 'Stroom\'s own rule' : 'a guide from shared homes'}: ${q.need})`, at: centre(rm, F) });
  }

  // ---- daylight ----
  const day = new Float32Array(N).fill(Infinity);
  for (const rm of rooms) {
    const pts = windowPts.filter((p) => p.room === rm.id);
    if (!pts.length) continue;
    let worst = 0, worstC = rm.cells[0]; const near = nearestOf(pts);
    for (const c of rm.cells) {
      const x = (c % W) + 0.5 + ox, y = ((c / W) | 0) + 0.5 + oy;
      const best = near(x, y);
      day[c] = Math.sqrt(best) * CELL_FT;
      if (day[c] > worst) { worst = day[c]; worstC = c; }
    }
    rm.daylightDepth = worst;
    if (rm.habitable && worst > RULES.daylightDepth.value) add({ key: `room:${rm.name}:daylight`, level: 'soft', rule: 'daylightDepth', msg: `${rm.name} reaches ${Math.round(worst)} ft from the nearest glass`, at: { x: (worstC % W) + 0.5 + ox, y: ((worstC / W) | 0) + 0.5 + oy } });
  }

  // ---- sightlines ----
  // walls block sight except where a door or a window is (glass is see-through, so it lets sun through too)
  const gsolids = [];
  for (const w of walls) {
    if (w.height != null && w.height < 60) continue;      // a guard or a half wall: you see over it
    const P = centerline(w), L = pathLength(P);
    const shut = (g) => g.infill && rowsOf(g.infill, g.transoms, g.head / 12).some((r) => r.fill === 'panel' && r.z0 <= 5 && r.z1 > 5);      // a solid panel at eye height
    const gaps = [...doors, ...wins].flatMap((g) => (!g.valid || shut(g) ? [] : g.wall === w.id ? [[g.s0, g.s1]] : (g.also || []).filter((b) => b.id === w.id).map((b) => [b.s0, b.s1]))).sort((a, b) => a[0] - b[0]);
    let cur = 0; const keep = [];
    for (const [a, b] of gaps) { if (a > cur) keep.push([cur, a]); cur = Math.max(cur, b); }
    if (cur < L) keep.push([cur, L]);
    for (const [a, b] of keep) { const Q = facetPiece(P, a, b); for (let k = 1; k < Q.length; k++) gsolids.push([Q[k - 1], Q[k]]); }
  }
  const tall = furn.filter((p) => p.def.h >= 60).map((p) => p.fp);
  const crossG = (ax, ay, bx, by, [p, q]) => { const r = [bx - ax, by - ay], t2 = [q[0] - p[0], q[1] - p[1]], den = r[0] * t2[1] - r[1] * t2[0]; if (Math.abs(den) < 1e-12) return false;
    const t = ((p[0] - ax) * t2[1] - (p[1] - ay) * t2[0]) / den, u = ((p[0] - ax) * r[1] - (p[1] - ay) * r[0]) / den; return t > 0 && t < 1 && u >= 0 && u <= 1; };
  const visible = (ax, ay, bx, by) => !gsolids.some((g) => crossG(ax, ay, bx, by, g)) && !tall.some((R) => segRect(ax, ay, bx, by, R));
  const en = open ? (front[0] ? front[0].g : null) : doors[0];
  const eye = !en ? null : open ? { x: en.mid[0] + en.n[0] * front[0].inward * (en.t / 2 + 1), y: en.mid[1] + en.n[1] * front[0].inward * (en.t / 2 + 1) }
    : en.v ? { x: en.c + (en.swing > 0 ? 1 : -1), y: (en.lo + en.hi) / 2 } : { x: (en.lo + en.hi) / 2, y: en.c + (en.swing > 0 ? 1 : -1) };
  const entryMark = !en ? null : open ? { x: en.mid[0] - en.n[0] * front[0].inward * (en.t / 2 + 2.5), y: en.mid[1] - en.n[1] * front[0].inward * (en.t / 2 + 2.5) } : null;
  const rays = [];
  const toilets = furn.filter((p) => p.def.tag === 'toilet');
  const viewers = eye ? [{ name: 'the front door', x: eye.x, y: eye.y, key: 'entry' }] : [];
  for (const p of furn.filter((p) => p.def.tag === 'sofa' && p.def.w > 40)) {
    const z = p.zones.find((z) => z.side === 'front'); const R = z.hard || p.fp;
    viewers.push({ name: p.def.name.toLowerCase(), x: R.x + R.w / 2, y: R.y + R.h / 2, key: p.f.id });
  }
  for (const t of toilets) for (const vw of viewers) {
    const ok = visible(vw.x, vw.y, t.cx, t.cy);
    rays.push({ x1: vw.x, y1: vw.y, x2: t.cx, y2: t.cy, seen: ok });
    if (ok) add({ key: `sight:${vw.key}:${t.f.id}`, level: 'soft', rule: 'privacy', msg: `Toilet is in view from ${vw.name}`, at: { x: t.cx, y: t.cy }, furn: t.f.id });
  }

  // ---- sun: the occupant layer ----
  const site = opts.at ? { ...(s.site || DEFAULT_SITE), ...opts.at } : (s.site || DEFAULT_SITE);   // a looked-up site sets where the sun is; the unit keeps its own north
  const sill = RULES.windowSill.value / 12, head = RULES.windowHead.value / 12, eyeH = RULES.eyeInBed.value / 12;
  const cone = Math.cos((RULES.glareCone.value * Math.PI) / 180);
  // From a plan point, follow the ray toward the sun to the shell. Returns feet to the glass, or -1.
  // On a real site a ray climbs as it goes. What stops it: solid wall, the wall under a sill and over a head, each at its own height, and tall
  // furniture. A guard stops it only below its top. It must be outdoors (or on a terrace) by the time it is as high as the ceiling.
  // Until 2026-12-21 a 42 in guard stood like a full wall here, and every pane was taken for a window from 30 to 84 in.
  const topFt = (s.clearH ?? 96) / 12;
  let ssolids = [];
  if (open) for (const w of walls) {
    const P = centerline(w), L = pathLength(P), h = w.height == null ? 1e4 : w.height / 12, G = wins.filter((g) => g.valid && g.wall === w.id).sort((p, q) => p.s0 - q.s0);
    const put = (a, b, lo, hi) => { if (b - a < 1e-6 || hi - lo < 1e-6) return; const Q = facetPiece(P, a, b); for (let k = 1; k < Q.length; k++) ssolids.push([Q[k - 1], Q[k], [lo, hi]]); };
    let cur = 0; for (const g of G) { put(cur, g.s0, 0, h); put(g.s0, g.s1, 0, (g.sill ?? 30) / 12); put(g.s0, g.s1, (g.head ?? 84) / 12, h); if (g.infill) for (const r of rowsOf(g.infill, g.transoms, g.head / 12)) if (r.fill === 'panel') put(g.s0, g.s1, r.z0, r.z1); cur = Math.max(cur, g.s1); } put(cur, L, 0, h);
  }
  // What a ray crosses depends on the walls and the windows only, so moving a chair asks nothing new of them: the answers are kept until a
  // wall, a window or a room's cells change. Tall furniture is asked every time.
  const rays0 = open ? raysFor(ssolids, roomOf, [W, H, ox, oy, topFt]) : null;
  const outAt = (x, y) => { const id = roomAt(cellAt(x, y)); return id < 0 || !!rooms[id]?.out; };
  // Sun rays of one moment are parallel. The walls are sorted once into lanes one cell wide along that direction, and a ray asks only its own lane.
  const lanes = new Map(), laneOf = (x, y, ux, uy) => {
    const k = `${ux},${uy}`; let B = lanes.get(k); if (!B) { B = new Map(); for (const g of ssolids) { const a = g[0][0] * uy - g[0][1] * ux, b = g[1][0] * uy - g[1][1] * ux, hi = Math.floor(Math.max(a, b) + 1e-6); for (let i = Math.floor(Math.min(a, b) - 1e-6); i <= hi; i++) (B.get(i) || B.set(i, []).get(i)).push(g); } if (lanes.size > 60) lanes.clear(); lanes.set(k, B); }
    return B.get(Math.floor(x * uy - y * ux)) || [];
  };
  // everything in the way, nearest first, up to the first thing that stands from floor to ceiling: [how far, from, to] in cells and feet
  const crossings = (x, y, ux, uy) => {
    const out = []; let stop = W + H;
    for (const g of laneOf(x, y, ux, uy)) { const p = g[0], q = g[1], tx = q[0] - p[0], ty = q[1] - p[1], den = ux * ty - uy * tx; if (den < 1e-12 && den > -1e-12) continue; const a = p[0] - x, b = p[1] - y, d = (a * ty - b * tx) / den; if (d <= 0 || d >= stop) continue; const u = (a * uy - b * ux) / den; if (u < 0 || u > 1) continue; const [lo, hi] = g[2]; if (lo <= 0 && hi >= topFt) stop = d; else out.push([d, lo, hi]); }
    return { stop, hits: out.filter((h) => h[0] < stop).sort((p, q) => p[0] - q[0]) };
  };
  const toGlassOpen = (x, y, zFt, sun) => {
    const L = Math.hypot(sun.dx, sun.dy) || 1, ux = sun.dx / L, uy = sun.dy / L, k = `${x},${y},${ux},${uy}`;
    let r = rays0.get(k); if (r === undefined) rays0.set(k, r = crossings(x, y, ux, uy));
    const rise = sun.tanAlt * CELL_FT, end = Math.min(W + H, Math.max(0, (topFt - zFt) / rise)); if (r.stop < end) return -1;
    for (const [d, lo, hi] of r.hits) { if (d >= end) break; const z = zFt + d * rise; if (z > lo && z < hi) return -1; }
    if (!outAt(x + ux * end, y + uy * end)) return -1;
    if (tall.some((R) => segRect(x, y, x + ux * end, y + uy * end, R))) return -1;
    return end * CELL_FT;
  };
  const toGlass = (x, y, sun) => {
    const { dx, dy } = sun; let t = Infinity, side = null;
    if (dx > 1e-6 && (W - x) / dx < t) { t = (W - x) / dx; side = 'E'; } else if (dx < -1e-6 && -x / dx < t) { t = -x / dx; side = 'W'; }
    if (dy > 1e-6 && (H - y) / dy < t) { t = (H - y) / dy; side = 'S'; } else if (dy < -1e-6 && -y / dy < t) { t = -y / dy; side = 'N'; }
    if (!side) return -1;
    const ex = x + dx * t, ey = y + dy * t, a = side === 'N' || side === 'S' ? ex : ey;
    if (!s.shell.windows.some((w) => w.side === side && a >= w.a && a <= w.b)) return -1;
    if (!visible(x, y, ex, ey)) return -1;
    return t * CELL_FT;
  };
  // the neighbours' shadows (opts.shade, shade.js) at one sun and one height, worked out once each; opts.baseFt: how high this floor stands
  const nbr = opts.shade?.length ? opts.shade : null, nbAt = new Map(), nbBox = [ox, oy, ox + W, oy + H];
  const inNbr = (x, y, zFt, sun) => {
    const k = `${sun.dx},${sun.dy},${sun.tanAlt},${zFt}`; let S = nbAt.get(k);
    if (!S) { if (nbAt.size > 600) nbAt.clear(); nbAt.set(k, (S = shadowsOf(nbr, sun, ((opts.baseFt || 0) + zFt) / CELL_FT, nbBox))); }
    return S.length > 0 && !!shadedBy(S, x, y);
  };
  // Is a point at height zFt in direct sun? (withNbr false: as if the neighbours were not there)
  const sunny = (x, y, zFt, sun, withNbr = true) => {
    if (!sun.up) return null;
    let d;
    if (open) { d = toGlassOpen(x, y, zFt, sun); if (d < 0) return null; }
    else { d = toGlass(x, y, sun); if (d < 0) return null; const z = zFt + d * sun.tanAlt; if (z < sill || z > head) return null; }
    return withNbr && nbr && inNbr(x, y, zFt, sun) ? null : d;
  };
  const faceSun = (face, sun) => {
    const d = sunny(face.x, face.y, eyeH, sun); if (d == null) return { lit: false, eyes: false };
    return { lit: true, eyes: face.gx * sun.dx + face.gy * sun.dy >= cone, d };
  };
  for (const p of furn.filter((p) => p.face)) {
    const wake = p.f.wake ?? 450, pref = p.f.sun || 'avoid';
    const seasons = SEASONS.map((se) => {
      const slots = [];
      let eyes = 0, roomLit = 0;
      for (let m = wake - 60; m <= wake + 60; m += 10) {
        const sun = sunAt(site, se, m), r = sun.up ? faceSun(p.face, sun) : { lit: false, eyes: false };
        if (r.eyes) eyes += 10;
        let inRoom = r.lit;
        if (!inRoom && sun.up && p.room) for (let k = 0; k < p.room.cells.length && !inRoom; k += 7) { const c = p.room.cells[k]; if (sunny((c % W) + 0.5 + ox, ((c / W) | 0) + 0.5 + oy, 0, sun) != null) inRoom = true; }
        if (inRoom) roomLit += 10;
        slots.push({ m, up: sun.up, eyes: r.eyes, lit: r.lit, room: inRoom });
      }
      return { ...se, eyes, roomLit, slots };
    });
    p.wake = { wake, pref, seasons };
    const worst = seasons.reduce((a, b) => (b.eyes > a.eyes ? b : a));
    if (pref === 'avoid' && worst.eyes >= RULES.wakeGlare.value)
      add({ key: `sun:${p.f.id}:eyes`, level: 'soft', rule: 'wakeGlare', msg: `${p.def.name}: sun in your eyes around waking (${worst.label}, ${worst.eyes} min)`, at: { x: p.face.x, y: p.face.y }, furn: p.f.id });
    if (pref === 'welcome' && seasons.every((x) => x.roomLit === 0))
      add({ key: `sun:${p.f.id}:none`, level: 'soft', rule: 'morningSun', msg: `${p.room ? p.room.name : p.def.name} gets no morning sun around waking`, at: { x: p.face.x, y: p.face.y }, furn: p.f.id });
  }
  // sun lens: one moment of one day
  let sunNow = null, sunCells = null;
  if (opts.sun) {
    const se = SEASONS[opts.sun.season] || SEASONS[0];
    sunNow = { ...sunAt(site, se, opts.sun.minutes), season: se, minutes: opts.sun.minutes };
    sunCells = new Uint8Array(N);
    if (sunNow.up) for (let c = 0; c < N; c++) if (roomOf[c] >= 0 && sunny((c % W) + 0.5 + ox, ((c / W) | 0) + 0.5 + oy, 0, sunNow) != null) sunCells[c] = 1;
    sunNow.beds = furn.filter((p) => p.face).map((p) => ({ id: p.f.id, face: p.face, ...(sunNow.up ? faceSun(p.face, sunNow) : { lit: false, eyes: false }) }));
  }

  // ---- route to the bath ----
  let bathPath = null;
  const wc = toilets.find((t) => t.room && /Bath/.test(t.room.tag));
  if (wc && nav4) {
    const z = wc.zones.find((z) => z.side === 'front'); const R = z.hard || wc.fp;
    bathPath = pathTo(front.length > 1 && !opts.upper ? navigate(ctx, nav4.k, startsFor(nav4.k, front.slice(0, 1))) : nav4, R);      // guests come by the first door
    if (bathPath) {
      const seats = furn.filter((p) => p.def.seating).map((p) => p.zones.find((z) => z.side === 'front').hard).filter(Boolean);
      const k = nav4.k;
      const hit = bathPath.find((pt) => seats.some((S) => hits({ x: pt.i, y: pt.j, w: k, h: k }, S)));
      if (hit) add({ key: `path:bath:seating`, level: 'soft', rule: 'bathPath', msg: 'The walk to the bath cuts through the seating', at: { x: hit.i + k / 2, y: hit.j + k / 2 } });
    }
  }

  // ---- wheelchair lens ----
  let navWC = null;
  if (opts.access) {
    const k = cellsFor(RULES.wheelchair.value);
    navWC = navigate(ctx, k, startsFor(k));
    for (const p of furn.filter((p) => ['toilet', 'bed', 'kitchen'].includes(p.def.tag))) {
      const zs = p.zones.filter((z) => z.reach !== 'none' && (z.hard || z.soft));
      if (zs.length && !zs.some((z) => covered(navWC, z.hard || z.soft))) add({ key: `access:${p.f.id}`, level: 'soft', tag: 'access', rule: 'wheelchair', msg: `Wheelchair can't reach the ${p.def.name.toLowerCase()}`, at: { x: p.cx, y: p.cy }, furn: p.f.id });
    }
    const side = cellsFor(RULES.turning.value);
    for (const rm of rooms.filter((r) => /Bath|Bedroom|Kitchen|Living/.test(r.tag))) {
      rm.turn = fitsSquare(rm, roomOf, occ, F, side, true);
      if (!rm.turn) add({ key: `access:turn:${rm.name}`, level: 'soft', tag: 'access', rule: 'turning', msg: `${rm.name} has no 60 in turning circle`, at: centre(rm, F) });
    }
  }

  // ---- metrics ----
  const onGrid = open ? rooms.reduce((a, r) => a + (r.open || r.out ? 0 : r.span), 0) : N * CELL_FT * CELL_FT;
  const circulation = rooms.filter((r) => r.tag === 'Hall' || r.tag === 'Corridor' || r.tag === 'Stair hall').reduce((a, r) => a + r.span, 0);
  const reachFt = RULES.stackReach.value;
  const used = new Set(); let newRisers = 0;
  const wetRooms = rooms.filter((r) => r.furn.some((p) => p.def.wet));
  for (const rm of wetRooms) {
    let served = false;
    for (const p of rm.furn.filter((p) => p.def.wet)) s.shell.stacks.forEach((st, si) => {
      if (Math.hypot(p.cx - st.x, p.cy - st.y) * CELL_FT <= reachFt) { served = true; used.add(si); }
    });
    rm.onStack = served;
    if (!served) newRisers++;
  }
  const br = rooms.filter((r) => r.tag === 'Bedroom').length;
  const ba = rooms.filter((r) => r.tag === 'Bath').length + 0.5 * rooms.filter((r) => r.tag === 'Half bath').length;
  const header = open && !rooms.length ? 'No rooms yet' : `${br ? br + 'BR' : 'Studio'} / ${ba}BA`;

  // ---- the lot line (a real site): every wall, faces included, stays on the lot ----
  if (open && opts.lot && opts.lot.length > 2) {
    const inside = (L, p) => { let c = false; for (let i = 0, j = L.length - 1; i < L.length; j = i++) { const a = L[i], b = L[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) c = !c; } return c; }, all = opts.lots?.length ? opts.lots : [{ P: opts.lot, build: opts.build }]; let on = all[0], B = on.build; const inLot = (p) => inside(on.P, p), inBuild = (p) => B.filter((r) => inside(r, p)).length % 2 === 1;
    for (const w of walls) {
      const P = centerline(w), h = wallT(w) / 2; let out = null, past = null; if (all.length > 1) { const m = P[P.length >> 1], mid = P.length > 2 ? m : [(P[0][0] + P[1][0]) / 2, (P[0][1] + P[1][1]) / 2]; on = all.find((l) => inside(l.P, mid)) || all[0]; B = on.build; }      // of several lots, the one it stands on
      for (let k = 0; k < P.length && !out; k++) {
        const a = P[Math.max(0, k - 1)], b = P[Math.min(P.length - 1, k + 1)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / d, ny = (b[0] - a[0]) / d;
        for (const sg of [1, -1]) { const q = [P[k][0] + nx * h * sg, P[k][1] + ny * h * sg]; if (!inLot(q)) { out = q; break; } if (B && !past && w.kind !== 'guard' && !inBuild(q)) past = q; }
      }
      if (out) add({ key: `lot:${w.id}`, level: 'hard', rule: 'lotLine', msg: 'A wall crosses the lot line', at: { x: out[0], y: out[1] } });
      else if (past) add({ key: `setback:${w.id}`, level: 'hard', rule: 'setback', msg: 'A wall stands past a setback line', at: { x: past[0], y: past[1] } });
    }
  }
  // ---- stairs: the code (rules.js, IRC R311.7) and what stands in their way ----
  let geoS = null;
  if (ownSt.length || inSt.length) {
    geoS = whole(s, () => O, wallKeyed).geo;
    const rings = [...geoS.walls.values()].flatMap((g) => g.rings), blocked = (poly) => overlapArea(rings, poly) > 0.15;
    const ctr = (poly) => ({ x: poly.reduce((a, q) => a + q[0], 0) / poly.length, y: poly.reduce((a, q) => a + q[1], 0) / poly.length });
    const aboveRings = opts.aboveRings || [];
    const toLine = (p, L) => { let d = Infinity; for (let i = 1; i < L.length; i++) { const a = L[i - 1], ux = L[i][0] - a[0], uy = L[i][1] - a[1], q = ux * ux + uy * uy, t = q ? Math.max(0, Math.min(1, ((p[0] - a[0]) * ux + (p[1] - a[1]) * uy) / q)) : 0; d = Math.min(d, Math.hypot(a[0] + ux * t - p[0], a[1] + uy * t - p[1])); } return d; };
    const held = walls.filter((w) => w.height == null || w.height >= 34).map((w) => [centerline(w), (w.thick ?? 6) / 2 / CELL_IN + 1.5, w]), body = Object.values(s.shapes || {}).filter((q) => !q.cut).flatMap((q) => shapeFoot(q).rings.map((r) => [...r, r[0]]));
    const stood = (p, pl) => held.some(([L, d, w]) => toLine(p, L) < d && !over(w, pl)) || body.some((L) => toLine(p, L) < 1.5);      // a wall, a guard or a shape along this place
    // a wall in the stair: one that is lower than the stair is there stands under it, and that is a cupboard
    const ends = (id, pl) => endsUnder(s, id, pl), over = (w, pl) => w.under && overlapArea(geoS.walls.get(w.id)?.rings || [], pl.outline) > 0.02;      // stairwalls.js
    const inWay = (pl) => blocked(pl.outline) && [...geoS.walls].some(([id, g]) => { const h = s.walls?.[id]?.height; return overlapArea(g.rings, pl.outline) > 0.02 && !(h != null && under(pl, g.rings, h)) && !ends(id, pl); }) || pl.near && overlapArea([...geoS.walls].filter(([id]) => !ends(id, pl)).flatMap(([, g]) => g.rings), pl.near) > 0.15;
    for (const pl of lifts) {      // a lift, on every level it passes
      const k = `lift:${pl.id}`, at = ctr(pl.outline), one = ownSt.some((x) => x.id === pl.id);
      if (blocked(pl.outline)) add({ key: `${k}:shaft`, level: 'hard', rule: 'liftCar', kind: 'geometry', msg: 'A wall stands in the lift shaft', at, stair: pl.id });
      for (const o of lifts) if (o.id > pl.id && overlapArea([o.outline], pl.outline) > 0.05) add({ key: `${k}:${o.id}`, level: 'hard', rule: 'liftCar', kind: 'geometry', msg: 'Two lifts overlap', at, stair: pl.id });
      if (pl.stop && blocked(pl.foot)) add({ key: `${k}:foot`, level: 'soft', rule: 'liftLanding', msg: `Less than ${RULES.liftLanding.value} in clear in front of the lift door`, at: ctr(pl.foot), stair: pl.id });
      if (!one) continue;
      if (pl.drive === 'hydraulic' && pl.rise > RULES.liftTravel.value) add({ key: `${k}:travel`, level: 'soft', rule: 'liftTravel', msg: `A hydraulic lift here rises ${Math.round(pl.rise / 12 * 10) / 10} ft. This kind reaches 28 ft 6 in: pick another kind, or stop it lower`, at, stair: pl.id });
      // the sizes of the table the standard allows (rules.js): the car has to be one of them, and its door as wide as that one asks
      const cars = RULES.liftCar.cars.filter(([w, d]) => pl.width >= w && pl.depth >= d), wide = cars.length ? Math.min(...cars.map((c) => c[2])) : RULES.liftDoor.least;
      if (!cars.length) add({ key: `${k}:car`, level: 'hard', rule: 'liftCar', msg: `Lift car ${pl.width} × ${pl.depth} in: at least 80 × 51, 60 × 60 or 54 × 80 in`, at, stair: pl.id });
      if (pl.door < wide) add({ key: `${k}:door`, level: 'hard', rule: 'liftDoor', msg: `Lift door ${pl.door} in: at least ${wide} in${cars.length ? ' for a car of this size' : ''}`, at, stair: pl.id });
      if ((opts.tall || 1) >= 4 && pl === lifts[0] && !lifts.some((x) => holds(x.width, x.depth, RULES.liftStretcher.value, RULES.liftStretcher.width))) add({ key: 'lift:stretcher', level: 'hard', rule: 'liftStretcher', msg: 'No lift car here holds a 24 × 84 in stretcher', at, stair: pl.id });
    }
    // an escalator: what stands in its way, and a floor at both ends. The rules of stairs are not its rules
    for (const pl of ownSt) if (pl.esc) {
      const k = `esc:${pl.id}`, say = (what, level, msg, ring = pl.outline, rule = 'escalatorRoom') => add({ key: `${k}:${what}`, level, rule, kind: 'geometry', msg, at: ctr(ring), stair: pl.id });
      if (blocked(pl.outline)) say('wall', 'hard', 'A wall stands in the escalator');
      if (blocked(pl.foot)) say('foot', 'soft', 'A wall stands where people step on or off the escalator', pl.foot);
      if (inSt.some((x) => x.id !== pl.id && (x.wells || [x.outline]).some((r) => overlapArea([r], pl.foot) > 0.15))) say('edge', 'hard', 'The lower end of the escalator reaches over an opening in the floor: move one of them', pl.foot);
      for (const o of ownSt) if (o !== pl && (o.lift || !o.esc || o.id > pl.id) && overlapArea([o.outline], pl.outline) > 0.05) say(`on:${o.id}`, 'hard', o.lift ? 'The escalator runs into a lift' : o.esc ? 'Two escalators overlap' : 'The escalator runs into a stair');
      if (pl.rise > RULES.escalatorRise.value) add({ key: `${k}:rise`, level: 'soft', rule: 'escalatorRise', kind: 'note', msg: `This escalator climbs ${Math.round(pl.rise / 12)} ft: its kind climbs up to 49 ft`, at: ctr(pl.outline), stair: pl.id });
      const here = (q, fps) => { const c = cellAt(q[0], q[1]), r = c >= 0 ? roomOf[c] : -1; return (r >= 0 && !rooms[r].open) || (fps || []).some((g) => inPoly(q, g)); }, near = (r, i, j, m, n) => [0.45 * (r[i][0] + r[j][0]) + 0.05 * (r[m][0] + r[n][0]), 0.45 * (r[i][1] + r[j][1]) + 0.05 * (r[m][1] + r[n][1])];
      if (!opts.above) say('above', 'soft', 'This escalator climbs to no level yet: add a level above');
      else { if (aboveRings.length && overlapArea(aboveRings, pl.top) > 0.15) say('top', 'soft', `On ${opts.aboveName || 'the level above'}, a wall stands where people step on or off the escalator`, pl.top); const q = near(pl.top, 0, 3, 1, 2); if (!(opts.aboveFp || []).some((g) => inPoly(q, g))) say('rest', 'hard', `The escalator arrives where ${opts.aboveName || 'the level above'} has no floor`, pl.top); }
      if (opts.upper && !here(near(pl.foot, 1, 2, 0, 3), opts.belowCover)) say('stand', 'hard', 'The lower end of the escalator has no floor under it', pl.foot);
      pl.footCell = cellAt((pl.foot[0][0] + pl.foot[2][0]) / 2, (pl.foot[0][1] + pl.foot[2][1]) / 2);
    }
    for (const pl of ownSt) if (!pl.lift && !pl.esc) {
      const k = `stair:${pl.id}`, at = ctr(pl.outline);
      const sense = stairSense(pl, (p) => stood(p, pl)); for (const q of sense) add({ ...q, key: `${k}:${q.key}`, at: { x: q.at[0], y: q.at[1] }, stair: pl.id });      // staircheck.js
      if (!pl.frames && pl.width < RULES.stairWidth.value) add({ key: `${k}:width`, level: 'hard', rule: 'stairWidth', msg: `Stair ${pl.width} in wide: at least ${RULES.stairWidth.value} in`, at, stair: pl.id });
      if (pl.rails?.length && (pl.rails[0].h < RULES.stairRailH.value - 1e-9 || pl.rails[0].h > RULES.stairRailH.max + 1e-9)) add({ key: `${k}:railh`, level: 'soft', rule: 'stairRailH', msg: `Railing ${pl.rails[0].h} in above the nosings: ${RULES.stairRailH.value} to ${RULES.stairRailH.max} in`, at, stair: pl.id });
      if (pl.rails?.some((r) => (r.kind || 'posts') === 'posts')) add({ key: `${k}:gap`, level: 'soft', rule: 'guardGap', msg: `A railing of a top rail on posts leaves openings wider than ${RULES.guardGap.value} in: glass, slats or solid close them`, at, stair: pl.id });
      if (!pl.frames && pl.T < RULES.stairTread.value) add({ key: `${k}:tread`, level: 'hard', rule: 'stairTread', msg: `Treads ${pl.T} in deep: at least ${RULES.stairTread.value} in${inOhio('stairTread')}`, at, stair: pl.id });
      if (isSpiral(pl)) { if (pl.R > RULES.stairSpiral.riser + 1e-9) add({ key: `${k}:riser`, level: 'soft', rule: 'stairSpiral', msg: `Risers of ${Math.round(pl.R * 100) / 100} in: over ${RULES.stairSpiral.riser} in, the limit for a spiral stair`, at, stair: pl.id }); } else if (pl.R > RULES.stairRiserAll.value + 1e-9) add({ key: `${k}:riser`, level: 'soft', rule: 'stairRiserAll', msg: `Risers of ${Math.round(pl.R * 100) / 100} in: over ${RULES.stairRiserAll.value} in, the limit except in houses and inside flats`, at, stair: pl.id });
      if (pl.flightRise > RULES.stairFlight.value + 1e-9) add({ key: `${k}:flight`, level: 'hard', rule: 'stairFlight', msg: `One flight rises ${Math.round(pl.flightRise)} in: at most ${RULES.stairFlight.value} in, so it needs ${pl.shape === 'U' ? 'another turn' : pl.shape === 'runs' ? 'a landing between two runs' : 'a landing (an L or U stair)'}`, at, stair: pl.id });
      else if (pl.flightRise > RULES.stairFlight.ohio + 1e-9) add({ key: `${k}:flight`, level: 'soft', rule: 'stairFlight', msg: `One flight rises ${Math.round(pl.flightRise * 10) / 10} in: over ${RULES.stairFlight.ohio} in, the limit for a house in Ohio`, at, stair: pl.id });
      if (inWay(pl)) add({ key: `${k}:wall`, level: 'hard', rule: 'stairLanding', kind: 'geometry', msg: 'A wall stands in the stair', at, stair: pl.id });
      if (blocked(pl.foot)) add({ key: `${k}:foot`, level: 'hard', rule: 'stairLanding', msg: `No ${RULES.stairLanding.value} in landing at the foot of the stair: a wall is in the way`, at: ctr(pl.foot), stair: pl.id });
      // the landing at the foot has to be floor: the opening of the stair (or lift) that arrives here may reach under it
      if (inSt.some((x) => x.id !== pl.id && (x.wells || [x.outline]).some((r) => overlapArea([r], pl.foot) > 0.15))) add({ key: `${k}:edge`, level: 'hard', rule: 'stairLanding', kind: 'geometry', msg: 'The landing at the foot of the stair reaches over the opening of the stair below: move one of them', at: ctr(pl.foot), stair: pl.id });
      if (pl.clear != null && pl.clear < RULES.stairHead.value) add({ key: `${k}:head`, level: 'hard', rule: 'stairHead', msg: `Headroom ${Math.floor(pl.clear)} in between turns: at least ${RULES.stairHead.value} in`, at, stair: pl.id });
      if (!opts.above) add({ key: `${k}:above`, level: 'soft', rule: 'stairUp', msg: 'This stair climbs to no level yet: add a level above', at, stair: pl.id });
      else if (aboveRings.length && overlapArea(aboveRings, pl.top) > 0.15) add({ key: `${k}:top`, level: 'hard', rule: 'stairLanding', msg: `At the top, a wall on ${opts.aboveName || 'the level above'} blocks the ${RULES.stairLanding.value} in landing`, at: ctr(pl.top), stair: pl.id });
      // two stairs, or a stair and a lift, in the same place
      for (const o of ownSt) if (o !== pl && !o.esc && (o.lift || o.id > pl.id) && overlapArea([o.outline], pl.outline) > 0.05) { const h = o.lift ? -1 : between(pl, o); if (h != null && h >= PASS) { if (h < RULES.stairHead.value) add({ key: `${k}:pass:${o.id}`, level: 'hard', rule: 'stairHead', msg: `Headroom ${Math.floor(h)} in where one stair passes over the other: at least ${RULES.stairHead.value} in`, at, stair: pl.id, with: o.id }); continue; } add({ key: `${k}:on:${o.id}`, level: 'hard', rule: 'stairClash', msg: o.lift ? 'The stair runs into a lift' : 'Two stairs overlap', at, stair: pl.id, ...(o.lift ? {} : { with: o.id }) }); }
      // each end on a floor: the foot on this level's floor (on Level 1 the ground carries it), the top on the floor above
      const floorHere = (q) => { const c = cellAt(q[0], q[1]), r = c >= 0 ? roomOf[c] : -1; return (r >= 0 && !rooms[r].open) || (opts.belowCover || []).some((g) => inPoly(q, g)); };
      // the place a foot first lands: a tenth of the landing's depth off the first or last riser
      const step = (r, i, j, k, l) => [0.45 * (r[i][0] + r[j][0]) + 0.05 * (r[k][0] + r[l][0]), 0.45 * (r[i][1] + r[j][1]) + 0.05 * (r[k][1] + r[l][1])];
      if (opts.upper && !floorHere(step(pl.foot, 1, 2, 0, 3))) add({ key: `${k}:rest:foot`, level: 'hard', rule: 'stairRest', msg: 'The foot of the stair has no floor under it', at: ctr(pl.foot), stair: pl.id });
      if (opts.above && !floorHere(step(pl.top, 0, 1, 2, 3)) && !(opts.aboveFp || []).some((g) => inPoly(step(pl.top, 0, 1, 2, 3), g))) add({ key: `${k}:rest:top`, level: 'hard', rule: 'stairRest', msg: `The stair arrives where ${opts.aboveName || 'the level above'} has no floor`, at: ctr(pl.top), stair: pl.id });
      pl.footCell = cellAt(pl.foot[0][0] * 0.5 + pl.foot[2][0] * 0.5, pl.foot[0][1] * 0.5 + pl.foot[2][1] * 0.5);
    }
    // a door that swings over a stair's treads below its head on this level (higher up it passes under them), or over the opening of one arriving from below
    const graze = RULES.doorGraze.value / CELL_IN, sweep = (g) => { const P = g.arc && g.hingeP ? [g.hingeP, ...g.arc] : g.swingPoly; return P && P.length > 2 ? P : null; };
    for (const g of doors) { const P = sweep(g); if (!P || !g.valid) continue; const head = g.head || RULES.doorTall.value, hit = ownSt.find((pl) => !pl.lift && (pl.esc ? [...pl.steps, ...pl.landings].map((q) => ({ poly: q.poly, lo: 0, hi: q.top })) : bodies(pl)).some((q) => q.lo < head - 0.5 && (q.lo > 0 || q.hi < head) && overlapDepth([q.poly], P) > graze)), well = !hit && inSt.find((pl) => !pl.lift && (pl.wells || [pl.outline]).some((r) => overlapDepth([r], P) > graze));
      if (hit || well) add({ key: `swing:${g.id}:${(hit || well).id}`, level: 'soft', rule: 'doorSwing', msg: (hit || well).esc ? 'A door swings over the escalator' : hit ? (bodies(hit).some((q) => q.lo < 12 && overlapDepth([q.poly], P) > graze) ? 'A door swings over the stair' : 'A door swings into the underside of the stair') : 'A door opens over the stairwell', at: { x: g.mid?.[0] ?? P[0][0], y: g.mid?.[1] ?? P[0][1] }, stair: (hit || well).id, door: g.id }); }
    // a door under a stair, or beside the low end of one: what the stair leaves of its height, from a foot before it to a foot behind it. A window beside a stair is nothing out of the way; one in a wall that ends under the stair is
    for (const g of [...doors, ...ways]) { if (!g.valid || g.virtual || !g.P) continue; const head = g.head || RULES.doorTall.value, q = leftIn(ownSt.filter((x) => !x.lift && !x.esc), g, head); if (q) add({ key: `under:${g.id}:${q.by.id}`, level: q.h < RULES.doorLow.value ? 'hard' : 'soft', rule: 'underStair', msg: q.h < RULES.doorLow.value ? `The stair closes this door: it leaves ${feetIn(q.h)} of height` : `This door is ${feetIn(head)} high, and the stair leaves ${feetIn(q.h)} there`, at: { x: g.mid[0], y: g.mid[1] }, [g.kind === 'window' ? 'win' : 'door']: g.id, stair: q.by.id }); }
    for (const g of wins) if (g.valid && g.P && s.walls[g.wall]?.under && !ways.includes(g)) { const q = leftIn(ownSt.filter((x) => !x.lift && !x.esc), g, g.head ?? 84, 0); if (q) add({ key: `under:${g.id}:${q.by.id}`, level: 'hard', rule: 'underStair', msg: `This window ends ${feetIn(g.head ?? 84)} high, and the stair over it leaves ${feetIn(q.h)}`, at: { x: g.P[0][0] / 2 + g.P[g.P.length - 1][0] / 2, y: g.P[0][1] / 2 + g.P[g.P.length - 1][1] / 2 }, win: g.id, stair: q.by.id }); }
    // the edge of a stair's opening: how much of it is floor somebody could fall from. Not where a wall, a guard or a shape stands along it, and not beside the last steps, less than 30 in down
    const openEdge = (pl) => {
      const wells = pl.wells || [pl.outline], last = [...pl.steps, ...pl.landings].filter((q) => q.top > pl.rise - 30).map((q) => [...q.poly, q.poly[0]]).concat(pl.arrive?.a ? [[pl.arrive.a, pl.arrive.b]] : []), side = Math.max(0, ...['l', 'r'].map((x) => +pl.build?.side?.[x]?.thick || 0)) / CELL_IN + 1;
      let long = 0, at = null; for (const r of wells) r.forEach((a, i) => { const b = r[(i + 1) % r.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), m = Math.ceil(l); if (l < 1e-6) return; for (let j = 0; j < m; j++) { const f = (j + 0.5) / m, p = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f], n = [(b[1] - a[1]) / l, (a[0] - b[0]) / l];
        const floor = [1, -1].some((z) => { const q = [p[0] + n[0] * z, p[1] + n[1] * z], c = cellAt(q[0], q[1]), k = c >= 0 ? roomOf[c] : -1; return k >= 0 && !rooms[k].open && !wells.some((g) => inPoly(q, g)); }); if (!floor || stood(p) || last.some((L) => toLine(p, L) < side || inPoly(p, L))) continue; long += l / m; at ||= p; } });
      return long > 4 ? { long, at } : null; };
    for (const { pl } of arrivals) if (!pl.lift) {
      const k = `stairIn:${pl.id}`;
      if ((pl.wells || [pl.outline]).some(blocked)) add({ key: `${k}:well`, level: 'hard', rule: 'stairHead', kind: 'geometry', msg: pl.esc ? 'A wall stands over the opening of the escalator' : 'A wall stands over the stairwell', at: ctr(pl.outline), stair: pl.id });
      const bare = openEdge(pl); if (bare) add({ key: `${k}:guard`, level: 'soft', rule: 'guard', msg: `${Math.round(bare.long * CELL_IN / 12)} ft of the edge of the opening over the stair has no guard: draw a guard along it`, at: { x: bare.at[0], y: bare.at[1] }, stair: pl.id });
      if (!pl.esc && blocked(pl.top)) add({ key: `${k}:top`, level: 'hard', rule: 'stairLanding', msg: `No ${RULES.stairLanding.value} in landing where the stair arrives: a wall is in the way`, at: ctr(pl.top), stair: pl.id });
    }
  }
  // garage doors, lifts and escalators: what stands in the way of what moves (moving.js)
  if (ownSt.length || inSt.length || doors.some((g) => g.up)) {
    geoS ||= whole(s, () => O, wallKeyed).geo; const solved = [...geoS.walls.values()];
    movingChecks(s, { add, doors, ownSt, inSt, lifts, opts, walls: solved, rings: solved.flatMap((g) => g.rings), furn: furn.map((p) => ({ ...p, ring: [[p.fp.x, p.fp.y], [p.fp.x + p.fp.w, p.fp.y], [p.fp.x + p.fp.w, p.fp.y + p.fp.h], [p.fp.x, p.fp.y + p.fp.h]] })), inside: (q) => { const c = cellAt(q.x, q.y), r = c >= 0 ? roomOf[c] : -1; return r >= 0 && !rooms[r].out; } });
  }
  // can a body walk from the front door to the foot of each stair?
  if (open && front.length && nav4) for (const pl of ownSt) if (!pl.lift && pl.footCell >= 0 && !nav4.cover[pl.footCell] && roomOf[pl.footCell] >= 0)
    add({ key: `stair:${pl.id}:reach`, level: 'hard', rule: 'body', msg: `A person can't reach the foot of the ${pl.esc ? 'escalator' : 'stair'} from the front door`, at: { x: pl.path[0][0], y: pl.path[0][1] }, stair: pl.id });

  // ---- the level below (opts.below: its footprint): a wall standing past it is carried by a cantilevered slab ----
  // Said once for the level, however many walls it is true of: a floor of balconies is one decision, not sixteen faults
  if (opts.below && opts.below.length) {
    const over = walls.map((w) => ({ w, q: overhangAt(w, opts.below) })).filter((o) => o.q);
    if (over.length) add({ key: `overhang:${over[0].w.id}`, level: 'soft', rule: 'overhang', n: over.length, msg: over.length > 1 ? `${over.length} walls stand past the level below: the slab cantilevers to carry them` : 'A wall stands past the level below: the slab cantilevers to carry it', at: { x: over[0].q[0], y: over[0].q[1] } });
  }
  // a shape that cannot be made, or that nothing is left of (carve.js)
  for (const w of shapesOf(s).wrong) { const p = shapeFoot(s.shapes[w.id]).rings.flat(), mid = (k) => (Math.min(...p.map((q) => q[k])) + Math.max(...p.map((q) => q[k]))) / 2; add({ key: `shape:${w.id}`, level: 'hard', rule: 'shape', msg: `This shape cannot be made: ${w.say}`, at: p.length ? { x: mid(0), y: mid(1) } : null, shape: w.id }); }
  { const q = opts.code && opts.pushed?.now?.worst; if (q?.use > 1) add({ key: 'sideways', level: 'hard', rule: 'sideways', msg: `${sideSay(q)}${opts.pushed.now.heavy >= 1 ? `. ${Math.round(opts.pushed.now.heavy)} ft of brick, block or concrete is not counted` : ''}. An engineer has to check it` }); }
  if (hasFrame(s) || needLintel(s).length) frameChecks(s, { add, doors, stairs: ownSt, cellAt, roomOf, rooms, opts });
  // a slanted roof with no wall under a stretch of its side: one looks in over the ceiling (roofgap.js)
  if (Object.values(s.shapes || {}).some((q) => q.slope?.on)) for (const q of openUnder(s, geoS || whole(s, () => O, wallKeyed).geo, s.clearH ?? 96, ([x, y]) => { const r = rooms[roomAt(cellAt(x, y))]; return !!r && !r.out; }, opts.lid || 0)) add({ key: `roofOpen:${q.id}:${Math.round(q.at[0])},${Math.round(q.at[1])}`, level: 'hard', rule: 'roofOpen', msg: q.part ? `Under the side of the slanted roof a panel leaves ${fmtIn(Math.round(q.len))} open. Make it reach from the ceiling to the roof` : `The slanted roof is open for ${fmtIn(Math.round(q.len))}: no wall reaches it there. Run the wall on, and put an opening in it if one has to pass below`, at: { x: q.at[0], y: q.at[1] }, shape: q.id });
  // a roof that a floor was put over later (follow.js), and a wall that was told to be higher than its storey: it stops at the slab
  const slants = roofsOver(s), mids = (c) => [(c % W) + ox, ((c / W) | 0) + oy], inRoom = (x, y) => { const r = rooms[roomAt(cellAt(x, y))]; return !!r && !r.out; };
  // a bent roof where it cannot be: up through the floor above, down through its own floor, or open beside the roof next to it
  const bentL = slants?.L.filter((r) => bentRoof(r.sh)) || [], bad = (r, C, rule, msg) => { const p = C[C.length >> 1].map((x) => x + 0.5); add({ key: `${rule}:${r.id}`, level: 'hard', rule, msg, at: { x: p[0], y: p[1] }, shape: r.id }); }, sfOf = (C) => Math.max(1, Math.round(C.length / 4)), through = new Set();
  if (bentL.length) {
    const up = (s[ABOVE] || []).filter((r) => r.length > 2), fp = footprint(geoS || whole(s, () => O, wallKeyed).geo), top = s.clearH ?? 96;
    for (const r of bentL) {
      const hi = up.length ? r.cells.where((a, b, i, j) => b > top + 0.5 && isIn([i + 0.5, j + 0.5], up)) : [], lo = r.cells.where((a, b, i, j) => a < -0.5 && isIn([i + 0.5, j + 0.5], fp));
      if (hi.length) { through.add(r.id); bad(r, hi, 'roofFloor', `The bent roof goes up through the floor above, over ${sfOf(hi)} sf. Pull its edge back to the wall up there, or put it on the top level`); }
      if (lo.length) bad(r, lo, 'roofFloor', `The bent roof comes down through this floor, over ${sfOf(lo)} sf. Pull its low corner up, or end the roof before it`);
    }
    for (const q of openBeside(slants, geoS || whole(s, () => O, wallKeyed).geo, (x, y) => inRoom(x, y) && !rooms[roomAt(cellAt(x, y))].said?.sky, top, { s, lid: opts.lid || 0 })) add({ key: `roofOpen:${q.id}:${Math.round(q.at[0])},${Math.round(q.at[1])}`, level: 'hard', rule: 'roofOpen', msg: q.part ? `Beside the bent roof a panel leaves ${fmtIn(Math.round(q.high))} open, for ${fmtIn(Math.round(q.len))}. Make it reach from one roof to the other` : `The bent roof stops ${fmtIn(Math.round(q.high))} off the roof beside it, open for ${fmtIn(Math.round(q.len))}. ${q.on ? 'The wall there ends at the lower one: pull their corners to the same height' : 'End it at a wall, or close it with a panel from one roof to the other'}`, at: { x: q.at[0], y: q.at[1] }, shape: q.id });
    // over a part of the level below that has no walls here: a canopy, or a roof that was meant to come down to it. An eave does not count
    if (opts.below?.length) for (const r of bentL) { const C = r.cells.where((z, _, i, j) => z > 1 && [[0, 0], [6, 0], [-6, 0], [0, 6], [0, -6]].every(([a, b]) => !isIn([i + 0.5 + a, j + 0.5 + b], fp)) && isIn([i + 0.5, j + 0.5], opts.below)); if (C.length >= 16) { const p = C[C.length >> 1]; add({ key: `roofReach:${r.id}`, level: 'soft', rule: 'roofReach', msg: 'This roof reaches out over the level below and is open there. Draw walls under it on this level to close it, or keep it as a canopy', at: { x: p[0] + 0.5, y: p[1] + 0.5 }, shape: r.id }); } }
  }
  { const L = underFloor(drawing).filter((q) => !through.has(q.id)); if (L.length) { const all = L.every((q) => q.all), p = shapeFoot(s.shapes[L[0].id]).rings[0] || [], mid = (k) => (Math.min(...p.map((q) => q[k])) + Math.max(...p.map((q) => q[k]))) / 2; add({ key: `roofUnder:${L[0].id}`, level: 'soft', rule: 'roofUnder', n: L.length, msg: all ? 'This roof lies wholly under the floor above. Delete it, and put one on the top level' : L.every((q) => bentRoof(s.shapes[q.id])) ? 'This bent roof runs in under the floor above. Pull its edge back to the wall up there' : 'The floor above goes through this roof. Press Roof to fit it to what is open to the sky', at: p.length ? { x: mid(0), y: mid(1) } : null, shape: L[0].id }); } }
  { const tall = s.clearH ? walls.filter((w) => !w.stands && w.height != null && w.height > s.clearH + 0.5) : []; if (tall.length) { const w = tall.reduce((a, b) => (b.height > a.height ? b : a)), P = frame(w).at(0.5).p, ft = (x) => fmtIn(Math.round(x)); add({ key: `tallWall:${w.id}`, level: 'soft', rule: 'tallWall', n: tall.length, msg: `${tall.length > 1 ? `${tall.length} walls are` : 'A wall is'} set to ${ft(w.height)}, but this storey has room for ${ft(s.clearH)}: ${tall.length > 1 ? 'they stop' : 'it stops'} there. Make the storey higher to go on up`, at: { x: P[0], y: P[1] }, wall: w.id }); } }
  // a plain shape where a real part belongs (standin.js): one remark for each kind of part
  for (const w of standIns(s)) { const p = shapeFoot(s.shapes[w.ids[0]]).rings[0] || [], mid = (k) => (Math.min(...p.map((q) => q[k])) + Math.max(...p.map((q) => q[k]))) / 2; add({ key: `standin:${w.kind}`, level: 'soft', rule: 'standIn', n: w.ids.length, msg: w.msg, at: p.length ? { x: mid(0), y: mid(1) } : null, shape: w.ids[0], shapes: w.ids }); }
  const geoNow = () => solved || (solved = whole(s, () => O, wallKeyed).geo);
  // a roof that comes down over a window: the opening is cut there as it is built, and nobody would know. One rule for every wall under every roof, on the floor or on a slope
  { const cut = Object.values(drawing.shapes || {}).some((sh) => sh.slope || bentRoof(sh)) && [...Object.values(drawing.wins), ...Object.values(drawing.doors).filter((o) => o.s != null).map((o) => ({ ...o, sill: 0, head: o.head || RULES.doorTall.value, door_: true }))].map((o) => ({ o, by: overhead(drawing, o, { get geo() { return geoNow(); } }) })).filter((q) => q.by != null && q.by < -0.5 && drawing.walls[q.o.wall]); if (cut?.length) { const w = cut.sort((a, b) => a.by - b.by)[0], P = frame(drawing.walls[w.o.wall]).at(w.o.s + w.o.width / 2).p, by = Math.round(-w.by); add({ key: `roofCut:${w.o.id}`, level: 'soft', rule: 'roofCut', n: cut.length, msg: cut.length > 1 ? `The roof cuts off the top of ${cut.length} ${cut.every((q) => q.o.door_) ? 'doors' : cut.some((q) => q.o.door_) ? 'windows and doors' : 'windows'}, up to ${by} in` : `The roof cuts ${by} in off the top of a ${w.o.door_ ? 'door' : 'window'}`, at: { x: P[0], y: P[1] }, [w.o.door_ ? 'door' : 'win']: w.o.id }); } }
  labelRooms(rooms, roomOf, occ, F);
  if (opts.garden) { try { checks.push(...opts.garden(s)); } catch (e) { console.warn('garden advice', e); } }      // gardenadvice.js, handed in: the checks need nothing of the plants
  // a door that goes into its wall needs that much wall beside it, and one on a rail that much clear wall to slide over
  for (const g of doors) if (g.valid && (g.how === 'pocket' || g.how === 'barn') && g.gap) for (const e of g.twin ? [0, 1] : [g.hinge ? 1 : 0]) {
    const [l, r] = besideOf(s.doors[g.id]), need = g.leaf * CELL_IN + RULES.pocketRoom.value, have = g.gap[e]; if ((e ? r : l) > 0) add({ key: `pocket:${g.id}:${e}`, level: g.how === 'pocket' ? 'hard' : 'soft', rule: 'pocketRoom', msg: `This door slides to a side that has glass beside it. Slide it the other way`, at: { x: g.mid[0], y: g.mid[1] }, door: g.id });
    else if (have < need - 0.05) add({ key: `pocket:${g.id}:${e}`, level: g.how === 'pocket' ? 'hard' : 'soft', rule: 'pocketRoom', msg: `This door slides ${g.how === 'pocket' ? 'into' : 'along'} ${Math.round(need)} in of wall, and ${Math.max(0, Math.round(have * 4) / 4)} in is free on that side`, at: { x: g.mid[0], y: g.mid[1] }, door: g.id });
  }
  for (const p of furn) if (p.sits === 'top' && !p.host && !p.f.hide) add({ key: `rests:${p.f.id}`, level: 'soft', rule: 'rests', msg: `${p.def.name} is made to stand on something, and stands on the floor`, at: { x: p.cx, y: p.cy }, furn: p.f.id });
  // what hangs on a wall across a window: a TV, a picture or a mirror over the glass or its frame (owner, 2026-12-27: a TV stood over the edge of a window, and only a section showed it)
  for (const p of furn) {
    const f = p.f, z = f.z ?? goodOf(f.sym)?.z ?? 0, W = f.w ?? p.def.w, D = f.d ?? p.def.d, H = f.h ?? p.def.h ?? 0; if (f.hide || !(z >= 12) || D > 14 || H < 6 || /curtain|blind|shade|drape|valance/i.test(`${f.sym || ''} ${p.def.name}`)) continue;
    const odd = f.rot % 2, c = [f.x + (odd ? D : W) / 12, f.y + (odd ? W : D) / 12], w = [...wins].find((g) => { if (!g.valid || !g.P || g.fill === 'none' || g.fill === 'solid' || !s.walls[g.wall] || z > (g.head ?? 84) - 1 || z + H < (g.sill ?? 30) + 1) return false; const a = g.P[0], b = g.P[g.P.length - 1], l = Math.hypot(b[0] - a[0], b[1] - a[1]); if (l < 1e-6) return false; const u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], q = [c[0] - a[0], c[1] - a[1]], along = q[0] * u[0] + q[1] * u[1], off = Math.abs(q[1] * u[0] - q[0] * u[1]), half = (Math.abs(u[odd ? 1 : 0]) * W) / 12; return off < (s.walls[g.wall].thick ?? 4.5) / 12 + D / 12 + 0.5 && along + half > -0.5 && along - half < l + 0.5; });
    if (w) add({ key: `wallwin:${f.id}`, level: 'soft', rule: 'wallWindow', msg: `${p.def.name} hangs across a window`, at: { x: p.cx, y: p.cy }, furn: f.id });
  }
  // walls that stop at the ceiling height under a slanted roof that is not theirs: there is a gap over them, which the plan does not show
  { const R = shapesOf(s).drawn.filter((b) => b.as === 'roof' && b.mesh && s.shapes[b.id]?.slope && !b.hide), own = new Set(R.flatMap((r) => s.shapes[r.id].slope.on || [])); if (R.some((r) => s.shapes[r.id].slope.on?.length)) { const short = Object.values(s.walls).filter((w) => !w.kind && !w.hide && !own.has(w.id) && (() => { const F = frame(w), m = F.at(F.L / 2); return [1, -1].every((d) => { const i = Math.floor(m.p[0] + m.n[0] * d * 1.2 - ox), j = Math.floor(m.p[1] + m.n[1] * d * 1.2 - oy), r = i >= 0 && j >= 0 && i < W && j < H ? roomOf[j * W + i] : -1; return r >= 0 && !rooms[r]?.out; }); })()).map((w) => { const F = frame(w), g = [0.25, 0.5, 0.75].map((k) => { const p = F.at(F.L * k).p, z = R.map((r) => roofUnder(r.mesh, p[0] * 6, p[1] * 6)).filter((v) => v != null); return z.length ? Math.min(...z) - (w.height || s.clearH || 96) : -1; }); return { w, gap: Math.min(...g), most: Math.max(...g), at: F.at(F.L / 2).p }; }).filter((q) => q.gap > 6); if (short.length) add({ key: 'wallroof', level: 'soft', rule: 'wallRoof', n: short.length, msg: short.length === 1 ? `A wall stops ${fmtIn(Math.round(short[0].most))} under the slanted roof over it` : `${short.length} walls stop short of the slanted roof over them, by up to ${fmtIn(Math.round(Math.max(...short.map((q) => q.most))))}`, at: { x: short[0].at[0], y: short[0].at[1] }, wall: short[0].w.id, walls: short.map((q) => q.w.id) }); } }
  // a beam that stops a little short of the slope over it: it holds nothing and looks as if it floats
  { const D = shapesOf(s).drawn, R = D.filter((b) => b.as === 'roof' && b.mesh && s.shapes[b.id]?.slope); if (R.length) for (const b of D) { if (b.as !== 'beam' || !b.mesh?.v?.length) continue; const top = Math.max(...b.mesh.v.map((q) => q[2])), gaps = b.mesh.v.filter((q) => q[2] > top - 6).map((q) => { const z = R.map((r) => roofUnder(r.mesh, q[0], q[1])).filter((v) => v != null); return z.length ? Math.min(...z) - q[2] : Infinity; }), gap = Math.min(...gaps); if (gap > 0.5 && gap < 14) { const q = b.mesh.v.find((v) => v[2] > top - 6); add({ key: `beamroof:${b.id}`, level: 'soft', rule: 'beamRoof', msg: `${s.shapes[b.id]?.name || 'A beam'} stops ${Math.round(gap)} in short of the roof over it`, at: { x: q[0] / 6, y: q[1] / 6 }, shape: b.id }); } } }
  // what stands in a room and up through the roof over it, and how much of each room is high enough to stand in
  if (slants) {
    const feet = (v) => fmtIn(Math.max(0, Math.floor(v))), tall = (key, def, z, P, more) => { const q = P.map((p) => slants.at(...p)).filter(Boolean), h = q.length ? Math.min(...q.map((x) => x[0])) : Infinity, at = [0, 1].map((k) => P.reduce((a, p) => a + p[k], 0) / P.length); if (z + def.h > h + 0.5 && inRoom(...at)) add({ key, level: 'hard', rule: 'roofPiece', msg: `${def.name} is ${feet(def.h)} tall and stands up through the roof, which is ${feet(h)} high there`, at: { x: at[0], y: at[1] }, ...more }); };
    for (const p of furn) { const R = p.draw; if (!p.f.hide && p.sits !== 'ceiling') tall(`roofPiece:${p.f.id}`, p.def, p.z || 0, [[R.x, R.y], [R.x + R.w, R.y], [R.x + R.w, R.y + R.h], [R.x, R.y + R.h]], { furn: p.f.id }); }
    for (const p of cases) if (!p.c.hide && !p.Q.say) for (const [i, P] of p.Q.built.entries()) tall(`case:${p.id}:roof${i || ''}`, p.def, 0, P, { case: p.id });
    const flat = s.clearH ?? 96; let inWall = null; for (const rm of rooms) { if (rm.open || rm.out || !rm.cells.some((c) => slants.cell(...mids(c))?.[0] < flat - 0.5)) continue; if (!inWall) { const shut = closedIn(geoS || whole(s, () => O, wallKeyed).geo); inWall = [...shut.body, ...shut.holes]; } let five = 0, seven = 0, none = 0, low = false; const near = inWall.filter(({ b }) => b[0] <= rm.maxI + ox + 1 && b[2] >= rm.minI + ox && b[1] <= rm.maxJ + oy + 1 && b[3] >= rm.minJ + oy).map((q) => q.r), own = rm.cells.filter((c) => !isIn([(c % W) + ox + 0.5, ((c / W) | 0) + oy + 0.5], near)), k = rm.area / (own.length || 1); for (const c of own) { const q = slants.cell(...mids(c)), h = q ? q[0] : flat; if (h < flat - 0.5) low = true; if (h >= RULES.slopeCeil.low) five++; if (h >= RULES.slopeCeil.value) seven++; if (h < 6) none++; } if (!low || seven === own.length) continue; rm.head = { five: five * k, seven: seven * k, none: none * k, bent: bentL.length > 0 };
      if (rm.head.none >= 1) add({ key: `roofLow:${rm.minI + ox},${rm.minJ + oy}`, level: 'soft', rule: 'roofLow', msg: `${rm.name || 'A room'} has no height over ${Math.round(rm.head.none)} of its ${Math.round(rm.area)} sf: the roof comes down to the floor there`, at: { x: (rm.minI + rm.maxI + 1) / 2 + ox, y: (rm.minJ + rm.maxJ + 1) / 2 + oy } }); }
  }
  // ---- pitched roofs (roof.js) ----
  const roofs = Object.values(s.roofs || {}).filter((r) => !r.hide); if (roofs.length) {
    const flat = s.clearH ?? 96, low = (P) => P.reduce((m, [x, y]) => Math.min(m, underAt(roofs, x, y, flat) ?? Infinity), Infinity), feet = (v) => `${Math.floor(v / 12)} ft ${Math.max(0, Math.floor(v % 12))} in`;
    for (const g of [...doors, ...wins]) { if (!g.valid || g.entry || g.virtual || !g.mid && !g.P) continue; const w = s.walls[g.wall]; if (!w) continue; const F = frame(w), a = g.s0 ?? F.along(g.P[0]), b = g.s1 ?? F.along(g.P[g.P.length - 1]), h = low([F.at(a).p, F.at(b).p]), head = g.kind === 'window' ? g.head ?? 84 : g.head || RULES.doorTall.value; if (head > h + 0.05) add({ key: `roofOpening:${g.id}`, level: 'hard', rule: 'roofOpening', msg: `A ${g.kind === 'window' ? 'window' : 'door'} is ${feet(head)} tall at its top, but the roof comes down to ${feet(h)} there`, at: { x: F.at((a + b) / 2).p[0], y: F.at((a + b) / 2).p[1] }, [g.kind === 'window' ? 'win' : 'door']: g.id }); }
    for (const p of furn) { if (p.f.hide) continue; const R = p.draw, h = low([[R.x, R.y], [R.x + R.w, R.y], [R.x, R.y + R.h], [R.x + R.w, R.y + R.h]]); if ((p.z || 0) + p.def.h > h + 0.5 && p.sits !== 'ceiling') add({ key: `roofPiece:${p.f.id}`, level: 'hard', rule: 'roofPiece', msg: `${p.def.name} is ${feet(p.def.h)} tall and stands up through the roof, which is ${feet(h)} high there`, at: { x: R.x + R.w / 2, y: R.y + R.h / 2 }, furn: p.f.id }); }
    for (const p of cases) { if (p.c.hide || p.Q.say) continue; const h = Math.min(...p.Q.built.map(low)); if (p.def.h > h + 0.5) add({ key: `case:${p.id}:roof`, level: 'hard', rule: 'roofPiece', msg: `${p.def.name} is ${feet(p.def.h)} tall and stands up through the roof, which is ${feet(h)} high there`, at: { x: p.cx, y: p.cy }, case: p.id }); }
    for (const r of roofs) for (const k of eavesOf(r)) { const [a, b] = { n: [[r.x, r.y], [r.x + r.w, r.y]], s: [[r.x, r.y + r.d], [r.x + r.w, r.y + r.d]], w: [[r.x, r.y], [r.x, r.y + r.d]], e: [[r.x + r.w, r.y], [r.x + r.w, r.y + r.d]] }[k]; let on = false; for (let i = 0; i <= 24 && !on; i++) { const q = [a[0] + ((b[0] - a[0]) * i) / 24, a[1] + ((b[1] - a[1]) * i) / 24]; on = walls.some((w) => closest(centerline(w), q).d < 1.5) || roofs.some((o) => o !== r && (underAt([o], q[0], q[1], flat, 0) ?? -1) > (r.plate ?? flat) + 0.5); } if (!on) add({ key: `roofRest:${r.id}:${k}`, level: 'soft', rule: 'roofRest', msg: `Nothing stands under the ${{ n: 'upper', s: 'lower', e: 'right', w: 'left' }[k]} eave of a roof`, at: { x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 }, roof: r.id }); }
  }
  if (roofs.length || rooms.some((rm) => rm.under || rm.head)) { const flat = s.clearH ?? 96;
    for (const rm of rooms) { if (rm.open || rm.out || !/Bedroom|Living|Dining|Study|Office|Family/.test(rm.tag || '')) continue; let five = 0, seven = 0, any = false; for (const c of rm.cells) { const x = (c % W) + 0.5 + ox, y = ((c / W) | 0) + 0.5 + oy, a = [roofs.length ? underAt(roofs, x, y, flat, 0) : null, rm.head ? slants.cell(...mids(c))?.[0] : null].reduce((m, v) => (v == null ? m : m == null ? v : Math.min(m, v)), null), b = rm.under ? heightAt(ownSt, x, y) : null, h = a == null ? b : b == null ? a : Math.min(a, b); if (h != null) any = true; if ((h ?? flat) >= RULES.slopeCeil.low) five += 0.25; if ((h ?? flat) >= RULES.slopeCeil.value) seven += 0.25; } if (any && (five < RULES.slopeCeil.area || seven < RULES.slopeCeil.area / 2)) add({ key: `slopeCeil:${rm.minI + ox},${rm.minJ + oy}`, level: 'hard', rule: 'slopeCeil', msg: `${rm.name || 'A room'} has ${Math.round(five)} sf with a ceiling of 5 ft or more, ${Math.round(seven)} sf with 7 ft or more: at least ${RULES.slopeCeil.area} and ${RULES.slopeCeil.area / 2}`, at: { x: (rm.minI + rm.maxI + 1) / 2 + ox, y: (rm.minJ + rm.maxJ + 1) / 2 + oy } }); }
  }
  // a light of a lighting plan needs something to hang on (src/lighting/)
  for (const p of furn) { if (!isLighting(p.f) || !(p.f.leg || /^(light|switch)_/.test(p.f.sym)) || p.f.hide) continue; const at = { x: p.cx, y: p.cy }, say = (msg) => add({ key: `hangs:${p.f.id}`, level: 'soft', rule: 'hangs', msg, at, furn: p.f.id });
    if (p.sits === 'ceiling' && !(p.room && !p.room.out && !p.room.open) && underside(s, p.draw.x + p.draw.w / 2, p.draw.y + p.draw.h / 2) == null && !(opts.above && (opts.aboveFp || []).reduce((n, r) => n + (inPoly([p.draw.x + p.draw.w / 2, p.draw.y + p.draw.h / 2], r) ? 1 : 0), 0) % 2)) say(`${p.def.name} has no ceiling or roof over it here`);
    if (p.sits === 'wall') { const b = [[p.draw.x + p.draw.w / 2, p.draw.y], [p.draw.x + p.draw.w, p.draw.y + p.draw.h / 2], [p.draw.x + p.draw.w / 2, p.draw.y + p.draw.h], [p.draw.x, p.draw.y + p.draw.h / 2]][((p.rot % 4) + 4) % 4], on = [...(open ? [] : shellWalls(s.shell)), ...walls].some((w) => closest(centerline(w), b).d <= wallT(w) / 2 + 0.35) || cases.some((c) => c.Q.outline?.length > 2 && (inPoly(b, c.Q.outline) || closest([...c.Q.outline, c.Q.outline[0]], b).d < 0.5)); if (!on) say(`${p.def.name} has no wall behind it any more`); }
  }
  if (opts.code) for (const c of lightAdvice(s, { rooms, roomOf, W, H, ox, oy, furn, doors, cases, stairs: ownSt, stairsIn: inSt }, opts)) add(c);
  // Building code is advice, and only when asked for (opts.code; the wheelchair lens asks for its own). It gets a level of its
  // own, so nothing that looks for a 'hard' problem can ever refuse, skip or redden something on code grounds.
  // hard and soft count geometry and design notes; counts keeps the three kinds apart.
  for (const c of checks) { c.kind = kindOf(c); if (c.kind === 'code') { c.below = c.level === 'hard'; c.level = 'code'; } }
  const shown = checks.filter((c) => c.kind !== 'code' || opts.code || c.tag === 'access' || (c.tag === 'clear' && opts.clear));
  const tally = { geometry: 0, note: 0, code: 0, garden: 0 }; for (const c of shown) tally[c.kind]++;
  const hard = shown.filter((c) => c.level === 'hard').length, soft = shown.filter((c) => c.level === 'soft').length;
  return {
    W, H, vE, hE, roomOf, rooms, doors, wins, liftDoors, furn, cases, tops, clearAt, occ, checks: shown, counts: tally, hard, soft, rays, bathPath, pinch, day,
    _geo: geoS || undefined, stairs: ownSt, stairsIn: inSt,
    get geo() { return this._geo || (this._geo = geoNow()); }, solids, niches,   // solved wall geometry, only when something draws it
    // this level's walls with other openings coming up from below: only the wall geometry is worked out again
    navAt, wayIn,
    sunOn: (sun, withNbr = true) => { let n = 0; if (sun.up) for (let c = 0; c < N; c++) if (roomOf[c] >= 0 && !rooms[roomOf[c]].out && sunny((c % W) + 0.5 + ox, ((c / W) | 0) + 0.5 + oy, 0, sun, withNbr) != null) n++; return n * CELL_FT * CELL_FT; },      // square feet of floor in the sun at any other moment
    // square feet in the sun, room by room (every stride-th square), with the neighbours and as if they were not there
    sunRooms: (sun, stride = 1) => { const on = new Float64Array(rooms.length), bare = new Float64Array(rooms.length), a = stride * CELL_FT * CELL_FT; if (sun.up) for (let c = 0; c < N; c += stride) { const r = roomOf[c]; if (r < 0 || rooms[r].out) continue; const x = (c % W) + 0.5 + ox, y = ((c / W) | 0) + 0.5 + oy; if (sunny(x, y, 0, sun, false) == null) continue; bare[r] += a; if (!nbr || !inNbr(x, y, 0, sun)) on[r] += a; } return { on, bare }; },
    through: (list) => ({ furn, geo: solveWalls(s, [...O.all, ...upGeoms(s, list)]) }),
    nav4, navWC, header, entryRoom, site, sunNow, sunCells, ox, oy, open, entry: en, entryMark, front: front.map((f) => f.g.id),
    // inside: what is clear between the walls, room by room. gross: out to the outside faces, walls and all, without what lies in the open behind a railing
    metrics: { get inside() { return rooms.reduce((a, r) => a + (r.open || r.out ? 0 : r.area), 0); }, get gross() { return (footprint(whole(s, () => O, wallKeyed).geo, guardsOf(s)).reduce((a, r) => a + ringArea(r), 0) * CELL_IN * CELL_IN) / 144; }, circulation, efficiency: onGrid ? (onGrid - circulation) / onGrid : 1, newRisers, stacksUsed: used.size, wetRooms: wetRooms.length, br, ba },
  };
}

// Columns and beams (structure.js). What contradicts itself (an end in the air, a beam through a door) is geometry and always said; what they carry beside what they can take, and how low one
// may hang, is code: only when asked for. A missing lintel is a remark
function frameChecks(s, { add, doors, stairs, cellAt, roomOf, rooms, opts }) {
  framingOf(s);      // how high each column goes under the roofs, before anything is said of it
  for (const [i, w] of standing(s, opts.frameBelow || null).entries()) add({ key: `held:${w.id}:${w.code}:${i}`, level: w.hard ? 'hard' : 'soft', rule: w.code === 'clash' ? 'beamClash' : 'held', msg: w.say, at: w.at, member: w.id });
  // one remark for all that are short of a lintel for the same reason; the card of each says it of that one
  for (const why of new Set(needLintel(s).map((n) => n.why))) { const L = needLintel(s).filter((n) => n.why === why), n = L[0], k = L.length, D = L.filter((q) => q.door).length; add({ key: `lintel:${why}`, level: 'soft', rule: 'lintel', n: k, msg: k === 1 ? `${n.door ? 'A door' : 'A window'} stands in a wall that ${why}, with no lintel over it` : `${k} ${D === k ? 'doors' : D ? 'doors and windows' : 'windows'} stand in a wall that ${why}, with no lintel over them`, one: `It stands in a wall that ${why}, with no lintel over it`, at: n.at, opening: n.o, openings: L.map((q) => q.o) }); }
  const f = membersOf(s), mid = (l) => { const x = (l.x0 + l.x1) / 12; const p = spot(l, x * 6).p; return { x: p[0], y: p[1] }; }, low = new Set();
  for (const l of f.lines) { if (l.el.role === 'lintel') continue; const R = [footOfMember(s, l.id)[l.i]], once = (k, c) => { if (!low.has(l.id + k)) { low.add(l.id + k); add({ key: `beam:${l.id}:${k}`, member: l.id, ...c }); } }, N = nameOf(s, l.id), low_ = lowest(l);
    for (const g of doors) { const P = g.arc && g.hingeP ? [g.hingeP, ...g.arc] : g.swingPoly, head = g.head || RULES.doorTall.value; if (P?.length > 2 && low_ < head && l.top > 0 && overlapDepth(R, P) > RULES.doorGraze.value / CELL_IN) once(`door${g.id}`, { level: 'hard', rule: 'beamClash', msg: `${N} is in the way of a door: it hangs ${Math.round(low_)} in above the floor, and the door is ${Math.round(head)} in high`, at: { x: g.mid?.[0] ?? P[0][0], y: g.mid?.[1] ?? P[0][1] } }); }
    for (const pl of stairs) if (!pl.lift) { let least = Infinity, at = null; for (const q of [...pl.steps, ...pl.landings]) if (overlapDepth(R, q.poly) > 0.05 && l.top > q.top) { const h = low_ - q.top; if (h < least) { least = h; at = q.poly; } } if (least < RULES.stairHead.value) once(`stair${pl.id}`, { level: 'hard', rule: least <= 0 ? 'beamClash' : 'stairHead', msg: least <= 0 ? `${N} runs through the stair` : `${N} is too low over the stair: ${Math.floor(least)} in clear`, at: { x: at[0][0], y: at[0][1] } }); }
    if (low_ < RULES.beamHead.value && l.top > 1) { const n = 12; for (let i = 0; i <= n; i++) { const x = (l.x0 + ((l.x1 - l.x0) * i) / n) / 6, p = spot(l, x * 6).p, c = cellAt(p[0], p[1]), r = c >= 0 ? roomOf[c] : -1; if (r >= 0 && !rooms[r].out) { once('head', { level: 'hard', rule: 'beamHead', msg: `${N} is too low to walk under: ${Math.floor(low_)} in above the floor`, at: { x: p[0], y: p[1] } }); break; } } } }
  if (!opts.code) return; const W = workOut(s, { above: opts.frameAbove || null, air: opts.frameAir || null });
  // what stands on this level's ceiling with nothing found under it: said once for the heaviest, and only where the frame is drawn
  if (hasFrame(s) && W.lost.length) { const q = W.lost.reduce((a, b) => (b.lb > a.lb ? b : a)), lb = W.lost.reduce((a, b) => a + b.lb, 0); if (lb > 200) add({ key: 'loose', level: 'soft', rule: 'spanAll', msg: `${Math.round(lb / 10) * 10} lb from the level above (${q.name}) comes down where no beam, joist, column or wall was found under it, and is not counted`, at: { x: q.at[0], y: q.at[1] } }); }
  // the walls the beams rest on: the hardest worked place of each, and what cannot be worked out (underbeam.js)
  for (const q of wallsOver(W)) add({ key: `under:${q.wall}:${q.on[0]}:${Math.round(q.u)}`, level: 'hard', rule: 'wallUnder', msg: `The wall under ${whoRests(s, q)}: ${CHECK[q.worst.k].toLowerCase()} at ${pct(q.worst.use)} of its limit (${checkSay(s, q.worst)}). An engineer has to check it`, at: { x: q.at[0], y: q.at[1] }, wall: q.wall });
  for (const { id, spots } of W.under.values()) { const q = spots.find((x) => x.say && !x.say.startsWith('what rests')); if (q) add({ key: `under:${id}:not`, level: 'soft', rule: 'wallUnder', msg: `The wall under ${whoRests(s, q)} was not worked out: ${q.say}`, at: { x: q.at[0], y: q.at[1] }, wall: id }); }
  for (const r of W.all) { const P = r.line ? mid(r.line) : r.at ? { x: r.at[0], y: r.at[1] } : null, N = nameOf(s, r.id); if (r.say) { if (!standing(s).some((w) => w.id === r.id)) add({ key: `span:${r.id}`, level: 'soft', rule: 'spanAll', msg: `${N} was not worked out: ${r.say}`, at: P, member: r.id }); continue; } for (const c of r.checks) if (c.use > 1) add({ key: `span:${r.id}:${c.k}`, level: 'hard', rule: 'spanAll', msg: c.k === 'lift' && !c.lim ? `${N}: ${checkSay(s, c)}. An engineer has to check it` : `${N}: ${CHECK[c.k].toLowerCase()} at ${pct(c.use)} of its limit (${checkSay(s, c)}). An engineer has to check it`, at: P, member: r.id }); }
}
function centre(rm, F) {
  return { x: (rm.minI + rm.maxI + 1) / 2 + F.ox, y: (rm.minJ + rm.maxJ + 1) / 2 + F.oy };
}

function fitsSquare(rm, roomOf, occ, F, k, needFree) {
  const W = F.W, H = F.H;
  const P = prefix2(W, H, (i, j) => (roomOf[j * W + i] === rm.id && (!needFree || occ[j * W + i] < 0) ? 1 : 0));
  for (let j = rm.minJ; j + k <= rm.maxJ + 1; j++) for (let i = rm.minI; i + k <= rm.maxI + 1; i++) if (P(i, j, i + k, j + k) === k * k) { rm.turnAt = { x: i + k / 2 + F.ox, y: j + k / 2 + F.oy, r: k / 2 }; return true; }
  return false;
}

export function startSquares(s, k) {
  const g = entryDoor(s), W = s.shell.w, H = s.shell.h, out = [];
  for (let t = g.lo - k + 1; t < g.hi; t++) {
    if (g.v) out.push([g.c === 0 ? 0 : W - k, t]); else out.push([t, g.c === 0 ? 0 : H - k]);
  }
  return out;
}

export function navigate(ctx, k, starts) {
  const { W, H, PO, PV, PH, ox = 0, oy = 0 } = ctx;
  const PW = W - k + 1, PHh = H - k + 1;
  if (PW <= 0 || PHh <= 0) return null;
  const ok = new Uint8Array(PW * PHh);
  for (let j = 0; j < PHh; j++) for (let i = 0; i < PW; i++)
    ok[j * PW + i] = PO(i + ox, j + oy, i + k + ox, j + k + oy) === 0 && PV(i + 1 + ox, j + oy, i + k + ox, j + k + oy) === 0 && PH(i + ox, j + 1 + oy, i + k + ox, j + k + oy) === 0 ? 1 : 0;
  const par = new Int32Array(PW * PHh).fill(-2), order = [];
  for (const [i, j] of starts) {
    if (i < 0 || j < 0 || i >= PW || j >= PHh) continue;
    const p = j * PW + i; if (ok[p] && par[p] === -2) { par[p] = -1; order.push(p); }
  }
  const go = (n, p) => { if (ok[n] && par[n] === -2) { par[n] = p; order.push(n); } };
  for (let h = 0; h < order.length; h++) {
    const p = order[h], i = p % PW, j = (p / PW) | 0;
    if (i + 1 < PW) go(p + 1, p); if (i > 0) go(p - 1, p); if (j + 1 < PHh) go(p + PW, p); if (j > 0) go(p - PW, p);
  }
  const C = W + 1, diff = new Int32Array(C * (H + 1));
  for (const p of order) {
    const i = p % PW, j = (p / PW) | 0;
    diff[j * C + i]++; diff[j * C + i + k]--; diff[(j + k) * C + i]--; diff[(j + k) * C + i + k]++;
  }
  const cover = new Uint8Array(W * H);
  const row = new Int32Array(C);
  for (let j = 0; j < H; j++) {
    let run = 0;
    for (let i = 0; i < W; i++) { row[i] += diff[j * C + i]; run += row[i]; cover[j * W + i] = run > 0 ? 1 : 0; }
  }
  return { k, PW, par, order, cover, ok, ox, oy };
}

export function pathTo(nav, R) {
  const { k, PW, par, order, ox = 0, oy = 0 } = nav;
  for (const p of order) {
    const i = (p % PW) + ox, j = ((p / PW) | 0) + oy;
    if (i < R.x + R.w && i + k > R.x && j < R.y + R.h && j + k > R.y) {
      const path = []; let c = p;
      while (c >= 0) { path.push({ i: (c % PW) + ox, j: ((c / PW) | 0) + oy }); c = par[c]; }
      return path.reverse();
    }
  }
  return null;
}

function labelRooms(rooms, roomOf, occ, F) {
  const W = F.W, H = F.H;
  const N = W * H, dist = new Int16Array(N).fill(-1), q = [];
  for (let c = 0; c < N; c++) {
    const i = c % W, j = (c / W) | 0, r = roomOf[c];
    const edge = i === 0 || j === 0 || i === W - 1 || j === H - 1 || roomOf[c - 1] !== r || roomOf[c + 1] !== r || roomOf[c - W] !== r || roomOf[c + W] !== r;
    if (edge) { dist[c] = 0; q.push(c); }
  }
  for (let h = 0; h < q.length; h++) {
    const c = q[h], i = c % W;
    for (const n of [i + 1 < W ? c + 1 : -1, i > 0 ? c - 1 : -1, c + W < N ? c + W : -1, c - W >= 0 ? c - W : -1])
      if (n >= 0 && dist[n] < 0 && roomOf[n] === roomOf[c]) { dist[n] = dist[c] + 1; q.push(n); }
  }
  for (const rm of rooms) {
    let best = -1e9, bc = rm.cells[0];
    for (const c of rm.cells) { const sc = dist[c] - (occ[c] >= 0 ? 50 : 0); if (sc > best) { best = sc; bc = c; } }
    rm.label = { x: (bc % W) + 0.5 + F.ox, y: ((bc / W) | 0) + 0.5 + F.oy };
  }
}
