"""Writes src/steelshapes.js from the AISC shape tables of the steelpy package (Apache 2.0; AISC Shapes Database v16.0).
Run: python3 -I tools/make_steel.py <the 'shape files' folder of an unpacked steelpy wheel>. Nothing is rounded or filled in: a shape with a value missing is left out."""
import csv, json, os, sys
src, out = sys.argv[1], os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), 'src', 'steelshapes.js')
rows = lambda k: list(csv.DictReader(open(os.path.join(src, k + '_shapes.csv'), encoding='utf-8-sig')))
KEYS = {'W': 'weight area d bf tw tf k Ix Sx Zx rx Iy ry J Cw rts ho', 'C': 'weight area d bf tw tf k Ix Sx Zx rx Iy ry J Cw rts ho x', 'HSS': 'weight area Ht B tdes h b Ix Sx Zx rx Iy ry J', 'L': 'weight area d b t Ix Sx Zx rx ry rz y'}
f = lambda v: float(v)
def want(k, r):
    if k == 'W': return f(r['d']) < 25.5 and f(r['weight']) <= 120
    if k == 'C': return f(r['d']) >= 4
    if k == 'HSS': return 3 <= f(r['B']) <= 12 and f(r['Ht']) <= 12 and f(r['tnom']) >= 0.18
    return f(r['d']) == f(r['b']) and 3 <= f(r['d']) <= 6
AS = {'weight': 'wt', 'area': 'A', 'k': 'kd', 'Ht': 'd', 'B': 'b', 'tdes': 't', 'h': 'hw', 'b': 'bw'}      # the names used in beammath.js; hw, bw: the flat part of a tube's side
S, left = {}, []
for k, keys in KEYS.items():
    for r in rows(k):
        try:
            if want(k, r): S[r['shape'].replace('_', '/' if k in ('HSS', 'L') else '.')] = [k] + [f(r[q]) for q in keys.split()]
        except ValueError: left.append(r['shape'])
S = {n: [x if isinstance(x, str) else (int(x) if x == int(x) else x) for x in v] for n, v in S.items()}
with open(out, 'w') as o:
    o.write('// steelshapes.js: written by tools/make_steel.py, not by hand. Sizes and properties (inches) of steel shapes: AISC Shapes Database v16.0, as carried by the steelpy package 1.1.1 (Apache 2.0).\n')
    o.write('const KEYS = ' + json.dumps({k: [q if k == 'L' and q == 'b' else AS.get(q, q) for q in v.split()] for k, v in KEYS.items()}) + ';\nconst S = {\n')
    o.writelines(f'{json.dumps(n)}:{json.dumps(v, separators=(",", ":"))},\n' for n, v in S.items())
    o.write('};\nexport const STEEL = Object.fromEntries(Object.entries(S).map(([name, [k, ...v]]) => [name, { name, k, ...Object.fromEntries(KEYS[k].map((q, i) => [q, v[i]])) }]));\n')
print(len(S), 'shapes', {k: sum(v[0] == k for v in S.values()) for k in KEYS}, 'left out:', left)
