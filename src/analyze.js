// Turns a state into everything the editor shows: rooms, tags, checks, walking reach,
// daylight and metrics. Pure function of the state; fast enough to run on every drag frame.
import { RULES, CELL_FT, cellsFor } from './rules.js';
import { CATALOG, place } from './catalog.js';
import { wallRange } from './model.js';
import { sunAt, SEASONS, DEFAULT_SITE } from './sun.js';

// ---------- doors ----------
export function entryDoor(s) {
  const { w: W, h: H, entry: e } = s.shell;
  const m = { N: [false, 0, 1], S: [false, H, -1], W: [true, 0, 1], E: [true, W, -1] }[e.side];
  return finishDoor({ id: 'entry', entry: true, v: m[0], c: m[1], lo: e.at, hi: e.at + e.width, swing: m[2], hinge: 0, width: e.width, valid: true });
}

export function doorGeom(s, d) {
  const w = s.walls[d.wall]; if (!w) return null;
  const r = wallRange(w), lo = r.lo + d.at, hi = lo + d.width;
  return finishDoor({ id: d.id, v: r.v, c: r.c, lo, hi, swing: d.swing, hinge: d.hinge, width: d.width, valid: d.at >= 0 && hi <= r.hi, wall: d.wall });
}

function finishDoor(g) {
  const a = g.swing > 0 ? g.c : g.c - g.width;
  g.swingRect = g.v ? { x: a, y: g.lo, w: g.width, h: g.hi - g.lo } : { x: g.lo, y: a, w: g.hi - g.lo, h: g.width };
  return g;
}

// ---------- helpers ----------
function prefix2(cols, rows, get) {
  const P = new Int32Array((cols + 1) * (rows + 1)), C = cols + 1;
  for (let r = 0; r < rows; r++) {
    let run = 0;
    for (let c = 0; c < cols; c++) { run += get(c, r); P[(r + 1) * C + c + 1] = P[r * C + c + 1] + run; }
  }
  return (c0, r0, c1, r1) => {
    c0 = Math.max(0, c0); r0 = Math.max(0, r0); c1 = Math.min(cols, c1); r1 = Math.min(rows, r1);
    if (c1 <= c0 || r1 <= r0) return 0;
    return P[r1 * C + c1] - P[r0 * C + c1] - P[r1 * C + c0] + P[r0 * C + c0];
  };
}
const hits = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
const bbox = (a, b) => { const x = Math.min(a.x, b.x), y = Math.min(a.y, b.y); return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y }; };

// segment p->q crosses axis segment (strictly)
function segCross(px, py, qx, qy, v, c, lo, hi) {
  if (v) {
    if ((px - c) * (qx - c) >= 0) return false;
    const t = (c - px) / (qx - px), y = py + t * (qy - py);
    return y > lo && y < hi;
  }
  if ((py - c) * (qy - c) >= 0) return false;
  const t = (c - py) / (qy - py), x = px + t * (qx - px);
  return x > lo && x < hi;
}
function segRect(px, py, qx, qy, R) {
  let t0 = 0, t1 = 1; const dx = qx - px, dy = qy - py;
  for (const [p, q] of [[-dx, px - R.x], [dx, R.x + R.w - px], [-dy, py - R.y], [dy, R.y + R.h - py]]) {
    if (p === 0) { if (q < 0) return false; continue; }
    const t = q / p;
    if (p < 0) { if (t > t1) return false; if (t > t0) t0 = t; } else { if (t < t0) return false; if (t < t1) t1 = t; }
  }
  return t1 - t0 > 1e-6;
}

// ---------- main ----------
export function analyze(s, opts = {}) {
  const W = s.shell.w, H = s.shell.h, N = W * H;
  const vE = new Uint8Array((W + 1) * H), hE = new Uint8Array((H + 1) * W);
  for (let j = 0; j < H; j++) { vE[j] = 1; vE[W * H + j] = 1; }
  for (let i = 0; i < W; i++) { hE[i] = 1; hE[H * W + i] = 1; }
  const setSeg = (v, c, lo, hi, val) => {
    lo = Math.max(0, lo);
    if (v) { if (c < 0 || c > W) return; hi = Math.min(H, hi); for (let j = lo; j < hi; j++) vE[c * H + j] = val; }
    else { if (c < 0 || c > H) return; hi = Math.min(W, hi); for (let i = lo; i < hi; i++) hE[c * W + i] = val; }
  };
  const walls = Object.values(s.walls);
  for (const w of walls) { const r = wallRange(w); setSeg(r.v, r.c, r.lo, r.hi, 1); }
  const doors = [entryDoor(s)];
  for (const d of Object.values(s.doors)) { const g = doorGeom(s, d); if (g) doors.push(g); }
  for (const g of doors) if (g.valid) setSeg(g.v, g.c, g.lo, g.hi, 2);

  // ---- rooms by flood fill ----
  const roomOf = new Int16Array(N).fill(-1), rooms = [];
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
    rooms.push({ id, cells, area: cells.length * CELL_FT * CELL_FT, minI, maxI, minJ, maxJ, windowCells: [], furn: [], tag: '', name: '', label: null });
  }
  const windowPts = [];
  for (const win of s.shell.windows) for (let a = win.a; a < win.b; a++) {
    const [i, j, px, py] = win.side === 'N' ? [a, 0, a + 0.5, 0] : win.side === 'S' ? [a, H - 1, a + 0.5, H] : win.side === 'W' ? [0, a, 0, a + 0.5] : [W - 1, a, W, a + 0.5];
    const rm = rooms[roomOf[j * W + i]]; rm.windowCells.push(j * W + i); windowPts.push({ room: rm.id, x: px, y: py });
  }

  // ---- furniture ----
  const furn = Object.values(s.furn).map((f) => ({ f, ...place(f) }));
  const occ = new Int16Array(N).fill(-1);
  const checks = [];
  const add = (c) => checks.push(c);
  const PV = prefix2(W + 1, H, (x, j) => (vE[x * H + j] === 1 ? 1 : 0));
  const PH = prefix2(W, H + 1, (i, y) => (hE[y * W + i] === 1 ? 1 : 0));
  const wallInside = (R) => PV(R.x + 1, R.y, R.x + R.w, R.y + R.h) + PH(R.x, R.y + 1, R.x + R.w, R.y + R.h) > 0;
  const inBounds = (R) => R.x >= 0 && R.y >= 0 && R.x + R.w <= W && R.y + R.h <= H;

  furn.forEach((p, k) => {
    const R = p.fp; let clash = null;
    for (let j = Math.max(0, R.y); j < Math.min(H, R.y + R.h); j++) for (let i = Math.max(0, R.x); i < Math.min(W, R.x + R.w); i++) {
      const c = j * W + i; if (occ[c] >= 0 && clash == null) clash = occ[c]; else occ[c] = k;
    }
    p.room = rooms[roomOf[Math.min(H - 1, Math.max(0, Math.floor(p.cy))) * W + Math.min(W - 1, Math.max(0, Math.floor(p.cx)))]];
    if (p.room) p.room.furn.push(p);
    const at = { x: p.cx, y: p.cy };
    if (!inBounds(R)) add({ key: `fp:${p.f.id}:out`, level: 'hard', rule: 'overlap', msg: `${p.def.name} sits outside the unit`, at, furn: p.f.id });
    else if (wallInside(R)) add({ key: `fp:${p.f.id}:wall`, level: 'hard', rule: 'overlap', msg: `${p.def.name} cuts through a wall`, at, furn: p.f.id });
    if (clash != null) add({ key: `fp:${p.f.id}:clash`, level: 'hard', rule: 'overlap', msg: `${p.def.name} overlaps ${furn[clash].def.name}`, at, furn: p.f.id });
  });
  const PO = prefix2(W, H, (i, j) => (occ[j * W + i] >= 0 ? 1 : 0));

  // ---- room tags ----
  const has = (rm, tag) => rm.furn.some((p) => p.def.tag === tag);
  for (const rm of rooms) {
    let tag;
    if (has(rm, 'toilet')) tag = has(rm, 'shower') || has(rm, 'tub') ? 'Bath' : 'Half bath';
    else if (has(rm, 'bed')) tag = 'Bedroom';
    else if (has(rm, 'kitchen')) tag = has(rm, 'sofa') ? 'Living + kitchen' : has(rm, 'dining') ? 'Kitchen + dining' : 'Kitchen';
    else if (has(rm, 'sofa')) tag = has(rm, 'dining') ? 'Living + dining' : 'Living';
    else if (has(rm, 'dining')) tag = 'Dining';
    else if (has(rm, 'desk')) tag = 'Study';
    else if (rm.area <= 30) tag = 'Closet';
    else tag = 'Hall';
    rm.tag = tag;
    rm.habitable = /Bedroom|Living|Kitchen|Dining|Study/.test(tag);
  }
  const counts = {}, seen = {};
  for (const rm of rooms) counts[rm.tag] = (counts[rm.tag] || 0) + 1;
  for (const rm of [...rooms].sort((a, b) => a.minJ - b.minJ || a.minI - b.minI)) {
    seen[rm.tag] = (seen[rm.tag] || 0) + 1;
    rm.name = counts[rm.tag] > 1 ? `${rm.tag} ${seen[rm.tag]}` : rm.tag;
  }

  // ---- door graph & sealed rooms ----
  const cellAcross = (g, t) => {
    // cells on both sides of door edge position t along the door
    if (g.v) return [g.c - 1 >= 0 ? t * W + g.c - 1 : -1, g.c < W ? t * W + g.c : -1];
    return [g.c - 1 >= 0 ? (g.c - 1) * W + t : -1, g.c < H ? g.c * W + t : -1];
  };
  const adj = rooms.map(() => new Set());
  let entryRoom = -1;
  for (const g of doors) {
    if (!g.valid) continue;
    for (let t = g.lo; t < g.hi; t++) {
      const [a, b] = cellAcross(g, t);
      if (g.entry) { const inside = a >= 0 ? a : b; if (inside >= 0) entryRoom = roomOf[inside]; continue; }
      if (a >= 0 && b >= 0 && roomOf[a] !== roomOf[b]) { adj[roomOf[a]].add(roomOf[b]); adj[roomOf[b]].add(roomOf[a]); }
    }
  }
  const linked = new Set(entryRoom >= 0 ? [entryRoom] : []);
  const q = [...linked];
  while (q.length) { const r = q.shift(); for (const n of adj[r]) if (!linked.has(n)) { linked.add(n); q.push(n); } }
  for (const rm of rooms) {
    rm.doorCount = adj[rm.id].size + (rm.id === entryRoom ? 1 : 0);
    if (!linked.has(rm.id) && rm.area >= 4) add({ key: `room:${rm.name}:door`, level: 'hard', rule: 'roomDoor', msg: `${rm.name} has no way in`, at: centre(rm, W) });
  }

  // ---- clearance zones ----
  const swingRects = doors.filter((g) => g.valid).map((g) => g.swingRect);
  furn.forEach((p, k) => {
    for (const g of doors) if (g.valid && hits(p.fp, g.swingRect)) add({ key: `swing:${p.f.id}:${g.id}`, level: 'hard', rule: 'doorSwing', msg: `${p.def.name} blocks a door swing`, at: { x: p.cx, y: p.cy }, furn: p.f.id });
    for (const z of p.zones) {
      z.state = 'ok';
      for (const [lvl, R] of [['hard', z.hard], ['soft', z.soft]]) {
        if (!R) continue;
        let why = null;
        if (!inBounds(R)) why = 'the exterior wall';
        else if (wallInside(bbox(R, p.fp))) why = 'a wall';
        else {
          for (let j = R.y; j < R.y + R.h && !why; j++) for (let i = R.x; i < R.x + R.w; i++) {
            const o = occ[j * W + i]; if (o >= 0 && o !== k) { why = furn[o].def.name; break; }
          }
        }
        if (why) {
          const rule = RULES[z.rule], inch = lvl === 'hard' ? rule.hard : rule.soft;
          add({ key: `zone:${p.f.id}:${z.side}:${lvl}`, level: lvl, rule: z.rule, msg: `${p.def.name}: ${rule.text.toLowerCase()} (${inch} in) is blocked by ${why}`, at: { x: R.x + R.w / 2, y: R.y + R.h / 2 }, furn: p.f.id, rect: R });
          z.state = lvl === 'hard' ? 'hard' : (z.state === 'hard' ? 'hard' : 'soft');
          if (lvl === 'hard') break;
        }
      }
    }
  });

  // ---- walking body ----
  const ctx = { W, H, PO, PV, PH };
  const startsFor = (k) => startSquares(s, k);
  const nav4 = navigate(ctx, cellsFor(RULES.body.value), startsFor(cellsFor(RULES.body.value)));
  const nav3 = navigate(ctx, cellsFor(RULES.squeeze.value), startsFor(cellsFor(RULES.squeeze.value)));
  const covered = (nav, R) => {
    if (!nav) return false;
    for (let j = Math.max(0, R.y); j < Math.min(H, R.y + R.h); j++) for (let i = Math.max(0, R.x); i < Math.min(W, R.x + R.w); i++) if (nav.cover[j * W + i]) return true;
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
      add({ key: `reach:${p.f.id}:${keySuffix}`, level: squeeze ? 'soft' : 'hard', rule: squeeze ? 'squeeze' : 'body',
        msg: squeeze ? `${p.def.name}${label}: only reachable sideways (under 24 in)` : `${p.def.name}${label}: a person can't reach it from the front door`,
        at: { x: R.x + R.w / 2, y: R.y + R.h / 2 }, furn: p.f.id });
    };
    for (const z of each) test([z], ` (${z.side} side)`, z.side);
    test(any, '', 'any');
  }
  const pinch = new Uint8Array(N);
  if (nav3 && nav4) for (let c = 0; c < N; c++) pinch[c] = nav3.cover[c] && !nav4.cover[c] && occ[c] < 0 ? 1 : 0;

  // ---- room rules ----
  for (const rm of rooms) {
    const at = centre(rm, W);
    if (rm.tag === 'Bedroom') {
      if (!rm.windowCells.length) add({ key: `room:${rm.name}:window`, level: 'hard', rule: 'bedroomWindow', msg: `${rm.name} has no exterior window`, at });
      if (rm.area < RULES.roomArea.value) add({ key: `room:${rm.name}:area`, level: 'hard', rule: 'roomArea', msg: `${rm.name} is ${Math.round(rm.area)} sf (needs 70)`, at });
    }
    if (rm.habitable) {
      const side = cellsFor(RULES.roomDim.value * 12);
      if (!fitsSquare(rm, roomOf, occ, W, H, side, false)) add({ key: `room:${rm.name}:dim`, level: rm.tag === 'Bedroom' ? 'hard' : 'soft', rule: 'roomDim', msg: `${rm.name} is narrower than 7 ft somewhere it matters`, at });
      if (!rm.windowCells.length && rm.tag !== 'Bedroom') add({ key: `room:${rm.name}:window`, level: 'soft', rule: 'livingWindow', msg: `${rm.name} has no window`, at });
    }
  }

  // ---- daylight ----
  const day = new Float32Array(N).fill(Infinity);
  for (const rm of rooms) {
    const pts = windowPts.filter((p) => p.room === rm.id);
    if (!pts.length) continue;
    let worst = 0, worstC = rm.cells[0];
    for (const c of rm.cells) {
      const x = (c % W) + 0.5, y = ((c / W) | 0) + 0.5;
      let best = Infinity;
      for (const p of pts) { const d = (x - p.x) ** 2 + (y - p.y) ** 2; if (d < best) best = d; }
      day[c] = Math.sqrt(best) * CELL_FT;
      if (day[c] > worst) { worst = day[c]; worstC = c; }
    }
    rm.daylightDepth = worst;
    if (rm.habitable && worst > RULES.daylightDepth.value) add({ key: `room:${rm.name}:daylight`, level: 'soft', rule: 'daylightDepth', msg: `${rm.name} reaches ${Math.round(worst)} ft from the nearest glass`, at: { x: (worstC % W) + 0.5, y: ((worstC / W) | 0) + 0.5 } });
  }

  // ---- sightlines ----
  const solids = [];
  for (const w of walls) {
    const r = wallRange(w);
    const gaps = doors.filter((g) => g.valid && g.wall === w.id).map((g) => [g.lo, g.hi]).sort((a, b) => a[0] - b[0]);
    let cur = r.lo;
    for (const [a, b] of gaps) { if (a > cur) solids.push({ v: r.v, c: r.c, lo: cur, hi: a }); cur = Math.max(cur, b); }
    if (cur < r.hi) solids.push({ v: r.v, c: r.c, lo: cur, hi: r.hi });
  }
  const tall = furn.filter((p) => p.def.h >= 60).map((p) => p.fp);
  const visible = (ax, ay, bx, by) => !solids.some((sg) => segCross(ax, ay, bx, by, sg.v, sg.c, sg.lo, sg.hi)) && !tall.some((R) => segRect(ax, ay, bx, by, R));
  const en = doors[0];
  const eye = en.v ? { x: en.c + (en.swing > 0 ? 1 : -1), y: (en.lo + en.hi) / 2 } : { x: (en.lo + en.hi) / 2, y: en.c + (en.swing > 0 ? 1 : -1) };
  const rays = [];
  const toilets = furn.filter((p) => p.def.tag === 'toilet');
  const viewers = [{ name: 'the front door', x: eye.x, y: eye.y, key: 'entry' }];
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
  const site = s.site || DEFAULT_SITE;
  const sill = RULES.windowSill.value / 12, head = RULES.windowHead.value / 12, eyeH = RULES.eyeInBed.value / 12;
  const cone = Math.cos((RULES.glareCone.value * Math.PI) / 180);
  // From a plan point, follow the ray toward the sun to the shell. Returns feet to the glass, or -1.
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
  // Is a point at height zFt in direct sun?
  const sunny = (x, y, zFt, sun) => {
    if (!sun.up) return null;
    const d = toGlass(x, y, sun); if (d < 0) return null;
    const z = zFt + d * sun.tanAlt;
    return z >= sill && z <= head ? d : null;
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
        if (!inRoom && sun.up && p.room) for (let k = 0; k < p.room.cells.length && !inRoom; k += 7) { const c = p.room.cells[k]; if (sunny((c % W) + 0.5, ((c / W) | 0) + 0.5, 0, sun) != null) inRoom = true; }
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
    if (sunNow.up) for (let c = 0; c < N; c++) if (sunny((c % W) + 0.5, ((c / W) | 0) + 0.5, 0, sunNow) != null) sunCells[c] = 1;
    sunNow.beds = furn.filter((p) => p.face).map((p) => ({ id: p.f.id, face: p.face, ...(sunNow.up ? faceSun(p.face, sunNow) : { lit: false, eyes: false }) }));
  }

  // ---- route to the bath ----
  let bathPath = null;
  const wc = toilets.find((t) => t.room && /Bath/.test(t.room.tag));
  if (wc && nav4) {
    const z = wc.zones.find((z) => z.side === 'front'); const R = z.hard || wc.fp;
    bathPath = pathTo(nav4, R);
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
      rm.turn = fitsSquare(rm, roomOf, occ, W, H, side, true);
      if (!rm.turn) add({ key: `access:turn:${rm.name}`, level: 'soft', tag: 'access', rule: 'turning', msg: `${rm.name} has no 60 in turning circle`, at: centre(rm, W) });
    }
  }

  // ---- metrics ----
  const gross = N * CELL_FT * CELL_FT;
  const circulation = rooms.filter((r) => r.tag === 'Hall').reduce((a, r) => a + r.area, 0);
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
  const header = `${br ? br + 'BR' : 'Studio'} / ${ba}BA`;

  labelRooms(rooms, roomOf, occ, W, H);
  const hard = checks.filter((c) => c.level === 'hard').length, soft = checks.length - hard;
  return {
    W, H, vE, hE, roomOf, rooms, doors, furn, occ, checks, hard, soft, solids, rays, bathPath, pinch, day,
    nav4, navWC, header, entryRoom, site, sunNow, sunCells,
    metrics: { gross, circulation, efficiency: (gross - circulation) / gross, newRisers, stacksUsed: used.size, wetRooms: wetRooms.length, br, ba },
  };
}

function centre(rm, W) {
  return { x: (rm.minI + rm.maxI + 1) / 2, y: (rm.minJ + rm.maxJ + 1) / 2 };
}

function fitsSquare(rm, roomOf, occ, W, H, k, needFree) {
  const P = prefix2(W, H, (i, j) => (roomOf[j * W + i] === rm.id && (!needFree || occ[j * W + i] < 0) ? 1 : 0));
  for (let j = rm.minJ; j + k <= rm.maxJ + 1; j++) for (let i = rm.minI; i + k <= rm.maxI + 1; i++) if (P(i, j, i + k, j + k) === k * k) { rm.turnAt = { x: i + k / 2, y: j + k / 2, r: k / 2 }; return true; }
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
  const { W, H, PO, PV, PH } = ctx;
  const PW = W - k + 1, PHh = H - k + 1;
  if (PW <= 0 || PHh <= 0) return null;
  const ok = new Uint8Array(PW * PHh);
  for (let j = 0; j < PHh; j++) for (let i = 0; i < PW; i++)
    ok[j * PW + i] = PO(i, j, i + k, j + k) === 0 && PV(i + 1, j, i + k, j + k) === 0 && PH(i, j + 1, i + k, j + k) === 0 ? 1 : 0;
  const par = new Int32Array(PW * PHh).fill(-2), order = [];
  for (const [i, j] of starts) {
    if (i < 0 || j < 0 || i >= PW || j >= PHh) continue;
    const p = j * PW + i; if (ok[p] && par[p] === -2) { par[p] = -1; order.push(p); }
  }
  for (let h = 0; h < order.length; h++) {
    const p = order[h], i = p % PW, j = (p / PW) | 0;
    const nb = [i + 1 < PW ? p + 1 : -1, i > 0 ? p - 1 : -1, j + 1 < PHh ? p + PW : -1, j > 0 ? p - PW : -1];
    for (const n of nb) if (n >= 0 && ok[n] && par[n] === -2) { par[n] = p; order.push(n); }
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
  return { k, PW, par, order, cover };
}

export function pathTo(nav, R) {
  const { k, PW, par, order } = nav;
  for (const p of order) {
    const i = p % PW, j = (p / PW) | 0;
    if (i < R.x + R.w && i + k > R.x && j < R.y + R.h && j + k > R.y) {
      const path = []; let c = p;
      while (c >= 0) { path.push({ i: c % PW, j: (c / PW) | 0 }); c = par[c]; }
      return path.reverse();
    }
  }
  return null;
}

function labelRooms(rooms, roomOf, occ, W, H) {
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
    rm.label = { x: (bc % W) + 0.5, y: ((bc / W) | 0) + 0.5 };
  }
}
