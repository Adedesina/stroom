// axes.js: construction axes (v0.9, 2026-12-17).
//
// The construction axes are the directions the drawing tools think in: the grid, the angle fan of the wall tool,
// the alignment guides, the lengths that round to whole steps, typed angles, the rotate grip, arrow-key nudges.
// They are a preference of the project, never geometry: choosing axes never moves, turns or edits a wall, the site,
// the neighbours or north. Geographic coordinates stay in the site compartment; the plan stays in plan cells.
//
//   mode     what the x axis follows                                  exact angle from
//   global   the plan's own x and y (as before)                       0
//   north    true east and north                                      the unit's north (state.site.north)
//   site     a lot line (or any parcel line) of the site              that edge, read from the site every time
//   building a wall of the building (default: the walls' main way)    that wall, or the length-weighted main direction
//   custom   two points, or a typed angle                             the two points / the number typed
//   free     nothing: no angle fan, no grid                           (the last axes stay drawn, faint)
//
// The reference is kept (which edge, which wall), not only the angle, so the axes follow it: if the site is turned
// to a new north, site axes stay on the lot line. No angle is ever rounded to a step.
//
// Stored on the project: project.axes = { mode, a, o, ref, step, snap }. a: radians in plan space (x right, y down),
// o: the origin in plan cells, step: the angle fan in degrees, snap: whether the angle fan is on.
import { floorOf } from './walls.js';
import { isCurved } from './curve.js';

export const MODES = [
  { id: 'global', label: 'Global', hint: 'the plan’s own x and y' },
  { id: 'north', label: 'True north', hint: 'east and north' },
  { id: 'site', label: 'Site', hint: 'a lot line' },
  { id: 'building', label: 'Building', hint: 'a wall' },
  { id: 'custom', label: 'Custom', hint: 'two points or an angle' },
  { id: 'free', label: 'Free', hint: 'no angles, no grid' },
];
export const STEPS = [5, 10, 15, 22.5, 30, 45, 90];
export const DEFAULT = { mode: 'global', a: 0, o: [0, 0], ref: null, step: 15, snap: true };

const TAU = Math.PI * 2;
const norm = (a) => { a = a % (Math.PI / 2); return a < 0 ? a + Math.PI / 2 : a; };   // axes repeat every 90 degrees
export const degOf = (a) => (a * 180) / Math.PI;

export function axesPref(p) { p.axes = { ...DEFAULT, ...(p.axes || {}) }; return p.axes; }

// every edge that can carry axes: the lot's lines, the neighbouring parcels' lines, straight walls
export function edgesOf(G, state) {
  const out = [];
  for (const L of [G?.lot, ...(G?.others || [])]) if (L?.P) { const P = L.P; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 0.5) out.push({ kind: 'lot', id: L.id, i, a, b }); } }
  for (const pc of G?.parcels || []) { const P = pc.P; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; if (Math.hypot(b[0] - a[0], b[1] - a[1]) > 0.5) out.push({ kind: 'parcel', id: pc.id, i, a, b }); } }
  for (const w of Object.values((state && floorOf(state).walls) || {})) if (!isCurved(w) && Math.hypot(w.x2 - w.x1, w.y2 - w.y1) > 0.5) out.push({ kind: 'wall', id: w.id, i: 0, a: [w.x1, w.y1], b: [w.x2, w.y2] });
  return out;
}
function edgeOf(ref, G, state) {
  if (!ref) return null;
  if (ref.kind === 'wall') { const w = state?.walls?.[ref.id]; return w && !isCurved(w) ? { ...ref, a: [w.x1, w.y1], b: [w.x2, w.y2] } : null; }
  const P = ref.kind === 'lot' ? [G?.lot, ...(G?.others || [])].find((l) => l?.id === ref.id)?.P : G?.parcels?.find((x) => x.id === ref.id)?.P;
  if (!P || ref.i >= P.length) return null;
  return { ...ref, a: P[ref.i], b: P[(ref.i + 1) % P.length] };
}
// the nearest edge to a point (plan cells), within tol
export function nearestEdge(q, edges, tol) {
  let best = null;
  for (const e of edges) {
    const ab = [e.b[0] - e.a[0], e.b[1] - e.a[1]], L2 = ab[0] ** 2 + ab[1] ** 2, t = Math.max(0, Math.min(1, ((q[0] - e.a[0]) * ab[0] + (q[1] - e.a[1]) * ab[1]) / L2));
    const d = Math.hypot(e.a[0] + ab[0] * t - q[0], e.a[1] + ab[1] * t - q[1]);
    if (d < tol && (!best || d < best.d - 1e-9 || (Math.abs(d - best.d) < 1e-9 && e.kind === 'lot'))) best = { ...e, d };
  }
  return best;
}
// the building's main direction: straight walls, weighted by length, folded to a quarter turn
export function mainDirection(state) {
  let sx = 0, sy = 0, any = false;
  for (const w of Object.values((state && floorOf(state).walls) || {})) {
    if (isCurved(w)) continue; const L = Math.hypot(w.x2 - w.x1, w.y2 - w.y1); if (L < 0.5) continue;
    const a = Math.atan2(w.y2 - w.y1, w.x2 - w.x1) * 4; sx += Math.cos(a) * L; sy += Math.sin(a) * L; any = true;
  }
  return any && Math.hypot(sx, sy) > 1e-9 ? Math.atan2(sy, sx) / 4 : null;
}

// The axes in force now: { mode, a, o, u, v, step, snap, name, edge (the reference segment, for drawing) }
export function resolve(pref, { G, state, north = 0 } = {}) {
  const P = { ...DEFAULT, ...(pref || {}) };
  let a = P.a || 0, o = P.o || [0, 0], edge = null, name = 'Global', stale = false;
  if (P.mode === 'global') { a = 0; o = [0, 0]; }
  else if (P.mode === 'north') { a = (-(north || 0) * Math.PI) / 180; o = G?.centre || [0, 0]; name = 'True north'; }
  else if (P.mode === 'site' || (P.mode === 'building' && P.ref)) {
    const e = edgeOf(P.ref, G, state);
    if (e) { a = Math.atan2(e.b[1] - e.a[1], e.b[0] - e.a[0]); o = e.a; edge = e; } else stale = true;
    name = P.mode === 'site' ? (P.ref?.kind === 'parcel' ? 'Parcel line' : 'Site') : 'Wall';
  } else if (P.mode === 'building') { const m = mainDirection(state); if (m != null) a = m; name = 'Building'; }
  else if (P.mode === 'custom') name = 'Custom';
  else if (P.mode === 'free') name = 'Free';
  a = ((a % TAU) + TAU) % TAU;
  const u = [Math.cos(a), Math.sin(a)], v = [-Math.sin(a), Math.cos(a)];
  // exact unit vectors where the axes are the plan's (no 6e-17 for a plan axis)
  for (const w of [u, v]) for (let i = 0; i < 2; i++) if (Math.abs(w[i]) < 1e-15) w[i] = 0;
  return { mode: P.mode, a, o, u, v, step: P.step || 15, snap: P.snap !== false && P.mode !== 'free', free: P.mode === 'free', name, edge, stale,
    plan: Math.abs(norm(a)) < 1e-12 || Math.abs(norm(a) - Math.PI / 2) < 1e-12, ref: P.ref };
}
export const toLocal = (cs, p) => { const d = [p[0] - cs.o[0], p[1] - cs.o[1]]; return [d[0] * cs.u[0] + d[1] * cs.u[1], d[0] * cs.v[0] + d[1] * cs.v[1]]; };
export const fromLocal = (cs, l) => [cs.o[0] + cs.u[0] * l[0] + cs.v[0] * l[1], cs.o[1] + cs.u[1] * l[0] + cs.v[1] * l[1]];
// the axes' angle as people read it: anticlockwise from plan east, in degrees, to 4 decimals (never rounded to a step)
export const readAngle = (cs) => { let d = -degOf(cs.a); d = ((d % 360) + 360) % 360; return Math.round(d * 1e4) / 1e4; };
