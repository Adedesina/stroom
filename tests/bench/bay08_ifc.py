"""BAY-08: the IFC before and after an edit, and against the app: how far each entrance's opening went, in the file itself. IfcOpenShell only.
  python tests/bench/bay08_ifc.py OUT TAG [TAG ...]"""
import json, math, sys
from pathlib import Path
import ifcopenshell, ifcopenshell.geom
OUT = Path(sys.argv[1]); cfg = ifcopenshell.geom.settings(); cfg.set('use-world-coords', True); res = {}
KINDS = ('IfcWall', 'IfcOpeningElement', 'IfcWindow', 'IfcDoor', 'IfcRelVoidsElement', 'IfcRelFillsElement')
def key(t): p = (t or '').split(':'); return p[1] if p[0] == 'up' else p[0]
def read(f, ids):
    m = ifcopenshell.open(str(f)); mid = {}
    for r in m.by_type('IfcRelVoidsElement'):
        o = r.RelatedOpeningElement
        if key(o.Tag) in ids: v = ifcopenshell.geom.create_shape(cfg, o).geometry.verts; mid[key(o.Tag)] = tuple((min(v[k::3]) + max(v[k::3])) / 2 / .0254 for k in (0, 1))
    return {c: len(m.by_type(c)) for c in KINDS}, mid
for tag in sys.argv[2:]:
    R = json.loads((OUT / f'{tag}.b8.json').read_text()); app = {w: {o['id']: o['mid_in'] for o in R[w]['openings']} for w in ('before', 'after')}; doors = list(R['before']['doors']); res[tag] = {}
    for f in sorted(OUT.glob(f'{tag}-before-L*.ifc')):
        lv = f.stem[-2:]; (c0, a), (c1, b) = read(f, set(app['before'])), read(OUT / f'{tag}-after-{lv}.ifc', set(app['after']))
        went = lambda P, Q, i: round(math.dist(P[i], Q[i]), 3) if i in P and i in Q else 'not in the file'
        both = [i for i in a if i in b]; x = res[tag][lv] = {'counts': [c0, c1], 'cut': [len(a), len(b)], 'of': [len(app['before']), len(app['after'])], 'entrances_went_in': {i: went(a, b, i) for i in doors},
            'largest_difference_from_app_in': round(max((abs(math.dist(a[i], b[i]) - abs(app['before'][i] - app['after'][i])) for i in both), default=0), 3), 'left_out_after': R['ifc_window'].get(f'after-{lv}', '')}
        print(tag, lv, 'before', *c0.values(), '| after', *c1.values(), '| cut', x['cut'], 'of', x['of'], '| entrances went', x['entrances_went_in'], '| from app', x['largest_difference_from_app_in'])
(OUT / 'ifc8.json').write_text(json.dumps(res, indent=1))
