// elevation.js: one wall seen square on, to draw and shape the openings in it (2026-12-20).
//
// It edits nothing itself: every change is an op handed to the app (commit), and while something is dragged or pointed at, the same op is
// only tried (preview), so plan and 3D show it on the real building. x runs along the wall in cells, z is inches above the floor.
// Every drag has a field or a button that does the same.
import { panelCut, doorCut, holesOf, nextPanel } from './pattern.js';
import { cutLeaf, isGate } from './doors.js';
import { finger } from './finger.js';
import { frame, standing, bays, doorIn, FRAME, openingGeom } from './openings.js';
import { wallT, wallHs, pastBy, centerline, dist, CELL_IN, peers } from './walls.js';
import { flattened, outline, facets, shaped, riseOf, springOf, nameOf, radiusOf, widthIn } from './profile.js';
import { solveRow, rowOptions, locksOf, fitShape, rearranged, rowFrom, lostDoors, patternOf, tierAt, shrunk, refusal, NONE, slides, keepPlaces } from './rows.js';
import { ENDS } from './distribute.js';
import { bare } from './through.js';
import { clearAlong } from './clear.js';
import { ways, inside } from './fit.js';
import { rid } from './model.js';
import { levelOfGround } from './ground.js';
import { formOf, groundAt } from './terrain.js';
import { outlineEditor } from './outlines.js';
import { simple } from './loft.js';
import { isSolid, EXTRA } from './form.js';
import { isNiche, deepOf, mostIn, riders, hostOf, coverOf, within } from './niche.js';
import { takePiece, layPiece, roomFor, stretched, SHORT } from './wallpiece.js';
import { outOf, joineryOf, marksOf, designOf, besideOf, leafIn, archDoor, archParts, doorTopOp } from './joinery.js';
import { piecesOf, hasPieces } from './bay.js';
import { FACES, paintName } from './finish.js';
import { hue } from './materials.js';
import { builtLevel, project, raised } from './built.js';
import { partsOf as caseParts } from './casework.js';
import { cutLevel, cutsOnWall, roofOnWall, roomOver } from './carve.js';
import { fmtIn, parseLength } from './units.js';
import { foot } from './paper.js';
import { linesUnder } from './roofs.js';
import { upOf, footAt, lowered, lifted, dormerOf, frontOf, overhead } from './dormer.js';
import { frameOf, holds } from './structure.js';
import { DOOR_H } from './prisms.js';
import { RULES } from './rules.js';

const MIN = 6, DOOR_IN = 80, r6 = (v) => Math.round(v * 1e6) / 1e6, M = (inches) => (inches * 0.0254).toFixed(2) + ' m', both = (i) => `${fmtIn(i)} · ${M(i)}`;
// as high as it is really built: a wall typed taller than its level stops under the slab above, in 3D and in IFC too
const builtH = (s, w) => Math.min(wallHs(s, w), (s.clearH ?? Infinity) + pastBy(s, w));
const short = (name) => { const t = name.replace(/\s*\(.*$/, '') || name; return t.length > 16 ? t.slice(0, 15) + '…' : t; };      // beside the drawing there is room for a short name
const el = (h) => { const d = document.createElement('div'); d.innerHTML = h.trim(); return d.firstElementChild; };

// app: { state(), A(), sel(), select(id), commit(op), preview(op | null), toast(t), closed() }
export function openElevation(app, wallId, sel = null) {
  // A wall that stands on a roof (dormer.js): its heights are read from the slope at its foot, and the walls it is solved with are those of its dormer
  const real = app, foot = () => footAt(real.state(), wallId), up_ = !!real.state().walls[wallId]?.stands; if (up_) { let was = null; const low = (s) => lowered(s, wallId), lift = (op) => lifted(op, real.state(), wallId);
    app = { ...real, state: () => low(real.state()), A: () => { const A = real.A(), s = real.state(); if (was?.A !== A || was.s !== s) was = { A, s, q: A && { ...A, geo: upOf(s).find((u) => u.geo.walls.has(wallId))?.geo || A.geo } }; return was.q; }, commit: (op) => real.commit(lift(op)), preview: (op) => low(real.preview(lift(op))), trial: (op) => low(real.trial(lift(op))), above: () => [], house: real.house && (() => real.house(real.A())), face: (P, n, high) => real.face(P, n, high + foot() / 12) }; }
  const box = el(`<section id="elev" class="float elev" aria-label="Elevation of one wall">
    <header><b id="evT"></b><span class="segs" role="group" aria-label="Shape to draw">
      <button data-sh="arch" title="Drag on the wall to draw an arch">Arch</button><button data-sh="rect" title="Drag on the wall to draw a rectangle">Rectangle</button><button data-sh="free" title="Click corner after corner to draw any outline">Draw</button></span>
      <span class="segs" role="group" aria-label="What fills it"><button data-fi="glass">Glass</button><button data-fi="none">Open</button><button data-fi="pattern" title="A sheet with a design cut through it">Pattern</button><button data-fi="solid" title="A body that stands on the face of the wall, instead of a cut in it">Solid</button><button data-fi="shelf" title="Drag along the wall: a shelf that stands out from it">Shelf</button><button data-fi="niche" title="A recess in the wall, or in a panel on it, that does not go through">Niche</button></span>
      <i></i><label class="ev-up" hidden>Show <select id="evUp" title="How far up this wall is drawn"></select></label><button id="evSide" title="Look at the wall from its other side">Other side</button><button id="evBig" title="Give the elevation more room">Larger</button><button id="evX" title="Back to the plan (Esc)" aria-label="Close the elevation">Close</button></header>
    <div class="ev-main"><canvas id="evC" aria-label="The wall, seen square on. Drag on it to draw an opening."></canvas><input id="evIn" data-len="ft" type="text" hidden aria-label="Exact size"></div>
    <div id="evP" class="ev-p"></div><div id="evS" class="ev-p" aria-label="Outlines and frame" hidden></div><div id="evO" class="ev-o" hidden></div></section>`);
  document.body.appendChild(box); if (app.studio) app.studio.take(box);
  const $ = (id) => box.querySelector('#' + id) || document.getElementById(id), full = app.studio, BLUE = full ? '#111211' : '#1f6feb', cv = $('evC'), g = cv.getContext('2d');
  let shape = 'arch', fill = 'glass', flip = null, drag = null, hover = null, only = false, hits = [], trial = null, timer = 0, V = null, big = false, trying = null, went = null;      // went: the last edit to a row moved its entrances, and they could stay: offered until something else is done

  let rep = null;      // repeating an opening: { n, from, to, k } while the number, the extent and the places are being chosen. Nothing is in the plan until it is confirmed
  const st = () => app.state(), wall = () => st().walls[wallId];
  // the solid walls in line on the levels above, and how many of those levels are drawn here: as many as an opening reaches, or as asked for
  let up = [], asked = null; const floors = () => Math.min(up.length, Math.max(asked ?? 1, ...opens().map((o) => up.filter((u) => o.head > u.z0 + 0.05).length)));
  const shownUp = () => up.slice(0, floors()), reachH = () => { const u = shownUp(); return u.length ? u[u.length - 1].z1 : tallH(); }, mostH = (o = cur()) => (up.length ? up[up.length - 1].z1 : o && room(o) != null ? o.head + room(o) : tallH());
  // A roof over this wall (carve.js): the wall is as high as the roof lets it be, and that is not the same all along it. room(o): how much higher an opening could go before it meets the roof;
  // null: no roof changes this wall. A hidden roof still counts, though neither it nor what it adds to the wall is drawn
  const roofed = (all, s = st()) => { const A = app.A(), G = A?.geo.walls.get(wallId); return G ? { G, K: cutLevel(s, A.geo, s.clearH ?? null, { all }) } : null; };
  const tallH = () => { const q = roofed(true), H = builtH(st(), wall()); return q?.K?.fit?.taller(wallId) ? q.K.fit.top(wallId) - foot() : H; }, room = (o) => { if (up.length) return null; const q = roofed(true); return q ? roomOver(q.K, q.G, up_ ? { ...o, sill: (o.sill ?? 0) + foot(), head: o.head + foot() } : o) : null; };
  // the highest value up to v at which what make(v) gives still is under the roof
  const underRoof = (v, low, make) => { const ok = (x) => { const r = room(make(x)); return r == null || r >= -0.01; }; if (v <= low || ok(v) || !ok(low)) return v; let a = low, b = v; for (let i = 0; i < 16; i++) { const m = (a + b) / 2; if (ok(m)) a = m; else b = m; } return Math.max(low, Math.floor(a * 8 + 1e-3) / 8); };
  const opens = (s = st()) => [...Object.values(s.wins).filter((o) => o.wall === wallId), ...Object.values(s.doors).filter((o) => o.wall === wallId).map((o) => ({ ...o, door: true, sill: 0, head: o.head ?? DOOR_IN, shape: archDoor(o) ? o.shape : undefined }))];
  const cur = () => { const id = app.sel(), o = id && st().wins[id]; return o && o.wall === wallId ? o : null; };
  // the lifts whose doors are in this wall, as openings: those that hang on it can be slid along it. A lift that skips this level has no door here
  const liftsOn = (s = st()) => { const D = (app.A()?.liftDoors || []).filter((q) => q.wall === wallId && q.valid), was = st().stairs || {}, hung = Object.values(s.stairs || {}).filter((q) => q.host?.wall === wallId), as = (id, s0, width) => ({ id, s: s0, width, sill: 0, head: DOOR_H * 12, lift: true });
    return [...hung.filter((q) => !was[q.id] || D.some((d) => d.id === `lift:${q.id}`)).map((q) => as(q.id, q.host.s - q.door / CELL_IN / 2, q.door / CELL_IN)), ...D.filter((d) => !hung.some((q) => d.id === `lift:${q.id}`)).map((d) => as(d.id.slice(5), d.s0, d.s1 - d.s0))]; };
  // a garage door or a lift being put in from here: which one, and what is seen of it before the click
  let put = null; const TRY = 'tryin', from = () => (flip ? -1 : 1), near = () => 8 / V.k;
  const held = () => { const id = app.sel(); return id && !cur() ? opens().find((o) => o.id === id && o.door === true) || liftsOn().find((o) => o.id === id) || null : null; };
  const onWall = (p) => p.s > -1 && p.s < V.L + 1 && p.z > -18 && p.z < reachH() + 12;
  const show = (p) => { const op = onWall(p) ? app.put(put, wallId, p.s, TRY, from(), near()) : null, k = op && !op.say ? JSON.stringify(op) : ''; cv.style.cursor = 'copy'; if (k !== (trying ? JSON.stringify(trying) : '')) tryIt(k ? op : null); };
  function place(p) { if (!onWall(p)) return; const id = rid(put === 'lift' ? 's' : 'd'), op = app.put(put, wallId, p.s, id, from(), near()); if (op.say) { drop(); return app.toast(op.say); } app.select(id, true); if (keep(op)) put = null; else app.select(null, true); }
  const rowOf = (o) => (o?.row ? st().rows?.[o.row] : null);
  // a pattern (rows.js, up): the rows one over the other that this opening is part of; none while only this one is changed
  const patOf = (o) => patternOf(st(), rowOf(o)?.up?.id), wholePat = (o) => (only ? [] : patOf(o));

  // ---- which way we look: from outside, if one side of the wall is outside ----
  function outside() {
    const F = frame(wall()), m = F.at(F.L / 2), A = app.A(), t = wallT(wall()) / 2 + 0.75;
    if (up_) { const sh = real.state().shapes?.[real.state().walls[wallId].para != null ? real.state().walls[wallId].stands : ''] || null, q = sh ? { L: linesUnder(sh).filter((l) => !l.ring) } : frontOf(dormerOf(real.state(), wallId)), P = q && q.L.reduce((c, l) => [c[0] + l.a[0] / q.L.length, c[1] + l.a[1] / q.L.length], [0, 0]); return P && (P[0] / CELL_IN - m.p[0]) * m.n[0] + (P[1] / CELL_IN - m.p[1]) * m.n[1] > 0 ? -1 : 1; }      // away from the middle of the dormer
    const isIn = (k) => { const i = Math.floor(m.p[0] + m.n[0] * k) - (A.ox || 0), j = Math.floor(m.p[1] + m.n[1] * k) - (A.oy || 0); const r = i >= 0 && j >= 0 && i < A.W && j < A.H ? A.rooms[A.roomOf[j * A.W + i]] : null; return !!r && !r.out; };
    return isIn(t) && !isIn(-t) ? -1 : 1;
  }
  // How far the face we look at reaches past the wall's two ends: round an outside corner it shows the other wall's thickness too.
  function reach() {
    const s = st(), w = wall(), F = frame(w), out = [0, 0];
    for (const e of [0, 1]) { const p = e ? F.at(F.L) : F.at(0), side = flip ? -1 : 1, away = e ? p.t : [-p.t[0], -p.t[1]];
      for (const o of peers(s, w)) { if (o.id === w.id) continue; const P = centerline(o), k = dist(P[0], p.p) < 0.05 ? 1 : dist(P[P.length - 1], p.p) < 0.05 ? -1 : 0; if (!k) continue;
        const a = k > 0 ? P[0] : P[P.length - 1], b = k > 0 ? P[1] : P[P.length - 2], l = dist(a, b) || 1, u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], sq = Math.abs(u[0] * away[1] - u[1] * away[0]); if (sq < 0.3) continue;
        out[e] = (u[0] * p.n[0] + u[1] * p.n[1]) * side < 0 ? wallT(o) / 2 / sq : -wallT(o) / 2 / sq; } }
    return out;
  }
  const X = (s) => (flip ? V.x0 + (V.L - s) * V.k : V.x0 + s * V.k), Z = (z) => V.y0 - (z * V.k) / CELL_IN, S = (x) => (flip ? V.L - (x - V.x0) / V.k : (x - V.x0) / V.k), ZI = (y) => ((V.y0 - y) / V.k) * CELL_IN;

  // ---- drawing ----
  let sheet = null;      // while the wall is drawn for paper: that sheet's size and scale
  // The rest of the house, seen from the same side: its roof, and the walls that stand back or go on beside this one. Pale, to see and not to edit. Only from outside; from inside it would hide the wall
  let houseAt = null, houseKey = ''; const house = () => {
    const w = wall(), A = app.A(), F = frame(w); if (!full || !app.house || F.arc || F.spline || !A) return null; const key = `${wallId}|${!!flip}`; if (houseAt === A && houseKey === key) return house.had; if (trial && house.had && houseKey === key) return house.had; houseAt = A; houseKey = key; house.had = null;
    const m = F.at(F.L / 2), t = (wallT(w) / 2 + 0.75) * (flip ? -1 : 1), i = Math.floor(m.p[0] + m.n[0] * t) - (A.ox || 0), j = Math.floor(m.p[1] + m.n[1] * t) - (A.oy || 0), rm = i >= 0 && j >= 0 && i < A.W && j < A.H ? A.rooms[A.roomOf[j * A.W + i]] : null; if (up_ ? outside() !== (flip ? -1 : 1) : rm && !rm.out) return null;
    const M = app.house(A); if (!M) return null; const k = flip ? -1 : 1, P = F.at(0), r = project(M.parts.filter((p) => !['furn', 'stair'].includes(p.mat)), { o: [P.p[0] * CELL_IN, P.p[1] * CELL_IN, foot()], r: [P.t[0], P.t[1], 0], u: [0, 0, 1], d: [-P.n[0] * k, -P.n[1] * k, 0] }, { cut: false }); if (!r.lines.length) return null;
    const U = r.lines.flatMap((l) => [l.a[0], l.b[0]]), top = Math.max(...r.lines.flatMap((l) => [l.a[1], l.b[1]])), half = (wallT(w) * CELL_IN) / 2; return (house.had = { lines: r.lines, faces: r.faces.filter((f) => f.mat !== 'glass'), before: r.lines.filter((l) => l.w < -half - 0.5), u0: Math.min(0, ...U) / CELL_IN, u1: Math.max(F.L * CELL_IN, ...U) / CELL_IN, top });
  };
  // The faces of the house, each place showing the one that is nearest there. Put on top of each other in the order of their farthest corner, a long wall that begins near and ends far came through a roof that
  // lies before it in places: there is no order for two such faces, only one for each point. Worked out once for a house in a frame, at the size of the screen
  const TONE = [[234, 232, 227], [226, 224, 218]]; let toned = null;
  function tones(b) {
    const w = Math.max(1, Math.round(V.w)), h = Math.max(1, Math.round(V.h)), key = [w, h, V.x0, V.y0, V.k, !!flip].join(); if (toned?.b === b && toned.key === key) return toned.c; const c = document.createElement('canvas'); c.width = w; c.height = h; const q = c.getContext('2d'), I = q.createImageData(w, h), px = I.data, near = new Float32Array(w * h).fill(Infinity);
    for (const f of b.faces) {
      const [A, B, C] = f.p.map(([u, z], i) => [X(u / CELL_IN), Z(z), f.z[i]]), det = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]); if (Math.abs(det) < 1e-6) continue; const t = TONE[f.mat === 'wall' ? 0 : 1], y0 = Math.max(0, Math.floor(Math.min(A[1], B[1], C[1]) - 0.5)), y1 = Math.min(h - 1, Math.ceil(Math.max(A[1], B[1], C[1]) - 0.5)), e = 1e-6;
      // row by row: from where to where the triangle crosses it
      const gx = ((B[2] - A[2]) * (C[1] - A[1]) - (C[2] - A[2]) * (B[1] - A[1])) / det, gy = ((B[0] - A[0]) * (C[2] - A[2]) - (C[0] - A[0]) * (B[2] - A[2])) / det;
      for (let y = y0; y <= y1; y++) { const v = y + 0.5; let lo = Infinity, hi = -Infinity; for (const [p, r] of [[A, B], [B, C], [C, A]]) { if ((p[1] < v) === (r[1] < v)) continue; const x = p[0] + ((r[0] - p[0]) * (v - p[1])) / (r[1] - p[1]); lo = Math.min(lo, x); hi = Math.max(hi, x); } for (let x = Math.max(0, Math.ceil(lo - 0.5 - e)); x <= Math.min(w - 1, Math.floor(hi - 0.5 + e)); x++) { const d = A[2] + gx * (x + 0.5 - A[0]) + gy * (v - A[1]), i = y * w + x; if (d < near[i] - 0.02) { near[i] = d; px[i * 4] = t[0]; px[i * 4 + 1] = t[1]; px[i * 4 + 2] = t[2]; px[i * 4 + 3] = 255; } } }
    }
    q.putImageData(I, 0, 0); toned = { b, key, c }; return c;
  }
  // From inside: what stands against this wall, or hangs on it, pale, so a headboard or a shelf can be drawn round the bed that is there. NEAR: how far off its face it may stand, in inches
  const NEAR = 18, byWall = () => {
    const w = wall(), A = app.A(), F = frame(w); if (!full || F.arc || F.spline || !A) return null; const key = `${wallId}|${!!flip}`; if (byWall.key === key && (byWall.A === A || trial)) return byWall.had; byWall.A = A; byWall.key = key; byWall.had = null;
    const k = flip ? -1 : 1, P = F.at(0), o = [P.p[0] * CELL_IN, P.p[1] * CELL_IN, 0], r = [P.t[0], P.t[1], 0], d = [-P.n[0] * k, -P.n[1] * k, 0], half = (wallT(w) * CELL_IN) / 2, on = (Q) => { const at = (q, e) => (q[0] - o[0]) * e[0] + (q[1] - o[1]) * e[1], u = Q.map((q) => at(q, r)), n = Math.max(...Q.map((q) => at(q, d))); return Math.max(...u) > 1 && Math.min(...u) < F.L * CELL_IN - 1 && n > -half - NEAR && n < half; };
    const parts = [], ids = []; for (const p of A.furn || []) { const R = p.draw; if (p.f?.hide || p.flat || !on([[R.x, R.y], [R.x + R.w, R.y], [R.x + R.w, R.y + R.h], [R.x, R.y + R.h]].map((q) => q.map((v) => v * CELL_IN)))) continue; const B = app.lift?.(p); if (!B?.length) continue; ids.push(p.f.id); for (const mesh of B) parts.push({ mesh, mat: 'furn', id: p.f.id }); }
    for (const p of A.cases || []) { if (p.c.hide || p.Q.say) continue; const B = caseParts(p.c, p.Q), near = B.filter((q) => on(q.ring.map((c) => c.map((v) => v * CELL_IN)))); if (!near.length) continue; ids.push(p.id); for (const q of B) for (const m of raised([q.ring], q.z0, q.z1, () => false)) if (!m.say) parts.push({ mesh: m, mat: 'furn', id: p.id }); }
    if (!parts.length) return null; const q = project(parts, { o, r, u: [0, 0, 1], d }, { cut: false, faces: false }); return (byWall.had = q.lines.length ? { lines: q.lines, ids } : null);
  };
  // the lines a panel wears, square on, as 3D draws them
  function lined(o) {
    const way = FACES[o.look.face]?.way, step = o.look.course || 6; if (!way || (step * V.k) / CELL_IN < 3) return; g.clip(); g.globalAlpha = 0.45; g.strokeStyle = '#111211'; g.lineWidth = 0.8; g.beginPath(); const a = o.s * CELL_IN, b = a + widthIn(o);
    if (way === 1) for (let z = Math.ceil((o.sill || 0) / step) * step; z < o.head; z += step) { g.moveTo(X(a / CELL_IN), Z(z)); g.lineTo(X(b / CELL_IN), Z(z)); } else for (let u = a + (((widthIn(o) / 2) % step) || step); u < b; u += step) { g.moveTo(X(u / CELL_IN), Z(o.sill || 0)); g.lineTo(X(u / CELL_IN), Z(o.head)); } g.stroke();
  }
  // How deep it is, as light from above shows it: a solid throws a shadow on the wall under it, a niche has one inside, under its head and along a side
  const big_ = (o) => widthIn(o) * (o.head - o.sill), shaded = (o) => { const d = deepOf(o), z = o.sill ?? 0; if (o.into || d < 1 || z < 1) return; const h = Math.min(z, d * 0.6), a = X(o.s), b = X(o.s + o.width), G = g.createLinearGradient(0, Z(z), 0, Z(z - h)); G.addColorStop(0, 'rgba(17,18,17,.26)'); G.addColorStop(1, 'rgba(17,18,17,0)'); g.fillStyle = G; g.fillRect(Math.min(a, b), Z(z), Math.abs(b - a), Z(z - h) - Z(z)); };
  const sunkIn = (o) => {
    const d = deepOf(o), p = Math.min((d * 0.75 * V.k) / CELL_IN, (Z(o.sill) - Z(o.head)) * 0.7), q = Math.min(p * 0.5, Math.abs(X(o.s + o.width) - X(o.s)) * 0.4), x = Math.min(X(o.s), X(o.s + o.width)), y = Z(o.head), w = Math.abs(X(o.s + o.width) - X(o.s)), h = Z(o.sill) - y; g.save(); g.beginPath(); path(o); g.clip();
    const G = g.createLinearGradient(0, y, 0, y + p), K = g.createLinearGradient(x, 0, x + q, 0); for (const c of [G, K]) { c.addColorStop(0, 'rgba(17,18,17,.42)'); c.addColorStop(1, 'rgba(17,18,17,.06)'); } g.fillStyle = G; g.fillRect(x, y, w, p); g.fillStyle = K; g.fillRect(x, y, q, h); g.restore();
  };
  // what the picked body wears: its colour or material, and lines on it
  function wearing(o) {
    const k = o.look, d = el(`<span class="ev-wear"><label>Colour </label><label>Lines <select data-w="face">${[['plain', 'None'], ['board', 'Upright'], ['lap', 'Level']].map(([v, t]) => `<option value="${v}" ${(k?.face || 'plain') === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>${FACES[k?.face]?.way ? `<label>every <input data-w="course" type="text" value="${fmtIn(k.course || 6)}"></label>` : ''}</span>`), set = (look, label) => { keep(change(o, { look }, label)); refresh(); };
    d.firstElementChild.append(app.paints(k?.color, (v) => set(v ? { ...(k || { face: 'plain' }), color: v } : null, v ? `${paintName(v)} on a panel` : 'Took the paint off a panel')));
    d.querySelector('[data-w=face]').onchange = (e) => set({ color: k?.color || '#c9a77c', face: e.target.value, course: k?.course || 6 }, 'Lines on a panel'); const c = d.querySelector('[data-w=course]'); if (c) { c.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') c.blur(); }; c.onchange = () => { const v = parseLength(c.value)?.inches; if (!(v >= 1 && v <= 96)) { c.value = fmtIn(k.course || 6); return app.toast('Lines stand 1 in to 8 ft apart'); } set({ ...k, course: r6(v) }, 'How far apart the lines are'); }; }
    return d;
  }
  const houseLines = (L, c, wd) => { g.strokeStyle = c; g.lineWidth = wd; g.beginPath(); for (const l of L) { g.moveTo(X(l.a[0] / CELL_IN), Z(l.a[1])); g.lineTo(X(l.b[0] / CELL_IN), Z(l.b[1])); } g.stroke(); };
  function fit() {
    if (sheet) { cv.width = sheet.w * sheet.d; cv.height = sheet.h * sheet.d; V = { ...sheet, L: frame(wall()).L }; return; }
    const r = cv.parentElement.getBoundingClientRect(), d = devicePixelRatio || 1; cv.width = r.width * d; cv.height = r.height * d; cv.style.width = r.width + 'px'; cv.style.height = r.height + 'px';
    const L = frame(wall()).L, B = house(), H = Math.max(reachH(), B?.top || 0), q = full ? full.inset() : { l: floors() ? 160 : 75, r: floors() ? 160 : 75, t: 40, b: 52 }, one_0 = Math.max(0.5, Math.min((r.width - q.l - q.r) / L, ((r.height - q.t - q.b) / H) * CELL_IN)); let k = one_0, mid = q.l + (r.width - q.l - q.r) / 2; if (B) { const wide = B.u1 - B.u0, all = (r.width - q.l - q.r) / wide, m = mid; if (all < k) k = Math.max(k * 0.55, all); if (k <= all + 1e-9) mid = m + (L / 2 - (B.u0 + B.u1) / 2) * k * (flip ? -1 : 1); }
    const y0 = r.height - q.b - (full ? Math.max(0, (r.height - q.t - q.b - (H * k) / CELL_IN) / 2) : 0); V = { w: r.width, h: r.height, d, L, H, k, mid, x0: mid - (L * k) / 2, y0 }; V.one = k;
    // nearer: one room's piece of the wall, or wherever the wheel or two fingers have taken it
    const cx = q.l + (r.width - q.l - q.r) / 2, cy = q.t + (r.height - q.t - q.b) / 2; if (!zoom) return; let s = zoom.s, z = zoom.z; if (zoom.room) { const [a, b] = zoom.room, T = tallH(); s = (a + b) / 2; z = T / 2; k = Math.max(0.5, Math.min((r.width - q.l - q.r) / (b - a), ((r.height - q.t - q.b) / T) * CELL_IN)); } else k *= zoom.f;
    V.k = k; V.x0 = flip ? cx - (L - s) * k : cx - s * k; V.mid = V.x0 + (L * k) / 2; V.y0 = cy + (z * k) / CELL_IN;
  }
  let zoom = null;      // { f, s, z }: how much nearer, and the place on the wall in the middle; or { room: [from, to] }
  const middle = () => { const q = full ? full.inset() : { l: 75, r: 75, t: 40, b: 52 }; return [q.l + (V.w - q.l - q.r) / 2, q.t + (V.h - q.t - q.b) / 2]; };
  // by times nearer, the place under x, y staying where it is; then dx, dy further
  function nearer(by, x, y, dx = 0, dy = 0) { const s = S(x), z = ZI(y), f = Math.max(1, Math.min(60, (V.k / V.one) * by)), k = V.one * f, [cx, cy] = middle(); if (f <= 1.001 && by < 1) zoom = null; else zoom = { f, s: s + ((flip ? -1 : 1) * (cx - x - dx)) / k, z: z + ((y + dy - cy) / k) * CELL_IN }; closeInput(); paint(); full?.zoomed?.(); }
  // the rooms along the side that is looked at: [{ name, from, to }]. Outdoors is no room
  function rooms() {
    const w = wall(), A = app.A(), F = frame(w); if (!w || !A) return []; const out = [], t = (wallT(w) / 2 + 0.75) * (flip ? -1 : 1);
    for (let s = 0.25; s < F.L; s += 0.5) { const m = F.at(s), i = Math.floor(m.p[0] + m.n[0] * t) - (A.ox || 0), j = Math.floor(m.p[1] + m.n[1] * t) - (A.oy || 0), r = i >= 0 && j >= 0 && i < A.W && j < A.H ? A.rooms[A.roomOf[j * A.W + i]] : null, was = out[out.length - 1]; if (!r || r.out) continue; if (was?.id === r.id && s - was.to < 1.1) was.to = Math.min(F.L, s + 0.25); else out.push({ id: r.id, name: r.name || 'Room', from: Math.max(0, s - 0.25), to: s + 0.25 }); }
    const L = out.filter((r) => r.to - r.from > 2); return flip ? L.reverse() : L;
  }
  const roomNow = () => (zoom?.room ? rooms().findIndex((r) => r.from < (zoom.room[0] + zoom.room[1]) / 2 && r.to > (zoom.room[0] + zoom.room[1]) / 2) : -1);
  function showRoom(i) { const r = rooms()[i]; zoom = r ? { room: [r.from, r.to] } : null; closeInput(); look(); paint(); full?.zoomed?.(); }
  // what one opening runs into: other openings, and walls that meet this one. Told, never prevented
  const tees = (s = st()) => standing(s, wallId).filter((q) => !q[2]);
  // what a tall opening meets on the levels it reaches
  function higher(o) {
    const out = { top: 0, slab: '', gap: '', opens: 0, walls: 0, past: [] }, H = builtH(st(), wall()), e = o.s + o.width, r = room(o); if (r != null) { if (r < -0.05) out.top = 1; return out; } if (o.head <= H + 0.05) return out;
    for (const [i, u] of up.entries()) {
      if (o.head <= u.z0 + 0.05) { out.slab = u.name; return out; }
      out.past.push(u.name); if (bare([Math.max(0, o.s), Math.min(V?.L ?? frame(wall()).L, e)], u.spans).length) out.gap = u.name;
      out.walls += u.tees.filter(([a, b]) => a < e - 0.05 && b > o.s + 0.05).length; out.opens += u.opens.filter((q) => q.s < e - 0.05 && q.s + q.width > o.s + 0.05 && Math.min(q.head, o.head) - Math.max(q.sill, o.sill) > 0.5).length;
      if (o.head <= u.z1 + 0.05) return out;
    }
    out.top = 1; return out;
  }
  const inWay = (o, list, T) => { if (isSolid(o)) return { opens: 0, walls: 0, top: 0, past: [] }; list = list.filter((q) => !isSolid(q)); const e = o.s + o.width, hi = higher(o); return { slab: hi.slab, gap: hi.gap, past: hi.past, ...((c) => ({ ...c, opens: c.opens + hi.opens, walls: c.walls + hi.walls }))({ opens: list.filter((q) => q.id !== o.id && q.s < e - 0.05 && q.s + q.width > o.s + 0.05 && Math.min(q.head, o.head) - Math.max(q.sill, o.sill) > 0.5).length, top: hi.top, walls: T.filter(([a, b]) => a < e - 0.05 && b > o.s + 0.05).length }) }; };
  const inBad = (c) => !!(c.opens + c.walls + c.top || c.slab || c.gap);
  const told = (c) => [c.opens ? `${c.opens} other opening${c.opens > 1 ? 's' : ''}` : '', c.walls ? `${c.walls} wall${c.walls > 1 ? 's or columns' : ' or column'} behind` : '', c.slab ? `the floor of ${c.slab}` : '', c.gap ? `a place with no wall on ${c.gap}` : '', c.top ? 'the top of the wall' : ''].filter(Boolean).join(' and ');
  const path = (o) => { facets(outline(o), 0.05).forEach(([u, z], i) => g[i ? 'lineTo' : 'moveTo'](X(o.s + u / CELL_IN), Z(z))); g.closePath(); };
  const text = (t, x, y, o = {}) => { g.font = `${o.b ? 600 : 500} ${o.size || 13}px "Helvetica Neue", Helvetica, Arial, sans-serif`; g.textAlign = o.al || 'center'; g.textBaseline = 'middle'; const w = g.measureText(t).width; if (o.bg !== false) { g.fillStyle = 'rgba(246,245,243,.92)'; g.fillRect(x - (o.al === 'left' ? 2 : w / 2 + 4), y - 9, w + 8, 18); } g.fillStyle = o.c || '#111211'; g.fillText(t, x, y); return w; };
  // where a height can be read with no line of the house through it: straight over its point if it can, else higher or a little to the side, and then a thin line leads back to it
  const clearOf = (t, x, y, dx, low, L, R, taken) => {
    g.font = '500 13px "Helvetica Neue", Helvetica, Arial, sans-serif'; const w = g.measureText(t).width / 2 + 7, hh = 12, S = [...L.map((l) => [X(l.a[0] / CELL_IN), Z(l.a[1]), X(l.b[0] / CELL_IN), Z(l.b[1])]), ...R.flatMap((r) => r.map((p, i) => { const q = r[(i + 1) % r.length]; return [X(p[0]), Z(p[1]), X(q[0]), Z(q[1])]; }))];
    const hit = (cx, cy) => { const b = [cx - w, cy - hh, cx + w, cy + hh]; if (b[0] < 6 || b[2] > V.w - 6 || b[1] < 6 || taken.some((q) => q[0] < b[2] && b[0] < q[2] && q[1] < b[3] && b[1] < q[3])) return true; return S.some(([x0, y0, x1, y1]) => { let a = 0, c = 1; for (const [p, d, lo, hi] of [[x0, x1 - x0, b[0], b[2]], [y0, y1 - y0, b[1], b[3]]]) { if (Math.abs(d) < 1e-9) { if (p < lo || p > hi) return false; continue; } const u = (lo - p) / d, v = (hi - p) / d; a = Math.max(a, Math.min(u, v)); c = Math.min(c, Math.max(u, v)); } return a <= c; }); };
    let best = null; for (let up = low; up <= 110; up += 4) for (const side of [0, -24, 24, -48, 48, -80, 80, -120, 120].map((s) => s + dx)) { const c = up - low + 14 + Math.abs(side - dx) * 0.6; if ((!best || c < best.c) && !hit(x + side, y - up)) best = { x: x + side, y: y - up, c }; } best ||= { x: x + dx, y: y - 14, c: 0 }; taken.push([best.x - w, best.y - hh, best.x + w, best.y + hh]); return { ...best, w: w - 3, led: best.c > 26 };
  };
  // a size you can double-click to type
  const size = (key, t, x, y, o) => { const w = text(t, x, y, o); hits.push({ key, x0: x - w / 2 - 5, x1: x + w / 2 + 5, y0: y - 10, y1: y + 10, dim: true, at: [x, y] }); };
  // what one really sees of shaped openings and solids: the edges of the evaluated building (built.js) square on, as far back as the wall is thick. Not while something
  // is being tried (then their outlines are drawn, as they are for the one that is picked), and not for a curved wall, which is drawn unrolled
  let sawAt = null, sawKey = ''; const seen = () => {
    const w = wall(), F = frame(w), A = app.A(), s = st(); if (trial || F.arc || F.spline || !(opens(s).some((o) => isSolid(o) || o.outs?.length) || Object.values(s.wins || {}).some((o) => isSolid(o) && o.round))) return null;      // or one that comes round the corner from another wall
    const fit_ = roofed(false)?.K?.fit, key = `${wallId}|${!!flip}|${s.clearH}|${fit_?.key || ''}`; if (sawAt === A && sawKey === key) return seen.had;
    sawAt = A; sawKey = key; const K_ = roofed(false)?.K, b = builtLevel(A.geo, s.clearH ?? null, fit_), k = flip ? -1 : 1, P = F.at(0), t = wallT(w) * CELL_IN; if (!b || b.say.length) return (seen.had = null);
    // looked at from just before whatever stands on it: seen from inside a house, the wall across the room would hide this one, and its windows would be drawn on it
    const off = t / 2 + 1 + Math.max(0, ...Object.values(s.wins || {}).flatMap((o) => (o.outs || []).map((q) => q.d || 0))), d = [-P.n[0] * k, -P.n[1] * k, 0];
    const r = project(b.list.map((p) => ({ mesh: K_?.cuts.some((c) => c.niche) ? K_.wall(p.mesh, p.ids) : p.mesh, mat: 'wall' })), { o: [P.p[0] * CELL_IN - d[0] * off, P.p[1] * CELL_IN - d[1] * off, foot()], r: [P.t[0], P.t[1], 0], u: [0, 0, 1], d }, { cut: true, faces: false }); return (seen.had = r.lines.filter((l) => l.w < off + t / 2 + 0.5));
  };
  const bodyOn = (s, o) => { const G = openingGeom(s, o, 'window'), F = frame(wall()), P = F.at(0); if (!G?.body || F.arc || F.spline) return false; const q = G.body.v.map(([x, y, z]) => [X(((x / CELL_IN - P.p[0]) * P.t[0]) + ((y / CELL_IN - P.p[1]) * P.t[1])), Z(z)]); g.beginPath(); for (const t of G.body.t) { const [a, b, c] = t.map((i) => q[i]); if ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) <= 1e-9) continue; g.moveTo(...a); g.lineTo(...b); g.lineTo(...c); g.closePath(); } return true; };
  const line = (x0, y0, x1, y1) => { g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); };
  // what a window or a door is made of (joinery.js), as seen from this side: the parts that stand on the other face of the wall are not
  const madeIn = (s, o, H) => { const w = s.walls[wallId], A = app.A(), q = o.door === true ? s.doors[o.id] : s.wins[o.id]; if (!w || !A?.geo || !q || q.hide) return null; const G = openingGeom(s, q, o.door === true ? 'door' : 'window'); return G ? joineryOf(A.geo, { ...(A.geo.walls.get(wallId) || {}), id: wallId, w, t: wallT(w), h: H }, G, frame(w), H) : null; };
  const HOLE = '#8e8b84';
  function drawMade(J, o) {
    const s0 = (trial || st()).walls[wallId];
    const from = flip ? -1 : 1, U = (u) => X(o.s + u / CELL_IN), ring = (r) => { r.forEach(([u, z], i) => g[i ? 'lineTo' : 'moveTo'](U(u), Z(z))); g.closePath(); }, box = (a, b, c, d) => { g.beginPath(); ring([[a, b], [c, b], [c, d], [a, d]]); }, W = o.width * CELL_IN, fine = V.k / CELL_IN;
    g.save(); g.setLineDash([]); g.strokeStyle = '#111211'; const over = J.list.filter((p) => ['lintel', 'trim', 'sill', 'mold'].includes(p.kind));
    const put = (p) => { g.beginPath(); ring(p.outer); for (const h of p.holes) ring(h); g.fillStyle = p.kind === 'glass' ? 'rgba(120,150,165,.28)' : over.includes(p) ? '#e9e6df' : '#f4f2ed'; g.fill('evenodd'); if (p.kind !== 'glass' && fine > 0.5) { g.lineWidth = p.kind === 'bar' ? 0.6 : 0.8; g.stroke(); } };
    if (J.sort === 'door' && J.q.shape) {      // with a curved top: the same parts as in 3D
      const d = (trial || {}).doors?.[o.id] || st().doors[o.id] || o, two = W > 48, Q = archParts({ L: W, head: J.q.head, shape: J.q.shape, two, glazed: d.glass, style: doorCut(d) ? 'flush' : d.make?.style }), k = RULES.doorLeaf.handle, all = (R, hinge, fill) => { g.beginPath(); for (const r of R) ring(hinge ? r.map(([u, z]) => [W - u, z]) : r); if (fill) { g.fillStyle = fill; g.fill('evenodd'); } g.stroke(); };
      g.lineWidth = 0.8; all(Q.frame, 0, '#f4f2ed'); for (const hinge of two ? [0, 1] : [d.hinge]) { g.lineWidth = 0.7; all(Q.body, hinge, '#f4f2ed'); for (const P of Q.panels) all(P, hinge); if (doorCut(d) && Q.body.length === 1) all(holesOf(Q.body[0], d.make.cut).holes, hinge, HOLE); for (const P of Q.panes) all(P, hinge, 'rgba(120,150,165,.28)'); const e = RULES.doorLeaf.lining + Q.w, [a, b] = [e - 7, e - 2.3].map((u) => (hinge ? W - u : u)); box(a, k - 0.45, b, k + 0.45); g.fillStyle = '#111211'; g.fill(); }
    } else if (J.sort === 'door') {      // its frame, one leaf or a pair, the panels and the handle
      const D = RULES.doorLeaf, f = D.lining, d = (trial || {}).doors?.[o.id] || st().doors[o.id] || o, [bl, br, bo] = besideOf(d), h = J.q.head - bo, x1 = W - br, way = d.make?.opens, two = x1 - bl > 48 || way === 'slide', cut = doorCut(d), gate = isGate(d, s0, st().clearH), CL = cut && cutLeaf(leafIn(d), gate), CH = CL && holesOf(CL.ring, cut).holes; g.lineWidth = 0.8; g.fillStyle = '#f4f2ed'; box(bl, 0, x1, h); g.fill(); g.stroke(); box(bl + f, 0, x1 - f, h - (gate ? 0 : f)); g.stroke();
      for (const [a, b, hinge] of two ? [[bl + f, (bl + x1) / 2, 0], [(bl + x1) / 2, x1 - f, 1]] : [[bl + f, x1 - f, d.hinge]]) {
        const w = b - a, at = (u) => (hinge ? b - u : a + u); g.lineWidth = 0.7; if (way === 'fold') { g.beginPath(); g.moveTo(U((a + b) / 2), Z(0)); g.lineTo(U((a + b) / 2), Z(h - f)); g.stroke(); } if (two && a > bl + f) { g.beginPath(); g.moveTo(U(a), Z(0)); g.lineTo(U(a), Z(h - f)); g.stroke(); }
        if (CH) { const e = hinge ? x1 : bl; for (const m of CL.from) { g.beginPath(); for (const r of CH) ring(r.map(([u, z]) => [hinge ? e - m - u : e + m + u, z])); g.fillStyle = HOLE; g.fill(); if (fine > 1.5) { g.lineWidth = 0.5; g.stroke(); } } } else if (d.glass) { const s = Math.min(4, w / 4); box(at(s), Math.min(9, h / 4), at(w - s), h - f - 4); g.fillStyle = 'rgba(120,150,165,.28)'; g.fill(); g.stroke(); } else { const Q = designOf(d.make?.style, w, h - f); for (const [u0, z0, u1, z1] of Q.lines) { box(at(u0), z0, at(u1), z1); g.stroke(); } for (const [u0, z0, u1, z1] of Q.panes) { box(at(u0), z0, at(u1), z1); g.fillStyle = 'rgba(120,150,165,.28)'; g.fill(); g.stroke(); } }
        box(at(w - 7), D.handle - 0.45, at(w - 2.3), D.handle + 0.45); g.fillStyle = '#111211'; g.fill();
      }
    }
    for (const p of [...J.list].sort((a, b) => from * (b.d[0] + b.d[1] - a.d[0] - a.d[1]))) if (from > 0 ? p.d[0] < J.T - 0.01 : p.d[1] > 0.01) put(p);
    const M = J.sort === 'window' && marksOf(J); if (M && fine > 0.7) { g.globalAlpha = 0.55; g.lineWidth = 0.8; for (const [L, dash] of [[M.dash, [6, 4]], [M.line, []]]) { g.setLineDash(dash); for (const [p, q] of L) line(U(p[0]), Z(p[1]), U(q[0]), Z(q[1])); } } g.restore();
  }
  function paint() {
    if (!wall()) return; fit(); const s = trial || st(), w = s.walls[wallId] || wall(), H = builtH(s, w); hits = [];
    const L = frame(w).L; V.L = L; V.x0 = V.mid - (L * V.k) / 2; g.setTransform(V.d, 0, 0, V.d, 0, 0); g.clearRect(0, 0, V.w, V.h);
    let mark = null; const rc = reach(), a = X(-rc[0]), b = X(L + rc[1]), x0 = Math.min(a, b), x1 = Math.max(a, b);
    const list = opens(s), me = sheet ? null : put && trial ? TRY : app.sel(), T = tees(s), ux = ([p, q]) => { const m = X(p <= 0.05 ? p - rc[0] : p), n = X(q >= L - 0.05 ? q + rc[1] : q); return [Math.min(m, n), Math.max(m, n)]; };
    const back = house(), behind = () => { g.drawImage(tones(back), 0, 0, V.w, V.h); houseLines(back.lines, '#a3a29b', 0.9); }; if (back) behind();
    g.fillStyle = '#dddbd5'; g.fillRect(x0, Z(H), x1 - x0, Z(0) - Z(H)); g.fillStyle = '#e7e5e0'; for (const u of shownUp()) for (const q of u.spans) { const [m, n] = ux(q); g.fillRect(m, Z(u.z1), n - m, Z(u.z0) - Z(u.z1)); }
    // Each opening is drawn as a hole only where it is really cut, storey by storey: on this level as the plan, 3D and IFC cut it (openings.js,
    // 'valid'); in a wall above, unless a wall meeting that one has its centre line inside it (the same rule, through.js). Where it is not cut,
    // the wall stays solid and the opening is drawn as what was meant: hatched, dashed, still there to select, change or delete.
    const ups = shownUp(), rule = (o, tees) => !tees.some(([a, b]) => { const c = (a + b) / 2; return o.s < c - 1e-6 && o.s + o.width > c + 1e-6; });
    const here = (o) => { const q = o.door === true ? s.doors[o.id] : s.wins[o.id], k = q && openingGeom(s, q, o.door === true ? 'door' : 'window'); return !k || k.valid; };
    const bands = (o, from = -1) => { const z = [-1e4, ...ups.map((u) => u.z0), 1e5]; return z.slice(0, -1).map((lo, i) => ({ lo, hi: z[i + 1], ok: i === 0 ? here(o) : rule(o, ups[i - 1].tees) })).filter((b, i) => i > from && b.hi > (o.sill ?? 0) + 0.05 && b.lo < o.head - 0.05); };
    const clipTo = (b, fn) => { g.save(); g.beginPath(); g.rect(x0 - 50, Z(b.hi), x1 - x0 + 100, Z(b.lo) - Z(b.hi)); g.clip(); fn(); g.restore(); };
    const { G: G_, K: K_ } = roofed(false, s) || {}, dz = foot(), dn = (R) => (dz ? R.map((r) => r.map(([u, z]) => [u, z - dz])) : R), cutOut = cutsOnWall(K_, G_, frame(w)).map((c) => (dz ? { ...c, rings: dn(c.rings) } : c)), { up: tops, off: lost, feet } = ((q) => { const L = dn(q.off), foot_ = (r) => up_ && r.some((p) => p[1] < 0.5 && p[1] < H - 1); return { up: dn(q.up), off: L.filter((r) => !foot_(r)), feet: L.filter(foot_).map((r) => r.map(([u, z]) => [u, Math.max(0, z)])).filter((r) => Math.max(...r.map((p) => p[1])) > 0.5) }; })(roofOnWall(K_, app.A().geo, G_, frame(w), flip ? -1 : 1, [-rc[0], L + rc[1]])), rings = (L) => { for (const r of L) { r.forEach(([u, z], i) => g[i ? 'lineTo' : 'moveTo'](X(u), Z(z))); g.closePath(); } };
    if (tops.length) { g.beginPath(); rings(tops); g.fillStyle = '#dddbd5'; g.fill(); } if (lost.length) { g.beginPath(); rings(lost); g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000'; g.fill(); g.globalCompositeOperation = 'source-over'; }
    // what the slope it stands on covers of it: there one sees the roof before it
    if (feet.length) { g.save(); g.beginPath(); rings(feet); g.clip(); g.clearRect(0, 0, V.w, V.h); if (back) behind(); g.restore(); g.strokeStyle = '#111211'; g.lineWidth = 1.2; for (const r of feet) r.forEach((p, i) => { const q = r[(i + 1) % r.length]; if (Math.max(p[1], q[1]) > 0.05 && Math.abs(p[0] - q[0]) > 0.05) line(X(p[0]), Z(p[1]), X(q[0]), Z(q[1])); }); }
    // its edge under the roof: each side of those outlines that is not the top the wall has without them
    g.strokeStyle = '#111211'; g.lineWidth = 1.2; for (const r of [...tops, ...lost]) r.forEach((p, i) => { const q = r[(i + 1) % r.length]; if (Math.abs(p[1] - H) < 0.05 && Math.abs(q[1] - H) < 0.05) return; if (Math.abs(p[0] - q[0]) < 0.05 && lost.includes(r)) return; line(X(p[0]), Z(p[1]), X(q[0]), Z(q[1])); });
    const drawn = [...list.filter((o) => !isSolid(o)).map((o) => ({ o, B: bands(o) })), ...ups.flatMap((u, i) => u.opens.map((o) => ({ o, B: bands(o, i).filter((b, k) => k === 0) })))];
    g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000'; for (const { o, B } of drawn) for (const b of B) if (b.ok) clipTo(b, () => { g.beginPath(); path(o); g.fill(); }); g.globalCompositeOperation = 'source-over';
    // what a shape that is a cut takes out of this wall (carve.js): seen here, shaped in the plan or in 3D
    const cutPath = (c) => { g.beginPath(); for (const r of c.rings) { r.forEach(([u, z], i) => g[i ? 'lineTo' : 'moveTo'](X(u), Z(z))); g.closePath(); } }, inFace = (fn) => { g.save(); g.beginPath(); g.rect(x0, Z(H), x1 - x0, Z(0) - Z(H)); rings(tops); g.clip(); fn(); g.restore(); };
    if (cutOut.length) { inFace(() => { g.globalCompositeOperation = 'destination-out'; for (const c of cutOut) { cutPath(c); g.fill('evenodd'); } g.globalCompositeOperation = 'source-over'; g.strokeStyle = '#111211'; g.lineWidth = 2.4; for (const c of cutOut) { cutPath(c); g.stroke(); } }); }
    const shut = new Map(drawn.filter((d) => d.B.some((b) => !b.ok)).map((d) => [d.o.id, d.B])); cv.dataset.cut = JSON.stringify(drawn.filter((d) => list.includes(d.o)).map((d) => [d.o.id, d.B.map((b) => b.ok)]));
    // the walls above, the openings already in them, and the floors between: drawn to see, not to edit here
    let from = H; for (const u of shownUp()) {
      g.fillStyle = 'rgba(17,18,17,.2)'; g.fillRect(x0, Z(u.z0), x1 - x0, Z(from) - Z(u.z0)); g.strokeStyle = '#8a8b86'; g.lineWidth = 1; g.strokeRect(x0, Z(u.z0), x1 - x0, Z(from) - Z(u.z0));
      for (const q of u.spans) { const [m, n] = ux(q); g.strokeRect(m, Z(u.z1), n - m, Z(u.z0) - Z(u.z1)); } for (const q of u.opens) { g.beginPath(); path(q); g.stroke(); }
      text(`${short(u.name)} floor, ${fmtIn(u.z0)} up`, x1 + 8, Z(u.z0), { c: '#26272a', al: 'left', bg: false }); text(`top of wall, ${fmtIn(u.z1)} up`, x1 + 8, Z(u.z1), { c: '#26272a', al: 'left', bg: false }); from = u.z1; }
    // red only where it is not cut, or for what else is wrong: a wall it only touches does not stop the cut
    const see = seen(), quiet = (o) => !!see && o.id !== me && o.door !== true && (isSolid(o) || !!o.outs?.length) && !shut.has(o.id);
    // the piers, panels and bands of a bay (bay.js), on the outside
    if ((flip ? -1 : 1) === outside() && !up_) { const r = reach(), W = { openings: list.filter((o) => o.door !== true && !isSolid(o)).map((o) => ({ s0: o.s, s1: o.s + o.width, sill: o.sill, head: o.head, shape: o.shape, make: o.make })) }; if (hasPieces(W)) for (const p of piecesOf(W.openings, [-r[0] * CELL_IN, (V.L + r[1]) * CELL_IN], [0, H], w.look)) { const a = X(p.u[0] / CELL_IN), b = X(p.u[1] / CELL_IN); g.fillStyle = p.kind === 'panel' ? '#c9cdc8' : '#efece5'; g.fillRect(Math.min(a, b), Z(p.z[1]), Math.abs(b - a), Z(p.z[0]) - Z(p.z[1])); g.strokeStyle = '#111211'; g.lineWidth = 0.7; g.strokeRect(Math.min(a, b), Z(p.z[1]), Math.abs(b - a), Z(p.z[0]) - Z(p.z[1])); } }
    list.sort((a, b) => !!isSolid(a) - !!isSolid(b) || (isSolid(a) ? big_(b) - big_(a) : 0));      // what lies in or on another is drawn after it
    for (const o of list) { const B = shut.get(o.id); if (isSolid(o)) { shaded(o); if (!see || !bodyOn(s, o)) { g.beginPath(); path(o); } g.save(); g.globalAlpha = o.look ? (o.id === me ? 0.62 : 0.9) : 1; g.fillStyle = o.look ? hue(o.look.color) : o.into ? 'rgba(96,90,78,.3)' : 'rgba(120,112,96,.38)'; g.fill(); if (o.look) lined(o); g.restore(); if (o.into) sunkIn(o); } if (o.door !== true) outs.under(o, o.outs && !isSolid(o) ? openingGeom(s, o, 'window')?.form : null, quiet(o)); const J = B || quiet(o) ? null : madeIn(s, o, H); if (J) drawMade(J, o); if (!(J && J.sort !== 'own') && o.fill !== 'none' && !isSolid(o) && o.door !== true) for (const b of B || [{ lo: -1e4, hi: 1e5, ok: true }]) if (b.ok) clipTo(b, () => { g.beginPath(); path(o); g.fillStyle = 'rgba(120,150,165,.28)'; g.fill(); }); if (B) for (const b of B) if (!b.ok) clipTo(b, () => { g.beginPath(); path(o); g.save(); g.clip(); g.fillStyle = 'rgba(200,64,47,.08)'; g.fillRect(x0, Z(b.hi), x1 - x0, Z(b.lo) - Z(b.hi)); g.strokeStyle = 'rgba(200,64,47,.45)'; g.lineWidth = 1; for (let x = x0 - (Z(b.lo) - Z(b.hi)); x < x1; x += 7) line(x, Z(b.lo), x + (Z(b.lo) - Z(b.hi)), Z(b.hi)); g.restore(); });
      g.setLineDash(B && B.some((b) => !b.ok) ? [5, 3] : []); g.beginPath(); path(o); const mine = o.id === me, kin = !mine && o.row && !only && (cur()?.row === o.row || (!!s.rows?.[o.row]?.up && s.rows[o.row].up.id === s.rows[cur()?.row]?.up?.id)); const c = o.door !== true && inWay(o, list, T), bad = !!B?.some((b) => !b.ok) || c && inBad({ ...c, walls: 0 }); g.strokeStyle = bad ? '#c8402f' : mine ? BLUE : kin ? (full ? '#6b6c67' : '#7fabf0') : '#111211'; g.lineWidth = mine || bad ? 2 : 1.2; if (!quiet(o) || bad) g.stroke(); g.setLineDash([]); if (B?.some((b) => !b.ok)) text('not cut', X(o.s + o.width / 2), Z(Math.max(o.sill ?? 0, Math.min(...B.filter((b) => !b.ok).map((b) => Math.max(b.lo, o.sill ?? 0)))) + 14), { c: '#c8402f', size: 10 }); const din = !o.door || o.door === true ? null : doorIn(o); if (din) { g.strokeStyle = '#111211'; g.lineWidth = 1.2; const a = X(din.s), b = X(din.s + din.width); g.strokeRect(Math.min(a, b), Z(din.head), Math.abs(b - a), Z(0) - Z(din.head)); if (din.width * CELL_IN > 48) line((a + b) / 2, Z(din.head), (a + b) / 2, Z(0)); } if (o.up && o.door === true && !J) text('Garage door', X(o.s + o.width / 2), Z(DOOR_IN / 2), { c: '#55564f' }); }
    if (see) for (const [heavy, wd, c] of [[false, 0.8, '#55564f'], [true, 1.2, '#111211']]) { g.strokeStyle = c; g.lineWidth = wd; g.beginPath(); for (const l of see) if ((l.cls !== 'sharp') === heavy) { g.moveTo(X(l.a[0] / CELL_IN), Z(l.a[1])); g.lineTo(X(l.b[0] / CELL_IN), Z(l.b[1])); } g.stroke(); }
    g.strokeStyle = '#111211'; g.lineWidth = 1.2;
    if (!tops.length && !lost.length && !feet.length) g.strokeRect(x0, Z(H), x1 - x0, Z(0) - Z(H)); else {      // under a roof: its top line only where the wall ends there, its sides as high as they are
      let left = [[-rc[0], L + rc[1]]]; for (const r of [...tops, ...lost]) r.forEach((p, i) => { const q = r[(i + 1) % r.length]; if (Math.abs(p[1] - H) > 0.05 || Math.abs(q[1] - H) > 0.05) return; const [m, n] = [p[0], q[0]].sort((x, y) => x - y); left = left.flatMap(([u, v]) => (n <= u || m >= v ? [[u, v]] : [[u, m], [n, v]].filter(([x, y]) => y - x > 0.02))); });
      for (const [u, v] of left) line(X(u), Z(H), X(v), Z(H)); for (const u of [-rc[0], L + rc[1]]) line(X(u), Z(Math.max(0, ...feet.flatMap((r) => r.filter((p) => Math.abs(p[0] - u) < 0.05).map((p) => p[1])))), X(u), Z(Math.min(H, ...lost.flatMap((r) => r.filter((p) => Math.abs(p[0] - u) < 0.05).map((p) => p[1]))))); if (!feet.length) line(x0, Z(0), x1, Z(0));
      const top = tops.flat().reduce((m, p) => (!m || p[1] > m[1] ? p : m), null); if (top && !floors() && Math.abs(top[1] - H) > 3) mark = [top[1], X(top[0]), Z(top[1])];
    }
    const by = byWall(); if (by) houseLines(by.lines, '#aeada6', 0.8);
    /* while something is tried, the house is still the one from before: what its old windows had on this wall (a sill, a trim) is left out, the new ones are drawn with theirs */ if (back) houseLines(trial ? back.before.filter((l) => l.mat === 'roof' || l.w < -(wallT(w) * CELL_IN) / 2 - 14 || Math.max(l.a[1], l.b[1]) > reachH() || Math.max(l.a[0], l.b[0]) < -1 || Math.min(l.a[0], l.b[0]) > L * CELL_IN + 1) : back.before, '#8d8c86', 0.9);      // an eave stands before the wall
    // the ground: at the floor of a wall inside, and where it really lies along one that has the outdoors before it
    { const l = Math.min(x0 - 40, 12), r = Math.max(x1 + 40, V.w - 12), F = frame(w), geo = app.A()?.geo, o_ = !foot() && geo && !w.bulge && !w.via?.length ? outOf(geo, F, wallT(w), F.L / 2) : 0, lie = o_ && (levelOfGround(s) || formOf(s)); g.strokeStyle = '#111211'; g.lineWidth = 2;
      if (!lie) line(l, Z(0), r, Z(0)); else { const m = F.at(0), one = X(1) - X(0); g.beginPath(); for (let i = 0; i <= 60; i++) { const x = l + ((r - l) * i) / 60, u = (x - X(0)) / one; g[i ? 'lineTo' : 'moveTo'](x, Z(groundAt(s, [m.p[0] + m.t[0] * u + m.n[0] * o_ * 2, m.p[1] + m.t[1] * u + m.n[1] * o_ * 2]))); } g.stroke(); } }
    // a garage door, square on: the lines between its sections, the ribs of a curtain, or one leaf with its handle
    for (const o of list) if (o.up) { const a = X(o.s), b = X(o.s + o.width), l = Math.min(a, b), r = Math.max(a, b), m = (l + r) / 2, D = RULES.garageDrawn; g.save(); g.globalAlpha = 0.7; g.strokeStyle = '#111211'; g.lineWidth = 0.8; if (o.up === 'slider') { const n = Math.round((o.width * CELL_IN) / RULES.garageSlide.lath); g.globalAlpha = 0.45; for (let i = 1; i < n; i++) line(l + ((r - l) * i) / n, Z(o.head), l + ((r - l) * i) / n, Z(0)); g.restore(); continue; } const n = o.up === 'sectional' ? Math.max(3, Math.ceil(o.head / D.section)) : o.up === 'rollup' ? Math.round(o.head / 3) : 1; const lo = o.low || 0; if (lo) { g.save(); g.globalAlpha = 1; g.fillStyle = 'rgba(125,130,135,.22)'; g.fillRect(l, Z(0), r - l, Z(-lo) - Z(0)); g.strokeStyle = '#111211'; g.lineWidth = 1.2; line(l, Z(0), l, Z(-lo)); line(r, Z(0), r, Z(-lo)); line(l, Z(-lo), r, Z(-lo)); g.restore(); } for (let i = 1; i < n; i++) { const z = Z(((o.head + lo) * i) / n - lo); line(l, z, r, z); } g.lineWidth = 2.2; if (o.up === 'swingup') line(m - 8, Z(36), m + 8, Z(36)); g.restore(); }
    // the doors the lifts cut here (lifts.js), square on: two leaves that meet in the middle. They belong to the lift, so they are seen, not picked
    for (const q of liftsOn(s)) { const p = X(q.s), n = X(q.s + q.width), z = Z(q.head), mine = q.id === me, l = Math.min(p, n), k = Math.abs(n - p); g.save(); g.globalCompositeOperation = 'destination-out'; g.fillStyle = '#000'; g.fillRect(l, z, k, Z(0) - z); g.restore(); g.fillStyle = 'rgba(125,130,135,.22)'; g.fillRect(l, z, k, Z(0) - z); g.strokeStyle = mine ? BLUE : '#111211'; g.lineWidth = mine ? 2 : 1.2; g.strokeRect(l, z, k, Z(0) - z); line(l + k / 2, z, l + k / 2, Z(0)); text('Lift', l + k / 2, z + 14, { size: 10 }); }
    // an escalator that runs along this wall, seen from the side: its steps, its truss down to the floor, and its handrail
    { const F = frame(s.walls[wallId] || w), o = F.at(0); if (!F.arc && !F.spline) for (const pl of app.A()?.stairs || []) if (pl.esc && Math.abs(pl.u[0] * o.t[0] + pl.u[1] * o.t[1]) > 0.995) {
      const c = [pl.o[0] - o.p[0], pl.o[1] - o.p[1]], off = Math.abs(c[0] * o.n[0] + c[1] * o.n[1]) - pl.truss / 2 / CELL_IN - wallT(w) / 2, s0 = c[0] * o.t[0] + c[1] * o.t[1], way = Math.sign(pl.u[0] * o.t[0] + pl.u[1] * o.t[1]), E = pl.line, at = (a) => X(s0 + (way * a) / CELL_IN); if (off > 24 / CELL_IN || Math.max(s0, s0 + (way * E.H) / CELL_IN) < 0 || Math.min(s0, s0 + (way * E.H) / CELL_IN) > L) continue;
      const D = RULES.escalatorDrawn, [n0, n1] = E.newel, r = D.turn, go = (P, z0 = 0) => { g.beginPath(); P.forEach(([a, z], i) => g[i ? 'lineTo' : 'moveTo'](at(a), Z(Math.max(z0, z)))); }, bend = (c, z, k) => Array.from({ length: 13 }, (_, i) => { const q = -Math.PI / 2 + (i / 12) * Math.PI; return [c - k * r * Math.cos(q), z + D.hand - r + r * Math.sin(q)]; });
      g.save(); g.setLineDash([]); g.strokeStyle = '#111211'; g.lineWidth = 1; go([[0, 0], [E.lo + 72, E.under(E.lo + 72)], [E.hi, E.under(E.hi)], [E.H, E.under(E.H)], [E.H, pl.rise], [E.cu, pl.rise], ...[...E.nose].reverse().flatMap((a, i, l) => [[i ? l[i - 1] : E.cu, E.z(a)], [a, E.z(a)]]), [E.cl, 0]]); g.closePath(); g.fillStyle = 'rgba(125,130,135,.28)'; g.fill(); g.stroke(); g.lineWidth = 2; go([...bend(n0 + r, 0, 1), ...E.bends.map((a) => [a, E.z(a) + D.hand]), ...bend(n1 - r, pl.rise, -1).reverse()]); g.stroke(); g.restore(); cv.dataset.esc = pl.id;
    } }
    // walls that meet this one half way: dashed
    g.lineWidth = 1; g.setLineDash([4, 4]); g.strokeStyle = '#8a8b86'; for (const q of T) for (const u of q.slice(0, 2)) line(X(u), Z(0), X(u), Z(H));
    // inside this wall and not seen: the lintels over its openings, and the end of each beam that rests in it
    { const f = frameOf(s), F = frame(w); g.strokeStyle = '#55564f'; g.fillStyle = '#55564f'; for (const l of f.lines) { const box = (u, half, up, down) => g.strokeRect(Math.min(X(u - half), X(u + half)), Z(up), Math.abs(X(u + half) - X(u - half)), Z(down) - Z(up)); if (l.el.role === 'lintel') { if (l.host?.w.id === wallId) { const m = (l.x0 + l.x1) / 2 / CELL_IN; box(F.along([l.A[0] + l.t[0] * m, l.A[1] + l.t[1] * m]), (l.x1 - l.x0) / 2 / CELL_IN, l.top, l.bot); } } else if (holds(l.el)) for (const p of l.props) if (p.k === 'wall' && p.id === wallId) { const x = p.x / CELL_IN; box(F.along([l.A[0] + l.t[0] * x, l.A[1] + l.t[1] * x]), l.w / 2 / CELL_IN, l.top, l.bot); } } }
    g.setLineDash([]);
    g.strokeStyle = '#26272a'; line(x0, Z(0) + 34, x1, Z(0) + 34); for (const x of [x0, x1]) line(x, Z(0) + 29, x, Z(0) + 39); text(both((L + rc[0] + rc[1]) * CELL_IN), (x0 + x1) / 2, Z(0) + 34, { c: '#26272a' });
    if (!floors()) { const taken = []; const say = (t, x, y, dx = 0, low = 14) => { const p = clearOf(t, x, y, dx, low, [...(back ? [...back.lines, ...back.before] : [])], [...tops, ...feet], taken); if (p.led || !low) { g.strokeStyle = g.fillStyle = '#55564f'; g.lineWidth = 0.8; line(Math.max(p.x - p.w, Math.min(p.x + p.w, x)), Math.max(p.y - 9, Math.min(p.y + 9, y)), x, y); g.beginPath(); g.arc(x, y, 2, 0, 7); g.fill(); } text(t, p.x, p.y, { c: '#26272a' }); };
      /* the height of the level, and how high the wall really is at each end of it under its roof */ const end = (u) => { const q = tops.flat().filter((p) => Math.abs(p[0] - u) < 0.06).map((p) => p[1]); return q.length ? Math.max(...q) : null; }, ends = [-rc[0], L + rc[1]].map((u) => [end(u), X(u)]).filter(([z]) => z != null && Math.abs(z - H) > 3);
      if (mark || ends.length) { const t = `level ${both(H)}`; g.font = '500 13px "Helvetica Neue", Helvetica, Arial, sans-serif'; say(t, x0, Z(H), -(g.measureText(t).width / 2 + 26), 0); for (const [z, x] of ends) say(both(z), x, Z(z), x < (x0 + x1) / 2 ? -30 : 30); if (mark && !ends.some(([z, x]) => Math.abs(z - mark[0]) < 1 && Math.abs(x - mark[1]) < 12)) say(both(mark[0]), mark[1], mark[2]); } else say(both(H), x0, Z(H), -52); }
    const o = drag?.make || list.find((q) => q.id === me && q.door !== true); if (drag?.there) { const q = drag.there, x = (s) => X(back0(drag.other, s)), z = (v) => Z(v - foot()); g.strokeStyle = BLUE; g.lineWidth = 2; g.strokeRect(Math.min(x(q.s), x(q.s + q.width)), z(q.head), Math.abs(x(q.s + q.width) - x(q.s)), z(q.sill) - z(q.head)); text(`${fmtIn(q.width * CELL_IN)} × ${fmtIn(q.head - q.sill)}`, (x(q.s) + x(q.s + q.width)) / 2, z(q.head) - 12); } if (drag?.make) { g.beginPath(); path(drag.make); g.strokeStyle = BLUE; g.lineWidth = 2; g.stroke(); if (shape === 'grid') { const v = drag.make, b = blocks(v), W = (v.width * CELL_IN) / b.n, H_ = (v.head - v.sill) / b.m; g.lineWidth = 1; g.beginPath(); for (let i = 0; i < b.n; i++) for (let k = 0; k < b.m; k++) { const x = X(v.s + (W * i + (W - b.w) / 2) / CELL_IN), y = X(v.s + (W * i + (W + b.w) / 2) / CELL_IN), z = v.sill + H_ * k + (H_ - b.h) / 2; g.rect(Math.min(x, y), Z(z + b.h), Math.abs(y - x), Z(z) - Z(z + b.h)); } g.stroke(); text(`${b.n} by ${b.m}`, X(v.s + v.width / 2), Z(v.head) - 34, { c: BLUE }); } }
    if (o && !rep) marks(o, list); outs.penMarks();
    // a door or a lift that is held, or seen before the click: its size, and the wall left on each side of it
    { const all = [...list, ...liftsOn(s)], q = !o && !rep && all.find((x) => x.id === me); cv.dataset.held = q ? JSON.stringify([q.s, q.width]) : ''; if (q) { text(fmtIn(widthIn(q)), X(q.s + q.width / 2), Z(0) - 14, { c: BLUE }); text(`head ${fmtIn(q.head)}`, X(q.s + q.width / 2), Z(q.head) - 14, { c: BLUE }); sides(q, all); } } if (rep?.plan) repMarks(H);
    // while an arrangement is tried: how far each entrance would go, before it is kept
    const go = trial && !drag ? slides(st(), trial).filter((m) => m.o.wall === wallId) : []; cv.dataset.moves = JSON.stringify(go.map((m) => [m.o.id, fmtIn(m.by * CELL_IN)]));
    const said = []; for (const m of go) { const q = trial.wins[m.o.id], a = X(m.o.s + m.o.width / 2), b = X(q.s + q.width / 2), z = Z((q.door.head ?? 84) + 12), e = Math.sign(b - a) * 5; g.strokeStyle = g.fillStyle = '#c8402f'; g.lineWidth = 1.5; g.setLineDash([4, 3]); line(a, Z(0), a, z); g.setLineDash([]); line(a, z, b, z); g.beginPath(); g.moveTo(b, z); g.lineTo(b - e, z - 4); g.lineTo(b - e, z + 4); g.fill(); const l = `moves ${fmtIn(m.by * CELL_IN)}`, mx = (a + b) / 2, wide = g.measureText(l).width / 2 + 6; let y = z - 11; while (said.some((q) => Math.abs(q[0] - mx) < q[2] + wide && Math.abs(q[1] - y) < 15)) y -= 16; said.push([mx, y, wide]); text(l, mx, y, { c: '#c8402f' }); }
    for (const h of hits) if (hover === h.key && !h.dim) { g.strokeStyle = BLUE; g.lineWidth = 2; g.beginPath(); g.arc(h.at[0], h.at[1], 9, 0, 7); g.stroke(); }
    if (!sheet) full?.painted(cv);
  }
  // the wall at an architect's scale on the smallest sheet that holds it, with nothing picked and no handles
  function onPaper(PAPER, SCALES, level) {
    const was = [trial, drag, rep, hover], L = frame(wall()).L / 2, H = Math.max(reachH(), V?.H || 0) / 12, fits = ([pw, ph], k) => (L + 2) * k <= pw - 1.6 - (floors() ? 3.4 : 0) && (H + 2) * k <= ph - 2.6;
    const [[w, h], [k, name]] = SCALES.filter(([q]) => q >= 1 / 8).map((q) => [PAPER[0], q]).concat(SCALES.map((q) => [PAPER[1], q])).find(([p, q]) => fits(p, q[0])) || [PAPER[1], SCALES[SCALES.length - 1]], S = (k * 96) / 2, page = document.createElement('canvas'), d = 2, title = `SCALE ${name} IN = 1 FT ON ${w} × ${h} IN`;
    page.width = w * 96 * d; page.height = h * 96 * d; const p = page.getContext('2d'); p.fillStyle = '#fff'; p.fillRect(0, 0, page.width, page.height);
    try { sheet = { w: w * 96, h: h * 96, d, H: H * 12, k: S, mid: w * 48, y0: h * 48 + H * k * 48 }; trial = drag = rep = hover = null; paint(); p.drawImage(cv, 0, 0); } finally { sheet = null; [trial, drag, rep, hover] = was; paint(); }
    p.setTransform(d, 0, 0, d, 0, 0); foot(p, w * 96, h * 96, S, `${level}, a wall square on`, title, '#111211', '"Helvetica Neue", Helvetica, Arial, sans-serif'); return { page, w, h, title };
  }
  // while repeating: how far it goes (two handles), the clear spaces under the wall, and each part of an opening that something stands in
  function repMarks(H) {
    const p = rep.plan, q = p.list.find((x) => x.k === rep.k), top = Z(reachH()), said = [], ends = [];
    g.lineWidth = 4; g.strokeStyle = '#7f9a86'; for (const [a, b] of inside(p.free, rep.from, rep.to)) line(X(a), Z(0) + 10, X(b), Z(0) + 10);
    if (q) q.hit.forEach((h) => { const seen = new Set(); for (const b of h) { const k = `${b.what.level}:${b.from.toFixed(2)}:${b.to.toFixed(2)}`; if (seen.has(k)) continue; seen.add(k); const [m, n] = [X(b.from), X(b.to)].sort((x, y) => x - y); g.fillStyle = 'rgba(200,64,47,.62)'; g.fillRect(m, Z(Math.min(b.what.z[1], reachH())), Math.max(1.5, n - m), Z(b.what.z[0]) - Z(Math.min(b.what.z[1], reachH()))); }
      if (h[0]) { const t = fmtIn(h[0].over * CELL_IN), x = X((h[0].from + h[0].to) / 2); if (!said.some((v) => Math.abs(v - x) < 46)) { said.push(x); text(t, x, Z(0) + 22, { c: '#c8402f' }); } } });
    g.strokeStyle = BLUE; g.lineWidth = 1.5; for (const [key, u] of [['e0', Math.max(0, rep.from)], ['e1', Math.min(V.L, rep.to)]]) { const x = X(u); line(x, top - 10, x, Z(0) + 16); hits.push({ key, x0: x - 9, x1: x + 9, y0: top - 26, y1: Z(0) + 16, at: [x, top - 14], cur: 'ew-resize' }); ends.push([x, top - 14]); g.fillStyle = '#fff'; g.beginPath(); g.rect(x - 5, top - 19, 10, 10); g.fill(); g.stroke(); }
    cv.dataset.ends = JSON.stringify(ends);
    g.fillStyle = 'rgba(17,18,17,.18)'; for (const [a, b] of [[0, rep.from], [rep.to, V.L]]) if (b - a > 1e-6) { const [m, n] = [X(a), X(b)].sort((x, y) => x - y); g.fillRect(m, top, n - m, Z(0) - top); }
  }
  function sides(o, list) {
    const near = list.filter((q) => q.id !== o.id).sort((p, q) => p.s - q.s), before = near.filter((q) => q.s + q.width <= o.s + 1e-6).pop(), after = near.find((q) => q.s >= o.s + o.width - 1e-6), L = V.L;
    for (const [u0, u1] of [[before ? before.s + before.width : 0, o.s], [o.s + o.width, after ? after.s : L]]) if (u1 - u0 > 0.05) { const xa = X(u0), xb = X(u1); g.strokeStyle = '#8a8b86'; line(xa, Z(0) + 10, xb, Z(0) + 10); for (const x of [xa, xb]) line(x, Z(0) + 6, x, Z(0) + 14); if (Math.abs(xa - xb) > 34) text(fmtIn((u1 - u0) * CELL_IN), (xa + xb) / 2, Z(0) + 10, { c: '#26272a' }); }
  }
  // the sizes and handles of one opening
  function marks(o, list) {
    const W = widthIn(o), m = X(o.s + o.width / 2), l = X(o.s), r = X(o.s + o.width), rise = riseOf(o), sp = springOf(o), lo = Math.min(l, r), hi = Math.max(l, r);
    g.strokeStyle = BLUE; g.lineWidth = 1;
    if (rise > 0.01) { g.setLineDash([5, 4]); line(lo, Z(sp), hi, Z(sp)); g.setLineDash([]); }
    const zw = Math.max(Z(0) - 14, Z(o.sill) - 14) === Z(0) - 14 ? Z(0) - 14 : Z(o.sill) - 14; if (hi - lo > 40) size('width', fmtIn(W), m, zw, { c: BLUE });
    size('head', `crown ${fmtIn(o.head)}`.replace('crown', rise > 0.01 ? 'crown' : 'head'), m, Z(o.head) - 18, { c: BLUE });
    if (rise > 0.01 && Z(sp) - Z(o.head) > 26) size('rise', `rise ${fmtIn(rise)}`, m, (Z(sp) + Z(o.head)) / 2, { c: BLUE });
    sides(o, list);      // the clear gaps to what stands either side
    if (drag?.make || outs.marks(o, !!drag)) return;
    const knob = (key, x, y, cur, sq) => { hits.push({ key, x0: x - 9, x1: x + 9, y0: y - 9, y1: y + 9, at: [x, y], cur }); g.fillStyle = '#fff'; g.strokeStyle = BLUE; g.lineWidth = 1.6; g.beginPath(); if (sq) g.rect(x - 4.5, y - 4.5, 9, 9); else g.arc(x, y, 5.5, 0, 7); g.fill(); g.stroke(); };
    knob('crown', m, Z(o.head), 'ns-resize', o.shape?.k === 'free'); if (rise > 0.01) knob('spring', l, Z(sp), 'ns-resize', true);
    const zj = Z((o.sill + sp) / 2); knob('j0', l, zj, 'ew-resize', true); knob('j1', r, zj, 'ew-resize', true); if (o.sill > 0 || rise < 0.01) knob('sill', m, Z(o.sill), 'ns-resize', true);
  }

  // ---- a pattern: rows one over the other ----
  const LEAST = RULES.blockWall.least, asBatch = (ops, label) => (ops.find((q) => q.say) || { t: 'batch', ops, label });
  // the same change to every row of it. h: how high its holes are; up: another band or another number of rows
  function repattern(P, { h = P[0].head - P[0].sill, up = {}, set = {} }, label) {
    const U = { ...P[0].up, ...up }, p = (U.z1 - U.z0) / U.m; if (h > p - 0.25) return { say: `holes ${fmtIn(h)} high do not fit ${U.m} times in ${fmtIn(U.z1 - U.z0)}` }; if (h < LEAST - 1e-6) return { say: `less than ${fmtIn(LEAST)} high` };
    const fitted = (s) => (s?.k === 'arch' && s.rise > h ? { ...s, rise: r6(h) } : s), one = (k) => ({ ...set, ...tierAt({ ...U, k }, h), up: { id: U.id, k, m: U.m, z0: r6(U.z0), z1: r6(U.z1) } }), ops = [];
    for (let k = 0; k < U.m; k++) { const r = P[k], q = one(k); if (r) { const shape = q.shape === undefined ? fitted(r.shape) : fitted(q.shape); ops.push({ t: 'setRow', id: r.id, set: { ...q, ...(shape !== r.shape ? { shape: shape ?? null } : {}) } }); } else ops.push({ t: 'addRow', id: rid('r'), row: likeRow(P[0], q) }); }
    for (const r of P.slice(U.m)) ops.push({ t: 'delRow', id: r.id }); return asBatch(ops, label);
  }
  // another row like r, with nothing in it that belongs to single openings
  const likeRow = (r, set) => { const { id: _, own, names, nums, place, door, ...q } = structuredClone({ ...r, ...set }); for (const k in q) if (q[k] == null) delete q[k]; return q; };
  // so many rows up. One row or one opening is repeated over the whole height of the wall, as a row is over its length; back to one, the row that is picked stays
  function stacked(o, m) {
    const P = patOf(o), r = rowOf(o), label = m > 1 ? `${m} rows, evenly spaced up the wall` : 'One row again'; if (m < 1) return null;
    if (P.length) return m > 1 ? repattern(P, { up: { m } }, label) : asBatch([...P.filter((q) => q.id !== r.id).map((q) => ({ t: 'delRow', id: q.id })), { t: 'setRow', id: r.id, set: { up: null } }], label);
    if (m === 1) return null; if (isSolid(o)) return { say: 'a solid is not repeated up the wall' }; if (o.door || r?.door) return { say: 'an entrance is not repeated up the wall. Take its door out first' };
    const h = o.head - o.sill, z1 = o.head > builtH(st(), wall()) + 0.05 ? reachH() : builtH(st(), wall()), p = z1 / m; if (h > p - 0.25) return { say: `${m} rows this high do not fit` };
    const id = (stacked.id ||= rid('p')), k0 = Math.max(0, Math.min(m - 1, Math.round((o.sill + h / 2) / p - 0.5))), up = (k) => ({ ...tierAt({ k, m, z0: 0, z1 }, h), up: { id, k, m, z0: 0, z1: r6(z1) } }), base = r || asRow(o, 1), first = r ? [{ t: 'setRow', id: r.id, set: up(k0) }] : [{ t: 'addRow', id: rid('r'), row: { ...rowFrom(st(), o, base).row, ...up(k0) } }];
    return asBatch([...first, ...Array.from({ length: m }, (_, k) => k).filter((k) => k !== k0).map((k) => ({ t: 'addRow', id: rid('r'), row: likeRow(base, up(k)) }))], label);
  }
  // Drawn in one drag: the area is shared out in blocks as near to the usual size as goes in whole, with an open hole in the middle of each
  const blocks = (v) => { const B = RULES.blockWall, W = v.width * CELL_IN, H = v.head - v.sill, n = Math.max(1, Math.round(W / B.value)), m = Math.max(1, Math.round(H / B.value)); return { n, m, w: Math.max(LEAST, W / n - Math.min(B.rib, W / n / 2)), h: Math.max(LEAST, H / m - Math.min(B.rib, H / m / 2)) }; };
  function drewBlocks(v) {
    const { n, m, w, h } = blocks(v), L = frame(wall()).L, id = rid('p'), ops = Array.from({ length: m }, (_, k) => { const up = { id, k, m, z0: v.sill, z1: v.head }; return { t: 'addRow', id: rid('r'), row: { wall: wallId, a: v.s, b: r6(L - v.s - v.width), n, width: r6(w / CELL_IN), ends: 'half', glaze: 'curved', ...(fill === 'none' ? { fill: 'none' } : fill === 'pattern' ? nextPanel(app.ui) : {}), ...tierAt(up, h), up } }; });
    const past = goesPast(v); if (past) ops.unshift(past); return { t: 'batch', ops, label: `Drew a block wall, ${n} by ${m}` };
  }
  // the wall itself has to go on past the floor for the pattern not to break there
  const goesPast = (v) => (up.length && v.head > builtH(st(), wall()) + 0.05 && !wall().past && wall().height == null && !wall().kind ? { t: 'editWall', id: wallId, set: { past: true }, carry: false } : null);

  // ---- edits ----
  // the same change for the whole row, or for one opening
  function change(o, set, label) {
    const r = rowOf(o), P = wholePat(o);
    if (P.length) { const { s: _, sill, head, ...q } = set, mid = (o.sill + o.head) / 2, h = sill != null && head != null ? head - sill : head != null ? 2 * (head - mid) : sill != null ? 2 * (mid - sill) : undefined; if (q.width != null && q.shape === undefined) q.shape = fitShape(o.shape, o.width, q.width); if (q.shape === undefined) delete q.shape; return repattern(P, { h, set: q }, label); }
    if (r && !only) { const q = { ...set }; delete q.s; if (q.width != null && q.shape === undefined) q.shape = fitShape(o.shape, o.width, q.width); return { t: 'setRow', id: r.id, set: q, label }; }
    if (set.width != null && set.shape === undefined && o.shape) set = { ...set, shape: fitShape(o.shape, o.width, set.width) };
    return { t: 'setWin', id: o.id, set, label };
  }
  // an edit to one row of a pattern that says nothing of single openings is an edit to all of its rows
  const wide = (op) => { const at = stretched(st(), op); if (at) return at; const P = op?.t === 'setRow' && !op.set.own ? patternOf(st(), st().rows?.[op.id]?.up?.id) : []; return P.length > 1 ? { t: 'batch', ops: P.map((r) => ({ t: 'setRow', id: r.id, set: op.set })), label: op.label } : op; };
  const tryIt = (op) => { op = wide(op); if (op?.say) op = null; trying = op; clearTimeout(timer); trial = op ? app.trial(op) : null; paint(); timer = setTimeout(() => app.preview(op), op ? 8 : 60); };
  // Nothing is kept that would take an entrance away unasked: it says why, and neither the plan nor its history changes
  const why = (op) => op.say || unmade(op) || (op.t === 'setRow' && !op.set.own && lostDoors(st(), app.trial(op)).length ? refusal(NONE) : '');
  // an outline that crosses itself, or a shape between outlines that can't be made, is refused: the last good one stays
  function unmade(op) {
    const s = app.trial(op); if (!s.walls[wallId]) return ''; const bad = (z, o) => { const v = o.shape?.k === 'free' && !simple(facets(outline(o), 0.05)) ? 'the outline would cross itself' : openingGeom(z, o, 'window')?.form?.why || ''; return v; };
    for (const o of Object.values(s.wins)) if (o.wall === wallId && (o.outs || o.shape?.k === 'free')) { const v = bad(s, o), was = v && st().wins[o.id]; if (v && !(was && bad(st(), was))) return `Not changed: ${v}`; } return '';
  }
  const keep = (op) => { op = wide(op); const no = why(op); if (no) { drop(); app.toast(no); return false; } clearTimeout(timer); trial = null; trying = null; const was = st(); if (!app.commit(op)) return false; if (op.t === 'batch' || op.t === 'setRow') went = op.set?.own ? null : back(was); return true; };      // false: not kept, or the app asks first
  const back = (was) => { const w = slides(was, st()).filter((m) => m.o.wall === wallId), ops = w.length ? keepPlaces(was, st(), w) : null; return ops && { ops, n: w.length, by: [...new Set(w.map((m) => fmtIn(m.by * CELL_IN)))].join(' and '), row: JSON.stringify(st().rows) }; };
  const drop = () => { clearTimeout(timer); trial = null; trying = null; app.preview(null); };
  const snapZ = (z, free) => (free ? z : Math.round(z)), snapS = (s, free) => (free ? s : Math.round(s * CELL_IN) / CELL_IN);

  let deep = false; const extra = (o) => isSolid(o) || o.shape?.k === 'free' || EXTRA.some((k) => k !== 'make' && o[k] != null);      // the second row of fields: shown for what has more to it than size and head, or when asked for
  const FINE = 0.25, least = (o) => (isSolid(o) ? FINE : MIN), solid_ = () => ['solid', 'shelf', 'niche'].includes(fill), nameIt = (k) => ({ solid: 'solid', shelf: 'shelf', niche: 'niche', pattern: 'patterned panel' }[k] || 'opening');      // what stands on a wall can be as fine as a groove
  const onIt = (d) => ({ fill: 'solid', side: flip ? -1 : 1, outs: [{ id: rid('e'), d: r6(d), l: 0, r: 0, b: 0, t: 0 }] });
  // what a tool makes of a place on the wall. v: that place. A shelf in a niche comes out as far as the niche is deep, a niche goes in as far as there is room for
  const PANEL = 2, solidOn = (v = null) => { const as = { id: '', wall: wallId, fill: 'solid', side: flip ? -1 : 1, outs: [], ...v }; if (fill === 'niche') return { ...onIt(v ? Math.max(FINE, Math.min(RULES.wallNiche.value, mostIn(st(), { ...as, into: true }))) : RULES.wallNiche.value), into: true }; if (fill === 'shelf') { const n = v && within(st(), as); return onIt(n ? deepOf(n) : RULES.wallShelf.value); } return onIt(full && rooms().length ? PANEL : 12); };      // in a room it starts as a panel, outdoors as something to stand under
  const kindOf_ = (o) => (isNiche(o) ? 'niche' : !isSolid(o) ? (panelCut(o) ? 'pattern' : o.fill || 'glass') : !o.shape && o.head - o.sill <= 4 && deepOf(o) > o.head - o.sill && widthIn(o) > o.head - o.sill ? 'shelf' : 'solid');      // a shelf is a solid that is flat
  const outer = (o) => o.outs.reduce((a, b) => (b.d >= a.d ? b : a));
  const outs = outlineEditor({ g, X, Z, V: () => V, T: () => wallT(wall()) * CELL_IN, L: () => frame(wall()).L, H: () => reachH(), flip: () => flip, cur, change, keep, tryIt, refresh, paint, toast: app.toast, blue: BLUE, hits: () => hits,
    made: (v) => { const id = rid('n'); app.select(id, true); const ok = keep({ t: 'addWin', id, wall: wallId, glaze: 'curved', ...v, ...(fill === 'glass' ? app.nextMade?.() : {}), ...(fill === 'none' ? { fill: 'none' } : fill === 'pattern' ? nextPanel(app.ui) : solid_() ? solidOn(v) : {}), label: `Drew ${solid_() ? 'a' : 'an'} ${nameIt(fill)}` }); if (ok) shape = 'free'; else app.select(null, true); return ok; } });
  function newShape(a, b, free) {
    const e0 = up_ ? wallT(wall()) / 2 : 0, s0 = Math.max(e0, snapS(Math.max(0, Math.min(a.s, b.s)), free)), s1 = Math.min(V.L - e0, snapS(Math.min(V.L, Math.max(a.s, b.s)), free)), near = 9 / V.k * CELL_IN, H = reachH();
    let lo = Math.max(0, Math.min(a.z, b.z)), hi = Math.min(H, Math.max(a.z, b.z)); if (lo < near) lo = 0; for (const h of [builtH(st(), wall()), ...shownUp().map((u) => u.z1)]) if (Math.abs(h - hi) < near / 2) { hi = h; break; } lo = snapZ(lo, free); hi = snapZ(hi, free); const width = s1 - s0;
    if (fill === 'shelf') return shelf(a, b, s0, s1, free); const v = (z) => ({ s: r6(s0), width: r6(width), sill: lo, head: z, ...(shape === 'arch' ? { shape: { k: 'arch', rise: r6(Math.min(width * 3, z - lo)) } } : {}) }); hi = underRoof(hi, lo + MIN, v);
    return { s: r6(s0), width: r6(width), sill: lo, head: hi, ...(shape === 'arch' ? { shape: { k: 'arch', rise: r6(Math.min(width * 3, hi - lo)) } } : {}), ...(fill === 'none' ? { fill: 'none' } : fill === 'pattern' ? nextPanel(app.ui) : solid_() ? solidOn({ s: r6(s0), width: r6(width), sill: lo, head: hi }) : {}) };
  }
  // a shelf: as long as one drags, at the height one starts at. Begun in a niche it stays in it, and near its sides it goes from side to side
  function shelf(a, b, s0, s1, free) {
    const T = RULES.wallShelf.thick, z = Math.max(0, Math.min(reachH() - T, snapZ(a.z - T / 2, free))), C = (o) => coverOf(o), n = Object.values(st().wins).filter((o) => isNiche(o) && o.wall === wallId && (o.side === -1) === !!flip && a.s * CELL_IN > C(o)[0] && a.s * CELL_IN < C(o)[2] && a.z > C(o)[1] && a.z < C(o)[3]).sort((p, q) => big_(p) - big_(q))[0]; let u = [s0, s1];
    if (n) { const [x, , y] = C(n).map((v) => v / CELL_IN), near = free ? 0 : Math.max(14 / V.k, (y - x) * 0.12); u = [Math.max(x, u[0] - x < near ? x : u[0]), Math.min(y, y - u[1] < near ? y : u[1])]; } const v = { s: r6(u[0]), width: r6(u[1] - u[0]), sill: r6(z), head: r6(z + T) }; return { ...v, ...solidOn(v) };
  }
  // what a handle does: returns the new values
  function pulled(h, o, p, free) {
    const H = reachH(), near = 7 / V.k * CELL_IN, rise = riseOf(o), sp = springOf(o), W = widthIn(o), z = Math.max(0, Math.min(H, p.z));
    if (h === 'crown' && o.shape?.k === 'free') return { head: underRoof(Math.max(o.sill + MIN, Math.min(H, snapZ(z, free))), o.sill + MIN, (v) => ({ ...o, head: v })) };
    if (h === 'crown') { let q = Math.max(0, z - sp); if (!free) { q = Math.abs(q - W / 2) < near && sp + W / 2 <= H ? W / 2 : q < near ? 0 : Math.round(q); } q = underRoof(q, 0, (v) => ({ ...o, head: sp + v, shape: v > 0.01 ? { k: 'arch', rise: v } : null })); return { head: r6(sp + q), shape: q > 0.01 ? { k: 'arch', rise: r6(q) } : null }; }
    if (h === 'spring') { const q = underRoof(Math.max(o.sill, Math.min(H - rise, snapZ(z, free))), o.sill, (v) => ({ ...o, head: v + rise })); return { head: r6(q + rise) }; }
    if (h === 'sill') return { sill: Math.max(0, Math.min(sp - (rise > 0 ? 0 : least(o)), z < near ? 0 : snapZ(z, free))) };
    const left = h === 'j0', s = snapS(Math.max(0, Math.min(V.L, p.s)), free);
    const r = rowOf(o); if (r && !only) { const c = o.s + o.width / 2, w = Math.max(MIN / CELL_IN, Math.abs(s - c) * 2); return { width: r6(w) }; }      // a row: from the middle, all alike
    const e = o.s + o.width; const m = isSolid(o) ? FINE / CELL_IN : 1; return left ? (s < e - m ? { s: r6(s), width: r6(e - s) } : {}) : s > o.s + m ? { width: r6(s - o.s) } : {};
  }
  const at = (e) => { const r = cv.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top; return { x, y, s: S(x), z: ZI(y) }; };
  // a finger takes hold of the nearest knob within its reach
  const hit = (p, dim) => { const L = [...hits].reverse().filter((h) => !!h.dim === dim), on = L.find((h) => p.x >= h.x0 && p.x <= h.x1 && p.y >= h.y0 && p.y <= h.y1); if (on || dim || !finger.on) return on; const far = (h) => Math.hypot((h.x0 + h.x1) / 2 - p.x, (h.y0 + h.y1) / 2 - p.y); return L.filter((h) => far(h) < 20).sort((a, b) => far(a) - far(b))[0]; };
  // Another wall of the house that is seen here beside this one, square on as well: what is drawn on it is an opening in that wall. p: a place on the drawing, off this wall. { id, F, z0: how high its foot is over the foot of this
  // one, at(s): how far along that wall a place of this drawing is, L }, the nearest of them, or null
  function beyond(p) {
    if (!full || !house() || (p.s >= 0 && p.s <= V.L && p.z >= 0 && p.z <= reachH())) return null; const s = real.state(), F = frame(wall()), P = F.at(0), k = flip ? -1 : 1, z = p.z + foot(); let best = null;
    for (const w of Object.values(s.walls)) {
      if (w.id === wallId || w.kind || w.para != null || (w.stands && s.shapes?.[w.stands]?.hide)) continue; const G = frame(w); if (G.arc || G.spline) continue; const Q = G.at(0); if (Math.abs(Q.t[0] * P.t[1] - Q.t[1] * P.t[0]) > 0.02) continue; const sg = Q.t[0] * P.t[0] + Q.t[1] * P.t[1], d = [Q.p[0] - P.p[0], Q.p[1] - P.p[1]], s0 = d[0] * P.t[0] + d[1] * P.t[1], at = (x) => (x - s0) * sg, x = at(p.s), z0 = footAt(s, w.id), deep = -(d[0] * P.n[0] + d[1] * P.n[1]) * k;
      if (x < 0 || x > G.L || z < z0) continue; const A = real.A(), g = w.stands ? upOf(s).find((u) => u.geo.walls.has(w.id))?.geo : A?.geo, K = g && cutLevel(s, g, w.stands ? null : s.clearH ?? null, { all: true }), top = K?.fit?.own(w.id) ? K.fit.top(w.id) : builtH(s, w); if (z > top) continue; if (!best || deep < best.deep) best = { id: w.id, z0: z0 - foot(), at, L: G.L, e: w.stands ? wallT(w) / 2 : 0, stands: !!w.stands, top: top - foot(), deep };
    } return best;
  }
  // a place along that wall, as a place along this one
  const back0 = (o, s) => { const a = o.at(0), sg = o.at(1) - a; return (s - a) / sg; };
  // that opening, from a to b on this drawing: trimmed to that wall and to the roof over it
  function onOther(o, a, b, free) {
    const s = [o.at(a.s), o.at(b.s)].sort((x, y) => x - y), s0 = Math.max(o.e, snapS(s[0], free)), s1 = Math.min(o.L - o.e, snapS(s[1], free)), lo = snapZ(Math.max(o.z0, Math.min(a.z, b.z)), free) + foot(), hi = Math.min(o.top, Math.max(a.z, b.z)) + foot(), width = r6(s1 - s0), v = (h) => ({ wall: o.id, s: r6(s0), width, sill: r6(lo), head: r6(h), ...(shape === 'arch' ? { shape: { k: 'arch', rise: r6(Math.min(width * 3, h - lo)) } } : {}) }); if (width * CELL_IN < MIN) return null;
    const st_ = real.state(), ok = (h) => { const r = overhead(st_, v(h), real.A()); return r == null || r >= -0.01; }; let h = snapZ(hi, free); if (!ok(h)) { let x = lo + MIN, y = h; if (!ok(x)) return null; for (let i = 0; i < 16; i++) { const m = (x + y) / 2; if (ok(m)) x = m; else y = m; } h = Math.floor(x * 8 + 1e-3) / 8; } if (h - lo < MIN) return null; return { ...v(h), ...(fill === 'none' ? { fill: 'none' } : solid_() ? ((q) => ({ ...q, side: q.side * Math.sign(o.at(1) - o.at(0)) }))(solidOn()) : {}) };
  }
  const under = (p) => { const L = [...opens(), ...liftsOn()].filter((o) => p.s >= o.s && p.s <= o.s + o.width && p.z >= o.sill && p.z <= o.head); return L.length > 1 && L.some(isSolid) ? L.reduce((a, b) => (big_(b) < big_(a) ? b : a)) : L[0]; };      // of things in or on each other the smallest
  // a shelf and a niche are drawn on what is there already: on a panel, in a niche. A click still picks it
  const drawsOn = (u) => !cur() && !held() && isSolid(u) && (fill === 'shelf' || fill === 'niche');
  // two fingers, or the right or the middle button: the wall itself is moved, and nothing on it
  const down = new Map(); let two = null, pan = null; cv.addEventListener('contextmenu', (e) => { if (full) e.preventDefault(); });
  const pair = () => { const [a, b] = [...down.values()], r = cv.getBoundingClientRect(); return { x: (a[0] + b[0]) / 2 - r.left, y: (a[1] + b[1]) / 2 - r.top, d: Math.max(10, Math.hypot(a[0] - b[0], a[1] - b[1])) }; };
  for (const k of ['pointerup', 'pointercancel']) cv.addEventListener(k, (e) => { down.delete(e.pointerId); if (pan === e.pointerId) pan = null; if (two && !down.size) two = null; if (two) e.stopImmediatePropagation(); }, true);
  cv.addEventListener('pointermove', (e) => { if (!full) return; const was = down.get(e.pointerId); if (was) down.set(e.pointerId, [e.clientX, e.clientY]); if (two) { e.stopImmediatePropagation(); if (down.size < 2) return; const q = pair(); nearer(q.d / two.d, two.x, two.y, q.x - two.x, q.y - two.y); two = q; } else if (pan === e.pointerId) { e.stopImmediatePropagation(); const r = cv.getBoundingClientRect(); nearer(1, e.clientX - r.left, e.clientY - r.top, 0, 0); if (was) { const q = zoom; q.s -= ((flip ? -1 : 1) * (e.clientX - was[0])) / V.k; q.z += ((e.clientY - was[1]) / V.k) * CELL_IN; paint(); } } }, true);
  cv.addEventListener('contextmenu', (e) => { if (e.ctrlKey) e.preventDefault(); });      // Control and a press on a Mac: a copy is being pulled off
  cv.addEventListener('pointerdown', (e) => {
    if (full) { if (e.pointerType === 'touch') { down.set(e.pointerId, [e.clientX, e.clientY]); if (down.size === 2) { drag = null; drop(); refresh(); two = pair(); cv.setPointerCapture(e.pointerId); } if (two) return; } else if (e.button) { pan = e.pointerId; down.set(e.pointerId, [e.clientX, e.clientY]); cv.setPointerCapture(e.pointerId); return; } }
    if (e.button && !(e.button === 2 && e.ctrlKey)) return; if (put) { cv.setPointerCapture(e.pointerId); return show(at(e)); } if (rep) { const p = at(e), h = hit(p, false); if (h) { cv.setPointerCapture(e.pointerId); drag = { ext: h.key, p }; } return; } const p = at(e); if (outs.down(p, e)) return; const o = cur(), h = o && hit(p, false); cv.setPointerCapture(e.pointerId); closeInput(); if (h && outs.mine(h.key)) { outs.pick(h.key); paint(); }
    if (h) drag = { h: h.key, o: structuredClone(o), p }; else { const u = under(p); drag = u && !drawsOn(u) ? { move: structuredClone(u), p } : { a: p, p, other: beyond(p) }; }
  });
  cv.addEventListener('pointermove', (e) => {
    const p = at(e); if (put) return show(p);
    if (drag?.ext) { const near = 8 / V.k, L = V.L, to = [0, L, ...rep.plan.bodies.flatMap((b) => [b.from, b.to])].sort((x, y) => Math.abs(x - p.s) - Math.abs(y - p.s))[0], s = Math.max(0, Math.min(L, e.altKey ? p.s : Math.abs(to - p.s) < near ? to : snapS(p.s))), w = rep.plan.W; if (drag.ext === 'e0') rep.from = Math.min(s, rep.to - w); else rep.to = Math.max(s, rep.from + w); drag.on = true; replan(cur()); return; }
    if (rep) { const h = hit(p, false); cv.style.cursor = h ? h.cur : 'default'; return; }
    if (outs.move(p, e)) { cv.style.cursor = 'crosshair'; return; }
    if (!drag) { const h = cur() && hit(p, false), k = h?.key || null; cv.style.cursor = h ? h.cur : hit(p, true) ? 'text' : under(p) ? 'pointer' : 'crosshair'; if (k !== hover) { hover = k; paint(); } return; }
    if (!drag.on && Math.hypot(p.x - drag.p.x, p.y - drag.p.y) < 4) return; drag.on = true; drag.last = p; if (drag.copy) { drag.copy = null; drag.op = null; }
    if (drag.h && outs.mine(drag.h)) { drag.op = outs.drag(drag.o, drag.h, p, e.altKey); if (!drag.op.say) tryIt(drag.op); }
    else if (drag.h) { const set = pulled(drag.h, drag.o, p, e.altKey); if (!Object.keys(set).length) return; drag.op = change(drag.o, set, { crown: 'Reshaped an arch', spring: 'Moved the spring line', sill: 'Moved a sill', j0: 'Changed a width', j1: 'Changed a width' }[drag.h]); tryIt(drag.op); }
    else if (drag.move && !drag.move.lift && (e.ctrlKey || e.metaKey)) { const o = drag.move, op = app.twin(o.id, o.s + o.width / 2 + p.s - drag.p.s, (drag.nid ||= rid(o.door === true ? 'd' : 'n')), e.altKey ? 0 : near()); drag.copy = drag.nid; if (op) tryIt((drag.op = op)); else { drag.op = null; drop(); paint(); } }
    else if (drag.move && (drag.move.lift || drag.move.door === true)) { const o = drag.move, op = app.slide(o.id, o.s + o.width / 2 + p.s - drag.p.s, e.altKey ? 0 : near()); if (op?.say) { drag.told ||= (app.toast(op.say), 1); return; } if (op) tryIt((drag.op = op)); }
    else if (drag.move) { const o = drag.move, s = snapS(Math.max(0, Math.min(V.L - o.width, o.s + p.s - drag.p.s)), e.altKey); if (rowOf(o) && !only) { drag.told ||= (app.toast('It is one of a row. Tick "Only this one" to move it by itself'), 1); return; } 
      // what stands on the wall goes up and down as well, and what lies in it goes along
      if (isSolid(o)) { const dz = Math.abs(p.y - drag.p.y) < 7 && !e.altKey && !drag.up ? 0 : ((drag.up = true), Math.max(-o.sill, Math.min(reachH() - o.head, snapZ(o.sill + p.z - drag.p.z, e.altKey) - o.sill))), all = [o, ...riders(st(), o)], up_by = (q) => (dz ? { sill: r6(q.sill + dz), head: r6(q.head + dz) } : {}), rows = [...new Set(all.map((q) => q !== o && q.row).filter((id) => st().rows?.[id]))].map((id) => st().rows[id]), ops = [...rows.map((r) => ({ t: 'setRow', id: r.id, set: { a: r6(r.a + s - o.s), b: r6(r.b - s + o.s), ...up_by(r) } })), ...all.filter((q) => q === o || !rows.some((r) => r.id === q.row)).map((q) => ({ t: 'setWin', id: q.id, set: { s: r6(q.s + s - o.s), ...up_by(q) } }))], label = `Moved a ${isNiche(o) ? 'niche' : 'solid'}`; drag.op = ops.length > 1 ? { t: 'batch', ops, label } : { ...ops[0], label }; return tryIt(drag.op); }
      drag.op = { t: 'setWin', id: o.id, set: { s: r6(s) }, label: 'Moved an opening' }; tryIt(drag.op); }
    else if (drag.other) { drag.there = onOther(drag.other, drag.a, p, e.altKey); drag.b = p; paint(); }
    else { drag.make = newShape(drag.a, p, e.altKey); { const m = solid_() ? 1 : MIN; if (drag.make.width * CELL_IN < m - 1e-6 || drag.make.head - drag.make.sill < m - 1e-6) drag.make = null; } paint(); }
  });
  cv.addEventListener('pointerup', (e) => {
    const d = drag, p = at(e); if (put) { place(p); return refresh(); } drag = null; if (!d) return; if (d.ext) return replan(cur());
    if (d.op) { if (d.move) app.select(d.copy || d.move.id, !!d.copy); keep(d.op); }
    else if (d.make && shape === 'grid') { const past = !!goesPast(d.make), op = drewBlocks(d.make); app.select(`${op.ops.find((q) => q.t === 'addRow').id}-0`, true); if (!keep(op)) app.select(null, true); else if (past) app.toast(`The wall runs on past the floor of ${up[0].name}, so the pattern does not break there`); }
    else if (d.make) { const id = rid('n'); app.select(id, true); keep({ t: 'addWin', id, wall: wallId, glaze: 'curved', ...d.make, ...(fill === 'glass' ? app.nextMade?.() : {}), label: `Drew ${solid_() ? 'a' : 'an'} ${nameIt(fill)}` }); }
    else if (d.there) { const id = rid('n'); real.select(id, true); if (real.commit({ t: 'addWin', id, glaze: 'curved', ...d.there, ...(fill === 'glass' ? app.nextMade?.() : {}), label: 'Drew an opening' })) { real.toast('Drawn in the wall under the pointer. This is that wall now'); return real.look?.(id); } }
    else if (d.on && d.other) app.toast(`No room for an opening there: at least ${MIN} in each way`);
    else if (!d.on && !d.h) { const u = under(p); only = only && u?.row === cur()?.row; app.select(u ? u.id : null); }
    refresh();
  });
  cv.addEventListener('pointercancel', () => { if (put) return tryIt(null); drag = null; if (rep) return replan(cur()); drop(); refresh(); });
  cv.addEventListener('pointerleave', () => { if (put && trying) tryIt(null); });
  cv.addEventListener('dblclick', (e) => { const h = !rep && cur() && hit(at(e), true); if (h) return typeAt(h); if (!full || rep || put || cur() || outs.pen) return; const p = at(e), i = rooms().findIndex((r) => p.s > r.from && p.s < r.to); if (i >= 0) showRoom(zoom ? -1 : i); });      // on the bare wall: this room's piece of it, and back
  // the wheel changes how many there are, one notch at a time
  let notch = 0; cv.addEventListener('wheel', (e) => {
    e.preventDefault(); const o = cur(); if (full && (e.ctrlKey || !o || isSolid(o))) { const r = cv.getBoundingClientRect(); return nearer(Math.exp(-e.deltaY * (e.deltaMode ? 16 : 1) * (e.ctrlKey ? 0.01 : 0.0016)), e.clientX - r.left, e.clientY - r.top); } if (!o) return; notch += e.deltaY; if (Math.abs(notch) < 30) return; const step = notch > 0 ? -1 : 1; notch = 0; if (rep) { count(rep.n + step); return replan(o); } if (!even(o)) return;
    const opt = choices(o); if (!opt.length) return; const now = scroll ?? nOf(o), i = opt.findIndex((q) => q.n === now), q = opt[Math.max(0, Math.min(opt.length - 1, (i < 0 ? 0 : i) + step))];
    // it only shows: Enter, or a click on the lit number, keeps it; Esc or leaving the elevation goes back. Nothing is kept by waiting.
    if (scroll == null) app.toast('Enter or a click on the number keeps it. Esc goes back'); scroll = q.n; tryIt(many(o, q.n)); lightUp(q.n);
  }, { passive: false });
  let scroll = null, settle = 0;
  // after Esc the pointer may still rest on a number: that number is not tried again until the pointer really moves
  let still = null; const over = full ? [box, $('evO')] : [box]; for (const q of over) q.addEventListener('pointermove', (e) => { if (still && Math.hypot(e.clientX - still[0], e.clientY - still[1]) > 3) { still = null; e.target.closest?.('[data-n],[data-k],[data-fix]')?.onpointerenter?.(); } }); let rest = [0, 0]; for (const q of over) q.addEventListener('pointermove', (e) => { rest = [e.clientX, e.clientY]; }, true);
  for (const q of over) q.addEventListener('pointerleave', () => { still = null; if (scroll != null) { scroll = null; drop(); refresh(); } });

  // ---- exact sizes ----
  function closeInput() { const i = $('evIn'); i.hidden = true; i.onkeydown = null; i.onblur = null; }
  function typeAt(h) {
    const o = cur(), i = $('evIn'), v = { width: widthIn(o), head: o.head, rise: riseOf(o) }[h.key]; i.hidden = false; i.value = fmtIn(v); i.style.left = `${h.at[0] - 50}px`; i.style.top = `${h.at[1] - 14}px`; i.focus(); i.select();
    i.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Escape') { closeInput(); cv.focus(); } if (e.key === 'Enter') { const t = i.value; closeInput(); exact(h.key, t); } };
  }
  function exact(key, t) {
    const o = cur(), q = parseLength(t), v = q && q.inches; if (v == null || v < 0) return app.toast('Type a length, like 10\'6, 126" or 3.2m');
    const H = mostH(), sp = springOf(o), r = rowOf(o), c = o.s + o.width / 2;
    if (key === 'dw' || key === 'dh') { const d = { ...o.door, ...(key === 'dw' ? { width: r6(v / CELL_IN) } : { head: r6(v) }) }, g = v >= 12 && doorIn({ ...o, door: d }); if (!g || (key === 'dw' ? Math.abs(g.width - d.width) : Math.abs(g.head - d.head)) > 1e-6) return app.toast('A door that size does not fit in this opening'); return keep({ t: 'setWin', id: o.id, set: { door: d }, label: 'Typed a door size' }); }
    const P = wholePat(o); if (P.length) {
      const U = P[0].up, tell = (op) => (op.say ? app.toast(`Not changed: ${op.say}`) : keep(op)), pitch = (U.z1 - U.z0) / U.m;
      if (key === 'tall') return tell(repattern(P, { h: v }, 'Typed how high the holes are'));
      if (key === 'z0' || key === 'z1') { const z0 = key === 'z0' ? v : U.z0, z1 = key === 'z1' ? v : U.z1; if (z1 > H + 1e-6) return app.toast(`The wall is ${fmtIn(H)} high here${up.length ? ', with the walls above it' : ''}`); if (z1 - z0 < pitch * 0.5) return app.toast('Less than one row of it'); const past = goesPast({ head: z1 }), op = repattern(P, { up: { z0, z1, m: Math.max(1, Math.round((z1 - z0) / pitch)) } }, 'Typed how far up a pattern goes'); if (past && op.ops) op.ops.unshift(past); return tell(op); }
      if (key === 'width') { if (v < LEAST) return app.toast(`At least ${fmtIn(LEAST)} wide`); return tell(change(o, { width: r6(v / CELL_IN) }, 'Typed a width')); }
    }
    if (key === 'width') { if (v < least(o)) return app.toast(`At least ${fmtIn(least(o))} wide`); const w = r6(v / CELL_IN), shape = fitShape(o.shape, o.width, w); return keep(change(o, { width: w, ...(shape ? { shape } : {}), ...(r && !only ? {} : { s: r6(c - w / 2) }) }, 'Typed a width')); }
    if (key === 'head') { if (v > H + 1e-6) return app.toast(`The wall is ${fmtIn(H)} high here${up.length ? ', with the walls above it' : ''}`); if (v - riseOf(o) < o.sill) return app.toast('Lower than its own spring line'); return keep(change(o, { head: r6(v) }, 'Typed a height')); }
    if (key === 'sill') { if (v > sp - (o.shape ? 0 : least(o))) return app.toast('Higher than its own head'); return keep(change(o, { sill: r6(v) }, 'Typed a sill')); }
    if (key === 'rise') { if (o.head - v < o.sill) return app.toast('The rise is more than the opening is high'); return keep(change(o, { shape: v > 0.01 ? { k: 'arch', rise: r6(v) } : null }, 'Typed a rise')); }
  }

  // ---- the arrangements ----
  const solved = (r) => solveRow(r, frame(wall()).L, r.between ? bays(st(), wallId) : []), nOf = (o) => { const r = rowOf(o); return r?.between ? (solved(r).n ?? 0) : r?.n ?? 1; }, even = (o) => !rowOf(o)?.between && !rowOf(o)?.at;
  function asRow(o, n) { const rc = reach(), r = rowOf(o); if (r) return { ...r, n, at: undefined, ...(r.between ? { between: undefined, a: -r6(rc[0]), b: -r6(rc[1]) } : {}), lock: r.lock && r.lock.gap ? undefined : r.lock };
    const { sill, head, shape: sh, fill: f, glaze, width } = o, on = isSolid(o) && hostOf(st(), o), ends = on ? [on.s, frame(wall()).L - on.s - on.width] : [-rc[0], -rc[1]]; return { wall: wallId, a: r6(ends[0]), b: r6(ends[1]), n, width, ends: 'half', sill, head, glaze, ...Object.fromEntries(EXTRA.filter((k) => o[k] != null).map((k) => [k, structuredClone(o[k])])), ...(sh ? { shape: sh } : {}), ...(f ? { fill: f } : {}) }; }
  // every number that fits on the wall. Each is tried as a real row, so an end opening that would run past the wall shows as such
  function choices(o) { const r = asRow(o, 1); return rowOptions(r, frame(wall()).L).map((q) => ({ ...q, hits: meets(o, r, q), off: r.a + q.at[0] < -1e-6 || r.a + q.at[q.n - 1] + r.width > frame(wall()).L + 1e-6 })); }
  function meets(o, r, q) { const s = st(), T = tees(s), rest = opens(s).filter((x) => x.id !== o.id && !(o.row && x.row === o.row)), c = { opens: 0, walls: 0, top: 0 }; for (const a of q.at) { const k = inWay({ id: null, s: r.a + a, width: r.width, sill: o.sill, head: o.head, shape: o.shape, fill: o.fill }, rest, T); c.opens += k.opens; c.walls += k.walls; c.top += k.top; c.slab ||= k.slab; c.gap ||= k.gap; } return inBad(c) ? told(c) : ''; }
  function many(o, n, more) { const r = rowOf(o), label = r ? `${n} in the row` : `${n} openings, evenly spaced`; if (!r) return made(o, { ...asRow(o, n), ...more }, label);
    const q = asRow(o, n); return another(r, { n, lock: null, gap: null, ...(r.at ? { at: null } : {}), ...(r.between ? { between: null, a: q.a, b: q.b } : {}) }, label); }
  // the same row by another rule, or a row made of one opening: every opening that stays keeps its id and what is its own (rows.js). { say }: it can't, and why
  function another(r, set, label) {
    const P = only ? [] : patternOf(st(), r.up?.id); if (P.length > 1) return asBatch([r, ...P.filter((q) => q.id !== r.id)].map((q) => { const c = rearranged(st(), q.id, set); return c.say ? c : { t: 'setRow', id: q.id, set: c.set }; }), label);
    const c = rearranged(st(), r.id, set); return c.say ? c : { t: 'setRow', id: r.id, set: c.set, label }; }
  function made(o, row, label) { const c = rowFrom(st(), o, row); if (c.say) return c; const id = many.id || (many.id = rid('r')); return { t: 'batch', label, ops: [{ t: 'addRow', id, row: c.row }] }; }
  // so many between the columns
  function spaced(o, k) { const r = rowOf(o), q = { between: k, n: solveRow({ ...asRow(o, 1), a: 0, between: k }, 0, bays(st(), wallId)).n, a: 0, b: 0 }, label = `${k === 1 ? 'One' : k} between each two columns`;
    return r ? another(r, { ...q, lock: null, gap: null, ...(r.at ? { at: null } : {}) }, label) : made(o, { ...asRow(o, 1), ...q }, label); }
  // offered where something stands along the wall, for one, two or three in each space
  function between(o) { if (!tees().length) return []; const B = bays(st(), wallId), r = { ...asRow(o, 1), a: 0 }; return [1, 2, 3].map((k) => ({ k, ...solveRow({ ...r, between: k }, 0, B) })).filter((q) => !q.clash).map((q) => ({ ...q, hits: meets(o, r, q) })); }
  function pick(o, n, k) { take(o, k ? spaced(o, k) : many(o, n)); }
  // kept: from one opening, the first of its row is picked. In a row, the one that was picked stays so, or the nearest to it if it is not there any more
  function take(o, op) { if (keep(op)) { many.id = null; const id = op.id || op.ops[0].id, row = Object.values(st().wins).filter((q) => q.row === id).sort((p, q) => p.s - q.s), m = (q) => Math.abs(q.s + q.width / 2 - o.s - o.width / 2); if (!o.row) app.select(row[0]?.id || null); else if (!st().wins[o.id]) app.select(row.sort((p, q) => m(p) - m(q))[0]?.id || null); } refresh(); }
  const lightUp = (n) => $('evO').querySelectorAll('[data-n]').forEach((b) => { const on = +b.dataset.n === n; b.classList.toggle('try', on); if (on) b.scrollIntoView({ block: 'nearest', inline: 'nearest' }); });
  // an arch with no room for its height is drawn flatter: said, with what would make it whole again. Nothing is changed unasked
  const tight = (o) => { const f = o && flattened(o); return f ? `${f.round ? `A half circle ${fmtIn(widthIn(o))} wide` : 'This arch'} needs ${fmtIn(f.want)}. There is ${fmtIn(f.have)} between sill and head, so it is drawn flatter` : ''; };
  function flatNote() {
    const o = cur(), f = !rep && o && flattened(o), O = $('evO'); if (!f) return; const up_ = r6((o.sill || 0) + f.want), low = r6(o.head - f.want), L = []; if (up_ <= mostH({ ...o, head: up_ }) + 1e-6 && (room({ ...o, head: up_ }) ?? 0) >= -0.01) L.push([`Head up to ${fmtIn(up_)}`, { head: up_ }]); if (low >= -1e-6) L.push([`Sill down to ${fmtIn(Math.max(0, low))}`, { sill: Math.max(0, low) }]);
    const N = el(`<div class="ev-note" id="evFlat"><b>${tight(o)}.</b> ${L.map(([t], i) => `<button data-i="${i}">${t}</button>`).join('')}</div>`); N.querySelectorAll('button').forEach((b) => (b.onclick = () => { keep(change(o, L[+b.dataset.i][1], f.round ? 'Made room for the half circle' : 'Made room for the arch')); refresh(); })); O.prepend(N);
  }
  function thumb(q, o, L, a) {
    const W = 92, H = 26, tall = reachH(), k = Math.min(W / L, (H / tall) * CELL_IN), hz = (z) => H - (z * k) / CELL_IN, x0 = (W - L * k) / 2;
    const d = q.at.map((s) => facets(outline(o), 2).map(([u, z], i) => `${i ? 'L' : 'M'}${(x0 + (a + s + u / CELL_IN) * k).toFixed(1)} ${hz(z).toFixed(1)}`).join('') + 'Z').join('');
    return `<svg viewBox="0 0 ${W} ${H}" aria-hidden="true"><path fill-rule="evenodd" d="M${x0.toFixed(1)} ${hz(tall).toFixed(1)}h${(L * k).toFixed(1)}V${H}h${(-L * k).toFixed(1)}Z${d}"/></svg>`;
  }
  function strip() {
    const o = cur(), O = $('evO'); O.hidden = false; if (rep && o) return placesStrip(o, O); if (!o) { O.innerHTML = `<div class="ev-h"><span class="mut ev-tip">${solid_() ? 'Scroll or pinch to come nearer for small parts. Every size can be typed, down to ¼ in' : 'Draw or click an opening, and every even arrangement of it that fits this wall shows here.'}</span></div>`; return; } const r = rowOf(o), L = frame(wall()).L, now = nOf(o), opt = choices(o), a = asRow(o, 1).a, sol = r && solved(r), betw = between(o), free = r && !r.at && (locksOf(r).gap ? (locksOf(r).width ? 'n' : 'width') : 'gap');
    const clash = sol?.clash ? fixes(r, L, sol.clash) : null, all = opens(), T = tees(), c1 = all.filter((q) => (r ? q.row === r.id : q.id === o.id)).map((q) => inWay(q, all, T)).reduce((p, c) => ({ opens: p.opens + c.opens, walls: p.walls + c.walls, top: p.top + c.top, slab: p.slab || c.slab, gap: p.gap || c.gap, past: c.past.length > p.past.length ? c.past : p.past }), { opens: 0, walls: 0, top: 0, slab: '', gap: '', past: [] }), hit1 = inBad(c1) ? `Runs into ${told(c1)}.` : '';
    // the rule asks for one end gap and the sizes that are kept leave another: say so
    const over = r && !r.between && !r.at && !sol?.clash && r.n > 1 ? sol.end - (sol.gap * ENDS[r.ends || 'half']) / 2 : 0, spare = Math.abs(over) * CELL_IN > 0.1 ? `Gap and width are kept, so the ends take what is left: ${fmtIn(sol.end * CELL_IN)} each.` : '';
    if (went && went.row !== JSON.stringify(st().rows)) went = null;      // something else was done since
    O.innerHTML = `${c1.past.length ? `<div class="ev-note" id="evPast">Goes up into ${c1.past.join(' and ')}, and cuts the walls there too. The floor up there stops at the glass.</div>` : ''}${hit1 ? `<div class="ev-clash"><b>${hit1}</b><span class="mut">Nothing is moved for you.</span></div>` : ''}${clash ? `<div class="ev-clash" role="alert"><b>${clash.say}</b>${clash.by.map((c, i) => `<button data-fix="${i}">${c.name}</button>`).join('')}</div>` : ''}
      <div class="ev-h"><span>${r?.between ? `${now} in this row, ${r.between === 1 ? 'one' : r.between} in each space between the columns${sol?.empty ? `. ${sol.empty} space${sol.empty > 1 ? 's are' : ' is'} too narrow and left empty` : ''}` : r?.at ? `${r.n} in the places you chose. They stay there when the wall or a column changes` : r ? `${r.n} in ${r.up ? `each of ${r.up.m} rows` : 'this row'}, ${fmtIn((sol?.gap ?? 0) * CELL_IN)} clear between` : 'Repeat it along the wall'}</span>${r && !r.between && !r.at ? `<label>When the wall changes length, change the <select id="evFree"><option value="gap" ${free === 'gap' ? 'selected' : ''}>gap</option><option value="n" ${free === 'n' ? 'selected' : ''}>number</option><option value="width" ${free === 'width' ? 'selected' : ''}>width</option></select></label>` : ''}
      ${r?.between || r?.at ? '' : `<label>Ends <select id="evEnds">${[['half', 'half a gap'], ['full', 'a whole gap'], ['none', 'no gap']].map(([v, t]) => `<option value="${v}" ${(r?.ends || 'half') === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`}${spare ? `<span class="mut" id="evSpare">${spare}</span>` : ''}${went ? `<span class="ev-went" id="evWent">${went.n > 1 ? 'The entrances' : 'The entrance'} moved ${went.by}. <button id="evStay">Put ${went.n > 1 ? 'them' : 'it'} back where ${went.n > 1 ? 'they' : 'it'} stood</button></span>` : ''}</div>
      <div class="ev-list" role="listbox" aria-label="Arrangements"><button id="evRep" title="Choose how far, how many and where, with everything in the way shown first"><b>Choose places…</b><span>how far, how many</span></button>${betw.map((q) => `<button role="option" data-k="${q.k}" class="${r?.between === q.k ? 'on' : ''}" aria-selected="${r?.between === q.k}" title="${q.k} in each space between the columns: ${q.n} in all${q.empty ? `. ${q.empty} too narrow, left empty` : ''}${q.hits ? `. Runs into ${q.hits}` : ''}">${thumb(q, o, L, 0)}<span><b>${q.n}${q.hits ? '<i class="warn" aria-label="runs into something">!</i>' : ''}</b>${q.k === 1 ? 'between columns' : `${q.k} in each space`}</span></button>`).join('')}${opt.map((q) => `<button role="option" data-n="${q.n}" class="${q.n === now && !r?.between && !r?.at ? 'on' : ''}${q.off ? ' off' : ''}" aria-selected="${q.n === now && !r?.between && !r?.at}" title="${q.n} with ${both(q.gap * CELL_IN)} between them${q.hits ? `. Runs into ${q.hits}` : ''}${q.off ? '. The end ones would run past the wall' : ''}">${thumb(q, o, L, a)}<span><b>${q.n}${q.hits ? '<i class="warn" aria-label="runs into something">!</i>' : ''}</b>${q.n > 1 ? fmtIn(q.gap * CELL_IN) : ''}</span></button>`).join('') || '<span class="mut">Too wide to fit here</span>'}</div>`;
    const cant = (b, op) => { if (!op.say) return; b.classList.add('no'); b.setAttribute('aria-disabled', 'true'); b.title += `. ${op.say}`; };
    O.querySelectorAll('[data-n]').forEach((b) => { const n = +b.dataset.n; if (n !== now || r?.between || r?.at) cant(b, many(o, n)); b.onpointerenter = () => { if (still) return; scroll = null; if (n !== nOf(cur()) || !even(cur())) { tryIt(many(cur(), n)); b.classList.add('try'); } }; b.onpointerleave = () => { b.classList.remove('try'); if (scroll == null) tryIt(null); }; b.onclick = () => { scroll = null; if (n !== nOf(cur()) || !even(cur())) pick(cur(), n); }; });
    O.querySelectorAll('[data-k]').forEach((b) => { const k = +b.dataset.k, other = () => rowOf(cur())?.between !== k; if (other()) cant(b, spaced(o, k)); b.onpointerenter = () => { if (still) return; if (other()) { tryIt(spaced(cur(), k)); b.classList.add('try'); } }; b.onpointerleave = () => { b.classList.remove('try'); tryIt(null); }; b.onclick = () => { if (other()) pick(cur(), 0, k); }; });
    O.querySelectorAll('[data-fix]').forEach((b) => { const c = clash.by[+b.dataset.fix], op = { t: 'setRow', id: r.id, set: c.set, label: c.name }; b.onpointerenter = () => { if (!still) tryIt(op); }; b.onpointerleave = () => tryIt(null); b.onclick = () => { keep(op); refresh(); }; });
    if ($('evStay')) $('evStay').onclick = () => { const { ops, n } = went; went = null; keep(ops.length > 1 ? { t: 'batch', ops, label: 'Put entrances back where they stood' } : { ...ops[0], label: `Put ${n > 1 ? 'the entrances' : 'the entrance'} back where ${n > 1 ? 'they' : 'it'} stood` }); refresh(); };
    if ($('evRep')) $('evRep').onclick = () => startRep(o);
    if ($('evEnds')) $('evEnds').onchange = (e) => { const ends = e.target.value; if (r) keep({ t: 'setRow', id: r.id, set: { ends }, label: 'Changed the ends of a row' }); else return take(o, many(o, Math.max(1, ...opt.map((q) => q.n).filter((n) => n <= 2)), { ends })); refresh(); };
    if ($('evFree')) $('evFree').onchange = (e) => { const f = e.target.value, set = f === 'gap' ? { lock: null, gap: null } : { lock: f === 'n' ? { gap: true, width: true } : { gap: true, n: true }, gap: r6(sol?.gap ?? 0), ...(sol?.n ? { n: sol.n, width: r6(sol.width) } : {}) }; keep({ t: 'setRow', id: r.id, set, label: 'Changed what a row keeps' }); refresh(); };
  }
  // ---- repeating it: the extent, the number, the places, then confirm ----
  // Everything that fits and everything that does not is worked out on the clear spaces, face to face, on every level the opening reaches (clear.js, fit.js).
  // It is only shown. The architect picks one, and nothing is moved, left out or made narrower unless that is what was picked.
  function startRep(o) { const q = asRow(o, 1), L = frame(wall()).L; went = null; rep = { n: Math.max(1, nOf(o)), from: q.a, to: L - q.b, k: null }; rep.all = [Math.min(0, q.a), Math.max(L, L - q.b)]; replan(o); }
  function endRep() { rep = null; still = [...rest]; drop(); refresh(); }      // still: the cards that come back under a resting pointer try nothing until it moves
  function planned(o) {
    const r = rowOf(o), s = st(), mine = new Set(opens(s).filter((q) => q.id === o.id || (r && q.row === r.id)).map((q) => q.id)), W = (r ? r.width : o.width), c = clearAlong(s, wallId, up, r || o, mine);
    const stay = Object.values(s.wins).filter((q) => mine.has(q.id) && q.door).map((q) => q.s + (q.width - W) / 2); return { ...c, W, ...ways({ free: c.free, bodies: c.bodies, n: rep.n, width: W, from: rep.from, to: rep.to, ends: (!r?.at && r?.ends) || 'half', stay }) };
  }
  // the edit that would put them there. { say }: it can't be, and why
  function placed(o, q) {
    const r = rowOf(o), L = frame(wall()).L, ext = { a: r6(rep.from), b: r6(L - rep.to) }, w = r6(q.width), same = q.k === 'asked', label = same ? `${q.n} openings, evenly spaced` : `${q.n} openings in chosen places`;
    const was = asRow(o, 1); if (same && !r?.at && Math.abs(rep.from - was.a) < 1e-6 && Math.abs(rep.to - L + was.b) < 1e-6) return many(o, q.n);      // as far as it went, by the rule: the row it always was
    const set = { n: q.n, ...ext, ...(same ? {} : { at: q.at.map((x) => r6(x + q.width / 2)) }), ...(q.k === 'narrow' ? { width: w, ...(o.shape ? { shape: fitShape((r || o).shape, r ? r.width : o.width, w) } : {}) } : {}) };
    if (!r) return made(o, { ...asRow(o, q.n), ...set }, label);
    if (r.up) return another(r, { ...set, lock: null, gap: null, ...(r.between ? { between: null } : {}), ...(same && r.at ? { at: null } : {}) }, label);
    const own = Object.entries(r.own || {}), off = own.some(([, v]) => v.ds != null);      // one moved by hand stands where it is put now
    const c = another(r, { ...set, lock: null, gap: null, ...(r.between ? { between: null } : {}), ...(same && r.at ? { at: null } : {}) }, label); if (c.say || !off) return c;
    c.set.own = Object.fromEntries(own.map(([i, v]) => { const { ds, ...x } = v; return [i, x]; }).filter(([, v]) => Object.keys(v).length)); return c;
  }
  function replan(o) {
    const p = (rep.plan = planned(o)); for (const q of p.list) { q.op = placed(o, q); q.doors = q.op.say ? '' : doorsIn(o, q.op); } const may = p.list.filter((q) => !q.op.say); if (!may.some((q) => q.k === rep.k)) rep.k = may[0]?.k || null;
    const q = may.find((x) => x.k === rep.k); tryIt(q ? q.op : null); fields(); strip(); paint();
  }
  // what an arrangement does to the entrances of this opening's row, said on its card before it is picked
  function doorsIn(o, op) {
    const s = st(), b = app.trial(op), was = Object.values(s.wins).filter((q) => q.door && (q.id === o.id || (o.row && q.row === o.row))), id = op.id || op.ops[0].id; if (!was.length) return '';
    const n = Object.values(b.wins).filter((q) => q.door && q.row === id).length, off = was.filter((q) => !b.wins[q.id]?.door).length, less = shrunk(s, b).filter((m) => was.includes(m.o)), by = Math.max(0, ...less.map((m) => m.by));
    return `${n} entrance${n === 1 ? '' : 's'}${off ? `, ${off} would go` : ''}${less.length ? (by === Infinity ? ', too small for a door' : `, doors up to ${fmtIn(by)} smaller`) : ''}`;
  }
  const WAYS = { even: 'Evenly spaced, all clear', near: 'As near to even as fits', middle: 'Centred in the spaces', asked: 'Evenly spaced', narrow: 'Narrower, all clear' };
  function placesStrip(o, O) {
    const p = rep.plan, L = frame(wall()).L, q = p.list.find((x) => x.k === rep.k), i8 = (c) => fmtIn(c * CELL_IN), levels = p.levels.length ? `, through ${p.levels.join(' and ')} too` : '';
    O.innerHTML = `<div class="ev-h ev-rep"><label>From <input id="evFrom" type="text" value="${i8(Math.max(0, rep.from))}"></label><label>to <input id="evTo" type="text" value="${i8(Math.min(L, rep.to))}"></label>${rep.from > 1e-6 || rep.to < L - 1e-6 ? '<button id="evWhole">Whole wall</button>' : ''}
      <span class="ev-num"><button id="evLess" aria-label="One fewer">−</button><input id="evNum" type="text" inputmode="numeric" value="${rep.n}" aria-label="How many"><button id="evMore" aria-label="One more">+</button></span>
      <span class="${rep.n > p.cap ? 'ev-went' : 'mut'}" id="evCap">${rep.n > p.cap ? `Only ${p.cap} this wide fit${p.cap === 1 ? 's' : ''} clear${levels}` : `Up to ${p.cap} fit${p.cap === 1 ? 's' : ''} clear${levels}`}</span>
      <i></i><button id="evUse" class="pill" ${q ? '' : 'disabled'}>Use this</button><button id="evNot">Cancel</button></div>
      <div class="ev-list" role="listbox" aria-label="Places for ${rep.n}">${p.list.map((x) => `<button role="option" data-w="${x.k}" class="wide${x.k === rep.k ? ' try' : ''}${x.op.say ? ' no' : ''}" aria-selected="${x.k === rep.k}" title="${WAYS[x.k]}${x.op.say ? `. ${x.op.say}` : ''}"><span><b>${WAYS[x.k]}</b><em class="${x.clear < x.n ? 'bad' : ''}">${x.clear < x.n ? `${x.clear} of ${x.n} clear, up to ${i8(x.worst)} in the way` : `${x.n} of ${x.n} clear${x.k === 'narrow' ? `, each ${i8(x.width)} wide` : ''}`}</em><em>${x.op.say ? x.op.say : x.step ? (x.step[1] - x.step[0] < 0.02 ? `${i8(x.step[0])} apart` : `${i8(x.step[0])} to ${i8(x.step[1])} apart`) : ''}</em>${x.doors ? `<em class="${/go|small/.test(x.doors) ? 'bad' : ''}">${x.doors}</em>` : ''}</span></button>`).join('') || '<span class="mut">None fits here</span>'}</div>`;
    const len = (id, set) => { const i = $(id); i.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') i.blur(); if (e.key === 'Escape') { i.value = i.defaultValue; i.blur(); } }; i.onchange = () => { set(i.value); replan(cur()); }; };
    len('evFrom', (t) => { const v = parseLength(t)?.inches; if (v != null) extent(v / CELL_IN, rep.to); }); len('evTo', (t) => { const v = parseLength(t)?.inches; if (v != null) extent(rep.from, v / CELL_IN); }); len('evNum', (t) => count(parseInt(t, 10)));
    $('evLess').onclick = () => { count(rep.n - 1); replan(cur()); }; $('evMore').onclick = () => { count(rep.n + 1); replan(cur()); }; if ($('evWhole')) $('evWhole').onclick = () => { [rep.from, rep.to] = rep.all; replan(cur()); };
    $('evUse').onclick = () => useRep(); $('evNot').onclick = () => endRep();
    O.querySelectorAll('[data-w]').forEach((b) => { b.onclick = () => { const x = p.list.find((y) => y.k === b.dataset.w); if (x.op.say) return app.toast(x.op.say); rep.k = x.k; replan(cur()); }; });
  }
  function count(n) { if (!(n >= 1)) return; rep.n = Math.min(200, Math.floor(n)); }
  function extent(a, b) { const L = frame(wall()).L, w = rep.plan.W; a = Math.max(0, Math.min(L, a)); b = Math.max(0, Math.min(L, b)); if (b - a < Math.min(w, L) - 1e-6) return app.toast('Shorter than one opening'); rep.from = a; rep.to = b; }
  function useRep() { const o = cur(), q = rep?.plan.list.find((x) => x.k === rep.k); if (!q || q.op.say) return; rep = null; still = [...rest]; const op = q.op; drop(); take(o, op); }
  // it can't all be kept: what is in the way, and ways out of it, each shown on the building when pointed at
  function fixes(r, L, c) {
    if (r.between) { const w = c.have * 0.95 / r.between; return { say: `No space between the columns is ${fmtIn(c.need * CELL_IN)} wide. The widest is ${fmtIn(c.have * CELL_IN)}.`, by: c.have > 1 ? [{ name: `Make each ${fmtIn(w * CELL_IN)} wide`, set: { width: r6(w), shape: fitShape(r.shape, r.width, w) || null } }] : [] }; }
    const len = L - r.a - r.b, best = rowOptions(r, L).pop(), by = [], w = (len * 0.85) / r.n;
    if (best) by.push({ name: `Keep the width: ${best.n} of them`, set: { n: best.n, lock: null, gap: null } });
    by.push({ name: `Keep ${r.n}: each ${fmtIn(w * CELL_IN)} wide`, set: { width: r6(w), shape: fitShape(r.shape, r.width, w) || null, lock: null, gap: null } });
    return { say: `${r.n} × ${fmtIn(r.width * CELL_IN)} needs ${fmtIn(c.need * CELL_IN)}. The wall has ${fmtIn(c.have * CELL_IN)}.`, by };
  }

  // ---- the fields ----
  const pastBox = () => (up.length && !wall().kind && wall().height == null ? `<label class="ck" title="The wall goes on up beside the floor of ${up[0].name}, and that floor stops at its inner face"><input type="checkbox" id="evRunOn" ${wall().past ? 'checked' : ''}>Wall runs past the floor above</label>` : '');
  const wirePast = () => { if ($('evRunOn')) $('evRunOn').onchange = (e) => { const v = e.target.checked; keep({ t: 'editWall', id: wallId, set: { past: v || null }, carry: false, label: v ? 'The wall runs past the floor' : 'The wall stops under the floor' }); refresh(); }; };
  function fields() {
    const o = cur(), P = $('evP'); if (!o) { P.innerHTML = `<span class="mut">${shape === 'grid' ? 'Drag over the part of the wall that is to be open blocks.' : `Drag on the wall to draw ${shape === 'arch' ? 'an arch' : 'a rectangle'}.`} Start at the floor for a doorway. Click one to change it. Alt: no rounding to the inch.</span>${pastBox()}`; wirePast(); return; }
    if (rep) { P.innerHTML = `<b>${nameOf(o)}, ${fmtIn(rep.plan.W * CELL_IN)} wide</b><span class="mut">Drag the two blue handles to say how far it repeats. Red: what stands in an opening. Green line: clear spaces.</span>`; return; }
    const pat = wholePat(o)[0]?.up, r = rowOf(o), R = radiusOf(o), f = (k, t, v) => `<label>${t}<input data-f="${k}" data-len="ft" type="text" value="${fmtIn(v)}" title="${M(v)}"></label>`;
    P.innerHTML = `<b>${nameOf(o)}</b>${f('width', 'Width', widthIn(o))}${pat ? `${f('tall', 'Height', o.head - o.sill)}${f('z0', 'Pattern from', pat.z0)}${f('z1', 'up to', pat.z1)}` : `${f('sill', 'Sill', o.sill)}${f('head', shaped(o) ? 'Crown' : 'Head', o.head)}`}${o.shape?.k === 'free' ? '' : f('rise', 'Rise', riseOf(o))}${riseOf(o) > 0.01 ? `<span class="mut">spring ${fmtIn(springOf(o))}${R ? ` · radius ${fmtIn(R)}` : ''}</span>` : ''}
      <button id="evSemi" title="Make the rise half the width">Semicircle</button>${r ? `<label class="ck"><input type="checkbox" id="evOnly" ${only ? 'checked' : ''}>Only this one</label>${r.own?.[o.i] ? '<button id="evSame" title="Give up what this one has of its own">Like the others</button>' : ''}<button id="evFreeRow" title="Keep the openings, forget the rule">Let the row go</button>` : ''}${o.sill <= 0.05 && o.fill !== 'none' && !isSolid(o) && !up_ ? (o.door ? `${f('dw', 'Door', (doorIn(o) || o.door).width * CELL_IN)}${f('dh', 'high', (doorIn(o) || o.door).head)}<button id="evSwing" title="Which way it opens">Opens ${o.door.swing === outside() ? 'out' : 'in'}</button><button id="evNoDoor">Take the door out</button>` : '<button id="evDoor" title="Put a door in the middle of this one, with glass around it">Make it an entrance</button>') : ''}${deep || extra(o) ? '' : '<button id="evMore" title="Glass depth, outlines at other depths, corners, posts and rails">Depth, corners, frame…</button>'}<button id="evDel">${pat ? 'Delete the pattern' : r && !only ? 'Delete the row' : 'Delete'}</button>${pastBox()}`; wirePast();
    P.querySelectorAll('[data-f]').forEach((i) => { i.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') i.blur(); if (e.key === 'Escape') { i.value = i.defaultValue; i.blur(); } }; i.onchange = () => { exact(i.dataset.f, i.value); refresh(); }; });
    $('evSemi').onclick = () => { const h = widthIn(o) / 2, H = mostH({ ...o, head: springOf(o) + h, shape: { k: 'arch', rise: h } }), sp = Math.max(o.sill, Math.min(springOf(o), H - h)); if (sp + h > H + 1e-6) return app.toast('The wall is too low for a semicircle this wide'); keep(change(o, { head: r6(sp + h), shape: { k: 'arch', rise: r6(h) } }, 'Made it a semicircle')); refresh(); };
    if (r) { $('evOnly').onchange = (e) => { only = e.target.checked; refresh(); }; $('evFreeRow').onclick = () => { keep(r.up ? { t: 'batch', ops: patOf(o).map((q) => ({ t: 'delRow', id: q.id, keep: true })), label: 'Let a pattern go' } : { t: 'delRow', id: r.id, keep: true }); refresh(); };
      if ($('evSame')) $('evSame').onclick = () => { const own = { ...r.own }; delete own[o.i]; keep({ t: 'setRow', id: r.id, set: { own }, label: 'Made one like the others again' }); refresh(); }; }
    // a door goes in the one that is picked, not in the whole row
    const door = (d, label) => { keep({ t: 'setWin', id: o.id, set: { door: d }, label }); refresh(); };
    if ($('evDoor')) $('evDoor').onclick = () => { const d = { width: r6(Math.min(12, o.width - 2 * FRAME)), head: 96, swing: outside() }; const q = doorIn({ ...o, door: d }); if (q) d.head = r6(q.head); if (!q) return app.toast('Too small for a door'); door(d, 'Made an entrance'); };
    if ($('evSwing')) $('evSwing').onclick = () => door({ ...o.door, swing: -o.door.swing }, 'Turned a door');
    if ($('evNoDoor')) $('evNoDoor').onclick = () => door(null, 'Took a door out');
    if ($('evMore')) $('evMore').onclick = () => { deep = true; refresh(); };
    $('evDel').onclick = () => { const op = pat ? { t: 'batch', ops: patOf(o).map((q) => ({ t: 'delRow', id: q.id })), label: 'Took a pattern out' } : r && !only ? { t: 'delRow', id: r.id } : { t: 'delWin', id: o.id }; app.select(null, true); keep(op); refresh(); };
  }
  const look = () => { const F = frame(wall()), R = zoom?.room, m = F.at(R ? (R[0] + R[1]) / 2 : F.L / 2); app.face(R ? R.map((s) => F.at(s).p) : centerline(wall()), m.n.map((v) => (flip ? -v : v)), reachH() / 12, rooms().length > 0); };
  let shown = null;
  function refresh() {
    if (!wall()) return close(); up = app.above(); const o = cur(); if (rep && !o) rep = null; const n = floors(); if (flip == null) flip = outside() < 0; if (n !== shown) { shown = n; look(); app.floorsChanged(); }
    const F = $('evUp'); F.parentElement.hidden = !up.length; F.innerHTML = Array.from({ length: up.length + 1 }, (_, i) => `<option value="${i}" ${i === n ? 'selected' : ''}>${i ? `up to ${up[i - 1].name}` : 'this level only'}</option>`).join('');
    if (o && !outs.pen) { shape = o.shape ? (o.shape.k === 'free' ? 'free' : 'arch') : ['free', 'grid'].includes(shape) ? (rowOf(o)?.up && shape === 'grid' ? 'grid' : 'rect') : shape; fill = kindOf_(o); } else only = false;
    const own = wallHs(st(), wall()), H = builtH(st(), wall()); $('evT').textContent = `Elevation · ${fmtIn(frame(wall()).L * CELL_IN)} wall${own > H + 0.05 ? `, ${fmtIn(H)} high under the slab (typed ${fmtIn(own)})` : ''}`;
    box.querySelectorAll('[data-sh]').forEach((b) => b.classList.toggle('on', b.dataset.sh === shape)); box.querySelectorAll('[data-fi]').forEach((b) => b.classList.toggle('on', b.dataset.fi === fill));
    fields(); strip(); flatNote(); const q = $('evS'), h = rep || !(outs.pen || o && (deep || extra(o))) ? '' : outs.html(o); q.hidden = !h; q.innerHTML = h; outs.wire(q); if (h && o && isSolid(o) && app.paints) q.append(wearing(o)); const room = JSON.stringify(full?.inset()); paint(); full?.sync(); if (full && JSON.stringify(full.inset()) !== room) paint();      // the tray grew or shrank: the wall is fitted over it at once, not at the next touch
  }
  box.querySelectorAll('[data-sh]').forEach((b) => (b.onclick = () => { put = null; shape = b.dataset.sh; if (shape === 'free') { app.select(null, true); outs.start(); return refresh(); } outs.stop(); const o = cur(); if (o && (o.shape?.k === 'free' || !!o.shape !== (shape === 'arch'))) keep(change(o, { shape: shape === 'arch' ? { k: 'arch', rise: r6(Math.min(widthIn(o) / 2, o.head - o.sill)) } : null }, shape === 'arch' ? 'Made it an arch' : 'Made it a rectangle')); refresh(); }));
  box.querySelectorAll('[data-fi]').forEach((b) => (b.onclick = () => {
    put = null; const o = cur(), was = o && kindOf_(o), k = (fill = b.dataset.fi); if (!o && shape === 'grid') shape = 'rect'; if (!o || was === k) return refresh(); const v = { s: o.s, width: o.width, sill: o.sill, head: o.head }, clear = { deep: null, frame: null, door: null, into: null, make: null };
    keep(change(o, k === 'pattern' ? { ...(isSolid(o) ? { ...clear, side: null, outs: null, look: null } : {}), ...nextPanel(app.ui) } : solid_() ? { ...clear, ...(k === 'shelf' && o.head - o.sill > 4 ? { sill: r6(o.head - RULES.wallShelf.thick), shape: null } : {}), ...solidOn({ ...v, id: o.id }) } : { fill: k === 'none' ? 'none' : null, ...(was === 'pattern' ? { make: null } : {}), ...(isSolid(o) ? { side: null, outs: null, into: null, look: null } : {}) }, solid_() || k === 'pattern' ? `Made it a ${nameIt(k)}` : k === 'none' ? (was === 'pattern' ? 'Took the panel out' : 'Took the glass out') : 'Put glass in')); refresh();
  }));
  $('evSide').onclick = () => { flip = !flip; zoom = null; look(); refresh(); full?.zoomed?.(); }; $('evX').onclick = () => close(); $('evBig').onclick = () => { big = !big; box.classList.toggle('big', big); $('evBig').textContent = big ? 'Smaller' : 'Larger'; paint(); };
  $('evUp').onchange = (e) => { asked = +e.target.value; refresh(); if (floors() > asked) app.toast('An opening here reaches higher, so its levels stay in view'); };
  // Escape: first what is being dragged or tried, then the selection, then the view. Nothing half done stays.
  const keys = (e) => {
    if (!drag && !rep && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName) && !document.querySelector('#ifcDlg') && outs.key(e)) { e.stopImmediatePropagation(); e.preventDefault(); return; }
    if (e.key !== 'Escape' && e.key !== 'Enter' || /INPUT|SELECT/.test(document.activeElement?.tagName) && document.activeElement.closest('#elev, #studio') || document.querySelector('#ifcDlg')) return;
    if (rep) { e.stopImmediatePropagation(); e.preventDefault(); if (e.key === 'Enter') useRep(); else endRep(); return; }
    if (e.key === 'Enter') { const n = scroll, u = cur(); if (n == null || !u) return; e.stopImmediatePropagation(); e.preventDefault(); scroll = null; if (n !== nOf(u) || !even(u)) pick(u, n); else { drop(); refresh(); } return; }      // keeps what the wheel shows
    e.stopImmediatePropagation(); e.preventDefault(); clearTimeout(settle); scroll = null;
    if (put) { put = null; cv.style.cursor = 'crosshair'; drop(); refresh(); } else if (drag || trying) { drag = null; still = rest; drop(); refresh(); } else if (cur() || held()) { app.select(null); refresh(); } else close();
  };
  window.addEventListener('keydown', keys, true); const ro = new ResizeObserver(() => paint()); ro.observe(cv.parentElement);
  // what a knob in the Studio's tray turns: the same edits as the handles and the fields, tried while it turns and kept when it is let go
  function edit(key, v) {
    const o = cur(), h = held(); if (h?.up) return key === 'head' && v > app.headMost(st().doors[h.id]) + 0.05 ? { say: 'is higher than its wall' } : app.openOp(h.id, key, v) || { say: 'does not fit on this wall' }; if (!o) return null; const r = rowOf(o), c = o.s + o.width / 2, H = mostH();
    if (key === 'n') return many(o, v); if (key === 'm') return stacked(o, v); if (key === 'tall') { const P = wholePat(o); return P.length ? repattern(P, { h: v }, 'Turned how high the holes are') : null; }
    if (key === 'width' && wholePat(o).length) return change(o, { width: r6(v / CELL_IN) }, 'Turned a width');
    if (key === 'width') { const w = r6(v / CELL_IN), sh = fitShape(o.shape, o.width, w); return change(o, { width: w, ...(sh ? { shape: sh } : {}), ...(r && !only ? {} : { s: r6(c - w / 2) }) }, 'Turned a width'); }
    if (key === 'head') return v > H + 1e-6 ? { say: 'higher than the wall' } : v - riseOf(o) < o.sill + (o.shape ? 0 : least(o)) ? { say: 'lower than its sill' } : change(o, { head: r6(v) }, 'Turned a height');
    if (key === 'sill') return v > springOf(o) - (o.shape ? 0 : least(o)) ? { say: 'higher than its head' } : change(o, { sill: r6(v) }, 'Turned a sill');
    if (key === 'depth') { if (!isSolid(o)) return null; const e = outer(o), under = Math.max(0, ...o.outs.filter((q) => q !== e).map((q) => q.d)); return v <= under ? { say: 'less than the outline before it' } : change(o, { outs: o.outs.map((q) => (q === e ? { ...q, d: r6(v) } : q)) }, 'Turned a depth'); }
    if (key === 'rise') return o.head - v < o.sill ? { say: 'more than the opening is high' } : change(o, { shape: v > 0.01 ? { k: 'arch', rise: r6(v) } : null }, 'Turned a rise');
    return null;
  }
  const clash = (s, id) => { const l = opens(s), T = tees(s), o = s.wins[id], c = { opens: 0, walls: 0, top: 0 }; for (const q of l.filter((x) => x.id === id || (o?.row && !only && x.row === o.row))) { const k = inWay(q, l, T); c.opens += k.opens; c.walls += k.walls; c.top += k.top; c.slab ||= k.slab; c.gap ||= k.gap; } return c; };
  // a piece that was kept, put on this wall: where there is room for it, in the room one looks at, and narrower when it has to be
  function lay(P, also = []) {      // also: steps that go with it, such as the one that keeps it in this drawing
    const w = wall(), side = flip ? -1 : 1, R = rooms(), here = zoom?.room ? [zoom.room] : R.length ? R.map((r) => [r.from, r.to]) : [[0, frame(w).L]], spans = here.map(([a, b]) => [(a + (R.length ? 0.25 : 0)) * CELL_IN, (b - (R.length ? 0.25 : 0)) * CELL_IN]), top = builtH(st(), w); if (w.bulge || !(frame(w).L > 0)) return app.toast('It goes on a straight wall');
    const q = { wall: wallId, side, spans, top }, f = roomFor(st(), P, q), have = f ? f[1] - f[0] : 0; if (have < P.w * SHORT) return app.toast(f ? `No room for it here: the widest free place is ${fmtIn(have)}, and it is ${fmtIn(P.w)}` : 'No room for it on this wall');
    const W = Math.min(P.w, have), ids = P.parts.map(() => rid('n')), ops = layPiece(st(), P, { ...q, at: Math.round((f[0] + (have - W) / 2) * 4) / 4, w: W }, (i) => ids[i]); if (!keep({ t: 'batch', ops: [...ops, ...also], label: `Put ${P.name || 'a piece'} on a wall` })) return false; app.select(ids[0]); refresh(); if (W < P.w - 0.5) app.toast(`Made ${fmtIn(W)} wide to fit. It was ${fmtIn(P.w)}`); return true;
  }
  const knobs = {
    get piece() { return takePiece(st(), cur()); }, lay,
    drop: () => { drop(); refresh(); },
    get o() { return cur(); }, get n() { return cur() ? nOf(cur()) : 0; }, get m() { return rowOf(cur())?.up?.m || 1; }, get pattern() { return wholePat(cur()).length > 0; }, get least() { return LEAST; }, get fine() { return isSolid(cur()) ? FINE : 0; }, get pitch() { const U = rowOf(cur())?.up; return U ? (U.z1 - U.z0) / U.m - 0.25 : 96; }, get max() { return mostH(); }, get row() { return !!(cur() && rowOf(cur())); }, get wide() { return frame(wall()).L * CELL_IN; }, get any() { return Object.values(st().wins).some((o) => o.wall === wallId); }, get up() { return reachH(); }, get turned() { return !!flip; }, get depth() { const o = cur(); return o && isSolid(o) ? outer(o).d : null; }, get only() { return only; }, set only(v) { only = v; refresh(); },
    edit, try: (k, v) => tryIt(edit(k, v)), keep(k, v) { const op = edit(k, v); if (op && !op.say) k === 'n' || k === 'm' ? (stacked.id = null, take(cur(), op)) : keep(op); else drop(); refresh(); },
    // what is wrong at this value that is not wrong now
    bad(k, v) { const op = edit(k, v); if (!op) return false; const no = op.say || why(op); if (no) return no; if (!cur()) return false; const a = clash(st(), cur().id), t = app.trial(op), id = t.wins[cur().id] ? cur().id : Object.values(t.wins).find((q) => q.row === (op.id || op.ops?.[0]?.id))?.id, b = id ? clash(t, id) : { opens: 1 }; return b.opens > a.opens || b.walls > a.walls || b.top > a.top || (b.slab && !a.slab) || (b.gap && !a.gap) ? `runs into ${told(b)}` : false; },
    // the opening as it is being dragged or turned, before it is kept
    get live() { const o = cur(), T = o && trial?.wins; const id = trying?.id ?? trying?.ops?.[0]?.id; return T ? T[o.id] || Object.values(T).find((q) => q.row && (q.row === o.row || q.row === id)) || null : null; },
    get liveN() { const q = this.live; return q?.row ? Object.values(trial.wins).filter((x) => x.row === q.row).length : 1; }, get pulling() { return !!drag; }, tight,
    now: () => (cur() ? told(clash(st(), cur().id)) : ''),
    // what is being put in, or the door or lift that is held
    get put() { return put; }, set put(k) { put = k; rep = null; outs.stop(); drop(); if (app.sel()) app.select(null); refresh(); }, get held() { return held(); },
    // the door that is picked, if it is one that swings: the shapes are for its top then
    get door() { const d = st().doors[app.sel()]; return d && d.wall === wallId && !d.up ? d : null; },
    kind(k) { put = null; const dr = this.door; if (dr && k !== 'free') { const h = widthIn(dr) / 2, op = doorTopOp(dr, { rect: 0, seg: h / 3, tall: h * 1.6 }[k] ?? null); if (op.say) app.toast(op.say); else keep(op); return refresh(); } if (k === 'free') return box.querySelector('[data-sh=free]').click(); outs.stop(); if (k === 'grid') { shape = 'grid'; fill = 'none'; if (cur()) app.select(null, true); return refresh(); } const o = cur(), h = o && widthIn(o) / 2; if (!o) { shape = k === 'rect' ? 'rect' : 'arch'; return refresh(); } const room = o.head - o.sill, rise = { rect: 0, seg: h / 3, semi: h, tall: h * 1.6 }[k]; if (rise > room) return app.toast('The opening is too low for that shape'); keep(change(o, { shape: rise ? { k: 'arch', rise: r6(rise) } : null }, 'Changed the shape')); refresh(); },
    get shape() { return shape; }, get pen() { return outs.pen; }, get fill() { return fill; }, out: () => $('evDel').click(), fillWith: (k) => box.querySelector(`[data-fi=${k}]`).click(), busy: () => !!(drag || trying || rep || scroll != null || put || cur() || held()),
    box: () => { const o = cur(); if (!o) return null; const a = X(o.s), b = X(o.s + o.width); return { x: Math.min(a, b), y: Z(o.head), w: Math.abs(a - b), h: Z(o.sill) - Z(o.head) }; },
  };
  function close() { drop(); window.removeEventListener('keydown', keys, true); ro.disconnect(); clearTimeout(settle); box.remove(); app.closed(); }
  if (sel) app.select(sel); refresh();
  return { onPaper, stands: () => byWall()?.ids || [], edges: () => seen(), at: (u, z) => { const r = cv.getBoundingClientRect(); return [r.left + X(u / CELL_IN), r.top + Z(z)]; }, refresh: () => { if (!drag && !trying) refresh(); }, close, wallId, floors: () => floors(), knobs, paint, look, rooms, showRoom, roomNow, nearer, get zoomed() { return zoom ? V.k / V.one : 1; }, sight: () => { const F = frame(wall()), R = zoom?.room || [0, F.L], h = (wallT(wall()) / 2) * (flip ? -1 : 1); return [R[0], (R[0] + R[1]) / 2, R[1]].map((s) => { const q = F.at(s); return { p: [q.p[0] + q.n[0] * h, q.p[1] + q.n[1] * h], n: q.n.map((v) => (flip ? -v : v)) }; }); } };
}
