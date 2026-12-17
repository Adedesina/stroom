// Canvas drawing of the plan, lenses, bands and previews.
import { wallRange } from './model.js';

const TINT = { Bedroom: '#EEEDFE', Bath: '#E6F1FB', 'Half bath': '#E6F1FB', Hall: '#F4F3EF', Closet: '#ECEAE3', Study: '#E1F5EE' };
const tintFor = (tag) => TINT[tag] || (/Living|Kitchen|Dining/.test(tag) ? '#FBF3E4' : '#F4F3EF');
const RED = '#E24B4A', AMBER = '#EF9F27', GREEN = '#1D9E75', BLUE = '#378ADD', INK = '#1d1d1b';

export function draw(cv, view, s, A, ui) {
  const g = cv.getContext('2d'), dpr = window.devicePixelRatio || 1;
  const Wpx = cv.clientWidth, Hpx = cv.clientHeight;
  if (cv.width !== Wpx * dpr || cv.height !== Hpx * dpr) { cv.width = Wpx * dpr; cv.height = Hpx * dpr; }
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, Wpx, Hpx);
  const S = view.scale, X = (x) => view.ox + x * S, Y = (y) => view.oy + y * S;
  const W = A.W, H = A.H;
  const rect = (R) => [X(R.x), Y(R.y), R.w * S, R.h * S];

  // neighbour ghost
  const nb = s.shell.neighbor;
  if (nb) {
    g.save(); g.setLineDash([4, 4]); g.strokeStyle = '#b9b7ae'; g.lineWidth = 1;
    g.strokeRect(X(W), Y(0), 18 * S, H * S);
    g.fillStyle = 'rgba(55,138,221,0.08)'; g.fillRect(X(W), Y(nb.wet.y0), 10 * S, (nb.wet.y1 - nb.wet.y0) * S);
    g.strokeRect(X(W), Y(nb.wet.y0), 10 * S, (nb.wet.y1 - nb.wet.y0) * S);
    g.restore();
    label(g, nb.name, X(W + 9), Y(4), 11, '#8a887f');
    label(g, 'their bath', X(W + 5), Y((nb.wet.y0 + nb.wet.y1) / 2), 11, '#8a887f');
  }

  // rooms
  for (const rm of A.rooms) {
    g.fillStyle = tintFor(rm.tag);
    fillCells(g, rm.cells, W, X, Y, S);
  }

  // daylight lens
  if (ui.lens.daylight) {
    for (let c = 0; c < W * H; c++) {
      const d = A.day[c];
      g.fillStyle = d === Infinity ? 'rgba(40,44,70,0.45)' : heat(d);
      g.fillRect(X(c % W), Y((c / W) | 0), S + 0.5, S + 0.5);
    }
  }

  // sun lens: direct sun on the floor at the chosen moment
  if (ui.lens.sun && A.sunCells) {
    g.fillStyle = 'rgba(250,199,117,0.78)';
    for (let c = 0; c < W * H; c++) if (A.sunCells[c]) g.fillRect(X(c % W), Y((c / W) | 0), S + 0.5, S + 0.5);
  }

  // grid
  g.lineWidth = 1;
  for (let x = 0; x <= W; x += 2) { g.strokeStyle = x % 20 === 0 ? 'rgba(0,0,0,0.10)' : 'rgba(0,0,0,0.04)'; line(g, X(x), Y(0), X(x), Y(H)); }
  for (let y = 0; y <= H; y += 2) { g.strokeStyle = y % 20 === 0 ? 'rgba(0,0,0,0.10)' : 'rgba(0,0,0,0.04)'; line(g, X(0), Y(y), X(W), Y(y)); }

  // walk lens
  if (ui.lens.walk && A.nav4) {
    g.fillStyle = 'rgba(55,138,221,0.10)';
    for (let c = 0; c < W * H; c++) if (A.nav4.cover[c]) g.fillRect(X(c % W), Y((c / W) | 0), S + 0.5, S + 0.5);
    g.fillStyle = 'rgba(226,75,74,0.55)';
    for (let c = 0; c < W * H; c++) if (A.pinch[c]) g.fillRect(X(c % W), Y((c / W) | 0), S + 0.5, S + 0.5);
    if (A.bathPath) {
      const k = A.nav4.k / 2;
      g.save(); g.strokeStyle = BLUE; g.lineWidth = 2; g.setLineDash([6, 5]); g.beginPath();
      A.bathPath.forEach((p, i) => (i ? g.lineTo : g.moveTo).call(g, X(p.i + k), Y(p.j + k)));
      g.stroke(); g.restore();
    }
  }
  if (ui.lens.access && A.navWC) {
    g.fillStyle = 'rgba(127,119,221,0.14)';
    for (let c = 0; c < W * H; c++) if (A.navWC.cover[c]) g.fillRect(X(c % W), Y((c / W) | 0), S + 0.5, S + 0.5);
    for (const rm of A.rooms) if (rm.turn && rm.turnAt) {
      g.strokeStyle = '#7F77DD'; g.lineWidth = 1.5; g.beginPath(); g.arc(X(rm.turnAt.x), Y(rm.turnAt.y), rm.turnAt.r * S, 0, Math.PI * 2); g.stroke();
    }
  }

  // clearance zones
  if (ui.lens.clear) {
    for (const p of A.furn) for (const z of p.zones) {
      if (z.hard) { g.fillStyle = z.state === 'hard' ? 'rgba(226,75,74,0.38)' : 'rgba(29,158,117,0.13)'; g.fillRect(...rect(z.hard)); }
      if (z.soft && z.state === 'soft') { g.fillStyle = 'rgba(239,159,39,0.32)'; g.fillRect(...rect(z.soft)); }
    }
  }

  // door swings
  for (const d of A.doors) if (d.valid) { g.fillStyle = 'rgba(0,0,0,0.025)'; g.fillRect(...rect(d.swingRect)); }

  // furniture
  for (const p of A.furn) drawFurn(g, p, X, Y, S, ui.sel === p.f.id, A.checks.some((c) => c.furn === p.f.id && c.level === 'hard' && c.rule === 'overlap'));

  // sleepers: face and the way they look when sitting up
  if (ui.lens.sun || A.furn.some((p) => p.face && ui.sel === p.f.id)) for (const p of A.furn) {
    if (!p.face || (!ui.lens.sun && ui.sel !== p.f.id)) continue;
    const st = A.sunNow?.beds.find((b) => b.id === p.f.id);
    const fx = X(p.face.x), fy = Y(p.face.y), L = Math.max(18, S * 5);
    if (st?.lit && A.sunNow) { g.save(); g.strokeStyle = AMBER; g.lineWidth = 2; g.setLineDash([5, 4]); const d = (st.d / 0.5) * S; line(g, fx, fy, fx + A.sunNow.dx * d, fy + A.sunNow.dy * d); g.restore(); }
    g.strokeStyle = INK; g.fillStyle = INK; g.lineWidth = 1.5; arrow(g, fx, fy, fx + p.face.gx * L, fy + p.face.gy * L);
    g.fillStyle = st?.eyes ? RED : st?.lit ? AMBER : '#F5C4B3'; g.strokeStyle = '#993C1D'; g.lineWidth = 1;
    g.beginPath(); g.arc(fx, fy, Math.max(4, S * 0.9), 0, Math.PI * 2); g.fill(); g.stroke();
  }

  // walls (solids), shell, windows
  g.lineCap = 'butt';
  g.strokeStyle = INK; g.lineWidth = Math.max(2.5, S * 0.75);
  for (const sg of A.solids) {
    const sel = ui.sel && s.walls[ui.sel] && wallMatches(s.walls[ui.sel], sg);
    g.strokeStyle = sel ? BLUE : INK;
    sg.v ? line(g, X(sg.c), Y(sg.lo), X(sg.c), Y(sg.hi)) : line(g, X(sg.lo), Y(sg.c), X(sg.hi), Y(sg.c));
  }
  g.strokeStyle = INK; g.lineWidth = Math.max(4, S * 1.0);
  const en = A.doors[0];
  shellEdge(g, X, Y, W, H, s.shell, en);
  for (const win of s.shell.windows) {
    const [x1, y1, x2, y2] = win.side === 'N' ? [win.a, 0, win.b, 0] : win.side === 'S' ? [win.a, H, win.b, H] : win.side === 'W' ? [0, win.a, 0, win.b] : [W, win.a, W, win.b];
    g.strokeStyle = '#fff'; g.lineWidth = Math.max(4, S); line(g, X(x1), Y(y1), X(x2), Y(y2));
    g.strokeStyle = BLUE; g.lineWidth = 1.5;
    const o = Math.max(1.5, S * 0.3);
    if (y1 === y2) { line(g, X(x1), Y(y1) - o, X(x2), Y(y2) - o); line(g, X(x1), Y(y1) + o, X(x2), Y(y2) + o); }
    else { line(g, X(x1) - o, Y(y1), X(x2) - o, Y(y2)); line(g, X(x1) + o, Y(y1), X(x2) + o, Y(y2)); }
  }
  for (const d of A.doors) drawDoor(g, d, X, Y, S, ui.sel === d.id);
  // entry arrow
  const ex = en.v ? X(en.c) : X((en.lo + en.hi) / 2), ey = en.v ? Y((en.lo + en.hi) / 2) : Y(en.c);
  g.fillStyle = INK; g.beginPath(); g.moveTo(ex, ey + 8); g.lineTo(ex - 6, ey + 18); g.lineTo(ex + 6, ey + 18); g.closePath(); g.fill();
  label(g, 'Entry', ex, ey + 30, 11, '#5f5e5a');

  // stacks
  for (const st of s.shell.stacks) {
    const cx = X(st.x), cy = Y(st.y), r = Math.max(5, S * 0.8);
    g.fillStyle = '#fff'; g.strokeStyle = BLUE; g.lineWidth = 1.5;
    g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill(); g.stroke();
    line(g, cx - r * 0.7, cy - r * 0.7, cx + r * 0.7, cy + r * 0.7); line(g, cx - r * 0.7, cy + r * 0.7, cx + r * 0.7, cy - r * 0.7);
  }

  // north arrow (always) and the sun's direction (sun lens)
  if (A.site) {
    const cx = X(W + 9), cy = Y(H + 4), r = 15, a = (-(A.site.north || 0) * Math.PI) / 180;
    g.strokeStyle = '#8a887f'; g.lineWidth = 1; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke();
    const nx = Math.sin(a), ny = -Math.cos(a);
    g.fillStyle = INK; g.beginPath(); g.moveTo(cx + nx * r, cy + ny * r); g.lineTo(cx - ny * 5, cy + nx * 5); g.lineTo(cx + ny * 5, cy - nx * 5); g.closePath(); g.fill();
    label(g, 'N', cx + nx * (r + 9), cy + ny * (r + 9), 11, INK, 600);
    if (ui.lens.sun && A.sunNow && A.sunNow.up) {
      const R = Math.max(W, H) * 0.5 * S + 34, mx = X(W / 2), my = Y(H / 2);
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
    label(g, `${Math.round(rm.area)} sf`, X(rm.label.x), Y(rm.label.y) + 9, 12, '#5f5e5a');
  }

  // issue markers
  for (const c of A.checks) {
    if (c.tag === 'access' && !ui.lens.access) continue;
    const cx = X(c.at.x), cy = Y(c.at.y), hot = ui.flash === c.key;
    g.fillStyle = c.level === 'hard' ? RED : AMBER; g.beginPath(); g.arc(cx, cy, hot ? 9 : 6, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fff'; g.font = '500 10px system-ui'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('!', cx, cy + 0.5);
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

  // drawing preview
  if (ui.draft) {
    g.save(); g.strokeStyle = BLUE; g.lineWidth = Math.max(2.5, S * 0.75); g.setLineDash([8, 6]);
    line(g, X(ui.draft.x1), Y(ui.draft.y1), X(ui.draft.x2), Y(ui.draft.y2)); g.restore();
  }
  if (ui.deleting) { label(g, 'Release to delete', X(W / 2), Y(-2), 13, RED, 500); }
}

function wallMatches(w, sg) { const r = wallRange(w); return r.v === sg.v && r.c === sg.c && sg.lo >= r.lo && sg.hi <= r.hi; }

function shellEdge(g, X, Y, W, H, shell, en) {
  const gap = (side) => (shell.entry.side === side ? [en.lo, en.hi] : null);
  const edge = (side, len, fn) => { const gp = gap(side); if (!gp) fn(0, len); else { fn(0, gp[0]); fn(gp[1], len); } };
  edge('N', W, (a, b) => line(g, X(a), Y(0), X(b), Y(0)));
  edge('S', W, (a, b) => line(g, X(a), Y(H), X(b), Y(H)));
  edge('W', H, (a, b) => line(g, X(0), Y(a), X(0), Y(b)));
  edge('E', H, (a, b) => line(g, X(W), Y(a), X(W), Y(b)));
}

function drawDoor(g, d, X, Y, S, sel) {
  const hp = d.hinge ? d.hi : d.lo, other = d.hinge ? d.lo : d.hi;
  const hx = d.v ? d.c : hp, hy = d.v ? hp : d.c;
  const lx = d.v ? d.c + d.swing * d.width : hp, ly = d.v ? hp : d.c + d.swing * d.width;
  const ox = d.v ? d.c : other, oy = d.v ? other : d.c;
  g.strokeStyle = !d.valid ? RED : sel ? BLUE : INK; g.lineWidth = 1.5;
  line(g, X(hx), Y(hy), X(lx), Y(ly));
  const a0 = Math.atan2(ly - hy, lx - hx), a1 = Math.atan2(oy - hy, ox - hx);
  const ccw = ((a1 - a0 + Math.PI * 4) % (Math.PI * 2)) > Math.PI;
  g.save(); g.setLineDash([3, 3]); g.lineWidth = 1; g.beginPath(); g.arc(X(hx), Y(hy), d.width * S, a0, a1, ccw); g.stroke(); g.restore();
}

function drawFurn(g, p, X, Y, S, sel, bad) {
  const R = p.draw, x = X(R.x), y = Y(R.y), w = R.w * S, h = R.h * S;
  g.fillStyle = '#fff'; g.strokeStyle = bad ? RED : sel ? BLUE : '#3d3d3a'; g.lineWidth = sel ? 2 : 1.2;
  g.fillRect(x, y, w, h); g.strokeRect(x, y, w, h);
  // local frame to sketch details: u along width, v along depth (back at v=0)
  const r = p.rot, Wd = p.def.w / 6, Dd = p.def.d / 6;
  const P = (u, v) => { const [a, b] = r === 0 ? [u, v] : r === 1 ? [Dd - v, u] : r === 2 ? [Wd - u, Dd - v] : [v, Wd - u]; return [x + a * S, y + b * S]; };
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
    case 'kitchen': if (p.def.w > 40) { circ(Wd * 0.55, Dd * 0.35, 0.9); circ(Wd * 0.7, Dd * 0.35, 0.9); circ(Wd * 0.55, Dd * 0.7, 0.9); circ(Wd * 0.7, Dd * 0.7, 0.9); box(Wd * 0.12, Dd * 0.2, Wd * 0.22, Dd * 0.6); } else poly([[0, Dd - 0.6], [Wd, Dd - 0.6]]); break;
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
  const a = [250, 199, 117], b = [55, 138, 221];
  const m = a.map((v, i) => Math.round(v + (b[i] - v) * t));
  return `rgba(${m[0]},${m[1]},${m[2]},0.45)`;
}

function arrow(g, x1, y1, x2, y2) {
  line(g, x1, y1, x2, y2);
  const a = Math.atan2(y2 - y1, x2 - x1), h = 7;
  g.beginPath(); g.moveTo(x2, y2); g.lineTo(x2 - h * Math.cos(a - 0.45), y2 - h * Math.sin(a - 0.45)); g.lineTo(x2 - h * Math.cos(a + 0.45), y2 - h * Math.sin(a + 0.45)); g.closePath(); g.fill();
}
function line(g, x1, y1, x2, y2) { g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); }
function label(g, t, x, y, size, color, weight = 400) {
  g.font = `${weight} ${size}px -apple-system, system-ui, sans-serif`; g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(t, x, y);
}
