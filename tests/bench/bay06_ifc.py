"""BAY-06: the IFC before and after, and against the app. IfcOpenShell only: ids, widths, places, what is left out.  python tests/bench/bay06_ifc.py OUT TAG [TAG ...]"""
import json, sys
from pathlib import Path
import ifcopenshell, ifcopenshell.geom
OUT = Path(sys.argv[1]); cfg = ifcopenshell.geom.settings(); cfg.set('use-world-coords', True); res = {}
def read(f, ids):
    m = ifcopenshell.open(str(f)); own = lambda t: (t or '').split(':'); key = lambda t: own(t)[1] if own(t)[0] == 'up' else own(t)[0]; ops = {}
    for r in m.by_type('IfcRelVoidsElement'):
        o = r.RelatedOpeningElement
        if key(o.Tag) in ids: v = ifcopenshell.geom.create_shape(cfg, o).geometry.verts; ops[key(o.Tag)] = (min(v[0::3]) / .0254, max(v[0::3]) / .0254, (max(v[2::3])) / .0254)
    return {'counts': {c: len(m.by_type(c)) for c in ('IfcWall', 'IfcOpeningElement', 'IfcWindow', 'IfcDoor', 'IfcRelVoidsElement', 'IfcRelFillsElement')}, 'openings': ops,
            'doors_tagged_with_row': sorted((d.Tag, round(d.OverallWidth or 0, 4), d.OperationType) for d in m.by_type('IfcDoor') if key(d.Tag) in ids or any(i in (d.Tag or '') for i in ids)), 'fills': sorted(key(f.RelatingOpeningElement.Tag) + ' < ' + f.RelatedBuildingElement.is_a() for f in m.by_type('IfcRelFillsElement') if key(f.RelatingOpeningElement.Tag) in ids)}
for tag in sys.argv[2:]:
    R = json.loads((OUT / f'{tag}.b6.json').read_text()); res[tag] = {}
    for f in sorted(OUT.glob(f'{tag}-before-L*.ifc')) + sorted(OUT.glob(f'{tag}-after-L*.ifc')):
        when, lv = f.stem.split('-')[-2:]; app = {o['id']: o for o in R['before' if when == 'before' else 'reopened']['openings']}; q = read(f, set(app)); d = 0
        first = min(app.values(), key=lambda o: o['s_in'])['id']; hit = q['openings']
        for i, (a, z, _) in hit.items():
            d = max(d, abs(z - a - app[i]['width_in']), abs(abs((a + z) / 2 - (hit[first][0] + hit[first][1]) / 2) - abs(app[i]['mid_in'] - app[first]['mid_in'])) if first in hit else 9e9)
        res[tag][f'{when}-{lv}'] = {**q, 'app_openings': len(app), 'missing_in_ifc': sorted(set(app) - set(hit)), 'largest_difference_in': round(d, 3), 'openings': {i: [round(v, 3) for v in x] for i, x in hit.items()}, 'left_out_or_noted_by_Stroom': R['ifc_window'].get(f'{when}-{lv}')}
        x = res[tag][f'{when}-{lv}']; print(tag, when, lv, x['counts'], 'row openings', len(hit), 'of', len(app), 'diff', x['largest_difference_in'], 'doors', x['doors_tagged_with_row'])
(OUT / 'ifc.json').write_text(json.dumps(res, indent=1))
