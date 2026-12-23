#!/usr/bin/env python3
"""Stair examples 02, 03 and 04 (docs/geometry/examples/stairs): a straight house stair on stringers, a steel spiral round a pole, and a half-turn stair of stone and plaster.
All of it is drawn with the pointer and typed on the keyboard, in the app as anybody sees it. The script changes nothing by itself: it reads where a place is on the screen, and what came of it.
Run: ~/.venvs/stroom-e2e/bin/python tests/bench/stairs_three.py [02 03 04] [draw | views]      draw: no pictures or files, only the drawing and its checks. OUT=folder writes elsewhere, STEPS=folder keeps the window at each step
views: only the 3D views again, from the file saved before. The check of the IFC file needs pytest beside IfcOpenShell: IFCPY=folder names where it is, if it is not installed there
The sizes are test choices: these are not real buildings. What the hands do is counted in the page as it arrives there, for the stair, for the room, and for looking at it and saving it"""
import math, json, os, socket, subprocess, sys, time, urllib.request
from pathlib import Path
ROOT = Path(__file__).resolve().parents[2]; sys.path[:0] = [str(ROOT / 'tests/studio'), str(ROOT / 'tests/bench')]
import run as R
from shapes_examples import Hand
from playwright.sync_api import sync_playwright
OUT = Path(os.environ.get('OUT', ROOT / 'docs/geometry/examples/stairs')); STEPS = os.environ.get('STEPS'); MADE = {}
def example(i, name): return lambda f: MADE.__setitem__(i, (name, f)) or f

# a press let go where it was is a click, one that moved is a drag, characters ended by Enter are one typed value, any other key is a key
TALLY = '''(() => { const T = window.__tally = { click: 0, drag: 0, typed: 0, key: 0, said: [] }; let at = null, t = ''; const loose = () => { T.key += t.length; t = ''; };
  addEventListener('pointerdown', (e) => { at = [e.clientX, e.clientY]; loose(); }, true); addEventListener('pointerup', (e) => { if (at) T[Math.hypot(e.clientX - at[0], e.clientY - at[1]) > 4 ? 'drag' : 'click']++; at = null; }, true);
  addEventListener('keydown', (e) => { if (e.key.length === 1 && !e.ctrlKey && !e.metaKey) t += e.key; else if (e.key === 'Enter' && t) { T.typed++; T.said.push(t); t = ''; } else if (!['Control', 'Meta', 'Shift', 'Alt'].includes(e.key)) { loose(); T.key++; } }, true); })()'''
# what is in the file, and what is made of it: every level as it was drawn, and every part of every stair by its volume and its box
SAME = '''async () => { const D = await import('/src/stairdraw.js'), L = await import('/src/loft.js'), out = []; for (const l of __rg.studio.api.levels()) out.push([l.name, l.height, JSON.parse(JSON.stringify(__rg.levelState(l.id)))]);
  const parts = (__rg.A.stairs || []).flatMap((pl) => D.partsFor(pl).parts.map((p) => [p.id, p.mat, Math.round(L.volume(p) * 1e4), ...[0, 1, 2].flatMap((k) => { const V = p.v.map((v) => v[k]); return [Math.round(Math.min(...V) * 100), Math.round(Math.max(...V) * 100)]; })])); return { out, parts }; }'''


class Maker(Hand):
    """Places in feet from the middle of the room: x to the right, y towards the eye"""
    def start(self):
        self.wide = True; self.clicks = self.drags = self.keys = 0; self.numbers = []; self.count, self.part, self.lists = {}, None, {}; self.ctx.add_init_script(TALLY); self.reset([]); self.p.set_default_timeout(120000)
    def work(self, name):      # from here on it counts for this part
        now = json.loads(self.ev('JSON.stringify(__tally)'))
        if self.part:
            q = self.count.setdefault(self.part, {'click': 0, 'drag': 0, 'typed': 0, 'key': 0, 'said': []})
            for k in q: q[k] = q[k] + (now[k][len(self.t0[k]):] if k == 'said' else now[k] - self.t0[k])
        self.part, self.t0 = name, now
    def step(self, n):
        if STEPS: self.p.screenshot(path=f'{STEPS}/{n}.png')
    # ---- buttons
    def pick(self, k): self.press(f'.tac [role=radio][data-k="{k}"]:visible')
    def page(self, k): self.pick(k)      # Shape, Make, Finish
    def level(self, n): self.press('#sLevel'); self.press(f'.lvls .lv-r >> nth={n}'); self.hit('Escape')      # 0 is the top one
    def more(self, item): self.press('#sMore'); self.press(item)
    # ---- the card of what is picked: a group, a size typed, a word of a list (opened with the pointer, the word typed)
    def group(self, name):
        b = self.p.locator(f'.stg-h[data-g="{name}"]').first
        if b.get_attribute('aria-expanded') != 'true': b.click(); self.w(250)
    def field(self, loc, v): loc.click(click_count=3); self.p.keyboard.type(str(v)); self.p.keyboard.press('Enter'); self.w(400)
    def size(self, name, v): self.field(self.p.locator('.ctx .stg').get_by_label(name, exact=True).first, v)
    def choose(self, name, v):
        s = self.p.locator('.ctx .stg').get_by_label(name, exact=True).first; s.click(); self.lists[self.part] = self.lists.get(self.part, 0) + 1; self.w(120); self.p.keyboard.type(v); self.p.keyboard.press('Enter'); self.w(400)
        s = self.p.locator('.ctx .stg').get_by_label(name, exact=True).first; got = s.evaluate('(e) => e.selectedOptions[0].textContent'); assert got == v, f'{name}: {got}, not {v}'
    def off(self): [self.hit('Escape') for _ in range(2)]
    def line(self, name): self.p.locator('.tac').get_by_role('radio', name=name, exact=True).first.click(); self.w(250)
    # ---- the room
    def box(self, x, y, thick, zoom):      # four walls, and the same again one level up
        self.work('room'); self.tool('wall'); self.num('Thickness', thick); self.wheel(zoom); self.tap((-x, -y), (x, -y), (x, y), (-x, y), (-x, -y)); self.hit('Escape'); self.press('#sLevel'); self.press('#mAddLevel'); self.hit('Escape')
    def front(self, at, wide, head):      # the side one looks in from: a wide flat opening. Asked for as an arch, then made flat in its wall
        self.p.is_visible('.tac [role=radio][data-k=arch]') or self.tool('opening'); self.pick('arch'); self.num('Width', wide); self.num('Head', head); self.tap(at); self.step('front-a'); self.off(); self.tool('select'); self.tap(at); self.step('front-b'); self.press('#sElev' if self.p.is_visible('#sElev') else '.ctx button[aria-label*="elevation" i]'); self.w(900); self.pick('rect'); self.step('front-c'); self.press('#sBack'); self.w(500); self.off()
    # ---- what came of it
    def checks(self):
        for _ in range(240):
            self.w(500)
            if not self.ev('__rg.studio.api.pull.checking'): break
        else: raise AssertionError('the check of the stair did not end')
        return self.ev("__rg.studio.api.problems().map((c) => [c.level, c.msg])")
    # ---- in 3D. Shadows are switched off while the view is turned (a frame with them takes a second without a graphics card) and on again for the picture
    def shadows(self, on):
        self.more('#mStyle'); s = self.p.locator('#stShadow')
        if s.is_checked() != on: s.click()
        self.w(400); self.press('.sheet-p header button'); self.w(300)
    def in3(self, whole=False):
        if not self.ev('__rg.ui.in3d'): self.press('#s3d'); self.w(1000)
        b = self.p.locator('.tac [data-k=whole]')
        if (b.get_attribute('aria-checked') == 'true') != whole: b.click(); self.w(900)
        if self.p.locator('.tac [data-k=iso]').get_attribute('aria-checked') == 'true': self.press('.tac [data-k=iso]'); self.w(400)
    def turned(self, az, tilt):
        for _ in range(8):
            e = self.ev('__rg.v3d.eye()'); a, t = (az - e['az'] + 180) % 360 - 180, tilt - e['tilt']
            if abs(a) < .6 and abs(t) < .6: break
            k = self.ev("document.querySelector('#view3d canvas').getBoundingClientRect().height") / 360; x, y = 340, 400; self.p.keyboard.down('Space'); self.p.mouse.move(x, y); self.p.mouse.down(); self.p.mouse.move(x - a * k, y + t * k, steps=5); self.w(80); self.p.mouse.up(); self.p.keyboard.up('Space'); self.w(900)
        return self.ev('__rg.v3d.eye()')


def small(im, path, wide=2200):      # what the app hands over, cut to what is drawn and made smaller so that it stays light; nothing in it is changed
    from PIL import Image
    k = min(1, wide / im.width); im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS) if k < 1 else im; im.save(path, optimize=True)
    if path.stat().st_size > 690_000: im.quantize(256, dither=Image.Dither.NONE).save(path, optimize=True)
    return [im.width, im.height, path.stat().st_size // 1024]
def drawn(im, foot=0, edge=.05):      # the part of it that is not paper, with a margin. foot: the share at the bottom with the app's line of text
    from PIL import Image, ImageChops
    w, h = im.size; a = im.crop((0, 0, w, round(h * (1 - foot)))); b = ImageChops.difference(a, Image.new('RGB', a.size, a.getpixel((2, 2)))).convert('L').point(lambda v: 255 * (v > (90 if edge < .1 else 5))).getbbox(); m = round(max(b[2] - b[0], b[3] - b[1]) * edge); return im.crop((max(0, b[0] - m), max(0, b[1] - m), min(w, b[2] + m), min(a.height, b[3] + m)))
def image(p):
    from PIL import Image
    return Image.open(p).convert('RGB')
def saved(h, do, path, cut=None):
    with h.p.expect_download(timeout=240000) as d: do()
    im = image(d.value.path()); return small(cut(im) if cut else im, path)
def window(h, path, box):      # only the drawing (the key \\), as the window shows it. box: the part of the window, in its pixels
    h.hit('\\'); h.w(5500); t = path.with_suffix('.tmp.png'); h.p.screenshot(path=t); im = image(t); t.unlink(); h.hit('\\'); h.w(400); k = im.width / 1440; return small(im.crop([round(v * k) for v in box]), path)


# ---------- 02: a straight stair in a house hall ----------
@example('02', 'house-stair')
def house(h):
    h.box(10, 5.5, '6', 6); h.level(1)
    h.work('stair'); h.tool('stairs'); h.pick('free'); h.page('make'); h.pick('strings'); h.page('shape'); h.num('Width', '40'); h.tap((-6, -3.4)); h.to(1, -3.6); h.w(300); h.step('02-a'); h.say("12'6"); h.hit('Enter'); h.w(900)
    h.press('#sMoreSet'); h.group('Body'); h.choose('Made of', 'Painted wood'); h.group('Steps'); h.size('Tread', '1.125'); h.size('Riser', '0.75'); h.choose('Risers of', 'Painted wood'); h.size('Edge', '0.5')
    h.group('Left handrail'); h.choose('There is one', 'No'); h.group('Right handrail'); h.choose('Profile', 'Oval'); h.size('Width', '2.25'); h.size('Depth', '1.5'); h.size('Apart', '10'); h.choose('Lower end', 'Turned down'); h.choose('Made of', 'Wood'); h.step('02-b'); h.off()
    h.work('room'); h.tool('opening'); h.pick('door'); h.num('Width', '36'); h.tap((-10, 1.5)); h.pick('window'); h.num('Width', '48'); h.num('Sill', '24'); h.num('Head', '84'); h.tap((10, 1)); h.off(); h.front((-2.2, 5.5), '168', '104')
    h.level(0); h.front((-2.2, 5.5), '168', '104'); h.tool('wall'); h.pick('guard'); h.tap((7, -1.5), (-6.5, -1.5), (-6.5, -5.5)); h.off(); h.level(1)
VIEW_02 = [('3d', False, -14, 9, .88), ('3d-above', False, -24, 46, .88), ('3d-hall', True, -12, 7, .9)]

# ---------- 03: a spiral round a pole ----------
@example('03', 'spiral')
def spiral(h):
    h.box(5, 5, '6', 10); h.level(1)
    h.work('stair'); h.tool('stairs'); h.pick('straight'); h.num('Width', '29'); h.num('Tread', '8'); h.page('make'); h.pick('strings'); h.page('shape'); h.tap((.75, 1.25), (-.55, 2)); h.hit('Enter'); h.w(900)
    h.press('#sMoreSet'); h.group('Size'); h.size('Run 1 turns', '390 right'); h.step('03-a'); h.group('Body'); h.choose('Made of', 'Steel'); h.group('Right handrail'); h.choose('There is one', 'No'); h.group('Left handrail'); h.size('Width', '1.25'); h.size('Apart', '8'); h.choose('Lower end', 'Turned down'); h.step('03-b'); h.off()
    h.work('room'); h.tool('opening'); h.pick('door'); h.num('Width', '30'); h.tap((5, -3.25)); h.off(); h.front((0, 5), '100', '104'); h.level(0); h.front((0, 5), '100', '104')
    h.tool('wall'); h.pick('guard'); h.line('Straight'); h.tap((-3.5, .5), (-3.5, 0)); h.line('Curved'); h.tap((3.5, 0)); h.step('03-arc'); h.tap((0, 3.5)); h.hit('Escape'); h.off(); h.off()
    # a steel plate to step off on, and an upright one along its open edge
    h.work('stair'); h.tool('shape'); h.pick('poly'); h.p.keyboard.down('Alt'); h.tap((-.62, 3), (-3, 3), (-3, .25), (-.28, .25), (-.2, .9)); h.p.keyboard.up('Alt'); h.step('03-poly'); h.hit('Enter'); h.step('03-poly2'); h.say('0.5in'); h.pick('is'); h.pick('floor'); h.off(); h.off()
    h.tool('shape'); h.pick('rect'); h.p.keyboard.down('Alt'); h.tap((-3, .25), (-.3, .17)); h.p.keyboard.up('Alt'); h.say('36in'); h.off(); h.off(); h.level(1)
VIEW_03 = [('3d', False, -14, 10, .88), ('3d-above', False, 25, 38, .88), ('3d-floors', True, -8, 7, .9)]

# ---------- 04: a half turn in stone and plaster ----------
@example('04', 'half-turn')
def uturn(h):
    h.box(9, 10, '8', 2); h.level(1)
    h.work('stair'); h.tool('stairs'); h.pick('straight'); h.num('Width', '44'); h.num('Tread', '12'); h.page('make'); h.pick('sculpted'); h.page('finish'); h.pick('stone'); h.pick('both'); h.page('shape'); h.tap((-3, 5), (-3, -2), (3, -2), (3, 5)); h.w(900); h.step('04-a')
    h.page('make'); h.num('Foot', '44'); h.press('#sMoreSet')
    for s in ('Left', 'Right'): h.group(f'{s} handrail'); h.choose('There is one', 'Yes')
    h.step('04-b'); h.off()
    h.work('room'); h.tool('opening'); h.pick('door'); h.num('Width', '36'); h.tap((9, 3)); h.off(); h.front((0, 10), '168', '104'); h.level(0); h.front((0, 10), '168', '104')
    h.tool('wall'); h.pick('guard'); h.tap((.5, 6.5), (-6, 6.5), (-6, -6.5), (6, -6.5), (6, 6.5)); h.hit('Escape'); h.off(); h.off(); h.level(1)
VIEW_04 = [('3d', False, -13, 12, .88), ('3d-above', False, 35, 36, .88), ('3d-floors', True, -16, 8, .9)]
VIEWS = {'02': VIEW_02, '03': VIEW_03, '04': VIEW_04}
HALL = {'02': (10, 5.5), '03': (5, 5), '04': (9, 10)}
CUT = {'02': ('up the plan', -3.4, (1, -3.6)), '03': ('up the plan', .4, (1.3, 1.3)), '04': ('left', 3, (-3, 2))}      # the section: which way one looks, where the cut is, and a place on the stair


def section(h, look, at, path, top=146):      # the sheet of the app: a section through every level, over the plan it is cut from
    h.more('#mSheet'); h.w(900); h.more('#mStyle'); h.p.locator('#stSecOn').click(); h.w(900); s = h.p.locator('#stLook')
    if s.evaluate('(e) => e.selectedOptions[0].textContent') != look: s.click(); h.w(150); h.p.keyboard.type(look); h.p.keyboard.press('Enter'); h.w(600)
    h.p.locator('#stAll').click(); h.w(900); r = h.p.locator('#stSec'); lo, n = h.ev('[__rg.A.ox, __rg.A.W]' if look in ('left', 'right') else '[__rg.A.oy, __rg.A.H]'); want = (at * 2 - lo) / n * 100; b = r.bounding_box(); h.p.mouse.click(b['x'] + 8 + (b['width'] - 16) * want / 100, b['y'] + b['height'] / 2); h.w(1500); got = float(r.input_value())
    h.press('.sheet-p header button'); h.w(500); h.hit('0'); h.w(900); u = lambda: h.at(2, 0)[0] - h.at(0, 0)[0]
    while u() < 29.5: h.p.mouse.move(720, top); h.p.mouse.wheel(0, -120); h.w(250)
    h.w(1200); size = window(h, path, (200, 110, 1240, 838)); h.more('#mSheet'); h.w(700); return size, round((got / 100 * n + lo) / 2, 2)
def ifc(h, i):
    h.more('#mIfc'); h.p.wait_for_selector('#ifcDlg'); h.w(600)
    with h.p.expect_download(timeout=240000) as d: h.press('#ifcGo')
    r = subprocess.run([os.path.expanduser('~/.venvs/stroom-ifc/bin/python'), '-c', R.SR_IFC, str(d.value.path())], capture_output=True, text=True, timeout=300, env={**os.environ, 'PYTHONPATH': os.environ.get('IFCPY', '')}); assert r.returncode == 0, r.stderr[-400:]; q = json.loads(r.stdout.strip().split('\n')[-1]); w = R.sr_want(h); h.w(300)
    if h.p.is_visible('#ifcDlg'): h.hit('Escape')
    return {'invalid': q['invalid'], 'bad': q['bad'], 'solids': q['bodies'], 'parts in the app': w['parts'], 'volume off by': abs(q['vol'] / w['vol'] - 1), 'kind': q['kind'], 'flights': q['flights'], 'elements': [t[:2] for t in q['top']]}
def still(h):      # until the view has stopped coasting, however slow the frames are
    was = None
    for _ in range(60):
        now = [round(v) for p in ((0, 0, 0), (9, 5, 9)) for v in h.px3(p)]
        if now == was: return
        was = now; h.p.evaluate('() => new Promise((r) => { let n = 0; const f = () => (++n > 5 ? r() : requestAnimationFrame(f)); f(); })')
def framed(h, X, Y, up, share):      # the wheel, until the corner of the building farthest from the middle of the picture is as far out as that
    def seen():
        P = [h.px3((x, y, z)) for x in (-X, X) for y in (-Y, Y) for z in (-1, up)]; return max(max(abs(p[0] - 720) / 720, abs(p[1] - 450) / 440) for p in P)
    for _ in range(30):
        k = seen()
        if k > share / 1.04: break
        h.p.mouse.move(720, 420); [h.p.mouse.wheel(0, -120) for _ in range(max(1, min(6, int(math.log(share / k) / .06))))]; h.w(150); still(h)
    return round(k, 2)

def finish(h, i, name):
    f = lambda s: OUT / f'{i}-{name}-{s}.png'; OUT.mkdir(parents=True, exist_ok=True); X, Y = HALL[i]; look, at, on = CUT[i]; res = {'ifc': ifc(h, i)}
    with h.p.expect_download() as d: h.press('#sJob'); h.press('#mSave')
    d.value.save_as(OUT / f'{i}-{name}.stroom.json'); was = h.ev(SAME); h.work('end')
    # the rest is looked at in the saved file, opened again on an empty table: the two drawings in a window of twice the points
    c = h.p.context.browser.new_context(viewport={'width': 1440, 'height': 900}, device_scale_factor=2, accept_downloads=True); q = Maker(c, h.url); q.start(); res['again'] = again(q, i, name, was); q.hit('0'); q.w(900)
    a, b = q.at(-2 * X, -2 * Y), q.at(2 * X, 2 * Y); res['plan'] = window(q, f('plan'), (a[0] - 140, a[1] - 40, b[0] + 140, b[1] + 40)); res['section'] = section(q, look, at, f('section'), 133 if i == '04' else 146); c.close(); again(h, i, name, was); h.off()
    h.tap(on); h.w(600); h.p.locator('.ctx button').first.click(); h.w(3000); res['detail'] = saved(h, lambda: h.p.click('#sdPng'), f('detail')); h.p.locator('.sd').get_by_role('button', name='Close', exact=True).click(); h.w(500); h.off()
    res.update(views(h, i, name)); h.press('#sPlan'); return res
def views(h, i, name):
    f = lambda s: OUT / f'{i}-{name}-{s}.png'; X, Y = HALL[i]; res = {}
    for s, whole, az, tilt, share in VIEWS[i]:
        h.shadows(False); h.in3(whole); e = h.turned(az, tilt); h.hit('0'); h.w(500); k = framed(h, X, Y, 21 if whole else (14.5 if i != '03' else 13.5), share); h.shadows(True); h.w(2500); res[s] = [round(e['az']), round(e['tilt']), k, saved(h, lambda: h.more('#mShot'), f(s), lambda im: drawn(im, .06))]
    return res
def again(h, i, name, was):      # the saved file opened on an empty table, by the menu
    h.reset([]); h.p.set_default_timeout(120000); h.press('#sJob')
    with h.p.expect_file_chooser() as c: h.press('#mOpen')
    c.value.set_files(str(OUT / f'{i}-{name}.stroom.json')); h.w(2500); now = h.ev(SAME); return {'same': now == was, 'parts': len(now['parts']), 'checks after': h.checks()}

def main():
    want = [a for a in sys.argv[1:] if a in MADE] or list(MADE); s = socket.socket(); s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]; s.close(); bad = 0
    srv = subprocess.Popen(['python3', str(ROOT / 'tools/serve.py'), str(port)], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); url = f'http://127.0.0.1:{port}/'
    for _ in range(80):
        try: urllib.request.urlopen(url, timeout=1); break
        except OSError: time.sleep(.1)
    try:
        with sync_playwright() as pw:
            b = pw.chromium.launch(channel='chrome', args=['--use-angle=metal'])
            for i in want:
                name, make = MADE[i]; c = b.new_context(viewport={'width': 1440, 'height': 900}, accept_downloads=True); h = Maker(c, url); h.start(); t = time.time(); r = {}
                try:
                    if 'views' in sys.argv: again(h, i, name, None); r = views(h, i, name); raise StopIteration
                    make(h); h.work('look'); h.step(f'{i}-y'); one = h.checks(); h.level(0); two = h.checks(); h.step(f'{i}-z'); h.level(1); r = {'checks': [one, two], 'count': h.count, 'words': h.lists, 'errors': list(h.errors)}
                    if 'draw' not in sys.argv: r.update(finish(h, i, name))
                except StopIteration: pass
                except Exception as e:
                    bad += 1; r['failed'] = f'{type(e).__name__}: {str(e)[:900]}'; h.step(f'{i}-failed')
                r['seconds'] = round(time.time() - t); print(i, name, json.dumps(r, indent=1, ensure_ascii=False), flush=True); c.close()
            b.close()
    finally: srv.terminate()
    return bad
if __name__ == '__main__': sys.exit(main())
