// labels.js: which words go on the plan, how big, and where (2026-12-19).
//
// Words are sized for the eye, rooms are sized by the zoom, so far out they cannot all fit. Each room gets as much as its
// own floor has space for: its name, area and people; then name and area; then the name; then the name on two lines;
// then nothing. The area always goes before the name, and no two pieces of text are ever laid over each other.
// The selected room is placed first and always keeps its name.
// Everything here is measured in pixels from the plan's origin, not the screen, so panning never changes a label.
// No drawing and no app state: render.js draws what this returns, and tests read the same boxes.
import { fmtIn } from './units.js';
export const DENSITIES = { auto: 'Auto', less: 'Fewer', more: 'More', none: 'None' };
const PAD = 3;                          // clear space kept around every piece of text (px)
const THIN = 0.38;                      // a room's edge runs down the middle of its walls: text keeps off half an ordinary wall (cells)
export const hits = (a, b, pad = 0) => a[0] < b[2] + pad && b[0] < a[2] + pad && a[1] < b[3] + pad && b[1] < a[3] + pad;
const boxAt = (x, y, w, h) => [x - w / 2, y - h / 2, x + w / 2, y + h / 2];

// The size of a room's name: grows with the zoom between a floor you can still read and a ceiling. On paper it is fixed.
export function nameSize(S, print = false) { return print ? 10 : Math.round(Math.max(9.5, Math.min(13, 7.5 + S * 0.6)) * 2) / 2; }
const areaSize = (n) => Math.max(9.5, Math.round(n * 0.92 * 2) / 2);

// what can be said about a room, most first: [{ rank, lines: [{ text, size, kind }] }]
function sayings(rm, n, mode) {
  const a = areaSize(n), sf = `${Math.round(rm.area)} SF`, name = { text: rm.name, size: n, kind: 'name' }, out = [];
  const area = rm.open ? (rm.name.startsWith('Open to below') ? sf : 'OPEN TO BELOW') : sf;
  const low = rm.under && rm.under.share >= 0.5 && !rm.open ? rm.under : null;      // a room under a stair says how high it is (understair.js)
  if (mode !== 'less') {
    if (low) out.push([name, { text: area, size: a, kind: 'area' }, { text: `${fmtIn(Math.floor(low.lo))} TO ${fmtIn(Math.floor(low.hi))} HIGH`, size: a, kind: 'area' }]);
    if (rm.people > 1 && !rm.open) out.push([name, { text: `${area} · ${rm.people} PEOPLE`, size: a, kind: 'area' }]);
    out.push([name, { text: area, size: a, kind: 'area' }]);
  }
  out.push([name]);
  const k = rm.name.lastIndexOf(' '), two = (size) => [{ ...name, size, text: rm.name.slice(0, k) }, { ...name, size, text: rm.name.slice(k + 1) }];
  if (k > 0 && mode !== 'less') out.push(two(n));
  if (mode === 'more' && n > 8) { out.push([{ ...name, size: 8 }]); if (k > 0) out.push(two(8)); }
  return out.map((lines, rank) => ({ rank, lines }));
}
function sized(lines, measure) {
  let w = 0, h = 0; const rows = lines.map((l) => { const lw = measure(l.text, l.size, l.kind), lh = l.size * 1.22; w = Math.max(w, lw); const r = { ...l, w: lw, h: lh, dy: h + lh / 2 }; h += lh; return r; });
  for (const r of rows) r.dy -= h / 2; return { rows, w, h };
}

// the cells whose middle a wall or column stands on: worked out once for each analysis
const WALLED = new WeakMap();
function walled(A) {
  let m = WALLED.get(A); if (m) return m; const { W, H, ox = 0, oy = 0 } = A; m = new Uint8Array(W * H); WALLED.set(A, m);
  for (const g of A.geo?.walls.values() || []) {
    const r = g.t / 2, n = Math.max(1, Math.ceil(r / 0.4));
    for (let i = 1; i < g.P.length; i++) {
      const a = g.P[i - 1], d = [g.P[i][0] - a[0], g.P[i][1] - a[1]], L = Math.hypot(d[0], d[1]); if (L < 1e-9) continue; const k = Math.max(1, Math.ceil(L / 0.4)), u = [-d[1] / L, d[0] / L];
      for (let s = 0; s <= k; s++) for (let t = -n; t <= n; t++) { const q = (t / n) * (r - 0.02), x = Math.floor(a[0] + (d[0] * s) / k + u[0] * q) - ox, y = Math.floor(a[1] + (d[1] * s) / k + u[1] * q) - oy; if (Math.abs((x + ox + 0.5 - a[0]) * u[0] + (y + oy + 0.5 - a[1]) * u[1]) <= r && x >= 0 && y >= 0 && x < W && y < H) m[y * W + x] = 1; }
    }
  }
  return m;
}

// places to try in a room, nearest its middle first: worked out once for each room
const SPOTS = new WeakMap();
function spotsIn(rm, { W, ox = 0, oy = 0 }, wall) {
  let q = SPOTS.get(rm); if (q) return q; const step = Math.max(1, Math.floor(rm.cells.length / 60)), { x, y } = rm.label; q = [];
  // the middle of the widest clear run on every few rows: the only place a name fits in a narrow room
  let widest = 0; const own = new Set(rm.cells), every = Math.max(1, Math.ceil((rm.maxJ - rm.minJ + 1) / 40));
  for (let j = rm.minJ; j <= rm.maxJ; j += every) { let best = 0, mid = 0, run = 0; for (let i = rm.minI; i <= rm.maxI + 1; i++) { const c = j * W + i; if (i <= rm.maxI && own.has(c) && !wall[c]) run++; else { if (run > best) { best = run; mid = i - run / 2; } run = 0; } } widest = Math.max(widest, best); if (best) q.push([mid + ox, j + 0.5 + oy]); }
  for (let k = 0; k < rm.cells.length; k += step) { const c = rm.cells[k]; if (!wall[c]) q.push([(c % W) + 0.5 + ox, ((c / W) | 0) + 0.5 + oy]); }
  q.sort((a, b) => Math.hypot(a[0] - x, a[1] - y) - Math.hypot(b[0] - x, b[1] - y)); q.unshift([x, y]); q.widest = every > 1 ? Infinity : widest; SPOTS.set(rm, q); return q;
}

// does a line run through a box
function through([x0, y0, x1, y1], b) {
  let lo = 0, hi = 1; for (const [d, a, c] of [[x1 - x0, b[0] - x0, b[2] - x0], [y1 - y0, b[1] - y0, b[3] - y0]]) { if (!d) { if (a > 0 || c < 0) return false; continue; } const u = a / d, v = c / d; lo = Math.max(lo, Math.min(u, v)); hi = Math.min(hi, Math.max(u, v)); if (lo > hi) return false; } return true;
}
// Lay the room labels out.
//   A: the analysis (rooms, roomOf, W, H, ox, oy, furn); S: pixels a cell; mode: a density; sel: the selected room's id
//   blocks: boxes already taken (LIFT, UP, ENTRY); soft: points better left clear (warnings)
//   busy: outlines a label would rather not lie on (stairs, lifts), as it would rather not lie on furniture
//   lines: outlines (cells) that must not run through a name where there is room beside them (the edge of a drawn floor)
//   measure(text, size, kind): its width; was: a Map kept between frames, so a label does not blink at a threshold
// Returns [{ id, rank, at: [x, y] (cells), box, rows }]
export function layoutRooms(A, S, { mode = 'auto', sel = -1, blocks = [], soft = [], busy = [], lines = [], measure, was = new Map(), print = false }) {
  // panning, hovering and pressing keys ask the same question again: the last answer is kept
  const ask = print ? null : JSON.stringify([S, mode, sel, blocks.map((b) => b.map(Math.round)), soft.length, busy.length, lines.length]); if (ask && was.A === A && was.ask === ask) return was.out;
  if (mode === 'none') { const only = A.rooms[sel]; if (!only) return []; }
  const { roomOf, W, H, ox = 0, oy = 0 } = A, n = nameSize(S, print), taken = nearby(blocks), out = [], next = new Map(), wall = walled(A);
  const inside = (id, b) => {
    const i0 = Math.floor(b[0] / S - ox), i1 = Math.floor(b[2] / S - ox - 1e-9), j0 = Math.floor(b[1] / S - oy), j1 = Math.floor(b[3] / S - oy - 1e-9);
    if (i0 < 0 || j0 < 0 || i1 >= W || j1 >= H) return false;
    const no = (i, j) => roomOf[j * W + i] !== id || wall[j * W + i];
    if (no(i0, j0) || no(i1, j0) || no(i0, j1) || no(i1, j1)) return false;      // most misses show at a corner
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) if (no(i, j)) return false;
    return true;
  };
  const rooms = A.rooms.filter((r) => r.area >= 6 && r.label && r.name && (mode !== 'none' || r.id === sel)).sort((a, b) => (b.id === sel) - (a.id === sel) || b.area - a.area || a.id - b.id);
  const furnIn = new Map(); for (const p of A.furn || []) { const R = p.draw, i = Math.floor(R.x + R.w / 2) - ox, j = Math.floor(R.y + R.h / 2) - oy, r = i >= 0 && j >= 0 && i < W && j < H ? roomOf[j * W + i] : -1; if (r >= 0) (furnIn.get(r) || furnIn.set(r, []).get(r)).push([R.x * S, R.y * S, (R.x + R.w) * S, (R.y + R.h) * S]); }
  const over = busy.map((P) => { const xs = P.map((q) => q[0] * S), ys = P.map((q) => q[1] * S); return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]; });
  const edges = lines.flatMap((P) => P.map((p, i) => { const q = P[(i + 1) % P.length]; return [p[0] * S, p[1] * S, q[0] * S, q[1] * S]; }));
  for (const rm of rooms) {
    const key = `${rm.name}|${Math.round(rm.label.x / 4)},${Math.round(rm.label.y / 4)}`, old = was.get(key), must = rm.id === sel;
    const all = spotsIn(rm, A, wall), spots = old ? [old.at, ...all] : all;
    const pieces = [...(furnIn.get(rm.id) || []), ...(rm.under?.share >= 0.5 ? [] : over)], span = Math.hypot(rm.maxI - rm.minI, rm.maxJ - rm.minJ) || 1;
    let got = null;
    for (const say of sayings(rm, n, mode === 'none' ? 'auto' : mode)) {
      const z = sized(say.lines, measure), grow = old && say.rank < old.rank ? 1.12 : 1;      // to say more than last time there must be room to spare
      if (z.w > all.widest * S || z.h > (rm.maxJ - rm.minJ + 1) * S) continue;      // wider than the room at its widest
      let best = Infinity;
      for (let k = 0; k < spots.length; k++) {
        const [x, y] = spots[k], b = boxAt(x * S, y * S, (z.w + PAD * 2) * grow, (z.h + PAD) * grow);
        const far = Math.hypot(x - rm.label.x, y - rm.label.y) / span; let cost = far + (old && k === 0 ? -0.35 : 0); if (cost >= best) { if (k) break; continue; }
        const e = THIN * S - PAD, v = THIN * S - PAD / 2; if (!inside(rm.id, [b[0] - e, b[1] - v, b[2] + e, b[3] + v]) || taken.some(b, (t) => hits(b, t))) continue;
        const area = (b[2] - b[0]) * (b[3] - b[1]); let on = 0;
        for (const p of pieces) { const ix = Math.min(b[2], p[2]) - Math.max(b[0], p[0]), iy = Math.min(b[3], p[3]) - Math.max(b[1], p[1]); if (ix > 0 && iy > 0) on += (ix * iy) / area; }
        if (on > 0.35 && mode !== 'more' && say.lines.length > 1 && say.lines[1].kind === 'area') continue;      // rather no area than one lost among the furniture
        cost += on; if (edges.some((e) => through(e, b))) cost += 0.6;
        for (const q of soft) if (q[0] * S > b[0] - 8 && q[0] * S < b[2] + 8 && q[1] * S > b[1] - 8 && q[1] * S < b[3] + 8) cost += 0.5;
        if (cost < best) { best = cost; got = { id: rm.id, rank: say.rank, at: [x, y], rows: z.rows, box: boxAt(x * S, y * S, z.w + PAD * 2, z.h + PAD) }; }
      }
      if (got) break;
    }
    if (!got && must) {      // the selected room is always named, over its walls if it must be
      const z = sized(sayings(rm, n, 'auto')[rm.people && !rm.open ? 1 : 0].lines, measure);
      got = { id: rm.id, rank: 1, at: [rm.label.x, rm.label.y], rows: z.rows, box: boxAt(rm.label.x * S, rm.label.y * S, z.w + PAD * 2, z.h + PAD), plate: true };
    }
    if (got) { got.sel = must; taken.put(got.box, got.box); out.push(got); next.set(key, { rank: got.rank, at: got.at }); }
    else next.set(key, { rank: 99, at: [rm.label.x, rm.label.y] });
  }
  was.clear(); for (const [k, v] of next) was.set(k, v); was.A = A; was.ask = ask; was.out = out;
  return out;
}

// Warnings: ones too close to tell apart become one, with a count (red if any of them is red). How close follows the zoom
// in doublings, so the groups stay put while you scroll. A mark never covers a word: it moves to the word's edge.
// seen: the part of the plan on screen (same units as texts); marks outside it are left out
const GROUPS = new WeakMap();
function grouped(checks, gap, flash, A) {
  const key = `${gap}|${flash}|${checks.length}`, old = A && GROUPS.get(A); if (old?.key === key) return old.groups; const groups = [];
  for (const c of checks) {
    if (!c.at) continue;
    const g = c.key === flash ? null : groups.find((q) => !q.hot && Math.hypot(q.at[0] - c.at.x, q.at[1] - c.at.y) < gap);
    if (g) { g.n++; if (c.level === 'hard') g.hard = true; if (c.level !== 'code') g.code = false; } else groups.push({ at: [c.at.x, c.at.y], n: 1, hard: c.level === 'hard', code: c.level === 'code', hot: c.key === flash });
  }
  groups.sort((a, b) => b.hot - a.hot); if (A) GROUPS.set(A, { key, groups }); return groups;
}
// boxes put in squares of 48 px, so that only the ones near a spot are looked at; what is asked of them is the same
function nearby(boxes) {
  const Q = new Map(), sq = (v) => Math.floor(Math.max(-1e6, Math.min(1e6, v)) / 48), put = (b, o) => { for (let i = sq(b[0]); i <= sq(b[2]); i++) for (let j = sq(b[1]); j <= sq(b[3]); j++) { const k = i * 1e5 + j, L = Q.get(k); if (L) L.push(o); else Q.set(k, [o]); } };
  for (const b of boxes) put(b, b);
  return { put, some: (b, f) => { for (let i = sq(b[0]); i <= sq(b[2]); i++) for (let j = sq(b[1]); j <= sq(b[3]); j++) { const L = Q.get(i * 1e5 + j); if (L) for (const o of L) if (f(o)) return true; } return false; } };
}
export function layoutMarks(checks, S, texts, { flash = null, A = null, seen = null } = {}) {
  const T = nearby(texts), M = nearby([]), marks = [], clear = (x, y, r) => { const b = [x - r, y - r, x + r, y + r]; return !T.some(b, (t) => hits(b, t)) && !M.some(b, (m) => Math.hypot(m.x - x, m.y - y) < m.r + r); };
  for (const g of grouped(checks, 20 / 2 ** Math.floor(Math.log2(S)), flash, A)) {
    const r = g.hot ? 9 : g.n > 1 ? (g.n > 99 ? 11 : 8) : 6; let x = g.at[0] * S, y = g.at[1] * S;
    if (seen && !hits([x, y, x, y], seen, 40)) continue;
    if (!clear(x, y, r)) {
      const on = texts.filter((t) => hits([x - r, y - r, x + r, y + r], t)), tries = [];
      for (const t of on) tries.push([x, t[1] - r - 1], [x, t[3] + r + 1], [t[0] - r - 1, y], [t[2] + r + 1, y]);
      for (let k = 1; k <= 3; k++) for (let a = 0; a < 8; a++) tries.push([x + Math.cos(a * Math.PI / 4) * k * 10, y + Math.sin(a * Math.PI / 4) * k * 10]);
      const ok = tries.filter((q) => clear(q[0], q[1], r)).sort((p, q) => Math.hypot(p[0] - x, p[1] - y) - Math.hypot(q[0] - x, q[1] - y))[0];
      if (ok) [x, y] = ok; else { const m = marks.reduce((b, q) => (!b || Math.hypot(q.x - x, q.y - y) < Math.hypot(b.x - x, b.y - y) ? q : b), null); if (m && !g.hot) { m.n += g.n; m.hard ||= g.hard; m.code &&= g.code; continue; } }
    }
    const m = { x, y, r, n: g.n, hard: g.hard, code: g.code, hot: g.hot }; marks.push(m); M.put([x - r, y - r, x + r, y + r], m);
  }
  return marks;
}
