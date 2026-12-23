// flats.js (bench): flat roofs, with parapets and without, level and with a fall, and roofs of one slope and falling inward, on outlines at random (src/parapet.js, src/slope.js). Test data, no houses.
import { check, linesSay, through } from './roofs.js';
import { built, leaks, fitted } from './dormers.js';
import { baseState, applyOp, OPEN_SITE } from '../../src/model.js';
import { analyze } from '../../src/analyze.js';
import { outlinesOf } from '../../src/follow.js';
import { outward, paraOf } from '../../src/slope.js';
import { edged, parapetsOf, tooSteep } from '../../src/parapet.js';
import { linesUnder } from '../../src/roofs.js';
import { shapeSay } from '../../src/shapes.js';
import { solidOf, exactly, boxOf } from '../../src/solids.js';
import { ringArea } from '../../src/walls.js';

// walls whose outer faces make this outline (inches, any way round), and a court in it: the state, with no roof yet
export function walled(P, z, t = 6, court = null) {
  const s = baseState(OPEN_SITE); s.clearH = z; let n = 0; const ring = (R, off) => { const Q = outward(R, R.map(() => off)); Q.forEach((a, i) => { const b = Q[(i + 1) % Q.length]; applyOp(s, { t: 'addWall', id: `w${n++}`, x1: a[0] / 6, y1: a[1] / 6, x2: b[0] / 6, y2: b[1] / 6, thick: t }); }); };
  ring(P, -t / 2); if (court) { ring(court, t / 2); applyOp(s, { t: 'setRoom', id: 'rc', x: court.reduce((a, p) => a + p[0], 0) / court.length / 6, y: court.reduce((a, p) => a + p[1], 0) / court.length / 6, set: { sky: true } }); } return s;
}
// a roof over them as the Roof tool puts it. The state, or words
export function roofed(s, slope) {
  const L = outlinesOf(s, analyze(s).geo); if (L.length !== 1) return `${L.length} outlines`; const [q] = L, pts = (r) => ({ pts: r.map((p) => ({ p })) }), shape = { make: 'extrude', as: 'roof', at: { o: [0, 0, q.z], u: [1, 0, 0], v: [0, 1, 0] }, profile: pts(q.ring), ...(q.holes?.length ? { holes: q.holes.map(pts) } : {}), slope: { ...slope, on: q.ids } }; const no = shapeSay({ id: 'a', ...shape }); if (no) return no;
  const m = exactly(() => solidOf({ id: 'a', ...shape })); if (m.say) return m.say; const was = structuredClone(s); applyOp(s, { t: 'addShape', id: 'a', shape }); for (const o of edged(was, s)) applyOp(s, o); return s;
}
// its parapets: one over every side that asks for one, up to one height, with nothing open under it, and none where none was asked. [what is wrong...]
export function crowned(s, B) {
  const sh = s.shapes.a, bad = [], up = exactly(() => boxOf(solidOf(sh))).hi[2], M = B.ups.filter((q) => q.u.para).flatMap((q) => q.list), steep = tooSteep(sh); for (const l of linesUnder(sh)) {
    const q = steep || sh.slope.pitch ? null : paraOf(sh.slope, l.key), over = l.S.over, m = [0, 1].map((k) => (l.a[k] + l.b[k]) / 2 + l.o[k] * (over - (q ? q.t / 2 : 2))), Z = M.flatMap((w) => through(w, m[0] + 0.0137, m[1] + 0.0171)); if (!q) { if (Z.length) bad.push(`side ${l.key} has a parapet that was not asked for`); continue; }
    if (Z.length !== 1) bad.push(`side ${l.key} has no parapet`); else if (Math.abs(Z[0][1] - up - q.h) > 0.01) bad.push(`side ${l.key}: its parapet ends ${(Z[0][1] - up - q.h).toFixed(2)} in off`); } return bad;
}
export function sound(s) { const B = built(s), L = Object.values(s.shapes), bad = [...check(L, 26).bad, ...fitted(s, B), ...crowned(s, B)], ls = linesSay(L); if (ls) bad.push(ls); const A = { ...B, A: { ...B.A, rooms: B.A.rooms.filter((r) => !r.said?.sky) } }, q = leaks(s, A, 500); if (!q.rays) bad.push('no room to look from'); if (q.out) bad.push(`${q.out} of ${q.rays} lines of sight get out, e.g. ${JSON.stringify(q.some[0])}`); return bad; }
const FORMS = {
  rect: (w, d) => [[0, 0], [w, 0], [w, d], [0, d]], L: (w, d, a, b) => [[0, 0], [w, 0], [w, b], [a, b], [a, d], [0, d]], T: (w, d, a, b) => [[0, 0], [w, 0], [w, b], [w - a / 2, b], [w - a / 2, d], [a / 2, d], [a / 2, b], [0, b]], U: (w, d, a, b) => [[0, 0], [w, 0], [w, d], [w - a / 2, d], [w - a / 2, b], [a / 2, b], [a / 2, d], [0, d]],
  slant: (w, d, a, b) => [[0, 0], [w, b / 3], [w - a / 4, d], [a / 5, d + b / 4]], five: (w, d, a, b) => [[a / 3, 0], [w, 0], [w, d], [w / 2, d + b / 2], [0, d]], court: (w, d) => [[0, 0], [w + 120, 0], [w + 120, d + 120], [0, d + 120]],
};
export function run(n = 60, seed = 5) {
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, G = (a, b, k = 1) => a + Math.floor(rnd() * ((b - a) / k + 1)) * k, out = { n: 0, good: 0, parapets: 0, falls: 0, inward: 0, forms: {}, said: {}, wrong: [] }, names = Object.keys(FORMS);
  for (let i = 0; i < n; i++) {
    const form = names[i % names.length], w = G(288, 540, 6), d = G(264, 480, 6), a = G(120, w / 2, 6), b = G(110, d / 2, 6), P = FORMS[form](w, d, a, b), t = G(4, 12), z = G(84, 132, 6), court = form === 'court' ? [[180, 160], [w - 60, 160], [w - 60, d - 40], [180, d - 40]] : null, s = walled(P, z, t, court), by = {}, how = i % 5 === 4 && form !== 'court' ? 'in' : 'flat';
    const slope = { pitch: how === 'in' ? -G(1, 5) : 0, over: G(0, 3) * 8, thick: G(5, 14) }; if (how === 'flat') { if (rnd() < 0.55) slope.para = { h: G(6, 48, 6), t: G(4, 12) }; P.forEach((_, k) => { if (rnd() < 0.3) by[k] = { para: { h: G(0, 6) * 6, t: G(4, 12) } }; if (rnd() < 0.2) by[k] = { ...by[k], over: G(0, 5) * 6 }; }); if (rnd() < 0.6) { const k = G(0, P.length - 1); by[k] = { ...by[k], p: [0.25, 0.25, 0.5, 1, 2, 4][G(0, 5)] }; out.falls++; } } else if (form === 'rect') Object.assign(by, { 1: null, 3: null });
    if (Object.keys(by).length) slope.by = by; const r = roofed(s, slope); out.forms[form] = (out.forms[form] || 0) + 1; if (typeof r === 'string') { out.said[`${how}: ${r}`] = (out.said[`${how}: ${r}`] || 0) + 1; continue; } out.n++; if (how === 'in') out.inward++; out.parapets += parapetsOf(s).length; let bad; try { bad = sound(s); } catch (e) { bad = [`${e.message} ${e.stack?.split('\n')[1]}`]; } if (bad.length) out.wrong.push({ i, form, bad, slope, w, d, a, b, t, z }); else out.good++;
  } return out;
}
// The control: a sound one, then one whose parapet is gone, one that stands an arm's length off its side, one with a wall of the house taken away. The checks have to see all three
export function control() {
  const S = () => roofed(walled(FORMS.L(420, 360, 180, 160), 108), { pitch: 0, over: 0, thick: 8, para: { h: 24, t: 6 }, by: { 0: { p: 0.25 } } }), a = S(), b = S(), c = S(), p = parapetsOf(a)[2].id; delete a.walls[p]; b.walls[p] = { ...b.walls[p], x1: b.walls[p].x1 + 3, x2: b.walls[p].x2 + 3, y1: b.walls[p].y1 + 3, y2: b.walls[p].y2 + 3 }; delete c.walls.w1; return { good: sound(S()), gone: sound(a), off: sound(b), open: sound(c) };
}
