"""Arched openings in an IFC file, measured without any Stroom code: IfcOpenShell cuts the walls, and what each hole should be is worked
out here from the project file alone. Every opening with a shaped top must be there, as wide, as high and as round as drawn (1 mm).

  ~/.venvs/stroom-ifc/bin/python tests/ifc/arches.py file.ifc file.json
  ~/.venvs/stroom-ifc/bin/python tests/ifc/arches.py upper.ifc upper.json lower.json      (openings that come up from the level below)"""
import json, math, sys
import numpy as np, ifcopenshell, ifcopenshell.geom, ifcopenshell.validate
sys.path.insert(0, __file__.rsplit('/', 1)[0]); import verify as v

def rays(m, o, d):
    """where the line o + t d meets the mesh m ahead of o: sorted t"""
    V, F = m; a, b, c = V[F[:, 0]], V[F[:, 1]], V[F[:, 2]]; e1, e2 = b - a, c - a; h = np.cross(d, e2); det = np.einsum('ij,ij->i', e1, h); ok = abs(det) > 1e-9; inv = np.where(ok, 1 / np.where(ok, det, 1), 0)
    s = o - a; u = np.einsum('ij,ij->i', s, h) * inv; q = np.cross(s, e1); w = (q @ d) * inv; t = np.einsum('ij,ij->i', e2, q) * inv; hit = ok & (u >= -1e-9) & (w >= -1e-9) & (u + w <= 1 + 1e-9); r = np.sort(t[hit & (t > 1e-6)]); return [x for i, x in enumerate(r) if not i or x - r[i - 1] > 1e-4]

def top(o, u):      # the drawn height of the hole at u mm from its start
    W, rise = o['width'] * v.CELL, min((o.get('shape') or {}).get('rise', 0), o['head'] - o['sill']) * v.INCH; sp = o['head'] * v.INCH - rise; x = abs(u - W / 2)
    if rise < .3: return o['head'] * v.INCH
    if rise <= W / 2 + .01: R = (W * W / 4 + rise * rise) / (2 * rise); return sp + math.sqrt(max(0, R * R - x * x)) - (R - rise)
    return sp + rise * math.sqrt(max(0, 1 - (x / (W / 2)) ** 2))

def run(ifc, js):
    P = v.Plan(js); f = ifcopenshell.open(ifc); lg = ifcopenshell.validate.json_logger(); ifcopenshell.validate.validate(f, lg, express_rules=True); bad = lg.statements; out = [('schema and IFC4 rules', not bad, f'{len(bad)} faults' + (': ' + str(bad[0].get('message'))[:200] if bad else ''))]
    W = {w.Tag: w for w in f.by_type('IfcWall')}; net = v.shapes(f, W.values()); wins = P.raw['wins']; holes = {o.Tag: o for o in f.by_type('IfcOpeningElement')}; glass = {o.Tag for o in f.by_type('IfcWindow')}
    for k, o in wins.items():
        if not o.get('shape'): continue
        l, m, w = P.line[o['wall']], net[o['wall']], o['width'] * v.CELL; worst = side = 0; z0 = o['sill'] * v.INCH + P.elev
        at = lambda s: (np.array(l.interpolate(s).coords[0]), (lambda d: d / np.linalg.norm(d))(np.array(l.interpolate(min(l.length, s + .5)).coords[0]) - np.array(l.interpolate(max(0, s - .5)).coords[0])))
        for i in range(1, 60):      # up through the wall's middle and both faces at 59 places
            u = w * i / 60; p, d = at(o['s'] * v.CELL + u); n = np.array([-d[1], d[0]])
            for off in (0, .45, -.45):
                q = p + n * P.t[o['wall']] * off; t = rays(m, np.array([*q, z0 + 1]), np.array([0, 0, 1.0])); want = top(o, u); high = P.top[o['wall']]; worst = max(worst, (0 if not t else 1e9) if want > high + 1 else abs(t[0] + 1 + z0 - P.elev - min(want, high)) if t else 0 if want > high - 1 else 1e9)
        z = P.elev + (o['sill'] + .25 * max(1, o['head'] - o['sill'] - o['shape']['rise'])) * v.INCH; p, d = at(o['s'] * v.CELL + w / 2)
        if not P.path[o['wall']][1] and not P.all[o['wall']].get('via'):
            for s in (1, -1): t = rays(m, np.array([*p, z]), np.array([*(d * s), 0.0])); side = max(side, abs(t[0] - w / 2) if t else 1e9)
        want = (f'{k}:opening' in holes) and ((k in glass) == (o.get('fill') != 'none')); out.append((f'{k} in {o["wall"]}', worst <= 1 and side <= 1 and want, f'head off by {worst:.3f} mm at most, sides {side:.3f}, hole {f"{k}:opening" in holes}, glass {k in glass}'))
    return out

def up(ifc, js, below):
    """the level above: every opening of the level below that reaches it must be a hole here, at the same place and as round as drawn there"""
    P, Q = v.Plan(js), v.Plan(below); f = ifcopenshell.open(ifc); lg = ifcopenshell.validate.json_logger(); ifcopenshell.validate.validate(f, lg, express_rules=True); out = [('schema and IFC4 rules', not lg.statements, f'{len(lg.statements)} problems')]
    W = {w.Tag: w for w in f.by_type('IfcWall')}; net = v.shapes(f, W.values())
    for k, o in Q.raw['wins'].items():
        if o['head'] * v.INCH <= P.elev - Q.elev + 1: continue
        l, w, worst, hit, side = Q.line[o['wall']], o['width'] * v.CELL, 0, set(), 0; at = lambda s: np.array(l.interpolate(s).coords[0])
        for i in range(1, 60):
            u = w * i / 60; p = at(o['s'] * v.CELL + u); on = [x for x in W if P.strip[x].contains(v.Point(p)) and P.line[x].distance(v.Point(p)) < P.t[x] / 4]; hit |= set(on); want = Q.elev + top(o, u) - P.elev
            for x in on:
                t = rays(net[x], np.array([*p, P.elev + 1]), np.array([0, 0, 1.0])); high = P.top[x]
                worst = max(worst, (abs(t[0] + 1 - min(want, high)) if t else 0 if want > high - 1 else 1e9) if want > 1 else 0)
        a, b = at(o['s'] * v.CELL), at(o['s'] * v.CELL + w); d = (b - a) / np.linalg.norm(b - a); sp = Q.elev + top(o, .01) - P.elev
        if sp > 50 and not Q.path[o['wall']][1]:
            for x in hit:
                for s, e in ((-1, a), (1, b)):
                    if P.line[x].distance(v.Point(e)) < 1 and 300 < P.line[x].project(v.Point(e)) < P.line[x].length - 300: t = rays(net[x], np.array([*((a + b) / 2), P.elev + sp / 2]), np.array([*(d * s), 0.0])); side = max(side, abs(t[0] - w / 2) if t else 1e9)
        out.append((f'{k} from below, in {", ".join(sorted(hit)) or "no wall"}', bool(hit) and worst <= 1 and side <= 1, f'head off by {worst:.3f} mm at most, sides {side:.3f}'))
    return out

if __name__ == '__main__':
    R = up(*sys.argv[1:4]) if len(sys.argv) > 3 else run(*sys.argv[1:3]); [print('PASS' if a else 'FAIL', n, '·', g) for n, a, g in R]; print(sum(a for _, a, _ in R), 'of', len(R)); sys.exit(not all(a for _, a, _ in R))
