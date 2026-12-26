// stairs_random.js: random stairs, the same ones every time, for src/stairparts.js to build and src/stairclash.js to judge (2026-12-22).
//   node tests/bench/stairs_random.js 1 1000 --procs 2        seeds 1 to 1000, shared out over two processes; exit code 1 if a part is not sound
//     -v            every seed that is not good, on a line of its own        --json     the tally as JSON
//     --only U,on   only the stairs that have all of these (words of `covers`)          --show 17   the data of one stair, and nothing run
//     --from FILE   another maker of parts than src/stairparts.js (a file that gives partsOfStair), to try this file itself
//   import { randomStair, judge, tally, report } from it, for a page
//
// It writes stairs as data only (docs/geometry/STAIRS.md, section 1) and knows nothing of how they are made. A seed gives the same stair always.
// What the seeds are drawn from (the share of each is counted in the tally):
//   shape     straight, L, U, several (3 or 4 runs, any turn), bent, on (runs that carry on without a landing, straight into bent), line (a free line, its radius changing all along, S or one way),
//             mixed (a free line, a landing, a straight run), spiral (inside radius 2 to 8 in), over (a stair that passes over itself, bent or a free line)
//   widths    flared at the foot, narrowing, or uneven left and right; 24 to 72 in, up to 5 ft a side at a flared foot
//   build     both holds, both undersides, waists 5 to 12 in, a finish or none, open risers, shadow gaps, light; side walls and rails on none, one or both sides with every cap, end and way of holding; thickEnd, endUp,
//             past, groove, back; walls that run on past the foot (away) or close on themselves (closed)
//   storey    80 to 240 in, slabs 8 to 16 in; turned and moved anywhere; some straight ones have a wall of the room 2 in beside them
// Not drawn here: a guard of the floor above, openings of a shape of their own (the opening is the one the plan gives), `foot` and `head` (the page gives them no values).
//
// `trouble` says what stands against a stair before anybody has built it, worked out here from its line and widths alone: it runs into itself, it bends tighter than its own half width, a wall that
// runs on goes through the steps. Such a stair may be refused. One refused with no trouble known is counted apart: refusing is not a way to pass.
// `missing`: what was asked for and is not among the parts, with no word said about it. Leaving things out is not a way to pass either.

const CELL = 6, TAU = 2 * Math.PI, r4 = (x) => +x.toFixed(4);
const dice = (seed) => { let s = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b) >>> 0; const f = () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; for (let i = 0; i < 4; i++) f();
  return { f, in: (a, b, q = 0) => { const x = a + (b - a) * f(); return q ? +(Math.round(x / q) * q).toFixed(6) : x; }, int: (a, b) => a + Math.floor(f() * (b - a + 1)), of: (l) => l[Math.floor(f() * l.length)], maybe: (p) => f() < p, sign: () => (f() < 0.5 ? -1 : 1) }; };
export const KINDS = ['straight', 'L', 'U', 'several', 'bent', 'on', 'line', 'line', 'mixed', 'spiral', 'spiral', 'over'];

// a line walked from (0, 0) along +a, inches, its bend at share t of the way given by k(t): points every half inch or so, { p, d, s }
function walked(len, k, steps = Math.max(40, Math.ceil(len * 2))) { const out = [{ p: [0, 0], d: 0, s: 0 }], h = len / steps; let x = 0, y = 0, d = 0; for (let i = 0; i < steps; i++) { const m = d + k(i / steps) * h / 2, e = d + k((i + 0.5) / steps) * h; x += Math.cos(m) * h; y += Math.sin(m) * h; d = e; out.push({ p: [x, y], d, s: (i + 1) * h }); } return out; }
const some = (W, n) => Array.from({ length: n + 1 }, (_, i) => W[Math.round(i / n * (W.length - 1))].p.map((x) => r4(x / CELL)));
const put = (f, p) => { const c = Math.cos(f.d), s = Math.sin(f.d); return [f.a + p[0] * c - p[1] * s, f.b + p[0] * s + p[1] * c]; };
// two convex rings share more than a hair
const hit = (A, B) => { for (const [P, Q] of [[A, B], [B, A]]) for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], n = [b[1] - a[1], a[0] - b[0]], l = Math.hypot(...n); if (l < 1e-9) continue; const on = (R) => R.map((p) => (p[0] * n[0] + p[1] * n[1]) / l), u = on(P), v = on(Q); if (Math.max(...u) < Math.min(...v) + 0.3 || Math.max(...v) < Math.min(...u) + 0.3) return false; } return true; };

export function randomStair(seed) {
  const g = dice(seed), covers = [], cover = (...w) => { for (const x of w) if (!covers.includes(x)) covers.push(x); }, trouble = [], bad = (x) => { if (!trouble.includes(x)) trouble.push(x); };
  const kind = KINDS[seed % KINDS.length]; cover(kind);
  let rise = kind === 'over' ? g.in(170, 240, 0.5) : g.in(80, 240, 0.5), width = g.in(24, 72, 1); const maxR = g.of([7, 7.75, 7.75, 8.25]), N = Math.max(2, Math.ceil(rise / maxR - 1e-9)), R = rise / N, tread = kind === 'spiral' ? g.in(8, 10.5, 0.25) : g.in(9, 14, 0.25), turn = g.sign();
  if (kind === 'spiral' || kind === 'over') width = g.in(24, 48, 1); if (rise > 200) cover('tall'); if (rise < 96) cover('low');
  const S = () => ({ thick: g.of([1.5, 2, 3, 4, 6, 8, 10]), up: g.in(6, 44, 1), mat: g.of(['plaster', 'stone', 'wood', 'steel']), cap: g.of(['round', 'flat', 'soft']), end: g.of(['round', 'square']), past: g.maybe(0.5) ? 0 : g.in(1, 24, 1) });
  const wear = g.maybe(0.75) ? g.of(['l', 'r', 'lr', 'lr', 'lr']) : '', side = { l: wear.includes('l') ? S() : null, r: wear.includes('r') ? S() : null }; if (side.l && side.r && g.maybe(0.5)) { side.r = { ...side.l }; }
  const thick = Math.max(side.l?.thick || 0, side.r?.thick || 0);

  // ---------- its runs ----------
  const half = width / 2, runs = [], strips = [], at = { a: 0, b: 0, d: 0 }; let done = 0;
  // one run of n risers from where the last one ended, bending as k says (1 / inches at a share of the way); line: written down as points
  const run = (n, k = null, { line = false, wide = null, going = tread } = {}) => {
    const len = (n - 1) * going, W = walked(len, k || (() => 0)), o = { a: +(at.a / CELL).toFixed(9), b: +(at.b / CELL).toFixed(9), d: +at.d.toFixed(9), n };
    if (line) { let bend = 0; for (let i = 1; i < W.length; i++) bend += Math.abs(W[i].d - W[i - 1].d); o.line = { pts: some(W, Math.max(2, Math.min(24, Math.round(Math.max(len / 70, bend / 0.7))))) }; } else if (k) o.c = +(k(0) * CELL).toFixed(9);
    if (wide) o.wide = wide; runs.push(o);
    const w = (t) => { if (!wide) return [half, half]; let i = 1; while (i < wide.length - 1 && wide[i].t < t) i++; const A = wide[i - 1], B = wide[i], q = Math.max(0, Math.min(1, (t - A.t) / (B.t - A.t))); return [A.l + (B.l - A.l) * q, A.r + (B.r - A.r) * q]; };
    for (let j = 0; j < n - 1; j++) { const e = [0, 1].map((i) => { const t = (j + i) / (n - 1), q = W[Math.round(t * (W.length - 1))], [l, r] = w(t), f = { a: at.a, b: at.b, d: at.d }, s = [-Math.sin(q.d), Math.cos(q.d)], b = k ? k(Math.min(0.999, t)) : 0, L = b < 0 ? Math.min(l, -1 / b - 2) : l, M = b > 0 ? Math.min(r, 1 / b - 2) : r; if ((b < 0 && l > -1 / b - 1.99) || (b > 0 && r > 1 / b - 1.99)) bad('bends tighter than its half width'); return [put(f, [q.p[0] - s[0] * L, q.p[1] - s[1] * L]), put(f, [q.p[0] + s[0] * M, q.p[1] + s[1] * M])]; }); strips.push({ P: [e[0][0], e[1][0], e[1][1], e[0][1]], z: (done + j + 1) * R, k: runs.length - 1, j: done + j }); }
    const e = W[W.length - 1], p = put(at, e.p); at.a = p[0]; at.b = p[1]; at.d += e.d; done += n;
  };
  const step = (a, b, d = 0) => { const p = put(at, [a, b]); at.a = p[0]; at.b = p[1]; at.d += d; };
  const share = (k) => { const c = Array(k).fill(2); let left = N - 2 * k; if (left < 0) return share(k - 1); while (left-- > 0) c[g.int(0, k - 1)]++; return c; };
  const wides = () => { const how = g.of(['flared', 'narrowing', 'uneven', '', '']); if (!how) return null; cover(how); const q = (x) => Math.max(12, Math.round(x * 4) / 4), f = g.in(1.3, 2.2), cap = 60;
    if (how === 'flared') return [{ t: 0, l: Math.min(cap, q(half * f)), r: Math.min(cap, q(half * (g.maybe(0.5) ? f : 1.1))) }, { t: g.in(0.25, 0.6, 0.05), l: half, r: half }, { t: 1, l: half, r: half }]; if (how === 'narrowing') return [{ t: 0, l: half, r: half }, { t: 1, l: q(half * 0.65), r: q(half * 0.65) }];
    return [0, g.in(0.2, 0.45, 0.05), g.in(0.55, 0.8, 0.05), 1].map((t) => ({ t, l: q(half * g.in(0.75, 1.5)), r: q(half * g.in(0.75, 1.5)) })); };
  const most = (w) => (w ? Math.max(...w.map((x) => Math.max(x.l, x.r))) : half);
  // a bend that changes all the way: never tighter than `least` inches; one way round, or first one way and then the other
  const free = (least, len, over = false) => { const lim = Math.min(1 / least, 7 / len), a = over ? g.in(0.8, 1) : g.in(0.15, 0.9), b = over ? g.in(0.8, 1) : g.in(0.15, 0.9), s = !over && g.maybe(0.35); if (s) cover('S'); const m = over ? 1 : g.in(0.5, 1); return (t) => turn * lim * m * (s ? a * Math.cos(Math.PI * t) : a + (b - a) * (3 * t * t - 2 * t * t * t)); };
  const line = (n, over = false) => { cover('free line'); const w = wides(), len = (n - 1) * tread, k = free(g.maybe(0.12) ? most(w) * 0.4 : most(w) + g.in(4, 60), len, over); run(n, k, { line: true, wide: w }); };
  const uGap = () => { const x = g.maybe(0.15) ? g.in(0, 2 * thick, 0.5) : 2 * thick + g.in(0, 24, 0.5); if (x < 2 * thick) bad('no room for the side walls between two runs'); return x; };
  if (kind === 'straight') run(N, null, { wide: g.maybe(0.4) ? wides() : null });
  else if (kind === 'L') { const [a, b] = share(2); run(a); if (b) { step(half, turn * half, turn * Math.PI / 2); run(b); } }
  else if (kind === 'U') { const [a, b] = share(2); run(a); if (b) { step(0, turn * (width + uGap()), turn * Math.PI); run(b); } }
  else if (kind === 'several') { const c = share(g.int(3, 4)); c.forEach((n, i) => { if (i) { const s = g.maybe(0.7) ? turn : -turn, w = g.of(['L', 'L', 'on', 'skew', 'U']); if (w === 'L') step(half, s * half, s * Math.PI / 2); else if (w === 'on') { cover('landing straight on'); step(g.in(30, 60, 1), 0); } else if (w === 'U') step(0, s * (width + uGap()), s * Math.PI); else { cover('skew landing'); const d = g.in(0.3, 1.3); step(half * Math.sin(d) + 6, s * half * (1 - Math.cos(d)), s * d); } } run(n); }); }
  else if (kind === 'bent') { const len = (N - 1) * tread, r = Math.max(half + g.in(4, 120), len / 5.6); run(N, () => turn / r); }
  else if (kind === 'on') { const c = share(g.int(2, 3)); c.forEach((n, i) => { if (i) step(tread, 0); const r = Math.max(half + g.in(6, 100), n * tread / 4); run(n, (i + (seed >> 4)) % 2 ? () => turn / r : null); }); }
  else if (kind === 'line') line(N);
  else if (kind === 'mixed') { const [a, b] = share(2); if (g.maybe(0.5)) { line(a); step(g.in(36, 60, 1), 0, g.in(-0.6, 0.6)); run(b); } else { run(a); step(half, turn * half, turn * Math.PI / 2); line(b); } }
  else if (kind === 'spiral') { const pole = g.of([2, 2, 3, 5, 8]); if (pole === 2) cover('2 in pole'); run(N, () => turn / (half + pole)); }
  else { const len = (N - 1) * tread, r = Math.min(half + g.in(4, 20), len / 7.6); if (g.maybe(0.5)) run(N, () => turn / Math.max(r, half + 2.01)); else { cover('free line'); run(N, (t) => turn / (Math.max(r, half + 4) * (1 + 0.25 * t)), { line: true }); } }
  if (runs[1]?.wide && kind === 'mixed' && Math.abs(runs[1].d) > 1.2) { const w = runs[1].wide[0], x = (turn > 0 ? w.r : w.l) - half; if (x > 8) bad('the foot of the next run reaches back over the one before it'); }
  if (runs.some((r) => r.line) && g.maybe(0.1)) { const q = runs.find((r) => r.line); if (runs.length === 1) { q.line.pts = [q.line.pts[0], [r4((N - 1) * tread / CELL), 0]]; strips.length = 0; cover('line of two points'); } }

  // ---------- how it is made ----------
  const build = { hold: g.maybe(0.65) ? 'slab' : 'strings', under: g.maybe(0.7) ? 'smooth' : 'stepped', waist: g.in(5, 12, 0.5) }; cover(build.hold, build.under);
  const mats = ['stone', 'wood', 'concrete', 'steel'];
  if (g.maybe(0.85)) { const f = build.finish = { mat: g.of(mats), tread: g.of([0.75, 1, 1.25, 1.5, 2]), riser: g.of([0.5, 0.75, 1]), nose: g.of([0, 0.5, 0.75, 1, 1.25]), round: 0 }; f.round = g.of([0, 0.125, 0.25, f.tread / 2]); if (build.hold === 'strings' && g.maybe(0.5)) { f.riser = 0; cover('open risers'); } else if (g.maybe(0.4)) { f.gap = { h: g.of([0.25, 0.5, 0.75]), d: g.of([0.25, 0.375, 0.5]) }; cover('shadow gap'); } } else { build.finish = null; cover('no finish'); }
  const rail = (s) => ({ prof: g.of([{ k: 'round', w: 1.5, h: 1.5 }, { k: 'round', w: 2, h: 2 }, { k: 'oval', w: 2, h: 1.25 }, { k: 'flat', w: 2, h: 0.375 }, { k: 'drawn', w: 2, h: 2, pts: [[-1, 0], [-0.6, -0.4], [0.6, -0.4], [1, 0], [0.7, 1.2], [-0.7, 1.2]] }]), up: g.in(30, 42, 1), off: g.in(1.5, 3, 0.25), end: g.of(['down', 'wall', 'straight']), hold: s ? g.of(['brackets', 'brackets', 'posts', 'top']) : g.of(['posts', 'posts', 'top', 'brackets']), every: g.in(24, 48, 1), mat: g.of(['steel', 'wood']) });
  build.side = side; const rl = g.maybe(0.6) ? g.of(['l', 'r', 'lr', 'lr']) : ''; build.rail = { l: rl.includes('l') ? rail(side.l) : null, r: rl.includes('r') ? rail(side.r) : null };
  build.light = g.maybe(0.25) ? { l: g.maybe(0.6), r: g.maybe(0.6), w: g.of([0.375, 0.5]), warm: g.of([2700, 3000]) } : null; if (build.light && !build.light.l && !build.light.r) build.light.l = true; if (build.light) cover('light');
  for (const x of ['l', 'r']) { const s = side[x], q = build.rail[x], sg = x === 'l' ? -1 : 1; if (q) cover(`rail ${q.hold}`, `rail ${q.end}`, `rail ${q.prof.k}`); if (!s) continue; side[x] = build.side[x] = s; cover('side', `cap ${s.cap}`, `end ${s.end}`);
    if (g.maybe(0.35)) { s.thickEnd = r4(s.thick * g.of([1.25, 1.5, 2])); cover('thickEnd'); } if (g.maybe(0.35)) { s.endUp = g.in(4, 40, 1); cover('endUp'); } if (s.thick >= 3 && g.maybe(0.35)) { s.groove = { w: g.of([0.25, 0.5, 0.75]), d: g.of([0.25, 0.5, 1]), at: g.in(0.5, s.thick - 1.5, 0.25) }; cover('groove'); } if (g.maybe(0.3)) { s.back = { mat: g.of(['steel', 'wood']), thick: g.of([0.0625, 0.125, 0.5, 1]) }; cover('back'); }
    if (s.past) cover('past');
    if (g.maybe(0.35)) { // it runs on past the foot, from the middle of the wall's own foot, back the way the stair came
      delete s.past; s.past = 0; const w0 = runs[0].wide?.[0], b0 = sg * ((w0 ? w0[x] : half) + s.thick / 2), closes = g.maybe(0.25), rr = Math.max(s.thick * 2 + 6, g.in(24, 90)), out = -sg * (closes || g.maybe(0.75) ? 1 : -1), len = closes ? TAU * rr : g.in(30, 260), kk = closes ? () => 1 / rr : ((m, q) => (t) => m * Math.sin(Math.PI * Math.min(1, 0.15 + t)) * (1 + q * t))(1 / rr, g.in(-0.6, 0.4));
      const W = walked(len, (t) => out * kk(t)), n = closes ? 12 : g.int(2, 6), pts = some(W, n).map(([a, b]) => [r4(-a), r4(b0 / CELL - b)]); if (closes) pts[n] = [...pts[0]]; s.on = { pts, up: g.in(4, 40, 1) }; cover('on wall', closes ? 'closed' : 'away');
      for (let i = 12; i < W.length; i += 6) { if (closes && i > W.length * 0.75) break; const [a, b] = [-W[i].p[0], b0 - W[i].p[1]], h = s.thick / 2, Q = [[a - h, b - h], [a + h, b - h], [a + h, b + h], [a - h, b + h]]; if (strips.some((q) => q.z < s.up + 24 && hit(q.P, Q))) { bad('a wall that runs on goes through the steps'); break; } } } }
  if (side.l?.on && side.r?.on) { const [A, B] = [side.l, side.r].map((s) => s.on.pts.map((p) => p.map((x) => x * CELL))), need = (side.l.thick + side.r.thick) / 2; if (A.some((p, i) => i && B.some((q, j) => j && Math.hypot(p[0] - q[0], p[1] - q[1]) < need + 12))) bad('the two walls that run on meet'); }
  // asked for against itself: nothing there to hold it
  for (const x of ['l', 'r']) if (build.rail[x] && !side[x] && build.rail[x].hold !== 'posts') bad('a handrail on a side wall that is not there');
  if (build.light && !build.finish && build.hold === 'slab' && ['l', 'r'].some((x) => build.light[x] && !side[x])) bad('light under nosings that are not there');
  if (build.hold === 'strings' && (kind === 'U' || kind === 'several') && runs.some((r, i) => i && Math.abs(Math.cos(r.d - runs[i - 1].d) + 1) < 1e-6 && Math.abs(Math.hypot(r.a - runs[i - 1].a - Math.cos(runs[i - 1].d) * (runs[i - 1].n - 1) * tread / CELL, r.b - runs[i - 1].b - Math.sin(runs[i - 1].d) * (runs[i - 1].n - 1) * tread / CELL) * CELL - width) < 2.6)) bad('no room for the stringers between two runs');
  for (let i = 0; i < strips.length && !trouble.includes('runs into itself'); i++) for (let j = i + 3; j < strips.length; j++) { const A = strips[i], B = strips[j], dz = B.z - A.z, tall = Math.max(side.l?.up || 0, side.r?.up || 0, build.rail.l?.up || 0, build.rail.r?.up || 0); if (dz < build.waist * 1.3 + 2 * R + tall && hit(A.P, B.P)) { bad('runs into itself'); break; } }

  const st = { id: `r${seed}`, x: g.in(-200, 200, 0.5), y: g.in(-200, 200, 0.5), a: g.maybe(0.4) ? g.of([0, 0.25, 0.5, 0.75]) * TAU : +g.in(0, TAU).toFixed(6), width, tread, riser: maxR, shape: 'runs', runs, side: 1, mat: g.of(mats), rail: { l: false, r: false, h: 36, mat: 'steel', kind: 'posts' }, build };
  const slab = g.of([8, 10, 12, 16]), room = [];
  if (kind === 'straight' && !runs[0].wide && !side.l?.on && !side.r?.on && g.maybe(0.35)) { cover('a wall beside it'); const e = half + Math.max(side.r?.thick || 0, side.r?.thickEnd || 0) + (side.r?.back?.thick || 0) + (build.hold === 'strings' ? 1.25 : 0) + 2, L = N * tread + 24, u = [Math.cos(st.a), Math.sin(st.a)], P = (a, b) => [st.x + (u[0] * a - u[1] * b) / CELL, st.y + (u[1] * a + u[0] * b) / CELL], ring = [P(-48, e), P(L, e), P(L, e + 5), P(-48, e + 5)];
    room.push({ id: 'room wall', v: [...ring.map((p) => [...p, 0]), ...ring.map((p) => [...p, rise - slab])], t: [[0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7], [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5], [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7]] }); }
  return { seed, kind, st, rise, slab, walls: room, covers, trouble };
}

// ---------- one stair built and judged ----------
const kindsOf = (parts) => { const m = {}; for (const p of parts) m[p.part] = (m[p.part] || 0) + 1; return m; };
// asked for and not there. A stair may come in pieces of any number, so this only finds what is wholly left out.
// One stand-in is taken: a handrail that was to have posts and hangs on brackets, when it says that the steps are too narrow for a post (the inside of a spiral). Without the brackets, or without the words, its posts are missing
export function missingOf(q, pl, parts, said = '') {
  const b = q.st.build, k = kindsOf(parts), out = [], n = (x) => k[x] || 0, sides = [b.side.l, b.side.r].filter(Boolean), rails = [b.rail.l, b.rail.r].filter(Boolean);
  if (b.finish && n('tread') < pl.steps.length) out.push('treads'); if (b.finish?.riser && n('riser') < pl.n - 1) out.push('risers'); if (!b.finish && !n('tread') && !n('waist')) out.push('steps'); if (b.hold === 'slab' && !n('waist')) out.push('waist'); if (b.hold === 'strings' && !n('stringer')) out.push('stringers');
  if (pl.landings.length && !n('landing')) out.push('landings'); if (n('sidewall') < sides.length) out.push('side walls'); if (n('handrail') < rails.length) out.push('handrails'); if (rails.some((r) => r.hold === 'brackets') && !n('bracket')) out.push('brackets'); if (rails.some((r) => r.hold === 'posts') && !n('post') && !(n('bracket') && /too narrow .*for posts/.test(said))) out.push('posts'); if (b.light && !n('lightstrip')) out.push('light');
  const c = Math.cos(q.st.a), s = Math.sin(q.st.a), W = parts.filter((p) => p.part === 'sidewall' || p.part === 'cap'); for (const x of sides) if (x.on) { const [a, e] = x.on.pts[x.on.pts.length >> 1], [z, w] = x.on.pts.at(-1), near = (a, e) => { const P = [q.st.x + c * a - s * e, q.st.y + s * a + c * e], d = (x.thick * 2 + 12) / CELL; return W.some((p) => p.v.some((v) => Math.hypot(v[0] - P[0], v[1] - P[1]) < d)); }; if (!near(a, e) || !near(z, w)) { out.push('the wall that runs on'); break; } }
  return out;
}
export function judge(q, { stairPlan, partsOfStair, clashesOf }) {
  const r = { seed: q.seed, covers: q.covers, trouble: q.trouble }, now = () => performance.now(); let pl, got, t = now();
  try { pl = stairPlan(q.st, q.rise, q.slab); } catch (e) { return { ...r, state: 'threw', say: `the plan: ${e.message}`, where: String(e.stack).split('\n')[1]?.trim() }; }
  if (pl?.say && !pl.steps) return { ...r, state: 'refused', say: pl.say };
  const slab = { z0: q.rise - q.slab, z1: q.rise, rings: pl.wells || [pl.outline] }, ctx = { slab, guards: [], walls: q.walls, floor: 0 };
  try { got = partsOfStair(pl, ctx); } catch (e) { return { ...r, state: 'threw', say: `the parts: ${e.message}`, where: String(e.stack).split('\n')[1]?.trim() }; }
  r.made = now() - t; if (!got?.parts?.length) return { ...r, state: got?.say ? 'refused' : 'silent', say: got?.say || 'no parts and no reason' };
  t = now(); let c; try { c = clashesOf(got.parts, { ...ctx, walk: pl.walk, width: q.st.width }); } catch (e) { return { ...r, state: 'threw', say: `the check: ${e.message}`, where: String(e.stack).split('\n')[1]?.trim() }; }
  const pair = (a, b) => [a, b].sort().join(' + '), said = `${got.say || ''} ${(got.notes || []).map((x) => x.say || x).join(' ')}`.trim();
  return { ...r, state: 'built', checked: now() - t, n: got.parts.length, tris: got.parts.reduce((s, p) => s + p.t.length, 0), notes: said, missing: missingOf(q, pl, got.parts, said), sound: !c.clashes.length && !c.open.length && !c.flicker.length && !c.unsure.length,
    clashes: c.clashes.map((x) => ({ k: pair(x.ka, x.kb), depth: x.depth, volume: x.volume, say: x.say, at: x.at })), open: c.open.map((x) => ({ k: `${x.part}: ${x.why}`, say: x.say, at: x.at })), flicker: c.flicker.map((x) => ({ k: pair(x.ka, x.kb), depth: x.width, say: x.say, at: x.at })), unsure: c.unsure.map((x) => ({ k: x.say })), thin: c.thin.map((x) => ({ k: x.part })), head: c.head && { value: c.head.value, low: c.head.low, blocks: c.head.blocks, over: c.head.over }, say: c.say };
}

// ---------- all of them together ----------
export function tally(rows) {
  const T = { stairs: rows.length, built: 0, sound: 0, refused: 0, refusedForNothing: 0, silent: 0, threw: 0, reasons: {}, errors: {}, clashes: {}, open: {}, flicker: {}, unsure: {}, thin: {}, missing: {}, head: { nothing: 0, clear: 0, low: 0, stops: 0, least: null, seeds: [] }, covers: {}, parts: 0, tris: 0, made: 0, madeMost: 0, checked: 0, checkedMost: 0 };
  const count = (m, k, seed, deep = null) => { const e = m[k] || (m[k] = { stairs: 0, n: 0, most: 0, seeds: [], last: null }); e.n++; if (deep > e.most) e.most = deep; if (e.last !== seed) { e.stairs++; e.last = seed; if (e.seeds.length < 5) e.seeds.push(seed); } };
  for (const r of rows) {
    for (const c of r.covers) { const e = T.covers[c] || (T.covers[c] = { of: 0, refused: 0, sound: 0 }); e.of++; if (r.state === 'refused') e.refused++; if (r.sound) e.sound++; }
    if (r.state === 'refused') { T.refused++; if (!r.trouble.length) T.refusedForNothing++; count(T.reasons, `${r.say.replace(/\d+(\.\d+)?/g, '#')}${r.trouble.length ? '' : '   [no trouble known]'}`, r.seed); continue; } if (r.state === 'silent') { T.silent++; count(T.errors, r.say, r.seed); continue; } if (r.state === 'threw') { T.threw++; count(T.errors, `${r.say} ${r.where || ''}`, r.seed); continue; }
    T.built++; if (r.sound) T.sound++; T.parts += r.n; T.tris += r.tris; T.made += r.made; T.checked += r.checked; T.madeMost = Math.max(T.madeMost, r.made); T.checkedMost = Math.max(T.checkedMost, r.checked);
    for (const k of ['clashes', 'open', 'flicker', 'unsure', 'thin']) for (const x of r[k]) count(T[k], x.k, r.seed, x.depth); for (const m of r.missing) count(T.missing, `${m}${r.notes ? ' (something was said)' : ''}`, r.seed);
    const h = r.head; if (!h || h.value == null) T.head.nothing++; else { T.head[h.blocks ? 'stops' : h.low ? 'low' : 'clear']++; if (h.blocks && T.head.seeds.length < 8) T.head.seeds.push(r.seed); if (T.head.least == null || h.value < T.head.least) T.head.least = h.value; }
  }
  // a stair that stops a person is told apart: it is the stair as drawn, not its parts, that is wrong. The app shows it red all the same
  T.good = T.built > 0 && T.sound === T.built && !T.threw && !T.silent && !Object.keys(T.missing).length; return T;
}
export function report(T) {
  const pc = (a, b) => `${b ? Math.round(1000 * a / b) / 10 : 0} %`, L = [`${T.stairs} stairs: ${T.built} built, ${T.sound} of them sound; ${T.refused} refused (${pc(T.refused, T.stairs)}), ${T.refusedForNothing} with no trouble known; ${T.threw} threw, ${T.silent} gave nothing and no reason`];
  const list = (name, m, unit = '') => { const E = Object.entries(m).sort((a, b) => b[1].stairs - a[1].stairs); if (E.length) L.push(`${name}:`, ...E.slice(0, 25).map(([k, e]) => `  ${String(e.stairs).padStart(4)}  ${k}${e.most ? `, most ${+e.most.toFixed(3)} in${unit}` : ''}   seeds ${e.seeds.join(' ')}`)); else if (T.built && name !== 'errors') L.push(`${name}: none`); };
  list('refused', T.reasons); list('errors', T.errors); list('clashes', T.clashes, ' deep'); list('open', T.open); list('flicker', T.flicker, ' wide'); list('could not be decided', T.unsure); list('triangles of no area', T.thin); list('asked for and not there', T.missing);
  const h = T.head; if (T.built) L.push(`headroom: ${h.nothing} nothing overhead, ${h.clear} of 80 in or more, ${h.low} under 80, ${h.stops} stop a person of 5 ft 8 in${h.least == null ? '' : `; least ${h.least} in`}${h.seeds.length ? `   seeds ${h.seeds.join(' ')}` : ''}`, `${Math.round(T.parts / T.built)} parts, ${Math.round(T.tris / T.built)} triangles a stair; ${Math.round(T.made / T.built)} ms to make (most ${Math.round(T.madeMost)}), ${Math.round(T.checked / T.built)} ms to check (most ${Math.round(T.checkedMost)})`);
  L.push('covered (stairs, refused, sound):', '  ' + Object.entries(T.covers).sort((a, b) => b[1].of - a[1].of).map(([k, e]) => `${k} ${e.of}/${e.refused}/${e.sound}`).join(', ')); return L.join('\n');
}

if (typeof process !== 'undefined' && process.argv?.[1]?.endsWith('stairs_random.js')) {
  const A = process.argv.slice(2), opt = (k) => { const i = A.indexOf(k); return i < 0 ? null : A.splice(i, 2)[1]; }, flag = (k) => { const i = A.indexOf(k); if (i >= 0) A.splice(i, 1); return i >= 0; };
  const show = opt('--show'), procs = +(opt('--procs') || 1), from = opt('--from'), only = opt('--only')?.split(','), json = flag('--json'), rows = flag('--rows'), v = flag('-v'), [a, b] = [+(A[0] || 1), +(A[1] || A[0] || 50)];
  if (show) console.log(JSON.stringify(randomStair(+show), null, 1));
  else {
    let R = []; const url = await import('node:url'), file = from ? url.pathToFileURL((await import('node:path')).resolve(from)).href : new URL('../../src/stairparts.js', import.meta.url).href;
    if (procs > 1) { const { spawn } = await import('node:child_process'), args = [...(from ? ['--from', from] : []), ...(only ? ['--only', only.join()] : [])];
      // every process takes blocks of seeds by turns, so that the slow ones are shared
      const one = (k) => new Promise((yes, no) => { const c = spawn(process.execPath, [url.fileURLToPath(import.meta.url), a, b, '--rows', '--slice', `${k}/${procs}`, ...args], { stdio: ['ignore', 'pipe', 'inherit'] }); let s = ''; c.stdout.on('data', (d) => { s += d; }); c.on('close', (e) => { try { yes(s.trim().split('\n').filter(Boolean).map((x) => JSON.parse(x))); } catch (x) { no(new Error(`process ${k} ended with ${e}`)); } }); });
      R = (await Promise.all(Array.from({ length: procs }, (_, k) => one(k)))).flat().sort((x, y) => x.seed - y.seed);
    } else {
      const sl = opt('--slice')?.split('/').map(Number); let make; try { make = await import(file); } catch (e) { console.error(`${file} could not be loaded: ${e.message}`); process.exit(2); }
      const { stairPlan } = await import('../../src/stairs.js'), { clashesOf } = await import('../../src/stairclash.js');
      for (let s = a; s <= b; s++) { if (sl && Math.floor((s - a) / 5) % sl[1] !== sl[0]) continue; const q = randomStair(s); if (only && !only.every((w) => q.covers.includes(w))) continue; const r = judge(q, { stairPlan, partsOfStair: make.partsOfStair, clashesOf }); if (rows) console.log(JSON.stringify(r)); else R.push(r); }
    }
    if (!rows) {
      if (v) for (const r of R) if (!r.sound || r.missing?.length) console.log(`${r.seed}  ${r.state}${r.say ? `: ${r.say}` : ''}${r.trouble.length ? `  [${r.trouble.join('; ')}]` : ''}${r.missing?.length ? `  not there: ${r.missing.join(', ')}` : ''}${[...(r.clashes || []), ...(r.open || []), ...(r.flicker || [])].slice(0, 4).map((x) => `\n      ${x.say}  at ${x.at}`).join('')}`);
      const T = tally(R); console.log(json ? JSON.stringify(T) : report(T)); process.exitCode = T.good ? 0 : 1;
    }
    process.exit();      // csg.js holds a clock of 15 s that would keep node waiting
  }
}
