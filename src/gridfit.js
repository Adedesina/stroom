// gridfit.js: one size for all the beams of a grid, and one for all its columns, that carry what Stroom counts on this level (docs/geometry/STRUCTURE.md, "Grids"). Offered, never put in without a tap.
import { workOut } from './structure.js';
import { SIZES, steelSteps, propsOf, secSay } from './sections.js';
const over = (r) => Math.max(0, ...(r?.checks || []).filter((c) => c.k !== 'hang' && c.k !== 'lift').map((c) => c.use));
const mine = (s, g, key) => Object.values(s[key] || {}).filter((q) => q.grid === g);
// the fullest beam and the fullest column of a grid: { beam: { id, use }, col: { id, use } }, by what was worked out
export function fullest(s, g, W) { const top = (key) => mine(s, g, key).reduce((m, q) => { const use = over(W?.of(q.id)); return !m || use > m.use ? { id: q.id, use } : m; }, null); return { beam: top('beams'), col: top('columns') }; }
const sizes = (sec) => (sec.mat === 'steel' ? steelSteps(sec.name).map((q) => ({ ...sec, name: q.name })) : (SIZES[sec.mat]?.d || []).flatMap((d) => (sec.mat === 'built' || sec.mat === 'lvl' ? [2, 3, 4].map((n) => ({ ...sec, n, d })) : [{ ...sec, d, ...(sec.square ? { b: d } : {}) }]))).filter((q) => !secSay(q));
// The least size that carries, by halves through the sizes from weak to strong. mats: tried in turn
function least(s, g, key, mats, more, inMat) {
  const L = mine(s, g, key); if (!L.length) return null; const was = L[0].sec, col = key === 'columns', put = (sec) => ({ ...s, [key]: { ...s[key], ...Object.fromEntries(L.map((q) => [q.id, { ...q, sec }])) } }), ok = (sec) => { const w = workOut(put(sec), more); return L.every((q) => { const r = w.of(q.id); return !r || r.say || over(r) <= 1; }); };
  for (const mat of [was.mat, ...mats.filter((m) => m !== was.mat)]) { const base = mat === was.mat ? was : inMat(was, mat, col), A = sizes(col && mat === 'timber' ? { ...base, square: true } : base).map(({ square, ...q }) => q).sort((a, b) => (col ? propsOf(a).A - propsOf(b).A : propsOf(a).I - propsOf(b).I)); if (!A.length || !ok(A.at(-1))) continue; let lo = -1, hi = A.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (ok(A[m])) hi = m; else lo = m; } return A[hi]; } return null;
}
// both together, columns after the beams they hold. null for one that no size here carries
export function fitGrid(s, g, more, inMat) { const beam = least(s, g, 'beams', ['built', 'glulam', 'steel'], more, inMat), t = beam ? { ...s, beams: { ...s.beams, ...Object.fromEntries(mine(s, g, 'beams').map((q) => [q.id, { ...q, sec: beam }])) } } : s; return { beam, col: least(t, g, 'columns', ['timber', 'steel'], more, inMat) }; }
