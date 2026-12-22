#!/usr/bin/env python3
"""The examples of docs/geometry/examples, made with the tools: every line, number and button below goes through the pointer and the keyboard of the Studio, on an empty lot.
Nothing is placed by the script: there is no __rg.commit here (docs/geometry/SHAPES.md, "No faking"). The script only looks: where a point is on the screen, and what came of it.
Run: ~/.venvs/stroom-e2e/bin/python tests/bench/shapes_examples.py [01 02 ...] [film]      OUT=folder writes elsewhere; STEPS=folder keeps a picture of the window at the end of each
These are studies of the tools. They are not real buildings on real sites, and every file says (example)."""
import base64, json, math, os, shutil, socket, subprocess, sys, tempfile, time, urllib.request
from pathlib import Path
ROOT = Path(__file__).resolve().parents[2]; sys.path.insert(0, str(ROOT / 'tests/studio'))
import run as R
from playwright.sync_api import sync_playwright
OUT = Path(os.environ.get('OUT', ROOT / 'docs/geometry/examples')); STEPS = os.environ.get('STEPS'); MADE = {}
def example(i, name, title): return lambda f: MADE.__setitem__(i, (name, title, f)) or f


class Hand(R.App):
    """A person at the Studio, counted (not counted: the wheel, and Esc to let go at the end). Plan places are in feet from the first point (x right, y down the page); places in 3D are (x, y, up) in feet."""
    def begin(self, first='rect', zoom=0, at=(720, 340)):      # Shape, then how to draw, then the wheel to the size wanted (the start card is in the way until a way of drawing is picked)
        self.wide = True; self.clicks = self.drags = self.keys = 0; self.numbers = []; self.reset([]); self.press('.dock .ti[data-k=shape]'); self.w(450); self.pick(first)
        if zoom: self.wheel(zoom, at)
    def wheel(self, n, at=(720, 340)):      # the wheel over the drawing: n < 0 goes further out
        self.move(*at)
        for _ in range(abs(n)): self.p.mouse.wheel(0, -120 if n > 0 else 120); self.w(40)
        self.w(350)
    def slide(self, dy): self.move(720, 340); [(self.p.mouse.wheel(0, 30 if dy > 0 else -30), self.w(30)) for _ in range(round(abs(dy) / 30))]; self.w(350)      # two fingers: the plan slides
    # the pointer goes there. In the film it glides, and a ring shows where it is (a recorded page has no pointer of its own)
    film, was = False, (720, 450)
    def move(self, x, y, steps=1):
        if self.film:
            a, b = self.was; n = max(6, min(34, int(math.dist(self.was, (x, y)) / 16)))
            for i in range(1, n + 1): k = i / n; k = k * k * (3 - 2 * k); self.p.mouse.move(a + (x - a) * k, b + (y - b) * k); self.p.wait_for_timeout(11)
        self.p.mouse.move(x, y, steps=1 if self.film else steps); self.was = (x, y)
    def over(self, e):
        if self.film: e.wait_for(); b = e.bounding_box(); self.move(b['x'] + b['width'] / 2, b['y'] + b['height'] / 2); self.w(160)
    # ---- buttons, keys, numbers
    def press(self, sel): self.clicks += 1; self.over(self.p.locator(sel).first); self.p.locator(sel).first.click(); self.w(260)
    def tool(self, k): self.press(f'.dock .ti[data-k={k}]'); self.w(400)
    def pick(self, k): self.press(f'.tac [role=radio][data-k="{k}"]')
    def hit(self, k): self.keys += 1; self.p.keyboard.press(k); self.w(260)
    def num(self, name, v):      # double-click a knob, type, Enter
        self.clicks += 1; self.numbers.append(f'{name} {v}'); k = self.p.locator('.tac .kn:visible').filter(has=self.p.get_by_text(name, exact=True)).first; self.over(k.locator('canvas')); k.locator('canvas').dblclick(); self.w(80); self.write(str(v)); self.p.keyboard.press('Enter'); self.w(320); assert not k.locator('input').count(), f'{name} did not take {v}: {R.tray(self)}'
    def card(self, name, v):      # a number on the card of what is picked
        self.clicks += 1; self.numbers.append(f'{name} {v}'); i = self.p.locator('.ctx label', has_text=name).locator('input').first; i.click(); i.fill(str(v)); i.press('Enter'); self.w(320)
    def write(self, t): self.p.keyboard.type(t, delay=110 if self.film else 0); self.w(350 if self.film else 20)
    def say(self, t): self.numbers.append(t); self.write(t); self.w(90); self.p.keyboard.press('Enter'); self.w(320)      # typed while drawing
    def free(self, q):
        e = self.ev("([x, y]) => { const e = document.elementFromPoint(x, y); return e && (e.tagName === 'CANVAS' && !e.closest('.panel,.tac,.dock,.ctx') || e.closest('#view3d')) ? '' : e ? e.className || e.tagName : 'outside the window'; }", list(q)); assert not e, f'{q} is under {e}'
    # ---- on the plan
    def to(self, x, y): self.still(); q = self.at(x * 2, y * 2); self.move(*q, steps=6); self.w(70); return q
    def tap(self, *P, **k):
        for x, y in P: self.clicks += 1; q = self.to(x, y); self.free(q); self.p.mouse.click(*q, **k); self.w(180)
    def rect(self, a, b): self.pick('rect'); self.tap(a, b)
    def circle(self, c, r): self.pick('circle'); self.tap(c); self.to(c[0] + r, c[1]); self.say(str(r))
    # ---- in 3D
    def wheel3(self, n): self.move(720, 330); [(self.p.mouse.wheel(0, -120 if n > 0 else 120), self.w(60)) for _ in range(abs(n))]; self.w(500)
    def in3(self): self.press('#s3d'); self.w(1100)
    def plan(self): self.press('#sPlan'); self.w(700)
    def whole(self): self.keys += 1; self.p.keyboard.press('0'); self.w(500)
    def px3(self, p): return self.ev('p => __rg.v3d.toClient(p)', [q * 12 for q in p])
    def to3(self, p): q = self.px3(p); self.move(*q, steps=6); self.w(110); return q
    def tap3(self, *P):
        for p in P: self.clicks += 1; q = self.to3(p); self.free(q); self.p.mouse.click(*q); self.w(260)
    # a rectangle on a level face, corner to corner
    def top(self, x0, y0, x1, y1, z, i=0): self.pick('rect'); self.tap3((x0 + i, y0 + i, z), (x1 - i, y1 - i, z)); return [q['p'] for q in self.ev('JSON.parse(JSON.stringify(__rg.studio.api.shapes.out[0]?.profile.pts || []))')], self.ev('__rg.studio.api.shapes.out[0]?.host?.kind')
    def pull(self, p, q):      # take hold at p, drag to where q is seen, let go
        self.drags += 1; A = self.to3(p); self.free(A); B = self.px3(q); self.p.mouse.down(); self.move(*B, steps=14); self.w(140); r = R.chip(self); self.p.mouse.up(); self.w(420); return r
    def pull_to(self, p, d, t):      # start a pull at p, a little way along d, then type how far
        self.drags += 1; self.numbers.append(f'pull {t}'); A = self.to3(p); self.free(A); B = self.px3([p[i] + d[i] for i in range(3)]); self.p.mouse.down(); self.move(*B, steps=8); self.w(120); self.p.keyboard.type(t); self.w(80); self.p.keyboard.press('Enter'); self.p.mouse.up(); self.w(420)
    def turn(self, n=1):      # the view a quarter round for each: Space held, and a drag on the paper, no faster than a hand
        for _ in range(abs(n)):
            self.drags += 1; self.p.keyboard.down('Space'); self.move(400, 560); self.p.mouse.down()
            for i in range(1, 9): self.move(400 + (28 if n > 0 else -28) * i, 560); self.w(30)
            self.p.mouse.up(); self.p.keyboard.up('Space'); self.w(900)
    # ---- what came of it
    def shapes(self): return R.all_(self)
    def last(self): return self.shapes()[-1]
    def let_go(self):
        for _ in range(4):
            if self.ids() or self.ev('__rg.studio.api.shapes.busy()'): self.p.keyboard.press('Escape'); self.w(150)


@example('01', 'stepped-building', 'One block pulled up, then six more out of its top, each set back from the last, and a gate pushed in')
def _(h):
    h.begin('rect', -4); h.tap((-48, -32), (48, 32)); h.say('12'); h.in3(); h.whole()
    for n in range(1, 7):
        z = n * 12; x0, y1 = -48 + 12 * n, 32 - 8 * n; h.top(x0, -32, 48, y1, z); h.pull_to(((x0 + 48) / 2, (y1 - 32) / 2, z), (0, 0, 6), '12'); h.whole()
    h.pick('rect'); h.tap3((-12, 32, .1), (12, 32, 9)); h.pull((0, 32, 4), (0, 12, 4)); h.whole()

@example('02', 'square-to-circle', 'A loft from a square to a circle to a wider circle, smooth')
def _(h):
    h.begin('rect'); h.in3(); h.pick('loft'); h.tap3((-30, -30, 0)); h.to3((20, 20, 0)); h.say('60 x 60')
    h.num('Next one up', "54'"); h.pick('circle'); h.tap3((0, 0, 54)); h.to3((10, 0, 54)); h.say('13')
    h.press('#shAdd'); h.num('Height', "96'"); h.whole(); h.num('Size', "44'"); h.pick('smooth'); h.whole()

@example('03', 'twisting-tower', 'One square pulled up, tapered and turned, and one floor repeated up it with the same turn')
def _(h):
    h.begin('rect', -4); h.wide = False; h.tap((-28, -28), (28, 28)); h.say('240'); h.num('Taper', 52); h.num('Twist', 120)
    h.pick('rect'); h.tap((-32, -32), (32, 32)); h.say('1'); h.pick('is'); h.pick('floor'); h.pick('copies'); h.num('Copies', 21); h.num('Each', "12'"); h.num('Turn each', 6); h.num('Size each', 97); h.in3(); h.whole()

@example('04', 'moulding', 'A moulding: one outline carried along a path that bends')
def _(h):
    h.begin('poly', 9); h.pick('sweep'); I = lambda *P: h.tap(*[(x / 12, 1 - y / 12) for x, y in P])
    I((0, 0), (18, 0), (18, 5), (17, 5)); h.pick('arc'); I((17, 11), (20, 8)); h.pick('line'); I((15, 11), (15, 12)); h.pick('arc'); I((8, 20), (10, 14)); h.pick('line'); I((8, 21), (6, 21)); h.pick('arc'); I((6, 25), (8, 23)); h.pick('line'); I((0, 25), (0, 0))
    h.pick('curve'); h.wheel(-9); h.tap((-9, 7), (-2, 7), (3, 3), (6, -3), (13, -5)); h.hit('Enter'); h.in3(); h.whole()

@example('05', 'dome', 'A dome: one section turned about a line, three quarters round')
def _(h):
    h.begin('poly', -3); h.pick('revolve')
    h.tap((29, 24), (33, 24), (33, 8), (32, 8), (32, 6)); h.pick('arc'); h.tap((4, -18), (25, -10)); h.pick('line'); h.tap((4, -16)); h.pick('arc'); h.tap((29, 8), (23, -9)); h.pick('line'); h.tap((29, 24))
    h.num('Hollow', "4'"); h.num('Angle', 270); h.in3(); h.turn(-1); h.whole()

@example('06', 'round-opening', 'A round opening pushed through a mass, and another through a real wall')
def _(h):
    h.begin('rect', -2); h.tap((-22, -10), (22, 0)); h.say('24'); h.tool('wall'); h.num('Thickness', '18'); h.tap((-26, 18), (26, 18)); h.hit('Escape')
    h.tool('shape'); h.in3(); h.whole(); h.pick('circle'); h.tap3((6, 0, 12.5)); h.to3((8, 0, 12.5)); h.say('9.5'); h.pull((6, 0, 12.5), (6, -10, 12.5))
    h.pick('circle'); h.tap3((-10, 18.75, 5)); h.to3((-8, 18.75, 5)); h.say('3.5'); h.pull((-10, 18.75, 5), (-10, 17.25, 5))

@example('07', 'wavy-tower', 'Fourteen storeys of balconies and a roof from one circle: a wave, a repeat and a turn. The guard follows the waving edge. The glass is a real curtain wall, a level at a time')
def _(h):
    h.begin('circle', -4); h.wide = False; h.tap((0, 0)); h.to(20, 0); h.say('30'); h.say('0.8'); h.pick('is'); h.pick('floor'); h.pick('wave'); h.num('Waves', 3); h.num('Depth', "4'"); h.pick('copies'); h.num('Copies', 15); h.num('Each', "10'"); h.num('Turn each', 10); h.let_go()
    h.pick('sweep'); h.pick('rect'); h.tap((-44, -20)); h.to(-42, -18); h.say('0.1 x 3.5'); h.press('#shAlong'); h.tap((0, 0)); h.pick('is'); h.pick('rail'); h.pick('copies'); h.num('Copies', 14); h.num('Each', "10'"); h.num('Turn each', 10); h.let_go()
    h.tool('wall'); h.pick('curtain'); h.pick('circle'); h.tap((0, 0), (22, 0)); h.hit('Escape')
    h.press('#sLevel'); [h.press('#mAddLevel') for _ in range(13)]; h.hit('Escape'); h.tool('light'); h.pick('2'); h.num('Time of day', '14:00'); h.in3(); h.whole()

@example('08', 'folded-roof-house', 'A small house: real walls, a door, windows, and one folded roof over the walls')
def _(h):
    h.begin('rect', 0); h.tool('wall'); h.num('Thickness', '6'); h.tap((-22, -12), (18, -12), (18, 10), (2, 10), (2, 4), (-22, 4), (-22, -12)); h.hit('Escape')
    h.tool('opening'); h.pick('door'); h.num('Width', '36'); h.tap((-2.5, 4)); h.pick('window'); h.num('Width', '72'); h.num('Sill', '12'); h.num('Head', '96'); h.tap((-15, 4), (10, 10), (-22, -4)); h.hit('Escape')
    h.tool('shape'); h.pick('slope'); h.press('#shWalls'); h.num('Pitch', 14); h.num('Eaves', '0')
    for q in ((-22.25, -4), (10, 10.25)): h.tap(q); h.num('This side', 36)
    h.in3(); h.whole()

@example('09', 'nautilus', 'Half a dome, turned and made smaller eleven times round one point; a path and its doors through all of them; a spire')
def _(h):
    h.begin('poly', -7); h.pick('revolve')
    h.tap((26, -14), (28, -14)); h.pick('arc'); h.tap((0, -42), (20, -34)); h.pick('line'); h.tap((0, -40)); h.pick('arc'); h.tap((26, -14), (18.5, -32.5)); h.num('Angle', 180); h.hit('r')
    h.pick('copies'); h.pick('round'); h.num('Copies', 12); h.num('Radius', "56'"); h.num('Turn each', 34); h.num('Size each', 86); X, Y = [q / 12 for q in h.last()['repeat']['about'][:2]]; h.let_go()
    way = [(X + 56 * .86 ** t * math.cos(math.radians(34 * t - 90)), Y + 56 * .86 ** t * math.sin(math.radians(34 * t - 90))) for t in [-1.3 + .8 * i for i in range(14)]]
    h.pick('sweep'); h.slide(120); h.pick('rect'); h.tap((-90, 20)); h.to(-84, 22); h.say('5 x 0.5'); h.pick('curve'); h.tap(*way); h.hit('Enter'); h.let_go()
    h.press('#shCut'); h.pick('sweep'); h.pick('poly'); near = h.to(-88, 37); h.wheel(6, near); h.pick('line'); h.tap((-90, 40), (-86, 40), (-86, 35)); h.pick('arc'); h.tap((-90, 35), (-88, 33)); h.pick('line'); h.tap((-90, 40)); h.wheel(-6, near); h.press('#shAlong'); h.tap(way[-1]); h.press('#sMoreSet'); h.card('Above floor', '6'); h.let_go()
    h.pick('loft'); h.circle((X, Y), 4.5); h.num('Next one up', "84'"); h.press('#shLift'); h.pick('form'); h.press('#shPoint'); h.in3(); h.turn(-1); h.whole()

@example('10', 'long-house', 'The long house with hipped roofs (docs/geometry/BENCHMARK-hip-roof-house.md), as far as the tools go: sizes are estimates')
def _(h):
    level = lambda n: (h.press('#sLevel'), h.press(f'.lvls .lv-r >> nth={n}'), h.hit('Escape'))
    h.begin('rect', -2); h.tool('wall'); h.num('Thickness', '8'); h.tap((-34, -16), (14, -16), (14, 4), (-34, 4), (-34, -16)); h.hit('Escape'); h.press('#sLevel'); h.press('#mAddLevel'); h.hit('Escape')
    h.tool('opening'); h.pick('window'); h.num('Width', '96'); h.num('Sill', '18'); h.num('Head', '96'); h.tap((-26, 4), (-10, 4), (6, 4), (-34, -6))
    h.tool('shape'); h.pick('slope'); h.press('#shWalls'); h.num('Pitch', 5); h.num('Eaves', "3'"); h.let_go(); level(1)
    h.tool('wall'); h.num('Thickness', '8'); h.tap((14, -14), (40, 1), (30, 18.32), (14, 9.08), (14, 4)); h.hit('Escape')
    h.tool('opening'); h.pick('window'); h.num('Width', '120'); h.num('Sill', '6'); h.num('Head', '96'); h.tap((-26, 4), (-13, 4), (1, 4), (-34, -6), (22, 13.7))
    h.pick('door'); h.num('Width', '42'); h.tap((9, 4)); h.hit('Escape')
    h.tool('shape'); h.pick('slope'); h.pick('poly'); h.tap((14, -14), (40, 1), (30, 18.32), (14, 9.08), (14, -14)); h.let_go(); h.pick('extrude'); h.rect((-34, 5), (12, 14)); h.say('1'); h.pick('is'); h.pick('floor'); h.press('#sMoreSet'); h.card('Above floor', '-9'); h.let_go(); level(0)
    h.pick('extrude'); h.rect((-14, -9), (-8, -6)); h.say('20'); h.let_go(); h.in3(); h.whole()

# ---------- the picture, the file, and the file opened again ----------
SAME = '''async () => { const S = await import('/src/solids.js'), C = await import('/src/carve.js'), P = __rg.project, out = { levels: [] }; for (const l of __rg.studio.api.levels()) { const s = JSON.parse(JSON.stringify(__rg.levelState(l.id))); out.levels.push({ name: l.name, h: l.height, shapes: s.shapes || {}, walls: s.walls, wins: s.wins, doors: s.doors, bodies: S.exactly(() => C.shapesOf(s)).bodies.map((b) => { const q = S.quantities(b.mesh); return [b.ids, Math.round(q.volume), q.box.lo.map(Math.round), q.box.hi.map(Math.round), b.mesh.t.length]; }) }); } return out; }'''
# the app's own picture (Save a picture), without its line of text, cut to what is drawn with the same margin round every example
PICTURE = """async ([W, H, share]) => { const im = new Image(); im.src = __rg.v3d.exportPNG(''); await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d'); x.drawImage(im, 0, 0); const d = x.getImageData(0, 0, c.width, c.height).data, bg = [d[0], d[1], d[2]]; let a = 1e9, b = 1e9, e = -1, f = -1;
  for (let j = 0; j < c.height; j++) for (let i = 0; i < c.width; i++) { const k = (j * c.width + i) * 4; if (Math.abs(d[k] - bg[0]) + Math.abs(d[k + 1] - bg[1]) + Math.abs(d[k + 2] - bg[2]) > 12) { if (i < a) a = i; if (i > e) e = i; if (j < b) b = j; if (j > f) f = j; } } const w = e - a + 1, h = f - b + 1, k = Math.min((W * share) / w, (H * share) / h), o = document.createElement('canvas'); o.width = W; o.height = H; const y = o.getContext('2d'); y.fillStyle = `rgb(${bg})`; y.fillRect(0, 0, W, H); y.imageSmoothingQuality = 'high'; y.drawImage(c, a, b, w, h, (W - w * k) / 2, (H - h * k) / 2, w * k, h * k); return [o.toDataURL('image/png').split(',')[1], a > 2 && b > 2 && e < c.width - 3 && f < c.height - 3, w, h]; }"""
def picture(h, path): png, whole, w, hh = h.ev(PICTURE, [2000, 1600, .8] if h.wide else [1600, 2000, .82]); path.write_bytes(base64.b64decode(png)); return whole, [w, hh]
def finish(h, i, name, title):
    h.let_go(); h.w(700); h.ev('(() => {})()'); OUT.mkdir(parents=True, exist_ok=True); whole, wide = picture(h, OUT / f'{i}-{name}.png')
    if STEPS: h.p.screenshot(path=f'{STEPS}/{i}-end.png')
    was = h.ev(SAME); 
    with h.p.expect_download() as d: h.key('/'); h.p.keyboard.type('save to a file'); h.w(150); h.key('Enter')
    data = json.loads(Path(d.value.path()).read_text()); data['project']['name'] = f"{name.replace('-', ' ').capitalize()} (example)"; f = OUT / f'{i}-{name}.stroom.json'; f.write_text(json.dumps(data, separators=(',', ':')))
    errors = list(h.errors); h.reset([]); h.p.set_input_files('#file', str(f)); h.w(1500); again = h.ev(SAME); L = [s for l in was['levels'] for s in l['shapes'].values()]
    return {'same': again == was, 'whole': whole, 'pixels': wide, 'clicks': h.clicks, 'drags': h.drags, 'keys': h.keys, 'numbers': len(h.numbers), 'typed': h.numbers, 'shapes': len(L), 'walls': sum(len(l['walls'] or {}) for l in was['levels']), 'levels': len(was['levels']), 'errors': errors, 'checks': h.ev("__rg.A.checks.filter(c => c.kind === 'geometry').map(c => c.msg || c.say).slice(0, 4)"), 'bodies': [b[4] for l in was['levels'] for b in l['bodies']]}

# ---------- a hand making example 02 from nothing, as a film ----------
RING = """() => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;left:0;top:0;width:22px;height:22px;margin:-11px 0 0 -11px;border:2px solid #111211;border-radius:50%;background:rgba(17,18,17,.12);pointer-events:none;z-index:2147483647;transition:scale .12s'; document.body.append(d); addEventListener('pointermove', (e) => { d.style.translate = `${e.clientX}px ${e.clientY}px`; }, true); addEventListener('pointerdown', () => { d.style.scale = '.62'; }, true); addEventListener('pointerup', () => { d.style.scale = '1'; }, true); }"""
def film(b, url, i='02'):
    name, title, f = MADE[i]; h = Hand(b.new_context(viewport={'width': 1440, 'height': 900}), url); first = h.reset; L = []; d = Path(tempfile.mkdtemp())
    def shot(e): n = d / f'{len(L):05}.jpg'; n.write_bytes(base64.b64decode(e['data'])); L.append((e['metadata']['timestamp'], n)); h.c.send('Page.screencastFrameAck', {'sessionId': e['sessionId']})
    def reset(*a, **k): first(*a, **k); h.film = True; h.ev(RING); h.move(720, 200); h.w(300); h.c = h.ctx.new_cdp_session(h.p); h.c.on('Page.screencastFrame', shot); h.c.send('Page.startScreencast', {'format': 'jpeg', 'quality': 92, 'maxWidth': 1440, 'maxHeight': 900}); h.w(600)
    h.reset = reset; f(h); h.let_go(); h.w(700); h.turn(1); h.w(1300); h.c.send('Page.stopScreencast'); h.w(200); out = OUT / f'{i}-{name}-by-hand.mp4'
    (d / 'list').write_text(''.join(f"file '{n}'\nduration {max(.001, (L[k + 1][0] if k + 1 < len(L) else t + 1.2) - t):.4f}\n" for k, (t, n) in enumerate(L)) + f"file '{L[-1][1]}'\n")
    subprocess.run(['ffmpeg', '-loglevel', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', str(d / 'list'), '-vf', 'fps=30,scale=1440:900', '-c:v', 'libx264', '-crf', '20', '-preset', 'slow', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', str(out)], check=True); shutil.rmtree(d); print(f'film {out} {len(L)} frames, {out.stat().st_size // 1024} KB, {h.clicks} clicks, {len(h.numbers)} numbers')

def main():
    want = [x for x in sys.argv[1:] if x != 'film']; s = socket.socket(); s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]; s.close(); bad = 0
    srv = subprocess.Popen(['python3', str(ROOT / 'tools/serve.py'), str(port)], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); url = f'http://127.0.0.1:{port}/'
    for _ in range(80):
        try: urllib.request.urlopen(url, timeout=2); break
        except Exception: time.sleep(.3)
    try:
        with sync_playwright() as pw:
            b = pw.chromium.launch(channel='chrome', args=['--use-angle=metal']); h = Hand(b.new_context(accept_downloads=True), url)
            for i, (name, title, f) in MADE.items():
                if (want and i not in want) or sys.argv[1:] == ['film']: continue
                h.errors.clear()
                try: f(h); r = finish(h, i, name, title); ok = r['same'] and r['whole'] and not r['errors']
                except Exception as e: ok, r = False, f'{type(e).__name__}: {str(e)[:500]} | tray: {R.tray(h) if h.p else ""}'; STEPS and h.p and h.p.screenshot(path=f'{STEPS}/{i}-stopped.png')
                bad += not ok; print(f'{"OK  " if ok else "FAIL"} {i} {title}\n     {json.dumps(r, ensure_ascii=False)}', flush=True)
            if 'film' in sys.argv: film(b, url)
            b.close()
    finally: srv.terminate()
    sys.exit(bool(bad))
if __name__ == '__main__': main()
