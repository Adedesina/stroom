"""Independent check of the IFC files written by run.py. Uses no Stroom code: IfcOpenShell reads and builds the IFC geometry, and
what it should be is worked out here from the project file (JSON) alone. 1 mm is the pass mark for every length and position.

  ~/.venvs/stroom-ifc/bin/python tests/ifc/verify.py      # exit code 0 only if every file passes and every planted fault is caught"""
import copy, json, math, sys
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
    if m > 2 and np.linalg.norm(Q[0] - Q[m]) < 1e-6:      # a closed loop runs smoothly through the point where it was begun: the same equations all the way round
        A = np.zeros((m, m)); C = np.zeros((m, 2))
        for i in range(m): p = i - 1; n1 = (i + 1) % m; A[i, p] += h[i]; A[i, i] += 2 * (h[p] + h[i]); A[i, n1] += h[p]; C[i] = 3 * ((Q[i] - Q[p if i else m - 1]) * h[i] / h[p] + (Q[i + 1] - Q[i]) * h[p] / h[i])
        M = np.linalg.solve(A, C); M = np.vstack([M, M[0]])
    else: M = np.linalg.solve(A, B)
    P = []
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
    """only: the wall ids that were selected, or None for a whole level"""
    def __init__(s, path, only=None):
        j = json.loads(Path(path).read_text()); p, g = j['project'], j['graph']; s.all = g['walls']; i = p['levelOrder'].index(p['activeLevel']); L = [p['compartments'][k] for k in p['levelOrder']]; num = lambda x, k, d: x.get(k) or d; s.north = g.get('site', {}).get('north', 0)
        H, S = lambda x: num(x, 'height', 120), lambda x: num(x, 'slab', 12); s.elev = sum(H(x) for x in L[:i]) * INCH; s.slab = S(L[i]) * INCH; s.name = L[i].get('levelName') or f'Level {i + 1}'; s.clear = (H(L[i]) - S(L[min(i + 1, len(L) - 1)])) * INCH
        s.path = {k: wall_path(w) for k, w in s.all.items()}; s.line = {k: LineString(v[0]) for k, v in s.path.items()}; s.t = {k: num(w, 'thick', 4.5) * INCH for k, w in s.all.items()}
        s.strip = {k: s.line[k].buffer(s.t[k] / 2, cap_style='flat', join_style='round', quad_segs=64) for k in s.all}
        s.hidden = {k for k in s.all if any(i != k and (s.t[i], i) > (s.t[k], k) and s.strip[i].distance(s.strip[k].centroid) < s.t[i] and s.strip[k].within(s.strip[i].buffer(0.05)) for i in s.all)}      # a wall wholly inside another has no shape of its own
        s.part = only is not None; s.asked = {k for k in s.all if only is None or k in only}; s.top = {k: min(s.clear, num(w, 'height', 1e9) * INCH) for k, w in s.all.items()}; s.raw = g; s.take(s.asked - s.hidden)

    def take(s, ks):
        g = s.raw; num = lambda x, k, d: x.get(k) or d; s.walls = {k: s.all[k] for k in s.all if k in ks}
        s.curtain = {k for k, w in s.walls.items() if w.get('kind') in ('curtain', 'glass')}; s.guard = {k for k, w in s.walls.items() if w.get('kind') == 'guard'}
        s.doors = {k: o for k, o in g['doors'].items() if o['wall'] in s.walls}; s.wins = {k: o for k, o in g.get('wins', {}).items() if o['wall'] in s.walls}
        s.open = {k: ('door', o, 0.0, min(DOOR_HEAD, s.top[o['wall']])) for k, o in s.doors.items()} | {k: ('window', o, num(o, 'sill', 30) * INCH, min(num(o, 'head', 84) * INCH, s.top[o['wall']])) for k, o in s.wins.items()}

    def jambs(s, o):
        l = s.line[o['wall']]; a, b = (np.array(l.interpolate(q * CELL).coords[0]) for q in (o['s'], o['s'] + o['width'])); return a, b, (b - a) / np.linalg.norm(b - a)

    def corners(s):
        """the places where exactly two walls end together at an angle: the full corner both reach, square to their faces"""
        out = []
        for i, a in s.walls.items():
            for k, b in s.walls.items():
                if i >= k or 'off' in (a.get('join') or []) + (b.get('join') or []): continue
                for ea in (0, -1):
                    for eb in (0, -1):
                        p = s.path[i][0][ea]
                        if np.linalg.norm(p - s.path[k][0][eb]) > 1: continue
                        near = [q for q in s.all if s.line[q].distance(Point(p)) < s.t[q] / 2 + 1]
                        if np.linalg.norm(p - s.path[k][0][eb]) > 1 or set(near) != {i, k} or s.top[i] != s.top[k] or {i, k} <= s.curtain: continue
                        d = [(P[e] - P[e + 1 if e == 0 else e - 1]) for P, e in ((s.path[i][0], ea), (s.path[k][0], eb))]; d = [x / np.linalg.norm(x) for x in d]; turn = abs(d[0][0] * d[1][1] - d[0][1] * d[1][0])
                        reach = lambda q, v: LineString([p - v * 5, p + v * 4000]).buffer(s.t[q] / 2, cap_style='flat')
                        if turn > 0.3: out.append((i, k, reach(i, d[0]).intersection(reach(k, d[1]))))
        return out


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


def check(ifc, plan, curve_tol=TOL, slab_is_own=True, holes_at=None, said=None):
    """returns [(name, passed, what was measured)]"""
    R = []; ok = lambda n, good, got: R.append((n, bool(good), got)); mm = lambda n, d: ok(n, d <= TOL, f'off by {d:.3f} mm at most')
    f = ifcopenshell.open(str(ifc)); P = plan if isinstance(plan, Plan) else Plan(plan)
    lg = ifcopenshell.validate.json_logger(); ifcopenshell.validate.validate(f, lg, express_rules=True); bad = [' '.join(str(s.get('message', s)).split())[:200] for s in lg.statements]
    ok('schema and IFC4 rules', f.schema == 'IFC4' and not bad, f'{f.schema}, {len(bad)} faults' + (f': {bad[0]}' if bad else ''))
    ok('unit is the millimetre', abs(uu.calculate_unit_scale(f) - 0.001) < 1e-12, f'1 unit = {uu.calculate_unit_scale(f)} m')
    # every wall asked for is in the file, or lies wholly inside walls that are (of two walls in one place, either may be the one that shows)
    T = {w.Tag for c in ('IfcWall', 'IfcCurtainWall', 'IfcRailing') for w in f.by_type(c)}; gone = P.asked - T; cover = unary_union([P.strip[k].buffer(0.05) for k in T if k in P.strip]) if gone else None; lost = [k for k in gone if not P.strip[k].within(cover)]
    ok('every wall is there, by its Stroom id', T <= P.asked and not lost, f'{len(T)} walls' + (f', {len(gone) - len(lost)} more wholly inside others' if len(gone) > len(lost) else '') + (f', LOST {lost}' if lost else ''))
    if not R[-1][1]: return R      # walls are missing or unknown: nothing after this can be compared
    P = copy.copy(P); P.take(T)
    n = {c: len(f.by_type(c)) for c in ('IfcWall', 'IfcCurtainWall', 'IfcRailing', 'IfcDoor', 'IfcWindow', 'IfcOpeningElement', 'IfcSlab', 'IfcBuildingStorey')}; solid = set(P.walls) - P.curtain; inglass = {k for k, o in P.open.items() if o[1]['wall'] in P.curtain}
    want = dict(IfcWall=len(solid - P.guard), IfcCurtainWall=len(P.curtain), IfcRailing=len(P.guard), IfcDoor=len(P.doors), IfcWindow=len(P.wins), IfcSlab=0 if P.part else 1, IfcBuildingStorey=1); holes = [o for o in f.by_type('IfcOpeningElement') if o.HasFillings]; ok('counts', all(n[k] == v for k, v in want.items()) and len(holes) == len(P.open) - len(inglass), ' '.join(f'{k[3:]} {v}' for k, v in n.items()))
    tn = f.by_type('IfcGeometricRepresentationContext')[0].TrueNorth.DirectionRatios; ok('north', abs(math.degrees(math.atan2(-tn[0], tn[1])) % 360 - P.north) < 0.01, f'plan up faces {P.north}°'); ok('the file says it is not a whole building', 'Not the whole' in (f.by_type('IfcProject')[0].Description or ''), f.by_type('IfcProject')[0].Description)
    st = f.by_type('IfcBuildingStorey')[0]; z = up.get_local_placement(st.ObjectPlacement)[2, 3] * uu.calculate_unit_scale(f) * 1000; mm('level height (placement and value)', max(abs(z - P.elev), abs(st.Elevation * uu.calculate_unit_scale(f) * 1000 - P.elev))); ok('level name', st.Name == P.name, st.Name)
    tops = [*f.by_type('IfcWall'), *f.by_type('IfcCurtainWall'), *f.by_type('IfcRailing')] + [d for d in f.by_type('IfcDoor') + f.by_type('IfcWindow') if d.Tag not in inglass] + list(f.by_type('IfcSlab')); ok('everything is on that level', all(ue.get_container(e) == st for e in tops), f'{len(tops)} elements')

    walls = {e.Tag: e for e in f.by_type('IfcWall') + f.by_type('IfcRailing')}; gross, net = shapes(f, walls.values(), False), shapes(f, walls.values()); foot = {k: flat(v) for k, v in gross.items()}; free = {k for k in solid if P.walls[k].get('via')}
    touch = {k: [i for i in P.all if i != k and P.strip[i].distance(P.strip[k]) < 1] for k in P.all}; others = lambda k: unary_union([P.strip[i].buffer(TOL) for i in touch[k]])
    def joint(k):
        z = []
        for q in (P.path[k][0][0], P.path[k][0][-1]):
            m = [P.t[i] for i in touch[k] if P.line[i].distance(Point(q)) < P.t[i] / 2 + 1]
            if m: z.append(Point(q).buffer(P.t[k] / 2 * 1.4143 + max(m) / 1.4))
        return unary_union(z or [Polygon()])
    for nm, ks in (('walls', solid - free), ('free curves', free)):
        if not ks: continue
        a, b = max((left_over(P.strip[k].difference(others(k)).difference(joint(k)), foot[k]), k) for k in ks), max((left_over(foot[k], unary_union([P.strip[k], joint(k)])), k) for k in ks)
        lim = TOL if nm == 'walls' else curve_tol; ok(f'{nm} fill their drawn line and thickness', a[0] <= lim, f'off by {a[0]:.3f} mm at most, {a[1]}'); ok(f'{nm} go nowhere else (corners aside)', b[0] <= lim, f'off by {b[0]:.3f} mm at most, {b[1]}')
        if nm == 'free curves' and said is not None: ok('free curves are no further off than the window said', max(a[0], b[0]) <= said + 0.05, f'{max(a[0], b[0]):.2f} mm, window said {said}')
    if solid:      # walk every wall from end to end: some wall in the file must be there all the way (glass too, where a wall runs into it). A wall drawn inside another one is walked as well
        allof = unary_union(list(foot.values()) + [P.strip[i] for i in P.all if i in P.curtain or i not in P.asked]).buffer(0.02); g = max((P.line[k].difference(allof).length, k) for k in P.asked - P.curtain); ok('no gap anywhere along a wall, joints included', g[0] <= curve_tol, f'{g[0]:.3f} mm open at most, {g[1]}')
    if solid: mm('wall foot and top', max(max(abs(v[:, 2].min() - P.elev), abs(v[:, 2].max() - P.elev - P.top[k])) for k, (v, _) in gross.items()))
    ring = P.corners()
    if ring:
        every = unary_union(list(foot.values()) + [flat(m) for c in f.by_type('IfcCurtainWall') for m in shapes(f, c.IsDecomposedBy[0].RelatedObjects).values()]); every = every.buffer(0.02); w_ = max((left_over(J, every), i, k) for i, k, J in ring); ok('corners are closed right out to the point', w_[0] <= TOL, f'{len(ring)} corners, off by {w_[0]:.3f} mm at most ({w_[1]}, {w_[2]})')
    ax = []
    for k, e in walls.items():
        if not e.is_a('IfcWall'): continue
        c = [r for r in e.Representation.Representations if r.RepresentationIdentifier == 'Axis'][0].Items[0]; M = up.get_local_placement(e.ObjectPlacement); ends = [np.array([*p.Coordinates, 0, 1]) for p in (c.Points[0], c.Points[-1])] if c.is_a('IfcPolyline') else []
        ax += [np.linalg.norm((M @ a)[:2] - b) for a, b in zip(ends, (P.path[k][0][0], P.path[k][0][-1]))]
    if ax: mm('wall axis ends', max(ax))
    lay = {k: ue.get_material(e) for k, e in walls.items() if e.is_a('IfcWall')}; mm('wall layer thickness', max([0] + [abs(sum(x.LayerThickness for x in m.ForLayerSet.MaterialLayers) - P.t[k]) for k, m in lay.items()]))

    # doors and windows
    for k, (kind, o, z0, z1) in P.open.items():
        e = next((x for x in f.by_type('IfcDoor') + f.by_type('IfcWindow') if x.Tag == k), None); a, b, u = P.jambs(o); wid = np.linalg.norm(b - a)
        if not e: ok(f'{kind} {k} is there', False, 'missing'); continue
        if k in inglass:
            own = e.Decomposes[0].RelatingObject if e.Decomposes else None; ok(f'{kind} is part of its glass wall', own and own.Tag == o['wall'] and not e.FillsVoids, f'in {own.Tag if own else "nothing"}')
        op = e.FillsVoids[0].RelatingOpeningElement if e.FillsVoids else None; host = op.VoidsElements[0].RelatingBuildingElement if op and op.VoidsElements else None
        if k not in inglass: ok(f'{kind} sits in its wall', host and host.Tag == o['wall'] and e.is_a() == ('IfcDoor' if kind == 'door' else 'IfcWindow'), f'host {host.Tag if host else "none"}')
        V = shapes(f, [e])[k][0]; al = (V[:, :2] - a) @ u; mm(f'{kind} position, width, sill and head', max(abs(al.min()), abs(al.max() - wid), abs(V[:, 2].min() - P.elev - z0), abs(V[:, 2].max() - P.elev - z1), abs(e.OverallWidth - wid), abs(e.OverallHeight - (z1 - z0))))
        if op:
            O = shapes(f, [op])[op.Tag][0]; al = (O[:, :2] - a) @ u; across = (O[:, :2] - a) @ np.array([-u[1], u[0]]); mm(f'{kind} hole position and size', max(abs(al.min()), abs(al.max() - wid), abs(O[:, 2].min() - P.elev - z0), abs(O[:, 2].max() - P.elev - z1), max(0, P.t[o['wall']] / 2 - across.max(), P.t[o['wall']] / 2 + across.min())))
            cut = volume(gross[o['wall']]) - volume(net[o['wall']]) if o['wall'] in net else 0; exp = sum(q['width'] * CELL * (h1 - h0) * P.t[q['wall']] for _, q, h0, h1 in P.open.values() if q['wall'] == o['wall']); ok(f'{kind} hole is really cut', abs(cut - exp) / (wid * (z1 - z0)) < TOL, f'{cut / 1e9:.5f} m3 cut, {exp / 1e9:.5f} expected, all holes of {o["wall"]}')
        if kind == 'door':      # how it opens, read the IFC way: it swings towards +y of its own frame, hinge on its left or right
            M = up.get_local_placement(e.ObjectPlacement); page_left = np.array([u[1], -u[0]]); hinge = b if o.get('hinge') else a; opens = page_left * (1 if o['swing'] >= 0 else -1)
            x, y = M[:2, 0], M[:2, 1]; at_left = np.linalg.norm(M[:2, 3] - hinge) < TOL; ok('door swing side', y @ opens > 0.999, f'opens to ({y[0]:+.0f},{y[1]:+.0f})'); pair = o['width'] * 6 > 48; ok('door hinge side', e.OperationType == ('DOUBLE_DOOR_SINGLE_SWING' if pair else 'SINGLE_SWING_LEFT' if at_left else 'SINGLE_SWING_RIGHT') and (pair or at_left or np.linalg.norm(M[:2, 3] + x * wid - hinge) < TOL), e.OperationType)

    # the curtain wall: an assembly; its glass follows the true line, its parts leave no gap
    for k in sorted(P.curtain, key=lambda q: P.path[q][1] is None):
        e = next((x for x in f.by_type('IfcCurtainWall') if x.Tag == k), None); tag = 'curved curtain wall' if P.path[k][1] else 'curtain wall'
        if not e: ok(f'{tag} {k}', False, 'missing'); continue
        parts = e.IsDecomposedBy[0].RelatedObjects if e.IsDecomposedBy else []; S = shapes(f, parts); glass = {p.Tag: S[p.Tag] for p in parts if ':glass:' in p.Tag}; flatp = (P.walls[k].get('glass') or {}).get('glaze') == 'flat'; L = P.line[k].length
        mm(f'{tag} {k} stays in its depth', max(left_over(flat(m), P.strip[k].buffer(0 if P.path[k][1] else 1.25 * INCH, cap_style='square')) if i in glass and not flatp else 0 if i in glass else max(0, max(P.line[k].distance(Point(v[:2])) for v in m[0]) - math.hypot(P.t[k] / 2, 1.25 * INCH)) for i, m in S.items() if ':corner:' not in i and i not in P.open))
        run = unary_union([flat(m) for m in S.values()] + list(foot.values()) + [P.strip[i] for i in P.all if i not in P.walls] + [flat(m) for c in f.by_type('IfcCurtainWall') if c.Tag != k and c.IsDecomposedBy for m in shapes(f, c.IsDecomposedBy[0].RelatedObjects).values()])
        # a post belongs where another wall meets the glass: at an end, or where a partition runs into it half way
        runs = [LineString([p0 - v * P.t[k], p0]).buffer(P.t[i] / 2 + 0.05, cap_style='flat') for i in touch[k] for e0, e1 in ((0, 1), (-1, -2)) for p0 in [P.path[i][0][e0]] for v in [(P.path[i][0][e1] - p0) / np.linalg.norm(P.path[i][0][e1] - p0)] if P.line[k].distance(Point(p0)) < P.t[k] + 1]
        meet = unary_union([joint(k)] + [P.strip[k].buffer(0.05).intersection(x.union(P.strip[i])) for i in touch[k] for x in runs])
        mm(f'{tag} {k} corner posts stay in the corner', max((left_over(flat(m), meet) for i, m in S.items() if ':corner:' in i), default=0))
        mm(f'{tag} {k} leaves no gap to its neighbours', max(run.distance(P.line[k].interpolate(q)) for q in np.linspace(0, L, 4000)))
        gl = P.walls[k].get('glass') or {}; cols = max(1, round(L / max(12, gl.get('div') or 60) / INCH)) if P.path[k][1] else None      # (a straight one may stop at a wall, so its run is not known from its line alone)
        hi = 1 + len([q for q in (gl.get('transoms') or [84]) if q * INCH < P.top[k]]) if P.walls[k].get('kind') == 'curtain' else 1
        if cols and not any(o['wall'] == k for o in P.doors.values()) and P.walls[k].get('kind') == 'curtain' and len(touch[k]) <= 2: ok(f'{tag} {k} panes', len(glass) == cols * hi, f'{cols} wide, {hi} high')
        z = np.concatenate([m[0][:, 2] for m in S.values()]); mm(f'{tag} {k} foot and top', max(abs(z.min() - P.elev), abs(z.max() - P.elev - P.top[k])))
        if P.path[k][1] and not flatp:
            ctr, r, sw = P.path[k][1]; th = min(P.t[k] * 0.3, 1.5 * INCH); edges = [(m[0][t[i]][:2], m[0][t[i - 1]][:2]) for m in glass.values() for t in m[1] for i in range(3)]; d = []
            for p, q in edges:      # along the faces, not only at the corners: a straight pane has its corners on the curve too
                if np.linalg.norm(p - q) < 1e-6: d.append(abs(np.hypot(*(p - ctr)) - r) - th / 2); continue
                e1, e2 = (np.hypot(*(x - ctr)) - r for x in (p, q))
                if e1 * e2 > 0: d.append(abs(np.hypot(*((p + q) / 2 - ctr)) - r) - th / 2)      # an edge on one face
            mm('curved glass: both faces on the true radius (built shape)', max(map(abs, d)))
            c = []; [c.extend(s.ParentCurve for s in i.SweptArea.OuterCurve.Segments if s.ParentCurve.is_a('IfcTrimmedCurve')) for p in parts if ':glass:' in p.Tag for i in p.Representation.Representations[0].Items if i.SweptArea.OuterCurve.is_a('IfcCompositeCurve')]
            got = sorted({round(x.BasisCurve.Radius, 3) for x in c}); ok('curved glass: stored as true arcs', len(c) == 2 * len(glass) and all(min(abs(g - r - th / 2), abs(g - r + th / 2)) <= TOL for g in got), f'{len(c)} arcs, radii {got}, line radius {r:.3f}')
            M = up.get_local_placement(next(p for p in parts if ':glass:' in p.Tag).ObjectPlacement); cs = [np.linalg.norm((M @ np.array([*x.BasisCurve.Position.Location.Coordinates, 0, 1]))[:2] - ctr) for x in c]; mm('curved glass: centre of the arc', max(cs, default=9e9))
            q = ue.get_psets(e); mm('curve listed with the wall', max(abs(q['Stroom_Source']['PathRadius'] - r), abs(q['Stroom_Source']['SweepDegrees'] - sw)))

    # the slab: what it should be comes from this level's own walls, so a level that stands on a bigger one is only checked to cover them
    if not P.part:
        s = f.by_type('IfcSlab')[0]; m = shapes(f, [s])['slab']; mm('slab top at the level, and its thickness', max(abs(m[0][:, 2].max() - P.elev), abs(m[0][:, 2].min() - P.elev + P.slab)))
        got = flat(m); whole = unary_union([Polygon(g.exterior) for g in getattr(got, 'geoms', [got])]); u = unary_union([x.buffer(TOL / 4) for x in P.strip.values()]); fill = unary_union([Polygon(g.exterior) for g in getattr(u, 'geoms', [u])]); corner = unary_union([joint(k) for k in P.walls])
        a, b = left_over(fill.difference(corner), whole), left_over(whole.difference(corner), fill); ok('slab reaches every outer wall face (corners aside)', a <= curve_tol, f'off by {a:.3f} mm at most')
        if slab_is_own: ok('slab goes no further', b <= curve_tol, f'off by {b:.3f} mm at most')
        cs = [c for i in s.Representation.Representations[0].Items for c in [i.SweptArea.OuterCurve, *getattr(i.SweptArea, 'InnerCurves', [])]]; arcs = [g.ParentCurve.BasisCurve.Radius for c in cs if c.is_a('IfcCompositeCurve') for g in c.Segments if g.ParentCurve.is_a('IfcTrimmedCurve')]
        edge = unary_union([g.exterior for g in getattr(whole, 'geoms', [whole])]); r = [k for k, v in P.path.items() if k in P.walls and v[1] and edge.buffer(1).intersection(P.strip[k].exterior).length > P.line[k].length * 0.8]
        if r and slab_is_own: ok('curved slab edges are true arcs', all(any(min(abs(x - P.path[k][1][1] - P.t[k] / 2), abs(x - P.path[k][1][1] + P.t[k] / 2)) <= TOL for x in arcs) for k in r), f'radii {sorted({round(x, 2) for x in arcs})}')
        if holes_at is not None: ok('slab openings', sum(len(g.interiors) for g in getattr(got, 'geoms', [got])) == holes_at, f'{holes_at} expected')
    # dimensions listed with each element, against the plan
    D = []
    for e in tops:
        q = {a: b for n, x in ue.get_psets(e, qtos_only=True).items() for a, b in x.items() if a != 'id'}; k = e.Tag
        if k in P.walls: D += [abs(q['Length'] - P.line[k].length) if k not in free else max(0, abs(q['Length'] - P.line[k].length) - curve_tol)] + ([abs(q['Width'] - P.t[k]), abs(q['Height'] - P.top[k])] if k not in P.guard else [])
        elif k in P.open: _, o, z0, z1 = P.open[k]; a, b, _ = P.jambs(o); D += [abs(q['Width'] - np.linalg.norm(b - a)), abs(q['Height'] - z1 + z0)]
        else: D += [abs(q['Depth'] - P.slab), abs(q['NetArea'] - got.area / 1e6) * 10]
    mm('listed dimensions', max(D)); return R


def ids(ifc): f = ifcopenshell.open(str(ifc)); g = [r.GlobalId for r in f.by_type('IfcRoot')]; assert len(g) == len(set(g)), 'an id is used twice'; return {(e.is_a(), e.Tag): e.GlobalId for e in f.by_type('IfcElement')}, set(g)


def faults():
    """(name, file, the check that must catch it). Each is the room's good file with one thing made wrong"""
    src = OUT / 'suite.ifc'; op = lambda: ifcopenshell.open(str(src)); out = []
    def put(name, f, must): p = OUT / f'fault-{name}.ifc'; f.write(str(p)); out.append((name, p, must))
    f = op()      # mirrored: every point and direction flipped across the page
    for p in f.by_type('IfcCartesianPoint'): p.Coordinates = (p.Coordinates[0], -p.Coordinates[1], *p.Coordinates[2:])
    for p in f.by_type('IfcDirection'): p.DirectionRatios = (p.DirectionRatios[0], -p.DirectionRatios[1], *p.DirectionRatios[2:])
    put('mirrored', f, 'wall axis ends')
    f = op(); [setattr(u, 'Prefix', None) for u in f.by_type('IfcSIUnit') if u.UnitType == 'LENGTHUNIT']; put('metres-for-millimetres', f, 'unit is the millimetre')
    f = op(); f.remove(f.by_type('IfcDoor')[0].FillsVoids[0].RelatingOpeningElement.VoidsElements[0]); put('door-without-a-wall', f, 'door sits in its wall')
    f = op(); w = f.by_type('IfcDoor')[0].FillsVoids[0].RelatingOpeningElement.VoidsElements[0]; w.RelatingBuildingElement = next(x for x in f.by_type('IfcWall') if x.Tag == 'wnxkx4b'); put('door-in-the-wrong-wall', f, 'door sits in its wall')
    for far, must in ((1.5, 'door position'), (0.5, None)):
        f = op(); c = f.by_type('IfcDoor')[0].ObjectPlacement.RelativePlacement; x = c.RefDirection.DirectionRatios; q = c.Location.Coordinates; c.Location = f.createIfcCartesianPoint((q[0] + x[0] * far, q[1] + x[1] * far, q[2])); put(f'door-moved-{far}mm', f, must)
    f = op(); e = f.by_type('IfcDoor')[0]; e.OperationType = 'SINGLE_SWING_RIGHT' if e.OperationType == 'SINGLE_SWING_LEFT' else 'SINGLE_SWING_LEFT'; put('door-hinge-swapped', f, 'door hinge side')
    f = op(); q = f.by_type('IfcBuildingStorey')[0].ObjectPlacement.RelativePlacement.Location; q.Coordinates = (*q.Coordinates[:2], q.Coordinates[2] + 2); put('level-2mm-high', f, 'level height')
    f = op()      # the curved glass as a straight chord: what an export without true arcs would give
    for p in f.by_type('IfcPlate'):
        for i in p.Representation.Representations[0].Items:
            c = i.SweptArea.OuterCurve
            if c.is_a('IfcCompositeCurve'): pts = [s.ParentCurve for s in c.Segments if s.ParentCurve.is_a('IfcPolyline')]; i.SweptArea.OuterCurve = f.createIfcPolyline([pts[0].Points[0], pts[0].Points[1], pts[1].Points[0], pts[1].Points[1], pts[0].Points[0]])
    put('straight-glass-for-curved', f, 'curved glass: both faces')
    f = op(); [setattr(c, 'Radius', c.Radius + 1.5) for c in f.by_type('IfcCircle')]; put('radius-1.5mm-off', f, 'curved glass: both faces')
    f = op(); q = next(x for x in f.by_type('IfcWall') if x.Tag == 'wqfu3gl').ObjectPlacement.RelativePlacement.Location; q.Coordinates = (q.Coordinates[0] + 1.5, *q.Coordinates[1:]); put('wall-moved-1.5mm', f, 'walls fill')
    f = op(); s = f.by_type('IfcSlab')[0].Representation.Representations[0].Items[0]; s.Depth = s.Depth + 2; put('slab-2mm-thick', f, 'slab top')
    f = op(); a, b = f.by_type('IfcWall')[:2]; b.GlobalId = a.GlobalId; put('id-used-twice', f, 'schema')
    f = op(); e = next(x for x in f.by_type('IfcMember') if ':corner:' in x.Tag); r = e.Decomposes[0]; r.RelatedObjects = [x for x in r.RelatedObjects if x != e]; f.remove(e); put('corner-post-missing', f, 'corners are closed')
    f = op(); f.remove(next(x for x in f.by_type('IfcWall') if x.Tag == 'w65jkjp')); put('wall-silently-missing', f, 'every wall is there')
    return out


def main():
    sys.stdout.reconfigure(line_buffering=True); run = json.loads((OUT / 'run.json').read_text()); rep = {'run': run, 'files': {}, 'ids': {}, 'faults': {}, 'hotel': {}}; good = True
    def report(n, plan, show=False, **kw):
        r = check(OUT / f'{n}.ifc', plan, **kw); bad = [x for x in r if not x[1]]; print(f'{"PASS" if not bad else "FAIL"} {n}.ifc  {len(r) - len(bad)}/{len(r)}')
        for x in (r if show else bad): print(f'    {"ok " if x[1] else "BAD"} {x[0]}: {x[2]}')
        return r, not bad
    said = lambda n: next((float(x.split('up to ')[1].split(' mm')[0]) for x in run['log'][n]['preview']['mid'] if 'free curve' in x), None)
    for n, j in (('suite', 'suite'), ('suite-reopened', 'suite'), ('suite-edited', 'suite-edited'), ('suite-edited-reopened', 'suite-edited'), ('suite-part', 'suite-edited'), ('studio', 'studio'), ('studio-edited', 'studio-edited'), ('studio-edited-reopened', 'studio-edited'), ('studio-undone', 'studio')):
        only = set(run['log'][n]['selected']) if n.endswith('part') else None; rep['files'][n], ok = report(n, Plan(OUT / f'{j}.json', only), n in ('suite', 'studio', 'suite-part')); good &= ok
    print('\nWhat the window promised is what the file holds')
    num = lambda rows, word: sum(int(x.split()[0]) for x in rows if word in x.split(':')[0])
    for n in [*rep['files'], *[q for q in run['log'] if q.startswith('tower') and 'file' in run['log'][q]]]:
        f = ifcopenshell.open(str(OUT / f'{n}.ifc')); g = run['log'][n]['preview']['go']; pairs = [(num(g, 'solid wall'), len(f.by_type('IfcWall'))), (num(g, 'curtain wall') + num(g, 'glass wall'), len(f.by_type('IfcCurtainWall'))), (num(g, 'guard'), len(f.by_type('IfcRailing'))), (num(g, 'door'), len(f.by_type('IfcDoor'))), (num(g, 'window'), len(f.by_type('IfcWindow'))), (num(g, 'slab'), len(f.by_type('IfcSlab')))]
        ok = all(a == b for a, b in pairs); good &= ok; print(f'  {"PASS" if ok else "FAIL"} {n}: ' + ', '.join(f'{a}={b}' for a, b in pairs))
    print('\nIDs')
    def idcheck(t, ok, got): nonlocal good; good &= bool(ok); rep['ids'][t] = [bool(ok), got]; print(f'  {"PASS" if ok else "FAIL"} {t}: {got}')
    body = lambda q: [l for l in (OUT / f'{q}.ifc').read_text().splitlines() if not l.startswith('FILE_NAME')]
    for m in ('suite', 'studio'):
        A, ga = ids(OUT / f'{m}.ifc')
        if m == 'suite': idcheck('room exported twice: same file', body('suite') == body('suite-again'), f'{len(ga)} ids, equal apart from the time stamp'); idcheck('room saved, reopened in a fresh browser', body('suite') == body('suite-reopened'), 'same file again')
        B, gb = ids(OUT / f'{m}-edited.ifc'); idcheck(f'{m} after an edit', B == A and ga == gb, f'{len(ga & gb)} of {len(ga)} kept, {len(gb - ga)} new'); idcheck(f'{m} edited, saved, reopened', body(f'{m}-edited') == body(f'{m}-edited-reopened'), 'same file again')
    idcheck('studio after undo', body('studio') == body('studio-undone'), 'same file as before the edit')
    A, ga = ids(OUT / 'suite-edited.ifc'); B, gb = ids(OUT / 'suite-part.ifc'); idcheck('selected walls carry the same ids as in the whole level', all(A.get(k) == v for k, v in B.items() if ':mullion:' not in k[1] or k in A), f'{len(B)} elements, {len([k for k in B if k not in A])} only here'); S, gs = ids(OUT / 'studio.ifc'); idcheck('the two drawings share no id', not (ga & gs), f'{len(ga)} and {len(gs)} ids')
    print('\nPlanted faults (each must be caught by the named check)'); P = Plan(OUT / 'suite.json')
    for name, p, must in faults():
        try: bad = [x[0] for x in check(p, P) if not x[1]]
        except Exception as e: bad = [f'could not be read: {type(e).__name__}: {e}']
        ok = (not bad) if must is None else any(b.startswith(must) for b in bad); good &= ok; rep['faults'][name] = [ok, must, bad]; print(f'  {"PASS" if ok else "FAIL"} {name}: ' + ('accepted, as it should be (inside 1 mm)' if not bad else 'caught by ' + '; '.join(bad[:3]) + (f' and {len(bad) - 3} more' if len(bad) > 3 else '')))
    print('\nALL PASS' if good else '\nFAILED'); print('\nEvery level of the hotel (a limit test: failures here are limits to report, they do not change the result above)')
    if '--quick' not in sys.argv:
        for n in range(1, 14):
            if f'tower-L{n}' not in run['log'] or 'file' not in run['log'][f'tower-L{n}']: print('  no file', n, run['log'].get(f'tower-L{n}')); continue
            try: rep['hotel'][n], _ = report(f'tower-L{n}', Plan(OUT / f'tower-L{n}.json'), slab_is_own=False, said=said(f'tower-L{n}'))
            except Exception as e: rep['hotel'][n] = [['checker', False, f'{type(e).__name__}: {e}']]; print(f'  CHECKER ERROR L{n}: {type(e).__name__}: {e}')
    (OUT / 'report.json').write_text(json.dumps(rep, indent=1)); sys.exit(0 if good else 1)


if __name__ == '__main__': main()
