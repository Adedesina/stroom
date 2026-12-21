"""What the exported IFC itself says after fit.py: each hole of the row, where it is along the wall against the app, and whether the solid of any other wall
in the file runs into it. IfcOpenShell only, nothing of Stroom's.  python tests/bench/fit_ifc.py OUT TAG [TAG ...]
  SHIFT=10   control: the holes are taken 10 in further along than they are, and the check has to say so"""
import json, os, sys
from pathlib import Path
import ifcopenshell, ifcopenshell.geom, numpy as np
OUT = Path(sys.argv[1]); cfg = ifcopenshell.geom.settings(); cfg.set('use-world-coords', True); res = {}; IN = .0254; SHIFT = float(os.environ.get('SHIFT', 0))
def key(t): p = (t or '').split(':'); return p[1] if p[0] == 'up' else p[0]
V = lambda e: np.array(ifcopenshell.geom.create_shape(cfg, e).geometry.verts).reshape(-1, 3) / IN
for tag in sys.argv[2:]:
    R = json.loads((OUT / f'{tag}.fit.json').read_text()); app = {o['id']: o for o in R['after']['openings']}; res[tag] = {}
    for f in sorted(OUT.glob(f'{tag}-after-L*.ifc')):
        m = ifcopenshell.open(str(f)); H = {}; hosts = set()
        for r in m.by_type('IfcRelVoidsElement'):
            if key(r.RelatedOpeningElement.Tag) in app: H[key(r.RelatedOpeningElement.Tag)] = V(r.RelatedOpeningElement); hosts.add(r.RelatingBuildingElement.id())
        ids = sorted(H, key=lambda i: app[i]['left_in']); a, b = (H[ids[0]][:, :2].mean(0), H[ids[-1]][:, :2].mean(0)) if len(ids) > 1 else (None, None); d = (b - a) / np.linalg.norm(b - a) if a is not None else np.array([1., 0.]); n = np.array([-d[1], d[0]])
        box = lambda v: [(min(q), max(q)) for q in (v[:, :2] @ d, v[:, :2] @ n, v[:, 2])]; B = {i: box(H[i]) for i in ids}; o0 = B[ids[0]][0][0] - app[ids[0]]['left_in']; B = {i: [(q[0][0] + SHIFT, q[0][1] + SHIFT), *q[1:]] for i, q in B.items()}
        off = max(max(abs(B[i][0][0] - o0 - app[i]['left_in']), abs(B[i][0][1] - B[i][0][0] - app[i]['width_in'])) for i in ids); worst = (0, '')
        for w in m.by_type('IfcWall'):
            if w.id() in hosts or not w.Representation: continue
            q = box(V(w))
            for i in ids:
                o = [min(x[1], y[1]) - max(x[0], y[0]) for x, y in zip(q, B[i])]
                if min(o) > .02: worst = max(worst, (round(o[0], 3), f'{w.Tag or w.Name} in {i}'))
        x = res[tag][f.stem[-2:]] = {'holes': len(ids), 'of': len(app), 'largest_difference_from_app_in': round(float(off), 4), 'other_walls': len(m.by_type('IfcWall')) - len(hosts), 'runs_into_a_hole_in': worst}
        print(tag, f.stem[-2:], json.dumps(x))
if not SHIFT: (OUT / 'fit-ifc.json').write_text(json.dumps(res, indent=1))
