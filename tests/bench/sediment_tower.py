"""Benchmark: the whole of SEDIMENT, 13 floors, each drawn from its own reference level by mouse and keyboard in one
browser profile. LEVELS=1-3 python sediment_tower.py continues the tower that is already there; FRESH=1 starts again.
North is up in both: the reference measures y up, Stroom down."""
import sys, json, math, subprocess, time, os, shutil
from pathlib import Path
from collections import defaultdict
from playwright.sync_api import sync_playwright
sys.path.insert(0, str(Path(__file__).parent)); from user import User, lint
lint(__file__)
ROOT = Path(__file__).resolve().parents[2]; PORT = int(os.environ.get('PORT', 8823)); SCR = Path(os.environ['SCRATCH']); OUT = ROOT / 'docs/deficiencies/sediment-tower'; OUT.mkdir(parents=True, exist_ok=True)
M = json.load(open(os.environ['REF']))['model']; Ls = [l['id'] for l in M['levels']]; C = 1 / 0.1524; X0, Y1 = -16, 58
T = lambda p: ((p[0] - X0) * C, (Y1 - p[1]) * C)
lo, hi = (os.environ.get('LEVELS', '1-13').split('-') * 2)[:2]; DO = range(int(lo) - 1, int(hi))
BY = defaultdict(lambda: defaultdict(list))
for e in M['elements']: BY[e.get('level') or 'all'][e['type']].append(e)
IDS = {e['id']: e for e in M['elements']}
IN = lambda m: round(m / 0.0254 * 4) / 4
NAMES = {'night': ('block', 'Nightstand', 24), 'dresser': ('block', 'Dresser', 32), 'wardrobe': ('wardrobe',), 'desk': ('desk',), 'wc': ('toilet',), 'lav': ('vanity',), 'shower36': ('shower',), 'bedQ': ('bed_queen',), 'bedK': ('bed_queen',), 'armchair': ('armchair',), 'tub': ('tub',), 'sofa': ('sofa',), 'dining4': ('dining4',)}


def turn(p):
    return max([0] + [abs((math.atan2(c[1] - b[1], c[0] - b[0]) - math.atan2(b[1] - a[1], b[0] - a[0]) + math.pi) % (2 * math.pi) - math.pi) for a, b, c in zip(p, p[1:], p[2:])])


def inset(O, t):
    """the outline's centre line, half the wall inside it"""
    n = len(O); s = 1 if sum(O[i][0] * O[(i + 1) % n][1] - O[(i + 1) % n][0] * O[i][1] for i in range(n)) > 0 else -1; L = []
    for i in range(n):
        a, b = O[i], O[(i + 1) % n]; d = math.dist(a, b); nx, ny = -(b[1] - a[1]) / d * s, (b[0] - a[0]) / d * s
        L.append(((a[0] + nx * t / 2, a[1] + ny * t / 2), ((b[0] - a[0]) / d, (b[1] - a[1]) / d)))
    out = []
    for i in range(n):
        (p, u), (q, v) = L[i - 1], L[i]; k = u[0] * v[1] - u[1] * v[0]; r = ((q[0] - p[0]) * v[1] - (q[1] - p[1]) * v[0]) / k; out.append((p[0] + u[0] * r, p[1] + u[1] * r))
    return out


def rounded(O, R):
    """[('line', a, b) | ('arc', a, mid, b)] round a rectangle with a radius per corner"""
    n = len(O); cut = []
    for i in range(n):
        p, a, b = O[i], O[i - 1], O[(i + 1) % n]; r = R[i]; ua = [(a[k] - p[k]) / math.dist(a, p) for k in (0, 1)]; ub = [(b[k] - p[k]) / math.dist(b, p) for k in (0, 1)]
        s = [p[k] + ua[k] * r for k in (0, 1)]; e = [p[k] + ub[k] * r for k in (0, 1)]; c = [p[k] + (ua[k] + ub[k]) * r for k in (0, 1)]; m = [c[k] - (ua[k] + ub[k]) * r / math.sqrt(2) for k in (0, 1)]; cut.append((s, m, e, r))
    out = []
    for i in range(n):
        out.append(('line', cut[i][2], cut[(i + 1) % n][0]))
        if cut[(i + 1) % n][3] > 0.01: out.append(('arc',) + cut[(i + 1) % n][:3])
    return out


def along(p, N):
    """N points round a loop, closer together where it bends: evenly spaced ones cut across a tight bend"""
    n = len(p); tot = sum(math.dist(p[i], p[i - 1]) for i in range(n)); w = []
    for i in range(n):
        a, b, c = p[i - 1], p[i], p[(i + 1) % n]; w.append(math.dist(a, b) / tot + abs((math.atan2(c[1] - b[1], c[0] - b[0]) - math.atan2(b[1] - a[1], b[0] - a[0]) + math.pi) % (2 * math.pi) - math.pi) / (2 * math.pi))
    s = sum(w); out = []; run = 0
    for q, k in zip(p, w):
        run += k
        if run * N / s >= len(out) + .5: out.append(q)
    return out


def off(q, P):
    b = 1e9
    for a, c in zip(P, P[1:]):
        d = (c[0] - a[0], c[1] - a[1]); L = d[0] ** 2 + d[1] ** 2 or 1; k = max(0, min(1, ((q[0] - a[0]) * d[0] + (q[1] - a[1]) * d[1]) / L)); b = min(b, math.dist(q, (a[0] + d[0] * k, a[1] + d[1] * k)))
    return b * 6


PROFILE = Path(os.environ.get('PROFILE', SCR / 'tower-profile'))
if os.environ.get('FRESH') and PROFILE.exists(): shutil.rmtree(PROFILE)
srv = subprocess.Popen(['python3', str(ROOT / 'tools/serve.py'), str(PORT)], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); time.sleep(2)
try:
    with sync_playwright() as pw:
        ctx = pw.chromium.launch_persistent_context(str(PROFILE), channel='chrome', headless=True, viewport={'width': 1440, 'height': 900}, accept_downloads=True); pg = ctx.pages[0]
        u = User(pg, OUT); pg.goto(f'http://127.0.0.1:{PORT}/?old'); pg.wait_for_function('window.__rg && window.__rg.A')
        count = lambda: u.read('({walls: Object.keys(window.__rg.state.walls).length, doors: Object.keys(window.__rg.state.doors).length, wins: Object.keys(window.__rg.state.wins).length, furn: Object.keys(window.__rg.state.furn).length, rooms: window.__rg.A.rooms.length})')
        SAFE = (330, 140, 1070, 740)

        def near(p, sc=40):
            """bring a plan point into the open middle of the canvas, at a given scale: pinch and two-finger scroll"""
            for _ in range(40):
                s = u.scale()
                if abs(math.log(sc / s)) < .05: break
                pg.mouse.move(700, 440); pg.mouse.wheel(0, max(-600, min(600, -math.log(sc / s) / .0015)) if abs(math.log(sc / s) / .0015) >= 40 else math.copysign(40, -math.log(sc / s))); u.n['wheel'] += 1
            for _ in range(60):
                x, y = u.scr(*p)
                if SAFE[0] < x < SAFE[2] and SAFE[1] < y < SAFE[3]: return
                pg.mouse.move(700, 440); pg.mouse.wheel(max(-3000, min(3000, x - 700)) if abs(x - 700) > 1 else 1, max(-3000, min(3000, y - 440))); u.n['wheel'] += 1
        tap = lambda p: (near(p), u.click(*p))

        def kind(k, t):
            """what the wall tool draws, and how thick"""
            if u.read('window.__rg.ui.wallKind || "wall"') != k: u.css(f'[data-dk="{k}"]')
            if u.read('document.getElementById("dkT").value') != f'{t:g}': pg.fill('#dkT', f'{t:g}'); pg.press('#dkT', 'Enter'); u.n['keys'] += 4

        def line(a, b, k='wall', t=4.75):
            """click the start, point along it, type the length and the angle"""
            if u.read('window.__rg.ui.tool') != 'wall': u.key('w')
            kind(k, t); A_, d, an = T(a), math.dist(a, b), math.degrees(math.atan2(b[1] - a[1], b[0] - a[0])) % 360
            tap(A_); u.type(f'{d:.4f}m<{an:.3f}'); u.key('Enter'); u.key('Escape')
            if u.read('!!window.__rg.ui.chain'): u.key('Escape')

        def curve(pts, k='wall', t=4.75, closed=False, free=False):
            if u.read('window.__rg.ui.tool') != 'curve': u.key('c')
            kind(k, t)
            if free: pg.keyboard.down('Alt')      # Alt: no catching on the walls it passes
            for p in pts: tap(T(p)); time.sleep(.02)
            if free: pg.keyboard.up('Alt')
            if closed: tap(T(pts[0]))
            elif u.read('!!window.__rg.ui.chain'): u.key('Enter')
            if u.read('!!window.__rg.ui.chain'): u.key('Escape')

        def quarter(w):
            """a rounded corner: its ends catch on the walls they join, its middle is free of them"""
            a, m, b = (T(w['pts'][j]) for j in (0, 3, 6))
            if u.read('window.__rg.ui.tool') != 'curve': u.key('c')
            kind('wall', IN(w['t'])); near(m, 90); u.click(*a); time.sleep(.45); pg.keyboard.down('Alt'); u.click(*m); time.sleep(.45); u.click(*b); pg.keyboard.up('Alt')
            if u.read('!!window.__rg.ui.chain'): u.key('Enter')
            if u.read('!!window.__rg.ui.chain'): u.key('Escape')

        def edge(i, what, O, R, k, t):
            for s in rounded(O, R): line(s[1], s[2], k, t) if s[0] == 'line' else curve(s[1:], k, t)

        pick = lambda n, N: sorted({round(i * (n - 1) / (N - 1)) for i in range(N)})

        def build(i):
            L = Ls[i]; F = M['floors'][L]; W = BY[L]['wall']; n0 = None
            def level():
                if i:
                    if u.read('window.__rg.project.levelOrder.length') <= i: u.css('#lvAdd')
                    ids = u.read('window.__rg.project.levelOrder'); u.css(f'[data-level="{ids[i]}"]')
                    u.key('v'); u.key('Escape'); u.key('Meta+a'); u.key('Delete')
                    u.key('Escape')
                elif u.read('!document.getElementById("start").hidden'):
                    u.css('#startQ'); u.type('110 E High St, Oxford, OH'); u.css('#startGo'); pg.wait_for_function('window.__rg.ui.siteGeo || !document.getElementById("startGo").disabled', timeout=90000); pg.wait_for_timeout(800); print('site says:', u.read('document.getElementById("startMsg").innerText'), '|', u.toast()); u.shot('L1-site')
                else: u.css(f'[data-level="{u.read("window.__rg.project.levelOrder[0]")}"]'); u.key('v'); u.key('Escape'); u.key('Meta+a'); u.key('Delete'); u.key('Escape')
                h = M['levels'][i]['height']; pg.fill('#lvH', f'{h / 0.0254:.0f}"'); pg.press('#lvH', 'Enter'); pg.fill('#lvName', M['levels'][i]['name'][:40]); pg.press('#lvName', 'Enter')
                return {'height_in': u.read('window.__rg.stack.levels.map(l => l.height)'), 'lot': u.read('!!window.__rg.ui.siteGeo?.lot'), 'buildings': u.read('window.__rg.ui.siteGeo?.buildings?.length'), **count()}
            fix = os.environ.get('FIX')
            if fix: ids = u.read('window.__rg.project.levelOrder'); u.css(f'[data-level="{ids[i]}"]')
            else: u.step(f'{L} level', level)
            def outside():
                t = F['wallT']; edge(i, 'ext', inset(F['outline'], t), [max(0, r - t / 2) if r else 0 for r in F['radius']], 'curtain' if F['edges'][0] == 'curtain' else 'wall', IN(t))
                if F.get('slab'): edge(i, 'terrace', inset(F['slab']['outline'], .05), [r - .025 for r in F['slab']['radius']], 'guard', 2)
                return count()
            if not fix: u.step(f'{L} outline and terrace edge', outside)
            def inside():
                st, qt, cv, at = [], [], [], []
                for w in W:
                    p = w['pts']
                    if p[0] == p[-1] and len(p) > 20: at.append(w)
                    elif turn(p) > 1: st += [(a, b, w['t']) for a, b in zip(p, p[1:])]
                    elif len(p) == 2: st.append((p[0], p[1], w['t']))
                    else: (qt if len(p) == 7 else cv).append(w)
                for a, b, t in sorted(st, key=lambda s: (s[2], round(min(s[0][1], s[1][1]) / 4), min(s[0][0], s[1][0]))): line(a, b, 'wall', IN(t))
                for w in sorted(qt, key=lambda w: (w['t'], w['pts'][0][1])): quarter(w)
                for w in cv: p = w['pts']; curve([p[j] for j in pick(len(p), max(5, len(p) // 6))], 'wall', IN(w['t']))
                for w in at:
                    curve(along(w['pts'][:-1], 72), 'guard', 2, True, True)
                return {'straight': len(st), 'quarter': len(qt), 'curved': len(cv), 'atrium': len(at), **count()}
            if not fix: u.step(f'{L} inside walls', inside)
            paths = lambda: u.read('Object.fromEntries([...window.__rg.A.geo.walls].map(([k, g]) => [k, g.P]))')
            def curves():
                """repair pass: the corners and the atrium edge that are more than 3 in out, taken off and drawn again"""
                u.key('v'); u.key('Escape'); G = paths(); st = u.state()['walls']; bad = [w for w in W if len(w['pts']) == 7 and min(max(off(T(q), Q) for q in w['pts']) for Q in G.values()) > 3]; left = []
                for w in bad:
                    P = [T(q) for q in w['pts']]; own = [k for k, Q in G.items() if abs(st[k].get('thick', 4.75) - IN(w['t'])) < .3 and sum(math.dist(a, b) for a, b in zip(Q, Q[1:])) < 1.6 and all(min(math.dist(q, x) for x in P) < 1.2 for q in Q)]
                    for k in own:
                        Q = G[k]; near(Q[0], 90)
                        for f in (.5, .7, .3, .85, .15):
                            u.click(*[Q[0][j] + (Q[-1][j] - Q[0][j]) * f for j in (0, 1)])
                            if u.read('window.__rg.ui.sel') == k: u.key('Delete'); break
                            u.key('Escape')
                        else: left.append(k)
                        u.key('Escape'); pg.wait_for_timeout(400)
                for w in bad: quarter(w)
                u.key('v'); u.key('Escape'); at = [w for w in W if len(w['pts']) > 20 and w['pts'][0] == w['pts'][-1]]; redo = 0
                for w in at:
                    P = [T(q) for q in w['pts']]; k, d = min(((k, max(off(q, Q) for q in P)) for k, Q in paths().items()), key=lambda x: x[1])
                    if d <= 3 or u.state()['walls'][k].get('kind') != 'guard': continue
                    open_floor(); Q = paths()[k]      # no longer open to below, until its edge is drawn again
                    for f in (.1, .3, .5, .7, .9):
                        q = Q[int(len(Q) * f)]; near(q); u.click(*q)
                        if u.read('window.__rg.ui.sel') == k: u.key('Delete'); break
                        u.key('Escape')
                    else: left.append(k); open_floor(); continue
                    u.key('Escape'); curve(along(w['pts'][:-1], 72), 'guard', 2, True, True); open_floor(); redo += 1
                u.key('v'); u.key('Escape'); G = paths()
                return {'corners': len(bad), 'atrium': redo, 'could not take off': left, 'still out': [w['id'] for w in W if len(w['pts']) >= 7 and min(max(off(T(q), Q) for q in w['pts']) for Q in G.values()) > 3], 'open': u.read('window.__rg.A.rooms.filter(r => r.open).map(r => Math.round(r.area))'), **count()}
            def rings():
                """repair pass: an outer wall whose end stops short of its corner is dragged onto it; stairs and lifts drawn twice come off;
                a floor marked open to below that is not the atrium is closed"""
                u.key('v'); u.key('Escape'); n = 0; out = []
                def gaps():
                    G = paths(); st = u.state()['walls']; res = []
                    for kd in ('curtain', 'guard'):
                        E = [(k, j, Q[j]) for k, Q in G.items() if st[k].get('kind') == kd and math.dist(Q[0], Q[-1]) > .01 for j in (0, -1)]
                        for k, j, q in E:
                            d, x = min((math.dist(q, b), b) for k2, j2, b in E if (k2, j2) != (k, j)) if len(E) > 1 else (0, q)
                            if .005 < d < 2 and not st[k].get('bulge') and not st[k].get('via'): res.append((k, j, q, x))
                    return res
                for k, j, q, x in gaps():
                    Q = paths()[k]; m = [(Q[0][i] + Q[-1][i]) / 2 for i in (0, 1)]; far = [q[i] + (m[i] - q[i]) * min(1, 2.5 / math.dist(m, q)) for i in (0, 1)]
                    near(q, 90); u.click(*far)
                    if u.read('window.__rg.ui.sel') != k: out.append(['not picked', k]); u.key('Escape'); continue
                    u.drag(q, x); u.key('Escape'); n += 1; pg.wait_for_timeout(400)
                twice = 0
                while True:
                    s = list((u.state().get('stairs') or {}).values()); d = next((b for i_, a in enumerate(s) for b in s[i_ + 1:] if math.dist((a['x'], a['y']), (b['x'], b['y'])) < 1 and a['shape'] == b['shape']), None)
                    if not d or twice > 6: break
                    f = u.read(f"(() => {{ const p = __rg.A.stairs?.find?.(q => q.id === '{d['id']}'); return p ? p.outline : null; }})()"); c = [sum(q[i_] for q in f) / len(f) for i_ in (0, 1)] if f else (d['x'], d['y'])
                    near(c); u.click(*c)
                    if not u.read('window.__rg.state.stairs[window.__rg.ui.sel]?.id'): out.append(['stair not picked', d['id']]); break
                    u.key('Delete'); u.key('Escape'); twice += 1
                P = [[T(q) for q in w['pts']] for w in W if len(w['pts']) > 20 and w['pts'][0] == w['pts'][-1]]; shut = 0
                def within(c, R): return sum((R[i_][1] > c[1]) != (R[i_ - 1][1] > c[1]) and c[0] < (R[i_ - 1][0] - R[i_][0]) * (c[1] - R[i_][1]) / (R[i_ - 1][1] - R[i_][1]) + R[i_][0] for i_ in range(len(R))) % 2
                for r in list((u.state().get('rooms') or {}).values()):
                    if r.get('open') and not any(within((r['x'], r['y']), R) for R in P): near((r['x'], r['y'])); u.click(r['x'], r['y']); u.css('#rmO'); u.key('Escape'); shut += 1
                left = gaps(); return {'ends closed': n, 'twice': twice, 'floors closed': shut, 'trouble': out, 'gaps left': [(k, round(math.dist(q, x) * 6, 2)) for k, j, q, x in left], 'stairs': len(u.state().get('stairs') or {}), 'open': u.read('window.__rg.A.rooms.filter(r => r.open).map(r => Math.round(r.area))')}
            def where(o):
                """the middle of a reference opening, on the plan"""
                if o['host']['kind'] == 'ext':
                    k = o['host']['edge']; N = len(F['outline']); a, b = F['outline'][k], F['outline'][(k + 1) % N]; d = math.dist(a, b); s = 1 if sum(F['outline'][n][0] * F['outline'][(n + 1) % N][1] - F['outline'][(n + 1) % N][0] * F['outline'][n][1] for n in range(N)) > 0 else -1; h = s * F['wallT'] / 2
                    return T((a[0] + (b[0] - a[0]) / d * o['u'] - (b[1] - a[1]) / d * h, a[1] + (b[1] - a[1]) / d * o['u'] + (b[0] - a[0]) / d * h))
                P = IDS[o['host']['id']]['pts']; s = o['host'].get('seg', 0); a, b = P[s], P[s + 1]; d = math.dist(a, b); return T([a[j] + (b[j] - a[j]) / d * o['u'] for j in (0, 1)])
            todo = BY[L]['opening']
            def undo_doors():
                """repair pass: doors and windows that are not where the reference has one, and stray pieces, off again"""
                nonlocal todo; u.key('v'); u.key('Escape'); want = [T(f['at']) for f in BY[L]['furn']]; n = 0
                for f in u.read('window.__rg.A.furn.map(p => [p.f.id, p.draw.x + p.draw.w / 2, p.draw.y + p.draw.h / 2])'):
                    if any(math.dist(f[1:], q) < 1.5 for q in want): continue
                    near(f[1:]); u.click(*f[1:])
                    if u.read('window.__rg.ui.sel') == f[0]: u.key('Delete'); n += 1
                    u.key('Escape')
                have = u.read('[...window.__rg.A.doors, ...window.__rg.A.wins].filter(d => !d.virtual && !d.entry).map(d => [d.id, d.valid, ...d.mid])'); keep = set(); todo = []
                for o in BY[L]['opening']:
                    hit = next((d[0] for d in have if d[0] not in keep and d[1] and math.dist(where(o), d[2:]) <= .5), None)
                    if hit: keep.add(hit)
                    else: todo.append(o)
                off_ = 0
                for d in have:
                    if d[0] in keep: continue
                    near(d[2:]); u.click(*d[2:])
                    if u.read('window.__rg.ui.sel') == d[0]: u.key('Delete'); off_ += 1
                    u.key('Escape'); pg.wait_for_timeout(400)
                return {'pieces': n, 'kept': len(keep), 'taken off': off_, 'to redo': [o['id'] for o in todo], **count()}
            def doors():
                u.key('v'); u.key('Escape'); bad, turned = [], 0; O = inset(F['outline'], F['wallT'])
                for o in sorted(todo, key=lambda o: (o['fam'], o.get('w') or 0)):
                    w = o.get('w') or {'door36': .914, 'door72': 1.829, 'win4x5': 1.219}[o['fam']]; win = o['fam'].startswith('win')
                    if o['host']['kind'] == 'ext':      # measured along the outside face, set in the middle of the wall
                        k = o['host']['edge']; A0, B0 = F['outline'][k], F['outline'][(k + 1) % len(O)]; dd = math.dist(A0, B0); ee = [(B0[j] - A0[j]) / dd for j in (0, 1)]; sh = [(O[k][0] - A0[0]) * -ee[1] + (O[k][1] - A0[1]) * ee[0]] * 2; a, b = ([P0[0] - ee[1] * sh[0], P0[1] + ee[0] * sh[0]] for P0 in (A0, B0))
                    else: P = IDS[o['host']['id']]['pts']; s = o['host'].get('seg', 0); a, b = P[s], P[s + 1]
                    d = math.dist(a, b); e = [(b[j] - a[j]) / d for j in (0, 1)]; c = [a[j] + e[j] * o['u'] for j in (0, 1)]; key = 'wins' if win else 'doors'
                    q = T(c); near(q); n = set(u.state()[key])
                    if win: pg.keyboard.down('Alt')
                    u.dbl(*q)
                    if win: pg.keyboard.up('Alt')
                    new = [x for x in u.state()[key] if x not in n]
                    if not new: bad.append(o['id']); u.key('Escape'); continue
                    f = '#nW' if win else '#dW'; want = w / 0.0254
                    if abs(u.state()[key][new[0]]['width'] * 6 - want) > .5 and pg.query_selector(f): pg.fill(f, f'{want:.1f}'); pg.press(f, 'Enter')
                    g = u.read(f"(() => {{ const g = [...window.__rg.A.doors, ...window.__rg.A.wins].find(d => d.id === '{new[0]}'), w = window.__rg.state.walls[g.wall]; return {{ m: g.mid, w: [w.x1, w.y1, w.x2, w.y2], s: document.getElementById('oA')?.value }}; }})()")
                    ww = g['w']; LL = math.dist(ww[:2], ww[2:]); slip = ((q[0] - g['m'][0]) * (ww[2] - ww[0]) + (q[1] - g['m'][1]) * (ww[3] - ww[1])) / LL * 6      # it snapped to a middle: type the exact place
                    if abs(slip) > .5 and g['s']:
                        ft = g['s'].replace('″', '').replace('"', '').replace('-', ''); a_, _, b_ = ft.partition('′') if '′' in ft else ('0', '', ft); fr = {'¼': .25, '½': .5, '¾': .75}; num = lambda t: sum(fr.get(ch, 0) for ch in t) + float(''.join(ch for ch in t if ch.isdigit() or ch == '.') or 0)
                        pg.fill('#oA', f'{num(a_) * 12 + num(b_) + slip:.2f}"'); pg.press('#oA', 'Enter'); u.n['keys'] += 5
                    if not win:
                        s = o.get('side', 1); hp = [c[j] + e[j] * (w / 2) * (-1 if o.get('hinge') == 'start' else 1) for j in (0, 1)]; nrm = (-e[1], e[0])
                        want_h, want_s = T(hp), T([c[0] + nrm[0] * s, c[1] + nrm[1] * s])
                        for _ in range(4):
                            g = u.read(f"(() => {{ const g = window.__rg.A.doors.find(d => d.id === '{new[0]}'); return g && {{ h: g.hingeP, t: g.tip, two: !!g.twin, m: g.mid }}; }})()")
                            if not g: break
                            same = lambda p, q, m: (p[0] - m[0]) * (q[0] - m[0]) + (p[1] - m[1]) * (q[1] - m[1]) > 0
                            okS = same(g['t'], want_s, g['h']) if not g['two'] else True
                            tip = [g['t'][0] - g['h'][0], g['t'][1] - g['h'][1]]; ws = [want_s[0] - q[0], want_s[1] - q[1]]; okS = tip[0] * ws[0] + tip[1] * ws[1] > 0
                            if okS and (g['two'] or math.dist(g['h'], want_h) < w * C * .6): break
                            pg.wait_for_timeout(450); near(g['m']); u.click(*g['m']); turned += 1
                    u.key('Escape')
                return {'asked': len(todo), 'failed': bad, 'flips': turned, **count()}
            def open_floor():
                p = [w['pts'] for w in W if w['pts'][0] == w['pts'][-1] and len(w['pts']) > 20]
                if not p: return None
                xs = [q[0] for q in p[0]]; ys = [q[1] for q in p[0]]; u.key('v'); u.key('Escape'); tap(T(((min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2))); u.css('#rmO')
                u.key('Escape'); return u.read('window.__rg.A.rooms.filter(r => r.open).map(r => Math.round(r.area))')
            if fix: u.step(f'{L} outer ring, stairs, open floors', rings); u.step(f'{L} corners and atrium', curves); u.step(f'{L} take doors off', undo_doors)
            u.step(f'{L} doors and windows', doors)
            if not fix: u.step(f'{L} atrium open to below', open_floor)
            def stairs():
                out = []
                for s in BY['all']['stair']:
                    a, b = Ls.index(s['from']), 12 if s['to'] == 'top' else Ls.index(s['to'])
                    if not a <= i < b: continue
                    d = math.radians(s['dir']); f = (s['at'][0] - math.sin(d) * .56, s['at'][1] + math.cos(d) * .56); u.key('t'); near(T((f[0] + math.cos(d), f[1] + math.sin(d)))); u.click(*T(f)); u.click(*T((f[0] + 2 * math.cos(d), f[1] + 2 * math.sin(d))))
                    if u.read('Object.values(window.__rg.state.stairs).at(-1).shape') != 'U': u.css('[data-shape="U"]')
                    if u.read('Object.values(window.__rg.state.stairs).at(-1).side') > 0 and pg.query_selector('#stSide'): u.css('#stSide')
                    if u.read('Object.values(window.__rg.state.stairs).at(-1).width') != 44: pg.fill('#stW', '44'); pg.press('#stW', 'Enter')
                    out.append(u.read('document.querySelector("#sel .muted").innerText')); u.key('Escape')
                if i == 0:
                    for s in BY['all']['lift']:
                        u.key('u'); f = (s['at'][0], 37.16); near(T((f[0], f[1] + 1))); u.click(*T(f)); u.click(*T((f[0], f[1] + 2)))
                        for q, v in (('#lfW', s['car']['w']), ('#lfD', s['car']['d']), ('#lfO', s['doorW'])): pg.fill(q, f'{v / 0.0254:.0f}'); pg.press(q, 'Enter')
                        out.append(u.read('document.querySelector("#sel .muted").innerText')); u.key('Escape')
                return out
            if not fix: u.step(f'{L} stairs and lifts', stairs)
            def furnish():
                G = defaultdict(list); pg.evaluate('1')
                for f in BY[L]['furn']: G[(f['fam'], IN(f['w']), IN(f['d']), int(((270 - f['rot']) / 90) % 4))].append(f)
                made, bad = 0, []; u.key('v'); u.key('Escape')
                for (fam, w, d, r), fs in sorted(G.items()):
                    ty = NAMES[fam]; btn = f'[data-type="{ty[0]}"]'; w, d = round(w), round(d); first = True
                    for f in sorted(fs, key=lambda f: (round(f['at'][1] / 4), f['at'][0])):
                        for _ in range(2 if first else 1):
                            q = T(f['at']); near(q, 41); pg.click('#catOpen'); pg.hover(btn); pg.mouse.down(); pg.mouse.move(*u.scr(*q), steps=2); pg.mouse.up(); u.n['drags'] += 1
                            if not first: break
                            x = u.read('window.__rg.state.furn[window.__rg.ui.sel]')
                            if not x: bad.append(f['id']); break
                            ch = False
                            for q_, v, now in (('#fW', w, '#fW'), ('#fD', d, '#fD')):
                                if float(pg.input_value(q_)) != v: pg.fill(q_, str(v)); pg.press(q_, 'Enter'); ch = True
                            if len(ty) > 1 and pg.input_value('#fNm') != ty[1]: pg.fill('#fNm', ty[1]); pg.press('#fNm', 'Enter'); pg.fill('#fH', str(ty[2])); pg.press('#fH', 'Enter'); ch = True
                            while u.read('window.__rg.state.furn[window.__rg.ui.sel].rot') != r: u.key('r'); ch = True
                            first = False
                            if not ch: break
                            u.key('Delete')
                        made += 1
                    u.key('Escape')
                return {'asked': len(BY[L]['furn']), 'kinds': len(G), 'bad': bad, **count()}
            if not fix and BY[L]['furn'] and not os.environ.get('NOFURN'): u.step(f'{L} furniture', furnish)
            near(T((10.5, 27)), 3.2); u.key('Escape'); u.shot(f'{L}-plan')
            json.dump(u.read('({state: window.__rg.state, paths: Object.fromEntries([...window.__rg.A.geo.walls].map(([k, g]) => [k, g.P])), furn: window.__rg.A.furn.map(p => ({type: p.f.type, name: p.f.name, cx: p.draw.x + p.draw.w / 2, cy: p.draw.y + p.draw.h / 2, w: p.win, d: p.din, rot: p.rot})), openings: [...window.__rg.A.doors, ...window.__rg.A.wins].filter(d => !d.virtual && !d.entry).map(d => ({id: d.id, mid: d.mid, width: d.width, valid: d.valid})), slab: window.__rg.stack.slabs[window.__rg.stack.cur], level: window.__rg.stack.levels[window.__rg.stack.cur].height, checks: window.__rg.A.checks.map(c => c.msg)})'), open(SCR / f'tower-{L}.json', 'w'))
        for i in DO: t = time.time(); build(i); print(f'== {Ls[i]} {time.time() - t:.0f}s unsaved bar: {u.read("!!document.getElementById(`unsaved`)")}', flush=True)
        json.dump({'log': u.log, 'total': u.n, 'errors': u.errors}, open(SCR / f'tower-log-{lo}-{hi}.json', 'w'), indent=1); print('TOTAL', u.n, 'errors', u.errors[:5]); ctx.close()
finally: srv.terminate()
