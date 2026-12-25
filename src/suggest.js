// Feasible bands, "why is this wall here", and ghost forks (nearby moves that score better).
import { analyze, frameOf } from './analyze.js';
import { applyOp, stamp, cloneState, wallRange } from './model.js';
import { isAxis, floorOf } from './walls.js';
import { CATALOG, place } from './catalog.js';

export function score(A) {
  const below = A.checks.filter((c) => c.below).length;      // code advice (only when it is on) never outweighs a geometry problem
  return A.hard * 1000 + below * 120 + (A.soft + A.counts.code - below) * 60 + A.metrics.newRisers * 250 + A.metrics.circulation * 0.5;
}

// Positions a wall can slide to without inverting the walls joined to it.
export function slideRange(s, id) {
  const w = s.walls[id], r = wallRange(w);
  const F = frameOf(s), o = r.v ? F.ox : F.oy;
  let lo = o + 1, hi = o + (r.v ? F.W : F.H) - 1;
  for (const o of Object.values(floorOf(s).walls)) {
    if (o === w) continue;
    const or = wallRange(o);
    if (or.v === r.v || !(or.c >= r.lo && or.c <= r.hi)) continue;
    for (const e of [1, 2]) {
      const key = r.v ? 'x' + e : 'y' + e, other = r.v ? 'x' + (3 - e) : 'y' + (3 - e);
      if (o[key] === r.c) { if (o[other] < r.c) lo = Math.max(lo, o[other] + 1); else hi = Math.min(hi, o[other] - 1); }
    }
  }
  return { lo, hi, cur: r.c, v: r.v, mid: (r.lo + r.hi) / 2 };
}

export function feasibleBand(s, id, opts = {}) {
  const R = slideRange(s, id), out = [];
  for (let p = R.lo; p <= R.hi; p++) {
    const t = cloneState(s); applyOp(t, { t: 'moveWall', id, to: p, arcs: 2 });
    const A = analyze(t, opts);
    out.push({ pos: p, hard: A.hard, soft: A.soft + A.counts.code, keys: new Map(A.checks.map((c) => [c.key, c])) });
  }
  return { ...R, cells: classify(out) };
}
function classify(out) {
  const minHard = Math.min(...out.map((o) => o.hard));
  const minSoft = Math.min(...out.filter((o) => o.hard === minHard).map((o) => o.soft));
  for (const o of out) o.cls = o.hard > minHard ? 'red' : o.soft > minSoft ? 'amber' : 'green';
  return out;
}

// The same band without blocking the page: positions nearest the wall first, a few milliseconds at a time.
// near(band) runs once the wall's own place and its two neighbours are known, done(band) when all are.
export function bandLater(s, id, opts, { near, done, delay = 120, budgetMs = 8 }) {
  const R = slideRange(s, id), todo = [], out = []; let timer, i = 0, told = false;
  for (let p = R.lo; p <= R.hi; p++) todo.push(p);
  todo.sort((a, b) => Math.abs(a - R.cur) - Math.abs(b - R.cur));
  const step = () => {
    const t0 = performance.now();
    while (i < todo.length && performance.now() - t0 < budgetMs) {
      const t = cloneState(s); applyOp(t, { t: 'moveWall', id, to: todo[i++], arcs: 2 });
      const A = analyze(t, opts || {}); out.push({ pos: todo[i - 1], hard: A.hard, soft: A.soft + A.counts.code, keys: new Map(A.checks.map((c) => [c.key, c])) });
      if (!told && (i >= 3 || i === todo.length)) { told = true; near({ ...R, cells: classify(out.slice()) }); }
    }
    if (i < todo.length) timer = setTimeout(step, 4); else done({ ...R, cells: classify(out).sort((a, b) => a.pos - b.pos) });
  };
  timer = setTimeout(step, delay);
  return () => clearTimeout(timer);
}

// What breaks or gets fixed one grid step either way.
export function wallWhy(band) {
  const at = (p) => band.cells.find((c) => c.pos === p);
  const here = at(band.cur); if (!here) return null;
  const side = (p) => {
    const o = at(p); if (!o) return { blocked: true, breaks: [], fixes: [] };
    return {
      breaks: [...o.keys.values()].filter((c) => !here.keys.has(c.key)),
      fixes: [...here.keys.values()].filter((c) => !o.keys.has(c.key)),
    };
  };
  return { minus: side(band.cur - 1), plus: side(band.cur + 1), cls: here.cls };
}

// Candidate small moves around the current plan; scored in idle chunks.
export function candidateMoves(s) {
  const moves = [];
  for (const w of Object.values(floorOf(s).walls)) {
    if (!isAxis(w)) continue;   // ghost forks slide square walls only
    const R = slideRange(s, w.id);
    for (let d = -6; d <= 6; d++) {
      const to = R.cur + d; if (!d || to < R.lo || to > R.hi) continue;
      const inches = Math.abs(d) * 6, dir = R.v ? (d > 0 ? 'right' : 'left') : (d > 0 ? 'down' : 'up');
      moves.push({ op: { t: 'moveWall', id: w.id, to }, el: w.id, label: `Move wall ${inches} in ${dir}` });
    }
  }
  for (const f of Object.values(s.furn)) {
    const name = CATALOG[f.type].name;
    for (const [dx, dy, dir] of [[1, 0, 'right'], [-1, 0, 'left'], [0, 1, 'down'], [0, -1, 'up']]) for (const n of [1, 2, 3, 4, 6]) {
      moves.push({ op: { t: 'moveFurn', id: f.id, type: f.type, x: f.x + dx * n, y: f.y + dy * n, rot: f.rot }, el: f.id, label: `Move ${name.toLowerCase()} ${n * 6} in ${dir}` });
    }
    for (const r of [1, 2, 3]) moves.push({ op: { t: 'moveFurn', id: f.id, type: f.type, x: f.x, y: f.y, rot: (f.rot + r) % 4 }, el: f.id, label: `Turn ${name.toLowerCase()} ${r * 90} degrees` });
    // pieces with a back (beds, sofas, desks...): turn, then set the back against the nearest wall behind
    if (['bed', 'sofa', 'desk', 'storage'].includes(CATALOG[f.type].tag)) for (const r of [1, 2, 3]) {
      const m = turnToWall(s, f, (f.rot + r) % 4);
      if (m) moves.push({ op: { t: 'moveFurn', id: f.id, type: f.type, ...m }, el: f.id, label: `Turn ${name.toLowerCase()} ${r * 90} degrees, back to the wall` });
    }
  }
  for (const d of Object.values(s.doors)) {
    if (!d.up) for (const [sw, hg] of [[-d.swing, d.hinge], [d.swing, 1 - d.hinge]]) moves.push({ op: { t: 'setDoor', id: d.id, set: { swing: sw, hinge: hg } }, el: d.id, label: 'Flip a door' });
  }
  return moves;
}

const BACK = [[0, -1], [1, 0], [0, 1], [-1, 0]];
function blocked(s, R) {
  if (!s.shell.open && (R.x < 0 || R.y < 0 || R.x + R.w > s.shell.w || R.y + R.h > s.shell.h)) return true;
  return Object.values(floorOf(s).walls).filter(isAxis).some((w) => { const r = wallRange(w); return r.v ? r.c > R.x && r.c < R.x + R.w && r.hi > R.y && r.lo < R.y + R.h : r.c > R.y && r.c < R.y + R.h && r.hi > R.x && r.lo < R.x + R.w; });
}
// Turn about the centre, then slide backwards until the back meets a wall.
export function turnToWall(s, f, rot) {
  const p0 = place(f), g = { ...f, rot }, q = place(g);
  g.x = Math.round(f.x + p0.cx - q.cx); g.y = Math.round(f.y + p0.cy - q.cy);
  const [bx, by] = BACK[rot];
  let last = null;
  for (let n = -12; n <= 40; n++) {
    const h = { ...g, x: g.x + bx * n, y: g.y + by * n };
    if (blocked(s, place(h).fp)) { if (last) break; continue; }
    last = h;
  }
  return last ? { x: last.x, y: last.y, rot } : null;
}

// Runs the search in small slices so the editor stays responsive. Returns a cancel function.
export function ghostForks(s, base, onDone, budgetMs = 8, opts = {}) {
  const moves = candidateMoves(s), baseScore = score(base), best = new Map();
  let i = 0, cancelled = false;
  const baseKeys = new Set(base.checks.map((c) => c.key));
  const step = () => {
    if (cancelled) return;
    const t0 = performance.now();
    while (i < moves.length && performance.now() - t0 < budgetMs) {
      const m = moves[i++];
      const t = cloneState(s); applyOp(t, stamp(m.op));
      const A = analyze(t, opts), sc = score(A);
      if (sc < baseScore - 1) {
        const prev = best.get(m.el);
        if (!prev || sc < prev.score) {
          const keys = new Set(A.checks.map((c) => c.key));
          best.set(m.el, { ...m, score: sc, gain: baseScore - sc,
            fixes: base.checks.filter((c) => !keys.has(c.key)).map((c) => c.msg),
            adds: A.checks.filter((c) => !baseKeys.has(c.key)).map((c) => c.msg),
            risers: A.metrics.newRisers - base.metrics.newRisers });
        }
      }
    }
    if (i < moves.length) setTimeout(step, 0);
    else onDone([...best.values()].filter((b) => b.adds.length === 0 || b.fixes.length > b.adds.length).sort((a, b) => b.gain - a.gain).slice(0, 3));
  };
  setTimeout(step, 0);
  return () => { cancelled = true; };
}
