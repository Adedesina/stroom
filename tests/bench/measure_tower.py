"""Reference against drawn, level by level, for sediment_tower.py. Inches throughout."""
import json, math, os
from pathlib import Path
M = json.load(open(os.environ['REF']))['model']; S = Path(os.environ['SCRATCH']); C = 1 / 0.1524; T = lambda p: ((p[0] + 16) * C, (58 - p[1]) * C)
NAMES = {'night': ('block', 'Nightstand'), 'dresser': ('block', 'Dresser'), 'wardrobe': ('wardrobe',), 'desk': ('desk',), 'wc': ('toilet',), 'lav': ('vanity',), 'shower36': ('shower',), 'bedQ': ('bed_queen',), 'bedK': ('bed_queen',), 'armchair': ('armchair',), 'tub': ('tub',), 'sofa': ('sofa',), 'dining4': ('dining4',)}


def off(q, P):
    b = 1e9
    for a, c in zip(P, P[1:]):
        d = (c[0] - a[0], c[1] - a[1]); L = d[0] ** 2 + d[1] ** 2 or 1; k = max(0, min(1, ((q[0] - a[0]) * d[0] + (q[1] - a[1]) * d[1]) / L)); b = min(b, math.dist(q, (a[0] + d[0] * k, a[1] + d[1] * k)))
    return b * 6


def area(r): return sum(r[i][0] * r[(i + 1) % len(r)][1] - r[(i + 1) % len(r)][0] * r[i][1] for i in range(len(r))) / 2


rows = []
for i, l in enumerate(M['levels']):
    f = S / f"tower-{l['id']}.json"
    if not f.exists(): continue
    D = json.load(open(f)); E = [e for e in M['elements'] if e.get('level') == l['id']]; F = M['floors'][l['id']]; r = {'level': l['id'], 'height_ref': round(l['height'] / .0254, 1), 'height': D['level']}
    paths = D['paths']; worst = []
    for e in E:
        if e['type'] != 'wall': continue
        P = [T(p) for p in e['pts']]
        if len(P) == 2: w = min(min(max(math.dist(P[0], Q[0]), math.dist(P[1], Q[-1])), max(math.dist(P[1], Q[0]), math.dist(P[0], Q[-1]))) for Q in paths.values()) * 6
        elif P[0] == P[-1] and len(P) < 20: w = max(min(off(q, Q) for Q in paths.values()) for q in P)
        else: w = min(max(off(q, Q) for q in P) for Q in paths.values())
        worst.append((w, e['id'], len(P)))
    r['walls_ref'] = len(worst); r['walls_3in'] = sum(w[0] <= 3 for w in worst); r['walls_12in'] = sum(w[0] <= 12 for w in worst); r['missed'] = [(round(w[0], 1), w[1], w[2]) for w in sorted(worst, reverse=True) if w[0] > 3][:8]
    # the other way round: every wall drawn inside must be one in the reference
    RW = [[T(p) for p in e['pts']] for e in E if e['type'] == 'wall']; W0 = D['state']['walls']; ext = {'curtain', 'guard'}
    ed = [[T(p) for p in o['outline']] for o in (F, F.get('slab') or F)]; ed = [p + p[:1] for p in ed]
    r['drawn'] = len(paths); r['stray'] = [(i, round(m, 1)) for i, Q in paths.items() for m in [min(max(off(q, P) for q in Q) for P in RW + ed)] if m > (3 if W0[i].get('kind') not in ext and F['edges'][0] == 'curtain' else 30)]
    at = [w for w in worst if w[2] > 100]; r['atrium_worst'] = round(at[0][0], 1) if at else None
    O = [T(p) for p in (F.get('slab') or F)['outline']]; R = (F.get('slab') or F)['radius']; edge = list(paths.values()) if F.get('slab') else [q + q[:1] for q in D['slab']]      # a terrace's edge is its guard; the slab also covers the podium roof below
    r['outline_worst'] = round(max(min(off(q, Q) for Q in edge) for k in range(len(O)) for q in [((O[k][0] + O[(k + 1) % len(O)][0]) / 2, (O[k][1] + O[(k + 1) % len(O)][1]) / 2)]), 1) if edge else None
    r['slab_sf'] = round(abs(sum(abs(area(q)) * (1 if n == 0 else -1) for n, q in enumerate(sorted(D['slab'], key=lambda q: -abs(area(q)))))) / 4)
    # the outer ring must close, and hold the same floor as the reference (the slab also covers the level below, so the ring is measured itself)
    ring = {}
    for kind, B in (('curtain', F), ('guard', F.get('slab'))):
        Q = {k: q for k, q in paths.items() if W0[k].get('kind') == kind and math.dist(q[0], q[-1]) > .01}
        if not Q or not B: continue
        ends = [(k, j, q[j]) for k, q in Q.items() for j in (0, -1)]; gap = [(k, round(min(math.dist(p, x) for k2, j2, x in ends if (k2, j2) != (k, j)) * 6, 2)) for k, j, p in ends]; ring[kind] = [g for g in gap if g[1] > .02]
    r['ring_gaps'] = ring
    X = [e for e in E if e['type'] == 'opening']; W = {e['id']: e for e in E if e['type'] == 'wall'}; got = [o['mid'] for o in D['openings'] if o['valid']]; n = 0; far = []
    for o in X:
        if o['host']['kind'] == 'ext': k = o['host']['edge']; a, b = F['outline'][k], F['outline'][(k + 1) % len(F['outline'])]
        else: p = W[o['host']['id']]['pts']; s = o['host'].get('seg', 0); a, b = p[s], p[s + 1]
        d = math.dist(a, b); q = [a[j] + (b[j] - a[j]) / d * o['u'] for j in (0, 1)]
        if o['host']['kind'] == 'ext':      # the outline is the outside face; the door sits in the middle of the wall's thickness
            O = F['outline']; s = 1 if area(O) > 0 else -1; q = [q[0] - (b[1] - a[1]) / d * s * F['wallT'] / 2, q[1] + (b[0] - a[0]) / d * s * F['wallT'] / 2]
        c = T(q); k = min((math.dist(c, g) * 6 for g in got), default=999); n += k <= 3; far.append((round(k, 1), o['id'])) if k > 3 else None
    r['openings_ref'] = len(X); r['openings_3in'] = n; r['openings_off'] = sorted(far, reverse=True)
    X = [e for e in E if e['type'] == 'furn']; left = list(D['furn']); n = 0; far = 0
    for e in X:
        ty = NAMES[e['fam']]; c = T(e['at']); best = min((g for g in left if g['type'] == ty[0] and (len(ty) < 2 or g['name'] == ty[1]) and abs(g['w'] - e['w'] / .0254) <= 1 and abs(g['d'] - e['d'] / .0254) <= 1), key=lambda g: math.dist(c, (g['cx'], g['cy'])), default=None)
        if not best: continue
        k = math.dist(c, (best['cx'], best['cy'])) * 6
        if k <= 12: left.remove(best); far += 1; n += k <= 3
    r['furn_ref'] = len(X); r['furn_3in'] = n; r['furn_12in'] = far; r['furn_extra'] = len(left); rows.append(r)
for r in rows: print(r)
json.dump(rows, open(S / 'tower-rows.json', 'w'), indent=1)
