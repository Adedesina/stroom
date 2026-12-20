"""Extra evidence beside verify.py (it replaces none of its limits): is wall material really missing between the walls of a level?

verify.py asks each wall for its own drawn strip, so a corner that the neighbouring wall holds counts as a fault. This asks all walls together:
1. how deep is the worst part of a drawn strip that NO wall holds;
2. every slit up to 8 mm wide between walls: was it drawn that way, or did Stroom leave it?

  ~/.venvs/stroom-ifc/bin/python tests/ifc/gaps.py tests/ifc/out/tower-L3 [more, without extension]"""
import sys
import ifcopenshell
from shapely.ops import unary_union
sys.path.insert(0, __file__.rsplit('/', 1)[0]); import verify as v

def level(path):
    f = ifcopenshell.open(path + '.ifc'); P = v.Plan(path + '.json'); E = [w for c in ('IfcWall', 'IfcRailing', 'IfcCurtainWall') for w in f.by_type(c)]; P.take({w.Tag for w in E})
    foot = {k: v.flat(x) for k, x in v.shapes(f, [e for e in E if e.Representation], False).items()}; lines, curves = (0, ''), (0, '')
    for k in set(P.walls) - P.curtain:
        near = [i for i in P.all if P.strip[i].distance(P.strip[k]) < 500]; U = unary_union([foot[i] for i in near if i in foot] + [P.strip[i] for i in near if i in P.curtain]).buffer(.05); m = (v.left_over(P.strip[k], U), k)
        if P.walls[k].get('via'): curves = max(curves, m)
        else: lines = max(lines, m)
    U = unary_union([g.buffer(.02, join_style=2) for g in foot.values()]); C = U.buffer(4, join_style=2).buffer(-4, join_style=2).difference(U.buffer(.1, join_style=2)); drawn, left = 0, []
    for g in getattr(C, 'geoms', [C]):
        if g.is_empty or g.buffer(-.25).is_empty: continue
        near = [P.strip[i] for i in P.all if P.strip[i].distance(g) < 1]; inside = g.intersection(unary_union(near)).area if near else 0
        if inside > .05 * g.area: left.append((round(inside, 1), [round(q) for q in g.bounds]))
        else: drawn += 1
    return lines, curves, drawn, sorted(left, reverse=True)

if __name__ == '__main__':
    for p in sys.argv[1:]:
        a, b, d, l = level(p); print(f'{p.split("/")[-1]}: held by no wall, straight {a[0]:.2f} mm ({a[1]}), free curve {b[0]:.2f} mm ({b[1]}) · slits as drawn {d}, left by Stroom {len(l)}' + (f', biggest {l[0][0]} sq mm at {l[0][1]}' if l else ''))
