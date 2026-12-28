// stairpull.js: a stair drawn along the line people walk, and pulled into shape (docs/geometry/STAIRS.md, section 6). Pointer and numbers only: what can be built is said by
// stairline.js and stairparts.js, and every change is a setStair like any other. The plan (app.js) hands its pointer over here first; what is not ours goes on as before.
//
//   drawing   ui.stairDraft = { runs, pts }: click along, click the last point again (a double-click) or press Enter at the top. It goes all the way up, after any runs drawn before it
//   in plan   handles of the stair that is picked: 'pt' a point of its line, 'wide' the edge at a share of the line, 'on' a point of a wall that runs on past the foot,
//             'tail' the round end of a side wall, where such a wall starts, 'land' the middle of a landing (it moves along the stair), 'deep' its far edge. `add`: pulled out of the line or the
//             edge itself, where there is no dot yet. A line with landings in it is still one line here (stairfix.js, unlanded): its dots are pulled as if they were not there
//   in 3D     one arrow at a time, on the dot nearest the pointer: how high a side wall or a handrail is, how thick the slab
//   warnings  what passes through what (stairclash.js), worked out on a processor core of its own (stairwork.js) after an edit, and kept for each stair as it was asked about
import { RULES } from './rules.js';
import { fmtIn, parseLength } from './units.js';
import { stairPlan, wellOf, evenWide } from './stairs.js';
import { partsFor } from './stairdraw.js';
import { curveOf, layoutOf, lineFrom, nearest, runPoint, halfAt, wayAt, stretched } from './stairline.js';
import { builtLevel } from './built.js';
import { union } from './walls.js';
import { shapesOf } from './carve.js';
import { boxOf } from './solids.js';
import { wordOf } from './shapes.js';
import { looksOf, flared, bodyOf, FIRST } from './stairkinds.js';
import { unlanded, relanded, cutSet, withLanding, changed, lacks, narrower } from './stairfix.js';
import { climbOf, onClimb } from './stairslide.js';

const CELL = 6, r6 = (x) => +x.toFixed(6), sub = (a, b) => [a[0] - b[0], a[1] - b[1]], add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1], far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), dirOf = (a) => [Math.cos(a), Math.sin(a)], right = (d) => [-d[1], d[0]], angOf = (d) => Math.atan2(d[1], d[0]), inches = (t) => (/^\s*\d+(\.\d+)?\s*$/.test(t) ? parseFloat(t) : parseLength(t)?.inches ?? NaN);
const STEP = RULES.stairSize.tread, WIDE = RULES.stairSize.width[1], SIDE = { l: 'left', r: 'right' }, SHARES = [0, 0.5, 1];

// ---------- the stair as places in the plan, and back ----------
// where its runs stand: s, the way it sets off (ang), and the points of its line, if it has one
export const placed = (st) => { const U = dirOf(st.a), V = right(U); return st.runs.map((r) => { const s = add(add([st.x, st.y], U, r.a), V, r.b), ang = st.a + (r.d || 0), x = dirOf(ang), y = right(x); return { r, s, ang, P: r.line ? r.line.pts.map(([a, b]) => add(add(s, x, a), y, b)) : null }; }); };
// the set of a setStair that puts the runs there. A line that changed sets off its own way again; the walls that run on stay where they are, but their first point goes with the foot
export function stored(st, W) {
  const Q = W.map((w) => { if (!w.new) return w; const f = lineFrom(w.P); return { ...w, s: [f.x, f.y], ang: f.a, line: f.line }; }), o = Q[0].s, a = Q[0].ang, U = dirOf(a), V = right(U), loc = (p) => { const q = sub(p, o); return [r6(dot(q, U)), r6(dot(q, V))]; }, turn = (d) => +Math.atan2(Math.sin(d), Math.cos(d)).toFixed(9);
  const runs = Q.map((w, k) => { const [x, y] = k ? loc(w.s) : [0, 0]; return { ...w.r, a: x, b: y, d: k ? turn(w.ang - a) : 0, ...(w.line ? { line: { ...w.r.line, ...w.line } } : {}) }; }), set = { x: r6(o[0]), y: r6(o[1]), a, runs };
  const S = st.build?.side; if (S && ['l', 'r'].some((x) => S[x]?.on)) { const U0 = dirOf(st.a), V0 = right(U0), side = { ...S }; for (const x of ['l', 'r']) if (S[x]?.on) side[x] = { ...S[x], on: { ...S[x].on, pts: S[x].on.pts.map((p, i) => (i ? loc(add(add([st.x, st.y], U0, p[0]), V0, p[1])) : p)) } }; set.build = { ...st.build, side }; } return set;
}
// the runs after k go where its end goes, as one piece
function carried(W, k, f, e, we) { const dA = angOf(we) - angOf(f.we), c = Math.cos(dA), s = Math.sin(dA), go = (p) => { const q = sub(p, f.e); return [e[0] + q[0] * c - q[1] * s, e[1] + q[0] * s + q[1] * c]; }; return W.map((w, j) => (j > k ? { ...w, s: go(w.s), ang: w.ang + dA } : w)); }
// run k along other points
function lined(st, pl, k, P) { const c = curveOf(P); if (!c) return null; const e = c.at(c.L), W = placed(st); W[k] = { ...W[k], P, new: true }; return stored(st, carried(W, k, pl.frames[k], e.p, e.d)); }
// a tread typed or turned: a line that was drawn is made longer or shorter about its start, and what comes after goes along
export function treadSet(st, pl, v) {
  if (!st.runs?.some((r) => r.line) || !pl) return { tread: v }; let q = st, p = pl; st.runs.forEach((r, k) => { if (!r.line) return; const f = p.frames[k], j = (v / CELL) * (f.n - 1) / f.L, W = placed(q), g = stretched(r.line, j), U = dirOf(W[k].ang), V = right(U), P = g.pts.map(([a, b]) => add(add(W[k].s, U, a), V, b)); q = { ...q, ...lined(q, p, k, P) }; p = { frames: p.frames.map((x, i) => (i > k ? { ...x, ...moved(q, i, x) } : x)) }; });
  const set = { tread: v, x: q.x, y: q.y, a: q.a, runs: q.runs }; if (q.build !== st.build) set.build = q.build; return set;
}
const moved = (st, i, f) => { const w = placed(st)[i], dA = w.ang - angOf(f.w), c = Math.cos(dA), s = Math.sin(dA), q = sub(f.e, f.s); return { s: w.s, w: dirOf(w.ang), e: [w.s[0] + q[0] * c - q[1] * s, w.s[1] + q[0] * s + q[1] * c], we: [f.we[0] * c - f.we[1] * s, f.we[0] * s + f.we[1] * c] }; };
// a width typed or turned: a foot that opens out stays as much wider than the rest as it was
export function widthSet(st, v) { const d = (v - st.width) / 2; return !st.runs?.some((r) => r.wide) || !d ? { width: v } : { width: v, runs: st.runs.map((r) => (r.wide ? { ...r, wide: r.wide.map((w) => ({ ...w, l: Math.max(3, w.l + d), r: Math.max(3, w.r + d) })) } : r)) }; }
// what keeps a stair with a line, widths or a make of its own from being built, in plain words
export function wrongWith(pl, whole = false) {
  if (!pl?.frames) return null; const f = pl.frames.find((q) => q.line && q.n > 1), T = f && (f.L * CELL) / (f.n - 1), at = (v) => fmtIn(Math.ceil(v)); if (f && T < STEP[0]) return `Too short: ${f.n - 1} treads need a line of ${at(STEP[0] * (f.n - 1))} or more`; if (f && T > STEP[1]) return `Too long: ${f.n - 1} treads reach ${at(STEP[1] * (f.n - 1))} at most`;
  return pl.say || (whole && pl.build ? partsFor(pl).say : null) || null;
}

// the same beside the pointer, where there is no room for a long one: the whole of it stands in the tray
const brief = (t) => { const a = t.split(/[.:] /)[0]; return a.length <= 56 ? a : 'Cannot be built like this'; };

// ---------- the tool ----------
// the drawn shapes (shapes.js) a stair could run into, as the check wants them: plan cells and inches up. A floor that is laid up to the stair, and what a hollow holds, give way by themselves
const cellsOf = new WeakMap();
const solidsNear = (pl, shapes) => shapes.flatMap(({ m, up = 0, name }) => {
  const X = pl.outline.map((p) => p[0] * CELL), Y = pl.outline.map((p) => p[1] * CELL), B = boxOf(m), by = 30; if (B.lo[0] > Math.max(...X) + by || B.hi[0] < Math.min(...X) - by || B.lo[1] > Math.max(...Y) + by || B.hi[1] < Math.min(...Y) - by || B.lo[2] + up > pl.rise + 60 || B.hi[2] + up < -1) return [];
  const K = cellsOf.get(m) || cellsOf.set(m, new Map()).get(m); if (!K.has(up)) K.set(up, { v: m.v.map(([x, y, z]) => [x / CELL, y / CELL, z + up]), t: m.t.map(([a, b, c]) => [a, b, c]) }); return [{ ...K.get(up), name }];
});
export const shapesNear = (state, up = 0) => (Object.keys(state?.shapes || {}).length ? shapesOf(state).bodies : []).filter((b) => !b.hide && b.as !== 'fill' && !b.mesh.rough && b.mesh.t.length && !(b.as === 'floor' && b.ids.some((i) => state.shapes[i]?.fit))).map((b) => ({ m: b.mesh, up, name: b.name || state.shapes[b.id]?.name || (b.as === 'floor' ? 'A floor laid right through' : `A ${wordOf(b)}`) }));
// a long text as a short one, so that what was asked can be remembered without keeping all of it
const markOf = (t) => { let a = 0x811c9dc5, b = 0x1b873593; for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); a = Math.imul(a ^ c, 0x01000193); b = Math.imul(b ^ c, 0x5bd1e995) + (b >>> 13); } return `${t.length}.${a >>> 0}.${b >>> 0}`; };
export class StairPull {
  // S: the planner (api of app.js). H: what the run by run tool knows: look(), need(), left(), draft(runs), starts()
  constructor(S, H) { this.S = S; this.H = H; this.d = null; this.why = null; this.hot = null; this.known = new Map(); this.raf = 0; }
  get in3d() { return !!this.S.ui.in3d; } get free() { return this.S.ui.tool === 'stair' && !!this.S.ui.stairFree; } get px() { return 1 / this.S.view.scale; }
  get id() { const L = this.S.ids(); return L.length === 1 && this.S.state.stairs?.[L[0]]?.shape === 'runs' ? L[0] : null; } get st() { return this.S.state.stairs[this.id]; }
  plan(now = true) { const id = this.id; return (id && ((now ? this.S.solved : this.S.A)?.stairs || []).find((x) => x.id === id)) || null; }
  get mine() { const id = this.id, q = id && this.S.now.stairs?.[id]; return !!q && (!!q.build || q.runs.some((r, k) => r.line || (r.wide && !(r.wide.length === 1 && evenWide(q, k))) || r.flow)); }      // a stair as they always were keeps the handles it had, also where one flight is wider than another
  tell() { this.S.trayStair?.(); } saying(pl) { return wrongWith(pl); }
  // once a frame, however fast the pointer goes
  soon(f) { this.job = f; this.raf ||= requestAnimationFrame(() => { this.raf = 0; const g = this.job; this.job = null; g?.(); }); }
  now() { const g = this.job; this.job = null; g?.(); }

  // ----- drawing -----
  look() { const d = this.H.look(), b = d.build === undefined ? looksOf(FIRST) : d.build ? { build: d.build, flare: d.kind ? looksOf(d.kind).flare : null } : {}; return { d, build: b.build || null, flare: b.flare || null }; }
  // the stair with the look in hand: how it is made, and a foot that opens out as far as there is room for it
  dressed(st, look = this.look()) {
    const { build, flare, d } = look, q = { ...st, ...(build ? { build, mat: bodyOf(build, st.mat) } : {}) }, plan = (x) => stairPlan(x, this.S.rise(), this.S.over()); if (flare) for (const j of [1, 0.6, 0.3]) { const x = { ...q, runs: q.runs.map((r, k) => (k ? r : { ...r, wide: flare(d.width / 2, j) })) }, pl = plan(x); if (!pl.say) return { st: x, pl }; } return { st: q, pl: plan(q) };
  }
  // the stair these points make, all the way up: { st, pl, say }
  made(P) {
    const D = this.S.ui.stairDraft, n = Math.max(2, this.H.left()), f = lineFrom(P), run = { s: P[0], w: dirOf(f.a), n, line: f.line }, look = this.look(), { st, pl } = this.dressed(this.H.draft([...(D?.runs || []), run]), D?.runs.length ? { ...look, flare: null } : look); st.id = pl.id = 'ghost'; return { st, pl, say: wrongWith(pl) };
  }
  // the first click near a straight wall: the stair stands against it, with all of its side. A foot that opens out needs its room, and is left where it is
  against(q) {
    const { d, build: B, flare } = this.look(), A = this.S.A || this.S.solved; if (flare || !A?.geo) return null; const out = !B ? 0 : B.hold === 'strings' ? +B.string?.thick || 1.25 : Math.max(+B.side?.l?.thick || 0, +B.side?.r?.thick || 0), half = (d.width / 2 + out) / CELL; let best = null;
    for (const g of A.geo.walls.values()) { if (g.P.length !== 2) continue; const [a, b] = g.P, e = sub(b, a), l = Math.hypot(...e), u = [e[0] / l, e[1] / l], n = right(u), w = sub(q, a), t = dot(w, u), y = dot(w, n), k = g.t / 2 + half, o = Math.abs(Math.abs(y) - k); if (t < 0 || t > l || o > Math.max(8 * this.px, 0.35 * half) || (best && o > best.o)) continue; const s = Math.round(t * 2) / 2, p = add(add(a, u, s), n, Math.sign(y) * k); best = { o, x: r6(p[0]), y: r6(p[1]), kind: 'end', label: 'Against the wall' }; } return best;
  }
  hover(p, at = true) {
    const { ui } = this.S, D = ui.stairDraft, q = [p.x, p.y]; ui.stairGhost = ui.hover = null;      // a stair already there under the pointer is not to be moved now, so nothing is said of it
    if (!D?.pts?.length) {
      const c = D?.runs.length ? this.H.starts().filter((s) => s.say !== 'Carry on, no landing').map((s) => ({ ...s, k: far(s.p, q) })).sort((a, b) => a.k - b.k)[0] : null, on = c && c.k < Math.max(this.H.look().width / CELL * 0.45, 10 * this.px) ? c : null, sn = on ? { x: on.p[0], y: on.p[1], kind: 'end', label: on.say } : (!D?.runs.length && this.against(q)) || this.S.snapOn(p);
      ui.snap = sn; this.cur = [sn.x, sn.y]; if (D?.runs.length) ui.stairGhost = stairPlan({ id: 'ghost', ...this.H.draft(D.runs) }, this.S.rise(), this.S.over(), { draft: true }); this.why = null; ui.stairTip = { at: this.cur, text: D?.runs.length ? `${this.H.left()} risers to go: click where the next run starts` : `${this.H.need()} risers to the level above: click where the climb starts` }; this.S.paintNow(); return;
    }
    const last = D.pts[D.pts.length - 1]; if (at && far(q, last) < Math.max(0.35, 8 * this.px)) at = false; const sn = at ? this.S.snapOn(p, last) : { x: last[0], y: last[1] }, to = [sn.x, sn.y], on = far(to, last) > 0.35; ui.snap = at ? sn : null; this.cur = to; const P = on ? [...D.pts, to] : D.pts;
    if (P.length < 2) { ui.stairTip = { at: to, text: 'Now click along the way people walk' }; this.why = null; this.S.paintNow(); return; }
    const m = this.made(P), f = m.pl.frames[m.pl.frames.length - 1], T = (f.L * CELL) / (f.n - 1), want = this.H.look().tread, more = (want - T) * (f.n - 1), was = this.why; this.why = m.say; ui.stairGhost = m.pl; ui.stairTip = { at: [to[0], to[1] - 20 * this.px], bad: !!m.say, text: (m.say && brief(m.say)) || `${m.pl.n} risers, ${fmtIn(T).replace(/^0′-/, '')} a step${more > 3 ? ` · ${fmtIn(Math.round(more))} more for ${want}″` : ''}` }; if (was !== this.why) this.tell(); this.S.paintNow();
  }
  click(p) {
    const { ui } = this.S; this.job = null; if (!ui.stairDraft) ui.stairDraft = { runs: [] }; const D = ui.stairDraft; if (D.start || D.cur || D.end) D.start = D.cur = D.end = null; this.hover(p); const L = D.pts || [];
    if (L.length && far(this.cur, L[L.length - 1]) < Math.max(0.35, 6 * this.px)) { if (L.length > 1) this.finish(); return; }      // the last point again: that is the top
    D.pts = [...L, this.cur]; this.hover(p); this.tell();
  }
  back() { const { ui } = this.S, D = ui.stairDraft; if (!D?.pts?.length) return false; D.pts.pop(); if (!D.pts.length && !D.runs.length) ui.stairDraft = null; const c = this.cur; if (c) this.hover({ x: c[0], y: c[1] }); this.tell(); return true; }
  finish() {
    const { ui } = this.S, D = ui.stairDraft, P = D?.pts || []; if (P.length < 2) { if (D?.runs.length && !P.length) return false; this.S.toast('Click where it arrives as well, then press Enter'); return true; }
    const { st, pl, say } = this.made(P), no = say || wrongWith(pl, true); if (no) { this.why = no; this.S.toast(no); this.hover({ x: P[P.length - 1][0], y: P[P.length - 1][1] }, false); this.tell(); return true; }
    const id = this.S.rid().replace(/^sh/, 'st'), _ = null; ui.stairDraft = null; ui.stairGhost = ui.snap = ui.stairTip = null; this.why = null; this.fresh = true;      // the double-click that made it is not one on its top dot, however long making it took
    if (!this.S.commit(this.added(st, id))) return true;
    this.S.setTool('select'); this.S.select([id]); this.S.toast(`Stair: ${pl.n} risers, ${pl.n - 1} treads of ${fmtIn(pl.T).replace(/^0′-/, '')}. Pull its dots to change it`); this.tell(); return true;
  }

  // another of the four looks for a stair that stands there: how it is made, and the foot that goes with it, unless somebody gave it widths of its own
  kindSet(st, k) {
    const { build, flare } = looksOf(k), plain = (r) => { const { wide, ...q } = r; return q; }, own = !!st.runs[0].wide; const set = { build, ...(build && bodyOf(build, st.mat) !== st.mat ? { mat: bodyOf(build, st.mat) } : {}) }; if (flare && !own) { for (const j of [1, 0.6, 0.3]) { const runs = st.runs.map((r, i) => (i ? r : { ...r, wide: flare(st.width / 2, j) })); if (!this.S.planFor({ ...st, build, runs }).say) { set.runs = runs; break; } } }
    else if (!flare && own && JSON.stringify(st.runs[0].wide) === JSON.stringify([1, 0.6, 0.3].map((j) => looksOf(FIRST).flare(st.width / 2, j)).find((w) => JSON.stringify(w) === JSON.stringify(st.runs[0].wide)))) set.runs = st.runs.map((r, i) => (i ? r : plain(r))); return set;
  }
  // how wide it is at the first riser: what widens towards it keeps its shape
  footSet(st, v) {
    const W = st.runs[0].wide, h0 = st.width / 2, over = W ? W[0].l + W[0].r - st.width : 0, k = over ? (v - st.width) / over : 0, e = (x) => Math.max(3, Math.round((h0 + (x - h0) * k) * 8) / 8), wide = Math.abs(v - st.width) < 0.5 ? null : Math.abs(over) < 0.5 ? flared(v / st.width - 1, h0) : W.map((w) => (w.t > 0.6 ? w : { t: w.t, l: e(w.l), r: e(w.r) }));
    return { runs: st.runs.map((r, i) => { if (i) return r; const { wide: _, ...q } = r; return wide ? { ...q, wide } : q; }) };
  }
  // a new stair in one step, with what addStair does not carry
  added(st, id) { const { build, riser, id: _, ...q } = st; return { t: 'batch', ops: [{ t: 'addStair', ...q, id }, ...(build || riser ? [{ t: 'setStair', id, set: { ...(build ? { build } : {}), ...(riser ? { riser } : {}) } }] : [])], label: 'Drew a stair' }; }

  // ----- the handles in the plan -----
  // where a side wall stands on the floor at the first riser, and where it ends
  footOf(pl, x) { const w = pl.build && layoutOf(pl).side[x]; if (!w) return null; const N = w.N.filter((q) => !q.out); let b = N[0]; for (const q of N) if (Math.abs(q.s) < Math.abs(b.s)) b = q; const e = w.N[0]; return { at: mix(b.i, b.o, 0.5), end: mix(e.i, e.o, 0.5), th: b.th, w }; }
  onPts(st, x) { const L = st.build?.side?.[x]?.on?.pts, U = dirOf(st.a), V = right(U); return L ? L.map((p) => add(add([st.x, st.y], U, p[0]), V, p[1])) : null; }
  handles(pl = this.plan(), st = this.id && this.S.now.stairs?.[this.id]) {
    if (!pl?.frames || !st || !this.mine) return []; const H = [], u = unlanded(st, pl) || { st, pl, cuts: st.runs.map(() => []) };
    placed(u.st).forEach((w, k) => w.P?.forEach((p, i) => { if (!this.over(pl, p)) H.push({ kind: 'pt', k, i, p, last: w.P.length - 1 }); }));
    for (const l of pl.landings) { const f = pl.frames[l.run], g = pl.frames[l.run + 1]; if (climbOf(pl, l.run)) H.push({ kind: 'land', k: l.run, p: l.flow ? l.flow.at(l.flow.L / 2).p : mix(f.e, g.s, 0.5) }, ...(l.flow ? [{ kind: 'deep', k: l.run, p: g.s }] : [])); }
    pl.frames.forEach((f, k) => { for (const [i, t] of (st.runs[k].wide?.map((w) => w.t) || (k && pl.landings.some((l) => l.flow && l.run === k - 1) ? SHARES.slice(1) : SHARES)).entries()) { const h = halfAt(f, t * f.L); H.push({ kind: 'wide', k, i, t, side: 'l', p: runPoint(f, t * f.L, -h[0]) }, { kind: 'wide', k, i, t, side: 'r', p: runPoint(f, t * f.L, h[1]) }); } });
    if (!pl.say) for (const x of ['l', 'r']) { const F = this.footOf(pl, x), P = this.onPts(st, x); if (P) P.forEach((p, i) => { if (i) H.push({ kind: 'on', x, i, p }); }); else if (F) H.push({ kind: 'tail', x, p: F.end }); } return H;
  }
  over(pl, p) { return pl.landings.some((l) => l.flow && l.flow.pts.some((q, i, all) => i && far(q, p) + far(all[i - 1], p) < far(q, all[i - 1]) + 0.4)); }      // on the way over a landing: its own dots are there
  // what the pointer would take hold of there
  hit(p, tol = 9 * (this.S.reach || 1)) {
    if (!this.id || !this.mine || this.S.ui.tool !== 'select' || this.in3d) return null; const q = [p.x, p.y], t = tol * this.px, pl = this.plan(); if (!pl) return null; let best = null; const RANK = { pt: 0, on: 0, land: 0, deep: 0.1, tail: 0.15, wide: 0.3 };
    for (const h of this.handles(pl)) { const d = far(h.p, q) / t + RANK[h.kind]; if (far(h.p, q) < t && (!best || d < best.d)) best = { ...h, d }; } if (best) return best;
    const n = nearest(pl, q), f = n && pl.frames[n.run], y = n?.y, l = 6 * (this.S.reach || 1) * this.px; if (!n) return null;
    if (f.line && n.u > 0.02 && n.u < 0.98 && n.d < l) return { kind: 'pt', add: true, k: n.run, t: n.t, p: runPoint(f, n.t) };
    if (n.u > 0.02 && n.u < 0.98) for (const [side, h, s] of [['l', n.half[0], -1], ['r', n.half[1], 1]]) if (Math.abs(y * s - h) < l) return { kind: 'wide', add: true, k: n.run, side, t: n.u, p: runPoint(f, n.t, s * h) };
    if (!pl.say) for (const x of ['l', 'r']) { const F = this.st.build?.side?.[x]?.on && this.footOf(pl, x); if (!F) continue; const N = F.w.N.filter((z) => z.out).map((z) => mix(z.i, z.o, 0.5)); let b = Infinity, at = 0; N.forEach((z, i) => { const d = far(z, q); if (d < b) { b = d; at = i; } }); if (b < Math.max(l, F.th / 2)) return { kind: 'on', add: true, x, p: N[at], j: at, N }; }
    return null;
  }
  hint(p) { const h = this.hit(p); const was = this.hot; this.hot = h; if (!h) { if (was) this.S.paintSoon(); return null; } return { x: p.x, y: p.y, text: h.kind === 'land' ? 'pull to move the landing along · double-click takes it out' : h.kind === 'deep' ? 'pull to make the landing deeper' : h.kind === 'tail' ? 'pull to run this wall on' : h.kind === 'wide' ? `${h.add ? 'pull the edge out here' : 'pull to widen'} · Shift both sides` : h.add ? 'pull to add a dot' : h.kind === 'pt' && (h.i === 0 || h.i === h.last) ? `pull the ${h.i ? 'top' : 'foot'}` : 'pull to bend · double-click takes it away' }; }
  down(p, e) {
    this.fresh = false; const h = this.hit(p); if (!h) return false; const pl = this.plan(), st = this.st; if (st.lock) { this.S.toast('Locked. Press L to unlock it.'); return true; } this.d = { ...h, st, pl, grab: sub(h.p, [p.x, p.y]) }; this.why = null; return true;
  }
  // the set this pull makes with the pointer at p
  setAt(d, p, { alt = false, shift = false } = {}) {
    const { st, pl } = d, T = (x, g = 1) => (alt ? Math.round(x * 8) / 8 : Math.round(x / g) * g);
    if (d.kind === 'wide') {
      const f = pl.frames[d.k], tl = d.t * f.L, s = d.side === 'l' ? -1 : 1, y = dot(sub(add([p.x, p.y], d.grab), runPoint(f, tl)), right(wayAt(f, tl))) * s * CELL; this.S.ui.snap = null; return this.widened(d, clamp(T(y), 3, WIDE), shift);
    }
    if (d.kind === 'land' || d.kind === 'deep') {
      const q = (d.climb ||= climbOf(pl, d.k)); if (!q) return null; const { riser, past } = onClimb(st, pl, q, add([p.x, p.y], d.grab)); this.S.ui.snap = null; if (d.kind === 'land') return this.slid(d, q, riser);
      const v = clamp(T(past * CELL, 1), 12, 600); d.at = `landing ${fmtIn(v)} deep`; return this.kept(st, cutSet(st, pl, d.k, { D: v / CELL }));
    }
    const sn = d.typed ? p : this.S.snapOn(p, null, d.kind === 'on' || d.kind === 'tail' ? { also: [d.foot ||= this.footOf(pl, d.x)?.at].filter(Boolean) } : {}); this.S.ui.snap = d.typed ? null : sn; const b = [sn.x, sn.y]; d.to = b;
    if (d.kind === 'pt') {
      const u = unlanded(st, pl), z = u && u.pl !== pl ? u : { st, pl }, back = (set) => { if (!set || z.pl === pl) return set; const q = { ...z.st, ...set }, on = relanded(q, this.S.planFor(q), u.cuts); return on && changed(st, { ...q, ...on }); }, k = d.add && z.pl !== pl ? u.at[d.k].m : d.k;
      const W = placed(z.st), P = W[k].P.map((q) => [...q]), f = z.pl.frames[k]; if (k > 0 && !d.add && d.i === 0) { const m = sub(b, P[0]); return back(stored(z.st, W.map((w, j) => (j < k ? w : { ...w, s: add(w.s, m) })))); }
      if (d.add) P.splice(this.after(f, P, d.t + (z.pl !== pl ? u.at[d.k].off : 0)), 0, b); else P[d.i] = b; for (let i = 1; i < P.length; i++) if (far(P[i], P[i - 1]) < 0.35) return null; return back(lined(z.st, z.pl, k, P));
    }
    const S = st.build.side[d.x], U = dirOf(st.a), V = right(U), loc = (q) => { const z = sub(q, [st.x, st.y]); return [r6(dot(z, U)), r6(dot(z, V))]; }; let on;
    if (d.kind === 'tail') { if (far(b, d.foot || this.footOf(pl, d.x).at) < 2) return null; on = { pts: [loc((d.foot ||= this.footOf(pl, d.x).at)), loc(b)], up: Math.min(24, S.up || 24) }; }
    else { const pts = S.on.pts.map((q) => [...q]); if (d.add) { const L = this.onPts(st, d.x), near = L.map((q) => { let k = 0, m = Infinity; d.N.forEach((z, i) => { const v = far(z, q); if (v < m) { m = v; k = i; } }); return k; }); let i = 1; while (i < pts.length && near[i] > d.j) i++; pts.splice(i, 0, loc(b)); } else pts[d.i] = loc(b); on = { ...S.on, pts }; }      // N runs from the far end to the foot
    return { build: { ...st.build, side: { ...st.build.side, [d.x]: { ...S, on } } } };
  }
  // the landing of a pull put after a riser of its climb. Where nothing can be built with it there it stays at the last riser before where it can, and says why (d.stop). whole: its parts are made as well
  slid(d, q, want, whole = false) {
    const { st, pl } = d, S = this.S, N = pl.n, known = (d.tried ||= new Map()), to = clamp(want, q.i0 + 2, q.i1 - 2), at = (i) => { let e = known.get(i); if (!e) { const set = i === q.i ? { runs: st.runs } : this.kept(st, cutSet(st, pl, d.k, { riser: i })), z = set && S.planFor({ ...st, ...set }); known.set(i, (e = { set, z, no: i === q.i ? null : z ? wrongWith(z) : 'there is no room for it' })); } if (whole && !e.whole && !e.no) { e.whole = true; e.no = i === q.i ? null : wrongWith(e.z, true); } return e; };
    let i = to, no = null; while (i !== q.i && at(i).no) { no = at(i).no; i += Math.sign(q.i - i); } const e = at(i), end = want !== to && !no; if (!e.set) return null;
    // no code rule stops it (CLAUDE.md, geometry and code); but steps that get narrower with it than they ought to be are not passed over
    const thin = e.z && narrower(d.lacks ||= lacks(pl), e.z) ? lacks(e.z) : null, short = no && no.replace(/^The /, 'the ').split(/[.:] /)[0]; d.stop = no && `The landing goes no further than riser ${i}: ${no.replace(/^The /, 'the ')}`; d.at = `after riser ${i} of ${N}${no ? ` · no further: ${short.length > 60 ? 'the stair cannot be built like that' : short}` : end ? ' · two risers are the least on each side' : thin ? ` · steps only ${fmtIn(Math.floor((thin[0] > 0.05 ? RULES.stairWinderNarrow.value - thin[0] : RULES.stairWinderWalk.value - thin[1]) * 4) / 4)} deep ${thin[0] > 0.05 ? 'at their narrow end' : 'a foot from their narrow end'}` : ''}`; return e.set;
  }
  // only what is other than it was: a pull that changes nothing is none
  kept(st, set) { const s = set && changed(st, { ...st, ...set }); return s && Object.keys(s).length ? s : set && { runs: st.runs }; }
  // a landing in a free line set by typing, how deep it is or after how many risers it comes: the line keeps its two ends
  cut(id, k, to, label) { const S = this.S, st = S.state.stairs?.[id], pl = S.planFor(st), set = cutSet(st, pl, k, to), op = set && { t: 'setStair', id, set: this.kept(st, set), label }, no = op ? this.refuse(op) : 'The stair leaves no room for the landing there'; no ? S.toast(no) : S.commit(op); }
  // a landing asked for: in the middle of the longest climb
  land(id = this.id) { const S = this.S, st = S.state.stairs?.[id]; if (!st) return; if (st.lock) return S.toast('Locked. Press L to unlock it.'); const set = withLanding(st, S.rise(), S.over()), op = set && { t: 'setStair', id, set, label: 'Put a landing in a stair' }, no = op ? this.refuse(op) : 'There is no room for a landing: a climb needs four risers or more'; if (no) return S.toast(no); S.commit(op); S.toast('Pull the square on the landing to move it. Double-click takes it out'); this.tell(); }
  widened(d, v, both) {
    const { st, pl } = d, f = pl.frames[d.k], half = st.width / 2, L = (st.runs[d.k].wide || SHARES.map((t) => ({ t, l: half, r: half }))).map((w) => ({ ...w })); let w = d.add ? null : L.find((q) => Math.abs(q.t - d.t) < 1e-6);
    if (!w) { const h = halfAt(f, d.t * f.L); w = { t: +d.t.toFixed(4), l: Math.round(h[0] * CELL * 8) / 8, r: Math.round(h[1] * CELL * 8) / 8 }; L.push(w); L.sort((a, b) => a.t - b.t); } w[d.side] = v; if (both) w.l = w.r = v; d.w = w; return { runs: st.runs.map((r, k) => (k === d.k ? { ...r, wide: L } : r)) };
  }
  // after how many of its points a place t along the line lies
  after(f, P, t) { let n = 0; for (const q of P) { let b = 0, m = Infinity; for (let i = 0; i <= 240; i++) { const s = (f.L * i) / 240, d = far(runPoint(f, s), q); if (d < m - 1e-9) { m = d; b = s; } } if (b < t) n++; } return clamp(n, 1, P.length - 1); }
  move(p, e) { const k = { alt: e.altKey, shift: e.shiftKey }; this.soon(() => this.pull(p, k)); }
  // a key pressed while a dot or an arrow is held (Delete, M, R, L) may take the stair away or change it: what is pulled is then a stair that is no more, and the pull is dropped
  get stale() { const st = (this.d || this.p3)?.st, q = st && this.S.state.stairs?.[st.id]; return !!st && q !== st && JSON.stringify(q) !== JSON.stringify(st); }
  pull(p, k = {}) {
    const d = this.d; if (!d) return; if (this.stale) return this.cancel(); d.k0 = k; const set = this.setAt(d, p, k); if (!set) { this.op = null; if (d.kind === 'pt') this.S.ui.hover = { x: p.x, y: p.y, text: 'Two dots of a line cannot stand in one place', bad: true }; this.S.drop3(); this.S.paintSoon(); return; } this.op = { t: 'setStair', id: d.st.id, set, label: this.name(d) }; const pl = this.S.tryStair(this.op), was = this.why; this.why = wrongWith(pl); this.S.ui.hover = { x: p.x, y: p.y, text: (this.why && brief(this.why)) || this.read(d, pl), bad: !!this.why || !!d.stop }; if (was !== this.why) this.tell();
  }
  name(d) { return d.kind === 'land' ? 'Moved a landing' : d.kind === 'deep' ? 'Changed how deep a landing is' : d.kind === 'wide' ? 'Changed the width of a stair' : d.kind === 'tail' ? 'Ran a side wall on past the foot' : d.kind === 'on' ? (d.add ? 'Added a dot to the wall of a stair' : 'Bent the wall of a stair') : d.add ? 'Added a dot to a stair' : d.i === 0 ? 'Moved the foot of a stair' : d.i === d.last ? 'Moved the top of a stair' : 'Bent a stair'; }
  read(d, pl) { if (d.at) return d.at; if (d.kind === 'wide') return `${fmtIn(d.w.l + d.w.r)} wide here`; if (d.kind === 'pt') { const f = pl.frames.find((q) => q.line) || pl.frames[0]; return `${fmtIn(pl.frames.reduce((a, q) => a + q.L, pl.landings.reduce((a, l) => a + (l.flow?.L || 0), 0)) * CELL)} long, ${fmtIn((f.L * CELL) / (f.n - 1)).replace(/^0′-/, '')} a step`; } const w = layoutOf(pl).side[d.x]; return `runs on ${fmtIn((w?.on?.L || 0) * CELL)}`; }
  up() {
    this.now(); const d = this.d; let op = this.stale ? null : this.op, no = op && (this.why || this.refuse(op));
    // a landing whose stair cannot be made of parts there: the last place before it where it can
    if (no && !this.why && d?.kind === 'land') { const set = this.slid(d, d.climb, +d.at.match(/\d+/)[0], true); if (set) { op = { ...op, set }; no = null; } } const stop = !no && op && d?.kind === 'land' ? d.stop : null; if (stop && op.set.runs === d.st.runs) op = null;
    this.end(); if (no) this.S.toast(no); else if (op) this.S.commit(op); if (stop) this.S.toast(stop); this.tell();
  }
  end() { this.d = this.op = this.job = this.hot = null; this.why = null; this.S.ui.snap = this.S.ui.hover = null; this.S.drop3(); }
  cancel() { if (this.d) { this.end(); this.tell(); } }
  // a double-click on a dot takes it away
  dbl(p) {
    if (this.fresh) { this.fresh = false; return true; } const h = this.hit(p); if (!h) return false; if (h.add || h.kind === 'tail') return true; const st = this.st, pl = this.plan(); if (st.lock) return true; let set = null, label = 'Took a dot out of a stair';
    if (h.kind === 'deep') return true; if (h.kind === 'land') { set = this.kept(st, cutSet(st, pl, h.k, null)); label = 'Took a landing out of a stair'; }
    else if (h.kind === 'pt') { const u = unlanded(st, pl); if (u && u.pl !== pl) { const P = placed(u.st)[h.k].P; if (P.length < 3) { this.S.toast('A line needs its two ends'); return true; } const q = { ...u.st, ...lined(u.st, u.pl, h.k, P.filter((_, i) => i !== h.i)) }, on = relanded(q, this.S.planFor(q), u.cuts), op = on && { t: 'setStair', id: st.id, set: changed(st, { ...q, ...on }), label }; if (op) { const no = this.refuse(op); no ? this.S.toast(no) : this.S.commit(op); } this.hot = null; return true; }
      const P = placed(st)[h.k].P; if (P.length < 3) { this.S.toast('A line needs its two ends'); return true; } set = lined(st, pl, h.k, P.filter((_, i) => i !== h.i)); }
    else if (h.kind === 'wide') { const L = st.runs[h.k].wide; if (!L) return true; const N = L.length > 1 ? L.filter((_, i) => i !== h.i) : null, h0 = st.width / 2, plain = !N || N.every((w) => w.l === h0 && w.r === h0); set = { runs: st.runs.map((r, k) => { if (k !== h.k) return r; const { wide, ...q } = r; return plain ? q : { ...q, wide: N }; }) }; label = 'Took a width out of a stair'; }
    else { const S = st.build.side[h.x], pts = S.on.pts.filter((_, i) => i !== h.i), { on, ...rest } = S; set = { build: { ...st.build, side: { ...st.build.side, [h.x]: pts.length > 1 ? { ...S, on: { ...on, pts } } : rest } } }; label = pts.length > 1 ? 'Took a dot out of the wall of a stair' : 'The side wall stops at the foot again'; }
    const op = { t: 'setStair', id: st.id, set, label }; if (set) this.S.commit(op); this.hot = null; return true;
  }
  // ----- typed numbers: while drawing, how far to the next point; while pulling, how far it goes, or how wide it is there (inches, unless it says feet) -----
  asks() { if (this.free && this.S.ui.stairDraft?.pts?.length) return 'Length'; if (this.d && this.S.ui.hover) return this.d.kind === 'wide' ? 'Width' : 'Move'; return null; }
  typed(t) {
    const d = this.d; if (!d) { const v = parseLength(t)?.inches, L = this.S.ui.stairDraft.pts, a = L[L.length - 1]; if (!(v > 0)) return this.S.toast('Type a length like 6, 6\'6 or 2m'); const w = sub(this.cur, a), l = Math.hypot(...w) || 1, q = far(this.cur, a) > 0.01 ? add(a, w, v / CELL / l) : add(a, [1, 0], v / CELL); L.push(q); this.cur = q; this.hover({ x: q[0], y: q[1] }, false); this.tell(); return null; }
    this.now(); let set; if (d.kind === 'wide') { const v = inches(t); if (!(v >= 6 && v <= WIDE)) return this.S.toast(`Type a width like 60 or 5', up to ${fmtIn(WIDE)}`); const o = d.side === 'l' ? 'r' : 'l', both = d.k0?.shift; set = this.widened(d, both ? v / 2 : Math.max(3, v - d.w[o]), both); }
    else { const v = parseLength(t)?.inches, w = sub(d.to || d.p, d.p), l = Math.hypot(...w); if (!(v > 0) || !l) return this.S.toast('Type a length like 1, 1\'6 or 30in'); const q = add(d.p, w, v / CELL / l); d.typed = true; set = this.setAt(d, { x: q[0], y: q[1] }); }
    const op = set && { t: 'setStair', id: d.st.id, set, label: this.name(d) }; this.end(); if (op) this.S.commit(op); this.tell(); return null;
  }
  // ----- an edit nothing can be built from is not made: the reason, or null. A stair that was wrong already may be changed step by step -----
  refuse(op) { if (op.t !== 'setStair') return null; const st = this.S.state.stairs?.[op.id]; if (!st || st.shape !== 'runs') return null; const q = { ...st, ...op.set }; if (!q.build && !q.runs?.some((r) => r.line || r.wide || r.flow)) return null; const say = (s) => { try { return wrongWith(this.S.planFor(s), true); } catch (e) { console.warn(e); return 'This stair could not be made: its numbers contradict each other'; } }, no = say(q); return no && !say(st) ? no : null; }

  // ----- what is drawn over the plan -----
  paint(g, X, Y) {
    const D = this.S.ui.stairDraft, ball = (p, r, on) => { g.beginPath(); g.arc(X(p[0]), Y(p[1]), r, 0, 7); g.fillStyle = on ? '#111211' : '#fff'; g.fill(); g.stroke(); }; g.strokeStyle = this.why ? '#c2301d' : '#111211'; g.lineWidth = 1.5; g.setLineDash([]);
    if (this.free) { for (const p of D?.pts || []) ball(p, 4.5); return; } if (this.S.ui.tool !== 'select' || this.S.ui.sheet) return; const pl = this.plan(); if (!pl) return; const H = this.handles(pl); if (!H.length) return; const h = this.d || this.hot, on = (q) => h && !h.add && h.kind === q.kind && h.i === q.i && h.k === q.k && h.x === q.x && h.side === q.side;
    if (!pl.say) for (const x of ['l', 'r']) { const w = layoutOf(pl).side[x]; if (!w?.on) continue; g.save(); g.lineWidth = 0.8; g.setLineDash([5, 4]); g.beginPath(); w.N.filter((q) => q.out).forEach((q, i) => { const m = mix(q.i, q.o, 0.5); i ? g.lineTo(X(m[0]), Y(m[1])) : g.moveTo(X(m[0]), Y(m[1])); }); g.stroke(); g.restore(); }
    for (const q of H.filter((z) => z.kind === 'wide')) { const f = pl.frames[q.k], n = right(wayAt(f, q.t * f.L)), a = [X(q.p[0]), Y(q.p[1])], r = on(q) ? 8 : 6.5; g.save(); g.lineCap = 'round'; for (const [w, c] of [[6.5, '#fff'], [3, g.strokeStyle]]) { g.lineWidth = w; g.strokeStyle = c; g.beginPath(); g.moveTo(a[0] + n[1] * r, a[1] - n[0] * r); g.lineTo(a[0] - n[1] * r, a[1] + n[0] * r); g.stroke(); } g.restore(); }      // a short bar along the edge
    for (const q of H) if (q.kind === 'tail') { ball(q.p, 5, on(q)); g.beginPath(); g.arc(X(q.p[0]), Y(q.p[1]), 1.6, 0, 7); g.fillStyle = on(q) ? '#fff' : '#111211'; g.fill(); } else if (q.kind === 'land') { g.beginPath(); g.rect(X(q.p[0]) - 5, Y(q.p[1]) - 5, 10, 10); g.fillStyle = on(q) ? '#111211' : '#fff'; g.fill(); g.stroke(); } else if (q.kind !== 'wide') ball(q.p, q.kind === 'deep' ? 3.5 : 5, on(q));
    if (h?.add && !this.d) ball(h.p, 3.5, true);
  }

  // ---------- in 3D ----------
  // what can be pulled there: { at (inches, up from the floor), dir, v, min, max, say(v), set(v), per: how many inches of v an inch of pull is }
  targets() {
    const pl = this.plan(), st = this.id && this.S.now.stairs?.[this.id]; if (!st?.build || !pl?.build || pl.say || st.lock) return []; const lay = layoutOf(pl), B = st.build, L = [], up = [0, 0, 1], fl = lay.flights[0], mid = (w) => { const N = w.N.filter((q) => q.fl === fl && q.t >= 0), z = N[Math.round(N.length * 0.55)] || N[0]; return z; }, put = (p, z) => [p[0] * CELL, p[1] * CELL, z];
    for (const x of ['l', 'r']) { const w = lay.side[x], r = lay.rail[x]; if (w && B.side?.[x]) { const q = mid(w); if (q) L.push({ k: `side${x}`, at: put(mix(q.i, q.o, 0.5), w.top(q.s)), dir: up, v: +B.side[x].up || 36, min: 1, max: 120, per: 1, say: (v) => `${SIDE[x]} side ${fmtIn(v)} high`, set: (v) => ({ build: { ...B, side: { ...B.side, [x]: { ...B.side[x], up: v } } } }), label: 'Side height of a stair' }); }
      if (r && B.rail?.[x] && r.hold !== 'top') { const q = mid(r); if (q) L.push({ k: `rail${x}`, at: put(q.o || q.p, r.z(q.s)), dir: up, v: r.up, min: 12, max: 72, per: 1, say: (v) => `${SIDE[x]} handrail ${fmtIn(v)} high`, set: (v) => ({ build: { ...B, rail: { ...B.rail, [x]: { ...B.rail[x], up: v } } } }), label: 'Handrail height of a stair' }); } }
    if (B.hold !== 'strings') { const t = fl.L * 0.6, k = pl.R / (fl.T * CELL); L.push({ k: 'waist', at: put(fl.at(t), fl.under(t)), dir: [0, 0, -1], v: +B.waist || 8, min: 2, max: 48, per: 1 / Math.sqrt(1 + k * k), say: (v) => `slab ${fmtIn(v)} thick`, set: (v) => ({ build: { ...B, waist: v } }), label: 'Slab of a stair' }); } return L;
  }
  mount(el) {
    if (this.el) return; this.el = el; let took = null; const ok = (e) => (e.target === el || e.target.tagName === 'CANVAS') && this.in3d && !this.S.elev && !this.S.shapes?.open, stop = (e) => { e.stopImmediatePropagation(); if (e.cancelable) e.preventDefault(); };
    el.addEventListener('pointerdown', (e) => { if (!ok(e) || e.button || this.S.space) return; const v = this.S.v3d, a = this.aimed(e); if (!a || !v.onArrow(e.clientX, e.clientY, e.pointerType === 'touch' ? 22 : 12)) return; took = e.pointerId; el.setPointerCapture(took); this.p3 = { a, st: this.st, s0: v.along(e.clientX, e.clientY, a.at, a.dir), x: e.clientX, y: e.clientY }; v.orbit(false); stop(e); }, true);
    el.addEventListener('pointermove', (e) => { if (!ok(e)) return; if (took === e.pointerId) { stop(e); const k = { x: e.clientX, y: e.clientY, alt: e.altKey }; this.soon(() => this.pull3(k)); return; } if (e.buttons) return; const a = this.aimed(e); if (a?.k !== this.at3) { this.at3 = a?.k || null; this.show3(); } if (this.at3) this.chip(this.S.v3d.onArrow(e.clientX, e.clientY) ? a.say(a.v) : '', e); }, true);
    const end = (keep) => (e) => { if (took !== e.pointerId) return; took = null; stop(e); if (keep) this.now(); this.job = null; const op = this.stale ? null : this.op, no = keep && op && (this.why || this.refuse(op)); this.S.v3d.orbit(true); this.p3 = this.op = this.why = null; this.S.drop3(); this.chip(''); if (no) this.S.toast(no); else if (keep && op) this.S.commit(op); this.show3(); this.tell(); }; el.addEventListener('pointerup', end(true), true); el.addEventListener('pointercancel', end(false), true);
    addEventListener('keydown', (e) => { if (this.p3 && (e.key === 'Escape' || ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z'))) { stop(e); end(false)({ pointerId: took, stopImmediatePropagation() {}, preventDefault() {} }); } }, true);
  }
  aimed(e) { const v = this.S.v3d; let b = null, m = 150; if (!v?.toClient) return null; for (const t of this.targets()) { const p = v.toClient(t.at), d = Math.hypot(p[0] - e.clientX, p[1] - e.clientY); if (d < m) { m = d; b = t; } } return b || this.targets().find((t) => t.k === this.at3) || null; }
  pull3(e) {
    const P = this.p3; if (!P) return; if (this.stale) { this.op = this.why = null; this.S.drop3(); this.chip(''); return; } const s = this.S.v3d.along(e.x, e.y, P.a.at, P.a.dir); if (s == null || P.s0 == null) return; if (Math.hypot(e.x - P.x, e.y - P.y) < 3 && !this.op) return; const g = e.alt ? 0.125 : 1, v = clamp(Math.round((P.a.v + (s - P.s0) * P.a.per) / g) * g, P.a.min, P.a.max);
    this.op = { t: 'setStair', id: this.id, set: P.a.set(v), label: `${P.a.label} ${fmtIn(v)}` }; const was = this.why; this.why = wrongWith(this.S.tryStair(this.op)); if (was !== this.why) this.tell(); this.chip((this.why && brief(this.why)) || P.a.say(v), { clientX: e.x, clientY: e.y }); this.show3();
  }
  show3() {
    const v = this.S.v3d; if (!v?.draft) return; const T = this.in3d && !this.S.shapes?.open && !v.exploded?.() ? this.targets() : []; if (!T.length) { if (this.up3) { this.up3 = false; v.draft(null); v.arrow(null); this.chip(''); } return; } this.up3 = true;
    v.draft([T[0].at], { dots: T.map((t) => t.at) }); const a = T.find((t) => t.k === (this.p3?.a.k || this.at3)) || T[0]; this.at3 = a.k; v.arrow(a.at, a.dir);
  }
  chip(t, e) { if (t || this.chipOn) this.S.shapes?.number(t, e); this.chipOn = !!t; }

  // ---------- what passes through what ----------
  // the place a stair of the level being edited stands in: the floor above with its openings, and the guards there within reach. above: { fp, geo, clear, openings }
  // shapes: the drawn shapes of its own level and of the one above, [{ m: mesh in inches, up: how much higher they stand, name }]
  static around(pl, above, slab, shapes = []) {
    const S = solidsNear(pl, shapes); if (!above) return { floor: 0, ...(S.length ? { walls: S } : {}) }; const rise = pl.rise, X = pl.outline.map((p) => p[0]), Y = pl.outline.map((p) => p[1]), b = [Math.min(...X) - 6, Math.min(...Y) - 6, Math.max(...X) + 6, Math.max(...Y) + 6], area = (r) => Math.abs(r.reduce((a, p, i) => { const q = r[(i + 1) % r.length]; return a + p[0] * q[1] - q[0] * p[1]; }, 0)), outer = [...(above.fp || [])].sort((p, q) => area(q) - area(p))[0];
    // the openings of that floor may lie over each other (the stair's own well, a free one): together they are one opening, or the check would take what they share for floor
    // the walls and guards that stand on that floor within reach. A piece that holds both is a wall
    let guards = [], walls = []; if (above.geo?.walls.size) try { for (const q of builtLevel(above.geo, above.clear)?.list || []) { const m = { v: q.mesh.v.map(([x, y, z]) => [x / CELL, y / CELL, z + rise]), t: q.mesh.t.map((t) => [...t]) }, lo = [0, 1].map((k) => Math.min(...m.v.map((p) => p[k]))), hi = [0, 1].map((k) => Math.max(...m.v.map((p) => p[k]))); if (lo[0] > b[2] || lo[1] > b[3] || hi[0] < b[0] || hi[1] < b[1]) continue; const K = [...(q.ids || [])].map((id) => above.kind(id) === 'guard'), all = K.every(Boolean); m.name = all ? 'A guard above' : K.some(Boolean) ? 'A wall or guard above' : 'A wall above'; (all ? guards : walls).push(m); } } catch (e) { console.warn(e); }
    walls.push(...S); return { floor: 0, guards, walls, ...(outer ? { slab: { z0: rise - slab, z1: rise, rings: above.openings?.length ? union(above.openings) : wellOf(pl), outer } } : {}) };
  }
  // the warnings that are known for the stairs as they are, and a question about those that are not. done(): there is an answer
  // more: the same for the levels that are not shown, [{ level: { id, name }, stairs, state, ctxOf, over }]. What is wrong there is said with the name of its level
  warnings(stairs, state, ctxOf, done, more = []) {
    const out = [], ask = []; for (const m of [{ stairs, state, ctxOf, over: this.S.over() }, ...more]) this.ask(m, out, ask); this.queue = ask; this.done = done; this.next(); return out;
  }
  ask({ level: far, stairs, state, ctxOf, over }, out, ask) {
    const add_ = (pl, k, msg, at) => out.push({ key: `stair:${far ? `${far.id}:` : ''}${pl.id}:${k}`, level: 'hard', kind: 'geometry', rule: 'stairClash', made: true, msg: far ? `${far.name}: ${msg}` : msg, ...(far ? { elsewhere: far.id } : { at: at || { x: pl.path[0][0], y: pl.path[0][1] }, stair: pl.id }) });
    for (const pl of stairs) { if (!pl.build && !pl.frames?.some((f) => f.line || f.half?.same === false)) continue; const no = wrongWith(pl, true); if (no) { add_(pl, 'build', no); continue; } if (!pl.build) continue; const { id, lock, hide, ...q } = state.stairs[pl.id] || {}, job = { st: q, rise: pl.rise, slab: over, tops: pl.guards || [], ctx: ctxOf(pl) }, key = markOf(JSON.stringify(job)), had = this.known.get(key); if (had) { for (const c of had) add_(pl, c.k, c.msg, c.at); } else ask.push({ key, job }); }
  }
  // what would put right what the code speaks against in this stair (stairfix.js): worked out on a processor core of its own, then tried on the plan as it stands, and offered only where it brings no other fault with it.
  // keys: the faults its card shows. { each: { key: { t, op } }, all: { t, op, left } }, or null while it is not known; done() when it is
  offers(id, keys, done) {
    const S = this.S, st = S.state.stairs?.[id]; if (!st || st.lock || !keys.length || this.off) return null; const { id: _, lock, hide, ...q } = st, job = { st: q, rise: S.rise(), slab: S.over(), keys, room: this.room(id), over: this.near(id, S.aboveRings?.() || []) }, key = JSON.stringify(job), rev = `${S.ui.rev}|${key}`; if (this.offered?.rev === rev) return this.offered.v; if (this.asked === rev) return null; this.asked = rev;
    const tried = (v) => { const A = S.A, L = [...Object.entries(v?.each || {}).map(([k, w]) => [k, w]), ...(v?.all ? [['*', v.all]] : [])], out = { each: {}, all: null }, hard = (B) => new Set(B.checks.filter((c) => c.level === 'hard' && !c.made).map((c) => c.key)), was = hard(A), next = () => { if (this.asked !== rev) return; if (S.busy()) { setTimeout(next, 250); return; } const e = L.shift(); if (!e) { this.offered = { rev, v: out }; done(); return; }
      const [k, w] = e, op = { t: 'setStair', id, set: w.set, label: k === '*' ? 'Put a stair right by the code' : `${w.t} for a stair` }; try { const B = S.after(op); if (Object.keys(w.set).length && [...hard(B)].every((x) => was.has(x)) && !this.refuse(op)) { if (k === '*') out.all = { ...w, op }; else out.each[k] = { ...w, op }; } } catch (x) { console.warn(x); } setTimeout(next, 0); }; next(); };
    const had = (this.fixes ||= new Map()).get(key); if (had) { setTimeout(() => tried(had), 0); return null; }
    try { this.fixer?.terminate(); const w = (this.fixer = new Worker(new URL('./stairwork.js', import.meta.url), { type: 'module' })); w.onmessage = ({ data }) => { w.terminate(); if (this.fixer === w) this.fixer = null; if (this.fixes.size > 60) this.fixes.clear(); this.fixes.set(key, data.offers || {}); if (this.asked === rev) tried(data.offers); }; w.onerror = (e) => { console.warn('No fixes are offered for stairs:', e.message || e); w.terminate(); this.off = true; }; w.postMessage(job); } catch (e) { console.warn(e); this.off = true; }
    return null;
  }
  // the walls of its own level within 6 ft of a stair, as outlines. A low one may stand under it: that is for the check
  room(id) { return this.near(id, [...(this.S.A.geo?.walls || [])].filter(([w]) => { const q = this.S.state.walls[w]; return q?.height == null && !q?.under; }).flatMap(([, g]) => g.rings)); }
  near(id, rings) { const P = this.S.A.stairs.find((p) => p.id === id)?.outline || [], [x0, x1, y0, y1] = [0, 0, 1, 1].map((k, i) => Math[i % 2 ? 'max' : 'min'](...P.map((p) => p[k])) + (i % 2 ? 12 : -12)); return rings.filter((r) => r.some((p) => p[0] > x0) && r.some((p) => p[0] < x1) && r.some((p) => p[1] > y0) && r.some((p) => p[1] < y1)); }
  get checking() { return !!(this.busy || this.queue?.length); }
  next() {
    if (this.busy || !this.queue?.length || this.dead) return; const q = (this.busy = this.queue.shift()); try {
      if (!this.worker) { this.worker = new Worker(new URL('./stairwork.js', import.meta.url), { type: 'module' }); this.worker.onmessage = ({ data }) => { const k = this.busy; this.busy = null; if (!k) return; if (this.known.size > 200) this.known.delete(this.known.keys().next().value); this.known.set(k.key, data.bad); if (data.bad.length) this.done?.(); this.next(); }; this.worker.onerror = (e) => { console.warn('Stairs are not checked for parts that pass through each other:', e.message || e); this.worker?.terminate(); this.worker = null; this.busy = null; this.dead = true; }; }
      this.worker.postMessage(q.job);
    } catch (e) { console.warn(e); this.busy = null; this.dead = true; }
  }
}
