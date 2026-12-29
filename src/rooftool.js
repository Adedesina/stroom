// rooftool.js: roofs under the hand (docs/geometry/ROOFS.md, section 2). One press puts a roof over the walls; from there on a person changes its sides, and never picks a kind of roof.
//
// The first half is geometry: which sides are ends, which sides are set alike, where the ridge, the eaves and the bars are and what pulling them does to the numbers. The second half, RoofTool, is the
// Shape tool with that added: it has the same pointer, keys, typed numbers and steps, in the plan and in 3D, and takes over only while the Roof tray is open.
//
// One rule for all changes: sides that are set alike change together. Pick one side first, and only that side changes.
import { tooSteep } from './parapet.js';
import { ShapeTool, normal, spot, onto, level, UNITS, parapet } from './shapetool.js';
import { frameOf, flat, bentRoof } from './shapes.js';
import { solidOf, faceOf, metOf } from './solids.js';
import { sideOf, sideFrom, sideKey, withSide, returns, leveled, fallOf, fallTo, paraOf, withOwn } from './slope.js';
import { inParts, outOfParts, straight, against, underFloor, clearOf, toFace } from './follow.js';
import { moveOp } from './edit.js';
import { ABOVE } from './model.js';
import { joins } from './roofs.js';
import { standsOn, dormerOf, dormersOf, dormerAt, frontOf, spotOn, AS_STEEP } from './dormer.js';
import { RULES } from './rules.js';
import { fmtIn } from './units.js';
import { grow } from './flat.js';
import { DEF_T_IN } from './walls.js';
import { oneSurface } from './loft.js';

const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]), tidy = (x) => { const r = Math.round(x); return (Math.abs(x - r) < 1e-6 ? r : Math.round(x * 1e5) / 1e5) + 0; }, fine = (x) => Math.round(x * 1e4) / 1e4, quarter = (x) => Math.round(x * 4) / 4;
// does outline P lie over a part of the house R? Then R is what it covers, and no higher part it runs into
const lies = (P, R) => { const c = [0, 1].map((k) => (Math.min(...P.map((p) => p[k])) + Math.max(...P.map((p) => p[k]))) / 2); let n = false; R.forEach((a, i) => { const b = R[(i + 1) % R.length]; if (a[1] > c[1] !== b[1] > c[1] && c[0] < ((b[0] - a[0]) * (c[1] - a[1])) / (b[1] - a[1]) + a[0]) n = !n; }); return n; };
const swap = (p, i, q) => p.map((x, k) => (k === i ? q : x));
const areaOf = (P) => P.reduce((s, a, i) => { const b = P[(i + 1) % P.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2, pts = (P) => ({ pts: P.map((p) => ({ p: [tidy(p[0]), tidy(p[1])] })) }), plus = (a, b, k) => a.map((x, i) => x + b[i] * k), one = (d) => { const l = Math.hypot(...d) || 1; return d.map((x) => x / l); };
export const isRoof = (sh) => !!sh?.slope && (sh.as === 'roof' || !!sh.slope.on);
const steep = { min: 0.25, max: 36 }, held = (x) => Math.max(steep.min, Math.min(steep.max, x)), either = (x) => (x < 0 ? -held(-x) : held(x)), isFlat = (sh) => !sh.slope.pitch, foot = (S) => S.p.findIndex((q) => q[1] != null), say = (p) => `${Math.round(p * 100) / 100} in 12`;

// ---------- ends ----------
// How deep the house is behind side i: the shortest way straight in from it to the other side, and which sides are met. P goes round so that the inside is on the left
function behind(P, i) {
  const n = P.length, a = P[i], b = P[(i + 1) % n], l = far(a, b), d = [(b[0] - a[0]) / l, (b[1] - a[1]) / l], m = [-d[1], d[0]], T = P.map((p) => (p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]).filter((t) => t > 0.01 && t < l - 0.01), S = [0, l, ...T].sort((x, y) => x - y); let deep = Infinity; const met = new Set();
  for (let k = 0; k + 1 < S.length; k++) for (const f of [0.02, 0.98]) { const t = S[k] + (S[k + 1] - S[k]) * f; if (S[k + 1] - S[k] < 0.05) continue; let best = Infinity, who = -1; P.forEach((p, j) => { if (j === i) return; const q = P[(j + 1) % n], u = (x) => (x[0] - a[0]) * d[0] + (x[1] - a[1]) * d[1] - t, v = (x) => (x[0] - a[0]) * m[0] + (x[1] - a[1]) * m[1], u0 = u(p), u1 = u(q); if (u0 > 0 === u1 > 0) return; const h = v(p) + ((v(q) - v(p)) * u0) / (u0 - u1); if (h > 0.01 && h < best) { best = h; who = j; } }); deep = Math.min(deep, best); met.add(who); }
  return { deep, met };
}
// The ends of an outline: where a ridge comes out if it can. An end is a side with both corners turning outward, and the house behind it is everywhere deeper than the side is wide. Of a square, one pair.
// And where a wing runs the whole way through to a longer side and comes out beside a corner of it, that part of the side is an end too: the longest wing goes through, the others run into it.
// [{ i, from, to }]: the side, and from where to where along it (the whole side: 0 to its length)
export function endsOf(P0) {
  const P = straight(P0), n = P.length; if (n < 4) return []; const turned = areaOf(P) < 0, Q = turned ? [...P].reverse() : P, len = Q.map((a, i) => far(a, Q[(i + 1) % n])), out = Q.map((b, i) => { const a = Q[(i + n - 1) % n], c = Q[(i + 1) % n]; return (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) > 0; }), way = Q.map((a, i) => one([Q[(i + 1) % n][0] - a[0], Q[(i + 1) % n][1] - a[1]]));
  const R = Q.map((_, i) => ({ i, l: len[i], ...(out[i] && out[(i + 1) % n] ? behind(Q, i) : { deep: 0, met: new Set() }) })), taken = new Map(), next = (i, k) => (i + k + n) % n;
  for (const q of R.filter((r) => r.deep > r.l - 1).sort((a, b) => a.l - b.l || a.i - b.i)) if (!taken.has(next(q.i, 1)) && !taken.has(next(q.i, -1))) taken.set(q.i, { i: q.i, from: 0, to: q.l });
  const whole = [...taken.keys()].map((i) => R[i]).sort((a, b) => b.deep - a.deep || a.i - b.i), parts = [], used = new Set();
  for (const q of whole) {
    if (q.met.size !== 1) continue; const [f] = q.met; if (taken.has(f) || way[f][0] * way[q.i][0] + way[f][1] * way[q.i][1] > -0.999 || !out[f] || !out[next(f, 1)]) continue; const a = Q[f], d = way[f], at = [Q[next(q.i, 1)], Q[q.i]].map((p) => (p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]), first = Math.abs(at[0]) < 1, last = Math.abs(at[1] - len[f]) < 1;
    if (first === last || used.has(first ? f : next(f, 1)) || taken.has(first ? next(f, -1) : next(f, 1))) continue; used.add(first ? f : next(f, 1)); parts.push({ i: f, from: first ? 0 : at[0], to: first ? at[1] : len[f] });
  }
  return [...taken.values(), ...parts].map((e) => (turned ? { i: (2 * n - 2 - e.i) % n, from: len[e.i] - e.to, to: len[e.i] - e.from } : e));
}
const bends = (sh) => sh.profile.smooth || sh.profile.pts.some((c) => c.mid), read = (v) => sideOf({ pitch: 1, by: v === undefined ? {} : { 0: v } }, '0'), upAt = (v) => read(v).p[0][1] == null;
// a side made upright, or put back on its slope: it goes on starting at the height its wall has
const stood = (v) => { const z = read(v).p[0][0]; return z ? { p: [[z, null]] } : null; }, leant = (v) => { const z = read(v).p[0][0]; return z ? { p: [[z]] } : undefined; };
// The roof with an upright side at each of its ends, or with a slope there: { profile, slope } to set. null: it has no ends
export function endsSet(sh, up) {
  if (!sh?.slope || bends(sh)) return null; const P = flat(sh.profile), E = endsOf(P); if (!E.length) return null; const L = inParts(P, sh.slope.by || {}), C = L.map((s) => s.a), S = straight(P), k0 = S.indexOf(C[0]);
  for (const e of E) { const s = L[(e.i - k0 + S.length) % S.length], l = far(s.a, S[(e.i + 1) % S.length]), whole = e.to - e.from > l - 0.01;
    if (!up) { const mid = (q, k) => (q.t + (s.parts[k + 1]?.t ?? l)) / 2; s.parts = s.parts.map((q, k) => (upAt(q.v) && !q.v?.meets && mid(q, k) > e.from && mid(q, k) < e.to ? { t: q.t, v: leant(q.v) } : q)); }
    else if (s.parts.some((q) => q.v?.meets)) continue;      // another roof stands there
    else if (whole) { if (s.parts.length > 1 || !upAt(s.parts[0].v)) s.parts = [{ t: 0, v: stood(s.parts[0].v) }]; }
    else if (s.parts.length === 1 && !upAt(s.parts[0].v)) { const { v } = s.parts[0]; s.parts = e.from < 0.01 ? [{ t: 0, v: stood(v) }, { t: e.to, v }] : [{ t: 0, v }, { t: e.from, v: stood(v) }]; } }
  // a roof that leans on the house between two ends that stand up: where its high side goes on past the house, that stands up too
  const ends = new Set(E.filter((e) => e.to - e.from > 1).map((e) => (e.i - k0 + S.length) % S.length).filter((k) => !up || L[k].parts.every((q) => upAt(q.v)))), n = L.length;
  // But only while another side leans in: a part between two higher ones keeps the slopes beside them, or it would have no slope at all
  const high = (s, k) => s.parts.length > 1 && s.parts.some((q) => q.v?.meets) && ends.has((k + 1) % n) && ends.has((k + n - 1) % n), leans = L.some((s, k) => !high(s, k) && s.parts.some((q) => !upAt(q.v)));
  L.forEach((s, k) => { if (high(s, k) && (!up || leans)) s.parts = s.parts.map((q) => (q.v?.meets || upAt(q.v) === up ? q : { t: q.t, v: up ? stood(q.v) : leant(q.v) })); });
  if (up && L.every((s) => s.parts.every((q) => upAt(q.v)))) return written(sh, inParts(P, sh.slope.by || {}));      // a part between two others has nothing but its ends to slope: they stay as they are
  return written(sh, L);
}
const written = (sh, L) => { const { P, by } = outOfParts(L, sh.slope.by || {}), { by: _, ...rest } = sh.slope; return { profile: pts(P), slope: Object.keys(by).length ? { ...rest, by } : rest }; };
const alike = (sh, set) => JSON.stringify([sh.profile.pts.map((c) => c.p), sh.slope.by || {}]) === JSON.stringify([set.profile.pts.map((c) => c.p), set.slope.by || {}]);
// 'up', 'slope', 'some' of them, or null where there is no end
// A roof that leans on the house, turned so that its gable looks out: the sides that look away from the house stand up, all the others lean. null: nothing of it runs into a house, or no side looks away from it
export function frontSet(sh) {
  if (!sh?.slope || bends(sh)) return null; const P = flat(sh.profile), L = inParts(P, sh.slope.by || {}), n = L.length, way = L.map((s, k) => one([L[(k + 1) % n].a[0] - s.a[0], L[(k + 1) % n].a[1] - s.a[1]])), M = L.flatMap((s, k) => (s.parts.some((q) => q.v?.meets) ? [k] : [])), F = L.map((s, k) => !M.includes(k) && M.some((m) => way[m][0] * way[k][0] + way[m][1] * way[k][1] < -0.95)); if (!M.length || !F.some(Boolean) || F.every((f, k) => f || M.includes(k))) return null;
  L.forEach((s, k) => { if (!M.includes(k)) s.parts = [{ t: 0, v: (F[k] ? stood : leant)(s.parts[0].v) }]; }); return written(sh, L);
}
export function endsNow(sh) { const f = frontSet(sh); if (f && alike(sh, f)) return 'front'; const a = endsSet(sh, true); if (!a) return null; return alike(sh, a) ? 'up' : alike(sh, endsSet(sh, false)) ? 'slope' : 'some'; }
// A gable over a part of one straight side, from t0 to t1 along it (inches from its corner s). What was set for that part before is gone
export function partSet(sh, s, t0, t1) {
  const L = inParts(flat(sh.profile), sh.slope.by || {}), q = L[s], l = far(q.a, L[(s + 1) % L.length].a), at = (t) => q.parts.filter((p) => p.t <= t + 1e-6).at(-1).v, a = Math.max(0, Math.min(t0, t1)), b = Math.min(l, Math.max(t0, t1)), cuts = [...(a > 1 ? [{ t: 0, v: at(0) }] : []), ...q.parts.filter((p) => p.t > 1 && p.t < a - 1)];
  q.parts = [...cuts, { t: a > 1 ? a : 0, v: null }, ...(b < l - 1 ? [{ t: b, v: at(b) }] : []), ...q.parts.filter((p) => p.t > b + 1)]; return written(sh, L);
}
// The corner between two parts of a side, moved along it to t
export function partMoved(sh, corner, t) { const P = flat(sh.profile), L = inParts(P, sh.slope.by || {}); L.forEach((s, k) => { const l = far(s.a, L[(k + 1) % L.length].a); s.parts.forEach((q, j) => { if (j && q.i === corner) q.t = Math.max((s.parts[j - 1].t || 0) + 6, Math.min((s.parts[j + 1]?.t ?? l) - 6, t)); }); }); return written(sh, L); }

// ---------- what a roof is made of ----------
const kept = new WeakMap(), once = (sh, k, make) => { let m = kept.get(sh); if (!m) kept.set(sh, (m = {})); return k in m ? m[k] : (m[k] = make()); };
// Every side of a roof: { key, ring, edge, a, b: its ends on the wall line at the height of the walls (in space), d: along it, o: outward, S: how it is set (slope.js), own: a slope that belongs to a gable over
// a part of a wall, id: what it is set to, in short }
export const sidesOf = (sh) => once(sh, 'sides', () => {
  const F = frameOf(sh), all = []; [sh.profile, ...(sh.holes || [])].forEach((P, ring) => {
    if (P.smooth || P.pts.length < 3) return; const p = P.pts.map((c) => c.p), n = p.length, s = Math.sign(areaOf(p)) * (ring ? -1 : 1) || 1, by = Object.fromEntries(Object.entries(sh.slope.by || {}).filter(([k]) => (ring ? k.startsWith(`${ring}:`) : !k.includes(':'))).map(([k, v]) => [k.split(':').pop(), v])), [R] = returns({ ...sh.slope, by }, [{ p: s > 0 ? p : [...p].reverse(), edge: p.map((_, i) => (s > 0 ? i : (2 * n - 2 - i) % n)) }]);      // the roof on the left
    const put = (edge, a, b, d, o) => { const key = sideKey(ring, edge), S = sideOf(sh.slope, key); all.push({ key, ring, edge, a: spot(F, a), b: spot(F, b), d: one(plus(plus([0, 0, 0], F.u, d[0]), F.v, d[1])), o: one(plus(plus([0, 0, 0], F.u, o[0]), F.v, o[1])), l: far(a, b), S, own: typeof edge === 'string', id: JSON.stringify([S.p.length > 1 ? S.p : [[0, S.p[0][1]]], S.own ? S.over : null, ...(S.meets ? [1] : []), ...(isFlat(sh) && paraOf(sh.slope, key) ? [paraOf(sh.slope, key)] : [])]) }); };
    p.forEach((a, i) => { const b = p[(i + 1) % n], d = one([b[0] - a[0], b[1] - a[1]]); put(i, a, b, d, [d[1] * s, -d[0] * s]); });
    R.edge.forEach((e, i) => { if (typeof e !== 'string' || e.endsWith('=')) return; const a = [R.p[i][0], R.p[i][1]], d = R.p[i].d; put(e, a, a, d, [d[1], -d[0]]); });
  }); return all;
});
// Which sides change when nothing is picked: those that go up at the pitch of the whole roof, or else the ones set alike that are the longest together. With a side, all that are set like it
export function group(sh, key = null) {
  const L = sidesOf(sh), plain = JSON.stringify([[[0, sh.slope.pitch]], null]); if (key != null) { const s = L.find((q) => q.key === key); return s ? L.filter((q) => q.id === s.id) : []; }
  const sum = new Map(); for (const q of L) if ((q.S.eave != null || q.S.inn) && !q.own) sum.set(q.id, (sum.get(q.id) || 0) + q.l); const id = sum.has(plain) ? plain : [...sum].sort((a, b) => b[1] - a[1])[0]?.[0]; return L.filter((q) => q.id === id);
}
// What to set so that these sides go up as p says. Those that follow the whole roof go on doing so where one pitch is all there is to say
export function setSides(sh, L, p) {
  let s = sh.slope; const from = L[0]?.S.p[0][0], own = (q) => (p[0][0] === from ? q.S.p[0][0] : p[0][0]), main = L.length && !L[0].S.own && L.some((q) => !Object.hasOwn(s.by || {}, q.key) || s.by[q.key]?.p?.[0]?.length === 1), one_ = p.length === 1 && p[0][1] != null && (!p[0][0] || p[0][0] === from); if (main && one_) { s = { ...s, pitch: p[0][1] }; for (const q of L) s = withSide(s, q.key, own(q) ? { p: [[own(q)]] } : undefined); return { slope: s }; }
  // each goes on starting at the height of its own wall
  for (const q of L) { const v = sideFrom(swap(p, 0, [own(q), p[0][1]]), q.S.own ? q.S.over : null); s = withSide(s, q.key, v === s.pitch ? undefined : v); } return { slope: s };
}
// how high these sides go over their wall: above that no other pitch can begin
const topOver = (sh, L) => { const M = formOf(sh), Z = M && L.length ? L.map((q) => reachOf(sh, M, q).z) : []; return Z.length ? Math.max(1, Math.floor(Math.max(...Z)) - 1) : 600; };
// The numbers of the sides that change together, as numbersOf gives them (shapetool.js): their pitch, where it changes, the pitch above that, the eaves, how far a gable reaches out, the thickness
// What a dormer is on the roof it stands on: how wide, how high its front is over the slope, and where that front is: from the left end of the wall below it, looked at from outside, to its nearer edge, and in from that wall
const across = (sh, M, w) => { const q = frontOf(sh), F = frameOf(sh), P = flat(sh.profile).map((p) => spot(F, p)), D = P.map((p) => -((p[0] - q.M[0]) * q.o[0] + (p[1] - q.M[1]) * q.o[1])), S = P.map((p) => Math.sign((p[0] - q.M[0]) * q.d[0] + (p[1] - q.M[1]) * q.d[1]) || 1); return { profile: pts(P.map((_, i) => onto(F, [0, 1].map((k) => M[k] + (q.d[k] * S[i] * w) / 2 - q.o[k] * D[i]).concat(F.o[2])).slice(0, 2))) }; };
function placeNumbers(sh, shapes) {
  const q = frontOf(sh), main = shapes?.[standsOn(sh)], at = q && main && spotOn(main, q.M); if (!at) return []; const H = sh.slope.stands, l = at.l, d = [l.o[1], -l.o[0]], c0 = (l.b[0] - l.a[0]) * d[0] + (l.b[1] - l.a[1]) * d[1] > 0 ? l.a : l.b, t = (q.M[0] - c0[0]) * d[0] + (q.M[1] - c0[1]) * d[1] - q.w / 2, len = { min: 0, step: 0.5, max: 1200 }, r = (x) => Math.round(x * 1e4) / 1e4 + 0, go = (v, x) => across(sh, [0, 1].map((k) => q.M[k] + x[k] * v), q.w);
  return [{ k: 'w', l: 'Width', u: 'len', v: r(q.w), ...len, min: RULES.dormerFront.width, max: Math.floor(l.l), set: (w) => { const c = t + q.w / 2, m = Math.max(w / 2, Math.min(l.l - w / 2, c)); return across(sh, [0, 1].map((k) => q.M[k] + d[k] * (m - c)), w); } }, { k: 'front', l: 'Front height', u: 'len', v: r(H.h), ...len, min: RULES.dormerFront.least, max: 240, set: (h) => ({ slope: { ...sh.slope, stands: { ...H, h } } }) },
    { k: 'along', l: 'Along the wall', u: 'len', v: r(t), ...len, max: Math.max(0, Math.floor(l.l - q.w)), set: (v) => go(v - t, d) }, { k: 'in', l: 'In from the wall', u: 'len', v: r(at.f), ...len, set: (v) => go(v - at.f, l.o.map((x) => -x)) }];
}
// what the whole roof says goes for every side again
const same = (s, ...keys) => { let q = s; for (const k of Object.keys(s.by || {})) q = withOwn(q, k, Object.fromEntries(keys.map((x) => [x, undefined]))); return q; };
export function roofNumbers(sh, shapes = null) {
  const s = sh.slope, L = group(sh), S = L[0]?.S || sideOf(s, ''), f = Math.max(0, foot(S)), p = S.p, q = (x) => ({ slope: { ...s, ...x } }), pitched = (v) => (v ? (L.length ? setSides(sh, L, swap(p, f, [p[f][0], v])) : q({ pitch: v })) : { slope: leveled(s) }), half = held(quarter(p[f][1] / 2)), up = sidesOf(sh).some((x) => x.S.p[0][1] == null && !x.S.own), pitch = { ...steep, step: 0.25 }, len = { min: 0, step: 0.5 }, n = p[f + 1], tilt = { ...pitch, min: standsOn(sh) ? steep.min : -steep.max }, high = isFlat(sh) || S.inn, para = isFlat(sh) && Object.values(s.by || {}).every((v) => v?.para === undefined) ? paraOf(s, '') : isFlat(sh) ? paraOf(s, '') || sidesOf(sh).map((x) => paraOf(s, x.key)).find(Boolean) : null;
  return [...(standsOn(sh) ? placeNumbers(sh, shapes) : []), { k: 'pitch', l: 'Pitch', u: 'pitch', v: p[f][1] ?? s.pitch, ...tilt, set: pitched },
    ...(high ? [] : [{ k: 'turn', l: 'New pitch from', u: 'len', v: n?.[0] ?? 0, ...len, max: Math.max(n?.[0] ?? 0, topOver(sh, L)), set: (v) => setSides(sh, L, v <= p[f][0] ? p.filter((_, i) => i !== f + 1) : n ? swap(p, f + 1, [v, n[1]]) : [...p, [v, half]]) }]), ...(n && !high ? [{ k: 'upper', l: 'New pitch', u: 'pitch', v: n[1] ?? s.pitch, off: n[1] == null, ...pitch, set: (v) => setSides(sh, L, swap(p, f + 1, [n[0], v])) }] : []),
    { k: 'over', l: isFlat(sh) ? 'Overhang' : 'Eaves', u: 'len', v: s.over || 0, ...len, max: 120, set: (over) => q({ over }) }, ...(up && !isFlat(sh) ? [{ k: 'rake', l: 'Gable overhang', u: 'len', v: s.rake ?? (s.over || 0), ...len, max: 120, set: (rake) => q({ rake }) }] : []), { k: 'thick', l: 'Thickness', u: 'len', v: s.thick || 0, ...len, min: Math.min(1, s.thick || 0), max: 48, set: (thick) => q({ thick }) }, ...(isFlat(sh) && !standsOn(sh) ? parapet(para, (h, t) => ({ ...same(s, 'para', ...(para ? [] : ['over'])), ...(para ? {} : { over: 0 }), para: { h, t } })) : []),
    // one that rests on no walls says itself how high it stands
    ...(s.on?.length ? [] : ((F) => (level(F) ? [{ k: 'z', l: 'Above floor', u: 'len', v: F.o[2], ...len, max: 1200, set: (z) => ({ at: { o: [F.o[0], F.o[1], z], u: [...F.u], v: [...F.v] } }) }] : []))(frameOf(sh)))];
}
// The finished roof as this tool needs it: its solid, the slopes seen from above, and its lines. null if it cannot be made
export const formOf = (sh) => once(sh, 'form', () => {
  const m = solidOf({ ...sh, repeat: undefined }), F = frameOf(sh); if (m.say || !level(F) || normal(F)[2] < 0) return null; const top = m.t.map((t, i) => ({ t, i, f: m.faces[t.s] })).filter(({ t, f }) => f?.k === 'side' && f.part === 0 && f.edge != null && (() => { const [a, b, c] = t.map((i) => m.v[i]); return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 1e-6; })());
  return { m, top, lines: linesOf(m, top), z: F.o[2], thick: sh.slope.thick || 0, plane: !!m.plane };
});
// The same roof as it is beside the others (roofs.js): what is left of it, and of its lines those that are seen from above. The handles go by the roof alone, for its numbers are its own
const met = new WeakMap(), upper = (m) => m.t.map((t, i) => ({ t, i, f: m.faces[t.s] })).filter(({ t, f }) => { if (f?.k !== 'side' || f.part !== 0 || f.edge == null) return false; const [a, b, c] = t.map((i) => m.v[i]); return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) > 1e-6; });
export function seenOf(sh, shapes) {
  const M = formOf(sh), R = M && shapes?.[sh.id] ? metOf(shapes) : null, m = R?.parts.get(sh.id); if (!m || m === M.m) return M; const O = (R.group.get(sh.id) || []).map((id) => R.parts.get(id)).filter(Boolean), had = met.get(m); if (had && had.O.length === O.length && had.O.every((o, i) => o === O[i])) return had.F;
  const top = upper(m), over_ = O.map((o) => ({ m: o, top: upper(o) })), hid = (p) => over_.some((o) => { const h = over(o, p[0], p[1]); return h && h.z > p[2] + 0.1; }), lines = linesOf(m, top).flatMap((l) => {
    const n = Math.max(1, Math.min(24, Math.ceil(far(l.a, l.b) / 12))), at = (k) => plus(l.a, plus(l.b, l.a, -1), k / n), out = []; for (let k = 0; k < n; k++) { if (hid(at(k + 0.5))) continue; if (out.length && out.at(-1)[1] === k) out.at(-1)[1] = k + 1; else out.push([k, k + 1]); } return out.map(([a, b]) => ({ ...l, a: at(a), b: at(b) })); });
  const F = { ...M, m, top, lines }; met.set(m, { O, F }); return F;
}
// The lines of a roof, each with what it is: eave (a level rim), rake (a sloping rim), ridge, hip (they fold outward), valley (folds inward), turn (one side, two pitches). [{ kind, a, b, of: [side, side] }]
export function linesOf(m, top) {
  const E = new Map(), out = new Map(), end = (a, b) => endOf(m, a, b), nm = (f) => `${sideKey(f.ring, f.edge)}/${f.step || 0}`; for (const q of top) q.t.forEach((a, i) => { const b = q.t[(i + 1) % 3], k = a < b ? `${a},${b}` : `${b},${a}`; if (!E.has(k)) E.set(k, []); E.get(k).push({ ...q, a, b, c: q.t[(i + 2) % 3] }); });
  for (const L of E.values()) {
    const [p, q] = L, A = m.v[p.a], B = m.v[p.b], flat_ = Math.abs(A[2] - B[2]) < 1e-3 * far(A, B) + 1e-6; let kind, of = [nm(p.f)]; if (!q) { kind = end(p.a, p.b) || (flat_ ? 'eave' : 'rake'); if (kind === 'under') continue; } else { of.push(nm(q.f)); of.sort(); if (of[0] === of[1] || oneSurface(m, p.t.s, q.t.s)) continue; const C = m.v[p.c], D = m.v[q.c], u = plus(B, A, -1), v = plus(C, A, -1), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], w = plus(D, A, -1); if (Math.abs(n[0] * w[0] + n[1] * w[1] + n[2] * w[2]) < 0.01 * Math.hypot(...n)) continue; kind = p.f.ring === q.f.ring && p.f.edge === q.f.edge ? 'turn' : (n[0] * w[0] + n[1] * w[1] + n[2] * w[2]) * Math.sign(n[2]) > 0 ? 'valley' : flat_ ? 'ridge' : 'hip'; }
    const d = one(plus(B, A, -1)), s = d.findIndex((x) => Math.abs(x) > 1e-6), g = d[s] < 0 ? d.map((x) => -x) : d, off = plus(A, g, -(A[0] * g[0] + A[1] * g[1] + A[2] * g[2])), k = [!q && (kind === 'wall' || kind === 'valley') ? 'met' : kind, ...of, ...g.map((x) => x.toFixed(3)), ...off.map((x) => x.toFixed(1))].join(); if (!out.has(k)) out.set(k, { kind, of, g, P: [] }); const o = out.get(k); if (kind === 'wall') o.kind = kind; o.P.push([A, B]);      // along one line partly against a slope and partly against its edge: it is one line
  }
  // pieces that follow on each other are one line; with a gap between them, as behind two dormers side by side, they are two
  return [...out.values()].flatMap(({ kind, of, g, P }) => { const t = (p) => p[0] * g[0] + p[1] * g[1] + p[2] * g[2], Q = P.map((s) => s.sort((x, y) => t(x) - t(y))).sort((x, y) => t(x[0]) - t(y[0])), L = []; for (const [a, b] of Q) { const l = L.at(-1); if (l && t(a) < t(l.b) + 0.1) { if (t(b) > t(l.b)) l.b = b; } else L.push({ kind, of, a, b }); } return L; });
}
// Where another roof ends a slope: 'valley' where the two slopes meet, 'wall' where it stands against an upright face, 'under' where it goes on beneath the other one. null: it ends by itself
const ends = new WeakMap();
function endOf(m, a, b) {
  let E = ends.get(m); if (!E) { E = new Map(); m.t.forEach((t) => { if (m.faces[t.s]?.k === 'cut') for (let i = 0; i < 3; i++) E.set(`${t[i]},${t[(i + 1) % 3]}`, t); }); ends.set(m, E); } const t = E.size && E.get(`${b},${a}`); if (!t) return null; const [p, q, w] = t.map((i) => m.v[i]), u = plus(q, p, -1), v = plus(w, p, -1), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], f = m.faces[t.s];
  if (Math.abs(n[2]) < 1e-3 * Math.hypot(...n)) return f.of === 'end' ? null : 'wall'; return f.of === 'sheet' ? 'valley' : 'under';
}
const inTri = ([a, b, c], x, y) => { const D = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]), u = ((x - a[0]) * (c[1] - a[1]) - (y - a[1]) * (c[0] - a[0])) / D, v = ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / D; return u >= -1e-6 && v >= -1e-6 && u + v <= 1 + 1e-6 ? a[2] + u * (b[2] - a[2]) + v * (c[2] - a[2]) : null; };
// the slope over a point of the plan: { key, step, z: its upper face, i: a triangle of it }, or null
export function over(M, x, y) { let best = null; for (const q of M.top) { const z = inTri(q.t.map((i) => M.m.v[i]), x, y); if (z != null && (!best || z > best.z)) best = { key: sideKey(q.f.ring, q.f.edge), step: q.f.step || 0, z, i: q.i }; } return best; }
// Where a side goes, seen from its end: { c: the middle of it on the wall line, at the height of the walls; x, z: how far in and how high the end of its last slope is, or for an upright side how high the gable goes }
export function reachOf(sh, M, s) {
  const n = s.S.p.length - 1; let hi = null, lo = Infinity, up = -Infinity; const T = M.top.filter((q) => sideKey(q.f.ring, q.f.edge) === s.key), inn = (p) => -((p[0] - s.a[0]) * s.o[0] + (p[1] - s.a[1]) * s.o[1]), at = (p) => (p[0] - s.a[0]) * s.d[0] + (p[1] - s.a[1]) * s.d[1];
  for (const q of T) for (const i of q.t) { const p = m3(M, i), z = p[2] - M.z - M.thick; if (!hi || z > hi.z + 1e-6) hi = { x: inn(p), z }; lo = Math.min(lo, at(p)); up = Math.max(up, at(p)); }
  const base = plus(s.a, s.d, s.own ? (Number.isFinite(lo) ? (lo + up) / 2 : 0) : s.l / 2); if (s.S.p[0][1] == null) { let z = 0, c = base; for (let k = 0; k <= 24; k++) { const p = plus(plus(s.a, s.d, (s.l * (k + 0.001)) / 24.002), s.o, -0.05), h = over(M, p[0], p[1]); if (h && h.z - M.z - M.thick > z + 1e-3) { z = h.z - M.z - M.thick; c = p; } } return { c: [c[0], c[1], M.z], x: 0, z, n }; }
  return { c: [base[0], base[1], M.z], x: hi?.x ?? 0, z: hi?.z ?? 0, n };
}
const m3 = (M, i) => M.m.v[i];

// ---------- the three handles ----------
// Each is what the Shape tool pulls: { id, at: a point in space, dir: which way, pull: { word, unit, value(d), from(value), set(d) } }. alone: only this side, not those set like it
export function ridgeOf(sh, M, id, key = null) {
  const L = key != null ? sidesOf(sh).filter((q) => q.key === key) : group(sh), S = L[0]?.S; if (!S || S.eave == null || !M) return null; const n = S.p.reduce((k, q, i) => (q[1] != null ? i : k), 0), [z0, now] = S.p[n], mine = new Set(L.map((q) => q.key)); let hi = -Infinity;
  const T = M.top.filter((q) => mine.has(sideKey(q.f.ring, q.f.edge)) && (q.f.step || 0) === n); for (const q of T) for (const i of q.t) hi = Math.max(hi, M.m.v[i][2]); if (!Number.isFinite(hi)) return null;
  const R = M.lines.filter((l) => l.kind === 'ridge' && Math.abs(l.a[2] - hi) < 0.02 && l.of.some((o) => mine.has(o.split('/')[0]))).sort((a, b) => far(b.a, b.b) - far(a.a, a.b))[0], at = R ? plus(R.a, plus(R.b, R.a, -1), 0.5) : T.flatMap((q) => q.t).map((i) => M.m.v[i]).find((p) => Math.abs(p[2] - hi) < 0.02), z = Math.max(1, hi - M.z - M.thick - z0), v = (d) => held(quarter((now * (z + d)) / z));
  return { id, handle: 'ridge', key, line: R, at, dir: [0, 0, 1], pull: { word: 'Pitch', unit: 'pitch', value: v, from: (x) => (x / now - 1) * z, set: (d) => (key == null ? setSides(sh, L, swap(S.p, n, [z0, v(d)])) : { slope: withSide(sh.slope, key, sideFrom(swap(S.p, n, [z0, v(d)]), S.own ? S.over : null)) }) } };
}
// In the plan a ridge between two sides is pulled sideways: it keeps its height and the two sides go up to where it is
export function ridgeAcross(sh, M, id) {
  const r = ridgeOf(sh, M, id)?.line || M?.lines.filter((l) => l.kind === 'ridge').sort((a, b) => far(b.a, b.b) - far(a.a, a.b))[0]; if (!r) return null; const L = sidesOf(sh), [A, B] = r.of.map((o) => L.find((q) => q.key === o.split('/')[0])); if (!A || !B || A.own || B.own || Math.abs(A.d[0] * B.d[1] - A.d[1] * B.d[0]) > 1e-3) return null;
  const at = plus(r.a, plus(r.b, r.a, -1), 0.5), h = at[2] - M.z - M.thick, inn = (s) => -((at[0] - s.a[0]) * s.o[0] + (at[1] - s.a[1]) * s.o[1]), part = (s) => { const n = s.S.p.length - 1; if (s.S.p[n][1] == null) return null; let x = 0; for (let k = Math.max(0, foot(s.S)); k < n; k++) x += ((s.S.p[k + 1][0] - s.S.p[k][0]) * 12) / s.S.p[k][1]; return { s, n, x, z: s.S.p[n][0], far: inn(s) }; }, a = part(A), b = part(B); if (!a || !b || h < 1) return null;
  const room = (d) => { const need = (q) => q.x + ((h - q.z) * 12) / steep.max; return Math.max(need(a) - a.far, Math.min(b.far - need(b), d)); }, go = (sl, q, run) => withSide(sl, q.s.key, sideFrom(swap(q.s.S.p, q.n, [q.z, fine(((h - q.z) * 12) / (run - q.x))]), q.s.S.own ? q.s.S.over : null));
  return { id, handle: 'ridge', at, dir: A.o.map((x) => -x), pull: { word: 'Moved', value: room, from: (v) => v, set: (d0) => { const d = room(d0); return { slope: go(go(sh.slope, a, a.far + d), b, b.far - d) }; } } };
}
// The eave of a side: pulled outward along its slope. An upright side reaches out level. alone: this side gets eaves of its own, and its eave steps
export function eaveOf(sh, M, id, s, alone) {
  if (!M || s.own) return null; const { S } = s, up = S.p[0][1] == null, flat_ = isFlat(sh), f = foot(S), p = up ? 0 : S.p[f][1], k = p ? 12 / Math.hypot(12, p) : 1, g = reachOf(sh, M, s), out = plus(g.c, s.o, S.over), h = over(M, ...plus(out, s.o, -0.05)), at = [out[0], out[1], h ? h.z : M.z + (S.eave ?? 0) + M.thick], v = (d) => Math.max(0, Math.min(240, Math.round((S.over + d * k) * 4) / 4)), L = alone ? [s] : group(sh, s.key);
  const set = (d) => { const w = v(d); if (alone || S.own) { let q = sh.slope; for (const x of L) q = flat_ ? withOwn(q, x.key, { over: w }) : withSide(q, x.key, sideFrom(x.S.p, w)); return { slope: q }; } return { slope: flat_ ? { ...sh.slope, over: Math.min(120, w) } : up ? { ...sh.slope, rake: w } : { ...sh.slope, over: tidy(Math.min(120, (w * p) / sh.slope.pitch)) } }; };
  return { id, handle: 'eave', key: s.key, at, dir: one([s.o[0] * 12, s.o[1] * 12, up ? 0 : -p]), pull: { word: flat_ ? 'Overhang' : up ? 'Gable overhang' : 'Eaves', value: v, from: (x) => (x - S.over) / k, set } };
}
// The bar in the middle of a slope: where it is sets both pitches at once, the lower one from the wall up to it, the upper one from it to where the slope ended before, so that the ridge stays. Kept on
// the slope it only marks a height, and nothing changes until what is above it is told to be otherwise. On a gable it goes straight up and down
export function barOf(sh, M, id, s, alone, mark = null) {
  if (!M || s.own || s.S.inn || isFlat(sh)) return null; const { S } = s, g = reachOf(sh, M, s), p = S.p, up = p[0][1] == null, f = foot(S), L = alone ? [s] : group(sh, s.key), put = (q) => { let sl = sh.slope; for (const x of L) sl = withSide(sl, x.key, ((v) => (v === sl.pitch ? undefined : v))(sideFrom(q, x.S.own ? x.S.over : null))); return { slope: sl }; }, side = (x, z) => [g.c[0] - s.o[0] * x, g.c[1] - s.o[1] * x, M.z + z + M.thick];
  if (up) { const now = p[1]?.[0] ?? mark ?? g.z / 2, z1 = p[2]?.[0] ?? g.z; if (z1 < 3) return null; const v = (d) => Math.max(1, Math.min(z1 - 1, now + d)); return { id, handle: 'bar', key: s.key, at: [g.c[0] + s.o[0] * 3, g.c[1] + s.o[1] * 3, M.z + now], dir: [0, 0, 1], stands: true, mark: p[1] ? null : (d) => v(d), pull: { word: 'New pitch from', value: v, from: (x) => x - now, set: (d) => (p[1] ? put(swap(p, 1, [tidy(v(d)), p[1][1]])) : {}) } }; }
  const [z0, low] = p[f], n = p[f + 1]; let x1, z1, end = null;      // end: the place its upper part goes to
  if (n) { z1 = n[0]; x1 = ((z1 - z0) * 12) / low; if (n[1] != null) { const m = p[f + 2]; end = m ? { z: m[0], x: x1 + ((m[0] - z1) * 12) / n[1] } : { x: g.x, z: g.z }; } else end = { x: Infinity, z: g.z }; } else { end = { x: g.x, z: g.z }; z1 = mark ?? z0 + (g.z - z0) / 2; x1 = ((z1 - z0) * 12) / low; } if (end.z - z0 < 6) return null;
  // the bar put at x in and z up. on: it has stayed on the lower slope
  const put2 = (x, z, on) => { const l = on ? low : fine(held(((z - z0) * 12) / x)), run = ((z - z0) * 12) / l; if (n && n[1] == null) return { p: [...swap(p.slice(0, f + 1), f, [z0, l]), [tidy(z), null], ...p.slice(f + 2)], l, u: null }; if (!n && on) return { same: true, l }; const u = fine(held(((end.z - z) * 12) / Math.max(0.5, end.x - run))); return { p: [...swap(p.slice(0, f + 1), f, [z0, l]), [tidy(z), u], ...p.slice(f + 2)], l, u }; };
  return { id, handle: 'bar', key: s.key, at: side(x1, z1), dir: [0, 0, 1], x: x1, z: z1, low, z0, end, plane: { o: [g.c[0], g.c[1], M.z], u: s.o.map((x) => -x), v: [0, 0, 1] }, spot: side, put: put2, set: (q) => (q.same ? {} : put(q.p)), pull: { word: 'New pitch from', value: (d) => z1 + d, from: (v) => v - z1, set: (d) => { const z = Math.max(z0 + 1, Math.min(end.z - 1, z1 + d)), q = put2(x1, z, n && n[1] == null); return q.same ? {} : put(q.p); } }, mark: n ? null : (d) => z1 + d };
}

// the outline of a flat roof out to the edge of its eaves. Where one side in a straight line reaches out and the next does not, there is a step between them
function reached(P, sh, curved) {
  const over = sh.slope.over || 0, n = P.length, g = areaOf(P) < 0 ? -1 : 1, D = P.map((_, i) => (curved ? over : sideOf(sh.slope, `${i}`).over || 0)), N = P.map((a, i) => { const b = P[(i + 1) % n], l = far(a, b) || 1; return [((b[1] - a[1]) / l) * g, (-(b[0] - a[0]) / l) * g]; }); if (curved) return over ? grow([g < 0 ? [...P].reverse() : P], over, true)[0] : P;
  return P.flatMap((p, i) => { const h = (i + n - 1) % n, a = N[h], b = N[i], c = a[0] * b[1] - a[1] * b[0], out = (m, d) => [p[0] + m[0] * d, p[1] + m[1] * d]; if (Math.abs(c) < 1e-6) return Math.abs(D[h] - D[i]) < 0.01 ? [out(b, D[i])] : [out(a, D[h]), out(b, D[i])]; return [[p[0] + (D[h] * b[1] - D[i] * a[1]) / c, p[1] + (D[i] * a[0] - D[h] * b[0]) / c]]; });
}

// ---------- the tool ----------
// how many quick clicks this one is, as the computer counts them
let clicks = 1; if (typeof window !== 'undefined') window.addEventListener('mousedown', (e) => { clicks = e.detail || 1; }, true);
const NEAR = 10, WORD = (v, flat) => (v == null ? (flat ? 'Level' : 'Upright') : `${say(v)}`);
export class RoofTool extends ShapeTool {
  constructor(S, tell) { super(S, tell); this.next.roof = { pitch: 6, over: 12, thick: 8 }; this.ends = 'slope'; this.offer = null; this.part = 0; this.mark = null; }
  // put away with a pitch typed and not kept: the next roof has the pitch it had before, as with Esc
  unpitch() { if (this.offer && this.typed) { this.next.roof.pitch = this.pitch0; this.typed = ''; this.number(''); } }
  off() { this.unpitch(); super.off(); this.offer = null; this.part = 0; this.mark = null; this.at_ = null; this.cue = null; }
  // the roof in hand, while the Roof tray is open and nothing is being drawn
  get roof() { const sh = this.roofing && !this.offer && !this.drawing() && this.sh; return sh && sh.slope ? sh : null; }
  get form() { const sh = this.roof && this.now; return sh?.slope ? formOf(sh) : null; }
  busy() { return !!this.offer || super.busy(); }
  // ---------- a roof over the walls ----------
  // roofs a floor was put over since: one press lays them again, over what is still open to the sky, with the numbers they had
  old() { const s = this.S.state; return underFloor(s).filter((q) => !q.all && s.shapes[q.id].slope?.on?.length && !dormersOf(s, q.id).length).map((q) => s.shapes[q.id]); }      // as it is kept: what is only offered has them gone already
  // what one press gives: a roof on the walls of each part of this level that has none yet
  bare() { const no = this.old().map((q) => q.id), L = Object.values(this.shapes).filter((q) => (q.slope?.on || (bentRoof(q) && q.bend?.on))?.length && !q.cut && !no.includes(q.id)).flatMap((q) => q.slope?.on || q.bend.on); return this.S.roofRings(true).filter((r) => r.ids && !r.ids.some((id) => L.includes(id))); }
  roofOn(ring, z, ids, by, holes) { const { pitch, over, thick } = this.next.roof, sh = { make: 'extrude', as: 'roof', at: { o: [0, 0, z], u: [1, 0, 0], v: [0, 1, 0] }, profile: pts(ring), ...(holes?.length ? { holes: holes.map(pts) } : {}), slope: { pitch, over, thick, ...(ids ? { on: ids } : {}), ...(by ? { by } : {}) } }; return { ...sh, ...(this.ends === 'gable' ? endsSet(sh, true) || {} : {}) }; }
  overWalls() {
    this.say_ = null; this.d = this.draw = null; this.out = []; const all = this.S.roofRings(), L = this.bare(); if (!L.length && !all.length && this.S.now?.[ABOVE]?.length && Object.keys(this.S.now.walls).length) { this.offer = null; this.S.drop3(); this.sync(); this.warn('There is a floor over all of this level. Go up a level to put a roof on it'); return false; } if (!L.length) { this.offer = null; this.S.drop3(); this.sync(); if (!all.length) this.warn('Draw the walls first, or draw the outline of a roof'); else if (!all.some((r) => r.ids)) this.warn('These walls do not close round anything yet. Close them, or draw the outline of a roof'); else if (!this.roof) { this.S.select([this.first()]); this.sync(); } else this.warn('There is a roof over these walls already'); return false; }
    this.S.select([]); this.side = null; this.offer = { rings: L.map((r) => ({ id: this.S.rid(), ...r, z: r.z ?? this.S.roofSeat().z })) }; this.reoffer(); this.sync(); return true;
  }
  first() { return Object.values(this.shapes).filter((q) => isRoof(q) && !q.hide).sort((a, b) => Math.abs(areaOf(flat(b.profile))) - Math.abs(areaOf(flat(a.profile))))[0]?.id; }
  offered() { const L = this.offer.rings.map((r) => ({ t: 'addShape', id: r.id, shape: this.relaid(this.roofOn(r.ring, r.z, r.ids, r.by, r.holes), r.ids) })), old = this.old(); if (old.length) return { t: 'batch', ops: [...old.map((q) => ({ t: 'delShape', id: q.id })), ...L], label: 'Fitted the roof to the floor above it' }; return L.length === 1 ? { ...L[0], label: 'Put a roof over the walls' } : { t: 'batch', ops: L, label: `Put ${L.length} roofs over the walls` }; }
  relaid(sh, ids) { const was = this.old().find((q) => q.slope.on.some((id) => ids?.includes(id))); if (!was) return sh; const { on: _, by: _b, ...num } = was.slope; return { ...sh, ...(was.mat ? { mat: was.mat } : {}), ...(was.name ? { name: was.name } : {}), slope: { ...sh.slope, ...num } }; }
  // the walls changed under it while it was only offered: it is laid over them as they are now
  fresh_() { const O = this.offer; if (O.st === this.S.state) return; if (O.st) { const L = this.bare(); if (!L.length) { this.offer = null; return; } O.rings = L.map((r, i) => ({ id: O.rings[i]?.id || this.S.rid(), ...r, z: r.z ?? this.S.roofSeat().z })); } O.st = this.S.state; }
  reoffer() { if (this.offer) this.fresh_(); if (this.offer) { const no = this.S.tryOp(this.offered()); this.offer.no = no; this.trouble(no); } }
  // a number typed while a roof is offered is its pitch: the roof on offer follows as one types. null: it cannot be read, or no roof is that steep
  pitchTyped() { const v = UNITS.pitch.read(this.typed); return Number.isFinite(v) && Math.abs(v) <= 36 ? v : null; }
  typePitch(c) {
    const R = this.next.roof; if (!this.typed) this.pitch0 = R.pitch; this.typed = c === '\b' ? this.typed.slice(0, -1) : this.typed + c; const v = this.typed ? this.pitchTyped() : null; R.pitch = v ?? this.pitch0; this.say_ = null; this.reoffer();
    this.number(this.typed ? `Pitch ${this.typed}▏${v != null ? `  = ${say(v)}` : ''}` : '', this.last || { clientX: innerWidth / 2, clientY: innerHeight / 2 }); this.sync(); return true;
  }
  accept() { const O = this.offer; if (!O) return false; if (this.typed) { if (this.pitchTyped() == null) { this.warn('Type a pitch like 9, 9/12 or 34 deg, up to 36 in 12'); return true; } this.typed = ''; this.number(''); } const op = this.offered(), ids = O.rings.map((r) => r.id); this.offer = null; if (!this.S.commit(op)) { this.offer = O; this.reoffer(); return true; } this.S.select([ids.sort((a, b) => Math.abs(areaOf(flat(this.shapes[b].profile))) - Math.abs(areaOf(flat(this.shapes[a].profile))))[0]]); this.make = 'slope'; this.sync(); return true; }
  // the closed walls an outline was drawn round: it was drawn to their middle lines or to their inside, a wall's thickness off at most, and means them
  wallsOf(P) { const Q = straight(P); return this.S.roofRings().find((r) => { const R = straight(r.ring); return r.ids && R.length === Q.length && Q.every((p) => R.some((q) => far(p, q) < 18)); }) || null; }
  rest(on) { const sh = this.sh; if (standsOn(sh)) { this.warn('A dormer has walls of its own, and they stand on the roof'); return; } if (!on || !sh?.slope || bends(sh)) return super.rest(on); const F = frameOf(sh), W = level(F) && this.wallsOf(flat(sh.profile).map((p) => spot(F, p).slice(0, 2))); if (!W || this.S.wallsUnder(flat(sh.profile).map((p) => spot(F, p).slice(0, 2)))) return super.rest(on); const L = inParts(flat(sh.profile), sh.slope.by || {}); L.forEach((s) => { const p = spot(F, s.a), q = W.ring.reduce((b, x) => (far(x, p) < far(b, p) ? x : b)); s.a = onto(F, [q[0], q[1], F.o[2]]).slice(0, 2); }); const set = written(sh, L); this.edit({ ...set, slope: { ...set.slope, on: W.ids } }, 'Set a roof on its walls'); }
  // A flat roof whose corners can be pulled up or down one by one: a plate as thick as it was, at the height it was at, out to the overhang each side had: none where it meets
  // a wall or another roof. It keeps the list of its walls and goes with them (shapes.js, bentRoof; follow.js, bentWith)
  bend() {
    if (this.offer && !this.accept()) return; const sh = this.sh; if (!sh?.slope || sh.slope.pitch || standsOn(sh)) return this.warn('Only a flat roof can be bent. Set its pitch to 0 first');
    const F = frameOf(sh), plan = (p) => spot(F, p).slice(0, 2), P = flat(sh.profile).map(plan), out = reached(P, sh, bends(sh)), r2 = (x) => Math.round(x * 100) / 100, Q = straight(out.map((p) => p.map(r2))), on = sh.slope.on;
    if (this.S.commit({ t: 'setShape', id: this.id, set: { slope: null, bend: on?.length ? { on } : {}, ...(sh.holes ? { holes: sh.holes.map((h) => ({ pts: flat(h).map((p) => ({ p: plan(p).map(r2) })) })) } : {}), h: r2(Math.max(1, sh.slope.thick || 8)), at: { o: [0, 0, r2(F.o[2])], u: [1, 0, 0], v: [0, 1, 0] }, profile: { pts: Q.map((p) => ({ p })) } }, label: 'Made a flat roof that bends' })) this.S.openShape();
  }
  // all ends upright, or sloping. While a roof is only offered it is offered that way
  setEnds(up) { this.ends = up ? 'gable' : 'slope'; if (this.offer) { this.reoffer(); return this.sync(); } const sh = this.roof; if (!sh) return this.sync(); if (standsOn(sh)) return void this.frontEnd(up); const set = endsSet(sh, up); if (!set) return this.warn('It has no end where a ridge could come out: click one of its sides instead'); this.side = this.mark = null; if (!alike(sh, set)) this.edit(set, up ? 'Made the ends of a roof upright' : 'Made the ends of a roof slope'); else this.sync(); }
  setFront() { const sh = this.roof, set = sh && frontSet(sh); if (!set) return; this.side = this.mark = null; if (!alike(sh, set)) this.edit(set, 'Turned the gable of a roof to the front'); else this.sync(); }
  // the one end of a dormer is its front
  frontEnd(up) { const f = frontOf(this.sh); if (!f) return; const key = sideKey(0, f.at); if ((sidesOf(this.sh).find((q) => q.key === key)?.S.p[0][1] == null) === up) return this.sync(); const was = this.side; this.side = key; this.gable(up); this.side = was; this.sync(); }
  hasFront() { return !!(this.roof && !standsOn(this.sh) && frontSet(this.now)); }
  endsAre() { if (!this.offer && this.roof && standsOn(this.now)) { const f = frontOf(this.now), k = f && sideKey(0, f.at); return sidesOf(this.now).find((q) => q.key === k)?.S.p[0][1] == null ? 'up' : 'slope'; } return this.offer ? (this.ends === 'gable' ? 'up' : 'slope') : this.roof ? endsNow(this.now) : this.ends === 'gable' ? 'up' : 'slope'; }
  shaped(h) {
    if (!this.roofing || this.make !== 'slope') return super.shaped(h); const O = this.out[0]; if (!O) return null; const W = level(O.F) && !bends({ profile: O.profile }) ? this.wallsOf(flat(O.profile).map((p) => spot(O.F, p).slice(0, 2))) : null, z = W ? W.z : O.host && O.host.kind !== 'slab' ? O.F.o[2] : this.S.roofSeat().z;
    if (!level(O.F)) return null; if (W) return this.roofOn(W.ring, z, W.ids, W.by, W.holes); const Q = flat(O.profile).map((p) => spot(O.F, p).slice(0, 2)), P = clearOf(this.S.state, bends({ profile: O.profile }) ? Q : toFace(Q, this.S.roofRings().filter((r) => lies(Q, r.ring)).map((r) => r.ring))), A = bends({ profile: O.profile }) ? { P, by: {} } : against(P, [...this.S.roofRings().map((r) => r.ring).filter((r) => !lies(P, r)), ...(this.S.state[ABOVE] || []).map((r) => r.map(([x, y]) => [x * 6, y * 6]))]); return { ...this.roofOn(A.P, z, null, Object.keys(A.by).length < A.P.length && Object.keys(A.by).length ? A.by : null), ...(bends({ profile: O.profile }) ? { profile: O.profile, at: { o: [O.F.o[0], O.F.o[1], z], u: [...O.F.u], v: [...O.F.v] } } : {}) };
  }
  settle(h) { return this.offer ? this.accept() : super.settle(h); }
  take(k) { if (!this.roofing) return super.take(k); const on = this.draw === k; this.unpitch(); this.offer = null; this.side = this.mark = null; super.take(k); this.make = 'slope'; if (on) this.S.drop3(); this.sync(); }
  begin(roof = false) {
    this.roofing = !!roof; if (!roof) { this.offer = null; if (this.make0) this.make = this.make0; this.make0 = null; return super.begin(); } this.make0 ??= this.make; this.open = true; this.part = 0; this.mark = null; if (isRoof(this.sh)) { this.make = 'slope'; return this.sync(); }
    this.make = 'slope'; if (this.S.ids().length) this.S.select([]); const id = this.first(); if (this.bare().length || (!id && this.S.now?.[ABOVE]?.length)) return void this.overWalls(); if (id) this.S.select([id]); this.sync();
  }
  leave() { this.unpitch(); const was = this.offer; super.leave(); this.offer = null; this.roofing = false; if (was) this.S.drop3(); }
  drop() { this.unpitch(); this.offer = null; const r = super.drop(); if (this.roofing) { this.make = 'slope'; this.sync(); } return r; }
  born(shape) { const r = super.born(shape); if (r && this.roofing) this.make = 'slope'; return r; }

  // ---------- which side ----------
  sync() { const id = this.id, v3 = this.in3d; if (this.was3 !== v3) { this.was3 = v3; this.at_ = null; } if (this.held) { this.held.v3 ??= v3; if (this.held.v3 !== v3) { this.held = null; this.typed = ''; this.number(''); } }      // another view: the number that could be typed is let go
    if (this.held_ !== id) { this.held_ = id; this.side = this.mark = null; this.part = 0; this.cue = null; } const sh = this.sh; if (this.side != null && sh?.slope && !sidesOf(sh).some((q) => q.key === this.side)) { this.side = this.mark = null; this.part = 0; } super.sync(); }
  // the mark a bar was left at on this side
  markOf(key) { return this.mark && this.mark.key === key ? this.mark.z : null; }
  sideKept(key) { return sidesOf(this.now).find((q) => q.key === key); }
  // the side whose handles show: the one that is picked, else the one under the pointer, else a long one that looks this way
  lead() {
    const sh = this.now, L = sidesOf(sh).filter((q) => !q.own && !(q.S.meets && q.S.eave == null)); if (this.side != null) return L.find((q) => q.key === this.side) || null; if (this.cue && L.some((q) => q.key === this.cue.key)) return L.find((q) => q.key === this.cue.key);
    const G = isFlat(sh) ? L : group(sh), eye = (q) => { if (!this.in3d) return q.o[1]; const a = this.client(q.a), b = this.client(plus(q.a, q.o, 50)); return (b[1] - a[1]) / 50; }; return [...G].filter((q) => !q.own).sort((a, b) => (eye(b) > 0) - (eye(a) > 0) || b.l - a.l)[0] || null;
  }
  handles3() {      // on a dormer the bar for a second pitch is left out: it is so small that the bar would lie where one takes hold of it to move it. That number is in the tray
    const sh = this.now, M = this.form, s = M && this.lead(), id = this.id; if (!M || this.sh.lock) return []; const alone = this.side != null; return [this.in3d ? null : ridgeAcross(sh, M, id), s && eaveOf(sh, M, id, s, alone), s && !standsOn(sh) && ((q) => (q && (this.in3d || !q.stands) ? q : null))(barOf(sh, M, id, s, alone, this.markOf(s.key))), ...(this.in3d ? [] : this.corners())].filter(Boolean).map((t) => (t.handle === 'eave' ? this.clearOf(t, s) : t)).filter((t) => !this.in3d || this.drag?.live || !this.v?.covered?.(t.at));
  }
  // the mark on an eave sits in the middle of it; where another roof covers that place, in the middle of the longest piece that is seen
  clearOf(t, s) {
    const V = seenOf(this.now, this.S.now.shapes), on = (p) => (p[0] - t.at[0]) * s.d[0] + (p[1] - t.at[1]) * s.d[1], L = (V?.lines || []).filter((l) => l.kind === 'eave' && l.of.includes(s.key) && Math.abs((l.a[0] - t.at[0]) * s.o[0] + (l.a[1] - t.at[1]) * s.o[1]) < 2).map((l) => [on(l.a), on(l.b)].sort((a, b) => a - b)); if (!L.length || L.some(([a, b]) => a < 3 && b > -3)) return t;
    const [a, b] = L.sort((p, q) => q[1] - q[0] - p[1] + p[0])[0]; return { ...t, at: plus(t.at, s.d, (a + b) / 2) };
  }
  // in the plan: where two parts of one side meet, to be moved along it
  corners() { const sh = this.now, F = frameOf(sh); if (bends(sh)) return []; const L = inParts(flat(sh.profile), sh.slope.by || {}); return L.flatMap((s, k) => { const b = L[(k + 1) % L.length].a, d2 = one([b[0] - s.a[0], b[1] - s.a[1]]), d = one(plus(plus([0, 0, 0], F.u, d2[0]), F.v, d2[1])); return s.parts.slice(1).map((q) => ({ id: this.id, handle: 'part', i: q.i, at: spot(F, sh.profile.pts[q.i].p), dir: d, pull: { word: 'Moved', value: (x) => x, from: (x) => x, set: (x) => partMoved(sh, q.i, q.t + x) } })); }); }
  mainArrow() { const sh = this.now; if (!sh?.slope || sh.lock) return super.mainArrow(); const M = formOf(sh); if (!M) return null; const t = ridgeOf(this.sh, formOf(this.sh) || M, this.id, this.roofing ? this.side : null); if (!t) return null; const n = ridgeOf(sh, M, this.id, this.roofing ? this.side : null); return n ? { ...t, at: n.at } : t; }
  arrowAt() { return this.roof ? (this.S.ids().length && !this.cueWall ? this.mainArrow() : null) : super.arrowAt(); }
  handles() { return this.roof && this.sh.slope.on ? [] : super.handles(); }
  // a line on the screen between two points in space, and how far the pointer is from it
  off_(p, a, b) { const A = this.client(a), B = this.client(b), l = far(A, B) || 1, t = Math.max(0, Math.min(1, ((p[0] - A[0]) * (B[0] - A[0]) + (p[1] - A[1]) * (B[1] - A[1])) / l / l)); return Math.hypot(p[0] - A[0] - (B[0] - A[0]) * t, p[1] - A[1] - (B[1] - A[1]) * t); }
  // the bar as it is drawn: a short level piece along its side, one size on the screen
  barLine(t) { const s = this.sideKept(t.key), k = far(this.client(t.at), this.client(plus(t.at, s.d, 10))) / 10 || 1, w = Math.min(s.l / 3, 17 / k); return [plus(t.at, s.d, -w), plus(t.at, s.d, w)]; }
  // the handle under the pointer: its own first, then the whole line of an eave, which is that side's eave too
  handleAt(p, touch = false) {
    const near = NEAR * (touch ? 1.8 : 1); let best = null; for (const t of this.handles3()) { const d = t.handle === 'bar' ? this.off_(p, ...this.barLine(t)) : far(p, this.client(t.at)); if (d < near && (!best || d < best.d)) best = { d, t }; } return best?.t || null;
  }
  // The side a place belongs to: { key, step, z }. In the plan the line of the wall and that of the eave come first, for an end that stands up is nothing but its line; in 3D a wall under the roof is its side too
  sideIn(p) {
    const sh = this.now, M = this.form; if (!M) return null; const w = this.raw({ clientX: p[0], clientY: p[1] }, { o: [0, 0, 0], u: [1, 0, 0], v: [0, 1, 0] }); if (!w) return null; let best = null;
    for (const s of sidesOf(sh)) { if (s.own || s.S.meets) continue; for (const k of [0, s.S.over]) { const d = this.off_(p, plus(s.a, s.o, k), plus(s.b, s.o, k)); if (d < 6 && (!best || d < best.d)) best = { d, s }; } } if (best) return { key: best.s.key, step: Math.max(0, best.s.S.p.length > 1 && best.s.S.p[0][1] == null ? 0 : 0), line: true };
    const h = over(M, w[0], w[1]); return h && { key: M.plane ? this.nearSide(w) : h.key, step: h.step, z: h.z - M.z - M.thick };
  }
  // one plane belongs to all its sides: the one that is nearest is meant
  nearSide(p) { let best = null; for (const s of sidesOf(this.now)) { if (s.own || s.S.meets) continue; const t = Math.max(0, Math.min(s.l, (p[0] - s.a[0]) * s.d[0] + (p[1] - s.a[1]) * s.d[1])), d = Math.hypot(p[0] - s.a[0] - s.d[0] * t, p[1] - s.a[1] - s.d[1] * t); if (!best || d < best.d) best = { d, k: s.key }; } return best?.k ?? '0'; }
  sideOn(h) {
    const sh = this.now, M = this.form; if (!M || !h?.point) return null; const f = h.face?.of, z = h.point[2] - M.z - M.thick; if (h.kind === 'shape') { if (h.id !== this.id || !h.mine) return null; if (f?.k === 'side' && f.edge != null && f.part !== 2) return { key: M.plane ? this.nearSide(h.point) : sideKey(f.ring, f.edge), step: Math.max(0, f.step || 0), z, face: h.face, point: h.point }; } else if (h.kind !== 'wall' || !h.mine) return null;
    // a dormer has its own walls, and what they stand on has others
    if (h.kind === 'wall' && (standsOn(sh) ? !sh.slope.on.includes(h.id) : this.S.state.walls[h.id]?.stands)) return null;
    let best = null; for (const s of sidesOf(sh)) { if (s.own) continue; const n = h.normal[0] * s.o[0] + h.normal[1] * s.o[1], q = plus(h.point, s.a, -1), t = q[0] * s.d[0] + q[1] * s.d[1], d = Math.abs(q[0] * s.o[0] + q[1] * s.o[1] - (h.kind === 'wall' ? 0 : s.S.over)); if (n < 0.7 || t < -s.S.over - 1 || t > s.l + s.S.over + 1 || d > 3) continue; if (!best || d < best.d) best = { d, s }; }
    return best && { key: best.s.key, step: 0, z: h.point[2] - M.z, wall: h.kind === 'wall' };
  }
  // which of the pitches of a side is meant at that place: 0 the lowest, 1 what is above the height where it changes, or above where the bar was left
  partAt(c) { const s = this.sideKept(c.key), m = this.markOf(c.key); if (!s) return 0; if (s.S.p.length > 1) return c.z != null && !c.line ? (c.step > 0 || (c.wall && c.z > s.S.p[1][0]) ? 1 : 0) : 0; return m != null && c.z != null && !c.line && c.z > m ? 1 : 0; }
  // a side is clicked: it is picked, and only it changes from now on. Clicked again it stands up, or slopes again
  clicked(c, e) {
    const s = this.sideKept(c.key), part = this.partAt(c); if (!s) return; if (this.side === c.key && clicks > 1) return this.sync();      // the second click of two quick ones: the first has picked the side, and that is all that was meant
    if (this.side === c.key && !s.own && (this.part === part || (part && this.markOf(c.key) != null))) return this.flip(part); this.side = c.key; this.part = part; this.held = null; const t = this.sidePull(s, part); if (t) { this.held = { kind: 'pull', t }; this.number(`${WORD(this.pitchOf(s, part), isFlat(this.now))}  type a number`, e); } this.sync();
  }
  // said in the tray: the number that could be typed is let go
  gable(up) {
    if (this.roofing && this.sh?.slope && isFlat(this.sh)) { this.held = null; this.number(''); if (this.side == null) return; const f = fallOf(this.sh.slope); if ((f?.key === this.side) === !up) return; return void this.edit({ slope: fallTo(this.sh.slope, this.side, up ? 0 : f?.p > 0 ? f.p : RULES.roofFall.value) }, up ? 'Laid a roof level' : 'Made a flat roof fall to one side'); }
    if (this.roofing) { this.held = null; this.number(''); } const sh = this.sh, main = standsOn(sh) && this.shapes[standsOn(sh)], f = main && frontOf(sh), at = f && spotOn(main, f.M), key = f && sideKey(0, f.at); if (!at || this.side == null || this.side === key || (sideOf(sh.slope, this.side).p[0][1] == null) === up) return super.gable(up);
    // A cheek of a dormer. On its own where that can stand. With one cheek upright and the other sloping the roof leans over the whole width, and on a wide dormer that is higher than the house: then the other cheek goes with it. With both
    // upright only the front slopes, and that has to be so much flatter than the roof behind it that they meet below its ridge: where it is not, it is set to a half, a third or a quarter of that, the steepest that can stand. What changed besides is said
    const cheeks = f.cheeks.map((l) => sideKey(0, l.i)), set1 = (s, k) => { const S = sideOf(s, k), more = S.p.slice(1); return withSide(s, k, !up && !more.length && !S.own ? undefined : sideFrom([[S.p[0][0], up ? null : s.pitch], ...more], S.own ? S.over : null)); }, one_ = set1(sh.slope, this.side), both = cheeks.filter((k) => k !== this.side && (sideOf(sh.slope, k).p[0][1] == null) !== up).reduce(set1, one_);
    const S = f.front.S, flat_ = (s, p) => (S.p.length === 1 && !S.p[0][0] && !S.own && cheeks.every((c) => sideOf(s, c).p[0][1] == null) ? withSide({ ...s, pitch: p }, key, undefined) : withSide(s, key, sideFrom([[S.p[0][0], p]], S.own ? S.over : null))), leans = up && S.p[0][1] != null, A = [[one_, null], ...(both !== one_ ? [[both, `Its other side ${up ? 'stands up' : 'slopes'} too: with only one, its ridge would be higher than the main roof`]] : []), ...(leans ? [2, 3, 4].map((n) => Math.max(steep.min, quarter(at.p / n))).flatMap((p) => [[flat_(one_, p), `Its front goes up at ${say(p)} now, so that it meets the roof behind it below the ridge`], ...(both !== one_ ? [[flat_(both, p), `Its other side stands up too, and its front goes up at ${say(p)}, so that it meets the roof behind it below the ridge`]] : [])]) : [])];
    const no = A.map(([slope]) => this.S.tryOp({ t: 'setShape', id: this.id, set: { slope } })), k = no.findIndex((x) => !x); this.S.drop3(); const [slope, more] = A[k] || A[0]; if (this.edit({ slope }, up ? 'Made a cheek of a dormer upright' : 'Made a cheek of a dormer slope') && more) this.S.toast(more);
  }
  // every side but this one stands up: the whole roof is one slope, and water runs to this side. What a side runs into goes on
  lone() {
    const sh = this.sh; if (!sh?.slope || this.side == null) return; this.held = null; this.number(''); if (isFlat(sh)) return this.gable(false); const S = sideOf(sh.slope, this.side), slope = sidesOf(sh).filter((q) => !q.own && !q.S.meets).reduce((s, q) => { const o = q.S.own ? q.S.over : null; return withSide(s, q.key, q.key === this.side ? (S.p[0][1] == null ? sideFrom([[S.p[0][0], sh.slope.pitch]], o) : sideFrom(S.p, o)) : sideFrom([[q.S.p[0][0], null]], o)); }, sh.slope);
    for (const k of Object.keys(slope.by || {})) if (/[+-]$/.test(k)) delete slope.by[k]; this.edit({ slope }, 'Made a roof one slope');
  }
  upper(up) { if (this.roofing) { this.held = null; this.number(''); } super.upper(up); }
  pitchOf(s, part) { const p = s.S.p; return part && p[1] ? p[1][1] : p[0][1]; }
  sidePull(s, part) { if (isFlat(this.now)) { const now = s.S.p[0][1] ?? 0; return { id: this.id, at: s.a, dir: [0, 0, 1], pull: { word: 'Fall', unit: 'pitch', value: (d) => (now + d ? either(now + d) : 0), from: (v) => v - now, set: (d) => ({ slope: fallTo(this.sh.slope, s.key, now + d ? either(now + d) : 0) }) } }; } const p = s.S.p, k = part && p[1] ? 1 : 0, now = p[k][1] ?? this.now.slope.pitch; return { id: this.id, at: s.a, dir: [0, 0, 1], pull: { word: 'Pitch', unit: 'pitch', value: (d) => either(now + d), from: (v) => v - now, set: (d) => ({ slope: withSide(this.sh.slope, s.key, sideFrom(swap(p, k, [p[k][0], either(now + d)]), s.S.own ? s.S.over : null)) }) } }; }
  flip(part) {
    const s = this.sideKept(this.side), m = this.markOf(this.side); if (!s) return; if (isFlat(this.now)) { this.gable(fallOf(this.now.slope)?.key === this.side); return this.sync(); } const p = s.S.p, k = part && p[1] ? 1 : 0; this.held = null; this.number('');
    if (part && !p[1] && m != null) { const up = p[0][1] == null, was = this.sh.slope; this.mark = null; this.edit({ slope: withSide(was, s.key, sideFrom([...p, [tidy(m), up ? was.pitch : null]], s.S.own ? s.S.over : null)) }, up ? 'Made the top of a side slope' : 'Made the top of a side upright'); this.part = 1; return this.sync(); }
    if (k) this.upper(p[1][1] != null); else this.gable(p[0][1] != null); this.sync();
  }

  // ---------- the pointer ----------
  down(e) {
    if (!this.roofing || this.S.placing || e.button) return super.down(e); const here = [e.clientX, e.clientY], touch = e.pointerType === 'touch'; if (this.offer) { this.at0 = here; this.moved = false; this.press = { offer: true }; return !this.in3d; }
    if (!this.roof || this.d || this.path || this.draw || this.wait) { if (this.drawing()) return super.down(e); this.at0 = here; this.moved = false; const h = this.in3d ? this.pickNear(...here, touch) : null; if (this.pressUp(here, h)) return true; if (!this.in3d) return this.pressRoof(here) || super.down(e); this.press = { id: h?.kind === 'shape' && h.mine ? h.id : null }; return false; }
    this.at0 = here; this.moved = false; if (this.held) { this.held = null; this.typed = ''; this.number(''); this.tell(); } const lock = () => { if (!this.sh.lock) return false; this.S.toast('Locked. Press L to unlock it.'); return true; };
    if (!this.in3d) {
      const t = this.handleAt(here, touch); if (t) { if (!lock()) this.grab_(t, here); return true; } if (this.pressUp(here, null)) return true; if (!this.sh.slope.on && this.grab(here, 9)?.kind !== undefined && this.grab(here, 9).kind !== 'edge') return super.down(e); const c = this.sideIn(here); if (!c) return this.pressRoof(here);
      this.press = { side: c }; this.drag = c.line ? { kind: 'line', key: c.key, here } : this.sh.slope.on && !this.sh.lock ? { kind: 'across', main: this.id, key: c.key, here } : { kind: this.sh.slope.on ? 'none' : 'carry', from: this.raw(e, { o: [0, 0, 0], u: [1, 0, 0], v: [0, 1, 0] }), say: 'It rests on its walls and goes where they go' }; this.show(); return true;
    }
    const a = this.arrowAt(); if (a && this.v.onArrow(...here, touch ? 22 : 12)) { if (!lock()) this.startPull(a, here); return true; } const t = this.handleAt(here, touch); if (t) { if (!lock()) this.grab_(t, here); return true; }
    const h = this.pickNear(...here, touch); if (this.pressUp(here, h)) return true; const c = this.sideOn(h), L = this.eaveLine(here, h, touch); if (L) { this.press = { side: L }; this.drag = this.sh.lock ? { kind: 'none' } : { kind: 'line', key: L.key, here }; return true; } if (c) { this.press = { side: c }; if (c.wall) return false; this.drag = c.face && !lock() ? { kind: 'across', main: this.id, key: c.key, here, h, c } : { kind: 'none' }; return true; }
    this.press = { id: h?.kind === 'shape' && h.mine ? h.id : null, other: h?.kind }; return false;
  }
  // ---------- dormers ----------
  // The roof that is seen at this place, dormers and all: h, what the pointer is on in 3D, or null in the plan
  roofHere(p, h) {
    if (this.in3d) return !h?.mine ? null : h.kind === 'shape' && isRoof(this.shapes[h.id]) ? h.id : h.kind === 'wall' ? dormerOf(this.S.state, h.id)?.id || null : null; const w = this.raw({ clientX: p[0], clientY: p[1] }, { o: [0, 0, 0], u: [1, 0, 0], v: [0, 1, 0] }); let best = null;
    for (const sh of Object.values(this.shapes)) { if (!isRoof(sh) || sh.hide) continue; const M = seenOf(sh, this.shapes), q = M && over(M, w[0], w[1]); if (q && (!best || q.z > best.z)) best = { id: sh.id, z: q.z }; } return best?.id || null;
  }
  // A press on a dormer takes hold of it, whichever roof is in hand, and one on a slope of any other roof begins the next one there. Not dragged, it picks what is there. false: neither
  pressUp(here, h) {
    const id = this.roofHere(here, h), sh = this.shapes[id]; if (!sh) return false; const own = id === this.id, up = !!standsOn(sh); if (up) { const c = own ? (this.in3d ? this.sideOn(h) : this.sideIn(here)) : null; this.press = c ? { side: c } : { pick: id }; const main = this.shapes[standsOn(sh)], f = frontOf(sh), at = f && main && spotOn(main, f.M); this.drag = sh.lock || !at ? { kind: 'none', say: sh.lock ? 'Locked. Press L to unlock it' : null } : { kind: 'shift', id, main, f, at, here, p0: this.onSlope(here, at, f.M) }; return true; }
    if (own || (!sh.slope.on && !this.in3d) || (this.in3d && !(h.normal?.[2] > 0.05))) return false; const M = formOf(sh), w = this.in3d ? h.point : this.raw({ clientX: here[0], clientY: here[1] }, { o: [0, 0, 0], u: [1, 0, 0], v: [0, 1, 0] }), q = M && over(M, w[0], w[1]); if (!q) return false; this.press = { pick: id }; this.drag = sh.lock ? { kind: 'none', say: 'Locked. Press L to unlock it' } : { kind: 'across', main: id, key: q.key, here, h, c: { key: q.key, step: q.step, z: q.z - M.z - M.thick } }; return true;
  }
  // the wall of a dormer that is under the side that is picked
  wallOf() { const sh = this.sh, f = this.side != null && standsOn(sh) && frontOf(sh); if (!f) return null; const k = f.L.findIndex((l) => l.key === this.side), n = k < 0 ? -1 : (k - f.L.indexOf(f.front) + 4) % 4; return sh.slope.on[{ 0: 0, 1: 1, 3: 2 }[n]] || null; }
  // where the pointer is on the slope at a place of it: [along its wall, in from it], in inches in the plan
  onSlope(p, at, M) { const o = at.l.o, d = [-o[1], o[0]], k = 12 / Math.hypot(12, at.p || 0); if (!this.in3d) { const w = this.raw({ clientX: p[0], clientY: p[1] }, { o: [0, 0, 0], u: [1, 0, 0], v: [0, 1, 0] }); return w && [(w[0] - M[0]) * d[0] + (w[1] - M[1]) * d[1], -((w[0] - M[0]) * o[0] + (w[1] - M[1]) * o[1])]; } const q = this.v.onPlane(...p, { o: [M[0], M[1], at.z], u: [d[0], d[1], 0], v: [-o[0] * k, -o[1] * k, ((at.p || 0) / 12) * k] }); return q && [q[0], q[1] * k]; }
  gridOf(e) { return e.altKey ? 0.01 : this.S.ui.gridIn > 0 ? this.S.ui.gridIn : e.shiftKey ? 1 : 6; }
  // Begun on a slope and not on a line of it. Sideways it is a dormer; up or down it is the pitch of that slope, as before
  acrossTo(e, here) {
    const D = this.drag, sh = this.shapes[D.main], s = sidesOf(sh).find((q) => q.key === D.key), A = this.client(s.a), B = this.client(plus(s.a, s.d, 60)), l = far(A, B) || 1, u = [(B[0] - A[0]) / l, (B[1] - A[1]) / l], w = [here[0] - D.here[0], here[1] - D.here[1]], al = Math.abs(w[0] * u[0] + w[1] * u[1]), ac = Math.abs(w[0] * u[1] - w[1] * u[0]); if (this.id !== D.main) { this.S.select([D.main]); this.sync(); }
    // Only what goes clearly up or down the slope, as it is seen, is its pitch: within a fifth of a right angle. All else is a dormer. On a slanting view "along" and "up" are not square to each other, so each is asked for by itself
    const q3 = this.in3d && D.h.point, up3 = q3 && s.S.p[Math.min(D.c?.step || 0, s.S.p.length - 1)][1] || 0, U = q3 ? this.client([q3[0] - s.o[0] * 12, q3[1] - s.o[1] * 12, q3[2] + up3]) : null, P3 = q3 && this.client(q3), near = (x, y) => { const m = Math.hypot(x, y) * Math.hypot(...w); return m > 0 && Math.abs(x * w[0] + y * w[1]) / m > Math.cos(Math.PI / 10); };
    if ((q3 ? near(U[0] - P3[0], U[1] - P3[1]) : al <= ac * 0.36) || s.S.meets) { if (this.in3d) { const k = this.slopePull(D.c); if (k) { this.startPull({ ...k, was: s.S.p[Math.min(D.c.step, s.S.p.length - 1)][1], at: D.h.point, dir: D.h.normal, quiet: true }, D.here); this.drag.live = true; return this.pull(e); } } this.drag = { kind: 'none', live: true, say: this.sh.slope.on ? 'It rests on its walls and goes where they go. Drag across a slope for a dormer' : null }; return this.pull(e); }
    const p = this.in3d ? D.h.point : this.raw({ clientX: D.here[0], clientY: D.here[1] }, { o: [0, 0, 0], u: [1, 0, 0], v: [0, 1, 0] }), at = joins(sh) && spotOn(sh, p.slice(0, 2)); if (!at) { this.drag = { kind: 'none', live: true }; return; }
    // its front begins where it was pressed, on the grid along the wall and in from it
    const g = this.gridOf(e), r = (x) => Math.round(x / g) * g, o = at.l.o, d = [-o[1], o[0]], a = at.l.a, b = at.l.b, m = (a[0] * d[0] + a[1] * d[1] < b[0] * d[0] + b[1] * d[1]) ? a : b, t0 = r((p[0] - m[0]) * d[0] + (p[1] - m[1]) * d[1]), f = Math.max(at.f < 0 ? -Infinity : 0, r(at.f)), P0 = [0, 1].map((k) => m[k] + d[k] * t0 - o[k] * f), ids = this.newIds(), how = this.likeOf(sh);
    const op = (x) => { const q = dormerAt(sh, P0, [0, 1].map((k) => P0[k] + d[k] * x), ids, how); return q.say ? q : { op: { t: 'batch', ops: q.ops, label: `A dormer ${fmtIn(Math.abs(x))} wide` } }; };
    this.drag = { kind: 'dormer', live: true, here: D.here, at, P0, d: 0, w0: this.onSlope(D.here, at, P0)?.[0] ?? 0, t: { id: ids.roof, handle: 'dormer', main: D.main, at: [...P0, at.z], dir: [...d, 0], op, pull: { word: 'Dormer', value: (x) => Math.abs(x), from: (x) => x, set: () => ({}) } } }; return this.pull(e);
  }
  // what a new one has of the roof it stands on
  likeOf(sh) { const w = (sh.slope.on || []).map((id) => this.S.state.walls[id]).find(Boolean); return { over: Math.min(sh.slope.over || 0, 8), thick: sh.slope.thick || 0, wall: w ? w.thick ?? DEF_T_IN : DEF_T_IN, h: null }; }
  newIds() { return { roof: this.S.rid(), walls: [0, 1, 2].map((i) => `${this.S.rid()}w${i}`) }; }
  // An outline drawn on a slope is a dormer: as wide as the outline is along the eave, with its front at the lowest place of it. How deep it is follows from the slope. main: the roof, or null: the outline is not on one.
  // In 3D that is what was under the first corner; in the plan, the roof on one slope of which all of it lies
  onSlopeOf(D, L) {
    const host = this.shapes[D.host?.id], flat_ = level(D.F), on = (sh) => { const S = L.map((p) => spotOn(sh, p)); return S.every((q) => q && q.l.key === S[0].l.key) ? S[0].l : null; }; if (!flat_) return D.host?.kind === 'shape' && host?.slope ? { main: host, l: on(host) } : { main: null };
    let best = null; for (const sh of Object.values(this.shapes)) { if (!isRoof(sh) || sh.hide || !sh.slope.on || standsOn(sh) || isFlat(sh)) continue; const l = on(sh), z = l && spotOn(sh, L[0]).z; if (l && (!best || z > best.z)) best = { main: sh, l, z }; } return best;
  }
  finish(P) {
    if (!this.roofing || this.redraw != null || !this.d) return super.finish(P); const D = this.d, L = flat(P).map((p) => spot(D.F, p).slice(0, 2)), at = this.onSlopeOf(D, L); if (!at) return super.finish(P); const no = (t) => { this.d = null; this.typed = ''; this.number(''); this.S.drop3(); this.S.toast(t); this.warn(t); this.show(); };
    if (!at.main) return no('A roof cannot be drawn on an upright or a slanting face that is not a roof. Draw it on the floor, or on the slope of a roof for a dormer'); if (standsOn(at.main)) return no('A dormer cannot stand on another dormer. Draw it on the slope of the main roof'); if (!at.l) return no('A dormer stands on one slope, and this outline goes past the end of it. Draw it all on one slope');
    const o = at.l.o, d = [-o[1], o[0]], T = L.map((p) => p[0] * d[0] + p[1] * d[1]), O = Math.max(...L.map((p) => p[0] * o[0] + p[1] * o[1])), Q = (t) => [d[0] * t + o[0] * O, d[1] * t + o[1] * O], [t0, t1] = [Math.min(...T), Math.max(...T)]; if (t1 - t0 < RULES.dormerFront.width) return no(`This would be a dormer ${fmtIn(t1 - t0)} wide. Make it at least ${RULES.dormerFront.width} in wide along the eave`);
    const r = dormerAt(at.main, Q(t0), Q(t1), this.newIds(), this.likeOf(at.main)); if (r.say) return no(r.say); const op = { t: 'batch', ops: r.ops, label: `A dormer ${fmtIn(t1 - t0)} wide` }; this.d = this.draw = null; this.typed = ''; this.number(''); this.say_ = null; this.face = null; this.S.drop3(); const id = r.ops[0].id; if (this.S.commit(op)) { this.S.select([id]); this.S.toast('A dormer: as wide as you drew it, and as deep as the slope makes it'); } this.make = 'slope'; this.sync();
  }
  // How far from A towards B a front can go before it leaves the slope it is on: 0 to 1. at(k): its two ends there
  within(main, key, at) { const ok = (k) => at(k).every((p) => spotOn(main, p)?.l.key === key); if (ok(1)) return 1; if (!ok(0)) return 1; let a = 0, b = 1; for (let i = 0; i < 14; i++) { const m = (a + b) / 2; if (ok(m)) a = m; else b = m; } return a; }
  // the front of a new one goes from where it was pressed to where the pointer is
  dormerTo(e, here) {
    const D = this.drag, q = this.onSlope(here, D.at, D.P0); if (!q || this.typed) return; const g = this.gridOf(e), o = D.at.l.o, e_ = [-o[1], o[0]]; let x = Math.round((q[0] - D.w0) / g) * g, end = ''; { const main = this.shapes[D.t.main], k = main ? this.within(main, D.at.l.key, (k) => [[0, 1].map((i) => D.P0[i] + e_[i] * x * k)]) : 1; if (k < 1) { x = Math.trunc((x * k) / g) * g; end = '. This slope ends here'; } } D.d = x; if (Math.abs(x) < RULES.dormerFront.width) { D.op = D.bad = null; this.S.drop3(); this.trouble(null); this.number('A dormer: drag on across the slope', e); return this.show(); }
    const r = D.t.op(x), bad = r.say || this.S.tryOp(r.op); if (!bad) D.op = r.op; D.bad = bad || null; this.trouble(D.bad); this.number(bad ? `${this.shown(D.t, x)}. ${bad}` : `${this.shown(D.t, x)}${end}`, e); this.show();
  }
  // A dormer taken along its slope and up or down it. It is drawn to the middle of the wall, to the height of the other dormers, and to where it was
  shiftTo(e, here) {
    const D = this.drag, q = this.onSlope(here, D.at, D.f.M); if (!q || !D.p0) return; const g = this.gridOf(e), l = D.at.l, o = l.o, d = [-o[1], o[0]], k = far(this.client([...D.f.M, D.at.z]), this.client([D.f.M[0] + d[0] * 10, D.f.M[1] + d[1] * 10, D.at.z])) / 10 || 1, mid = [0, 1].reduce((n, i) => n + ((l.a[i] + l.b[i]) / 2 - D.f.M[i]) * d[i], 0); let x = q[0] - D.p0[0], y = q[1] - D.p0[1], note = '';
    if (!e.altKey) { const near = (v, L) => L.find((c) => Math.abs(c.v - v) * k < NEAR * 0.8), a = near(x, [{ v: 0 }, { v: mid, t: 'in the middle of the wall' }]), rest = dormersOf(this.S.state, standsOn(this.shapes[D.id])).filter((s) => s.id !== D.id).map((s) => spotOn(D.main, frontOf(s)?.M || [NaN, NaN])).filter((s) => s?.l.key === l.key), b = near(y, [{ v: 0 }, ...rest.map((s) => ({ v: s.f - D.at.f, t: 'in line with another dormer' }))]); x = a ? a.v : Math.round(x / g) * g; y = b ? b.v : Math.round(y / g) * g; note = a?.t || b?.t || ''; }
    // It stops where its slope ends. Only with the pointer well inside another slope, so far that the whole of it would be there, does it go over
    { const at = (X, Y) => (k) => [-1, 1].map((s) => [0, 1].map((i) => D.f.M[i] + d[i] * (X[0] + (X[1] - X[0]) * k + (s * D.f.w) / 2) - o[i] * (Y[0] + (Y[1] - Y[0]) * k))), hop = () => { const p = [0, 1].map((i) => D.f.M[i] + d[i] * x - o[i] * y), s = spotOn(D.main, p); if (!s || s.l.key === l.key) return false; const o2 = s.l.o, d2 = [-o2[1], o2[0]], r = D.f.w / 2 + 12; return [[r, 0], [-r, 0], [0, 12], [0, -12]].every(([a, b]) => spotOn(D.main, [0, 1].map((i) => p[i] + d2[i] * a + o2[i] * b))?.l.key === s.l.key); };
      if (!hop()) { let k = this.within(D.main, l.key, at([0, x], [y, y])); if (at([0, x], [y, y])(0).some((p) => spotOn(D.main, p)?.l.key !== l.key)) { k = this.within(D.main, l.key, at([0, x], [0, y])); y = Math.trunc((y * k) / g) * g; } if (k < 1) { x = Math.trunc((x * k) / g) * g; note = 'this slope ends here'; } } }
    const M = [0, 1].map((i) => D.f.M[i] + d[i] * x - o[i] * y); if (Math.abs(x) + Math.abs(y) < 0.01) { D.op = D.bad = null; this.trouble(null); this.S.drop3(); this.number('Along the slope, or up and down it', e); return this.show(); }
    const op = { t: 'setShape', id: D.id, set: across(this.shapes[D.id], M, D.f.w), label: 'Moved a dormer' }, bad = this.S.tryOp(op); if (!bad) D.op = op; D.bad = bad || null; this.trouble(D.bad); this.number(bad || `${fmtIn(Math.abs(x))} along, ${fmtIn(Math.abs(y))} ${y < 0 ? 'down' : 'up'}${note ? `, ${note}` : ''}`, e); this.show();
  }
  // in 3D: the side whose eave, or the rim of whose gable, is under the pointer. Pulled outward it is the eave, along it a gable over that part of the wall, as on the line of a wall in the plan
  eaveLine(p, h, touch = false) {
    const sh = this.now, M = this.form; if (!M || h?.kind !== 'shape' || h.id !== this.id) return null; let best = null; for (const s of sidesOf(sh)) { if (s.own || s.S.meets || s.S.eave == null || s.S.p[0][1] == null) continue; const e = (k) => plus(plus(plus([0, 0, 0], k, 1), s.o, s.S.over), [0, 0, 1], s.S.eave), a = e(s.a), b = e(s.b), t = M.thick, d = Math.min(this.off_(p, a, b), this.off_(p, plus(a, [0, 0, 1], t), plus(b, [0, 0, 1], t))); if (d < (touch ? 12 : 6) && (!best || d < best.d)) best = { d, s }; }
    return best && { key: best.s.key, step: 0, line: true };
  }
  // in the plan: the roof that covers this place, the highest where there are two. Pressed, it is the one to work on
  roofAt(p) { const w = this.raw({ clientX: p[0], clientY: p[1] }, { o: [0, 0, 0], u: [1, 0, 0], v: [0, 1, 0] }); let best = null; for (const sh of Object.values(this.shapes)) { if (!isRoof(sh) || sh.hide || sh.id === this.id) continue; const M = seenOf(sh, this.shapes), h = M && over(M, w[0], w[1]); if (h && (!best || h.z > best.z)) best = { id: sh.id, z: h.z }; } return best?.id || null; }
  pressRoof(p) { const id = this.roofAt(p); if (!id) return false; this.press = { id, roof: true }; return true; }
  grab_(t, here) { this.whole0 = this.in3d && !!this.v.whole?.(); this.drag = { kind: 'pull', t, s0: this.along_(here, t) ?? 0, sy: here[1] }; if (t.plane) { const p = this.inPlane(here, t); this.drag.off = p ? [t.x - p[0], t.z - p[1]] : [0, 0]; } this.number(this.shown(t, 0), { clientX: here[0], clientY: here[1] }); this.show(); }
  // how far along the way of a handle the pointer is, in inches
  along_(p, t) { if (this.in3d) return this.v.along(...p, t.at, t.dir); const w = this.raw({ clientX: p[0], clientY: p[1] }, { o: [0, 0, t.at[2]], u: [1, 0, 0], v: [0, 1, 0] }), l = Math.hypot(t.dir[0], t.dir[1]); return w && l ? ((w[0] - t.at[0]) * t.dir[0] + (w[1] - t.at[1]) * t.dir[1]) / l / l : 0; }
  // where the pointer is in the upright plane a bar moves in: [how far in from the wall, how high over the plate]. In the plan the height stays
  inPlane(p, t) { if (this.in3d) { const q = this.v.onPlane(...p, t.plane); return q && [q[0], q[1] - (this.form?.thick || 0)]; } const w = this.raw({ clientX: p[0], clientY: p[1] }, { o: [0, 0, 0], u: [1, 0, 0], v: [0, 1, 0] }); return [(w[0] - t.plane.o[0]) * t.plane.u[0] + (w[1] - t.plane.o[1]) * t.plane.u[1], t.z]; }
  // pulling a slope itself: its pitch, turned about the height it starts at. All that are set like it go along, unless it is the one that is picked
  slopePull(c) {
    const sh = this.sh, s = sidesOf(sh).find((q) => q.key === c.key); if (!s) return null; const k = Math.min(c.step, s.S.p.length - 1), [z0, now] = s.S.p[k]; if (!(now > 0)) return null; const z = Math.max(1, c.z - z0), nz = 12 / Math.hypot(12, now), v = (d) => Math.max(0.25, quarter((now * (z + d / nz)) / z)), L = group(sh, c.key), alone = this.side === c.key;
    return { id: this.id, handle: 'slope', key: c.key, pull: { word: 'Pitch', unit: 'pitch', value: v, from: (x) => (x / now - 1) * z * nz, set: (d) => { const p = swap(s.S.p, k, [z0, v(d)]); return alone ? { slope: withSide(sh.slope, c.key, sideFrom(p, s.S.own ? s.S.over : null)) } : setSides(sh, L, p); } } };
  }
  reach(e, D) {
    const t = D.t; if (!t?.handle || t.handle === 'slope' || (t.handle === 'ridge' && this.in3d)) return super.reach(e, D); let s = this.along_([e.clientX, e.clientY], t); if (s == null) s = D.s0 + (D.sy - e.clientY); const d = s - D.s0; if (e.altKey) return d; this.met = null; const k = far(this.client(t.at), this.client(plus(t.at, t.dir, 10))) / 10, g = this.S.ui.gridIn > 0 ? this.S.ui.gridIn : e.shiftKey ? 1 : k * 6 >= 40 ? 1 : k * 6 >= 12 ? 3 : 6;
    if (t.handle === 'part') { const w = plus(t.at, t.dir, d), r = this.S.snap({ x: w[0] / 6, y: w[1] / 6 }, null, k * 6), x = [r.x * 6, r.y * 6]; return (x[0] - t.at[0]) * t.dir[0] + (x[1] - t.at[1]) * t.dir[1]; } return t.pull.word === 'Moved' ? Math.round(d / g) * g : t.pull.from(Math.round(t.pull.value(d) / g) * g);
  }
  shown(t, d) { return t.handle === 'dormer' ? `Dormer ${fmtIn(Math.abs(d))} wide` : t.stands ? `New pitch from ${fmtIn(t.pull.value(d))}` : super.shown(t, d); }
  pull(e) {
    const D = this.drag, t = D.t; if (!this.roofing || this.offer) return super.pull(e); const here = [e.clientX, e.clientY]; if (D.kind === 'across') return this.acrossTo(e, here); if (D.kind === 'dormer') return this.dormerTo(e, here); if (D.kind === 'shift') return this.shiftTo(e, here);
    if (D.kind === 'carry') { const p = this.raw(e, { o: [0, 0, 0], u: [1, 0, 0], v: [0, 1, 0] }), g = e.altKey ? 0.01 : this.S.ui.gridIn > 0 ? this.S.ui.gridIn : 6, by = [0, 1].map((k) => (Math.round((p[k] - D.from[k]) / g) * g) / 6), op = by.some(Boolean) ? { ...moveOp(this.S.state, [this.id], by[0], by[1]).op } : null; if (op) { const bad = this.S.tryOp(op); if (!bad) D.op = op; this.trouble(bad); } else { D.op = null; this.S.drop3(); } this.number(`${fmtIn(Math.abs(by[0] * 6))} × ${fmtIn(Math.abs(by[1] * 6))}`, e); return this.show(); }
    // begun on the line of a side: outward it is its eave, along it it is a gable over that part
    if (D.kind === 'line') {
      const s = this.sideKept(D.key), A = this.client(s.a), B = this.client(s.b), l = far(A, B) || 1, u = [(B[0] - A[0]) / l, (B[1] - A[1]) / l], w = [here[0] - D.here[0], here[1] - D.here[1]], al = Math.abs(w[0] * u[0] + w[1] * u[1]), ac = Math.abs(w[0] * u[1] - w[1] * u[0]); if (al > ac * 1.5 && !bends(this.sh) && s.ring === 0 && s.S.p[0][1] != null) { D.kind = 'span'; D.s = s; D.t0 = this.placeOn(s, D.here, e); }
      else { const q = this.sh.slope.on || this.in3d ? eaveOf(this.now, this.form, this.id, s, this.side === s.key) : null; if (q) { this.grab_(q, D.here); this.drag.live = true; } else { const g = super.grab(D.here, 9); if (g) this.drag = { ...g, live: true }; else return; } return this.pull(e); }
    }
    if (D.kind === 'span') {
      const s = D.s, t1 = this.placeOn(s, here, e), L = inParts(flat(this.sh.profile), this.sh.slope.by || {}), i = L.findIndex((q) => q.parts.some((x) => (x.i ?? q.i) === s.edge)), P = this.sh.profile.pts, F = frameOf(this.sh), a0 = i < 0 ? 0 : far(L[i].a, P[s.edge].p); if (i < 0) return; const w = Math.abs(t1 - D.t0); if (w < 12) { D.op = null; this.S.drop3(); this.number('A gable over this part', e); return this.show(); }
      const op = { t: 'setShape', id: this.id, set: partSet(this.sh, i, a0 + D.t0, a0 + t1), label: 'Put a gable over a part of a wall' }, bad = this.S.tryOp(op); D.op = bad ? D.op : op; this.trouble(bad); this.number(`Gable ${fmtIn(w)} wide`, e); return this.show();
    }
    if (D.kind !== 'pull' || !t.plane || this.typed) return super.pull(e);
    // the bar: in 3D freely in its upright plane, held on the old slope when it is near it; in the plan only in and out
    const q = this.inPlane(here, t); if (!q) return; const g = e.altKey ? 0.01 : this.S.ui.gridIn > 0 ? this.S.ui.gridIn : e.shiftKey ? 1 : 6, r = (x) => Math.round(x / g) * g; let x = q[0] + D.off[0], z = q[1] + D.off[1], on = false;
    if (this.in3d) { const k = far(this.client(t.at), this.client(plus(t.at, [0, 0, 1], 10))) / 10, line = (h) => ((h - t.z0) * 12) / t.low, u = [12 / Math.hypot(12, t.low), t.low / Math.hypot(12, t.low)], s = x * u[0] + (z - t.z0) * u[1], d = Math.abs(x * u[1] - (z - t.z0) * u[0]) * k; if (d < 8) { on = true; z = t.z0 + s * u[1]; } z = r(z); z = Math.max(t.z0 + 1, Math.min(t.end.z - 1, z)); if (on) x = line(z); else x = r(x); } else { x = r(x); if (Math.abs(x - t.x) < 0.01) { on = true; } }
    x = Math.max(((z - t.z0) * 12) / steep.max, Math.min(t.end.x - 1, x)); const k = t.put(x, z, on); D.d = z - t.z; D.bar = { x, z, k }; const op = k.same ? null : { t: 'setShape', id: t.id, set: t.set(k), label: `Changed the pitch of a roof at ${fmtIn(z)}` }; D.mark = k.same ? z : null; const bad = op && this.S.tryOp(op); if (!op) this.S.drop3(); D.op = op && bad ? D.op : op; this.trouble(bad || null);
    this.number(k.same || k.u == null ? `New pitch from ${fmtIn(z)}` : `${say(k.l)} to ${fmtIn(z)}, then ${say(k.u)}`, e); this.tell(); this.show();
  }
  // a place along a side, drawn to its corners, its middle, the walls that meet it, and the grid: inches from its start
  placeOn(s, p, e) { const w = this.in3d ? this.v.along(...p, plus(s.a, s.o, s.S.over), s.d) ?? 0 : this.along_(p, { at: s.a, dir: s.d }), q = plus(s.a, s.d, w); if (e.altKey) return Math.max(0, Math.min(s.l, w)); const k = far(this.client(s.a), this.client(s.b)) / (s.l || 1); for (const t of [0, s.l, s.l / 2]) if (Math.abs(t - w) * k < NEAR) return t; for (const o of sidesOf(this.sh)) { const t = (o.a[0] - s.a[0]) * s.d[0] + (o.a[1] - s.a[1]) * s.d[1]; if (t > 1 && t < s.l - 1 && Math.abs(t - w) * k < NEAR) return t; } const r = this.S.snap({ x: q[0] / 6, y: q[1] / 6 }, null, k * 6), t = (r.x * 6 - s.a[0]) * s.d[0] + (r.y * 6 - s.a[1]) * s.d[1]; return Math.max(0, Math.min(s.l, Math.abs(t - w) * k < 24 ? t : Math.round(w / 6) * 6)); }
  move(e) {
    if (!this.roofing || this.S.placing) return super.move(e); if (this.offer) { this.last = e; if (this.at0 && !this.moved && far(this.at0, [e.clientX, e.clientY]) > 4) this.moved = true; if (!e.buttons) this.cursor('pointer'); return !this.in3d; }
    if (!this.roof || this.drag || this.held) { const r = super.move(e); if (this.held) this.hover(e); else if (!this.roof && !this.in3d && !this.drawing() && !e.buttons && this.roofAt([e.clientX, e.clientY])) { this.cursor('pointer'); return true; } return r; } this.last = e; const down = e.buttons || e.pointerType === 'touch'; if (this.at0 && !this.moved && down && far(this.at0, [e.clientX, e.clientY]) > (e.pointerType === 'touch' ? 8 : 4)) this.moved = true; if (down) return false; return this.hover(e);
  }
  // a number that cannot be reached is taken as far as it goes, and that is said
  enter() { const T = (this.drag || this.held)?.t, t = this.typed, v = T && t ? UNITS[T.pull.unit || 'len'].read(t) : NaN, neg = T?.handle === 'dormer' && this.drag?.d < 0, main = T?.main, got = Number.isFinite(v) && T.pull.word !== 'Moved' ? T.pull.value(T.pull.from(v)) : v, r = (neg && (T.op = ((f) => (x) => f(-Math.abs(x)))(T.op)), super.enter()); if (main && !this.sh) { this.S.select([main]); this.sync(); } if (this.roofing && Number.isFinite(v) && Math.abs(got - v) > 0.3) this.S.toast(`${T.pull.word} ${T.pull.unit ? say(got) : fmtIn(Math.round(got * 4) / 4)}: that is as far as it goes`); return r; }
  // said until there is a dormer: that a drag across the slope makes one
  offers() { return standsOn(this.sh) || dormersOf(this.S.state).length ? '' : '. Drag across: dormer'; }
  // what the pointer is over: a handle, or a side, which lights up with its pitch
  hover(e) {
    const p = [e.clientX, e.clientY], a = this.in3d && this.arrowAt(), arrow = a && this.v.onArrow(...p, 12), t = !arrow && this.handleAt(p), quiet = !!this.held; this.grip = null; let c = null;
    if (arrow || t) { if (t) this.cue = this.sideKept(t.key) ? { key: t.key } : this.cue; this.cursor(arrow ? 'ns-resize' : t.handle === 'bar' ? 'move' : 'grab'); if (!quiet) this.number(arrow ? this.shown(a, 0) : t.handle === 'part' ? 'Drag it along the side' : t.handle === 'ridge' ? 'Drag the ridge over' : t.handle === 'bar' ? 'Drag to change the slope here' : this.shown(t, 0), e); this.over = t || a; this.at_ = null; this.show(); return true; }
    this.over = null; if (!this.in3d && !this.sh.slope.on) { const g = this.grab(p, 9); if (g && g.kind !== 'edge') return super.move(e); }
    if (this.in3d) { const h = this.pickNear(...p, e.pointerType === 'touch'); c = (standsOn(this.sh) ? null : this.eaveLine(p, h)) || this.sideOn(h); } else c = this.sideIn(p); this.at_ = c; if (c) { this.cue = c; const s = this.sideKept(c.key); this.cursor('pointer'); if (!quiet && s) this.number(`${WORD(this.pitchOf(s, this.partAt(c)), isFlat(this.now))}${c.line && s.S.p[0][1] != null && !this.sh.lock ? '. Drag along it for a gable' : !c.line && !c.wall && s.S.p[0][1] != null && !this.sh.lock ? this.offers() : ''}`, e); } else { this.cursor(!this.in3d && this.roofAt(p) ? 'pointer' : ''); if (!quiet) this.number(''); } this.show(); return !!c;
  }
  up(e) {
    if (!this.roofing) return super.up(e); const P = this.press, tap = !this.moved, was = this.at0; if (P?.offer) { this.at0 = this.press = null; if (tap && was) this.accept(); return true; }
    if (P?.roof) { this.press = this.at0 = null; if (tap) { this.S.select([P.id]); this.sync(); } return true; }
    if (!P || this.d || this.path || this.draw) { if (this.drag?.t?.handle && tap && !this.drag.live && !this.typed) return this.tapped(e); return super.up(e); }
    if (P.pick) { const D = this.drag; this.drag = this.press = this.at0 = null; if (tap && !D?.live && !this.typed) { this.number(''); this.S.drop3(); this.S.select([P.pick]); this.side = null; this.sync(); return true; } if (!D || D.kind === 'none') { this.number(''); this.trouble(null); this.S.drop3(); this.sync(); return true; } return this.dropped(D, false, null, e); }
    const D = this.drag; this.press = this.at0 = null; if (P.side && tap && !D?.live && !this.typed) { this.drag = null; this.S.drop3(); this.clicked(P.side, e); return true; }
    if (P.side) { if (!D) return false; this.drag = null; if (['none', 'line'].includes(D.kind)) { this.number(''); this.trouble(null); this.S.drop3(); this.sync(); return true; } return this.dropped(D, false, null, e); }
    if (tap && was && this.in3d) { if (P.id) { this.S.select([P.id], e.shiftKey ? 'toggle' : undefined); this.side = null; } else this.S.select([]); this.sync(); return false; } return false;
  }
  // a handle is clicked and not pulled: a number can be typed for it. Where the eave lies on its wall, it is the side that was clicked
  tapped(e) {
    const D = this.drag, t = D.t; this.drag = this.at0 = null; if (t.handle === 'bar' && this.markOf(t.key) != null && this.client(t.at)[1] - e.clientY > 3) { this.S.drop3(); return this.clicked({ key: t.key, step: 0, z: this.markOf(t.key) + 1 }, e), true; }      // just above a bar that only marks a height: what is above it
    if (t.handle === 'eave' && !this.sh.lock) { const s = this.sideKept(t.key); if (far(this.client(t.at), this.client(plus(t.at, s.o, -s.S.over))) < 8) { this.S.drop3(); return this.clicked({ key: t.key, step: 0, line: true }, e), true; } } this.held = D; this.sync(); this.number(`${this.shown(D.t, 0)}  type a number`, e); this.show(); return true;
  }
  dropped(D, tap, P, e) {
    // what could not go where the pointer is stays where it last could, and that is said
    if (['dormer', 'shift'].includes(D.kind) && !tap && !this.typed) { if (D.bad) this.S.toast(D.bad); this.number(''); this.trouble(null); if (D.op && this.S.commit(D.op)) this.S.select([D.t?.id || D.id]); this.S.drop3(); this.sync(); this.after(null); return true; }
    const t = D.t; if (!this.roofing || !t?.handle) return super.dropped(D, tap, P, e); if (t.handle === 'slope' && D.op && !tap && !this.typed) { const v = t.pull.value(D.d || 0), r = super.dropped(D, tap, P, e); if (v !== t.was) this.S.toast(`Pitch ${say(v)} now. It was ${say(t.was)}`); return r; } const stand = t.stands && t.mark && D.live && !this.typed ? t.mark(D.d || 0) : null, m = stand ?? (D.mark != null && !this.typed ? D.mark : null);
    if (m == null) { const r = super.dropped(D, tap, P, e); return r; } this.number(''); this.trouble(null); this.S.drop3(); this.side = t.key; this.part = 0; this.mark = { key: t.key, z: tidy(m) }; this.sync(); return true;
  }
  pullOp(t, d) { if (t?.handle === 'dormer') { const r = t.op(d); if (r.say) { this.S.toast(r.say); return null; } return r.op; } const op = super.pullOp(t, d); if (op && t?.handle) { op.label = { eave: `${t.pull.word} of a roof ${fmtIn(t.pull.value(d))}`, bar: `Changed the slope of a roof at ${fmtIn(t.pull.value(d))}`, ridge: t.pull.unit ? op.label : 'Moved the ridge of a roof', part: 'Moved where a gable ends' }[t.handle] || op.label; if (!Object.keys(op.set).length) return null; } return op; }
  dbl() { return this.roof ? true : super.dbl(); }
  back() {
    if (!this.roofing) return super.back(); this.say_ = null; if (this.offer && this.typed) { this.typed = this.typed[0]; return this.typePitch('\b'); } if (this.offer) { this.offer = null; this.S.drop3(); this.number(''); this.sync(); return true; } if (this.held && !this.typed && !this.drag) { this.held = null; this.number(''); if (this.side == null) { this.show(); return true; } }
    if (this.side != null && !this.typed && !this.drag && !this.drawing()) { this.side = this.mark = null; this.part = 0; this.S.drop3(); this.sync(); return true; } return super.back();
  }
  key(e) {
    if (this.roofing && this.held && !this.typed && e.target?.closest?.('.tac .kn, .ctx')) { this.held = null; this.number(''); }      // the keys go to the knob one is on
    // a number is asked for: a letter is no number, and it is no other tool either
    if (this.roofing && this.held && !this.typed && /^[a-z]$/i.test(e.key) && !e.metaKey && !e.ctrlKey && !e.altKey) { this.S.toast('Type a number, or press Esc first'); return true; }
    const mod = e.metaKey || e.ctrlKey; if (this.roofing && mod && e.key.toLowerCase() === 'z' && !this.typed && !this.drag) { if (this.held) { this.held = null; this.number(''); } this.mark = null; if (this.offer) return e.shiftKey ? false : this.back(); if (!this.drawing()) return false; }
    if (this.roofing && this.offer && !mod && !e.altKey && !e.target?.closest?.('.tac .kn, .ctx')) { const c = e.key; if (c === 'Backspace' && this.typed) return this.typePitch('\b'); if (c.length === 1 && (/[0-9.\-−]/.test(c) || (this.typed && /[/:° degrsino]/i.test(c)))) return this.typePitch(c); }
    if (this.roofing && this.offer && e.key === 'Enter' && !mod) return this.accept(); return super.key(e);
  }

  // ---------- what is shown ----------
  prompt() {
    if (!this.roofing || this.drawing() || this.say_) return super.prompt(); if (this.offer) return [this.offer.rings.length > 1 ? `${this.offer.rings.length} roofs, one for each ${this.offer.rings.some((r) => Object.values(r.by || {}).some((v) => v.meets)) ? 'part that has walls of its own height' : 'house'}. Type their pitch, like 9. Click the drawing or press Enter to keep them` : 'This is the roof. Type its pitch, like 9 for 9 in 12. Click the drawing or press Enter to keep it'];
    const sh = this.roof; if (!sh) return [this.S.roofRings().some((r) => r.ids) ? this.bare().length ? 'Over the walls puts a roof on them. Or draw the outline of one' : 'Click a roof to change it, or drag across its slope to make a dormer. Or draw the outline of another' : 'Draw the walls first, or draw the outline of a roof'];
    if (isFlat(this.now)) { const w = this.flatSay(); if (w) return [w]; }
    if (this.side != null) { const s = this.sideKept(this.side), m = this.markOf(this.side); if (m != null) return [`Now click this side above the bar, and it ${s?.S.p[0][1] == null ? 'slopes' : 'stands up'} from ${fmtIn(m)} on`]; const w = this.now.slope && this.eaveSay(); if (w) return [w]; if (s?.S.meets && s.S.eave != null) return ['Water runs against the wall or the roof this side lies on. Click it again to make it upright']; if (s?.S.meets) return ['This side runs into the roof or the wall beside it']; if (s?.own) return ['This side is picked: the slope of a gable over a part of the wall. Type its pitch']; return [`This side is picked: only it changes now. Click it again to make ${this.part ? 'its upper part ' : 'it '}${this.pitchOf(s, this.part) == null ? 'slope' : `upright. ${joins(sh) && !standsOn(sh) ? 'Drag across it to make a dormer' : ''}`}`.trim()]; }
    if (this.hasFront() && endsNow(this.now) === 'up') return ['It leans on the house in one slope. Ends: Front gives it a gable that looks out'];
    const note = metOf(this.S.now.shapes)?.notes.find((q) => q.id === sh.id)?.say; if (note) return [note]; if (sidesOf(this.now).some((q) => q.S.meets && q.S.eave != null)) return ['Water runs against the wall or the roof beside this one: a side of it slopes down that way. Click that side and make it upright'];
    if (formOf(this.now)?.m.short) return ['Its eaves are shorter where two of its walls stand close together: there is no room for both'];
    if (this.now.slope.pitch < 0) return ['It falls inward, to a valley: all its water comes down there and needs a drain or an open end'];
    if (standsOn(sh)) return ['It stands on the slope behind it. Drag it along, up or down, or click one side'];
    return [joins(sh) ? `${sh.slope.on ? 'It rests on its walls and goes where they go. ' : ''}Drag across a slope to make a dormer. Or pull the ridge, an eave or the bar, or click one side` : 'Pull the ridge, an eave or the bar. Click a side to change that side alone'];
  }
  // what a flat roof has to say: where its water goes
  flatSay() {
    const f = fallOf(this.now.slope), R = RULES.roofFall.value, k = this.side, wants = Object.keys(this.now.slope.by || {}).some((q) => paraOf(this.now.slope, q)) || paraOf(this.now.slope, ''); if (wants && tooSteep(this.now)) return `It falls ${say(Math.abs(f.p))}: too steep for a parapet, so there is none now. At ${say(RULES.lowSlope.value)} or less it comes back`; if (k != null) return f?.key === k ? `Water ${f.p > 0 ? 'runs to this side' : 'runs away from this side'}, ${say(Math.abs(f.p))}. Click it again to lay the roof level` : `This side is picked. Its overhang and its parapet are its own. Click it again and the roof falls to it`;
    if (!f) return `It is dead level: rain stays on it. Click the side the water should run to, then Falls here`; return `Water runs ${f.p > 0 ? 'to' : 'away from'} one side, ${say(Math.abs(f.p))}${Math.abs(f.p) < R ? `. Less than ${say(R)}, the usual least (from memory, not checked)` : ''}. Click a side for its overhang or a parapet`;
  }
  // the face of a side, to light it up
  litUp(M0, key, step) {
    if (M0.plane) { const s = this.sideKept(key), h = s && ((p) => over(M0, p[0], p[1])?.z ?? M0.z + M0.thick); if (!s) return null; const w = Math.min(24, s.l / 3), c = [plus(plus(s.a, s.d, 0.1), s.o, -0.1), plus(plus(s.b, s.d, -0.1), s.o, -0.1), plus(plus(s.b, s.d, -w / 2), s.o, -w), plus(plus(s.a, s.d, w / 2), s.o, -w)].map((p) => [p[0], p[1], h(p)]), u = one(plus(c[1], c[0], -1)), t = plus(c[3], c[0], -1), k = t[0] * u[0] + t[1] * u[1] + t[2] * u[2], v = one(plus(t, u, -k)), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], g = n[2] < 0 ? n.map((x) => -x) : n; return { frame: { o: c[0], u, v }, n: g, outline: c.map((p) => { const q = plus(p, c[0], -1); return [q[0] * u[0] + q[1] * u[1] + q[2] * u[2], q[0] * v[0] + q[1] * v[1] + q[2] * v[2]]; }), holes: [] }; }
    const M = seenOf(this.now, this.S.now.shapes) || M0; return once(M, `lit${key}/${step}`, () => { const q = M.top.find((x) => sideKey(x.f.ring, x.f.edge) === key && (x.f.step || 0) === step), f = q && faceOf(M.m, q.i); return f ? { frame: f.at, n: f.n, outline: f.outline, holes: f.holes } : null; }); }
  // the line across a side at a height
  level_(M, key, z) { const P = []; for (const q of M.top) { if (sideKey(q.f.ring, q.f.edge) !== key) continue; const v = q.t.map((i) => M.m.v[i]), h = M.z + M.thick + z; v.forEach((a, i) => { const b = v[(i + 1) % 3]; if (a[2] > h !== b[2] > h) { const t = (h - a[2]) / (b[2] - a[2]); P.push(a.map((x, k) => x + (b[k] - x) * t)); } }); } if (P.length < 2) return null; const s = this.sideKept(key), at = (p) => p[0] * s.d[0] + p[1] * s.d[1]; P.sort((a, b) => at(a) - at(b)); return [P[0], P.at(-1)]; }
  marked(M) { const m = this.mark; if (!m || !M) return null; const s = this.sideKept(m.key); if (!s) return null; if (s.S.p[0][1] != null) return this.level_(M, m.key, m.z); const g = reachOf(this.now, M, s), w = Math.max(6, (s.l / 2) * (1 - m.z / Math.max(1, g.z))), c = [g.c[0] + s.o[0] * 3, g.c[1] + s.o[1] * 3, M.z + m.z]; return [plus(c, s.d, -w), plus(c, s.d, w)]; }
  show() {
    if (this.roofing && this.offer) { this.fresh_(); if (this.offer && this.S.now === this.S.state && !this.offer.no) this.S.tryOp(this.offered()); } if (!this.roofing || !this.in3d || this.drawing() || !this.v?.draft) return super.show(); const v = this.v;
    if (this.offer) { const L = this.offer.rings.map((r) => this.S.now.shapes?.[r.id]).filter(Boolean).flatMap((sh) => seenOf(sh, this.S.now.shapes)?.lines || []); v.arrow(null); v.markFace(null); return v.draft(L.length ? [L[0].a, L[0].b] : null, { dots: [], more: L.slice(1).map((q) => ({ L: [q.a, q.b], closed: false, dots: [] })) }); }
    const M = this.form; if (!M) { if (!this.sh?.slope) return super.show(); v.draft(null); v.arrow(null); return v.markFace(null); } const D = this.drag, S = this.side, more = [], dots = [], H = D?.live && D.t?.handle !== 'slope' ? this.handles3().filter((t) => t.handle === D.t?.handle) : D?.live ? [] : this.handles3();
    for (const t of H) { if (t.handle === 'bar') { more.push({ L: this.barLine(t), closed: false, dots: [] }); dots.push(t.at); } else if (t.handle === 'eave') { const s = this.sideKept(t.key), k = far(this.client(t.at), this.client(plus(t.at, s.d, 10))) / 10 || 1, w = Math.min(s.l / 3, 10 / k); more.push({ L: [plus(t.at, s.d, -w), plus(t.at, s.d, w)], closed: false, dots: [] }); dots.push(t.at); } }
    const m = this.marked(M); if (m) more.push({ L: m, closed: false, dots: [] }); const s = S != null && this.sideKept(S); if (s && s.S.p[0][1] == null && !isFlat(this.now)) { const g = reachOf(this.now, M, s), o = plus([0, 0, 0], s.o, 3); const f = [plus(s.a, o, 1), plus(s.b, o, 1)]; more.push(s.S.p.length > 1 ? { L: f, closed: false, dots: [] } : { L: [...f, plus(plus(g.c, o, 1), [0, 0, 1], g.z)], closed: true, dots: [] }); }
    v.draft(more.length ? more[0].L : null, { closed: !!more[0]?.closed, dots, more: more.slice(1) }); const c = !D?.live && this.at_ && !this.over ? this.at_ : null, lit = c && S !== c.key ? this.litUp(M, c.key, c.step) : S != null ? this.litUp(M, S, Math.min(this.part, (s?.S.p.length || 1) - 1)) : null; v.markFace(D?.live ? null : lit); const a = D?.live && D.t?.handle !== 'ridge' ? null : this.mainArrow(); v.arrow(a?.at || null, a?.dir);
  }
  paint(g, X, Y) {
    if (!this.roofing || (!this.offer && !this.roof)) return super.paint(g, X, Y); const at = (p) => [X(p[0] / 6), Y(p[1] / 6)], INK = '#111211', path = (P, shut) => { g.beginPath(); P.forEach((p, i) => (i ? g.lineTo(...at(p)) : g.moveTo(...at(p)))); if (shut) g.closePath(); }, stroke = (P, w, c = INK, shut = false) => { path(P, shut); g.strokeStyle = c; g.lineWidth = w; g.stroke(); }, dot = (p, r = 4.5) => { g.beginPath(); g.arc(...at(p), r, 0, 7); g.fillStyle = '#fff'; g.strokeStyle = INK; g.lineWidth = 1.5; g.fill(); g.stroke(); };
    const all = this.offer ? this.offer.rings.map((r) => this.S.now.shapes?.[r.id]).filter(Boolean) : [this.now]; g.save(); g.lineJoin = g.lineCap = 'round';
    for (const sh of all) { const M = seenOf(sh, this.S.now.shapes); if (!M) continue; if (this.offer) { g.beginPath(); for (const q of M.top) { q.t.forEach((i, k) => (k ? g.lineTo(...at(M.m.v[i])) : g.moveTo(...at(M.m.v[i])))); g.closePath(); } g.fillStyle = 'rgba(17,18,17,.08)'; g.fill(); } for (const l of M.lines) stroke([l.a, l.b], l.kind === 'turn' ? 1 : this.offer ? 1.8 : 1.3); }
    const M = this.offer ? null : this.form; if (M) {
      const V = seenOf(this.now, this.S.now.shapes), fill = (key, step, a) => { g.beginPath(); for (const q of V.top) if (sideKey(q.f.ring, q.f.edge) === key && (step == null || (q.f.step || 0) === step)) { q.t.forEach((i, k) => (k ? g.lineTo(...at(V.m.v[i])) : g.moveTo(...at(V.m.v[i])))); g.closePath(); } g.fillStyle = `rgba(17,18,17,${a})`; g.fill(); }, wall = (key, w) => { const s = this.sideKept(key); if (s && !s.own) stroke([s.a, s.b], w); };
      if (!this.drag?.live) { if (this.at_ && this.at_.key !== this.side) { fill(this.at_.key, null, 0.09); wall(this.at_.key, 2.5); } if (this.side != null) { fill(this.side, null, 0.16); wall(this.side, 4.5); } } const m = this.marked(M); if (m) { g.setLineDash([4, 3]); stroke(m, 1.4); g.setLineDash([]); }
      const D = this.drag; for (const t of this.handles3()) { if (D?.live && t.handle !== D.t?.handle) continue; if (t.handle === 'bar') { const L = this.barLine(t); stroke(L, 7, '#fff'); stroke(L, 4); } else if (t.handle === 'ridge') { const w = [-t.dir[1], t.dir[0], 0], k = 9 / (far(this.client(t.at), this.client(plus(t.at, w, 10))) / 10 || 1); stroke([plus(t.at, w, -k), plus(t.at, w, k)], 7, '#fff'); stroke([plus(t.at, w, -k), plus(t.at, w, k)], 4); } else dot(t.at, t.handle === 'part' ? 3.5 : 4.5); }
      if (!this.sh.slope.on && !D?.live) for (const h of super.handles()) if (h.kind === 'corner') { const [x, y] = at(h.at); g.fillStyle = '#fff'; g.strokeStyle = INK; g.lineWidth = 1.3; g.fillRect(x - 3.5, y - 3.5, 7, 7); g.strokeRect(x - 3.5, y - 3.5, 7, 7); }
    } g.restore();
  }
}
