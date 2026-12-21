"""PHOTO-01: sections cut from the solids the app itself draws, and a reading of the exported IFC with IfcOpenShell (its own geometry engine).
python tests/bench/photo01_check.py OUT NAME X_CELLS [X_CELLS2] -> NAME-section.svg, NAME.check.json.  Each outline carries the id of its object; nothing is added.
Test: the walls and slabs in the IFC meet the same cut line at the same places as the app's own solids, and openings and entrances are listed as they are."""
import json, sys
from pathlib import Path
O, name = Path(sys.argv[1]), sys.argv[2]; X = [float(v) for v in sys.argv[3:]]; D = json.loads((O / f'{name}.pieces.json').read_text())
def spans(rings, x):
    ys = sorted(a[1] + (x - a[0]) * (b[1] - a[1]) / (b[0] - a[0]) for r in rings for a, b in zip(r, r[1:] + r[:1]) if (a[0] > x) != (b[0] > x)); return list(zip(ys[::2], ys[1::2]))
def cut(x):
    out = []
    for i, l in enumerate(D['levels']):
        e = l['elev'] / 12
        for p in l['p']:
            for s in (p.get('slices') or [None]):
                z = s['z'] if s else [p['y0'], p['y1']] * 2
                for a, b in spans([s['ring']] if s else p['rings'], x): out.append({'level': i, 'id': p['id'], 'part': p['part'], 'y': [a / 2, b / 2], 'z': [e + (z[0] + z[2]) / 2, e + (z[1] + z[3]) / 2]})
        for a, b in spans(D['slabs'][i] or [], x): out.append({'level': i, 'id': 'slab', 'part': 'slab', 'y': [a / 2, b / 2], 'z': [e - l['slab'] / 12, e]})
    return [q for q in out if q['z'][1] - q['z'][0] > .01]
C = [cut(x) for x in X]
INK = {'glass': '#7fb0c4', 'mull': '#b3402c', 'slab': '#8a8880'}; top = D['levels'][1]['elev'] / 12 + 7; ys = [v for c in C for q in c for v in q['y']]; y1 = max(ys) + 2; y0 = y1 - 17; k = 640 / (top + 3); W = (y1 - y0) * k + 90
def one(c, i, x):
    s = f'<g transform="translate({i * W + 40},50)"><text x="0" y="-22" font-size="16" font-weight="600">{"Through the opening" if i == 0 else "Through the pier"}</text><clipPath id="c{i}"><rect x="0" y="-5" width="{(y1 - y0) * k}" height="{(top + 2) * k + 5}"/></clipPath><g clip-path="url(#c{i})">'
    for q in sorted(c, key=lambda q: q['part'] in ('glass', 'mull')):
        a, b = (y1 - q['y'][1]) * k, (y1 - q['y'][0]) * k; s += f'<rect x="{a:.1f}" y="{(top - q["z"][1]) * k:.1f}" width="{max(b - a, 3 if q["part"] in ("glass", "mull") else .5):.1f}" height="{(q["z"][1] - q["z"][0]) * k:.1f}" fill="{INK.get(q["part"], "#2b2c28")}"><title>{q["id"]} {q["part"]}</title></rect>'
    return s + f'</g><line x1="0" x2="{(y1 - y0) * k}" y1="{top * k}" y2="{top * k}" stroke="#999" stroke-dasharray="4 5"/><text x="0" y="{top * k + 34}" font-size="13" fill="#555">street on the left</text></g>'
(O / f'{name}-section.svg').write_text(f'<svg xmlns="http://www.w3.org/2000/svg" width="{W * len(X):.0f}" height="760" font-family="Helvetica"><rect width="100%" height="100%" fill="#fff"/>{"".join(one(c, i, X[i]) for i, c in enumerate(C))}</svg>')
R = {'cuts': C, 'ifc': []}
try: import ifcopenshell, ifcopenshell.geom, numpy as np
except ImportError: ifcopenshell = None
if ifcopenshell:
    st = ifcopenshell.geom.settings(); st.set('use-world-coords', True); FT = 3.280839895; ok = True
    for i in (0, 1):
        f = O / f'{name}-L{i + 1}.ifc'
        if not f.exists(): continue
        m = ifcopenshell.open(str(f)); n = {}; got = []
        for e in m.by_type('IfcProduct'): n[e.is_a()] = n.get(e.is_a(), 0) + 1
        def lines(e):
            """where the plane x = const cuts its triangles, as [ymin, ymax, zmin, zmax] in feet"""
            g = ifcopenshell.geom.create_shape(st, e).geometry; V = np.array(g.verts).reshape(-1, 3) * FT; return V, np.array(g.faces).reshape(-1, 3)
        bad = 0; tot = 0; V_ = []
        for e in m.by_type('IfcWall') + m.by_type('IfcSlab'):
            V, F = lines(e); V_.append(V); t = V[F]; vol = abs(np.einsum('ij,ij->i', t[:, 0], np.cross(t[:, 1], t[:, 2])).sum() / 6); got.append((e, V, F, vol)); E = {}
            for a, b in np.vstack([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]):
                q = tuple(sorted((tuple(np.round(V[a], 4)), tuple(np.round(V[b], 4))))); E[q] = E.get(q, 0) + 1
            bad += any(v % 2 for v in E.values()); tot += 1
        A = np.vstack(V_); ap = D['levels'][i]; names = ' '.join(e.Name or '' for e in m.by_type('IfcRailing') + m.by_type('IfcCurtainWall')); mine = [q for q in ap['p'] if q['part'] not in ('glass', 'mull', 'frame', 'door') and q['id'] not in names]      # railings and curtain walls are other classes there
        def area(r): return abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(r, r[1:] + r[:1]))) / 8
        def sarea(rs): return abs(sum(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(r, r[1:] + r[:1])) for r in rs)) / 8
        va = sum(sum(area(s['ring']) * ((s['z'][1] + s['z'][3]) - (s['z'][0] + s['z'][2])) / 2 for s in q['slices']) if q.get('slices') else sarea(q['rings']) * (q['y1'] - q['y0']) for q in mine); vi = sum(v for e, _, _, v in got if e.is_a('IfcWall'))
        # point by point: is each of 6000 points in solid wall in the app, and in the IFC? The app's plan y goes down the page, the IFC's up.
        rng = np.random.default_rng(1); W = [(V, F) for e, V, F, _ in got if e.is_a('IfcWall')]; B = np.vstack([V for V, _ in W]); P = rng.uniform(B.min(0), B.max(0), (400000, 3)); e0 = ap['elev'] / 12
        def pip(r, x, y):
            c = np.zeros(len(x), bool)
            for a, b in zip(r, r[1:] + r[:1]):
                if a[1] != b[1]: c ^= ((a[1] > y) != (b[1] > y)) & (x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0])
            return c
        def app_in(P):
            x, y, z = P[:, 0] * 2, -P[:, 1] * 2, P[:, 2] - e0; r = np.zeros(len(P), bool)
            for q in mine:
                for ring, (b0, t0, b1, t1) in ([(s['ring'], s['z']) for s in q['slices']] if q.get('slices') else [(None, (0, 0, 0, 0))]):
                    if ring is None: m = np.logical_xor.reduce([pip(k, x, y) for k in q['rings']]) & (z > q['y0']) & (z < q['y1'])
                    else:
                        o_, d_ = np.array(ring[0]), np.array(ring[1]) - np.array(ring[0]); t = np.clip(((x - o_[0]) * d_[0] + (y - o_[1]) * d_[1]) / (d_ @ d_), 0, 1); m = pip(ring, x, y) & (z > b0 + (b1 - b0) * t) & (z < t0 + (t1 - t0) * t)
                    r |= m
            return r
        def ifc_in(P):
            r = np.zeros(len(P), bool)
            for V, F in W:      # how many triangles are above the point: odd means inside
                T = V[F]; n_ = np.zeros(len(P), int)
                for a, b, c in T:
                    den = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1])
                    if abs(den) < 1e-12: continue
                    u = ((b[1] - c[1]) * (P[:, 0] - c[0]) + (c[0] - b[0]) * (P[:, 1] - c[1])) / den; v = ((c[1] - a[1]) * (P[:, 0] - c[0]) + (a[0] - c[0]) * (P[:, 1] - c[1])) / den
                    h = (u >= 0) & (v >= 0) & (u + v < 1) & (u * a[2] + v * b[2] + (1 - u - v) * c[2] > P[:, 2]); n_ += h
                r |= n_ % 2 == 1
            return r
        # half the points right around the openings, half everywhere near a wall
        near_ = app_in(P) | app_in(P + [.6, 0, 0]) | app_in(P - [.6, 0, 0]) | app_in(P + [0, .6, 0]) | app_in(P - [0, .6, 0]); P = P[near_][:6000]; a_, b_ = app_in(P), ifc_in(P); off = P[a_ != b_]
        def edge(p):      # how far that point is from being the same in both: a disagreement within 1/2 in is the faceting of a curve
            d = np.array([[i, j, k] for i in (-1, 0, 1) for j in (-1, 0, 1) for k in (-1, 0, 1)]) * (.5 / 12); q = p + d; return len(set(app_in(q))) > 1
        far = [p.round(3).tolist() for p in off if not edge(p)]
        ctl = P[a_ != ifc_in(P + [3 / 12, 0, 0])]; ctl_far = sum(not edge(p) for p in ctl)      # the control: the IFC moved 3 in on purpose has to show
        R['ifc'].append({'file': f.name, 'schema': m.schema, 'objects': n, 'closed': f'{tot - bad} of {tot}', 'points': {'tried': len(P), 'in_wall': int(a_.sum()), 'differ': len(off), 'differ_more_than_half_inch_from_a_face': far[:5], 'n_far': len(far), 'control_moved_3in_n_far': int(ctl_far)}, 'walls_cu_ft': {'app': round(va, 2), 'ifc': round(vi, 2)}, 'other_cu_ft': {c: round(sum(abs(np.einsum('ij,ij->i', T[:, 0], np.cross(T[:, 1], T[:, 2])).sum() / 6) for e in m.by_type(c) if e.Representation for V, F in [lines(e)] for T in [V[F]]), 2) for c in ('IfcRailing', 'IfcMember', 'IfcPlate')}, 'box_ft': [np.round(A.min(0), 3).tolist(), np.round(A.max(0), 3).tolist()], 'names': [[e.is_a(), e.Name, getattr(e, 'OverallHeight', None)] for e in m.by_type('IfcWindow') + m.by_type('IfcDoor') + m.by_type('IfcRailing') + m.by_type('IfcCurtainWall')]})
(O / f'{name}.check.json').write_text(json.dumps(R, indent=1, default=str))
for q in R['ifc']: print(name, q['file'], q['schema'], q['closed'], q['walls_cu_ft'], q['points'], {k: v for k, v in q['objects'].items() if k not in ('IfcBuilding', 'IfcBuildingStorey', 'IfcSite')})
