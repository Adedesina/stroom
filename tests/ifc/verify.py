"""Independent check of the IFC files written by run.py. Uses no Stroom code: IfcOpenShell reads and builds the IFC geometry, and
what it should be is worked out here from the project file (JSON) alone. 1 mm is the pass mark for every length and position.

  ~/.venvs/stroom-ifc/bin/python tests/ifc/verify.py      # exit code 0 only if every file passes and every planted fault is caught"""
import json, math, sys
from collections import Counter
from pathlib import Path
import numpy as np
import ifcopenshell, ifcopenshell.geom, ifcopenshell.guid, ifcopenshell.validate
import ifcopenshell.util.element as ue, ifcopenshell.util.placement as up, ifcopenshell.util.unit as uu
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import unary_union

OUT = Path(__file__).parent / 'out'; CELL, INCH, TOL = 152.4, 25.4, 1.0
DOOR_HEAD = 80 * INCH


# ---------- what the plan says (project file only; y is turned to point up) ----------
def spline(w, n=400):
    """the smooth curve through the points of a wall: a cubic spline over chord length, solved here with numpy"""
    Q = np.array([[w['x1'], w['y1']], *w['via'], [w['x2'], w['y2']]], float); h = np.linalg.norm(np.diff(Q, axis=0), axis=1); m = len(h)
    ang = lambda a, b: math.atan2(a[0] * b[1] - a[1] * b[0], a @ b); rot = lambda a, t: np.array([a[0] * math.cos(t) - a[1] * math.sin(t), a[0] * math.sin(t) + a[1] * math.cos(t)])
    def circ(a, b, c): v = rot(b - a, -math.copysign(abs(ang(a - c, b - c)), ang(b - a, c - b))); return v / np.linalg.norm(v)
    t = w.get('tan') or [None, None]; d0 = np.array(t[0], float) if t[0] else circ(Q[0], Q[1], Q[2]); d1 = np.array(t[1], float) if t[1] else -circ(Q[-1], Q[-2], Q[-3])
    size = lambda d, e: (lambda f: 1 if f < 1e-6 else f / math.sin(min(f, 1.6)))(min(2.6, abs(ang(d, e))))
    A = np.eye(m + 1); B = np.zeros((m + 1, 2)); B[0] = d0 * size(d0, Q[1] - Q[0]); B[m] = d1 * size(d1, Q[m] - Q[m - 1])
    for i in range(1, m): A[i, i - 1:i + 2] = h[i], 2 * (h[i - 1] + h[i]), h[i - 1]; B[i] = 3 * ((Q[i] - Q[i - 1]) * h[i] / h[i - 1] + (Q[i + 1] - Q[i]) * h[i - 1] / h[i])
    M = np.linalg.solve(A, B); P = []
    for i in range(m):
        for u in np.linspace(0, 1, n): P.append(Q[i] * (2 * u**3 - 3 * u**2 + 1) + M[i] * h[i] * (u**3 - 2 * u**2 + u) + Q[i + 1] * (3 * u**2 - 2 * u**3) + M[i + 1] * h[i] * (u**3 - u**2))
    return np.array(P)


def wall_path(w):
    """(points in mm, circle or None)"""
    a, b = np.array([w['x1'], -w['y1']]) * CELL, np.array([w['x2'], -w['y2']]) * CELL
    if w.get('via'): return spline(w) * [CELL, -CELL], None
    if not w.get('bulge'): return np.array([a, b]), None
    # bulge: how far the middle of the arc stands off the chord, to the left of travel on the page (y down), so the right here... measured, not assumed
    s = w['bulge'] * CELL; c = np.linalg.norm(b - a) / 2; r = (c * c + s * s) / (2 * abs(s)); d = (b - a) / (2 * c); page_left = np.array([d[1], -d[0]])
    ctr = (a + b) / 2 + page_left * (s - math.copysign(r, s)); t0 = math.atan2(*(a - ctr)[::-1]); sweep = 4 * math.atan(abs(s) / c)
    e = min((1, -1), key=lambda k: np.linalg.norm(ctr + r * np.array([math.cos(t0 + k * sweep), math.sin(t0 + k * sweep)]) - b))
    return np.array([ctr + r * np.array([math.cos(t0 + e * sweep * i / 720), math.sin(t0 + e * sweep * i / 720)]) for i in range(721)]), (ctr, r, math.degrees(sweep))


class Plan:
    def __init__(s, path):
        j = json.loads(Path(path).read_text()); p, g = j['project'], j['graph']; s.walls, s.doors, s.wins = g['walls'], g['doors'], g['wins']; i = p['levelOrder'].index(p['activeLevel']); L = [p['compartments'][k] for k in p['levelOrder']]
        s.elev = sum(x['height'] for x in L[:i]) * INCH; s.slab = L[i]['slab'] * INCH; s.name = L[i]['levelName']; s.clear = (L[i]['height'] - L[i]['slab']) * INCH
        s.path = {k: wall_path(w) for k, w in s.walls.items()}; s.line = {k: LineString(v[0]) for k, v in s.path.items()}; s.t = {k: w['thick'] * INCH for k, w in s.walls.items()}
        s.strip = {k: s.line[k].buffer(s.t[k] / 2, cap_style='flat', join_style='round', quad_segs=64) for k in s.walls}
        s.curtain = {k for k, w in s.walls.items() if w.get('kind') == 'curtain'}
        s.open = {k: ('door', o, 0.0, DOOR_HEAD) for k, o in s.doors.items()} | {k: ('window', o, o['sill'] * INCH, o['head'] * INCH) for k, o in s.wins.items()}

    def jambs(s, o):
        w = o['wall']; P = s.path[w][0]; u = (P[-1] - P[0]) / np.linalg.norm(P[-1] - P[0]); a = P[0] + u * o['s'] * CELL; return a, a + u * o['width'] * CELL, u


# ---------- what the IFC says ----------
def shapes(f, els, openings=True):
    st = ifcopenshell.geom.settings(); st.set('use-world-coords', True); st.set('mesher-linear-deflection', 0.00005); st.set('mesher-angular-deflection', 0.02); st.set('disable-opening-subtractions', not openings); out = {}
    for e in els:
        g = ifcopenshell.geom.create_shape(st, e).geometry; V = np.array(g.verts).reshape(-1, 3) * 1000; F = np.array(g.faces).reshape(-1, 3); out[e.Tag or e.GlobalId] = (V, F)
    return out


def flat(m):
    V, F = m; z0 = V[:, 2].min(); T = [Polygon(V[t][:, :2]) for t in F if np.ptp(V[t][:, 2]) < 1e-3 and abs(V[t[0], 2] - z0) < 1e-3]; return unary_union([t.buffer(1e-4) for t in T if t.area > 1e-6])


def volume(m): V, F = m; a, b, c = V[F[:, 0]], V[F[:, 1]], V[F[:, 2]]; return abs(np.einsum('ij,ij->i', a, np.cross(b, c)).sum() / 6)


def left_over(a, b):
    """how far anything of a sticks out of b, in mm (the deepest point, not an area)"""
    d = a.difference(b); ps = [q for g in getattr(d, 'geoms', [d]) if not g.is_empty for q in getattr(g, 'exterior', g).coords]; return max((b.distance(Point(q)) for q in ps), default=0.0)


def check(ifc, plan, log=None):
    """returns [(name, passed, what was measured)]"""
    R = []; ok = lambda n, good, got: R.append((n, bool(good), got)); mm = lambda n, d: ok(n, d <= TOL, f'off by {d:.3f} mm at most')
    f = ifcopenshell.open(str(ifc)); P = plan if isinstance(plan, Plan) else Plan(plan)
    lg = ifcopenshell.validate.json_logger(); ifcopenshell.validate.validate(f, lg, express_rules=True); bad = [' '.join(str(s.get('message', s)).split())[:200] for s in lg.statements]
    ok('schema and IFC4 rules', f.schema == 'IFC4' and not bad, f'{f.schema}, {len(bad)} faults' + (f': {bad[0]}' if bad else ''))
    ok('unit is the millimetre', abs(uu.calculate_unit_scale(f) - 0.001) < 1e-12, f'1 unit = {uu.calculate_unit_scale(f)} m')
    n = {c: len(f.by_type(c)) for c in ('IfcWall', 'IfcCurtainWall', 'IfcDoor', 'IfcWindow', 'IfcOpeningElement', 'IfcSlab', 'IfcBuildingStorey')}; solid = set(P.walls) - P.curtain
    want = dict(IfcWall=len(solid), IfcCurtainWall=len(P.curtain), IfcDoor=len(P.doors), IfcWindow=len(P.wins), IfcOpeningElement=len(P.open), IfcSlab=1, IfcBuildingStorey=1); ok('counts', n == want, ' '.join(f'{k[3:]} {v}' for k, v in n.items()))
    ok('every wall carries its Stroom id', {w.Tag for w in f.by_type('IfcWall') + f.by_type('IfcCurtainWall')} == set(P.walls), 'compared by tag')
    st = f.by_type('IfcBuildingStorey')[0]; z = up.get_local_placement(st.ObjectPlacement)[2, 3] * uu.calculate_unit_scale(f) * 1000; mm('level height (placement and value)', max(abs(z - P.elev), abs(st.Elevation * uu.calculate_unit_scale(f) * 1000 - P.elev))); ok('level name', st.Name == P.name, st.Name)
    tops = f.by_type('IfcWall') + f.by_type('IfcCurtainWall') + f.by_type('IfcDoor') + f.by_type('IfcWindow') + f.by_type('IfcSlab'); ok('everything is on that level', all(ue.get_container(e) == st for e in tops), f'{len(tops)} elements')

    walls = {e.Tag: e for e in f.by_type('IfcWall')}; gross, net = shapes(f, walls.values(), False), shapes(f, walls.values()); foot = {k: flat(v) for k, v in gross.items()}
    others = lambda k: unary_union([P.strip[i].buffer(TOL) for i in P.walls if i != k]); joint = lambda k: unary_union([Point(q).buffer(P.t[k] / 2 * 1.4143 + max(P.t[i] for i in P.walls if i != k and P.line[i].distance(Point(q)) < P.t[i] / 2 + 1) / 1.4) for q in (P.path[k][0][0], P.path[k][0][-1]) if any(i != k and P.line[i].distance(Point(q)) < P.t[i] / 2 + 1 for i in P.walls)] or [Polygon()])
    mm('walls fill their drawn line and thickness', max(left_over(P.strip[k].difference(others(k)).difference(joint(k)), foot[k]) for k in solid)); mm('walls go nowhere else (corners aside)', max(left_over(foot[k], unary_union([P.strip[k], joint(k)])) for k in solid))
    mm('wall foot and top', max(max(abs(v[:, 2].min() - P.elev), abs(v[:, 2].max() - P.elev - P.clear)) for v, _ in gross.values()))
    ax = []
    for k, e in walls.items():
        c = [r for r in e.Representation.Representations if r.RepresentationIdentifier == 'Axis'][0].Items[0]; M = up.get_local_placement(e.ObjectPlacement); ends = [np.array([*p.Coordinates, 0, 1]) for p in (c.Points[0], c.Points[-1])] if c.is_a('IfcPolyline') else []
        ax += [np.linalg.norm((M @ a)[:2] - b) for a, b in zip(ends, (P.path[k][0][0], P.path[k][0][-1]))]
    mm('wall axis ends', max(ax)); lay = {k: ue.get_material(e) for k, e in walls.items()}; mm('wall layer thickness', max(abs(sum(x.LayerThickness for x in m.ForLayerSet.MaterialLayers) - P.t[k]) for k, m in lay.items()))

    # doors and windows
    for k, (kind, o, z0, z1) in P.open.items():
        e = next((x for x in f.by_type('IfcDoor') + f.by_type('IfcWindow') if x.Tag == k), None); a, b, u = P.jambs(o); wid = np.linalg.norm(b - a)
        if not e: ok(f'{kind} {k} is there', False, 'missing'); continue
        op = e.FillsVoids[0].RelatingOpeningElement if e.FillsVoids else None; host = op.VoidsElements[0].RelatingBuildingElement if op and op.VoidsElements else None
        ok(f'{kind} sits in its wall', host and host.Tag == o['wall'] and e.is_a() == ('IfcDoor' if kind == 'door' else 'IfcWindow'), f'host {host.Tag if host else "none"}')
        V = shapes(f, [e])[k][0]; al = (V[:, :2] - a) @ u; mm(f'{kind} position, width, sill and head', max(abs(al.min()), abs(al.max() - wid), abs(V[:, 2].min() - P.elev - z0), abs(V[:, 2].max() - P.elev - z1), abs(e.OverallWidth - wid), abs(e.OverallHeight - (z1 - z0))))
        if op:
            O = shapes(f, [op])[op.Tag][0]; al = (O[:, :2] - a) @ u; across = (O[:, :2] - a) @ np.array([-u[1], u[0]]); mm(f'{kind} hole position and size', max(abs(al.min()), abs(al.max() - wid), abs(O[:, 2].min() - P.elev - z0), abs(O[:, 2].max() - P.elev - z1), max(0, P.t[o['wall']] / 2 - across.max(), P.t[o['wall']] / 2 + across.min())))
            cut = volume(gross[o['wall']]) - volume(net[o['wall']]) if o['wall'] in net else 0; exp = wid * (z1 - z0) * P.t[o['wall']]; ok(f'{kind} hole is really cut', abs(cut - exp) / (wid * (z1 - z0)) < TOL, f'{cut / 1e9:.5f} m3 cut, {exp / 1e9:.5f} expected')
        if kind == 'door':      # how it opens, read the IFC way: it swings towards +y of its own frame, hinge on its left or right
            M = up.get_local_placement(e.ObjectPlacement); page_left = np.array([u[1], -u[0]]); hinge = b if o.get('hinge') else a; opens = page_left * (1 if o['swing'] >= 0 else -1)
            x, y = M[:2, 0], M[:2, 1]; at_left = np.linalg.norm(M[:2, 3] - hinge) < TOL; ok('door swing side', y @ opens > 0.999, f'opens to ({y[0]:+.0f},{y[1]:+.0f})'); ok('door hinge side', e.OperationType == ('SINGLE_SWING_LEFT' if at_left else 'SINGLE_SWING_RIGHT') and (at_left or np.linalg.norm(M[:2, 3] + x * wid - hinge) < TOL), e.OperationType)

    # the curtain wall: an assembly; its glass follows the true line, its parts leave no gap
    for k in sorted(P.curtain, key=lambda q: P.path[q][1] is None):
        e = next((x for x in f.by_type('IfcCurtainWall') if x.Tag == k), None); tag = 'curved curtain wall' if P.path[k][1] else 'curtain wall'
        if not e: ok(f'{tag} {k}', False, 'missing'); continue
        parts = e.IsDecomposedBy[0].RelatedObjects if e.IsDecomposedBy else []; S = shapes(f, parts); glass = {p.Tag: S[p.Tag] for p in parts if p.is_a('IfcPlate')}; L = P.line[k].length
        mm(f'{tag} {k} stays in its depth', max(left_over(flat(m), P.strip[k].buffer(0 if P.path[k][1] else 1.25 * INCH, cap_style='square')) if i in glass else max(0, max(P.line[k].distance(Point(v[:2])) for v in m[0]) - math.hypot(P.t[k] / 2, 1.25 * INCH)) for i, m in S.items() if ':corner:' not in i))
        run = unary_union([flat(m) for m in S.values()] + list(foot.values()) + [flat(m) for c in f.by_type('IfcCurtainWall') if c.Tag != k and c.IsDecomposedBy for m in shapes(f, c.IsDecomposedBy[0].RelatedObjects).values()])
        mm(f'{tag} {k} corner posts stay in the corner', max((left_over(flat(m), joint(k)) for i, m in S.items() if ':corner:' in i), default=0))
        mm(f'{tag} {k} leaves no gap to its neighbours', max(run.distance(P.line[k].interpolate(q)) for q in np.linspace(0, L, 4000)))
        gl = P.walls[k].get('glass') or {}; cols = max(1, round(L / max(12, gl.get('div') or 60) / INCH)) if P.path[k][1] else None      # (a straight one may stop at a wall, so its run is not known from its line alone)
        if cols: ok(f'{tag} {k} panes', len(glass) == cols * 2, f'{cols} wide, 2 high')
        z = np.concatenate([m[0][:, 2] for m in S.values()]); mm(f'{tag} {k} foot and top', max(abs(z.min() - P.elev), abs(z.max() - P.elev - P.clear)))
        if P.path[k][1]:
            ctr, r, sw = P.path[k][1]; th = 1.2 * INCH; edges = [(m[0][t[i]][:2], m[0][t[i - 1]][:2]) for m in glass.values() for t in m[1] for i in range(3)]; d = []
            for p, q in edges:      # along the faces, not only at the corners: a straight pane has its corners on the curve too
                if np.linalg.norm(p - q) < 1e-6: d.append(abs(np.hypot(*(p - ctr)) - r) - th / 2); continue
                e1, e2 = (np.hypot(*(x - ctr)) - r for x in (p, q))
                if e1 * e2 > 0: d.append(abs(np.hypot(*((p + q) / 2 - ctr)) - r) - th / 2)      # an edge on one face
            mm('curved glass: both faces on the true radius (built shape)', max(map(abs, d)))
            c = []; [c.extend(s.ParentCurve for s in i.SweptArea.OuterCurve.Segments if s.ParentCurve.is_a('IfcTrimmedCurve')) for p in parts if p.is_a('IfcPlate') for i in p.Representation.Representations[0].Items if i.SweptArea.OuterCurve.is_a('IfcCompositeCurve')]
            got = sorted({round(x.BasisCurve.Radius, 3) for x in c}); ok('curved glass: stored as true arcs', len(c) == 2 * len(glass) and all(min(abs(g - r - th / 2), abs(g - r + th / 2)) <= TOL for g in got), f'{len(c)} arcs, radii {got}, line radius {r:.3f}')
            M = up.get_local_placement(next(p for p in parts if p.is_a('IfcPlate')).ObjectPlacement); cs = [np.linalg.norm((M @ np.array([*x.BasisCurve.Position.Location.Coordinates, 0, 1]))[:2] - ctr) for x in c]; mm('curved glass: centre of the arc', max(cs, default=9e9))
            q = ue.get_psets(e); mm('curve listed with the wall', max(abs(q['Stroom_Source']['PathRadius'] - r), abs(q['Stroom_Source']['SweepDegrees'] - sw)))

    # the slab
    s = f.by_type('IfcSlab')[0]; m = shapes(f, [s])['slab']; mm('slab top at the level, and its thickness', max(abs(m[0][:, 2].max() - P.elev), abs(m[0][:, 2].min() - P.elev + P.slab)))
    got = flat(m); u = unary_union([x.buffer(TOL / 4) for x in P.strip.values()]); fill = unary_union([Polygon(g.exterior) for g in getattr(u, 'geoms', [u])]); corner = unary_union([joint(k) for k in P.walls])
    mm('slab edge on the outer wall faces (corners aside)', max(left_over(got.difference(corner), fill), left_over(fill.difference(corner), got)))
    arcs = [g.ParentCurve.BasisCurve.Radius for g in s.Representation.Representations[0].Items[0].SweptArea.OuterCurve.Segments if g.ParentCurve.is_a('IfcTrimmedCurve')] if s.Representation.Representations[0].Items[0].SweptArea.OuterCurve.is_a('IfcCompositeCurve') else []
    r = [v[1][1] + P.t[k] / 2 for k, v in P.path.items() if v[1]]; ok('slab corner is a true arc', len(arcs) == len(r) and all(abs(a - b) <= TOL for a, b in zip(sorted(arcs), sorted(r))), f'radius {[round(a, 3) for a in arcs]}')
    # dimensions listed with each element, against the plan
    D = []
    for e in tops:
        q = {a: b for n, x in ue.get_psets(e, qtos_only=True).items() for a, b in x.items() if a != 'id'}; k = e.Tag
        if k in P.walls: D += [abs(q['Length'] - P.line[k].length), abs(q['Width'] - P.t[k]), abs(q['Height'] - P.clear)]
        elif k in P.open: _, o, z0, z1 = P.open[k]; D += [abs(q['Width'] - o['width'] * CELL), abs(q['Height'] - z1 + z0)]
        else: D += [abs(q['Depth'] - P.slab), abs(q['GrossArea'] - got.area / 1e6) * 100]
    mm('listed dimensions', max(D)); return R


def ids(ifc): f = ifcopenshell.open(str(ifc)); g = [r.GlobalId for r in f.by_type('IfcRoot')]; assert len(g) == len(set(g)), 'an id is used twice'; return {(e.is_a(), e.Tag): e.GlobalId for e in f.by_type('IfcElement')}, set(g)


def faults():
    """(name, file, plan, the check that must catch it). Each is the good file with one thing made wrong"""
    P = Plan(OUT / 'a.json'); op = lambda: ifcopenshell.open(str(OUT / 'a.ifc')); out = []
    def put(name, f, must): p = OUT / f'fault-{name}.ifc'; f.write(str(p)); out.append((name, p, must))
    out.append(('mirrored', OUT / 'fault-mirrored.ifc', 'wall axis ends'))
    f = op(); [setattr(u, 'Prefix', None) for u in f.by_type('IfcSIUnit') if u.UnitType == 'LENGTHUNIT']; put('metres-for-millimetres', f, 'unit is the millimetre')
    f = op(); d = f.by_type('IfcDoor')[0].FillsVoids[0].RelatingOpeningElement.VoidsElements[0]; f.remove(d); put('door-without-a-wall', f, 'door sits in its wall')
    f = op(); w = f.by_type('IfcDoor')[0].FillsVoids[0].RelatingOpeningElement.VoidsElements[0]; w.RelatingBuildingElement = next(x for x in f.by_type('IfcWall') if x.Tag == 'wnxkx4b'); put('door-in-the-wrong-wall', f, 'door sits in its wall')
    for far, must in ((1.5, 'door position'), (0.5, None)):
        f = op(); e = f.by_type('IfcDoor')[0]; c = e.ObjectPlacement.RelativePlacement; x = c.RefDirection.DirectionRatios; q = c.Location.Coordinates; c.Location = f.createIfcCartesianPoint((q[0] + x[0] * far, q[1] + x[1] * far, q[2])); put(f'door-moved-{far}mm', f, must)
    f = op(); e = f.by_type('IfcDoor')[0]; e.OperationType = 'SINGLE_SWING_RIGHT' if e.OperationType == 'SINGLE_SWING_LEFT' else 'SINGLE_SWING_LEFT'; put('door-hinge-swapped', f, 'door hinge side')
    f = op(); st = f.by_type('IfcBuildingStorey')[0]; q = st.ObjectPlacement.RelativePlacement.Location; q.Coordinates = (*q.Coordinates[:2], q.Coordinates[2] + 2); put('level-2mm-high', f, 'level height')
    f = op()      # the curved glass as a straight chord: what an export without true arcs would give
    for p in f.by_type('IfcPlate'):
        for i in p.Representation.Representations[0].Items:
            c = i.SweptArea.OuterCurve
            if c.is_a('IfcCompositeCurve'): pts = [s.ParentCurve for s in c.Segments if s.ParentCurve.is_a('IfcPolyline')]; i.SweptArea.OuterCurve = f.createIfcPolyline([pts[0].Points[0], pts[0].Points[1], pts[1].Points[0], pts[1].Points[1], pts[0].Points[0]])
    put('straight-glass-for-curved', f, 'curved glass: both faces')
    f = op(); [setattr(c, 'Radius', c.Radius + 1.5) for c in f.by_type('IfcCircle')]; put('radius-1.5mm-off', f, 'curved glass: both faces')
    f = op(); e = next(x for x in f.by_type('IfcWall') if x.Tag == 'wqfu3gl'); q = e.ObjectPlacement.RelativePlacement.Location; q.Coordinates = (q.Coordinates[0] + 1.5, *q.Coordinates[1:]); put('wall-moved-1.5mm', f, 'walls fill')
    f = op(); s = f.by_type('IfcSlab')[0].Representation.Representations[0].Items[0]; s.Depth = s.Depth + 2; put('slab-2mm-thick', f, 'slab top')
    f = op(); a, b = f.by_type('IfcWall')[:2]; b.GlobalId = a.GlobalId; put('id-used-twice', f, 'schema')
    return P, out


def main():
    names = ['a', 'b-reopened', 'c-edited', 'd-facade', 'e-undone', 'f-added', 'g-mullions']; rep = {'files': {}, 'faults': {}, 'ids': {}}; good = True
    for n in names:
        r = check(OUT / f'{n}.ifc', OUT / f'{n}.json'); bad = [x for x in r if not x[1]]; good &= not bad; rep['files'][n] = r; print(f'{"PASS" if not bad else "FAIL"} {n}.ifc  {len(r) - len(bad)}/{len(r)}')
        for x in (r if n == 'a' else bad): print(f'    {"ok " if x[1] else "BAD"} {x[0]}: {x[2]}')
    A, ga = ids(OUT / 'a.ifc'); print('\nIDs')
    def idcheck(t, ok, got): nonlocal good; good &= bool(ok); rep['ids'][t] = [bool(ok), got]; print(f'  {"PASS" if ok else "FAIL"} {t}: {got}')
    idcheck('exported twice: same file', *(lambda x, y: (x == y, f'{len(ga)} ids, files equal apart from the time stamp'))(*[[l for l in (OUT / q).read_text().splitlines() if not l.startswith('FILE_NAME')] for q in ('a.ifc', 'a-again.ifc')]))
    for n, t in (('b-reopened', 'saved, opened in a fresh browser, exported'), ('c-edited', 'wall, door and window moved'), ('d-facade', 'curved facade moved 12 in'), ('e-undone', 'undone')): B, gb = ids(OUT / f'{n}.ifc'); idcheck(t, B == A and gb == ga, f'{len(gb & ga)} of {len(ga)} kept, {len(gb - ga)} new')
    B, gb = ids(OUT / 'f-added.ifc'); new = {k for k in B if k not in A}; idcheck('partition added: one new wall, all others kept', new == {('IfcWall', 'wTESTnew')} and all(B[k] == v for k, v in A.items()), f'new: {sorted(x[1] for x in new)}')
    B, _ = ids(OUT / 'g-mullions.ifc'); keep = [k for k in A if k[0] not in ('IfcPlate', 'IfcMember')]; idcheck('mullion spacing changed: walls, openings and slab kept', all(B.get(k) == A[k] for k in keep), f'{len(keep)} kept; glass and mullions {Counter(k in B for k in A if k not in keep)[True]} kept, {Counter(k in A for k in B)[False]} new')
    print('\nPlanted faults (each must be caught by the named check)'); P, F = faults()
    for name, p, must in F:
        try: bad = [x[0] for x in check(p, P) if not x[1]]
        except Exception as e: bad = [f'could not be read: {type(e).__name__}: {e}']
        ok = (not bad) if must is None else any(b.startswith(must) for b in bad); good &= ok; rep['faults'][name] = [ok, must, bad]; print(f'  {"PASS" if ok else "FAIL"} {name}: ' + ('accepted, as it should be (inside 1 mm)' if not bad else 'caught by ' + '; '.join(bad[:4]) + (f' and {len(bad) - 4} more' if len(bad) > 4 else '')))
    (OUT / 'report.json').write_text(json.dumps(rep, indent=1)); print('\nALL PASS' if good else '\nFAILED'); sys.exit(0 if good else 1)


if __name__ == '__main__': main()
