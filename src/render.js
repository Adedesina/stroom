// Canvas drawing of the plan, lenses, bands and previews.
import { pointAt } from './walls.js';
import { drawSite, drawAttribution } from './siterender.js';
export const midOf = (wg) => pointAt(wg.P, 0.5);

// Monochrome (Stroom design, 2026-12-17): rooms are near-white greys, walls ink. Colour only means something:
// amber = sun, red = breaks a rule, green = clear. Selection is shown with a soft ink halo, not a colour.
const TINT = { Bath: '#f1f1ef', 'Half bath': '#f1f1ef', Hall: '#efeeeb', Closet: '#e9e8e4' };
const tintFor = (tag) => TINT[tag] || '#f8f7f5';
const RED = '#d24a3a', AMBER = '#e0a23a', GREEN = '#2f8a5b', INK = '#111211', MUT = '#8a8b86', HALO = 'rgba(17,18,17,0.16)';
const SANS = '"Helvetica Neue", Helvetica, Arial, sans-serif', MONO = 'ui-monospace, "SF Mono", Menlo, monospace';

export function draw(cv, view, s, A, ui) {
  const g = cv.getContext('2d'), dpr = window.devicePixelRatio || 1;
  const Wpx = cv.clientWidth, Hpx = cv.clientHeight;
  if (cv.width !== Wpx * dpr || cv.height !== Hpx * dpr) { cv.width = Wpx * dpr; cv.height = Hpx * dpr; }
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, Wpx, Hpx);
  const S = view.scale, X = (x) => view.ox + x * S, Y = (y) => view.oy + y * S;
  const W = A.W, H = A.H;
  const isSel = (id) => (ui.selSet ? ui.selSet.has(id) : ui.sel === id), many = ui.selSet && ui.selSet.size > 1;
  const Xg = (i) => X(i + (A.ox || 0)), Yg = (j) => Y(j + (A.oy || 0));      // grid cell -> screen (the grid starts at ox, oy)
  const rect = (R) => [X(R.x), Y(R.y), R.w * S, R.h * S];

  // the site (a reference compartment): roads, sidewalks, parcels, neighbours, the lot line
  if (ui.siteGeo) drawSite(g, ui.siteGeo, X, Y, S, ui);

  // neighbour ghost
  const nb = s.shell.neighbor;
  if (nb) {
    g.save(); g.setLineDash([4, 4]); g.strokeStyle = '#b9b8b2'; g.lineWidth = 1;
    g.strokeRect(X(W), Y(0), 18 * S, H * S);
    g.fillStyle = 'rgba(17,18,17,0.04)'; g.fillRect(X(W), Y(nb.wet.y0), 10 * S, (nb.wet.y1 - nb.wet.y0) * S);
    g.strokeRect(X(W), Y(nb.wet.y0), 10 * S, (nb.wet.y1 - nb.wet.y0) * S);
    g.restore();
    label(g, nb.name.toUpperCase(), X(W + 9), Y(4), 9, MUT, 400, MONO);
    label(g, 'THEIR BATH', X(W + 5), Y((nb.wet.y0 + nb.wet.y1) / 2), 9, MUT, 400, MONO);
  }

  // rooms
  for (const rm of A.rooms) {
    g.fillStyle = tintFor(rm.tag);
    fillCells(g, rm.cells, W, Xg, Yg, S);
  }

  // tracing paper (levels): the level below, faint, so walls can be lined up with it; and the edge of the slab this
  // level stands on (it covers this level's walls and the ones below, out to their outside faces)
  if (ui.under) {
    const rp = (rings) => { g.beginPath(); for (const r of rings) { r.forEach(([x, y], i) => (i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y)))); g.closePath(); } };
    g.save(); rp(ui.under.rings); g.fillStyle = 'rgba(17,18,17,0.13)'; g.fill('evenodd'); g.restore();
  }
  if (ui.slab && ui.slab.length) {
    g.save(); g.beginPath(); for (const r of ui.slab) { r.forEach(([x, y], i) => (i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y)))); g.closePath(); }
    g.strokeStyle = MUT; g.lineWidth = 1; g.setLineDash([7, 3, 1.5, 3]); g.stroke(); g.restore();
  }

  // daylight lens
  if (ui.lens.daylight) {
    for (let c = 0; c < W * H; c++) {
      if (A.open && A.roomOf[c] < 0) continue;     // outside the building
      const d = A.day[c];
      g.fillStyle = d === Infinity ? 'rgba(17,18,17,0.42)' : heat(d);
      g.fillRect(Xg(c % W), Yg((c / W) | 0), S + 0.5, S + 0.5);
    }
  }

  // sun lens: direct sun on the floor at the chosen moment
  if (ui.lens.sun && A.sunCells) {
    g.fillStyle = 'rgba(224,162,58,0.55)';
    for (let c = 0; c < W * H; c++) if (A.sunCells[c]) g.fillRect(Xg(c % W), Yg((c / W) | 0), S + 0.5, S + 0.5);
  }

  // grid
  g.lineWidth = 1;
  if (!A.open) {
    for (let x = 0; x <= W; x += 2) { g.strokeStyle = x % 20 === 0 ? 'rgba(0,0,0,0.07)' : 'rgba(0,0,0,0.03)'; line(g, X(x), Y(0), X(x), Y(H)); }
    for (let y = 0; y <= H; y += 2) { g.strokeStyle = y % 20 === 0 ? 'rgba(0,0,0,0.07)' : 'rgba(0,0,0,0.03)'; line(g, X(0), Y(y), X(W), Y(y)); }
  } else if (S >= 2.5) {     // on a real site the grid runs everywhere you can draw: 1 ft lines, 10 ft stronger
    const x0 = Math.floor(-view.ox / S / 2) * 2, x1 = Math.ceil((Wpx - view.ox) / S), y0 = Math.floor(-view.oy / S / 2) * 2, y1 = Math.ceil((Hpx - view.oy) / S);
    for (let x = x0; x <= x1; x += 2) { g.strokeStyle = x % 20 === 0 ? 'rgba(0,0,0,0.06)' : 'rgba(0,0,0,0.025)'; line(g, X(x), 0, X(x), Hpx); }
    for (let y = y0; y <= y1; y += 2) { g.strokeStyle = y % 20 === 0 ? 'rgba(0,0,0,0.06)' : 'rgba(0,0,0,0.025)'; line(g, 0, Y(y), Wpx, Y(y)); }
  }

  // walk lens
  if (ui.lens.walk && A.nav4) {
    g.fillStyle = 'rgba(17,18,17,0.07)';
    for (let c = 0; c < W * H; c++) if (A.nav4.cover[c]) g.fillRect(Xg(c % W), Yg((c / W) | 0), S + 0.5, S + 0.5);
    g.fillStyle = 'rgba(210,74,58,0.5)';
    for (let c = 0; c < W * H; c++) if (A.pinch[c]) g.fillRect(Xg(c % W), Yg((c / W) | 0), S + 0.5, S + 0.5);
    if (A.bathPath) {
      const k = A.nav4.k / 2;
      g.save(); g.strokeStyle = INK; g.lineWidth = 1.5; g.setLineDash([6, 5]); g.beginPath();
      A.bathPath.forEach((p, i) => (i ? g.lineTo : g.moveTo).call(g, X(p.i + k), Y(p.j + k)));
      g.stroke(); g.restore();
    }
  }
  if (ui.lens.access && A.navWC) {
    g.fillStyle = 'rgba(17,18,17,0.07)';
    for (let c = 0; c < W * H; c++) if (A.navWC.cover[c]) g.fillRect(Xg(c % W), Yg((c / W) | 0), S + 0.5, S + 0.5);
    for (const rm of A.rooms) if (rm.turn && rm.turnAt) {
      g.strokeStyle = INK; g.lineWidth = 1; g.beginPath(); g.arc(X(rm.turnAt.x), Y(rm.turnAt.y), rm.turnAt.r * S, 0, Math.PI * 2); g.stroke();
    }
  }

  // clearance zones
  if (ui.lens.clear) {
    for (const p of A.furn) for (const z of p.zones) {
      if (z.hard) { g.fillStyle = z.state === 'hard' ? 'rgba(210,74,58,0.32)' : 'rgba(47,138,91,0.10)'; g.fillRect(...rect(z.hard)); }
      if (z.soft && z.state === 'soft') { g.fillStyle = 'rgba(224,162,58,0.28)'; g.fillRect(...rect(z.soft)); }
    }
  }

  // door swings
  for (const d of A.doors) if (d.valid && !s.doors[d.id]?.hide) { g.fillStyle = 'rgba(0,0,0,0.025)'; poly(g, d.swingPoly, X, Y); g.fill(); }

  // furniture
  for (const p of A.furn) if (!p.f.hide) drawFurn(g, p, X, Y, S, isSel(p.f.id), A.checks.some((c) => c.furn === p.f.id && c.level === 'hard' && c.rule === 'overlap'));

  // sleepers: face and the way they look when sitting up
  if (ui.lens.sun || A.furn.some((p) => p.face && ui.sel === p.f.id)) for (const p of A.furn) {
    if (!p.face || (!ui.lens.sun && ui.sel !== p.f.id)) continue;
    const st = A.sunNow?.beds.find((b) => b.id === p.f.id);
    const fx = X(p.face.x), fy = Y(p.face.y), L = Math.max(18, S * 5);
    if (st?.lit && A.sunNow) { g.save(); g.strokeStyle = AMBER; g.lineWidth = 2; g.setLineDash([5, 4]); const d = (st.d / 0.5) * S; line(g, fx, fy, fx + A.sunNow.dx * d, fy + A.sunNow.dy * d); g.restore(); }
    g.strokeStyle = INK; g.fillStyle = INK; g.lineWidth = 1.5; arrow(g, fx, fy, fx + p.face.gx * L, fy + p.face.gy * L);
    g.fillStyle = st?.eyes ? RED : st?.lit ? AMBER : '#fff'; g.strokeStyle = INK; g.lineWidth = 1;
    g.beginPath(); g.arc(fx, fy, Math.max(4, S * 0.9), 0, Math.PI * 2); g.fill(); g.stroke();
  }

  // walls: the solved geometry from walls.js, never strokes. Joined walls are one poché with no line between them;
  // a wall with a join turned off is filled on its own with its outline kept, so the seam stays visible.
  const geo = A.geo;
  const ringPath = (rings) => { g.beginPath(); for (const r of rings) { r.forEach(([x, y], i) => (i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y)))); g.closePath(); } };
  const selG = !many && ui.sel && geo.walls.get(ui.sel);
  for (const wg of geo.walls.values()) if (isSel(wg.id)) { ringPath(wg.rings.length ? wg.rings : []); g.strokeStyle = HALO; g.lineWidth = 10; g.lineJoin = 'round'; g.stroke(); g.lineJoin = 'miter'; if (!wg.rings.length || s.walls[wg.id]?.kind) { g.lineCap = 'round'; g.beginPath(); wg.P.forEach(([x, y], i) => (i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y)))); g.stroke(); g.lineCap = 'butt'; } }
  g.fillStyle = INK; ringPath(geo.plan); g.fill('evenodd');
  for (const a of geo.apart) { ringPath(a.rings); g.fillStyle = INK; g.fill('evenodd'); g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 1; g.stroke(); }
  // windows: two glazing lines along each pane (following a curved wall, or straight panes)
  for (const wg of geo.walls.values()) for (const o of wg.openings) if (o.kind === 'window' && o.panes) {
    g.strokeStyle = INK; g.lineWidth = 1; const k = wg.t * 0.22;
    for (const pn of o.panes) for (const side of [-1, 1]) { g.beginPath(); offsetLine(pn, k * side).forEach(([x, y], i) => (i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y)))); g.stroke(); }
    if (o.panes.length > 1) for (let i = 1; i < o.panes.length; i++) { const q = o.panes[i][0], d = norm2(o.panes[i][1], o.panes[i - 1][0]); line(g, X(q[0] - d[1] * wg.t / 2), Y(q[1] + d[0] * wg.t / 2), X(q[0] + d[1] * wg.t / 2), Y(q[1] - d[0] * wg.t / 2)); }
  }
  for (const wn of A.wins || []) if (!wn.valid) { g.strokeStyle = RED; g.lineWidth = 2; g.beginPath(); wn.P.forEach(([x, y], i) => (i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y)))); g.stroke(); }
  // curtain walls: a mullion square across the wall at every division; glass partitions: a thin frame line at each end
  for (const wn of A.wins || []) if (wn.mullions) { g.fillStyle = INK; const m = Math.max(2, (wn.mullW || 0.33) * S); for (const q of wn.mullions) g.fillRect(X(q[0]) - m / 2, Y(q[1]) - m / 2, m, m); }
  for (const wn of A.wins || []) if (isSel(wn.id) && !wn.virtual) { g.strokeStyle = HALO; g.lineWidth = 10; g.lineCap = 'round'; g.beginPath(); wn.P.forEach(([x, y], i) => (i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y)))); g.stroke(); g.lineCap = 'butt'; }
  const en = A.entry;
  for (const d of A.doors) if (!s.doors[d.id]?.hide) drawDoor(g, d, X, Y, S, isSel(d.id), s.doors[d.id]?.glass);
  // entry: the shell's entry, or on a real site the first door to the outside
  if (en && !A.open) {
    const ex = en.v ? X(en.c) : X((en.lo + en.hi) / 2), ey = en.v ? Y((en.lo + en.hi) / 2) : Y(en.c);
    g.fillStyle = INK; g.beginPath(); g.moveTo(ex, ey + 8); g.lineTo(ex - 6, ey + 18); g.lineTo(ex + 6, ey + 18); g.closePath(); g.fill();
    label(g, 'ENTRY', ex, ey + 30, 9, MUT, 400, MONO);
  } else if (en && A.entryMark) label(g, 'ENTRY', X(A.entryMark.x), Y(A.entryMark.y), 9, MUT, 400, MONO);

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
  if (ui.lens.sight) for (const r of A.rays) {
    g.save(); g.strokeStyle = r.seen ? RED : 'rgba(0,0,0,0.18)'; g.lineWidth = r.seen ? 2 : 1; g.setLineDash(r.seen ? [] : [3, 4]);
    line(g, X(r.x1), Y(r.y1), X(r.x2), Y(r.y2)); g.restore();
  }

  // room labels
  for (const rm of A.rooms) {
    if (rm.area < 6) continue;
    label(g, rm.name, X(rm.label.x), Y(rm.label.y) - 7, 13, INK, 500);
    label(g, `${Math.round(rm.area)} SF`, X(rm.label.x), Y(rm.label.y) + 9, 10, MUT, 400, MONO);
  }

  // issue markers
  for (const c of A.checks) {
    if (c.tag === 'access' && !ui.lens.access) continue;
    const cx = X(c.at.x), cy = Y(c.at.y), hot = ui.flash === c.key;
    g.fillStyle = c.level === 'hard' ? RED : AMBER; g.beginPath(); g.arc(cx, cy, hot ? 9 : 6, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fff'; g.font = `500 10px ${SANS}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('!', cx, cy + 0.5);
  }

  // feasible band
  if (ui.band) {
    const b = ui.band, h = Math.max(6, S * 0.9);
    for (const c of b.cells) {
      g.fillStyle = c.cls === 'red' ? RED : c.cls === 'amber' ? AMBER : GREEN; g.globalAlpha = 0.85;
      if (b.v) g.fillRect(X(c.pos - 0.5), Y(b.mid) - h / 2, S, h); else g.fillRect(X(b.mid) - h / 2, Y(c.pos - 0.5), h, S);
    }
    g.globalAlpha = 1;
  }

  // the selected wall's handles: ends (filled = joined, ring = join off) and the middle (drag to curve it)
  if (selG && !selG.shell) {
    const P = selG.P, ends = [P[0], P[P.length - 1]], mid = midOf(selG);
    ends.forEach((q, e) => { g.beginPath(); g.arc(X(q[0]), Y(q[1]), 5, 0, Math.PI * 2); g.fillStyle = selG.off[e] ? '#fff' : INK; g.fill(); g.strokeStyle = INK; g.lineWidth = 1.5; g.stroke(); });
    g.save(); g.translate(X(mid[0]), Y(mid[1])); g.rotate(Math.PI / 4); g.fillStyle = '#fff'; g.strokeStyle = INK; g.lineWidth = 1.5; g.fillRect(-4, -4, 8, 8); g.strokeRect(-4, -4, 8, 8); g.restore();
  }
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
    const x = X(ui.numAt[0]) + 16, y = Y(ui.numAt[1]) + 18, t = (ui.numPrompt || 'Length') + ' ' + ui.numeric + '▏';
    g.font = `400 11px ${MONO}`; const w = g.measureText(t).width + 14;
    g.fillStyle = '#fff'; g.strokeStyle = INK; g.lineWidth = 1; g.beginPath(); g.roundRect(x, y - 10, w, 20, 5); g.fill(); g.stroke();
    g.textAlign = 'left'; g.fillStyle = INK; g.textBaseline = 'middle'; g.fillText(t, x + 7, y); g.textAlign = 'center';
  }
  // the selection box: solid = window (only what is wholly inside), dashed = crossing (anything it touches)
  if (ui.box) {
    const b = ui.box, x0 = X(Math.min(b.x0, b.x1)), y0 = Y(Math.min(b.y0, b.y1)), w = Math.abs(b.x1 - b.x0) * S, h = Math.abs(b.y1 - b.y0) * S;
    g.save(); g.fillStyle = 'rgba(17,18,17,0.05)'; g.fillRect(x0, y0, w, h); g.strokeStyle = INK; g.lineWidth = 1; if (b.crossing) g.setLineDash([5, 4]); g.strokeRect(x0, y0, w, h); g.restore();
  }

  // live dimensions while an opening is moved: jamb to the face of the nearest wall each side
  if (ui.dims) for (const dm of ui.dims) dimLine(g, dm.a, dm.b, dm.n, dm.text, X, Y);
  // round-a-corner handles on the selected wall's corners (a small quarter circle inside the corner)
  if (ui.rounds) for (const r of ui.rounds) {
    const x = X(r.at[0]), y = Y(r.at[1]); g.fillStyle = '#fff'; g.strokeStyle = INK; g.lineWidth = 1.5;
    g.beginPath(); g.arc(x, y, 5.5, 0, Math.PI * 2); g.fill(); g.stroke();
    const ang = Math.atan2(r.d[1], r.d[0]); g.lineWidth = 1.2; g.beginPath(); g.arc(x - r.d[0] * 5, y - r.d[1] * 5, 6, ang - 0.75, ang + 0.75); g.stroke();   // a rounded corner, in little
  }
  // equal spacing (furniture being moved): a dimension on each equal gap
  if (ui.spacing) for (const sp of ui.spacing) dimLine(g, sp.a, sp.b, sp.n, sp.text, X, Y);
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
  if (ui.chain) { const x = X(ui.chain[0]), y = Y(ui.chain[1]); g.fillStyle = INK; g.beginPath(); g.arc(x, y, 3.5, 0, Math.PI * 2); g.fill(); }
  if (ui.hover) {
    const x = X(ui.hover.x) + 14, y = Y(ui.hover.y) - 14; g.font = `400 10px ${MONO}`; g.letterSpacing = '0.08em';
    const w = g.measureText(ui.hover.text.toUpperCase()).width + 12; g.letterSpacing = '0px';
    g.fillStyle = INK; g.beginPath(); g.roundRect(x, y - 9, w, 18, 5); g.fill();
    g.textAlign = 'left'; label(g, ui.hover.text.toUpperCase(), x + w / 2, y, 10, '#fff', 400, MONO);
  }

  if (ui.siteData) drawAttribution(g, ui.siteData, ui.attrAt || [Wpx - 14, Hpx - 64]);

  // drawing preview
  if (ui.draft) {
    g.save(); g.strokeStyle = INK; g.lineWidth = Math.max(2.5, S * 0.75); g.setLineDash([8, 6]);
    line(g, X(ui.draft.x1), Y(ui.draft.y1), X(ui.draft.x2), Y(ui.draft.y2)); g.restore();
  }
  if (ui.deleting) { label(g, 'Release to delete', X(W / 2), Y(-2), 13, RED, 500); }
}

function drawDoor(g, d, X, Y, S, sel, glass) {
  const h = d.hingeP, tip = d.tip;
  if (sel) { g.save(); g.fillStyle = 'rgba(17,18,17,0.07)'; g.beginPath(); g.moveTo(X(h[0]), Y(h[1])); d.arc.forEach(([x, y]) => g.lineTo(X(x), Y(y))); g.closePath(); g.fill(); g.restore(); g.strokeStyle = HALO; g.lineWidth = 8; g.lineCap = 'round'; line(g, X(h[0]), Y(h[1]), X(tip[0]), Y(tip[1])); g.lineCap = 'butt'; }
  g.strokeStyle = !d.valid ? RED : INK; g.lineWidth = glass ? 1 : 1.5;
  if (glass) { const dx = tip[0] - h[0], dy = tip[1] - h[1], L = Math.hypot(dx, dy) || 1, o = 1.2 / S; for (const k of [-o, o]) line(g, X(h[0] - dy / L * k), Y(h[1] + dx / L * k), X(tip[0] - dy / L * k), Y(tip[1] + dx / L * k)); }
  else line(g, X(h[0]), Y(h[1]), X(tip[0]), Y(tip[1]));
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
function dimLine(g, a, b, nrm, text, X, Y) {
  const off = 16, ax = X(a[0]) + nrm[0] * off, ay = Y(a[1]) + nrm[1] * off, bx = X(b[0]) + nrm[0] * off, by = Y(b[1]) + nrm[1] * off;
  g.save(); g.strokeStyle = INK; g.lineWidth = 1;
  line(g, ax, ay, bx, by);
  for (const [x, y] of [[ax, ay], [bx, by]]) line(g, x - nrm[0] * 5 - nrm[1] * 3, y - nrm[1] * 5 + nrm[0] * 3, x + nrm[0] * 5 + nrm[1] * 3, y + nrm[1] * 5 - nrm[0] * 3);
  const mx = (ax + bx) / 2 + nrm[0] * 11, my = (ay + by) / 2 + nrm[1] * 11;
  g.font = `400 10px ${MONO}`; const w = g.measureText(text).width + 8;
  g.fillStyle = 'rgba(255,255,255,0.92)'; g.fillRect(mx - w / 2, my - 7, w, 14);
  g.restore(); label(g, text, mx, my, 10, INK, 500, MONO);
}

function drawFurn(g, p, X, Y, S, sel, bad) {
  const R = p.draw, x = X(R.x), y = Y(R.y), w = R.w * S, h = R.h * S;
  if (sel) { g.strokeStyle = HALO; g.lineWidth = 8; g.strokeRect(x, y, w, h); }
  g.fillStyle = '#fff'; g.strokeStyle = bad ? RED : INK; g.lineWidth = sel ? 1.6 : 1;
  g.fillRect(x, y, w, h); g.strokeRect(x, y, w, h);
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

function fillCells(g, cells, W, X, Y, S) {
  // merge horizontal runs to keep it fast
  const set = new Set(cells); const done = new Set();
  for (const c of cells) {
    if (done.has(c)) continue;
    let e = c; while (set.has(e + 1) && (e + 1) % W !== 0) { e++; done.add(e); }
    done.add(c);
    g.fillRect(X(c % W), Y((c / W) | 0), (e - c + 1) * S + 0.5, S + 0.5);
  }
}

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
function label(g, t, x, y, size, color, weight = 400, family = SANS) {
  if (family === MONO) g.letterSpacing = '0.08em';
  g.font = `${weight} ${size}px ${family}`; g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(t, x, y);
  g.letterSpacing = '0px';
}
