// The site: a compartment of its own. A project is split into compartments so that several people can work on one
// building at the same time without touching each other's work. Each compartment has its own id, kind, op stream
// and undo; compartments refer to each other (by id, by place, by level), they never edit each other's data.
//
//   unit-1  kind 'unit'  the plan you draw (its op stream is the project's branches, kept where they always were)
//   site    kind 'site'  the lot and its surroundings, looked up from public data. A reference: read-only to units.
//
// The site's ops: loadSite (a lookup result, in the Stroom site format stroom.site/1, see docs/site/FORMAT.md) and
// placeUnit (where the unit's centre sits on the site, in metres east/north of the site origin) and setbacks (d: inches the
// building stays back, by the number of the lot's edge; lot: which lot). A drawing can hold several lots of yours: addLot (one more, in metres from
// the same origin), useLot (the one you work on now) and dropLot. The one in use is data.lot, for everything that asks. Which way the unit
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
  const c = compartments(p).site, st = { data: null, place: { x: 0, y: 0 }, setbacks: null, others: [] }; let lots = [], on = null;
  for (let i = 0; i < c.head; i++) {
    const op = c.ops[i];
    if (op.t === 'loadSite') { st.data = op.data; st.place = { x: 0, y: 0 }; lots = op.data?.lot ? [{ lot: op.data.lot, setbacks: null }] : []; on = lots[0]; }
    else if (op.t === 'addLot') { if (!lots.some((l) => l.lot.id === op.lot.id)) lots = [...lots, { lot: sized(op.lot), setbacks: null }]; on = lots.find((l) => l.lot.id === op.lot.id); }
    else if (op.t === 'useLot') on = lots.find((l) => l.lot.id === op.id) || on;
    else if (op.t === 'dropLot') { if (lots.length > 1) { lots = lots.filter((l) => l.lot.id !== op.id); if (!lots.includes(on)) on = lots[0]; } }
    else if (op.t === 'placeUnit') st.place = { x: op.x, y: op.y };
    else if (op.t === 'setbacks') { const l = lots.find((q) => q.lot.id === op.lot) || on; if (l) l.setbacks = op.d || null; }
    else if (op.t === 'clearSite') { st.data = null; st.place = { x: 0, y: 0 }; lots = []; on = null; }
  }
  if (st.data && on) { st.data = withLot(st.data, on.lot); st.setbacks = on.setbacks; st.others = lots.filter((l) => l !== on); }
  return st;
}
// a neighbouring parcel comes without its area: it is worked out from its outline then
const areas = new WeakMap(), sized = (lot) => { if (lot.area_m2 > 0) return lot; if (!areas.has(lot)) areas.set(lot, { ...lot, area_m2: Math.round(Math.abs(ringArea(lot.outline)) * 10) / 10 }); return areas.get(lot); };
// the same surroundings, seen from another lot of yours. The same answer every time, so nothing is worked out again for it
const views = new WeakMap();
function withLot(data, lot) { if (data.lot === lot) return data; let m = views.get(data); if (!m) views.set(data, m = new WeakMap()); if (!m.has(lot)) m.set(lot, { ...data, lot }); return m.get(lot); }
// The lot that was asked for by its address. The point a map gives for an address can lie on the street, and the street can be a parcel of its own: the
// lots around are searched for the same number and street. null: none of them says so
export function lotCalled(d, q) {
  const flat = (t) => String(t || '').split(',')[0].toLowerCase().replace(/[^a-z0-9]/g, ''), want = flat(q), no = want.match(/^\d+/)?.[0]; if (!no) return d.lot || null;
  const same = (l) => { const t = flat(l.address); return t.match(/^\d+/)?.[0] === no && t.slice(no.length, no.length + 6) === want.slice(no.length, no.length + 6); }; return [d.lot, ...(d.parcels || [])].find((l) => l && same(l)) || null;
}
export const lotsOverlap = (P, Q) => Math.abs(intersect([P], [Q]).reduce((s, r) => s + ringArea(r), 0)) > 0.05 * Math.min(Math.abs(ringArea(P)), Math.abs(ringArea(Q)));
// a lot that was looked up from its own origin, in metres from this drawing's (the same two scales as sitekit/geo.py). null: too far off to be one drawing
export function lotFrom(data, origin, far = 1000) {
  const scale = (lat) => { const f = lat * Math.PI / 180; return { y: 111132.92 - 559.82 * Math.cos(2 * f) + 1.175 * Math.cos(4 * f), x: 111412.84 * Math.cos(f) - 93.5 * Math.cos(3 * f) }; }, a = scale(data.origin.lat), b = scale(origin.lat);
  const outline = data.lot.outline.map(([x, y]) => [(data.origin.lon + x / a.x - origin.lon) * b.x, (data.origin.lat + y / a.y - origin.lat) * b.y].map((v) => Math.round(v * 1000) / 1000));
  return outline.some((p) => Math.hypot(...p) > far) ? null : { ...data.lot, outline };
}

export function siteCommit(p, op) {
  const c = compartments(p).site;
  c.ops = c.ops.slice(0, c.head); if (op.t === 'useLot' && c.ops.at(-1)?.t === 'useLot' && c.ops.at(-1).after === op.after) c.ops.pop();      // going from lot to lot is one step, however often, until something is drawn
  c.ops.push({ ...op, at: Date.now() }); c.head = c.ops.length;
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
// ---------- setbacks: the line a building keeps behind, and the area it leaves ----------
// A side of the lot as a person sees it: edges that run on into each other with small turns (a line the county cut in two, a curved front) are one side.
export function lotSides(P) {
  const n = P.length, dir = (i) => { const a = P[i], b = P[(i + 1) % n]; return Math.atan2(b[1] - a[1], b[0] - a[0]); }, on = P.map((_, i) => { const t = dir(i) - dir((i + n - 1) % n); return Math.abs(Math.atan2(Math.sin(t), Math.cos(t))) < 20 * Math.PI / 180; });
  const first = on.findIndex((x) => !x); if (first < 0) return [P.map((_, i) => i)]; const out = [];
  for (let k = 0; k < n; k++) { const i = (first + k) % n; if (on[i]) out.at(-1).push(i); else out.push([i]); } return out;
}
// how long and how wide a piece of ground is, along the side that gives the smallest box round it, and once round it: inches. up: it is no rectangle, so that is the most it measures
export function sizeOf(P) {
  const E = P.map((a, i) => { const b = P[(i + 1) % P.length]; return [b[0] - a[0], b[1] - a[1]]; });
  const box = lotSides(P).map((is) => { const v = is.map((i) => E[i]).reduce((a, b) => [a[0] + b[0], a[1] + b[1]]), l = Math.hypot(...v) || 1, u = [v[0] / l, v[1] / l], span = (k) => { const t = P.map((p) => p[0] * k[0] + p[1] * k[1]); return Math.max(...t) - Math.min(...t); }; return [span(u), span([-u[1], u[0]])]; }).reduce((a, b) => (b[0] * b[1] < a[0] * a[1] ? b : a));
  return { long: Math.max(...box) * 6, wide: Math.min(...box) * 6, round: E.reduce((s, v) => s + Math.hypot(...v), 0) * 6, up: box[0] * box[1] > 1.03 * Math.abs(ringArea(P)) };
}
// What is left of the lot: every edge takes its own strip away. An edge on the outside of the lot takes it along its whole line, so that two
// setbacks meet in a square corner; an edge in a hollow only takes what lies beside it.
function buildable(P, by) {
  const ccw = ringArea(P) > 0 ? 1 : -1, strips = [], marks = [], edge = (i) => { const a = P[i], b = P[(i + 1) % P.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-9, u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L]; return { a, b, L, u, n: [-u[1] * ccw, u[0] * ccw] }; };
  const sides = lotSides(P).map((is) => { const E = is.map(edge), long = E.reduce((q, e) => (e.L > q.L ? e : q)), d = by?.[is[0]] || 0; if (d > 0) { const at = [(long.a[0] + long.b[0]) / 2, (long.a[1] + long.b[1]) / 2]; marks.push({ a: at, b: [at[0] + long.n[0] * d / 6, at[1] + long.n[1] * d / 6], inches: d }); } return { is, d, L: E.reduce((s, e) => s + e.L, 0), P: [E[0].a, ...E.map((e) => e.b)], edges: E }; });
  P.forEach((_, i) => {
    const d = (by?.[i] || 0) / 6; if (d <= 0) return; const { a, L, u, n } = edge(i), e = P.every((p) => (p[0] - a[0]) * n[0] + (p[1] - a[1]) * n[1] > -0.7) ? 6000 : d, at = (s, k) => [a[0] + u[0] * s + n[0] * k, a[1] + u[1] * s + n[1] * k];
    strips.push([at(-e, -6), at(L + e, -6), at(L + e, d), at(-e, d)]);
  });
  const rings = strips.reduce((left, s) => (left.length ? difference(left, [s]) : left), [P]).filter((r) => r.length > 2 && Math.abs(ringArea(r)) > 0.5);
  return { sides, marks, rings: strips.length ? rings : null, sf: Math.abs(rings.reduce((s, r) => s + ringArea(r), 0)) / 4 };
}
// the side of the lot nearest to a point: from its own line or from its setback, whichever is nearer. deep: how far inside that side the point lies, inches
export function sideAt(build, [x, y]) {
  let best = null;
  build.sides.forEach((s, i) => { for (const e of s.edges) { const v = [x - e.a[0], y - e.a[1]], t = Math.max(0, Math.min(e.L, v[0] * e.u[0] + v[1] * e.u[1])), k = v[0] * e.n[0] + v[1] * e.n[1]; for (const c of [0, s.d / 6]) { const far = Math.hypot(v[0] - e.u[0] * t - e.n[0] * c, v[1] - e.u[1] * t - e.n[1] * c); if (!best || far < best.far - 1e-9) best = { i, far, deep: k * 6 }; } } });
  return best;
}
export const deepIn = (side, [x, y]) => { const e = side.edges.reduce((q, r) => (r.L > q.L ? r : q)); return ((x - e.a[0]) * e.n[0] + (y - e.a[1]) * e.n[1]) * 6; };
// the setbacks with one side set to d inches (0: none). null when none is left
export function withSide(by, side, d) { const out = { ...(by || {}) }; for (const i of side.is) { if (d > 0) out[i] = d; else delete out[i]; } return Object.keys(out).length ? out : null; }

export function siteGeometry(data, shell, place, north, setbacks = null, others = []) {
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
    build: lotP ? buildable(lotP, setbacks) : null,
    others: others.map((o) => { const P = ring(o.lot.outline); return { ...o.lot, P, build: buildable(P, o.setbacks) }; }),      // your other lots
    parcels: data.parcels.map((p) => ({ ...p, P: ring(p.outline) })),
    buildings,
    surfaces: (data.surfaces || []).map((f) => ({ ...f, P: ring(f.outline) })),
    roads: data.roads.map((r) => ({ ...r, P: line(r.line), w: r.width_m / M_PER_CELL })),
    walks: data.walks.map((r) => ({ ...r, P: line(r.line), w: r.width_m / M_PER_CELL })),
    edges: data.pavement_edges.map((e) => ({ ...e, P: line(e.line) })),
    origin: data.origin || null, radius: data.radius_m / M_PER_CELL, centre: T([0, 0]), T, notes,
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
