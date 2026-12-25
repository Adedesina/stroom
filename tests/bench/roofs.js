// roofs.js (bench): are roofs that meet one good roof? The five checks of docs/geometry/ROOFS.md on any list of roofs, and random houses to try them on.
import { seenOf } from '../../src/rooftool.js';
import { shapesOn, solidOf, metOf, exactly, HIDDEN } from '../../src/solids.js';
import { volume, closed } from '../../src/loft.js';
import { shadow, joined } from '../../src/csg.js';
import { union, difference, ringArea } from '../../src/walls.js';
import { frameOf, flat } from '../../src/shapes.js';
import { linesUnder } from '../../src/roofs.js';

export const roof = (id, r, z, set = {}) => ({ id, make: 'extrude', as: 'roof', at: { o: [0, 0, z], u: [1, 0, 0], v: [0, 1, 0] }, profile: { pts: r.map((p) => ({ p })) }, slope: { pitch: 6, over: 12, thick: 8, on: ['w'], ...set } });
export const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];      // sides: 0 at y0, 1 at x1, 2 at y1, 3 at x0
const inside = (r, [x, y]) => { let c = false; r.forEach((a, i) => { const b = r[(i + 1) % r.length]; if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) c = !c; }); return c; };
export function through(m, x, y) { const z = []; for (const t of m.t) { const [a, b, c] = t.map((i) => m.v[i]), D = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); if (Math.abs(D) < 1e-9) continue; const u = ((x - a[0]) * (c[1] - a[1]) - (y - a[1]) * (c[0] - a[0])) / D, v = ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / D; if (u > 0 && v > 0 && u + v < 1) z.push(a[2] + u * (b[2] - a[2]) + v * (c[2] - a[2])); } z.sort((a, b) => a - b); const out = []; for (let i = 0; i + 1 < z.length; i += 2) out.push([z[i], z[i + 1]]); return out; }
// is this place outside the roof's own outline, and only under its eaves? A roof may go on under those of a higher one
const eaves = (s, p, open = [], run = {}) => { const L = linesUnder(s), P = flat(s.profile); if (!s || inside(P, p)) return false; const at = (l) => (p[0] - l.a[0]) * l.o[0] + (p[1] - l.a[1]) * l.o[1]; const over = (l) => (open.includes(l.key) ? s.slope.rake ?? s.slope.over : l.S.over), shut = (l) => l.meets && !open.includes(l.key), most = Math.max(...L.map((l) => shut(l) ? 0 : over(l))) + 0.01, by = (l) => { const d = [l.b[0] - l.a[0], l.b[1] - l.a[1]], n = Math.hypot(...d), t = ((p[0] - l.a[0]) * d[0] + (p[1] - l.a[1]) * d[1]) / n; return at(l) > 0 && t > -most && t < n + most; }; return L.some((l) => !shut(l) && by(l) && at(l) <= over(l) + 0.01) && !L.some((l) => shut(l) && by(l) && !(run[l.key] === 0 && L.some((q) => open.includes(q.key) && by(q) && at(q) <= over(q) + 0.01))); };
const area = (R) => R.reduce((a, r) => a + ringArea(r), 0);
// { bad: [what is wrong...], ms, r }
export function check(list, N = 34) {
  const t0 = performance.now(), r = exactly(() => shapesOn({ shapes: Object.fromEntries(list.map((s) => [s.id, s])) })), ms = performance.now() - t0, bad = r.wrong.filter((w) => w.say !== HIDDEN).map((w) => `${w.id}: ${w.say}`), B = r.bodies.filter((b) => b.mesh.t.length);
  for (const b of B) if (!closed(b.mesh) || !(volume(b.mesh) > 0)) bad.push(`${b.id} is not closed`);
  // one sheet over every room
  const odd = [], met = metOf(Object.fromEntries(list.map((s) => [s.id, s]))), open = met?.open || new Map(), runs = met?.run || new Map(); for (const s of list) { const P = flat(s.profile), xs = P.map((p) => p[0]), ys = P.map((p) => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys); for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const p = [x0 + ((x1 - x0) * (i + 0.5137)) / N, y0 + ((y1 - y0) * (j + 0.4871)) / N]; if (!inside(P, p)) continue; const L = B.flatMap((b) => through(b.mesh, ...p).map((q) => [...q, eaves(list.find((x) => x.id === b.id), p, open.get(b.id), runs.get(b.id))])).sort((a, b) => a[0] - b[0]); let M = []; for (const q of L) if (M.length && q[0] < M.at(-1)[1] + 0.05) { M.at(-1)[1] = Math.max(M.at(-1)[1], q[1]); M.at(-1)[2] &&= q[2]; } else M.push(q); M = M.filter((q, k) => !k || !q[2]); if (M.length !== 1) odd.push([s.id, ...p.map((x) => Math.round(x)), M.map((q) => q.map((x) => Math.round(x * 10) / 10).join('-')).join(' / ') || 'open']); } }
  if (odd.length) bad.push(`not one sheet at ${odd.length} places, e.g. ${odd.slice(0, 3).map((o) => o.join(' ')).join('; ')}`);
  // the slopes seen from above cover all of the roof, and none of a roof is there twice
  const top = B.flatMap((b) => b.mesh.t.filter((t) => { const f = b.mesh.faces[t.s], [p, q, w] = t.map((i) => b.mesh.v[i]); return f?.k === 'side' && f.part === 0 && f.edge != null && (q[0] - p[0]) * (w[1] - p[1]) - (q[1] - p[1]) * (w[0] - p[0]) > 1e-4; }).map((t) => t.map((i) => b.mesh.v[i].slice(0, 2)))), all = B.length > 1 ? joined(B.map((b) => b.mesh)) : B[0]?.mesh; if (all && !all.say) { const S = Math.abs(area(shadow(all))), T = Math.abs(area(union(top))); if (Math.abs(S - T) > 2 + S * 2e-4) { const D = difference(shadow(all), union(top)).sort((a, b) => Math.abs(ringArea(b)) - Math.abs(ringArea(a)))[0] || []; bad.push(`slopes cover ${Math.round(T)} of ${Math.round(S)} sq in, not ${D.slice(0, 6).map((p) => p.map((x) => x.toFixed(1)).join()).join(' ')}`); }; const V = B.reduce((a, b) => a + volume(b.mesh), 0), W = volume(all); if (Math.abs(V - W) > 5 + W * 1e-4) bad.push(`${Math.round(V - W)} cu in are there twice`); } else bad.push(`cannot be joined: ${all?.say}`);
  // each slope passes over its wall at the height it starts at
  for (const s of list) { const b = B.find((q) => q.id === s.id); if (!b) continue; const z = frameOf(s).o[2]; for (const l of linesUnder(s)) { const k = l.S.p.findIndex((q) => q[1] != null); if (k || l.meets) continue; for (const t of b.mesh.t) { const f = b.mesh.faces[t.s]; if (f?.k !== 'side' || f.part !== 1 || f.edge !== l.i || f.step) continue; const P = t.map((i) => b.mesh.v[i]), n = P.map((p) => (p[0] - l.a[0]) * l.o[0] + (p[1] - l.a[1]) * l.o[1]); for (let i = 0; i < 3; i++) { const j = (i + 1) % 3; if (n[i] > 0 === n[j] > 0) continue; const g = n[i] / (n[i] - n[j]), h = P[i][2] + (P[j][2] - P[i][2]) * g; if (Math.abs(h - z - l.S.p[0][0]) > 1 / 16) { bad.push(`${s.id}: side ${l.key} passes its wall ${(h - z - l.S.p[0][0]).toFixed(2)} in off`); return { bad, ms, r }; } } } } }
  return { bad, ms, r, odd };
}

// The lines of a set as they are seen from above: is every one of one known kind, and is none of them in the drawing twice? null, or what is wrong
export function linesSay(list) {
  const shapes = Object.fromEntries(list.map((s) => [s.id, s])), K = new Set(['eave', 'rake', 'ridge', 'hip', 'valley', 'turn', 'wall']); for (const s of list) { const L = seenOf(s, shapes)?.lines; if (!L) return `${s.id} has no lines`; const had = []; for (const l of L) { if (!K.has(l.kind)) return `${s.id}: a line of kind ${l.kind}`; const n = Math.hypot(...l.b.map((x, i) => x - l.a[i])); if (n < 0.05) continue; const d = l.b.map((x, i) => (x - l.a[i]) / n), at = (p) => p.reduce((a, x, i) => a + (x - l.a[i]) * d[i], 0), off = (p) => Math.hypot(...p.map((x, i) => x - l.a[i] - d[i] * at(p)));
    for (const q of had) if (off(q.a) < 0.02 && off(q.b) < 0.02) { const [x, y] = [at(q.a), at(q.b)].sort((a, b) => a - b); if (Math.min(n, y) - Math.max(0, x) > 0.5) return `${s.id}: ${q.kind} and ${l.kind} in one place, ${l.a.map(Math.round)} to ${l.b.map(Math.round)}`; } had.push(l); } } return null;
}
// the same roofs, not fitted to each other: the checks must see that (they are of no use otherwise)
export const apart = (list) => { const r = exactly(() => list.map((s) => solidOf(s))), all = joined(r), V = r.reduce((a, m) => a + volume(m), 0); return { twice: V - volume(all) }; };

// Random sets of 2 to 4 rectangles: test data, no houses. Most stand against a wall of one of the others; some lie across each other. -> { used, good, said: { words: n }, wrong: [{ bad, list }...], ms: the slowest }
export function run(n = 300, seed = 7) {
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, G = (a, b, k = 1) => a + Math.floor(rnd() * ((b - a) / k + 1)) * k, out = { used: 0, good: 0, said: {}, wrong: [], ms: 0, all: 0 };
  const ways = (len, wide) => { const r = rnd(); return r < 0.35 ? {} : r < 0.8 ? (wide ? { 1: null, 3: null } : { 0: null, 2: null }) : { [G(0, 3)]: null }; };
  while (out.used < n) {
    const across = rnd() < 0.2, w = G(20, 44) * 12, d = G(16, 30) * 12, R = [[0, 0, w, d]], look = () => ({ pitch: G(3, 12), over: G(0, 4) * 6, thick: G(4, 12, 2), ...(rnd() < 0.3 ? { rake: G(0, 2) * 6 } : {}) }), list = [roof('a', rect(...R[0]), G(84, 132, 3), { ...look(), by: ways(w, w > d) })], many = G(1, 3);
    for (let k = 0; k < many; k++) {
      const id = 'bcd'[k], z = rnd() < 0.35 ? list[0].at.o[2] : G(72, 132, 3);
      if (across) { const x = G(-10, 30) * 12, y = G(-10, 20) * 12, r = [x, y, x + G(8, 26) * 12, y + G(8, 26) * 12]; if (!R.some((q) => q[0] < r[2] && r[0] < q[2] && q[1] < r[3] && r[1] < q[3])) continue; if (R.some((q) => q.some((v, i) => Math.abs(v - r[i]) < 1 || Math.abs(v - r[(i + 2) % 4]) < 1))) continue; R.push(r); list.push(roof(id, rect(...r), z, { ...look(), by: ways(r[2] - r[0], r[2] - r[0] > r[3] - r[1]) })); continue; }
      const h = G(0, R.length - 1), q = R[h], s = G(0, 3), len = s % 2 ? q[3] - q[1] : q[2] - q[0], a = Math.min(len, G(5, 20) * 12), t = Math.min(len - a, G(0, 20) * 12), deep = G(4, 20) * 12, r = s === 0 ? [q[0] + t, q[1] - deep, q[0] + t + a, q[1]] : s === 2 ? [q[0] + t, q[3], q[0] + t + a, q[3] + deep] : s === 1 ? [q[2], q[1] + t, q[2] + deep, q[1] + t + a] : [q[0] - deep, q[1] + t, q[0], q[1] + t + a];
      if (R.some((o) => o[0] < r[2] && r[0] < o[2] && o[1] < r[3] && r[1] < o[3])) continue; const e = (s + 2) % 4, by = ways(a, s % 2 === 1); if ([0, 1, 2, 3].every((i) => i === e || by[i] === null)) continue; R.push(r); by[e] = { meets: true };
      // what else it lies against is a side that meets too, if it lies there whole
      rect(...r).forEach((p, i, P) => { if (i === e) return; const b = P[(i + 1) % 4], m = [(p[0] + b[0]) / 2, (p[1] + b[1]) / 2], o = [[0, -1], [1, 0], [0, 1], [-1, 0]][i]; if (R.slice(0, -1).some((x) => [p, b, m].every((c) => { const g = [c[0] + (m[0] - c[0]) * 0.02 + o[0], c[1] + (m[1] - c[1]) * 0.02 + o[1]]; return g[0] > x[0] && g[0] < x[2] && g[1] > x[1] && g[1] < x[3]; }))) by[i] = { meets: true }; }); if ([0, 1, 2, 3].every((i) => i in by && by[i] !== undefined && (by[i] === null || by[i]?.meets))) { R.pop(); continue; }
      list.push(roof(id, rect(...r), z, { ...look(), by }));
    }
    if (list.length < 2) continue; out.used++; let c; try { c = check(list, 20); const w = c.bad.length ? null : linesSay(list); if (w) c.bad.push(w); } catch (e) { c = { bad: [`${e.message} ${e.stack?.split('\n')[1]}`], ms: 0 }; } out.ms = Math.max(out.ms, c.ms); out.all += c.ms; for (const q of c.r?.notes || []) out.said[q.say] = (out.said[q.say] || 0) + 1; if (c.bad.length) out.wrong.push({ bad: c.bad, across, list: list.map((s) => ({ id: s.id, r: [...s.profile.pts[0].p, ...s.profile.pts[2].p], z: s.at.o[2], ...s.slope })) }); else out.good++;
  }
  return out;
}
