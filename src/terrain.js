// terrain.js: land that is not flat (2026-12-27). It is drawn like everything else, as shapes on the plan that say what they do to the ground (ground: { is, ... }):
//   hill   an outline, and how much higher (rise > 0) or lower (rise < 0) the ground is within it. It rises from the outline over `run` inches; no run: as far as its middle
//   level  way: 'level': within the outline the ground lies level at `top` inches from the floor, and a bank `run` inches wide joins it to the land around it
//   fall   an arrow: from its tail to its head the ground falls by `by` inches, and lies level before the one and past the other. It holds all across, not only where it is drawn
// The flat ground they start from is site.ground, inches from the floor. The falls come first, then hills and level areas in the order they were drawn. All of it is what somebody drew, not a survey.
//   real   the measured heights of the lot (landheights.js), when somebody brought them in: everything drawn lies on top of them
// Heights are inches from the floor of the lowest level, places are plan cells.
import { shapeFoot } from './shapes.js';
import { heightsOf, mapOf } from './landheights.js';
import { within, offEdge } from './rings.js';
import { boxOf, CELL_IN } from './walls.js';
export const isLand = (sh) => sh?.ground?.is === 'hill' || sh?.ground?.is === 'fall' || sh?.ground?.is === 'real';
const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t)), kept = new WeakMap();
// the two ends of a fall: the middles of the short sides of its strip
export function endsOf(sh) { const P = shapeFoot(sh).rings[0]; if (!P || P.length < 4) return null; const m = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; return [m(P[0], P[3]), m(P[1], P[2])]; }
// how far the innermost point of an outline lies from its edge, cells, and where it is
const deep = new WeakMap();
export function innermost(R) {
  if (deep.has(R)) return deep.get(R); const B = boxOf(R.flat()); let best = { d: 0, p: [(B[0] + B[2]) / 2, (B[1] + B[3]) / 2] }, s = Math.max(B[2] - B[0], B[3] - B[1]) / 16;
  const look = (x0, y0, x1, y1) => { for (let y = y0; y <= y1 + 1e-9; y += s) for (let x = x0; x <= x1 + 1e-9; x += s) if (within(R, [x, y])) { const d = offEdge(R, [x, y]); if (d > best.d + 1e-9) best = { d, p: [x, y] }; } }; look(B[0], B[1], B[2], B[3]);
  for (let i = 0; i < 5; i++) { const [x, y] = best.p; const w = s; s /= 3; look(x - w, y - w, x + w, y + w); } deep.set(R, best); return best;
}
// null where the ground is flat, else { at: ([x, y]) => inches, zg, falls, hills }
export function formOf(state) {
  const S = state?.shapes; if (!S) return null; const L = Object.values(S).filter((sh) => isLand(sh) && !sh.hide); if (!L.length) return null;
  const zg = +state.site?.ground || 0, had = kept.get(S), own = L.filter((sh) => sh.ground.is === 'real').pop(), T = own ? mapOf(own.ground) : null, lies = T ? T.join() : ''; if (had && had.zg === zg && had.lies === lies && had.L.length === L.length && had.L.every((x, i) => x === L[i])) return had.form;
  const falls = L.filter((sh) => sh.ground.is === 'fall').flatMap((sh) => { const E = endsOf(sh); if (!E) return []; const [a, b] = E, d = [b[0] - a[0], b[1] - a[1]], l = d[0] ** 2 + d[1] ** 2; return l > 1e-6 ? [{ id: sh.id, a, b, d, l, by: +sh.ground.by || 0 }] : []; });
  const hills = L.filter((sh) => sh.ground.is === 'hill').map((sh) => { const R = shapeFoot(sh).rings, g = sh.ground, flat = g.way === 'level', wide = innermost(R).d * CELL_IN, run = Math.max(1, g.run > 0 ? g.run : flat ? 48 : wide), B = boxOf(R.flat()), o = flat ? run / CELL_IN : 0; return { id: sh.id, R, flat, run, rise: +g.rise || 0, top: +g.top || 0, B: [B[0] - o, B[1] - o, B[2] + o, B[3] + o] }; });
  const real = own ? heightsOf(own.ground, T) : null; if (!real && !falls.length && !hills.length) return null;
  const at = (p, upTo = null) => {
    let z = zg + (real ? real.at(p) : 0); for (const f of falls) z -= f.by * Math.max(0, Math.min(1, ((p[0] - f.a[0]) * f.d[0] + (p[1] - f.a[1]) * f.d[1]) / f.l));
    for (const h of hills) { if (h.id === upTo) break; if (p[0] < h.B[0] || p[0] > h.B[2] || p[1] < h.B[1] || p[1] > h.B[3]) continue; const own = within(h.R, p); if (h.flat) { z += (h.top - z) * (own ? 1 : ease(1 - (offEdge(h.R, p) * CELL_IN) / h.run)); } else if (own) z += h.rise * ease((offEdge(h.R, p) * CELL_IN) / h.run); } return z;
  };
  const form = { at, zg, falls, hills, ...(real ? { real } : {}) }; kept.set(S, { zg, L, lies, form }); return form;
}
// how high the ground lies at a place, inches from the floor
// An upper floor stands on the same ground: state[UNDER] = { up: how high its floor lies over the lowest one, land: the state the land is drawn in }, set where the levels are put together (app.js)
export const UNDER = Symbol('under');
export const groundAt = (state, p) => { const B = state?.[UNDER]; return B ? groundAt(B.land, p) - B.up : formOf(state)?.at(p) ?? (+state?.site?.ground || 0); };
// the same as a form, for what follows the ground; null where that is flat and on this level. It is another object when the ground or the height changed
const seenFrom = new WeakMap();
export function surfaceOf(state) { const B = state?.[UNDER]; if (!B) return formOf(state); const form = formOf(B.land), up = B.up, z = +B.land?.site?.ground || 0, k = B.land.shapes || B.land, had = seenFrom.get(k); if (had && had.form === form && had.up === up && had.z === z) return had.r; const r = { at: form ? (p) => form.at(p) - up : () => z - up }; seenFrom.set(k, { form, up, z, r }); return r; }
// the lowest and the highest of the ground along the edge of some rings
export function alongRings(form, R) { let lo = Infinity, hi = -Infinity; for (const r of R) for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 4)); for (let k = 0; k < n; k++) { const z = form.at([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]); lo = Math.min(lo, z); hi = Math.max(hi, z); } } return { lo, hi }; }
// how far down the house has to go to stand on the ground, inches: null where its floor lies on it
export function footOfHouse(state, R, slab) { if (!R?.length) return null; const f = formOf(state), z = f ? alongRings(f, R).lo - 6 : +state?.site?.ground || 0; return z < -slab - 0.01 ? z : null; }

// ---------- contour lines ----------
const EVERY = [1, 3, 6, 12, 24, 60, 120, 240], drawn = new WeakMap();
// the lines where the ground within these rings is equally high: { every, lines: [{ z, pts, heavy }] }, inches from the floor
export function contoursOf(form, R) {
  let by = drawn.get(form); if (!by) drawn.set(form, (by = new Map())); if (by.has(R)) return by.get(R); const P = R.flat(), out = { every: 12, lines: [], lo: 0, hi: 0 }; if (!P.length) return out;
  const B = boxOf(P), s = Math.max(1, Math.sqrt((B[2] - B[0]) * (B[3] - B[1])) / 150), nx = Math.ceil((B[2] - B[0]) / s) + 1, ny = Math.ceil((B[3] - B[1]) / s) + 1, X = (i) => B[0] + i * s, Y = (j) => B[1] + j * s, Z = new Float64Array((nx + 1) * (ny + 1)); let lo = Infinity, hi = -Infinity;
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const z = form.at([X(i), Y(j)]); Z[j * (nx + 1) + i] = z; if (within(R, [X(i), Y(j)])) { lo = Math.min(lo, z); hi = Math.max(hi, z); } }
  Object.assign(out, { lo, hi }); by.set(R, out); if (!(hi - lo > 0.5)) return out; const every = (out.every = EVERY.find((e) => (hi - lo) / e <= 7.9) || 240);
  for (let n = Math.ceil((lo + 0.02) / every); n * every < hi - 0.02; n++) {
    const z = n * every; let level = 0; for (const q of Z) if (Math.abs(q - z) < 0.02) level++; const zz = z + (level > 12 ? Math.min(0.5, every * 0.05) : 0.013), segs = [], seen = new Map(), where = (a, b) => { // the place on this side of a cell where the ground really has that height: at the foot of a hill a straight guess is well off
      const [p, q] = a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]) ? [a, b] : [b, a], k = `${p[0]},${p[1]},${q[0]},${q[1]}`; if (seen.has(k)) return seen.get(k); let u = 0, v = 1; const up = p[2] > 0; for (let i = 0; i < 12; i++) { const m = (u + v) / 2; if (form.at([p[0] + (q[0] - p[0]) * m, p[1] + (q[1] - p[1]) * m]) - zz > 0 === up) u = m; else v = m; } const t = (u + v) / 2, r = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]; seen.set(k, r); return r; }; // a little higher where ground lies level just there: it gives no line of its own, and the foot of a hill on it stays a clean one
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const c = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([a, b]) => [X(a), Y(b), Z[b * (nx + 1) + a] - zz]); if (c.every((q) => q[2] > 0) || c.every((q) => q[2] <= 0)) continue; for (const T of [[c[0], c[1], c[2]], [c[0], c[2], c[3]]]) { const e = []; for (let k = 0; k < 3; k++) { const a = T[k], b = T[(k + 1) % 3]; if (a[2] > 0 !== b[2] > 0) { e.push(where(a, b)); } } if (e.length === 2) segs.push(e); } }
    for (const L of joinedUp(segs)) for (const pts of kept_(L, R)) if (pts.length > 1 && pts.reduce((a, p, i) => a + (i ? Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) : 0), 0) > 3) out.lines.push({ z, pts, heavy: every < 24 ? n % 4 === 0 : n % 5 === 0 });
  } return out;
}
const key = (p) => `${Math.round(p[0] * 1e4)},${Math.round(p[1] * 1e4)}`;
function joinedUp(S) {
  const at = new Map(), used = new Set(), out = []; S.forEach((e, i) => { for (const p of e) { const k = key(p); if (!at.has(k)) at.set(k, []); at.get(k).push(i); } });
  const go = (from, i) => { const L = []; let p = from; for (;;) { const n = at.get(key(p))?.find((x) => !used.has(x)); if (n == null) return L; used.add(n); const [a, b] = S[n]; p = key(a) === key(p) ? b : a; L.push(p); } };
  for (let i = 0; i < S.length; i++) { if (used.has(i)) continue; used.add(i); const [a, b] = S[i]; out.push([...go(a, i).reverse(), a, b, ...go(b, i)]); } return out;
}
// the parts of a line that lie within the rings, cut where they cross the edge
function kept_(L, R) { const out = []; let run = null; const edge = (a, b) => { let [p, q] = [a, b]; for (let i = 0; i < 12; i++) { const m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2]; if (within(R, m)) p = m; else q = m; } return p; }; L.forEach((p, i) => { const on = within(R, p); if (on) { if (!run) out.push((run = i ? [edge(p, L[i - 1])] : [])); run.push(p); } else if (run) { run.push(edge(L[i - 1], p)); run = null; } }); return out; }
