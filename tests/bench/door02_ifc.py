"""DOOR-02: the permanent IFC ids (GlobalId) of holes and windows, stage by stage, read with IfcOpenShell only: which id is where along the wall, in the file itself.
  python tests/bench/door02_ifc.py OUT NAME [NAME ...]   -> OUT/ifc-ids.json"""
import json, sys
from pathlib import Path
import ifcopenshell, ifcopenshell.geom, numpy as np
O = Path(sys.argv[1]); cfg = ifcopenshell.geom.settings(); cfg.set('use-world-coords', True); out = {}
def mid(e): v = np.array(ifcopenshell.geom.create_shape(cfg, e).geometry.verts).reshape(-1, 3) / .0254; return (v[:, :2].max(0) + v[:, :2].min(0)) / 2
for n in sys.argv[2:]:
    R = json.loads((O / f'{n}.ids.json').read_text()); seen = {}; out[n] = []; print('==', n)
    for s in R['steps']:
        if not s.get('ifc'): continue
        m = ifcopenshell.open(str(O / s['ifc'])); host = next(o['host'] for o in s['open'] if o['id'] == (R.get('e') or R['edited']) or o['row']); app = {o['id']: o for o in s['open'] if o['host'] == host}; rows = []
        for r in m.by_type('IfcRelVoidsElement'):
            h = r.RelatedOpeningElement; i = h.Tag.split(':')[0]
            if i in app: rows.append([i, h.GlobalId, next((f.RelatedBuildingElement.GlobalId for f in m.by_type('IfcRelFillsElement') if f.RelatingOpeningElement == h), None), r.RelatingBuildingElement.GlobalId, mid(h)])
        rows.sort(key=lambda q: app[q[0]]['left_in']); a = next((q for q in rows if q[0] == rows[0][0]), None); S = {}
        for i, g, w, hg, c in rows:
            u = app[rows[0][0]]['left_in'] + app[rows[0][0]]['width_in'] / 2 + float(np.linalg.norm(c - rows[0][4])); d = dict(tag=i, hole=g, filled_by=w, host=hg, middle_in=round(u, 2), app_middle_in=round(app[i]['left_in'] + app[i]['width_in'] / 2, 2)); S[g] = d; was = seen.get(g)
            d['id_first_seen_at_in'] = was[0] if was else None; d['came_back_after_missing'] = bool(was and was[1] != len(out[n]) - 1); seen[g] = [was[0] if was else d['middle_in'], len(out[n])]
        out[n].append({'step': s['step'], 'ifc': s['ifc'], 'holes': list(S.values()), 'entrances': sum(bool(o['door']) for o in app.values()), 'ifc_doors_for_them': sum(1 for d in m.by_type('IfcDoor') if any(i in d.Tag for i in app)), 'ids_unique': len({e.GlobalId for e in m.by_type('IfcRoot')}) == len(m.by_type('IfcRoot'))}); print(s['step'], '|', ' '.join(f"{d['tag']}={d['hole'][:9]}@{d['middle_in']:g}{' BACK' if d['came_back_after_missing'] else ''}" for d in S.values()), '| unique', out[n][-1]['ids_unique'], '| entrance doors in file', out[n][-1]['ifc_doors_for_them'])
(O / 'ifc-ids.json').write_text(json.dumps(out, indent=1))
