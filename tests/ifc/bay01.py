"""BAY-01, the files read back. No Stroom code: the project file says where each opening is and which walls stand across it, IfcOpenShell
builds the walls, and a line is sent through the middle of every opening. It must pass where nothing stands across, and meet wall where something does.
  ~/.venvs/stroom-ifc/bin/python tests/ifc/bay01.py folder"""
import json, sys
from pathlib import Path
import numpy as np, ifcopenshell, ifcopenshell.geom, ifcopenshell.util.element as ue
C, I = .1524, .0254; D = Path(sys.argv[1])

def mesh(f, w):
    s = ifcopenshell.geom.settings(); s.set('use-world-coords', True); g = ifcopenshell.geom.create_shape(s, w).geometry; return np.array(g.verts).reshape(-1, 3), np.array(g.faces).reshape(-1, 3)
def hits(m, o, d):
    V, F = m; a, b, c = V[F[:, 0]], V[F[:, 1]], V[F[:, 2]]; e1, e2 = b - a, c - a; h = np.cross(d, e2); det = np.einsum('ij,ij->i', e1, h); ok = abs(det) > 1e-12; k = np.where(ok, 1 / np.where(ok, det, 1), 0)
    s = o - a; u = np.einsum('ij,ij->i', s, h) * k; q = np.cross(s, e1); v = (q @ d) * k; t = np.einsum('ij,ij->i', e2, q) * k; return int((ok & (u >= -1e-9) & (v >= -1e-9) & (u + v <= 1 + 1e-9) & (abs(t) < 1.0)).sum())
bad = 0; res = {}
for name in sorted(p.name[:-len('.result.json')] for p in D.glob('*.result.json')):      # every run in the folder
    R = json.loads((D / f'{name}.result.json').read_text()); geo = json.loads((D / f'{name}.walls.json').read_text())
    for t, key in (('before', 'before'), ('after', 'after'), ('undone', 'before'), ('reopened', 'after')):
        for i in range(len(R[key])):
            f = ifcopenshell.open(D / f'{name}-{t}-L{i + 1}.ifc'); P = R[key][0]; W = geo[0]; own = geo[i]; z0 = geo[i]['z0']; open_, shut, wrong, holes = [], [], [], {o.Tag for o in f.by_type('IfcOpeningElement')}; tags = {w.Tag: w for w in f.by_type('IfcWall')}
            for o in P['wins'].values():
                w = W['walls'][o['wall']]; A, B = np.array([w['x1'], w['y1']], float), np.array([w['x2'], w['y2']], float); L = np.linalg.norm(B - A); u = (B - A) / L; a, z = o['s'], o['s'] + o['width']
                # the wall of this level on the same line, and what meets it between its ends
                host = next(q for q in own['walls'].values() if not q.get('kind') and {(q['x1'], q['y1']), (q['x2'], q['y2'])} == {tuple(A), tuple(B)})
                cross = []
                for q in own['walls'].values():
                    if q['id'] == host['id']: continue
                    for e in ((q['x1'], q['y1']), (q['x2'], q['y2'])):
                        r = np.array(e) - A; s = r @ u; off = abs(r @ np.array([-u[1], u[0]]))
                        if off < 1 + 1e-6 and a + 1e-6 < s < z - 1e-6: cross.append(q['id'])
                zc = (o['sill'] + 12) * I if i == 0 else 24 * I; n = np.array([-u[1], u[0]]); solid = 0; m = mesh(f, tags[host['id']]) if 'm' + host['id'] not in res else res['m' + host['id']]; res['m' + host['id']] = m
                for k in (.2, .35, .65, .8): p = A + u * (a + (z - a) * k); solid += hits(m, np.array([p[0] * C, -p[1] * C, z0 * I + zc]), np.array([n[0], -n[1], 0.])) > 0
                through = solid == 0; (open_ if through else shut).append(o['id']); wrong += [o['id']] if through == bool(cross) else []
            res = {}; bad += len(wrong); print(f"{name:14}{t:9} L{i + 1}: stored {len(P['wins']):2}  passes through {len(open_):2}  solid wall {len(shut):2}  IfcOpeningElement {len(holes):2}  IfcWindow {len(f.by_type('IfcWindow')):2}  IfcDoor {len(f.by_type('IfcDoor')):2}  not as the project file says: {wrong}")
            if shut: print('                      solid:', ', '.join(x.split('-')[-1] for x in shut), '(numbers in the row)')
print('disagreements', bad); sys.exit(bool(bad))
