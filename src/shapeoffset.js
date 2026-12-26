// shapeoffset.js: Offset for shapes (docs/geometry/SHAPES.md, "Offset"). The same outline, a set distance further in or out: O, or its button in the Shape tray. Point in or
// out of the outline, or type how far. What comes of it is an outline like one that was drawn, waiting to be pulled up or pushed in: 4 in further in on top of a bed, pushed in 3 in,
// is its hollow; 6 in further out is the curb round it.
//
// The first half is geometry and knows nothing of the page: offsetOf(P, d). A circle stays a circle, straight sides and arcs stay what they are with their corners sharp, and a
// smooth curve stays a smooth curve, a sixteenth of an inch off at most. The second half, withOffset, gives the shape tool the new step without changing it.
import { further } from './csg.js';
import { frameOf } from './shapes.js';
import { splineOf } from './curve.js';
import { arcOf, facets } from './profile.js';
import { outlineOf } from './solids.js';
import { simple } from './loft.js';
import { circleOf, roundOf, sized, farOf, spot, normal, level } from './shapetool.js';
import { parseLength, fmtIn } from './units.js';

const tidy = (x) => { const r = Math.round(x); return (Math.abs(x - r) < 1e-4 ? r : Math.round(x * 1e4) / 1e4) + 0; }, T2 = (p) => [tidy(p[0]), tidy(p[1])];
const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k], crs = (a, b) => a[0] * b[1] - a[1] * b[0], dot = (a, b) => a[0] * b[0] + a[1] * b[1];
const area = (r) => { let s = 0; r.forEach((a, i) => { s += crs(a, r[(i + 1) % r.length]); }); return s / 2; };
// the outline as close points: the corners, arcs and curves in pieces that stand 1/50 in off at most
const fine = (P) => (P.smooth ? dense(P).p : facets(P.pts, 0.02));
// a smooth outline as solids.js has it, the way it runs at each point, and where its own points are among them. (curve.js keeps within 0.4 mm in its own units: scaled so that it is 1/64 in here)
function dense(P) { const k = 0.4 / 152.4 / 0.016, q = P.pts.map((c) => [c.p[0] * k, c.p[1] * k]), S = splineOf({ x1: q[0][0], y1: q[0][1], via: q.slice(1), x2: q[0][0], y2: q[0][1] }), n = S.P.length - 1; return { p: S.P.slice(0, n).map(([x, y]) => [x / k, y / k]), w: S.T.slice(0, n).map((t) => { const l = Math.hypot(...t) || 1; return [t[0] / l, t[1] / l]; }), at: [...S.at.slice(0, P.pts.length), n] }; }
// how far a point is from a ring, and whether it is inside
export function apart(L, q) { let m = Infinity, c = false; for (let i = 0, j = L.length - 1; i < L.length; j = i++) { const a = L[j], b = L[i], x = b[0] - a[0], y = b[1] - a[1], t = Math.max(0, Math.min(1, ((q[0] - a[0]) * x + (q[1] - a[1]) * y) / (x * x + y * y || 1))); m = Math.min(m, Math.hypot(q[0] - a[0] - x * t, q[1] - a[1] - y * t)); if ((b[1] > q[1]) !== (a[1] > q[1]) && q[0] < ((a[0] - b[0]) * (q[1] - b[1])) / (a[1] - b[1]) + b[0]) c = !c; } return c ? -m : m; }
// the true answer as rings: the outer ones, and the holes that open where an outline meets itself on the way out
const rings = (L, d, round) => (further(area(L) < 0 ? [...L].reverse() : L, d, round) || []).filter((r) => Math.abs(area(r)) > 0.05);
const whole = (R) => R.length === 1 && area(R[0]) > 0;
// how far in or out it can go and still be one outline
export function mostOf(P, out = false) { const L = fine(P), B = [0, 1].map((k) => Math.max(...L.map((p) => p[k])) - Math.min(...L.map((p) => p[k]))); let a = 0, b = out ? 1200 : Math.min(...B) / 2; if (whole(rings(L, out ? b : -b, P.smooth))) return b; for (let i = 0; i < 16; i++) { const m = (a + b) / 2; if (whole(rings(L, out ? m : -m, P.smooth))) a = m; else b = m; } return a; }

// each side by itself, further out by d, and the corners where they meet again; null where a side is used up on the way, or two no longer meet
function sides(P, d, s) {
  const n = P.pts.length, E = P.pts.map((c, i) => { const a = c.p, b = P.pts[(i + 1) % n].p, A = c.mid && arcOf(a, c.mid, b); if (A) { const R = A.R + (A.sw * s > 0 ? d : -d); return R > 0.05 ? { o: A.o, R, sw: A.sw, at: (p) => { const u = [p[0] - A.o[0], p[1] - A.o[1]], l = Math.hypot(...u) || 1; return [A.o[0] + (u[0] / l) * R, A.o[1] + (u[1] / l) * R]; } } : null; } const l = far(a, b); if (l < 1e-6) return null; const u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], v = [u[1] * s, -u[0] * s]; return { p: add(a, v, d), u, at: (p) => add(p, v, d) }; }); if (E.some((e) => !e)) return null;
  const meet = (e, f, c) => {
    const x = e.at(c), y = f.at(c); if (far(x, y) < 1e-6) return x; let L = []; const want = [(x[0] + y[0]) / 2, (x[1] + y[1]) / 2];
    if (e.u && f.u) { const k = crs(e.u, f.u); if (Math.abs(k) < 1e-6) return null; L = [add(e.p, e.u, crs([f.p[0] - e.p[0], f.p[1] - e.p[1]], f.u) / k)]; }
    else if (e.u || f.u) { const g = e.u ? e : f, h = e.u ? f : e, w = [g.p[0] - h.o[0], g.p[1] - h.o[1]], b = dot(w, g.u), q = b * b - dot(w, w) + h.R * h.R; if (q < -1e-9) return null; const r = Math.sqrt(Math.max(0, q)); L = [add(g.p, g.u, -b - r), add(g.p, g.u, -b + r)]; }
    else { const w = [f.o[0] - e.o[0], f.o[1] - e.o[1]], D = Math.hypot(...w); if (D < 1e-6) return null; const a = (D * D + e.R * e.R - f.R * f.R) / (2 * D), q = e.R * e.R - a * a; if (q < -1e-9) return null; const r = Math.sqrt(Math.max(0, q)), u = [w[0] / D, w[1] / D], m = add(e.o, u, a); L = [add(m, [-u[1], u[0]], r), add(m, [-u[1], u[0]], -r)]; }
    return L.sort((p, q) => far(p, want) - far(q, want))[0];
  };
  const C = P.pts.map((c, i) => meet(E[(i + n - 1) % n], E[i], c.p)); if (C.some((c) => !c)) return null;
  return { pts: C.map((p, i) => { const e = E[i], b = C[(i + 1) % n]; if (e.u) return { p: T2(p) }; const t0 = Math.atan2(p[1] - e.o[1], p[0] - e.o[0]), t1 = Math.atan2(b[1] - e.o[1], b[0] - e.o[0]), T = 2 * Math.PI, g = Math.sign(e.sw); let w = (((t1 - t0) * g) % T + T) % T; if (w < 1e-6) w = T; return { p: T2(p), mid: T2([e.o[0] + Math.cos(t0 + (g * w) / 2) * e.R, e.o[1] + Math.sin(t0 + (g * w) / 2) * e.R]) }; }) };
}
// A smooth outline through the places beside its own points, and between them where those are too few to keep it a sixteenth of an inch from where it should be; else arcs that run on into each other
function curve(P, d, s) {
  const { p, w, at } = dense(P), L = p.map((q, i) => add(q, [w[i][1] * s, -w[i][0] * s], d)), n = L.length;
  for (const k of [1, 2, 3, 4]) { if (k > 1 && k * P.pts.length > 40) break; const Q = { smooth: true, pts: P.pts.flatMap((_, i) => Array.from({ length: k }, (_, j) => ({ p: T2(L[Math.round(at[i] + ((at[i + 1] - at[i]) * j) / k) % n]) }))) }; if (dense(Q).p.every((q) => Math.abs(apart(L, q)) < 0.0625)) return Q; }
  const pts = []; for (let i = 0; i < n;) { let k = Math.min(n - i, 60); for (; k > 2; k -= k > 24 ? 4 : 2) { k -= k % 2; const R = Array.from({ length: k + 1 }, (_, j) => L[(i + j) % n]), run = R.reduce((a, q, j) => a + (j ? far(q, R[j - 1]) : 0), 0), F = facets([{ p: R[0], mid: R[k / 2] }, { p: R[k] }], 0.01); if (run < 3 * far(R[0], R[k]) && F.every((q) => ray(R, q) < 0.0625) && R.every((q) => ray(F, q) < 0.0625)) break; } k = Math.max(2, Math.min(k, n - i)); pts.push({ p: T2(L[i]), mid: T2(L[(i + (k >> 1)) % n]) }); i += k; }
  return { pts };
}
// how far a point is from an open line
const ray = (R, q) => { let m = Infinity; for (let i = 1; i < R.length; i++) { const u = R[i - 1], v = R[i], x = v[0] - u[0], y = v[1] - u[1], t = Math.max(0, Math.min(1, ((q[0] - u[0]) * x + (q[1] - u[1]) * y) / (x * x + y * y || 1))); m = Math.min(m, Math.hypot(q[0] - u[0] - x * t, q[1] - u[1] - y * t)); } return m; };
// a ring with the points on its straight runs left out (tol: how far off they may be)
function thin(r, tol) { let o = r.filter((q, i) => far(q, r[(i + r.length - 1) % r.length]) > 1e-3); for (let i = 0; i < o.length && o.length > 3;) { const a = o[(i + o.length - 1) % o.length], b = o[i], c = o[(i + 1) % o.length], l = far(a, c); if (l > 1e-6 && Math.abs(crs([c[0] - a[0], c[1] - a[1]], [b[0] - a[0], b[1] - a[1]])) / l < tol) o.splice(i, 1); else i++; } return o; }

// The outline P, d further out (d < 0: in): { P }, or { say } why not
export function offsetOf(P, d) {
  if (!P || P.pts.length < (P.pts.some((c) => c.mid) ? 2 : 3)) return { say: 'There is no outline to go in or out from' }; if (!Number.isFinite(d) || Math.abs(d) < 0.01) return { say: 'Type how far, more than nothing' };
  const O = roundOf(P); if (O) return O.r + d > 0.25 ? { P: circleOf(O.c, O.r + d) } : { say: `Too far in: it is ${fmtIn(2 * O.r)} across` };
  const L = fine(P), R = rings(L, d, P.smooth); if (!whole(R)) { const m = fmtIn(Math.floor(mostOf(P, d > 0) * 8 + 0.05) / 8); return { say: d > 0 ? `Too far out: it runs into itself. Go less than ${m}` : R.length > 1 ? `That far in it falls into ${R.length} pieces. Go less than ${m}` : `Too far in: nothing is left. Go less than ${m}` }; }
  // the sides one by one hold as long as no place on them is nearer to the outline than d, and nothing has turned inside out
  const s = Math.sign(area(L)), A = area(R[0]), k = Math.abs(d), sound = (Q, f = Q && fine(Q)) => { if (!Q) return false; const a = area(f) * s; return a > 0 && Math.abs(a - A) < 0.05 * A + 1 && simple(s > 0 ? f : [...f].reverse()) && f.every((q) => (P.smooth ? Math.abs(apart(R[0], q)) < 0.1 : apart(L, q) * Math.sign(d) > k - 0.03)); };
  const Q = P.smooth ? curve(P, d, s) : sides(P, d, s); if (sound(Q)) return { P: Q };
  const r = thin(R[0], P.smooth || P.pts.some((c) => c.mid) ? 0.03 : 1e-3); return { P: { pts: (s < 0 ? r.reverse() : r).map((p) => ({ p: T2(p) })) } };
}

// ---------- the outlines a shape has to offer ----------
// in: the plane and the outline one goes in from, its upper end; out: the one it goes out from, its foot. null: it has none
export function edgesOf(sh) {
  if (!['extrude', 'loft'].includes(sh.make)) return null; const F = frameOf(sh), up = (d) => ({ ...F, o: spot(F, [0, 0], d) }), A = { F, P: sh.wave?.n ? { pts: outlineOf(sh.profile, sh.wave).map((p) => ({ p: T2(p) })) } : structuredClone(sh.profile), d: 0 };
  let B = null; if (sh.make === 'loft') { const q = sh.sections.reduce((m, x) => (Math.abs(x.d) > Math.abs(m.d) ? x : m)); B = { F: up(q.d), P: structuredClone(q.profile), d: q.d }; } else if (!sh.slope) B = { F: up(sh.h), P: sh.wave?.n ? sized(A.P, sh.taper ?? 1, sh.twist || 0) : farOf(sh), d: sh.h };
  const L = [A, B].filter((q) => q && q.P.pts.length > 1); if (!L.length) return null; const z = (q) => (level(F) ? q.F.o[2] : q.d); L.sort((a, b) => z(b) - z(a)); return { in: L[0], out: L[L.length - 1], tall: B ? Math.abs(B.d) : 0 };
}

// ---------- the step in the shape tool ----------
const KEEN = 0.5;      // the least one can go, by hand
export const withOffset = (Tool) => class extends Tool {
  off() { super.off(); this.ring = null; } busy() { return !!this.ring || super.busy(); } drawing() { return !!this.ring || super.drawing(); } typing() { return this.ring ? !this.ring.pick : super.typing(); }
  arrowAt() { return this.ring ? null : super.arrowAt(); } handles() { return this.ring ? [] : super.handles(); }
  // from the shape that is picked, from the flat face under the pointer (3D), or from what is clicked next. An outline that waits is made first
  offset(face = false) {
    if (this.ring) { this.ring = null; this.typed = ''; this.number(''); return this.sync(); } if (this.path || this.d) { this.warn('End what is being drawn first'); return; } if (this.out.length && !this.settle()) return; this.draw = this.wait = null; this.say_ = null;
    const h = face && this.in3d && this.last ? this.v.pick(this.last.clientX, this.last.clientY) : null; if (h?.mine && h.face && h.kind !== 'ground' && this.offFace(h, true)) return;
    if (this.id) return this.offShape(this.id); this.ring = { pick: true }; this.sync();
  }
  offShape(id) { const E = edgesOf(this.shapes[id]); if (!E) { this.ring = null; this.warn('It has no outline to offset. In 3D, point at a flat face of it and press O'); return false; } return this.from({ id, E }); }
  offFace(h, quiet) {
    const G = this.faceOn(h); if (G.say || !G.face) { if (!quiet) this.warn(G.say || 'Click a flat face, or a shape'); return false; } const id = G.host.kind === 'shape' ? G.host.id : null, E = id && edgesOf(this.shapes[id]), q = E?.in, same = q && Math.abs(Math.abs(dot3(normal(q.F), normal(G.F))) - 1) < 1e-3 && Math.abs(dot3(normal(q.F), G.F.o.map((x, i) => x - q.F.o[i]))) < 0.05;
    if (same) return this.from({ id, E }); const P = { pts: thin(G.host.outline.map((p) => [p[0], p[1]]), 0.01).map((p) => ({ p: T2(p) })) }, A = { F: G.F, P }; return this.from({ id, host: G.host, E: { in: A, out: A, tall: 0 } });
  }
  from(r) { this.ring = { ...r, L: { in: fine(r.E.in.P), out: fine(r.E.out.P) }, most: Math.floor(mostOf(r.E.in.P) * 8) / 8, d: 0, Q: null }; this.typed = ''; this.S.select([]); this.was = null; this.hot = this.cur = this.face = null; this.say_ = null; this.number(''); this.at1 = this.last && [this.last.clientX, this.last.clientY]; this.sync(); return true; }
  // so far, out (d > 0) or in. By hand it stops where nothing would be left
  ringTo(d) { const R = this.ring; if (!R || R.pick) return false; const side = d > 0 ? 'out' : 'in', q = d ? offsetOf(R.E[side].P, d) : { P: null }; if (q.say) { this.warn(q.say); return false; } R.d = d; R.side = side; R.Q = q.P; if (this.say_) { this.say_ = null; } this.show(); this.tell(); return true; }
  aimRing(e) { const R = this.ring; if (R.pick) { const h = this.ringAt(e); this.number(h ? h.word : '', e); return; } const F = R.E.in.F, p = this.raw(e, F); if (!p) return; let d = apart(R.L.in, p); const k = this.perInch(F, p), g = e.altKey ? 0.125 : k >= 10 ? KEEN : k >= 1.6 ? 1 : 3; d = Math.round(d / g) * g || Math.sign(d) * g; if (d < 0) d = Math.max(d, -Math.max(0.25, R.most - 0.25)); if (!this.typed) this.ringTo(d); this.number(this.ringSays(), e); }
  ringSays() { const R = this.ring, t = this.typed && this.typedRing(); return this.typed ? `${this.typed}▏${t != null ? `  = ${fmtIn(Math.abs(t))} ${t > 0 ? 'out' : 'in'}` : ''}` : R.d ? `${fmtIn(Math.abs(R.d))} ${R.d > 0 ? 'out' : 'in'}` : ''; }
  // a typed number goes the way one points, in if nowhere yet; with a minus, the other way
  typedRing() { const l = parseLength(this.typed)?.inches, w = (this.ring.way ?? this.ring.d) > 0 ? 1 : -1; return Number.isFinite(l) && l ? l * w : null; }
  ringAt(e) { if (this.in3d) { const h = this.v.pick(e.clientX, e.clientY); return h?.mine && h.face && h.kind !== 'ground' && !h.face.curved ? { h, word: 'This face' } : null; } const q = this.S.under(e).find((x) => x.kind === 'shape' && edgesOf(this.shapes[x.id] || {})); return q ? { id: q.id, word: 'This outline' } : null; }
  endRing() {
    const R = this.ring; if (!R?.Q) { this.warn('Point in or out of the outline, or type how far'); return false; } const { d, Q, side, id, E } = R, sh = id && this.shapes[id], q = E[side], solid = sh && !sh.cut && !sh.slope, host = R.host || (side === 'in' && solid ? { kind: 'shape', id, outline: R.L.in, rims: [R.L.in] } : null);
    this.ring = null; this.typed = ''; this.number(''); this.pressed = false; this.make = 'extrude'; this.src = id; this.say_ = null; this.out = [{ F: q.F, host, profile: Q }]; const tall = E.tall || 12;
    this.next.h = side === 'in' && solid && !R.host ? -Math.max(0.5, tall - Math.abs(d) > 0.5 ? tall - Math.abs(d) : tall / 2) : R.host && R.host.kind !== 'slab' ? (R.host.kind === 'shape' ? -1 : -1) : sh ? tall : this.next.tall || 12; this.sync(); return true;
  }
  // ----- the pointer, the keys -----
  down(e) { if (!this.ring) return super.down(e); if (e.button || this.S.placing) return false; this.at0 = [e.clientX, e.clientY]; this.moved = false; this.pressed = true; this.at1 = null; if (!this.ring.pick) { this.ring.way = null; this.typed = ''; this.aimRing(e); } return true; }
  move(e) { if (!this.ring) return super.move(e); this.last = e; if (this.S.placing) return false; if (this.at1 && !this.ring.pick && far(this.at1, [e.clientX, e.clientY]) < 6) return true; this.at1 = null; this.aimRing(e); return true; }
  up(e) {
    if (!this.ring) return super.up(e); this.at0 = null; if (!this.pressed) return true; this.pressed = false; if (!this.ring.pick) { this.aimRing(e); this.endRing(); return true; }
    const h = this.ringAt(e); if (!h) this.warn(this.in3d ? 'Click a flat face' : 'Click a shape'); else if (h.id) this.offShape(h.id); else this.offFace(h.h); return true;
  }
  type(c) { if (!this.ring) return super.type(c); if (!this.typed) this.ring.way = this.ring.d || -1; this.typed = c === '\b' ? this.typed.slice(0, -1) : this.typed + c; const v = this.typedRing(); if (v != null) this.ringTo(v); else if (this.say_) { this.say_ = null; this.tell(); } this.number(this.ringSays(), null); }
  enter() {
    if (this.ring) { if (this.ring.pick) return true; if (this.typed) { const v = this.typedRing(); if (v == null) { this.warn(`Type a length like 4", 1'6 or 10cm`); return true; } if (!this.ringTo(v)) return true; } this.endRing(); return true; }
    if (this.typed && this.out.length && this.next.h < 0 && !this.d && !this.path && !(this.drag || this.held)?.t && /^\s*[\d.]/.test(this.typed)) this.typed = `-${this.typed}`;      // a hollow: 3 is 3 deep
    return super.enter();
  }
  back() { if (!this.ring) return super.back(); this.say_ = null; if (this.typed) { this.typed = ''; this.number(''); return true; } const { id } = this.ring; this.ring = null; this.pressed = false; this.number(''); if (id && this.shapes[id]) this.S.select([id]); this.sync(); return true; }
  drop() { const id = this.ring?.id || (this.out.length ? this.src : null); this.ring = null; this.src = null; this.upright(); super.drop(); if (id && this.shapes[id]) { this.S.select([id]); this.sync(); } return true; }
  born(sh) { const ok = super.born(sh); if (ok) { this.src = null; this.upright(); } return ok; } upright() { if (this.next.h < 0) this.next.h = this.next.tall || 96; }
  // which way what waits on a face goes: in, a hollow, or out of it
  goes(way) { const n = this.next; if (this.out.length) { n.h = Math.abs(n.h) * way; this.S.drop3(); this.sync(); } }
  key(e) { if (e.key.toLowerCase() === 'o' && !e.metaKey && !e.ctrlKey && !e.altKey && !this.typed && !this.drag && !this.d && !this.path && (this.open || (!this.in3d && this.id) || (this.in3d && this.id))) { if (!this.open) this.S.openShape(); this.offset(true); return true; } return super.key(e); }
  // ----- what is shown -----
  lines() { const R = this.ring; if (!R) return super.lines(); if (R.pick) return []; const q = R.E[R.side || 'in'], line = (F, P, fill) => ({ F, L: outlineOf(P).map((p) => spot(F, p)), closed: true, fill, dots: [] }); return [...(R.Q ? [line(q.F, R.Q, true)] : []), line(q.F, q.P, false)]; }
  prompt() {
    const R = this.ring; if (this.say_) return [this.say_, true]; if (R?.pick) return [this.in3d ? 'Click a flat face: its outline comes along' : 'Click a shape: its outline comes along']; if (R) return ['Go in or out of the outline and click, or type how far, like 4″, and press Enter'];
    if (this.out.length && this.next.h < 0 && !this.d && !this.path) return [this.in3d ? 'How deep? Push the arrow in, or type a number and press Enter' : 'How deep? Turn the knob, or type a number and press Enter']; return super.prompt();
  }
};
const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
