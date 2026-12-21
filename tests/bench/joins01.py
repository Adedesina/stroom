"""Random cases for what Manifold does (src/csg.js), made from a fixed seed and compared with sums worked out here, another way:
60 pairs of flares that run into each other, half of them in curved walls (closed only: the sum is for straight ones), and 60 solids round corners of any angle.
  <python with playwright> tests/bench/joins01.py"""
import json, math, random, subprocess, sys, time
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT = Path(__file__).resolve().parents[2]; R = random.Random(11); PORT = '8971'; flares, corners = [], []
for i in range(60):
    T = R.choice([12, 24, 36, 48]); a, b = R.randint(10, 24), R.randint(10, 24); gap = R.randint(4, 12); over = R.uniform(.55, .95) * gap * 6; h = [R.randint(80, 170) for _ in 'ab']; arch = R.random() < .4
    W = lambda id, s, w, h, far, side: {'t': 'addWin', 'id': id, 'wall': 'w', 's': s, 'width': w, 'sill': 0, 'head': h, 'deep': T, 'outs': [{'id': 'e' + id, 'd': 0, 'l': far if side == 'l' else R.randint(0, 20), 'r': far if side == 'r' else R.randint(0, 20), 'b': 0, 't': R.randint(0, 40)}], **({'shape': {'k': 'arch', 'rise': min(w * 3, h - 10)}} if arch else {})}
    flares.append({'T': T, 'arch': arch, 'curved': i % 2 == 1, 'ops': [{'t': 'addWall', 'id': 'w', 'x1': 0, 'y1': 60, 'x2': 120, 'y2': 60, 'thick': T, **({'bulge': R.choice([-1, 1]) * R.randint(6, 25)} if i % 2 else {})}, W('a', 20, a, h[0], over, 'r'), W('b', 20 + a + gap, b, h[1], over, 'l')]})
for i in range(60):
    g = math.radians(R.choice([-1, 1]) * R.uniform(8, 130)); T = [R.choice([6, 12, 24]) for _ in 'ab']; d, h, u = R.randint(4, 30), R.randint(10, 60), R.uniform(8, 20)
    corners.append({'turn': g, 'd': d, 'h': h, 'ops': [{'t': 'addWall', 'id': 'w', 'x1': 0, 'y1': 0, 'x2': 80, 'y2': 0, 'thick': T[0]}, {'t': 'addWall', 'id': 'v', 'x1': 80, 'y1': 0, 'x2': 80 + 80 * math.cos(g), 'y2': 80 * math.sin(g), 'thick': T[1]}, {'t': 'addWin', 'id': 'k', 'wall': 'w', 's': 80 - u, 'width': u + 24, 'sill': 40, 'head': 40 + h, 'fill': 'solid', 'side': R.choice([-1, 1]), 'round': True, 'outs': [{'id': 'e', 'd': d, 'l': 0, 'r': 0, 'b': 0, 't': 0}]}]})
RUN = """async ops => { const L = await import('/src/loft.js'), F = await import('/src/form.js'); __rg.project.compartments['unit-1'].height = 240; for (const id of Object.keys(__rg.state.walls)) __rg.commit({ t: 'delWall', id }); __rg.commit({ t: 'batch', ops, label: 't' }); const t = performance.now(); __rg.recompute(); const ms = performance.now() - t;
  const w = __rg.A.wins.filter(g => g.form?.o.outs?.length).map(g => { const [a, b] = F.spanOf(g.form.o, g.form.T), m = F.wallRound(g.form.o, g.form.T, 228); return { id: g.id, ok: g.form.ok, why: g.form.why, near: g.form.o.near?.length || 0, closed: !m.say && L.closed(m), cut: m.say ? 0 : (b - a) * 228 * g.form.T - L.volume(m), a: a / 6 + g.s0, b: b / 6 + g.s0, tris: m.t?.length }; }); const k = __rg.A.solids[0]; return { ms, w, k: k && { ok: k.valid, why: k.form.why, closed: !!k.body && L.closed(k.body), vol: k.body ? L.volume(k.body) : 0 } }; }"""
def top(o, k, u):      # how high the opening is at u, inches from the start of the wall, k of the way out to the face
    e = o['outs'][0]; a, b, h = o['s'] * 6 - e['l'] * k, (o['s'] + o['width']) * 6 + e['r'] * k, o['head'] + e['t'] * k
    return h if a < u < b else 0
def by_hand(c, n=60):
    t = 0; A, B = c['ops'][1:]
    for i in range(n):
        k = 1 - (i + .5) / n; r = [(o['s'] * 6 - o['outs'][0]['l'] * k, (o['s'] + o['width']) * 6 + o['outs'][0]['r'] * k, o['head'] + o['outs'][0]['t'] * k) for o in (A, B)]; t += sum((b - a) * h for a, b, h in r) - max(0, r[0][1] - r[1][0]) * min(r[0][2], r[1][2])
    return t * c['T'] / n
srv = subprocess.Popen([sys.executable, 'tools/serve.py', PORT], cwd=ROOT, stdout=-3, stderr=-3); time.sleep(1); bad = []; worst = [0, 0]; ms = []; n = [0, 0, 0]
try:
    with sync_playwright() as p:
        g = p.chromium.launch(channel='chrome', headless=True).new_page(viewport={'width': 1200, 'height': 800}); err = []; g.on('pageerror', lambda e: err.append(str(e)[:200]))
        for kind, C in (('flare', flares), ('corner', corners)):
            for i, c in enumerate(C):
                if i % 20 == 0: g.goto(f'http://127.0.0.1:{PORT}/?old'); g.wait_for_function('window.__rg&&window.__rg.A')
                r = g.evaluate(RUN, c['ops']); ms.append(r['ms'])
                if kind == 'flare':
                    ok = len(r['w']) == 2 and all(q['ok'] and q['closed'] and q['near'] == 1 for q in r['w']) and abs(r['w'][0]['b'] - r['w'][1]['a']) < 1e-9; n[0] += ok
                    if ok and not c['curved'] and not c['arch']: want = by_hand(c, 2000); off = abs(sum(q['cut'] for q in r['w']) / want - 1); worst[0] = max(worst[0], off); n[1] += 1; ok = off < 1e-4
                else:
                    o = c['ops'][2]; side = o['side'] * -1; turn = c['turn'] * side; Tw = [w['thick'] for w in c['ops'][:2]]; m = math.tan(turn / 2)      # to the right is outside when the wall turns left
                    want = c['h'] * (o['width'] * 6 * c['d'] + m * c['d'] ** 2); ok = r['k']['ok'] and r['k']['closed']; off = abs(r['k']['vol'] / want - 1) if ok else 1; worst[1] = max(worst[1], off if ok else 0); ok = ok and off < 1e-6; n[2] += ok
                if not ok: bad.append((kind, i, round(math.degrees(c.get('turn', 0))), {k: c.get(k) for k in ('T', 'curved', 'arch', 'd')}, r))
finally: srv.terminate()
print(f"flares that meet: {n[0]} of 60 made and closed, {n[1]} compared with the sum, furthest off {worst[0]:.1e}; corners: {n[2]} of 60 as by hand, furthest off {worst[1]:.1e}; slowest recompute {max(ms):.0f} ms; page errors {err[:2]}"); [print(json.dumps(b)[:420]) for b in bad[:6]]; print(len(bad), 'wrong'); sys.exit(1 if bad or err else 0)
