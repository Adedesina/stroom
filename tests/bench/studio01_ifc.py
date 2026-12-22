"""STUDIO-INTEGRATE-01: the IFC files, read by IfcOpenShell only, against what Stroom says it cut.   python tests/bench/studio01_ifc.py OUT NAME [NAME ...]"""
import json, sys
from pathlib import Path
import ifcopenshell, ifcopenshell.geom, ifcopenshell.validate
OUT = Path(sys.argv[1]); cfg = ifcopenshell.geom.settings(); cfg.set('use-world-coords', True); bad = 0
KINDS = ('IfcWall', 'IfcOpeningElement', 'IfcWindow', 'IfcDoor', 'IfcSlab', 'IfcRailing', 'IfcCurtainWall', 'IfcStair', 'IfcMember')
def key(t): p = (t or '').split(':'); return p[1] if p[0] == 'up' else p[0]
class Log:
    def __init__(self): self.n = []
    def error(self, *a): self.n.append(str(a[0])[:200])
    def __getattr__(self, k): return lambda *a, **q: None
def read(f):
    m = ifcopenshell.open(str(f)); L = Log(); ifcopenshell.validate.validate(m, L); hosts = {}
    for r in m.by_type('IfcRelVoidsElement'): hosts.setdefault(key(r.RelatedOpeningElement.Tag), r.RelatingBuildingElement.Tag)
    solid = 0; fail = 0
    for w in m.by_type('IfcWall') + m.by_type('IfcSlab'):
        try: solid += bool(len(ifcopenshell.geom.create_shape(cfg, w).geometry.verts))
        except Exception: fail += 1
    return {'schema': m.schema, 'counts': {k: len(m.by_type(k)) for k in KINDS if m.by_type(k)}, 'hosts': hosts, 'guid': {e.Tag: e.GlobalId for e in m.by_type('IfcElement') if e.Tag}, 'solids': solid, 'no_shape': fail, 'invalid': L.n}
for name in sys.argv[2:]:
    R = json.loads((OUT / f'{name}.result.json').read_text())
    for i, lv in enumerate(R['before']):
        a, b, c = (read(OUT / f'{name}-{t}-L{i + 1}.ifc') for t in ('before', 'after', 'reopened')); say = []
        for t, q, app in (('before', a, lv['cut']), ('after', b, R['after'][i]['cut']), ('reopened', c, R['after'][i]['cut'])):
            want = {key(k) for k, v in app.items() if v}; got = set(q['hosts']); doors = q['counts'].get('IfcOpeningElement', 0); miss = want - got; ok = not miss and not q['invalid'] and not q['no_shape']; extra = [k for k, v in app.items() if not v and key(k) in got]; ok = ok and not extra; bad += not ok; say.append(f"{'ok  ' if ok else 'FAIL'} {t}: cut in Stroom {len(want)}, in the file {len(want & got)}; not cut but in the file {len(extra)}; faults {len(q['invalid'])}, no shape {q['no_shape']}; {q['counts']}")
        kept = [k for k in a['guid'] if k in b['guid']]; same = sum(a['guid'][k] == b['guid'][k] for k in kept); re = b['guid'] == c['guid']; bad += same != len(kept) or not re
        print(name, f'L{i + 1}', a['schema'], *say, f"     same GlobalId after the edit: {same} of {len(kept)}; after opening the saved file again: {re}", sep='\n  ')
print('faults:', bad); sys.exit(bool(bad))
