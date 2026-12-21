"""BAY-05: where a row's openings can really stand, face to face, on every level they pass through. Evidence only; changes nothing.
Reads FILE.levels.json (bay05_dump.py) and works from raw wall coordinates, not from Stroom's own cut rule, so the two can be compared.

  python bay05_clear.py OUT/NAME.levels.json N [WIDTH_IN]      ->  OUT/NAME.clear-N.json

What counts as standing in the way, on each level the opening's height passes through:
  every other wall whose drawn body (its centre line widened by half its thickness each side, curves as their polyline) reaches the host
  wall's body or only touches a face; and every other opening already in the host wall. The host is the row's wall, and on another level
  every straight wall lying along the same line within half the host's thickness.
An opening fits where it lies wholly in the host on every level and meets nothing: touching a face is allowed, any overlap is not."""
import itertools, json, math, sys
from pathlib import Path
import numpy as np
EPS = 1e-6
def sub(a, b): return (a[0] - b[0], a[1] - b[1])
def dot(a, b): return a[0] * b[0] + a[1] * b[1]
def crs(a, b): return a[0] * b[1] - a[1] * b[0]
def clip(poly, k, sign, lim):      # keep the part where sign*coord[k] <= sign*lim
    out = []
    for i in range(len(poly)):
        p, q = poly[i], poly[(i + 1) % len(poly)]; fp, fq = sign * (p[k] - lim) <= EPS, sign * (q[k] - lim) <= EPS
        if fp: out.append(p)
        if fp != fq: t = (lim - p[k]) / (q[k] - p[k]); out.append((p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])))
    return out
def analyse(levels, n, width_in=None):
    L0 = levels[0]; ci = L0['cells_in']; rw = L0['rowWins']; host = L0['walls'][rw[0]['wall']]; P = host['P']
    A, B = P[0], P[-1]; Lh = math.dist(A, B); u = ((B[0] - A[0]) / Lh, (B[1] - A[1]) / Lh); nv = (-u[1], u[0]); th = host['T'] / 2
    loc = lambda p: (dot(sub(p, A), u), dot(sub(p, A), nv))
    w = (width_in / ci) if width_in else rw[0]['width']; sill, head = rw[0]['sill'], rw[0]['head']
    rowids = {o['id'] for o in rw}; zs = [L['elev'] for L in levels] + [1e9]
    used = [i for i in range(len(levels)) if zs[i] < head - EPS and zs[i + 1] > sill + EPS]
    domain, obst = [0.0, Lh], []
    for i in used:
        L = levels[i]; hosts = []
        for k, o in L['walls'].items():
            q = [loc(p) for p in o['P']]
            if len(q) == 2 and not o['curved'] and abs(q[0][1]) <= th + EPS and abs(q[1][1]) <= th + EPS and abs(q[0][1] - q[1][1]) < EPS: hosts.append((k, min(q[0][0], q[1][0]), max(q[0][0], q[1][0]), q[0][0] > q[1][0]))
        hosts = [h for h in hosts if h[2] > domain[0] + EPS and h[1] < domain[1] - EPS]
        if not hosts: return {'error': f'no host wall on level {i + 1}'}
        hosts.sort(key=lambda h: h[1]); run = [hosts[0][1], hosts[0][2]]
        for h in hosts[1:]:
            if h[1] <= run[1] + EPS: run[1] = max(run[1], h[2])
        domain = [max(domain[0], run[0]), min(domain[1], run[1])]
        hid = {h[0] for h in hosts}
        for k, o in L['walls'].items():
            if k in hid: continue
            q = [loc(p) for p in o['P']]; h = o['T'] / 2; lo, hi = None, None
            for a, b in zip(q, q[1:]):
                d = (b[0] - a[0], b[1] - a[1]); m = math.hypot(*d)
                if m < EPS: continue
                e = (-d[1] / m * h, d[0] / m * h); poly = [(a[0] + e[0], a[1] + e[1]), (b[0] + e[0], b[1] + e[1]), (b[0] - e[0], b[1] - e[1]), (a[0] - e[0], a[1] - e[1])]
                poly = clip(clip(poly, 1, 1, th), 1, -1, -th)
                if poly: x = [p[0] for p in poly]; lo = min(x) if lo is None else min(lo, min(x)); hi = max(x) if hi is None else max(hi, max(x))
            if lo is not None: obst.append({'what': k, 'kind': 'wall', 'level': i + 1, 'thick_in': o['thick'], 'from': lo, 'to': hi})
        inside = {o.get('inside') for o in L['ops'] if o.get('inside')}
        for o in L['ops']:
            if o['wall'] not in hid or o['id'] in rowids or o['id'] in inside or (o['door'] and o.get('inside') in rowids): continue
            if o['head'] + zs[i] <= sill + EPS or o['sill'] + zs[i] >= head - EPS: continue
            hw = next(h for h in hosts if h[0] == o['wall']); s0 = (hw[2] - o['s'] - o['width']) if hw[3] else hw[1] + o['s']
            obst.append({'what': o['id'], 'kind': 'door' if o['door'] else 'window', 'level': i + 1, 'from': s0, 'to': s0 + o['width']})
    # the union of what stands in the way, and the clear spans between
    iv = sorted([(max(domain[0], x['from']), min(domain[1], x['to'])) for x in obst if x['to'] >= domain[0] - EPS and x['from'] <= domain[1] + EPS])
    un = []
    for a, b in iv:
        if un and a <= un[-1][1] + EPS: un[-1][1] = max(un[-1][1], b)
        else: un.append([a, b])
    spans, at = [], domain[0]
    for a, b in un:
        if a > at + EPS: spans.append((at, a))
        at = max(at, b)
    if domain[1] > at + EPS: spans.append((at, domain[1]))
    def owner(x, side):      # what bounds a span at x
        c = [o for o in obst if abs((o['to'] if side == 0 else o['from']) - x) < 1e-4]
        return sorted({f"{o['what']} (L{o['level']})" for o in c}) or ['end of wall']
    bays = [{'from_in': a * ci, 'to_in': b * ci, 'clear_in': (b - a) * ci, 'fits': (b - a) >= w - EPS, 'slack_in': (b - a - w) * ci,
             'left_edge_range_in': [a * ci, (b - w) * ci] if (b - a) >= w - EPS else None, 'max_in_it': int(math.floor((b - a) / w + EPS)),
             'bounded_by': [owner(a, 0), owner(b, 1)]} for a, b in spans]
    fit = [b for b in bays if b['fits']]
    R = {'width_in': w * ci, 'n': n, 'levels_used': [i + 1 for i in used], 'wall_from_in': domain[0] * ci, 'wall_to_in': domain[1] * ci,
         'obstacles': [{**o, 'from_in': o['from'] * ci, 'to_in': o['to'] * ci} for o in obst], 'bays': bays,
         'max_one_per_bay': len(fit), 'max_any_spacing': sum(b['max_in_it'] for b in bays)}
    # covered length of [x, x+w] by what is in the way, or off the wall: C(x) is the covered length from the start
    knots = [domain[0] - 1e4, domain[0]]; vals = [1e4, 1e4]
    for a, b in un: knots += [a, b]; vals += [None, None]
    edges = sorted(set([domain[0], domain[1]] + [v for ab in un for v in ab]))
    def C(x):
        x = np.asarray(x, float); tot = np.clip(domain[0] - x, 0, None) * 0 + np.where(x < domain[0], -(domain[0] - x), 0.0)
        for a, b in un: tot = tot + np.clip(np.minimum(x, b) - a, 0, None)
        return tot + np.clip(x - domain[1], 0, None)
    def cover(x): return (C(np.asarray(x) + w) - C(x)) + np.clip(domain[0] - np.asarray(x), 0, None) * 2
    def over(x): return float(cover(x))
    def check(xs): return [{'from_in': x * ci, 'to_in': (x + w) * ci, 'overlap_in': round(over(x) * ci, 4)} for x in xs]
    R['check'] = check
    # equal spacing: left edges x, x+p, ..., p >= w (openings may touch each other: the most lenient case, so an impossibility is strong)
    D0, D1 = domain[0], domain[1]
    if n > 1 and (n * w) <= (D1 - D0) + EPS:
        dx, dp = 0.25 / ci, 0.05 / ci; pmax = (D1 - D0 - w) / (n - 1); ps = np.arange(w, pmax + dp / 2, dp); best = (1e9, None, None); feas = []
        for p in ps:
            xs = np.arange(D0, D1 - w - (n - 1) * p + dx / 2, dx)
            if not len(xs): continue
            V = np.max(np.stack([cover(xs + k * p) for k in range(n)]), axis=0); j = int(np.argmin(V))
            if V[j] < best[0]: best = (float(V[j]), float(xs[j]), float(p))
            if V[j] <= EPS: feas.append((float(p), float(xs[V <= EPS].min()), float(xs[V <= EPS].max())))
        lip = (dx / 2 + (n - 1) * dp / 2)
        R['equal'] = {'grid_in': [0.25, 0.05], 'least_worst_overlap_in': best[0] * ci, 'at': {'first_left_edge_in': best[1] * ci, 'pitch_in': best[2] * ci},
                      'lower_bound_in': max(0.0, (best[0] - lip)) * ci, 'proven_impossible': best[0] - lip > EPS, 'feasible_pitches': len(feas),
                      'example': ({'pitch_in': feas[len(feas) // 2][0] * ci, 'first_left_edge_in': feas[len(feas) // 2][1] * ci} if feas else None),
                      'pitch_range_in': ([feas[0][0] * ci, feas[-1][0] * ci] if feas else None), 'arches_at_best': check([best[1] + k * best[2] for k in range(n)])}
    else: R['equal'] = {'proven_impossible': True, 'why': 'n openings are wider than the wall'}
    # chosen spans, one in each: every choice of n of the spans it fits, the most even first (spread of the gaps between centres)
    if len(fit) >= n:
        ch = []
        for c in itertools.combinations(range(len(fit)), n):
            cs = [(fit[i]['from_in'] + fit[i]['to_in']) / 2 for i in c]; g = np.diff(cs); ch.append((float(g.max() - g.min()) if len(g) else 0.0, c))
        ch.sort(); c = ch[0][1]
        R['chosen'] = {'choices': len(ch), 'most_even': {'bays': [bays.index(fit[i]) + 1 for i in c], 'pitch_spread_in': ch[0][0],
                       'left_edges_in': [(fit[i]['from_in'] + fit[i]['to_in']) / 2 - w * ci / 2 for i in c], 'left_edge_ranges_in': [fit[i]['left_edge_range_in'] for i in c]}}
    else: R['chosen'] = None
    return R
if __name__ == '__main__':
    f = Path(sys.argv[1]); n = int(sys.argv[2]); wi = float(sys.argv[3]) if len(sys.argv) > 3 else None
    lv = json.loads(f.read_text()); R = analyse(lv, n, wi); chk = R.pop('check')
    rw = lv[0]['rowWins']; R['stroom_row_now'] = {'n': len(rw), 'arches': chk([o['s'] for o in rw]), 'engine_cut': [lv[0]['cut'].get(o['id']) for o in rw]}
    out = f.with_name(f.name.replace('.levels.json', f'.clear-{n}.json')); out.write_text(json.dumps(R, indent=1)); print(out.name)
