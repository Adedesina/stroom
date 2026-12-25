// The site: a compartment of its own. A project is split into compartments so that several people can work on one
// building at the same time without touching each other's work. Each compartment has its own id, kind, op stream
// and undo; compartments refer to each other (by id, by place, by level), they never edit each other's data.
//
//   unit-1  kind 'unit'  the plan you draw (its op stream is the project's branches, kept where they always were)
//   site    kind 'site'  the lot and its surroundings, looked up from public data. A reference: read-only to units.
//
// The site's ops: loadSite (a lookup result, in the Stroom site format stroom.site/1, see docs/site/FORMAT.md) and
// placeUnit (where the unit's centre sits on the site, in metres east/north of the site origin). Which way the unit
// faces is its own north (a unit op), so turning the unit is still the unit's change.
import { intersect, difference } from './walls.js';
import { doubted } from './heights.js';
export const M_PER_CELL = 0.1524;      // 6 in

export function compartments(p) {
  p.compartments ||= {};
  p.compartments['unit-1'] ||= { id: 'unit-1', kind: 'unit', name: 'Unit', store: 'branches' };
  p.compartments.site ||= { id: 'site', kind: 'site', name: 'Site', access: 'reference', ops: [], head: 0 };
  return p.compartments;
}

export function siteState(p) {
  const c = compartments(p).site, st = { data: null, place: { x: 0, y: 0 } };
  for (let i = 0; i < c.head; i++) {
    const op = c.ops[i];
    if (op.t === 'loadSite') { st.data = op.data; st.place = { x: 0, y: 0 }; }
    else if (op.t === 'placeUnit') st.place = { x: op.x, y: op.y };
    else if (op.t === 'clearSite') { st.data = null; st.place = { x: 0, y: 0 }; }
  }
  return st;
}

export function siteCommit(p, op) {
  const c = compartments(p).site;
  c.ops = c.ops.slice(0, c.head); c.ops.push({ ...op, at: Date.now() }); c.head = c.ops.length;
  // a lookup is large: keep the data of the last three loads only (older loads keep their label, not their data)
  let n = 0;
  for (let i = c.ops.length - 1; i >= 0; i--) if (c.ops[i].t === 'loadSite' && c.ops[i].data && ++n > 3) c.ops[i] = { ...c.ops[i], data: null, dropped: true };
}
export function siteUndo(p) { const c = compartments(p).site; if (c.head > 0) c.head--; }
export function siteRedo(p) { const c = compartments(p).site; if (c.head < c.ops.length) c.head++; }

// Site metres (x east, y north) -> plan cells. The unit's centre sits at `place`; plan-up faces compass bearing `north`.
export function toPlan(shell, place, north) {
  const b = ((north || 0) * Math.PI) / 180, cb = Math.cos(b), sb = Math.sin(b), cx = shell.w / 2, cy = shell.h / 2;
  const f = ([x, y]) => { const e = x - place.x, n = y - place.y; return [cx + (e * cb - n * sb) / M_PER_CELL, cy - (e * sb + n * cb) / M_PER_CELL]; };
  f.back = ([u, v]) => { const pu = (u - cx) * M_PER_CELL, pv = -(v - cy) * M_PER_CELL; return [place.x + pu * cb + pv * sb, place.y - pu * sb + pv * cb]; };
  return f;
}

// Everything in plan cells, ready to draw (2D and 3D). Recomputed only when the site, the placement or north changes.
export function siteGeometry(data, shell, place, north) {
  const T = toPlan(shell, place, north), ring = (r) => r.map(T), line = (l) => l.map(T);
  const lotP = data.lot ? ring(data.lot.outline) : null, notes = [], CELL_M2 = M_PER_CELL * M_PER_CELL;
  // How each building stands to the lot: on it (existing, to be replaced), beyond it (a neighbour), or across the
  // lot line. A footprint that crosses the line is split there, and the split is said out loud: county footprints
  // sometimes join two buildings into one outline.
  // heights that no such building can have are not drawn (heights.js), and that is said out loud too
  const odd = doubted(data); if (odd.size) notes.push(`${odd.size === 1 ? 'One building has a mapped height' : `${odd.size} buildings have mapped heights`} no such building can have, up to ${Math.round(Math.max(...[...odd.values()].map((q) => q.height.said)) / 0.3048)} ft for a house or a garage. ${odd.size === 1 ? 'It is' : 'They are'} drawn as high as the ones like ${odd.size === 1 ? 'it' : 'them'} nearby, marked * as assumed. Point at one to see what the map says.`);
  const buildings = data.buildings.map((b) => (odd.has(b.id) ? { ...b, ...odd.get(b.id) } : b)).flatMap((b) => {
    const P = ring(b.outline);
    if (!lotP) return [{ ...b, P, onLot: false }];
    const on = intersect([P], [lotP]).filter((r) => r.length >= 3), aOn = on.reduce((s, r) => s + Math.abs(ringArea(r)), 0), aAll = Math.abs(ringArea(P));
    if (aOn * CELL_M2 < 2 || aOn < 0.02 * aAll) return [{ ...b, P, onLot: false }];
    if (aOn > 0.9 * aAll) return [{ ...b, P, onLot: true }];
    const off = difference([P], [lotP]).filter((r) => r.length >= 3 && Math.abs(ringArea(r)) * CELL_M2 > 2);
    notes.push(`${b.name || 'A building'} (${b.id}) crosses the lot line: ${Math.round(aOn * CELL_M2)} of its ${Math.round(b.area_m2)} m² stand on this lot. Its county outline may join two buildings; it is split at the lot line here.`);
    return [...on.map((r, i) => ({ ...b, id: `${b.id}:on${i}`, P: r, onLot: true, part: 'on the lot' })), ...off.map((r, i) => ({ ...b, id: `${b.id}:off${i}`, P: r, onLot: false, part: 'beyond the lot line' }))];
  });
  return {
    lot: data.lot ? { ...data.lot, P: lotP } : null,
    parcels: data.parcels.map((p) => ({ ...p, P: ring(p.outline) })),
    buildings,
    surfaces: (data.surfaces || []).map((f) => ({ ...f, P: ring(f.outline) })),
    roads: data.roads.map((r) => ({ ...r, P: line(r.line), w: r.width_m / M_PER_CELL })),
    walks: data.walks.map((r) => ({ ...r, P: line(r.line), w: r.width_m / M_PER_CELL })),
    edges: data.pavement_edges.map((e) => ({ ...e, P: line(e.line) })),
    radius: data.radius_m / M_PER_CELL, centre: T([0, 0]), T, notes,
  };
}

// Buildings on the map that stand where the design stands: two buildings cannot share a place, so these are there today and make way for it.
// Without a lot line this is the only way to tell them from neighbours. fp: the outline of the ground floor. Returns a set of ids.
export function inTheWay(G, fp) {
  if (!G || !fp?.length) return new Set(); const m2 = M_PER_CELL * M_PER_CELL;
  return new Set(G.buildings.filter((b) => !b.onLot && Math.abs(intersect([b.P], fp).reduce((a, r) => a + ringArea(r), 0)) * m2 > 2).map((b) => b.id));
}

// Which edges of an outline are facets of a drawn curve (a ramp, a cul-de-sac): those inside a run of three or more
// small turns the same way. Their directions are an accident of how the curve was cut up, so nothing lines up with them.
export function curveFacets(P) {
  const n = P.length, out = new Array(n).fill(false); if (n < 5) return out;
  const turn = P.map((p, i) => { const a = P[(i - 1 + n) % n], b = P[(i + 1) % n], u = [p[0] - a[0], p[1] - a[1]], v = [b[0] - p[0], b[1] - p[1]]; return Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1]); });
  const small = turn.map((t) => (Math.abs(t) > 0.002 && Math.abs(t) < 0.35 ? Math.sign(t) : 0));
  for (let i = 0; i < n; i++) {
    if (!small[i]) continue;
    let k = 1; while (k < n && small[(i + k) % n] === small[i]) k++;
    if (k >= 3) for (let m = 0; m < k - 1; m++) out[(i + m) % n] = true;      // edge m joins two turns of the run
  }
  return out;
}

// r: metres around the lot; null lets the server fit it to the size of the lot
export async function lookupSite(q, r = null, src = null) {
  const res = await fetch(`/api/site?q=${encodeURIComponent(q)}${r ? `&r=${r}` : ''}${src ? `&src=${encodeURIComponent(src)}` : ''}`);
  let body = null;
  try { body = await res.json(); } catch (e) { /* not JSON */ }
  if (!res.ok) throw new Error(body?.error || `The site lookup failed (${res.status}).`);
  return body;
}

export function inRing([x, y], r) {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c; }
  return c;
}
export const ringArea = (r) => r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
