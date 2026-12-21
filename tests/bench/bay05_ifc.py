"""BAY-05: read back the IFC exported from each reopened copy: the openings cut in the row's wall, where they are and how wide,
against the positions the app saved. Usage: python bay05_ifc.py OUT NAME [NAME ...]  (IfcOpenShell)"""
import json, sys
from pathlib import Path
import ifcopenshell, ifcopenshell.geom, ifcopenshell.util.element as E
OUT = Path(sys.argv[1]); st = ifcopenshell.geom.settings(); st.set('use-world-coords', True); res = {}
for name in sys.argv[2:]:
    R = json.loads((OUT / f'{name}.b5.json').read_text()); want = {i: (s, w) for i, s, w in R['8 reopened']['openings']}; res[name] = {}
    for f in sorted(OUT.glob(f'{name}-b5-reopened-L*.ifc')):
        m = ifcopenshell.open(str(f)); rows = []
        for rel in m.by_type('IfcRelVoidsElement'):
            op = rel.RelatedOpeningElement; q = (op.Tag or '').split(':'); tag = q[1] if q[0] == 'up' else q[0]
            if tag not in want: continue
            sh = ifcopenshell.geom.create_shape(st, op); v = sh.geometry.verts; xs = v[0::3]; zs = v[2::3]
            rows.append({'id': tag, 'wall': rel.RelatingBuildingElement.Tag, 'x_min_m': min(xs), 'x_max_m': max(xs), 'z_m': [min(zs), max(zs)]})
        rows.sort(key=lambda r: r['x_min_m']); ids = [r['id'] for r in rows]
        # the openings' own widths, and each one's distance from the first, in inches, against the app's
        out = []
        for r in rows:
            s, w = want[r['id']]; s0 = want[rows[0]['id']][0]
            out.append({'id': r['id'], 'wall': r['wall'], 'ifc_width_in': round((r['x_max_m'] - r['x_min_m']) / .0254, 3), 'app_width_in': w,
                        'ifc_from_first_in': round((r['x_min_m'] - rows[0]['x_min_m']) / .0254, 3), 'app_from_first_in': round(s - s0, 3)})
        dev = max([0] + [max(abs(o['ifc_width_in'] - o['app_width_in']), abs(o['ifc_from_first_in'] - o['app_from_first_in'])) for o in out])
        res[name][f.name] = {'openings_in_row_wall': len(rows), 'app_openings': len(want), 'IfcDoor': len(m.by_type('IfcDoor')), 'IfcWindow': len(m.by_type('IfcWindow')), 'IfcOpeningElement': len(m.by_type('IfcOpeningElement')),
                             'largest_difference_in': round(dev, 3), 'openings': out}
        print(name, f.name, {k: v for k, v in res[name][f.name].items() if k != 'openings'})
(OUT / 'ifc-readback.json').write_text(json.dumps(res, indent=1))
