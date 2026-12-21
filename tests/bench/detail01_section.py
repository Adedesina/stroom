"""DETAIL-01: sections through the corner bay, cut from the solids the app itself draws (OUT/WAY.pieces.json), and the same cut through the exported IFC.
Nothing is drawn that is not in the file: each outline carries the id of the object it belongs to.  python tests/bench/detail01_section.py OUT WAY -> WAY-section.svg/.json
x is the plan line of the cut, in cells (6 in); the default goes through the middle of the arch on High Street."""
import json, sys
from pathlib import Path
O, way = Path(sys.argv[1]), sys.argv[2]; D = json.loads((O / f'{way}.pieces.json').read_text()); P = json.loads((O / f'{way}.json').read_text())
CUT = {'door': 39.5, 'pier': 52.0}
def spans(rings, x):
    """where the line x = const goes through a set of rings (even-odd): [y0, y1] in cells"""
    ys = []
    for r in rings:
        for a, b in zip(r, r[1:] + r[:1]):
            if (a[0] > x) != (b[0] > x): ys.append(a[1] + (x - a[0]) * (b[1] - a[1]) / (b[0] - a[0]))
    ys.sort(); return list(zip(ys[::2], ys[1::2]))
def cut(x):
    out = []
    for i, l in enumerate(D['levels']):
        e = l['elev'] / 12
        for p in l['p']:
            for s in (p.get('slices') or [None]):
                rings = [s['ring']] if s else p['rings']; z = s['z'] if s else [p['y0'], p['y1'], p['y0'], p['y1']]; z0, z1 = (z[0] + z[2]) / 2, (z[1] + z[3]) / 2
                for a, b in spans(rings, x): out.append({'level': l['name'], 'id': p['id'], 'part': p['part'], 'y': [a / 2, b / 2], 'z': [e + z0, e + z1]})
        for a, b in spans(D['slabs'][i] or [], x): out.append({'level': l['name'], 'id': 'slab', 'part': 'slab', 'y': [a / 2, b / 2], 'z': [e - l['slab'] / 12, e]})
    for a, b in spans(D['roof'] or [], x): l = D['levels'][-1]; e = (l['elev'] + l['clear']) / 12; out.append({'level': 'top', 'id': 'slab', 'part': 'slab', 'y': [a / 2, b / 2], 'z': [e, e + l['slab'] / 12]})
    return out
C = {k: [q for q in cut(x) if q['z'][0] < 36 and q['z'][1] - q['z'][0] > .01] for k, x in CUT.items()}; (O / f'{way}-section.json').write_text(json.dumps(C, indent=1))
INK = {'wall': '#2b2c28', 'head': '#2b2c28', 'sill': '#2b2c28', 'slab': '#8a8880', 'glass': '#7fb0c4', 'mull': '#b3402c'}; k = 17; W = 620; H = 34 * k
def one(q, x0, t):
    Y = lambda y: x0 + 70 + (38 - y) * k; Z = lambda z: 70 + (32.5 - z) * k; s = f'<text x="{x0+30}" y="34" font-size="19" font-weight="600">{t}</text>'
    for p in sorted(q, key=lambda p: p['part'] in ('glass', 'mull')):
        a, b = Y(p['y'][1]), Y(p['y'][0]); s += f'<rect x="{a:.1f}" y="{Z(p["z"][1]):.1f}" width="{max(b-a, 2.5 if p["part"] in ("glass","mull") else .5):.1f}" height="{(p["z"][1]-p["z"][0])*k:.1f}" fill="{INK.get(p["part"], "#2b2c28")}"/>'
    for z, n in ((0, 'pavement 0'), (17, 'Level 2, 17 ft'), (29, 'crown 29 ft')): s += f'<line x1="{x0+20}" x2="{x0+W-20}" y1="{Z(z)}" y2="{Z(z)}" stroke="#999" stroke-dasharray="4 5"/><text x="{x0+W-24}" y="{Z(z)-5}" font-size="12" fill="#555" text-anchor="end">{n}</text>'
    return s + f'<text x="{x0+30}" y="{Z(0)+44}" font-size="13" fill="#555">street on the left</text>'
(O / f'{way}-section.svg').write_text(f'<svg xmlns="http://www.w3.org/2000/svg" width="{2*W}" height="{H+90}" font-family="Helvetica"><rect width="100%" height="100%" fill="#fff"/>{one(C["door"], 0, "Through the opening")}{one(C["pier"], W, "Through the pier")}</svg>')
for k_, q in C.items(): print(way, k_); [print('  ', p['level'], p['id'], p['part'], [round(v, 2) for v in p['y']], [round(v, 2) for v in p['z']]) for p in q]
