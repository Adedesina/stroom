"""Audit the 13-floor SEDIMENT benchmark against its reference, floor by floor and the roof, bottom to top.

  REF=.../SEDIMENT.floorform.json SCRATCH=/some/empty/dir python tests/bench/audit_tower.py PROJECT.json [--out docs/deficiencies/sediment-tower]

It imports the project file into a clean browser (the file itself is never written), reads what Stroom solved on every level,
and compares it with the reference. Every line ends up present, missing, incorrect or unverified. Lines marked 'design' are
true of the reference too: they are the architect's to decide, so they are listed and never repaired here. Tolerances are
fixed below and are the ones measure_tower.py has used from the start."""
import json, math, os, re, subprocess, sys, time
from collections import Counter
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT = Path(__file__).resolve().parents[2]; REF = json.load(open(os.environ['REF']))['model']; S = Path(os.environ['SCRATCH']); S.mkdir(parents=True, exist_ok=True)
SRC = Path(sys.argv[1]).resolve(); OUT = ROOT / (sys.argv[sys.argv.index('--out') + 1] if '--out' in sys.argv else 'docs/deficiencies/sediment-tower')
C = 1 / .0254 / 6; T = lambda p: ((p[0] + 16) * C, (58 - p[1]) * C); IN = lambda m: m / .0254
TOL = {'place': 3, 'thick': 1, 'height': 1, 'radius': 1, 'tangent_deg': 1, 'glass': .25}
PARTS = ['Floor', 'Atrium', 'Stairs', 'Lifts', 'Structure', 'Facade', 'Interiors', 'Openings', 'Furniture', 'Terraces', 'Programs', 'Roof']
JS = re.search(r"u\.read\('(\(\{state: .*?\}\))'\)", (ROOT / 'tests/bench/sediment_tower.py').read_text()).group(1)
MORE = '''() => { const A = __rg.A, st = __rg.stack, l = st.levels[st.cur], plan = (p) => ({ id: p.id, outline: p.outline, width: p.width, shape: p.shape });
  return { slabT: l.slab, over: l.over, stairs: (l.stairPlans || []).map(plan), lifts: (l.lifts || []).map((x) => ({ ...plan(x.pl || x), stop: (x.pl || x).stop, skip: (x.pl || x).skip })),
    opens: l.opens, rooms: A.rooms.map((r) => ({ name: r.name, tag: r.tag, sf: r.area, open: !!r.open, out: !!r.out, said: !!r.said })),
    glass: [...A.doors, ...A.wins].filter((g) => g.strays != null).map((g) => ({ wall: g.wall, strays: g.strays, step: g.step, glaze: g.glaze })),
    guards: Object.values(__rg.state.walls).filter((w) => w.kind === 'guard').length, marks: A.checks.map((c) => [c.level, c.rule, c.msg]) } }'''


def collect():
    srv = subprocess.Popen([sys.executable, 'tools/serve.py', '8834'], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(1.5)
    try:
        with sync_playwright() as pw:
            b = pw.chromium.launch(channel='chrome', headless=True); p = b.new_page(viewport={'width': 1600, 'height': 1000}); err = []; p.on('pageerror', lambda e: err.append(str(e)))
            p.goto('http://127.0.0.1:8834/?old'); p.wait_for_function('window.__rg && window.__rg.A'); p.set_input_files('#file', str(SRC))
            p.wait_for_function(f"__rg.project.levelOrder.length === {len(REF['levels'])}", timeout=120000); out = []
            for L, i in zip(REF['levels'], p.evaluate('__rg.project.levelOrder')):
                p.click(f'[data-level="{i}"]'); p.wait_for_function(f"__rg.project.activeLevel === '{i}'"); p.wait_for_timeout(600)
                d = p.evaluate(JS); json.dump(d, open(S / f"tower-{L['id']}.json", 'w')); out.append({**d, **p.evaluate(MORE)})
            roof = p.evaluate('({rings: __rg.stack.roof, slab: __rg.stack.levels.at(-1).over})'); b.close(); return out, roof, err
    finally: srv.terminate()


def off(q, P):
    best = (1e9, None)
    for a, c in zip(P, P[1:]):
        d = (c[0] - a[0], c[1] - a[1]); n = d[0] ** 2 + d[1] ** 2 or 1; k = max(0, min(1, ((q[0] - a[0]) * d[0] + (q[1] - a[1]) * d[1]) / n)); m = math.dist(q, (a[0] + d[0] * k, a[1] + d[1] * k)) * 6
        if m < best[0]: best = (m, None)
    return best[0]


def inside(q, R):
    t = False
    for a, b in zip(R, R[1:] + R[:1]):
        if (a[1] > q[1]) != (b[1] > q[1]) and q[0] < (b[0] - a[0]) * (q[1] - a[1]) / (b[1] - a[1]) + a[0]: t = not t
    return t


def area(R): return abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(R, R[1:] + R[:1]))) / 2


def corners(o):
    """each rounded corner of a reference outline: centre, the two tangent points and the middle of the arc, in Stroom cells"""
    P = [T(p) for p in o['outline']]; n = len(P); out = []
    for k, r in enumerate(o['radius']):
        if not r: continue
        p, a, b = P[k], P[k - 1], P[(k + 1) % n]; u = [(a[j] - p[j]) / math.dist(a, p) for j in (0, 1)]; v = [(b[j] - p[j]) / math.dist(b, p) for j in (0, 1)]
        half = math.acos(max(-1, min(1, u[0] * v[0] + u[1] * v[1]))) / 2; R = r * C; t = R / math.tan(half); w = [u[j] + v[j] for j in (0, 1)]; m = math.hypot(*w); w = [x / m for x in w]; d = R / math.sin(half)
        out.append({'k': k, 'R': IN(r), 'centre': [p[j] + w[j] * d for j in (0, 1)], 'ta': [p[j] + u[j] * t for j in (0, 1)], 'tb': [p[j] + v[j] * t for j in (0, 1)], 'mid': [p[j] + w[j] * (d - R) for j in (0, 1)], 'u': u, 'v': v})
    return out


def ring_of(o, inset=0):
    """a reference outline with its corners rounded, every quarter-round as 24 steps; inset (m) moves it in to the middle of the wall"""
    cs = {c['k']: c for c in corners(o)}; out = []; P = [T(p) for p in o['outline']]; mid = [sum(p[j] for p in P) / len(P) for j in (0, 1)]
    for k, p in enumerate(P):
        if k not in cs: out.append(p); continue
        c = cs[k]; r = c['R'] / 6 - inset * C; a, b = ([c[t][j] - c['centre'][j] for j in (0, 1)] for t in ('ta', 'tb')); a0 = math.atan2(a[1], a[0]); d = (math.atan2(b[1], b[0]) - a0 + math.pi) % (2 * math.pi) - math.pi
        out += [(c['centre'][0] + r * math.cos(a0 + d * n / 24), c['centre'][1] + r * math.sin(a0 + d * n / 24)) for n in range(25)]
    return out + out[:1]


def blocked():
    """openings the reference itself puts across another wall, and those it leaves under 2 in beside (reconcile_openings.py)"""
    t = subprocess.run([sys.executable, str(ROOT / 'tests/bench/reconcile_openings.py')], env={**os.environ, 'SCRATCH': str(S)}, check=True, capture_output=True, text=True).stdout
    return {(x.split()[0], x.split()[1]): x.rsplit('|', 1)[1].strip() for x in t.splitlines() if '|' in x}


def arc_of(c, paths):
    """the drawn corner nearest a reference corner: worst distance from the true arc, radius, and the kink where it meets the straight walls"""
    near = [q for q in paths.values() if len(q) > 4 and min(math.dist(x, c['mid']) for x in q) * 6 < 6]
    if not near: return None
    q = min(near, key=lambda q: off(c['mid'], q)); a, m, b = q[0], q[len(q) // 2], q[-1]
    A = math.dist(a, m); B = math.dist(m, b); D = math.dist(a, b); k = abs((m[0] - a[0]) * (b[1] - a[1]) - (m[1] - a[1]) * (b[0] - a[0])); R = A * B * D / (2 * k) * 6 if k else math.inf
    def kink(e, first, second, third):        # the arc's own direction at its end (from its first three points), against the straight wall there
        s = min((c['ta'], c['u']), (c['tb'], c['v']), key=lambda t: math.dist(t[0], e))[1]
        d1 = math.atan2(second[1] - first[1], second[0] - first[0]); d2 = math.atan2(third[1] - second[1], third[0] - second[0]); turn = (d2 - d1 + math.pi) % (2 * math.pi) - math.pi
        l1, l2 = math.dist(first, second), math.dist(second, third); g = d1 - turn * l1 / (l1 + l2); x = math.degrees(abs((g - math.atan2(s[1], s[0]) + math.pi) % (2 * math.pi) - math.pi)); return min(x, 180 - x)
    ids = [i for i, x in paths.items() if x is q]
    return {'id': ids[0], 'mid': off(c['mid'], q), 'radius': R, 'kink': max(kink(a, *q[:3]), kink(b, *q[::-1][:3]))}


def main():
    lv, roof, err = collect(); subprocess.run([sys.executable, str(ROOT / 'tests/bench/measure_tower.py')], env={**os.environ, 'SCRATCH': str(S)}, check=True, stdout=subprocess.DEVNULL)
    M = {r['level']: r for r in json.load(open(S / 'tower-rows.json'))}; F = REF['floors']; E = REF['elements']; order = [l['id'] for l in REF['levels']]; rows = []; why = blocked()
    def say(level, part, what, status, detail='', kind='geometry'): rows.append({'level': level, 'part': part, 'what': what, 'status': status, 'detail': detail, 'kind': kind})
    def near(level, part, what, d, tol, text, kind='geometry'): say(level, part, what, 'present' if d <= tol else 'incorrect', text, kind)
    walls = {i: [e for e in E if e['type'] == 'wall' and e['level'] == i] for i in order}
    cols = {i: [[sum(p[j] for p in e['pts']) / 2 for j in (0, 1)] for e in walls[i] if len(e['pts']) == 2 and .3 <= e['t'] and abs(math.dist(*e['pts']) - e['t']) < .02] for i in order}
    prev = None
    for n, (L, D) in enumerate(zip(REF['levels'], lv)):
        i = L['id']; m = M[i]; P = D['paths']; fl = F[i]; mine = [e for e in E if e.get('level') == i]; W0 = D['state']['walls']
        # floor
        near(i, 'Floor', 'Floor to floor', abs(IN(L['height']) - D['level']), TOL['height'], f"{IN(L['height']):.1f} in, drawn {D['level']}")
        near(i, 'Floor', 'Slab thickness', abs(IN(L['slabT']) - D['slabT']), TOL['thick'], f"{IN(L['slabT']):.1f} in, drawn {D['slabT']}")
        near(i, 'Floor', 'Floor edge', m['outline_worst'], TOL['place'], f"{m['outline_worst']} in at worst")
        # atrium
        big = [e for e in walls[i] if e['pts'][0] == e['pts'][-1] and len(e['pts']) > 100]; void = [r for r in D['rooms'] if r['open'] and r['sf'] > 400]
        if big:
            R = [T(p) for p in big[0]['pts'][:-1]]; near(i, 'Atrium', 'Edge of the opening', m['atrium_worst'], TOL['place'], f"{m['atrium_worst']} in at worst"); ref_sf = area(R) / 4
            if n == 0 or not void: say(i, 'Atrium', 'No floor inside it', 'incorrect', 'drawn with a floor')
            else: near(i, 'Atrium', 'No floor inside it', abs(void[0]['sf'] - ref_sf) / ref_sf * 100, 5, f"open {void[0]['sf']:.0f} sf, reference {ref_sf:.0f} sf")
            if prev: say(i, 'Atrium', 'Lines up with the opening below', 'present' if sum(inside(q, prev) for q in R) / len(R) > .5 else 'unverified', f"{sum(inside(q, prev) for q in R) / len(R) * 100:.0f}% of its edge is over the opening below: the opening widens or steps as drawn in the reference", 'design')
            prev = R
        else: prev = None
        # stairs and lifts
        for s in (e for e in E if e['type'] == 'stair'):
            a, b = order.index(s['from']), len(order) - 1 if s['to'] == 'top' else order.index(s['to'])
            if a <= n < b:
                best = min(D['stairs'], key=lambda d: min(math.dist(T(s['at']), q) for q in d['outline']), default=None); k = min(math.dist(T(s['at']), q) for q in best['outline']) * 6 if best else 1e9
                if k > 24: say(i, 'Stairs', f"Stair {s['id']} up to {order[n + 1]}", 'missing')
                else: near(i, 'Stairs', f"Stair {s['id']} up to {order[n + 1]}", max(k, abs(best['width'] - IN(s['width']))), TOL['place'], f"{k:.1f} in from its place, {best['width']} in wide (reference {IN(s['width']):.0f})")
        if n < len(order) - 1 and not any(order.index(s['from']) <= n < (len(order) - 1 if s['to'] == 'top' else order.index(s['to'])) for s in E if s['type'] == 'stair'):
            if D['stairs']: say(i, 'Stairs', f'A stair from {i} to {order[n + 1]}', 'present', f"{len(D['stairs'])} drawn, by the owner's decision of 19 Dec 2026; the reference has none here", 'design')
            else: say(i, 'Stairs', f'A stair from {i} to {order[n + 1]}', 'missing', 'the reference has none either: two stairs stop here and two others start one level up, so there is no way out by stair from the floors above', 'design')
        for s in (e for e in E if e['type'] == 'lift'):
            mid = lambda d: [sum(q[j] for q in d['outline']) / 4 for j in (0, 1)]; best = min(D['lifts'], key=lambda d: math.dist(T(s['at']), mid(d)), default=None)
            if not best: say(i, 'Lifts', f"Lift {s['mark']}", 'missing'); continue
            k = math.dist(T(s['at']), mid(best)) * 6; near(i, 'Lifts', f"Lift {s['mark']}: place", k, TOL['place'], f'{k:.1f} in from its place')
            want = i not in s['noStop']; say(i, 'Lifts', f"Lift {s['mark']}: {'stops' if want else 'passes'} here", 'present' if bool(best['stop']) == want else 'incorrect', '' if bool(best['stop']) == want else f"drawn as {'stopping' if best['stop'] else 'passing'}")
        # structure: columns drawn, and what carries them
        if cols[i]:
            got = [T(c) for c in cols[i]]; hit = sum(any(off(c, q) <= TOL['place'] for q in P.values()) for c in got); say(i, 'Structure', f'{len(got)} columns', 'present' if hit == len(got) else 'missing', f'{hit} of {len(got)} drawn within {TOL["place"]} in')
            if n:
                b = order[n - 1]; ring = F[b]['outline'] + F[b]['outline'][:1]; air = [c for c in cols[i] if not any(math.dist(c, x) <= .5 for x in cols[b]) and not any(off(T(c), [T(p) for p in w['pts']]) <= 12 for w in walls[b]) and off(T(c), [T(p) for p in ring]) > 12]
                if air: say(i, 'Structure', 'Columns that stand on something below', 'unverified', f"{len(air)} of {len(got)} have no column or wall under them on {b}: they need a transfer structure, or to move", 'design')
        if n:
            c = sum(1 for x in D['marks'] if 'cantilever' in x[2])
            if c: say(i, 'Structure', 'Floor past the level below', 'unverified', f'{c} walls stand on a floor that reaches past the level below; the reference gives no structure for it', 'design')
        # facade
        half = fl['wallT'] / 2
        mids = [((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) for a, b in zip(fl['outline'], fl['outline'][1:] + fl['outline'][:1])]; face = [abs(off(T(q), p) - (IN(fl['wallT'] / 2))) for q in mids for p in [min(P.values(), key=lambda p: off(T(q), p))]]
        near(i, 'Facade', 'Outer walls in place', max(face), TOL['place'], f"{max(face):.1f} in off at worst")
        near(i, 'Facade', 'Outer walls close', max((g[1] for v in m['ring_gaps'].values() for g in v), default=0), .02, 'no gaps' if not any(m['ring_gaps'].values()) else str(m['ring_gaps']))
        inner = {**fl, 'outline': fl['outline']}
        for name, o, shift in (('Wall corner', inner, half), ('Terrace corner', fl.get('slab'), .0254)):
            for c in corners(o) if o else []:
                # the reference draws the outside face; Stroom draws the middle of the wall (or of the 2 in guard), half its thickness further in
                t = IN(shift); q = dict(c); x = [c['centre'][j] - c['mid'][j] for j in (0, 1)]; z = math.hypot(*x); q['mid'] = [c['mid'][j] + x[j] / z * t / 6 for j in (0, 1)]
                a = arc_of(q, P); want = c['R'] - t; label = f"{name} {'BL BR TR TL'.split()[c['k']]}"
                if not a: say(i, 'Facade' if o is inner else 'Terraces', label, 'missing', 'no curved wall there'); continue
                A, mid = a, a['mid']
                ok = mid <= 1 and abs(A['radius'] - want) <= TOL['radius'] and A['kink'] <= TOL['tangent_deg']; say(i, 'Facade' if o is inner else 'Terraces', label, 'present' if ok else 'incorrect', f"radius {A['radius']:.2f} in (reference {want:.2f}), middle {mid:.2f} in off, {A['kink']:.2f}° off tangent")
        gl = [g for g in D['glass'] if g['glaze'] != 'flat']
        if 'curtain' in fl['edges']: near(i, 'Facade', 'Curved glass stays on the arc', max((g['strays'] for g in gl), default=99), TOL['glass'], f"{max((g['strays'] for g in gl), default=0):.2f} in off at worst, panels up to {max((g['step'] for g in gl), default=0):.0f} in along the wall"); say(i, 'Facade', 'Panel widths', 'unverified', 'the reference has no mullion layout: the 60 in default is Stroom’s', 'design')
        # interiors, openings, furniture
        say(i, 'Interiors', f"{m['walls_ref']} walls", 'present' if m['walls_3in'] == m['walls_ref'] else 'incorrect', f"{m['walls_3in']} within {TOL['place']} in" + (f"; worst {m['missed'][0][0]} in ({m['missed'][0][1]})" if m['missed'] else ''))
        RW = [[T(p) for p in w['pts']] for w in walls[i]] + [ring_of(fl, 0 if 'solid' in fl['edges'] and not fl['radius'][0] else half)] + ([ring_of(fl['slab'], .0254)] if fl.get('slab') else []); stray = [x for q in P.values() for x in [min(max(off(p, r) for p in q) for r in RW)] if x > TOL['place'] + (IN(half) if not fl['radius'][0] else 0)]
        say(i, 'Interiors', 'No walls the reference does not have', 'incorrect' if stray else 'present', f"{len(stray)}, up to {max(stray):.1f} in from any reference wall" if stray else '')
        if m['openings_ref']:
            w = Counter(why.get((i, x[1]), '??') for x in m['openings_off']); say(i, 'Openings', 'Doors and windows', 'incorrect' if w['??'] else 'present', f"{m['openings_3in']} of {m['openings_ref']} within {TOL['place']} in" + (f"; {w['??']} off with no reason in the reference" if w['??'] else ''))
            if w['overlaps a wall']: say(i, 'Openings', 'Doors the reference runs into another wall', 'incorrect', f"{w['overlaps a wall']}, drawn {min(x[0] for x in m['openings_off'] if why.get((i, x[1])) == 'overlaps a wall')} to {max(x[0] for x in m['openings_off'] if why.get((i, x[1])) == 'overlaps a wall')} in away, clear of it", 'design')
            if w['under 2 in beside it']: say(i, 'Openings', 'Doors with under 2 in of wall beside them', 'incorrect', f"{w['under 2 in beside it']}, moved 45 to 47 in to the next free wall (waits for the owner's decision on the 2 in rule)", 'design')
        shut = [x[2].split(' has no')[0] for x in D['marks'] if x[1] == 'roomDoor']; baths = [x for x in shut if x.startswith(('Bath', 'Half', 'Shower'))]
        if baths: say(i, 'Openings', 'A door into every bathroom', 'missing', f'{len(baths)} bathrooms have no door; the reference has none either', 'design')
        if len(shut) > len(baths): say(i, 'Openings', 'A way into every other room', 'missing', f"{len(shut) - len(baths)} rooms or shafts closed on all sides: {', '.join(x for x in shut if x not in baths)[:90]}", 'design')
        if m['furn_ref']:
            say(i, 'Furniture', f"{m['furn_ref']} pieces", 'present' if m['furn_3in'] == m['furn_ref'] and not m['furn_extra'] else 'incorrect', f"{m['furn_3in']} within {TOL['place']} in, {m['furn_extra']} extra")
            clash = Counter('overlap' if ' overlaps ' in x[2] else 'cut' for x in D['marks'] if ' overlaps ' in x[2] or 'inside a wall' in x[2])
            if clash: say(i, 'Furniture', 'Pieces clear of each other and of walls', 'incorrect', f"{clash['overlap']} overlap another piece, {clash['cut']} stand partly in a wall; they are placed as in the reference", 'design')
            king = sum(e.get('fam') == 'bedK' for e in mine)
            if king: say(i, 'Furniture', f'{king} king beds', 'present', 'drawn at king size, but Stroom calls them Queen bed', 'editor')
        else: say(i, 'Furniture', 'Furniture', 'missing', 'the reference has none on this level', 'design')
        # terraces
        if fl.get('slab'):
            t = [r for r in D['rooms'] if r['out']]; say(i, 'Terraces', 'Outdoor floor behind a guard', 'present' if t and D['guards'] else 'missing', f"{sum(r['sf'] for r in t):.0f} sf, {D['guards']} guard walls")
        # programs
        title = re.search(r'\((.*)\)', L['name']); want = [w.strip() for w in re.split(r'[,+:]', title.group(1)) if w.strip() and w.strip() != 'ground'] if title else []; names = ' '.join(r['name'].lower() for r in D['rooms'])
        for w in want:
            ok = re.sub('s$', '', w) in names or (w == 'hotel' and 'bedroom' in names); say(i, 'Programs', w.capitalize(), 'present' if ok else 'missing', f"{sum(r['tag'] == 'Bedroom' for r in D['rooms'])} bedrooms" if ok and w == 'hotel' else 'named in the reference’s title only: no room there is marked for it', 'geometry' if ok else 'design')
    # roof
    top = REF['levels'][-1]['id']; O = F[top]; mids = [((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) for a, b in zip([T(p) for p in O['outline']], [T(p) for p in O['outline'][1:] + O['outline'][:1]])]      # the reference roofs the rooms, not the terrace
    near('Roof', 'Roof', 'Thickness', abs(IN(REF['roofT']) - roof['slab']), TOL['thick'], f"{IN(REF['roofT']):.1f} in, drawn {roof['slab']}")
    if roof['rings']:
        w = max(min(off(q, r + r[:1]) for r in roof['rings']) for q in mids); near('Roof', 'Roof', 'Edge', w, TOL['place'], f'{w:.1f} in off at worst; like the reference it covers the rooms and not the {top} terrace')
        sign = lambda r: sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(r, r[1:] + r[:1])) > 0; hole = len({sign(r) for r in roof['rings']}) > 1; say('Roof', 'Roof', 'Atrium at the roof', 'unverified', f"drawn {'open' if hole else 'closed'}; the reference does not say whether it is open, glazed or closed", 'design')
    else: say('Roof', 'Roof', 'Roof slab', 'missing')
    for w in ('Way onto the roof', 'Parapet or guard', 'Plant and lift overrun'): say('Roof', 'Roof', w, 'missing', 'not in the reference', 'design')
    n = Counter(r['status'] for r in rows); ours = [r for r in rows if r['status'] in ('missing', 'incorrect') and r['kind'] != 'design']
    OUT.mkdir(parents=True, exist_ok=True); json.dump({'project': SRC.name, 'tolerances': TOL, 'totals': n, 'page_errors': err, 'rows': rows}, open(OUT / 'audit.json', 'w'), indent=1, ensure_ascii=False)
    levels = order + ['Roof']; md = ['# SEDIMENT, floor by floor', '', '<!-- written by tests/bench/audit_tower.py: run it again instead of editing this -->', '', f"{n['present']} present · {n['missing']} missing · {n['incorrect']} incorrect · {n['unverified']} unverified. {len(ours)} of these are Stroom's to fix; the rest are the same in the reference and are design decisions.", '', f"Tolerances: {TOL['place']} in for position, {TOL['radius']} in for a corner radius, {TOL['tangent_deg']}° for a tangent, {TOL['glass']} in for glass off its curve.", '', '✓ present · ✗ missing · ! incorrect · ? unverified (the worst line of each kind counts)', '', '| | ' + ' | '.join(PARTS) + ' |', '|---' * (len(PARTS) + 1) + '|']
    rank = {'missing': '✗', 'incorrect': '!', 'unverified': '?', 'present': '✓'}
    for l in levels: md.append(f'| **{l}** | ' + ' | '.join(next((v for k, v in rank.items() if any(r['level'] == l and r['part'] == p and r['status'] == k for r in rows)), '') for p in PARTS) + ' |')
    for title, pick in (('To fix in the drawing or the editor', ours), ('For the architect to decide', [r for r in rows if r['kind'] == 'design' and r['status'] != 'present'])):
        md += ['', f'## {title}', '']; seen = {}
        for r in pick: seen.setdefault((r['part'], r['what'] if not r['what'][0].isdigit() else re.sub(r'^\d+ ', '', r['what'])), []).append(r)
        md += [f"- **{p}: {w}** ({rs[0]['status']}): " + '; '.join(f"{r['level']}" + (f" {r['detail']}" if r['detail'] and (len(rs) == 1 or len({x['detail'] for x in rs}) > 1) else '') for r in rs) + (f". {rs[0]['detail']}" if len(rs) > 1 and len({x['detail'] for x in rs}) == 1 and rs[0]['detail'] else '') for (p, w), rs in seen.items()] or ['Nothing.']
    (OUT / 'audit.md').write_text('\n'.join(md) + '\n'); print(dict(n), 'ours:', len(ours), 'page errors:', err)


main()
