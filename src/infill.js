// infill.js: what stands between the members of a curtain wall. Glass is the usual one; it can as well be a solid panel, an insect screen, fixed louvers, upright fins, or nothing. A wall can have another infill in each
// row between its transoms, and louvers, fins or a screen in front of its glass. On the wall: glass = { fill, rows: [from the floor up; null: as fill], front, side: 1 | -1 (where the front stands), every, deep (in), color }
import { RULES } from './rules.js';
import { wallOutline, CELL_IN } from './walls.js';

export const INFILL = { glass: 'Glass', panel: 'Solid panel', screen: 'Insect screen', louver: 'Louvers', fins: 'Upright fins', none: 'Open' };
export const FRONTS = { louver: 'Louvers', fins: 'Upright fins', screen: 'Insect screen' };
export const COLOR = { panel: '#8d9397', louver: '#6f767a', fins: '#6f767a', screen: '#3d4245' };
// the rows of a curtain wall from the floor up: [{ z0, z1, fill }], feet
export function rowsOf(gl, transoms, top) { const cuts = [0, ...(transoms || []).map((h) => h / 12).filter((h) => h > 0 && h < top).sort((a, b) => a - b), top], base = INFILL[gl?.fill] ? gl.fill : 'glass'; return cuts.slice(1).map((z1, i) => ({ z0: cuts[i], z1, fill: INFILL[gl?.rows?.[i]] ? gl.rows[i] : base })); }
// how much of its height lets one see out: a panel does not. Louvers and fins do in part, and that is not reckoned
export const clearShare = (gl, transoms, top) => rowsOf(gl, transoms, top).reduce((a, r) => a + (r.fill === 'panel' ? 0 : r.z1 - r.z0), 0) / (top || 1);
export const glassShare = (gl, transoms, top) => rowsOf(gl, transoms, top).reduce((a, r) => a + (r.fill === 'glass' ? r.z1 - r.z0 : 0), 0) / (top || 1);
// a line moved to its side by d cells
const aside = (P, d) => (d ? P.map((p, i) => { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; return [p[0] - ((b[1] - a[1]) / l) * d, p[1] + ((b[0] - a[0]) / l) * d]; }) : P);
const along = (P, s) => { for (let i = 1; i < P.length; i++) { const l = Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]); if (s <= l || i === P.length - 1) { const k = l ? s / l : 0, t = [(P[i][0] - P[i - 1][0]) / (l || 1), (P[i][1] - P[i - 1][1]) / (l || 1)]; return { p: [P[i - 1][0] + t[0] * s, P[i - 1][1] + t[1] * s], t, k }; } s -= l; } return null; };
// the pieces of one infill over one pane (a line in cells) between two heights (feet): [{ rings, y0, y1 }]
function made(kind, P, y0, y1, d, deep, every) {
  if (kind === 'panel' || kind === 'screen') return [{ rings: wallOutline(aside(P, d), kind === 'panel' ? 1.5 / CELL_IN : 0.25 / CELL_IN), y0, y1 }];
  const T = RULES.infill.value.blade; if (kind === 'louver') { const n = Math.max(1, Math.round(((y1 - y0) * 12) / every)), R = wallOutline(aside(P, d), deep / CELL_IN); return Array.from({ length: n }, (_, i) => { const m = y0 + ((y1 - y0) * (i + 0.5)) / n; return { rings: R, y0: m - T / 24, y1: m + T / 24 }; }); }
  const L = P.slice(1).reduce((a, p, i) => a + Math.hypot(p[0] - P[i][0], p[1] - P[i][1]), 0), n = Math.max(1, Math.round((L * CELL_IN) / every)); return Array.from({ length: n }, (_, i) => { const { p, t } = along(P, (L * (i + 0.5)) / n), a = T / 2 / CELL_IN, b = deep / 2 / CELL_IN, c = [p[0] - t[1] * d, p[1] + t[0] * d]; return { rings: [[[-a, -b], [a, -b], [a, b], [-a, b]].map(([x, y]) => [c[0] + t[0] * x - t[1] * y, c[1] + t[1] * x + t[0] * y])], y0, y1 }; });
}
// all of it for one stretch of a curtain wall: { glass: [[z0, z1]], pieces: [{ rings, y0, y1, fill, color }] }. t: how thick the wall is, cells
export function infillOf(gl, panes, transoms, top, t) {
  const R = RULES.infill.value, rows = rowsOf(gl, transoms, top), out = [], one = (kind, y0, y1, d, deep) => { for (const P of panes || []) for (const q of made(kind, P, y0, y1, d, deep, Math.max(1.5, gl?.every ?? R.every[kind] ?? 6))) out.push({ rings: q.rings, y0: q.y0, y1: q.y1, fill: kind, color: gl?.color || COLOR[kind] }); };
  for (const r of rows) if (r.fill !== 'glass' && r.fill !== 'none') one(r.fill, r.z0, r.z1, 0, Math.min(gl?.deep ?? t * CELL_IN, t * CELL_IN));      // in the wall: no deeper than it is
  if (FRONTS[gl?.front]) { const deep = gl.front === 'screen' ? 0.25 : gl.deep ?? R.deep; one(gl.front, 0, top, (gl.side || 1) * (t / 2 + (deep / 2 + (gl.front === 'screen' ? 1 : 0)) / CELL_IN), deep); }
  const glass = []; for (const r of rows) if (r.fill === 'glass') { const q = glass.at(-1); if (q && Math.abs(q[1] - r.z0) < 1e-6) q[1] = r.z1; else glass.push([r.z0, r.z1]); } return { glass, pieces: out };
}
