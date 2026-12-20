// Stroom level -> IFC4 (a test, 2026-12-19; not wired to the editor). Reads the geometry Stroom itself solved and writes real
// building elements, not meshes: walls as extruded outlines with an axis, true arcs as arcs, openings as voids in their host
// wall with the door or window hosted in them, a curtain wall as an assembly of glass plates and members.
// Stroom measures in 6 in cells with y pointing down the page; IFC here is in millimetres with y up, so y changes sign
// (a flip of the page, not a mirror of the building: checked by verify.py).
import * as W from './vendor/web-ifc-api.js';
import { analyze } from '/src/analyze.js';
import { solveWalls, wallT, wallHs, ringArea } from '/src/walls.js';
import { frame, subPath } from '/src/openings.js';
import { DOOR_H } from '/src/prisms.js';
import { isCurved } from '/src/curve.js';

const MM = 152.4, IN = 25.4, C64 = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz_$';
// A permanent IFC id: the same project, level and element always give the same one, so a second export updates, not duplicates.
export async function guid(key) {
  const b = new Uint8Array(await crypto.subtle.digest('SHA-1', new TextEncoder().encode('stroom-ifc/' + key))).slice(0, 16);
  b[6] = (b[6] & 15) | 0x50; b[8] = (b[8] & 63) | 128;
  let n = 0n, out = ''; for (const x of b) n = (n << 8n) | BigInt(x);
  for (let i = 0; i < 22; i++) { out = C64[Number(n & 63n)] + out; n >>= 6n; } return out;
}

// level: { id, name, elev, slab, over, height } in inches · slabRings: the level's own floor · notes: { stroomId: text }
// sy: -1 turns the page the right way up; verify.py's mirrored fault passes +1 to prove the check catches it
export async function exportIFC({ state, level, slabRings, uid, name, notes = {}, sy = -1 }) {
  if (!uid) throw new Error('The project needs a permanent id (uid) for stable IFC ids');
  const api = new W.IfcAPI(); api.SetWasmPath(new URL('./vendor/', import.meta.url).pathname, true); await api.Init(undefined, true);
  const m = api.CreateModel({ schema: W.Schemas.IFC4, name: `${name}.ifc`, description: ['ViewDefinition [notYetAssigned]'], authors: [''], organizations: [''], authorization: '' });
  const I = W.IFC4, ids = {}, made = [];
  const E = (cls, ...a) => { const o = new I[cls](...a); try { api.WriteLine(m, o); } catch (e) { throw new Error(`Could not write ${cls}: ${e.message}`); } return new W.Handle(o.expressID); };
  const L = (v) => new I.IfcLabel(v), T = (v) => (v ? new I.IfcText(v) : null), N = (v) => new I.IfcLengthMeasure(v), P = (v) => new I.IfcPositiveLengthMeasure(v), R = (v) => new I.IfcReal(v);
  const G = async (key) => { const full = `${uid}/${key}`; if (ids[key]) throw new Error('two elements share the key ' + key); return new I.IfcGloballyUniqueId(ids[key] = await guid(full)); };
  const pt = (...v) => E('IfcCartesianPoint', v.map(N)), dir = (...v) => E('IfcDirection', v.map(R));

  // ---- frames: each element has its own origin and x axis; w() takes a Stroom point (cells) to world millimetres ----
  const w = (p) => [p[0] * MM, p[1] * MM * sy], wd = (d) => [d[0], d[1] * sy], rot = (d) => [-d[1], d[0]];
  const into = (f) => (q) => { const a = [q[0] - f.o[0], q[1] - f.o[1]], n = rot(f.d); return [a[0] * f.d[0] + a[1] * f.d[1], a[0] * n[0] + a[1] * n[1]]; };
  const place = (parent, o, d, z) => {
    const q = parent ? into(parent)(o) : o, pd = parent ? parent.d : [1, 0], rd = [d[0] * pd[0] + d[1] * pd[1], d[1] * pd[0] - d[0] * pd[1]];
    return { o, d, z, h: E('IfcLocalPlacement', parent?.h || null, E('IfcAxis2Placement3D', pt(q[0], q[1], z - (parent?.z || 0)), dir(0, 0, 1), dir(rd[0], rd[1], 0))) };
  };
  const mm = new I.IfcSIUnit(I.IfcUnitEnum.LENGTHUNIT, I.IfcSIPrefix.MILLI, I.IfcSIUnitName.METRE); api.WriteLine(m, mm);
  const unit = (t, n) => E('IfcSIUnit', I.IfcUnitEnum[t], null, I.IfcSIUnitName[n]);
  const units = E('IfcUnitAssignment', [new W.Handle(mm.expressID), unit('AREAUNIT', 'SQUARE_METRE'), unit('VOLUMEUNIT', 'CUBIC_METRE'), unit('PLANEANGLEUNIT', 'RADIAN')]);
  const north = (state.site?.north || 0) * Math.PI / 180;      // plan up faces this many degrees east of north
  const ctx = E('IfcGeometricRepresentationContext', null, L('Model'), new I.IfcDimensionCount(3), R(1e-5), E('IfcAxis2Placement3D', pt(0, 0, 0), null, null), dir(-Math.sin(north), Math.cos(north)));
  const sub = (id, v) => E('IfcGeometricRepresentationSubContext', L(id), L('Model'), ctx, null, I.IfcGeometricProjectionEnum[v], null);
  const body = sub('Body', 'MODEL_VIEW'), axis = sub('Axis', 'GRAPH_VIEW');

  // ---- outlines ----
  // pts: [x, y] in mm, arcs: the points that are the middle of an arc from the point before to the point after
  const curve2 = (pts, mids, f, closed = true) => {
    const q = pts.map(into(f)); if (closed) { let a = 0; q.forEach((p, i) => { const b = q[(i + 1) % q.length]; a += p[0] * b[1] - b[0] * p[1]; }); if (a < 0) { q.reverse(); mids = new Set([...mids].map((i) => q.length - 1 - i)); } }
    // (web-ifc 0.0.81 cannot write IfcArcIndex, so arcs are trimmed circles in a composite curve, which older readers know too)
    const n = q.length, xy = (p) => pt(p[0], p[1]); if (!mids.size) return E('IfcPolyline', (closed ? [...q, q[0]] : q).map(xy).map((h, k, all) => (closed && k === n ? all[0] : h)));
    const start = [...q.keys()].find((i) => !mids.has(i)), at = (k) => q[(start + k) % n], seg = [], D = new I.IfcBoolean(true), add = (c) => seg.push(E('IfcCompositeCurveSegment', I.IfcTransitionCode.CONTINUOUS, D, c));
    for (let k = 0; k < (closed ? n : n - 1);) {
      if (!mids.has((start + k + 1) % n)) { add(E('IfcPolyline', [xy(at(k)), xy(at(k + 1))])); k++; continue; }
      const [a, b, c] = [at(k), at(k + 1), at(k + 2)], d = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1])), s = [a, b, c].map((p) => p[0] ** 2 + p[1] ** 2);
      const o = [(s[0] * (b[1] - c[1]) + s[1] * (c[1] - a[1]) + s[2] * (a[1] - b[1])) / d, (s[0] * (c[0] - b[0]) + s[1] * (a[0] - c[0]) + s[2] * (b[0] - a[0])) / d];
      const ang = (p) => (Math.atan2(p[1] - o[1], p[0] - o[0]) + 2 * Math.PI) % (2 * Math.PI), trim = (p) => [new I.IfcParameterValue(ang(p))];
      add(E('IfcTrimmedCurve', E('IfcCircle', E('IfcAxis2Placement2D', pt(o[0], o[1]), null), P(Math.hypot(a[0] - o[0], a[1] - o[1]))), trim(a), trim(c), new I.IfcBoolean(d > 0), I.IfcTrimmingPreference.PARAMETER)); k += 2;
    }
    return E('IfcCompositeCurve', seg, new I.IfcLogical("F"));
  };
  // the band along a wall's path from s0 to s1, half a thickness each side: a true arc stays an arc
  const strip = (F, s0, s1, half) => {
    const A = F.at(s0), B = F.at(s1), off = (f, k) => w([f.p[0] + f.n[0] * k, f.p[1] + f.n[1] * k]);
    if (F.arc) { const M = F.at((s0 + s1) / 2); return [[off(A, half), off(M, half), off(B, half), off(B, -half), off(M, -half), off(A, -half)], new Set([1, 4])]; }
    if (F.spline) { const n = Math.max(8, Math.ceil((s1 - s0) * 2)), k = Array.from({ length: n + 1 }, (_, i) => F.at(s0 + ((s1 - s0) * i) / n)); return [[...k.map((f) => off(f, half)), ...k.reverse().map((f) => off(f, -half))], new Set()]; }
    return [[off(A, half), off(B, half), off(B, -half), off(A, -half)], new Set()];
  };
  // a solved outline (cells) came out of the plan as short chords: runs of points on a wall's own circle go back to one arc
  const circles = Object.values(state.walls).flatMap((x) => { const F = frame(x); return F.arc ? [1, -1].map((s) => ({ c: F.arc.ctr, r: F.arc.R + s * wallT(x) / 2 })) : []; });
  const refit = (ring) => {
    const n = ring.length, on = (p, k) => Math.abs(Math.hypot(p[0] - k.c[0], p[1] - k.c[1]) - k.r) < 0.004, out = [], mids = new Set();
    const runs = []; for (const k of circles) { const f = ring.map((p) => on(p, k)); if (f.every(Boolean)) continue; for (let i = 0; i < n; i++) if (f[i] && !f[(i + n - 1) % n]) { let e = 0; while (f[(i + e + 1) % n]) e++; if (e >= 3) runs.push({ i, e, k }); } }
    if (!runs.length) return tidy(ring.map(w), mids);
    const first = runs[0].i; let j = 0; const snap = (p, k) => { const d = Math.hypot(p[0] - k.c[0], p[1] - k.c[1]); return [k.c[0] + (p[0] - k.c[0]) * k.r / d, k.c[1] + (p[1] - k.c[1]) * k.r / d]; };
    while (j < n) {
      const i = (first + j) % n, r = runs.find((x) => x.i === i); if (!r) { out.push(w(ring[i])); j++; continue; }
      const a = snap(ring[i], r.k), b = snap(ring[(i + r.e) % n], r.k); out.push(w(a)); mids.add(out.length);
      out.push(w(snap([(a[0] + b[0]) / 2 || 0, (a[1] + b[1]) / 2 || 0], r.k))); j += r.e;      // (the end point is pushed on the next turn)
      if (j < n && !runs.some((x) => x.i === (i + r.e) % n)) { out.push(w(b)); j++; }
    }
    return tidy(out, mids);
  };
  // points that only divide a straight edge (a joint between two walls) are dropped, so an edge is one line to edit
  const tidy = (P, mids) => {
    let q = P.map((p, i) => ({ p, mid: mids.has(i) })).filter((a, i, all) => { const b = all[(i + 1) % all.length]; return a.mid || b.mid || Math.hypot(a.p[0] - b.p[0], a.p[1] - b.p[1]) > 0.05; }), again = true;
    while (again && q.length > 3) { again = false; for (let i = 0; i < q.length; i++) { const a = q[(i + q.length - 1) % q.length], b = q[(i + 1) % q.length], c = q[i]; if (a.mid || b.mid || c.mid) continue; const d = [b.p[0] - a.p[0], b.p[1] - a.p[1]], n = Math.hypot(...d); if (n > 1e-9 && Math.abs(d[0] * (c.p[1] - a.p[1]) - d[1] * (c.p[0] - a.p[0])) / n < 0.02) { q.splice(i, 1); again = true; break; } } }
    return [q.map((x) => x.p), new Set(q.flatMap((x, i) => (x.mid ? [i] : [])))];
  };
  const profile = ([pts, mids], f) => E('IfcArbitraryClosedProfileDef', I.IfcProfileTypeEnum.AREA, null, curve2(pts, mids, f));
  const solid = (prof, z, h) => E('IfcExtrudedAreaSolid', prof, E('IfcAxis2Placement3D', pt(0, 0, z), null, null), dir(0, 0, 1), P(h));
  const shape = (solids, ax = null) => E('IfcProductDefinitionShape', null, null, [...(ax ? [E('IfcShapeRepresentation', axis, L('Axis'), L('Curve2D'), [ax])] : []), E('IfcShapeRepresentation', body, L('Body'), L('SweptSolid'), solids)]);

  // ---- what travels with each element ----
  const lv = level.id, psets = [];
  const facts = async (key, h, id, qto, q, extra = {}) => {
    const val = (v) => (typeof v === 'number' ? R(v) : L(String(v))), props = Object.entries({ StroomId: id, StroomLevel: lv, ...extra }).map(([k, v]) => E('IfcPropertySingleValue', new I.IfcIdentifier(k), null, val(v), null));
    const ps = E('IfcPropertySet', await G(`${key}/pset`), null, L('Stroom_Source'), null, props); psets.push([`${key}/pset`, h, ps]);
    if (!qto) return; const Q = Object.entries(q).map(([k, v]) => (k.endsWith('Area') ? E('IfcQuantityArea', L(k), null, null, new I.IfcAreaMeasure(v / 1e6), null) : E('IfcQuantityLength', L(k), null, null, N(v), null)));
    psets.push([`${key}/qto`, h, E('IfcElementQuantity', await G(`${key}/qto`), null, L(qto), null, null, Q)]);
  };
  const std = async (cls, key, id, nm, f, rep, ...tail) => { const h = E(cls, await G(key), null, L(nm), T(notes[id]), null, f.h, rep, new I.IfcIdentifier(id), ...tail); made.push({ cls, key, id, guid: ids[key] }); return h; };

  // ---- project, site, building, level ----
  const site = place(null, [0, 0], [1, 0], 0), bld = place(site, [0, 0], [1, 0], 0), elev = level.elev * IN, st = place(bld, [0, 0], [1, 0], elev);
  const hProj = E('IfcProject', await G('project'), null, L(name), null, null, null, null, [ctx], units);
  const EL = I.IfcElementCompositionEnum.ELEMENT;
  const hSite = E('IfcSite', await G('site'), null, L('Site'), null, null, site.h, null, null, EL, null, null, null, null, null);
  const hBld = E('IfcBuilding', await G('building'), null, L(name), null, null, bld.h, null, null, EL, null, null, null);
  const hSt = E('IfcBuildingStorey', await G(`${lv}/storey`), null, L(level.name), null, null, st.h, null, null, EL, N(elev));
  for (const [k, a, b] of [['project', hProj, hSite], ['site', hSite, hBld], ['building', hBld, hSt]]) E('IfcRelAggregates', await G(`${k}/contains`), null, null, null, a, [b]);

  const A = analyze(state, {}), gross = solveWalls(state, []), net = solveWalls(state, [...A.doors, ...A.wins].filter((g) => g.valid)), clear = level.height - level.over, inStorey = [], mats = new Map(), usage = [];
  const doors = A.doors.filter((g) => g.valid && !g.entry && !g.lift && state.doors[g.id]), wins = A.wins.filter((g) => g.valid && !g.virtual), wallF = {}, wallH = {};

  // ---- walls ----
  for (const x of Object.values(state.walls)) {
    if (x.kind === 'guard' || x.kind === 'glass') throw new Error(`This test does not carry a ${x.kind} wall (${x.id})`);
    const F = frame(x), h = Math.min(wallHs({ clearH: clear }, x), clear) * IN, t = wallT(x) * MM, a = F.at(0), key = `${lv}/wall/${x.id}`, f = place(st, w(a.p), wd(a.t), elev); wallF[x.id] = f; wallH[x.id] = h;
    if (x.kind === 'curtain') { await curtain(x, F, f, h, t, key); continue; }
    const rings = gross.walls.get(x.id).rings.filter((r) => Math.abs(ringArea(r)) > 1e-4), ends = [w([x.x1, x.y1]), w([x.x2, x.y2])];
    const ax = F.arc ? curve2([ends[0], w(F.at(F.L / 2).p), ends[1]], new Set([1]), f, false) : curve2(F.spline ? subPath(F, 0, F.L).map(w) : ends, new Set(), f, false);
    const hw = await std('IfcWall', key, x.id, `Wall ${x.id}`, f, shape(rings.map((r) => solid(profile(refit(r), f), 0, h)), ax), I.IfcWallTypeEnum[isCurved(x) ? 'NOTDEFINED' : 'SOLIDWALL']);
    inStorey.push(hw); wallF[x.id].wall = hw; usage.push([key, hw, t]);
    await facts(key, hw, x.id, 'Qto_WallBaseQuantities', { Length: F.L * MM, Width: t, Height: h });
  }

  // ---- a curtain wall: the assembly carries the path and the sizes, its plates and members carry the geometry ----
  async function curtain(x, F, f, h, t, key) {
    const gl = A.wins.filter((g) => g.virtual && g.wall === x.id).sort((a, b) => a.s0 - b.s0), parts = [], half = t / 2 / MM, cut = (g) => g.mullW / 2;
    for (const d of doors) if (d.wall === x.id) throw new Error('This test does not carry a door in a curtain wall');
    for (const [gi, g] of gl.entries()) {
      const n = g.panes.length, at = (i) => g.s0 + ((g.s1 - g.s0) * i) / n, tr = (g.transoms || []).map((v) => v * IN), th = Math.max(g.mullW || 0.2, 0.15) * 0.25 * 12 * IN;      // half a transom, as Stroom draws it
      if (g.glaze === 'flat' && F.arc) throw new Error('This test does not carry flat panes on a curve');
      const glass = Math.min(half * 2 * 0.3, 0.25) / 2, at2 = (s0, s1, k) => profile(strip(F, s0, s1, k), f);
      for (let i = 0; i < n; i++) {
        const a = at(i) + cut(g), b = at(i + 1) - cut(g), rows = [0, ...tr, h];
        for (let r = 0; r + 1 < rows.length; r++) {
          const z0 = rows[r] + (r ? th : 0), z1 = rows[r + 1] - (r + 2 < rows.length ? th : 0), k = `${key}/glass/${gi}.${i}.${r}`, id = `${x.id}:glass:${gi}.${i}.${r}`;
          const hp = await std('IfcPlate', k, id, `Glass ${id}`, place(f, f.o, f.d, elev), shape([solid(at2(a, b, glass), z0, z1 - z0)]), I.IfcPlateTypeEnum.CURTAIN_PANEL); parts.push(hp);
          await facts(k, hp, id, null, null, { GlassThickness: glass * 2 * MM, ...(F.arc ? { GlassRadius: F.arc.R * MM } : {}) });
        }
        for (const [r, z] of tr.entries()) { const k = `${key}/transom/${gi}.${i}.${r}`, id = `${x.id}:transom:${gi}.${i}.${r}`; parts.push(await std('IfcMember', k, id, `Transom ${id}`, place(f, f.o, f.d, elev), shape([solid(at2(a, b, half * 0.7), z - th, th * 2)]), I.IfcMemberTypeEnum.MEMBER)); }
      }
      for (let i = 0; i <= n; i++) {      // a mullion shared with the next wall is drawn once, by the wall Stroom gave it to
        const q = F.at(at(i)); if (!g.mullions.some((p) => Math.hypot(p[0] - q.p[0], p[1] - q.p[1]) < 1e-6)) continue;
        const k = `${key}/mullion/${gi}.${i}`, id = `${x.id}:mullion:${gi}.${i}`, c = (u, v) => w([q.p[0] + q.t[0] * u + q.n[0] * v, q.p[1] + q.t[1] * u + q.n[1] * v]), u = cut(g);
        parts.push(await std('IfcMember', k, id, `Mullion ${id}`, place(f, f.o, f.d, elev), shape([solid(profile([[c(-u, half), c(u, half), c(u, -half), c(-u, -half)], new Set()], f), 0, h)]), I.IfcMemberTypeEnum.MULLION));
      }
    }
    // what is left of the wall beside its glass: the solid corner where it is mitred into another wall
    const rest = net.walls.get(x.id).rings.filter((q) => Math.abs(ringArea(q)) > 0.002).map((q) => { const c = q.reduce((a, p) => [a[0] + p[0] / q.length, a[1] + p[1] / q.length], [0, 0]), d = (p) => Math.hypot(p[0] - c[0], p[1] - c[1]); return { q, end: d([x.x1, x.y1]) <= d([x.x2, x.y2]) ? 'start' : 'end' }; });
    for (const [i, { q, end }] of rest.entries()) { const j = rest.slice(0, i).filter((o) => o.end === end).length, n = `${end}${j || ''}`, k = `${key}/corner/${n}`, id = `${x.id}:corner:${n}`; parts.push(await std('IfcMember', k, id, `Corner ${id}`, place(f, f.o, f.d, elev), shape([solid(profile(refit(q), f), 0, h)]), I.IfcMemberTypeEnum.POST)); }
    const hw = await std('IfcCurtainWall', key, x.id, `Curtain wall ${x.id}`, f, null, I.IfcCurtainWallTypeEnum.NOTDEFINED);
    E('IfcRelAggregates', await G(`${key}/parts`), null, null, null, hw, parts); inStorey.push(hw);
    await facts(key, hw, x.id, 'Qto_CurtainWallQuantities', { Length: F.L * MM, Height: h, Width: t }, F.arc ? { PathRadius: F.arc.R * MM, SweepDegrees: Math.abs(F.arc.sweep) * 180 / Math.PI } : {});
  }

  // ---- openings: a void in the host wall, and the door or window that fills it ----
  for (const g of [...doors, ...wins]) {
    const door = g.kind === 'door', F = frame(state.walls[g.wall]), host = wallF[g.wall], z0 = door ? 0 : g.sill * IN, z1 = Math.min(wallH[g.wall], door ? DOOR_H * 12 * IN : g.head * IN), id = g.id, key = `${lv}/${door ? 'door' : 'window'}/${id}`;
    const M = F.at((g.s0 + g.s1) / 2), width = g.width * MM, t = wallT(state.walls[g.wall]), straight = !F.arc && !F.spline;
    // IFC reads a door from its own frame: y is the way it opens, and the hinge is on the left or the right looking that way
    const side = door ? (g.swing >= 0 ? 1 : -1) : 1, y = wd([M.n[0] * side, M.n[1] * side]), dX = [y[1], -y[0]], jambs = [F.at(g.s0).p, F.at(g.s1).p].map(w), o = jambs.reduce((a, b) => ((a[0] - b[0]) * dX[0] + (a[1] - b[1]) * dX[1] < 0 ? a : b));
    for (const [i, b] of [{ id: g.wall, s0: g.s0, s1: g.s1 }, ...(g.also || [])].entries()) {
      const hb = frame(state.walls[b.id]), f = place(wallF[b.id], o, dX, elev + z0), k = `${key}/opening${i ? '/' + b.id : ''}`;
      const op = await std('IfcOpeningElement', k, `${id}:opening${i || ''}`, `Opening ${id}`, f, shape([solid(profile(strip(hb, b.s0, b.s1, wallT(state.walls[b.id]) / 2 + 0.1), f), 0, z1 - z0)]), I.IfcOpeningElementTypeEnum.OPENING);
      E('IfcRelVoidsElement', await G(`${k}/voids`), null, null, null, wallF[b.id].wall, op); if (i) continue;
      const leaf = 1.75 / 6, rep = shape([solid(profile(strip(F, g.s0, g.s1, (door ? leaf : Math.min(t * 0.3, 0.25)) / 2), f), 0, z1 - z0)]), fd = place(f, o, dX, elev + z0), left = door && Math.hypot(...[0, 1].map((q) => w(g.hingeP)[q] - o[q])) < 1, D = I.IfcDoorTypeOperationEnum;
      const h = door ? await std('IfcDoor', key, id, `Door ${id}`, fd, rep, P(z1 - z0), P(width), I.IfcDoorTypeEnum.DOOR, g.twin ? D.DOUBLE_DOOR_SINGLE_SWING : left ? D.SINGLE_SWING_LEFT : D.SINGLE_SWING_RIGHT, null)
        : await std('IfcWindow', key, id, `Window ${id}`, fd, rep, P(z1 - z0), P(width), I.IfcWindowTypeEnum.WINDOW, I.IfcWindowTypePartitioningEnum.SINGLE_PANEL, null);
      E('IfcRelFillsElement', await G(`${key}/fills`), null, null, null, op, h); inStorey.push(h);
      await facts(key, h, id, door ? 'Qto_DoorBaseQuantities' : 'Qto_WindowBaseQuantities', { Width: width, Height: z1 - z0 }, { HostWall: g.wall, AlongWall: g.s0 * MM, ...(door ? { Placeholder: 'Stroom has no leaf or frame thickness; the 44.45 mm leaf only marks the opening' } : { SillHeight: z0, HeadHeight: z1 }) });
    }
    if (!straight && door) throw new Error('This test does not carry a door in a curved wall');
  }

  // ---- the slab this level stands on ----
  {
    const big = slabRings.filter((r) => Math.abs(ringArea(r)) > 0.01), outer = big.filter((r) => Math.sign(ringArea(r)) === Math.sign(ringArea(big.reduce((a, r2) => (Math.abs(ringArea(r2)) > Math.abs(ringArea(a)) ? r2 : a)))));
    if (outer.length !== 1 || big.length !== 1) throw new Error('This test carries one slab without holes: ' + JSON.stringify(big.map((r) => [r.length, ringArea(r), r.slice(0, 4)])));
    const d = level.slab * IN, f = place(st, [0, 0], [1, 0], elev), key = `${lv}/slab`;
    const hs = await std('IfcSlab', key, 'slab', `Slab of ${level.name}`, f, shape([solid(profile(refit(outer[0]), f), -d, d)]), I.IfcSlabTypeEnum.FLOOR); inStorey.push(hs);
    await facts(key, hs, 'slab', 'Qto_SlabBaseQuantities', { Depth: d, GrossArea: Math.abs(ringArea(outer[0])) * MM * MM });
  }

  E('IfcRelContainedInSpatialStructure', await G(`${lv}/elements`), null, null, null, inStorey, hSt);
  for (const [k, h, p] of psets) E('IfcRelDefinesByProperties', await G(`${k}/rel`), null, null, null, [h], p);
  for (const [k, h, t] of usage) {
    if (!mats.has(t)) mats.set(t, E('IfcMaterialLayerSet', [E('IfcMaterialLayer', E('IfcMaterial', L('Unspecified'), null, null), new I.IfcNonNegativeLengthMeasure(t), null, null, null, null, null)], L(`Wall ${Math.round(t * 100) / 100} mm`), null));
    E('IfcRelAssociatesMaterial', await G(`${k}/material`), null, null, null, [h], E('IfcMaterialLayerSetUsage', mats.get(t), I.IfcLayerSetDirectionEnum.AXIS2, I.IfcDirectionSenseEnum.POSITIVE, N(-t / 2), null));
  }
  const bytes = api.SaveModel(m); api.CloseModel(m);
  // web-ifc 0.0.81 leaves the header's last field empty ($) where the standard wants text
  return { text: new TextDecoder().decode(bytes).replace(/^(FILE_NAME\(.*),\$\);$/m, "$1,'');"), made, version: api.GetVersion?.() };
}
