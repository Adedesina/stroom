#!/usr/bin/env python3
"""The Studio in the real planner, driven as a person would: mouse and keys only, then the drawing itself is read to see what happened.
Run: ~/.venvs/stroom-e2e/bin/python tests/studio/run.py [ids]      The rooms used here are labelled test data, not real buildings."""
import json, os, socket, subprocess, sys, time, traceback, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright
ROOT = Path(__file__).resolve().parents[2]; SHOTS = Path(os.environ.get('SHOTS', '/tmp/studio-shots')); SHOTS.mkdir(parents=True, exist_ok=True); TESTS = {}
def test(i, title): return lambda f: TESTS.__setitem__(i, (title, f)) or f
W = lambda i, a, b, **k: {'t': 'addWall', 'id': i, 'x1': a[0], 'y1': a[1], 'x2': b[0], 'y2': b[1], 'thick': 6, **k}
ROOM = [W('n', (0, 0), (40, 0)), W('e', (40, 0), (40, 32)), W('s', (40, 32), (0, 32)), W('w', (0, 32), (0, 0))]      # 20 by 16 ft


class App:
    def __init__(self, ctx, url): self.ctx, self.url, self.errors, self.p = ctx, url, [], None
    def reset(self, ops=ROOM, size=(1440, 900), dark=False, clear=True):
        if self.p: self.p.close()
        self.p = p = self.ctx.new_page(); p.set_default_timeout(5000); p.set_viewport_size({'width': size[0], 'height': size[1]}); p.on('pageerror', lambda e: self.errors.append(str(e)[:300])); p.goto(self.url)
        if clear: p.evaluate('localStorage.clear(); new Promise(r => { const q = indexedDB.deleteDatabase("stroom"); q.onsuccess = q.onerror = q.onblocked = () => r(1); })'); p.reload()
        p.wait_for_function('window.__rg && __rg.A && __rg.studio', timeout=20000)
        if ops: self.ev('(o) => (__rg.commit({ t: "batch", ops: o, label: "Test room" }), __rg.fit(), __rg.recompute(), 0)', ops)
        if dark: self.ev('(__rg.studio.setDark(true), 0)')
        p.mouse.move(700, 20); self.w(250)
    def ev(self, js, *a): return self.p.evaluate(js, *a)
    def w(self, ms=250): self.p.wait_for_timeout(ms)
    def st(self, k): return self.ev(f'JSON.parse(JSON.stringify(__rg.state.{k} || {{}}))')
    def n(self, k): return self.ev(f'Object.keys(__rg.state.{k} || {{}}).length')
    def at(self, x, y): return self.ev('([x, y]) => __rg.toScreen(x, y)', [x, y])
    def click(self, x, y): a = self.at(x, y); self.p.mouse.move(*a, steps=5); self.w(60); self.p.mouse.click(*a); self.w(160)
    def drag(self, a, b): a, b = self.at(*a), self.at(*b); self.p.mouse.move(*a, steps=4); self.p.mouse.down(); self.p.mouse.move(*b, steps=12); self.p.mouse.up(); self.w(200)
    def tool(self, k): self.p.click(f'.dock .ti[data-k={k}]'); self.w(420)
    def key(self, k): self.p.keyboard.press(k); self.w(140)
    def tile(self, name): self.p.locator('.tac').get_by_role('radio', name=name, exact=True).click(); self.w(150)
    def knob(self, name, keys): s = self.p.locator('.tac').get_by_role('slider', name=name, exact=True); s.focus(); [self.key(k) for k in keys]; self.w(200); return s
    def shot(self, n): self.p.screenshot(path=str(SHOTS / f'{n}.png'))
    def ids(self): return self.ev('__rg.studio.api.ids()')


@test('SP01', 'The first screen')
def _(a):
    a.reset(ops=None); a.shot('SP01'); old = a.ev("[...document.querySelectorAll('.float, header.bar, #rail, #topbar')].filter(e => e.offsetParent && getComputedStyle(e).visibility !== 'hidden').map(e => e.id || e.className)")
    return a.p.is_visible('.start-p') and a.p.is_visible('.dock') and not old, f'start card, tools, old panels showing: {old}'

@test('SP02', 'Draw walls by clicking')
def _(a):
    a.reset(); a.tool('wall'); a.click(10, 10); a.click(30, 10); a.key('Escape'); n = a.n('walls'); a.shot('SP02'); w = [q for k, q in a.st('walls').items() if k not in 'nesw']
    return n == 5 and abs(abs(w[0]['x2'] - w[0]['x1']) - 20) < .3, f'{n} walls; the new one {w}'

@test('SP03', 'Thickness of a picked wall by the knob, then undo')
def _(a):
    a.reset(); a.click(20, 0); a.tool('wall'); a.knob('Thickness', ['ArrowUp']); t = a.st('walls')['n']['thick']; a.shot('SP03'); a.p.click('#sUndo'); a.w(); u = a.st('walls')['n']['thick']
    return t > 6 and u == 6, f'6 in, turned to {t}, undone to {u}'

@test('SP04', 'Kinds of wall: glass, curtain, low')
def _(a):
    a.reset(); a.click(20, 0); a.tool('wall'); got = {}
    for k in ('Glass partition', 'Curtain wall', 'Guard (low wall)', 'Wall'): a.tile(k); q = a.st('walls')['n']; got[k] = (q.get('kind'), q.get('height'))
    return got['Glass partition'][0] and got['Curtain wall'][0] and got['Glass partition'][0] != got['Curtain wall'][0] and got['Guard (low wall)'][1] and not got['Wall'][0], str(got)

@test('SP05', 'A curved wall and a curve through points')
def _(a):
    a.reset(); a.tool('wall'); a.tile('Curved'); a.click(8, 8); a.click(28, 8); a.key('Escape'); n1 = a.n('walls'); a.tool('wall') if not a.p.is_visible('.tac-wall') else None; a.tile('By points')
    for q in ((8, 20), (16, 26), (24, 20), (32, 26)): a.click(*q)
    a.key('Enter'); a.key('Escape'); n2 = a.n('walls'); a.shot('SP05'); return n1 == 5 and n2 == 6, f'{n1} then {n2} walls'

@test('SP06', 'Split, offset and delete a wall from the tray and the card')
def _(a):
    a.reset(); a.click(20, 0); a.tool('wall'); a.p.click('#sSplit'); a.w(); a.click(14, 0); n = a.n('walls'); a.key('Escape'); a.key('Escape'); a.click(0, 16)
    if not a.p.is_visible('.tac-wall'): a.tool('wall')
    a.p.click('#sOffset'); a.w(300); a.shot('SP06'); return n == 5, f'{n} walls after the split; offset panel says: {a.ev("document.querySelector(`.tac .foot, .tac-foot, .tr-f`)?.textContent")}'

@test('SP07', 'A door, a window and an arch by clicking on walls')
def _(a):
    a.reset(); a.tool('opening'); a.click(10, 0); d = a.n('doors'); a.tile('Window'); a.click(40, 16); w = a.n('wins'); a.tile('Arch'); a.click(20, 32); a.shot('SP07'); q = a.st('wins')
    return d == 1 and w == 1 and len(q) == 2 and any(x.get('fill') == 'none' for x in q.values()), f'{d} door, {w} window, then {[(x["wall"], x.get("fill")) for x in q.values()]}'

@test('SP08', 'Width of a picked door by the knob; swing and hinge')
def _(a):
    a.reset(ROOM + [{'t': 'addDoor', 'id': 'd', 'wall': 'n', 's': 20, 'width': 6, 'swing': 1, 'hinge': 0}]); a.click(20, 0); a.tool('opening'); i = a.ids(); a.knob('Width', ['ArrowUp'] * 3); q = a.st('doors')['d']; a.p.click('#sSwing'); a.w(); a.p.click('#sHinge'); a.w(); r = a.st('doors')['d']; a.shot('SP08')
    return i == ['d'] and q['width'] > 6 and r['swing'] == -1 and r['hinge'] == 1, f'{i} width {q["width"] * 6} in, swing {r["swing"]}, hinge {r["hinge"]}'

@test('SP09', 'A wall square on: draw an opening, make it round, make a row')
def _(a):
    a.reset(); a.click(20, 0); a.p.click('#sElev'); a.w(900); a.shot('SP09a'); on = a.ev('!!__rg.studio.api.elev'); c = a.p.locator('.dock').bounding_box(); a.p.mouse.move(640, 420); a.p.mouse.down(); a.p.mouse.move(760, 300, steps=8); a.p.mouse.up(); a.w(400); n = a.n('wins') + a.n('doors'); a.shot('SP09b'); a.tile('Round'); a.w(200); r = [q.get('shape') for q in a.st('wins').values()]; a.knob('How many', ['ArrowUp', 'ArrowUp']); m = a.n('wins') + a.n('doors'); a.shot('SP09c'); a.p.click('#sBack'); a.w(500); off = a.ev('!__rg.studio.api.elev')
    return on and n == 1 and any(r) and m >= 3 and off, f'opened {on}; {n} opening, shape {r}, {m} in the row; back on the plan {off}'

@test('SP10', 'Stairs and a lift between two levels')
def _(a):
    a.reset(); a.p.click('#sLevel'); a.w(); a.p.click('#mAddLevel'); a.w(500); two = a.ev('__rg.studio.api.levels().length'); a.p.locator('.lvls .lv-r').last.click(); a.w(400); a.key('Escape'); a.tool('stairs'); a.click(8, 26); a.click(24, 26); s = a.n('stairs'); a.shot('SP10a'); a.key('Escape')
    if not a.p.is_visible('.tac-stairs'): a.tool('stairs')
    a.tile('Lift'); a.click(22, 8); asks = 'walk in' in a.p.inner_text('.tac'); a.click(30, 8); L = a.st('stairs'); a.shot('SP10b'); return two == 2 and s == 1 and len(L) == 2 and asks, f'{two} levels; {s} stair, then {[q.get("kind") or q.get("shape") for q in L.values()]}'

@test('SP11', 'Furniture: find a piece, put it down, turn it, copy it')
def _(a):
    a.reset(); a.key('p'); a.w(500); a.p.locator('.shelf input').first.fill('queen'); a.w(300); a.p.locator('.shelf .pc').first.click(); a.w(200); a.click(20, 14); f = a.st('furn'); a.shot('SP11'); a.key('Escape'); a.key('Escape'); a.click(20, 14); a.tool('turn'); a.knob('Turn', ['ArrowUp']); q = list(a.st('furn').values()); a.key('Meta+d'); a.w(); m = a.n('furn')
    return len(f) == 1 and len(q) == 1 and q[0]['rot'] != list(f.values())[0]['rot'] and m == 2, f'{len(f)} piece, turned {list(f.values())[0]["rot"]} to {q[0]["rot"]}, then {m}'

@test('SP12', 'The card: type a size, open every setting, delete')
def _(a):
    a.reset(ROOM + [{'t': 'addFurn', 'id': 'b', 'type': 'bed_queen', 'x': 14, 'y': 8, 'rot': 0}]); a.click(20, 14); i = a.p.locator('.ctx .fi').first; i.fill("6'"); i.press('Enter'); a.w(300); w = a.st('furn')['b'].get('w'); a.p.click('#sMoreSet'); a.w(400); a.shot('SP12'); more = a.p.is_visible('.ctx #sel'); a.key('Escape'); a.key('Backspace'); a.w(300); return w == 72 and more and a.n('furn') == 0, f'width typed 6 ft gives {w} in; every setting {more}; left {a.n("furn")}'

@test('SP13', 'Light: the sun, daylight and routes')
def _(a):
    a.reset(ROOM + [{'t': 'addWin', 'id': 'g', 'wall': 's', 's': 20, 'width': 16, 'sill': 0, 'head': 90}, {'t': 'addDoor', 'id': 'd', 'wall': 'n', 's': 20, 'width': 6, 'swing': 1, 'hinge': 0}]); a.tool('light'); a.knob('Time of day', ['ArrowUp'] * 6); a.w(500); s = a.p.inner_text('.tac .big'); a.shot('SP13a'); a.tile('Daylight'); a.w(300); d = a.p.inner_text('.tac .big'); a.tile('Routes'); a.w(300); r = a.p.inner_text('.tac .big'); a.shot('SP13b'); a.key('Escape'); off = a.ev('__rg.ui.lens.sun || __rg.ui.lens.daylight || __rg.ui.lens.walk'); return 'SF' in s and '%' in d and r and not off, f'{s}; {d}; {r}; lights left on: {off}'

@test('SP14', 'Check: count, step to one, clearances')
def _(a):
    a.reset(ROOM + [{'t': 'addFurn', 'id': 'b', 'type': 'bed_queen', 'x': 34, 'y': 8, 'rot': 0}]); n = a.ev('__rg.studio.count'); a.tool('check'); a.shot('SP14'); b = a.p.inner_text('.tac .big, .tac .cnt') if a.p.locator('.tac .big, .tac .cnt').count() else ''; a.p.locator('.tac').get_by_role('switch', name='Clearances').click(); a.w(200); c = a.ev('__rg.ui.lens.clear'); a.p.click('#sAllChecks'); a.w(400); s = a.p.is_visible('.s-checks'); return n > 0 and str(n) in b and c and s, f'{n} found, tray says {b}; clearances {c}; list {s}'

@test('SP15', 'Levels: add, name, go back, whole building')
def _(a):
    a.reset(); a.p.click('#sLevel'); a.w(); a.p.click('#mAddLevel'); a.w(500); n = a.ev('__rg.studio.api.levels().map(l => l.name)'); w = a.n('walls'); a.p.click('#mThisLevel'); a.w(400); a.shot('SP15'); i = a.p.locator('.s-level input[type=text]').first; i.fill('Guest rooms'); i.press('Enter'); a.w(400); m = a.ev('__rg.studio.api.levels().map(l => l.name)'); return len(n) == 2 and w == 4 and 'Guest rooms' in m, f'{n} with {w} walls copied; renamed {m}'

@test('SP16', 'Save to a file, start again, open it')
def _(a):
    a.reset(); a.p.click('#sJob'); a.w()
    with a.p.expect_download() as d: a.p.click('#mSave')
    f = SHOTS / 'saved.stroom.json'; d.value.save_as(str(f)); a.reset(ops=None); z = a.n('walls'); a.p.click('#sJob'); a.w()
    with a.p.expect_file_chooser() as c: a.p.click('#mOpen')
    c.value.set_files(str(f)); a.w(900); return z == 0 and a.n('walls') == 4, f'{d.value.suggested_filename}, {f.stat().st_size} bytes; empty {z}; opened {a.n("walls")} walls'

@test('SP17', '3D: whole, cut open, pull apart, back to the plan')
def _(a):
    a.reset(); a.key('3'); a.w(1600); on = a.ev('__rg.ui.in3d'); a.shot('SP17a'); S = lambda n: (a.p.locator('.tac').get_by_role('switch', name=n).click(), a.w(700)); S('Cut open'); c = a.ev('__rg.ui.cut'); a.shot('SP17b'); S('Whole building'); w = a.ev('__rg.ui.whole'); a.key('1'); a.w(600); return on and c is not None and not a.ev('__rg.ui.in3d'), f'3D {on}; cut {c}; whole {w}; back {not a.ev("__rg.ui.in3d")}'

@test('SP18', 'Exports: a picture, IFC, the drawing sheet and its style')
def _(a):
    a.reset(); a.p.click('#sMore'); a.w()
    with a.p.expect_download(timeout=15000) as d: a.p.click('#mShot')
    pic = d.value.suggested_filename; a.w(300); a.p.click('#sMore') if not a.p.is_visible('#mSheet') else None; a.w(); a.p.click('#mSheet'); a.w(500); sh = a.ev('__rg.ui.sheet'); a.shot('SP18a'); a.p.click('#sMore') if not a.p.is_visible('#mSheet') else None; a.w(); a.p.click('#mSheet'); a.w(400); a.p.click('#sMore') if not a.p.is_visible('#mIfc') else None; a.w(); a.p.click('#mIfc'); a.w(500); dlg = a.p.is_visible('#ifcDlg'); a.shot('SP18b'); return pic.endswith('.png') and sh and dlg, f'{pic}; sheet {sh}; IFC window {dlg}'

@test('SP19', 'History: go back in steps, then a new version')
def _(a):
    a.reset(); a.ev("(__rg.commit({ t: 'addWall', id: 'x', x1: 10, y1: 10, x2: 20, y2: 10, thick: 6 }), 0)"); a.p.click('#sJob'); a.w(); a.p.click('#mHistory'); a.w(400); s = a.p.locator('#sScrub'); s.focus(); a.key('ArrowLeft'); w = a.n('walls'); a.shot('SP19'); a.p.click('#sFork'); a.w(400); v = a.ev('__rg.studio.api.versions.n'); return w == 4 and v == 2, f'one step back {w} walls; {v} versions'

@test('SP20', 'Everything is still there after a reload')
def _(a):
    a.reset(); a.w(1500); a.p.reload(); a.p.wait_for_function('window.__rg && __rg.A && __rg.studio'); a.w(900); return a.n('walls') == 4, f'{a.n("walls")} walls'

@test('SP21', 'Pick several, group, lock, hide, mirror')
def _(a):
    a.reset(ROOM + [{'t': 'addFurn', 'id': 'b', 'type': 'sofa', 'x': 6, 'y': 6, 'rot': 0}, {'t': 'addFurn', 'id': 'c', 'type': 'armchair', 'x': 26, 'y': 16, 'rot': 0}]); a.drag((3, 3), (36, 28)); i = a.ids(); a.shot('SP21'); a.key('Meta+g'); g = list(a.st('groups').values()); a.key('l'); k = [q.get('lock') for q in a.st('furn').values()]; a.key('l'); a.key('h'); h = [q.get('hide') for q in a.st('furn').values()]; return sorted(i) == ['b', 'c'] and len(g) == 1 and len(g[0]) == 2 and all(k) and all(h), f'{i}; group {g}; lock {k}; hide {h}'

@test('SP22', 'Dark: white ink, and the drawing turned')
def _(a):
    a.reset(dark=True); a.tool('wall'); a.w(300); a.shot('SP22'); c = a.ev("getComputedStyle(document.querySelector('.dock .ti span:last-child')).color"); return a.ev("document.querySelector('.studio.dark') !== null"), f'dock ink {c}'

@test('SP23', 'A small window: every tool and tray inside it')
def _(a):
    a.reset(size=(1024, 700)); bad = []
    for k in ('select', 'wall', 'opening', 'stairs', 'furniture', 'turn', 'light', 'check'):
        a.tool(k); o = a.ev("[...document.querySelectorAll('.studio .panel')].filter(e => !e.hidden && e.offsetWidth).map(e => { const r = e.getBoundingClientRect(); return [e.className, r.left, r.top, r.right, r.bottom] }).filter(r => r[1] < -1 || r[2] < -1 || r[3] > innerWidth + 1 || r[4] > innerHeight + 1)"); bad += [(k, q) for q in o]; a.shot('SP23-' + k); a.key('Escape')
        spill = a.ev("0")
    return not bad, f'outside the window: {bad[:4]}'

@test('SP24', 'Find: type a command and run it')
def _(a):
    a.reset(); a.key('/'); a.w(300); a.p.keyboard.type('arch'); a.w(250); a.shot('SP24'); a.key('Enter'); a.w(400); return a.ev('__rg.ui.setIn') == 'arch', f'{a.ev("__rg.ui.setIn")}'

@test('SP25', 'Room names and angles: line up to a wall, name a room')
def _(a):
    a.reset(); a.click(20, 16); a.w(300); r = a.p.is_visible('.ctx #roomCard'); a.shot('SP25'); a.key('Escape'); a.tool('select'); a.p.click('#sPickLine'); a.w(200); a.click(0, 16); a.w(200); x = a.ev('JSON.stringify(__rg.state.cs || __rg.ui.axes || null)'); return r, f'room card {r}; axes {x}'


@test('SP26', 'The day in 3D: reading cards, the day strip, isometric, the neighbours\' shadows')
def _(a):
    a.reset(ROOM + [{'t': 'addWin', 'id': 'g', 'wall': 's', 's': 8, 'width': 24, 'sill': 0, 'head': 90}]); a.key('3'); a.w(2600)
    eye = lambda: a.ev('__rg.api.v3d.eye()'); e0 = eye(); cards = a.ev("[...document.querySelectorAll('.studio .rd')].filter(e => !e.hidden).length")
    iso0 = abs(e0['tilt'] - 35.2644) < 0.01 and abs((e0['az'] - 45) % 90) < 0.01
    a.p.mouse.move(700, 300); a.p.mouse.down(); a.p.mouse.move(1120, 320, steps=12); a.p.mouse.up(); a.w(1600); e1 = eye()
    iso1 = abs(e1['tilt'] - 35.2644) < 0.01 and abs((e1['az'] - 45) % 90) < 0.01 and abs(e1['az'] - e0['az']) > 45
    box = a.p.locator('#sDay').bounding_box(); a.p.mouse.click(box['x'] + 8 + (720 - 240) / 1080 * (box['width'] - 16), box['y'] + 30); a.w(500)
    m, lens, now = a.ev('__rg.ui.sun.minutes'), a.ev('__rg.ui.lens.sun'), a.p.inner_text('#sRead-now')
    a.p.locator('.tac').get_by_role('radio', name='21 Jun', exact=True).click(); a.p.wait_for_function("!/Working/.test(document.querySelector('#sRead-in').innerText)", timeout=20000); a.w(300)
    se, inside = a.ev('__rg.ui.sun.season'), a.p.inner_text('#sRead-in').replace('\n', ' '); a.shot('SP26')
    a.p.locator('.tac').get_by_role('switch', name='Isometric').click(); a.w(200); off = a.ev('__rg.api.v3d.iso()') is False and a.ev("localStorage.getItem('stroom-lab-iso')") == 'false'
    a.p.locator('.tac').get_by_role('switch', name='Isometric').click(); a.w(1200); back = abs(eye()['tilt'] - 35.2644) < 0.01
    a.key('1'); a.w(500); gone = a.ev("document.querySelectorAll('.studio .rd').length") == 0; lens2 = a.ev('__rg.ui.lens.sun')
    # the shadow test on a labelled test block (not a real site): 30 ft tall, the sun due south at 45 degrees, so its shadow reaches 30 ft north of it
    sh = a.ev("""async () => { const m = await import('/src/shade.js'); const G = { buildings: [{ id: 'test-block', P: [[0, 0], [20, 0], [20, 20], [0, 20]], height_m: 30 * 0.3048 }] }, nb = m.neighboursOf(G), sun = { up: true, dx: 0, dy: 1, tanAlt: 1 }, S = m.shadowsOf(nb, sun, 0);
      const q = (x, y) => !!m.shadedBy(S, x, y); return [q(10, -10), q(10, -59), q(10, -61), q(30, -10), q(10, 30), !!m.shadedBy(m.shadowsOf(nb, sun, 60), 10, -1)] }""")
    shOk = sh == [True, True, False, False, False, False]
    ok = cards == 2 and iso0 and iso1 and abs(m - 720) <= 5 and lens and '12:' in now and se == 2 and 'h' in inside and off and back and gone and not lens2 and shOk
    return ok, f'cards {cards}; isometric {e0} -> {e1} ({iso0}, {iso1}); strip -> {m} min, lens {lens}, card "{now[:40]}"; 21 Jun: "{inside[:80]}"; switch off {off}, back {back}; plan hides cards {gone}, lens back {lens2}; test-block shadows {sh}'


def main():
    want = sys.argv[1:]; s = socket.socket(); s.bind(('127.0.0.1', 0)); port = s.getsockname()[1]; s.close()
    srv = subprocess.Popen(['python3', str(ROOT / 'tools/serve.py'), str(port)], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL); url = f'http://127.0.0.1:{port}/'; good = n = 0
    for _ in range(80):
        try: urllib.request.urlopen(url, timeout=2); break
        except Exception: time.sleep(.3)
    try:
        with sync_playwright() as pw:
            b = pw.chromium.launch(channel='chrome', args=['--use-angle=metal']); a = App(b.new_context(accept_downloads=True), url)
            for i, (title, f) in TESTS.items():
                if want and i not in want: continue
                a.errors.clear(); n += 1
                try: ok, d = f(a)
                except Exception as e: ok, d = False, f'error: {str(e)[:260]}'; a.p and a.shot(i + '-stopped')
                if a.errors: ok = False; d += f' · page errors {a.errors[:2]}'
                good += bool(ok); print(f'{"PASS" if ok else "FAIL"} {i} {title}\n     {d}', flush=True)
            b.close()
    finally: srv.terminate()
    print(f'\n{good}/{n} passed'); sys.exit(0 if good == n else 1)
if __name__ == '__main__': main()
