"""DOOR-01: what the exported IFC holds, read with IfcOpenShell only: every hole against the app's opening, and every entrance against the doors in the file.
  python tests/bench/door01_ifc.py OUT NAME [NAME ...]   -> OUT/door-ifc.json"""
import json, sys
from pathlib import Path
import ifcopenshell, ifcopenshell.geom, ifcopenshell.util.element as el, numpy as np
O = Path(sys.argv[1]); cfg = ifcopenshell.geom.settings(); cfg.set('use-world-coords', True); res = {}
key = lambda t: (lambda p: p[1] if p[0] == 'up' else p[0])((t or '').split(':'))
for n in sys.argv[2:]:
    R = json.loads((O / f'{n}.door.json').read_text())
    for t, T in (('before', R['start']), ('after', R['steps'][-1]['table'])):
        for f in sorted(O.glob(f'{n}-{t}-L*.ifc')):
            m = ifcopenshell.open(str(f)); app = {o['id']: o for o in T if o['cut']}; H = {}; host = {}
            for r in m.by_type('IfcRelVoidsElement'):
                k = key(r.RelatedOpeningElement.Tag)
                if k in app: H[k] = np.array(ifcopenshell.geom.create_shape(cfg, r.RelatedOpeningElement).geometry.verts).reshape(-1, 3) / .0254; host[k] = r.RelatingBuildingElement.Tag
            off = 0
            for w in {o['host'] for o in app.values()}:
                g = [o for o in app.values() if o['host'] == w and o['id'] in H]
                for a, b in zip(g, g[1:]): off = max(off, abs(float(np.linalg.norm((H[b['id']][:, :2].max(0) + H[b['id']][:, :2].min(0) - H[a['id']][:, :2].max(0) - H[a['id']][:, :2].min(0)) / 2)) - (b['left_in'] + b['width_in'] / 2 - a['left_in'] - a['width_in'] / 2)))
            tags = [key(d.Tag) for d in m.by_type('IfcDoor')]; ent = [i for i, o in app.items() if o['door']]
            x = res[f.stem] = {'openings_in_app': len(app), 'holes_in_file': len(H), 'spacing_off_in': round(off, 3), 'one_host_each': len(set(host.values())), 'entrances_in_app': len(ent), 'entrance_doors_in_file': sum(i in tags for i in ent), 'missing': [i for i in ent if i not in tags], 'other_doors_in_file': len([i for i in tags if i not in ent])}; print(f.stem, json.dumps(x))
(O / 'door-ifc.json').write_text(json.dumps(res, indent=1))
