#!/usr/bin/env python3
"""Stair example 01, the benchmark of docs/geometry/STAIRS.md, section 10: a sweeping stair of white marble that turns up round a planted bed, to a gallery with a free opening.
All of it is drawn with the pointer and typed on the keyboard, in the app as anybody sees it (CLAUDE.md, HARD RULE). The script changes nothing by itself: it reads where a place is on the screen, and what came of it.
Run: ~/.venvs/stroom-e2e/bin/python tests/bench/stairs_benchmark.py      OUT=folder writes elsewhere.   The sizes are test choices: this is not a real building"""
import json, math, os, socket, subprocess, sys, time, urllib.request
from pathlib import Path
ROOT = Path(__file__).resolve().parents[2]; sys.path[:0] = [str(ROOT / 'tests/studio'), str(ROOT / 'tests/bench')]
import run as R
import stairs_three as T
from playwright.sync_api import sync_playwright
OUT = Path(os.environ.get('OUT', ROOT / 'docs/geometry/examples/stairs')); NAME = '01-benchmark'; FROM, TO = 240, 1320      # the strip of the day runs from 4 am to 10 pm

# what the hands do is counted in the page as it arrives there: a press that let go where it was is a click, one that moved is a drag, characters ended by Enter are one typed value
TALLY = '''(() => { const T = window.__tally = { click: 0, drag: 0, typed: 0, key: 0, wheel: 0, said: [] }; let at = null, t = '', wh = 0;
  addEventListener('pointerdown', (e) => { at = [e.clientX, e.clientY]; if (t) { T.key += t.length; t = ''; } }, true); addEventListener('pointerup', (e) => { if (at) T[Math.hypot(e.clientX - at[0], e.clientY - at[1]) > 4 ? 'drag' : 'click']++; at = null; }, true);
  addEventListener('keydown', (e) => { if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) t += e.key; else if (e.key === 'Enter' && t) { T.typed++; T.said.push(t); t = ''; } else if (!['Control', 'Meta', 'Shift', 'Alt'].includes(e.key)) { T.key += 1 + t.length; t = ''; } else if (e.key !== 'Shift') return; }, true);
  addEventListener('wheel', () => { const n = performance.now(); if (n - wh > 500) T.wheel++; wh = n; }, true); })()'''


class Bench(T.Maker):
    """The hand of the shape examples (places in feet from the middle of the bed: x to the right, y towards the eye), counted for each part of the work"""
    def __init__(self, *a): super().__init__(*a); self.count, self.part = {}, None
    def start(self): self.wide = True; self.clicks = self.drags = self.keys = 0; self.numbers = []; self.ctx.add_init_script(TALLY); self.reset([], size=(1600, 1000)); self.p.set_default_timeout(60000)
    def tally(self): return json.loads(self.ev('JSON.stringify(__tally)'))
    def work(self, name):      # from here on it counts for this part
        now = self.tally()
        if self.part: q = self.count.setdefault(self.part, {'click': 0, 'drag': 0, 'typed': 0, 'key': 0, 'wheel': 0, 'said': []}); [q.__setitem__(k, q[k] + (now[k][len(self.t0[k]):] if k == 'said' else now[k] - self.t0[k])) for k in q]
        self.part, self.t0 = name, now
    # ---- typing as a person does: into the field that is open
    def field(self, loc, v):
        self.over(loc); loc.click(click_count=3); self.numbers.append(str(v)); self.p.keyboard.type(str(v)); self.p.keyboard.press('Enter'); self.w(350)
    def group(self, name):
        b = self.p.locator(f'.stg-h[data-g="{name}"]')
        if b.get_attribute('aria-expanded') != 'true': b.click(); self.w(250)
    def size(self, name, v): self.field(self.p.locator('.stg .fs label.f').filter(has=self.p.get_by_text(name, exact=True)).locator('input').first, v)
    def choose(self, name, v):      # a list: opened with the pointer, the word typed
        s = self.p.get_by_label(name, exact=True); s.click(); self.w(120); self.p.keyboard.type(v); self.p.keyboard.press('Enter'); self.w(350); got = s.evaluate('(e) => e.selectedOptions[0].textContent'); assert got == v, f'{name}: {got}, not {v}'
    def level(self, n): self.hit('Escape'); self.press('#sLevel'); self.press(f'.lvls .lv-r >> nth={n}'); self.hit('Escape')      # 0 is the top one
    def tile(self, name): self.p.locator('.tac').get_by_role('radio', name=name, exact=True).click(); self.w(300)
    def dots(self, what, **q): return R.dots(self, what, **q)
    def grab(self, a, b, mods=()):      # in feet
        R.grab(self, [q * 2 for q in a], [q * 2 for q in b], mods); self.w(300)
    def dot(self, h): return [q / 2 for q in h['p']]
    def said(self): return R.heard(self)

X0, X1, Y0, Y1 = -18, 21, -21, 18      # the room, feet, to the middle of its walls
GUARD = [(-7, -6), (-7, -10.5), (-7, -15), (-3.5, -18), (4, -19), (12, -16.5), (17, -10.5), (18.5, -3), (18.5, 5), (15.5, 11.5), (9, 13.5), (1.5, 13), (-5, 10), (-8.5, 4.5), (-8.5, -1.5)]      # the opening holds the whole stair, its foot too: the app opens the floor over all of a stair
WAY = [(9.5, 4.5), (9.5, -1.5), (6.5, -7.5), (1.5, -10.5), (-2.5, -11), (-6, -11)]
BARS = [('l', 0, 82.5), ('l', 1, 71.75), ('l', 2, 63.875), ('r', 0, 100), ('r', 1, 85), ('r', 2, 72)]      # how wide it is there, left and right together, inches
LOW = [(3, 9), (-2, 9), (-6, 5.5), (-6.5, 0.5), (-4.5, -4.5)]      # the inner wall runs on over the floor, round the bed


def room(h):
    h.work('room'); h.tool('wall'); h.num('Thickness', '8'); h.wheel(-3, (800, 250)); h.tap((X0, Y0), (X1, Y0), (X1, Y1), (X0, Y1), (X0, Y0)); h.hit('Escape')
    h.press('#sLevel'); h.press('#mThisLevel'); h.field(h.p.locator('#lvH'), "16'"); h.hit('Escape'); h.press('#sLevel'); h.press('#mAddLevel'); h.hit('Escape')
def gallery(h):
    h.work('room'); h.tool('wall'); h.pick('guard'); h.num('Thickness', '6'); h.pick('curve'); h.tap(*GUARD, GUARD[0]); h.hit('Escape'); h.hit('Escape')
    h.tap((3, 0)); h.press('.ctx #rmO'); h.hit('Escape')
def front(h):      # the side one looks in from: a real opening in the wall below, a real low wall above
    h.work('room'); h.tap((0, Y1)); h.p.is_visible('.tac-wall') or h.tool('wall'); h.pick('guard'); h.hit('Escape'); h.hit('Escape'); h.level(1)
    h.tap((0, Y1)); h.press('#sElev'); h.w(900); L = (X1 - X0) * 12; A, B = h.on(12, 2), h.on(L - 12, 150); h.p.mouse.move(*A); h.p.mouse.down(); h.p.mouse.move(*B, steps=8); h.p.mouse.up(); h.w(500)
    h.pick('rect'); h.p.locator('.tac').get_by_role('radio', name='Open', exact=True).click(); h.w(200); h.num('Head', "15'"); h.press('#sBack'); h.w(500); h.hit('Escape'); h.hit('Escape')
def door(h): h.work('room'); h.tool('opening'); h.pick('door'); h.num('Width', '36'); h.tap((X0, -13)); h.hit('Escape'); h.hit('Escape')      # the way in, on Level 1
def climb(h):
    h.work('stair'); h.level(1); h.tool('stairs'); h.tile('Free line'); h.num('Width', '60'); h.num('Tread', '12'); h.tap(*WAY[:-1]); q = h.to(*WAY[-1]); h.p.mouse.dblclick(*q); h.w(900)

def widen(h, side, i, total):      # hold a bar at the edge, type how wide it is there
    b = h.dot(h.dots('wide', side=side, i=i)[0]); o = h.dot(h.dots('wide', side='r' if side == 'l' else 'l', i=i)[0]); d = math.dist(b, o); h.still(); A = h.at(b[0] * 2, b[1] * 2); B = h.at(*[2 * (b[k] + (b[k] - o[k]) / d) for k in (0, 1)])
    h.p.mouse.move(*A, steps=3); h.w(80); h.p.mouse.down(); h.p.mouse.move(*B, steps=4); h.w(150); h.p.keyboard.type(str(total)); h.w(80); h.p.keyboard.press('Enter'); h.p.mouse.up(); h.w(350)
def bend(h):
    h.work('stair'); [widen(h, *q) for q in BARS]
    h.grab(h.dot(h.dots('tail', x='l')[0]), LOW[-1]); have = [None, LOW[-1]]      # its round end, pulled: the wall runs on to where it is let go
    for a, k in ((LOW[2], 0), (LOW[0], 0), (LOW[1], 1), (LOW[3], 3)): h.grab(on_wall(h, k), a); have.insert(k + 1, a)      # the wall itself, pulled between two dots: it gets one there
def on_wall(h, k):      # a place on the low wall, half way between its dot k and the next (0: where it leaves the stair)
    P = h.ev('async () => { const m = await import("/src/stairline.js"); return m.layoutOf(__rg.A.stairs[0]).side.l.N.filter((q) => q.out).map((q) => [(q.i[0] + q.o[0]) / 4, (q.i[1] + q.o[1]) / 4]); }')[::-1]
    at = [0] + [min(range(len(P)), key=lambda i: math.dist(P[i], h.dot(d))) for d in h.dots('on', x='l')]; return P[(at[k] + at[k + 1]) // 2]
def make(h):      # the values of the make, typed on the stair's card
    h.work('stair'); h.press('#sMoreSet'); h.w(300)
    h.group('Left side'); [h.size(*q) for q in (('Thickness', 9), ('Height', 36), ('Height at the foot', 26), ('Groove', 0.75))]; h.choose('Lining', 'Steel')
    h.group('Right side'); [h.size(*q) for q in (('Thickness', 9), ('Height', 36), ('Height at the foot', 30), ('Thickness at the foot', 17), ('Runs past the foot', 30))]
    h.group('Light'); h.choose('Hidden strip', 'Both sides'); h.hit('Escape')
# the floor and the bed, with the Shape tool. What they stand against is read from the drawing, and the pointer follows it with Alt held (the app's own "Snapping off")
def faces(h, x):      # both faces of a side wall from its far end up the stair: how far along, and the two places in feet
    return h.ev('async (x) => { const m = await import("/src/stairline.js"), L = m.layoutOf(__rg.A.stairs[0]).side[x]; return L.N.map((q) => [q.s * 6, [q.i[0] / 2, q.i[1] / 2], [q.o[0] / 2, q.o[1] / 2], !!q.out]); }', x)
def off(P, d):      # a row of places moved sideways by d feet
    out = []
    for i, p in enumerate(P): a, b = P[max(0, i - 1)], P[min(len(P) - 1, i + 1)]; l = math.dist(a, b) or 1; out.append((p[0] - d * (b[1] - a[1]) / l, p[1] + d * (b[0] - a[0]) / l))
    return out
def along(P, n):      # n + 1 places evenly along a row
    L = [0]
    for a, b in zip(P, P[1:]): L.append(L[-1] + math.dist(a, b))
    return [P[min(range(len(P)), key=lambda i: abs(L[i] - L[-1] * k / n))] for k in range(n + 1)]
def near(h, c, px=36):      # the wheel, until a foot is so many pixels; then two fingers, until c is in the middle of the free part
    h.still()
    for _ in range(40):
        a, b = h.at(0, 0), h.at(2, 0); k = b[0] - a[0]
        if k >= px: break
        h.p.mouse.move(*h.at(c[0] * 2, c[1] * 2)); h.p.mouse.wheel(0, -120); h.w(60)
    h.w(300); h.slide(h.at(c[0] * 2, c[1] * 2)[1] - 385); h.still()
def trace(h, *P):
    h.p.keyboard.down('Alt'); h.tap(*P); h.p.keyboard.up('Alt')
def arcs(h, P): [trace(h, P[i + 2], P[i + 1]) for i in range(0, len(P) - 2, 2)]      # an arc: where it ends, then a place on it
def floor(h):      # the flat stone in front: its inner edge follows the low wall, the first riser and the outer wall half an inch away, its outer edge is one long sweep
    h.work('room'); g, J = 0.5 / 12, 1.25; L, Q = faces(h, 'l'), faces(h, 'r'); wall = [q[1] for q in L if q[0] <= -J and q[1][1] > 0.5]; wall = off(wall, g if off(wall, g)[len(wall) // 2][1] > wall[len(wall) // 2][1] else -g)
    far = [(Q[0][1][k] + Q[0][2][k]) / 2 for k in (0, 1)]; r = math.dist(Q[0][1], Q[0][2]) / 2; Q = [q for q in Q if math.dist(far, [(q[1][k] + q[2][k]) / 2 for k in (0, 1)]) > r]; back = [(Q[0][1][k] + Q[0][2][k]) / 2 for k in (0, 1)]; tip = [far[k] + (far[k] - back[k]) / math.dist(far, back) * g for k in (0, 1)]      # the round end of the outer wall
    inn = [q[1] for q in Q if q[0] <= -J][::-1]; out = [q[2] for q in Q if q[0] <= 30]; side = lambda P, k: off(P, g) if (off(P, g)[len(P) // 2][0] - P[len(P) // 2][0]) * k > 0 else off(P, -g); inn, out = side(inn, -1), side(out, 1)
    pw = lambda v: math.copysign(abs(v) ** (2 / 2.4), v); E = [(4.2 + 15.4 * pw(math.cos(t)), 1.5 + 12.1 * pw(math.sin(t))) for t in [math.radians(-4 + 188 * i / 12) for i in range(13)]]
    h.tool('shape'); h.pick('poly'); h.pick('line'); near(h, (3, 7)); W = along(wall, 8); trace(h, W[0]); h.pick('arc'); arcs(h, W); h.pick('line'); trace(h, inn[0]); h.pick('arc'); arcs(h, along(inn, 2)); trace(h, out[0], tip); arcs(h, along(out, 2)); h.pick('line'); trace(h, E[0]); h.pick('arc'); arcs(h, E); h.pick('line'); h.tap(W[0])
    h.say('0.5in'); h.pick('is'); h.pick('floor'); h.let_go()
def bed(h):      # the planter, three inches inside the low wall and the stair, and its hollow for the soil
    h.work('room'); L = faces(h, 'l'); P = [q[2] for q in L]; n = next(i for i, q in enumerate(L) if q[0] > 0 and q[2][0] < 1.5); near(h, (1.5, 2)); P = P[6:n]; k = 1 if math.dist(off(P, .25)[len(P) // 2], (0, 0)) < math.dist(P[len(P) // 2], (0, 0)) else -1
    for d, up, h_ in ((3, None, '14in'), (7, '11', '8in')):
        C = along(off(P, k * d / 12), 14)
        if up: h.press('#shCut')
        h.pick('curve'); trace(h, *C); h.tap(C[0]); h.say(h_)
        if up: h.press('#sMoreSet'); h.card('Above floor', up)
        else: h.pick('is'); h.pick('planter')
        h.let_go()
def gap(h):      # where one steps off the stair the low wall of the gallery is open: as wide as the stair with its walls, and an inch at either side
    h.work('room'); g = [q for q in ([f[1], f[2]] for f in faces(h, 'l'))], [q for q in ([f[1], f[2]] for f in faces(h, 'r'))]; h.level(0); w = next(k for k, q in h.st('walls').items() if q.get('via'))
    s = h.ev('async ([id, A, B]) => { const { splineFrame } = await import("/src/curve.js"), F = splineFrame(__rg.state.walls[id]), near = (P) => { let m = 1e9, at = 0; for (let s = 0; s < 40; s += 0.01) { const p = F.at(s).p; for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], l = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2, u = l ? Math.max(0, Math.min(1, ((p[0] / 2 - a[0]) * (b[0] - a[0]) + (p[1] / 2 - a[1]) * (b[1] - a[1])) / l)) : 0, d = Math.hypot(a[0] + (b[0] - a[0]) * u - p[0] / 2, a[1] + (b[1] - a[1]) * u - p[1] / 2); if (d < m) { m = d; at = s; } } } return at * 6; }; return [near(A), near(B)]; }', [w, [q[1] for q in g[0]], [q[1] for q in g[1]]])
    a, b = min(s) - 1, max(s) + 1.25; h.tool('opening'); h.pick('arch'); h.num('Width', '78'); h.num('Head', '42'); h.tap((-7, -11)); h.w(300); h.press('#sMoreSet'); h.w(400)
    c = h.p.locator('.ctx'); f = lambda n: c.locator('label').filter(has_text=n).locator('input').first; h.field(f('Width'), f'{b - a:.2f}'); h.field(f('From start'), f'{a:.2f}in'); h.hit('Escape'); h.hit('Escape'); return a, b
# ---------- looking at it, and the files. Shadows are off while the view is turned (a frame with them takes seconds without a graphics card) and on again for the picture
def quiet(h, f, tol, tries=60):      # until the view stands still
    was = f()
    for _ in range(tries):
        h.w(1100); now = f()
        if all(abs(a - b) < tol for a, b in zip(was, now)): return now
        was = now
    return was
def eye(h): q = h.ev('__rg.v3d.eye()'); return [q['az'], q['tilt']]
def shadows(h, on):
    h.p.is_visible('#stShadow') or h.press('#sStyle'); s = h.p.locator('#stShadow')
    if s.is_checked() != on: s.click()
    h.w(500); h.press('.sheet-p header button')
def in3(h, whole=False):      # 3D, free to turn and tilt, without the cards of the sun
    if not h.p.is_visible('#sStyle'): h.press('#sPlan'); h.press('#s3d'); h.w(1200)
    for k, want in (('whole', whole), ('iso', False), ('reads', False)):
        b = h.p.locator(f'.tac [data-k={k}]')
        if (b.get_attribute('aria-checked') == 'true') != want: b.click(); h.w(900)
def sun(h, day, hour):      # the day by its button, the hour by a click on the strip
    h.p.locator('.tac').get_by_role('radio', name=day).click(); h.w(700); b = h.p.locator('#sDay').bounding_box(); u = (hour * 60 - FROM) / (TO - FROM); h.p.mouse.click(b['x'] + 8 + (b['width'] - 16) * u, b['y'] + b['height'] / 2); h.w(700); return h.ev('__rg.ui.sun')
def turned(h, turn, tilt):
    for _ in range(6):
        az, t = quiet(h, lambda: eye(h), .05); a, t = (turn - az + 180) % 360 - 180, tilt - t
        if abs(a) < .6 and abs(t) < .6: break
        k = h.ev("document.querySelector('#view3d canvas').getBoundingClientRect().height") / 360; x, y = 340, 400; a, t = max(-150, min(150, a)), max(-80, min(80, t))
        h.p.keyboard.down('Space'); h.p.mouse.move(x, y); h.p.mouse.down(); h.p.mouse.move(x - a * k, y + t * k, steps=5); h.w(80); h.p.mouse.up(); h.p.keyboard.up('Space')
    return [round(v, 1) for v in eye(h)]
def spots(h, p, q):      # where two places (feet, up last, the lower one first) are in the window
    up = h.ev('__rg.stack.levels[__rg.stack.cur].elev') / 12; return sum((h.px3((x[0], x[1], x[2] - up)) for x in (p, q)), [])
def frame(h, p, q, share=.96):      # those two are to be the corners of the picture: nearer with the wheel, then slid sideways with the right button. Up and down the 3D view cannot be slid: it keeps the ground in the middle, so the window is tall and the picture is a part of it
    W, H = h.ev('[innerWidth, innerHeight]'); at = lambda: spots(h, p, q)
    for _ in range(6):
        a = quiet(h, at, 1); k = max(abs(a[2] - a[0]) / W, 2 * abs(a[1] - H / 2) / H, 2 * abs(a[3] - H / 2) / H) / share
        if .97 < k < 1.03: break
        h.p.mouse.move(W / 2, H * .4); [(h.p.mouse.wheel(0, -100 if k < 1 else 100), h.w(60)) for _ in range(max(1, min(60, round(abs(math.log(k)) / .0513))))]
    for _ in range(4):
        a = quiet(h, at, 1); dx = W / 2 - (a[0] + a[2]) / 2
        if abs(dx) < 6: break
        h.p.mouse.move(W / 2 - dx / 2, H * .4); h.p.mouse.down(button='right'); h.p.mouse.move(W / 2 + dx / 2, H * .4, steps=5); h.p.mouse.up(button='right')
    return round(k, 2)
def look(h, path, whole, turn, tilt, p, q, size=(1500, 1500), day=None):
    h.p.set_viewport_size({'width': size[0], 'height': size[1]}); in3(h, whole); shadows(h, False); e = turned(h, turn, tilt); k = frame(h, p, q); shadows(h, True); day and sun(h, *day); W, H = size; a = spots(h, p, q); box = [max(0, min(a[0], a[2]) / W), max(0, min(a[1], a[3]) / H), min(1, max(a[0], a[2]) / W), min(.94, max(a[1], a[3]) / H)]
    if not day: h.hit('\\'); h.w(900); h.hit('\\'); h.w(1500)      # the bar of the 3D view put away: the light is then the soft one of the drawing, not the sun of an hour
    r = T.saved(h, lambda: h.press('#sShot') if day else h.more('#mShot'), path, lambda im: im.crop([round(v * (im.width if i % 2 == 0 else im.height)) for i, v in enumerate(box)])); return [e, k, r]
PARTS = ('room', 'gallery', 'front', 'door', 'climb', 'bend', 'make', 'gap', 'floor', 'bed')
VIEWS = [('3d', 0, 9, (-14, 18, -1.3), (20.9, 18, 17.6)), ('3d-below', -6, -8, (-17, 18, -1), (21, 18, 19)), ('3d-above', 12, 50, (-21, 18, 14), (23, -21, 24))]      # which way one looks, how far down, and the two corners of the picture
def draw(h):
    for f in PARTS:
        if f == 'floor': h.level(1)
        globals()[f](h)
    h.work('look'); r = {}
    for n, k in ((2, 0), (1, 1)): h.level(k); r[f'Level {n}'] = h.checks()
    return r
def cut(h, y, path):      # the sheet of the app: a section through both levels, up the plan, over the plan it is cut from
    h.more('#mSheet'); h.w(900); h.more('#mStyle'); h.p.locator('#stSecOn').click(); h.w(900); h.p.locator('#stAll').click(); h.w(900); r = h.p.locator('#stSec'); lo, n = h.ev('[__rg.A.oy, __rg.A.H]'); b = r.bounding_box(); h.p.mouse.click(b['x'] + 8 + (b['width'] - 16) * (y * 2 - lo) / n, b['y'] + b['height'] / 2); h.w(1500); got = float(r.input_value()); h.press('.sheet-p header button')
    h.p.set_viewport_size({'width': 1440, 'height': 1500}); h.w(900); h.hit('0'); h.w(900); h.p.mouse.move(720, 750); h.p.mouse.wheel(0, 100); h.w(900); u, v = h.at(2 * X0, 2 * Y0), h.at(2 * X1, 2 * Y1); w = v[0] - u[0]; r = T.window(h, path, (u[0] - .3 * w, 115, v[0] + .3 * w, 1425)); return r, round((got / 100 * n + lo) / 2, 2)
def finish(h, b):
    f = lambda s: OUT / f'{NAME}-{s}.png'; OUT.mkdir(parents=True, exist_ok=True); i, name = NAME.split('-', 1); res = {'ifc': T.ifc(h, i)}
    with h.p.expect_download() as d: h.press('#sJob'); h.press('#mSave')
    d.value.save_as(OUT / f'{NAME}.stroom.json'); was = h.ev(T.SAME); h.work('end')
    # the rest is looked at in the saved file, opened again on an empty table: the drawings in a window of twice the points
    q = Bench(b.new_context(viewport={'width': 1440, 'height': 900}, device_scale_factor=2, accept_downloads=True), h.url); q.start(); q.p.set_viewport_size({'width': 1440, 'height': 900}); res['again'] = T.again(q, i, name, was); q.p.set_viewport_size({'width': 1440, 'height': 900})
    for k, s in ((1, 'plan'), (0, 'plan-gallery')): q.level(k); q.hit('0'); q.w(900); u, v = q.at(2 * X0, 2 * Y0), q.at(2 * X1, 2 * Y1); res[s] = T.window(q, f(s), (u[0] - 60, u[1] - 25, v[0] + 30, v[1] + 25))
    q.level(1); res['section'] = cut(q, 2.5, f('section')); q.p.context.close()
    q = Bench(b.new_context(viewport={'width': 1600, 'height': 1000}, accept_downloads=True), h.url); q.start(); T.again(q, i, name, was); q.level(1); q.tap((9, -1)); q.w(600); q.p.locator('.ctx button').first.click(); q.w(3000); res['detail'] = T.saved(q, lambda: q.p.click('#sdPng'), f('detail')); q.p.locator('.sd').get_by_role('button', name='Close', exact=True).click(); q.w(500); q.hit('Escape'); q.level(0)
    for s, turn, tilt, lo, hi in VIEWS: res[s] = look(q, f(s), False, turn, tilt, lo, hi)
    res['errors'] = list(h.errors) + list(q.errors); q.p.context.close(); return res

def main():
    s = socket.socket(); s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]; s.close(); srv = subprocess.Popen(['python3', str(ROOT / 'tools/serve.py'), str(port)], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); url = f'http://127.0.0.1:{port}/'; r = {}; t = time.time()
    for _ in range(80):
        try: urllib.request.urlopen(url, timeout=1); break
        except OSError: time.sleep(.1)
    try:
        with sync_playwright() as pw:
            b = pw.chromium.launch(channel='chrome', args=['--use-angle=metal']); h = Bench(b.new_context(viewport={'width': 1600, 'height': 1000}, accept_downloads=True), url); h.start(); r['checks'] = draw(h); r['count'] = h.count; r['seconds to draw'] = round(time.time() - t)
            if 'draw' not in sys.argv: r.update(finish(h, b))
            b.close()
    finally: srv.terminate(); r['seconds'] = round(time.time() - t); print(json.dumps(r, indent=1, ensure_ascii=False), flush=True)
    return any(x[0] == 'hard' for L in r.get('checks', {'': [['hard']]}).values() for x in L)
if __name__ == '__main__': sys.exit(main())
